const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
globalThis.Astronomy = require('../docs/vendor/astronomy.js');
for (const name of ['time', 'catalog', 'ephemeris', 'laufwetter', 'ranking', 'de', 'event-status',
  'event-pages', 'event-runtime', 'sky-events', 'event-calendar']) require('../docs/js/' + name);

const { events } = require('../events/catalog.json');
const place = Catalog.find((c) => c.title === 'Hamburg');
const zone = 'Europe/Berlin';
const at = Date.parse;

function sampleRows() {
  const picks = events.filter((e) => ['sw-0001', 'sw-0002'].includes(EventRuntime.publication(e)?.id));
  const now = at('2027-07-01T12:00Z');
  return {
    now,
    rows: EventCalendar.derive({ events: picks }, place, Ephemeris.create(place), now, { zone, now, status: 'offline' }),
  };
}

test('event ICS exports include a 15-minute RFC 5545 VALARM by default and respect 75-byte line folding', () => {
  const { rows, now } = sampleRows();
  assert.equal(rows.length, 2);
  const longPlace = 'Frankfurt am Main · Sehr langer Beobachtungsstandort mit Umlauten äöüß';
  const ics = EventCalendar.ics(rows, zone, longPlace, now);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.equal((ics.match(/BEGIN:VALARM/g) || []).length, 2);
  assert.equal((ics.match(/END:VALARM/g) || []).length, 2);
  assert.equal((ics.match(/ACTION:DISPLAY/g) || []).length, 2);
  assert.equal((ics.match(/TRIGGER:-PT15M/g) || []).length, 2);
  assert.match(ics, /BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:-PT15M\r\nDESCRIPTION:Erinnerung:/);
  assert.ok(ics.split('\r\n').every((line) => Buffer.byteLength(line, 'utf8') <= 75));
});

test('event ICS supports custom reminder lead times and disabling VALARM with 0', () => {
  const { rows, now } = sampleRows();
  const halfHour = EventCalendar.ics([rows[0]], zone, place.title, now, 30);
  assert.match(halfHour, /TRIGGER:-PT30M/);
  const none = EventCalendar.ics([rows[0]], zone, place.title, now, 0);
  assert.doesNotMatch(none, /BEGIN:VALARM|TRIGGER:/);
});

test('night guide calendar export in app.js includes a 15-minute VALARM and UTF-8 line folding', () => {
  const source = fs.readFileSync('docs/js/app.js', 'utf8');
  assert.match(source, /'BEGIN:VALARM'/);
  assert.match(source, /'ACTION:DISPLAY'/);
  assert.match(source, /'TRIGGER:-PT' \+ minutes \+ 'M'/);
  assert.match(source, /'END:VALARM'/);
  assert.match(source, /size \+ len > 75/);
});
