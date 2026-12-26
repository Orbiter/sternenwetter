// Global predictions only. A site-specific transit or flyby is evaluated by the browser.
const A = require('../docs/vendor/astronomy.js');
const day = 86400000,
  end = Date.UTC(2101, 0, 1);
const iso = (t) => new Date(t).toISOString();
const date = (t) => iso(t).slice(0, 10);
const month = (s) => 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').indexOf(s);
function transits(text, target) {
  const events = [];
  for (const [, year, m, d] of text.matchAll(
    /^\s*(2\d{3}) ([A-Z][a-z]{2}) (\d\d)\s+\d\d:\d\d\s+\d\d:\d\d/gm,
  )) {
    if (+year < 2026 || +year > 2126) continue;
    const t = Date.UTC(+year, month(m), +d);
    const v = A.SearchTransit(target, new Date(t - day));
    if (Math.abs(v.peak.date - t) >= day) throw Error('Transit does not match NASA date');
    events.push({
      kind: 'transit',
      target,
      at: iso(v.peak.date),
      start: iso(v.start.date),
      end: iso(v.finish.date),
    });
  }
  if (!events.length) throw Error('Missing transit table');
  return events;
}
function query(command, start, stop, step, quantities) {
  const params = {
    COMMAND: command,
    OBJ_DATA: 'NO',
    MAKE_EPHEM: 'YES',
    EPHEM_TYPE: 'OBSERVER',
    CENTER: '500@399',
    START_TIME: iso(start).slice(0, 16).replace('T', ' '),
    STOP_TIME: iso(stop).slice(0, 16).replace('T', ' '),
    STEP_SIZE: step,
    QUANTITIES: quantities,
    CSV_FORMAT: 'YES',
    ANG_FORMAT: 'DEG',
    TIME_DIGITS: 'MINUTES',
  };
  return new URLSearchParams({
    format: 'json',
    ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, "'" + v + "'"])),
  }).toString();
}
function rows(text) {
  const { result } = JSON.parse(text);
  if (!result?.includes('GEOCENTRIC') || !result.includes('$$SOE') || !result.includes('$$EOE'))
    throw Error('Invalid Horizons table');
  return result
    .split('$$SOE')[1]
    .split('$$EOE')[0]
    .trim()
    .split('\n')
    .map((line) => {
      const [dt, , , a, b, c] = line.trim().split(',');
      const [y, m, d] = dt.split(/[- ]/);
      const t = Date.UTC(+y, month(m), +d);
      if (!Number.isFinite(t) || month(m) < 0 || !a?.trim() || !b?.trim() || !Number.isFinite(+a + +b))
        throw Error('Missing daily position');
      return [t, +a, +b, +c];
    });
}
function perihelia(text) {
  // Quantity 19 gives the heliocentric range and radial velocity. Interpolate the zero crossing.
  const table = rows(text),
    results = [];
  for (let i = 1; i < table.length; i++) {
    const [at, , v] = table[i - 1],
      [next, , w] = table[i];
    if (v < 0 && w >= 0 && next - at === day) results.push(iso(at + (day * -v) / (w - v)));
  }
  if (!results.length) throw Error('No perihelion in interval');
  return results;
}
const comets = [
  ['2014 UN271', 'C/2014 UN271 (Bernardinelli-Bernstein)', 2031],
  ['55P', '55P/Tempel-Tuttle', 2031, 2098],
  ['1P', '1P/Halley', 2061],
  ['23P', '23P/Brorsen-Metcalf', 2059],
  ['12P', '12P/Pons-Brooks', 2095],
  ['13P', '13P/Olbers', 2094],
  ['109P', '109P/Swift-Tuttle', 2126],
];
async function extend({ read, collect, approaches, from, until, candidates }) {
  for (const request of ['Mercury', 'Venus'])
    collect(await read('transits', { request }, (s) => transits(s, request)));
  for (const id of ['asteroids', 'large', 'brightNEA', 'brightestNEA', 'nearComets']) {
    const comet = id === 'nearComets';
    const start = date(comet ? until : from);
    if (start >= date(end)) continue;
    const close = await read(id, { start, end: date(end) }, approaches);
    for (const c of close.data || []) {
      if (Date.parse(c.at) >= end) continue;
      const key = id === 'nearComets' ? 'c' : 'a';
      const k = key + c.des + '-' + date(c.at);
      if (candidates.has(k)) candidates.get(k).sources.push(close.key);
      else
        candidates.set(k, {
          ...c,
          kind: comet ? 'comet' : 'asteroid',
          basis: 'approach',
          sources: [close.key],
        });
    }
  }
  for (const [des, target, first, last = first] of comets) {
    const command = 'DES=' + des + ';CAP;NOFRAG;';
    const range = await read(
      'horizons',
      {
        request: 'perihelion-' + des,
        query: query(command, Date.UTC(first - 1, 0, 1), Date.UTC(last + 2, 0, 1), '1 d', '19'),
      },
      perihelia,
    );
    for (const at of range.data || []) {
      if (Date.parse(at) < from) continue;
      const duplicate = [...candidates.values()].find(
        (c) =>
          c.kind === 'comet' && c.des === des && Math.abs(Date.parse(c.at) - Date.parse(at)) < 120 * day,
      );
      if (duplicate) duplicate.sources.push(range.key);
      else
        candidates.set('return-' + des + '-' + date(at), {
          kind: 'comet',
          basis: 'perihelion',
          target,
          des,
          at,
          sources: [range.key],
        });
    }
  }
}

