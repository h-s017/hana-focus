import { centerFields, optionalCenterFields } from '../../../js/hq-center-fields.mjs';
import { hqError } from './hq-registry.mjs';

export const internalTools = Object.freeze({
 'corporate-strategy':'strategy-review',
 'operations-management':'operations-review',
 'people-management':'partner-review',
 'research-development':'research-review',
 'financial-management':'cost-review',
 'business-systemization':'process-review',
});
const kinds = {
 'corporate-strategy':'decision_review', 'operations-management':'delivery_review',
 'people-management':'partner_review', 'research-development':'research_review',
 'financial-management':'cost_scenario', 'business-systemization':'sop_review',
};
const clean = (value, max) => {
 if(typeof value !== 'string' || !value.trim() || value.length > max) throw hqError('hq_invalid_input');
 return value.trim();
};
const numeric = new Set(['amount', 'number', 'score']);
const money = value => Math.round(value * 100);
const datePattern = /^20\d\d-\d\d-\d\d$/;
const isDate = value => datePattern.test(value) && Number.isFinite(Date.parse(value)) &&
 new Date(value).toISOString().slice(0,10) === value;

function findScheduleConflicts(value){
 const parse = value => {
  if(!/^20\d\d-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)||!isDate(value.slice(0,10)))return NaN;
  return Date.parse(value+'+08:00');
 };
 const windows = (value??'').split('\n').filter(line => line.trim()).map(line=>{
  const [label,from,to,...extra] = line.split('|').map(part=>part.trim());
  const start = parse(from??''), end = parse(to??'');
  if(!label || extra.length || !(end>start))throw hqError('hq_invalid_schedule_windows');
  return {label,start,end};
 }).sort((a,b)=>a.start-b.start);
 const conflicts=[];
 for(const [index,window] of windows.entries()){
  for(const next of windows.slice(index+1)){
   if(next.start>=window.end)break;
   conflicts.push([window.label,next.label]);
   if(conflicts.length>=30)return {conflicts,truncated:true};
  }
 }
 return {conflicts,truncated:false};
}

function duplicateSchedules(value){
 const seen=new Set(),duplicates=new Set();
 for(const line of (value??'').split('\n').map(line=>line.trim().replace(/\s+/g,' ')).filter(Boolean)){
  if(seen.has(line))duplicates.add(line);
  seen.add(line);
 }
 return [...duplicates];
}

export function internalCapability(id, {sourceReader, workSnapshot} = {}) {
 const research = id === 'research-development';
 return {
  supported_actions: ['hq_internal_review','hq_snapshot','hq_review'],
  required_inputs: Object.entries(centerFields[id]).filter(([key]) => !optionalCenterFields.has(key)).map(([key]) => key),
  required_tools: [internalTools[id], ...(research ? ['public-document-read'] : [])],
  tool_readiness: {
   [internalTools[id]]:'available',
   ...(research ? {'public-document-read':sourceReader?.available ? 'configured_allowlist' : 'not_configured'} : {}),
   ...(id === 'operations-management' ? {'focus-work-snapshot':workSnapshot ? 'available' : 'not_configured','booking-calendar':'manual_input'} : {}),
   ...(id === 'corporate-strategy' ? {'ai-board':'manual_handoff','business-advisor':'manual_handoff'} : {}),
   ...(research ? {'rd-weekly-reports':'manual_input'} : {}),
   ...(id === 'financial-management' ? {'ledger':'not_configured'} : {}),
  },
  execution_mode: research ? 'public_source_and_rules' : id === 'operations-management' && workSnapshot ? 'private_read_and_rules' : 'rules',
  output_schema: kinds[id],
  approval_required: true,
  supported_workspace: 'work',
 };
}

