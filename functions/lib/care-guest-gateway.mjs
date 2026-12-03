// Same-origin guest portal adapter. No secrets, patient data or tokens in logs.
// A private CARE_GUEST_API service binding must be independently provisioned,
// tested, rate limited and explicitly approved before accepting real requests.
const ORIGINS=new Set(["https://medlifesy.org","https://www.medlifesy.org"]);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const token=/^[0-9a-f]{64}$/;
const actions=new Set(["status","questionnaire","submit","read","reply","cancel","withdraw_whatsapp","rating","followup_update","complaint"]);
const excluded=new Set(["emergency"]);
const closed=()=>({intake_open:false,workspace_open:false,routes:[],consent_version:null,privacy_text:null});
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store, private","Pragma":"no-cache","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow"}});}
async function readLimited(stream,max=80000){
 if(!stream)throw Error("Missing body");
 const reader=stream.getReader(),parts=[];let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>max){await reader.cancel();throw Error("Too large");}parts.push(value);}}
 finally{reader.releaseLock();}
 const bytes=new Uint8Array(n);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.byteLength;}
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
}
export function parseRequest(v){
 if(!v||typeof v!=="object"||Array.isArray(v)||!actions.has(v.action)||!v.payload||typeof v.payload!=="object"||Array.isArray(v.payload))return null;
 const keys=Object.keys(v);if(keys.some(k=>!["action","reference","token","payload"].includes(k)))return null;
 if(v.action==="status"||v.action==="questionnaire"){
  if("reference" in v||"token" in v)return null;
  if(v.action==="status"&&Object.keys(v.payload).length===0)return v;
  if(v.action==="questionnaire"&&Object.keys(v.payload).length===1&&typeof v.payload.routeId==="string"&&/^[a-z][a-z0-9_]{0,63}$/.test(v.payload.routeId)&&!excluded.has(v.payload.routeId))return v;
  return null;
 }
 if(typeof v.reference!=="string"||!uuid.test(v.reference)||typeof v.token!=="string"||!token.test(v.token))return null;
 if(v.action==="submit"){if(typeof v.payload.routeId!=="string"||excluded.has(v.payload.routeId))return null;return v;}
 if(v.action==="complaint")return Object.keys(v.payload).length===2&&["delay","communication","privacy","safety","other"].includes(v.payload.category)&&typeof v.payload.body==="string"&&v.payload.body.trim().length>=10&&v.payload.body.length<=2000?v:null;
 if(v.action==="followup_update")return Object.keys(v.payload).length===2&&typeof v.payload.followupId==="string"&&uuid.test(v.payload.followupId)&&typeof v.payload.body==="string"&&v.payload.body.trim().length>=1&&v.payload.body.length<=4000?v:null;
 if(v.action==="rating"){
  const names=["overall","speed","clarity","respect","useful","comment"];
  return Object.keys(v.payload).length===names.length&&names.every(k=>Object.hasOwn(v.payload,k))&&names.slice(0,5).every(k=>Number.isInteger(v.payload[k])&&v.payload[k]>=1&&v.payload[k]<=5)&&(v.payload.comment===null||(typeof v.payload.comment==="string"&&v.payload.comment.length<=1000))?v:null;
 }
 if(v.action==="reply")return Object.keys(v.payload).length===1&&typeof v.payload.body==="string"&&v.payload.body.trim().length>=1&&v.payload.body.trim().length<=12000?v:null;
 return Object.keys(v.payload).length===0?v:null;
}
function statusProjection(v){
 if(!v||v.guest_open!==true||typeof v.intake_open!=="boolean"||typeof v.workspace_open!=="boolean"||!Array.isArray(v.routes)||v.routes.length>40)return closed();
 const intake=v.intake_open&&v.workspace_open&&typeof v.consent_version==="string"&&v.consent_version.length>0&&typeof v.privacy_text==="string"&&v.privacy_text.trim().length>=100;
 const routes=v.routes.filter(r=>r&&typeof r.id==="string"&&/^[a-z][a-z0-9_]{0,63}$/.test(r.id)&&!excluded.has(r.id)&&typeof r.label==="string"&&Number.isSafeInteger(r.version)&&r.version>0).map(r=>({id:r.id,label:r.label,version:r.version}));
 return {intake_open:intake,workspace_open:v.workspace_open,routes:intake?routes:[],consent_version:intake?v.consent_version:null,privacy_text:intake?v.privacy_text:null};
}
// A public, read-only status check is distinct from the private clinical bridge.
const STATUS_URL="https://ftvjakwogxdlxxbpfydf.supabase.co/rest/v1/rpc/medlife_care_public_status";
const STATUS_PUBLIC_KEY="sb_publishable_beiimOXraRWZguAX7balCQ_HVao1o3K";
export async function checkPublicStatus(fetcher=fetch){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),5000);
 try{
 const r=await fetcher(STATUS_URL,{method:"POST",headers:{apikey:STATUS_PUBLIC_KEY,"Content-Type":"application/json","Accept":"application/json"},body:"{}",redirect:"error",signal:controller.signal,cache:"no-store"});
 if(!r.ok)return {...closed(),connection:"unavailable"};
 const d=await readLimited(r.body,64000);
 if(!d||typeof d.intake_open!=="boolean"||typeof d.workspace_open!=="boolean"||!Array.isArray(d.routes))return {...closed(),connection:"unavailable"};
 // Never grant intake or reveal route/consent data from the old public portal.
 return {...closed(),connection:"status_only"};
 }catch{return {...closed(),connection:"unavailable"};}finally{clearTimeout(timeout);}
}
export async function handleGuest(request,env,statusFetcher=fetch){
 const url=new URL(request.url);
 if(!ORIGINS.has(url.origin)||url.search)return json({error:"Unavailable"},403);
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(request.headers.get("origin")!==url.origin||!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")||""))return json({error:"Invalid request"},403);
 let v;try{v=parseRequest(await readLimited(request.body));}catch{return json({error:"Invalid request"},400);}
 if(!v)return json({error:"Invalid request"},400);
 // The isolated service performs both rate limiting and database authentication.
 if(typeof env?.CARE_GUEST_API?.fetch!=="function")return v.action==="status"?json(await checkPublicStatus(statusFetcher)):json({error:"Service unavailable"},503);
 if(v.action!=="status"&&env.CARE_GUEST_RELEASE!=="approved")return json({error:"Service unavailable"},503);
 const ip=request.headers.get("CF-Connecting-IP");
 // Without a trusted edge IP, never invoke the private bridge. Only the public readiness check is safe.
 if(!ip||ip.length>45||!/^[0-9a-f:.]+$/i.test(ip))return v.action==="status"?json(await checkPublicStatus(statusFetcher)):json({error:"Unavailable"},503);
 try{
  const upstream=await env.CARE_GUEST_API.fetch(new Request("https://care.internal/guest",{method:"POST",headers:{"Content-Type":"application/json","X-Care-Client-IP":ip},body:JSON.stringify(v)}));
  if(upstream.status===429)return json({error:"Try later"},429);
  if(!upstream.ok)return v.action==="status"?json(await checkPublicStatus(statusFetcher)):json({error:"Request unavailable"},[400,403,409,429,503].includes(upstream.status)?upstream.status:503);
  const result=await readLimited(upstream.body,262144);
  return v.action==="status"?(result?.connection==="verified"?json({...(env.CARE_GUEST_RELEASE==="approved"?statusProjection(result):closed()),connection:"verified"}):json(await checkPublicStatus(statusFetcher))):json(result);
 }catch{return v.action==="status"?json(await checkPublicStatus(statusFetcher)):json({error:"Service unavailable"},503);}
}
