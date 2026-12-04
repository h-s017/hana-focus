import {chromium,request} from 'playwright';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {sampleCenters} from './center-fixtures.mjs';
const cfg=JSON.parse(await readFile('/tmp/hana-hq-local-env.json','utf8'));
const users=JSON.parse(await readFile('/tmp/hana-hq-local-users.json','utf8'));
const transport=await request.newContext({ignoreHTTPSErrors:false,...(process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const cache=new Map();
 // Actual pinned Supabase SDK over verified TLS; no mocked Auth, RPC or HQ API.
 await page.route('https://cdn.jsdelivr.net/**',async route=>{const url=route.request().url();if(!cache.has(url)){const r=await transport.get(url);assert.equal(r.status(),200);cache.set(url,{body:await r.body(),headers:r.headers(),status:r.status()});}await route.fulfill(cache.get(url));});
 await page.goto(cfg.url+'/workspace.html#work',{waitUntil:'domcontentloaded'});
 const entry=page.locator('nav.tiles [data-view=business-hq]');
 await entry.click();
 await page.getByRole('heading',{name:'登入以開啟 Business HQ',exact:true}).waitFor();
 const signIn=()=>page.evaluate(async({email,password})=>{const {db}=await import('/js/office-client.mjs');const {error}=await db.auth.signInWithPassword({email,password});if(error)throw Error('Isolated real login failed');},{email:users.a.email,password:users.a.password});
 await signIn();
 const root=page.locator('#office-focus');await root.getByRole('heading',{name:'HANA BUSINESS HQ｜企業經營總部',exact:true}).waitFor();
 const daily=page.locator('#hana-daily-agenda');if(await daily.isVisible())await daily.getByRole('button',{name:'關閉今日待辦',exact:true}).click();
 assert.equal(await root.getByLabel('處理方式',{exact:true}).isVisible(),true);
 await root.getByRole('button',{name:'核對公司來源並建立商機草稿',exact:true}).waitFor();
 await root.locator('.hq-results').getByRole('heading',{name:'Mozilla',exact:true}).waitFor();
 const goal='瀏覽器實際持久化與審核驗證 '+randomUUID();
 await root.getByLabel('商機開發目標',{exact:true}).fill(goal);
 await root.getByLabel('產業',{exact:true}).fill('Internet');await root.getByLabel('區域',{exact:true}).fill('全球');await root.getByLabel('希望提供的服務',{exact:true}).fill('品牌研究');
 await root.getByLabel('公司來源（每行：公司名稱 | 官網 | 來源網址）',{exact:true}).fill('Mozilla | https://www.mozilla.org/ | https://www.mozilla.org/en-US/about/');
 await root.getByRole('button',{name:'核對公司來源並建立商機草稿',exact:true}).click();
 const row=root.locator('.hq-run').filter({has:page.getByRole('heading',{name:goal,exact:true})});
 await row.getByText('狀態：待 HANA 審核',{exact:true}).waitFor({timeout:30000});
 assert.equal(await root.locator('.hq-opportunity').filter({has:page.getByRole('heading',{name:'Mozilla',exact:true})}).count(),1);
 const requestReceipt=await page.evaluate(()=>Object.entries(sessionStorage).find(([k])=>k.startsWith('hana-hq-request:'))?.[1]);assert.ok(requestReceipt);assert.ok(!requestReceipt.includes('Mozilla'));
 const csv=page.waitForEvent('download');await root.getByRole('button',{name:'匯出有來源商機 CSV',exact:true}).click();const dl=await csv;await dl.saveAs('test-artifacts/hq-browser-export.csv');
 const future=new Date(Date.now()+86400000*7+8*3600000).toISOString().slice(0,16);await root.getByLabel('下次追蹤：Mozilla',{exact:true}).fill(future);
 const saved=page.waitForResponse(r=>r.url().endsWith('/functions/v1/hana-automation')&&r.request().postDataJSON()?.action==='hq_followup');await root.locator('.hq-opportunity').filter({has:page.getByRole('heading',{name:'Mozilla',exact:true})}).getByRole('button',{name:'儲存追蹤日期',exact:true}).click();assert.equal((await saved).status(),200);
 for(const width of [320,390,820]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'HQ horizontal overflow '+width);}
 await page.setViewportSize({width:390,height:900});await page.screenshot({path:'test-artifacts/hq-real-browser-mobile.png',fullPage:true});
 await page.reload({waitUntil:'domcontentloaded'});await root.locator('.hq-results').getByRole('heading',{name:'Mozilla',exact:true}).waitFor();
 assert.equal(await root.getByLabel('下次追蹤：Mozilla',{exact:true}).inputValue(),future);
 await row.getByText('狀態：待 HANA 審核',{exact:true}).waitFor();
 page.once('dialog',d=>d.accept());await row.getByRole('button',{name:'退回這批草稿',exact:true}).click();await row.getByText('狀態：已退回',{exact:true}).waitFor();
 await row.getByRole('button',{name:'連線恢復後重試',exact:true}).click();await row.getByText('狀態：待 HANA 審核',{exact:true}).waitFor({timeout:30000});
 page.once('dialog',d=>d.accept());await row.getByRole('button',{name:'核准這批內部草稿',exact:true}).click();await row.getByText('狀態：內部核准・未寄送',{exact:true}).waitFor();
 await page.locator('nav.tiles [data-view=church]').click();await root.getByRole('heading',{name:'教會工作',exact:true}).waitFor();assert.equal(await root.locator('.business-hq').isVisible(),false);assert.equal(await root.locator('.hq-results').isVisible(),false);assert.equal(await root.getByLabel('新增雲端工作',{exact:true}).inputValue(),'');
 await entry.click();await root.locator('.hq-results').getByRole('heading',{name:'Mozilla',exact:true}).waitFor();
 await page.locator('#office-logout').click();await page.locator('#office-private').waitFor({state:'hidden'});assert.equal(await root.textContent(),'');assert.equal(await page.evaluate(()=>Object.keys(sessionStorage).some(k=>k.startsWith('hana-hq-request:'))),false);
 await signIn();await root.locator('.hq-results').getByRole('heading',{name:'Mozilla',exact:true}).waitFor();await row.getByText('狀態：內部核准・未寄送',{exact:true}).waitFor();
 const viewportChecks=[],centerChecks=[];
 const picker=root.getByLabel('處理方式',{exact:true});
 const dimensions=[{width:360,height:800},{width:390,height:844},{width:412,height:915},{width:1280,height:900}];
 for(const viewport of dimensions){
  await page.setViewportSize(viewport);
  for(const id of ['sales-marketing',...Object.keys(sampleCenters)]){
   await picker.selectOption(id);
   assert.equal(await root.getByLabel('產業',{exact:true}).isVisible(),id==='sales-marketing');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id+' horizontal overflow '+viewport.width);
   if(id==='sales-marketing'||viewport.width!==390)continue;
   const {facts}=sampleCenters[id];
   const title='瀏覽器中心驗收 '+id;
   await root.getByLabel('中心任務目標',{exact:true}).fill(title);
   for(const [key,value] of Object.entries(facts)){
    const input=root.locator('[name=hq_'+key+']');
    if(await input.evaluate(node=>node.tagName==='SELECT'))await input.selectOption(String(value));
    else await input.fill(String(value));
   }
   await root.getByRole('button',{name:'執行中心任務',exact:true}).click();
   const result=root.locator('.hq-run').filter({has:page.getByRole('heading',{name:title,exact:true})});
   await result.getByText('狀態：待 HANA 審核',{exact:true}).waitFor();
   await result.getByText('來源、工具與版本紀錄',{exact:true}).click();
   if(id==='research-development')await result.getByRole('link',{name:/fda\.gov/}).waitFor();
   await result.getByLabel('審核意見：'+title).fill('瀏覽器合成驗收');
   page.once('dialog',d=>d.accept());await result.getByRole('button',{name:'核准這批內部草稿',exact:true}).click();
   await result.getByText('狀態：內部核准・未寄送',{exact:true}).waitFor();
   await result.getByText(/瀏覽器合成驗收/).waitFor();
   centerChecks.push(id);
  }
  const image='hq-centers-'+viewport.width+'x'+viewport.height+'.png';
  await page.screenshot({path:'test-artifacts/'+image,fullPage:false});viewportChecks.push({...viewport,image});
 }
 await picker.selectOption('financial-management');
 await root.getByRole('button',{name:'建立新的中心任務',exact:true}).click();
 await root.getByLabel('中心任務目標',{exact:true}).fill('瀏覽器缺漏驗收');
 await root.locator('[name=hq_revenue]').fill('');
 await root.getByRole('button',{name:'執行中心任務',exact:true}).click();
 const blockedRow=root.locator('.hq-run').filter({has:page.getByRole('heading',{name:'瀏覽器缺漏驗收',exact:true})});
 await blockedRow.getByText('狀態：受阻',{exact:true}).waitFor();
 await blockedRow.getByText('缺少輸入：情境收入',{exact:true}).waitFor();
 await page.screenshot({path:'test-artifacts/hq-real-browser-desktop.png',fullPage:true});assert.deepEqual(errors,[]);
 await writeFile('test-artifacts/hq-real-browser.json',JSON.stringify({tested_at:new Date().toISOString(),auth:'real isolated Supabase Auth',persistence:'real PostgreSQL through PostgREST',business_api_mocked:false,viewports:viewportChecks,checks:['B2B intake','actual source read','single domain record','download','reload','reject and retry with history','approve without sending','Church isolation','logout cleanup','real re-login','blocked input'],centerChecks:['sales-marketing',...centerChecks],passed:true},null,2));
 console.log('PASS: seven authenticated centers, evidence and reviews; 360×800, 390×844, 412×915 and 1280×900 switching and layout.');
}finally{await browser.close();await transport.dispose();}

