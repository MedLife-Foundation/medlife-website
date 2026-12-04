import test from "node:test";import assert from "node:assert/strict";import {handleGuest,parseRequest} from "../functions/lib/care-guest-gateway.mjs";import {dispatch} from "../workers/care-guest-bridge/worker.mjs";
const request=(data,origin="https://medlifesy.org",path="/api/care-guest")=>new Request("https://medlifesy.org"+path,{method:"POST",headers:{"origin":origin,"content-type":"application/json","CF-Connecting-IP":"192.0.2.1"},body:JSON.stringify(data)});
const closed={guest_open:false,intake_open:false,workspace_open:false,routes:[],consent_version:null,privacy_text:null};
const ref="40000000-0000-4000-8000-000000000001",token="a".repeat(64);
const internal=(v)=>new Request("https://care.internal/guest",{method:"POST",headers:{"X-Care-Client-IP":"192.0.2.1","Content-Type":"application/json"},body:JSON.stringify(v)});
const env={CARE_IP_LIMIT:{limit:async()=>({success:true})},CARE_REF_LIMIT:{limit:async()=>({success:true})},CARE_BRIDGE_SECRET:"c".repeat(64),SUPABASE_PUBLISHABLE_KEY:"test-public-key"};
test("missing bridge fails closed",async()=>{const r=await handleGuest(request({action:"status",payload:{}}),{},async()=>Response.json(closed));assert.equal((await r.json()).intake_open,false);assert.equal(r.headers.get("cache-control"),"no-store, private");});
test("wrong origin and query rejected",async()=>{assert.equal((await handleGuest(request({action:"status",payload:{}},"https://example.org"),{})).status,403);assert.equal((await handleGuest(request({action:"status",payload:{}},"https://medlifesy.org","/api/care-guest?token=secret"),{})).status,403);});
test("invalid token, excluded routes and unknown fields rejected",()=>{assert.equal(parseRequest({action:"read",reference:ref,token:"1234",payload:{}}),null);assert.equal(parseRequest({action:"questionnaire",payload:{routeId:"emergency"}}),null);assert.deepEqual(parseRequest({action:"questionnaire",payload:{routeId:"pediatrics"}}),{action:"questionnaire",payload:{routeId:"pediatrics"}});assert.equal(parseRequest({action:"status",payload:{},extra:true}),null);});
test("locked status makes real internal call without accepting clinical operations",async()=>{let called=0;const cfg={CARE_GUEST_API:{fetch:async r=>{called++;assert.equal(r.headers.get("X-Care-Client-IP"),"192.0.2.1");return dispatch(r,env,async(url,opts)=>{assert.ok(url.endsWith("/medlife_care_guest_bridge"));assert.equal(opts.headers["X-MedLife-Care-Bridge"],env.CARE_BRIDGE_SECRET);assert.deepEqual(JSON.parse(opts.body),{p_action:"status",p_ref:null,p_token:null,p_payload:{}});return Response.json(closed);});}}};const d=await(await handleGuest(request({action:"status",payload:{}}),cfg)).json();assert.equal(d.connection,"verified");assert.equal(d.intake_open,false);assert.equal((await handleGuest(request({action:"read",reference:ref,token,payload:{}}),cfg)).status,503);assert.equal(called,1);});
test("missing or exhausted rate limiter cannot call database",async()=>{for(const cfg of [{...env,CARE_IP_LIMIT:null},{...env,CARE_IP_LIMIT:{limit:async()=>({success:false})}}]){const r=await dispatch(internal({action:"status",payload:{}}),cfg,()=>{throw Error("unexpected database");});assert.ok([429,503].includes(r.status));}});
test("worker independently blocks clinical operations before release",async()=>{const r=await dispatch(internal({action:"read",reference:ref,token,payload:{}}),env,()=>{throw Error("unexpected database");});assert.equal(r.status,503);});
test("released worker checks reference throttle and strips extra read fields",async()=>{const cfg={...env,CARE_GUEST_OPERATIONS:"approved"};const blocked=await dispatch(internal({action:"read",reference:ref,token,payload:{}}),{...cfg,CARE_REF_LIMIT:{limit:async()=>({success:false})}},()=>{throw Error("unexpected database");});assert.equal(blocked.status,429);const r=await dispatch(internal({action:"read",reference:ref,token,payload:{}}),cfg,async()=>Response.json({reference:ref,status:"closed",messages:[{role:"provider",body:"Synthetic answer",created_at:"2026-12-01T00:00:00Z",extra:"not projected"}],identity:"not projected"}));const d=await r.json();assert.equal(d.identity,undefined);assert.equal(d.messages[0].extra,undefined);});
test("oversized request rejected",async()=>{assert.equal((await handleGuest(request({action:"status",payload:{x:"x".repeat(81000)}}),{})).status,400);});

