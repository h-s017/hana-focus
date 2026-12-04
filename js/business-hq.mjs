// HANA BUSINESS HQ is part of the existing signed-in composer, not another board.
import {taipeiInput} from './calendar-sync-app.mjs';
const labels={'corporate-strategy':'企業策略','operations-management':'營運管理','sales-marketing':'業務與行銷','people-management':'人才與合作','research-development':'研究與開發','financial-management':'財務管理','business-systemization':'經營系統化'};
const stages={identified:'已識別・待查核',qualified:'已篩選',proposal_draft:'提案草稿',approved:'內部核准・未聯絡',contacted:'已聯絡・人工紀錄',negotiating:'洽談中',won:'成交・人工紀錄',lost:'未成交・人工紀錄'};
const toolLabels={'public-source-read':'公開來源查核',search:'公開搜尋','taiwan-tourism':'交通部旅宿登記','editorial-private-read':'Social Editor 私人文稿','generated-business-analysis':'生成式商務分析','strategy-review':'策略比較','ai-board':'AI BOARD','operations-review':'營運規則審查','focus-work-read':'HANA WORK 專案','google-calendar-readonly':'Google Calendar 唯讀','reservation-slots-read':'課程場次與名額','reservation-order-read':'預約訂單唯讀','partner-review':'合作夥伴審查','research-review':'技術來源審查','cost-review':'財務試算','process-review':'流程驗收'};
const toolStatus={available:'可執行',configured:'已設定，執行時核對授權',blocked:'受阻',manual_handoff:'人工交接'};
const serviceNames=['香氛產品開發','小量香氛代工','企業團體調香','飯店與場域香氛合作','KPIA 大韓調香師課程','氣味藝術序曲'];
const statusLabels={queued:'待執行',blocked:'受阻',failed:'失敗',running:'執行中',review:'待 HANA 審核',approved:'內部核准・未寄送',rejected:'已退回',completed:'已完成',archived:'已封存'};
const resultLabels={decision_review:'決策備忘錄',delivery_review:'營運與交付風險',partner_review:'合作夥伴評估',research_review:'技術來源報告',cost_scenario:'財務試算',sop_review:'SOP 與驗收清單',editorial_review:'私人文稿驗收'};
const resultFields={market:'市場',options:'方案評估',option:'方案',score:'合計分數',benefit:'效益',feasibility:'可行性',risk:'風險',leading_options:'優先選項',board:'AI BOARD 交接',handoff_run_id:'原交接執行編號',resource_priority:'資源優先順序',actions:'90 日行動計畫',capacity_hours:'可用工時',estimated_hours:'已估計工時',overload_hours:'超載工時',calendar_conflicts:'日曆衝突',focus_due:'HANA WORK 到期工作',acceptance_criteria:'驗收標準',responsibility:'責任分工',proposed_terms_and_risks:'擬議條件與風險',version_review:'版本核對',evidence_boundary:'證據範圍',contribution:'貢獻毛利',operating_result:'營運損益',contribution_margin:'貢獻毛利率',break_even_revenue:'損益兩平收入',quote_per_unit:'每單位報價',invoice_less_collections:'發票與收款差額',recognized_less_collections:'認列與收款差額',flow:'流程',steps:'步驟',exception:'例外處理',acceptance:'驗收條件'};
const formatDate=value=>new Date(value).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'});
const messages={hq_invalid_input:'請填寫工作目標、產業、區域、服務及1–10的數量上限，並核對每行公司格式。',hq_invalid_source:'來源須為公司公開 HTTPS 網址，且與官網同網域。',hq_manual_record_required:'請確認已實際聯絡，並填寫至少10字的人工紀錄。',hq_setup_required:'商務服務或資料庫尚未接通。',hq_work_only:'商務資料僅限 HANA WORK。',hq_request_conflict:'這個要求的內容或技能版本已改變，請建立新要求。',hq_persistence_uncertain:'保存結果尚未確認。請保持原要求重試，或更新紀錄核對；不會重複建立。',hq_state_conflict:'紀錄已改變，請更新後再試。',hq_source_unavailable:'來源工具尚未接通，人工內容仍未查核。',hq_database_unavailable:'資料庫未能確認成功，請更新並核對原要求。'};
export function exportOpportunities(rows){
 const cell=s=>'"'+String(s??'').replace(/^[\s]*[=+@-]/,m=>"'"+m).replaceAll('"','""')+'"';
 const keys=['company_name','website','canonical_domain','source_url','source_checked_at','evidence_excerpt_or_summary','fit_score','fit_reason','stage','next_followup_at','draft'];
 return '\uFEFF'+keys.map(cell).join(',')+'\r\n'+rows.map(r=>keys.map(k=>cell(r[k])).join(',')).join('\r\n')+'\r\n';
}
export function mountBusinessHQ(host,{db,owner,form,titleInput,briefInput,onModeChange=()=>{}}){
 let active=false,workspace='work',view='work',disposed=false,busy=false,epoch=0,snapshot={opportunities:[],runs:[],reviews:[]},catalogue=null;
 let shownMode='project-work';
 const drafts=new Map(),requests=new Map(),centerFields=new Map();
 let editorial=null;
 const editorialRequests=new Map();
 let searching=false,searchVersion=0;
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};
 const button=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b;};
 const notice=el('p');notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');
 const heading=el('h2','HANA BUSINESS HQ｜企業經營總部');
 const skills=el('ul');skills.className='hq-skills';const results=el('div');results.className='hq-results';
 const mode=el('select');mode.name='hq_skill';mode.setAttribute('aria-label','處理方式');const ordinary=el('option','一般專案工作');ordinary.value='project-work';mode.append(ordinary);
 for(const [id,label] of Object.entries(labels)){const option=el('option',label+(id==='sales-marketing'?'｜B2B 商務開發':''));option.value=id;option.disabled=id!=='sales-marketing';mode.append(option);}
 const modeLabel=el('label','處理方式');modeLabel.append(mode);form.prepend(modeLabel);
 const fields=el('fieldset');fields.className='hq-fields';fields.hidden=true;fields.disabled=true;
 const field=(label,name,type='text',max=100)=>{const l=el('label',label),n=el(type==='textarea'?'textarea':'input');n.name=name;if(type!=='textarea')n.type=type;n.maxLength=max;n.setAttribute('aria-label',label);l.append(n);fields.append(l);return n;};
 const industry=field('產業','hq_industry'),region=field('區域','hq_region'),services=field('希望提供的服務','hq_services','textarea',1000),limit=field('數量上限（1–10）','hq_limit','number');limit.min='1';limit.max='10';limit.value='5';
 const preset=el('select'),presetLabel=el('label','HANA 服務選項');presetLabel.append(preset);
 for(const name of ['選擇後帶入服務',...serviceNames]){const option=el('option',name);option.value=serviceNames.includes(name)?name:'';preset.append(option);}
 preset.onchange=()=>{if(preset.value){services.value=preset.value;services.dispatchEvent(new Event('input'));preset.value='';}};
 services.closest('label').after(presetLabel);
 const discovery=el('section');discovery.className='hq-discovery';
 const findButton=button('尋找商機',()=>void discover()),tourismButton=button('查詢交通部旅宿登記',()=>void discover('taiwan-tourism'));tourismButton.hidden=true;
 const discoveryStatus=el('p');discoveryStatus.setAttribute('role','status');
 const suggestions=el('ul');
 let discovered=[];
 const selectBatch=button('選入本批候選',()=>{
  const count=discovered.filter(candidate=>selectCandidate(candidate,true)).length;
  discoveryStatus.textContent=count?'已選入 '+count+' 家公司。核對後即可送出查核及建檔。':'沒有可再選入的候選。請檢查表單重複項目或數量上限。';
 });selectBatch.hidden=true;
 discovery.append(findButton,tourismButton,selectBatch,discoveryStatus,suggestions);fields.append(discovery);
 const companies=field('公司來源（每行：公司名稱 | 官網 | 來源網址）','hq_companies','textarea',16000);companies.rows=4;
 const excerpt=field('人工補充的來源內容（未查核）','hq_excerpt','textarea',4000);excerpt.rows=3;
 const assisted=el('input');assisted.type='checkbox';assisted.name='hq_assisted';
 const assistedLabel=el('label','使用 AI 分析已核對的公開來源並草擬個別提案（使用核准的 API 額度）');assistedLabel.prepend(assisted);assistedLabel.hidden=true;fields.append(assistedLabel);
 fields.append(el('p','送出建檔前，請核對公司名稱和官網。網頁查核使用已授權的網域，人工補充內容會標示為未查核。'));
 form.append(fields);
 const internalFields=el('fieldset');internalFields.className='hq-fields';internalFields.hidden=true;internalFields.disabled=true;
 form.append(internalFields);
 function download(content,name,mime){const url=URL.createObjectURL(new Blob([content],{type:mime})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 async function invoke(body){const {data,error}=await db.functions.invoke('hana-automation',{body:{...body,workspace:'work'}});let code=data?.error;try{if(!code&&error)code=(await error.context?.json())?.error;}catch{}if(error||code)throw Object.assign(Error(code||'hq_persistence_uncertain'),{code:code||'hq_persistence_uncertain'});return data;}
 const workVisible=()=>workspace==='work'&&['business-hq','work','agents'].includes(view);
 const pendingKey=id=>'hana-hq-request:'+owner+(id==='sales-marketing'?'':':'+id);
 const selectedSkill=()=>catalogue?.skills?.find(record=>record.id===mode.value);
 const availableFields=record=>record?.supported_actions?.includes('hq_internal_review')&&Array.isArray(record.fields)?record.fields:null;
 const confirmAssisted=()=>confirm('使用核准的模型額度，將已核對的公司公開摘錄和本次產業、區域、服務條件交給 OpenAI 進行分析？成果會保存為內部草稿。');
 const searchFields=[industry,region,services,limit];
 function updateDiscovery(){
  const ready=catalogue?.research?.discovery===true;
  findButton.disabled=searching||!ready;
  tourismButton.hidden=catalogue?.research?.tourism!==true;
  tourismButton.disabled=searching;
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
   try{
    const parts=row.split(/[|｜]/).map(value=>value.trim());
    if(candidate.branch_key)return parts[2]===candidate.source_url;
    return new URL(parts[1]).hostname.toLowerCase().replace(/^www\./,'')===candidate.canonical_domain;
   }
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
 async function discover(provider){
  if(searching||disposed||!active||!workVisible()||!catalogue?.research?.discovery)return;
  for(const input of searchFields)if(!input.value.trim()||!input.reportValidity()){
   discoveryStatus.textContent='請填寫產業、區域、希望提供的服務及數量上限。';input.focus();return;
  }
  searching=true;const version=++searchVersion;discovered=[];suggestions.replaceChildren();
  discoveryStatus.textContent='正在搜尋公開來源…';updateDiscovery();
  try{
   const criteria={industry:industry.value,region:region.value,services:services.value,limit:Number(limit.value)};
   const value=await invoke({action:'hq_discover',criteria,...(provider?{provider}:{})});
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
   const coverage=value.coverage;
   const extent=coverage?' '+coverage.scope+'｜讀取 '+coverage.counties_scanned.length+' 個縣市、'+coverage.records_scanned+' 筆登記。'+(coverage.errors.length?'部分來源待補。':''):'';
   discoveryStatus.textContent=(suggestions.children.length?'找到 '+suggestions.children.length+' 筆待查核候選。':'沒有找到新的候選公司。可調整產業和區域。')+extent;
  }catch(error){
   const reason={hq_discovery_rate_limited:'搜尋已達服務上限，請稍後再試。',hq_discovery_not_configured:'搜尋服務尚未啟用。',hq_tourism_region_required:'觀光署查詢請填寫全臺灣或一個縣市。',hq_tourism_industry_required:'觀光署名錄適用旅宿。可調整產業或改填公司來源。'};
   if(!disposed&&version===searchVersion&&active&&workVisible())discoveryStatus.textContent=reason[error.code]||'搜尋暫時無法完成。';
  }finally{searching=false;if(!disposed)updateDiscovery();}
 }
 function render(){
  if(disposed||!workVisible())return;
  const isSales=mode.value==='sales-marketing';
  skills.replaceChildren();for(const [id,label] of Object.entries(labels)){
   const record=catalogue?.skills?.find(s=>s.id===id);
   const runs=snapshot.runs.filter(run=>run.skill_id===id);
   const latest=runs.filter(run=>run.skill_output?.deliverables?.length&&['review','approved','rejected'].includes(run.skill_state))
    .map(run=>run.finished_at).filter(Boolean).sort().at(-1)||record?.last_verified_at;
   const item=el('li');
   const option=[...mode.options].find(value=>value.value===id);
   if(option&&!option.disabled&&view==='business-hq'){
    const choose=button(label,()=>{mode.value=id;changeMode();mode.focus();});
    choose.setAttribute('aria-pressed',String(mode.value===id));item.append(choose);
   }else item.append(el('strong',label));
   const state=record?.action_description||(record?.status==='available'&&id==='sales-marketing'?'查核公開來源及商機審核':'未接通或能力待確認');
   item.append(el('span','｜'+state+'｜進行中 '+runs.filter(run=>run.skill_state==='running').length+'｜待審核 '+runs.filter(run=>run.skill_state==='review').length));
   if(latest)item.append(el('span','｜最近成功 '+formatDate(latest)));
   skills.append(item);
  }
  results.replaceChildren();
  if(!active)return;
  results.append(el('h3',isSales?'商機與提案':labels[mode.value]+'成果'));
  const selected=selectedSkill();
  for(const [tool,state] of Object.entries(selected?.tool_readiness||{}))results.append(el('p',(toolLabels[tool]||tool)+'｜'+(toolStatus[state]||state)));
  const bar=el('div');bar.className='hq-actions';bar.append(button(isSales?'更新商務紀錄':'更新中心紀錄',()=>void operate(refresh)),button(isSales?'建立新的商務要求':'建立新的中心任務',()=>{requests.delete(mode.value);try{sessionStorage.removeItem(pendingKey(mode.value));}catch{}notice.textContent='下次送出會建立新要求。';}));
  if(isSales)bar.append(button('匯出有來源商機 CSV',()=>download(exportOpportunities(snapshot.opportunities.filter(o=>o.source_checked_at)),'hana-business-opportunities.csv','text/csv;charset=utf-8')),button('匯出商機與提案 JSON',()=>{const runs=snapshot.runs.filter(r=>r.skill_id==='sales-marketing'&&!r.skill_input?.editorial_task_id),reviews=snapshot.reviews.filter(v=>runs.some(r=>r.task_id===v.task_id));download(JSON.stringify({...snapshot,runs,reviews},null,2),'hana-business-review.json','application/json;charset=utf-8');}));
  results.append(bar);
  if(isSales){
  if(selected?.supported_actions?.includes('hq_editorial_snapshot')){
   const panel=el('section');panel.append(el('h4','Social Editor 私人文稿'));
   panel.append(button('讀取私人文稿索引',()=>void operate(async()=>{
    const version=epoch;
    const response=await invoke({action:'hq_editorial_snapshot'});
    if(!disposed&&version===epoch&&workVisible()){editorial=response.artifacts;render();}
   })));
   if(editorial?.length===0)panel.append(el('p','此帳號目前沒有可讀取的私人文稿。'));
   for(const artifact of editorial||[]){
    const item=el('article');item.append(el('p',artifact.title+'｜'+formatDate(artifact.created_at)));
    item.append(button('建立文稿審核',()=>void operate(async()=>{
     const requestId=editorialRequests.get(artifact.id)||crypto.randomUUID();
     editorialRequests.set(artifact.id,requestId);
     await invoke({action:'hq_editorial_review',request_id:requestId,input:{workspace:'work',goal:'文稿審核｜'+artifact.title,editorial_task_id:artifact.id}});
     await refresh();
    })));
    panel.append(item);
   }
   results.append(panel);
  }
  if(!snapshot.opportunities.length)results.append(el('p','目前沒有商機紀錄。填寫商機開發需求與公司來源，即可建立第一筆。'));
  for(const o of snapshot.opportunities){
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
  }
  const runs=el('section');runs.append(el('h3','執行與審核'));
  for(const r of snapshot.runs.filter(run=>run.skill_id===mode.value)){
   const card=el('article');card.className='hq-run';card.append(el('h4',r.skill_input?.goal||'技能工作'),el('p','狀態：'+(statusLabels[r.skill_state]||r.skill_state)),el('p',labels[r.skill_id]+'｜版本 '+r.skill_version+'｜嘗試 '+r.skill_attempt));
   if(r.skill_output?.completion==='partial')card.append(el('p','部分完成，請查看本次來源缺漏。'));
   if(r.skill_error_code)card.append(el('p','原因：'+r.skill_error_code));for(const b of r.skill_output?.blockers||[])card.append(el('p',b));
   for(const row of r.skill_output?.deliverables||[])if(!isSales||row.kind==='editorial_review')card.append(renderDeliverable(row,selected?.fields||[]));
   for(const row of r.skill_output?.analysis||[]){const d=el('details');d.append(el('summary',row.company_name+'｜AI 分析・待人工核對'),el('p','已核對的頁面摘錄：'+row.quote),el('p','業務判讀：'+row.offer),el('p','需求假設：'+row.need_hypothesis),el('p','合作草稿：'+row.proposal),el('p','驗證問題：'+row.validation_question));card.append(d);}
   const details=el('details');details.append(el('summary','來源、工具與版本紀錄'),el('p','內容 SHA-256：'+r.skill_hash),el('p','技能來源：'+r.skill_source),el('p','任務 '+r.task_id+'｜執行 '+r.id));
   for(const source of r.skill_sources||[]){
    const p=el('p',source.provider||source.classification||'公開來源');
    try{const u=new URL(source.url);if(u.protocol==='https:'){const link=el('a',u.hostname+u.pathname);link.href=u.href;link.target='_blank';link.rel='noopener noreferrer';p.append('｜',link);}}catch{}
    if(source.checked_at)p.append('｜'+formatDate(source.checked_at));details.append(p);
    if(source.excerpt)details.append(el('p',source.excerpt));
   }
   for(const t of r.skill_tool_results||[])details.append(el('p',(toolLabels[t.tool]||t.tool)+'｜'+(t.status||'')+'｜'+(t.error_code||t.version||'')));card.append(details);
   if(['blocked','failed','rejected','running'].includes(r.skill_state)&&r.skill_attempt<5&&r.skill_error_code!=='input_incomplete')card.append(button(r.skill_state==='running'?'超過5分鐘後恢復執行':'連線恢復後重試',()=>void operate(async()=>{
    if(r.skill_input?.generation_mode==='assisted'&&!confirmAssisted())return;
    const action=r.skill_input?.facts?'hq_internal_review':r.skill_input?.editorial_task_id?'hq_editorial_review':'hq_run';
    await invoke({action,skill_id:r.skill_id,request_id:r.request_id,input:r.skill_input,retry:true});await refresh();
   })));
   if(r.skill_state==='review'){
    const note=el('textarea');note.maxLength=2000;note.setAttribute('aria-label','審核意見：'+r.skill_input.goal);card.append(note);
    for(const decision of ['approved','rejected'])card.append(button(decision==='approved'?'核准這批內部草稿':'退回這批草稿',()=>void operate(async()=>{if(!confirm('只記錄 HANA 內部審核，不會聯絡客戶或發布。'))return;await invoke({action:'hq_review',run_id:r.id,decision,note:note.value});await refresh();})));
   }
   for(const v of snapshot.reviews.filter(v=>v.task_id===r.task_id))card.append(el('p',new Date(v.created_at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})+'｜'+v.decision+'｜'+(v.note||'')));
   runs.append(card);
  }
  results.append(runs);
 }
 function renderDeliverable(row,specs){
  const detail=el('details');detail.open=true;detail.append(el('summary',resultLabels[row.kind]||'成果'));
  const names={...Object.fromEntries(specs.map(spec=>[spec.key,spec.label.split('，')[0]])),...resultFields};
  function renderValue(value,key){
   if(value==null)return el('span','未提供');
   if(Array.isArray(value)){const list=el('ul');for(const item of value){const li=el('li');li.append(renderValue(item));list.append(li);}return list;}
   if(typeof value==='object'){
    const list=el('dl');
    for(const [name,item] of Object.entries(value)){
     if(name==='kind')continue;
     const dd=el('dd');dd.append(renderValue(item,name));list.append(el('dt',names[name]||name),dd);
    }
    return list;
   }
   if(key==='contribution_margin')return el('span',new Intl.NumberFormat('zh-TW',{style:'percent',maximumFractionDigits:2}).format(value));
   return el('span',String(value));
  }
  detail.append(renderValue(row));return detail;
 }
 async function refresh(){const version=epoch;if(!workVisible())return;const value=await invoke({action:'hq_snapshot'});if(!value||!['opportunities','runs','reviews'].every(k=>Array.isArray(value[k])))throw Object.assign(Error(),{code:'hq_setup_required'});if(disposed||version!==epoch||!workVisible())return;snapshot=value;render();}
 async function load(){
  if(!workVisible())return;
  const version=epoch;
  try{
   const c=await invoke({action:'hq_catalog'});if(disposed||version!==epoch||!workVisible())return;
   catalogue=c;
   for(const option of mode.options)if(option.value in labels)option.disabled=option.value!=='sales-marketing'&&!availableFields(c.skills?.find(s=>s.id===option.value));
   discoveryStatus.textContent='';updateDiscovery();changeMode();await refresh();
  }catch(e){if(!disposed&&version===epoch){notice.textContent=messages[e.code]||'經營中心目前無法讀取。';render();}}
 }
 async function operate(fn){if(busy||disposed||!workVisible())return;busy=true;const v=epoch;for(const b of host.querySelectorAll('button'))b.disabled=true;try{await fn();}catch(e){if(!disposed&&v===epoch)notice.textContent=messages[e.code]||'操作未確認成功，請更新紀錄並以原要求重試。';}finally{busy=false;if(!disposed&&v===epoch)for(const b of host.querySelectorAll('button'))b.disabled=false;}}
 function showCenterFields(record){
  const specs=availableFields(record);
  internalFields.hidden=!specs;internalFields.disabled=!specs;
  if(!specs)return;
  if(!centerFields.has(record.id)){
   const inputs=new Map(),nodes=[];
   for(const spec of specs){
    const node=el(['textarea','select'].includes(spec.type)?spec.type:'input');
    node.name='hq_'+spec.key;node.setAttribute('aria-label',spec.label);node.maxLength=2000;
    if(node.tagName==='INPUT')node.type=spec.type==='money'?'number':spec.type;
    if(node.type==='number'){node.min='0';node.step=spec.type==='money'?'0.01':'1';}
    if(node.tagName==='SELECT'){
     node.append(el('option','請選擇'));node.firstChild.value='';
     for(const value of spec.options){const option=el('option',value);option.value=value;node.append(option);}
    }
    const label=el('label',spec.label+(spec.required?'':'（選填）'));label.append(node);nodes.push(label);inputs.set(spec.key,node);
   }
   centerFields.set(record.id,{inputs,nodes});
  }
  internalFields.replaceChildren(...centerFields.get(record.id).nodes);
 }
 function changeMode(){
  if(shownMode!==mode.value){
   drafts.set(shownMode,{title:titleInput.value,brief:briefInput.value});
   shownMode=mode.value;
   titleInput.value=drafts.get(shownMode)?.title||'';
   briefInput.value=drafts.get(shownMode)?.brief||'';
   notice.textContent='';
  }
  const sales=shownMode==='sales-marketing'&&workspace==='work';
  active=workspace==='work'&&(sales||Boolean(availableFields(selectedSkill())));
  fields.hidden=!sales;fields.disabled=!sales;
  for(const f of [industry,region,services,limit])f.required=sales;
  showCenterFields(active&&!sales?selectedSkill():null);
  results.hidden=!active||!workVisible();render();onModeChange(active);
 }
 mode.onchange=changeMode;
 const skillDetails=el('details');skillDetails.append(el('summary','七項專業技能與接入狀態'),skills);host.className='business-hq';host.append(heading,skillDetails,notice);results.hidden=true;form.after(results);
 return {
  get active(){return active;},
  get skill(){return active?shownMode:null;},
  async submit(){
   if(!active||!workVisible())throw Object.assign(Error(),{code:'hq_work_only'});
   const id=shownMode,isSales=id==='sales-marketing';
   const input={workspace:'work',goal:titleInput.value.trim(),context:briefInput.value.trim()};
   if(isSales){
    Object.assign(input,{industry:industry.value.trim(),region:region.value.trim(),services:services.value.trim(),limit:Number(limit.value),companies:companies.value.split('\n').map(s=>s.trim()).filter(Boolean).map(s=>{const parts=s.split(/[|｜]/).map(x=>x.trim());return {company_name:parts[0],website:parts[1],source_url:parts[2]||null,manual_excerpt:excerpt.value};})});
    if(assisted.checked){if(!confirmAssisted())return;input.generation_mode='assisted';}
   }else{
    input.facts={};
    for(const [key,node] of centerFields.get(id).inputs){
     if(node.type==='checkbox'){if(node.checked)input.facts[key]=true;}
     else if(node.value.trim())input.facts[key]=node.type==='number'?node.valueAsNumber:node.value.trim();
    }
   }
   const fingerprint=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(input))))].map(x=>x.toString(16).padStart(2,'0')).join('');
   let request=requests.get(id);
   if(!request)try{request=JSON.parse(sessionStorage.getItem(pendingKey(id))||'null');}catch{}
   if(!request||request.fingerprint!==fingerprint)request={fingerprint,id:crypto.randomUUID()};
   requests.set(id,request);
   try{sessionStorage.setItem(pendingKey(id),JSON.stringify(request));}catch{}
   const version=epoch;
   notice.textContent='任務執行中…';
   try{
    const outcome=await invoke({action:isSales?'hq_run':'hq_internal_review',skill_id:id,request_id:request.id,input});
    await refresh();
    if(!disposed&&version===epoch&&shownMode===id)notice.textContent=outcome?.status==='review'?'執行結果已保存，請查看待審核草稿。':'請查看本次執行狀態和原因。';
   }catch(e){
    if(!disposed&&version===epoch&&shownMode===id)notice.textContent=!isSales&&e.code==='hq_invalid_input'?'請核對中心欄位的格式及數值。':messages[e.code]||'保存尚未確認，請保留原內容重試。';
    throw e;
   }
  },
  setContext(w,v){
   const changed=w!==workspace||v!==view,wasDirect=view==='business-hq';
   workspace=w;view=v;
   if(changed&&!workVisible())clearDiscovery();
   const direct=view==='business-hq';
   host.hidden=!workVisible();modeLabel.hidden=!workVisible();ordinary.hidden=direct;skillDetails.open=direct;
   if(w!=='work'){
    epoch++;mode.value='project-work';changeMode();editorial=null;editorialRequests.clear();snapshot={opportunities:[],runs:[],reviews:[]};results.replaceChildren();notice.textContent='';
   }else{
    const nextMode=direct&&mode.value==='project-work'?'sales-marketing':wasDirect&&!direct?'project-work':mode.value;
    if(nextMode!==mode.value){mode.value=nextMode;changeMode();}
    if(changed&&workVisible())void load();
   }
   results.hidden=!active||!workVisible();onModeChange(active);
  },
  load,
  dispose(){disposed=true;epoch++;snapshot=null;editorial=null;editorialRequests.clear();requests.clear();drafts.clear();centerFields.clear();for(const id of Object.keys(labels)){try{sessionStorage.removeItem(pendingKey(id));}catch{}}modeLabel.remove();fields.remove();internalFields.remove();results.remove();host.replaceChildren();}
 };
}
