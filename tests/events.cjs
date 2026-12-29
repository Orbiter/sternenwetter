const test = require('node:test'),
  assert = require('node:assert/strict');
const importer = require('../tools/update-events.cjs');
const catalog = require('../events/catalog.json');
global.Astronomy = require('../docs/vendor/astronomy.js');
global.satellite = require('../docs/vendor/satellite.js');
for (const f of ['catalog', 'time', 'ephemeris', 'sky-events', 'de', 'observation', 'event-calendar'])
  require('../docs/js/' + f);
const hh = Catalog.find((c) => c.title === 'Hamburg'),
  sky = Ephemeris.create(hh);
const now = Date.parse('2026-12-26T07:22:49Z');
test('the published collection is global, unique and traced to source requests', () => {
  require('../docs/js/event-data.js');
  assert.deepEqual(EventData, catalog);
  const keys = new Set(catalog.sources.map((s) => s.key));
  assert.equal(new Set(catalog.events.map((e) => e.id)).size, catalog.events.length);
  for (const e of catalog.events) {
    for (const k of ['town', 'timezone', 'lat', 'lon', 'observer', 'alt', 'az']) assert.ok(!(k in e));
    assert.ok(Number.isFinite(Date.parse(e.at)) && e.at.endsWith('Z'));
    assert.ok(e.sources.length && e.sources.every((k) => keys.has(k)));
    if (e.samples) assert.ok(e.samples.every((a, i) => !i || a[0] > e.samples[i - 1][0]));
  }
});
test('source adapters use UTC and reject unsupported launch precision or incorrect orbital groups', () => {
  const rows = importer.almanac(
    'Jan 04  04     Quadrantid Meteor Shower\n    24  00:24  Jupiter 1.5&#176N of Moon',
    2027,
  );
  assert.deepEqual(
    rows.map((x) => x.at),
    ['2027-01-04T04:00:00.000Z', '2027-01-24T00:24:00.000Z'],
  );
  const launch = {
    id: 'a',
    name: 'Falcon | Starlink Group 1-3',
    net: '2027-01-04T04:00:00Z',
    net_precision: { abbrev: 'MIN' },
    status: { id: 1 },
  };
  const data = JSON.stringify({
    results: [launch, { ...launch, net_precision: { abbrev: 'M' } }, { ...launch, status: { id: 4 } }],
  });
  assert.equal(importer.launches(data, false).length, 1);
  assert.equal(
    importer.orbits(
      '[{"DATA_SOURCE":"SpaceX-E","OBJECT_NAME":"STARLINK-123","OBJECT_ID":"2026-222A"}]',
      '2026-111',
    ).length,
    0,
  );
  assert.throws(() => importer.samples('{}'));
  assert.throws(() => importer.cometList('temporary failure'));
});
test('same global solar eclipse is partial in Hamburg and absent in Sydney', () => {
  const e = { kind: 'solar', at: '2027-08-02T10:06:00Z' };
  const local = SkyEvents.local(e, hh, sky, now).peak;
  assert.equal(local.type, 'partial');
  assert.ok(local.portion > 0.3 && local.portion < 0.4);
  const s = { lat: -33.87, lon: 151.21, elevation: 0 };
  assert.ok(!SkyEvents.local(e, s, Ephemeris.create(s), now).peak);
});
test('geocentric 2P/Encke samples reproduce Horizons topocentric apparent coordinates', () => {
  const e = {
    kind: 'comet',
    target: '2P/Encke',
    at: '2027-02-10T00:00:00Z',
    samples: [
      [1800187200000, 337.1584, 1.12576, 0.76888351029998, 43.096, 14.658],
      [1800208800000, 337.0999, 1.05893, 0.76645908082869, 42.7644, 14.638],
    ],
  };
  const local = SkyEvents.local(e, hh, sky, Date.parse('2027-01-17T17:00:00Z')).peak;
  assert.ok(Math.abs(local.alt - 25.930896) < 0.002);
  assert.ok(Math.abs(local.az - 231.505084) < 0.002);
  assert.ok(!SkyEvents.local({ ...e, samples: undefined }, hh, sky, now).peak);
  assert.ok(
    !SkyEvents.local({ ...e, samples: e.samples.map((x) => [...x.slice(0, 4), 8, 3]) }, hh, sky, now).peak,
  );
});
test('a launch, old elements, shadow or one bright satellite cannot make a Sky Train', () => {
  const e = { kind: 'starlink', at: '2026-12-25T01:00:00Z' };
  assert.equal(SkyEvents.local(e, hh, sky, now).reason, 'launch');
  e.launched = true;
  assert.equal(SkyEvents.local(e, hh, sky, now).reason, 'noOrbit');
  e.orbits = [
    {
      EPOCH: '2026-12-25T02:00:00',
      INCLINATION: 30,
      MEAN_MOTION: 15.9,
      MEAN_ANOMALY: 0,
      ECCENTRICITY: 0.0001,
      RA_OF_ASC_NODE: 70,
      ARG_OF_PERICENTER: 45,
      BSTAR: 0,
      MEAN_MOTION_DOT: 0,
      MEAN_MOTION_DDOT: 0,
      NORAD_CAT_ID: 100,
    },
  ];
  assert.equal(SkyEvents.local(e, hh, sky, now).reason, 'expired');
  assert.equal(SkyEvents.sunlit({ x: -6900, y: 0, z: 0 }, [1, 0, 0]), false);
  assert.equal(SkyEvents.sunlit({ x: 6900, y: 0, z: 0 }, [1, 0, 0]), true);
  const points = [359, 1, 3].map((az) => ({ az, alt: 35 }));
  assert.ok(!SkyEvents.cluster(points.slice(0, 1)));
  assert.ok(SkyEvents.cluster(points));
  assert.ok(!SkyEvents.cluster([points[0], points[0], points[2]]));
});
test('meteor times include Moon interference, and ICS excludes non-local events', () => {
  const events = [
    { kind: 'meteor', id: 'qua', target: 'Quadrantid', at: '2027-01-04T04:00:00Z' },
    {
      kind: 'starlink',
      id: 's',
      target: '15-21',
      at: '2026-12-26T20:00:00Z',
      updated: '2026-12-26T07:00:00Z',
    },
  ];
  const rows = EventCalendar.derive({ events }, hh, sky, now);
  assert.ok(rows.find((r) => r.e.id === 'qua').peak.moon.fraction >= 0);
  const calendar = EventCalendar.ics(rows, 'Europe/Berlin', 'Hamburg', now);
  assert.match(calendar, /SUMMARY:Quadrantiden/);
  assert.doesNotMatch(calendar, /Starlink/);
  assert.ok(calendar.split('\r\n').every((l) => Buffer.byteLength(l) <= 75));
});
for (const f of ['places', 'laufwetter', 'ranking']) require('../docs/js/' + f);
test('calendar chooses a dry hour over an astronomical peak in rain and exports that instant', () => {
  const forecast = Laufwetter.parse(require('./hamburg.json'));
  const ctx = { forecast, status: 'fresh', now: forecast.issue + 3600000 };
  const e = { id: 'meteor-fixture', at: '2026-12-27T21:30:00Z', kind: 'meteor', target: 'Quadrantid' };
  const preferred = {
    alt: 65,
    az: 38,
    at: forecast.start + 5400000,
    weight: 62,
    moon: { alt: -10, fraction: 1 },
  };
  const earlier = { ...preferred, at: preferred.at - 3600000, weight: 60 };
  const plan = Ranking.event(e.kind, preferred, [earlier, preferred], ctx);
  assert.equal(plan.peak.at, earlier.at);
  assert.equal(plan.weather.rain, 0);
  assert.equal(plan.weather.cloud, 30);
  assert.equal(plan.weather.reason, 'good');
  assert.ok(plan.recommended);
  const ics = EventCalendar.ics([{ e, ...plan }], hh.timezone, hh.title, ctx.now);
  assert.match(ics, /DTSTART:20261227T203000Z/);
  assert.match(ics, /Empfohlen/);
  const fixed = Ranking.event('starlink', preferred, undefined, ctx);
  assert.equal(fixed.weather.reason, 'rain');
  assert.ok(fixed.blocked);
  assert.doesNotMatch(EventCalendar.ics([{ e, ...fixed }], hh.timezone, hh.title, ctx.now), /BEGIN:VEVENT/);
});
test('calendar never recommends times from gaps, stale data, heavy cloud or outside coverage', () => {
  const forecast = Laufwetter.parse(require('./hamburg.json'));
  const point = { at: forecast.start + 1800000, alt: 65, weight: 50 };
  const ctx = { forecast, status: 'fresh', now: forecast.issue + 3600000 };
  for (const status of ['stale', 'offline', 'far', 'loading']) {
    const plan = Ranking.event('comet', point, [], { ...ctx, status });
    assert.ok(!plan.recommended);
    assert.equal(plan.weather.reason, status);
  }
  assert.equal(Ranking.event('comet', { ...point, at: forecast.end }, [], ctx).weather.reason, 'outside');
  forecast.rows.get(forecast.start).N = 100;
  forecast.rows.get(forecast.start + 3600000).N = 100;
  assert.equal(Ranking.event('comet', point, [], ctx).weather.reason, 'cloud');
  forecast.rows.delete(forecast.start);
  assert.equal(Ranking.event('comet', point, [], ctx).weather.reason, 'missing');
});
test('the actual hour bounds distinguish later plans from gaps and keep earlier valid observing times', () => {
  const H = NightTime.H;
  const start = Date.parse('2026-12-27T18:00Z');
  const end = start + 2 * H;
  const rows = new Map([0, 1, 2].map((i) => [start + i * H, { N: 0, RR1c: 0 }]));
  const ctx = { now: start - H, status: 'fresh', forecast: { issue: start - H, start, end, rows } };
  const point = (at) => ({ at, weight: 10, alt: 65 });
  const evaluate = (at, other = []) => Ranking.event('comet', point(at), [point(at), ...other], ctx);
  assert.equal(evaluate(start - 1).weather.reason, 'before');
  assert.equal(evaluate(start).weather.reason, 'good');
  assert.equal(evaluate(end - 1).weather.reason, 'good');
  assert.equal(evaluate(end).weather.reason, 'outside');
  assert.equal(evaluate(end, [point(end - 1)]).peak.at, end - 1);
  rows.delete(start + H);
  assert.equal(evaluate(end - 1).weather.reason, 'missing');
  assert.equal(evaluate(end, [point(end - 1)]).weather.reason, 'outside');
  const distant = point(start + 365 * 24 * H);
  assert.equal(
    Ranking.event('comet', distant, [], { now: start, status: 'offline' }).weather.reason,
    'outside',
  );
});

