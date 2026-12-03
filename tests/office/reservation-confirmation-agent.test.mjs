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
test('the experience template includes actual reservation catalogue experiences but not professional courses',()=>{
 for(const course of ['香氣探索｜30 mL','香氣探索｜50 mL','雙人調香探索課 50ML','香氛調製體驗']){
  assert.equal(confirmationEligibility({...paid,course}).ok,true,course);
 }
 for(const course of ['KPIA大韓專業調香師課程','Vol. 1｜一日專業調香師','Vol. 2｜調香師的和弦練習曲']){
  assert.equal(confirmationEligibility({...paid,course}).ok,false,course);
 }
});
test('draft uses actual order name, course, date, quantity and order number',()=>{
 const r=confirmationDraft(paid);
 for(const item of [paid.id,paid.name,paid.course,paid.variant,paid.sessions,'2 位','10 分鐘','攜帶飲用水','手機腳架']){
  assert.ok(r.message.includes(item),item);
 }
 assert.match(r.subject,/香氛調製體驗/);
});
test('newsletter invitation is optional and has the official subscriber link',()=>{
 const {message}=confirmationDraft(paid);
 assert.match(message,/歡迎訂閱《氣味通信》/);
 assert.match(message,/不定期分享香氛知識、氣味創作與相關資訊/);
 assert.match(message,/https:\/\/hanascent\.com\/member\//);
 assert.match(message,/訂閱與否不影響本次預約及體驗/);
 assert.equal((message.match(/https:\/\/hanascent\.com\/member\//g)||[]).length,1);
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
