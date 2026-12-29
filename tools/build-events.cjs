// Render a release at one instant. No browser scripts or live requests are needed to read the pages.
const fs = require('node:fs');
const path = require('node:path');
const { evaluate } = require('../docs/js/event-status.js');
const { monthFor, monthsFor, snapshot, writeNotices, sourceLinks, escapeHTML: esc } = require('./event-paths.cjs');
const { card } = require('./event-cards.cjs');
const guides = require('./event-guides.cjs');
const template = fs.readFileSync(path.join(__dirname, 'event-template.html'), 'utf8');
require('../docs/js/event-view.js');
const { labels, notice, date, clock, comparison, observingTimes, actions } = EventView;
const zone = 'Europe/Berlin';
const month = (key) => NightTime.fmt(Date.parse(key.replace('/', '-') + '-01T12:00Z'), zone, { month: 'long' });
const index = (key) => 'ereignisse/' + (key ? key + '/' : '') + 'index.html';

function describe(record, catalog, now) {
  const data = snapshot(record, catalog);
  const status = evaluate(data, now);
  const at = Date.parse(record.archive.at);
  const name = esc(record.archive.title);
  const key = monthFor(record.archive.at);
  const event = status.canPlan ? catalog.events.find((e) => e.id === record.catalogIds[0]) : null;
  let lead = 'Die angegebenen Zeiten gelten für die im Kalender erfassten Orte.';
  if (!status.canPlan) lead = notice(status);
  else if (event.kind === 'solar')
    lead = 'Wie viel der Sonnenscheibe verdeckt der Mond? Vergleiche Beginn, Maximum und Ende der Finsternis in neun Städten.';
  else if (event.kind === 'lunar') {
    const peak = 'Die Finsternis erreicht um ' + clock(at) + ' Uhr ihr Maximum. ';
    lead = peak + (at < Date.parse(record.windows[0].startsAt)
      ? 'An den erfassten Orten geht der Mond erst danach auf. Welche Phase kannst du noch sehen?'
      : event.type === 'penumbral'
        ? 'Der Mond durchquert nur den Halbschatten der Erde. Achte auf eine leichte Verdunkelung der Mondscheibe.'
        : 'Vergleiche, wann der Mond in neun Städten über dem Horizont steht und welche Phase du sehen kannst.');
  } else if (event.kind === 'meteor')
    lead = `Das Maximum wird gegen ${clock(at)} Uhr erwartet. Wann ist der Himmel rund um diesen Termin dunkel genug für Sternschnuppen?`;
  else if (event.kind === 'asteroid' && event.au) {
    const distance = Math.round(event.au * 149597870.7 / 1000) * 1000;
    lead = `Gegen ${clock(at)} Uhr kommt der Asteroid dem Erdmittelpunkt auf rund ${distance.toLocaleString('de-DE')} km nahe. Der günstigste Blick kann schon früher möglich sein.`;
  }
  return { record, data, status, event, name, key, at, lead };
}

function sources(item, root) {
  const { record, data } = item;
  const checked = data.checkedAt ? 'Zuletzt geprüft am ' + date(Date.parse(data.checkedAt)) : 'Prüfdatum unbekannt';
  const credits = [];
  if (record.archive.sources.some((s) => /^(solar|lunar)-/.test(s.key)))
    credits.push("Eclipse Predictions by Fred Espenak, NASA's GSFC");
  if (record.archive.sources.some((s) => s.key.startsWith('almanac-')))
    credits.push('Sky Event Almanacs Courtesy of Fred Espenak, www.AstroPixels.com');
  const guide = guides[record.seriesId];
  const more = guide ? `<p class="note"><a href="${root}wissen/${record.seriesId}.html">Ratgeber · ${guide.title} beobachten</a></p>` : '';
  return `<section class="sources"><h2>Quellen und Datenstand</h2><p>${checked}</p>
    ${sourceLinks(record)}${credits.length ? '<p class="note">' + credits.join('<br>') + '</p>' : ''}${more}</section>`;
}

function details(item, entries, cities, root) {
  const { record, event, status, at } = item;
  const { successor, fallback } = actions(item, entries, root);
  const safety = event?.kind === 'solar' ? `<section class="warning"><h2>${icon('info')} Augen schützen</h2>
    <p>Schau nur mit einer unbeschädigten Sonnenfinsternisbrille direkt zur Sonne. Eine Sonnenbrille reicht nicht. Ferngläser und Teleskope brauchen einen speziellen Sonnenfilter vor der Öffnung.</p>
    <a href="https://science.nasa.gov/eclipses/safety/" rel="noreferrer">Sicherheitshinweise der NASA ↗</a></section>` : '';
  const times = observingTimes(status);
  return {
    content: (status.canPlan ? comparison(item, cities, root) : successor || fallback) + sources(item, root),
    aside: times + safety + (status.canPlan ? fallback : ''),
  };
}

