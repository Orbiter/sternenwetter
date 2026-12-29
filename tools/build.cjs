// Optional static publishing step, Node 20+. No network access.
const fs = require('node:fs'),
  path = require('node:path');
const { reportIssues, escapeHTML: attribute } = require('./event-paths.cjs');
const { siteRoot, publicUrl, robotsText } = require('./site-urls.cjs');
const { pageMetadata } = require('./site-metadata.cjs');
const base = siteRoot();
process.chdir(path.join(__dirname, '..'));
const args = require.main === module ? process.argv.slice(2) : [];
const preview = args.length > 0;
const now = args[0] === '--at' ? require('../docs/js/event-status.js').utc(args[1]) : Date.now();
if (preview && !((args.length === 2 && args[0] === '--at' && Number.isFinite(now)) ||
    (args.length === 1 && args[0] === '--preview')))
  throw Error('Usage: node tools/build.cjs [--preview | --at 2027-08-02T12:00:00Z]');
const output = preview ? fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'sternenwetter-')) : 'docs';
if (preview) {
  // Start with just the static assets. A preview must not inherit pages from another release.
  fs.cpSync('docs', output, {
    recursive: true,
    filter: (file) => !file.endsWith('.html') && !['sitemap.xml', 'robots.txt', '.DS_Store'].includes(path.basename(file)),
  });
}
global.Astronomy = require('../docs/vendor/astronomy.js');
const catalog = JSON.parse(fs.readFileSync('events/catalog.json', 'utf8'));
const published = JSON.parse(fs.readFileSync('events/published.json', 'utf8'));
reportIssues(published, catalog, now);
fs.writeFileSync(path.join(output, 'js/event-data.js'), 'globalThis.EventData = ' + JSON.stringify(catalog) + ';\n');
const registry = JSON.parse(fs.readFileSync('events/sources.json', 'utf8'));
const spaceSources = registry.filter((s) => s.space);
const spaceGroups = [
  ['Automatisch geladene Termine', spaceSources.filter((s) => s.feed)],
  ['Kanäle und Liveberichte', spaceSources.filter((s) => s.channel)],
  ['Startpläne und Sichtungsprognosen', spaceSources.filter((s) => !s.feed && !s.channel)],
];
const spaceLinks = spaceGroups
  .map(([heading, sources]) => {
    const links = sources.map(
      (s) =>
        `<li><a href="${attribute(s.url)}" rel="noreferrer" target="_blank" data-source="${attribute(s.id)}"${s.feed ? ' data-feed="' + attribute(s.feed) + '"' : ''}>${attribute(s.name)} ↗</a> · ${attribute(s.space)}</li>`,
    );
    return `<h4>${heading}</h4><ul>${links.join('\n')}</ul>`;
  })
  .join('\n');
const report = [
  '# Event source links',
  '',
  'Generated from [the source registry](sources.json) and [the last calendar update](catalog.json).',
  'Run `node tools/update-events.cjs` to refresh these links and the calendar. The counts are parsed source records before filtering.',
  '',
  '## Satelliten im Browser',
  '',
  ...registry.filter((s) => s.satellite).map((s) => `- [${s.name}](<${s.url}>) · ${s.satellite}`),
  '',
  '## Raumfahrt und Online-Beobachtungen',
  '',
  'Der Browser liest die markierten Live-Quellen bei Auswahl der Kategorie. Die übrigen Links dienen zur manuellen Recherche.',
  '',
  ...spaceGroups.flatMap(([heading, sources]) => [
    '### ' + heading,
    '',
    ...sources.map(
      (s) => `- [${s.name}](<${s.url}>) · ${s.space}${s.feed ? ' · [Live-Abruf](<' + s.feed + '>)' : ''}`,
    ),
    '',
  ]),
  '## Static release requests',
  '',
  '| Source | Request | Records | Checked (UTC) |',
  '| --- | --- | ---: | --- |',
  ...catalog.sources.map(
    (s) => `| [${s.name}](<${s.url}>) | ${s.key} | ${s.ok ? s.count : 'failed'} | ${s.checked} |`,
  ),
  '',
  'Sky Event Almanacs Courtesy of Fred Espenak, www.AstroPixels.com',
  '',
  "Eclipse Predictions by Fred Espenak, NASA's GSFC",
  'Additional calendar references © Dominic Ford, [In-The-Sky.org](https://in-the-sky.org/about.php#copyright).',
  'Jupiter moon events from IOTA/ES, Niko Wünsche, calculated by Service-Espace, Laboratoire Temps Espace, Observatoire de Paris.',
  '',
];
if (!preview) fs.writeFileSync('events/LINKS.md', report.join('\n'));
const modules = [
  'catalog',
  'time',
  'places',
  'laufwetter',
  'ephemeris',
  'ranking',
  'sky-chart',
  'icons',
  'de',
  'event-data',
  'event-pages',
  'event-status',
  'event-runtime',
  'event-links',
  'sky-events',
  'iss',
  'satellite-sources',
  'satellite-catalog',
  'satellite-passes',
  'satellite-panel',
  'observation-filters',
  'site-tiles',
  'site-profile',
  'observation',
  'live-events',
  'event-weather',
  'spaceflight',
  'event-calendar',
  'observation-path',
  'observation-view',
  'observation-heat',
  'cloud-comparison',
  'observation-clouds',
  'observation-basemap',
  'observation-overlay',
  'observation-map',
  'app',
];
// The browser uses the generated catalogs. The offline render reads its inputs directly.
for (const name of modules.slice(0, -1))
  if (!['event-data', 'event-pages', 'event-runtime'].includes(name)) require('../docs/js/' + name);
