globalThis.ObservationMap = (() => {
  const $ = (id) => document.getElementById(id);
  const T = NightTime,
    P = SiteProfile,
    V = ObservationView,
    A = ObservationPath,
    O = Observation;
  const { num, deg } = V;
  const set = (id, value) => ($(id).textContent = value);
  const inputs = new Map(),
    reports = new Map();
  let model,
    view,
    entries = [],
    selected = 0,
    index = 0,
    grid,
    geo,
    overlay,
    loadedKey,
    version = 0,
    refreshApp,
    adoptPlace;
  const settings = (p) => inputs.get(P.key(p)) || P.settings(p);
  const lightLabel = (s) => P.names[s.group] || 'Licht unbekannt';
  function summary(s) {
    if (s.prefs.bortle) return 'Bortle ' + s.prefs.bortle + ' · eigene Einschätzung';
    if (s.group == null) return 'Keine Lichtdaten';
    return num(s.sky) + ' mag/arcsec² · Atlas 2025' + (s.variable ? ' · im Umkreis unterschiedlich' : '');
  }
  function describeSite() {
    const s = model.site;
    set(
      'siteSummary',
      s.hasHorizon || s.group != null
        ? [
            s.group != null ? lightLabel(s) : '',
            s.prefs.sectors.length ? 'Eigene Sichtgrenzen' : s.profile ? 'Geländeprofil' : 'Horizont offen',
          ]
            .filter(Boolean)
            .join(' · ')
        : 'Für die Filter Karte laden oder eigene Angaben nutzen.',
    );
    $('freeSight').disabled = !s.hasHorizon;
    for (const b of $('siteFilters').querySelectorAll('[data-light]'))
      b.disabled = b.dataset.light !== 'all' && s.group == null;
  }
  function row(r, i) {
    if (
      (r.e.kind === 'starlink' && !r.phase) ||
      r.e.unverified ||
      (['comet', 'asteroid', 'minor'].includes(r.e.kind) && !r.e.samples?.length)
    )
      return '';
    const hint = [
      r.sight && model.site.hasHorizon
        ? O.describe(r.sight) +
          (r.e.kind === 'satellite' && Number.isFinite(r.sight.gap)
            ? ' · ' + deg(r.sight.gap) + ' über der Kante'
            : '')
        : '',
      model.site.group != null ? O.lightNames[r.light] : '',
    ]
      .filter(Boolean)
      .join(' · ');
    const spans =
      r.segments?.length > 1
        ? r.segments
            .map((s) => clock(s.start, model.zone, true) + '–' + clock(s.end, model.zone, true))
            .join(' · ')
        : '';
    return (
      '<div class="obsLink"><button data-observe="' +
      i +
      '" aria-controls="obsPanel">' +
      icon('map', 17) +
      (r.e.kind === 'satellite' ? ' Flugbahn ansehen</button>' : ' Beobachtungskarte</button>') +
      (A.imminent(r, model.now)
        ? `<button data-observe="${i}" data-clouds aria-controls="obsPanel" title="Aktuelle Satellitenbilder für diesen Beobachtungsort ansehen">${icon('cloud', 17)} Wolkenlage prüfen</button>`
        : '') +
      (hint ? '<small>' + hint + '</small>' : '') +
      (spans ? '<small>Freie Abschnitte · ' + spans + '</small>' : '') +
      '</div>'
    );
  }
  function sync() {
    if (view?.row && !EventRuntime.eligible(view.e, Date.now())) close(false);
    const p = model.place;
    if (!model.site || model.site.place !== p) {
      const changed = !model.site || P.key(model.site.place) !== P.key(p);
      if (changed && view) close(false);
      if (changed && loadedKey !== P.key(p)) {
        grid = null;
        loadedKey = null;
      }
      model.site = P.create(p, settings(p), grid);
      describeSite();
    }
    if (view) {
      const c = entries[0]?.c;
      if (
        c &&
        (c.now !== model.now ||
          c.forecast !== model.forecast ||
          c.status !== model.status ||
          c.site !== model.site)
      ) {
        entries[0] = makeEntry(model.place);
        for (const entry of entries.slice(1)) {
          entry.c.now = model.now;
          if (c.forecast !== model.forecast ||
              (entry.c.status === 'fresh' && !Laufwetter.fresh(entry.c.forecast, model.now)))
            loadWeather(entry);
          recalc(entry);
        }
        render();
      }
    }
  }
  // The inline night view follows a deliberate change in the main sky dial.
  // Calendar plans and independent comparison targets keep their own time.
  const nightTarget = () => model.body === 'ISS' ? 'Stars' : model.body;
  function follow() {
    if (!view || view.row || view.independent) return;
    const body = nightTarget();
    if (view.body === body && view.mid === model.mid) return;
    view.body = body;
    view.mid = model.mid;
    view.e = { target: body, kind: 'night' };
    view.title = German.name[body];
    view.anchor = model.mid;
    $('obsTarget').value = body;
    view.times = A.timeline(view, entries[0].c);
    index = view.times.indexOf(view.anchor);
    recheck();
  }
  function close(scroll = true) {
    const source = view?.source;
    const event = view?.row;
    overlay?.close();
    geo?.close();
    geo = overlay = view = null;
    version++;
    entries = [];
    $('obsPanel').hidden = true;
    $('openObservation').setAttribute('aria-expanded', 'false');
    if (scroll) {
      const triggers =
        event &&
        [...document.querySelectorAll('[data-observe]')].filter(
          (el) => el.dataset.id === event.e.id && el.dataset.pass === String(event.passStart),
        );
      const trigger =
        triggers?.find((el) => el.hasAttribute('data-clouds') === source.hasAttribute('data-clouds')) ||
        triggers?.[0];
      const link = source?.isConnected
        ? source
        : trigger || (event ? $('eventResults') : $('openObservation'));
      link.focus({ preventScroll: true });
      link.scrollIntoView({ block: 'center' });
    }
  }
  function makeEntry(p, tiles = grid) {
    if (p.estimated && tiles) {
      const h = tiles.height(p);
      if (Number.isFinite(h)) p = { ...p, elevation: Math.round(h), estimated: false };
    }
    const s = P.key(p) === P.key(model.place) ? model.site : P.create(p, settings(p), tiles);
    const c = A.context(p, model, s);
    if (!view.times) view.times = A.timeline(view, c);
    const entry = { c, tiles };
    recalc(entry);
    return entry;
  }
  function recalc(entry) {
    Object.assign(entry, A.path(view, entry.c, view.times));
  }
  function recheck(filters) {
    if (!view) return;
    if (view.row) Object.assign(view, filters);
    view.reserve = model.reserve;
    for (const entry of entries) recalc(entry);
    render();
  }
  function rebuild() {
    entries = entries.map(({ c }, i) =>
      makeEntry(c.place, i && outside(c.place) ? entries[i].tiles : grid),
    );
    for (const entry of entries.slice(1)) loadWeather(entry);
    render(true);
  }
  function open(
    r = null,
    limits = null,
    onlyFree = false,
    clearOnly = false,
    source = $('openObservation'),
    previous = null,
    when = null,
  ) {
    if (r && !EventRuntime.eligible(r.e, Date.now(), when ?? r.at)) return;
    if (view) close(false);
    version++;
    const e = previous?.e || r?.e || { target: nightTarget(), kind: 'night' };
    const anchor = when ?? r?.at ?? model.mid;
    view = {
      e,
      anchor,
      row: r,
      limits,
      onlyFree,
      clearOnly,
      reserve: model.reserve,
      base: model.place,
      body: nightTarget(),
      mid: model.mid,
      independent: previous?.independent,
      source,
      radius: +$('obsRadius').value,
      title: previous?.title || (r ? EventCalendar.titles(e) : German.name[e.target]),
    };
    selected = 0;
    entries = [makeEntry(model.place)];
    index = Math.max(0, view.times.indexOf(anchor));

    $('obsPanel').hidden = false;
    $('obsEdit').open = source === $('editSite');
    $('obsOther').open = false;
    $('obsSatHint').hidden = e.kind !== 'satellite';
    $('obsDial').hidden = e.kind !== 'satellite';
    $('obsSky').setAttribute('aria-expanded', String(!$('obsDial').hidden));
    $('openObservation').setAttribute('aria-expanded', 'true');
    $('obsCompare').value = 'same';
    $('obsDark').checked = false;
    $('obsDetail').open = $('obsHelp').open = false;
    $('obsTargetLabel').hidden = !!r;
    $('obsObject').hidden = !r;
    $('obsLoad').disabled = false;
    set('obsResult', '');
    geo = ObservationBasemap.create(
      (p) => compare({ ...p, title: 'Punkt ' + num(p.lat, 3) + '° / ' + num(p.lon, 3) + '°' }, view.layers),
      choose,
    );
    const clouds = previous ? previous.clouds : source.hasAttribute('data-clouds');
    overlay = ObservationOverlay.create(model, geo, report, clouds ? 'clouds' : 'quality');
    set('obsPrefsStatus', 'Änderungen gelten sofort für diesen Tab.');
    $('obsTarget').hidden = !!r;
    $('obsTarget').value = e.target;
    if (!covers(grid, model.place)) load();
    else render(true);
    $('obsPanel').focus({ preventScroll: true });
    const start = source === $('editSite') ? $('obsEdit') : $('obsPanel');
    start.scrollIntoView({ block: 'start' });
  }
  const outside = (p) => Places.distance(view.base, p) > view.radius;
  const covers = (data, p) => data?.radius === view.radius && P.key(p) === P.key(data.center);
  async function load() {
    const seq = ++version;
    const target = entries[selected];
    const remote = outside(target.c.place),
      p = remote ? target.c.place : view.base;
    view.loading = p;
    $('obsLoad').disabled = true;
    set('obsLoading', 'Licht und Gelände werden geladen …');
    render(true);
    const data = await SiteTiles.layers(p, view.radius).load();
    if (seq !== version || !view) return;
    data.center = p;
    data.radius = view.radius;
    view.loading = null;
    $('obsLoad').disabled = false;
    if (remote) {
      target.tiles = data;
      const h = data.height(p);
      if (p.estimated && Number.isFinite(h)) {
        p.elevation = Math.round(h);
        p.estimated = false;
        target.c.e = Ephemeris.create(p);
      }
      target.c.site = P.create(p, settings(p), data);
      recalc(target);
      render(true);
    } else {
      grid = data;
      loadedKey = P.key(p);
      model.site = P.create(p, settings(p), data);
      rebuild();
      describeSite();
      refreshApp();
    }
  }
  function edit(update) {
    const p = entries[selected].c.place,
      k = P.key(p);
    const prefs = P.clean(settings(p));
    update(prefs);
    inputs.set(k, prefs);
    const s = P.create(p, prefs, entries[selected].tiles);
    set('obsPrefsStatus', 'Für diesen Tab geändert.');
    entries[selected].c.site = s;
    recalc(entries[selected]);
    if (!selected) {
      if (!s.hasHorizon) view.onlyFree = false;
      model.site = s;
      describeSite();
      refreshApp();
    }
    render(true);
  }
  function form() {
    const { place: p, site: s } = entries[selected].c;
    set('obsEditSite', p.title + ' · ' + num(p.lat, 4) + '°, ' + num(p.lon, 4) + '°');
    $('obsBortle').value = s.prefs.bortle || '';
    $('obsEye').value = s.prefs.eye;
    $('obsEdges').replaceChildren(
      ...s.prefs.sectors.map((sector, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent =
          deg(sector.from) +
          '–' +
          deg(sector.to) +
          ' · ' +
          deg(sector.alt) +
          (sector.measured ? ' gemessen' : ' zusätzlich') +
          ' ×';
        b.setAttribute('aria-label', b.textContent.slice(0, -1) + ' löschen');
        b.onclick = () => edit((prefs) => prefs.sectors.splice(i, 1));
        return b;
      }),
    );
    $('obsLat').value = +p.lat.toFixed(6);
    $('obsLon').value = +p.lon.toFixed(6);
    $('obsHeight').value = p.elevation;
    const parks = globalThis.Sternenparks ? Sternenparks.all() : [];
    const sites = [
      ...P.saved().map((x) => ({ ...x.place, title: '★ ' + x.place.title })),
      ...parks,
      ...PlaceSearch.shortcuts(),
    ];
    const parkStart = P.saved().length;
    const listStart = parkStart + parks.length;
    const select = $('obsTown');
    select.replaceChildren(new Option('Ort auswählen …', ''));
    for (let i = 0; i < parkStart; i++) select.add(new Option(sites[i].title, i));
    if (parks.length) {
      const group = document.createElement('optgroup');
      group.label = 'Sternenparks in Deutschland';
      for (let i = parkStart; i < listStart; i++) group.append(new Option(sites[i].title, i));
      select.append(group);
    }
    const citiesGroup = document.createElement('optgroup');
    citiesGroup.label = 'Orte und Favoriten';
    for (let i = listStart; i < sites.length; i++) citiesGroup.append(new Option(sites[i].title, i));
    select.append(citiesGroup);
    select.onchange = () => {
      if (select.value !== '') compare(sites[+select.value]);
    };
    if (!$('obsTownSearch')) German.addPlaceSearch(select, (p) => compare(p));
  }
  function save(remove = false) {
    const { place: p, site: s } = entries[selected].c;
    const k = P.key(p);
    const rest = P.saved().filter((x) => P.key(x.place) !== k);
    if (remove) edit((prefs) => Object.assign(prefs, P.clean()));
    else
      rest.unshift({
        place: { title: p.title.replace(/^★ /, ''), lat: p.lat, lon: p.lon, elevation: p.elevation },
        prefs: s.prefs,
      });
    const ok = Places.save('profiles', rest);
    form();
    set(
      'obsPrefsStatus',
      !ok
        ? 'Browserspeicher nicht verfügbar.'
        : remove
          ? 'Eigene Angaben entfernt.'
          : 'Platz mit Koordinaten und Profil gespeichert.',
    );
  }
  function report(station) {
    const name = station.url,
      prev = reports.get(name);
    if (prev && prev.expires > Date.now()) return prev.task;
    const cache = Laufwetter.cached(station);
    if (Laufwetter.fresh(cache, model.now)) return Promise.resolve(cache);
    const task = Laufwetter.station(station, AbortSignal.timeout(6000), false)
      .catch(() => Laufwetter.snapshot(station, model.root, AbortSignal.timeout(4000)))
      .catch(() => null);
    if (reports.size >= 48) reports.delete(reports.keys().next().value);
    reports.set(name, { task, expires: Date.now() + 300000 });
    return task;
  }
  function loadWeather(entry) {
    const c = entry.c;
    if (view.anchor >= model.now + 14 * 24 * T.H) {
      c.status = 'outside';
      recalc(entry);
      return;
    }
    const request = entry.request = Laufwetter.forecastFor(
      c.place, c.station, model.list, AbortSignal.timeout(12000), model.archive, report,
    ).catch(() => null);
    request.then((f) => {
      if (!view || !entries.includes(entry) || entry.request !== request) return;
      c.forecast = f;
      c.status = !f ? (Places.distance(c.place, c.station) > Laufwetter.config.radiusKm ? 'far' : 'offline')
        : Laufwetter.fresh(f, model.now) ? 'fresh' : 'stale';
      if (f && !c.place.park) c.zone = f.timezone;
      recalc(entry);
      render();
    });
  }
  const centerFor = (entry) => {
    if (!outside(entry.c.place)) return view.base;
    const c = entry.tiles?.center;
    return c && Places.distance(c, entry.c.place) <= view.radius ? c : entry.c.place;
  };
  function choose(i) {
    selected = i;
    const center = centerFor(entries[i]),
      remote = center !== view.base;
    if (view.loading && view.loading !== center) {
      version++;
      view.loading = null;
      $('obsLoad').disabled = false;
    }
    if (!view.loading && !covers(remote ? entries[i].tiles : grid, center)) return load();
    set('obsPrefsStatus', 'Änderungen gelten sofort für diesen Tab.');
    render(true);
  }
  function compare(p, tiles = grid) {
    if (!Places.valid(p)) return;
    const i = entries.findIndex((entry) => P.key(entry.c.place) === P.key(p));
    if (i >= 0) {
      choose(i);
      return;
    }
    const height = tiles?.height(p);
    const entry = makeEntry(
      {
        ...p,
        elevation: p.elevation ?? Math.round(height ?? 0),
        estimated: p.elevation == null && !Number.isFinite(height),
      },
      outside(p) && tiles === grid ? null : tiles,
    );
    if (entries.length >= 4) entries.pop();
    entries.push(entry);
    loadWeather(entry);
    choose(entries.length - 1);
    set('obsResult', 'Vorschau · Der Ausgangsort bleibt bis zur Übernahme erhalten.');
  }
  async function find() {
    const heat = await overlay.quality();
    if (!heat || !view) return;
    const origin = entries[0],
      darkOnly = $('obsDark').checked;
    const picks = [];
    // Use the same raster the user sees, then check the most promising
    // locations with the full site model before showing any markers.
    const options = heat.scores.filter(
      ({ cell, score }) =>
        ObservationHeat.suitable(score) &&
        cell.distance >= 1 &&
        Number.isFinite(cell.height) &&
        (!darkOnly || (Number.isFinite(cell.sky) && P.band(cell.sky) <= 1)),
    );
    options.sort(
      (a, b) =>
        Number(a.planned) - Number(b.planned) || b.score - a.score || a.cell.distance - b.cell.distance,
    );
    let checked = 0,
      queried = 0;
    for (const { cell } of options) {
      const p = cell.p;
      if (picks.some((item) => Places.distance(item.c.place, p) < view.radius * 0.32)) continue;
      if (++queried > 150) break;
      if (geo.water(p)) continue;
      if (++checked > 10) break;
      const entry = makeEntry(
        {
          ...p,
          title: 'Punkt ' + num(p.lat, 3) + '° / ' + num(p.lon, 3) + '°',
          elevation: Math.round(p.elevation),
        },
        heat.data.tiles,
      );
      if ((darkOnly && entry.c.site.uncertain) || !entry.series[index].usable) continue;
      picks.push(entry);
      if (picks.length === 3) break;
    }
    if (picks.length) {
      const remote = outside(heat.data.center);
      entries = [origin, ...picks];
      selected = 0;
      for (const entry of picks) loadWeather(entry);
      if (remote) {
        choose(1);
        geo.fit();
      } else {
        render(true);
        geo.fit();
      }
    }
    set(
      'obsResult',
      picks.length
        ? 'Vorschläge im Umkreis. Prüfe Wege und Zugang vor Ort.'
        : 'Keine passenden Plätze gefunden. Ändere Zeit oder Umkreis.',
    );
  }
  function clock(at, z, seconds = false) {
    return seconds
      ? T.fmt(at, z, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      : T.label(at, z);
  }
  const weatherNames = {
    offline: 'Offline',
    far: 'Zu weit',
    loading: 'Lädt …',
    stale: 'Veraltet',
    missing: 'Datenlücke',
    outside: 'Offen',
    invalid: 'Fehler',
  };
  function weather(q) {
    const w = q.weather;
    return (
      weatherNames[w.reason] || (w.rain >= Ranking.limits.rain ? 'Niederschlag' : German.weatherName(w))
    );
  }
  const reasons = {
    filter: 'Außerhalb deiner Filter',
    shadow: 'Im Erdschatten',
    phase: 'Außerhalb der sichtbaren Phase',
    light: 'Noch zu hell',
    low: 'Ziel zu tief',
    past: 'Zeitpunkt vergangen',
    strict: 'Kein klares Wetterfenster',
    rain: 'Bei Regen ungeeignet',
    cloud: 'Zu viele Wolken',
    poor: 'Ungünstige Bedingungen',
    position: 'Keine gültige Position',
  };
  function headline(q, entry) {
    if (q.reason === 'phase' && !view.row) return 'Mondsichel zu schmal';
    if (q.reason === 'hidden' || (q.s.status === 'hidden' && q.point?.alt >= 0)) return O.describe(q.s);
    if (q.reason) return reasons[q.reason] || O.describe(q.s);
    if (!q.good)
      return q.weather.reason === 'outside' ? 'Planungszeit · Wetter noch offen' : 'Wetter derzeit offen';
    if (q.s.status === 'unknown') return 'Wetter passt · Horizont unbekannt';
    if (q.s.status === 'tight') return O.describe(q.s);
    if (entry.light === 'dark') return 'Wetter passt · Himmel aufgehellt';
    return q.score >= 60 ? 'Gute Bedingungen' : 'Eingeschränkt geeignet';
  }
  const pick = (entry) =>
    $('obsCompare').value === 'best' ? entry.best || entry.series[index] : entry.series[index];
  const usable = (q) => q.good && ['wide', 'free'].includes(q.s.status);
  function improvement() {
    const base = pick(entries[0]);
    const better = entries.slice(1).filter((entry) => {
      const q = pick(entry);
      if (!usable(q) || (q.s.status === 'wide' && !(entry.c.site.open > 0.6))) return false;
      if (base.weather.reason) return false;
      return (
        !base.good || base.s.status === 'tight' || (entries[0].light === 'dark' && entry.light === 'here')
      );
    });
    return better.sort(
      (a, b) => Places.distance(a.c.place, view.base) - Places.distance(b.c.place, view.base),
    )[0];
  }
  function advise(entry, q) {
    const button = $('obsAction');
    const later = entry.good.filter((p) => p.at > q.at && p.s.status !== 'tight');
    const next =
      later.find((p) => p.s.status === 'free' || p.s.status === 'wide') || later[0] || entry.best;
    const better = !selected && improvement();
    let hint = '',
      action = null;
    if ((!q.good || q.s.status === 'tight') && next && next !== q && next.good) {
      hint =
        (next.s.status === 'unknown' ? 'Wetterfenster' : 'Passende Zeit') +
        ' am ' +
        T.fmt(next.at, entry.c.zone, { day: '2-digit', month: '2-digit' }) +
        ' um ' +
        clock(next.at, entry.c.zone, A.isPass(view.e)) +
        ' Uhr.';
      action = () => {
        index = entry.series.indexOf(next);
        render();
      };
      button.textContent = 'Zeit ansehen';
    } else if (better) {
      const why =
        entries[0].light === 'dark' && better.light === 'here'
          ? 'Dunklerer Himmel'
          : q.s.status === 'hidden' || q.s.status === 'tight'
            ? 'Freie Sicht'
            : 'Passendes Wetter';
      hint = why + ' · ' + V.route(view.base, better.c.place) + ' vom Ausgangsort.';
      action = () => {
        index = better.series.indexOf(pick(better));
        choose(entries.indexOf(better));
      };
      button.textContent = 'Vergleichen';
    } else if (q.good && entry.light === 'dark') hint = 'Ein dunklerer Platz hilft bei schwachen Details.';
    else if (q.weather.reason === 'outside') hint = 'Prüfe das Wetter kurz vor dem Termin.';
    set('obsWhy', headline(q, entry));
    set('obsHint', hint);
    button.hidden = !action;
    button.onclick = action;
  }
  function interval(entry, q) {
    if (!q.usable) return '';
    const { series, c } = entry;
    let a = series.indexOf(q),
      b = a;
    const fits = (point) =>
      point?.usable && point.good === q.good && (!q.good || point.score >= 60 === q.score >= 60);
    while (fits(series[a - 1])) a--;
    while (fits(series[b + 1])) b++;
    if (a === b) return '';
    const label = (t) => clock(t, c.zone, A.isPass(view.e) || view.e.kind === 'mutual');
    return label(series[a].at) + '–' + label(series[b].at) + ' Uhr';
  }
  function comparison() {
    $('obsComparison').hidden = entries.length < 2;
    const box = $('obsMatches');
    while (box.childElementCount > entries.length) box.lastElementChild.remove();
    entries.forEach((entry, i) => {
      let b = box.children[i];
      if (!b) {
        b = document.createElement('button');
        box.append(b);
      }
      const p = entry.c.place,
        q = pick(entry);
      b.setAttribute('aria-pressed', String(i === selected));
      b.replaceChildren();
      const add = (a, d, kind = '') => {
        const cell = document.createElement('span'),
          sub = document.createElement('small');
        cell.textContent = a;
        sub.textContent = d;
        cell.append(sub);
        cell.className = kind;
        b.append(cell);
      };
      add(
        (i ? i : 'A') +
          ' · ' +
          (i ? (p.title.startsWith('Punkt ') ? '' : p.title + ' · ') + V.route(view.base, p) : p.title),
        lightLabel(entry.c.site),
      );
      add(weather(q), clock(q.at, entry.c.zone, A.isPass(view.e)) + ' Uhr', usable(q) ? 'obsGood' : '');
      b.title = p.title + ' · ' + headline(q, entry);
      b.onclick = () => {
        index = entry.series.indexOf(q);
        choose(i);
      };
    });
    $('obsAdopt').hidden = $('obsStay').hidden = !selected;
  }
  function render(withForm = false) {
    if (!view || !entries.length) return;
    const entry = entries[selected];
    const { c, series } = entry,
      q = series[index],
      s = c.site,
      p = c.place;
    if (view.lastTime !== q.at || view.lastTarget !== view.e) set('obsResult', '');
    view.lastTime = q.at;
    view.lastTarget = view.e;
    const precise = A.isPass(view.e) || view.e.kind === 'mutual';
    const date = (t) =>
      T.fmt(t, c.zone, { day: 'numeric', month: 'short', year: 'numeric' }) +
      ' · ' +
      clock(t, c.zone, precise) +
      ' Uhr';
    if (withForm) form();
    const center = centerFor(entry);
    const layers = view.loading ? null : center === view.base ? grid : entry.tiles;
    view.layers = layers;
    geo.focus(center, view.radius);
    geo.update(entries, selected, q);
    overlay.update(view, q, center, layers);
    if (layers)
      set(
        'obsLoading',
        [
          Number.isFinite(s.sky) ? 'Atlas 2025' : 'Lichtdaten fehlen',
          s.profile?.some(Number.isFinite)
            ? 'Gelände bis ' + SiteTiles.reach + ' km'
            : 'Geländedaten fehlen',
        ].join(' · '),
      );
    set('obsPinSymbol', selected || 'A');
    set(
      'obsElevation',
      p.estimated && s.ground == null ? 'Höhe offen' : num(s.ground ?? p.elevation, 0) + ' m ü. M.',
    );
    const stars = view.e.target === 'Stars';
    const scope = s.open == null ? 'Unbekannt' : num(s.open * 100, 0) + ' % frei';
    const tightest = q.s.component || q.point;
    set('obsCurve', stars ? 'Sonne unter Horizont' : Observation.area(view.e) ? 'Radiant' : 'Zielhöhe');
    $('obsShade').hidden = Observation.area(view.e);
    set('obsReturn', view.row ? 'Zurück zum Kalender' : 'Zurück zur Auswahl');
    set('obsObject', view.title);
    set('obsTime', date(q.at));
    set('obsSite', p.title);
    set('obsLight', lightLabel(s));
    set('obsSource', summary(s));
    set(
      'obsPosition',
      (p.estimated ? 'Platzhöhe offen' : num(p.elevation, 0) + ' m Platzhöhe') +
        (s.ground == null ? '' : ' · Gelände ca. ' + num(s.ground, 0) + ' m') +
        ' · ' +
        c.zone,
    );
    set('obsAltLabel', O.area(view.e) ? (view.e.target === 'Stars' ? 'Blickfeld' : 'Radiant') : 'Zielhöhe');
    set('obsAlt', stars ? scope : deg(tightest?.alt));
    set('obsEdge', deg(q.s.angle));
    set('obsGap', deg(q.s.gap));
    $('obsGap').dataset.sight = q.s.status;
    set('obsWeather', weather(q));
    if (!q.weather.reason)
      $('obsWeather').insertAdjacentHTML('afterbegin', German.weatherSymbol({ ...q.weather, sun: q.sun }));
    $('obsSafety').hidden = !O.daylight(view.e);
    set('obsSafety', EventCalendar.safety[view.e.kind] || '');
    const span = interval(entry, q);
    set('obsWindow', span ? (q.good ? 'Wetterfenster · ' : 'Planungszeit · ') + span : '');
    $('obsWindow').hidden = !span;
    const context = [
      q.point?.distance ? deg(q.point.az) + ' Azimut · ' + num(q.point.distance, 0) + ' km Entfernung' : '',
      O.describe(q.s),
      entry.light === 'na' ? '' : 'Kunstlicht · ' + O.lightNames[entry.light],
      q.s.component && q.s.component !== q.point && q.point?.companions
        ? 'Engste Sichtlinie der Gruppe bei ' + deg(q.s.component.az) + ' Azimut'
        : '',
      'Sonne ' + deg(q.sun),
      'Mond ' + deg(q.moon.alt) + ' (' + num(q.moon.fraction * 100, 0) + ' % beleuchtet)',
      c.status === 'far'
        ? 'Keine nahe Station'
        : c.forecast?.sources ? German.forecastSources(c.forecast)
          : 'Wetterstation ' + c.station.title + ' · ' + num(Places.distance(p, c.station)) + ' km',
      c.status === 'fresh' && Number.isFinite(c.forecast?.issue)
        ? 'Stand ' +
          T.fmt(c.forecast.issue, c.zone, {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          }) +
          ' Uhr'
        : '',
      view.e.kind === 'meteor' || view.e.kind === 'trail'
        ? 'Meteore können am ganzen Himmel erscheinen. Freier Himmelsanteil · ' + scope
        : '',
    ];
    set('obsContext', context.filter(Boolean).join(' · '));
    $('obsSlider').max = series.length - 1;
    $('obsSlider').value = index;
    $('obsSlider').setAttribute('aria-valuetext', date(q.at));
    $('obsPrev').disabled = index === 0;
    $('obsNext').disabled = index === series.length - 1;
    set(
      'obsSpan',
      date(series[0].at) +
        ' bis ' +
        date(series.at(-1).at) +
        ' · Helle Markierungen sind Planungszeiten ohne Wetterfenster.',
    );
    if ($('obsDetail').open) V.chart(series, index, c.zone, stars);
    set('obsSky', $('obsDial').hidden ? 'Auf der Sternenkarte zeigen' : 'Sternenkarte ausblenden');
    V.dial(c, series, q, view.title);
    advise(entry, q);
    comparison();
  }
  function init(m, refresh, adopt) {
    model = m;
    refreshApp = refresh;
    adoptPlace = adopt;
    model.reserve = 2;
    $('openObservation').onclick = () => model.slot.pass
      ? EventCalendar.observeRow(model.slot.pass.row, $('openObservation')) : open();
    $('openClouds').onclick = () => open(null, null, false, false, $('openClouds'));
    $('editSite').onclick = () => open(null, null, false, false, $('editSite'));
    $('obsReturn').onclick = $('obsBack').onclick = () => close();
    $('obsConditions').onclick = (ev) => {
      const button = ev.target.closest('button');
      if (button) {
        index = Number(button.dataset.sample);
        render();
      }
    };
    $('obsLoad').onclick = () => {
      reports.clear();
      overlay.refreshClouds();
      load();
    };
    $('obsSearch').onclick = () => find();
    $('obsDark').onchange = () => set('obsResult', '');
    $('obsRadius').onchange = () => {
      view.radius = +$('obsRadius').value;
      set('obsResult', '');
      load();
    };
    $('obsTarget').onchange = () => {
      const name = $('obsTarget').value;
      view.independent = name !== nightTarget();
      view.e = {
        kind: ['M44', 'Pleiades', 'Antares', 'Aldebaran', 'Regulus', 'Spica'].includes(name)
          ? 'fixed'
          : 'night',
        target: name,
      };
      view.title = $('obsTarget').selectedOptions[0].textContent;
      for (const entry of entries) recalc(entry);
      render();
    };
    $('obsGraph').onclick = (e) => {
      const r = $('obsGraph').getBoundingClientRect();
      index = Math.round(
        Math.max(0, Math.min(1, (e.clientX - r.left - 30) / (r.width - 60))) * (view.times.length - 1),
      );
      render();
    };
    $('obsSlider').oninput = (e) => {
      index = +e.target.value;
      render();
    };
    $('obsPrev').onclick = () => {
      if (index) index--;
      render();
    };
    $('obsNext').onclick = () => {
      if (index < view.times.length - 1) index++;
      render();
    };
    $('obsCompare').onchange = () => render();
    $('obsStay').onclick = () => {
      index = view.times.indexOf(view.anchor);
      choose(0);
    };
    $('obsAdopt').onclick = () => {
      const p = entries[selected].c.place;
      const at = view.times[index];
      const before = view;
      before.clouds = overlay.showingClouds();
      grid = entries[selected].tiles;
      loadedKey = P.key(p);
      adoptPlace(p, at);
      open(before.row, before.limits, before.onlyFree, before.clearOnly, before.source, before, at);
    };
    $('obsSky').onclick = () => {
      const d = $('obsDial');
      d.hidden = !d.hidden;
      $('obsSky').setAttribute('aria-expanded', String(!d.hidden));
      render();
    };
    $('obsPrint').onclick = () => {
      document.body.classList.add('obsPrinting');
      try {
        window.print();
      } finally {
        document.body.classList.remove('obsPrinting');
      }
    };
    for (let b = 1; b <= 9; b++) $('obsBortle').add(new Option('Bortle ' + b, b));
    $('obsBortle').onchange = (e) => edit((prefs) => (prefs.bortle = +e.target.value || null));
    $('obsEye').onchange = (e) => {
      if (e.target.checkValidity()) edit((prefs) => (prefs.eye = +e.target.value));
    };
    $('obsAdd').onsubmit = (e) => {
      e.preventDefault();
      const r = {
        from: +$('edgeFrom').value,
        to: +$('edgeTo').value,
        alt: +$('edgeAlt').value,
        measured: $('edgeMode').value === 'measure',
      };
      if (!P.validSector(r)) {
        set('obsPrefsStatus', 'Bitte zwei verschiedene Richtungen wählen.');
        return;
      }
      if (entries[selected].c.site.prefs.sectors.length >= 64) {
        set('obsPrefsStatus', 'Maximal 64 Sektoren.');
        return;
      }
      edit((prefs) => prefs.sectors.push(r));
    };
    $('obsSave').onclick = () => save();
    $('obsReset').onclick = () => save(true);
    $('obsCoords').onsubmit = (e) => {
      e.preventDefault();
      const lat = +$('obsLat').value,
        lon = +$('obsLon').value;
      compare({
        lat,
        lon,
        title: 'Punkt ' + num(lat, 3) + '° / ' + num(lon, 3) + '°',
        elevation: $('obsHeight').value === '' ? null : +$('obsHeight').value,
      });
    };
    new ResizeObserver(() => {
      if (view && $('obsDetail').open) {
        const { series, c } = entries[selected];
        V.chart(series, index, c.zone, view.e.target === 'Stars');
      }
    }).observe($('obsGraph'));
  }
  return { init, sync, row, open, recheck, follow };
})();
