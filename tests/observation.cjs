const test = require('node:test');
const assert = require('node:assert/strict');
global.Astronomy = require('../docs/vendor/astronomy.js');
global.satellite = require('../docs/vendor/satellite.js');
require('../docs/vendor/stars.js');
for (const f of [
  'catalog',
  'time',
  'places',
  'laufwetter',
  'ephemeris',
  'ranking',
  'sky-events',
  'iss',
  'de',
  'observation-filters',
  'site-tiles',
  'site-profile',
  'observation',
  'event-calendar',
  'observation-path',
  'satellite-sources',
  'observation-heat',
  'cloud-comparison',
  'observation-clouds',
])
  require('../docs/js/' + f);
const station = Catalog.find((p) => p.title === 'Berlin');
const place = { ...station, lat: 52.52, lon: 13.42, elevation: 40 };
const sky = Ephemeris.create(place);
const H = NightTime.H;
const minute = 60000;
const clouds = require('./fixtures/clouds.json');
test('a cloud scan uses exact UTC forecast instants and adjacent hours from one field', () => {
  const t = Date.parse('2026-10-25T00:00:00Z'); // Both endpoints are 02:00 in Berlin.
  const timeseries = [0, 60, 90].map((N, i) => ({
    time: new Date(t + i * H).toISOString(),
    N,
    Neff: 10 + i * 30,
  }));
  const f = Laufwetter.parse({ ...station, issueTime: new Date(t - H).toISOString(), timeseries }, t + 2 * H);
  const c = { place: station, station, forecast: f, status: 'fresh' };
  const at = (delta) => CloudComparison.forecast(c, t + delta, t + 2 * H);
  assert.equal(at(0).cloud, 0);
  assert.equal(at(10 * minute).cloud, 10);
  assert.equal(at(40 * minute).interpolated, true);
  assert.equal(at(H).cloud, 60);
  assert.equal(at(2 * H).interpolated, false);
  assert.equal(at(2 * H).cloud, 90);
  assert.ok(at(-minute).error);
  delete f.rows.get(t).N;
  assert.equal(at(10 * minute).field, 'Neff');
  assert.equal(at(10 * minute).cloud, 15);
  delete f.rows.get(t + H).Neff;
  assert.ok(at(10 * minute).error);
  f.rows.delete(t + H);
  assert.ok(at(H).error);
  assert.ok(at(H + minute).error);
});
test('cloud comparisons reject later forecasts, stale stations and unreliable evidence', () => {
  const t = Date.parse('2026-12-27T18:00Z');
  const f = { ...station, issue: t, retrieved: t + H, rows: new Map([[t, { N: 2 }]]) };
  const c = { station, place: station, forecast: f, status: 'fresh' };
  const { forecast, verdict } = CloudComparison;
  assert.match(forecast(c, t - minute, t).error, /nach dem Scan/);
  assert.match(forecast(c, t, t + 13 * H).error, /veraltet/);
  assert.match(forecast({ ...c, status: 'far' }, t, t).error, /weit/);
  assert.ok(forecast({ ...c, forecast: null }, t, t).error);
  const clear = forecast(c, t, t + H);
  assert.match(verdict('clear', clear), /Ähnliche/);
  assert.match(verdict('cloudy', clear), /Mehr Wolken/);
  assert.match(verdict('clear', { ...clear, cloud: 90 }), /Weniger Wolken/);
  assert.match(verdict('cloudy', { ...clear, distance: 11 }), /außerhalb/);
  assert.match(verdict('cloudy', { ...clear, field: 'Neff' }), /effektive/);
  for (const kind of ['unknown', 'outside', 'offscreen'])
    assert.match(verdict(kind, clear), /Kein Vergleich/);
  f.issue = null;
  assert.match(forecast(c, t, t + H).error, /unbekannt/);
});
test('the 10 km sample follows the pin across tile boundaries and scaled mosaics', () => {
  const area = ObservationClouds.region(clouds.grid, [
    [10, 52],
    [14, 54],
  ]);
  const middle = { lat: 53, lon: (area.corners[0][0] + area.corners[1][0]) / 2 };
  assert.ok(Math.abs(area.project(middle).x - 512) < 0.001);
  const sample = (scale, place, alpha) =>
    CloudComparison.sample(
      area,
      {
        width: area.width * scale,
        height: area.height * scale,
        getContext: () => ({
          getImageData(left, top, width, height) {
            assert.ok(Math.abs(width / scale - 42) < 4);
            const data = new Uint8ClampedArray(width * height * 4);
            for (let i = 0; i < width * height; i++)
              data[i * 4 + 3] = alpha((left + (i % width)) / scale, (top + Math.floor(i / width)) / scale);
            return { data };
          },
        }),
      },
      place,
    );
  for (const scale of [1, 0.5]) {
    const boundary = (x) => (x < 512 ? 0 : 96);
    assert.equal(sample(scale, middle, boundary), 'mixed');
    assert.equal(sample(scale, { ...middle, lon: middle.lon - 1 }, boundary), 'clear');
    assert.equal(sample(scale, { ...middle, lon: middle.lon + 1 }, boundary), 'cloudy');
    assert.equal(
      sample(scale, middle, () => 10),
      'unknown',
    );
    assert.equal(sample(scale, { ...middle, lon: area.corners[0][0] }, boundary), 'outside');
  }
});
test('cloud shortcuts follow the local viewing interval, including ongoing events and split passes', () => {
  const now = Date.parse('2026-12-27T23:30Z');
  const at = now + 2 * H;
  const near = (row) => ObservationPath.imminent(row, now);
  assert.equal(near({ at }), false);
  assert.equal(near({ at, peak: { at }, blocked: true }), true);
  assert.equal(near({ at: at + 1, peak: { at: at + 1 } }), false);
  assert.equal(near({ at: now, peak: { at: now } }), true);
  assert.equal(near({ at: now - 1, peak: { at: now - 1 } }), false);
  const active = { start: now - minute, end: now + minute };
  const later = { start: at + minute, end: at + 3 * minute };
  const done = { start: now - minute, end: now };
  const row = { at: later.start, peak: { at: later.start }, phase: active };
  assert.equal(near(row), true);
  assert.equal(near({ ...row, weatherWindow: later }), false);
  assert.equal(near({ ...row, peak: later }), false);
  assert.equal(near({ ...row, peak: later, segments: [done, later] }), false);
  assert.equal(near({ ...row, peak: later, segments: [active, later] }), true);
  assert.equal(near({ at: now - minute, peak: active }), true);
  assert.equal(near({ at: now - minute, peak: done }), false);
});
test('cloud grid covers all station areas and joins Web Mercator tiles north to south', () => {
  const { grid } = clouds;
  const { region } = ObservationClouds;
  for (const p of Catalog) {
    const [nw, , se] = ObservationHeat.region(p, 50).corners;
    const area = region(grid, [
      [nw[0], se[1]],
      [se[0], nw[1]],
    ]);
    assert.ok(area.tiles.length >= 1 && area.tiles.length <= 4, p.title);
  }
  const area = region(grid, [
    [10, 52],
    [14, 54],
  ]);
  assert.deepEqual(area.tiles, [
    { x: 2, y: 1, dx: 0, dy: 0 },
    { x: 2, y: 2, dx: 0, dy: 512 },
    { x: 3, y: 1, dx: 512, dy: 0 },
    { x: 3, y: 2, dx: 512, dy: 512 },
  ]);
  assert.ok(Math.abs(area.corners[0][0] - 7.358999) < 0.00001);
  assert.ok(Math.abs(area.corners[2][1] - 50.615729) < 0.00001);
  assert.ok(
    region(grid, [
      [-3, 51],
      [-1, 52],
    ]).error,
  );
  assert.ok(
    region(grid, [
      [-1, 51],
      [2, 52],
    ]).error,
  );
  assert.ok(
    region(grid, [
      [1, 45],
      [21, 56],
    ]).error,
  );
  assert.throws(() =>
    region({ ...grid, origin: 'bottom-left' }, [
      [10, 52],
      [14, 54],
    ]),
  );
});
test('cloud scans must be recent, complete in the viewport and from the expected UTC path', () => {
  const { series, region, fresh } = ObservationClouds;
  const berlin = region(clouds.grid, [
    [13.2, 52.4],
    [13.6, 52.7],
  ]);
  const hamburg = region(clouds.grid, [
    [9.8, 53.4],
    [10.2, 53.8],
  ]);
  const at = Date.parse(clouds.latest);
  assert.equal(series(clouds, hamburg, at).frames.at(-1).at, at);
  const film = series(clouds, berlin, at);
  assert.equal(film.end, at);
  assert.deepEqual(
    film.frames.map((f) => (at - f.at) / minute),
    [60, 50, 40, 20, 10],
  );
  assert.equal(series(clouds, hamburg, at - minute).frames.at(-1).at, at - 10 * minute);
  assert.ok(fresh(film.frames, at + 110 * minute));
  assert.ok(!fresh(film.frames, at + 110 * minute + 1));
  assert.ok(!fresh([], at));
  assert.equal(series({ ...clouds, gaps: [clouds.latest] }, hamburg, at).frames.at(-1).at, at - 10 * minute);
  for (const tileUrl of ['https://example.org/{x}/{y}.png', '/clouds/2026-12-28/1800Z/{x}/{y}.png']) {
    const frames = [{ ...clouds.frames.at(-1), tileUrl }];
    assert.deepEqual(series({ ...clouds, frames }, hamburg, at).frames, []);
  }
});
test('two hours of cloud history cross UTC midnight and keep the original sampling times', () => {
  const { series, region, fresh } = ObservationClouds;
  const area = region(clouds.grid, [
    [9.8, 53.4],
    [10.2, 53.8],
  ]);
  const end = Date.parse('2026-12-29T00:50:00Z');
  const rows = Array.from({ length: 14 }, (_, i) => {
    const time = new Date(end - i * 10 * minute).toISOString();
    const path = time.slice(0, 10) + '/' + time.slice(11, 16).replace(':', '');
    return { time, tileUrl: '/clouds/' + path + 'Z/{x}/{y}.png', missingTiles: [] };
  });
  const now = end + 45 * minute;
  const index = { ...clouds, latest: rows[0].time, frames: [...rows, rows[1]] };
  const { frames } = series(index, area, now);
  assert.ok(fresh(frames, now));
  assert.equal(frames.length, 13);
  assert.equal(frames[0].at, end - 2 * H);
  assert.equal(frames[0].tileUrl, '/clouds/2026-12-28/2250Z/{x}/{y}.png');
  assert.equal(frames.at(-1).at, end);
});
const event = { kind: 'night', target: 'Jupiter' };
const roof = { from: 74, to: 108, alt: 16, measured: true };
const horizon = { from: 0, to: 360, alt: 0, measured: true };
const site = SiteProfile.create(place, { sectors: [roof], bortle: 8 });
const now = Date.parse('2027-01-06T19:00Z');
const at = now + H;
function context(start = now) {
  const rows = new Map(Array.from({ length: 200 }, (_, i) => [start + i * H, { N: 0, RR1c: 0 }]));
  return {
    now: start,
    station,
    zone: station.timezone,
    site,
    place,
    e: sky,
    list: Catalog,
    status: 'fresh',
    forecast: { rows, issue: start, start, end: start + 199 * H },
  };
}
test('measured sectors wrap north, separate additional obstacles and preserve unknown directions', () => {
  const s = SiteProfile.create(place, {
    sectors: [
      { from: 350, to: 10, alt: 20, measured: true },
      { from: 0, to: 40, alt: 23 },
    ],
  });
  const check = (az, alt) => Observation.check(event, { az, alt }, s).status;
  assert.equal(check(350, 19), 'hidden');
  assert.equal(check(360, 22), 'hidden');
  assert.equal(check(-3, 24), 'free');
  assert.equal(check(25, 28), 'unknown');
  assert.equal(check(25, 18), 'hidden');
  assert.equal(check(50, 80), 'unknown');
  assert.equal(s.open, undefined);
  assert.ok(Math.abs(SiteProfile.create(place, { sectors: [{ ...horizon, alt: 30 }] }).open - 0.5) < 1e-8);
  assert.equal(SiteProfile.create(place).group, null);
  assert.equal(
    SiteProfile.clean({ bortle: 10, eye: -1, sectors: [{ from: 300, to: 300, alt: 10 }] }).bortle,
    null,
  );
});
test('Berlin roof at 16° clears Jupiter with 2° reserve at 21:45 CET on the quarter hour grid', () => {
  const series = Array.from({ length: 5 }, (_, i) => at + i * 15 * minute);
  const plan = { e: event, anchor: at, reserve: 2, onlyFree: true };
  const c = context();
  c.forecast.rows.get(at + 2 * H).RR1c = 1;
  const path = ObservationPath.path(plan, c, series);
  assert.ok(Math.abs(path.series[0].point.alt - 11.53) < 0.01);
  assert.deepEqual(
    path.series.map((p) => p.s.status),
    ['hidden', 'hidden', 'tight', 'free', 'free'],
  );
  assert.deepEqual(
    path.good.map((q) => q.at),
    [at + 45 * minute],
  );
  assert.equal(path.best.at, at + 45 * minute);
  assert.equal(path.series.at(-1).reason, 'rain');
  // The dry hour ends just before the first sufficiently high sample.
  assert.equal(
    ObservationPath.path(plan, c, [at, at + 15 * minute, at + 30 * minute, at + H]).good.length,
    0,
  );
  c.forecast.rows.get(at + H).RR1c = 1;
  assert.equal(ObservationPath.path(plan, c, series).good.length, 0);
});
test('all members must clear the ridge, while diffuse targets require a sky area', () => {
  const p = { az: 80, alt: 30, companions: [{ az: 99, alt: 14 }] };
  assert.equal(Observation.check({ kind: 'pair' }, p, site).status, 'hidden');
  p.companions[0].az = 130;
  assert.equal(Observation.check({ kind: 'pair' }, p, site).status, 'unknown');
  assert.equal(Observation.check({ kind: 'meteor' }, p, site).status, 'wide');
  assert.equal(Observation.light(event, site), 'here');
  assert.equal(Observation.light({ target: 'M44' }, site), 'dark');
  assert.equal(Observation.light({ kind: 'solar' }, site), 'na');
  const fixed = { target: 'M44', kind: 'fixed' };
  assert.ok(Number.isFinite(SkyEvents.position(fixed, place, sky, at).alt));
  const uncertain = SiteProfile.create(
    place,
    {},
    { sky: (p) => (p.lat > place.lat ? 21 : 19), height: () => undefined },
  );
  assert.equal(Observation.light(fixed, uncertain), 'unknown');
  assert.equal(Observation.light(fixed, SiteProfile.create(place)), 'unknown');
});
test('atlas deltas, signed row transitions, tile boundaries and missing data', async () => {
  const raw = new Uint8Array(360001);
  raw.set([1, 0, 1, 255]);
  raw[601] = 255;
  const values = SiteTiles.lightGrid(raw);
  assert.equal(values[0], values[2]);
  assert.ok(values[1] < values[0] && values[600] > values[0]);
  assert.throws(() => SiteTiles.lightGrid(raw.slice(1)));
  const grid = await SiteTiles.layers({ lat: 50, lon: 10 }, 10, (url) => {
    if (url.includes('binary_tile_38_24')) return new Float32Array(360000).fill(21);
    if (url.includes('binary_tile_39_24')) return new Float32Array(360000).fill(19);
  }).load();
  assert.equal(grid.sky({ lat: 50, lon: 10 }), 19);
  assert.equal(grid.sky({ lat: 50, lon: 9.9999 }), 21);
  assert.equal(grid.sky({ lat: 49.9999, lon: 10 }), undefined);
  assert.equal(grid.height(place), undefined);
});
test('horizon uses curved-earth distances, holes stay unknown and measured sectors take priority', () => {
  const tiles = {
    sky: () => 21,
    height: (p) => (p.lat < place.lat - 0.01 ? undefined : p.lat > place.lat + 0.0089 ? 140 : 40),
  };
  const s = SiteProfile.create(place, {}, tiles);
  assert.ok(s.profile[0] > 5 && s.profile[0] < 6);
  assert.equal(s.profile[90], 0);
  assert.ok(Number.isNaN(s.profile[180]));
  assert.equal(SiteProfile.edge(s, 180), null);
  assert.equal(Observation.check(event, { az: 0, alt: 5.7 }, s, 0).status, 'tight');
  const other = SiteProfile.create(
    place,
    { sectors: [{ from: 355, to: 5, alt: 2, measured: true }] },
    tiles,
  );
  assert.deepEqual(SiteProfile.edge(other, 0), { angle: 2, known: true, model: false });
});
test('an interrupted real ISS pass remains one match, with independent ICS entries and no hidden middle', () => {
  const start = Date.parse('2026-12-27T21:00Z'),
    c = context(start);
  const e = ISS.event({ orbit: require('./iss.json')[0], retrieved: start }, start);
  const first = ISS.local(e, place, sky, start).peak;
  c.site = SiteProfile.create(place, { sectors: [horizon, { from: 122, to: 124, alt: 80 }] });
  const [r] = EventCalendar.derive({ events: [e] }, place, sky, start, c);
  assert.equal(r.passStart, first.start);
  assert.equal(r.segments.length, 2);
  assert.equal(r.segments[0].end, first.samples[2].at);
  assert.equal(r.segments[1].start, first.samples[5].at);
  const ics = EventCalendar.ics([r], c.zone, place.title, start);
  assert.equal(new Set(ics.match(/^UID:.*$/gm)).size, 2);
  assert.match(ics, /DTEND:20261228T040840Z/);
  assert.match(ics, /DTSTART:20261228T040910Z/);
  const view = { e, row: r, anchor: r.at, reserve: 2, onlyFree: true };
  const path = ObservationPath.path(view, c, ObservationPath.timeline(view, c));
  assert.equal(path.good.length, first.samples.length - 2);
  assert.equal(path.series[3].reason, 'hidden');
});
test('a different time wins before ranking and a blocked event produces no export', () => {
  const e = { kind: 'opposition', at: new Date(at).toISOString(), target: 'Jupiter', id: 'test' };
  const c = context();
  const rows = () => EventCalendar.derive({ events: [e] }, place, sky, now, c);
  const original = rows()[0];
  assert.ok(original.recommended);
  const az = original.peak.az;
  c.site = SiteProfile.create(place, { sectors: [horizon, { from: az - 6, to: az + 6, alt: 90 }] });
  const revised = rows()[0];
  assert.notEqual(revised.at, original.at);
  assert.ok(revised.recommended);
  const v = { e, row: revised, anchor: revised.at, reserve: 2 };
  const sample = ObservationPath.path(v, c, [revised.at]).series[0];
  assert.ok(sample.good);
  assert.equal(sample.score, revised.weather.score);
  c.site = SiteProfile.create(place, { sectors: [{ ...horizon, alt: 90 }] });
  const blocked = rows()[0];
  assert.equal(blocked.reason, 'obstacle');
  assert.ok(!blocked.peak);
  assert.doesNotMatch(EventCalendar.ics([blocked], c.zone, place.title, now), /BEGIN:VEVENT/);
});
test('same station preserves observer heights and the local eclipse phase at the same UTC instant', () => {
  const e = require('../events/catalog.json').events.find((e) => e.id === 'solar-2027-08-02');
  const c = context(),
    p = { ...place, lat: 52.53, elevation: 210 };
  const other = ObservationPath.context(p, c, SiteProfile.create(p));
  assert.equal(other.forecast, c.forecast);
  assert.equal(other.place.elevation, 210);
  const row = EventCalendar.derive({ events: [e] }, place, sky, now, c)[0];
  const view = { e, row, anchor: row.at };
  const q = ObservationPath.path(view, other, [row.at]).series[0];
  assert.equal(q.weather.reason, 'outside');
  assert.ok(q.usable && !q.good);
  assert.equal(q.point.at, row.at);
  const a = require('../events/catalog.json').events.find(
    (e) => e.target?.includes('Apophis') && e.at.startsWith('2029'),
  );
  const result = EventCalendar.derive({ events: [a] }, place, sky, now, c)[0];
  assert.equal(result.weather.reason, 'outside');
});
test('civil night spans both clock changes and preserves the exact selected instant', () => {
  for (const [date, hours] of [
    ['2027-03-27T22:00Z', 23],
    ['2027-10-30T22:00Z', 25],
  ]) {
    const anchor = Date.parse(date);
    const times = ObservationPath.timeline({ e: event, anchor }, context());
    assert.equal(times.at(-1) - times[0], hours * H);
    assert.ok(times.includes(anchor));
  }
});

