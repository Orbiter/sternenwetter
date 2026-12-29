// Offline publication registry. Only explicit confirmations can change reserved addresses.
const fs = require('node:fs');
const path = require('node:path');
const EventStatus = require('../docs/js/event-status.js');
const { siteRoot, publicUrl } = require('./site-urls.cjs');
require('../docs/js/time.js');

function check(ok, message) {
  if (!ok) throw Error(message);
}

function monthFor(at) {
  // The importer emits UTC instants. A calendar date has no timezone to convert.
  check(
    typeof at === 'string' && /^\d{4}-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?Z)?$/.test(at),
    'Expected a date or UTC timestamp: ' + at,
  );
  const t = Date.parse(at);
  check(Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === at.slice(0, 10), 'Invalid date: ' + at);
  if (at.length === 10) return at.slice(0, 7).replace('-', '/');
  const { year, month } = NightTime.parts(t, 'Europe/Berlin');
  return year + '/' + String(month).padStart(2, '0');
}

// A window can cross a local month or year boundary. Its end is exclusive.
function monthsFor(record) {
  const keys = new Set([monthFor(record.archive.at)]);
  for (const w of record.windows || []) {
    const first = monthFor(w.startsAt);
    const last = monthFor(new Date(Date.parse(w.endsAt) - 1).toISOString());
    for (let key = first; key <= last; ) {
      keys.add(key);
      if (key === last) break;
      const [y, m] = key.split('/').map(Number);
      key = m === 12 ? (y + 1) + '/01' : y + '/' + String(m + 1).padStart(2, '0');
    }
  }
  return keys;
}

function reference(event) {
  // Match the calendar's source dates for approximate oppositions and perihelia.
  const day = event.precision === 'DAY' || event.kind === 'minor' || event.basis === 'perihelion';
  return day ? event.at.slice(0, 10) : event.at;
}

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const text = (value) => typeof value === 'string' && value.trim().length > 0;
const slug = (value) => text(value) && slugPattern.test(value);

function validate(registry) {
  const ids = new Set(),
    catalogIds = new Set(),
    reserved = new Set();
  function claim(set, value) {
    check(text(value) && !set.has(value), 'Missing or duplicate reservation: ' + value);
    set.add(value);
  }
  for (const p of registry.events) {
    claim(ids, p.id);
    check(slug(p.id) && slug(p.slug) && p.slug !== 'index', 'Invalid ID or slug: ' + p.id);
    check(p.seriesId == null || slug(p.seriesId), 'Invalid series: ' + p.id);
    check(Array.isArray(p.catalogIds) && p.catalogIds.length, 'Missing catalog IDs: ' + p.id);
    for (const id of p.catalogIds) claim(catalogIds, id);
    if (p.windows != null) check(EventStatus.validWindows(p.windows), 'Invalid windows: ' + p.id);
    for (const key of ['checkedAt', 'reviewAt'])
      check(p[key] == null || Number.isFinite(EventStatus.utc(p[key])), 'Invalid ' + key + ': ' + p.id);
    check(text(p.archive?.title) && p.archive.sources?.length, 'Missing archive data: ' + p.id);
    for (const s of p.archive.sources)
      check(text(s.key) && text(s.name) && new URL(s.url).protocol === 'https:', 'Invalid source: ' + p.id);
    check(p.path?.startsWith('ereignisse/' + monthFor(p.archive.at) + '/'), 'Wrong publication month: ' + p.id);
    check(Array.isArray(p.previousPaths), 'Missing path history: ' + p.id);
    const validPath = new RegExp(
      '^ereignisse/[0-9]{4}/(?:0[1-9]|1[0-2])/' + p.slug + '(?:-(?:[2-9]|[1-9][0-9]+))?[.]html$',
    );
    for (const file of [p.path, ...p.previousPaths]) {
      claim(reserved, file);
      check(validPath.test(file), 'Invalid event path: ' + file);
    }
  }
  return reserved;
}

