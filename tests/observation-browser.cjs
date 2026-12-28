// Test the real browser decoders with deterministic tiles. No external traffic.
const assert = require('node:assert/strict');
const { gzipSync } = require('node:zlib');
const { pathToFileURL } = require('node:url');
const { chromium, firefox } = require('playwright');
require('../docs/js/catalog');
const base = process.argv[2] || 'http://127.0.0.1:8473/';
const gecko = process.env.BROWSER === 'firefox';
const start = Date.parse('2026-12-27T18:00:00Z');
const timeseries = Array.from({ length: 240 }, (_, i) => ({
  time: new Date(start + i * 3600000).toISOString(),
  N: 4,
  RR1c: 0,
  TTT: 277,
  FF: 3,
}));
(async () => {
  const browser = await (gecko
    ? firefox.launch({ executablePath: process.env.FIREFOX_PATH })
    : chromium.launch({ channel: 'chrome' }));
  try {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      timezoneId: 'America/New_York',
    });
    const errors = [],
      tiles = [];
    p.on('pageerror', (err) => {
      errors.push(err);
      console.error(err);
    });
    p.setDefaultTimeout(18000);
    await p.clock.setFixedTime(new Date(start + 900000));
    const png = Buffer.from(
      await p.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = 'rgb(128,100,0)';
        ctx.fillRect(0, 0, 256, 256);
        return c.toDataURL().split(',')[1];
      }),
      'base64',
    );
    const raw = Buffer.alloc(360001);
    raw[0] = 1;
    raw[1] = 80;
    let fail = false;
    let delay = false,
      release;
    const pending = new Promise((resolve) => (release = resolve));
    const headers = { 'Access-Control-Allow-Origin': '*' };
    await p.route(/^https:/, async (r) => {
      const url = r.request().url();
      if (fail) return r.abort();
      if (url === 'https://tiles.openfreemap.org/planet')
        return r.fulfill({
          headers,
          json: {
            tilejson: '3.0.0',
            tiles: ['https://tiles.openfreemap.org/sample/{z}/{x}/{y}.pbf'],
            minzoom: 0,
            maxzoom: 14,
          },
        });
      if (url.startsWith('https://tiles.openfreemap.org/'))
        return r.fulfill({ headers, contentType: 'application/x-protobuf', body: Buffer.alloc(0) });
      if (/binary_tiles|terrarium/.test(url)) {
        tiles.push(url);
        if (delay) await pending;
        assert.equal(r.request().headers().referer, undefined);
        const light = url.includes('binary_tiles');
        return r.fulfill({
          headers,
          contentType: light ? 'application/gzip' : 'image/png',
          body: light ? gzipSync(raw) : png,
        });
      }
      if (!url.startsWith('https://laufwetter.de/')) return r.abort();
      const place = Catalog.find((c) => url.endsWith(c.url));
      return r.fulfill({
        json: place ? { ...place, issueTime: new Date(start).toISOString(), timeseries } : Catalog,
        headers,
      });
    });
    const ready = async () => p.waitForSelector('#eventRows[aria-busy=false]', { state: 'attached' });
    const tap = async (selector) => {
      await p.locator(selector).first().tap();
      await ready();
    };
    const text = (selector) => p.textContent(selector);
    const pressed = (selector) => p.getAttribute(selector, 'aria-pressed');
    await p.goto(base + '?ort=berlin&ziel=jupiter');
    await ready();
    await p.waitForSelector('#eventRows .possible');
    await ready();
    assert.equal(tiles.length, 0);
    assert.equal(await p.locator('script[src*="maplibre"]').count(), 0);
    await tap('#obsShortcut');
    await p.waitForSelector('#obsShortcut[aria-current="location"]');
    await p.waitForSelector('#obsMap .obsPin');
    await p.waitForSelector('#obsSearch:enabled');
    assert.ok(tiles.length >= 2);
    assert.equal(await p.inputValue('#obsTarget'), 'Jupiter');
    assert.match(await text('#obsHeatStatus'), /Station/);
    const scale = () => text('#obsMap .maplibregl-ctrl-scale');
    const beforeZoom = await scale();
    await tap('#obsPlus');
    await p.waitForFunction(
      (t) => document.querySelector('#obsMap .maplibregl-ctrl-scale').innerText !== t,
      beforeZoom,
    );
    await tap('#obsCenter');
    await p.locator('#obsMap canvas').press('ArrowRight');
    await p.waitForSelector('#obsHere:visible');
    await tap('#obsHere');
    assert.match(await text('#obsSite'), /^Punkt/);
    await tap('#obsCenter');
    assert.equal(await text('#obsSite'), 'Berlin');
    await tap('[data-layer=light]');
    await p.waitForSelector('#obsLegend[data-mode=light]:visible');
    assert.equal(await text('#obsGood'), 'Dunkel');
    await tap('[data-layer=off]');
    assert.ok(await p.isHidden('#obsLegend'));
    await tap('[data-layer=quality]');
    await p.waitForSelector('#obsLegend[data-mode=quality]:visible');
    await p.locator('#obsMap canvas').tap({ position: { x: 120, y: 152 } });
    await p.waitForSelector('#obsAdopt');
    assert.match(await text('#obsSite'), /^Punkt/);
    assert.equal(await p.locator('#obsMap .obsPin').count(), 3);
    await tap('#obsStay');
    const before = await text('#obsTime');
    await p.press('#obsSlider', 'ArrowRight');
    assert.notEqual(await text('#obsTime'), before);
    await tap('#obsPrev');
    assert.equal(await text('#obsTime'), before);
    await tap('#obsEdit summary');
    await p.selectOption('#obsBortle', '8');
    await ready();
    await p.fill('#edgeFrom', '0');
    await p.fill('#edgeTo', '360');
    await p.fill('#edgeAlt', '0');
    await p.selectOption('#edgeMode', 'measure');
    await tap('#obsAdd button');
    assert.equal(await text('#obsEdge'), '0°');
    assert.equal(await text('#obsLight'), 'Stark aufgehellt');
    assert.equal(await p.evaluate(() => localStorage.getItem('stern.profiles')), null);
    await tap('#obsSave');
    tiles.length = 0;
    delay = true;
    await p.reload();
    await ready();
    await p.waitForSelector('#freeSight:enabled');
    await tap('#freeSight');
    assert.equal(await pressed('#freeSight'), 'true');
    await tap('[data-light=here]');
    assert.equal(await pressed('[data-light=here]'), 'true');
    assert.ok(await p.locator('#eventRows [data-observe]').count());
    assert.equal(tiles.length, 0);
    await tap('#editSite');
    await tap('#obsReset');
    assert.equal(await pressed('#freeSight'), 'false');
    assert.equal(await pressed('[data-light=all]'), 'true');
    assert.equal(await p.evaluate(() => localStorage.getItem('stern.profiles')), '[]');
    await p.waitForSelector('#obsLoad:disabled', { state: 'attached' });
    await tap('#obsBack');
    await tap('#openObservation');
    delay = false;
    release();
    await p.waitForFunction(() => document.querySelector('#obsLoad').disabled === false);
    await tap('#obsDetail summary');
    await ready();
    assert.ok(tiles.length >= 2);
    assert.match(await text('#obsSource'), /Atlas 2025/);
    assert.match(await text('#obsPosition'), /Gelände ca. 100 m/);
    await p.selectOption('#obsTarget', 'Stars');
    assert.match(await text('#obsAlt'), /100 % frei/);
    await p.selectOption('#obsTarget', 'M44');
    assert.match(await text('#obsBearing'), /Blick/);
    assert.ok(await p.locator('#obsConditions .weatherIcon').count());
    await tap('#night');
    assert.ok(await p.locator('body.red #obsGraph').isVisible());
    await tap('#night');
    await tap('#obsSky');
    assert.ok(await p.isVisible('#obsSkyCanvas'));
    await tap('#obsSky');
    await p.selectOption('#obsTarget', 'Stars');
    await p.selectOption('#obsRadius', '10');
    await p.waitForSelector('#obsSearch:enabled');
    await tap('#obsSearch');
    await p.waitForSelector('#obsSearch:enabled');
    assert.equal(await p.locator('#obsMatches button').count(), 4);
    await p.selectOption('#obsCompare', 'best');
    await tap('#obsMatches button:nth-child(2)');
    assert.match(await text('#obsSite'), /^Punkt/);
    assert.match(await text('#forecastTitle'), /Berlin/);
    await tap('#obsStay');
    assert.equal(await text('#obsSite'), 'Berlin');
    assert.equal(await text('#obsTime'), before);
    for (const width of [320, 390, 768, 820, 830, 1024, 1440]) {
      await p.setViewportSize({ width, height: 900 });
      const size = await p.evaluate(() => {
        const box = document.querySelector('#obsPanel'),
          map = document.querySelector('#obsMap').getBoundingClientRect();
        return {
          extra: box.scrollWidth - box.clientWidth,
          width: map.width,
          height: map.height,
          total: document.documentElement.scrollWidth,
        };
      });
      assert.ok(
        size.extra < 2 && size.total <= width + 1 && size.width >= 262 && size.height >= 320,
        JSON.stringify({ width, size }),
      );
    }
    await p.emulateMedia({ media: 'print' });
    await p.evaluate(() => document.body.classList.add('obsPrinting'));
    assert.ok(await p.isVisible('#obsMap'));
    assert.ok(await p.isHidden('#special'));
    if (!gecko) {
      const pdf = await p.pdf({ format: 'A4', printBackground: true });
      const pages = pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length;
      assert.equal(pages, 1);
    }
    await p.evaluate(() => document.body.classList.remove('obsPrinting'));
    await p.emulateMedia({ media: 'screen' });
    await tap('#obsBack');
    await p.fill('#eventSearch', 'Apophis');
    await p.waitForSelector('#eventRows .futurePlan h3:has-text("Apophis")');
    await ready();
    await p.waitForSelector('#obsPanel', { state: 'hidden' });
    await tap('#eventRows .futurePlan [data-observe]');
    await p.waitForSelector('#obsPanel');
    const time = await text('#obsTime');
    assert.match(time, /2029/);
    assert.equal(await text('#obsWeather'), 'Offen');
    await p.waitForSelector('#obsLegend[data-mode=plan]:visible');
    assert.match(await text('#obsHeatStatus'), /Außerhalb der Vorhersage/);
    await tap('#obsOther summary');
    await p.fill('#obsLat', '52.53');
    await p.fill('#obsLon', '13.417834');
    await p.fill('#obsHeight', '210');
    await tap('#obsCoords button');
    assert.match(await text('#obsPosition'), /210 m Platzhöhe/);
    await tap('#obsAdopt');
    assert.equal(await text('#obsTime'), time);
    assert.match(await text('#obsSite'), /Punkt/);
    assert.match(await text('#forecastTitle'), /Punkt/);
    assert.ok(!p.url().includes('13.417834'));
    await tap('#obsBack');
    fail = true;
    await p.goto(pathToFileURL('docs/orte/berlin.html').href);
    await ready();
    await tap('#openObservation');
    await p.waitForSelector('#obsLoad:enabled', { state: 'attached' });
    await p.waitForSelector('#obsMapError:visible');
    await tap('#obsHelp summary');
    assert.match(await text('#obsLoading'), /Lichtdaten fehlen.*Geländedaten fehlen/);
    await tap('#obsEdit summary');
    await p.selectOption('#obsBortle', '2');
    assert.equal(await text('#obsLight'), 'Sehr dunkel');
    assert.deepEqual(errors, []);
    console.log(
      (gecko ? 'Firefox' : 'Chrome') +
        ' passed observation profile, facets, tiles, map, preview, adoption, mobile widths, privacy and offline file',
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
