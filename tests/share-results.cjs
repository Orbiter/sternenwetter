// Reopen the actual shared URLs in separate browser contexts with deterministic providers.
const assert = require('node:assert/strict');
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
        if (url.searchParams.get('FORMAT') === 'JSON') return r.fulfill({ json: [orbit], headers });
        const many = url.searchParams.has('GROUP');
        return r.fulfill({ body: csv(many ? [orbit, other] : [other]), headers });
      }
      if (url.hostname === 'll.thespacedevs.com')
        return r.fulfill({ json: { results: url.pathname.includes('/launches') ? [launch] : [] }, headers });
      return r.abort();
    });
    await p.goto(base + path);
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
    await p.click('[data-category=iss]');
    await p.waitForSelector('#eventRows h3:has-text("Internationale Raumstation")');
    const iss = await copy(p, rows.first());
    assert.match(iss, /objekte\/iss.html#iss\?v=1&ort=berlin&bogen=20261228T0406Z/);
    const visible = await visit(iss + '&uhr=1020-1050&hoehe=15-90&az=3');
    await single(visible, /ISS/);
    assert.equal(await visible.locator('#eventRows [data-clouds]').count(), 0);
    assert.match(await visible.innerText('#eventRows'), /05:08:17.*05:08:49/s);
    assert.match(await visible.innerText('#azReadout'), /SO/);
    await visible.locator('#azSectors [aria-label="Osten"]').press('Enter');
    await visible.locator('#azSectors [aria-label="Südost"]').press('Enter');
    await visible.waitForSelector('#eventRows[aria-busy=false]', { state: 'attached' });
    assert.match(await visible.innerText('#sharedResult'), /Filtern/);
    assert.equal(await visible.locator('#eventRows article').count(), 0);
    await visible.click('#clearObservation');
    await single(visible, /ISS/);
    await visible.goto(base + iss + '&sicht=frei');
    await visible.waitForSelector('#sharedResult:has-text("Horizont")');
    assert.equal(await visible.locator('#eventRows article').count(), 0);
    await visible.click('#freeSight');
    await single(visible, /ISS/);
    await visible.close();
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
    assert.equal(await past.locator('#eventRows article').count(), 0);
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
