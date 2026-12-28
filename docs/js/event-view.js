// The generator and the browser render the same dated content at each transition.
globalThis.EventView = (() => {
  const zone = 'Europe/Berlin';
  const range = new Intl.DateTimeFormat('de-DE', { timeZone: zone, dateStyle: 'long' });
  const date = (t) => NightTime.fmt(t, zone, { dateStyle: 'long' });
  const clock = (t) => NightTime.clock(Math.round(t / 60000) * 60000, zone);
  const labels = { ongoing: 'Laufend', upcoming: 'Bevorstehend', archived: 'Archiv', unconfirmed: 'Unbestätigt' };
  const symbol = (kind) => ({ solar: 'eclipse', lunar: 'eclipse', meteor: 'meteor', asteroid: 'orbit' })[kind] || 'star';


  function esc(s) {
    return String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  }

  function notice(status) {
    if (status.state === 'archived')
      return 'Der Beobachtungszeitraum ist vorbei. Diese Seite bewahrt den damaligen Termin und seine Quellen.';
    else if (status.state === 'unconfirmed')
      return 'Der Termin ist derzeit unbestätigt. Bis zur erneuten Prüfung sind die Beobachtungszeiten ausgeblendet.';
  }

  function timeRange({ startsAt, endsAt }, ongoing) {
    const time = (t) => `<time datetime="${new Date(t).toISOString()}">${clock(t)}</time>`;
    const dates = range.formatRange(startsAt, endsAt);
    return `<li><span>${dates}</span>${ongoing ? 'bis ' : time(startsAt) + ' – '}${time(endsAt)} Uhr</li>`;
  }

  // Reuse the app's local calculations. Comparing these fixed times never requires a weather forecast.
  function comparison(item, cities, root) {
    const { event, data, status } = item;
    const { startsAt: start, endsAt: end } = status.remaining[0];
    // Keep the original evening to find twilight even when the remaining night starts after midnight.
    const nights = data.windows.slice(-status.remaining.length);
    let columns, text;
    if (event.kind === 'solar') {
      columns = ['Beginn', 'Maximum', 'Ende', 'Bedeckt'];
      text = 'Der Anteil der verdeckten Sonnenfläche bezieht sich auf das örtliche Maximum.';
    } else if (event.kind === 'lunar') {
      columns = ['Sichtbar', 'Phase'];
      text = 'Der Mond steht mindestens 1° hoch, die Sonne unter dem Horizont. Die Zeitspanne umfasst auch den Halbschatten. Die letzte Spalte nennt die stärkste noch sichtbare Phase.';
    } else if (event.kind === 'meteor') {
      columns = nights.map((w) => NightTime.fmt(Date.parse(w.startsAt), zone, { day: 'numeric', month: 'short' }) + ' abends');
      text = 'Die Sonne steht mindestens 12° unter dem Horizont. Die zweite Uhrzeit gehört zum nächsten Morgen.';
    } else if (event.kind === 'asteroid') {
      columns = ['Planungszeit', 'Richtung', 'Höhe'];
      text = 'Die Planungszeit berücksichtigt Dunkelheit, Höhe und die geschätzte Helligkeit. Die Bahndaten können sich noch ändern.';
    } else return '';

    const rows = cities.map((city) => {
      const sky = Ephemeris.create(city);
      let cells;
      if (event.kind === 'meteor') {
        cells = nights.map((w) => {
          const a = Date.parse(w.startsAt), b = Date.parse(w.endsAt);
          const [dusk] = sky.crossings('Sun', a - 3600000, b, -1, -12);
          const [dawn] = sky.crossings('Sun', a, b + 3600000, 1, -12);
          const from = Math.max(a, dusk), until = Math.min(b, dawn);
          if (!(from < until && start < until)) return '–';
          return (from < start ? 'bis ' : clock(from) + '–') + clock(until);
        });
      } else if (event.kind === 'lunar') {
        const window = SkyEvents.lunarWindow(event, sky);
        const phase = SkyEvents.local(event, city, sky, start).peak?.type;
        const until = Math.min(end, window?.end);
        const from = Math.max(start, window?.start);
        const labels = { total: 'Total', partial: 'Partiell', penumbral: 'Halbschatten' };
        cells = from < until && phase
          ? [(window.start < start ? 'bis ' : clock(from) + '–') + clock(until), labels[phase]]
          : ['–', '–'];
      } else {
        const v = SkyEvents.local(event, city, sky, start).peak;
        if (!v || v.at >= end) cells = columns.map(() => '–');
        else if (event.kind === 'solar') {
          const percent = Math.round(v.portion * 100);
          const contact = (t) => t < start ? '–' : clock(t);
          cells = [contact(v.start), contact(v.maximum), contact(v.end),
            `<meter min="0" max="100" value="${percent}" aria-hidden="true"></meter>${percent} %`];
        } else {
          const compass = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
          cells = [clock(v.at), compass[Math.round(v.az / 45) % 8], Math.round(v.alt) + '°'];
        }
      }
      const link = `${root}orte/${Places.id(city)}.html`;
      return `<tr data-station="${Places.id(city)}"><th scope="row"><a href="${link}">${esc(city.title)}</a></th>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`;
    });
    if (status.state === 'ongoing') text += ' Bereits vergangene Zeiten sind ausgeblendet.';
    return `<section class="comparison"><h2>Sichtbarkeit im Vergleich</h2><p>${text}</p>
      <table><caption>Ortszeit · auf Minuten gerundet</caption>
      <thead><tr><th scope="col">Ort</th>${columns.map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead>
      <tbody>${rows.join('\n')}</tbody></table>
      <p class="note">Die Berechnung setzt freie Sicht voraus. Bewölkung und örtliche Hindernisse können die Sicht einschränken.</p></section>`;
  }

  // Both the static build and the open guide use the first remaining confirmed window.
  function guideTarget(series, entries, root) {
    const next = entries.filter((e) => e.record.seriesId === series && e.status.canPlan)
      .sort((a, b) => a.status.remaining[0].startsAt - b.status.remaining[0].startsAt || a.at - b.at)[0];
    return next ? { href: root + next.record.path, label: next.name + ' am ' + date(next.at) }
      : { href: root + 'index.html#special', label: 'Zum Himmelskalender' };
  }

  function actions(item, entries, root) {
    const { record, status, at } = item;
    const other = entries.find((e) => record.seriesId && e.record.seriesId === record.seriesId && e.at > at && e.status.canPlan);
    const successor = status.state === 'archived' && other
      ? `<a class="action" href="${root}${other.record.path}">${other.name} am ${date(other.at)} ansehen ${icon('next', 16)}</a>`
      : '';
    const fallback = `<a class="action" href="${root}index.html#special">Zum Himmelskalender ${icon('next', 16)}</a>`;
    return { successor, fallback };
  }

  function observingTimes(status) {
    const windows = status.remaining.map((w, i) => timeRange(w, !i && status.state === 'ongoing'));
    const times = windows.length ? `<section class="box"><h2>${icon('clock')} Beobachtungszeit</h2>
      <ul class="times">${windows.join('')}</ul><p class="note">Zeitspanne über alle erfassten Orte · Ortszeit Berlin</p></section>` : '';
    return times;
  }

  function overview(items, root) {
    function row(item) {
      const { record, at, name, status, event } = item;
      const day = NightTime.fmt(at, zone, { day: '2-digit' });
      const mon = NightTime.fmt(at, zone, { month: 'short' });
      return `<li><a class="entry" data-state="${status.state}" data-entry="${record.id}" href="${root}${record.path}">
        <span class="day" aria-hidden="true">${day}<small>${mon}</small></span>
        <span class="topic">${icon(symbol(event?.kind), 23)}</span>
        <span><b>${name}</b><small>${date(at)} · ${labels[status.state]}</small></span>${icon('next')}</a></li>`;
    }
    const groups = [
      ['Beobachtungstermine', items.filter((e) => e.status.canPlan)],
      ['Unbestätigte Termine', items.filter((e) => e.status.state === 'unconfirmed')],
      ['Archiv', items.filter((e) => e.status.state === 'archived').reverse()],
    ];
    const content = groups.filter(([, list]) => list.length).map(([label, list]) =>
      `<section><h2>${label}</h2><ul class="list">${list.map(row).join('')}</ul></section>`).join('');
    const active = items.some((e) => e.status.canPlan);
    const pending = items.some((e) => e.status.state === 'unconfirmed');
    const state = active ? 'current' : pending ? 'unconfirmed' : 'archived';
    const lead = active ? 'Vergleiche die Beobachtungszeiten in Deutschland, Österreich und der Schweiz. Wähle einen Termin für die örtliche Sichtbarkeit.'
      : pending ? 'Für diesen Zeitraum sind derzeit keine bestätigten Beobachtungstermine offen.'
      : 'Für diesen Zeitraum sind keine weiteren Beobachtungstermine eingetragen.';
    return { state, lead, active, content: content || '<p>Für diesen Zeitraum sind keine Termine eingetragen.</p>' };
  }
  return { labels, notice, clock, date, comparison, observingTimes, guideTarget, actions, overview, esc };
})();
