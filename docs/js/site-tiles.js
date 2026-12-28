// Gridded data only. Coordinates, object and search text stay in this tab.
// A tile URL identifies a region. Requests start only after explicit activation.
globalThis.SiteTiles = (() => {
  const rad = Math.PI / 180;
  const reach = 40;
  const cache = new Map();
  function lightGrid(raw) {
    if (raw.length !== 360001) throw Error('Lichtraster');
    const slope = new Int8Array(raw.buffer, raw.byteOffset, raw.length);
    const out = new Float32Array(360000);
    // Atlas 2025 stores a base-128 seed followed by signed west/east
    // differences. Only the first sample in each row uses the south neighbour.
    let first = 128 * slope[0] + slope[1];
    for (let i = 0, v = 0; i < out.length; i++) {
      if (i % 600 === 0) {
        if (i) first += slope[i + 1];
        v = first;
      } else v += slope[i + 1];
      if (v < 0 || v > 1000) throw Error('Lichtwert');
      out[i] = 22 - 2.5 * Math.log10(1 + Math.expm1(v * 0.0195) / 39);
    }
    return out;
  }
  async function decodeLight(r) {
    let raw = new Uint8Array(await r.arrayBuffer());
    if (raw[0] === 31 && raw[1] === 139) {
      const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
      raw = new Uint8Array(await new Response(stream).arrayBuffer());
    }
    return lightGrid(raw);
  }
  async function decodeHeight(r) {
    const bitmap = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' });
    try {
      if (bitmap.width !== 256 || bitmap.height !== 256) throw Error('Höhenraster');
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const ctx = c.getContext('2d');
      ctx.drawImage(bitmap, 0, 0);
      const data = ctx.getImageData(0, 0, 256, 256).data;
      return Float32Array.from({ length: 65536 }, (_, i) => {
        const k = i * 4;
        const h = data[k] * 256 + data[k + 1] + data[k + 2] / 256 - 32768;
        return data[k + 3] && h >= -500 && h < 9100 ? h : NaN;
      });
    } finally {
      bitmap.close();
    }
  }
  function request(url, decode) {
    if (!cache.has(url)) {
      const promise = fetch(url, {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        signal: AbortSignal.timeout(10500),
      })
        .then((r) => {
          if (!r.ok) throw Error('HTTP ' + r.status);
          return decode(r);
        })
        .catch(() => {
          cache.delete(url);
          return null;
        });
      cache.set(url, promise);
      if (cache.size > 52) cache.delete(cache.keys().next().value);
    }
    return cache.get(url);
  }
  const wrap = (v, n) => ((v % n) + n) % n;
  // Geographic offset in km, used for both map projection and horizon rays.
  function offset(p, east, north) {
    const d = Math.hypot(north, east) / 6371;
    if (!d) return { lat: p.lat, lon: p.lon };
    const a = Math.atan2(east, north),
      lat = p.lat * rad;
    const dest = Math.asin(Math.sin(lat) * Math.cos(d) + Math.cos(lat) * Math.sin(d) * Math.cos(a));
    const lon =
      p.lon +
      Math.atan2(Math.sin(a) * Math.sin(d) * Math.cos(lat), Math.cos(d) - Math.sin(lat) * Math.sin(dest)) /
        rad;
    return { lat: dest / rad, lon: wrap(lon + 180, 360) - 180 };
  }
  function layers(p, radius, loadTile = request) {
    const light = new Map(),
      terrain = new Map(),
      jobs = [];
    // Keep a similar ground resolution and cap requests at high latitudes.
    const z = (radius > 30 ? 8 : 9) - (Math.abs(p.lat) > 78 ? 2 : Math.abs(p.lat) > 63 ? 1 : 0),
      n = 2 ** z;
    const mercY = (lat) => ((1 - Math.asinh(Math.tan(lat * rad)) / Math.PI) * n) / 2;
    const px = (lon) => ((lon + 180) / 360) * n;
    const bounds = (km) => {
      const dy = km / 111;
      const dx = Math.min(180, dy / Math.max(0.01, Math.cos((Math.abs(p.lat) + dy) * rad)));
      return [p.lon - dx, p.lon + dx, p.lat - dy, p.lat + dy];
    };
    function queue(store, id, url, decode) {
      jobs.push(async () => {
        const data = await loadTile(url, decode);
        if (data) store.set(id, data);
      });
    }
    const [w, e, s, t] = bounds(radius + 2);
    if (Math.abs(p.lat) < 76)
      for (let y = Math.max(0, Math.floor((s + 65) / 5)); y <= Math.min(27, Math.floor((t + 65) / 5)); y++)
        for (let x = Math.floor((w + 180) / 5); x <= Math.floor((e + 180) / 5); x++) {
          const a = wrap(x, 72);
          queue(
            light,
            a + y * 72,
            'https://djlorenz.github.io/astronomy/binary_tiles/2025/binary_tile_' +
              (a + 1) +
              '_' +
              (y + 1) +
              '.dat.gz',
            decodeLight,
          );
        }
    const [west, east, south, north] = bounds(radius + reach + 1);
    if (Math.abs(p.lat) < 84)
      for (
        let y = Math.max(0, Math.floor(mercY(Math.min(north, 85))));
        y <= Math.min(n - 1, Math.floor(mercY(Math.max(south, -85))));
        y++
      )
        for (let x = Math.floor(px(west)); x <= Math.floor(px(east)); x++) {
          const a = wrap(x, n);
          queue(
            terrain,
            a + y * n,
            'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/' + z + '/' + a + '/' + y + '.png',
            decodeHeight,
          );
        }
    function sky({ lat, lon }) {
      if (lat < -65 || lat >= 75) return;
      const x = wrap(Math.floor((lon + 180) * 120 + 1e-8), 43200),
        y = Math.floor((lat + 65) * 120 + 1e-8);
      return light.get(Math.floor(x / 600) + 72 * Math.floor(y / 600))?.[(y % 600) * 600 + (x % 600)];
    }
    function height({ lat, lon }) {
      if (Math.abs(lat) > 85) return;
      const x = wrap(Math.floor(px(lon) * 256), n * 256),
        y = Math.floor(mercY(lat) * 256);
      const h = terrain.get((x >> 8) + n * (y >> 8))?.[(y % 256) * 256 + (x % 256)];
      return Number.isFinite(h) ? h : undefined;
    }
    return {
      sky,
      height,
      z,
      async load() {
        const work = async () => {
          while (jobs.length) await jobs.shift()();
        };
        await Promise.all(Array.from({ length: 4 }, work));
        return this;
      },
    };
  }
  // Estimate terrain in 1° sectors. Reference the grid's own ground rather
  // than the station's elevation. Trees and nearby buildings require user input.
  function horizon(p, height, eye = 1.7) {
    const origin = height(p);
    if (!Number.isFinite(origin)) return null;
    const profile = new Float32Array(360);
    for (let i = 0; i < 360; i++) {
      const sin = Math.sin(i * rad),
        cos = Math.cos(i * rad);
      let angle = 0;
      for (let d = 250; d <= reach * 1000; d += d < 20000 ? 125 : 200) {
        const h = height(offset(p, (d * sin) / 1000, (d * cos) / 1000));
        if (!Number.isFinite(h)) {
          angle = NaN;
          break;
        }
        angle = Math.max(angle, Math.atan2(h - origin - eye - (d * d) / 12742000, d) / rad);
      }
      profile[i] = angle;
    }
    return profile;
  }
  return { layers, horizon, offset, lightGrid, reach };
})();
