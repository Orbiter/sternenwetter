const test = require('node:test');
const assert = require('node:assert/strict');
require('../docs/js/time');
require('../docs/js/places');
const { H } = NightTime;
const t = Math.floor(Date.now() / H) * H;
const stamp = (time) => new Date(time).toISOString();
const place = { lat: 0, lon: 0 };
const town = { ...place, lon: 0.1, stationId: 'other', title: 'Town' };
const load = () => Laufwetter.forecastFor(place, AbortSignal.timeout(2000));

// Multibyte names make character offsets differ from byte offsets.
function fixture(issue = t, prefix = '') {
  const index = [], chunks = [];
  let offset = 0;
  for (const [id, lon, N] of [['01025', 0.1, 10], ['other', 0.1, 99], ['B', -0.2, 20],
    ['C', 0.4, 60], ['D', 0.42, 100], ['far', 0.51, 0]]) {
    const data = {
      stationId: id, lat: 0, lon, name: prefix + 'Küste ' + id, elevation: 3, timezone: 'Europe/Oslo',
      issueTime: stamp(issue),
      timeseries: [
        { time: stamp(t), N, RR1c: 22, TTT: 273.15, FF: 5 },
        { time: stamp(t + H), N: N + (N < 70 ? 10 : 0), RR1c: id === 'C' ? undefined : N / 10 },
        { time: stamp(t + 2 * H), Neff: 2 },
      ],
    };
    const bytes = Buffer.from(JSON.stringify(data));
    chunks.push(bytes);
    index.push({ id, lat: 0, lon, elevation: 3, issueTime: data.issueTime, offset, length: bytes.length });
    offset += bytes.length;
  }
  return { index, bytes: Buffer.concat(chunks) };
}
function client(ctx, request) {
  delete require.cache[require.resolve('../docs/js/laufwetter')];
  require('../docs/js/laufwetter');
  ctx.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
    assert.equal(url.origin, 'https://laufwetter.de');
    assert.equal(url.search, '');
    const response = await request(url.pathname, options);
    return Object.defineProperty(response, 'url', { value: url.href });
  });
}
function range(data, header, hidden = false) {
  const [, start, end] = /^bytes=(\d+)-(\d+)$/.exec(header);
  const headers = hidden ? {} : { 'Content-Range': `bytes ${start}-${end}/${data.bytes.length}` };
  const r = new Response(data.bytes.subarray(+start, +end + 1), { status: 206, headers });
  return hidden ? Object.defineProperty(r, 'type', { value: 'cors' }) : r;
}

test('distinct neighbours, exact coordinates, byte ranges, weights and MOSMIX hourly boundaries', async (ctx) => {
  const data = fixture(), requests = [];
  client(ctx, (path, options) => {
    if (path === '/api/points/index.json') return Response.json(data.index);
    assert.equal(path, '/api/points/points.bin');
    requests.push(options.headers.Range);
    return range(data, options.headers.Range, true);
  });
  const W = Laufwetter;
  const exact = await W.forecastFor({ ...place, lon: 0.1 });
  assert.equal(exact.sources[0].id, '01025');
  assert.equal(exact.sources[0].weight, 1);
  assert.equal(requests.length, 1);
  const f = await load();
  assert.deepEqual(f.sources.map((s) => s.id), ['01025', 'B', 'C']);
  assert.deepEqual(requests, [0, 2, 3].map((i) => {
    const { offset, length } = data.index[i];
    return `bytes=${offset}-${offset + length - 1}`;
  }));
  assert.equal(f.timezone, 'Europe/Oslo');
  assert.ok(Math.abs(f.sources[0].weight - 4 / 7) < 1e-10);
  const slot = W.slot(f, t);
  assert.ok(Math.abs(slot.cloud - 25) < 1e-8);
  assert.ok(Math.abs(slot.rain - 4 / 3) < 1e-8);
  assert.ok(Math.abs(slot.temperature) < 1e-8);
  assert.ok(Math.abs(slot.wind - 18) < 1e-8);
  assert.equal(W.slot(f, t + H).cloud, undefined);
  assert.equal(W.slot(f, t + H).rain, undefined);
  assert.equal(W.nearest(place, [data.index.at(-1)]).length, 0);
  const points = await W.pointForecasts((list) => [list[0], list[2], list[3]]);
  assert.equal(W.spatialSlot(place, points, t).cloud, slot.cloud);
  assert.equal(W.spatialSlot({ ...place, lon: 0.1 }, points, t).cloud, 15);
  assert.equal(W.spatialSlot({ lat: 80, lon: 0 }, points, t), undefined);
});

test('night slots remain aligned with MOSMIX in fractional-offset time zones', () => {
  for (const [zone, start] of [['Asia/Kolkata', '12:30'], ['Asia/Kathmandu', '12:45']]) {
    const night = NightTime.night(NightTime.noon(t, zone), zone);
    assert.equal(night.hours.length, 24);
    assert.ok(night.hours.every((at) => at % H === 0));
    assert.equal(NightTime.label(night.hours[0], zone, true), start);
  }
});

