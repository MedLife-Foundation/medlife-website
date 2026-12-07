// Real Chromium, synthetic HTTP responses only; no production API or patient data.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const origin='http://localhost:4173';
const no='لا توجد أي من هذه العلامات', yes='توجد علامة واحدة أو أكثر', unsure='لست متأكداً';
const flagLabel='هل توجد علامات خطورة الآن؟';
const schema={fields:[{key:'complaint',label:'الشكوى الرئيسية',required:true},{key:'emergency_red_flags',label:flagLabel,required:true,type:'single',options:[no,yes,unsure]}]};
const browser=await chromium.launch({headless:true});
let submitted=[],fixtureReference=null,deviceCode=null,complaints=[];
try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'ar-SY'});
 const page=await context.newPage();
 let published=false, badSchema=false, chatStatus='queued', chatReplyAvailable=true; const chatReplies=[];
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.href==="https://ftvjakwogxdlxxbpfydf.supabase.co/functions/v1/complaint-portal"){
   const cors={"access-control-allow-origin":origin,"access-control-allow-headers":"apikey,content-type","access-control-allow-methods":"POST,OPTIONS"};
   if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers:cors});
   complaints.push(route.request().postDataJSON());
   return route.fulfill({status:201,headers:cors,json:{ok:true,ticket_code:"MLF-CMP-2026-000001",tracking_token:"a".repeat(64)}});
  }
  if(url.origin!==origin)return route.abort();
  if(url.pathname==='/api/care-guest'){
   if(route.request().method()==='GET'&&!url.searchParams.has('route'))return route.fulfill({json:{connection:'verified',intake_open:true,workspace_open:true,consent_version:'synthetic',privacy_text:'سياسة اختبار محلية فقط. '.repeat(12),routes:[{id:'internal_medicine',label:'الداخلية',version:1},...(published?[{id:'emergency',label:'طب الطوارئ',version:5}]:[])]}});
   const body=route.request().method()==='POST'?route.request().postDataJSON():null;
   if(url.searchParams.get('route')==='emergency'||body?.action==='questionnaire')return route.fulfill({json:{routeId:'emergency',version:5,schema:badSchema?{fields:[schema.fields[0]]}:schema}});
   if(body?.action==='submit'){submitted.push(body.payload);fixtureReference=body.reference;return route.fulfill({json:{reference:body.reference,status:'queued'}});}
   if(body?.action==='remember_device'){deviceCode=String(parseInt(body.reference.slice(0,8),16)%100000000).padStart(8,'0');return route.fulfill({json:{ok:true,deviceCode,reference:body.reference}});}
   if(body?.action==='confirm_device_cookie')return route.fulfill({json:{ok:true}});
   if(body?.action==='read')return route.fulfill({json:{reference:body.deviceCode===deviceCode&&deviceCode?fixtureReference:body.reference,route:'orthopedics',status:chatStatus,replyAvailable:chatReplyAvailable,ratingAvailable:false,ratingSubmitted:false,messages:[{role:'supervisor',body:'سؤال تجريبي طويل. '.repeat(250),created_at:'2026-12-07T10:00:00Z'},...chatReplies.map(body=>({role:'patient',body,created_at:'2026-12-07T11:00:00Z'}))]}});
   if(body?.action==='reply'){chatReplies.push(body.payload.body);return route.fulfill({json:{ok:true}});}
   return route.fulfill({status:400,json:{error:'fixture only'}});
  }
  if(url.pathname==='/api/care-attachments')return route.fulfill({json:{available:true,maxFiles:5,maxBytes:10485760,files:[]}});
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
 const control=label=>page.locator('label > span').and(page.getByText(label,{exact:true})).locator('..').locator('input,select,textarea');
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
 // Private recovery UI: only the device lookup is persisted after consent.
 assert.equal(await page.evaluate(()=>localStorage.getItem('medlife-care-saved-device-v1')),null);
 const card=page.getByRole('button',{name:'حفظ بطاقة المتابعة على الجهاز'});
 const downloadPromise=page.waitForEvent('download');await card.click();
 const download=await downloadPromise;assert.equal(download.suggestedFilename(),'medlife-care-private-card.png');
 const activate=page.getByRole('button',{name:'حفظ الاستشارة وتفعيل الرقم المختصر'});
 assert.equal(await activate.isDisabled(),true);
 await page.getByLabel('تذكّر استشارتي على هذا الجهاز الخاص').check();
 await activate.click();await page.getByText('تم حفظ الاستشارة في استشاراتي على هذا المتصفح.').waitFor();
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('medlife-care-saved-device-v1')));
 assert.equal(saved.length,1);assert.deepEqual(Object.keys(saved[0]).sort(),['code','until']);assert.equal(saved[0].code,deviceCode);
 await page.evaluate(()=>{window.open=(url)=>{window.__testWhatsApp=url;return null;};});
 await page.getByRole('button',{name:'حفظ الرقم المختصر عبر واتساب'}).click();
 const shared=new URL(await page.evaluate(()=>window.__testWhatsApp));
 assert.equal(shared.hostname,'wa.me');assert.match(shared.searchParams.get('text'),/ML-[0-9]{4}-[0-9]{4}/);assert.doesNotMatch(shared.searchParams.get('text'),/[0-9]{20}/);
 await page.reload();await page.getByRole('button',{name:'متابعة استشارة',exact:true}).click();
 const list=page.locator('.care-saved-consultations');
 await list.getByRole('heading',{name:'استشاراتي'}).waitFor();
 await page.getByText('فقدت رقم استشارتي',{exact:true}).click();
 assert.equal(await page.getByRole('link',{name:'التواصل مع ميدلايف'}).isVisible(),true);
 await page.getByText('إرسال طلب مساعدة بسبب فقد الرقم',{exact:true}).click();
 const lost=page.locator('.care-lost-request'),lostSend=lost.getByRole('button',{name:'إرسال طلب المساعدة'});
 await lostSend.click();assert.equal(complaints.length,0);
 await lost.getByLabel('الاسم الكامل *',{exact:true}).fill('Synthetic Test');
 await lost.getByLabel('رقم الهاتف / واتساب *',{exact:true}).fill('+12025550101');
 await lost.getByLabel('أوافق على استخدام بيانات التواصل حصراً لمراجعة طلب المساعدة والتواصل معي.').check();
 await lost.getByLabel('ملاحظات إضافية (اختياري)').fill('1234-5678-9012-3456-7890');
 await lostSend.click();assert.equal(complaints.length,0);
 await lost.getByLabel('ملاحظات إضافية (اختياري)').fill('Synthetic administrative request only.');
 await lostSend.click();await lost.getByText('تم استلام طلب المساعدة. سيتابعه الفريق المختص بعد التحقق من الهوية.',{exact:true}).waitFor();
 assert.equal(complaints.length,1);assert.equal(complaints[0].subject,'فقدان رقم الاستشارة');assert.equal(complaints[0].category,'service_quality');assert.equal(complaints[0].consent,true);
 assert.equal(await lost.getByText('MLF-CMP-2026-000001',{exact:true}).isVisible(),true);assert.equal(await lostSend.isVisible(),false);
 console.log('PASS: inline lost-number complaint validation, secret rejection, one confirmed synthetic submission, separate ticket credentials.');

 await page.setViewportSize({width:320,height:640});
 assert.equal(await list.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
 await list.getByRole('button',{name:'متابعة',exact:true}).click();
 await page.getByPlaceholder('اكتب رسالتك هنا...').waitFor();
 await page.setViewportSize({width:390,height:844});
 console.log('PASS: recovery card download, explicit device consent, saved lookup only, manual WhatsApp share, lost-number contact, narrow-screen shortcut and reload tracking.');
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
 // Active queued consultation with a supervisor message: composer remains visible even with a long transcript.
 await page.getByRole('button',{name:'متابعة استشارة',exact:true}).click();
 await page.getByPlaceholder('أدخل رقم المتابعة').fill('12345678901234567890');
 await page.getByRole('button',{name:'عرض الاستشارة'}).click();
 const dock=page.locator('.chat-inline-composer'), reply=page.getByPlaceholder('اكتب رسالتك هنا...');
 await reply.waitFor({state:'visible'});
 assert.equal(await dock.getByText('اكتب ردك هنا',{exact:true}).count(),1);
 const viewportDock=async()=>{
  const rect=await dock.boundingBox(), view=page.viewportSize();
  assert.ok(rect&&rect.y>=0&&rect.y+rect.height<=view.height+1&&rect.x>=0&&rect.x+rect.width<=view.width+1,'reply dock within viewport');
  assert.equal(await dock.evaluate(e=>getComputedStyle(e).position),'fixed');
 };
 await viewportDock();
 await page.evaluate(()=>window.scrollTo(0,0));await viewportDock();
 await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await viewportDock();
 await page.setViewportSize({width:320,height:640});await viewportDock();
 await reply.fill('رد تجريبي من المريض');
 const chatSend=page.getByRole('button',{name:'إرسال الرسالة أو الصور'});
 assert.equal(await chatSend.isEnabled(),true);
 await chatSend.click();await page.getByText('تم إرسال توضيحك إلى الفريق الطبي. يمكنك متابعة الرد هنا.').waitFor();
 assert.deepEqual(chatReplies,['رد تجريبي من المريض']);
 await reply.waitFor({state:'visible'});
 await page.getByRole('button',{name:'المرفقات',exact:true}).click();assert.equal(await dock.isVisible(),false);
 await page.getByRole('button',{name:'المحادثة',exact:true}).click();await reply.waitFor({state:'visible'});await viewportDock();
 chatStatus='closed';chatReplyAvailable=false;
 await page.getByRole('button',{name:'تحديث الاستشارة'}).click();
 await page.getByText('تم إنهاء الاستشارة — المحادثة متاحة للقراءة فقط.').waitFor();
 assert.equal(await dock.count(),0);
 console.log('PASS: mobile reply dock, narrow viewport, queued supervisor reply, tab visibility and closed consultation.');
}finally{await browser.close();}
