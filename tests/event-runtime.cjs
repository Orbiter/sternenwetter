const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.Astronomy = require('../docs/vendor/astronomy.js');
for (const name of ['time', 'catalog', 'ephemeris', 'laufwetter', 'ranking', 'de', 'event-status',
  'event-pages', 'event-runtime', 'sky-events', 'event-calendar']) require('../docs/js/' + name);
const { events } = require('../events/catalog.json');
const R = EventRuntime;
const event = (id) => events.find((e) => R.publication(e)?.id === id);
const place = (name) => Catalog.find((c) => c.title === name);
const zone = 'Europe/Berlin';
const at = Date.parse;
function local(e, p, now) {
  return EventCalendar.derive({ events: [e] }, p, Ephemeris.create(p), now, { zone, now, status: 'offline' })[0];
}

test('published meteors keep the late part of night two, never crossing a gap or the final dawn', () => {
  const e = event('sw-0002'), p = place('Genf');
  const [first, second] = R.publication(e).windows;
  const gap = at(first.endsAt);
  const candidates = SkyEvents.local(e, p, Ephemeris.create(p), gap).candidates;
  assert.ok(candidates.length);
  assert.ok(candidates.every((c) => c.at >= at(second.startsAt) && c.at < at(second.endsAt)));
  const now = at('2027-08-14T02:05Z');
  assert.ok(now > at(e.at) + 18 * NightTime.H);
  const row = local(e, p, now);
  assert.ok(row.at >= now && row.at < at(second.endsAt));
  assert.equal(local(e, p, at(second.endsAt)), undefined);
  const ics = EventCalendar.ics([row], zone, p.title, now);
  assert.match(ics, /UID:sw-0002@sternenwetter/);
  assert.match(ics, /DTEND:20270814T0[23]\d{4}Z/);
  assert.ok(ics.match(/DTEND:(\d+T\d+Z)/)[1] <= '20270814T031836Z');
});

test('export checks the clock again, clips contacts and removes expired rows from a mixed calendar', () => {
  const p = place('Berlin'), eclipse = event('sw-0001'), next = event('sw-0003');
  const now = at('2027-08-02T09:00Z');
  const row = local(eclipse, p, now);
  assert.equal(row.peak.start, now);
  const save = (time) => EventCalendar.ics([row, local(next, p, now)], zone, p.title, time);
  assert.match(save(now), /DTSTART:20270802T090000Z/);
  const after = save(at(R.publication(eclipse).windows[0].endsAt));
  assert.doesNotMatch(after, /sw-0001|Sonnenfinsternis/);
  assert.match(after, /UID:sw-0003@sternenwetter/);
  assert.equal((after.match(/BEGIN:VEVENT/g) || []).length, 1);
});

test('no recommendation or export after a review deadline, even with cached geometry', () => {
  const e = event('sw-0004'), page = R.publication(e), p = place('Berlin');
  const now = at('2029-04-13T16:00Z');
  const row = local(e, p, now);
  const review = page.reviewAt;
  try {
    page.reviewAt = new Date(now + 1).toISOString();
    assert.ok(R.exportWindow(row, now));
    assert.equal(R.exportWindow(row, now + 1), null);
    assert.equal(local(e, p, now + 1), undefined);
    assert.doesNotMatch(EventCalendar.ics([row], zone, p.title, now + 1), /BEGIN:VEVENT/);
  } finally {
    page.reviewAt = review;
  }
});
