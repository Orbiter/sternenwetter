const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { monthBoundary, rescheduled } = require('./fixtures/event-maintenance.json');
const { confirm } = require('../tools/event-paths.cjs');
const registry = require('../events/published.json');
const [eclipse, perseids, next, apophis] = registry.events;
const guides = require('../tools/event-guides.cjs');
const parks = require('../docs/js/sternenparks.js').all();
const permanent = 20 + parks.length + Object.keys(guides).length;
const lastEnd = () => registry.events.map(last).sort().at(-1);
const project = path.resolve(__dirname, '..');
const base = 'https://example.org/sternenwetter/';
const august = 'ereignisse/2027/08/index.html';
const january = 'ereignisse/2027/01/index.html';
const quadrantids = registry.events.find((p) => p.path === 'ereignisse/2027/01/quadrantiden.html');
const justBefore = (instant) => new Date(Date.parse(instant) - 1).toISOString();
const intro = (html) => html.match(/<div class="intro">[\s\S]*?<p>(.*?)<\/p>/)[1];
const description = (html) => html.match(/<meta name="description" content="([^"]*)"/)[1];
const last = (record) => record.windows.at(-1).endsAt;
const read = (dir, file) => fs.readFileSync(path.join(dir, file), 'utf8');

function preview(t, at, cwd = project) {
  const cmd = spawnSync(process.execPath, ['tools/build.cjs', '--at', at], {
    cwd, encoding: 'utf8', env: { ...process.env, SITE_URL: base },
  });
  assert.equal(cmd.status, 0, cmd.stderr);
  const dir = cmd.stdout.trim();
  assert.equal(path.dirname(dir), path.resolve(os.tmpdir()));
  assert.match(path.basename(dir), /^sternenwetter-[a-zA-Z0-9]+$/);
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const urls = [...read(dir, 'sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  assert.ok(urls.every((url) => url.startsWith(base)));
  assert.equal(urls.length, new Set(urls).size);
  function page(file, state) {
    const html = read(dir, file);
    const canonical = base + file.replace(/\/index\.html$/, '/');
    assert.ok(html.includes('rel="canonical" href="' + canonical + '"'), file);
    assert.ok(html.includes('<body data-state="' + state + '">'), file);
    const active = ['current', 'upcoming', 'ongoing'].includes(state);
    assert.equal(html.includes('content="noindex"'), !active, file);
    assert.equal(urls.includes(canonical), active, file);
    assert.doesNotMatch(html, /@@|undefined|NaN|Invalid Date/);
    if (!active) assert.doesNotMatch(html, /unavailable_after|class="times"|<table/);
    for (const [, href] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      if (href.startsWith('https:')) continue;
      const link = new URL(href.replaceAll('&amp;', '&'), canonical);
      assert.ok(link.href.startsWith(base), link.href);
      assert.ok(fs.statSync(path.join(dir, link.pathname.slice(new URL(base).pathname.length))).isFile(), href);
    }
    return html;
  }
  return { dir, page, urls, warnings: cmd.stderr };
}

// Only change the copies. Exercise the same entry point as an offline release.
function fixture(t, published, catalog) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'event-test-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  for (const folder of ['tools', 'docs', 'events'])
    fs.cpSync(path.join(project, folder), path.join(cwd, folder), { recursive: true });
  fs.writeFileSync(path.join(cwd, 'events/published.json'), JSON.stringify(published));
  fs.writeFileSync(path.join(cwd, 'events/catalog.json'), JSON.stringify(catalog));
  return cwd;
}

test('fixed UTC previews are byte-identical across the whole site and leave the release untouched', (t) => {
  const inputs = ['events/LINKS.md', 'events/published.json', 'docs/sitemap.xml', 'docs/robots.txt', 'docs/' + eclipse.path];
  const before = inputs.map((f) => read(project, f));
  const run = () => preview(t, '2027-01-01T00:00:00Z');
  const a = run(), b = run();
  assert.notEqual(a.dir, b.dir);
  assert.equal(read(a.dir, 'robots.txt'), 'User-agent: *\nAllow: /\n\nSitemap: ' + base + 'sitemap.xml\n');
  assert.doesNotMatch(read(a.dir, 'sitemap.xml'), /<lastmod>|<loc>[^<]*(?:index\.html|[?#])/);
  assert.deepEqual(inputs.map((f) => read(project, f)), before);
  const files = (dir) => fs.readdirSync(dir, { recursive: true }).filter((f) => fs.statSync(path.join(dir, f)).isFile()).sort();
  assert.deepEqual(files(a.dir), files(b.dir));
  for (const file of files(a.dir))
    assert.ok(fs.readFileSync(path.join(a.dir, file)).equals(fs.readFileSync(path.join(b.dir, file))), file);
  assert.equal(a.urls.length, permanent + registry.events.length + 16 + 4 + 1);
  for (const p of registry.events) {
    const html = a.page(p.path, 'upcoming');
    assert.ok(html.includes('unavailable_after: ' + last(p)));
    assert.ok(html.includes('href="../../../ereignisse.css"'));
    assert.ok(html.includes(p.archive.sources[0].name));
    assert.match(html, /Zuletzt geprüft am /);
    assert.equal((html.match(/<th scope="row">/g) || []).length, 9);
  }
  assert.match(a.page(eclipse.path, 'upcoming'), /Augen schützen/);
  assert.match(a.page(apophis.path, 'upcoming'), /23:18<\/td><td>SW/);
});

test('each month links to its own calendar selection and only its related guides', (t) => {
  const site = preview(t, '2027-01-01T00:00:00Z');
  const months = new Set(registry.events.map((record) => path.dirname(record.path)));
  for (const dir of months) {
    const [, year, month] = dir.split('/');
    const html = site.page(dir + '/index.html', 'current');
    const href = '../../../index.html?jahr=' + year + '&amp;monat=' + month + '#special';
    assert.ok(html.includes('class="calendar" href="' + href + '"'), dir);
    assert.ok(html.includes('class="action" href="' + href + '">Alle Ereignisse dieses Monats'), dir);
    const series = new Set(registry.events.filter((p) => p.path.startsWith(dir + '/') && guides[p.seriesId])
      .map((p) => p.seriesId));
    const links = [...html.matchAll(/href="\.\.\/\.\.\/\.\.\/wissen\/([^"]+)\.html"/g)].map((m) => m[1]);
    assert.deepEqual(links.sort(), [...series].sort(), dir);
  }
  for (const id of Object.keys(guides)) {
    const file = 'wissen/' + id + '.html';
    const href = read(site.dir, file).match(/data-series="[^"]+" href="\.\.\/([^"]+)"/)[1];
    assert.ok(registry.events.some((p) => p.seriesId === id && p.path === href), id);
    assert.ok(read(site.dir, href).includes('href="../../../' + file + '"'), href);
  }
});

test('calendar links and social cards reference the same dated, location-free documents', (t) => {
  const result = preview(t, '2027-01-01T00:00:00Z');
  const pages = JSON.parse(read(result.dir, 'js/event-pages.js').match(/^globalThis.EventPages = (.*);/s)[1]);
  assert.deepEqual(Object.keys(pages).sort(), registry.events.map((p) => p.catalogIds[0]).sort());
  const images = new Set();
  for (const p of registry.events) {
    const html = result.page(p.path, 'upcoming');
    const tags = Object.fromEntries([...html.matchAll(/<meta property="og:([^"]+)" content="([^"]+)">/g)]
      .map(([, key, value]) => [key, value]));
    const date = new Date(p.archive.at).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'long' });
    const title = p.archive.title + ' am ' + date;
    const entry = pages[p.catalogIds[0]];
    assert.equal(entry.id, p.id);
    assert.equal(entry.path, p.path);
    assert.equal(entry.title, title);
    assert.deepEqual(entry.windows, p.windows);
    assert.ok(entry.verified);
    const source = JSON.parse(html.match(/<script type="application\/json" id="eventSource">(.*?)<\/script>/)[1]);
    assert.equal(source.id, p.catalogIds[0]);
    assert.equal(tags.title, title);
    assert.equal(tags.url, base + p.path);
    assert.equal(tags.description, html.match(/<meta name="description" content="([^"]+)"/)[1]);
    assert.ok(tags.description.includes(date));
    assert.ok(tags['image:alt'].includes(date));
    assert.equal(tags['image:type'], 'image/jpeg');
    assert.equal(tags['image:width'], '1200');
    assert.equal(tags['image:height'], '630');
    assert.ok(tags.image.startsWith(base + path.dirname(p.path) + '/'));
    assert.ok(!/[?#]/.test(tags.image));
    const bytes = fs.readFileSync(path.join(result.dir, tags.image.slice(base.length)));
    assert.equal(bytes.readUInt16BE(0), 0xffd8);
    const frame = bytes.indexOf(Buffer.from([0xff, 0xc0]));
    assert.ok(frame > 0);
    assert.equal(bytes.readUInt16BE(frame + 5), 630);
    assert.equal(bytes.readUInt16BE(frame + 7), 1200);
    images.add(tags.image);
  }
  assert.equal(images.size, registry.events.length);
});

test('January explains the preceding evening and retires at the exact end of the Quadrantid night', (t) => {
  const end = last(quadrantids);
  const before = preview(t, justBefore(end));
  const month = before.page(january, 'current');
  before.page(quadrantids.path, 'ongoing');
  assert.match(month, /<h1>Himmelsereignisse im Januar 2027<\/h1>/);
  assert.match(intro(month), /Quadrantiden.*Abend des 3\. Januar.*Maximum.*4\. Januar.*05:00 Uhr/);
  assert.ok(description(month).includes(intro(month)));
  assert.match(month, /class="monthHint">Nacht vom 3\. auf den 4\. Januar/);
  assert.ok(read(before.dir, 'wissen/quadrantiden.html').includes('../' + quadrantids.path));
  const after = preview(t, end);
  assert.equal(after.urls.length, before.urls.length - 2);
  after.page(quadrantids.path, 'archived');
  const archive = after.page(january, 'archived');
  assert.match(archive, /<title>Archiv · Himmelsereignisse im Januar 2027 · Sternenwetter/);
  assert.doesNotMatch(archive, /monthHint/);
  assert.doesNotMatch(description(archive) + intro(archive), /Quadrantiden|Maximum|05:00/);
  assert.match(read(after.dir, 'wissen/quadrantiden.html'), /data-series="quadrantiden" href="\.\.\/ereignisse\/2028\/01\/quadrantiden.html"/);
  for (const [key, name] of [['01', 'Januar'], ['07', 'Juli']]) {
    const lunar = after.page('ereignisse/2028/' + key + '/mondfinsternis.html', 'upcoming');
    assert.ok(lunar.includes('<h1>Partielle Mondfinsternis im ' + name + ' 2028</h1>'));
  }
});

test('the last contact archives only the eclipse and keeps the month and Perseids current', (t) => {
  const end = last(eclipse);
  const before = preview(t, justBefore(end));
  assert.match(before.page(eclipse.path, 'ongoing'), /Laufend/);
  const both = before.page(august, 'current');
  assert.match(both, /<h1>Himmelsereignisse im August 2027<\/h1>/);
  assert.match(intro(both), /2\. August.*tagsüber.*Sonnenfinsternis.*Perseiden.*Nächte.*13\. August/);
  assert.ok(description(both).includes(intro(both)));
  const after = preview(t, end);
  assert.equal(after.urls.length, before.urls.length - 1);
  const html = after.page(eclipse.path, 'archived');
  assert.match(html, /Archiv/);
  assert.match(html, /property="og:title" content="Archiv · Sonnenfinsternis am 2\. August 2027"/);
  assert.match(html, /property="og:description" content="[^"]*Beobachtungszeitraum ist vorbei/);
  assert.match(html, /2\. August 2027/);
  assert.ok(html.includes('class="action" href="../../../ereignisse/2030/06/sonnenfinsternis.html"'));
  after.page(perseids.path, 'upcoming');
  const month = after.page(august, 'current');
  assert.match(month, /Beobachtungstermine[\s\S]+perseiden\.html[\s\S]+<h2>Archiv<\/h2>[\s\S]+sonnenfinsternis\.html/);
  assert.match(intro(month), /Perseiden.*13\. August.*10:00 Uhr/);
  assert.ok(description(month).includes(intro(month)));
  assert.doesNotMatch(description(month), /Sonnenfinsternis|tagsüber/);
  assert.equal(month.match(/class="monthHint"/g).length, 1);
});

test('a same-month correction keeps the link and cannot advertise a card with the old date', (t) => {
  const records = structuredClone(registry);
  const changed = records.events.find((p) => p.id === eclipse.id);
  const catalog = structuredClone(require('../events/catalog.json'));
  const event = catalog.events.find((e) => e.id === changed.catalogIds[0]);
  changed.archive.at = event.at = '2027-08-03T10:06:34Z';
  delete changed.windows;
  const result = preview(t, '2027-01-15T00:00:00Z', fixture(t, records, catalog));
  const page = result.page(eclipse.path, 'unconfirmed');
  assert.match(page, /property="og:title" content="Unbestätigt · Sonnenfinsternis am 3\. August 2027"/);
  assert.doesNotMatch(page, /property="og:image/);
  assert.ok(result.warnings.includes('Missing preview image for ' + eclipse.id));
});

test('topic previews keep the public document and omit coordinates, predictions and individual occurrences', (t) => {
  const { dir } = preview(t, '2026-12-29T10:00:00Z');
  for (const folder of ['orte', 'objekte', 'wissen']) {
    for (const file of fs.readdirSync(path.join(dir, folder)).filter((f) => f.endsWith('.html'))) {
      const html = read(dir, folder + '/' + file);
      const tags = Object.fromEntries([...html.matchAll(/<meta property="og:([^"]+)" content="([^"]+)">/g)]
        .map(([, key, value]) => [key, value]));
      assert.equal(tags.title + ' · Sternenwetter', html.match(/<title>(.*?)<\/title>/)[1]);
      assert.equal(tags.url, base + folder + '/' + file);
      assert.equal(tags.image, base + 'vorschau/' + folder + '.jpg');
      assert.ok(tags.description && tags['image:alt']);
      if (tags.title.endsWith('?')) assert.doesNotMatch(tags.description, /^[^.!?]+\?/);
      assert.equal(tags['image:width'], '1200');
      assert.equal(tags['image:height'], '630');
      assert.match(html, /name="twitter:card" content="summary_large_image"/);
      assert.doesNotMatch(Object.values(tags).join(' '), /° (Nord|Ost)|[?&](ort|lat|lon|zeit|bogen)=|\d+ %|\d{2}:\d{2} Uhr|\b20\d\d\b/);
    }
  }
});

test('evergreen guides skip unconfirmed events, then fall back to the calendar without scripts', (t) => {
  const records = structuredClone(registry);
  const first = records.events.find((e) => e.id === perseids.id);
  first.withdrawn = true;
  const cwd = fixture(t, records, require('../events/catalog.json'));
  const early = preview(t, '2027-01-03T12:00:00Z', cwd);
  const guide = 'wissen/perseiden.html';
  const page = read(early.dir, guide);
  assert.ok(page.includes('data-series="perseiden" href="../' + next.path + '"'));
  assert.ok(!page.includes(first.path));
  assert.ok(early.urls.includes(base + guide));
  assert.ok(early.page(first.path, 'unconfirmed').includes('../../../' + guide));
  const month = early.page(august, 'current');
  assert.match(intro(month), /Sonnenfinsternis/);
  assert.doesNotMatch(intro(month) + description(month), /Perseiden/);
  assert.equal(month.match(/class="monthHint"/g).length, 1);
  const done = preview(t, last(next), cwd);
  assert.ok(done.urls.includes(base + guide));
  assert.match(read(done.dir, guide), /data-series="perseiden" href="\.\.\/index.html\?kategorie=meteor#special"/);
  assert.doesNotMatch(read(done.dir, guide), /noindex|unavailable_after|202[78]/);
});

test('only remaining nights are shown and the year stays current after the August archive', (t) => {
  const gap = preview(t, perseids.windows[0].endsAt);
  const html = gap.page(perseids.path, 'upcoming');
  assert.doesNotMatch(html, /22:30–04:21|2027-08-12T/);
  assert.match(html, /22:27–04:24/);
  const oneNight = gap.page(august, 'current');
  assert.match(intro(oneNight), /Perseiden.*Nacht vom 13\. auf den 14\. August/);
  assert.doesNotMatch(oneNight, /vom 12\. auf den 13\./);
  const before = preview(t, justBefore(last(perseids)));
  const ongoing = before.page(august, 'current');
  assert.match(ongoing, /Laufend/);
  assert.equal(intro(ongoing), intro(oneNight));
  assert.ok(description(ongoing).includes(intro(ongoing)));
  const dawn = preview(t, last(perseids));
  assert.equal(dawn.urls.length, before.urls.length - 2);
  assert.ok(dawn.page(perseids.path, 'archived').includes('href="../../../' + next.path + '"'));
  const archive = dawn.page(august, 'archived');
  assert.doesNotMatch(archive, /monthHint/);
  assert.doesNotMatch(intro(archive) + description(archive), /Perseiden|Sonnenfinsternis|Maximum/);
  dawn.page('ereignisse/2027/10/index.html', 'current');
  dawn.page('ereignisse/2027/index.html', 'current');
  dawn.page('ereignisse/index.html', 'current');
  dawn.page(next.path, 'upcoming');
  const final = preview(t, lastEnd());
  assert.equal(final.urls.length, permanent);
  final.page('ereignisse/index.html', 'archived');
  assert.ok(!final.page(perseids.path, 'archived').includes(next.path));
  for (const id of Object.keys(guides)) {
    const category = id === 'sonnenfinsternis' ? 'solar' : id === 'mondfinsternis' ? 'lunar' : 'meteor';
    const html = read(final.dir, 'wissen/' + id + '.html');
    assert.ok(html.includes('data-series="' + id + '" href="../index.html?kategorie=' + category + '#special"'), id);
  }
});

test('pruned events retain their sources and an overdue successor stays out of recommendations', (t) => {
  const catalog = structuredClone(require('../events/catalog.json'));
  catalog.events = catalog.events.filter((e) => next.catalogIds.includes(e.id));
  const records = structuredClone(registry);
  const at = '2028-01-01T00:00:00Z';
  records.events.find((p) => p.id === next.id).reviewAt = at;
  const result = preview(t, at, fixture(t, records, catalog));
  assert.match(result.warnings, /review due/);
  assert.match(result.warnings, /missing/);
  assert.equal(result.urls.length, permanent);
  const html = result.page(perseids.path, 'archived');
  assert.ok(html.includes(perseids.archive.sources[0].url));
  assert.ok(html.includes('13. August 2027'));
  assert.ok(!html.includes(next.path));
  assert.match(result.page(next.path, 'unconfirmed'), /property="og:title" content="Unbestätigt · Perseiden/);
  result.page(apophis.path, 'unconfirmed');
  result.page('ereignisse/2028/08/index.html', 'unconfirmed');
  result.page('ereignisse/index.html', 'unconfirmed');
});

test('Berlin month boundaries, exclusive midnight and a corrected path produce one canonical detail each', (t) => {
  const catalog = { events: [], sources: [{ key: 'test', name: 'Test', url: 'https://example.org/', ok: true, checked: '2029-01-01T00:00:00Z' }] };
  let records = { events: [] };
  function add(id, { at, startsAt, endsAt, catalogId = id }) {
    catalog.events.push({ id: catalogId, kind: 'test', at, sources: ['test'] });
    records = confirm(records, catalog, [{ id, slug: id, title: 'Test & Nacht', catalogId, windows: [{ startsAt, endsAt }] }]);
  }
  add(monthBoundary.id, monthBoundary);
  add(rescheduled.id, rescheduled.before);
  const previous = records.events[1].path;
  catalog.events.pop();
  add(rescheduled.id, rescheduled.after);
  const [overnight, corrected] = records.events;
  add('silvester', { at: '2031-12-31T21:00:00Z', startsAt: '2031-12-31T20:00:00Z', endsAt: '2032-01-01T01:00:00Z' });
  add('midnight', { at: '2032-03-31T21:00:00Z', startsAt: '2032-03-31T20:00:00Z', endsAt: '2032-03-31T22:00:00Z' });
  const cwd = fixture(t, records, catalog);
  const result = preview(t, monthBoundary.checkAt, cwd);
  const pages = read(result.dir, 'js/event-pages.js');
  assert.ok(pages.includes(rescheduled.after.catalogId));
  assert.ok(!pages.includes(rescheduled.before.catalogId));
  assert.ok(!pages.includes(previous));
  result.page(overnight.path, 'ongoing');
  for (const key of monthBoundary.listedMonths) {
    const html = result.page('ereignisse/' + key + '/index.html', 'current');
    assert.ok(html.includes('href="../../../' + overnight.path + '"'));
    assert.match(intro(html), /Test &amp; Nacht/);
    assert.doesNotMatch(description(html), /&amp;amp;/);
  }
  const notice = result.page(previous, 'moved');
  assert.match(notice, /Test &amp; Nacht/);
  assert.equal(new URL(notice.match(/<a href="([^"]+)"/)[1], base + previous).href, base + corrected.path);
  result.page(corrected.path, 'upcoming');
  assert.equal(result.urls.filter((url) => url === base + corrected.path).length, 1);
  result.page('ereignisse/2030/12/index.html', 'archived');
  for (const key of ['2031/12', '2032/01', '2031', '2032'])
    assert.ok(result.page('ereignisse/' + key + '/index.html', 'current').includes(records.events[2].path));
  assert.ok(!fs.existsSync(path.join(result.dir, 'ereignisse/2032/04/index.html')));
  const midnight = preview(t, '2031-12-31T23:00:00Z', cwd);
  const newYear = records.events.find((p) => p.id === 'silvester');
  assert.match(midnight.page(newYear.path, 'ongoing'), /event-plan.js/);
  for (const month of ['2031/12', '2032/01'])
    assert.ok(midnight.page('ereignisse/' + month + '/index.html', 'current').includes(newYear.path));
  preview(t, last(newYear), cwd).page(newYear.path, 'archived');
});
