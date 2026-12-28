// A check stages a complete site. Only the publisher can acknowledge a successful deployment.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { parseArgs } = require('node:util');
const { evaluate, utc } = require('../docs/js/event-status.js');
const { validate, monthsFor, snapshot } = require('./event-paths.cjs');
const { verifySite } = require('./verify-site.cjs');
const guides = require('./event-guides.cjs');
const project = path.resolve(__dirname, '..');
const iso = (ms) => new Date(ms).toISOString();

function changesSince(previous, months) {
  const changes = {};
  const byPath = (month) => new Map(Object.values(month || {}).flat().map((entry) => [entry.path, entry]));
  for (const month of [...new Set([...Object.keys(previous), ...Object.keys(months)])].sort()) {
    const before = byPath(previous[month]), after = byPath(months[month]);
    const differences = [];
    for (const path of new Set([...before.keys(), ...after.keys()])) {
      const old = before.get(path), current = after.get(path);
      const state = (entry) => entry ? entry.state || 'moved' : null;
      const from = state(old), to = state(current);
      // Older reports have only the state and deadline. Avoid inventing edits during migration.
      const fields = ['to', 'reason', 'nextChangeAt'];
      if (old?.title) fields.push('title', 'at', 'windows', 'catalogId', 'checkedAt', 'reviewAt', 'sources');
      const changed = old && current ? fields.filter((key) => JSON.stringify(old[key]) !== JSON.stringify(current[key])) : [];
      if (from === to && !changed.length) continue;
      differences.push({ id: (current || old).id, path, from, to, changed, destination: current?.to });
    }
    if (differences.length) changes[month] = differences;
  }
  return changes;
}

function reportFor(registry, catalog, now, previous) {
  validate(registry);
  const months = {};
  const owners = {};
  const overdue = [];
  const earliest = new Map();
  let next = Infinity;
  function month(key) {
    return months[key] ??= { open: [], moved: [], unconfirmed: [], archived: [] };
  }
  for (const p of registry.events) {
    const data = snapshot(p, catalog);
    const status = evaluate(data, now);
    const entry = {
      id: p.id, path: p.path, state: status.state, title: p.archive.title, at: p.archive.at,
      windows: data.windows, catalogId: p.catalogIds[0], checkedAt: data.checkedAt, reviewAt: data.reviewAt,
      sources: p.archive.sources.map((s) => s.key),
    };
    if (p.seriesId && status.canPlan) {
      const start = status.remaining[0].startsAt;
      const other = earliest.get(p.seriesId);
      if (!other || start < other.start || (start === other.start && Date.parse(entry.at) < Date.parse(other.at)))
        earliest.set(p.seriesId, { start, path: p.path, at: entry.at });
    }
    if (status.nextChangeAt !== null) {
      next = Math.min(next, status.nextChangeAt);
      entry.nextChangeAt = iso(status.nextChangeAt);
    }
    if (status.state === 'unconfirmed') entry.reason = status.reason;
    if (p.reviewAt && utc(p.reviewAt) <= now && status.state !== 'archived')
      overdue.push({ id: p.id, path: p.path, reviewAt: p.reviewAt });
    for (const key of monthsFor(p)) month(key)[status.canPlan ? 'open' : status.state].push(entry);
    owners[p.path] = p.id;
    for (const old of p.previousPaths) {
      owners[old] = p.id;
      month(old.split('/').slice(1, 3).join('/')).moved.push({ id: p.id, path: old, to: p.path });
    }
  }
  // The current branch may contain older program code. Never roll back the address book with it.
  if (previous) {
    const lost = Object.keys(previous.owners).filter((file) => owners[file] !== previous.owners[file]);
    if (lost.length) throw Error('events/published.json lost or reassigned shared paths: ' + lost.join(', '));
  }
  const due = previous?.nextChangeAt;
  return {
    checkedAt: iso(now),
    lastPublishedAt: previous?.lastPublishedAt ?? null,
    missedChangeAt: due && utc(due) < now ? due : null,
    nextChangeAt: Number.isFinite(next) ? iso(next) : null,
    overdueReviews: overdue,
    months: Object.fromEntries(Object.entries(months).sort(([a], [b]) => a.localeCompare(b))),
    changes: changesSince(previous?.months || {}, months),
    guides: Object.fromEntries(Object.keys(guides).map((id) =>
      ['wissen/' + id + '.html', earliest.get(id)?.path || 'index.html#special'])),
    owners,
  };
}