test('all bundled stations match the reviewed catalog and retain source timestamps', () => {
  const fs = require('node:fs');
  for (const p of Catalog) {
    const file = fs.readFileSync(require.resolve('../docs/weather/' + p.stationId + '.js'), 'utf8');
    const { meta, retrieved, values } = JSON.parse(file.match(/Laufwetter.receive\((.*)\);/)[1]);
    assert.equal(meta.stationId, p.stationId);
    assert.equal(meta.title, p.title);
    assert.ok(values.length > 1);
    assert.ok(!meta.issueTime || Date.parse(meta.issueTime) <= retrieved);
    assert.ok(values.every(([t], i) => i === 0 || t > values[i - 1][0]));
  }
});
const extra = require('../tools/extra-events.cjs');
require('../docs/vendor/stars');
test('Jupiter moon events keep their UTC contacts, ignore source site data and cannot move to another night', () => {
  const text =
    '<tr>' +
    ['2026-12-30', '23:50:36', '21,92', '503', 'EC(P)', '501', '0,24', '85', '4,89', '37,64', '41,1', '-61']
      .map((c) => '<td><p>' + c + '</p></td>')
      .join('') +
    '</tr>';
  const [e] = extra.mutual(text);
  assert.equal(e.duration, 21.92);
  assert.equal(e.drop, 85);
  assert.equal(e.alt, undefined);
  const [row] = EventCalendar.derive({ events: [e] }, hh, sky, now);
  assert.equal(row.peak.at, Date.parse(e.at));
  assert.equal(row.peak.end - row.peak.start, 1315200);
  assert.match(EventCalendar.titles(e), /Ganymed verfinstert Io/);
  const ics = EventCalendar.ics([row], hh.timezone, hh.title, now);
  assert.match(ics, /DTSTART:20261230T235036Z/);
  assert.match(ics, /DTEND:20261231T001231Z/);
  const H = NightTime.H,
    start = Date.parse('2026-12-30T23:00Z');
  const rows = new Map([0, 1, 2].map((i) => [start + i * H, { N: 0, RR1c: i === 2 ? 1 : 0 }]));
  const ctx = { now: start, status: 'fresh', forecast: { issue: start, start, end: start + 2 * H, rows } };
  const [timed] = EventCalendar.derive({ events: [e] }, hh, sky, start, ctx);
  assert.equal(timed.at, row.peak.at);
  assert.equal(timed.weatherHours.get(start + H).reason, 'rain');
  assert.deepEqual(timed.phase, { start: row.peak.start, end: row.peak.end });
  const far = { lat: -34, lon: 151, elevation: 0 };
  assert.ok(!SkyEvents.local(e, far, Ephemeris.create(far), now).peak);
  assert.equal(EventCalendar.derive({ events: [e] }, hh, sky, row.peak.end).length, 0);
  assert.throws(() => extra.mutual(text.replace('21,92', '-1')));
});
test('new annual adapters retain only physical candidates and reject missing sources', () => {
  const text =
    'BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART:20270104T171504Z\nSUMMARY:Lunar occultation of Antares\nDESCRIPTION:ignore\nEND:VEVENT\nEND:VCALENDAR';
  const [e] = extra.annual(text, 2027);
  assert.deepEqual(e, {
    kind: 'star',
    target: 'Moon',
    other: 'Antares',
    at: '2027-01-04T17:15:04.000Z',
    occultation: true,
  });
  assert.throws(() => extra.meteorYears(Buffer.from('revised rules'), 2027, 2029));
  assert.throws(() => extra.moonExtremes('no usable table'));
  assert.throws(() => extra.bright('<html></html>'));
});
test('expanded release has usable German descriptions, bounded local times and no duplicate export UIDs', () => {
  for (const e of catalog.events) {
    const title = EventCalendar.titles(e);
    assert.ok(title && !title.includes('undefined'), e.id);
    assert.doesNotMatch(EventCalendar.description({ e }, 'Europe/Berlin').info, /undefined|NaN/);
  }
  const rows = EventCalendar.derive(catalog, hh, Ephemeris.create(hh), now);
  for (const { e, peak } of rows.filter((r) => r.peak)) {
    assert.ok(peak.at >= now);
    if (['star', 'pair'].includes(e.kind)) assert.ok(peak.gap <= 4);
    if (e.kind === 'trail')
      assert.ok(
        Math.min(...[e.at, e.alternate].map((t) => Math.abs(peak.at - Date.parse(t)))) <= e.minutes * 60000,
      );
    if (e.kind === 'minor') assert.ok(peak.at >= e.samples[0][0] && peak.at <= e.samples.at(-1)[0]);
  }
  const ics = EventCalendar.ics(rows, hh.timezone, hh.title, now);
  assert.doesNotMatch(ics, /undefined|NaN|Invalid Date/);
  const uids = ics.split('\r\n').filter((l) => l.startsWith('UID:'));
  assert.equal(new Set(uids).size, uids.length);
  assert.equal(uids.length, rows.filter((r) => r.peak).length);
});
test('Apophis uses the local sky and two-minute ephemerides, independently of closest approach', () => {
  const e = catalog.events.find((e) => e.des === '99942' && e.at.startsWith('2029-04-13'));
  assert.ok(e.au * 149597870.7 > 37000 && e.au * 149597870.7 < 39000);
  assert.equal(e.samples[1][0] - e.samples[0][0], 120000);
  const city = Catalog.find((c) => c.title === 'Berlin');
  const forecast = Laufwetter.parse(require('./hamburg.json'));
  const ctx = { forecast, status: 'fresh', now: forecast.issue + 3600000 };
  const [berlin] = EventCalendar.derive({ events: [e] }, city, Ephemeris.create(city), ctx.now, ctx);
  const [hamburg] = EventCalendar.derive({ events: [e] }, hh, sky, ctx.now, ctx);
  assert.equal(berlin.weather.reason, 'outside');
  assert.ok(!berlin.recommended && berlin.peak.mag < 5 && berlin.peak.alt > 35);
  // Independent Horizons observer table for Berlin, 2029-04-13 21:14 UTC,
  // apparent refracted altitude and azimuth (quantity 4).
  assert.equal(berlin.at, Date.parse('2029-04-13T21:14:00Z'));
  assert.ok(Math.abs(berlin.peak.alt - 41.491456) < 0.002 && Math.abs(berlin.peak.az - 225.844879) < 0.002);
  assert.notEqual(berlin.at, hamburg.at);
  assert.ok(berlin.at < Date.parse(e.at));
  assert.equal(berlin.track.length, 3);
  assert.ok(berlin.track[0].az < berlin.track[2].az);
  assert.match(EventCalendar.description(berlin, 'Europe/Berlin').info, /32\.000 km/);
  const ics = EventCalendar.ics([berlin], 'Europe/Berlin', 'Berlin', ctx.now);
  assert.match(ics, /DTSTART:20290413T21\d{4}Z/);
  assert.match(ics, /Apophis/);
});
test('Mercury transit requires local daylight during disk overlap, including in the export', () => {
  const e = catalog.events.find((e) => e.kind === 'transit' && e.at.startsWith('2032-11-13'));
  const [r] = EventCalendar.derive({ events: [e] }, hh, sky, now);
  assert.ok(r.peak.start < r.at && r.at < r.peak.end);
  assert.ok(Math.abs(r.at - Date.parse(e.at)) < 600000);
  assert.ok(r.peak.geometric > 0);
  assert.match(EventCalendar.description(r, 'Europe/Berlin').info, /Sonnenfilter/);
  const pacific = { lat: 21.31, lon: -157.86, elevation: 0 };
  assert.ok(!SkyEvents.local(e, pacific, Ephemeris.create(pacific), now).peak);
  const ics = EventCalendar.ics([r], 'Europe/Berlin', 'Hamburg', now);
  assert.match(ics, /SUMMARY:Merkurtransit/);
  assert.match(ics, /DTEND:20321113T11/);
});
test('long range sources contain distinct returns, rare conjunctions and eclipses', () => {
  const has = (kind, date, des) =>
    catalog.events.some((e) => e.kind === kind && e.at.startsWith(date) && (!des || e.des === des));
  assert.ok(has('comet', '2061-07', '1P') && has('comet', '2126', '109P'));
  assert.ok(has('asteroid', '2056', '433') && has('asteroid', '2093', '433'));
  assert.ok(has('solar', '2081-09-03') && has('lunar', '2100'));
  assert.ok(has('pair', '2080-03-15') && has('transit', '2117-12-11') && has('transit', '2125-12-08'));
  const keys = catalog.sources.map((s) => s.key);
  assert.equal(keys.length, new Set(keys).size);
  const long = require('../tools/long-events.cjs');
  assert.throws(() => long.transits('not a table', 'Venus'));
  assert.throws(() => long.perihelia('{}'));
  const table = JSON.stringify({
    result: 'GEOCENTRIC\n$$SOE\n 2061-Jul-28 00:00, , , 0.59, -1,\n 2061-Jul-29 00:00, , , 0.59, 3,\n$$EOE',
  });
  assert.deepEqual(long.perihelia(table), ['2061-07-28T06:00:00.000Z']);
});

