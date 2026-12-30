const assert = require('node:assert/strict');
const { chromium, firefox } = require('playwright');
const mockSearch = require('./place-fixture.cjs');
const base = process.argv[2] || 'http://127.0.0.1:8111/';
const gecko = process.env.BROWSER === 'firefox';
const pinneberg = 'geo-pinneberg-5366-980';
const errors = [], queries = [];
const now = Date.parse('2026-12-29T20:00:00Z');
const index = [], ranges = new Map(), reads = [];
let offset = 0;
for (const [id, lon] of [['Test1', 9.79], ['Test2', 9.82], ['Test3', 9.83], ['Test4', 9.9]]) {
  const issueTime = new Date(now).toISOString();
  const data = Buffer.from(JSON.stringify({
    stationId: id, lat: 53.66, lon, name: id, timezone: 'Europe/Berlin', elevation: 3, issueTime,
    timeseries: Array.from({ length: 60 }, (_, i) => ({
      time: new Date(now + i * 3600000).toISOString(), N: 10, RR1c: 0,
    })),
  }));
  index.push({ id, lat: 53.66, lon, issueTime, offset, length: data.length });
  ranges.set(`bytes=${offset}-${offset + data.length - 1}`, data);
  offset += data.length;
}

(async () => {
  const browser = await (gecko ? firefox.launch() : chromium.launch({ channel: 'chrome' }));
  try {
    let release, started;
    const pending = new Promise((resolve) => release = resolve);
    const slow = new Promise((resolve) => started = resolve);
    async function open(path) {
      const page = await browser.newPage({ viewport: { width: 350, height: 800 } });
      page.setDefaultTimeout(10000);
      page.on('pageerror', (err) => errors.push(err.message));
      await page.clock.setFixedTime(new Date(now));
      await page.route(/^https:/, (r) => {
        const url = r.request().url();
        const headers = { 'Access-Control-Allow-Origin': '*' };
        assert.ok(!url.includes('location-index.json'));
        if (url === 'https://laufwetter.de/api/points/index.json') return r.fulfill({ json: index, headers });
        if (url === 'https://laufwetter.de/api/points/points.bin') {
          const range = r.request().headers().range;
          assert.ok(ranges.has(range));
          reads.push(range);
          return r.fulfill({ status: 206, headers, body: ranges.get(range) });
        }
        return r.abort();
      });
      await mockSearch(page, async (key, r) => {
        queries.push(key);
        if (key === 'ber') { started(); await pending; }
        if (key === 'ham') { await r.abort(); return true; }
      });
      await page.goto(new URL(path, base).href);
      return page;
    }

    const page = await open('');
    assert.equal(await page.inputValue('#town'), 'Hamburg');
    assert.ok(await page.isHidden('#townPanel'));
    await page.click('#town');
    assert.equal(await page.locator('dialog[open]').count(), 0);
    assert.equal(await page.getAttribute('#town', 'aria-expanded'), 'true');
    assert.equal(await page.getAttribute('#town', 'placeholder'), 'Hamburg');
    assert.equal(await page.inputValue('#town'), '');
    const keys = () => page.locator('#results [data-place]').evaluateAll((buttons) => buttons.map((el) => el.dataset.place));
    const list = await keys();
    assert.equal(list.length, 21);
    assert.deepEqual(list.slice(0, 9), ['hamburg', 'berlin', 'muenchen', 'koeln', 'frankfurt_am_main',
      'dresden', 'stuttgart', 'wien', 'zuerich']);
    await page.keyboard.type('Pi');
    assert.equal(await page.inputValue('#town'), 'Pi');
    await page.keyboard.press('Escape');
    assert.ok(await page.isHidden('#townPanel'));
    assert.equal(await page.inputValue('#town'), 'Hamburg');
    assert.equal(await page.getAttribute('#town', 'aria-expanded'), 'false');
    await page.keyboard.type('Wi');
    assert.equal(await page.inputValue('#town'), 'Wi');
    await page.click('#closeLocation');
    assert.equal(await page.inputValue('#town'), 'Hamburg');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.click('#town');
    const header = await page.locator('#overview').boundingBox();
    const dropdown = await page.locator('#townPanel').boundingBox();
    const field = await page.locator('.townField').boundingBox();
    assert.ok(Math.abs(dropdown.x - field.x) < 1 && Math.abs(dropdown.y - header.y - header.height) < 2);
    await page.mouse.click(15, 135);
    assert.ok(await page.isHidden('#townPanel'));
    assert.equal(await page.inputValue('#town'), 'Hamburg');
    await page.setViewportSize({ width: 350, height: 800 });
    await page.click('#town');
    await page.click('#onlyParks');
    assert.deepEqual(await keys(), list.slice(9));
    await page.fill('#town', 'Rhön');
    assert.deepEqual(await keys(), ['sternenpark_rhoen']);
    await page.fill('#town', '');
    await page.click('#onlyParks');
    assert.deepEqual(queries, []);
    await page.click('[data-place="berlin"]');
    await page.waitForURL('**/orte/berlin.html*');
    await page.click('#location');
    await page.fill('#town', 'Berlin');
    await slow;
    await page.press('#town', 'Enter');
    await page.press('#town', 'Escape');
    await page.click('#town');
    await page.fill('#town', 'Spiekeroog');
    await page.waitForSelector('#results [data-place="geo-53.77,7.69"]');
    release();
    await page.waitForTimeout(100);
    assert.deepEqual(await keys(), ['geo-53.77,7.69', 'sterneninsel_spiekeroog']);
    await page.fill('#town', 'Hamburg');
    await page.waitForSelector('#count:has-text("nicht erreichbar")');
    assert.deepEqual(await keys(), []);
    await page.fill('#town', '');
    assert.deepEqual(await keys(), list);
    // The start page already requested point data for Hamburg after our
    // intentional direct-station outage. Measure this selection separately.
    reads.length = 0;
    await page.fill('#town', 'Pin');
    await page.waitForSelector('#results [data-place="geo-53.66,9.8"]');
    await page.fill('#town', 'Pinneberg');
    await page.press('#town', 'Enter');
    await page.waitForURL('**/index.html*');
    await page.waitForFunction(() => document.getElementById('town').value === 'Pinneberg');
    await page.waitForSelector('#status:has-text("Test3")');
    assert.ok(page.url().endsWith('lat=53.66&lon=9.8#Pinneberg'), page.url());
    assert.equal(queries.filter((key) => key === 'pin').length, 1);
    assert.equal(reads.length, 3);
    assert.deepEqual(new Set(reads), new Set([...ranges.keys()].slice(0, 3)));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.click('#share');
    const link = await page.inputValue('#url');
    assert.ok(link.includes('?lat=53.66&lon=9.8&ziel=') && link.endsWith('#Pinneberg'), link);
    const recipient = await open(link);
    await recipient.waitForFunction(() => document.getElementById('town').value === 'Pinneberg');
    await recipient.waitForSelector('#status:has-text("Test3")');
    assert.equal(queries.filter((key) => key === 'pin').length, 1);
    await recipient.click('#mobileNav a[href="#nights"]');
    await recipient.waitForURL(/&name=Pinneberg#nights$/);
    await recipient.reload();
    assert.equal(await recipient.inputValue('#town'), 'Pinneberg');
    await recipient.click('#changeEventTown');
    assert.ok(await recipient.isHidden('#townPanel'));
    assert.equal(await recipient.inputValue('#town'), 'Pinneberg');
    await recipient.fill('#search', 'Wien');
    await recipient.waitForSelector('[data-place="geo-48.21,16.37"]');
    await recipient.press('#search', 'ArrowDown');
    await recipient.press('#search', 'Enter');
    await recipient.waitForSelector('#eventTown:has-text("Wien")');
    assert.match(recipient.url(), /lat=48\.21&lon=16\.37&name=Wien#nights$/);
    const direct = await open('index.html?lat=50.21&lon=8.58#Oberursel');
    assert.equal(await direct.inputValue('#town'), 'Oberursel');
    await direct.goto(new URL('index.html?lat=50.21&lon=8.58', base).href);
    await direct.waitForFunction(() => document.getElementById('town')?.value === '50,21° N · 8,58° O');
    await direct.click('#share');
    const unnamed = new URL(await direct.inputValue('#url'));
    assert.equal(unnamed.hash, '');
    assert.equal(unnamed.searchParams.get('lon'), '8.58');
    assert.ok(!queries.includes('obe'));
    await direct.close();
    const event = await open('ereignisse/2028/08/perseiden.html?ort=' + pinneberg);
    await event.waitForFunction(() => document.querySelector('#planStation')?.value === 'geo-53.66,9.8');
    assert.match(await event.getAttribute('#planMap', 'href'), /lat=53.66&lon=9.8&name=Pinneberg&termin=.*#obsPanel$/);
    await event.click('#eventPlan .morePlaces summary');
    await event.fill('#planStationSearch', 'Zürich');
    await event.click('[data-place="geo-47.37,8.55"]');
    assert.equal(await event.inputValue('#planStation'), 'geo-47.37,8.55');
    await event.click('[data-share-event="place"]');
    const shared = new URL(await event.inputValue('#url'));
    assert.equal(shared.search, '?lat=47.37&lon=8.55');
    assert.equal(decodeURIComponent(shared.hash), '#Zürich');
    const detail = await open('ereignisse/2028/08/perseiden.html' + shared.search + shared.hash);
    assert.equal(await detail.inputValue('#planStation'), 'geo-47.37,8.55');
    assert.equal(await detail.innerText('#planStation option:checked'), 'Zürich');
    assert.deepEqual(errors, []);
    console.log(browser.browserType().name(), 'passed defaults, remote search, parks, timing, coordinates, weather and sharing');
  } finally { await browser.close(); }
})();
