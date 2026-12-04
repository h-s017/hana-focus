import {hqError} from './hq-registry.mjs';
export function hqStore({url,service,fetcher=fetch}){
 const auth={apikey:service,Authorization:'Bearer '+service};
 const read=async(table,query)=>{
  try{
   const response=await fetcher(url+'/rest/v1/'+table+'?'+new URLSearchParams(query),{signal:AbortSignal.timeout(15000),headers:auth});
   if(response.ok){const rows=await response.json();if(Array.isArray(rows))return rows;}
  }catch{/* The caller receives an explicit persistence error. */}
  throw hqError('hq_database_unavailable');
 };
 const rpc=async(name,args)=>{
  let response,data;
  try{
   response=await fetcher(url+'/rest/v1/rpc/'+name,{method:'POST',signal:AbortSignal.timeout(15000),headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify(args)});
   data=await response.json();
  }catch{throw hqError('hq_persistence_uncertain');}
  if(!response.ok){const allowed=['hq_owner_required','hq_request_conflict','hq_state_conflict','hq_stale_attempt','hq_manual_record_required','hq_invalid_stage','hq_invalid_input'];throw hqError(allowed.includes(data.message)?data.message:data.code==='PGRST202'?'hq_setup_required':'hq_database_unavailable');}
  if(!data||typeof data!=='object'||Array.isArray(data))throw hqError('hq_persistence_uncertain');
  return data;
 };
 const publicRun=({skill_attempt_token,skill_input_hash,...run})=>run;
 const workRuns=owner=>({owner_id:'eq.'+owner,skill_id:'not.is.null','skill_input->>workspace':'eq.work'});
 return {
  hqStart:(o,r,input,skill,retry)=>rpc('hana_hq_start',{p_owner:o,p_request:r,p_input:input,p_skill:skill,p_retry:retry}),
  hqFinish:(o,r,token,payload)=>rpc('hana_hq_finish',{p_owner:o,p_run:r,p_attempt:token,p_payload:payload}),
  async hqSnapshot(owner){
   const snapshot=await rpc('hana_hq_snapshot',{p_owner:owner});
   return {...snapshot,runs:snapshot.runs.filter(run=>run.skill_input?.workspace==='work').map(publicRun)};
  },
  async hqRunDetail(owner,{run_id,task_id}){
   const ids={...(run_id?{id:'eq.'+run_id}:{}),...(task_id?{task_id:'eq.'+task_id}:{})};
   const [row]=await read('hana_task_runs',{...workRuns(owner),...ids,select:'*',limit:'1'});
   if(!row)return null;
   const taskScope={owner_id:'eq.'+owner};
   const [tasks,reviews]=await Promise.all([
    read('hana_tasks',{...taskScope,id:'eq.'+row.task_id,source_system:'eq.business_hq',select:'id,owner_id,request_id,status,created_at,updated_at'}),
    read('hana_reviews',{...taskScope,task_id:'eq.'+row.task_id,select:'id,task_id,decision,note,created_at',order:'created_at.asc'}),
   ]);
   if(!tasks.length)return null;
   return {task:tasks[0],run:publicRun(row),reviews};
  },
  async hqVerifiedSkills(owner){
   const rows=await read('hana_task_runs',{...workRuns(owner),skill_state:'in.(review,approved,rejected)',finished_at:'not.is.null',
    select:'skill_id,skill_hash,finished_at',order:'finished_at.desc',limit:'200'});
   const latest={};for(const row of rows){const key=row.skill_id+'@'+row.skill_hash;latest[key]??=row.finished_at;}
   return latest;
  },
  hqEditorial(owner,id){
   return read('hana_tasks',{owner_id:'eq.'+owner,source_system:'eq.chatgpt_automation',
    or:'(project.like.HANA Social Editor*,project.eq.Hana B2B 長文審核稿)',result:'not.is.null',
    ...(id?{id:'eq.'+id,select:'id,project,title,status,result,created_at',limit:'1'}:
     {select:'id,project,title,status,created_at',order:'created_at.desc',limit:'20'})});
  },
  hqReview:(o,r,d,n)=>rpc('hana_hq_review',{p_owner:o,p_run:r,p_decision:d,p_note:n}),
  hqFollowup:(o,id,revision,next)=>rpc('hana_hq_followup',{p_owner:o,p_id:id,p_revision:revision,p_next:next}),
  hqTrack:(o,id,revision,stage,note)=>rpc('hana_hq_track',{p_owner:o,p_id:id,p_revision:revision,p_stage:stage,p_note:note})
 };
}
