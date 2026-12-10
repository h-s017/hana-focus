
const STATUSES=['問卷已完成','已預約','諮詢已完成','後續追蹤','已結案','暫緩'];
const DIRECTIONS=['專業課程與學習規劃','香氛商品開發','兩者皆有需求'];
const COLUMNS='id,student_name,direction,submitted_at,response_summary,status,lab_response,appointment_at,teacher_notes,course_advice,product_advice,next_action,follow_up_date,updated_at';
export function mountConsultationManager(host,{db}){
 const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);return e;};
 const button=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b;};
 const title=el('h2','香氛創業諮詢管理'),notice=el('p','課程規劃／商品開發｜僅限已授權的管理帳號；回覆與內部紀錄不公開。');
 const status=el('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const search=el('input');search.type='search';search.placeholder='搜尋本頁學員姓名';search.autocomplete='off';search.setAttribute('aria-label','搜尋本頁學員姓名');
 const select=(values,label)=>{const s=el('select');s.setAttribute('aria-label',label);for(const v of values){const o=el('option',v);o.value=v;s.append(o);}return s;};
 const direction=select(['全部方向',...DIRECTIONS],'諮詢方向'),phase=select(['全部進度',...STATUSES],'諮詢進度');
 const list=el('div'),controls=el('div');let rows=[],disposed=false,generation=0,page=0,busy=false,hasMore=false;
 const prev=button('上一頁',()=>load(Math.max(0,page-1))),next=button('下一頁',()=>load(page+1)),refresh=button('讀取／重新整理諮詢',()=>load(0));prev.disabled=next.disabled=true;
 controls.append(refresh,direction,phase,search,prev,next);
 const formatDate=v=>v?new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',dateStyle:'medium',timeStyle:'short'}).format(new Date(v)):'—';
 function render(){
  list.replaceChildren();const q=search.value.trim().toLocaleLowerCase(),matched=rows.filter(r=>!q||r.student_name.toLocaleLowerCase().includes(q));
  if(!matched.length)list.append(el('p','目前頁沒有符合條件的諮詢。'));
  for(const row of matched){
   const detail=el('details');detail.append(el('summary',row.student_name+'｜'+row.direction+'｜'+row.status),el('p','填寫時間：'+formatDate(row.submitted_at)));
   const answer=el('pre',row.lab_response??row.response_summary);answer.style.whiteSpace='pre-wrap';answer.style.overflowWrap='anywhere';detail.append(el('h3','課前問卷回答'),answer);
   const form=el('form'),fields={};
   function field(key,label,control){const l=el('label');l.style.display='block';l.style.margin='12px 0';l.append(el('span',label),el('br'),control);fields[key]=control;form.append(l);}
   const state=select(STATUSES,'進度');state.value=row.status;field('status','進度',state);
   const appointment=el('input');appointment.type='datetime-local';if(row.appointment_at){const d=new Date(new Date(row.appointment_at).getTime()+8*3600000);appointment.value=d.toISOString().slice(0,16);}field('appointment_at','預約時間（台北時間）',appointment);
   for(const [key,label,max] of [['teacher_notes','老師內部紀錄',10000],['course_advice','建議修習課程',10000],['product_advice','商品開發建議',10000],['next_action','下一步行動',5000]]){const t=el('textarea');t.rows=4;t.maxLength=max;t.value=row[key]||'';t.style.width='100%';field(key,label,t);}
   const follow=el('input');follow.type='date';follow.value=row.follow_up_date||'';field('follow_up_date','追蹤日期',follow);
   const saveStatus=el('p');saveStatus.setAttribute('role','status');const save=el('button','儲存諮詢紀錄');save.type='submit';form.append(save,saveStatus);
   form.onsubmit=async e=>{
    e.preventDefault();if(disposed||save.disabled)return;save.disabled=true;saveStatus.textContent='儲存中…';
    const current=generation;
    try{
     const patch=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value]));
     const appointmentDate=patch.appointment_at?new Date(patch.appointment_at+':00+08:00'):null;
     if(appointmentDate&&!Number.isFinite(appointmentDate.getTime())){saveStatus.textContent='請檢查預約時間。';return;}
     patch.appointment_at=appointmentDate?.toISOString()??null;
     patch.follow_up_date=patch.follow_up_date||null;
     // Ensure the next optimistic-lock value remains distinct even on fast saves or a slow device clock.
     patch.updated_at=new Date(Math.max(Date.now(),Date.parse(row.updated_at)+1)).toISOString();
     const {data,error}=await db.from('hana_consultations').update(patch).eq('id',row.id).eq('updated_at',row.updated_at).select(COLUMNS).maybeSingle();if(error||!data)throw Error('not_saved');if(disposed||current!==generation)return;Object.assign(row,data);detail.querySelector('summary').textContent=row.student_name+'｜'+row.direction+'｜'+row.status;saveStatus.textContent='已儲存。';}
    catch{if(!disposed&&current===generation)saveStatus.textContent='尚未確認儲存；可能有其他更新或登入失效。請先複製未存內容，再重新整理。';}finally{if(!disposed)save.disabled=false;}
   };
   detail.append(form);list.append(detail);
  }
 }
 async function load(wanted){if(disposed||busy)return;busy=true;const v=++generation;refresh.disabled=prev.disabled=next.disabled=direction.disabled=phase.disabled=true;rows=[];list.replaceChildren();status.textContent='讀取諮詢資料…';
  try{
   const {data:userData,error:userError}=await db.auth.getUser();
   const m=userData?.user?.app_metadata;if(userError||!m||m.hana_office_access!==true&&m.hana_office_access!=='true'||m.hana_reservation_read_access!==true&&m.hana_reservation_read_access!=='true')throw Error('permission');
   let query=db.from('hana_consultations').select(COLUMNS).order('submitted_at',{ascending:false}).order('id',{ascending:false});
   if(direction.value!=='全部方向')query=query.eq('direction',direction.value);if(phase.value!=='全部進度')query=query.eq('status',phase.value);
   const {data,error}=await query.range(wanted*25,wanted*25+25);if(error||!Array.isArray(data))throw Error('load');if(disposed||v!==generation)return;
   page=wanted;hasMore=data.length>25;rows=data.slice(0,25);render();status.textContent='第 '+(page+1)+' 頁｜本頁 '+rows.length+' 筆；姓名搜尋僅限本頁。';
  }catch(e){if(!disposed&&v===generation){hasMore=false;status.textContent=e.message==='permission'?'請以已授權的 HANA FOCUS 帳號登入。':'無法讀取諮詢資料，請確認登入與權限後重試。';}}
  finally{busy=false;if(!disposed){refresh.disabled=direction.disabled=phase.disabled=false;prev.disabled=page===0;next.disabled=!hasMore;}}
 }
 direction.onchange=phase.onchange=()=>load(0);search.oninput=render;host.replaceChildren(title,notice,controls,status,list);status.textContent='按「讀取／重新整理諮詢」查看個案。';
 const {data:authChange}=db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){generation++;rows=[];page=0;hasMore=false;search.value='';prev.disabled=next.disabled=true;list.replaceChildren();status.textContent='登入已結束。';}});
 return ()=>{disposed=true;generation++;rows=[];authChange?.subscription?.unsubscribe();host.replaceChildren();};
}
