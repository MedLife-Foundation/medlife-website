import test from "node:test";import assert from "node:assert/strict";import {handleGuest,parseRequest} from "../functions/lib/care-guest-gateway.mjs";import {dispatch} from "../workers/care-guest-bridge/worker.mjs";
const request=(data,origin="https://medlifesy.org",path="/api/care-guest")=>new Request("https://medlifesy.org"+path,{method:"POST",headers:{"origin":origin,"content-type":"application/json","CF-Connecting-IP":"192.0.2.1"},body:JSON.stringify(data)});
const closed={guest_open:false,intake_open:false,workspace_open:false,routes:[],consent_version:null,privacy_text:null};
const ref="40000000-0000-4000-8000-000000000001",token="a".repeat(64);
const internal=(v)=>new Request("https://care.internal/guest",{method:"POST",headers:{"X-Care-Client-IP":"192.0.2.1","Content-Type":"application/json"},body:JSON.stringify(v)});
const env={CARE_IP_LIMIT:{limit:async()=>({success:true})},CARE_REF_LIMIT:{limit:async()=>({success:true})},CARE_BRIDGE_SECRET:"c".repeat(64),SUPABASE_PUBLISHABLE_KEY:"test-public-key"};
test("missing bridge fails closed",async()=>{const r=await handleGuest(request({action:"status",payload:{}}),{},async()=>Response.json(closed));assert.equal((await r.json()).intake_open,false);assert.equal(r.headers.get("cache-control"),"no-store, private");});
test("wrong origin and query rejected",async()=>{assert.equal((await handleGuest(request({action:"status",payload:{}},"https://example.org"),{})).status,403);assert.equal((await handleGuest(request({action:"status",payload:{}},"https://medlifesy.org","/api/care-guest?token=secret"),{})).status,403);});
test("invalid token and unknown fields rejected; emergency questionnaire routed to server",()=>{assert.equal(parseRequest({action:"read",reference:ref,token:"1234",payload:{}}),null);assert.deepEqual(parseRequest({action:"questionnaire",payload:{routeId:"emergency"}}),{action:"questionnaire",payload:{routeId:"emergency"}});assert.deepEqual(parseRequest({action:"questionnaire",payload:{routeId:"pediatrics"}}),{action:"questionnaire",payload:{routeId:"pediatrics"}});assert.equal(parseRequest({action:"status",payload:{},extra:true}),null);});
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
  const context={CARE_SUPERVISION_CONSENT_RELEASED:false,route,AbortController,setTimeout,clearTimeout,epoch:0,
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
 const context={CARE_SUPERVISION_CONSENT_RELEASED:false,AbortController,setTimeout,clearTimeout,epoch:0,service:null,route:null,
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
 return runPortalScenario(block+"\n({newRecoveryCode,normalizeRecoveryCode,formatRecoveryCode,recoveryCredentials,submitWithConfirmation,submissionNotice,parseDeviceCode,deviceCodeFromReference,formatDeviceCode,rememberDevice});",{crypto:careTestCrypto,TextEncoder:CareTestTextEncoder,labels:{queued:"queued",assigned:"assigned"},api,setTimeout:fn=>fn()});
}
test("compact recovery uses real Web Crypto, accepts formatting, and preserves legacy wire contract",async()=>{
 const h=recoveryScenario(),code=h.newRecoveryCode(),a=await h.recoveryCredentials(code),b=await h.recoveryCredentials(h.formatRecoveryCode(code).toLowerCase());
 assert.match(code,/^[0-9]{20}$/);
 assert.match(h.formatRecoveryCode(code),/^(?:[0-9]{4}-){4}[0-9]{4}$/);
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
 const complaint=source.slice(source.indexOf("function mountLostNumberRequest("),source.indexOf("function lostRecoveryPanel("));
 assert.match(complaint,/fetch\(complaintPortalUrl,/);
 assert.match(complaint,/credentials:"omit"/);
 assert.match(complaint,/referrerPolicy:"no-referrer"/);
 assert.equal((source.replace(complaint,"").match(/credentials:"omit"/g)||[]).length,0);
 assert.match(source,/const complaintPortalUrl="https:\/\/ftvjakwogxdlxxbpfydf\.supabase\.co\/functions\/v1\/complaint-portal"/);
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
test("tracking displays the conversation and keeps optional controls and file safety information accessible",()=>{
 const source=readPortalSource(new URL("../medical-consultations-portal/portal.js",import.meta.url),"utf8");
 const tracking=source.slice(source.indexOf("function showTracking("),source.indexOf("newBtn.addEventListener"));
 assert.ok(tracking.indexOf("details.append(replies)")<tracking.indexOf("mountTrackingAttachments(files"));
 assert.match(tracking,/el\("details",undefined,"tracking-fold tracking-options"\)/);
 assert.match(tracking,/mountComplaint\(options/);
 assert.match(tracking,/action\("withdraw_whatsapp"\)/);
 assert.match(tracking,/for\(const entry of entries\)/);
 assert.match(tracking,/entries\.sort\(/);
 assert.match(tracking,/Date\.parse\(f\.stored_at\|\|f\.created_at\)/);
 assert.match(tracking,/chat-day-divider/);
 assert.match(tracking,/chat-file-bubble/);
 assert.match(tracking,/renderTimeline\(items\)/);
 assert.match(tracking,/attach\.replaceChildren\(chatIcon\("attach"\)\)/);
 assert.match(tracking,/take\.replaceChildren\(chatIcon\("camera"\)\)/);
 assert.match(tracking,/send\.replaceChildren\(chatIcon\("send"\),el\("span","إرسال","chat-send-label"\)\)/);
 assert.match(tracking,/canReply\?"اكتب ردك هنا":"إرفاق صور طبية"/);
 assert.doesNotMatch(tracking,/chat-attachment-history-row/);
 assert.match(tracking,/box\.dataset\.role=m\.role/);
 assert.match(tracking,/el\("p",visibleMedicalBody\(m\)\)/);
 assert.match(tracking,/d\.ratingAvailable===true&&d\.status==="closed"/);
 assert.doesNotMatch(tracking,/latest\.body/);
 const attachments=source.slice(source.indexOf("function mountTrackingAttachments("),source.indexOf("function renderPrivacyNotice("));
 assert.match(attachments,/unscanned:"تم الاستلام"/);
 assert.match(attachments,/بعض الملفات لم تخضع لفحص مضاد الفيروسات بعد/);
 assert.match(attachments,/attachmentPicker\(true\)/);
});

test("one numeric tracking credential opens the same case in all accepted formats",async()=>{
 const h=recoveryScenario(),code="01234567890123456789",credentials=await h.recoveryCredentials(code);
 for(const input of [h.formatRecoveryCode(code),"ML-"+h.formatRecoveryCode(code),code.replace(/[0-9]/g,n=>String.fromCharCode(0x660+Number(n))),code.replace(/[0-9]/g,n=>String.fromCharCode(0x6f0+Number(n)))]){
  assert.equal((await h.recoveryCredentials(input)).token,credentials.token);
  assert.equal((await h.recoveryCredentials(input)).reference,credentials.reference);
 }
 await assert.rejects(h.recoveryCredentials("ML-4829-7153"));
 await assert.rejects(h.recoveryCredentials("1234567890123456789"));
 const prior="ABCD1234EFGH5678";
 assert.equal((await h.recoveryCredentials(prior)).token,(await h.recoveryCredentials(h.formatRecoveryCode(prior))).token);
 const samples=new Set(Array.from({length:128},()=>h.newRecoveryCode()));
 assert.equal(samples.size,128);for(const sample of samples)assert.match(sample,/^[0-9]{20}$/);
});
test("numeric tracking UI keeps one input and supports private backup card",()=>{
 const source=readPortalSource(new URL("../medical-consultations-portal/portal.js",import.meta.url),"utf8");
 const receipt=source.slice(source.indexOf("function addCopyRecovery("),source.indexOf("let checkingService="));
 assert.match(receipt,/writeText\(value\)/);
 assert.doesNotMatch(receipt,/verifyFile|Blob|localStorage|sessionStorage|shortTrackingCode/);
 const tracking=source.slice(source.indexOf("function showTracking("),source.indexOf("newBtn.addEventListener"));
 assert.doesNotMatch(tracking,/shortNumber|reference\.input|secret\.input|tracking-legacy|fileInput|readRecoveryFile/);
 assert.match(tracking,/short\?\{deviceCode:short\}:await recoveryCredentials\(recovery\.input\.value\)/);
 assert.match(tracking,/inputMode="numeric"/);
 assert.match(tracking,/field\("رقم المتابعة","text",40\)/);
 assert.doesNotMatch(tracking,/field\("رقم المتابعة","password"/);
 assert.equal((tracking.match(/=field\("رقم المتابعة"/g)||[]).length,1);
});

import {deviceCodeFromReference as serverDeviceCode,readDeviceCredentials,deviceCookie} from "../functions/lib/care-device-session.mjs";
import {onRequest as attachmentGateway} from "../functions/api/care-attachments.js";
function deviceFixture(){
 const calls=[],cfg={CARE_GUEST_RELEASE:"approved",CARE_GUEST_API:{fetch:async r=>{
  assert.equal(r.headers.get("Cookie"),null);
  if(new URL(r.url).pathname==="/attachments"){
   calls.push({action:"attachment",reference:r.headers.get("X-Care-Reference"),token:r.headers.get("X-Care-Token")});
   return r.headers.get("X-Care-Reference")===ref&&r.headers.get("X-Care-Token")===token?Response.json({files:[]}):Response.json({}, {status:403});
  }
  const data=await r.json();calls.push(data);
  return data.reference===ref&&data.token===token?Response.json(data.action==="read"?{reference:ref,status:"queued",messages:[]}:{ok:true}):Response.json({}, {status:403});
 }}};
 const send=(data,cookie="",origin="https://medlifesy.org")=>{const r=request(data,origin);if(cookie)r.headers.set("Cookie",cookie);return handleGuest(r,cfg);};
 return {cfg,calls,send};
}
test("remember device requires authenticated read, safe cookie and successful readback; short number alone is denied",async()=>{
 const {send,calls}=deviceFixture(),short=serverDeviceCode(ref);
 let r=await send({action:"read",deviceCode:short,payload:{}});assert.equal(r.status,403);assert.equal(calls.length,0);
 r=await send({action:"remember_device",reference:ref,token:"b".repeat(64),payload:{}});assert.equal(r.status,403);assert.equal(r.headers.get("Set-Cookie"),null);
 r=await send({action:"remember_device",reference:ref,token,payload:{}});assert.equal(r.status,200);
 const cookie=r.headers.get("Set-Cookie");assert.match(cookie,/^__Host-mlcare-\d{8}=/);for(const attribute of ["Path=/","Secure","HttpOnly","SameSite=Strict","Max-Age=1209600"])assert.ok(cookie.includes(attribute));
 assert.doesNotMatch(cookie,/Domain=/i);const payload=await r.json();assert.deepEqual(payload,{ok:true,deviceCode:short,reference:ref});
 const jar=cookie.split(";")[0];
 r=await send({action:"verify_device",deviceCode:short,payload:{}},jar);assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true,deviceCode:short,reference:ref});assert.equal(r.headers.get("Set-Cookie"),null);
 r=await send({action:"read",deviceCode:short,payload:{}},jar);assert.equal(r.status,200);assert.equal((await r.json()).reference,ref);
 r=await send({action:"reply",deviceCode:short,payload:{body:"test clarification"}},jar);assert.equal(r.status,200);assert.deepEqual(calls.at(-1),{action:"reply",payload:{body:"test clarification"},reference:ref,token});
 r=await send({action:"read",deviceCode:short,payload:{}},jar,"https://other.example");assert.equal(r.status,403);
 r=await send({action:"forget_device",deviceCode:short,payload:{}},jar);assert.equal(r.status,200);assert.match(r.headers.get("Set-Cookie"),/Max-Age=0/);
 r=await send({action:"read",deviceCode:short,payload:{}});assert.equal(r.status,403);
});
test("malformed, mixed, duplicate or mismatched cookies fail closed; no short-number lookup exists",async()=>{
 const {send,calls}=deviceFixture(),short=serverDeviceCode(ref),jar=deviceCookie(short,{reference:ref,token}).split(";")[0];
 for(const cookie of ["",jar+"; "+jar,jar.replace(token,"bad"),jar.replace(ref,"50000000-0000-4000-8000-000000000001")]){
  const r=await send({action:"read",deviceCode:short,payload:{}},cookie);assert.equal(r.status,403);
 }
 assert.equal(calls.length,0);
 assert.equal((await send({action:"read",reference:ref,token,deviceCode:short,payload:{}},jar)).status,400);
 assert.equal((await send({action:"submit",deviceCode:short,payload:{routeId:"family_medicine"}},jar)).status,400);
 const bad=jar.replace(token,"b".repeat(64));assert.equal((await send({action:"read",deviceCode:short,payload:{}},bad)).status,403);
 const other=(parseInt(ref.slice(0,8),16)+100000000).toString(16).padStart(8,"0")+ref.slice(8);
 assert.equal(serverDeviceCode(other),short);
 assert.equal((await send({action:"remember_device",reference:other,token,payload:{}},jar)).status,409);
});
test("remembered-device attachments keep original bridge authorization",async()=>{
 const {cfg,calls}=deviceFixture(),short=serverDeviceCode(ref),jar=deviceCookie(short,{reference:ref,token}).split(";")[0];
 const send=async(cookie,extra={})=>attachmentGateway({env:cfg,request:new Request("https://medlifesy.org/api/care-attachments",{method:"POST",headers:{Origin:"https://medlifesy.org","CF-Connecting-IP":"192.0.2.1","X-Care-Operation":"list","X-Care-Device-Code":short,Cookie:cookie,...extra}})});
 assert.equal((await send("")).status,403);assert.equal(calls.length,0);
 assert.equal((await send(jar,{"X-Care-Reference":ref})).status,400);
 assert.equal((await send(jar)).status,200);assert.deepEqual(calls[0],{action:"attachment",reference:ref,token});
});
test("patient client verifies cookie before offering shortened access",async()=>{
 const short=serverDeviceCode(ref),calls=[],h=recoveryScenario(async(action,p,c)=>{calls.push(action);return {ok:true,deviceCode:short,reference:ref};});
 assert.equal(h.parseDeviceCode("ML-4829-7153"),"48297153");
 assert.equal(h.parseDeviceCode("٤٨٢٩٧١٥٣"),"48297153");
 assert.equal(h.deviceCodeFromReference(ref),short);assert.equal(await h.rememberDevice({reference:ref,token}),short);assert.deepEqual(calls,["remember_device","confirm_device_cookie"]);
 const fail=recoveryScenario(async(action)=>action==="remember_device"?{ok:true,deviceCode:short,reference:ref}:{ok:false});
 await assert.rejects(fail.rememberDevice({reference:ref,token}));
});

test("remember-device receipt mounts real consent element and can enable, activate, forget and re-enable",async()=>{
 const source=readPortalSource(new URL("../medical-consultations-portal/portal.js",import.meta.url),"utf8");
 class Element{
  constructor(tag,text,cls){this.tag=tag;this.textContent=text??"";this.className=cls??"";this.children=[];this.listeners={};this.isConnected=true;this.checked=false;this.disabled=false;}
  append(...children){assert.ok(children.every(x=>x instanceof Element),"non-DOM object appended");this.children.push(...children);}
  replaceChildren(...children){this.children=[];this.append(...children);}
  setAttribute(){}
  addEventListener(name,fn){this.listeners[name]=fn;}
 }
 const el=(tag,value,cls)=>new Element(tag,value,cls);
 const button=(label,handler,cls)=>{const b=el("button",label,cls);b.click=async()=>{if(!b.disabled)await handler();};return b;};
 const helper=source.slice(source.indexOf("function check("),source.indexOf("function questionField("));
 const receipt=source.slice(source.indexOf("function addCopyRecovery("),source.indexOf("let checkingService="));
 const format=source.slice(source.indexOf("function formatDeviceCode("),source.indexOf("async function rememberDevice("));
 const find=(root,pred)=>pred(root)?root:root.children.map(c=>find(c,pred)).find(Boolean);
 const container=el("div"),creds={reference:ref,token};
 const run=runPortalScenario(helper+format+receipt+"\naddCopyRecovery(container,code,creds);",{el,button,container,code:"01234567890123456789",creds,formatRecoveryCode:x=>x,rememberDevice:async()=>"48297153",api:async()=>({ok:true})});
 const checkbox=find(container,x=>x.tag==="input"&&x.type==="checkbox"),activate=find(container,x=>x.tag==="button"&&x.textContent==="حفظ الاستشارة وتفعيل الرقم المختصر");
 assert.ok(checkbox&&activate);assert.equal(activate.disabled,true);
 checkbox.checked=true;checkbox.listeners.change();assert.equal(activate.disabled,false);
 await activate.click();assert.ok(find(container,x=>x.tag==="code"&&x.textContent==="ML-4829-7153"));
 const forget=find(container,x=>x.tag==="button"&&x.textContent==="إلغاء تذكّر هذا الجهاز");assert.ok(forget);await forget.click();
 assert.ok(find(container,x=>x===checkbox));assert.equal(activate.disabled,true);checkbox.checked=true;checkbox.listeners.change();assert.equal(activate.disabled,false);
 await activate.click();assert.ok(find(container,x=>x.tag==="code"&&x.textContent==="ML-4829-7153"));
});

import {parseRequest as parseWorkerRequest} from "../workers/care-guest-bridge/care-guest-gateway.mjs";
test("emergency submission independently enforces red flag and follow-up mode in both gateways",()=>{const no="لا توجد أي من هذه العلامات",yes="توجد علامة واحدة أو أكثر",unsure="لست متأكداً";for(const parse of [parseRequest,parseWorkerRequest])for(const answer of [no,yes,unsure,"",undefined,"invalid"])for(const mode of ["no","followup_after_seeking_care","unknown"]){const payload={routeId:"emergency",urgent:mode,answers:{emergency_red_flags:answer}};const expected=mode==="no"?answer===no:mode==="followup_after_seeking_care"&&[no,yes,unsure].includes(answer);assert.equal(!!parse({action:"submit",reference:"10000000-0000-4000-8000-000000000001",token:"a".repeat(64),payload}),expected,`${answer} ${mode}`);}});

test("supervision consent requires exact action-specific payload and original tracking credentials",()=>{
 const id="50000000-0000-4000-8000-000000000001";
 for(const [action,payload] of [["supervision_read",{}],["supervision_accept",{requestId:id,consentVersion:"supervision-v1"}],["supervision_revoke",{requestId:id}]]){
  assert.ok(parseRequest({action,reference:ref,token,payload}));
  assert.equal(parseRequest({action,reference:ref,token:"invalid",payload}),null);
  assert.equal(parseRequest({action,reference:ref,token,payload:{...payload,caseId:ref}}),null);
 }
 assert.equal(parseRequest({action:"supervision_accept",reference:ref,token,payload:{requestId:id,consentVersion:"old"}}),null);
});
test("supervision read and explicit decisions are routed through both protected gateways",async()=>{
 const id="50000000-0000-4000-8000-000000000001",data={state:"pending",requestId:id,supervisorName:"Synthetic supervisor",consentVersion:"supervision-v1",private:"do not expose"};
 const cfg={CARE_GUEST_RELEASE:"approved",CARE_SUPERVISION_CONSENT_RELEASE:"approved",CARE_GUEST_API:{fetch:r=>dispatch(r,{...env,CARE_GUEST_OPERATIONS:"approved",CARE_SUPERVISION_CONSENT_RELEASE:"approved"},async(url,opts)=>{
  assert.ok(url.endsWith("/medlife_care_guest_supervision_consent"));
  assert.equal(opts.headers["X-MedLife-Care-Bridge"],env.CARE_BRIDGE_SECRET);
  const body=JSON.parse(opts.body);assert.equal(body.p_ref,ref);assert.equal(body.p_token,token);
  return Response.json(body.p_action==="supervision_read"?data:{ok:true,state:body.p_action==="supervision_accept"?"approved":"revoked"});
 })}};
 const send=async(action,payload)=>await(await handleGuest(request({action,reference:ref,token,payload}),cfg)).json();
 const r=await send("supervision_read",{});assert.equal(r.state,"pending");assert.equal(r.private,undefined);
 assert.deepEqual(await send("supervision_accept",{requestId:id,consentVersion:"supervision-v1"}),{ok:true,state:"approved"});
 assert.deepEqual(await send("supervision_revoke",{requestId:id}),{ok:true,state:"revoked"});
 const blocked=await dispatch(internal({action:"supervision_read",reference:ref,token,payload:{}}),{...env,CARE_GUEST_OPERATIONS:"approved",CARE_SUPERVISION_CONSENT_RELEASE:"approved",CARE_REF_LIMIT:{limit:async()=>({success:false})}},()=>{throw Error("must not fetch");});
 assert.equal(blocked.status,429);
});
test("remembered device consent requires a real stored tracking credential",async()=>{
 const id="50000000-0000-4000-8000-000000000001",short=serverDeviceCode(ref),jar=deviceCookie(short,{reference:ref,token}).split(";")[0];
 const cfg={CARE_GUEST_RELEASE:"approved",CARE_SUPERVISION_CONSENT_RELEASE:"approved",CARE_GUEST_API:{fetch:r=>dispatch(r,{...env,CARE_GUEST_OPERATIONS:"approved",CARE_SUPERVISION_CONSENT_RELEASE:"approved"},async(url,opts)=>{
  assert.ok(url.endsWith("/medlife_care_guest_supervision_consent"));assert.equal(JSON.parse(opts.body).p_token,token);return Response.json({ok:true,state:"approved"});
 })}};
 const body={action:"supervision_accept",deviceCode:short,payload:{requestId:id,consentVersion:"supervision-v1"}};
 assert.equal((await handleGuest(request(body),cfg)).status,403);
 const req=request(body);req.headers.set("Cookie",jar);assert.deepEqual(await(await handleGuest(req,cfg)).json(),{ok:true,state:"approved"});
});

test("patient tracking permits withdrawal of existing grants and no acceptance of old pending requests",async()=>{
 const source=readPortalSource(new URL("../medical-consultations-portal/portal.js",import.meta.url),"utf8");
 const block=source.slice(source.indexOf("function mountSupervisionConsent("),source.indexOf("function showTracking("));
 assert.ok(block.includes('d?.state==="available"')&&block.includes("supervision_revoke"));
 class Element{
  constructor(tag,value,cls){this.tag=tag;this.textContent=value??"";this.className=cls??"";this.children=[];this.listeners={};this.hidden=false;this.checked=false;this.disabled=false;}
  append(...nodes){assert.ok(nodes.every(n=>n instanceof Element));this.children.push(...nodes);}
  replaceChildren(){this.children=[];}
  setAttribute(){}
  addEventListener(name,fn){this.listeners[name]=fn;}
 }
 const el=(tag,value,cls)=>new Element(tag,value,cls);
 const button=(label,fn,cls)=>{const b=el("button",label,cls);b.click=async()=>{if(!b.disabled)await fn();};return b;};
 const check=label=>{const wrap=el("label",label),input=el("input");wrap.append(input);return{wrap,input};};
 const find=(root,pred)=>pred(root)?root:root.children.map(c=>find(c,pred)).find(Boolean);
 const requestId="50000000-0000-4000-8000-000000000001";
 for(const state of ["pending","approved","none"]){
  const parent=el("div"),calls=[],creds={reference:ref,token};
  const context={parent,creds,el,button,check,busy:false,confirm:()=>true,stillCurrent:()=>true,
   api:async(action,payload,c)=>{assert.equal(action,"supervision_read");assert.equal(c,creds);return state==="none"?{state}:{state,requestId,supervisorName:"Synthetic supervisor",consentVersion:"supervision-v1"};},
   saveAction:async(action,payload)=>{calls.push({action,payload:JSON.parse(JSON.stringify(payload))});return true;}};
  runPortalScenario(block+"\nmountSupervisionConsent(parent,creds,stillCurrent,saveAction);",context);
  await new Promise(resolve=>setImmediate(resolve));
  const panel=parent.children[0];assert.equal(panel.hidden,state==="none");
  if(state==="none"){assert.equal(panel.children.length,0);continue;}
  const accept=find(panel,n=>n.tag==="button"&&n.textContent==="أوافق على المتابعة");
  assert.equal(accept,undefined);
  assert.equal(find(panel,n=>n.tag==="input"),undefined);
  const revoke=find(panel,n=>n.tag==="button"&&n.textContent==="سحب الموافقة");
  assert.ok(revoke);await revoke.click();assert.deepEqual(calls,[{action:"supervision_revoke",payload:{requestId}}]);
 }
});

test("unreleased supervision consent cannot reach the database or interrupt ordinary tracking",async()=>{
 const v={action:"supervision_read",reference:ref,token,payload:{}};
 const cfg={CARE_GUEST_RELEASE:"approved",CARE_GUEST_API:{fetch:()=>{throw Error("unreleased request reached bridge");}}};
 assert.equal((await handleGuest(request(v),cfg)).status,503);
 assert.equal((await dispatch(internal(v),{...env,CARE_GUEST_OPERATIONS:"approved"},()=>{throw Error("unreleased request reached database");})).status,503);
 const source=readPortalSource(new URL("../medical-consultations-portal/portal.js",import.meta.url),"utf8");
 assert.match(source,/const CARE_SUPERVISION_CONSENT_RELEASED=true;/);
 assert.match(source,/if\(CARE_SUPERVISION_CONSENT_RELEASED&&\[/);
});

// Care #331: permission must survive both gateways but fail closed without a strict boolean.
test("reply permission is forwarded only for explicitly authorized active cases",async()=>{
 const cfg={CARE_GUEST_RELEASE:"approved",CARE_GUEST_API:{fetch:r=>dispatch(r,{...env,CARE_GUEST_OPERATIONS:"approved"},async()=>Response.json(fixture))}};
 let fixture;
 for(const status of ["queued","assigned","in_review","needs_info","answered","closed","cancelled"]){
  for(const flag of [true,false,undefined,"true"]){
   fixture={reference:ref,route:"dentistry",status,messages:[],replyAvailable:flag};
   const r=await handleGuest(request({action:"read",reference:ref,token,payload:{}}),cfg);
   assert.equal(r.status,200);const d=await r.json();
   assert.equal(d.replyAvailable,flag===true&&!["closed","cancelled"].includes(status));
  }
 }
});

test("device cookie confirmation uses exact matching credentials without consuming clinical read quota",async()=>{
 const {send,calls}=deviceFixture(),short=serverDeviceCode(ref),creds={reference:ref,token};
 const r=await send({action:"remember_device",payload:{},...creds});assert.equal(r.status,200);
 const jar=r.headers.get("Set-Cookie").split(";")[0];
 const count=calls.length;
 for(const cookie of ["",jar+"; "+jar,jar.replace(token,"b".repeat(64))]){
  assert.equal((await send({action:"confirm_device_cookie",payload:{},...creds},cookie)).status,403);
 }
 const confirmed=await send({action:"confirm_device_cookie",payload:{},...creds},jar);
 assert.equal(confirmed.status,200);assert.deepEqual(await confirmed.json(),{ok:true});
 assert.equal(calls.length,count);
 assert.equal((await send({action:"confirm_device_cookie",payload:{},...creds,deviceCode:short},jar)).status,400);
 assert.equal((await send({action:"confirm_device_cookie",payload:{},...creds},jar,"https://other.example")).status,403);
 // Short-number access is still authenticated through the private bridge.
 const reopened=await send({action:"read",payload:{},deviceCode:short},jar);
 assert.equal(reopened.status,200);assert.equal(calls.length,count+1);
});
test("device activation gives immediate visible feedback without an automatic extra read",()=>{
 const source=readPortalSource(new URL("../medical-consultations-portal/portal.js",import.meta.url),"utf8");
 const tracking=source.slice(source.indexOf("const devicePanel=el("),source.indexOf('if(["queued","assigned","in_review","needs_info"].includes(d.status))options.append'));
 assert.match(tracking,/renderRemembered\(saved\)/);
 assert.match(tracking,/نسخ الرقم المختصر/);
 assert.doesNotMatch(tracking,/open\.click\(/);
 assert.match(source,/button\("متابعة",\(\)=>\{if\(busy\)return;recovery\.input\.value=formatDeviceCode\(item\.code\);open\.click\(\);\}/);
 const helper=source.slice(source.indexOf("function rememberDeviceNotice("),source.indexOf("function addCopyRecovery("));
 const message=runPortalScenario(helper+"\nrememberDeviceNotice",{});
 assert.match(message({deviceStage:"cookie",httpStatus:403}),/Safari/);
 assert.match(message({httpStatus:429}),/محاولات كثيرة/);
});

test("pediatric supervision requires separate guardian and attachment consent at both gateways",()=>{
 const consent={accepted:true,version:"intake-supervision-v1",offerToken:"b".repeat(64)};
 const guardian={guardian_consent:"أوافق بصفتي الولي القانوني",guardian_attachments:"أوافق على إرفاق الصور الطبية"};
 for(const parse of [parseRequest,parseWorkerRequest]){
  for(const answers of [{},guardian,{...guardian,guardian_consent:"لا أوافق"},{...guardian,guardian_attachments:"لا أوافق"}]){
   const request={action:"submit",reference:ref,token,payload:{routeId:"pediatrics",answers,supervisionConsent:consent}};
   assert.equal(!!parse(request),answers===guardian);
   delete request.payload.supervisionConsent;assert.ok(parse(request),"ordinary intake remains available without optional supervision");
  }
 }
});

test("legacy consent offer is case-tracking credential gated and projects only the consent notice",async()=>{
 const offer={state:"available",version:"tracking-supervision-v1",supervisorName:"Synthetic supervisor",notice:"Synthetic explicit optional supervision consent. ".repeat(3),offerToken:"b".repeat(64)};
 const cfg={CARE_GUEST_RELEASE:"approved",CARE_SUPERVISION_CONSENT_RELEASE:"approved",CARE_GUEST_API:{fetch:r=>dispatch(r,{...env,CARE_GUEST_OPERATIONS:"approved",CARE_SUPERVISION_CONSENT_RELEASE:"approved"},async(url,opts)=>{
  const body=JSON.parse(opts.body);assert.equal(body.p_token,token);assert.ok(url.endsWith("/medlife_care_guest_supervision_consent"));
  return Response.json(body.p_action==="supervision_read"?{...offer,unrelated:"not exposed"}:{ok:true,state:"approved"});
 })}};
 const read=await handleGuest(request({action:"supervision_read",reference:ref,token,payload:{}}),cfg);
 assert.equal(read.status,200);assert.deepEqual(await read.json(),offer);
 const payload={accepted:true,version:offer.version,offerToken:offer.offerToken};
 for(const parse of [parseRequest,parseWorkerRequest]){
  assert.ok(parse({action:"supervision_accept",reference:ref,token,payload}));
  assert.equal(parse({action:"supervision_accept",reference:ref,token,payload:{...payload,accepted:false}}),null);
  assert.equal(parse({action:"supervision_accept",reference:ref,token,payload:{...payload,offerToken:"bad"}}),null);
 }
 const accepted=await handleGuest(request({action:"supervision_accept",reference:ref,token,payload}),cfg);
 assert.equal(accepted.status,200);assert.deepEqual(await accepted.json(),{ok:true,state:"approved"});
});

test("intake diagnostics identify database rejection and never log patient data or credentials",async(t)=>{
 const warnings=t.mock.method(console,"warn",()=>{}),infos=t.mock.method(console,"info",()=>{});
 const payload={routeId:"gynecology",fullName:"Synthetic PRIVATE NAME",answers:{complaint:"Synthetic PRIVATE COMPLAINT"}};
 const submission={action:"submit",reference:ref,token,payload};
 const workerEnv={...env,CARE_GUEST_OPERATIONS:"approved"};
 const cfg={CARE_GUEST_RELEASE:"approved",CARE_GUEST_API:{fetch:r=>dispatch(r,workerEnv,async()=>new Response("PRIVATE UPSTREAM ERROR",{status:401}))}};
 const failed=await handleGuest(request(submission),cfg);
 assert.equal(failed.status,503);
 const entries=warnings.mock.calls.map(c=>JSON.parse(c.arguments[0]));
 assert.ok(entries.some(x=>x.layer==="private_bridge"&&x.action==="submit"&&x.phase==="database_rejected"&&x.status===401));
 assert.ok(entries.some(x=>x.layer==="pages"&&x.action==="submit"&&x.phase==="upstream_rejected"&&x.status===503));
 const good={...cfg,CARE_GUEST_API:{fetch:r=>dispatch(r,workerEnv,async()=>Response.json({reference:ref,status:"queued"}))}};
 const accepted=await handleGuest(request(submission),good);
 assert.equal(accepted.status,200);assert.deepEqual(await accepted.json(),{reference:ref,status:"queued"});
 assert.ok(infos.mock.calls.map(c=>JSON.parse(c.arguments[0])).some(x=>x.layer==="private_bridge"&&x.phase==="confirmed_response"&&x.status===200));
 const serialized=JSON.stringify([...warnings.mock.calls,...infos.mock.calls].map(c=>c.arguments));
 for(const privateValue of [ref,token,payload.fullName,payload.answers.complaint,"PRIVATE UPSTREAM ERROR","192.0.2.1","gynecology"])assert.ok(!serialized.includes(privateValue));
});


test("patient tracking receipt remains hidden until registration is confirmed",()=>{
 const source=readPortalSource(new URL("../medical-consultations-portal/portal.js",import.meta.url),"utf8");
 const start=source.indexOf("const credentials={reference:pending.reference,token:pending.token}");
 const confirmed=source.indexOf("const r=await submitWithConfirmation(payload,credentials)",start);
 const visible=source.indexOf("receipt.hidden=false;receipt.replaceChildren",confirmed);
 assert.ok(start>=0&&confirmed>start&&visible>confirmed);
 const before=source.slice(start,confirmed);
 assert.match(before,/receipt\.hidden=true/);
 assert.doesNotMatch(before,/addCopyRecovery|receipt\.hidden=false/);
 assert.match(source.slice(confirmed,source.indexOf("finally{busy=false;submit.disabled=false",confirmed)),/if\(pending\)\{receipt\.hidden=true/);
});


test("definitive validation failure can be corrected but ambiguous retries retain credentials",async()=>{
 const creds={reference:ref,token};
 const e=Object.assign(Error("invalid"),{httpStatus:400});
 const h=recoveryScenario(async()=>{throw e;});
 await assert.rejects(h.submitWithConfirmation({},creds),x=>x.definitiveRejection===true);
 let n=0;const late=Object.assign(Error("invalid"),{httpStatus:400});
 const h2=recoveryScenario(async()=>{if(++n===3)throw late;throw Error("lost");});
 await assert.rejects(h2.submitWithConfirmation({},creds),x=>!x.definitiveRejection);
});
test("database input rejection remains a client error through both gateways",async(t)=>{
 t.mock.method(console,"warn",()=>{});
 const submission={action:"submit",reference:ref,token,payload:{routeId:"family_medicine"}};
 const workerEnv={...env,CARE_GUEST_OPERATIONS:"approved"};
 const cfg={CARE_GUEST_RELEASE:"approved",CARE_GUEST_API:{fetch:r=>dispatch(r,workerEnv,async()=>Response.json({code:"22023",message:"private"},{status:400}))}};
 const failed=await handleGuest(request(submission),cfg);
 assert.equal(failed.status,400);assert.doesNotMatch(await failed.text(),/private/);
});


test("local shortcut stores only an expiring non-secret lookup and WhatsApp shares no full credential",async()=>{
 const source=readPortalSource(new URL("../medical-consultations-portal/portal.js",import.meta.url),"utf8");
 const block=source.slice(source.indexOf("function formatDeviceCode("),source.indexOf("async function rememberDevice("));
 const db=new Map();let opened=null;
 const h=runPortalScenario(block+"\n({savedDeviceCodes,rememberLookup,removeLookup,shareDeviceCode,savedDeviceKey});",{localStorage:{getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)},window:{open:(url)=>{opened=url;}}});
 assert.equal(h.savedDeviceCodes().length,0);
 assert.equal(h.rememberLookup("48297153"),true);
 const stored=JSON.parse(db.get(h.savedDeviceKey));assert.deepEqual(Object.keys(stored[0]).sort(),["code","until"]);assert.equal(stored[0].code,"48297153");
 h.rememberLookup("48297153");assert.equal(h.savedDeviceCodes().length,1);
 h.shareDeviceCode("48297153");const url=new URL(opened);assert.equal(url.hostname,"wa.me");assert.match(url.searchParams.get("text"),/ML-4829-7153/);assert.doesNotMatch(url.searchParams.get("text"),/[0-9]{20}|[a-f0-9]{64}/);
 h.removeLookup("48297153");assert.equal(h.savedDeviceCodes().length,0);
 db.set(h.savedDeviceKey,JSON.stringify([{code:"48297153",until:Date.now()-1},{code:"bad",until:Date.now()+10000}]));assert.equal(h.savedDeviceCodes().length,0);
});

test("general-supervision rating uses independent validated payload and projection",async()=>{
 const releaseId="40000000-0000-4000-8000-000000000002";
 const payload={releaseId,overall:5,speed:4,clarity:5,respect:5,useful:4,comment:null};
 const requestBody={action:"owner_rating",reference:ref,token,payload};
 for(const parse of [parseRequest,parseWorkerRequest]){
  assert.ok(parse(requestBody));
  assert.equal(parse({...requestBody,payload:{...payload,releaseId:"invalid"}}),null);
  assert.equal(parse({...requestBody,payload:{...payload,speed:6}}),null);
  assert.equal(parse({...requestBody,action:"rating"}),null);
 }
 const cfg={...env,CARE_GUEST_OPERATIONS:"approved"};
 const read=await dispatch(internal({action:"read",reference:ref,token,payload:{}}),cfg,async()=>Response.json({reference:ref,status:"queued",messages:[],replyAvailable:true,ratingAvailable:false,ratingSubmitted:false,ownerRating:{releaseId,submitted:false,privateField:"not projected"}}));
 const out=await read.json();assert.deepEqual(out.ownerRating,{releaseId,submitted:false});assert.equal(out.ratingAvailable,false);assert.equal(out.replyAvailable,true);
 const saved=await dispatch(internal(requestBody),cfg,async(url,opts)=>{assert.deepEqual(JSON.parse(opts.body),{p_action:"owner_rating",p_ref:ref,p_token:token,p_payload:payload});return Response.json({ok:true});});
 assert.deepEqual(await saved.json(),{ok:true});
});

test("compact interim messages preserve exact clinical response and only strip known supervisor boilerplate",()=>{
 const source=readPortalSource(new URL("../medical-consultations-portal/portal.js",import.meta.url),"utf8");
 const helper=source.slice(source.indexOf("const interimPrefixes="),source.indexOf("function mountPatientFeedback("));
 const {prefixes,visible}=new Function(helper+"return {prefixes:interimPrefixes,visible:visibleMedicalBody};")();
 for(const prefix of prefixes){const body=prefix+"\n\nSynthetic response\nLine 2";assert.equal(visible({role:"supervisor",body}),"Synthetic response\nLine 2");assert.equal(visible({role:"patient",body}),body);assert.equal(visible({role:"provider",body}),body);assert.equal(visible({role:"supervisor",body:prefix}),prefix);}
 const ordinary="متابعة إدارية من ميدلايف: تحديث";assert.equal(visible({role:"supervisor",body:ordinary}),ordinary);
 assert.match(source,/الردود الموسومة بالإرشاد العام مؤقتة/);
});
