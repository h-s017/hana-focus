import { timingSafeEqual } from 'node:crypto';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const encoder = new TextEncoder();
const directions = new Set(['專業課程與學習規劃','香氛商品開發','兩者皆有需求']);
const timestamp = (value:unknown): value is string =>
 typeof value === 'string' && value.length <= 35 && Number.isFinite(Date.parse(value));
const reply = (status:number) => new Response(null,{status,headers:{'Cache-Control':'no-store'}});

Deno.serve(async request => {
 if(request.method !== 'POST') return reply(405);
 const secret = Deno.env.get('HANA_LAB_INTAKE_SECRET');
 const owner = Deno.env.get('HANA_LAB_INTAKE_OWNER');
 const url = Deno.env.get('SUPABASE_URL');
 const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!secret || secret.length < 32 || !owner || !uuid.test(owner) || !url || !serviceKey) return reply(503);
 const supplied = encoder.encode(request.headers.get('Authorization') ?? '');
 const expected = encoder.encode('Bearer '+secret);
 if(supplied.length !== expected.length || !timingSafeEqual(supplied,expected)) return reply(401);
 const stream = request.body?.getReader();
 if(!stream) return reply(400);
 const decoder = new TextDecoder();
 let bytes = 0;
 let raw = '';
 try {
  for(;;) {
   const {value,done} = await stream.read();
   if(done) break;
   bytes += value.length;
   if(bytes > 120000) {await stream.cancel();return reply(413);}
   raw += decoder.decode(value,{stream:true});
  }
  raw += decoder.decode();
  const data = JSON.parse(raw);
  if(!data || typeof data !== 'object' || typeof data.id !== 'string' || !uuid.test(data.id)
   || typeof data.name !== 'string' || !data.name.trim() || data.name.length > 100
   || !directions.has(data.direction) || !timestamp(data.submittedAt)
   || !timestamp(data.appointmentAt) || typeof data.response !== 'string'
   || !data.response.trim() || data.response.length > 32000) return reply(400);
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(raw))),
   byte=>byte.toString(16).padStart(2,'0')).join('');
  const response = await fetch(url+'/rest/v1/rpc/hana_import_lab_consultation',{
   method:'POST',headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'},
   body:JSON.stringify({p_id:data.id,p_owner:owner,p_digest:digest,p_name:data.name.trim(),p_direction:data.direction,
    p_submitted_at:data.submittedAt,p_appointment_at:data.appointmentAt,p_response:data.response}),
   signal:AbortSignal.timeout(6000)
  });
  if(!response.ok) return reply(503);
  return reply(await response.json() === true ? 204 : 409);
 } catch {return reply(503);}
});