const template = fs.readFileSync('tools/template.html', 'utf8');
const pages = [];
const cities = [
  'hamburg',
  'berlin',
  'muenchen',
  'koeln',
  'frankfurt_am_main',
  'dresden',
  'stuttgart',
  'wien',
  'zuerich',
].map((id) => Catalog.find((p) => Places.id(p) === id));
const bodies = ['Stars', ...Ephemeris.bodies];
// The year filter stays usable while a topic page fetches the full catalog.
const eventYears = [...new Set(catalog.events.map((event) => new Date(event.at).getUTCFullYear()))]
  .map((year) => `<option value="${year}">${year}</option>`).join('');
const sponsor =
  'Wetterdaten bereitgestellt von <a href="https://laufwetter.de/">laufwetter.de</a> · Grundlage DWD MOSMIX';
const guideURL = 'wissen/astronomische-daemmerung.html';
const issFile = 'objekte/iss.html';
const description =
  'Wann lohnt sich der Blick nach oben? Finde Planeten, Mond und Sterne an deinem Ort und vergleiche die kommenden Nächte.';
const rootFor = (file) => '../'.repeat(file.split('/').length - 1) || './';
function writePage(file, source, fields, indexable = true) {
  const canonical = publicUrl(file, base);
  const values = { root: rootFor(file), canonical: attribute(canonical),
    metadata: pageMetadata(file, fields, base, output), ...fields };
  const tokens = new RegExp('@@(' + Object.keys(values).join('|') + ')', 'g');
  const html = source.replace(tokens, (_, key) => values[key]);
  fs.mkdirSync(path.join(output, path.dirname(file)), { recursive: true });
  fs.writeFileSync(path.join(output, file), html);
  if (indexable) pages.push(canonical);
}
function page(file, title, description, guide, place = '', body = '', town = 'Hamburg', entry = {}) {
  const root = rootFor(file);
  const deferred = (place || body) && file !== issFile;
  const assets = modules.filter((name) => !deferred || name !== 'event-data');
  const scripts = ['vendor/astronomy', 'vendor/stars', 'vendor/satellite', ...assets.map((m) => 'js/' + m)]
    .map((m) => `<script defer src="${root}${m}.js"></script>`)
    .join('\n');
  const links = `<h3>Orte</h3>${cities.map((c) => `<a href="${root}orte/${Places.id(c)}.html">${c.title}</a>`).join(' ')}
    <h3>Himmel entdecken</h3>${bodies.map((b) => `<a href="${root}objekte/${German.slug(b)}.html">${German.name[b]}</a>`).join(' ')}
    <a href="${root}${issFile}#special">ISS-Überflüge</a>
    <a href="${root}${guideURL}#guide">Astronomische Dämmerung</a>
    <a href="${root}wissen/perseiden.html">Perseiden beobachten</a>
    <a href="${root}ereignisse/index.html">Himmelsereignisse nach Monat</a>`;
  const calendarAttribute = file === issFile ? ' data-calendar="iss"'
    : deferred ? ` data-calendar-src="${root}js/event-data.js"` : '';
  const heroHeading = file === issFile ? '' : `<h1>${entry.heading || 'Sternenwetter'}</h1>\n`;
  const calendarIntro = file === issFile ? `<div id="issIntro">
<h1>${title}</h1>
<p>Du kannst die Internationale Raumstation als hellen, wandernden Punkt sehen, wenn sie im Sonnenlicht liegt und es bei dir dunkel genug ist.</p>
<noscript><p>Für die Überflugzeiten an deinem Ort brauchst du JavaScript.</p></noscript>
<div id="issPlan" hidden data-nosnippet>
<div class="issPlace"><i data-icon="pin"></i><span id="issPlace"></span></div>
<div id="issPosition"></div>
<div id="issFilters"></div>
<div id="issEpoch"></div>
</div>
<nav aria-label="ISS beobachten"><a id="issPassLink" href="#eventRows" hidden>Zum Überflug</a><a href="#guide">ISS erkennen</a></nav>
</div>
` : '';
  const intro = entry.intro ? entry.intro + '\n' : '';
  const fallback = intro ? '' : `<p>${description}</p>`;
  const actions = entry.actions ? '\n' + entry.actions : '';
  // Cards already show the question in the title. Keep city coordinates in the guide.
  const socialDescription = place
    ? `Wann wird es in ${town} dunkel? Vergleiche Mondlicht, Bewölkung und die Sicht auf Sterne und Planeten für deine Beobachtungsnacht.`
    : title.endsWith('?') ? description.replace(/^[^?]+\?\s+/, '') : description;
  writePage(file, template, { title: attribute(title), description: attribute(description),
    socialDescription: attribute(socialDescription),
    scripts, place, body, town, calendarAttribute, eventYears,
    heroHeading, calendarIntro, intro, fallback, actions, sponsor, links, guide, spaceLinks });
}
page(
  'index.html',
  'Wann lohnt sich der Blick nach oben?',
  description,
  `<h2>Den Himmel lesen</h2><p>${description} Halte die Karte über den Kopf, mit Norden nach Norden. Am Rand liegt der Horizont. Eine Faust am ausgestreckten Arm entspricht ungefähr 10° Höhe.</p><a href="${guideURL}#guide">Wann ist es wirklich dunkel?</a>`,
);
require('./build-observing.cjs')({ cities, bodies, guideURL, page });
page(
  issFile,
  'Wann sehe ich die ISS?',
  'Wann ist die ISS über deinem Ort zu sehen? Finde den nächsten Überflug der Internationalen Raumstation mit Ortszeit, Blickrichtung, Höhe und Wetterprognose.',
  `<h2>Die ISS am Himmel erkennen</h2>
  <p>Schau einige Minuten vor der angegebenen Zeit in die berechnete Richtung. Die ISS bewegt sich gleichmäßig über den Himmel. Sie reflektiert Sonnenlicht und kann mitten im Überflug im Erdschatten verschwinden.</p>
  <p>Wähle im <a href="#special">ISS-Kalender</a> deinen Ort. Der Browser berechnet beleuchtete Abschnitte ab 10° Höhe, wenn die Sonne mindestens 6° unter dem Horizont steht. Eine Faust am ausgestreckten Arm entspricht etwa 10°.</p>
  <p>Die Vorhersage reicht bis sieben Tage nach dem Bezugszeitpunkt der Bahndaten. Bahnänderungen können die Zeiten verschieben. Prüfe deshalb am Beobachtungstag noch einmal Flugbahn und Wetter.</p>`,
);
page(
  guideURL,
  'Astronomische Dämmerung',
  'Wie der Sonnenstand die Dunkelheit und den Blick auf die Sterne bestimmt.',
  `<h2>Astronomische Dämmerung</h2>
  <p>Wenn die Sonnenmitte am Abend 6° unter den Horizont sinkt, endet die bürgerliche Dämmerung. Bis −12° folgt die nautische Dämmerung. Die anschließende astronomische Dämmerung endet bei −18°. Am Morgen kehrt sich die Reihenfolge um.</p>
  <p>Im Norden Deutschlands sinkt die Sonne rund um die Sommersonnenwende selbst um Mitternacht oft nicht tief genug für eine astronomisch dunkle Nacht. Helle Planeten können trotzdem zu sehen sein.</p>
  <a href="https://aa.usno.navy.mil/faq/RST_defs">Definitionen des US Naval Observatory</a>`,
);
require('./build-events.cjs')({ published, catalog, now, cities, rootFor, writePage, output, base });
fs.writeFileSync(
  path.join(output, 'sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    pages.map((url) => '<url><loc>' + attribute(url) + '</loc></url>').join('\n') +
    '\n</urlset>\n',
);
fs.writeFileSync(path.join(output, 'robots.txt'), robotsText(base));
if (preview) console.log(output);