require('../docs/js/observation-filters');
test('observer constraints use local time across midnight, both clock changes and the north boundary', () => {
  const f = { time: [390, 1080], alt: [30, 90], directions: [0, 1, 2, 3] };
  const accepts = (t, alt = 30, az = 359.9, zone = hh.timezone) =>
    ObservationFilters.matches({ at: Date.parse(t), alt, az }, f, zone);
  assert.ok(accepts('2026-12-27T17:30:00Z'));
  assert.ok(!accepts('2026-12-27T17:29:00Z'));
  assert.ok(accepts('2026-12-27T23:00:00Z', 90, 45));
  assert.ok(accepts('2026-12-28T04:59:59Z', 50, 135));
  assert.ok(!accepts('2026-12-28T05:00:00Z'));
  assert.ok(!accepts('2026-12-27T17:30:00Z', 30, 20, 'America/New_York'));
  assert.ok(!accepts('2026-12-27T18:00:00Z', 29.99));
  assert.ok(!accepts('2026-12-27T18:00:00Z', 31, 157.5));
  assert.ok(accepts('2026-12-27T18:00:00Z', 31, 337.5));
  assert.ok(!ObservationFilters.matches(null, f, hh.timezone));
  f.time = [840, 900];
  for (const hour of ['00', '01']) assert.ok(accepts('2026-10-25T' + hour + ':30:00Z'));
  assert.ok(!accepts('2026-03-29T01:30:00Z'));
  assert.equal(
    ObservationFilters.cutoff(Date.parse('2026-10-25T01:40Z'), f, hh.timezone),
    Date.parse('2026-10-25T02:00Z'),
  );
});

