// Deterministic work reviews and explicitly authorized, read-only evidence.
import {hqError} from './hq-registry.mjs';
import {publicUrl} from './hq-source.mjs';

const field = (key, label, type = 'text', required = true, options) => ({key,label,type,required,...(options?{options}:{})});
const optional = (key,label,type) => field(key,label,type,false);
const areas = ['To B','To G','To C','B2B2C'];
const sourceKinds = ['官方規定','業界標準','研究結果','待驗證假設'];
const approval = '由 HANA 核對證據並記錄人工審核。';
const dateOnly = /^20\d{2}-\d{2}-\d{2}$/;
const day = value => dateOnly.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
const localDay = date => new Date(date.getTime()+8*3600000).toISOString().slice(0,10);
const lines = value => value.split('\n').map(line => line.trim()).filter(Boolean);
const bodyText = (value,limit) => {
 if(typeof value!=='string'||!value.trim()||value.length>limit)throw hqError('hq_invalid_input');
 return value.trim();
};

export const internalCenters = {
 'corporate-strategy': {
  tool:'strategy-review', schema:'decision_review', action:'比較策略與建立 AI BOARD 交接',
  fields:[
   field('market','市場分類','select',true,areas),field('customer','目標客群'),field('offer','價值主張'),
   field('channel','銷售與收入模式'),field('evidence','已知證據及來源','textarea'),field('constraint','資源限制及競爭條件','textarea'),
   field('options','策略選項，每行填「方案｜效益分數 0–5｜可行分數 0–5｜風險分數 0–5」','textarea'),
   optional('board_reference','AI BOARD 原交接執行編號（回填時）'),optional('board_result','AI BOARD 實際回傳內容（回填時）','textarea')
  ],
 },
 'operations-management': {
  tool:'operations-review', schema:'delivery_review', action:'核對產能、專案期限與日曆衝突',
  fields:[
   field('process','營運範圍'),field('capacity','區間可用工時','number'),
   field('deadline','區間截止日（台北）','date'),field('bottleneck','已知瓶頸','textarea'),
   optional('work_items','工作清單，每行填「工作｜工時｜截止日 YYYY-MM-DD」','textarea'),
   optional('inventory','庫存、採購與供應商例外','textarea'),
   optional('include_focus','讀取此帳號 HANA WORK 現行專案','checkbox'),optional('calendar_month','讀取 Google Calendar 的月份（台北）','month'),
   optional('include_reservations','讀取公開課程場次及預約名額','checkbox'),optional('reservation_order_id','已授權查詢的預約訂單編號')
  ],
 },
 'people-management': {
  tool:'partner-review', schema:'partner_review', action:'評估夥伴、責任與交付條件',
  fields:[field('partner','合作夥伴或供應商'),field('role','合作角色'),field('deliverable','交付內容'),
   field('criteria','驗收標準','textarea'),field('responsibility','負責人及分工','textarea'),
   field('terms','擬議條件及風險','textarea'),optional('due','履約檢查日','date')],
 },
 'research-development': {
  tool:'research-review', schema:'research_review', action:'核對技術來源、版本與適用限制',
  fields:[
   field('question','研究問題'),field('publisher','公開頁面顯示的發布機構'),field('source','已授權的公開來源網址','url'),
   field('version','公開頁面可查到的版本或日期'),field('source_kind','資料分類','select',true,sourceKinds),
   field('limitation','適用範圍與研究限制','textarea'),optional('prior_version','先前版本'),
   optional('product','產品或教材研發方向')
  ],
 },
 'financial-management': {
  tool:'cost-review', schema:'cost_scenario', action:'試算成本、毛利、損益與收款差額',
  fields:[
   field('currency','幣別','select',true,['TWD','USD','JPY','EUR']),
   field('revenue','情境收入','money'),field('variable_cost','變動成本','money'),field('fixed_cost','固定成本','money'),
   field('basis','輸入依據與假設','textarea'),optional('units','預計銷售數量','number'),optional('target_margin','報價目標貢獻毛利率（%）','number'),
   optional('contracted','已簽約金額','money'),optional('invoiced','已開立發票金額','money'),
   optional('recognized','已認列收入','money'),optional('received','已實際收款金額','money'),
  ],
 },
 'business-systemization': {
  tool:'process-review', schema:'sop_review', action:'建立 SOP、例外流程與驗收清單',
  fields:[
   field('process','流程名稱'),field('trigger','啟動條件'),field('owner','負責角色'),
   field('steps','流程步驟，每行一項（寫明前置條件）','textarea'),field('acceptance','驗收條件，每行一項','textarea'),
   field('exception','失敗、重試及例外交接','textarea'),optional('version','SOP 版本'),optional('schedule','現行排程或部署紀錄','textarea')
  ],
 },
};

