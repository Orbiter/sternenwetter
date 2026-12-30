// Noon boundaries are civil dates. Hours between boundaries are UTC instants.
globalThis.NightTime = (() => {
  const H = 3600000,
    formats = new Map();
  function fmt(t, zone, options) {
    const key = zone + JSON.stringify(options);
    if (!formats.has(key))
      formats.set(key, new Intl.DateTimeFormat('de-DE', { timeZone: zone, ...options }));
    return formats.get(key).format(t);
  }
  function parts(t, zone) {
    const str = fmt(t, zone, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    const [day, month, year, h, m] = str.match(/\d+/g).map(Number);
    return { day, month, year, h, m };
  }
  function noon(t, zone, delta = 0) {
    const { day, month, year } = parts(t, zone);
    const target = Date.UTC(year, month - 1, day + delta, 12);
    let at = target;
    for (let i = 0; i < 3; i++) {
      const p = parts(at, zone);
      at += target - Date.UTC(p.year, p.month - 1, p.day, p.h, p.m);
    }
    return at;
  }
  const clock = (t, z) => fmt(t, z, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  function zonedClock(t, z, withDate = false) {
    return fmt(t, z, {
      ...(withDate ? { day: '2-digit', month: '2-digit', year: 'numeric' } : {}),
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZoneName: 'short',
    });
  }
  const ambiguous = (t, z) => [t - H, t + H].some((other) => clock(t, z) === clock(other, z));
  const offset = (t, z) =>
    fmt(t, z, { hour: 'numeric', timeZoneName: 'shortOffset' }).split(' ').at(-1).replace('GMT', 'UTC');
  function label(t, z, short = false) {
    const s = clock(t, z);
    return (short && s.endsWith(':00') ? s.slice(0, 2) : s) + (ambiguous(t, z) ? ' ' + offset(t, z) : '');
  }
  function night(start, z) {
    const end = noon(start, z, 1),
      hours = [];
    // MOSMIX steps are full UTC hours, including in half- and quarter-hour zones.
    for (let t = Math.ceil(start / H) * H; t < end; t += H) hours.push(t);
    return { start, end, hours };
  }
  return { H, fmt, parts, noon, night, clock, zonedClock, label, offset };
})();
