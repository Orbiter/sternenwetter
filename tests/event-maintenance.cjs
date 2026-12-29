const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');
const { reportFor, isDue } = require('../tools/maintain-events.cjs');
const { verifySite } = require('../tools/verify-site.cjs');
const { checkRelease } = require('../tools/check-event-release.cjs');
const { recordChecks } = require('../tools/event-paths.cjs');
const registry = require('../events/published.json');
const catalog = require('../events/catalog.json');
const [solar, meteors] = registry.events;
const { monthBoundary } = require('./fixtures/event-maintenance.json');
const root = path.resolve(__dirname, '..');
const base = 'https://example.org/sternenwetter/';
const before = '2027-08-02T07:45:00.000Z';
const after = '2027-08-02T10:27:00.000Z';
const read = (file) => fs.readFileSync(file, 'utf8');
const json = (file) => JSON.parse(read(file));
const write = (file, data) => fs.writeFileSync(file, JSON.stringify(data));

function sandbox(t) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'event-maintenance-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const cwd = path.join(temp, 'project');
  const file = (name) => path.join(cwd, name);
  for (const dir of ['tools', 'docs', 'events'])
    fs.cpSync(path.join(root, dir), file(dir), { recursive: true });
  const env = { ...process.env, SITE_URL: base, GITHUB_SHA: 'code1', GITHUB_OUTPUT: file('output') };
  // No network access, even if a test requests a full import.
  fs.writeFileSync(file('offline.cjs'), `
    Date.now = () => Date.parse(process.env.TEST_CLOCK);
    globalThis.fetch = async () => new Response('', { status: 503 });
  `);
  function node(args, ok = true) {
    const cmd = spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8' });
    assert.equal(cmd.status, ok ? 0 : 1, cmd.stderr);
    return cmd;
  }
  function stage(at, dir, args = [], ok = true) {
    env.TEST_CLOCK = at;
    fs.writeFileSync(env.GITHUB_OUTPUT, '');
    const result = node(['--require', './offline.cjs', 'tools/maintain-events.cjs', '--stage', dir, ...args], ok);
    const candidate = file(dir + '/report.json');
    return { ...result, output: read(env.GITHUB_OUTPUT), report: fs.existsSync(candidate) ? json(candidate) : null };
  }
  return { temp, cwd, stage, node, file, env };
}

test('the first deadline, exact boundaries, overnight membership and reports with no remaining changes', () => {
  const current = reportFor(registry, catalog, Date.parse(before));
  assert.equal(current.lastPublishedAt, null);
  assert.equal(current.nextChangeAt, solar.windows[0].startsAt);
  assert.equal(current.months['2027/08'].open.length, 2);
  assert.ok(!isDue(current, Date.parse(current.nextChangeAt) - 1));
  assert.ok(isDue(current, Date.parse(current.nextChangeAt)));
  const atStart = reportFor(registry, catalog, Date.parse(current.nextChangeAt), current);
  assert.equal(atStart.missedChangeAt, null);
  assert.equal(atStart.nextChangeAt, solar.windows[0].endsAt);
  const gap = reportFor(registry, catalog, Date.parse(meteors.windows[0].endsAt));
  assert.equal(gap.nextChangeAt, meteors.windows[1].startsAt);
  assert.equal(gap.months['2027/08'].open[0].state, 'upcoming');
  const archived = reportFor(registry, { events: [] }, Date.parse('2031-01-01T12:00Z'));
  assert.equal(archived.nextChangeAt, null);
  assert.equal(archived.months['2027/08'].archived.length, 2);
  assert.ok(!isDue(archived, Date.parse(archived.checkedAt) + 86399999));
  assert.ok(isDue(archived, Date.parse(archived.checkedAt) + 86400000));
  assert.ok(isDue(archived, Date.parse(archived.checkedAt) + 1, 'new-code'));

  const { at, startsAt, endsAt, listedMonths } = monthBoundary;
  const old = 'ereignisse/2030/07/perseiden.html';
  const event = { ...meteors, archive: { ...meteors.archive, at }, windows: [{ startsAt, endsAt }],
    previousPaths: [old], path: 'ereignisse/2030/09/perseiden.html' };
  const report = reportFor({ events: [event] }, catalog, Date.parse(startsAt));
  for (const month of listedMonths)
    assert.equal(report.months[month].unconfirmed[0].reason, 'date changed');
  assert.deepEqual(report.months['2030/07'].moved, [{ id: event.id, path: old, to: event.path }]);
  assert.equal(report.nextChangeAt, new Date(endsAt).toISOString());
});

