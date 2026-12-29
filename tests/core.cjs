const test = require('node:test');
const assert = require('node:assert/strict');
global.Astronomy = require('../docs/vendor/astronomy.js');
for (const f of ['catalog', 'places', 'time', 'ephemeris', 'laufwetter', 'ranking', 'sky-chart'])
  require('../docs/js/' + f);
const T = NightTime,
  W = Laufwetter,
  H = T.H,
  z = 'Europe/Berlin';
const raw = require('./hamburg.json'),
  start = Date.parse(raw.timeseries[0].time);
const e = Ephemeris.create(Catalog.find((c) => c.title === 'Hamburg'));
const fixture = () => structuredClone(raw);
test('preceding precipitation, midpoint cloud, zero, SI conversions', () => {
  const f = W.parse(raw),
    one = W.slot(f, start),
    two = W.slot(f, start + H);
  assert.equal(T.clock(start, z), '21:00');
  assert.deepEqual([one.cloud, one.rain, two.cloud, two.rain], [30, 0, 65, 0.5]);
  assert.deepEqual([one.wind, one.temperature], [10.8, 2]);
  assert.deepEqual(W.slot(f, start + 2 * H), {});
  const a = fixture();
  for (const r of a.timeseries) r.N = 0;
  assert.equal(W.slot(W.parse(a), start).cloud, 0);
});
test('fallback uses same field at both ends, no interpolation across gaps', () => {
  const a = fixture();
  delete a.timeseries[0].N;
  assert.equal(W.slot(W.parse(a), start).field, 'Neff');
  assert.equal(W.slot(W.parse(a), start).cloud, 20);
  delete a.timeseries[1].Neff;
  delete a.timeseries[1].RR1c;
  assert.equal(W.slot(W.parse(a), start).cloud, undefined);
  assert.equal(W.slot(W.parse(a), start).rain, undefined);
  delete a.timeseries[0].Neff;
  assert.equal(W.slot(W.parse(a), start).cloud, undefined);
  a.timeseries.splice(1, 1);
  assert.deepEqual(W.slot(W.parse(a), start), {});
});
test('normalize order and reject invalid URLs, times, weather and zones', () => {
  const a = fixture();
  a.timeseries.push(a.timeseries[0]);
  a.timeseries.reverse();
  assert.deepEqual([...W.parse(a).rows.keys()], [start, start + H, start + 2 * H]);
  for (const p of Catalog) W.resolve(p.url);
  for (const url of [
    '..//x.json',
    '//evil.com/a.json',
    'https://evil.com/x.json',
    'a.txt',
    'x.json?x',
    'a%2fb.json',
    '../a.json',
  ])
    assert.throws(() => W.resolve(url));
  for (const patch of [
    { timezone: 'Europe/Nowhere' },
    { lat: -91 },
    { issueTime: '2026-02-31T12:00:00Z' },
    { lon: 400 },
  ])
    assert.throws(() => W.parse({ ...a, ...patch }));
  for (const patch of [{ time: '2026-12-27T22:00:00' }, { RR1c: -1 }, { N: 101 }, { FF: '1' }])
    assert.throws(() => W.parse({ ...a, timeseries: [...a.timeseries, { ...a.timeseries[0], ...patch }] }));
});
test('expiry depends on issue time or retrieval time', () => {
  const a = fixture(),
    f = W.parse(a, start);
  assert.ok(W.fresh(f, f.issue + 12 * H));
  assert.ok(!W.fresh(f, f.issue + 12 * H + 1));
  delete a.issueTime;
  assert.ok(!W.fresh(W.parse(a, start), start + 3 * H + 1));
});
test('ranking and vetoes', () => {
  const sky = { sun: -20, moon: -5, fraction: 1, alt: 45 };
  const score = (weather, status) => Ranking.evaluate('Stars', sky, weather, status);
  const clear = { cloud: 0, rain: 0 };
  assert.equal(score(clear).score, 100);
  const poor = score({ ...clear, cloud: 70 });
  assert.equal(poor.score, 30);
  assert.equal(Ranking.choose([{ ...poor, t: start }], start).peak, undefined);
  assert.equal(score({ ...clear, cloud: 85 }).reason, 'cloud');
  assert.equal(score({ cloud: 0 }).reason, 'missing');
  assert.equal(score({ ...clear, rain: 0.1 }).reason, 'rain');
  assert.equal(score(clear, 'stale').score, undefined);
  assert.equal(Ranking.evaluate('Mars', sky, clear).score, 94);
  assert.equal(Ranking.evaluate('Moon', sky, clear).reason, 'low');
  assert.equal(Ranking.evaluate('Moon', { ...sky, moon: 50, alt: 50 }, clear).score, 100);
});
test('runs prefer mean, duration, then earliest and skip running hour', () => {
  const run = (arr, now = start) =>
    Ranking.choose(
      arr.map((s, i) => ({
        t: start + i * H,
        g: 1,
        score: s,
        reason: s >= 60 ? 'good' : s >= 35 ? 'marginal' : 'poor',
      })),
      now,
    );
  assert.equal(run([70, 20, 65, 75, 0, 70, 70]).start, start + 2 * H);
  assert.equal(run([70, 70, 0, 71]).start, start + 3 * H);
  assert.equal(run([100, 0, 40], start + 1).quality, 'marginal');
  assert.equal(run([90, 60, 75]).end, start + 3 * H);
});
test('UTC instants across both Berlin DST changes', () => {
  const night = (t) => T.night(T.noon(Date.parse(t + 'T16:00Z'), z), z).hours;
  const spring = night('2026-03-28'),
    fall = night('2026-10-24');
  assert.equal(spring.length, 23);
  assert.equal(fall.length, 25);
  assert.equal(spring.filter((t) => T.clock(t, z) === '02:00').length, 0);
  assert.deepEqual(
    fall.filter((t) => T.clock(t, z) === '02:00').map((t) => T.label(t, z)),
    ['02:00 UTC+2', '02:00 UTC+1'],
  );
});
test('sunrise, sunset and planets vs PyEphem', () => {
  const t = Date.parse('2026-12-26T00:00Z');
  for (const [d, clock] of [
    [1, '07:36:12'],
    [-1, '15:05:05'],
  ]) {
    const [r] = e.crossings('Sun', t, t + 24 * H, d);
    assert.ok(Math.abs(r - Date.parse('2026-12-26T' + clock + 'Z')) < 180000);
  }
  for (const [body, alt] of [
    ['Mars', 47.3365],
    ['Jupiter', 49.4345],
  ]) {
    assert.ok(Math.abs(e.position(body, t + 3.5 * H).alt - alt) < 0.5);
  }
  const june = Date.parse('2026-06-21T10:00Z');
  assert.deepEqual(e.crossings('Sun', june, june + 24 * H, -1, -18), []);
  assert.ok(e.position('Sun', june + 12 * H).geometric > -18);
  assert.ok(SkyChart.point({ alt: 0, az: 90 })[0] < 0);
});
test('generated documents and sitemap agree, relative assets exist', () => {
  const fs = require('node:fs'),
    path = require('node:path');
  const sitemap = fs.readFileSync('docs/sitemap.xml', 'utf8');
  const expected = [];
  const paths = fs.readdirSync('docs', { recursive: true }).filter((f) => f.endsWith('.html'));
  const records = require('../events/published.json').events;
  const base = fs.readFileSync('docs/index.html', 'utf8').match(/rel="canonical" href="([^"]+)"/)[1];
  const guides = require('../tools/event-guides.cjs');
  const parks = require('../docs/js/sternenparks.js').all();
  const guideFiles = new Map(Object.entries(guides).map(([id, guide]) => ['wissen/' + id + '.html', guide]));
  assert.ok(paths.includes('objekte/iss.html'));
  assert.ok(paths.includes('wissen/sternenparks.html'));
  assert.equal(paths.filter((f) => !f.startsWith('ereignisse/') && !guideFiles.has(f)).length, 20 + parks.length);
  for (const file of guideFiles.keys()) assert.ok(paths.includes(file), file);
  assert.ok(paths.includes('ereignisse/index.html'));
  for (const record of records) {
    for (const file of [record.path, ...record.previousPaths]) assert.ok(paths.includes(file), file);
  }
  for (const file of paths) {
    const html = fs.readFileSync('docs/' + file, 'utf8');
    assert.ok(!html.includes('@@'), file);
    const headings = [...html.matchAll(/<h1>(.*?)<\/h1>/g)].map((m) => m[1]);
    const canonical = new URL(file.replace(/(^|\/)index\.html$/, '$1'), base).href;
    assert.deepEqual([...html.matchAll(/rel="canonical" href="([^"]+)"/g)].map((m) => m[1]), [canonical], file);
    let indexable = true;
    if (guideFiles.has(file)) {
      assert.deepEqual(headings, [guideFiles.get(file).title + ' beobachten']);
      assert.equal(html.match(/data-series="/g)?.length, 1, file);
      assert.doesNotMatch(html, /unavailable_after|noindex/);
    } else if (!file.startsWith('ereignisse/')) {
      assert.deepEqual(headings, ['Sternenwetter'], file);
    } else {
      assert.equal(headings.length, 1, file);
      const state = html.match(/<body data-state="([^"]+)"/)[1];
      indexable = ['current', 'upcoming', 'ongoing'].includes(state);
      if (file.endsWith('/index.html')) {
        const [, year, month] = file.split('/');
        if (year === 'index.html') assert.equal(headings[0], 'Himmelsereignisse');
        else if (month === 'index.html') assert.equal(headings[0], 'Himmelsereignisse ' + year);
        else assert.equal(headings[0], T.fmt(Date.UTC(+year, +month - 1, 1), z, { month: 'long', year: 'numeric' }));
        assert.equal(indexable, /class="entry" data-state="(upcoming|ongoing)"/.test(html), file);
      } else if (state === 'moved') {
        assert.deepEqual(headings, ['Termin geändert']);
        assert.ok(records.some((p) => p.previousPaths.includes(file)), file);
      } else {
        const record = records.find((p) => p.path === file);
        assert.ok(record, file);
        const title = record.archive.title.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
        assert.deepEqual(headings, [title + ' ' + file.split('/')[1]]);
        if (indexable) assert.ok(html.includes('unavailable_after: ' + record.windows.at(-1).endsAt), file);
      }
    }
    assert.equal(html.includes('content="noindex"'), !indexable, file);
    if (indexable) expected.push(canonical);
    for (const [, link] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      if (/^https?:/.test(link) || link.startsWith('#')) continue;
      const asset = path.join('docs', path.dirname(file), link.split(/[?#]/)[0]);
      assert.ok(fs.statSync(asset).isFile(), asset);
    }
  }
  const styles = fs.readFileSync('docs/ereignisse.css', 'utf8');
  for (const [, asset] of styles.matchAll(/url\(([^)]+)\)/g))
    assert.ok(fs.statSync(path.join('docs', asset)).isFile(), asset);
  const actual = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  assert.equal(new Set(actual).size, actual.length);
  assert.deepEqual(actual.sort(), expected.sort());
});
test('web app manifest declares standalone icons, shortcuts and screenshots with matching PNG assets', () => {
  const fs = require('node:fs'),
    path = require('node:path');
  const { pngDimensions } = require('../tools/pwa-assets.cjs');
  const manifest = JSON.parse(fs.readFileSync('docs/manifest.webmanifest', 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.background_color, '#080f1c');
  assert.equal(manifest.theme_color, '#080f1c');
  assert.ok(manifest.icons.some((i) => i.purpose === 'any' && i.sizes === '192x192'));
  assert.ok(manifest.icons.some((i) => i.purpose === 'any' && i.sizes === '512x512'));
  assert.ok(manifest.icons.some((i) => i.purpose === 'maskable' && i.sizes === '512x512'));
  assert.ok(manifest.shortcuts.length >= 3);
  assert.ok(manifest.screenshots.some((s) => s.form_factor === 'narrow'));
  assert.ok(manifest.screenshots.some((s) => s.form_factor === 'wide'));
  const checkPath = (rel) => {
    const file = path.join('docs', rel.split(/[?#]/)[0]);
    assert.ok(fs.statSync(file).isFile(), file);
    return file;
  };
  checkPath(manifest.start_url);
  for (const item of [...manifest.icons, ...manifest.screenshots, ...manifest.shortcuts.flatMap((s) => s.icons || [])]) {
    const file = checkPath(item.src);
    const [width, height] = item.sizes.split('x').map(Number);
    assert.deepEqual(pngDimensions(file), { width, height }, item.src);
  }
  for (const shortcut of manifest.shortcuts) checkPath(shortcut.url);
});
