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
    ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'][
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
      satellite: e.target + ' · NORAD ' + e.norad,
      iss: 'ISS · Internationale Raumstation',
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
    obstacle: 'Der örtliche Horizont verdeckt das Ziel',
    launch: 'Start geplant · keine Sichtungsprognose',
    noOrbit: 'Bahndaten fehlen',
    expired: 'Bahndaten abgelaufen',
    unknown: 'Keine belastbare Ortsprognose',
    noPass: 'Kein passender Überflug',
    oldPlan: 'Startplan veraltet',
    pending: 'Start und Bahndaten noch nicht bestätigt',
  };
  const safety = {
    transit:
      'Der Planet zieht als dunkler Punkt vor der Sonne vorbei. Nur mit einem geeigneten, sicher vor der Öffnung befestigten Sonnenfilter am Teleskop beobachten. Eine Sonnenfinsternisbrille schützt am Teleskop nicht.',
    solar:
      'Nur mit geeigneter Sonnenfinsternisbrille beobachten. Niemals mit ungeschützter Optik zur Sonne schauen.',
  };
  function description(row, z, visual = false) {
    const { e, peak: v, finish, reason: why } = row;
    const at = Date.parse(e.at),
      time = fmt(at, z);
    const main = {
      satellite:
        (e.stationary ? 'Nahezu ortsfest · Beobachtungsintervall' : e.type || 'Satellit') +
        ' · ' +
        (e.bright ? 'Visuelle Auswahl' : 'Helligkeit offen') +
        ' · Bahnepoche ' +
        time,
      iss: 'Die ISS zieht als heller Lichtpunkt über den Himmel',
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
    if (e.kind === 'satellite' && v && row.track?.length) {
      const a = row.track[0],
        b = row.track.at(-1);
      info =
        'Ab ' +
        exact(a.at, z) +
        ' Uhr im ' +
        direction(a.az) +
        ' suchen. ' +
        (e.stationary
          ? 'Nahezu konstante Richtung'
          : 'Höchster Punkt im Abschnitt um ' + exact(v.at, z) + ' Uhr bei ' + n(v.alt) + '°') +
        ' · rund ' +
        n(v.distance) +
        ' km entfernt. Bis ' +
        exact(b.at, z) +
        ' Uhr im ' +
        direction(b.az) +
        '. ' +
        (row.endNote || '') +
        ' ' +
        info;
      if (visual)
        info =
          (e.type ? e.type + ' · ' : '') +
          (e.bright ? 'Visuelle Auswahl' : 'Helligkeit offen') +
          ' · Entfernung rund ' +
          n(v.distance) +
          ' km. ' +
          (row.endNote || '');
      if (!visual)
        info +=
          ' Startazimut ' +
          n(a.az) +
          '°, Endazimut ' +
          n(b.az) +
          '°. ' +
          SatelliteSources.source(e.sources[0]).name +
          '.';
      if (row.weather?.reason === 'outside' || row.weather?.reason === 'before')
        info += ' Planungszeit · Wetter noch offen.';
    }
    if (e.kind === 'iss' && v) {
      const samples = row.track;
      if (samples?.length > 1 && direction(samples[0].az) !== direction(samples.at(-1).az))
        info += 'Von ' + direction(samples[0].az) + ' nach ' + direction(samples.at(-1).az) + '. ';
      info += 'Sei ein paar Minuten vorher bereit. Bahnänderungen können die Zeiten verschieben.';
    }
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
    if (safety[e.kind]) info += safety[e.kind];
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
  function satelliteEnd(peak, original, vision) {
    if (!peak) return '';
    const next = original.samples.find((p) => p.at > peak.end);
    if (next) {
      if (vision(next).status === 'hidden') return 'Danach hinter der Horizontkante.';
      const prev = original.samples[original.samples.indexOf(next) - 1];
      if (prev && next.seq - prev.seq > 1) return 'Danach im Erdschatten.';
      return 'Ende des passenden Abschnitts.';
    }
    return {
      shadow: 'Eintritt in den Erdschatten.',
      low: 'Sinkt unter 10°.',
      light: 'Der Himmel wird zu hell.',
      end: 'Ende des geprüften Zeitraums.',
    }[original.exit];
  }
  function derive(catalog, p, sky, now, context, limits = null, clearOnly = false) {
    const rows = [];
    const zone = context?.zone ?? p.timezone;
    for (const e of catalog.events) {
      if (globalThis.EventRuntime && !EventRuntime.eligible(e, now)) continue;
      const at = Date.parse(e.at);
      const sat = e.kind === 'satellite';
      const pass = sat || e.kind === 'iss' || e.kind === 'starlink';
      const last = sat
        ? e.finish
        : e.kind === 'iss'
          ? at + 7 * day
          : e.kind === 'starlink' && e.launched
            ? at + 7 * day
            : (e.samples?.at(-1)?.[0] ?? at + day);
      if (last < now || e.archived) continue;
      // Distant eclipses usually stop at their peak. A restricted search
      // needs all phases. Narrow time ranges also need sub-hourly samples.
      const detailed =
        (context?.site?.hasHorizon && ['solar', 'lunar'].includes(e.kind)) ||
        (['minor', 'comet'].includes(e.kind) &&
          context?.status === 'fresh' &&
          e.samples?.[0]?.[0] < context.forecast.end) ||
        (!!limits &&
          (['solar', 'lunar'].includes(e.kind) ||
            (limits.time[1] - limits.time[0] < 60 &&
              ['minor', 'comet', 'meteor', 'opposition', 'fullmoon'].includes(e.kind))));
      const result = sat
        ? catalog.local
        : e.kind === 'iss'
          ? ISS.local(e, p, sky, now)
          : SkyEvents.local(e, p, sky, now, detailed);
      if ((sat || e.kind === 'iss') && !result?.peak) continue;
      if (!result.peak && at < now && e.kind !== 'starlink') continue;
      if (e.kind === 'starlink' && !e.launched) {
        if (now - Date.parse(e.updated) > day) result.reason = 'oldPlan';
        if (at < now) result.reason = 'pending';
      }
      for (const original of result.passes?.length ? result.passes : [result.peak]) {
        const originalPoints =
          sat && (limits || context?.site?.hasHorizon)
            ? SatellitePasses.refine(e, original.samples, p, context, limits)
            : (original?.samples ?? result.candidates ?? (original ? [original] : []));
        const points = limits
          ? originalPoints.filter((c) => ObservationFilters.matches(c, limits, zone))
          : originalPoints;
        if (limits && !points.length) continue;
        const step = result.step ?? (pass ? 20000 : undefined);
        const site = context?.site;
        const assessed = site?.hasHorizon && original && !Observation.area(e);
        const vision = (c) => Observation.check(e, c, site, context?.reserve);
        const valid = assessed ? points.filter((c) => Observation.allowed(vision(c), false)) : points;
        const build = (available) => {
          const changed = available.length !== originalPoints.length;
          let geometry = original;
          if (sat) {
            const { samples, ...summary } = original;
            geometry = summary;
          }
          if (changed) geometry = available.reduce((a, b) => (!a || a.weight < b.weight ? b : a), null);
          const isFixed = pass || e.kind === 'mutual';
          const crossesHour =
            context?.status === 'fresh' &&
            original &&
            Math.floor(original.start / H) !== Math.floor(original.end / H);
          const split =
            isFixed &&
            (assessed ||
              limits ||
              crossesHour ||
              (sat && originalPoints.at(-1).seq - originalPoints[0].seq !== originalPoints.length - 1));
          const candidates = isFixed && !split ? undefined : available;
          if (!sat && geometry && isFixed && (limits || assessed))
            geometry = boundedPhase(available, geometry, step);
          const plan = context
            ? Ranking.event(e.kind, geometry, candidates, context, original, { clearOnly, step })
            : { peak: geometry };
          if (
            !sat &&
            plan.peak &&
            (split || ((limits || assessed) && ['solar', 'transit'].includes(e.kind)))
          )
            plan.peak = boundedPhase(available, plan.peak, step ?? 60000);
          if (plan.peak && split) {
            const spans = Observation.segments(
              available,
              step,
              context,
              clearOnly && plan.clearOnly,
              e.kind,
              original,
            );
            const current = spans.find((s) => s.start <= plan.peak.at && s.end >= plan.peak.at);
            if (current) {
              plan.segments = spans.filter(
                (s) =>
                  !plan.recommended || (s.start >= context.forecast.start && s.end < context.forecast.end),
              );
              delete plan.weatherWindow;
              plan.peak = { ...plan.peak, start: current.start, end: current.end };
            } else if (sat) {
              // An unassessed hour or a rejected forecast cannot borrow time from the adjacent hour.
              const hour = Math.floor(plan.peak.at / H);
              const samples = available.filter((c) => Math.floor(c.at / H) === hour);
              const part = Observation.segments(samples, step, null, false, e.kind, original).find(
                (s) => s.start <= plan.peak.at && s.end >= plan.peak.at,
              );
              if (part) plan.peak = { ...plan.peak, start: part.start, end: part.end };
            }
          }
          let cutoff =
            plan.peak && limits && ObservationFilters.hasTime(limits)
              ? ObservationFilters.cutoff(plan.peak.at, limits, zone)
              : undefined;
          if (!sat && plan.peak && changed) {
            const allowed = new Set(available);
            const next = originalPoints.find((c) => c.at > plan.peak.at && !allowed.has(c));
            if (next) cutoff = Math.min(cutoff ?? Infinity, next.at);
          }
          if (cutoff && plan.peak.end > cutoff) plan.peak = { ...plan.peak, end: cutoff };
          const track =
            plan.peak && (sat || e.kind === 'iss' || (e.kind === 'asteroid' && e.au < 0.001))
              ? available.filter((c) =>
                  sat || e.kind === 'iss'
                    ? [plan.peak.start, plan.peak.at, plan.peak.end].includes(c.at)
                    : [0, 600000].includes(Math.abs(c.at - plan.peak.at)),
                )
              : undefined;
          return {
            e,
            ...plan,
            track,
            cutoff,
            originalAt: original?.at,
            phase:
              original?.start != null
                ? { start: original.start, end: original.end }
                : e.kind === 'lunar' && result.candidates?.length > 1
                  ? { start: result.candidates[0].at, end: result.candidates.at(-1).at }
                  : undefined,
            passStart: pass ? (original?.uid ?? original?.start) : undefined,
            ...(sat
              ? {
                  arc: { start: original.arcStart, end: original.arcEnd },
                  endNote: satelliteEnd(
                    plan.peak,
                    { exit: original.exit, samples: originalPoints },
                    vision,
                  ),
                }
              : {}),
            reason: assessed && !geometry ? 'obstacle' : result.reason,
            finish: result.finish,
            at: plan.peak?.at ?? original?.at ?? (e.launched ? now : at),
            sight: site && original ? vision(plan.peak || original) : undefined,
            light: site ? Observation.light(e, site) : undefined,
          };
        };
        const row = build(valid);
        if (assessed && valid.length) {
          const free = valid.filter((c) => vision(c).status === 'free');
          if (free.length === valid.length) row.allFree = true;
          else if (free.length) row.freePlan = build(free);
        }
        rows.push(row);
      }
    }
    return rows.sort((a, b) => a.at - b.at);
  }
  function exportEntries(rows, z, place, now) {
    const parts = rows
      .map((r) => globalThis.EventRuntime ? EventRuntime.exportWindow(r, now) : r)
      .filter(Boolean)
      .filter((r) => r.peak && !r.blocked)
      .flatMap((r) =>
        r.segments?.length > 1
          ? r.segments.map((seg, i) => ({
              ...r,
              peak: { ...r.peak, ...seg.peak, start: seg.start, end: seg.end },
              at: seg.peak.at,
              track: [seg.first, seg.last],
              endNote: i === r.segments.length - 1 ? r.endNote : 'Ende des passenden Abschnitts.',
              part: i + 1,
              cutoff: seg.end,
            }))
          : r,
      );
    const entries = [];
    for (const r of parts) {
      const { peak: v, e } = r,
        { label, info } = description(r, z);
      const uid =
        (r.uid || e.id) +
        (['starlink', 'iss', 'satellite'].includes(e.kind) ? '-' + (r.passStart ?? v.start) : '') +
        (r.part ? '-teil-' + r.part : '');
      const timed = r.recommended && !['starlink', 'mutual', 'iss', 'satellite'].includes(e.kind);
      const start = timed ? (r.weatherWindow?.start ?? v.at) : (v.start ?? v.at);
      const finish = timed
        ? (r.weatherWindow?.end ?? Math.min(v.at + 30 * 60000, r.weather.t + H, v.end ?? Infinity))
        : (v.end ?? v.at + 30 * 60000);
      const end = Math.min(finish, r.cutoff ?? Infinity);
      if (r.uid && end < start + 1000) continue;
      entries.push({
        uid,
        start,
        end: Math.max(start + 1000, end),
        title: titles(e) + ' · ' + place,
        location: place,
        details:
          (r.weatherWindow ? 'Beste Zeit ' + T.label(v.at, z) + ' Uhr · ' : '') +
          advice(r, z) +
          ' · ' +
          label +
          ' · ' +
          info +
          (e.sources?.includes('telescopius') ? ' Powered by https://telescopius.com/' : '') +
          (e.star ? ' IAU / Datastro · CC BY 4.0 · ' + LiveEvents.sources[0].url : ''),
      });
    }
    return entries;
  }
  function ics(rows, z, place, now, reminderMinutes = 15) {
    const iso = (t) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, '');
    const minutes = Number.isFinite(reminderMinutes) && reminderMinutes > 0 ? Math.round(reminderMinutes) : 0;
    const field = (t) =>
      t
        .replace(/\\/g, '\\\\')
        .replace(/([,;])/g, '\\$1')
        .replace(/[\r\n]+/g, '\\n');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sternenwetter//Himmelskalender DE//DE'];
    for (const item of exportEntries(rows, z, place, now)) {
      lines.push(
        'BEGIN:VEVENT',
        'UID:' + item.uid + '@sternenwetter',
        'DTSTAMP:' + iso(now),
        'DTSTART:' + iso(item.start),
        'DTEND:' + iso(item.end),
        'SUMMARY:' + field(item.title),
        'DESCRIPTION:' + field(item.details),
        ...(minutes
          ? [
              'BEGIN:VALARM',
              'ACTION:DISPLAY',
              'TRIGGER:-PT' + minutes + 'M',
              'DESCRIPTION:' + field('Erinnerung: ' + item.title),
              'END:VALARM',
            ]
          : []),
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
  let calendarDirty = false,
    derivedCategory = '',
    selectionLabel,
    weatherView,
    spaceView,
    satView,
    livePeriod,
    entries,
    rows = [],
    filtered = [],
    exportable = [],
    limits = null,
    limit = 18,
    observer,
    observerSite,
    observerReserve,
    onlyFree = false,
    lightMode = 'all',
    forecast,
    status,
    generation = 0,
    pending = false,
    model,
    phases,
    minute;
  function download(list, zone, place) {
    const text = ics(list, zone, place, Date.now());
    if (!text.includes('BEGIN:VEVENT')) return false;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
    link.download = 'sternenwetter-ereignisse.ics';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    return true;
  }
  const exportRows = (list) => download(list, model.zone, model.place.title);
  function exportRow(row) {
    const near = !model.manual || Places.distance(model.place, model.station) <= Laufwetter.config.radiusKm;
    const place = !model.manual ? model.place.title : near ? model.station.title : German.manual;
    const loc = near ? place : '';
    openExport(row, model.zone, place, null, loc);
  }
  function observeRow(row, source) {
    ObservationMap.open(row, limits, onlyFree, weatherView.clearOnly, source);
  }
  function openExport(row, zone, place, validate, location = place) {
    const items = exportEntries([row], zone, place, Date.now()).map((item) => ({ ...item, location }));
    if (!items.length) return false;
    const stillValid = () =>
      exportEntries([row], zone, place, Date.now()).length > 0 && (!validate || validate());
    return German.calendarDialog({
      heading: 'Termin speichern',
      items,
      zone,
      onDownload: () => download([row], zone, place),
      validate: stillValid,
    });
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
            `<li${point.at === r.at ? ' aria-current="step"' : ''}><strong>${['iss', 'satellite'].includes(r.e.kind) ? exact(point.at, z) : T.label(point.at, z)} Uhr</strong><span>${n(point.az)}°</span><span>${n(point.alt)}° Höhe</span></li>`,
        )
        .join('') +
      '</ol></figure>'
    );
  }
  let orbit,
    orbitLoading = false,
    orbitCheck = 0;
  let shared, sharedFlight, refreshFlight;
  function leaveShared() {
    if (!shared) return;
    model.sharedEvent = shared = sharedFlight = null;
    calendarDirty = true;
    clearTimeout(refreshFlight);
    $('sharedResult').hidden = true;
    if (!model.site?.hasHorizon) onlyFree = false;
    const url = new URL(location.href);
    for (const key of ['typ', 'eintrag', 'zeit']) url.searchParams.delete(key);
    url.hash = 'eventResults';
    if (location.protocol !== 'file:') history.replaceState(null, '', url.href);
  }
  function showShared(hit, reason) {
    if (!shared) return;
    const panel = $('sharedResult');
    let title = 'Ereignislink', text = 'Dieser Ereignislink ist ungültig.';
    if (!shared.invalid) {
      const current = hit?.e ? Date.parse(hit.e.at) : hit?.at;
      title = shared.type === 'iss' ? 'Geteilter ISS-Überflug'
        : shared.type === 'satellit' ? 'Geteilter Überflug · NORAD ' + shared.id
        : shared.type === 'zug' ? 'Geteilter Starlink-Zug' : 'Geteilter Termin';
      const place = Places.publicPlace(model);
      const station = shared.ort && Places.id(place) === PlaceSearch.key(shared.ort) ? place.title : '';
      const dayOnly = hit?.precision === 'DAY' || hit?.e?.precision === 'DAY';
      const when = dayOnly ? T.fmt(shared.at, 'UTC', { dateStyle: 'medium' }) + ' (UTC)'
        : shared.ort ? T.fmt(shared.at, station ? model.zone : 'UTC', { dateStyle: 'medium' })
        : fmt(shared.at, model.zone);
      text = [station, when].filter(Boolean).join(' · ');
      // The ISS answer already contains the station and, for a match, the date.
      if (shared.type === 'iss' && station) text = hit ? '' : when;
      if (reason) text += ' · ' + reason;
      else if (!hit) text += ' · Termin abgelaufen oder mit den aktuellen Daten und Filtern nicht verfügbar.';
      else if (!shared.ort && current !== shared.at) text += ' · Zeitpunkt wurde aktualisiert.';
    }
    panel.querySelector('strong span').textContent = title;
    panel.querySelector('.sharedDetails').textContent = text;
    panel.querySelector('button span').textContent = shared.ort ? 'Weitere Überflüge' : 'Weitere Ereignisse';
    if (panel.hidden) {
      panel.hidden = false;
      const target = panel.closest('#issIntro') ? $('special') : panel;
      target.scrollIntoView({ block: 'start' });
    }
  }
  // Resolve only the requested spacecraft, independently of favorites, pagination or the next night.
  function flightRows() {
    const now = Date.now(), link = shared;
    const none = (reason, retry = false) => ({ rows: [], reason, retry });
    if (link.at + 15 * 60000 < now) return none('Dieser Überflug ist vorbei.');
    if (link.at > now + 169 * H) return none('Außerhalb der aktuellen Bahnvorhersage.');
    if (!sharedFlight || now >= sharedFlight.checked + ISS.refreshAfter) {
      const job = sharedFlight = { checked: now, loading: true };
      const request = link.type === 'iss' ? ISS.load() : satView.forLink(link.id, link.at);
      request.then((e) => {
        if (e?.kind === 'iss') e = {
          ...e, kind: 'satellite', norad: '25544', sources: ['CATNR=25544'],
          finish: Date.parse(e.at) + 7 * day,
        };
        job.e = e;
      }).catch(() => { job.e = null; }).finally(() => {
        if (job !== sharedFlight) return;
        job.loading = false;
        render();
      });
    }
    const flight = sharedFlight;
    if (flight.loading) return none('Bahndaten werden geprüft …');
    const { e } = flight;
    if (!e || !ISS.currentEpoch(Date.parse(e.at), now) || Math.max(now, link.at) >= e.finish)
      return none('Keine gültigen Bahndaten für diesen Überflug verfügbar.', true);
    if (flight.place !== model.place) {
      flight.place = model.place;
      try {
        flight.arc = SatellitePasses.sharedArc(e, model.place, link.at, link.type === 'iss');
      } catch {
        flight.arc = null;
      }
    }
    const arc = flight.arc;
    if (!arc) return none('Mit den aktuellen Bahndaten lässt sich dieser Überflug nicht eindeutig bestätigen.');
    if (arc.arcEnd <= now) return none('Dieser Überflug ist vorbei.');
    if (!arc.samples.length) return none('Die Passage liegt im Erdschatten oder bei zu hellem Himmel.');
    const local = SatellitePasses.remaining(arc, now, e.finish);
    if (!local) return none('Das sichtbare Zeitfenster ist vorbei.');
    const list = derive({ events: [e], local }, model.place, model.e, now, { ...model, now }, limits, weatherView.clearOnly);
    const earlier = !list.length && limits && arc.samples.some((p) =>
      p.at < now && ObservationFilters.matches(p, limits, model.zone));
    clearTimeout(refreshFlight);
    const end = list[0]?.peak?.end ?? local.peak.end;
    refreshFlight = setTimeout(render, Math.max(1000, end - now + 1));
    return { rows: list, reason: list.length ? '' : earlier ? 'Dein Zeitfenster ist vorbei. Der Überflug läuft noch.'
      : 'Kein verbleibender Abschnitt passt zu deinen Filtern.' };
  }
  function shareRow(r) {
    const base = new URL(model.root, document.querySelector('link[rel=canonical]').href);
    const local = ['iss', 'satellit', 'zug'].includes(EventLinks.classify(r));
    const station = Places.publicPlace(model);
    let url;
    try {
      url = EventLinks.build(r, base, {
        station, filters: limits, free: onlyFree, reserve: model.reserve, weather: weatherView.sharedPreference,
      });
    } catch {
      url = null;
    }
    const note = !url ? 'Für ' + station.title + ' lässt sich dieser Überflug nicht eindeutig bestimmen.'
      : local && station.geo ? 'Der Link enthält die Koordinaten für ' + station.title + '.'
      : local ? 'Geteilt wird die Station ' + station.title + '. Genaue Koordinaten bleiben privat.' : '';
    const date = T.fmt(local ? r.at : Date.parse(r.e.at), local ? station.timezone : model.zone, { dateStyle: 'medium' });
    const title = EventRuntime.publication(r.e)?.title || titles(r.e) + ' · ' + date;
    German.shareResult(title, url?.href, note);
  }
  function stationRows(wanted) {
    $('issInfo').hidden = !wanted;
    $('liveStatus').hidden = wanted;
    if (
      wanted &&
      !orbitLoading &&
      (Date.now() - orbitCheck >= ISS.refreshAfter || Date.now() < orbitCheck)
    ) {
      orbitLoading = true;
      orbitCheck = Date.now();
      ISS.load()
        .then((data) => {
          orbit = data;
        })
        .catch(() => {
          orbit = null;
        })
        .finally(() => {
          orbitLoading = false;
          render();
        });
    }
    const e = orbit && ISS.currentEpoch(Date.parse(orbit.at), model.now) ? orbit : null;
    return e && (wanted || !$('category').value)
      ? derive({ events: [e] }, model.place, model.e, model.now, model, limits, weatherView.clearOnly)
      : [];
  }

  function issFilters(weather) {
    const parts = [ObservationFilters.issLimits(limits)];
    if (!shared) {
      for (const id of ['eventYear', 'eventMonth']) {
        if ($(id).value) parts.push($(id).selectedOptions[0].textContent);
      }
      if ($('eventSearch').value.trim()) parts.push('Suche „' + $('eventSearch').value.trim() + '“');
    }
    if (onlyFree) parts.push('Freie Sicht ' + $('sightMargin').selectedOptions[0].textContent);
    if (lightMode !== 'all') parts.push(lightMode === 'here' ? 'Hier gut geeignet' : 'Dunklerer Ort hilft');
    parts.push(weather);
    return parts.join(' · ');
  }

  // Use the final list after date, sight and weather filters. A shared link has
  // its own orbit check and must never borrow a pass from the general search.
  function issAnswer(view, retry, sharedReason) {
    const z = model.zone;
    const flight = sharedFlight?.place === model.place ? sharedFlight.e : null;
    const data = shared ? flight : orbit;
    const loading = shared ? sharedFlight?.loading : orbitLoading;
    const e = data && ISS.currentEpoch(Date.parse(data.at), model.now) ? data : null;
    const local = e && !shared ? ISS.local(e, model.place, model.e, model.now) : null;
    const rows = filtered.filter((r) => r.peak && EventLinks.classify(r) === 'iss');
    const row = rows[0];
    const canRetry = shared ? retry : !e && !loading;
    let text = '', position = '';
    if (row && !model.issPage) {
      const end = fmt(row.finish, z).replace(' · ', ' um ');
      text = 'Beleuchtete Überflüge ab 10° Höhe · berechnet bis ' + end + '.';
    } else if (row) {
      const v = row.peak;
      const date = T.fmt(v.start, z, { weekday: 'short', day: 'numeric', month: 'short' });
      const range = exact(v.start, z) + (v.start === v.end ? '' : '–' + exact(v.end, z));
      text = date + ' · ' + range + '\u00a0Uhr';
      position = direction(v.az) + ' · ' + n(v.alt, 1) + '° Höhe um ' + exact(v.at, z) + ' Uhr';
      position += row.blocked ? ' · Wetter ungünstig' : row.recommended
        ? row.weather.reason === 'good' ? ' · Wetter gut' : ' · Wetter eingeschränkt'
        : ' · Keine aktuelle Wetterprognose';
    } else if (!shared) {
      if (loading) text = 'Bahndaten der ISS werden geladen …';
      else if (!e) text = 'Keine aktuellen ISS-Bahndaten von CelesTrak. Überflüge lassen sich gerade nicht berechnen.';
      else if (!local.passes.length)
        text = 'Im berechneten Zeitraum ist hier kein beleuchteter Überflug ab 10° bei ausreichend dunklem Himmel zu sehen.';
      else text = 'Kein Überflug passt zu deinen Filtern. Prüfe Zeit, Blickrichtung, Höhe und Sichtbedingungen.';
    }
    $('issInfo').hidden = false;
    $('issRetry').hidden = !canRetry;
    $('issStatus').textContent = text;
    model.onISS({
      rows,
      message: sharedReason || text || 'Der geteilte Überflug ist mit den aktuellen Filtern nicht verfügbar.',
      retry: canRetry ? 'issRetry' : null,
    });
    if (!model.issPage) return;
    const place = model.manual ? 'Eigener Standort' : model.place.title;
    $('issPlace').textContent = place + ' · Ortszeit';
    $('issFilters').textContent = issFilters(view.filterLabel);
    const stamp = (at) => T.fmt(at, z, { dateStyle: 'medium', timeStyle: 'short' }) + ' Uhr';
    $('issEpoch').textContent = e
      ? 'Bahndaten (CelesTrak) vom ' + stamp(Date.parse(e.at)) + ' · Vorhersage bis ' + stamp(local?.finish ?? e.finish)
      : '';
    $('issPassLink').hidden = !row;
    $('issPosition').textContent = position;
    $('issPlan').hidden = false;
  }

  function initTargets() {
    const more = $('targetMore'),
      other = $('otherTargets');
    const direct = new Set(
      [...$('targetPicker').querySelectorAll('[data-category]')].map((b) => b.dataset.category),
    );
    // Keep the compact picker in sync with the calendar's categories.
    for (const option of $('category').options) {
      if (!option.value || direct.has(option.value) || option.value === 'solar,lunar') continue;
      const button = document.createElement('button');
      button.dataset.category = option.value;
      button.textContent = option.textContent;
      other.append(button);
    }
    function expand(open) {
      other.hidden = !open;
      more.setAttribute('aria-expanded', open);
    }
    more.onclick = () => expand(other.hidden);
    // Keep a private location in memory. A page navigation would lose it.
    $('jupiterMoons')?.addEventListener('click', (ev) => {
      if (!model.manual || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
      ev.preventDefault();
      other.querySelector('[data-category="mutual"]').click();
    });
    $('targetPicker').addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && !other.hidden) {
        expand(false);
        more.focus();
      }
    });
    $('targetPicker').addEventListener('click', (ev) => {
      const button = ev.target.closest('button');
      if (!button || button === more) return;
      if (button.dataset.body) expand(false);
      if (!button.dataset.category) return;
      if (button.dataset.category === 'iss' && $('category').value === 'iss') return;
      leaveShared();
      expand(false);
      $('eventYear').value = $('eventMonth').value = $('eventSearch').value = '';
      $('category').value = button.dataset.category;
      $('targetContext').hidden = false;
      $('targetContext').querySelector('strong').textContent = $('category').selectedOptions[0].textContent;
      filterChanged(weatherView.reset(null));
      if (button.dataset.body) return;
      $('eventResults').focus({ preventScroll: true });
      $('eventResults').scrollIntoView({ block: 'start' });
    });
  }
  // Keep the filters and target picker interactive before any catalog bytes
  // arrive. Only a successful load starts the calculation, using the latest model.
  const hasCatalog = () => Array.isArray(globalThis.EventData?.events) && Array.isArray(EventData.sources);
  let requestCatalog;
  function watchCatalog(params) {
    const section = $('special'), retry = $('catalogRetry');
    const src = document.body.dataset.calendarSrc;
    const direct = () => section.contains($(location.hash.slice(1)));
    let nearby, loading = false;
    function onHash() {
      if (direct()) load();
    }
    function load() {
      if (loading || entries) return;
      loading = true;
      nearby?.disconnect();
      section.removeEventListener('focusin', load);
      window.removeEventListener('hashchange', onHash);
      retry.hidden = true;
      $('eventTotal').textContent = 'Lade Himmelskalender …';
      $('eventRows').setAttribute('aria-busy', 'true');
      const script = document.createElement('script');
      script.src = src || model.root + 'js/event-data.js';
      function failed() {
        script.remove();
        loading = false;
        $('eventRows').removeAttribute('aria-busy');
        $('eventTotal').textContent = 'Himmelskalender nicht verfügbar';
        retry.hidden = false;
        if (model.body === 'ISS') model.onISS({ rows: [], message: $('eventTotal').textContent, retry: 'catalogRetry' });
      }
      script.onerror = failed;
      script.onload = () => {
        if (!hasCatalog()) return failed();
        $('eventTotal').textContent = 'Berechne Ortszeiten …';
        update(model, true);
        section.dispatchEvent(new Event('catalogready'));
      };
      document.head.append(script);
    }
    requestCatalog = load;
    retry.onclick = load;
    $('eventTotal').textContent = 'Himmelskalender';
    const linked = ['ereignis', 'kategorie', 'jahr', 'monat', 'zeit', 'termin'].some((key) => params.has(key));
    if (!src || shared || linked || model.body === 'ISS' || direct() || !window.IntersectionObserver) return load();
    nearby = new IntersectionObserver((changes) => {
      if (changes.some((entry) => entry.isIntersecting)) load();
    }, { rootMargin: '320px 0px' });
    nearby.observe(section);
    section.addEventListener('focusin', load);
    window.addEventListener('hashchange', onHash);
  }
  // Rare events depend on the local result. Explicit kinds can be checked
  // before spending time on the geometry of the rest of the catalog.
  function selectedCategory() {
    const category = $('category').value;
    return shared || category === 'rare' ? '' : category;
  }
  function filterChanged(recalculate = false) {
    if (entries && !['space', 'satellite'].includes($('category').value)) livePeriod();
    limit = 18;
    ObservationMap.recheck({ limits, onlyFree, clearOnly: weatherView.clearOnly });
    if (!entries) return requestCatalog();
    const category = selectedCategory();
    if ((derivedCategory || pending) && derivedCategory !== category) {
      calendarDirty = false;
      update(model, true);
    } else if ($('category').value === 'satellite') {
      calendarDirty ||= recalculate;
      render();
    } else if (recalculate || calendarDirty) {
      calendarDirty = false;
      update(model, true);
    } else render();
  }
  function render() {
    if (pending) return;
    const z = model.zone;
    const kinds = $('category').value,
      year = $('eventYear').value,
      month = $('eventMonth').value,
      query = $('eventSearch').value.trim().toLocaleLowerCase('de');
    // On small screens the selected fields are below the fold at #special.
    const period = [month && $('eventMonth').selectedOptions[0].textContent, year].filter(Boolean).join(' ');
    const topic = kinds && kinds !== 'iss' && $('category').selectedOptions[0].textContent;
    selectionLabel.textContent = [topic, period].filter(Boolean).join(' · ');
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
    const sat = kinds === 'satellite' && shared?.type !== 'satellit';
    const wantsISS = kinds === 'iss' || (!kinds && /\biss\b|raumstation/.test(query));
    if (!wantsISS && model.iss) model.onISS(null);
    if (model.issPage) $('issIntro').hidden = !wantsISS;
    if (!sat) satView.leave();
    const space = kinds === 'space';
    $('special').classList.toggle('spaceMode', space);
    $('spaceInfo').hidden = !space;
    $('eventSearch').placeholder = space
      ? 'Suche, z. B. Livestream oder NASA'
      : 'Ereignis suchen, z. B. Apophis';
    if (space) {
      $('targetContext').hidden = false;
      $('targetContext').querySelector('strong').textContent = $('category').selectedOptions[0].textContent;
      filtered = exportable = [];
      $('exportEvents').disabled = true;
      spaceView(model, { query, year, month, limit, shared, showShared });
      return;
    }
    let satelliteRows;
    if (sat) {
      $('targetContext').hidden = false;
      $('targetContext').querySelector('strong').textContent = 'Satelliten';
      $('issInfo').hidden = true;
      filtered = exportable = [];
      satelliteRows = satView.show(model, limits, weatherView.clearOnly);
      $('special').classList.toggle('satWaiting', !satelliteRows);
      if (!satelliteRows) return;
    } else $('special').classList.remove('satWaiting');
    const direct = shared?.type === 'iss' || shared?.type === 'satellit';
    const passes = direct ? [] : stationRows(wantsISS);
    if (direct) {
      $('issInfo').hidden = true;
      $('liveStatus').hidden = true;
    }
    const saved = !kinds && !shared
      ? satView
          .mixed(model, limits, weatherView.clearOnly)
          .filter((r) => r.e.norad !== '25544' || !passes.length)
      : [];
    const available =
      kinds === 'iss'
        ? passes
        : passes.length || saved.length
          ? [...rows, ...saved, ...passes].sort((a, b) => a.at - b.at)
          : rows;
    let sharedReason, retryFlight;
    let matching = sat
      ? satelliteRows
      : available.filter(
          (r) =>
            (kinds === 'rare' ? rare(r) : !kinds || kinds.split(',').includes(r.e.kind)) &&
            (!year || T.parts(r.at, z).year === +year) &&
            (!month || T.parts(r.at, z).month === +month) &&
            matchesSearch(r.e, query),
        );
    if (shared) {
      if (shared.invalid) matching = [];
      else if (shared.ort && (model.manual || Places.id(Places.publicPlace(model)) !== PlaceSearch.key(shared.ort))) {
        matching = [];
        sharedReason = 'Die verlinkte Station ist hier nicht verfügbar.';
      } else if (direct) {
        const result = flightRows();
        matching = result.rows;
        sharedReason = result.reason;
        retryFlight = result.retry;
      } else matching = EventLinks.match(shared, rows);
    }
    $('targetContext').hidden = !kinds && !wantsISS;
    $('targetContext').querySelector('strong').textContent = wantsISS
      ? 'ISS-Überflüge'
      : $('category').selectedOptions[0].textContent;
    const free = matching
      .map((r) => (r.allFree ? r : r.freePlan))
      .filter(Boolean)
      .sort((a, b) => a.at - b.at);
    const byLight = (list) => (lightMode === 'all' ? list : list.filter((r) => r.light === lightMode));
    const bySight = onlyFree ? free : matching;
    const scoped = byLight(bySight);
    const view = weatherView.render(scoped, model, titles);
    const count = (list) => weatherView.count(list, view.mode);
    $('freeCount').textContent = n(count(byLight(free)));
    $('freeSight').setAttribute('aria-pressed', String(onlyFree));
    for (const btn of $('siteFilters').querySelectorAll('[data-light]')) {
      const key = btn.dataset.light;
      btn.setAttribute('aria-pressed', String(key === lightMode));
      btn.querySelector('b').textContent = n(
        count(key === 'all' ? bySight : bySight.filter((r) => r.light === key)),
      );
    }
    const unknown = count(
      matching.filter((r) => r.light === 'unknown' || !r.sight || r.sight.status === 'unknown'),
    );
    $('siteNotice').textContent =
      (onlyFree || lightMode !== 'all') && unknown
        ? n(unknown) + ' Termine mit offenen Standortangaben. „Alle“ zeigt auch ungeprüfte Ziele.'
        : '';
    $('siteNotice').hidden = !$('siteNotice').textContent;
    filtered = sat ? satView.sort(view.filtered, view.splitAt) : view.filtered;
    if (shared && onlyFree && !model.site?.hasHorizon) {
      $('freeSight').disabled = false;
      sharedReason ||= 'Der Horizont ist hier unbekannt. Deaktiviere „Freie Sicht“, um die Passage zu sehen.';
    }
    if (wantsISS) issAnswer(view, retryFlight, sharedReason);
    showShared(filtered[0], sharedReason || (matching.length && !filtered.length
      ? 'Die aktuellen Sicht- oder Wetterfilter schließen diesen Treffer aus.' : ''));
    exportable = view.exportRows;
    $('eventTotal').textContent =
      wantsISS && orbitLoading
        ? 'Berechne Überflüge …'
        : filtered.length === 1
          ? '1 Eintrag'
          : n(filtered.length) + ' Einträge';
    $('eventJumpCount').textContent = n(filtered.length) + ' Treffer';
    $('exportEvents').disabled = !exportable.some((r) => r.peak && !r.blocked);
    const card = (r, i, inBlock = false) => {
      const { e, peak: v } = r,
        { info, label } = description(r, z, true);
      const d = T.parts(r.at, z);
      const month = T.fmt(r.at, z, { month: 'short' }).replace('.', '');
      const precise = ['mutual', 'iss', 'satellite'].includes(e.kind);
      const when =
        e.launched && !v
          ? 'Starlink-Check'
          : v
            ? (precise ? exact(v.at, z) : T.label(v.at, z)) + ' Uhr'
            : e.basis === 'perihelion'
              ? 'Sonnennähe'
              : e.kind === 'minor' || e.approx
                ? 'Ungefährer Termin'
                : T.label(r.at, z) + ' Uhr';
      const flight = e.kind === 'satellite' && v && r.track?.length;
      const action = flight
        ? e.stationary
          ? 'Beobachtungszeit ' + exact(v.start, z) + '–' + exact(v.end, z) + ' Uhr · ' + direction(v.az)
          : 'Ab ' +
            exact(v.start, z) +
            ' Uhr im ' +
            direction(r.track[0].az) +
            ' suchen · ' +
            n(v.alt) +
            '° um ' +
            exact(v.at, z) +
            ' Uhr · bis ' +
            exact(v.end, z) +
            ' Uhr im ' +
            direction(r.track.at(-1).az)
        : null;
      const links = e.sources
        .map(
          (key) =>
            (e.kind === 'satellite' ? SatelliteSources.source(key) : null) ||
            (key === 'iss' ? ISS.source : null) ||
            LiveEvents.sources.find((s) => s.key === key) ||
            EventData.sources.find((s) => s.key === key),
        )
        .filter(Boolean);
      const outside = EventWeather.outsideForecast(r);
      const page = globalThis.EventPages && Object.hasOwn(EventPages, e.id) ? EventPages[e.id] : null;
      const title = esc(titles(e));
      const heading = page ? `<a href="${esc(model.root + page.path)}">${title}</a>` : title;
      const section =
        !inBlock && i === view.splitAt
          ? `<h3 class="planHeading">${icon('clock', 18)}Termine außerhalb der Wetterprognose</h3>`
          : '';
      return `${section}<article class="eventRow ${r.recommended ? 'possible' : r.blocked ? 'unsuitable' : outside ? 'futurePlan' : ''}">
       <div class="dateBlock"><span>${d.day}. ${month}</span> <small>${d.year}</small></div>
       <div class="eventCopy"><h3>${heading}</h3>
         <div class="eventTime">${r.blocked ? 'Nicht empfohlen · ' : flight ? (r.recommended ? '' : outside ? 'Planungszeit · Wetter noch offen · ' : 'Planungszeit · ') : r.recommended ? 'Beobachten um ' : outside ? 'Astronomische Planungszeit ' : v && !e.launched ? 'Planungszeit ' : ''}${action || when + ' · ' + esc(label)}</div>
         ${EventWeather.row(r, model, advice)}
         ${!flight && v?.start && !r.weatherHours ? `<small>${precise ? exact(v.start, z) : T.label(v.start, z)}–${precise ? exact(v.end, z) : T.label(v.end, z)} Uhr</small>` : ''}
         ${flight ? '<p>' + esc(info) + '</p><details class="satTrack"><summary>Azimut und Höhe</summary>' + trackMarkup(r, z) + '</details>' : trackMarkup(r, z)}
         ${ObservationMap.row(r, i)}
         ${e.kind === 'satellite' ? satView.favorite(e.norad) : ''}
         ${flight ? '' : '<p>' + esc(info) + '</p>'}
         ${page ? `<div class="eventShare" data-page="${esc(e.id)}">${German.eventButtons(true)}</div>` : ''}
         <details><summary>Quellen &amp; Datenstand</summary>${links.map((s) => (s.url ? source(s) : esc(s.name))).join(' · ')}<br>${e.kind === 'satellite' ? 'Bahnepoche ' : e.retrieved === e.updated ? 'Live-Abruf ' : 'Stand '}${fmt(Date.parse(e.updated), z)}${e.retrieved && e.retrieved !== e.updated ? (e.kind === 'satellite' ? ' · Geladen ' : ' · Live-Abruf ') + fmt(Date.parse(e.retrieved), z) : ''}</details>
       </div>
       <div class="resultActions">${German.resultButton(titles(e), i, !!page)}
       ${globalThis.AstroCatalog?.fromEventRow(r, titles(e)) ? `<button class="square astroEvent" data-astroindex="${i}" title="In „Plan the night“ übernehmen" aria-label="${esc(titles(e))} in Plan the night übernehmen">${icon('camera', 18)}</button>` : ''}
       ${v && !r.blocked ? `<button class="square saveEvent" data-eventindex="${i}" title="Termin speichern" aria-label="${esc(titles(e))} speichern">${icon('calendar', 18)}</button>` : ''}</div>
     </article>`;
    };
    $('eventRows').innerHTML =
      (sat
        ? satView.display(filtered, view.splitAt, card)
        : filtered
            .slice(0, limit)
            .map((r, i) => card(r, i))
            .join('')) ||
      (shared || scoped.length || (wantsISS && (!passes.length || model.issPage))
        ? ''
        : '<p class="emptyEvents">Keine passenden Einträge. Ändere die Filter oder prüfe den nächsten Datenstand.</p>');
    for (const button of $('eventRows').querySelectorAll('[data-observe]')) {
      const row = filtered[+button.dataset.observe];
      button.dataset.id = row.e.id;
      button.dataset.pass = row.passStart;
    }
    if (sat) {
      satView.bind(filtered, card);
      return;
    }
    $('moreEvents').hidden = filtered.length <= limit;
    $('moreEvents').textContent = 'Weitere Ereignisse (' + Math.max(0, filtered.length - limit) + ')';
  }
  function update(m, force = false) {
    model = m;
    const nextPhases = EventRuntime.signature(m.now);
    if (!m.site?.hasHorizon && !shared?.free) onlyFree = false;
    if (m.site?.group == null) lightMode = 'all';
    if (
      !force &&
      observer === m.e &&
      observerSite === m.site &&
      observerReserve === m.reserve &&
      forecast === m.forecast &&
      phases === nextPhases &&
      status === m.status &&
      minute === Math.floor(m.now / 60000)
    )
      return;
    forecast = m.forecast;
    phases = nextPhases;
    status = m.status;
    const request = ++generation;
    pending = true;
    if (hasCatalog()) $('eventRows').setAttribute('aria-busy', 'true');
    $('eventRows').inert = true;
    $('moreEvents').hidden = true;
    $('exportEvents').disabled = true;
    $('forecastTitle').textContent = 'Sternenwetter für ' + m.place.title;
    $('eventWeather').textContent = EventWeather.forecastText(m);
    const first = !observer, placeChanged = observer !== m.e;
    observer = m.e;
    observerSite = m.site;
    observerReserve = m.reserve;
    minute = Math.floor(m.now / 60000);
    if (first) {
      shared = m.sharedEvent;
      selectionLabel = document.createElement('span');
      $('eventTitle').append(selectionLabel);
      if (m.issPage) {
        $('issPosition').before($('issInfo'));
        if (shared?.type === 'iss') {
          $('issInfo').before($('sharedResult'));
          // Keep the identifying fragment when jumping to the shared row.
          $('issPassLink').onclick = (ev) => {
            if (!shared) return;
            ev.preventDefault();
            $('eventResults').focus({ preventScroll: true });
            $('eventRows').scrollIntoView();
          };
        }
      }
      weatherView = EventWeather.init(filterChanged);
      spaceView = Spaceflight.init(render);
      satView = SatellitePanel.init(render, derive, () => {
        orbit = null;
        orbitCheck = 0;
      });
      initTargets();
      $('freeSight').onclick = () => {
        onlyFree = !onlyFree;
        filterChanged();
      };
      for (const b of $('siteFilters').querySelectorAll('[data-light]'))
        b.onclick = () => {
          lightMode = b.dataset.light;
          filterChanged();
        };
      $('sightMargin').onchange = () => {
        m.reserve = Number($('sightMargin').value);
        filterChanged(true);
      };
      $('issRetry').onclick = () => {
        if (shared?.type === 'iss') sharedFlight = null;
        else orbitCheck = 0;
        render();
      };
      if (shared?.filters) {
        limits = shared.filters;
        onlyFree = shared.free;
        m.reserve = shared.reserve;
        $('sightMargin').value = shared.reserve;
      }
      ObservationFilters.init((selection) => {
        limits = selection;
        filterChanged(true);
      }, limits);
      const years = new Set([...$('eventYear').options].filter((o) => o.value).map((o) => +o.value));
      for (let month = 1; month <= 12; month++)
        $('eventMonth').add(
          new Option(T.fmt(Date.UTC(2027, month - 1, 15), 'UTC', { month: 'long' }), month),
        );
      const params = new URLSearchParams(location.search);
      if (shared) {
        $('category').value = shared.category || '';
        weatherView.reset(shared.weather ? 'weather' : 'all', shared.weather || 'gaps');
        if (shared.id?.startsWith('live-')) $('eventYear').value = new Date(shared.at).getUTCFullYear();
      } else if (params.get('ereignis')) $('eventSearch').value = params.get('ereignis');
      else if (m.issPage || m.body === 'ISS') {
        $('category').value = 'iss';
        if (m.issPage && !Places.anchor(location.hash)) $('special').scrollIntoView();
      } else {
        const { category, year, month } = EventLinks.calendarFilters(params, years);
        $('category').value = category;
        $('eventYear').value = year;
        $('eventMonth').value = month;
        if (year || category) weatherView.reset('all');
      }
      $('sharedResult').querySelector('button').onclick = () => {
        leaveShared();
        filterChanged(true);
      };
      $('eventSearch').oninput = () => { leaveShared(); filterChanged(); };
      // A search field also fires change on blur. Replacing the list then
      // would remove the tapped result before the browser dispatches click.
      $('eventFilters').onchange = (ev) => {
        if (ev.target !== $('eventSearch')) { leaveShared(); filterChanged(); }
      };
      for (const btn of $('eventSidebar').querySelectorAll('[data-pick]')) {
        const pick = btn.dataset.pick;
        const year = btn.dataset.year || '';
        btn.onclick = () => {
          leaveShared();
          if (!pick) {
            onlyFree = false;
            lightMode = 'all';
          }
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
          // A quick pick near the bottom can leave the first match above the viewport.
          const results = $('eventResults');
          if (pick && results.getBoundingClientRect().top < 0) results.scrollIntoView();
        };
      }
      $('moreEvents').onclick = () => {
        if ($('category').value === 'satellite') return satView.more();
        limit += 24;
        render();
      };
      $('exportEvents').onclick = () => exportRows(exportable);
      $('eventRows').onclick = (ev) => {
        const result = ev.target.closest('[data-share-result]');
        if (result) {
          const r = filtered[+result.dataset.shareResult];
          if (r) shareRow(r);
          return;
        }
        const share = ev.target.closest('[data-share-event]');
        if (share) {
          const page = EventPages[share.closest('[data-page]').dataset.page];
          German.shareEvent({ ...page, path: model.root + page.path }, share.dataset.shareEvent, Places.publicPlace(model));
          return;
        }
        satView.click(ev);
        const map = ev.target.closest('[data-observe]');
        if (map) {
          const row = filtered[+map.dataset.observe];
          observeRow(row, map);
        }
        const hour = ev.target.closest('.eventHours button');
        if (hour) EventWeather.inspect(hour);
        const astroBtn = ev.target.closest('[data-astroindex]');
        if (astroBtn) {
          const r = filtered[+astroBtn.dataset.astroindex];
          const target = r && globalThis.AstroCatalog?.fromEventRow(r, titles(r.e));
          if (target && globalThis.AstroPanel) AstroPanel.addAndOpen(target);
          return;
        }
        const btn = ev.target.closest('[data-eventindex]');
        if (btn) exportRow(filtered[+btn.dataset.eventindex]);
      };
      if (!hasCatalog()) {
        $('liveSettings').inert = true;
        watchCatalog(params);
      }
    }
    $('eventTown').textContent = m.place.title;
    if (!hasCatalog()) return;
    if (!entries) {
      entries = EventData.events;
      $('liveSettings').inert = false;
      livePeriod = LiveEvents.init((events) => {
        entries = events;
        update(model, true);
      });
      for (const btn of $('eventSidebar').querySelectorAll('[data-pick][data-year]')) {
        const { year, pick } = btn.dataset;
        btn.hidden = !entries.some((e) =>
          e.at.startsWith(year) && Date.parse(e.at) > m.now && matchesSearch(e, pick.toLowerCase()));
      }
      $('eventSources').innerHTML = EventData.sources
        .map(
          (s) =>
            `<li>${source(s)} · ${esc(s.key)} · ${s.ok ? s.count + ' Datensätze' : 'Abruf fehlgeschlagen'}</li>`,
        )
        .join('');
    }
    $('eventVersion').textContent = 'Datenstand ' + fmt(Date.parse(EventData.updated), m.zone);
    // Never leave the previous location's prediction on screen during an update.
    if (m.issPage && placeChanged) $('issPlan').hidden = true;
    derivedCategory = selectedCategory();
    const kinds = derivedCategory && derivedCategory.split(',');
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
        // A shared link needs only its own record. Leaving it restores the full calendar.
        const selected = shared ? entries.filter((e) => e.id === shared.id)
          : kinds ? entries.filter((e) => kinds.includes(e.kind)) : entries;
        const collected = [];
        let cursor = 0;
        function chunk() {
          if (current !== observer || request !== generation) return;
          const tick = performance.now();
          do {
            const events = selected.slice(cursor, cursor + 6);
            collected.push(...derive({ events }, m.place, m.e, m.now, m, limits, weatherView.clearOnly));
            cursor += events.length;
          } while (cursor < selected.length && performance.now() - tick < 18);
          if (cursor < selected.length) {
            if (globalThis.scheduler?.yield) scheduler.yield().then(chunk);
            else setTimeout(chunk, 0);
            return;
          }
          pending = false;
          $('eventRows').setAttribute('aria-busy', 'false');
          $('eventRows').inert = false;
          const now = Date.now();
          rows = collected.filter((r) => EventRuntime.eligible(r.e, now)).sort((a, b) => a.at - b.at);
          render();
        }
        chunk();
      },
      !shared && !kinds && status === 'loading' ? 750 : 0,
    );
  }
  return { update, derive, ics, exportEntries, openExport, exportRow, shareRow, observeRow,
    titles, description, advice, safety, download };
})();
