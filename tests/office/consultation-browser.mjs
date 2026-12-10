import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const browser=await chromium.launch({
 headless:true,
 channel:process.env.HANA_TEST_BROWSER_CHANNEL,
 executablePath:process.env.HANA_TEST_CHROMIUM_PATH,
});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const source=await readFile('js/consultation-manager.mjs');
 await page.route('https://consultation.example.test/**', route=>route.request().url().endsWith('.mjs')
  ?route.fulfill({contentType:'text/javascript',body:source})
  :route.fulfill({contentType:'text/html',body:'<main></main>'}));
 await page.goto('https://consultation.example.test/');
 await page.evaluate(async()=>{
  const {mountConsultationManager}=await import('/manager.mjs');
  const app={allowed:false,reads:0,patches:[],pending:null,signOut:null};
  window.fixture=app;
  const row={id:'fixture-id',student_name:'測試學員',direction:'香氛商品開發',submitted_at:'2026-12-01T00:00:00Z',
   response_summary:'合成問卷',status:'問卷已完成',updated_at:'2099-12-01T00:00:00.000Z'};
  const db={auth:{
   getUser:async()=>({data:{user:{app_metadata:app.allowed?{hana_office_access:true,hana_reservation_read_access:true}:{},user_metadata:{hana_office_access:true,hana_reservation_read_access:true}}}}),
   onAuthStateChange:callback=>{app.signOut=()=>callback('SIGNED_OUT');return {data:{subscription:{unsubscribe(){}}}};},
  },from:()=>{
   const query={select:()=>query,order:()=>query,eq:()=>query,
    range:async()=>{app.reads++;return {data:[{...row}]};},
    update:patch=>{app.patches.push(patch);return query;},
    maybeSingle:()=>new Promise(resolve=>{app.pending=()=>resolve({data:{...row,...app.patches.at(-1)}});}),
   };
   return query;
  }};
  mountConsultationManager(document.querySelector('main'),{db});
 });
 const refresh=page.getByRole('button',{name:'讀取／重新整理諮詢'});
 await refresh.click();
 await page.getByText('請以已授權的 HANA FOCUS 帳號登入。').waitFor();
 assert.equal(await page.evaluate(()=>window.fixture.reads),0);
 await page.evaluate(()=>{window.fixture.allowed=true;});
 await refresh.click();
 await page.getByText('測試學員｜香氛商品開發｜問卷已完成',{exact:true}).click();
 await page.getByText('合成問卷',{exact:true}).waitFor();
 await page.getByLabel('預約時間（台北時間）').fill('2026-12-18T10:30');
 await page.getByRole('button',{name:'儲存諮詢紀錄'}).click();
 const patch=await page.evaluate(()=>window.fixture.patches[0]);
 assert.equal(patch.appointment_at,'2026-12-18T02:30:00.000Z');
 assert.equal(patch.updated_at,'2099-12-01T00:00:00.001Z');
 await page.getByLabel('搜尋本頁學員姓名').fill('測試學員');
 await page.evaluate(()=>{window.fixture.signOut();window.fixture.pending();});
 await page.getByText('登入已結束。',{exact:true}).waitFor();
 assert.equal(await page.getByText('合成問卷',{exact:true}).count(),0);
 assert.equal(await page.getByLabel('搜尋本頁學員姓名').inputValue(),'');
 console.log('PASS: consultation permission, private rendering, Taipei time, revision and sign-out');
}finally{await browser.close();}
