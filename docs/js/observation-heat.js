// Regional screening at one UTC instant. A tap always evaluates the precise site
// separately with ObservationPath, its full horizon profile and its own station.
globalThis.ObservationHeat = (() => {
  const rad = Math.PI / 180,
    earth = 6371;
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const turn = (lon) => ((lon + 540) % 360) - 180;
  const merc = (lat) => Math.asinh(Math.tan(lat * rad));
  const latAt = (y) => Math.atan(Math.sinh(y)) / rad;
  const pause = () => new Promise((resolve) => setTimeout(resolve, 0));
  function region(center, radius) {
    const latitude = Math.min(84, Math.max(-84, center.lat));
    const half = (radius * 1.025) / (earth * Math.cos(latitude * rad)),
      y = merc(latitude);
    const point = (u, v) => ({
      lon: center.lon + ((u * 2 - 1) * half) / rad,
      lat: latAt(y + (1 - 2 * v) * half),
    });
    const corners = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ].map(([u, v]) => {
      const p = point(u, v);
      return [p.lon, p.lat];
    });
    return { corners, point };
  }
  async function samples(center, radius, tiles, list, signal) {
    signal.throwIfAborted();
    const { corners, point } = region(center, radius);
    const size = radius > 30 ? 101 : radius > 10 ? 77 : 49;
    const nearby = list.filter((s) => Places.distance(center, s) < radius + Laufwetter.config.radiusKm + 1);
    const cells = [],
      counts = new Map();
    let tick = performance.now();
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const p = point((x + 0.5) / size, (y + 0.5) / size);
        p.lon = turn(p.lon);
        const distance = Places.distance(p, center);
        if (distance > radius) continue;
        const sky = tiles.sky(p),
          height = tiles.height(p);
        p.elevation = height ?? 0;
        let station = nearby.length ? Places.nearest(p, nearby) : null;
        if (station && Places.distance(p, station) > Laufwetter.config.radiusKm) station = null;
        if (station) counts.set(station, (counts.get(station) || 0) + 1);
        cells.push({ i: y * size + x, p, sky, height, distance, station });
      }
      if (performance.now() - tick > 12) {
        await pause();
        signal.throwIfAborted();
        tick = performance.now();
      }
    }
    const stations = [...counts].sort((a, b) => b[1] - a[1]).map(([s]) => s);
    return { cells, size, corners, radius, center, tiles, stations };
  }
  // A coarser line of sight than the exact site profile, with Earth's curvature.
  const distances = [
    0.25, 0.375, 0.5, 0.75, 1, 1.3, 1.7, 2.1, 2.6, 3.2, 4, 5, 6.5, 8, 10, 12, 15, 18, 22, 26, 30, 35, 40,
  ];
  function ridge(cell, az, tiles) {
    const x = Math.sin(az * rad),
      y = Math.cos(az * rad);
    let angle = 0;
    for (const d of distances) {
      const h = tiles.height(SiteTiles.offset(cell.p, d * x, d * y));
      if (!Number.isFinite(h)) return;
      angle = Math.max(
        angle,
        Math.atan2(h - cell.height - 1.7 - (d * d * 1000) / (2 * earth), d * 1000) / rad,
      );
    }
    return angle;
  }
  function openness(cell, tiles) {
    if (cell.open != null) return cell.open;
    let lost = 0;
    for (let a = 0; a < 360; a += 30) {
      const slope = ridge(cell, a, tiles);
      if (slope == null) return;
      lost += Math.sin(slope * rad);
    }
    return (cell.open = 1 - lost / 12);
  }
  const darkness = (sky) => clamp((sky - 18.2) / 3.6);
  // Close bodies and spacecraft need a topocentric direction. For the Sun
  // and Moon reuse the apparent equatorial direction over this small region.
  function skyAt(center, at) {
    const t = new Date(at),
      obs = new Astronomy.Observer(center.lat, center.lon, center.elevation || 0);
    const sun = Astronomy.Equator('Sun', t, obs, true, true);
    const moon = Astronomy.Equator('Moon', t, obs, true, true);
    const fraction = Astronomy.Illumination('Moon', t).phase_fraction;
    return (p) => {
      const here = new Astronomy.Observer(p.lat, p.lon, p.elevation);
      return {
        sun: Astronomy.Horizon(t, here, sun.ra, sun.dec).altitude,
        moon: { alt: Astronomy.Horizon(t, here, moon.ra, moon.dec, 'normal').altitude, fraction },
      };
    };
  }
  function spacecraft(e, at) {
    const date = new Date(at),
      theta = satellite.gstime(date),
      sun = satellite.sunPos(satellite.jday(date)).rsun;
    const positions = [];
    for (const orbit of e.orbits || [e.orbit]) {
      if (!orbit) continue;
      const rec = SatelliteSources.satrec(orbit);
      if (e.kind === 'starlink' && Math.abs(rec.jdsatepoch - satellite.jday(date)) > 1) continue;
      const pos = satellite.propagate(rec, date)?.position;
      if (pos && SkyEvents.sunlit(pos, sun)) positions.push(satellite.eciToEcf(pos, theta));
    }
    return (p) => {
      const here = { latitude: p.lat * rad, longitude: p.lon * rad, height: p.elevation / 1000 };
      const points = positions.map((pos) => {
        const look = satellite.ecfToLookAngles(here, pos);
        return { alt: look.elevation / rad, az: look.azimuth / rad };
      });
      return e.kind === 'starlink' ? SkyEvents.cluster(points.filter((p) => p.alt >= 15)) : points[0];
    };
  }
  function diskOverlap(e, p, at) {
    const obs = new Astronomy.Observer(p.lat, p.lon, p.elevation),
      date = new Date(at);
    const sun = Astronomy.Equator('Sun', date, obs, true, true);
    const moon = e.kind === 'solar';
    const body = Astronomy.Equator(moon ? 'Moon' : e.target, date, obs, true, true);
    const angle = (km, dist) => Math.asin(km / (dist * Astronomy.KM_PER_AU)) / rad;
    return (
      Astronomy.AngleBetween(sun.vec, body.vec) <=
      angle(695700, sun.dist) + angle(moon ? 1737 : e.target === 'Mercury' ? 2440 : 6052, body.dist)
    );
  }
  function geometry(view, reference, center) {
    const { e, row, limits } = view,
      { at } = reference;
    const area = Observation.area(e),
      day = Observation.daylight(e),
      pass = ObservationPath.isPass(e);
    const observe = skyAt(center, at);
    const flight = pass ? spacecraft(e, at) : null;
    const deep =
      area ||
      ['star', 'minor', 'comet', 'asteroid', 'fixed'].includes(e.kind) ||
      [e.target, e.other].some((b) => ['Uranus', 'Neptune'].includes(b));
    const stars = e.target === 'Stars';
    const minSun = e.kind === 'lunar' ? 0 : deep ? -12 : -6;
    return (cell, tiles, zone) => {
      const { p } = cell;
      if (reference.reason === 'past' || at >= e.finish) return { blocked: true };
      if (row && !pass && !day && ['phase', 'position'].includes(reference.reason))
        return { blocked: true };
      const { sun, moon } = observe(p);
      if (day && (sun <= 0 || !diskOverlap(e, p, at))) return { blocked: true };
      const target = stars ? null : flight ? flight(p) : SkyEvents.position(e, p, Ephemeris.create(p), at);
      if (!stars && !target) return { blocked: true };
      if (row && limits && target && !ObservationFilters.matches({ ...target, at }, limits, zone))
        return { blocked: true };
      let g = 1;
      if (!row) {
        const score = Ranking.evaluate(
          e.kind === 'fixed' ? 'Stars' : e.target,
          { alt: target?.alt, sun, moon: moon.alt, fraction: moon.fraction },
          { cloud: 0, rain: 0 },
        );
        if (score.g == null || (e.kind === 'fixed' && target.alt < 10)) return { blocked: true };
        g = score.g;
      } else if (!day) {
        const lunar = e.kind === 'lunar';
        if (sun > minSun || target.alt < (lunar ? 1 : 10)) return { blocked: true };
        if (['star', 'pair', 'trio'].includes(e.kind)) {
          const [a, b] = target.companions;
          if (a.alt < 10 || b?.alt < 10) return { blocked: true };
          const gap = SkyEvents.separation(target, a);
          if (b) {
            const second = SkyEvents.separation(target, b);
            if (Math.min(gap, second) <= 0.3 || Math.max(gap, second, SkyEvents.separation(a, b)) > 6)
              return { blocked: true };
          } else if (gap > 4 || (gap <= 0.3 && [e.target, e.other].includes('Moon')))
            return { blocked: true };
        }
        if (!pass && !lunar) g = 0.35 + 0.65 * clamp(target.alt / 50);
        if (['meteor', 'trail'].includes(e.kind)) g *= 1 - 0.65 * moon.fraction * clamp(moon.alt / 45);
      }
      if (!Number.isFinite(cell.height) || (deep && !Number.isFinite(cell.sky))) return {};
      let clearance = 1;
      if (area) {
        const open = openness(cell, tiles);
        if (open == null) return {};
        clearance = clamp((open - 0.25) / 0.75);
      } else {
        for (const body of [target, ...(target.companions || [])]) {
          const edge = ridge(cell, body.az, tiles);
          if (edge == null) return {};
          const gap = body.alt - edge;
          if (gap <= 0 || (view.onlyFree && gap < view.reserve)) return { blocked: true };
          clearance = Math.min(clearance, 0.38 + 0.62 * clamp(gap / 20));
        }
      }
      const light = deep ? 0.16 + 0.84 * darkness(cell.sky) : 1;
      return { g, site: clearance * light };
    };
  }
  function value(geometry, weather, clearOnly) {
    if (geometry.blocked) return 0;
    if (geometry.g == null) return;
    if (!weather) return geometry.site * geometry.g;
    const rank = Ranking.scoreWeather(geometry.g, weather);
    if (!Number.isFinite(rank.score) || (clearOnly && !Ranking.clear({ ...rank, ...weather })))
      return 0.08 * geometry.site;
    // Retain contrast for marginal sites. A rejected hour can never look green.
    if (rank.score < Ranking.limits.marginal) return 0.12 * geometry.site;
    return clamp((0.25 + (0.75 * rank.score) / 100) * geometry.site);
  }
  const palettes = {
    quality: [
      [193, 49, 86],
      [235, 110, 66],
      [247, 190, 75],
      [148, 222, 127],
      [12, 225, 171],
    ],
    plan: [
      [84, 56, 124],
      [119, 92, 190],
      [110, 162, 241],
      [103, 209, 255],
    ],
    light: [
      [247, 115, 74],
      [255, 194, 81],
      [96, 203, 212],
      [70, 111, 245],
    ],
  };
  function paint(data, mode, scores) {
    const pixels = new Uint8ClampedArray(data.size ** 2 * 4);
    for (const { cell, score, planned } of scores) {
      if (score == null) continue;
      const colors = palettes[mode === 'light' ? 'light' : planned ? 'plan' : 'quality'];
      const t = clamp(score) * (colors.length - 1),
        k = Math.min(colors.length - 2, Math.floor(t)),
        i = 4 * cell.i;
      for (let j = 0; j < 3; j++)
        pixels[i + j] = colors[k][j] + (t - k) * (colors[k + 1][j] - colors[k][j]);
      pixels[i + 3] = 181 * clamp(((1 - cell.distance / data.radius) * data.size) / 2);
    }
    return pixels;
  }
  async function assess(data, view, reference, weather, mode, signal) {
    signal.throwIfAborted();
    const scores = [];
    const estimate = mode === 'light' ? null : geometry(view, reference, data.center);
    let available = 0,
      provisional = 0,
      tick = performance.now();
    for (const cell of data.cells) {
      const w = weather.at ? weather.at(cell.p) : weather.get(cell.station?.stationId);
      let score,
        planned = false;
      if (estimate) {
        const result = estimate(cell, data.tiles, w?.timezone || cell.station?.timezone || 'UTC');
        score = value(result, w, view.clearOnly);
        planned = !w;
      } else if (Number.isFinite(cell.sky)) score = darkness(cell.sky);
      if (score != null) {
        if (planned) provisional++;
        else available++;
      }
      scores.push({ cell, score, planned });
      if (performance.now() - tick > 13) {
        await pause();
        signal.throwIfAborted();
        tick = performance.now();
      }
    }
    return { scores, available, provisional, pixels: paint(data, mode, scores) };
  }
  // The regional search and its status use the same minimum as the calendar.
  const suitable = (score) => score >= Ranking.limits.marginal / 100;
  return { region, samples, assess, geometry, suitable };
})();
