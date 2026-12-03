import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium, devices, webkit } from 'playwright';

const output = process.env.HANA_PAGES_URL ? 'pages-evidence' : 'test-artifacts/pages';
const root = resolve('public-site');
const mime = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    assert.ok(url.pathname.startsWith('/hana-focus/'));
    const file = resolve(root, decodeURIComponent(url.pathname.slice(12)) || 'index.html');
    assert.ok(file.startsWith(root + sep));
    const bytes = await readFile(file);
    response.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
    response.end(bytes);
  } catch {
    response.writeHead(404).end();
  }
});
if (!process.env.HANA_PAGES_URL) await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = process.env.HANA_PAGES_URL || 'http://127.0.0.1:' + server.address().port + '/hana-focus/';
const profiles = [
  ['android-360', chromium, { ...devices['Pixel 7'], viewport: { width: 360, height: 800 } }],
  ['iphone-390', webkit, { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }],
  ['android-412', chromium, { ...devices['Pixel 7'], viewport: { width: 412, height: 915 } }],
  ['desktop-chrome', chromium, { viewport: { width: 1440, height: 900 } }],
];
const routes = [
  ['home', ''],
  ['workspace', 'workspace.html'],
  ['office', 'ai-office.html'],
  ['social-editor', 'social-editor.html'],
  ['business-hq', 'workspace.html', 'business-hq'],
  ['calendar', 'workspace.html', 'calendar'],
  ['reservations', 'workspace.html', 'orders'],
  ['agent-center', 'agent-center.html'],
  ['visual-library', 'visual-library.html'],
  ['newsletter', 'newsletter.html'],
];
const evidence = { base, productionLogin: 'unverified', mode: 'browser emulation', checks: [] };
await mkdir(output, { recursive: true });

async function checkRoute(context, profile, [name, route, view]) {
  const page = await context.newPage();
  const errors = [];
  const archiveReads = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    const url = new URL(response.url());
    if (response.status() >= 400 && response.url().startsWith(base)) {
      errors.push(response.status() + ' ' + url.pathname);
    }
    if (name === 'social-editor' && url.pathname.endsWith('/latest.json')) archiveReads.push(url.pathname);
  });
  const screenshot = profile + '-' + name + '.png';
  const check = { profile, name, screenshot };
  evidence.checks.push(check);
  try {
    const response = await page.goto(new URL(route, base).href, { waitUntil: 'load' });
    assert.equal(response?.status(), 200);
    if (process.env.HANA_PAGES_URL) {
      const version = await page.request.get(new URL('version.json?browser=' + process.env.GITHUB_RUN_ID, base).href);
      assert.equal(version.status(), 200);
      assert.equal((await version.json()).commit_sha, process.env.GITHUB_SHA);
    }
    if (view) {
      await page.locator('nav.tiles [data-view="' + view + '"]').click();
      await page.waitForURL('**#' + view);
    }
    if (name === 'business-hq') {
      await page.getByRole('heading', { name: '登入以開啟 Business HQ' }).waitFor();
    }
    if (name === 'workspace' || name === 'office') {
      await page.locator('#office-email').waitFor();
      assert.equal(await page.locator('#office-private').isVisible(), false);
    }
    if (name === 'calendar') {
      await page.locator('#hana-month-calendar').waitFor();
      await page.getByRole('button', { name: '下月', exact: true }).click();
    }
    if (name === 'social-editor') {
      const status = page.locator('#hq-state');
      await status.getByText('請先登入 HANA FOCUS，再返回此頁。', { exact: true }).waitFor();
      await page.locator('#hq-date').fill('2026-11-01');
      await page.locator('#hq-refresh').click();
      await page.reload({ waitUntil: 'load' });
      await status.getByText('請先登入 HANA FOCUS，再返回此頁。', { exact: true }).waitFor();
      assert.equal(await page.locator('#hq-results > *').count(), 0);
      assert.deepEqual(archiveReads, []);
    }
    if (profile === 'desktop-chrome' && name === 'workspace') {
      await page.evaluate(async () => {
        const registration = await navigator.serviceWorker.ready;
        await registration.update();
      });
      const cacheName = 'hana-workspace-' + process.env.GITHUB_SHA;
      if (process.env.HANA_PAGES_URL) {
        await page.waitForFunction(async key => {
          const names = (await caches.keys()).filter(name => name.startsWith('hana-workspace-'));
          return names.length === 1 && names[0] === key;
        }, cacheName);
      }
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Unexpected horizontal overflow');
    assert.deepEqual(errors, []);
    check.status = 'passed';
  } catch (error) {
    check.status = 'failed';
    check.reason = error.message;
  } finally {
    await page.screenshot({ path: output + '/' + screenshot, fullPage: true, timeout: 10000 })
      .catch(() => { delete check.screenshot; });
    await page.close();
  }
}
try {
  for (const [profile, engine, options] of profiles) {
    const browser = await engine.launch(profile === 'desktop-chrome' ? { channel: 'chrome' } : {});
    try {
      const context = await browser.newContext({ ...options, timezoneId: 'Asia/Taipei' });
      for (const route of routes) await checkRoute(context, profile, route);
    } finally {
      await browser.close();
    }
  }
} finally {
  server.close();
  await writeFile(output + '/browser-results.json', JSON.stringify(evidence, null, 2));
}
for (const check of evidence.checks) console.log(check.profile, check.name, check.status, check.reason ?? '');
assert.ok(evidence.checks.every(check => check.status === 'passed'), 'Pages browser acceptance failed');
