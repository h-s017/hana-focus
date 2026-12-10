import {publicUrl} from './hq-source.mjs';
import {attachmentLimit,attachmentType,boundedBytes,extractAttachment,redact,riError,types} from './relationship-media.mjs';
import {relationshipRulesVersion,runRelationshipAnalysis,sourceExcerpts} from './relationship-analysis.mjs';
import {centerLabels,commitmentKinds,commitmentStatuses,contactFields,interactionKinds,organizationFields,relationshipRoles,relationshipStatuses} from './relationship-fields.mjs';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const purposes=['identify','analyze','meeting_before','meeting_after'];
const id=(value,optional=false)=>{
  if(optional&&(value===null||value===undefined||value===''))return null;
  if(typeof value!=='string'||!uuid.test(value))throw riError('ri_invalid_input');
  return value;
};
function text(value,max,required=false){
  if(typeof value!=='string'||value.length>max||required&&!value.trim()||value.includes('\0'))throw riError('ri_invalid_input');
  return value.trim();
}
function choice(value,choices){
  if(!choices.includes(value))throw riError('ri_invalid_input');
  return value;
}
function day(value,optional=false){
  if(optional&&!value)return null;
  if(typeof value!=='string'||!/^20\d\d-\d\d-\d\d$/.test(value)||!Number.isFinite(Date.parse(value))
    ||new Date(value).toISOString().slice(0,10)!==value)throw riError('ri_invalid_input');
  return value;
}
function integer(value,min,max,optional=false){
  if(optional&&(value===null||value===undefined))return null;
  if(!Number.isInteger(value)||value<min||value>max)throw riError('ri_invalid_input');
  return value;
}
function profile(value,fields){
  if(!value||typeof value!=='object'||Array.isArray(value))throw riError('ri_invalid_input');
  return Object.fromEntries(Object.keys(fields).filter(key=>value[key]).map(key=>{
    const clean=text(value[key],1200);
    if(key==='verified_on')return [key,day(clean)];
    if(key==='website'){try{return [key,publicUrl(clean).url];}catch{throw riError('ri_invalid_input');}}
    return [key,clean];
  }));
}
const confirm=value=>{if(value!==true)throw riError('ri_confirmation_required');};
const filename=value=>text(value,160,true).replace(/[\u0000-\u001f\u007f/\\]/g,'_');
const errorCode=(error,fallback)=>typeof error?.code==='string'&&/^ri_[a-z_]+$/.test(error.code)?error.code:fallback;
const hash=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))]
  .map(byte=>byte.toString(16).padStart(2,'0')).join('');

