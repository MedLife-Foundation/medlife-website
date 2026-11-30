import test from "node:test";
import assert from "node:assert/strict";
import {PATIENT_ROUTES,getQuestions,effectiveRoute,validateIntake,addFileMetadata,buildDemoReceipt} from "../intake-model.mjs";

test("17 distinct currently represented intake routes",()=>{
 assert.equal(PATIENT_ROUTES.length,17);
 assert.equal(new Set(PATIENT_ROUTES.map(r=>r.id)).size,17);
 assert.equal(effectiveRoute("cardiology",""),null);
 for(const r of PATIENT_ROUTES)assert.ok(getQuestions(r.id,"",false).length>=3);
});
test("pregnancy branch, including uncertain pregnancy and postpartum",()=>{
 for(const route of ["gynecology","obstetrics"]){
  assert.equal(effectiveRoute(route,"nonpregnant"),"gynecology");
  for(const stage of ["pregnant","possible","postpartum"])assert.equal(effectiveRoute(route,stage),"obstetrics");
  assert.equal(effectiveRoute(route,""),null);
 }
 assert.ok(getQuestions("gynecology","nonpregnant",true).some(q=>q.key==="fertility_0"));
 assert.ok(!getQuestions("obstetrics","pregnant",true).some(q=>q.key==="fertility_0"));
 assert.ok(getQuestions("obstetrics","possible",false).some(q=>q.label.includes("اختبار الحمل")));
});
test("urgent or uncertain requests, missing consent or missing complaint cannot create a receipt",()=>{
 const valid={urgent:"no",route:"gynecology",stage:"possible",answers:{complaint:"example"},consent:true,files:[]};
 assert.equal(validateIntake(valid),null);
 for(const urgent of ["","yes","unsure"])assert.equal(buildDemoReceipt({...valid,urgent}),null);
 assert.equal(buildDemoReceipt({...valid,consent:false}),null);
 assert.equal(buildDemoReceipt({...valid,answers:{complaint:" "}}),null);
 assert.equal(buildDemoReceipt({...valid,stage:""}),null);
 assert.equal(buildDemoReceipt(valid).route,"obstetrics");
 assert.equal(buildDemoReceipt(valid).reference,"DEMO-CARE-001");
});
test("metadata only, allowlist and attachment limits",()=>{
 const sample={name:"DO_NOT_RETAIN.pdf",type:"application/pdf",size:200};
 const r=addFileMetadata([], [sample]);
 assert.equal(r.accepted.length,1);
 assert.equal(r.accepted[0].name,undefined);
 assert.equal(r.accepted[0].label,"مرفق تجريبي 1");
 assert.equal(addFileMetadata([],Array.from({length:6},()=>sample)).accepted.length,5);
 for(const file of [{type:"image/svg+xml",size:100},{type:"image/png",size:10485761},{type:"image/jpeg",size:0},{type:"",size:50}]){
  assert.equal(addFileMetadata([],[file]).accepted.length,0);
 }
});
