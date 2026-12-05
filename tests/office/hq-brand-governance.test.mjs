import assert from 'node:assert/strict';
import {brandProfile,brandPreflight,brandReviewNote} from '../../supabase/functions/hana-automation/hq-brand-governance.mjs';
import {businessHQ} from '../../supabase/functions/hana-automation/hq.mjs';
const owner='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002';
const profile={approved:true,version:'fixture-v1',positioning:'test position',audience:'test buyer',narrative:'test story',delivery:'test capability',disclosure:'test boundary',identity:'test identity'};
const raw=JSON.stringify({[owner]:profile});
assert.equal(brandProfile(raw,other),null);
assert.equal(brandProfile(JSON.stringify({[owner]:{...profile,approved:false}}),owner),null);
assert.equal(brandPreflight('',owner).status,'profile_unconfirmed');
const pre=brandPreflight(raw,owner);
assert.equal(pre.profile_version,'fixture-v1');
assert.equal(pre.checks.length,6);
assert.ok(pre.checks.every(c=>c.status==='pending'));
assert.throws(()=>brandReviewNote(pre,pre,'approved',{},'fixture evidence'),/hq_brand_review_required/);
assert.throws(()=>brandReviewNote(pre,{...pre,profile_version:'v2'},'approved',{confirmed:true,profile_version:'fixture-v1'},'fixture evidence'),/hq_brand_version_changed/);
assert.match(brandReviewNote(pre,pre,'approved',{confirmed:true,profile_version:'fixture-v1'},'fixture evidence'),/人工確認六項/);
assert.equal(brandReviewNote(pre,pre,'rejected',null,'fixture rejection'),'fixture rejection');
let saved,reviewed;
const runId='00000000-0000-4000-8000-000000000003';
const store={
 hqSnapshot:async()=>({runs:saved?[{id:runId,owner_id:owner,skill_output:saved.output}]:[],opportunities:[],reviews:[]}),
 hqStart:async()=>({claimed:true,run_id:runId,task_id:runId,attempt_token:'fixture'}),
 hqFinish:async(_owner,_run,_token,payload)=>{saved=payload;return {status:payload.state}},
 hqReview:async(_owner,_run,_decision,note)=>{reviewed=note;return {status:'approved'}}
};
const hq=businessHQ({store,brandProfiles:raw,sourceReader:null});
const catalogue=await hq(owner,{workspace:'work',action:'hq_catalog'});
assert.equal(catalogue.skills.length,7);
assert.equal(catalogue.brand_profile.version,'fixture-v1');
assert.equal((await hq(other,{workspace:'work',action:'hq_catalog'})).brand_profile,null);
await hq(owner,{workspace:'work',action:'hq_internal_review',skill_id:'people-management',request_id:runId,input:{workspace:'work',goal:'fixture',facts:{role:'fixture',responsibility:'fixture',deliverable:'fixture',criteria:'fixture'}}});
assert.equal(saved.output.brand_governance.profile_version,'fixture-v1');
assert.equal(saved.state,'review');
await assert.rejects(()=>hq(owner,{workspace:'work',action:'hq_review',run_id:runId,decision:'approved',note:'fixture evidence'}),/hq_brand_review_required/);
await hq(owner,{workspace:'work',action:'hq_review',run_id:runId,decision:'approved',note:'fixture evidence',brand_review:{confirmed:true,profile_version:'fixture-v1'}});
assert.match(reviewed,/fixture-v1/);
await hq(owner,{workspace:'work',action:'hq_run',skill_id:'sales-marketing',request_id:runId,input:{workspace:'work',goal:'fixture',industry:'test',region:'test',services:'test',limit:1,companies:[]}});
assert.equal(saved.output.brand_governance.profile_version,'fixture-v1');
console.log('PASS: shared HQ brand governance preflight, owner isolation, persisted version, manual review gate and both task routes.');
