// Static server preview only. All remote responses are local fixtures.
const { chromium, firefox } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const [iss] = require('./iss.json');
require('../docs/js/catalog');
const base = process.argv[2] || 'http://127.0.0.1:8473/';
const gecko = process.env.BROWSER === 'firefox';
const start = Date.parse('2026-12-27T21:00:00Z');
const timeseries = Array.from({ length: 36 }, (_, i) => ({
  time: new Date(start + i * 3600000).toISOString(),
  N: 5,
  RR1c: 0,
  TTT: 277,
  FF: 3,
}));
const o = { ...iss, NORAD_CAT_ID: 101101, OBJECT_ID: '2026-123A', OBJECT_NAME: 'TEST 101101' };
const header = Object.keys(o);
const csv = (rows) =>
  [header, ...rows.map((row) => header.map((k) => row[k]))].map((r) => r.join(',')).join('\r\n');
const stars = Array.from({ length: 45 }, (_, i) => ({
  ...o,
  NORAD_CAT_ID: 101102 + i,
  OBJECT_NAME: 'STARLINK-' + i,
}));
const amsat = {
  ...o,
  NORAD_CAT_ID: 7530,
  OBJECT_NAME: 'OSCAR 7',
  AMSAT_NAME: 'AO-07',
  OBJECT_ID: '1974-089B',
};
const satcat =
  'OBJECT_NAME,OBJECT_ID,NORAD_CAT_ID,OBJECT_TYPE,ORBIT_CENTER,ORBIT_TYPE,DECAY_DATE\nA,1974-089B,7530,PAY,EA,ORB,\nB,1980-001A,9999,PAY,EA,IMP,1981-01-10';