test('monthly changes explain new, corrected, blocked, moved and archived addresses without duplicates', () => {
  const pilots = { events: registry.events.slice(0, 4) };
  const clock = Date.parse('2027-01-01T00:00:00Z');
  const original = reportFor(pilots, catalog, clock);
  const full = reportFor(registry, catalog, clock, original);
  const added = Object.values(full.changes).flat();
  assert.equal(added.length, 15);
  assert.ok(added.every((row) => row.from === null && row.to === 'upcoming'));
  assert.equal(new Set(added.map((row) => row.path)).size, added.length);
  for (const [file, owner] of Object.entries(original.owners)) assert.equal(full.owners[file], owner);
  assert.deepEqual(reportFor(registry, catalog, clock, full).changes, {});
  const peak = registry.events.find((p) => p.catalogIds[0] === 'meteor-Quadrantid-2027-01-04');
  assert.equal(full.nextChangeAt, peak.windows[0].startsAt);
  const ongoing = reportFor(registry, catalog, Date.parse(full.nextChangeAt), full);
  assert.equal(ongoing.changes['2027/01'][0].to, 'ongoing');
  const retired = reportFor(registry, catalog, Date.parse(peak.windows.at(-1).endsAt), ongoing);
  assert.equal(retired.changes['2027/01'][0].to, 'archived');
  assert.equal(retired.guides['wissen/quadrantiden.html'], 'ereignisse/2028/01/quadrantiden.html');
  const changed = structuredClone(registry);
  changed.events[0].archive.title += ' (Korrektur)';
  changed.events[1].withdrawn = true;
  const correction = reportFor(changed, catalog, clock, full).changes['2027/08'];
  assert.deepEqual(correction[0].changed, ['title']);
  assert.equal(correction[1].to, 'unconfirmed');
  const moved = structuredClone(pilots);
  moved.events[0].previousPaths = [solar.path];
  moved.events[0].archive.at = '2027-07-31T12:00:00Z';
  moved.events[0].path = 'ereignisse/2027/07/sonnenfinsternis.html';
  delete moved.events[0].windows;
  const notice = reportFor(moved, catalog, clock, original).changes['2027/08'][0];
  assert.equal(notice.to, 'moved');
  assert.equal(notice.destination, moved.events[0].path);
});