function guideList(root) {
  const rows = Object.entries(guides).map(([id, guide]) =>
    `<li><a href="${root}wissen/${id}.html">${guide.title} ${icon('next', 17)}</a></li>`);
  return `<nav class="box periods"><h2>Ratgeber</h2><ul>${rows.join('')}</ul></nav>`;
}

function guidePage(series, guide, entries, root) {
  const link = EventView.guideTarget(series, entries, root);
  const heading = guide.title + ' beobachten';
  const sections = guide.sections.map(([title, text]) => `<section><h2>${title}</h2><p>${text}</p></section>`);
  const url = guide.url || 'https://science.nasa.gov/solar-system/meteors-meteorites/' + guide.source + '/';
  return {
    state: 'guide', heading, title: heading, lead: guide.lead, description: guide.lead,
    eyebrow: `<span>Ratgeber</span> ${guide.season}`,
    content: sections.join('\n') + `<section class="sources"><h2>Weiterlesen</h2>
      <p><a href="${url}" rel="noreferrer">NASA · ${guide.title} ↗</a></p>
      <a href="${root}ereignisse/index.html">Alle Ereignisse nach Monat</a></section>`,
    aside: `<section class="box guideNext"><h2>${icon('calendar')} Beobachtung planen</h2>
      <a class="action" data-series="${series}" href="${link.href}"><span>${link.label}</span>${icon('next', 17)}</a></section>`,
  };
}

function overview(items, periods, root) {
  const { content, state, lead, active } = EventView.overview(items, root);
  const links = periods.map((key) => {
    const title = key.includes('/') ? month(key) + ' ' + key.slice(0, 4) : key;
    return `<li><a href="${root}${index(key)}">${title} ${icon('next', 17)}</a></li>`;
  });
  const nav = links.length ? `<nav class="box periods"><h2>${icon('calendar')} ${periods[0].includes('/') ? 'Monate' : 'Jahre'}</h2><ul>${links.join('')}</ul></nav>` : '';
  const aside = nav + `<a class="action" href="${root}index.html#special">Zum Himmelskalender ${icon('next', 16)}</a>`;
  return { content, aside, state, lead, active };
}

function sharing(record, title, description, root, base, output) {
  const image = card(record);
  const tags = [
    ['og:type', 'website'],
    ['og:site_name', 'Sternenwetter'],
    ['og:locale', 'de_DE'],
    ['og:title', title],
    ['og:description', description],
    ['og:url', esc(new URL(record.path, base).href)],
  ];
  if (fs.existsSync(path.join(output, image.file))) {
    tags.push(
      ['og:image', esc(new URL(image.file, base).href)],
      ['og:image:type', 'image/jpeg'],
      ['og:image:width', '1200'],
      ['og:image:height', '630'],
      ['og:image:alt', esc(image.title + ' · ' + image.date + ' · Sternenwetter')],
    );
  } else console.warn('Missing preview image for ' + record.id + '. Run node tools/event-cards.cjs');
  return {
    social: tags.map(([property, value]) => `<meta property="${property}" content="${value}">`).join('\n'),
    share: `\n      <div class="eventShare" hidden>${German.eventButtons()}</div>`,
    dialog: `<dialog id="dialog" aria-labelledby="modalTitle">
  <div class="head"><h2 id="modalTitle"></h2><button id="close" aria-label="Schließen">${icon('close')}</button></div>
  <div id="modal"></div>
</dialog>`,
  };
}