(async () => {
  const browser = await (gecko
    ? firefox.launch({ executablePath: process.env.FIREFOX_PATH })
    : chromium.launch({ channel: 'chrome' }));
  const requests = [],
    errors = [];
  try {
    const p = await browser.newPage({
      viewport: { width: 320, height: 780 },
      timezoneId: 'America/New_York',
      isMobile: !gecko,
      hasTouch: true,
    });
    p.setDefaultTimeout(14000);
    p.on('pageerror', (err) => errors.push(err.message));
    let hold,
      broken = false;
    await p.clock.setFixedTime(new Date(start));
    await p.route(/^https:/, async (r) => {
      const u = new URL(r.request().url()),
        headers = { 'Access-Control-Allow-Origin': '*' };
      if (u.hostname === 'laufwetter.de') {
        const station = Catalog.find((c) => u.pathname.endsWith(c.url));
        return r.fulfill({
          headers,
          json: station ? { ...station, issueTime: new Date(start).toISOString(), timeseries } : Catalog,
        });
      }
      if (u.hostname !== 'celestrak.org') return r.abort();
      requests.push(u.search || u.pathname);
      const group = u.searchParams.get('GROUP');
      if (group === 'amateur')
        await new Promise((resolve) => {
          hold = resolve;
        });
      if (broken) return r.fulfill({ headers, status: 403, body: 'locked' });
      return r.fulfill({
        headers,
        body:
          group === 'visual'
            ? csv([iss, o, { ...o, OBJECT_NAME: 'Stage R/B', NORAD_CAT_ID: 9090 }])
            : group === 'active'
              ? csv([...stars, o, iss])
              : u.pathname.includes('satcat')
                ? satcat
                : csv([o]),
      });
    });
    const ready = () => p.waitForSelector('#eventRows[aria-busy=false]', { state: 'attached' });
    const click = async (selector) => {
      await p.locator(selector).first().tap();
      await ready();
    };
    const fill = async (v) => {
      await p.fill('#satQuery', v);
      await ready();
    };
    const text = (s) => p.innerText(s);
    const width = async () =>
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    const enter = () => click('[data-category=satellite]');
    await p.goto(base + 'orte/berlin.html');
    await ready();
    assert.deepEqual(requests, []);
    await enter();
    assert.deepEqual(requests, ['?GROUP=visual&FORMAT=csv']);
    assert.match(await text('#eventTotal'), /4 Überflüge · 2 Objekte/);
    assert.ok(await p.isVisible('.eventForecast[data-quality=good]'));
    await width();
    await fill('101101');
    assert.match(await text('#eventRows'), /TEST 101101/);
    const download = p.waitForEvent('download');
    await click('#exportEvents');
    const ics = fs.readFileSync(await (await download).path(), 'utf8');
    assert.match(ics, /UID:satellite-101101-/);
    assert.match(ics, /Bahnepoche/);
    await click('[data-observe]');
    await p.waitForSelector('#obsDial');
    assert.match(await text('#obsPanel'), /km Entfernung/);
    await width();
    await click('#obsReturn');
    await click('.satSave');
    await click('[data-sat-view=catalog]');
    await click('[data-sat-set=saved]');
    assert.equal(await text('#eventTotal'), '1 Objekt');
    await click('[data-sat-set=all]');
    await click('[data-sat-load=satcat]');
    await fill('9999');
    assert.match(await text('#eventRows'), /Wiedereintritt/);
    await click('#satData summary');
    await p.setInputFiles('#satFile', {
      name: 'AMSAT.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify([amsat, { ...amsat, NORAD_CAT_ID: null }])),
    });
    await ready();
    await fill('AO-07');
    assert.match(await text('#eventRows'), /7530/);
    await click('#satAmsat button');
    assert.match(await text('#satMessage'), /importieren/);
    await width();
    await click('[data-sat-set=all]');
    await click('[data-sat-load=active]');
    assert.equal(await p.locator('.satObject').count(), 20);
    await click('#moreEvents');
    assert.equal(await p.locator('.satObject').count(), 40);
    await fill('starlink');
    await click('[data-sat-view=passes]');
    await p.selectOption('#satRange', 'night');
    await ready();
    assert.match(await text('#eventTotal'), /90 Überflüge · 45 Objekte/);
    await click('.satBlock summary');
    await p.waitForSelector('.satBlock [data-observe]');
    assert.equal(await p.locator('.satBlock article').count(), 20);
    await width();
    await p.selectOption('#satGroup', 'amateur');
    await p.waitForSelector('#satStop');
    await click('#satStop');
    hold?.();
    assert.match(await text('#satStatus'), /Abgebrochen/);
    await click('[data-sat-set=visual]');
    await click('#eventSidebar [data-pick=""]');
    await p.fill('#eventSearch', 'TEST 101101');
    await ready();
    await p.waitForSelector('article:has-text("TEST 101101")');
    await p.reload();
    await ready();
    await enter();
    await click('[data-sat-set=saved]');
    assert.match(await text('#eventRows'), /TEST 101101/);
    assert.equal(requests.filter((s) => s.includes('visual')).length, 1);
    broken = true;
    await p.clock.setFixedTime(new Date(start + 3 * 3600000));
    await p.reload();
    await ready();
    await enter();
    assert.match(await text('#satMessage'), /403/);
    assert.match(await text('#eventRows'), /TEST 101101/);
    await click('#satData summary');
    await click('#satClear');
    assert.match(await text('#satCoverage'), /kein Katalog/);
    assert.equal(await text('#satFavCount'), '1');
    await click('#satForget');
    assert.equal(await text('#satFavCount'), '');
    broken = false;
    await p.addInitScript(() => {
      Object.defineProperty(window, 'indexedDB', {
        get() {
          throw Error('disabled');
        },
      });
    });
    await p.goto(pathToFileURL('docs/orte/berlin.html').href);
    await ready();
    await enter();
    assert.match(await text('#satCoverage'), /Nur in diesem Tab/);
    assert.match(await text('#eventRows'), /TEST 101101/);
    assert.deepEqual(errors, []);
    console.log(
      (gecko ? 'Firefox' : 'Chrome') +
        ' passed satellite weather, export, map, 320px, groups, local aliases, favorites, cancel, storage, offline and file fallback.',
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
