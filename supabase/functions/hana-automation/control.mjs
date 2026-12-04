import {relationshipRequest} from './relationship.mjs';
import {configuration,priorities} from './runtime.mjs';
import {publicImportState,lessonDate,checkPublicSource} from './canva-import.mjs';
const headers={'Access-Control-Allow-Origin':'https://h-s017.github.io','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store','Vary':'Origin'};
const response=(body,status=200)=>Response.json(body,{status,headers});
export function control({authenticate,store,connector,readiness,calendarPreview,booking,reservations,monthly,focus,googleOAuth,googleSyncOAuth,calendarSync,canvaOAuth,canvaSourceStatus=checkPublicSource,businessHQ,relationship=/** @type {ReturnType<typeof import('./relationship.mjs').relationshipCapability>|null} */ (null),allowedOrigin='https://h-s017.github.io'}) {
 return async req=>{
  if(req.headers.get('origin')&&req.headers.get('origin')!==allowedOrigin)return response({error:'origin_not_allowed'},403);
  if(req.method==='OPTIONS')return new Response(null,{headers});
  if(req.method!=='POST')return response({error:'method_not_allowed'},405);
  let user;try{const auth=req.headers.get('authorization')||'';if(!auth.startsWith('Bearer '))throw Error();user=await authenticate(auth.slice(7));}catch{return response({error:'login_required'},401);}
  if(!user?.id||user.app_metadata?.hana_office_access!==true)return response({error:'office_access_required'},403);
  const owner=user.id;
  if(req.headers.get('content-type')?.startsWith('multipart/form-data;'))
    return relationshipRequest(relationship,owner,null,req,headers);
  try{
   const text=await req.text();if(text.length>600000)return response({error:'invalid_body'},400);const body=JSON.parse(text);
   if(!body||typeof body!=='object')return response({error:'invalid_body'},400);
   if(typeof body.action==='string'&&body.action.startsWith('ri_')){
    if(text.length>58000)return response({error:'ri_size'},413);
    return relationshipRequest(relationship,owner,body,req,headers);
   }
   if(body.action?.startsWith('hq_')){
    if(!businessHQ)return response({error:'hq_setup_required'},409);
    if(text.length>60000)return response({error:'hq_invalid_input'},400);
    try{return response(await businessHQ(owner,body));}
    catch(error){const codes=['hq_work_only','hq_unknown_skill','hq_invalid_input','hq_invalid_source','hq_branch_reason_required','hq_manual_record_required','hq_owner_required','hq_request_conflict','hq_state_conflict','hq_stale_attempt','hq_invalid_stage','hq_setup_required','hq_database_unavailable','hq_persistence_uncertain','hq_skill_resource_missing','hq_discovery_not_configured','hq_discovery_rate_limited','hq_discovery_unavailable','hq_analysis_not_configured'];return response({error:codes.includes(error.code)?error.code:'hq_operation_failed',external_delivery:false},error.code==='hq_owner_required'?403:error.code==='hq_discovery_rate_limited'?429:409);}
   }
   if(body.action?.startsWith('focus_')){if(!focus)return response({error:'focus_unavailable'},409);return response(await focus(owner,body));}
   if(text.length>6000)return response({error:'invalid_body'},400);
   const ready=readiness();
   if(['google_sync_oauth_start','google_sync_oauth_finish'].includes(body.action)){if(!googleSyncOAuth)return response({error:'calendar_sync_activation_required'},409);return response(await googleSyncOAuth(owner,{...body,action:body.action.replace('google_sync_','google_')}));}
   if(['calendar_sync_status','calendar_sync_run','calendar_sync_review','calendar_sync_reconcile','calendar_task_schedule'].includes(body.action)){if(!calendarSync)return response({error:'calendar_sync_activation_required'},409);return response(await calendarSync(owner,body));}
   if(['canva_oauth_start','canva_oauth_finish','canva_oauth_status'].includes(body.action)){if(!canvaOAuth)return response({error:'canva_oauth_setup_required'},409);return response(await canvaOAuth(owner,body));}
   if(['google_oauth_start','google_oauth_finish'].includes(body.action)){if(!googleOAuth)return response({error:'google_oauth_setup_required'},409);return response(await googleOAuth(owner,body));}
   if(['monthly_load','monthly_generate','monthly_review'].includes(body.action)){if(!monthly)return response({error:'monthly_unavailable'},409);return response(await monthly(owner,body));}
   if(['reservation_catalogue','reservation_create','reservation_archive','reservation_restore'].includes(body.action)){if(!reservations?.manage)return response({error:'reservation_connection_required'},409);return response(await reservations.manage(user,body));}
   if(body.action==='reservation_details'){if(!reservations)return response({error:'reservation_connection_required'},409);return response(await reservations.list(user,body.cursor||null));}
   if(['booking_list','booking_slots','booking_save','booking_review'].includes(body.action)){if(!booking)return response({error:'booking_source_unavailable'},409);return response(await booking(owner,body,user));}
   if(body.action==='status')return response({readiness:ready,settings:await store.settings(owner),priorities:priorities(await store.tasks(owner)),events:await store.events(owner)});
   if(body.action==='microsoft_status'){
    const record=await store.credential(owner,'microsoft');
    return response({configured:ready.microsoft,credentials_saved:!!record,scope:'Files.Read',external_writes:false});
   }

   if(body.action==='canva_import_status'){
    const date=typeof body.lesson_date==='string'&&/^20\d\d-\d\d-\d\d$/.test(body.lesson_date)?body.lesson_date:lessonDate();
    const row=await store.canvaImportJob(owner,date);
    if(!row){
     // Read-only preflight: report a blocked source without reserving a job,
     // contacting Canva, or creating another design.
     let source;try{source=await canvaSourceStatus(date);}catch{source={ready:false,reason:'source_unavailable'};}
     if(!source.ready)return response({status:'source_not_ready',date,reason:source.reason,published:false});
    }
    return response({...publicImportState(row),date,published:false});
   }
   if(body.action==='calendar_preview'){
    if(!ready.calendar||!calendarPreview)return response({error:'calendar_authorization_required'},409);
    try{return response(await calendarPreview(owner,body.start,body.end));}
    catch(error){
     const reasons=['calendar_authorization_required','calendar_unavailable','calendar_incomplete','calendar_timezone_required','reservation_unavailable','invalid_window'];
     const error_code=reasons.includes(error.code)?error.code:'operation_unavailable';
     try{await store.event(owner,'課程預約',null,null,'calendar_preview_failed',{error_code,external_writes:false});}catch{}
     throw error;
    }
   }
   if(body.action==='configure'){
    const settings=configuration(body);
    if(settings.enabled&&!ready.worker)return response({error:'activation_required'},409);
    if(settings.source_read_allowed){if(!ready.microsoft)return response({error:'source_unavailable'},409);const folder=await connector.folders(owner,settings.source_item_id);if(folder.current.name.trim().normalize('NFC')!==settings.project.trim().normalize('NFC'))throw Object.assign(Error('folder_project_mismatch'),{code:'folder_project_mismatch'});}
    await store.configure(owner,settings);
    await store.event(owner,settings.project,null,null,settings.enabled?'human_enabled':'human_paused',{daily_limit:settings.daily_limit,source_read_allowed:settings.source_read_allowed});
    return response({status:settings.enabled?'enabled':'paused'});
   }
   if(body.action==='retry'){
    if(!/^[0-9a-f-]{36}$/i.test(body.task_id||''))return response({error:'invalid_task_id'},400);
    return response({status:await store.retry(owner,body.task_id)});
   }
   if(!ready.microsoft)return response({error:'source_unavailable'},409);
   if(body.action==='device_start')return response(await connector.start(owner));
   if(body.action==='device_finish')return response(await connector.finish(owner));
   if(body.action==='folders')return response(await connector.folders(owner,body.item_id||null));
   return response({error:'invalid_action'},400);
  }catch(error){
   const safe=['canva_oauth_setup_required','canva_oauth_owner_required','canva_oauth_browser_required','canva_oauth_rate_limited','canva_oauth_invalid','canva_oauth_expired','canva_oauth_upstream_failed','canva_oauth_scope_required','canva_oauth_refresh_required','google_oauth_setup_required','google_oauth_owner_required','google_oauth_browser_required','google_oauth_rate_limited','google_oauth_invalid','google_oauth_expired','google_oauth_upstream_failed','google_oauth_scope_required','google_oauth_refresh_required','invalid_focus_request','invalid_focus_bundle','scope_or_version_required','project_required','backup_checksum_mismatch','invalid_backup','local_batch_too_large','notion_authorization_required','notion_source_required','notion_rate_limited','notion_incomplete','notion_scope_mismatch','notion_unavailable','focus_tool_failed','invalid_monthly','monthly_conflict','monthly_unavailable','invalid_settings','invalid_folder','scope_required','folder_required','source_unavailable','source_expired','source_limit','source_denied','calendar_authorization_required','calendar_unavailable','calendar_incomplete','calendar_timezone_required','reservation_unavailable','invalid_window','folder_project_mismatch','invalid_booking_change','capacity_below_booked','booking_source_unavailable','booking_source_unverified','booking_source_changed','reservation_read_access_required','reservation_connection_required','reservation_read_unavailable','reservation_read_incomplete','invalid_reservation_cursor'];
   safe.push('focus_ai_not_configured','reservation_manage_setup_required','reservation_manage_access_required','reservation_manage_unknown','reservation_slot_full','reservation_course_unavailable','reservation_state_conflict','reservation_not_found');
   safe.push('calendar_sync_owner_required','calendar_sync_activation_required','calendar_sync_authorization_required','calendar_sync_conflict','calendar_sync_busy','calendar_sync_invalid','calendar_sync_unknown','calendar_sync_failed','calendar_sync_incomplete','calendar_sync_duration_required','reservation_sync_setup_required');
   return response({error:safe.includes(error.code)?error.code:'operation_unavailable'},error.code==='reservation_read_access_required'?403:409);
  }
 };
}

