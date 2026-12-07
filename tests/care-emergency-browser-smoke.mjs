// Real Chromium, synthetic HTTP responses only; no production API or patient data.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const origin='http://localhost:4173';
const no='لا توجد أي من هذه العلامات', yes='توجد علامة واحدة أو أكثر', unsure='لست متأكداً';
const flagLabel='هل توجد علامات خطورة الآن؟';
const schema={fields:[{key:'complaint',label:'الشكوى الرئيسية',required:true},{key:'emergency_red_flags',label:flagLabel,required:true,type:'single',options:[no,yes,unsure]}]};
const browser=await chromium.launch({headless:true});
let submitted=[];
try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'ar-SY'});
 const page=await context.newPage();
 let published=false, badSchema=false;
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!==origin)return route.abort();
  if(url.pathname==='/api/care-guest'){
   if(route.request().method()==='GET'&&!url.searchParams.has('route'))return route.fulfill({json:{connection:'verified',intake_open:true,workspace_open:true,consent_version:'synthetic',privacy_text:'سياسة اختبار محلية فقط. '.repeat(12),routes:[{id:'internal_medicine',label:'الداخلية',version:1},...(published?[{id:'emergency',label:'طب الطوارئ',version:5}]:[])]}});
   const body=route.request().method()==='POST'?route.request().postDataJSON():null;
   if(url.searchParams.get('route')==='emergency'||body?.action==='questionnaire')return route.fulfill({json:{routeId:'emergency',version:5,schema:badSchema?{fields:[schema.fields[0]]}:schema}});
   if(body?.action==='submit'){submitted.push(body.payload);return route.fulfill({json:{reference:body.reference,status:'queued'}});}
   return route.fulfill({status:400,json:{error:'fixture only'}});
  }
  if(url.pathname==='/api/care-attachments')return route.fulfill({json:{available:true,maxFiles:5,maxBytes:10485760}});
  const paths={'/medical-consultations-portal/':'medical-consultations-portal/index.html','/medical-consultations-portal/portal.js':'medical-consultations-portal/portal.js','/medical-consultations-portal/portal.css':'medical-consultations-portal/portal.css','/medical-consultations-preview/preview.css':'medical-consultations-preview/preview.css'};
  const path=paths[url.pathname];if(!path)return route.fulfill({status:404,body:''});
  return route.fulfill({body:await readFile(path),contentType:path.endsWith('.js')?'application/javascript':path.endsWith('.css')?'text/css':'text/html; charset=utf-8'});
 });
 async function open(){await page.goto(origin+'/medical-consultations-portal/');await page.getByRole('heading',{name:'اختر الاختصاص الطبي'}).waitFor();}
 await open();
 assert.equal(await page.getByRole('button',{name:'طب الطوارئ'}).count(),0);
 assert.equal(await page.getByRole('button',{name:'الداخلية'}).count(),1);
 published=true;
 async function emergency(){await open();await page.getByRole('button',{name:'طب الطوارئ'}).click();await page.getByRole('heading',{name:'نوع الاستشارة'}).waitFor();}
 badSchema=true;await open();await page.getByRole('button',{name:'طب الطوارئ'}).click();
 await page.getByText('تعذر التحقق من استبيان السلامة. راجع مقدم الرعاية.').waitFor();
 assert.equal(await page.getByRole('button',{name:'إرسال الاستشارة'}).count(),0);
 badSchema=false;await emergency();
 const control=label=>page.locator('label > span').filter({hasText:new RegExp('^'+label.replace(/[.*+?^${}()|[\]\\]/g,'\\ const flag=page.getByLabel(flagLabel+' *',{exact:true}),mode=page.getByLabel('نوع الطلب',{exact:true}),send=')+'page.getByRole('button',{name:'إرسال الاستشارة'});
 const confirmation=page.getByLabel(/طلبت بالفعل الرعاية الإسعافية المباشرة/);
 assert.equal(await mode.isVisible(),false);
 await send.click();assert.equal(submitted.length,0);
 for(const value of [yes,unsure]){
  await flag.selectOption(value);
  assert.equal(await mode.inputValue(),'followup_after_seeking_care');assert.equal(await mode.isDisabled(),true);
  await page.getByText(/لا تنتظر استجابة ميدلايف ولا تؤخر طلب الإسعاف/).waitFor();
  assert.equal(await confirmation.isChecked(),false);
  await send.click();assert.equal(submitted.length,0);
 }
 await flag.selectOption(no);assert.equal(await mode.isEnabled(),true);await mode.selectOption('no');
 assert.equal(await confirmation.isVisible(),false);
 await control('الاسم الكامل').fill('Synthetic Test');
 await control('تاريخ الميلاد').fill('1990-01-01');
 await control('الجنس').selectOption('prefer_not');
 await control('بلد الإقامة الحالي *').selectOption('Canada');
 await control('المدينة أو البلدة').fill('Test City');
 await control('الشكوى الرئيسية *').fill('Synthetic question');
 await page.getByLabel('قرأت سياسة الخصوصية وأوافق عليها.',{exact:true}).check();
 await page.getByLabel(/أفهم أن الاستشارة الإلكترونية لا تغني/).check();
 await send.click();await page.getByText('تم تسجيل استشارتك',{exact:true}).waitFor();
 assert.equal(submitted.length,1);assert.equal(submitted[0].urgent,'no');assert.equal(submitted[0].answers.emergency_red_flags,no);
 await emergency();await flag.selectOption(yes);
 await send.click();assert.equal(submitted.length,1);
 await confirmation.check();
 await control('الاسم الكامل').fill('Synthetic Test');
 await control('تاريخ الميلاد').fill('1990-01-01');
 await control('الجنس').selectOption('prefer_not');
 await control('بلد الإقامة الحالي *').selectOption('Canada');
 await control('المدينة أو البلدة').fill('Test City');
 await control('الشكوى الرئيسية *').fill('Synthetic follow-up');
 await page.getByLabel('قرأت سياسة الخصوصية وأوافق عليها.',{exact:true}).check();
 await page.getByLabel(/أفهم أن الاستشارة الإلكترونية لا تغني/).check();
 await send.click();await page.getByText('تم تسجيل استشارتك',{exact:true}).waitFor();
 assert.equal(submitted.length,2);assert.equal(submitted[1].urgent,'followup_after_seeking_care');assert.equal(submitted[1].answers.emergency_red_flags,yes);
 await page.getByText(/تابع الرعاية الإسعافية المباشرة ولا تنتظر رداً إلكترونياً/).waitFor();
 console.log('PASS: mobile Arabic portal, closed listing, missing safety field, red flags/uncertainty, confirmed follow-up and routine receipt with synthetic API.');
}finally{await browser.close();}
)}).locator('..').locator('input,select,textarea');
 const flag=control(flagLabel+' *'),mode=control('نوع الطلب'),send=page.getByRole('button',{name:'إرسال الاستشارة'});
 const confirmation=page.getByLabel(/طلبت بالفعل الرعاية الإسعافية المباشرة/);
 assert.equal(await mode.isVisible(),false);
 await send.click();assert.equal(submitted.length,0);
 for(const value of [yes,unsure]){
  await flag.selectOption(value);
  assert.equal(await mode.inputValue(),'followup_after_seeking_care');assert.equal(await mode.isDisabled(),true);
  await page.getByText(/لا تنتظر استجابة ميدلايف ولا تؤخر طلب الإسعاف/).waitFor();
  assert.equal(await confirmation.isChecked(),false);
  await send.click();assert.equal(submitted.length,0);
 }
 await flag.selectOption(no);assert.equal(await mode.isEnabled(),true);await mode.selectOption('no');
 assert.equal(await confirmation.isVisible(),false);
 await control('الاسم الكامل').fill('Synthetic Test');
 await control('تاريخ الميلاد').fill('1990-01-01');
 await control('الجنس').selectOption('prefer_not');
 await control('بلد الإقامة الحالي *').selectOption('Canada');
 await control('المدينة أو البلدة').fill('Test City');
 await control('الشكوى الرئيسية *').fill('Synthetic question');
 await page.getByLabel('قرأت سياسة الخصوصية وأوافق عليها.',{exact:true}).check();
 await page.getByLabel(/أفهم أن الاستشارة الإلكترونية لا تغني/).check();
 await send.click();await page.getByText('تم تسجيل استشارتك',{exact:true}).waitFor();
 assert.equal(submitted.length,1);assert.equal(submitted[0].urgent,'no');assert.equal(submitted[0].answers.emergency_red_flags,no);
 await emergency();await flag.selectOption(yes);
 await send.click();assert.equal(submitted.length,1);
 await confirmation.check();
 await control('الاسم الكامل').fill('Synthetic Test');
 await control('تاريخ الميلاد').fill('1990-01-01');
 await control('الجنس').selectOption('prefer_not');
 await control('بلد الإقامة الحالي *').selectOption('Canada');
 await control('المدينة أو البلدة').fill('Test City');
 await control('الشكوى الرئيسية *').fill('Synthetic follow-up');
 await page.getByLabel('قرأت سياسة الخصوصية وأوافق عليها.',{exact:true}).check();
 await page.getByLabel(/أفهم أن الاستشارة الإلكترونية لا تغني/).check();
 await send.click();await page.getByText('تم تسجيل استشارتك',{exact:true}).waitFor();
 assert.equal(submitted.length,2);assert.equal(submitted[1].urgent,'followup_after_seeking_care');assert.equal(submitted[1].answers.emergency_red_flags,yes);
 await page.getByText(/تابع الرعاية الإسعافية المباشرة ولا تنتظر رداً إلكترونياً/).waitFor();
 console.log('PASS: mobile Arabic portal, closed listing, missing safety field, red flags/uncertainty, confirmed follow-up and routine receipt with synthetic API.');
}finally{await browser.close();}