test('a late check catches up offline, a failed publication stays due and identical checks keep the receipt', (t) => {
  const { stage, node, temp, file, cwd } = sandbox(t);
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  // Only a private, disposable filesystem remote is used here.
  const remote = path.join(temp, 'remote.git');
  git('init', '--quiet', '--bare', remote);
  git('init', '--quiet', '-b', 'main');
  git('remote', 'add', 'origin', remote);
  const readState = () => {
    const { stdout } = node(['tools/event-release.cjs', 'read']);
    fs.writeFileSync(file('previous.json'), stdout);
    return JSON.parse(stdout);
  };
  const store = (dir, time, ok) => node(['tools/event-release.cjs', 'record', dir + '/report.json', time], ok);
  const due = ['--previous', 'previous.json', '--due'];
  assert.equal(readState(), null);
  const first = stage(before, 'first', due);
  assert.match(first.output, /changed=true/);
  assert.equal(first.report.lastPublishedAt, null);
  const firstTime = '2027-08-02T07:45:55.000Z';
  store('first', firstTime);
  assert.equal(readState().lastPublishedAt, firstTime);
  assert.equal(stage('2027-08-02T07:55:00Z', 'idle', due).report, null);
  assert.ok(!fs.existsSync(file('idle')));
  const late = stage(after, 'late', due);
  assert.equal(late.report.missedChangeAt, solar.windows[0].startsAt);
  assert.match(late.stderr, /Catching up after/);
  assert.equal(late.report.nextChangeAt, meteors.windows[0].startsAt);
  assert.equal(late.report.months['2027/08'].archived[0].id, solar.id);
  assert.deepEqual(late.report.months['2027/08'].open.map((p) => p.id), [meteors.id]);
  assert.ok(!read(file('late/site/sitemap.xml')).includes(solar.path));
  assert.match(read(file('late/site/' + solar.path)), /data-state="archived"/);
  assert.match(store('late', '', false).stderr, /Missing successful Pages deployment/);
  assert.equal(readState().lastPublishedAt, firstTime);

  const retry = stage('2027-08-02T10:37:00Z', 'retry', due);
  assert.equal(retry.report.digest, late.report.digest);
  const secondTime = '2027-08-02T10:38:00.000Z';
  store('retry', secondTime);
  assert.equal(readState().lastPublishedAt, secondTime);
  const next = stage('2027-08-03T11:00:00Z', 'daily', due);
  assert.match(next.output, /changed=false/);
  assert.equal(next.report.missedChangeAt, null);
  assert.equal(next.report.digest, retry.report.digest);
  assert.deepEqual(next.report.changes, retry.report.changes);
  assert.equal(next.report.months['2027/08'].archived.length, 1);
  store('daily', '');
  const daily = readState();
  assert.equal(daily.lastPublishedAt, secondTime);
  assert.equal(daily.checkedAt, next.report.checkedAt);
  assert.match(store('retry', secondTime, false).stderr, /Outdated report/);
  assert.equal(git('branch', '--show-current'), 'main');
  assert.equal(git('rev-parse', '--is-shallow-repository'), 'false');
  assert.equal(git('ls-tree', '--name-only', 'FETCH_HEAD'), 'report.json');
});

test('total import outage leaves a due review open while a different event archives', (t) => {
  const { file, stage } = sandbox(t);
  const saved = structuredClone(registry);
  saved.events[1].reviewAt = '2027-08-02T09:00:00Z';
  write(file('events/published.json'), saved);
  const inputs = ['events/catalog.json', 'events/published.json', 'docs/sitemap.xml', 'events/LINKS.md'];
  const snapshot = () => inputs.map((name) => read(file(name)));
  const initial = snapshot();
  const result = stage(after, 'offline', ['--refresh']);
  assert.match(result.stderr, /Previous catalog retained.*Continuing offline/);
  assert.deepEqual(snapshot(), initial);
  assert.equal(result.report.overdueReviews[0].id, meteors.id);
  const august = result.report.months['2027/08'];
  assert.equal(august.archived[0].id, solar.id);
  assert.equal(august.unconfirmed[0].reason, 'review due');
  assert.equal(result.report.nextChangeAt, meteors.windows.at(-1).endsAt);
  assert.ok(!read(file('offline/site/sitemap.xml')).includes('/2027/08/'));
  assert.ok(read(file('offline/site/sitemap.xml')).includes('/2027/10/orioniden.html'));
  const blocked = read(file('offline/site/' + meteors.path));
  assert.match(blocked, /content="noindex"/);
  assert.match(blocked, /Unbestätigt/);
  assert.doesNotMatch(blocked, /eventSource|event-plan.js|class="comparison"/);

  const recovered = json(file('events/catalog.json'));
  const checked = '2027-08-02T11:00:00Z';
  for (const { key } of meteors.archive.sources)
    recovered.sources.find((source) => source.key === key).checked = checked;
  write(file('events/catalog.json'), recovered);
  write(file('events/published.json'), recordChecks(saved, recovered));
  const confirmed = stage(checked, 'confirmed', ['--previous', 'offline/report.json']);
  assert.deepEqual(confirmed.report.overdueReviews, []);
  assert.equal(confirmed.report.months['2027/08'].open[0].path, meteors.path);
  assert.match(read(file('confirmed/site/' + meteors.path)), /event-plan.js/);
  assert.equal(read(file('confirmed/site/sitemap.xml')).split(base + meteors.path).length, 2);
});

