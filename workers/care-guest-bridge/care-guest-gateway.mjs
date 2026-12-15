// Same-origin guest portal adapter. No secrets, patient data or tokens in logs.
// A private CARE_GUEST_API service binding must be independently provisioned,
// tested, rate limited and explicitly approved before accepting real requests.
const ORIGINS=new Set(["https://medlifesy.org","https://www.medlifesy.org"]);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const token=/^[0-9a-f]{64}$/;
const actions=new Set(["direct_rating_state","direct_rating_submit","status","questionnaire","submit","read","reply","cancel","withdraw_whatsapp","rating","owner_rating","followup_update","complaint","supervision_read","supervision_accept","supervision_revoke"]);
function validEmergencyMode(p){const answer=p.answers?.emergency_red_flags;return p.routeId!=="emergency"||((p.urgent==="no"&&answer==="لا توجد أي من هذه العلامات")||(p.urgent==="followup_after_seeking_care"&&["لا توجد أي من هذه العلامات","توجد علامة واحدة أو أكثر","لست متأكداً"].includes(answer)));}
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
  if(v.action==="questionnaire"&&Object.keys(v.payload).length===1&&typeof v.payload.routeId==="string"&&/^[a-z][a-z0-9_]{0,63}$/.test(v.payload.routeId))return v;
  return null;
 }
 if(v.action==="direct_rating_state"||v.action==="direct_rating_submit"){
  if("reference" in v||typeof v.token!=="string"||!token.test(v.token))return null;
  if(v.action==="direct_rating_state")return Object.keys(v.payload).length===0?v:null;
  const names=["overall","speed","clarity","respect","useful","comment"];
  return Object.keys(v.payload).length===6&&names.every(k=>Object.hasOwn(v.payload,k))&&names.slice(0,5).every(k=>Number.isInteger(v.payload[k])&&v.payload[k]>=1&&v.payload[k]<=5)&&(v.payload.comment===null||(typeof v.payload.comment==="string"&&v.payload.comment.length<=1000))?v:null;
 }
 if(typeof v.reference!=="string"||!uuid.test(v.reference)||typeof v.token!=="string"||!token.test(v.token))return null;
 if(v.action==="submit"){if(typeof v.payload.routeId!=="string"||!validEmergencyMode(v.payload))return null;
 const o=v.payload.supervisionConsent;if(Object.hasOwn(v.payload,"supervisionConsent")&&(!o||typeof o!=="object"||Array.isArray(o)||Object.keys(o).length!==3||o.accepted!==true||o.version!=="intake-supervision-v1"||typeof o.offerToken!=="string"||!token.test(o.offerToken)||(v.payload.routeId==="pediatrics"&&(v.payload.answers?.guardian_consent!=="أوافق بصفتي الولي القانوني"||v.payload.answers?.guardian_attachments!=="أوافق على إرفاق الصور الطبية"))))return null;return v;}
 if(v.action==="supervision_accept")return (Object.keys(v.payload).length===3&&v.payload.accepted===true&&v.payload.version==="tracking-supervision-v1"&&typeof v.payload.offerToken==="string"&&token.test(v.payload.offerToken))||(Object.keys(v.payload).length===2&&typeof v.payload.requestId==="string"&&uuid.test(v.payload.requestId)&&v.payload.consentVersion==="supervision-v1")?v:null;
 if(v.action==="supervision_revoke")return Object.keys(v.payload).length===1&&typeof v.payload.requestId==="string"&&uuid.test(v.payload.requestId)?v:null;
 if(v.action==="complaint")return Object.keys(v.payload).length===2&&["delay","communication","privacy","safety","other"].includes(v.payload.category)&&typeof v.payload.body==="string"&&v.payload.body.trim().length>=10&&v.payload.body.length<=2000?v:null;
 if(v.action==="followup_update")return Object.keys(v.payload).length===2&&typeof v.payload.followupId==="string"&&uuid.test(v.payload.followupId)&&typeof v.payload.body==="string"&&v.payload.body.trim().length>=1&&v.payload.body.length<=4000?v:null;
 if(v.action==="rating"||v.action==="owner_rating"){
  const names=["overall","speed","clarity","respect","useful","comment"];
  return Object.keys(v.payload).length===names.length+(v.action==="owner_rating"?1:0)&&(v.action!=="owner_rating"||(typeof v.payload.releaseId==="string"&&uuid.test(v.payload.releaseId)))&&names.every(k=>Object.hasOwn(v.payload,k))&&names.slice(0,5).every(k=>Number.isInteger(v.payload[k])&&v.payload[k]>=1&&v.payload[k]<=5)&&(v.payload.comment===null||(typeof v.payload.comment==="string"&&v.payload.comment.length<=1000))?v:null;
 }
 if(v.action==="reply")return Object.keys(v.payload).length===1&&typeof v.payload.body==="string"&&v.payload.body.trim().length>=1&&v.payload.body.trim().length<=12000?v:null;
 return Object.keys(v.payload).length===0?v:null;
}
function statusProjection(v){
 if(!v||v.guest_open!==true||typeof v.intake_open!=="boolean"||typeof v.workspace_open!=="boolean"||!Array.isArray(v.routes)||v.routes.length>40)return closed();
 const intake=v.intake_open&&v.workspace_open&&typeof v.consent_version==="string"&&v.consent_version.length>0&&typeof v.privacy_text==="string"&&v.privacy_text.trim().length>=100;
 const routes=v.routes.filter(r=>r&&typeof r.id==="string"&&/^[a-z][a-z0-9_]{0,63}$/.test(r.id)&&typeof r.label==="string"&&Number.isSafeInteger(r.version)&&r.version>0).map(r=>({id:r.id,label:r.label,version:r.version}));
 return {intake_open:intake,workspace_open:v.workspace_open,routes:intake?routes:[],consent_version:intake?v.consent_version:null,privacy_text:intake?v.privacy_text:null};
}
export async function handleGuest(request,env){
 const url=new URL(request.url);
 if(!ORIGINS.has(url.origin)||url.search)return json({error:"Unavailable"},403);
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(request.headers.get("origin")!==url.origin||!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")||""))return json({error:"Invalid request"},403);
 let v;try{v=parseRequest(await readLimited(request.body));}catch{return json({error:"Invalid request"},400);}
 if(!v)return json({error:"Invalid request"},400);
 // The isolated service performs both rate limiting and database authentication.
 if(typeof env?.CARE_GUEST_API?.fetch!=="function")return v.action==="status"?json(closed()):json({error:"Service unavailable"},503);
 if(v.action!=="status"&&env.CARE_GUEST_RELEASE!=="approved")return json({error:"Service unavailable"},503);
 const ip=request.headers.get("CF-Connecting-IP");if(!ip)return json({error:"Unavailable"},503);
 try{
  const upstream=await env.CARE_GUEST_API.fetch(new Request("https://care.internal/guest",{method:"POST",headers:{"Content-Type":"application/json","X-Care-Client-IP":ip},body:JSON.stringify(v)}));
  if(!upstream.ok)return v.action==="status"?json(closed()):json({error:"Request unavailable"},[400,403,409,429,503].includes(upstream.status)?upstream.status:503);
  const result=await readLimited(upstream.body,262144);
  return v.action==="status"?json({...statusProjection(result),connection:result?.connection==="verified"?"verified":"unavailable"}):json(result);
 }catch{return v.action==="status"?json(closed()):json({error:"Service unavailable"},503);}
}
