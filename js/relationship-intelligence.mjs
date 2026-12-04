import {centerLabels,commitmentKinds,commitmentStatuses,contactFields,dimensions,evidenceLabels,
  interactionKinds,meetingAfterSections,meetingSections,organizationFields,relationshipRoles,relationshipStatuses,reportSections} from './relationship-fields.mjs';

const states={awaiting_confirmation:'待確認歸屬',confirmed:'已確認歸屬',queued:'待執行',processing:'分析中',
  completed:'分析完成',failed:'執行失敗',cancelled:'已取消',deleting:'等待刪除'};
const purposes={identify:'擷取人物與企業',analyze:'商務關係分析',meeting_before:'會議前準備',meeting_after:'會議後分析'};
const errors={
  ri_setup_required:'後端尚未套用人物情報 Migration。',ri_ai_disabled:'正式 AI 能力尚未啟用，已保存資料可稍後分析。',
  ri_public_source_unavailable:'此網址未經允許、無法讀取或無法核對企業名稱。可先貼上原文保存。',
  ri_strategy_required:'請先在核定戰略確認目前的經營基準。',ri_confirmation_required:'請確認資料歸屬，並核對附件已完整上傳。',
  ri_reference_conflict:'這筆資料仍有關聯，或選取的關聯已變更。請確認來源紀錄。',ri_not_found:'找不到可存取的資料。',
  ri_storage_unavailable:'私人附件服務暫時無法確認操作。可使用原要求重試。',ri_parse_failed:'附件沒有可擷取的內容或無法解析。請核對檔案。',
  ri_invalid_input:'請檢查欄位格式與長度。',ri_size:'單一附件上限 4 MB，文字上限 45,000 字。',
  ri_source_too_long:'擷取後的內容超過單次分析上限。請將待分析資料分成多筆接觸紀錄。',
  ri_source_incomplete:'附件還未全部上傳，請先完成附件上傳。',ri_empty_sources:'沒有可分析的商務證據。',
  ri_word_conversion_required:'舊版 .doc 已保存。請另存為 .docx 或 PDF，再建立一筆有可擷取內容的來源。',
  ri_unsupported_file:'請選擇格式正確的 TXT、JPG、PNG、WebP、PDF 或 Word 文件。',
  ri_ocr_consent_required:'如包含圖片或 PDF，需逐次核准原檔傳送至分析服務進行辨識。',
  ri_model_failed:'AI 回應未完成。原始資料已保留，可重試。',
  ri_analysis_invalid:'模型回應未通過報告格式或證據驗證，未建立分析版本。',
  ri_rate_limited:'此帳號已達每小時分析上限。原始資料已保存。',ri_busy:'有執行中的作業。請稍後查詢狀態。',ri_job_expired:'上次執行逾時，可重試。',
  ri_conflict:'資料已更新或請求內容已變更。請重新載入後再操作。',
  ri_task_conflict:'專案可能已有同名待辦。請先核對既有工作，再以可區分的名稱同步。',ri_project_required:'請先在品牌專案建立或選擇有效的 HANA WORK 專案。',
  ri_retention_expired:'此紀錄已超過保存期限。請延長期限或刪除。',ri_reason_required:'變更關係狀態時請填寫原因。',ri_delete_pending:'附件刪除尚未確認，可再次執行刪除。',
  ri_completion_evidence_required:'標記完成前請提供交付證據，口頭構想不能列為成果。',
};