module.exports = function buildEvents({ published, catalog, now, cities, rootFor, writePage, output, base }) {
  const entries = published.events.map((p) => describe(p, catalog, now)).sort((a, b) => a.at - b.at);
  const eventPages = Object.create(null);
  const periods = new Map([['', new Set(entries)]]);
  function include(key, entry) {
    if (!periods.has(key)) periods.set(key, new Set());
    if (entry) periods.get(key).add(entry);
  }
  function render(file, key, fields, indexable, robots = '') {
    const root = rootFor(file);
    const parts = [`<a href="${root}index.html">Start</a>`];
    if (file !== index('')) parts.push(`<a href="${root}${index('')}">Ereignisse</a>`);
    else parts.push('<span aria-current="page">Ereignisse</span>');
    for (const period of new Set([key.slice(0, 4), key])) {
      if (period && file !== index(period))
        parts.push(`<a href="${root}${index(period)}">${period.length === 4 ? period : month(period)}</a>`);
    }
    const scripts = ['time', 'icons', 'event-status', 'event-pages', 'event-runtime', 'event-view'];
    const assets = [];
    if (fields.eventId) {
      assets.push(`<link rel="stylesheet" href="${root}event-share.css">`);
      scripts.push('catalog', 'places', 'sternenparks', 'calendar-export', 'de');
      if (indexable) {
        assets.push(`<script defer src="${root}vendor/astronomy.js"></script>`);
        scripts.push('laufwetter', 'ephemeris', 'ranking', 'sky-events', 'site-profile', 'observation',
          'event-weather', 'event-calendar', 'event-plan');
      }
    }
    scripts.push('event-page');
    writePage(file, template, {
      social: '', eventId: '', payload: '', share: '', dialog: '',
      scripts: [...assets, ...scripts.map((name) => `<script defer src="${root}js/${name}.js"></script>`)].join('\n'),
      ...fields,
      crumbs: parts.join(icon('next', 14)),
      calendar: icon('calendar', 18),
      robots: indexable ? robots : '<meta name="robots" content="noindex">',
    }, indexable);
  }
  for (const item of entries) {
    const { record, name, at, key, status, lead } = item;
    const heading = name + ' ' + key.slice(0, 4);
    const prefix = status.canPlan ? '' : labels[status.state] + ' · ';
    const title = prefix + record.archive.title + ' am ' + date(at);
    const description = name + ' am ' + date(at) + '. ' + lead;
    const root = rootFor(record.path);
    // Historical catalog IDs stay reserved but cannot attach links to superseded rows.
    const { windows, reviewAt, checkedAt } = item.data;
    const boundaries = [checkedAt, reviewAt, ...(windows || []).flatMap((w) => [w.startsAt, w.endsAt])];
    eventPages[record.catalogIds[0]] = {
      id: record.id, seriesId: record.seriesId, path: record.path, title, name: record.archive.title,
      key, at, kind: item.event?.kind, windows, checkedAt, reviewAt, verified: status.canPlan,
      floor: Math.max(0, ...boundaries.map(Date.parse).filter((t) => t <= now)),
    };
    render(record.path, key, {
      eventId: record.id,
      // Include only this occurrence. Keep JSON inert and safe inside a script element.
      payload: item.event ? `<script type="application/json" id="eventSource">${JSON.stringify(item.event).replaceAll('<', '\\u003c')}</script>` : '',
      state: status.state,
      heading,
      title: esc(title),
      description,
      eyebrow: `<span>${labels[status.state]}</span> ${icon('calendar', 17)} ${date(at)}`,
      lead,
      ...details(item, entries, cities, root),
      ...sharing(record, esc(title), description, root, base, output),
    }, status.canPlan, status.canPlan ? `<meta name="robots" content="unavailable_after: ${record.windows.at(-1).endsAt}">` : '');
    for (const period of monthsFor(record)) {
      include(period, item);
      include(period.slice(0, 4), item);
    }
    for (const old of record.previousPaths) {
      const [, year, month] = old.split('/');
      include(year + '/' + month);
      include(year);
    }
  }
  fs.writeFileSync(path.join(output, 'js/event-pages.js'), 'globalThis.EventPages = ' + JSON.stringify(eventPages, null, 2) + ';\n');
  const keys = [...periods.keys()].sort();
  for (const key of keys) {
    const items = [...periods.get(key)];
    const file = index(key);
    const links = !key ? keys.filter((s) => s.length === 4)
      : keys.filter((s) => s !== key && s.startsWith(key.slice(0, 4) + '/'));
    const heading = !key ? 'Himmelsereignisse' : key.length === 4 ? 'Himmelsereignisse ' + key : month(key) + ' ' + key.slice(0, 4);
    const { state, lead, active, content, aside } = overview(items, links, rootFor(file));
    render(file, key, {
      state, heading, title: (active ? '' : labels[state] + ' · ') + (key.length === 7 ? 'Himmelsereignisse im ' : '') + heading,
      description: heading + '. ' + lead, lead,
      eyebrow: icon('calendar', 17) + ' ' + (active ? (key.length === 7 ? 'Monatsübersicht' : 'Kalender') : labels[state]),
      content, aside: aside + (!key ? guideList(rootFor(file)) : ''),
    }, active);
  }
  for (const [series, guide] of Object.entries(guides)) {
    const file = 'wissen/' + series + '.html';
    render(file, '', guidePage(series, guide, entries, rootFor(file)), true);
  }
  writeNotices(published, output, base);
};
