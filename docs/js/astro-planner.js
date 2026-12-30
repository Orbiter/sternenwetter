// DOM-free astrophotography night planner:
// Evaluates 15-minute slots across darkness, horizon, moon, weather/wind,
// mount constraints (EQ meridian flip vs. Alt-Az zenith), and computes a
// non-overlapping optimal imaging schedule.
globalThis.AstroPlanner = (() => {
  const STEP = 15 * 60000;
  const H = 3600000;
  const clip = (x) => Math.min(1, Math.max(0, x));

  const defaults = {
    minAlt: 20,
    maxAlt: 85,
    twilight: -18,
    filterType: 'broadband',
    maxWind: 25,
    mount: 'eq',
    flipPauseMin: 5,
    minBlockMin: 30,
  };

  function normalizeOptions(raw = {}) {
    return {
      minAlt: Math.max(0, Math.min(75, Number(raw.minAlt ?? defaults.minAlt))),
      maxAlt: Math.max(20, Math.min(90, Number(raw.maxAlt ?? defaults.maxAlt))),
      twilight: raw.twilight === -12 ? -12 : -18,
      filterType: raw.filterType === 'narrowband' ? 'narrowband' : 'broadband',
      maxWind: Math.max(5, Math.min(100, Number(raw.maxWind ?? defaults.maxWind))),
      mount: raw.mount === 'altaz' ? 'altaz' : 'eq',
      flipPauseMin: Math.max(0, Math.min(20, Number(raw.flipPauseMin ?? defaults.flipPauseMin))),
      minBlockMin: Math.max(15, Math.min(180, Math.round(Number(raw.minBlockMin ?? defaults.minBlockMin) / 15) * 15)),
    };
  }

  function moonFactor(target, sky, filterType) {
    if (target.id === 'Moon') return 1;
    if (sky.moon <= 0 || sky.fraction <= 0.02) return 1;
    const moonAlt = clip(sky.moon / 30);
    if (filterType === 'narrowband') {
      const sep = clip(1 - sky.moonSep / 45);
      return Math.max(0.65, 1 - sky.fraction * (0.08 + 0.18 * sep) * moonAlt);
    }
    const sep = clip(1 - sky.moonSep / 90);
    return Math.max(0.15, 1 - sky.fraction * (0.35 + 0.55 * sep) * (0.4 + 0.6 * moonAlt));
  }

  function evaluateSlot(target, sky, weather, weatherStatus, site, opts) {
    if (sky.sun > opts.twilight) return { usable: false, reason: 'light' };
    if (target.id === 'Moon' && sky.fraction < 0.02) return { usable: false, reason: 'phase' };
    if (sky.alt < opts.minAlt) return { usable: false, reason: 'low' };
    if (sky.alt > opts.maxAlt) return { usable: false, reason: 'zenith' };
    if (site?.hasHorizon) {
      const vis = Observation.check({ target: target.id }, sky, site, 2);
      if (vis.status === 'hidden') return { usable: false, reason: 'obstacle' };
    }

    const altRange = Math.max(10, Math.min(opts.maxAlt, 75) - opts.minAlt);
    const altF = 0.4 + 0.6 * clip((sky.alt - opts.minAlt) / altRange);
    const moonF = moonFactor(target, sky, opts.filterType);
    const astroScore = Math.round(100 * altF * moonF);

    if (weatherStatus !== 'fresh' || !weather || weather.cloud == null || weather.rain == null) {
      return {
        usable: true,
        assessed: false,
        score: astroScore,
        astroScore,
        reason: 'astro',
      };
    }
    if (weather.rain >= 0.1) return { usable: false, assessed: true, reason: 'rain' };
    if (weather.cloud >= 85) return { usable: false, assessed: true, reason: 'cloud' };
    if (weather.wind != null && weather.wind > opts.maxWind) {
      return { usable: false, assessed: true, reason: 'wind' };
    }

    const cloudF = 1 - weather.cloud / 100;
    const windF =
      weather.wind != null && opts.maxWind > 0
        ? 1 - 0.35 * clip(weather.wind / opts.maxWind) ** 2
        : 1;
    const score = Math.max(1, Math.round(100 * altF * moonF * cloudF * windF));
    const reason = score >= 55 ? 'good' : score >= 30 ? 'marginal' : 'poor';
    return { usable: true, assessed: true, score, astroScore, reason };
  }

  function sampleTarget(target, e, tMid) {
    if (target.kind === 'body') return e.bodySample(target.id, tMid);
    return e.equatorial(target.ra, target.dec, tMid);
  }

  function findMeridianFlip(samples, startIdx, endIdx) {
    for (let i = startIdx; i < endIdx - 1; i++) {
      const a = samples[i];
      const b = samples[i + 1];
      // Upper culmination: LHA crosses from negative to positive through 0
      if (a.lha <= 0 && b.lha > 0 && b.lha - a.lha < 6) {
        const frac = -a.lha / (b.lha - a.lha);
        return Math.round(a.tMid + frac * STEP);
      }
    }
    // Also check if a single slot contains LHA near 0 with sign change inside its edges
    for (let i = startIdx; i < endIdx; i++) {
      if (Math.abs(samples[i].lha) <= 0.125) return samples[i].tMid;
    }
    return null;
  }

  function buildBlocks(targetIdx, target, slots, minSlots, opts) {
    const blocks = [];
    const n = slots.length;
    const desiredSlots =
      target.desiredMin > 0 ? Math.max(minSlots, Math.round(target.desiredMin / 15)) : n;
    const priorityBoost = 1 + 0.35 * (Math.max(1, Math.min(3, Number(target.priority || 1))) - 1);

    for (let i = 0; i < n; i++) {
      if (!slots[i].usable) continue;
      let sum = 0;
      for (let j = i; j < n; j++) {
        if (!slots[j].usable) break;
        const len = j - i + 1;
        // Diminishing returns beyond desired duration so other targets get scheduled
        const weight = len <= desiredSlots ? 1 : 0.2;
        sum += slots[j].score * weight;
        if (len >= minSlots) {
          const flipAt = opts.mount === 'eq' ? findMeridianFlip(slots, i, j + 1) : null;
          const flipPenalty = flipAt ? (opts.flipPauseMin / 15) * (sum / len) * 0.5 : 0;
          blocks.push({
            targetIdx,
            startIdx: i,
            endIdx: j + 1,
            value: (sum - flipPenalty) * priorityBoost,
            flipAt,
          });
        }
      }
    }
    return blocks;
  }

  // Non-overlapping schedule optimizer: each target gets at most one contiguous block.
  function optimizeSchedule(darkSlotsCount, targetResults, minSlots, opts) {
    const k = targetResults.length;
    if (!darkSlotsCount || !k) return [];

    // Use bitmask DP when <= 10 targets; for >10 pick top 10 by peak potential
    const indexed = targetResults.map((tr, idx) => ({
      idx,
      potential: tr.slots.reduce((s, sl) => s + (sl.usable ? sl.score : 0), 0),
    }));
    const active =
      k <= 10
        ? indexed.map((x) => x.idx)
        : indexed
            .sort((a, b) => b.potential - a.potential)
            .slice(0, 10)
            .map((x) => x.idx);

    const bitOf = new Map(active.map((idx, bit) => [idx, bit]));
    const blocksByStart = Array.from({ length: darkSlotsCount }, () => []);
    for (const idx of active) {
      const tr = targetResults[idx];
      for (const b of buildBlocks(idx, tr.target, tr.slots, minSlots, opts)) {
        blocksByStart[b.startIdx].push(b);
      }
    }

    const maskCount = 1 << active.length;
    const dp = Array.from({ length: darkSlotsCount + 1 }, () => new Float64Array(maskCount).fill(-1));
    const choice = Array.from({ length: darkSlotsCount + 1 }, () => new Array(maskCount).fill(null));
    dp[0][0] = 0;

    for (let i = 0; i < darkSlotsCount; i++) {
      for (let mask = 0; mask < maskCount; mask++) {
        const cur = dp[i][mask];
        if (cur < 0) continue;
        // Option 1: skip this 15-min slot
        if (cur > dp[i + 1][mask]) {
          dp[i + 1][mask] = cur;
          choice[i + 1][mask] = { prevSlot: i, prevMask: mask, block: null };
        }
        // Option 2: start a block for an unused target
        for (const b of blocksByStart[i]) {
          const bit = 1 << bitOf.get(b.targetIdx);
          if (mask & bit) continue;
          const nextMask = mask | bit;
          const nextVal = cur + b.value;
          if (nextVal > dp[b.endIdx][nextMask]) {
            dp[b.endIdx][nextMask] = nextVal;
            choice[b.endIdx][nextMask] = { prevSlot: i, prevMask: mask, block: b };
          }
        }
      }
    }

    let bestMask = 0;
    let bestVal = -1;
    for (let mask = 0; mask < maskCount; mask++) {
      if (dp[darkSlotsCount][mask] > bestVal) {
        bestVal = dp[darkSlotsCount][mask];
        bestMask = mask;
      }
    }

    const chosen = [];
    let s = darkSlotsCount;
    let m = bestMask;
    while (s > 0 && choice[s][m]) {
      const step = choice[s][m];
      if (step.block) chosen.push(step.block);
      s = step.prevSlot;
      m = step.prevMask;
    }
    return chosen.reverse();
  }

  function summarizeReason(slots, opts) {
    const counts = {};
    for (const s of slots) counts[s.reason] = (counts[s.reason] || 0) + 1;
    const top = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
    const labels = {
      low: `Unter Mindesthöhe (${opts.minAlt}°)`,
      zenith: `Über Maximalhöhe (${opts.maxAlt}°)`,
      obstacle: 'Durch lokalen Horizont verdeckt',
      cloud: 'Zu stark bewölkt (≥ 85 %)',
      rain: 'Niederschlag erwartet',
      wind: `Wind über Limit (> ${opts.maxWind} km/h)`,
      phase: 'Mondphase unter 2 %',
      light: 'Nicht dunkel genug',
    };
    return labels[top] || 'Kein ausreichend langes Zeitfenster';
  }

  function plan(targets, context, rawOptions = {}) {
    const opts = normalizeOptions(rawOptions);
    const { e, forecast, status, now = Date.now(), night, site } = context;
    const minSlots = Math.max(1, Math.round(opts.minBlockMin / 15));

    // Build 15-min dark slots for the night
    const darkSlots = [];
    for (let t = night.start; t < night.end; t += STEP) {
      const tMid = t + STEP / 2;
      if (t + STEP <= now) continue;
      const sun = e.position('Sun', tMid).geometric;
      if (sun > opts.twilight) continue;
      const hourSlot = Math.floor(tMid / H) * H;
      const hasForecast =
        status === 'fresh' && forecast && hourSlot >= forecast.start && hourSlot < forecast.end;
      const weather = hasForecast ? Laufwetter.slot(forecast, hourSlot) : null;
      const wStatus = hasForecast ? 'fresh' : status === 'fresh' ? 'outside' : status;
      darkSlots.push({ t, tMid, sun, weather, wStatus });
    }

    const darkStart = darkSlots[0]?.t ?? null;
    const darkEnd = darkSlots.length ? darkSlots.at(-1).t + STEP : null;

    const targetResults = targets.map((target) => {
      const slots = darkSlots.map((ds) => {
        const sky = sampleTarget(target, e, ds.tMid);
        const ev = evaluateSlot(target, sky, ds.weather, ds.wStatus, site, opts);
        return {
          t: ds.t,
          tMid: ds.tMid,
          ...sky,
          weather: ds.weather,
          wStatus: ds.wStatus,
          ...ev,
        };
      });
      const usableCount = slots.filter((s) => s.usable).length;
      const peakAlt = slots.reduce((m, s) => Math.max(m, s.alt ?? -90), -90);
      return { target, slots, usableCount, peakAlt };
    });

    const chosenBlocks = optimizeSchedule(darkSlots.length, targetResults, minSlots, opts);
    const scheduledSet = new Set(chosenBlocks.map((b) => b.targetIdx));

    const schedule = chosenBlocks.map((b) => {
      const tr = targetResults[b.targetIdx];
      const slice = tr.slots.slice(b.startIdx, b.endIdx);
      const start = slice[0].t;
      const end = slice.at(-1).t + STEP;
      const grossMinutes = slice.length * 15;
      const flipPause = b.flipAt && opts.mount === 'eq' ? opts.flipPauseMin : 0;
      const netMinutes = Math.max(0, grossMinutes - flipPause);
      const avgScore = Math.round(slice.reduce((s, x) => s + x.score, 0) / slice.length);
      const minAlt = Math.round(Math.min(...slice.map((x) => x.alt)));
      const maxAlt = Math.round(Math.max(...slice.map((x) => x.alt)));
      const minMoonSep = Math.round(Math.min(...slice.map((x) => x.moonSep)));
      const assessed = slice.filter((x) => x.assessed && x.weather);
      const avgCloud = assessed.length
        ? Math.round(assessed.reduce((s, x) => s + x.weather.cloud, 0) / assessed.length)
        : null;
      const windVals = assessed.map((x) => x.weather.wind).filter((w) => w != null);
      const maxWind = windVals.length ? Math.round(Math.max(...windVals)) : null;
      const tempVals = assessed.map((x) => x.weather.temp).filter((v) => v != null);
      const minTemp = tempVals.length ? Math.round(Math.min(...tempVals)) : null;
      const fieldRotationWarning = opts.mount === 'altaz' && maxAlt >= 75;
      return {
        target: tr.target,
        start,
        end,
        grossMinutes,
        netMinutes,
        avgScore,
        minAlt,
        maxAlt,
        startAz: Math.round(slice[0].az),
        endAz: Math.round(slice.at(-1).az),
        minMoonSep,
        avgCloud,
        maxWind,
        minTemp,
        assessed: assessed.length > 0,
        meridianFlip: b.flipAt ? { at: b.flipAt, pauseMin: flipPause } : null,
        fieldRotationWarning,
        slots: slice,
      };
    });

    const unscheduled = targetResults
      .filter((_, idx) => !scheduledSet.has(idx))
      .map((tr) => ({
        target: tr.target,
        peakAlt: tr.slots.length ? Math.round(tr.peakAlt) : null,
        reason: !darkSlots.length
          ? 'Keine dunkle Nachtphase im gewählten Zeitraum'
          : tr.usableCount >= minSlots
            ? 'Zeitkonflikt mit höher bewerteten Zielen'
            : tr.usableCount > 0
              ? `Fenster kürzer als Mindestblock (${opts.minBlockMin} Min.)`
              : summarizeReason(tr.slots, opts),
      }));

    const totalNetMinutes = schedule.reduce((s, b) => s + b.netMinutes, 0);
    return {
      options: opts,
      darkStart,
      darkEnd,
      darkMinutes: darkSlots.length * 15,
      totalNetMinutes,
      schedule,
      unscheduled,
      targetResults,
    };
  }

  return { defaults, normalizeOptions, evaluateSlot, plan };
})();

if (typeof module !== 'undefined') module.exports = globalThis.AstroPlanner;
