const day=86400000;
const noCache={'Cache-Control':'no-store'};
export function relationshipBrief({store,secret,owner,now=()=>Date.now()}){
  return async request=>{
    const respond=(value,status=200)=>Response.json(value,{status,headers:noCache});
    if(request.method!=='POST')return respond({error:'method_not_allowed'},405);
    const candidate=request.headers.get('x-hana-relationship-brief')||'';
    if(!owner||secret.length<32||candidate.length!==secret.length)return respond({error:'unauthorized'},401);
    const digest=async value=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
    const [a,b]=await Promise.all([digest(candidate),digest(secret)]);
    let difference=0;for(let i=0;i<a.length;i++)difference|=a[i]^b[i];
    if(difference!==0)return respond({error:'unauthorized'},401);
    const clock=now(),localClock=new Date(clock+8*3600000);
    const evening=localClock.getUTCHours()>=20;
    const slot=Date.parse(localClock.toISOString().slice(0,10)+(evening?'T20':'T08')+':00:00+08:00');
    if(clock<slot||clock>=slot+3600000)return respond({error:'ri_brief_outside_slot'},409);
    const weekly=new URL(request.url).searchParams.get('period')==='weekly';
    if(weekly&&localClock.getUTCDay()!==5)return respond({error:'ri_brief_outside_slot'},409);
    try{
      const report=await store.rpc(owner,'brief',{from:new Date(slot-(weekly?7*day:12*3600000)).toISOString(),
        to:new Date(slot).toISOString(),period:weekly?'weekly':'slot'});
      const changed=Object.values(report).some(value=>Array.isArray(value)?value.length>0:Number(value)>0);
      return respond({period:weekly?'weekly':'slot',slot:new Date(slot).toISOString(),changed,
        ...(changed?{relationship:report}:{})});
    }catch{return respond({error:'ri_brief_unavailable'},503);}
  };
}
