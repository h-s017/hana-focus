import {db} from './office-client.mjs';
const $=id=>document.getElementById(id);
const day=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
let generation=0;
function clear(){ $('hq-results').replaceChildren(); }
function node(tag,value){const n=document.createElement(tag);n.textContent=String(value??'');return n;}
function render(rows,runs){
 clear();
 for(const t of rows){
 const card=node('section','');card.className='panel';
 card.append(node('h3',t.title),node('p',t.project),node('p','任務狀態：'+t.status+'｜審核紀錄：'+(runs.some(r=>r.task_id===t.id&&r.status==='review')?'已存在':'未確認')));
 const text=node('pre',t.result||'尚無文稿');text.style.whiteSpace='pre-wrap';text.style.overflowWrap='anywhere';card.append(text);
 if(t.project==='HANA Social Editor｜嗅覺微課'){
 const pages=[...String(t.result||'').matchAll(/^\s*([1-7])\.\s+\S/gm)].map(m=>Number(m[1]));
 const seven=pages.length===7&&pages.every((p,i)=>p===i+1);
 card.append(node('p','七頁文稿：'+(seven?'已辨識七段':'待核對')+'｜藝術指導、七張獨立原圖、Canva 可編輯性及發布：須個別驗收，不以文稿推定完成。'));
 const match=String(t.result||'').match(/^Canva[：:]\s*(https:\/\/www\.canva\.com\/(?:d|design)\/[A-Za-z0-9_-]+(?:\/edit)?)\s*$/m);
 if(match){const link=node('a','開啟 Canva 草稿（未驗收）');link.href=match[1];link.target='_blank';link.rel='noopener noreferrer';card.append(link);}
 }
 $('hq-results').append(card);
 }
}
async function load(){
 const g=++generation;clear();$('hq-state').textContent='讀取私人資料庫…';
 try{
 const {data:{session},error}=await db.auth.getSession();if(g!==generation)return;if(error)throw error;
 if(!session){$('hq-state').textContent='請先登入 HANA FOCUS，再返回此頁。';return;}
 const {data:{user},error:userError}=await db.auth.getUser();if(g!==generation)return;if(userError||!user||user.id!==session.user.id)throw Error('auth');
 const date=$('hq-date').value;if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('date');
 const start=new Date(date+'T00:00:00+08:00'),end=new Date(start.getTime()+86400000);
 const q=await db.from('hana_tasks').select('id,project,title,status,result,created_at').eq('owner_id',user.id).eq('source_system','chatgpt_automation').gte('created_at',start.toISOString()).lt('created_at',end.toISOString()).or('project.like.HANA Social Editor%,project.eq.Hana B2B 長文審核稿').order('created_at',{ascending:false}).limit(100);
 if(g!==generation)return;if(q.error)throw q.error;
 const rows=q.data||[];let runs=[];
 if(rows.length){const r=await db.from('hana_task_runs').select('task_id,status').eq('owner_id',user.id).in('task_id',rows.map(t=>t.id));if(g!==generation)return;if(r.error)throw r.error;runs=r.data||[];}
 $('hq-state').textContent=date+'｜'+rows.length+' 筆私人任務（依台北寫入日期）'+(rows.length?'':'；未找到不代表排程失敗。');
 render(rows,runs);
 }catch{if(g===generation){clear();$('hq-state').textContent='無法確認私人資料庫；請檢查登入與連線。';}}
}
$('hq-date').value=day();$('hq-refresh').onclick=load;$('hq-date').onchange=load;
db.auth.onAuthStateChange(()=>{generation++;clear();$('hq-state').textContent='登入狀態變更，重新讀取。';setTimeout(load,0);});
load();