export function internalInput(id,value) {
 const center=internalCenters[id];
 if(!Object.hasOwn(internalCenters,id))throw hqError('hq_unknown_skill');
 if(value?.workspace!=='work')throw hqError('hq_work_only');
 const input={workspace:'work',goal:bodyText(value.goal,1000),facts:{}};
 if(value.context!==undefined&&value.context!==''){
  if(typeof value.context!=='string')throw hqError('hq_invalid_input');
  if(value.context.trim())input.context=bodyText(value.context,12000);
 }
 if(!value.facts||typeof value.facts!=='object'||Array.isArray(value.facts))throw hqError('hq_invalid_input');
 for(const spec of center.fields){
  const valueForField=value.facts[spec.key];
  if(valueForField==null||valueForField==='')continue;
  if(spec.type==='checkbox'){
   if(typeof valueForField!=='boolean')throw hqError('hq_invalid_input');
   if(valueForField)input.facts[spec.key]=true;
   continue;
  }
  if(spec.type==='number'||spec.type==='money'){
   const scale=spec.type==='money'?100:1;
   if(typeof valueForField!=='number'||!Number.isFinite(valueForField)||valueForField<0||valueForField>1e12||Math.abs(valueForField*scale-Math.round(valueForField*scale))>0.02)throw hqError('hq_invalid_input');
   input.facts[spec.key]=valueForField;
   continue;
  }
  const text=bodyText(valueForField,2000);
  if((spec.options&&!spec.options.includes(text))||(spec.type==='date'&&!day(text))||
     (spec.type==='month'&&!/^20\d{2}-(0[1-9]|1[0-2])$/.test(text)))throw hqError('hq_invalid_input');
  input.facts[spec.key]=spec.type==='url'?publicUrl(text).url:text;
 }
 return input;
}

function boundedRows(text,fields,parse) {
 const rows=lines(text);
 if(!rows.length||rows.length>25)return null;
 const parts=rows.map(row=>row.split(/[|｜]/).map(x=>x.trim()));
 if(parts.some(row=>row.length!==fields||row.some(value=>!value)))return null;
 const parsed=parts.map(parse);
 return parsed.every(Boolean)?parsed:null;
}
const success = (deliverable,extra={}) => ({deliverable,...extra});
const blocked = (code,message,extra={}) => ({code,blockers:[message],...extra});

async function strategy(f,{claim,readRun,now}) {
 const options=boundedRows(f.options,4,([option,benefit,feasibility,risk])=>{
  if(![benefit,feasibility,risk].every(value=>/^[0-5]$/.test(value)))return null;
  return {option,benefit:+benefit,feasibility:+feasibility,risk:+risk,score:+benefit + +feasibility - +risk};
 });
 if(!options||options.length<2||new Set(options.map(row=>row.option)).size!==options.length)return blocked('invalid_strategy_options','請提供至少兩個不同方案，效益、可行與風險各填 0–5 的整數。');
 options.sort((a,b)=>b.score-a.score);
 const eligible=options.filter(option=>option.score===options[0].score);
 const board={target:'HANA AI BOARD',status:'awaiting_manual_handoff',handoff_run_id:claim.run_id,request:'核對選項評分、資源假設與風險，回傳實際決策、理由及改變決策的條件。'};
 if(f.board_reference||f.board_result){
  if(!f.board_reference||!f.board_result)return blocked('board_receipt_incomplete','回填董事會成果時，請提供原交接執行編號及實際回傳內容。');
  const original=await readRun(f.board_reference);
  if(original?.skill_id!=='corporate-strategy'||original.skill_output?.deliverables?.[0]?.board?.status!=='awaiting_manual_handoff')return blocked('board_handoff_not_found','此工作區找不到可回填的 AI BOARD 交接。');
  Object.assign(board,{status:'manual_result_received',handoff_run_id:original.id,result:f.board_result});
 }
 return success({
  market:f.market,customer:f.customer,value_proposition:f.offer,revenue_model:f.channel,
  evidence:f.evidence,risks:f.constraint,options,leading_options:eligible.map(row=>row.option),
  resource_priority:'先配置可用資源於得分最高的方向。若同分，先以相同驗證成本比較。',
  board,actions:[{day:30,task:'確認需求、現有替代方案及可驗證證據'},{day:60,task:'測試優先方案的成交條件及交付成本'},{day:90,task:'以實測轉換與毛利重評分並記錄決策'}],
 },{sources:board.result?[{kind:'manual_agent_handoff',provider:'HANA AI BOARD',run_id:board.handoff_run_id,checked_at:now().toISOString(),verified:false}]:[]});
}