function allocate(reserved, record, at) {
  const dir = 'ereignisse/' + monthFor(at) + '/';
  // A correction back to an earlier month restores this event's own reservation.
  const existing = [record.path, ...record.previousPaths].find((file) => file?.startsWith(dir));
  if (existing) return existing;
  const base = dir + record.slug;
  let file = base + '.html';
  for (let i = 2; reserved.has(file); i++) file = base + '-' + i + '.html';
  reserved.add(file);
  return file;
}

function confirm(registry, catalog, changes) {
  const result = structuredClone(registry);
  const reserved = validate(result);
  const seen = new Set();
  // Only new reservations compete for names. Break ties by permanent ID, never by feed order.
  for (const change of [...changes].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    const { id, catalogId } = change;
    check(!seen.has(id), 'Multiple changes for ' + id);
    seen.add(id);
    const matches = catalog.events.filter((e) => e.id === catalogId);
    check(matches.length === 1, 'Missing or ambiguous catalog ID: ' + catalogId);
    const [event] = matches;
    check(!event.archived && !event.unverified && !event.withdrawn, 'Unconfirmed event: ' + catalogId);
    let record = result.events.find((p) => p.id === id);
    if (!record) {
      record = { id };
      if (change.seriesId != null) record.seriesId = change.seriesId;
      Object.assign(record, { slug: change.slug, catalogIds: [], previousPaths: [] });
      result.events.push(record);
    }
    check(change.slug == null || change.slug === record.slug, 'Cannot rename slug: ' + id);
    check(change.seriesId == null || change.seriesId === record.seriesId, 'Cannot change series: ' + id);
    const at = reference(event);
    // A changed prediction must never inherit the old observing times.
    if (record.archive?.at !== at || record.catalogIds[0] !== catalogId) {
      delete record.windows;
      record.checkedAt = null;
    }
    if (change.windows !== undefined) record.windows = structuredClone(change.windows);
    if (change.reviewAt !== undefined) record.reviewAt = change.reviewAt;
    if (change.withdrawn !== undefined) {
      check(typeof change.withdrawn === 'boolean', 'Invalid withdrawal: ' + id);
      record.withdrawn = change.withdrawn;
    }
    const file = allocate(reserved, record, at);
    if (record.path && record.path !== file)
      record.previousPaths = [...record.previousPaths.filter((old) => old !== file), record.path];
    record.path = file;
    record.catalogIds = [catalogId, ...record.catalogIds.filter((key) => key !== catalogId)];
    const sources = event.sources.map((key) => {
      const source = catalog.sources.find((s) => s.key === key);
      check(source?.ok, 'Unconfirmed source: ' + key);
      return { key, name: source.name, url: source.url };
    });
    record.archive = { title: change.title ?? record.archive?.title, at, sources };
  }
  return recordChecks(result, catalog, seen);
}

// Never infer a replacement from similar names or dates. Keep the saved snapshot on a mismatch.
function snapshot(p, catalog) {
  const matches = (catalog?.events ?? []).filter((e) => p.catalogIds.includes(e.id) && !e.archived);
  const [event] = matches;
  let issue = null;
  let checkedAt = p.checkedAt ?? null;
  if (p.withdrawn || event?.withdrawn) issue = 'withdrawn';
  else if (!event) issue = 'missing';
  else if (matches.length > 1 || event.id !== p.catalogIds[0]) issue = 'ambiguous';
  else if (event.unverified) issue = 'unverified';
  else if (reference(event) !== p.archive.at) issue = 'date changed';
  else if (!p.archive.sources.every((s) => event.sources?.includes(s.key))) issue = 'missing source';
  else {
    // All required feeds must have succeeded since a review deadline, including both JPL feeds.
    const times = event.sources.map((key) => {
      const report = catalog.sources?.find((s) => s.key === key);
      return report?.ok === true ? EventStatus.utc(report.checked) : NaN;
    });
    const complete = Math.min(...times);
    if (!Number.isFinite(complete) || (checkedAt && complete < EventStatus.utc(checkedAt)))
      issue = 'unverified source';
    else checkedAt = new Date(complete).toISOString();
  }
  return {
    windows: p.windows,
    checkedAt,
    reviewAt: p.reviewAt ?? null,
    verified: !issue,
    issue,
    matches: matches.map((e) => e.id),
  };
}

