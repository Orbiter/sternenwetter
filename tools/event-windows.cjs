// Calculate proposed regional bounds offline. Reserving or changing an address remains explicit.
globalThis.Astronomy = require('../docs/vendor/astronomy.js');
for (const name of ['catalog', 'time', 'ephemeris', 'sky-events']) require('../docs/js/' + name);
const zone = 'Europe/Berlin';
const iso = (ms) => new Date(ms).toISOString();

function regional(local) {
  const available = local.filter((w) => w && w.start < w.end);
  if (!available.length) throw Error('No regional observing interval');
  available.sort((a, b) => a.start - b.start);
  const start = available[0].start;
  let end = available[0].end;
  for (const window of available) {
    if (window.start > end) throw Error('Review disconnected intervals');
    end = Math.max(end, window.end);
  }
  return { startsAt: iso(start), endsAt: iso(end) };
}

function windowsFor(event, places = Catalog) {
  const at = Date.parse(event.at);
  if (event.kind === 'meteor' && SkyEvents.radiants[event.target]) {
    const nights = [-1, 0].map((offset) => {
      const noon = NightTime.noon(at, zone, offset);
      const next = NightTime.noon(noon, zone, 1);
      return regional(places.map((place) => {
        const sky = Ephemeris.create(place);
        const [start] = sky.crossings('Sun', noon, next, -1, -12);
        const [end] = sky.crossings('Sun', noon, next, 1, -12);
        return { start, end };
      }));
    });
    const peakNight = nights.find((w) => Date.parse(w.startsAt) <= at && at < Date.parse(w.endsAt));
    return peakNight ? [peakNight] : nights;
  }
  if (event.kind === 'lunar')
    return [regional(places.map((place) => SkyEvents.lunarWindow(event, Ephemeris.create(place))))];
  if (event.kind === 'solar') {
    return [regional(places.map((place) => {
      const sky = Ephemeris.create(place);
      const { peak } = SkyEvents.local(event, place, sky, at - 24 * NightTime.H);
      if (!peak || sky.position('Sun', peak.start).alt <= 0 || sky.position('Sun', peak.end).alt <= 0)
        throw Error('Review eclipse near the horizon: ' + place.title);
      return peak;
    }))];
  }
  throw Error('No reviewed observing rule for ' + event.id);
}

module.exports = { windowsFor };
if (require.main === module) {
  const { events } = require('../events/catalog.json');
  const ids = process.argv.slice(2);
  if (!ids.length) throw Error('Use node tools/event-windows.cjs CATALOG_ID [...]');
  const proposals = ids.map((catalogId) => {
    const event = events.find((e) => e.id === catalogId);
    if (!event || event.unverified || event.archived || event.withdrawn) throw Error('Check ' + catalogId);
    return { catalogId, windows: windowsFor(event) };
  });
  console.log(JSON.stringify(proposals, null, 2));
}
