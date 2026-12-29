// All published city and sky-object pages must also work from disk.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium, firefox } = require('playwright');
const parks = require('../docs/js/sternenparks.js');

const web = process.argv[2] || 'http://127.0.0.1:8473/';
const disk = pathToFileURL('docs/').href;
const pages = ['orte', 'objekte'].flatMap((dir) =>
  fs.readdirSync('docs/' + dir).filter((f) => f.endsWith('.html') && f !== 'iss.html').map((f) => dir + '/' + f));
const map = '#nightLinks [href="#map"]';

async function check(browser) {
  const plain = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 800 } });
  const p = await browser.newPage({ timezoneId: 'America/New_York', viewport: { width: 390, height: 844 } });
  const errors = [];
  p.on('pageerror', (err) => errors.push(err.message));
  await p.route(/^https:/, (r) => r.abort());
  p.setDefaultTimeout(8000);
  const read = (selector) => p.innerText(selector);
  const at = (date) => p.clock.setFixedTime(new Date(date + 'T10:00:00Z'));
  const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  for (const file of pages) {
    await plain.goto(disk + file);
    const heading = await plain.innerText('h1');
    assert.equal(await plain.title(), heading + ' · Sternenwetter', file);
    assert.ok(await plain.isVisible('#nightIntro') && await plain.isVisible('#guide h2'), file);
    assert.ok(await plain.isVisible('#nightLinks [href="#guide"]') && await plain.isHidden(map), file);
    assert.ok(await fits(plain), file);
    const city = file.startsWith('orte/');
    await at(city ? '2026-06-21' : '2026-12-29');
    for (const root of [web, disk]) {
      await p.goto(root + file);
      await p.waitForSelector('#nightLinks [data-time]');
      assert.equal(await read('h1'), heading, file);
      const target = await p.getAttribute('#targets [aria-pressed=true]', 'data-body');
      const names = { Stars: 'sterne', Moon: 'mond', Mercury: 'merkur' };
      assert.equal(names[target] || target.toLowerCase(), city ? 'sterne' : file.slice('objekte/'.length, -5));
      assert.ok(await fits(p), file);
      assert.ok(await p.evaluate(() => document.querySelector('#nightLinks').getBoundingClientRect().bottom <
        document.querySelector('#mobileNav').getBoundingClientRect().top), file);
      const answer = await read('#answer');
      const clock = await read('#clock');
      assert.ok(answer.includes(clock.split(' ').slice(1).join(' ')), file);
      assert.equal(await p.getAttribute(map, 'data-time'), await p.getAttribute('#strip [aria-current]', 'data-time'), file);
      if (city) {
        const park = parks.byId(file.slice('orte/'.length, -5));
        assert.equal(heading, (park ? 'Sternenhimmel · ' : 'Sternenhimmel über ') + await p.inputValue('#town'));
        const [, down, up] = await p.locator('#guide tbody tr:nth-child(2) td').allTextContents();
        assert.ok(answer.includes(down === '–' ? 'Keine astronomische Dunkelheit' : down + '–' + up + ' Uhr'), file);
        assert.match(answer, /Mond.*Bewölkung unbekannt/s);
        if (file.endsWith('/wien.html')) assert.match(answer, /01:30 Uhr.*Dämmerung/s);
      } else if (file === 'objekte/sterne.html') {
        assert.ok((await read('#date')).startsWith(await p.inputValue('#town')));
        assert.match(answer, /Astronomisch dunkel.*Mond.*Bewölkung unbekannt/s);
      } else if (file === 'objekte/merkur.html') {
        assert.match(answer, /unter dem Horizont.*Merkur.*unter 10°/s);
      } else {
        assert.ok((await p.getAttribute('#sky', 'aria-label')).startsWith(await read('#answer .outlook')), file);
        if (file === 'objekte/mond.html') assert.match(answer, /Abnehmender Mond.*56,5 % beleuchtet/);
        if (file === 'objekte/venus.html') assert.match(answer, /06:30 Uhr.*Südost/);
      }
    }
  }
  // The park uses Leipzig weather, but its own public ID must survive sharing.
  await p.goto(disk + 'orte/bismarckturm_grimma.html');
  await p.click('#share');
  const parkLink = new URL(await p.inputValue('#url'));
  assert.ok(parkLink.pathname.endsWith('/orte/bismarckturm_grimma.html'));
  assert.equal(parkLink.searchParams.get('ort'), 'bismarckturm_grimma');
  await p.goto(web + 'objekte/jupiter.html' + '?ort=' + parkLink.searchParams.get('ort'));
  assert.match(await p.inputValue('#town'), /Bismarckturm Grimma/);
  assert.equal(await p.getAttribute('#jupiterMoons', 'href'), '../index.html?kategorie=mutual&ort=bismarckturm_grimma#special');
  await at('2027-03-06');
  await p.goto(web + 'objekte/saturn.html?ort=hamburg');
  assert.match(await read('#answer .outlook'), /knapp unter 10° Höhe/);
  assert.match(await read('#bearing'), /knapp unter 10° Höhe/);
  await at('2026-11-16');
  await p.goto(disk + 'objekte/merkur.html?ort=wien');
  assert.match(await read('#date'), /Wien.*17\. November/);
  assert.match(await read('#answer'), /06:30 Uhr.*Südost.*11° Höhe/);
  await p.click(map);
  await p.click('#map [data-step="-1"]');
  const hour = await read('#clock');
  assert.equal(hour, '17.11. 05:30 Uhr');
  await p.click('#share');
  const link = new URL(await p.inputValue('#url'));
  assert.ok(link.pathname.endsWith('/objekte/merkur.html'));
  assert.equal(link.searchParams.get('ort'), 'wien');
  await p.goto(web + 'objekte/merkur.html' + link.search);
  assert.equal(await read('#clock'), hour);
  await p.click('#targets [data-body=Moon]');
  assert.equal(await read('h1'), 'Mond finden');
  assert.ok(await p.isHidden('#guide') && await p.isHidden('#nightLinks'));
  await p.click('#targets [data-body=Mercury]');
  assert.equal(await read('h1'), 'Wann ist Merkur sichtbar?');
  assert.ok(await p.isVisible('#guide') && await p.isVisible('#nightLinks'));
  assert.equal(await read('#clock'), hour);
  assert.match(await read('#answer'), /05:30 Uhr/);
  assert.deepEqual(errors, []);
}

(async () => {
  const browser = process.env.BROWSER === 'firefox'
    ? await firefox.launch({ executablePath: process.env.FIREFOX_PATH })
    : await chromium.launch({ channel: 'chrome' });
  try {
    await check(browser);
    console.log('Checked', pages.length, 'observing pages in', browser.browserType().name(), 'on web and disk');
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
