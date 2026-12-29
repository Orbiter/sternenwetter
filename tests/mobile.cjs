// Real touch events against the static release. No external service required.
const assert = require('node:assert/strict');
const { chromium, firefox } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:8473/';
const gecko = process.env.BROWSER === 'firefox';
(async () => {
  const browser = await (gecko
    ? firefox.launch({ executablePath: process.env.FIREFOX_PATH })
    : chromium.launch({ channel: 'chrome' }));
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: !gecko,
      timezoneId: 'Europe/Berlin',
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e));
    page.setDefaultTimeout(10000);
    await page.route('https://www.datastro.eu/**', (r) => r.abort());
    await page.route('https://laufwetter.de/**', (r) => r.abort());
    await page.clock.setFixedTime(new Date('2026-12-26T14:00:00Z'));
    await page.goto(base + '?ort=sankt_peter-ording_(nordsee)');
    await page.locator('#eventRows article').first().waitFor();
    const tap = (s) => page.locator(s).first().tap();
    const text = (s) => page.locator(s).first().innerText();
    const jump = async (id) => {
      await tap('#mobileNav a[href="#' + id + '"]');
      await page.waitForFunction(
        (id) => document.querySelector('#mobileNav [aria-current]')?.hash === '#' + id,
        id,
      );
    };
    assert.match(await page.inputValue('#town'), /Peter-Ording/);
    await tap('#town');
    assert.equal(await page.locator('#townPanel [data-place]').count(), 21);
    assert.ok(await page.isHidden('#dialog'));
    for (const [width, height] of [[320, 365], [568, 320], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(() => {
        const panel = document.getElementById('townPanel');
        const rect = panel.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight &&
          rect.top >= document.querySelector('#town').getBoundingClientRect().bottom &&
          panel.scrollWidth <= panel.clientWidth + 1;
      });
    }
    await tap('#closeLocation');
    assert.match(await page.inputValue('#town'), /Peter-Ording/);
    assert.ok(await page.evaluate(() => document.activeElement.id !== 'town'));
    assert.ok(await page.isHidden('#townPanel'));
    await jump('map');
    await tap('#mapHelp');
    assert.match(await text('#modal'), /Himmelskuppel.*Zenit.*Horizont.*Jupiter.*Osten links/s);
    assert.ok((await text('#modal')).includes(await text('#clock')));
    await tap('#close');
    // Local noon in northern Germany on the fixture date places Jupiter below the horizon.
    await page.locator('#slider').evaluate((input) => {
      input.value = '0';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await tap('#mapHelp');
    assert.match(await text('#modal'), /Jupiter steht unter dem Horizont/);
    await tap('#close');
    await tap('#expand');
    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [568, 320],
      [320, 568],
    ]) {
      await page.setViewportSize({ width, height });
      assert.ok(
        await page
          .locator('#map.expanded')
          .evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1),
      );
      assert.ok(await page.isHidden('#mobileNav'));
    }
    await tap('#mapHelp');
    await tap('#close');
    await tap('#expand');
    await jump('overview');
    await tap('#targets [data-body="Stars"]');
    await jump('map');
    await tap('#mapHelp');
    assert.match(await text('#modal'), /gerade nach oben/);
    await tap('#close');
    await jump('nights');
    const strip = page.locator('#strip');
    assert.ok(await strip.evaluate((s) => s.scrollWidth > s.clientWidth));
    if (!gecko) {
      const session = await page.context().newCDPSession(page);
      const { x, y, width } = await strip.boundingBox();
      const left = await strip.evaluate((s) => s.scrollLeft);
      const sign = left > 100 ? 1 : -1;
      const start = x + width - (sign > 0 ? 130 : 20);
      for (let i = 0; i < 7; i++) {
        await session.send('Input.dispatchTouchEvent', {
          type: i ? 'touchMove' : 'touchStart',
          touchPoints: [{ x: start + sign * 16 * i, y: y + 65 }],
        });
      }
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForFunction(
        (left) => Math.abs(document.querySelector('#strip').scrollLeft - left) > 40,
        left,
      );
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const old = await text('#clock');
    const cell = await strip.evaluate((s) => {
      const min = s.querySelector('.day').getBoundingClientRect().right;
      const max = s.getBoundingClientRect().right;
      return [...s.querySelectorAll('.active .cell:not([aria-current])')].find((e) => {
        const b = e.getBoundingClientRect();
        return b.left > min && b.right < max;
      }).dataset.time;
    });
    await tap('.cell[data-time="' + cell + '"]');
    assert.notEqual(await text('#clock'), old);
    assert.equal(await page.getAttribute('.cell[aria-current]', 'data-time'), cell);
    await jump('special');
    await tap('[data-pick="Apophis"]');
    assert.match(await text('#eventRows'), /Apophis/);
    assert.equal(await page.locator('dialog[open]').count(), 0);
    for (const id of ['timeRange', 'altRange', 'azSectors'])
      assert.ok(await page.isVisible('#eventSidebar #' + id));
    await page.locator('#timeRange').scrollIntoViewIfNeeded();
    const rail = await page.locator('#timeRange').boundingBox();
    for (const hour of [6.5, 18])
      await page.touchscreen.tap(rail.x + 22 + ((rail.width - 44) * hour) / 24, rail.y + 23);
    const arc = await page.locator('#altRange').boundingBox();
    await page.touchscreen.tap(
      arc.x + arc.width * (0.15 + 0.7 * Math.cos(Math.PI / 6)),
      arc.y + arc.height / 2,
    );
    for (const dir of ['Norden', 'Nordost', 'Osten', 'Südost'])
      await tap('#azSectors [aria-label="' + dir + '"]');
    assert.equal(await text('#timeReadout'), '18:30 – 06:00⁺¹');
    assert.equal(await text('#altReadout'), '30° – 90°');
    assert.equal(await text('#azReadout'), 'N · NO · O · SO');
    const mapTime = await text('#clock');
    await page.locator('#timeRange button').first().press('ArrowRight');
    assert.match(await text('#timeReadout'), /18:45/);
    assert.equal(await text('#clock'), mapTime);
    await page.locator('#timeRange button').first().press('ArrowLeft');
    assert.equal(await page.locator('dialog[open]').count(), 0);
    // Apophis is not at least 30 degrees high in the selected eastern sectors here.
    await page.waitForSelector('#eventRows .emptyEvents');
    assert.ok(await page.isDisabled('#exportEvents'));
    assert.equal(await text('#eventJumpCount'), '0 Treffer');
    await tap('a[href="#eventResults"]');
    assert.ok((await page.locator('#eventResults').boundingBox()).y < 20);
    await tap('#eventResults a[href="#special"]');
    assert.ok((await page.locator('#special > .calendarHeading').boundingBox()).y < 32);
    assert.equal(await page.locator('#eventSidebar #eventTitle').count(), 0);
    await tap('#clearObservation');
    assert.equal(await text('#azReadout'), 'Alle Richtungen');
    assert.equal(await text('#timeReadout'), '12:00 – 12:00⁺¹');
    assert.equal(await text('#altReadout'), '0° – 90°');
    await page.waitForSelector('#eventRows .eventRow');
    assert.match(await text('#eventRows'), /Apophis/);
    for (const width of [320, 360, 375, 390, 430, 540, 601, 760, 761, 768, 820, 930, 1024, 1440]) {
      await page.setViewportSize({ width, height: 820 });
      await page.waitForFunction(() => {
        const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
        const active = rect('.cell[aria-current]');
        return active.left >= rect('#strip .day').right - 1 && active.right <= rect('#strip').right + 1;
      });
      const overflow = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            'body,.bar,#targets,.map,.panel,#eventSidebar,#eventFilters,#eventResults,.eventRow,.scrub',
          ),
        ]
          .filter((e) => e.scrollWidth > e.clientWidth + 2)
          .map((e) => e.id || e.className || e.tagName),
      );
      assert.deepEqual(overflow, [], String(width));
      assert.ok(await page.locator('#eventSidebar').evaluate((sidebar) =>
        sidebar.scrollHeight <= sidebar.clientHeight + 1 && getComputedStyle(sidebar).overflowY === 'visible'
      ), 'calendar filters should scroll with the page at ' + width);
      const title = await page.locator('#eventTitle').boundingBox();
      const side = await page.locator('#eventSidebar').boundingBox();
      const results = await page.locator('#eventResults').boundingBox();
      assert.ok(title.y + title.height <= Math.min(side.y, results.y), 'calendar heading above both columns at ' + width);
      if (width > 760) assert.ok(side.x + side.width < results.x);
      else assert.ok(side.y + side.height < results.y);
    }
    // At desktop width the lower filters scroll with the page, past the first result.
    const pick = page.locator('#eventPicks [data-pick="Apophis"]');
    await pick.evaluate((button) => button.scrollIntoView({ block: 'center', behavior: 'instant' }));
    assert.ok((await page.locator('#eventSidebar').boundingBox()).y < 0);
    await pick.tap();
    await page.waitForFunction(() => document.getElementById('eventResults').getBoundingClientRect().top >= 0);
    assert.deepEqual(errors, []);
    console.log(
      (gecko ? 'Firefox' : 'Chrome') +
        ' passed touch navigation, map help, rotation, hour and event selection, responsive layouts',
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
