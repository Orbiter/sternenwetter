// The request contains only the ISS catalog number and format. Propagation,
// illumination and local observing times are calculated in the browser.
globalThis.ISS = (() => {
  const H = NightTime.H,
    day = 24 * H,
    step = 10000;
  const source = {
    key: 'iss',
    name: 'CelesTrak · ISS (NORAD 25544)',
    url: 'https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=JSON',
  };
  const maxAge = 3 * day,
    refreshAfter = 2 * H;
  const radians = Math.PI / 180;
  const cache = new WeakMap();
  const currentEpoch = (epoch, now) => Number.isFinite(epoch) && epoch <= now + H && now - epoch <= maxAge;
  function event(record, now) {
    const o = record?.orbit;
    const time = Date.parse(o?.EPOCH + 'Z');
    if (
      !o ||
      o.NORAD_CAT_ID !== 25544 ||
      !currentEpoch(time, now) ||
      !Number.isFinite(record.retrieved) ||
      record.retrieved > now ||
      ![
        'MEAN_MOTION',
        'INCLINATION',
        'ECCENTRICITY',
        'RA_OF_ASC_NODE',
        'ARG_OF_PERICENTER',
        'MEAN_ANOMALY',
        'MEAN_MOTION_DOT',
        'MEAN_MOTION_DDOT',
        'BSTAR',
      ].every((k) => Number.isFinite(o[k])) ||
      o.MEAN_MOTION < 14 ||
      o.MEAN_MOTION > 17 ||
      Math.abs(o.INCLINATION - 51.6) > 1 ||
      o.ECCENTRICITY < 0 ||
      o.ECCENTRICITY >= 0.1
    )
      return null;
    const sat = satellite.json2satrec(o);
    if (!satellite.propagate(sat, new Date(time))?.position) return null;
    const at = new Date(time).toISOString();
    return {
      kind: 'iss',
      id: 'iss-25544',
      target: 'ISS',
      sources: [source.key],
      at,
      updated: at,
      orbit: o,
    };
  }
  async function load() {
    const saved = Places.read('iss-orbit', null);
    const cached = event(saved, Date.now());
    if (cached && Date.now() - saved.retrieved < refreshAfter) return cached;
    try {
      const response = await fetch(source.url, {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error('ISS unavailable');
      const [orbit] = await response.json();
      const record = { orbit, retrieved: Date.now() };
      const current = event(record, record.retrieved);
      if (!current) throw new Error('Invalid ISS elements');
      Places.save('iss-orbit', record);
      return current;
    } catch {
      return cached;
    }
  }
  function local(e, place, sky, now) {
    const epoch = Date.parse(e.at);
    const finish = epoch + 7 * day;
    if (!currentEpoch(epoch, now)) return { passes: [], reason: 'expired' };
    const memo = cache.get(sky);
    if (memo?.orbit === e.orbit && now >= memo.from && now <= memo.until) return memo.result;
    const sat = satellite.json2satrec(e.orbit);
    const site = {
      latitude: place.lat * radians,
      longitude: place.lon * radians,
      height: place.elevation / 1000,
    };
    const passes = [];
    // Probe once a minute when the station is below the horizon. Resolve the
    // full surrounding minute at ten-second intervals for visible arcs.
    const start = Math.ceil(now / step) * step;
    const lookAt = (at) => {
      const date = new Date(at);
      const pos = satellite.propagate(sat, date)?.position;
      if (!pos) return null;
      const look = satellite.ecfToLookAngles(site, satellite.eciToEcf(pos, satellite.gstime(date)));
      return { pos, alt: look.elevation / radians, az: look.azimuth / radians };
    };
    for (let t = start; t < finish; t += 60000) {
      const probe = lookAt(t + 30000);
      if (!probe || probe.alt < 0) continue;
      for (let at = t; at < Math.min(t + 60000, finish); at += step) {
        const point = at === t + 30000 ? probe : lookAt(at);
        if (!point || point.alt < 10) continue;
        if (!SkyEvents.sunlit(point.pos, satellite.sunPos(satellite.jday(new Date(at))).rsun)) continue;
        if (sky.position('Sun', at).geometric > -6) continue;
        const sample = { at, az: point.az, alt: point.alt, weight: point.alt };
        let pass = passes.at(-1);
        if (!pass || at - pass.end > step) {
          pass = { ...sample, start: at, samples: [] };
          passes.push(pass);
        }
        pass.end = at;
        pass.samples.push(sample);
        if (sample.alt > pass.alt) Object.assign(pass, sample);
      }
    }
    const valid = passes.filter((p) => p.end > p.start);
    const result = { passes: valid, peak: valid[0], finish, step };
    cache.set(sky, { orbit: e.orbit, from: now, until: passes[0]?.start ?? finish, result });
    return result;
  }
  // Keep the calendar's actual visible intervals. An hour is only a weather
  // bucket, and a single pass may intersect two buckets or have a gap.
  function night(slots, rows) {
    const windows = rows.flatMap((row) => {
      if (row.segments?.length > 1)
        return row.segments.map(({ start, end, peak, first, last }) => ({
          row, start, end, peak, track: [...new Set([first, peak, last])],
        }));
      const { peak, track } = row;
      return [{ row, start: peak.start, end: peak.end, peak, track }];
    }).sort((a, b) => a.start - b.start);
    for (const slot of slots) {
      const t = slot.t;
      slot.passes = windows.filter(({ start, end }) => start < t + H && (end > t || start === t));
      const pass = slot.passes.find((p) => p.peak.at === p.row.peak.at) || slot.passes[0];
      if (!pass) continue;
      slot.pass = pass;
      slot.alt = pass.peak.alt;
      slot.az = pass.peak.az;
      slot.reason = pass.row.weatherHours?.get(t)?.reason;
    }
    return { slots, firstPass: slots.find((s) => s.pass) };
  }
  return { source, refreshAfter, currentEpoch, load, local, event, night };
})();
