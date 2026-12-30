const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const base = process.argv[2] || 'http://127.0.0.1:8473/';
require('../docs/js/catalog');
const first = Date.parse('2026-12-27T15:00:00Z'),
  H = 3600000;
const timeseries = Array.from({ length: 240 }, (_, i) => ({
  time: new Date(first + i * H).toISOString(),
  N: i % 24 < 5 ? 90 : i % 24 < 9 ? 50 : 5,
  RR1c: i % 24 < 2 ? 0.5 : 0,
  TTT: 277,
  FF: 2,
}));
const index = Catalog.map(({ title, lat, lon, url }) => ({ title, lat, lon, url }));
const fileBase = pathToFileURL(path.resolve('docs') + path.sep).href;
const berlin = 'orte/berlin.html';

async function berlinWithoutScripts(browser) {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  try {
    for (const root of [fileBase, base]) {
      await page.goto(root + berlin);
      assert.equal(await page.innerText('h1'), 'Sternenhimmel über Berlin');
      assert.match(await page.innerText('#nightIntro'), /Sterne/);
      await page.click('#nightLinks a[href="#guide"]');
      assert.match(await page.innerText('#guide'), /Sommersonnenwende.*Helle Planeten.*Lichtschwache Sterne/s);
      assert.match(await page.innerText('#guide caption'), /Vergleichsjahr 2026/);
      await page.click('#guide a[href*="daemmerung"]');
      assert.equal(page.url(), root + 'wissen/astronomische-daemmerung.html#guide');
      await page.goto(root + berlin);
      await page.click('#nightIntro a');
      assert.equal(page.url(), root + 'wissen/astronomische-daemmerung.html#guide');
      await page.goto(root + berlin);
      await page.click('#nightLinks a[href="../ereignisse/index.html"]');
      assert.equal(page.url(), root + 'ereignisse/index.html');
    }
  } finally {
    await page.context().close();
  }
}

