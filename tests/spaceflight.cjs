// Fixed samples exercise the four opt-in browser feeds without consuming LL2 quota.
const assert = require('node:assert/strict');
const { chromium, firefox } = require('playwright');
const gecko = process.env.BROWSER === 'firefox';
const base = process.argv[2] || 'http://127.0.0.1:8473/';
const launch = {
  id: 'iride',
  net: '2026-12-28T09:44:25Z',
  net_precision: { abbrev: 'SEC' },
  status: { id: 1 },
  name: 'Vega-C | IRIDE 1',
  vid_urls: [
    { publisher: 'Invalid', url: 'https://youtube.com.example.org/test' },
    { publisher: 'Invalid', url: 'javascript:alert(1)' },
    { publisher: 'NASASpaceflight', url: 'https://youtu.be/second', start_time: '2026-12-15T12:20:00Z' },
    {
      publisher: 'ESA',
      type: { name: 'Official Webcast' },
      url: 'https://www.youtube.com/watch?v=test',
      start_time: '2026-12-28T09:25:00Z',
    },
  ],
};
const launches = {
  results: [
    launch,
    { ...launch, id: 'old', name: 'Old', net: '2026-12-26T09:44:25Z' },
    { ...launch, id: 'tbd', name: 'TBD', net_precision: { abbrev: 'M' } },
    { ...launch, id: 'cancelled', name: 'Cancelled', status: { id: 5 } },
    {
      ...launch,
      id: 'delay',
      name: 'Starlink',
      status: { id: 2 },
      net: '2026-12-30T00:00:00Z',
      net_precision: { abbrev: 'HR' },
      vid_urls: [],
    },
  ],
};
const missions = {
  results: [
    {
      id: 1,
      name: 'Lucy',
      date: '2027-01-03T00:00:00Z',
      date_precision: { abbrev: 'DAY' },
      type: { name: 'Flyby' },
      info_urls: [{ url: 'https://science.nasa.gov/mission/lucy/' }],
    },
    { id: 2, name: 'No precision', date: '2027-01-04T00:00:00Z' },
  ],
};
const everyday = {
  next: '<div id="ea26-next" data-mode="launch"><span class="lw-m">IRIDE 1</span><b data-ea26-countdown="1798451065"></b></div>',
};
const virtual = {
  content: {
    rendered: `
  <ul class="vth-events">
    <li class="vth-ev"><span class="vth-ev-date">31 Dec. 2026</span><a href="https://www.virtualtelescope.eu/watch/">Silvester &amp; Sterne<img src="/injected" onerror="alert(1)"></a><span class="vth-ev-meta">23:30 UTC · online · free</span></li>
    <li class="vth-ev"><span class="vth-ev-date">31 Dec. 2026</span><a href="https://bad.example/">Fake</a><span class="vth-ev-meta">23:40 UTC · online · free</span></li>
    <li class="vth-ev"><span class="vth-ev-date">30 Feb. 2027</span><a href="https://www.virtualtelescope.eu/day/">Bad date</a><span class="vth-ev-meta">20:00 UTC · online · free</span></li>
  </ul>`,
  },
};
(async () => {
  const browser = await (gecko
    ? firefox.launch({ executablePath: process.env.FIREFOX_PATH })
    : chromium.launch({ channel: 'chrome' }));
  try {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: !gecko,
      hasTouch: true,
      timezoneId: 'America/New_York',
    });
    const errors = [],
      requests = [];
    p.on('pageerror', (err) => errors.push(err));
    p.setDefaultTimeout(15000);
    await p.clock.setFixedTime(new Date('2026-12-27T21:00:00Z'));
    await p.route('https://www.datastro.eu/**', (r) => r.abort());
    await p.route('https://laufwetter.de/**', (r) => r.abort());
    await p.route('**/injected', (r) => {
      errors.push('executed remote HTML');
      return r.abort();
    });
    const feeds = [
      ['ll.thespacedevs.com/2.3.0/launches', launches],
      ['ll.thespacedevs.com/2.3.0/events', missions],
      ['everydayastronaut.com', everyday],
      ['www.virtualtelescope.eu', virtual],
    ];
    let failed = new Set([virtual]);
    for (const [prefix, json] of feeds) {
      await p.route('https://' + prefix + '/**', (r) => {
        requests.push(prefix);
        if (/berlin|ort=|suche=/i.test(r.request().url())) errors.push(r.request().url());
        return r.fulfill({
          json,
          status: failed.has(json) ? 503 : 200,
          headers: { 'Access-Control-Allow-Origin': '*' },
        });
      });
    }
    const ready = () => p.waitForSelector('#eventRows[aria-busy=false]', { state: 'attached' });
    await p.goto(base + '?ort=berlin');
    await ready();
    assert.deepEqual(requests, []);
    await p.tap('#targetMore');
    await p.tap('[data-category="space"]');
    await p.waitForSelector('#spaceRetry');
    assert.match(await p.innerText('#spaceStatus'), /Virtual Telescope/);
    assert.equal(await p.innerText('#eventTotal'), '3 Termine');
    assert.equal(requests.length, 4);
    for (const id of [
      'weatherOverview',
      'liveSettings',
      'exportEvents',
      'weatherModes',
      'azSectors',
      'eventMethod',
    ])
      assert.ok(await p.isHidden('#' + id), id);
    failed.clear();
    await p.tap('#spaceRetry');
    await p.waitForSelector('#spaceStatus:has-text("Abruf um")');
    assert.equal(await p.innerText('#eventTotal'), '4 Termine');
    assert.deepEqual(requests.slice(4), ['www.virtualtelescope.eu']);
    const rows = p.locator('#eventRows article');
    assert.deepEqual(await rows.locator('h3').allTextContents(), [
      'Vega-C | IRIDE 1',
      'Starlink',
      'Silvester & Sterne',
      'Lucy',
    ]);
    assert.match(
      await rows.first().innerText(),
      /10:44 Uhr.*ESA ab 10:25 Uhr.*Begleitung.*NASASpaceflight.*The Space Devs.*Everyday Astronaut/s,
    );
    assert.doesNotMatch(await rows.first().innerText(), /Invalid|13:20/);
    assert.equal(await rows.first().locator('.spaceLinks a').count(), 2);
    assert.match(await rows.nth(1).innerText(), /ca. 01:00 Uhr · unbestätigt/);
    assert.match(await rows.nth(2).innerText(), /2027.*Online-Beobachtung · 00:30 Uhr/s);
    assert.match(await rows.last().innerText(), /Vorbeiflug · Datum in UTC · Uhrzeit offen/);
    assert.equal(
      await rows.last().locator('.spaceLinks a').getAttribute('href'),
      'https://science.nasa.gov/mission/lucy/',
    );
    await p.tap('#spaceInfo summary');
    assert.equal(await p.locator('#spaceSources a[data-feed]').count(), 4);
    assert.equal(
      await p.locator('#spaceSources a').count(),
      require('../events/sources.json').filter((s) => s.space).length,
    );
    assert.equal(await p.locator('#spaceSources h4').count(), 3);
    for (const width of [320, 390, 768, 1366]) {
      await p.setViewportSize({ width, height: 844 });
      assert.ok(
        await p.locator('#eventResults').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        String(width),
      );
    }
    await p.fill('#eventSearch', 'Livestream');
    assert.deepEqual(await rows.locator('h3').allTextContents(), [
      'Vega-C | IRIDE 1',
      'Silvester & Sterne',
    ]);
    await p.fill('#eventSearch', 'NASASpaceflight');
    assert.equal(await rows.count(), 1);
    await p.fill('#eventSearch', '');
    await p.selectOption('#eventYear', '2027');
    assert.equal(await rows.count(), 2);
    await p.selectOption('#eventMonth', '1');
    assert.equal(await rows.count(), 2);
    await p.fill('#eventSearch', 'lucy');
    assert.equal(await rows.count(), 1);
    await p.fill('#eventSearch', '');
    await p.selectOption('#eventYear', '');
    await p.selectOption('#eventMonth', '');
    await p.selectOption('#category', 'comet');
    await ready();
    assert.ok(await p.isVisible('#weatherOverview'));
    assert.ok(await p.isHidden('#spaceInfo'));
    await p.waitForSelector('#eventRows h3:has-text("Komet")');
    await p.selectOption('#category', 'space');
    assert.equal(await rows.count(), 4);
    assert.equal(requests.length, 5);
    // If LL2 goes offline, keep the broadcaster's independent next-launch tile.
    failed = new Set([launches, missions]);
    await p.clock.setFixedTime(new Date('2026-12-27T21:21:00Z'));
    await p.fill('#eventSearch', 'Iride');
    await p.waitForSelector('#spaceRetry');
    assert.equal(await rows.count(), 1);
    assert.match(await rows.first().innerText(), /IRIDE 1.*unbestätigt.*Everyday Astronaut/s);
    assert.equal(requests.length, 9);
    assert.deepEqual(errors, []);
    console.log(
      (gecko ? 'Firefox' : 'Chrome') +
        ' passed on-demand spaceflight, deduplication, safe stream links, local dates, search, outages and cache',
    );
  } finally {
    await browser.close();
  }
})();
