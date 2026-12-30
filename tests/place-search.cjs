const test = require('node:test');
const assert = require('node:assert/strict');
require('../docs/js/catalog');
require('../docs/js/places');
require('../docs/js/sternenparks');

function client(ctx, request) {
  delete require.cache[require.resolve('../docs/js/place-search')];
  require('../docs/js/place-search');
  ctx.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(opts.referrerPolicy, 'no-referrer');
    assert.equal(opts.credentials, 'omit');
    const key = /^https:\/\/laufwetter\.de\/js\/autocomplete\/([a-z]{3})\.json$/.exec(url);
    assert.ok(key);
    return request(key[1]);
  });
  return PlaceSearch;
}

test('nine published city guides followed by twelve parks, without a network request', (ctx) => {
  const search = client(ctx, () => assert.fail());
  const suggestions = search.local('', [], false);
  assert.deepEqual(suggestions.map(Places.id), ['hamburg', 'berlin', 'muenchen', 'koeln',
    'frankfurt_am_main', 'dresden', 'stuttgart', 'wien', 'zuerich', ...Sternenparks.all().map(Places.id)]);
  assert.equal(search.local('', [], true).length, 12);
  for (const p of Sternenparks.all()) assert.ok(search.local(p.title, [], false).includes(p));
  assert.equal(search.local('Rhoen', [], false)[0].id, 'sternenpark_rhoen');
  assert.deepEqual(search.local('Hamburg', [], false), []);
});

test('one API request per prefix, local matching, unambiguous public IDs and no arbitrary URL lookups', async (ctx) => {
  const requests = [];
  const search = client(ctx, (key) => {
    requests.push(key);
    return Response.json([
      ['Neustadt an der Weinstraße', 49.35, 8.14, 53], ['Neustadt', 53.55, 9.99, 12, 'Hamburg'],
      ['Neustadt', 51.47, 10.47, 1, 'Thüringen'], null, ['Neustadt', 142, 0, 0],
    ]);
  });
  assert.deepEqual(await search.search('Ne'), []);
  const [a, b, c] = await search.search('Neustadt');
  assert.equal(a.label, 'Hamburg');
  assert.equal(b.label, 'Thüringen');
  assert.equal(c.title, 'Neustadt an der Weinstraße');
  assert.equal((await search.search('Neustadt an der Weinstrasse')).length, 1);
  assert.notEqual(a.id, b.id);
  assert.equal(b.id, search.parse(['Anderer Name', 51.47, 10.47, 1]).id);
  assert.equal(await search.resolve('geo-neustadt-5147-1047'), b);
  assert.equal(await search.resolve('geo-neustadt-5000-999'), undefined);
  assert.equal(await search.resolve('geo-../bad-5000-900'), null);
  assert.deepEqual(requests, ['neu']);
  const station = Catalog[0];
  assert.equal(Places.publicPlace({ place: b, station }), b);
  assert.equal(Places.publicPlace({ place: b, station, manual: true }), station);
});

test('old and new favourites for the same coordinates share one saved place offline', async (ctx) => {
  const search = client(ctx, () => assert.fail());
  const old = 'geo-oberursel-5021-858';
  const store = {
    city: old, favorites: [old, 'geo-50.21,8.58'],
    selectedPlaces: [['Oberursel', 50.21, 8.58, 46, 'Hessen']],
  };
  ctx.mock.method(Places, 'read', (key, fallback) => store[key] ?? fallback);
  ctx.mock.method(Places, 'save', (key, value) => { store[key] = value; });
  assert.deepEqual(search.favorites(), ['geo-50.21,8.58']);
  const place = await search.resolve(old);
  assert.equal(place.id, search.favorites()[0]);
  assert.equal(search.known(place.id).title, 'Oberursel');
  search.remember(place);
  assert.equal(store.selectedPlaces.length, 1);
  assert.equal(search.local('Ober', search.favorites(), false).length, 1);
});

test('different names for one point remain searchable with the exact match first', async (ctx) => {
  const search = client(ctx, () => Response.json([
    ['Oberursel (Taunus)', 50.21, 8.58, 46], ['Oberursel', 50.21, 8.58, 1],
  ]));
  assert.deepEqual((await search.search('Oberursel')).map((p) => p.title), ['Oberursel']);
  assert.deepEqual((await search.search('Oberursel Taunus')).map((p) => p.title), ['Oberursel (Taunus)']);
});

test('coordinates identify public places independently of the optional Laufwetter label', () => {
  const params = new URLSearchParams('lat=50.21&lon=8.58');
  const point = Places.coordinates(params, '#Oberursel');
  assert.equal(point.title, 'Oberursel');
  assert.equal(point.id, Places.coordinates(params).id);
  assert.equal(point.id, Places.coordinates(params, '#Berlin').id);
  assert.equal(Places.coordinates(params, '#Bad_Homburg').title, 'Bad Homburg');
  assert.equal(Places.coordinates(params, '#Z%C3%BCrich').title, 'Zürich');
  assert.ok(Places.coordinates(params, '#%zz').unnamed);
  assert.ok(Places.coordinates(params, '#%3Cimg%3E').unnamed);
  const out = new URLSearchParams('ort=berlin');
  assert.equal(Places.writePlace(out, point), '#Oberursel');
  assert.equal(String(out), 'lat=50.21&lon=8.58');
  assert.equal(Places.writePlace(out, point, '#nights'), '#nights');
  assert.equal(Places.coordinates(out, '#nights').title, 'Oberursel');
  Places.writePlace(out, { id: 'berlin' });
  assert.equal(String(out), 'ort=berlin');
  for (const bad of ['lat=50', 'lat=50&lon=', 'lat=50&lat=51&lon=8', 'lat=50x&lon=8',
    'lat=91&lon=8', 'lat=50&lon=-181', 'lat=NaN&lon=8']) {
    assert.equal(Places.coordinates(new URLSearchParams(bad)), null, bad);
  }
});

test('umlauts and German spellings are searchable, missing prefixes are cached, failures can be retried', async (ctx) => {
  let count = 0;
  const search = client(ctx, (key) => {
    count++;
    if (count === 1) throw Error('offline');
    return key === 'mun' ? Response.json([['Munich', 48.14, 11.58, 1505]]) : new Response('', { status: 404 });
  });
  await assert.rejects(search.search('München'));
  for (const text of ['München', 'Muenchen', 'Munich', 'Muenchen']) {
    const [city] = await search.search(text);
    assert.equal(city.title, 'München');
    assert.equal(city.lat, 48.14);
    assert.equal(city.lon, 11.58);
  }
  assert.equal(count, 3);
});
