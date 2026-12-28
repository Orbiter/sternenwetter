const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { monthFor, validate, confirm, review, writeNotices } = require('../tools/event-paths.cjs');
const catalog = require('../events/catalog.json');
const pilots = require('../events/pilot-windows.json');
const registry = require('../events/published.json');
const { monthBoundary, rescheduled } = require('./fixtures/event-maintenance.json');

const empty = { events: [] };
const { id, before, after } = rescheduled;
const source = { key: 'test', name: 'Test', url: 'https://example.org/source', ok: true };
const feed = (...rows) => ({
  sources: [source],
  events: rows.map((r) => ({ id: r.catalogId, at: r.at, sources: ['test'] })),
});
const change = { id, slug: 'test', title: 'Test <A> & B', catalogId: before.catalogId };
const original = confirm(empty, feed(before), [change]);
const move = (registry, row) => confirm(registry, feed(row), [{ id, catalogId: row.catalogId }]);

test('four registered pilots survive a reordered release and retain their series and source links', () => {
  const expected = [
    'ereignisse/2027/08/sonnenfinsternis.html',
    'ereignisse/2027/08/perseiden.html',
    'ereignisse/2028/08/perseiden.html',
    'ereignisse/2029/04/apophis.html',
  ];
  const reservations = validate(registry);
  for (const path of expected) assert.ok(reservations.has(path));
  const [a, b] = registry.events.filter((p) => p.seriesId === 'perseiden');
  assert.notEqual(a.id, b.id);
  const changes = registry.events.map((p) => {
    const pilot = pilots.events.find((e) => e.catalogId === p.catalogIds[0]);
    if (expected.includes(p.path)) {
      assert.equal(p.archive.at, pilot.at);
      assert.deepEqual(p.archive.sources.map((s) => s.key), pilot.sources);
    }
    return { id: p.id, catalogId: p.catalogIds[0] };
  });
  const reversed = { ...catalog, events: [...catalog.events].reverse() };
  assert.deepEqual(review(registry, reversed), []);
  assert.deepEqual(confirm(registry, reversed, changes.reverse()), registry);
});

test('Berlin determines the month of an instant, while source dates keep their month', () => {
  const aurigids = catalog.events.find((e) => e.id === 'meteor-AUR-2028-08-31');
  assert.equal(monthFor(aurigids.at), '2028/09');
  assert.equal(monthFor(monthBoundary.at), monthBoundary.expectedMonth);
  assert.equal(monthFor('2030-12-31T23:00:00Z'), '2031/01');
  assert.equal(monthFor('2028-02-29'), '2028/02');
  const dated = feed({ ...before, at: '2030-12-31T23:00:00Z' });
  dated.events[0].precision = 'DAY';
  assert.equal(confirm(empty, dated, [change]).events[0].path, 'ereignisse/2030/12/test.html');
  for (const invalid of ['2027-02-29', '2028-04-31', '2030-01-01T22:00:00', '2030-13-01'])
    assert.throws(() => monthFor(invalid));
});

test('same-month corrections preserve the address and all catalog IDs', () => {
  const correction = { catalogId: 'test-december-30', at: '2030-12-30T21:00:00Z' };
  const [updated] = move(original, correction).events;
  assert.equal(updated.path, original.events[0].path);
  assert.deepEqual(updated.previousPaths, []);
  assert.deepEqual(updated.catalogIds, [correction.catalogId, before.catalogId]);
  assert.equal(updated.archive.at, correction.at);
});

test('repeated moves link every previous path directly to the new month, including a return', (t) => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), 'event-paths-'));
  t.after(() => fs.rmSync(output, { recursive: true, force: true }));
  const january = move(original, after);
  assert.equal(january.events[0].path, 'ereignisse/2031/01/test.html');
  const february = move(january, { catalogId: 'test-feb', at: '2031-02-05' });
  const record = february.events[0];
  assert.deepEqual(record.previousPaths, [original.events[0].path, january.events[0].path]);
  writeNotices(february, output);
  for (const file of record.previousPaths) {
    const html = fs.readFileSync(path.join(output, file), 'utf8');
    assert.match(html, /<meta name="robots" content="noindex">/);
    assert.match(html, /Test &lt;A&gt; &amp; B/);
    const [, href] = html.match(/<a href="([^"]+)"/);
    const base = 'https://example.org/subdir/';
    assert.equal(new URL(href, base + file).href, base + record.path);
  }
  const restored = move(february, before).events[0];
  assert.equal(restored.path, original.events[0].path);
  assert.deepEqual(restored.previousPaths, [january.events[0].path, record.path]);
});

test('new names avoid previous addresses and suffixes stay stable regardless of input order', () => {
  const moved = move(original, after);
  const rows = ['a', 'b'].map((catalogId) => ({ ...before, catalogId }));
  const changes = rows.map((r) => ({ ...change, id: r.catalogId, catalogId: r.catalogId }));
  const result = confirm(moved, feed(...rows), changes);
  assert.deepEqual(result.events.slice(1).map((p) => p.path), [
    'ereignisse/2030/12/test-2.html',
    'ereignisse/2030/12/test-3.html',
  ]);
  assert.deepEqual(confirm(moved, feed(...rows.reverse()), changes.reverse()), result);
  assert.deepEqual(confirm(result, feed(...rows), changes), result);
});

test('a pruned catalog needs no guessed replacements to recover the archive', () => {
  const saved = move(original, after);
  const pruned = { updated: '2031-02-10T00:00:00Z', events: [], sources: [] };
  const restored = confirm(JSON.parse(JSON.stringify(saved)), pruned, []);
  assert.deepEqual(restored, saved);
  assert.deepEqual([...validate(restored)], ['ereignisse/2031/01/test.html', 'ereignisse/2030/12/test.html']);
  const snapshot = restored.events[0].archive;
  assert.equal(snapshot.title, change.title);
  assert.equal(snapshot.at, after.at);
  assert.equal(snapshot.sources[0].url, source.url);
  assert.equal(review(restored, pruned)[0].reason, 'missing');
});

test('report changed, uncertain or ambiguous matches without rewriting the registry', () => {
  const moved = move(original, after);
  const copy = structuredClone(moved);
  assert.equal(review(moved, feed(before, after))[0].reason, 'ambiguous');
  assert.equal(review(moved, feed(before))[0].reason, 'ambiguous');
  assert.equal(review(moved, feed({ ...after, at: before.at }))[0].reason, 'date changed');
  const failed = feed(after);
  failed.events[0].unverified = true;
  assert.equal(review(moved, failed)[0].reason, 'unverified');
  assert.throws(() => confirm(moved, failed, [{ id, catalogId: after.catalogId }]), /Unconfirmed/);
  assert.throws(() => confirm(empty, feed(before, before), [change]), /ambiguous/);
  assert.deepEqual(moved, copy);
});

test('reject unsafe or duplicate reservations before writing', () => {
  for (const slug of ['index', '../escape', 'a/b', 'A', 'a.html', 'name?x', ''])
    assert.throws(() => confirm(empty, feed(before), [{ ...change, slug }]));
  assert.throws(() => confirm(original, feed(before), [{ ...change, id: 'other' }]), /duplicate/);
  const bad = structuredClone(original);
  bad.events[0].previousPaths = ['../index.html'];
  assert.throws(() => validate(bad), /Invalid event path/);
  bad.events[0].previousPaths = [bad.events[0].path];
  assert.throws(() => validate(bad), /duplicate/);
});
