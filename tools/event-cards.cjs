// Render the dated JPEGs with the same optional Chrome/Playwright setup as the browser tests.
// Routine rebuilds, status transitions and archive recovery only need the checked-in assets.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createHash } = require('node:crypto');
require('../docs/js/time.js');

function card(record) {
  const zone = 'Europe/Berlin';
  const instant = Date.parse(record.archive.at);
  const date = NightTime.fmt(instant, zone, { dateStyle: 'long' });
  const { year, month, day } = NightTime.parts(instant, zone);
  const title = record.archive.title;
  // A corrected date or title must never pick up the old image, even at the same detail URL.
  const key = createHash('sha256').update(title + '\n' + date).digest('hex').slice(0, 8);
  const stamp = [year, month, day].map((n) => String(n).padStart(2, '0')).join('-');
  const file = record.path.replace(/\.html$/, '-' + stamp + '-' + key + '.jpg');
  return { file, date, title, seed: parseInt(key, 16) };
}

async function render() {
  const { chromium } = require('playwright');
  const catalog = require('../events/catalog.json');
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, offline: true });
    const template = pathToFileURL(path.join(__dirname, 'event-card.html')).href;
    for (const p of require('../events/published.json').events) {
      const data = card(p);
      const file = path.resolve(__dirname, '../docs', data.file);
      const { kind, type } = catalog.events.find((e) => e.id === p.catalogIds[0]) || {};
      if (fs.existsSync(file) && (!kind || process.argv.includes('--missing'))) continue;
      await page.goto(template);
      await page.evaluate(async (data) => {
        await document.fonts.ready;
        render(data);
        await document.fonts.ready;
        if (!document.fonts.check('600 82px DM') || !document.querySelector('img').naturalWidth)
          throw Error('Missing local card assets');
      }, { ...data, kind, type });
      fs.mkdirSync(path.dirname(file), { recursive: true });
      await page.screenshot({ path: file, type: 'jpeg', quality: 92 });
      console.log(data.file);
    }
  } finally {
    await browser.close();
  }
}

module.exports = { card };
if (require.main === module) render().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
