// The map keeps excluded samples for explanations and for the curve.
// A position alone never establishes an observation time.
globalThis.ObservationPath = (() => {
  const T = NightTime,
    H = T.H,
    min = 60000;
  const isPass = (e) => ['starlink', 'iss', 'satellite'].includes(e.kind);
  // Use the observer's filtered intervals. A pass can have several visible
  // sections, and its catalogue timestamp may be the orbit epoch.
  function imminent({ peak, at, segments, phase, weatherWindow }, now) {
    if (!peak) return false;
    const soon = ({ start = at, end = at }) =>
      start <= now + 2 * H && (start === end ? start >= now : end > now);
    if (segments?.length) return segments.some(soon);
    return soon(peak.start != null ? peak : (weatherWindow ?? phase ?? peak));
  }
  function context(place, m, site) {
    const same = SiteProfile.key(place) === SiteProfile.key(m.place);
    const station = same ? m.station : Places.nearest(place, m.list);
    const far = Places.distance(station, place) > Laufwetter.config.radiusKm;
    const zone = same ? m.zone : far ? 'UTC' : station.timezone;
    // A named report may be used provisionally. A weighted one is specific
    // to the exact observing position, even for sites near the same town.
    const common = same || (station.stationId === m.station.stationId && !m.forecast?.sources);
    const forecast = common ? m.forecast : far ? null : Laufwetter.cached(station);
    return {
      place,
      station,
      zone,
      forecast,
      site,
      now: m.now,
      e: same ? m.e : Ephemeris.create(place),
      status: same ? m.status : Laufwetter.fresh(forecast, m.now) ? 'fresh' : 'loading',
    };
  }
  // Compare nearby sites on the same UTC arc, with room for a shifted rise/set.
  function satelliteTimes(row, anchor) {
    const { start, end } = row.arc;
    const edge = row.e.stationary ? 0 : 90000;
    const a = start - edge,
      b = Math.min(end + edge, row.e.finish - 1);
    const step = Math.max(1000, Math.ceil((b - a) / 720000) * 1000);
    const times = new Set([anchor, row.phase.start, row.phase.end]);
    for (let t = a; t <= b; t += step) times.add(t);
    for (const sample of row.track || []) times.add(sample.at);
    return [...times].sort((a, b) => a - b);
  }
  function geometry(view, c) {
    const { e, anchor, row } = view;
    if (!row) return { points: new Map(), step: 5 * min };
    const result =
      e.kind === 'iss' ? ISS.local(e, c.place, c.e, c.now) : SkyEvents.local(e, c.place, c.e, c.now, true);
    const pass = isPass(e)
      ? result.passes?.find((p) => p.end >= row.phase.start - 3 * min && p.start <= row.phase.end + 3 * min)
      : null;
    const samples = (pass?.samples ?? (isPass(e) ? [] : result.candidates) ?? []).filter(
      (s) => Math.abs(s.at - anchor) <= 24 * H,
    );
    return {
      points: new Map(samples.map((s) => [s.at, s])),
      step: result.step ?? (isPass(e) ? 20000 : min),
      peak: pass || result.peak,
      pass,
    };
  }
  function timeline(view, c) {
    const { e, anchor, row } = view;
    if (e.kind === 'satellite') return satelliteTimes(row, anchor);
    const geom = geometry(view, c);
    const samples = [...geom.points.keys()];
    let step = geom.step,
      start,
      end;
    if (isPass(e)) {
      start = row.phase.start;
      end = row.phase.end;
    } else if (['solar', 'lunar', 'transit', 'mutual'].includes(e.kind) && samples.length) {
      start = Math.min(...samples);
      end = Math.max(...samples);
    } else {
      const span = row ? 6 * H : 12 * H;
      start = row ? anchor - span : T.noon(anchor, c.zone, anchor < T.noon(anchor, c.zone) ? -1 : 0);
      end = row ? anchor + span : T.noon(start, c.zone, 1);
      if (!samples.length && row) step = 10 * min;
    }
    const times = new Set([anchor]);
    for (let t = start; t <= end; t += step) times.add(t);
    for (const t of samples) if (t >= start && t <= end) times.add(t);
    return [...times].sort((a, b) => a - b);
  }
  function path(view, c, times) {
    const { e, row, limits, clearOnly, onlyFree, reserve } = view;
    const sat = e.kind === 'satellite';
    const geom = sat ? { points: SatellitePasses.track(e, c.place, times) } : geometry(view, c);
    if (sat)
      geom.peak = [...geom.points.values()]
        .filter((p) => !p.reason)
        .reduce((a, b) => (!a || a.alt < b.alt ? b : a), null);
    const light = Observation.light(e, c.site);
    const fresh = c.status === 'fresh' && Laufwetter.fresh(c.forecast, c.now);
    const night = !row;
    const series = times.map((at) => {
      const t = Math.floor(at / H) * H;
      const sun = c.e.position('Sun', at).geometric,
        moon = c.e.position('Moon', at);
      let candidate = geom.points.get(at);
      // Solar contacts and their sample grids are local to each observer.
      // Compare at the exact same instant, within that site's real contacts.
      if (e.kind === 'solar' && !candidate && geom.peak) {
        const { start, end, maximum } = geom.peak;
        if (at >= start && at <= end && at >= c.now) {
          const position = c.e.position('Sun', at);
          if (position.alt > 0)
            candidate = {
              ...geom.peak,
              ...position,
              at,
              weight: (-100 * Math.abs(at - maximum)) / Math.max(maximum - start, end - maximum),
            };
        }
      }
      const point = candidate || SkyEvents.position(e, c.place, c.e, at);
      const s = Observation.check(e, point, c.site, reserve);
      const w = fresh ? Laufwetter.slot(c.forecast, t) : {};
      const outside = fresh ? t < c.forecast.start || t + H > c.forecast.end : at >= c.now + 14 * 24 * H;
      const invalid = outside
        ? 'outside'
        : !fresh
          ? c.status === 'fresh'
            ? 'stale'
            : c.status
          : w.cloud == null || w.rain == null
            ? 'missing'
            : null;
      const weather = invalid ? { reason: invalid } : w;
      let reason = null,
        score;
      if (at < c.now) reason = 'past';
      else if (sat && candidate?.reason) reason = candidate.reason;
      else if (night) {
        const body = e.kind === 'fixed' ? 'Stars' : e.target;
        const sky = { alt: point?.alt, sun, moon: moon.alt, fraction: moon.fraction };
        const rank = Ranking.evaluate(body, sky, w, c.status);
        if (e.kind === 'fixed' && (!point || point.alt < 10)) reason = 'low';
        else if (rank.g == null) reason = rank.reason;
        score = rank.score;
      } else if (!candidate) reason = !point ? 'position' : 'phase';
      else if (limits && !ObservationFilters.matches(candidate, limits, c.zone)) reason = 'filter';
      else if (!invalid) {
        const rank = Ranking.event(e.kind, candidate, [candidate], c, geom.peak || candidate);
        score = rank.weather?.score;
      }
      if (!reason && !Observation.allowed(s, onlyFree)) reason = s.status;
      if (!reason && !invalid) {
        if (w.rain >= Ranking.limits.rain) reason = 'rain';
        else if (w.cloud >= Ranking.limits.cloud) reason = 'cloud';
        else if (clearOnly && (w.cloud > Ranking.limits.clear || score < Ranking.limits.good))
          reason = 'strict';
        else if (!(score >= Ranking.limits.marginal)) reason = 'poor';
      }
      const usable = !reason;
      return {
        at,
        point,
        s,
        weather,
        reason,
        usable,
        good: usable && !invalid,
        score: score ?? 0,
        moon,
        sun,
      };
    });
    const good = series.filter((p) => p.good),
      usable = series.filter((p) => p.usable);
    const best = (good.length ? good : usable).reduce((a, b) => {
      if (!a) return b;
      if (e.kind === 'mutual') return a;
      if (a.score !== b.score) return b.score > a.score ? b : a;
      if (row && a.point?.weight !== b.point?.weight && a.point?.weight != null && b.point?.weight != null)
        return b.point.weight > a.point.weight ? b : a;
      if (row && a.at !== row.at && b.at === row.at) return b;
      return (b.point?.alt ?? 0) > (a.point?.alt ?? 0) && (!row || a.at !== row.at) ? b : a;
    }, null);
    return { series, light, best, good };
  }
  return { context, timeline, path, isPass, imminent };
})();
