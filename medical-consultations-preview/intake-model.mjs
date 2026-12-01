// Synthetic preview only. Do not use with real medical information.
export const PATIENT_ROUTES = [
  {
    "id": "dentistry",
    "label": "طب الأسنان"
  },
  {
    "id": "internal_medicine",
    "label": "الأمراض الباطنة"
  },
  {
    "id": "gynecology",
    "label": "النسائية"
  },
  {
    "id": "obstetrics",
    "label": "التوليد والحمل وما بعد الولادة"
  },
  {
    "id": "pharmacy",
    "label": "الاستشارات الدوائية"
  },
  {
    "id": "dermatology",
    "label": "الأمراض الجلدية"
  },
  {
    "id": "emergency",
    "label": "الطوارئ — إرشاد غير إسعافي"
  },
  {
    "id": "ent",
    "label": "الأنف والأذن والحنجرة"
  },
  {
    "id": "family_medicine",
    "label": "طب الأسرة"
  },
  {
    "id": "general_surgery",
    "label": "الجراحة العامة"
  },
  {
    "id": "neurology",
    "label": "الأمراض العصبية"
  },
  {
    "id": "nutrition",
    "label": "التغذية"
  },
  {
    "id": "oncology",
    "label": "طب الأورام"
  },
  {
    "id": "physiotherapy",
    "label": "العلاج الفيزيائي"
  },
  {
    "id": "endocrinology",
    "label": "الغدد الصم"
  },
  {
    "id": "radiology",
    "label": "الأشعة"
  },
  {
    "id": "pediatrics",
    "label": "طب الأطفال"
  }
];
const INTAKE_DRAFTS = {
  "dentistry": [
    "ما المشكلة الأساسية في الأسنان أو اللثة؟",
    "أين الألم ومتى بدأ؟",
    "هل يوجد تورم أو نزف أو رض؟",
    "هل أجريت علاجاً سنياً مؤخراً؟"
  ],
  "internal_medicine": [
    "ما الشكوى الرئيسية ومتى بدأت؟",
    "ما الأمراض المزمنة والعمليات السابقة؟",
    "ما القياسات أو التحاليل المتاحة؟"
  ],
  "gynecology": [
    "ما سبب الاستشارة النسائية؟",
    "هل يوجد احتمال حمل؟",
    "ما نمط الدورة وتاريخ آخر دورة؟",
    "هل توجد سوابق نسائية أو جراحية؟"
  ],
  "obstetrics": [
    "هل يتعلق الطلب بحمل مؤكد أو محتمل أو متابعة ما بعد الولادة؟",
    "ما تاريخ آخر دورة أو عمر الحمل إن كان معروفاً؟",
    "ما السوابق الحملية والولادية؟",
    "ما الأعراض الحالية أو نتائج المتابعة؟"
  ],
  "pharmacy": [
    "ما اسم الدواء وتركيزه وشكله؟",
    "ما الجرعة وطريقة الاستخدام؟",
    "ما سبب استخدامه ومن وصفه؟",
    "هل توجد أدوية أخرى أو حساسية أو أعراض جانبية؟"
  ],
  "dermatology": [
    "أين ظهرت المشكلة الجلدية؟",
    "متى بدأت وكيف تغيرت؟",
    "هل يوجد ألم أو حكة؟",
    "هل استخدمت دواء أو مستحضراً جديداً؟"
  ],
  "emergency": [
    "هل تطلب إرشاداً عاماً غير إسعافي أم توجد حالة حادة الآن؟",
    "ما طبيعة الاستفسار غير الإسعافي؟"
  ],
  "ent": [
    "هل المشكلة في الأذن أو الأنف أو الحلق؟",
    "متى بدأت وهل تؤثر على السمع أو البلع؟",
    "هل توجد إفرازات أو حرارة؟"
  ],
  "family_medicine": [
    "ما سبب الاستشارة؟",
    "هل لديك أمراض مزمنة أو عوامل خطورة؟",
    "هل الاستشارة للمتابعة أو الوقاية أو عرض جديد؟"
  ],
  "general_surgery": [
    "ما مكان المشكلة أو الجرح؟",
    "متى بدأت الأعراض؟",
    "هل أجريت عملية سابقاً؟",
    "هل لديك تقارير متعلقة بالمشكلة؟"
  ],
  "neurology": [
    "ما الأعراض العصبية وما وقت بدايتها؟",
    "هل سبق أن حدثت هذه الأعراض؟",
    "هل يوجد تشخيص عصبي أو علاج سابق؟"
  ],
  "nutrition": [
    "ما هدف الاستشارة الغذائية؟",
    "ما الطول والوزن إن كانا معروفين؟",
    "ما نمط الطعام والنشاط؟",
    "هل توجد حساسية أو أمراض أو قيود غذائية؟"
  ],
  "oncology": [
    "هل الاستشارة حول تقرير أو تشخيص أو متابعة علاج؟",
    "ما التشخيص المعروف إن وجد؟",
    "ما العلاجات الحالية أو السابقة؟",
    "هل تتوفر تقارير من الفريق المعالج؟"
  ],
  "physiotherapy": [
    "ما المنطقة المتأثرة أو الوظيفة التي تريد تحسينها؟",
    "هل سبق إصابة أو عملية؟",
    "ما القيود الحالية على الحركة؟",
    "هل لديك إحالة أو خطة علاج سابقة؟"
  ],
  "endocrinology": [
    "ما المشكلة أو التشخيص المعروف؟",
    "ما التحاليل الحديثة وتواريخها؟",
    "هل تستخدم أدوية هرمونية أو أدوية للسكري؟"
  ],
  "radiology": [
    "ما نوع الفحص وتاريخه؟",
    "ما المنطقة المصورة؟",
    "ما سبب طلب الفحص؟",
    "هل يتوفر تقرير اختصاصي الأشعة؟"
  ],
  "pediatrics": [
    "ما عمر الطفل ووحدة العمر ووزنه إن كان معروفاً؟",
    "ما الأعراض ووقت بدايتها؟",
    "كيف هي الرضاعة أو التغذية والتبول والنشاط؟",
    "هل توجد سوابق أو أدوية؟"
  ]
};
export function getQuestions(route,stage,fertility){
 const base=[{key:"complaint",label:"صف سبب طلب الاستشارة (بيانات افتراضية فقط)",required:true},{key:"history",label:"الأمراض المزمنة والعمليات السابقة"},{key:"medications",label:"الأدوية الحالية والحساسيات المعروفة"}];
 if(route==="gynecology"||route==="obstetrics"){
  const groups={nonpregnant:["انتظام الدورة وتاريخ آخر دورة","الألم أو النزف أو الإفرازات","السوابق النسائية"],pregnant:["عمر الحمل إن كان معروفاً","تاريخ آخر دورة","السوابق الحملية والولادية","القيصريات السابقة","نتائج المتابعة"],possible:["تاريخ آخر دورة إن كان معروفاً","نتيجة اختبار الحمل إن أجري","تفاصيل الشكوى الحالية"],postpartum:["تاريخ الولادة وطريقتها","النزف والجرح إن وجد","الرضاعة","تفاصيل الأعراض الحالية"]};
  return [...base,...(groups[stage]||[]).map((label,i)=>({key:stage+"_"+i,label})),...(fertility&&stage==="nonpregnant"?[{key:"fertility_0",label:"مدة محاولة الحمل"},{key:"fertility_1",label:"فحوصات أو علاجات الخصوبة السابقة"}]:[])];
 }
 return [...base,...(INTAKE_DRAFTS[route]||[]).map((label,i)=>({key:"specialty_"+i,label}))];
}
export function effectiveRoute(route,stage){
 if(route==="gynecology"||route==="obstetrics"){
  if(stage==="nonpregnant")return "gynecology";
  if(["pregnant","possible","postpartum"].includes(stage))return "obstetrics";
  return null;
 }
 return PATIENT_ROUTES.some(r=>r.id===route)?route:null;
}
export function validateIntake(data){
 if(data.urgent!=="no")return "urgent";
 const route=effectiveRoute(data.route,data.stage);
 if(!route)return "route";
 if(!String(data.answers.complaint||"").trim())return "complaint";
 if(String(data.answers.complaint).length>1500)return "complaint";
 if(!data.consent)return "consent";
 return null;
}
export function addFileMetadata(existing,files){
 const accepted=[...existing],rejected=[];
 for(const file of files){
   if(accepted.length>=5){rejected.push("الحد الأقصى 5 مرفقات.");continue;}
   if(!["image/jpeg","image/png","image/webp","application/pdf"].includes(file.type)||file.size<1||file.size>10485760){rejected.push("الملف غير مقبول: استخدم JPG أو PNG أو WEBP أو PDF حتى 10 MB.");continue;}
   // Never store the real file name or contents. Synthetic label only.
   accepted.push({label:"مرفق تجريبي "+(accepted.length+1),type:file.type,size:file.size});
 }
 return {accepted,rejected};
}
export function buildDemoReceipt(data){
 const issue=validateIntake(data); if(issue)return null;
 const route=effectiveRoute(data.route,data.stage);
 return {reference:"DEMO-CARE-001",route,status:"بانتظار الإسناد — محاكاة",attachmentCount:data.files.length,channel:data.channel==="whatsapp"?"whatsapp":"platform"};
}
export function validateDemoIdentity(data){
 if(!["self","child"].includes(data.identity))return "identity";
 if(data.privacy!==true)return "privacy";
 if(!["platform","whatsapp"].includes(data.channel))return "channel";
 if(data.channel==="whatsapp"&&data.whatsapp!==true)return "whatsapp_consent";
 return null;
}
