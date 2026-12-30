// A catalog time identifies the occasion. The best local minute can change with the forecast.
globalThis.EventLinks = (() => {
  const minute = 60000;
  const objectKinds = ['fullmoon', 'opposition', 'brilliance', 'elongation'];
  const topics = {
    star: 'star', pair: 'pair,opposition,elongation,brilliance', trio: 'trio',
    opposition: 'pair,opposition,elongation,brilliance', elongation: 'pair,opposition,elongation,brilliance',
    brilliance: 'pair,opposition,elongation,brilliance', fullmoon: 'fullmoon',
    meteor: 'meteor,trail', trail: 'trail', mutual: 'mutual', solar: 'solar', lunar: 'lunar',
    minor: 'minor', comet: 'comet', asteroid: 'asteroid', transit: 'transit', starlink: 'starlink',
    raumfahrt: 'space', iss: 'iss', satellit: 'satellite', zug: 'starlink',
  };
  function classify(r) {
    if (!r.e) return 'raumfahrt';
    const { e } = r;
    if (EventRuntime.publication(e)) return 'document';
    if (e.kind === 'iss' || (e.kind === 'satellite' && e.norad === '25544')) return 'iss';
    if (e.kind === 'satellite') return 'satellit';
    if (e.kind === 'starlink' && r.phase) return 'zug';
    if (objectKinds.includes(e.kind) && German.name[e.target]) return 'object';
    return 'calendar';
  }
  // Online observation IDs can contain an entire third-party URL. Share only the listed name and date.
  const programId = (item) => item.id.startsWith('virtual-') ? 'virtual-' + item.name
    : item.id.startsWith('everyday-') ? 'everyday-' + item.name : item.id;
  const stamp = (at) => new Date(Math.round(at / minute) * minute).toISOString()
    .slice(0, 16).replace(/[-:]/g, '') + 'Z';

  function build(r, base, options = {}) {
    const type = classify(r), e = r.e;
    if (type === 'document') return new URL(EventRuntime.publication(e).path, base);
    const file = type === 'object' ? 'objekte/' + German.slug(e.target) + '.html'
      : type === 'iss' ? 'objekte/iss.html' : 'index.html';
    const url = new URL(file, base);
    if (['iss', 'satellit', 'zug'].includes(type)) {
      const { station, filters, free, reserve, weather } = options;
      const params = new URLSearchParams({ v: 1 });
      if (station.geo) url.search = new URLSearchParams(Places.placeParams(station));
      else params.set('ort', Places.id(station));
      if (type === 'iss') {
        const mid = SatellitePasses.issMiddle(e, station, r.originalAt);
        if (mid == null) return null;
        params.set('bogen', stamp(mid));
      } else {
        params.set('id', type === 'satellit' ? e.norad : e.id);
        params.set('zeit', r.originalAt);
      }
      if (filters) {
        if (ObservationFilters.hasTime(filters)) params.set('uhr', filters.time.join('-'));
        if (filters.alt.join() !== '0,90') params.set('hoehe', filters.alt.join('-'));
        if (filters.directions.length) params.set('az', [...filters.directions].sort().join(','));
      }
      if (free) params.set('sicht', 'frei');
      if (reserve != null && reserve !== 2) params.set('abstand', reserve);
      if (weather) params.set('wetter', weather);
      url.hash = type + '?' + params;
    } else {
      url.search = new URLSearchParams({
        typ: e?.kind ?? 'raumfahrt', eintrag: e ? e.id : programId(r), zeit: e ? Date.parse(e.at) : r.at,
      });
      url.hash = 'eventResults';
    }
    return url;
  }

  const invalid = { invalid: true };
  // Calendar navigation is independent of sharing. Accept only the topics linked
  // from the site and never turn a malformed month into a search across years.
  function calendarFilters(params, years) {
    const single = (key) => params.getAll(key).length === 1 ? params.get(key) : '';
    const year = single('jahr'), month = single('monat'), topic = single('kategorie');
    const period = /^\d{4}$/.test(year) && years.has(+year) && /^(?:0?[1-9]|1[0-2])$/.test(month);
    return {
      year: period ? year : '',
      month: period ? String(+month) : '',
      category: ['mutual', 'lunar', 'solar', 'meteor'].includes(topic) ? topics[topic] : '',
    };
  }
  const time = (s) => /^\d{12,13}$/.test(s) && +s < Date.UTC(2150, 0) ? +s : NaN;
  // The app supplies the document marker. URL-only callers can recognize both public paths.
  function read(url, issPage = /\/objekte\/iss(?:\.html)?$/.test(url.pathname)) {
    const fragment = /^#(iss|satellit|zug)\?(.*)$/.exec(url.hash);
    const p = fragment ? new URLSearchParams(fragment[2]) : url.searchParams;
    if (!fragment && !p.has('eintrag')) return null;
    const type = fragment ? fragment[1] : p.get('typ');
    if (!Object.hasOwn(topics, type) || new Set(p.keys()).size !== p.size) return invalid;
    const category = topics[type];
    const id = p.get(fragment ? 'id' : 'eintrag');
    if (type !== 'iss' && (!id || id.length > 512 || /[\u0000-\u001f]/.test(id))) return invalid;
    let at = time(p.get('zeit'));
    if (!fragment) {
      if (!Number.isFinite(at) || ['iss', 'satellit', 'zug'].includes(type)) return invalid;
      return { type, category, at, id };
    }
    const ort = p.get('ort') ?? Places.coordinates(url.searchParams)?.id;
    const fields = ['v','ort','uhr','hoehe','az','sicht','abstand','wetter',
      ...(type === 'iss' ? ['bogen'] : ['id','zeit'])];
    if (p.get('v') !== '1' || !/^[a-z0-9_.,()-]{1,90}$/.test(ort || '') ||
        [...p.keys()].some((k) => !fields.includes(k))) return invalid;
    if (type === 'iss') {
      const parts = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)Z$/.exec(p.get('bogen'));
      if (!parts || !issPage) return invalid;
      at = Date.UTC(+parts[1], parts[2] - 1, +parts[3], +parts[4], +parts[5]);
      if (stamp(at) !== parts[0]) return invalid;
    } else if (type === 'satellit' && (!/^[1-9]\d{0,8}$/.test(id) || id === '25544')) return invalid;
    if (!Number.isFinite(time(String(at)))) return invalid;
    const filters = ObservationFilters.defaults();
    for (const [field, key, max, step] of [['uhr', 'time', 1440, 15], ['hoehe', 'alt', 90, 1]]) {
      if (!p.has(field)) continue;
      if (!/^\d{1,4}-\d{1,4}$/.test(p.get(field))) return invalid;
      const [a, b] = p.get(field).split('-').map(Number);
      if (a >= b || b > max || a % step || b % step) return invalid;
      filters[key] = [a, b];
    }
    if (p.has('az')) {
      if (!/^[0-7](,[0-7]){0,6}$/.test(p.get('az'))) return invalid;
      filters.directions = p.get('az').split(',').map(Number);
      if (new Set(filters.directions).size !== filters.directions.length) return invalid;
    }
    const weather = p.get('wetter');
    if (![null,'clear','any','gaps'].includes(weather) || ![null,'frei'].includes(p.get('sicht')) ||
        ![null,'0','2','5','10'].includes(p.get('abstand'))) return invalid;
    return { type, category, at, id, ort, filters, free: p.has('sicht'), weather,
      reserve: Number(p.get('abstand') ?? 2) };
  }

  function match(link, rows) {
    const hits = rows.filter((r) => {
      if (link.type === 'raumfahrt') return programId(r) === link.id &&
        (!/^(virtual|everyday)-/.test(link.id) || link.at === r.at);
      if (link.type === 'zug') return r.e.id === link.id && r.e.kind === 'starlink' && r.phase &&
        r.phase.start <= link.at + 3 * minute && r.phase.end >= link.at - 3 * minute;
      return r.e.id === link.id && r.e.kind === link.type;
    });
    // A scheduled Starlink launch can subsequently have multiple visible trains.
    return hits.length === 1 && !(link.type === 'starlink' && hits[0].phase) ? hits : [];
  }
  return { classify, build, read, match, calendarFilters };
})();