test('filter reselects an actual Apophis position and exports only the matching reminder', () => {
  const p = Catalog.find((c) => c.title === 'Berlin'),
    localSky = Ephemeris.create(p);
  const event = catalog.events.find((e) => e.des === '99942');
  const get = (limits) => EventCalendar.derive({ events: [event] }, p, localSky, now, null, limits);
  const f = { time: [630, 645], alt: [30, 90], directions: [4] };
  const [unrestricted] = get();
  const [row] = get(f);
  assert.notEqual(row.at, unrestricted.at);
  assert.equal(NightTime.label(row.at, p.timezone), '22:44');
  assert.ok(row.track.every((c) => ObservationFilters.matches(c, f, p.timezone)));
  assert.equal(get({ ...f, alt: [40, 90] }).length, 0);
  assert.equal(get({ ...f, directions: [0] }).length, 0);
  const ics = EventCalendar.ics([row], p.timezone, p.title, now);
  assert.match(ics, /DTSTART:20290413T204400Z/);
  assert.match(ics, /DTEND:20290413T204500Z/);
  assert.equal(get()[0].at, unrestricted.at);
});
test('a time-limited eclipse searches beyond the best minute without changing the unfiltered cache', () => {
  const eclipse = catalog.events.find((e) => e.kind === 'solar' && e.at.startsWith('2027-08-02'));
  const original = SkyEvents.local(eclipse, hh, sky, now).peak;
  const minute = NightTime.parts(original.at, hh.timezone);
  const begin = Math.floor((((minute.h + 12) % 24) * 60 + minute.m) / 15) * 15 + 15;
  const f = { ...ObservationFilters.defaults(), time: [begin, begin + 15] };
  const [r] = EventCalendar.derive({ events: [eclipse] }, hh, sky, now, null, f);
  assert.ok(r.peak.at > original.at);
  for (const at of [r.peak.start, r.peak.at, r.peak.end])
    assert.ok(ObservationFilters.matches({ ...r.peak, at }, f, hh.timezone));
  assert.equal(SkyEvents.local(eclipse, hh, sky, now).peak, original);
});

