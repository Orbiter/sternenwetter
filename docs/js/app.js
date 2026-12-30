(() => {
  const T = NightTime,
    W = Laufwetter,
    P = Places,
    V = German,
    H = T.H;
  const $ = (id) => document.getElementById(id);
  const { root, place, body } = document.body.dataset;
  const query = new URLSearchParams(location.search);
  const targets = ['Stars', ...Ephemeris.bodies];
  const issPage = document.body.dataset.calendar === 'iss';
  const sharedEvent = EventLinks.read(new URL(location.href), issPage);
  const point = P.coordinates(query, location.hash);
  const wanted = sharedEvent?.ort || point?.id || query.get('ort') || place || P.read('city', 'hamburg');
  // Keep the published guide when the result is that city. Its public
  // location key still travels with the link, since its centre can differ.
  function guideId(p) {
    if (!p.geo) return P.id(p);
    const city = PlaceSearch.guides().find((c) => c.title === p.title && P.distance(c, p) < 10);
    return city ? P.id(city) : p.id;
  }
  function placePath(id, params, hash, selected = PlaceSearch.known(id)) {
    const file = root + 'orte/' + (selected ? guideId(selected) : id) + '.html';
    const published = [...document.querySelectorAll('footer a')].some((a) => a.getAttribute('href') === file);
    hash = P.writePlace(params, selected || { id }, hash);
    if (published && !selected?.geo) params.delete('ort');
    return (published ? file : root + 'index.html') + (params.size ? '?' + params : '') + hash;
  }
  if (place && wanted !== place && !PlaceSearch.isId(wanted)) {
    location.replace(placePath(wanted, query, location.hash));
    return;
  }
  const requested = query.get('ziel') || (issPage ? 'iss' : body);
  const m = {
    root,
    targets,
    list: Catalog,
    objectPage: !place && body ? targets.find((b) => V.slug(b) === body) : null,
    issPage,
    sharedEvent,
    body: requested === 'iss' ? 'ISS' : targets.find((b) => V.slug(b) === requested) || 'Jupiter',
    onISS,
    fav: PlaceSearch.favorites(),
    page: 0,
    night: 0,
  };

  window.addEventListener('hashchange', () => {
    // Opening a second pass in the same tab can be a fragment-only navigation.
    if (/^#(iss|satellit|zug)\?/.test(location.hash)) return location.reload();
    if (!m.place?.geo) return;
    const url = new URL(location.href);
    const linked = P.coordinates(url.searchParams, url.hash);
    if (linked?.id !== m.place.id) return;
    // Two links for the same coordinates may differ only by their label.
    if (!P.anchor(url.hash)) {
      if (linked.title !== m.place.title) location.reload();
      return;
    }
    // Following an in-page link replaces #Oberursel with e.g. #nights.
    if (location.protocol !== 'file:' && !m.place.unnamed && !url.searchParams.has('name')) {
      url.searchParams.set('name', m.place.title);
      history.replaceState(null, '', url.href);
    }
  });

  let controller,
    revision = 0,
    automatic = true,
    // The ISS link identifies an orbit. Its midpoint can be in a different
    // hour from the visible part, which is selected once the pass resolves.
    requestedTime = sharedEvent
      ? sharedEvent.type === 'iss' ? 0 : Math.floor(sharedEvent.at / H) * H
      : Number(query.get('zeit')),
    initial = true;
  const lookup = (t, b = m.body) => {
    const sky = m.e.sample(b === 'ISS' ? 'Stars' : b, t + H / 2);
    const weather = m.status === 'fresh' ? W.slot(m.forecast, t) : {};
    if (b === 'ISS') return { t, ...sky, ...weather };
    const rating = Ranking.evaluate(b, sky, weather, m.status);
    if (rating.g != null && Observation.check({ target: b }, sky, m.site, m.reserve).status === 'hidden')
      return { t, ...sky, ...weather, reason: 'obstacle' };
    return { t, ...sky, ...weather, ...rating };
  };
  function plan(n, b = m.body) {
    const slots = n.hours.map((t) => lookup(t, b));
    if (b === 'ISS') return ISS.night(slots, m.iss?.rows || []);
    const choice = Ranking.choose(slots, m.now);
    const { start: startTime, end: endTime, ...rest } = choice;
    return { slots, startTime, endTime, ...rest };
  }
  function update() {
    m.now = Date.now();
    if (m.archive && !W.fresh(m.archive, m.now)) m.archive = null;
    const f = m.forecast;
    m.distance = f?.sources?.[0].distance ?? P.distance(m.place, f || m.station);
    m.status =
      m.distance > W.config.radiusKm ? (m.load === 'loading' ? 'loading' : 'far')
        : f ? (W.fresh(f, m.now) ? 'fresh' : 'stale') : m.load;
    ObservationMap.sync();
    planNights();
    EventCalendar.update(m);
    AstroPanel.sync();
  }
  function planNights() {
    const prev = T.noon(m.now, m.zone, -1),
      today = T.noon(m.now, m.zone);
    const nextFull = Math.ceil(m.now / H) * H;
    // Near dawn the old night can be dark now but have no complete dark hour left.
    const passes = m.body === 'ISS' ? m.iss?.rows : null;
    const dawnPass = passes?.some((r) => r.peak.start < today);
    const darkHour = nextFull < today && m.e.position('Sun', nextFull + H / 2).geometric <= -6;
    const first = dawnPass || darkHour ? prev : today;
    if (initial && !requested) {
      // Prefer a bright planet, then the Moon or a general dark-sky hour.
      const tonight = T.night(first, m.zone);
      m.body =
        ['Jupiter', 'Venus', 'Saturn', 'Mars', 'Moon', 'Stars', 'Mercury'].find(
          (b) => plan(tonight, b).geometry,
        ) || 'Stars';
    }
    const old = m.nights?.[m.night]?.start;
    const shared =
      initial && requestedTime >= first && requestedTime < first + 12 * 24 * H ? requestedTime : 0;
    const last = Math.max(
      T.noon(first, m.zone, 6),
      ...(passes || []).map((r) => r.peak.end),
      shared,
      automatic ? 0 : m.t || 0,
      m.status === 'fresh' ? m.forecast.end - 1 : 0,
    );
    m.nights = [];
    for (let start = first; start <= last && m.nights.length < 14; start = T.noon(start, m.zone, 1)) {
      const n = T.night(start, m.zone);
      m.nights.push({ ...n, ...plan(n) });
    }
    m.night = Math.max(
      0,
      m.nights.findIndex((n) => n.start === old),
    );
    if (automatic && passes?.length)
      m.night = Math.max(0, m.nights.findIndex((n) => n.firstPass));
    // A station change can move a pinned hour to a different local night.
    const pinned = initial ? requestedTime : !old && !automatic ? m.t : null;
    if (pinned) {
      const i = m.nights.findIndex((n) => n.hours.includes(pinned));
      if (i >= 0) {
        m.night = i;
        m.t = pinned;
        automatic = false;
      }
    }
    initial = false;
    select(m.night, automatic ? null : m.t);
  }
  function select(index, t) {
    m.night = index;
    m.page = Math.floor(index / 7);
    const n = (m.n = m.nights[index]);
    let suggested = n.firstPass || n.peak || n.geometry || n.example;
    if (m.objectPage === 'Jupiter' && m.body === m.objectPage) {
      // Only Jupiter asks about this evening. Other pages can recommend
      // the morning just as readily, especially for Mercury and Venus.
      m.evening = Ranking.choose(n.slots.filter((s) => T.parts(s.t, m.zone).h >= 12), m.now);
      suggested = m.evening.peak || n.peak || m.evening.geometry || n.geometry || m.evening.example || n.example;
    }
    m.t = n.hours.includes(t) ? t : (suggested?.t ?? n.hours.find((h) => h >= m.now) ?? n.hours.at(-1));
    m.plans = Object.fromEntries(m.targets.map((b) => [b, b === m.body ? n : plan(n, b)]));
    m.alternative =
      m.nights.slice(index + 1).find((n) => n.peak) ||
      (!n.geometry ? m.nights.slice(index + 1).find((n) => n.geometry) : null);
    m.other =
      m.targets.find((b) => b !== m.body && m.plans[b].peak) ||
      (!n.geometry && m.targets.find((b) => b !== m.body && m.plans[b].geometry));
    m.tracks = [...new Set(['Moon', m.body])]
      .filter((b) => b !== 'Stars' && b !== 'ISS')
      .map((b) => ({
        color: b === 'Moon' ? '#dce5ff99' : '#ffd084',
        path: Array.from({ length: n.hours.length * 2 + 1 }, (_, i) =>
          m.e.position(b, n.start + (i * H) / 2),
        ),
      }));
    const restoreFocus = $('strip').contains(document.activeElement);
    V.overview(m);
    sync(true);
    if (restoreFocus) $('strip').querySelector('[aria-current]')?.focus({ preventScroll: true });
  }
  function sync(scroll) {
    m.slot = m.n.slots.find((s) => s.t === m.t);
    m.mid = m.slot.pass?.peak.at ?? m.t + H / 2;
    ObservationMap.follow();
    V.hour(m, scroll);
    V.chart(m);
  }
  // The event calendar owns the orbit, shared link and visibility filters.
  // Receiving new data must not steal focus back after a switch to a planet.
  function onISS(state) {
    const entering = state && !m.iss;
    m.iss = state;
    if (entering && m.body !== 'ISS') setBody('ISS');
    if (m.body !== 'ISS') return;
    if (!state) setBody(m.beforeISS || m.objectPage || 'Jupiter');
    planNights();
  }
  function setBody(b) {
    if (b === 'ISS' && m.body !== 'ISS') m.beforeISS = m.body;
    if (b === 'ISS') m.iss ??= { rows: [] };
    if (!m.objectPage || b === 'ISS' || m.body === 'ISS') automatic = true;
    m.body = b;
  }
  function move(t) {
    const i = m.nights.findIndex((n) => n.hours.includes(t));
    if (i < 0) return;
    automatic = false;
    if (i !== m.night) select(i, t);
    else {
      m.t = t;
      sync(true);
    }
  }
  function choosePlace(id) {
    const selected = m.search?.find(id);
    if (!selected) return;
    const calendar = !$('eventLocation').hidden;
    const openGuide = !m.search.input.value.trim() &&
      (selected.park || PlaceSearch.guides().includes(selected) || (selected.geo && guideId(selected) !== id));
    close();
    if (!place && !openGuide) {
      setup(selected);
      if (location.protocol !== 'file:' && !m.sharedEvent?.ort) {
        const url = new URL(location.href);
        url.hash = P.writePlace(url.searchParams, selected, P.anchor(url.hash));
        history.replaceState(null, '', url.href);
      }
      return;
    }
    if (place === id && !m.manual && P.id(m.place) === id) return;
    P.save('city', id);
    PlaceSearch.remember(selected);
    const params = new URLSearchParams(location.search);
    params.set('ziel', V.slug(m.body));
    if (!params.has('eintrag')) {
      if (automatic) params.delete('zeit');
      else params.set('zeit', m.t);
    }
    // A satellite fragment belongs to its original station.
    const hash = m.sharedEvent?.ort || calendar ? '#special' : P.anchor(location.hash);
    location.assign(placePath(id, params, hash, selected));
  }
  function setup(p, manual, waitForPlace = false) {
    const station = Sternenparks.stationFor(p, m.list);
    m.station = station;
    $('importError').textContent = '';
    $('weatherImport').open = false;
    m.place = manual || p;
    m.zone = m.place.timezone;
    m.e = Ephemeris.create(m.place);
    if (m.iss || m.body === 'ISS') m.iss = { rows: [] };
    m.nights = null;
    m.night = 0;
    m.manual = !!manual;
    // A point adopted on the map can differ from the city or park in the document.
    if (place && !waitForPlace && (manual || guideId(p) !== place)) {
      document.title = document.querySelector('h1').textContent = 'Sternenwetter';
      $('guide').hidden = true;
      $('nightIntro')?.remove();
      $('nightLinks')?.remove();
    }
    if (!m.objectPage) automatic = true;
    m.forecast = !waitForPlace && P.distance(m.place, station) <= W.config.radiusKm ? W.cached(station) : null;
    m.weatherSource = 'cache';
    m.load = 'loading';
    if (!manual && !initial) {
      P.save('city', P.id(p));
      PlaceSearch.remember(p);
    }
    update();
    if (!waitForPlace) refresh();
  }
  function applyStation(f) {
    if (!f || m.place.park) return;
    // The local time of a private location follows its nearest forecast
    // point. Never replace the observing position or a user-supplied height.
    if (m.manual && !f.sources) return;
    const elevation = m.manual ? m.place.elevation : f.elevation;
    if (m.zone === f.timezone && m.place.elevation === elevation) return;
    m.place = { ...m.place, timezone: f.timezone, elevation };
    m.zone = f.timezone;
    m.e = Ephemeris.create(m.place);
  }
  async function refresh() {
    controller?.abort();
    const token = ++revision;
    controller = new AbortController();
    const current = controller;
    const timer = setTimeout(() => current.abort(), 12000);
    try {
      const response = await W.forecastFor(m.place, m.station, m.list, current.signal, m.archive);
      if (token !== revision) return;
      const local = W.fresh(response, Date.now()) || P.distance(m.place, m.station) > W.config.radiusKm
        ? null
        : await W.snapshot(m.station, root, current.signal);
      if (token !== revision) return;
      const f = W.newest(Date.now(), response, m.forecast, local) ?? response;
      m.forecast = f;
      if (f === response) m.weatherSource = m.archive && f?.source === 'points' ? 'import' : 'direct';
      else if (f === local) m.weatherSource = 'snapshot';
      m.load = 'loaded';
      applyStation(f);
    } catch (e) {
      if (token !== revision) return;
      clearTimeout(timer);
      const local = P.distance(m.place, m.station) <= W.config.radiusKm
        ? await W.snapshot(m.station, root, AbortSignal.timeout(6000)) : null;
      if (token !== revision) return;
      m.forecast = W.newest(Date.now(), m.forecast, local);
      if (local && m.forecast === local) m.weatherSource = 'snapshot';
      m.load = e instanceof SyntaxError || e.message === 'Invalid forecast data' ? 'invalid' : 'offline';
    } finally {
      clearTimeout(timer);
    }
    update();
  }
  async function loadPlace() {
    const token = revision;
    const p = await PlaceSearch.resolve(wanted).catch(() => null);
    if (token !== revision) return;
    initial = true;
    if (p) setup(p);
    else {
      const fallback = PlaceSearch.known(place || 'hamburg');
      setup(fallback);
      const notice = document.createElement('p');
      notice.setAttribute('role', 'status');
      notice.textContent = `Der verlinkte Ort ist nicht verfügbar. Angezeigt wird ${fallback.title}.`;
      $('location').closest('header').after(notice);
      $('location').addEventListener('click', () => notice.remove(), { once: true });
    }
  }
  function custom(lat, lon, height = 0) {
    const point = { lat, lon, elevation: height };
    if (!P.valid(point)) return;
    const station = P.nearest(point, m.list);
    const timezone = P.distance(station, point) > W.config.radiusKm ? 'UTC' : station.timezone;
    close();
    setup(station, { ...point, title: V.manual, timezone });
  }
  function close() {
    if ($('dialog').open) $('dialog').close();
    else if (!panel.hidden) {
      town.blur();
      V.closeLocation(m);
    }
    else if (!$('eventLocation').hidden) {
      V.closeLocation(m);
      $('changeEventTown').focus({ preventScroll: true });
    }
  }
  const town = $('town'), panel = $('townPanel');
  function sizeDropdown() {
    if (panel.hidden || !window.visualViewport) return;
    // On touch devices the on-screen keyboard can cover part of the layout viewport.
    const viewport = window.visualViewport;
    const space = viewport.height + viewport.offsetTop - panel.getBoundingClientRect().top;
    panel.style.setProperty('--available', Math.max(100, space - 10) + 'px');
    panel.classList.toggle('compact', space < 465);
  }
  function openDropdown() {
    if (!panel.hidden) return;
    V.location(m);
    sizeDropdown();
  }
  function dismissDropdown() {
    town.focus({ preventScroll: true });
    V.closeLocation(m);
    town.setSelectionRange(0, 0);
  }
  function outsideDropdown(event) {
    if (!panel.hidden && !$('location').contains(event.target)) V.closeLocation(m);
  }
  town.addEventListener('focus', openDropdown);
  town.addEventListener('click', openDropdown);
  town.addEventListener('beforeinput', openDropdown);
  // Escape returns focus to the field. Typing there starts a new search.
  town.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key.length === 1 || ['ArrowDown', 'ArrowUp', 'Backspace', 'Delete', 'Enter'].includes(event.key))
      openDropdown();
  }, true);
  document.addEventListener('pointerdown', outsideDropdown);
  document.addEventListener('focusin', outsideDropdown);
  window.visualViewport?.addEventListener('resize', sizeDropdown);
  function share() {
    if (m.slot.pass) return EventCalendar.shareRow(m.slot.pass.row);
    // Never expose a local filesystem path in a copied link.
    const base =
      location.protocol === 'file:' ? document.querySelector('link[rel=canonical]').href : location.href;
    const target = V.slug(m.body);
    // Keep a matching topic's preview. Build a fresh link so unrelated search
    // parameters and private map positions never follow the shared hour.
    const file = place && !m.manual && place === guideId(m.place) ? 'orte/' + place + '.html'
      : !place && body && body === target ? 'objekte/' + body + '.html' : 'index.html';
    const url = new URL(root + file, base);
    url.hash = P.writePlace(url.searchParams, P.publicPlace(m));
    url.searchParams.set('ziel', target);
    url.searchParams.set('zeit', m.t);
    V.share(url.href, m.manual ? m.station : null);
  }
  function calendar(reminderMinutes = 15) {
    if (m.body === 'ISS') {
      if (m.slot.pass) EventCalendar.exportRow(m.slot.pass.row);
      return;
    }
    const iso = (t) => new Date(t).toISOString().replace(/[-:]|\.000/g, '');
    const chosen = m.t === m.n.peak?.t;
    const start = chosen ? m.n.startTime : m.t;
    const end = chosen ? m.n.endTime : m.t + H;
    const title = V.event(m);
    const text = title
      .replace(/[\r\n]/g, ' ')
      .replace(/([,;\\])/g, '\\$1');
    const minutes = Number.isFinite(reminderMinutes) && reminderMinutes > 0 ? Math.round(reminderMinutes) : 0;
    const near = !m.manual || P.distance(m.place, m.station) <= W.config.radiusKm;
    const safePlace = !m.manual ? m.place.title : near ? m.station.title : V.manual;
    const safeTitle = V.event({ ...m, place: { ...m.place, title: safePlace } });
    const onDownload = () => {
      const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Sternenwetter//DE',
        'BEGIN:VEVENT',
        'UID:' + m.t + '-' + V.slug(m.body) + '-' + P.id(P.publicPlace(m)) + '@sternenwetter',
        'DTSTAMP:' + iso(Date.now()),
        'DTSTART:' + iso(start),
        'DTEND:' + iso(end),
        'SUMMARY:' + text,
        ...(minutes
          ? [
              'BEGIN:VALARM',
              'ACTION:DISPLAY',
              'TRIGGER:-PT' + minutes + 'M',
              'DESCRIPTION:Erinnerung: ' + text,
              'END:VALARM',
            ]
          : []),
        'END:VEVENT',
        'END:VCALENDAR',
        '',
      ];
      const enc = new TextEncoder();
      const folded = lines
        .map((line) => {
          let result = '',
            size = 0;
          for (const c of line) {
            const len = enc.encode(c).length;
            if (size + len > 75) {
              result += '\r\n ';
              size = 1;
            }
            result += c;
            size += len;
          }
          return result;
        })
        .join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([folded], { type: 'text/calendar;charset=utf-8' }));
      a.download = 'sternenwetter.ics';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    V.calendarDialog({
      heading: 'Im Kalender speichern',
      items: [
        {
          title: safeTitle,
          start,
          end,
          details: safeTitle,
          location: near ? safePlace : '',
        },
      ],
      zone: m.zone,
      onDownload,
    });
  }
  function expand() {
    const active = $('map').classList.toggle('expanded');
    $('expand').setAttribute('aria-pressed', active);
    document.body.classList.toggle('full', active);
    // On touch devices keep the CSS view across orientation changes.
    // Some mobile browsers leave native fullscreen when the viewport rotates.
    if (active && !matchMedia('(pointer: coarse)').matches)
      $('map')
        .requestFullscreen?.()
        .catch(() => {});
    else if (!active && document.fullscreenElement) document.exitFullscreen();
    requestAnimationFrame(() => V.chart(m));
  }
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && document.body.classList.contains('full')) expand();
  });
  document.addEventListener('click', (e) => {
    const el = e.target.closest('button,a');
    if (!el) return;
    const d = el.dataset;
    if (d.body) {
      const jump = el.closest('#cards');
      setBody(d.body);
      update();
      if (jump) $('targets').scrollIntoView({ block: 'start' });
    }
    if (d.time) {
      move(+d.time);
      close();
    }
    if (d.step) move(m.t + Number(d.step) * H);
    if (d.place) choosePlace(d.place);
    if (d.fav) {
      const selected = m.search.find(d.fav);
      m.fav = m.fav.includes(d.fav) ? m.fav.filter((x) => x !== d.fav) : [...m.fav, d.fav];
      P.save('favorites', m.fav);
      PlaceSearch.remember(selected);
      m.search.update();
    }
    if (d.anchor) {
      close();
      if (d.anchor === 'sources') $('sources').open = true;
      if (d.anchor === 'astroPanel') AstroPanel.open();
      else $(d.anchor).scrollIntoView();
    }
    switch (el.id) {
      case 'how':
        $('help').hidden = !$('help').hidden;
        el.setAttribute('aria-expanded', !$('help').hidden);
        break;
      case 'earlier':
      case 'later':
        automatic = true;
        select(el.id === 'later' ? 7 : 0);
        break;
      case 'changeEventTown':
        if ($('eventLocation').hidden) V.location(m, true);
        else close();
        break;
      case 'closeLocation':
        if (e.detail) close();
        else dismissDropdown();
        break;
      case 'onlyParks': {
        const next = el.getAttribute('aria-pressed') !== 'true';
        el.setAttribute('aria-pressed', String(next));
        m.search.update();
        break;
      }
      case 'geo': {
        const fail = () => V.geoError();
        if (!navigator.geolocation) {
          fail();
          break;
        }
        const token = revision;
        navigator.geolocation.getCurrentPosition(
          ({ coords }) => {
            if (
              token === revision &&
              $('geo') === el &&
              (panel.contains(el) || $('eventLocation').contains(el))
            )
              custom(coords.latitude, coords.longitude, coords.altitude ?? 0);
          },
          () => { if ($('geo') === el) fail(); },
          { timeout: 10000 },
        );
        break;
      }
      case 'menu':
        V.menu(m);
        break;
      case 'share':
        share();
        break;
      case 'close':
        close();
        break;
      case 'mapHelp':
        V.mapHelp(m);
        break;
      case 'expand':
        expand();
        break;
      case 'print':
        window.print();
        break;
      case 'calendar':
        calendar();
        break;
      case 'tableButton':
        V.table(m);
        break;
      case 'retry':
        m.archive = null;
        m.load = 'loading';
        update();
        refresh();
        break;
      case 'night': {
        const red = document.body.classList.toggle('red');
        $('night').setAttribute('aria-pressed', red);
        P.save('red', red);
        break;
      }
    }
  });
  $('weatherFile').addEventListener('change', async (ev) => {
    const files = [...ev.target.files],
      token = revision;
    if (!files.length) return;
    try {
      const points = files.length > 1 || files[0].name === 'points.bin';
      const data = points ? await W.importPoints(m.place, files) : JSON.parse(await files[0].text());
      if (token !== revision) return;
      const f = points ? data.forecast : W.importStation(m.station, data);
      controller?.abort();
      revision++;
      m.archive = points ? data.archive : null;
      m.forecast = f;
      applyStation(f);
      m.weatherSource = 'import';
      m.load = 'offline';
      $('importError').textContent = '';
      $('weatherImport').open = false;
      update();
    } catch {
      if (token === revision) V.importError();
    } finally {
      ev.target.value = '';
    }
  });
  document.addEventListener('submit', (e) => {
    e.preventDefault();
    if (e.target.id === 'coordinates') custom(+$('lat').value, +$('lon').value, +$('height').value);
  });
  document.addEventListener('input', (e) => {
    if (e.target.id === 'slider') move(m.n.hours[+e.target.value]);
    if (e.target.id === 'motion')
      P.save('still', document.body.classList.toggle('still', e.target.checked));
  });
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('#location')) {
      if (e.key === 'Escape' && !panel.hidden) {
        e.preventDefault();
        dismissDropdown();
      }
      return;
    }
    if (e.key === 'Escape' && e.target.closest('#eventLocation')) close();
    if ($('dialog').open || e.target.closest('#special, #obsPanel, input, textarea, select')) return;
    if (e.key === 'Escape' && document.body.classList.contains('full')) expand();
    if (['ArrowRight', 'ArrowLeft'].includes(e.key) && !e.altKey && !e.metaKey) {
      e.preventDefault();
      move(m.t + (e.key === 'ArrowRight' ? H : -H));
      if (e.target.closest('#strip'))
        $('strip').querySelector('[aria-current]')?.focus({ preventScroll: true });
    }
  });
  document.querySelectorAll('[data-icon]').forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
  document.body.classList.toggle('red', !!P.read('red', false));
  document.body.classList.toggle('still', !!P.read('still', false));
  $('night').setAttribute('aria-pressed', document.body.classList.contains('red'));
  $('dialog').addEventListener('click', (e) => {
    const rect = $('dialog').getBoundingClientRect();
    if (
      e.target === $('dialog') &&
      (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
    )
      close();
  });
  // Keep the selected hour in view after an orientation or split-view change.
  let stripWidth;
  new ResizeObserver(([entry]) => {
    if (entry.contentRect.width !== stripWidth) {
      stripWidth = entry.contentRect.width;
      V.revealHour();
    }
  }).observe($('strip'));
  new ResizeObserver(() => V.chart(m)).observe($('sky'));

  const shortcuts = Array.from($('mobileNav').children);
  const sections = shortcuts.map((link) => $(link.hash.slice(1)));
  let markedSection;
  function markSection() {
    if (!$('mobileNav').offsetHeight) return;
    let active = 0;
    for (let i = 1; i < sections.length; i++) {
      if (!sections[i].hidden && sections[i].getBoundingClientRect().top <= Math.min(150, innerHeight / 4))
        active = i;
    }
    if ($('objects').getBoundingClientRect().top <= 100) active = -1;
    if (active === markedSection) return;
    markedSection = active;
    shortcuts.forEach((link, i) => {
      if (i === active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  $('obsShortcut').onclick = (ev) => {
    ev.preventDefault();
    if ($('obsPanel').hidden) $('openObservation').click();
    else $('obsPanel').scrollIntoView({ block: 'start' });
    markSection();
  };
  window.addEventListener('scroll', markSection, { passive: true });
  window.addEventListener('resize', markSection);
  ObservationMap.init(m, update, (p, at) => {
    if (p.park || p.geo) {
      setup(p);
    } else {
      const station = P.nearest(p, m.list);
      const timezone = P.distance(station, p) > W.config.radiusKm ? 'UTC' : station.timezone;
      setup(station, { ...p, timezone });
    }
    move(Math.floor(at / H) * H);
  });
  const bundled = point?.id === wanted ? point : PlaceSearch.known(wanted);
  setup(bundled || PlaceSearch.known(place || 'hamburg'), null, !bundled);
  const placeReady = bundled ? null : loadPlace();
  // Map links address one published occurrence. The free-text search remains independent.
  const occurrence = EventRuntime.byId(query.get('termin'));
  function openOccurrence() {
    const now = Date.now();
    const event = EventData.events.find((e) => EventRuntime.publication(e) === occurrence);
    const row = event && P.id(P.publicPlace(m)) === PlaceSearch.key(wanted) &&
      EventCalendar.derive({ events: [event] }, m.place, m.e, now, { ...m, now })[0];
    if (row?.peak && EventRuntime.eligible(event, now, row.at)) {
      ObservationMap.open(row, null, false, false, $('eventResults'));
    } else {
      const notice = document.createElement('p');
      notice.setAttribute('role', 'status');
      const link = document.createElement('a');
      link.href = root + occurrence.path;
      link.textContent = occurrence.title;
      notice.append('Für diesen Termin ist hier keine Beobachtungszeit mehr verfügbar. ', link);
      $('eventResults').prepend(notice);
      notice.scrollIntoView({ block: 'center' });
    }
  }
  if (occurrence && location.hash === '#obsPanel') {
    function openWhenReady() {
      if (globalThis.EventData) openOccurrence();
      else $('special').addEventListener('catalogready', openOccurrence, { once: true });
    }
    if (bundled) openWhenReady();
    else placeReady.then(openWhenReady);
  }
  $('astroLink')?.addEventListener('click', (ev) => {
    ev.preventDefault();
    AstroPanel.open();
  });
  AstroPanel.init(m, (t) => {
    automatic = false;
    move(t);
    $('map')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  if (location.hash === '#astroPanel') AstroPanel.open();
  let phases;
  EventRuntime.watch((now) => {
    const next = EventRuntime.signature(now);
    if (phases != null && phases !== next) update();
    phases = next;
  });
  function resume() {
    if (document.hidden) return;
    update();
    if (
      m.load !== 'loading' &&
      (m.status === 'stale' || Date.now() - (m.forecast?.retrieved || 0) > H) &&
      Date.now() - lastCheck > H
    ) {
      lastCheck = Date.now();
      refresh();
    }
  }
  let lastCheck = Date.now();
  document.addEventListener('visibilitychange', resume);
  setInterval(resume, 60000);
})();
