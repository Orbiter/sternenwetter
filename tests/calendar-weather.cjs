// Fixed forecast with all three ratings. No external service required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium, firefox } = require('playwright');
require('../docs/js/catalog');
const base = process.argv[2] || 'http://127.0.0.1:8473/';
const gecko = process.env.BROWSER === 'firefox';
const start = Date.parse('2026-12-27T15:00:00Z');
const timeseries = Array.from({ length: 240 }, (_, i) => ({
  time: new Date(start + i * 3600000).toISOString(),
  N: [0, 0, 10, 40, 45, 65, 90, 90, 55, 0][i % 10],
  RR1c: i % 10 === 6 ? 1 : 0,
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
      isMobile: !gecko,
      hasTouch: true,
      timezoneId: 'America/New_York',
    });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e));
    p.setDefaultTimeout(12000);
    await p.clock.setFixedTime(new Date(start + 900000));
    await p.route('https://www.datastro.eu/**', (r) => r.abort());
    await p.route('https://laufwetter.de/**', (r) => {
      const place = Catalog.find((c) => r.request().url().endsWith(c.url));
      return r.fulfill({
        json: place ? { ...place, issueTime: new Date(start).toISOString(), timeseries } : Catalog,
        headers: { 'Access-Control-Allow-Origin': '*' },
      });
    });
    const ready = () => p.waitForSelector('#eventRows[aria-busy=false]', { state: 'attached' });
    const tap = async (selector) => {
      await p.locator(selector).first().tap();
      await ready();
    };
    const count = async (selector) => Number(await p.innerText(selector + ' b'));
    const articles = p.locator('#eventRows article');
    const rated = p.locator('#eventRows article:not(.futurePlan)');
    const future = p.locator('#eventRows .futurePlan');
    const active = (selector) => p.getAttribute(selector, 'aria-pressed');
    await p.goto(base + '?ort=berlin#special');
    await p.waitForSelector('#liveStatus:has-text("Datastro")');
    await p.waitForSelector('#eventRows .possible');
    await ready();
    assert.equal(await active('#onlyWeather'), 'true');
    assert.equal(await active('[data-sky-choice=gaps]'), 'true');
    assert.match(await p.innerText('#forecastTitle'), /Berlin/);
    assert.match(await p.innerText('#eventWeather'), /^Prognose bis .*15:00 Uhr \(/);
    assert.match(await p.innerText('#nextWeather'), /Heute um 17:30/);
    const good = await count('[data-grade=good]'),
      marginal = await count('[data-grade=marginal]'),
      bad = await count('[data-grade=bad]');
    assert.ok(good > 0 && marginal > 0 && bad > 0);
    assert.equal(await count('#onlyWeather'), good + marginal);
    assert.equal(await rated.count(), good + marginal);
    assert.equal(await p.locator('.eventHours [aria-current=true]').count(), good + marginal);
    assert.equal(await articles.first().locator('.eventHours button').count(), 7);
    assert.equal(await articles.count(), 18);
    assert.equal(await future.count(), 18 - good - marginal);
    assert.equal(await p.locator('.planHeading').count(), 1);
    assert.equal(await future.locator('.eventHours, [data-quality]').count(), 0);
    assert.match(await p.innerText('#laterPlans'), /Termine ohne Wetterprognose/);
    await tap('#laterPlans');
    assert.equal(await future.count(), 18);
    assert.equal(await rated.count(), 0);
    assert.equal(await active('#laterPlans'), 'true');
    assert.equal(await p.isVisible('#nextWeather'), false);
    await tap('#laterPlans');
    assert.equal(await active('#onlyWeather'), 'true');
    assert.match(await articles.first().innerText(), /Wetterfenster · 17:30–17:45/);
    await tap('.eventHours [aria-current=true]');
    assert.match(
      await p.locator('.eventHours output').first().innerText(),
      /17:00 Uhr · Gute Bedingungen · Klar/,
    );
    await tap('.eventHours [aria-current=true]');
    assert.ok(await p.locator('.eventHours output').first().isHidden());
    await tap('[data-grade=marginal]');
    assert.equal(await rated.count(), marginal);
    assert.equal(await p.locator('.eventForecast[data-quality=marginal]').count(), marginal);
    await tap('[data-grade=marginal]');
    assert.equal(await rated.count(), good + marginal);
    await tap('[data-grade=bad]');
    assert.equal(await rated.count(), bad);
    assert.equal(await p.locator('.eventRow.unsuitable').count(), bad);
    assert.ok(await p.isDisabled('#exportEvents'));
    await tap('[data-sky-choice=any]');
    assert.equal(await rated.count(), good + marginal + bad);
    const downloaded = p.waitForEvent('download');
    await p.click('#exportEvents');
    const file = fs.readFileSync(await (await downloaded).path(), 'utf8');
    assert.equal(file.match(/BEGIN:VEVENT/g).length, good + marginal);
    assert.match(file, /DTSTART:20261227T163000Z\r\nDTEND:20261227T164500Z/);
    await tap('[data-sky-choice=clear]');
    const strict = await rated.count();
    assert.ok(strict > 0 && strict <= good);
    assert.equal(await p.locator('.eventForecast[data-quality=good] .clear').count(), strict);
    await tap('[data-grade=bad]');
    await tap('[data-grade=bad]');
    assert.equal(await active('[data-sky-choice=clear]'), 'true');
    assert.equal(await rated.count(), strict);
    for (const width of [320, 390, 768, 1024, 1440]) {
      await p.setViewportSize({ width, height: 800 });
      assert.ok(
        await p.evaluate(
          () =>
            document.body.scrollWidth <= innerWidth &&
            ['eventSidebar', 'eventResults'].every((id) => {
              const el = document.getElementById(id);
              return el.scrollWidth <= el.clientWidth + 1;
            }),
        ),
        'overflow at ' + width,
      );
    }
    await p.fill('#eventSearch', 'Apophis');
    await ready();
    assert.equal(await rated.count(), 0);
    assert.equal(await future.count(), 1);
    assert.match(
      await future.first().innerText(),
      /Apophis.*Astronomische Planungszeit 23:14 Uhr.*außerhalb der Wetterprognose/s,
    );
    assert.ok(await p.isHidden('#weatherGrades'));
    assert.equal(await count('#onlyWeather'), 0);
    assert.match(await p.innerText('#weatherNotice'), /astronomisch berechnet/);
    assert.doesNotMatch(await p.innerText('#weatherNotice'), /Wolkenlücken|ungünstig/);
    const planFile = p.waitForEvent('download');
    await p.click('#exportEvents');
    const plan = fs.readFileSync(await (await planFile).path(), 'utf8').replace(/\r\n /g, '');
    assert.match(plan, /Apophis/);
    assert.match(plan, /außerhalb der Wetterprognose/);
    assert.doesNotMatch(plan, /Empfohlen/);
    await tap('#onlyLocal');
    assert.match(await p.innerText('#eventRows'), /Planungszeit.*außerhalb der Wetterprognose/s);
    assert.equal(await p.locator('#eventRows .eventHours').count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      (gecko ? 'Firefox' : 'Chrome') +
        ' passed weather modes, ratings, touch chart, strict sky, forecast horizon, local times, export and responsive layouts',
    );
  } finally {
    await browser.close();
  }
})();
