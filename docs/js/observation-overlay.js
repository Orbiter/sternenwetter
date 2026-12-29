// Connect the selected time and station forecasts to the geographic layer.
// Retain terrain samples while scrubbing. Never paint a late result on a newer view.
globalThis.ObservationOverlay = (() => {
  const H = NightTime.H,
    $ = (id) => document.getElementById(id);
  function create(model, map, report, initialMode) {
    let area, task, last, key, result, mode;
    const layers = [...document.querySelectorAll('#obsMapBox [data-layer]')];
    function status(text) {
      const el = $('obsHeatStatus');
      if (el.textContent !== text) el.textContent = text;
    }
    function legend(kind) {
      const el = $('obsLegend');
      el.hidden = !kind;
      if (!kind) return;
      el.dataset.mode = kind;
      $('obsPoor').textContent = kind === 'light' ? 'Aufgehellt' : 'Ungünstig';
      $('obsGood').textContent = kind === 'light' ? 'Dunkel' : 'Gut';
    }
    function select(next) {
      if (mode === 'clouds') map.clouds(null);
      mode = next;
      $('obsCloudCredits').hidden = mode !== 'clouds';
      if (mode === 'clouds') {
        task?.abort();
        key = result = null;
        map.heat(null);
        legend(null);
        status('Wolkenbild wird geladen …');
      }
      for (const b of layers) b.setAttribute('aria-pressed', String(b.dataset.layer === mode));
      if (last) update(...last);
    }
    for (const b of layers) b.onclick = () => select(b.dataset.layer);
    select(initialMode);
    async function forecasts(data, at, signal) {
      const t = Math.floor(at / H) * H,
        f = model.forecast,
        slots = new Map();
      if (
        at < model.now ||
        at >= model.now + 14 * 24 * H ||
        (Laufwetter.fresh(f, model.now) && t + H > f.end)
      )
        return slots;
      // Cap station traffic even in dense urban areas. No interpolation across
      // unknown stations, missing values or forecast boundaries.
      const queue = data.stations.slice(0, 12);
      const worker = async () => {
        while (queue.length) {
          signal.throwIfAborted();
          const station = queue.shift();
          const forecast =
            station.url === model.station.url && model.status !== 'far' ? f : await report(station);
          if (!Laufwetter.fresh(forecast, model.now) || t < forecast.start || t + H > forecast.end)
            continue;
          const slot = Laufwetter.slot(forecast, t);
          if (slot.cloud != null && slot.rain != null) slots.set(station.url, slot);
        }
      };
      await Promise.all(Array.from({ length: 3 }, worker));
      return slots;
    }
    async function draw(view, q, signal) {
      const data = await area.samples;
      signal.throwIfAborted();
      const light = mode === 'light';
      const weather = light ? new Map() : await forecasts(data, q.at, signal);
      signal.throwIfAborted();
      const heat = await ObservationHeat.assess(data, view, q, weather, mode, signal);
      signal.throwIfAborted();
      if (!heat.available && !heat.provisional) {
        status('Kartendaten fehlen. Unter „So liest du die Karte“ kannst du sie erneut laden.');
        return;
      }
      result = { data, ...heat };
      map.heat({ pixels: heat.pixels, size: data.size, corners: data.corners });
      legend(light ? 'light' : heat.available ? 'quality' : 'plan');
      const plan =
        q.weather.reason === 'outside'
          ? 'Außerhalb der Vorhersage · Planung ohne Wetter'
          : 'Wetter noch offen · Nur Sicht und Gelände';
      const noSites = !heat.scores.some((item) => ObservationHeat.suitable(item.score));
      const sources = 'Wetter von ' + weather.size + (weather.size === 1 ? ' Station' : ' Stationen');
      status(
        light
          ? 'Künstliche Himmelshelligkeit · Atlas 2025'
          : q.reason === 'past'
            ? 'Dieser Zeitpunkt liegt in der Vergangenheit.'
            : !heat.available
              ? plan
              : heat.provisional
                ? 'Blau und Violett zeigen Bereiche ohne Wetterprognose.'
                : noSites
                  ? 'Im gesamten Umkreis ungünstig · ' + sources
                  : sources + ' · Tippe auf einen Platz.',
      );
      $('obsSearch').disabled = false;
    }
    function update(view, q, center, tiles) {
      last = [view, q, center, tiles];
      // Satellite scans follow the viewport and wall clock, independently of the plan.
      if (mode === 'clouds') {
        $('obsSearch').disabled = !tiles;
        map.clouds(status);
        return;
      }
      const next = JSON.stringify([
        mode,
        view.radius,
        center.lat,
        center.lon,
        view.e.target,
        view.e.kind,
        q.at,
        q.reason === 'past',
        view.limits,
        view.onlyFree,
        view.reserve,
        view.clearOnly,
        model.status,
        model.forecast?.retrieved,
        model.now,
      ]);
      if (key === next && area?.tiles === tiles) return;
      key = next;
      task?.abort();
      result = null;
      $('obsSearch').disabled = true;
      map.heat(null);
      legend(null);
      if (Math.abs(center.lat) > 84) {
        status('Die Karte reicht nur bis 84° Breite. Die Berechnung am Platz bleibt verfügbar.');
        return;
      }
      if (!tiles) {
        area?.controller.abort();
        area = null;
        status('Licht und Gelände werden geladen …');
        return;
      }
      if (!area || area.tiles !== tiles || area.center !== center || area.radius !== view.radius) {
        area?.controller.abort();
        const controller = new AbortController();
        const samples = ObservationHeat.samples(center, view.radius, tiles, model.list, controller.signal);
        samples.catch(() => {}); // The view can close before the first draw.
        area = { tiles, center, radius: view.radius, controller, samples };
      }
      if (mode === 'off') {
        status('Tippe auf die Karte, um einen Platz zu prüfen.');
        $('obsSearch').disabled = false;
        return;
      }
      status(mode === 'light' ? 'Himmelshelligkeit wird berechnet …' : 'Sicht und Wetter werden geprüft …');
      task = new AbortController();
      const { signal } = task;
      task.done = new Promise((resolve) => setTimeout(resolve, 80))
        .then(() => {
          if (!signal.aborted) return draw(view, q, signal);
        })
        .catch((err) => {
          if (!signal.aborted) {
            console.error(err);
            status('Die Heatmap konnte nicht berechnet werden.');
          }
        });
    }
    return {
      update,
      showingClouds: () => mode === 'clouds',
      refreshClouds() {
        if (mode === 'clouds') select(mode);
      },
      async quality() {
        if (mode !== 'quality') select('quality');
        const current = task;
        await current?.done;
        return current === task && !current?.signal.aborted ? result : null;
      },
      close() {
        task?.abort();
        area?.controller.abort();
        for (const b of layers) b.onclick = null;
      },
    };
  }
  return { create };
})();
