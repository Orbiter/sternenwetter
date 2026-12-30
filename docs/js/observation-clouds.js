// Laufwetter publishes a regional Web Mercator grid, not global XYZ tiles.
// The scan time belongs to the image and is independent of the observation plan.
globalThis.ObservationClouds = (() => {
  const base = 'https://laufwetter.de/clouds/',
    rad = Math.PI / 180,
    earth = 6378137,
    minute = 60000,
    maxTiles = 12,
    interval = 10 * minute,
    history = 120 * minute,
    maxAge = 120 * minute;

  function region(grid, [[west, south], [east, north]]) {
    const { crs, origin, bbox, columns, rows, pixelSize, tileSize, width, height } = grid;
    const [left, bottom, right, top] = bbox;
    const span = tileSize * pixelSize;
    if (
      crs !== 'EPSG:3857' ||
      origin !== 'top-left' ||
      tileSize !== 512 ||
      !bbox.every(Number.isFinite) ||
      !Number.isFinite(pixelSize) ||
      pixelSize <= 0 ||
      !Number.isInteger(columns) ||
      !Number.isInteger(rows) ||
      width !== columns * tileSize ||
      height !== rows * tileSize ||
      right - left !== columns * span ||
      top - bottom !== rows * span
    )
      throw Error('Unbekanntes Wolkenraster');

    const x = (lon) => (earth * lon * rad - left) / span;
    const y = (lat) => (top - earth * Math.asinh(Math.tan(lat * rad))) / span;
    const x0 = Math.floor(x(west)),
      x1 = Math.ceil(x(east));
    const y0 = Math.floor(y(north)),
      y1 = Math.ceil(y(south));
    if (x1 <= 0 || y1 <= 0 || x0 >= columns || y0 >= rows)
      return { error: 'Dieser Kartenausschnitt liegt außerhalb des Wolkenbilds.' };
    // A blank area beyond the image boundary would look like clear sky.
    if (x0 < 0 || y0 < 0 || x1 > columns || y1 > rows || (x1 - x0) * (y1 - y0) > maxTiles)
      return { error: 'Für ein vollständiges Wolkenbild bitte näher heranzoomen.' };
    const corner = (i, j) => [
      (left + i * span) / earth / rad,
      Math.atan(Math.sinh((top - j * span) / earth)) / rad,
    ];
    const tiles = [];
    for (let i = x0; i < x1; i++)
      for (let j = y0; j < y1; j++)
        tiles.push({ x: i, y: j, dx: (i - x0) * tileSize, dy: (j - y0) * tileSize });
    return {
      tiles,
      tileSize,
      width: (x1 - x0) * tileSize,
      height: (y1 - y0) * tileSize,
      corners: [corner(x0, y0), corner(x1, y0), corner(x1, y1), corner(x0, y1)],
      project({ lat, lon }) {
        return {
          x: (x(lon) - x0) * tileSize,
          y: (y(lat) - y0) * tileSize,
          metres: pixelSize * Math.cos(lat * rad),
        };
      },
    };
  }

  // Preflight the timeline before any tiles are requested. The two-hour window
  // ends at the feed's last scan, even if this viewport is missing newer tiles.
  function series(index, area, now) {
    const gaps = new Set(index.gaps.map(Date.parse).filter((t) => t <= now));
    const scans = new Map();
    let end = 0;
    for (const entry of index.frames) {
      if (!entry || typeof entry.time !== 'string') continue;
      const { time, tileUrl, missingTiles } = entry;
      const at = Date.parse(time);
      if (!Number.isFinite(at) || at > now || at % interval) continue;
      const iso = new Date(at).toISOString();
      if (time !== iso.replace('.000Z', 'Z') && time !== iso) continue;
      end = Math.max(end, at);
      if (gaps.has(at) || !Array.isArray(missingTiles)) continue;
      if (
        missingTiles.some(
          (pair) => !Array.isArray(pair) || pair.length !== 2 || !pair.every(Number.isInteger),
        )
      )
        continue;
      if (missingTiles.some(([i, j]) => area.tiles.some(({ x, y }) => x === i && y === j))) continue;
      // Only request the documented path for this UTC scan, never arbitrary manifest URLs.
      const path = iso.slice(0, 10) + '/' + iso.slice(11, 16).replace(':', '') + 'Z/';
      if (tileUrl === '/clouds/' + path + '{x}/{y}.png') scans.set(at, { at, time, tileUrl, missingTiles });
    }
    const last = Date.parse(index.latest);
    if (last <= now && last % interval === 0) end = Math.max(end, last);
    const frames = [...scans.values()].filter((f) => f.at >= end - history).sort((a, b) => a.at - b.at);
    return { frames, end };
  }
  function fresh(frames, now) {
    const age = now - frames.at(-1)?.at;
    return age >= 0 && age <= maxAge;
  }

  async function get(url, signal) {
    const response = await fetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    });
    if (!response.ok) throw Error('HTTP ' + response.status);
    return response;
  }
  // Match the map renderer's lazy loading, including on file:// and nested pages.
  let library;
  function loadLibrary() {
    if (!library)
      library = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = document.body.dataset.root + 'vendor/cloud-film.js';
        function failed() {
          library = null;
          script.remove();
          reject(Error('Wolkenfilm fehlt'));
        }
        script.onload = () => globalThis.CloudFilm ? resolve() : failed();
        script.onerror = failed;
        document.head.append(script);
      });
    return library;
  }

  // Show the newest scan first, then load the rest immediately for playback.
  // Limit concurrent tile decodes and keep large views below 1 MP per stored scan.
  async function load(area, frames, signal) {
    const batch = Math.floor(maxTiles / area.tiles.length);
    const scans = [];
    for (let i = 0; i < frames.length; i += batch) {
      signal.throwIfAborted();
      const chunk = { frames: frames.slice(i, i + batch) };
      const deadline = AbortSignal.timeout(12000);
      let loaded;
      try {
        loaded = await CloudFilm.loadFrames(chunk, area, {
          baseUrl: base,
          signal: AbortSignal.any([signal, deadline]),
        });
      } catch (error) {
        if (deadline.aborted && !signal.aborted) continue;
        throw error;
      }
      signal.throwIfAborted();
      for (const scan of loaded) {
        if (area.tiles.length > 4) {
          const small = document.createElement('canvas');
          small.width = area.width / 2;
          small.height = area.height / 2;
          small.getContext('2d').drawImage(scan.image, 0, 0, small.width, small.height);
          scan.image.width = 0;
          scan.image = small;
        }
        scans.push(scan);
      }
    }
    return scans;
  }

  const $ = (id) => document.getElementById(id);
  const stale = 'Das letzte vollständige Wolkenbild ist älter als zwei Stunden.';
  function player(map, area, { frames, end }, status, position, selected) {
    const panel = $('obsCloudPlayer'),
      play = $('obsCloudPlay'),
      slider = $('obsCloudSlider'),
      last = $('obsCloudLatest'),
      time = $('obsCloudTime');
    const controller = new AbortController();
    const { signal } = controller;
    const canvas = document.createElement('canvas');
    let film, shown, current, zone, loading = false, failed = false, offline = false;
    // Keep the intended playback state across map moves, even during the first download.
    let pending = position ?? { playing: true };
    const newest = () => frames.at(-1);
    const offset = (at) => (at - frames[0].at) / minute;
    function track() {
      zone = selected().zone;
      const count = (newest().at - frames[0].at) / interval;
      const spacing = count % 4 === 0 ? count / 4 : count % 2 === 0 ? count / 2 : count;
      slider.max = Math.max(1, offset(newest().at));
      play.disabled = loading || !count;
      last.disabled = slider.disabled = !count;
      const ticks = $('obsCloudTicks'),
        gaps = $('obsCloudGaps');
      ticks.replaceChildren();
      gaps.replaceChildren();
      for (let n = 0; n <= count; n++) {
        const at = frames[0].at + n * interval;
        if (!frames.some((f) => f.at === at)) {
          const mark = document.createElement('span');
          mark.style.left = (100 * n) / count + '%';
          gaps.append(mark);
        }
        if (n === 0 || n % spacing === 0) {
          const label = document.createElement('span');
          // During the autumn clock change, put the UTC offset below the repeated hour.
          label.textContent = NightTime.label(at, zone).replace(' ', '\n');
          ticks.append(label);
        }
      }
    }
    // Draw the same ground radius around the selected marker as the sample.
    // The map stays north-up with zero pitch, so a screen circle follows zoom.
    function ring() {
      const { lat, lon } = selected().place;
      const span = (CloudComparison.radiusKm * 1000) / (earth * rad * Math.cos(lat * rad));
      const radius = map.project([lon + span, lat]).x - map.project([lon, lat]).x;
      const el = $('obsMap');
      el.classList.toggle(
        'cloudRing',
        !!shown && radius > 21 && radius < Math.hypot(el.clientWidth, el.clientHeight),
      );
      el.style.setProperty('--cloud-radius', radius + 'px');
    }
    function compare() {
      const context = selected();
      const { lat, lon } = context.place;
      const visible = map.getBounds().contains([lon, lat]);
      ring();
      CloudComparison.render(context, area, shown, visible);
    }
    function describe() {
      const notes = [];
      if (offline) notes.push('Aktualisierung fehlgeschlagen.');
      if (Date.now() - newest().at >= 60 * minute) notes.push('Letztes Bild mindestens eine Stunde alt.');
      if (newest().at < end) notes.push('Neuere Aufnahme unvollständig.');
      if (frames.length === 1) notes.push('Nur ein Bild verfügbar.');
      else if (failed || newest().at - frames[0].at > (frames.length - 1) * interval)
        notes.push('Fehlende Aufnahmen werden übersprungen.');
      panel.toggleAttribute('data-warning', !!notes.length);
      $('obsCloudRetry').hidden = !(failed || offline);
      if (loading) notes.unshift('Wolkenfilm wird geladen …');
      status(notes.join(' '));
    }
    function age() {
      $('obsCloudAge').textContent = current.interpolated
        ? 'Berechnetes Zwischenbild'
        : 'Aufnahme vor ' + Math.floor((Date.now() - shown.at) / minute) + ' Min.';
    }
    function showTime() {
      const { at, interpolated } = current;
      const stamp = (zone === 'UTC' ? '' : 'Ortszeit · ') + NightTime.zonedClock(at, zone, true);
      time.dateTime = new Date(at).toISOString();
      time.textContent = stamp;
      time.toggleAttribute('data-interpolated', interpolated);
      slider.value = offset(at);
      slider.setAttribute('aria-valuetext', stamp + (interpolated ? ', berechnetes Zwischenbild' : ', Aufnahme'));
    }
    function display(state) {
      current = state;
      // The library draws into the same transparent canvas for every map repaint.
      const source = map.getSource('clouds');
      if (source) {
        source.play();
        source.pause();
        map.triggerRepaint();
      } else {
        map.addSource('clouds', { type: 'canvas', canvas, coordinates: area.corners, animate: false });
        map.addLayer(
          {
            id: 'clouds',
            type: 'raster',
            source: 'clouds',
            paint: { 'raster-fade-duration': 0, 'raster-opacity': 0.92 },
          },
          'paths',
        );
      }
      showTime();
      age();
      const playing = state.playing;
      const label = playing ? 'Wolkenfilm anhalten' : 'Wolkenfilm abspielen';
      if (play.title !== label) {
        play.title = label;
        play.setAttribute('aria-label', label);
        play.innerHTML = icon(playing ? 'pause' : 'play');
      }
    }
    function start(scans, autoplay = false) {
      film?.destroy();
      track();
      // createPlayer works in UTC milliseconds. Only the standalone mount()
      // widget takes timeZone. Our own controls use the selected site's zone.
      film = CloudFilm.createPlayer(canvas, scans, {
        viewport: map.getContainer(),
        autoplay,
        onFrame(state) {
          // Keep the comparison tied to an original scan, never the blended canvas.
          if (!state.interpolated) {
            shown = scans[state.index];
            compare();
          }
          display(state);
        },
      });
      panel.hidden = false;
      describe();
    }
    function close(message = '') {
      controller.abort();
      film?.destroy();
      map.off('zoom', ring);
      $('obsMap').classList.remove('cloudRing');
      panel.hidden = true;
      panel.removeAttribute('data-warning');
      $('obsCloudRetry').hidden = !message;
      play.onclick = last.onclick = slider.oninput = slider.onkeydown = slider.onpointerdown = null;
      if (map.getLayer('clouds')) map.removeLayer('clouds');
      if (map.getSource('clouds')) map.removeSource('clouds');
      for (const f of frames) if (f.image) f.image.width = 0;
      canvas.width = 0;
      status(message);
    }
    async function loadHistory() {
      loading = true;
      play.disabled = true;
      describe();
      try {
        const older = await load(area, frames.slice(0, -1), signal);
        if (signal.aborted) return;
        if (!fresh(frames, Date.now())) return close(stale);
        failed ||= older.length !== frames.length - 1;
        frames = [...older, newest()];
        loading = false;
        const resume = pending.at != null;
        start(frames, pending.playing && !resume);
        if (resume) {
          film.seek(pending.at);
          if (pending.playing) film.play();
        } else if (pending.step) film.step(pending.step);
      } catch {
        if (signal.aborted) return;
        loading = false;
        failed = true;
        frames = [newest()];
        track();
        describe();
      } finally {
        // A single usable scan cannot play yet. Retry the original intent on refresh.
        if (frames.length > 1) pending = null;
      }
    }
    function playFromHere() {
      if (shown === newest()) film.seek(frames[0].at);
      film.play();
    }
    function seek(at) {
      if (loading) pending = { at, playing: false };
      else film.seek(at);
    }
    async function open() {
      status('Wolkenbild wird geladen …');
      try {
        while (fresh(frames, Date.now())) {
          const [scan] = await load(area, [newest()], signal);
          if (signal.aborted) return;
          if (!scan) {
            failed = true;
            frames.pop();
            continue;
          }
          if (!fresh([scan], Date.now())) break;
          frames[frames.length - 1] = scan;
          start([scan]);
          if (frames.length > 1) await loadHistory();
          return;
        }
        close(frames.length ? stale : 'Für diesen Ausschnitt konnte kein vollständiges Wolkenbild geladen werden.');
      } catch {
        if (!signal.aborted) close('Das Wolkenbild konnte nicht angezeigt werden.');
      }
    }
    play.onclick = () => film.playing ? film.pause() : playFromHere();
    last.onclick = () => seek(newest().at);
    slider.onpointerdown = () => {
      if (film.playing) film.pause();
    };
    slider.oninput = () => seek(frames[0].at + Number(slider.value) * minute);
    slider.onkeydown = (ev) => {
      const direction = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[ev.key];
      if (!direction && ev.key !== 'Home' && ev.key !== 'End') return;
      ev.preventDefault();
      if (ev.key === 'End') seek(newest().at);
      else if (ev.key === 'Home') seek(frames[0].at);
      else if (loading) pending = { step: direction, playing: false };
      else film.step(direction);
    };
    map.on('zoom', ring);
    open();
    return {
      position() {
        return pending ?? { at: shown !== newest() ? shown?.at : null, playing: film?.playing };
      },
      get incomplete() {
        return failed || signal.aborted;
      },
      update(error) {
        offline = error;
        if (!shown || signal.aborted) return;
        if (!fresh(frames, Date.now())) return close(stale);
        // A new pin or weather report can change the zone without changing any tiles.
        if (zone !== selected().zone) {
          track();
          showTime();
        }
        age();
        describe();
        compare();
      },
      close,
    };
  }
  function create(map, status, selected) {
    let index,
      task,
      film,
      key,
      offline = false,
      nextCheck = 0;
    const retry = $('obsCloudRetry');
    function clear() {
      film?.close();
      film = key = null;
      retry.hidden = true;
    }
    function unavailable(message, canRetry = true) {
      clear();
      retry.hidden = !canRetry;
      status(message);
    }
    function render(refreshed) {
      if (!index) return;
      const area = region(index.grid, map.getBounds().toArray());
      if (area.error) return unavailable(area.error, false);
      const data = series(index, area, Date.now());
      if (!data.frames.length)
        return unavailable(
          index.frames.length
            ? 'Für diesen Ausschnitt fehlt ein vollständiges Wolkenbild.'
            : 'Noch keine Wolkenbilder verfügbar.',
        );
      if (!fresh(data.frames, Date.now())) return unavailable(stale);
      const next = JSON.stringify([area.corners, data.end, data.frames.map((f) => f.at)]);
      if (key !== next || (refreshed && film?.incomplete)) {
        const position = film?.position();
        clear();
        key = next;
        film = player(map, area, data, status, position, selected);
      }
      film.update(offline);
    }
    async function update() {
      try {
        // The app calls update on resume and at minute intervals. A failed
        // refresh may retain the last *fresh* sequence for this viewport.
        const now = Date.now();
        if ((now >= nextCheck || now < nextCheck - interval) && !task) {
          film?.update(offline);
          if (!index) status('Wolkenbild wird geladen …');
          task = new AbortController();
          const { signal } = task;
          try {
            const [response] = await Promise.all([get(base + 'latest.json', signal), loadLibrary()]);
            const data = await response.json();
            if (signal.aborted) return;
            if (!Array.isArray(data?.frames) || !Array.isArray(data.gaps)) throw Error('Wolkenindex');
            index = data;
            offline = false;
          } catch {
            if (signal.aborted) return;
            offline = true;
          }
          task = null;
          nextCheck = Date.now() + (offline || !index.frames.length ? minute : interval);
          if (!index) return unavailable('Wolkenbilder derzeit nicht verfügbar.');
          return render(!offline);
        }
        render();
      } catch {
        unavailable('Wolkenbilder derzeit nicht verfügbar.');
      }
    }
    retry.onclick = () => {
      clear();
      nextCheck = 0;
      index = null;
      update();
    };
    map.on('moveend', update);
    return {
      update,
      close() {
        map.off('moveend', update);
        task?.abort();
        retry.onclick = null;
        clear();
      },
    };
  }
  return { create, region, series, fresh };
})();
