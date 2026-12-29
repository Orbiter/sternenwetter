const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { evaluate } = require('../docs/js/event-status.js');
const { confirm, recordChecks, review, snapshot, validate } = require('../tools/event-paths.cjs');
const registry = require('../events/published.json');
const catalog = require('../events/catalog.json');
const pilots = require('../events/pilot-windows.json');
const { sourceFailure: failure } = require('./fixtures/event-maintenance.json');

const ms = Date.parse;
const iso = (time) => new Date(time).toISOString();
const empty = { events: [], sources: [] };
const { startsAt, endsAt, reviewAt, checks } = failure;
const initial = {
  id: failure.id,
  catalogId: failure.id,
  slug: 'test',
  title: 'Test',
  windows: [{ startsAt, endsAt }],
  reviewAt,
};
const feed = (check) => ({
  events: [{ id: failure.id, at: failure.at, sources: ['fixture'] }],
  sources: [{ key: 'fixture', name: 'Test', url: 'https://example.org/', ...check }],
});
const saved = confirm(empty, feed(checks[0]), [initial]);
const [page] = saved.events;
const current = snapshot(page, feed(checks[0]));

function boundary(data, at, before, from) {
  for (const delta of [-1, 0, 1]) {
    const now = ms(at) + delta;
    const result = evaluate(data, now);
    const state = delta < 0 ? before : from;
    assert.equal(result.state, state, iso(now));
    const enabled = state === 'upcoming' || state === 'ongoing';
    assert.equal(result.canPlan, enabled);
    assert.equal(result.canExport, enabled);
    assert.equal(result.remaining.length > 0, enabled);
    for (const w of result.remaining) assert.ok(now <= w.startsAt && w.startsAt < w.endsAt);
    assert.ok(result.nextChangeAt === null || result.nextChangeAt > now);
  }
}

test('all four reservations retain the reviewed windows and exact start and end boundaries', () => {
  for (const pilot of pilots.events) {
    const p = registry.events.find((r) => r.catalogIds[0] === pilot.catalogId);
    const data = snapshot(p, catalog);
    assert.deepEqual(data.windows, pilot.windows);
    assert.equal(data.checkedAt, p.checkedAt);
    for (const w of data.windows) {
      boundary(data, w.startsAt, 'upcoming', 'ongoing');
      boundary(data, w.endsAt, 'ongoing', w === data.windows.at(-1) ? 'archived' : 'upcoming');
    }
  }
});

test('the first Perseid night drops out during the day, then only the remaining minutes are available', () => {
  const p = registry.events.find((r) => r.id === 'sw-0002');
  const data = snapshot(p, catalog);
  const [first, second] = data.windows;
  const gap = evaluate(data, ms(first.endsAt));
  assert.equal(gap.nextChangeAt, ms(second.startsAt));
  assert.deepEqual(gap.remaining, [{ startsAt: ms(second.startsAt), endsAt: ms(second.endsAt) }]);
  const now = ms(second.endsAt) - 1;
  const last = evaluate(data, now);
  assert.deepEqual(last.remaining, [{ startsAt: now, endsAt: now + 1 }]);
  assert.equal(last.nextChangeAt, now + 1);
});

test('midnight on New Year’s Eve does not end an overnight observation', () => {
  const overnight = {
    ...current,
    reviewAt: null,
    windows: [{ startsAt: '2030-12-31T21:00:00Z', endsAt: '2031-01-01T04:30:00Z' }],
  };
  boundary(overnight, '2030-12-31T23:00:00Z', 'ongoing', 'ongoing'); // midnight in Berlin
  boundary(overnight, '2031-01-01T00:00:00Z', 'ongoing', 'ongoing');
  boundary(overnight, overnight.windows[0].endsAt, 'ongoing', 'archived');
});

test('review deadlines block at the exact millisecond, including during an observation', () => {
  assert.equal(evaluate(current, ms(reviewAt) - 1).nextChangeAt, ms(reviewAt));
  boundary(current, reviewAt, 'upcoming', 'unconfirmed');
  boundary({ ...current, reviewAt: failure.at }, failure.at, 'ongoing', 'unconfirmed');
  boundary(current, endsAt, 'unconfirmed', 'archived');
  assert.equal(evaluate(current, ms(endsAt)).nextChangeAt, null);
});

