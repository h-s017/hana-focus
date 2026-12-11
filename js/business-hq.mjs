// HANA BUSINESS HQ is part of the existing signed-in composer, not another board.
import {taipeiInput} from './calendar-sync-app.mjs';
import {centerFields} from './hq-center-fields.mjs';
import {taiwanCounties} from './taiwan-counties.mjs';
const labels={'corporate-strategy':'企業策略','operations-management':'營運管理','sales-marketing':'業務與行銷','people-management':'人才與合作','research-development':'研究與開發','financial-management':'財務管理','business-systemization':'經營系統化'};
const stages={identified:'已識別・待查核',qualified:'已篩選',proposal_draft:'提案草稿',approved:'內部核准・未聯絡',contacted:'已聯絡・人工紀錄',negotiating:'洽談中',won:'成交・人工紀錄',lost:'未成交・人工紀錄'};
const messages={hq_brand_version_changed:'品牌治理版本已變更，請依目前版本建立新要求。',hq_brand_review_required:'請確認六項品牌治理檢核並填寫至少10字的審核依據。',hq_invalid_input:'請填寫工作目標、產業、區域、服務及1–10的數量上限，並核對每行公司格式。',hq_invalid_source:'來源須為公司公開 HTTPS 網址，且與官網同網域。',hq_manual_record_required:'請確認已實際聯絡，並填寫至少10字的人工紀錄。',hq_setup_required:'商務服務或資料庫尚未接通。',hq_work_only:'商務資料僅限 HANA WORK。',hq_request_conflict:'這個要求的內容或技能版本已改變，請建立新要求。',hq_persistence_uncertain:'保存結果尚未確認。請保持原要求重試，或更新紀錄核對；不會重複建立。',hq_state_conflict:'紀錄已改變，請更新後再試。',hq_source_unavailable:'來源工具尚未接通，人工內容仍未查核。',hq_database_unavailable:'資料庫未能確認成功，請更新並核對原要求。'};
export function exportOpportunities(rows){
 const cell=s=>'"'+String(s??'').replace(/^[\s]*[=+@-]/,m=>"'"+m).replaceAll('"','""')+'"';
 const keys=['company_name','website','canonical_domain','source_url','source_checked_at','evidence_excerpt_or_summary','fit_score','fit_reason','stage','next_followup_at','draft'];
 return '\uFEFF'+keys.map(cell).join(',')+'\r\n'+rows.map(r=>keys.map(k=>cell(r[k])).join(',')).join('\r\n')+'\r\n';
}
export function mountBusinessHQ(host,{db,owner,form,titleInput,briefInput,onModeChange=()=>{}}){
 let active=false,workspace='work',view='work',disposed=false,busy=false,epoch=0,snapshot={opportunities:[],runs:[],reviews:[]},catalogue=null,request=null,generalDraft=null,businessDraft=null;
 let searching=false,searchVersion=0;
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};
 const button=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b;};
 const notice=el('p');notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');
 const heading=el('h2','HANA BUSINESS HQ｜企業經營總部'),intro=el('p','在各中心建立任務、核對工具與來源，並審核私人執行成果。');
 const skills=el('ul');skills.className='hq-skills';const results=el('div');results.className='hq-results';
 const mode=el('select');mode.name='hq_skill';mode.setAttribute('aria-label','處理方式');const ordinary=el('option','一般專案工作');ordinary.value='project-work';mode.append(ordinary);
 for(const [id,label] of Object.entries(labels)){const option=el('option',label+(id==='sales-marketing'?'｜B2B 商務開發':'｜尚未接入'));option.value=id;option.disabled=id!=='sales-marketing';mode.append(option);}
 const modeLabel=el('label','處理方式');modeLabel.append(mode);form.prepend(modeLabel);
 const center=el('select');center.setAttribute('aria-label','經營中心');
 const centerLabel=el('label','經營中心');centerLabel.append(center);centerLabel.hidden=true;form.prepend(centerLabel);
 for(const [id,label] of Object.entries(labels)){
  const option=el('option',label);option.value=id;option.disabled=id!=='sales-marketing';center.append(option);
 }
 center.value='sales-marketing';
 const internal=el('fieldset');internal.className='hq-fields';internal.hidden=internal.disabled=true;
 const internalLegend=el('legend');internal.append(internalLegend);form.append(internal);
 const centerPanels=new Map();
 const centerInputs=new Map();
 for(const [id,definitions] of Object.entries(centerFields)){
  const panel=el('div');panel.hidden=true;internal.append(panel);
  const inputs={};
  for(const [key,spec] of Object.entries(definitions)){
   const [label,type,...values]=Array.isArray(spec)?spec:[spec,'text'];
   const numeric=['number','amount','score'].includes(type);
   const input=el(values.length||type==='select'?'select':numeric||type==='date'?'input':'textarea');
   input.setAttribute('aria-label',label);
   if(input.tagName==='SELECT'){
    const placeholder=el('option','請選擇');placeholder.value='';input.append(placeholder);
    for(const value of [type,...values]){const option=el('option',value);option.value=value;input.append(option);}
   }else if(numeric){input.type='number';input.min='0';input.max=type==='score'?'5':'1000000000000';input.step=type==='score'?'1':type==='amount'?'0.01':'any';}
   else if(type==='date')input.type='date';
   else{input.rows=2;input.maxLength=2000;}
   const wrapper=el('label',label);wrapper.append(input);panel.append(wrapper);
   inputs[key]={input,numeric};
  }
  centerPanels.set(id,panel);centerInputs.set(id,inputs);
 }
 const selectedId=()=>mode.value;
 const internalAction=id=>Object.hasOwn(centerFields,id)?'hq_internal_review':'hq_run';
 function updateOptions(){
  const ready=id=>id==='sales-marketing'||catalogue?.skills?.some(record=>record.id===id&&record.supported_actions?.includes('hq_internal_review'));
  for(const option of [...center.options,...mode.options]){
   if(option.value==='project-work')continue;
   option.disabled=!ready(option.value);
   if(option.parentNode===mode)option.textContent=labels[option.value]+(option.value==='sales-marketing'?'｜B2B 商務開發':option.disabled?'｜尚未接入':'');
  }
 }
 function readFacts(id){
  return Object.fromEntries(Object.entries(centerInputs.get(id)).flatMap(([key,{input,numeric}])=>
   input.value.trim()?[[key,numeric?Number(input.value):input.value.trim()]]:[]));
 }
 const fields=el('fieldset');fields.className='hq-fields';fields.hidden=true;fields.disabled=true;
 const field=(label,name,type='text',max=100)=>{const l=el('label',label),n=el(type==='textarea'?'textarea':'input');n.name=name;if(type!=='textarea')n.type=type;n.maxLength=max;n.setAttribute('aria-label',label);l.append(n);fields.append(l);return n;};
 const industry=field('產業','hq_industry'),region=field('區域','hq_region'),services=field('希望提供的服務','hq_services','textarea',1000),limit=field('數量上限（1–10）','hq_limit','number');limit.min='1';limit.max='10';limit.value='5';
 const counties=el('datalist');counties.id='hq-taiwan-counties';region.setAttribute('list',counties.id);
 for(const county of taiwanCounties){const option=el('option');option.value=county;counties.append(option);}
 fields.append(counties);
 const discovery=el('section');discovery.className='hq-discovery';
 const findButton=button('尋找商機',()=>void discover());
 const discoveryStatus=el('p');discoveryStatus.setAttribute('role','status');
 const suggestions=el('ul');
 let discovered=[];
 const selectBatch=button('選入本批候選',()=>{
  const count=discovered.filter(candidate=>selectCandidate(candidate,true)).length;
  discoveryStatus.textContent=count?'已選入 '+count+' 家公司。核對後即可送出查核及建檔。':'沒有可再選入的候選。請檢查表單重複項目或數量上限。';
 });selectBatch.hidden=true;
 discovery.append(findButton,selectBatch,discoveryStatus,suggestions);fields.append(discovery);
 const companies=field('公司來源（每行：公司名稱 | 官網 | 來源網址）','hq_companies','textarea',16000);companies.rows=4;
 const excerpt=field('人工補充的來源內容（未查核）','hq_excerpt','textarea',4000);excerpt.rows=3;
 const assisted=el('input');assisted.type='checkbox';assisted.name='hq_assisted';
 const assistedLabel=el('label','使用 AI 分析已核對的公開來源並草擬個別提案（使用核准的 API 額度）');assistedLabel.prepend(assisted);assistedLabel.hidden=true;fields.append(assistedLabel);
 fields.append(el('p','送出建檔前，請核對公司名稱和官網。網頁查核使用已授權的網域，人工補充內容會標示為未查核。'));
 form.append(fields);
 function download(content,name,mime){const url=URL.createObjectURL(new Blob([content],{type:mime})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 async function invoke(body){const {data,error}=await db.functions.invoke('hana-automation',{body:{...body,workspace:'work'}});let code=data?.error;try{if(!code&&error)code=(await error.context?.json())?.error;}catch{}if(error||code)throw Object.assign(Error(code||'hq_persistence_uncertain'),{code:code||'hq_persistence_uncertain'});return data;}
 const workVisible=()=>workspace==='work'&&['business-hq','work','agents'].includes(view);
 const pendingKey='hana-hq-request:'+owner;
 const confirmAssisted=()=>confirm('使用核准的模型額度，將已核對的公司公開摘錄和本次產業、區域、服務條件交給 OpenAI 進行分析？成果會保存為內部草稿。');
 const searchFields=[industry,region,services,limit];
 function updateDiscovery(){
  const ready=catalogue?.research?.discovery===true;
  findButton.disabled=searching||!ready;
  selectBatch.hidden=!discovered.length;selectBatch.disabled=searching||!ready;
  assistedLabel.hidden=catalogue?.generation!=='optional_assisted';
  if(assistedLabel.hidden)assisted.checked=false;
  if(!ready&&!searching)discoveryStatus.textContent=catalogue?'搜尋服務尚未啟用。你仍可填寫公司來源。':'正在確認搜尋服務設定…';
  else if(ready&&!searching&&!discoveryStatus.textContent)discoveryStatus.textContent='以產業和區域搜尋公開來源。選入的公司會先加入下方表單。';
 }
 function clearDiscovery(){searchVersion++;discovered=[];suggestions.replaceChildren();discoveryStatus.textContent='';updateDiscovery();}
 for(const input of searchFields)input.addEventListener('input',clearDiscovery);
 updateDiscovery();
 function selectCandidate(candidate,batch=false){
  const rows=companies.value.split('\n').filter(row=>row.trim());
  const known=rows.some(row=>{
   try{return new URL(row.split(/[|｜]/)[1]?.trim()).hostname.toLowerCase().replace(/^www\./,'')===candidate.canonical_domain;}
   catch{return false;}
  });
  if(known){if(!batch)discoveryStatus.textContent='這個網域已在本次表單。';return false;}
  if(rows.length>=Number(limit.value)){if(!batch)discoveryStatus.textContent='已達本次數量上限。可先移除一家公司，再選入。';return false;}
  const source=candidate.source_url.replaceAll('|','%7C').replaceAll('｜','%EF%BD%9C');
  rows.push([candidate.company_name,candidate.website,source].join(' | '));
  companies.value=rows.join('\n');
  if(!batch)discoveryStatus.textContent='已把「'+candidate.company_name+'」加入表單。核對名稱及官網後再送出。';
  return true;
 }
 async function discover(){
  if(searching||disposed||!active||!workVisible()||!catalogue?.research?.discovery)return;
  for(const input of searchFields)if(!input.value.trim()||!input.reportValidity()){
   discoveryStatus.textContent='請填寫產業、區域、希望提供的服務及數量上限。';input.focus();return;
  }
  searching=true;const version=++searchVersion;discovered=[];suggestions.replaceChildren();
  discoveryStatus.textContent='正在搜尋公開來源…';updateDiscovery();
  try{
   const criteria={industry:industry.value,region:region.value,services:services.value,limit:Number(limit.value)};
   const value=await invoke({action:'hq_discover',criteria});
   if(disposed||version!==searchVersion||!active||!workVisible())return;
   if(!Array.isArray(value?.candidates))throw Error('Invalid search response');
   for(const candidate of value.candidates){
    const item=el('li');item.className='hq-opportunity';
    item.append(el('h4',candidate.company_name),el('p',candidate.reason),el('p',candidate.approach));
    if(candidate.excerpt)item.append(el('p',candidate.excerpt));
    try{
     const url=new URL(candidate.source_url);
     if(url.protocol!=='https:'||url.username||url.password)continue;
     const link=el('a',candidate.source_title);link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';item.append(link);
    }catch{continue;}
    item.append(el('p','待確認公司名稱、官網及合作需求。'+(candidate.source_check_available?'可在送出後查核來源。':'此網域尚未授權自動查核。')),button('加入公司來源',()=>selectCandidate(candidate)));
    discovered.push(candidate);suggestions.append(item);
   }
   discoveryStatus.textContent=suggestions.children.length?'找到 '+suggestions.children.length+' 筆待查核候選。':'沒有找到新的候選公司。可縮小或調整產業和區域。';
  }catch(error){
   if(!disposed&&version===searchVersion&&active&&workVisible())discoveryStatus.textContent=error.code==='hq_discovery_rate_limited'?'搜尋已達服務上限，請稍後再試。':error.code==='hq_discovery_not_configured'?'搜尋服務尚未啟用。':'搜尋暫時無法完成，原表單與商機紀錄已保留。';
  }finally{searching=false;if(!disposed)updateDiscovery();}
 }
 function render(){
  if(disposed||!workVisible())return;
  const selected=selectedId(),sales=selected==='sales-marketing';
  skills.replaceChildren();for(const [id,label] of Object.entries(labels)){
   const record=catalogue?.skills?.find(s=>s.id===id);
   const state=record?.supported_actions?.includes('hq_internal_review')?Object.entries(record.tool_readiness||{}).map(([tool,status])=>tool+' '+({available:'已接通',configured_allowlist:'限授權來源',not_configured:'未設定',manual_handoff:'人工交接',manual_input:'人工提供'}[status]||status)).join('、'):record?.status==='available'?'可建檔與審核。搜尋'+(catalogue.research?.discovery?'已設定':'尚未啟用')+'，公開來源查核'+(catalogue.research?.available?'限已授權網域':'尚未接通')+'，生成式分析'+(catalogue.generation==='optional_assisted'?'已設定、可逐批選用':'尚未啟用')+'。':record?'僅有技能文件，執行工具尚未接通。':'連線狀態待確認。';
   const latest=snapshot.runs.find(r=>r.skill_id===id&&['review','approved'].includes(r.skill_state)&&r.finished_at);
   const waiting=snapshot.runs.filter(r=>r.skill_id===id&&r.skill_state==='review').length;
   skills.append(el('li',label+'｜'+state+' 待審核 '+waiting+(latest?'，最近執行 '+new Date(latest.finished_at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}):'')));
  }
  results.replaceChildren();results.append(el('h3',sales?'商機與提案':(labels[selected]||'')+'成果'));
  const governance=catalogue?.brand_governance;
  if(governance){const section=el('section');section.className='hq-run';section.append(el('h4','品牌治理｜共同決策基準'),el('p',governance.profile_version?'核准品牌版本：'+governance.profile_version+'｜執行前請核對下列項目。':'品牌文件尚未確認；目前只能整理內部草稿，不代表符合品牌定位。'));
   if(catalogue.brand_profile){const p=catalogue.brand_profile;const d=el('details');d.append(el('summary','查閱核准品牌文件摘要'));for(const [key,label] of [['positioning','定位'],['audience','客群'],['narrative','敘事'],['delivery','交付'],['disclosure','資訊揭露'],['identity','識別規範']])d.append(el('p',label+'：'+p[key]));section.append(d);}
   const list=el('ul');for(const check of governance.checks||[])list.append(el('li',check.label));section.append(list);results.append(section);}
  const bar=el('div');bar.className='hq-actions';bar.append(button('更新商務紀錄',()=>void operate(refresh)),button('建立新的商務要求',()=>{request=null;try{sessionStorage.removeItem(pendingKey);}catch{}notice.textContent='下次送出會建立新要求；既有商機仍依網域去重。';}));if(sales)bar.append(button('匯出有來源商機 CSV',()=>download(exportOpportunities(snapshot.opportunities.filter(o=>o.source_checked_at)),'hana-business-opportunities.csv','text/csv;charset=utf-8')),button('匯出商機與提案 JSON',()=>download(JSON.stringify({...snapshot,runs:snapshot.runs.filter(run=>run.skill_id==='sales-marketing'),reviews:snapshot.reviews.filter(review=>snapshot.runs.some(run=>run.skill_id==='sales-marketing'&&run.task_id===review.task_id))},null,2),'hana-business-review.json','application/json;charset=utf-8')));results.append(bar);
  if(sales&&!snapshot.opportunities.length)results.append(el('p','目前沒有商機紀錄。填寫商機開發需求與公司來源，即可建立第一筆。'));
  for(const o of sales?snapshot.opportunities:[]){
   const scoreLabel=o.score_components?.mode==='assisted'?'AI 評估：':'適配度：';
   const card=el('article');card.className='hq-opportunity';card.append(el('h4',o.company_name),el('p',stages[o.stage]||o.stage),el('p',o.fit_score===null?o.fit_reason:scoreLabel+o.fit_score+'/10｜'+o.fit_reason));
   if(o.source_url){const a=el('a','開啟公司來源');try{const u=new URL(o.source_url);if(u.protocol==='https:'){a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';card.append(a);}}catch{}}
   card.append(el('p','查核時間：'+(o.source_checked_at?new Date(o.source_checked_at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}):'未由工具查核')));
   const evidence=el('details');evidence.append(el('summary','查看證據與缺漏'),el('p',o.evidence_excerpt_or_summary||'沒有已取得的來源內容。'));card.append(evidence);
   if(o.draft){const d=el('details');d.append(el('summary',o.draft.startsWith('AI 商務提案草稿')?'查看 AI 提案草稿':'查看規則式提案草稿'),el('pre',o.draft));card.append(d);}
   const next=el('input');next.type='datetime-local';next.value=taipeiInput(o.next_followup_at);next.setAttribute('aria-label','下次追蹤：'+o.company_name);
   card.append(el('p','下次追蹤（台北時間，只保存日期，不建立排程通知）'),next,button('儲存追蹤日期',()=>void operate(async()=>{await invoke({action:'hq_followup',opportunity_id:o.id,revision:o.revision,next_followup_at:next.value?new Date(next.value+'+08:00').toISOString():null});await refresh();})));
   if(['approved','contacted','negotiating'].includes(o.stage)){
    const log=el('details');log.append(el('summary','記錄已實際發生的商務進展'));
    const stage=el('select');stage.setAttribute('aria-label','商務進展：'+o.company_name);for(const s of o.stage==='approved'?['contacted']:['negotiating','won','lost']){const opt=el('option',stages[s]);opt.value=s;stage.append(opt);}
    const note=el('textarea');note.maxLength=2000;note.placeholder='實際日期、聯絡管道與結果（至少10字）';note.setAttribute('aria-label','人工聯絡紀錄：'+o.company_name);const confirmed=el('input');confirmed.type='checkbox';const l=el('label','確認這是我已實際完成的聯絡或進展');l.prepend(confirmed);
    log.append(stage,note,l,button('保存人工紀錄',()=>void operate(async()=>{if(!confirmed.checked||note.value.trim().length<10)throw Object.assign(Error(),{code:'hq_manual_record_required'});await invoke({action:'hq_track',opportunity_id:o.id,revision:o.revision,stage:stage.value,note:note.value,manual_confirmation:true});await refresh();})));card.append(log);
   }
   results.append(card);
  }
  const runs=el('section');runs.append(el('h3','執行與審核'));
  for(const r of snapshot.runs.filter(r=>r.skill_id===selected)){
   const card=el('article');card.className='hq-run';card.append(el('h4',r.skill_input?.goal||'技能工作'),el('p','狀態：'+({blocked:'受阻',failed:'失敗',running:'執行中',review:'待 HANA 審核',approved:'內部核准・未寄送',rejected:'已退回'}[r.skill_state]||r.skill_state)),el('p',r.skill_id+'｜版本 '+r.skill_version+'｜嘗試 '+r.skill_attempt));
   if(!sales)card.append(el('p','執行 ID：'+r.id));
   if(r.finished_at)card.append(el('p','結束時間：'+new Date(r.finished_at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})));
   if(!sales&&r.skill_output?.deliverables?.length){
    const output=el('details');output.open=true;output.append(el('summary','查看中心成果'),el('pre',JSON.stringify(r.skill_output.deliverables,null,2)));
    card.append(output);
   }
   const brand=r.skill_output?.brand_governance;
   if(brand)card.append(el('p','品牌治理 '+brand.policy_version+'｜'+(brand.profile_version?'依品牌版本 '+brand.profile_version+' 待人工確認':'核准品牌文件待確認；不代表品牌審核通過')));
   if(r.skill_error_code)card.append(el('p','原因：'+r.skill_error_code));for(const b of r.skill_output?.blockers||[])card.append(el('p',b));
   for(const row of r.skill_output?.analysis||[]){const d=el('details');d.append(el('summary',row.company_name+'｜AI 分析・待人工核對'),el('p','已核對的頁面摘錄：'+row.quote),el('p','業務判讀：'+row.offer),el('p','需求假設：'+row.need_hypothesis),el('p','合作草稿：'+row.proposal),el('p','驗證問題：'+row.validation_question));card.append(d);}
   const details=el('details');details.append(el('summary','來源、工具與版本紀錄'),el('p','內容 SHA-256：'+r.skill_hash),el('p','技能來源：'+r.skill_source));for(const t of r.skill_tool_results||[])details.append(el('p',t.tool+'｜'+(t.status||'')+'｜'+(t.url||t.error_code||t.version||'')));
   for(const source of r.skill_sources||[]){
    try{const url=new URL(source.url);if(url.protocol!=='https:'||url.username||url.password)continue;
     const link=el('a','開啟來源');link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';details.append(link,el('p',source.excerpt),el('p','來源 SHA-256：'+source.content_hash));
    }catch{}
   }
   card.append(details);
   if(r.skill_error_code==='input_incomplete')card.append(el('p','補齊欄位後送出新要求，原紀錄會保留。'));
   else if(['blocked','failed','rejected','running'].includes(r.skill_state)&&r.skill_attempt<5)card.append(button(r.skill_state==='running'?'超過5分鐘後恢復執行':'補齊來源或連線後重試',()=>void operate(async()=>{if(r.skill_input?.generation_mode==='assisted'&&!confirmAssisted())return;await invoke({action:internalAction(r.skill_id),skill_id:r.skill_id,request_id:r.request_id,input:r.skill_input,retry:true});await refresh();})));
   if(r.skill_state==='review'){
    const note=el('textarea');note.maxLength=2000;note.setAttribute('aria-label','審核意見：'+r.skill_input.goal);card.append(note);
    const brandConfirmed=el('input');brandConfirmed.type='checkbox';
    if(brand?.profile_version){const label=el('label','我已核對六項品牌治理條件，並在審核意見填寫依據。');label.prepend(brandConfirmed);card.append(label);}
    for(const decision of ['approved','rejected'])card.append(button(decision==='approved'?'核准這批內部草稿':'退回這批草稿',()=>void operate(async()=>{if(decision==='approved'&&brand?.profile_version&&(!brandConfirmed.checked||note.value.trim().length<10)){notice.textContent=messages.hq_brand_review_required;return;}if(!confirm('只記錄 HANA 內部審核，不會聯絡客戶或發布。'))return;await invoke({action:'hq_review',run_id:r.id,decision,note:note.value,...(brand?.profile_version?{brand_review:{confirmed:brandConfirmed.checked,profile_version:brand.profile_version}}:{})});await refresh();})));
   }
   for(const v of snapshot.reviews.filter(v=>v.task_id===r.task_id))card.append(el('p',new Date(v.created_at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})+'｜'+v.decision+'｜'+(v.note||'')));
   runs.append(card);
  }
  results.append(runs);
 }
 async function refresh(){const version=epoch;if(!workVisible())return;const value=await invoke({action:'hq_snapshot'});if(!value||!['opportunities','runs','reviews'].every(k=>Array.isArray(value[k])))throw Object.assign(Error(),{code:'hq_setup_required'});if(disposed||version!==epoch||!workVisible())return;snapshot=value;render();}
 async function load(){if(!workVisible())return;const version=epoch;try{const c=await invoke({action:'hq_catalog'});if(disposed||version!==epoch||!workVisible())return;catalogue=c;updateOptions();discoveryStatus.textContent='';updateDiscovery();render();await refresh();notice.textContent=c.research.available?'可查核已授權的公開網址。':'來源工具尚未接通。可保存人工來源，但會標為受阻、未查核。';}catch(e){if(!disposed&&version===epoch){notice.textContent=messages[e.code]||'商務服務尚無法確認，原有工作仍保留。';render();}}}
 async function operate(fn){if(busy||disposed||!workVisible())return;busy=true;const v=epoch;for(const b of host.querySelectorAll('button'))b.disabled=true;try{await fn();}catch(e){if(!disposed&&v===epoch)notice.textContent=messages[e.code]||'操作未確認成功，請更新紀錄並以原要求重試。';}finally{busy=false;if(!disposed&&v===epoch)for(const b of host.querySelectorAll('button'))b.disabled=false;}}
 function changeMode(){const next=mode.value!=='project-work'&&workspace==='work';if(next&&!active){generalDraft={title:titleInput.value,brief:briefInput.value};titleInput.value=businessDraft?.title||'';briefInput.value=businessDraft?.brief||'';}if(!next&&active){businessDraft=workspace==='work'?{title:titleInput.value,brief:briefInput.value}:null;titleInput.value=generalDraft?.title||'';briefInput.value=generalDraft?.brief||'';}active=next;const sales=active&&selectedId()==='sales-marketing';
 fields.hidden=fields.disabled=!sales;
 internal.hidden=internal.disabled=!active||sales;
 for(const [id,panel] of centerPanels){
  panel.hidden=!active||selectedId()!==id;
  for(const {input} of Object.values(centerInputs.get(id)))input.disabled=panel.hidden;
 }
 internalLegend.textContent=labels[selectedId()]||'';
 for(const f of [industry,region,services,limit])f.required=sales;
 results.hidden=!active||!workVisible();render();onModeChange(active);}
 mode.onchange=changeMode;
 center.onchange=()=>{mode.value=center.value;changeMode();};
 const skillDetails=el('details');skillDetails.append(el('summary','七項專業技能與接入狀態'),skills);host.className='business-hq';host.append(heading,intro,skillDetails,notice);results.hidden=true;form.after(results);
 return {
  get active(){return active;},
  get sales(){return selectedId()==='sales-marketing';},
  async submit(){
   if(!active||!workVisible())throw Object.assign(Error(),{code:'hq_work_only'});
   const skillId=selectedId(),isInternal=Object.hasOwn(centerFields,skillId);
   const input=isInternal?{workspace:'work',goal:titleInput.value.trim(),facts:readFacts(skillId)}:{workspace:'work',goal:titleInput.value.trim(),context:briefInput.value.trim(),industry:industry.value.trim(),region:region.value.trim(),services:services.value.trim(),limit:Number(limit.value),companies:companies.value.split('\n').map(s=>s.trim()).filter(Boolean).map(s=>{const parts=s.split(/[|｜]/).map(x=>x.trim());return {company_name:parts[0],website:parts[1],source_url:parts[2]||null,manual_excerpt:excerpt.value};})};
   if(!isInternal&&assisted.checked){if(!confirmAssisted())return;input.generation_mode='assisted';}
   const fingerprint=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify({skillId,input}))))].map(x=>x.toString(16).padStart(2,'0')).join('');
   if(!request)try{request=JSON.parse(sessionStorage.getItem(pendingKey)||'null');}catch{}
   if(!request||request.fingerprint!==fingerprint)request={fingerprint,id:crypto.randomUUID()};
   try{sessionStorage.setItem(pendingKey,JSON.stringify(request));}catch{}
   try{notice.textContent='執行中，等待保存及回讀確認…';const outcome=await invoke({action:internalAction(skillId),skill_id:skillId,request_id:request.id,input});await refresh();notice.textContent=outcome.status==='review'?'執行結果已保存，請查看待審核草稿。':'執行狀態已更新。請查看紀錄中的完成結果或受阻原因。';}catch(e){notice.textContent=messages[e.code]||'保存尚未確認，請保留原內容重試。';throw e;}
  },
  setContext(w,v){
   const changed=w!==workspace||v!==view,wasDirect=view==='business-hq';
   workspace=w;view=v;
   if(changed&&!workVisible())clearDiscovery();
   const direct=view==='business-hq';
   if(changed)skillDetails.open=direct;
   host.hidden=!workVisible();modeLabel.hidden=w!=='work'||direct;centerLabel.hidden=w!=='work'||!direct;
   if(w!=='work'){
    epoch++;mode.value='project-work';center.value='sales-marketing';for(const inputs of centerInputs.values())for(const {input} of Object.values(inputs))input.value='';changeMode();snapshot={opportunities:[],runs:[],reviews:[]};results.replaceChildren();notice.textContent='';
   }else{
    const nextMode=direct?center.value:wasDirect?'project-work':mode.value;
    if(nextMode!==mode.value){mode.value=nextMode;changeMode();}
    if(changed&&workVisible())void load();
   }
   results.hidden=!active||!workVisible();onModeChange(active);
  },
  load,
  dispose(){disposed=true;epoch++;snapshot=null;request=null;businessDraft=generalDraft=null;try{sessionStorage.removeItem(pendingKey);}catch{}form.querySelector('[name=hq_skill]')?.closest('label')?.remove();fields.remove();internal.remove();centerLabel.remove();results.remove();host.replaceChildren();}
 };
}