async function operations(f,{readFocus,readCalendar,readSlots,readOrder,now}) {
 const workItems=f.work_items?boundedRows(f.work_items,3,([name,hours,due])=>{
  if(!/^\d+(\.\d{1,2})?$/.test(hours)||!day(due)||+hours>1e6)return null;
  return {name,hours:Number(hours),due};
 }):[];
 if(!workItems)return blocked('invalid_work_items','請核對工作清單格式、工時及截止日。');
 if(!workItems.length&&!f.include_focus&&!f.calendar_month&&!f.include_reservations&&!f.reservation_order_id)return blocked('operations_scope_missing','請填入至少一筆工作，或選擇已授權的專案、日曆或預約來源。');
 const sources=[],trace=[],constraints=[],projects=[],calendarConflicts=[];
 const asOf=localDay(now());
 if(f.include_focus){
  try{
   if(!readFocus)throw hqError('focus_unavailable');
   projects.push(...await readFocus());
   sources.push({kind:'private_read',provider:'HANA WORK',records:projects.length,checked_at:now().toISOString(),verified:true});
   trace.push({tool:'focus-work-read',status:'verified',count:projects.length});
  }catch{constraints.push('HANA WORK 專案讀取失敗。');trace.push({tool:'focus-work-read',status:'blocked'});}
 }
 if(f.calendar_month){
  try{
   if(!readCalendar)throw hqError('calendar_authorization_required');
   const slots=await readCalendar(f.calendar_month);
   const busy=slots.filter(event=>event.status!=='cancelled'&&event.transparency!=='transparent').map(event=>({
    id:event.id,start:Date.parse(event.start.dateTime||event.start.date+'T00:00:00+08:00'),
    end:Date.parse(event.end.dateTime||event.end.date+'T00:00:00+08:00')
   })).filter(event=>Number.isFinite(event.start)&&event.end>event.start).sort((a,b)=>a.start-b.start);
   let latest=null;
   for(const event of busy){
    if(latest&&latest.end>event.start&&calendarConflicts.length<30)calendarConflicts.push({event_ids:[latest.id,event.id],starts_at:new Date(event.start).toISOString()});
    if(!latest||event.end>latest.end)latest=event;
   }
   sources.push({kind:'private_read',provider:'Google Calendar',period:f.calendar_month,records:busy.length,checked_at:now().toISOString(),verified:true});
   trace.push({tool:'google-calendar-readonly',status:'verified',count:busy.length});
  }catch(error){constraints.push('Google Calendar 讀取受阻（'+(error.code||'calendar_unavailable')+'）。');trace.push({tool:'google-calendar-readonly',status:'blocked'});}
 }
 let reservationCapacity=null,orderStatus=null;
 if(f.include_reservations){
  try{
   if(!readSlots)throw hqError('reservation_inventory_unavailable');
   const slots=(await readSlots()).filter(slot=>slot.date>=asOf&&slot.date<=f.deadline);
   if(slots.some(slot=>!day(slot.date)||!['開放','關閉'].includes(slot.status)||slot.booked<0||slot.capacity<0))throw hqError('reservation_inventory_unavailable');
   const open=slots.filter(slot=>slot.status==='開放');
   reservationCapacity={sessions:slots.length,public_open_sessions:open.length,full_sessions:open.filter(slot=>slot.booked>=slot.capacity).length,
    overbooked_sessions:slots.filter(slot=>slot.booked>slot.capacity).length,open_capacity_by_unit:[]};
   const available=new Map();
   for(const slot of open)available.set(slot.unit,(available.get(slot.unit)||0)+Math.max(0,slot.capacity-slot.booked));
   reservationCapacity.open_capacity_by_unit=[...available].map(([unit,seats])=>({unit,seats}));
   sources.push({kind:'public_read',provider:'HANA 預約公開場次',records:slots.length,checked_at:now().toISOString(),verified:true});
   trace.push({tool:'reservation-slots-read',status:'verified',count:slots.length});
  }catch{constraints.push('無法核對公開課程場次及剩餘名額。');trace.push({tool:'reservation-slots-read',status:'blocked'});}
 }
 if(f.reservation_order_id){
  try{
   if(!readOrder)throw hqError('reservation_read_access_required');
   if(!/^[A-Za-z0-9_-]{1,80}$/.test(f.reservation_order_id))throw hqError('invalid_reservation_order');
   orderStatus=await readOrder(f.reservation_order_id);
   if(!orderStatus)throw hqError('reservation_order_not_found');
   sources.push({kind:'private_read',provider:'HANA 預約訂單',records:1,checked_at:now().toISOString(),verified:true});
   trace.push({tool:'reservation-order-read',status:'verified',count:1});
  }catch(error){constraints.push('預約訂單唯讀核對受阻（'+(error.code||'reservation_read_unavailable')+'）。');trace.push({tool:'reservation-order-read',status:'blocked'});}
 }
 if(constraints.length&&!sources.length&&!workItems.length)return blocked('operations_sources_unavailable',constraints.join(' '),{trace});
 const load=Math.round(workItems.filter(row=>row.due<=f.deadline).reduce((sum,row)=>sum+row.hours,0)*100)/100;
 return success({
  process:f.process,as_of:asOf,deadline:f.deadline,capacity_hours:f.capacity,estimated_hours:load,
  overload_hours:Math.max(0,Math.round((load-f.capacity)*100)/100),bottleneck:f.bottleneck,
  overdue:workItems.filter(row=>row.due<asOf),outside_window:workItems.filter(row=>row.due>f.deadline),
  focus_due:projects.filter(row=>row.due_at&&localDay(new Date(row.due_at))<=f.deadline).slice(0,30),
  hours_scope:'估算僅計入有填工時且在期限內的工作。',calendar_conflicts:calendarConflicts,
  reservation_capacity:reservationCapacity,reservation_order:orderStatus,
  inventory_exceptions:f.inventory||null,next:'先確認期限內超載、逾期及日曆衝突，再設定責任人。',
 },{sources,trace,blockers:constraints});
}

