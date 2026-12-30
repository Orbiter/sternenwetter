// German presentation layer. The static page shell lives in tools/template.html.
globalThis.German = (() => {
  const T = NightTime,
    H = T.H,
    $ = (id) => document.getElementById(id);
  const name = {
    Stars: 'Sterne',
    Moon: 'Mond',
    Mercury: 'Merkur',
    Venus: 'Venus',
    Mars: 'Mars',
    Jupiter: 'Jupiter',
    Saturn: 'Saturn',
    ISS: 'ISS',
    Sun: 'Sonne',
  };
  const slug = (b) => name[b].toLowerCase();
  const tips = {
    Stars: 'Lass deine Augen etwa 20 Minuten im Dunkeln ankommen. Schirme nahe Lichtquellen ab.',
    Moon: 'Suche mit dem Fernglas entlang der Lichtgrenze nach Kraterschatten.',
    Mercury: 'Wähle einen freien Horizont und suche erst, wenn die Sonne ganz verschwunden ist.',
    Venus: 'Achte in der Dämmerung auf einen besonders hellen, ruhigen Lichtpunkt.',
    Mars: 'Sein rötlich-oranger Farbton fällt im Vergleich mit benachbarten Sternen auf.',
    Jupiter: 'Stütze ein Fernglas ruhig auf. Neben Jupiter kannst du seine großen Monde entdecken.',
    Saturn: 'Suche einen gelblichen Lichtpunkt. Für die Ringe brauchst du ein Teleskop.',
  };
  const reasons = {
    loading: 'Wetterdaten werden geladen',
    offline: 'Wetterdaten nicht verfügbar',
    invalid: 'Fehlerhafte Wetterdaten',
    stale: 'Wetterdaten veraltet',
    far: 'Wetterstation zu weit entfernt',
    missing: 'Keine vollständige Prognose',
    rain: 'Niederschlag erwartet',
    cloud: 'Zu viele Wolken',
    poor: 'Ungünstige Bedingungen',
    low: 'Zu tief am Horizont',
    light: 'Zu wenig Dunkelheit',
    obstacle: 'Örtliche Sicht versperrt',
    phase: 'Mondsichel zu schmal',
    past: 'Nacht vorbei',
    good: 'Günstig',
    marginal: 'Eingeschränkt',
  };
  const esc = (s) =>
    String(s)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  const directions = ['Norden', 'Nordost', 'Osten', 'Südost', 'Süden', 'Südwest', 'Westen', 'Nordwest'];
  const dir = (a) => directions[Math.round(a / 45) % 8];
  const num = (n, s = '', digits = 0) =>
    n == null
      ? '–'
      : (Math.abs(n) < 0.5 * 10 ** -digits ? 0 : n).toLocaleString('de-DE', {
          maximumFractionDigits: digits,
        }) + s;
  const deg = (n) => num(n, '°');
  const cloud = (s) =>
    s.cloud == null ? '–' : num(s.cloud, ' %', 1) + (s.field === 'Neff' ? ' (Neff)' : '');
  const skyLabels = {
    clear: 'Klar',
    partial: 'Leicht bewölkt',
    cloudy: 'Bewölkt',
    overcast: 'Bedeckt',
    unknown: 'Bewölkung unbekannt',
  };
  const skyKind = (value) =>
    value == null
      ? 'unknown'
      : value <= Ranking.limits.clear
        ? 'clear'
        : value <= 50
          ? 'partial'
          : value < Ranking.limits.cloud
            ? 'cloudy'
            : 'overcast';
  const weatherName = (s) => skyLabels[skyKind(s.cloud)] + (s.field === 'Neff' ? ' (Neff)' : '');
  const weatherSymbol = (s) => weatherIcon(skyKind(s.cloud), s.rain, s.sun >= 0);
  function weatherSummary(slots) {
    const clouds = slots.map((s) => s.cloud);
    const low = Math.min(...clouds),
      high = Math.max(...clouds);
    const min = skyKind(low),
      max = skyKind(high);
    const label = min === max ? skyLabels[min] : skyLabels[min] + ' bis ' + skyLabels[max].toLowerCase();
    const total = slots.reduce((sum, s) => sum + s.rain, 0);
    const title = num(low, ' %', 1) + (high === low ? '' : ' – ' + num(high, ' %', 1));
    return `<span title="${title}">${weatherIcon(min, min === max ? total : 0)}${min === max ? '' : weatherIcon(max, total)}${label}${slots.some((s) => s.field === 'Neff') ? ' (Neff)' : ''}</span><span>${icon('drop', 17)}${num(total, ' mm', 2)} Niederschlag</span>`;
  }
  function phase(p) {
    if (p < 5 || p >= 355) return 'Neumond';
    if (Math.abs(p - 180) < 5) return 'Vollmond';
    if (Math.abs(p - 90) < 5) return 'Erstes Viertel';
    if (Math.abs(p - 270) < 5) return 'Letztes Viertel';
    return ['Zunehmende Sichel', 'Zunehmender Mond', 'Abnehmender Mond', 'Abnehmende Sichel'][
      Math.floor(p / 90)
    ];
  }
  const date = (t, z) => T.fmt(t, z, { day: '2-digit', month: '2-digit' });
  const stamp = (t, z) => date(t, z) + ' ' + T.label(t, z);
  const forecastStamp = (f, z) =>
    f?.issue != null ? 'Ausgabe ' + stamp(f.issue, z) : f ? 'Abruf ' + stamp(f.retrieved, z) : '';
  const range = (a, b, z) => T.label(a, z, true) + '–' + T.label(b, z, true) + ' Uhr';
  const nightClock = (n, t, z) => (date(t, z) === date(n.start, z) ? T.label(t, z) : stamp(t, z));
  const planet = (b) => `<i aria-hidden="true" class="planet ${b}">${b === 'Stars' ? '✦' : ''}</i>`;
  const bearing = (b, s) => (b === 'Stars' ? 'Zum Zenit' : s.alt < 0 ? 'Unter dem Horizont' : dir(s.az));
  function altitude(b, s) {
    if (b === 'Stars') return 'Sonne ' + deg(s.sun);
    // Don't round a rejected position up to the 10° recommendation threshold.
    return s.alt >= 9.5 && s.alt < 10 ? 'knapp unter 10° Höhe' : deg(s.alt) + ' Höhe';
  }
  const display = (s, b, z) =>
    `${T.label(s.t + H / 2, z)} Uhr · ${bearing(b, s)} · ${altitude(b, s)} · ${weatherName(s)}${s.cloud == null ? '' : ' ' + num(s.cloud, ' %', 1)} · Niederschlag ${num(s.rain, ' mm', 2)} · ${reasons[s.reason]}`;
  const subject = (b) => (b === 'Moon' ? 'Der Mond' : b === 'ISS' ? 'Die ISS' : name[b]);
  const object = (b) => (b === 'Moon' ? 'den Mond' : name[b]);
  const shortReason = (n) =>
    ({
      low: n.example?.alt < 0 ? 'Unter Horizont' : 'Zu tief',
      obstacle: 'Sicht versperrt',
      phase: 'Zu schmale Sichel',
      light: 'Zu hell',
      rain: 'Niederschlag',
      cloud: 'Bedeckt',
      poor: 'Ungünstig',
      past: 'Vorbei',
    })[n.reason] || 'Wetter offen';
  function interval(w, z) {
    const hour = (t) => T.label(t, z, true).replace(/^0(?=\d)/, '');
    return 'von ' + hour(w.start) + ' bis ' + hour(w.end) + ' Uhr';
  }
  function outlook(n, b, z) {
    const s = n.peak || n.geometry || n.example;
    if (n.peak) {
      const when = interval({ start: n.startTime, end: n.endTime }, z);
      return {
        lead: `Beobachte ${b === 'Stars' ? 'die Sterne' : object(b)} am besten <em>${when}</em>.`,
        detail: `${reasons[n.quality]} · Beste Sicht um ${T.label(s.t + H / 2, z)} Uhr am ${date(s.t + H / 2, z)}`,
      };
    }
    if (!s) return { lead: 'Diese Nacht ist vorbei.', detail: 'Wähle die nächste Nacht in der Übersicht.' };
    if (n.reason === 'obstacle')
      return {
        lead: subject(b) + ' bleibt hinter dem örtlichen Horizont.',
        detail: 'Prüfe die Blickrichtung und andere Plätze auf der Beobachtungskarte.',
      };
    if (n.reason === 'low') {
      const below = s.alt < 0;
      const height = below
        ? num(-s.alt, '°', 1) + ' unter dem Horizont'
        : num(s.alt, '°', 1) + ' über dem Horizont';
      return {
        lead: below
          ? `${subject(b)} steht bei Dunkelheit unter dem Horizont.`
          : `${subject(b)} steht bei Dunkelheit zu tief.`,
        detail: `Selbst um ${T.label(s.t + H / 2, z)} Uhr steht ${b === 'Moon' ? 'der Mond' : name[b]} ${below ? 'noch' : 'nur'} ${height}. Für eine Empfehlung sind mindestens 10° Höhe nötig.`,
      };
    }
    if (n.reason === 'phase')
      return {
        lead: 'Die Mondsichel ist zu schmal.',
        detail: `Um ${T.label(s.t + H / 2, z)} Uhr sind nur ${num(s.fraction * 100, ' %', 1)} des Mondes beleuchtet. Wir empfehlen mindestens 2 %.`,
      };
    if (n.reason === 'light')
      return {
        lead: `Für ${object(b)} ist es zu hell.`,
        detail: `In den verbleibenden Stunden sinkt die Sonne nicht tief genug. Für ${object(b)} sollte sie mindestens ${b === 'Stars' ? 12 : 6}° unter dem Horizont stehen.`,
      };
    const windows = n.windows
      .map(
        (w) =>
          (date(w.start, z) !== date(n.start, z) ? 'am ' + date(w.start, z) + ' ' : '') + interval(w, z),
      )
      .join(' und ');
    const position =
      b === 'Stars'
        ? 'Für Sterne ist es ' + windows + ' dunkel genug.'
        : subject(b) + ' steht ' + windows + ' hoch genug.';
    if (['rain', 'cloud', 'poor'].includes(n.reason)) {
      const leads = {
        rain: `Niederschlag erschwert den Blick auf ${b === 'Stars' ? 'die Sterne' : object(b)}.`,
        cloud: `Dichte Wolken verdecken voraussichtlich ${b === 'Stars' ? 'die Sterne' : object(b)}.`,
        poor: `Die Aussichten für ${object(b)} sind ungünstig.`,
      };
      const best =
        n.reason === 'poor' &&
        n.slots
          .filter((x) => x.reason === 'poor' && n.windows.some((w) => x.t >= w.start && x.t < w.end))
          .sort((a, b) => b.score - a.score)[0];
      return {
        lead: leads[n.reason],
        detail:
          position +
          (best
            ? ' Die beste Stunde erreicht ' +
              best.score +
              ' von 100 Punkten. Wir empfehlen Stunden ab ' +
              Ranking.limits.marginal +
              ' Punkten.'
            : ''),
      };
    }
    const weather = {
      loading: 'Die Wetterprognose wird geladen.',
      offline: 'Die Wetterprognose ist nicht erreichbar.',
      stale: 'Die Wetterprognose ist veraltet.',
      invalid: 'Die Wetterdaten sind fehlerhaft.',
      far: 'Die nächste Wetterstation ist mehr als ' + Laufwetter.config.radiusKm + ' km entfernt.',
      missing: 'Für diese Stunden fehlen Wetterdaten.',
    }[n.reason];
    return {
      lead: position,
      detail: weather + ' ' + (n.reason === 'loading' ? '' : 'Ob die Sicht frei ist, bleibt offen.'),
    };
  }
  function nightAnswer(m) {
    const { n, zone: z, slot: s, mid, status, forecast } = m;
    $('date').textContent =
      (m.objectPage ? m.place.title : m.night ? 'Nacht' : 'Heute Nacht') +
      ' · ' + date(n.start, z) + ' – ' + date(n.end, z) + ' · Ortszeit';
    const [down] = m.e.crossings('Sun', n.start, n.end, -1, -18);
    const [up] = m.e.crossings('Sun', n.start, n.end, 1, -18);
    const dark = down && up
      ? `Astronomisch dunkel <em>${T.label(down, z)}–${T.label(up, z)} Uhr</em>`
      : 'Keine astronomische Dunkelheit';
    const moon = s.moon < 0
      ? 'Mond unter dem Horizont'
      : `Mond ${num(s.fraction * 100, ' %')} beleuchtet · ${deg(s.moon)} hoch`;
    const light = m.body !== 'Stars' || s.sun <= -18 ? ''
      : s.sun > -12 ? 'Zu hell. Für Sterne sollte die Sonne mindestens 12° unter dem Horizont stehen.'
      : 'Die Sonne steht 12° bis 18° unter dem Horizont. In dieser Dämmerung können helle Sterne sichtbar sein.';
    const weather = status !== 'fresh' || s.cloud == null
      ? 'Bewölkung unbekannt · ' + reasons[status === 'fresh' ? 'missing' : status]
      : `Bewölkung ${cloud(s)}${s.rain > 0 ? ' · ' + num(s.rain, ' mm', 2) + ' Niederschlag' : ''}`;
    const issue = forecastStamp(forecast, z);
    $('answer').innerHTML = `<div class="outlook">${dark}</div>
      <div class="facts"><span>${icon('clock', 17)}${T.label(mid, z)} Uhr</span><span>${icon('moon', 17)}${moon}</span></div>
      ${light ? `<p>${icon('info', 16)}<span>${light}</span></p>` : ''}
      <p>${icon('cloud', 17)}<span>${weather}${issue ? ' · ' + issue + ' Uhr' : ''}</span></p>`;
  }
  function positionAnswer(m, moon) {
    const { n, zone: z, slot: s, body: b, mid, evening } = m;
    $('date').textContent = m.place.title + ' · ' +
      T.fmt(mid, z, { weekday: 'short', day: 'numeric', month: 'long' }) + ' · Ortszeit';
    const position = s.alt < 0
      ? num(-s.alt, '°', 1) + ' unter dem Horizont'
      : bearing(b, s) + ' · ' + altitude(b, s);
    const weather = s.cloud == null ? '' : ' · ' + cloud(s) + ' Bewölkung';
    const reason = {
      light: 'Zu hell. Die Sonne muss mindestens 6° unter dem Horizont stehen.',
      low: n.reason === 'low'
        ? subject(b) + ' bleibt bei Dunkelheit unter 10° Höhe.'
        : 'Zu dieser Stunde steht ' + (b === 'Moon' ? 'der Mond' : name[b]) + ' zu tief. Nötig sind mindestens 10° Höhe.',
      phase: 'Die Mondsichel ist zu schmal. Wir empfehlen mindestens 2 % Beleuchtung.',
      obstacle: reasons.obstacle,
      good: reasons.good + weather,
      marginal: reasons.marginal + weather,
      cloud: reasons.cloud + weather,
      rain: reasons.rain + ' · ' + num(s.rain, ' mm', 2),
      poor: reasons.poor + weather,
    }[s.reason] || 'Nur astronomisch · ' + reasons[s.reason];
    let detail = reason;
    if (s.t + H <= m.now) detail = 'Vergangene Stunde · ' + reason;
    else if (s.t < m.now) detail = 'Laufende Stunde · ' + reason;
    else if (evening && s.g != null && date(mid, z) !== date(n.start, z) && !evening.peak) {
      if (evening.reason === 'low') detail = 'Am Abend noch zu tief. ' + reason;
      else if (['rain', 'cloud', 'poor'].includes(evening.reason))
        detail = 'Am Abend ungünstige Bedingungen. ' + reason;
    }

    const best = n.peak || m.alternative?.peak;
    const sky = n.geometry || m.alternative?.geometry;
    let more = '';
    if (best && best.t !== s.t) {
      const label = n.peak ? 'Beste Zeit der Nacht' : 'Nächste Chance';
      more = `<button class="link" data-time="${best.t}">${label} · ${stamp(best.t + H / 2, z)} Uhr →</button>`;
    } else if (!best && sky && !['cloud', 'rain', 'poor'].includes(sky.reason) &&
        sky.t !== s.t && (s.g == null || sky.alt > s.alt)) {
      more = `<button class="link" data-time="${sky.t}">${altitude(b, sky)} · ${stamp(sky.t + H / 2, z)} Uhr →</button>`;
    }
    const illumination = b === 'Moon'
      ? `<div class="facts"><span>${icon('moon', 17)}${phase(moon.phase)} · ${num(moon.fraction * 100, ' %', 1)} beleuchtet</span></div>`
      : '';
    $('answer').innerHTML = `<div class="outlook"><em>${T.label(mid, z)} Uhr</em> · ${position}</div>${illumination}
      <p>${icon('info', 16)}<span>${detail}</span>${more}</p>`;
  }
  function answer(m) {
    const { n, zone: z, body: b } = m;
    const s = n.peak || n.geometry;
    const { lead, detail } = outlook(n, b, z);
    $('date').textContent =
      m.place.title +
      ' · ' +
      (m.night === 0 ? 'Heute Nacht' : 'Nacht vom') +
      ' · ' +
      T.fmt(n.start, z, { weekday: 'short', day: 'numeric', month: 'long' });
    const next = m.alternative;
    let more = '';
    if (!n.peak && next?.peak)
      more = `<button class="link" data-time="${next.peak.t}">Nächste Chance am ${date(next.startTime, z)} · ${range(next.startTime, next.endTime, z)} →</button>`;
    else if (!n.peak && m.other && m.plans[m.other].peak)
      more = `<button class="link" data-body="${m.other}">${name[m.other]} um ${T.label(m.plans[m.other].peak.t + H / 2, z)} Uhr ansehen →</button>`;
    else if (!n.peak && next?.geometry)
      more = `<button class="link" data-time="${next.geometry.t}">Himmelsposition am ${date(next.geometry.t, z)} prüfen →</button>`;
    let facts = '';
    if (['rain', 'cloud', 'poor'].includes(n.reason)) {
      const relevant = n.slots.filter(
        (x) => x.g != null && x.t >= m.now && x.cloud != null && x.rain != null,
      );
      facts = weatherSummary(relevant);
    } else if (s) {
      facts = `<span><i style="transform:rotate(${s.az}deg)">${icon('arrow', 18)}</i>${bearing(b, s)}</span><span>${icon('angle')}${altitude(b, s)}</span>
      ${s.cloud != null ? `<span title="${cloud(s)}">${weatherSymbol(s)}${weatherName(s)}</span>` : `<span>${icon('moon', 17)}Mond ${num(s.fraction * 100, ' %')} beleuchtet</span>`}`;
    }
    const after = n.slots.find((x) => x.t === n.endTime);
    const change = {
      rain: 'Danach setzt Niederschlag ein.',
      cloud: 'Danach ziehen Wolken auf.',
      low: 'Danach sinkt das Ziel zu tief.',
      light: 'Danach wird es zu hell.',
    }[after?.reason];
    $('answer').innerHTML = `<div class="outlook">${lead}</div>
      ${facts ? `<div class="facts">${facts}</div>` : ''}
      <p>${icon(n.peak ? 'clock' : 'info', 16)}<span>${detail} ${change || ''}</span>${more}</p>`;
  }
  const exact = (t, z) => T.fmt(t, z, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const passTimes = (s, z) => s.passes.map(({ start, end }) =>
    exact(start, z) + (end === start ? '' : '–' + exact(end, z))).join(', ') + ' Uhr';
  const passPosition = (s, z) =>
    `${dir(s.az)} · ${num(s.alt, '°', 1)} Höhe um ${exact(s.pass.peak.at, z)} Uhr`;
  function passLabel(s, z) {
    const time = s.pass ? `ISS · ${passTimes(s, z)} · ${passPosition(s, z)}` : 'Kein passender ISS-Überflug';
    return `${range(s.t, s.t + H, z)} · ${time} · ${weatherName(s)}`;
  }
  function strip(m) {
    const rows = m.nights.slice(m.page * 7, m.page * 7 + 7),
      z = m.zone;
    const iss = m.body === 'ISS';
    const hours = [16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5, 6, 7, 8];
    if (iss) {
      for (const n of rows) for (const s of n.slots) {
        if (!s.pass) continue;
        const h = T.parts(s.t, z).h;
        if (h >= 12) while (h < hours[0]) hours.unshift(hours[0] - 1);
        else while (h > hours.at(-1)) hours.push(hours.at(-1) + 1);
      }
    }
    const repeated = rows.some((n) => n.hours.length === 25);
    if (repeated) hours.splice(hours.indexOf(2) + 1, 0, 2);
    const n = m.n;
    const minute = T.parts(n.hours[0], z).m;
    const suffix = minute ? ':' + String(minute).padStart(2, '0') : '';
    if (!iss) $('nightAdvice').innerHTML = n.peak
      ? `<strong>${name[m.body]} · ${range(n.startTime, n.endTime, z)} · ${reasons[n.quality]}</strong> <span>Beste Zeit ${stamp(n.peak.t + H / 2, z)} Uhr</span>`
      : `<strong>${name[m.body]} · ${reasons[n.reason]}</strong> <span>${n.geometry ? 'Nur astronomisch · ' + n.windows.map((w) => range(w.start, w.end, z)).join(', ') : n.reason === 'low' ? 'Mindestens 10° Höhe nötig' : n.reason === 'phase' ? 'Mindestens 2 % beleuchtete Fläche nötig' : n.reason === 'light' ? 'Sonne noch zu hoch' : ''}</span>`;
    const cells = rows
      .map((n, i) => {
        const map = new Map();
        for (const s of n.slots) {
          const h = T.parts(s.t, z).h;
          if (!map.has(h)) map.set(h, []);
          map.get(h).push(s);
        }
        const slots = hours.map((h) => map.get(h)?.shift());
        const level = (s) => (m.body === 'Stars' ? Math.min(1, Math.max(0, -s.sun / 18)) : s.alt / 90);
        const label =
          i === 0 && !m.page ? 'Heute' : T.fmt(n.start, z, { weekday: 'short' }).replace('.', '');
        const day = date(n.start, z);
        const first = n.firstPass?.pass.start;
        const rowAdvice = iss
          ? (first ? T.fmt(first, z, { weekday: 'short' }) + ' ' + T.label(first, z) : '–')
          : n.peak
          ? (date(n.startTime, z) === day
              ? ''
              : T.fmt(n.startTime, z, { weekday: 'short' }).replace('.', '') + ' ') +
            range(n.startTime, n.endTime, z)
          : shortReason(n);
        return (
          `<div class="row ${n === m.n ? 'active' : ''}"><button class="day" data-time="${(n.firstPass || n.peak || n.geometry || n.example)?.t ?? slots[5].t}"><span>${label} <small>${day}</small></span><small class="rowAdvice ${n.quality || ''}">${rowAdvice}</small></button>` +
          slots
            .map((s, k) => {
              if (!s) return '<span></span>';
              const a = level(s),
                next = slots[k + 1],
                prev = slots[k - 1];
              const shade =
                s.sun >= 0
                  ? 'daylight'
                  : s.sun > -6
                    ? 'civil'
                    : s.sun > -12
                      ? 'nautical'
                      : s.sun > -18
                        ? 'astro'
                        : 'dark';
              const path = iss
                ? (s.pass ? `<span class="issMarker">${icon('iss', 18)}</span>` : '')
                : a > 0
                  ? `<svg class="track" viewBox="0 0 30 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 ${35 - 31 * (prev ? (Math.max(0, level(prev)) + a) / 2 : a)} L15 ${35 - 31 * a} 30 ${35 - 31 * (next ? (Math.max(0, level(next)) + a) / 2 : a)}"/></svg><i style="top:${3 + (35 - 31 * a) * 0.6}px"></i>`
                  : '';
              const desc = date(s.t, z) + ' ' + (iss ? passLabel(s, z) : display(s, m.body, z));
              return `<button data-time="${s.t}" title="${desc}" aria-label="${desc}" class="cell ${shade} ${s.cloud == null || s.rain == null ? 'unknown' : ''} ${n.peak && s.t >= n.startTime && s.t < n.endTime ? 'bestRun' : ''} ${s.t + H <= m.now ? 'past' : ''} ${s.t >= m.now || s.pass ? s.reason || '' : ''}" style="--cloud:${(s.cloud ?? 0) / 310}">
          ${path}${weatherSymbol(s)}</button>`;
            })
            .join('') +
          '</div>'
        );
      })
      .join('');
    $('strip').innerHTML =
      `<div class="grid" style="--cols:${hours.length}${minute ? ';min-width:' + (94 + hours.length * 43) + 'px' : ''}"><div class="row ticks"><small class="day">${iss ? 'ISS ab' : 'Beste Zeit'}</small>` +
      hours
        .map(
          (h, i) =>
            `<small>${String(h).padStart(2, '0')}${suffix}${repeated && h === 2 ? (i === hours.indexOf(2) ? '⁺²' : '⁺¹') : ''}</small>`,
        )
        .join('') +
      '</div>' +
      cells +
      '</div>';
    $('qualityLegend').hidden = m.status !== 'fresh';
    $('weatherLegend').hidden = m.status !== 'fresh';
    if (!$('weatherLegend').children.length)
      $('weatherLegend').innerHTML =
        ['clear', 'partial', 'cloudy', 'overcast']
          .map((k) => `<span>${weatherIcon(k)}${skyLabels[k]}</span>`)
          .join('') + `<span>${weatherIcon('overcast', 1)}Niederschlag</span>`;
    $('lineLabel').previousElementSibling.hidden = iss;
    $('lineLabel').innerHTML = iss ? icon('iss', 17) + ' ISS-Überflug' : m.body === 'Stars' ? 'Dunkelheit' : name[m.body] + 'höhe';
    $('earlier').disabled = m.page === 0;
    $('later').disabled = m.nights.length <= 7 || m.page === 1;
  }
  function forecastSources(f) {
    const label = f.source === 'regional' ? 'Regionale Ersatzprognose'
      : f.sources.length > 1 ? 'Gewichtete Vorhersage' : 'Vorhersagepunkt';
    return label + ' · ' + f.sources.map((s) =>
      `${s.name} (${s.id}, ${num(s.distance, ' km', 1)}, ${num(s.weight * 100, ' %', 1)})`).join(' · ');
  }
  function source(m) {
    const { forecast: f, station: p, zone: z } = m;
    const link = 'https://laufwetter.de/ort/' + encodeURIComponent(p.url.slice(0, -5)) + '/';
    const station = f?.sources
      ? `${esc(forecastSources(f))} · ${esc(z)}`
      : `<a href="${link}">${esc(f?.name || p.name || p.title)}</a> · ${num(m.distance, ' km', 1)} · ${esc(z)}`;
    const issue = forecastStamp(f, z);
    const state =
      m.status === 'fresh'
        ? {
            direct: 'Live-Abruf',
            snapshot: 'Mitgelieferte Prognose',
            cache: 'Gespeicherte Prognose',
            import: 'Importierte Prognose',
          }[m.weatherSource]
        : reasons[m.status];
    const retry = m.load !== 'loading' && (m.load !== 'loaded' || m.status === 'stale' ||
      m.status === 'far' || f?.source === 'regional');
    $('weatherImport').hidden = !retry;
    const expires =
      m.status === 'fresh' ? ' · Wetterwertung bis ' + stamp(Laufwetter.expires(f), z) + ' Uhr' : '';
    $('forecastLink').href = Laufwetter.resolve(p.url);
    const issueStatus = m.load === 'offline' && f && m.weatherSource !== 'import' ? ' · Live-Abruf fehlgeschlagen' : '';
    $('status').innerHTML =
      `${state}${issue ? ' · ' + issue : ''}${expires} · ${station}${issueStatus} ${retry ? '<button class="link" id="retry">Erneut laden</button>' : ''}`;
    $('station').innerHTML =
      `${f?.sources ? '' : 'Station '}${station}. ${issue} ${f ? ' · Abgerufen am ' + stamp(f.retrieved, z) + ' · Daten bis ' + stamp(f.end, z) : ''}
      <br>Standort ${num(m.place.lat, '°', 4)}, ${num(m.place.lon, '°', 4)}, ${num(m.place.elevation, ' m')}. 
      Bei mehr als ${Laufwetter.config.radiusKm} km Entfernung oder bei einer mehr als ${Laufwetter.config.issueHours} Stunden alten Ausgabe entfällt die Wetterwertung. Ohne Ausgabezeit gilt der Abruf für ${Laufwetter.config.retrievalHours} Stunden.`;
  }
  function cards(m) {
    const z = m.zone;
    const params = new URLSearchParams(Places.placeParams(Places.publicPlace(m)));
    $('cards').innerHTML = Ephemeris.bodies
      .map((b) => {
        const n = m.plans[b],
          s = n.peak || n.geometry || n.example;
        const best =
          s ||
          n.slots.filter((x) => x.t >= m.now && x.sun < 0).sort((a, b) => b.alt - a.alt)[0] ||
          n.slots[0];
        const info = m.e.detail(b, best.t + H / 2);
        return `<article class="panel"><h3><button data-body="${b}">${planet(b)} ${name[b]}${icon('next', 16)}</button></h3>
      <strong><span data-nosnippet>${n.peak ? reasons[n.quality] + ' · ' + range(n.startTime, n.endTime, z) : n.geometry ? reasons[n.reason] : outlook(n, b, z).lead}</span></strong>
      <div data-nosnippet>${n.peak ? 'Beste Sicht' : 'Position'} · ${nightClock(n, best.t + H / 2, z)} Uhr · ${bearing(b, best)} · ${deg(best.alt)} · ${num(info.mag, ' mag', 1)}</div><p>${tips[b]}</p>
      <a href="${m.root}objekte/${slug(b)}.html?${esc(params)}#guide">${name[b]} finden</a></article>`;
      })
      .join('');
  }
  function overview(m) {
    const town = $('town');
    town.placeholder = m.place.title;
    if ($('townPanel').hidden) town.value = m.place.title;
    $('mapPoint').textContent =
      (m.manual ? 'Dein Standort' : m.place.title) +
      ' · Du blickst nach oben. Die Mitte liegt direkt über dir.';
    if (!$('targets').querySelector('[data-body="Stars"]'))
      $('targets').insertAdjacentHTML('afterbegin', m.targets
        .map((b) => `<button data-body="${b}">${planet(b)}${name[b]}</button>`)
        .join(''));
    for (const btn of $('targets').children) btn.setAttribute('aria-pressed', btn.dataset.body === m.body);
    const target = $('targets').querySelector('[aria-pressed=true]');
    $('targets').scrollLeft = target.offsetLeft - $('targets').clientWidth / 2 + target.clientWidth / 2;
    const intro = $('nightIntro');
    if (m.objectPage) {
      const heading = document.querySelector('.hero h1');
      heading.dataset.original ??= heading.textContent;
      intro.hidden = $('nightLinks').hidden = $('guide').hidden = m.body !== m.objectPage;
      const moons = $('jupiterMoons');
      if (moons) {
        const station = m.manual ? '' : '&' + new URLSearchParams(Places.placeParams(Places.publicPlace(m)));
        moons.setAttribute('href', m.root + 'index.html?kategorie=mutual' + station + '#special');
      }
      const title = intro.hidden ? name[m.body] + ' finden' : heading.dataset.original;
      if (heading.textContent !== title) {
        heading.textContent = title;
        document.title = title + ' · Sternenwetter';
      }
    }
    if ((!intro || intro.hidden) && m.body !== 'ISS') answer(m);
    strip(m);
    source(m);
    cards(m);
    $('slider').max = m.n.hours.length - 1;
    const events = (b, dir, level) =>
      m.e
        .crossings(b, m.n.start, m.n.end, dir, level)
        .map((t) => T.label(t, m.zone))
        .join(', ') || 'Kein Übergang';
    $('events').innerHTML =
      `<table><thead><tr><th>Grenze</th><th>Abends ↓</th><th>Morgens ↑</th></tr></thead><tbody>` +
      [
        [undefined, 'Sonne'],
        [-6, 'Bürgerlich −6°'],
        [-12, 'Nautisch −12°'],
        [-18, 'Astronomisch −18°'],
      ]
        .map(
          ([l, s]) =>
            `<tr><td>${s}</td><td>${events('Sun', -1, l)}</td><td>${events('Sun', 1, l)}</td></tr>`,
        )
        .join('') +
      '</tbody></table><div id="bodyTable"></div>';
  }
  function revealHour() {
    const strip = $('strip'),
      active = strip.querySelector('.cell[aria-current]');
    if (!active) return;
    const label = strip.querySelector('.day').offsetWidth + 4;
    const x = active.offsetLeft - strip.scrollLeft;
    const width = strip.clientWidth - 8;
    if (x < label || x + active.offsetWidth > width)
      strip.scrollLeft = active.offsetLeft - (width + label - active.offsetWidth) / 2;
  }
  function issHour(m) {
    const { slot: s, zone: z, iss, n } = m;
    const pass = s.pass;
    const when = pass ? date(pass.start, z) + ' · ' + passTimes(s, z) : '';
    const position = pass ? passPosition(s, z) : '';
    const empty = iss?.rows.length ? 'Kein passender Überflug in dieser Stunde.'
      : iss?.message || 'ISS-Überflüge werden berechnet …';
    const quality = pass?.row.blocked ? 'Wetter ungünstig'
      : reasons[s.reason] || 'Keine aktuelle Wetterprognose';
    const label = pass ? 'ISS · ' + when : esc(empty);
    const next = !pass && (n.firstPass || m.nights.find((night) => night.firstPass)?.firstPass);
    const jump = next ? `<button class="link" data-time="${next.t}">Zum Überflug am ${stamp(next.pass.start, z)} Uhr</button>` : '';
    const retry = iss?.retry ? '<button class="link" id="retryPass">Erneut versuchen</button>' : '';
    $('nightAdvice').innerHTML = `<strong>${label}</strong>${jump}${retry}<button class="link" data-anchor="special">Überflüge &amp; Filter →</button>`;
    if (iss?.retry) $('retryPass').onclick = () => $(iss.retry).click();
    $('date').textContent = m.place.title + ' · ISS · Ortszeit';
    $('answer').innerHTML = `<div class="outlook">${pass ? when : esc(empty)}</div>
      <p>${icon('iss', 17)}<span>${pass ? position + ' · ' + quality : ''}</span><button class="link" data-anchor="nights">Nachtübersicht →</button></p>`;
    $('calendar').disabled = !pass || pass.row.blocked || pass.end < m.now;
    $('calendar').title = $('calendar').disabled ? 'Kein passender Überflug zum Speichern' : 'ISS-Überflug speichern';
    if (pass) {
      $('clock').innerHTML = `${date(pass.start, z)} <span class="passTime">${passTimes(s, z)}</span>`;
      $('slider').setAttribute('aria-valuetext', when);
    }
    $('bearing').innerHTML = pass
      ? `<i style="transform:rotate(${-s.az}deg)">${icon('arrow', 17)}</i><span>${position}</span>`
      : 'ISS · Kein Überflug ausgewählt';
    $('sky').setAttribute('aria-label', pass ? label + ' · ' + position : empty);
    $('selected').innerHTML = `<div>${pass ? position + ' · ' + quality : date(s.t, z) + ' · ' + range(s.t, s.t + H, z)}</div>
      <div>${pass ? range(s.t, s.t + H, z) + ' · ' : ''}${weatherSymbol(s)} ${weatherName(s)}${s.cloud == null ? '' : ' · ' + cloud(s)} ${icon('drop', 15)} ${s.rain == null ? 'Niederschlag unbekannt' : num(s.rain, ' mm', 2)}</div>`;
    $('explain').innerHTML = `<p>${label} ${position}</p><p>Das ISS-Symbol markiert die Stunden mit einem passenden Überflug. Die Zeitangaben gelten für deinen Ort und die gewählten Filter. Wolken und Niederschlag beziehen sich auf die ganze Stunde.</p>`;
  }
  function hour(m, scroll) {
    const { slot: s, body: b, zone: z, mid, n } = m;
    const moon = m.e.detail('Moon', mid);
    const intro = $('nightIntro');
    if (intro && !intro.hidden) {
      const position = m.objectPage && b !== 'Stars';
      if (position) positionAnswer(m, moon);
      else if (b !== 'ISS') nightAnswer(m);
      // Lock the displayed hour even if a forecast arrives on the way to the map.
      const map = $('nightLinks').querySelector('a[href="#map"]');
      map.dataset.time = s.t;
      map.textContent = position && s.alt >= 0 ? 'Auf der Karte zeigen' : 'Himmelskarte';
    }
    $('slider').value = n.hours.indexOf(m.t);
    $('slider').setAttribute('aria-valuetext', stamp(mid, z));
    $('clock').textContent = stamp(mid, z) + ' Uhr';
    const strip = $('strip');
    strip.querySelector('[aria-current]')?.removeAttribute('aria-current');
    const active = strip.querySelector(`[data-time="${m.t}"].cell`);
    if (active) {
      active.setAttribute('aria-current', 'time');
      if (scroll) revealHour();
    }
    if (b === 'ISS') issHour(m);
    else regularHour(m, moon);
    $('printSource').textContent = 'Sternenwetter · ' + z + ' · Wetterdaten von laufwetter.de · DWD MOSMIX';
    bodyTable(m, moon);
  }
  function regularHour(m, moon) {
    const { slot: s, body: b, zone: z, mid, n } = m;
    $('calendar').disabled =
      s.t < m.now || ['rain', 'cloud', 'poor', 'low', 'light', 'phase', 'obstacle'].includes(s.reason);
    $('calendar').title = $('calendar').disabled
      ? 'Keine geeignete volle Stunde'
      : n.peak?.t === m.t
        ? 'Empfohlenes Fenster speichern'
        : 'Ausgewählte Stunde speichern';
    const next = s.alt < 0 ? m.e.nextRise(b, mid) : null;
    const rise =
      s.alt < 0 ? (next ? 'Aufgang ' + stamp(next, z) : 'Kein Aufgang in 7 Tagen') : altitude(b, s);
    // Match the dial's overhead projection, with east on the left.
    const pointer =
      b === 'Stars'
        ? icon('location', 17)
        : s.alt < 0
          ? icon('clock', 17)
          : `<i style="transform:rotate(${-s.az}deg)">${icon('arrow', 17)}</i>`;
    $('bearing').innerHTML = `${pointer} ${bearing(b, s)} · ${rise}`;
    $('sky').setAttribute('aria-label', display(s, b, z));
    $('selected').innerHTML =
      `<div><strong>${date(s.t, z)} · ${range(s.t, s.t + H, z)}</strong> · ${s.t < m.now ? 'Bereits begonnen' : reasons[s.reason]} <span>· ${phase(moon.phase)} (${num(moon.fraction * 100, ' %')})</span></div>
      <div>${weatherSymbol(s)} ${weatherName(s)}${s.cloud == null ? '' : ' · ' + num(s.cloud, ' %', 1)} ${icon('drop', 15)} ${s.rain == null ? 'Niederschlag unbekannt' : num(s.rain, ' mm', 2)}</div>`;
    const windows = n.windows.map((w) => range(w.start, w.end, z)).join(', ');
    const reason =
      s.t < m.now ? (s.t + H > m.now ? 'Laufende Stunde' : 'Vergangene Stunde') : reasons[s.reason];
    $('explain').innerHTML =
      `<p><b>${stamp(mid, z)} Uhr · ${reason}${s.score != null && s.t >= m.now ? ' · ' + s.score + ' Punkte' : ''}</b><br>
      Die Sonne steht bei ${deg(s.sun)}, der Mond bei ${deg(s.moon)} (${num(s.fraction * 100, ' %')} beleuchtet). 
      ${b === 'Stars' ? tips.Stars : name[b] + ' steht bei ' + deg(s.alt) + ' Höhe und ' + deg(s.az) + ' Azimut.'}
      ${s.cloud == null || s.rain == null ? 'Für diese Stunde fehlt eine nutzbare Wetterprognose.' : 'Prognose für ' + range(s.t, s.t + H, z) + ' · ' + cloud(s) + ' Bewölkung, ' + num(s.rain, ' mm', 2) + ' Niederschlag. ' + (s.temperature != null ? num(s.temperature, ' °C', 1) + ' ' : '') + (s.wind != null ? 'Wind ' + num(s.wind, ' km/h', 1) : '')}</p>
      <p>Astronomisch sichtbar · ${windows || 'Keine passende volle Stunde mehr.'}
      <br>${n.peak ? 'Empfehlung · ' + range(n.startTime, n.endTime, z) + ' · ' + reasons[n.quality] + ' · Ø ' + num(n.mean) + ' Punkte' : outlook(n, b, z).lead}</p>`;
  }
  function bodyTable(m, moon) {
    const { mid, zone: z, n } = m;
    $('bodyTable').innerHTML =
      `<p>${phase(moon.phase)} · Phasenwinkel im Zyklus ${deg(moon.phase)} · ${num(moon.fraction * 100, ' %')} beleuchtet</p>
      <div class="scroll"><table><caption>${stamp(mid, z)} Uhr · ${esc(z)}</caption><thead><tr><th>Objekt</th><th>Höhe</th><th>Azimut</th><th>Lichtanteil</th><th>mag</th><th>Aufgang</th><th>Untergang</th></tr></thead><tbody>` +
      ['Sun', ...Ephemeris.bodies]
        .map((body) => {
          const obj = m.e.detail(body, mid);
          const times = (d) =>
            m.e
              .crossings(body, n.start, n.end, d)
              .map((t) => stamp(t, z))
              .join(', ') || '–';
          const upcoming = obj.alt < 0 ? m.e.nextRise(body, mid) : null;
          return `<tr><th>${name[body]}</th><td>${deg(obj.alt)}</td><td>${deg(obj.az)}</td><td>${num(100 * obj.fraction, ' %')}</td><td>${num(obj.mag, '', 1)}</td><td>${upcoming ? 'Nächster · ' + stamp(upcoming, z) : times(1)}</td><td>${times(-1)}</td></tr>`;
        })
        .join('') +
      '</tbody></table></div><small>– kein Ereignis im Zeitraum von Mittag bis Mittag. Bei Objekten unter dem Horizont wird bis zu sieben Tage vorausgesucht.</small>';
  }
  function chart(m) {
    const objects = m.tracks.map(({ color }, i) => {
      const b = i === 0 ? 'Moon' : m.body;
      return { ...m.e.detail(b, m.mid), name: name[b], color: color.slice(0, 7) };
    });
    const tracks = [...m.tracks];
    for (const { track } of m.slot.passes || [])
      tracks.push({ path: track, flight: true, zone: m.zone, color: '#ffd084' });
    SkyChart.draw($('sky'), {
      objects,
      tracks,
      stars: m.e.stars(m.mid),
      labels: ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'],
    });
  }
  function dialog(title, content, wide = false) {
    $('modalTitle').textContent = title;
    $('modal').innerHTML = content;
    $('dialog').classList.toggle('wide', wide);
    $('dialog').showModal();
    $('dialog').scrollTop = 0;
  }
  function mapHelp(m) {
    const { slot, body, mid, zone } = m;
    if (body === 'ISS' && !slot.pass)
      return dialog('ISS auf der Himmelskarte', '<p>Wähle in der Nachtübersicht eine Stunde mit ISS-Symbol. Die Karte zeigt die Flugbahn mit Zeitmarken und einem Pfeil in Flugrichtung.</p>');
    const stars = body === 'Stars';
    const below = !stars && slot.alt < 0;
    const alt = stars ? 90 : slot.alt;
    const rad = (alt * Math.PI) / 180;
    const x = 150 + 110 * Math.cos(rad),
      y = 138 - 110 * Math.sin(rad);
    const example = stars
      ? 'Schau gerade nach oben. Die Sterne in der Kartenmitte stehen am höchsten.'
      : below
        ? subject(body) +
          ' steht unter dem Horizont und erscheint deshalb gerade nicht auf der Karte. Wähle mit dem Zeitregler eine andere Stunde.'
        : 'Schau nach ' +
          dir(slot.az) +
          '. ' +
          subject(body) +
          ' steht etwa ' +
          deg(alt) +
          ' über dem Horizont.' +
          (alt >= 10 && alt < 80
            ? ' Eine Faust am ausgestreckten Arm deckt etwa 10° ab. Zähle vom Horizont aus ' +
              (Math.round(alt / 10) === 1
                ? 'eine Faustbreite'
                : 'etwa ' + Math.round(alt / 10) + ' Faustbreiten') +
              ' nach oben.'
            : '');
    const place = m.manual ? 'an deinem gewählten Standort' : 'in ' + esc(m.place.title);
    dialog(
      'Wo bin ich auf der Karte?',
      `
      <div class="mapGuide">
      <p><strong>Du stehst ${place} unter der Himmelskuppel.</strong> Die Karte zeigt den Himmel aus deiner Sicht. Dein Standort ist der Ausgangspunkt für alle Blickrichtungen. Deshalb ist er im Kreis nicht als Punkt eingezeichnet.</p>
      <svg viewBox="0 0 300 180" aria-hidden="true">
        <path d="M40 138 A110 110 0 0 1 260 138Z" fill="var(--soft)" stroke="var(--muted)"/>
        <path d="M150 28V138" stroke="var(--muted)" stroke-dasharray="3 4"/>
        <path d="M22 138H278" stroke="var(--muted)"/>
        <g fill="var(--ink)" text-anchor="middle" font-size="13">
          <text x="150" y="17">Zenit · 90°</text><text x="66" y="155">Horizont · 0°</text>
          <text x="150" y="176" fill="var(--gold)" font-weight="700">Du</text>
        </g>
        <g stroke="var(--gold)" stroke-width="2" stroke-linecap="round">
          ${below ? '' : `<path d="M150 138L${x} ${y}" stroke-dasharray="4 4"/><circle cx="${x}" cy="${y}" r="4" fill="var(--gold)"/>`}
          <circle cx="150" cy="138" r="4" fill="var(--gold)"/>
          <path d="M150 142v10m-7-6h14m-12 13 5-7 5 7" fill="none"/>
        </g>
      </svg>
      <p><strong>${name[body]} · ${stamp(mid, zone)} Uhr</strong><br>${example}</p>
      <p><strong>Vom Rand zur Mitte</strong><br>Am Kreisrand blickst du geradeaus zum Horizont. Auf halbem Weg zur Mitte schaust du 45° nach oben. Die Mitte ist der Zenit, genau über deinem Kopf.</p>
      <p><strong>Warum ist Osten links?</strong><br>Halte das Display über deinen Kopf, mit dem Bildschirm zu dir. Drehe es so, dass das N nach Norden zeigt. Beim Blick von unten liegt Osten links. ${!below && !stars ? 'Der Pfeil unter der Karte zeigt zum passenden Rand. ' : ''}Die Karte dreht sich nicht automatisch mit.</p>
      <p><strong>Was zeigen die Linien?</strong><br>Feine Linien verbinden Sterne zu Figuren. Gestrichelte Bahnen zeigen, wie der Mond und der gewählte Planet über den Himmel ziehen. Die Karte zeigt die berechneten Positionen auch bei Wolken.</p>
      </div>`,
    );
  }
  function riseLabel(m, s) {
    const next = m.e.nextRise(m.body, s.t + H / 2);
    return next ? stamp(next, m.zone) : 'Keiner in 7 Tagen';
  }
  function table(m) {
    const z = m.zone;
    if (m.body === 'ISS') {
      const rows = m.n.slots.filter((s) => s.pass).map((s) =>
        `<tr><td><button class="link" data-time="${s.t}">${date(s.t, z)} · ${passTimes(s, z)}</button></td><td>${passPosition(s, z)}</td><td>${range(s.t, s.t + H, z)}</td><td>${cloud(s)}</td><td>${num(s.rain, ' mm', 2)}</td></tr>`);
      return dialog('ISS · Nacht vom ' + date(m.n.start, z), rows.length
        ? `<div class="scroll"><table><thead><tr><th>Überflug</th><th>Blickrichtung</th><th>Wetterstunde</th><th>Wolken</th><th>Regen</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`
        : '<p>Keine passenden Überflüge für diese Nacht.</p>', true);
    }
    dialog(
      'Stundentabelle · ' + date(m.n.start, z),
      `<p>${name[m.body]} · ${esc(z)} · Position zur Stundenmitte</p><div class="scroll"><table><thead><tr><th>Ortszeit</th><th>Sonne</th><th>Richtung</th><th>Höhe</th><th>Wolken</th><th>Regen</th><th>Wertung</th><th>Nächster Aufgang</th></tr></thead><tbody>` +
        m.n.slots
          .map(
            (s) =>
              `<tr class="${s.t === m.t ? 'chosen' : ''}"><td><button class="link" data-time="${s.t}">${stamp(s.t + H / 2, z)}</button></td><td>${deg(s.sun)}</td><td>${bearing(m.body, s)}</td><td>${deg(s.alt)}</td><td>${cloud(s)}</td><td>${num(s.rain, ' mm', 2)}</td><td>${s.t < m.now ? '–' : reasons[s.reason] + (s.score != null ? ' · ' + s.score : '')}</td><td>${s.alt < 0 ? riseLabel(m, s) : '–'}</td></tr>`,
          )
          .join('') +
        '</tbody></table></div><small>– keine Daten oder bereits begonnene Stunde</small>',
      true,
    );
    const row = $('modal').querySelector('.chosen');
    if (row) row.scrollIntoView({ block: 'center', inline: 'nearest' });
  }
  function results(m, input, list, message) {
    if (input === $('town')) $('townPanel').scrollTop = 0;
    const empty = !input.value.trim();
    const count = list.length ? list.length + (empty ? ' Vorschläge' : ' Treffer') : message ? '' : 'Keine Treffer';
    $('count').textContent = [count, message].filter(Boolean).join(' · ');
    $('results').innerHTML = list.map((p) => {
      const id = esc(Places.id(p));
      const badge = Sternenparks.badge(p);
      const meta = badge ? badge.shortCategory + ' · ' + badge.region
        : [p.label, p.geo && (num(p.lat, '° N', 2) + ' · ' + num(p.lon, '° O', 2))].filter(Boolean).join(' · ');
      return `<div role="row"><div role="gridcell"><button class="parkPlace" data-place="${id}">
        ${badge ? '<i class="parkIcon">' + icon('meteor', 17) + '</i>' : ''}
        <span><b>${esc(p.title)}</b><small class="parkMeta">${esc(meta)}</small></span></button></div>
        <div role="gridcell"><button data-fav="${id}" aria-label="${esc(p.title)} als Favorit" aria-pressed="${m.fav.includes(Places.id(p))}">${icon('star', 18)}</button></div></div>`;
    }).join('');
  }
  function closeLocation(m) {
    if (!m.search) return;
    m.search.dispose();
    m.search = null;
    const town = $('town');
    $('townPanel').hidden = true;
    $('townPanel').replaceChildren();
    town.value = m.place.title;
    town.setAttribute('aria-expanded', 'false');
    town.setAttribute('aria-controls', 'townPanel');
    $('eventLocation').hidden = true;
    $('eventLocation').replaceChildren();
    $('changeEventTown').setAttribute('aria-expanded', 'false');
  }
  function addPlaceSearch(select, choose) {
    const box = document.createElement('details');
    const key = select.id + 'Search';
    box.className = 'morePlaces';
    box.innerHTML = `<summary>Weiteren Ort suchen</summary>
      <input type="search" autocomplete="off" id="${key}" aria-label="Ort suchen" aria-controls="${key}Results" placeholder="Ort oder Sternenpark suchen">
      <small role="status"></small><div id="${key}Results"></div>`;
    select.closest('label').after(box);
    const input = box.querySelector('input'), list = box.querySelector('div');
    const lookup = PlaceSearch.bind(input, (places, message) => {
      box.querySelector('small').textContent = message || (places.length ? '' : 'Keine Treffer');
      list.replaceChildren(...places.map((p) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.place = Places.id(p);
        button.textContent = [p.title, p.label, p.geo && (num(p.lat, '° N', 2) + ' · ' + num(p.lon, '° O', 2))]
          .filter(Boolean).join(' · ');
        return button;
      }));
    });
    box.ontoggle = () => { if (box.open) input.focus(); };
    list.onclick = (event) => {
      event.stopPropagation();
      const p = lookup.find(event.target.dataset.place);
      if (!p) return;
      box.open = false;
      select.focus();
      choose(p);
    };
  }
  function location(m, inline = false) {
    const panel = inline ? $('eventLocation') : $('townPanel');
    if (!panel.hidden) return;
    closeLocation(m);
    const field = `<label class="search">${icon('search')}<input type="search" id="search" autocomplete="off" aria-controls="results" aria-label="Ort suchen" placeholder="Ort oder Sternenpark suchen"></label>`;
    panel.innerHTML = `${inline ? field : ''}
      <div class="parkBar"><button type="button" id="onlyParks" aria-pressed="false">${icon('meteor', 16)}Nur Sternenparks</button><a class="parkGuide" href="${m.root}wissen/sternenparks.html#guide" aria-label="Was ist ein Sternenpark?">${icon('info', 18)}<span>Was ist ein Sternenpark?</span></a>
        ${inline ? '' : '<button id="closeLocation" aria-label="Ortssuche schließen">' + icon('close', 17) + '</button>'}</div>
      <small id="count" role="status"></small><div id="results" role="grid" aria-label="Ortsvorschläge"></div>
      <button id="geo">${icon('location')} Standort verwenden</button><small><span id="error" role="status" data-nosnippet></span></small>
      <details><summary>Koordinaten eingeben</summary><form id="coordinates">
      <label>Breite (°)<input id="lat" type="number" step="any" min="-90" max="90" required></label>
      <label>Länge (°)<input id="lon" type="number" step="any" min="-180" max="180" required></label>
      <label>Höhe (m)<input id="height" type="number" step="any" min="-500" max="9000" value="0"></label>
      <button>Übernehmen</button></form><small>Koordinaten bleiben im Browser. Wir gewichten bis zu drei Vorhersagepunkte nach Entfernung. Die Zeitzone kommt vom nächsten Punkt. Ohne Punkt im Umkreis von 50 km gilt UTC ohne Wetterwertung.</small></details>`;
    panel.hidden = false;
    const input = $(inline ? 'search' : 'town');
    if (inline) {
      $('changeEventTown').setAttribute('aria-expanded', 'true');
      input.focus({ preventScroll: true });
    } else {
      input.value = '';
      input.setAttribute('aria-expanded', 'true');
      input.setAttribute('aria-controls', 'results');
    }
    m.search = PlaceSearch.bind(input, (list, message) => results(m, input, list, message), () => ({
      favorites: m.fav, onlyParks: $('onlyParks').getAttribute('aria-pressed') === 'true',
    }));
  }
  function menu(m) {
    dialog(
      'Menü',
      `<div class="menu"><button data-anchor="map">Himmelskarte</button><button data-anchor="nights">Nachtübersicht</button><button data-anchor="astroPanel">Plan the night (Astrofotografie)</button><button data-anchor="special">Himmelskalender</button><button data-anchor="objects">Was kann ich sehen?</button>
      <button data-anchor="why">Sicht zur gewählten Stunde</button><button data-anchor="sources">Daten und Quellen</button>
      <a href="${m.root}wissen/astronomische-daemmerung.html#guide">Astronomische Dämmerung</a>
      <a href="${m.root}wissen/sternenparks.html#guide">Sternenparks in Deutschland</a>
      <label><input id="motion" type="checkbox" ${document.body.classList.contains('still') ? 'checked' : ''}> Bewegung reduzieren</label></div>`,
    );
  }
  function copyDialog(title, description, link, options = '') {
    dialog(title, `<p>${esc(description)}</p>${options}
      <input id="url" aria-label="Link" readonly value="${esc(link)}">
      <button id="copy" aria-live="polite">Link kopieren</button>`);
    const input = $('url'), copy = $('copy');
    input.onclick = () => input.select();
    copy.onclick = async () => {
      input.select();
      const value = input.value;
      try {
        await navigator.clipboard.writeText(value);
        if (input.value === value) copy.textContent = 'Kopiert';
      } catch {
        if (input.value === value) copy.textContent = 'Link markiert · bitte kopieren';
      }
    };
  }
  function share(link, publicStation) {
    copyDialog('Himmel teilen', publicStation
      ? `Der Link zeigt den nächstgelegenen öffentlichen Ort im Verzeichnis (${publicStation.title}). Deine Koordinaten bleiben privat.`
      : 'Der Link enthält Ort, Beobachtungsziel und Stunde.', link);
  }
  function calendarDialog({ heading = 'Im Kalender speichern', items, zone, onDownload, validate }) {
    if (!items?.length) return false;
    const first = items[0];
    const when = items.length === 1
      ? CalendarExport.rangeLabel(first.start, first.end, zone)
      : `${items.length} sichtbare Abschnitte · ${CalendarExport.rangeLabel(first.start, items.at(-1).end, zone)}`;
    const googleLinks = items
      .map((item, i) => {
        const href = CalendarExport.googleUrl(item);
        const label = items.length === 1
          ? 'In Google Kalender öffnen ↗'
          : `Google Kalender · Abschnitt ${i + 1} (${T.label(item.start, zone)}–${T.label(item.end, zone)} Uhr) ↗`;
        return `<a${i === 0 ? ' id="googleCalendar"' : ''} class="calGoogle" data-segment="${i}" target="_blank" rel="noreferrer" href="${esc(href)}">${icon('bell', 18)}${esc(label)}</a>`;
      })
      .join('');
    dialog(
      heading,
      `<p class="calSummary"><strong>${esc(first.title)}</strong><span>${esc(when)}</span></p>
      <div class="calActions">
        ${googleLinks}
        <button type="button" id="downloadIcs" class="calIcs">${icon('calendar', 18)}Als Kalenderdatei (.ics) speichern</button>
      </div>
      <p class="calNote">Auf Android öffnet der Link direkt die Google-Kalender-App mit deinen Standard-Erinnerungen. Es werden nur Titel, Zeitraum, Beschreibung und der Stationsname übergeben.</p>`,
    );
    const guard = () => !validate || validate();
    for (const link of $('modal').querySelectorAll('.calGoogle')) {
      link.onclick = (ev) => {
        if (!guard()) {
          ev.preventDefault();
          $('dialog').close();
        }
      };
    }
    $('downloadIcs').onclick = () => {
      if (!guard()) {
        $('dialog').close();
        return;
      }
      onDownload();
      if ($('dialog').open) $('dialog').close();
    };
    return true;
  }
  function eventButtons(placeOnly = false) {
    const plain = placeOnly ? '' : `<button type="button" data-share-event="plain">${icon('share', 17)}Teilen</button>\n      `;
    return plain + `<button type="button" data-share-event="place" aria-haspopup="dialog">${icon('pin', 17)}Mit Ort teilen</button>`;
  }
  function resultButton(title, index, published = false) {
    const label = esc(title + ' teilen');
    return `<button type="button" class="square shareResult" aria-label="${label}" title="${label}"
      data-share-result="${index}"${published ? ' data-share-event="plain"' : ''}>${icon('share', 18)}</button>`;
  }
  async function shareResult(title, url, note) {
    if (!url) {
      dialog('Überflug teilen', '<p>' + esc(note) + '</p>');
      return;
    }
    if (!note && await nativeShare(title, url)) return;
    copyDialog('Ereignis teilen', title + (note ? ' · ' + note : ''), url);
    if (note && navigator.share) {
      $('copy').insertAdjacentHTML('beforebegin', '<button id="nativeShare">Teilen</button>');
      $('nativeShare').onclick = async () => {
        const button = $('nativeShare');
        const sent = await nativeShare(title, url);
        if (button.isConnected && sent) $('dialog').close();
        else button.remove();
      };
    }
  }
  async function nativeShare(title, url) {
    if (!navigator.share) return false;
    try {
      await navigator.share({ title, url });
      return true;
    } catch (error) {
      // Dismissing the native sheet is intentional. Other failures need the copy fallback.
      return error.name === 'AbortError';
    }
  }
  async function shareEvent(page, mode, station) {
    // Resolve from the site's canonical address, including when opened from disk.
    const url = new URL(page.path, document.querySelector('link[rel=canonical]').href);
    url.search = url.hash = '';
    if (mode === 'plain') {
      if (!await nativeShare(page.title, url.href))
        copyDialog('Ereignis teilen', page.title + ' · Ohne Ortsangabe', url.href);
      return;
    }
    const choices = new Map([...PlaceSearch.shortcuts(), ...Sternenparks.all()].map((p) => [Places.id(p), p]));
    if (station) choices.set(Places.id(station), station);
    const options = [...choices].sort((a, b) => a[1].title.localeCompare(b[1].title, 'de'))
      .map(([id, p]) => `<option value="${esc(id)}">${esc(p.title)}</option>`).join('');
    copyDialog('Mit Ort teilen', page.title, '',
      `<label class="shareStation">Beobachtungsort
        <select id="shareStation"><option value="">Ort auswählen</option>${options}</select>
      </label><p class="sharePrivacy">Der Link enthält den gewählten Ort, bei Suchtreffern auch dessen Koordinaten. Dein GPS-Standort bleibt privat.</p>`);
    const select = $('shareStation'), input = $('url'), copy = $('copy');
    if (navigator.share) copy.insertAdjacentHTML('beforebegin', '<button id="nativeShare">Teilen</button>');
    const native = $('nativeShare');
    select.value = station ? Places.id(station) : '';
    select.onchange = () => {
      const selected = choices.get(select.value);
      if (selected) url.hash = Places.writePlace(url.searchParams, selected);
      input.value = selected ? url.href : '';
      input.hidden = copy.disabled = !selected;
      if (native) native.disabled = !selected;
      copy.textContent = 'Link kopieren';
    };
    select.onchange();
    addPlaceSearch(select, (p) => {
      const id = Places.id(p);
      if (!choices.has(id)) select.add(new Option(p.title, id));
      choices.set(id, p);
      select.value = id;
      select.selectedOptions[0].textContent = p.title;
      select.onchange();
    });
    if (native) native.onclick = async () => {
      if (await nativeShare(page.title, input.value)) {
        if (native.isConnected) $('dialog').close();
      } else {
        native.remove();
        input.select();
      }
    };
  }
  return {
    name,
    weatherName,
    weatherSymbol,
    forecastSources,
    tips,
    slug,
    overview,
    hour,
    revealHour,
    chart,
    mapHelp,
    menu,
    location,
    closeLocation,
    table,
    share,
    calendarDialog,
    resultButton,
    shareResult,
    eventButtons,
    shareEvent,
    addPlaceSearch,
    importError: () => {
      $('importError').textContent =
        'Bitte wähle eine aktuelle Laufwetter-Datei für diese Station mit Ausgabezeit oder index.json und points.bin aus demselben aktuellen Vorhersagelauf.';
    },
    manual: 'Eigener Standort',
    event: (m) =>
      name[m.body] +
      ' beobachten · ' +
      m.place.title +
      (['good', 'marginal'].includes(m.slot.reason) ? ' · ' + reasons[m.slot.reason] : ' · Wetter offen'),
    geoError: () => {
      if ($('error'))
        $('error').textContent =
          'Standort nicht verfügbar. Bitte wähle einen Ort oder gib Koordinaten ein.';
    },
  };
})();
