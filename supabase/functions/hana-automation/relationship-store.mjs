import {attachmentLimit,boundedBytes,riError} from './relationship-media.mjs';

export const relationshipBucket='hana-relationship-private';
export function relationshipStore({url,service,fetcher=fetch}) {
  const headers={apikey:service,Authorization:'Bearer '+service};
  const storage=url+'/storage/v1';
  const objectPath='/object/'+relationshipBucket+'/';
  async function request(endpoint,method='GET',body,meta={}){
    try {
      return await fetcher(endpoint,{method,body,headers:{...headers,...meta},signal:AbortSignal.timeout(12000),redirect:'error'});
    }catch{throw riError('ri_service_unavailable');}
  }
  return {
    async rpc(owner,action,payload={}){
      const response=await request(url+'/rest/v1/rpc/hana_relationship','POST',
        JSON.stringify({p_owner:owner,p_action:action,p:payload}),{'Content-Type':'application/json'});
      const result=await response.json().catch(()=>null);
      if(!response.ok) throw riError(/^ri_[a-z_]+$/.test(result?.message)?result.message:
        result?.code==='PGRST202'?'ri_setup_required':'ri_database_unavailable');
      return result;
    },
    async put(path,bytes,mediaType){
      const response=await request(storage+objectPath+path,'POST',bytes,{'Content-Type':mediaType,'cache-control':'no-store','x-upsert':'false'});
      if(response.ok) return true;
      // A previous upload may have succeeded before the Edge function recorded it.
      if(response.status===400||response.status===409){
        const existing=await request(storage+'/object/authenticated/'+relationshipBucket+'/'+path);
        if(existing.ok) {
          const original=await boundedBytes(existing,attachmentLimit);
          if(original.length===bytes.length&&original.every((value,index)=>value===bytes[index])) return true;
        }
      }
      throw riError('ri_storage_unavailable');
    },
    async read(path){
      const response=await request(storage+'/object/authenticated/'+relationshipBucket+'/'+path);
      if(!response.ok) throw riError('ri_storage_unavailable');
      return boundedBytes(response,attachmentLimit);
    },
    async link(path){
      const response=await request(storage+'/object/sign/'+relationshipBucket+'/'+path,'POST',
        JSON.stringify({expiresIn:60}),{'Content-Type':'application/json'});
      const value=await response.json().catch(()=>null);
      if(!response.ok||typeof value?.signedURL!=='string'||!value.signedURL.startsWith('/object/sign/'+relationshipBucket+'/'))
        throw riError('ri_storage_unavailable');
      return storage+value.signedURL+'&download=';
    },
    async remove(paths){
      if(!paths.length)return;
      const response=await request(storage+'/object/'+relationshipBucket,'DELETE',
        JSON.stringify({prefixes:paths}),{'Content-Type':'application/json'});
      if(!response.ok) throw riError('ri_storage_unavailable');
    },
  };
}