export function internalInput(id, value) {
 if(!Object.hasOwn(internalTools,id) || value?.workspace !== 'work') throw hqError('hq_invalid_input');
 const goal = clean(value.goal,1000), facts = value.facts;
 if(!facts || typeof facts !== 'object' || Array.isArray(facts)) throw hqError('hq_invalid_input');
 const normalized = {};
 for(const [key,spec] of Object.entries(centerFields[id])){
  const v = facts[key];
  if(v === undefined || v === null || v === '') continue;
  const type = Array.isArray(spec) ? spec[1] : 'text';
  if(numeric.has(type)){
   if(typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > (type === 'score' ? 5 : 1e12) ||
      (type === 'score' && !Number.isInteger(v)) ||
      (type === 'amount' && Math.abs(v * 100 - Math.round(v * 100)) > 0.02)) throw hqError('hq_invalid_input');
   normalized[key] = type === 'amount' ? money(v) / 100 : v;
  }else{
   normalized[key] = clean(v,2000);
   if(type === 'date' && !isDate(normalized[key])) throw hqError('hq_invalid_input');
   if(Array.isArray(spec) && spec.length > 2 && !spec.slice(1).includes(normalized[key])) throw hqError('hq_invalid_input');
  }
 }
 return {workspace:'work',goal,facts:normalized};
}

