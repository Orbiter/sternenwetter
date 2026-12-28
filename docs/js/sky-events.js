// Transform global events into local geometry. All public timestamps are Unix milliseconds.
globalThis.SkyEvents = (() => {
  const A = Astronomy,
    H = 3600000,
    day = 24 * H,
    rad = Math.PI / 180;
  // Approximate peak radiant RA and declination in degrees, IMO 2027 calendar, Table 5.
  const radiants = {
    Quadrantid: [230, 49],
    Lyrid: [271, 34],
    'Eta-Aquarid': [338, -1],
    'Delta-Aquarid': [340, -16],
    Perseid: [48, 58],
    Orionid: [95, 16],
    'S Taurid': [52, 15],
    'N Taurid': [58, 22],
    Leonid: [152, 22],
    Geminid: [112, 33],
    Ursid: [217, 76],
  };
  const observer = (p) => new A.Observer(p.lat, p.lon, p.elevation);
  function separation(a, b) {
    const h =
      Math.sin(((a.alt - b.alt) * rad) / 2) ** 2 +
      Math.cos(a.alt * rad) * Math.cos(b.alt * rad) * Math.sin(((a.az - b.az) * rad) / 2) ** 2;
    return (2 * Math.asin(Math.sqrt(Math.min(1, h)))) / rad;
  }
  function fromRa(obs, t, ra, dec, au) {
    const date = new Date(t);
    if (au) {
      // Horizons apparent coordinates are geocentric and equatorial of date.
      const obj = A.VectorFromSphere(new A.Spherical(dec, ra, au), date);
      const here = A.ObserverVector(date, obs, true);
      const eq = A.EquatorFromVector(new A.Vector(obj.x - here.x, obj.y - here.y, obj.z - here.z, date));
      ra = eq.ra * 15;
      dec = eq.dec;
    }
    const v = A.Horizon(date, obs, ra / 15, dec, 'normal');
    return { alt: v.altitude, az: v.azimuth };
  }
  // HIP identifiers in the bundled HYG catalog. Alcyone is a finder
  // for the Pleiades. M44 uses the cluster center (J2000).
  const hip = {
    Antares: 80763,
    Spica: 65474,
    Regulus: 49669,
    Aldebaran: 21421,
    Pollux: 37826,
    Pleiades: 17702,
    'Beta Tauri': 25428,
    'Sigma Sagittarii': 92855,
    'Delta Scorpii': 78401,
  };
  const fixed = new Map();
  function starAt(name, obs, at, star) {
    if (!star && !fixed.has(name)) {
      const entry =
        name === 'M44' ? [0, 8.67, 19.67] : globalThis.Stars?.find((row) => row[0] === hip[name]);
      if (!entry) return;
      fixed.set(name, entry);
    }
    const [, ra, dec] = star ? [0, star.ra / 15, star.dec] : fixed.get(name);
    const date = new Date(at);
    const vector = A.VectorFromSphere(new A.Spherical(dec, ra * 15, 1), date);
    const h = A.HorizonFromVector(A.RotateVector(A.Rotation_EQJ_HOR(date, obs), vector), 'normal');
    return { alt: h.lat, az: h.lon };
  }
  // SearchLocalSolarEclipse skips invisible eclipses. Reuse its next match
  // for intervening global events, but never across observers.
  const nextSolar = new WeakMap();
  function localSolar(sky, obs, t) {
    let saved = nextSolar.get(sky);
    if (!saved || t < saved.from || t > +saved.local.peak.time.date + day) {
      saved = { from: t, local: A.SearchLocalSolarEclipse(new Date(t - day), obs) };
      nextSolar.set(sky, saved);
    }
    return saved.local;
  }
  function transit(e, obs, sky, now) {
    const choice = { candidates: [], step: 60000 };
    // Geocentric contact times only bound the search. Check topocentric
    // apparent disk overlap and daylight separately at each minute.
    const start = Math.ceil(Math.max(now, Date.parse(e.start) - 1800000) / 60000) * 60000;
    for (let at = start; at <= Date.parse(e.end) + 1800000; at += 60000) {
      const sun = sky.position('Sun', at);
      if (sun.geometric <= 0) continue;
      const date = new Date(at);
      const eq = A.Equator('Sun', date, obs, true, true);
      const planet = A.Equator(e.target, date, obs, true, true);
      const gap = A.AngleBetween(eq.vec, planet.vec);
      const radius = (km, dist) => Math.asin(km / (dist * A.KM_PER_AU)) / rad;
      const solar = radius(695700, eq.dist);
      if (gap > solar + radius(e.target === 'Mercury' ? 2440 : 6052, planet.dist)) continue;
      const point = { at, ...sun, weight: (-100 * gap) / solar };
      choice.candidates.push(point);
      if (!choice.peak || point.weight > choice.peak.weight) choice.peak = point;
    }
    if (choice.peak) {
      // A sunset can split a long event at polar latitudes.
      for (let i = 0; i < choice.candidates.length; ) {
        let j = i;
        const points = choice.candidates;
        while (points[j + 1]?.at === points[j].at + 60000) j++;
        for (let k = i; k <= j; k++) Object.assign(points[k], { start: points[i].at, end: points[j].at });
        i = j + 1;
      }
    }
    return choice;
  }
  // Beyond any hourly forecast, test the maximum first and stop as soon
  // as the nearest visible minute is found. Revisit before forecast range.
  function* offsets(minutes, distant) {
    if (distant) {
      yield 0;
      for (let i = 1; i <= minutes; i++) {
        yield -i;
        yield i;
      }
    } else for (let i = -Math.floor(minutes); i <= minutes; i++) yield i;
  }
  const planning = 14 * day;
  const lunarEclipses = new Map();
  function lunarEclipse(at) {
    if (!lunarEclipses.has(at)) lunarEclipses.set(at, A.SearchLunarEclipse(new Date(at - day)));
    return lunarEclipses.get(at);
  }
  const lunarVisible = (sky, at) =>
    sky.position('Moon', at).alt >= 1 && sky.position('Sun', at).geometric <= 0;
  // The regional eclipse pages cover one continuous visible interval per station.
  // Refine rise/set or twilight within the physical penumbral contacts.
  function lunarWindow(event, sky) {
    const at = Date.parse(event.at);
    const eclipse = lunarEclipse(at);
    const peak = +eclipse.peak.date;
    if (Math.abs(peak - at) > 60000 || eclipse.kind !== event.type) throw Error('Review lunar eclipse ' + event.id);
    const radius = Math.round(eclipse.sd_penum * 60000);
    const first = peak - radius, end = peak + radius;
    let visible = [peak, first, end - 1].find((t) => lunarVisible(sky, t));
    if (visible === undefined) {
      visible = first;
      while (visible < end && !lunarVisible(sky, visible)) visible += 60000;
      if (visible >= end) return null;
    }
    function edge(outside, inside) {
      while (Math.abs(inside - outside) > 1) {
        const mid = Math.floor((inside + outside) / 2);
        if (lunarVisible(sky, mid)) inside = mid;
        else outside = mid;
      }
      return inside;
    }
    return {
      start: lunarVisible(sky, first) ? first : edge(first, visible),
      end: lunarVisible(sky, end - 1) ? end : edge(end, visible) + 1,
    };
  }
  function minorPosition(obs, at, a, b) {
    const f = (at - a[0]) / (b[0] - a[0]);
    const mix = (k) => a[k] + f * (b[k] - a[k]);
    const ra = a[1] + f * (((b[1] - a[1] + 540) % 360) - 180);
    const obj = fromRa(obs, at, ra, mix(2), mix(3));

    const mag = a[5] != null && b[5] != null ? mix(5) : null;
    return { ...obj, mag };
  }
  // The graph also needs positions below a cutoff. Only the original
  // local candidate list establishes actual phases and observation windows.
  function position(e, p, sky, at) {
    const obs = observer(p),
      kind = e.kind;
    if (['solar', 'transit'].includes(kind)) return sky.position('Sun', at);
    if (['lunar', 'fullmoon'].includes(kind)) return sky.position('Moon', at);
    if (kind === 'mutual') return sky.position('Jupiter', at);
    if (['iss', 'starlink', 'satellite'].includes(kind) || e.target === 'Stars') return;
    if (['meteor', 'trail'].includes(kind)) {
      const r = e.radiant || radiants[e.target];
      return r && fromRa(obs, at, ...r);
    }
    if (['minor', 'asteroid', 'comet'].includes(kind)) {
      const i = e.samples?.findIndex((b) => b[0] >= at);
      if (i == null || i < 0) return;
      const a = e.samples[Math.max(0, i - 1)],
        b = e.samples[Math.max(1, i)];
      if (!b || a[0] > at || b[0] - a[0] > 6 * H) return;
      return minorPosition(obs, at, a, b);
    }
    if (kind === 'fixed') return starAt(e.target, obs, at, e.star);
    const obj = sky.position(e.target, at);
    if (!['pair', 'trio', 'star'].includes(kind)) return obj;
    const other = kind === 'star' ? starAt(e.other, obs, at, e.star) : sky.position(e.other, at);
    if (!other) return;
    return kind === 'trio'
      ? { ...sky.position('Moon', at), companions: [obj, other] }
      : { ...obj, companions: [other] };
  }
  function best(e, p, sky, now, detailed) {
    const t = Date.parse(e.at),
      obs = observer(p),
      kind = e.kind;
    const choice = { candidates: [] };
    function consider(at, obj, weight, extra = {}) {
      if (at < now || obj.alt < 10 || !Number.isFinite(weight)) return;
      const candidate = { at, ...obj, weight, ...extra };
      choice.candidates.push(candidate);
      if (!choice.peak || choice.peak.weight < weight) choice.peak = candidate;
    }
    if (kind === 'mutual') {
      const end = t + Math.round(e.duration * 60000);
      // The listed instant is first contact. The midpoint is not a predicted maximum.
      const start = Math.max(now, t);
      if (start >= end) return choice;
      const at = Math.ceil(start / 1000) * 1000;
      if (at >= end || sky.position('Sun', at).geometric > -6) return choice;
      choice.step = 10000;
      for (let time = at; time < end; time += choice.step)
        if (sky.position('Sun', time).geometric <= -6)
          consider(time, sky.position('Jupiter', time), 1, { start: at, end });
      return choice;
    }
    if (kind === 'transit') return transit(e, obs, sky, now);
    const distant = !detailed && t > now + planning;
    if (kind === 'solar') {
      choice.step = 60000;
      const local = localSolar(sky, obs, t);
      if (!local || Math.abs(local.peak.time.date - t) > day) return choice;
      const start = +local.partial_begin.time.date,
        end = +local.partial_end.time.date;
      const peak = +local.peak.time.date;
      // Search within the actual local contacts, including a partial phase near sunrise.
      const duration = Math.max(peak - start, end - peak);
      for (const i of offsets(duration / 60000, distant)) {
        const at = peak + i * 60000;
        if (at < now || at < start || at > end) continue;
        const obj = sky.position('Sun', at);
        if (obj.alt <= 0) continue;
        const candidate = {
          at,
          start,
          end,
          ...obj,
          type: local.kind,
          portion: local.obscuration,
          maximum: peak,
          weight: (-100 * Math.abs(at - peak)) / duration,
        };
        choice.candidates.push(candidate);
        if (!choice.peak || candidate.weight > choice.peak.weight) choice.peak = candidate;
        if (distant) break;
      }
      return choice;
    }
    if (kind === 'lunar') {
      choice.step = 60000;
      const l = lunarEclipse(t);
      const span = l.sd_penum * 60000;
      for (const i of offsets(span / 60000, distant)) {
        const at = t + i * 60000;
        if (at < now || !lunarVisible(sky, at)) continue;
        const moon = sky.position('Moon', at);
        const candidate = {
          weight: (-100 * Math.abs(i)) / l.sd_penum,
          at,
          ...moon,
          offset: Math.abs(i),
          type: Math.abs(i) < l.sd_total ? 'total' : Math.abs(i) < l.sd_partial ? 'partial' : 'penumbral',
        };
        choice.candidates.push(candidate);
        if (!choice.peak || candidate.weight > choice.peak.weight) choice.peak = candidate;
        if (distant) break;
      }
      return choice;
    }
    if (['comet', 'asteroid', 'minor'].includes(kind)) {
      if (!e.samples?.length || e.target.startsWith('D/')) return { reason: 'unknown' };
      const step = kind === 'asteroid' ? 600000 : detailed ? H / 4 : H;
      choice.step = step;
      for (let i = 0; i < e.samples.length - 1; i++) {
        const a = e.samples[i],
          b = e.samples[i + 1];
        if (b[0] < now || b[0] - a[0] > 6 * H || Math.min(a[4], b[4]) < 25) continue;
        for (let at = a[0]; at < b[0]; at += step) {
          if (at < now || sky.position('Sun', at).geometric > -12) continue;
          const obj = minorPosition(obs, at, a, b);
          if (obj.alt < 10) continue;
          const mag = obj.mag;
          const proximity = Math.abs(at - t) / (kind === 'asteroid' ? H : day);
          consider(
            at,
            obj,
            Math.min(50, obj.alt) - proximity * (kind === 'comet' ? 1.5 : 4) - (mag ?? 0) * 2,
            { mag },
          );
        }
      }
      return choice;
    }
    const encounter = ['pair', 'trio', 'star'].includes(kind);
    const meteor = kind === 'meteor' || kind === 'trail';
    const deep =
      meteor || kind === 'star' || [e.target, e.other].some((k) => ['Uranus', 'Neptune'].includes(k));
    const span = encounter ? (e.target === 'Moon' || e.other === 'Moon' || kind === 'trio' ? 8 : 20) : 18;
    const step =
      kind === 'trail'
        ? 5
        : encounter
          ? 15
          : kind === 'elongation' || kind === 'brilliance' || (kind === 'meteor' && !e.approx)
            ? 10
            : 30;
    const stride = detailed ? Math.min(step, 15) : step;
    choice.step = stride * 60000;
    const centers = kind === 'trail' ? [t, Date.parse(e.alternate)] : [t];
    // Sample all reviewed meteor nights, keeping the grid anchored to the reference time.
    const nights = kind === 'meteor' && globalThis.EventRuntime?.publication(e)?.windows;
    const radius = nights
      ? Math.ceil(Math.max(t - Date.parse(nights[0].startsAt), Date.parse(nights.at(-1).endsAt) - t) /
          choice.step) * stride
      : kind === 'trail' ? e.minutes : span * 60;
    for (const center of centers)
      for (let i = -radius; i <= radius; i += stride) {
        const at = center + i * 60000;
        if (at < now || sky.position('Sun', at).geometric > (deep ? -12 : -6)) continue;
        if (meteor) {
          const radiant = e.radiant || radiants[e.target];
          if (!radiant) continue;
          const obj = fromRa(obs, at, ...radiant);
          const moon = sky.position('Moon', at);
          consider(
            at,
            obj,
            obj.alt -
              Math.abs(i) / (kind === 'trail' ? 3 : 30) -
              0.5 * moon.fraction * Math.max(0, moon.alt),
            { moon },
          );
          continue;
        }
        const obj = sky.position(e.target, at);
        if (obj.alt < 10) continue;
        if (encounter) {
          const other = kind === 'star' ? starAt(e.other, obs, at, e.star) : sky.position(e.other, at);
          if (!other || other.alt < 10) continue;
          const gap = separation(obj, other);
          // Do not suggest looking for an object behind the lunar disc.
          if (kind === 'trio') {
            const moon = sky.position('Moon', at);
            const d1 = separation(obj, moon),
              d2 = separation(other, moon);
            const width = Math.max(gap, d1, d2);
            if (moon.alt >= 10 && Math.min(d1, d2) > 0.3 && width <= 6)
              consider(at, moon, -width, { gap: width, companions: [obj, other] });
          } else if (gap <= 4 && (gap > 0.3 || !(e.target === 'Moon' || e.other === 'Moon'))) {
            consider(at, obj, -gap, { gap, companions: [other] });
          }
        } else consider(at, obj, obj.alt - Math.abs(i) / 80);
      }
    return choice;
  }
  // Reject any intersection with the Earth's apparent disk, including penumbra.
  function sunlit(pos, sun) {
    const r = Math.hypot(pos.x, pos.y, pos.z);
    if (r < 6379) return false;
    const dot = -(pos.x * sun[0] + pos.y * sun[1] + pos.z * sun[2]) / (r * Math.hypot(...sun));
    return dot < Math.cos(Math.asin(6378.137 / r) + 0.0048);
  }
  function cluster(points) {
    for (const a of points) {
      const close = points.filter((b) => {
        const d = separation(a, b);
        return d >= 0.1 && d <= 12;
      });
      for (let i = 0; i < close.length; i++)
        for (let j = i + 1; j < close.length; j++) {
          const gap = separation(close[i], close[j]);
          if (gap >= 0.1 && gap <= 12) return { ...a, companions: [close[i], close[j]] };
        }
    }
  }
  function trains(e, p, sky, now) {
    if (!e.launched || Date.parse(e.at) > now) return { reason: 'launch' };
    if (!e.orbits?.length) return { reason: 'noOrbit' };
    const S = satellite,
      launch = Date.parse(e.at);
    const sats = e.orbits
      .map((o) => ({
        epoch: Date.parse(o.EPOCH + 'Z'),
        inclination: Math.min(o.INCLINATION, 180 - o.INCLINATION),
        sat: S.json2satrec(o),
      }))
      .filter((o) => Math.abs(now - o.epoch) <= day && o.epoch >= launch && o.epoch <= now + H);
    if (sats.length < 3 || now > launch + 7 * day) return { reason: 'expired' };
    const finish = Math.min(
      now + day,
      launch + 7 * day,
      sats.map((o) => o.epoch).sort((a, b) => b - a)[2] + day,
    );
    const site = { latitude: p.lat * rad, longitude: p.lon * rad, height: p.elevation / 1000 };
    const passes = [];
    if (sats.some((o) => o.inclination + 20 >= Math.abs(p.lat))) {
      for (let at = Math.ceil(now / 20000) * 20000; at < finish; at += 20000) {
        if (sky.position('Sun', Math.floor(at / 60000) * 60000).geometric > -5.5) continue;
        const date = new Date(at),
          gmst = S.gstime(date),
          sun = S.sunPos(S.jday(date)).rsun;
        const points = [];
        for (const o of sats) {
          if (Math.abs(at - o.epoch) > day) continue;
          const pos = S.propagate(o.sat, date)?.position;
          if (!pos || !sunlit(pos, sun)) continue;
          const look = S.ecfToLookAngles(site, S.eciToEcf(pos, gmst));
          if (look.elevation / rad >= 15)
            points.push({ alt: look.elevation / rad, az: look.azimuth / rad });
        }
        if (points.length < 3 || sky.position('Sun', at).geometric > -6) continue;
        const group = cluster(points);
        if (!group) continue;
        let pass = passes.at(-1);
        if (!pass || at - pass.end > 20000) {
          pass = { ...group, start: at, at, end: at, samples: [] };
          passes.push(pass);
        }
        pass.samples.push({ ...group, at, weight: group.alt });
        pass.end = at;
        if (group.alt > pass.alt) Object.assign(pass, group, { at });
      }
    }
    const valid = passes.filter((pass) => pass.end > pass.start);
    return { passes: valid, peak: valid[0], finish, reason: valid.length ? null : 'noPass' };
  }
  // Geometry is immutable for a given observer until the first candidate passes.
  const observers = new WeakMap();
  const detailedObservers = new WeakMap();
  function local(e, p, sky, now, detailed = false) {
    if (e.archived || e.unverified) return { reason: 'unknown' };
    if (e.kind === 'starlink') return trains(e, p, sky, now);
    const page = globalThis.EventRuntime?.publication(e);
    if (!page) return geometry(e, p, sky, now, detailed);
    const current = EventRuntime.status(page, now);
    if (!current.canPlan || e.withdrawn) return { reason: 'unknown' };
    return EventRuntime.constrain(geometry(e, p, sky, now, detailed), current);
  }
  function geometry(e, p, sky, now, detailed) {
    const store = detailed ? detailedObservers : observers;
    if (!store.has(sky)) store.set(sky, new WeakMap());
    const cache = store.get(sky),
      saved = cache.get(e);
    if (saved && now >= saved.from && now <= saved.until) return saved.choice;
    const choice = best(e, p, sky, now, detailed);
    let until = choice.candidates?.reduce((a, c) => Math.min(a, c.at), Infinity) ?? Infinity;
    const refresh = Date.parse(e.at) - planning;
    if (['solar', 'lunar'].includes(e.kind) && now < refresh) until = Math.min(until, refresh - 1);
    cache.set(e, { choice, from: now, until });
    return choice;
  }
  return { local, position, fromRa, sunlit, separation, cluster, radiants, lunarWindow };
})();