test('a distant mountain beyond 20 km is sampled, with one cached profile per site and eye height', () => {
  const tiles = { sky: () => 20, height: (p) => (p.lat - place.lat > 0.27 ? 2150 : 40) };
  const first = SiteProfile.create(place, {}, tiles);
  assert.ok(first.profile[0] > 3.5);
  assert.equal(first.profile[180], 0);
  assert.equal(SiteProfile.create(place, { bortle: 5 }, tiles).profile, first.profile);
  assert.notEqual(SiteProfile.create(place, { eye: 20 }, tiles).profile, first.profile);
});

test('the geographic raster is north-up, bounded, and station coverage respects the distance limit', async () => {
  const { signal } = new AbortController(),
    tiles = { height: () => 32, sky: () => 21 };
  const data = await ObservationHeat.samples(place, 10, tiles, [station], signal);
  const center = data.cells.find((c) => c.i === Math.floor(data.size ** 2 / 2));
  assert.ok(Places.distance(center.p, place) < 0.00001);
  assert.ok(data.cells.every((c) => c.distance <= 10 && c.station === station));
  assert.ok(data.corners[0][0] < place.lon && data.corners[0][1] > place.lat);
  assert.ok(data.corners[2][0] > place.lon && data.corners[2][1] < place.lat);
  const elsewhere = await ObservationHeat.samples({ ...place, lon: 179.99 }, 10, tiles, [station], signal);
  assert.ok(elsewhere.cells.every((c) => !c.station && Math.abs(c.p.lon) <= 180));
  assert.ok(elsewhere.cells.some((c) => c.p.lon < 0));
  await assert.rejects(ObservationHeat.samples(place, 10, tiles, [], AbortSignal.abort()), {
    name: 'AbortError',
  });
});
test('heat colors keep weather, planning, missing data and light pollution distinct', async () => {
  const flat = { height: () => 0 },
    clear = { rain: 0, cloud: 0 };
  const view = { e: { kind: 'night', target: 'Stars' } };
  const cells = [21.9, 18.3, 21.9, 21.9, null].map((sky, i) => ({
    i,
    sky,
    distance: 0,
    station: { stationId: 'station' + i },
    height: 0,
    p: place,
  }));
  const data = { center: place, radius: 10, cells, tiles: flat, size: 3 };
  const weather = new Map([
    ['station0', clear],
    ['station1', clear],
    ['station2', { rain: 1, cloud: 0 }],
  ]);
  const { signal } = new AbortController();
  const result = await ObservationHeat.assess(data, view, { at }, weather, 'quality', signal);
  const [dark, city, rain, unknown, missing] = result.scores;
  assert.ok(dark.score > city.score && rain.score < 0.15);
  assert.ok(ObservationHeat.suitable(dark.score));
  assert.ok(!ObservationHeat.suitable(rain.score));
  assert.ok(!ObservationHeat.suitable(missing.score));
  assert.ok(unknown.planned && unknown.score === dark.score);
  assert.equal(missing.score, undefined);
  assert.equal(result.available, 3);
  assert.equal(result.provisional, 1);
  assert.equal(result.pixels[19], 0);
  assert.ok(result.pixels[14] > result.pixels[12]); // Blue for planning
  const day = await ObservationHeat.assess(
    data,
    view,
    { at: Date.parse('2027-01-07T12:00Z') },
    weather,
    'quality',
    signal,
  );
  assert.ok(day.scores.every((c) => c.score === 0));
  const light = await ObservationHeat.assess(data, view, { at }, weather, 'light', signal);
  assert.equal(light.scores[2].score, light.scores[0].score);
  assert.equal(light.scores[0].score, 1);
});
test('the sight layer locates an actual ISS pass and excludes terrain or filters in the way', () => {
  const start = Date.parse('2026-12-27T21:00Z');
  const e = ISS.event({ orbit: require('./iss.json')[0], retrieved: start }, start);
  const peak = ISS.local(e, place, sky, start).peak;
  const cell = { p: place, height: 40 },
    flat = { height: () => 40 };
  const view = { row: true, e, limits: ObservationFilters.defaults(), reserve: 2 };
  const evaluate = ObservationHeat.geometry(view, { at: peak.at }, place);
  assert.ok(evaluate(cell, flat).site > 0);
  assert.ok(evaluate(cell, { height: () => 9000 }).blocked);
  assert.deepEqual(evaluate(cell, { height: () => undefined }), {});
  view.limits.alt = [90, 90];
  assert.ok(evaluate(cell, flat).blocked);
});
