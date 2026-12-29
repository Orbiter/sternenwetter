// Weather facets operate on the same local plans that the calendar exports.
globalThis.EventWeather = (() => {
  const T = NightTime,
    H = T.H;
  const $ = (id) => document.getElementById(id);
  const number = (x) => x.toLocaleString('de-DE');
  const outsideForecast = (row) => row.weather?.reason === 'outside' || row.weather?.reason === 'before';
  const grade = (r) => (r.blocked ? 'bad' : r.recommended ? r.weather.reason : null);
  const labels = { good: 'Gut', marginal: 'Möglich', bad: 'Ungünstig', outside: 'Astronomische Planung' };
  const modeNames = {
    weather: 'Mit Wetterfenster',
    local: 'Astronomisch sichtbar',
    all: 'Alle Ereignisse',
  };
  const reason = {
    good: 'Gute Bedingungen',
    marginal: 'Eingeschränkt geeignet',
    cloud: 'Zu viele Wolken',
    rain: 'Niederschlag',
    poor: 'Ungünstige Bedingungen',
  };
  function select(base, scope, preference, quality) {
    const groups = { good: [], marginal: [], bad: [] };
    const local = [],
      weather = [],
      outside = [];
    for (const r of base) {
      if (!r.peak) continue;
      local.push(r);
      if (outsideForecast(r)) outside.push(r);
      const g = grade(r);
      if (!g) continue;
      groups[g].push(r);
      if (preference === 'any' || (preference === 'clear' ? Ranking.clear(r.weather) : r.recommended))
        weather.push(r);
    }
    const mode = scope || (weather.length ? 'weather' : local.length ? 'local' : 'all');
    const choices = { weather, local, all: base };
    // Plans outside the forecast stay below the weather matches. They never
    // qualify for a weather rating, its count or the weather export.
    const matches = quality === 'outside' ? outside : quality ? groups[quality] : choices[mode];
    const supplement = mode === 'weather' && quality !== 'outside' && outside.length > 0;
    const filtered = supplement ? matches.concat(outside) : matches;
    const allOutside = outside.length > 0 && local.length === outside.length;
    const plansOnly = filtered.length > 0 && filtered.length === outside.length;
    const weatherExport = supplement && !allOutside;
    // In the chronological local view, a plan before the first hour remains
    // at the start. Only dates beyond the last forecast hour form a tail.
    let splitAt = -1;
    if (!plansOnly && outside.length) {
      if (supplement) splitAt = matches.length;
      else if (mode === 'local') splitAt = filtered.findIndex((r) => r.weather?.reason === 'outside');
    }
    return {
      mode,
      choices,
      groups,
      outside,
      matches,
      filtered,
      allOutside,
      plansOnly,
      weatherExport,
      splitAt,
    };
  }

  function hasForecast(m) {
    return m.status === 'fresh' && Laufwetter.fresh(m.forecast, m.now) && m.forecast.end > m.now;
  }
  function forecastText(m) {
    if (m.status === 'loading') return 'Wetterdaten werden geladen …';
    if (m.status === 'far')
      return 'Die Wetterstation ist zu weit entfernt. Es gibt nur astronomische Planungszeiten.';
    if (!hasForecast(m))
      return 'Keine aktuelle Prognose für diesen Standort. Die Wetterbewertung steht noch aus.';
    const { start, end } = m.forecast;
    const duration = Math.floor((end - Math.max(start, m.now)) / H);
    const days = Math.floor(duration / 24),
      hours = duration % 24;
    const span =
      [days && days + (days === 1 ? ' Tag' : ' Tage'), hours && hours + '\u00a0Std.']
        .filter(Boolean)
        .join(' ') || 'unter 1 Std.';
    return (
      'Laufwetter · bis ' +
      T.fmt(end, m.zone, { day: 'numeric', month: 'short', year: 'numeric' }) +
      ', ' +
      T.label(end, m.zone) +
      ' Uhr (' +
      span +
      ')'
    );
  }
  function nextText(row, m, title) {
    const z = m.zone;
    const date = T.fmt(row.at, z, { day: 'numeric', month: 'short' });
    const day =
      T.noon(row.at, z) === T.noon(m.now, z)
        ? 'Heute'
        : T.noon(row.at, z) === T.noon(m.now, z, 1)
          ? 'Morgen'
          : date;
    return day + ' um ' + T.label(row.at, z) + ' Uhr · ' + title(row.e);
  }
  function init(change) {
    const buttons = (selector) => [...document.querySelectorAll(selector)];
    const modes = buttons('[data-scope]'),
      profiles = buttons('[data-sky-choice]'),
      grades = buttons('[data-grade]');
    for (const el of buttons('#special [data-sky]')) el.innerHTML = weatherIcon(el.dataset.sky);
    let scope = null,
      preference = 'gaps',
      quality = null,
      beforeGrade;
    function set(next, pref, filter = null) {
      const redo = (preference === 'clear') !== (pref === 'clear');
      scope = next;
      preference = pref;
      quality = filter;
      change(redo);
    }
    for (const el of modes)
      el.onclick = () => set(el.dataset.scope, el.dataset.scope === 'weather' ? preference : 'gaps');
    for (const el of profiles) el.onclick = () => set('weather', el.dataset.skyChoice);
    const later = $('laterPlans');
    for (const el of [...grades, later])
      el.onclick = () => {
        const g = el.dataset.grade || 'outside';
        if (!quality) beforeGrade = { scope, preference };
        if (quality === g) set(beforeGrade.scope, beforeGrade.preference);
        else if (g === 'outside') set('local', 'gaps', g);
        else set('weather', g === 'bad' ? 'any' : 'gaps', g);
      };
    function render(base, m, title) {
      const {
        mode,
        groups,
        choices,
        outside,
        matches,
        filtered,
        allOutside,
        plansOnly,
        weatherExport,
        splitAt,
      } = select(base, scope, preference, quality);
      const onlyOutside = quality === 'outside';
      const rated = mode === 'weather';
      const toggle = onlyOutside || !allOutside || base.length > outside.length;
      later.hidden = !outside.length && !onlyOutside;
      later.disabled = !toggle;
      later.setAttribute('aria-pressed', onlyOutside);
      later.querySelector('span').textContent =
        number(outside.length) + (outside.length === 1 ? ' Termin' : ' Termine') + ' ohne Wetterprognose';
      later.querySelector('small').textContent = toggle ? (onlyOutside ? 'Zurück' : 'Nur diese') : '';
      $('weatherGrades').hidden = allOutside || onlyOutside;

      const weatherName = preference === 'any' ? 'Mit Wetterdaten' : modeNames.weather;
      $('weatherModeLabel').textContent = weatherName;
      for (const el of modes) {
        const id = el.dataset.scope;
        el.setAttribute('aria-pressed', mode === id);
        el.querySelector('b').textContent = number(choices[id].length);
      }
      for (const el of profiles)
        el.setAttribute(
          'aria-pressed',
          mode === 'weather' && !quality && preference === el.dataset.skyChoice,
        );
      for (const el of grades) {
        const g = el.dataset.grade;
        el.setAttribute('aria-pressed', quality === g);
        el.querySelector('b').textContent = hasForecast(m) ? number(groups[g].length) : '–';
        el.disabled = !groups[g].length && quality !== g;
      }
      const next = $('nextWeather');
      const first =
        quality || preference === 'clear'
          ? filtered.find((r) => r.recommended)
          : groups.good[0] || groups.marginal[0];
      next.hidden = !first;
      if (first) {
        next.dataset.quality = grade(first);
        next.querySelector('b').textContent =
          grade(first) === 'good' ? 'Nächste gute Gelegenheit' : 'Nächste Chance mit Einschränkungen';
        next.querySelector('span').textContent = nextText(first, m, title);
      }
      let notice = '';
      if (plansOnly) {
        notice =
          allOutside || onlyOutside
            ? 'Die Zeiten sind astronomisch berechnet. Prüfe das Wetter kurz vor der Beobachtung.'
            : 'Zur Wetterauswahl passt aktuell kein Termin. Die übrigen Termine liegen außerhalb der Wettervorhersage.';
      } else if (onlyOutside && !outside.length) {
        notice = 'Keine Planungszeiten außerhalb der Vorhersage gefunden.';
      } else if (base.length && !scope && !choices.weather.length) {
        if (!choices.local.length)
          notice =
            'Für diese Auswahl gibt es hier keine Beobachtungszeit. Du siehst alle passenden Ereignisse.';
        else {
          const why = groups.bad.length
            ? 'Das Wetter ist bei allen bewerteten Terminen ungünstig.'
            : 'Für diese Termine fehlen aktuelle Wetterdaten.';
          notice = why + ' Du siehst alle astronomisch sichtbaren Termine.';
        }
      } else if (base.length && !filtered.length) {
        notice =
          mode === 'local'
            ? 'Für diese Auswahl ist am gewählten Ort keine Beobachtung möglich.'
            : preference === 'clear'
              ? 'Keine gute Beobachtungszeit bei klarem Himmel. Probiere „Wolkenlücken“.'
              : 'Keine Termine mit dieser Wetterauswahl. „Astronomisch sichtbar“ zeigt auch Zeiten ohne Prognose.';
      }
      $('weatherNotice').textContent = notice;
      $('weatherNotice').hidden = !notice;
      const label = plansOnly
        ? 'Astronomische Planung'
        : quality
          ? labels[quality]
          : rated
            ? weatherName
            : modeNames[mode];
      const mixed = rated && matches.length > 0 && outside.length > 0;
      const condition = quality
        ? label.toLocaleLowerCase('de-DE')
        : preference === 'any'
          ? 'mit Wetterdaten'
          : 'mit Wetterfenster';
      $('eventBreakdown').textContent =
        (mixed
          ? number(matches.length) +
            ' ' +
            condition +
            ' · ' +
            number(outside.length) +
            (outside.length === 1 ? ' Planungszeit' : ' Planungszeiten')
          : label) +
        ' · ' +
        m.zone;
      $('exportLabel').textContent = weatherExport
        ? 'Wetterfenster speichern'
        : plansOnly
          ? filtered.length === 1
            ? 'Planungszeit speichern'
            : 'Planungszeiten speichern'
          : 'Termine speichern';
      const filterLabel = quality ? labels[quality] : rated
        ? { clear: 'Klarer Himmel', gaps: 'Wolkenlücken', any: 'Alle Wetterlagen' }[preference]
        : modeNames[mode];
      return { mode, filterLabel, filtered, exportRows: weatherExport ? matches : filtered, splitAt };
    }
    return {
      count(list, mode) {
        return select(list, mode, preference, quality).filtered.length;
      },
      get clearOnly() {
        return preference === 'clear';
      },
      get sharedPreference() {
        return scope === 'weather' ? preference : null;
      },
      get all() {
        return scope === 'all';
      },
      reset(next = 'all', nextPreference = 'gaps') {
        const redo = preference === 'clear';
        scope = next;
        quality = null;
        preference = nextPreference;
        return redo;
      },
      render,
    };
  }

  function description(w) {
    return (
      reason[w.reason] + ' · ' + German.weatherName(w) + (w.rain > 0 ? ' · ' + number(w.rain) + ' mm' : '')
    );
  }
  function range(span, z, seconds = false) {
    const time = (t) =>
      seconds
        ? T.fmt(t, z, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
        : T.label(t, z);
    const overnight = T.noon(span.start, z) !== T.noon(span.end, z);
    const stamp = (t) =>
      (overnight ? T.fmt(t, z, { day: '2-digit', month: '2-digit' }) + ' ' : '') + time(t);
    return stamp(span.start) + '–' + stamp(span.end) + ' Uhr';
  }
  function timeline(r, m) {
    const { forecast: f, now, zone: z } = m;
    const center = r.weather.t;
    const begin = Math.max(f.start, Math.floor(now / H) * H);
    const start = Math.max(begin, Math.min(center - 3 * H, f.end - 7 * H));
    const cells = [];
    for (let t = start; t < Math.min(start + 7 * H, f.end); t += H) {
      const w = r.weatherHours.get(t);
      const values = w || Laufwetter.slot(f, t);
      const available = values.cloud != null && values.rain != null;
      const excluded = w && r.clearOnly && !Ranking.clear(w);
      const quality =
        w && !excluded ? (w.reason === 'good' || w.reason === 'marginal' ? w.reason : 'bad') : 'none';
      const detail = excluded
        ? description(w) + ' · Erfüllt „Klarer Himmel“ nicht'
        : w
          ? description(w)
          : !available
            ? 'Wetterdaten unvollständig'
            : German.weatherName(values) +
              (values.rain > 0 ? ' · ' + number(values.rain) + ' mm' : '') +
              ' · Keine passende Beobachtungszeit';
      const label =
        T.fmt(t, z, { day: '2-digit', month: '2-digit' }) + ' ' + T.label(t, z) + ' Uhr · ' + detail;
      const clock = T.label(t, z, true).split(' ');
      const sun = m.e.position('Sun', t + H / 2).geometric;
      let marker = '';
      for (const fixed of r.segments || [r.phase]) {
        if (!fixed || fixed.end <= t || fixed.start >= t + H) continue;
        const left = 100 * Math.max(0, (fixed.start - t) / H);
        const right = 100 * Math.max(0, (t + H - fixed.end) / H);
        marker += '<i class="phaseBar" style="left:' + left + '%;right:' + right + '%"></i>';
      }
      cells.push(`<button data-quality="${quality}" aria-label="${label}" aria-pressed="false" ${t === center ? 'aria-current="true"' : ''}>
        <span>${clock[0]}${clock[1] ? '<small>' + clock[1] + '</small>' : ''}</span>${German.weatherSymbol({ ...values, sun })}${marker}
      </button>`);
    }
    const fixed =
      r.phase && !r.segments && r.phase.end > r.phase.start
        ? '<span class="phaseLabel">Ereignis · ' +
          range(r.phase, z, ['mutual', 'starlink', 'iss', 'satellite'].includes(r.e.kind)) +
          '</span>'
        : '';
    const segment =
      r.segments?.length === 1
        ? '<span class="phaseLabel">Sichtbarer Abschnitt · ' + range(r.segments[0], z, true) + '</span>'
        : '';
    const window = r.weatherWindow ? '<span>Wetterfenster · ' + range(r.weatherWindow, z) + '</span>' : '';
    return `<figure class="eventHours"><div role="group" aria-label="Stundenwetter am Beobachtungsort">${cells.join('')}</div>
      <figcaption>${window}${segment}${fixed}</figcaption><output hidden></output></figure>`;
  }
  function inspect(button) {
    const chart = button.closest('.eventHours');
    const show = button.getAttribute('aria-pressed') !== 'true';
    for (const cell of chart.querySelectorAll('button'))
      cell.setAttribute('aria-pressed', show && cell === button);
    const out = chart.querySelector('output');
    out.hidden = !show;
    out.textContent = show ? button.getAttribute('aria-label') : '';
  }
  function row(r, m, advice) {
    if (!r.peak) return '';
    const g = grade(r),
      w = r.weather;
    if (!g) {
      const note = advice(r, m.zone, true);
      return '<div class="eventForecast pending">' + icon('clock', 16) + note + '</div>';
    }
    const text = description(w);
    return `<div class="eventForecast" data-quality="${g}">${German.weatherSymbol({ ...w, sun: m.e.position('Sun', r.at).geometric })}${text}</div>${timeline(r, m)}`;
  }
  return { init, select, forecastText, inspect, row, outsideForecast };
})();
