// Optional browser half of seo-audit.py. Keep first-party response sizes comparable
// across fresh contexts without a public server or live forecast and orbit services.
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { gzipSync } = require('node:zlib');
const { chromium } = require('playwright');
const [site, at, output, entry = ''] = process.argv.slice(2);
const root = path.resolve(site);
const viewport = { width: 390, height: 844 };
const pilots = ['orte/berlin.html', 'objekte/jupiter.html', 'objekte/iss.html'];
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
};

function serve(req, res, responses) {
  const name = new URL(req.url, 'http://localhost').pathname;
  const file = path.resolve(root, '.' + name);
  if (!file.startsWith(root + path.sep) || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
    res.writeHead(404).end();
    return;
  }
  const type = mime[path.extname(file)] || 'application/octet-stream';
  const gzip = /^(text\/|application\/json|image\/svg)/.test(type);
  const bytes = fs.readFileSync(file);
  const body = gzip ? gzipSync(bytes) : bytes;
  res.writeHead(200, {
    'Content-Type': type,
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    ...(gzip && { 'Content-Encoding': 'gzip' }),
  });
  res.on('finish', () => responses.push({ name, encoded: body.length, decoded: bytes.length }));
  res.end(body);
}

async function capture(browser, file) {
  const responses = [];
  const server = http.createServer((req, res) => serve(req, res, responses));
  const page = await browser.newPage({
    viewport,
    isMobile: true,
    hasTouch: true,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    serviceWorkers: 'block',
  });
  try {
    await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
    const origin = 'http://127.0.0.1:' + server.address().port;
    page.setDefaultTimeout(15000);
    await page.clock.setFixedTime(new Date(at));
    // Measure rendered answers on a real monotonic clock. Freezing the
    // observation date must not freeze the performance measurements.
    await page.addInitScript(() => {
      const $ = (id) => document.getElementById(id);
      const times = window.pilotTimes = {};
      function frame() {
        const iss = document.body?.dataset.calendar === 'iss';
        const answer = iss ? !$('issPlan')?.hidden && $('issStatus')?.textContent
          : $('clock')?.textContent && $('answer')?.querySelector('.outlook') && $('status')?.textContent;
        if (answer && !answer.includes('werden geladen')) {
          times.firstAnswerMs ??= Math.round(performance.now());
          if ($('eventRows')?.getAttribute('aria-busy') === 'false') {
            times.calendarReadyMs = Math.round(performance.now());
            return;
          }
        }
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('response', (r) => {
      if (r.url().startsWith(origin) && !r.ok()) errors.push(r.status() + ' ' + r.url());
    });
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      if (url.hostname === 'celestrak.org' && url.searchParams.get('CATNR') === '25544')
        return route.fulfill({
          json: require('../tests/iss.json'),
          headers: { 'Access-Control-Allow-Origin': '*' },
        });
      return route.abort();
    });
    await page.goto(origin + '/' + file + entry);
    await page.waitForLoadState('networkidle');
    await page.waitForFunction(() => window.pilotTimes.firstAnswerMs);
    const lazy = await page.evaluate(() => !!document.body.dataset.calendarSrc && !window.EventData);
    if (!lazy || entry) await page.waitForFunction(() => window.pilotTimes.calendarReadyMs);
    await page.evaluate(() => document.fonts.ready);
    if (errors.length) throw Error(file + ': ' + errors.join(', '));
    const screenshot = path.basename(file, '.html') + '.png';
    await page.screenshot({ path: path.join(output, screenshot), animations: 'disabled' });
    const data = await page.evaluate(() => {
      const visible = (el) => {
        const r = el.getBoundingClientRect();
        return r.height > 0 && r.bottom > 0 && r.top < innerHeight;
      };
      const guide = document.getElementById('guide');
      return {
        town: document.getElementById('town').innerText,
        category: document.getElementById('category').value,
        headings: [...document.querySelectorAll('h1,h2')].filter(visible).map((el) => el.innerText),
        scrollY: Math.round(scrollY),
        guideTop: guide ? Math.round(scrollY + guide.getBoundingClientRect().top) : null,
      };
    });
    const sum = (list, key) => list.reduce((n, r) => n + r[key], 0);
    const initial = responses.slice();
    const opened = await page.evaluate(() => {
      const start = performance.now();
      document.querySelector('#mobileNav a[href="#special"]').click();
      return Math.round(start);
    });
    await page.waitForFunction(() => window.pilotTimes.calendarReadyMs);
    const times = await page.evaluate(() => window.pilotTimes);
    const catalogs = responses.filter((r) => r.name === '/js/event-data.js');
    if (catalogs.length !== 1) errors.push('Expected one calendar catalog request');
    if (errors.length) throw Error(file + ': ' + errors.join(', '));
    return {
      file,
      screenshot,
      ...data,
      firstAnswerMs: times.firstAnswerMs,
      calendarReadyMs: lazy ? null : times.calendarReadyMs,
      calendarWaitMs: Math.max(0, times.calendarReadyMs - opened),
      withCalendarBytes: sum(responses, 'encoded'),
      responses: initial.length,
      encodedBodyBytes: sum(initial, 'encoded'),
      decodedBodyBytes: sum(initial, 'decoded'),
      eventDataBytes: sum(
        initial.filter((r) => r.name === '/js/event-data.js'),
        'encoded',
      ),
    };
  } finally {
    server.close();
    await page.close();
  }
}

async function main() {
  if (!['', '#special', '?kategorie=mutual#special'].includes(entry)) throw Error('Unknown calendar entry');
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    fs.mkdirSync(output);
    const pages = [];
    for (const file of pilots) {
      if (entry.startsWith('?') && file !== 'objekte/jupiter.html') continue;
      pages.push(await capture(browser, file));
    }
    console.log(JSON.stringify({ chrome: browser.version(), node: process.version, viewport, entry, pages }));
  } finally {
    await browser.close();
  }
}
main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