export function relationshipCapability({store,generate,model,sourceReader}){
  async function upload(owner,request){
    const data=await boundedBytes(request,attachmentLimit+16384);
    let form;
    try{form=await new Response(data,{headers:{'Content-Type':request.headers.get('content-type')}}).formData();}
    catch{throw riError('ri_invalid_input');}
    const file=form.get('file'),key=id(form.get('id')),intake_id=id(form.get('intake_id'));
    if(!file||typeof file==='string'||form.getAll('file').length!==1)throw riError('ri_invalid_input');
    const bytes=new Uint8Array(await file.arrayBuffer());
    const media_type=attachmentType(file.name,bytes);
    if(media_type===types.docx) await extractAttachment({media_type},bytes,null,false);
    const identifiers={id:key,intake_id};
    const claim=await store.rpc(owner,'attach_claim',{...identifiers,filename:filename(file.name),media_type,
      bytes:bytes.length,file_hash:await hash(bytes)});
    if(claim.status!=='claimed')return claim;
    try{await store.put(claim.path,bytes,media_type);}
    catch(error){
      await store.rpc(owner,'attach_finish',{...identifiers,token:claim.token,stored:false}).catch(()=>{});
      throw error;
    }
    return store.rpc(owner,'attach_finish',{...identifiers,token:claim.token,stored:true});
  }

  async function run(owner,body){
    confirm(body.confirmed);
    if(!generate)throw riError('ri_ai_disabled');
    const input={id:id(body.id),intake_id:id(body.intake_id),purpose:choice(body.purpose,purposes),retry:body.retry===true,
      model,rules_version:relationshipRulesVersion,consent:{model:true,ocr:body.ocr===true},
    };
    const meetingGoal=text(body.meeting_goal??'',1000);
    const claim=await store.rpc(owner,'claim',input);
    if(claim.status!=='claimed') return claim;
    const finish=payload=>store.rpc(owner,'finish',{id:input.id,intake_id:input.intake_id,token:claim.token,...payload});
    let result;
    try{
      const {source,attachments,context,strategy,history}=claim;
      const verified=source.public_source;
      const common={id:source.id,filename:verified?'已查證公開頁面':'原始文字',date:source.occurred_on};
      const written=sourceExcerpts({...common,kind:verified?'verified_public':'document',verified_at:verified?.verified_at??null,
        source_url:verified?.url??null,
        parts:[{at:'段落',text:source.source_text}]}).map(item=>({...item,intake_id:source.id}));
      const hasMedia=attachments.some(row=>[types.pdf,types.jpg,types.png,types.webp].includes(row.media_type));
      if(hasMedia&&!body.ocr)throw riError('ri_ocr_consent_required');
      const extracted=(await Promise.all(attachments.map(async row=>{
        const bytes=await store.read(row.object_path);
        const parts=await extractAttachment(row,bytes,generate,input.consent.ocr);
        if(!parts.some(part=>part.text?.trim()))throw riError('ri_parse_failed');
        return sourceExcerpts({id:row.id,attachment_id:row.id,filename:row.filename,date:source.occurred_on,parts,
          kind:[types.txt,types.docx].includes(row.media_type)?'document':'transcription'}).map(item=>({...item,intake_id:source.id}));
      }))).flat();
      const attribution=context?.contact||context?.organization
        ? sourceExcerpts({...common,id:source.id+':confirmed',filename:'人工確認歸屬',kind:'human_confirmed',verified_at:source.confirmation_at,
          parts:[{at:'本人確認',text:[context.contact,context.organization].filter(Boolean).join('／')}]})
            .map(item=>({...item,intake_id:source.id}))
        : [];
      const commitments=(context?.commitments??[]).map((row,index)=>({at:'承諾紀錄 '+(index+1),text:
        [row.title,row.status,row.acceptance,row.due_on].filter(Boolean).join('｜')}));
      const ledger=sourceExcerpts({...common,id:source.id+':commitments',filename:'人工登錄承諾',kind:'human_confirmed',
        verified_at:null,parts:commitments}).map(item=>({...item,intake_id:source.id}));
      const verifiedFacts=(context?.facts??[]).flatMap(fact=>sourceExcerpts({...common,id:fact.id,filename:'人工確認事實',
        kind:'human_confirmed',verified_at:fact.created_at,parts:[{at:'本人覆核',text:fact.note}]}))
        .map(item=>({...item,intake_id:source.id}));
      const sources=[...written,...extracted,...attribution,...ledger,...verifiedFacts];
      result=await runRelationshipAnalysis(generate,input.purpose,{sources,strategy,history,meetingGoal});
    }catch(error){
      return finish({status:'failed',error_code:errorCode(error,'ri_parse_failed')});
    }
    return finish({status:input.purpose==='identify'?'awaiting_confirmation':'completed',result});
  }

  async function execute(owner,body){
    if(body.workspace!=='work') throw riError('ri_forbidden');
    const action=body.action.slice(3);
    const rpc=(name,payload={})=>store.rpc(owner,name,payload);
    if(action==='list')return {...await rpc('list'),ai_available:!!generate,public_source_available:sourceReader?.available===true};
    if(action==='brief'){
      const start=Date.parse(body.from),end=Date.parse(body.to);
      if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||end-start>8*86400000)throw riError('ri_invalid_input');
      return rpc(action,{from:new Date(start).toISOString(),to:new Date(end).toISOString()});
    }
    if(action==='run')return run(owner,body);
    const key=id(body.id);
    if(['detail','entity_history'].includes(action))return rpc(action,{id:key});
    if(action==='strategy'){
      confirm(body.confirmed);
      return rpc(action,{id:key,title:text(body.title,140,true),text:text(body.text,12000,true),source_run_id:id(body.source_run_id,true)});
    }
    if(['contact','organization'].includes(action)){
      if(!Array.isArray(body.roles)||body.roles.length>relationshipRoles.length)throw riError('ri_invalid_input');
      return rpc(action,{id:key,revision:integer(body.revision,1,1000000,true),name:text(body.name,140,true),
        status:choice(body.status,relationshipStatuses),
        roles:[...new Set(body.roles.map(role=>choice(role,relationshipRoles)))],
        profile:profile(body.profile,action==='contact'?contactFields:organizationFields),
        followup_at:day(body.followup_at,true),reason:text(body.reason??'',500),evidence_id:id(body.evidence_id,true)});
    }
    if(action==='save'){
      const source=body.text??'';
      const content=text(source,45000);
      const expected_attachments=integer(body.expected_attachments,0,8);
      if(!content&&!expected_attachments&&!body.public_url)throw riError('ri_invalid_input');
      let public_source=null;
      let writing=source;
      if(body.public_url){
        if(content||expected_attachments||!sourceReader?.available)throw riError('ri_public_source_unavailable');
        const name=text(body.company_name,140,true);
        try{
          const page=publicUrl(text(body.public_url,2000,true));
          const read=await sourceReader.read({company_name:name,website:page.url,source_url:page.url,canonical_domain:page.domain});
          writing=read.text;
          public_source={url:read.url,verified_at:read.checked_at,hash:read.content_hash};
        }catch{throw riError('ri_public_source_unavailable');}
      }
      return rpc(action,{id:key,title:text(body.title,140,true),text:writing,
        kind:choice(body.kind,interactionKinds),occurred_on:day(body.occurred_on),
        minutes:integer(body.minutes,0,14400,true),expected_attachments,retain_until:day(body.retain_until,true),public_source});
    }
    if(action==='retention')return rpc(action,{id:key,retain_until:day(body.retain_until,true)});
    if(action==='confirm'){
      confirm(body.confirmed);
      return rpc(action,{id:key,contact_id:id(body.contact_id,true),organization_id:id(body.organization_id,true)});
    }
    if(['affiliation','unlink','merge','delete_entity'].includes(action)){
      confirm(body.confirmed);
      return rpc(action,{id:key,kind:choice(body.kind,['contact','organization']),
        contact_id:id(body.contact_id,true),organization_id:id(body.organization_id,true),
        title:text(body.title??'',140),reason:text(body.reason??'',500,action==='merge')});
    }
    if(action==='delete'){
      confirm(body.confirmed);
      const payload={id:key};
      await store.remove(await rpc('delete_begin',payload));
      return rpc('delete_finish',payload);
    }
    const intake_id=id(body.intake_id);
    if(action==='attachment'){
      const receipt=await rpc(action,{id:key,intake_id});
      return {url:await store.link(receipt.path),filename:receipt.filename,expires_in:60};
    }
    if(action==='cancel'){confirm(body.confirmed);return rpc(action,{id:key,intake_id});}
    if(action==='review'){
      confirm(body.confirmed);
      return rpc(action,{id:key,intake_id,assessment_id:id(body.assessment_id),
        decision:choice(body.decision,['已核對','需補充','確認事實']),note:text(body.note,1800,true)});
    }
    if(action==='commitment'){
      const kind=choice(body.kind,commitmentKinds),status=choice(body.status,commitmentStatuses);
      const completion_evidence=text(body.completion_evidence??'',1800);
      if(status==='已完成'&&(!completion_evidence||kind==='口頭合作構想'))throw riError('ri_completion_evidence_required');
      return rpc(action,{id:key,intake_id,revision:integer(body.revision,1,1000000,true),kind,status,
        provided_by:text(body.provided_by,140,true),title:text(body.title,180,true),
        promised_on:day(body.promised_on),due_on:day(body.due_on,true),acceptance:text(body.acceptance,1400,true),
        completion_evidence,next_action:text(body.next_action??'',1400)});
    }
    if(action==='handoff'){
      confirm(body.confirmed);
      const center=choice(body.center,Object.keys(centerLabels));
      const date=day(body.due_on,true);
      let website=null,domain=null,company_name=null;
      if(body.create_sales_lead===true){
        if(center!=='sales')throw riError('ri_invalid_input');
        try{({url:website,domain}=publicUrl(text(body.website,2000,true)));}catch{throw riError('ri_public_source_unavailable');}
        company_name=text(body.company_name,140,true);
        if(company_name.length<2)throw riError('ri_invalid_input');
      }
      return rpc(action,{id:key,intake_id,center,project_id:id(body.project_id),title:redact(text(body.title,140,true)),
        summary:redact(text(body.summary,1000,true)),due_at:date?date+'T23:59:59+08:00':null,website,domain,company_name});
    }
    throw riError('ri_invalid_input');
  }
  return {upload,execute};
}

export async function relationshipRequest(capability,owner,body,request,headers){
  try {
    if(!capability)throw riError('ri_setup_required');
    return Response.json(body?await capability.execute(owner,body):await capability.upload(owner,request),{headers});
  }catch(error){
    const code=errorCode(error,'ri_unavailable');
    const status={ri_forbidden:403,ri_not_found:404,ri_size:413,ri_invalid_input:400,ri_unsupported_file:415,
      ri_rate_limited:429,ri_service_unavailable:503,ri_database_unavailable:503,ri_storage_unavailable:503}[code]||409;
    return Response.json({error:code},{status,headers});
  }
}