test('a changed run reloads the index and repeats the whole selection', async (ctx) => {
  const old = fixture(t - H), current = fixture(t, 'neu ');
  let fetches = 0, reads = 0;
  client(ctx, (path, options) => {
    if (path.endsWith('index.json')) {
      fetches++;
      if (fetches === 2) assert.equal(options.cache, 'reload');
      return Response.json(fetches === 1 ? old.index : current.index);
    }
    reads++;
    return range(reads === 1 ? old : current, options.headers.Range);
  });
  const f = await load();
  assert.equal(f.issue, t);
  assert.equal(fetches, 2);
  assert.equal(reads, 6);
  assert.ok(f.sources.every((s) => s.name.startsWith('neu ')));
});

test('a full archive response is cancelled without reading or requesting station files', async (ctx) => {
  const data = fixture();
  let cancelled = 0, reads = 0;
  client(ctx, (path) => {
    if (path.endsWith('index.json')) return Response.json(data.index);
    assert.equal(path, '/api/points/points.bin');
    reads++;
    return new Response(new ReadableStream({ cancel() { cancelled++; } }), { status: 200 });
  });
  assert.equal(await load(), undefined);
  assert.equal(reads, 1);
  assert.equal(cancelled, 1);
});

test('a mismatched archive size cannot pass as a valid range even if the selected data matches', async (ctx) => {
  const data = fixture();
  let ranges = 0;
  client(ctx, (path, options) => {
    if (path.endsWith('index.json')) return Response.json(data.index);
    const response = range(data, options.headers.Range);
    const header = response.headers.get('Content-Range');
    response.headers.set('Content-Range', header + '0');
    ranges++;
    return response;
  });
  await assert.rejects(Laufwetter.pointForecasts((list) => [list[0]]), /Unexpected forecast range/);
  assert.equal(ranges, 2);
});

test('cities use the catalogued ID at duplicate coordinates and cache only that station', async (ctx) => {
  const data = fixture();
  const saved = new Map(), requests = [];
  client(ctx, (path, options) => {
    requests.push(path);
    if (path === '/api/points/index.json') return Response.json(data.index);
    assert.equal(path, '/api/points/points.bin');
    return range(data, options.headers.Range);
  });
  ctx.mock.method(Places, 'save', (k, v) => saved.set(k, v));
  ctx.mock.method(Places, 'read', (k, fallback) => saved.get(k) || fallback);
  const city = await Laufwetter.forecastFor(town);
  assert.equal(city.stationId, 'other');
  assert.equal(city.title, town.title);
  assert.equal(city.rows.get(t).N, 99);
  assert.equal(city.sources, undefined);
  assert.equal(city.source, 'points');
  assert.equal((await Laufwetter.forecastFor(town)).stationId, 'other');
  assert.equal(await Laufwetter.forecastFor({ ...town, stationId: 'missing' }), undefined);
  assert.deepEqual(requests, ['/api/points/index.json', '/api/points/points.bin']);
  await load();
  assert.equal(saved.size, 1);
  assert.deepEqual(Laufwetter.cached(town).rows, city.rows);
});

test('missing or stale point data cannot trigger a named station request', async (ctx) => {
  const paths = [];
  client(ctx, (path) => {
    paths.push(path);
    return Response.json(fixture(t - 13 * H).index);
  });
  assert.equal(await Laufwetter.forecastFor(town), undefined);
  assert.deepEqual(paths, ['/api/points/index.json']);
});

test('local archives use slices only, reject wrong IDs, incomplete or expired runs and never fetch', async (ctx) => {
  client(ctx, () => assert.fail('Unexpected network request'));
  const files = ({ index, bytes }) => {
    const file = new File([bytes], 'points.bin');
    file.arrayBuffer = () => assert.fail('Never buffer the full archive');
    return [new File([JSON.stringify(index)], 'index.json'), file];
  };
  const { forecast } = await Laufwetter.importPoints(place, files(fixture()));
  assert.equal(forecast.sources.length, 3);
  const city = await Laufwetter.importPoints(town, files(fixture()));
  assert.equal(city.forecast.stationId, 'other');
  assert.equal(city.forecast.title, town.title);
  await assert.rejects(Laufwetter.importPoints({ ...town, stationId: 'missing' }, files(fixture())));
  for (const change of [
    (d) => d.index[0].id = 'wrong',
    (d) => d.index[0].offset = -1,
    (d) => d.index[0].length--,
    (d) => d.index[0].issueTime = stamp(t - H),
    (d) => d.bytes = d.bytes.subarray(0, -1),
    (d) => d.bytes = Buffer.concat([d.bytes, Buffer.from(' ')]),
  ]) {
    const data = fixture();
    change(data);
    await assert.rejects(Laufwetter.importPoints(place, files(data)));
  }
  await assert.rejects(Laufwetter.importPoints(place, files(fixture(t - 13 * H))));
});
