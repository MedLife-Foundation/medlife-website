import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRequest as pages,handleGuest} from '../functions/lib/care-guest-gateway.mjs';
import {parseRequest as worker} from '../workers/care-guest-bridge/care-guest-gateway.mjs';
import {dispatch} from '../workers/care-guest-bridge/worker.mjs';
const reference='50000000-0000-4000-8000-000000000001',token='a'.repeat(64),offerToken='b'.repeat(64);
const consent={accepted:true,version:'intake-supervision-v1',offerToken};
const submit=p=>({action:'submit',reference,token,payload:{routeId:'gynecology',...p}});
for(const [name,parse] of [['Pages',pages],['Worker',worker]]){
 test(name+' accepts explicit opt-in and ordinary opt-out',()=>{
  assert(parse(submit({})));assert(parse(submit({supervisionConsent:consent})));
  for(const x of [null,false,{}, {...consent,accepted:false},{...consent,accepted:'true'},{...consent,version:'supervision-v1'},{...consent,offerToken:'x'},{...consent,actorId:reference}])assert.equal(parse(submit({supervisionConsent:x})),null);
  assert.equal(parse(submit({routeId:'pediatrics',supervisionConsent:consent})),null);
 });
}
const limit={limit:async()=>({success:true})};
const env={CARE_IP_LIMIT:limit,CARE_REF_LIMIT:limit,CARE_BRIDGE_SECRET:'c'.repeat(64),SUPABASE_PUBLISHABLE_KEY:'synthetic',CARE_GUEST_OPERATIONS:'approved'};
const request=v=>new Request('https://care.internal/guest',{method:'POST',headers:{'X-Care-Client-IP':'127.0.0.1','Content-Type':'application/json'},body:JSON.stringify(v)});
test('worker release is closed for opt-in, ordinary submission still works',async()=>{
 let calls=0;
 const fake=async()=>{calls++;return Response.json({reference,status:'queued'});};
 assert.equal((await dispatch(request(submit({supervisionConsent:consent})),env,fake)).status,503);
 assert.equal(calls,0);
 assert.equal((await dispatch(request(submit({})),env,fake)).status,200);
 assert.equal(calls,1);
 assert.equal((await dispatch(request(submit({supervisionConsent:consent})),{...env,CARE_SUPERVISION_CONSENT_RELEASE:'approved'},fake)).status,200);
 assert.equal(calls,2);
});
test('questionnaire projects only expected consent offer fields',async()=>{
 const offer={version:consent.version,supervisorName:'Synthetic supervisor',notice:'Explicit optional supervision notice. '.repeat(3),offerToken,unexpected:'never forwarded'};
 const v={action:'questionnaire',payload:{routeId:'gynecology'}};
 const fake=async()=>Response.json({routeId:'gynecology',version:1,schema:{fields:[{key:'complaint',label:'Synthetic complaint',required:true}]},supervisionOffer:offer});
 const r=await dispatch(request(v),{...env,CARE_SUPERVISION_CONSENT_RELEASE:'approved'},fake);
 assert.equal(r.status,200);const d=await r.json();
 assert.deepEqual(d.supervisionOffer,{version:offer.version,supervisorName:offer.supervisorName,notice:offer.notice,offerToken});
});
test('Pages rejects consent opt-in while release disabled before forwarding',async()=>{
 const r=await handleGuest(new Request('https://medlifesy.org/api/care-guest',{method:'POST',headers:{origin:'https://medlifesy.org','content-type':'application/json','CF-Connecting-IP':'127.0.0.1'},body:JSON.stringify(submit({supervisionConsent:consent}))}),{CARE_GUEST_RELEASE:'approved',CARE_GUEST_API:{fetch:()=>{throw Error('must not forward');}}});
 assert.equal(r.status,503);
});