// Exercise the production Social Editor module against the same isolated
// Supabase stack. Only synthetic owner records can enter the evidence.
const historyDate = '2026-08-15';
const project = 'HANA Social Editor｜嗅覺微課';
const taskA = randomUUID();
const titleA = 'Social Editor synthetic draft A';
const titleB = 'Social Editor synthetic draft B';
const draft = Array.from({length: 7}, (_, i) => (i + 1) + '. Synthetic slide').join('\n') +
  '\nCanva: https://www.canva.com/design/syntheticfixture/edit';
const serviceHeaders = {
 apikey: cfg.anon, Authorization: 'Bearer ' + cfg.service, 'Content-Type': 'application/json',
};
async function seed(table, records) {
 const response = await fetch(cfg.url + '/rest/v1/' + table, {
  method: 'POST', headers: serviceHeaders, body: JSON.stringify(records),
 });
 assert.equal(response.status, 201, 'Isolated seed: ' + table);
}
assert.equal(new URL(cfg.url).hostname, '127.0.0.1');
await seed('hana_tasks', [[users.a.id, titleA, taskA], [users.b.id, titleB, randomUUID()]].map(([owner_id, title, id]) => ({
 id, owner_id, title, project, role: 'Creative Producer', brief: 'Synthetic test only',
 source_system: 'chatgpt_automation', status: 'review', result: draft, created_at: historyDate + 'T04:00:00Z',
})));
await seed('hana_task_runs', { task_id: taskA, owner_id: users.a.id, request_id: randomUUID(), status: 'review' });
for (const table of ['hana_tasks', 'hana_task_runs']) {
 const path = '/rest/v1/' + table;
 const headers = { apikey: cfg.anon, Authorization: 'Bearer ' + users.b.access_token };
 const column = table === 'hana_tasks' ? 'id' : 'task_id';
 const foreignRows = await fetch(cfg.url + path + '?' + column + '=eq.' + taskA, { headers });
 assert.equal(foreignRows.status, 200);
 assert.deepEqual(await foreignRows.json(), []);
 const anonymous = await fetch(cfg.url + path, { headers: { apikey: cfg.anon, Authorization: 'Bearer ' + cfg.anon } });
 assert.ok([401, 403].includes(anonymous.status));
}
const socialBrowser = await chromium.launch();
const socialTransport = await request.newContext({
 ...(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}),
});
try {
 const page = await socialBrowser.newPage({ viewport: { width: 390, height: 844 } });
 const errors = [];
 page.on('pageerror', error => errors.push(error.message));
 await page.route('https://cdn.jsdelivr.net/**', async route => {
  const response = await socialTransport.get(route.request().url());
  assert.equal(response.status(), 200);
  await route.fulfill({ status: 200, body: await response.body(), headers: response.headers() });
 });
 await page.goto(cfg.url + '/social-editor.html');
 await page.locator('#hq-state', { hasText: '請先登入 HANA FOCUS' }).waitFor();
 assert.equal(await page.locator('#hq-results > *').count(), 0);
 await page.evaluate(async ({email,password}) => {
  const {db} = await import('/js/office-client.mjs');
  const {error} = await db.auth.signInWithPassword({email,password});
  if (error) throw Error('Isolated Social Editor sign-in failed');
 }, { email: users.a.email, password: users.a.password });
 const assertHistory = async () => {
  await page.locator('#hq-date').fill(historyDate);
  await page.locator('#hq-refresh').click();
  await page.getByRole('heading', { name: titleA, exact: true }).waitFor();
  assert.equal(await page.getByRole('heading', { name: titleB, exact: true }).count(), 0);
  await page.getByText('七頁文稿：已辨識七段', { exact: false }).waitFor();
  await page.getByText('審核紀錄：已存在', { exact: false }).waitFor();
  assert.equal(await page.getByRole('link', { name: '開啟 Canva 草稿（未驗收）' }).getAttribute('href'),
   'https://www.canva.com/design/syntheticfixture/edit');
 };
 await assertHistory();
 await page.reload();
 await assertHistory();
 assert.deepEqual(errors, []);
 await page.screenshot({ path: 'test-artifacts/social-editor-isolated.png', fullPage: true });
 await page.goto(cfg.url+'/workspace.html#business-hq');
 const hq=page.locator('#office-focus');
 const closeAgenda=page.getByRole('button',{name:'關閉今日待辦',exact:true});
 try{await closeAgenda.waitFor({state:'visible',timeout:1500});}catch(error){if(error.name!=='TimeoutError')throw error;}
 if(await closeAgenda.isVisible())await closeAgenda.click();
 await hq.getByRole('button',{name:'讀取私人文稿索引',exact:true}).click();
 await hq.getByText(new RegExp(titleA)).waitFor();
 assert.equal(await hq.getByText(new RegExp(titleB)).count(),0);
 await hq.getByRole('button',{name:'建立文稿審核',exact:true}).click();
 const editorial=hq.locator('.hq-run').filter({has:page.getByRole('heading',{name:'文稿審核｜'+titleA,exact:true})});
 await editorial.getByText('狀態：待 HANA 審核',{exact:true}).waitFor();
 await editorial.getByText('已辨識七段文稿',{exact:true}).waitFor();
 const foreign=await fetch(cfg.url+'/functions/v1/hana-automation',{method:'POST',headers:{Authorization:'Bearer '+users.b.access_token,'Content-Type':'application/json'},body:JSON.stringify({action:'hq_editorial_review',request_id:randomUUID(),workspace:'work',input:{workspace:'work',goal:'隔離來源存取測試',editorial_task_id:taskA}})});
 assert.equal(foreign.status,404);
 await page.screenshot({path:'test-artifacts/hq-editorial-review-isolated.png',fullPage:false});
 console.log('PASS: Social Editor isolated login, owner RLS, historical draft, seven segments, Canva link and review run.');
} finally {
 await socialBrowser.close();
 await socialTransport.dispose();
}
