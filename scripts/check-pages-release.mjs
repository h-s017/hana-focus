import { execFileSync } from 'node:child_process';

// This immutable starting point recognizes the reviewed repository state at the
// time automatic Pages publication was authorized. It grants no backend access.
const baseline = process.env.HANA_PAGES_REVIEWED_BASELINE ||
  '180c4addb234fe59678630ad4a42699d69ab41d9';
const target = process.env.GITHUB_SHA;
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const isSha = value => /^[a-f0-9]{40}$/.test(value ?? '');
if (!isSha(baseline) || !isSha(target) || git('rev-parse', 'HEAD').trim() !== target) {
  throw new Error('Expected a checked-out release SHA and an approved baseline SHA');
}
git('merge-base', '--is-ancestor', baseline, target);

// Limit automatic release to ordinary public presentation and release tooling.
// Backend, data, integration code and unknown paths require an independent review.
const presentation = /^(?:index|workspace|ai-office|agent-center|social-editor|visual-library)\.html$|^manifest\.webmanifest$|^sw\.js$|^icons\/|^js\/[^/]+\.css$/;
const rollbackReceipt = /^ops\/pages-rollbacks\/[0-9]+-[a-f0-9]{12}\.json$/;
const tooling = /^(?:README\.md|ops\/(?:PAGES_RELEASE|SKILL_ARCHIVE_STATUS)\.md|scripts\/(?:build-office-site|build-business-skills|check-pages-release|verify-pages-version|stamp-pages-version|prepare-pages-rollback)\.mjs|scripts\/validate-(?:pwa|pages-assets)\.py|tests\/office\/pages-browser\.mjs|tests\/business-hq\/browser\.mjs|\.github\/workflows\/(?:hana-focus-preview|office-validation|office-release-readiness|pwa-validate|social-editor)\.yml)$/;
const changed = git('diff', '--no-renames', '--name-only', '-z', baseline, target)
  .split('\0').filter(Boolean);
const restricted = changed.filter(file => !presentation.test(file) && !tooling.test(file) && !rollbackReceipt.test(file));
if (restricted.length) {
  console.error('Independent review required for these changed paths:', JSON.stringify(restricted));
  process.exitCode = 1;
}
