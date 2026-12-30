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
  'sternenparks',
  'place-search',
  'calendar-export',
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
  'astro-catalog',
  'astro-planner',
  'astro-export',
  'astro-panel',
  'app',
];
// The browser uses the generated catalogs. The offline render reads its inputs directly.
for (const name of modules.slice(0, -1))
  if (!['event-data', 'event-pages', 'event-runtime'].includes(name)) require('../docs/js/' + name);
const template = fs.readFileSync('tools/template.html', 'utf8');
const pages = [];
const cities = PlaceSearch.guides();
const bodies = ['Stars', ...Ephemeris.bodies];
// The year filter stays usable while a topic page fetches the full catalog.
const eventYears = [...new Set(catalog.events.map((event) => new Date(event.at).getUTCFullYear()))]
  .map((year) => `<option value="${year}">${year}</option>`).join('');
const sponsor =
  'Wetterdaten bereitgestellt von <a href="https://laufwetter.de/">laufwetter.de</a> · Grundlage DWD MOSMIX';
const guideURL = 'wissen/astronomische-daemmerung.html';
const issFile = 'objekte/iss.html';
const parksGuideURL = 'wissen/sternenparks.html';
const parks = Sternenparks.all();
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
  let links = `<h3>Orte</h3>${cities.map((c) => `<a href="${root}orte/${Places.id(c)}.html">${c.title}</a>`).join(' ')}
    <h3>Sternenparks</h3>${parks.map((p) => `<a href="${root}orte/${p.id}.html">${p.title}</a>`).join(' ')}
    <h3>Himmel entdecken</h3>${bodies.map((b) => `<a href="${root}objekte/${German.slug(b)}.html">${German.name[b]}</a>`).join(' ')}
    <a href="${root}${issFile}#special">ISS-Überflüge</a>
    <a href="${root}${guideURL}#guide">Astronomische Dämmerung</a>
    <a href="${root}${parksGuideURL}#guide">Was sind Sternenparks?</a>
    <a href="${root}wissen/perseiden.html">Perseiden beobachten</a>
    <a href="${root}ereignisse/index.html">Himmelsereignisse nach Monat</a>`;
  if (file === 'index.html') links += '\n    <p><a href="./impressum.html">Impressum</a></p>';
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
<nav aria-label="ISS beobachten"><a id="issPassLink" href="#eventRows" hidden>Zum Überflug</a><button type="button" class="link" data-body="ISS" data-anchor="nights">Nachtübersicht</button><a href="#guide">ISS erkennen</a></nav>
</div>
` : '';
  const intro = entry.intro ? entry.intro + '\n' : '';
  const fallback = intro ? '' : `<p>${description}</p>`;
  const actions = entry.actions ? '\n' + entry.actions : '';
  // Cards already show the question in the title. Keep city coordinates in the guide.
  const socialDescription = place && !Sternenparks.byId(place)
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
require('./build-observing.cjs')({ cities, parks, bodies, guideURL, parksGuideURL, page });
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
const fuldaStation = Catalog.find((c) => Places.id(c) === 'fulda');
const fuldaBadge = Sternenparks.stationBadges.fulda;
const parkRows = [
  ...parks.map((p) => {
    const station = Sternenparks.stationFor(p, Catalog);
    const km = Places.distance(p, station).toFixed(1).replace('.', ',');
    const status = p.certified
      ? `Zertifiziert ${p.certified}`
      : p.shortCategory === 'Sternenguckerturm'
        ? 'Lokale Initiative'
        : 'Noch ohne Zertifikat';
    return `<tr><td><a href="../orte/${p.id}.html">${p.title}</a></td><td>${p.region}</td><td>${p.shortCategory}<br><small>${status}</small></td><td>${p.elevation} m</td><td>${station.title} (${km} km)</td></tr>`;
  }),
  ...(fuldaStation && fuldaBadge
    ? [
        `<tr><td><a href="../index.html?ort=fulda">${fuldaBadge.title}</a></td><td>${fuldaBadge.region}</td><td>${fuldaBadge.shortCategory}<br><small>Zertifiziert ${fuldaBadge.certified}</small></td><td>${fuldaStation.elevation} m</td><td>Fulda (vor Ort)</td></tr>`,
      ]
    : []),
].join('');
page(
  parksGuideURL,
  'Sternenparks in Deutschland',
  'Was sind Sternenparks, wie schützen sie den Nachthimmel und welche Sternenparks gibt es in Deutschland?',
  `<h2>Was ist ein Sternenpark?</h2>
  <p>Ein <strong>Sternenpark</strong> ist ein Gebiet, in dem die natürliche Nacht gezielt vor künstlicher Aufhellung – der sogenannten <strong>Lichtverschmutzung</strong> – geschützt wird. Anders als in Städten, wo Straßenlampen, Werbetafeln und beleuchtete Fassaden den Himmel aufhellen, bleiben in einem Sternenpark Tausende Sterne, die Milchstraße und selbst lichtschwache Nebel mit bloßem Auge sichtbar.</p>
  <p>Die offizielle Auszeichnung als <em>International Dark Sky Place</em> vergibt <a href="https://darksky.org/what-we-do/international-dark-sky-places/" rel="noreferrer" target="_blank">DarkSky International ↗</a> nach strengen Kriterien: Neben nachweislich dunklen Messwerten am Nachthimmel müssen Gemeinden, Nationalparks oder Inseln ihre Außenbeleuchtung dauerhaft umrüsten und Besucher über den Schutz der Nacht informieren.</p>
  <h3>Warum ist natürliche Dunkelheit wichtig?</h3>
  <p>Nicht nur für Sternenfreunde zählt ein dunkler Himmel. Rund die Hälfte aller Insekten und viele Zugvögel, Fledermäuse und Amphibien sind nachtaktiv und werden von künstlichem Licht irritiert. Weniger Streulicht spart zudem Strom und hilft dem menschlichen Tag-Nacht-Rhythmus.</p>
  <h3>Sternenreservat, Sternenpark, Sterneninsel – was ist der Unterschied?</h3>
  <ul>
    <li><strong>Sternenreservat (Dark Sky Reserve):</strong> Großflächige Region mit einer besonders dunklen Kernzone und einer umliegenden Pufferzone, in der mehrere Gemeinden gemeinsam Licht vermeiden (z. B. Westhavelland und Rhön).</li>
    <li><strong>Sternenpark (Dark Sky Park):</strong> Geschütztes Naturgebiet wie ein National- oder Naturpark mit herausragendem Sternenhimmel und öffentlichen Angeboten (z. B. Nationalpark Eifel, Winklmoos-Alm, Bayerischer Wald, Nossentiner/Schwinzer Heide und Kyritz-Ruppiner Heide).</li>
    <li><strong>Sterneninsel, Sternendorf &amp; Sternenstadt (Dark Sky Community):</strong> Bewohnte Gemeinden oder Inseln mit verbindlichen Lichtsatzungen für voll abgeschirmte, warmweiße Beleuchtung (z. B. Pellworm, Spiekeroog, Eiweiler und Fulda).</li>
    <li><strong>Regionale &amp; lokale Initiativen:</strong> Regionen wie die Schwäbische Alb sowie lokale Beobachtungsplätze wie der Bismarckturm (Jutta-Turm) bei Grimma fördern den bewussten Blick in den Nachthimmel und erste Schritte zum Lichtschutz, sind aber noch nicht von DarkSky International zertifiziert.</li>
  </ul>
  <h3>Woran erkennt man sternenfreundliche Beleuchtung?</h3>
  <p>Gute Außenlampen strahlen ihr Licht ausschließlich gezielt nach unten auf den Weg – niemals nach oben in den Himmel. Sie verwenden warmweißes oder bernsteinfarbenes Licht (möglichst unter 2.700 Kelvin) und werden über Bewegungsmelder oder Zeitschaltuhren nur dann eingeschaltet, wenn sie wirklich gebraucht werden.</p>
  <h3>Sternenparks in Deutschland direkt in Sternenwetter öffnen</h3>
  <p>In der Ortssuche erkennst du alle Sternenparks am <strong>Sternschnuppen-Symbol</strong> und kannst die Liste direkt auf Sternenparks filtern. Himmelskarte, Dämmerung und Beobachtungskarte rechnen mit den exakten Koordinaten und der Höhe des jeweiligen Gebiets. Die Wetterprognose nutzt bis zu drei nahe MOSMIX-Punkte. Die Tabelle nennt für jeden Park die nächste regionale Ersatzstation.</p>
  <div class="parkTable"><table><thead><tr><th>Gebiet</th><th>Region</th><th>Kategorie</th><th>Höhe</th><th>Ersatzstation</th></tr></thead><tbody>${parkRows}</tbody></table></div>
  <h3>Tipps für deinen Besuch bei Nacht</h3>
  <p>Plane mindestens 20 bis 30 Minuten ein, damit sich deine Augen an die Dunkelheit gewöhnen. Schalte auf dem Smartphone den <strong>Nachtmodus</strong> (Rotlicht) von Sternenwetter ein und verzichte auf helle weiße Taschenlampen. Prüfe vor der Abfahrt die <a href="../index.html#obsPanel">Beobachtungskarte</a> für lokale Horizontkanten und die Lichtkarte – und respektiere vor Ort Schutzgebiete, Wegegebote und Anwohner.</p>`,
);
writePage('impressum.html', fs.readFileSync('tools/impressum.html', 'utf8'), {}, false);
require('./build-events.cjs')({ published, catalog, now, cities, rootFor, writePage, output, base });
fs.writeFileSync(
  path.join(output, 'sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    pages.map((url) => '<url><loc>' + attribute(url) + '</loc></url>').join('\n') +
    '\n</urlset>\n',
);
fs.writeFileSync(path.join(output, 'robots.txt'), robotsText(base));
if (preview) console.log(output);
