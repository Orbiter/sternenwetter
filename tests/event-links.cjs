const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.Astronomy = require('../docs/vendor/astronomy');
globalThis.satellite = require('../docs/vendor/satellite');
for (const name of ['time', 'catalog', 'places', 'de', 'event-pages', 'event-runtime', 'event-links',
  'iss', 'sky-events', 'satellite-sources', 'satellite-passes', 'observation-filters'])
  require('../docs/js/' + name);
const { events } = require('../events/catalog.json');
const { build, classify, read, match } = EventLinks;
const base = new URL('https://example.org/himmel/');
const station = Catalog.find((p) => p.title === 'Berlin');
const at = Date.parse('2026-12-27T21:00:00Z');
const [orbit] = require('./iss.json');
const iss = ISS.event({ orbit, retrieved: at }, at);
const pass = { e: iss, originalAt: Date.parse('2026-12-28T04:08:20Z') };

test('calendar links accept published topics and complete, supported year/month pairs', () => {
  const filters = (search) => EventLinks.calendarFilters(new URLSearchParams(search), new Set([2027, 2028]));
  const empty = { year: '', month: '', category: '' };
  for (const month of ['8', '08']) {
    assert.deepEqual(filters('jahr=2027&monat=' + month), { year: '2027', month: '8', category: '' });
  }
  for (const [topic, category] of Object.entries({ mutual: 'mutual', meteor: 'meteor,trail', lunar: 'lunar', solar: 'solar' })) {
    const link = new URL('?kategorie=' + topic + '#special', base);
    assert.deepEqual(filters(link.search), { ...empty, category });
    assert.equal(read(link), null);
  }
  for (const bad of ['jahr=2027', 'monat=08', 'jahr=2027&monat=00', 'jahr=2027&monat=13', 'jahr=2027&monat=1e1',
    'jahr=2027&monat=2&monat=1', 'jahr=2027&jahr=2028&monat=1', 'jahr=2029&monat=08', 'jahr=2027.0&monat=1',
    'kategorie=constructor', 'kategorie=iss', 'kategorie=mutual&kategorie=lunar', 'kategorie=invalid']) {
    assert.deepEqual(filters(bad), empty, bad);
  }
});

test('all catalog entries have working targets, published documents always take priority', () => {
  let published = 0;
  for (const e of events) {
    const row = { e, at: 123 };
    const link = build(row, base);
    const page = EventRuntime.publication(e);
    if (page) {
      published++;
      assert.equal(classify(row), 'document');
      assert.equal(link.href, base + page.path);
    } else {
      const parsed = read(link);
      assert.equal(parsed.at, Date.parse(e.at), e.id);
      assert.equal(parsed.id, e.id);
      assert.equal(parsed.type, e.kind);
      assert.deepEqual(match(parsed, [row]), [row]);
      assert.equal(link.hash, '#eventResults');
      assert.equal(link.searchParams.has('ort'), false);
    }
  }
  assert.equal(published, Object.keys(EventPages).length);
});

test('object pages, pairs and recurring showers retain the exact occasion, even with other results first', () => {
  const cases = { fullmoon: 'mond', brilliance: 'venus', pair: null, meteor: null, star: null };
  for (const [kind, body] of Object.entries(cases)) {
    const options = events.filter((e) => e.kind === kind && !EventRuntime.publication(e)).map((e) => ({ e }));
    const r = options.at(-1), url = build(r, base);
    assert.equal(url.pathname, '/himmel/' + (body ? 'objekte/' + body + '.html' : 'index.html'));
    assert.deepEqual(match(read(url), options), [r]);
    assert.deepEqual(match(read(url), options.slice(0, -1)), []);
    assert.deepEqual(match(read(url), [r, r]), []);
  }
  assert.equal(read(new URL('?ziel=venus&zeit=123&ereignis=Mond#special', base)), null);
});