test('release checks catch stale HTML, sitemap and robots.txt, and missing cards', async (t) => {
  const { stage, file } = sandbox(t);
  const { report } = stage(before, 'original');
  const changed = stage(solar.windows[0].startsAt, 'start').report;
  const end = stage(after, 'end').report;
  const image = Object.keys(report.expectedFiles).find((f) => f.endsWith('.jpg'));
  let version = 'original';
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.ok(url.href.startsWith(base));
    const relative = url.href.slice(base.length) + (url.href.endsWith('/') ? 'index.html' : '');
    if (version === 'end' && relative === image) return new Response('', { status: 404 });
    return new Response(fs.readFileSync(file(version + '/site/' + relative)));
  });
  assert.equal(await checkRelease(report, base), Object.keys(report.expectedFiles).length);
  const oldReport = structuredClone(report);
  delete oldReport.expectedFiles['robots.txt'];
  await assert.rejects(checkRelease(oldReport, base), /Missing release checksum for robots\.txt/);
  const robots = file('original/site/robots.txt');
  const rules = read(robots);
  fs.writeFileSync(robots, rules.replace(base, 'https://other.example/'));
  await assert.rejects(checkRelease(report, base), /robots\.txt different content/);
  fs.writeFileSync(robots, rules);
  await assert.rejects(checkRelease(changed, base), /sonnenfinsternis.html different content/);
  version = 'start';
  assert.equal(changed.months['2027/08'].open[0].state, 'ongoing');
  await checkRelease(changed, base);
  await assert.rejects(checkRelease(end, base), /sitemap.xml different content/);
  version = 'end';
  await assert.rejects(checkRelease(end, base), /jpg HTTP 404/);
});

test('only consistent public metadata and document-relative navigation pass staging', (t) => {
  const { file, stage } = sandbox(t);
  const { report } = stage(after, 'checked');
  const site = file('checked/site');
  const verify = () => verifySite(site, registry, catalog, report, base);
  function reject(name, change, reason) {
    const target = path.join(site, name);
    const original = read(target);
    fs.writeFileSync(target, change(original));
    assert.throws(verify, reason);
    fs.writeFileSync(target, original);
  }
  reject('robots.txt', (s) => s.replace('Allow: /', 'Disallow: /'), /robots\.txt must allow/);
  reject('robots.txt', (s) => s.replace(base, 'https://example.org/'), /robots\.txt must allow/);
  reject('ereignisse/index.html', (s) => s.replace('ereignisse/">', 'ereignisse/index.html">'),
    /incorrect canonical URL/);
  reject('index.html', (s) => s.replace('href="./index.html"', 'href="' + base + '"'), /must be relative/);
  reject('index.html', (s) => s.replace('</head>', '<meta property="og:url" content="/"></head>'),
    /incorrect og:url/);
  // An archived page still has its own share address, even outside the sitemap.
  reject(solar.path, (s) => s.replace('property="og:url" content="', 'property="og:url" content="bad'),
    /incorrect og:url/);
  reject(meteors.path, (s) => s.replace(/<meta property="og:url".*?>/, '$&$&'), /incorrect og:url/);
  reject('index.html', (s) => s.replace('"WebSite"', '"Event"'), /unexpected structured data/);
  reject(solar.path, (s) => s.replace('"BreadcrumbList"', '{'), /invalid JSON-LD/);
  reject('orte/berlin.html', (s) => s.replace('vorschau/orte.jpg', 'vorschau/objekte.jpg'), /incorrect og:image/);
  reject('objekte/jupiter.html', (s) => s.replace('property="og:title"', 'property="bad"'), /incorrect preview text/);
  reject('wissen/perseiden.html', (s) => s.replace(/<meta property="og:url".*?>/, ''), /incorrect og:url/);
  for (const type of ['orte', 'objekte', 'wissen'])
    assert.ok(report.expectedFiles['vorschau/' + type + '.jpg']);
  fs.unlinkSync(path.join(site, 'vorschau/wissen.jpg'));
  assert.throws(verify, /vorschau\/wissen.jpg missing/);
  fs.unlinkSync(path.join(site, 'robots.txt'));
  assert.throws(verify, /robots\.txt missing/);
});

