// German calendar view. The catalog contains no observer data.
globalThis.EventCalendar = (() => {
  const T = NightTime,
    H = T.H,
    day = 24 * H,
    $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  const showers = {
    Quadrantid: 'Quadrantiden',
    Lyrid: 'Lyriden',
    'Eta-Aquarid': 'Eta-Aquariiden',
    'Delta-Aquarid': 'Delta-Aquariiden',
    Perseid: 'Perseiden',
    Orionid: 'Orioniden',
    'S Taurid': 'Südliche Tauriden',
    'N Taurid': 'Nördliche Tauriden',
    Leonid: 'Leoniden',
    Geminid: 'Geminiden',
    Ursid: 'Ursiden',
    GUM: 'γ-Ursae-Minoriden',
    ACE: 'α-Centauriden',
    PPU: 'π-Puppiden',
    ELY: 'η-Lyriden',
    JBO: 'Juni-Bootiden',
    JPE: 'Juli-Pegasiden',
    GDR: 'Juli-γ-Draconiden',
    CAP: 'α-Capricorniden',
    ERI: 'η-Eridaniden',
    KCG: 'κ-Cygniden',
    AUR: 'Aurigiden',
    SPE: 'September-ε-Perseiden',
    SLY: 'September-Lynciden',
    OCT: 'Oktober-Camelopardaliden',
    DRA: 'Draconiden',
    EGE: 'ε-Geminiden',
    LMI: 'Leonis-Minoriden',
    AMO: 'α-Monocerotiden',
    NOO: 'November-Orioniden',
    AND: 'Andromediden',
    PUP: 'Puppid-Veliden',
    MON: 'Monocerotiden',
    HYD: 'σ-Hydriden',
    COM: 'Coma-Bereniciden',
  };
  const eclipse = { partial: 'partiell', penumbral: 'Halbschatten', annular: 'ringförmig', total: 'total' };
  const direction = (a) =>
    ['Norden', 'Nordost', 'Osten', 'Südost', 'Süden', 'Südwest', 'Westen', 'Nordwest'][
      Math.round(a / 45) % 8
    ];
  const fmt = (at, z) =>
    T.fmt(at, z, { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' · ' + T.label(at, z) + ' Uhr';
  const exact = (t, z) =>
    T.fmt(t, z, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const n = (v, d = 0) => v.toLocaleString('de-DE', { maximumFractionDigits: d });
  const names = {
    ...German.name,
    Uranus: 'Uranus',
    Neptune: 'Neptun',
    Pleiades: 'Plejaden (M45)',
    M44: 'Praesepe (M44)',
    'Beta Tauri': 'Elnath',
    'Sigma Sagittarii': 'Nunki',
    'Delta Scorpii': 'Dschubba',
    501: 'Io',
    502: 'Europa',
    503: 'Ganymed',
    504: 'Kallisto',
    505: 'Amalthea',
  };
  const titles = (e) => {
    const target = names[e.target] || e.target;
    const other = names[e.other] || e.other;
    return {
      starlink: 'Starlink ' + e.target,
      solar: 'Sonnenfinsternis',
      lunar: 'Mondfinsternis',
      comet: 'Komet ' + e.target,
      asteroid: e.des === '99942' ? '(99942) Apophis' : e.target,
      transit: target + 'transit vor der Sonne',
      meteor: showers[e.target],
      pair:
        (e.target === 'Jupiter' && e.other === 'Saturn' ? 'Große Konjunktion · ' : '') +
        target +
        ' und ' +
        other,
      star: target + ' bei ' + other,
      trio: 'Mond, ' + target + ' und ' + other,
      mutual:
        'Jupitermonde · ' + target + (e.type?.startsWith('EC') ? ' verfinstert ' : ' bedeckt ') + other,
      fullmoon:
        e.type === 'nearest'
          ? 'Erdnächster Vollmond des Jahres'
          : e.type === 'farthest'
            ? 'Erdfernster Vollmond des Jahres'
            : 'Zweiter Vollmond im Monat (UTC)',
      trail: e.target === 'Leonid' ? 'Leoniden · möglicher Ausbruch' : 'Mögliche Meteore von 252P/LINEAR',
      minor: target + ' in Opposition',
      brilliance: 'Venus im größten Glanz',
      opposition: target + ' in Opposition',
      elongation: target + ' in größter Elongation',
    }[e.kind];
  };
  const reason = {
    launch: 'Start geplant · keine Sichtungsprognose',
    noOrbit: 'Bahndaten fehlen',
    expired: 'Bahndaten abgelaufen',
    unknown: 'Keine belastbare Ortsprognose',
    noPass: 'Kein passender Überflug',
    oldPlan: 'Startplan veraltet',
    pending: 'Start und Bahndaten noch nicht bestätigt',
  };
  function description(row, z, visual = false) {
    const { e, peak: v, finish, reason: why } = row;
    const at = Date.parse(e.at),
      time = fmt(at, z);
    const main = {
      starlink: e.launched ? 'Start am ' + time : 'Geplante Startzeit laut Launch Library 2',
      meteor: e.approx
        ? 'Mögliche Aktivität um den ' +
          T.fmt(at, z, { day: '2-digit', month: '2-digit', year: 'numeric' }) +
          ' · jährliche Näherung'
        : 'Maximum etwa am ' + time,
      star: 'Enge Begegnung um den ' + T.fmt(at, z, { day: '2-digit', month: 'long' }),
      trio: 'Drei Himmelskörper auf engem Raum am ' + time,
      mutual:
        'Beginn am ' +
        T.fmt(at, z, { day: '2-digit', month: '2-digit', year: 'numeric' }) +
        ' um ' +
        exact(at, z) +
        ' Uhr · Dauer etwa ' +
        n(e.duration ?? 0, 1) +
        ' Minuten',
      fullmoon: 'Vollmond am ' + time + ' · rund ' + n(e.distance ?? 0) + ' km vom Erdmittelpunkt entfernt',
      minor: 'Gegenüber der Sonne um den ' + e.at.slice(0, 10).split('-').reverse().join('.'),
      brilliance:
        'Größte Helligkeit um den ' +
        T.fmt(at, z, { day: '2-digit', month: 'long' }) +
        ' · etwa ' +
        n(e.mag ?? 0, 1) +
        ' mag',
      trail:
        'Modellzeiten am ' + time + (e.kind === 'trail' ? ' und ' + fmt(Date.parse(e.alternate), z) : ''),
      pair: 'Geozentrische Begegnung am ' + time,
      elongation: 'Größter Winkelabstand zur Sonne um ' + time,
      opposition: 'Der Sonne gegenüber am ' + time,
      solar: 'Weltweites Maximum am ' + time + ' · ' + eclipse[e.type],
      lunar: 'Maximum am ' + time + ' · ' + eclipse[e.type],
      comet:
        e.basis === 'perihelion'
          ? 'Sonnennähe um den ' + e.at.slice(0, 10).split('-').reverse().join('.')
          : 'Erdnähe um den ' + time,
      asteroid: 'Größte Erdnähe am ' + fmt(Math.round(at / 60000) * 60000, z),
      transit: 'Mitte des Durchgangs vom Erdmittelpunkt aus am ' + time,
    }[e.kind];
    let info = main + '. ';
    if (e.saros) info += 'Saros-Serie ' + e.saros + '. ';
    if (e.star) info += e.star.name + ' (' + e.star.hr + ') · ' + n(e.star.mag, 2) + ' mag. ';
    if (e.parent) info += 'Ursprungskörper laut Telescopius · ' + e.parent + '. ';
    if (e.kind === 'starlink') {
      if (!e.launched) info = why === 'pending' ? 'Letzter Planstand. ' : '';
      if (e.alternate && Math.abs(Date.parse(e.alternate) - at) > 60000)
        info += 'CelesTrak nennt abweichend ' + T.label(Date.parse(e.alternate), z) + ' Uhr. ';
      if (!e.launched)
        info +=
          'Erst nach dem Aussetzen lassen sich mögliche Satellitenketten aus aktuellen Bahndaten berechnen.';
      if (finish)
        info += 'Bahnen von ' + e.orbits.length + ' Satelliten geprüft bis ' + fmt(finish, z) + '. ';
      if (v)
        info +=
          'Mehrere beleuchtete Satelliten stehen dicht beieinander. Helligkeit und Ausrichtung sind unsicher.';
    }
    if (e.kind === 'transit')
      info +=
        'Der Planet zieht als dunkler Punkt vor der Sonne vorbei. Nur mit einem geeigneten, sicher vor der Öffnung befestigten Sonnenfilter am Teleskop beobachten. Eine Sonnenfinsternisbrille schützt am Teleskop nicht.';
    if (e.kind === 'solar')
      info +=
        'Nur mit geeigneter Sonnenfinsternisbrille beobachten. Niemals mit ungeschützter Optik zur Sonne schauen.';
    if (e.kind === 'lunar' && e.type === 'penumbral')
      info += 'Die leichte Abschattung ist oft schwer zu erkennen.';
    if (e.kind === 'mutual') {
      info +=
        'Erwarteter Lichtabfall etwa ' +
        n(e.drop) +
        ' %. Beobachte Jupiter schon einige Minuten vor Beginn mit einem Teleskop. ';
      if (e.other === '505' || e.target === '505')
        info +=
          'Amalthea ist extrem lichtschwach. Dieses Ereignis ist für spezialisierte Beobachter mit Kamera gedacht.';
    }
    if (e.kind === 'trail')
      info +=
        (e.target === 'Leonid'
          ? 'Die Erde könnte die Staubspur von 1167 kreuzen. '
          : 'Die Staubspur stammt von 1984. ') +
        'Die Intensität ist ungewiss, die Aktivität kann ganz ausbleiben. ';
    if (e.kind === 'meteor' && e.target === 'AND' && e.at.startsWith('2027'))
      info += 'Mögliche zusätzliche Aktivität durch Staub aus dem Jahr 1649. ';
    if (e.kind === 'fullmoon' && e.second)
      info += 'Zweiter Vollmond im selben UTC-Monat. Der Mond verfärbt sich dabei nicht blau. ';
    if (e.kind === 'brilliance') info += 'Im Teleskop zeigt sich eine helle Sichel. ';
    if (e.kind === 'star' && ['Pleiades', 'M44'].includes(e.other))
      info +=
        e.other === 'Pleiades'
          ? 'Der Abstand bezieht sich auf Alkyone im Siebengestirn. '
          : 'Suche den offenen Sternhaufen im Krebs mit dem Fernglas. ';
    if (e.occultation)
      info +=
        'In Teilen der Welt zieht der Mond vor das Objekt. Die Ortszeit hier gilt für die Annäherung, eine Bedeckung am Ort ist damit nicht bestätigt. ';
    if (['Uranus', 'Neptune'].includes(e.target) || ['Uranus', 'Neptune'].includes(e.other))
      info += 'Fernglas oder Teleskop und eine genaue Aufsuchkarte verwenden. ';
    if (['pair', 'trio', 'star'].includes(e.kind) && v)
      info +=
        (e.kind === 'trio' ? 'Größter Abstand der drei am Ort etwa ' : 'Abstand am Ort etwa ') +
        n(v.gap, 1) +
        '°.';
    if (['meteor', 'trail'].includes(e.kind) && v)
      info +=
        'Die Richtung zeigt zum Radianten. Mond bei ' +
        n(v.moon.alt) +
        '° und zu ' +
        n(v.moon.fraction * 100) +
        ' % beleuchtet. Schau weit über den Himmel.';
    if (['asteroid', 'comet', 'minor'].includes(e.kind)) {
      if (e.kind === 'minor')
        info += 'Mit einer Aufsuchkarte und Optik findest du den Kleinplaneten zwischen den Sternen. ';
      if (e.des === '99942' && e.at.startsWith('2029-')) {
        info += 'Apophis fliegt in rund 32.000 km Höhe an der Erde vorbei. ';
        if (v?.mag != null && v.mag <= 5.5)
          info +=
            'Suche bei dunklem Himmel mit bloßem Auge nach einem Lichtpunkt, der sich vor den Sternen bewegt. ';
      } else if (e.au)
        info +=
          'Abstand zum Erdmittelpunkt dann rund ' +
          n(Math.round((e.au * 149597870.7) / 1000) * 1000) +
          ' km. ';
      if (e.uncertainty && !e.uncertainty.startsWith('<') && !/^00:0[0-5]$/.test(e.uncertainty)) {
        const [days, clock] = e.uncertainty.includes('_') ? e.uncertainty.split('_') : [0, e.uncertainty];
        const [h, m] = clock.split(':').map(Number);
        info +=
          'Laut JPL kann der Zeitpunkt um etwa ' +
          [+days && (+days === 1 ? 'einen Tag' : days + ' Tage'), h && h + ' Std.', m && m + ' Min.']
            .filter(Boolean)
            .join(' ') +
          ' abweichen (3σ). ';
      }
      if (e.des === '1P') info += 'Halley kehrt nach rund 76 Jahren ins innere Sonnensystem zurück. ';
      if (e.des === '2014 UN271')
        info +=
          'Trotz seines großen Kerns bleibt dieser Komet selbst in Sonnennähe weiter entfernt als Saturn. ';
      if (e.des === '109P') info += 'Von Swift-Tuttle stammt der Staub der Perseiden. ';
      if (e.des === '55P') info += 'Tempel-Tuttle ist der Ursprung der Leoniden. ';
      if (v?.mag != null)
        info += 'JPL-Schätzung zur gewählten Zeit etwa ' + n(v.mag, e.au < 0.001 ? 0 : 1) + ' mag. ';
      if (v?.mag > 15) info += 'Extrem lichtschwach, für große Teleskope mit Kamera. ';
      else if (v?.mag > 10) info += 'Sehr lichtschwach, Teleskop nötig. ';
      else if (v?.mag > 6) info += 'Fernglas oder Teleskop einplanen. ';
      if (!visual && row.track?.length > 1)
        info +=
          'Bahn am Himmel (Azimut ab Norden) · ' +
          row.track
            .map(
              (point) => T.label(point.at, z) + ' Uhr ' + n(point.az) + '° bei ' + n(point.alt) + '° Höhe',
            )
            .join(' → ') +
          '. ';
      if (e.kind === 'comet') info += 'Die Helligkeit von Kometen ist besonders unsicher. ';
      if (Date.parse(e.at) - Date.parse(e.updated) > 4 * 365.25 * day)
        info +=
          'Die Bahn kann sich bis dahin noch deutlich ändern. Prüfe die Zeit vor der Beobachtung erneut.';
    }
    const localReason = {
      mutual: 'Jupiter steht hier zu tief oder es ist noch zu hell',
      star: 'Die Begegnung ist hier zu tief oder der Himmel zu hell',
      trio: 'Keine enge Gruppe bei ausreichender Dunkelheit',
      pair: 'Beide Objekte stehen hier bei Dunkelheit nicht eng genug beieinander oder zu tief',
      meteor: 'Der Radiant steht bei Dunkelheit zu tief',
      trail: 'Der Radiant steht zur vorhergesagten Zeit zu tief oder es ist zu hell',
      transit: 'Die Sonne steht während des Durchgangs hier zu tief',
      solar: 'Von hier aus nicht über dem Horizont zu sehen',
      lunar: 'Der Mond steht während der Finsternis zu tief oder es ist zu hell',
    };
    let label = reason[why] || localReason[e.kind] || 'Hier zu tief oder nicht dunkel genug';
    if (v) {
      const type =
        e.kind === 'solar'
          ? eclipse[v.type] + ' · maximal ' + n(v.portion * 100) + ' % Fläche bedeckt'
          : e.kind === 'lunar'
            ? eclipse[v.type]
            : e.kind === 'starlink'
              ? 'Möglicher Sky Train'
              : ['meteor', 'trail'].includes(e.kind)
                ? 'Radiant'
                : 'Blickrichtung';
      label = type + ' · ' + direction(v.az) + ' (' + n(v.az, 1) + '°) · ' + n(v.alt, 1) + '° Höhe';
    }
    return { info, label };
  }
  function advice(row, z, compact = false) {
    const w = row.weather;
    if (!row.peak) return '';
    if (!w || w.t == null) {
      const why = {
        outside: 'Termin außerhalb der Wetterprognose',
        before: 'Termin vor Beginn der Vorhersage',
        offline: 'Wetterdaten nicht erreichbar',
        invalid: 'Fehlerhafte Wetterdaten',
        missing: 'Lücke in den Wetterdaten',
        stale: 'Vorhersage veraltet',
        far: 'Station zu weit entfernt',
        loading: 'Wetter wird geladen',
      };
      const note = why[w?.reason] || 'Wetter offen';
      return compact && EventWeather.outsideForecast(row) ? note : 'Nur astronomisch · ' + note;
    }
    const label = {
      good: 'Empfohlen',
      marginal: 'Eingeschränkt geeignet',
      cloud: 'Zu viele Wolken',
      rain: 'Niederschlag',
      poor: 'Ungünstig',
    };
    const time = T.label(w.t, z, true) + '–' + T.label(w.t + H, z, true) + ' Uhr';
    return (
      label[w.reason] +
      ' · ' +
      n(w.cloud, 1) +
      ' % Wolken' +
      (w.field === 'Neff' ? ' (Neff)' : '') +
      ' · ' +
      n(w.rain, 2) +
      ' mm (' +
      time +
      ')'
    );
  }
  // Keep the continuous visible part of a transit or eclipse containing
  // the chosen minute. A filter may split the original contact interval.
  function boundedPhase(points, peak, step = 60000) {
    const times = new Set(points.map((c) => c.at));
    let start = peak.at,
      end = start;
    while (times.has(start - step)) start -= step;
    while (times.has(end + step)) end += step;
    return { ...peak, start, end };
  }
  function derive(catalog, p, sky, now, context, limits = null, clearOnly = false) {
    const rows = [];
    const zone = context?.zone ?? p.timezone;
    for (const e of catalog.events) {
      const at = Date.parse(e.at);
      const last =
        e.kind === 'starlink' && e.launched ? at + 7 * day : (e.samples?.at(-1)?.[0] ?? at + day);
      if (last < now || e.archived) continue;
      // Distant eclipses usually stop at their peak. A restricted search
      // needs all phases. Narrow time ranges also need sub-hourly samples.
      const detailed =
        (['minor', 'comet'].includes(e.kind) &&
          context?.status === 'fresh' &&
          e.samples?.[0]?.[0] < context.forecast.end) ||
        (!!limits &&
          (['solar', 'lunar'].includes(e.kind) ||
            (limits.time[1] - limits.time[0] < 60 &&
              ['minor', 'comet', 'meteor', 'opposition', 'fullmoon'].includes(e.kind))));
      const result = SkyEvents.local(e, p, sky, now, detailed);
      if (!result.peak && at < now && e.kind !== 'starlink') continue;
      if (e.kind === 'starlink' && !e.launched) {
        if (now - Date.parse(e.updated) > day) result.reason = 'oldPlan';
        if (at < now) result.reason = 'pending';
      }
      for (const original of result.passes?.length ? result.passes : [result.peak]) {
        let geometry = original,
          candidates = result.candidates;
        if (limits) {
          if (!original) continue;
          // All constraints must hold at the same instant, in local civil time.
          candidates = (original.samples ?? candidates ?? [original]).filter((c) =>
            ObservationFilters.matches(c, limits, zone),
          );
          if (!candidates.length) continue;
          geometry = candidates.reduce((a, b) => (a.weight < b.weight ? b : a));
          if (e.kind === 'starlink') {
            // Use one real overflight. Weather cannot move it to another hour.
            geometry = boundedPhase(candidates, geometry, 20000);
            candidates = undefined;
          }
        }
        const plan = context
          ? Ranking.event(e.kind, geometry, candidates, context, original, { clearOnly, step: result.step })
          : { peak: geometry };
        if (limits && ['solar', 'transit'].includes(e.kind))
          plan.peak = boundedPhase(candidates, plan.peak);
        const cutoff =
          limits && ObservationFilters.hasTime(limits)
            ? ObservationFilters.cutoff(plan.peak.at, limits, zone)
            : undefined;
        if (cutoff && plan.peak.end > cutoff) plan.peak = { ...plan.peak, end: cutoff };
        const track =
          e.kind === 'asteroid' && e.au < 0.001 && plan.peak
            ? candidates.filter((c) => [0, 600000].includes(Math.abs(c.at - plan.peak.at)))
            : undefined;
        rows.push({
          e,
          phase:
            original?.start != null
              ? { start: original.start, end: original.end }
              : e.kind === 'lunar' && result.candidates?.length > 1
                ? { start: result.candidates[0].at, end: result.candidates.at(-1).at }
                : undefined,
          track,
          cutoff,
          passStart: e.kind === 'starlink' ? original?.start : undefined,
          reason: result.reason,
          finish: result.finish,
          ...plan,
          at: plan.peak?.at ?? (e.launched ? now : at),
        });
      }
    }
    return rows.sort((a, b) => a.at - b.at);
  }
  function ics(rows, z, place, now) {
    const iso = (t) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, '');
    const field = (t) =>
      t
        .replace(/\\/g, '\\\\')
        .replace(/([,;])/g, '\\$1')
        .replace(/[\r\n]+/g, '\\n');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sternenwetter//Himmelskalender DE//DE'];
    for (const r of rows.filter((r) => r.peak && !r.blocked)) {
      const { peak: v, e } = r,
        { label, info } = description(r, z);
      const uid = e.id + (e.kind === 'starlink' ? '-' + (r.passStart ?? v.start) : '');
      const timed = r.recommended && !['starlink', 'mutual'].includes(e.kind);
      const start = timed ? (r.weatherWindow?.start ?? v.at) : (v.start ?? v.at);
      const finish = timed
        ? (r.weatherWindow?.end ?? Math.min(v.at + 30 * 60000, r.weather.t + H, v.end ?? Infinity))
        : (v.end ?? v.at + 30 * 60000);
      const end = Math.min(finish, r.cutoff ?? Infinity);
      lines.push(
        'BEGIN:VEVENT',
        'UID:' + uid + '@sternenwetter',
        'DTSTAMP:' + iso(now),
        'DTSTART:' + iso(start),
        'DTEND:' + iso(Math.max(start + 1000, end)),
        'SUMMARY:' + field(titles(e) + ' · ' + place),
        'DESCRIPTION:' +
          field(
            (r.weatherWindow ? 'Beste Zeit ' + T.label(v.at, z) + ' Uhr · ' : '') +
              advice(r, z) +
              ' · ' +
              label +
              ' · ' +
              info +
              (e.sources?.includes('telescopius') ? ' Powered by https://telescopius.com/' : '') +
              (e.star ? ' IAU / Datastro · CC BY 4.0 · ' + LiveEvents.sources[0].url : ''),
          ),
        'END:VEVENT',
      );
    }
    lines.push('END:VCALENDAR', '');
    const enc = new TextEncoder();
    return lines
      .map((line) => {
        let result = '',
          size = 0;
        for (const c of line) {
          const len = enc.encode(c).length;
          if (size + len > 75) {
            result += '\r\n ';
            size = 1;
          }
          result += c;
          size += len;
        }
        return result;
      })
      .join('\r\n');
  }
  let weatherView,
    livePeriod,
    entries,
    rows = [],
    filtered = [],
    exportable = [],
    limits = null,
    limit = 18,
    observer,
    forecast,
    status,
    generation = 0,
    pending = false,
    model,
    minute;
  function exportRows(list) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob([ics(list, model.zone, model.place.title, Date.now())], {
        type: 'text/calendar;charset=utf-8',
      }),
    );
    link.download = 'sternenwetter-ereignisse.ics';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  function source(s) {
    return `<a rel="noreferrer" target="_blank" href="${esc(s.url)}">${esc(s.name)} ↗</a>`;
  }
  function rare({ e, peak }) {
    return (
      ['asteroid', 'transit', 'trail'].includes(e.kind) ||
      e.closePair ||
      (e.kind === 'comet' &&
        (e.au <= 0.1 || e.sources.some((k) => k.startsWith('horizons-perihelion-')))) ||
      (e.kind === 'solar' && ['total', 'annular'].includes(peak?.type))
    );
  }
  function matchesSearch(e, query) {
    if (!query) return true;
    const tokens = [
      titles(e),
      e.at.slice(0, 4),
      e.des === '99942' ? 'Apothis' : '',
      e.target,
      e.other,
      e.star?.name,
      e.star?.hr,
      e.star?.hr.replace(' ', ''),
      e.saros ? 'Saros ' + e.saros : '',
      e.parent,
      e.sources?.some((k) => k.startsWith('datastro-')) ? 'Datastro' : '',
      e.sources?.includes('telescopius') ? 'Telescopius' : '',
      e.occultation ? 'Bedeckung' : '',
      ['meteor', 'trail'].includes(e.kind) ? 'Sternschnuppen' : '',
    ]
      .join(' ')
      .toLocaleLowerCase('de');
    return query
      .split(/\s+/)
      .every((word) =>
        word.length <= 2 ? tokens.split(/[^\p{L}\d]+/u).includes(word) : tokens.includes(word),
      );
  }
  function trackMarkup(r, z) {
    if (!(r.track?.length > 1)) return '';
    return (
      '<figure class="flyby"><figcaption>Bahn am Himmel · Azimut ab Norden</figcaption><ol>' +
      r.track
        .map(
          (point) =>
            `<li${point.at === r.at ? ' aria-current="step"' : ''}><strong>${T.label(point.at, z)} Uhr</strong><span>${n(point.az)}°</span><span>${n(point.alt)}° Höhe</span></li>`,
        )
        .join('') +
      '</ol></figure>'
    );
  }
  function filterChanged(recalculate = false) {
    livePeriod();
    limit = 18;
    // Keep the first match in view when filtering from the sticky sidebar.
    const results = $('eventResults');
    if (results.getBoundingClientRect().top < 0 && $('eventSidebar').getBoundingClientRect().top >= 0)
      results.scrollIntoView();
    if (recalculate) update(model, true);
    else render();
  }
  function render() {
    if (pending) return;
    const z = model.zone;
    const kinds = $('category').value,
      year = $('eventYear').value,
      month = $('eventMonth').value,
      query = $('eventSearch').value.trim().toLocaleLowerCase('de');
    for (const btn of $('eventSidebar').querySelectorAll('[data-pick]')) {
      const pick = btn.dataset.pick;
      btn.setAttribute(
        'aria-pressed',
        String(
          (!limits || !!pick) &&
            !month &&
            weatherView.all &&
            year === (btn.dataset.year || '') &&
            (pick === 'rare' ? kinds === 'rare' && !query : !kinds && query === pick.toLowerCase()),
        ),
      );
    }
    const matching = rows.filter(
      (r) =>
        (kinds === 'rare' ? rare(r) : !kinds || kinds.split(',').includes(r.e.kind)) &&
        (!year || T.parts(r.at, z).year === +year) &&
        (!month || T.parts(r.at, z).month === +month) &&
        matchesSearch(r.e, query),
    );
    const view = weatherView.render(matching, model, titles);
    filtered = view.filtered;
    exportable = view.exportRows;
    $('eventTotal').textContent = filtered.length === 1 ? '1 Eintrag' : n(filtered.length) + ' Einträge';
    $('eventJumpCount').textContent = n(filtered.length) + ' Treffer';
    $('exportEvents').disabled = !exportable.some((r) => r.peak && !r.blocked);
    $('eventRows').innerHTML =
      filtered
        .slice(0, limit)
        .map((r, i) => {
          const { e, peak: v } = r,
            { info, label } = description(r, z, true);
          const d = T.parts(r.at, z);
          const month = T.fmt(r.at, z, { month: 'short' }).replace('.', '');
          const when =
            e.launched && !v
              ? 'Starlink-Check'
              : v
                ? (e.kind === 'mutual' ? exact(v.at, z) : T.label(v.at, z)) + ' Uhr'
                : e.basis === 'perihelion'
                  ? 'Sonnennähe'
                  : e.kind === 'minor' || e.approx
                    ? 'Ungefährer Termin'
                    : T.label(r.at, z) + ' Uhr';
          const links = e.sources
            .map(
              (key) =>
                LiveEvents.sources.find((s) => s.key === key) ||
                EventData.sources.find((s) => s.key === key),
            )
            .filter(Boolean);
          const outside = EventWeather.outsideForecast(r);
          const section =
            i === view.splitAt
              ? `<h3 class="planHeading">${icon('clock', 18)}Termine außerhalb der Wetterprognose</h3>`
              : '';
          return `${section}<article class="eventRow ${r.recommended ? 'possible' : r.blocked ? 'unsuitable' : outside ? 'futurePlan' : ''}">
       <div class="dateBlock"><span>${d.day}. ${month}</span> <small>${d.year}</small></div>
       <div class="eventCopy"><h3>${esc(titles(e))}</h3>
         <div class="eventTime">${r.blocked ? 'Nicht empfohlen · ' : r.recommended ? 'Beobachten um ' : outside ? 'Astronomische Planungszeit ' : v && !e.launched ? 'Planungszeit ' : ''}${when} · ${esc(label)}</div>
         ${EventWeather.row(r, model, advice)}
         ${v?.start && !r.weatherHours ? `<small>${e.kind === 'mutual' ? exact(v.start, z) : T.label(v.start, z)}–${e.kind === 'mutual' ? exact(v.end, z) : T.label(v.end, z)} Uhr</small>` : ''}
         ${trackMarkup(r, z)}
         <p>${esc(info)}</p>
         <details><summary>Quellen &amp; Datenstand</summary>${links.map((s) => source(s)).join(' · ')}<br>${e.retrieved === e.updated ? 'Live-Abruf ' : 'Stand '}${fmt(Date.parse(e.updated), z)}${e.retrieved && e.retrieved !== e.updated ? ' · Live-Abruf ' + fmt(Date.parse(e.retrieved), z) : ''}</details>
       </div>
       ${v && !r.blocked ? `<button class="square saveEvent" data-eventindex="${i}" title="Termin speichern" aria-label="${esc(titles(e))} speichern">${icon('calendar', 18)}</button>` : ''}
     </article>`;
        })
        .join('') ||
      (matching.length
        ? ''
        : '<p class="emptyEvents">Keine passenden Einträge. Ändere die Filter oder prüfe den nächsten Datenstand.</p>');
    $('moreEvents').hidden = filtered.length <= limit;
    $('moreEvents').textContent = 'Weitere Ereignisse (' + Math.max(0, filtered.length - limit) + ')';
  }
  function update(m, force = false) {
    model = m;
    if (
      !force &&
      observer === m.e &&
      forecast === m.forecast &&
      status === m.status &&
      minute === Math.floor(m.now / 60000)
    )
      return;
    forecast = m.forecast;
    status = m.status;
    const request = ++generation;
    pending = true;
    $('eventRows').setAttribute('aria-busy', 'true');
    $('eventRows').inert = true;
    $('moreEvents').hidden = true;
    $('exportEvents').disabled = true;
    $('forecastTitle').textContent = 'Sternenwetter für ' + m.place.title;
    $('eventWeather').textContent = EventWeather.forecastText(m);
    const first = !observer;
    observer = m.e;
    minute = Math.floor(m.now / 60000);
    if (first) {
      entries = EventData.events;
      weatherView = EventWeather.init(filterChanged);
      livePeriod = LiveEvents.init((events) => {
        entries = events;
        update(model, true);
      });
      ObservationFilters.init((selection) => {
        limits = selection;
        filterChanged(true);
      });
      const years = new Set(EventData.events.map((e) => new Date(e.at).getUTCFullYear()));
      for (const year of years) $('eventYear').add(new Option(year, year));
      for (let month = 1; month <= 12; month++)
        $('eventMonth').add(
          new Option(T.fmt(Date.UTC(2027, month - 1, 15), 'UTC', { month: 'long' }), month),
        );
      const initial = new URLSearchParams(location.search).get('ereignis');
      if (initial) $('eventSearch').value = initial;
      $('eventSearch').oninput = $('eventFilters').onchange = () => filterChanged();
      for (const btn of $('eventSidebar').querySelectorAll('[data-pick]')) {
        const pick = btn.dataset.pick;
        const year = btn.dataset.year || '';
        if (
          year &&
          !EventData.events.some(
            (e) =>
              e.at.startsWith(year) && Date.parse(e.at) > m.now && matchesSearch(e, pick.toLowerCase()),
          )
        )
          btn.hidden = true;
        btn.onclick = () => {
          $('eventYear').value = year;
          $('eventMonth').value = '';
          $('category').value = pick === 'rare' ? 'rare' : '';
          $('eventSearch').value = pick === 'rare' ? '' : pick;
          const redo = weatherView.reset();
          if (!pick && limits) {
            $('clearObservation').click();
            return;
          }
          filterChanged(redo);
        };
      }
      $('moreEvents').onclick = () => {
        limit += 24;
        render();
      };
      $('exportEvents').onclick = () => exportRows(exportable);
      $('eventRows').onclick = (ev) => {
        const hour = ev.target.closest('.eventHours button');
        if (hour) EventWeather.inspect(hour);
        const btn = ev.target.closest('[data-eventindex]');
        if (btn) exportRows([filtered[+btn.dataset.eventindex]]);
      };
      $('eventSources').innerHTML = EventData.sources
        .map(
          (s) =>
            `<li>${source(s)} · ${esc(s.key)} · ${s.ok ? s.count + ' Datensätze' : 'Abruf fehlgeschlagen'}</li>`,
        )
        .join('');
    }
    $('eventTown').textContent = m.place.title;
    $('eventVersion').textContent = 'Datenstand ' + fmt(Date.parse(EventData.updated), m.zone);
    // Keep first paint and hourly navigation independent of the longer calendar calculation.
    const current = observer;
    // Leave the previous rows in place during filter changes to avoid layout jumps.
    if (!first && !force) {
      rows = [];
      filtered = [];
      exportable = [];
      $('exportEvents').disabled = true;
      $('eventRows').replaceChildren();
      $('laterPlans').hidden = $('nextWeather').hidden = $('weatherNotice').hidden = true;
      $('weatherGrades').hidden = false;
      for (const button of $('weatherGrades').children) {
        button.disabled = true;
        button.querySelector('b').textContent = '–';
      }
      for (const button of $('weatherModes').children) button.querySelector('b').textContent = '–';
      $('eventJumpCount').textContent = 'Zur Liste';
      $('eventTotal').textContent = 'Berechne Ortszeiten …';
      $('eventBreakdown').textContent = '';
    }
    setTimeout(
      () => {
        if (current !== observer || request !== generation) return;
        // Release the UI between groups of events, especially on slower phones.
        const collected = [];
        let cursor = 0;
        function chunk() {
          if (current !== observer || request !== generation) return;
          const tick = performance.now();
          do {
            const events = entries.slice(cursor, cursor + 6);
            collected.push(...derive({ events }, m.place, m.e, m.now, m, limits, weatherView.clearOnly));
            cursor += events.length;
          } while (cursor < entries.length && performance.now() - tick < 18);
          if (cursor < entries.length) {
            setTimeout(chunk, 0);
            return;
          }
          pending = false;
          $('eventRows').setAttribute('aria-busy', 'false');
          $('eventRows').inert = false;
          rows = collected.sort((a, b) => a.at - b.at);
          render();
        }
        chunk();
      },
      status === 'loading' ? 750 : 0,
    );
  }
  return { update, derive, ics, titles, description };
})();
