import {handleGuest} from "../lib/care-guest-gateway.mjs";
const allowedOrigins=new Set(["https://medlifesy.org","https://www.medlifesy.org"]);
export function onRequest({request,env}){
 // GET is public readiness only. Never accept an operation, token or case ID from the URL.
 // This avoids the browser-specific Origin behavior of same-origin POST readiness requests.
 if(request.method==="GET"){
  const url=new URL(request.url);
  if(!allowedOrigins.has(url.origin)||url.pathname!=="/api/care-guest"||url.search)return new Response(null,{status:403,headers:{"Cache-Control":"no-store"}});
  const headers=new Headers({"Origin":url.origin,"Content-Type":"application/json"});
  const ip=request.headers.get("CF-Connecting-IP");
  if(ip)headers.set("CF-Connecting-IP",ip);
  return handleGuest(new Request(url.href,{method:"POST",headers,body:'{"action":"status","payload":{}}'}),env);
 }
 return handleGuest(request,env);
}
