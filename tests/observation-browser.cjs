// Test the real browser decoders with deterministic tiles. No external traffic.
const assert = require('node:assert/strict');
const { gzipSync } = require('node:zlib');
const { pathToFileURL } = require('node:url');
const { chromium, firefox } = require('playwright');
require('../docs/js/catalog');
const clouds = require('./fixtures/clouds.json');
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
// Before the observation plan, cloud cover declines from 100% to 4% in one hour.
timeseries.unshift({ ...timeseries[0], time: new Date(start - 3600000).toISOString(), N: 100 });
const issueTime = new Date(start - 2 * 3600000).toISOString();
const berlin = Catalog.find((p) => p.title === 'Berlin');
const points = [], ranges = new Map();
let offset = 0;
for (const [id, delta] of [['00011', 0], ['00012', 0.05], ['00013', -0.05]]) {
  const { lat, elevation } = berlin;
  // Simulate a zone boundary within one tile, east of the named city.
  const timezone = delta > 0 ? 'Europe/Helsinki' : berlin.timezone;
  const lon = berlin.lon + delta;
  const data = Buffer.from(JSON.stringify({
    stationId: id, name: 'Prüfpunkt ' + id, lat, lon, timezone, elevation, issueTime, timeseries,
  }));
  points.push({ id, lat, lon, elevation, issueTime, offset, length: data.length });
  ranges.set(`bytes=${offset}-${offset + data.length - 1}`, data);
  offset += data.length;
}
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
    const tile = async (size, color) =>
      Buffer.from(
        await p.evaluate(
          ({ size, color }) => {
            const c = document.createElement('canvas');
            c.width = c.height = size;
            const ctx = c.getContext('2d');
            ctx.fillStyle = color;
            ctx.fillRect(0, 0, size, size);
            return c.toDataURL().split(',')[1];
          },
          { size, color },
        ),
        'base64',
      );
    const png = await tile(256, 'rgb(128,100,0)');
    const cloudPng = await tile(512, 'white');
    const earlier = await tile(512, 'transparent');
    const cloudRequests = [];
    let cloudGate,
      holdHistoryOnly = false,
      releaseCloud,
      cloudIndex = clouds,
      offline = false,
      invalidCloud = false;
    const raw = Buffer.alloc(360001);
    raw[0] = 1;
    raw[1] = 80;
    let fail = false;
    let delay = false,
      release;
    const pending = new Promise((resolve) => (release = resolve));
    const headers = { 'Access-Control-Allow-Origin': '*' };
    const pointRequests = [];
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
      if (url === 'https://laufwetter.de/api/points/index.json')
        return r.fulfill({ json: points, headers });
      if (url === 'https://laufwetter.de/api/points/points.bin') {
        const range = r.request().headers().range;
        assert.ok(ranges.has(range));
        assert.equal(r.request().headers().referer, undefined);
        pointRequests.push(range);
        return r.fulfill({ status: 206, headers, body: ranges.get(range) });
      }
      if (url.startsWith('https://laufwetter.de/clouds/')) {
        cloudRequests.push(url);
        assert.equal(r.request().headers().referer, undefined);
        if (offline) return r.abort();
        if (url.endsWith('latest.json')) return r.fulfill({ headers, json: cloudIndex });
        if (url.includes('/1740Z/')) return r.fulfill({ headers, status: 404 });
        if (cloudGate && !(holdHistoryOnly && url.includes('/1750Z/'))) await cloudGate;
        const image = url.includes('/1750Z/') ? cloudPng : earlier;
        return r.fulfill({ headers, contentType: 'image/png', body: invalidCloud ? png : image });
      }
      const place = Catalog.find((c) => url.endsWith(c.url));
      return r.fulfill({
        json: place ? { ...place, issueTime, timeseries } : Catalog,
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
    assert.equal(pointRequests.length, 0);
    assert.equal(await p.locator('script[src*="maplibre"]').count(), 0);
    assert.deepEqual(cloudRequests, []);
    assert.equal(await p.locator('script[src$="/cloud-film.js"]').count(), 0);
    const wolken = '[data-layer=clouds]';
    const frame = (hhmm) => p.waitForSelector('#obsCloudTime[datetime*="T' + hhmm + ':00"]');
    const filmRequests = [
      'https://laufwetter.de/clouds/latest.json',
      ...['1750', '1700', '1710', '1720', '1740'].map(
        (scan) => 'https://laufwetter.de/clouds/2026-12-27/' + scan + 'Z/3/2.png',
      ),
    ];
    const playing = () => p.waitForSelector('#obsCloudPlay[aria-label="Wolkenfilm anhalten"]:enabled');
    const pauseOnLatest = async () => {
      await playing();
      await tap('#obsCloudLatest');
      await frame('17:50');
      await p.waitForSelector('#obsCloudPlay[aria-label="Wolkenfilm abspielen"]:enabled');
    };
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await tap('#obsShortcut');
    await p.waitForSelector('#obsShortcut[aria-current="location"]');
    await p.waitForSelector('#obsMap .obsPin');
    assert.deepEqual(await p.locator('.obsLayer button').allTextContents(), ['Wolken', 'Sicht', 'Licht', 'Karte']);
    assert.deepEqual(await p.locator('.obsLayer [aria-pressed=true]').allTextContents(), ['Wolken']);
    // The map starts itself even when the library's default would be a still.
    await playing();
    await p.waitForSelector('#obsCloudTime[data-interpolated]');
    assert.deepEqual(cloudRequests.slice(0, 2), filmRequests.slice(0, 2));
    assert.deepEqual(cloudRequests.slice().sort(), filmRequests.slice().sort());
    await p.emulateMedia({ reducedMotion: 'no-preference' });
    assert.ok(await p.isHidden('#obsLegend'));
    await tap('[data-layer=quality]');
    await p.waitForSelector('#obsLegend[data-mode=quality]:visible');
    await p.waitForSelector('#obsSearch:enabled');
    assert.ok(tiles.length >= 2);
    assert.equal(await p.inputValue('#obsTarget'), 'Jupiter');
    assert.match(await text('#obsHeatStatus'), /Wetter von 3 Stationen/);
    assert.equal(pointRequests.length, 3);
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
    await p.waitForFunction(() => document.getElementById('obsContext').textContent.includes('Prüfpunkt'));
    assert.match(await text('#obsContext'), /Gewichtete Vorhersage/);
    assert.equal(pointRequests.length, 3);
    await tap('#obsCenter');
    assert.equal(await text('#obsSite'), 'Berlin');
    await tap('[data-layer=light]');
    await p.waitForSelector('#obsLegend[data-mode=light]:visible');
    assert.equal(await text('#obsGood'), 'Dunkel');
    assert.equal(cloudRequests.length, filmRequests.length);
    const planned = await text('#obsTime');
    const stamp = () => p.getAttribute('#obsCloudTime', 'datetime');
    const slider = '#obsCloudSlider',
      play = '#obsCloudPlay';
    await tap(wolken);
    await pauseOnLatest();
    assert.equal(await p.locator('script[src$="/vendor/cloud-film.js"]').count(), 1);
    assert.equal(await p.getAttribute(slider, 'max'), '50');
    assert.equal(await p.getAttribute(slider, 'step'), '1');
    assert.equal(await pressed(wolken), 'true');
    assert.ok(await p.isVisible('#obsCloudCredits'));
    assert.ok(await p.isHidden('#obsLegend'));
    assert.match(await text('#obsHeatStatus'), /unvollständig.*übersprungen/);
    const ticks = () => p.locator('#obsCloudTicks span').allTextContents();
    assert.deepEqual(await ticks(), ['18:00', '18:50']);
    assert.match(await text('#obsCloudTime'), /Ortszeit.*27\.12\.2026.*18:50\sMEZ/);
    assert.match(await p.getAttribute(slider, 'aria-valuetext'), /18:50\sMEZ.*Aufnahme/);
    assert.match(await text('#obsCloudAge'), /25\sMin/);
    assert.ok(await p.isVisible('#obsCloudCompare'));
    const ringSize = () =>
      p
        .locator('#obsMap.cloudRing')
        .evaluate((el) => parseFloat(el.style.getPropertyValue('--cloud-radius')));
    const radius = await ringSize();
    assert.ok(radius > 40);
    assert.match(await text('#obsCloudPlace'), /Berlin.*Aufnahme 18:50\sMEZ/);
    assert.equal(await text('#obsCloudForecast'), '≈ 20 % · Leicht bewölkt');
    assert.equal(await text('#obsCloudObserved'), 'Viele Wolken');
    assert.equal(await text('#obsCloudVerdict'), 'Mehr Wolken als erwartet');
    assert.equal(await p.locator('#obsCloudGaps span').count(), 2);
    assert.deepEqual(cloudRequests.slice(filmRequests.length).sort(), filmRequests.slice().sort());
    // Check the rendered WebGL pixels, including removal of the white fixture.
    const cloudVisible = (expected) =>
      p.waitForFunction((white) => {
        const map = document.querySelector('#obsMap canvas');
        const ctx = document.createElement('canvas').getContext('2d');
        ctx.drawImage(map, 0, 0, 1, 1);
        return ctx.getImageData(0, 0, 1, 1).data[0] > 200 === white;
      }, expected);
    await cloudVisible(true);
    await tap('#obsNext');
    assert.notEqual(await text('#obsTime'), planned);
    assert.match(await text('#obsCloudTime'), /18:50/);
    assert.equal(await text('#obsCloudForecast'), '≈ 20 % · Leicht bewölkt');
    assert.equal(cloudRequests.length, 2 * filmRequests.length);
    await tap('#obsPrev');
    // Each computed minute is visible only briefly. Record transitions in the page
    // so the test cannot miss them between Playwright's selector polls.
    await p.evaluate(() => {
      const time = document.getElementById('obsCloudTime');
      const slider = document.getElementById('obsCloudSlider');
      window.filmLog = [];
      window.filmObserver = new MutationObserver(() => {
        filmLog.push({
          minute: new Date(time.dateTime).getUTCMinutes(),
          value: Number(slider.value),
          interpolated: time.hasAttribute('data-interpolated'),
          label: slider.getAttribute('aria-valuetext'),
          age: document.getElementById('obsCloudAge').textContent,
          comparison: document.getElementById('obsCloudPlace').textContent,
          height: document.getElementById('obsCloudPlayer').offsetHeight,
        });
      });
      filmObserver.observe(time, { attributes: true, attributeFilter: ['datetime'] });
    });
    await tap(play);
    await p.waitForFunction(() => filmLog.some((f) => f.minute === 10));
    await tap(play);
    const pausedAt = await stamp();
    assert.match(pausedAt, /T17:[012]0:00/);
    assert.equal(await p.getAttribute('#obsCloudTime', 'data-interpolated'), null);
    await p.waitForTimeout(700);
    assert.equal(await stamp(), pausedAt);
    assert.equal(await text('#obsTime'), planned);
    await cloudVisible(false);
    await tap('#obsCloudLatest');
    await frame('17:50');
    await cloudVisible(true);
    const track = await p.locator(slider).boundingBox();
    await p.locator(slider).tap({ position: { x: track.width * 0.4, y: track.height / 2 } });
    await frame('17:20');
    await p.press(slider, 'ArrowRight'); // Skip a reported gap and a failed download in one step.
    await frame('17:50');
    await p.press(slider, 'ArrowLeft');
    await frame('17:20');
    assert.equal(await p.locator('#obsCloudGaps span').count(), 2);
    await p.press(slider, 'ArrowRight');
    await frame('17:50');
    await p.press(slider, 'Home');
    await frame('17:00');
    assert.equal(await text('#obsCloudForecast'), '100 % · Bedeckt');
    assert.equal(await text('#obsCloudObserved'), 'Weitgehend frei');
    assert.equal(await text('#obsCloudVerdict'), 'Weniger Wolken als erwartet');
    await p.press(slider, 'End');
    await frame('17:50');
    const warmed = cloudRequests.length;
    await p.evaluate(() => { filmLog.length = 0; });
    await tap(play);
    await p.waitForFunction(() => filmLog.some((f) => f.minute === 50));
    const log = await p.evaluate(() => {
      filmObserver.disconnect();
      return filmLog;
    });
    assert.ok(log.some((f) => f.interpolated && f.minute < 10));
    assert.ok(log.some((f) => f.interpolated && f.minute > 10));
    assert.equal(new Set(log.map((f) => f.height)).size, 1, 'Keep the timeline stable during playback');
    for (const f of log) {
      assert.equal(f.value, f.minute);
      assert.ok(f.label.includes('18:' + String(f.minute).padStart(2, '0')));
      assert.equal(f.interpolated, f.minute % 10 !== 0);
      assert.ok(f.minute <= 20 || f.minute === 50, 'No interpolation across missing scans');
      if (f.interpolated) {
        assert.match(f.age, /Berechnetes Zwischenbild/);
        assert.match(f.label, /berechnetes Zwischenbild/);
        assert.match(f.comparison, f.minute < 10 ? /18:00/ : /18:10/);
      }
    }
    await tap(play);
    assert.equal(cloudRequests.length, warmed);
    assert.ok(!cloudRequests.some((url) => /1730Z|1800Z/.test(url)));
    await p.press(slider, 'Home');
    await frame('17:00');
    const adjacent = p.waitForResponse('**/1750Z/3/1.png');
    await tap('#obsMinus');
    await adjacent;
    await frame('17:00');
    assert.equal(await p.getAttribute(play, 'aria-label'), 'Wolkenfilm abspielen');
    assert.ok((await ringSize()) < radius);
    assert.equal(await text('#obsCloudObserved'), 'Weitgehend frei');
    await cloudVisible(false);
    await tap('#obsCenter');
    await frame('17:00');
    const original = await stamp();
    const loaded = cloudRequests.length;
    await tap('#obsMap .obsPin[aria-pressed=false]');
    assert.match(await text('#obsCloudPlace'), /^Punkt.*Aufnahme 19:00/);
    assert.deepEqual(await ticks(), ['19:00', '19:50']);
    assert.match(await text('#obsCloudTime'), /Ortszeit.*19:00/);
    assert.match(await p.getAttribute(slider, 'aria-valuetext'), /19:00/);
    assert.equal(await stamp(), original);
    await tap('#obsCenter');
    await frame('17:00');
    assert.match(await text('#obsCloudPlace'), /^Berlin.*Aufnahme 18:00/);
    assert.deepEqual(await ticks(), ['18:00', '18:50']);
    assert.equal(await stamp(), original);
    assert.equal(cloudRequests.length, loaded);
    invalidCloud = true;
    await tap(wolken);
    await p.waitForSelector('#obsHeatStatus:has-text("kein vollständiges")');
    await cloudVisible(false);
    invalidCloud = false;
    assert.ok(await p.isHidden('#obsCloudPlayer'));
    assert.ok(await p.isHidden('#obsCloudCompare'));
    assert.equal(await p.locator('#obsMap.cloudRing').count(), 0);
    cloudIndex = { ...clouds, frames: clouds.frames.slice(-2) };
    await tap('#obsCloudRetry');
    await frame('17:50');
    assert.ok(await p.isDisabled(play));
    assert.ok(await p.isDisabled(slider));
    assert.match(await text('#obsHeatStatus'), /Nur ein Bild/);
    cloudIndex = clouds;
    // The newest scan appears immediately. A manual selection made during
    // the remaining downloads takes priority over automatic playback.
    holdHistoryOnly = true;
    cloudGate = new Promise((resolve) => (releaseCloud = resolve));
    const loadingHistory = p.waitForRequest('**/1700Z/3/2.png');
    await tap(wolken);
    await loadingHistory;
    await frame('17:50');
    assert.ok(await p.isDisabled(play));
    await p.press(slider, 'Home');
    releaseCloud();
    cloudGate = null;
    holdHistoryOnly = false;
    await frame('17:00');
    await p.waitForSelector('#obsCloudPlay[aria-label="Wolkenfilm abspielen"]:enabled');
    assert.equal(await p.inputValue(slider), '0');
    cloudGate = new Promise((resolve) => (releaseCloud = resolve));
    const requested = p.waitForRequest('**/1750Z/3/2.png');
    await tap(wolken);
    await requested;
    await tap('[data-layer=off]');
    releaseCloud();
    cloudGate = null;
    assert.ok(await p.isHidden('#obsCloudPlayer'));
    assert.ok(await p.isHidden('#obsCloudCredits'));
    assert.ok(await p.isHidden('#obsCloudCompare'));
    assert.match(await text('#obsHeatStatus'), /Tippe auf die Karte/);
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
    assert.equal(await pressed(wolken), 'true');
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
          gap:
            document.querySelector('.obsNavigation').getBoundingClientRect().left -
            document.querySelector('.obsLayer').getBoundingClientRect().right,
          extra: box.scrollWidth - box.clientWidth,
          width: map.width,
          height: map.height,
          total: document.documentElement.scrollWidth,
        };
      });
      assert.ok(
        size.gap > 0 && size.extra < 2 && size.total <= width + 1 && size.width >= 262 && size.height >= 320,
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
    await tap('#nights #openClouds');
    await playing();
    assert.equal(await pressed(wolken), 'true');
    assert.equal(await text('#obsSite'), 'Berlin');
    assert.equal(await p.inputValue('#obsTarget'), 'Jupiter');
    assert.equal(await text('#obsTime'), planned);
    await tap('#obsBack');
    assert.ok(await p.isVisible('#openClouds:focus'));
    await p.fill('#eventSearch', 'Apophis');
    await p.waitForSelector('#eventRows .futurePlan h3:has-text("Apophis")');
    await ready();
    await p.waitForSelector('#obsPanel', { state: 'hidden' });
    assert.equal(await p.locator('#eventRows [data-clouds]').count(), 0);
    await tap('#eventRows .futurePlan [data-observe]');
    assert.equal(await pressed(wolken), 'true');
    await p.waitForSelector('#obsPanel');
    await playing();
    const time = await text('#obsTime');
    assert.match(time, /2029/);
    assert.equal(await text('#obsWeather'), 'Offen');
    await tap('[data-layer=quality]');
    await p.waitForSelector('#obsLegend[data-mode=plan]:visible');
    assert.match(await text('#obsHeatStatus'), /Außerhalb der Vorhersage/);
    await tap(wolken);
    await pauseOnLatest();
    assert.match(await text('#obsCloudTime'), /2026/);
    assert.equal(await text('#obsCloudForecast'), '≈ 20 % · Leicht bewölkt');
    assert.match(await text('#obsCloudPlace'), /18:50/);
    assert.equal(await text('#obsTime'), time);
    assert.equal(await text('#obsWeather'), 'Offen');
    const resume = async (minutes) => {
      await p.clock.setFixedTime(new Date(start + minutes * 60000));
      await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    };
    offline = true;
    await resume(55);
    await p.waitForSelector('#obsHeatStatus:has-text("Aktualisierung fehlgeschlagen")');
    assert.match(await text('#obsCloudAge'), /65 Min/);
    assert.ok(await p.isVisible('#obsCloudPlayer'));
    await resume(111);
    await p.waitForSelector('#obsHeatStatus:has-text("älter als zwei Stunden")');
    assert.ok(await p.isHidden('#obsCloudPlayer'));
    assert.ok(await p.isHidden('#obsCloudCompare'));
    await cloudVisible(false);
    offline = false;
    await resume(15);
    await playing();
    await p.press(slider, 'Home');
    await frame('17:00');
    const nextScan = {
      time: '2026-12-27T18:10:00Z',
      tileUrl: '/clouds/2026-12-27/1810Z/{x}/{y}.png',
      missingTiles: [],
    };
    cloudIndex = { ...clouds, latest: nextScan.time, frames: [...clouds.frames, nextScan] };
    const updated = p.waitForResponse('**/1810Z/3/2.png');
    await resume(26);
    await updated;
    await frame('17:00');
    await tap('#obsCloudLatest');
    await frame('18:10');
    assert.equal(await text('#obsTime'), time);
    await tap('[data-layer=quality]');
    await p.waitForSelector('#obsLegend[data-mode=plan]:visible');
    await tap('#obsOther summary');
    await p.fill('#obsLat', '52.53');
    await p.fill('#obsLon', '13.417834');
    await p.fill('#obsHeight', '210');
    await tap('#obsCoords button');
    assert.match(await text('#obsPosition'), /210 m Platzhöhe/);
    await tap('#obsAdopt');
    assert.equal(await pressed('[data-layer=quality]'), 'true');
    assert.equal(await text('#obsTime'), time);
    assert.match(await text('#obsSite'), /Punkt/);
    assert.match(await text('#forecastTitle'), /Punkt/);
    assert.ok(!p.url().includes('13.417834'));
    await tap('#obsBack');

    // Io eclipses Amalthea at 23:44:06 UTC, after local midnight in Berlin.
    // Cross the two-hour boundary in the open calendar, then re-render while viewing the map.
    await p.setViewportSize({ width: 320, height: 800 });
    await p.goto(base + 'orte/berlin.html');
    await tap('#mobileNav a[href="#special"]');
    await p.selectOption('#category', 'mutual');
    await ready();
    const shortcut = '#eventRows [data-clouds]';
    const count = cloudRequests.length;
    await resume(224);
    await ready();
    assert.equal(await p.locator(shortcut).count(), 0);
    await resume(225);
    await ready();
    assert.equal(await p.locator(shortcut).count(), 1);
    assert.equal(cloudRequests.length, count);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    const evening = {
      time: '2026-12-27T21:30:00Z',
      tileUrl: '/clouds/2026-12-27/2130Z/{x}/{y}.png',
      missingTiles: [],
    };
    cloudIndex = { ...clouds, latest: evening.time, frames: [evening] };
    await tap(shortcut);
    await frame('21:30');
    assert.match(await text('#obsCloudPlace'), /Berlin.*22:30/);
    assert.equal(await text('#obsCloudForecast'), '≈ 4 % · Klar');
    assert.equal(await text('#obsCloudVerdict'), 'Ähnliche Bewölkung');
    assert.equal(await pressed(wolken), 'true');
    assert.equal(await text('#obsSite'), 'Berlin');
    assert.match(await text('#obsObject'), /Io verfinstert Amalthea/);
    assert.match(await text('#obsTime'), /28\. Dez.*00:44:06/);
    await resume(226);
    await ready();
    await tap('#obsReturn');
    assert.ok(await p.isVisible(shortcut + ':focus'));
    await resume(350);
    await ready();
    assert.equal(await p.locator(shortcut).count(), 0);
    fail = true;
    await p.goto(pathToFileURL('docs/orte/berlin.html').href);
    await p.tap('#openObservation');
    await p.waitForSelector('#obsLoad:enabled', { state: 'attached' });
    await p.waitForSelector('#obsMapError:visible');
    await p.tap('#obsHelp summary');
    assert.match(await text('#obsLoading'), /Lichtdaten fehlen.*Geländedaten fehlen/);
    await p.tap('#obsEdit summary');
    await p.selectOption('#obsBortle', '2');
    assert.equal(await text('#obsLight'), 'Sehr dunkel');
    assert.deepEqual(errors, []);
    console.log(
      (gecko ? 'Firefox' : 'Chrome') +
        ' passed observation profile, facets, tiles, clouds, map, preview, adoption, mobile widths, privacy and offline file',
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
