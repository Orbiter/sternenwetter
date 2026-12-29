// Cold topic pages, including slow and failed catalog requests. No live services.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium, firefox } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:8473/';
const gecko = process.env.BROWSER === 'firefox';
const berlin = 'orte/berlin.html', jupiter = 'objekte/jupiter.html';
const at = new Date('2026-12-29T10:00:00Z');

async function check(browser) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  p.setDefaultTimeout(12000);
  const errors = [];
  p.on('pageerror', (err) => errors.push(err.message));
  await p.clock.setFixedTime(at);
  let requests = 0, fail = false, hold, release;
  await p.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith('file:')) return route.continue();
    if (!url.startsWith(base)) return route.abort();
    if (url.endsWith('/js/event-data.js')) {
      requests++;
      if (fail) return route.abort();
      if (hold) await hold;
    }
    return route.continue();
  });
  const ready = () => p.waitForSelector('#eventRows[aria-busy=false]', { state: 'attached' });
  async function visit(file) {
    await p.goto('about:blank');
    requests = 0;
    await p.goto(base + file);
    await p.waitForSelector('#answer .outlook');
    await p.waitForFunction(() => document.getElementById('status').textContent &&
      !document.getElementById('status').textContent.includes('werden geladen'));
  }
  const titles = () => p.locator('#eventRows article h3').allTextContents();
  await visit(berlin);
  await p.click('#map [data-step="1"]');
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  assert.equal(requests, 0);
  assert.equal(await p.evaluate(() => typeof EventData), 'undefined');
  // The observer starts before the first calendar pixel becomes visible.
  await p.evaluate(() => scrollBy({ top: document.getElementById('special').getBoundingClientRect().top -
    innerHeight - 150, behavior: 'instant' }));
  await ready();
  assert.ok(await p.evaluate(() => document.getElementById('special').getBoundingClientRect().top > innerHeight));
  assert.equal(requests, 1);
  await p.click('#allEvents');
  await ready();
  const all = await titles();
  assert.ok(all.length);
  await p.goto(base + berlin + '#eventResults');
  await ready();
  assert.equal(requests, 1);

  await visit(berlin);
  hold = new Promise((resolve) => { release = resolve; });
  await p.tap('#targetMore');
  assert.equal(requests, 0);
  await p.tap('#otherTargets [data-category=mutual]');
  await p.waitForSelector('#eventRows[aria-busy=true]', { state: 'attached' });
  await p.selectOption('#category', 'lunar');
  await p.selectOption('#eventYear', '2027');
  await p.click('#allEvents');
  assert.equal(requests, 1);
  release();
  hold = null;
  await ready();
  assert.equal(await p.inputValue('#category'), 'lunar');
  assert.equal(await p.inputValue('#eventYear'), '2027');
  assert.ok((await titles()).length && (await titles()).every((s) => /Mondfinsternis/i.test(s)));
  await p.click('[data-pick=""]');
  await ready();
  assert.deepEqual(await titles(), all);
  assert.equal(requests, 1);

  fail = true;
  await visit(jupiter);
  await p.focus('#eventSearch');
  await p.waitForSelector('#catalogRetry');
  assert.equal(requests, 1);
  assert.match(await p.innerText('#eventTotal'), /nicht verfügbar/);
  const hour = await p.innerText('#clock');
  await p.click('#map [data-step="1"]');
  assert.notEqual(await p.innerText('#clock'), hour);
  fail = false;
  await p.click('#catalogRetry');
  await ready();
  assert.equal(requests, 2);
  assert.ok(await p.isHidden('#catalogRetry'));

  for (const suffix of ['#special', '#eventResults', '?kategorie=mutual', '?jahr=2027&monat=08',
    '?ereignis=Apophis', '?ziel=mond&zeit=' + at.getTime()]) {
    await visit(berlin + suffix);
    await ready();
    assert.equal(requests, 1, suffix);
    if (suffix.includes('kategorie')) assert.equal(await p.inputValue('#category'), 'mutual');
    if (suffix.includes('jahr')) assert.equal(await p.inputValue('#eventMonth'), '8');
    if (suffix.includes('ereignis')) assert.equal(await p.inputValue('#eventSearch'), 'Apophis');
  }
  const perseids = require('../events/published.json').events.find((event) => event.path.endsWith('2028/08/perseiden.html'));
  await visit(berlin + '?termin=' + perseids.id + '#obsPanel');
  await p.waitForSelector('#obsPanel');
  assert.match(await p.innerText('#obsPanel'), /Perseiden/);
  assert.equal(requests, 1);

  await p.context().setOffline(true);
  await p.goto(pathToFileURL('docs/' + jupiter).href);
  assert.equal(await p.evaluate(() => typeof EventData), 'undefined');
  await p.click('#mobileNav a[href="#special"]');
  await ready();
  assert.ok((await titles()).length);
  assert.deepEqual(errors, []);
  console.log('Calendar loading passed on web and disk in ' + browser.browserType().name());
}

(async () => {
  const browser = await (gecko ? firefox.launch({ executablePath: process.env.FIREFOX_PATH })
    : chromium.launch({ channel: 'chrome' }));
  try {
    await check(browser);
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
