globalThis.Laufwetter = (() => {
  const config = { base: 'https://laufwetter.de/api/points/', issueHours: 12, retrievalHours: 3, radiusKm: 50 };
  const H = NightTime.H;
  const fields = { N: [0, 100], Neff: [0, 100], RR1c: [0, 2000], TTT: [150, 350], FF: [0, 200] };
  const limits = Object.entries(fields);
  const request = { credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' };
  function check(ok) {
    if (!ok) throw new TypeError('Invalid forecast data');
  }
  const string = (s) => typeof s === 'string' && s.trim().length > 0 && s.length < 200;
  function utc(str) {
    check(typeof str === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(str));
    const t = Date.parse(str);
    check(Number.isFinite(t) && new Date(t).toISOString().slice(0, 19) === str.slice(0, 19));
    return t;
  }
  function parse(data, retrieved = Date.now()) {
    check(Places.valid(data) && [data.title, data.name, data.stationId, data.timezone].every(string));
    check(Number.isFinite(data.elevation) && data.elevation >= -500 && data.elevation <= 9000);
    check(/^(UTC|[A-Za-z_]+\/[\w+/-]+)$/.test(data.timezone));
    new Intl.DateTimeFormat('de', { timeZone: data.timezone });
    const issue = data.issueTime === undefined ? null : utc(data.issueTime);
    check(Array.isArray(data.timeseries) && Number.isFinite(retrieved));
    const rows = new Map();
    for (const row of data.timeseries) {
      const t = utc(row.time);
      check(t % H === 0);
      const values = {};
      for (const [k, [min, max]] of limits) {
        const v = row[k];
        if (v != null) {
          check(Number.isFinite(v) && v >= min && v <= max);
          values[k] = v;
        }
      }
      rows.set(t, values);
    }
    check(rows.size >= 2);
    const times = [...rows.keys()].sort((a, b) => a - b);
    const { title, stationId, name, timezone, lat, lon, elevation } = data;
    return {
      title,
      stationId,
      name,
      timezone,
      lat,
      lon,
      elevation,
      issue,
      retrieved,
      rows: new Map(times.map((t) => [t, rows.get(t)])),
      start: times[0],
      end: times.at(-1),
    };
  }
  function expires(f) {
    return (f.issue ?? f.retrieved) + H * (f.issue == null ? config.retrievalHours : config.issueHours);
  }
  function fresh(f, now) {
    if (!f) return false;
    const age = now - (f.issue ?? f.retrieved);
    return age >= 0 && now <= expires(f);
  }
  function slot(f, t) {
    return hour(f?.rows.get(t), f?.rows.get(t + H));
  }
  function hour(a, b) {
    if (!a || !b) return {};
    const field = ['N', 'Neff'].find((k) => a[k] != null && b[k] != null);
    return {
      field,
      cloud: field ? (a[field] + b[field]) / 2 : undefined,
      rain: b.RR1c,
      temperature: a.TTT != null ? a.TTT - 273.15 : undefined,
      wind: a.FF != null ? a.FF * 3.6 : undefined,
    };
  }
  // Select distinct DWD positions, not IDs. Several IDs can describe the
  // same position. An exact match needs just one range and no interpolation.
  function nearest(place, list) {
    const selected = [];
    for (const point of list) {
      const distance = Places.distance(place, point);
      if (distance > config.radiusKm || (selected.length === 3 && distance >= selected[2].distance))
        continue;
      if (distance < 0.001) return [{ point, distance, weight: 1 }];
      if (selected.some((s) => s.point.lat === point.lat && s.point.lon === point.lon)) continue;
      selected.push({ point, distance, weight: 1 / distance });
      selected.sort((a, b) => a.distance - b.distance);
      if (selected.length > 3) selected.pop();
    }
    const sum = selected.reduce((total, s) => total + s.weight, 0);
    for (const s of selected) s.weight /= sum;
    return selected;
  }
  // Blend the raw measurements per UTC instant and field. A missing value
  // contributes neither a zero nor its weight. Only then form hourly slots.
  function weightedRow(selected, t) {
    const row = {};
    for (const [field] of limits) {
      let sum = 0, total = 0;
      for (const { point, weight } of selected) {
        const value = point.rows.get(t)?.[field];
        if (value == null) continue;
        sum += weight * value;
        total += weight;
      }
      if (total) row[field] = sum / total;
    }
    return row;
  }
  function spatialSlot(place, forecasts, t) {
    const selected = nearest(place, forecasts);
    if (!selected.length) return;
    const value = hour(weightedRow(selected, t), weightedRow(selected, t + H));
    if (value.cloud != null && value.rain != null) return { ...value, timezone: selected[0].point.timezone };
  }
  function combine(place, forecasts) {
    const selected = nearest(place, forecasts);
    if (!selected.length) return;
    const first = selected[0].point;
    const times = new Set();
    for (const { point } of selected) {
      check(point.issue === first.issue);
      for (const t of point.rows.keys()) times.add(t);
    }
    const rows = new Map([...times].sort((a, b) => a - b).map((t) => [t, weightedRow(selected, t)]));
    const sources = selected.map(({ point, weight, distance }) => ({
      id: point.stationId, name: point.name, distance, weight,
    }));
    return {
      ...first, rows, sources, source: 'points',
      retrieved: Math.min(...selected.map(({ point }) => point.retrieved)),
      start: Math.min(...times), end: Math.max(...times),
    };
  }

  // Offsets and cached reports belong to one run only. Keep the point data
  // in memory. An interpolated forecast never occupies a named city's cache.
  let latest;
  function pointIndex(list, file) {
    check(Array.isArray(list) && list.length > 0);
    const issue = utc(list[0].issueTime);
    let size = 0;
    for (const p of list) {
      check(Places.valid(p) && string(p.id) && p.issueTime === list[0].issueTime);
      check(Number.isSafeInteger(p.offset) && p.offset >= 0 &&
        Number.isSafeInteger(p.length) && p.length > 0 && p.length <= 2 ** 20 &&
        Number.isSafeInteger(p.offset + p.length));
      size = Math.max(size, p.offset + p.length);
    }
    if (file) check(file.size === size);
    return { list, file, size, issue, loaded: Date.now(), cache: new Map() };
  }
  async function loadPoints(signal, reload) {
    if (!reload && latest && Date.now() >= latest.loaded &&
        Date.now() - latest.loaded < 300000 && fresh(latest, Date.now())) return latest;
    const url = new URL('index.json', config.base);
    const response = await fetch(url, { ...request, signal, cache: reload ? 'reload' : 'no-cache' });
    if (!response.ok || response.redirected || response.url !== url.href) throw new Error('Point index unavailable');
    const run = pointIndex(await response.json());
    signal?.throwIfAborted();
    latest = run;
    return run;
  }
  async function readPoint(run, point, signal) {
    const { offset, length } = point;
    if (run.cache.has(point)) return run.cache.get(point);
    let bytes;
    if (run.file) {
      bytes = await run.file.slice(offset, offset + length).arrayBuffer();
    } else {
      const url = new URL('points.bin', config.base);
      const range = offset + '-' + (offset + length - 1);
      const response = await fetch(url, {
        ...request, signal, cache: 'no-store', headers: { Range: 'bytes=' + range },
      });
      const header = response.headers.get('Content-Range');
      const size = response.headers.get('Content-Length');
      // Content-Range is not always exposed by CORS. A 200 can be the
      // entire archive (hundreds of MB). Cancel it before reading any bytes.
      if (response.status !== 206 || response.redirected || response.url !== url.href ||
          (header == null ? response.type !== 'cors' : header !== 'bytes ' + range + '/' + run.size) ||
          (size != null && Number(size) !== length)) {
        await response.body?.cancel();
        if (response.status === 200) return null;
        throw new Error('Unexpected forecast range');
      }
      bytes = await response.arrayBuffer();
    }
    signal?.throwIfAborted();
    check(bytes.byteLength === length);
    const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    check(data.stationId === point.id && data.issueTime === point.issueTime &&
      data.lat === point.lat && data.lon === point.lon);
    const f = parse({ ...data, title: data.name });
    if (run.cache.size >= 64) run.cache.delete(run.cache.keys().next().value);
    run.cache.set(point, f);
    return f;
  }
  async function pointForecasts(select, signal, archive) {
    // Probe the first range alone before parallel requests. A deployment
    // between index and range requests requires a completely new selection.
    for (let attempt = 0; attempt < 2; attempt++) {
      signal?.throwIfAborted();
      try {
        const run = archive || await loadPoints(signal, attempt > 0);
        if (!fresh(run, Date.now())) return [];
        const points = select(run.list);
        if (!points.length) return [];
        const first = await readPoint(run, points[0], signal);
        if (!first) return [];
        const reports = [first];
        for (let i = 1; i < points.length; i += 3) {
          const batch = await Promise.all(points.slice(i, i + 3).map((p) => readPoint(run, p, signal)));
          if (batch.includes(null)) return [];
          reports.push(...batch);
        }
        return reports;
      } catch (error) {
        if (archive || attempt || signal?.aborted) throw error;
      }
    }
  }
  // The catalogue disambiguates different DWD stations at identical coordinates.
  function selectAt(place, list) {
    if (!place.stationId) return nearest(place, list).map((s) => s.point);
    const point = list.find((p) => p.id === place.stationId);
    return point ? [point] : [];
  }
  async function importPoints(place, files) {
    const index = files.find((f) => f.name === 'index.json');
    const file = files.find((f) => f.name === 'points.bin');
    check(index && file && index.size <= 8 * 1024 * 1024);
    const archive = pointIndex(JSON.parse(await index.text()), file);
    const forecast = await forecastFor(place, null, archive);
    check(forecast && forecast.end > Date.now());
    return { archive, forecast };
  }
  async function forecastFor(place, signal, archive, cache = true) {
    const budget = AbortSignal.timeout(8000);
    const reports = await pointForecasts((list) => selectAt(place, list),
      signal ? AbortSignal.any([signal, budget]) : budget, archive);
    if (!reports.length) return;
    if (!place.stationId) return combine(place, reports);

    const forecast = { ...reports[0], title: place.title, source: 'points' };
    check(Places.distance(place, forecast) < 1);
    // Persist only the five validated fields of a named station. Interpolated
    // and imported forecasts must never overwrite a city's live cache.
    if (cache && !archive && !signal?.aborted && forecast.end > Date.now() &&
        newest(Date.now(), forecast, cached(place)) === forecast) {
      const { stationId, title, name, lat, lon, timezone, elevation, issue, rows, retrieved } = forecast;
      const data = {
        stationId, title, name, lat, lon, timezone, elevation, issueTime: new Date(issue).toISOString(),
        timeseries: Array.from(rows, ([time, row]) => ({ time: new Date(time).toISOString(), ...row })),
      };
      Places.save(key(place), { data, retrieved });
    }
    return forecast;
  }
  const key = (p) => 'point.' + p.stationId;
  function cached(p) {
    try {
      const { data, retrieved } = Places.read(key(p), {});
      if (data && Number.isFinite(retrieved)) return validated(p, data, retrieved);
    } catch {
      /* Discard damaged storage. */
    }
  }
  function validated(p, data, retrieved) {
    const forecast = parse(data, retrieved);
    check(forecast.title === p.title && (!p.stationId || forecast.stationId === p.stationId));
    check(Places.distance(p, forecast) < 1);
    return forecast;
  }
  // Classic local scripts also work from file://. Data are delivered only to
  // their own script element, so a delayed fallback cannot replace another city.
  function receive({ meta, retrieved, values }) {
    const script = document.currentScript;
    check(script && Number.isFinite(retrieved) && Array.isArray(values));
    const timeseries = values.map(([t, N, Neff, RR1c, TTT, FF]) => ({
      time: new Date(t).toISOString(),
      N,
      Neff,
      RR1c,
      TTT,
      FF,
    }));
    script.forecast = validated(script.place, { ...meta, timeseries }, retrieved);
  }
  function snapshot(p, root, signal) {
    const place = Catalog.find((c) => c.stationId === p.stationId);
    if (!place || signal.aborted) return Promise.resolve();
    return new Promise((resolve) => {
      const script = document.createElement('script');
      script.place = p;
      const done = () => {
        clearTimeout(timeout);
        signal.removeEventListener('abort', done);
        script.remove();
        resolve(script.forecast);
      };
      const timeout = setTimeout(done, 5000);
      signal.addEventListener('abort', done, { once: true });
      script.onload = script.onerror = done;
      script.src = root + 'weather/' + place.stationId + '.js?v=' + Math.floor(Date.now() / H);
      document.head.append(script);
    });
  }
  function newest(now, ...forecasts) {
    return forecasts
      .filter((f) => f && (f.issue ?? f.retrieved) <= now)
      .sort(
        (a, b) =>
          Number(fresh(b, now)) - Number(fresh(a, now)) ||
          (b.issue ?? b.retrieved) - (a.issue ?? a.retrieved),
      )[0];
  }
  return {
    config,
    forecastFor,
    nearest,
    spatialSlot,
    pointForecasts,
    importPoints,
    parse,
    expires,
    fresh,
    slot,
    cached,
    receive,
    snapshot,
    newest,
  };
})();
