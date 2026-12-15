import {parseRequest} from "./care-guest-gateway.mjs";
const ENDPOINT="https://ftvjakwogxdlxxbpfydf.supabase.co/rest/v1/rpc/medlife_care_guest_bridge";
const STATUS=new Set(["queued","assigned","in_review","needs_info","answered","closed","cancelled"]);
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
function projection(v,d){
 if(!d||typeof d!=="object"||Array.isArray(d))return null;
 if(v.action.startsWith("direct_rating_"))return ["ready","pending","submitted","unavailable"].includes(d.state)?{state:d.state}:null;
 if(v.action==="status"){
  if(typeof d.guest_open!=="boolean"||typeof d.intake_open!=="boolean"||typeof d.workspace_open!=="boolean"||!Array.isArray(d.routes)||d.routes.length>40)return null;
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
  const o=d.supervisionOffer;
  const offer=o&&o.version==="intake-supervision-v1"&&typeof o.supervisorName==="string"&&o.supervisorName.trim().length>0&&o.supervisorName.length<=200&&typeof o.notice==="string"&&o.notice.length>50&&o.notice.length<=1000&&typeof o.offerToken==="string"&&/^[0-9a-f]{64}$/.test(o.offerToken)?{version:o.version,supervisorName:o.supervisorName,notice:o.notice,offerToken:o.offerToken}:null;
  return {routeId:d.routeId,version:d.version,schema:{fields},...(offer?{supervisionOffer:offer}:{})};
 }
 if(v.action==="submit")return d.reference===v.reference&&STATUS.has(d.status)?{reference:d.reference,status:d.status}:null;
 if(v.action==="read"){
  if(d.reference!==v.reference||!STATUS.has(d.status)||!Array.isArray(d.messages)||!d.messages.every(m=>["patient","provider","supervisor"].includes(m.role)&&typeof m.body==="string"&&typeof m.created_at==="string"))return null;
  const f=d.followup;const followup=f&&typeof f.id==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(f.id)&&typeof f.dueAt==="string"&&Number.isFinite(Date.parse(f.dueAt))&&typeof f.instruction==="string"&&f.instruction.length<=1500&&["scheduled","completed","cancelled"].includes(f.status)&&typeof f.updated==="boolean"?{id:f.id,dueAt:f.dueAt,instruction:f.instruction,status:f.status,updated:f.updated}:null;
  return {reference:d.reference,route:d.route,status:d.status,submitted_at:d.submitted_at,...(followup?{followup}:{}),...(d.complaintStatus===null||["open","reviewing","resolved"].includes(d.complaintStatus)?{complaintStatus:d.complaintStatus}:{}),messages:d.messages.map(m=>({role:m.role,body:m.body,created_at:m.created_at})),replyAvailable:d.replyAvailable===true&&["queued","assigned","in_review","needs_info","answered"].includes(d.status),...(d.ownerRating&&typeof d.ownerRating.releaseId==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(d.ownerRating.releaseId)&&typeof d.ownerRating.submitted==="boolean"?{ownerRating:{releaseId:d.ownerRating.releaseId,submitted:d.ownerRating.submitted}}:{}),...(typeof d.ratingAvailable==="boolean"&&typeof d.ratingSubmitted==="boolean"?{ratingAvailable:d.ratingAvailable,ratingSubmitted:d.ratingSubmitted}:{})};
 }
 if(v.action==="supervision_read"){
  if(d.state==="none")return {state:"none"};
  if(d.state==="available")return d.version==="tracking-supervision-v1"&&typeof d.supervisorName==="string"&&d.supervisorName.trim().length>0&&d.supervisorName.length<=200&&typeof d.notice==="string"&&d.notice.length>50&&d.notice.length<=1000&&typeof d.offerToken==="string"&&/^[0-9a-f]{64}$/.test(d.offerToken)?{state:d.state,version:d.version,supervisorName:d.supervisorName,notice:d.notice,offerToken:d.offerToken}:null;
  if(!["pending","approved","restricted"].includes(d.state)||typeof d.requestId!=="string"||!(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i).test(d.requestId)||typeof d.supervisorName!=="string"||!d.supervisorName.trim()||d.supervisorName.length>200||d.consentVersion!=="supervision-v1")return null;
  return {state:d.state,requestId:d.requestId,supervisorName:d.supervisorName,consentVersion:d.consentVersion,...(["intake","tracking"].includes(d.consentOrigin)?{consentOrigin:d.consentOrigin}:{})};
 }
 if(v.action==="supervision_accept"||v.action==="supervision_revoke")return d.ok===true&&d.state===(v.action==="supervision_accept"?"approved":"revoked")?{ok:true,state:d.state}:null;
 return d.ok===true?{ok:true}:null;
}
const ATTACHMENT_ENDPOINT="https://ftvjakwogxdlxxbpfydf.supabase.co/functions/v1/medlife-care-attachments";
async function dispatchAttachments(request,env,fetcher){
 const op=request.headers.get("X-Care-Operation"),ip=request.headers.get("X-Care-Client-IP");
 const idPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
 const token=/^[0-9a-f]{64}$/,types=new Set(["image/jpeg","image/png","image/webp","application/pdf"]),max=10485760;
 if(request.method!=="POST"||!["status","list","upload"].includes(op)||!ip||ip.length>45||!/^[0-9a-f:.]+$/i.test(ip)||env?.CARE_GUEST_OPERATIONS!=="approved"||!token.test(env?.CARE_BRIDGE_SECRET??"")||typeof env?.CARE_IP_LIMIT?.limit!=="function"||typeof env?.CARE_REF_LIMIT?.limit!=="function"||typeof env?.SUPABASE_PUBLISHABLE_KEY!=="string")return json({error:"Unavailable"},503);
 try{
  if(!(await env.CARE_IP_LIMIT.limit({key:ip})).success)return json({error:"Try later"},429);
  const headers={"X-Care-Operation":op,"X-MedLife-Care-Bridge":env.CARE_BRIDGE_SECRET,apikey:env.SUPABASE_PUBLISHABLE_KEY};
  if(op!=="status"){
   const ref=request.headers.get("X-Care-Reference"),secret=request.headers.get("X-Care-Token");
   if(!ref||!idPattern.test(ref)||!secret||!token.test(secret))return json({error:"Invalid request"},400);
   if(!(await env.CARE_REF_LIMIT.limit({key:ref})).success)return json({error:"Try later"},429);
   headers["X-Care-Reference"]=ref;headers["X-Care-Token"]=secret;
  }
  let body;
  if(op==="upload"){
   const id=request.headers.get("X-Care-Request"),type=request.headers.get("Content-Type"),size=Number(request.headers.get("X-Care-Size"));
   if(!id||!idPattern.test(id)||!types.has(type)||!Number.isSafeInteger(size)||size<1||size>max||!request.body)return json({error:"Invalid file"},400);
   // Bound the actual stream, not just the claimed size.
   const reader=request.body.getReader(),bytes=new Uint8Array(size);let pos=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;if(pos+value.byteLength>size){await reader.cancel();return json({error:"Invalid file"},400);}bytes.set(value,pos);pos+=value.byteLength;}}finally{reader.releaseLock();}
   if(pos!==size)return json({error:"Invalid file"},400);
   headers["X-Care-Request"]=id;headers["Content-Type"]=type;headers["X-Care-Size"]=String(size);body=bytes;
  }
  const r=await fetcher(ATTACHMENT_ENDPOINT,{method:"POST",headers,body,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(45000)});
  if(!r.ok)return json({error:"Unavailable"},[400,403,409,429,503].includes(r.status)?r.status:503);
  const d=await r.json();
  if(op==="status")return json({available:d?.available===true,maxBytes:max,maxFiles:5});
  if(op==="upload")return d?.state==="unscanned"&&idPattern.test(d.id??"")?json({id:d.id,state:d.state}):json({error:"Unavailable"},503);
  if(!Array.isArray(d?.files)||d.files.length>5||!d.files.every(f=>idPattern.test(f?.id??"")&&types.has(f.type)&&Number.isSafeInteger(f.size)&&f.size>=1&&f.size<=max&&["incomplete","pending","clean","rejected","unscanned"].includes(f.state)))return json({error:"Unavailable"},503);
  return json({files:d.files.map(({id,type,size,state})=>({id,type,size,state}))});
 }catch{return json({error:"Unavailable"},503);}
}
export async function dispatch(request,env,fetcher=fetch){
 let action=null;
 // Fixed categories only: never log patient payloads, references, tokens, IPs or error text.
 const diagnostic=(phase,status)=>{if(action==="submit"||((action==="read"||action==="questionnaire")&&status>=400)){const item={event:"care_guest_request",layer:"private_bridge",action,phase,status};if(status>=400)console.warn(JSON.stringify(item));else console.info(JSON.stringify(item));}};
 const url=new URL(request.url);
 if(url.origin==="https://care.internal"&&url.pathname==="/attachments"&&!url.search)return dispatchAttachments(request,env,fetcher);
 if(url.origin!=="https://care.internal"||url.pathname!=="/guest"||url.search||request.method!=="POST")return json({error:"Unavailable"},403);
 const ip=request.headers.get("X-Care-Client-IP");
 if(!ip||ip.length>45||!/^[0-9a-f:.]+$/i.test(ip)||typeof env?.CARE_IP_LIMIT?.limit!=="function"||typeof env?.CARE_REF_LIMIT?.limit!=="function"||typeof env?.CARE_BRIDGE_SECRET!=="string"||!/^[0-9a-f]{64}$/.test(env.CARE_BRIDGE_SECRET)||typeof env?.SUPABASE_PUBLISHABLE_KEY!=="string")return json({error:"Unavailable"},503);
 try{
  if(!(await env.CARE_IP_LIMIT.limit({key:ip})).success)return json({error:"Try later"},429);
  const reader=request.body?.getReader();if(!reader)return json({error:"Invalid request"},400);
  const chunks=[];let size=0;try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>80000){await reader.cancel();return json({error:"Invalid request"},400);}chunks.push(value);}}finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let i=0;for(const x of chunks){bytes.set(x,i);i+=x.byteLength;}
  const raw=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
  action=["submit","read","questionnaire"].includes(raw?.action)?raw.action:null;
  const v=parseRequest(raw);if(!v){diagnostic("validation",400);return json({error:"Invalid request"},400);}
  if(v.action!=="status"&&env.CARE_GUEST_OPERATIONS!=="approved"){diagnostic("release_closed",503);return json({error:"Service unavailable"},503);}
  if((v.action.startsWith("supervision_")||(v.action==="submit"&&Object.hasOwn(v.payload,"supervisionConsent")))&&env.CARE_SUPERVISION_CONSENT_RELEASE!=="approved"){diagnostic("supervision_release",503);return json({error:"Service unavailable"},503);}
  if(v.reference&&!(await env.CARE_REF_LIMIT.limit({key:v.reference})).success){diagnostic("reference_rate_limit",429);return json({error:"Try later"},429);}
  const direct=v.action.startsWith("direct_rating_");
  if(direct){
   const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v.token));
   const rateKey="rating:"+Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,"0")).join("");
   if(!(await env.CARE_REF_LIMIT.limit({key:rateKey})).success)return json({error:"Try later"},429);
  }
  const r=await fetcher(direct?ENDPOINT.replace(/medlife_care_guest_bridge$/,"medlife_care_direct_rating"):v.action.startsWith("supervision_")?ENDPOINT.replace(/medlife_care_guest_bridge$/,"medlife_care_guest_supervision_consent"):ENDPOINT,{method:"POST",headers:{"apikey":env.SUPABASE_PUBLISHABLE_KEY,"X-MedLife-Care-Bridge":env.CARE_BRIDGE_SECRET,"Content-Type":"application/json","Accept":"application/json","Cache-Control":"no-store"},body:JSON.stringify(direct?{p_action:v.action==="direct_rating_state"?"state":"submit",p_token:v.token,p_payload:v.payload}:{p_action:v.action,p_ref:v.reference??null,p_token:v.token??null,p_payload:v.payload}),redirect:"error",cache:"no-store"});
  if(!r.ok){diagnostic("database_rejected",r.status);const rejected=v.action==="submit"&&r.status===400&&await r.json().then(x=>x?.code==="22023").catch(()=>false);return json({error:rejected?"Invalid submission":"Request unavailable"},rejected?400:r.status===403?403:r.status===409?409:r.status===429?429:503);}
  const out=projection(v,await r.json());if(!out){diagnostic("response_projection",503);return json({error:"Invalid response"},503);}
  if(v.action==="status"&&env.CARE_GUEST_OPERATIONS!=="approved")return json({guest_open:false,intake_open:false,workspace_open:false,routes:[],consent_version:null,privacy_text:null,connection:"verified"});
  diagnostic("confirmed_response",200);return json(out);
 }catch{diagnostic("bridge_exception",503);return json({error:"Service unavailable"},503);}
}
export default {fetch(request,env){return dispatch(request,env);}};
