import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {chromium,request} from 'playwright';
import {centerFields} from '../../js/hq-center-fields.mjs';
import {centerCases} from './center-fixtures.mjs';

const cfg=JSON.parse(await readFile('/tmp/hana-hq-local-env.json','utf8'));
assert.equal(new URL(cfg.url).hostname,'127.0.0.1');
const {a}=JSON.parse(await readFile('/tmp/hana-hq-local-users.json','utf8'));
const transport=await request.newContext(process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{});
const packaged=new Map(), checks=[];
const profiles=[[360,800],[390,844],[412,915],[1440,900]];
for(const [width,height] of profiles){
 const browser=await chromium.launch(width===1440&&process.env.CI?{channel:'chrome'}:{});
 try{
  const page=await browser.newPage({viewport:{width,height},serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('https://cdn.jsdelivr.net/**',async route=>{
   const url=route.request().url();
   if(!packaged.has(url)){
    const response=await transport.get(url);assert.equal(response.status(),200);
    packaged.set(url,{status:200,headers:response.headers(),body:await response.body()});
   }
   await route.fulfill(packaged.get(url));
  });
  await page.goto(cfg.url+'/workspace.html#business-hq');
  const signIn=()=>page.evaluate(async({email,password})=>{
   const {db}=await import('/js/office-client.mjs');
   const {error}=await db.auth.signInWithPassword({email,password});
   if(error)throw Error('Isolated HQ test login failed');
  },{email:a.email,password:a.password});
  await signIn();
  const root=page.locator('#office-focus');
  const dismissAgenda=async()=>{
   const close=page.locator('#hana-daily-agenda').getByRole('button',{name:'關閉今日待辦',exact:true});
   if(await close.isVisible())await close.click();
  };
  await root.getByRole('heading',{name:'HANA BUSINESS HQ｜企業經營總部',exact:true}).waitFor();
  await dismissAgenda();
  const selector=root.getByLabel('經營中心',{exact:true});
  await page.waitForFunction(()=>document.querySelector('[aria-label="經營中心"] option[value="corporate-strategy"]')?.disabled===false);
  await selector.selectOption('sales-marketing');
  await root.locator('.hq-results').getByRole('heading',{name:'Mozilla',exact:true}).waitFor();
  const salesGoal='Synthetic browser sales '+width+' '+randomUUID().slice(0,8);
  await root.getByLabel('商機開發目標',{exact:true}).fill(salesGoal);
  await root.getByLabel('產業',{exact:true}).fill('Internet');
  await root.getByLabel('區域',{exact:true}).fill('全球');
  await root.getByLabel('希望提供的服務',{exact:true}).fill('品牌研究');
  await root.getByLabel('公司來源（每行：公司名稱 | 官網 | 來源網址）',{exact:true})
   .fill('Mozilla | https://www.mozilla.org/ | https://www.mozilla.org/en-US/about/');
  await root.getByRole('button',{name:'核對公司來源並建立商機草稿',exact:true}).click();
  const salesRun=root.locator('.hq-run').filter({has:page.getByRole('heading',{name:salesGoal,exact:true})});
  await salesRun.getByText('狀態：待 HANA 審核',{exact:true}).waitFor();
  page.once('dialog',dialog=>dialog.accept());
  await salesRun.getByRole('button',{name:'核准這批內部草稿',exact:true}).click();
  await salesRun.getByText('狀態：內部核准・未寄送',{exact:true}).waitFor();
  const salesShot='hq-sales-marketing-'+width+'.png';
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));
  await page.screenshot({path:'test-artifacts/'+salesShot});
  checks.push({center:'sales-marketing',width,height,approved:true,screenshot:salesShot});
  for(const [center,{kind,facts}] of Object.entries(centerCases)){
   await selector.selectOption(center);
   const history=root.locator('.hq-run').filter({has:page.getByRole('heading',{name:'Synthetic review: '+center,exact:true})});
   await history.getByText(kind,{exact:false}).waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),center+' overflows '+width);
   const goal='Synthetic browser '+center+' '+width+' '+randomUUID().slice(0,8);
   await root.getByLabel('中心任務目標',{exact:true}).fill(goal);
   for(const [key,value] of Object.entries(facts)){
    const spec=centerFields[center][key],name=Array.isArray(spec)?spec[0]:spec;
    const field=root.getByLabel(name,{exact:true});
    if(Array.isArray(spec)&&spec.length>2)await field.selectOption(String(value));
    else await field.fill(String(value));
   }
   const submit=root.getByRole('button',{name:'執行中心任務並送審',exact:true});
   await dismissAgenda();
   const result=page.waitForResponse(response=>response.url().endsWith('/functions/v1/hana-automation')&&response.request().postDataJSON()?.action==='hq_internal_review');
   await submit.click();
   const response=await result;
   assert.equal(response.status(),200);
   const receipt=await response.json();
   assert.equal(receipt.status,'review');
   const run=root.locator('.hq-run').filter({has:page.getByRole('heading',{name:goal,exact:true})});
   await run.getByText(kind,{exact:false}).waitFor();
   if(center==='research-development'){
    await run.getByText('來源、工具與版本紀錄',{exact:true}).click();
    assert.equal(await run.getByRole('link',{name:'開啟來源',exact:true}).getAttribute('href'),facts.source);
   }
   page.once('dialog',dialog=>dialog.accept());
   await run.getByRole('button',{name:'核准這批內部草稿',exact:true}).click();
   await run.getByText('狀態：內部核准・未寄送',{exact:true}).waitFor();
   const screenshot='hq-'+center+'-'+width+'.png';
   await page.screenshot({path:'test-artifacts/'+screenshot});
   checks.push({center,width,height,task_id:receipt.task_id,run_id:receipt.run_id,approved:true,screenshot});
  }
  await page.locator('#office-logout').click();
  await page.getByRole('heading',{name:'登入以開啟 Business HQ',exact:true}).waitFor();
  await signIn();
  await selector.selectOption('financial-management');
  await root.locator('.hq-run').filter({has:page.getByRole('heading',{name:new RegExp('^Synthetic browser financial-management '+width)})})
   .getByText('狀態：內部核准・未寄送',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
 }finally{
  await browser.close();
  await writeFile('test-artifacts/hq-seven-centers-browser.json',JSON.stringify({environment:'isolated',mode:'emulation',checks},null,2));
 }
}
await transport.dispose();
assert.equal(checks.length,28);
console.log('PASS: logged-in center navigation at four sizes; six dedicated forms, saved sources, approvals and re-login; CRM remains usable.');
