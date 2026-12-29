// Optional static publishing step, Node 20+. No network access.
const fs = require('node:fs'),
  path = require('node:path');
const { reportIssues, escapeHTML: attribute } = require('./event-paths.cjs');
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
    filter: (file) => !file.endsWith('.html') && !['sitemap.xml', '.DS_Store'].includes(path.basename(file)),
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
  'app',
];
// The browser uses the generated catalogs. The offline render reads its inputs directly.
for (const name of modules.slice(0, -1))
  if (!['event-data', 'event-pages', 'event-runtime'].includes(name)) require('../docs/js/' + name);
const base = new URL(process.env.SITE_URL || 'https://sternenwetter.de/');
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
const sponsor =
  'Wetterdaten bereitgestellt von <a href="https://laufwetter.de/">laufwetter.de</a> · Grundlage DWD MOSMIX';
const guideURL = 'wissen/astronomische-daemmerung.html';
const parksGuideURL = 'wissen/sternenparks.html';
const parks = Sternenparks.all();
const description =
  'Wann lohnt sich der Blick nach oben? Finde Planeten, Mond und Sterne an deinem Ort und vergleiche die kommenden Nächte.';
const rootFor = (file) => '../'.repeat(file.split('/').length - 1) || './';
function writePage(file, source, fields, indexable = true) {
  const canonical = new URL(file.replace(/(^|\/)index\.html$/, '$1'), base).href;
  const values = { root: rootFor(file), canonical: attribute(canonical), ...fields };
  const tokens = new RegExp('@@(' + Object.keys(values).join('|') + ')', 'g');
  const html = source.replace(tokens, (_, key) => values[key]);
  fs.mkdirSync(path.join(output, path.dirname(file)), { recursive: true });
  fs.writeFileSync(path.join(output, file), html);
  if (indexable) pages.push(canonical);
}
function page(file, title, description, guide, place = '', body = '', town = 'Hamburg') {
  const root = rootFor(file);
  const scripts = ['vendor/astronomy', 'vendor/stars', 'vendor/satellite', ...modules.map((m) => 'js/' + m)]
    .map((m) => `<script defer src="${root}${m}.js"></script>`)
    .join('\n');
  const links = `<h3>Orte</h3>${cities.map((c) => `<a href="${root}orte/${Places.id(c)}.html">${c.title}</a>`).join(' ')}
    <h3>Sternenparks</h3>${parks.map((p) => `<a href="${root}orte/${p.id}.html">${p.title}</a>`).join(' ')}
    <h3>Himmel entdecken</h3>${bodies.map((b) => `<a href="${root}objekte/${German.slug(b)}.html">${German.name[b]}</a>`).join(' ')}
    <a href="${root}objekte/iss.html#special">ISS-Überflüge</a>
    <a href="${root}${guideURL}#guide">Astronomische Dämmerung</a>
    <a href="${root}${parksGuideURL}#guide">Was sind Sternenparks?</a>
    <a href="${root}wissen/perseiden.html">Perseiden beobachten</a>
    <a href="${root}ereignisse/index.html">Himmelsereignisse nach Monat</a>`;
  writePage(file, template, { title, description, scripts, place, body, town, sponsor, links, guide, spaceLinks });
}
page(
  'index.html',
  'Wann lohnt sich der Blick nach oben?',
  description,
  `<h2>Den Himmel lesen</h2><p>${description} Halte die Karte über den Kopf, mit Norden nach Norden. Am Rand liegt der Horizont. Eine Faust am ausgestreckten Arm entspricht ungefähr 10° Höhe.</p><a href="${guideURL}#guide">Wann ist es wirklich dunkel?</a>`,
);
function season(c) {
  const e = Ephemeris.create(c),
    z = c.timezone,
    T = NightTime;
  return [2, 5, 8, 11]
    .map((month) => {
      const start = T.noon(Date.UTC(2026, month, 21, 12), z),
        end = T.noon(start, z, 1);
      const down = e.crossings('Sun', start, end, -1, -18)[0],
        up = e.crossings('Sun', start, end, 1, -18)[0];
      const duration = down && up ? Math.round((up - down) / 60000) : 0;
      return `<tr><td>${T.fmt(start, z, { day: 'numeric', month: 'long' })}</td><td>${down ? T.clock(down, z) : '–'}</td><td>${up ? T.clock(up, z) : '–'}</td><td>${duration ? Math.floor(duration / 60) + ' h ' + (duration % 60) + ' min' : 'Keine'}</td></tr>`;
    })
    .join('');
}
for (const c of cities) {
  const title = 'Sternenhimmel über ' + c.title;
  const desc = `In ${c.title} zeigt die Karte den Himmel bei ${c.lat}° Nord, ${c.lon}° Ost und ${c.elevation} m Höhe. Wir rechnen mit einem freien Horizont und Ortszeit (${c.timezone}).`;
  page(
    'orte/' + Places.id(c) + '.html',
    title,
    desc,
    `<h2>${title}</h2><p>${desc}</p>
    <table><caption>Astronomische Dunkelheit · Vergleichsjahr 2026</caption><thead><tr><th>Abend</th><th>Beginn</th><th>Ende</th><th>Dauer</th></tr></thead><tbody>${season(c)}</tbody></table>
    <p>Die Sonne steht in diesen Zeiten mehr als 18° unter dem Horizont. Ein Strich bedeutet, dass sie diese Grenze in der Nacht nicht erreicht.</p>`,
    Places.id(c),
    '',
    c.title,
  );
}
for (const p of parks) {
  const station = Sternenparks.stationFor(p, Catalog);
  const km = Places.distance(p, station).toFixed(1).replace('.', ',');
  const title = 'Sternenhimmel · ' + p.title;
  const statusText = p.certified
    ? `${p.category} · von DarkSky International seit ${p.certified} zertifiziert`
    : `${p.category} · ohne DarkSky-International-Zertifikat`;
  const desc = `${p.title} (${p.region}): Himmelskarte und Beobachtungszeiten bei ${p.lat}° Nord, ${p.lon}° Ost und ${p.elevation} m Höhe. Wetterprognose über die nahe Station ${station.title} (${km} km).`;
  page(
    'orte/' + p.id + '.html',
    title,
    desc,
    `<h2>${p.title}</h2>
    <p class="parkTag">${icon('meteor', 18)}<span>${statusText}</span></p>
    <p>${p.note}</p>
    <p>Wir berechnen Himmelspositionen, Dämmerung und Beobachtungskarte direkt für ${p.lat}° Nord, ${p.lon}° Ost und ${p.elevation} m Höhe (${p.timezone}). Die Wetterprognose liefert die nächstgelegene Laufwetter-Station <strong>${station.title}</strong> (${km} km entfernt).</p>
    <table><caption>Astronomische Dunkelheit · Vergleichsjahr 2026</caption><thead><tr><th>Abend</th><th>Beginn</th><th>Ende</th><th>Dauer</th></tr></thead><tbody>${season(p)}</tbody></table>
    <p>Die Sonne steht in diesen Zeiten mehr als 18° unter dem Horizont. Ein Strich bedeutet, dass sie diese Grenze in der Nacht nicht erreicht. <a href="../${parksGuideURL}#guide">Was ist ein Sternenpark?</a> · <a href="${p.source}" rel="noreferrer" target="_blank">Offizielle Informationen ↗</a></p>`,
    p.id,
    '',
    p.title,
  );
}
for (const b of bodies) {
  const title = German.name[b] + ' finden';
  page(
    'objekte/' + German.slug(b) + '.html',
    title,
    German.tips[b],
    `<h2>${title}</h2><p>${German.tips[b]}</p>
    <p>Wähle oben den Beobachtungsort und eine Stunde. ${b === 'Stars' ? 'Suche den Zenit direkt über dir. Die feinen Linien verbinden helle Sterne zu bekannten Figuren.' : 'Richte dich nach der angegebenen Himmelsrichtung. Miss die Höhe vom Horizont aus mit der Faust am ausgestreckten Arm, etwa 10° pro Faust.'} Prüfe auch das Mondlicht und die Bewölkung.</p>`,
    '',
    German.slug(b),
  );
}
page(
  'objekte/iss.html',
  'ISS-Überflüge am eigenen Standort',
  'Wann ist die Internationale Raumstation zu sehen? Prüfe ihre Flugbahn, Blickrichtung und Höhe für deinen Ort.',
  `<h2>Die ISS am Himmel erkennen</h2>
  <p>Die Raumstation zieht als heller, gleichmäßig wandernder Punkt über den Himmel. Sie leuchtet im Sonnenlicht und kann mitten im Überflug im Erdschatten verschwinden.</p>
  <p>Wähle im <a href="#special">ISS-Kalender</a> deinen Ort. Die App berechnet mit JavaScript die Überflüge ab 10° Höhe bei einem Sonnenstand von höchstens −6°. Kurz vor der Beobachtung lohnt sich eine erneute Prüfung der Bahndaten und des Wetters.</p>`,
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
  <p>In der Ortssuche erkennst du alle Sternenparks am <strong>Sternschnuppen-Symbol</strong> und kannst die Liste direkt auf Sternenparks filtern. Himmelskarte, Dämmerung und Beobachtungskarte rechnen mit den exakten Koordinaten und der Höhe des jeweiligen Gebiets; die Wetterprognose kommt von der nächstgelegenen Laufwetter-Station.</p>
  <div class="parkTable"><table><thead><tr><th>Gebiet</th><th>Region</th><th>Kategorie</th><th>Höhe</th><th>Wetterstation</th></tr></thead><tbody>${parkRows}</tbody></table></div>
  <h3>Tipps für deinen Besuch bei Nacht</h3>
  <p>Plane mindestens 20 bis 30 Minuten ein, damit sich deine Augen an die Dunkelheit gewöhnen. Schalte auf dem Smartphone den <strong>Nachtmodus</strong> (Rotlicht) von Sternenwetter ein und verzichte auf helle weiße Taschenlampen. Prüfe vor der Abfahrt die <a href="../index.html#obsPanel">Beobachtungskarte</a> für lokale Horizontkanten und die Lichtkarte – und respektiere vor Ort Schutzgebiete, Wegegebote und Anwohner.</p>`,
);
require('./build-events.cjs')({ published, catalog, now, cities, rootFor, writePage, output, base });
fs.writeFileSync(
  path.join(output, 'sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    pages.map((url) => '<url><loc>' + attribute(url) + '</loc></url>').join('\n') +
    '\n</urlset>\n',
);
if (preview) console.log(output);