const el=(tag,text)=>{const node=document.createElement(tag);if(text!=null)node.textContent=String(text);return node;};
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const uid=()=>crypto.randomUUID();
const dateTime=value=>value?new Date(value).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}):'—';
const inputs=form=>Object.fromEntries(new FormData(form));
const group=(...children)=>{const row=el('div');row.className='ri-row';row.append(...children);return row;};
const button=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b;};
const submit=label=>{const b=el('button',label);b.type='submit';b.className='ri-primary';return b;};
const box=(parent,title)=>{const section=el('section');section.className='ri-panel';section.append(el('h3',title));parent.append(section);return section;};
const fold=(parent,title)=>{const d=el('details');d.append(el('summary',title));parent.append(d);return d;};
function field(form,name,label,{type='text',value='',max=140,required=false,options=null,placeholder=''}={}){
  const wrapper=el('label',label);
  const control=el(options?'select':type==='textarea'?'textarea':'input');
  if(options){
    for(const [key,caption] of options){const option=el('option',caption);option.value=key;control.append(option);}
  } else if(type!=='textarea') control.type=type;
  if(type==='textarea') control.rows=4;
  if(type==='checkbox')control.checked=value===true;
  else control.value=value??'';
  control.name=name;
  control.required=required;
  if(type==='text'||type==='textarea'){control.maxLength=max;control.placeholder=placeholder;}
  wrapper.append(control);form.append(wrapper);
  return control;
}
const pairs=values=>values.map(value=>[value,value]);
const pick=(rows,empty='請選擇')=>[['',empty],...rows.map(row=>[row.id,row.name||row.title])];
function download(data,filename){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const link=el('a');link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function mountRelationshipIntelligence(host,{db,onHandoff=()=>{}}){
  let active=false,disposed=false,busy=false,page='intake',data=null,detail=null,editor=null;
  let pendingUpload=null,filters={query:'',role:'',industry:'',status:'',after:'',center:''};
  const jobsInFlight=new Map();
  host.className='relationship-intelligence';
  host.hidden=true;
  const heading=el('header'),subtitle=el('p','RELATIONSHIP INTELLIGENCE'),title=el('h2','人物情報');
  heading.append(subtitle,title,el('p','人｜人才與關係資本管理'));heading.className='ri-heading';
  const nav=el('nav');nav.className='ri-nav';nav.setAttribute('aria-label','人物情報功能');
  const status=el('p');status.className='ri-status';status.setAttribute('role','status');
  const body=el('div');body.className='ri-body';
  host.append(heading,nav,status,body);host.inert=true;
  const tabs={'intake':'快速投餵','workbench':'管理看板','people':'人物與企業','map':'關係地圖','strategy':'核定戰略'};
  for(const [key,label] of Object.entries(tabs)){
    const tab=button(label,()=>{page=key;detail=null;editor=null;render();});
    tab.dataset.tab=key;nav.append(tab);
  }
  nav.append(button('更新資料',()=>operate(async()=>{const id=detail?.intake.id;await load();if(id)await openIntake(id);})));

  async function invoke(action,params={}){
    const payload=action instanceof FormData?action:{workspace:'work',action:'ri_'+action,...params};
    const {data:value,error}=await db.functions.invoke('hana-automation',{body:payload});
    if(error||value?.error){
      let code=value?.error;
      if(!code)try{code=(await error.context?.json()).error;}catch{}
      throw Object.assign(Error(code||'ri_unavailable'),{code});
    }
    return value;
  }
  const message=value=>errors[value]||'操作未確認成功。請更新資料後再重試。';
  async function operate(operation){
    if(busy||disposed||!active) return;
    busy=true;host.setAttribute('aria-busy','true');status.textContent='處理中…';
    try{const result=await operation();if(!disposed)status.textContent=typeof result==='string'?result:'已更新。';}
    catch(error){if(!disposed)status.textContent=message(error.code);}
    finally{busy=false;if(!disposed)host.removeAttribute('aria-busy');}
  }
  async function load(){
    const result=await invoke('list');
    if(disposed||!active)return;
    data=result;
    render();
  }
  async function openIntake(id){
    const result=await invoke('detail',{id});
    if(disposed||!active)return;
    detail=result;page='detail';editor=null;render();
  }
  const idsFor=(item)=>{
    return {contact:data.contacts.find(c=>c.id===item.contact_id),organization:data.organizations.find(c=>c.id===item.organization_id)};
  };
  const subject=item=>{
    const {contact,organization}=idsFor(item);
    return [contact?.name,organization?.name].filter(Boolean).join(' / ')||'待確認歸屬';
  };
  const assignments=(form,item={})=>{
    field(form,'contact_id','人物',{options:pick(data.contacts.filter(o=>o.status!=='封存'),'選擇既有人物'),value:item.contact_id});
    field(form,'organization_id','企業',{options:pick(data.organizations.filter(o=>o.status!=='封存'),'選擇既有企業'),value:item.organization_id});
  };

  function renderIntake(target){
    const panel=box(target,'保存接觸資料'),form=el('form');
    form.append(el('p','可貼上對話、會議紀錄、電子郵件或公開連結，也可附上名片、截圖與文件。'));
    field(form,'title','紀錄名稱',{required:true,placeholder:'例如：企業香氛需求初談'});
    const row=group();
    field(row,'kind','資料類型',{options:pairs(interactionKinds),value:'聯絡紀錄'});
    field(row,'occurred_on','接觸日期（台北）',{type:'date',value:today(),required:true});
    form.append(row);
    const notes=field(form,'text','來源文字',{type:'textarea',max:45000,placeholder:'貼上文字或連結…'});
    const files=field(form,'files','附件（最多 8 個，每個 4 MB）',{type:'file'});
    files.multiple=true;files.accept='.txt,.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx';
    const more=fold(form,'接觸時間、保存期限與公開頁面查證');
    const minutes=field(more,'minutes','商務時間（分鐘）',{type:'number'});minutes.min='0';minutes.max='14400';
    field(more,'retain_until','保存期限',{type:'date'});
    if(data.public_source_available){
      field(more,'public_url','查證公開頁面',{type:'url'});
      field(more,'company_name','頁面上的企業名稱');
      more.append(el('p','公開查證適用於 HQ 已授權的網址，請先留空上方文字與附件。'));
    }
    const send=submit('保存，稍後分析');form.append(send);
    const requestForm=()=>{const out=inputs(form);delete out.files;return {...out,minutes:out.minutes===''?null:Number(out.minutes)};};
    form.onsubmit=event=>{
      event.preventDefault();
      void operate(async()=>{
        const selected=[...files.files];
        if(selected.length>8||selected.some(file=>file.size>4*1024*1024))throw Object.assign(Error(),{code:'ri_size'});
        const payload={...requestForm(),expected_attachments:selected.length};
        if(!pendingUpload) pendingUpload={id:uid(),payload,items:selected.map(file=>({file,id:uid()}))};
        const request=pendingUpload;
        for(const control of form.elements)control.disabled=true;
        try{
          await invoke('save',{...request.payload,id:request.id});
          for(const [index,item] of request.items.entries()){
            if(disposed)return;
            status.textContent='上傳附件 '+(index+1)+' / '+request.items.length+'…';
            const packet=new FormData();packet.set('file',item.file);packet.set('intake_id',request.id);packet.set('id',item.id);
            await invoke(packet);
          }
          pendingUpload=null;
          if(!disposed){await load();await openIntake(request.id);}
          return '已保存。可先辨識對象，或由你直接確認資料歸屬。';
        }finally{for(const control of form.elements)control.disabled=false;}
      });
    };
    if(pendingUpload){
      const item=pendingUpload;
      for(const [key,value] of Object.entries(item.payload))if(form.elements.namedItem(key)&&value!=null)form.elements.namedItem(key).value=value;
      send.textContent='重試原上傳';
      form.append(el('p','重試使用原始文字及已選附件。'),button('清除本次上傳選擇',()=>{pendingUpload=null;render();}));
    }
    panel.append(form);
    const quick=box(target,'新增主檔');
    quick.append(group(button('新增人物',()=>openEditor('contact')),button('新增企業',()=>openEditor('organization'))));
    if(data.intakes.length){
      const recent=box(target,'近期投餵');
      data.intakes.slice(0,5).forEach(item=>intakeLine(recent,item));
    }else panel.append(el('p','這個工作區目前沒有接觸資料。'));
  }

  function intakeLine(parent,item){
    const row=el('article');row.className='ri-line';
    const open=button(item.title,()=>operate(()=>openIntake(item.id)));
    if(item.state==='deleting'){
      open.textContent='重試刪除 '+item.title;
      open.onclick=()=>removeIntake(item.id);
    }
    row.append(open,el('small',[item.occurred_on,item.kind,subject(item),states[item.state]].join(' · ')));
    parent.append(row);
  }
  function removeIntake(id){
    if(!confirm('永久刪除此來源、附件、分析版本及承諾？已由其他中心接收的獨立工作紀錄仍需由該中心管理。'))return;
    void operate(async()=>{await invoke('delete',{id,confirmed:true});detail=null;page='workbench';await load();return '來源及其私人附件已刪除。';});
  }

  function renderWorkbench(target){
    const jobs=data.jobs.filter(job=>job.state!=='cancelled');
    const latest=new Map();for(const job of jobs)if(!latest.has(job.intake_id)&&job.purpose!=='identify')latest.set(job.intake_id,job);
    const due=data.commitments.filter(c=>c.due_on&&c.due_on<=today()&&!['已完成','已取消'].includes(c.status));
    const now=data.intakes.filter(item=>item.state==='awaiting_confirmation');
    const toAnalyze=data.intakes.filter(item=>item.state==='confirmed'&&!latest.has(item.id));
    const failed=data.intakes.filter(item=>latest.get(item.id)?.state==='failed'||item.state==='deleting');
    const reviewed=new Set((data.reviews||[]).filter(row=>row.decision!=='需補充').map(row=>row.assessment_id));
    const forReview=data.intakes.filter(item=>latest.get(item.id)?.state==='completed'&&!reviewed.has(latest.get(item.id).id));
    const panel=box(target,'待處理');
    for(const [label,rows] of [['待確認人物',now],['待分析',toAnalyze],['待審核合作建議',forReview],['失敗或待刪除',failed]]){
      const list=fold(panel,label+' · '+rows.length);
      rows.slice(0,50).forEach(item=>intakeLine(list,item));
      if(!rows.length)list.append(el('p','目前沒有紀錄。'));
    }
    const toVerify=data.contacts.filter(item=>item.status==='商機驗證'||item.status==='待驗證');
    if(toVerify.length){
      const verify=fold(panel,'待驗證關係與商機 · '+toVerify.length);
      for(const item of toVerify)verify.append(button(item.name,()=>openEditor('contact',item)));
    }
    const commitments=fold(panel,'到期承諾 · '+due.length);
    for(const item of due){
      commitments.append(button(item.due_on+'｜'+item.title,()=>operate(()=>openIntake(item.intake_id))));
    }
    if(!due.length)commitments.append(el('p','目前沒有到期承諾。'));
    const expired=data.intakes.filter(item=>item.retain_until&&item.retain_until<today()&&item.state!=='deleting');
    if(expired.length){const expiry=fold(panel,'已達保存期限 · '+expired.length);expired.forEach(item=>intakeLine(expiry,item));}
    const relation=box(target,'關係管理');
    for(const value of ['優先發展','商機驗證','合作洽談','正式合作','一般聯絡','暫停投入']){
      const count=data.contacts.filter(c=>c.status===value).length;
      relation.append(button(value+' · '+count,()=>{filters.status=value;page='people';render();}));
    }
    const outcomes=box(target,'商務成果');
    const proven=data.commitments.filter(c=>c.status==='已完成'&&c.completion_evidence&&c.kind!=='口頭合作構想');
    for(const item of proven.slice(0,20))outcomes.append(button(item.kind+'｜'+item.title,()=>operate(()=>openIntake(item.intake_id))));
    if(!proven.length)outcomes.append(el('p','目前沒有附完成證據的成果。'));
    const investments=box(target,'關係投入回顧');
    investments.append(el('p',data.intakes.some(i=>i.minutes!=null)?
      '已記錄商務時間 '+data.intakes.reduce((sum,i)=>sum+(i.minutes||0),0)+' 分鐘。':'目前沒有記錄商務時間。'));
    investments.append(el('p','未完成承諾 '+data.commitments.filter(c=>!['已完成','已取消'].includes(c.status)).length+
      ' 件 · 已同步工作 '+data.handoffs.length+' 件'));
  }

  function openEditor(kind,entity=null,returnTo=null){
    editor={kind,entity,returnTo};render();
  }
  function renderEntityEditor(target){
    const {kind,entity,returnTo}=editor,fields=kind==='contact'?contactFields:organizationFields;
    const label=kind==='contact'?'人物':'企業';
    const panel=box(target,(entity?'編輯':'新增')+label),form=el('form');
    const name=field(form,'name',label+'名稱',{required:true,value:entity?.name||''});
    const warning=el('p');warning.setAttribute('role','status');form.append(warning);
    const matches=()=>{const value=name.value.trim().normalize('NFKC').toLowerCase();
      const found=(kind==='contact'?data.contacts:data.organizations)
        .filter(row=>row.id!==entity?.id&&row.name.normalize('NFKC').toLowerCase()===value);
      warning.textContent=found.length?'已有同名資料 '+found.length+' 筆，請核對識別欄位後再保存。':'';};
    name.oninput=matches;matches();
    field(form,'status','關係狀態',{options:pairs(relationshipStatuses),value:entity?.status||'待整理'});
    if(kind==='contact')field(form,'followup_at','追蹤日期',{type:'date',value:entity?.followup_at});
    const info=fold(form,'主檔欄位與商務角色');info.open=true;
    for(const [key,title] of Object.entries(fields))field(info,'profile_'+key,title,
      {type:key==='verified_on'?'date':'text',value:entity?.profile?.[key],max:1200});
    if(kind==='contact'){
      const roleSet=el('fieldset');roleSet.className='ri-roles';roleSet.append(el('legend','商務角色'));
      for(const role of relationshipRoles)field(roleSet,'roles',role,{type:'checkbox',value:entity?.roles.includes(role)}).value=role;
      info.append(roleSet);
    }
    if(entity){
      field(form,'reason','狀態調整原因',{max:500});
      const linked=data.intakes.filter(item=>item[kind==='contact'?'contact_id':'organization_id']===entity.id);
      field(form,'evidence_id','狀態佐證',{options:pick(linked,'選填')});
    }
    const request=entity?.id||uid();
    form.append(group(submit('保存'+label),button('返回',()=>{editor=null;render();})));
    form.onsubmit=event=>{
      event.preventDefault();
      void operate(async()=>{
        const values=inputs(form);
        const profile=Object.fromEntries(Object.keys(fields).map(key=>[key,values['profile_'+key]||'']));
        const saved=await invoke(kind,{id:request,revision:entity?.revision,name:values.name,profile,
          status:values.status,followup_at:values.followup_at,roles:new FormData(form).getAll('roles'),reason:values.reason,evidence_id:values.evidence_id});
        editor=null;
        await load();
        if(returnTo){await openIntake(returnTo);const selector=body.querySelector('[name="'+kind+'_id"]');if(selector)selector.value=saved.id;}
        else {page='people';render();}
        return '主檔已保存。';
      });
    };
    panel.append(form);
  }

  function filterPanel(parent,map=false){
    const form=el('form');form.className='ri-filter';
    const {query,status,role,industry,after,center}=filters;
    field(form,'query','搜尋名稱、產業、角色',{value:query});
    field(form,'status','關係狀態',{options:[['','全部狀態'],...pairs(relationshipStatuses)],value:status});
    field(form,'role','商務角色',{options:[['','全部角色'],...pairs(relationshipRoles)],value:role});
    const industries=[...new Set([...data.contacts,...data.organizations].map(e=>e.profile.industry).filter(Boolean))].sort();
    field(form,'industry','產業',{options:[['','全部產業'],...pairs(industries)],value:industry});
    if(map){
      field(form,'after','接觸起始日期',{type:'date',value:after});
      field(form,'center','已同步商務事項',{options:[['','全部中心'],...Object.entries(centerLabels)],value:center});
    }
    form.append(submit('套用篩選'),button('清除篩選',()=>{filters={query:'',role:'',industry:'',status:'',after:'',center:''};render();}));
    form.onsubmit=e=>{e.preventDefault();filters={...filters,...inputs(form)};render();};
    parent.append(form);
  }
  function matches(row){
    const key=filters.query.trim().normalize('NFKC').toLowerCase();
    return (!filters.status||row.status===filters.status)&&(!filters.role||row.roles?.includes(filters.role))&&
      (!filters.industry||row.profile.industry===filters.industry)&&
      (!key||[row.name,row.profile.alias,row.profile.brand,row.profile.industry,...(row.roles||[])]
        .join(' ').normalize('NFKC').toLowerCase().includes(key));
  }
  function renderPeople(target){
    const panel=box(target,'人物與企業資料庫');filterPanel(panel);
    panel.append(group(button('新增人物',()=>openEditor('contact')),button('新增企業',()=>openEditor('organization')),
      button('匯出目前主檔與索引',()=>download({contacts:data.contacts,organizations:data.organizations,
        affiliations:data.affiliations,intakes:data.intakes,commitments:data.commitments},'hana-relationship-directory.json'))));
    for(const [kind,rows] of [['contact',data.contacts],['organization',data.organizations]]){
      const list=box(target,kind==='contact'?'人物':'企業');
      const relevant=rows.filter(matches);
      for(const entity of relevant.slice(0,100)){
        const card=fold(list,entity.name+' · '+entity.status);
        card.className='ri-record';
        card.ontoggle=()=>{if(card.open&&card.children.length===1)renderRecord(card,kind,entity);};
      }
      if(!relevant.length)list.append(el('p','沒有符合條件的主檔。'));
      if(relevant.length>100)list.append(el('p','顯示前 100 筆，可使用上方篩選縮小範圍。'));
    }
  }
  function renderRecord(target,kind,item){
    const key=kind==='contact'?'contact_id':'organization_id';
    const timeline=data.intakes.filter(source=>source[key]===item.id);
    const meta=[item.profile.industry,...item.roles||[],item.followup_at?'追蹤 '+item.followup_at:null]
      .filter(Boolean).join(' · ');
    if(meta)target.append(el('p',meta));
    target.append(el('small','更新 '+dateTime(item.updated_at)));
    const affiliation=fold(target,'任職及企業關聯');
    for(const edge of data.affiliations.filter(a=>a[key]===item.id)){
      const name=kind==='contact'?data.organizations.find(o=>o.id===edge.organization_id)?.name:
        data.contacts.find(c=>c.id===edge.contact_id)?.name;
      affiliation.append(el('p',[name,edge.title].filter(Boolean).join('｜')));
    }
    const form=el('form'),options=kind==='contact'?data.organizations:data.contacts;
    const relation=field(form,'relation','建立關聯',{options:pick(options),required:true});
    const title=field(form,'title','任職職務');
    form.append(submit('確認任職關聯'));
    form.onsubmit=e=>{e.preventDefault();void operate(async()=>{await invoke('affiliation',{id:item.id,kind,
      contact_id:kind==='contact'?item.id:relation.value,organization_id:kind==='organization'?item.id:relation.value,
      title:title.value,confirmed:true});await load();});};affiliation.append(form);
    const history=fold(target,'接觸時間軸');timeline.forEach(source=>intakeLine(history,source));
    if(!timeline.length)history.append(el('p','尚無接觸紀錄。'));
    const audited=fold(target,'主檔調整紀錄'),changes=el('div');
    audited.append(button('讀取調整紀錄',()=>operate(async()=>{
      const events=await invoke('entity_history',{id:item.id});
      changes.replaceChildren(...events.map(event=>el('p',
        [dateTime(event.created_at),event.details.from,event.details.to,event.details.reason].filter(Boolean).join(' · ')||event.event)));
    })),changes);
    const management=fold(target,'編輯、合併與刪除');
    management.append(group(button('編輯主檔',()=>openEditor(kind,item)),button('刪除主檔',()=>{
      if(!confirm('永久刪除此主檔？如果仍有接觸來源，請先處理相關紀錄。'))return;
      void operate(async()=>{await invoke('delete_entity',{id:item.id,kind,confirmed:true});await load();});
    })));
    const merge=el('form'),destination=field(merge,'destination','合併保留的主檔',{options:pick(
      (kind==='contact'?data.contacts:data.organizations).filter(row=>row.id!==item.id&&row.status!=='封存')),required:true});
    const reason=field(merge,'reason','合併原因',{required:true,max:500});
    merge.append(submit('確認合併並封存來源'));
    merge.onsubmit=e=>{e.preventDefault();if(!confirm('將此主檔的接觸與關聯移至所選主檔，並封存來源？'))return;
      void operate(async()=>{await invoke('merge',{id:item.id,kind,confirmed:true,reason:reason.value,[key]:destination.value});await load();});};
    management.append(merge);
  }

  function renderMap(target){
    const panel=box(target,'商務關係地圖');
    filterPanel(panel,true);
    const map=el('div');map.className='ri-map';
    const anchor=el('strong','HANA');anchor.className='ri-map-anchor';map.append(anchor);
    const branches=el('div');branches.className='ri-map-branches';
    const selectedIntakes=data.intakes.filter(i=>(!filters.after||i.occurred_on>=filters.after)&&
      (!filters.center||data.handoffs.some(h=>h.intake_id===i.id&&h.center===filters.center)));
    const hasFilter=!!(filters.after||filters.center);
    const verifiedOrganizations=new Set(data.affiliations.map(a=>a.organization_id));
    const companies=data.organizations.filter(o=>matches(o)&&(!hasFilter||selectedIntakes.some(i=>i.organization_id===o.id)));
    const contacts=data.contacts.filter(o=>matches(o)&&(!hasFilter||selectedIntakes.some(i=>i.contact_id===o.id)));
    const display=(row,kind)=>{
      const branch=el('div');branch.className='ri-map-branch';
      const relevant=selectedIntakes.filter(i=>i[kind==='contact'?'contact_id':'organization_id']===row.id);
      const verified=relevant.some(i=>i.state==='confirmed')||kind==='organization'&&verifiedOrganizations.has(row.id)||
        kind==='contact'&&data.affiliations.some(a=>a.contact_id===row.id);
      branch.dataset.verified=verified?'yes':'pending';
      const node=fold(branch,row.name+' · '+(verified?'已確認關聯':'待驗證'));
      node.append(el('p',[row.profile.brand,row.profile.industry,...row.roles||[]].filter(Boolean).join(' · ')));
      const linked=data.affiliations.filter(a=>a[kind==='contact'?'contact_id':'organization_id']===row.id);
      for(const edge of linked){
        const match=kind==='contact'?data.organizations.find(o=>o.id===edge.organization_id):data.contacts.find(c=>c.id===edge.contact_id);
        if(match)node.append(el('p','已確認任職｜'+match.name+(edge.title?' · '+edge.title:'')));
      }
      for(const intake of relevant.slice(0,10)){
        intakeLine(node,intake);
        for(const handoff of data.handoffs.filter(h=>h.intake_id===intake.id))
          node.append(el('p',centerLabels[handoff.center]+' · '+(handoff.opportunity_id?'已確認錄入商機':'已確認同步專案待辦')));
      }
      branches.append(branch);
    };
    companies.slice(0,40).forEach(row=>display(row,'organization'));
    contacts.slice(0,40).forEach(row=>display(row,'contact'));
    if(!contacts.length&&!companies.length)branches.append(el('p','目前沒有符合條件的商務關聯。'));
    panel.append(el('p','實線表示人工確認，虛線表示待驗證。'),map);
    map.append(branches);
  }

  function renderStrategy(target){
    const panel=box(target,'經營戰略版本');
    panel.append(el('p',data.strategy?'使用中｜'+data.strategy.title+' · '+dateTime(data.strategy.approved_at):
      '目前尚無核定戰略。保存接觸資料後，仍可進行歸屬確認。'));
    const form=el('form'),version=field(form,'title','版本名稱',{required:true,placeholder:'例如：企業香氛經營戰略 2026.12'});
    const summary=field(form,'text','核定的經營重點',{required:true,type:'textarea',max:12000});
    const source=el('select');source.name='source_run_id';
    const sourceLabel=el('label','既有 HQ 核准紀錄（選填）');sourceLabel.append(source);
    sourceLabel.hidden=true;form.append(sourceLabel);
    form.append(button('載入已核准的 HQ 策略',()=>operate(async()=>{
        const {data:value,error}=await db.functions.invoke('hana-automation',{body:{action:'hq_snapshot',workspace:'work'}});
        if(error||value?.error)throw Error('request_failed');
        const runs=value.runs.filter(run=>run.skill_id==='corporate-strategy'&&run.skill_state==='approved');
        sourceLabel.hidden=false;source.replaceChildren();
        const empty=el('option',runs.length?'選擇核准紀錄':'目前沒有可用的核准紀錄');empty.value='';source.append(empty);
        for(const run of runs){const option=el('option',run.skill_output?.goal||dateTime(run.finished_at));option.value=run.id;source.append(option);}
        source.onchange=()=>{
          const run=runs.find(item=>item.id===source.value);
          if(run){version.value=run.skill_output?.goal||'HQ 核准策略';summary.value=JSON.stringify(run.skill_output?.deliverables||[],null,2).slice(0,12000);}
        };
      })));
    field(form,'confirmed','本人確認此版本可作為 HQ 商務分析基準',{type:'checkbox',required:true});
    form.append(submit('核定新版本'));
    const request=uid();
    form.onsubmit=e=>{e.preventDefault();void operate(async()=>{
      await invoke('strategy',{...inputs(form),confirmed:true,id:request});await load();return '戰略版本已核定，下一次分析將讀取此版本。';
    });};
    panel.append(form);
  }

  function cite(parent,entry,source){
    parent.append(el('p',entry.text+' · '+entry.grade+' '+evidenceLabels[entry.grade]));
    for(const proof of entry.evidence||[]){
      const d=fold(parent,[proof.filename,proof.location,proof.date].filter(Boolean).join(' · '));
      d.append(el('blockquote',proof.quote),el('small','證據 '+proof.grade+(proof.verified_at?' · 最近驗證 '+dateTime(proof.verified_at):'')));
      if(proof.source_url){const a=el('a','開啟已查證來源');a.href=proof.source_url;a.referrerPolicy='no-referrer';a.target='_blank';a.rel='noopener noreferrer';d.append(a);}
      if(proof.attachment_id){
        d.append(button('取得私人附件連結',()=>operate(async()=>{await attachmentLink(d,proof.attachment_id,proof.intake_id);})));
      }else if(proof.intake_id===source.id){
        d.append(button('查看原始紀錄',()=>{const raw=body.querySelector('[data-ri-original]');if(raw){raw.open=true;raw.scrollIntoView({block:'start'});}}));
      }
    }
  }
  async function attachmentLink(parent,id,intake_id){
    const value=await invoke('attachment',{id,intake_id});
    const url=new URL(value.url);
    if(url.protocol!=='https:'&&url.hostname!=='127.0.0.1'&&url.hostname!=='localhost')throw Error('invalid_attachment');
    const link=el('a','下載 '+value.filename+'（60 秒內）');link.href=url.href;link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';
    const old=parent.querySelector('[data-ri-download]');
    old?.remove();
    link.dataset.riDownload='';parent.append(link);
    setTimeout(()=>link.remove(),60000);
  }
  function renderAssessment(container,assessment,source,job,reviews){
    const title=purposes[assessment.purpose]+' · '+dateTime(assessment.created_at);
    const d=fold(container,title);
    d.append(el('small','模型 '+(job?.model||'—')+' · 規則 '+(job?.rules_version||'—')+' · 核定戰略 '+assessment.strategy_id));
    const labels=assessment.purpose==='meeting_before'?meetingSections:
      assessment.purpose==='meeting_after'?{...reportSections,...meetingAfterSections}:reportSections;
    for(const [key,label] of Object.entries(labels)){
      const part=fold(d,label);
      const claims=assessment.report.sections[key];
      claims.forEach(entry=>cite(part,entry,source));
      if(!claims.length)part.append(el('p','尚無可確認的資訊。'));
    }
    const review=fold(d,'人工核對與修正');
    for(const item of reviews.filter(row=>row.assessment_id===assessment.id)){
      review.append(el('p',item.decision+' · '+dateTime(item.created_at)),el('blockquote',item.note));
    }
    const note=el('form'),key=uid();
    field(note,'decision','核對結果',{options:pairs(['已核對','需補充','確認事實']),value:'已核對'});
    field(note,'note','核對紀錄或經確認的事實',{type:'textarea',max:1800,required:true});
    field(note,'confirmed','本人確認本次核對內容',{type:'checkbox',required:true});
    note.append(submit('保存核對'));
    note.onsubmit=event=>{event.preventDefault();void operate(async()=>{
      await invoke('review',{...inputs(note),confirmed:true,id:key,intake_id:source.id,assessment_id:assessment.id});
      await load();await openIntake(source.id);return '核對紀錄已保存。';
    });};
    review.append(note);
    for(const evaluation of assessment.report.evaluations){
      const part=fold(d,'合作機會評估｜'+evaluation.title);
      const form=el('form'),output=el('p');output.setAttribute('role','status');
      function score(){
        const parameters=inputs(form);
        const total=Object.keys(dimensions).reduce((sum,key)=>sum+Number(parameters[key]),0);
        const complete=Object.entries(evaluation.dimensions).every(([key,value])=>!Number(parameters[key])||value.score!==null);
        output.textContent=total!==100?'權重需合計 100%。':!complete?'整體尚無法評估，至少一項有權重的維度仍待確認。':
          '此合作機會試算 '+Math.round(Object.entries(evaluation.dimensions)
            .reduce((sum,[key,value])=>sum+Number(parameters[key])*(value.score??0),0)/100)+' / 100';
      }
      for(const [key,[label,weight]] of Object.entries(dimensions)){
        const rating=evaluation.dimensions[key];
        const row=fold(form,label+' · '+(rating.score??'尚無法評估'));
        const input=field(row,key,'試算權重（%）',{type:'number',required:true,value:weight});
        input.min='0';input.max='100';input.oninput=score;
        row.append(el('p','已知｜'+rating.known),el('p','未知｜'+rating.unknown));
        rating.basis.forEach(entry=>cite(row,entry,source));
      }
      form.onsubmit=e=>e.preventDefault();form.append(output);score();part.append(form);
      if(source.state==='confirmed'){
        part.append(button('以此機會建立交接草稿',()=>{
          const handoff=body.querySelector('[data-ri-handoff]');
          if(handoff){handoff.open=true;handoff.querySelector('input[name="title"]').value=evaluation.title.slice(0,140);handoff.scrollIntoView({block:'start'});}
        }));
      }
    }
  }

  function renderCommands(target,source,row=null){
    const panel=fold(target,row?'編輯承諾｜'+row.title:'登錄新承諾');
    const form=el('form');
    field(form,'title','承諾內容',{required:true,max:180,value:row?.title});
    field(form,'provided_by','承諾提出者',{required:true,value:row?.provided_by});
    const dates=group();
    field(dates,'promised_on','承諾日期',{type:'date',required:true,value:row?.promised_on||today()});
    field(dates,'due_on','預計完成日期',{type:'date',value:row?.due_on});form.append(dates);
    field(form,'kind','紀錄類型',{options:pairs(commitmentKinds),value:row?.kind||commitmentKinds[0]});
    field(form,'status','承諾狀態',{options:pairs(commitmentStatuses),value:row?.status||commitmentStatuses[0]});
    field(form,'acceptance','驗收標準',{type:'textarea',max:1400,required:true,value:row?.acceptance});
    field(form,'completion_evidence','完成證據（可填原始紀錄或交付編號）',{type:'textarea',max:1800,value:row?.completion_evidence});
    field(form,'next_action','後續行動',{type:'textarea',max:1400,value:row?.next_action});
    const request=row?.id||uid();
    form.append(submit('保存承諾'));
    form.onsubmit=e=>{e.preventDefault();void operate(async()=>{
      await invoke('commitment',{...inputs(form),id:request,intake_id:source.id,revision:row?.revision});
      await load();await openIntake(source.id);return '承諾已保存。';
    });};
    panel.append(form);
  }
  function renderHandoff(parent,source){
    const section=fold(parent,'建立商機或同步待辦');section.dataset.riHandoff='';
    section.append(el('p','先確認交接內容。請只填入接收中心完成工作所需的公開或授權資訊。'));
    const form=el('form');
    const center=field(form,'center','接收中心',{options:Object.entries(centerLabels),value:'sales'});
    field(form,'project_id','HANA WORK 專案',{options:pick(data.projects),required:true});
    field(form,'title','待辦名稱',{required:true});
    field(form,'summary','最小交接摘要',{type:'textarea',max:1000,required:true});
    field(form,'due_on','追蹤日期',{type:'date'});
    const sales=el('fieldset');sales.append(el('legend','銷售商機'));
    const createLead=field(sales,'create_sales_lead','同時保存至既有銷售商機',{type:'checkbox'});
    const {organization}=idsFor(source);
    const name=field(sales,'company_name','對外企業名稱',{value:organization?.name});
    const website=field(sales,'website','公開官網',{type:'url',value:organization?.profile.website});
    const toggle=()=>{sales.hidden=center.value!=='sales';sales.disabled=sales.hidden;name.required=website.required=!sales.hidden&&createLead.checked;};
    center.onchange=createLead.onchange=toggle;form.append(sales);toggle();
    field(form,'confirmed','本人確認交接範圍',{type:'checkbox',required:true});
    form.append(submit('確認同步'));
    const request=uid();
    form.onsubmit=e=>{e.preventDefault();void operate(async()=>{
      const receipt=await invoke('handoff',{...inputs(form),id:request,intake_id:source.id,confirmed:true,
        create_sales_lead:!sales.hidden&&createLead.checked});
      onHandoff(receipt);
      await load();await openIntake(source.id);
      return receipt.opportunity_id?'已連結銷售商機，並在 HANA FOCUS 建立待辦。':'已在指定 HANA WORK 專案建立待辦。';
    });};
    section.append(form);
    for(const row of data.handoffs.filter(row=>row.intake_id===source.id))
      section.append(el('p',centerLabels[row.center]+' · 已同步工作 '+row.task_id+(row.opportunity_id?' · 商機 '+row.opportunity_id:'')));
  }

  function renderDetail(target){
    const {intake:source,attachments,jobs,assessments,reviews,retention_expired}=detail;
    const main=box(target,source.title);
    main.append(el('p',[source.occurred_on,source.kind,subject(source),states[source.state]].join(' · ')));
    if(retention_expired){
      main.append(el('p',errors.ri_retention_expired));
      renderRetention(main,source,true);
      return;
    }
    const original=fold(main,'原始文字與私人附件');original.dataset.riOriginal='';
    if(source.source_text)original.append(el('pre',source.source_text));
    attachments.forEach(file=>{
      const row=group(el('span',file.filename),el('small',file.stored_at?'已保存':'尚未確認上傳'));
      if(file.stored_at)row.append(button('取得下載連結',()=>operate(()=>attachmentLink(row,file.id,source.id))));
      original.append(row);
    });
    const count=attachments.filter(a=>a.stored_at).length;
    if(count<source.expected_attachments&&source.state==='awaiting_confirmation'){
      const resume=el('form');
      resume.append(el('p','已保存 '+count+' / '+source.expected_attachments+' 個附件。可重新選取剩餘的原始附件。'));
      const files=field(resume,'file','選取待上傳附件',{type:'file',required:true});
      files.multiple=true;files.accept='.txt,.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx';
      resume.append(submit('補齊附件'));
      const receiptIds=new Map(attachments.filter(row=>!row.stored_at).map(row=>[row.filename+'|'+row.bytes,row.id]));
      resume.onsubmit=e=>{e.preventDefault();void operate(async()=>{
        const selected=[...files.files];if(selected.length>source.expected_attachments-count)throw Object.assign(Error(),{code:'ri_invalid_input'});
        for(const file of selected){
          const token=file.name+'|'+file.size;
          if(!receiptIds.has(token))receiptIds.set(token,uid());
          const packet=new FormData();packet.set('file',file);packet.set('intake_id',source.id);packet.set('id',receiptIds.get(token));
          await invoke(packet);
        }
        await load();await openIntake(source.id);return '附件已上傳。';
      });};
      original.append(resume);
    }
    const current=jobs.find(job=>job.purpose==='identify'&&job.result);
    if(source.state==='awaiting_confirmation'){
      const attribution=box(target,'確認人物或企業');
      const form=el('form');
      assignments(form);
      if(current){
        const suggestion=fold(attribution,'AI 辨識候選與同名提示');suggestion.open=true;
        for(const [key,name,rows] of [['contacts','人物',data.contacts],['organizations','企業',data.organizations]]){
          for(const person of current.result[key]){
            const matches=rows.filter(row=>row.name.normalize('NFKC').toLowerCase()===person.name.normalize('NFKC').toLowerCase());
            suggestion.append(el('p',name+'｜'+person.name+(matches.length?' · 同名主檔 '+matches.length+' 筆':' · 尚未同名')));
            for(const match of matches){
              const fieldName=key==='contacts'?'contact_id':'organization_id';
              suggestion.append(button('選擇 '+match.name+' · '+match.id.slice(0,8),()=>{form.elements[fieldName].value=match.id;}));
            }
          }
        }
        if(current.result.roles.length)suggestion.append(el('p','建議商務角色｜'+current.result.roles.join('、')));
      }
      form.append(group(submit('確認歸屬'),button('新增人物',()=>openEditor('contact',null,source.id)),
        button('新增企業',()=>openEditor('organization',null,source.id))));
      form.onsubmit=e=>{e.preventDefault();void operate(async()=>{
        await invoke('confirm',{...inputs(form),id:source.id,confirmed:true});await load();await openIntake(source.id);
        return '已確認資料歸屬。';
      });};attribution.append(form);
    }
    const analysis=box(target,'分析與報告');
    const managed=jobs.filter(row=>row.state==='processing'||row.state==='queued');
    if(!data.ai_available)analysis.append(el('p',errors.ri_ai_disabled));
    const goalForm=el('form');
    const purpose=field(goalForm,'purpose','分析類型',{options:source.state==='awaiting_confirmation'?
      [['identify',purposes.identify]]:Object.entries(purposes).filter(([value])=>value!=='identify'),
      value:source.kind==='會議準備'?'meeting_before':source.kind==='會議紀錄'?'meeting_after':source.state==='awaiting_confirmation'?'identify':'analyze'});
    const goal=field(goalForm,'meeting_goal','會議目的或原定目標',{type:'textarea',max:1000});
    const consent=field(goalForm,'confirmed','核准將經遮蔽的商務內容傳給已啟用的 OpenAI 模型',{type:'checkbox',required:true});
    const ocr=field(goalForm,'ocr','若有 PDF 或圖片，核准原檔傳給 OpenAI 辨識',{type:'checkbox'});
    const start=submit('執行'+purposes[purpose.value]);
    function togglePurpose(){
      const meeting=purpose.value.startsWith('meeting_');
      goal.parentElement.hidden=!meeting;goal.required=meeting;
      start.textContent='執行'+purposes[purpose.value];
    }
    purpose.onchange=togglePurpose;togglePurpose();
    start.disabled=!data.ai_available||managed.length>0;
    let priorId=null;
    goalForm.append(start);
    async function analyze(oldJob){
      if(!consent.checked||!goalForm.reportValidity())return;
      await operate(async()=>{
        const key=oldJob?.id||priorId||uid();priorId=key;
        jobsInFlight.set(source.id,key);
        status.textContent='分析中…可稍後回到這筆紀錄查詢結果。';
        start.disabled=true;
        try{
          const receipt=await invoke('run',{id:key,intake_id:source.id,confirmed:true,
            ocr:ocr.checked,purpose:oldJob?.purpose||purpose.value,meeting_goal:goal.value,retry:!!oldJob});
          priorId=null;
          await load();await openIntake(source.id);
          return receipt.status==='failed'?message(receipt.error_code):states[receipt.status]||'已更新。';
        }finally{jobsInFlight.delete(source.id);start.disabled=!data.ai_available||managed.length>0;}
      });
    }
    goalForm.onsubmit=e=>{e.preventDefault();void analyze(null);};analysis.append(goalForm);
    for(const job of jobs.slice(0,20)){
      const line=group(el('span',purposes[job.purpose]+' · '+states[job.state]),el('small',dateTime(job.finished_at||job.created_at)));
      if(job.error_code)line.append(el('p',message(job.error_code)));
      const expired=job.state==='processing'&&Date.parse(job.lease_until)<Date.now();
      if(job.state==='failed'||expired)line.append(button('重試原任務',()=>{
        purpose.value=job.purpose;togglePurpose();void analyze(job);
      }));
      if(['processing','queued','failed','awaiting_confirmation'].includes(job.state)&&!jobsInFlight.has(source.id))
        line.append(button('取消',()=>operate(async()=>{await invoke('cancel',{id:job.id,intake_id:source.id,confirmed:true});await openIntake(source.id);})));
      analysis.append(line);
    }
    if(!jobs.length)analysis.append(el('p','尚無分析紀錄。'));
    if(assessments.length){
      const reports=box(target,'分析版本');
      assessments.forEach(row=>renderAssessment(reports,row,source,jobs.find(job=>job.id===row.id),reviews||[]));
    }
    if(source.state==='confirmed'){
      const follow=box(target,'合作承諾與行動');
      renderCommands(follow,source);
      for(const row of data.commitments.filter(c=>c.intake_id===source.id))renderCommands(follow,source,row);
      renderHandoff(follow,source);
    }
    renderRetention(fold(target,'資料保存與匯出'),source,false);
  }
  function renderRetention(manage,source,expired){
    const retention=el('form'),period=field(retention,'retain_until','保存期限',{type:'date',value:source.retain_until});
    retention.append(submit('更新保存期限'));
    retention.onsubmit=e=>{e.preventDefault();void operate(async()=>{await invoke('retention',{id:source.id,retain_until:period.value});await load();await openIntake(source.id);});};
    manage.append(retention);
    if(!expired)manage.append(button('匯出來源及分析紀錄',()=>download(detail,'hana-relationship-'+source.id+'.json')));
    manage.append(button('永久刪除此來源',()=>removeIntake(source.id)));
  }

  function render(){
    if(!active||disposed||!data)return;
    for(const tab of nav.querySelectorAll('[data-tab]'))tab.setAttribute('aria-current',tab.dataset.tab===page?'page':'false');
    body.replaceChildren();
    if(data.contacts.length>=501||data.organizations.length>=501||data.intakes.length>=501)
      body.append(el('p','此畫面已達 500 筆索引範圍。統計僅涵蓋已載入資料。'));
    if(editor){renderEntityEditor(body);return;}
    if(page==='intake')renderIntake(body);
    if(page==='workbench')renderWorkbench(body);
    if(page==='people')renderPeople(body);
    if(page==='map')renderMap(body);
    if(page==='strategy')renderStrategy(body);
    if(page==='detail'&&detail)renderDetail(body);
  }

  return {
    setActive(value){
      if(disposed||active===value)return;
      active=value;host.hidden=host.inert=!active;
      if(active){if(data)render();else void operate(load);}
      else {data=detail=editor=null;page='intake';body.replaceChildren();status.textContent='';}
    },
    dispose(){
      disposed=true;active=false;data=detail=editor=pendingUpload=null;jobsInFlight.clear();
      host.replaceChildren();
    },
  };
}
