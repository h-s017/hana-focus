import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {businessHQ} from '../../supabase/functions/hana-automation/hq.mjs';
import {control} from '../../supabase/functions/hana-automation/control.mjs';
import {sampleCenters} from '../business-hq/center-fixtures.mjs';

function fixture({finishFailure,sourceReader,readCalendar,readFocus,readSlots,readOrder}={}){
 const rows=new Map(),owners=new Map(['a','b'].map(name=>[name,randomUUID()]));
 let executions=0;
 const store={
  async hqStart(owner,request_id,skill_input,skill){
   const key=owner+' '+request_id;
   let row=rows.get(key);
   if(row)return {...row,claimed:false};
   row={owner,request_id,skill_input,skill_id:skill.id,run_id:randomUUID(),task_id:randomUUID(),attempt_token:randomUUID(),state:'running'};
   rows.set(key,row);return {...row,claimed:true};
  },
  async hqFinish(owner,run,attempt,payload){
   executions++;
   if(finishFailure)throw Object.assign(Error(),{code:'hq_database_unavailable'});
   const row=[...rows.values()].find(value=>value.owner===owner&&value.run_id===run);
   assert.equal(attempt,row.attempt_token);
   Object.assign(row,payload,{skill_output:payload.output});
   return {status:row.state,run_id:run};
  },
  async hqRunDetail(owner,{run_id,task_id}){
   const row=[...rows.values()].find(value=>value.owner===owner&&(!run_id||value.run_id===run_id)&&(!task_id||value.task_id===task_id));
   return row?{run:{...row,id:row.run_id}}:null;
  },
 };
 const handler=control({
  authenticate:async token=>({id:owners.get(token),app_metadata:{hana_office_access:owners.has(token),hana_reservation_read_access:token==='a'}}),
  businessHQ:businessHQ({store,sourceReader,readCalendar,readFocus,readSlots,readOrder,
   orderConfigured:user=>user?.app_metadata?.hana_reservation_read_access===true,now:()=>new Date('2026-12-04T12:00:00Z')})
 });
 const call=(body,account='a')=>handler(new Request('https://isolated.invalid',{method:'POST',headers:account?{Authorization:'Bearer '+account}:{},body:JSON.stringify({workspace:'work',...body})}));
 return {call,rows,count:()=>executions};
}

const evidenceReader={available:true,read:async candidate=>({
 url:candidate.source_url,checked_at:'2026-12-04T12:00:00Z',content_hash:'test-source',
 text:'FDA public technical note. Content current as of: 02/28/2022. Reference for fragrance ingredient information.',
 excerpt:'FDA technical note.',
})};
const requestFor=(skill_id,facts)=>({action:'hq_internal_review',request_id:randomUUID(),skill_id,input:{workspace:'work',goal:'合成測試',facts}});

test('catalogue describes different modes and six review executors claim and finish once',async()=>{
 const {call,count}=fixture({sourceReader:evidenceReader});
 const catalog=await (await call({action:'hq_catalog'})).json();
 assert.equal(catalog.skills.length,7);
 assert.equal(catalog.skills.find(skill=>skill.id==='corporate-strategy').tool_readiness['ai-board'],'manual_handoff');
 for(const [id,{kind,facts}] of Object.entries(sampleCenters)){
  const request=requestFor(id,facts);
  const [response,replay]=await Promise.all([call(request),call(request)]);
  const outcomes=await Promise.all([response.json(),replay.json()]);
  const result=outcomes.find(row=>!row.replayed);
  assert.equal(result.status,'review');
  assert.equal(outcomes[0].run_id,outcomes[1].run_id);
  const detail=await (await call({action:'hq_run_detail',task_id:result.task_id,run_id:result.run_id})).json();
  assert.equal(detail.run.skill_output.deliverables[0].kind,kind);
  assert.equal(detail.run.tool_results[0].status,'loaded');
  assert.equal((await call({action:'hq_run_detail',run_id:result.run_id},'b')).status,404);
 }
 assert.equal(count(),6);
});

test('authorization and database failure never return successful work',async()=>{
 const {call,rows}=fixture({finishFailure:true});
 const request=requestFor('financial-management',sampleCenters['financial-management'].facts);
 assert.equal((await call(request,null)).status,401);
 assert.equal((await call({...request,workspace:'church'})).status,409);
 const result=await call(request);
 assert.equal(result.status,409);
 assert.equal((await result.json()).error,'hq_database_unavailable');
 assert.equal([...rows.values()][0].state,'running');
});

test('research cannot treat a read page with an unmatched date as a verified version',async()=>{
 const {call,rows}=fixture({sourceReader:evidenceReader});
 const request=requestFor('research-development',{...sampleCenters['research-development'].facts,version:'2099-01-01'});
 assert.equal((await (await call(request)).json()).status,'blocked');
 const [row]=rows.values();
 assert.equal(row.error_code,'research_version_unconfirmed');
 assert.equal(row.sources[0].version_confirmed,false);
 assert.equal(row.output.deliverables.length,0);
});

test('operations preserves usable output and records a blocked calendar when private access fails',async()=>{
 const {call,rows}=fixture({
  readFocus:async()=>[{id:'work-test',due_at:'2026-12-06T04:00:00Z'}],
  readCalendar:async()=>{throw Object.assign(Error(),{code:'calendar_authorization_required'});},
 });
 const request=requestFor('operations-management',{...sampleCenters['operations-management'].facts,calendar_month:'2026-12',include_focus:true});
 assert.equal((await (await call(request)).json()).status,'review');
 const [row]=rows.values();
 assert.equal(row.output.completion,'partial');
 assert.equal(row.output.deliverables[0].focus_due[0].id,'work-test');
 assert.equal(row.output.deliverables[0].overload_hours,3);
 assert.equal(row.sources[0].provider,'HANA WORK');
 assert.match(row.output.blockers[0],/calendar_authorization_required/);
});

test('operations reads slot capacity and gates order lookup on the existing trusted entitlement',async()=>{
 let orderCalls=0;
 const {call,rows}=fixture({
  readSlots:async()=>[
   {date:'2026-12-10',status:'開放',capacity:10,booked:4,unit:'位'},
   {date:'2026-12-11',status:'開放',capacity:3,booked:1,unit:'組'},
   {date:'2026-12-12',status:'關閉',capacity:10,booked:2,unit:'位'},
  ],
  readOrder:async(_user,id)=>{orderCalls++;return {id,status:'fixture',booked_quantity:2};},
 });
 const request=requestFor('operations-management',{...sampleCenters['operations-management'].facts,include_reservations:true,reservation_order_id:'synthetic-booking'});
 assert.equal((await (await call(request,'a')).json()).status,'review');
 assert.equal((await (await call(request,'b')).json()).status,'review');
 assert.equal(orderCalls,1);
 const [allowed,denied]=rows.values();
 const result=allowed.output.deliverables[0];
 assert.deepEqual(result.reservation_capacity.open_capacity_by_unit,[{unit:'位',seats:6},{unit:'組',seats:2}]);
 assert.equal(result.reservation_order.booked_quantity,2);
 assert.equal(denied.output.deliverables[0].reservation_order,null);
 assert.equal(denied.output.completion,'partial');
});
