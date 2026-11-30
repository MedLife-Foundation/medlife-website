import {PATIENT_ROUTES,getQuestions,effectiveRoute,validateIntake,addFileMetadata,buildDemoReceipt} from "./intake-model.mjs";
const workspace=document.querySelector("#workspace");
const intakeTab=document.querySelector("#intake-tab");
const trackingTab=document.querySelector("#tracking-tab");
let data=fresh(),step=0,view="intake",receipt=null,notice="";
function fresh(){return {urgent:"",route:"",stage:"",marital:"",fertility:false,answers:{},files:[],consent:false};}
const steps=["السلامة","الاختصاص","الاستبيان","المرفقات","المراجعة"];
const routeLabel=id=>PATIENT_ROUTES.find(r=>r.id===id)?.label??"";
const obgyn=()=>["gynecology","obstetrics"].includes(data.route);
function el(tag,text="",cls=""){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;}
function append(parent,...children){parent.append(...children);return parent;}
function button(label,handler,cls="secondary",disabled=false){const b=el("button",label,cls);b.type="button";b.disabled=disabled;b.addEventListener("click",handler);return b;}
function selectField(label,values,value,onChange){const l=el("label",label,"field");const s=el("select");for(const [id,name] of values){const o=el("option",name);o.value=id;s.append(o);}s.value=value;s.addEventListener("change",()=>onChange(s.value));l.append(s);return l;}
function checkbox(label,checked,onChange){const l=el("label","","check");const i=el("input");i.type="checkbox";i.checked=checked;i.addEventListener("change",()=>onChange(i.checked));return append(l,i,el("span",label));}
function currentQuestions(){return getQuestions(data.route,data.stage,data.fertility);}
function prune(){const keys=new Set(currentQuestions().map(q=>q.key));data.answers=Object.fromEntries(Object.entries(data.answers).filter(([k])=>keys.has(k)));}
function showNotice(message){notice=message;const n=workspace.querySelector(".notice");if(n)n.textContent=message;}
function changeStep(n){step=n;notice="";render();workspace.querySelector("h2")?.focus();}
function next(){
 if(step===0&&data.urgent!=="no"){showNotice("لا يمكن المتابعة في هذه المعاينة عند وجود حالة عاجلة أو عدم التأكد.");return;}
 if(step===1&&!data.route){showNotice("اختر الاختصاص أولاً.");return;}
 if(step===2&&(!effectiveRoute(data.route,data.stage)||!String(data.answers.complaint||"").trim())){showNotice("أكمل نوع الحالة والشكوى التجريبية الأساسية.");return;}
 changeStep(Math.min(4,step+1));
}
function render(){
 workspace.replaceChildren();
 intakeTab.setAttribute("aria-pressed",String(view==="intake"));
 trackingTab.setAttribute("aria-pressed",String(view==="tracking"));
 if(view==="tracking"){renderTracking();return;}
 const progress=el("ol","","progress");
 steps.forEach((label,i)=>{const item=el("li",String(i+1)+" · "+label,i<step?"done":"");if(i===step)item.setAttribute("aria-current","step");progress.append(item);});
 workspace.append(progress);
 const title=el("h2",["السلامة أولاً","اختر نوع الاستشارة","الاستبيان المخصص","الصور والتقارير","مراجعة الطلب التجريبي"][step]);title.tabIndex=-1;workspace.append(title);
 if(step===0)renderSafety();
 if(step===1)renderRoutes();
 if(step===2)renderQuestions();
 if(step===3)renderAttachments();
 if(step===4)renderReview();
 const status=el("p",notice,"notice");status.setAttribute("role","status");workspace.append(status);
 const actions=el("div","","actions");
 actions.append(button(step===0?"إعادة ضبط":"السابق",()=>{if(step===0){data=fresh();notice="";render();}else changeStep(step-1);}));
 if(step<4)actions.append(button("التالي",next,"primary",step===0&&data.urgent!=="no"));
 else actions.append(button("إنشاء طلب تجريبي",()=>{const error=validateIntake(data);if(error){showNotice("تحقق من الاختصاص والشكوى والموافقة قبل إنشاء المثال.");return;}receipt=buildDemoReceipt(data);data=fresh();step=0;view="tracking";notice="";render();},"primary"));
 workspace.append(actions);
}
function renderSafety(){
 workspace.append(el("p","هذا المسار مخصص لتجربة استشارة غير إسعافية، وليس للتشخيص أو تقييم الخطورة.","muted"));
 workspace.append(selectField("هل الحالة التي تحاكيها طارئة أو تحتاج إلى مساعدة عاجلة الآن؟",[["","اختر إجابة"],["no","لا — مثال غير إسعافي"],["yes","نعم"],["unsure","غير متأكد"]],data.urgent,v=>{data.urgent=v;notice="";render();}));
 if(data.urgent==="yes"||data.urgent==="unsure")workspace.append(el("p","لا تنتظر استشارة إلكترونية عند وجود أعراض شديدة أو احتمال طارئ. تواصل فوراً مع خدمات الطوارئ المحلية أو أقرب جهة طبية. هذا الاختبار لا يحدد درجة الإلحاح طبياً.","danger"));
}
function renderRoutes(){
 workspace.append(el("p","هذه 17 مساراً تجريبياً مبنية على الاختصاصات الموجودة في القسم، وليست إعلاناً عن توفر الخدمة.","muted"));
 const grid=el("div","","route-grid");
 for(const r of PATIENT_ROUTES){const b=button(r.label,()=>{if(data.route!==r.id){data.route=r.id;data.stage="";data.marital="";data.fertility=false;data.answers={};data.files=[];data.consent=false;receipt=null;}render();},"route");b.setAttribute("aria-pressed",String(data.route===r.id));grid.append(b);}workspace.append(grid);
}
function renderQuestions(){
 workspace.append(el("p","الأسئلة مسودات للمراجعة الطبية. استخدم إجابات وهمية فقط.","muted"));
 const fields=el("div","","fields");
 if(obgyn()){
 fields.append(selectField("الحالة الاجتماعية (اختياري)",[["","أفضل عدم الإجابة"],["married","متزوجة"],["single","غير متزوجة"],["divorced","مطلقة"],["widowed","أرملة"]],data.marital,v=>{data.marital=v;}));
 fields.append(selectField("حالة الحمل أو ما بعد الولادة *",[["","اختر نوع الحالة"],["nonpregnant","لا يوجد حمل"],["pregnant","حمل مؤكد"],["possible","احتمال حمل / غير متأكدة"],["postpartum","متابعة ما بعد الولادة"]],data.stage,v=>{data.stage=v;if(v!=="nonpregnant")data.fertility=false;prune();render();}));
 if(data.stage==="nonpregnant")fields.append(checkbox("الاستشارة تتعلق بالخصوبة أو تأخر الحمل",data.fertility,v=>{data.fertility=v;prune();render();}));
 const route=effectiveRoute(data.route,data.stage);
 if(route)fields.append(el("p","المسار المقترح بحسب الإجابة: "+routeLabel(route),"muted"));
 }
 for(const q of currentQuestions()){const l=el("label",q.label+(q.required?" *":""),"field");const t=el("textarea");t.maxLength=1500;t.value=data.answers[q.key]??"";t.required=Boolean(q.required);t.placeholder="إجابة افتراضية فقط";t.addEventListener("input",()=>{data.answers[q.key]=t.value;});l.append(t);fields.append(l);}
 fields.append(button("ملء إجابات اختبارية",()=>{for(const q of currentQuestions())data.answers[q.key]="إجابة افتراضية لتجربة السؤال فقط.";render();}));
 workspace.append(fields);
}
function renderAttachments(){
 workspace.append(el("p","اختياري. يمكنك تجربة إضافة ملفات اختبارية فقط. لا تتم قراءة محتواها أو عرضها أو رفعها؛ تحفظ معاينة النوع والحجم مؤقتاً فقط. حتى 5 ملفات، 10 MB لكل ملف.","muted"));
 const input=el("input");input.type="file";input.multiple=true;input.accept="image/jpeg,image/png,image/webp,application/pdf";input.setAttribute("aria-label","اختيار ملفات اختبارية فقط");
 input.addEventListener("change",()=>{const result=addFileMetadata(data.files,[...input.files]);data.files=result.accepted.map((f,i)=>({...f,label:"مرفق تجريبي "+(i+1)}));input.value="";notice=[...new Set(result.rejected)].join(" ");render();});
 workspace.append(input);
 workspace.append(button("إضافة مثال دون اختيار ملف",()=>{const r=addFileMetadata(data.files,[{type:"application/pdf",size:245760}]);data.files=r.accepted.map((f,i)=>({...f,label:"مرفق تجريبي "+(i+1)}));notice=r.rejected.join(" ");render();}));
 for(const [i,f] of data.files.entries()){const row=el("div","","file");row.append(el("span",f.label+" · "+f.type+" · "+Math.ceil(f.size/1024)+" KB"),button("إزالة",()=>{data.files=data.files.filter((_,j)=>j!==i).map((item,k)=>({...item,label:"مرفق تجريبي "+(k+1)}));render();}));workspace.append(row);}
}
function renderReview(){
 const block=el("div","","receipt");
 block.append(el("strong",routeLabel(effectiveRoute(data.route,data.stage))),el("p","عدد الأسئلة المجاب عنها: "+currentQuestions().filter(q=>String(data.answers[q.key]||"").trim()).length),el("p","عدد المرفقات التجريبية: "+data.files.length),el("p","لا يوجد إرسال فعلي أو حفظ للمعلومات."));
 workspace.append(block,checkbox("أقر أن المعلومات افتراضية وأن هذه المحاكاة ليست خدمة طبية حقيقية.",data.consent,v=>{data.consent=v;}));
}
function renderTracking(){
 workspace.append(el("h2","متابعة الاستشارة التجريبية"));
 if(!receipt){workspace.append(el("p","لا يوجد طلب تجريبي في هذه الجلسة. أنشئ مثالاً أولاً.","muted"));return;}
 const box=el("div","","receipt");const ref=el("strong",receipt.reference);ref.dir="ltr";
 box.append(ref,el("p",routeLabel(receipt.route)),el("p",receipt.status),el("p","عدد المرفقات: "+receipt.attachmentCount));workspace.append(box);
 const timeline=el("ol","","timeline");
 ["إنشاء طلب افتراضي","بانتظار الإسناد — محاكاة","دراسة الحالة — غير مفعلة","الرد الطبي — غير مفعّل"].forEach((s,i)=>timeline.append(el("li",s,i===1?"active":"")));workspace.append(timeline);
 workspace.append(el("p","هذا الرقم ثابت للعرض فقط، وليس رمزاً للوصول إلى ملفات المرضى. تختفي المعاينة عند إعادة تحميل الصفحة.","muted"),button("بدء مثال جديد",()=>{receipt=null;data=fresh();step=0;view="intake";render();},"primary"));
}
intakeTab.addEventListener("click",()=>{view="intake";render();});
trackingTab.addEventListener("click",()=>{view="tracking";render();});
render();
