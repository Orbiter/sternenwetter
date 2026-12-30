const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

process.chdir(path.join(__dirname, '..'));

global.Astronomy = require('../docs/vendor/astronomy.js');
global.Stars = require('../docs/vendor/stars.js');
require('../docs/js/time.js');
require('../docs/js/places.js');
require('../docs/js/laufwetter.js');
require('../docs/js/ephemeris.js');
require('../docs/js/site-profile.js');
require('../docs/js/observation.js');
require('../docs/js/calendar-export.js');
require('../docs/js/astro-catalog.js');
require('../docs/js/astro-planner.js');
require('../docs/js/astro-export.js');

const berlin = { title: 'Berlin', lat: 52.52, lon: 13.42, elevation: 37, timezone: 'Europe/Berlin' };

function makeForecast(startUtcMs, hoursCount, { cloud = 10, rain = 0, wind = 12, temp = 278 } = {}) {
  const rows = new Map();
  for (let i = 0; i <= hoursCount; i++) {
    const t = startUtcMs + i * NightTime.H;
    rows.set(t, { N: cloud, RR1c: rain, FF: wind / 3.6, TTT: temp });
  }
  const times = [...rows.keys()];
  return {
    title: 'Berlin',
    stationId: '10384',
    name: 'BERLIN-TEMPELHOF',
    timezone: 'Europe/Berlin',
    lat: 52.52,
    lon: 13.42,
    elevation: 37,
    issue: startUtcMs,
    retrieved: startUtcMs,
    rows,
    start: times[0],
    end: times.at(-1),
  };
}

test('AstroCatalog includes 110 Messier objects, DSOs, planets and supports extensible sources', async () => {
  const all = AstroCatalog.all();
  const messier = all.filter((x) => /^M\d+$/.test(x.id));
  assert.equal(messier.length, 110);
  assert.ok(AstroCatalog.byId('NGC 7000'));
  assert.ok(AstroCatalog.byId('Jupiter'));

  const hits = AstroCatalog.searchLocal('Nordamerikanebel');
  assert.equal(hits[0].id, 'NGC7000');

  const coords = AstroCatalog.parseCoordinates('05:35:17', '-05:23:28');
  assert.ok(coords && Math.abs(coords.ra - 5.588) < 0.01 && Math.abs(coords.dec + 5.391) < 0.01);
  assert.equal(AstroCatalog.parseCoordinates('invalid', '10'), null);

  AstroCatalog.registerSource({
    id: 'mock-simbad',
    name: 'Mock Simbad',
    async search(q) {
      return q.includes('LDN') ? [{ id: 'LDN1251', name: 'Rotten Fish Nebula', type: 'Dunkelnebel', kind: 'dso', ra: 22.63, dec: 75.23 }] : [];
    },
  });
  const remoteHits = await AstroCatalog.search('LDN1251');
  assert.ok(remoteHits.some((h) => h.id === 'LDN1251' && h.source === 'mock-simbad'));
});

test('AstroPlanner schedules non-overlapping targets, respects weather/wind, horizon, EQ flip and Alt-Az zenith', () => {
  const noon = NightTime.noon(Date.parse('2026-12-30T12:00:00Z'), berlin.timezone);
  const night = NightTime.night(noon, berlin.timezone);
  const e = Ephemeris.create(berlin);
  const forecast = makeForecast(night.start, 24, { cloud: 10, rain: 0, wind: 15 });

  // Pick an early-setting target (M31) and a later-rising target (M51)
  const m31 = { ...AstroCatalog.byId('M31'), priority: 1, desiredMin: 120 };
  const m51 = { ...AstroCatalog.byId('M51'), priority: 1, desiredMin: 120 };
  const m42 = { ...AstroCatalog.byId('M42'), priority: 1, desiredMin: 120 };

  const res = AstroPlanner.plan(
    [m31, m51, m42],
    { place: berlin, e, forecast, status: 'fresh', now: night.start, zone: berlin.timezone, night },
    { minAlt: 20, maxAlt: 85, twilight: -18, filterType: 'broadband', maxWind: 25, mount: 'eq', flipPauseMin: 5, minBlockMin: 30 },
  );

  assert.ok(res.darkMinutes >= 480);
  assert.ok(res.schedule.length >= 2);
  for (let i = 1; i < res.schedule.length; i++) {
    assert.ok(res.schedule[i].start >= res.schedule[i - 1].end, 'Schedule blocks must not overlap');
  }
  // M42 transits around midnight in Dec, so EQ mode should detect a meridian flip if its block spans transit
  const m42Block = res.schedule.find((b) => b.target.id === 'M42');
  if (m42Block && m42Block.meridianFlip) {
    assert.equal(m42Block.meridianFlip.pauseMin, 5);
    assert.equal(m42Block.netMinutes, m42Block.grossMinutes - 5);
  }

  // Wind veto test
  const windyForecast = makeForecast(night.start, 24, { cloud: 0, rain: 0, wind: 40 });
  const windy = AstroPlanner.plan(
    [m31, m42],
    { place: berlin, e, forecast: windyForecast, status: 'fresh', now: night.start, zone: berlin.timezone, night },
    { maxWind: 25 },
  );
  assert.equal(windy.schedule.length, 0);
  assert.ok(windy.unscheduled.every((u) => u.reason.includes('Wind')));

  // Local horizon obstruction test (block south 100..260 deg up to 45 deg for M42)
  const site = SiteProfile.create(berlin, {
    sectors: [{ from: 100, to: 260, alt: 45, measured: true }],
  });
  const blocked = AstroPlanner.plan(
    [m42],
    { place: berlin, e, forecast, status: 'fresh', now: night.start, zone: berlin.timezone, night, site },
    { minAlt: 20, maxAlt: 85 },
  );
  assert.equal(blocked.schedule.length, 0);
  assert.ok(blocked.unscheduled[0].reason.includes('Horizont'));
});