// Daily Horizons positions bracket appulses. Minimize the actual angular
// separation in the bracket, including events that fall between UTC days.
async function encounters(read, start) {
  const events = [],
    bodies = [];
  if (start >= end) return events;
  for (const [name, id] of Object.entries({
    Mercury: 199,
    Venus: 299,
    Mars: 499,
    Jupiter: 599,
    Saturn: 699,
  })) {
    const { key, data } = await read(
      'horizons',
      { request: 'planet-' + name, query: query(id, start - day, end, '1 d', '2,23') },
      (s) => {
        const data = rows(s);
        if (
          data.length !== (end - start) / day + 2 ||
          !data.every(([t, , , elong], i) => t === start + (i - 1) * day && elong >= 0)
        )
          throw Error('Incomplete planet table');
        return data;
      },
    );
    if (!data) continue;
    for (const prev of bodies) {
      const great = prev.name === 'Jupiter' && name === 'Saturn';
      const gaps = data.map(([, ra, dec], i) => {
        const [, r, d] = prev.data[i],
          rad = Math.PI / 180;
        return (
          Math.acos(
            Math.min(
              1,
              Math.sin(d * rad) * Math.sin(dec * rad) +
                Math.cos(d * rad) * Math.cos(dec * rad) * Math.cos((ra - r) * rad),
            ),
          ) / rad
        );
      });
      const gap = (t) =>
        A.AngleBetween(A.GeoVector(prev.name, new Date(t), true), A.GeoVector(name, new Date(t), true));
      for (let i = 1; i < gaps.length - 1; i++) {
        if (gaps[i] > 2 || gaps[i] > gaps[i - 1] || gaps[i] >= gaps[i + 1]) continue;
        let lo = data[i - 1][0],
          hi = data[i + 1][0];
        while (hi - lo > 30000) {
          const dx = (hi - lo) / 3;
          if (gap(lo + dx) < gap(hi - dx)) hi -= dx;
          else lo += dx;
        }
        const t = Math.round((lo + hi) / 2);
        if (t < start || t >= end || (!great && (gap(t) > 0.25 || A.AngleFromSun(name, new Date(t)) < 12)))
          continue;
        events.push({
          kind: 'pair',
          target: prev.name,
          other: name,
          at: iso(t),
          closePair: true,
          sources: [prev.key, key],
        });
      }
    }
    bodies.push({ key, data, name });
  }
  return events;
}
module.exports = { extend, transits, query, perihelia, encounters };
