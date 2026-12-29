// Test an unchanged static release across real deadlines. All network traffic is intercepted.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { execFileSync } = require('node:child_process');
require('../docs/js/catalog');
const { events } = require('../events/published.json');
const [solar, meteor, next] = events;
const origin = 'https://example.test/sternenwetter/';
const ms = Date.parse;
const end = (record) => ms(record.windows.at(-1).endsAt);
const start = ms('2027-01-03T10:00:00Z');
const near = ms('2027-08-02T06:00:00Z');
const errors = [];

async function run(browser, dir) {
  async function open(file, now, options = {}) {
    const p = await browser.newPage({
      viewport: { width: options.width || 390, height: 844 },
      timezoneId: 'America/New_York', javaScriptEnabled: !options.static,
    });
    p.setDefaultTimeout(7500);
    p.on('pageerror', (err) => errors.push(err));
    await p.route('**/*', (r) => {
      const url = r.request().url();
      if (url.startsWith('file:')) return r.continue();
      if (url.startsWith(origin)) {
        const name = url.slice(origin.length).split('?')[0];
        if (options.review && name === 'js/event-pages.js') {
          const script = fs.readFileSync(path.join(dir, name), 'utf8');
          return r.fulfill({ contentType: 'text/javascript', body: script +
            `EventPages["${solar.catalogIds[0]}"].reviewAt = "${new Date(options.review).toISOString()}";` });
        }
        return r.fulfill({ path: path.join(dir, name) });
      }
      if (url.startsWith('https://laufwetter.de/api/')) {
        const place = Catalog.find((c) => url.endsWith(c.url));
        const timeseries = Array.from({ length: 20 }, (_, i) => ({
          time: new Date(near + i * 3600000).toISOString(), RR1c: 0, N: place?.title === 'Hamburg' ? 100 : 5,
        }));
        return r.fulfill({
          json: place ? { ...place, issueTime: new Date(near).toISOString(), timeseries } : Catalog,
          headers: { 'Access-Control-Allow-Origin': '*' },
        });
      }
      return r.abort();
    });
    if (options.timer) {
      await p.clock.install({ time: new Date(now - 60000) });
      await p.clock.pauseAt(new Date(now));
    } else await p.clock.setFixedTime(new Date(now));
    if (options.delayed) await p.addInitScript(() => {
      // Simulate a provider ignoring cancellation. Completion must not restore a retired plan.
      const original = window.fetch;
      window.fetch = async (...args) => {
        const response = await original(...args);
        if (String(args[0]).endsWith('Berlin.json'))
          await new Promise((resolve) => { window.completeStation = resolve; });
        return response;
      };
    });
    const base = options.disk ? pathToFileURL(dir + path.sep).href : origin;
    await p.goto(base + file);
    return p;
  }
  async function resume(p, now) {
    await p.clock.setFixedTime(new Date(now));
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  }
  const state = (p) => p.getAttribute('body', 'data-state');
  async function retired(p, expected = 'archived') {
    assert.equal(await state(p), expected);
    assert.equal(await p.getAttribute('meta[name=robots]', 'content'), 'noindex');
    assert.equal(await p.locator('#eventPlan, #planMap, #savePlan, .comparison, .times, .eventForecast').count(), 0);
    assert.ok(await p.isVisible('.sources'));
  }

  const local = await open(next.path + '?ort=berlin', start, { disk: true, width: 320 });
  assert.equal(await local.inputValue('#planStation'), 'berlin');
  assert.match(await local.innerText('#planResult'), /2028.*außerhalb/s);
  await local.focus('#planStation');
  await local.keyboard.type('Wien');
  assert.equal(await local.inputValue('#planStation'), 'wien');
  assert.ok(await local.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const map = new URL(await local.getAttribute('#planMap', 'href'));
  assert.equal(map.searchParams.get('ort'), 'wien');
  assert.equal(map.searchParams.get('termin'), next.id);
  assert.equal(map.protocol, 'file:');
  await local.focus('#savePlan');
  await local.keyboard.press('Enter');
  const google = new URL(await local.getAttribute('#googleCalendar', 'href'));
  assert.equal(google.searchParams.get('action'), 'TEMPLATE');
  assert.match(google.searchParams.get('text'), /Perseiden · Wien/);
  assert.match(google.searchParams.get('dates'), /^202808/);
  const download = local.waitForEvent('download');
  await local.click('#downloadIcs');
  const text = fs.readFileSync(await (await download).path(), 'utf8');
  assert.ok(text.includes('UID:' + next.id + '@sternenwetter'));
  assert.match(text, /SUMMARY:Perseiden · Wien/);
  assert.match(text, /DTSTART:202808/);
  await local.close();

  const missing = await open(solar.path + '?ort=unbekannt', start);
  await missing.getByText('Der geteilte Ort ist nicht verfügbar.', { exact: false }).waitFor();
  assert.ok(await missing.isHidden('#planMap'));
  assert.ok(await missing.isHidden('#savePlan'));
  await missing.selectOption('#planStation', 'berlin');
  assert.ok(await missing.isVisible('#savePlan'));
  await missing.evaluate(() => {
    const place = Catalog.find((p) => Places.id(p) === 'berlin');
    Places.save('profiles', [{ place, prefs: { sectors: [{ from: 0, to: 360, alt: 90 }] } }]);
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  });
  assert.match(await missing.innerText('#planResult'), /Horizont verdeckt/);
  assert.ok(await missing.isHidden('#savePlan'));
  await missing.selectOption('#planStation', 'hamburg');
  assert.ok(await missing.isVisible('#savePlan'));
  await missing.close();

  const route = await open(next.path + '?ort=berlin', start, { width: 1180 });
  assert.equal(await route.getAttribute('#planMap', 'href'), origin + 'index.html?ort=berlin&termin=' + next.id + '#obsPanel');
  await route.click('#planMap');
  await route.waitForSelector('#obsPanel');
  assert.match(await route.innerText('#obsPanel'), /Perseiden.*2028.*Berlin/s);
  await resume(route, end(next));
  assert.ok(await route.isHidden('#obsPanel'));
  await route.close();

  const forecast = await open(solar.path + '?ort=berlin', near);
  await forecast.waitForSelector('#planResult [data-quality=good]');
  await forecast.click('.eventHours button[aria-current]');
  assert.match(await forecast.innerText('.eventHours output'), /Uhr/);
  await forecast.selectOption('#planStation', 'hamburg');
  await forecast.waitForSelector('.eventForecast[data-quality=bad]');
  assert.ok(await forecast.isHidden('#savePlan'));
  await forecast.selectOption('#planStation', 'berlin');
  await forecast.waitForSelector('#savePlan');
  const saved = [];
  forecast.on('download', (d) => saved.push(d));
  await forecast.clock.setFixedTime(new Date(end(solar)));
  // No timer or visibility event has run. The click itself must refuse the stale export.
  await forecast.click('#savePlan');
  await retired(forecast);
  assert.equal(saved.length, 0);
  await forecast.close();

  const running = await open(solar.path, end(solar) - 1000, { timer: true });
  assert.equal(await state(running), 'ongoing');
  await running.clock.fastForward(999);
  assert.equal(await state(running), 'ongoing');
  await running.clock.fastForward(1);
  await retired(running);
  assert.match(await running.innerText('h1'), /Sonnenfinsternis 2027/);
  await running.close();

  const pending = await open(solar.path + '?ort=berlin', near, { delayed: true, review: near + 60000 });
  await pending.waitForFunction(() => !!window.completeStation);
  await resume(pending, near + 60000);
  await retired(pending, 'unconfirmed');
  await pending.evaluate(() => window.completeStation());
  await pending.waitForTimeout(100);
  await retired(pending, 'unconfirmed');
  await resume(pending, end(solar));
  await retired(pending);
  await pending.close();

  const changed = await open(solar.path + '?ort=berlin', near, { delayed: true });
  await changed.waitForFunction(() => !!window.completeStation);
  await changed.selectOption('#planStation', 'hamburg');
  await changed.waitForSelector('.eventForecast[data-quality=bad]');
  await changed.evaluate(() => window.completeStation());
  await changed.waitForTimeout(100);
  assert.equal(await changed.inputValue('#planStation'), 'hamburg');
  assert.ok(await changed.isHidden('#savePlan'));
  await changed.close();

  const gap = await open(meteor.path, ms(meteor.windows[0].endsAt) - 1000, { timer: true });
  assert.equal(await gap.locator('.times li').count(), 2);
  await gap.clock.fastForward(1000);
  assert.equal(await state(gap), 'upcoming');
  assert.equal(await gap.locator('.times li').count(), 1);
  assert.equal(await gap.locator('thead th').count(), 2);
  await gap.close();

  const follow = await open(meteor.path, end(meteor));
  await retired(follow);
  assert.equal(await follow.locator('.content .action').evaluate((a) => a.href), origin + next.path);
  await resume(follow, end(next));
  assert.equal(await follow.locator('.content .action').evaluate((a) => a.href), origin + 'index.html#special');
  await follow.close();

  for (const file of ['ereignisse/2027/08/index.html', 'ereignisse/2027/index.html', 'ereignisse/index.html']) {
    const overview = await open(file, start);
    await resume(overview, end(solar));
    const members = events.filter((e) => e.path.startsWith(path.posix.dirname(file) + '/'));
    assert.equal(await overview.locator('.entry[data-state=archived]').count(),
      members.filter((e) => end(e) <= end(solar)).length);
    assert.equal(await state(overview), 'current');
    await resume(overview, Math.max(...members.map(end)));
    assert.equal(await state(overview), 'archived');
    assert.equal(await overview.getAttribute('meta[name=robots]', 'content'), 'noindex');
    assert.equal(await overview.locator('.entry:not([data-state=archived])').count(), 0);
    await overview.close();
  }
  const guide = await open('wissen/perseiden.html', start, { width: 320 });
  const target = () => guide.locator('a[data-series]').evaluate((a) => a.href);
  assert.equal(await target(), origin + meteor.path);
  await resume(guide, end(meteor));
  assert.equal(await target(), origin + next.path);
  assert.match(await guide.innerText('a[data-series]'), /2028/);
  await resume(guide, end(next));
  assert.equal(await target(), origin + 'index.html#special');
  assert.equal(await guide.locator('meta[name=robots]').count(), 0);
  assert.ok(await guide.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await guide.close();

  const july = events.find((e) => e.path === 'ereignisse/2028/07/mondfinsternis.html');
  const moon = await open(july.path + '?ort=berlin', start, { width: 320 });
  assert.match(await moon.innerText('.sharedStation'), /Halbschatten/);
  assert.match(await moon.innerText('[data-station=wien]'), /Partiell/);
  assert.ok(await moon.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await resume(moon, end(july));
  await retired(moon);
  assert.match(await moon.getAttribute('.content .action', 'href'), /2028\/12\/mondfinsternis/);
  await moon.close();
  const plain = await open(solar.path, start, { static: true });
  assert.match(await plain.innerText('.eyebrow'), /2\. August 2027/);
  assert.equal(await plain.locator('tbody tr').count(), 9);
  assert.ok(await plain.isHidden('.eventShare'));
  await plain.close();
  assert.deepEqual(errors, []);
}

(async () => {
  const dir = execFileSync(process.execPath, ['tools/build.cjs', '--at', new Date(start).toISOString()], {
    encoding: 'utf8', env: { ...process.env, SITE_URL: origin },
  }).trim();
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    await run(browser, dir);
    console.log('Chrome passed event planning, map, ICS, delayed weather, expiration, rolling overviews and no JS');
  } finally {
    await browser.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
