globalThis.Laufwetter = (() => {
  const config = { base: 'https://laufwetter.de/api/', issueHours: 12, retrievalHours: 3, radiusKm: 50 };
  const H = NightTime.H;
  function check(ok) {
    if (!ok) throw new TypeError('Invalid forecast data');
  }
  function resolve(file) {
    check(typeof file === 'string' && /^[\p{L}\d_,(). -]+\.json$/u.test(file) && !file.includes('..'));
    const url = new URL(file, config.base);
    check(
      url.protocol === 'https:' &&
        url.origin === new URL(config.base).origin &&
        url.pathname.startsWith('/api/') &&
        url.pathname.endsWith('.json') &&
        !url.search &&
        !url.hash,
    );
    return url;
  }
  async function get(file, signal) {
    const url = resolve(file);
    const r = await fetch(url, {
      signal,
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
    });
    if (!r.ok || r.redirected || r.url !== url.href) throw new Error('Station unavailable');
    return r.json();
  }
  const string = (s) => typeof s === 'string' && s.trim().length > 0 && s.length < 200;
  async function index(signal) {
    const list = await get('location-index.json', signal);
    check(Array.isArray(list));
    const valid = [];
    for (const e of list) {
      if (!Places.valid(e) || !string(e.title)) continue;
      try {
        resolve(e.url);
      } catch {
        continue;
      }
      valid.push({ title: e.title, lat: e.lat, lon: e.lon, url: e.url });
    }
    check(valid.length);
    return Places.merge(valid);
  }
  function utc(str) {
    check(typeof str === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(str));
    const t = Date.parse(str);
    check(Number.isFinite(t) && new Date(t).toISOString().slice(0, 19) === str.slice(0, 19));
    return t;
  }
  function parse(data, retrieved = Date.now()) {
    check(Places.valid(data) && [data.title, data.name, data.stationId, data.timezone].every(string));
    check(Number.isFinite(data.elevation) && data.elevation >= -500 && data.elevation <= 9000);
    check(/^(UTC|[A-Za-z_]+\/[\w+/-]+)$/.test(data.timezone));
    new Intl.DateTimeFormat('de', { timeZone: data.timezone });
    const issue = data.issueTime === undefined ? null : utc(data.issueTime);
    check(Array.isArray(data.timeseries) && Number.isFinite(retrieved));
    const rows = new Map();
    for (const row of data.timeseries) {
      const t = utc(row.time);
      check(t % H === 0);
      const fields = {};
      for (const [k, min, max] of [
        ['N', 0, 100],
        ['Neff', 0, 100],
        ['RR1c', 0, 2000],
        ['TTT', 150, 350],
        ['FF', 0, 200],
      ]) {
        const v = row[k];
        if (v != null) {
          check(Number.isFinite(v) && v >= min && v <= max);
          fields[k] = v;
        }
      }
      rows.set(t, fields);
    }
    check(rows.size >= 2);
    const times = [...rows.keys()].sort((a, b) => a - b);
    const { title, stationId, name, timezone, lat, lon, elevation } = data;
    return {
      title,
      stationId,
      name,
      timezone,
      lat,
      lon,
      elevation,
      issue,
      retrieved,
      rows: new Map(times.map((t) => [t, rows.get(t)])),
      start: times[0],
      end: times.at(-1),
    };
  }
  function expires(f) {
    return (f.issue ?? f.retrieved) + H * (f.issue == null ? config.retrievalHours : config.issueHours);
  }
  function fresh(f, now) {
    if (!f) return false;
    const age = now - (f.issue ?? f.retrieved);
    return age >= 0 && now <= expires(f);
  }
  function slot(f, t) {
    const a = f?.rows.get(t),
      b = f?.rows.get(t + H);
    if (!a || !b) return {};
    const field = ['N', 'Neff'].find((k) => a[k] != null && b[k] != null);
    return {
      field,
      cloud: field ? (a[field] + b[field]) / 2 : undefined,
      rain: b.RR1c,
      temperature: a.TTT != null ? a.TTT - 273.15 : undefined,
      wind: a.FF != null ? a.FF * 3.6 : undefined,
    };
  }
  const key = (p) => 'station.' + resolve(p.url).href;
  function cached(p) {
    try {
      const { data, retrieved } = Places.read(key(p), {});
      if (data && Number.isFinite(retrieved)) return validated(p, data, retrieved);
    } catch {
      /* Discard damaged storage. */
    }
  }
  function validated(p, data, retrieved) {
    const forecast = parse(data, retrieved);
    check(forecast.title === p.title && (!p.stationId || forecast.stationId === p.stationId));
    check(Places.distance(p, forecast) < 1);
    return forecast;
  }
  async function station(p, signal, cache = true) {
    const data = await get(p.url, signal);
    const forecast = validated(p, data);
    if (
      cache &&
      !signal?.aborted &&
      fresh(forecast, Date.now()) &&
      newest(Date.now(), forecast, cached(p)) === forecast
    )
      Places.save(key(p), { data, retrieved: forecast.retrieved });
    return forecast;
  }
  function importStation(p, data) {
    const f = validated(p, data);
    check(f.issue != null && fresh(f, Date.now()) && f.end > Date.now());
    Places.save(key(p), { data, retrieved: f.retrieved });
    return f;
  }
  // Classic local scripts also work from file://. Data are delivered only to
  // their own script element, so a delayed fallback cannot replace another city.
  function receive({ meta, retrieved, values }) {
    const script = document.currentScript;
    check(script && Number.isFinite(retrieved) && Array.isArray(values));
    const timeseries = values.map(([t, N, Neff, RR1c, TTT, FF]) => ({
      time: new Date(t).toISOString(),
      N,
      Neff,
      RR1c,
      TTT,
      FF,
    }));
    script.forecast = validated(script.place, { ...meta, timeseries }, retrieved);
  }
  function snapshot(p, root, signal) {
    const place = Catalog.find((c) => c.url === p.url);
    if (!place || signal.aborted) return Promise.resolve();
    return new Promise((resolve) => {
      const script = document.createElement('script');
      script.place = p;
      const done = () => {
        clearTimeout(timeout);
        signal.removeEventListener('abort', done);
        script.remove();
        resolve(script.forecast);
      };
      const timeout = setTimeout(done, 5000);
      signal.addEventListener('abort', done, { once: true });
      script.onload = script.onerror = done;
      script.src = root + 'weather/' + place.stationId + '.js?v=' + Math.floor(Date.now() / H);
      document.head.append(script);
    });
  }
  function newest(now, ...forecasts) {
    return forecasts
      .filter((f) => f && (f.issue ?? f.retrieved) <= now)
      .sort(
        (a, b) =>
          Number(fresh(b, now)) - Number(fresh(a, now)) ||
          (b.issue ?? b.retrieved) - (a.issue ?? a.retrieved),
      )[0];
  }
  return {
    config,
    index,
    station,
    resolve,
    parse,
    expires,
    fresh,
    slot,
    cached,
    receive,
    snapshot,
    newest,
    importStation,
  };
})();
