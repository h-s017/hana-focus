import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const [run, reason, ...extra] = process.argv.slice(2);
assert.match(run ?? '', /^[1-9][0-9]*$/);
assert.ok(reason?.trim() && !extra.length, 'Provide an approved rollback reason');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const api = path => JSON.parse(execFileSync('gh', ['api', 'repos/h-s017/hana-focus/' + path], { encoding: 'utf8' }));
assert.equal(git('status', '--porcelain'), '', 'Use a clean rollback branch');
const branch = git('branch', '--show-current');
assert.match(branch, /^rollback\//);
const release = api('actions/runs/' + run);
assert.equal(release.path, '.github/workflows/hana-focus-preview.yml');
assert.equal(release.repository.full_name, 'h-s017/hana-focus');
assert.equal(release.head_repository.full_name, release.repository.full_name);
assert.equal(release.head_branch, 'hana-focus-preview');
assert.ok(['push', 'workflow_dispatch'].includes(release.event));
assert.equal(release.conclusion, 'success');
assert.match(release.head_sha, /^[a-f0-9]{40}$/);
const { jobs } = api('actions/runs/' + run + '/attempts/' + release.run_attempt + '/jobs?per_page=100');
for (const name of ['deploy', 'acceptance', 'record']) {
  assert.ok(jobs.some(job => job.name === name && job.conclusion === 'success'), name);
}
const from = git('rev-parse', 'HEAD');
git('merge-base', '--is-ancestor', release.head_sha, from);

// Restore presentation only. The current release policy and validation remain
// the entry point for this PR. A rollback involving integrations is reviewed separately.
git('restore', '--staged', '--worktree', '--source=' + release.head_sha, '--',
  'index.html', 'workspace.html', 'ai-office.html', 'agent-center.html',
  'social-editor.html', 'visual-library.html', 'manifest.webmanifest', 'sw.js', 'icons', ':(glob)js/*.css');
const directory = 'ops/pages-rollbacks';
mkdirSync(directory, { recursive: true });
const receipt = directory + '/' + run + '-' + from.slice(0, 12) + '.json';
writeFileSync(receipt, JSON.stringify({
  prepared_at: new Date().toISOString(),
  from_commit: from,
  restored_from_commit: release.head_sha,
  verified_run_id: run,
  reason: reason.trim(),
}, null, 2) + '\n', { flag: 'wx' });
git('add', '--', receipt);
console.log('Rollback prepared from verified run ' + run + '. Review the staged changes before creating the rollback PR.');
