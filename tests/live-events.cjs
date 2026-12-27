// Intercept both public catalogs and all authenticated requests. No real API key is used.
const assert = require('node:assert/strict');
const { chromium, firefox } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:8473/';
const gecko = process.env.BROWSER === 'firefox';
(async () => {
  const browser = await (gecko
    ? firefox.launch({ executablePath: process.env.FIREFOX_PATH })
    : chromium.launch({ channel: 'chrome' }));
  try {
    const p = await browser.newPage({
      viewport: { width: 1366, height: 900 },
      timezoneId: 'Europe/Berlin',
    });
    const errors = [],
      tele = [],
      astro = [];
    const key = 'test-only-placeholder';
    let refuse = false;
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(12000);
    await p.clock.setFixedTime(new Date('2026-12-27T15:00:00Z'));
    await p.route('https://laufwetter.de/**', (r) => r.abort());
    await p.route('https://www.datastro.eu/**', (r) => {
      astro.push(r.request());
      const rows = r.request().url().includes('five-millennium')
        ? [{ calendar_year: 2027, calendar_month: 'Aug', calendar_day: 2, saros_num: 136 }]
        : [
            {
              iau_name: 'Porrima',
              designation: 'HR 4825',
              ra_j2000: 190.415181,
              dec_j2000: -1.449373,
              vmag: 2.74,
            },
          ];
      return r.fulfill({ json: rows, headers: { 'Access-Control-Allow-Origin': '*' } });
    });
    await p.route('https://api.telescopius.com/**', (r) => {
      const headers = {
        'Access-Control-Allow-Origin': new URL(base).origin,
        'Access-Control-Allow-Headers': 'Authorization',
      };
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
      tele.push(r.request());
      if (refuse) return r.fulfill({ status: 403, headers, json: { error: 'invalid origin' } });
      return r.fulfill({
        headers,
        json: {
          events: [
            { type: 'PLANET_OPPOSITION', object: 'Jupiter', datetime: '2027-02-11T00:17:05.482Z' },
            {
              type: 'METEOR_SHOWER',
              id: 'quadrantids',
              datetime: '2027-01-03T18:37:17.337Z',
              radiant: { ra: 15.33, dec: 49 },
              parent_body: '2003 EH1',
            },
            {
              type: 'PLANET_OCCULTATION',
              objects: ['Moon', 'Mercury'],
              deg: 0.5,
              datetime: '2027-01-08T05:17:21.599Z',
            },
          ],
        },
      });
    });
    const ready = async () => p.waitForSelector('#eventRows[aria-busy="false"]');
    await p.goto(base + '?ort=berlin#special');
    await p.waitForSelector('#liveStatus:has-text("Saros-Nummer")');
    await ready();
    await p.click('#allEvents');
    assert.equal(astro.length, 2);
    assert.equal(tele.length, 0);
    await p.fill('#eventSearch', 'Saros 136');
    assert.match(await p.innerText('#eventRows'), /Sonnenfinsternis/);
    await p.selectOption('#eventYear', '2029');
    await p.fill('#eventSearch', 'Datastro HR4825 Mars');
    await p.waitForSelector('#eventRows h3:has-text("Mars bei Porrima")');
    assert.equal(await p.locator('#eventRows .saveEvent').count(), 2);
    const download = p.waitForEvent('download');
    await p.click('#exportEvents');
    const ics = require('node:fs')
      .readFileSync(await (await download).path(), 'utf8')
      .replace(/\r\n /g, '');
    assert.equal(ics.match(/SUMMARY:Mars bei Porrima/g).length, 2);
    assert.match(ics, /HR 4825/);
    assert.match(ics, /Datastro/);
    await p.selectOption('#eventYear', '');
    await ready();
    await p.click('#liveSettings summary');
    assert.equal(await p.innerText('#telOrigin'), new URL(base).origin);
    const connect = async () => {
      await p.fill('#telKey', key);
      await p.click('#telConnect button');
    };
    await connect();
    await p.waitForSelector('#telStatus:has-text("3 Ereignisse")');
    await ready();
    await p.fill('#eventSearch', 'Telescopius');
    assert.equal(await p.locator('#eventRows .eventRow').count(), 3);
    await p.fill('#eventSearch', '2003 EH1');
    assert.match(await p.innerText('#eventRows'), /Quadrantiden/);
    assert.equal(await p.inputValue('#telKey'), '');
    assert.equal(tele.length, 1);
    assert.equal(tele[0].headers().authorization, 'Key ' + key);
    for (const request of [...astro, ...tele]) {
      const url = new URL(request.url());
      for (const field of ['lat', 'lon', 'ort', 'elevation', 'key', 'query'])
        assert.ok(!url.searchParams.has(field));
      assert.ok(!request.url().includes(key));
      assert.equal(request.headers().referer, undefined);
    }
    assert.ok(astro.every((req) => !req.headers().authorization));
    assert.ok(
      !(await p.evaluate(
        (k) =>
          JSON.stringify([localStorage, sessionStorage, document.documentElement.outerHTML]).includes(k),
        key,
      )),
    );
    await p.selectOption('#eventYear', '2028');
    await p.waitForSelector('#telStatus:has-text("0 Ereignisse")');
    assert.deepEqual(
      tele.slice(1).map((req) => new URL(req.url()).searchParams.get('date')),
      ['2028-01-01', '2028-12-31'],
    );
    await p.selectOption('#eventYear', '');
    await ready();
    assert.equal(tele.length, 3);
    await p.click('#telRemove');
    await ready();
    await p.fill('#eventSearch', 'Telescopius');
    assert.ok(await p.isVisible('#eventRows .emptyEvents'));
    refuse = true;
    await connect();
    await p.waitForSelector('#telStatus:has-text("nicht erreichbar")');
    await ready();
    await p.fill('#eventSearch', 'Apophis');
    assert.match(await p.innerText('#eventRows'), /Apophis/);
    for (const width of [320, 390, 768, 1024]) {
      await p.setViewportSize({ width, height: 800 });
      assert.ok(
        await p.evaluate(
          () =>
            document.body.scrollWidth <= innerWidth &&
            document.getElementById('eventSidebar').scrollWidth <=
              document.getElementById('eventSidebar').clientWidth + 1,
        ),
      );
    }
    assert.equal(astro.length, 2);
    assert.deepEqual(errors, []);
    console.log(
      'Live sources passed: direct requests, local search and export eligibility, browser key, retries, disconnect, leap year and mobile layout',
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
