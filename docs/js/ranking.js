globalThis.Ranking = (() => {
  const clip = (x) => Math.min(1, Math.max(0, x));
  const limits = { cloud: 85, rain: 0.1, good: 60, marginal: 35 };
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
  // Event candidates already satisfy their own visibility constraints. Keep
  // true event times, but associate each with the containing MOSMIX interval.
  function event(kind, geometry, candidates, context, optimum = geometry) {
    if (!geometry) return {};
    const { forecast, status, now } = context;
    const pending = (reason) => ({ peak: geometry, weather: { reason } });
    // A long-term plan stays outside forecast coverage even if the cached
    // weather for this week is stale or the station is offline.
    const horizon = Math.max(forecast?.end ?? 0, now + 14 * 24 * NightTime.H);
    if (geometry.at > horizon && !candidates?.some((c) => c.at <= horizon)) return pending('outside');
    if (status !== 'fresh') return pending(status);
    if (!Laufwetter.fresh(forecast, now)) return pending('stale');
    const H = NightTime.H;
    const options = [];
    let missing = false;
    for (const point of candidates?.length ? candidates : [geometry]) {
      if (point.at < now) continue;
      const t = Math.floor(point.at / H) * H;
      if (t < forecast.start || t + H > forecast.end) continue;
      const values = Laufwetter.slot(forecast, t);
      if (values.cloud == null || values.rain == null) {
        missing = true;
        continue;
      }
      // Reduce the value of times farther from the astronomical optimum.
      // Weight units differ for angular encounters, eclipse phases and extended events.
      const scale = ['pair', 'trio', 'star'].includes(kind)
        ? 4
        : kind === 'solar' || kind === 'transit' || kind === 'lunar'
          ? 80
          : 40;
      const relative = clip(1 - ((optimum.weight ?? 0) - (point.weight ?? 0)) / scale);
      const altitude =
        kind === 'solar' || kind === 'transit' || kind === 'lunar' || kind === 'starlink'
          ? 1
          : 0.35 + 0.65 * clip(point.alt / 50);
      const moon = point.moon ? 1 - 0.65 * point.moon.fraction * clip(point.moon.alt / 45) : 1;
      const result = scoreWeather(relative * altitude * moon, values);
      options.push({ peak: point, weather: { ...result, ...values, t } });
    }
    const best = options
      .filter((x) => x.weather.score >= limits.marginal)
      .sort(
        (a, b) =>
          b.weather.score - a.weather.score || b.peak.weight - a.peak.weight || a.peak.at - b.peak.at,
      )[0];
    if (best) return { ...best, recommended: true };
    const rejected = options.find((o) => o.peak.at === geometry.at);
    if (rejected) return { ...rejected, blocked: true };
    return pending(missing ? 'missing' : 'outside');
  }
  return { limits, evaluate, choose, event };
})();