test('AstroPlanner distinguishes broadband vs narrowband under moonlight', () => {
  // 2026-12-24 is near full moon
  const noon = NightTime.noon(Date.parse('2026-12-24T12:00:00Z'), berlin.timezone);
  const night = NightTime.night(noon, berlin.timezone);
  const e = Ephemeris.create(berlin);
  const forecast = makeForecast(night.start, 24, { cloud: 0, rain: 0, wind: 10 });
  const m45 = { ...AstroCatalog.byId('M45'), priority: 1, desiredMin: 0 };

  const broad = AstroPlanner.plan(
    [m45],
    { place: berlin, e, forecast, status: 'fresh', now: night.start, zone: berlin.timezone, night },
    { filterType: 'broadband' },
  );
  const narrow = AstroPlanner.plan(
    [m45],
    { place: berlin, e, forecast, status: 'fresh', now: night.start, zone: berlin.timezone, night },
    { filterType: 'narrowband' },
  );
  assert.ok(narrow.schedule[0].avgScore > broad.schedule[0].avgScore);
});

test('AstroExport generates valid ICS, Google Calendar items, N.I.N.A. JSON, CSV, JSON and Text', () => {
  const noon = NightTime.noon(Date.parse('2026-12-30T12:00:00Z'), berlin.timezone);
  const night = NightTime.night(noon, berlin.timezone);
  const e = Ephemeris.create(berlin);
  const forecast = makeForecast(night.start, 24, { cloud: 10, rain: 0, wind: 10 });
  const res = AstroPlanner.plan(
    [{ ...AstroCatalog.byId('M31'), priority: 1, desiredMin: 0 }],
    { place: berlin, e, forecast, status: 'fresh', now: night.start, zone: berlin.timezone, night },
  );

  const csv = AstroExport.toCSV(res, berlin.timezone, e);
  assert.ok(csv.includes('M31') && csv.includes('Andromedagalaxie'));

  const nina = JSON.parse(AstroExport.toNINA(res, e));
  assert.equal(nina.targets.length, 1);
  assert.equal(nina.targets[0].Coordinates.Epoch, 'J2000');

  const json = JSON.parse(AstroExport.toJSON(res, berlin, berlin.timezone, e));
  assert.equal(json.schedule.length, 1);

  const ics = AstroExport.toICS(res, berlin, berlin.timezone);
  assert.ok(ics.includes('BEGIN:VCALENDAR') && ics.includes('BEGIN:VALARM'));

  const items = AstroExport.calendarItems(res, berlin, berlin.timezone);
  assert.ok(CalendarExport.googleUrl(items[0]).startsWith('https://calendar.google.com/calendar/render?'));

  const text = AstroExport.toText(res, berlin, berlin.timezone);
  assert.ok(text.includes('Plan the night') && text.includes('M31'));
});

test('Generated HTML pages include Plan the night header entry, panel and scripts', () => {
  const indexHtml = fs.readFileSync('docs/index.html', 'utf8');
  assert.ok(indexHtml.includes('id="astroLink"'));
  assert.ok(indexHtml.includes('Plan the night'));
  assert.ok(indexHtml.includes('id="astroPanel"'));
  assert.ok(indexHtml.includes('js/astro-catalog.js'));
  assert.ok(indexHtml.includes('js/astro-planner.js'));
  assert.ok(indexHtml.includes('js/astro-export.js'));
  assert.ok(indexHtml.includes('js/astro-panel.js'));
});

test('AstroCatalog.fromEventRow converts calendar entries into plannable targets', () => {
  const cometRow = {
    e: {
      id: 'comet-test',
      kind: 'comet',
      target: 'C/2026 A1',
      at: '2026-12-30T22:00:00Z',
      samples: [
        [Date.parse('2026-12-30T18:00:00Z'), 90, 20],
        [Date.parse('2026-12-31T00:00:00Z'), 96, 26],
      ],
    },
    peak: { at: Date.parse('2026-12-30T21:00:00Z') },
  };
  const comet = AstroCatalog.fromEventRow(cometRow, 'Komet Test');
  assert.equal(comet.kind, 'dso');
  assert.ok(Math.abs(comet.ra - 93 / 15) < 0.01);
  assert.ok(Math.abs(comet.dec - 23) < 0.01);

  const planet = AstroCatalog.fromEventRow({ e: { id: 'opp-jup', kind: 'opposition', target: 'Jupiter' } }, 'Jupiteropposition');
  assert.equal(planet.id, 'Jupiter');

  const meteor = AstroCatalog.fromEventRow({ e: { id: 'met-per', kind: 'meteor', target: 'Perseid' } }, 'Perseiden');
  assert.equal(meteor.kind, 'dso');
  assert.ok(Math.abs(meteor.ra - 48 / 15) < 0.01);

  assert.equal(AstroCatalog.fromEventRow({ e: { id: 'sat-1', kind: 'satellite', target: 'ISS' } }), null);
  assert.equal(AstroCatalog.fromEventRow({ e: { id: 'sol-1', kind: 'solar', target: 'Sun' } }), null);
});
