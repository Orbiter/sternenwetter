const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('../docs/js/time.js');
require('../docs/js/places.js');
require('../docs/js/catalog.js');
require('../docs/js/laufwetter.js');
require('../docs/js/sternenparks.js');
require('../docs/js/observation-filters.js');
require('../docs/js/event-links.js');
require('../docs/js/cloud-comparison.js');
require('../docs/js/observation-clouds.js');

test('all standalone German Sternenparks have valid metadata, unique IDs and a weather station within 50 km', () => {
  const parks = Sternenparks.all();
  assert.equal(parks.length, 12);

  const stationIds = new Set(Catalog.map((c) => Places.id(c)));
  const seen = new Set();

  for (const p of parks) {
    assert.equal(p.park, true, p.id);
    assert.match(p.id, /^[a-z0-9_.,()-]{1,90}$/, p.id);
    assert.ok(!seen.has(p.id), 'duplicate park id: ' + p.id);
    assert.ok(!stationIds.has(p.id), 'park id collides with station: ' + p.id);
    seen.add(p.id);

    assert.equal(Places.id(p), p.id);
    assert.equal(p.timezone, 'Europe/Berlin');
    assert.ok(p.lat >= 47 && p.lat <= 55.5, 'lat out of Germany range: ' + p.id);
    assert.ok(p.lon >= 5.5 && p.lon <= 15.5, 'lon out of Germany range: ' + p.id);
    assert.ok(Number.isFinite(p.elevation) && p.elevation >= 0 && p.elevation < 3000, p.id);
    assert.ok(p.title && p.category && p.shortCategory && p.region && p.note && p.source, p.id);

    const station = Sternenparks.stationFor(p, Catalog);
    assert.ok(station, 'missing nearest station for ' + p.id);
    const km = Places.distance(p, station);
    assert.ok(km < 50, `${p.id} nearest station ${station.title} is ${km.toFixed(1)} km away`);

    // Ensure share link parser accepts every park ID
    const parsed = EventLinks.read(new URL(`https://sternenwetter.de/objekte/iss.html#iss?v=1&ort=${p.id}&bogen=20270115T1830Z`));
    assert.equal(parsed.ort, p.id);
  }

  // Regional & local initiatives are explicitly marked
  const alb = Sternenparks.byId('sternenpark_schwaebische_alb');
  assert.ok(alb);
  assert.equal(alb.initiative, true);
  assert.equal(alb.certified, null);

  const grimma = Sternenparks.byId('bismarckturm_grimma');
  assert.ok(grimma);
  assert.equal(grimma.initiative, true);
  assert.equal(grimma.certified, null);
  assert.equal(grimma.shortCategory, 'Sternenguckerturm');
  assert.equal(Places.id(Sternenparks.stationFor(grimma, Catalog)), 'leipzig');
});

test('Fulda is badged as Sternenstadt without duplicating the Laufwetter station', () => {
  const fulda = Catalog.find((c) => Places.id(c) === 'fulda');
  const berlin = Catalog.find((c) => Places.id(c) === 'berlin');
  assert.ok(fulda);
  assert.ok(berlin);

  assert.equal(Sternenparks.byId('fulda'), null);
  assert.ok(Sternenparks.badge(fulda));
  assert.equal(Sternenparks.badge(fulda).shortCategory, 'Sternenstadt');
  assert.match(Sternenparks.searchText(fulda), /Sternenstadt/);
  assert.equal(Sternenparks.badge(berlin), null);
  assert.equal(Sternenparks.searchText(berlin), '');
  assert.equal(Sternenparks.stationFor(fulda, Catalog), fulda);
});

test('Sternenparks.resolve handles regular stations, Sternenparks and unknown keys', () => {
  assert.equal(Sternenparks.resolve('hamburg', Catalog).title, 'Hamburg');
  assert.equal(Sternenparks.resolve('fulda', Catalog).title, 'Fulda');
  assert.equal(Sternenparks.resolve('sternenpark_westhavelland', Catalog).title, 'Sternenpark Westhavelland');
  assert.equal(Sternenparks.resolve('sternenpark_winklmoosalm', Catalog).elevation, 1160);
  assert.equal(Sternenparks.resolve('unbekannt', Catalog), null);
  assert.equal(Sternenparks.resolve('', Catalog), null);
  assert.equal(Sternenparks.resolve(null, Catalog), null);
});

