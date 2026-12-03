import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';

const { GITHUB_SHA, GITHUB_RUN_ID } = process.env;
const base = 'https://h-s017.github.io/hana-focus/';
let lastError;
let deployedVersion;
for (let attempt = 0; attempt < 20; attempt++) {
  try {
    const response = await fetch(new URL('version.json?run=' + GITHUB_RUN_ID + '-' + attempt, base), {
      headers: { 'Cache-Control': 'no-cache' },
      signal: AbortSignal.timeout(10000),
    });
    assert.equal(response.status, 200);
    const version = await response.json();
    assert.equal(version.commit_sha, GITHUB_SHA);
    assert.equal(version.workflow_run_id, GITHUB_RUN_ID);
    assert.equal(version.build_status, 'validated');
    deployedVersion = version;
    lastError = undefined;
    break;
  } catch (error) {
    lastError = error;
    if (attempt < 19) await wait(6000);
  }
}
if (lastError) throw lastError;

// Probe with the site's published anonymous key. Keep response rows out of
// logs and evidence. A deployment with anonymous read access fails acceptance.
const client = await readFile('js/office-client.mjs', 'utf8');
const [, databaseUrl, publicKey] = client.match(/createClient\('(https:\/\/[^']+)','(sb_publishable_[^']+)'/) ?? [];
assert.ok(databaseUrl && publicKey, 'Could not identify public Supabase configuration');
for (const table of ['hana_tasks', 'hana_task_runs']) {
  const response = await fetch(new URL('/rest/v1/' + table + '?select=id&limit=1', databaseUrl), {
    headers: { apikey: publicKey },
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 200) {
    const rows = await response.json();
    assert.ok(Array.isArray(rows) && rows.length === 0, 'Anonymous table access returned records');
  } else {
    assert.ok([401, 403].includes(response.status), 'Anonymous access check returned HTTP ' + response.status);
  }
}
console.log(JSON.stringify(deployedVersion));