require('../docs/js/live-events');
test('Datastro resolves a new star encounter from J2000 coordinates in the browser', async () => {
  const star = {
    iau_name: 'Porrima',
    designation: 'HR 4825',
    ra_j2000: 190.415181,
    dec_j2000: -1.449373,
    vmag: 2.74,
  };
  assert.throws(() => LiveEvents.stars([{ ...star, dec_j2000: 99 }]));
  const stars = LiveEvents.stars([star, { ...star, iau_name: '<script>' }]);
  assert.equal(stars.length, 1);
  const a = Date.UTC(2029, 0, 15),
    b = Date.UTC(2029, 0, 25);
  const events = await LiveEvents.encounters(stars, a, b, new AbortController().signal);
  const hit = events.find((e) => e.target === 'Mars' && e.other === 'Porrima');
  assert.match(hit.at, /^2029-01-20/);
  const [event] = LiveEvents.combine([], [hit], null, '2026-12-27T00:00:00Z');
  const [local] = EventCalendar.derive({ events: [event] }, hh, sky, now);
  assert.ok(local.peak.gap < 0.2 && local.peak.alt > 10);
  assert.match(EventCalendar.ics([local], hh.timezone, hh.title, now).replace(/\r\n /g, ''), /HR 4825/);
  const series = LiveEvents.saros([
    { calendar_year: 2027, calendar_month: 'Aug', calendar_day: 2, saros_num: 136 },
  ]);
  const solar = catalog.events.find((e) => e.kind === 'solar' && e.at.startsWith('2027-08'));
  const [annotated] = LiveEvents.combine([solar], [], series, '2026-12-27T00:00:00Z');
  assert.equal(annotated.saros, 136);
  assert.equal(annotated.id, solar.id);
  assert.equal(solar.saros, undefined);
});

