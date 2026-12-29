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
  // Opening a second pass in the same tab can be a fragment-only navigation.
  window.addEventListener('hashchange', () => {
    if (/^#(iss|satellit|zug)\?/.test(location.hash)) location.reload();
  });
  const wanted = sharedEvent?.ort || query.get('ort') || place || P.read('city', 'hamburg');
  // Published cities and parks have documents. Other stations stay parameters of the app.
  function placePath(id, params, hash) {
    const file = root + 'orte/' + id + '.html';
    const published = [...document.querySelectorAll('footer a')].some((a) => a.getAttribute('href') === file);
    if (published) params.delete('ort');
    else params.set('ort', id);
    return (published ? file : root + 'index.html') + (params.size ? '?' + params : '') + hash;
  }
  if (place && wanted !== place) {
    location.replace(placePath(wanted, query, location.hash));
    return;
  }
  const requested = query.get('ziel') || body;
  const city = (id, list) => Sternenparks.resolve(id, list);
  const m = {
    root,
    targets,
    list: Catalog,
    objectPage: !place && body ? targets.find((b) => V.slug(b) === body) : null,
    issPage,
    sharedEvent,
    body: targets.find((b) => V.slug(b) === requested) || 'Jupiter',
    fav: P.read('favorites', []),
    page: 0,
    night: 0,
    live: false,
  };

  let controller,
    revision = 0,
    automatic = true,
    requestedTime = sharedEvent ? Math.floor(sharedEvent.at / H) * H : Number(query.get('zeit')),
    initial = true;
  const lookup = (t, b = m.body) => {
    const sky = m.e.sample(b, t + H / 2);
    const weather = m.status === 'fresh' ? W.slot(m.forecast, t) : {};
    const rating = Ranking.evaluate(b, sky, weather, m.status);
    if (rating.g != null && Observation.check({ target: b }, sky, m.site, m.reserve).status === 'hidden')
      return { t, ...sky, ...weather, reason: 'obstacle' };
    return { t, ...sky, ...weather, ...rating };
  };
  function plan(n, b = m.body) {
    const slots = n.hours.map((t) => lookup(t, b));
    const choice = Ranking.choose(slots, m.now);
    const { start: startTime, end: endTime, ...rest } = choice;
    return { slots, startTime, endTime, ...rest };
  }
  function update() {
    m.now = Date.now();
    const f = m.forecast;
    m.distance = P.distance(m.place, f || m.station);
    m.status =
      m.distance > W.config.radiusKm ? 'far' : f ? (W.fresh(f, m.now) ? 'fresh' : 'stale') : m.load;
    ObservationMap.sync();
    const prev = T.noon(m.now, m.zone, -1),
      today = T.noon(m.now, m.zone);
    const nextFull = Math.ceil(m.now / H) * H;
    // Near dawn the old night can be dark now but have no complete dark hour left.
    const first = nextFull < today && m.e.position('Sun', nextFull + H / 2).geometric <= -6 ? prev : today;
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
      shared,
      automatic ? 0 : m.t || 0,
      m.status === 'fresh' ? f.end - 1 : 0,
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
    let suggested = n.peak || n.geometry || n.example;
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
      .filter((b) => b !== 'Stars')
      .map((b) => ({
        color: b === 'Moon' ? '#dce5ff99' : '#ffd084',
        path: Array.from({ length: n.hours.length * 2 + 1 }, (_, i) =>
          m.e.position(b, n.start + (i * H) / 2),
        ),
      }));
    const restoreFocus = $('strip').contains(document.activeElement);
    V.overview(m);
    EventCalendar.update(m);
    sync(true);
    if (restoreFocus) $('strip').querySelector('[aria-current]')?.focus({ preventScroll: true });
  }
  function sync(scroll) {
    m.slot = m.n.slots.find((s) => s.t === m.t);
    m.mid = m.t + H / 2;
    ObservationMap.follow();
    V.hour(m, scroll);
    V.chart(m);
  }
  function chooseBody(b) {
    m.body = b;
    if (!m.objectPage) automatic = true;
    update();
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
    const calendar = !$('eventLocation').hidden;
    close();
    if (!place) return setup(city(id, m.list));
    if (id === place && !m.manual && P.id(m.place) === place) return;
    P.save('city', id);
    const params = new URLSearchParams(location.search);
    params.set('ziel', V.slug(m.body));
    if (!params.has('eintrag')) {
      if (automatic) params.delete('zeit');
      else params.set('zeit', m.t);
    }
    // A satellite fragment belongs to its original station.
    const hash = sharedEvent?.ort || calendar ? '#special' : location.hash;
    location.assign(placePath(id, params, hash));
  }
  function setup(p, manual, waitForIndex = false) {
    const station = p.park ? Sternenparks.stationFor(p, m.list) : p;
    m.station = station;
    $('importError').textContent = '';
    $('weatherImport').open = false;
    m.place = manual || p;
    m.zone = m.place.timezone;
    m.e = Ephemeris.create(m.place);
    m.nights = null;
    m.night = 0;
    m.manual = !!manual;
    // A point adopted on the map can differ from the city or park in the document.
    if (place && (manual || P.id(p) !== place)) {
      document.title = document.querySelector('h1').textContent = 'Sternenwetter';
      $('guide').hidden = true;
      $('nightIntro')?.remove();
      $('nightLinks')?.remove();
    }
    if (!m.objectPage) automatic = true;
    m.forecast = W.cached(station);
    m.weatherSource = 'cache';
    m.load = 'loading';
    if (!manual && !initial) P.save('city', P.id(p));
    update();
    if (!waitForIndex) refresh();
  }
  async function refresh() {
    controller?.abort();
    const token = ++revision;
    controller = new AbortController();
    const current = controller;
    const timer = setTimeout(() => current.abort(), 12000);
    try {
      const response = await W.station(m.station, controller.signal);
      if (token !== revision) return;
      const local = W.fresh(response, Date.now())
        ? null
        : await W.snapshot(m.station, root, current.signal);
      if (token !== revision) return;
      const f = W.newest(Date.now(), response, m.forecast, local) ?? response;
      m.forecast = f;
      if (f === response) m.weatherSource = 'direct';
      else if (f === local) m.weatherSource = 'snapshot';
      m.load = 'loaded';
      if (!m.manual && !m.place.park && (m.zone !== f.timezone || m.place.elevation !== f.elevation)) {
        m.place = { ...m.place, timezone: f.timezone, elevation: f.elevation };
        m.zone = f.timezone;
        m.e = Ephemeris.create(m.place);
      }
    } catch (e) {
      if (token !== revision) return;
      clearTimeout(timer);
      const local = await W.snapshot(m.station, root, AbortSignal.timeout(6000));
      if (token !== revision) return;
      m.forecast = W.newest(Date.now(), m.forecast, local);
      if (local && m.forecast === local) m.weatherSource = 'snapshot';
      m.load = e instanceof SyntaxError || e.message === 'Invalid forecast data' ? 'invalid' : 'offline';
    } finally {
      clearTimeout(timer);
    }
    update();
  }
  async function loadIndex(waitForIndex = false) {
    const token = revision;
    try {
      const list = await W.index(AbortSignal.timeout(12000));
      m.list = list;
      m.live = true;
      const p = city(wanted, list);
      if (waitForIndex && token === revision) {
        if (p) {
          initial = true;
          setup(p);
        } else refresh();
      } else if (m.manual || m.place.park) {
        const nearest = P.nearest(m.place, list);
        if (nearest.url !== m.station.url)
          setup(m.place.park ? m.place : nearest, m.manual ? m.place : null);
      }
      if ($('search')) V.results(m);
    } catch {
      m.live = false;
      if (waitForIndex && token === revision) refresh();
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
    else if (!$('eventLocation').hidden) {
      V.closeEventLocation();
      $('changeEventTown').focus({ preventScroll: true });
    }
  }
  function share() {
    // Never expose a local filesystem path in a copied link.
    const base =
      location.protocol === 'file:' ? document.querySelector('link[rel=canonical]').href : location.href;
    const id = P.id(P.publicPlace(m)), target = V.slug(m.body);
    // Keep a matching topic's preview. Build a fresh link so unrelated search
    // parameters and private map positions never follow the shared hour.
    const file = place && !m.manual && place === id ? 'orte/' + place + '.html'
      : !place && body && body === target ? 'objekte/' + body + '.html' : 'index.html';
    const url = new URL(root + file, base);
    url.searchParams.set('ort', id);
    url.searchParams.set('ziel', target);
    url.searchParams.set('zeit', m.t);
    V.share(url.href, m.manual);
  }
  function calendar(reminderMinutes = 15) {
    const iso = (t) => new Date(t).toISOString().replace(/[-:]|\.000/g, '');
    const chosen = m.t === m.n.peak?.t;
    const start = chosen ? m.n.startTime : m.t;
    const end = chosen ? m.n.endTime : m.t + H;
    const title = V.event(m);
    const text = title
      .replace(/[\r\n]/g, ' ')
      .replace(/([,;\\])/g, '\\$1');
    const minutes = Number.isFinite(reminderMinutes) && reminderMinutes > 0 ? Math.round(reminderMinutes) : 0;
    const near = !m.manual || m.distance <= W.config.radiusKm;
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
          location: m.place.park ? m.place.title : near ? m.station.title : '',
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
      chooseBody(d.body);
      if (jump) $('targets').scrollIntoView({ block: 'start' });
    }
    if (d.time) {
      move(+d.time);
      close();
    }
    if (d.step) move(m.t + Number(d.step) * H);
    if (d.place) choosePlace(d.place);
    if (d.fav) {
      m.fav = m.fav.includes(d.fav) ? m.fav.filter((x) => x !== d.fav) : [...m.fav, d.fav];
      P.save('favorites', m.fav);
      V.results(m);
    }
    if (d.anchor) {
      close();
      if (d.anchor === 'sources') $('sources').open = true;
      $(d.anchor).scrollIntoView();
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
      case 'location':
        V.location(m);
        break;
      case 'onlyParks': {
        const next = el.getAttribute('aria-pressed') !== 'true';
        el.setAttribute('aria-pressed', String(next));
        V.results(m);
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
              ($('dialog').open || $('eventLocation').contains(el))
            )
              custom(coords.latitude, coords.longitude, coords.altitude ?? 0);
          },
          fail,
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
        m.load = 'loading';
        update();
        refresh();
        if (!m.live) loadIndex();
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
    const file = ev.target.files[0],
      token = revision;
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (token !== revision) return;
      const f = W.importStation(m.station, data);
      controller?.abort();
      revision++;
      m.forecast = f;
      m.weatherSource = 'import';
      m.load = 'offline';
      $('importError').textContent = '';
      $('weatherImport').open = false;
      update();
    } catch {
      V.importError();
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
    if (e.target.id === 'search') V.results(m);
    if (e.target.id === 'motion')
      P.save('still', document.body.classList.toggle('still', e.target.checked));
  });
  document.addEventListener('keydown', (e) => {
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
    if (p.park) {
      setup(p);
    } else {
      const station = P.nearest(p, m.list);
      const timezone = P.distance(station, p) > W.config.radiusKm ? 'UTC' : station.timezone;
      setup(station, { ...p, timezone });
    }
    move(Math.floor(at / H) * H);
  });
  const bundled = city(wanted, Catalog);
  setup(bundled || city('hamburg', Catalog), null, !bundled);
  const stationIndex = loadIndex(!bundled);
  // Map links address one published occurrence. The free-text search remains independent.
  const occurrence = EventRuntime.byId(query.get('termin'));
  function openOccurrence() {
    const now = Date.now();
    const event = EventData.events.find((e) => EventRuntime.publication(e) === occurrence);
    const row = event && P.id(P.publicPlace(m)) === wanted &&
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
    else stationIndex.then(openWhenReady);
  }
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
      Date.now() - (m.forecast?.retrieved || 0) > H &&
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