// Keep sharing tests local, including when a fresh context opens an absolute production URL.
function copyOnly() {
  Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true, value: { writeText: async (url) => { window.copied = url; } },
  });
}
async function openSharedEvent(browser, site, url) {
  const recipient = await browser.newPage({ viewport: { width: 320, height: 760 } });
  const errors = [];
  recipient.on('pageerror', (err) => errors.push(err));
  await recipient.route('**/*', (route) => {
    const request = route.request().url();
    if (!request.startsWith(site)) return route.abort();
    const file = request.slice(site.length).split('?')[0];
    return route.fulfill({ path: path.resolve('docs', file) });
  });
  try {
    await recipient.addInitScript(copyOnly);
    await recipient.goto(url);
    assert.equal(await recipient.innerText('h1'), 'Perseiden 2028');
    assert.equal(await recipient.getAttribute('meta[property="og:url"]', 'content'), url);
    assert.equal(await recipient.locator('.sharedStation').count(), 0);
    await recipient.click('[data-share-event=place]');
    assert.ok(await recipient.isDisabled('#copy'));
    await recipient.selectOption('#shareStation', 'berlin');
    await recipient.click('#copy');
    const located = await recipient.evaluate(() => window.copied);
    assert.equal(located, url + '?ort=berlin');
    assert.ok(await recipient.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await recipient.goto(located + '&lat=10.1234&ziel=mond&zeit=123#private');
    assert.equal(await recipient.innerText('.sharedStation th'), 'Berlin');
    assert.match(await recipient.getAttribute('.calendar', 'href'), /\?ort=berlin#special$/);
    await recipient.click('[data-share-event=plain]');
    await recipient.click('#copy');
    assert.equal(await recipient.evaluate(() => window.copied), url);
    await recipient.keyboard.press('Escape');
    await recipient.evaluate(() => {
      Object.defineProperty(navigator, 'share', {
        configurable: true, value: async (payload) => { window.shared = payload; },
      });
    });
    await recipient.click('[data-share-event=plain]');
    const title = await recipient.getAttribute('meta[property="og:title"]', 'content');
    assert.deepEqual(await recipient.evaluate(() => window.shared), { title, url });
    await recipient.click('[data-share-event=place]');
    assert.equal(await recipient.inputValue('#shareStation'), 'berlin');
    await recipient.click('#nativeShare');
    assert.deepEqual(await recipient.evaluate(() => window.shared), { title, url: located });
    await recipient.evaluate(() => {
      Object.defineProperty(navigator, 'share', {
        configurable: true, value: async () => { throw new DOMException('Cancel', 'AbortError'); },
      });
    });
    await recipient.click('[data-share-event=plain]');
    assert.equal(await recipient.locator('dialog[open]').count(), 0);
    await recipient.evaluate(() => {
      Object.defineProperty(navigator, 'share', { value: async () => { throw Error('Unavailable'); } });
      Object.defineProperty(navigator, 'clipboard', { value: undefined });
    });
    await recipient.click('[data-share-event=plain]');
    await recipient.click('#copy');
    assert.match(await recipient.innerText('#copy'), /markiert/);
    assert.ok(await recipient.locator('#url').evaluate((el) => el.selectionEnd - el.selectionStart === el.value.length));
    await recipient.goto(url + '?ort=10.1234%2C12.4321');
    await recipient.click('[data-share-event=place]');
    assert.equal(await recipient.inputValue('#shareStation'), '');
    assert.ok(await recipient.isDisabled('#copy'));
    assert.deepEqual(errors, []);
  } finally {
    await recipient.context().close();
  }
}
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    await berlinWithoutScripts(browser);
    const page = await browser.newPage({
      timezoneId: 'America/New_York',
      viewport: { width: 1366, height: 1100 },
    });
    const errors = [],
      requests = [];
    const snapshots = process.env.SNAPSHOT_DIR;
    const snapshot = async (file) => {
      if (snapshots) await page.screenshot({ path: path.join(snapshots, file + '.png') });
    };
    let mode = 'fresh';
    page.on('pageerror', (e) => {
      errors.push(e);
      console.error(e);
    });
    page.on('request', (req) => requests.push(req.url()));
    await page.clock.setFixedTime(new Date(first + H / 4));
    await page.route('https://www.datastro.eu/**', (route) => route.abort());
    await require('./place-fixture.cjs')(page);
    await page.route('https://laufwetter.de/api/**', async (route) => {
      const file = decodeURIComponent(route.request().url().split('/').pop());
      const place = Catalog.find((c) => c.url === file);
      if (mode === 'offline') return route.abort();
      if (mode === 'corrupt') return route.fulfill({ body: '{', contentType: 'application/json' });
      if (file === 'Berlin.json') await new Promise((r) => setTimeout(r, 450));
      const issueTime = new Date(mode === 'stale' ? first - 14 * H : first).toISOString();
      await route.fulfill({
        json: place ? { ...place, issueTime, timeseries } : index,
        headers: { 'Access-Control-Allow-Origin': '*' },
      });
    });
    const click = (s) => page.locator(s).first().click({ timeout: 4000 });
    const read = (s) => page.locator(s).first().innerText({ timeout: 4000 });
    const wait = async (s) => page.locator(s).first().waitFor({ timeout: 4000 });
    const calendarReady = () =>
      page.waitForSelector('#eventRows[aria-busy="false"]', { state: 'attached', timeout: 12000 });
    const choose = async (title) => {
      await click('#location');
      await page.fill('#town', title);
      await click('#results [data-place]');
    };
    await page.goto(base);
    await wait('#status:has-text("Ausgabe")');
    assert.match(await read('#answer'), /Günstig/);
    assert.equal(await read('h1'), 'Sternenwetter');
    await click('#how');
    assert.match(await read('#help'), /jede kommende volle Stunde/);
    assert.match(await read('#help'), /85 % Wolken/);
    await click('#how');
    assert.ok(await page.isHidden('#help'));
    assert.equal(await page.locator('#strip .active').count(), 1);
    assert.equal(await page.locator('button.day').count(), 7);
    assert.equal(await page.locator('#weatherLegend .weatherIcon').count(), 5);
    assert.equal(
      await page.locator('#strip .cell .weatherIcon').count(),
      await page.locator('#strip .cell').count(),
    );
    assert.equal((await page.locator('.cell').first().textContent()).trim(), '');
    assert.match(await page.locator('.cell').first().getAttribute('aria-label'), /Bedeckt 90 %.*0,5 mm/);
    assert.ok((await page.locator('.cell .weatherIcon.overcast .precip').count()) > 0);
    for (const kind of ['clear', 'partial', 'cloudy', 'overcast'])
      assert.ok((await page.locator('#strip .weatherIcon.' + kind).count()) > 0);
    const old = await read('#clock');
    const before = requests.length;
    await click('.row.active .cell:nth-child(6)');
    assert.notEqual(await read('#clock'), old);
    assert.match(await read('#selected'), /Bewölkt · 70 %/);
    const selected = await read('#clock');
    await page.keyboard.press('ArrowRight');
    assert.notEqual(await read('#clock'), selected);
    assert.equal(requests.length, before);
    await click('#later');
    assert.ok((await page.locator('button.day').count()) > 0);
    await click('#earlier');
    await snapshot('fresh');
    await click('#calendar');
    const googleHref = await page.getAttribute('#googleCalendar', 'href');
    assert.match(googleHref, /^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE/);
    assert.match(googleHref, /dates=\d{8}T\d{6}Z%2F\d{8}T\d{6}Z/);
    const download = page.waitForEvent('download');
    await click('#downloadIcs');
    assert.equal((await download).suggestedFilename(), 'sternenwetter.ics');
    const ics = require('node:fs').readFileSync(await (await download).path(), 'utf8');
    assert.ok(ics.includes('PRODID:-//Sternenwetter//DE'));
    assert.match(ics, /DTSTART:\d{8}T\d{6}Z/);
    await click('#tableButton');
    await click('#modal tr:nth-child(5) button');
    await click('[data-body="Moon"]');
    await click('#share');
    const share = await page.inputValue('#url');
    assert.match(share, /ziel=mond/);
    await click('#close');
    await choose('Berlin');
    await choose('München');
    await page.waitForTimeout(600);
    assert.equal(await page.inputValue('#town'), 'München');
    assert.ok(!(await read('#status')).includes('BERLIN'));
    await page.reload();
    assert.equal(await page.inputValue('#town'), 'München');
    await page.goto(share);
    assert.equal(await page.inputValue('#town'), 'Hamburg');
    assert.equal(await read('#targets [aria-pressed=true]'), 'Mond');
    await click('#location');
    await page.fill('#town', 'Berlin');
    await click('[data-fav="geo-52.52,13.41"]');
    await click('#closeLocation');
    await click('#location');
    assert.equal(await read('#results [data-place] b'), 'Berlin');
    await click('#closeLocation');
    mode = 'offline';
    await page.reload();
    await wait('#status:has-text("Gespeicherte Prognose")');
    await page.clock.setFixedTime(new Date(first + 13 * H));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    assert.match(await read('#status'), /veraltet/);
    assert.doesNotMatch(await read('#cards'), /Günstig/);
    await page.clock.setFixedTime(new Date(first + H / 4));
    await page.setViewportSize({ width: 390, height: 844 });
    const current = await read('#clock');
    await page.focus('#slider');
    await page.keyboard.press('ArrowLeft');
    assert.notEqual(await read('#clock'), current);
    assert.equal(await page.locator('#strip .cell:not([aria-label])').count(), 0);
    await click('#night');
    await click('#expand');
    await page.waitForTimeout(300);
    await snapshot('red');
    await click('#expand');
    await click('#night');
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= 390));
    assert.equal(await page.getAttribute('.source a', 'href'), 'https://laufwetter.de/');
    await click('#location');
    await click('#geo');
    await wait('#error:has-text("Standort")');
    await click('#townPanel details summary');
    await page.fill('#lat', '10.1234');
    await page.fill('#lon', '12.4321');
    await click('#coordinates button');
    await wait('#status:has-text("zu weit")');
    await click('#share');
    assert.ok(!(await page.inputValue('#url')).includes('10.1234'));
    await click('#close');
    await calendarReady();
    await click('[data-pick="Apophis"]');
    await click('#eventRows [data-share-event=place]');
    const stationUrl = new URL(await page.inputValue('#url'));
    assert.deepEqual([...stationUrl.searchParams.keys()], ['ort']);
    assert.ok(Catalog.some((p) => p.url.slice(0, -5).toLowerCase() === stationUrl.searchParams.get('ort')));
    assert.doesNotMatch(stationUrl.href, /10\.1234|12\.4321/);
    await click('#close');
    // A stored city and the device's timezone must not override Berlin.
    mode = 'fresh';
    await page.goto(base + berlin);
    await wait('#status:has-text("Live-Abruf")');
    assert.equal(await read('h1'), 'Sternenhimmel über Berlin');
    assert.equal(await page.inputValue('#town'), 'Berlin');
    assert.equal(await page.getAttribute('#targets [aria-pressed=true]', 'data-body'), 'Stars');
    assert.match(await read('#date'), /Heute Nacht.*27\.12\..*28\.12\..*Ortszeit/);
    assert.equal(await read('#answer em'), '18:05–06:09 Uhr');
    assert.match(await read('#answer'), /01:30 Uhr.*Mond 79 % beleuchtet.*Bewölkung 5 %.*Ausgabe 27\.12\. 16:00 Uhr/s);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      document.getElementById('nightLinks').getBoundingClientRect().bottom < document.getElementById('mobileNav').getBoundingClientRect().top));
    await snapshot('berlin');
    await click('#map [data-step="-1"]');
    assert.match(await read('#answer'), /00:30 Uhr.*Bewölkung 27,5 %/s);
    await click('#strip .row:nth-of-type(3) button.day');
    assert.match(await read('#date'), /28\.12\..*29\.12\./);
    const times = await page.locator('#events > table tbody tr:nth-child(4) td').allTextContents();
    assert.equal(await read('#answer em'), times.slice(1).join('–') + ' Uhr');
    mode = 'offline';
    await page.clock.setFixedTime(new Date(first + 13 * H));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await wait('#answer:has-text("Wetterdaten veraltet")');
    assert.match(await read('#answer'), /Bewölkung unbekannt/);
    assert.equal(await read('#answer em'), times.slice(1).join('–') + ' Uhr');
    await page.clock.setFixedTime(new Date('2026-06-21T10:00:00Z'));
    await page.goto(base + berlin);
    await wait('#answer:has-text("Wetterdaten nicht verfügbar")');
    assert.match(await read('#answer'), /Keine astronomische Dunkelheit/);
    await page.clock.setFixedTime(new Date(first + H / 4));
    const sharedHour = '?ziel=mond&zeit=' + (first + 9 * H);
    for (const root of [base, fileBase]) {
      await page.goto(root + berlin + sharedHour + '&ort=hamburg#nights');
      await page.waitForURL(root + 'orte/hamburg.html' + sharedHour + '#nights');
      assert.match(await page.title(), /über Hamburg/);
      assert.equal(await page.inputValue('#town'), 'Hamburg');
      assert.equal(await read('#targets [aria-pressed=true]'), 'Mond');
      assert.match(await read('#clock'), /28\.12\. 01:30 Uhr/);
      await choose('Berlin');
      assert.equal(page.url(), root + berlin + sharedHour + '&lat=52.52&lon=13.41&name=Berlin#nights');
      assert.equal(await read('h1'), 'Sternenhimmel über Berlin');
      await choose('Potsdam');
      assert.equal(page.url(), root + 'index.html' + sharedHour + '&lat=52.4&lon=13.07&name=Potsdam#nights');
      assert.equal(await read('h1'), 'Sternenwetter');
      assert.equal(await read('#targets [aria-pressed=true]'), 'Mond');
      assert.equal(await page.inputValue('#town'), 'Potsdam');
      assert.match(await read('#clock'), /28\.12\. 01:30 Uhr/);
    }
    await page.goto(base + berlin);
    await click('#location');
    await click('#townPanel details summary');
    await page.fill('#lat', '52.50123');
    await page.fill('#lon', '13.42123');
    await click('#coordinates button');
    assert.equal(await read('h1'), 'Sternenwetter');
    assert.ok(await page.isHidden('#guide'));
    assert.doesNotMatch(await page.title(), /Berlin/);
    assert.doesNotMatch(page.url(), /52\.50123|13\.42123/);
    // The local fallback is tested separately at its actual issue time below.
    await page.route('**/weather/*.js*', (route) => route.abort());
    for (const state of ['corrupt', 'offline', 'stale']) {
      mode = state;
      await page.evaluate(() => localStorage.clear());
      await page.goto(base + '?ort=hamburg');
      await page.waitForFunction(
        () => !document.querySelector('#status').textContent.includes('geladen'),
        null,
        { timeout: 5000 },
      );
      assert.doesNotMatch(await read('#cards'), /Günstig/);
      assert.match(await read('#status'), /Fehlerhafte|nicht verfügbar|veraltet/);
      await click('#map [data-step="-1"]');
      assert.match(await read('#clock'), /Uhr/);
    }
    assert.ok(
      requests
        .filter((url) => url.startsWith('https://laufwetter.de/'))
        .every((url) => /^https:\/\/laufwetter\.de\/(?:api\/(?:[\w(),.-]+\.json|points\/(?:index\.json|points\.bin))|js\/autocomplete\/[a-z]{3}\.json)$/.test(url)),
    );
    await page.unroute('**/weather/*.js*');
    await page.context().setOffline(true);
    await page.goto(pathToFileURL(path.resolve('docs/orte/berlin.html')).href);
    assert.equal(await page.inputValue('#town'), 'Berlin');
    assert.equal(await read('h1'), 'Sternenhimmel über Berlin');
    await wait('#answer:has-text("Bewölkung unbekannt")');
    assert.equal(await read('#answer em'), '18:05–06:09 Uhr');
    assert.ok((await read('#bearing')).length);
    await click('#share');
    const sharedBerlin = new URL(await page.inputValue('#url'));
    assert.equal(sharedBerlin.origin + sharedBerlin.pathname, await page.getAttribute('meta[property="og:url"]', 'content'));
    assert.ok(sharedBerlin.pathname.endsWith('/' + berlin));
    assert.equal(sharedBerlin.searchParams.get('ort'), 'berlin');
    assert.equal(sharedBerlin.searchParams.get('ziel'), 'sterne');
    assert.ok(Number(sharedBerlin.searchParams.get('zeit')) > 0);
    await click('#close');
    assert.equal(await page.evaluate(() => typeof EventData), 'undefined');
    await click('#mobileNav a[href="#special"]');
    await calendarReady();
    assert.equal(await page.getAttribute('#onlyLocal', 'aria-pressed'), 'true');
    assert.match(await read('#weatherNotice'), /fehlen aktuelle Wetterdaten/);
    assert.equal(await read('[data-grade=good] b'), '–');
    assert.equal(await page.locator('#eventRows .eventHours').count(), 0);
    await click('#allEvents');
    assert.equal(await page.locator('#eventRows .eventRow').count(), 18);
    await click('#moreEvents');
    assert.equal(await page.locator('#eventRows .eventRow').count(), 42);
    await page.selectOption('#category', 'star');
    await page.selectOption('#eventYear', '2027');
    await page.selectOption('#eventMonth', '3');
    await page.fill('#eventSearch', 'Plejaden');
    await wait('#eventRows h3:has-text("Plejaden")');
    assert.equal(await page.locator('#eventRows .eventRow').count(), 1);
    assert.equal(await page.locator('#eventRows h3 a, #eventRows .eventShare').count(), 0);
    assert.match(await read('#eventRows .dateBlock'), /Mär.*2027/s);
    await page.fill('#eventSearch', '');
    await page.selectOption('#eventYear', '');
    await page.selectOption('#eventMonth', '');
    await click('#onlyWeather');
    await click('[data-pick="Apophis"]');
    assert.equal(await page.locator('#eventRows .eventRow').count(), 1);
    assert.match(await read('#eventRows'), /Apophis.*Planungszeit.*Bahn am Himmel/s);
    assert.match(await read('#eventRows'), /außerhalb der Wetterprognose/);
    assert.equal(await page.getAttribute('#eventRows h3 a', 'href'), '../ereignisse/2029/04/apophis.html');
    await page.evaluate(copyOnly);
    const site = new URL('../', await page.getAttribute('link[rel=canonical]', 'href')).href;
    await click('#eventRows [data-share-event=place]');
    assert.equal(await page.inputValue('#url'), site + 'ereignisse/2029/04/apophis.html?ort=berlin');
    await click('#close');
    await page.selectOption('#eventYear', '2028');
    await page.fill('#eventSearch', 'Perseiden');
    const meteor = page.locator('#eventRows article:has(h3 a[href$="/2028/08/perseiden.html"])');
    await meteor.locator('[data-share-event=plain]').click({ timeout: 5000 });
    await click('#copy');
    const copied = await page.evaluate(() => window.copied);
    assert.equal(copied, site + 'ereignisse/2028/08/perseiden.html');
    await click('#close');
    const local = await browser.newPage({ offline: true });
    await local.addInitScript(copyOnly);
    await local.goto(await meteor.locator('h3 a').evaluate((a) => a.href));
    assert.ok(local.url().startsWith('file:'));
    await local.click('[data-share-event=plain]');
    await local.click('#copy');
    assert.equal(await local.evaluate(() => window.copied), copied);
    await local.close();
    await openSharedEvent(browser, site, copied);
    await click('[data-pick="Halley"]');
    assert.match(await read('#eventRows'), /2061.*Halley/s);
    await click('[data-pick="Merkurtransit"]');
    assert.match(await read('#eventRows'), /2032.*Merkurtransit.*Sonnenfilter/s);
    await click('[data-pick="rare"]');
    assert.equal(await page.inputValue('#category'), 'rare');
    assert.match(await read('#eventRows'), /Apophis/);
    await click('[data-pick=""]');
    await page.fill('#eventSearch', 'Apothis 2029');
    assert.match(await read('#eventRows'), /Apophis/);
    await page.fill('#eventSearch', '');
    await page.selectOption('#category', 'solar,lunar');
    await click('#onlyLocal');
    await wait('#eventRows .saveEvent');
    assert.equal(await read('#eventTown'), 'Berlin');
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= 390));
    const exportFile = page.waitForEvent('download');
    await click('#exportEvents');
    assert.equal((await exportFile).suggestedFilename(), 'sternenwetter-ereignisse.ics');
    const events = require('node:fs').readFileSync(await (await exportFile).path(), 'utf8');
    assert.ok(events.includes('PRODID:-//Sternenwetter//Himmelskalender DE//DE'));
    assert.match(events, /finsternis · Berlin/);
    assert.doesNotMatch(events, /Starlink/);
    await click('#changeEventTown');
    assert.ok(await page.isVisible('#eventSidebar #search'));
    assert.equal(await page.locator('dialog[open]').count(), 0);
    await page.fill('#search', 'Hamburg');
    await click('#results [data-place]');
    await wait('#eventTown:has-text("Hamburg")');
    assert.match(page.url(), /\/orte\/hamburg\.html.*#special$/);
    assert.ok(await page.isHidden('#eventLocation'));
    await calendarReady();
    await wait('#eventRows .saveEvent');
    await click('#allEvents');
    await page.selectOption('#category', 'comet');
    await wait('#eventRows .eventRow');
    await click('#eventRows details summary');
    const references = await page.locator('#eventRows details[open] a').evaluateAll((links) => links.map((a) => a.href));
    assert.ok(references.length && references.every((href) => href.startsWith('https://')));
    assert.ok(
      requests.every(
        (url) =>
          url.startsWith(base) ||
          url.startsWith('file:') ||
          url.startsWith('https://laufwetter.de/api/') ||
          url.startsWith('https://laufwetter.de/js/autocomplete/') ||
          url.startsWith('https://www.datastro.eu/api/explore/v2.1/catalog/datasets/') ||
          url.startsWith('blob:'),
      ),
    );
    mode = 'offline';
    const source = require('node:fs').readFileSync('docs/weather/P0489.js', 'utf8');
    const { meta, retrieved, values } = JSON.parse(source.match(/Laufwetter.receive\((.*)\);/)[1]);
    await page.clock.setFixedTime(new Date(retrieved));
    await page.goto(pathToFileURL(path.resolve('docs/index.html')).href + '?ort=hamburg&ziel=sterne');
    await wait('#status:has-text("Mitgelieferte Prognose")');
    assert.match(await read('#status'), /Wetterwertung bis/);
    assert.ok((await page.locator('.cell .weatherIcon:not(.unknown)').count()) > 0);
    // A replacement in the same minute must refresh the grid and the event filter.
    const input = async (data) =>
      page.setInputFiles('#weatherFile', {
        name: 'Hamburg.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(data)),
      });
    const clearSky = {
      ...meta,
      issueTime: new Date(retrieved).toISOString(),
      timeseries: values.map(([t]) => ({ time: new Date(t).toISOString(), N: 0, RR1c: 0 })),
    };
    await click('#weatherImport summary');
    await input({ ...clearSky, stationId: 'different' });
    await wait('#importError:has-text("aktuelle Laufwetter")');
    await input(clearSky);
    await wait('#status:has-text("Importierte Prognose")');
    await wait('#strip .bestRun');
    assert.equal(await page.locator('.cell .weatherIcon:not(.clear):not(.unknown)').count(), 0);
    assert.ok((await page.locator('.cell .weatherIcon.clear').count()) > 0);
    await click('#onlyWeather');
    await calendarReady();
    assert.equal(await page.locator('.eventRow:not(.possible):not(.futurePlan)').count(), 0);
    await input({ ...clearSky, timeseries: clearSky.timeseries.map((row) => ({ ...row, RR1c: 1 })) });
    await wait('#answer:has-text("Niederschlag erschwert")');
    await calendarReady();
    await wait('#weatherNotice:has-text("liegen außerhalb der Wettervorhersage")');
    assert.equal(await page.locator('#eventRows .eventRow:not(.futurePlan)').count(), 0);
    assert.ok((await page.locator('#eventRows .futurePlan').count()) > 0);
    assert.ok(await page.isDisabled('#exportEvents'));
    assert.equal(await page.locator('#strip .bestRun').count(), 0);
    assert.ok(await page.isDisabled('#calendar'));
    await page.clock.setFixedTime(new Date(retrieved + 13 * H));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await wait('#status:has-text("veraltet")');
    assert.match(await read('#answer'), /Wetterprognose ist veraltet/);
    assert.equal(await page.locator('.cell .weatherIcon:not(.unknown)').count(), 0);
    assert.ok(await page.isHidden('#weatherLegend'));
    await page.clock.setFixedTime(new Date('2026-06-13T08:00:00Z'));
    await page.goto(pathToFileURL(path.resolve('docs/objekte/venus.html')).href + '?ort=hamburg');
    await wait('#answer:has-text("Venus bleibt bei Dunkelheit unter 10°")');
    assert.equal(await read('h1'), 'Wo steht die Venus heute?');
    assert.match(await read('#answer'), /23:30 Uhr.*6° Höhe.*10°/s);
    assert.match(await read('#clock'), /23:30 Uhr/);
    assert.doesNotMatch(await read('main'), /kein (Wetterf|Zeitf|F)enster/i);
    await click('#targets [data-body="Stars"]');
    assert.equal(await read('h1'), 'Sterne finden');
    assert.ok(await page.isHidden('#nightIntro'));
    assert.match(await read('#answer'), /dunkel genug.*Wetterprognose ist nicht erreichbar/s);
    await click('#location');
    await click('#townPanel details summary');
    await page.fill('#lat', '68');
    await page.fill('#lon', '15');
    await click('#coordinates button');
    assert.match(await read('#answer'), /zu hell.*12°/s);
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= 390));
    assert.deepEqual(errors, []);
    console.log(
      'Chrome passed: weather, switching, resume, mobile, controls, privacy, failure modes, file URL',
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