test('Telescopius accepts UTC, merges reversed conjunctions and keeps unsupported targets out', () => {
  const { from, until } = LiveEvents.period('2027');
  const item = {
    type: 'TWO_OBJECTS_CONJUNCTION',
    objects: ['Moon', 'Jupiter'],
    deg: 1.4,
    datetime: '2027-01-23T23:21:16.200Z',
  };
  const rows = LiveEvents.telescopius(
    {
      events: [
        item,
        { ...item, datetime: '2027-01-24T05:30:00' },
        { ...item, deg: 6 },
        { ...item, objects: ['Sun', 'Venus'] },
        { ...item, objects: ['Mars', 'Not a target'] },
        { ...item, type: 'MOON_PHASE' },
        { ...item, datetime: '2028-01-01T00:00:00Z' },
        {
          type: 'METEOR_SHOWER',
          id: 'quadrantids',
          datetime: '2027-01-03T18:37:17.337Z',
          radiant: { ra: 15.33, dec: 49 },
          parent_body: '2003 EH1',
        },
      ],
    },
    from,
    until,
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[1].radiant[0], 15.33 * 15);
  assert.equal(rows[1].parent, '2003 EH1');
  const pair = catalog.events.find((e) => e.id === 'pair-Jupiter-Moon-2027-01-24');
  const all = LiveEvents.combine([pair], rows, null, '2026-12-27T13:00:00Z');
  assert.equal(all.length, 2);
  assert.equal(all[1].id, pair.id);
  assert.ok(all[1].sources.includes('telescopius'));
  assert.ok(!pair.sources.includes('telescopius'));
  assert.throws(() => LiveEvents.telescopius({ error: true }, from, until));
});

