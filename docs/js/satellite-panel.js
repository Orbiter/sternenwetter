// Satellite controls own the data selection and the one cancellable geometry job.
// EventCalendar applies the same weather, site, filter and export rules as for other events.
globalThis.SatellitePanel = (() => {
  const S = SatelliteSources,
    C = SatelliteCatalog,
    P = SatellitePasses,
    T = NightTime;
  const $ = (id) => document.getElementById(id);
  const esc = (value) =>
    String(value)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  const n = (v) => v.toLocaleString('de-DE');
  const date = (t, z) =>
    T.fmt(t, z, { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' · ' + T.label(t, z);
  const explanations = {
    low: 'unter 10° Höhe',
    shadow: 'im Erdschatten',
    light: 'zu heller Himmel',
    short: 'zu kurz',
    error: 'Fehler bei der Bahnberechnung',
  };
  function groups(rows, split) {
    const blocks = new Map(),
      list = [];
    for (const [i, r] of rows.entries()) {
      const name = /^(STARLINK|ONEWEB)\b/i.exec(r.e.target)?.[1]?.toUpperCase();
      if (!name) {
        list.push({ indices: [i] });
        continue;
      }
      const slot = Math.floor(r.at / 600000) * 600000;
      const key = [name, slot, i < split].join('-');
      if (!blocks.has(key)) {
        const block = { name: name === 'STARLINK' ? 'Starlink' : 'OneWeb', slot, indices: [] };
        blocks.set(key, block);
        list.push(block);
      }
      blocks.get(key).indices.push(i);
    }
    return list;
  }
  function init(render, derive, onClear) {
    const db = C.create();
    let active = false,
      initialized = false,
      view = 'passes',
      selection = 'visual',
      page = 20;
    let busy = false,
      stopped = false,
      notice = '',
      request = 0,
      controller,
      retry,
      worker,
      task,
      cache,
      plans,
      model,
      range,
      limitState,
      clearOnly;
    let previous = new Map(),
      inventoryVersion = -1,
      previousPlace = '';
    const history = new Map();
    let restore, rememberedJob, rememberedRows;
    async function open() {
      if (initialized) return;
      restore ??= db
        .init((text) => {
          if (active) status(text);
        })
        .then(() => {
          initialized = true;
        })
        .finally(() => {
          restore = null;
        });
      await restore;
    }
    // Only expressly saved satellites enter the mixed calendar. Use stored
    // elements exclusively here, never a network request on initial load.
    function mixed(m, limits, clear) {
      if (!db.favorites.size) return [];
      const key = JSON.stringify([
        [...db.favorites],
        db.version,
        m.place.lat,
        m.place.lon,
        m.place.elevation,
        m.now,
        limits,
        clear,
        m.reserve,
        m.status,
      ]);
      if (
        rememberedJob?.key === key &&
        rememberedJob.site === m.site &&
        rememberedJob.forecast === m.forecast
      )
        return rememberedRows || [];
      rememberedRows = null;
      const job = (rememberedJob = { key, site: m.site, forecast: m.forecast });
      async function run() {
        await open();
        if (active || rememberedJob !== job) return;
        const window = P.windowFor(m, 'night');
        if (!window) return;
        const ctx = P.context(m.place);
        const result = [];
        for (const id of db.favorites) {
          if (active || rememberedJob !== job) return;
          const obj = db.index.get(id);
          if (!obj) continue;
          const choice = C.choose(obj, m.now, window.start);
          if (!choice.orbit) continue;
          const e = C.event(obj, choice);
          let data;
          try {
            data = P.scan(e, window, ctx);
          } catch {
            continue;
          }
          if (data.passes.length)
            result.push(
              ...derive({ events: [e], local: P.unpack(data, e) }, m.place, m.e, m.now, m, limits, clear),
            );
          await S.pause();
        }
        if (active || rememberedJob !== job) return;
        rememberedRows = result;
        render();
      }
      run().catch(() => {
        if (rememberedJob === job) rememberedRows = [];
      });
      return [];
    }

    const group = () => $('satGroup').value;
    const query = () => $('satQuery').value.trim();
    const sourceName = (key) => S.source(key).name;
    function status(text, done, total) {
      $('satStatus').textContent = text;
      $('satProgress').hidden = !total;
      if (total) {
        $('satProgress').max = total;
        $('satProgress').value = done;
      }
    }
    function abort() {
      request++;
      controller?.abort();
      worker?.terminate();
      worker = null;
      task = null;
      if (busy) db.cancel();
      busy = false;
    }
    function changed(reset = true) {
      if (reset) page = 20;
      stopped = false;
      retry = null;
      plans = null;
      if (!busy) abort();
      render();
    }
    function favorite(id) {
      const on = db.favorites.has(id);
      return (
        '<button class="satSave" data-sat-save="' +
        id +
        '" aria-pressed="' +
        on +
        '">' +
        (on ? '★ Gemerkt' : '☆ Merken') +
        '</button>'
      );
    }
    function controls() {
      $('satFilters').hidden = $('satInfo').hidden = !active;
      $('special').classList.toggle('satMode', active);
      $('special').classList.toggle('satCatalog', active && view === 'catalog');
      if (!active) return;
      for (const control of $('satFilters').querySelectorAll('button,select,input'))
        control.disabled = busy;
      for (const b of document.querySelectorAll('[data-sat-view]'))
        b.setAttribute('aria-pressed', String(b.dataset.satView === view));
      for (const b of document.querySelectorAll('[data-sat-set]'))
        b.setAttribute('aria-pressed', String(b.dataset.satSet === selection));
      $('satExpand').hidden = selection !== 'all';
      $('satFavCount').textContent = db.favorites.size || '';
      $('satForget').hidden = !db.favorites.size;
      const lookup = S.lookup(query());
      $('satLookup').hidden = !lookup || busy;
      if (lookup)
        $('satLookup').textContent =
          (lookup.startsWith('INT') ? 'Start ' + lookup.slice(7) : 'NORAD ' + lookup.slice(6)) +
          ' bei CelesTrak laden';
      const names = [...db.sets].map(([key, data]) => sourceName(key) + ' (' + n(data.rows.length) + ')');
      const lone = [...db.favorites].filter((id) => !db.index.has(id));
      $('satUnresolved').hidden = selection !== 'saved' || !lone.length;
      if (!$('satUnresolved').hidden)
        $('satUnresolved').innerHTML =
          'Noch ohne Daten · ' +
          lone
            .map((id) => '<button class="link" data-sat-save="' + id + '">★ ' + id + ' entfernen</button>')
            .join(' ');
      $('satCoverage').textContent =
        (names.length ? 'Geladen · ' + names.join(' / ') : 'Noch kein Katalog geladen.') +
        (db.memory ? ' · Nur in diesem Tab gespeichert.' : '');
      $('satMessage').hidden = !notice;
      $('satMessage').textContent = notice;
      $('satResume').hidden = !stopped;
      $('satCancel').disabled = false;
      $('satCancel').hidden = $('satStop').hidden = !(busy || task);
      const z = model.zone;
      $('satTitle').textContent =
        view === 'catalog'
          ? 'Satellitenkatalog'
          : range
            ? date(range.start, z) +
              '–' +
              T.label(range.end, z) +
              ' Uhr' +
              (T.noon(range.start, z) !== T.noon(range.end, z) ? ' (+1)' : '')
            : 'Satelliten am Himmel';
      $('eventRows').setAttribute('aria-busy', String(!!(busy || task)));
      $('eventRows').inert = false;
      if (inventoryVersion !== db.version) {
        inventoryVersion = db.version;
        $('satInventory').innerHTML = [...db.sets]
          .map(
            ([key, v]) =>
              '<p><b>' +
              esc(sourceName(key)) +
              '</b> · ' +
              n(v.rows.length) +
              ' Einträge · ' +
              date(v.retrieved, model.zone) +
              (v.fallback ? ' · Ersatzbestand' : '') +
              '<br>' +
              n(v.invalid + v.broken) +
              ' verworfen' +
              (key.startsWith('file-')
                ? ''
                : ' <button class="link" data-sat-load="' + key + '">Aktualisieren</button>') +
              '</p>',
          )
          .join('');
      }
      for (const b of $('satFilters').querySelectorAll('[data-sat-load]')) b.disabled = busy;
    }
    async function load(key, file) {
      if (busy) return;
      abort();
      const token = request;
      busy = true;
      retry = { key, file };
      stopped = false;
      notice = '';
      page = 20;
      status(file ? 'Datei wird geprüft …' : 'Lade ' + sourceName(key) + ' …');
      render();
      try {
        await open();
        if (token !== request) return;
        if (file || key) {
          const result = await db.load(key, file);
          if (token !== request) return;
          if (result) cache = null;
          if (key.startsWith('CATNR=') || key.startsWith('INTDES=')) {
            selection = 'all';
            $('satGroup').value = '';
          }
          const data = db.sets.get(result || key);
          notice =
            (file ? 'Importiert' : sourceName(key)) +
            ' · ' +
            n(data.rows.length) +
            ' Einträge, ' +
            n(data.invalid + data.broken) +
            ' verworfen.' +
            (result ? '' : ' Letzter geprüfter Stand. Ein erneuter Abruf ist noch nicht nötig.');
          if (!file && result && !data.invalid && !data.broken) notice = '';
          if (file || key === 'amsat' || key === 'tle') {
            select('all');
            $('satGroup').value = result || key;
            if (result?.startsWith('file-') && group() !== result) {
              $('satGroup').add(new Option(sourceName(result), result));
              $('satGroup').value = result;
            }
            $('satQuery').value = '';
            view = 'catalog';
          }
        }
      } catch (err) {
        if (token !== request) return;
        notice =
          err.message +
          (db.sets.has(key) ? ' Der letzte geprüfte Bestand bleibt erhalten.' : '') +
          (['tle', 'amsat'].includes(key)
            ? ' Bitte Datei über den Quellenlink speichern und importieren.'
            : '');
      } finally {
        if (token === request) {
          retry = null;
          busy = false;
          for (const key of db.sets.keys())
            if (key.startsWith('file-') && ![...$('satGroup').options].some((o) => o.value === key))
              $('satGroup').add(new Option(sourceName(key), key));
          changed();
        }
      }
    }
    function select(value) {
      selection = value;
      $('satGroup').value = '';
      $('satRange').value = value === 'all' ? 'short' : 'night';
    }
    function list() {
      const q = query(),
        set = group();
      const match = C.matcher(q);
      const rows = [];
      const hideRockets = !q && selection !== 'saved' && !$('satRockets').checked;
      for (const obj of db.index.values()) {
        if (!match(obj)) continue;
        if (selection === 'saved' && !db.favorites.has(obj.id)) continue;
        if (!C.inGroup(obj, set)) continue;
        if (!q && selection === 'visual' && !obj.keys.includes('visual') && obj.id !== '25544') continue;
        if (hideRockets && obj.type === 'R/B') continue;
        rows.push(obj);
      }
      return rows;
    }
    function empty(title) {
      $('eventTotal').textContent = title;
      $('eventBreakdown').textContent = '';
      $('eventJumpCount').textContent = title;
      $('eventRows').replaceChildren();
      $('moreEvents').hidden = true;
      $('exportEvents').disabled = true;
    }
    function more(total) {
      $('moreEvents').hidden = page >= total;
      $('moreEvents').textContent = 'Weitere anzeigen (' + n(Math.max(0, total - page)) + ')';
    }
    function catalog() {
      const objects = list();
      const count = n(objects.length) + (objects.length === 1 ? ' Objekt' : ' Objekte');
      empty(count);
      $('eventBreakdown').textContent =
        'Im geladenen Bestand · ' + n(db.index.size) + ' eindeutige Nummern';
      status(
        objects.length
          ? (query() && selection === 'visual' ? 'Suche in allen geladenen Beständen. ' : '') +
              'Wähle ein Objekt für die örtlichen Zeiten oder merke es dir.'
          : emptyHint(),
      );
      $('eventRows').innerHTML =
        objects
          .slice(0, page)
          .map((obj) => {
            const chosen = C.choose(obj, model.now);
            const meta = obj.meta;
            const note = [
              C.objectTypes[obj.type] || 'Objekt',
              obj.intl,
              meta?.launch ? 'Start ' + meta.launch : '',
              meta?.status === '-' ? 'außer Betrieb' : '',
            ]
              .filter(Boolean)
              .join(' · ');
            const epoch = chosen.epoch || Math.max(...obj.orbits.map((o) => o.epoch));
            const names = obj.names.filter((name) => name !== obj.name);
            const sources = obj.keys.map(sourceName).join(' / ');
            const outcome = cache?.place === model.place && cache.outcomes.get(obj.id);
            const check = outcome
              ? '<small>' +
                date(cache.range.start, model.zone) +
                '–' +
                T.label(cache.range.end, model.zone) +
                ' Uhr · ' +
                esc(outcome) +
                '</small>'
              : '';
            return (
              '<article class="satObject"><div><h3>' +
              esc(obj.name) +
              '</h3><span>NORAD ' +
              obj.id +
              ' · ' +
              esc(note) +
              '</span>' +
              (names.length ? '<small>' + esc(names.join(' · ')) + '</small>' : '') +
              '<p>' +
              (chosen.reason
                ? esc(chosen.reason)
                : 'Bahn verfügbar bis ' + date(chosen.finish, model.zone)) +
              '</p>' +
              check +
              '<details><summary>Quellen &amp; Datenstand</summary>' +
              esc(sources) +
              (Number.isFinite(epoch) ? '<br>Bahnepoche ' + date(epoch, model.zone) + ' Uhr' : '') +
              (chosen.key
                ? '<br>Verwendet · ' +
                  esc(sourceName(chosen.key)) +
                  ' · geladen ' +
                  date(chosen.retrieved, model.zone)
                : '') +
              '</details></div><div>' +
              favorite(obj.id) +
              (chosen.orbit
                ? '<button data-sat-show="' + obj.id + '">Überflüge</button>'
                : !meta?.decay && !chosen.reason.startsWith('Angedockt')
                  ? '<button data-sat-id="' + obj.id + '">Bahn laden</button>'
                  : '') +
              '</div></article>'
            );
          })
          .join('') || '<p class="emptyEvents">' + esc(emptyHint()) + '</p>';
      more(objects.length);
    }
    function emptyHint() {
      if (selection === 'saved')
        return db.favorites.size
          ? 'Keine passenden gespeicherten Bahnen. Ergänze einen Bestand unter „Alle“.'
          : 'Merke dir Ziele mit dem Stern im Katalog oder bei einem Überflug.';
      if (query())
        return 'Kein Treffer im gewählten Bestand. Unter „Alle“ kannst du den Gesamtkatalog ergänzen.';
      return 'Keine passenden Objekte. Prüfe Gruppe und geladene Bestände.';
    }
    function launch(key) {
      abort();
      const token = request;
      controller = new AbortController();
      task = key;
      plans = null;
      const events = [],
        issues = new Map(),
        byId = new Map(),
        results = [];
      const outcomes = new Map();
      const countIssue = (reason) => issues.set(reason, (issues.get(reason) || 0) + 1);
      const items = list();
      for (const obj of items) {
        const chosen = C.choose(obj, model.now, range.start);
        if (!chosen.orbit) {
          countIssue(chosen.reason.startsWith('Wiedereintritt') ? 'historisch' : chosen.reason);
          continue;
        }
        const e = C.event(obj, chosen);
        byId.set(e.norad, e);
        events.push(e);
      }
      const progress = (done) =>
        status('Prüfe ' + n(done) + ' von ' + n(events.length) + ' Bahnen …', done, events.length);
      progress(0);
      function complete() {
        cache = {
          key,
          results,
          issues,
          outcomes,
          total: items.length,
          checked: events.length,
          place: model.place,
          range,
        };
        task = null;
        worker?.terminate();
        worker = null;
        render();
      }
      if (!events.length) {
        queueMicrotask(() => {
          if (token === request) complete();
        });
        return;
      }
      const receive = ({ batch, done }) => {
        if (token !== request) return;
        for (const r of batch) {
          outcomes.set(
            r.id,
            r.reason
              ? explanations[r.reason]
              : n(r.passes.length) + (r.passes.length === 1 ? ' Passage' : ' Passagen'),
          );
          if (r.reason) countIssue(explanations[r.reason]);
          else results.push({ data: r, e: byId.get(r.id) });
        }
        progress(done);
        if (done === events.length) complete();
      };
      const { lat, lon, elevation } = model.place;
      const job = { events, place: { lat, lon, elevation }, range, adaptive: !$('satReference').checked };
      function fallback() {
        if (token !== request) return;
        worker?.terminate();
        worker = null;
        results.length = 0;
        outcomes.clear();
        for (const label of Object.values(explanations)) issues.delete(label);
        P.calculate(job, receive, controller.signal).catch((err) => {
          if (token !== request) return;
          notice = err.message;
          task = null;
          stopped = true;
          render();
        });
      }
      try {
        if (location.protocol === 'file:' || !globalThis.Worker) return fallback();
        worker = new Worker(document.body.dataset.root + 'js/satellite-worker.js');
        worker.onmessage = (ev) => receive(ev.data);
        worker.onerror = (ev) => {
          ev.preventDefault();
          fallback();
        };
        worker.postMessage(job);
      } catch {
        fallback();
      }
    }
    function rememberPass(event, pass) {
      const id = event.norad;
      const overlapping =
        previous.get(id)?.filter((old) => old.start <= pass.arcEnd && old.end >= pass.arcStart) || [];
      const uid = overlapping.length === 1 ? overlapping[0].uid : pass.arcStart;
      if (!history.has(id)) history.set(id, []);
      history.get(id).push({ start: pass.arcStart, end: pass.arcEnd, uid });
      pass.uid = uid;
    }
    async function assess(key, geometry) {
      abort();
      const token = request;
      task = key;
      const rows = [];
      const m = { ...model };
      let tick = performance.now(),
        done = 0;
      status('Prüfe Wetter, Sicht und Blickrichtung …', 0, geometry.results.length);
      const location = [m.place.lat, m.place.lon, m.place.elevation].join(',');
      if (location !== previousPlace) {
        previous.clear();
        previousPlace = location;
      }
      history.clear();
      for (const { data, e } of geometry.results) {
        const local = P.unpack(data, e);
        for (const pass of local.passes) rememberPass(e, pass);
        rows.push(...derive({ events: [e], local }, m.place, m.e, m.now, m, limitState, clearOnly));
        done++;
        if (performance.now() - tick > 16) {
          status(
            'Prüfe Wetter und Sicht · ' + n(done) + ' von ' + n(geometry.results.length),
            done,
            geometry.results.length,
          );
          await S.pause();
          if (token !== request) return;
          tick = performance.now();
        }
      }
      if (token !== request) return;
      for (const [id, arcs] of history) previous.set(id, arcs);
      rows.sort((a, b) => a.at - b.at);
      plans = { key, rows, site: m.site, forecast: m.forecast };
      task = null;
      render();
    }
    function show(m, limits, clear) {
      const entering = !active;
      active = true;
      model = m;
      limitState = limits;
      clearOnly = clear;
      range = P.windowFor(m, $('satRange').value);
      if (entering) {
        rememberedJob = null;
        if (!initialized || (selection === 'visual' && db.due('visual'))) {
          load('visual');
          return null;
        }
        if (group() && !group().startsWith('file-') && db.due(group())) {
          load(group());
          return null;
        }
      }
      if ((view === 'catalog' || !range) && task) abort();
      if (!busy && !stopped && view === 'passes' && range) {
        const k = JSON.stringify([
          db.version,
          m.place.lat,
          m.place.lon,
          m.place.elevation,
          range,
          selection,
          group(),
          query(),
          $('satReference').checked,
          $('satRockets').checked,
          selection === 'saved' ? [...db.favorites] : [],
        ]);
        const assessment = JSON.stringify([k, limits, clear, m.reserve, m.status, m.forecast?.issue]);
        if (cache?.key !== k) {
          if (task !== k) {
            cache = null;
            launch(k);
          }
        } else if (plans?.key !== assessment || plans.site !== m.site || plans.forecast !== m.forecast) {
          if (task !== assessment) {
            // Defer even a tiny assessment, so that a completed job cannot re-enter render.
            abort();
            task = assessment;
            const token = request;
            queueMicrotask(() => {
              if (token === request) assess(assessment, cache);
            });
          }
        }
      }
      controls();
      if (busy || task || stopped) {
        empty(stopped ? 'Suche angehalten' : 'Suche läuft …');
        if (stopped) status('Abgebrochen. Es wurden keine unvollständigen Ergebnisse übernommen.');
        return null;
      }
      if (view === 'catalog') {
        catalog();
        return null;
      }
      if (!range) {
        status('In dieser Nacht bleibt die Sonne über −6°.');
        return [];
      }
      const excluded = [...cache.issues]
        .sort(
          (a, b) =>
            Number(b[0] === explanations.error) - Number(a[0] === explanations.error) || b[1] - a[1],
        )
        .slice(0, 4)
        .map(([label, count]) => n(count) + ' ' + label);
      status(
        !cache.total
          ? emptyHint()
          : n(cache.checked) +
              (cache.checked === 1 ? ' Bahn geprüft' : ' Bahnen geprüft') +
              (excluded.length ? ' · ' + excluded.join(' · ') : '') +
              (cache.results.length && !plans.rows.length ? ' · Prüfe Uhrzeit, Richtung und Höhe.' : ''),
      );
      return plans.rows;
    }
    function leave() {
      if (!active) return;
      active = false;
      abort();
      stopped = false;
      cache = plans = null;
      $('eventRows').setAttribute('aria-busy', 'false');
      controls();
    }
    function sort(rows, split) {
      if ($('satSort').value === 'time') return rows;
      const reserve = (r) => (r.sight?.status === 'free' ? Math.min(15, r.sight.gap) : 0);
      const duration = (r) => (r.peak ? r.peak.end - r.peak.start : 0);
      const priority = (r) => (r.recommended ? 2 : r.blocked || !r.peak ? 0 : 1);
      const order = (a, b) =>
        priority(b) - priority(a) ||
        Number(b.e.bright) - Number(a.e.bright) ||
        reserve(b) - reserve(a) ||
        duration(b) - duration(a) ||
        (b.peak?.alt || 0) - (a.peak?.alt || 0) ||
        a.at - b.at;
      // Keep the separate forecast section intact, even if its passes rank highly.
      return split > 0
        ? rows.slice(0, split).sort(order).concat(rows.slice(split).sort(order))
        : rows.slice().sort(order);
    }
    function display(rows, split, card) {
      const units = groups(rows, split);
      const html = units
        .slice(0, page)
        .map(({ indices, name, slot }) => {
          if (indices.length === 1) return card(rows[indices[0]], indices[0]);
          return (
            (indices[0] === split
              ? '<h3 class="planHeading">Termine außerhalb der Wetterprognose</h3>'
              : '') +
            '<details class="satBlock" data-sat-block="' +
            indices.join(',') +
            '"><summary>' +
            name +
            ' · ' +
            n(indices.length) +
            ' Einzelüberflüge <small>' +
            date(slot, model.zone) +
            '–' +
            T.label(slot + 600000, model.zone) +
            ' Uhr</small></summary><div></div></details>'
          );
        })
        .join('');
      more(units.length);
      const count = new Set(rows.map((r) => r.e.norad)).size;
      const stationary = rows.filter((r) => r.e.stationary).length;
      $('eventTotal').textContent =
        n(rows.length) +
        (stationary ? ' Beobachtungszeiten' : rows.length === 1 ? ' Überflug' : ' Überflüge') +
        ' · ' +
        n(count) +
        (count === 1 ? ' Objekt' : ' Objekte');
      if (stationary) $('eventBreakdown').textContent += ' · ' + n(stationary) + ' nahezu ortsfest';
      return html;
    }
    function bind(rows, card) {
      for (const b of $('eventRows').querySelectorAll('.satBlock')) {
        const indices = b.dataset.satBlock.split(',').map(Number);
        let cursor = 0;
        const append = () => {
          const where = b.querySelector('div');
          where.querySelector('.satMore')?.remove();
          where.insertAdjacentHTML(
            'beforeend',
            indices
              .slice(cursor, cursor + 20)
              .map((i) => card(rows[i], i, true))
              .join(''),
          );
          cursor += 20;
          for (const el of where.querySelectorAll('[data-observe]')) {
            const row = rows[+el.dataset.observe];
            el.dataset.id = row.e.id;
            el.dataset.pass = row.passStart;
          }
          if (cursor < indices.length) {
            const btn = document.createElement('button');
            btn.className = 'satMore';
            btn.textContent = 'Weitere Einzelüberflüge';
            btn.onclick = append;
            where.append(btn);
          }
        };
        b.ontoggle = () => {
          if (b.open && !cursor) append();
        };
      }
    }
    async function forLink(id, at) {
      await open();
      const choose = () => {
        const obj = db.index.get(id);
        if (!obj) return null;
        const selected = C.choose(obj, Date.now(), at);
        return selected.orbit ? C.event(obj, selected) : null;
      };
      const known = choose();
      if (known) return known;
      await db.load('CATNR=' + id);
      return choose();
    }
    function chooseId(id) {
      select('all');
      $('satQuery').value = id;
      $('satRange').value = 'night';
      view = 'passes';
      changed();
    }
    function click(ev) {
      const btn = ev.target.closest('button');
      if (!btn) return;
      const d = btn.dataset;
      if (d.satSave) {
        db.remember(d.satSave);
        if (!active || selection === 'saved') changed();
        else {
          for (const b of document.querySelectorAll('[data-sat-save="' + d.satSave + '"]'))
            b.outerHTML = favorite(d.satSave);
          controls();
        }
      }
      if (d.satShow) chooseId(d.satShow);
      if (d.satId) {
        $('satQuery').value = d.satId;
        load('CATNR=' + d.satId);
      }
    }
    for (const [key, name] of Object.entries(S.groups))
      if (!['visual', 'active'].includes(key))
        $('satGroup').add(new Option(key === 'starlink' ? name + ' · ca. 2 MB' : name, key));
    for (const key of ['amsat', 'tle']) {
      const src = S.source(key);
      $('satGroup').add(new Option(src.name, key));
      $('satAmsat').insertAdjacentHTML(
        'beforeend',
        '<div><a target="_blank" rel="noreferrer" href="' +
          src.url +
          '">' +
          src.name +
          ' ↗</a> <button class="link" data-sat-load="' +
          key +
          '">Direkt laden</button></div>',
      );
    }
    $('satFilters').onclick = (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      const d = b.dataset;
      if (d.satSave) click(ev);
      if (d.satView) {
        view = d.satView;
        changed();
      }
      if (d.satSet) {
        select(d.satSet);
        $('satQuery').value = '';
        if (selection === 'visual' && db.due('visual')) load('visual');
        else changed();
      }
      if (d.satLoad) {
        if (d.satLoad === 'satcat') {
          view = 'catalog';
          select('all');
        }
        if (d.satLoad === 'active') select('all');
        load(d.satLoad);
      }
    };
    $('satGroup').onchange = () => {
      const key = group();
      if (key) {
        selection = 'all';
        $('satRange').value = ['starlink', 'oneweb', 'geo'].includes(key) ? 'short' : 'night';
        if (!key.startsWith('file-') && !busy) {
          load(key);
          return;
        }
      }
      changed();
    };
    $('satFile').onchange = (ev) => {
      const file = ev.target.files[0];
      ev.target.value = '';
      if (file) load('file', file);
    };
    $('satLookup').onclick = () => load(S.lookup(query()));
    $('satQuery').oninput = () => changed();
    for (const id of ['satRange', 'satReference', 'satRockets']) $(id).onchange = () => changed();
    $('satSort').onchange = () => {
      page = 20;
      render();
    };
    $('satCancel').onclick = $('satStop').onclick = () => {
      abort();
      stopped = true;
      render();
    };
    $('satResume').onclick = () => {
      if (retry) load(retry.key, retry.file);
      else if (!initialized) load('visual');
      else changed();
    };
    $('satForget').onclick = () => {
      db.remember(null);
      changed();
    };
    $('satClear').onclick = async () => {
      abort();
      busy = true;
      cache = plans = retry = null;
      previous.clear();
      notice = '';
      status('Lösche Satellitendaten …');
      render();
      await db.clear();
      onClear();
      busy = false;
      notice = 'Satellitendaten gelöscht. Die Merkliste bleibt erhalten.';
      for (const option of [...$('satGroup').options])
        if (option.value.startsWith('file-')) option.remove();
      select('all');
      changed();
    };
    return {
      forLink,
      show,
      leave,
      click,
      display,
      bind,
      favorite,
      mixed,
      sort,
      more() {
        page += 20;
        render();
      },
    };
  }
  return { init, groups };
})();
