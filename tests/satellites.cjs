// Deterministic fixtures only. Do not query public data providers during CI.
const test = require('node:test');
const assert = require('node:assert/strict');
global.Astronomy = require('../docs/vendor/astronomy.js');
global.satellite = require('../docs/vendor/satellite.js');
for (const f of [
  'catalog',
  'time',
  'places',
  'laufwetter',
  'ephemeris',
  'sky-events',
  'iss',
  'de',
  'observation-filters',
  'site-profile',
  'observation',
  'ranking',
  'event-calendar',
  'observation-path',
  'satellite-sources',
  'satellite-catalog',
  'satellite-passes',
  'satellite-panel',
])
  require('../docs/js/' + f);
const [orbit] = require('./iss.json');
const S = SatelliteSources,
  C = SatelliteCatalog,
  P = SatellitePasses;
const now = Date.parse('2026-12-27T21:00:00Z'),
  H = 3600000;
const place = Catalog.find((p) => p.title === 'Berlin');
const sky = Ephemeris.create(place);
const sample = { ...orbit, OBJECT_NAME: 'TEST, "A"', NORAD_CAT_ID: 101101, OBJECT_ID: '2026-123A' };
const tle = [
  '1 07530U 74089B   26361.00620626 -.00000051  00000-0 -29180-4 0  9995',
  '2 07530 101.9843  16.2130 0012430 123.0243 263.5602 12.53701211384687',
];
const make = (o = orbit, key = 'visual') => {
  const obj = C.merge(new Map(), S.record(o), key, now);
  return C.event(obj, C.choose(obj, now));
};
test('quoted GP CSV, missing numeric values, aliases, checksummed two and three line elements', async () => {
  const csv =
    '\ufeff' +
    Object.keys(sample).join(',') +
    '\r\n' +
    Object.values(sample)
      .map((v) => '"' + String(v).replaceAll('"', '""') + '"')
      .join(',') +
    '\r\n';
  const parsed = await S.parse(csv, 'active');
  assert.equal(parsed.rows[0].name, sample.OBJECT_NAME);
  assert.equal(parsed.rows[0].id, '101101');
  const json = await S.parse(
    JSON.stringify([sample, { ...sample, BSTAR: null }, { ...sample, NORAD_CAT_ID: null }, sample]),
  );
  assert.equal(json.invalid, 2);
  for (const bad of [
    { EPOCH: '2026-02-31T12:00:00' },
    { MEAN_MOTION: '' },
    { ECCENTRICITY: 1 },
    { NORAD_CAT_ID: 'A1234' },
    { NORAD_CAT_ID: '0' },
    { NORAD_CAT_ID: '1234567890' },
    { INCLINATION: 200 },
  ]) {
    assert.equal(S.record({ ...sample, ...bad }), undefined);
  }
  await assert.rejects(S.parse('<html>blocked</html>'));
  await assert.rejects(S.parse(csv, 'CATNR=25544'));
  await assert.rejects(S.parse(tle.join('\n').slice(0, -1) + '0'));
  const index = new Map();
  for (const name of ['AO-07\n', '']) {
    const { rows } = await S.parse(name + tle.join('\n'));
    C.merge(index, rows[0], 'tle', now);
  }
  assert.equal(index.size, 1);
  for (const name of ['AO-7', 'ao-07', 'OSCAR 7', 'NORAD 07530', '1974-089B'])
    assert.ok(C.matches(index.get('7530'), name));
  assert.ok(C.matches(index.get('7530'), '1974-089'));
  assert.ok(C.inGroup(index.get('7530'), 'amateur'));
  assert.equal(S.lookup('NORAD 07530'), 'CATNR=7530');
  assert.equal(S.lookup('2026-123AB'), 'INTDES=2026-123');
  assert.equal(S.lookup('123&GROUP=active'), undefined);
  assert.ok(Number.isFinite(S.satrec(index.get('7530').orbits[0].orbit).jdsatepoch));
});
test('catalog identity survives missing elements, end of service, conflicting IDs and stale epochs', async () => {
  const meta =
    'OBJECT_NAME,OBJECT_ID,NORAD_CAT_ID,OBJECT_TYPE,ORBIT_CENTER,ORBIT_TYPE,DECAY_DATE,DATA_STATUS_CODE\nTest,2026-123A,101101,PAY,EA,ORB,,NEA\nTest,2026-123B,101102,PAY,25544,DOC,,\nRocket,1978-222,7530,R/B,EA,IMP,2002-12-22,';
  const parsed = await S.parse(meta, 'satcat'),
    index = new Map();
  for (const row of parsed.rows) C.merge(index, row, 'satcat', now);
  assert.match(C.choose(index.get('101101'), now).reason, /öffentliche/);
  assert.match(C.choose(index.get('101102'), now).reason, /25544/);
  assert.match(C.choose(index.get('7530'), now).reason, /2002/);
  const o = C.merge(index, S.record(sample), 'active', now);
  assert.equal(C.choose(o, now).finish, Date.parse(orbit.EPOCH + 'Z') + 72 * H);
  assert.equal(C.choose(o, now, now + 72 * H).orbit, undefined);
  assert.match(C.choose(o, now + 80 * H).reason, /zu alt/);
  assert.match(C.choose(o, now - 30 * H).reason, /Zukunft/);
  o.meta.launch = '2026-12-26';
  assert.equal(C.choose(o, now).finish, Date.parse(orbit.EPOCH + 'Z') + 24 * H);
  C.merge(index, S.record({ ...sample, OBJECT_ID: '1999-001A' }), 'amateur', now);
  assert.match(C.choose(o, now).reason, /Startkennungen/);
  assert.equal(index.size, 3);
});
test('optimized grid agrees with full scan and ISS reference in Berlin, including local shadow boundaries', () => {
  const e = make();
  const range = P.windowFor({ now, place, e: sky, zone: place.timezone }, 'night');
  const data = P.scan(e, range, P.context(place)),
    full = P.scan(e, range, P.context(place), false);
  assert.deepEqual(data, full);
  const local = P.unpack(data, e);
  assert.ok(local.passes.length);
  const reference = ISS.local(ISS.event({ retrieved: now, orbit }, now), place, sky, now);
  const ref = reference.passes.filter((p) => p.start < range.end);
  assert.equal(ref.length, local.passes.length);
  for (const [i, p] of local.passes.entries()) {
    assert.ok(Math.abs(ref[i].start - p.start) < 10000);
    assert.ok(Math.abs(ref[i].end - p.end) < 10000);
    assert.ok(p.distance > 300);
    assert.ok(p.samples.every((s) => s.alt >= 10 && s.az >= 0 && s.az < 360));
  }
  for (const p of [
    { lat: -33.86, lon: 151.21, elevation: 0 },
    { lat: 69.65, lon: 18.96, elevation: 50 },
  ]) {
    assert.deepEqual(P.scan(e, range, P.context(p)), P.scan(e, range, P.context(p), false));
  }
});
test('polar day and independent civil nights bound the search', () => {
  const m = { now, place, e: sky, zone: 'Europe/Berlin' };
  assert.equal(P.windowFor(m, 'short').end - P.windowFor(m, 'short').start, 90 * 60000);
  assert.ok(P.windowFor(m, 'tomorrow').start > P.windowFor(m, 'night').end);
  assert.equal(P.windowFor({ ...m, e: { position: () => ({ geometric: 1 }) } }, 'night'), null);
});
function rowAt({ sectors = [], limits = null, cloud = 0, rain = 0, forecast = true, gap = false } = {}) {
  const e = make(sample);
  const samples = [10, 20, 30, 40, 50].map((az, i) => ({
    az,
    alt: 45,
    distance: 700,
    at: now + i * 10000,
    weight: 45,
    seq: i + (gap && i >= 2 ? 1 : 0),
  }));
  const pass = {
    ...samples[0],
    start: now,
    end: samples.at(-1).at,
    samples,
    arcStart: now,
    arcEnd: samples.at(-1).at,
    exit: 'shadow',
  };
  const local = { passes: [pass], peak: pass, step: 10000 };
  const site = SiteProfile.create(place, { sectors });
  const issue = now,
    rows = new Map([now, now + H].map((t) => [t, { N: cloud, RR1c: rain }]));
  const m = {
    now,
    site,
    forecast: { rows, issue, start: now, end: forecast ? now + H : now },
    status: 'fresh',
    zone: place.timezone,
  };
  return EventCalendar.derive({ events: [e], local }, place, sky, now, m, limits)[0];
}
test('one passage, two free intervals, one stable UID per interval and no bridging shadow gaps', () => {
  const sectors = [
    { from: 0, to: 360, alt: 2, measured: true },
    { from: 28, to: 32, alt: 60, measured: true },
  ];
  const r = rowAt({ sectors });
  assert.equal(r.segments.length, 2);
  assert.ok(r.allFree && r.recommended);
  const ics = EventCalendar.ics([r], place.timezone, 'Berlin', now);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.match(ics, /DTEND:20261227T210010Z/);
  assert.match(ics, /DTSTART:20261227T210030Z/);
  assert.match(ics, /UID:satellite-101101-\d+-teil-2/);
  assert.equal(rowAt({ gap: true }).segments.length, 2);
  assert.equal(rowAt({ rain: 0.2 }).blocked, true);
  assert.equal(rowAt({ forecast: false }).weather.reason, 'outside');
  assert.equal(rowAt({ limits: { time: [0, 1440], directions: [4], alt: [10, 90] } }), undefined);
  assert.equal(rowAt().allFree, undefined);
});
test('separate grouping for constellations, individual passes and forecast status', () => {
  const rows = ['STARLINK-1', 'STARLINK-2', 'ONEWEB-3', 'ISS', 'STARLINK-4'].map((target, i) => ({
    e: { target },
    at: now + i * 1000,
  }));
  assert.deepEqual(
    SatellitePanel.groups(rows, 4).map((b) => b.indices),
    [[0, 1], [2], [3], [4]],
  );
});
test('recalculation for another site stays on the same UTC passage', () => {
  const e = make(),
    range = P.windowFor({ now, e: sky, zone: place.timezone }, 'night');
  const local = P.unpack(P.scan(e, range, P.context(place)), e);
  const row = EventCalendar.derive({ events: [e], local }, place, sky, now, { now, status: 'offline' })[0];
  const view = { e, row, anchor: row.at };
  const times = ObservationPath.timeline(view, { place });
  const current = ObservationPath.path(view, { place, e: sky, now, status: 'offline' }, times);
  assert.ok(current.best.point.distance > 300);
  const other = { lat: -36, lon: 151, elevation: 0 };
  const away = ObservationPath.path(
    view,
    { place: other, e: Ephemeris.create(other), now, status: 'offline' },
    times,
  );
  assert.equal(away.best, null);
  assert.ok(times.every((t) => Math.abs(t - row.at) < 1200000));
});
test('a later download cannot extend epoch validity or merge contradictory solutions', () => {
  const index = new Map(),
    one = C.merge(index, S.record(sample), 'active', now);
  C.merge(index, S.record({ ...sample, AMSAT_NAME: 'DEMO' }), 'amsat', now + H);
  assert.equal(C.choose(one, now).key, 'active');
  assert.equal(C.choose(one, now + 4 * 24 * H).orbit, undefined);
  C.merge(index, S.record({ ...sample, INCLINATION: 80 }), 'science', now);
  assert.match(C.choose(one, now).reason, /Widersprüchliche Bahnen/);
  assert.equal(C.matches(one, 'DEMO'), true);
});
test('a thin measured screen splits an arc even when both sampled endpoints are clear', () => {
  const e = make(sample);
  const range = P.windowFor({ now, e: sky, zone: place.timezone }, 'night');
  const local = P.unpack(P.scan(e, range, P.context(place)), e);
  const points = local.passes[0].samples;
  const i = points.findIndex(
    (p, i) =>
      i > 0 &&
      p.at - points[i - 1].at === 10000 &&
      Math.abs(p.az - points[i - 1].az) > 0.3 &&
      Math.abs(p.az - points[i - 1].az) < 20,
  );
  assert.ok(i > 0);
  const t = points[i].at - 5000;
  const { az } = P.track(e, place, [t]).get(t);
  const site = SiteProfile.create(place, {
    sectors: [{ from: az - 0.02, to: az + 0.02, alt: 89, measured: true }],
  });
  const r = EventCalendar.derive({ events: [e], local }, place, sky, now, {
    now,
    status: 'offline',
    site,
  })[0];
  assert.ok(r.segments.length >= 2);
  assert.ok(r.segments.every((s) => t < s.start || t > s.end));
});
test('the same filter is applied before and after the weather changes', () => {
  const f = { time: [0, 1440], directions: [0], alt: [10, 90] };
  const a = rowAt({ limits: f }),
    b = rowAt({ limits: f, rain: 0.2 });
  assert.ok(a.recommended && b.blocked);
  assert.equal(a.passStart, b.passStart);
  assert.ok(a.track.every((p) => p.az <= 22.5));
  assert.equal(EventCalendar.ics([b], place.timezone, 'Berlin', now).includes('BEGIN:VEVENT'), false);
});