require('../docs/js/event-weather');
test('weather modes distinguish explicit filters from the automatic fallback and count events once', () => {
  const good = { peak: {}, recommended: true, weather: { reason: 'good', cloud: 12.5 } };
  const scattered = { ...good, weather: { reason: 'good', cloud: 13 } };
  const marginal = { ...good, weather: { reason: 'marginal', cloud: 10 } };
  const rain = { peak: {}, blocked: true, weather: { reason: 'rain', cloud: 0 } };
  const later = { peak: {}, weather: { reason: 'outside' } };
  const invisible = {};
  const rows = [good, scattered, marginal, rain, later, invisible];
  const initial = EventWeather.select(rows, null, 'gaps');
  assert.equal(initial.mode, 'weather');
  assert.deepEqual(initial.matches, [good, scattered, marginal]);
  assert.deepEqual(initial.filtered, [good, scattered, marginal, later]);
  assert.equal(initial.splitAt, 3);
  assert.deepEqual(initial.outside, [later]);
  assert.deepEqual(initial.groups, { good: [good, scattered], marginal: [marginal], bad: [rain] });
  assert.deepEqual(EventWeather.select(rows, 'weather', 'clear').filtered, [good, later]);
  assert.deepEqual(EventWeather.select(rows, 'weather', 'any').filtered, [
    good,
    scattered,
    marginal,
    rain,
    later,
  ]);
  assert.deepEqual(EventWeather.select(rows, 'weather', 'any', 'bad').filtered, [rain, later]);
  const noWindow = [rain, later, invisible];
  assert.deepEqual(EventWeather.select(noWindow, null, 'gaps').filtered, [rain, later]);
  assert.deepEqual(EventWeather.select(noWindow, 'weather', 'gaps').filtered, [later]);
  assert.deepEqual(EventWeather.select(rows, 'local', 'gaps', 'outside').filtered, [later]);
  assert.deepEqual(EventWeather.select(rows, 'all', 'gaps').filtered, rows);
  const early = { peak: {}, weather: { reason: 'before' } };
  assert.deepEqual(EventWeather.select([early, good, later], 'weather', 'gaps').filtered, [
    good,
    early,
    later,
  ]);
  const local = EventWeather.select([early, good, later], 'local', 'gaps');
  assert.deepEqual(local.filtered, [early, good, later]);
  assert.equal(local.splitAt, 2);
  const unavailable = ['missing', 'stale', 'far', 'offline'].map((reason) => ({
    peak: {},
    weather: { reason },
  }));
  assert.deepEqual(EventWeather.select(unavailable, 'weather', 'gaps').filtered, []);
  assert.deepEqual(EventWeather.select([invisible], null, 'gaps').filtered, [invisible]);
  assert.deepEqual(EventWeather.select([invisible], 'local', 'gaps').filtered, []);
});

test('hourly ratings and exported intervals follow the chosen weather, respecting sample gaps and rain', () => {
  const H = NightTime.H,
    start = Date.parse('2026-12-27T18:00Z'),
    step = H / 4;
  const rows = new Map([20, 20, 0, 0, 0].map((N, i) => [start + i * H, { N, RR1c: i === 4 ? 1 : 0 }]));
  const ctx = { now: start, status: 'fresh', forecast: { issue: start, start, end: start + 4 * H, rows } };
  const samples = [0, 1, 3, 7, 8, 9, 12].map((i) => ({
    at: start + i * step,
    alt: 65,
    az: 38,
    weight: i < 4 ? 50 : i === 7 ? 30 : i === 8 ? 37 : 38,
    moon: { alt: -10, fraction: 1 },
  }));
  const plan = (clearOnly) =>
    Ranking.event('meteor', samples[0], samples, ctx, samples[0], { clearOnly, step });
  const first = plan(false);
  assert.deepEqual(
    [...first.weatherHours.values()].map((w) => w.reason),
    ['good', 'marginal', 'good', 'rain'],
  );
  assert.deepEqual(first.weatherWindow, { start, end: start + step });
  const strict = plan(true);
  assert.equal(strict.peak.at, start + 9 * step);
  assert.deepEqual(strict.weatherWindow, { start: start + 8 * step, end: start + 9 * step });
  const e = { id: 'meteor-fixture', at: '2026-12-27T21:30:00Z', kind: 'meteor', target: 'Quadrantid' };
  const exported = EventCalendar.ics([{ e, ...strict }], hh.timezone, hh.title, ctx.now);
  assert.match(exported, /DTSTART:20261227T200000Z\r\nDTEND:20261227T201500Z/);
  assert.match(exported, /Beste Zeit 21:15 Uhr/);
});

