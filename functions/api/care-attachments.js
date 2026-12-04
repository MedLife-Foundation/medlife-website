import {readDeviceCredentials} from "../lib/care-device-session.mjs";
// Same-origin medical attachments. Never forward cookies, URLs, filenames or arbitrary headers.
const origins=new Set(["https://medlifesy.org","https://www.medlifesy.org"]);
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const token=/^[0-9a-f]{64}$/;
const types=new Set(["image/jpeg","image/png","image/webp"]);
const max=10*1024*1024;
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow"}});
export async function onRequest({request,env}){
 const url=new URL(request.url),ip=request.headers.get("CF-Connecting-IP");
 // Public GET is readiness only. No reference, token, file, or patient data accepted from the URL.
 const readiness=request.method==="GET",op=readiness?"status":request.headers.get("X-Care-Operation");
 if(url.pathname!=="/api/care-attachments"||url.search||!origins.has(url.origin)||(!readiness&&(request.method!=="POST"||request.headers.get("Origin")!==url.origin))||!["status","list","upload"].includes(op))return json({error:"Unavailable"},403);
 if(!ip||ip.length>45||!/^[0-9a-f:.]+$/i.test(ip)||env.CARE_GUEST_RELEASE!=="approved"||typeof env.CARE_GUEST_API?.fetch!=="function")return op==="status"?json({available:false}):json({error:"Unavailable"},503);
 const h={"X-Care-Operation":op,"X-Care-Client-IP":ip};
 if(op!=="status"){
  let r=request.headers.get("X-Care-Reference"),t=request.headers.get("X-Care-Token");
  const short=request.headers.get("X-Care-Device-Code");
  if(short!==null){if(r!==null||t!==null)return json({error:"Invalid request"},400);const credentials=readDeviceCredentials(request,short);if(!credentials)return json({error:"Request unavailable"},403);r=credentials.reference;t=credentials.token;}
  if(!r||!uuid.test(r)||!t||!token.test(t))return json({error:"Invalid request"},400);
  h["X-Care-Reference"]=r;h["X-Care-Token"]=t;
 }
 if(op==="upload"){
  const id=request.headers.get("X-Care-Request"),type=request.headers.get("Content-Type"),raw=request.headers.get("X-Care-Size"),size=Number(raw);
  if(!id||!uuid.test(id)||!types.has(type)||!raw||!Number.isSafeInteger(size)||size<1||size>max||!request.body)return json({error:"Invalid file"},400);
  h["X-Care-Request"]=id;h["X-Care-Size"]=String(size);h["Content-Type"]=type;
 }
 try{
  const upstream=await env.CARE_GUEST_API.fetch(new Request("https://care.internal/attachments",{method:"POST",headers:h,body:op==="upload"?request.body:undefined}));
  if(!upstream.ok)return json(op==="status"?{available:false,error:"Request unavailable"}:{error:"Request unavailable"},[400,403,409,429,503].includes(upstream.status)?upstream.status:503);
  const result=await upstream.json();return json(result);
 }catch{return json(op==="status"?{available:false,error:"Unavailable"}:{error:"Unavailable"},503);}
}
