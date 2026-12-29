globalThis.Places = (() => {
  const id = (place) => place.id || place.url.slice(0, -5).toLowerCase();
  // A published park has its own identity. Private points share only the weather station.
  const publicPlace = ({ place, station, manual }) => !manual && place.park ? place : station;
  const valid = (p) =>
    !!p &&
    Number.isFinite(p.lat) &&
    Math.abs(p.lat) <= 90 &&
    Number.isFinite(p.lon) &&
    Math.abs(p.lon) <= 180;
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
  return { id, publicPlace, valid, distance, nearest, merge, read, save };
})();