test('builds and failed imports cannot advance the last successful source check', () => {
  const copy = structuredClone(saved);
  const old = feed(checks[0]);
  old.updated = iso(ms(reviewAt) + 1);
  old.events[0].updated = old.updated;
  assert.equal(review(saved, old, ms(reviewAt))[0].reason, 'review due');
  assert.deepEqual(recordChecks(saved, old), saved);
  const failed = feed(checks[1]);
  assert.deepEqual(recordChecks(saved, failed), saved);
  const data = snapshot(page, failed);
  assert.equal(data.checkedAt, iso(ms(checks[0].checked)));
  assert.equal(evaluate(data, ms(checks[1].checked)).state, 'unconfirmed');
  assert.deepEqual(saved, copy);
});

test('a successful recheck clears the deadline only for the remaining lifetime', () => {
  const recovered = feed(checks[2]);
  const updated = recordChecks(saved, recovered);
  const [record] = updated.events;
  assert.equal(record.checkedAt, iso(ms(checks[2].checked)));
  assert.equal(record.reviewAt, null);
  const data = snapshot(record, recovered);
  assert.equal(evaluate(data, ms(checks[2].checked)).state, 'upcoming');
  boundary(data, startsAt, 'upcoming', 'ongoing');
  boundary(data, endsAt, 'ongoing', 'archived');
  const late = feed({ ok: true, checked: iso(ms(endsAt) + 1) });
  const [past] = recordChecks(saved, late).events;
  assert.equal(evaluate(snapshot(past, late), ms(endsAt) + 2).state, 'archived');
});

test('both Apophis feeds must pass the deadline, even when the import itself succeeds', () => {
  const apophis = registry.events.find((p) => p.slug === 'apophis');
  const deadline = '2029-04-10T12:00:00Z';
  const due = { events: [{ ...apophis, reviewAt: deadline }] };
  const event = catalog.events.find((e) => e.id === apophis.catalogIds[0]);
  const release = {
    events: [event],
    sources: apophis.archive.sources.map((s, i) => ({ ...s, ok: true, checked: iso(ms(deadline) + i * 2 - 1) })),
  };
  const [partial] = recordChecks(due, release).events;
  assert.equal(partial.reviewAt, deadline);
  assert.equal(evaluate(snapshot(partial, release), ms(deadline) + 2).state, 'unconfirmed');
  release.sources[0].checked = deadline;
  const [complete] = recordChecks(due, release).events;
  assert.equal(complete.reviewAt, null);
  assert.equal(complete.checkedAt, iso(ms(deadline)));
  release.events = [{ ...event, sources: [event.sources[0]] }];
  assert.equal(snapshot(complete, release).issue, 'missing source');
});

test('missing, withdrawn or uncertain data block planning until final expiry takes precedence', () => {
  for (const flags of [{ unverified: true }, { archived: true }, { withdrawn: true }, { at: endsAt }]) {
    const release = feed(checks[0]);
    Object.assign(release.events[0], flags);
    boundary(snapshot(page, release), endsAt, 'unconfirmed', 'archived');
    assert.equal(evaluate(snapshot(page, release), ms(reviewAt) - 1).canExport, false);
  }
  const withdrawn = confirm(saved, feed(checks[0]), [{ ...initial, withdrawn: true }]);
  assert.equal(snapshot(withdrawn.events[0], feed(checks[2])).issue, 'withdrawn');
  const offline = JSON.parse(JSON.stringify(saved));
  boundary(snapshot(offline.events[0], empty), endsAt, 'unconfirmed', 'archived');
  boundary(snapshot(offline.events[0], null), endsAt, 'unconfirmed', 'archived');
  assert.equal(snapshot(page, { events: feed(checks[0]).events }).issue, 'unverified source');
  assert.deepEqual(review(offline, empty, ms(endsAt)), []);
});

