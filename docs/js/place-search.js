// Laufwetter serves GeoNames suggestions in buckets keyed by three letters.
// Only those letters leave the browser. The rest of the query filters the response.
globalThis.PlaceSearch = (() => {
  const cache = new Map();
  const normalize = (s) => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
  const spellings = (text) => {
    const key = normalize(text);
    return [...new Set([key, key.replace(/([aou])e/g, '$1')])].filter(Boolean);
  };
  // The API has no place ID. The slug and the API's public, rounded position
  // distinguish homonyms. A URL may only select a verified result.
  const isId = (id) => /^geo-[a-z]{3,60}-\d{4}-\d{3,4}$/.test(id);
  function parse(row) {
    if (!Array.isArray(row)) return;
    const [name, lat, lon, pop, label = ''] = row;
    if (typeof name !== 'string' || name.length > 150 || typeof label !== 'string' ||
        label.length > 250 || !Number.isFinite(pop) || pop < 0 ||
        !Places.valid({ lat, lon }) || lat < 45 || lat > 56 || lon < 5 || lon > 18) return;
    const title = name === 'Munich' ? 'München' : name === 'Nuremberg' ? 'Nürnberg' : name;
    const slug = normalize(title).slice(0, 60);
    if (slug.length < 3) return;
    const id = `geo-${slug}-${Math.round(lat * 100)}-${Math.round(lon * 100)}`;
    return { id, title, lat, lon, label, pop, geo: true, elevation: 0, timezone: 'Europe/Berlin' };
  }
  async function fetchBucket(prefix) {
    const url = 'https://laufwetter.de/js/autocomplete/' + prefix + '.json';
    const r = await fetch(url, {
      credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(6000),
    });
    if (r.status === 404) return [];
    if (!r.ok) throw Error('Location search unavailable');
    const rows = await r.json();
    if (!Array.isArray(rows)) throw Error('Invalid location search');
    return rows.map(parse).filter(Boolean);
  }
  function bucket(prefix) {
    if (!/^[a-z]{3}$/.test(prefix)) return Promise.resolve([]);
    if (!cache.has(prefix)) {
      if (cache.size >= 24) cache.delete(cache.keys().next().value);
      const request = fetchBucket(prefix);
      cache.set(prefix, request);
      request.catch(() => {
        if (cache.get(prefix) === request) cache.delete(prefix);
      });
    }
    return cache.get(prefix);
  }
  function matches(p, keys) {
    if (!keys.length) return true;
    const terms = [p.title];
    if (p.title === 'München') terms.push('Munich');
    if (p.title === 'Nürnberg') terms.push('Nuremberg');
    if (Sternenparks.badge(p)) {
      const text = normalize(p.title + ' ' + Sternenparks.searchText(p));
      if (keys.some((key) => text.includes(key))) return true;
    }
    return terms.some((name) => keys.some((key) => normalize(name).startsWith(key)));
  }
  function unique(list) {
    return [...new Map(list.map((p) => [Places.id(p), p])).values()];
  }
  async function search(text) {
    const keys = spellings(text).filter((key) => key.length >= 3);
    const prefixes = new Set(keys.map((key) => key.slice(0, 3)));
    const responses = await Promise.allSettled([...prefixes].map(bucket));
    if (responses.length && responses.every((r) => r.status === 'rejected')) throw responses[0].reason;
    const list = unique(responses.flatMap((r) => r.value || [])).filter((p) => matches(p, keys));
    const exact = (p) => Number(keys.includes(normalize(p.title)));
    return list.sort((a, b) => exact(b) - exact(a) || b.pop - a.pop || a.title.localeCompare(b.title, 'de'));
  }
  // Persist only explicitly selected public locations and favourites. Never
  // store search buckets or turn a GPS fix into a shareable location.
  function saved() {
    const rows = Places.read('selectedPlaces', []);
    return Array.isArray(rows) ? rows.map(parse).filter(Boolean) : [];
  }
  // The same nine city guides as the footer, in publication order.
  const guides = () => ['hamburg', 'berlin', 'muenchen', 'koeln', 'frankfurt_am_main',
    'dresden', 'stuttgart', 'wien', 'zuerich'].map(known).filter(Boolean);
  function shortcuts() {
    const fav = Places.read('favorites', []);
    return unique([...guides(), ...fav.map(known).filter((p) => p && !p.park)]);
  }
  function remember(place) {
    const keep = new Set([Places.read('city', ''), ...Places.read('favorites', [])]);
    const list = unique([...saved(), ...(place?.geo ? [place] : [])]);
    Places.save('selectedPlaces', list.filter((p) => keep.has(p.id))
      .map((p) => [p.title, p.lat, p.lon, p.pop, p.label]));
  }
  function known(id) {
    return isId(id) ? saved().find((p) => p.id === id) : Sternenparks.resolve(id);
  }
  async function resolve(id) {
    const p = known(id);
    if (p || !isId(id)) return p;
    return (await bucket(id.slice(4, 7))).find((entry) => entry.id === id);
  }
  function local(text, favorites, onlyParks) {
    const keys = spellings(text);
    if (text.trim() && !keys.length) return [];
    const fav = favorites.map(known).filter((p) => p && (!keys.length || p.geo || p.park));
    const defaults = !keys.length && !onlyParks ? guides().filter((g) =>
      !fav.some((p) => p.title === g.title && Places.distance(p, g) < 10)) : [];
    return unique([...fav, ...defaults, ...Sternenparks.all()]).filter((p) =>
      (!onlyParks || Sternenparks.badge(p)) && matches(p, keys));
  }
  // Closing a picker or editing the query cancels delayed selections,
  // even when a shared bucket request completes afterwards.
  function bind(input, render, controls = () => ({})) {
    let timer, revision = 0, rows = [], pending = false, enter = false, active = -1;
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    const container = document.getElementById(input.getAttribute('aria-controls'));
    function show(list, message, loading = false) {
      rows = list;
      active = -1;
      pending = loading;
      input.removeAttribute('aria-activedescendant');
      render(list, message);
      container.scrollTop = 0;
      if (enter && !pending) container.querySelector('[data-place]')?.click();
    }
    function update() {
      clearTimeout(timer);
      const token = ++revision;
      const text = input.value.trim();
      const { favorites = [], onlyParks = false } = controls();
      const suggestions = local(text, favorites, onlyParks);
      enter = false;
      if (onlyParks || normalize(text).length < 3) {
        show(suggestions, onlyParks ? '' : 'Ortssuche ab drei Buchstaben.');
        return;
      }
      const current = () => token === revision && input.isConnected &&
        !input.closest('dialog:not([open]), details.morePlaces:not([open])');
      show(suggestions, 'Orte werden gesucht …', true);
      timer = setTimeout(async () => {
        if (!current()) return;
        let hits;
        try {
          hits = await search(text);
        } catch {
          if (current()) show(suggestions, 'Ortssuche bei Laufwetter nicht erreichbar.');
          return;
        }
        if (!current()) return;
        const keys = spellings(text);
        const exact = hits.filter((p) => keys.includes(normalize(p.title)));
        const list = unique([...exact, ...suggestions, ...hits.slice(0, 10)]);
        show(list, hits.length > Math.max(10, exact.length) ? 'Weitere Treffer durch genauere Eingabe.' : '');
      }, 180);
    }
    input.addEventListener('input', update, options);
    input.addEventListener('keydown', (event) => {
      if (event.isComposing) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        if (pending && active < 0) enter = true;
        else container.querySelectorAll('[data-place]')[Math.max(0, active)]?.click();
      }
      if (!rows.length || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      const buttons = container.querySelectorAll('[data-place]');
      buttons[active]?.classList.remove('currentPlace');
      const step = event.key === 'ArrowDown' ? 1 : -1;
      active = active < 0 ? (step > 0 ? 0 : rows.length - 1) : (active + step + rows.length) % rows.length;
      const button = buttons[active];
      button.classList.add('currentPlace');
      button.id = input.id + '-option-' + active;
      input.setAttribute('aria-activedescendant', button.id);
      button.scrollIntoView({ block: 'nearest' });
    }, options);
    update();
    function dispose() {
      revision++;
      clearTimeout(timer);
      listeners.abort();
      input.removeAttribute('aria-activedescendant');
    }
    return { input, update, dispose, find: (id) => rows.find((p) => Places.id(p) === id) };
  }
  return { normalize, parse, isId, known, resolve, search, local, bind, remember, shortcuts, guides };
})();