export async function internalReview(id, input, {sourceReader, workSnapshot, findHandoff, owner, now}){
 const capability = internalCapability(id,{sourceReader,workSnapshot});
 const facts = input.facts;
 const blockers = capability.required_inputs.filter(key => !Object.hasOwn(facts,key)).map(key => '缺少輸入：'+key);
 const sources = [], tools = [], deliverables = [];
 const metrics = {paid_api_calls:0,external_messages_sent:0};
 let error = blockers.length ? 'input_incomplete' : null;
 const stop = (code, reason) => {error = code; blockers.push(reason);};
 const assumptions = ['輸入由使用者提供。評分、財務數字與手動交接來源需人工核對。'];
 if(!error){
  switch(id){
   case 'corporate-strategy': {
    const handoffFields = [facts.board_handoff_run_id,facts.board_reference,facts.board_result];
    if(handoffFields.some(Boolean)){
     if(!handoffFields.every(Boolean)){
      stop('input_incomplete','AI BOARD 回傳需要原決策交接執行 ID、來源編號及實際回傳摘要。');break;
     }
     if(!await findHandoff(owner,facts.board_handoff_run_id)){
      stop('handoff_not_found','找不到本人已核准的原決策交接。');break;
     }
     tools.push({tool:'owner-board-handoff',status:'matched',run_id:facts.board_handoff_run_id});
    }
    const options = ['a','b'].map(key => ({option:facts['option_'+key],fit:facts['fit_'+key],
     feasibility:facts['feasibility_'+key],score:2*facts['fit_'+key]+facts['feasibility_'+key]}));
    const ranked = options.toSorted((a,b)=>b.score-a.score);
    deliverables.push({kind:kinds[id],market:facts.market,customer:facts.customer,value_proposition:facts.offer,
     channel:facts.channel,revenue_model:facts.revenue_model,evidence:facts.evidence,resource_risk:facts.constraint,
     options,scoring:'適配分數 × 2 ＋ 可行分數',recommendation:ranked[0].score===ranked[1].score?'平手，需新增決策證據':ranked[0].option,
     plan_90_days:[{days:'1–30',action:'訪談指定客群並核對證據與資源限制'},
      {days:'31–60',action:'小規模試行並記錄成交、成本與交付容量'},
      {days:'61–90',action:'依試行結果決定擴大、修正或停止'}],
     board_handoff:facts.board_result?{state:'returned_by_owner',handoff_run_id:facts.board_handoff_run_id,reference:facts.board_reference,result:facts.board_result}:
      {state:'awaiting_manual_handoff',question:input.goal,return_fields:['board_handoff_run_id','board_reference','board_result']}});
    break;
   }
   case 'operations-management': {
    const today = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(now());
    const risk = Math.max(0,facts.workload-facts.capacity);
    let focus = null, schedule;
    try{schedule=findScheduleConflicts(facts.schedule_windows);}catch(e){
     stop('invalid_schedule_windows','時段格式不符，請核對台北時間與開始／結束。');break;
    }
    if(workSnapshot){
     const work = await workSnapshot(owner);
     if(!Array.isArray(work.projects)||!Array.isArray(work.tasks)) throw hqError('hq_database_unavailable');
     const projectIds = new Set(work.projects.filter(project=>project.workspace==='work').map(project=>project.id));
     const active = work.tasks.filter(task=>projectIds.has(task.project_id)&&task.work_state!=='done');
     focus = {active_tasks:active.length,overdue:active.filter(task=>task.due_at&&Date.parse(task.due_at)<now().getTime()).length,truncated:work.truncated===true};
     tools.push({tool:'focus-work-snapshot',status:'completed',scope:'owner/work',checked_at:now().toISOString()});
    }
    deliverables.push({kind:kinds[id],process:facts.process,deadline:facts.deadline,planned_hours:facts.workload,
     available_hours:facts.capacity,shortfall_hours:risk,deadline_risk:facts.deadline<today?'overdue':risk?'capacity_shortfall':'within_supplied_capacity',
     bottleneck:facts.bottleneck,focus,inventory:facts.inventory??null,booking_calendar_summary:facts.scheduling??null,supplied_schedule:schedule,
     next:risk?'調整交付範圍或安排額外產能，再由負責人確認期限':'由負責人核對排程限制及實際交付期限'});
    break;
   }
   case 'people-management':
    deliverables.push({kind:kinds[id],partner_role:facts.role,responsibility:facts.responsibility,
     acceptance:{deliverable:facts.deliverable,criteria:facts.criteria,reviewer:'HANA'},
     agreement_draft:facts.conditions??'待補合作條件',risk:facts.risk??'待人工評估履約風險',
     approval_gates:['確認分工與時程','以樣品或交付證據驗收','記錄人工決策']});
    break;
   case 'research-development': {
    if(!sourceReader?.available){stop('source_unavailable','公開技術來源工具未設定。');break;}
    try {
     const evidence = await sourceReader.readDocument(facts.source,facts.version);
     sources.push({...evidence,classification:facts.classification});
     tools.push({tool:'public-document-read',status:'verified',url:evidence.url,content_hash:evidence.content_hash,checked_at:evidence.checked_at});
     deliverables.push({kind:kinds[id],question:facts.question,classification:facts.classification,version:facts.version,
      source:evidence.url,version_evidence:evidence.excerpt,limitation:facts.limitation,version_note:facts.version_note??null,
      next:'由負責人核對適用產品、地區及生效日，再安排技術驗證。'});
    } catch(e){
     const code = ['hq_invalid_source','hq_source_not_authorized','hq_document_marker_missing','hq_source_timeout'].includes(e.code)?e.code:'hq_source_unavailable';
     stop(code,'技術文件查核受阻：'+code);
     tools.push({tool:'public-document-read',status:'blocked',error_code:code});
    }
    break;
   }
   case 'financial-management': {
    const contribution = money(facts.revenue)-money(facts.variable_cost), fixed = money(facts.fixed_cost);
    const margin = facts.revenue ? contribution/money(facts.revenue) : null;
    const flows = Object.fromEntries(['contracted','invoiced','recognized','received'].map(key=>[key,facts[key]??null]));
    Object.assign(metrics,{contribution:contribution/100,operating_result:(contribution-fixed)/100,contribution_margin:margin,
     break_even_revenue:margin>0?Math.ceil(fixed/margin)/100:null});
    deliverables.push({kind:kinds[id],currency:facts.currency,basis:facts.basis??'使用者輸入試算',
     scenario:{revenue:facts.revenue,variable_cost:facts.variable_cost,fixed_cost:facts.fixed_cost,
      contribution:metrics.contribution,operating_result:metrics.operating_result,margin,break_even_revenue:metrics.break_even_revenue},
     reported_stages:flows,billed_less_received:flows.invoiced!==null&&flows.received!==null?(money(flows.invoiced)-money(flows.received))/100:null,
     accounting_verified:false});
    break;
   }
   case 'business-systemization':
    deliverables.push({kind:kinds[id],process:facts.process,version:facts.version,
     steps:[{stage:'觸發',condition:facts.trigger},{stage:'前置檢查',condition:facts.dependency??'無申報前置條件'},
      {stage:'執行',owner:facts.owner},{stage:'驗收',condition:facts.acceptance},{stage:'例外交接',condition:facts.exception}],
     schedule_reference:facts.schedule??null,duplicate_schedule_entries:duplicateSchedules(facts.schedule),evidence_reference:facts.evidence??null,evidence_state:'待人工核對'});
    break;
  }
 }
 tools.unshift({tool:internalTools[id],status:error?'blocked':'completed'});
 return {state:error?'blocked':'review',error_code:error,deliverables,metrics,blockers,assumptions,sources,tools,
  next_actions:[error?'補齊資料或核對工具設定':'將成果交由 HANA 審核'],approval_required:true};
}
