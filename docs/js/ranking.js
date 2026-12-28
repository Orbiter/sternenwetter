globalThis.Ranking = (() => {
  const clip = (x) => Math.min(1, Math.max(0, x));
  const limits = { clear: 12.5, cloud: 85, rain: 0.1, good: 60, marginal: 35 };
  function evaluate(body, sky, weather, status = 'fresh') {
    const { sun: s, moon: m, fraction: f, alt: h } = sky;
    let g;
    if (s > (body === 'Stars' ? -12 : -6)) return { reason: 'light' };
    if (body === 'Stars') g = clip((-s - 6) / 12) * (1 - 0.65 * f * clip(m / 45));
    else {
      if ((body === 'Moon' ? m : h) < 10) return { reason: 'low' };
      if (body === 'Moon' && f < 0.02) return { reason: 'phase' };
      g = body === 'Moon' ? 0.4 + 0.6 * clip(m / 50) : (0.35 + 0.65 * clip(h / 50)) * clip((-s - 3) / 9);
    }
    return scoreWeather(g, weather, status);
  }
  function scoreWeather(g, { rain, cloud }, status = 'fresh') {
    if (status !== 'fresh') return { g, reason: status };
    if (rain == null || cloud == null) return { g, reason: 'missing' };
    if (rain >= limits.rain) return { g, reason: 'rain' };
    if (cloud >= limits.cloud) return { g, reason: 'cloud' };
    const score = Math.round(100 * g * (1 - cloud / 100));
    return {
      g,
      score,
      reason: score >= limits.good ? 'good' : score >= limits.marginal ? 'marginal' : 'poor',
    };
  }
  function runs(slots, accept, scored = true) {
    const groups = [];
    for (const slot of slots.filter(accept)) {
      if (groups.at(-1)?.at(-1).t + NightTime.H === slot.t) groups.at(-1).push(slot);
      else groups.push([slot]);
    }
    return groups.map((group) => ({
      start: group[0].t,
      end: group.at(-1).t + NightTime.H,
      ...(scored
        ? {
            peak: group.reduce((a, b) => (a.score >= b.score ? a : b)),
            mean: group.reduce((sum, s) => sum + s.score, 0) / group.length,
          }
        : {}),
    }));
  }
  function choose(slots, now) {
    const remaining = slots.filter((s) => s.t >= now);
    const visible = remaining.filter((s) => s.g != null);
    const geometry = visible.reduce(
      (a, b) => (!a || a.g < b.g || (a.g === b.g && a.alt < b.alt) ? b : a),
      null,
    );
    const windows = runs(visible, () => true, false);
    for (const quality of ['good', 'marginal']) {
      const options = runs(visible, (s) => s.reason === quality);
      if (options.length) {
        options.sort((a, b) => b.mean - a.mean || b.end - b.start - (a.end - a.start) || a.start - b.start);
        return { ...options[0], quality, geometry, windows };
      }
    }
    const counts = {};
    const candidates = visible.length ? visible : remaining.filter((s) => s.reason !== 'light');
    for (const s of candidates) counts[s.reason] = (counts[s.reason] || 0) + 1;
    const obstruction = remaining.find((s) => s.reason === 'obstacle');
    if (!geometry && obstruction) return { windows, reason: 'obstacle', example: obstruction };
    const reason =
      Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || (remaining.length ? 'light' : 'past');
    // If no hour qualifies, show the highest position in the dark or the
    // darkest remaining hour. The chart and explanation use the same sample.
    const limiting = remaining.some((s) => s.reason === 'phase') ? 'phase' : reason;
    const example = geometry
      ? null
      : remaining
          .filter((s) => s.reason === limiting)
          .sort((a, b) => (reason === 'light' ? a.sun - b.sun : b.alt - a.alt))[0];
    return { geometry, windows, reason: example?.reason ?? reason, example };
  }
  const clear = (weather) => weather?.reason === 'good' && weather.cloud <= limits.clear;
  // Event candidates already satisfy their own visibility constraints. Keep
  // true event times, but associate each with the containing MOSMIX interval.
  function event(
    kind,
    geometry,
    candidates,
    context,
    optimum = geometry,
    { clearOnly = false, step } = {},
  ) {
    if (!geometry) return {};
    const { forecast, status, now } = context;
    const pending = (reason) => ({ peak: geometry, weather: { reason } });
    // Without a current station forecast, keep distant plans distinct
    // from a temporary outage. With a forecast use its actual UTC bounds.
    if (status !== 'fresh' || !Laufwetter.fresh(forecast, now)) {
      if (geometry.at >= now + 14 * 24 * NightTime.H) return pending('outside');
      return pending(status === 'fresh' ? 'stale' : status);
    }
    const H = NightTime.H;
    if (geometry.at >= forecast.end && !candidates?.some((c) => c.at < forecast.end && c.at >= now))
      return pending('outside');
    const options = [];
    for (const point of candidates?.length ? candidates : [geometry]) {
      if (point.at < now) continue;
      const t = Math.floor(point.at / H) * H;
      if (t < forecast.start || t + H > forecast.end) continue;
      const values = Laufwetter.slot(forecast, t);
      if (values.cloud == null || values.rain == null) continue;
      // Reduce the value of times farther from the astronomical optimum.
      // Weight units differ for angular encounters, eclipse phases and extended events.
      const scale = ['pair', 'trio', 'star'].includes(kind)
        ? 4
        : kind === 'solar' || kind === 'transit' || kind === 'lunar'
          ? 80
          : 40;
      const relative = clip(1 - ((optimum.weight ?? 0) - (point.weight ?? 0)) / scale);
      const altitude =
        kind === 'solar' ||
        kind === 'transit' ||
        kind === 'lunar' ||
        kind === 'starlink' ||
        kind === 'iss' ||
        kind === 'satellite'
          ? 1
          : 0.35 + 0.65 * clip(point.alt / 50);
      const moon = point.moon ? 1 - 0.65 * point.moon.fraction * clip(point.moon.alt / 45) : 1;
      const result = scoreWeather(relative * altitude * moon, values);
      options.push({ peak: point, weather: { ...result, ...values, t } });
    }
    // Keep the strongest visible sample in every forecast hour. No sample
    // means the sky position, local light or the observer's filters rule it out.
    const weatherHours = new Map();
    for (const { weather } of options) {
      const current = weatherHours.get(weather.t);
      if (!current || (weather.score ?? -1) > (current.score ?? -1)) weatherHours.set(weather.t, weather);
    }
    // A fixed pass or contact can cross an hourly boundary. Show the
    // weather on both sides without moving its scheduled time.
    if (
      !candidates?.length &&
      ['mutual', 'starlink', 'iss', 'satellite'].includes(kind) &&
      options.length
    ) {
      const first = Math.floor(geometry.start / H) * H;
      for (let t = first; t < geometry.end; t += H) {
        if (weatherHours.has(t)) continue;
        const values = Laufwetter.slot(forecast, t);
        if (values.cloud == null || values.rain == null) continue;
        weatherHours.set(t, { ...scoreWeather(options[0].weather.g, values), ...values, t });
      }
    }
    const ranked = options
      .filter((x) => x.weather.score >= limits.marginal)
      .sort(
        (a, b) =>
          b.weather.score - a.weather.score || b.peak.weight - a.peak.weight || a.peak.at - b.peak.at,
      );
    // A mutual event is timed from first contact. Small altitude gains in
    // the same weather must not delay the start of the observation.
    if (kind === 'mutual') ranked.sort((a, b) => a.peak.at - b.peak.at);
    const preferred = clearOnly && ranked.find((x) => clear(x.weather));
    const best = preferred || ranked[0];
    if (best) {
      const plan = { ...best, weatherHours, recommended: true, clearOnly: !!preferred };
      // Only join consecutive real samples of the same quality. The ends
      // never extend to unobserved parts of their containing weather hours.
      if (step > 0) {
        const times = new Set(
          ranked
            .filter((x) => x.weather.reason === best.weather.reason && (!preferred || clear(x.weather)))
            .map((x) => x.peak.at),
        );
        let start = best.peak.at,
          end = start;
        while (times.has(start - step)) start -= step;
        while (times.has(end + step)) end += step;
        if (end > start) plan.weatherWindow = { start, end };
      }
      return plan;
    }
    const rejected = options.find((o) => o.peak.at === geometry.at);
    if (rejected) return { ...rejected, weatherHours, blocked: true };
    // Classify the displayed time, even when other samples had data gaps.
    if (geometry.at >= forecast.end) return pending('outside');
    if (geometry.at < forecast.start) return pending('before');
    return pending('missing');
  }
  return { limits, evaluate, choose, clear, event, scoreWeather };
})();
