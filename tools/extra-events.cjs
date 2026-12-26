// Release-only adapters. No observer, local horizon or time zone is kept.
const A = require('../docs/vendor/astronomy.js');
const H = 3600000,
  day = 24 * H;
const iso = (t) => new Date(t).toISOString();
const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
function check(ok) {
  if (!ok) throw Error('Unexpected event source format');
}

// IOTA/ES supplies UTC starts and durations, not times of maximum.
// Keep only the physical event, never the observing circumstances in the table.
function mutual(text) {
  const rows = [];
  for (const tr of text.split(/<\/tr>/i)) {
    const vals = [...tr.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((m) =>
      m[1]
        .replace(/<[^>]*>/g, '')
        .trim()
        .replace(',', '.'),
    );
    const [date, clock, duration, a, type, b, , drop] = vals;
    if (!/^20\d\d-\d\d-\d\d$/.test(date)) continue;
    const at = date + 'T' + clock + 'Z';
    check(
      /^\d\d:\d\d:\d\d$/.test(clock) &&
        /^50[1-5]$/.test(a) &&
        /^50[1-5]$/.test(b) &&
        a !== b &&
        /^(EC|OC)\([A-Za-z]\)$/.test(type) &&
        duration > 0 &&
        duration < 180 &&
        drop > 0 &&
        drop <= 100,
    );
    rows.push({
      kind: 'mutual',
      at: iso(at),
      target: a,
      other: b,
      type,
      duration: +duration,
      drop: +drop,
      id: 'mutual-' + Date.parse(at) + '-' + a + '-' + b,
    });
  }
  check(rows.length);
  return rows;
}

// NASA's fixed-width UT phase table. Select only exceptional full moons.
function moonExtremes(text) {
  let year;
  const groups = new Map();
  for (const line of text.split('\n')) {
    const start = line.match(/^ (20\d\d|2100)\s/);
    if (start) year = +start[1];
    if (!year) continue;
    const full = line.slice(44, 61).match(/^([A-Z][a-z]+)\s+(\d+)\s+(\d\d):(\d\d)/);
    if (!full) continue;
    const t = Date.UTC(year, months.indexOf(full[1]), +full[2], +full[3], +full[4]);
    check(months.includes(full[1]));
    const distance = Math.round(A.GeoMoon(new Date(t)).Length() * A.KM_PER_AU);
    if (!groups.has(year)) groups.set(year, []);
    groups.get(year).push({ kind: 'fullmoon', target: 'Moon', at: iso(t), distance });
  }
  const rows = [];
  for (const [year, moons] of groups) {
    check(moons.length === 12 || moons.length === 13);
    const nearest = moons.reduce((a, b) => (a.distance < b.distance ? a : b));
    const farthest = moons.reduce((a, b) => (a.distance > b.distance ? a : b));
    for (const [i, e] of moons.entries()) {
      const second = moons[i - 1]?.at.slice(0, 7) === e.at.slice(0, 7);
      if (second || e === nearest || e === farthest)
        rows.push({
          ...e,
          type: e === nearest ? 'nearest' : e === farthest ? 'farthest' : 'second',
          second,
        });
    }
  }
  check(rows.length);
  return rows;
}

function bright(text) {
  const rows = [];
  for (const tr of text.split('</tr>')) {
    const values = [...tr.matchAll(/<td\b[^>]*>(.*?)<\/td>/gi)].map((m) =>
      m[1].replace(/<[^>]*>/g, '').trim(),
    );
    const name = values[0]?.match(/^\((\d+)\) ([\w -]+)$/);
    if (!name || values.length !== 12 || !(+values[7] <= 10.5)) continue;
    const [d, m, y] = values[6].split(' ');
    if (!months.includes(m)) continue;
    rows.push({
      kind: 'minor',
      target: name[1] + ' ' + name[2],
      des: name[1],
      at: iso(Date.UTC(+y, months.indexOf(m), +d, 12)),
    });
  }
  check(rows.length);
  return rows;
}

// Read only UTC event identifiers and physical candidates. Source prose,
// local recommendations and position diagrams are never imported.
function annual(text, year) {
  const rows = [];
  check(text.includes('BEGIN:VCALENDAR'));
  for (const block of text
    .replace(/\r/g, '')
    .replace(/\n[ \t]/g, '')
    .split('BEGIN:VEVENT')
    .slice(1)) {
    const dt = block.match(/^DTSTART:(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/m);
    const name = block.match(/^SUMMARY:(.+)$/m)?.[1];
    if (!dt || !name || +dt[1] !== year) continue;
    const t = Date.UTC(year, +dt[2] - 1, +dt[3], +dt[4], +dt[5], +dt[6]);
    const at = iso(t);
    const rock = name.match(/^(?:Asteroid )?((\d+) [\w -]+) at opposition$/);
    const comet = name.match(/^Comet (\d+P)\/(.+?) passes perihelion$/);
    const occ = name.match(
      /^Lunar occultation of (Beta Tauri|Sigma Sagittarii|Delta Scorpii|Antares|Aldebaran|Regulus|Spica|Jupiter|Saturn|Mars|Venus|Mercury|Uranus|Neptune)$/,
    );
    const cluster = name.match(
      /^Close approach of (the Moon|Mars|Venus|Jupiter|Mercury|Saturn) and (M44|M45)$/,
    );
    const triple = name.match(
      /^Close approach of the Moon, (Mercury|Venus|Mars|Jupiter|Saturn) and (Mercury|Venus|Mars|Jupiter|Saturn)$/,
    );
    const distant = name.match(/^Conjunction of (Mercury|Venus|Mars|Jupiter|Saturn) and (Uranus|Neptune)$/);
    if (rock && +rock[2] < 10000) rows.push({ kind: 'minor', target: rock[1], des: rock[2], at });
    if (comet)
      rows.push({
        kind: 'comet',
        target: comet[1] + '/' + comet[2],
        des: comet[1],
        at,
        basis: 'perihelion',
      });
    if (occ) {
      const planet = A.Body[occ[1]] !== undefined;
      rows.push({
        kind: planet ? 'pair' : 'star',
        target: planet ? occ[1] : 'Moon',
        other: planet ? 'Moon' : occ[1],
        at,
        occultation: true,
      });
    }
    if (cluster)
      rows.push({
        kind: 'star',
        target: cluster[1] === 'the Moon' ? 'Moon' : cluster[1],
        other: cluster[2] === 'M45' ? 'Pleiades' : 'M44',
        at,
      });
    if (triple) rows.push({ kind: 'trio', target: triple[1], other: triple[2], at });
    if (distant) rows.push({ kind: 'pair', target: distant[1], other: distant[2], at });
    if (name === 'Venus at greatest brightness') {
      const peak = A.SearchPeakMagnitude('Venus', new Date(t - 20 * day));
      if (Math.abs(peak.time.date - t) < 20 * day)
        rows.push({ kind: 'brilliance', target: 'Venus', at: iso(peak.time.date), mag: peak.mag });
    }
  }
  check(rows.length);
  return rows;
}

// Reviewed additional visual streams from IMO 2027, Table 5. J2000 solar
// longitude, radiant RA and declination in degrees. No daytime-only streams.
const streams = [
  ['GUM', 298, 228, 67],
  ['ACE', 319.4, 211, -58],
  ['PPU', 33.5, 110, -45],
  ['ELY', 50, 291, 43],
  ['JBO', 90.3, 221, 48],
  ['JPE', 108, 347, 11],
  ['GDR', 125.13, 280, 51],
  ['CAP', 128, 307, -10],
  ['ERI', 135, 41, -11],
  ['KCG', 144, 286, 59],
  ['AUR', 158.6, 91, 39],
  ['SPE', 166.7, 48, 40],
  ['SLY', 170, 113, 56],
  ['OCT', 192.58, 164, 79],
  ['DRA', 195.4, 263, 56],
  ['EGE', 205, 102, 27],
  ['LMI', 211, 162, 37],
  ['AMO', 239.32, 117, 1],
  ['NOO', 246, 91, 16],
  ['AND', 254, 25, 51],
  ['PUP', 255, 123, -45],
  ['MON', 257, 100, 8],
  ['HYD', 257, 125, 2],
  ['COM', 271, 164, 29],
];
function meteorYears(bytes, start, end) {
  // Fail closed on revised working lists until the parameters are reviewed.
  check(
    require('node:crypto').createHash('sha256').update(bytes).digest('hex') ===
      '9e6b9a1609fb89ebb8571756b15670b2ccf22e64ed22ae999ff604705d773eec',
  );
  const rows = [];
  for (let y = start; y <= end; y++)
    for (const [target, lon, ra, dec] of streams) {
      const jan = Date.UTC(y, 0, 1);
      let t = jan + ((lon - 280 + 360) % 360) * day;
      for (let i = 0; i < 5; i++) {
        const v = A.RotateVector(A.Rotation_EQJ_ECL(), A.GeoVector('Sun', new Date(t), true));
        t += (((lon - A.SphereFromVector(v).lon + 540) % 360) - 180) * day;
      }
      rows.push({
        kind: 'meteor',
        target,
        at: iso(Math.round(t / H) * H),
        radiant: [ra, dec],
        approx: true,
      });
    }
  // One-off dust trail forecasts, never repeated into subsequent years.
  rows.push(
    {
      kind: 'trail',
      target: '252P/LINEAR',
      at: iso('2027-04-01T19:39Z'),
      alternate: iso('2027-04-02T02:55Z'),
      radiant: [76, -12],
      minutes: 90,
    },
    {
      kind: 'trail',
      target: 'Leonid',
      at: iso('2027-11-20T04:18Z'),
      alternate: iso('2027-11-20T04:25Z'),
      radiant: [152, 22],
      minutes: 30,
    },
  );
  return rows;
}

module.exports = { mutual, moonExtremes, annual, bright, meteorYears };