async function research(f,{sourceReader}) {
 if(!sourceReader?.available)return blocked('research_source_unavailable','公開技術來源工具尚未設定。');
 let evidence;
 try{evidence=await sourceReader.read({website:f.source,source_url:f.source,company_name:f.publisher});}
 catch(error){return blocked(error.code||'research_source_unavailable','公開來源或發布機構無法核對。',{trace:[{tool:'public-source-read',status:'blocked',url:f.source,error_code:error.code}]});}
 const {url,checked_at,content_hash}=evidence;
 const versionAt=evidence.text.normalize('NFKC').toLowerCase().indexOf(f.version.normalize('NFKC').toLowerCase());
 const versionMatch=versionAt>=0;
 const sources=[{url,checked_at,content_hash,excerpt:versionMatch?evidence.text.slice(Math.max(0,versionAt-150),versionAt+250):evidence.excerpt,
  verified:true,publisher_confirmed:true,version_confirmed:versionMatch,classification:f.source_kind,classification_basis:'使用者分類，待人工核對'}];
 const trace=[{tool:'public-source-read',status:'verified',url,checked_at,content_hash}];
 if(!versionMatch)return blocked('research_version_unconfirmed','已讀到公開來源，頁面文字未核對到指定版本或日期。',{sources,trace});
 return success({
  question:f.question,publisher:f.publisher,version:f.version,classification:f.source_kind,
  previous_version:f.prior_version||null,version_review:f.prior_version===f.version?'版本相同':'舊版逐條差異待補原始文件',
  limitation:f.limitation,development_next:f.product?'以「'+f.product+'」建立資料適用性審查。':'核對原文適用範圍及產品類別。',
  evidence_boundary:'已核對頁面、機構和版本文字。法規效力、安全性與配方適用性需由 HANA 核對原文。',
 },{sources,trace});
}

