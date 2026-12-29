// Plan a single published occurrence with the same geometry, forecast scoring and ICS as the calendar.
globalThis.EventPlan = (() => {
  const T = NightTime, W = Laufwetter, R = EventRuntime;
  const horizon = 14 * 24 * T.H;

  function create(event, root, initial, requested, changeStation, refresh) {
    const panel = document.createElement('section');
    panel.className = 'box plan';
    panel.id = 'eventPlan';
    panel.innerHTML = `<div class="planHead"><h2>Deine Beobachtung</h2>
      <label>${icon('pin', 18)}<select aria-label="Beobachtungsort" id="planStation"></select></label></div>
      <div id="planResult" aria-live="polite" data-nosnippet></div>
      <div id="planActions">
        <a id="planMap">${icon('map', 18)}Beobachtungskarte</a>
        <button id="savePlan">${icon('calendar', 18)}Termin speichern</button>
      </div>`;
    document.querySelector('.content').prepend(panel);
    const select = panel.querySelector('select'), result = panel.querySelector('#planResult');
    const actions = panel.querySelector('#planActions'), map = panel.querySelector('#planMap');
    const save = panel.querySelector('#savePlan');
    const page = R.publication(event);
    const stations = [...Catalog].sort((a, b) => a.title.localeCompare(b.title, 'de'));
    const parks = globalThis.Sternenparks ? Sternenparks.all() : [];
    const allPlaces = [...parks, ...stations];
    if (parks.length) {
      const parkGroup = document.createElement('optgroup');
      parkGroup.label = 'Sternenparks in Deutschland';
      for (const p of parks) parkGroup.append(new Option(p.title, Places.id(p)));
      select.append(parkGroup);
      const cityGroup = document.createElement('optgroup');
      cityGroup.label = 'Wetterstationen';
      for (const p of stations) cityGroup.append(new Option(p.title, Places.id(p)));
      select.append(cityGroup);
    } else {
      for (const p of stations) select.add(new Option(p.title, Places.id(p)));
    }

    let model, request, retryAt, current;
    function choose(place) {
      request?.abort();
      request = current = null;
      retryAt = 0;
      const station = globalThis.Sternenparks ? Sternenparks.stationFor(place, stations) : place;
      select.value = Places.id(place);
      model = {
        station, place, e: Ephemeris.create(place), zone: place.timezone,
        forecast: W.cached(station), status: 'offline',
      };
      const params = new URLSearchParams({ ort: Places.id(place), termin: page.id });
      map.href = root + 'index.html?' + params + '#obsPanel';
    }

    async function load() {
      const controller = new AbortController();
      const { signal } = controller;
      request = controller;
      const station = model.station;
      const timeout = setTimeout(() => controller.abort(), 12000);
      let forecast, snapshot;
      try {
        forecast = await W.forecastFor(model.place, station, stations, signal);
      } catch {
        // The bundled local data may still be current when the station is unreachable.
      } finally {
        clearTimeout(timeout);
      }
      if (request !== controller) return;
      if (!W.fresh(forecast, Date.now()) && R.eligible(event, Date.now()))
        snapshot = await W.snapshot(station, root, signal);
      if (request !== controller) return;
      request = null;
      const now = Date.now();
      if (R.eligible(event, now)) {
        model.forecast = W.newest(now, forecast, snapshot, model.forecast);
        retryAt = now + (W.fresh(model.forecast, now) ? T.H : 15 * 60000);
      }
      refresh();
    }

    function calculate(now) {
      model.now = now;
      model.site = SiteProfile.create(model.place, SiteProfile.settings(model.place));
      model.status = W.fresh(model.forecast, now) ? 'fresh' :
        request ? 'loading' : model.forecast ? 'stale' : 'offline';
      return EventCalendar.derive({ events: [event] }, model.place, model.e, now, model)[0];
    }
    function render(now, status) {
      if (!model) return;
      const forecastAt = status.remaining[0].startsAt - horizon;
      if (now >= forecastAt && !request && now >= retryAt) load();
      current = calculate(now);
      const row = current;
      actions.hidden = !row?.peak;
      save.hidden = !row?.peak || !R.exportWindow(row, now);
      if (!row?.peak) {
        result.textContent = row?.reason === 'obstacle'
          ? 'Dein gespeicherter Horizont verdeckt das Ziel.'
          : 'Für diesen Ort gibt es keine weitere passende Beobachtungszeit.';
      } else {
        const { label } = EventCalendar.description(row, model.zone);
        const date = T.fmt(row.at, model.zone, { day: 'numeric', month: 'long', year: 'numeric' });
        const heading = row.blocked ? 'Nicht empfohlen' : row.recommended ? 'Beobachtungszeit' : 'Planungszeit';
        const points = model.forecast?.sources ? ' · ' + German.forecastSources(model.forecast) : '';
        const source = row.weather?.t != null
          ? `<p class="note">Wetterdaten von <a href="https://laufwetter.de/" rel="noreferrer">laufwetter.de</a> · DWD MOSMIX${EventView.esc(points)}</p>`
          : '';
        const clock = T.label(Math.round(row.at / 60000) * 60000, model.zone);
        result.innerHTML = `<div class="planTime">${heading} · ${date} · ${clock} Uhr</div>
          <p>${EventView.esc(label)}</p>${EventWeather.row(row, model, EventCalendar.advice)}${source}`;
      }
      const next = [forecastAt, retryAt, current?.at + 1, W.fresh(model.forecast, now) ? W.expires(model.forecast) + 1 : 0];
      if (status.state === 'ongoing') next.push(now + 60000);
      return Math.min(...next.filter((t) => t > now));
    }
    // The calendar may have used a station that is only in the live directory.
    // Never use a query parameter as a weather filename or silently show another city's plan.
    async function lookup(id) {
      actions.hidden = true;
      const placeholder = new Option('Ort auswählen', '', true, true);
      placeholder.disabled = true;
      select.add(placeholder);
      result.textContent = 'Wetterstation wird gesucht …';
      const controller = new AbortController();
      request = controller;
      const timeout = setTimeout(() => controller.abort(), 8000);
      let found;
      try {
        const list = await W.index(controller.signal);
        found = list.find((p) => Places.id(p) === id);
      } catch {
        // Keep the bundled stations available offline.
      } finally {
        clearTimeout(timeout);
      }
      if (request !== controller) return;
      request = null;
      if (found && R.eligible(event, Date.now())) {
        stations.push(found);
        allPlaces.push(found);
        select.add(new Option(found.title, id));
        choose(found);
        changeStation(found);
      } else result.textContent = 'Der geteilte Ort ist nicht verfügbar. Bitte wähle eine Station aus.';
      refresh();
    }
    const saved = Places.read('city', 'hamburg');
    if (requested && !initial) lookup(requested);
    else choose(initial || allPlaces.find((p) => Places.id(p) === saved) ||
      stations.find((p) => Places.id(p) === 'hamburg'));
    select.onchange = () => {
      if (!select.value) return;
      choose(allPlaces.find((p) => Places.id(p) === select.value));
      changeStation(model.place);
      refresh();
    };
    result.onclick = (e) => {
      const button = e.target.closest('.eventHours button');
      if (button) EventWeather.inspect(button);
    };
    map.onclick = (e) => {
      if (!R.eligible(event, Date.now(), current?.at)) {
        e.preventDefault();
        refresh();
      }
    };
    save.onclick = () => {
      const validate = () => {
        const now = Date.now();
        const row = calculate(now);
        // Do not silently substitute a different time for the one the visitor saw.
        if (row?.peak && row.at === current?.at && R.exportWindow(row, now)) return row;
        refresh();
        return null;
      };
      const row = validate();
      if (row) EventCalendar.openExport(row, model.zone, model.place.title, () => !!validate());
    };
    function destroy() {
      request?.abort();
      request = current = null;
      panel.remove();
    }
    return { render, destroy };
  }
  return { create };
})();
