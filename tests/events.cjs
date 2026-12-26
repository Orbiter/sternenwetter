const test = require('node:test'),
  assert = require('node:assert/strict');
const importer = require('../tools/update-events.cjs');
const catalog = require('../events/catalog.json');
global.Astronomy = require('../docs/vendor/astronomy.js');
global.satellite = require('../docs/vendor/satellite.js');
for (const f of ['catalog', 'time', 'ephemeris', 'sky-events', 'de', 'event-calendar'])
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
