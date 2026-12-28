// Release-time importer. No visitor locations or local visibility are persisted.
const fs = require('node:fs'),
  path = require('node:path');
const long = require('./long-events.cjs');
const extra = require('./extra-events.cjs');
const A = require('../docs/vendor/astronomy.js');
const registry = path.resolve(__dirname, '../events/sources.json');
const root = path.resolve(__dirname, '..'),
  file = path.join(root, 'events/catalog.json');
const H = 3600000,
  day = 24 * H,
  iso = (t) => new Date(t).toISOString(),
  ymd = (t) => iso(t).slice(0, 10);
const month = (s) => 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').indexOf(s);
function ensure(value, message = 'Unrecognized source format') {
  if (!value) throw Error(message);
}
function requireResults(ok) {
  if (!ok) throw Object.assign(Error('Update failed. Previous catalog retained.'), { code: 'NO_EVENT_DATA' });
}
const clean = (s) => s.replace(/<[^>]*>/g, '').trim();
function almanac(text, year) {
  let mo = -1;
  const rows = [];
  const planets = '(Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune)';
  for (const line of text.split('\n')) {
    const parts = line.match(/^(?:([A-Z][a-z]{2})|   )\s+(\d\d)\s+(\d\d)(?::(\d\d))?\s+(.+)/);
    if (!parts) continue;
    const [, mon, d, h, m, what] = parts;
    if (mon) mo = month(mon);
    if (mo < 0) continue;
    const at = iso(Date.UTC(year, mo, +d, +h, +(m || 0)));
    const met = what.match(/^(.+?) Meteor Shower/),
      planet = what.match(new RegExp('^' + planets + ' at (Opposition|Greatest Elong)'));
    const pair = what.match(
      /^(Mercury|Venus|Mars|Jupiter|Saturn) ([\d.]+)&#176;?[NS] of (Moon|Mercury|Venus|Mars|Jupiter|Saturn)/,
    );
    if (met) rows.push({ kind: 'meteor', at, target: met[1] });
    if (planet)
      rows.push({ kind: planet[2] === 'Opposition' ? 'opposition' : 'elongation', at, target: planet[1] });
    if (pair && +pair[2] <= 4)
      rows.push({
        kind: 'pair',
        at,
        target: pair[1],
        other: pair[3],
        ...(what.includes('Occn') ? { occultation: true } : {}),
      });
    const stars = '(Antares|Regulus|Aldebaran|Pollux|Spica|Pleiades)';
    const star = what.match(new RegExp('^' + stars + ' ([0-9.]+)&#176;?[NS] of Moon'));
    const encounter = what.match(new RegExp('^' + planets + ' ([0-9.]+)&#176;?[NS] of ' + stars));
    if (star && +star[2] <= 3.5) rows.push({ kind: 'star', at, target: 'Moon', other: star[1] });
    if (encounter && +encounter[2] <= 4)
      rows.push({ kind: 'star', at, target: encounter[1], other: encounter[3] });
  }
  ensure(rows.some((x) => x.kind === 'meteor'));
  return rows;
}
function eclipses(text, kind) {
  const dates = new Set(
    [...text.matchAll(/(?:LE|SE)(\d{4})([A-Z][a-z]{2})(\d\d)[A-Z]\./g)].map(([, y, m, d]) =>
      Date.UTC(+y, month(m), +d),
    ),
  );
  ensure(dates.size);
  const rows = [];
  for (const date of dates) {
    // NASA tables use dynamical time. Resolve the matching event in UTC.
    const start = new Date(date - day);
    const e = kind === 'solar' ? A.SearchGlobalSolarEclipse(start) : A.SearchLunarEclipse(start);
    if (Math.abs(e.peak.date - date) < day) rows.push({ kind, at: iso(e.peak.date), type: e.kind });
  }
  return rows;
}
function launches(text, previous) {
  const { results } = JSON.parse(text);
  ensure(Array.isArray(results));
  return results.flatMap((r) => {
    const group = r.name?.match(/Starlink Group (\d+-\d+)/i)?.[1];
    if (!group || typeof r.id !== 'string' || !Number.isFinite(Date.parse(r.net)) || !r.net.endsWith('Z'))
      return [];
    if (previous ? r.status?.id !== 3 : ![1, 2, 8].includes(r.status?.id)) return [];
    const precision = r.net_precision?.abbrev;
    if (!['SEC', 'MIN', 'HR'].includes(precision)) return [];
    return [
      {
        kind: 'starlink',
        id: r.id,
        at: iso(r.net),
        target: group,
        launched: previous,
        precision,
        designator: previous ? r.launch_designator : null,
      },
    ];
  });
}
function orbits(text, designator) {
  const data = JSON.parse(text);
  ensure(Array.isArray(data));
  return [
    ...new Map(
      data
        .filter(
          (r) =>
            r.DATA_SOURCE === 'SpaceX-E' &&
            /^STARLINK-\d+$/.test(r.OBJECT_NAME) &&
            r.OBJECT_ID.startsWith(designator) &&
            Number.isFinite(Date.parse(r.EPOCH + 'Z')) &&
            Number.isInteger(r.NORAD_CAT_ID) &&
            r.MEAN_MOTION > 12 &&
            r.MEAN_MOTION < 18 &&
            r.ECCENTRICITY >= 0 &&
            r.ECCENTRICITY < 1 &&
            [
              'INCLINATION',
              'RA_OF_ASC_NODE',
              'ARG_OF_PERICENTER',
              'MEAN_ANOMALY',
              'MEAN_MOTION',
              'ECCENTRICITY',
              'BSTAR',
              'MEAN_MOTION_DOT',
              'MEAN_MOTION_DDOT',
            ].every((k) => Number.isFinite(r[k])),
        )
        .map((r) => [r.NORAD_CAT_ID, r]),
    ).values(),
  ];
}
function approaches(text) {
  const { fields, data = [], count } = JSON.parse(text);
  ensure(Array.isArray(fields) && fields.includes('jd') && Number(count) === data.length);
  return data
    .map((row) => {
      const r = Object.fromEntries(fields.map((f, i) => [f, row[i]]));
      // CAD Julian dates are TDB. Astronomy Engine converts terrestrial days to UTC.
      const at = iso(A.AstroTime.FromTerrestrialTime(+r.jd - 2451545).date);
      return { target: r.fullname.trim(), des: r.des, at, au: +r.dist, uncertainty: r.t_sigma_f };
    })
    .filter((r) => r.au > 0 && /^[\w -]+$/.test(r.des));
}
function cometList(text) {
  const rows = [];
  for (const tr of text.split('</tr>')) {
    const cells = [...tr.matchAll(/<td\b[^>]*>(.*?)<\/td>/gi)].map((m) => clean(m[1]));
    if (cells.length !== 10 || !cells[0].includes('/')) continue;
    const [d, m, y] = cells[4].split(' ');
    if (month(m) < 0 || !Number.isFinite(+cells[5])) continue;
    rows.push({ target: cells[0], at: iso(Date.UTC(+y, month(m), +d)), mag: +cells[5] });
  }
  ensure(rows.length);
  return rows;
}
function mpc(text) {
  const list = new Map();
  for (const line of text.split('\n')) {
    const name = line.slice(102, 158).trim(),
      [y, m, d] = line.slice(14, 29).trim().split(/\s+/).map(Number);
    if (!name || !(y >= 1900 && m >= 1 && m <= 12 && d >= 1 && d < 32)) continue;
    list.set(name, {
      date: Date.UTC(y, m - 1, Math.floor(d)),
      q: Number(line.slice(30, 39)),
      h: Number(line.slice(91, 95)),
    });
  }
  ensure(list.size);
  return list;
}
function samples(text) {
  const { result } = JSON.parse(text);
  ensure(result?.includes('GEOCENTRIC') && result.includes('$$SOE') && result.includes('$$EOE'));
  const rows = result
    .split('$$SOE')[1]
    .split('$$EOE')[0]
    .trim()
    .split('\n')
    .map((line) => {
      const [dt, , , ra, dec, mag, , dist, , elong] = line.split(',').map((s) => s.trim());
      const [y, mo, d, h, m] = dt.split(/[- :]/);
      ensure(
        month(mo) >= 0 &&
          ra &&
          dec &&
          +ra >= 0 &&
          +ra <= 360 &&
          Math.abs(+dec) <= 90 &&
          +dist > 0 &&
          +elong >= 0,
      );
      return [
        Date.UTC(+y, month(mo), +d, +h, +m),
        +ra,
        +dec,
        +dist,
        +elong,
        Number.isFinite(+mag) ? +mag : null,
      ];
    });
  ensure(rows.length > 1);
  return rows;
}
async function update() {
  const sources = JSON.parse(fs.readFileSync(registry, 'utf8'));
  ensure(new Set(sources.map((s) => s.id)).size === sources.length, 'Duplicate source ID');
  const now = Date.now(),
    year = new Date(now).getUTCFullYear(),
    from = now - 35 * day,
    until = Date.UTC(year + 4, 0, 1);
  const previous = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : { events: [], sources: [] };
  const reports = [],
    events = [];
  const dates = { start: ymd(from), end: ymd(until) };
  async function read(id, params, parse) {
    const src = sources.find((s) => s.id === id);
    const url = src.url.replace(/\{(\w+)\}/g, (_, k) => params[k]);
    ensure(url.startsWith('https://') && !url.includes('undefined'));
    const key = [id, params.year || params.launch || params.decade || params.request || params.des]
      .filter(Boolean)
      .join('-');
    const report = { key, name: src.name, url, checked: iso(Date.now()) };
    reports.push(report);
    for (let attempt = 0; ; attempt++) {
      try {
        const r = await fetch(url, {
          signal: AbortSignal.timeout(id === 'almanac' ? 90000 : 30000),
          headers: { 'User-Agent': 'Sternenwetter/1.0 (static calendar release)' },
        });
        ensure(r.ok, 'HTTP ' + r.status);
        const data = parse(id === 'imo' ? Buffer.from(await r.arrayBuffer()) : await r.text());
        report.ok = true;
        report.count = data.length ?? data.size;
        console.log(key, report.count);
        return { data, key };
      } catch (e) {
        if (id === 'almanac' && !attempt && ['TimeoutError', 'TypeError'].includes(e.name)) {
          await new Promise((resolve) => setTimeout(resolve, 1500));
          report.checked = iso(Date.now());
          continue;
        }
        report.ok = false;
        report.error = e.message;
        console.warn(key, e.message);
        return { key };
      }
    }
  }
  function collect({ data, key }) {
    for (const row of data || []) events.push({ ...row, sources: [key] });
  }
  for (const src of sources) {
    const id = src.id;
    if (id === 'almanac') {
      for (let y = new Date(from).getUTCFullYear(); y < year + 4; y++)
        collect(
          await read(id, { year: y }, (s) => {
            ensure(s.includes('</html>') && s.includes('Greenwich Mean Time') && s.includes(String(y)));
            return almanac(s, y);
          }),
        );
    }
    if (['solar', 'lunar'].includes(id)) {
      for (
        let d = Math.floor((new Date(from).getUTCFullYear() - 1) / 10) * 10 + 1;
        d <= Math.max(2100, year + 3);
        d += 10
      )
        collect(await read(id, { decade: d }, (s) => eclipses(s, id)));
    }
  }
  const firstYear = new Date(from).getUTCFullYear();
  collect(await read('phemu', {}, extra.mutual));
  collect(await read('phases', {}, extra.moonExtremes));
  collect(await read('imo', {}, (b) => extra.meteorYears(b, Math.max(firstYear, 2027), year + 3)));
  const small = [];
  function add(row, key) {
    const t = Date.parse(row.at);
    if (t < from || t >= until) return;
    const dest = ['minor', 'comet'].includes(row.kind) ? small : events;
    const duplicate = dest.find(
      (e) =>
        e.kind === row.kind &&
        (row.des ? e.des === row.des : e.target === row.target && e.other === row.other) &&
        Math.abs(Date.parse(e.at) - t) < (row.des ? 10 : 1) * day,
    );
    if (duplicate) {
      if (!duplicate.sources.includes(key)) duplicate.sources.push(key);
      if (row.occultation) duplicate.occultation = true;
    } else dest.push({ ...row, sources: [key] });
  }
  for (let y = firstYear; y < year + 4; y++) {
    const annual = await read('annual', { year: y }, (text) => extra.annual(text, y));
    for (const row of annual.data || []) add(row, annual.key);
  }
  const bright = await read('bright', {}, extra.bright);
  for (const row of bright.data || []) add(row, bright.key);
  for (const id of ['previous', 'upcoming'])
    collect(await read(id, {}, (s) => launches(s, id === 'previous')));
  const pre = await read('prelaunch', {}, (s) => {
    ensure(s.includes('Starlink'));
    return [
      ...s.matchAll(/Starlink G(\d+-\d+) Pre-Launch[\s\S]{1,1400}?Launch: ([\d-]+) ([\d:]+) UTC/g),
    ].map(([, group, date, time]) => ({ group, at: iso(date + 'T' + time + 'Z') }));
  });
  const matches = await read('matches', {}, (s) => {
    const ids = new Set([...s.matchAll(/MATCHING=starlink,(\d{4}-\d{3})/g)].map((m) => m[1]));
    ensure(ids.size);
    return ids;
  });
  for (const event of events.filter((e) => e.kind === 'starlink')) {
    const p = pre.data?.find((x) => x.group === event.target);
    if (p && !event.launched) {
      event.alternate = p.at;
      event.sources.push(pre.key);
    }
    const launch = event.designator;
    if (!event.launched || now - Date.parse(event.at) > 7 * day || !/^\d{4}-\d{3}$/.test(launch)) continue;
    if (matches.data?.has(launch)) event.sources.push(matches.key);
    const gp = await read('orbits', { launch }, (s) => orbits(s, launch));
    if (gp.data?.length >= 3) {
      event.orbits = gp.data;
      event.sources.push(gp.key);
    }
  }
  const visual = await read('visual', {}, cometList),
    elements = await read('mpc', {}, mpc);
  const close = await read('comets', dates, approaches);
  const candidates = new Map();
  for (const c of visual.data || []) {
    if (c.mag > 13 || Date.parse(c.at) < from || Date.parse(c.at) > until) continue;
    const el = elements.data?.get(c.target);
    const des = c.target.match(/^(?:(\d+P)\/|[CP]\/(\d{4} [A-Z]+\d*(?:-[A-Z])?))/);
    if (!des) continue;
    const row = { ...c, kind: 'comet', des: des[1] || des[2], basis: 'perihelion', sources: [visual.key] };
    if (el && Math.abs(el.date - Date.parse(c.at)) <= day) {
      row.sources.push(elements.key);
      row.at = iso(el.date);
    }
    candidates.set(row.des, row);
  }
  for (const c of close.data || []) {
    if (candidates.has(c.des)) {
      const e = candidates.get(c.des);
      e.close = c.at;
      e.au = c.au;
      e.sources.push(close.key);
    } else candidates.set(c.des, { ...c, kind: 'comet', basis: 'approach', sources: [close.key] });
  }
  for (const row of small) {
    if (row.kind === 'minor') {
      candidates.set('minor-' + row.des + '-' + ymd(row.at), row);
      continue;
    }
    const existing = candidates.get(row.des);
    if (existing) {
      existing.sources.push(...row.sources.filter((s) => !existing.sources.includes(s)));
      continue;
    }
    const el = elements.data?.get(row.target);
    if (el && Math.abs(el.date - Date.parse(row.at)) < 2 * day) {
      row.sources.push(elements.key);
      row.at = iso(el.date);
    }
    candidates.set(row.des, row);
  }
  await long.extend({ read, collect, approaches, from, until, candidates });
  // JPL requires sequential requests. Only fetch geocentric samples, never a town.
  for (const e of candidates.values()) {
    const rock = e.kind === 'asteroid',
      minor = e.kind === 'minor',
      t = Date.parse(e.at),
      span = rock ? day : minor ? 3 * day : 32 * day;
    const command =
      rock || minor
        ? /^[0-9]+$/.test(e.des)
          ? e.des + ';'
          : 'DES=' + e.des + ';'
        : 'DES=' + e.des + (e.des.includes('-') ? ';CAP;' : ';CAP;NOFRAG;');
    const step = rock ? (e.au < 0.001 ? '2 m' : '10 m') : '6 h';
    const query = long.query(command, t - span, t + span, step, '2,9,20,23');
    const request = e.kind + '-' + e.des + '-' + ymd(e.at);
    const ephem = await read('horizons', { query, request }, samples);
    if (ephem.data) {
      if (minor && !ephem.data.some((r) => r[4] > 130 && r[5] != null && r[5] <= 11)) continue;
      e.samples = ephem.data;
      e.sources.push(ephem.key);
    }
    events.push(e);
  }
  for (const pair of await long.encounters(read, Date.UTC(firstYear, 0, 1))) {
    // Right-ascension conjunctions and closest angular separation often
    // straddle midnight. Keep one event and the more precise appulse.
    const existing = events.find(
      (e) =>
        e.kind === 'pair' &&
        [e.target, e.other].includes(pair.target) &&
        [e.target, e.other].includes(pair.other) &&
        Math.abs(Date.parse(e.at) - Date.parse(pair.at)) < 2 * day,
    );
    if (existing) Object.assign(existing, pair, { sources: [...existing.sources, ...pair.sources] });
    else events.push(pair);
  }
  const byId = new Map();
  for (const e of events) {
    const t = Date.parse(e.at);
    const longRange = ['asteroid', 'comet', 'solar', 'lunar', 'transit'].includes(e.kind) || e.closePair;
    if (t < from || (t >= until && !longRange)) continue;
    e.id =
      e.id ||
      [e.kind, e.target, e.other, e.at.slice(0, 10)]
        .filter(Boolean)
        .join('-')
        .replace(/[^\w-]/g, '');
    if (!byId.has(e.id)) byId.set(e.id, { ...e, updated: iso(now) });
  }
  // Only this run's responses can establish success. Retained events add older reports below.
  requireResults(reports.some((r) => r.ok));
  // Preserve recent history and explicitly mark failed source refreshes.
  for (const old of previous.events) {
    if (byId.has(old.id) || Date.parse(old.at) < from) continue;
    const failed = reports.some((r) => !r.ok && old.sources.includes(r.key));
    if (failed || Date.parse(old.at) < now) {
      byId.set(old.id, { ...old, archived: !failed, unverified: failed });
      for (const key of old.sources)
        if (!reports.some((r) => r.key === key)) reports.push(previous.sources.find((s) => s.key === key));
    }
  }
  requireResults(byId.size);
  const result = {
    updated: iso(now),
    sources: reports,
    events: [...byId.values()].sort((a, b) => a.at.localeCompare(b.at)),
  };
  const { recordChecks, saveRegistry } = require('./event-paths.cjs');
  const registryFile = path.join(root, 'events/published.json');
  const publications = recordChecks(JSON.parse(fs.readFileSync(registryFile, 'utf8')), result);
  fs.writeFileSync(file + '.tmp', JSON.stringify(result, null, 2) + '\n');
  fs.renameSync(file + '.tmp', file);
  saveRegistry(registryFile, publications);
  console.log(result.events.length, 'events', reports.filter((r) => !r.ok).length, 'failed sources');
  return result;
}
module.exports = { almanac, eclipses, launches, orbits, approaches, cometList, mpc, samples, update };
if (require.main === module)
  update()
    .then(() => require('./build.cjs'))
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    });
