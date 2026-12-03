// HANA FOCUS: opt-in preview-and-copy assistant for verified reservations.
// Never sends mail or LINE messages and never marks a notification as delivered.
const text=value=>typeof value==='string'?value.trim():'';
export const venueOptions={
  unconfirmed:{label:'場地請依預約通知確認',address:''},
  hineni:{label:'北投中心新村｜此域 Hineni',address:'臺北市北投區新民路 42 號'}
};
// Match the source catalogue, not a caller-selected template. Other courses fail closed.
export function confirmationCourseType(order){
  const name=text(order?.course);
  if(/KPIA\s*(?:大韓|專業調香師)|KPIA.*(?:大韓|雙證書)/i.test(name))return 'kpia';
  if(/氣味藝術序曲|Vol\.\s*[12](?!\d)/i.test(name))return 'overture';
  if(/香氣探索|氣味探索|調香探索|香氛調製體驗|調香體驗|香氛體驗|心村香影/.test(name))return 'experience';
  return null;
}
export const isExperienceCourse=order=>confirmationCourseType(order)==='experience';
export const confirmationCourseNames={
  overture:'氣味藝術序曲',
  experience:'氣味探索體驗課程',
  kpia:'KPIA 大韓調香師課程'
};
const newsletterInvitation=`【歡迎訂閱《氣味通信》】
我們將不定期分享香氛知識、氣味創作與相關資訊。
歡迎自由訂閱：https://hanascent.com/member/
可隨時取消訂閱。`;
const courseReminders={
  overture:`【課前小提醒】
・請記得攜帶飲用水。
・如有筆電或平板，歡迎攜帶，方便課堂記錄與練習。
・若想自拍或記錄學習過程，也可以攜帶手機腳架。
・當天請避免使用香水或氣味濃烈的保養品，以免影響嗅覺辨識。
・課前 10 分鐘開放入場。

不需要事先具備調香經驗，歡迎帶著對氣味的好奇心前來。

期待與您一起從嗅覺感知出發，探索香氣結構與創作表達。`,
  experience:`【體驗前小提醒】
・請記得攜帶飲用水。
・當天請避免使用香水或氣味濃烈的保養品，以免影響嗅覺辨識。
・若想自拍或記錄調香過程，歡迎攜帶手機腳架。
・課前 10 分鐘開放入場。

不需要任何調香經驗，帶著輕鬆的心情前來即可。

期待與您一起探索香氣，創作專屬於自己的氣味作品。`,
  kpia:`【課前小提醒】
・請記得攜帶飲用水與筆記用品。
・如有筆電或平板，歡迎攜帶，方便整理課堂筆記。
・當天請避免使用香水或氣味濃烈的保養品，以免影響香材辨識。
・課前 10 分鐘開放入場。

課程將透過香材認識與配方練習，逐步建立專業調香的基礎。若另有教材或課程準備說明，將依正式課前通知為準。

期待與您在 KPIA 課程中共同研習調香專業。`
};
export function confirmationEligibility(order){
  if(!order||order.status!=='PAID')return {ok:false,reason:'僅確認付款成功的訂單可產生預約成功通知。'};
  if(!confirmationCourseType(order))return {ok:false,reason:'此課程尚未設定對應的預約成功通知模板，請人工確認。'};
  if(order.archived||order.booking_cancelled_at||!['','NONE'].includes(text(order.cancellation_status)))return {ok:false,reason:'訂單已取消或涉及退款，不可產生成功通知。'};
  if(!text(order.id)||!text(order.course)||!text(order.sessions)||!text(order.name))return {ok:false,reason:'原訂單資訊不完整，請先核對日期、課程與姓名。'};
  return {ok:true,reason:''};
}
export function confirmationDraft(order,{venue='unconfirmed'}={}){
  const eligible=confirmationEligibility(order);
  if(!eligible.ok)throw Error(eligible.reason);
  if(!Object.hasOwn(venueOptions,venue))throw Error('無效的場地選項');
  const venueData=venueOptions[venue];
  const course=text(order.course),variant=text(order.variant);
  const units=Number.isSafeInteger(order.quantity)&&order.quantity>0?
    '\n預約數量：'+order.quantity+' '+(text(order.booking_unit)||'位'):'';
  const where=venueData.address?'\n地點：'+venueData.label+'\n地址：'+venueData.address:
    '\n地點：請依正式預約通知確認';
  const type=confirmationCourseType(order);
  const templateName=confirmationCourseNames[type];
  const message=`《${templateName}》｜預約成功通知

親愛的 ${text(order.name)}，您好：

感謝您預約 Hana Scent Artist，您的預約已確認！

【預約資訊】
預約編號：${text(order.id)}
課程：${course}${variant?'｜'+variant:''}
日期／時間：${text(order.sessions)}${units}${where}

${courseReminders[type]}

${newsletterInvitation}

Hana Scent Artist
秉儀｜0918-682-098`;
  return {type,subject:'Hana Scent Artist｜'+templateName+' 預約成功通知',message};
}
export function renderReservationConfirmationAgent(parent,{order,verify}){
  const eligibility=confirmationEligibility(order);
  if(!eligibility.ok)return null;
  const el=(tag,content)=>{const n=document.createElement(tag);if(content!==undefined)n.textContent=content;return n;};
  const details=el('details'),summary=el('summary','通知 Agent｜預約成功訊息（未寄送）');
  const intro=el('p','依最新已付款訂單產生 LINE／Email 草稿；寄送前請核對場地與內容。本功能不會自動寄出訊息。');
  intro.className='muted';
  const venueLabel=el('label','上課地點（請核對）'),venue=el('select');
  for(const [key,value] of Object.entries(venueOptions)){
    const opt=el('option',value.address?value.label+'｜'+value.address:value.label);
    opt.value=key;venue.append(opt);
  }
  venueLabel.append(venue);
  const gen=el('button','確認最新訂單狀態並產生草稿');gen.type='button';
  const preview=el('textarea');preview.rows=15;preview.maxLength=3500;
  preview.setAttribute('aria-label','可編輯的預約成功通知草稿');preview.hidden=true;
  const copy=el('button','複製 LINE 訊息'),mail=el('button','開啟 Email 草稿');
  copy.type=mail.type='button';copy.hidden=mail.hidden=true;
  const status=el('p','尚未產生草稿。');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  let verified=null,busy=false;
  const lock=value=>{gen.disabled=copy.disabled=mail.disabled=value;venue.disabled=value;};
  async function latest(){
    const fresh=await verify();
    if(!fresh||fresh.id!==order.id||!confirmationEligibility(fresh).ok)throw Error('訂單狀態已變更或已取消；請重新載入預約清單。');
    return fresh;
  }
  gen.onclick=async()=>{
    if(busy)return;busy=true;lock(true);status.textContent='正在重新核對原預約系統…';
    preview.hidden=copy.hidden=mail.hidden=true;preview.value='';verified=null;
    try{
      const fresh=await latest(),draft=confirmationDraft(fresh,{venue:venue.value});
      verified=fresh;preview.value=draft.message;preview.hidden=copy.hidden=false;
      mail.hidden=!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(fresh.email));
      status.textContent='已產生草稿，尚未寄送。請確認地點與收件者，再選擇複製或開啟 Email。';
    }catch{status.textContent='無法驗證目前訂單，草稿未建立；請重新整理訂單。';}
    finally{busy=false;lock(false);}
  };
  // Avoid silently sending a stale venue/address after an operator changes it.
  venue.onchange=()=>{preview.hidden=copy.hidden=mail.hidden=true;preview.value='';verified=null;status.textContent='場地選項已更改，請重新驗證訂單並產生草稿。';};
  copy.onclick=async()=>{
    if(busy||!verified||!preview.value.trim())return;busy=true;lock(true);
    try{
      await latest();
      if(!navigator.clipboard?.writeText)throw Error('clipboard_unavailable');
      await navigator.clipboard.writeText(preview.value);
      status.textContent='已複製 LINE 草稿，尚未發送。請貼至正確學員對話並自行確認寄送。';
    }catch{
      preview.hidden=copy.hidden=mail.hidden=true;verified=null;
      status.textContent='未完成複製或訂單狀態無法再確認。請重新載入、核對並產生草稿。';
    }finally{busy=false;lock(false);}
  };
  mail.onclick=async()=>{
    if(busy||!verified||!preview.value.trim())return;busy=true;lock(true);
    try{
      const fresh=await latest();
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(fresh.email)))throw Error('missing_email');
      const subject=confirmationDraft(fresh,{venue:venue.value}).subject;
      const uri='mailto:'+encodeURIComponent(fresh.email)+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(preview.value);
      if(uri.length>10000)throw Error('long_message');
      window.location.assign(uri);
      status.textContent='已嘗試開啟郵件編輯器；請於郵件程式核對後自行寄送，系統尚未確認寄送成功。';
    }catch{status.textContent='未能開啟 Email 草稿或無法驗證訂單；請使用複製 LINE 或重新載入。';}
    finally{busy=false;lock(false);}
  };
  details.className='reservation-notification-agent';
  details.append(summary,intro,venueLabel,gen,preview,copy,mail,status);
  parent.append(details);
  return details;
}
