// Compare the local evening answer with the selected sky chart, including file://.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium, firefox } = require('playwright');
require('../docs/js/catalog');

const file = 'objekte/jupiter.html';
const web = (process.argv[2] || 'http://127.0.0.1:8473/') + file;
const disk = pathToFileURL('docs/' + file).href;
const heading = 'Wo steht Jupiter heute Abend?';
const first = Date.parse('2026-12-27T15:00:00Z');
const H = 3600000;
const viewport = { width: 390, height: 844 };

async function check(browser) {
  const plain = await browser.newPage({ viewport, javaScriptEnabled: false });
  for (const url of [web, disk]) {
    await plain.goto(url);
    assert.equal(await plain.innerText('h1'), heading);
    assert.match(await plain.innerText('#nightIntro'), /Faust.*10°/);
    await plain.click('#nightLinks [href="#guide"]');
    assert.match(await plain.innerText('#guide'), /Fernglas.*10°.*6°/s);
    assert.ok(await plain.isVisible('#guide a[href*="daemmerung"]'));
  }
  await plain.context().close();

  const p = await browser.newPage({ viewport, timezoneId: 'America/New_York' });
  const errors = [];
  p.setDefaultTimeout(10000);
  p.on('pageerror', (e) => errors.push(e.message));
  let cloud = 5;
  await p.route(/^https:/, (r) => {
    const url = r.request().url();
    const station = Catalog.find((c) => url === 'https://laufwetter.de/api/' + c.url);
    if (!station || cloud == null) return r.abort();
    const timeseries = Array.from({ length: 60 }, (_, i) => ({
      time: new Date(first + i * H).toISOString(), N: cloud, RR1c: 0,
    }));
    return r.fulfill({
      json: { ...station, issueTime: new Date(first).toISOString(), timeseries },
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  });
  await require('./place-fixture.cjs')(p);
  const read = (s) => p.innerText(s);
  async function shareUrl() {
    await p.click('#share');
    const url = new URL(await p.inputValue('#url'));
    await p.click('#close');
    return url;
  }
  async function chart(expected) {
    assert.equal(await read('#answer .outlook'), expected);
    assert.ok((await p.getAttribute('#sky', 'aria-label')).startsWith(expected + ' · '));
    assert.ok(expected.endsWith((await read('#bearing')).trim()));
    assert.ok((await read('#clock')).endsWith(expected.split(' · ')[0]));
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  async function choose(town) {
    await p.click('#location');
    await p.fill('#town', town);
    await p.click('#results [data-place]');
    await p.waitForSelector('#status:has-text("Live-Abruf")');
    assert.ok((await read('#date')).startsWith(town + ' · '));
  }
  await p.clock.setFixedTime(new Date(first + H / 4));
  await p.goto(web + '?ort=hamburg');
  await p.waitForSelector('#status:has-text("Live-Abruf")');
  assert.equal(await read('h1'), heading);
  assert.match(await read('#answer'), /Günstig.*5 %.*Beste Zeit der Nacht.*28\.12\. 03:30 Uhr/s);
  assert.ok(await p.evaluate(() => document.getElementById('nightLinks').getBoundingClientRect().bottom <
    document.getElementById('mobileNav').getBoundingClientRect().top));
  await chart('23:30 Uhr · Osten · 25° Höhe');
  await choose('Berlin');
  await chart('23:30 Uhr · Osten · 28° Höhe');
  await p.click('#nightLinks [href="#map"]');
  assert.equal(new URL(p.url()).hash, '#map');
  await chart('23:30 Uhr · Osten · 28° Höhe');
  await p.click('#map [data-step="-1"]');
  await chart('22:30 Uhr · Osten · 19° Höhe');
  await p.click('#answer button[data-time]');
  await chart('03:30 Uhr · Süden · 51° Höhe');
  assert.match(await read('#date'), /28\. Dezember/);

  // An explicit hour on the second night must survive a new forecast and a station change.
  const shared = '?ort=hamburg&ziel=jupiter&zeit=' + (first + 32 * H);
  await p.goto(web + shared);
  await p.waitForSelector('#status:has-text("Live-Abruf")');
  await chart('00:30 Uhr · Südost · 34° Höhe');
  await choose('Berlin');
  assert.equal(await read('#clock'), '29.12. 00:30 Uhr');
  const pinned = await read('#answer .outlook');
  await chart(pinned);
  const link = await shareUrl();
  assert.equal(link.origin + link.pathname, web);
  assert.equal(link.searchParams.get('lat'), '52.52');
  assert.equal(link.searchParams.get('lon'), '13.41');
  assert.equal(link.hash, '#Berlin');
  assert.equal(link.searchParams.get('ziel'), 'jupiter');
  assert.equal(link.searchParams.get('zeit'), String(first + 32 * H));
  assert.ok(await p.evaluate(() => ['answer', 'status', 'weatherOverview', 'obsCloudCompare', 'eventRows']
    .every((id) => document.getElementById(id).closest('[data-nosnippet]')) &&
    !document.querySelector('#guide').closest('[data-nosnippet]') &&
    !document.querySelector('#nightIntro').closest('[data-nosnippet]')));
  for (const target of ['Mars', 'Saturn']) {
    await p.click('#targets [data-body="' + target + '"]');
    assert.equal(await read('h1'), target + ' finden');
    assert.ok((await read('#answer .outlook')).includes(target));
    assert.doesNotMatch(await p.title(), /Jupiter/);
    assert.ok(await p.isHidden('#guide'));
    assert.ok(await p.isHidden('#nightLinks'));
    const changed = await shareUrl();
    assert.equal(changed.pathname, new URL('../index.html', web).pathname);
    assert.equal(changed.searchParams.get('ziel'), target.toLowerCase());
  }
  await p.click('#targets [data-body=Jupiter]');
  assert.equal(await read('h1'), heading);
  assert.ok(await p.isVisible('#guide'));
  await chart(pinned);

  cloud = 100;
  await p.evaluate(() => localStorage.clear());
  await p.goto(web + '?ort=berlin');
  await p.waitForSelector('#answer:has-text("Zu viele Wolken")');
  assert.doesNotMatch(await read('#answer'), /Günstig|Beste Zeit/);
  assert.equal(await p.locator('#answer button[data-time]').count(), 0);
  cloud = null;
  await p.goto(disk + shared);
  await p.waitForSelector('#status:has-text("veraltet"), #status:has-text("nicht verfügbar")');
  assert.match(await read('#answer'), /Nur astronomisch/);
  await chart('00:30 Uhr · Südost · 34° Höhe');
  await p.clock.setFixedTime(new Date('2026-06-21T10:00:00Z'));
  await p.setViewportSize({ width: 320, height: 800 });
  await p.goto(disk + '?ort=berlin');
  await chart('22:30 Uhr · Nordwest · 5° Höhe');
  assert.match(await read('#answer'), /bei Dunkelheit unter 10°/);
  await p.click('#map [data-step="1"]');
  assert.match(await read('#answer'), /unter dem Horizont/);
  assert.match(await read('#bearing'), /Unter dem Horizont/);
  await p.clock.setFixedTime(new Date('2026-09-10T10:00:00Z'));
  await p.goto(disk + '?ort=hamburg');
  await chart('05:30 Uhr · Osten · 16° Höhe');
  assert.match(await read('#date'), /11\. September/);
  assert.match(await read('#answer'), /Am Abend noch zu tief/);
  await p.goto(disk + '?ort=berlin&ziel=mars');
  assert.equal(await read('h1'), 'Mars finden');
  assert.ok(await p.isHidden('#nightIntro'));

  await p.clock.setFixedTime(new Date(first + H / 4));
  for (const source of [web, disk]) {
    await p.goto(source + '?ort=berlin');
    assert.equal(await p.getAttribute('#jupiterMoons', 'href'), '../index.html?kategorie=mutual&ort=berlin#special');
    await p.click('#jupiterMoons');
    await p.waitForSelector('#eventRows[aria-busy=false] article');
    assert.equal(await p.inputValue('#category'), 'mutual');
    assert.match(await read('#eventTitle'), /Jupitermonde/);
    assert.equal(await read('#eventTown'), 'Berlin');
    const titles = await p.locator('#eventRows article h3').allInnerTexts();
    assert.ok(titles.length > 1 && titles.every((s) => s.startsWith('Jupitermonde')));
  }
  await p.goto(disk);
  await p.click('#location');
  await p.click('#townPanel details summary');
  await p.fill('#lat', '52.50123');
  await p.fill('#lon', '13.42123');
  await p.click('#coordinates button');
  const local = await shareUrl();
  assert.equal(local.origin + local.pathname, await p.getAttribute('meta[property="og:url"]', 'content'));
  assert.doesNotMatch(local.href + await p.innerHTML('head'), /52\.50123|13\.42123|file:\/\//);
  assert.equal(await p.getAttribute('#jupiterMoons', 'href'), '../index.html?kategorie=mutual#special');
  await p.click('#jupiterMoons');
  await p.waitForSelector('#eventRows[aria-busy=false] article');
  assert.equal(await p.inputValue('#category'), 'mutual');
  assert.equal(await read('#eventTown'), 'Eigener Standort');
  assert.equal(p.url(), disk);

  // Existing shared oppositions must still open the calendar result on the planet page.
  const event = require('../events/catalog.json').events.find(
    (e) => e.kind === 'opposition' && e.target === 'Jupiter',
  );
  const at = Date.parse(event.at);
  await p.clock.setFixedTime(new Date(at - 36 * H));
  const params = new URLSearchParams({ typ: event.kind, eintrag: event.id, zeit: at,
    kategorie: 'mutual', jahr: '2028', monat: '01' });
  await p.goto(disk + '?' + params + '#eventResults');
  await p.waitForSelector('#eventRows[aria-busy=false] article');
  assert.equal(await p.locator('#eventRows article').count(), 1);
  assert.equal(await p.inputValue('#eventYear'), '');
  assert.equal(await p.inputValue('#eventMonth'), '');
  assert.equal(await p.inputValue('#category'), 'pair,opposition,elongation,brilliance');
  assert.match(await read('#eventRows h3'), /Jupiter/);
  assert.equal(await p.getAttribute('#nightLinks [href="#map"]', 'data-time'), String(Math.floor(at / H) * H));
  assert.deepEqual(errors, []);
}

(async () => {
  const browser = process.env.BROWSER === 'firefox'
    ? await firefox.launch({ executablePath: process.env.FIREFOX_PATH })
    : await chromium.launch({ channel: 'chrome' });
  try {
    await check(browser);
    console.log('Jupiter passed in', browser.browserType().name(), 'on web and disk');
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
