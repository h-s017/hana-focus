// Read-only, deterministic internal review. No network, credentials or mutations.
import {hqError} from './hq-registry.mjs';
export const internalTools=Object.freeze({
 'corporate-strategy':'strategy-review',
 'operations-management':'operations-review',
 'people-management':'partner-review',
 'research-development':'research-review',
 'financial-management':'cost-review',
 'business-systemization':'process-review'
});
const required=Object.freeze({
 'corporate-strategy':['customer','offer','channel','evidence','constraint'],
 'operations-management':['process','capacity','deadline','bottleneck'],
 'people-management':['role','deliverable','criteria','responsibility'],
 'research-development':['question','source','version','limitation'],
 'financial-management':['currency','revenue','variable_cost','fixed_cost'],
 'business-systemization':['process','trigger','owner','acceptance','exception']
});
const clean=(v,max)=>{if(typeof v!=='string'||!v.trim()||v.length>max)throw hqError('hq_invalid_input');return v.trim();};
export function internalInput(id,value){
 if(!Object.hasOwn(required,id)||value?.workspace!=='work')throw hqError('hq_invalid_input');
 const goal=clean(value.goal,1000), facts=value.facts;
 if(!facts||typeof facts!=='object'||Array.isArray(facts))throw hqError('hq_invalid_input');
 const normalized={};
 for(const key of required[id]){
  const v=facts[key];
  if(v===undefined||v===null||v==='')continue;
  if(id==='financial-management'&&key!=='currency'){
   if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>1e12)throw hqError('hq_invalid_input');
   normalized[key]=v;
  }else normalized[key]=clean(v,2000);
 }
 return {workspace:'work',goal,facts:normalized};
}
export function internalReview(id,input){
 const f=input.facts,missing=required[id].filter(k=>!Object.hasOwn(f,k));
 const blockers=missing.map(k=>'缺少輸入：'+k);
 const deliverables=[];
 const metrics={paid_api_calls:0,external_messages_sent:0};
 if(!missing.length){
  switch(id){
   case 'corporate-strategy':deliverables.push({kind:'decision_review',customer:f.customer,offer:f.offer,channel:f.channel,evidence:f.evidence,constraint:f.constraint,validation:'以實際客戶訪談與成交紀錄驗證，不將假設視為需求。'});break;
   case 'operations-management':deliverables.push({kind:'delivery_review',process:f.process,capacity:f.capacity,deadline:f.deadline,bottleneck:f.bottleneck,next:'核對可用產能與交付日期，再安排瓶頸處理。'});break;
   case 'people-management':deliverables.push({kind:'partner_review',role:f.role,deliverable:f.deliverable,criteria:f.criteria,responsibility:f.responsibility,next:'依交付標準與責任分工進行人工審核。'});break;
   case 'research-development':deliverables.push({kind:'research_review',question:f.question,source:f.source,version:f.version,limitation:f.limitation,verified:false,next:'核對原始來源、適用範圍及生效日期；不構成安全或法規結論。'});break;
   case 'financial-management':{
    const contribution=f.revenue-f.variable_cost,operating=contribution-f.fixed_cost;
    Object.assign(metrics,{currency:f.currency,revenue:f.revenue,variable_cost:f.variable_cost,fixed_cost:f.fixed_cost,contribution,operating_result:operating,contribution_margin:f.revenue?contribution/f.revenue:null});
    deliverables.push({kind:'cost_scenario',...metrics,formula:'收入－變動成本＝貢獻；貢獻－固定成本＝營運結果',basis:'使用者提供的試算數字，未核對帳務，不等同正式財報。'});break;
   }
   case 'business-systemization':deliverables.push({kind:'sop_review',process:f.process,trigger:f.trigger,owner:f.owner,acceptance:f.acceptance,exception:f.exception,next:'人工驗證例外流程及驗收條件，不自行建立排程。'});break;
  }
 }
 return {state:missing.length?'blocked':'review',error_code:missing.length?'input_incomplete':null,deliverables,metrics,blockers,assumptions:['資料由使用者提供，未經外部查核。'],next_actions:['補足缺漏並核對證據','人工審核結果'],approval_required:true};
}
