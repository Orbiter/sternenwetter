const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.Astronomy = require('../docs/vendor/astronomy.js');
for (const name of ['time', 'catalog', 'places', 'calendar-export', 'icons', 'ephemeris', 'laufwetter',
  'ranking', 'de', 'event-status', 'event-pages', 'event-runtime', 'sky-events', 'event-calendar'])
  require('../docs/js/' + name);

const { events } = require('../events/catalog.json');
const place = Catalog.find((c) => c.title === 'Berlin');
const zone = 'Europe/Berlin';
const at = Date.parse;

test('CalendarExport builds valid Google Calendar template URLs with UTC range and capped details', () => {
  const start = at('2027-08-02T08:00:00Z');
  const end = at('2027-08-02T10:23:14Z');
  const href = CalendarExport.googleUrl({
    title: 'Sonnenfinsternis · Berlin',
    start,
    end,
    details: 'Partielle Finsternis ' + 'x'.repeat(2000),
    location: 'Berlin',
  });
  const url = new URL(href);
  assert.equal(url.origin + url.pathname, 'https://calendar.google.com/calendar/render');
  assert.equal(url.searchParams.get('action'), 'TEMPLATE');
  assert.equal(url.searchParams.get('text'), 'Sonnenfinsternis · Berlin');
  assert.equal(url.searchParams.get('dates'), '20270802T080000Z/20270802T102314Z');
  assert.equal(url.searchParams.get('location'), 'Berlin');
  const details = url.searchParams.get('details');
  assert.ok(details.length <= 1600 && details.endsWith('…'));
  assert.throws(() => CalendarExport.googleUrl({ title: 'Test', start: NaN, end }));
});

test('CalendarExport formats local range labels and bell icon exists for the calendar dialog', () => {
  const label = CalendarExport.rangeLabel(at('2027-08-02T08:00:00Z'), at('2027-08-02T10:23:00Z'), zone);
  assert.equal(label, '2. August 2027 · 10:00–12:23 Uhr');
  assert.match(icon('bell', 18), /<svg[^>]*><path d="M6 8a6 6/);
});

test('EventCalendar.exportEntries drives both Google Calendar links and ICS with identical clipping and segments', () => {
  const eclipse = events.find((e) => EventRuntime.publication(e)?.id === 'sw-0001');
  const now = at('2027-08-02T09:00:00Z');
  const row = EventCalendar.derive({ events: [eclipse] }, place, Ephemeris.create(place), now, { zone, now, status: 'offline' })[0];
  const items = EventCalendar.exportEntries([row], zone, place.title, now);
  assert.equal(items.length, 1);
  assert.equal(items[0].uid, 'sw-0001');
  assert.equal(items[0].start, now);
  assert.equal(items[0].location, 'Berlin');
  const url = new URL(CalendarExport.googleUrl(items[0]));
  assert.match(url.searchParams.get('dates'), /^20270802T090000Z\/20270802T/);
  assert.equal(EventCalendar.exportEntries([row], zone, place.title, at(EventRuntime.publication(eclipse).windows[0].endsAt)).length, 0);

  const segmented = {
    ...row,
    segments: [
      { start: now, end: now + 120000, first: row.peak, last: row.peak, peak: { ...row.peak, at: now + 60000 } },
      { start: now + 300000, end: now + 420000, first: row.peak, last: row.peak, peak: { ...row.peak, at: now + 360000 } },
    ],
  };
  const split = EventCalendar.exportEntries([segmented], zone, place.title, now);
  assert.equal(split.length, 2);
  assert.equal(split[0].uid, 'sw-0001-teil-1');
  assert.equal(split[1].uid, 'sw-0001-teil-2');
});

test('CalendarExport omits empty location for distant manual points and strips newlines cleanly', () => {
  const href = CalendarExport.googleUrl({
    title: 'Jupiter beobachten · Eigener Standort',
    start: at('2027-01-04T20:00:00Z'),
    end: at('2027-01-04T22:00:00Z'),
    details: 'Zeile 1\nZeile 2',
    location: '',
  });
  const url = new URL(href);
  assert.equal(url.searchParams.get('location'), null);
  assert.equal(url.searchParams.get('details'), 'Zeile 1 Zeile 2');
});
