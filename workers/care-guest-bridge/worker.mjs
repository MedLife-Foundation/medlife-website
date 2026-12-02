import {parseRequest} from "./care-guest-gateway.mjs";
const ENDPOINT="https://ftvjakwogxdlxxbpfydf.supabase.co/rest/v1/rpc/medlife_care_guest_bridge";
const STATUS=new Set(["queued","assigned","in_review","needs_info","answered","closed","cancelled"]);
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
function projection(v,d){
 if(!d||typeof d!=="object"||Array.isArray(d))return null;
 if(v.action==="status"){
  if(typeof d.guest_open!=="boolean"||typeof d.intake_open!=="boolean"||typeof d.workspace_open!=="boolean"||!Array.isArray(d.routes)||d.routes.length>22)return null;
  return {guest_open:d.guest_open,intake_open:d.intake_open,workspace_open:d.workspace_open,routes:d.routes,consent_version:d.consent_version??null,privacy_text:d.privacy_text??null,connection:"verified"};
 }
 if(v.action==="questionnaire"){
  if(d.routeId!==v.payload.routeId||!Number.isSafeInteger(d.version)||!Array.isArray(d.schema?.fields)||d.schema.fields.length<1||d.schema.fields.length>60)return null;
  const fields=[],prior=new Map();
  for(const q of d.schema.fields){
   if(!q||typeof q.key!=="string"||!/^[a-z][a-z0-9_]{0,63}$/.test(q.key)||prior.has(q.key)||typeof q.label!=="string"||q.label.length>300||typeof q.required!=="boolean")return null;
   const f={key:q.key,label:q.label,required:q.required};
   if(q.type!==undefined){if(!["text","single","multiple"].includes(q.type))return null;f.type=q.type;}
   if(q.type==="single"||q.type==="multiple"){if(!Array.isArray(q.options)||q.options.length<2||q.options.length>12||!q.options.every(x=>typeof x==="string"&&x.length>=1&&x.length<=100))return null;f.options=q.options.slice();}
   if(q.showIf!==undefined){const c=q.showIf,src=c&&prior.get(c.key);if(!src||src.type!=="single"||typeof c.equals!=="string"||!src.options.includes(c.equals))return null;f.showIf={key:c.key,equals:c.equals};}
   if(q.key==="complaint"&&(!q.required||(q.type&&q.type!=="text")||q.showIf))return null;
   fields.push(f);prior.set(q.key,f);
  }
  if(!prior.has("complaint"))return null;
  return {routeId:d.routeId,version:d.version,schema:{fields}};
 }
 if(v.action==="submit")return d.reference===v.reference&&STATUS.has(d.status)?{reference:d.reference,status:d.status}:null;
 if(v.action==="read"){
  if(d.reference!==v.reference||!STATUS.has(d.status)||!Array.isArray(d.messages)||!d.messages.every(m=>["patient","provider","supervisor"].includes(m.role)&&typeof m.body==="string"&&typeof m.created_at==="string"))return null;
  return {reference:d.reference,route:d.route,status:d.status,submitted_at:d.submitted_at,messages:d.messages.map(m=>({role:m.role,body:m.body,created_at:m.created_at}))};
 }
 return d.ok===true?{ok:true}:null;
}
export async function dispatch(request,env,fetcher=fetch){
 const url=new URL(request.url);
 if(url.origin!=="https://care.internal"||url.pathname!=="/guest"||url.search||request.method!=="POST")return json({error:"Unavailable"},403);
 const ip=request.headers.get("X-Care-Client-IP");
 if(!ip||ip.length>45||!/^[0-9a-f:.]+$/i.test(ip)||typeof env?.CARE_IP_LIMIT?.limit!=="function"||typeof env?.CARE_REF_LIMIT?.limit!=="function"||typeof env?.CARE_BRIDGE_SECRET!=="string"||!/^[0-9a-f]{64}$/.test(env.CARE_BRIDGE_SECRET)||typeof env?.SUPABASE_PUBLISHABLE_KEY!=="string")return json({error:"Unavailable"},503);
 try{
  if(!(await env.CARE_IP_LIMIT.limit({key:ip})).success)return json({error:"Try later"},429);
  const reader=request.body?.getReader();if(!reader)return json({error:"Invalid request"},400);
  const chunks=[];let size=0;try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>80000){await reader.cancel();return json({error:"Invalid request"},400);}chunks.push(value);}}finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let i=0;for(const x of chunks){bytes.set(x,i);i+=x.byteLength;}
  const v=parseRequest(JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)));if(!v)return json({error:"Invalid request"},400);
  if(v.action!=="status"&&env.CARE_GUEST_OPERATIONS!=="approved")return json({error:"Service unavailable"},503);
  if(v.reference&&!(await env.CARE_REF_LIMIT.limit({key:v.reference})).success)return json({error:"Try later"},429);
  const r=await fetcher(ENDPOINT,{method:"POST",headers:{"apikey":env.SUPABASE_PUBLISHABLE_KEY,"X-MedLife-Care-Bridge":env.CARE_BRIDGE_SECRET,"Content-Type":"application/json","Accept":"application/json","Cache-Control":"no-store"},body:JSON.stringify({p_action:v.action,p_ref:v.reference??null,p_token:v.token??null,p_payload:v.payload}),redirect:"error",cache:"no-store"});
  if(!r.ok)return json({error:"Request unavailable"},r.status===403?403:r.status===409?409:r.status===429?429:503);
  const out=projection(v,await r.json());if(!out)return json({error:"Invalid response"},503);
  if(v.action==="status"&&env.CARE_GUEST_OPERATIONS!=="approved")return json({guest_open:false,intake_open:false,workspace_open:false,routes:[],consent_version:null,privacy_text:null,connection:"verified"});
  return json(out);
 }catch{return json({error:"Service unavailable"},503);}
}
export default {fetch(request,env){return dispatch(request,env);}};
