// Direct browser requests. All provider data and credentials stay out of the release catalog.
globalThis.LiveEvents = (() => {
  const A = Astronomy,
    day = 86400000;
  const datasets = {
    stars: 'list-of-iau-approved-star-names-as-of-24112016',
    eclipses: 'five-millennium-catalog-of-solar-eclipses0',
  };
  const sources = [
    {
      key: 'datastro-stars',
      name: 'Datastro · IAU-Sternkatalog',
      url: 'https://www.datastro.eu/explore/dataset/' + datasets.stars + '/',
    },
    {
      key: 'datastro-eclipses',
      name: 'Datastro · NASA-Finsterniskatalog',
      url: 'https://www.datastro.eu/explore/dataset/' + datasets.eclipses + '/',
    },
    { key: 'telescopius', name: 'Powered by Telescopius.com', url: 'https://telescopius.com/' },
  ];
  const planets = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
  const aliases = new Map([
    ['Elnath', 'Beta Tauri'],
    ['Nunki', 'Sigma Sagittarii'],
    ['Dschubba', 'Delta Scorpii'],
    ['Alcyone', 'Pleiades'],
  ]);
  const showers = new Map(
    Object.entries({
      quadrantids: 'Quadrantid',
      lyrids: 'Lyrid',
      eta_aquariids: 'Eta-Aquarid',
      southern_delta_aquariids: 'Delta-Aquarid',
      alpha_capricornids: 'CAP',
      perseids: 'Perseid',
      aurigids: 'AUR',
      draconids: 'DRA',
      orionids: 'Orionid',
      southern_taurids: 'S Taurid',
      northern_taurids: 'N Taurid',
      leonids: 'Leonid',
      geminids: 'Geminid',
      ursids: 'Ursid',
    }),
  );
  function checked(ok) {
    if (!ok) throw Error('Unerwartetes Datenformat');
  }
  async function get(url, signal, key) {
    const response = await fetch(url, {
      signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      headers: key ? { Authorization: 'Key ' + key } : {},
    });
    if (!response.ok) throw Error('HTTP ' + response.status);
    return response.json();
  }
  function datastro(dataset, select, where, signal) {
    const url = new URL(
      'https://www.datastro.eu/api/explore/v2.1/catalog/datasets/' + datasets[dataset] + '/exports/json',
    );
    url.search = new URLSearchParams({ select, where });
    return get(url, signal);
  }
  function stars(data) {
    checked(Array.isArray(data) && data.length <= 1000);
    const list = data
      .filter(
        (s) =>
          typeof s?.iau_name === 'string' &&
          /^[\p{L} -]{1,48}$/u.test(s.iau_name) &&
          typeof s.designation === 'string' &&
          /^HR \d{1,5}$/.test(s.designation) &&
          Number.isFinite(s.vmag) &&
          s.vmag >= -2 &&
          s.vmag <= 3.5 &&
          Number.isFinite(s.ra_j2000) &&
          s.ra_j2000 >= 0 &&
          s.ra_j2000 < 360 &&
          Number.isFinite(s.dec_j2000) &&
          Math.abs(s.dec_j2000) <= 90,
      )
      .map((s) => ({ name: s.iau_name, hr: s.designation, ra: s.ra_j2000, dec: s.dec_j2000, mag: s.vmag }));
    checked(list.length);
    return list;
  }
  function saros(data) {
    checked(Array.isArray(data) && data.length <= 1000);
    const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
    const rows = new Map();
    for (const s of data) {
      const m = months.indexOf(s?.calendar_month);
      if (
        m < 0 ||
        !Number.isInteger(s.calendar_year) ||
        s.calendar_year < 2000 ||
        s.calendar_year > 2100 ||
        !Number.isInteger(s.calendar_day) ||
        !Number.isInteger(s.saros_num) ||
        s.saros_num < 1 ||
        s.saros_num > 300
      )
        continue;
      const date = new Date(Date.UTC(s.calendar_year, m, s.calendar_day));
      if (date.getUTCMonth() === m) rows.set(date.toISOString().slice(0, 10), s.saros_num);
    }
    checked(rows.size);
    return rows;
  }

  // Geocentric apparent vectors and IAU positions share the J2000 equatorial frame.
  // Bracket local minima before refining. Yield between slices on slower phones.
  async function encounters(list, from, until, signal) {
    const results = [];
    signal.throwIfAborted();
    const targets = list.map((star) => ({
      star,
      v: A.VectorFromSphere(new A.Spherical(star.dec, star.ra, 1), new Date(from)),
    }));
    let tick = performance.now();
    for (const target of ['Moon', ...planets]) {
      const step = target === 'Moon' ? day / 4 : day;
      const position = (t) => A.GeoVector(target, new Date(t), true);
      let before = [],
        last = [];
      for (let t = from - step; t <= until + step; t += step) {
        if (performance.now() - tick > 10) {
          await new Promise((resolve) => setTimeout(resolve, 0));
          signal.throwIfAborted();
          tick = performance.now();
        }
        const body = position(t);
        const current = targets.map(({ v }) => A.AngleBetween(body, v));
        for (let i = 0; i < targets.length; i++) {
          if (!(last[i] <= 4 && last[i] <= before[i] && last[i] < current[i])) continue;
          const { star, v } = targets[i];
          const gap = (at) => A.AngleBetween(position(at), v);
          let a = t - 2 * step,
            b = t;
          while (b - a > 30000) {
            const d = (b - a) / 3;
            if (gap(a + d) < gap(b - d)) b -= d;
            else a += d;
          }
          const at = Math.round((a + b) / 2);
          if (at < from || at >= until || gap(at) > 1 || A.AngleFromSun(target, new Date(at)) < 12)
            continue;
          results.push({
            kind: 'star',
            target,
            other: aliases.get(star.name) || star.name,
            star,
            at: new Date(at).toISOString(),
            sources: ['datastro-stars'],
          });
        }
        before = last;
        last = current;
      }
    }
    return results;
  }

  // Only accept event types for which the local visibility engine has a model.
  function telescopius(data, from, until) {
    checked(Array.isArray(data?.events) && data.events.length <= 2000);
    const rows = [];
    for (const item of data.events) {
      if (
        !item ||
        typeof item.type !== 'string' ||
        typeof item.datetime !== 'string' ||
        !item.datetime.endsWith('Z')
      )
        continue;
      const time = Date.parse(item.datetime);
      if (!(time >= from && time < until)) continue;
      const push = (row) =>
        rows.push({ ...row, at: new Date(time).toISOString(), sources: ['telescopius'] });
      const { type, object: target } = item;
      if (type === 'TWO_OBJECTS_CONJUNCTION' || type === 'PLANET_OCCULTATION') {
        if (
          !Array.isArray(item.objects) ||
          item.objects.length !== 2 ||
          !Number.isFinite(item.deg) ||
          item.deg < 0 ||
          item.deg > 4
        )
          continue;
        let [a, b] = item.objects;
        const moving = (name) => name === 'Moon' || planets.includes(name);
        if (!moving(a)) [a, b] = [b, a];
        if (!moving(a) || a === b) continue;
        const star =
          ['Regulus', 'Antares', 'Aldebaran', 'Spica', 'Pollux', 'Pleiades', 'M44'].includes(b) ||
          aliases.has(b);
        if (!moving(b) && !star) continue;
        push({
          kind: star ? 'star' : 'pair',
          target: a,
          other: aliases.get(b) || b,
          ...(type === 'PLANET_OCCULTATION' && [a, b].includes('Moon') ? { occultation: true } : {}),
        });
      } else if (type === 'PLANET_OPPOSITION' && planets.slice(2).includes(target)) {
        push({ kind: 'opposition', target });
      } else if (
        ['GREATEST_EASTERN_ELONGATION', 'GREATEST_WESTERN_ELONGATION'].includes(type) &&
        ['Venus', 'Mercury'].includes(target)
      ) {
        push({ kind: 'elongation', target });
      } else if (type === 'METEOR_SHOWER' && showers.has(item.id)) {
        const rad = item.radiant;
        if (
          !Number.isFinite(rad?.ra) ||
          rad.ra < 0 ||
          rad.ra > 24 ||
          !Number.isFinite(rad.dec) ||
          Math.abs(rad.dec) > 90
        )
          continue;
        const parent =
          typeof item.parent_body === 'string' && /^[\p{L}0-9 ()./-]{1,80}$/u.test(item.parent_body)
            ? item.parent_body
            : null;
        push({
          kind: 'meteor',
          target: showers.get(item.id),
          radiant: [rad.ra * 15, rad.dec],
          ...(parent ? { parent } : {}),
        });
      } else if (/^(TOTAL|PENUMBRAL|PARTIAL|ANNULAR|HYBRID)_(LUNAR|SOLAR)_ECLIPSE$/.test(type)) {
        const solar = type.includes('_SOLAR_');
        const eclipse = solar
          ? A.SearchGlobalSolarEclipse(new Date(time - day))
          : A.SearchLunarEclipse(new Date(time - day));
        if (Math.abs(eclipse.peak.date - time) < day)
          push({ kind: solar ? 'solar' : 'lunar', type: eclipse.kind });
      }
    }
    return rows;
  }
  async function calendar(key, from, until, signal) {
    const events = [];
    for (let start = from; start < until; start += 365 * day) {
      const days = Math.max(7, Math.min(365, Math.ceil((until - start) / day)));
      const url = new URL('https://api.telescopius.com/v2.3/events/calendar');
      url.search = new URLSearchParams({
        date: new Date(start).toISOString().slice(0, 10),
        days,
        timezone: 'UTC',
        conjunction_frame: 'geocentric',
        max_conjunction_deg: 4,
        categories: 'planets,meteor_showers,eclipses,conjunctions',
      });
      events.push(...telescopius(await get(url, signal, key), start, Math.min(until, start + days * day)));
    }
    return events;
  }

  function combine(base, extra, series, retrieved) {
    // Conjunctions and closest approach can straddle midnight. Preserve existing
    // IDs and primary times, including when a source reverses the object order.
    const id = (e) =>
      e.kind === 'pair'
        ? [e.kind, ...[e.target, e.other].sort()].join('|')
        : [e.kind, e.target, e.other].join('|');
    const events = base.slice(),
      groups = new Map();
    function index(e, i) {
      const key = id(e);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(i);
    }
    events.forEach(index);
    for (const row of extra) {
      const time = Date.parse(row.at);
      const found = groups
        .get(id(row))
        ?.find((i) => Math.abs(Date.parse(events[i].at) - time) < (row.kind === 'meteor' ? 3 : 1) * day);
      if (found !== undefined) {
        const prev = events[found];
        events[found] = {
          ...row,
          ...prev,
          sources: [...new Set([...prev.sources, ...row.sources])],
          retrieved,
        };
      } else {
        index(row, events.length);
        events.push({
          ...row,
          id: ('live-' + id(row) + '-' + row.at.slice(0, 10)).replace(/[^a-z0-9-]+/gi, '-'),
          updated: retrieved,
          retrieved,
        });
      }
    }
    return events
      .map((e) => {
        const number = e.kind === 'solar' && series?.get(e.at.slice(0, 10));
        return number
          ? { ...e, saros: number, retrieved, sources: [...e.sources, 'datastro-eclipses'] }
          : e;
      })
      .sort((a, b) => a.at.localeCompare(b.at));
  }

  function period(year, now = Date.now()) {
    const from = year ? Date.UTC(+year, 0, 1) : Math.floor(now / day) * day;
    return { from, until: year ? Date.UTC(+year + 1, 0, 1) : from + 365 * day };
  }
  function init(refresh) {
    const $ = (id) => document.getElementById(id);
    const picker = $('eventYear'),
      input = $('telKey');
    let active = false,
      key = '',
      controller,
      current,
      catalog,
      series,
      published = false;
    const cache = new Map();
    const secure = window.isSecureContext && location.origin !== 'null' && location.protocol !== 'file:';
    $('telOrigin').textContent = secure ? location.origin : 'eine HTTPS-Website oder localhost';
    $('telConnect').hidden = !secure;
    if (!secure)
      $('telStatus').textContent =
        'Öffne die Seite über HTTPS oder localhost, um einen Browser-Schlüssel zu verwenden.';
    function access(enabled) {
      $('telConnect').hidden = enabled || !secure;
      $('telRemove').hidden = !enabled;
      $('telCredit').hidden = !enabled;
    }
    function publish(state) {
      const live = !!(state.encounters || state.tel || series);
      const events = live
        ? combine(
            EventData.events,
            [...(state.encounters || []), ...(state.tel || [])],
            series,
            state.retrieved,
          )
        : EventData.events;
      const n = events.filter((e) => e.sources.includes('datastro-stars')).length;
      const total = events.filter((e) => e.sources.includes('datastro-eclipses')).length;
      const t = events.filter((e) => e.sources.includes('telescopius')).length;
      $('liveStatus').textContent =
        !state.encounters && !series
          ? 'Datastro nicht erreichbar · Der mitgelieferte Kalender bleibt verfügbar.'
          : 'Datastro · ' +
            (state.encounters ? n + ' Sternbegegnungen' : 'Sterne nicht verfügbar') +
            (series
              ? ' · ' + total + ' Finsternisse mit Saros-Nummer'
              : ' · Finsterniskatalog nicht verfügbar');
      $('liveRetry').hidden = !!(state.encounters && series);
      if (key) $('telStatus').textContent = t + ' Ereignisse im Kalender';
      if (live || published) refresh(events);
      published = live;
    }
    async function load(force = false) {
      if (!active) return;
      const { from, until } = period(picker.value);
      const token = from + '-' + until;
      if (!force && current === token) return;
      current = token;
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      const state = cache.get(token) || {};
      if (cache.size >= 4 && !cache.has(token)) cache.delete(cache.keys().next().value);
      cache.set(token, state);
      $('liveWindow').textContent = picker.value || 'die nächsten 365 Tage';
      if (state.encounters && series && (!key || state.tel)) {
        publish(state);
        return;
      }
      $('liveStatus').textContent = 'Live-Quellen werden abgefragt …';
      $('liveRetry').hidden = true;
      if (key) $('telStatus').textContent = 'Telescopius wird abgefragt …';
      const timeout = AbortSignal.any([signal, AbortSignal.timeout(12000)]);
      const tasks = [];
      if (!state.encounters)
        tasks.push(
          (async () => {
            const list =
              catalog ||
              stars(
                await datastro(
                  'stars',
                  'iau_name,designation,vmag,ra_j2000,dec_j2000',
                  'vmag<=3.5',
                  timeout,
                ),
              );
            if (signal.aborted) return;
            catalog = list;
            state.encounters = await encounters(list, from, until, signal);
          })(),
        );
      if (!series)
        tasks.push(
          (async () => {
            const data = await datastro(
              'eclipses',
              'calendar_year,calendar_month,calendar_day,saros_num',
              'calendar_year >= ' + new Date().getUTCFullYear() + ' AND calendar_year <= 2100',
              timeout,
            );
            if (!signal.aborted) series = saros(data);
          })(),
        );
      if (key && !state.tel)
        tasks.push(
          calendar(key, from, until, timeout)
            .then((rows) => {
              if (!signal.aborted) state.tel = rows;
            })
            .catch((e) => {
              if (signal.aborted) return;
              const reason =
                e.message === 'HTTP 429'
                  ? 'Abfragelimit erreicht. Versuche es später erneut.'
                  : 'Prüfe den Browser-Schlüssel, die freigegebene Website und die Verbindung.';
              $('telStatus').textContent = 'Telescopius nicht erreichbar. ' + reason;
              key = '';
              access(false);
              for (const entry of cache.values()) delete entry.tel;
            }),
        );
      await Promise.allSettled(tasks);
      if (signal.aborted) return;
      state.retrieved = new Date().toISOString();
      publish(state);
    }
    $('liveRetry').onclick = () => load(true);
    $('telConnect').onsubmit = (e) => {
      e.preventDefault();
      if (!secure || !input.value.trim()) return;
      key = input.value.trim();
      input.value = '';
      access(true);
      load(true);
    };
    $('telRemove').onclick = () => {
      key = '';
      access(false);
      for (const entry of cache.values()) delete entry.tel;
      $('telStatus').textContent = 'Verbindung getrennt.';
      load(true);
    };
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      active = true;
      load();
    });
    observer.observe($('special'));
    return () => load();
  }
  return { init, sources, stars, saros, encounters, telescopius, calendar, combine, period };
})();
