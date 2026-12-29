// Online schedules are separate from the local sky. All times are global
// instants, except dates explicitly supplied with day precision (UTC).
globalThis.Spaceflight = (() => {
  const $ = (id) => document.getElementById(id);
  const T = NightTime,
    day = 24 * T.H;
  const types = {
    EVA: 'Außenbordeinsatz',
    Docking: 'Andocken',
    'Spacecraft Berthing': 'Anlegen',
    'Spacecraft Undocking': 'Abdocken',
    'Spacecraft Landing': 'Landung',
    'Spacecraft Release': 'Absetzen',
    Flyby: 'Vorbeiflug',
    'Press Event': 'Pressekonferenz',
    Rollout: 'Transport zur Startrampe',
    'Wet Dress Rehearsal': 'Betankungstest',
  };
  const clean = (value) =>
    typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
  function safeLink(raw, domains) {
    try {
      const url = new URL(raw);
      if (
        url.protocol === 'https:' &&
        !url.username &&
        !url.password &&
        !url.port &&
        domains.some((d) => url.hostname === d || url.hostname.endsWith('.' + d))
      )
        return url.href;
    } catch {}
  }
  const agencies = ['nasa.gov', 'esa.int', 'spacex.com', 'arianespace.com', 'avio.it'];
  const broadcasters = ['youtube.com', 'youtu.be', 'x.com', ...agencies];
  function library(data, key) {
    const launch = key === 'launches';
    if (!Array.isArray(data?.results)) throw Error('Launch Library 2');
    const rows = [];
    for (const entry of data.results) {
      const name = clean(entry?.name);
      const value = launch ? entry?.net : entry?.date;
      const precision = (launch ? entry?.net_precision : entry?.date_precision)?.abbrev;
      if (
        !name ||
        !entry.id ||
        typeof value !== 'string' ||
        !value.endsWith('Z') ||
        !Number.isFinite(Date.parse(value))
      )
        continue;
      if (!['SEC', 'MIN', 'HR', 'DAY'].includes(precision)) continue;
      if (launch && ![1, 2, 8].includes(entry.status?.id)) continue;
      const videos = Array.isArray(entry.vid_urls) ? entry.vid_urls : [];
      const pages = Array.isArray(entry.info_urls) ? entry.info_urls : [];
      const info = pages.map((v) => safeLink(v?.url, agencies)).find(Boolean);
      const streams = videos
        .map((v) => ({
          url: safeLink(v?.url, broadcasters),
          name: clean(v?.publisher) || 'Übertragung',
          official: v?.type?.name === 'Official Webcast',
          start:
            typeof v?.start_time === 'string' && v.start_time.endsWith('Z')
              ? Date.parse(v.start_time)
              : NaN,
        }))
        .filter((v) => v.url)
        .sort((a, b) => Number(b.official) - Number(a.official))
        .slice(0, 3);
      rows.push({
        id: key + '-' + entry.id,
        name,
        at: Date.parse(value),
        precision,
        type: launch ? 'Raketenstart' : types[entry.type?.name] || 'Mission',
        detail: launch ? clean(entry.pad?.location?.name) : clean(entry.location),
        provisional: launch && entry.status.id !== 1,
        sources: [key],
        info,
        streams,
      });
    }
    return rows;
  }
  // The two public WordPress endpoints return fragments. Inspect them inside
  // an inert template. Never insert remote markup into the visible page.
  function fragment(html) {
    if (typeof html !== 'string') throw Error('Missing calendar');
    const box = document.createElement('template');
    box.innerHTML = html;
    return box.content;
  }
  function everyday(data) {
    const tile = fragment(data?.next).querySelector('#ea26-next[data-mode=launch]');
    if (!tile) return [];
    const at = Number(tile.querySelector('[data-ea26-countdown]')?.dataset.ea26Countdown) * 1000;
    const name = clean(tile.querySelector('.lw-m')?.textContent);
    if (!name || !Number.isSafeInteger(at) || at < 1 || at > 8640000000000000)
      throw Error('Missing countdown');
    return [
      {
        id: 'everyday-' + at,
        name,
        at,
        precision: 'MIN',
        type: 'Raketenstart',
        detail: clean(tile.querySelector('.lw-v')?.textContent),
        provisional: true,
        sources: ['everyday'],
        streams: [],
      },
    ];
  }
  function virtual(data) {
    const list = fragment(data?.content?.rendered).querySelector('.vth-events');
    if (!list) throw Error('Missing telescope schedule');
    const rows = [];
    for (const item of list.querySelectorAll('.vth-ev')) {
      const date = clean(item.querySelector('.vth-ev-date')?.textContent).match(
        /^(\d{1,2})\s+([A-Za-z]{3})[A-Za-z.]*\s+(\d{4})$/,
      );
      const meta = clean(item.querySelector('.vth-ev-meta')?.textContent);
      const clock = meta.match(/\b([01]?\d|2[0-3]):([0-5]\d)\s+UTC\b/i);
      const a = item.querySelector('a[href]');
      const url = safeLink(a?.getAttribute('href'), ['virtualtelescope.eu']);
      const name = clean(a?.textContent);
      if (!date || !clock || !url || !name || !/\bonline\b/i.test(meta)) continue;
      const month = 'jan feb mar apr may jun jul aug sep oct nov dec'
        .split(' ')
        .indexOf(date[2].toLowerCase());
      const at = Date.UTC(+date[3], month, +date[1], +clock[1], +clock[2]);
      if (month < 0 || new Date(at).getUTCMonth() !== month) continue;
      rows.push({
        id: 'virtual-' + url + '-' + at,
        name,
        at,
        precision: 'MIN',
        type: 'Online-Beobachtung',
        sources: ['virtual'],
        streams: [{ name: 'Zum Teleskop', url, official: true }],
      });
    }
    return rows;
  }
  function combine(records, now) {
    const unique = new Map();
    for (const item of records) {
      const expires =
        item.precision === 'DAY'
          ? Math.floor(item.at / day) * day + day
          : item.at + (item.precision === 'HR' ? T.H : 0);
      if (expires <= now) continue;
      unique.set(item.id, { ...item, sources: [...item.sources] });
    }
    const rows = [...unique.values()];
    // Everyday Astronaut uses LL2 as well. Attach its countdown to the
    // mission and defer to LL2 for schedule changes.
    return rows
      .filter((item) => {
        if (item.sources[0] !== 'everyday') return true;
        const match = rows.find(
          (r) =>
            r.sources[0] === 'launches' &&
            (r.name.split('|').at(-1).trim().toLowerCase() === item.name.toLowerCase() ||
              (Math.abs(r.at - item.at) < 60000 && r.name.toLowerCase().includes(item.name.toLowerCase()))),
        );
        if (!match) return true;
        match.sources.push('everyday');
        return false;
      })
      .sort((a, b) => a.at - b.at);
  }
  const adapters = { launches: library, missions: library, everyday, virtual };
  function init(change) {
    const feeds = new Map(
      [...$('spaceSources').querySelectorAll('a[data-feed]')].map((a) => [a.dataset.source, a]),
    );
    const cache = new Map();
    let loading = false,
      checked = 0;
    async function load(retry) {
      if (loading) return;
      loading = true;
      checked = Date.now();
      $('spaceRetry').hidden = true;
      await Promise.all(
        [...feeds].map(async ([key, link]) => {
          if (retry && cache.has(key)) return;
          try {
            const response = await fetch(link.dataset.feed, {
              credentials: 'omit',
              redirect: 'error',
              referrerPolicy: 'no-referrer',
              signal: AbortSignal.timeout(12000),
            });
            if (!response.ok) throw Error(response.status);
            cache.set(key, adapters[key](await response.json(), key));
          } catch {
            cache.delete(key);
          }
        }),
      );
      loading = false;
      if ($('category').value === 'space') change();
    }
    $('spaceRetry').onclick = () => {
      load(true);
      change();
    };
    function article(item, zone) {
      const timed = item.precision !== 'DAY';
      const z = timed ? zone : 'UTC';
      const row = document.createElement('article');
      row.className = 'eventRow spaceRow';
      row.innerHTML =
        '<div class="dateBlock"><span></span> <small></small></div><div class="eventCopy"><h3></h3><div class="eventTime"></div><p></p><div class="spaceLinks"></div><div class="spaceCredits"></div></div>';
      row.querySelector('span').textContent = T.fmt(item.at, z, { day: 'numeric', month: 'short' });
      row.querySelector('small').textContent = T.parts(item.at, z).year;
      row.querySelector('h3').textContent = item.name;
      row.insertAdjacentHTML('beforeend', '<div class="resultActions">' +
        German.resultButton(item.name, 'space') + '</div>');
      row.querySelector('[data-share-result]').onclick = () => {
        const base = new URL(document.body.dataset.root, document.querySelector('link[rel=canonical]').href);
        German.shareResult(item.name, EventLinks.build(item, base).href);
      };
      const time = timed
        ? (item.precision === 'HR' ? 'ca. ' : '') + T.label(item.at, z) + ' Uhr'
        : 'Datum in UTC · Uhrzeit offen';
      row.querySelector('.eventTime').textContent = [item.type, time, item.provisional ? 'unbestätigt' : '']
        .filter(Boolean)
        .join(' · ');
      row.querySelector('p').textContent = item.detail || '';
      const links = row.querySelector('.spaceLinks');
      const credits = row.querySelector('.spaceCredits');
      const add = (parent, url, label) => {
        const link = document.createElement('a');
        link.href = url;
        link.rel = 'noreferrer';
        link.target = '_blank';
        link.textContent = label + ' ↗';
        parent.append(link);
        return link;
      };
      for (const stream of item.streams) {
        let label = (stream.official ? '' : 'Begleitung · ') + stream.name;
        // Old webcast slots can survive a launch delay in the upstream feed.
        if (Math.abs(stream.start - item.at) <= 12 * T.H) {
          const date = (at, tz) => T.fmt(at, tz, { day: 'numeric', month: 'numeric', year: 'numeric' });
          const sameDay = timed && date(stream.start, zone) === date(item.at, z);
          label +=
            ' ab ' + (sameDay ? '' : date(stream.start, zone) + ' ') + T.label(stream.start, zone) + ' Uhr';
        }
        add(links, stream.url, '▶ ' + label).setAttribute('aria-label', 'Übertragung · ' + label);
      }
      if (item.info) add(links, item.info, 'Missionsinfo');
      credits.append(item.sources.length === 1 ? 'Quelle ' : 'Quellen ');
      for (const [i, k] of item.sources.entries()) {
        const source = feeds.get(k);
        if (i) credits.append(' · ');
        add(credits, source.href, source.textContent.replace(' ↗', '').split(' · ')[0]);
      }
      return row;
    }
    return function render(m, { query, month, year, limit, shared, showShared }) {
      if (!checked || Date.now() - checked >= 20 * 60000 || Date.now() < checked) load(false);
      let events = combine([...cache.values()].flat(), Date.now()).filter((item) => {
        const local = T.parts(item.at, item.precision === 'DAY' ? 'UTC' : m.zone);
        const text = [
          item.name,
          item.type,
          item.detail,
          item.streams.length ? 'Livestream Übertragung Video' : '',
          ...item.sources.map((k) => feeds.get(k).textContent),
          ...item.streams.map((s) => s.name),
        ]
          .join(' ')
          .toLocaleLowerCase('de');
        return (
          (!month || local.month === +month) &&
          (!year || local.year === +year) &&
          query.split(/\s+/).every((w) => text.includes(w))
        );
      });
      if (shared) {
        events = EventLinks.match(shared, events);
        showShared(events[0], loading ? 'Der aktuelle Zeitplan wird geprüft …' : '');
      }
      const missing = [...feeds]
        .filter(([key]) => !cache.has(key))
        .map(([, s]) => s.textContent.replace(' ↗', ''));
      $('spaceStatus').textContent = loading
        ? 'Termine werden abgerufen …'
        : missing.length
          ? 'Nicht erreichbar · ' + missing.join(', ')
          : 'Abruf um ' + T.label(checked, m.zone) + ' Uhr · ' + feeds.size + ' Kalenderquellen';
      $('spaceRetry').hidden = loading || !missing.length;
      $('eventTotal').textContent = events.length === 1 ? '1 Termin' : number(events.length) + ' Termine';
      $('eventBreakdown').textContent = 'Ortszeit · ' + m.place.title + ' · ' + m.zone;
      $('eventJumpCount').textContent = number(events.length) + ' Treffer';
      $('eventRows').replaceChildren(...events.slice(0, limit).map((item) => article(item, m.zone)));
      if (!loading && !events.length)
        $('eventRows').textContent = cache.size
          ? 'Keine angekündigten Termine für diese Auswahl.'
          : 'Der Abruf ist fehlgeschlagen. Die Quellen und Kanäle sind direkt verlinkt.';
      $('moreEvents').hidden = events.length <= limit;
      $('moreEvents').textContent = 'Weitere Termine (' + Math.max(0, events.length - limit) + ')';
    };
  }
  const number = (n) => n.toLocaleString('de-DE');
  return { init, library, everyday, virtual, combine };
})();
