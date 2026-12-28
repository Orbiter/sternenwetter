// Public smoke test. Use isolated visitors and capture copy requests without touching the system clipboard.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const event = require('../events/published.json').events.find((p) => p.id === 'sw-0003');
const url = new URL(event.path, process.argv[2] || 'https://sternenwetter.de/').href;

async function run(browser) {
  const errors = [];
  async function visit(address) {
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
    page.on('pageerror', (err) => errors.push(err.message));
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { value: undefined });
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async (value) => { window.copiedURL = value; } },
      });
    });
    const response = await page.goto(address);
    assert.equal(response.status(), 200);
    assert.equal(page.url(), address);
    assert.equal(await page.innerText('h1'), 'Perseiden 2028');
    assert.equal(await page.getAttribute('link[rel="canonical"]', 'href'), url);
    assert.equal(await page.getAttribute('meta[property="og:url"]', 'content'), url);
    return page;
  }
  async function copy(page, mode) {
    await page.click('[data-share-event="' + mode + '"]');
    if (mode === 'place') await page.selectOption('#shareStation', 'berlin');
    await page.click('#copy');
    return page.evaluate(() => window.copiedURL);
  }
  const sender = await visit(url);
  const located = await copy(sender, 'place');
  assert.equal(located, url + '?ort=berlin');
  const recipient = await visit(located);
  assert.equal(await recipient.innerText('.sharedStation th'), 'Berlin');
  assert.equal(await recipient.inputValue('#planStation'), 'berlin');
  const plain = await copy(recipient, 'plain');
  assert.equal(plain, url);
  const anonymous = await visit(plain);
  assert.equal(await anonymous.locator('.sharedStation').count(), 0);
  assert.deepEqual(errors, []);
  console.log('Opened both copied links in fresh sessions:', plain, located);
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    await run(browser);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
