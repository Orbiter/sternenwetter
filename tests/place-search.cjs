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
  assert.equal(await search.resolve(b.id), b);
  assert.equal(await search.resolve('geo-neustadt-5000-999'), undefined);
  assert.equal(await search.resolve('geo-../bad-5000-900'), null);
  assert.deepEqual(requests, ['neu']);
  const station = Catalog[0];
  assert.equal(Places.publicPlace({ place: b, station }), b);
  assert.equal(Places.publicPlace({ place: b, station, manual: true }), station);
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