test("public status fallback is real read-only connection and never opens guest intake",async()=>{let calls=0;const r=await handleGuest(request({action:"status",payload:{}}),{},async(url,opts)=>{calls++;assert.ok(url.endsWith("/medlife_care_public_status"));assert.equal(opts.body,"{}");return Response.json({intake_open:true,workspace_open:true,routes:[{id:"dentistry"}],privacy_text:"not forwarded"});});const d=await r.json();assert.equal(calls,1);assert.equal(d.connection,"status_only");assert.equal(d.intake_open,false);assert.equal(d.workspace_open,false);assert.deepEqual(d.routes,[]);assert.equal(d.privacy_text,null);});
test("failed public status lookup cannot open intake",async()=>{const d=await(await handleGuest(request({action:"status",payload:{}}),{},async()=>new Response("",{status:503}))).json();assert.equal(d.connection,"unavailable");assert.equal(d.intake_open,false);});

test("failed private connection falls back to read-only status without opening patient intake",async()=>{for(const upstream of [async()=>new Response("",{status:503}),async()=>{throw Error("offline");},async()=>Response.json({...closed,connection:"unavailable"})]){let calls=0;const cfg={CARE_GUEST_API:{fetch:upstream}};const lookup=async()=>{calls++;return Response.json({...closed,intake_open:true,workspace_open:true});};const r=await handleGuest(request({action:"status",payload:{}}),cfg,lookup);const d=await r.json();assert.equal(d.connection,"status_only");assert.equal(d.intake_open,false);assert.equal(d.workspace_open,false);assert.equal(calls,1);assert.equal((await handleGuest(request({action:"read",reference:ref,token,payload:{}}),cfg,lookup)).status,503);assert.equal(calls,1);}});
test("private rate limit is respected without public fallback",async()=>{const cfg={CARE_GUEST_API:{fetch:async()=>new Response("",{status:429})}};const r=await handleGuest(request({action:"status",payload:{}}),cfg,()=>{throw Error("unexpected public lookup");});assert.equal(r.status,429);});

test("missing or malformed edge IP permits only public readiness check",async()=>{for(const ip of [null,"invalid","192.0.2.1, 192.0.2.2"]){let calls=0;const cfg={CARE_GUEST_RELEASE:"approved",CARE_GUEST_API:{fetch:async()=>{throw Error("private bridge must not be invoked");}}};const lookup=async()=>{calls++;return Response.json(closed);};const status=request({action:"status",payload:{}});if(ip===null)status.headers.delete("CF-Connecting-IP");else status.headers.set("CF-Connecting-IP",ip);const d=await(await handleGuest(status,cfg,lookup)).json();assert.equal(d.connection,"status_only");assert.equal(d.intake_open,false);const read=request({action:"read",reference:ref,token,payload:{}});if(ip===null)read.headers.delete("CF-Connecting-IP");else read.headers.set("CF-Connecting-IP",ip);assert.equal((await handleGuest(read,cfg,lookup)).status,503);assert.equal(calls,1);}});


test("each independent release gate must permit public intake status",async()=>{
 const ready={guest_open:true,intake_open:true,workspace_open:true,routes:[{id:"dentistry",label:"Synthetic route",version:1}],consent_version:"test",privacy_text:"Synthetic notice ".repeat(10)};
 for(const siteOpen of [false,true])for(const workerOpen of [false,true]){
  const cfg={CARE_GUEST_RELEASE:siteOpen?"approved":"closed",CARE_GUEST_API:{fetch:r=>dispatch(r,{...env,CARE_GUEST_OPERATIONS:workerOpen?"approved":"closed"},async()=>Response.json(ready))}};
  const d=await(await handleGuest(request({action:"status",payload:{}}),cfg)).json();
  assert.equal(d.connection,"verified");assert.equal(d.intake_open,siteOpen&&workerOpen);assert.equal(d.workspace_open,siteOpen&&workerOpen);assert.equal(d.routes.length,siteOpen&&workerOpen?1:0);
  if(!siteOpen||!workerOpen)assert.equal(d.privacy_text,null);
 }
});


