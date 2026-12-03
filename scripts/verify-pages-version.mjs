import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';

const { GITHUB_SHA, GITHUB_RUN_ID } = process.env;
const base = 'https://h-s017.github.io/hana-focus/';
let lastError;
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
    console.log(JSON.stringify(version));
    lastError = undefined;
    break;
  } catch (error) {
    lastError = error;
    if (attempt < 19) await wait(6000);
  }
}
if (lastError) throw lastError;