require('../docs/js/iss');
test('ISS windows mark overlapping weather hours, keep gaps and distinguish repeated local hours', () => {
  const H = NightTime.H, t = Date.parse('2027-10-31T00:00:00Z');
  const slots = () => [t, t + H, t + 2 * H].map((t) => ({ t }));
  const point = (at) => ({ at, alt: 20, az: 135 });
  const start = t + H - 10000, end = t + H + 30000;
  const row = {
    peak: { ...point(start), start, end }, track: [point(start), point(end)],
    weatherHours: new Map([[t, { reason: 'good' }], [t + H, { reason: 'marginal' }]]),
  };
  const night = ISS.night(slots(), [row]);
  assert.equal(night.firstPass.t, t);
  assert.deepEqual(night.slots.map((s) => s.reason), ['good', 'marginal', undefined]);
  assert.equal(night.slots[1].pass.row, row);
  assert.equal(night.slots[2].pass, undefined);
  row.peak.end = t + H;
  assert.equal(ISS.night(slots(), [row]).slots[1].pass, undefined);
  const segment = (at) => ({ start: at, end: at, peak: point(at), first: point(at), last: point(at) });
  row.segments = [segment(start), segment(end)];
  const split = ISS.night(slots(), [row]);
  assert.equal(split.slots[0].pass.end, start);
  assert.equal(split.slots[1].pass.start, end);
  assert.equal(ISS.night(slots(), []).firstPass, undefined);
});
test('ISS elements yield local illuminated passes with fixed contact times and separate export IDs', () => {
  const orbit = require('./iss.json')[0],
    now = Date.parse('2026-12-27T21:00:00Z'),
    H = NightTime.H;
  const e = ISS.event({ orbit, retrieved: now }, now);
  assert.equal(ISS.event({ orbit: { ...orbit, NORAD_CAT_ID: 5 }, retrieved: now }, now), null);
  assert.equal(ISS.event({ orbit, retrieved: now }, now + 4 * 24 * H), null);
  const city = Catalog.find((c) => c.title === 'Berlin'),
    sky = Ephemeris.create(city);
  const pass = ISS.local(e, city, sky, now);
  assert.ok(pass.passes.length > 1);
  assert.notEqual(pass.peak.az, ISS.local(e, hh, Ephemeris.create(hh), now).peak.az);
  const sat = satellite.json2satrec(orbit);
  for (const p of pass.passes) {
    assert.ok(p.start <= p.at && p.at <= p.end && p.end <= pass.finish);
    for (const c of p.samples) {
      const date = new Date(c.at);
      assert.ok(c.alt >= 10 && sky.position('Sun', c.at).geometric <= -6);
      assert.ok(
        SkyEvents.sunlit(
          satellite.propagate(sat, date).position,
          satellite.sunPos(satellite.jday(date)).rsun,
        ),
      );
    }
  }
  const rows = new Map(Array.from({ length: 200 }, (_, i) => [now + i * H, { N: 0, RR1c: 0 }]));
  const ctx = { now, status: 'fresh', forecast: { start: now, end: now + 199 * H, issue: now, rows } };
  const plans = () => EventCalendar.derive({ events: [e] }, city, sky, now, ctx);
  const dry = plans();
  assert.ok(dry.every((r) => r.recommended && r.track.length >= 2));
  assert.equal(dry[0].at, pass.peak.at);
  const ics = EventCalendar.ics(dry, city.timezone, city.title, now);
  assert.match(ics, /DTSTART:20261228T040820Z\r\nDTEND:20261228T040930Z/);
  assert.equal(new Set(ics.match(/^UID:.*$/gm)).size, pass.passes.length);
  rows.get(dry[0].weather.t + H).RR1c = 1;
  const wet = plans();
  assert.equal(wet[0].at, dry[0].at);
  assert.equal(wet[0].weather.reason, 'rain');
  assert.ok(wet[0].blocked);
  const filtered = EventCalendar.derive({ events: [e] }, city, sky, now, ctx, {
    time: [0, 1440],
    alt: [10, 90],
    directions: [3],
  });
  assert.ok(filtered.length > 0 && filtered.length < wet.length);
  assert.ok(filtered.every((r) => ObservationFilters.sector(r.peak.az) === 3));
});
