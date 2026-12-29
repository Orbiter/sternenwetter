// Render the dated or shared JPEGs with the same optional Chrome/Playwright setup as the browser tests.
// Routine rebuilds, status transitions and archive recovery only need the checked-in assets.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createHash } = require('node:crypto');
require('../docs/js/time.js');

const topicCards = {
  orte: {
    file: 'vorschau/orte.jpg', seed: 125, kind: 'place',
    label: 'Beobachtungsort', title: 'Wann wird es dunkel?',
    alt: 'Wann wird es dunkel? Eine Mondsichel über der Stadt bei Abenddämmerung.',
  },
  objekte: {
    file: 'vorschau/objekte.jpg', seed: 347, kind: 'object',
    label: 'Himmelsobjekte', title: 'Wohin muss ich schauen?',
    alt: 'Wohin muss ich schauen? Ein Ringplanet vor dem Sternenhimmel.',
  },
  wissen: {
    file: 'vorschau/wissen.jpg', seed: 789, kind: 'guide',
    label: 'Ratgeber', title: 'Den Himmel verstehen',
    alt: 'Den Himmel verstehen. Die sieben Sterne des Großen Wagens auf einer Sternkarte.',
  },
};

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

function datedCards() {
  const catalog = require('../events/catalog.json');
  return require('../events/published.json').events.map((p) => {
    const { kind, type } = catalog.events.find((e) => e.id === p.catalogIds[0]) || {};
    return { ...card(p), kind, type };
  });
}

async function render() {
  const { chromium } = require('playwright');
  const cards = process.argv.includes('--topics') ? Object.values(topicCards) : datedCards();
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, offline: true });
    const template = pathToFileURL(path.join(__dirname, 'event-card.html')).href;
    for (const data of cards) {
      const file = path.resolve(__dirname, '../docs', data.file);
      if (fs.existsSync(file) && (!data.kind || process.argv.includes('--missing'))) continue;
      await page.goto(template);
      await page.evaluate(async (data) => {
        await document.fonts.ready;
        render(data);
        await document.fonts.ready;
        if (!document.fonts.check('600 82px DM') || !document.querySelector('img').naturalWidth)
          throw Error('Missing local card assets');
      }, data);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      await page.screenshot({ path: file, type: 'jpeg', quality: 92 });
      console.log(data.file);
    }
  } finally {
    await browser.close();
  }
}

module.exports = { card, topicCards };
if (require.main === module) render().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
