globalThis.Ephemeris = (() => {
  const A = Astronomy,
    H = NightTime.H,
    RAD = Math.PI / 180;
  const bodies = ['Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
  function separation(a, b) {
    const h =
      Math.sin(((a.alt - b.alt) * RAD) / 2) ** 2 +
      Math.cos(a.alt * RAD) * Math.cos(b.alt * RAD) * Math.sin(((a.az - b.az) * RAD) / 2) ** 2;
    return (2 * Math.asin(Math.sqrt(Math.min(1, h)))) / RAD;
  }
  function create(place) {
    const observer = new A.Observer(place.lat, place.lon, place.elevation);
    const positions = new Map(),
      events = new Map();
    function position(body, t) {
      const key = body + t;
      if (!positions.has(key)) {
        const date = new Date(t);
        const eq = A.Equator(body, date, observer, true, true);
        const { altitude: alt, azimuth: az } = A.Horizon(date, observer, eq.ra, eq.dec, 'normal');
        const info = { alt, az };
        if (body === 'Sun') info.geometric = A.Horizon(date, observer, eq.ra, eq.dec).altitude;
        if (body === 'Moon') info.fraction = A.Illumination(body, date).phase_fraction;
        positions.set(key, info);
      }
      return positions.get(key);
    }
    function detail(body, t) {
      const date = new Date(t),
        light = A.Illumination(body, date);
      return {
        ...position(body, t),
        mag: light.mag,
        fraction: light.phase_fraction,
        phase: body === 'Moon' ? A.MoonPhase(date) : undefined,
      };
    }
    function crossings(body, start, end, dir, level) {
      const key = [body, start, end, dir, level].join('/');
      if (!events.has(key)) {
        const result = [];
        for (let t = start; t < end; ) {
          const args = [body, observer, dir, new Date(t), (end - t) / (24 * H)];
          const event = level == null ? A.SearchRiseSet(...args) : A.SearchAltitude(...args, level);
          if (!event || event.date.getTime() >= end) break;
          result.push(event.date.getTime());
          t = event.date.getTime() + 1000;
        }
        events.set(key, result);
      }
      return events.get(key);
    }
    function nextRise(body, t) {
      return A.SearchRiseSet(body, observer, 1, new Date(t), 7)?.date.getTime();
    }
    function stars(t) {
      const date = new Date(t),
        rot = A.Rotation_EQJ_HOR(date, observer);
      return Stars.map(([id, ra, dec, mag, color]) => {
        const v = A.VectorFromSphere(new A.Spherical(dec, ra * 15, 1), date);
        const h = A.HorizonFromVector(A.RotateVector(rot, v), 'normal');
        return { id, mag, color, alt: h.lat, az: h.lon };
      }).filter((s) => s.alt >= 0);
    }
    function sample(body, t) {
      const sun = position('Sun', t).geometric,
        moon = position('Moon', t);
      const target = body === 'Stars' ? { alt: 90, az: 0 } : position(body, t);
      return { sun, moon: moon.alt, fraction: moon.fraction, ...target };
    }
    function equatorial(raHours, decDeg, t) {
      const date = new Date(t);
      const rot = A.Rotation_EQJ_HOR(date, observer);
      const v = A.VectorFromSphere(new A.Spherical(decDeg, raHours * 15, 1), date);
      const h = A.HorizonFromVector(A.RotateVector(rot, v), 'normal');
      const alt = h.lat,
        az = h.lon;
      const lha = ((((A.SiderealTime(date) + place.lon / 15 - raHours) % 24) + 36) % 24) - 12;
      const sun = position('Sun', t).geometric;
      const moon = position('Moon', t);
      const target = { alt, az };
      return {
        sun,
        moon: moon.alt,
        moonAz: moon.az,
        fraction: moon.fraction,
        moonSep: separation(target, moon),
        lha,
        alt,
        az,
      };
    }
    function bodySample(body, t) {
      const s = sample(body, t);
      const moon = position('Moon', t);
      const date = new Date(t);
      const eq = A.Equator(body, date, observer, true, true);
      const lha = ((((A.SiderealTime(date) + place.lon / 15 - eq.ra) % 24) + 36) % 24) - 12;
      return {
        ...s,
        moonAz: moon.az,
        moonSep: body === 'Moon' ? 0 : separation(s, moon),
        lha,
        ra: eq.ra,
        dec: eq.dec,
      };
    }
    return { position, detail, crossings, nextRise, stars, sample, equatorial, bodySample };
  }
  return { create, bodies, separation };
})();