import {stageAttachment,MAX_BYTES} from "../workers/care-guest-bridge/attachment-staging.mjs";
const syntheticAttachmentId="40000000-0000-4000-8000-000000000002",syntheticCaseId="40000000-0000-4000-8000-000000000003";
const pdfBytes=new Uint8Array([37,80,68,70,45,49,46,55,10]);
function stagingInput(bytes=pdfBytes,patch={}){
 return {reference:ref,token,requestId:syntheticAttachmentId,mimeType:"application/pdf",size:bytes.length,body:new Response(bytes).body,...patch};
}
function stagingDeps(){
 const calls=[];return {calls,releaseApproved:true,scannerReady:true,
 reserve:async()=>{calls.push("reserve");return {id:syntheticAttachmentId,caseId:syntheticCaseId,state:"new"};},
 writeQuarantine:async({key,bytes,mimeType,upsert})=>{calls.push("write");assert.equal(key,syntheticCaseId+"/"+syntheticAttachmentId);assert.deepEqual(bytes,pdfBytes);assert.equal(mimeType,"application/pdf");assert.equal(upsert,false);},
 markUploaded:async({id,sha256})=>{assert.equal(id,syntheticAttachmentId);const expected=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",pdfBytes)),b=>b.toString(16).padStart(2,"0")).join("");assert.equal(sha256,expected);calls.push("pending");},
 rejectReservation:async()=>{calls.push("reject");}};
}
test("attachment stage fails closed when scanner or release is absent",async()=>{
 for(const patch of [{releaseApproved:false},{scannerReady:false},{reserve:null}]){
  const d=stagingDeps();assert.deepEqual(await stageAttachment(stagingInput(),{...d,...patch}),{ok:false,code:"unavailable"});assert.deepEqual(d.calls,[]);
 }
});
test("attachment staging validates credentials and declared limits before reservation",async()=>{
 for(const patch of [{token:"bad"},{size:MAX_BYTES+1},{size:0},{mimeType:"image/svg+xml"},{requestId:"bad"}]){
  const d=stagingDeps();assert.equal((await stageAttachment(stagingInput(pdfBytes,patch),d)).code,"invalid");assert.deepEqual(d.calls,[]);
 }
});
test("unauthorized attachment reservation cannot access private storage",async()=>{
 const d=stagingDeps();d.reserve=async()=>{throw Error("denied");};assert.equal((await stageAttachment(stagingInput(),d)).ok,false);assert.deepEqual(d.calls,[]);
});
test("valid upload writes only to private quarantine and remains pending scan",async()=>{
 const d=stagingDeps();assert.deepEqual(await stageAttachment(stagingInput(),d),{ok:true,id:syntheticAttachmentId,state:"pending_scan"});assert.deepEqual(d.calls,["reserve","write","pending"]);
});
test("invalid signature and mismatched body lengths never reach storage",async()=>{
 for(const input of [stagingInput(new Uint8Array([1,2,3])),stagingInput(pdfBytes,{size:2}),stagingInput(pdfBytes,{size:100})]){
  const d=stagingDeps();assert.equal((await stageAttachment(input,d)).code,"invalid");assert.deepEqual(d.calls,["reserve","reject"]);
 }
});
test("ambiguous write stays quarantined and cannot release quota or claim clean",async()=>{
 const d=stagingDeps();d.markUploaded=async()=>{throw Error("timeout");};assert.deepEqual(await stageAttachment(stagingInput(),d),{ok:false,code:"unconfirmed"});assert.deepEqual(d.calls,["reserve","write"]);
});
test("confirmed retry returns pending status without overwriting a file",async()=>{
 const d=stagingDeps();d.reserve=async()=>({id:syntheticAttachmentId,caseId:syntheticCaseId,state:"uploaded"});assert.deepEqual(await stageAttachment(stagingInput(),d),{ok:true,id:syntheticAttachmentId,state:"pending_scan"});assert.deepEqual(d.calls,[]);
});

import {readFileSync as readPortalSource} from "node:fs";
import {runInNewContext as runPortalScenario} from "node:vm";

test("patient questionnaire fallback preserves approved schema and security boundaries",async()=>{
 const source=readPortalSource(new URL("../medical-consultations-portal/portal.js",import.meta.url),"utf8");
 const validate=source.slice(source.indexOf("function validateQuestionFields("),source.indexOf("function showNotice("));
 const loader=source.slice(source.indexOf("async function readQuestionnaire("),source.indexOf("const allowedAttachmentTypes"));
 assert.ok(validate.includes("seen.has")&&loader.includes("async function loadRoute"));
 const route={id:"family_medicine",version:4,label:"Family medicine"};
 const form={routeId:route.id,version:4,schema:{fields:[{key:"complaint",label:"Complaint",required:true},{key:"duration",label:"Duration",required:false,type:"single",options:["short","long"]},{key:"detail",label:"Details",required:false,showIf:{key:"duration",equals:"long"}}]}};
 for(const scenario of ["normal","fallback","rate","deny","bad"]){
  const calls=[];let opened=false;
  const context={route,AbortController,setTimeout,clearTimeout,epoch:0,
   reset(){},activeTab(){},el(){},button(){},showRoutes(){},
   content:{append(){},replaceChildren(){}},renderIntake(){opened=true;},
   fetch:async(url,opts)=>{
    calls.push(opts.method);
    if(scenario==="fallback"&&opts.method==="GET")throw Error("network unavailable");
    if(scenario==="rate"||scenario==="deny")return {ok:false,status:scenario==="rate"?429:403};
    if(opts.method==="POST")assert.deepEqual(JSON.parse(opts.body),{action:"questionnaire",payload:{routeId:route.id}});
    return {ok:true,json:async()=>scenario==="bad"?{...form,version:1}:form};
   }};
  await runPortalScenario(validate+loader+"\nloadRoute(route);",context);
  assert.equal(opened,["normal","fallback"].includes(scenario),scenario);
  assert.deepEqual(calls,scenario==="fallback"?["GET","POST"]:["GET"],scenario);
 }
});

test("approved questionnaire snapshot opens instantly only for a verified exact live version",async()=>{
 const source=readPortalSource(new URL("../medical-consultations-portal/portal.js",import.meta.url),"utf8");
 const validate=source.slice(source.indexOf("function validateQuestionFields("),source.indexOf("function showNotice("));
 const loader=source.slice(source.indexOf("async function readQuestionnaire("),source.indexOf("const allowedAttachmentTypes"));
 const context={AbortController,setTimeout,clearTimeout,epoch:0,service:null,route:null,
  reset(){},activeTab(){},el(){},button(){},showRoutes(){},
  content:{append(){},replaceChildren(){}},renderIntake(){throw Error("Unexpected render");},
  fetch:async()=>{throw Error("Unexpected network");}};
 const snapshot=runPortalScenario(validate+loader+"\nObject.values(approvedQuestionnaireSnapshot);",context);
 assert.ok(snapshot.length>0&&snapshot.length<=40);
 for(const q of snapshot){
  assert.ok(runPortalScenario("validateQuestionFields(approvedQuestionnaireSnapshot["+JSON.stringify(q.routeId)+"].schema.fields)",context));
  const route={id:q.routeId,version:q.version,label:q.routeId};context.route=route;
  context.service={connection:"verified",intake_open:true,workspace_open:true,routes:[route]};
  let opened=false;context.renderIntake=()=>{opened=true;};
  let requests=0;context.fetch=async()=>{requests++;throw Error("Network unavailable");};
  await runPortalScenario("loadRoute(route);",context);
  assert.equal(opened,true,q.routeId);assert.equal(requests,0,q.routeId);
  context.route={...route,version:route.version+1};context.service.routes=[context.route];
  assert.equal(runPortalScenario("localQuestionnaire(route)",context),null);
  context.route=route;context.service.routes=[route];context.service.intake_open=false;
  assert.equal(runPortalScenario("localQuestionnaire(route)",context),null);
  context.service.intake_open=true;context.service.connection="unavailable";
  assert.equal(runPortalScenario("localQuestionnaire(route)",context),null);
 }
});

import {webcrypto as careTestCrypto} from "node:crypto";
import {TextEncoder as CareTestTextEncoder} from "node:util";
function recoveryScenario(api=async()=>{throw Error("Unexpected request");}){
 const source=readPortalSource(new URL("../medical-consultations-portal/portal.js",import.meta.url),"utf8");
 const block=source.slice(source.indexOf("const recoveryAlphabet="),source.indexOf("function addCopyRecovery("));
 assert.ok(block.includes("async function recoveryCredentials")&&block.includes("async function submitWithConfirmation"));
 return runPortalScenario(block+"\n({newRecoveryCode,normalizeRecoveryCode,formatRecoveryCode,recoveryCredentials,submitWithConfirmation,submissionNotice,shortTrackingCode,normalizeShortTrackingCode,recoveryFileText,readRecoveryFile,matchesSavedRecovery});",{crypto:careTestCrypto,TextEncoder:CareTestTextEncoder,labels:{queued:"queued",assigned:"assigned"},api,setTimeout:fn=>fn()});
}
test("compact recovery uses real Web Crypto, accepts formatting, and preserves legacy wire contract",async()=>{
 const h=recoveryScenario(),code=h.newRecoveryCode(),a=await h.recoveryCredentials(code),b=await h.recoveryCredentials(h.formatRecoveryCode(code).toLowerCase());
 assert.match(code,/^[0-9A-HJKMNP-TV-Z]{16}$/);
 assert.match(h.formatRecoveryCode(code),/^(?:[0-9A-HJKMNP-TV-Z]{4}-){3}[0-9A-HJKMNP-TV-Z]{4}$/);
 const oldCode='ABCDEFGHJKMNPQRSTVWXYZ0123';assert.equal(oldCode.length,26);
 const old=await h.recoveryCredentials(oldCode);assert.equal(old.token,(await h.recoveryCredentials(h.formatRecoveryCode(oldCode))).token);
 assert.match(a.reference,/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
 assert.match(a.token,/^[a-f0-9]{64}$/);
 assert.equal(a.reference,b.reference);assert.equal(a.token,b.token);
 assert.ok(parseRequest({action:"read",reference:a.reference,token:a.token,payload:{}}));
 assert.notEqual(a.token,(await h.recoveryCredentials(h.newRecoveryCode())).token);
 await assert.rejects(h.recoveryCredentials("123"));
});
test("lost submit response is confirmed before any repeat",async()=>{
 const credentials={reference:ref,token},payload={route:"family_medicine"},calls=[];
 const h=recoveryScenario(async(action,p,c)=>{calls.push(action);assert.equal(c,credentials);if(action==="submit"){assert.equal(p,payload);throw Error("connection lost");}return {reference:ref,status:"queued"};});
 assert.equal((await h.submitWithConfirmation(payload,credentials)).status,"queued");
 assert.deepEqual(calls,["submit","read"]);
});
test("one retry uses the same reference, token and body",async()=>{
 const credentials={reference:ref,token},payload={route:"family_medicine"},calls=[];
 const h=recoveryScenario(async(action,p,c)=>{calls.push(action);assert.equal(c,credentials);if(action==="submit")assert.equal(p,payload);if(calls.length<3)throw Error("connection lost");return {reference:ref,status:"queued"};});
 assert.equal((await h.submitWithConfirmation(payload,credentials)).status,"queued");
 assert.deepEqual(calls,["submit","read","submit"]);
});
test("rate limits and explicit access failures are never bypassed by retry",async()=>{
 for(const error of [Object.assign(Error("rate"),{httpStatus:429}),Object.assign(Error("deny"),{httpStatus:403}),Object.assign(Error("challenge"),{challenge:true})]){
  const calls=[];const h=recoveryScenario(async(action)=>{calls.push(action);throw error;});
  await assert.rejects(h.submitWithConfirmation({}, {reference:ref,token}));
  assert.deepEqual(calls,["submit"]);
 }
});

test("patient API calls preserve same-origin clearance without forwarding cookies through the gateway",async()=>{
 const source=readPortalSource(new URL("../medical-consultations-portal/portal.js",import.meta.url),"utf8");
 assert.equal((source.match(/credentials:"same-origin"/g)||[]).length,4);
 assert.equal((source.match(/credentials:"omit"/g)||[]).length,0);
 const req=request({action:"status",payload:{}});req.headers.set("Cookie","cf_clearance=synthetic-test");
 let called=false;
 const r=await handleGuest(req,{CARE_GUEST_API:{fetch:async upstream=>{called=true;assert.equal(upstream.headers.get("cookie"),null);return Response.json({...closed,connection:"verified"});}}});
 assert.equal(r.status,200);assert.equal(called,true);
});

test("tracking shows plain-language case status without claiming a completed specialist reply",()=>{
 const source=readPortalSource(new URL("../medical-consultations-portal/portal.js",import.meta.url),"utf8");
 const code=source.slice(source.indexOf("function patientStatus("),source.indexOf("function showTracking("));
 const patientStatus=runPortalScenario(code+"\npatientStatus", {});
 assert.equal(patientStatus("queued",false).title,"تم استلام طلبك");
 assert.match(patientStatus("queued",true).description,/قيد المتابعة/);
 assert.match(patientStatus("queued",true).description,/لا يوجد موعد مضمون/);
 assert.equal(patientStatus("answered",true).title,"تم الرد على استشارتك");
 assert.match(patientStatus("needs_info",true).description,/المعلومات المطلوبة/);
});
test("tracking prioritizes team messages and keeps optional controls and file safety information accessible",()=>{
 const source=readPortalSource(new URL("../medical-consultations-portal/portal.js",import.meta.url),"utf8");
 const tracking=source.slice(source.indexOf("function showTracking("),source.indexOf("newBtn.addEventListener"));
 assert.ok(tracking.indexOf("details.append(replies)")<tracking.indexOf("mountTrackingAttachments(files"));
 assert.match(tracking,/el\("details",undefined,"tracking-fold tracking-options"\)/);
 assert.match(tracking,/mountComplaint\(options/);
 assert.match(tracking,/action\("withdraw_whatsapp"\)/);
 assert.match(tracking,/latest\.body/);
 const attachments=source.slice(source.indexOf("function mountTrackingAttachments("),source.indexOf("function renderPrivacyNotice("));
 assert.match(attachments,/unscanned:"تم الاستلام"/);
 assert.match(attachments,/بعض الملفات لم تخضع لفحص مضاد الفيروسات بعد/);
 assert.match(attachments,/attachmentPicker\(true\)/);
});

test("friendly tracking number is a label, never a substitute for a private key",async()=>{
 const h=recoveryScenario(),code=h.newRecoveryCode(),credentials=await h.recoveryCredentials(code),short=h.shortTrackingCode(credentials.reference);
 assert.match(short,/^ML-\d{4}-\d{4}$/);
 assert.equal(h.shortTrackingCode(credentials.reference),short);
 assert.equal(h.normalizeShortTrackingCode("ml 4829 7153"),"ML-4829-7153");
 assert.equal(h.normalizeShortTrackingCode("٤٨٢٩٧١٥٣"),"ML-4829-7153");
 await assert.rejects(h.recoveryCredentials(short));
 const file=h.recoveryFileText(code);
 assert.ok(h.matchesSavedRecovery(file,code));
 assert.equal(h.readRecoveryFile(file),h.formatRecoveryCode(code));
 assert.equal(h.matchesSavedRecovery(h.recoveryFileText("ABCDEFGHJKMNPQRSTVWXYZ0123"),code),false);
 assert.throws(()=>h.matchesSavedRecovery("not a card",code));
});
test("save verification requires matching file contents and avoids browser persistence",()=>{
 const source=readPortalSource(new URL("../medical-consultations-portal/portal.js",import.meta.url),"utf8");
 const receipt=source.slice(source.indexOf("function addCopyRecovery("),source.indexOf("let checkingService="));
 assert.match(receipt,/matchesSavedRecovery\(await file.text\(\),code\)/);
 assert.match(receipt,/verified.dataset.kind="success"/);
 assert.doesNotMatch(receipt,/localStorage|sessionStorage/);
 const tracking=source.slice(source.indexOf("function showTracking("),source.indexOf("newBtn.addEventListener"));
 assert.doesNotMatch(tracking,/shortNumber|reference\.input|secret\.input|tracking-legacy/);
 assert.match(tracking,/recovery\.input\.value=code;/);
 assert.match(tracking,/جارٍ فتح الاستشارة\.\.\.";open\.click\(\)/);
 assert.match(tracking,/const c=await recoveryCredentials\(recovery\.input\.value\)/);
 assert.match(tracking,/هذا رقم مختصر للتعريف بالاستشارة/);
 assert.equal((tracking.match(/=field\("رمز المتابعة الكامل"/g)||[]).length,1);
});
