// Reopen the actual shared URLs in separate browser contexts with deterministic providers.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium, firefox } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:8473/';
const [orbit] = require('./iss.json');
const other = { ...orbit, NORAD_CAT_ID: 101101, OBJECT_ID: '2026-123A', OBJECT_NAME: 'TEST 101101' };
const csv = (rows) => [Object.keys(other), ...rows.map(Object.values)].map((r) => r.join(',')).join('\r\n');
const when = '2026-12-27T21:00:00Z';
const errors = [], requests = [];
const launch = { id: 'iride', net: '2026-12-28T09:44:25Z', net_precision: { abbrev: 'SEC' },
  status: { id: 1 }, name: 'IRIDE 1' };
(async () => {
  const browser = await (process.env.BROWSER === 'firefox'
    ? firefox.launch({ executablePath: process.env.FIREFOX_PATH })
    : chromium.launch({ channel: 'chrome' }));
  let offlineISS = false;
  async function visit(path, instant = when) {
    const p = await browser.newPage({ viewport: { width: 320, height: 800 }, timezoneId: 'America/New_York' });
    p.on('pageerror', (err) => errors.push(err.message));
    p.setDefaultTimeout(10000);
    await p.clock.setFixedTime(new Date(instant));
    await p.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (url) => { window.copied = url; } } });
    });
    await p.route(/^https:/, (r) => {
      const url = new URL(r.request().url()), headers = { 'Access-Control-Allow-Origin': '*' };
      if (url.hostname === 'celestrak.org') {
        requests.push(url.search);
        if (offlineISS) return r.abort();
        if (url.searchParams.get('FORMAT') === 'JSON') return r.fulfill({ json: [orbit], headers });
        const many = url.searchParams.has('GROUP');
        return r.fulfill({ body: csv(many ? [orbit, other] : [other]), headers });
      }
      if (url.hostname === 'll.thespacedevs.com')
        return r.fulfill({ json: { results: url.pathname.includes('/launches') ? [launch] : [] }, headers });
      return r.abort();
    });
    await require('./place-fixture.cjs')(p);
    // Serve the same HTML at the short URL without making a second file or redirecting.
    const alias = new URL('objekte/iss', base);
    await p.route((url) => url.origin === alias.origin && url.pathname === alias.pathname, async (r) => {
      const url = new URL(r.request().url());
      url.pathname += '.html';
      await r.fulfill({ response: await r.fetch({ url: url.href }) });
    });
    await p.goto(new URL(path, base).href);
    await p.waitForSelector('#eventRows[aria-busy=false]', { state: 'attached' });
    return p;
  }
  async function copy(p, row) {
    await row.locator('.shareResult').click();
    await p.click('#copy');
    const url = new URL(await p.evaluate(() => window.copied));
    assert.equal(url.origin, new URL(await p.getAttribute('link[rel=canonical]', 'href')).origin);
    assert.doesNotMatch(url.href, /secret|[?&](lat|lon)=/);
    await p.click('#close');
    return url.pathname.slice(1) + url.search + url.hash;
  }
  async function single(p, expected) {
    const row = p.locator('#eventRows article');
    try {
      await row.first().waitFor();
      assert.equal(await row.count(), 1);
      assert.match(await row.locator('h3').innerText(), expected);
      assert.equal(await row.locator('.shareResult').count(), 1);
      assert.ok(await p.isVisible('#sharedResult'));
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    } catch (e) {
      console.log(p.url(), await p.innerText('#sharedResult'), errors);
      throw e;
    }
  }
  async function checkIntro(p) {
    assert.ok(await p.locator('#issIntro h1').evaluate((el) => {
      const top = el.getBoundingClientRect().top;
      return top >= 0 && top < 100 && document.querySelector('#issPlan').getBoundingClientRect().bottom < innerHeight;
    }), p.url());
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert.match(await p.innerText('#issPlace'), /Berlin.*Ortszeit/);
    assert.match(await p.innerText('#issEpoch'), /CelesTrak.*27\.12\.2026.*14:44.*03\.01\.2027.*14:44/);
  }
  async function noPass(p) {
    assert.equal(await p.locator('#eventRows article').count(), 0);
    assert.ok(await p.isHidden('#issPassLink'));
    assert.equal(await p.textContent('#issPosition'), '');
    assert.equal(await p.locator('#strip .issMarker').count(), 0);
    assert.ok(await p.isDisabled('#calendar'));
  }
  try {
    const p = await visit('orte/berlin.html?unused=secret#special');
    const rows = p.locator('#eventRows article');
    await p.click('[data-pick=rare]');
    await p.click('#allEvents');
    await p.waitForSelector('#eventRows h3:has-text("Apophis")');
    assert.equal(await rows.count(), await rows.locator('.shareResult').count());
    assert.equal(await copy(p, rows.filter({ hasText: 'Apophis' }).first()), 'ereignisse/2029/04/apophis.html');
    await p.selectOption('#category', 'star');
    await p.selectOption('#eventYear', '2027');
    await p.selectOption('#eventMonth', '3');
    await p.fill('#eventSearch', 'Plejaden');
    await p.waitForSelector('#eventRows h3:has-text("Plejaden")');
    const star = await copy(p, rows.first());
    assert.match(star, /typ=star&eintrag=.*&zeit=\d+#eventResults/);
    const s = await visit(star);
    await single(s, /Plejaden/);
    await s.focus('#eventResults');
    assert.equal(await s.locator('#eventResults:focus').evaluate((el) => getComputedStyle(el).outlineStyle), 'none');
    assert.equal(await s.innerText('#sharedResult strong'), 'Geteilter Termin');
    await s.focus('#sharedResult button');
    await s.keyboard.press('Tab');
    assert.equal(await s.locator('#eventRows :focus-visible').first().evaluate((el) =>
      getComputedStyle(el).outlineStyle), 'solid');
    const missing = await visit(star.replace(/eintrag=[^&]+/, 'eintrag=missing'));
    assert.equal(await missing.locator('#eventRows article').count(), 0);
    assert.match(await missing.innerText('#sharedResult'), /nicht verfügbar/);
    await missing.click('#sharedResult button');
    await missing.waitForSelector('#eventRows article');
    await missing.close();
    await s.close();
    await p.click('[data-pick=""]');
    await p.selectOption('#category', 'fullmoon');
    const moon = await copy(p, rows.first());
    assert.match(moon, /^objekte\/mond.html\?typ=fullmoon/);
    const m = await visit(moon);
    await single(m, /Vollmond/);
    await m.evaluate(() => Object.defineProperty(navigator, 'share', {
      value: async (data) => { window.sent = data; },
    }));
    await m.click('#eventRows .shareResult');
    assert.ok((await m.evaluate(() => window.sent.url)).endsWith(moon));
    assert.match(await m.evaluate(() => window.sent.title), /Vollmond/);
    await m.close();
    console.log('Dated document, calendar and object links passed');
    let firstPass;
    for (const path of ['objekte/iss.html?ort=berlin#special', 'objekte/iss?ort=berlin#special',
      pathToFileURL('docs/objekte/iss.html').href + '?ort=berlin']) {
      const page = await visit(path);
      assert.equal(page.url(), new URL(path, base).href);
      assert.equal(await page.inputValue('#category'), 'iss');
      assert.equal(await page.innerText('#eventTown'), 'Berlin');
      assert.ok(await page.isHidden('#sharedResult'));
      await page.waitForSelector('#eventRows h3:has-text("Internationale Raumstation")');
      await checkIntro(page);
      assert.equal(await page.locator('#eventRows article').count(), 4);
      assert.match(await page.innerText('#issStatus'), /28\. Dez.*05:08:20–05:09:30/);
      assert.match(await page.innerText('#issPosition'), /Südosten.*19,7°.*05:08:20/);
      assert.match(await page.innerText('#issFilters'), /Alle Uhrzeiten.*Ab 10°.*Alle Richtungen/);
      await page.click('#issPassLink');
      const first = page.locator('#eventRows article').first();
      assert.ok(await first.evaluate(el => Math.abs(el.getBoundingClientRect().top) < 100));
      assert.match(await first.innerText(), /05:08:20–05:09:30/);
      const pass = await copy(page, first);
      firstPass ??= pass;
      assert.equal(pass, firstPass);
      const downloads = requests.length;
      await page.locator('#azSectors [aria-label="Osten"]').press('Enter');
      await page.waitForSelector('#issStatus:has-text("Kein Überflug passt")');
      await noPass(page);
      assert.match(await page.innerText('#issFilters'), /Osten/);
      assert.ok(await page.isHidden('#issRetry'));
      assert.equal(requests.length, downloads);
      await page.click('#clearObservation');
      await page.waitForSelector('#issPassLink');
      await page.selectOption('#eventMonth', '4');
      await page.waitForSelector('#issStatus:has-text("Kein Überflug passt")');
      assert.match(await page.innerText('#issFilters'), /April/);
      await noPass(page);
      await page.click('[data-pick=""]');
      await page.waitForSelector('#eventRows article');
      assert.ok(await page.isHidden('#issIntro'));
      await page.close();
    }
    offlineISS = true;
    const unavailable = await visit('objekte/iss.html?ort=berlin');
    await unavailable.waitForSelector('#issRetry');
    assert.match(await unavailable.innerText('#issStatus'), /Keine aktuellen ISS-Bahndaten/);
    assert.equal(await unavailable.textContent('#issEpoch'), '');
    await noPass(unavailable);
    offlineISS = false;
    await unavailable.click('#issRetry');
    await unavailable.waitForSelector('#issPassLink');
    assert.match(await unavailable.innerText('#issStatus'), /05:08:20/);
    assert.ok(await unavailable.isHidden('#issRetry'));
    await unavailable.click('[data-sky-choice=clear]');
    await unavailable.waitForSelector('#issStatus:has-text("Kein Überflug passt")');
    assert.match(await unavailable.innerText('#issFilters'), /Klarer Himmel/);
    await noPass(unavailable);
    await unavailable.click('#allEvents');
    await unavailable.waitForSelector('#issPassLink');
    await unavailable.click('#changeEventTown');
    await unavailable.fill('#search', 'Hamburg');
    await unavailable.click('#results [data-place]');
    await unavailable.waitForSelector('#issPlace:has-text("Hamburg")');
    assert.equal(await unavailable.innerText('#eventTown'), 'Hamburg');
    // Both stations see the same start in this orbit, with different ends and heights.
    assert.match(await unavailable.innerText('#issStatus'), /05:08:20–05:08:50/);
    assert.match(await unavailable.innerText('#nightAdvice'), /05:08:20–05:08:50/);
    assert.match(await unavailable.innerText('#issPosition'), /13,8°/);
    await unavailable.close();
    const dark = await visit('objekte/iss.html?ort=hamburg', '2026-12-29T10:00:00Z');
    await dark.waitForSelector('#issStatus:has-text("kein beleuchteter Überflug")');
    await noPass(dark);
    assert.match(await dark.innerText('#issEpoch'), /CelesTrak/);
    await dark.close();
    const staticPage = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 800 } });
    await staticPage.goto(pathToFileURL('docs/objekte/iss.html').href);
    assert.ok(await staticPage.isVisible('#issIntro h1'));
    assert.match(await staticPage.innerText('#issIntro'), /JavaScript/);
    assert.ok(await staticPage.isHidden('#eventSidebar'));
    await staticPage.click('#issIntro a[href="#guide"]');
    assert.match(await staticPage.innerText('#guide'), /Erdschatten/);
    await staticPage.close();
    console.log('ISS page, local filters, unavailable data, retry and static guide passed');
    await p.click('[data-category=iss]');
    await p.waitForSelector('#eventRows h3:has-text("Internationale Raumstation")');
    const iss = await copy(p, rows.first());
    assert.equal(firstPass, iss);
    assert.match(iss, /objekte\/iss.html#iss\?v=1&ort=berlin&bogen=20261228T0406Z/);
    const filtered = iss + '&uhr=1020-1050&hoehe=15-90&az=3';
    const short = await visit(filtered.replace('iss.html#', 'iss?ort=hamburg#'));
    await single(short, /ISS/);
    assert.equal(await short.innerText('#eventTown'), 'Berlin');
    assert.match(await short.innerText('#eventRows'), /05:08:17.*05:08:49/s);
    assert.equal(await copy(short, short.locator('#eventRows article')), filtered);
    await short.close();
    const visible = await visit(filtered);
    await single(visible, /ISS/);
    await checkIntro(visible);
    assert.match(await visible.innerText('#issFilters'), /05:00–05:30 Uhr.*Ab 15°.*Südost/);
    assert.match(await visible.innerText('#issStatus'), /05:08:17–05:08:49/);
    await visible.click('#issIntro [data-anchor=nights]');
    assert.equal(visible.url(), new URL(filtered, base).href);
    assert.equal(await visible.locator('#strip .issMarker').count(), 1);
    assert.match(await visible.innerText('#nightAdvice'), /05:08:17–05:08:49/);
    await visible.click('#issPassLink');
    assert.equal(visible.url(), new URL(filtered, base).href);
    assert.equal(await visible.locator('#eventRows [data-clouds]').count(), 0);
    assert.match(await visible.innerText('#eventRows'), /05:08:17.*05:08:49/s);
    assert.match(await visible.innerText('#azReadout'), /SO/);
    await visible.locator('#azSectors [aria-label="Osten"]').press('Enter');
    await visible.locator('#azSectors [aria-label="Südost"]').press('Enter');
    await visible.waitForSelector('#eventRows[aria-busy=false]', { state: 'attached' });
    assert.match(await visible.innerText('#sharedResult'), /Filtern/);
    await noPass(visible);
    await visible.click('#clearObservation');
    await single(visible, /ISS/);
    await visible.goto(base + iss + '&sicht=frei');
    await visible.waitForSelector('#sharedResult:has-text("Horizont")');
    assert.match(await visible.innerText('#issFilters'), /Freie Sicht/);
    assert.equal(await visible.locator('#eventRows article').count(), 0);
    await visible.click('#freeSight');
    await single(visible, /ISS/);
    await visible.close();
    const changed = await visit(iss.replace('0406Z', '0430Z'));
    await changed.waitForSelector('#sharedResult:has-text("nicht eindeutig")');
    await checkIntro(changed);
    await noPass(changed);
    assert.ok(await changed.isHidden('#issRetry'));
    await changed.click('#sharedResult button');
    await changed.waitForSelector('#issPassLink');
    assert.equal(await changed.locator('#eventRows article').count(), 4);
    await changed.close();
    offlineISS = true;
    const retry = await visit(filtered);
    await retry.waitForSelector('#issRetry');
    assert.match(await retry.innerText('#sharedResult'), /Keine gültigen Bahndaten/);
    await noPass(retry);
    offlineISS = false;
    await retry.click('#issRetry');
    await single(retry, /ISS/);
    assert.equal(await copy(retry, retry.locator('#eventRows article')), filtered);
    await retry.close();
    const late = await visit(iss, '2026-12-28T04:08:55Z');
    await single(late, /ISS/);
    assert.equal(await copy(late, late.locator('#eventRows article')), iss);
    await late.click('#eventRows [data-clouds]');
    assert.equal(await late.getAttribute('[data-layer=clouds]', 'aria-pressed'), 'true');
    assert.match(await late.innerText('#obsObject'), /ISS/);
    assert.match(await late.innerText('#obsTime'), /05:0[89]:/);
    assert.equal(await late.innerText('#obsSite'), 'Berlin');
    await late.close();
    const count = requests.length;
    const past = await visit(iss, '2026-12-28T06:00:00Z');
    assert.match(await past.innerText('#sharedResult'), /vorbei/);
    await noPass(past);
    assert.equal(requests.length, count);
    await past.close();
    console.log('ISS filters, remaining phase and expiry passed');
    await p.click('[data-category=satellite]');
    const test = rows.filter({ hasText: 'TEST 101101' }).first();
    await test.waitFor();
    const sat = await copy(p, test);
    assert.match(sat, /#satellit\?.*id=101101&zeit=/);
    const satPage = await visit(sat);
    await single(satPage, /TEST 101101/);
    assert.match(requests.at(-1), /CATNR=101101/);
    await satPage.close();
    await p.selectOption('#category', 'space');
    await p.waitForSelector('#eventRows h3:has-text("IRIDE")');
    const item = await copy(p, rows.first());
    assert.match(item, /typ=raumfahrt&eintrag=launches-iride&zeit=/);
    launch.net = '2026-12-28T10:00:00Z';
    const space = await visit(item);
    await single(space, /IRIDE/);
    assert.match(await space.innerText('#sharedResult'), /aktualisiert/);
    assert.deepEqual(errors, []);
    console.log('Satellite and rescheduled launch links passed');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
