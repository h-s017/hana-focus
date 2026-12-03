import { readFileSync, writeFileSync } from 'node:fs';
const { GITHUB_SHA, GITHUB_RUN_ID } = process.env;
writeFileSync('public-site/version.json', JSON.stringify({
  release_version: GITHUB_SHA.slice(0, 12),
  commit_sha: GITHUB_SHA,
  deployed_at: new Date().toISOString(),
  workflow_run_id: GITHUB_RUN_ID,
  build_status: 'validated',
}, null, 2) + '\n');
const worker = 'public-site/sw.js';
writeFileSync(worker, readFileSync(worker, 'utf8').replace(
  /const CACHE='hana-workspace-[^']+'/,
  "const CACHE='hana-workspace-" + GITHUB_SHA + "'",
));
writeFileSync('public-site/.nojekyll', '');