test('generated Sternenparks guide and individual park pages exist and are indexed in sitemap', () => {
  const docsDir = path.resolve(__dirname, '..', 'docs');
  const sitemap = fs.readFileSync(path.join(docsDir, 'sitemap.xml'), 'utf8');

  const guidePath = path.join(docsDir, 'wissen', 'sternenparks.html');
  assert.ok(fs.statSync(guidePath).isFile(), 'docs/wissen/sternenparks.html missing');
  const deJs = fs.readFileSync(path.resolve(__dirname, '..', 'docs', 'js', 'de.js'), 'utf8');
  assert.ok(deJs.includes('wissen/sternenparks.html#guide'), 'parkGuide link in de.js must jump to #guide');
  const guideHtml = fs.readFileSync(guidePath, 'utf8');
  assert.match(guideHtml, /Was ist ein Sternenpark\?/);
  assert.match(guideHtml, /Lichtverschmutzung/);
  assert.match(guideHtml, /DarkSky International/);
  assert.match(guideHtml, /\.\.\/index\.html\?ort=fulda/);
  assert.match(sitemap, /wissen\/sternenparks\.html<\/loc>/);

  for (const p of Sternenparks.all()) {
    const file = path.join(docsDir, 'orte', p.id + '.html');
    assert.ok(fs.statSync(file).isFile(), 'missing park page: ' + p.id);
    const html = fs.readFileSync(file, 'utf8');
    assert.ok(html.includes(`data-place="${p.id}"`), p.id);
    assert.ok(html.includes(p.title), p.id);
    assert.ok(html.includes('Astronomische Dunkelheit'), p.id);
    assert.ok(html.includes('js/sternenparks.js'), p.id);
    assert.ok(html.includes('js/observation-clouds.js'), p.id);
    assert.ok(html.includes('id="openClouds"'), p.id);
    assert.ok(guideHtml.includes(`../orte/${p.id}.html`), 'guide missing link to ' + p.id);
    assert.ok(sitemap.includes(`/orte/${p.id}.html</loc>`), 'sitemap missing ' + p.id);
  }
});

test('all Sternenparks lie inside the Laufwetter cloud grid and evaluate CloudComparison cleanly', () => {
  const { grid } = require('./fixtures/clouds.json');
  const at = Date.parse('2026-12-27T17:30:00Z');
  const now = Date.parse('2026-12-27T17:45:00Z');
  const h0 = Date.parse('2026-12-27T17:00:00Z');
  const h1 = Date.parse('2026-12-27T18:00:00Z');

  for (const p of Sternenparks.all()) {
    const bounds = [
      [p.lon - 0.35, p.lat - 0.25],
      [p.lon + 0.35, p.lat + 0.25],
    ];
    const area = ObservationClouds.region(grid, bounds);
    assert.ok(!area.error, `${p.id} cloud grid error: ${area.error}`);
    assert.ok(area.tiles.length >= 1 && area.tiles.length <= 12, p.id);
  }

  const fakeForecast = (station, n0, n1) => ({
    lat: station.lat,
    lon: station.lon,
    issue: h0 - 3600000,
    retrieved: h0,
    rows: new Map([
      [h0, { N: n0 }],
      [h1, { N: n1 }],
    ]),
  });

  // Rhön is 0.5 km from Wasserkuppe -> inside 10 km verdict radius
  const rhoen = Sternenparks.byId('sternenpark_rhoen');
  const rhoenStation = Sternenparks.stationFor(rhoen, Catalog);
  const rhoenPred = CloudComparison.forecast(
    { forecast: fakeForecast(rhoenStation, 10, 10), status: 'fresh', place: rhoen, station: rhoenStation },
    at,
    now,
  );
  assert.equal(rhoenPred.cloud, 10);
  assert.equal(CloudComparison.verdict('clear', rhoenPred), 'Ähnliche Bewölkung');
  assert.equal(CloudComparison.verdict('cloudy', rhoenPred), 'Mehr Wolken als erwartet');

  // Bismarckturm Grimma is ~25.8 km from Leipzig -> valid forecast, transparent distance note for verdict
  const grimma = Sternenparks.byId('bismarckturm_grimma');
  const grimmaStation = Sternenparks.stationFor(grimma, Catalog);
  const grimmaPred = CloudComparison.forecast(
    { forecast: fakeForecast(grimmaStation, 20, 40), status: 'fresh', place: grimma, station: grimmaStation },
    at,
    now,
  );
  assert.equal(grimmaPred.cloud, 30);
  assert.equal(grimmaPred.interpolated, true);
  assert.equal(CloudComparison.verdict('clear', grimmaPred), 'Station außerhalb des Umkreises');
});
