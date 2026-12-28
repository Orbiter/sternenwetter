// Device-local observer settings. Manual values belong to the exact place,
// never to the closest forecast station or an entire grid cell.
globalThis.SiteProfile = (() => {
  const key = (p) => p.lat.toFixed(6) + ',' + p.lon.toFixed(6);
  function saved() {
    const list = Places.read('profiles', []);
    return Array.isArray(list) ? list.filter((x) => Places.valid(x?.place)) : [];
  }
  const settings = (place) => saved().find((item) => key(item.place) === key(place))?.prefs;
  const names = ['Sehr dunkel', 'Dunkel', 'Aufgehellt', 'Stark aufgehellt'];
  const band = (m) => (!Number.isFinite(m) ? null : m >= 21.69 ? 0 : m >= 20.49 ? 1 : m >= 18.94 ? 2 : 3);
  const manualBand = (b) => (b <= 3 ? 0 : b === 4 ? 1 : b <= 6 ? 2 : 3);
  function validSector(r) {
    return (
      r &&
      [r.from, r.to, r.alt].every(Number.isFinite) &&
      r.from >= 0 &&
      r.from < 360 &&
      r.to >= 0 &&
      r.to <= 360 &&
      r.from !== r.to &&
      r.alt >= 0 &&
      r.alt <= 90
    );
  }
  function clean(raw) {
    return {
      bortle: Number.isInteger(raw?.bortle) && raw.bortle >= 1 && raw.bortle <= 9 ? raw.bortle : null,
      eye: Number.isFinite(raw?.eye) && raw.eye >= 0 && raw.eye <= 500 ? raw.eye : 1.7,
      sectors: Array.isArray(raw?.sectors)
        ? raw.sectors
            .filter(validSector)
            .map(({ from, to, alt, measured }) => ({ from, to, alt, measured: !!measured }))
            .slice(0, 64)
        : [],
    };
  }
  // Reuse a computed skyline across targets and edits. When a layer set
  // is released its derived profiles can be garbage collected with it.
  const terrain = new WeakMap();
  function profileAt(place, tiles, eye) {
    if (!terrain.has(tiles)) terrain.set(tiles, new Map());
    const profiles = terrain.get(tiles),
      id = key(place) + '/' + eye;
    if (!profiles.has(id)) {
      profiles.set(id, SiteTiles.horizon(place, tiles.height, eye));
      if (profiles.size > 20) profiles.delete(profiles.keys().next().value);
    }
    return profiles.get(id);
  }
  function create(place, settings, tiles) {
    const prefs = clean(settings);
    const sky = tiles?.sky(place),
      ground = tiles?.height(place),
      group = prefs.bortle ? manualBand(prefs.bortle) : band(sky);
    let variable = false,
      uncertain = false;
    if (Number.isFinite(sky) && !prefs.bortle) {
      for (let x = -1; x <= 1; x++)
        for (let y = -1; y <= 1; y++) {
          const adjacent = band(tiles.sky({ lat: place.lat + y / 120, lon: place.lon + x / 120 }));
          if (adjacent == null) continue;
          if (adjacent !== group) variable = true;
          if (Math.floor(adjacent / 2) !== Math.floor(group / 2)) uncertain = true;
        }
    }
    const profile = tiles && profileAt(place, tiles, prefs.eye);
    const site = {
      place,
      ground,
      sky,
      prefs,
      group,
      variable,
      uncertain,
      profile,
      hasHorizon: !!(profile?.some(Number.isFinite) || prefs.sectors.length),
    };
    if (site.hasHorizon) {
      // Solid angle of the unobstructed cap per direction. A roof entered
      // as a lower bound cannot establish the fraction for a whole sky.
      let area = 0;
      for (let az = 0; az < 360; az++) {
        const limit = edge(site, az);
        if (!limit?.known) return site;
        area += 1 - Math.sin((limit.angle * Math.PI) / 180);
      }
      site.open = area / 360;
    }
    return site;
  }
  function edge(site, az) {
    if (!site?.hasHorizon || !Number.isFinite(az)) return null;
    const a = ((az % 360) + 360) % 360,
      idx = Math.round(a) % 360;
    let base = site.profile?.[idx],
      added = -1,
      measured = false;
    for (const r of site.prefs.sectors) {
      if (r.from < r.to ? a >= r.from && a <= r.to : a >= r.from || a <= r.to) {
        if (r.measured) {
          base = r.alt;
          measured = true;
        } else added = Math.max(added, r.alt);
      }
    }
    const known = Number.isFinite(base);
    if (!known && added < 0) return null;
    const model = known && !measured && base > added;
    const edge = { angle: Math.max(known ? base : 0, added), known, model };
    if (model) {
      const neighbors = [site.profile[(idx + 359) % 360], site.profile[(idx + 1) % 360]];
      edge.error = neighbors.every(Number.isFinite)
        ? Math.max(1, ...neighbors.map((v) => Math.abs(base - v)))
        : Infinity;
    }
    return edge;
  }
  return { create, key, saved, settings, clean, validSector, names, band, edge };
})();
