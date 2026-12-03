import test from 'node:test';
import assert from 'node:assert/strict';
import {confirmationDraft,confirmationEligibility,venueOptions} from '../../js/reservation-confirmation-agent.mjs';

const paid=Object.freeze({
 id:'HF-test-123',name:'測試學員',course:'香氛調製體驗',variant:'個人香水',
 sessions:'2026-12-18 14:00–15:00',quantity:2,booking_unit:'位',
 status:'PAID',cancellation_status:'NONE',email:'student@example.invalid'
});
test('only source-verified PAID orders without refund/cancellation can generate a confirmation',()=>{
 assert.equal(confirmationEligibility(paid).ok,true);
 for(const order of [
  {...paid,status:'PENDING'},
  {...paid,status:'LINE_CONFIRMATION'},
  {...paid,status:'FAILED'},
  {...paid,status:'CANCELLED'},
  {...paid,cancellation_status:'REFUND_PENDING'},
  {...paid,cancellation_status:'REFUNDED'},
  {...paid,archived:true},
  {...paid,booking_cancelled_at:1791000000},
  {...paid,sessions:''},
  {...paid,course:''},
  {...paid,name:''},
 ]){assert.equal(confirmationEligibility(order).ok,false,JSON.stringify(order));assert.throws(()=>confirmationDraft(order));}
});
test('all three booking notification types match live reservation names without cross-applying copy',()=>{
 const group={
  experience:['香氣探索｜30 mL','香氣探索｜50 mL','雙人調香探索課 50ML','香氛調製體驗','氣味探索體驗課程'],
  overture:['氣味藝術序曲','Vol. 1｜一日專業調香師','Vol. 2｜調香師的和弦練習曲','Vol. 1 ＋ Vol. 2'],
  kpia:['KPIA大韓專業調香師課程','KPIA大韓調香師課程','KPIA 專業調香師雙證書課（優惠加購無酒精香水證書）']
 };
 for(const [type,courses] of Object.entries(group)){
  for(const course of courses){
   const order={...paid,course};
   assert.equal(confirmationEligibility(order).ok,true,course);
   const draft=confirmationDraft(order);
   assert.equal(draft.type,type,course);
   assert.ok(draft.message.includes('課程：'+course),course);
   assert.ok(draft.message.includes('課前 10 分鐘開放入場'),course);
  }
 }
 for(const course of ['KPIA無酒精香水課程','Vol. 0｜氣味自修室','一般未建檔課程']){
  assert.equal(confirmationEligibility({...paid,course}).ok,false,course);
 }
});
test('the three preparations remain tailored to the course type',()=>{
 const a=confirmationDraft({...paid,course:'Vol. 1｜一日專業調香師'});
 assert.ok(a.message.includes('氣味藝術序曲'));
 assert.ok(a.message.includes('手機腳架')&&a.message.includes('筆電或平板'));
 const b=confirmationDraft(paid);
 assert.ok(b.message.includes('氣味探索體驗課程'));
 assert.ok(b.message.includes('手機腳架')&&!b.message.includes('筆電或平板'));
 const c=confirmationDraft({...paid,course:'KPIA大韓專業調香師課程'});
 assert.ok(c.message.includes('KPIA 大韓調香師課程'));
 assert.ok(c.message.includes('筆電或平板')&&c.message.includes('筆記用品'));
 assert.ok(!c.message.includes('不需要任何調香經驗'));
});
test('draft uses actual order name, course, date, quantity and order number',()=>{
 const r=confirmationDraft(paid);
 for(const item of [paid.id,paid.name,paid.course,paid.variant,paid.sessions,'2 位','10 分鐘','攜帶飲用水','手機腳架']){
  assert.ok(r.message.includes(item),item);
 }
 assert.equal(r.subject,'Hana Scent Artist｜氣味探索體驗課程 預約成功通知');
});
test('newsletter invitation is optional and shared by all three templates',()=>{
 const messages=['香氛調製體驗','Vol. 1｜一日專業調香師','KPIA大韓專業調香師課程'].map(course=>confirmationDraft({...paid,course}).message);
 for(const message of messages){
 assert.match(message,/歡迎訂閱《氣味通信》/);
 assert.match(message,/不定期分享香氛知識、氣味創作與相關資訊/);
 assert.match(message,/https:\/\/hanascent\.com\/member\//);
 assert.match(message,/可隨時取消訂閱。/);
 assert.equal((message.match(/https:\/\/hanascent\.com\/member\//g)||[]).length,1);
 }
});
test('venue is conservative until explicitly selected',()=>{
 const blank=confirmationDraft(paid);
 assert.ok(blank.message.includes('地點：請依正式預約通知確認'));
 assert.ok(!blank.message.includes('新民路'));
 const known=confirmationDraft(paid,{venue:'hineni'});
 assert.ok(known.message.includes('新民路 42 號'));
 assert.ok(known.message.includes('此域 Hineni'));
 assert.deepEqual(Object.keys(venueOptions),['unconfirmed','hineni']);
 assert.throws(()=>confirmationDraft(paid,{venue:'unknown'}));
});
test('the builder never includes unneeded private order fields',()=>{
 const r=confirmationDraft({...paid,trade_no:'trade-private',phone:'0900000000',note:'Private internal note',admin_token:'SECRET'});
 assert.ok(!/trade-private|0900000000|Private internal note|SECRET/.test(r.message));
});
test('no external notification transport is present in this module',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../../js/reservation-confirmation-agent.mjs',import.meta.url),'utf8');
 assert.ok(source.includes('navigator.clipboard.writeText'));
 assert.ok(source.includes('mailto:'));
 assert.ok(!source.includes('fetch('));
 assert.ok(!source.includes('.send('));
 assert.ok(!source.includes('line.me/R/') && !source.includes('api.line.me'));
 assert.ok(source.includes('await latest()'));
});
