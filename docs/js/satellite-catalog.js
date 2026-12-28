// The index joins identities only by catalog number. Every orbit retains its own source and epoch.
globalThis.SatelliteCatalog = (() => {
  const S = SatelliteSources,
    H = 3600000;
  const canonical = (s) =>
    s
      .toUpperCase()
      .replace(/^NORAD\s*/, '')
      .replace(/[^A-Z0-9]/g, '')
      .replace(/\d+/g, (m) => m.replace(/^0+(?=\d)/, ''));
  const objectTypes = { 'R/B': 'Raketenstufe', DEB: 'Trümmerteil', PAY: 'Satellit', UNK: 'Typ ungeklärt' };
  function merge(index, row, key, retrieved) {
    let obj = index.get(row.id);
    if (!obj) {
      obj = { id: row.id, name: row.name, names: [], keys: [], orbits: [], intl: row.intl };
      index.set(row.id, obj);
    }
    if (row.intl && obj.intl && row.intl !== obj.intl) obj.conflict = true;
    obj.intl ||= row.intl;
    if (!obj.keys.includes(key)) obj.keys.push(key);
    for (const name of [row.name, row.alias, ...(row.id === '7530' ? ['AO-07', 'OSCAR 7'] : [])]) {
      if (name && !obj.names.includes(name)) obj.names.push(name);
    }
    if (row.orbit) obj.orbits.push({ ...row, key, retrieved });
    else obj.meta = row;
    if (row.type || obj.name.startsWith('NORAD ')) obj.name = row.name;
    obj.type =
      row.type ||
      obj.type ||
      (/\bR\/B\b/i.test(row.name) ? 'R/B' : /\bDEB\b/.test(row.name) ? 'DEB' : undefined);
    obj.search = obj.names.concat(obj.intl, obj.id).map(canonical).join(' ');
    return obj;
  }
  function matcher(q) {
    if (!q) return () => true;
    const token = canonical(q),
      id = S.id(q.trim().replace(/^NORAD\s*/i, ''));
    if (/^\d{4}-\d{3}[a-z]{0,3}$/i.test(q)) return (o) => o.intl.startsWith(q.toUpperCase());
    return id ? (o) => o.id === id : (o) => !!token && o.search.includes(token);
  }
  const matches = (o, q) => matcher(q)(o);
  function inGroup(obj, key) {
    if (!key || obj.keys.includes(key)) return true;
    if (key === 'amateur')
      return (
        obj.keys.includes('amsat') ||
        obj.keys.includes('tle') ||
        obj.orbits.some((r) => r.alias) ||
        obj.names.some((name) => /^AO-\d+$/i.test(name))
      );
    if (key === 'starlink' || key === 'oneweb')
      return obj.names.some((name) => name.toLowerCase().startsWith(key + '-'));
    if (key === 'stations') return ['25544', '48274'].includes(obj.id);
    return false;
  }
  function choose(obj, now, start = now) {
    const meta = obj.meta;
    if (meta?.decay) return { reason: 'Wiedereintritt am ' + meta.decay };
    if (meta?.path === 'DOC' || obj.name.includes('DOCKED'))
      return {
        reason:
          'Angedockt' + (S.id(meta?.center) ? ' an NORAD ' + meta.center : '') + ' · keine eigene Passage',
      };
    if (meta && (meta.center !== 'EA' || meta.path !== 'ORB'))
      return { reason: 'Keine eigenständige Erdumlaufbahn' };
    if (obj.conflict) return { reason: 'Widersprüchliche Startkennungen' };
    if (!obj.orbits.length)
      return { reason: meta?.data === 'NEA' ? 'Keine öffentliche Bahn' : 'Noch keine Bahn geladen' };
    const eligible = [];
    let future = false;
    for (const r of obj.orbits) {
      if (r.epoch > now + H) {
        future = true;
        continue;
      }
      const fresh =
        now - Date.parse(meta?.launch) < 7 * 24 * H ||
        Math.abs(r.orbit.MEAN_MOTION_DOT) > 0.01 ||
        Math.abs(r.orbit.BSTAR) > 0.01;
      const iss = obj.id === '25544',
        age = (fresh && !iss ? 24 : 72) * H;
      const finish = r.epoch + (iss ? 168 * H : age);
      if (now - r.epoch <= age && start < finish) eligible.push({ ...r, finish });
    }
    if (!eligible.length)
      return { reason: future ? 'Bahnepoche in der Zukunft' : 'Bahn für diesen Zeitraum zu alt' };
    const direct = (r) => r.key !== 'tle' && r.key !== 'amsat' && !r.key.startsWith('file-');
    eligible.sort((a, b) => b.epoch - a.epoch || b.retrieved - a.retrieved);
    const best = eligible.find((r) => eligible[0].epoch - r.epoch <= 60000 && direct(r)) || eligible[0];
    for (const row of eligible) {
      const a = best.orbit,
        b = row.orbit;
      if (
        Math.abs(row.epoch - best.epoch) < H &&
        (Math.abs(a.INCLINATION - b.INCLINATION) > 2 ||
          Math.abs(a.MEAN_MOTION - b.MEAN_MOTION) > 0.1 ||
          Math.abs(a.ECCENTRICITY - b.ECCENTRICITY) > 0.02)
      )
        return { reason: 'Widersprüchliche Bahnen' };
    }
    return best;
  }
  function event(obj, chosen) {
    const at = new Date(chosen.epoch).toISOString();
    return {
      kind: 'satellite',
      id: 'satellite-' + obj.id,
      norad: obj.id,
      target: obj.name,
      at,
      updated: at,
      retrieved: new Date(chosen.retrieved).toISOString(),
      orbit: chosen.orbit,
      finish: chosen.finish,
      sources: [chosen.key],
      bright: obj.keys.includes('visual'),
      type: objectTypes[obj.type],
      stationary:
        Math.abs(chosen.orbit.MEAN_MOTION - 1.0027) < 0.005 &&
        chosen.orbit.INCLINATION < 1 &&
        chosen.orbit.ECCENTRICITY < 0.005,
    };
  }
  // Store raw snapshots in a single transaction. Parse again on restore to apply current validation rules.
  function storage() {
    let db,
      session = false;
    async function use(action) {
      if (session) return;
      try {
        db ??= await new Promise((resolve, reject) => {
          const req = indexedDB.open('sternenwetter-satelliten', 1);
          req.onupgradeneeded = () => req.result.createObjectStore('sources');
          req.onsuccess = () => resolve(req.result);
          req.onerror = req.onblocked = reject;
        });
        return await new Promise((resolve, reject) => {
          const tx = db.transaction('sources', 'readwrite');
          const request = action(tx.objectStore('sources'));
          tx.oncomplete = () => resolve(request.result);
          tx.onerror = tx.onabort = reject;
        });
      } catch {
        session = true;
      }
    }
    return {
      get session() {
        return session;
      },
      get: (k) => use((s) => s.get(k)),
      keys: () => use((s) => s.getAllKeys()),
      put: (k, value) => use((s) => s.put(value, k)),
      clear: () => use((s) => s.clear()),
    };
  }
  function create() {
    const db = storage(),
      sets = new Map(),
      inflight = new Map(),
      attempts = new Map();
    let index = new Map(),
      version = 0,
      controller = new AbortController();
    const saved = Places.read('sat-favorites', []);
    const favorites = new Set((Array.isArray(saved) ? saved : []).map(S.id).filter(Boolean));
    let memory = false;
    function remember(id) {
      if (!id) favorites.clear();
      else if (favorites.has(id)) favorites.delete(id);
      else if (S.id(id)) favorites.add(id);
      if (!Places.save('sat-favorites', [...favorites])) memory = true;
    }
    async function rebuild(signal) {
      const next = new Map();
      const station = Places.read('iss-orbit', null);
      if (station && ISS.event(station, Date.now()))
        merge(next, S.record(station.orbit), 'CATNR=25544', station.retrieved);
      let tick = performance.now();
      for (const [key, set] of sets) {
        for (const row of set.rows) {
          merge(next, row, key, set.retrieved);
          if (performance.now() - tick > 16) {
            await S.pause();
            signal.throwIfAborted();
            tick = performance.now();
          }
        }
      }
      signal.throwIfAborted();
      index = next;
      version++;
      const iss = index.get('25544');
      if (iss) {
        const best = choose(iss, Date.now());
        if (
          best.orbit &&
          !best.key.startsWith('file-') &&
          best.key !== 'tle' &&
          best.key !== 'amsat' &&
          (!station || Date.parse(station.orbit?.EPOCH + 'Z') <= best.epoch)
        ) {
          Places.save('iss-orbit', { orbit: best.orbit, retrieved: best.retrieved });
        }
      }
    }
    async function restore(key, snapshot, signal) {
      if (!snapshot) return;
      attempts.set(key, snapshot.checked);
      for (const candidate of [snapshot.current, snapshot.previous]) {
        if (!candidate) continue;
        try {
          const parsed = await S.parse(candidate.text, key, signal);
          sets.set(key, {
            ...parsed,
            retrieved: candidate.retrieved,
            fallback: candidate !== snapshot.current,
          });
          return;
        } catch {
          signal.throwIfAborted();
        }
      }
    }
    async function init(progress) {
      const signal = controller.signal;
      for (const key of (await db.keys()) || []) {
        signal.throwIfAborted();
        progress('Öffne ' + S.source(key).name + ' …');
        await restore(key, await db.get(key), signal);
      }
      await rebuild(signal);
    }
    async function update(key, file) {
      const signal = controller.signal;
      const local = !!file;
      if (!local && key === 'CATNR=25544') {
        const saved = Places.read('iss-orbit', null);
        if (ISS.event(saved, Date.now()) && Date.now() - saved.retrieved < ISS.refreshAfter) {
          sets.set(key, {
            rows: [S.record(saved.orbit)],
            retrieved: saved.retrieved,
            invalid: 0,
            broken: 0,
          });
          await rebuild(signal);
          return key;
        }
      }
      const source = local ? null : S.source(key);
      if (local) {
        if (file.size > 24 * 1024 * 1024) throw Error('Datei über 24 MB.');
      }
      let text = local ? await file.text() : null;
      let parsed = local ? await S.parse(text, 'file', signal) : null;
      if (local) key = 'file-' + parsed.format;
      const saved = (await db.get(key)) || {};
      signal.throwIfAborted();
      const now = Date.now();
      if (!local) {
        if (saved.current?.retrieved > (sets.get(key)?.retrieved ?? 0)) {
          await restore(key, saved, signal);
          await rebuild(signal);
        }
        const last = Math.max(attempts.get(key) || 0, saved.checked || 0);
        if (now - last < source.ttl && now >= last) {
          if (!sets.has(key) || saved.error)
            throw Error(
              (saved.error || 'Abruf fehlgeschlagen.') +
                ' Nächste Prüfung ab ' +
                new Date(last + source.ttl).toLocaleString('de-DE') +
                '.',
            );
          return;
        }
        try {
          const res = await fetch(source.url, {
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
            redirect: 'error',
            signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
          });
          attempts.set(key, now);
          if (res.status !== 200) throw Error('HTTP ' + res.status);
          text = await res.text();
          parsed = await S.parse(text, key, signal);
          const previous = sets.get(key)?.rows;
          const count = previous?.length || 0;
          // Never roll a working orbit collection back to an old mirror response.
          if (previous?.[0]?.orbit) {
            const latest = (list) =>
              list.reduce((max, r) => (r.epoch <= now + H ? Math.max(max, r.epoch) : max), 0);
            if (latest(parsed.rows) < latest(previous) - H)
              throw Error('Die Lieferung enthält ältere Bahnen.');
          }
          if (
            parsed.rows.length < count * 0.75 ||
            ((key === 'satcat' || key === 'active') && count > 1000 && parsed.rows.length < count * 0.95)
          )
            throw Error('Ungewöhnlich kleine Lieferung.');
        } catch (err) {
          signal.throwIfAborted();
          attempts.set(key, now);
          const message =
            source.name +
            ' · ' +
            (err.name === 'TypeError' ? 'Netzwerk oder Browserzugriff blockiert.' : err.message);
          await db.put(key, { ...saved, checked: now, error: message });
          throw Error(message);
        }
      }
      signal.throwIfAborted();
      const snapshot = {
        current: { retrieved: now, text },
        checked: now,
        previous: sets.get(key)?.fallback ? saved.previous : saved.current,
      };
      if (local && sets.has(key) && parsed.rows.length < sets.get(key).rows.length * 0.75)
        throw Error('Deutlich kleiner als der letzte Import. Bisherige Daten bleiben erhalten.');
      await db.put(key, snapshot);
      signal.throwIfAborted();
      sets.set(key, { ...parsed, retrieved: now });
      await rebuild(signal);
      return key;
    }
    function load(key, file) {
      if (inflight.has(key)) return inflight.get(key);
      const run = () => update(key, file);
      const job = (
        !file && globalThis.navigator?.locks
          ? navigator.locks.request('sternenwetter-' + key, { signal: controller.signal }, run)
          : run()
      ).finally(() => inflight.delete(key));
      inflight.set(key, job);
      return job;
    }
    function cancel() {
      controller.abort();
      controller = new AbortController();
    }
    async function clear() {
      cancel();
      sets.clear();
      index.clear();
      version++;
      Places.save('iss-orbit', null);
      await db.clear();
    }
    return {
      init,
      load,
      remember,
      favorites,
      sets,
      cancel,
      clear,
      get index() {
        return index;
      },
      get version() {
        return version;
      },
      get memory() {
        return memory || db.session;
      },
      due: (key) => Date.now() - (attempts.get(key) || 0) >= S.source(key).ttl,
    };
  }
  return { create, choose, merge, matches, matcher, inGroup, event, objectTypes };
})();
