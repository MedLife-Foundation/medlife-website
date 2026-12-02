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
function showNotice(text){notice.textContent=text;}
function reset(){epoch++;content.replaceChildren();showNotice("");}
async function api(action,payload={},credentials){
 const request={action,payload,...(credentials||{})};
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),10000);
 try{const res=await fetch("/api/care-guest",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(request),credentials:"omit",cache:"no-store",redirect:"error",mode:"same-origin",referrerPolicy:"strict-origin",signal:controller.signal});
 if(!res.ok)throw Error("Unavailable");return await res.json();}finally{clearTimeout(timeout);}
}
async function init(){
 reset();service=null;tabs.hidden=true;status.replaceChildren(el("h2","جارٍ التحقق من جاهزية الخدمة"));
 try{const s=await api("status");if(!s||typeof s.intake_open!=="boolean"||typeof s.workspace_open!=="boolean"||!Array.isArray(s.routes))throw Error("Invalid");
 service=s;const open=s.intake_open&&s.workspace_open&&s.routes.length>0&&typeof s.privacy_text==="string"&&s.privacy_text.trim().length>=100&&typeof s.consent_version==="string";
 status.replaceChildren(el("h2",open?"أهلاً بك في MedLife Care":"الخدمة قيد التجهيز"),el("p",open?"لا تحتاج إلى حساب. احتفظ برمز المتابعة السري الخاص بك.":"استقبال الاستشارات الفعلية غير متاح حالياً. لا تدخل أو ترسل معلومات صحية إلى قنوات غير معتمدة."));
 if(!open){
  const connectionText=s.connection==="verified"?"تم التحقق من الاتصال الآمن. استقبال الطلبات بانتظار اعتماد الإطلاق.":s.connection==="status_only"?"تم التحقق من حالة الخدمة؛ الاتصال الخاص لم يكتمل.":"تعذر التحقق من الاتصال الخاص. يرجى إعادة المحاولة لاحقاً.";
  status.append(el("p",connectionText,"muted"));
 }
 newBtn.hidden=!open;trackBtn.hidden=!s.workspace_open;tabs.hidden=!open&&!s.workspace_open;
 if(open)showRoutes();else if(s.workspace_open)showTracking();else status.append(button("إعادة التحقق",init,"secondary"));
 }catch{status.replaceChildren(el("h2","تعذر التحقق من جاهزية الخدمة"),el("p","لم يتم فتح نموذج الاستشارة."),button("إعادة المحاولة",init,"secondary"));}
}
function showRoutes(){if(busy)return;if(pending){showNotice("هناك محاولة غير مؤكدة. ارجع إلى الطلب الأصلي وأعد إرساله دون تغيير، أو تابع بالرقم والرمز اللذين حفظتهما.");return;}reset();if(!service?.intake_open)return;content.append(el("h2","اختر الاختصاص الطبي"));const grid=el("div",undefined,"route-grid");for(const r of service.routes){grid.append(button(r.label,()=>loadRoute(r),"route"));}content.append(grid);}
async function loadRoute(route){reset();const current=epoch;content.append(el("p","جارٍ تحميل الاستبيان المعتمد..."));try{const q=await api("questionnaire",{routeId:route.id});if(current!==epoch)return;if(q.routeId!==route.id||q.version!==route.version||!Array.isArray(q.schema?.fields)||q.schema.fields.length<1||q.schema.fields.length>60||!q.schema.fields.every(x=>typeof x.key==="string"&&/^[a-z][a-z0-9_]{0,63}$/.test(x.key)&&typeof x.label==="string"&&typeof x.required==="boolean")||new Set(q.schema.fields.map(x=>x.key)).size!==q.schema.fields.length||!q.schema.fields.some(x=>x.key==="complaint"&&x.required))throw Error("Invalid");renderIntake(route,q);}catch{if(current===epoch)content.replaceChildren(el("p","تعذر تحميل الاستبيان المعتمد."),button("العودة للاختصاصات",showRoutes,"secondary"));}}
function renderIntake(route,q){
 content.replaceChildren(el("h2",route.label),el("p","التقديم الذاتي للبالغين فقط. أجب عن الأسئلة دون معلومات غير ضرورية."),el("p",waitingNote));
 const fields=el("div",undefined,"fields"),name=field("الاسم الكامل"),dob=field("تاريخ الميلاد","date"),sex=choice("الجنس",[["","اختر"],["female","أنثى"],["male","ذكر"],["prefer_not","أفضل عدم الإجابة"]]),country=field("الدولة","text",100),city=field("المدينة","text",100),channel=choice("طريقة الرد",[["platform","من خلال الموقع"],["whatsapp","واتساب بموافقتي"]]),phone=field("رقم واتساب مع رمز الدولة","tel",16),wa=check("أوافق على تواصل الطبيب عبر واتساب لهذا الطلب فقط.");
 const today=new Date();today.setFullYear(today.getFullYear()-18);dob.input.max=today.toISOString().slice(0,10);phone.input.dir="ltr";phone.wrap.hidden=wa.wrap.hidden=true;channel.input.onchange=()=>{phone.wrap.hidden=wa.wrap.hidden=channel.input.value!=="whatsapp";wa.input.checked=false;};
 const questions=q.schema.fields.map(x=>({q:x,...field(x.label+(x.required?" *":""),"textarea",1500)}));fields.append(name.wrap,dob.wrap,sex.wrap,country.wrap,city.wrap,...questions.map(x=>x.wrap),channel.wrap,phone.wrap,wa.wrap);
 const consent=check("قرأت سياسة الخصوصية وأوافق عليها."),urgent=check("أؤكد أن الطلب غير إسعافي وأنني لن أنتظر الرد عند ظهور أعراض عاجلة.");
 const policy=el("p",service.privacy_text,"privacy-copy"),receipt=el("div",undefined,"receipt");receipt.hidden=true;
 const submit=button("إرسال الاستشارة",async()=>{
 if(busy)return;
 const payload={routeId:route.id,version:q.version,answers:Object.fromEntries(questions.filter(x=>x.input.value.trim()).map(x=>[x.q.key,x.input.value.trim()])),privacyVersion:service.consent_version,privacyAccepted:consent.input.checked,urgent:urgent.input.checked?"no":"unknown",fullName:name.input.value.trim(),dateOfBirth:dob.input.value,sex:sex.input.value,country:country.input.value.trim(),city:city.input.value.trim(),phone:channel.input.value==="whatsapp"?phone.input.value.trim():null,preferredChannel:channel.input.value,whatsappConsent:channel.input.value==="whatsapp"&&wa.input.checked};
 if(!consent.input.checked||!urgent.input.checked||payload.fullName.length<2||!payload.dateOfBirth||payload.dateOfBirth>dob.input.max||!payload.sex||payload.country.length<2||!payload.city||questions.some(x=>x.q.required&&!x.input.value.trim())||(payload.preferredChannel==="whatsapp"&&(!payload.whatsappConsent||!/^\+[1-9][0-9]{7,14}$/.test(payload.phone)))){showNotice("أكمل المعلومات المطلوبة والموافقات.");return;}
 const snapshot=JSON.stringify(payload);if(pending&&pending.snapshot!==snapshot){showNotice("لا تغيّر البيانات أثناء إعادة محاولة غير مؤكدة.");return;}
 if(!pending){const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");pending={reference:crypto.randomUUID(),token,snapshot};}
 const credentials={reference:pending.reference,token:pending.token};
 receipt.hidden=false;receipt.replaceChildren(el("strong","احفظ بيانات المتابعة الآن، حتى لو انقطع الاتصال."),el("span","الرقم المرجعي"),el("code",credentials.reference),el("span","الرمز السري"),el("code",credentials.token),el("p","لا تشارك الرمز. لا نحفظه في المتصفح أو نضعه في رابط الصفحة."));
 busy=true;submit.disabled=true;newBtn.disabled=trackBtn.disabled=true;showNotice("جارٍ إرسال الاستشارة...");
 try{const r=await api("submit",payload,credentials);if(r.reference!==credentials.reference||!labels[r.status])throw Error("Unconfirmed");pending=null;fields.remove();policy.remove();consent.wrap.remove();urgent.wrap.remove();submit.remove();showNotice("تم تأكيد تسجيل الطلب: "+labels[r.status]);receipt.prepend(el("strong","تم تسجيل استشارتك"));if(r.status==="queued")receipt.append(el("p",waitingNote));receipt.append(button("متابعة الطلب",()=>showTracking(credentials),"secondary"));}
 catch{showNotice("لم يتم تأكيد الإرسال. احتفظ بالرمز والرقم وأعد المحاولة بنفس البيانات، أو تحقق من المتابعة.");}
 finally{busy=false;submit.disabled=false;newBtn.disabled=trackBtn.disabled=false;}
 });
 content.append(fields,el("h3","سياسة الخصوصية"),policy,consent.wrap,urgent.wrap,el("p","إرفاق التقارير غير متاح حتى استكمال الحماية الخاصة بالملفات.","muted"),submit,receipt);
}
function showTracking(initial){if(busy)return;reset();if(!service?.workspace_open)return;const reference=field("الرقم المرجعي","text",36),secret=field("رمز المتابعة السري","password",64);reference.input.dir=secret.input.dir="ltr";reference.input.value=initial?.reference??"";secret.input.value=initial?.token??"";const details=el("div");let selected=null;
 const open=button("عرض الاستشارة",async()=>{if(busy)return;const c={reference:reference.input.value.trim().toLowerCase(),token:secret.input.value.trim().toLowerCase()};if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(c.reference)||!/^[0-9a-f]{64}$/.test(c.token)){showNotice("تحقق من الرقم المرجعي والرمز السري.");return;}busy=true;open.disabled=true;details.replaceChildren();showNotice("جارٍ التحقق...");try{const d=await api("read",{},c);if(d.reference!==c.reference||!labels[d.status]||!Array.isArray(d.messages)||!d.messages.every(m=>typeof m.body==="string"&&["patient","provider","supervisor"].includes(m.role)))throw Error("Invalid");selected=c;details.append(el("h3",labels[d.status]));if(!d.messages.length)details.append(el("p","لا توجد رسائل بعد."));for(const m of d.messages){const box=el("div",undefined,"message-box");box.append(el("strong",m.role==="patient"?"أنت":"الفريق الطبي"),el("p",m.body));details.append(box);}if(d.status==="needs_info"){const reply=field("المعلومات الإضافية","textarea",12000);details.append(reply.wrap,button("إرسال الرد",()=>action("reply",{body:reply.input.value.trim()})));}if(["queued","assigned","in_review","needs_info"].includes(d.status))details.append(button("إلغاء الطلب",()=>{if(confirm("هل تريد إلغاء الاستشارة؟"))action("cancel");},"secondary"));details.append(button("سحب موافقة واتساب",()=>{if(confirm("تأكيد إلغاء موافقة واتساب لهذا الطلب؟"))action("withdraw_whatsapp");},"secondary"));showNotice("");}catch{selected=null;showNotice("تعذر فتح الاستشارة. تحقق من الرقم والرمز أو من جاهزية الخدمة.");}finally{busy=false;open.disabled=false;}});
 async function action(a,p={}){if(busy||!selected)return;busy=true;try{const d=await api(a,p,selected);if(d.ok!==true)throw Error("Unconfirmed");showNotice("تم تسجيل الإجراء. حدّث تفاصيل الطلب.");details.replaceChildren();}catch{showNotice("لم يتم تأكيد الإجراء. حدّث الطلب قبل المحاولة.");}finally{busy=false;}}
 content.append(el("h2","متابعة الاستشارة"),reference.wrap,secret.wrap,open,details,button("إخفاء البيانات",()=>{if(busy)return;selected=null;reference.input.value=secret.input.value="";details.replaceChildren();showNotice("");},"secondary"));
}
newBtn.addEventListener("click",showRoutes);trackBtn.addEventListener("click",()=>showTracking());void init();
