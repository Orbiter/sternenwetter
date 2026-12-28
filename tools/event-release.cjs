// GitHub Pages release receipts live on a separate, append-only branch.
// No checkout, index changes or commits to the source branch.
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { utc } = require('../docs/js/event-status.js');
const ref = 'refs/heads/event-releases';
const git = (args, input) => execFileSync('git', args, { input, encoding: 'utf8' }).trim();

function latest() {
  if (!git(['ls-remote', '--refs', 'origin', ref])) return { report: null };
  // Keep the disposable Actions checkout small without turning a full local clone into a shallow one.
  const depth = git(['rev-parse', '--is-shallow-repository']) === 'true' ? ['--depth=1'] : [];
  git(['fetch', '--quiet', '--no-tags', ...depth, 'origin', ref]);
  const head = git(['rev-parse', 'FETCH_HEAD']);
  const report = JSON.parse(git(['show', head + ':report.json']));
  if (!Number.isFinite(utc(report?.lastPublishedAt)) || !report.digest || !report.owners)
    throw Error('Invalid event-releases/report.json');
  return { head, report };
}

function record(candidate, deployedAt) {
  const { head, report } = latest();
  if (candidate.lastPublishedAt !== (report?.lastPublishedAt ?? null) ||
      !(utc(candidate.checkedAt) > (report ? utc(report.checkedAt) : 0)))
    throw Error('Outdated report. Rebuild from the latest release.');
  if (candidate.digest !== report?.digest) {
    if (!(utc(deployedAt) >= utc(candidate.checkedAt))) throw Error('Missing successful Pages deployment');
    candidate.lastPublishedAt = deployedAt;
    candidate.publishedRevision = candidate.revision;
  } else {
    candidate.publishedRevision = report.publishedRevision;
  }
  const blob = git(['hash-object', '-w', '--stdin'], JSON.stringify(candidate, null, 2) + '\n');
  const tree = git(['mktree'], '100644 blob ' + blob + '\treport.json\n');
  const commit = git(['-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com',
    'commit-tree', tree, ...(head ? ['-p', head] : []), '-m', 'Event check ' + candidate.checkedAt]);
  git(['push', '--quiet', 'origin', commit + ':' + ref]);
  console.log('Last successful publication:', candidate.lastPublishedAt);
}

if (require.main === module) {
  const [action, file, deployedAt] = process.argv.slice(2);
  if (action === 'read') console.log(JSON.stringify(latest().report));
  else if (action === 'record') record(JSON.parse(fs.readFileSync(file, 'utf8')), deployedAt);
  else throw Error('Expected read or record');
}
