// Compare the public HTTP responses with the exact bytes verified against the monthly report.
// Only the files that have not reached the verified version need another request.
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { setTimeout: sleep } = require('node:timers/promises');
const { siteRoot, publicUrl } = require('./site-urls.cjs');

async function checkRelease(report, base, retries = 0) {
  const { expectedFiles, owners, months } = report;
  const required = ['index.html', 'sitemap.xml', 'robots.txt', 'js/event-pages.js', 'ereignisse/index.html',
    ...Object.keys(owners), ...Object.keys(report.guides || {})];
  for (const month of Object.keys(months))
    required.push('ereignisse/' + month + '/index.html', 'ereignisse/' + month.slice(0, 4) + '/index.html');
  for (const file of required)
    if (!expectedFiles?.[file]) throw Error('Missing release checksum for ' + file);

  const pending = new Map(Object.entries(expectedFiles));
  const failures = new Map();
  const origin = siteRoot(base);
  async function check([file, digest]) {
    const url = new URL(publicUrl(file, origin));
    if (!url.href.startsWith(origin.href)) throw Error('Unexpected release path ' + file);
    try {
      const response = await fetch(url, {
        redirect: 'error', cache: 'no-cache', signal: AbortSignal.timeout(15000),
      });
      if (response.status !== 200) throw Error('HTTP ' + response.status);
      const body = Buffer.from(await response.arrayBuffer());
      if (createHash('sha256').update(body).digest('hex') !== digest) throw Error('different content');
      pending.delete(file);
      failures.delete(file);
    } catch (error) {
      failures.set(file, error.message);
    }
  }
  for (let attempt = 0; ; attempt++) {
    const files = [...pending];
    for (let i = 0; i < files.length; i += 4) await Promise.all(files.slice(i, i + 4).map(check));
    if (!pending.size) return Object.keys(expectedFiles).length;
    if (attempt >= retries) throw Error([...failures].map(([file, message]) => file + ' ' + message).join('\n'));
    console.warn('Waiting for', ...pending.keys());
    await sleep(15000);
  }
}

module.exports = { checkRelease };
if (require.main === module) {
  const report = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const base = siteRoot().href;
  checkRelease(report, base, process.env.GITHUB_ACTIONS ? 8 : 0).then((count) => {
    console.log(base, count, 'files agree with the report from', report.checkedAt);
    for (const [month, list] of Object.entries(report.months))
      console.log(month, ...Object.entries(list).map(([group, entries]) => group + '=' + entries.length));
  }).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
