// Laufwetter publishes a regional Web Mercator grid, not global XYZ tiles.
// The scan time belongs to the image and is independent of the observation plan.
globalThis.ObservationClouds = (() => {
  const base = 'https://laufwetter.de/clouds/',
    rad = Math.PI / 180,
    earth = 6378137,
    minute = 60000,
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
    if (x0 < 0 || y0 < 0 || x1 > columns || y1 > rows || (x1 - x0) * (y1 - y0) > 12)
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

  // The two-hour playback window ends at the feed's last scan. Only the newest
  // usable scan is checked against the wall clock, including after a download fails.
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
      if (tileUrl === '/clouds/' + path + '{x}/{y}.png') scans.set(at, { at, url: base + path });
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
  async function mosaic(area, frame, signal) {
    const canvas = document.createElement('canvas');
    // Keep at most one megapixel per cached frame even on a wide regional view.
    const scale = area.tiles.length > 4 ? 0.5 : 1;
    canvas.width = area.width * scale;
    canvas.height = area.height * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    await Promise.all(
      area.tiles.map(async ({ x, y, dx, dy }) => {
        const response = await get(frame.url + x + '/' + y + '.png', signal);
        const image = await createImageBitmap(await response.blob());
        try {
          signal.throwIfAborted();
          if (image.width !== area.tileSize || image.height !== area.tileSize) throw Error('Kachelgröße');
          ctx.drawImage(image, dx, dy);
        } finally {
          image.close();
        }
      }),
    );
    return canvas;
  }

  // Keep the map source and its texture in place while the film advances.
  function paint(map, area, image) {
    const source = map.getSource('clouds');
    const canvas = source ? source.getCanvas() : document.createElement('canvas');
    if (!source) {
      canvas.width = image.width;
      canvas.height = image.height;
    }
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0);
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
  }
  const $ = (id) => document.getElementById(id);
  const zone = 'Europe/Berlin';
  function player(map, area, { frames, end }, status, position, selected) {
    const panel = $('obsCloudPlayer'),
      play = $('obsCloudPlay'),
      slider = $('obsCloudSlider'),
      last = $('obsCloudLatest'),
      time = $('obsCloudTime');
    let shown,
      request,
      timer,
      playing = false,
      failed = false,
      offline = false,
      visible = true;
    const newest = () => frames.at(-1);
    const step = (at) => (at - frames[0].at) / interval;
    function track() {
      const count = step(newest().at);
      const spacing = count % 4 === 0 ? count / 4 : count % 2 === 0 ? count / 2 : count;
      slider.max = Math.max(1, count);
      play.disabled = last.disabled = slider.disabled = !count;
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
          label.textContent = NightTime.clock(at, zone);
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
      if (!shown) return;
      const now = Date.now();
      const age = Math.floor((now - shown.at) / minute);
      const stamp = NightTime.fmt(shown.at, zone, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short',
      });
      time.dateTime = new Date(shown.at).toISOString();
      time.textContent = stamp;
      $('obsCloudAge').textContent = 'Scanbeginn vor ' + age + ' Min.';
      slider.value = step(shown.at);
      slider.setAttribute('aria-valuetext', stamp);
      const notes = [];
      if (offline) notes.push('Aktualisierung fehlgeschlagen.');
      if (now - newest().at >= 60 * minute) notes.push('Letztes Bild mindestens eine Stunde alt.');
      if (newest().at < end) notes.push('Neuere Aufnahme unvollständig.');
      if (frames.length === 1) notes.push('Nur ein Bild verfügbar.');
      else if (failed || step(newest().at) + 1 > frames.length)
        notes.push('Fehlende Aufnahmen werden übersprungen.');
      panel.toggleAttribute('data-warning', !!notes.length);
      $('obsCloudRetry').hidden = !(failed || offline);
      status(notes.join(' '));
      compare();
    }
    function playback(run) {
      playing = run;
      clearTimeout(timer);
      play.title = playing ? 'Wolkenfilm anhalten' : 'Wolkenfilm abspielen';
      play.setAttribute('aria-label', play.title);
      play.innerHTML = icon(playing ? 'pause' : 'play');
    }
    function pause() {
      playback(false);
      request?.abort();
      request = null;
      describe();
    }
    function schedule() {
      clearTimeout(timer);
      if (!playing || document.hidden || !visible || request) return;
      timer = setTimeout(advance, shown === newest() ? 1500 : 550);
    }
    function advance() {
      const next = (frames.indexOf(shown) + 1) % frames.length;
      show(next, 1);
    }
    function unavailable(message) {
      playback(false);
      request?.abort();
      request = null;
      shown = null;
      $('obsMap').classList.remove('cloudRing');
      panel.hidden = true;
      panel.removeAttribute('data-warning');
      $('obsCloudRetry').hidden = false;
      if (map.getLayer('clouds')) map.removeLayer('clouds');
      if (map.getSource('clouds')) map.removeSource('clouds');
      status(message);
    }
    async function show(i, direction = -1, restore) {
      request?.abort();
      while (fresh(frames, Date.now())) {
        request = new AbortController();
        const { signal } = request;
        const frame = frames[i];
        try {
          if (!frame.image) {
            const image = await mosaic(area, frame, signal);
            if (signal.aborted) return;
            frame.image = image;
          }
        } catch {
          if (signal.aborted) return;
          request.abort(); // Cancel sibling tile downloads for this scan.
          // Never combine scans to fill a missing tile. Drop this timestamp only.
          failed = true;
          frames.splice(i, 1);
          if (!frames.length) break;
          track();
          if (frames.length === 1) playback(false);
          i = direction > 0 ? i % frames.length : Math.max(0, i - 1);
          continue;
        }
        if (!fresh(frames, Date.now())) break;
        // Validate the newest complete scan first, even when resuming history
        // after a pan. Only display the requested time if it still exists.
        if (restore) {
          const previous = frames.findIndex((f) => f.at === restore.at);
          if (restore.playing && frames.length > 1) playback(true);
          restore = null;
          if (previous >= 0 && previous !== i) {
            i = previous;
            continue;
          }
        }
        request = null;
        try {
          paint(map, area, frame.image);
        } catch {
          return unavailable('Das Wolkenbild konnte nicht angezeigt werden.');
        }
        shown = frame;
        panel.hidden = false;
        describe();
        schedule();
        return;
      }
      unavailable(
        frames.length
          ? 'Das letzte vollständige Wolkenbild ist älter als zwei Stunden.'
          : 'Für diesen Ausschnitt konnte kein vollständiges Wolkenbild geladen werden.',
      );
    }
    function seek(i) {
      playback(false);
      const direction = i > frames.indexOf(shown) ? 1 : -1;
      show(Math.min(frames.length - 1, Math.max(0, i)), direction);
    }
    play.onclick = () => {
      if (playing) {
        pause();
      } else {
        playback(true);
        advance();
      }
    };
    last.onclick = () => seek(frames.length - 1);
    slider.onpointerdown = pause;
    slider.oninput = () => {
      const distance = (f) => Math.abs(step(f.at) - Number(slider.value));
      const nearest = frames.reduce((a, b) => (distance(a) <= distance(b) ? a : b));
      seek(frames.indexOf(nearest));
    };
    slider.onkeydown = (ev) => {
      const direction = {
        ArrowLeft: -1,
        ArrowDown: -1,
        ArrowRight: 1,
        ArrowUp: 1,
        Home: -frames.length,
        End: frames.length,
      }[ev.key];
      if (!direction) return;
      ev.preventDefault();
      seek(frames.indexOf(shown) + direction);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    });
    observer.observe($('obsMap'));
    map.on('zoom', ring);
    document.addEventListener('visibilitychange', schedule);
    track();
    status('Wolkenbild wird geladen …');
    show(frames.length - 1, -1, position);
    return {
      position() {
        return { at: shown !== newest() ? shown?.at : null, playing };
      },
      get incomplete() {
        return failed || !frames.length;
      },
      update(error) {
        offline = error;
        if (shown && !fresh(frames, Date.now()))
          unavailable('Das letzte vollständige Wolkenbild ist älter als zwei Stunden.');
        else if (!request) describe();
        else if (shown) compare();
      },
      close() {
        observer.disconnect();
        map.off('zoom', ring);
        document.removeEventListener('visibilitychange', schedule);
        unavailable('');
        $('obsCloudRetry').hidden = true;
        play.onclick = last.onclick = slider.oninput = slider.onkeydown = slider.onpointerdown = null;
        for (const f of frames) if (f.image) f.image.width = 0;
      },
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
      if (!fresh(data.frames, Date.now()))
        return unavailable('Das letzte vollständige Wolkenbild ist älter als zwei Stunden.');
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
            const response = await get(base + 'latest.json', signal);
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
