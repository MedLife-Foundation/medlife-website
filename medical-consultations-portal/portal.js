const $=id=>document.getElementById(id);
const status=$("status"),content=$("content"),notice=$("notice"),tabs=$("tabs"),newBtn=$("new"),trackBtn=$("track");
const labels={queued:"بانتظار الإسناد",assigned:"تم استلام الطلب",in_review:"قيد الدراسة",needs_info:"بانتظار معلومات إضافية",answered:"تم الرد",closed:"مغلقة",cancelled:"ملغاة"};
const waitingNote="إذا لم يتوفر طبيب معتمد للاختصاص، يبقى طلبك بانتظار الإسناد. يمكنك متابعة حالته أو إلغاؤه من البوابة. لا يوجد موعد مضمون للرد.";
let service=null,epoch=0,busy=false,pending=null;
const el=(tag,value,cls)=>{const x=document.createElement(tag);if(value!==undefined)x.textContent=value;if(cls)x.className=cls;return x;};
function button(label,fn,cls="primary"){const b=el("button",label,cls);b.type="button";b.addEventListener("click",fn);return b;}
function field(label,kind="text",max=160){const wrap=el("label",undefined,"field");wrap.append(el("span",label));const input=el(kind==="textarea"?"textarea":"input");if(kind!=="textarea")input.type=kind;input.maxLength=max;input.autocomplete="off";wrap.append(input);return {wrap,input};}
function choice(label,options){const wrap=el("label",undefined,"field");wrap.append(el("span",label));const input=el("select");for(const [value,text] of options){const o=el("option",text);o.value=value;input.append(o);}wrap.append(input);return {wrap,input};}
function check(label){const wrap=el("label",undefined,"check"),input=el("input");input.type="checkbox";wrap.append(input,el("span",label));return{wrap,input};}
function questionField(q){
 const label=q.label+(q.required?" *":""),kind=q.type||"text";
 if(kind==="multiple"){
  const wrap=el("fieldset",undefined,"choice-field"),legend=el("legend",label);wrap.append(legend);
  const options=q.options.map(value=>{const c=check(value);c.input.value=value;wrap.append(c.wrap);return c.input;});
  return {q,wrap,value:()=>options.filter(x=>x.checked).map(x=>x.value).join("\n"),clear:()=>options.forEach(x=>x.checked=false)};
 }
 const f=kind==="single"?choice(label,[["","اختر الإجابة"],...q.options.map(v=>[v,v])]):field(label,q.key==="guardian_dob"?"date":q.key==="guardian_name"?"text":"textarea",q.key==="guardian_name"?160:1500);if(q.key==="guardian_dob"){const d=new Date();d.setFullYear(d.getFullYear()-18);f.input.max=d.toISOString().slice(0,10);f.input.dir="ltr";}
 return {q,wrap:f.wrap,value:()=>f.input.value.trim(),clear:()=>{f.input.value="";}};
}
function validateQuestionFields(fields){
 if(!Array.isArray(fields)||fields.length<1||fields.length>60)return false;
 const seen=new Map();
 for(const q of fields){
  if(!q||typeof q.key!=="string"||!/^[a-z][a-z0-9_]{0,63}$/.test(q.key)||seen.has(q.key)||typeof q.label!=="string"||typeof q.required!=="boolean"||!["text","single","multiple"].includes(q.type||"text"))return false;
  if(q.type==="single"||q.type==="multiple"){if(!Array.isArray(q.options)||q.options.length<2||q.options.length>12||!q.options.every(x=>typeof x==="string"&&x.length>0&&x.length<=100)||new Set(q.options).size!==q.options.length)return false;}
  if(q.showIf!==undefined){const c=q.showIf,src=c&&seen.get(c.key);if(!src||src.type!=="single"||!src.options.includes(c.equals))return false;}
  if(q.key==="complaint"&&(!q.required||(q.type&&q.type!=="text")||q.showIf))return false;
  seen.set(q.key,q);
 }
 return seen.has("complaint");
}
function showNotice(text){notice.textContent=text;}
function reset(){epoch++;content.replaceChildren();showNotice("");}
function activeTab(tab){newBtn.setAttribute("aria-pressed",String(tab==="new"));trackBtn.setAttribute("aria-pressed",String(tab==="track"));}
const routeIcons={
cardiology:"M20 9c0 4-8 9-8 9S4 13 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1Z|M3 12h5l2-3 3 6 2-3h6",
radiology:"M4 4h16v16H4z|M12 7v10|M8 9l4 2 4-2|M8 15l4-2 4 2",
internal_medicine:"M5 3v6a5 5 0 0 0 10 0V3|M3 3h4|M13 3h4|M10 14v2a4 4 0 0 0 8 0v-2|M18 10a2 2 0 1 0 0 4 2 2 0 1 0 0-4",
dermatology:"M4 7c4-3 12-3 16 0|M4 12c4-3 12-3 16 0|M4 17c4-3 12-3 16 0|M8 9v.1M15 14v.1",
neurology:"M12 4c-3-3-7 0-7 3-4 2-3 7 0 8 0 4 5 5 7 2 2 3 7 2 7-2 3-1 4-6 0-8 0-3-4-6-7-3Z|M12 4v13|M8 7l1 3-2 2|M16 7l-1 3 2 2",
ent:"M15 16c0-3 4-4 4-8a7 7 0 1 0-14 0|M9 8a3 3 0 1 1 6 0c0 2-3 3-3 5v3a3 3 0 0 1-6 0|M6 8v1",
pharmacy:"M7 18a5 5 0 0 1 0-7l4-4a5 5 0 0 1 7 7l-4 4a5 5 0 0 1-7 0Z|M9 9l6 6",
nutrition:"M12 7c-7-6-12 5-5 12 2 2 4 0 5 0s3 2 5 0c7-7 2-18-5-12Z|M12 7c0-3 2-5 5-5",
general_surgery:"M5 19l4-4|M7 13l4 4 8-8-4-4-8 8Z|M16 4l4 4",
psychiatry:"M7 20v-4l-3-2 2-4a7 7 0 1 1 12 5v5|M10 9c0-2 4-2 4 0 0 2-2 3-2 3|M12 15v.1",
orthopedics:"M8 8a3 3 0 1 0-4-4 3 3 0 0 0 0 5l11 11a3 3 0 0 0 5 0 3 3 0 1 0-4-4L8 8Z",
physiotherapy:"M12 4a2 2 0 1 0 0 .1|M4 11l5-3 4 3 5-2|M12 10l-2 6-5 4|M10 16l6 1 3 3",
endocrinology:"M12 11C7 1 2 5 5 12s7 5 7-1c5-10 10-6 7 1s-7 5-7-1Z|M12 11v5",
urology:"M10 5C4 1 1 12 6 15c3 2 5-2 4-5|M14 5c6-4 9 7 4 10-3 2-5-2-4-5|M10 12v4l2 3 2-3v-4",
family_medicine:"M3 11l9-7 9 7|M5 10v10h14V10|M12 12v6|M9 15h6",
dentistry:"M7 4c-5 0-5 7-2 11 1 2 1 5 3 5s2-6 4-6 2 6 4 6 2-3 3-5c3-4 3-11-2-11-2 0-3 2-5 2S9 4 7 4Z",
oncology:"M8 20 17 9c3-5-7-8-10-3-2 4 4 10 10 14|M8 7l5 7",
ophthalmology:"M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Z|M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6",
gynecology:"M12 12c-7 0-8-8-4-8 2 0 2 3 4 3s2-3 4-3c4 0 3 8-4 8Z|M12 12v8|M9 17h6",
obstetrics:"M12 3a3 3 0 1 0 0 6 3 3 0 1 0 0-6|M10 10c-4 3-4 7 1 9h6|M15 11c5 1 5 7 0 8",
pediatrics:"M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16|M9 11v.1M15 11v.1M9 15c2 2 4 2 6 0",
gastroenterology:"M12 3v6c0 2 1 3 3 3s3-2 4-1c4 4-2 10-7 10-4 0-7-3-7-7 0-3 2-5 4-5V3",
hematology:"M12 3C9 8 6 11 6 15a6 6 0 0 0 12 0c0-4-3-7-6-12Z|M9 15c0 2 1 3 3 3",
nephrology:"M9 4C3 2 2 8 3 13c1 5 5 7 7 3 1-2-2-3-2-5 0-3 4-4 1-7Z|M15 4c6-2 7 4 6 9-1 5-5 7-7 3-1-2 2-3 2-5 0-3-4-4-1-7Z|M10 16v4M14 16v4",
rheumatology:"M5 3l6 6-2 2-6-6|M13 15l6 6 2-2-6-6|M8 13l5-5|M11 16l5-5|M13 8a3 3 0 1 1 3 3",
laboratory_medicine:"M8 3h8M10 3v7L5 18c-1 2 0 3 2 3h10c2 0 3-1 2-3l-5-8V3|M8 15h8|M11 18h2",
infectious_diseases:"M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10Z|M12 3v4M12 17v4M3 12h4M17 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3|M10 11h.1M14 13h.1",
pulmonology:"M12 3v10M12 10l-3 3M12 10l3 3|M9 5c-4 0-7 7-7 12 0 3 4 4 8 1V8|M15 5c4 0 7 7 7 12 0 3-4 4-8 1V8",
allergy_immunology:"M12 3l8 3v6c0 5-4 8-8 10-4-2-8-5-8-10V6l8-3Z|M8 12h8M12 8v8",
neurosurgery:"M12 3a7 7 0 0 0-7 7v3l-2 3h4v5h10v-5a7 7 0 0 0-5-13Z|M10 8l2 2 2-3M12 10v4",
vascular_surgery:"M12 21V10L5 3M12 10l7-7M8 6V3M16 6h4M12 16l-6 4M12 16l6 4",
plastic_surgery:"M12 3a7 7 0 0 0-7 7v4c0 4 3 7 7 7s7-3 7-7v-4a7 7 0 0 0-7-7Z|M8 10h1M15 10h1M10 16c1 1 3 1 4 0|M12 11l-1 3h2",
emergency:"M4 4h16v16H4z|M12 7v10|M7 12h10"
};
function medicalIcon(id){const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");svg.setAttribute("fill","none");svg.setAttribute("stroke","currentColor");svg.setAttribute("stroke-width","1.65");svg.setAttribute("stroke-linecap","round");svg.setAttribute("stroke-linejoin","round");for(const d of (routeIcons[id]||"M12 4v16|M4 12h16").split("|")){const path=document.createElementNS(ns,"path");path.setAttribute("d",d);svg.append(path);}return svg;}
function normalizeSearch(value){return value.normalize("NFKC").replace(/[أإآ]/g,"ا").replace(/ى/g,"ي").replace(/[\u064b-\u065f\u0640]/g,"").trim().toLowerCase();}
async function api(action,payload={},credentials){
 const request={action,payload,...(credentials||{})};
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),action==="status"?15000:10000);
 try{const res=await fetch("/api/care-guest",action==="status"?{method:"GET",credentials:"omit",cache:"no-store",redirect:"error",mode:"same-origin",signal:controller.signal}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(request),credentials:"omit",cache:"no-store",redirect:"error",mode:"same-origin",referrerPolicy:"strict-origin",signal:controller.signal});
 if(!res.ok){const error=Error("Unavailable");error.httpStatus=res.status;throw error;}return await res.json();}finally{clearTimeout(timeout);}
}
let checkingService=false;
let initialReadiness=null;
try{const raw=status.getAttribute("data-care-readiness");if(raw){const d=JSON.parse(raw);if(d?.connection==="verified"&&typeof d.intake_open==="boolean"&&typeof d.workspace_open==="boolean"&&Array.isArray(d.routes))initialReadiness=d;}}catch{/* use live check */}
status.removeAttribute("data-care-readiness");
async function checkService(){
 if(initialReadiness){const data=initialReadiness;initialReadiness=null;return data;}
 for(let attempt=0;attempt<2;attempt++){
  try{
   const s=await api("status");
   if(s?.connection==="verified"||attempt===1)return s;
  }catch(error){if(attempt===1||[400,401,403,429].includes(error?.httpStatus))throw error;}
  status.replaceChildren(el("h2","جارٍ إعادة الاتصال بالخدمة"),el("p","يتم التحقق من الاتصال قبل فتح الاستشارة.","muted"));
  await new Promise(resolve=>setTimeout(resolve,1800+Math.random()*1200));
 }
}
async function init(){
 if(checkingService)return;
 checkingService=true;
 reset();service=null;tabs.hidden=true;status.replaceChildren(el("h2","جارٍ التحقق من جاهزية الخدمة"));
 try{const s=await checkService();if(!s||typeof s.intake_open!=="boolean"||typeof s.workspace_open!=="boolean"||!Array.isArray(s.routes))throw Error("Invalid");
 service=s;const open=s.intake_open&&s.workspace_open&&s.routes.length>0&&typeof s.privacy_text==="string"&&s.privacy_text.trim().length>=100&&typeof s.consent_version==="string";
 status.replaceChildren(el("h2",open?"أهلاً بك في MedLife Care":"الخدمة قيد التجهيز"),el("p",open?"اختر الخدمة التي ترغب بها، واحتفظ ببيانات المتابعة بعد إرسال طلبك.":"استقبال الاستشارات الفعلية غير متاح حالياً. لا تدخل أو ترسل معلومات صحية إلى قنوات غير معتمدة."));
 if(!open){
  const connectionText=s.connection==="verified"?"تم التحقق من الاتصال الآمن. استقبال الطلبات بانتظار اعتماد الإطلاق.":s.connection==="status_only"?"تم التحقق من حالة الخدمة؛ الاتصال الخاص لم يكتمل.":"تعذر التحقق من الاتصال الخاص. يرجى إعادة المحاولة لاحقاً.";
  status.append(el("p",connectionText,"muted"));
 }
 newBtn.hidden=!open;trackBtn.hidden=!s.workspace_open;tabs.hidden=!open&&!s.workspace_open;
 if(s.workspace_open&&location.hash==="#track")showTracking();else if(open)showRoutes();else if(s.workspace_open)showTracking();else status.append(button("إعادة التحقق",init,"secondary"));
 }catch(error){status.replaceChildren(el("h2","تعذر الاتصال بالخدمة مؤقتاً"),el("p",error?.httpStatus===429?"توجد محاولات اتصال كثيرة حالياً. حاول مجدداً بعد دقيقة.":"لم نتمكن من التحقق من الاتصال. يرجى إعادة المحاولة."),button("إعادة تحميل الصفحة",()=>location.reload(),"secondary"));}finally{checkingService=false;}
}
// Privacy-preserving, non-diagnostic route directory. No symptom information leaves the browser.
function showSpecialtyGuide(){
 if(busy||pending||!service?.intake_open)return;
 reset();activeTab("new");
 const section=el("section",undefined,"form-section");
 section.append(button("العودة إلى الاختصاصات",showRoutes,"back-link"),el("h3","ساعدني في اختيار الاختصاص"),el("p","اختيار مبدئي وليس تشخيصاً طبياً أو تقييماً لخطورة الحالة. يمكنك تغيير الاختصاص. لا نرسل إجابات هذه الخطوة إلى خدمات خارجية.","route-intro"));
 const urgent=choice("هل توجد أعراض شديدة أو مفاجئة أو حالة إسعافية؟",[
  ["","اختر"],["yes","نعم أو لست متأكداً"],["no","لا توجد أعراض إسعافية بحسب علمي"]
 ]);
 const next=el("div"),result=el("div");result.setAttribute("aria-live","polite");section.append(urgent.wrap,next,result);
 const groups=[
  ["skin","الجلد أو الشعر أو الأظافر",["dermatology"]],
  ["teeth","الأسنان أو اللثة أو الفم",["dentistry"]],
  ["eyes","العين أو النظر",["ophthalmology"]],
  ["ent","الأذن أو الأنف أو الحنجرة",["ent"]],
  ["heart","متابعة مرض قلبي معروف غير إسعافي",["cardiology"]],
  ["neuro","متابعة أعراض عصبية غير إسعافية",["neurology"]],
  ["bones","العظام أو المفاصل",["orthopedics"]],
  ["urine","المسالك البولية",["urology"]],
  ["endocrine","السكري أو الغدد أو اضطرابات هرمونية معروفة",["endocrinology"]],
  ["mental","الصحة النفسية غير الإسعافية",["psychiatry"]],
  ["surgery","متابعة جراحة سابقة أو سؤال جراحي غير إسعافي",["general_surgery"]],
  ["oncology","متابعة الأورام",["oncology"]],
  ["meds","سؤال عن دواء أو استخدامه",["pharmacy"]],
  ["food","التغذية أو الحمية",["nutrition"]],
  ["rehab","التأهيل والعلاج الفيزيائي",["physiotherapy"]],
  ["imaging","استفسار عن تصوير طبي",["radiology"]],
  ["women","النسائية أو الحمل",["gynecology","obstetrics"]],
  ["children","استشارة تخص طفلاً",["pediatrics"]],
  ["respiratory","متابعة أعراض صدرية أو تنفسية مزمنة",["pulmonology","internal_medicine"]],
  ["digestive","المعدة والأمعاء والكبد",["gastroenterology","internal_medicine"]],
  ["kidney","متابعة مرض الكلى أو وظائفها",["nephrology","internal_medicine"]],
  ["blood","اضطرابات الدم أو فقر الدم المعروف",["hematology","internal_medicine"]],
  ["rheumatic","آلام المفاصل المزمنة أو مرض روماتيزمي",["rheumatology","orthopedics"]],
  ["infection","متابعة عدوى مشخصة غير إسعافية",["infectious_diseases","internal_medicine"]],
  ["allergy","حساسية غير إسعافية",["allergy_immunology","dermatology"]],
  ["neurosurgery","متابعة جراحة دماغ أو عمود فقري",["neurosurgery"]],
  ["vascular","متابعة أمراض الأوعية أو الدوالي المزمنة",["vascular_surgery"]],
  ["plastic","الندبات والترميم",["plastic_surgery"]],
  ["lab","استفسار عن تحليل مخبري",["laboratory_medicine","family_medicine"]],
  ["general","أعراض عامة أو غير واضحة / لا أعرف",["family_medicine","internal_medicine"]]
 ];
 const symptom=choice("ما المجال الأقرب إلى شكواك؟",[["","اختر المجال"],...groups.map(x=>[x[0],x[1]])]);
 const suggest=button("عرض الاختصاص المقترح",()=>{
  result.replaceChildren();
  if(urgent.input.value!=="no")return;
  const group=groups.find(x=>x[0]===symptom.input.value);
  if(!group){result.append(el("p","اختر المجال أولاً."));return;}
  const routes=group[2].map(id=>service.routes.find(r=>r.id===id)).filter(Boolean);
  if(!routes.length){
   result.append(el("p","الاختصاص المطلوب غير متاح للاستقبال الإلكتروني حالياً. يرجى مراجعة مقدم رعاية مناسب. لا تنتظر الاستشارة الإلكترونية عند الحاجة إلى رعاية عاجلة.","warning"));
   result.append(button("العودة إلى الاختصاصات",showRoutes,"secondary"));return;
  }
  result.append(el("h3","الاختصاص المقترح"),el("p","هذا توجيه بناءً على المجال الذي اخترته، وليس تشخيصاً أو ضماناً بأن الحالة غير إسعافية.","muted"));
  for(const route of routes)result.append(button("متابعة إلى "+route.label,()=>loadRoute(route),"primary"));
  result.append(button("اختيار اختصاص آخر",showRoutes,"secondary"));
 });
 urgent.input.addEventListener("change",()=>{
  next.replaceChildren();result.replaceChildren();symptom.input.value="";
  if(urgent.input.value==="yes"){result.append(el("p","اطلب تقييماً طبياً عاجلاً الآن إذا كانت الحالة شديدة أو مفاجئة، مثل ألم الصدر الشديد، صعوبة التنفس، فقدان الوعي، أعراض سكتة دماغية، نزف شديد أو خطر إيذاء النفس. لا تعتمد على هذا المساعد لتقييم الطوارئ.","warning"));result.append(button("اختيار اختصاص للمتابعة بعد طلب الرعاية",showRoutes,"secondary"));return;}
  if(urgent.input.value==="no")next.append(symptom.wrap,suggest);
 });
 symptom.input.addEventListener("change",()=>result.replaceChildren());
 content.append(section);
}
function showRoutes(){if(busy)return;if(pending){showNotice("هناك محاولة غير مؤكدة. ارجع إلى الطلب الأصلي وأعد إرساله دون تغيير، أو تابع بالرقم والرمز اللذين حفظتهما.");return;}reset();if(!service?.intake_open)return;activeTab("new");
 const head=el("div",undefined,"route-heading"),title=el("h2","اختر الاختصاص الطبي"),count=el("span",undefined,"route-count");head.append(title,count);
 const searchWrap=el("label",undefined,"route-search"),search=el("input");search.type="search";search.placeholder="ابحث عن اختصاص طبي...";search.setAttribute("aria-label","البحث عن اختصاص طبي");search.autocomplete="off";searchWrap.append(search);
 const directory=el("div",undefined,"route-directory"),empty=el("p","لا توجد اختصاصات مطابقة لبحثك.","route-empty");empty.hidden=true;
 const live=new Map(service.routes.map(r=>[r.id,r]));
 // Approved maternal and pediatric routes may remain unavailable until clinician readiness.
 const pendingSpecial=[{id:"gynecology",label:"النسائية"},{id:"obstetrics",label:"التوليد والحمل وما بعد الولادة"},{id:"pediatrics",label:"طب الأطفال"}].filter(r=>!live.has(r.id));
 const all=new Map([...service.routes,...pendingSpecial].map(r=>[r.id,r]));
 const groups=[
 ["الطب العام والأمراض الباطنة",["family_medicine","internal_medicine","cardiology","pulmonology","gastroenterology","nephrology","endocrinology","hematology","rheumatology","infectious_diseases","allergy_immunology","neurology","oncology"]],
 ["صحة المرأة والطفل",["gynecology","obstetrics","pediatrics"]],
 ["الاختصاصات الجراحية",["general_surgery","orthopedics","urology","neurosurgery","vascular_surgery","plastic_surgery"]],
 ["الاختصاصات الأخرى",["dermatology","ent","ophthalmology","dentistry","psychiatry"]],
 ["الخدمات الطبية المساندة",["pharmacy","nutrition","physiotherapy","radiology","laboratory_medicine"]]
 ];
 const aliases={gynecology:"نسائية نساء",obstetrics:"حمل ولادة توليد",pediatrics:"اطفال طفل رضيع",family_medicine:"عام اسرة عائلة",internal_medicine:"داخلية باطني",dermatology:"جلدية جلد",ent:"اذن انف حنجرة",dentistry:"اسنان",cardiology:"قلب",ophthalmology:"عيون عين",orthopedics:"عظام عظمية",psychiatry:"نفسي نفسية",neurology:"اعصاب عصبية",pharmacy:"صيدلة دواء ادوية",endocrinology:"غدد سكري",urology:"بولية مسالك",nutrition:"غذاء تغذية",physiotherapy:"فيزيو علاج طبيعي",pulmonology:"صدر رئة ربو تنفس",gastroenterology:"هضم معدة امعاء كبد",nephrology:"كلية كلى",hematology:"دم فقر دم",rheumatology:"روماتيزم مفاصل",infectious_diseases:"عدوى انتان",allergy_immunology:"حساسية مناعة",laboratory_medicine:"تحاليل مخبر",radiology:"تصوير اشعة",vascular_surgery:"اوعية شرايين اوردة",plastic_surgery:"ترميم تجميل",neurosurgery:"جراحة اعصاب",oncology:"سرطان اورام"};
 const sections=[],used=new Set();function group(label,ids){const section=el("section",undefined,"route-category"),heading=el("h3",label,"route-category-title"),grid=el("div",undefined,"route-grid"),cards=[];for(const id of ids){const r=all.get(id);if(!r||used.has(id))continue;used.add(id);const available=live.has(id),b=button("",()=>{if(available)loadRoute(live.get(id));},"route"),icon=el("span",undefined,"route-icon"),name=el("span",undefined,"route-label");icon.append(medicalIcon(id));name.append(el("span",r.label));if(!available){b.disabled=true;b.classList.add("route-unavailable");name.append(el("small","بانتظار توفر الطبيب","route-availability"));}b.append(icon,name);if(available){const arrow=el("span","‹","route-arrow");arrow.setAttribute("aria-hidden","true");b.append(arrow);}grid.append(b);cards.push({b,available,search:normalizeSearch(r.label+" "+(aliases[id]||""))});}if(cards.length){section.append(heading,grid);directory.append(section);sections.push({section,cards});}}
 for(const [label,ids] of groups)group(label,ids);group("اختصاصات إضافية",[...all.keys()].filter(id=>!used.has(id)));
 function filter(){const value=normalizeSearch(search.value);let shown=0,available=0;for(const {section,cards} of sections){let n=0;for(const card of cards){card.b.hidden=!card.search.includes(value);if(!card.b.hidden){n++;shown++;if(card.available)available++;}}section.hidden=n===0;}count.textContent=shown+" اختصاص · "+available+" متاح";empty.hidden=shown!==0;}search.addEventListener("input",filter);filter();
 const guide=el("div",undefined,"form-section route-guide");guide.append(el("h3","لا أعرف الاختصاص المناسب"),el("p","نساعدك في اختيار القسم الأقرب إلى شكواك.","route-intro"),button("ساعدني في اختيار الاختصاص",showSpecialtyGuide,"secondary"));content.append(head,el("p","اختر من الاختصاصات المتاحة. يظهر الاختصاص غير الجاهز بعبارة انتظار توفر الطبيب.","route-intro"),searchWrap,guide,directory,empty);
}
// Both read transports use the same approved, rate-limited guest bridge.
async function readQuestionnaire(route,method){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try{
  const url=method==="GET"?"/api/care-guest?route="+encodeURIComponent(route.id):"/api/care-guest";
  const response=await fetch(url,{method,headers:method==="POST"?{"Content-Type":"application/json"}:undefined,body:method==="POST"?JSON.stringify({action:"questionnaire",payload:{routeId:route.id}}):undefined,credentials:"omit",cache:"no-store",mode:"same-origin",redirect:"error",referrerPolicy:"strict-origin",signal:controller.signal});
  if(!response.ok){const error=Error("Questionnaire unavailable");error.httpStatus=response.status;throw error;}
  const q=await response.json();
  if(!q||q.routeId!==route.id||!Number.isSafeInteger(q.version)||q.version<route.version||!validateQuestionFields(q.schema?.fields)){const error=Error("Invalid questionnaire");error.schemaInvalid=true;throw error;}
  return q;
 }finally{clearTimeout(timer);}
}
async function loadRoute(route){
 reset();activeTab("new");const current=epoch;
 content.append(el("p","جارٍ تحميل استبيان "+route.label+"..."));
 let lastError=null,questionnaire=null;
 for(const method of ["GET","POST"]){
  try{questionnaire=await readQuestionnaire(route,method);break;}
  catch(error){
   lastError=error;if(current!==epoch)return;
   // Never retry authorization, invalid input, conflict or rate-limit decisions.
   // The alternative read transport is only for transport/server failures.
   if(error?.schemaInvalid||([400,401,403,409,429].includes(error?.httpStatus)))break;
   if(method==="GET")await new Promise(resolve=>setTimeout(resolve,450));
  }
  if(current!==epoch)return;
 }
 if(current!==epoch)return;
 if(questionnaire){
  try{renderIntake({...route,version:questionnaire.version},questionnaire);return;}
  catch{lastError={renderFailed:true};}
 }
 const msg=lastError?.httpStatus===429?"تم بلوغ حد المحاولات مؤقتاً. أعد المحاولة بعد دقيقة.":lastError?.schemaInvalid?"تعذر التحقق من إصدار استبيان "+route.label+". أعد تحميل الصفحة للحصول على أحدث نسخة.":lastError?.renderFailed?"تعذر عرض استبيان "+route.label+". أعد تحميل الصفحة لتحديث واجهة الاستشارة.":"تعذر الاتصال باستبيان "+route.label+". يمكنك إعادة المحاولة.";
 content.replaceChildren(el("p",msg),button("إعادة تحميل الاستبيان",()=>loadRoute(route),"primary"),button("العودة للاختصاصات",showRoutes,"secondary"));
}
const allowedAttachmentTypes=new Set(["image/jpeg","image/png","image/webp"]),attachmentLimit=10485760;
async function attachmentApi(op,credentials,file,requestId){
 const h={"X-Care-Operation":op};
 if(credentials){h["X-Care-Reference"]=credentials.reference;h["X-Care-Token"]=credentials.token;}
 if(file){h["Content-Type"]=file.type;h["X-Care-Size"]=String(file.size);h["X-Care-Request"]=requestId;}
 // Safari may send Origin: null on same-origin POST with no-referrer.
 // Only the public status is GET; upload and list keep strict same-origin authorization.
 const res=await fetch("/api/care-attachments",{method:op==="status"?"GET":"POST",headers:op==="status"?undefined:h,body:file??undefined,credentials:"omit",cache:"no-store",redirect:"error",mode:"same-origin",referrerPolicy:"strict-origin",signal:AbortSignal.timeout(50000)});
 if(!res.ok)throw Error("Unavailable");return res.json();
}
function attachmentPicker(){
 const wrap=el("section",undefined,"form-section attachment-picker"),title=el("h3","03  الصور والتقارير الطبية"),hint=el("p","جارٍ التحقق من جاهزية المرفقات...","muted"),input=el("input"),list=el("div");input.type="file";input.accept="image/jpeg,image/png,image/webp";input.multiple=true;input.setAttribute("aria-label","إرفاق صور أو تقارير");input.hidden=true;input.disabled=true;
 let chosen=[];
 input.addEventListener("change",()=>{const files=[...input.files];input.value="";if(files.some(f=>!allowedAttachmentTypes.has(f.type)||f.size<1||f.size>attachmentLimit)||chosen.length+files.length>5){hint.textContent="اختر حتى 5 ملفات JPG أو PNG أو WEBP، بحد 10 MB لكل ملف.";return;}chosen.push(...files.map(file=>({file,id:crypto.randomUUID()})));paint();});
 function paint(){list.replaceChildren();for(const item of chosen){const row=el("div",undefined,"attachment-row");row.append(el("span",item.file.name+" · "+(item.file.size/1048576).toFixed(2)+" MB"),button("إزالة",()=>{if(busy)return;chosen=chosen.filter(x=>x!==item);paint();},"secondary"));list.append(row);}hint.textContent="اختياري. حتى 5 ملفات، 10 MB لكل ملف. تُرسل بعد تسجيل الاستشارة وتُتاح للطبيب المخوّل. صوّر التقرير الطبي إذا كان بصيغة PDF.";}
 const retry=button("إعادة التحقق من المرفقات",()=>void init(),"secondary");retry.hidden=true;wrap.append(title,hint,input,list,retry);
 let checking=false;
 async function init(){if(checking)return;checking=true;retry.hidden=true;hint.textContent="جارٍ التحقق من جاهزية المرفقات...";try{const result=await attachmentApi("status");if(result.available===true){input.hidden=false;input.disabled=false;paint();}else{hint.textContent="رفع المرفقات غير متاح حالياً. يمكنك إعادة المحاولة دون فقدان إجاباتك.";retry.hidden=false;}}catch{hint.textContent="تعذر الاتصال بخدمة المرفقات. أعد المحاولة دون فقدان إجاباتك.";retry.hidden=false;}finally{checking=false;}}
 void init();
 return {wrap,items:()=>chosen.slice(),clear:()=>{chosen=[];list.replaceChildren();}};
}
async function uploadSelected(items,credentials,container){
 if(!items.length)return;
 const heading=el("strong","حالة المرفقات"),results=el("div",undefined,"attachment-results");container.append(heading,results);
 for(const {file,id} of items){
  const status=el("p",file.name+" — جارٍ الإرسال...","attachment-row");results.append(status);
  try{const result=await attachmentApi("upload",credentials,file,id);if(result.state!=="unscanned")throw Error("Unavailable");status.textContent=file.name+" — تم حفظ الصورة وإتاحتها للطبيب المخوّل.";}
  catch{status.textContent=file.name+" — لم يتأكد الرفع. راجع المرفقات من صفحة المتابعة قبل إعادة المحاولة.";}
 }
}
function mountTrackingAttachments(container,credentials,status,stillCurrent){
 const section=el("section",undefined,"form-section attachment-picker");section.append(el("h3","المرفقات الطبية"));const state=el("p","جارٍ تحميل حالة الملفات...","muted"),list=el("div");section.append(state,list);container.append(section);
 async function refresh(){
  try{const d=await attachmentApi("list",credentials);if(!stillCurrent())return;list.replaceChildren();const names={pending:"بانتظار الفحص",clean:"متاح للطبيب",unscanned:"متاح للطبيب — دون فحص مضاد الفيروسات",rejected:"لم يجتز الفحص",incomplete:"لم يكتمل رفعه"};const files=Array.isArray(d.files)?d.files:[];state.textContent=files.length?"المرفقات المسجلة: "+files.length:"لا توجد مرفقات مسجلة.";for(const f of files){list.append(el("p",(f.type==="application/pdf"?"تقرير PDF":"صورة طبية")+" · "+(f.size/1048576).toFixed(2)+" MB — "+(names[f.state]??"غير متاح"),"attachment-row"));}return files.length;}
  catch{if(stillCurrent())state.textContent="تعذر التحقق من حالة المرفقات.";return null;}
 }
 void (async()=>{const count=await refresh();if(!stillCurrent()||!["queued","assigned","in_review","needs_info","answered"].includes(status))return;try{const s=await attachmentApi("status");if(!stillCurrent()||s.available!==true||count===null||count>=5)return;const picker=attachmentPicker();picker.wrap.querySelector("h3").textContent="إضافة مرفقات جديدة";section.append(picker.wrap);const send=button("رفع الملفات المحددة",async()=>{if(busy||!stillCurrent())return;const items=picker.items();if(!items.length||items.length+count>5){showNotice("تحقق من عدد الملفات المحددة.");return;}busy=true;send.disabled=true;try{await uploadSelected(items,credentials,section);picker.clear();await refresh();}finally{busy=false;send.disabled=false;}},"primary");section.append(send);}catch{/* remain read-only */}})();
}
function renderIntake(route,q){
 const child=route.id==="pediatrics",special=["gynecology","obstetrics","pediatrics"].includes(route.id),safeAnswer="لا توجد أي من هذه العلامات";
 content.replaceChildren(button("‹ العودة إلى الاختصاصات",showRoutes,"back-link"),el("h2",route.label),el("p",child?"يقدم الطلب الولي القانوني البالغ للطفل فقط. يمكنه اختيار الرد عبر المنصة أو واتساب وإرفاق الصور الطبية ذات الصلة بموافقته.":"التقديم الذاتي للبالغين فقط. أجب عن الأسئلة دون معلومات غير ضرورية.","muted"),el("p",waitingNote,"waiting-note"));
 if(special&&!q.schema.fields.some(f=>f.key==="special_red_flags"&&f.required&&f.type==="single"&&f.options?.includes(safeAnswer))){showNotice("تعذر التحقق من استبيان السلامة. راجع مقدم الرعاية.");return;}
 const fields=el("div",undefined,"fields"),name=field(child?"اسم الطفل الكامل":"الاسم الكامل"),dob=field(child?"تاريخ ميلاد الطفل":"تاريخ الميلاد","date"),sex=choice("الجنس",[["","اختر"],["female","أنثى"],["male","ذكر"],["prefer_not","أفضل عدم الإجابة"]]),country=field("الدولة","text",100),city=field("المدينة","text",100),channel=choice("طريقة الرد",child?[["platform","من خلال الموقع — ولي الأمر"],["whatsapp","واتساب ولي الأمر بموافقته"]]:[["platform","من خلال الموقع"],["whatsapp","واتساب بموافقتي"]]),phone=field(child?"رقم واتساب ولي الأمر مع رمز الدولة":"رقم واتساب مع رمز الدولة","tel",16),wa=check(child?"أوافق بصفتي الولي القانوني على تواصل الطبيب معي عبر واتساب لهذا الطلب فقط.":"أوافق على تواصل الطبيب عبر واتساب لهذا الطلب فقط.");
 const today=new Date(),adultCutoff=new Date(today);adultCutoff.setFullYear(adultCutoff.getFullYear()-18);const minChild=new Date(adultCutoff);minChild.setDate(minChild.getDate()+1);dob.input.max=(child?today:adultCutoff).toISOString().slice(0,10);if(child)dob.input.min=minChild.toISOString().slice(0,10);const ageInfo=el("small","يُحسب العمر تلقائياً من تاريخ الميلاد.");dob.wrap.append(ageInfo);dob.input.addEventListener("input",()=>{const p=dob.input.value.split("-").map(Number),now=new Date();let age=now.getFullYear()-p[0];if(now.getMonth()+1<p[1]||(now.getMonth()+1===p[1]&&now.getDate()<p[2]))age--;ageInfo.textContent=dob.input.value&&Number.isInteger(age)&&age>=0&&age<=125?"العمر: "+age+" سنة":"يُحسب العمر تلقائياً من تاريخ الميلاد.";});phone.input.dir="ltr";phone.wrap.hidden=wa.wrap.hidden=true;channel.input.onchange=()=>{phone.wrap.hidden=wa.wrap.hidden=channel.input.value!=="whatsapp";wa.input.checked=false;};
 const questions=q.schema.fields.map(questionField);const byKey=new Map(questions.map(x=>[x.q.key,x]));function refreshQuestions(){for(const x of questions){const c=x.q.showIf,source=c&&byKey.get(c.key);x.wrap.hidden=!!c&&(!source||source.wrap.hidden||source.value()!==c.equals);if(x.wrap.hidden)x.clear();}}for(const x of questions){x.wrap.addEventListener("input",refreshQuestions);x.wrap.addEventListener("change",refreshQuestions);}refreshQuestions();const identity=el("div",undefined,"form-section"),identityGrid=el("div",undefined,"identity-grid");identityGrid.append(name.wrap,dob.wrap,sex.wrap,country.wrap,city.wrap);identity.append(el("h3",child?"01  بيانات الطفل المريض":"01  بيانات المريض"),identityGrid);
 const clinical=el("div",undefined,"form-section"),guardian=el("div",undefined,"form-section"),safety=el("div",undefined,"form-section"),flag=byKey.get("special_red_flags"),guardConsent=byKey.get("guardian_consent");
 const mode=choice("نوع الطلب",[["","اختر"],["no","استشارة غير إسعافية"],["followup_after_seeking_care","متابعة عاجلة بعد طلب الرعاية الإسعافية"]]),urgentCare=check("طلبت بالفعل الرعاية الإسعافية المباشرة، وأرسل طلب متابعة إضافياً دون تأخير الرعاية أو انتظار رد إلكتروني."),urgentWarning=el("p","اطلب المساعدة الطبية المحلية فوراً. لا تنتظر استجابة ميدلايف ولا تؤخر طلب الإسعاف لتعبئة النموذج. يمكنك إرسال طلب متابعة إضافي بعد طلب الرعاية، وسيُنبّه فريق الإدارة العامة. لا يوجد ضمان لزمن الاستجابة.","warning");
 safety.append(el("h3","نوع الاستشارة"));
 if(special)safety.append(el("p","وجود علامات الخطورة أو الشك بها يستدعي تقييماً مباشراً عاجلاً.","warning"),flag.wrap);
 safety.append(mode.wrap,urgentWarning,urgentCare.wrap);content.append(safety);
 if(child){guardian.append(el("h3","بيانات الولي القانوني والموافقة الخاصة بالطفل"),...questions.filter(x=>x.q.key.startsWith("guardian_")).map(x=>x.wrap));if(!guardConsent||!byKey.get("guardian_dob")||!byKey.get("guardian_relation")||!byKey.get("guardian_name")){showNotice("استبيان ولي الأمر غير مكتمل.");return;}}
 clinical.append(el("h3","02  القصة المرضية"),...questions.filter(x=>x.q.key!=="special_red_flags"&&!x.q.key.startsWith("guardian_")).map(x=>x.wrap));
 const attachments=attachmentPicker(),communication=el("div",undefined,"form-section");
 if(child){const approval=byKey.get("guardian_attachments");if(!approval){showNotice("تعذر التحقق من موافقة المرفقات.");return;}const refresh=()=>{const allowed=approval.value()==="أوافق على إرفاق الصور الطبية";attachments.wrap.hidden=!allowed;if(!allowed)attachments.clear();};approval.wrap.addEventListener("change",refresh);refresh();attachments.wrap.prepend(el("p","أرفق صوراً طبية ضرورية فقط، ولا ترفق صوراً حميمة أو صور أشخاص آخرين.","waiting-note"));}
 if(special&&!child)attachments.wrap.prepend(el("p","أرفقي التقارير الطبية ذات الصلة فقط. لا ترفقي صوراً حميمة أو صوراً تظهر أشخاصاً آخرين.","waiting-note"));
 communication.append(el("h3","04  طريقة التواصل"),channel.wrap,phone.wrap,wa.wrap);
 if(child)fields.append(guardian);fields.append(identity,clinical,attachments.wrap,communication);
 const consent=check("قرأت سياسة الخصوصية وأوافق عليها."),urgent=check("أفهم أن الاستشارة الإلكترونية لا تغني عن الفحص المباشر، ولن أنتظر الرد عند وجود أعراض عاجلة.");
 const policy=el("p",service.privacy_text,"privacy-copy"),receipt=el("div",undefined,"receipt");receipt.hidden=true;const policyHeading=el("h3",child?"سياسة الخصوصية العامة — مع ملحق ولي الأمر أعلاه":"سياسة الخصوصية");
 const submit=button("إرسال الاستشارة",async()=>{
 if(busy)return;
 if(!mode.input.value||(special&&!flag?.value())||(special&&flag.value()!==safeAnswer&&mode.input.value!=="followup_after_seeking_care")||(mode.input.value==="followup_after_seeking_care"&&!urgentCare.input.checked)){showNotice("اختر نوع الطلب. عند وجود علامات خطورة اطلب الرعاية المباشرة أولاً ولا تنتظر الرد.");return;}
 if(child&&(guardConsent?.value()!=="أوافق بصفتي الولي القانوني"||!byKey.get("guardian_dob")?.value()||byKey.get("guardian_dob").value()>adultCutoff.toISOString().slice(0,10)||!dob.input.value||dob.input.value<dob.input.min)){showNotice("يتطلب المسار بيانات طفل دون 18 سنة وموافقة ولي أمر قانوني بالغ.");return;}
 const payload={routeId:route.id,version:q.version,answers:Object.fromEntries(questions.filter(x=>!x.wrap.hidden&&x.value()).map(x=>[x.q.key,x.value()])),privacyVersion:service.consent_version,privacyAccepted:consent.input.checked,urgent:urgent.input.checked?mode.input.value:"unknown",fullName:name.input.value.trim(),dateOfBirth:dob.input.value,sex:sex.input.value,country:country.input.value.trim(),city:city.input.value.trim(),phone:channel.input.value==="whatsapp"?phone.input.value.trim():null,preferredChannel:channel.input.value,whatsappConsent:channel.input.value==="whatsapp"&&wa.input.checked};
 if(!consent.input.checked||!urgent.input.checked||payload.fullName.length<2||!payload.dateOfBirth||payload.dateOfBirth>dob.input.max||!payload.sex||payload.country.length<2||!payload.city||questions.some(x=>!x.wrap.hidden&&x.q.required&&!x.value())||(payload.preferredChannel==="whatsapp"&&(!payload.whatsappConsent||!/^\+[1-9][0-9]{7,14}$/.test(payload.phone)))){showNotice("أكمل المعلومات المطلوبة والموافقات.");return;}
 const snapshot=JSON.stringify(payload);if(pending&&pending.snapshot!==snapshot){showNotice("لا تغيّر البيانات أثناء إعادة محاولة غير مؤكدة.");return;}
 if(!pending){const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");pending={reference:crypto.randomUUID(),token,snapshot};}
 const credentials={reference:pending.reference,token:pending.token};
 receipt.hidden=false;receipt.replaceChildren(el("strong","احفظ بيانات المتابعة الآن، حتى لو انقطع الاتصال."),el("span","الرقم المرجعي"),el("code",credentials.reference),el("span","الرمز السري"),el("code",credentials.token),el("p","لا تشارك الرمز. لا نحفظه في المتصفح أو نضعه في رابط الصفحة."));
 busy=true;submit.disabled=true;newBtn.disabled=trackBtn.disabled=true;showNotice("جارٍ إرسال الاستشارة...");
 try{const r=await api("submit",payload,credentials);if(r.reference!==credentials.reference||!labels[r.status])throw Error("Unconfirmed");const files=attachments.items();pending=null;fields.remove();safety.remove();policyHeading.remove();policy.remove();consent.wrap.remove();urgent.wrap.remove();submit.remove();showNotice("تم تأكيد تسجيل الطلب: "+labels[r.status]);receipt.prepend(el("strong","تم تسجيل استشارتك"));if(payload.urgent==="followup_after_seeking_care")receipt.append(el("p","تم تسجيل طلب متابعة عاجلة لإشعار الإدارة العامة. تابع الرعاية الإسعافية المباشرة ولا تنتظر رداً إلكترونياً.","warning"));if(r.status==="queued")receipt.append(el("p",waitingNote));receipt.append(button("متابعة الطلب",()=>showTracking(credentials),"secondary"));if(files.length){showNotice("تم تسجيل الاستشارة، جارٍ إرسال المرفقات...");await uploadSelected(files,credentials,receipt);showNotice("تم تسجيل الاستشارة. راجع حالة كل مرفق أدناه.");}}
 catch{showNotice("لم يتم تأكيد الإرسال. احتفظ بالرمز والرقم وأعد المحاولة بنفس البيانات، أو تحقق من المتابعة.");}
 finally{busy=false;submit.disabled=false;newBtn.disabled=trackBtn.disabled=false;}
 });
 content.append(fields,policyHeading,policy,consent.wrap,urgent.wrap,submit,receipt);
 function refreshSafety(){const answered=!special||!!flag.value(),risk=special&&answered&&flag.value()!==safeAnswer;if(risk)mode.input.value="followup_after_seeking_care";mode.input.disabled=!!risk;mode.wrap.hidden=!answered;const followup=mode.input.value==="followup_after_seeking_care";urgentWarning.hidden=!answered||!followup;urgentCare.wrap.hidden=!answered||!followup;const ok=answered&&!!mode.input.value&&(!followup||urgentCare.input.checked);for(const node of [fields,policyHeading,policy,consent.wrap,urgent.wrap,submit])node.hidden=!ok;if(!ok){consent.input.checked=false;urgent.input.checked=false;}if(!followup)urgentCare.input.checked=false;}
 if(special)flag.wrap.addEventListener("change",()=>{urgentCare.input.checked=false;refreshSafety();});
 mode.input.addEventListener("change",()=>{urgentCare.input.checked=false;refreshSafety();});urgentCare.input.addEventListener("change",refreshSafety);refreshSafety();
}
function showTracking(initial){if(busy)return;reset();if(!service?.workspace_open)return;activeTab("track");const reference=field("الرقم المرجعي","text",36),secret=field("رمز المتابعة السري","password",64);reference.input.dir=secret.input.dir="ltr";reference.input.value=initial?.reference??"";secret.input.value=initial?.token??"";const details=el("div");let selected=null;
 const open=button("عرض الاستشارة",async()=>{if(busy)return;const c={reference:reference.input.value.trim().toLowerCase(),token:secret.input.value.trim().toLowerCase()};if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(c.reference)||!/^[0-9a-f]{64}$/.test(c.token)){showNotice("تحقق من الرقم المرجعي والرمز السري.");return;}busy=true;open.disabled=true;details.replaceChildren();showNotice("جارٍ التحقق...");try{const d=await api("read",{},c);if(d.reference!==c.reference||!labels[d.status]||!Array.isArray(d.messages)||!d.messages.every(m=>typeof m.body==="string"&&["patient","provider","supervisor"].includes(m.role)))throw Error("Invalid");selected=c;details.append(el("h3",labels[d.status]));mountTrackingAttachments(details,c,d.status,()=>selected===c&&details.isConnected);if(!d.messages.length)details.append(el("p","لا توجد رسائل بعد."));for(const m of d.messages){const box=el("div",undefined,"message-box");box.append(el("strong",m.role==="patient"?"أنت":"الفريق الطبي"),el("p",m.body));details.append(box);}if(d.status==="needs_info"){const reply=field("المعلومات الإضافية","textarea",12000);details.append(reply.wrap,button("إرسال الرد",()=>action("reply",{body:reply.input.value.trim()})));}if(["queued","assigned","in_review","needs_info"].includes(d.status))details.append(button("إلغاء الطلب",()=>{if(confirm("هل تريد إلغاء الاستشارة؟"))action("cancel");},"secondary"));details.append(button("سحب موافقة واتساب",()=>{if(confirm("تأكيد إلغاء موافقة واتساب لهذا الطلب؟"))action("withdraw_whatsapp");},"secondary"));showNotice("");}catch{selected=null;showNotice("تعذر فتح الاستشارة. تحقق من الرقم والرمز أو من جاهزية الخدمة.");}finally{busy=false;open.disabled=false;}});
 async function action(a,p={}){if(busy||!selected)return;busy=true;try{const d=await api(a,p,selected);if(d.ok!==true)throw Error("Unconfirmed");showNotice("تم تسجيل الإجراء. حدّث تفاصيل الطلب.");details.replaceChildren();}catch{showNotice("لم يتم تأكيد الإجراء. حدّث الطلب قبل المحاولة.");}finally{busy=false;}}
 content.append(el("h2","متابعة الاستشارة"),reference.wrap,secret.wrap,open,details,button("إخفاء البيانات",()=>{if(busy)return;selected=null;reference.input.value=secret.input.value="";details.replaceChildren();showNotice("");},"secondary"));
}
newBtn.addEventListener("click",showRoutes);trackBtn.addEventListener("click",()=>showTracking());void init();
