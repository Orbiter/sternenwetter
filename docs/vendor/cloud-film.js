// Standalone cloud film. Loading the script does not touch the page or the network.
// CloudFilm.mount() requires the caller's display timeZone. For an existing map use
// createPlayer() or drawFrame() with transparent { at: epochMs, image: canvas } scans.
globalThis.CloudFilm = (function () {
  "use strict";

  const WIDTH = 464, HEIGHT = 288;
  const MINUTE = 60000, HISTORY = 120;
  const SCAN_MINUTES = 10, SCAN_MS = 550, END_PAUSE_MS = 1350;

  function crop(grid, lat, lon) {
    if (grid.crs !== "EPSG:3857" || !Number.isInteger(grid.tileSize) || grid.tileSize <= 0 ||
        !Number.isFinite(grid.pixelSize) || grid.pixelSize <= 0 ||
        Math.abs(lat) >= 85 || !Number.isFinite(lat + lon)) return null;
    const rad = Math.PI / 180;
    const cx = (6378137 * lon * rad - grid.bbox[0]) / grid.pixelSize;
    const cy = (grid.bbox[3] - 6378137 * Math.asinh(Math.tan(lat * rad))) / grid.pixelSize;
    const left = Math.round(cx - WIDTH / 2);
    const top = Math.round(cy - HEIGHT / 2);
    if (left < 0 || top < 0 || left + WIDTH > grid.width || top + HEIGHT > grid.height) return null;
    const size = grid.tileSize;
    const tiles = [];
    for (let x = Math.floor(left / size); x * size < left + WIDTH; x++) {
      for (let y = Math.floor(top / size); y * size < top + HEIGHT; y++) {
        tiles.push({ x, y, dx: x * size - left, dy: y * size - top });
      }
    }
    return { left, top, width: WIDTH, height: HEIGHT, tileSize: size, tiles,
      meters: grid.pixelSize * Math.cos(lat * rad) };
  }

  // Resolve root-relative tile templates on the data host, even for an embedded player.
  // A CORS fetch keeps the decoded PNG readable by the motion estimator.
  async function request(path, { baseUrl = location.href, signal }, allowMissing = false) {
    const url = new URL(path, baseUrl);
    if (url.origin !== new URL(baseUrl).origin) throw new Error("Unexpected cloud host");
    const response = await fetch(url, {
      signal, credentials: "omit", referrerPolicy: "no-referrer",
      cache: path.endsWith(".json") ? "no-cache" : "default"
    });
    if (allowMissing && response.status === 404) return null;
    if (!response.ok) throw new Error("HTTP " + response.status);
    return response;
  }

  async function layer(area, frame, options) {
    const canvas = document.createElement("canvas");
    const scale = frame ? 1 : 2;
    canvas.width = area.width * scale;
    canvas.height = area.height * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    await Promise.all(area.tiles.map(async ({ x, y, dx, dy }) => {
      const path = frame ? frame.tileUrl.replace("{x}", x).replace("{y}", y)
        : "/img/cloud-map/" + x + "-" + y + ".webp";
      const response = await request(path, options);
      const image = await createImageBitmap(await response.blob());
      try {
        options.signal?.throwIfAborted();
        if (frame && (image.width !== area.tileSize || image.height !== area.tileSize)) {
          throw new Error("Unexpected cloud tile size");
        }
        ctx.drawImage(image, dx, dy, area.tileSize, area.tileSize);
      } finally {
        image.close();
      }
    }));
    return canvas;
  }

  // Only complete observations supply motion and selectable stills.
  async function loadFrames(index, area, options = {}) {
    const gaps = new Set((index.gaps || []).map(Date.parse));
    const usable = index.frames.map(frame => ({ frame, at: Date.parse(frame.time) }))
      .filter(({ frame, at }) => Number.isFinite(at) && !gaps.has(at) &&
        !area.tiles.some(tile => frame.missingTiles.some(([x, y]) => tile.x === x && tile.y === y)));
    if (!usable.length) return [];
    const end = usable.at(-1).at;
    const recent = usable.filter(({ at }) => at >= end - HISTORY * MINUTE);
    const frames = await Promise.all(recent.map(async ({ frame, at }) => {
      try {
        return { at, image: await layer(area, frame, options) };
      } catch (error) {
        if (options.signal?.aborted) throw error;
        return null;
      }
    }));
    return frames.filter(Boolean);
  }

  // Search the entire ±80 px range on an 8 px grid, then refine only the
  // winning neighborhood at 2 px spacing. Both stages compare opacity only.
  function estimateMotion(first, second) {
    const limit = 80, coarse = 8, fine = 2;
    const still = { x: 0, y: 0 };
    if (Math.min(first.width, first.height) < 6 * coarse ||
        first.width !== second.width || first.height !== second.height) return still;
    const small = document.createElement("canvas");
    small.width = Math.floor(first.width / fine);
    small.height = Math.floor(first.height / fine);
    const ctx = small.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingQuality = "medium";
    function opacity(image, width, height, scale) {
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(image, 0, 0, width * scale, height * scale, 0, 0, width, height);
      const pixels = ctx.getImageData(0, 0, width, height).data;
      const alpha = new Uint8Array(width * height);
      for (let i = 0; i < alpha.length; i++) alpha[i] = pixels[4 * i + 3];
      return alpha;
    }

    function search(scale, center, radius, samples) {
      const width = Math.floor(first.width / scale), height = Math.floor(first.height / scale);
      const a = opacity(first, width, height, scale);
      const b = opacity(second, width, height, scale);
      // Limit work on large map mosaics. Compare the overlapping pixels
      // only, keeping at least half the image on each axis for small crops.
      const stride = Math.ceil(width * height / samples);
      const maxX = Math.min(limit / scale, Math.floor(width / 2));
      const maxY = Math.min(limit / scale, Math.floor(height / 2));
      function error(dx, dy, shifted = true) {
        const offset = shifted ? dy * width + dx : 0;
        const left = Math.max(0, -dx), top = Math.max(0, -dy);
        const right = width - Math.max(0, dx), bottom = height - Math.max(0, dy);
        let sum = 0, count = 0;
        // Stagger the samples so narrow edges cannot fall between entire
        // rows or columns of the grid when the map is zoomed out.
        for (let y = top; y < bottom; y++) {
          const end = y * width + right;
          for (let i = y * width + left + (y - top) % stride; i < end; i += stride) {
            sum += Math.abs(a[i] - b[i + offset]);
            count++;
          }
        }
        return sum / count;
      }

      const baseline = error(0, 0);
      if (!baseline) return still;
      // Favour short offsets without drowning out a small cloud on a large map.
      const penalty = Math.min(0.025, baseline / 1000) * scale;
      const threshold = scale === fine ? 0.9 : 1;
      let best = baseline * threshold;
      let shift = still;
      const cx = center.x / scale, cy = center.y / scale, r = radius / scale;
      for (let dy = Math.max(-maxY, cy - r); dy <= Math.min(maxY, cy + r); dy++) {
        for (let dx = Math.max(-maxX, cx - r); dx <= Math.min(maxX, cx + r); dx++) {
          const score = error(dx, dy) + penalty * Math.hypot(dx, dy);
          if (score >= best) continue;
          // Cropping away a cloud at an edge can look like motion. Require
          // improvement over both unshifted regions, >10% in the fine pass.
          if (score >= threshold * error(dx, dy, false) ||
              score >= threshold * error(-dx, -dy, false)) continue;
          best = score;
          shift = { x: dx * scale, y: dy * scale };
        }
      }
      return shift;
    }
    const rough = search(coarse, still, limit, 4000);
    return search(fine, rough, coarse - fine, 12000);
  }

  // Cache by both input images. A map can replace its next frame after a pan
  // or failed download. Never attach library state to a caller's observation.
  const motions = new WeakMap();
  function motionBetween(first, second) {
    if (!first?.image || !second?.image || !consecutive(first, second) ||
        first.image.width !== second.image.width || first.image.height !== second.image.height) return null;
    let motion = motions.get(first.image);
    if (motion?.next !== second.image) {
      try {
        motion = { next: second.image, ...estimateMotion(first.image, second.image) };
      } catch {
        // Some browsers restrict canvas readback. Drawing still works.
        motion = { next: second.image, x: 0, y: 0 };
      }
      motions.set(first.image, motion);
    }
    return motion;
  }

  // Both intervals sharing a scan use the same velocity there. Limit the
  // average to avoid overshoot, and stop on a reversal or an uncertain match.
  function velocity(a, b) {
    if (a * b <= 0) return 0;
    return Math.sign(a) * Math.min(Math.abs(a + b) / 2, 2 * Math.abs(a), 2 * Math.abs(b));
  }

  // Cubic Hermite interpolation per axis. Constant motion stays linear.
  function displacement(before, distance, after, t) {
    const start = velocity(before, distance), end = velocity(distance, after);
    return t * distance + t * (1 - t) * ((1 - t) * (start - distance) + t * (distance - end));
  }

  function interpolate(ctx, first, second, t, motion, before, after) {
    const { x, y } = motion;
    const { width, height } = first;
    const left = displacement(before.x, x, after.x, t);
    const top = displacement(before.y, y, after.y, t);
    // Both samples follow the same path and stay aligned by exactly (x, y).
    const a = { image: first, left, top };
    const b = { image: second, left: left - x, top: top - y };
    // Clip to fully covered pixels. Fractional clip edges would introduce
    // moving translucent seams even in a uniformly overcast sky.
    function clip(left, top, outside) {
      ctx.beginPath();
      if (outside) ctx.rect(0, 0, width, height);
      const x0 = Math.ceil(left), y0 = Math.ceil(top);
      ctx.rect(x0, y0, width + Math.floor(left) - x0, height + Math.floor(top) - y0);
      ctx.clip("evenodd");
    }

    function shifted({ image, left, top }) {
      ctx.save();
      clip(left, top, false);
      ctx.drawImage(image, left, top);
      ctx.restore();
    }

    // Where one shifted crop runs out, use the other scan at full strength.
    function draw(sample, other, weight) {
      ctx.globalAlpha = weight;
      if (!x && !y) {
        ctx.drawImage(sample.image, 0, 0);
        return;
      }
      shifted(sample);
      ctx.save();
      clip(sample.left, sample.top, true);
      shifted(other);
      if (x && y) {
        // The two uncovered corners have no shifted sample.
        clip(other.left, other.top, true);
        ctx.drawImage(sample.image, 0, 0);
      }
      ctx.restore();
    }
    ctx.save();
    // Add premultiplied colours and alpha with complementary weights.
    // Source-over would make even a stationary cloud pulse in opacity.
    ctx.globalCompositeOperation = "lighter";
    // A weak match has no motion to smooth. Fade at a constant rate.
    const weight = x || y ? t * t * (3 - 2 * t) : t;
    draw(a, b, 1 - weight);
    draw(b, a, weight);
    ctx.restore();
  }

  function consecutive(first, second) {
    return second && second.at - first.at === SCAN_MINUTES * MINUTE;
  }

  // Draw on a dedicated transparent canvas. Preserve real timestamps across
  // gaps and at the loop boundary, even when called without the built-in player.
  function drawFrame(ctx, first, second, minute = 0, { previous, following } = {}) {
    if (minute === SCAN_MINUTES && consecutive(first, second) && second.image) {
      return drawFrame(ctx, second);
    }
    const { width, height } = first.image;
    if (ctx.canvas.width !== width) ctx.canvas.width = width;
    if (ctx.canvas.height !== height) ctx.canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    const motion = minute > 0 && minute < SCAN_MINUTES && motionBetween(first, second);
    if (motion) {
      // At a gap or the end of the series use the local velocity on that side.
      const before = motionBetween(previous, first) ?? motion;
      const after = motionBetween(second, following) ?? motion;
      interpolate(ctx, first.image, second.image, minute / SCAN_MINUTES, motion, before, after);
      return first.at + minute * MINUTE;
    }
    ctx.drawImage(first.image, 0, 0);
    return first.at;
  }

  // The label layer stays sharp when the two raster layers are scaled to the viewport.
  function labels(map, area, places, title) {
    const canvas = map.querySelector(".cloud-labels");
    function draw() {
      const w = map.clientWidth, h = map.clientHeight;
      if (!w || !h) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      const ctx = canvas.getContext("2d");
      ctx.scale(ratio, ratio);
      const scale = Math.max(w / WIDTH, h / HEIGHT);
      const size = w < 500 ? 11 : 14;
      const ink = "#0b2031";
      const occupied = [];
      ctx.lineJoin = "round";
      ctx.textAlign = "center";
      ctx.fillStyle = "#fff";
      ctx.strokeStyle = ink;
      ctx.font = "bold " + size + "px sans-serif";
      const km = w < 420 ? 25 : 50;
      const length = km * 1000 / area.meters * scale;
      ctx.lineWidth = 3;
      ctx.strokeText(km + " km", 15 + length / 2, h - 21);
      ctx.fillText(km + " km", 15 + length / 2, h - 21);
      ctx.beginPath();
      ctx.moveTo(15, h - 19);
      ctx.lineTo(15, h - 14);
      ctx.lineTo(15 + length, h - 14);
      ctx.lineTo(15 + length, h - 19);
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.stroke();
      occupied.push([0, h - 43, 26 + length, h]);

      function marker(x, y, name, center) {
        ctx.font = "bold " + (center ? size + 2 : size) + "px sans-serif";
        const half = Math.min(w * 0.42, ctx.measureText(name).width / 2) + 10;
        const box = [x - half, y - 10, x + half, y + size + (center ? 26 : 15)];
        if (!center && (box[0] < 2 || box[2] > w - 2 || box[1] < 2 || box[3] > h - 2 ||
            occupied.some(([l, t, r, b]) => box[0] < r && box[2] > l && box[1] < b && box[3] > t))) {
          return;
        }
        occupied.push(box);
        ctx.fillStyle = center ? "#ff7039" : "#fff";
        ctx.strokeStyle = center ? "#fff" : ink;
        ctx.lineWidth = center ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.arc(x, y, center ? 7 : 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (center) {
          ctx.fillStyle = ink;
          ctx.beginPath();
          ctx.roundRect(x - half, y + 13, half * 2, size + 12, 5);
          ctx.fill();
        } else {
          ctx.lineWidth = 3;
          ctx.strokeText(name, x, y + size + 7);
        }
        ctx.fillStyle = "#fff";
        ctx.fillText(name, x, y + size + (center ? 20 : 7), half * 2 - 18);
      }
      const place = title.split(" (")[0];
      marker(w / 2, h / 2, place, true);
      for (const [name, x, y] of places) {
        const dx = (x - area.left - WIDTH / 2) * scale;
        const dy = (y - area.top - HEIGHT / 2) * scale;
        if (name === place || Math.abs(dx) >= w / 2 || Math.abs(dy) >= h / 2) continue;
        if (Math.hypot(dx, dy) < size * 4) continue;
        marker(w / 2 + dx, h / 2 + dy, name, false);
        if (occupied.length >= (w < 500 ? 7 : 14)) break;
      }
    }
    const observer = new ResizeObserver(draw);
    observer.observe(map);
    draw();
    return observer;
  }

  // This part has no knowledge of the map, the source of the scans or the controls.
  // For a detached map texture, pass the visible map element as viewport.
  function createPlayer(canvas, frames, {
    viewport = canvas, onFrame = () => {},
    autoplay = !matchMedia("(prefers-reduced-motion: reduce)").matches
  } = {}) {
    if (!frames.length || frames.some((frame, i) => !frame.image || !Number.isFinite(frame.at) ||
        (i && frame.at <= frames[i - 1].at))) {
      throw new TypeError("Expected complete cloud scans in chronological order");
    }
    const context = canvas.getContext("2d");
    let playing = frames.length > 1 && autoplay;
    let index = playing ? 0 : frames.length - 1, minute = 0, animation, started;
    let visible = false, destroyed = false;

    function show(i, offset = 0) {
      index = i;
      minute = offset;
      const at = drawFrame(context, frames[i], frames[i + 1], offset, {
        previous: frames[i - 1], following: frames[i + 2]
      });
      onFrame({ at, index, interpolated: at !== frames[i].at, playing });
    }

    function tick(now) {
      const elapsed = Math.max(0, now - started);
      const last = index === frames.length - 1;
      const duration = last ? END_PAUSE_MS : SCAN_MS;
      if (elapsed >= duration) {
        // Keep the cadence, but never race through missed observations after a stall.
        started = elapsed < duration + SCAN_MS / SCAN_MINUTES ? started + duration : now;
        show(last ? 0 : index + 1);
      } else if (consecutive(frames[index], frames[index + 1])) {
        const step = Math.floor(elapsed * SCAN_MINUTES / SCAN_MS);
        if (step !== minute) show(index, step);
      }
      if (playing) animation = requestAnimationFrame(tick);
    }

    function schedule() {
      cancelAnimationFrame(animation);
      if (!playing || !visible || document.hidden) return;
      started = performance.now() - minute * SCAN_MS / SCAN_MINUTES;
      animation = requestAnimationFrame(tick);
    }

    function pauseAt(i) {
      if (destroyed) return;
      playing = false;
      cancelAnimationFrame(animation);
      show(Math.max(0, Math.min(frames.length - 1, i)));
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    });
    observer.observe(viewport);
    document.addEventListener("visibilitychange", schedule);
    show(index);
    return {
      get playing() { return playing; },
      play() {
        if (destroyed || playing || frames.length < 2) return;
        playing = true;
        show(index);
        schedule();
      },
      pause() {
        pauseAt(minute > SCAN_MINUTES / 2 ? index + 1 : index);
      },
      step(direction) {
        pauseAt(minute && direction < 0 ? index : index + direction);
      },
      seek(at) {
        let nearest = 0;
        frames.forEach((frame, i) => {
          if (Math.abs(frame.at - at) < Math.abs(frames[nearest].at - at)) nearest = i;
        });
        pauseAt(nearest);
      },
      destroy() {
        destroyed = true;
        playing = false;
        cancelAnimationFrame(animation);
        observer.disconnect();
        document.removeEventListener("visibilitychange", schedule);
      }
    };
  }

  function controls(root, frames, clock, stamp) {
    const end = frames[frames.length - 1].at;
    const button = root.querySelector("button");
    const slider = root.querySelector("input");
    const time = root.querySelector("time");
    const timeline = root.querySelector(".cloud-timeline");
    const ticks = root.querySelector(".cloud-ticks");
    const offsets = ["−2 Std.", "−90 Min.", "−1 Std.", "−30 Min.", "Letztes Bild"];
    offsets.forEach((offset, i) => {
      const tick = document.createElement("span");
      tick.textContent = clock.format(end - (HISTORY - i * 30) * MINUTE);
      tick.appendChild(document.createElement("small")).textContent = offset;
      ticks.appendChild(tick);
    });

    if (frames.some((frame, i) => consecutive(frame, frames[i + 1]))) {
      root.querySelector(".cloud-credit").prepend("Aufnahmen alle 10 Min. · Zwischenbilder berechnet · ");
    }
    const player = createPlayer(root.querySelector(".cloud-layer"), frames, {
      viewport: root,
      onFrame({ at, interpolated, playing }) {
        time.dateTime = new Date(at).toISOString();
        time.textContent = stamp.format(at);
        time.toggleAttribute("data-interpolated", interpolated);
        slider.value = HISTORY - (end - at) / MINUTE;
        slider.setAttribute("aria-valuetext", time.textContent + (interpolated ? ", berechnetes Zwischenbild" : ", Aufnahme"));
        timeline.style.setProperty("--progress", (100 * slider.value / HISTORY) + "%");
        const label = playing ? "Animation anhalten" : "Animation abspielen";
        if (button.title !== label) {
          button.title = label;
          button.setAttribute("aria-label", label);
          button.classList.toggle("is-playing", playing);
        }
      }
    });

    // Include tick labels in the drag target. Keep the pointer when dragged past an end.
    function scrub(event) {
      const rect = ticks.getBoundingClientRect();
      const position = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      player.seek(end - (1 - position) * HISTORY * MINUTE);
    }
    timeline.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0 || slider.disabled) return;
      event.preventDefault();
      timeline.setPointerCapture(event.pointerId);
      if (event.pointerType === "mouse") slider.focus({ preventScroll: true });
      scrub(event);
    });
    timeline.addEventListener("pointermove", event => {
      if (timeline.hasPointerCapture(event.pointerId)) scrub(event);
    });
    slider.addEventListener("input", () => player.seek(end - (HISTORY - Number(slider.value)) * MINUTE));
    slider.addEventListener("keydown", event => {
      const direction = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
      if (!direction) return;
      event.preventDefault();
      player.step(direction);
    });
    button.addEventListener("click", () => player.playing ? player.pause() : player.play());
    button.disabled = slider.disabled = frames.length === 1;
    return player;
  }

  const mounts = new WeakMap();
  function mount(host, { title, lat, lon, timeZone, baseUrl = location.href }) {
    // Validate before replacing an existing film. An omitted Intl timeZone
    // would silently use the viewer's device settings.
    if (typeof timeZone !== "string" || !timeZone.trim()) {
      throw new TypeError("CloudFilm.mount requires a timeZone");
    }
    const time = { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" };
    const clock = new Intl.DateTimeFormat("de-DE", time);
    const stamp = new Intl.DateTimeFormat("de-DE", {
      ...time, day: "2-digit", month: "2-digit", year: "numeric", timeZoneName: "short"
    });
    mounts.get(host)?.destroy();
    const root = document.createElement("div");
    root.className = "lw-cloud-film is-loading";
    host.replaceChildren(root);
    const controller = new AbortController();
    const { signal } = controller;
    const options = { baseUrl, signal };
    let retry, resizeObserver, player;

    async function load(retries = 20) {
      const status = root.querySelector(".cloud-status");
      try {
        const response = await request("/clouds/latest.json", options, true);
        const index = await response?.json();
        if (signal.aborted) return;
        // The archive may still be filling on the first build.
        if (!index?.frames.length) {
          if (!retries) throw new Error("No cloud observations");
          status.textContent = "Noch keine Wolkenbilder verfügbar. Neuer Versuch in 15 Sekunden.";
          retry = setTimeout(() => {
            if (root.isConnected) load(retries - 1);
          }, 15000);
          return;
        }
        const area = crop(index.grid, lat, lon);
        if (!area) {
          root.hidden = true;
          return;
        }
        const [base, places, frames] = await Promise.all([
          layer(area, null, options),
          request("/img/cloud-map/places.json", options).then(r => r.json()),
          loadFrames(index, area, options)
        ]);
        if (signal.aborted) return;
        if (!frames.length) throw new Error("No images");
        const map = root.querySelector(".cloud-map");
        map.prepend(base);
        root.classList.remove("is-loading");
        resizeObserver = labels(map, area, places, title);
        player = controls(root, frames, clock, stamp);
        status.textContent = frames.length === 1 ? "Nur eine Aufnahme verfügbar." :
          frames.length < HISTORY / index.intervalMinutes + 1 || frames.at(-1).at !== Date.parse(index.latest) ?
            "Einzelne Aufnahmen fehlen. Der Film zeigt die verfügbaren Bilder." : "";
        status.hidden = !status.textContent;
      } catch {
        if (signal.aborted) return;
        root.classList.remove("is-loading");
        root.querySelector(".cloud-panel").hidden = true;
        status.textContent = "Zurzeit sind keine Wolkenbilder verfügbar.";
      }
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !signal.aborted) {
        observer.disconnect();
        load();
      }
    }, { rootMargin: "350px" });
    const instance = {
      get player() { return player; },
      destroy() {
        if (signal.aborted) return;
        controller.abort();
        clearTimeout(retry);
        observer.disconnect();
        resizeObserver?.disconnect();
        player?.destroy();
        root.remove();
        mounts.delete(host);
      }
    };
    mounts.set(host, instance);
    if (new URL(baseUrl).protocol === "file:") {
      root.textContent = "Für den Wolkenfilm die Seite über HTTP oder HTTPS öffnen.";
      return instance;
    }
    renderPanel(root, title);
    observer.observe(root);
    return instance;
  }

  function renderPanel(root, title) {
    const style = document.createElement("style");
    style.textContent = styles;
    root.innerHTML = [
      '<div class="cloud-heading"><h2></h2><time></time></div>',
      '<p class="cloud-status" role="status">Wolkenbilder werden geladen …</p>',
      '<div class="cloud-panel">',
      '<div class="cloud-map" role="img"><canvas class="cloud-layer" width="464" height="288"></canvas>',
      '<canvas class="cloud-labels"></canvas></div>',
      '<div class="cloud-controls"><button type="button"><span></span></button>',
      '<div class="cloud-timeline">',
      '<input type="range" min="0" max="120" step="1" aria-label="Zeitpunkt des Wolkenbildes">',
      '<div class="cloud-ticks" aria-hidden="true"></div></div></div>',
      '<div class="cloud-credit">Wolken aus <a href="https://opendata.dwd.de/weather/satellite/clouds/CTH/">DWD</a> und ',
      '<a href="https://user.eumetsat.int/catalogue/EO%3AEUM%3ADAT%3A0665">EUMETSAT</a> ',
      '(<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>)',
      ' · Karte aus <a href="https://www.naturalearthdata.com/">Natural Earth</a> und ',
      '<a href="https://www.geonames.org/">GeoNames</a> ',
      '(<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>)</div></div>'
    ].join("");
    root.prepend(style);
    root.querySelector("h2").textContent = "Wolken über " + title;
    root.querySelector(".cloud-map").setAttribute("aria-label", "Wolken über " + title + " und Umgebung");
  }

  // Scoped styles travel with the widget. Canvas-only use adds no markup or styles.
  const styles = `
.lw-cloud-film {
    container-type: inline-size;
    --accent: var(--cloud-accent, #85ecda);
    --panel: var(--cloud-panel, #132838);
    margin: 28px 0;
    line-height: 1.35;
    font-variant-numeric: tabular-nums;
}

.lw-cloud-film[hidden], .lw-cloud-film [hidden] { display: none; }

.lw-cloud-film *, .lw-cloud-film *::before { box-sizing: border-box; }

/* Keep the layout stable while the tiles load. */
.lw-cloud-film.is-loading { position: relative; }
.lw-cloud-film.is-loading .cloud-panel { visibility: hidden; }
.lw-cloud-film.is-loading .cloud-status {
    position: absolute;
    top: 50%;
    width: 100%;
    text-align: center;
}

.lw-cloud-film .cloud-heading {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: baseline;
    gap: 6px 16px;
    margin-bottom: 12px;
}

.lw-cloud-film .cloud-heading h2 {
    margin: 0;
    overflow-wrap: anywhere;
}

.lw-cloud-film .cloud-heading time {
    font-size: 17px;
    color: var(--cloud-time, inherit);
    font-weight: bold;
}

.lw-cloud-film .cloud-status {
    color: inherit;
    font-size: 14px;
}

.lw-cloud-film .cloud-map {
    position: relative;
    width: 100%;
    aspect-ratio: 2;
    max-height: 540px;
    overflow: hidden;
    border-radius: 9px 9px 0 0;
    background: var(--panel);
}

.lw-cloud-film .cloud-map canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
}

.lw-cloud-film .cloud-controls {
    display: flex;
    align-items: center;
    gap: 22px;
    background: var(--panel);
    padding: 10px 24px 12px 18px;
    border-radius: 0 0 9px 9px;
}

.lw-cloud-film .cloud-controls button {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    flex: none;
    background: var(--accent);
    padding: 0;
    border: 0;
    border-radius: 50%;
    cursor: pointer;
}

.lw-cloud-film .cloud-controls button:hover { background: #b7fff1; }
.lw-cloud-film .cloud-controls button:disabled { opacity: .5; cursor: default; }
.lw-cloud-film .cloud-controls button:focus-visible,
.lw-cloud-film .cloud-timeline input:focus-visible {
    outline: 2px solid #fff;
    outline-offset: 3px;
}

.lw-cloud-film .cloud-controls button span {
    display: block;
    margin-left: 4px;
    border: solid transparent;
    border-width: 9px 0 9px 15px;
    border-left-color: var(--panel);
}

.lw-cloud-film .cloud-controls .is-playing span {
    width: 14px;
    height: 16px;
    border: solid var(--panel);
    border-width: 0 5px;
    margin: 0;
}

.lw-cloud-film .cloud-timeline {
    flex: 1;
    min-width: 0;
    touch-action: none;
    user-select: none;
    cursor: pointer;
}

.lw-cloud-film .cloud-timeline input[type=range] {
    display: block;
    appearance: none;
    -webkit-appearance: none;
    width: 100%;
    height: 30px;
    margin: 0;
    background: linear-gradient(to right, var(--accent) var(--progress), #4a6374 var(--progress))
                center / calc(100% - 18px) 4px no-repeat;
    cursor: pointer;
    touch-action: none;
}

.lw-cloud-film .cloud-timeline input::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: var(--accent);
    border: 3px solid white;
    box-shadow: 0 1px 5px #06141f;
}

.lw-cloud-film .cloud-timeline input::-moz-range-thumb {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--accent);
    border: 3px solid white;
    box-shadow: 0 1px 5px #06141f;
}

.lw-cloud-film .cloud-ticks {
    display: flex;
    justify-content: space-between;
    margin: 0 9px;
    color: #f0f7fc;
    font-size: 14px;
    font-weight: bold;
}

.lw-cloud-film .cloud-ticks span {
    position: relative;
    width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    white-space: nowrap;
}

.lw-cloud-film .cloud-ticks span::before {
    content: "";
    position: absolute;
    top: -8px;
    width: 1px;
    height: 5px;
    background: #a4bbc8;
}

.lw-cloud-film .cloud-ticks span:first-child { align-items: flex-start; }
.lw-cloud-film .cloud-ticks span:last-child { align-items: flex-end; }

.lw-cloud-film .cloud-ticks small {
    color: #b4c9d6;
    font-size: 12px;
    font-weight: normal;
}

.lw-cloud-film .cloud-credit {
    font-size: 12px;
    margin-top: 8px;
    line-height: 1.6;
    color: inherit;
    opacity: .85;
}

.lw-cloud-film .cloud-credit a {
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 2px;
}

@container (max-width: 767px) {
    .lw-cloud-film .cloud-heading h2 { font-size: 24px; }
    .lw-cloud-film .cloud-heading time { font-size: 15px; }
    .lw-cloud-film .cloud-map { aspect-ratio: 1.45; }
    .lw-cloud-film .cloud-controls { gap: 8px; padding: 7px 9px 11px 11px; }
    .lw-cloud-film .cloud-ticks { font-size: 13px; }
    .lw-cloud-film .cloud-ticks small { font-size: 11px; }
    .lw-cloud-film .cloud-ticks span:nth-child(even) { display: none; }
    .lw-cloud-film .cloud-credit { font-size: 11px; }
}

@media print {
    .lw-cloud-film { display: none; }
}`;

  return Object.freeze({ mount, crop, loadFrames, estimateMotion, drawFrame, createPlayer });
})();
