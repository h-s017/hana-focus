// Remy / AI BOARD intake, using existing Focus authenticated task endpoint.
export function suggestRoute(text=''){
 const s=String(text);
 if(/個人|家庭|私人|就醫|孩子|學習|PERSONAL/i.test(s))return 'PERSONAL';
 if(/教會|聖經|宗教教育|TJC/i.test(s))return 'TJC';
 if(/決策|商模|策略|經營健檢|AI BOARD/i.test(s))return 'AI BOARD';
 if(/社群|IG|Reels|SEO|AEO|GEO|文案|貼文/i.test(s))return 'Social Editor';
 if(/配方|原料|IFRA|PIF|研發|打樣/i.test(s))return 'R&D';
 return 'HANA FOCUS';
}
export function makeHandoff({source,route,project,title,summary,next,acceptance,due,reference,priority,requestId}){
 const clean=v=>String(v??'').trim();
 if(!['Remy','AI BOARD'].includes(source)||!['HANA FOCUS','Social Editor','R&D','AI BOARD','TJC'].includes(route))throw Error('invalid_route');
 if(source==='AI BOARD'&&route==='TJC')throw Error('invalid_route');
 const workspace=route==='TJC'?'church':'work';
 if(!project?.active_version_id||project.workspace!==workspace)throw Error('project_required');
 if(!clean(title)||clean(title).length>140||!clean(summary)||!clean(next)||!clean(acceptance))throw Error('required_fields');
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId))throw Error('invalid_request');
 if(due&&(!/^\d{4}-\d{2}-\d{2}$/.test(due)||!Number.isFinite(Date.parse(due+'T23:59:59+08:00'))))throw Error('invalid_due');
 const brief=['交接來源：'+source,'建議分流：'+route+'（尚未派工）','交接編號：'+requestId,'摘要／決策：'+clean(summary),'下一步：'+clean(next),'完成條件：'+clean(acceptance),'原始來源：'+(clean(reference)||'未提供'),'需本人核對範圍與授權；不視為對外核准。'].join('\n');
 if(brief.length>12000)throw Error('too_long');
 return {action:'focus_create_task',request_id:requestId,project_id:project.id,title:clean(title),brief,priority:[1,2,3].includes(Number(priority))?Number(priority):2,due_at:due?new Date(due+'T23:59:59+08:00').toISOString():null,auto_run:false};
}
export function mountExecutiveIntake(host,{db,getSnapshot,onSaved}){
 let disposed=false,busy=false,pending=null;
 const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 const panel=el('details');panel.className='focus-section';panel.append(el('summary','Remy 收件與 AI BOARD 決策交接'));
 panel.append(el('p','貼上摘要或董事會結論，確認分流後寫入既有雲端任務。此入口不讀取 Gmail、不自行呼叫外部 Agent。個人資料不寫入 HANA。'));
 const form=el('form'),status=el('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 function field(label,tag,options){const wrapper=el('label',label),input=el(tag);if(options)for(const v of options){const o=el('option',v);o.value=v;input.append(o);}wrapper.append(input);form.append(wrapper);return input;}
 const source=field('來源','select',['Remy','AI BOARD']),summary=field('收件摘要／董事會決策（請勿貼入不必要的個資或密鑰）','textarea');
 summary.rows=4;summary.maxLength=5000;summary.required=true;
 const route=field('分流（可修改）','select',['HANA FOCUS','AI BOARD','Social Editor','R&D','TJC','PERSONAL']);
 const suggest=el('button','依摘要建議分流');suggest.type='button';form.append(suggest);
 const project=field('既有專案','select'),title=field('工作名稱','input'),next=field('下一步／負責角色','textarea'),acceptance=field('驗收條件','textarea'),reference=field('來源編號或連結（選填）','input'),due=field('期限（台北，選填）','input'),priority=field('優先度','select',['1','2','3']);priority.value='2';
 title.required=next.required=acceptance.required=true;title.maxLength=140;next.maxLength=2000;acceptance.maxLength=2000;reference.maxLength=1000;due.type='date';
 const submit=el('button','確認交接至雲端工作');submit.type='submit';submit.className='focus-primary';
 const reset=el('button','解除本次未確認交接');reset.type='button';reset.hidden=true;form.append(submit,reset,status);panel.append(form);host.append(panel);
 const fields=[source,summary,route,suggest,project,title,next,acceptance,reference,due,priority];
 function refreshProjects(){if(disposed||pending)return;const prior=project.value;project.replaceChildren();const workspace=route.value==='TJC'?'church':'work';const projects=(getSnapshot()?.projects||[]).filter(p=>p.workspace===workspace&&p.active_version_id);
 const placeholder=el('option','請選擇專案');placeholder.value='';project.append(placeholder);for(const p of projects){const o=el('option',p.name);o.value=p.id;project.append(o);}if(projects.some(p=>p.id===prior))project.value=prior;
 project.disabled=route.value==='PERSONAL';submit.disabled=route.value==='PERSONAL'||!projects.length;
 if(route.value==='PERSONAL')status.textContent='個人事項留在 Remy；不寫入 HANA FOCUS。';
 }
 suggest.onclick=()=>{route.value=suggestRoute(summary.value);refreshProjects();};
 route.onchange=refreshProjects;source.onchange=()=>{if(source.value==='AI BOARD')route.value='HANA FOCUS';refreshProjects();};
 panel.addEventListener('toggle',refreshProjects);
 function lock(value){for(const f of fields)f.disabled=value;reset.hidden=!value;submit.disabled=busy;submit.textContent=value?'以相同編號重新確認交接':'確認交接至雲端工作';}
 reset.onclick=()=>{if(busy||!pending)return;if(!confirm('前次結果可能已寫入。請先核對工作總覽；解除後再次送出可能造成重複。確定解除？'))return;pending=null;lock(false);refreshProjects();};
 form.onsubmit=async e=>{e.preventDefault();if(busy||disposed)return;
 try{
 if(!pending){const p=(getSnapshot()?.projects||[]).find(x=>x.id===project.value);const payload=makeHandoff({source:source.value,route:route.value,project:p,title:title.value,summary:summary.value,next:next.value,acceptance:acceptance.value,due:due.value,reference:reference.value,priority:priority.value,requestId:crypto.randomUUID()});if(!confirm('確認將此摘要及下一步交接至「'+p.name+'」？僅建立待處理任務，不會自動派工。'))return;pending=payload;}
 busy=true;lock(true);reset.disabled=true;status.textContent='正在確認雲端交接…';
 const {data,error}=await db.functions.invoke('hana-automation',{body:pending});
 if(error||data?.error)throw Error('unconfirmed');
 if(disposed)return;
 const matched=(data?.tasks||[]).find(t=>t.project_id===pending.project_id&&String(t.brief||'').includes('交接編號：'+pending.request_id));
 if(!matched)throw Error('unconfirmed');
 pending=null;form.reset();priority.value='2';lock(false);status.textContent='已確認工作寫入雲端，尚未派工。';refreshProjects();try{await onSaved();}catch{status.textContent+=' 工作總覽更新失敗，請手動更新。';}
 }catch(err){if(disposed)return;status.textContent=pending?'交接未確認。保留相同編號，可重試；請先核對工作總覽，避免重複。':'請核對來源、分流、專案、工作名稱、摘要、下一步、驗收及期限。';}
 finally{busy=false;if(!disposed){reset.disabled=false;lock(Boolean(pending));if(!pending)refreshProjects();}}
 };
 refreshProjects();
 return {refresh:refreshProjects,dispose(){disposed=true;panel.remove();}};
}
