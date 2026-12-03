// Private HQ status: authenticated owner-scoped read, never a public manifest.
export function taipeiDay(now=new Date()){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);}
export function safeCanva(raw){try{const u=new URL(raw);return u.protocol==='https:'&&['canva.com','www.canva.com'].includes(u.hostname)&&!u.username&&!u.password&&/^\/(d|design)\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\/?$/.test(u.pathname)?u.origin+u.pathname:null;}catch{return null;}}
export function summarizeHQ(row){
 if(!row||typeof row.result!=='string'||!row.result.trim())return null;
 const result=row.result;const numbers=[...result.matchAll(/^\s*(?:#{1,4}\s*)?(?:第\s*)?([1-7])(?:[.、．)]|\s*頁)\s*/gm)].map(m=>Number(m[1]));
 const seven=new Set(numbers).size===7;
 const canva=safeCanva(result.match(/https:\/\/(?:www\.)?canva\.com\/(?:d|design)\/[^\s<>)\]，。]+/)?.[0]);
 // A link or textual claim is not proof of independent generated images or editable design.
 return {date:taipeiDay(new Date(row.created_at)),title:row.title,copy:seven?'七頁文稿已存入私人資料庫':'已存入文稿；七頁結構待核對',seven,canva,images:'七張獨立原圖待實物驗證',art:'藝術指導規則已納入；本稿藝術審核未確認',publication:'未取得發布證據',review:row.status==='review'?'待本人審核':String(row.status||'未知'),result};
}
export async function readHQ(db,day=taipeiDay()){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day+'T00:00:00+08:00'))||taipeiDay(new Date(day+'T00:00:00+08:00'))!==day)throw Error('invalid_date');
 const {data:auth,error:authError}=await db.auth.getUser();
 if(authError||!auth?.user?.id)return {state:'signed_out',rows:[]};
 const start=new Date(day+'T00:00:00+08:00');const end=new Date(start.getTime()+86400000);
 const {data,error}=await db.from('hana_tasks').select('id,title,project,status,result,created_at').eq('owner_id',auth.user.id).eq('source_system','chatgpt_automation').eq('project','HANA Social Editor｜嗅覺微課').gte('created_at',start.toISOString()).lt('created_at',end.toISOString()).order('created_at',{ascending:false}).limit(20);
 if(error||!Array.isArray(data))throw Error('hq_read_failed');
 return {state:'read',rows:data.map(summarizeHQ).filter(Boolean)};
}
