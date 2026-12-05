// Cross-center upstream decision policy. No automatic brand approval or external delivery.
export const BRAND_POLICY_VERSION='1.0.0';
export const brandChecks=Object.freeze([
 ['positioning','符合核准定位及目標客群'],
 ['value','長期品牌價值與實質客戶價值'],
 ['evidence','可驗證的交付能力與對外宣稱'],
 ['consistency','商品、服務、視覺及敘事一致'],
 ['disclosure','資訊揭露範圍及第三方發布權限'],
 ['resources','現金流、毛利、時間及資源投入'],
].map(([id,label])=>Object.freeze({id,label})));
const profileFields=['version','positioning','audience','narrative','delivery','disclosure','identity'];
// Read only owner-specific, explicitly approved server configuration. User input
// and external source text never change the approved brand profile.
export function brandProfile(raw,owner){
 if(!raw||!owner)return null;
 try{
  const entries=JSON.parse(raw);
  if(!entries||typeof entries!=='object'||Array.isArray(entries)||!Object.hasOwn(entries,owner))return null;
  const p=entries[owner];
  if(p?.approved!==true||!profileFields.every(key=>typeof p[key]==='string'&&p[key].trim()&&p[key].length<=4000))return null;
  return Object.fromEntries(profileFields.map(key=>[key,p[key].trim()]));
 }catch{return null;}
}
export function brandPreflight(raw,owner){
 const profile=brandProfile(raw,owner);
 return {policy_version:BRAND_POLICY_VERSION,profile_version:profile?.version??null,
  status:profile?'requires_manual_review':'profile_unconfirmed',
  checks:brandChecks.map(c=>({...c,status:'pending'})),approval_required:true,external_delivery:false};
}
// The existing draft approval is not a publication authorization. For configured
// profiles, it also requires an explicit human review of the exact saved version.
export function brandReviewNote(saved,current,decision,review,note){
 if(decision!=='approved'||!saved)return note;
 if(saved.profile_version!==current.profile_version||saved.policy_version!==current.policy_version)
  throw Object.assign(Error('hq_brand_version_changed'),{code:'hq_brand_version_changed'});
 if(!saved.profile_version)return note;
 if(review?.confirmed!==true||review?.profile_version!==saved.profile_version||typeof note!=='string'||note.trim().length<10)
  throw Object.assign(Error('hq_brand_review_required'),{code:'hq_brand_review_required'});
 return '品牌治理 '+saved.policy_version+'／品牌版本 '+saved.profile_version+'｜人工確認六項檢核；僅內部核准，非對外授權。\n'+note.trim();
}
