globalThis.Places = (() => {
  const id = (place) => place.id || place.url.slice(0, -5).toLowerCase();
  // Only private coordinates are replaced by a public station in a link.
  const publicPlace = ({ place, station, manual }) => !manual && (place.park || place.geo) ? place : station;
  const valid = (p) =>
    !!p &&
    Number.isFinite(p.lat) &&
    Math.abs(p.lat) <= 90 &&
    Number.isFinite(p.lon) &&
    Math.abs(p.lon) <= 180;
  // Public search results use the same coordinates as Laufwetter. The
  // optional display name never selects a station or changes the position.
  const geoId = (lat, lon) => 'geo-' + lat + ',' + lon;
  function anchor(hash) {
    if (!hash) return '';
    return /^#(iss|satellit|zug)\?/.test(hash) || globalThis.document?.getElementById(hash.slice(1))
      ? hash : '';
  }
  function coordinates(params, hash = '') {
    const number = (key) => {
      const values = params.getAll(key);
      return values.length === 1 && /^-?\d{1,3}(?:\.\d{1,6})?$/.test(values[0]) ? Number(values[0]) : NaN;
    };
    const lat = number('lat'), lon = number('lon');
    if (!valid({ lat, lon })) return null;
    let name = params.get('name') || '';
    if (!name && hash && !anchor(hash)) {
      try {
        name = decodeURIComponent(hash.slice(1).replace(/_/g, ' '));
      } catch {
        // A broken label must not invalidate a valid coordinate pair.
      }
    }
    name = name.trim();
    if (name.length > 150 || /[<>\u0000-\u001f\u007f]/.test(name)) name = '';
    const degrees = (value) => Math.abs(value).toLocaleString('de-DE', { maximumFractionDigits: 6 }) + '°';
    const title = name || `${degrees(lat)} ${lat < 0 ? 'S' : 'N'} · ${degrees(lon)} ${lon < 0 ? 'W' : 'O'}`;
    const point = { id: geoId(lat, lon), lat, lon, title, geo: true, unnamed: !name, elevation: 0, timezone: 'UTC' };
    if (globalThis.Catalog?.length) {
      const station = nearest(point, Catalog);
      if (distance(point, station) <= (globalThis.Laufwetter?.config.radiusKm ?? 50)) point.timezone = station.timezone;
    }
    return point;
  }
  // When the fragment already navigates to a section or a pass, keep it
  // intact and carry the optional label alongside the coordinates.
  function placeParams(place, includeName = true) {
    if (!place.geo) return { ort: id(place) };
    const params = { lat: place.lat, lon: place.lon };
    if (includeName && !place.unnamed) params.name = place.title;
    return params;
  }
  function writePlace(params, place, section = '') {
    for (const key of ['ort', 'lat', 'lon', 'name']) params.delete(key);
    for (const [key, value] of Object.entries(placeParams(place, !!section))) params.set(key, value);
    if (section || !place.geo || place.unnamed) return section;
    return '#' + encodeURIComponent(place.title.replace(/\s+/g, '_'));
  }
  function distance(a, b) {
    const r = Math.PI / 180;
    return (
      12742 *
      Math.asin(
        Math.min(
          1,
          Math.sqrt(
            Math.sin(((a.lat - b.lat) * r) / 2) ** 2 +
              Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((a.lon - b.lon) * r) / 2) ** 2,
          ),
        ),
      )
    );
  }
  const nearest = (p, list) => list.reduce((best, e) => (distance(e, p) < distance(best, p) ? e : best));
  function merge(index) {
    return index.map((e) => ({
      timezone: 'Europe/Berlin',
      elevation: 0,
      ...Catalog.find((c) => c.url === e.url),
      ...e,
    }));
  }
  function read(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem('stern.' + key)) ?? fallback;
    } catch {
      return fallback;
    }
  }
  function save(key, value) {
    try {
      localStorage.setItem('stern.' + key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }
  return { id, publicPlace, valid, geoId, anchor, coordinates, placeParams, writePlace, distance, nearest, merge, read, save };
})();