test('both ISS sources share the full geometric arc, independent of filters or remaining duration', () => {
  const filters = { time: [1020, 1050], alt: [15, 90], directions: [3] };
  const url = build(pass, base, { station, filters, free: true, weather: 'clear', reserve: 5 });
  const second = build({ e: { ...iss, kind: 'satellite', norad: '25544' },
    originalAt: Date.parse('2026-12-28T04:09:00Z') }, base, { station });
  assert.equal(url.pathname, '/himmel/objekte/iss.html');
  assert.match(url.hash, /bogen=20261228T0406Z/);
  const link = read(url);
  assert.equal(link.at, read(second).at);
  assert.deepEqual(link.filters, filters);
  assert.equal(link.free, true);
  assert.equal(link.reserve, 5);
  assert.equal(link.weather, 'clear');
  const arc = SatellitePasses.sharedArc(iss, station, link.at, true);
  assert.equal(arc.arcStart, Date.parse('2026-12-28T04:02:57Z'));
  assert.equal(arc.arcEnd, Date.parse('2026-12-28T04:09:30Z'));
  assert.equal(SatellitePasses.sharedArc(iss, station, link.at + 120000, true).arcStart, arc.arcStart);
  assert.equal(SatellitePasses.sharedArc(iss, station, link.at + 300000, true), null);
  const remaining = SatellitePasses.remaining(arc, Date.parse('2026-12-28T04:08:55Z'));
  assert.ok(remaining.peak.start > pass.originalAt);
  assert.equal(remaining.peak.samples.filter((p) => ObservationFilters.matches(p, filters, station.timezone)).length, 0);
  assert.equal(SatellitePasses.remaining(arc, arc.arcEnd), null);
});

test('ISS links accept the extensionless alias but stay scoped to the ISS document', () => {
  const url = build(pass, base, { station });
  const short = new URL('objekte/iss' + url.hash, base);
  const expected = read(url);
  assert.equal(expected.type, 'iss');
  assert.deepEqual(read(short), expected);
  assert.equal(read(new URL('objekte/jupiter.html' + url.hash, base)).invalid, true);
  assert.equal(read(new URL('objekte/iss-copy.html' + url.hash, base)).invalid, true);
  assert.equal(read(new URL(short.href + '&ort=hamburg')).invalid, true);
});

test('a coordinate link leaves the ISS fragment intact and the label is optional', () => {
  const place = Places.coordinates(new URLSearchParams('lat=52.52&lon=13.42'), '#Berlin');
  const url = build(pass, base, { station: place });
  assert.equal(url.search, '?lat=52.52&lon=13.42&name=Berlin');
  assert.match(url.hash, /^#iss\?v=1&bogen=/);
  assert.equal(read(url).ort, place.id);
  url.searchParams.delete('name');
  assert.equal(read(url).ort, place.id);
  url.searchParams.delete('lon');
  assert.equal(read(url).invalid, true);
});

test('satellites and trains require a station, a valid timestamp and an unambiguous arc', () => {
  const e = { kind: 'satellite', norad: '101101', id: 'satellite-101101', target: 'Private name' };
  const row = { ...pass, e };
  for (const place of Catalog) {
    const url = build(row, base, { station: place });
    assert.equal(read(url).ort, Places.id(place));
    assert.equal(read(url).id, e.norad);
    assert.doesNotMatch(url.href, /Private|lat=|lon=|EPOCH/);
  }
  const train = { e: events.find((e) => e.kind === 'starlink'), originalAt: at,
    phase: { start: at - 30000, end: at + 30000 } };
  const link = read(build(train, base, { station }));
  assert.equal(link.type, 'zug');
  assert.equal(classify({ e: train.e }), 'calendar');
  assert.deepEqual(match(link, [train]), [train]);
  assert.deepEqual(match(link, [{ ...train, phase: { start: at + 600000, end: at + 700000 } }]), []);
});

test('live links, revised launches and online schedules do not carry credentials or third-party URLs', () => {
  const live = { e: { kind: 'pair', id: 'live-Jupiter-Moon', at: new Date(at).toISOString(), key: 'secret' } };
  const launch = { id: 'launches-221', name: 'Mission', at };
  const video = { id: 'virtual-https://example.org/watch?token=secret-' + at, name: 'Mond & Sterne', at };
  for (const item of [live, launch, video]) {
    const url = build(item, base);
    assert.doesNotMatch(url.href, /secret|watch/);
    assert.deepEqual(match(read(url), [item]), [item]);
  }
  assert.equal(match(read(build(launch, base)), [{ ...launch, at: at + 1000 }]).length, 1);
  assert.deepEqual(match(read(build(video, base)), [{ ...video, at: at + 1000 }]), []);
});

test('invalid links cannot fall back to another occurrence or issue arbitrary lookups', () => {
  for (const suffix of ['?typ=__proto__&eintrag=a&zeit=' + at, '?typ=pair&eintrag=x&zeit=NaN',
    '?typ=pair&eintrag=x&zeit=' + at + '&zeit=0', '#satellit?v=1&ort=berlin&id=other&zeit=' + at,
    ...['&az=8', '&ort=x', '&uhr=900-800', '&hoehe=0-91', '&abstand=3', '&v=2', '&lat=22']
      .map((s) => '#iss?v=1&ort=berlin&bogen=20261228T0406Z' + s)]) {
    assert.equal(read(new URL('objekte/iss.html' + suffix, base)).invalid, true, suffix);
  }
});
