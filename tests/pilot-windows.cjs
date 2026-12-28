// Recheck the editorial windows against the local release, without a clock or network.
const test = require('node:test');
const assert = require('node:assert/strict');
const catalog = require('../events/catalog.json');
const pilots = require('../events/pilot-windows.json');
const fixtures = require('./fixtures/event-maintenance.json');
global.Astronomy = require('../docs/vendor/astronomy.js');
for (const name of ['catalog', 'time', 'ephemeris', 'sky-events']) require('../docs/js/' + name);

function pilot(id) {
  const record = pilots.events.find((p) => p.catalogId === id);
  const event = catalog.events.find((e) => e.id === id);
  assert.ok(record && event, 'Review pilot against this catalog: ' + id);
  assert.ok(!event.unverified && !event.archived, id);
  assert.equal(record.at, event.at);
  assert.deepEqual(record.sources, event.sources);
  for (const key of record.sources) assert.ok(catalog.sources.some((s) => s.key === key && s.ok), key);
  return { event, windows: record.windows, at: Date.parse(event.at) };
}

function bounds(starts, ends) {
  return {
    startsAt: new Date(Math.min(...starts)).toISOString(),
    endsAt: new Date(Math.max(...ends)).toISOString(),
  };
}

test('the regional eclipse window spans first to last local contact', () => {
  const { event, windows, at } = pilot('solar-2027-08-02');
  const contacts = Catalog.map((p) => {
    const { peak } = SkyEvents.local(event, p, Ephemeris.create(p), at - 24 * NightTime.H);
    assert.equal(peak?.type, 'partial', p.title);
    assert.ok(peak.start < peak.maximum && peak.maximum < peak.end, p.title);
    return peak;
  });
  assert.deepEqual(windows, [bounds(contacts.map((c) => c.start), contacts.map((c) => c.end))]);
});

for (const id of ['meteor-Perseid-2027-08-13', 'meteor-Perseid-2028-08-12']) {
  test(id + ' has two distinct nights around the daytime maximum', () => {
    const { event, windows, at } = pilot(id);
    const nights = [-1, 0].map((offset) => {
      const start = NightTime.noon(at, 'Europe/Berlin', offset);
      const end = NightTime.noon(start, 'Europe/Berlin', 1);
      const dusk = [],
        dawn = [];
      for (const p of Catalog) {
        const sky = Ephemeris.create(p);
        const [evening] = sky.crossings('Sun', start, end, -1, -12);
        const [morning] = sky.crossings('Sun', start, end, 1, -12);
        assert.ok(evening < morning, p.title);
        dusk.push(evening);
        dawn.push(morning);
      }
      return bounds(dusk, dawn);
    });
    assert.deepEqual(windows, nights);
    assert.ok(Date.parse(windows[0].endsAt) < at && at < Date.parse(windows[1].startsAt));
    const berlin = Catalog.find((p) => p.title === 'Berlin');
    const { candidates } = SkyEvents.local(event, berlin, Ephemeris.create(berlin), at - 24 * NightTime.H);
    for (const w of windows)
      assert.ok(candidates.some((c) => Date.parse(w.startsAt) <= c.at && c.at < Date.parse(w.endsAt)));
  });
}

test('Apophis covers the encounter night within the two-minute Horizons series', () => {
  const { event, windows, at } = pilot('asteroid-99942Apophis2004MN4-2029-04-13');
  const start = NightTime.noon(at, 'Europe/Berlin');
  const end = NightTime.noon(start, 'Europe/Berlin', 1);
  assert.ok(event.samples[0][0] <= start && event.samples.at(-1)[0] >= end);
  for (let i = 1; i < event.samples.length; i++)
    assert.equal(event.samples[i][0] - event.samples[i - 1][0], 120000);
  const starts = [],
    ends = [];
  for (const p of Catalog) {
    const sky = Ephemeris.create(p);
    const { candidates } = SkyEvents.local(event, p, sky, start);
    const times = candidates.filter((c) => c.at < end).map((c) => c.at);
    assert.ok(times.length, p.title);
    starts.push(times[0]);
    // Include the entire last displayed minute, then verify the altitude at the cutoff.
    ends.push(times.at(-1) + 60000);
    assert.ok(SkyEvents.position(event, p, sky, Date.parse(windows[0].endsAt)).alt < 10, p.title);
  }
  assert.deepEqual(windows, [bounds(starts, ends)]);
});

test('maintenance fixtures are synthetic and straddle the intended boundaries', () => {
  const { monthBoundary: night, rescheduled: move, sourceFailure: failure } = fixtures;
  const inOrder = (...times) => {
    const ticks = times.map((time) => Date.parse(time));
    assert.ok(ticks.every((t, i) => Number.isFinite(t) && (!i || ticks[i - 1] < t)), times.join(' / '));
  };
  const month = (time) => {
    const { year, month } = NightTime.parts(Date.parse(time), 'Europe/Berlin');
    return year + '/' + String(month).padStart(2, '0');
  };
  for (const sample of [night, move.before, move.after, failure]) {
    const id = sample.catalogId || sample.id;
    assert.ok(id.startsWith('test-') && !catalog.events.some((e) => e.id === id));
    inOrder(sample.startsAt, sample.at, sample.endsAt);
    if (sample.expectedMonth) assert.equal(month(sample.at), sample.expectedMonth);
  }
  assert.deepEqual([month(night.startsAt), month(night.endsAt)], night.listedMonths);
  inOrder(night.startsAt, night.checkAt, night.endsAt);
  assert.notEqual(move.before.expectedMonth, move.after.expectedMonth);
  inOrder(move.checkAt, move.before.startsAt, move.before.endsAt, move.after.startsAt);
  assert.deepEqual(failure.checks.map((c) => c.ok), [true, false, true]);
  const [good, failed, recovered] = failure.checks.map((c) => c.checked);
  inOrder(good, failed, failure.reviewAt, recovered, failure.startsAt);
});
