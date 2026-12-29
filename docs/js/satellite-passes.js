// Shared by the worker, file:// fallback and site comparison. Times are UTC milliseconds.
globalThis.SatellitePasses = (() => {
  const step = 10000,
    rad = Math.PI / 180,
    H = 3600000,
    minSin = Math.sin(10 * rad);
  function windowFor(m, mode) {
    const T = NightTime;
    const dark = (t) => m.e.position('Sun', t).geometric <= -6;
    const now = Math.ceil(m.now / step) * step;
    const noon = T.noon(now, m.zone, now < T.noon(now, m.zone) ? -1 : 0);
    // Find the next civil night, including the rest of the current one. Refine both twilight edges.
    const offset = mode === 'later' ? 2 : mode === 'tomorrow' ? 1 : 0;
    for (let day = 0; day <= 1; day++) {
      const start = Math.max(now, T.noon(noon, m.zone, day));
      const end = T.noon(noon, m.zone, day + 1);
      let first;
      for (let t = start; t < end; t += 5 * 60000)
        if (dark(t)) {
          first = t;
          break;
        }
      if (!first) continue;
      if (offset) {
        const a = T.noon(noon, m.zone, day + offset);
        return interval(a, T.noon(a, m.zone, 1));
      }
      return interval(start, end);
    }
    return null;
    function interval(start, end) {
      let a, b;
      for (let t = start; t < end; t += 5 * 60000) {
        if (!dark(t)) continue;
        a ??= t;
        b = t;
      }
      if (a == null) return null;
      while (a - step >= start && dark(a - step)) a -= step;
      while (b + step < end && dark(b + step)) b += step;
      return { start: a, end: mode === 'short' ? Math.min(b + step, a + 90 * 60000) : b + step };
    }
  }
  function context(place) {
    const site = {
      latitude: place.lat * rad,
      longitude: place.lon * rad,
      height: (place.elevation || 0) / 1000,
    };
    const loc = satellite.geodeticToEcf(site),
      lat = site.latitude,
      lon = site.longitude;
    const unit = [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
    const obs = new Astronomy.Observer(place.lat, place.lon, place.elevation || 0);
    const frames = new Map();
    function frame(at) {
      if (frames.has(at)) return frames.get(at);
      const date = new Date(at),
        jd = satellite.jday(date);
      const f = { at, jd, theta: satellite.gstime(date) };
      frames.set(at, f);
      return f;
    }
    function position(rec, at, coarse = false) {
      const f = frame(at);
      const pos = satellite.sgp4(rec, (f.jd - rec.jdsatepoch) * 1440)?.position;
      if (!pos || !Number.isFinite(pos.x + pos.y + pos.z)) throw Error('Fehler bei der Bahnberechnung');
      const p = satellite.eciToEcf(pos, f.theta);
      const x = p.x - loc.x,
        y = p.y - loc.y,
        z = p.z - loc.z;
      const distance = Math.sqrt(x * x + y * y + z * z);
      const gap = x * unit[0] + y * unit[1] + z * unit[2] - minSin * distance;
      if (coarse) return gap;
      const look = satellite.ecfToLookAngles(site, p);
      const alt = look.elevation / rad,
        az = look.azimuth / rad;
      let reason;
      if (alt < 10) reason = 'low';
      else {
        if (f.dark == null) {
          const d = new Date(at),
            sun = Astronomy.Equator('Sun', d, obs, true, true);
          f.dark = Astronomy.Horizon(d, obs, sun.ra, sun.dec).altitude <= -6;
          f.sun = satellite.sunPos(f.jd).rsun;
        }
        if (!f.dark) reason = 'light';
        else if (!SkyEvents.sunlit(pos, f.sun)) reason = 'shadow';
      }
      return { at, az, alt, weight: alt, distance, reason };
    }
    return { position };
  }
  function scan(e, range, ctx, adaptive = true) {
    const rec = SatelliteSources.satrec(e.orbit);
    const low = adaptive && rec.altp * 6378 >= 150 && rec.alta * 6378 < 10000;
    const end = Math.min(range.end, e.finish);
    const passes = [];
    let arc,
      previous,
      reason = 'low';
    // Store only illuminated points. Each fourth float is slant range in km.
    function append(p) {
      if (p.reason === 'low') {
        arc = null;
        return;
      }
      if (!arc) {
        arc = { start: p.at, end: p.at, values: [] };
        passes.push(arc);
      }
      arc.end = p.at;
      if (p.reason) {
        if (arc.values.length && !arc.exit) arc.exit = p.reason;
        if (reason === 'low' || p.reason === 'shadow') reason = p.reason;
        return;
      }
      arc.exit = null;
      // Negative range marks the first point after an optical gap.
      const gap = previous?.reason || !previous || p.at - previous.at > step;
      arc.values.push((p.at - arc.start) / 1000, p.az, p.alt, gap ? -p.distance : p.distance);
    }
    for (let start = range.start; start < end; start += 12 * step) {
      const stop = Math.min(end, start + 12 * step);
      // g = u·r - |r|sin(10°). Its change is bounded by (1 + sin(10°)) times
      // the displacement. Use 16 km/s only for ordinary bound near-Earth orbits.
      const middle = start + Math.floor((stop - start) / (2 * step)) * step;
      if (low && ctx.position(rec, middle, true) < -(1 + minSin) * 16 * 60) {
        previous = arc = null;
        continue;
      }
      for (let at = start; at < stop; at += step) {
        const p = ctx.position(rec, at);
        if (
          previous &&
          at - previous.at === step &&
          (previous.reason !== p.reason ||
            Math.abs(previous.alt - p.alt) > 4 ||
            (rec.alta * 6378 < 10000 &&
              (Math.max(previous.alt, p.alt) > 70 ||
                (Math.max(previous.alt, p.alt) > 9 && Math.max(previous.alt, p.alt) < 11))))
        ) {
          for (let t = at - step + 1000; t < at; t += 1000) {
            const q = ctx.position(rec, t);
            append(q);
            previous = q;
          }
        }
        append(p);
        previous = p;
      }
    }
    const valid = passes
      .filter((p) => p.values.length >= 8)
      .map((p) => ({
        ...p,
        exit: p.exit || (p.end + step >= end ? 'end' : 'low'),
        values: new Float32Array(p.values),
      }));
    return {
      passes: valid,
      reason: valid.length ? null : passes.some((p) => p.values.length) ? 'short' : reason,
    };
  }
  function unpack(data, e) {
    const passes = data.passes.map(({ start, end, exit, values }) => {
      const samples = [];
      let peak,
        seq = 0;
      for (let i = 0; i < values.length; i += 4) {
        const alt = values[i + 2];
        if (values[i + 3] < 0) seq++;
        const p = {
          at: start + values[i] * 1000,
          az: values[i + 1],
          alt,
          distance: Math.abs(values[i + 3]),
          weight: alt,
          seq: seq++,
        };
        samples.push(p);
        if (!peak || peak.alt < alt) peak = p;
      }
      return {
        ...peak,
        start: samples[0].at,
        end: samples.at(-1).at,
        arcStart: start,
        arcEnd: end,
        exit,
        samples,
      };
    });
    return { passes, peak: passes[0], step, finish: e.finish };
  }
  // The cached geometry is independent of the horizon and calendar filters.
  // Probe crossing seconds on demand rather than retaining a one-second catalog.
  function refine(e, samples, place, m, limits) {
    const site = m?.site;
    const state = (p) => {
      if (limits && !ObservationFilters.matches(p, limits, m?.zone ?? place.timezone)) return 'filter';
      return site?.hasHorizon ? Observation.check(e, p, site, m.reserve).status : 'open';
    };
    const boundaries = (site?.prefs?.sectors || []).flatMap((s) => [s.from, s.to]);
    if (limits?.directions?.length) for (let a = 22.5; a < 360; a += 45) boundaries.push(a);
    const offset = (a, b) => ((b - a + 540) % 360) - 180;
    const out = [];
    let last,
      previous,
      ctx,
      rec,
      seq = 0;
    for (const p of samples) {
      const status = state(p);
      if (last && p.seq - last.seq > 1) seq++;
      else if (last && p.at - last.at > 1000) {
        const delta = offset(last.az, p.az);
        const crosses = boundaries.some((a) => {
          const d = offset(last.az, a);
          return delta > 0 ? d > 0 && d < delta : d < 0 && d > delta;
        });
        if (status !== previous || crosses || (site?.profile && Math.abs(delta) > 1)) {
          ctx ??= context(place);
          rec ??= SatelliteSources.satrec(e.orbit);
          for (let t = last.at + 1000; t < p.at; t += 1000) {
            try {
              const point = ctx.position(rec, t);
              if (!point.reason) out.push({ ...point, seq: seq++ });
              else seq++;
            } catch {
              seq++;
            }
          }
        }
      }
      out.push({ ...p, seq: seq++ });
      last = p;
      previous = status;
    }
    return out;
  }
  // A share refers to the geometric arc, even when the observer can only see its last seconds.
  // Only inspect a bounded interval on demand. Do not retain or publish a list of passages.
  const margin = 15 * 60000;
  function sharedArc(e, place, at, iss, sending = false) {
    if (!Number.isFinite(at)) return null;
    const ctx = context(place), rec = SatelliteSources.satrec(e.orbit);
    const start = Math.floor(at / 1000) * 1000 - margin;
    const stop = Math.min(start + 2 * margin, e.finish ?? Date.parse(e.at) + 168 * H);
    const arcs = [];
    let arc;
    for (let t = start; t < stop; t += 1000) {
      const p = ctx.position(rec, t);
      if (p.reason === 'low') {
        arc = null;
        continue;
      }
      if (!arc) {
        arc = { arcStart: t, samples: [] };
        arcs.push(arc);
      }
      arc.arcEnd = t;
      if (!p.reason) arc.samples.push({ ...p, seq: t / 1000 });
    }
    const matches = arcs.filter((a) => {
      if (iss && (a.arcStart === start || a.arcEnd + 1000 >= stop)) return false;
      if (iss && !sending) return Math.abs((a.arcStart + a.arcEnd) / 2 - at) <= 180000;
      return a.arcStart <= at + 90000 && a.arcEnd >= at - 90000;
    });
    return matches.length === 1 ? matches[0] : null;
  }
  function issMiddle(e, station, at) {
    const a = sharedArc(e, station, at, true, true);
    return a?.samples.length >= 2 ? (a.arcStart + a.arcEnd) / 2 : null;
  }
  function remaining(arc, now, finish) {
    if (!arc) return null;
    const samples = arc.samples.filter((p) => p.at >= now);
    if (samples.length < 2) return null;
    const peak = samples.reduce((a, b) => a.alt >= b.alt ? a : b);
    const pass = { ...arc, ...peak, samples, start: samples[0].at, end: samples.at(-1).at };
    return { passes: [pass], peak: pass, step: 1000, finish };
  }
  function track(e, place, times) {
    const ctx = context(place),
      rec = SatelliteSources.satrec(e.orbit);
    const points = new Map();
    for (const at of times) {
      if (at >= e.finish) continue;
      try {
        points.set(at, ctx.position(rec, at));
      } catch {
        /* Preserve the gap. */
      }
    }
    return points;
  }
  async function calculate({ events, place, range, adaptive }, send, signal) {
    const ctx = context(place);
    let batch = [],
      tick = performance.now();
    for (let i = 0; i < events.length; i++) {
      signal?.throwIfAborted();
      const e = events[i];
      try {
        batch.push({ id: e.norad, ...scan(e, range, ctx, adaptive) });
      } catch {
        batch.push({ id: e.norad, passes: [], reason: 'error' });
      }
      if (performance.now() - tick > 20 || i === events.length - 1) {
        send({ batch, done: i + 1 });
        batch = [];
        if (signal) await SatelliteSources.pause();
        tick = performance.now();
      }
    }
  }
  return { windowFor, context, scan, unpack, calculate, track, step, refine, sharedArc, issMiddle, remaining };
})();
