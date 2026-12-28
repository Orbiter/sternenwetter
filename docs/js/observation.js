// Pointwise decisions shared by the night guide, event list and comparison.
// No filter ever joins conditions observed at different instants.
globalThis.Observation = (() => {
  const area = (e) => ['meteor', 'trail'].includes(e.kind) || e.target === 'Stars';
  const daylight = (e) => ['solar', 'transit'].includes(e.kind);
  const lightNames = {
    here: 'Hier gut geeignet',
    dark: 'Dunklerer Ort hilft',
    unknown: 'Lichteinfluss unklar',
  };
  function light(e, site) {
    if (daylight(e)) return 'na';
    if (site?.group == null) return 'unknown';
    const dim =
      area(e) ||
      e.kind === 'comet' ||
      ['Pleiades', 'M44'].includes(e.other) ||
      ['Pleiades', 'M44'].includes(e.target);
    if (dim) return site.uncertain ? 'unknown' : site.group >= 2 ? 'dark' : 'here';
    const bright = ['Venus', 'Jupiter', 'Saturn', 'Mars', 'Moon', 'Mercury'];
    if (['fullmoon', 'lunar'].includes(e.kind)) return 'here';
    if (bright.includes(e.target) && (!e.other || bright.includes(e.other)) && e.kind !== 'mutual')
      return 'here';
    return 'unknown';
  }
  function check(e, point, site, reserve = 2) {
    if (area(e)) return { status: 'wide' };
    if (!point || !site?.hasHorizon) return { status: 'unknown' };
    let worst = null,
      unknown = false;
    const order = { free: 0, tight: 1, hidden: 2 };
    for (const [i, comp] of [point, ...(point.companions || [])].entries()) {
      const edge = SiteProfile.edge(site, comp.az);
      if (!edge || !Number.isFinite(comp.alt)) {
        unknown = true;
        continue;
      }
      const gap = comp.alt - edge.angle;
      // A partial obstruction is a lower bound. Passing above it does
      // not prove that the rest of the sector is clear.
      if (!edge.known && gap > 0) unknown = true;
      const body = e.kind === 'trio' ? ['Moon', e.target, e.other][i] : i ? e.other : e.target;
      const disk = daylight(e) || e.kind === 'lunar' || body === 'Moon' ? 0.28 : 0;
      const margin = edge.error ?? 0;
      const status =
        gap <= -disk - margin
          ? 'hidden'
          : gap < Math.max(margin, reserve) + disk || gap <= 0
            ? 'tight'
            : 'free';
      if (!worst || order[status] > order[worst.status] || (status === worst.status && gap < worst.gap))
        worst = { ...edge, gap, component: comp, status };
    }
    if (!worst) return { status: 'unknown' };
    if (unknown && worst.status !== 'hidden') worst.status = 'unknown';
    return worst;
  }
  const descriptions = {
    wide: 'Weites Blickfeld',
    unknown: 'Horizont unbekannt',
    free: 'Freie Sicht',
    hidden: 'Verdeckt',
    tight: 'Knapp über der Kante',
  };
  function describe(s) {
    if (s.status === 'free' && s.model) return 'Laut Gelände frei';
    if (s.status === 'hidden' && s.model) return 'Laut Gelände verdeckt';
    if (s.status === 'tight' && s.model && Math.abs(s.gap) <= s.error) return 'Geländekante unsicher';
    if (s.status === 'tight' && s.gap <= 0) return 'An der Horizontkante';
    return descriptions[s.status];
  }
  function allowed(s, onlyFree) {
    return onlyFree ? s.status === 'free' : s.status !== 'hidden';
  }
  // Score each uninterrupted part of a fixed contact/pass on its actual
  // forecast samples. A blocked middle must never extend its exported end.
  function segments(points, step, context, clearOnly, kind, optimum) {
    const fresh = context?.status === 'fresh' && Laufwetter.fresh(context.forecast, context.now);
    const assessed = (c) => fresh && c.at >= context.forecast.start && c.at < context.forecast.end;
    const usable = points.filter((c) => {
      if (!assessed(c)) return true;
      const result = Ranking.event(kind, c, [c], context, optimum);
      return result.recommended && (!clearOnly || Ranking.clear(result.weather));
    });
    const parts = [];
    for (const c of usable) {
      const prev = parts.at(-1);
      if (
        !prev ||
        c.at - prev.end > step ||
        (c.seq != null && c.seq !== prev.last.seq + 1) ||
        assessed(prev.last) !== assessed(c)
      ) {
        parts.push({ start: c.at, end: c.at, first: c, last: c, peak: c });
      } else {
        prev.end = c.at;
        prev.last = c;
        if (prev.peak.weight < c.weight) prev.peak = c;
      }
    }
    // Keep an exact final contact if the last visible sample reaches it
    // without entering another (potentially unassessed) forecast hour.
    const last = parts.at(-1),
      end = optimum.end;
    if (
      kind === 'mutual' &&
      last &&
      end - last.end <= step &&
      (!fresh || Math.floor(last.end / NightTime.H) === Math.floor((end - 1) / NightTime.H))
    )
      last.end = end;
    return parts;
  }
  return { check, light, lightNames, allowed, describe, area, daylight, segments };
})();