test('a failed check retries from scratch, names all broken paths and leaves the previous site untouched', (t) => {
  const { file, stage } = sandbox(t);
  const good = stage(before, 'good').report;
  const previous = ['--previous', 'good/report.json'];
  const asset = 'docs/vendor/dm-sans.woff2';
  const original = fs.readFileSync(file(asset));
  fs.unlinkSync(file(asset));
  const failed = stage(after, 'rejected', previous, false);
  assert.match(failed.stderr, /Retrying once/);
  assert.equal(failed.stderr.match(/ereignisse.css → vendor\/dm-sans.woff2 missing/g).length, 2);
  assert.ok(!fs.existsSync(file('rejected')));
  assert.equal(failed.output, '');
  assert.deepEqual(json(file('good/report.json')), good);
  assert.match(read(file('good/site/' + solar.path)), /data-state="upcoming"/);
  fs.writeFileSync(file(asset), original);
  const rebuilt = stage(after, 'rejected', previous);
  assert.equal(rebuilt.report.lastPublishedAt, null);
  const site = file('rejected/site');
  const map = path.join(site, 'sitemap.xml');
  fs.writeFileSync(map, read(map).replace('</urlset>', '<url><loc>' + base + solar.path + '</loc></url></urlset>'));
  assert.throws(() => verifySite(site, registry, catalog, rebuilt.report, base), /sitemap.xml unexpected.*sonnenfinsternis/);
});

test('a simulated date, damaged inputs and an existing destination cannot produce a release', (t) => {
  const { file, stage } = sandbox(t);
  const simulated = stage(before, 'future', ['--at', after], false);
  assert.match(simulated.stderr, /offline report only/);
  assert.equal(simulated.output, '');
  assert.ok(!fs.existsSync(file('future')));
  const map = read(file('docs/sitemap.xml'));
  assert.match(stage(before, 'docs', [], false).stderr, /EEXIST/);
  assert.equal(read(file('docs/sitemap.xml')), map);

  write(file('bad.json'), { checkedAt: before, nextChangeAt: 'invalid', owners: {} });
  const bad = stage(before, 'invalid', ['--previous', 'bad.json', '--due'], false);
  assert.match(bad.stderr, /Invalid previous maintenance report/);
  fs.writeFileSync(file('events/catalog.json'), '{"events":');
  const broken = stage(before, 'invalid', [], false);
  assert.match(broken.stderr, /events\/catalog.json/);
  assert.equal(broken.output, '');
  assert.ok(!fs.existsSync(file('invalid')));
});

test('restoring earlier program files rebuilds at the current clock and preserves newer reservations', (t) => {
  const { file, stage } = sandbox(t);
  const template = file('tools/event-template.html');
  const earlier = read(template);
  fs.writeFileSync(template, earlier.replace('<header>', '<header class="new-layout">'));
  const current = structuredClone(registry);
  const old = 'ereignisse/2027/07/sonnenfinsternis.html';
  current.events[0].previousPaths.push(old);
  write(file('events/published.json'), current);
  stage(before, 'live');
  const previous = ['--previous', 'live/report.json'];
  fs.writeFileSync(template, earlier);
  const restored = stage(after, 'restored', previous);
  assert.equal(restored.report.checkedAt, after);
  const detail = read(file('restored/site/' + solar.path));
  assert.doesNotMatch(detail, /new-layout/);
  assert.match(detail, /data-state="archived"/);
  assert.equal(restored.report.months['2027/07'].moved[0].path, old);
  assert.match(read(file('restored/site/' + old)), /Termin geändert/);
  assert.ok(!read(file('restored/site/sitemap.xml')).includes('/2027/07/'));
  assert.deepEqual(json(file('events/published.json')), current);

  write(file('events/published.json'), registry);
  const invalid = stage(after, 'invalid', previous, false);
  assert.ok(invalid.stderr.includes(old));
  assert.ok(!fs.existsSync(file('invalid')));
  const changed = structuredClone(current);
  changed.events[0].id = 'reassigned';
  assert.throws(() => reportFor(changed, catalog, Date.parse(after), restored.report), /reassigned shared paths/);
});
