import {db} from './office-client.mjs';
import {readHQ,taipeiDay} from './social-hq-status.mjs';
const $=id=>document.getElementById(id);
let revision=0;
const date=$('hqDate'),title=$('agentRun'),detail=$('agentDetail'),links=$('editorialLinks'),copy=$('hqCopy'),refresh=$('refreshRun');
date.value=taipeiDay();
const node=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
function clear(){links.replaceChildren();copy.textContent='';detail.textContent='';}
async function load(){
 const v=++revision;clear();title.textContent='正在核對私人資料庫…';refresh.disabled=true;
 try{
 const result=await readHQ(db,date.value);
 if(v!==revision)return;
 if(result.state==='signed_out'){title.textContent='請先登入 HANA FOCUS';return;}
 if(!result.rows.length){title.textContent='此日期尚無可讀取文稿';detail.textContent='不代表排程未執行；請核對 HQ 工作報告。';return;}
 const row=result.rows[0];title.textContent=row.date+'｜'+row.title;
 detail.textContent=row.copy+'｜'+row.review;
 links.append(node('p',row.images),node('p',row.art),node('p',row.canva?'Canva 連結已存入；可編輯性及成品待驗證':'尚無 Canva 連結'),node('p',row.publication));
 if(row.canva){const a=node('a','開啟 Canva 草稿');a.href=row.canva;a.target='_blank';a.rel='noopener noreferrer';links.append(a);}
 copy.textContent=row.result;
 if(result.rows.length>1)detail.textContent+='｜同日有 '+result.rows.length+' 筆文稿，顯示最新一筆。';
 }catch{if(v===revision){clear();title.textContent='私人資料庫讀取未確認';detail.textContent='請重新登入或更新，不使用舊 GitHub 狀態替代。';}}
 finally{if(v===revision)refresh.disabled=false;}
}
refresh.onclick=()=>void load();date.onchange=()=>void load();
db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){revision++;clear();title.textContent='請先登入 HANA FOCUS';refresh.disabled=false;}else if(event==='SIGNED_IN')setTimeout(()=>void load(),0);});
void load();