test('a corrected date cannot inherit the original observation window', () => {
  const moved = feed(checks[0]);
  moved.events[0].at = '2030-05-01T12:00:00Z';
  const [record] = confirm(saved, moved, [{ id: page.id, catalogId: page.catalogIds[0] }]).events;
  assert.equal(evaluate(snapshot(record, moved), ms(endsAt)).state, 'unconfirmed');
});

test('invalid or overlapping intervals and missing verification never enable planning', () => {
  for (const windows of [
    [],
    [{ startsAt, endsAt: startsAt }],
    [{ startsAt: '2030-02-29T11:00:00Z', endsAt }],
    [{ startsAt: '2030-04-19T20:00:00', endsAt }],
    [...initial.windows, ...initial.windows],
  ]) {
    assert.throws(() => validate({ events: [{ ...page, windows }] }), /Invalid windows/);
    assert.equal(evaluate({ ...current, windows }, ms(reviewAt) - 1).canPlan, false);
  }
  assert.throws(() => evaluate(current), /explicit time/);
  for (const changes of [{ checkedAt: null }, { checkedAt: endsAt }, { reviewAt: 'invalid' }, { verified: false }])
    assert.equal(evaluate({ ...current, ...changes }, ms(reviewAt) - 1).canPlan, false);
});

test('a standalone browser script uses the same serialized snapshot without Node, DOM or network', () => {
  const browser = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../docs/js/event-status.js'), 'utf8'), browser);
  for (const now of [ms(reviewAt) - 1, ms(reviewAt), ms(endsAt)]) {
    const result = browser.EventStatus.evaluate(JSON.parse(JSON.stringify(current)), now);
    assert.deepEqual(JSON.parse(JSON.stringify(result)), evaluate(current, now));
  }
});

test('the offline importer preserves both files on total failure and records only verified recoveries', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'event-import-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const file of [
    'tools/update-events.cjs', 'tools/event-paths.cjs', 'tools/site-urls.cjs', 'tools/extra-events.cjs', 'tools/long-events.cjs',
    'docs/vendor/astronomy.js', 'docs/js/time.js', 'docs/js/event-status.js', 'events/sources.json',
  ]) {
    fs.mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
    fs.copyFileSync(path.resolve(__dirname, '..', file), path.join(root, file));
  }
  const { update } = require(path.join(root, 'tools/update-events.cjs'));
  const file = path.join(root, 'events/catalog.json');
  const published = path.join(root, 'events/published.json');
  const due = { ...registry.events.find((p) => p.id === 'sw-0002'), reviewAt: '2027-07-01T10:00:00Z' };
  // Apophis has a saved successful Horizons report that is never requested when the first feed fails.
  const previous = JSON.stringify({
    events: catalog.events.filter((e) => e.id === due.catalogIds[0] || e.des === '99942'),
    sources: catalog.sources.filter((s) => s.key === 'almanac-2027' || s.key.startsWith('horizons-asteroid-99942')),
  });
  const original = JSON.stringify({ events: [due] });
  fs.writeFileSync(file, previous);
  fs.writeFileSync(published, original);
  const now = ms(due.reviewAt) + 1;
  t.mock.method(Date, 'now', () => now);
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'warn', () => {});
  const available = new Set();
  t.mock.method(globalThis, 'fetch', async (url) => {
    const year = url.match(/almanac(\d{4})gmt/)?.[1];
    if (!available.has(year)) return new Response('', { status: 503 });
    return new Response('Greenwich Mean Time ' + year + '\nAug 13  08     Perseid Meteor Shower\n</html>');
  });
  await assert.rejects(update(), /Previous catalog retained/);
  assert.equal(fs.readFileSync(file, 'utf8'), previous);
  assert.equal(fs.readFileSync(published, 'utf8'), original);

  available.add('2028');
  const partial = await update();
  assert.equal(snapshot(due, partial).issue, 'unverified');
  assert.deepEqual(JSON.parse(fs.readFileSync(published)).events[0], due);

  available.add('2027');
  const recovery = await update();
  const [restored] = JSON.parse(fs.readFileSync(published)).events;
  assert.equal(restored.checkedAt, iso(now));
  assert.equal(restored.reviewAt, null);
  assert.equal(evaluate(snapshot(restored, recovery), now).state, 'upcoming');
});