// Persist successful checks only on import or explicit confirmation. A build is read-only.
function recordChecks(registry, catalog, selection) {
  validate(registry);
  const result = structuredClone(registry);
  for (const p of result.events) {
    if (selection && !selection.has(p.id)) continue;
    const current = snapshot(p, catalog);
    if (!current.verified) continue;
    p.checkedAt = current.checkedAt;
    if (p.reviewAt && EventStatus.utc(p.checkedAt) >= EventStatus.utc(p.reviewAt)) p.reviewAt = null;
  }
  return result;
}

function review(registry, catalog, now) {
  validate(registry);
  const issues = [];
  for (const p of registry.events) {
    const data = snapshot(p, catalog);
    const status = now === undefined ? null : EventStatus.evaluate(data, now);
    if (status && status.state !== 'unconfirmed') continue;
    const reason = data.issue || status?.reason;
    if (reason) issues.push({ id: p.id, reason, matches: data.matches });
  }
  return issues;
}

function reportIssues(registry, catalog, now) {
  for (const issue of review(registry, catalog, now))
    console.warn('Review event:', issue.id, issue.reason, ...issue.matches);
}

function saveRegistry(file, registry) {
  const json = JSON.stringify(registry, null, 2) + '\n';
  if (fs.readFileSync(file, 'utf8') === json) return;
  fs.writeFileSync(file + '.tmp', json);
  fs.renameSync(file + '.tmp', file);
}

const escapeHTML = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
function sourceLinks(record) {
  return record.archive.sources
    .map((s) => `<a href="${escapeHTML(s.url)}" rel="noreferrer">${escapeHTML(s.name)}</a>`)
    .join('<br>');
}

function writeNotices(registry, output, base = siteRoot()) {
  validate(registry);
  for (const p of registry.events) {
    if (!p.previousPaths.length) continue;
    const title = escapeHTML(p.archive.title);
    const date = NightTime.fmt(Date.parse(p.archive.at), 'Europe/Berlin', { dateStyle: 'long' });
    for (const old of p.previousPaths) {
      const relative = (target) => path.posix.relative(path.posix.dirname(old), target);
      const canonical = escapeHTML(publicUrl(old, base));
      const file = path.join(output, old);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const html = [
        '<!doctype html><html lang="de"><head><meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        '<meta name="robots" content="noindex">',
        '<link rel="canonical" href="' + canonical + '">',
        '<link rel="stylesheet" href="' + relative('ereignisse.css') + '">',
        '<title>Termin geändert · ' + title + ' · Sternenwetter</title></head>',
        '<body data-state="moved"><main class="wrap notice"><h1>Termin geändert</h1>',
        '<p>Das Ereignis findet in einem anderen Monat statt. Hier geht es zum korrigierten Termin.</p>',
        '<p><a href="' + relative(p.path) + '">' + title + ' · ' + date + '</a></p>',
        '<p>Quellen<br>' + sourceLinks(p) + '</p>',
        '<p><a href="' + relative('ereignisse/index.html') + '">Alle Himmelsereignisse</a></p>',
        '</main></body></html>',
        '',
      ];
      fs.writeFileSync(file, html.join('\n'));
    }
  }
}

module.exports = {
  monthFor, monthsFor, validate, confirm, snapshot, recordChecks, saveRegistry, review, reportIssues, writeNotices, sourceLinks, escapeHTML,
};

if (require.main === module) {
  const args = process.argv.slice(2);
  check(
    !args.length || (args.length === 2 && args[0] === '--apply'),
    'Usage: node tools/event-paths.cjs [--apply changes.json]',
  );
  const file = path.resolve(__dirname, '../events/published.json');
  const catalog = require('../events/catalog.json');
  let registry = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (args.length) {
    const changes = JSON.parse(fs.readFileSync(args[1], 'utf8'));
    registry = confirm(registry, catalog, changes);
    saveRegistry(file, registry);
  }
  const now = Date.now();
  for (const p of registry.events) console.log(p.id, p.path, EventStatus.evaluate(snapshot(p, catalog), now).state);
  reportIssues(registry, catalog, now);
}
