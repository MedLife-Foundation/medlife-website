// Server-side attachment staging. Not an HTTP endpoint; no production storage credentials.
// A trusted adapter must authorize the guest reference/token against the case, reserve
// an upload atomically (including quotas), and supply a private quarantine writer.
// Nothing here declares a file clean or grants a download URL.
export const MAX_BYTES=10*1024*1024;
export const TYPES=Object.freeze(["image/jpeg","image/png","image/webp","application/pdf"]);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const secret=/^[0-9a-f]{64}$/;
const has=(b,a,o=0)=>b.length>=o+a.length&&a.every((x,i)=>b[o+i]===x);
export function signatureMatches(type,b){
 if(!(b instanceof Uint8Array))return false;
 switch(type){
  case "image/jpeg":return has(b,[255,216,255]);
  case "image/png":return has(b,[137,80,78,71,13,10,26,10]);
  case "image/webp":return has(b,[82,73,70,70])&&has(b,[87,69,66,80],8);
  case "application/pdf":return has(b,[37,80,68,70,45]);
  default:return false;
 }
}
async function readExact(body,size){
 if(typeof body?.getReader!=="function")throw Error("invalid body");
 const r=body.getReader(),bytes=new Uint8Array(size);let n=0;
 try{
  for(;;){const {done,value}=await r.read();if(done)break;
   if(!(value instanceof Uint8Array)||value.byteLength>size-n){await r.cancel().catch(()=>{});throw Error("invalid size");}
   bytes.set(value,n);n+=value.byteLength;
  }
  if(n!==size)throw Error("invalid size");
  return bytes;
 }finally{r.releaseLock();}
}
const fail=(code)=>({ok:false,code});
export async function stageAttachment(input,deps){
 // Independently approved release and provisioned scanner pipeline required.
 if(deps?.releaseApproved!==true||deps?.scannerReady!==true||
 !["reserve","writeQuarantine","markUploaded","rejectReservation"].every(k=>typeof deps[k]==="function"))return fail("unavailable");
 if(!input||typeof input.reference!=="string"||!uuid.test(input.reference)||typeof input.token!=="string"||!secret.test(input.token)||
 typeof input.requestId!=="string"||!uuid.test(input.requestId)||!TYPES.includes(input.mimeType)||
 !Number.isSafeInteger(input.size)||input.size<1||input.size>MAX_BYTES)return fail("invalid");
 // The reservation must verify the guest, current case state, active release,
 // and atomic per-case count/bytes quotas. The client cannot supply object keys.
 let reservation;try{reservation=await deps.reserve({reference:input.reference,token:input.token,requestId:input.requestId,mimeType:input.mimeType,size:input.size});}catch{return fail("unavailable");}
 if(!reservation||!uuid.test(reservation.id??"")||!uuid.test(reservation.caseId??""))return fail("unavailable");
 if(reservation.state==="uploaded")return {ok:true,id:reservation.id,state:"pending_scan"};
 if(reservation.state!=="new")return fail("unavailable");
 const key=reservation.caseId+"/"+reservation.id;
 let bytes;
 try{
  bytes=await readExact(input.body,input.size);
  if(!signatureMatches(input.mimeType,bytes))throw Error("invalid signature");
 }catch{
  try{await deps.rejectReservation({id:reservation.id,reason:"invalid_file"});}catch{}
  return fail("invalid");
 }
 try{
  // The adapter must use private storage, no upsert, no original name, no public URL.
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
  const sha256=Array.from(digest,b=>b.toString(16).padStart(2,"0")).join("");
  await deps.writeQuarantine({key,bytes,mimeType:input.mimeType,upsert:false});
  await deps.markUploaded({id:reservation.id,sha256});
  return {ok:true,id:reservation.id,state:"pending_scan"};
 }catch{
  // A timeout may have written the object. Leave it inaccessible and reserved for
  // reconciliation; never mark it rejected/clean or release quota on ambiguous writes.
  return fail("unconfirmed");
 }finally{bytes?.fill(0);}
}