function finance(f) {
 if(f.units===0||f.target_margin>=100)return blocked('invalid_finance_basis','預計銷量需大於零，報價目標毛利率須低於 100%。');
 const minor = value => Math.round(value*100);
 const fromMinor = value => value/100;
 const revenue=minor(f.revenue),variable=minor(f.variable_cost),fixed=minor(f.fixed_cost);
 const contribution=revenue-variable,margin=revenue>0?contribution/revenue:null;
 const contracted=f.contracted??null,invoiced=f.invoiced??null,recognized=f.recognized??null,received=f.received??null;
 return success({
  currency:f.currency,basis:f.basis,scenario:true,revenue:f.revenue,variable_cost:f.variable_cost,fixed_cost:f.fixed_cost,
  contribution:fromMinor(contribution),operating_result:fromMinor(contribution-fixed),contribution_margin:margin,
  break_even_revenue:margin>0?fromMinor(Math.ceil(fixed/margin)):null,
  quote_per_unit:f.units&&f.target_margin!=null?fromMinor(Math.ceil(variable/f.units/(1-f.target_margin/100))):null,
  contracted,invoiced,recognized,received,invoice_less_collections:invoiced!==null&&received!==null?fromMinor(minor(invoiced)-minor(received)):null,
  recognized_less_collections:recognized!==null&&received!==null?fromMinor(minor(recognized)-minor(received)):null,
 });
}

function partners(f){
 return success({partner:f.partner,role:f.role,deliverable:f.deliverable,acceptance_criteria:lines(f.criteria),
  responsibility:lines(f.responsibility),proposed_terms_and_risks:lines(f.terms),delivery_checkpoint:f.due||null,
  next:'確認交付人、驗收人及例外處理後交由 HANA 審核。'});
}

function systemization(f){
 const steps=lines(f.steps).map((step,index)=>({step,number:index+1,after:index||null}));
 return success({process:f.process,version:f.version||'draft-1',owner:f.owner,trigger:f.trigger,steps,
  flow:[f.trigger,...steps.map(row=>row.step),'人工驗收'].join(' → '), acceptance:lines(f.acceptance),
  exception:f.exception,existing_schedule:f.schedule||null,
  escalation:'確認失敗紀錄及重試條件，無法恢復時交人工處置。'});
}

const runners={
 'corporate-strategy':strategy,'operations-management':operations,'people-management':partners,
 'research-development':research,'financial-management':finance,'business-systemization':systemization,
};
const expectedResults={
 'corporate-strategy':{market:'string',options:'array',leading_options:'array',actions:'array',board:'object'},
 'operations-management':{capacity_hours:'number',estimated_hours:'number',overload_hours:'number',calendar_conflicts:'array'},
 'people-management':{partner:'string',role:'string',acceptance_criteria:'array',responsibility:'array'},
 'research-development':{publisher:'string',version:'string',classification:'string',limitation:'string'},
 'financial-management':{currency:'string',basis:'string',contribution:'number',operating_result:'number'},
 'business-systemization':{process:'string',steps:'array',flow:'string',acceptance:'array',exception:'string'},
};
function checkDeliverable(id,deliverable){
 for(const [key,type] of Object.entries(expectedResults[id])){
  const value=deliverable?.[key];
  const matches=type==='array'?Array.isArray(value):typeof value===type;
  if(!matches||value===null||(type==='number'&&!Number.isFinite(value)))throw hqError('hq_review_schema_invalid');
 }
}

export async function internalReview(skill,input,context) {
 const id=skill.id,center=internalCenters[id];
 const missing=center.fields.filter(spec=>spec.required&&!Object.hasOwn(input.facts,spec.key));
 const result=missing.length
  ?{code:'input_incomplete',blockers:missing.map(spec=>'缺少輸入：'+spec.label)}
  :await runners[id](input.facts,context);
 if(!result.code)checkDeliverable(id,result.deliverable);
 const state=result.code?'blocked':'review';
 const sources=result.sources||[], toolResults=result.trace||[];
 const mode=sources.some(source=>source.kind==='private_read')?'authorized_private_read'
  :(sources.some(source=>source.kind==='public_read')||(id==='research-development'&&sources.length))?'public_url_read':'rules';
 return {state,error_code:result.code||null,sources,opportunities:[],
  tool_results:[...toolResults,{tool:center.tool,status:state==='review'?'completed':'blocked',error_code:result.code||null}],
  output:{goal:input.goal,center_id:id,skill_id:id,skill_version:skill.version,skill_hash:skill.hash,
   sources,assumptions:['輸入資料與分析結果由 HANA 核對。'],deliverables:result.deliverable?[{kind:center.schema,...result.deliverable}]:[],
   metrics:{paid_api_calls:0,external_messages_sent:0},blockers:result.blockers||[],next_actions:[approval],
   approval_required:true,mode,completion:result.code?'blocked':result.blockers?.length?'partial':'awaiting_review',external_delivery:false}};
}