// A missed daily check remains due until the next successful run, even after the last event.
function isDue(previous, now, revision) {
  if (!previous || previous.revision !== revision) return true;
  const daily = utc(previous.checkedAt) + 24 * 60 * 60 * 1000;
  const transition = previous.nextChangeAt === null ? Infinity : utc(previous.nextChangeAt);
  return now >= Math.min(daily, transition);
}

function load(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw Error(file + ' ' + error.message);
  }
}

function prepare(dir, previous, revision, clock = Date.now) {
  // Always start again in an empty directory. An interrupted or rejected build is never uploaded.
  fs.mkdirSync(dir);
  const work = fs.mkdtempSync(path.join(dir, 'work-'));
  try {
    const registry = load(path.join(project, 'events/published.json'));
    const catalog = load(path.join(project, 'events/catalog.json'));
    const now = clock();
    const report = reportFor(registry, catalog, now, previous);
    const site = execFileSync(process.execPath, ['tools/build.cjs', '--at', iso(now)], {
      cwd: project, env: { ...process.env, TMPDIR: work, TEMP: work, TMP: work },
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'],
    }).trim();
    if (path.dirname(site) !== work) throw Error('Unexpected preview directory ' + site);
    Object.assign(report, verifySite(site, registry, catalog, report, process.env.SITE_URL || 'https://sternenwetter.de/'));
    // A daily recheck should keep the last published changes visible.
    if (report.digest === previous?.digest && previous.changes) report.changes = previous.changes;
    report.revision = revision;
    if (utc(report.nextChangeAt) <= clock()) throw Error('Deadline passed during build: ' + report.nextChangeAt);
    fs.renameSync(site, path.join(dir, 'site'));
    fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    return report;
  } catch (error) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw error;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

async function refresh() {
  try {
    await require('./update-events.cjs').update();
  } catch (error) {
    if (error.code !== 'NO_EVENT_DATA') throw error;
    console.warn(error.message, 'Continuing offline. Source checks remain unchanged.');
  }
}

async function main() {
  const { values } = parseArgs({ options: {
    at: { type: 'string' }, previous: { type: 'string' }, stage: { type: 'string' },
    due: { type: 'boolean' }, refresh: { type: 'boolean' },
  } });
  if (values.at !== undefined && (!Number.isFinite(utc(values.at)) || values.stage || values.refresh || values.due))
    throw Error('Use --at with a UTC timestamp for an offline report only.');
  const clock = values.at ? () => utc(values.at) : Date.now;
  const previous = values.previous ? load(values.previous) : null;
  if (previous && (!Number.isFinite(utc(previous.checkedAt)) || !previous.owners ||
      (previous.nextChangeAt !== null && !Number.isFinite(utc(previous.nextChangeAt)))))
    throw Error('Invalid previous maintenance report: ' + values.previous);
  const revision = process.env.GITHUB_SHA || null;
  if (values.due && !values.refresh && !isDue(previous, clock(), revision)) {
    console.log('No maintenance due. Next transition:', previous.nextChangeAt || 'none');
    return;
  }
  if (values.refresh) await refresh();
  const temp = values.stage ? null : fs.mkdtempSync(path.join(os.tmpdir(), 'event-check-'));
  const dir = temp ? path.join(temp, 'candidate') : path.resolve(values.stage);
  try {
    let report;
    try {
      report = prepare(dir, previous, revision, clock);
    } catch (error) {
      console.error(error.message, '\nRetrying once with a fresh build.');
      report = prepare(dir, previous, revision, clock);
    }
    if (report.missedChangeAt) console.warn('Catching up after', report.missedChangeAt);
    console.log(JSON.stringify(report, (key, value) => key === 'expectedFiles' ? undefined : value, 2));
    if (values.stage && process.env.GITHUB_OUTPUT)
      fs.appendFileSync(process.env.GITHUB_OUTPUT, 'changed=' + (report.digest !== previous?.digest) +
        '\nnext=' + (report.nextChangeAt || '') + '\n');
  } finally {
    if (temp) fs.rmSync(temp, { recursive: true, force: true });
  }
}

module.exports = { reportFor, isDue };
if (require.main === module) main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
