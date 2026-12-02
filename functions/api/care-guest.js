import {handleGuest} from "../lib/care-guest-gateway.mjs";
const allowedOrigins=new Set(["https://medlifesy.org","https://www.medlifesy.org"]);
export function onRequest({request,env}){
 // GET is exclusively public readiness and approved questionnaire reads.
 // Never accept case IDs, tokens, answers or mutations in a URL.
 if(request.method==="GET"){
  const url=new URL(request.url);
  const deny=()=>new Response(null,{status:403,headers:{"Cache-Control":"no-store"}});
  if(!allowedOrigins.has(url.origin)||url.pathname!=="/api/care-guest")return deny();
  let payload={action:"status",payload:{}};
  if(url.search){
   const entries=[...url.searchParams.entries()];
   if(entries.length!==1||entries[0][0]!=="route"||!/^[a-z][a-z0-9_]{0,63}$/.test(entries[0][1])||entries[0][1]==="emergency")return deny();
   payload={action:"questionnaire",payload:{routeId:entries[0][1]}};
  }
  const headers=new Headers({"Origin":url.origin,"Content-Type":"application/json"});
  const ip=request.headers.get("CF-Connecting-IP");
  if(ip)headers.set("CF-Connecting-IP",ip);
  url.search="";
  return handleGuest(new Request(url.href,{method:"POST",headers,body:JSON.stringify(payload)}),env);
 }
 return handleGuest(request,env);
}
