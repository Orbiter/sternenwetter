// Exercise the picker with a real archived orbit and deterministic browser responses.
const assert = require('node:assert/strict');
const { chromium, firefox } = require('playwright');
const gecko = process.env.BROWSER === 'firefox';
const base = process.argv[2] || 'http://127.0.0.1:8473/';
const orbit = require('./iss.json');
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
    let offline = false;
    await p.route('https://celestrak.org/**', (r) => {
      requests.push(r.request().url());
      return offline
        ? r.abort()
        : r.fulfill({ json: orbit, headers: { 'Access-Control-Allow-Origin': '*' } });
    });
    const ready = () => p.waitForSelector('#eventRows[aria-busy=false]', { state: 'attached' });
    const tap = (selector) => p.locator(selector).first().tap();
    const open = async (kind, title) => {
      await tap('[data-category="' + kind + '"]');
      await ready();
      assert.equal(await p.inputValue('#category'), kind);
      assert.equal(await p.inputValue('#eventSearch'), '');
      assert.equal(await p.inputValue('#eventYear'), '');
      await p.waitForSelector('#eventRows h3:has-text("' + title + '")');
      assert.ok(await p.isHidden('#otherTargets'));
      assert.ok((await p.locator('#eventResults').boundingBox()).y < 24);
      await tap('#targetContext a');
    };
    await p.goto(base + '?ort=berlin');
    await ready();
    for (const width of [320, 360, 366, 375, 390, 430, 768, 1024, 1440]) {
      await p.setViewportSize({ width, height: 820 });
      const bad = await p
        .locator('#targetPicker, #eventTargets, #eventTargets button')
        .evaluateAll((nodes) =>
          nodes
            .filter((el) => el.scrollWidth > el.clientWidth + 1 || !el.innerText.trim())
            .map((el) => el.id || el.dataset.category),
        );
      assert.deepEqual(bad, [], String(width));
    }
    await p.setViewportSize({ width: 390, height: 844 });
    await tap('#targetMore');
    assert.ok(await p.isVisible('#otherTargets'));
    await p.keyboard.press('Escape');
    assert.ok(await p.isHidden('#otherTargets'));
    await tap('#targetMore');
    await open('solar', 'Sonnenfinsternis');
    await open('lunar', 'Mondfinsternis');
    assert.equal(await p.locator('#eventRows h3:has-text("Sonnenfinsternis")').count(), 0);
    await open('meteor,trail', 'Quadrantiden');
    await open('comet', 'Komet');
    assert.deepEqual(requests, []);
    await open('iss', 'Internationale Raumstation');
    assert.equal(await p.locator('#eventRows article').count(), 4);
    assert.match(await p.innerText('#eventRows'), /05:08:20 Uhr.*Bahn am Himmel/s);
    assert.match(await p.innerText('#issStatus'), /Beleuchtete Überflüge/);
    await p.reload();
    await ready();
    await open('iss', 'Internationale Raumstation');
    assert.deepEqual(requests, ['https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=JSON']);
    await p.evaluate(() => localStorage.removeItem('stern.iss-orbit'));
    offline = true;
    await p.goto(base + '?ort=berlin&ereignis=ISS#special');
    await p.waitForSelector('#issRetry');
    assert.match(await p.innerText('#issStatus'), /Keine aktuellen ISS-Bahndaten/);
    assert.equal(await p.locator('#eventRows article').count(), 0);
    offline = false;
    await tap('#issRetry');
    await p.waitForSelector('#eventRows h3:has-text("Internationale Raumstation")');
    await tap('#targetContext a');
    await tap('#targets [data-body=Moon]');
    assert.equal(await p.getAttribute('#targets [data-body=Moon]', 'aria-pressed'), 'true');
    assert.deepEqual(errors, []);
    console.log(
      (gecko ? 'Firefox' : 'Chrome') +
        ' passed compact targets, event navigation, ISS passes, cache and retry',
    );
  } finally {
    await browser.close();
  }
})();
