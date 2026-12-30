/* OMS Compass — on-device Pre-op med-list & history scanner (v3.75.0).
   Pure deterministic rules run 100% locally in memory: zero network calls,
   zero storage writes, zero PHI persistence. Supports multi-tab desktop EHR
   capture, Hybrid On-Device Apple Intelligence + raw Vision OCR recall,
   zero-PHI relative lab recency, deep explicit sub-question presets,
   in-scanner context chips, backwards-compatible CT2 parsing, and HIPAA
   Safe Harbor (18-identifier) scrubbing. Every parsed item is a proposal that
   the clinician reviews and confirms; nothing mutates patient state until Apply.
   Unseen risk items are never assumed absent (never emits No for Pre-op risk steps).
   Software behavior only; does not establish clinical validity. */
var PREOP_SCAN=(function(){
'use strict';

const RISK_STEPS=new Set(['a','b','c','d','d2','org','sedFit','f','g']);
const PAST_OK=new Set(typeof CASE_PASTOK!=='undefined'?CASE_PASTOK:['antires','rad']);
const FAM_OK=new Set(['mh','hae','bleeddx','scd']);
const LAB_FID=typeof CASE_LABFID!=='undefined'?CASE_LABFID:{inr:['inr','warfarin'],plt:['plt'],a1c:['a1c'],egfr:['renal']};
const NEG_RE=/\b(no|not|denies|denied|negative for|without|never|nil)\b/i;
const PAST_RE=/\b(stopped|stop\s+taking|discontinued|held|holding|quit|former|formerly|previously|was on|d\/c|dc'd|prior)\b/i;
const FAM_RE=/\b(?:family\s+(?:hx|history)|fhx|mother|father|mom|dad|sister|brother|sibling|parent|grandmother|grandfather)\b/i;

/* HIPAA Safe Harbor (18-identifier) detection & scrubbing (client-side only; raw text never leaves the textarea or enters S). */
const BAD_KEYS=new Set(['__proto__','constructor','prototype']);
const MONTH_SRC='(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const MED_BANNER_SKIP=new Set([
 'savr','tavr','tavi','avr','mvr','tka','tha','tkr','thr','htn','dm','t1dm','t2dm','cad','chf','copd','ckd','esrd','esld','afib','osa','gerd','bph','dvt','pe','mi','cva','tia','pci','des','cabg','lvad','icd','ppm','crt','bsso','orif','orn','mronj','dapt','nsaid','asa','doac','noac','sglt2','glp1','inr','cbc','bmp','cmp','tsh','anc','hgb','plt','egfr','crcl','uri','covid','rsv','hiv','hbv','hcv','sle','ra','ms','as','ph','mg','mh','hae','scd','vwd','itp','mds','aml','cll','cml','bmt','hsct','nka','nkda','pmh','pmhx','psh','fhx','shx','ros','hpi','bid','tid','qid','prn','qhs','daily','po','iv','im','sc','sq','none','yes','no','male','female','active','vitals','labs','plan','allergies','medications','problems','history','notes','cpap','bipap','nstemi','stemi','hcm','vte','av','rvr','dka','ptu'
]);
const LABELED_PHI_LINE_RE=/^(?:patient(?:\s+name)?|pt\.?\s*name|full\s+name|last\s+name|first\s+name|preferred\s+name|name|dob|d\.o\.b\.?|date\s+of\s+birth|birth\s*date|dos|date\s+of\s+service|visit\s+date|admit(?:ted)?\s+date|discharge\s+date|encounter\s+date|service\s+date|collection\s+date|result\s+date|mrn|mr#|fin|csn|har|acct|account|chart(?:\s*#|\s*no\.?)?|patient\s*id|id#|member\s*id|policy(?:\s*#|\s*no\.?)?|subscriber(?:\s*id)?|group\s*#|insurance(?:\s+id)?|medicaid|medicare|mbi|rx\s*#|claim(?:\s*#)?|npi|dea|license(?:\s*#)?|vin|serial(?:\s*#)?|device\s*id|udi|phone|home\s+phone|work\s+phone|tel|telephone|cell|mobile|fax|email|e-mail|ssn|social\s+security|address|home\s+address|street|city|zip(?:\s*code)?|postal|pcp|provider|physician|attending|referring(?:\s+(?:md|dr|dds|dmd|provider|physician))?|ordered\s+by|signed\s+by|clinic|practice|facility|hospital|location|emergency\s+contact|next\s+of\s+kin|guarantor)\s*[:\-]/i;
const TITLED_NAME_RE=/\b(?:Mr|Mrs|Ms|Miss|Dr)\.?\s+[A-Z][a-z]{1,20}(?:\s+[A-Z][a-z'-]{1,20})?/;
const STREET_ADDR_RE=/\b\d{1,5}\s+[A-Za-z0-9.'-]+(?:\s+[A-Za-z0-9.'-]+){0,3}\s+(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Dr|Drive|Ln|Lane|Ct|Court|Way|Pl|Place|Cir|Circle|Pkwy|Parkway|Ter|Terrace|Hwy|Highway)\b\.?(?:\s*(?:Apt|Unit|Suite|Ste|#)\s*[A-Za-z0-9-]+)?/gi;
const CITY_ST_ZIP_RE=/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?,\s*[A-Z]{2}\s+\d{5}(?:-\d{4})?\b/g;
const ZIP4_RE=/\b\d{5}-\d{4}\b/g;
const LABELED_ZIP_RE=/\bzip(?:\s*code)?\s*[:#-]?\s*\d{5}(?:-\d{4})?\b/gi;
const DATE_LABEL_RE=new RegExp(`\\b(?:dob|d\\.o\\.b\\.?|date\\s+of\\s+birth|birth\\s*date|dos(?![a-z])|date\\s+of\\s+service|visit\\s+date|admit(?:ted)?\\s+date|discharge\\s+date|encounter\\s+date|service\\s+date|collection\\s+date|result\\s+date)\\s*[:\\-]?\\s*(?:\\d{1,2}[\\/.-]\\d{1,2}[\\/.-]\\d{2,4}|(?:19|20)\\d{2}-\\d{2}-\\d{2}|${MONTH_SRC}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+(?:19|20)\\d{2})?|\\d{1,2}\\s+${MONTH_SRC}\\.?\\s+(?:19|20)\\d{2})?`,'gi');
const DATE_NUM_RE=/\b\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\b|\b(?:19|20)\d{2}-\d{2}-\d{2}\b|\b(?:0?[1-9]|1[0-2])[\/-](?:19|20)\d{2}\b/g;
const DATE_MONTH_RE=new RegExp(`\\b${MONTH_SRC}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+(?:19|20)\\d{2})?\\b|\\b\\d{1,2}\\s+${MONTH_SRC}\\.?\\s+(?:19|20)\\d{2}\\b|\\b${MONTH_SRC}\\.?\\s+(?:19|20)\\d{2}\\b`,'gi');
const AGE90_RE=/(?:\b(?:9[0-9]|1[01]\d)(?!\+)\s*(?:yo|y\/o|y\.o\.?|yrs?\s+old|years?\s+old|-year-old|year-old|m|f|male|female)\b|\bage[d]?\s*[:=]?\s*(?:9[0-9]|1[01]\d)(?!\+)\b|\b(?:m|f)\s*\/\s*(?:9[0-9]|1[01]\d)(?!\+)\b)/i;
const ID_INLINE_RE=/(?<![a-z0-9])(?:mrn|mr#|fin|csn|har|acct|account|chart(?:\s*#|\s*no\.?)?|patient\s*id|id#|member\s*id|policy(?:\s*#|\s*no\.?)?|subscriber(?:\s*id)?|group\s*#|insurance(?:\s+id)?|medicaid|medicare|mbi|rx\s*#|claim(?:\s*#)?|npi|dea|license(?:\s*#)?|vin|serial(?:\s*#)?|device\s*id|udi)(?:\s*[:\-#]\s*|\s+|(?<=#)|(?=[a-z-]*\d))[a-z0-9-]{4,}|\b\d{7,}\b/gi;
const URL_IP_RE=/\bhttps?:\/\/\S+|\bwww\.\S+|(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])/gi;
const PHONE_FAX_RE=/\b(?:fax|phone|home\s+phone|work\s+phone|tel|telephone|cell|mobile)\s*[:\-]?\s*(?:\+?1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]\d{3}[-.\s]\d{4}\b|\b(?:\+?1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]\d{3}[-.\s]\d{4}\b/gi;
const BANNER_RE=/^([A-Z][A-Za-z'-]{1,22}),\s+([A-Z][A-Za-z'-]{1,22})(?:\s+[A-Z]\.?)?(?=$|\s*(?:[|(]|\b(?:DOB|D\.O\.B|MRN|MR#|FIN|CSN|HAR|ACCT|SEX|AGE|\d{1,3}\s*(?:Y\/?O|YRS?|M|F))\b))/;

function isMedTok(w){
 const l=String(w||'').toLowerCase();
 return MED_BANNER_SKIP.has(l)||BOILERPLATE_WORDS.has(l)||(typeof findHits==='function'&&findHits(l).length>0);
}
function matchBannerName(line){
 const t=String(line||'').trim();
 const m=t.match(BANNER_RE);
 if(!m)return null;
 const okCase=x=>/^[A-Z](?:[A-Z'-]+|[a-z'-]+)$/.test(x);
 if(!okCase(m[1])||!okCase(m[2]))return null;
 if(isMedTok(m[1])||isMedTok(m[2]))return null;
 return m[0];
}
function hasBannerName(s){
 return String(s||'').replace(/\r\n?/g,'\n').split('\n').some(line=>!!matchBannerName(line));
}

const PHI_PATTERNS=[
 ['Name / EHR banner',s=>s.split('\n').some(l=>/^(?:patient(?:\s+name)?|pt\.?\s*name|full\s+name|last\s+name|first\s+name|preferred\s+name|name|pcp|provider|physician|attending|referring(?:\s+(?:md|dr|dds|dmd|provider|physician))?|ordered\s+by|signed\s+by|clinic|practice|facility|hospital|location|emergency\s+contact|next\s+of\s+kin|guarantor)\s*[:\-]/i.test(l.trim()))||TITLED_NAME_RE.test(s)||hasBannerName(s)],
 ['DOB / date',s=>new RegExp(DATE_LABEL_RE.source,'i').test(s)||new RegExp(DATE_NUM_RE.source,'i').test(s)||new RegExp(DATE_MONTH_RE.source,'i').test(s)],
 ['Age >89',s=>AGE90_RE.test(s)],
 ['Address / ZIP',s=>s.split('\n').some(l=>/^(?:address|home\s+address|street|city|zip(?:\s*code)?|postal)\s*[:\-]/i.test(l.trim()))||new RegExp(STREET_ADDR_RE.source,'i').test(s)||new RegExp(CITY_ST_ZIP_RE.source).test(s)||ZIP4_RE.test(s)||new RegExp(LABELED_ZIP_RE.source,'i').test(s)],
 ['MRN / ID',s=>new RegExp(ID_INLINE_RE.source,'i').test(s)],
 ['SSN',/\b\d{3}-\d{2}-\d{4}\b/],
 ['Phone / fax',s=>new RegExp(PHONE_FAX_RE.source,'i').test(s)],
 ['Email',/\b[^\s@]+@[^\s@]+\.[^\s@]+\b/],
 ['URL / IP',s=>new RegExp(URL_IP_RE.source,'i').test(s)]
];

function detectPhi(raw){
 const s=String(raw||'').replace(/\r\n?/g,'\n');if(!s.trim())return[];
 const out=[];
 for(const [label,test] of PHI_PATTERNS){
  if(typeof test==='function'?test(s):test.test(s))out.push(label);
 }
 return out;
}

function stripPhi(raw){
 let s=String(raw||'').replace(/\r\n?/g,'\n');
 /* Remove whole labeled identifier lines first, scrub EHR banners and 18 Safe Harbor identifier types. */
 s=s.split('\n').map(line=>{
  const t=line.trim();
  if(!t||LABELED_PHI_LINE_RE.test(t))return'';
  let cur=line;
  const bn=matchBannerName(cur);
  if(bn){
   const bi=cur.indexOf(bn);
   cur=cur.slice(0,bi)+cur.slice(bi+bn.length).replace(/^\s*\|\s*/,' ');
  }
  return cur
   .replace(new RegExp(DATE_LABEL_RE.source,'gi'),' ')
   .replace(new RegExp(ID_INLINE_RE.source,'gi'),' ')
   .replace(/\b(?:phone|home\s+phone|work\s+phone|tel|telephone|cell|mobile|fax|email|e-mail|ssn)\s*[:\-]?\s*(?:[^\s,;]+)/gi,' ')
   .replace(/\b\d{3}-\d{2}-\d{4}\b/g,' ')
   .replace(new RegExp(URL_IP_RE.source,'gi'),' ')
   .replace(/\b[^\s@]+@[^\s@]+\.[^\s@]+\b/g,' ')
   .replace(new RegExp(PHONE_FAX_RE.source,'gi'),' ')
   .replace(new RegExp(STREET_ADDR_RE.source,'gi'),' ')
   .replace(new RegExp(CITY_ST_ZIP_RE.source,'g'),' ')
   .replace(new RegExp(ZIP4_RE.source,'g'),' ')
   .replace(new RegExp(LABELED_ZIP_RE.source,'gi'),' ')
   .replace(new RegExp(DATE_NUM_RE.source,'g'),' ')
   .replace(new RegExp(DATE_MONTH_RE.source,'gi'),' ')
   .replace(/\b(?:9[0-9]|1[01]\d)(?!\+)(\s*(?:yo|y\/o|y\.o\.?|yrs?\s+old|years?\s+old|-year-old|year-old|m|f|male|female))\b/gi,'90+$1')
   .replace(/\b(age[d]?\s*[:=]?\s*)(?:9[0-9]|1[01]\d)(?!\+)\b/gi,'$190+')
   .replace(/\b(m|f)(\s*\/\s*)(?:9[0-9]|1[01]\d)(?!\+)\b/gi,'$1$290+')
   .replace(new RegExp(TITLED_NAME_RE.source,'g'),' ')
   .replace(/(?:\s*\|\s*){2,}/g,' | ')
   .replace(/^\s*\|\s*|\s*\|\s*$/g,'')
   .replace(/[ \t]{2,}/g,' ')
   .replace(/\s+([,;])/g,'$1')
   .trim();
 }).filter(Boolean).join('\n');
 return s;
}

/* Strip identifier lines & EHR banner names before clinical matching so raw patient names never appear in unrecognized terms. */
function scrubLinesForParse(raw){
 return String(raw||'').replace(/\r\n?/g,'\n').split('\n').reduce((acc,line)=>{
  const t=line.trim();
  if(!t||LABELED_PHI_LINE_RE.test(t))return acc;
  const bn=matchBannerName(line);
  if(bn){
   const bi=line.indexOf(bn);
   const rest=(line.slice(0,bi)+line.slice(bi+bn.length)).replace(/^\s*\|\s*/,'').trim();
   if(rest)acc.push(rest);
   return acc;
  }
  acc.push(line);
  return acc;
 },[]);
}

const ALLERGY_MAP=[
 [/\b(penicillin|pcn|amoxicillin|ampicillin|augmentin|beta[- ]?lactam)s?\b/i,'Penicillin / beta-lactam'],
 [/\b(cephalosporin|cephalexin|keflex|cefazolin|ceftriaxone|cefuroxime)s?\b/i,'Cephalosporin'],
 [/\b(aspirin|asa|nsaid|ibuprofen|naproxen|ketorolac|meloxicam|celecoxib|diclofenac)s?\b/i,'Aspirin / NSAID'],
 [/\b(latex)s?\b/i,'Latex'],
 [/\b(chlorhexidine|chx|peridex)s?\b/i,'Chlorhexidine'],
 [/\b(lidocaine|articaine|mepivacaine|bupivacaine|prilocaine|local\s+anesthetic|novocain)s?\b/i,'Local anesthetic'],
 [/\b(codeine|morphine|oxycodone|hydrocodone|hydromorphone|tramadol|fentanyl|opioid)s?\b/i,'Codeine / opioid'],
 [/\b(sulfa|sulfonamide|bactrim|sulfamethoxazole)s?\b/i,'Sulfa'],
 [/\b(macrolide|azithromycin|clarithromycin|erythromycin|z-?pack)s?\b/i,'Macrolide'],
 [/\b(clindamycin)s?\b/i,'Clindamycin'],
 [/\b(vancomycin)s?\b/i,'Vancomycin'],
 [/\b(iodine|betadine|povidone|contrast)s?\b/i,'Iodine / contrast']
];

/* Reaction column of an allergy table. */
const REACT_SRC='(?:hives|rash|itching|pruritus|urticaria|swelling|angioedema|anaphylaxis|anaphylactic(?:\\s+(?:shock|reaction))?|nausea|vomiting|diarrhea|gi upset|gi intolerance|headache|dizziness|syncope|hypotension|flushing|wheezing|bronchospasm|shortness of breath|unknown)';
const ALLERGY_SEV_SRC='(?:mild|moderate|severe|high|low|critical|unknown|active|verified|confirmed|historical)';
const ALLERGY_FIELD_RE=/^(?:allerg(?:y|ies)|allergens?|reactions?|severity|status|type|noted|comments?|adverse\s+reactions?|side\s+effects?|med(?:ication)?s?|drugs?|foods?|environmental|problems?|conditions?|hx|history)\s*[:\-]\s*(.+)$/i;
const ALLERGY_META_RE=/^(?:any|allergens?|reactions?|severity|status|type|noted|comments?|mild|moderate|severe|high|low|critical|active|verified|confirmed|historical|drugs?|med(?:ication)?s?|foods?|environmental|problems?|conditions?|hx|history|intolerance|side\s+effect|adverse\s+reaction)$/i;
const ALLERGY_ROW_RE=new RegExp('^([^,;()]+?)\\s*[:\\s-]\\s*((?:'+ALLERGY_SEV_SRC+'\\s+)?'+REACT_SRC+'(?:(?:\\s*[,\\/]\\s*|\\s+and\\s+|\\s+)'+REACT_SRC+')*)$','i');
const ALLERGY_PIPE_ROW_RE=new RegExp('^([^,;()]+?)\\s*,\\s*('+REACT_SRC+'(?:(?:\\s*[,\\/]\\s*|\\s+and\\s+|\\s+)'+REACT_SRC+')*)(?:\\s*,\\s*'+ALLERGY_SEV_SRC+')?$','i');
const REACT_ONLY_RE=new RegExp('^'+REACT_SRC+'$','i');
const REACT_IN_RE=new RegExp('\\b'+REACT_SRC+'\\b','i');
const FOR_REACT_SRC='(?:hives|rash|itching|pruritus|urticaria|swelling|angioedema|nausea|vomiting|diarrhea|gi upset|gi intolerance|headache|dizziness|syncope|hypotension|flushing|wheezing|bronchospasm|shortness of breath)';
const FOR_REACT_RE=new RegExp('\\bfor\\s+(?:(?!caus|gave\\b|develop|result|led\\b|lead|trigger|provok|produc|made\\b|with\\b|then\\b|had\\b|got\\b|broke\\b)\\w[\\w\\-]*\\s+){0,4}(?:\\w[\\w\\-]*\\/)?'+FOR_REACT_SRC+'\\b','i');
const IMMUN_REACT_RE=/\b(?:hives|rash|itching|pruritus|urticaria|swelling|angioedema|anaphylaxis|anaphylactic(?:\s+(?:shock|reaction))?|flushing|bronchospasm)\b/i;
const ALLERGY_NONE_RE=/\b(?:nkda|nka|no\s+known\s+(?:(?:drug|medication)\s+)?allergies)\b|^none\b|^(?:no|denies|denied|negative)[\s:.,-]*$/i;
const ANAPH_RE=/\banaphylac(?:tic|xis)\b|\banaphylax/i;
const PURE_ANAPH_RE=/^(?:anaphylaxis|anaphylactic(?:\s+(?:shock|reaction))?)$/i;
const REACT_LIST_RE=new RegExp('^'+REACT_SRC+'(?:\\s*(?:,|\\/|\\bor\\b|\\band\\b|\\bnor\\b)\\s*'+REACT_SRC+')*$','i');
const ANAPH_NEG_PRE_RE=new RegExp('\\b(?:no|not|denies|denied|without|negative\\s+for|never\\s+(?:had|experienced))\\s+(?:(?:known|prior|past|previous|documented|reported|significant|severe|true)\\s+)*(?:(?:hx|history)\\s+of\\s+)?(?:(?:'+REACT_SRC+'|reactions?|symptoms?)\\s*(?:,|\\/|\\bor\\b|\\band\\b|\\bnor\\b)\\s*)*$','i');
const ANAPH_NEG_POST_RE=/^\s*(?:(?:shock|reaction)\s*)?(?:(?:\??\s*[:=\-–—]|\?)\s*(?:no|none|negative|neg|absent|false|denies|denied|never|0)\s*(?=$|[,;)\]|]|\.(?!\d))|(?:is\s+|was\s+)?(?:(?:ruled\s+out|excluded|unlikely)\b|(?:negative|absent|denied|not\s+(?:present|seen|reported|documented))\s*(?=$|[,;)\]|]|\.(?!\d))))/i;
function hasUnnegAnaph(s){
 const str=String(s||''),re=/\banaphylac(?:tic|toid)\b|\banaphylax\w*/gi;
 let m;
 while((m=re.exec(str))){
  const pre=str.slice(0,m.index).replace(/\(\s*$/,'');
  const post=str.slice(m.index+m[0].length);
  if(!ANAPH_NEG_PRE_RE.test(pre)&&!/\b(?:no|not|denies|denied|without|negative)\s*\/\s*$/i.test(pre)&&!ANAPH_NEG_POST_RE.test(post))return true;
 }
 return false;
}
function extractAllergies(text,out,depth=0){
 if(depth>2)return;
 let t=String(text||'').replace(/^[:\-–—\/\s]+/,'').trim();
 const fm=t.match(ALLERGY_FIELD_RE);
 if(fm)t=fm[1].trim();
 const pm=t.match(/^\(([^()]+)\)$/);
 if(pm&&!DETAIL_TAIL_RE.test(pm[1].trim()))t=pm[1].trim();
 if(!t||/\b(?:nkda|nka|no\s+known\s+(?:drug\s+)?allergies|none)\b/i.test(t))return;
 if(/^no\u00a0\s*/.test(t)){
  const nRest=t.replace(/^no\u00a0\s*/,'');
  const nFm=nRest.match(ALLERGY_FIELD_RE);
  if(nFm){
   const after=nFm[1].trim();
   const afterNb=after.replace(/^\(([^()]+)\)$/,'$1').replace(/^(?:severe|mild|moderate)\s+/i,'').replace(/\s+allerg(?:y|ies)$/i,'');
   if(!after||isBareClinicalItem(afterNb)||REACT_ONLY_RE.test(afterNb)||ALLERGY_META_RE.test(afterNb))return;
   t='no\u00a0'+after;
  }
 }
 if(/^no\u2009\s*/.test(t)){
  const sRest=t.replace(/^no\u2009\s*/,'');
  const sNb=sRest.replace(/^\(([^()]+)\)$/,'$1').replace(/\s+allerg(?:y|ies)$/i,'');
  if(!sRest||/^(?:no|yes|denies|denied|negative|without)[:.,-]?$/i.test(sRest)||isBareClinicalItem(sNb)||REACT_ONLY_RE.test(sNb)||ALLERGY_META_RE.test(sNb))return;
  t=sRest.replace(/^(?:no|denies|denied|negative(?:\s+for)?|without)(?:\s*[:.,\/-]\s*|\s+)/i,'').trim();
  if(!t)return;
 }
 const row=t.match(ALLERGY_ROW_RE)||t.match(ALLERGY_PIPE_ROW_RE);
 if(row&&(!ALLERGY_META_RE.test(row[1].trim())||ANAPH_RE.test(row[2]))&&!/\b(?:and|to)\b/i.test(row[1])&&!/\b(?:no|not|denies|denied|without|negative(?:\s+for)?)\s*$/i.test(row[1]))t=`${row[1]} (${row[2].replace(/\s*,\s*|\s+and\s+/gi,'/')})`;
 let negReact=false;
 t.split(/[,;]+|\band\b/i).flatMap(seg=>{
  const s=seg.trim();
  const sm=s.match(/^([^()\/]+(?:\/[^()\/]+)+)(\s*\([^()]+\))?$/);
  if(!sm)return [s];
  const parts=sm[1].split('/').map(p=>p.trim()).filter(Boolean);
  const COMBO_PART_RE=/^(?:clavulanate|sulbactam|tazobactam|avibactam|vaborbactam|relebactam|cilastatin|trimethoprim|tmp|smx|acetaminophen|apap|hctz|hydrochlorothiazide|epinephrine|epi|naloxone|naltrexone|atropine|homatropine|guaifenesin|dextromethorphan|phenylephrine|chlorpheniramine|promethazine|caffeine|butalbital|codeine\s+phosphate)$/i;
  const bareParts=parts.map(p=>p.replace(/\s+allerg(?:y|ies)$/i,'').trim());
  const algHits=bareParts.filter(p=>ALLERGY_MAP.some(([re])=>re.test(p))||AI_ALLERGY.has(p.toLowerCase())||aiDrugWord(p)).length;
  if(parts.length>=2&&algHits>=2&&bareParts.every(p=>p.length>=2&&!COMBO_PART_RE.test(p)&&!REACT_ONLY_RE.test(p)&&!ALLERGY_META_RE.test(p))){
   const tailParen=sm[2]||'';
   return parts.map(p=>p+tailParen);
  }
  return [s];
 }).map(x=>x.trim()).forEach((rawPart,pIdx)=>{
  if(!rawPart)return;
  if(pIdx===0&&/^(?:no|denies|denied|without|negative(?:\s+for)?)$/i.test(rawPart)){negReact=true;return;}
  if(/^yes$/i.test(rawPart)){negReact=false;return;}
  if(/^(?:no|denies|denied|without|negative\s+for)\s+/i.test(rawPart)&&!/\b(?:except|other\s+than|but)\b/i.test(rawPart)){
   const inner=rawPart.replace(/^(?:no|denies|denied|without|negative\s+for)\s+/i,'').replace(/[()]+/g,' ').trim();
   const innerBare=inner.replace(/^(?:severe|mild|moderate)\s+/i,'').replace(/\s+allerg(?:y|ies)$/i,'');
   if(REACT_ONLY_RE.test(innerBare)||REACT_LIST_RE.test(innerBare)){negReact=!rawPart.includes(')');return;}
  }
  let x=rawPart;
  if(ALLERGY_META_RE.test(x)||/^(?:no|yes|no\s+(?:no|yes))$/i.test(x))return;
  if(/^no\u00a0\s*\([^()]+\)$/.test(x))return;
  if(/^no\u00a0\s*(?!(?:no|yes)\b)/i.test(x)){
   const nb=x.replace(/^no\u00a0\s*/i,'').replace(/^\(([^()]+)\)$/,'$1').replace(/^(?:severe|mild|moderate)\s+/i,'').replace(/\s+allerg(?:y|ies)$/i,'');
   if(isBareClinicalItem(nb)||REACT_ONLY_RE.test(nb)||ALLERGY_META_RE.test(nb))return;
   if(!/\b(?:except|other\s+than|but|changes?|new|drug|med(?:ication)?|known|give|use)\b|[.:]/i.test(x)&&/^no\u00a0\s*[a-zA-Z][a-zA-Z\s-]{1,30}\s*\([^()]+\)$/.test(x.replace(ALLERGY_ROW_RE,'$1 ($2)')))return;
  }
  const hasMapHit=ALLERGY_MAP.some(([re])=>re.test(x));
  if(negReact&&!hasMapHit&&!/\b(?:except|other\s+than|but)\b/i.test(x)){
   const bareX=x.replace(/[()]+/g,' ').replace(/^(?:or|and|nor)\s+/i,'').replace(/^any\s+/i,'').replace(/^(?:severe|mild|moderate)\s+/i,'').trim();
   if(REACT_ONLY_RE.test(bareX)||PURE_ANAPH_RE.test(bareX)){if(rawPart.includes(')'))negReact=false;return;}
  }
  if(REACT_ONLY_RE.test(x)&&!ANAPH_RE.test(x))return;
  let part=x;
  if(!/\([^)]*\)/.test(part)){
   const prow=part.match(ALLERGY_ROW_RE);
   if(prow&&(!ALLERGY_META_RE.test(prow[1].trim())||ANAPH_RE.test(prow[2]))&&!/\b(?:and|to)\b/i.test(prow[1])&&!/\b(?:no|not|denies|denied|without|negative(?:\s+for)?)\s*$/i.test(prow[1]))part=`${prow[1]} (${prow[2].replace(/\s*,\s*|\s+and\s+/gi,'/')})`;
  }
  const clean=part.replace(/\([^)]*\)/g,' ').replace(/\b(?:allergy|allergies|allergic|to|intolerance|rash|hives|anaphylaxis|anaphylactic(?:\s+(?:shock|reaction))?|swelling|itching|gi\s+upset)\b/gi,' ').replace(/^[:\-–—\s]+|[:\-–—\s]+$/g,'').replace(/\s+/g,' ').trim();
  const rx=part.match(/\(([^)]{1,40})\)/);
  const hit=ALLERGY_MAP.find(([re])=>re.test(part));
  let label=hit?hit[1]:clean;
  if(/^(?:no|denies|denied|negative)(?:\s+(?:known|prior|past|previous))?\s+(?:hx|history)\s+of$/i.test(label))return;
  if(/^(?:no|denies|denied|negative)(?:\s*\/)?$/i.test(label)){
   if(rx&&rx[1]){
    const inner=rx[1].trim(),innerBare=inner.replace(/^(?:severe|mild|moderate)\s+/i,'').trim();
    const isAllergyHint=/\b(?:except|other\s+than|but|only)\b/i.test(inner)||ANAPH_RE.test(inner)||ALLERGY_ROW_RE.test(inner)||ALLERGY_MAP.some(([re])=>re.test(inner));
    if(isAllergyHint&&!REACT_ONLY_RE.test(innerBare)&&!ALLERGY_META_RE.test(innerBare)&&!DETAIL_TAIL_RE.test(inner)&&!/^(?:no|not|denies|denied|without|none|n\/a)\b/i.test(inner)){
     extractAllergies(inner.replace(/^(?:except|other\s+than|but|only)\s+/i,''),out,depth+1);
    }
   }
   return;
  }
  if((!label||label.length<2||ALLERGY_META_RE.test(label)||(/^yes\/?$/i.test(label)&&!rx))&&hasUnnegAnaph(part))label='Anaphylaxis';
  if(!label||label.length<2||ALLERGY_META_RE.test(label)||(/^yes$/i.test(label)&&!rx))return;
  negReact=/\([^)]*(?:no|denies|denied|without|negative\s+for)\s+[^)]*$/i.test(rawPart);
  const full=rx&&rx[1]&&label!=='Anaphylaxis'
   ?(hasUnnegAnaph(part)&&!hasUnnegAnaph(rx[1])?`${label} (anaphylaxis; ${rx[1].replace(/\s+/g,' ').trim()})`:`${label} (${rx[1].replace(/\s+/g,' ').trim()})`)
   :(label!=='Anaphylaxis'&&hasUnnegAnaph(part)?`${label} (anaphylaxis)`:label);
  const lk=label.toLowerCase(),newAnaph=hasUnnegAnaph(full)&&hasUnnegAnaph(rawPart);
  const sameIdx=out.findIndex(v=>v.toLowerCase()===lk||v.toLowerCase().startsWith(lk+' ('));
  if(sameIdx>=0){if(newAnaph&&!hasUnnegAnaph(out[sameIdx]))out[sameIdx]=full;}
  else if(newAnaph||!out.some(v=>v.toLowerCase().startsWith(lk)))out.push(full);
 });
}

/* Additional EHR synonyms, abbreviations and lay terms mapped strictly onto existing FIND entries. */
const EXTRA_SYN=[
 ['cardiac',/\b(?:nstemi|stemi|(?:prior|old|history\s+of|hx\s+(?:of\s+)?|s\/p)\s+mi|mi\s+(?:in\s+)?(?:19|20)\d{2}|acs|pci|ptca|(?:lad|rca|lcx|circumflex|coronary)\s+stent|heart\s+stint|stents?|open\s+heart\s+surgery|(?:triple|quadruple|double|coronary)\s+bypass|congestive\s+heart\s+failure|(?:lv)?ef\s*[<≤:=]?\s*[1-4]\d\s*%|reduced\s+ef|atrial\s+flutter|a-?flutter|svt|vtach|mobitz|(?:2nd|second|3rd|third)[- ]degree\s+(?:av|heart)\s+block|complete\s+heart\s+block|blood\s+clot\s+in\s+(?:lung|leg)|(?:acute|history\s+of|hx\s+of|s\/p)\s+pe)\b/gi],
 ['ie',/\b(?:lvad|ventricular\s+assist\s+device|tavr|tavi|mitraclip|prosthetic\s+valve|mechanical\s+valve|bioprosthetic\s+valve|artificial\s+(?:heart\s+)?valve|(?:tissue|porcine|bovine)\s+valve|valve\s+replacement|valve\s+repair|savr|avr|mvr|bentall|heart\s+transplant[^,;\n]{0,40}(?:valve|valvular|valvulopathy|regurgitation|insufficiency)|(?:valve|valvular|valvulopathy|regurgitation|insufficiency)[^,;\n]{0,40}heart\s+transplant|cyanotic\s+chd|total\s+(?:knee|hip|shoulder)(?:\s+(?:replacement|arthroplasty))?|\btka\b|\btha\b|\btkr\b|\bthr\b|artificial\s+(?:joint|hip|knee)|(?:needs?|dental)\s+premed(?:ication)?|premedicate)\b/gi],
 ['antiplatelet',/\b(?:asa\s*(?:81|162|325)(?:\s*mg)?|aspirin\s*(?:81|162|325)(?:\s*mg)?|(?:ec|enteric[- ]coated)\s+aspirin|dual\s+anti-?platelet)\b/gi],
 ['antires',/\b(?:evenity|romosozumab|(?:osteoporosis|bone)\s+(?:shot|injection|infusion)|(?:iv|oral)\s+bisphosphonate|zoledronate|alendronic|risedronic|ibandronic|rankl\s+inhibitor|cabozantinib|lenvatinib|sorafenib|pazopanib|axitinib|regorafenib)\b/gi],
 ['sglt2',/\b(?:brenzavvy|bexagliflozin)\b/gi],
 ['glp1',/\b(?:soliqua|xultophy|compounded\s+(?:semaglutide|tirzepatide)|glp-?1\s*(?:ra|agonist))\b/gi],
 ['dmrx',/\b(?:humulin\s*70\/30|novolin\s*70\/30|novolog\s*(?:70\/30|mix)|humalog\s*(?:75\/25|50\/50|mix)|u-?500|u-?300|u-?200|tandem|t:slim|medtronic\s+(?:pump|insulin)|insulin\s+dependent|iddm)\b/gi],
 ['renal',/\b(?:ckd\s*(?:stage\s*)?[1-5][ab]?|ckd\s*(?:iii|iv|v)|eskd|kidney\s+failure|renal\s+insufficiency|av\s+fistula|dialysis\s+fistula|peritoneal\s+dialysis|on\s+hd|hd\s+(?:mwf|tths|mon|tue|3x)|(?:missed|off)\s+dialysis)\b/gi],
 ['liver',/\b(?:esld|end[- ]stage\s+liver|child[- ]?pugh(?:\s*[abc])?|meld(?:\s+score)?\s*\d+|variceal\s+bleed|hep\s*[bc](?!\s+(?:vaccin|immun|shots?|boosters?|ab\b|antibod|surface\s+ab|s\s*ab|titer))|hbv(?!\s+(?:vaccin|immun|shots?|boosters?|ab\b|antibod|surface\s+ab|s\s*ab|titer))|hcv(?!\s+(?:vaccin|immun|shots?|boosters?|ab\b|antibod|surface\s+ab|s\s*ab|titer))|chronic\s+liver\s+disease|lactulose|xifaxan|rifaximin|icterus)\b|\b(?<!\b(?:if|whether|unless)\s+(?:(?:the\s+)?(?:patient(?:'s)?|pt(?:'s)?)\s+(?:is\s+|was\s+|tests?\s+|tested\s+)?|the\s+)?)(?:hbsag|hbeag|hbv\s*dna|hcv\s*rna)\s*[:=]?\s*(?:pos(?:itive)?\b|(?<!non[- ]?|not\s+)reactive\b|(?<!not\s+|un)detected\b|\(\s*\+\s*\)|\+(?!\s*[a-z0-9]))/gi],
 ['pulm',/\b(?:shortness\s+of\s+breath|sob|dyspnea|orthopnea|copd\s+exacerbation|asthma\s+(?:attack|exacerbation)|(?:on\s+)?\d+\s*l(?:\/min)?\s*(?:o2|oxygen|nc)|oxygen\s+concentrator|uses?\s+oxygen\s+at\s+home|rescue\s+inhaler|ventolin|proair|proventil|combivent|dulera|qvar|pulmicort|wixela|anoro|stiolto|breztri|bevespi|apap\s+(?:machine|device|therapy|mask|settings?|pressure|cpap|bipap|osa|sleep)|(?:osa|sleep\s+apnea)[^,;\n]{0,30}\bapap|covid(?:-?19)?|influenza|rsv|(?:active|productive)\s+cough)\b/gi],
 ['preg',/\b(?:expecting\s+(?:a\s+baby|twins|a\s+child|triplets)|(?:1st|2nd|3rd)\s+trimester|\d{1,2}\s*(?:w\d+d|wks?\s*(?:gestation|pregnant|ega)|weeks?\s*(?:gestation|pregnant|ega))|ega\s*\d{1,2}\s*w|gestational\s+(?:hypertension|htn)|placenta\s+previa|high[- ]risk\s+pregnancy)\b/gi],
 ['thyroid',/\b(?:ptu|unithroid|np\s+thyroid|cytomel|liothyronine|graves'|hashimoto'?s|thyroidectomy|(?:overactive|underactive)\s+thyroid)\b/gi],
 ['steroid',/\b(?:addison'?s?(?:\s+disease)?|hypopituitarism|panhypopituitarism|solu-?medrol|decadron|florinef|fludrocortisone|medrol\s+dose\s*pak|chronic\s+prednisone|long[- ]term\s+steroids?)\b/gi],
 ['bleeddx',/\b(?:factor\s+(?:viii|ix|xi|vii|8|9|11|7)\s+deficiency|glanzmann|bernard[- ]soulier)\b/gi],
 ['scd',/\b(?:scd|hbs\s*beta|sickle\s+crisis|vaso[- ]?occlusive\s+crisis|hemoglobin\s+ss)\b/gi],
 ['anemia',/\b(?:bone\s+marrow\s+transplant|bmt|hsct|stem\s+cell\s+transplant|chronic\s+lymphocytic\s+leukemia|acute\s+myeloid\s+leukemia|cml)\b/gi],
 ['tx',/\b(?:imuran|skyrizi|risankizumab|taltz|ixekizumab|tremfya|guselkumab|olumiant|baricitinib|cimzia|certolizumab|simponi|golimumab|kevzara|sarilumab|dupixent|dupilumab|leflunomide|arava|belatacept|nulojix|zortress|biologics|anti[- ]tnf|immunocompromised|chemoradiation|chemo-?rt)\b/gi],
 ['cied',/\b(?:pacer|ppm|crt-?p|crt-?d|biv\s+(?:icd|pacer|pacemaker)|lifevest|(?:wearable|implanted)\s+defibrillator)\b/gi],
 ['hae',/\b(?:firazyr|icatibant|berinert|cinryze|takhzyro|lanadelumab|c1[- ]?esterase\s+inhibitor|ace[- ]?i\s+angioedema|angioedema\s+(?:from|on|due\s+to|with)\s+(?:lisinopril|enalapril|ramipril|benazepril|ace))\b/gi],
 ['mh',/\b(?:(?:family\s+(?:hx|history)|fhx)\s+of\s+(?:mh|malignant\s+hyperthermia)|dmd|becker\s+md|hyperkalemic\s+periodic\s+paralysis)\b/gi],
 ['mg',/\b(?:mestinon|pyridostigmine|myasthenic\s+crisis|bulbar\s+weakness|lambert[- ]eaton|guillain[- ]barr[eé])\b/gi],
 ['seizure',/\b(?:grand\s+mal|tonic[- ]clonic|(?:absence|focal)\s+seizures?|briviact|fycompa|perampanel|onfi|clobazam|zonegran|primidone|ethosuximide|(?:vagal|vagus)\s+nerve\s+stimulator)\b/gi],
 ['allergy',/\b(?:auvi-?q|mcas|mast\s+cell\s+activation|metabisulfite|natural\s+rubber\s+allergy)\b/gi],
 ['substance',/\b(?:etoh\s+(?:abuse|use\s+disorder|dependence|withdrawal|daily|heavy)|heavy\s+alcohol|daily\s+drinking|alcohol\s+dependence|aud|dts|daily\s+(?:cannabis|marijuana|weed|thc)|weed|crack\s+cocaine|meth\s+use|amphetamine\s+abuse|whippets)\b/gi],
 ['rad',/\b(?:(?:h\s*&\s*n|head\s*(?:and|&)?\s*neck|neck|throat|jaw|oral)\s+(?:xrt|rad(?:iation|iotherapy)?|chemoradiation|chemo-?rt)|h\s*&\s*n\s+cancer|oral\s+cancer\s+s\/p\s+(?:xrt|radiation))\b/gi]
];

const ASPIRIN_HITS=new Set(['aspirin','baby aspirin','asa','asa 81','acetylsalicylic acid','ecotrin','bayer aspirin','bufferin','low dose aspirin','81 mg aspirin']);
const OTHER_AP_HITS=new Set(['clopidogrel','plavix','prasugrel','effient','ticagrelor','brilinta','dipyridamole','aggrenox','persantine','cilostazol','pletal','cangrelor']);
const DUAL_AP_HITS=new Set(['dapt','dual antiplatelet']);
const BASAL_HITS=new Set(['lantus','basaglar','toujeo','semglee','glargine','levemir','detemir','tresiba','degludec','nph insulin','humulin','novolin']);
const MEAL_HITS=new Set(['humalog','lispro','novolog','aspart','fiasp','apidra','admelog','lyumjev']);
const MIX_HITS=new Set(['humulin 70/30','novolin 70/30','novolog 70/30','humalog 75/25','u-500','u500']);
const PUMP_HITS=new Set(['insulin pump','omnipod']);
const SU_HITS=new Set(['glipizide','glucotrol','glyburide','glynase','glimepiride','amaryl','sulfonylurea']);

const CNS_OP=new Set(['oxycodone','oxycontin','percocet','hydrocodone','norco','vicodin','morphine','ms contin','hydromorphone','dilaudid','methadone','fentanyl patch','tapentadol','nucynta','tramadol','ultram','chronic opioid','chronic opioids']);
const CNS_BZ=new Set(['alprazolam','xanax','lorazepam','ativan','clonazepam','klonopin','diazepam','valium','temazepam','restoril','benzodiazepine','benzo']);
const CNS_GB=new Set(['gabapentin','neurontin','gralise','horizant','pregabalin','lyrica','gabapentinoid']);
const CNS_CYP=new Set(['paxlovid','nirmatrelvir','clarithromycin','ketoconazole','itraconazole']);

/* Pre-op step triggers (canonical evidence only; never emits val:false for risk steps). */
const STEP_A_RE=[
 [/\b(?:recent\s+mi|myocardial\s+infarction|heart\s+attack|nstemi|stemi)\b/i,'recent MI'],
 [/\b(?:recent\s+(?:stroke|cva|stent|pci|des)|coronary\s+stent\s+(?:placed|within))\b/i,'recent stroke/stent'],
 [/\bunstable\s+angina\b/i,'unstable angina'],
 [/\bdecompensated\s+(?:heart\s+failure|hf|chf)\b/i,'decompensated heart failure'],
 [/\buncontrolled\s+(?:arrhythmia|afib|a-fib|atrial\s+fibrillation|rvr)\b/i,'uncontrolled arrhythmia'],
 [/\b(?:uncontrolled\s+diabetes|dka|ketoacidosis)\b/i,'uncontrolled diabetes/DKA'],
 [/\bactive\s+bleeding(?:\s+disorder)?\b/i,'active bleeding'],
 [/\b(?:decompensated\s+(?:cirrhosis|liver(?:\s+disease)?|hepatic\s+disease|esld)|(?:cirrhosis|liver\s+disease)[^;\n]{0,25}\bdecompensat(?:ed|ion)|ascites|hepatic\s+encephalopathy|encephalopathy|varices|liver\s+failure|hepatic\s+failure|jaundice)\b/i,'decompensated liver disease'],
 [/\bdecompensated\b(?!\s+(?:heart|hf|chf|cirrhosis|liver|hepatic|esld|hyper|hypo|thyroid|graves))/i,'decompensated (liver, by context)'],
 [/\b(?:missed|off)\s+dialysis\b/i,'missed/off dialysis'],
 [/\bintoxicat(?:ed|ion)\b/i,'acute intoxication'],
 [/\b(?:alcohol\s+withdrawal|delirium\s+tremens|dts|(?:cocaine|meth(?:amphetamine)?|stimulant)\s+(?:use\s+)?(?:today|last\s+night|<\s*24\s*h|within\s+24\s*h))\b/i,'acute withdrawal / recent stimulant'],
 [/\b(?:(?:severe|critical|symptomatic)\s+(?:aortic\s+stenosis|mitral\s+stenosis|pulmonary\s+hypertension|phtn|pah)|hcm|hypertrophic\s+cardiomyopathy)\b/i,'high-risk/unstable cardiac condition'],
 [/\b(?:(?:acute|new|recent)\s+(?:vte|pe)|dvt|pulmonary\s+embolism)\b/i,'recent VTE'],
 [/\b(?:(?:second|2nd)[- ]degree\s+(?:av\s+|heart\s+)?block,?\s+(?:type\s+(?:ii|2)|mobitz\s+(?:ii|2))|mobitz\s+(?:type\s+)?(?:ii|2)|(?:third|3rd)[- ]degree\s+(?:av\s+|heart\s+)?block|complete\s+(?:av\s+|heart\s+)?block|high[- ]grade\s+(?:av\s+|heart\s+)?block|chb)\b/i,'high-grade AV block'],
 [/\bhypertensive\s+(?:crisis|urgency|emergency)\b/i,'hypertensive crisis'],
 [/\b(?:(?:uncontrolled|overt|decompensated)\s+(?:hyperthyroid(?:ism)?|hypothyroid(?:ism)?|graves(?:\s+disease)?|thyroid(?:\s+disease)?)|thyrotoxic(?:osis)?|thyroid\s+storm|myxedema|pheochromocytoma|pheo)\b/i,'unoptimized thyroid / pheochromocytoma'],
 [/\b(?:pneumonia|wheez(?:e|ing)|upper\s+respiratory|\buri\b|asthma\s+(?:flare|attack|exacerbation)|copd\s+(?:flare|exacerbation)|covid(?:-?19)?|influenza)\b/i,'active respiratory illness / flare'],
 [/\b(?:preeclampsia|eclampsia)\b/i,'preeclampsia / eclampsia'],
 [/\b(?:uncontrolled\s+seizures?|status\s+epilepticus)\b/i,'uncontrolled seizures'],
 [/\b(?:severe\s+anemia|neutropen(?:ia|ic)|pancytopenia|aplastic\s+anemia|myelodysplastic|\bmds\b|leukemia|bone\s+marrow\s+failure)\b/i,'severe anemia / neutropenia / marrow failure'],
 [/\b(?:vaso[- ]?occlusive|sickle\s+cell\s+crisis|acute\s+chest\s+syndrome)\b/i,'sickle cell crisis']
];
const STEP_B_RE=[
 [/\b(?:tavr|tavi|savr|avr|mvr|bentall)\b/i,'TAVR / valve procedure'],
 [/\b(?:prosthetic|mechanical|bioprosthetic|artificial|tissue|porcine|bovine)\s+(?:heart\s+)?valve\b/i,'prosthetic valve'],
 [/\bvalve\s+(?:replacement|repair)\b/i,'valve replacement/repair'],
 [/\bmitraclip\b/i,'MitraClip'],
 [/\b(?:prior\s+)?(?:infective\s+)?endocarditis\b/i,'prior endocarditis'],
 [/\bheart\s+transplant\b[^,;\n]{0,40}\b(?:valve|valvular|valvulopathy|regurgitation|insufficiency)\b|\b(?:valve|valvular|valvulopathy|regurgitation|insufficiency)\b[^,;\n]{0,40}\bheart\s+transplant\b/i,'heart transplant with valve disease'],
 [/\bcyanotic\s+(?:chd|congenital\s+heart)\b/i,'cyanotic CHD'],
 [/\b(?:lvad|ventricular\s+assist\s+device)\b/i,'ventricular assist device']
];
const STEP_C_EXTRA=/\b(enoxaparin|lovenox|heparin|fondaparinux|dalteparin|argatroban|bivalirudin)\b/gi;
const HN_SITE=/\b(?:head\s*(?:and|&)?\s*neck|h\s*&\s*n|jaw|mandib(?:le|ular)|maxill(?:a|ary)|oral|oropharyn(?:x|geal)|nasopharyn(?:x|geal)|laryn(?:x|geal)|throat|tonsil|tongue|parotid|salivary|palate|sinus|facial|neck|cervical\s+node)\b/i;
const NON_HN_SITE=/\b(?:chest|thorax|thoracic|lung|pulmonary|breast|pelvi(?:c|s)|prostat(?:e|ic)|abdominal|abdomen|spine|spinal|whole[- ]brain|brain|mediastin(?:al|um)|rectal|cervical\s+cancer|uterine|endometrial|ovarian|bladder|kidney|renal|liver|hepatic)\b/i;
const NON_CORONARY_STENT_RE=/\b(?:ureter(?:al|ic)?|biliary|pancreatic|colonic|esophageal|tracheal|bronchial|airway|carotid|renal|iliac|femoral|venous|hepatic|duct)\s+$/i;
const isNonCoronaryStent=(cl,idx)=>NON_CORONARY_STENT_RE.test(cl.slice(Math.max(0,idx-30),idx));
const LEUK_REM_RE=/\b(?:in\s+remission|remission|cured|resolved|childhood)\b/i;
const STEP_D_ORN=/\b(?:osteoradionecrosis|orn)\b/i;
const STEP_D_RAD=/\b(?:radiation|radiotherapy|xrt|imrt|irradiated|chemoradiation|chemo-?rt)\b/i;
const STEP_G_RE=[
 [/\b(?:mallampati|mp)\s*(?:class\s*)?(?:iii|iv|3|4)\b/i,'Mallampati III–IV'],
 [/\bdifficult\s+(?:airway|intubation)\b/i,'difficult airway'],
 [/\blimited\s+(?:mouth\s+)?opening\b/i,'limited opening'],
 [/\b(?:mouth|jaw)\s+opening\s*(?:<|<=|≤)?\s*(?:1\d|2\d)\s*mm\b/i,'limited opening'],
 [/\btrismus\b/i,'trismus'],
 [/\blimited\s+neck\s+extension\b/i,'limited neck extension'],
 [/\bshort\s+thyromental\b/i,'short thyromental distance'],
 [/\b(?:micrognathia|retrognathia|tmj\s+ankylosis|ankylosing\s+spondylitis|(?:cervical|c-?spine)\s+fusion|tracheostomy|trach|unable\s+to\s+lie\s+flat|stridor|ludwig)\b/i,'airway anatomy / orthopnea / stridor']
];

const BOILERPLATE_WORDS=new Set([
 'caries','carious','evening','evenings','morning','mornings',
 'active','current','home','outpatient','med','meds','medication','medications','medlist','list','rx','drug','drugs',
 'discontinued','inactive','stopped','prior','past','former','held','pmh','medical','history','hx','problem','problems',
 'diagnoses','diagnosis','vitals','vital','signs','labs','lab','laboratory','results','result','plan','procedure',
 'proposed','surgery','anesthesia','anaesthesia','allergy','allergies','allergic','nkda','nka',
 'po','iv','im','sc','sq','subq','sl','pr','inh','topical','patch','inj','injection','infusion','oral',
 'qd','qod','qhs','qam','qpm','bid','tid','qid','prn','daily','weekly','monthly','twice','once','every','times','week','weeks','month','months','day','days','year','years','yr','yrs','ago','q6mo','q3mo','q4w','q6h','q8h','q12h','q24h',
 'mg','mcg','gm','g','kg','lb','lbs','ml','l','unit','units','iu','meq','mmol','mol','pct','percent',
 'tab','tabs','tablet','tablets','cap','caps','capsule','capsules','er','xr','sr','cr','dr','ec','xl','ir','odt','hcl','sodium','potassium','succinate','tartrate','maleate','besylate','calcium','acetate','hydrochloride','sulfate','mesylate','fumarate','citrate','gluconate','solution','suspension','cream','ointment','gel','spray','inhaler','pen','vial','auto',
 'pt','pts','patient','yo','old','male','female','age','aged','wt','weight','ht','height','bp','hr','spo2','o2','bmi','neck','cm','in','inch','inches','mmhg','mm',
 'with','without','for','and','the','from','into','that','this','also','now','currently','on','of','to','at','by','as','or','is','are','was','has','had','have','needs','need','takes','take','taking','under','only','alone','simple','surgical','extraction','extractions','ext','exts','exo','implant','implants','graft','grafts','grafting','biopsy','biopsies','flap','flaps','sinus','lift','ridge','augmentation','alveoloplasty','full','arch','mouth','all','orthognathic','le','fort','bsso','resection','orif','open','reduction','third','3rd','molars','molar','wisdom','teeth','tooth','urgent','urgently','emergency','emergent','elective','sedation','moderate','deep','general','local','ivs','ivsed',
 'no','not','denies','denied','negative','never','nil','quit','previous','previously','history','head','neck','snoring','snores','snore','tired','fatigue','sleepiness','daytime','observed','apnea','choking','osa','cpap','bipap','htn','hypertension','high','blood','pressure','diabetes','diabetic','dm','t1dm','t2dm','obesity','obese','morbid','asthma','copd','gerd','cad','chf','afib','ckd','esrd','dialysis','pregnant','pregnancy','cirrhosis','hepatitis','liver','mallampati','difficult','airway','intubation','limited','opening','trismus','extension','thyromental','short','stop','bang','stopbang','recent','last','today','clinic','home','inr','plt','platelets','platelet','count','a1c','hba1c','hgb','egfr','gfr','crcl','tavr','tavi','valve','replacement','repair','prosthetic','mechanical','bioprosthetic','endocarditis','transplant','lvad','radiation','radiotherapy','xrt','imrt','irradiated','cancer','osteoradionecrosis','orn','abscess','cellulitis','swelling','infection','infected','pain','stable','unstable','decompensated','uncontrolled','bleeding','disorder','angina','arrhythmia','stroke','cva','stent','pci','des','mi','ok','okay','none','yes','class',
 'spo2','pulse','temp','temperature','bpm','anc','potassium','glucose','bg','fsbg','fingerstick','meq','dl','ul','weeks','wk','wks','family','severe','compensated','aortic','stenosis','mitral','oxygen','disease','cell','sickle','malignant','hyperthermia','intoxication','intoxicated','cannabis','hereditary','angioedema','myasthenia','gravis','epilepsy','seizure','seizures','thyroid','pheochromocytoma','anemia','neutropenia',
 'yes','no','none','neg','negative','denied','absent','mild','moderate','critical','controlled','uncontrolled','euthyroid','fhx','psh','shx','pmhx','sex','gender','height','ht','ft','lbs','ra','nc','o2','sat','sao2','tmax','poc','father','mother','mom','dad','sister','brother','sibling','parent','grandmother','grandfather','thinner','thinners','anticoagulant','anticoagulants',
 'other','airway','conditions','procedure','urgency','stated','unknown','unseen','relevant','found'
]);

const UNREC_SKIP=new Set((
 'review systems constitutional fever chills cardiovascular chest palpitations respiratory cough gastrointestinal hematologic bruising prolonged '
 +'immunizations immunization vaccine vaccines vaccination preventive maintenance screening screenings nonreactive reactive '
 +'resolved inactive completed cured active expired historical ended finished questionnaire therapy '
 +'maternal paternal son daughter uncle aunt cousin spouse wife husband caregiver'
).split(' '));

const INTAKE_EXTRA_RE=/\b(?:blood\s+thinner(?:s)?|anticoagulant(?:s)?|antiplatelet(?:s)?|diabet(?:es|ic)|high\s+blood\s+pressure|hypertension|smok(?:er|ing|e)|tobacco|cancer|pregnant|pregnancy)\b/i;
const DETAIL_TAIL_RE=/^(?:if\s+yes|explain|describe|specify|list|comments?|details?|date|due\s+date|when|which|what|n\/a|\[\s*\]\s*unknown|unknown|per\s+patient|for|due\s+to|secondary\s+to|from|after|because|since)\b/i;
const BARE_DOSE_SCHED_RE=/^(?:\d|mwf\b|tts\b|daily\b|bid\b|tid\b|qid\b|prn\b|qhs\b|weekly\b|monthly\b|once\b|twice\b|every\b|as\s+needed\b)/i;
const PURE_SEC_HEAD_RE=/^(?:pmhx?|psh|shx?|fhx?|ros|past\s+(?:medical|surgical)\s+(?:history|hx)|(?:medical|health|surgical|social|family|hematologic)\s+(?:history|hx)|review\s+of\s+systems|problem\s*list|problems|conditions?|medical\s+conditions?|diagnoses|medications?|meds?|hematolog(?:y|ic)|history|hx|questionnaire|intake|general|constitutional)\s*[:\-–—]?\s*$/i;
const CAT_HEAD_RE=/^(?:anticoagulants?|antiplatelets?|blood\s+thinners?|diabet(?:es|ic)(?:\s+(?:medications?|meds?|history))?|cancer(?:\s+(?:history|treatment|therapy))?|oncology|heart\s+(?:disease|conditions?|problems?)|lung\s+(?:disease|conditions?|problems?)|breathing\s+(?:problems?|conditions?)|bleeding\s+(?:disorders?|problems?|conditions?)|kidney\s+(?:disease|problems?)|liver\s+(?:disease|problems?)|thyroid\s+(?:disease|problems?)|neurologic(?:al)?\s+(?:disease|conditions?|problems?)|infectious\s+(?:disease|conditions?)|autoimmune\s+(?:disease|conditions?)|anesthesia\s+(?:problems?|risks?|complications?))\s*[:\-–—?]?\s*$/i;
const TAIL_DOSE_RE=/\b\d+(?:\.\d+)?\s*(?:mg|mcg|[µu]g|gm?|ml|units?|iu|meq)\b|\b(?:daily|bid|tid|qid|prn|qhs)\b/i;
const _scanNorm=x=>typeof norm==='function'?norm(x):String(x||'').toLowerCase().replace(/[^a-z0-9\/]+/g,' ').trim();
function hasClinicalItem(s,allowSys){
 const t=String(s||'').replace(/\([^)]*\)/g,m=>DETAIL_TAIL_RE.test(m.slice(1,-1).trim())?' ':m).trim();
 if(!t)return false;
 if(allowSys&&/^(?:renal|kidney|cardiac|pulmonary|respiratory|hepatic|endocrine|hematolog(?:y|ic)|neurolog(?:y|ic)|gi|gastrointestinal|ent|heent|obstetric|ob\/gyn|infectious|immunolog(?:y|ic)|allerg(?:y|ies)|medications?|meds?)(?:\s+(?:history|hx|conditions?|problems?))?\s*[:\-–—?]?\s*$/i.test(t))return false;
 const n=' '+_scanNorm(t)+' ',nSp=n.replace(/\//g,' ');
 if(typeof FIND!=='undefined'){
  for(const f of FIND){
   for(const syn of f.syn){
    const ns=_scanNorm(syn);
    if(ns&&(n.includes(' '+ns+' ')||nSp.includes(' '+ns.replace(/\//g,' ')+' ')))return true;
   }
  }
 }
 if(EXTRA_SYN.some(([,re])=>{re.lastIndex=0;return re.test(t);}))return true;
 if(ALLERGY_MAP.some(([re])=>re.test(t)))return true;
 return INTAKE_EXTRA_RE.test(t);
}
function isBareClinicalItem(raw){
 const t=String(raw||'').replace(/[?:]\s*$/,'').trim();
 if(!t||/[():,;\d]/.test(t))return false;
 const nt=_scanNorm(t);
 if(!nt)return false;
 if(typeof FIND!=='undefined'){
  for(const f of FIND){
   for(const syn of f.syn){if(_scanNorm(syn)===nt)return true;}
  }
 }
 if(EXTRA_SYN.some(([,re])=>{re.lastIndex=0;const m=re.exec(t);return!!(m&&m[0].length===t.length);}))return true;
 if(ALLERGY_MAP.some(([re])=>{const m=t.match(re);return!!(m&&m[0].length===t.length);}))return true;
 const im=t.match(INTAKE_EXTRA_RE);
 return!!(im&&im[0].length===t.length);
}
const DOSE_UNIT_SRC='(?:mg|mcg|[µu]g|gm?|ml|units?|iu|meq|%)';
const DOSE_TAIL_TOK_SRC='(?:po|iv|im|sc|sq|subq|sl|pr|inh|oral|topical|by\\s+mouth|daily|qd|qod|bid|tid|qid|prn|qhs|qam|qpm|q\\d+h|nightly|weekly|monthly|once|twice|as\\s+needed|at\\s+bedtime|every\\s+(?:day|night|morning|evening|week|month|\\d+\\s*(?:h|hr|hrs|hours?|d|days?|wk|wks|weeks?|mo|mos|months?))|(?:\\d+(?:\\.\\d+)?\\s+)?(?:tab(?:let)?s?|cap(?:sule)?s?|puffs?|drops?)|er|xr|sr|cr|dr|ec|xl)';
const DOSE_FOR_SRC='(?:\\s+for\\s+[a-z0-9\\/-]+(?:\\s+[a-z0-9\\/-]+){0,3})?';
const TRAILING_DOSE_RE=new RegExp('(?:\\s*\\(\\s*|\\s+)\\d+(?:\\.\\d+)?(?:\\s*[-\\/]\\s*\\d+(?:\\.\\d+)?)?\\s*'+DOSE_UNIT_SRC+'\\b(?:\\s+'+DOSE_TAIL_TOK_SRC+'\\b)*(?:\\s*\\))?'+DOSE_FOR_SRC+'$','i');
const TRAILING_SCHED_RE=/(?:\s+(?:po|iv|im|sc|sq|subq|sl|pr|inh|oral|by\s+mouth|daily|qd|qod|bid|tid|qid|prn|qhs|qam|qpm|q\d+h|nightly|weekly|monthly|once\s+daily|twice\s+daily|as\s+needed))+$/i;
const LEADING_DOSE_RE=new RegExp('^\\d+(?:\\.\\d+)?(?:\\s*[-\\/]\\s*\\d+(?:\\.\\d+)?)?\\s*'+DOSE_UNIT_SRC+'\\s+','i');
function isBareItemWithDose(raw){
 const t=String(raw||'').replace(/[?:.]\s*$/,'').trim();
 if(isBareClinicalItem(t))return true;
 let base=t.replace(TRAILING_DOSE_RE,'').replace(LEADING_DOSE_RE,'').trim();
 if(base===t)base=t.replace(TRAILING_SCHED_RE,'').trim();
 const pm=base.match(/^([^(]+?)\s*\(([^()]+)\)$/);
 if(pm&&isBareClinicalItem(pm[1].trim())&&isBareClinicalItem(pm[2].trim()))return true;
 return base!==t&&isBareClinicalItem(base);
}

function normalizeText(raw){
 return String(raw||'')
  .replace(/[\u200b\u200c]/g,'')
  .replace(/[\u2018\u2019]/g,"'")
  .replace(/[\u201C\u201D]/g,'"')
  .replace(/[\u2013\u2014]/g,'-')
  .replace(/[\u00A0\u2009\u2022\u25CF\u25AA\u00B7]/g,' ')
  .split('\n').map((l,li,arr)=>{
   const u='(?:\\[\\s*\\]|\\(\\s*\\)|[☐□])',k='(?:\\[[xX]\\]|\\([xX✓✔]\\)|[☑☒✅✓✔])';
   const pairRe=new RegExp('(?:'+u+'\\s*(?:Yes|No)\\s*'+k+'\\s*(?:Yes|No)\\b|'+k+'\\s*(?:Yes|No)\\s*'+u+'\\s*(?:Yes|No)\\b|\\b(?:Yes|No)\\s*'+u+'\\s*(?:Yes|No)\\s*'+k+'|\\b(?:Yes|No)\\s*'+k+'\\s*(?:Yes|No)\\s*'+u+')','gi');
   const pairs=[...l.matchAll(pairRe)];
   if(!pairs.length)return l;
   const head=l.slice(0,pairs[0].index).trim();
   const prefRe=/^(?:(?:[-*+]|\(?\d+[.)]?|[a-z][.)])\s*)*$/i;
   const lastP=pairs[pairs.length-1];
   const tailRaw=l.slice(lastP.index+lastP[0].length).trim();
   const tailClean=tailRaw.replace(/\([^)]*\)/g,'').trim();
   const tailIsDetail=!tailRaw||DETAIL_TAIL_RE.test(tailRaw)||(!!tailRaw&&!tailClean&&DETAIL_TAIL_RE.test(tailRaw.replace(/^\(|\)$/g,'').trim()));
   const tailIsItem=!tailIsDetail&&hasClinicalItem(tailRaw,false);
   /* Only a colon ':' introduces a label-first checkbox after a middle label; '?' is valid at the end of a box-first question. */
   const midHasColon=pairs.slice(1).some((p,idx)=>/:\s*$/.test(l.slice(pairs[idx].index+pairs[idx][0].length,p.index)));
   const yesPairRe=new RegExp('^(?:'+k+'\\s*Yes\\s*'+u+'\\s*No|'+u+'\\s*No\\s*'+k+'\\s*Yes|Yes\\s*'+k+'\\s*No\\s*'+u+'|No\\s*'+u+'\\s*Yes\\s*'+k+')$','i');
   let nIdx=li+1;
   while(nIdx<arr.length&&!arr[nIdx].trim())nIdx++;
   const nextL=(arr[nIdx]||'').trim();
   const nextM=nextL.match(new RegExp('^'+pairRe.source,'i'));
   const nextAfter=nextM?nextL.slice(nextM[0].length).trim():'';
   const nextAfterIsDetail=!!nextAfter&&(DETAIL_TAIL_RE.test(nextAfter)||((BARE_DOSE_SCHED_RE.test(nextAfter)||/^\([^)]*\)[.:;,]?$/.test(nextAfter))&&!hasClinicalItem(nextAfter,false)));
   const nextHasPair=!!nextM&&(!nextAfter||nextAfterIsDetail||new RegExp(pairRe.source+'\\s*$','i').test(nextAfter));
   const nextIsYes=!!(nextM&&yesPairRe.test(nextM[0]));
   const nextIsNo=!!(nextM&&!nextIsYes);
   let boxFirst=false,negBareTail=false;
   if(!head||prefRe.test(head)){
    /* Wrapped label-first continuation like "Diabetes:\n[X] Yes [ ] No Hemophilia: [ ] Yes [X] No" stays label-first. */
    boxFirst=!(midHasColon&&!tailIsItem);
   }else if(!midHasColon&&!tailIsDetail){
    const hStrip=head.replace(/^(?:[-*+]|\(?\d+[.)]|[a-z][.)])\s+/gi,'').trim();
    const hCore=hStrip.replace(/\s*(?:[-*+]|\(?\d+[.)]|[a-z][.)])\s*$/g,'').trim();
    const isPureSec=PURE_SEC_HEAD_RE.test(hCore);
    const isCatHead=!isPureSec&&CAT_HEAD_RE.test(hCore);
    const headIsItem=!isPureSec&&!isCatHead&&hasClinicalItem(hStrip,true);
    const midHasDose=pairs.slice(1).some((p,idx)=>TAIL_DOSE_RE.test(l.slice(pairs[idx].index+pairs[idx][0].length,p.index)));
    const midHasQ=pairs.slice(1).some((p,idx)=>/\?\s*$/.test(l.slice(pairs[idx].index+pairs[idx][0].length,p.index)));
    const tailIsStmt=/^[^?]*:\s*\S/.test(tailRaw)||/^(?:pt\.?|patient|he|she|they|currently|also|plus|note)\b/i.test(tailRaw)||(pairs.length>=2&&!midHasDose&&TAIL_DOSE_RE.test(tailRaw))||(/\?\s*$/.test(head)&&midHasQ&&!/\?\s*$/.test(tailRaw));
    if(!headIsItem&&!nextHasPair&&!(isCatHead&&tailIsStmt)){
     if(tailIsItem&&(tailClean||!isCatHead||!yesPairRe.test(lastP[0]))){
      boxFirst=true;
     }else{
      const tailText=tailClean||(pairs.length===1?tailRaw.replace(/^\(|\)$/g,''):'').trim();
      if(!isCatHead&&/[a-z]{2}/i.test(tailText)&&!BARE_DOSE_SCHED_RE.test(tailText)){
       if(isPureSec||pairs.length>=3||!pairs.slice(1).some((p,idx)=>yesPairRe.test(p[0])&&!yesPairRe.test(pairs[idx][0]))){
        boxFirst=true;
       }
      }
     }
    }
    if(!boxFirst&&((nextIsNo&&(isBareClinicalItem(tailRaw)||((nextHasPair||!yesPairRe.test(lastP[0]))&&isBareItemWithDose(tailRaw))))||(isBareClinicalItem(tailRaw)&&headIsItem&&pairs.length>=2&&!pairs.some(p=>yesPairRe.test(p[0]))&&!nextIsYes))){
     negBareTail=true;
    }
    if(boxFirst&&isCatHead&&!pairs.some(p=>yesPairRe.test(p[0]))){
     l=l.slice(pairs[0].index);
    }
   }
   if(negBareTail){
    const cut=lastP.index+lastP[0].length;
    l=l.slice(0,cut)+' no\u00a0'+l.slice(cut).replace(/^\s+/,'');
   }
   const posOut=boxFirst?(/\S/.test(head)?'\n\u200b':'\n\u200c'):': Yes\n',negOut=boxFirst?'\nno\u00a0':': No\n';
   return l
    .replace(new RegExp(u+'\\s*Yes\\s*'+k+'\\s*No\\b','gi'),negOut)
    .replace(new RegExp(k+'\\s*Yes\\s*'+u+'\\s*No\\b','gi'),posOut)
    .replace(new RegExp(k+'\\s*No\\s*'+u+'\\s*Yes\\b','gi'),negOut)
    .replace(new RegExp(u+'\\s*No\\s*'+k+'\\s*Yes\\b','gi'),posOut)
    .replace(new RegExp('\\bYes\\s*'+u+'\\s*No\\s*'+k,'gi'),negOut)
    .replace(new RegExp('\\bYes\\s*'+k+'\\s*No\\s*'+u,'gi'),posOut)
    .replace(new RegExp('\\bNo\\s*'+k+'\\s*Yes\\s*'+u,'gi'),negOut)
    .replace(new RegExp('\\bNo\\s*'+u+'\\s*Yes\\s*'+k,'gi'),posOut);
  }).join('\n')
  .replace(/\b(ag\s*\/\s*ab|ab\s*\/\s*ag),\s*((?:3rd|4th|third|fourth)\s+gen(?:eration)?)\b/gi,'$1 $2')
  .replace(/(?:[☑☒✅✓✔]|(?:^|[ \t,;|])\[[xX]\])\s*/gm,(m,off,str)=>{
   const ls=str.lastIndexOf('\n',off-1)+1;
   return /\S/.test(str.slice(ls,off))?'\n\u200b':'\n\u200c';
  })
  .replace(/\n[\u200b\u200c](?![ \t]*(?:med(?:ication)?s?(?!\s*(?:list|history|rec))|problems?(?!\s*list)|conditions?|hx|history)\b)/gi,'\n')
  .replace(/(?:[☐□]|(?:^|[\s,;|])\[\s\])\s*/g,'\nno\u2009')
  .replace(/(\d\s*)rn(?=g\b|cg\b|l\b|eq\b|mol\b)/gi,'$1m')
  .replace(/(?<![a-z0-9])(sp|sa)02(?![a-z0-9])/gi,'$1O2')
  .replace(/(?<![a-z0-9])02(\s*sat)/gi,'O2$1')
  .replace(/\b(hb|hgb|hg)\s*a[lI]c\b/gi,'$1A1c')
  .replace(/(?<![a-z0-9])A[lI]c(?=\s*[:=]?\s*\d+(?:\.\d+)?\s*(?:%|mmol\s*\/\s*mol))/g,'A1c')
  .replace(/(?<![a-z0-9])[l1]NR(?=\s*[:=]?\s*\d)/g,'INR')
  .replace(/\bPT\s*\/\s*[l1]NR\b/g,'PT/INR')
  .replace(/(\b(?:bp|b\/p|blood\s+pressure|hr|heart\s*rate|pulse|spo2|sao2|o2\s*sat|temp(?:erature)?|wt|weight|ht|height|bmi|age|sex|gender|inr|pt\/inr|a1c|hba1c|hga1c|hgb|hb|anc|k\+?|potassium|glucose|bg|fsbg|egfr|gfr|platelets?|plt|allerg(?:y|ies)|pmh|pmhx|meds?|medications?|active\s+medications?|problem\s*list|problems|plan|vitals?|labs?|family\s+history|fhx)\b)\s*\|\s*/gi,'$1: ')
  .replace(/\s*\|\s*/g,', ')
  .replace(/\(!\)/g,' ')
  .replace(/\t+/g,' ');
}

const LAB_UNIT='(%|mmol ?\\/ ?mol|g ?\\/ ?d?l|mg ?\\/ ?dl|meq ?\\/ ?l|[mµu]mol ?\\/ ?l|ng ?\\/ ?ml|ml ?\\/ ?min(?: ?\\/ ?1\\.73 ?m(?:2|²|\\^2))?|k ?\\/ ?(?:[uµ]|mc)l|x ?10(?:\\^|e|\\*)?[39] ?\\/ ?(?:[uµ]|mc)?l|10(?:\\^|e|\\*)?[39] ?\\/ ?(?:[uµ]|mc)?l|thous?(?:and)?s? ?\\/ ?(?:[uµ]|mc)l|cells ?\\/ ?(?:[uµ]|mc)l|\\/ ?(?:[uµ]|mc)l|[uµm]?iu ?\\/ ?m?l|u ?\\/ ?l|sec(?:onds)?)(?![a-z])';
/* ===== Real chart layouts (v3.82.0) =====
   Table column headings carry no patient fact. A label alone on its line takes the value on the next line only when one label meets one value;
   a run of labels or a run of values is a column, and columns are never matched up. */
const TABLE_HEAD_RE=/^(?:diagnosis|allergens?|reactions?|severity|component|dispense|refills?)(?:[\s,]+(?:date(?:\s+noted)?|reactions?|severity|type|noted|comments?|latest|value|ref(?:erence)?(?:\s+range)?|range|units?|flag|status|and|&|\/|refills?))*$/i;
const NEXT_BP_RE=/^\d{2,3}\s*\/\s*\d{2,3}(?:\s*mm\s*hg)?$/i;
const NEXT_VAL_RE=new RegExp('^[<>≤≥]?\\s*\\d{1,4}(?:\\.\\d+)?\\s*(?:bpm|°?\\s*[fc]|'+LAB_UNIT+')?\\s*(?:\\(?(?:H|L|HH|LL|high|low)\\)?)?$','i');
const NEXT_VITAL_RE=/^(?:heart\s*rate|hr|pulse(?:\s+rate)?|resp(?:iratory)?(?:\s*rate)?|resps|rr|sp\s?o2|sao2|o2\s*sat(?:uration)?|oxygen\s+saturation|temp(?:erature)?|bmi)$/i;
const NEXT_LAB_RE=/^(?:h(?:a)?emoglobin(?:\s*a1c)?|hb\s?a1c|hgb(?:\s*a1c)?|a1c|hct|h(?:a)?ematocrit|inr|(?:pt\s*\/\s*)inr|platelets?(?:\s+count)?|plts?|wbc|white\s+(?:blood\s+)?cell\s+count|anc|creatinine|cr|bun|e\s?gfr|gfr|potassium|k|sodium|na|glucose|albumin|(?:total\s+)?bilirubin|alt|ast|tsh|a?ptt|cd4(?:\s+count)?|lvef|ef|ejection\s+fraction|chloride|co2|bicarbonate|calcium|magnesium)$/i;
const BARE_DOSE_RE=/^\d[\d,]*(?:\.\d+)?\s*(?:mg|mcg|[µu]g|gm?|units?|iu|meq)$/i;
const WRAP_SIG_RE=/^\d[\d.,]*(?:\s*-\s*\d[\d.,]*)?\s*(?:mg|mcg|[µu]g|gm?|units?|iu|meq)\b/i;
const WRAP_PAIRS=[
 [/^atrial$/i,/^(?:fibrillation|flutter)\b/i],
 [/^(?:congestive\s+)?heart$/i,/^(?:failure(?!\s+to\s+thrive)|attack|valve|block)\b/i],
 [/^(?:obstructive\s+)?sleep$/i,/^apnea\b/i],
 [/^chronic\s+kidney$/i,/^disease\b/i],
 [/^end[- ]stage\s+(?:renal|kidney|liver)$/i,/^(?:disease|failure)\b/i],
 [/^(?:drug[- ]eluting|bare[- ]metal|coronary)$/i,/^stents?\b/i],
 [/^(?:prosthetic|mechanical|bioprosthetic|artificial)(?:\s+heart)?$/i,/^valves?\b/i],
 [/^malignant$/i,/^hyperthermia\b/i],
 [/^myasthenia$/i,/^gravis\b/i],
 [/^adrenal$/i,/^insufficiency\b/i],
 [/^von\s+willebrand$/i,/^disease\b/i],
 [/^sickle\s+cell$/i,/^(?:disease|anemia|crisis)\b/i],
 [/^hereditary$/i,/^angioedema\b/i],
 [/^head\s+(?:and|&)\s+neck$/i,/^(?:radiation|radiotherapy|xrt|imrt|cancer)\b/i],
 [/^(?:myocardial|pulmonary)$/i,/^(?:infarction|embolism|hypertension|fibrosis)\b/i],
 [/^deep\s+vein$/i,/^thrombosis\b/i],
 [/^aortic$/i,/^stenosis\b/i],
 [/^liver$/i,/^(?:disease|failure|cirrhosis)\b/i]
];
/* "Hemoglobin 13.5 - 17.5 g/dL 11.2 (L)": the range comes first, the result after it. A range with no result after it is not a result. */
const LAB_UNIT_NC=LAB_UNIT.replace(/^\(/,'(?:'),REF_RANGE_RE=new RegExp('(?<![a-z0-9])('+NEXT_LAB_RE.source.slice(1,-1).replace('|lvef|ef|ejection\\s+fraction','')+')\\s*[:=]?\\s*\\(?(?:\\d+(?:\\.\\d+)?\\s*(?:-|–|to)\\s*\\d+(?:\\.\\d+)?(?![\\d.\\/-])|(?:[<>≤≥]=?)\\s*(?:or\\s*=\\s*)?\\d+(?:\\.\\d+)?(?=\\s*(?:'+LAB_UNIT_NC+')?\\)?\\s+[<>]?\\d+(?:\\.\\d+)?(?![\\d.\\/-])))\\s*('+LAB_UNIT_NC+')?\\)?(?:\\s+([<>]?\\d+(?:\\.\\d+)?)(?![\\d.\\/-]))?','gi');
function layoutLines(lines,flags={}){
 const rawL=lines.map(x=>x.trim().replace(/^[-*+]\s+/,'')).filter(Boolean),L=[],out=[],lbl=x=>(x||'').replace(/\s*:$/,'').trim();
 for(let i=0;i<rawL.length;i++){
  const a=rawL[i],b=rawL[i+1],prev=rawL[i-1],next2=rawL[i+2];
  if(b){
   const isPair=!/[:?]/.test(b)&&WRAP_PAIRS.some(([r1,r2])=>r1.test(a)&&r2.test(b));
   const isDrugCol=(prev&&aiDrugName(prev))||(next2&&WRAP_SIG_RE.test(next2));
   const isDrugWrap=!isDrugCol&&!/[\s:0-9]/.test(a)&&aiDrugWord(a)&&WRAP_SIG_RE.test(b)&&!BARE_DOSE_RE.test(b);
   if(isPair||isDrugWrap){L.push(a+' '+b);i++;continue;}
  }
  L.push(a);
 }
 const isBP=x=>/^(?:bp|b\/p|blood\s+pressure)$/i.test(lbl(x)),isLabel=x=>isBP(x)||NEXT_VITAL_RE.test(lbl(x))||NEXT_LAB_RE.test(lbl(x)),isVal=x=>!!x&&(NEXT_BP_RE.test(x)||NEXT_VAL_RE.test(x));
 for(let i=0;i<L.length;i++){
  let x=L[i].replace(/(\bhistory)\s+diagnosis(?:\s+date)?$/i,'$1:');const v=L[i+1];
  if(/^component\s+(?:latest\s+)?(?:value|ref|range|flag)/i.test(x)){out.push('Labs:');continue;}
  if(TABLE_HEAD_RE.test(x)){if(/^allergen/i.test(x))out.push('Allergies:');continue;}
  if(isLabel(x)&&!isLabel(L[i-1])&&!isVal(L[i+2])&&(isBP(x)?NEXT_BP_RE.test(v||''):NEXT_VAL_RE.test(v||''))){
   out.push((NEXT_LAB_RE.test(lbl(x))?'\u0002labs\u0002':'\u0002vitals\u0002')+lbl(x)+': '+v);i++;continue;
  }
  if(isLabel(x)&&(isLabel(L[i-1])||isLabel(v)||isVal(L[i+2]))&&L.slice(i+1,i+13).some(isVal))flags.apart=true;
  /* "Creatinine, Serum 1.62" */
  x=x.replace(/([a-z]),?\s+(?:serum|plasma|random|fasting|whole\s+blood|poc)(?=\s*[:=]?\s*[<>]?\d)/gi,'$1');
  x=x.replace(/\bapprox\.\s/gi,'approx ').replace(FLAG_UNIT_RE,'$1 $3 ($2)').replace(REF_RANGE_RE,(...a)=>{const[lab,unit,val]=[a[1],a[2],a[a.length-3]];return val?`${lab} ${val}${unit?' '+unit:''}`:`${lab} `;});
  out.push(x);
 }
 return out;
}

/* ===== v3.83.0: a finding is selected only when the chart supports it ===== */
/* Misspelling match. Look-alike scan letters are folded first; a swapped pair counts as one edit. */
const ocrFold=w=>w.replace(/rn/g,'m').replace(/[il1|]/g,'l').replace(/0/g,'o').replace(/vv/g,'w').replace(/cl/g,'d');
function typoDist(a,b){
 const d=[];
 for(let i=0;i<=a.length;i++){d[i]=[i];for(let j=1;j<=b.length;j++)d[i][j]=i?0:j}
 for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){
  d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));
  if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);
 }
 return d[a.length][b.length];
}
/* Distance as typed or after folding, whichever is closer; 99 when the first letters differ. */
function typoGap(w,s,max){
 const one=(a,b)=>a[0]===b[0]&&Math.abs(a.length-b.length)<=max?typoDist(a,b):99;
 return Math.min(one(w,s),one(ocrFold(w),ocrFold(s)));
}
const typoWithin=(w,s,max)=>typoGap(w,s,max)<=max;
/* Real words that sit one or two letters from a drug or disease name. They are never read as a misspelling of it. */
const NOT_A_TYPO=new Set(('apart betta grave latus lyric petal relax silos ultra aspiring bronchial bronchiole bronchioles bronchiolitis buffering burans copulation congelation cortex cortes cortez creatine creating crestline '
 +'edible effluent efficient efficiency empyema endocardial endocardium evenly eventide fluent glyceride graces grades graders grapes grates gravel graven graver groves greaves '
 +'hematites hemophilus haemophilus hyperemesis inulin irrelated lyrical lyrics macrocytosis marian mariana martian metacone methane morphing neural neuronal neurogenic neurotic nicotinic '
 +'obstetrics obstetrical obstetrician orbital overset palate palates palatal palmate papermaker peacemaker pentobarbital phenazine placeless placemaker plantlets poignancy predication '
 +'premeditation prenasal program programs prolix radiating radiate radiates radiator radiative recast recitation reclasp reclass reclination redact reflation relation relations repast '
 +'restoral singular singularly sterol sterols strike strode stroker strove symbiont synthol triadic trickster tricycle tridental trimeter triplicity tristan ultras valerate vasoconstriction vellum wheeling').split(' '));
let findWordsFor=null,findWords=new Set();
function knownWords(){
 if(findWordsFor!==FIND){findWordsFor=FIND;findWords=new Set();for(const f of FIND)for(const x of f.syn)norm(x).split(/[ /]+/).forEach(w=>{if(w.length>4)findWords.add(w)});}
 return findWords;
}

/* A test that is only named or ordered ("Labs: renal fxn, HbA1c") is not a result or a diagnosis. */
const TEST_NAME_RE=/^(?:inr|pt[\/ ]inr|prothrombin time|international normalized ratio|coags|coagulation|platelets?|plts?|platelet count|(?:hb|hemoglobin |haemoglobin )?a1c|hb a1c|glycated hemoglobin|glycosylated|renal|e?gfr|creatinine|hemoglobin|absolute neutrophil count)$/;
const ORDER_RE=/\b(?:check|order(?:ed|s|ing)?|obtain|repeat|pending|recheck|draw|request(?:ed)?|await(?:ing)?|send(?:\s+for)?|need(?:s|ed)?|labs?)\b/i;
const TEST_FUNC_RE=/^[a-z0-9\/ ]*?\s*\b(?:function|fxn|panel|profile|tests?|labs?)\b/i;
const ABNORMAL_RE=/\b(?:low|high|elevated|abnormal|decreas\w*|reduc\w*|impair\w*|poor|worsen\w*|declin\w*|critical|severe|mild|moderate|chronic|acute|end[- ]stage|disease|failure|insufficiency|dysfunction|impairment|stage|supratherapeutic|subtherapeutic|uncontrolled)\b/i;
function testNameOnly(cl,hit,idx){
 if(!TEST_NAME_RE.test(hit)||/\d/.test(cl.low.replace(/\b(?:hb|hg|hgb)?a1c\b|\b25[- ]?\(?oh\)?/g,' '))||ABNORMAL_RE.test(cl.low))return false;
 return cl.sec==='labs'||!!cl.order||ORDER_RE.test(cl.low)||TEST_FUNC_RE.test(cl.low.slice(Math.max(0,idx)+hit.length));
}
/* Explicit normal routine CBC/CMP values and comparative eGFR >=60 never create false disease findings. */
const MONTH_WORD='(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const LAB_DATE_RE=new RegExp('\\b(?:(?:(?:\\d{1,2}\\/\\d{1,2}\\/\\d{2,4}|\\d{1,2}-\\d{1,2}-\\d{2,4}|\\d{1,2}\\.\\d{1,2}\\.\\d{2,4})(?!\\.\\d)|(?:19|20)\\d{2}[\\/.-]\\d{1,2}[\\/.-]\\d{1,2}|\\d{1,2}[\\/.-](?:19|20)\\d{2}|(?:0?[1-9]|1[0-2])\\/(?:0?[1-9]|[12]\\d|3[01])(?=\\s*[:)]|\\s+\\d))(?:\\s+(?:at\\s+)?\\d{1,2}:\\d{2}(?::\\d{2})?(?:\\s*[ap]m)?)?|'+MONTH_WORD+'\\.?\\s+\\d{1,2}(?:,?\\s+(?:19|20)?\\d{2})?(?:\\s+\\d{1,2}:\\d{2}(?:\\s*[ap]m)?)?)\\b','gi');
const isPlausibleRef=(fid,hLow,valNum,a,b)=>{
 if(valNum==null||!(a<b)||!(a<=valNum&&valNum<=b))return false;
 if(fid==='anemia'){
  if(/^(?:hgb|hb|hemoglobin)$/.test(hLow))return a>=10.5&&b<=20;
  return valNum>=100?a>=1000:a>=1;
 }
 if(fid==='renal'){
  if(/^(?:creatinine|cr|scr)$/.test(hLow))return b<=1.6;
  return a>=60;
 }
 return false;
};
const isPlausibleCmp=(valNum,op,bound)=>valNum!=null&&((op[0]==='<'||op[0]==='≤')?valNum<=bound:valNum>=bound);
const REF_LBL='(?:(?:ref(?:erence)?\\.?|normal|expected)(?:\\s+(?:ranges?|intervals?|values?))?(?:\\s*\\([^)]*\\))?\\s*[:=]?\\s*|ranges?(?:\\s*\\([^)]*\\))?\\s*[:=]\\s*)';
const stripLabMeta=(s,fid,hLow,valNum)=>s
 .replace(new RegExp('\\(\\s*(?:'+REF_LBL+')?(?:([<>≤≥]=?)\\s*(\\d+(?:,\\d{3})*(?:\\.\\d+)?)|(\\d+(?:,\\d{3})*(?:\\.\\d+)?)\\s*(?:-|–|to)\\s*(\\d+(?:,\\d{3})*(?:\\.\\d+)?))(?:\\s*[a-z\\/\\^²0-9µ%.-]*)?\\s*\\)','gi'),(m,op,cv,a,b)=>((op&&isPlausibleCmp(valNum,op,+cv.replace(/,/g,'')))||(a&&isPlausibleRef(fid,hLow,valNum,+a.replace(/,/g,''),+b.replace(/,/g,''))))?' ':m)
 .replace(new RegExp('\\b('+REF_LBL+')?(?:([<>≤≥]=?)\\s*(\\d+(?:,\\d{3})*(?:\\.\\d+)?)|(\\d+(?:,\\d{3})*(?:\\.\\d+)?)\\s*(?:-|–|to)\\s*(\\d+(?:,\\d{3})*(?:\\.\\d+)?))(?:\\s*(?:g\\s*\\/\\s*dl|mg\\s*\\/\\s*dl|k\\s*\\/\\s*(?:[uµ]|mc)l|\\/\\s*(?:[uµ]|mc)l|ml\\s*\\/\\s*min(?:\\s*\\/\\s*1\\.73\\s*m(?:2|²|\\^2))?))?(?=\\s|$|[,;)\\]])','gi'),(m,ref,op,cv,a,b)=>((ref&&op&&isPlausibleCmp(valNum,op,+cv.replace(/,/g,'')))||(a&&isPlausibleRef(fid,hLow,valNum,+a.replace(/,/g,''),+b.replace(/,/g,''))))?' ':m)
 .replace(LAB_DATE_RE,' ')
 .replace(/1\.73\s*m(?:2|²|\^2)/gi,' ')
 .replace(/(?:x\s*)?10(?:\^|e|\*)?[39]\s*\/\s*(?:[uµ]|mc)?l\b/gi,' ')
 .replace(/\(\s*\)/g,' ');
const FOLLOW_CUE_RE=/\b(?:now|repeat(?:ed)?|recheck(?:ed)?|today|yesterday|current(?:ly)?|latest|recent(?:ly)?|most\s+recent|follow[- ]?up|f\/u|then|post[- ]?op|postop|pre[- ]?op|preop|down|up|to|at|on|was|prior|prev(?:ious)?|baseline|rose|increased?|doubled?|dropped?|fell|decreased?|declined?|worsened?|still|high|low|critical|abnormal)\b|->|→|[:=]/gi;
function normalLabOnly(cl,fid,hLow,clauses,ci){
 const t=cl.low;
 if(/\b(?:baseline|prev(?:ious)?|prior|was|from|rose|increased|doubled|dropped|fell|decreased|declined)\b|->|→|\bto\s+\d/i.test(t))return false;
 let valNum=null,isNormal=false;
 if(fid==='anemia'){
  if(/^(?:hgb|hb|hemoglobin)$/.test(hLow)&&!/\(l{1,2}\)|\b(?:low|anemi[ac]|decreased|abnormal)\b/i.test(t)){
   const m=t.match(/\b(?:hgb|hb|hemoglobin)(?!\s*a1c)\s*[:=]?\s*(\d{1,2}(?:\.\d+)?)\s*g\s*\/\s*dl\b/i);
   if(m&&+m[1]>=13.5){valNum=+m[1];isNormal=true;}
  }
  if(!isNormal&&/^(?:anc|absolute\s+neutrophil(?:\s+count)?)$/.test(hLow)&&!/\(l{1,2}\)|\b(?:low|neutropen\w*)\b/i.test(t)){
   const m=t.match(/\b(?:anc|absolute\s+neutrophil(?:\s+count)?)\s*[:=]?\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(k\s*\/\s*(?:[uµ]|mc)l|x\s*10(?:\^|e|\*)?3\s*\/\s*(?:[uµ]|mc)l|\/\s*(?:[uµ]|mc)l|cells\s*\/\s*(?:[uµ]|mc)l)\b/i);
   if(m){const rawV=+m[1].replace(/,/g,''),cnt=/^(?:k|x)/i.test(m[2].trim())?rawV*1000:rawV;if(cnt>=1500){valNum=rawV;isNormal=true;}}
  }
 }
 if(!isNormal&&fid==='renal'&&!/\(l{1,2}\)|\(h{1,2}\)|\b(?:high|low|elevated|ckd|kidney|renal|dialysis|esrd|eskd|failure|impair\w*|insufficien\w*)\b/i.test(t)){
  if(/^(?:creatinine|cr|scr)$/.test(hLow)){
   const m=t.match(/\b(?:creatinine|scr|cr)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*mg\s*\/\s*dl\b/i);
   if(m&&+m[1]<=1.2){valNum=+m[1];isNormal=true;}
  }
  if(!isNormal&&/^e?\s*gfr$/.test(hLow)){
   const m=t.match(/\be?\s*gfr\s*[:=]?\s*(?:>=|>|≥)\s*(\d+(?:\.\d+)?)/i);
   if(m&&+m[1]>=60){valNum=+m[1];isNormal=true;}
  }
 }
 if(!isNormal)return false;
 if((stripLabMeta(t,fid,hLow,valNum).match(/\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g)||[]).length>1)return false;
 const followValRe=fid==='anemia'
  ?(/^(?:hgb|hb|hemoglobin)$/.test(hLow)?/^(?:[<>≤≥]\s*)?\d{1,2}(?:\.\d+)?(?:\s*(?:-|–|\bto\b)\s*\d{1,2}(?:\.\d+)?)?(?:\s*g\s*\/\s*dl)?$/i:/^(?:[<>≤≥]\s*)?(?:\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)(?:\s*(?:-|–|\bto\b)\s*(?:\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?))?(?:\s*(?:k\s*\/\s*(?:[uµ]|mc)l|x\s*10(?:\^|e|\*)?3\s*\/\s*(?:[uµ]|mc)l|\/\s*(?:[uµ]|mc)l|cells\s*\/\s*(?:[uµ]|mc)l))?$/i)
  :(/^(?:creatinine|cr|scr)$/.test(hLow)?/^(?:[<>≤≥]\s*)?\d{1,2}(?:\.\d+)?(?:\s*(?:-|–|\bto\b)\s*\d{1,2}(?:\.\d+)?)?(?:\s*mg\s*\/\s*dl)?$/i:/^(?:[<>≤≥]=?\s*)?\d{1,3}(?:\.\d+)?(?:\s*-\s*\d{1,3}(?:\.\d+)?)?(?:\s*ml\s*\/\s*min(?:\s*\/\s*1\.73\s*m(?:2|²|\^2))?)?$/i);
 const companionRe=fid==='anemia'?/^(?:hct|hematocrit)\b/i:/^bun\b/i;
 const refStructRe=/^([a-z.(][a-z.()\/\s-]{0,36}[:=]\s*|[a-z.(][a-z.()\/\s-]{0,28}\s+)?\(?\s*(?:([<>≤≥]=?)\s*(\d+(?:,\d{3})*(?:\.\d+)?)|(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:,\d{3})*(?:\.\d+)?))(?:\s*(?:g\s*\/\s*dl|mg\s*\/\s*dl|k\s*\/\s*(?:[uµ]|mc)l|\/\s*(?:[uµ]|mc)l|ml\s*\/\s*min(?:\s*\/\s*1\.73\s*m(?:2|²|\^2))?))?\s*\)?$/i;
 const refWordRe=/\b(?:ref(?:erence)?|norm(?:al)?|expect(?:ed)?|ranges?|limits?|cutoffs?|intervals?|values?)\b/i;
 for(let j=ci+1;clauses&&j<clauses.length&&j<=ci+3;j++){
  const nc=clauses[j];
  if(nc.grp!==cl.grp||nc.sec!==cl.sec)break;
  const nt=nc.low.trim();
  const rm=nt.match(refStructRe);
  if(rm){
   const pref=(rm[1]||'').trim();
   FOLLOW_CUE_RE.lastIndex=0;
   const prefFollow=pref&&FOLLOW_CUE_RE.test(pref.replace(/[:=]/g,' '));
   FOLLOW_CUE_RE.lastIndex=0;
   const hasRefWord=refWordRe.test(pref);
   if(!prefFollow){
    const okRef=rm[2]?(hasRefWord&&isPlausibleCmp(valNum,rm[2],+rm[3].replace(/,/g,''))):isPlausibleRef(fid,hLow,valNum,+rm[4].replace(/,/g,''),+rm[5].replace(/,/g,''));
    if(okRef)continue;
    if(hasRefWord)return false;
   }
  }
  const rem=nt
   .replace(LAB_DATE_RE,' ')
   .replace(/\b(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:(?:g\s*\/\s*dl|mg\s*\/\s*dl|k\s*\/\s*(?:[uµ]|mc)l|\/\s*(?:[uµ]|mc)l|ml\s*\/\s*min(?:\s*\/\s*1\.73\s*m(?:2|²|\^2))?)\s*)?(?:-|–|\bto\b)\s*(\d+(?:,\d{3})*(?:\.\d+)?)\b/gi,'$1-$2')
   .replace(/\(\s*(?:h{1,2}|l{1,2}|high|low|critical|abnormal)\s*\)/gi,' ')
   .replace(/(?<=^|[\s\d])(?:h{1,2}|l{1,2})(?=\s|$)/gi,' ')
   .replace(FOLLOW_CUE_RE,' ')
   .replace(/[()[\]]/g,' ')
   .replace(/\s+/g,' ').trim();
  if(rem&&followValRe.test(rem)&&!/^(?:19|20)\d{2}$/.test(rem))return false;
  if(companionRe.test(nt))continue;
  if(!(rem.split(/\s+/).filter(Boolean).length<=3&&!/\d/.test(rem)))break;
 }
 return true;
}

const DDX_RE=/\b(?:ddx|d\/dx|differential(?:\s+(?:diagnos[ie]s|dx))?(?!\s*(?:count|blood|wbc|:?\s*\d)))\b/i;
/* A new statement about the patient ends the differential. */
const DDX_END_RE=/^(?:and\s+|but\s+)?(?:(?:the\s+)?(?:patient|pt|he|she|they)\b|also\b|has\b|(?:known|pmhx?|history|hx|s\/p)\b)/i;
const MRONJ_TALK_RE=/\b(?:risks?|discuss(?:ed|ion)?|counsel(?:l?ed|l?ing)?|inform(?:ed)?|educat(?:ed|ion)|warn(?:ed|ing)?|rule\s+out|r\/o|vs|versus|prevent(?:ion)?|avoid)\b/i;
/* A stage or "known" makes it a finding even beside a risk talk. */
const MRONJ_SURE_RE=/\bstage\s*(?:[0-3]|i{1,3})\b|\b(?:known|confirmed|established)\s+mronj\b/i;
const MRONJ_UNSURE_RE=/\b(?:possible|possibly|probable|suspect(?:ed)?|suspicious|concern(?:s|ing)?|consider|likely|evaluat(?:e|ion)|questionable)\b|\?/i;

/* "Denies a, b, or c" covers the whole list. It ends at a dose, a positive statement or a new sentence. */
const DENY_LEAD_RE=/^(?:[a-z][a-z \/]{1,30}:\s*)?(?:(?:the\s+)?(?:patient|pt|he|she|they)\.?\s+)?(?:also\s+|currently\s+)?(?:denies|denied|denying|negative\s+for|(?:has\s+)?no\s+(?:known\s+|prior\s+|personal\s+|previous\s+|past\s+)*(?:medical\s+)?(?:hx|history)\s+of)\b|^[^:]*:?[^:]*?\b(?:denies|denying)\b/i;
/* Digits that belong to a name, not a value: SGLT2, GLP-1, type 2, stage 3, factor VIII/8. */
const NAME_NUM_RE=/\b(?:sglt|glp|cox|covid|p2y|cyp|t|ckd|h|b|hep(?:atitis)?|omega|vitamin\s+[a-z])[- ]?\d+[a-z]{0,2}\b|\b(?:type|stage|class|grade|factor)\s*\d+[a-z]?\b/gi;
/* "Denies history of …", "denies taking …": these words belong to the denial. */
const DENY_OBJ_RE=/^(?:(?:any|a|current|currently|known|prior|previous|past|personal|recent|(?:medical\s+)?(?:history|hx)(?:\s+of)?|taking|using|use\s+of|having|being\s+on)\s+)+/i;
const POSITIVE_RE=/\b(?:has|have|had|takes?|taking|on|uses?|using|reports?|endorses?|admits?|states?|but|except|currently|current|positive|history|hx|s\/p|status|yes|known|diagnosed|started|prescribed)\b|\d\s*(?:mg|mcg|g|units?|iu|ml|%|meq|k)\b|\b(?:bid|tid|qid|daily|weekly|prn|qhs)\b/i;
const HAS_NUM_RE=/\d/,WITHIN_RE=/\b(?:last|past|within|in|previous)\s+(?:the\s+)?(?:last\s+|past\s+)?\d+\b|\bcovid-?19\b/gi;
function denyPart(part){
 const bare=part.replace(/^(?:and|or|nor)\s+/i,'');
 const cut=bare.search(/\s+(?:and|but)\s+(?=(?:has|have|takes?|taking|on|uses?|using|is|reports?|currently|admits?)\b)/i);
 const head=cut>0?bare.slice(0,cut):bare,tail=cut>0?bare.slice(cut).replace(/^\s+(?:and|but)\s+/i,''):'';
 if(POSITIVE_RE.test(head)||HAS_NUM_RE.test(head.replace(WITHIN_RE,' ').replace(NAME_NUM_RE,' ')))return{out:[bare],stop:true};
 return{out:[NEG_RE.test(head)?head:'no '+head,...(tail?[tail]:[])],stop:!!tail};
}

/* ===== AI text beside the scanned text: the AI only saw the scanned text, so anything it adds is unsupported ===== */
const AI_HEAD_RE=/^\s*(?:[-*•]\s*)?((?:age(?:\s*\/\s*sex)?|sex|weight|height|plan(?:ned)?(?:\s+procedure)?|procedure|anesthesia|urgency|(?:current\s+|home\s+|active\s+)?med(?:ication)?s?(?:\s+list)?|(?:medical\s+)?conditions?|vitals?(?:\s+signs)?|labs?|results?|(?:drug\s+)?allerg(?:y|ies)|airway|stop[- ]?bang|pmhx?|psh|(?:past\s+)?(?:medical|surgical|social|family)\s+history|fhx?|history|hx|problems?(?:\s+list)?|diagnos[ei]s|dx|assessment|exam|notes?|(?:stopped|past|discontinued)\s+med(?:ication)?s?)\s*(?::|$))\s*/i;
const AI_FILLER=new Set('and or of with the an in on for to is are was not no per at by from pt patient yo yr yrs year years old mg mcg gm kg lb lbs ml units unit tab tabs tablet tablets cap caps capsule capsules daily once twice every day days week weeks weekly month months monthly bid tid qid qd prn po iv qhs qam qpm hs am pm none stated known has have takes taking'.split(' '));
function aiSupported(clause,raw){
 const low=clause.toLowerCase();
 for(const m of low.matchAll(/(?<![\w.])(\d+(?:[.\/]\d+)*)\s*(kg|lbs?|mcg|mg|gm?|ml|%|units?|k\b|mmol|meq)?/g)){
  const re=new RegExp('(?<![\\d.\\/])'+m[1].replace(/[.\/]/g,'\\$&')+(m[2]?'\\s*'+m[2].replace(/s$/,''):'(?!\\.?\\d)'));
  if(!re.test(raw.text))return false;
 }
 const known=knownWords();
 return(low.match(/[a-z][a-z0-9]+/g)||[]).filter(w=>!AI_FILLER.has(w)).every(w=>{
  if(raw.words.has(w)||w.length>=7&&raw.joined.includes(w))return true;
  const max=w.length>=9?3:w.length>=6?2:w.length===5?1:0;
  return max>0&&[...raw.words].some(r=>r.length>=4&&!(known.has(r)&&r!==w&&r.replace(/s$/,'')!==w.replace(/s$/,''))&&typoWithin(r,w,max));
 });
}
const matchedNames=i=>[...String(i.note||'').matchAll(/matched “([^”]+)”/g)].flatMap(m=>m[1].toLowerCase().split(/,\s*/));
function rawIndex(t){const text=t.toLowerCase().replace(/(\d\s*)rn(?=g|cg|l\b|eq)/g,'$1m');return{text,joined:text.replace(/\s+/g,''),words:new Set(text.match(/[a-z][a-z0-9]+/g)||[])}}
/* Split the AI text into what the scanned text supports and what only the AI wrote. Headings stay in both. */
/* `blocked`: finding id -> the names the scanned text denies, stopped or only considers; null when it is family history. */
function splitAiBody(body,raw,blocked){
 const keep=[],extra=[];
 for(const line of body.split('\n')){
  const h=(line.match(AI_HEAD_RE)||[''])[0],rest=line.slice(h.length).trim();
  if(!rest){if(line.trim()){keep.push(line);extra.push(line);}continue;}
  const ok=t=>aiSupported(t,raw)&&!(blocked.size&&parse(h+t,{inner:true}).items.some(i=>i.kind==='f'&&i.def&&blocked.has(i.id)&&(!blocked.get(i.id)||matchedNames(i).some(n=>blocked.get(i.id).has(n)))));
  /* A line that says "denies", "stopped" or "family" is judged whole, so a part never loses that word. */
  const parts=NEG_RE.test(line)||PAST_RE.test(line)||FAM_RE.test(line)||DDX_RE.test(line)?[rest]:rest.split(/(?<!\d),|,(?!\d)|;|\. /).map(x=>x.trim()).filter(Boolean);
  const good=parts.filter(ok),bad=parts.filter(x=>!good.includes(x));
  if(good.length)keep.push(h+good.join(', '));
  if(bad.length)extra.push(h+bad.join(', '));
 }
 return{keep:keep.join('\n'),extra:extra.some(l=>l.replace(AI_HEAD_RE,'').trim())?extra.join('\n'):''};
}

function offTerms(buckets,fam){
 const off=new Map();
 for(const [id,b] of buckets){
  const on=new Set(b.active),t=[...b.neg,...b.past,...(b.soft||[]).map(x=>x[1])].filter(x=>!on.has(x));
  if(t.length)off.set(id,new Set(t));
 }
 for(const k of fam.keys()){const id=k.split('|')[0],b=buckets.get(id);if(!(b&&b.own&&b.active.length))off.set(id,null);}
 return off;
}

const SEROLOGY_HIT_RE=/^(?:hiv|aids|hep(?:atitis)?(?:\s*[abc])?|hbv|hcv|hav|tb|tuberculosis|syphilis|rpr|vdrl)$/i;
const NONREACTIVE_TAIL_RE=/(?:\s*[:?\-–—]\s*|\s+(?:is|was|are)\s+|\s+|\s*\(\s*)non[- ]?reactive(?:\s*(?:on\s+)?(?:\(\s*(?:\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{1,2}[\/.-](?:19|20)\d{2}|(?:19|20)\d{2})\s*\)|\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{1,2}[\/.-](?:19|20)\d{2}|(?:19|20)\d{2}))?\s*\)?\.?$/i;
const NONREACTIVE_MID_TOK=/^(?:1|2|1\/2|1-2|1&2|i|ii|3rd|4th|third|fourth|gen|generation|combo|combination|rapid|total|surface|core|igg|igm|iga|rna|dna|pcr|viral|load|virus|qual|qualitative|quant|quantitative|screen|screening|test|testing|ab|ag|ag\/ab|ab\/ag|antibody|antibodies|antigen|antigens|assay|titer|titers|serology|panel|status|result|results|elisa|eia|cia|reflex|immunoassay|is|was|are)$/i;
function hasDirectNonReactive(post,len=0){
 if(!len)return false;
 const hitText=post.slice(0,len).trim();
 if(!SEROLOGY_HIT_RE.test(hitText))return false;
 const after=post.slice(len);
 if(!after||/^[a-z0-9+]/i.test(after))return false;
 const m=after.match(NONREACTIVE_TAIL_RE);
 if(!m)return false;
 const mid=after.slice(0,m.index).trim();
 if(!mid)return true;
 if(/[+:]|\s[-–—]\s/.test(mid))return false;
 return mid.replace(/^-\s*(?=[12]\b)/,'').split(/[\s()]+/).filter(Boolean).every(tok=>NONREACTIVE_MID_TOK.test(tok));
}
function clauseNegated(cl,idx,len=0){
 const pre=cl.slice(0,Math.max(0,idx)).split(/[,;\n]|\bbut\b/).pop()||'';
 const post=cl.slice(Math.max(0,idx)).split(/[,;\n]|\bbut\b/)[0]||'';
 return NEG_RE.test(pre)
  ||/^\s*(?:is|was|are)\s+(?:not|denied|negative|non[- ]?reactive|absent|cancelled|canceled|ruled\s+out|excluded)\b/i.test(post)
  ||/(?:[:?\-]\s*|\(\s*|\s+)(?:no|none|neg(?:ative)?|denied|denies|n\/a|absent|false|ruled\s+out|excluded)\s*\)?$/i.test(post)
  ||hasDirectNonReactive(post,len)
  ||/(?:[:?]\s*|\s+-\s*)n$/i.test(post);
}
function clauseFamily(cl,idx){
 const pre=cl.slice(0,Math.max(0,idx)).split(/[,;\n]|\bbut\b/).pop()||'';
 return FAM_RE.test(pre);
}
function isOldEvent(cl){
 if(/\b(?:recent|acute|days?\s+ago|weeks?\s+ago|last\s+(?:week|month)|[1-3]\s*(?:mo|mos|months?)\s+ago)\b/i.test(cl))return false;
 if(/\b(?:[2-9]|\d{2})\s*(?:years?|yrs?)\s+ago\b/i.test(cl))return true;
 const ym=cl.match(/\b(19\d{2}|20\d{2})\b/);
 if(ym&&+ym[1]>=1950&&+ym[1]<=new Date().getFullYear()-2)return true;
 return false;
}
const DELIM_PAST_DRUG_RE=/(?:\s*\(\s*(?:resolved|cured|inactive|completed|discontinued)\s*\)|(?:\s*[-–—:]\s*)(?:resolved|cured|inactive|completed|discontinued)(?:\s+(?:\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|(?:19|20)\d{2}))?)\s*$/i;
const DELIM_PAST_COND_RE=/(?:\s*\(\s*(?:resolved|cured|inactive|discontinued)\s*\)|(?:\s*[-–—:]\s*)(?:resolved|cured|inactive|discontinued)(?:\s+(?:\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|(?:19|20)\d{2}))?)\s*$/i;
const LEAD_PAST_DRUG_RE=/^(?:resolved|cured|inactive|completed)\s*[:\-]\s*/i;
const LEAD_PAST_COND_RE=/^(?:resolved|cured|inactive)\s*[:\-]\s*/i;
const PAST_MID_TOK=/^(?:\d+(?:[.,\/-]\d+)?(?:mg|mcg|[µu]g|g|gm|ml|l|%|units?|iu|meq|mmol)?|mg|mcg|[µu]g|g|gm|grams?|ml|l|units?|iu|meq|mmol|%|tab|tabs|tablet|tablets|cap|caps|capsule|capsules|er|xr|sr|cr|xl|la|dr|ec|ir|odt|hcl|sodium|potassium|calcium|succinate|tartrate|maleate|besylate|mesylate|fumarate|citrate|acetate|sulfate|phosphate|solution|suspension|soln|susp|syrup|elixir|liquid|inhaler|hfa|patch|pen|vial|syringe|injection|inj|po|oral|orally|by|mouth|iv|im|sc|sq|subq|subcutaneous|sl|sublingual|pr|topical|inh|inhaled|qd|q\.?d\.?|daily|once|twice|bid|b\.?i\.?d\.?|tid|t\.?i\.?d\.?|qid|q\.?i\.?d\.?|qhs|qam|qpm|prn|weekly|monthly|every|night|morning|evening|q\d+(?:h|d|w|wk|wks|mo)|take)$/i;
function hasDirectPastStatus(post,len=0,isDrug=false){
 if(!len)return false;
 const after=post.slice(len);
 if(!after||/^[a-z0-9]/i.test(after))return false;
 const m=after.match(isDrug?DELIM_PAST_DRUG_RE:DELIM_PAST_COND_RE);
 if(!m)return false;
 const mid=after.slice(0,m.index).trim();
 if(!mid)return true;
 if(!isDrug)return false;
 if(/[:+]|\s[-–—]\s|^-/.test(mid))return false;
 return mid.split(/\s+/).filter(Boolean).every(tok=>PAST_MID_TOK.test(tok));
}
const VACCINE_RE=/\b(?:vaccin(?:e|es|ated|ation|ations)?|immuni[sz](?:ed|ation|ations)|(?:flu|covid(?:\s*-\s*|\s*)?(?:19)?|hep(?:atitis)?(?:\s*-\s*|\s*)[ab]|hbv|hav|rsv|pneumonia|pneumococcal|shingles|zoster|tetanus)\s+shots?|boosters?|tdap|shingrix|pneumovax|prevnar|gardasil|mmr)\b/i;
const SELF_SERO_RE=/\b(?:hbsag|hbeag|hbv\s*dna|hcv\s*rna)\b/i;
const RESP_IMMUN_RE=/^(?:influenza|flu|covid(?:-?19)?|rsv)\b/i;
const RESP_TX_RE=/\b(?:paxlovid|molnupiravir|lagevrio|tamiflu|oseltamivir|remdesivir)\b/i;
const ACTIVE_DISEASE_RE=/(?:(?:\b(?:hbsag|hbeag|hbv\s*dna|hcv\s*rna|covid(?:-?19)?|flu|influenza|rsv|tested|test|result|antigen|ag|pcr)\s*(?:[:=]?\s*(?:\(\s*\+\s*\)|\+)))|\b(?:(?<!(?:no|not|without|denies)\s+(?:active\s+)?)(?:positive|pos\b|active|acute|chronic|infection|infected|fever|febrile|symptoms?|symptomatic)|(?<!non[- ]?|not\s+)reactive|(?<!not\s+|un)detected|(?:hbv\s*dna|hcv\s*rna)\s*[:=]?\s*(?:pos(?:itive)?|(?<!non[- ]?|not\s+)reactive|(?<!not\s+|un)detected|\d)|viral\s+load\s*[:=]?\s*(?:pos(?:itive)?|(?<!not\s+|un)detected|high|elevated|\d)|long\s+covid|current(?:ly)?|hospitalized|cirrhosis|pneumonia|flare|illness|confirmed|diagnosed|carrier|non[- ]?responder|known\s+since|under\s+(?:treatment|care|therapy)|followed\s+by\s+(?:hepatology|gi|id|infectious|liver)|tested\s+(?:yesterday|today|this\s+week|last\s+week|recently)|on\s+(?:treatment|therapy|antivirals?|tenofovir|entecavir|lamivudine|adefovir|telbivudine|sofosbuvir|harvoni|epclusa|mavyret|vemlidy|viread|baraclude|paxlovid|molnupiravir|lagevrio|tamiflu|oseltamivir|remdesivir)|tenofovir|entecavir|lamivudine|adefovir|telbivudine|sofosbuvir|glecaprevir|pibrentasvir|velpatasvir|ledipasvir|harvoni|epclusa|mavyret|vemlidy|viread|baraclude|tamiflu|oseltamivir|paxlovid|molnupiravir|lagevrio|remdesivir)\b)/i;
const VAC_QUAL='(?:mrna|live|inactivated|recombinant|conjugate|polysaccharide|sub-?unit|split[- ]?virus|high[- ]?dose|standard[- ]?dose|quadrivalent|trivalent|bivalent|monovalent|adjuvanted|cell[- ]?based|egg[- ]?free|seasonal|injectable|preservative[- ]?free|pf|im|sq|sc|intranasal|pediatric|adult|pfizer|biontech|moderna|novavax|janssen|j&j|sanofi|gsk|seqirus|astrazeneca|fluzone|flucelvax|fluad|flublok|flumist|afluria|fluarix|flulaval|fluvirin|comirnaty|spikevax|arexvy|abrysvo|engerix(?:-?b)?|recombivax(?:\\s+hb)?|heplisav(?:-?b)?|havrix|vaqta|twinrix|65\\+|\\d+\\+?\\s*(?:yrs?|years?)|(?:1st|2nd|3rd|4th)\\s+dose|dose\\s*\\d+(?:\\s+of\\s+\\d+)?|\\d+\\s+dose\\s+series|#\\d|20\\d{2})';
const VAC_PAREN='\\(\\s*'+VAC_QUAL+'(?:[\\s,\\/-]+'+VAC_QUAL+'){0,8}\\s*\\)';
const VACCINE_PHRASE_RE=new RegExp('\\b(?:(?:influenza|flu|covid(?:(?:\\s*-\\s*|\\s+)?19)?|rsv|hep(?:atitis)?(?:\\s*-\\s*|\\s*)[ab]|hbv|hav|varicella|shingles|pneumococcal|hpv|meningococcal|rotavirus|polio|tetanus|diphtheria|pertussis|measles|mumps|rubella)(?:\\s+(?:'+VAC_PAREN+'|'+VAC_QUAL+')){0,3}\\s+(?:vaccin(?:e|es|ated|ation|ations)?|immuni[sz](?:ed|ation|ations)|shots?|boosters?)|(?:no|hold|avoid)\\s+live\\s+vaccines?|(?:pneumovax|shingrix|prevnar|tdap|gardasil|mmr|fluzone|flucelvax|fluad|flublok|afluria|fluarix|flulaval|comirnaty|spikevax|arexvy|abrysvo|heplisav|twinrix)(?:\\s+\\d{1,2})?)\\b','gi');
const IMMUN_PHRASE_RE=/\b(?:hepatitis\s+[ab]|hep\s+[ab]|yellow\s+fever|japanese\s+encephalitis|up\s+to\s+date|split[- ]?virus|high[- ]?dose|standard[- ]?dose|cell[- ]?based|egg[- ]?free|preservative[- ]?free|sub-?unit|recombivax\s+hb|pfizer[- ]?biontech|fluzone\s+hd|\d+(?:\.\d+)?\s*(?:mcg|ug|µg|ml)(?:\s*\/\s*\d+(?:\.\d+)?\s*(?:mcg|ug|µg|ml))?|dose\s*\d+(?:\s+of\s+\d+)?|\d+\s+of\s+\d+|(?:1st|2nd|3rd|4th)\s+dose|\d+\s+dose\s+series|\d+\s+doses?|\d+\+?\s*(?:yrs?|years?|mos?|months?)|lot\s*#?[a-z0-9-]+|series\s+complete|birth\s+dose|not\s+(?:given|administered|indicated|due|immune)|patient\s+(?:declined|refused)|flu\s+shot)\b/gi;
const IMMUN_START_RE=/^(?:influenza|flu|covid(?:-?19)?|rsv|hepatitis\s+[ab]|hep\s+[ab]|hepb|hepa|hbv|hav|varicella|shingles|zoster|pneumococcal|hpv|meningococcal|rotavirus|polio|tetanus|diphtheria|pertussis|measles|mumps|rubella|dtap-hepb-ipv|dtap-ipv-hib|dtap-ipv|tdap|dtap|dt\b|td\b|mmr|mmrv|ipv|opv|hib|pcv\d*|ppsv\d*|menacwy|menb|mcv4|mpox|rabies|typhoid|yellow\s+fever|japanese\s+encephalitis|bcg|pediarix|pentacel|kinrix|quadracel|vaxelis|proquad|shingrix|zostavax|varivax|pneumovax(?:\s*\d+)?|prevnar(?:\s*\d+)?|vaxneuvance|capvaxive|gardasil(?:\s*\d+)?|boostrix|adacel|menquadfi|menveo|bexsero|trumenba|fluzone|flucelvax|fluad|flublok|flumist|afluria|fluarix|flulaval|fluvirin|comirnaty|spikevax|novavax|arexvy|abrysvo|heplisav(?:-?b)?|engerix(?:-?b)?|recombivax(?:\s+hb)?|prehevbrio|twinrix|havrix|vaqta)\b/i;
const IMMUN_SINGLE_TOK_RE=new RegExp('^(?:influenza|flu|covid(?:-?19)?|rsv|hepb|hepa|hbv|hav|varicella|shingles|zoster|pneumococcal|hpv|meningococcal|rotavirus|polio|tetanus|diphtheria|pertussis|measles|mumps|rubella|dtap-hepb-ipv|dtap-ipv-hib|dtap-ipv|tdap|dtap|dt|td|mmr|mmrv|ipv|opv|hib|pcv\\d*|ppsv\\d*|menacwy|menb|mcv4|mpox|rabies|typhoid|bcg|pediarix|pentacel|kinrix|quadracel|vaxelis|proquad|shingrix|zostavax|varivax|pneumovax\\d*|prevnar\\d*|vaxneuvance|capvaxive|gardasil\\d*|boostrix|adacel|menquadfi|menveo|bexsero|trumenba|fluzone|flucelvax|fluad|flublok|flumist|afluria|fluarix|flulaval|fluvirin|comirnaty|spikevax|arexvy|abrysvo|heplisav(?:-?b)?|engerix(?:-?b)?|recombivax|prehevbrio|twinrix|havrix|vaqta|mrna|lnp-?s|live|inactivated|recombinant|conjugate|polysaccharide|quadrivalent|trivalent|bivalent|monovalent|adjuvanted|seasonal|injectable|preservative|free|unspecified|formulation|mcg|ug|µg|ml|pf|im|sq|sc|intranasal|pediatric|adult|pfizer|biontech|moderna|novavax|janssen|j&j|sanofi|gsk|seqirus|astrazeneca|merck|cc?iiv[34]|hd-?iiv[34]|aiiv[34]|iiv[34]|riv[34]|laiv[34]?|vaccin(?:e|es|ated|ation|ations)?|immuni[sz](?:ed|ation|ations)|shot|booster|completed|complete|declined|due|given|administered|refused|deferred|utd|series|dose|doses|of|and|x\\d|left|right|deltoid|arm|thigh|birth|not|patient|historical|immune|hd|65\\+|#\\d|\\d{1,2}|\\d{1,2}[\\/.-]\\d{1,2}(?:[\\/.-]\\d{2,4})?|\\d{1,2}[\\/.-](?:19|20)\\d{2}|(?:19|20)\\d{2}(?:[\\/-](?:19|20)\\d{2})?|'+MONTH_WORD+'\\.?)$','i');
const IMMUN_NEG_PAREN_RE=/\(\s*(?:(?:hbsag|hbeag|hbv\s*dna|hcv\s*rna)\s+(?:neg(?:ative)?|non[- ]?reactive|not\s+reactive|not\s+detected|undetectable)|no\s+(?:active|acute|current)\s+(?:infection|illness|disease|symptoms?))\s*\)/gi;
function isImmunTokOnly(s){
 const t=String(s||'').trim();
 if(!t||ACTIVE_DISEASE_RE.test(t))return false;
 const stripped=t.replace(IMMUN_NEG_PAREN_RE,' ').replace(IMMUN_PHRASE_RE,' ');
 const toks=stripped.split(/[\s,;()[\]]+|(?<!\d)\/|\/(?!\d)/).map(x=>x.replace(/^[.:–—-]+|[.:–—-]+$/g,'')).filter(Boolean);
 return toks.every(tok=>IMMUN_SINGLE_TOK_RE.test(tok));
}
function isImmunOnlyLine(s){
 const t=String(s||'').trim();
 return IMMUN_START_RE.test(t)&&isImmunTokOnly(t);
}
function clausePast(cl,idx,len=0,isDrug=false){
 const rawPre=cl.slice(0,Math.max(0,idx)).split(/[,;\n]|\bbut\b/).pop()||'';
 const pre=rawPre.replace(/\b(?:previously|formerly|prior)\s+(?:was\s+|were\s+|been\s+)?continued\b/gi,'previously').split(/\bcontinue(?:s|d|ing)?\b/i).pop()||'';
 const post=cl.slice(Math.max(0,idx)).split(/[,;\n]|\bbut\b/)[0]||'';
 const seg=pre+post;
 return PAST_RE.test(pre)||(isDrug?/\b(?:resolved|cured|inactive|completed)\s*[:\-]\s*$/i:/\b(?:resolved|cured|inactive)\s*[:\-]\s*$/i).test(pre)||(isDrug?LEAD_PAST_DRUG_RE:LEAD_PAST_COND_RE).test(pre.trim())||hasDirectPastStatus(post,len,isDrug)||/\b(?:prior|former|previously|stopped|discontinued|held|d\/c'?d?|dc'?d)\b/i.test(seg);
}
const HIST_CTX=/\b(?:history\s+of|hx\s+of|s\/p|status\s+post|past|declined?|refused?|avoid)\b/i;
/* Step a acute-only labels: a history-of / past / dated (≥2 y) mention routes to org, never to a default-selected Yes. */
const A_ACUTE_ONLY=new Set(['recent VTE','hypertensive crisis','acute intoxication','acute withdrawal / recent stimulant','unoptimized thyroid / pheochromocytoma','active respiratory illness / flare']);
const A_NEONATAL_RE=/\b(?:newborn|neonat\w*|as\s+an?\s+(?:infant|baby)|at\s+birth)\b/i;
const A_RESOLVED_RE=/\b(?:resected|removed|excised|(?<!not\s)resolved|completed\s+(?:anticoagulation|treatment|therapy)|newborn|neonat\w*|as\s+an?\s+(?:infant|baby)|at\s+birth)\b/i;
function aHistorical(cl,idx,len=0){
 const pre=cl.slice(0,Math.max(0,idx)).split(/[,;\n]|\bbut\b/).pop()||'';
 const post=cl.slice(Math.max(0,idx)).split(/[,;\n]|\bbut\b/)[0]||'';
 const seg=pre+post; /* judge each event by its own segment, so 'DVT in 2012 but new PE today' keeps the new PE */
 return HIST_CTX.test(pre)||PAST_RE.test(pre)||/\b(?:remote|distant|(?<!year[- ])old)\b/i.test(pre)||A_RESOLVED_RE.test(seg)||hasDirectPastStatus(post,len,false)||isOldEvent(seg);
}
const aMatches=(cl,re)=>[...cl.matchAll(new RegExp(re.source,re.flags.includes('g')?re.flags:re.flags+'g'))];
function aLive(cl,re){return aMatches(cl,re).some(m=>!clauseNegated(cl,m.index,m[0].length)&&!clauseFamily(cl,m.index)&&!aHistorical(cl,m.index,m[0].length));}
const A_VTE_HTN_RE=/\b(?:(?:acute|new|recent)\s+(?:vte|pe)|dvt|pulmonary\s+embolism|hypertensive\s+(?:crisis|urgency|emergency))\b/i;
const A_HIGH_AVB_RE=/\b(?:(?:second|2nd)[- ]degree\s+(?:av\s+|heart\s+)?block,?\s+(?:type\s+(?:ii|2)|mobitz\s+(?:ii|2))|mobitz\s+(?:type\s+)?(?:ii|2)|(?:third|3rd)[- ]degree\s+(?:av\s+|heart\s+)?block|complete\s+(?:av\s+|heart\s+)?block|high[- ]grade\s+(?:av\s+|heart\s+)?block|chb)\b/i;
function ctxUncertain(t,ev){
 const i=t.indexOf(ev);if(i<0)return true;
 const pre=t.slice(0,i).split(/[,;\n]|\bbut\b/).pop()||'';
 const post=t.slice(i+ev.length).split(/[,;\n]|\bbut\b/)[0]||'';
 return NEG_RE.test(pre)||PAST_RE.test(pre)||HIST_CTX.test(pre)||/^\s*(?:is|was|are)?\s*(?:not|denied|cancelled|canceled|previously|declined|refused|avoided)\b/i.test(post);
}

/* ===== iPhone On-Device Apple Intelligence / Siri prompt (OMS-SCAN) & backwards-compatible CT2 parser ===== */
const SIRI_PROMPT=[
 'Fix the spelling in this scanned chart text. Drug names and disease names may be misread.',
 '',
 'Rules:',
 '1. Start with the line OMS-SCAN.',
 '2. Copy every medical line, in order. Change only misspelled words. Never change a number or unit.',
 '3. Keep "no", "denies", "stopped", "family history" and all headings.',
 '4. Delete patient names, doctor names, birth dates, phone numbers, addresses, ID numbers and insurance lines.',
 '5. Add nothing. If no line is medical, write only OMS-SCAN: none.',
 '',
 'CHART TEXT:'
].join('\n');

const CT2_PROMPT=[
 'Extract ONLY OMS pre-op facts from the chart text below. Output ONE plain line starting with CT2; and NO other text.',
 'Never repeat names, DOBs, dates, MRNs, addresses, ZIPs, phones, emails, providers, or clinics. Cap ages >89 as 90+.',
 'Leave out anything unknown or unseen — NEVER assume an unseen item is normal or negative.',
 'Format: CT2;ctx:age=<n|90+>,wt=<n><kg|lb>,proc=<none|low|high|major>,anes=<la|sed|ga>,urg=<el|urg>;f:<id>(<k>=<v>);lab:inr=<n>,plt=<n><k|/ul>,a1c=<n>%,egfr=<n>;sb:<s,t,o,p,b,a,n,g>;preop:<a,b,c,d,d2,org,e,e0,sedFit,f,g>;alg:<allergies>',
 'If nothing clinically relevant is present, output CT2;none.',
 'Valid f ids: doac(doacAg=api|dab|riv|edo), fxia, warfarin, antiplatelet(apReg=asp|one|dual), antires, glp1, sglt2(sgAg=std), steroid(stAI=y), rad, inr, plt, a1c, renal, bleeddx, ie(ieHi=y|n), cied, bupe, epix, cnsdep(cdAg=op|bz|gb|multi,cdCyp=y), rxint, dmrx(dmAg=basal|bb|mix|pump|su), tx(txType=sot|onc|imid|oth), imgai, cardiac(cvType=unstable|recent,cvHf=y), pulm(puStatus=acute|sev), liver(lvDec=y|n), preg(pgTri=t1|t2|t3|hi), thyroid(thType=hyper|hypo,thCtrl=y|n), scd(scCrisis=y,scGeno=y), anemia(anSev=y,anAnc=y), hae(haeType=acei), mh, mg(mgBulbar=y), seizure(szCtrl=n), allergy(alType=la|chx|latex|abx,alSev=ig), substance(suNow=y,suType=stim|etoh|can).',
 'Include units on wt (kg/lb), plt (k or /ul), and a1c (% or mmol/mol). Only preop e may use e0 (local only); never emit 0 for risk steps.'
].join('\n');

function extractOnDeviceScan(raw){
 const lines=String(raw||'').replace(/\r\n?/g,'\n').split('\n');
 let start=-1,inlineNone=false;
 for(let i=0;i<lines.length;i++){
  const t=lines[i].trim().replace(/^```[a-z]*\s*/i,'').replace(/^(?:[-*+]|\d+[.)])\s+/,'').replace(/^[#>*_`]+\s*/,'').replace(/[*_`]+$/,'').trim();
  const hm=t.match(/^OMS-(?:DEID-)?SCAN(?:\s*[:;—\-]\s*(.*))?$/i);
  if(hm){start=i;if(hm[1]&&/^(?:none|n\/a|nothing)$/i.test(hm[1].replace(/[*_`]+/g,'').trim()))inlineNone=true;break;}
 }
 if(start<0)return null;
 if(inlineNone)return{none:true,body:''};
 const kept=[];
 for(let i=start+1;i<lines.length;i++){
  let l=lines[i];
  if(/^\s*```/.test(l))continue;
  l=l.replace(/<[^>]*>/g,' ').replace(/\*\*([^*]+)\*\*/g,'$1').replace(/__([^_]+)__/g,'$1').replace(/^\s*[-*+]\s+/,'').replace(/^\s*\d+[.)]\s+/,'').trim();
  if(!l)continue;
  const pm=l.match(/^([a-z][a-z\s\/\-]*?)\s*:\s*(.*)$/i);
  if(pm&&/^(?:none|n\/a|na|unknown|not\s+stated|none\s+stated|—|-+|nil)$/i.test(pm[2].trim())&&!/^allerg/i.test(pm[1].trim()))continue;
  kept.push(l);
 }
 if(!kept.length)return{none:true,body:''};
 return{none:false,body:kept.join('\n')};
}

function isOnDeviceScan(raw){return!!extractOnDeviceScan(raw)}
function isAiOutput(raw){return isCt2(raw)||isOnDeviceScan(raw)}

function extractCt2Line(raw){
 const lines=String(raw||'').replace(/\r\n?/g,'\n').split('\n');
 for(const line of lines){
  const m=line.match(/\bCT2;[^\n]*/i);
  if(!m)continue;
  return m[0].trim().replace(/[`*"']+$/g,'').replace(/\.+$/,'').trim();
 }
 return null;
}

function isCt2(raw){return!!extractCt2Line(raw)}

function splitTopComma(str){
 const out=[];let cur='',depth=0;
 for(let i=0;i<str.length;i++){
  const ch=str[i];
  if(ch==='('){depth++;cur+=ch;}
  else if(ch===')'){if(depth>0)depth--;cur+=ch;}
  else if(ch===','&&depth===0){if(cur.trim())out.push(cur.trim());cur='';}
  else cur+=ch;
 }
 if(cur.trim())out.push(cur.trim());
 return out;
}

function parseCt2(raw){
 const phi=detectPhi(raw);
 const items=[],hints=[],info=[],allergies=[],unrecSet=new Set(),modSet=new Set(),sbKeys=[];
 const line=extractCt2Line(raw);
 if(!line)return{items,allergies,unrec:[],phi,hints:['No CT2; extraction line found. Paste a CT2 line or raw chart text.'],info,sbKeys,modules:[],source:'ct2'};
 if(/^CT2;none$/i.test(line)){
  return{items,allergies,unrec:[],phi,hints:['AI reported no OMS-relevant clinical items (CT2;none). Verify the chart directly.'],info,sbKeys,modules:[],source:'ct2'};
 }

 const body=line.slice(4);
 const stepFlags=new Map();
 const addStep=(id,v,why)=>{
  if(RISK_STEPS.has(id)&&v===false)return; /* Safety invariant: never emit No for a risk step. */
  if(!stepFlags.has(id))stepFlags.set(id,{v,whys:[]});
  const s=stepFlags.get(id);
  if(why&&!s.whys.includes(why))s.whys.push(why);
 };
 const addCtx=(k,v,note)=>{
  if(BAD_KEYS.has(k)||!CTXQ[k]&&k!=='age')return;
  const cur=S.pf[k];if(cur===v)return;
  const rep=cur!==undefined&&cur!==''&&cur!=='u';
  const L=k==='age'?null:CTXL[k];
  items.push({
   key:'ctx:'+k,kind:'ctx',k,v,ev:'CT2',ai:true,def:!rep,
   label:k==='age'?`Age ${v} y`:`${CTXQ[k].q}: ${L[v]}`,
   note:['AI-extracted — verify',note,rep?`replaces current: ${k==='age'?cur:(L[cur]||cur)}`:''].filter(Boolean).join('; ')
  });
 };

 const labK=new Set(),missingUnitFindings=new Map();
 const labGroups=new Map();
 const fSeen=new Map();
 const wtMatches=[];
 let hasAnes=null,ageVal=null;

 for(const seg of body.split(';')){
  const t=seg.trim();if(!t)continue;
  const ci=t.indexOf(':');if(ci<1)continue;
  const sec=t.slice(0,ci).trim().toLowerCase();
  const val=t.slice(ci+1).trim();
  if(!val||BAD_KEYS.has(sec))continue;

  if(sec==='ctx'){
   for(const part of val.split(',')){
    const eq=part.indexOf('=');if(eq<1)continue;
    const k=part.slice(0,eq).trim().toLowerCase();
    const rv=part.slice(eq+1).trim();
    if(!k||!rv||BAD_KEYS.has(k))continue;
    if(k==='age'){
     if(/^90\+$/.test(rv)||(/^\d{1,3}$/.test(rv)&&+rv>=90&&+rv<=120)){ageVal=90;addCtx('age','90','Safe Harbor age cap (90+)');}
     else if(/^\d{1,3}$/.test(rv)&&+rv>=1&&+rv<=89){ageVal=+rv;addCtx('age',String(+rv));}
    }else if(k==='wt'){
     const wm=rv.match(/^(\d{1,3}(?:\.\d{1,2})?)\s*(kg|kgs|kilograms?|lb|lbs|pounds?)$/i);
     if(!wm){
      if(/^\d{1,3}(?:\.\d{1,2})?$/.test(rv))info.push(`Weight “${rv}” not recorded: missing kg or lb unit.`);
      continue;
     }
     const rawV=num(wm[1]),u=/^k/i.test(wm[2])?'kg':'lb';
     if(rawV==null)continue;
     const kg=u==='kg'?rawV:Math.round((rawV/LB)*10)/10;
     if(kg>=1&&kg<=400)wtMatches.push({rawVal:wm[1],unit:u,kg});
    }else if(CTXQ[k]&&Array.isArray(CTXQ[k].opts)){
     const vl=rv.toLowerCase();
     if(CTXQ[k].opts.some(o=>o[0]===vl)){
      addCtx(k,vl);
      if(k==='anes')hasAnes=vl;
     }
    }
   }
  }else if(sec==='f'){
   for(const part of splitTopComma(val)){
    const fm=part.match(/^([a-z0-9]+)(?:\(([^)]*)\))?$/i);
    if(!fm)continue;
    const fid=fm[1].toLowerCase();
    if(BAD_KEYS.has(fid))continue;
    if(!Object.prototype.hasOwnProperty.call(FX,fid)){
     if(/^[a-z0-9]{2,24}$/i.test(fid))unrecSet.add(fid);
     continue;
    }
    const f=FX[fid];
    if(!fSeen.has(fid))fSeen.set(fid,{});
    const preset=fSeen.get(fid);
    if(fm[2]){
     for(const kv of fm[2].split(',')){
      const eq=kv.indexOf('=');if(eq<1)continue;
      const pk=kv.slice(0,eq).trim(),pv=kv.slice(eq+1).trim();
      if(!pk||!pv||BAD_KEYS.has(pk)||BAD_KEYS.has(pv))continue;
      const q=(f.qs||[]).find(x=>x.k===pk&&Array.isArray(x.opts));
      if(q&&q.opts.some(o=>o[0]===pv))preset[pk]=pv;
     }
    }
   }
  }else if(sec==='lab'){
   for(const part of val.split(/,(?=[a-zA-Z])/)){
    const eq=part.indexOf('=');if(eq<1)continue;
    const rk=part.slice(0,eq).trim().toLowerCase();
    const rv=part.slice(eq+1).trim();
    if(!rk||!rv||BAD_KEYS.has(rk))continue;
    if(/^(?:crcl|cr\s*cl)$/.test(rk)){
     info.push(`CrCl ${rv} not recorded: Compass has no CrCl field and never converts CrCl to or from eGFR.`);
     continue;
    }
    const nm=rk==='hga1c'||rk==='hgba1c'?'hba1c':rk;
    const numM=rv.match(/^(\d[\d.,]*\d|\d|\.\d+)(.*)$/);
    if(!numM)continue;
    if(!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(numM[1])){
     info.push(`${rk.toUpperCase()} “${numM[1]}” not recorded: unclear decimal (type without commas, e.g., 3.8).`);
     continue;
    }
    const r=parseLab(`${nm} ${numM[1]}${numM[2]||''}`);
    if(!r)continue;
    if(r.crcl){info.push(`CrCl ${r.crcl} not recorded: Compass has no CrCl field and never converts CrCl to or from eGFR.`);continue;}
    if(r.bad){info.push(`${rk.toUpperCase()} ${numM[1]} not recorded: invalid number.`);continue;}
    if(!r.L)continue;
    const L=r.L;
    if(L.unitSel&&!r.unit){
     const msg=`${L.name} ${r.v} not recorded: unit not stated (${rk}) — enter it on the finding.`;
     info.push(msg);
     missingUnitFindings.set(L.fid(),msg);
     continue;
    }
    labK.add(L.k);
    const st=labState(r);
    if(!labGroups.has(L.k))labGroups.set(L.k,[]);
    labGroups.get(L.k).push({k:L.k,r,L,st,ev:`${rk}=${rv}`});
   }
  }else if(sec==='sb'){
   const validSb=new Set(['s','t','o','p','b','a','n','g']);
   for(const tok of val.split(',')){
    const k=tok.trim().toLowerCase();
    if(validSb.has(k)&&!sbKeys.includes(k))sbKeys.push(k);
   }
  }else if(sec==='preop'){
   const preNodes=M('preop').nodes;
   for(const tok of val.split(',')){
    const mm=tok.trim().match(/^([a-z][a-z0-9]*?)([01])?$/i);
    if(!mm)continue;
    const sidRaw=mm[1],sid=Object.prototype.hasOwnProperty.call(preNodes,sidRaw)?sidRaw:sidRaw.toLowerCase();
    if(!preNodes[sid]||!preNodes[sid].q)continue;
    const bv=mm[2]==='0'?false:true;
    if(RISK_STEPS.has(sid)&&bv===false)continue;
    addStep(sid,bv,'AI CT2');
   }
  }else if(sec==='alg'){
   const cleaned=val.replace(/<[^>]*>/g,' ').replace(/[<>]/g,' ').trim();
   if(cleaned)extractAllergies(cleaned,allergies);
  }
 }

 /* Weight proposals */
 if(wtMatches.length===1){
  const w0=wtMatches[0];
  if(S.wt!==w0.kg){
   const rep=S.wt!=null&&S.wt>0;
   items.push({key:'wt',kind:'wt',kg:w0.kg,unit:w0.unit,rawVal:w0.rawVal,ai:true,def:!rep,
    label:`Weight: ${w0.rawVal} ${w0.unit}${w0.unit==='lb'?` (${w0.kg} kg)`:''}`,
    note:['AI-extracted — verify',rep?`replaces current: ${S.wt} kg`:''].filter(Boolean).join('; ')});
  }
 }else if(wtMatches.length>1){
  wtMatches.forEach((w0,idx)=>{
   items.push({key:`wt:${idx}`,kind:'wt',kg:w0.kg,unit:w0.unit,rawVal:w0.rawVal,ai:true,def:false,conflict:true,
    label:`Weight: ${w0.rawVal} ${w0.unit}${w0.unit==='lb'?` (${w0.kg} kg)`:''}`,
    note:'AI-extracted — verify; multiple weights found — choose one'});
  });
  info.push('Multiple weight values found; none is selected. Choose one.');
 }

 /* Lab proposals */
 for(const [k,grp] of labGroups.entries()){
  if(grp.length===1){
   const h=grp[0];
   items.push({key:'lab:'+k,kind:'lab',k,r:h.r,ai:true,def:!h.st.same,ev:h.ev,
    label:`${h.L.name} ${h.r.v}${h.r.unit?' '+unitName(h.L,h.r.unit):''}`,
    note:['AI-extracted — verify',h.st.same?'already recorded':'',h.st.prev?`replaces ${h.st.prev}`:'',h.st.stale.length?'clears: '+h.st.stale.join('; '):'','result date not recorded'].filter(Boolean).join('; ')});
   const nv=num(h.r.v);
   if(nv!=null){
    if(k==='inr'&&nv>=4)addStep('a',true,`INR ${nv} (≥4.0)`);
    if(k==='plt'){const pk=h.r.unit==='raw'?nv/1000:nv;if(pk<50)addStep('a',true,`platelets ${pk} ×10⁹/L (<50)`);}
   }
  }else{
   grp.forEach((h,idx)=>{
    items.push({key:`lab:${k}:${idx}`,kind:'lab',k,r:h.r,ai:true,def:false,conflict:true,ev:h.ev,
     label:`${h.L.name} ${h.r.v}${h.r.unit?' '+unitName(h.L,h.r.unit):''}`,
     note:`AI-extracted — verify; multiple ${k.toUpperCase()} results — choose one`});
   });
   info.push(`Multiple ${k.toUpperCase()} results found; none is selected. Choose one.`);
  }
 }

 /* Severe/operative allergies escalate to f:allergy + step org */
 if(allergies.length&&FX.allergy){
  const algHi=allergies.filter(a=>/\b(latex|chlorhexidine|local\s+anesthetic|alpha[- ]?gal|sulfites?|metabisulfite)\b/i.test(a)||hasUnnegAnaph(a));
  if(algHi.length){
   if(!fSeen.has('allergy'))fSeen.set('allergy',{});
   const ap=fSeen.get('allergy');
   const joined=algHi.join(' ').toLowerCase();
   if(ap.alType===undefined){
    if(/local\s+anesthetic/.test(joined))ap.alType='la';
    else if(/chlorhexidine/.test(joined))ap.alType='chx';
    else if(/latex/.test(joined))ap.alType='latex';
   }
   if(ap.alSev===undefined&&algHi.some(hasUnnegAnaph))ap.alSev='ig';
   addStep('org',true,'severe allergy / latex / CHX / LA');
  }
 }

 /* Missing-unit lab findings (note only; no unverified numeric lab recorded) */
 for(const [fid,note] of missingUnitFindings.entries()){
  if(!fSeen.has(fid))fSeen.set(fid,{});
 }

 /* Finding proposals + derived positive-only Pre-op steps */
 for(const [fid,preset] of fSeen.entries()){
  const f=FX[fid];if(!f)continue;
  const inA=(S.asmt||[]).includes(fid);
  const notes=['AI-extracted — verify'];
  if(missingUnitFindings.has(fid))notes.push(missingUnitFindings.get(fid));
  if(inA)notes.push('already in assessment');
  items.push({key:'f:'+fid,kind:'f',id:fid,ai:true,def:!inA,preset,hits:[fid],label:f.t,note:notes.join('; ')});

  if(fid==='bleeddx')addStep('a',true,'bleeding disorder');
  if(['doac','fxia','warfarin','antiplatelet'].includes(fid))addStep('c',true,fid);
  if(fid==='antires')addStep('d',true,fid);
  if(['sglt2','glp1'].includes(fid)){addStep('d2',true,fid);modSet.add('dm');}
  if(fid==='ie'&&preset.ieHi==='y')addStep('b',true,'high-risk IE condition');
  if(fid==='cardiac'){if(preset.cvType==='unstable'||preset.cvType==='recent')addStep('a',true,preset.cvType==='unstable'?'unstable cardiac condition':'recent cardiac event');addStep('org',true,'cardiac');}
  if(fid==='liver'){if(preset.lvDec==='y')addStep('a',true,'decompensated liver disease');addStep('org',true,'liver');modSet.add('liver');}
  if(fid==='pulm'){if(preset.puStatus==='acute'){addStep('a',true,'acute respiratory condition');addStep('sedFit',true,'acute respiratory condition');}else addStep('org',true,'pulmonary');}
  if(fid==='thyroid'){if(preset.thCtrl==='n')addStep('a',true,'uncontrolled thyroid disease');addStep('org',true,'thyroid');}
  if(fid==='scd'){if(preset.scCrisis==='y')addStep('a',true,'sickle cell crisis');addStep('org',true,'sickle cell');}
  if(fid==='anemia'){if(preset.anSev==='y'||preset.anAnc==='y')addStep('a',true,'severe anemia / neutropenia');else addStep('org',true,'anemia');}
  if(fid==='seizure'){if(preset.szCtrl==='n')addStep('a',true,'uncontrolled seizures');addStep('org',true,'seizure');}
  if(fid==='substance'){if(preset.suNow==='y')addStep('a',true,'acute intoxication / withdrawal');else addStep('org',true,'substance use');}
  if(fid==='mh')addStep('sedFit',true,'MH susceptibility / myopathy');
  if(['steroid','renal','preg','tx','hae','mg','allergy','cied','bupe','cnsdep','rxint','epix'].includes(fid))addStep('org',true,fid);
  if(fid==='dmrx'||fid==='a1c')modSet.add('dm');
  if(fid==='renal')modSet.add('renal');
  if(fid==='preg')modSet.add('preg');
  if(fid==='steroid')modSet.add('steroid');
 }

 if(hasAnes==='sed'||hasAnes==='ga')addStep('e',true,hasAnes);
 else if(hasAnes==='la')addStep('e',false,'la');

 if(sbKeys.length>0){
  const lbls=SB.filter(([k])=>sbKeys.includes(k)).map(([,l])=>l);
  items.push({key:'sb',kind:'sb',keys:sbKeys,ai:true,def:true,
   label:`STOP-Bang clues (${sbKeys.length}/8 detected)`,
   note:`AI-extracted — verify; ${lbls.join(', ')} — pre-fills boxes for you to review (does not auto-skip step)`});
 }
 if(sbKeys.length>=3){modSet.add('sed');addStep('f',true,`≥3 STOP-Bang clues (${sbKeys.length}/8)`);}

 const stepOrder=['a','b','c','d','d2','org','e','sedFit','f','g'];
 const preNodes=M('preop').nodes;
 for(const sid of stepOrder){
  if(!stepFlags.has(sid))continue;
  const infoS=stepFlags.get(sid),n=preNodes[sid];if(!n||!n.q)continue;
  if(RISK_STEPS.has(sid)&&infoS.v===false)continue;
  const why=infoS.whys.join(', ');
  items.push({
   key:'step:preop:'+sid,kind:'step',mod:'preop',id:sid,val:infoS.v,why,ai:true,def:true,
   label:`Pre-op: ${n.q.replace(/\?$/,'')} → ${infoS.v?'Yes':'No'}`,
   note:`AI-extracted — verify${why?`; evidence: ${why}`:''} (you confirm each step)`
  });
 }

 if(!items.length&&!allergies.length&&!info.length){
  hints.push('CT2 code had no recognized clinical items — check the format or paste raw chart text instead.');
 }
 return{items,allergies,unrec:[...unrecSet].slice(0,12),phi,hints,info,sbKeys,modules:[...modSet],source:'ct2'};
}

const TAB_SEP_RE=/\n\s*(?:---+|\===+)\s*(?:TAB(?:\s*\d+)?|NEXT\s+SCREEN|SCREEN\s*\d+)\s*(?:---+|\===+)?\s*\n/i;
const RAW_SEP_RE=/^\s*(?:---+|\===+)\s*RAW(?:\s+OCR)?\s*(?:---+|\===+)?\s*$/i;
const MONTH_NUM={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};
const REC_LABEL={
 inrAge:{d1:'within 24 h',d3:'25–72 h ago',old:'>72 h ago'},
 pltAge:{wk:'this week',old:'older than 1 week'},
 a1cAge:{r3:'within 3 months',old:'>3 months ago'}
};

function daysAgoFromText(seg,nowMs){
 const s=String(seg||'');
 if(/\b(?:today|this\s+morning|stat|now|<\s*24\s*h(?:rs?|ours?)?)\b/i.test(s))return 0;
 if(/\byesterday\b/i.test(s))return 1;
 const hm=s.match(/\b(\d{1,2})\s*(?:h|hr|hrs|hours?)\s*ago\b/i);
 if(hm)return +hm[1]<=24?0:Math.ceil(+hm[1]/24);
 const dm=s.match(/\b(\d{1,3})\s*(?:d|days?)\s*ago\b/i);
 if(dm)return +dm[1];
 if(/\bthis\s+week\b/i.test(s))return 3;
 const wm=s.match(/\b(\d{1,2})\s*(?:wk|wks|weeks?)\s*ago\b/i);
 if(wm)return +wm[1]*7;
 const mom=s.match(/\b(\d{1,2})\s*(?:mo|mos|months?)\s*ago\b/i);
 if(mom)return +mom[1]*30;
 if(/\b(?:>\s*3\s*(?:mo|mos|months?)|last\s+year|\d{1,2}\s*(?:yr|yrs|years?)\s*ago)\b/i.test(s))return 400;

 let dtMs=null;
 const iso=s.match(/\b((?:19|20)\d{2})-(\d{1,2})-(\d{1,2})\b/);
 const numD=!iso&&s.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})\b/);
 const moD=!iso&&!numD&&(s.match(new RegExp(`\\b(${MONTH_SRC})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*((?:19|20)\\d{2}))?\\b`,'i'))||s.match(new RegExp(`\\b(\\d{1,2})\\s+(${MONTH_SRC})\\.?\\s+((?:19|20)\\d{2})\\b`,'i')));
 const ref=new Date(nowMs);
 const refMid=Date.UTC(ref.getUTCFullYear(),ref.getUTCMonth(),ref.getUTCDate());
 if(iso){
  const y=+iso[1],mo=+iso[2],d=+iso[3];
  if(mo>=1&&mo<=12&&d>=1&&d<=31)dtMs=Date.UTC(y,mo-1,d);
 }else if(numD){
  let y=+numD[3];if(y<100)y+=2000;
  const mo=+numD[1],d=+numD[2];
  if(mo>=1&&mo<=12&&d>=1&&d<=31)dtMs=Date.UTC(y,mo-1,d);
 }else if(moD){
  let mo,d,y;
  if(/^\d+$/.test(moD[1])){d=+moD[1];mo=MONTH_NUM[moD[2].slice(0,3).toLowerCase()];y=+moD[3];}
  else{mo=MONTH_NUM[moD[1].slice(0,3).toLowerCase()];d=+moD[2];y=moD[3]?+moD[3]:ref.getUTCFullYear();}
  if(mo>=1&&mo<=12&&d>=1&&d<=31){
   dtMs=Date.UTC(y,mo-1,d);
   if(!moD[3]&&dtMs-refMid>30*86400000)dtMs=Date.UTC(y-1,mo-1,d);
  }
 }
 if(dtMs==null)return null;
 const diff=Math.round((refMid-dtMs)/86400000);
 if(diff<-1||diff>3650)return null;
 return Math.max(0,diff);
}

function extractLabRecency(raw,opts){
 const nowMs=opts&&Number.isFinite(opts.nowMs)?opts.nowMs:Date.now();
 const s=String(raw||'').replace(/\r\n?/g,'\n');
 const out={};
 if(!s.trim())return out;
 const re=/\b(pt ?\/ ?inr|inr|platelet count|platelets?|plts?|hba1c|hb a1c|hgb ?a1c|hga1c|hgba1c|a1c)\s*(?:[:=]|of|was|is)?\s*(\d[\d.,]*\d|\d|\.\d+)/gi;
 let m;
 while((m=re.exec(s))){
  const nm=m[1].toLowerCase();
  const k=/inr/.test(nm)?'inr':/plt|platelet/.test(nm)?'plt':'a1c';
  const seg=s.slice(re.lastIndex,re.lastIndex+48).split(/[\n;]|,\s*(?:inr|pt\s*\/?\s*inr|platelets?|plts?|hba1c|hb\s*a1c|hgb\s*a1c|hga1c|hgba1c|a1c|egfr|crcl|hgb|hb|hemoglobin|anc|k\+?|potassium|glucose|bg)\b|\s+(?:pt\s*\/?\s*inr|inr|platelets?|plts?|hba1c|hb\s*a1c|hgb\s*a1c|hga1c|hgba1c|a1c|egfr|crcl|hgb|hb|hemoglobin|anc|potassium|glucose|bg)\b/i)[0];
  const d=daysAgoFromText(seg,nowMs);
  if(d==null)continue;
  if(k==='inr'&&!out.inr)out.inr=d<=0?'d1':d<=3?'d3':'old';
  if(k==='plt'&&!out.plt)out.plt=d<=7?'wk':'old';
  if(k==='a1c'&&!out.a1c)out.a1c=d<=90?'r3':'old';
 }
 return out;
}

function extractLabValues(raw){
 const s=String(raw||'').replace(/\r\n?/g,'\n');
 const out={};
 if(!s.trim())return out;
 const re=/\b(pt ?\/ ?inr|inr|platelet count|platelets?|plts?|hba1c|hb a1c|hgb ?a1c|hga1c|hgba1c|a1c)\s*(?:[:=]|of|was|is)?\s*(\d[\d.,]*\d|\d|\.\d+)/gi;
 let m;
 while((m=re.exec(s))){
  const nm=m[1].toLowerCase();
  const k=/inr/.test(nm)?'inr':/plt|platelet/.test(nm)?'plt':'a1c';
  if(!out[k])out[k]=m[2].replace(/,/g,'');
 }
 return out;
}

/* ===== Facts for the AI handoff (v3.81.0) =====
   Whitelist only: each fact is rebuilt from a fixed label or word list plus the chart's own number, unit and frequency.
   The one open slot is the drug name beside a dose. Free text, names and dates around a value are never copied. */
const REL_SRC='(?:(?:maternal|paternal|half|step)[- ]?\\s*)?(?:grandmother|grandfather|grandparents?|mother|father|mom|dad|sisters?|brothers?|siblings?|parents?|aunts?|uncles?|cousins?|sons?|daughters?|child|children)';
const REL_RE=new RegExp('\\b'+REL_SRC+'\\b','i');
const REL_AFTER_RE=new RegExp("^[^,;]*?(?:\\b(?:in|of)\\s+|[-(:]\\s*)(?:(?:his|her|the|their|patient'?s|pt'?s|a|an)\\s+)*"+REL_SRC+'\\b','i');
const FACT_VAL='((?:[<>]=?|[≤≥])?\\s*\\d+(?:[.,]\\d+)*(?:-\\d+(?:\\.\\d+)?)?)(?![\\d/]|\\.\\d)';
const FACT_LINK='\\s*(?:[:=]|\\bis\\b|\\bwas\\b|\\bof\\b)?\\s*';
const FACT_DATE='(?:\\s*\\(?\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?\\)?)?';
/* [label, name pattern, flags]: s = needs its unit or a labs section (short name), n = has no unit, k = a bare "k" counts as the unit. */
const LAB_FACTS=[
 ['INR','(?:pt ?\\/ ?)?inr','n'],['Plt','platelet count|platelets?|plts?','k'],['A1c','hba1c|hb a1c|hgb ?a1c|hga1c|hgba1c|a1c',''],
 ['eGFR','e ?gfr|gfr',''],['CrCl','crcl|cr cl|creatinine clearance',''],['Hgb','hgb|hb|h(?:a)?emoglobin',''],['Hct','hct|h(?:a)?ematocrit',''],
 ['WBC','wbc|white (?:blood )?(?:cell )?count','k'],['ANC','anc|absolute neutrophil(?: count)?','k'],['K','potassium|(?<!vitamin )k\\+?','s'],['Na','sodium|na\\+?','s'],
 ['Creatinine','creatinine|scr|cr','s'],['BUN','bun',''],['Glucose','blood glucose|glucose|fsbg|bg|fingerstick|accu-?chek',''],['PT','pt|prothrombin time','s'],['aPTT','a?ptt',''],
 ['Albumin','alb(?:umin)?','s'],['Bilirubin','(?:total |t\\.?\\s*)?bili(?:rubin)?',''],['ALT','alt','s'],['AST','ast','s'],['TSH','tsh',''],['CD4','cd4(?: count)?','n'],['LVEF','lvef|ef|ejection fraction',''],
 ['Chloride','chloride|(?<!cr\\s)cl','s'],['CO2','co2|bicarb(?:onate)?|hco3','s'],['Calcium','calcium','s'],['Magnesium','magnesium','s'],['Phosphorus','phosph(?:orus|ate)','s'],['Anion gap','anion gap','s'],
 ['RBC','rbc','s'],['MCV','mcv','s'],['Alk phos','alk(?:aline)? phos(?:phatase)?|alp','s'],['Total protein','(?:total )?protein','s'],['Ferritin','ferritin','s'],['Fibrinogen','fibrinogen','s'],['BNP','(?:nt[- ]?pro ?)?bnp','s'],['Troponin','troponin(?: [it])?','s'],['CRP','crp','s'],['ESR','esr','s'],['Free T4','free t4','s']
].map(([l,n,f])=>[l,new RegExp('(?<![a-z0-9])(?:'+n+')(?![a-z0-9])'+FACT_DATE+FACT_LINK+FACT_VAL+'(?:\\s*'+LAB_UNIT+(f==='k'?'|\\s*(k)(?![a-z]|\\+|\\s*[:=]?\\s*\\d)':'')+')?','gi'),f]);
const VITAL_FACTS=[
 ['HR',/(?<![a-z0-9])(?:hr|heart\s*rate|pulse(?:\s+rate)?)(?![a-z])\s*(?:[:=]|\bis\b|\bwas\b)?\s*(\d{2,3})(?![\d/.])|(?<![a-z0-9])p\s*[:=]\s*(\d{2,3})(?![\d/.])|(?<![a-z0-9])p\s+(\d{2,3})\s*bpm\b/gi],
 ['RR',/(?<![a-z0-9])(?:rr|resp(?:iratory)?(?:\s*rate)?|resps)(?![a-z])\s*(?:[:=]|\bis\b|\bwas\b)?\s*(\d{1,2})(?![\d/.])/gi],
 ['BMI',/(?<![a-z0-9])bmi\s*(?:[:=]|\bis\b|\bof\b)?\s*(\d{2}(?:\.\d+)?)(?!\d)/gi]
];
const PROC_WORDS='(?:\\d{1,2}\\s+)?(?:(?:simple|surgical|full[- ](?:arch|mouth|bony)|partial(?:ly)?[- ]bony|impacted|soft[- ]tissue|bone|sinus|socket|ridge|third|3rd|wisdom|immediate|dental|incisional|excisional|open|closed)\\s+)*(?:extractions?|exts?|exo|implants?|grafts?|grafting|preservation|augmentation|biops(?:y|ies)|flaps?|lift|alveoloplasty|all[- ]on[- ]\\d|full[- ]arch|full[- ]mouth|molars?|tooth|teeth|torus|tori|frenectomy|exposure|coronectomy|apicoectomy|incision\\s+(?:and|&)\\s+drainage|i\\s*&\\s*d|cyst|enucleation|debridement|sequestrectomy|orthognathic|le ?fort(?:\\s+(?:iii|ii|i|[123]))?|bsso|genioplasty|resection|mandibulectomy|maxillectomy|orif|reduction|arthrocentesis|arthroscopy)';
const PLAN_TOKEN_RE=new RegExp('(?<sed>\\b(?:(?:iv|deep|moderate|minimal|oral|conscious|nitrous)\\s+(?:sedation|sed)|ivs|sedation|general an(?:a)?esthesia|under ga|ga|nitrous(?:\\s+oxide)?|local an(?:a)?esthesia|local(?:\\s+only)?)\\b)'
 +'|(?<urg>\\b(?:urgent(?:ly)?|emergen(?:cy|t)|elective)\\b)'
 +'|(?<teeth>(?<!(?:room|apt|suite|ste|unit|bldg|box|case|order)\\s*)(?:#\\s*|\\b(?:tooth|teeth|extractions?|exts?|exo|implants?|sites?)\\s+(?:(?:of|at|numbers?|nos?\\.?)\\s*)*)#?\\d{1,2}(?!\\d|[\\/.%])(?!\\s*(?:teeth|tooth|weeks?|wks?|days?|months?|mos?|years?|yrs?|yo|y\\/o|hours?|hrs?|min(?:ute)?s?|mg|mm|cm|ml|x\\b|units?|(?:simple|surgical|impacted|wisdom|third|implants?|molars?|sites?|extractions?|exts?))\\b)(?:\\s*(?:,|and|&|-|\\s)\\s*#?\\d{1,2}(?!\\d|[\\/.%])(?!\\s*(?:weeks?|wks?|days?|months?|mos?|years?|yrs?|hours?|hrs?|min(?:ute)?s?|mg|mm|cm|ml|units?)\\b))*|#\\s*[a-t]\\b)'
 +'|(?<proc>\\b'+PROC_WORDS+'\\b)'
 +'|(?<side>\\b(?:left|right|bilateral|upper|lower|maxilla(?:ry)?|mandib(?:le|ular)|anterior|posterior|quadrants?|quads?)\\b)'
 +'|(?<link>\\b(?:with|under|and|or|vs\\.?|versus|possible|then|plus)\\b)|(?<neg>\\b(?:no|not|without|declin(?:es|ed)|refus(?:es|ed))\\b)','gi');
const DOSE_FORM=new Set('hfa er xr sr cr xl la dr ec ir odt hcl hydrochloride chloride sodium potassium calcium succinate tartrate maleate besylate mesylate fumarate citrate acetate sulfate phosphate bisulfate gluconate carbonate medoxomil tab tabs tablet tablets cap caps capsule capsules oral po sc sq subq subcutaneous iv im sl pen kwikpen flextouch solostar inhaler injection patch solution weekly daily'.split(' '));
const DOSE_SALT_DRUG=new Set(['potassium','calcium','sodium']);
const DOSE_FILLER=new Set('dose dosed dosage at of to now currently increased decreased reduced tapered taper tapering burst is was been from by mouth total about approximately taking takes take started restarted continue continues continued on'.split(' '));
const DOSE_BAD_CUE=new Set('patient pt nurse doctor per dr mr mrs ms miss rn md dds dmd np pa by with called told'.split(' '));
const DOSE_NOT_DRUG=new Set('for and the then but nor daily ate drank radiation loss weight glucose hemoglobin creatinine albumin potency strength limit max maximum minimum goal target ordered given prescribed refill refills dispense qty quantity'.split(' '));
const DOSE_RE=/(?<![\d.\/a-z#-])(\d[\d,]*(?:\.\d+)?(?:\s*[-\/]\s*\d[\d,]*(?:\.\d+)?)?)\s*(mg|mcg|[µu]g|grams?|gm|g|units?|iu|meq)(\s*\/\s*(?:\d+(?:\.\d+)?\s*)?(?:ml|kg|hr|hour|h|day|week|wk|actuation|act|puff|spray|tab(?:let)?|cap(?:sule)?|dose|m2|mg|mcg)\b)?(?![a-z])(?!\s*\/)/gi;
const FREQ_SRC='(?:every\\s+other\\s+(?:day|week)|(?:once|twice|one\\s+time|two\\s+times|three\\s+times|four\\s+times|[1-6]\\s*(?:x|times))\\s*(?:a|per|each|every|\\/)?\\s*(?:day|daily|week|weekly|month|monthly|year|yearly|night|nightly)|every\\s+(?:\\d{1,2}(?:\\s*-\\s*\\d{1,2})?\\s*)?(?:hours?|hrs?|days?|weeks?|wks?|months?|mos?|years?|morning|evening|night|bedtime)|q\\s?\\d{1,2}(?:\\s?-\\s?\\d{1,2})?\\s?(?:hours?|hrs?|h|days?|d|weeks?|wks?|w|months?|mo|m)|b\\.?i\\.?d\\b\\.?|t\\.?i\\.?d\\b\\.?|q\\.?i\\.?d\\b\\.?|qod|qd|qhs|qam|qpm|qwk|qweek|qday|qac|qmonth|at\\s+(?:bedtime|night)|nightly|daily|weekly|monthly|yearly|annually|(?:in\\s+the\\s+)?(?:morning|evening)|once)';
const FREQ_RE=new RegExp('(?<![a-z])'+FREQ_SRC+'(?![a-z])','i');
const PRN_RE=/\b(?:prn|as\s+needed)\b/i;
const QTY_RE=/(?<![\d.\/])\b((?:\d{1,2}(?:\.\d{1,2})?|\d\s+(?:and\s+)?1\/2|one|two|three|four|half|1\/2)(?:\s*-\s*\d)?\s*(?:tab(?:let)?s?|cap(?:sule)?s?|puffs?|sprays?|patch(?:es)?))\b/i;
/* A comma-separated direction that belongs to the drug just before it: "metformin 500 mg, take 2 tablets twice daily". */
const SIG_ONLY_RE=new RegExp('^(?:take|takes|taking|use|inject|apply)?\\s*(?:(?:\\d{1,2}(?:\\.5)?|one|two|three|four|half|1\\/2)\\s*(?:tab(?:let)?s?|cap(?:sule)?s?|puffs?|sprays?|patch(?:es)?|units?)?)?\\s*(?:by\\s+mouth|po|oral(?:ly)?|subcutaneous(?:ly)?|sc|sq|subq)?\\s*(?:'+FREQ_SRC+')?\\s*(?:with\\s+(?:food|meals?|breakfast|dinner))?\\s*(?:prn|as\\s+needed)?\\s*\\.?$','i');
const STOP_ONLY_RE=/^(?:stopped|discontinued|held|on\s+hold|d\/c'?d?|dc'?d)\b(?:\s+(?:on|in|since|for|\d).*)?$/i;
/* The dose may be someone else's: say so rather than drop it or call it the patient's. */
const OTHER_PERSON_RE=new RegExp('\\b(?:wife|husband|spouse|partner|roommate|caregiver|friend|'+REL_SRC.replace('|child|children','')+')\\b','i');
/* 'per daughter' names who reported it, not whose it is. */
const aboutOther=t=>OTHER_PERSON_RE.test(t.replace(new RegExp('\\b(?:per|by|with|from)\\s+(?:(?:his|her|the|their|pt\'?s|patient\'?s)\\s+)?'+OTHER_PERSON_RE.source,'gi'),' '));
const START_RE=/\b(?:start(?:ed|s|ing)?|takes?|taking|now|currently|continues?|continued|switched\s+to|changed\s+to|resumed|restarted)\b/i;
const FACT_STOP_RE=/\b(?:stopped|stop\s+taking|discontinued|held|holding|on\s+hold|quit|former|formerly|previously|was\s+on|d\/c'?d?|dc'd|prior|completed)\b/i;

/* Words that may leave in the AI prompt. Zero PHI: a word read from the chart is sent only when it is one of these, never because it sits where a drug would.
   Names only, for recognition: nothing here carries a dose, a class or advice. A missing drug is withheld and flagged, not guessed. */
const AI_DRUGS=new Set((
 'abacavir abatacept abemaciclib abilify acarbose accupril acebutolol acetaminophen acetazolamide aciclovir actemra actonel actos acyclovir adalimumab adderall advair advil aflibercept albuterol aldactone alendronate aleve alfuzosin allopurinol almotriptan alogliptin alprazolam alteplase amantadine ambien amiloride amiodarone amitriptyline amlodipine amoxicillin amphetamine ampicillin anastrozole apixaban apremilast aripiprazole aristada arixtra armodafinil aspirin atazanavir atenolol ativan atomoxetine atorvastatin atropine atrovent augmentin avapro azathioprine azelastine azithromycin '
 +'bacitracin baclofen bactrim basaglar beclomethasone benadryl benazepril benicar benralizumab benzocaine benzonatate benztropine betamethasone bethanechol bevacizumab bicalutamide bictegravir biktarvy bisoprolol boniva botox breo brexpiprazole brilinta bumetanide bumex bupivacaine buprenorphine bupropion buspar buspirone butalbital bydureon byetta '
 +'cabergoline caffeine calcitonin calcitriol calcium canagliflozin candesartan capecitabine captopril carbamazepine carbidopa cardizem cardura cariprazine carisoprodol carvedilol cefadroxil cefazolin cefdinir cefepime cefpodoxime ceftriaxone cefuroxime celebrex celecoxib celexa cellcept cephalexin certolizumab cetirizine chlorhexidine chlorthalidone cholecalciferol cholestyramine cialis cilostazol cimetidine cinacalcet cipro ciprofloxacin citalopram clarithromycin claritin clindamycin clobazam clobetasol clomipramine clonazepam clonidine clopidogrel clozapine cobalamin codeine colace colchicine colesevelam combivent concerta coreg cosentyx coumadin cozaar crestor cyanocobalamin cyclobenzaprine cyclophosphamide cyclosporine cymbalta '
 +'dabigatran dalteparin dapagliflozin dapsone darbepoetin darunavir dasatinib decadron deltasone demerol denosumab depakote desipramine desloratadine desmopressin desvenlafaxine dexamethasone dexilant dexlansoprazole dexmedetomidine dexmethylphenidate dextroamphetamine dextromethorphan diazepam diclofenac dicyclomine digoxin dilantin dilaudid diltiazem diovan diphenhydramine diphenoxylate dipyridamole disulfiram divalproex docusate dofetilide dolutegravir donepezil doxazosin doxepin doxycycline dronabinol dronedarone dulaglutide duloxetine dupilumab dupixent dutasteride '
 +'edoxaban efavirenz effexor effient elagolix eletriptan eliquis empagliflozin emtricitabine enalapril enbrel enoxaparin entacapone entecavir entresto entyvio epinephrine epipen eplerenone epoetin ergocalciferol erlotinib ertugliflozin erythromycin escitalopram esomeprazole estradiol estrogen eszopiclone etanercept etodolac etonogestrel evenity evista evolocumab exemestane exenatide ezetimibe '
 +'famciclovir famotidine farxiga febuxostat felodipine fenofibrate fentanyl ferrous fexofenadine finasteride fioricet flagyl flecainide flexeril flomax flonase flovent fluconazole fludrocortisone fluoride fluorouracil fluoxetine fluphenazine fluticasone fluvoxamine folate folic fondaparinux forteo fosamax fosinopril fosphenytoin fulvestrant furosemide '
 +'gabapentin galantamine galcanezumab gemfibrozil gentamicin glargine gleevec glimepiride glipizide glucophage glucotrol glulisine glyburide glycopyrrolate golimumab guaifenesin guanfacine guselkumab '
 +'haldol haloperidol heparin humalog humira humulin hydralazine hydrochlorothiazide hydrocodone hydrocortisone hydromorphone hydroxychloroquine hydroxyurea hydroxyzine hyoscyamine '
 +'ibandronate ibrutinib ibuprofen icosapent imatinib imipramine imitrex imodium imuran indapamide inderal indomethacin infliximab insulin ipratropium irbesartan iron isoniazid isosorbide isotretinoin itraconazole ivabradine ivermectin ixekizumab '
 +'jantoven januvia jardiance keflex keppra ketamine ketoconazole ketorolac keytruda klonopin klor-con labetalol lacosamide lactulose lamictal lamivudine lamotrigine lansoprazole lantus lasix latanoprost leflunomide lenalidomide letrozole leucovorin leuprolide levalbuterol levaquin levemir levetiracetam levocetirizine levodopa levofloxacin levonorgestrel levothyroxine levoxyl lexapro lidocaine linaclotide linagliptin linezolid lioresal liothyronine lipitor liraglutide lisdexamfetamine lisinopril lispro lithium lixiana loperamide lopressor loratadine lorazepam losartan lotensin lovastatin lovenox loxapine lumigan lunesta lupron lurasidone lyrica '
 +'macrobid magnesium marcaine maxalt meclizine medroxyprogesterone medrol megestrol meloxicam memantine meperidine mepivacaine mepolizumab mercaptopurine mesalamine metaxalone metformin methadone methimazole methocarbamol methotrexate methyldopa methylergonovine methylphenidate methylprednisolone metoclopramide metolazone metoprolol metronidazole micardis midazolam midodrine milnacipran minocycline minoxidil mirabegron miralax mirapex mirtazapine misoprostol modafinil mometasone montelukast morphine motrin mounjaro moxifloxacin multivitamin mupirocin mycophenolate myrbetriq '
 +'nabumetone nadolol naloxone naltrexone namenda naproxen naprosyn naratriptan narcan nasonex natalizumab nateglinide nebivolol neomycin neoral neulasta neurontin nexium niacin nicotine nifedipine nitrofurantoin nitroglycerin nivolumab norco norepinephrine norethindrone nortriptyline norvasc novocaine novolin novolog nucynta nystatin '
 +'ocrelizumab ocrevus ofloxacin olanzapine olmesartan omalizumab omeprazole ondansetron opdivo orencia orlistat oseltamivir otezla oxaliplatin oxcarbazepine oxybutynin oxycodone oxycontin oxygen ozempic '
 +'paliperidone pamelor pamidronate pantoprazole paracetamol paroxetine paxil paxlovid pembrolizumab penicillamine penicillin pepcid percocet perphenazine phenelzine phenergan phenobarbital phentermine phenylephrine phenytoin pilocarpine pimecrolimus pioglitazone pirfenidone plaquenil plavix potassium pradaxa pramipexole prasugrel pravachol pravastatin prazosin prednisolone prednisone pregabalin premarin prevacid prilocaine prilosec primidone prinivil pristiq probenecid procardia prochlorperazine progesterone prograf prolia promethazine propafenone propofol propranolol propylthiouracil protonix prozac pseudoephedrine pulmicort pyridostigmine '
 +'quetiapine quinapril qulipta rabeprazole raloxifene ramipril ranexa ranitidine ranolazine rapamune rasagiline reclast reglan relafen remeron remicade repaglinide repatha requip restasis restoril retinol rifampin rifaximin riluzole rinvoq risankizumab risedronate risperdal risperidone ritalin ritonavir rituxan rituximab rivaroxaban rivastigmine rizatriptan robaxin romosozumab ropinirole ropivacaine rosuvastatin rybelsus '
 +'sacubitril salmeterol savaysa saxagliptin secukinumab selegiline semaglutide semglee senna seroquel sertraline sevelamer sildenafil simvastatin sinemet singulair sirolimus sitagliptin skyrizi sofosbuvir solifenacin sotalol spiriva spironolactone stelara strattera suboxone succinylcholine sucralfate sulfamethoxazole sulfasalazine sulindac sumatriptan sunitinib symbicort synthroid '
 +'tacrolimus tadalafil tamiflu tamoxifen tamsulosin tapentadol tegretol telmisartan temazepam tenofovir terazosin terbinafine teriflunomide teriparatide testosterone tetracaine tetracycline theophylline thiamine thioridazine ticagrelor timolol tiotropium tirzepatide tizanidine tocilizumab tofacitinib tolterodine topamax topiramate toprol toradol torsemide toujeo tramadol trandolapril tranexamic tranylcypromine trastuzumab trazodone trelegy tresiba triamcinolone triamterene triazolam tricor trileptal trimethoprim trintellix trulicity tums tylenol tysabri '
 +'ubrelvy ultram upadacitinib ursodiol ustekinumab valacyclovir valium valproate valproic valsartan valtrex vancomycin varenicline vascepa vasotec vedolizumab venlafaxine ventolin verapamil verzenio vesicare viagra vibramycin vicodin victoza vilazodone vimpat vitamin voltaren vortioxetine vraylar vyvanse '
 +'warfarin wegovy welchol wellbutrin xanax xarelto xeljanz xgeva xolair zafirlukast zaleplon zanaflex zantac zarontin zepbound zestoretic zestril zetia zidovudine zinc ziprasidone zithromax zocor zofran zoledronic zoledronate zolmitriptan zoloft zolpidem zometa zonisamide zovirax zyloprim zyprexa zyrtec '
 +'acetylsalicylic admelog afinitor aggrenox amaryl anafranil apidra apraclonidine aredia argatroban articaine asundexian atelvia avastin azilect belatacept belbuca brenzavvy brixadi bufferin butrans capsaicin carbocaine cemiplimab ciclosporin clavulanate cocaine cortef corgard corticosteroid corticosteroids dantrium dantrolene ecallantide ecotrin elavil emsam ephedrine ethosuximide everolimus fiasp gemcitabine glucagon glynase glyxambi gralise herceptin horizant icatibant inpefa invokamet invokana isocarboxazid lithobid lixisenatide lyumjev mannitol marplan methamphetamine nardil neupogen nirmatrelvir olumiant omnipod otrexup oxymetazoline parnate pazopanib pentoxifylline persantine pletal procainamide qtern quelicin rasuvo relpax salbutamol saxenda segluromet septocaine sorafenib steglatro steglujan sublocade subutex sutent synjardy tapazole temozolomide tofranil trexall trijardy versed halcion precedex flumazenil romazicon sugammadex bridion rocuronium xylocaine ancef rocephin zosyn unasyn cleocin exparel orabloc citanest naropin amoxil vivacaine xatmep xigduo zortress zubsolv zyvox '
 +'aspart degludec detemir nph regular acid oil omega biotin melatonin turmeric ginkgo ginseng glucosamine chondroitin kratom cannabis marijuana thc cbd asa apap tmp smx hctz ntg mtx'
 ).split(' '));
/* Family endings checked against surname and first-name lists; "-itis", "-osis" and "-solone" were dropped because real surnames end that way. */
const AI_DRUG_STEM=/^[a-z]{3,}(?:olol|sartan|statin|prazole|conazole|nidazole|floxacin|mycin|cillin|cycline|gliptin|gliflozin|glutide|xaban|dipine|azepam|azolam|triptan|setron|thiazide|semide|dronate|umab|ximab|zumab|tinib|rafenib|ciclib|parib|zomib|triptyline|oxetine|curonium|profen|coxib|lukast|tropium|metasone|grelor|fibrate|platin|rubicin|taxel|navir|tegravir|cyclovir|buvir|vudine|gabalin|racetam)$/;
const AI_ALLERGY=new Set(('pcn pcns penicillins salicylate salicylates barbiturate barbiturates benzodiazepine benzodiazepines anticonvulsant anticonvulsants steroid steroids vaccine vaccines beta lactam lactams cephalosporin cephalosporins sulfa sulfas sulfonamide sulfonamides sulfite sulfites sulfate macrolide macrolides quinolone quinolones fluoroquinolone fluoroquinolones tetracyclines opioid opioids opiate opiates nsaid nsaids statins antibiotic antibiotics local anesthetic anesthetics ester esters amide amides epi preservative preservatives paraben parabens methylparaben '
 +'latex rubber adhesive adhesives tape iodine betadine povidone contrast dye dyes chg peroxide nickel metal metals titanium cobalt chromium acrylic methacrylate resin eugenol alcohol soap egg eggs soy soybean peanut peanuts nut nuts tree milk dairy lactose gluten wheat shellfish shrimp seafood gelatin sesame strawberry strawberries banana bananas kiwi avocado pollen ragweed grass mold dust mite mites cat cats dog dogs bee bees wasp venom sting stings seasonal environmental food foods '
 +'hives rash rashes itching itch itchy pruritus urticaria swelling angioedema anaphylaxis anaphylactic shock throat tongue lip lips face facial airway breathing trouble difficulty shortness breath wheeze wheezing bronchospasm nausea vomiting emesis diarrhea upset stomach gi headache dizziness dizzy syncope hypotension flushing blister blisters blistering sjs dress ten reaction reactions intolerance intolerant sensitivity allergy allergies allergic unknown unspecified severe moderate mild childhood remote type drug drugs medication medications product products containing and or to with of the in as a only not no known all from nkda nka').split(' '));
const AI_CONDITION=new Set(('gout thyroid thalassemia ischemia anemia leukemia lymphoma myeloma melanoma carcinoma sarcoma adenoma glaucoma asthma eczema psoriasis migraine migraines neuralgia fibromyalgia myalgia arthralgia vertigo insomnia obesity depression anxiety bipolar schizophrenia adhd autism dementia seizure seizures stroke tremor hernia gallstones hyperlipidemia dyslipidemia hypercholesterolemia hyperglycemia hypoglycemia hyperkalemia hypokalemia hyponatremia hypernatremia hypercalcemia hypocalcemia uremia bacteremia septicemia tachycardia bradycardia arrhythmia murmur angina edema neuropathy nephropathy retinopathy cardiomyopathy myopathy lymphadenopathy coagulopathy apnea dyspnea dysphagia hypothyroidism hyperthyroidism hypoparathyroidism hyperparathyroidism gerd reflux ulcer ulcers constipation incontinence urinary bph prostate cataract cataracts tinnitus lupus scoliosis fracture arthroplasty appendectomy cholecystectomy hysterectomy tonsillectomy mastectomy colonoscopy cholesterol tobacco smoker vaping cancer tumor infection abscess '
 +'arthritis osteoarthritis bronchitis sinusitis gastritis colitis hepatitis pancreatitis diverticulitis dermatitis cystitis nephritis rhinitis pharyngitis tonsillitis laryngitis pericarditis endocarditis myocarditis vasculitis meningitis encephalitis appendicitis bursitis tendinitis tendonitis neuritis phlebitis thrombophlebitis cellulitis osteomyelitis mastoiditis parotitis sialadenitis gingivitis periodontitis stomatitis mucositis esophagitis prostatitis conjunctivitis uveitis keratitis thyroiditis '
 +'osteoporosis cirrhosis fibrosis stenosis thrombosis sclerosis tuberculosis sarcoidosis psychosis neurosis endometriosis osteonecrosis necrosis ankylosis kyphosis lordosis acidosis ketoacidosis alkalosis sepsis atherosclerosis arteriosclerosis spondylosis hyperhidrosis hemochromatosis neurofibromatosis diverticulosis nephrolithiasis cholelithiasis').split(' '));
const AI_CONDITION_STEM=/^[a-z]{3,}(?:ectomy|ostomy|plasty)$/;
const aiDrugWord=w=>{const one=x=>AI_DRUGS.has(x)||AI_DRUG_STEM.test(x),x=String(w).toLowerCase();return one(x)||/[-\/]/.test(x)&&x.split(/[-\/]/).every((y,i)=>one(y)||i>0&&DOSE_FORM.has(y))};
const aiDrugName=n=>{if(/^ms contin$/i.test(n))return true;const t=n.toLowerCase().split(/\s+/),core=t.filter(w=>!DOSE_FORM.has(w)&&!/^(?:70\/30|75\/25|50\/50)$/.test(w));
 return core.length?core.every((w,i)=>aiDrugWord(w)||w==='k'||core[i-1]==='vitamin'&&/^[a-k]\d{0,2}$/.test(w)):t.some(w=>DOSE_SALT_DRUG.has(w))};
/* Allergy text keeps its known words; every other word becomes a visible marker, so an allergy is never dropped without a trace. */
const AI_HELD='[word withheld, check the chart]';
function aiAllergies(list){
 return(list||[]).map(a=>String(a).replace(/[\p{L}\p{M}'’]+|\d{3,}/gu,(w,i,all)=>{const x=w.toLowerCase();return aiDrugWord(x)||AI_ALLERGY.has(x)||/^[a-k]$/.test(x)&&/vitamin\s$/i.test(all.slice(0,i))?w:'\u0001'}).replace(/\u0001(?:[\s.,\/-]*\u0001)*/g,AI_HELD));
}
function aiTerms(list){
 const ok=(list||[]).filter(w=>{const x=String(w).toLowerCase();return aiDrugWord(x)||AI_CONDITION.has(x)||AI_CONDITION_STEM.test(x)});
 return{ok,held:(list||[]).length-ok.length};
}

/* "11.2 (L) g/dL" */
const FLAG_UNIT_RE=new RegExp('(\\d)\\s*\\(?(HH?|LL?)\\)?\\s+'+LAB_UNIT,'gi');
function vitalLabFacts(lines){
 const vit=[],lab=[],o2=x=>x.trim().replace(/^on\s+/i,'').replace(/^ra$/i,'room air');
 const add=(arr,label,val,unit,text,extra='')=>{
  const same=arr.find(x=>x.label===label&&x.val===val&&(x.unit===unit||!x.unit||!unit)&&(x.extra===extra||!x.extra||!extra));
  if(!same)arr.push({label,val,unit,text,extra});
  else if(typeof text==='function'){same.unit=same.unit||unit;same.extra=same.extra||extra;same.text=text;}
  else if(label==='SpO2'){same.unit=same.unit||unit;same.extra=same.extra||extra;same.text=`SpO2 ${val}${same.unit?'%':' (unit not stated)'}${same.extra?' on '+same.extra:''}`;}
  else if(unit&&!same.unit){same.unit=unit;same.text=text;}
 };
 const clean=v=>v.replace(/\s+/g,'');
 for(const {sec,text} of lines){
  if(sec==='fhx'||aboutOther(text))continue;
  const t=text.replace(FLAG_UNIT_RE,'$1 $3 ($2)');
  let m;
  const bp=/(?:(?<![a-z0-9])(?:bp|b\/p|blood\s+pressure)[\s:=]*(?:(?:is|was|today|now)\s+)?(\d{2,3})\s*\/\s*(\d{2,3})(?![\d\/])|(?<![\d\/])(\d{2,3})\s*\/\s*(\d{2,3})(?![\d\/])(\s*mm\s*hg)?)/gi;
  while((m=bp.exec(t))){
   if(!m[1]&&!m[5]&&sec!=='vitals')continue;
   const sy=+(m[1]||m[3]),di=+(m[2]||m[4]);
   if(sy>=50&&sy<=300&&di>=20&&di<=200&&sy>di)add(vit,'BP',sy+'/'+di,'',`BP ${sy}/${di}`);
  }
  const ox=/(?<![a-z0-9])(?:spo2|sao2|(?:o2|oxygen)\s*sat(?:uration)?s?|sats?|pulse\s*ox(?:imetry)?)(?![a-z])\s*(?:[:=]|\bis\b|\bwas\b|\bof\b)?\s*(\d{2,3})(?![\d\/.])\s*(%)?(\s*(?:on\s+)?(?:room\s+air|ra\b|\d{1,2}(?:\.\d)?\s*l(?:pm|\/min)?\b(?:\s*(?:nc|o2|oxygen)\b)?))?/gi;
  while((m=ox.exec(t)))if(+m[1]>=40&&+m[1]<=100)add(vit,'SpO2',m[1],m[2]||'',`SpO2 ${m[1]}${m[2]?'%':' (unit not stated)'}${m[3]?' on '+o2(m[3]):''}`,m[3]?o2(m[3]):'');
  for(const [label,re] of VITAL_FACTS){re.lastIndex=0;while((m=re.exec(t))){const v=m[1]||m[2]||m[3];add(vit,label,v,'',`${label} ${v}`);}}
  const pu=sec==='vitals'&&t.match(/^\s*p\s+(\d{2,3})\s*$/i);if(pu)add(vit,'HR',pu[1],'',`HR ${pu[1]}`);
  const tp=/(?<![a-z0-9])(?:temp(?:erature)?|tmax|t(?=\s*[:=]|\s+\d{2,3}\.\d))(?![a-z])\s*(?:[:=]|\bis\b|\bwas\b)?\s*(\d{2,3}(?:\.\d+)?)(?![\d\/])\s*°?\s*(?:([fc])(?![a-z]))?/gi;
  while((m=tp.exec(t)))if(+m[1]>=25&&+m[1]<=45||+m[1]>=77&&+m[1]<=115)add(vit,'Temp',m[1],(m[2]||'').toUpperCase(),`Temp ${m[1]}${m[2]?'°'+m[2].toUpperCase():' (unit not stated)'}`);
  const ht=/(?<![\d.])([3-7])\s*(?:'|ft|feet)\s*(1[01]|\d)(?!\d)\s*(?:"|in\b|inches\b)?|(?<![a-z])(?:ht|height)\s*[:=]?\s*(\d{2,3}(?:\.\d+)?)\s*(cm|in|inches|")/gi;
  while((m=ht.exec(t))){const h=m[1]?`${m[1]} ft ${m[2]} in`:`${m[3]} ${/^c/i.test(m[4])?'cm':'in'}`;add(vit,'Height',h,'',`Height ${h}`);}
  for(const [label,re,fl] of LAB_FACTS){
   re.lastIndex=0;
   while((m=re.exec(t))){
    const val=clean(m[1]),unit=(m[2]||m[3]||'').replace(/\s*\/\s*/g,'/').trim();
    if(fl==='s'&&!unit&&sec!=='labs')continue;
    if(/\b(?:goal|target|range|vitamin)\s*$/i.test(t.slice(0,m.index)))continue;
    /* "glucose 5 mg" or "K 20 mEq" is a dose, not a result. */
    if(!unit&&/^\s*(?:mg|mcg|meq|units?|g|gm|tabs?|tablets?)\b/i.test(t.slice(re.lastIndex)))continue;
    /* The lab's own high/low mark; never worked out here. */
    const fm=t.slice(re.lastIndex).match(/^\s*\(?\s*(HH?|LL?|[Hh]igh|HIGH|[Ll]ow|LOW)\s*\)?(?![\w\/])/);
    add(lab,label,val,fl==='n'?'':unit,(u,x)=>`${label} ${val}${u?(u==='%'?'%':' '+u):''}${x?' '+x:''}${fl==='n'||u?'':' (unit not stated)'}`,fm?(/^h/i.test(fm[1])?'high':'low'):'');
   }
  }
 }
 return{vitals:vit.map(x=>x.text),labs:lab.map(x=>x.text(x.unit,x.extra))};
}

/* Detect or redact any unrecognized capitalized person-name token immediately preceding a numeric strength (e.g. "Smith 5 mg"). */
const STRENGTH_NAME_RE=/(?<![a-zA-Z0-9\/-])([A-Z][a-zA-Z'-]{1,29})(\s+\d+(?:\.\d+)?(?:\s*[-–]\s*\d+(?:\.\d+)?)?\s*(?:mg|mcg|ug|µg|g|gm|mEq|meq|units?|iu|IU|mL|ml)\b(?!\s*\/))/g;
const STRENGTH_SAFE_WORD=new Set(('take give start stop hold keep use add max maximum min minimum total ceiling limit cap load loading bolus infusion dose dosing single repeat initial oral iv im sc sq po subq intranasal nasal rectal buccal topical sublingual inhaled nebulized adult adults pediatric child children adolescent infant elderly renal hepatic liver cirrhosis normal usual standard typical routine daily weekly monthly fixed about around approx approximately under over below above less more than up to at least or and plus with without then after before if when for from per every each by as of in on via into near within first second third continue resume reduce increase consider discuss confirm check verify prophylaxis regimen rescue saline fluid fluids oxygen glucose carb carbs sugar water blood plasma platelet platelets hemoglobin creatinine steroid steroids antibiotic antibiotics opioid opioids analgesic analgesics sedative sedatives anesthetic anesthetics vasoconstrictor local systemic day days week weeks month months year years hour hours minute minutes stage step class type grade level score risk note notes warning caution alert plan option options avoid recommend target goal range give-up loading-dose single-dose adult-dose').split(' '));
function isStrengthPersonName(w,prev){
 const lw=String(w||'').toLowerCase().replace(/[.,]+$/,'');
 if(!lw||STRENGTH_SAFE_WORD.has(lw)||BOILERPLATE_WORDS.has(lw)||DOSE_NOT_DRUG.has(lw)||DOSE_FORM.has(lw)||DOSE_FILLER.has(lw))return false;
 if(aiDrugName(w))return false;
 if(prev&&aiDrugName(prev+' '+w))return false;
 return true;
}
function prevWordAt(s,idx){const m=s.slice(0,idx).match(/([a-zA-Z][a-zA-Z'-]{0,29})\s+$/);return m?m[1]:'';}
function detectStrengthNames(raw){
 const s=String(raw||''),found=[];
 STRENGTH_NAME_RE.lastIndex=0;
 let m;
 while((m=STRENGTH_NAME_RE.exec(s))){
  if(isStrengthPersonName(m[1],prevWordAt(s,m.index)))found.push('Possible name before dose');
 }
 return[...new Set(found)];
}
function redactStrengthNames(raw){
 const s=String(raw||'');
 return s.replace(STRENGTH_NAME_RE,(all,w,rest,offset)=>isStrengthPersonName(w,prevWordAt(s,offset))?'[drug name withheld, check the chart]'+rest:all);
}

/* The drug a dose belongs to: walk back over salt/form and filler words; stop at anything that could introduce a person. */
function doseDrug(pre,known){
 const toks=pre.replace(/\([^)]*\)/g,' ').replace(/[:=]|\s-\s|-\s*$/g,' ').trim().split(/\s+/).filter(Boolean);
 const form=[];let i=toks.length-1,seenForm=false;
 for(;i>=0;i--){
  const w=toks[i].toLowerCase().replace(/[.,]+$/,'');
  if(DOSE_FORM.has(w)||/^(?:70\/30|75\/25|50\/50)$/.test(w)){form.unshift(w);seenForm=true;continue;}
  if(!seenForm&&DOSE_FILLER.has(w))continue;
  break;
 }
 const salt=()=>{const s=form.findIndex(w=>DOSE_SALT_DRUG.has(w));return s<0?null:form.slice(s).join(' ')};
 if(i<0)return salt();
 const w=toks[i].replace(/[.,]+$/,''),lw=w.toLowerCase(),prev=(toks[i-1]||'').toLowerCase().replace(/[.,:]+$/,'');
 if(/^vitamin$/.test(prev)&&/^[a-k]\d{0,2}$/i.test(w))return'vitamin '+w.toUpperCase();
 if(lw==='k')return'K';
 if(lw==='contin'&&prev==='ms')return'MS Contin';
 if(!/^[a-z][a-z-]{2,29}\d{0,2}(?:\/[a-z][a-z-]{2,29}){0,2}$/i.test(w)||BOILERPLATE_WORDS.has(lw)||DOSE_NOT_DRUG.has(lw)||DOSE_BAD_CUE.has(lw)||FREQ_RE.test(lw))return salt();
 if(!known.has(lw)&&(DOSE_BAD_CUE.has(prev)||/^(?:dr|mr|mrs|ms|miss|nurse|doctor|patient|pt)[.:]?$/i.test(toks[i-2]||'')&&!DOSE_FILLER.has(prev)))return null;
 const name=[/^(?:insulin|vitamin|ferrous|folic)$/.test(prev)?prev+' '+w:w,...form.filter(x=>!/^(?:daily|weekly)$/.test(x))].join(' ');
 return aiDrugName(name)?name:'[drug name withheld, check the chart]';
}
const SIG_VERB_SRC='(?:take|inject|inhale|use|apply|place|instill|chew|dissolve|administer|give)';
/* EHR wording: "2 (two) times", "4 to 6 hours". */
const sigNorm=t=>t.replace(/(\d)\s*\((?:one|two|three|four|five|six|seven|eight|nine|ten|twelve|half)\)/gi,'$1').replace(/(\d)\s+to\s+(\d+\s*(?:hours?|hrs?|days?|tab|cap|puff|spray|times))/gi,'$1-$2');
/* A full EHR medication line: drug (BRAND) strength form, then "Take / Inject / Inhale ...". The strength and the directions are read apart,
   so "24 hr tablet" is not a frequency and "Inject 22 Units" is the dose given. */
const SIG_LINE_RE=new RegExp('^(.*?)\\b'+SIG_VERB_SRC+'\\b(.*)$','i');
function sigDose(t,known){
 const s=t.match(SIG_LINE_RE);if(!s)return null;
 if(/^\s*(?!about\b|only\b|half\b|with\b|up\b)[a-z][a-z-]{3,}\s+\d/i.test(s[2])||FREQ_RE.test(s[1].replace(/\([^)]*\)/g,' ').replace(/\b\d+\s*-?\s*(?:hr|hour|h)\b/gi,' ')))return null; /* two drugs on one line */
 const head=s[1].replace(/\([^)]*\)/g,' '),ds=[...head.matchAll(DOSE_RE)];
 if(ds.length!==1)return null;
 const drug=doseDrug(head.slice(0,ds[0].index),known);if(!drug)return null;
 const fmt=m=>m[1].replace(/\s+/g,'')+' '+m[2].toLowerCase()+(m[3]||'').replace(/\s+/g,'');
 const total=s[2].match(/\(([^)]*?)\s+total\)/i),tot=total&&[...total[1].matchAll(DOSE_RE)][0],sig=s[2].replace(/\([^)]*\)/g,' ');
 const given=[...sig.matchAll(DOSE_RE)],qs=[...sig.matchAll(new RegExp(QTY_RE.source,'gi'))],fs=[...sig.matchAll(new RegExp('(?<![a-z])'+FREQ_SRC+'(?![a-z])','gi'))].map(x=>x[0].replace(/\s+/g,' ').trim());
 const q=[qs[0]?qs[0][1].replace(/\s+/g,' '):'',given[0]?fmt(given[0]):''].filter(Boolean).join(' ')+(tot?` (${fmt(tot)} total)`:'');
 return{drug,dose:fmt(ds[0]),q,f:[...new Set(fs),PRN_RE.test(sig)?'as needed':''].filter(Boolean).join(' '),many:given.length>1||qs.length>1};
}
/* Directions printed after a comma or on the line below belong to the drug line just above. */
function joinSig(lines){
 const out=[];
 for(const x of lines){
  const p=out[out.length-1],t=x.text.replace(/^sig\s*:\s*/i,'');
  if(/^(?:commonly\s+known\s+as|generic\s+name|disp(?:ense)?|refills?|rfl)\s*:/i.test(t))continue;
  if(p&&p.grp===x.grp&&p.sec===x.sec&&new RegExp('^'+SIG_VERB_SRC+'\\b(?!.*'+SIG_VERB_SRC+'\\b)','i').test(t)&&!SIG_LINE_RE.test(p.text)&&!FREQ_RE.test(p.text)&&[...p.text.replace(/\([^)]*\)/g,' ').matchAll(DOSE_RE)].length===1&&!new RegExp('^'+SIG_VERB_SRC+'\\s+[a-z-]{4,}\\s+\\d','i').test(t)){out[out.length-1]={...p,text:p.text+' '+t};continue;}
  /* "Take 5 mg on Mondays" after full directions: the schedule has more than one part. */
  if(p&&p.grp===x.grp&&p.sec===x.sec&&SIG_LINE_RE.test(p.text)&&new RegExp('^(?:then\\s+|and\\s+)?'+SIG_VERB_SRC+'\\s+[\\d.\\/-]+\\s*[a-z]','i').test(t)){p.more=true;continue;}
  out.push({...x,text:t});
 }
 return out;
}
function doseFacts(rawLines,known){
 const lines=joinSig(rawLines.map(x=>({...x,text:sigNorm(x.text)})));
 const out=[];let last=null;
 const freqOf=t=>{const f=t.match(FREQ_RE),q=t.match(QTY_RE),pr=PRN_RE.test(t);return{q:q?q[1].replace(/\s+/g,' '):'',f:[f?f[0].replace(/\s+/g,' ').trim():'',pr?'as needed':''].filter(Boolean).join(' ')}};
 for(const [li,{sec,text:t,grp,more}] of lines.entries()){
  /* "Dr. Jane Smith" was split after the title. */
  const titled=li>0&&/\b(?:dr|mr|mrs|ms|prof)\.?$/i.test(lines[li-1].text.trim());
  if(['fhx','vitals','labs'].includes(sec)){last=null;continue;}
  const other=aboutOther(t);
  if(last&&last.grp===grp&&last.sec===sec&&t.trim()){
   if(STOP_ONLY_RE.test(t)){last.stop=true;continue;}
   if(!last.f&&!last.q&&SIG_ONLY_RE.test(t.trim().replace(/\s+/g,' '))){const x=freqOf(t);last.f=x.f;last.q=x.q;if(x.f||x.q)continue;}
  }
  const sd=sigDose(t,known);
  if(sd){
   sd.many=sd.many||!!more;
   const own=t.replace(/\bprior\s+to\b/gi,' '),neg=/\bnot\s+taking\b/i.test(t)||NEG_RE.test(t.match(SIG_LINE_RE)[1]);
   out.push(last={...sd,stop:sec==='past'||!neg&&FACT_STOP_RE.test(own),neg,plan:sec==='plan',other,grp,sec});continue;
  }
  const ms=[...t.matchAll(DOSE_RE)];
  if(!ms.length){
   /* Known pattern without a strength, medication sections only: "aspirin daily". */
   const nf=['meds','past'].includes(sec)&&t.match(new RegExp('^([a-z][a-z-]{2,29})\\s+('+FREQ_SRC+')(?:\\s+(?:stopped|discontinued|held))?$','i'));
   if(nf&&(!titled||known.has(nf[1].toLowerCase()))&&!BOILERPLATE_WORDS.has(nf[1].toLowerCase())&&!DOSE_BAD_CUE.has(nf[1].toLowerCase())&&!DOSE_FILLER.has(nf[1].toLowerCase()))out.push(last={drug:aiDrugName(nf[1])?nf[1]:'[drug name withheld, check the chart]',dose:'dose not stated',q:'',f:nf[2],stop:sec==='past'||FACT_STOP_RE.test(t),neg:false,plan:false,other,grp,sec});
   else last=null;
   continue;
  }
  let prevEnd=0,cur=null,lead='';
  ms.forEach((m,i)=>{
   const gap=t.slice(prevEnd,m.index),end=m.index+m[0].length,tail=t.slice(end,i+1<ms.length?ms[i+1].index:t.length);
   prevEnd=end;
   const dose=(m[1].replace(/\s+/g,'')+' '+m[2].toLowerCase()+(m[3]||'').replace(/\s+/g,'')),cut=/\b(?:and|but|then)\b|\s-\s|[—–]|\((?![^)]*\))/i,after=i+1<ms.length?tail.split(cut)[0]:tail,x=freqOf(after);
   const link=cur&&gap.replace(FREQ_RE,' ').replace(/\b(?:tab(?:let)?s?|caps?(?:ule)?s?|po|by\s+mouth)\b/gi,' ').trim().toLowerCase();
   if(cur&&/^(?:to|then|and|-|alternating with|and then)$/.test(link)){cur.more=(cur.more||'')+` ${link==='-'?'to':link} ${dose}${x.f?' '+x.f:''}`;return;}
   let drug=doseDrug(gap,known);
   if(!drug&&i===0&&!gap.trim()&&last&&last.grp===grp&&last.sec===sec)drug=last.drug;
   if(!drug&&!DOSE_BAD_CUE.has((gap.trim().split(/\s+/).pop()||'').toLowerCase())){const nx=tail.match(/^\s+(?:of\s+)?([a-z][a-z-]{2,29})\b/i);if(nx&&!BOILERPLATE_WORDS.has(nx[1].toLowerCase())&&!DOSE_NOT_DRUG.has(nx[1].toLowerCase())&&!DOSE_BAD_CUE.has(nx[1].toLowerCase())&&!DOSE_FILLER.has(nx[1].toLowerCase())&&!DOSE_FORM.has(nx[1].toLowerCase())&&!FREQ_RE.test(nx[1])&&!FACT_STOP_RE.test(nx[1]))drug=aiDrugName(nx[1])?nx[1]:'[drug name withheld, check the chart]';}
   /* Outside a medication list an unknown word needs a direction beside it, so stray words are not read as drugs. */
   if(drug&&!['meds','past'].includes(sec)&&!x.f&&!x.q&&!known.has(drug.toLowerCase().split(' ')[0]))drug=null;
   if(drug&&titled&&i===0&&!known.has(drug.toLowerCase().split(' ')[0]))drug=null;
   if(!drug){cur=null;return;}
   /* On a line with several drugs, a stop or "not taking" word belongs to its own drug and carries on only until a start word. */
   const own=i?gap.replace(/\([^)]*\)/g,' ').split(cut).pop():gap;
   if(NEG_RE.test(own))lead='neg';else if(FACT_STOP_RE.test(own))lead='stop';else if(START_RE.test(own))lead='on';
   const stop=sec==='past'||lead==='stop'||FACT_STOP_RE.test(after),neg=lead==='neg';
   cur={drug,dose,q:x.q,f:x.f,stop,neg,unsure:!stop&&!neg&&lead!=='on'&&FACT_STOP_RE.test(t),plan:sec==='plan',other,grp,sec};
   out.push(cur);
  });
  last=cur;
 }
 const key=d=>[d.drug.toLowerCase(),d.dose,d.more||'',d.stop,d.neg,d.other].join('|'),nf=f=>f.toLowerCase().replace(/\./g,'').replace(/\s+/g,' ').replace(/^(?:twice (?:a day|daily)|2 ?x ?(?:a day|daily|\/day))$/,'bid').replace(/^(?:once (?:a day|daily)|qd|qday|every day)$/,'daily');
 const kept=[];
 out.forEach(d=>{
  const same=kept.find(k=>key(k)===key(d)&&(nf(k.f)===nf(d.f)||!k.f||!d.f)&&(k.q===d.q||!k.q||!d.q));
  if(!same)kept.push({...d});else{same.f=same.f||d.f;same.q=same.q||d.q;}
 });
 return kept.map(d=>`${aiDrugName(d.drug)?d.drug:'[drug name withheld, check the chart]'} ${d.dose}${d.q?', '+d.q:''}${d.f?' '+d.f:''}${d.more||''}${d.many?' (more than one amount in the directions; check the chart)':''}${d.neg?' (chart reads as not taking)':d.stop?' (stopped or held)':d.unsure?' (this line also says stopped or held; check which drug)':''}${d.plan?' (from the plan)':''}${d.other?' (this line names another person; check whose drug it is)':''}`);
}

/* Timing, exercise tolerance, smoking, alcohol and airway history. Rebuilt from the fixed words below plus the chart's numbers; a date becomes "about N ago". */
const HX_EVENT='nstemi|stemi|myocardial\\s+infarction|heart\\s+attack|mi|cardiac\\s+arrest|stroke|cva|tia|(?:drug[- ]eluting\\s+|bare[- ]metal\\s+|coronary\\s+|cardiac\\s+)?stents?|pci|cabg|(?:coronary\\s+)?bypass|dvt|pulmonary\\s+embol(?:ism|us)|pe(?!\\s*:)|blood\\s+clots?|seizures?|valve\\s+(?:replacement|repair)|tavr|pacemaker|icd|ablation|cardioversion|endocarditis|radiation|chemotherapy|transplant|heart\\s+failure|exacerbation|pneumonia|hospitali[sz](?:ed|ation)';
const HX_AIRWAY='(?:difficult|failed)\\s+(?:intubation|airway|mask(?:\\s+ventilation)?)|awake\\s+(?:fiber-?optic\\s+)?intubation';
const HX_NUM='(?:\\d{1,3}(?:\\.\\d{1,2})?(?:\\s*-\\s*\\d{1,3})?|1\\/2|half(?:\\s+a)?|an?|one|two|three|four|five|six)';
const HX_TOKEN_RE=new RegExp('(?<![a-z0-9])(?:(?<air>'+HX_AIRWAY+')|(?<ev>'+HX_EVENT+')|(?<ago>'+HX_NUM+'\\s*(?:days?|weeks?|wks?|months?|mos?|years?|yrs?)\\s+ago|last\\s+(?:week|month|year)|yesterday)|(?<mdy>\\d{1,2}\\/(?:\\d{1,2}\\/)?(?:19|20)\\d{2})|(?<yr>(?:19|20)\\d{2})|(?<and>and|&|\\+))(?![a-z0-9])','gi');
const HX_WALK_RE=new RegExp("(?<![a-z0-9.\\/])((?:cannot|can't|can\\s+not|unable\\s+to|not\\s+able\\s+to)\\s+(?:walk|climb)\\s+(?:even\\s+)?)?((?:less\\s+than|more\\s+than|at\\s+least|up\\s+to|only|[<>≥≤])\\s*)?("+HX_NUM+")\\s*(?:city\\s+)?(blocks?|flights?(?:\\s+of\\s+stairs)?)(?![a-z])(?:\\s+((?:before|without|with|due\\s+to|limited\\s+by)\\s+(?:any\\s+)?(?:dyspnea|sob|shortness\\s+of\\s+breath|chest\\s+pain|angina|stopping|resting|claudication|fatigue|symptoms|difficulty))(?![a-z]))?",'gi');
const HX_PPD_RE=new RegExp('(?<![a-z0-9.\\/])('+HX_NUM+')\\s*(ppd|packs?\\s*(?:per|a|\\/)\\s*day)(?![a-z])(?:\\s*(?:x|for)?\\s*(\\d{1,2})\\s*(?:years?|yrs?)(?![a-z])(?!\\s+ago))?','i');
const HX_DRINK_RE=new RegExp('(?<![a-z0-9.\\/])('+HX_NUM+')\\s*(beers?|drinks?|glass(?:es)?\\s+of\\s+wine|(?:shots?|pints?|bottles?|liters?|fifths?)\\s+of\\s+(?:vodka|wine|whiskey|liquor|beer|rum|gin|tequila))(?![a-z])\\s*((?:(?:per|a|each|every|\\/)\\s*(?:day|night|week|weekend|month))|'+FREQ_SRC+')?(?![a-z])','i');
function agoFrom(y,mo){
 const n=new Date();
 if(mo){const k=(n.getFullYear()-y)*12+n.getMonth()+1-mo;return k<0||mo>12?'':k===0?'this month':k<24?`about ${k} month${k>1?'s':''} ago`:`about ${Math.floor(k/12)} years ago`;}
 /* A bare year can be up to a year off, which matters for a recent stent, MI or stroke. */
 const d=n.getFullYear()-y;return d<0?'':d===0?'this year (month not stated)':d===1?'last calendar year (month not stated)':`about ${d} years ago`;
}
function historyFacts(lines){
 const out=[],sp=x=>x.replace(/\s+/g,' ').trim(),add=x=>{if(!out.includes(x))out.push(x)};let smoke=null;
 for(const {sec,text:t,grp} of lines){
  if(sec==='fhx'||sec==='allergy'||sec==='plan'||aboutOther(t)||FAM_RE.test(t)){smoke=null;continue;}
  const low=t.toLowerCase(),toks=[...t.matchAll(HX_TOKEN_RE)].map(m=>{const g=m.groups,k=Object.keys(g).find(x=>g[x]!==undefined);let v=sp(m[0]);
   if(k==='mdy'){const p=v.split('/');v=agoFrom(+p[p.length-1],+p[0])}else if(k==='yr')v=agoFrom(+v,0);
   return{k,v,i:m.index}}).filter(x=>x.v&&!((x.k==='ev'||x.k==='air')&&clauseNegated(low,x.i)));
  const isT=x=>/^(?:ago|mdy|yr)$/.test(x.k),isE=x=>x.k==='ev'||x.k==='air';
  /* Scope quit/stopped guards to the same sentence/clause as the time token (never across '.', ';', '—', '–', ' - ', '\n', or ' and '). */
  const sameClause=(a,b)=>{const lo=Math.min(a,b),hi=Math.max(a,b);return !/[.;\n—–]|\s+-\s+|,\s+|\band\b/.test(low.slice(lo,hi).replace(/\bapprox\./g,'approx '));};
  /* "Quit smoking 2010 and had MI in 2020": a time right after "quit" (or in the same clause with no event) belongs to quitting; any other time belongs to the event. */
  let qTok=null;
  for(const q of low.matchAll(/\b(?:quit|stopped)\b(?:\s+(?:(smoking|tobacco|cigarettes?)|(drinking|alcohol|etoh|drugs?)))?(?:\s+(?:in|about|around|approximately|approx\.?|since|on)(?![a-z])|\s*[,:~(-])*\s*/g)){
   const qi=toks.findIndex(x=>isT(x)&&x.i===q.index+q[0].length&&!/[.;\n—–]|\s+-\s+/.test(low.slice(q.index,x.i).replace(/\bapprox\./g,'approx ')));
   if(qi>=0){const x=toks.splice(qi,1)[0];if(!q[2]&&(!qTok||q[1]))qTok=x;}
  }
  const quit=low.match(/\b(?:quit|stopped)\b(?!\s+(?:drinking|alcohol|etoh|drugs?))(?:\s+(?:smoking|tobacco|cigarettes?))?/);
  if(!qTok&&quit){
   const qSame=toks.filter(x=>isT(x)&&sameClause(quit.index,x.i));
   const qEv=toks.some(x=>isE(x)&&sameClause(quit.index,x.i));
   if(qSame.length===1&&!qEv){qTok=qSame[0];toks.splice(toks.indexOf(qTok),1);}
  }
  const times=toks.filter(isT);
  const emit=(evs,time)=>{const e=evs.filter(isE);if(!e.length||!time&&!e.some(x=>x.k==='air'))return;
   add((time?e:e.filter(x=>x.k==='air')).map(x=>x.v).join(', ')+(time?' '+time:'')+(time&&e.length>1&&evs.some(x=>x.k==='and')?' (listed together; check which one the time belongs to)':''))};
  if(times.length===1)emit(toks.filter(x=>!isT(x)),times[0].v);
  else{let buf=[];for(const x of toks){if(!isT(x))buf.push(x);else{if(buf.some(isE))emit(buf,x.v);buf=[]}}emit(buf,'')}
  for(const m of t.matchAll(HX_WALK_RE))if(m[1]||m[5]||/stairs/i.test(m[4])||/\b(?:walks?|walking|climbs?|climbing|ambulat\w*|exercise|toleran\w*|city)\b/i.test(t))add('exercise tolerance: '+sp((m[1]||'')+(m[2]||'')+m[3]+' '+m[4]+' '+(m[5]||'')));
  const met=t.match(/([<>≥≤]|less than|more than|greater than|at least)?\s*(?<![\d.])(\d{1,2}(?:\.\d)?)\s*(\+?)\s*(?:METs?|METS)\b/);
  if(met)add('exercise tolerance: '+sp((met[1]||'')+' '+met[2]+met[3]+' METs'));
  const ny=t.match(/\bnyha\s*(?:functional\s+)?(?:class|fc)?\s*(iv|iii|ii|i|[1-4])\b/i);if(ny)add('NYHA class '+ny[1].toUpperCase());
  const qClauseTimes=quit?times.filter(x=>sameClause(quit.index,x.i)):[];
  const qClauseHasEv=quit?toks.some(x=>isE(x)&&sameClause(quit.index,x.i)):false;
  const qTime=qTok||(qClauseTimes.length===1&&!qClauseHasEv?qClauseTimes[0]:null),qt=quit&&qTime?' '+qTime.v:'';
  const past=quit||/\b(?:former|formerly|previously|used\s+to|ex-?smoker)\b/.test(low);
  const pp=t.match(HX_PPD_RE),py=t.match(/(?<![\d.])(\d{1,3})\s*-?\s*pack[- ]?years?\b/i),st=low.match(/\b(current|former|never|ex|non)[- ]?\s*(?:every\s+day\s+)?smoker\b/);
  const bits=[pp?sp(pp[1]+' '+pp[2])+(pp[3]?` x ${pp[3]} years`:''):'',py?py[1]+' pack-years':'',st?st[1]+' smoker':''].filter(Boolean);
  if(bits.length){smoke={i:out.length,grp};out.push('smoking: '+bits.join(', ')+(quit?' (quit'+qt+')':past&&!/former|ex smoker/.test(bits.join())?' (past)':''));}
  else if(quit&&smoke&&smoke.grp===grp&&!/quit|current|never/.test(out[smoke.i])&&/^\s*(?:quit|stopped)\b/.test(low)){out[smoke.i]+=' (quit'+qt+')';smoke=null;}
  else if(quit&&/\b(?:smok|tobacco)/.test(low))add('smoking: quit'+qt);
  const dr=t.match(HX_DRINK_RE);if(dr&&!clauseNegated(low,dr.index))add('alcohol: '+sp(dr[1]+' '+dr[2]+(dr[3]?' '+dr[3]:' (how often not stated)'))+(past&&!bits.length&&!/\bsmok|\btobacco/.test(low)?' (past)':''));
 }
 return[...new Set(out)];
}

function plannedFacts(lines){
 const groups=new Map();let carry=false,at='';
 for(const {sec,text:t,grp} of lines){
  if(at!==sec+grp){carry=false;at=sec+grp;}
  const past=HIST_CTX.test(t)||PAST_RE.test(t)||isOldEvent(t)||FAM_RE.test(t);
  const inPlan=sec==='plan'||/^(?:a\s*\/\s*p|assessment\s*(?:\/|&|and)\s*plan)\b/i.test(t)||carry||sec==='general'&&/\b(?:here\s+for|presents?\s+for|referred\s+for|scheduled|planned|planning|needs?)\b/i.test(t);
  if(past||!inPlan){carry=false;continue;}
  const toks=[];let had=false;
  const bare=carry&&t.match(/^(?:and\s+|&\s*)?(\d{1,2}(?:\s*(?:-|and|&)\s*\d{1,2})?)(?=$|\s+(?:with|under|and)\b)/i);
  if(bare)toks.push({k:'teeth',v:bare[1],i:0,e:bare[0].length});
  for(const m of t.matchAll(PLAN_TOKEN_RE)){
   if(bare&&m.index<bare[0].length)continue;
   const k=Object.keys(m.groups).find(g=>m.groups[g]!==undefined);
   toks.push({k,v:m[0].replace(/\s+/g,' ').trim(),i:m.index,e:m.index+m[0].length});
  }
  const ok=toks.filter(x=>x.k!=='teeth'||(x.v.match(/\d{1,2}/g)||[]).every(n=>+n>=1&&+n<=32));
  had=ok.some(x=>x.k==='teeth');carry=had;
  /* Join words stay only when they touch the next term; "no / not / without" always stay with what follows. */
  const keep=ok.filter((x,i)=>{const n=ok.slice(i+1).find(y=>y.k!=='link');return x.k==='link'?i>0&&ok[i+1]&&ok[i+1].k!=='link'&&!t.slice(x.e,ok[i+1].i).trim():x.k==='neg'?!!n&&!t.slice(x.e,n.i).trim():true;});
  /* A negation that is not right beside a term is flagged, never guessed. */
  const loose=ok.some((x,i)=>x.k==='neg'&&!keep.includes(x)&&ok[i+1]);
  if(!keep.some(x=>['proc','teeth','sed'].includes(x.k)))continue;
  if(!groups.has(grp))groups.set(grp,[]);
  groups.get(grp).push(keep.map(x=>x.v).join(' ')+(loose?' (the chart line also has a "no" or "not"; check the wording)':''));
 }
 const words=a=>new Set(a.join(' ').toLowerCase().replace(/\b(?:with|under|and)\b/g,' ').split(/[\s,]+/).filter(Boolean)),out=[];
 for(const parts of groups.values()){const w=words(parts);if(out.length&&[...w].every(x=>words(out).has(x)))continue;parts.forEach(p=>{if(!out.includes(p))out.push(p)});}
 return out;
}

function parse(raw,opts){
 const rawStr=String(raw||'').replace(/\r\n?/g,'\n');
 const rawTabs=rawStr.split(TAB_SEP_RE).filter(x=>x.trim());
 const tabCount=Math.max(1,rawTabs.length);
 if(tabCount===1&&!extractOnDeviceScan(rawStr)&&extractCt2Line(rawStr)){
  const cr=parseCt2(rawStr);
  cr.tabCount=1;
  cr.domains={
   meds:cr.items.some(i=>i.kind==='f'&&FX[i.id]?.kind==='Medication'),
   pmh:cr.items.some(i=>i.kind==='f'&&FX[i.id]?.kind!=='Medication'&&!['inr','plt','a1c','allergy'].includes(i.id)),
   vitalsLabs:cr.items.some(i=>i.kind==='lab'||i.kind==='wt'),
   allergies:cr.allergies.length>0,
   plan:cr.items.some(i=>i.kind==='ctx'&&(i.k==='proc'||i.k==='anes'||i.k==='urg'))
  };
  return cr;
 }
 const curRec=extractLabRecency(rawStr,opts),curLabV=extractLabValues(rawStr);
 const cachedRec={},inRec=opts&&opts.labRecency||{},inSnap=opts&&opts.labSnap||{};
 for(const k of ['inr','plt','a1c']){
  if(inRec[k]&&(!inSnap[k]||curLabV[k]===inSnap[k]))cachedRec[k]=inRec[k];
 }
 const labRecMap={...cachedRec,...curRec};
 const phi=detectPhi(rawStr);
 let fromAi=false;
 const bodies=[],aiExtra=[],aiGrps=new Set();
 /* Everything the camera read, across all tabs: the text the AI worked from. */
 const scannedText=(rawTabs.length?rawTabs:[rawStr]).map(c=>{const L=c.split('\n'),i=L.findIndex(l=>RAW_SEP_RE.test(l));return i>=0?L.slice(i+1).join('\n'):extractOnDeviceScan(c)?'':c}).join('\n');
 let scanned=null;
 const addAi=body=>{
  if(!scannedText.trim()){bodies.push(body);return;}
  if(!scanned){
   const r=parse(scannedText,{inner:true});
   scanned={idx:rawIndex(scannedText),blocked:r.offTerms};
  }
  const x=splitAiBody(body,scanned.idx,scanned.blocked);
  if(x.keep.trim()){aiGrps.add(bodies.length);bodies.push(x.keep);}
  if(x.extra)aiExtra.push(x.extra);
 };
 for(const chunk of (rawTabs.length?rawTabs:[rawStr])){
  const cLines=chunk.split('\n');
  const rawIdx=cLines.findIndex(l=>RAW_SEP_RE.test(l));
  if(rawIdx>=0){
   const aiPart=cLines.slice(0,rawIdx).join('\n');
   const rawPart=cLines.slice(rawIdx+1).join('\n').trim();
   const aiScan=extractOnDeviceScan(aiPart);
   if(aiScan){fromAi=true;if(!aiScan.none&&aiScan.body.trim())addAi(aiScan.body);}
   else if(aiPart.trim())addAi(aiPart);
   if(rawPart)bodies.push(rawPart);
  }else{
   const aiScan=extractOnDeviceScan(chunk);
   if(aiScan){fromAi=true;if(!aiScan.none&&aiScan.body.trim())bodies.push(aiScan.body);}
   else if(chunk.trim())bodies.push(chunk);
  }
 }
 if(fromAi&&!bodies.length){
  return{items:[],allergies:[],unrec:[],phi,hints:['On-device AI reported no OMS-relevant clinical items (OMS-SCAN: none). Verify the chart directly.'],info:[],sbKeys:[],modules:[],source:'ai',tabCount,domains:{meds:false,pmh:false,vitalsLabs:false,allergies:false,plan:false}};
 }
 const normRaw=normalizeText(bodies.join('\n__OMS_TAB_BREAK__\n'));
 const items=[],hints=[],info=[],allergies=[],unrecSet=new Set(),modSet=new Set();
 const seenSecs=new Set();
 if(!normRaw.trim())return{items,allergies,unrec:[],phi,hints,info,sbKeys:[],modules:[],...(fromAi?{source:'ai'}:{}),tabCount,domains:{meds:false,pmh:false,vitalsLabs:false,allergies:false,plan:false}};

 const layoutFlags={};
 const lines=layoutLines(scrubLinesForParse(normRaw),layoutFlags);
 let sec='general',allergySeen=false,allergyNeg=false,algTail=false,algAfter=false;
 const secEntries=[],tabAt=[];

 for(let li=0;li<lines.length;li++){
  let line=lines[li].trim();
  if(!line)continue;
  const fromMidBox=/^\u200b/.test(line),fromSolBox=/^\u200c/.test(line);
  if(fromMidBox||fromSolBox)line=line.slice(1).trim();
  if(!line)continue;
  const hasDoseNoReact=TAIL_DOSE_RE.test(line)&&!ANAPH_RE.test(line)&&!REACT_IN_RE.test(line);
  const ambigHead=/^(?:med(?:ication)?s?(?!\s*(?:list|history|rec))|problems?(?!\s*list)|conditions?|hx|history)\b/i.test(line);
  const singMed=/^med(?:ication)?\b(?!\s*(?:list|history|rec))/i.test(line);
  const hasAlgCue=s=>{
   const t=String(s||'').trim();
   if(!t)return false;
   if(ALLERGY_MAP.some(([re])=>re.test(t))||ANAPH_RE.test(t))return true;
   return REACT_IN_RE.test(t)&&!REACT_ONLY_RE.test(t.replace(/^(?:severe|mild|moderate)\s+/i,''));
  };
  const isDosed=s=>TAIL_DOSE_RE.test(s)&&!ANAPH_RE.test(s)&&!REACT_IN_RE.test(s);
  const medHead=/^med/i.test(line);
  const pairedReact=s=>!FOR_REACT_RE.test(s)&&((ALLERGY_MAP.some(([re])=>re.test(s))&&(REACT_IN_RE.test(s)||ANAPH_RE.test(s)))||(medHead&&!isDosed(s)&&IMMUN_REACT_RE.test(s)&&(/[:\-]/.test(s)||/\([^)]*\)/.test(s))));
  const hasPureAlg=s=>ALLERGY_MAP.some(([re])=>re.test(s))&&!/\b(?:aspirin|asa|codeine|morphine|oxycodone|hydrocodone|hydromorphone|tramadol|fentanyl|opioid)\b/i.test(s);
  const bareHead=ALLERGY_META_RE.test(line.replace(/[\s:\-]+$/,''));
  const isLookStop=c=>/^\u0002|^[a-z][a-z \/]{1,30}:/i.test(c)||/^(?:(?:active|current|home|discontinued|past|prior)\s+)?(?:med(?:ication)?s?|med(?:ication)?\s*list|pmhx?|past\s+(?:medical|surgical)\s+history|medical\s+history|problem\s*list|problems|diagnoses|vitals?|labs?|plan|allerg(?:y|ies)|family\s+history|fhx|social\s+history|shx)\s*$/i.test(c)||(c.length<60&&!/[,(]|\d/.test(c)&&/\b(?:med(?:ication)?s?|prescriptions?|rx|history|hx|conditions?|problems?|signs|list|immunizations?|assessment|hpi|labs?|vitals?)\b/i.test(c));
  let nextL='';const nextAll=[];
  if(sec==='allergy'&&(fromMidBox||fromSolBox)&&ambigHead&&bareHead)for(let k=li+1;k<lines.length;k++){
   const c=lines[k].replace(/^[\u200b\u200c]/,'').trim();
   if(!c||/^no[\u2009\u00a0]/.test(c))continue;
   if(c==='__OMS_TAB_BREAK__')break;
   if(nextL&&isLookStop(c))break;
   if(nextL&&isDosed(c)&&nextAll.some(pairedReact))break;
   if(!nextL)nextL=c;
   nextAll.push(c);
  }
  const splitAlgParts=s=>String(s||'').replace(/^(?:med(?:ication)?s?|problems?|conditions?|hx|history)\s*[:\-]?\s*/i,'').split(/[,;]|\band\b/i).map(x=>x.trim()).filter(Boolean);
  const lineIsAlg=s=>{
   const ps=splitAlgParts(s);
   if(!ps.length||!ps.some(hasAlgCue))return false;
   if(ps.some(pairedReact))return true;
   if(ps.some(p=>!hasAlgCue(p)&&hasClinicalItem(p,false)))return false;
   if(ps.length>1&&ps.some(p=>!hasAlgCue(p))&&!ps.some(p=>ANAPH_RE.test(p)||REACT_IN_RE.test(p)||hasPureAlg(p)))return false;
   return true;
  };
  const lineParts=bareHead?[]:splitAlgParts(line);
  const nextHasDose=bareHead&&nextAll.some(isDosed);
  const multiNonAlg=lineParts.length>1&&!lineIsAlg(line)&&lineParts.some(p=>hasClinicalItem(p,false));
  const hasAlgHint=bareHead?(!!nextL&&lineIsAlg(nextAll.join(', '))&&!nextHasDose):lineIsAlg(line);
  const singOk=singMed&&!nextHasDose&&!multiNonAlg;
  const checkList=bareHead?nextAll:lineParts;
  if(sec==='allergy'&&(fromMidBox||fromSolBox)&&ambigHead&&!allergyNeg&&!hasDoseNoReact&&!nextHasDose&&(
   (!allergySeen&&(singOk||hasAlgHint))||
   (singOk&&hasAlgHint)||
   checkList.some(pairedReact)||
   (hasAlgHint&&checkList.some(hasPureAlg))
  )){
   const nBefore=allergies.length;
   extractAllergies(line,allergies);
   if(allergies.length>nBefore||!bareHead)allergySeen=true;
   algTail=true;
   continue;
  }
  if(sec!=='allergy')algTail=false;
  if(sec!=='general')algAfter=false;
  if(sec==='allergy'&&algTail&&!fromMidBox&&!fromSolBox&&!/^no[\u2009\u00a0]/.test(line)&&!/^(?:reactions?|severity|status|type|noted|comments?|adverse\s+reactions?|side\s+effects?)\s*[:\-]/i.test(line)&&!REACT_ONLY_RE.test(line.replace(/^(?:severe|mild|moderate)\s+/i,''))){
   const isTailHead=!hasAlgCue(line)&&!ALLERGY_FIELD_RE.test(line)&&line.length<60&&!/[,(]|\d/.test(line)&&/\b(?:prescriptions?|rx|assessment|hpi|surgical\s+history|prior\s+to\s+admission\s+med(?:ication)?s?)\b/i.test(line);
   const isTailClin=(isDosed(line)&&!hasPureAlg(line))||(/\b(?:hereditary\s+angioedema|hae)\b/i.test(line)&&!ALLERGY_MAP.some(([re])=>re.test(line)))||(!hasAlgCue(line)&&hasClinicalItem(line,false));
   if(isTailHead||isTailClin){sec='general';algTail=false;algAfter=isTailClin&&!isTailHead;}
  }
  const joined=line.match(/^\u0002(labs|vitals)\u0002(.*)$/);
  if(joined){seenSecs.add(joined[1]);secEntries.push({sec:joined[1],text:joined[2]});continue;}
  if(line==='__OMS_TAB_BREAK__'){sec='general';allergySeen=false;allergyNeg=false;algTail=false;algAfter=false;tabAt.push(secEntries.length);continue;}
  line=line.replace(/^[-*+]\s+/,'').replace(/^\d+[.)]\s+/,'').trim();
  if(!line)continue;
  let m;
  if((m=line.match(/^(?:drug\s+|med(?:ication)?\s+|known\s+)?allerg(?:y|ies)(?:\s*[\/&]\s*(?:intolerances?|reactions?))?\s*[:\-]\s*(.*)$/i))){
   sec='allergy';seenSecs.add('allergy');algTail=false;
   const rest=m[1].trim();
   allergySeen=!!rest&&!/^(?:yes|y|positive)[:.,-]?$/i.test(rest);allergyNeg=ALLERGY_NONE_RE.test(rest);
   if(rest)extractAllergies(rest,allergies);continue;
  }
  if((m=line.match(/^(?:drug\s+|med(?:ication)?\s+|known\s+)?allerg(?:y|ies)(?:\s*[\/&]\s*(?:intolerances?|reactions?))?\s*$/i))){
   sec='allergy';seenSecs.add('allergy');allergySeen=false;allergyNeg=false;algTail=false;continue;
  }
  if((m=line.match(/^(?:discontinued|inactive|stopped|prior|past|former|held|historical|completed)\s+(?:med(?:ication)?s?|drugs?|rx)(?![a-z])\s*[:\-]?\s*(.*)$/i))){
   sec='past';if(m[1].trim())secEntries.push({sec,text:m[1].trim()});continue;
  }
  if((m=line.match(/^(?:active\s+|current\s+|home\s+|outpatient\s+|scheduled\s+|prescribed\s+|taking\s+|high[- ]?risk\s+)*(?:med(?:ication)?\s*list|med(?:ication)?s?|rx)(?![a-z])\s*[:\-]?\s*(.*)$/i))){
   sec='meds';seenSecs.add('meds');if(m[1].trim()&&!/^(?:on\s+file|prior\s+to|(?:sig|instructions|dose|dosage|dispense|refills?|frequency|route|start|end|date)\b\s*)+$/i.test(m[1]))secEntries.push({sec,text:m[1].trim(),medHead:true});continue;
  }
  if((m=line.match(/^(?:family\s+(?:medical\s+)?history|fhx|fh)\s*[:\-]\s*(.*)$/i))){
   sec='fhx';if(m[1].trim())secEntries.push({sec,text:m[1].trim()});continue;
  }
  if((m=line.match(/^(?:family\s+(?:medical\s+)?history|fhx|fh)\s*$/i))){
   sec='fhx';continue;
  }
  if((m=line.match(/^(?:immunizations?|vaccin(?:es?|ations?))\s*(?::\s*(.*)|$)$/i))){
   sec='immun';if(m[1]&&m[1].trim())secEntries.push({sec,text:m[1].trim()});continue;
  }
  if((m=line.match(/^(?:preventive\s+care|health\s+maintenance|preventive\s+screenings?)\s*(?::\s*(.*)|$)$/i))){
   sec='screen';if(m[1]&&m[1].trim())secEntries.push({sec,text:m[1].trim()});continue;
  }
  if((m=line.match(/^(?:pmhx?|past\s+medical\s+(?:history|hx)|medical\s+history|health\s+history|medical\s+conditions?|active\s+problems?|problem\s*list|problems|diagnoses|dx|comorbidities|conditions?|airway|stop[- ]?bang|psh|past\s+surgical\s+history|surgical\s+history|social\s+history|shx?|history|hx)\s*[:\-]\s*(.*)$/i))){
   sec='pmh';seenSecs.add('pmh');if(m[1].trim())secEntries.push({sec,text:m[1].trim()});continue;
  }
  if((m=line.match(/^(?:pmhx?|past\s+medical\s+(?:history|hx)|medical\s+history|health\s+history|problem\s*list|problems|diagnoses|active\s+problems|psh|past\s+surgical\s+history|social\s+history|shx)\s*$/i))){
   sec='pmh';seenSecs.add('pmh');continue;
  }
  if((m=line.match(/^(?:vitals?(?:\s*[\/&]\s*labs?)?|vital\s+signs?)(?![a-z])\s*[:\-]?\s*(.*)$/i))){
   sec='vitals';seenSecs.add('vitals');if(m[1].trim())secEntries.push({sec,text:m[1].trim()});continue;
  }
  if((m=line.match(/^(?:labs?|laboratory|results?)(?![a-z])\s*[:\-]?\s*(.*)$/i))){
   sec='labs';seenSecs.add('labs');if(m[1].trim())secEntries.push({sec,text:m[1].trim()});continue;
  }
  if((m=line.match(/^(?:age(?:\s*\/\s*sex)?|weight)\s*[:\-]\s*(.*)$/i))){
   sec='general';if(m[1].trim())secEntries.push({sec,text:m[1].trim()});continue;
  }
  if((m=line.match(/^(?:plan|planned(?:\s+(?:procedure|surgery))?|procedure|proposed(?:\s+(?:procedure|surgery))?|surgery|today'?s\s+(?:plan|procedure)|anesthesia|urgency)\s*[:\-]\s*(.*)$/i))){
   sec='plan';if(m[1].trim())secEntries.push({sec,text:m[1].trim()});continue;
  }
  if((m=line.match(/^(?:plan|planned\s+(?:procedure|surgery)|procedure|proposed(?:\s+(?:procedure|surgery))?)\s*$/i))){
   sec='plan';continue;
  }
  if(algAfter&&sec==='general'&&(!isDosed(line)||/\b(?:hereditary\s+angioedema|hae)\b/i.test(line))&&!/^no[\u2009\u00a0]/.test(line)){
   const ALG_BRAND_SRC='(?:acetylsalicylic\\s+acid|ecotrin|bayer(?:\\s+aspirin)?|bufferin|oxycontin|percocet|norco|vicodin|ms\\s+contin|dilaudid|nucynta|ultram|tapentadol|methadone)';
   const ALG_BRAND_RE=new RegExp('\\b'+ALG_BRAND_SRC+'\\b','i');
   const ALG_BRAND_G=new RegExp('\\b'+ALG_BRAND_SRC+'\\b','gi');
   const hasAlgMap=s=>ALLERGY_MAP.some(([re])=>re.test(s));
   const isAlgMatch=s=>hasAlgMap(s)||ALG_BRAND_RE.test(s);
   const isBrandDirect=s=>!hasAlgMap(s)&&ALG_BRAND_RE.test(s)&&IMMUN_REACT_RE.test(s)&&!/\bfor\s+/i.test(s)&&!hasClinicalItem(s.replace(ALG_BRAND_G,' ').replace(new RegExp('\\b'+REACT_SRC+'\\b','gi'),' '),false);
   const VAX_MOD_SRC='(?:(?:pfizer|moderna|novavax|janssen|mrna|bivalent|trivalent|quadrivalent|seasonal|live|inactivated|recombinant|high[- ]?dose|pediatric|adult)\\s+){0,2}';
   const VAX_ALLERGY_RE=new RegExp('\\b'+VAX_MOD_SRC+'(?:covid(?:\\s*-\\s*|\\s+)?19|covid|flu|influenza(?:\\s*-\\s*|\\s+)?[ab]?|rsv|pneumonia|pneumococcal|hep(?:atitis)?(?:\\s*-\\s*|\\s*)[ab]|hbv|hav|shingles|zoster|tetanus|tdap|dtap(?:[- ]?hepb[- ]?ipv|[- ]?ipv)?|mmr|hpv|varicella|polio|rabies|meningococcal|yellow\\s+fever|typhoid|mpox)\\s+(?:vaccin(?:e|es|ation|ations)?|immuni[sz](?:ation|ations)|shots?|boosters?)\\b','gi');
   const isVaxOnly=s=>{const t=String(s||'').trim();return !!t&&VAX_ALLERGY_RE.test(t)&&!/[a-z]{2}/i.test(t.replace(VAX_ALLERGY_RE,' '));};
   const strip=s=>{let t=ALLERGY_MAP.reduce((u,[re])=>u.replace(new RegExp(re.source,'gi'),' '),s).replace(new RegExp('\\b'+REACT_SRC+'\\b','gi'),' ').replace(VAX_ALLERGY_RE,' ').replace(VACCINE_PHRASE_RE,' ');return (hasAlgMap(s)||isBrandDirect(s))?t.replace(ALG_BRAND_G,' '):t;};
   const HAE_TX_SRC='(?:firazyr|icatibant|berinert|cinryze|haegarda|ruconest|takhzyro|lanadelumab|berotralstat|orladeyo|ecallantide|kalbitor|c1[- ]?(?:esterase\\s+inhibitor|inhibitor|inh))';
   const HAE_TX_RE=new RegExp('\\b'+HAE_TX_SRC+'\\b','i');
   const HAE_EVENT_RE=/\b(?:intubat\w*|attacks?|flares?|episodes?|laryngeal|hospitali[sz]\w*|er\s+visits?|ed\s+visits?)\b/i;
   const HAE_WORD_SRC='(?!and\\b|but\\b|on\\b|takes?\\b|has\\b|have\\b|warfarin\\b|eliquis\\b|plavix\\b|aspirin\\b|asthma\\b|copd\\b|hemophilia\\b|esrd\\b|cirrhosis\\b|birth\\b|onset\\b|presentation\\b)[a-z][a-z0-9-]*';
   const HAE_C_TEST_SRC='c[14](?:[- ]?(?:esterase\\s+inhibitor|inhibitor|inh|q))?(?:\\s+levels?)?';
   const HAE_BY_TEST_SRC='(?:by|at|per)\\s+(?:dr\\.?\\s+)?(?:'+HAE_C_TEST_SRC+'(?:(?:\\s*(?:,|\\/|&)\\s*|\\s+and\\s+)'+HAE_C_TEST_SRC+')*|'+HAE_WORD_SRC+'(?:\\s+'+HAE_WORD_SRC+'){0,2})(?:\\s+(?:in\\s+)?\\d{4})?';
   const HAE_TAIL_QUAL_SRC='(?:\\s+(?:'+HAE_BY_TEST_SRC+'|in\\s+(?:\\d{4}|the\\s+past)|last\\s+(?:year|month|week)|(?:\\d+\\s+)?years?\\s+ago|(?:given|with)\\s+(?:normal|neg(?:ative)?)\\s+(?:'+HAE_C_TEST_SRC+'(?:(?:\\s*(?:,|\\/|&)\\s*|\\s+and\\s+)'+HAE_C_TEST_SRC+')*|labs?|workup|testing|levels?|panel)|on\\s+(?:(?:repeat|initial|first|subsequent|follow[- ]?up|recent|prior|outside)\\s+)?(?:workup|labs?|testing|tests?|panel|exam|repeat)|previously|today|to\\s+date|x\\d+)|\\s*\\(\\s*(?:(?:normal|neg(?:ative)?|nl|wnl)\\s+(?:c[14]\\w*(?:\\s+inhibitor)?|labs?|workup|levels?)|(?:c[14]\\w*(?:\\s+inhibitor)?|labs?|workup|levels?)\\s+(?:normal|neg(?:ative)?|nl|wnl))\\s*\\)|\\s+(?:\\d{1,2}\\/)?\\d{4})';
   const HAE_STRICT_QUAL_SRC='(?:\\s+(?:by\\s+(?:allergist|immunologist|heme|hematologist|labs?|testing|workup|panel|eval(?:uation)?|c1\\w*|c4\\w*)|in\\s+\\d{4}|on\\s+(?:workup|labs?|testing|panel|exam)|per\\s+(?:patient|pt|records?|chart|allergist|heme|md)|to\\s+date|x\\d+)|\\s+\\d{4})';
   const HAE_DX_END_LOOK_SRC='(?=$|[,;).\\]]|\\s+[-–—]|\\s+(?:and|but)\\b|\\s+on\\s+(?!danazol\\b|prophylaxis\\b|treatment\\b|therapy\\b|meds?\\b|medication\\b|c1\\b|berinert\\b|takhzyro\\b|icatibant\\b|cinryze\\b|haegarda\\b|orladeyo\\b|lanadelumab\\b|ruconest\\b|kalbitor\\b|firazyr\\b))';
   const HAE_STRICT_END_LOOK_SRC='(?=$|[,;).\\]]|\\s+[-–—]|\\s+(?:and|but)\\b)';
   const HAE_DX_VERB_SRC='(?:ruled\\s+out|excluded|unlikely|negative|neg\\b|(?:(?:has|was|were)\\s+)?(?:not\\s+(?:(?:yet|been)\\s+)*|never\\s+(?:been\\s+)?)(?:present|confirmed|likely|supported|found|detected|diagnosed)|neither\\s+(?:confirmed|diagnosed|found|detected)\\s+nor\\s+(?:confirmed|diagnosed|found|detected))';
   const HAE_CONFIRM_RE=/\b(?:confirmed|diagnosed|detected|found|established|positive|proven|(?:low|decreased|deficient|reduced|abnormal)\s+c[14]\w*)\b/gi;
   const hasLaterHaeConfirm=s=>{
    const str=String(s||'');HAE_CONFIRM_RE.lastIndex=0;let m;
    while((m=HAE_CONFIRM_RE.exec(str))){
     const pre=str.slice(0,m.index),post=str.slice(m.index+m[0].length);
     const clausePre=pre.split(/[;,]/).pop().replace(/\b(?:hereditary\s+angioedema|hae|c[14]\w*(?:\s+inhibitor)?|labs?|workup|panel|tests?|testing|repeat|initial|first|later|then|now|was|were|is|has|been|by|on|in|at|but|and|still|again|subsequently|ultimately|eventually|finally|re-?)\b/gi,' ').trim();
     if(clausePre&&hasClinicalItem(clausePre,false))continue;
     if(!/\b(?:not|never|no|without|un|neither|nor|ruled\s+out|unlikely|no\s+longer)\s+(?:(?:yet|been|previously)\s+)*$/i.test(pre)&&!/^\s*(?:negative|neg\b|absent|false|no\b|none\b)/i.test(post)&&!/^\s+(?:for|with)\s+(?!hae\b|hereditary\s+angioedema\b|c1\b|it\b|this\b)[a-z]/i.test(post)&&!/^\s+(?:allerg(?:y|ic)|asthma|copd|diabetes|hemophilia|esrd|cirrhosis|latex|penicillin|sulfa|aspirin|peanut|shellfish|skin|patch|prick|ige|strep|flu|covid|hiv|hbv|hcv)\b/i.test(post))return true;
    }
    return false;
   };
   const HAE_DX_NEG_RE=new RegExp('^\\s*(?:(?:workup|panel|tests?|testing|labs?|eval(?:uation)?|screen(?:ing)?|levels?)\\s*)*(?:(?:\\??\\s*[:=\\-–—]|\\?)\\s*|(?:is\\s+|was\\s+|were\\s+)?)?(?:'+HAE_DX_VERB_SRC+HAE_TAIL_QUAL_SRC+'?'+HAE_DX_END_LOOK_SRC+'|unremarkable(?:\\s+(?:labs?|workup|panel|tests?|testing|results?|eval(?:uation)?|screen(?:ing)?))?'+HAE_STRICT_QUAL_SRC+'?'+HAE_STRICT_END_LOOK_SRC+'|not\\s+seen(?:\\s+(?:on\\s+(?:workup|labs?|testing|panel|exam)|to\\s+date))?'+HAE_STRICT_END_LOOK_SRC+')','i');
   const HAE_NEG_PRE_RE=/\b(?:no|not|without|non[- ]?|denies|denied|rule[ds]?\s+out|r\/o|excluded|negative\s+for|unlikely)\s+(?:(?:known|prior|past|previous|hx\s+of|history\s+of)\s+)?$/i;
   const makeHaePostRe=allowFam=>new RegExp('^\\s*(?:(?:workup|panel|tests?|testing|labs?|eval(?:uation)?|screen(?:ing)?|levels?)\\s*)*(?:(?:\\??\\s*[:=\\-–—]|\\?)\\s*|(?:is\\s+|was\\s+|were\\s+)?)?(?:'+HAE_DX_VERB_SRC+HAE_TAIL_QUAL_SRC+'?'+HAE_DX_END_LOOK_SRC+'|(?:absent|denied)'+HAE_STRICT_QUAL_SRC+'?'+HAE_STRICT_END_LOOK_SRC+'|(?:unremarkable|normal)(?:\\s+(?:labs?|workup|panel|tests?|testing|results?|eval(?:uation)?|screen(?:ing)?))?'+HAE_STRICT_QUAL_SRC+'?'+HAE_STRICT_END_LOOK_SRC+'|not\\s+seen(?:\\s+(?:on\\s+(?:workup|labs?|testing|panel|exam)|to\\s+date))?'+HAE_STRICT_END_LOOK_SRC+'|no\\s+(?:(?:'+(allowFam?'(?:personal\\s+or\\s+)?(?:family\\s+)?':'(?:personal\\s+)?')+'(?:history|hx))|evidence|signs?)(?:\\s+of\\s+(?:hereditary\\s+angioedema|hae|disease|it|this'+(allowFam?'|angioedema':'')+'))?'+HAE_STRICT_QUAL_SRC+'?'+HAE_STRICT_END_LOOK_SRC+'|(?:no|none|false|denies|never)'+HAE_STRICT_END_LOOK_SRC+')','i');
   const HAE_NEG_POST_STRICT=makeHaePostRe(false);
   const HAE_NEG_POST_PAREN=makeHaePostRe(true);
   const hasPosHae=(s,allowFam=false)=>{
    const str=String(s||''),re=/\b(?:hereditary\s+angioedema|hae)\b/gi;
    let m;
    while((m=re.exec(str))){
     const rawPre=str.slice(0,m.index),inParen=/\(\s*$/.test(rawPre);
     const pre=rawPre.replace(/\(\s*$/,''),post=str.slice(m.index+m[0].length);
     if(hasLaterHaeConfirm(post))return true;
     if(HAE_NEG_PRE_RE.test(pre)||HAE_DX_NEG_RE.test(post))continue;
     if(HAE_EVENT_RE.test(post.split(/[;]/)[0]))return true;
     if(!(allowFam||inParen?HAE_NEG_POST_PAREN:HAE_NEG_POST_STRICT).test(post))return true;
    }
    return false;
   };
   const hasPosHaeTx=s=>{
    const str=String(s||'');
    if(!HAE_TX_RE.test(str))return false;
    if(new RegExp('\\b(?:no|not|without|denies|denied|stopped|discontinued|held)\\s+(?:taking\\s+|on\\s+)?'+HAE_TX_SRC+'\\b','i').test(str))return false;
    const txOnly=str.replace(/\b(?:(?:by|per|given|with|normal|neg(?:ative)?|ruled\s+out|excluded|unlikely|labs?|levels?|assay|test(?:ing)?)\s+|c4\s*(?:[,\/&]\s*|\band\s+))(?:(?:normal|neg(?:ative)?)\s+)?c1[- ]?(?:esterase\s+inhibitor|inhibitor|inh)\b/gi,' ').replace(/\bc1[- ]?(?:esterase\s+inhibitor|inhibitor|inh)\s+(?:normal|neg(?:ative)?|nl|wnl|unremarkable)\b/gi,' ');
    return HAE_TX_RE.test(txOnly);
   };
   const stripNegHaeSpans=(s,allowPreAll=true)=>{
    const str=String(s||''),re=/\b(?:hereditary\s+angioedema|hae)\b/gi;
    const cuts=[];let m;
    while((m=re.exec(str))){
     const pre=str.slice(0,m.index),post=str.slice(m.index+m[0].length);
     const preM=pre.match(HAE_NEG_PRE_RE);
     const postM=post.match(HAE_NEG_POST_STRICT);
     if(preM){
      if(!allowPreAll&&!/^\s*(?:$|[-–—]\s+|\.\s+|\bbut\b)/i.test(post))continue;
      cuts.push([m.index-preM[0].length,m.index+m[0].length]);
     }else if(postM){
      cuts.push([m.index,m.index+m[0].length+postM[0].length]);
     }
    }
    if(!cuts.length)return str;
    let out='',pos=0;
    for(const [a,b] of cuts){if(a>=pos){out+=str.slice(pos,a)+' ';pos=b;}}
    return (out+str.slice(pos)).replace(/^\s*(?:[,;.\-–—]+|\b(?:and|but)\b)\s*/i,' ').replace(/\s+/g,' ').trim();
   };
   const stripNegHae=(s,keepInnerClin=false)=>stripNegHaeSpans(String(s||'').replace(/\(([^()]*)\)/g,(m,inner)=>{
    if(!/\b(?:hereditary\s+angioedema|hae)\b/i.test(inner)||hasPosHae(inner,true)||hasPosHaeTx(inner))return m;
    if(!keepInnerClin)return ' ';
    const kept=inner.split(/\s*[;,]\s*|\s+\bbut\b\s+/i).filter(seg=>!(/\b(?:hereditary\s+angioedema|hae)\b/i.test(seg)&&!hasPosHae(seg,true)&&!hasPosHaeTx(seg))&&hasClinicalItem(seg,false));
    return kept.length?' '+kept.join('; ')+' ':' ';
   }),true);
   const USE_SUBJ_SRC='(?:(?:the\\s+)?(?:pt\\.?|patient|he|she|they)\\s+)?(?:(?:is|are|was|still|also|currently|now|instead|no\\s+longer|not|never|stopped|discontinued|held|quit|avoid(?:s|ing)?)\\s+)*';
   const ON_MOD_RE=/^(?:(?:\d+(?:\.\d+)?\s*(?:mg|mcg|[µu]g|gm?|units?|iu)\s+|(?:daily|chronic|low[- ]?dose|baby|oral|po|iv|prn|regular|current|currently|alternate|alternative|home|long[- ]?term|a|an)\s+))+/i;
   const isOnDrug=s=>{
    const m=String(s||'').trim().match(new RegExp('^'+USE_SUBJ_SRC+'on\\s+(.+)$','i'));
    if(!m)return false;
    const rest=m[1].trim().replace(ON_MOD_RE,'').trim();
    const w=(rest.match(/^[a-z][a-z0-9\/-]*/i)||[''])[0];
    return !!w&&(aiDrugWord(w)||isAlgMatch(w)||/\b(?:blood\s+thinner|anticoagulant|antiplatelet|steroid|opioid|nsaid|insulin|oxygen|o2)\b/i.test(rest));
   };
   const isSchedDrug=s=>{
    const t=String(s||'').trim().replace(new RegExp('^'+USE_SUBJ_SRC,'i'),'').trim();
    const m1=t.match(/^(?:daily|chronic|prn|low[- ]?dose|baby)\s+([a-z][a-z0-9\/-]*)/i);
    if(m1&&(aiDrugWord(m1[1])||isAlgMatch(m1[1])))return true;
    const m2=t.match(/^([a-z][a-z0-9\/-]*)\s+(?:\d+(?:\.\d+)?\s*(?:mg|mcg|[µu]g|gm?|units?|iu)\b|(?:daily|chronic|prn|qd|bid|tid|qid|qhs|nightly|weekly|as\s+needed)\b)/i);
    return !!(m2&&(aiDrugWord(m2[1])||isAlgMatch(m2[1])));
   };
   const isUseTail=s=>{
    const t=String(s||'').trim();
    if(!t)return false;
    if(new RegExp('^'+USE_SUBJ_SRC+'(?:takes?|taking|uses|using|tolerates?)\\b','i').test(t))return true;
    if(/^(?:(?:the\s+)?(?:pt\.?|patient|he|she|they)\s+)?(?:stopped|discontinued|held|quit|(?:now\s+)?(?:switched|changed)\s+to)\s+\S/i.test(t))return true;
    return isOnDrug(t)||isSchedDrug(t);
   };
   const REACT_FIRST_RE=/^(?:(?:severe|mild|moderate|acute|facial|lip|lips|tongue|throat|mouth|oral|eye|eyelid|periorbital|skin|diffuse|generalized|widespread|localized|itchy|red|allergic|delayed|immediate)\s+){0,2}(?:hives|rash|itching|pruritus|urticaria|swelling|angioedema|anaphylaxis|anaphylactic(?:\s+(?:shock|reaction))?|flushing|bronchospasm|wheezing)\s+(?:(?:(?:of|in|on|over|around|all)\s+(?:the\s+|her\s+|his\s+)?[a-z]+\s+){0,2})(?:(?:after|when|whenever|while|upon|during|if|because|since|as|every\s+time|each\s+time)\s+(?:(?:the\s+)?(?:pt\.?|patient|he|she|they)\s+)?(?:takes?\s+|taking\s+|uses?\s+|using\s+|receives?\s+|receiving\s+|gets?\s+|getting\s+|is\s+on\s+|on\s+|first\s+|one\s+)?|(?:taking|using|receiving|getting|on|from|with|to|due\s+to)\s+)(.+)$/i;
   const reactFirstAlg=s=>{
    if(hasPosHae(s))return false;
    const m=String(s||'').trim().match(REACT_FIRST_RE);
    return !!(m&&isAlgMatch(m[1]));
   };
   const ACT_DRUG_SRC='(?:aspirin|asa|codeine|morphine|oxycodone|hydrocodone|hydromorphone|tramadol|fentanyl|opioid|ibuprofen|naproxen|meloxicam|celecoxib|ketorolac|diclofenac|nsaid|'+ALG_BRAND_SRC+')s?';
   const ACT_DRUG_RE=new RegExp('\\b'+ACT_DRUG_SRC+'\\b','i');
   const ACT_VERB_DRUG_RE=new RegExp('\\b(?:takes?|taking|on|uses|using|chronic|daily|prn)\\s+(?:(?!from\\b|with\\b|after\\b|to\\b|due\\b|when\\b|while\\b)\\w+\\s+){0,2}'+ACT_DRUG_SRC+'\\b','i');
   const ACT_DRUG_SCHED_RE=new RegExp('\\b'+ACT_DRUG_SRC+'\\)?\\s*(?:\\(\\s*(?:(?:\\d+(?:\\.\\d+)?(?:\\s*\\/\\s*\\d+(?:\\.\\d+)?)?\\s*(?:(?:mg|mcg|g|units?)\\s+)?)|(?:currently\\s+)?(?:takes?|taking|uses|using|on)\\s+)*(?:daily|chronic|prn|bid|tid|qid|qhs|nightly|weekly|as\\s+needed)\\s*\\)|(?:[-–—:]\\s*|\\s+)(?:(?:\\d+(?:\\.\\d+)?(?:\\s*\\/\\s*\\d+(?:\\.\\d+)?)?\\s*(?:(?:mg|mcg|g|units?)\\s+)?)|(?:currently\\s+)?(?:takes?|taking|uses|using|on)\\s+)*(?:daily|chronic|prn|bid|tid|qid|qhs|nightly|weekly|as\\s+needed|use\\s+disorder|dependence)\\b|(?:[-–—:]\\s*|\\(\\s*)(?:currently\\s+)?(?:takes?|taking|uses|using)\\b)','i');
   const activeUse=p=>{
    if(!ACT_DRUG_RE.test(p)||reactFirstAlg(p))return false;
    if(/^(?:no|not|never|denies|denied|without|no\s+longer)\b/i.test(p))return true;
    if(/^(?:stopped|discontinued|held)\b/i.test(p))return !(REACT_IN_RE.test(p)||ANAPH_RE.test(p))||(FOR_REACT_RE.test(p)&&!IMMUN_REACT_RE.test(p)&&!(hasAlgMap(p)&&/\bwheez(?:e|ing)\b/i.test(p)));
    if(ACT_VERB_DRUG_RE.test(p)||ACT_DRUG_SCHED_RE.test(p))return true;
    if(new RegExp('\\b(?:aspirin|asa|codeine|morphine|oxycodone|hydrocodone|hydromorphone|tramadol|fentanyl|opioid|'+ALG_BRAND_SRC+')\\b','i').test(p)){
     return !(REACT_IN_RE.test(p)||ANAPH_RE.test(p));
    }
    return false;
   };
   const isExplicitUse=s=>isUseTail(s)||ACT_VERB_DRUG_RE.test(s)||ACT_DRUG_SCHED_RE.test(s);
   const REACT_MOD_SRC='(?:mild|moderate|severe|high|low|critical|acute|delayed|immediate|true|allergic|bad|terrible|horrible|major|minor|slight|strong|childhood|pediatric|remote|prior|past|full[- ]?body|face|facial|lip|lips|tongue|throat|mouth|oral|eye|eyelid|periorbital|skin|diffuse|generalized|widespread|localized|itchy|red|body|systemic|and|or)';
   const REACT_MOD_G=new RegExp('\\b'+REACT_MOD_SRC+'\\b','gi');
   const REACT_QUAL_G=/\b(?:as\s+a\s+(?:child|kid|baby|teen|teenager)|in\s+(?:childhood|\d{4})|\d+\s*(?:yrs?|years?|mos?|months?)\s+ago|remote(?:ly)?|years?\s+ago|previously|before|once|twice|x\d|(?:with\s+)?(?:er|ed)\s+visit(?:\s+\d{4})?|all\s+over(?:\s+(?:the\s+)?body)?|everywhere|head\s+to\s+toe|(?:on|of|in|over|around|all\s+over)\s+(?:the\s+|her\s+|his\s+|both\s+)?(?:face|facial|lips?|mouth|oral|tongue|throat|neck|eyes?|eyelids?|skin|arms?|legs?|hands?|feet|chest|back|trunk|torso|abdomen|body))\b/gi;
   const isBareReact=x=>!isAlgMatch(x)&&IMMUN_REACT_RE.test(x)&&!/[a-z]{2}/i.test(strip(x).replace(REACT_QUAL_G,' ').replace(REACT_MOD_G,' '));
   const isKnownFoodMatAlg=b=>{
    const t=String(b||'').trim();
    if(!t||/^(?:no|not|denies|denied|without|negative|never|tolerates?)\b/i.test(t)||REACT_IN_RE.test(t)||ANAPH_RE.test(t)||ALLERGY_META_RE.test(t)||/[:;!?]/.test(t))return false;
    if(/^alpha[- ]?gal$/i.test(t))return true;
    if(/^(?:vit(?:amin)?\.?\s+)?(?:b\d{1,2}|d\d?|k\d?|a|c|e)$/i.test(t))return true;
    if(/\d/.test(t))return false;
    const ws=t.split(/\s+/);
    if(ws.length>4||!ws.every(w=>AI_ALLERGY.has(w.toLowerCase())||/^(?:stings?|wasps?|bees?|bites?|and|or)$/i.test(w)))return false;
    return !ws.every(w=>/^(?:no|not|and|or|to|with|of|the|in|as|a|only|all|from|known|drug|drugs|med|meds|medication|medications|food|foods|product|products|reaction|reactions|allergy|allergies|allergic|severe|moderate|mild|unknown|unspecified|childhood|remote|type|containing)$/i.test(w));
   };
   const isKnownNonMapAlg=b=>{
    const t=String(b||'').trim();
    if(isKnownFoodMatAlg(t))return true;
    if(!t||REACT_IN_RE.test(t)||ANAPH_RE.test(t)||ALLERGY_META_RE.test(t)||/[:;!?]|\d/.test(t))return false;
    const ws=t.split(/\s+/);
    if(ws.length<=2&&ws.every(w=>aiDrugWord(w))&&!hasClinicalItem(t,false))return true;
    return false;
   };
   const isReact=s=>{
    const sNoNegHae=stripNegHae(s);
    if((FOR_REACT_RE.test(sNoNegHae)&&!(/^(?:stopped|discontinued|held)\b/i.test(s)&&(IMMUN_REACT_RE.test(s)||(hasAlgMap(s)&&/\bwheez(?:e|ing)\b/i.test(s)))))||/^(?:no|not|denies|denied|without|negative|never|tolerates?)\b/i.test(s)||hasPosHae(s))return false;
    if(/[:\-(\s]\s*(?:no|not|denies|denied|without|negative\s+for)\s+/i.test(s)&&!hasUnnegAnaph(s)&&!REACT_IN_RE.test(s.replace(/[:\-(\s]\s*(?:no|not|denies|denied|without|negative\s+for)\s+.*$/i,' ')))return false;
    if(hasAlgMap(s)&&(REACT_IN_RE.test(s)||ANAPH_RE.test(s)))return true;
    if(isBrandDirect(s))return true;
    const left=s.replace(/\([^)]*\)/g,' ').replace(new RegExp('(?:\\s*:\\s*|(?:\\s+[-–—]|[-–—]\\s+)(?!\\s*(?:19\\b|[ab]\\s+(?:vaccin|shot|booster|immun)))|[-–—](?=(?:'+REACT_MOD_SRC+'\\s+){0,3}'+REACT_SRC+'\\b)).*$','i'),'').trim();
    if(!left||REACT_IN_RE.test(left)||ANAPH_RE.test(left))return false;
    if(HAE_TX_RE.test(left)&&!/[a-z]{2}/i.test(left.replace(HAE_TX_RE,' '))&&IMMUN_REACT_RE.test(s)&&(/[:\-–—]/.test(s)||/\([^)]*\)/.test(s)))return true;
    return IMMUN_REACT_RE.test(s)&&(/[:\-–—]/.test(s)||/\([^)]*\)/.test(s))&&!hasClinicalItem(left.replace(VAX_ALLERGY_RE,' ').replace(VACCINE_PHRASE_RE,' ').replace(/\balpha[- ]?gal\b/gi,' '),false);
   };
   const isAdverseDrugPair=s=>{
    const str=String(s||'').trim();
    if(!str||/\d/.test(str)||isExplicitUse(str)||/^(?:no|not|denies|denied|without|negative|never|tolerates?|stopped|discontinued|held)\b/i.test(str)||/\bfor\b/i.test(str)||hasPosHae(str))return false;
    const pm=str.match(/^([^()\-–—:]+?)\s*(?:\(([^()]+)\)|[-–—:]\s*([^,;()\n]+))$/);
    if(!pm)return false;
    const drug=pm[1].trim(),rx=(pm[2]||pm[3]||'').trim();
    if(!drug||!rx)return false;
    if(/^(?:aspirin|asa|nsaid|nsaids|ibuprofen|naproxen|ketorolac|meloxicam|celecoxib|diclofenac)$/i.test(drug)&&/^(?:asthma|asthma\s+exacerbation|bronchospasm|wheezing|renal\s+failure|kidney\s+failure|aki|nephrotoxicity|gi\s+bleed|ulcer|gastritis)$/i.test(rx))return true;
    if(/^(?:heparin|enoxaparin|lovenox|lmwh)$/i.test(drug)&&/^(?:hit|heparin[- ]?induced\s+thrombocytopenia|thrombocytopenia)$/i.test(rx))return true;
    if(/^vancomycin$/i.test(drug)&&/^red\s+man\s+syndrome$/i.test(rx))return true;
    if(/^(?:penicillin|amoxicillin|ampicillin|cephalosporin|cephalexin|cefepime|imipenem|meropenem|ciprofloxacin|levofloxacin)$/i.test(drug)&&/^seizures?$/i.test(rx))return true;
    if(/^(?:statins?|atorvastatin|simvastatin|rosuvastatin|pravastatin|lovastatin|pitavastatin|fluvastatin)$/i.test(drug)&&/^(?:myopathy|rhabdomyolysis)$/i.test(rx))return true;
    if(/^(?:lisinopril|enalapril|ramipril|benazepril|captopril|fosinopril|quinapril|perindopril|trandolapril|moexipril)$/i.test(drug)&&/^cough$/i.test(rx))return true;
    return false;
   };
   const isKnownReact=s=>{
    if(!isReact(s))return false;
    if(hasAlgMap(s)||isBrandDirect(s)||VAX_ALLERGY_RE.test(s))return true;
    const left=s.replace(/\([^)]*\)/g,' ').replace(new RegExp('(?:\\s*:\\s*|(?:\\s+[-–—]|[-–—]\\s+)(?!\\s*(?:19\\b|[ab]\\s+(?:vaccin|shot|booster|immun)))|[-–—](?=(?:'+REACT_MOD_SRC+'\\s+){0,3}'+REACT_SRC+'\\b)).*$','i'),'').trim();
    return isKnownNonMapAlg(left)||/\balpha[- ]?gal\b/i.test(left)||HAE_TX_RE.test(left);
   };
   const splitTop=(s,re,splitDot=false)=>{
    const out=[];let cur='',d=0;
    for(let i=0;i<s.length;i++){
     const ch=s[i];
     if(ch==='('){d++;cur+=ch;}
     else if(ch===')'){if(d>0)d--;cur+=ch;}
     else if(d===0){
      if(splitDot&&ch==='.'&&/^\.\s+[A-Za-z]/.test(s.slice(i))&&!/\b(?:pt|dr|mr|mrs|ms|vs|approx|no|st|etc|vit)$/i.test(cur.trim())){
       const curT=cur.trim(),afterDot=s.slice(i+1).trim();
       const isCont=ALLERGY_FIELD_RE.test(afterDot)||REACT_ONLY_RE.test(afterDot)||/^(?:b\.i\.d|t\.i\.d|q\.i\.d|q\.d|p\.o|p\.r\.n|q\.h\.s|i\.v|i\.m|s\.c|s\.q)\b/i.test(afterDot)||/^(?:symptoms?|rxn|reaction|severity|status|caused|causes|causing|gave|gives|developed|led\s+to|resulted\s+in|triggered)\b/i.test(afterDot);
       const afterFirst=afterDot.split(/\.\s+|;/)[0].trim();
       const afterKnown=!isCont&&isKnownReact(afterFirst);
       const curHasReact=REACT_IN_RE.test(curT)||ANAPH_RE.test(curT);
       const curIsAlgLead=/\ballerg(?:y|ies|ic)\s+to\b/i.test(curT);
       const curAbbrev=/\b(?:p\.o|b\.i\.d|t\.i\.d|q\.i\.d|q\.d)$/i.test(curT);
       const curStandalone=!curAbbrev&&(curHasReact||curIsAlgLead||isExplicitUse(curT)||hasPosHae(curT)||/^(?:no|not|denies|denied|without|negative|never|tolerates?|stopped|discontinued|held)\b/i.test(curT)||hasClinicalItem(strip(curT),false));
       if(afterKnown||(curStandalone&&!isCont&&(isReact(afterFirst)||((curHasReact||curIsAlgLead)&&(isUseTail(afterFirst)||hasClinicalItem(afterFirst,false)))))){
        if(curT)out.push(curT);cur='';continue;
       }
      }
      const m=s.slice(i).match(re);
      if(m){if(cur.trim())out.push(cur.trim());cur='';i+=m[0].length-1;continue;}
      cur+=ch;
     }else cur+=ch;
    }
    if(cur.trim())out.push(cur.trim());
    return out;
   };
   const splitDashUse=s=>{
    let d=0;
    for(let i=0;i<s.length;i++){
     const ch=s[i];
     if(ch==='(')d++;
     else if(ch===')'){if(d>0)d--;}
     else if(d===0){
      const m=s.slice(i).match(/^(?:\s+[-–—]\s*|\s*[-–—]\s+|\s*:\s+)/);
      if(m){
       const L=s.slice(0,i).trim(),R=s.slice(i+m[0].length).trim();
       if((REACT_IN_RE.test(L)||ANAPH_RE.test(L)||/\ballerg(?:y|ies|ic)\s+to\b/i.test(L))&&!hasPosHae(L)&&isUseTail(R))return [L,R];
      }
     }
    }
    return null;
   };
   const splitTail=chunk=>{
    const out=[];let cur=chunk.trim();
    const pm=cur.match(/^(.+?)\s*\(([^()]+)\)\s*$/);
    if(pm){
     const inner=pm[2].trim();
     if((REACT_IN_RE.test(pm[1])||ANAPH_RE.test(pm[1]))&&!hasPosHae(pm[1])&&(isUseTail(inner)||hasPosHae(inner,true)||hasPosHaeTx(inner))){
      const innerParts=hasPosHae(inner,true)||hasPosHaeTx(inner)||/^(?:no|not|never|denies|denied|without|stopped|discontinued|held|no\s+longer)\b/i.test(inner)?[inner]:splitTop(inner,/^[,;+]/);
      out.unshift(...innerParts);cur=pm[1].trim();
     }else if(!REACT_IN_RE.test(pm[1])&&!ANAPH_RE.test(pm[1])&&(REACT_IN_RE.test(inner)||ANAPH_RE.test(inner))){
      const ips=splitTop(inner,/^[,;+]/).flatMap(x=>splitDashUse(x)||[x]);
      const ui=ips.findIndex(isUseTail);
      if(ui>0){
       out.unshift(...ips.slice(ui));
       cur=`${pm[1].trim()} (${ips.slice(0,ui).join(', ')})`;
      }
     }
    }
    const ds=splitDashUse(cur);
    if(ds)return [ds[0],ds[1],...out];
    const spm=cur.match(/^(.+?\([^()]+\))\s+(.+)$/);
    if(spm&&(REACT_IN_RE.test(spm[1])||ANAPH_RE.test(spm[1]))&&!hasPosHae(spm[1])&&isUseTail(spm[2])){
     return [spm[1].trim(),spm[2].trim(),...out];
    }
    const vbm=cur.match(new RegExp('^(.+?)\\s+('+USE_SUBJ_SRC+'(?:takes?|taking|uses|using|tolerates?)\\s+.+)$','i'));
    if(vbm&&isReact(vbm[1])&&!/\b(?:after|when|whenever|while|upon|during|before|since|from|with|without|on|of|by|for|to|if|because|as|every\s+time|each\s+time)\s*$/i.test(vbm[1])){
     return [vbm[1].trim(),vbm[2].trim(),...out];
    }
    return [cur,...out];
   };
   const pipeM=line.match(ALLERGY_PIPE_ROW_RE);
   const isWholePipe=!!pipeM&&!/^(?:no|not|denies|denied|without|negative|never|tolerates?)\b/i.test(line)&&!FOR_REACT_RE.test(line)&&!activeUse(line)&&!hasPosHae(line)&&!(!IMMUN_REACT_RE.test(pipeM[2])&&/\bfor\s+/i.test(pipeM[1])&&hasClinicalItem(pipeM[1],false))&&!hasClinicalItem(strip(line).replace(/\balpha[- ]?gal\b/gi,' '),false)&&!(!hasAlgMap(pipeM[1])&&ALG_BRAND_RE.test(pipeM[1])&&!IMMUN_REACT_RE.test(pipeM[2]))&&!(/[:\-(\s]\s*(?:no|not|denies|denied|without|negative\s+for)\s+/i.test(line)&&!hasUnnegAnaph(line));
   const isBareAlg=(s,allowStop=false)=>{
    let b=String(s||'').trim();
    if(allowStop)b=b.replace(/^(?:stopped|discontinued|held)(?:\s+(?:taking|using))?\s+/i,'').replace(/^(?:both|all)\s+/i,'').trim();
    else if(/^(?:stopped|discontinued|held)\b/i.test(b))return false;
    if(!b||REACT_IN_RE.test(b)||ANAPH_RE.test(b)||isExplicitUse(b)||/^(?:no|not|denies|denied|without|negative|never|tolerates?|takes?|taking|uses|using|on|has|have)\b/i.test(b))return false;
    if(isVaxOnly(b))return true;
    if(HAE_TX_RE.test(b)&&!/[a-z]{2}/i.test(b.replace(HAE_TX_RE,' ')))return true;
    if(hasAlgMap(b)&&!/[a-z]{2}/i.test(strip(b).replace(/\b(?:and|allergy|allergic|allergies)\b/gi,' ')))return true;
    return isKnownNonMapAlg(b);
   };
   const isBarePurePart=s=>!/^(?:no|not|denies|denied|without|negative|never|tolerates?|stopped|discontinued|held)\b/i.test(s)&&!FOR_REACT_RE.test(s)&&hasAlgMap(s)&&!/[a-z]{2}/i.test(strip(s).replace(/\b(?:allergy|allergic|allergies|drugs?|products?|antibiotics?|class)\b/gi,' '))&&!/\b(?:aspirin|asa|ibuprofen|naproxen|meloxicam|celecoxib|ketorolac|diclofenac|codeine|morphine|oxycodone|hydrocodone|hydromorphone|tramadol|fentanyl|opioid)\b/i.test(s);
   if(isWholePipe){
    const cleanedLine=stripNegHae(line);
    const rem=strip(stripNegHae(line,true));
    extractAllergies(cleanedLine,allergies);
    if(hasClinicalItem(rem,false))secEntries.push({sec,text:rem});
    continue;
   }
   const INTOL_LEAD_RE=/^(?:(?:(?:the\s+)?(?:pt\.?|patient|he|she|they)\s+)?(?:(?:does\s+not|doesn'?t|did\s+not|didn'?t|do\s+not|don'?t|can\s*not|can'?t|could\s+not|couldn'?t|unable\s+to|not\s+able\s+to|never|not\s+to)\s+(?:tolerate[ds]?|take|use|give|administer|prescribe)|not\s+tolerating|tolerates?\s+no|never\s+again(?:\s+(?:take|use|give))?)|(?:intolerant|intolerance)\s+to)\s+/i;
   const INTOL_ADV_RE=/\b(?:bleed(?:ing)?|bruis(?:ing|e)|ulcer|gi\s+bleed|cough|myopathy|pain)\b/i;
   const NO_ALG_EXC_RE=/^(?:(?:(?:the\s+)?(?:pt\.?|patient|he|she|they)\s+)?(?:(?:has|have|had)\s+)?)?(?:(?:no|denies|denied|without|negative\s+for)(?:\s+(?:any|all|known|other|drug|medication|med|food)(?:(?:\s*(?:,|\/|\band\b|\bor\b)\s*|\s+)(?:any|all|known|other|drug|medication|med|food))*)?\s+allerg(?:y|ies)|nkda|nka)(?:,\s*|\s+)(except(?:\s+for)?|other\s+than|but(?:\s+for)?)\s+(.+)$/i;
   const isClinClause=s=>/^(?:(?:also|currently|now|still)\s+)?(?:takes?|taking|uses|using|on|is\s+on|was\s+on|has|have|had|receiv(?:es?|ing)|started|prescribed|history|hx|s\/p|active|diagnosed|reports?|endorses?|admits?|states?|denies|no|not)\b/i.test(s)||/\b\d+(?:\.\d+)?\s*(?:mg|mcg|[µu]g|gm?|units?|iu)\b/i.test(s);
   const isBareDrugAllergen=s=>{
    const raw=String(s||'').trim();
    if(!raw||/\d/.test(raw)||isExplicitUse(raw))return false;
    const pm=raw.match(/\(([^()]*)\)/);
    if(pm&&(/\b(?:for|takes?|taking|uses|using|on|daily|qd|bid|tid|qid|prn|qhs|active|started|since|stent|afib|dvt|pe|cad)\b/i.test(pm[1])||(hasClinicalItem(pm[1],false)&&!ANAPH_RE.test(pm[1])&&!REACT_IN_RE.test(pm[1]))))return false;
    const noParen=raw.replace(/\s*\([^)]*\)\s*/g,' ').trim();
    const dashM=noParen.match(/^(.+?)\s*[-–—:]\s*(.+)$/);
    if(dashM){
     const after=dashM[2].trim();
     if((!REACT_IN_RE.test(after)&&!ANAPH_RE.test(after))||(hasClinicalItem(after,false)&&!ANAPH_RE.test(after)&&!REACT_IN_RE.test(after)))return false;
    }
    const t=(dashM?dashM[1]:noParen).replace(/[-–—:\s]+$/,'').trim();
    if(!t||/\b(?:takes?|taking|uses|using|on|with|for|anticoagulated|daily|qd|bid|tid|qid|prn|qhs|weekly|monthly)\b/i.test(t))return false;
    const ws=t.split(/\s+/);
    return ws.length<=2&&ws.every(w=>aiDrugWord(w));
   };
   const isPostNegAlg=s=>{
    const str=String(s||'').trim();
    const m=str.match(/(?:\s*[:\-–—]\s*(?:no|none|negative|neg|denied|false|n\/a)|\s+(?:denied|ruled\s+out|negative|neg|absent|unlikely|none))\s*$/i);
    if(!m)return false;
    const bef=str.slice(0,m.index).trim();
    if(/\s[-–—]\s+\S/.test(bef)||/:\s*\S/.test(bef))return false;
    return !(new RegExp('(?:'+REACT_SRC+'|anaphylac(?:tic|xis)|anaphylax\\w*)\\s*$','i').test(bef));
   };
   const lineHasHae=/\b(?:hereditary\s+angioedema|hae)\b/i.test(line);
   const lineHaePos=lineHasHae&&hasPosHae(line);
   const rawSents=splitTop(line,/^;/,true).reduce((acc,seg)=>{
    if(acc.length&&isBareReact(seg))acc[acc.length-1]=acc[acc.length-1]+', '+seg;
    else acc.push(seg);
    return acc;
   },[]);
   const allParts=[];
   let suppressedAlg=false;
   for(let sent of rawSents){
    let sentIntol=false;
    if(INTOL_LEAD_RE.test(sent)&&(REACT_IN_RE.test(sent)||ANAPH_RE.test(sent)||INTOL_ADV_RE.test(sent))){
     sent=sent.replace(INTOL_LEAD_RE,'').trim();sentIntol=true;
    }
    const noExcM=sent.match(NO_ALG_EXC_RE);
    if(noExcM){
     const excKind=noExcM[1],excBody=noExcM[2].trim();
     if(/^but\b/i.test(excKind)&&(isClinClause(excBody)||(!isAlgMatch(excBody)&&!isBareAlg(excBody,false)&&!isBareDrugAllergen(excBody)&&hasClinicalItem(excBody,false)))){
      sent=excBody;suppressedAlg=true;
     }else{
      sent='Allergic to '+excBody;
     }
    }
    const sentHasHae=/\b(?:hereditary\s+angioedema|hae)\b/i.test(sent);
    const sentHaePos=lineHaePos||(sentHasHae&&hasPosHae(sent));
    const sentHaeNeg=sentHasHae&&!sentHaePos&&!hasPosHaeTx(sent);
    const denyHasTailReact=DENY_LEAD_RE.test(sent)&&splitTop(sent,/^[,+]/,false).slice(1).some(x=>isReact(x)&&!activeUse(x));
    const sTopSep=DENY_LEAD_RE.test(sent)&&!denyHasTailReact?/^;/:/^[,+]/;
    const sRaw=splitTop(sent,sTopSep,false).flatMap(splitTail).flatMap(c=>{
     if(/^(?:no|not|never|denies|denied|without|no\s+longer)\b/i.test(c)||(/^(?:stopped|discontinued|held)\b/i.test(c)&&!(REACT_IN_RE.test(c)||ANAPH_RE.test(c))))return [c];
     const subs=splitTop(c,/^\s+\band\b\s+/i);
     if(subs.length<2)return [c];
     const ri=subs.findIndex(sub=>isReact(sub)&&!activeUse(sub));
     const stopRe=/\b(?:due\s+to|because\s+of|secondary\s+to|for)\b/i.test(c)||/^(?:stopped|discontinued|held)\b/i.test(subs[0]);
     if(ri>0&&subs.slice(0,ri).every(sub=>isBareAlg(sub,stopRe))&&subs.slice(ri+1).every(sub=>REACT_LIST_RE.test(sub.replace(/^(?:no|not|without|no\s+longer)\s+/i,'').trim())))return [c];
     if(ri>=0&&!subs.slice(1).every(sub=>REACT_LIST_RE.test(sub.replace(/^(?:no|not|without|no\s+longer)\s+/i,'').trim())))return subs;
     return [c];
    });
    const ALG_LEAD_RE=/^(?:(?:(?:the\s+)?(?:pt\.?|patient|he|she|they)\s+)?(?:(?:is|are|was|were)\s+)?(?:(?:has|have|had|with|reports?|endorses?|states?|hx\s+of|history\s+of|known|confirmed)\s+)?(?:(?:an?|the)\s+)?(?:(?:severe|severely|mild|mildly|moderate|moderately|multiple|known|confirmed|drug|medication|med|food|material)\s+)*)?(?:allerg(?:y|ies)\s+(?:to|include|are)\s*:?|allergic\s+(?:reactions?\s+)?to\s*:?|allerg(?:y|ies)\s*:\s*|reactions?\s+to\s*:?)\s+(.+)$/i;
    let leadMode='',clinLead=false,denyCarry=false,algLead=false;
    const NON_LEAD_BACK_RE=/\b(?:aspirin|asa|ibuprofen|naproxen|meloxicam|celecoxib|ketorolac|diclofenac|nsaid|morphine|oxycodone|hydrocodone|hydromorphone|tramadol|fentanyl|opioid)\b/i;
    const isClinLeadItem=x=>!/\b(?:allerg(?:y|ies|ic)|reactions?\s+to|anaphylax\w*|hives|rash|swelling|angioedema)\b/i.test(x)&&(/^(?:(?:currently|now|still)\s+)?(?:takes?|taking|uses|using|on|has|have|had|history|hx|s\/p|pregnant)\b/i.test(x)||(!isBareAlg(x,false)&&!/^(?:no|not|denies|denied|without|negative|never|tolerates?|stopped|discontinued|held)\b/i.test(x)&&hasClinicalItem(strip(x),false)));
    const tagged=[];
    sRaw.forEach((x,idx)=>{
     const cleanX=x.replace(/^(?:and|or)\s+/i,'').trim();
     const useX=idx>0&&isReact(cleanX)&&!activeUse(cleanX)?cleanX:x;
     const algM=!DENY_LEAD_RE.test(useX)&&!/^(?:no|not|without|never|negative)\b/i.test(useX)?useX.match(ALG_LEAD_RE):null;
     if(algM){
      const base=algM[1].trim();
      if(/^(?:none|nothing|no\s+(?:meds?|drugs?|known\s+(?:drug\s+)?allergies)|no|nkda|nka|n\/a)\b/i.test(base)){
       const excM=base.match(/(except(?:\s+for)?|other\s+than|but(?:\s+for)?)\s+(.+)$/i);
       const andC=base.match(/(?:\band\s+|[-–—;.]\s*)((?:(?:also|currently|now|still)\s+)?(?:takes?|taking|uses|using|on|is\s+on|has|have|had|receiv(?:es?|ing)|started|prescribed)\b.+)$/i);
       algLead=false;clinLead=false;denyCarry=false;leadMode='';
       if(excM){
        const excKind=excM[1],excBody=excM[2].trim();
        if(/^but\b/i.test(excKind)&&(isClinClause(excBody)||(!isAlgMatch(excBody)&&!isBareAlg(excBody,false)&&!isBareDrugAllergen(excBody)&&hasClinicalItem(excBody,false)))){
         clinLead=true;suppressedAlg=true;tagged.push({t:excBody,m:'',cl:true,dn:false,al:false});return;
        }
        const excSubs=splitTop(excBody,/^\s+\b(?:and|but)\b\s+/i);
        const excClinIdx=excSubs.length>1?excSubs.findIndex((s,i)=>i>0&&(isClinClause(s)||(!isAlgMatch(s)&&!isBareAlg(s,false)&&!isBareDrugAllergen(s)&&hasClinicalItem(s,false)))): -1;
        if(excClinIdx>0){
         clinLead=true;
         tagged.push({t:excSubs.slice(0,excClinIdx).join(' and ').trim(),m:'',cl:false,dn:false,al:true});
         tagged.push({t:excSubs.slice(excClinIdx).join(' and ').trim(),m:'',cl:true,dn:false,al:false});
         return;
        }
        algLead=true;tagged.push({t:excBody,m:'',cl:false,dn:false,al:true});return;
       }
       if(andC){clinLead=true;suppressedAlg=true;tagged.push({t:andC[1].trim(),m:'',cl:true,dn:false,al:false});return;}
       suppressedAlg=true;return;
      }
      if(isPostNegAlg(base)){algLead=false;clinLead=false;denyCarry=false;leadMode='';suppressedAlg=true;return;}
      if(/\ballerg(?:y|ies)\s+are\b/i.test(useX)&&/^(?:seasonal|environmental|stable|reviewed|unchanged|updated|current|verified|documented|pending|unknown|mild|moderate|severe|active|minimal|none|denied|well[- ]?controlled|controlled|managed|intermittent)\b/i.test(base)&&!isAlgMatch(base)){
       algLead=false;clinLead=false;denyCarry=false;leadMode='';suppressedAlg=true;return;
      }
      const andSubs=splitTop(base,/^\s+\b(?:and|but)\b\s+/i);
      const clinSplitIdx=andSubs.length>1?andSubs.findIndex((s,i)=>i>0&&(isClinClause(s)||(!isAlgMatch(s)&&!isBareAlg(s,false)&&!isBareDrugAllergen(s)&&hasClinicalItem(s,false)))): -1;
      if(clinSplitIdx>0){
       algLead=false;clinLead=true;denyCarry=false;leadMode='';
       tagged.push({t:andSubs.slice(0,clinSplitIdx).join(' and ').trim(),m:'',cl:false,dn:false,al:true});
       tagged.push({t:andSubs.slice(clinSplitIdx).join(' and ').trim(),m:'',cl:true,dn:false,al:false});
       return;
      }
      algLead=true;clinLead=false;denyCarry=false;leadMode='';
      tagged.push({t:base,m:'',cl:false,dn:false,al:true});
      return;
     }
     if(DENY_LEAD_RE.test(useX)){
      denyCarry=true;clinLead=false;algLead=false;
      const nb=useX.replace(/^(?:no|not|denies|denied|without|negative(?:\s+for)?|never)\s+/i,'').trim();
      leadMode=(isAlgMatch(nb)||isKnownNonMapAlg(nb))&&!/\ballerg(?:y|ies)\b/i.test(nb)?'neg-alg':'';
      tagged.push({t:useX,m:leadMode,cl:false,dn:false,al:false});
      return;
     }
     if(/^(?:no|not|without|negative|never|tolerates?)\b/i.test(useX)){
      algLead=false;
      if(/^tolerates?\b/i.test(useX))leadMode='tol';
      else{
       const nb=useX.replace(/^(?:no|not|denies|denied|without|negative(?:\s+for)?|never)\s+/i,'').trim();
       leadMode=(isAlgMatch(nb)||isKnownNonMapAlg(nb))&&!/\ballerg(?:y|ies)\b/i.test(nb)?'neg-alg':'';
      }
      tagged.push({t:useX,m:leadMode,cl:clinLead,dn:false,al:false});
      return;
     }
     if(isAdverseDrugPair(useX)){leadMode='';clinLead=false;denyCarry=false;algLead=false;tagged.push({t:useX,m:'',cl:false,dn:false,al:true});return;}
     if(isReact(useX)||isBareReact(useX)){leadMode='';clinLead=false;denyCarry=false;algLead=false;tagged.push({t:useX,m:'',cl:false,dn:false,al:false});return;}
     if(!denyCarry&&!algLead&&isClinLeadItem(useX)){clinLead=true;leadMode='';denyCarry=false;tagged.push({t:useX,m:'',cl:true,dn:false,al:false});return;}
     let dnHere=false;
     if(idx>0&&denyCarry){
      const dp=denyPart(useX);
      if(dp.stop){denyCarry=false;if(isClinLeadItem(useX)){clinLead=true;leadMode='';tagged.push({t:useX,m:'',cl:true,dn:false,al:false});return;}}
      else dnHere=true;
     }
     if(algLead){
      const algTok=useX.replace(/^(?:and|or)\s+/i,'').trim();
      if(isBareAlg(algTok,false)||(isBareDrugAllergen(algTok)&&(!hasClinicalItem(algTok,false)||REACT_IN_RE.test(algTok)||ANAPH_RE.test(algTok)))||isBrandDirect(algTok+' - hives')||(hasAlgMap(algTok)&&!isExplicitUse(algTok)&&!/\d/.test(algTok))){
       tagged.push({t:algTok,m:'',cl:false,dn:false,al:true});
       return;
      }
      algLead=false;
      if(isClinLeadItem(useX)){clinLead=true;leadMode='';tagged.push({t:useX,m:'',cl:true,dn:false,al:false});return;}
     }
     if(/^(?:stopped|discontinued)\b/i.test(useX)){
      if(hasAlgMap(useX)&&isBareAlg(useX,true)&&!ACT_DRUG_RE.test(useX))leadMode='stop';
      else{leadMode='';clinLead=true;}
     }else if(/^held\b/i.test(useX)){
      leadMode='';
      tagged.push({t:useX,m:'held',cl:clinLead,dn:false,al:false});
      return;
     }else if(leadMode==='neg-alg'||leadMode==='tol'){
      if(!isBareAlg(useX,false))leadMode='';
     }else if(leadMode==='stop'){
      if(!isBareAlg(useX,false)&&!(FOR_REACT_RE.test(useX)&&(IMMUN_REACT_RE.test(useX)||(hasAlgMap(useX)&&/\bwheez(?:e|ing)\b/i.test(useX)))))leadMode='';
     }
     tagged.push({t:useX,m:leadMode,cl:clinLead,dn:dnHere,al:false});
    });
    const isPureBackAlg=t=>hasAlgMap(t)&&!NON_LEAD_BACK_RE.test(t)||isVaxOnly(t)||isKnownFoodMatAlg(t);
    const sParts=tagged.reduce((a,item)=>{
     const x=item.t,qObj=a[a.length-1],q=qObj?qObj.t:'';
     const canBack=(obj,allowStop)=>obj&&obj.m!=='neg-alg'&&obj.m!=='tol'&&((obj.m!=='stop'&&obj.m!=='held')||allowStop)&&!(REACT_IN_RE.test(obj.t)||ANAPH_RE.test(obj.t))&&(obj.al||isBareAlg(obj.t,allowStop))&&(!obj.cl||isPureBackAlg(obj.t));
     const canBackBare=obj=>obj&&obj.m!=='neg-alg'&&obj.m!=='tol'&&obj.m!=='held'&&!(REACT_IN_RE.test(obj.t)||ANAPH_RE.test(obj.t))&&(obj.m!=='stop'?(obj.al||isBareAlg(obj.t,false)):(!ACT_DRUG_RE.test(obj.t)&&isBareAlg(obj.t,true)))&&(!obj.cl||isPureBackAlg(obj.t));
     const joinReact=(base,rx)=>{
      const rxClean=rx.replace(/\s+\band\b\s+/gi,'/');
      return /\band\b/i.test(base)||/\(/.test(base)?base+' - '+rxClean:base+' ('+rxClean+')';
     };
     if(qObj&&isBareReact(x)){
      if(isReact(q)&&isAlgMatch(q)){qObj.t=q+'/'+x.replace(/\s+\band\b\s+/gi,'/');return a;}
      if((qObj.m!=='held'||(!/^held\b/i.test(q)&&!ACT_DRUG_RE.test(q)))&&!isExplicitUse(q)&&!/^(?:no|not|denies|denied|without|negative|never|tolerates?|takes?|taking|uses|using|on|has|have|can\s+take)\b/i.test(q)){
       const qSubs=splitTop(q,/^\s+\band\b\s+/i);
       const hasAlgSub=s=>hasAlgMap(s)||isVaxOnly(s)||isKnownNonMapAlg(s)||(HAE_TX_RE.test(s)&&!/[a-z]{2}/i.test(s.replace(HAE_TX_RE,' ')));
       const isClinSub=s=>!hasAlgSub(s)&&hasClinicalItem(strip(s),false);
       if(qSubs.length>1&&qSubs.some(hasAlgSub)&&qSubs.some(isClinSub)){
        a.pop();
        qSubs.forEach(s=>a.push({t:hasAlgSub(s)?joinReact(s,x):s,m:hasAlgSub(s)?'':qObj.m,cl:qObj.cl,dn:false,al:false}));
        return a;
       }
       if(hasAlgMap(q)||isVaxOnly(q)||VAX_ALLERGY_RE.test(q)){
        const qRem=strip(q).replace(/\b(?:stopped|discontinued|held|both|all|and|allergy|allergic|allergies)\b/gi,' ');
        if(!/[a-z]{2}/i.test(qRem)||/\b(?:and|for)\b/i.test(q)){
         qObj.t=joinReact(q,x);qObj.m='';qObj.dn=false;
         for(let j=a.length-2;j>=0&&canBackBare(a[j]);j--){a[j].t=joinReact(a[j].t,x);a[j].m='';a[j].dn=false;}
         return a;
        }
       }else if(isBrandDirect(q+' - '+x)||isBareAlg(q,false)){
        qObj.t=joinReact(q,x);qObj.m='';qObj.dn=false;
        for(let j=a.length-2;j>=0&&canBackBare(a[j]);j--){a[j].t=joinReact(a[j].t,x);a[j].m='';a[j].dn=false;}
        return a;
       }else if(a.length>=2&&hasClinicalItem(strip(q),false)&&canBackBare(a[a.length-2])){
        for(let j=a.length-2;j>=0&&canBackBare(a[j]);j--){a[j].t=joinReact(a[j].t,x);a[j].m='';a[j].dn=false;}
        return a;
       }
      }
     }
     let effItem=item;
     if(qObj&&item.m==='stop'&&!isReact(x)&&FOR_REACT_RE.test(x)&&(IMMUN_REACT_RE.test(x)||(hasAlgMap(x)&&/\bwheez(?:e|ing)\b/i.test(x)))&&isReact('Stopped '+x)){
      effItem={t:'Stopped '+x,m:'',cl:item.cl,dn:false,al:false};
     }
     if(qObj&&isReact(effItem.t)&&!activeUse(effItem.t)){
      const isStopReason=/\b(?:due\s+to|because\s+of|secondary\s+to|for)\b/i.test(effItem.t);
      if(canBack(qObj,isStopReason)){
       const rTag=hasUnnegAnaph(effItem.t)?'anaphylaxis':((effItem.t.match(REACT_IN_RE)||['hives'])[0]);
       for(let j=a.length-1;j>=0&&canBack(a[j],isStopReason);j--){a[j].t=a[j].t+' - '+rTag;a[j].m='';a[j].dn=false;}
      }
     }
     a.push({...effItem});return a;
    },[]);
    const sHasAlg=sParts.some(o=>isReact(o.t)&&!activeUse(o.t));
    sParts.forEach((o,idx)=>{
     const p=o.t;
     const trailPure=sHasAlg&&idx>0&&o.m===''&&isBarePurePart(p);
     const soloPure=sParts.length===1&&(isBarePurePart(p)||(rawSents.length>1&&!/^(?:no|not|denies|denied|without|negative|never)\b/i.test(p)&&isKnownFoodMatAlg(p)));
     const intolAdv=sentIntol&&INTOL_ADV_RE.test(p)&&(hasAlgMap(p)||isKnownNonMapAlg(p.replace(/\s*[-–—:(].*$/,'').trim()));
     allParts.push({p,m:o.m,dn:!!o.dn,al:!!o.al||intolAdv,haePos:sentHaePos,haeNeg:sentHaeNeg,barePure:!!o.al||intolAdv||trailPure||soloPure});
    });
   }
   let extracted=0,strippedHae=false;const keepClin=[];
   for(const {p,dn,al,haePos,haeNeg,barePure} of allParts){
    if(barePure||(isReact(p)&&!activeUse(p))){
     const cleanedP=stripNegHae(p);
     extractAllergies(cleanedP,allergies);extracted++;
     let rem=strip(stripNegHae(p,true));
     if(al){
      const keepMh=/\bmalignant\s+hyperthermia\b/i.test(p);
      const keepHae=hasPosHae(p)||hasPosHaeTx(p);
      rem=keepMh||keepHae?rem:'';
     }
     if(hasClinicalItem(rem,false))keepClin.push(rem);
    }else if(!haePos&&/\b(?:hereditary\s+angioedema|hae)\b/i.test(p)&&!hasPosHae(p)&&!hasPosHaeTx(p)){
     const rem=stripNegHaeSpans(p,false);
     if(rem!==p){
      strippedHae=true;
      if(hasClinicalItem(rem,false))keepClin.push(rem);
     }else keepClin.push(p);
    }else if(haeNeg&&/^\s*(?:(?:normal|neg(?:ative)?|nl|wnl|unremarkable)\s+)?(?:c4\s*(?:[,\/&]\s*|\band\s+)(?:(?:normal|neg(?:ative)?|nl|wnl|unremarkable)\s+)?)?c1[- ]?(?:esterase\s+inhibitor|inhibitor|inh)\b(?:\s+(?:levels?\s+)?(?:normal|neg(?:ative)?|nl|wnl|unremarkable|levels?))?(?:\s+and\s+(?:(?:normal|neg(?:ative)?|nl|wnl|unremarkable)\s+)?c4(?:\s+(?:normal|neg(?:ative)?|nl|wnl|unremarkable))?)?\s*$/i.test(p)){
     strippedHae=true;
    }else{
     keepClin.push(dn&&!NEG_RE.test(p)?'no '+p:p);
    }
   }
   if(extracted>0||strippedHae||suppressedAlg){
    keepClin.forEach(c=>secEntries.push({sec,text:c}));
    continue;
   }
  }
  if(sec==='allergy'){const nB=allergies.length;extractAllergies(line,allergies);if(!/^no\u2009/.test(line)&&!/^(?:yes|y|positive)[:.,-]?$/i.test(line)){if(ALLERGY_NONE_RE.test(line)){allergySeen=true;allergyNeg=true;}else if(allergies.length>nB||!ALLERGY_FIELD_RE.test(line))allergySeen=true;}continue;}
  secEntries.push({sec,text:line});
 }

 const clinLines=[];let open=null;
 /* Separate inline allergy clauses and propagate explicit colon-list negation ('Denies: warfarin, Eliquis'). */
 for(const [ei,entry] of secEntries.entries()){
  const grp=tabAt.filter(n=>n<=ei).length;
  const negList=entry.text.match(/^(?:denies|negative\s+for|no\s+(?:hx|history)\s+of|ros\s+negative(?:\s+for)?)\s*:\s*(.+)$/i);
  if(negList){
   const segs=negList[1].split(/\b(?:but|except|positive\s+for)\b/i);
   segs[0].split(/(?<!\d),|,(?!\d)|[;\n]/).map(x=>x.trim()).filter(Boolean).forEach(part=>{
    clinLines.push({sec:entry.sec,grp,text:NEG_RE.test(part)?part:'no '+part});
   });
   segs.slice(1).forEach(pos=>{
    pos.split(/(?<!\d),|,(?!\d)|[;\n]|\s+\+\s+|\. /).map(x=>x.trim()).filter(Boolean).forEach(part=>{
     clinLines.push({sec:entry.sec,grp,text:part});
    });
   });
   continue;
  }
  /* "Denies", a differential and a lab order each cover the rest of their sentence, and the next line when the list is cut at a comma. */
  const text=entry.text.replace(/\b(vs)\.(?=\s)/gi,'$1');
  if(!(open&&open.sec===entry.sec&&open.grp===grp))open=null;
  const sentences=text.split(/[;\n]|\. /);
  for(const [si,sentence] of sentences.entries()){
   let st=si===0&&open?open:{deny:false,denyAlg:false,denyAlgBare:false,algCarry:false,ddx:false,order:false};open=null;
   const INLINE_ALG_NAME_SRC='(?:penicillin|pcn|amoxicillin|ampicillin|augmentin|cephalosporin|cephalexin|keflex|cefazolin|sulfa|sulfonamide|bactrim|latex|aspirin|asa|nsaid|ibuprofen|naproxen|ketorolac|codeine|morphine|oxycodone|hydrocodone|hydromorphone|tramadol|fentanyl|opioid|clindamycin|vancomycin|macrolide|azithromycin|clarithromycin|erythromycin|iodine|betadine|contrast|chlorhexidine|chx|lidocaine|articaine|mepivacaine|bupivacaine|novocain|local\\s+anesthetic|shellfish|peanut)';
   const INLINE_ALG_NAME_ONLY_RE=new RegExp('^'+INLINE_ALG_NAME_SRC+'$','i');
   const MULTI_ALG_PHRASE_SRC='(?:local\\s+anesthetics?|tree\\s+nuts?|bee\\s+stings?|wasp\\s+stings?|yellow\\s+jackets?|fire\\s+ants?|contrast\\s+dyes?|iodinated\\s+contrast|iv\\s+contrast|beta\\s+lactams?|penicillin\\s+(?:vk|v|g)|natural\\s+rubber|adhesive\\s+tape|red\\s+meat|ace\\s+inhibitors?|sulfa\\s+drugs?)';
   const MULTI_ALG_PHRASE_RE=new RegExp('^'+MULTI_ALG_PHRASE_SRC+'$','i');
   const isInlineAllergenTok=tok=>{
    const t=String(tok||'').trim().toLowerCase();
    if(!t||/^(?:no|not|and|or|nor|but|with|to|of|for|in|on|at|by|from|the|a|an|is|are|was|were|has|have|had|takes?|taking|uses|using|denies|denied|without|negative|never|smoker|surgeries|fever|pain|chest|sob|asthma|copd|diabetes|hemophilia|esrd|cirrhosis|cancer|drug|drugs|med|meds|medication|medications|food|foods|allergy|allergies|allergic|severe|mild|moderate|known|prior|past|history|hx|outgrown|outgrew|resolved|antibiotics?)$/.test(t))return false;
    return INLINE_ALG_NAME_ONLY_RE.test(t)||MULTI_ALG_PHRASE_RE.test(t)||AI_ALLERGY.has(t)||aiDrugWord(t)||/^alpha[- ]?gal$/i.test(t);
   };
   const isInlineBareDrug=s=>{
    const raw=String(s||'').trim();
    if(!raw||/\d/.test(raw)||/\b(?:takes?|taking|uses|using|on|with|for|anticoagulated|daily|qd|bid|tid|qid|prn|qhs|weekly|monthly)\b/i.test(raw))return false;
    const pm=raw.match(/\(([^()]*)\)/);
    if(pm&&(hasClinicalItem(pm[1],false)&&!ANAPH_RE.test(pm[1])&&!REACT_IN_RE.test(pm[1])))return false;
    const noParen=raw.replace(/\s*\([^)]*\)\s*/g,' ').trim();
    const dashM=noParen.match(/^(.+?)\s*[-–—:]\s*(.+)$/);
    if(dashM){
     const after=dashM[2].trim();
     if((!REACT_IN_RE.test(after)&&!ANAPH_RE.test(after))||(hasClinicalItem(after,false)&&!ANAPH_RE.test(after)&&!REACT_IN_RE.test(after)))return false;
    }
    const t=(dashM?dashM[1]:noParen).replace(/[-–—:\s]+$/,'').trim();
    if(!t)return false;
    const ws=t.split(/\s+/);
    return ws.length<=2&&ws.every(w=>aiDrugWord(w));
   };
   const isInlineClinClause=s=>/^(?:(?:also|currently|now|still)\s+)?(?:takes?|taking|uses|using|on|is\s+on|was\s+on|has|have|had|receiv(?:es?|ing)|started|prescribed|history|hx|s\/p|active|diagnosed|reports?|endorses?|admits?|states?|denies|no|not)\b/i.test(s)||(!INTOL_BUT_RE.test(s)&&/^(?:(?:the\s+)?(?:pt\.?|patient|he|she|they)\s+)?(?:does\s+not|doesn['’]t|do\s+not|don['’]t|did\s+not|didn['’]t|could\s+not|couldn['’]t|unable\s+to|was\s+unable)\b/i.test(s))||/\b\d+(?:\.\d+)?\s*(?:mg|mcg|[µu]g|gm?|units?|iu)\b/i.test(s);
   const INLINE_ALG_RE=/\b(?:allerg(?:y|ies|ic)\s+to(?:\s*:\s*|\s+)|(?:(?:no|denies|denied|without|negative\s+for)(?:\s+(?:any|all|known|other|drug|medication|med|food)(?:(?:\s*(?:,|\/|\band\b|\bor\b)\s*|\s+)(?:any|all|known|other|drug|medication|med|food))*)?\s+allerg(?:y|ies)|nkda|nka)\s+(?:except(?:\s+for)?|other\s+than|but(?:\s+for)?)\b|[a-z][a-z0-9/-]*\s+allerg(?:y|ies)\b(?!\s+to\b))/i;
   const isInlinePostNegAlg=s=>{
    const str=String(s||'').trim();
    const m=str.match(/(?:\s*[:\-–—?]\s*(?:no|none|negative|neg|denied|false|n\/a)|\s*:\s*negative\s+(?:rast|ige|workup|eval(?:uation)?|challenge|results?)|\s+(?:denied(?:\s+by\s+(?:pt\.?|patient|self|parent|mother|father|family|chart|records?))?|ruled\s+out(?:\s+(?:by|on)\s+(?:testing|tests?|labs?|workup|allergist|challenge|oral\s+challenge|rast|ige))?|negative|neg|absent|unlikely|none))\.?\s*$/i);
    if(!m)return false;
    const bef=str.slice(0,m.index).trim();
    if(/\s[-–—]\s+\S/.test(bef)||/:\s*\S/.test(bef))return false;
    return !(new RegExp('(?:'+REACT_SRC+'|anaphylac(?:tic|xis)|anaphylax\\w*)\\s*$','i').test(bef));
   };
   const INLINE_NEG_MOD_SRC='(?:(?:being|been|having|known|prior|past|previous|reported|documented|significant|confirmed|true|severe|formal|definite|established|verified|recorded|noted|charted|apparent|active|current|specific|other|any|a|an|history\\s+of|hx\\s+of)\\s+)*';
   const INLINE_NEG_PRE_SRC='(?:(?:(?:the\\s+)?(?:pt\\.?|patient|he|she|they)\\s+)?(?:(?:has|have|had|with|reports?)\\s+)?(?:no\\s+longer(?:\\s+(?:has|have|had|with|reports?))?|no|not|denies|denied|without|negative\\s+for|never(?:\\s+(?:had|experienced))?|[a-z]+n[\'’]t)\\s+(?!outgrow\\w*\\b|outgrew\\b|resolv\\w*\\b)'+INLINE_NEG_MOD_SRC+')?';
   const INLINE_POST_NEG_SRC='(?:\\s*[:\\-–—?]\\s*(?:no|none|negative|neg|denied|false|n\\/a)|\\s*:\\s*negative\\s+(?:rast|ige|workup|eval(?:uation)?|challenge|results?)|\\s+(?:denied(?:\\s+by\\s+(?:pt\\.?|patient|self|parent|mother|father|family|chart|records?))?|ruled\\s+out(?:\\s+(?:by|on)\\s+(?:testing|tests?|labs?|workup|allergist|challenge|oral\\s+challenge|rast|ige))?|negative|neg|absent|unlikely|none))\\.?(?=$|[,;)\\]]|\\s+(?:and|but|except|with)\\b)';
   const INLINE_SPAN_TO_RE=new RegExp(INLINE_NEG_PRE_SRC+'(?:(?:severe|mild|moderate|known|drug|med(?:ication)?|food)\\s+)*allerg(?:y|ies|ic)\\s+to(?:\\s*:\\s*|\\s+)(.+)$','i');
   const INLINE_NO_EXC_RE=/^(?:[a-z][a-z \/]{1,20}:\s*)?(?:(?:the\s+)?(?:pt\.?|patient|he|she|they)\s+)?(?:(?:has|have|had)\s+)?(?:(?:no|denies|denied|without|negative\s+for)(?:\s+(?:any|all|known|other|drug|medication|med|food)(?:(?:\s*(?:,|\/|\band\b|\bor\b)\s*|\s+)(?:any|all|known|other|drug|medication|med|food))*)?\s+allerg(?:y|ies)|nkda|nka)\s+(except(?:\s+for)?|other\s+than|but(?:\s+for)?)\s+(.+)$/i;
   const isNonAlgFinding=s=>{
    const nt=_scanNorm(s);if(!nt)return false;
    if(typeof FIND!=='undefined'&&FIND.some(f=>f.id!=='allergy'&&f.syn.some(syn=>{const ns=_scanNorm(syn);return ns&&(nt===ns||(' '+nt+' ').includes(' '+ns+' '));})))return true;
    return EXTRA_SYN.some(([id,re])=>{if(id==='allergy')return false;re.lastIndex=0;return re.test(s);});
   };
   const hasVitalOrAirway=s=>/\b(?:bp|blood\s+pressure|spo2|o2\s*sat|hr|heart\s+rate|pulse|temp|temperature|rr|bmi|inr|a1c|hba1c|egfr|creatinine|hgb|hemoglobin|plt|platelets?|anc|potassium|glucose|wbc|difficult\s+(?:airway|intubation)|intubat\w*|mallampati|trismus|limited\s+(?:mouth\s+)?opening|micrognathia|retrognathia|neck\s+circumference|sleep\s+apnea|osa|npo|smoker|smoking|full\s+code|dnr|dni|pacemaker|icd|stent|pregnant|pregnancy)\b|\bk\+(?=\s|$|\d)|\b(?:k|na|cl|co2|bun|cr|ca|mg|phos)\s+\d+(?:\.\d+)?\b|\b\d{2,3}\s*\/\s*\d{2,3}\b|\b\d{2,3}\s*%/i.test(String(s||''));
   const isVaccinePhrase=s=>{VACCINE_PHRASE_RE.lastIndex=0;return VACCINE_PHRASE_RE.test(s);};
   const hasNonAlgClinical=s=>{
    const str=String(s||'').trim();
    if(!str)return false;
    if(isVaccinePhrase(str)&&!hasVitalOrAirway(str))return false;
    return isNonAlgFinding(str)||hasVitalOrAirway(str);
   };
   const REL_MOD_SRC='(?:(?:older|younger|elder|twin|maternal|paternal|biological|late|deceased|strong|positive|known)\\s+|(?:step|half|great)[-\\s]*)*';
   const REL_NOUN_SRC='(?:mother|mom|father|dad|parent|parents|sister|brother|sibling|siblings|son|daughter|aunt|uncle|grandmother|grandfather|grandparent|cousin)';
   const isPosFamilyMH=s=>{
    const str=String(s||'').trim();
    if(!/\b(?:malignant\s+hyperthermia|mh)\b/i.test(str))return false;
    if(/\b(?:no|not|never|denies|denied|without|negative|neg\b|ruled\s+out|r\/o|excluded|absent|unlikely|none|[a-z]+n['’]t)\b/i.test(str))return false;
    return true;
   };
   const isRelativeHistoryClause=s=>{
    const str=String(s||'').trim();
    if(!str)return false;
    if(new RegExp('\\b(?:per|according\\s+to)\\s+(?:his\\s+|her\\s+|their\\s+)?'+REL_MOD_SRC+'(?:'+REL_NOUN_SRC+'|wife|husband|spouse|family)\\b','i').test(str))return false;
    if(new RegExp('^(?:(?:his|her|their|pt\'?s|patient\'?s)\\s+)?'+REL_MOD_SRC+'(?:'+REL_NOUN_SRC+'|wife|husband|spouse|family)\\s+(?:states?|reports?|says|notes?|mentioned|told)\\b','i').test(str))return false;
    const relLead=new RegExp('^(?:(?:his|her|their|pt\'?s|patient\'?s)\\s+)?'+REL_MOD_SRC+REL_NOUN_SRC+'\\s+(?:(?:(?:does|do|did|has|have|had)(?:n[\'’]t|\\s+not)|never)\\s+)?(?:has|have|had|is|was|were|with|allergic|allerg(?:y|ies)|denies|denied)\\b','i').test(str);
    const fhxLead=new RegExp('^(?:(?:has|have|had)\\s+)?(?:a\\s+)?'+REL_MOD_SRC+'(?:family\\s+(?:hx|history)|fhx)\\s+of\\b','i').test(str);
    return relLead||fhxLead;
   };
   const isRelativeAllergyClause=s=>isRelativeHistoryClause(s)&&!isPosFamilyMH(s);
   const INTOL_BUT_RE=/^(?:(?:the\s+)?(?:pt\.?|patient|he|she|they)\s+)?(?:can(?:\s*not|['’]t)\s+(?:take|tolerate|use|have)|(?:could|would)(?:n['’]t|\s+not)\s+(?:take|tolerate|use|have)|(?:does|do|did|has|have|had)(?:n['’]t|\s+not)\s+tolerat(?:e|ed|ing)|(?:does|do|did)(?:n['’]t|\s+not)\s+take(?=.+\b(?:because|due\s+to|secondary\s+to)\b)|(?:(?:is|was|were|are)\s+)?unable\s+to\s+(?:take|tolerate|use)|intolerant\s+to)\s+(.+)$/i;
   const MED_REGIMEN_RE=/\b(?:daily|nightly|weekly|monthly|qd|bid|tid|qid|qhs|qpm|qam|prn|po|iv|subq|sq|im|chronic|low[- ]?dose|baby|enteric[- ]?coated|coated|chewable|extended[- ]?release|sustained[- ]?release|scheduled|regular|home|current|currently|taking|takes?|uses?|using|on)\b|\bfor\s+(?:stent|afib|dvt|pe|pain|cad|mi|stroke|prophylaxis|prevention|clot|bp|htn|heart|cardiac|arthritis|headache|fever|swelling)\b|\b\d+(?:\.\d+)?\s*(?:mg|mcg|[µu]g|gm?|units?|iu)\b/i;
   const isTolOrNegRx=s=>{
    const str=String(s||'').trim();
    if(!str||INTOL_BUT_RE.test(str))return false;
    if(/\b(?:(?:does|do|did|could|would|has|have|had)(?:n['’]t|\s+not)|cannot|can['’]t|unable\s+to)\s+(?:take|use|tolerat\w*)\b/i.test(str))return false;
    if(/\b(?:tolerat(?:es?|ed|ing)|can\s+(?:take|use|have|tolerate)|without\s+(?:any\s+)?(?:reaction|reactions|issue|issues|problem|problems|side\s+effects?)|no\s+(?:reaction|reactions|allergic\s+reaction|issue|issues|problem|problems)|never\s+(?:had|taken|took|used|received|tried)|not\s+allergic|no\s+allergy)\b/i.test(str))return true;
    const negRxM=str.match(/\b(?:without\s+(?:any\s+)?|with\s+no\s+|no\s+)(anaphylaxis|swelling|hives|rash|urticaria|angioedema|wheez\w*|sob|shortness\s+of\s+breath)\b/i);
    if(negRxM){
     const beforeNeg=str.slice(0,negRxM.index);
     if(!/\b(?:hives|rash|urticaria|swelling|anaphylax\w*|anaphylac\w*|angioedema|itch(?:y|ing)?|redness|wheez\w*|bronchospasm)\b/i.test(beforeNeg))return true;
    }
    return false;
   };
   const PAST_USE_LEAD_RE=/^(?:(?:the\s+)?(?:pt\.?|patient|he|she|they)\s+)?(?:(?:has|have|was|were|recently|previously|just|already|last\s+\w+|yesterday)\s+)*(?:used|took|taken|received|given|tried|had|completed|finished|takes?|taking|uses|using|on\b|is\s+on|was\s+on|started|prescribed)\b/i;
   const TAIL_TIME_SRC='(?:in\\s+(?:\\d{4}|(?:the\\s+)?(?:past|childhood|infancy))|since\\s+(?:childhood|\\d{4}|age\\s+\\d+|a\\s+child)|(?:as\\s+)?(?:a\\s+)?(?:child|kid|teen|teenager|adult|infant|baby)|(?:(?:about|approx\\.?|~|\\d+|many|several|a\\s+few)\\s+)?(?:years?|yrs?|months?|mos?|weeks?|wks?|days?)\\s+ago|last\\s+(?:year|month|week)|(?:in|at)\\s+age\\s+\\d+|when\\s+younger|previously|prior|once|recently|long\\s+ago|(?:without\\s+(?:any\\s+)?|(?:with\\s+)?no\\s+)(?:anaphylaxis|swelling|hives|rash|urticaria|angioedema)|(?:per|according\\s+to)\\s+(?:his\\s+|her\\s+|their\\s+)?(?:pt\\.?|patient|mom|mother|dad|father|parent|parents|family|wife|husband|spouse|chart|records?|md|dr\\.?|allergist|hx|history))';
   const stripButTail=s=>String(s||'').trim().replace(/[.]+$/,'').replace(/\s*\(\s*\d{4}\s*\)\s*$/,'').replace(/\s+\d+(?:\.\d+)?\s*(?:mg|mcg|[µu]g|gm?|units?|iu)\b/gi,'').replace(new RegExp('(?:\\s+'+TAIL_TIME_SRC+')+\\s*$','i'),'').replace(/[.]+$/,'').trim();
   const RX_MOD_SRC='(?:(?:an?|the|some)\\s+)?(?:(?:severe|mild|moderate|acute|bad|terrible|near[- ]?fatal|life[- ]?threatening|allergic|adverse|delayed|immediate|facial|face|lip|lips|tongue|throat|mouth|oral|eye|eyelid|periorbital|skin|diffuse|generalized|widespread|localized|itchy|red|body|systemic|gi)\\s+){0,3}';
   const RX_LINK_SRC='(?:(?:when|while|after|upon)\\s+(?:taking|using|receiving|getting|on)|due\\s+to|secondary\\s+to|because\\s+of|with|to|from|after|on)';
   const BUT_LEAD_VERB_SRC='(?:(?:(?:his|her|their|pt\'?s|patient\'?s)\\s+)?'+REL_MOD_SRC+'(?:'+REL_NOUN_SRC+'|wife|husband|spouse|family)\\s+(?:states?|reports?|says|notes?|mentioned)(?:\\s+that)?\\s+)?(?:(?:(?:the\\s+)?(?:pt\\.?|patient|he|she|they)\\s+)?(?:(?:previously|prior|past|recently|once|also|actually)\\s+)?(?:(?:has\\s+had|had|has|have|develops?|developed|experienced|got|gets|broke\\s+out\\s+in|reports?|endorses?|states?|with)\\s+)?(?:(?:a\\s+)?(?:history|hx)\\s+of\\s+)?)';
   const RX_EXTRA_SRC='throat\\s+clos(?:ing|ed)|closing\\s+of\\s+(?:the\\s+)?throat|trouble\\s+breathing|difficulty\\s+breathing|cardiac\\s+arrest|contact\\s+dermatitis';
   const isAnyReaction=s=>REACT_IN_RE.test(s)||ANAPH_RE.test(s)||new RegExp('\\b(?:'+RX_EXTRA_SRC+')\\b','i').test(s)||/\b(?:reactions?|sensitivit(?:y|ies)|intoleran(?:ce|t))\b/i.test(s);
   const BUT_REACT_HEAD_SRC=RX_MOD_SRC+'((?:'+REACT_SRC+'|'+RX_EXTRA_SRC+'|reactions?|sensitivit(?:y|ies)|sensitive|reacts?|reacted)(?:(?:\\s*(?:\\/|&)\\s*|\\s+(?:and|or)\\s+)'+RX_MOD_SRC+'(?:'+REACT_SRC+'|'+RX_EXTRA_SRC+'|reactions?))?)(?:\\s*\\([^)]+\\))?(?:\\s+'+TAIL_TIME_SRC+')*\\s+('+RX_LINK_SRC+')\\s+';
   const BUT_REACT_HEAD_NC=RX_MOD_SRC+'(?:(?:'+REACT_SRC+'|'+RX_EXTRA_SRC+'|reactions?|sensitivit(?:y|ies)|sensitive|reacts?|reacted)(?:(?:\\s*(?:\\/|&)\\s*|\\s+(?:and|or)\\s+)'+RX_MOD_SRC+'(?:'+REACT_SRC+'|'+RX_EXTRA_SRC+'|reactions?))?)(?:\\s*\\([^)]+\\))?(?:\\s+'+TAIL_TIME_SRC+')*\\s+'+RX_LINK_SRC+'\\s+';
   const REL_SPLIT_SRC='(?:(?:his|her|their|pt\'?s|patient\'?s)\\s+)?'+REL_MOD_SRC+'(?:'+REL_NOUN_SRC+'\\s+(?:(?:(?:does|do|did|has|have|had)(?:n[\'’]t|\\s+not)|never)\\s+)?(?:has|have|had|is|was|were|with|allergic|allerg(?:y|ies)|denies|denied)\\b|(?:family\\s+(?:hx|history)|fhx)\\b)';
   const BUT_CLAUSE_SPLIT_RE=new RegExp('\\s+(\\band\\b|\\b(?:but|although|though)\\b)\\s+(?=(?:(?:the\\s+)?(?:pt\\.?|patient|he|she|they)\\s+)?(?:(?:also|currently|now|still|previously|prior|past|recently)\\s+)?(?:takes?|taking|uses|using|on\\b|is\\s+on|was\\s+on|has\\s+had\\b|has\\b|have\\b|had\\b|develops?|developed|experienced|got\\b|gets\\b|broke\\s+out\\s+in\\b|receiv(?:es?|ing)|started|prescribed|reports?|endorses?|states?|tolerat(?:es?|ed|ing)|can\\s+(?:take|use|have|tolerate)|never\\s+had\\b|denies|denied|no\\b|not\\b|without\\s+(?:issues?|problems?|reactions?)|allergic\\b|allerg(?:y|ies)\\b|(?:a\\s+)?(?:history|hx)\\s+of\\b|'+REL_SPLIT_SRC+'|reactions?\\s+to\\b|documented\\b|confirmed\\b|pregnant\\b|pregnancy\\b|hemophilia\\b|asthma\\b|copd\\b|cirrhosis\\b|dialysis\\b|esrd\\b|ckd\\b|seizures?\\b|epilepsy\\b|pacemaker\\b|icd\\b|bp\\b|blood\\s+pressure\\b|spo2\\b|o2\\s*sat\\b|hr\\b|heart\\s+rate\\b|temp\\b|temperature\\b|inr\\b|hgb\\b|k\\+(?=\\s|\\d)|potassium\\b|glucose\\b|a1c\\b|hba1c\\b|bmi\\b|egfr\\b|plt\\b|platelets?\\b|anc\\b|difficult\\s+(?:airway|intubation)|mallampati\\b|trismus\\b|limited\\s+(?:mouth\\s+)?opening\\b|'+BUT_REACT_HEAD_NC+'))','i');
   const BARE_RX_ONLY_RE=new RegExp('^'+BUT_LEAD_VERB_SRC+RX_MOD_SRC+'(?:'+REACT_SRC+'|'+RX_EXTRA_SRC+'|reactions?)$','i');
   const BARE_USE_ALG_RE=/^(?:(?:the\s+)?(?:pt\.?|patient|he|she|they)\s+)?(?:had|took|taken|used|received|given|tried)\s+[a-z][a-z0-9\/ -]*$/i;
   const NEG_CLIN_LEAD_RE=/^(?:(?:the\s+)?(?:pt\.?|patient|he|she|they)\s+)?(?:denies|denied|no|not|without|never|[a-z]+n['’]t)\b/i;
   const BARE_COND_NOUN_RE=/^(?:pregnant|pregnancy|hemophilia|asthma|copd|cirrhosis|dialysis|esrd|ckd|seizures?|epilepsy|pacemaker|icd)\b/i;
   const splitButClauses=body=>{
    const parts=String(body||'').split(BUT_CLAUSE_SPLIT_RE);
    const out=[];
    for(let i=0;i<parts.length;i+=2){
     const s=String(parts[i]||'').trim();
     const conj=i>0?String(parts[i-1]||'').trim().toLowerCase():'';
     if(!s)continue;
     if(out.length&&conj==='and'&&NEG_CLIN_LEAD_RE.test(out[out.length-1])&&BARE_COND_NOUN_RE.test(s)){
      out[out.length-1]=out[out.length-1]+' and '+s;
     }else if(out.length&&BARE_RX_ONLY_RE.test(out[out.length-1])&&new RegExp('^'+BUT_REACT_HEAD_NC,'i').test(s)){
      out[out.length-1]=out[out.length-1]+' and '+s;
     }else if(out.length&&BARE_USE_ALG_RE.test(out[out.length-1])&&BARE_RX_ONLY_RE.test(s)&&(ALLERGY_MAP.some(([re])=>re.test(out[out.length-1]))||MULTI_ALG_PHRASE_RE.test(out[out.length-1]))){
      out[out.length-1]=out[out.length-1]+' and '+s;
     }else out.push(s);
    }
    const finalOut=[];
    for(let seg of out){
     for(let k=0;k<4;k++){
      let splitAt=-1,sepLen=0;
      const re=/\s+(?:and|but|although|though)\s+/gi;let m;
      while((m=re.exec(seg))){
       const right=seg.slice(m.index+m[0].length).trim();
       if(peelLeadParenAlgs(right).algs.length>0){splitAt=m.index;sepLen=m[0].length;break;}
      }
      if(splitAt<=0)break;
      const left=seg.slice(0,splitAt).trim();
      if(left)finalOut.push(left);
      seg=seg.slice(splitAt+sepLen).trim();
     }
     if(seg)finalOut.push(seg);
    }
    return finalOut;
   };
   const BUT_REACT_RE=new RegExp('^'+BUT_LEAD_VERB_SRC+BUT_REACT_HEAD_SRC+'(.+)$','i');
   const CAUSE_REACT_RE=new RegExp('^(?:(?:(?:the\\s+)?(?:pt\\.?|patient|he|she|they)\\s+)?(?:reports?|states?|says|noted|notes)(?:\\s+that)?\\s+)?([a-z][a-z0-9\\/-]*(?:\\s+(?:and|or)\\s+[a-z][a-z0-9\\/-]+|(?:\\s+[a-z][a-z0-9-]+){0,2})?)\\s+(?:causes?|caused|gives?(?:\\s+(?:him|her|them|pt\\.?|patient))?|gave(?:\\s+(?:him|her|them|pt\\.?|patient))?|triggers?|triggered|led\\s+to|produces?|produced)\\s+'+RX_MOD_SRC+'((?:'+REACT_SRC+'|'+RX_EXTRA_SRC+'|reactions?)(?:(?:\\s*(?:\\/|&)\\s*|\\s+(?:and|or)\\s+)'+RX_MOD_SRC+'(?:'+REACT_SRC+'|'+RX_EXTRA_SRC+'|reactions?))?)(?:\\s+'+TAIL_TIME_SRC+')*\\.?$','i');
   const DOSE_DASH_REACT_RE=new RegExp('^([a-z][a-z0-9\\/-]*(?:\\s+[a-z][a-z0-9-]+){0,2})(?:\\s+\\d+(?:\\.\\d+)?\\s*(?:mg|mcg|[µu]g|gm?|units?|iu))?\\s*[-–—:]\\s*(?:(?:has\\s+had|had|has|have|caused|causes|gives?|gave)\\s+)?'+RX_MOD_SRC+'((?:'+REACT_SRC+'|'+RX_EXTRA_SRC+'|reactions?)(?:(?:\\s*(?:\\/|&)\\s*|\\s+(?:and|or)\\s+)'+RX_MOD_SRC+'(?:'+REACT_SRC+'|'+RX_EXTRA_SRC+'|reactions?))?)(?:\\s+'+TAIL_TIME_SRC+')*\\.?$','i');
   const BODY_PART_RE=/^(?:face|facial|lip|lips|tongue|throat|mouth|oral|eye|eyes|eyelid|eyelids|skin|arm|arms|leg|legs|hand|hands|foot|feet|chest|back|neck|trunk|abdomen|body)$/i;
   const NON_ALG_SUBJ_RE=/\b(?:stress|anxiety|heat|sun|exercise|sweat|pressure|water|abscess|infection|trauma|injury|surgery|extraction|procedure|dental\s+(?:work|visit|procedure|extraction)|tooth|teeth|fever|illness|virus|viral|asthma|copd|gerd|reflux|hypertension|diabetes|cancer|smoking|skin\s+exam|exam|hpi|ros|pe|assessment|plan|eczema|psoriasis|lupus|rosacea|acne|cellulitis|urticaria|allergy|allergies|history|hx)\b|\bcold\b(?!\s+(?:meds?|medicine|medication|pills?|remedy))|\bpain\b(?!\s+(?:meds?|medication|pills?|reliever))|\bshingles\b(?!\s+vaccin)|(?<!contact\s)\bdermatitis\b|\balcohol\b(?!\s+(?:wipes?|pads?|swabs?|prep))/i;
   const ACEI_DRUG_RE=/\b(?:lisinopril|zestril|prinivil|enalapril|vasotec|ramipril|altace|benazepril|lotensin|captopril|capoten|fosinopril|monopril|quinapril|accupril|perindopril|aceon|trandolapril|mavik|moexipril|univasc|entresto|sacubitril|losartan|cozaar|valsartan|diovan|irbesartan|avapro|olmesartan|benicar|telmisartan|micardis|candesartan|atacand|azilsartan|edarbi|ace[- ]?i(?:nhibitor)?s?|arbs?)\b/i;
   const COMBO_SLASH_RE=/\b(?:(?:lisinopril|enalapril|benazepril|captopril|fosinopril|quinapril|ramipril|losartan|valsartan|irbesartan|olmesartan|telmisartan|candesartan|azilsartan)\s*\/\s*(?:hctz|hydrochlorothiazide|amlodipine)|sacubitril\s*\/\s*valsartan|(?:amoxicillin|ampicillin|piperacillin|ticarcillin)\s*\/\s*(?:clavulanate|sulbactam|tazobactam)|trimethoprim\s*\/\s*sulfamethoxazole)\b/gi;
   const isParenAlgName=name=>{
    const n=String(name||'').trim();
    if(!n||n.split(/\s+/).length>3)return false;
    if(REACT_ONLY_RE.test(n))return false;
    if(/^(?:had|has|have|got|gets|developed|develops|reports?|takes?|taking|uses|using|on|a|an|the|severe|mild|moderate|allergic|adverse|anaphylac\w*|anaphylax\w*|reaction|no|not|denies|denied|without|never|tolerat\w*)\b/i.test(n))return false;
    if(NON_ALG_SUBJ_RE.test(n)||hasVitalOrAirway(n))return false;
    return ALLERGY_MAP.some(([re])=>re.test(n))||MULTI_ALG_PHRASE_RE.test(n)||AI_ALLERGY.has(n.toLowerCase())||isInlineBareDrug(n)||!hasNonAlgClinical(n);
   };
   const isParenRx=(name,inner)=>isAnyReaction(inner)||(ACEI_DRUG_RE.test(name)&&/\bcough\b/i.test(inner));
   const peelLeadParenAlgs=str=>{
    let cur=String(str||'').trim();
    const algs=[];
    while(cur){
     const m=cur.match(/^([a-z][a-z0-9\/ -]{1,35}?)\s*\(([^()]+)\)(.*)$/i);
     if(!m)break;
     const name=m[1].trim(),inner=m[2].trim(),rest=m[3].trim();
     if(!isParenAlgName(name)||!isParenRx(name,inner))break;
     algs.push(`${name} (${inner})`);
     const nextM=rest.match(/^(?:,\s*(?:and\s+)?|and\s+)(.+)$/i);
     if(nextM){
      const nextCand=nextM[1].trim();
      const nm=nextCand.match(/^([a-z][a-z0-9\/ -]{1,35}?)\s*\(([^()]+)\)/i);
      if(nm&&isParenAlgName(nm[1].trim())&&isParenRx(nm[1].trim(),nm[2].trim())){cur=nextCand;continue;}
      return {algs,rest:nextCand,sep:'and'};
     }
     return {algs,rest:rest.replace(/^\s*(?:[-–—]\s*|\bbut\b\s*)/i,'').trim(),sep:''};
    }
    return {algs,rest:cur,sep:''};
   };
   const splitAgList=raw=>{
    const prot=String(raw||'').replace(COMBO_SLASH_RE,m=>m.replace(/\s*\/\s*/g,'\uE001'));
    return prot.split(/\s+(?:and|or)\s+|\s*(?:\/|&)\s*/i).map(s=>stripButTail(s.replace(/\uE001/g,'/'))).filter(Boolean);
   };
   const splitButReact=seg=>{
    const s=String(seg||'').trim();
    if(!s||FOR_REACT_RE.test(s))return null;
    if(isRelativeAllergyClause(s))return {algs:[],clin:[],detail:'',fhx:true};
    if(isTolOrNegRx(s))return null;
    const intolM=s.match(INTOL_BUT_RE);
    if(intolM){
     const rm=intolM[1].match(/^(.+?)\s+(?:because(?:\s+of)?|due\s+to|secondary\s+to|given|while)\s+(.+)$/i);
     const drugPart=rm?rm[1].trim():intolM[1].trim();
     const reasonPart=rm?rm[2].trim():'';
     if(reasonPart&&!isAnyReaction(reasonPart)){
      return {algs:[],clin:[reasonPart],detail:''};
     }
     const agParts=splitAgList(drugPart);
     const okAlgs=agParts.filter(ag=>ALLERGY_MAP.some(([re])=>re.test(ag))||MULTI_ALG_PHRASE_RE.test(ag)||AI_ALLERGY.has(ag.toLowerCase())||(isInlineBareDrug(ag)&&!isNonAlgFinding(ag)));
     if(okAlgs.length)return {algs:okAlgs,clin:[],detail:''};
     return null;
    }
    let rxWord='',linkWord='with',agRaw='',fromDash=false,fromCause=false;
    const rm=s.match(BUT_REACT_RE);
    if(rm){
     rxWord=rm[1];linkWord=rm[2].trim().toLowerCase();agRaw=rm[3].trim();
     if(/\b(?:sensitivit(?:y|ies)|sensitive|reacts?|reacted)\b/i.test(rxWord)&&linkWord!=='to')return null;
    }else{
     const cm=s.match(CAUSE_REACT_RE);
     if(cm){agRaw=cm[1].trim();rxWord=cm[2];linkWord='with';fromCause=true;}
     else{
      const dm=s.match(DOSE_DASH_REACT_RE);
      if(dm){agRaw=dm[1].trim();rxWord=dm[2];linkWord='with';fromDash=true;}
      else return null;
     }
    }
    const isBareOn=linkWord==='on';
    const isAngio=/\bangioedema\b/i.test(rxWord);
    const isImmunRx=IMMUN_REACT_RE.test(rxWord)||/\b(?:anaphylac|anaphylax|bronchospasm|wheez|reaction|sensitiv|react|throat\s+clos|trouble\s+breath|difficulty\s+breath|cardiac\s+arrest|contact\s+dermatitis)/i.test(rxWord);
    const isStrongImmun=/\b(?:hives|rash|urticaria|anaphylac|anaphylax|bronchospasm|reaction|throat\s+clos|trouble\s+breath|difficulty\s+breath|cardiac\s+arrest)/i.test(rxWord);
    const detail=fromDash&&!/\b(?:anaphylac|anaphylax)\b/i.test(rxWord)?rxWord.trim():'';
    const agParts=splitAgList(agRaw);
    if(!agParts.length)return null;
    const isAlgAg=(ag,solo)=>{
     if(!ag||REACT_ONLY_RE.test(ag)||BODY_PART_RE.test(ag))return false;
     if(isAngio&&ACEI_DRUG_RE.test(ag))return false;
     if(ALLERGY_MAP.some(([re])=>re.test(ag))||MULTI_ALG_PHRASE_RE.test(ag))return true;
     if(isBareOn)return false;
     if(!isImmunRx)return false;
     if(AI_ALLERGY.has(ag.toLowerCase())&&!hasNonAlgClinical(ag))return true;
     if(isInlineBareDrug(ag)){
      if(!hasNonAlgClinical(ag))return true;
      return solo&&isStrongImmun;
     }
     if((fromCause||fromDash)&&isStrongImmun&&!NON_ALG_SUBJ_RE.test(ag)&&!hasNonAlgClinical(ag)&&!/^(?:no|not|he|she|they|it|this|that|pt|patient)$/i.test(ag))return true;
     if(/\bcontact\s+dermatitis\b/i.test(rxWord)&&!NON_ALG_SUBJ_RE.test(ag)&&!hasNonAlgClinical(ag))return true;
     return false;
    };
    if(isAngio&&agParts.some(ag=>ACEI_DRUG_RE.test(ag))){
     const algs=[],clin=[];
     agParts.forEach(ag=>{
      if(ACEI_DRUG_RE.test(ag))clin.push(`angioedema with ${ag}`);
      else if(isAlgAg(ag,false))algs.push(ag);
      else clin.push(ag);
     });
     return algs.length||clin.length?{algs,clin,detail}:null;
    }
    if(agParts.every(ag=>isAlgAg(ag,agParts.length===1)))return {algs:agParts,clin:[],detail};
    if(agParts.length>1&&isAlgAg(agParts[0],true)){
     const cut=agParts.findIndex((ag,i)=>i>0&&!isAlgAg(ag,false));
     if(cut>=1)return {algs:agParts.slice(0,cut),clin:agParts.slice(cut),detail};
    }
    if(fromCause||fromDash)return {algs:[],clin:[s],detail:'',nonAlg:true};
    return null;
   };
   const splitTrailingClin=seg=>{
    let cur=String(seg||'').trim();const clin=[];
    cur=cur.replace(/\s*\(([^()]+)\)\s*\.?$/,(m,inner)=>{
     const t=inner.trim();
     if(isInlineClinClause(t)||isTolOrNegRx(t)||((hasClinicalItem(t,false)||hasVitalOrAirway(t))&&!ANAPH_RE.test(t)&&!REACT_IN_RE.test(t))){clin.push(t);return '';}
     return m;
    }).trim();
    const wm=cur.match(/^(.+?)\s+(?:while\s+(?:(?:(?:the\s+)?(?:pt\.?|patient|he|she|they)\s+)?(?:(?:is|was|are|were)\s+)?(?:(?:currently|still|also|now)\s+)?(?:takes?|taking|on\b|uses?|using|receiv(?:es?|ing)|pregnant\b))|whereas)\s*(.*)$/i);
    if(wm){
     const left=wm[1].trim(),afterWhile=cur.slice(wm[1].length).replace(/^\s*(?:while|whereas)\s+/i,'').trim();
     const leftHasAlg=!!splitButReact(left)||ALLERGY_MAP.some(([re])=>re.test(left))||MULTI_ALG_PHRASE_RE.test(left);
     const rightIsClinMed=(hasNonAlgClinical(afterWhile)&&!ALLERGY_MAP.some(([re])=>re.test(afterWhile)))||/\bpregnant\b/i.test(afterWhile);
     if(leftHasAlg||rightIsClinMed){
      clin.push(afterWhile);
      cur=left;
     }
    }
    for(let di=0;di<3;di++){
     const dm=cur.match(/^(.+)\s+[-–—]\s+((?:(?!\s[-–—]\s).)+)$/);
     if(!dm)break;
     const right=dm[2].trim();
     if(isRelativeHistoryClause(right)){
      if(isPosFamilyMH(right))clin.unshift('family history of malignant hyperthermia');
      cur=dm[1].trim();
     }else if(!splitButReact(right)&&!isAnyReaction(right)&&(isInlineClinClause(right)||hasNonAlgClinical(right)||hasClinicalItem(right,false)||isTolOrNegRx(right))){
      clin.unshift(right);cur=dm[1].trim();
     }else break;
    }
    return {main:cur,clin};
   };
   const isPureParenAlgList=s=>{const p=peelLeadParenAlgs(s);return p.algs.length>0&&!p.rest;};
   const extractFallbackAllergens=seg=>{
    const s=String(seg||'').trim();
    if(!s||FOR_REACT_RE.test(s)||isRelativeAllergyClause(s)||isTolOrNegRx(s))return null;
    if(isPureParenAlgList(s))return null;
    if(/^(?:(?:the\s+)?(?:pt\.?|patient|he|she|they)\s+)?(?:no|not|denies|denied|without|negative|never|[a-z]+n['’]t)\b/i.test(s)&&!INTOL_BUT_RE.test(s))return null;
    const hasRxCue=isAnyReaction(s)||/\b(?:reacts?|reacted|sensitiv\w*|allerg\w*|swelling)\b/i.test(s)||INTOL_BUT_RE.test(s);
    if(!hasRxCue&&(PAST_USE_LEAD_RE.test(s)||/\b\d+(?:\.\d+)?\s*(?:mg|mcg|[µu]g|gm?|units?|iu)\b/i.test(s)))return null;
    if(/^(?:(?:the\s+)?(?:pt\.?|patient|he|she|they)\s+)?(?:(?:also|currently|now|still)\s+)?(?:takes?|taking|uses|using|on\b|is\s+on|was\s+on|started|prescribed|receiv(?:es?|ing)|tolerates?)\b/i.test(s))return null;
    const found=[],seen=new Set();
    for(const [re,canon] of ALLERGY_MAP){
     const g=new RegExp(re.source,'gi');let mm;
     while((mm=g.exec(s))){
      const pre=s.slice(0,mm.index);
      if(/\b(?:no|not|denies|denied|without|negative\s+for|tolerat\w*|takes?|taking|on)\s+(?:(?:any|a|an|daily|baby|low[- ]?dose)\s+)*$/i.test(pre)&&!(isAnyReaction(pre)||/\b(?:reacts?|reacted|sensitiv\w*|allerg\w*|swelling)\b/i.test(pre)))continue;
      if(!hasRxCue&&hasNonAlgClinical(mm[0]))continue;
      if(!seen.has(canon)){seen.add(canon);found.push(mm[0]);}
     }
    }
    if(!found.length){
     const gm=new RegExp('\\b('+MULTI_ALG_PHRASE_SRC+')\\b','gi');let mm;
     while((mm=gm.exec(s))){
      const k=mm[1].toLowerCase();
      if(!seen.has(k)){seen.add(k);found.push(mm[1]);}
     }
    }
    if(!found.length&&hasRxCue){
     for(const m of s.matchAll(/\b([a-z][a-z0-9-]+)\b/gi)){
      const w=m[1],wl=w.toLowerCase();
      if(!aiDrugWord(w)||hasNonAlgClinical(w)||ACEI_DRUG_RE.test(w))continue;
      const pre=s.slice(0,m.index);
      if(!/\b(?:with|to|from|after|due\s+to|secondary\s+to|because\s+of)\s+$/i.test(pre)||/\b(?:treated|managed|reversed|controlled|responded|resolved|relieved|improved|helped|aborted|stopped|cleared|subsided)\s+with\s+$/i.test(pre))continue;
      if(/^(?:epinephrine|epipen|diphenhydramine|benadryl)$/i.test(w)&&/\bwith\s+$/i.test(pre)&&/\b(?:anaphylac\w*|anaphylax\w*|hives|swelling|angioedema)\b/i.test(pre))continue;
      if(!seen.has(wl)){seen.add(wl);found.push(w);}
     }
    }
    if(!found.length)return null;
    let rem=s;
    found.forEach(w=>{rem=rem.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'),' ');});
    const clin=[];
    if(/\b(?:angioedema|wheez\w*|bronchospasm|stridor)\b/i.test(rem)||hasNonAlgClinical(rem.replace(/\b(?:anaphylac\w*|anaphylax\w*|hives|rash|urticaria|swelling)\b/gi,' ')))clin.push(rem.replace(/\s+/g,' ').trim());
    const spRxM=found.length===1&&s.match(/^([a-z][a-z0-9-]+)\s+(hives|rash|urticaria|nausea|vomiting|swelling|itching|diarrhea|dizziness|cough)$/i);
    const detail=spRxM&&spRxM[1].toLowerCase()===found[0].toLowerCase()?spRxM[2]:'';
    return {algs:found,clin,detail};
   };
   const isButReactSeg=seg=>{const t=splitTrailingClin(seg);return !!splitButReact(t.main)||!!extractFallbackAllergens(t.main);};
   const CHART_ADMIN_RE=/^(?:(?:(?:the\s+)?(?:pt\.?|patient|he|she|they)\s+)?(?:has|have|had|is|was)\s+)?(?:documented|confirmed|verified)\s+(?:(?:informed|written|verbal|signed)\s+)?(?:consent|ride\s+home|escort|driver|transport\w*|obesity|obese|fasting|diet|weight|height|ekg|ecg|cxr|x-?ray|imaging|insurance|copay|paperwork|npo|smoker|full\s+code)\b/i;
   const RESCUE_DRUG_SRC='(?:epinephrine|epi|epipen|benadryl|diphenhydramine|albuterol|steroids?|prednisone|solu[- ]?medrol|methylprednisolone|hydrocortisone|dexamethasone|famotidine|pepcid|cetirizine|zyrtec|loratadine|antihistamines?|glucagon|o2|oxygen|iv\\s+fluids?)';
   const RESCUE_TX_RE=new RegExp('\\b(?:treated|managed|reversed|controlled|responded|resolved|relieved|improved|helped|aborted|stopped|cleared|subsided|requiring|needed|needing|given|received)\\s+(?:with\\s+)?'+RESCUE_DRUG_SRC+'(?:(?:\\s*,\\s*(?:and\\s+)?|\\s+(?:and|or)\\s+|\\s*\\/\\s*)'+RESCUE_DRUG_SRC+')*\\b','gi');
   const RX_RULEDOUT_RE=/\b(?:anaphylac\w*|anaphylax\w*|hives|rash|swelling|angioedema|allerg(?:y|ies|ic)|reactions?)\s+(?:is\s+|was\s+)?(?:ruled\s+out|excluded|disproved|disproven|negative|absent|denied)\b/i;
   const isSameAlgContradict=seg=>{
    const s=String(seg||'').trim();
    if(!s||isRelativeAllergyClause(s)||isTolOrNegRx(s))return false;
    if(/^(?:(?:the\s+)?(?:pt\.?|patient|he|she|they)\s+)?(?:no|not|denies|denied|without|never|negative|[a-z]+n['’]t)\b/i.test(s))return false;
    if(RX_RULEDOUT_RE.test(s))return false;
    if(/^(?:(?:has|have|had|reports?|with)\s+)?shortness\s+of\s+breath\b/i.test(s))return false;
    if(/\b(?:due\s+to|secondary\s+to|because\s+of|from)\s+(?!it\b|this\b|that\b|them\b)/i.test(s))return false;
    const onM=s.match(/\bon\s+([a-z][a-z0-9-]*)\b/i);
    if(onM&&(BODY_PART_RE.test(onM[1])||isInlineBareDrug(onM[1])||ACEI_DRUG_RE.test(onM[1])))return false;
    const hasRxCue=(
     /\b(?:hives|rash|urticaria|swelling|angioedema|anaphylac\w*|anaphylax\w*|bronchospasm|wheezing)\b/i.test(s)||
     new RegExp('\\b(?:'+RX_EXTRA_SRC+')\\b','i').test(s)||
     /\b(?:severe|allergic|adverse|bad|terrible|near[- ]?fatal|life[- ]?threatening)\s+reactions?\b/i.test(s)
    );
    const hasTestCue=(
     /\b(?:positive|reactive)\s+(?:patch|skin|prick|ige|rast|challenge|blood)(?:\s+test(?:ing)?)?\b/i.test(s)||
     /\b(?:patch|skin|prick|ige|rast|challenge|blood)(?:\s+test(?:ing)?)?\s+(?:is\s+|was\s+)?(?:positive|pos\b|reactive)\b/i.test(s)||
     /\b(?:confirmed|documented|verified)\s+(?:by|on|with)\s+(?:patch|skin|prick|ige|rast|challenge|blood)\s+test(?:ing|s)?\b/i.test(s)
    );
    const hasChartCue=(
     /\b(?:documented|confirmed|verified|charted|proven)\b/i.test(s)||
     /\b(?:per|in|listed\s+in)\s+(?:the\s+)?(?:allergist|pcp|chart|records?|hospital\s+records?|emr|ehr|epic|md|dr\.?)\b/i.test(s)
    );
    if(!hasRxCue&&!hasTestCue&&!hasChartCue)return false;
    if(!hasRxCue&&/\b(?:negative|neg\b|nkda|nka|in\s+error|error|delabel(?:ed|led|ing)?|disproved|disproven|ruled\s+out|resolved|outgrown|outgrew|toleran(?:ce|t)|false\s+positive|unlikely|absent|none)\b/i.test(s))return false;
    if(!hasRxCue&&!hasTestCue&&CHART_ADMIN_RE.test(s))return false;
    if(/\b(?:positive|confirmed|documented)\s+(?:for\s+)?(?:strep|covid|mrsa|flu|influenza|rsv|tb|hiv|hbv|hcv|uti|infection|abscess|cancer|tumor)\b/i.test(s))return false;
    const stripped=s
     .replace(RESCUE_TX_RE,' ')
     .replace(/\b(?:angioedema|anaphylac\w*|anaphylax\w*|bronchospasm|wheezing|hives|rash|urticaria|swelling|throat|clos(?:ing|ed)|trouble|difficulty|breathing|cardiac\s+arrest|facial|face|lip|lips|tongue|epinephrine|epi|epipen|allergist|pcp|chart|records?|hospital|office|emr|ehr|epic|skin|blood|patch|prick|ige|rast|challenge|test(?:ing)?|positive|reactive|documented|confirmed|reported|noted|verified|charted|proven|listed|intolerance|severe|reaction|reactions|referral|medical|history|form|forms|letter|clearance|follow[- ]?up)\b/gi,' ')
     .replace(/(?<!difficult\s)\bintubat\w*\b/gi,' ')
     .trim();
    if(stripped&&(hasNonAlgClinical(stripped)||hasClinicalItem(stripped,false)||(stripped.match(/[a-z][a-z0-9-]+/gi)||[]).some(w=>aiDrugWord(w))))return false;
    return true;
   };
   const resolveDeniedButExcept=body=>{
    const bSegs=splitButClauses(body);
    let reinstate=false,handledAny=false,contradictedAnaph=false;
    const altAlgs=[],clinOut=[];
    for(let rawSeg of bSegs){
     const peel=peelLeadParenAlgs(rawSeg);
     if(peel.algs.length){
      handledAny=true;
      peel.algs.forEach(a=>altAlgs.push(a));
      if(!peel.rest)continue;
      const sub=peel.rest.replace(/^while\s+(?=on\b|taking\b|using\b|receiving\b)/i,'').trim();
      const subIsBareAlg=peel.sep==='and'&&!/\band\b/i.test(sub)&&!MED_REGIMEN_RE.test(sub)&&!isInlineClinClause(sub)&&!isTolOrNegRx(sub)&&!isRelativeHistoryClause(sub)&&!/\d/.test(sub)&&(INLINE_ALG_NAME_ONLY_RE.test(sub)||MULTI_ALG_PHRASE_RE.test(sub)||AI_ALLERGY.has(sub.toLowerCase()));
      if(subIsBareAlg){
       altAlgs.push(sub);
       continue;
      }
      rawSeg=sub;
     }
     const {main:seg,clin:trailClin}=splitTrailingClin(rawSeg);
     if(isRelativeHistoryClause(seg)){
      handledAny=true;
      if(isPosFamilyMH(seg))clinOut.push('family history of malignant hyperthermia');
     }else if(isTolOrNegRx(seg)){
      handledAny=true;
      clinOut.push(seg);
     }else if(INLINE_ALG_RE.test(seg)){
      clinOut.push(seg);handledAny=true;
     }else{
      const sp=splitButReact(seg);
      if(sp){
       handledAny=true;
       if(sp.algs.length){
        const segAnaph=hasUnnegAnaph(seg);
        sp.algs.forEach(a=>altAlgs.push(segAnaph?`${a} (anaphylaxis)`:(sp.detail?`${a} (${sp.detail})`:a)));
       }
       sp.clin.forEach(c=>clinOut.push(c));
      }else{
       const fb=extractFallbackAllergens(seg);
       if(fb){
        handledAny=true;
        const segAnaph=hasUnnegAnaph(seg);
        fb.algs.forEach(a=>altAlgs.push(segAnaph?`${a} (anaphylaxis)`:(fb.detail?`${a} (${fb.detail})`:a)));
        fb.clin.forEach(c=>clinOut.push(c));
       }else if(isSameAlgContradict(seg)){
        reinstate=true;handledAny=true;
        if(hasUnnegAnaph(seg))contradictedAnaph=true;
        const noTxSeg=seg.replace(RESCUE_TX_RE,' ').replace(/\s+/g,' ').trim();
        if(hasNonAlgClinical(noTxSeg)||/\b(?:wheez\w*|bronchospasm|angioedema|stridor|dyspnea)\b/i.test(noTxSeg))clinOut.push(noTxSeg);
       }else if(RX_RULEDOUT_RE.test(seg)&&!hasNonAlgClinical(seg.replace(/\b(?:anaphylac\w*|anaphylax\w*|hives|rash|urticaria|swelling|angioedema)\b/gi,' '))){
        handledAny=true;
       }else{
        clinOut.push(seg);
       }
      }
     }
     trailClin.forEach(c=>clinOut.push(c));
    }
    return {reinstate,handledAny,contradictedAnaph,altAlgs,clinOut};
   };
   const matchInlineNameSpan=str=>{
    const re=/\ballerg(?:y|ies)\b(?!\s+to\b)/gi;let m;
    while((m=re.exec(str))){
     const preStr=str.slice(0,m.index);
     const toks=[];let curPos=preStr.length;
     const multiPullRe=new RegExp('(?:^|[\\s,;(\\/])('+MULTI_ALG_PHRASE_SRC+')(\\s*)$','i');
     const pullTok=s=>{
      const mm=s.match(multiPullRe);
      if(mm)return {w:mm[1],start:s.length-mm[1].length-mm[2].length};
      const tm=s.match(/(?:^|[\s,;(\/])([a-z][a-z0-9-]*)(\s*)$/i);
      return tm?{w:tm[1],start:s.length-tm[1].length-tm[2].length}:null;
     };
     const t1=pullTok(preStr);
     if(!t1||!isInlineAllergenTok(t1.w))continue;
     toks.unshift(t1);curPos=t1.start;
     for(let k=0;k<6;k++){
      const before=preStr.slice(0,curPos);
      const sepM=before.match(/(\s*(?:,\s*(?:and|or|nor)\b|,|\/|\band\b|\bor\b|\bnor\b)\s*)$/i);
      if(!sepM)break;
      const beforeSep=before.slice(0,before.length-sepM[0].length);
      const tp=pullTok(beforeSep);
      if(!tp||!isInlineAllergenTok(tp.w))break;
      const beforePrev=beforeSep.slice(0,tp.start);
      if(/\b(?:takes?|taking|uses|using|on|is\s+on|was\s+on|receiv(?:es?|ing)|started|prescribed|anticoagulated\s+with|treated\s+with)(?:\s+(?:daily|chronic|low[- ]?dose|baby|oral|po|iv|prn|home|regular|a|an))*\s*$/i.test(beforePrev))break;
      toks.unshift(tp);curPos=tp.start;
     }
     let spanStart=curPos;
     const modM=preStr.slice(0,spanStart).match(/\b(?:(?:severe|mild|moderate|known|drug|drugs|med|meds|medication|medications|food|foods|environmental|seasonal|material|other)(?:\s*(?:,|\/|\band\b|\bor\b|\bnor\b)\s*|\s+))+$/i);
     if(modM)spanStart-=modM[0].length;
     let isPreNeg=false;
     const negM=preStr.slice(0,spanStart).match(new RegExp('\\b(?:(?:(?:the\\s+)?(?:pt\\.?|patient|he|she|they)\\s+)?(?:(?:has|have|had|with|reports?|does|did|do)\\s+)?(?:no\\s+longer(?:\\s+(?:has|have|had|with|reports?))?|no|not(?:\\s+have)?|denies|denied|without|negative\\s+for|never(?:\\s+(?:had|experienced))?|[a-z]+n[\'’]t(?:\\s+have)?)\\s+(?!outgrow\\w*\\b|outgrew\\b|resolv\\w*\\b)'+INLINE_NEG_MOD_SRC+')$','i'));
     if(negM){spanStart-=negM[0].length;isPreNeg=true;}
     const afterEnd=str.slice(m.index+m[0].length);
     const postNegM=afterEnd.match(new RegExp('^'+INLINE_POST_NEG_SRC,'i'));
     const bodyStr=str.slice(curPos,m.index+m[0].length);
     const afterNeg=postNegM?afterEnd.slice(postNegM[0].length):afterEnd;
     let effPreNeg=isPreNeg,effPostNeg=!!postNegM,contradictedAnaph=false,altAlgs=[],clinOut=[],consumeAll=false;
     if(effPreNeg||effPostNeg){
      const butM=afterNeg.match(/^\s+(?:but|except(?:\s+for)?)\s+(.+)$/i);
      if(butM){
       const rv=resolveDeniedButExcept(butM[1].trim());
       if(rv.handledAny){
        consumeAll=true;
        altAlgs=rv.altAlgs;clinOut=rv.clinOut;contradictedAnaph=rv.contradictedAnaph;
        if(rv.reinstate){effPreNeg=false;effPostNeg=false;}
       }
      }
     }
     const spanEnd=consumeAll?str.length:(m.index+m[0].length+(effPostNeg&&postNegM?postNegM[0].length:0));
     return {index:spanStart,end:spanEnd,raw:str.slice(spanStart,spanEnd),body:bodyStr,isPreNeg:effPreNeg,isPostNeg:effPostNeg,contradictedAnaph,altAlgs,clinOut};
    }
    return null;
   };
   const splitInlineAlgTail=tail=>{
    const isClinSeg=(s,prevHasParen)=>isInlineClinClause(s)||INLINE_ALG_RE.test(s)||hasVitalOrAirway(s)||(prevHasParen&&!ALLERGY_MAP.some(([re])=>re.test(s))&&isNonAlgFinding(s)&&!REACT_IN_RE.test(s)&&!ANAPH_RE.test(s))||(!ALLERGY_MAP.some(([re])=>re.test(s))&&!isInlineBareDrug(s)&&!REACT_ONLY_RE.test(s)&&!/^(?:shellfish|peanut|eggs?|milk|soy|wheat|tree\s+nuts?|bee\s+stings?)\b/i.test(s)&&hasClinicalItem(s,false));
    const segs=tail.split(/\s+(?:and|but)\s+/i);
    if(segs.length>=2){
     const prevHasParen=/\([^)]+\)/.test(segs[0]);
     const ci=segs.findIndex((s,i)=>i>0&&isClinSeg(s,prevHasParen));
     if(ci>=1)return [segs.slice(0,ci).join(' and ').trim(),segs.slice(ci).join(' and ').trim()];
    }
    const wm=tail.match(/^(.+?)\s+with\s+(.+)$/i);
    if(wm&&!/\b(?:anticoagulated|treated|managed|controlled|complicated|presenting|associated|diagnosed)\s*$/i.test(wm[1])&&isClinSeg(wm[2],false)&&!REACT_IN_RE.test(wm[2])&&!ANAPH_RE.test(wm[2]))return [wm[1].trim(),wm[2].trim()];
    return [tail,''];
   };
   const cutDetailTail=after=>{
    const pm=after.match(/^\s*\(([^()]+)\)/);
    if(pm){
     const inner=pm[1].trim();
     if(!/^(?:takes?|taking|uses|using|on|has|have)\b/i.test(inner)&&(!hasClinicalItem(inner,false)||ANAPH_RE.test(inner)||REACT_IN_RE.test(inner)))return [pm[0],after.slice(pm[0].length)];
     return ['',after];
    }
    const dm=after.match(/^\s*[-–—:]\s*([^,;()\n]+)/);
    if(dm){
     const dtxt=dm[1].trim();
     const cutClin=dtxt.split(/\s+(?:and|but|with)\s+(?=(?:takes?|taking|on|has|have)\b)/i)[0].trim();
     if(!/^(?:takes?|taking|uses|using|on|has|have)\b/i.test(cutClin)&&(!hasClinicalItem(cutClin,false)||ANAPH_RE.test(cutClin)||REACT_IN_RE.test(cutClin))){
      const consumed=dm[0].slice(0,dm[0].indexOf(dtxt)+cutClin.length);
      return [consumed,after.slice(consumed.length)];
     }
    }
    return ['',after];
   };
   const normAlgSep=s=>String(s||'').replace(/\s+(?:or|nor)\s+/gi,', ');
   const normSentence=sentence
    .replace(/\b(nkda|nka|(?:no|denies|denied|without|negative\s+for)(?:\s+(?:any|all|known|other|drug|medication|med|food))*\s+allerg(?:y|ies))\s*,\s*(but(?:\s+for)?|except(?:\s+for)?|other\s+than)\b/gi,'$1 $2')
    .replace(/(\ballerg(?:y|ies)\b(?:\s*[:\-–—?]\s*(?:no|none|negative|neg|denied|false|n\/a)|\s*:\s*negative\s+(?:rast|ige|workup|eval(?:uation)?|challenge|results?)|\s+(?:denied(?:\s+by\s+(?:pt\.?|patient|self|parent|mother|father|family|chart|records?))?|ruled\s+out(?:\s+(?:by|on)\s+(?:testing|tests?|labs?|workup|allergist|challenge|oral\s+challenge|rast|ige))?|negative|neg|absent|unlikely|none)))\s*,\s*(but\b|except(?:\s+for)?\b)/gi,'$1 $2')
    .replace(/(\b(?:no\s+longer(?:\s+(?:has|have|had))?|no|not(?:\s+have)?|denies|denied|without|negative\s+for|never|[a-z]+n['’]t(?:\s+have)?)\b[^,;.]*?\ballerg(?:y|ies)\b)\s*,\s*(but\b|except(?:\s+for)?\b)/gi,'$1 $2')
    .replace(/(\b(?:no\s+longer(?:\s+(?:has|have|had))?|no|not(?:\s+have)?|denies|denied|without|negative\s+for|never|[a-z]+n['’]t(?:\s+have)?)\b[^,;.]*?\ballerg(?:y|ies|ic)\s+to\s+[^,;.]+?)\s*,\s*(but\b|except(?:\s+for)?\b)/gi,'$1 $2');
   const rawChunks=normSentence.split(/(?<!\d),|,(?!\d)|\s+\+\s+/).map(x=>x.trim()).filter(Boolean);
   const NEG_CHUNK_RE=/^(?:(?:(?:the\s+)?(?:pt\.?|patient|he|she|they)\s+)?(?:(?:has|have|had|does|did|do)\s+)?(?:no\s+longer(?:\s+(?:has|have|had|with|reports?|allergic\s+to))?|no|not(?:\s+have)?|denies|denied|without|negative(?:\s+for)?|never|[a-z]+n['’]t(?:\s+have)?)\b)/i;
   const isPureCommaAllergen=t=>{
    const s=String(t||'').trim();
    if(!s||/[:]/.test(s)||/^(?:alcohol|tobacco|smoking|smoke|etoh|drugs?|meds?|medications?|food|foods)$/i.test(s))return false;
    if(!isInlineAllergenTok(s))return false;
    if(!(INLINE_ALG_NAME_ONLY_RE.test(s)||MULTI_ALG_PHRASE_RE.test(s)||AI_ALLERGY.has(s.toLowerCase())||/^alpha[- ]?gal$/i.test(s)))return false;
    return !isNonAlgFinding(s);
   };
   const isMidCommaAllergen=t=>{
    const s=String(t||'').trim();
    if(!s||/[:]/.test(s)||/^(?:alcohol|tobacco|smoking|smoke|etoh|drugs?|meds?|medications?|food|foods)$/i.test(s))return false;
    if(!isInlineAllergenTok(s))return false;
    return isPureCommaAllergen(s)||ALLERGY_MAP.some(([re])=>re.test(s))||(aiDrugWord(s)&&!isNonAlgFinding(s));
   };
   const mergedChunks=[];
   for(let ci=0;ci<rawChunks.length;ci++){
    const cur=rawChunks[ci];
    if(mergedChunks.length&&/^[a-z0-9\s\/-]+?\ballerg(?:y|ies)\b(?!\s+to\b)/i.test(cur)&&!NEG_CHUNK_RE.test(cur)){
     const curPostNeg=isInlinePostNegAlg(cur)||/[:\-–—?]\s*(?:no|none|negative|neg|denied|false)\b/i.test(cur);
     const back=[];
     let k=mergedChunks.length-1;
     while(k>=0){
      const prev=mergedChunks[k];
      if(NEG_CHUNK_RE.test(prev)||/^(?:takes?|taking|uses|using|on)\b/i.test(prev))break;
      const prevClean=prev.replace(/^(?:has|have|had|with)\s+/i,'').trim();
      const pToks=prevClean.split(/\s+(?:and|or)\s+|\s*\/\s*/i).map(s=>s.trim()).filter(Boolean);
      if(pToks.length&&pToks.every(isPureCommaAllergen)){
       back.unshift(prev);k--;
      }else if(!curPostNeg&&pToks.length&&pToks.every(isMidCommaAllergen)&&k>0){
       let hasPureLead=false;
       for(let j=k-1;j>=0;j--){
        const bj=mergedChunks[j];
        if(NEG_CHUNK_RE.test(bj)||/^(?:takes?|taking|uses|using|on)\b/i.test(bj))break;
        const bjToks=bj.replace(/^(?:has|have|had|with)\s+/i,'').trim().split(/\s+(?:and|or)\s+|\s*\/\s*/i).map(s=>s.trim()).filter(Boolean);
        if(!bjToks.length)break;
        if(bjToks.every(isPureCommaAllergen)){hasPureLead=true;break;}
        if(!bjToks.every(isMidCommaAllergen))break;
       }
       if(hasPureLead){back.unshift(prev);k--;}
       else break;
      }else break;
     }
     let includeNegHead=false;
     if(/^(?:or|nor)\b/i.test(cur)&&k>=0&&NEG_CHUNK_RE.test(mergedChunks[k])){
      const negTail=mergedChunks[k].replace(NEG_CHUNK_RE,'').replace(/^(?:(?:known|prior|past|any|a|an)\s+)*/i,'').trim();
      if(isPureCommaAllergen(negTail)||ALLERGY_MAP.some(([re])=>re.test(negTail))){
       back.unshift(mergedChunks[k]);k--;includeNegHead=true;
      }
     }
     const orAfterNeg=!includeNegHead&&/^(?:or|nor)\b/i.test(cur)&&k>=0&&NEG_CHUNK_RE.test(mergedChunks[k]);
     const medsOk=!(entry.medHead&&si===0)&&(entry.sec!=='meds'||(k<0&&(si>0||/\ballergies\b/i.test(cur)||back.length>=2)));
     if(back.length&&!orAfterNeg&&medsOk){
      mergedChunks.splice(k+1,back.length,back.join(', ')+', '+cur);
      continue;
     }
    }
    mergedChunks.push(cur);
   }
   const isCatDenyList=w=>/\ballergies\b/i.test(sentence)&&(/^(?:drug|med|medication|food|foods|environmental|seasonal)$/i.test(w)||(/^(?:drugs|meds|medications)$/i.test(w)&&/\b(?:food|foods|environmental|seasonal)\b/i.test(sentence)));
   for(const raw0 of mergedChunks){
    let out=[raw0],deferredDeny=false;
    if(DENY_LEAD_RE.test(raw0)){
     const lead=raw0.match(DENY_LEAD_RE)[0],leadRest=raw0.slice(lead.length).trim().replace(DENY_OBJ_RE,'');
     const hasAlgWord=/\ballerg(?:y|ies|ic)\b/i.test(raw0);
     if(hasAlgWord&&/\b(?:but|except)\b/i.test(leadRest)){
      st={...st,deny:false,denyAlg:false,denyAlgBare:false,algCarry:false};
     }else{
      const d=denyPart(leadRest);
      const isBareAlgLead=!hasAlgWord&&(INLINE_ALG_NAME_ONLY_RE.test(leadRest)||isCatDenyList(leadRest))&&/\ballerg(?:y|ies)\b/i.test(sentence);
      st={...st,deny:!d.stop,denyAlg:!d.stop&&(hasAlgWord||isBareAlgLead),denyAlgBare:!d.stop&&isBareAlgLead,algCarry:false};
      if(d.out.length>1)out=[lead+' '+d.out[0].replace(/^no\s+/i,''),...d.out.slice(1)];
     }
    }else if(/^no\s+(?:(?:any|known|other)\s+)?([a-z]+)$/i.test(raw0)&&isCatDenyList(raw0.match(/^no\s+(?:(?:any|known|other)\s+)?([a-z]+)$/i)[1])){
     st={...st,deny:true,denyAlg:true,denyAlgBare:true,algCarry:false};
    }else if(st.deny){
     const skipDenyAlg=st.denyAlgBare&&(REACT_IN_RE.test(raw0)||ANAPH_RE.test(raw0));
     if((!st.denyAlg||skipDenyAlg)&&INLINE_ALG_RE.test(raw0)){out=[raw0];deferredDeny=!skipDenyAlg;}
     else{const d=denyPart(raw0);out=d.out;st={...st,deny:!d.stop,denyAlg:st.denyAlg&&!d.stop,denyAlgBare:st.denyAlgBare&&!d.stop,algCarry:false};}
    }else if(st.algCarry){
     const bareTok=raw0.replace(/^(?:and|or)\s+/i,'').trim();
     const bareSubs=bareTok.split(/\s+(?:and|or)\s+/i).map(s=>s.trim()).filter(Boolean);
     const carryOk=st.algCarry==='pure'
      ?bareSubs.length&&bareSubs.every(isPureCommaAllergen)
      :!isInlineClinClause(bareTok)&&!/\d/.test(bareTok)&&!/^(?:no|not|denies|denied|without|negative|never|tolerates?|takes?|taking|uses|using|on|has|have|had)\b/i.test(bareTok)&&bareSubs.length&&bareSubs.every(s=>INLINE_ALG_NAME_ONLY_RE.test(s)||MULTI_ALG_PHRASE_RE.test(s)||isPureParenAlgList(s)||(isInlineBareDrug(s)&&(!hasClinicalItem(s,false)||REACT_IN_RE.test(s)||ANAPH_RE.test(s)))||AI_ALLERGY.has(s.toLowerCase())||/^alpha[- ]?gal$/i.test(s));
     if(carryOk){
      extractAllergies(normAlgSep(bareTok),allergies);
      continue;
     }
     st={...st,algCarry:false};
    }
    if(DDX_RE.test(raw0))st={...st,ddx:true};
    else if(st.ddx&&DDX_END_RE.test(raw0))st={...st,ddx:false};
    if(/^(?:please\s+)?(?:check|order(?:ed)?|obtain|repeat|recheck|draw|request(?:ed)?|pending)\b/i.test(raw0))st={...st,order:true};
    for(const part of out){
     if(INLINE_ALG_RE.test(part)){
      let work=part,sawTo=false,fromNoExc=false;
      const noExcM=part.match(INLINE_NO_EXC_RE);
      if(noExcM){
       const excKind=noExcM[1];let excBody=noExcM[2].trim();
       let peeledAny=false;
       const peelTop=peelLeadParenAlgs(excBody);
       if(peelTop.algs.length){
        peelTop.algs.forEach(a=>extractAllergies(normAlgSep(a),allergies));
        if(!peelTop.rest){st={...st,algCarry:true};continue;}
        excBody=peelTop.rest.replace(/^while\s+(?=on\b|taking\b|using\b|receiving\b)/i,'').trim();
        peeledAny=true;
       }
       const emitButReact=rawSeg=>{
        const {main:seg,clin:trailClin}=splitTrailingClin(rawSeg);
        const sp=splitButReact(seg)||extractFallbackAllergens(seg);
        if(!sp){
         if(trailClin.length){
          clinLines.push({sec:entry.sec,grp,text:seg,...(entry.sec==='immun'?{orig:sentence}:{}),...(st.ddx?{ddx:true}:{}),...(st.order?{order:true}:{})});
          trailClin.forEach(c=>clinLines.push({sec:entry.sec,grp,text:c,...(entry.sec==='immun'?{orig:sentence}:{}),...(st.ddx?{ddx:true}:{}),...(st.order?{order:true}:{})}));
          return false;
         }
         return false;
        }
        if(sp.algs.length){
         const segAnaph=hasUnnegAnaph(seg);
         const outStr=sp.algs.map(x=>segAnaph?`${x} (anaphylaxis)`:(sp.detail?`${x} (${sp.detail})`:x)).join(', ');
         extractAllergies(outStr,allergies);
        }
        [...sp.clin,...trailClin].forEach(c=>clinLines.push({sec:entry.sec,grp,text:c,...(entry.sec==='immun'?{orig:sentence}:{}),...(st.ddx?{ddx:true}:{}),...(st.order?{order:true}:{})}));
        return sp.algs.length>0&&!sp.clin.length&&!trailClin.length;
       };
       const bSegs=splitButClauses(excBody);
       const isBut=/^but\b/i.test(excKind);
       const hasAnyAlg=bSegs.some(s=>INLINE_ALG_RE.test(s)||isButReactSeg(s)||peelLeadParenAlgs(s).algs.length>0);
       if(bSegs.length>1&&(isInlineClinClause(bSegs[0])||hasAnyAlg||isRelativeHistoryClause(bSegs[0])||hasNonAlgClinical(bSegs[0]))){
        const workSegs=[];let lastWasAlg=false;
        for(let seg of bSegs){
         const pSeg=peelLeadParenAlgs(seg);
         if(pSeg.algs.length){
          pSeg.algs.forEach(a=>extractAllergies(normAlgSep(a),allergies));
          if(!pSeg.rest){lastWasAlg=true;continue;}
          seg=pSeg.rest.replace(/^while\s+(?=on\b|taking\b|using\b|receiving\b)/i,'').trim();
         }
         const {main:sMain,clin:sTrail}=splitTrailingClin(seg);
         if(isRelativeHistoryClause(sMain)){
          if(isPosFamilyMH(sMain))clinLines.push({sec:entry.sec,grp,text:'family history of malignant hyperthermia',...(entry.sec==='immun'?{orig:sentence}:{}),...(st.ddx?{ddx:true}:{}),...(st.order?{order:true}:{})});
          sTrail.forEach(c=>clinLines.push({sec:entry.sec,grp,text:c,...(entry.sec==='immun'?{orig:sentence}:{}),...(st.ddx?{ddx:true}:{}),...(st.order?{order:true}:{})}));
          lastWasAlg=false;
         }
         else if(isTolOrNegRx(sMain)){clinLines.push({sec:entry.sec,grp,text:seg,...(entry.sec==='immun'?{orig:sentence}:{}),...(st.ddx?{ddx:true}:{}),...(st.order?{order:true}:{})});lastWasAlg=false;}
         else if(INLINE_ALG_RE.test(sMain)){
          sTrail.forEach(c=>clinLines.push({sec:entry.sec,grp,text:c,...(entry.sec==='immun'?{orig:sentence}:{}),...(st.ddx?{ddx:true}:{}),...(st.order?{order:true}:{})}));
          workSegs.push(sMain);lastWasAlg=false;
         }
         else if(isButReactSeg(seg)){lastWasAlg=emitButReact(seg);}
         else{clinLines.push({sec:entry.sec,grp,text:seg,...(entry.sec==='immun'?{orig:sentence}:{}),...(st.ddx?{ddx:true}:{}),...(st.order?{order:true}:{})});lastWasAlg=false;}
        }
        if(!workSegs.length){if(lastWasAlg)st={...st,algCarry:true};continue;}
        work=workSegs.join(' and ');fromNoExc=true;
       }else{
        const {main:excMain0,clin:excTrail0}=splitTrailingClin(excBody);
        if(isRelativeHistoryClause(excMain0)){
         if(isPosFamilyMH(excMain0))clinLines.push({sec:entry.sec,grp,text:'family history of malignant hyperthermia',...(entry.sec==='immun'?{orig:sentence}:{}),...(st.ddx?{ddx:true}:{}),...(st.order?{order:true}:{})});
         excTrail0.forEach(c=>clinLines.push({sec:entry.sec,grp,text:c,...(entry.sec==='immun'?{orig:sentence}:{}),...(st.ddx?{ddx:true}:{}),...(st.order?{order:true}:{})}));
         continue;
        }
        if(excTrail0.length&&INLINE_ALG_RE.test(excMain0)&&!isTolOrNegRx(excMain0)){
         excTrail0.forEach(c=>clinLines.push({sec:entry.sec,grp,text:c,...(entry.sec==='immun'?{orig:sentence}:{}),...(st.ddx?{ddx:true}:{}),...(st.order?{order:true}:{})}));
         work=excMain0;fromNoExc=true;
        }else if(isTolOrNegRx(excMain0)){
         clinLines.push({sec:entry.sec,grp,text:excBody,...(entry.sec==='immun'?{orig:sentence}:{}),...(st.ddx?{ddx:true}:{}),...(st.order?{order:true}:{})});
         continue;
        }else if(INLINE_ALG_RE.test(excBody)){
         work=excBody;fromNoExc=true;
        }else if(isButReactSeg(excBody)){
         if(emitButReact(excBody))st={...st,algCarry:true};
         continue;
        }else if(
         isInlineClinClause(excBody)||
         /^(?:(?:the\s+)?(?:pt\.?|patient|he|she|they)\s+)?(?:does\s+not|doesn['’]t|do\s+not|don['’]t|did\s+not|didn['’]t|could\s+not|couldn['’]t|unable\s+to|was\s+unable)\b/i.test(excBody)||
         (peeledAny&&MED_REGIMEN_RE.test(excBody)&&!isAnyReaction(excBody))||
         (peeledAny&&!isAnyReaction(excBody)&&excBody.split(/\s+and\s+/i).some(p=>{const t=p.trim();return t&&hasNonAlgClinical(t)&&!ALLERGY_MAP.some(([re])=>re.test(t))&&!MULTI_ALG_PHRASE_RE.test(t)&&!AI_ALLERGY.has(t.toLowerCase());}))||
         (peeledAny&&!ALLERGY_MAP.some(([re])=>re.test(excBody))&&!MULTI_ALG_PHRASE_RE.test(excBody)&&hasNonAlgClinical(excBody)&&!isAnyReaction(excBody))||
         (isBut&&PAST_USE_LEAD_RE.test(excBody)&&!isAnyReaction(excBody))||
         (isBut&&NON_ALG_SUBJ_RE.test(excBody)&&!ALLERGY_MAP.some(([re])=>re.test(excBody))&&!MULTI_ALG_PHRASE_RE.test(excBody)&&!isInlineBareDrug(excBody))||
         (isBut&&!ALLERGY_MAP.some(([re])=>re.test(excBody))&&!MULTI_ALG_PHRASE_RE.test(excBody)&&hasNonAlgClinical(excBody)&&!REACT_IN_RE.test(excBody)&&!ANAPH_RE.test(excBody))||
         (!isBut&&!ALLERGY_MAP.some(([re])=>re.test(excBody))&&!MULTI_ALG_PHRASE_RE.test(excBody)&&!isVaccinePhrase(excBody)&&!isInlineBareDrug(excBody)&&!AI_ALLERGY.has(excBody.toLowerCase())&&hasNonAlgClinical(excBody))||
         (isBut&&!ALLERGY_MAP.some(([re])=>re.test(excBody))&&!isInlineBareDrug(excBody)&&(hasClinicalItem(excBody,false)||hasVitalOrAirway(excBody)))
        ){
         clinLines.push({sec:entry.sec,grp,text:excBody,...(entry.sec==='immun'?{orig:sentence}:{}),...(st.ddx?{ddx:true}:{}),...(st.order?{order:true}:{})});
         if(isBut&&isInlineBareDrug(excBody))st={...st,algCarry:'pure'};
         continue;
        }else{
         const {main:excMain,clin:excTrailClin}=splitTrailingClin(excBody);
         const [ebAlg,ebClin]=splitInlineAlgTail(excMain);
         extractAllergies(normAlgSep(ebAlg),allergies);
         const allEbClin=[...(ebClin?[ebClin]:[]),...excTrailClin];
         if(allEbClin.length){
          const algC=allEbClin.filter(c=>INLINE_ALG_RE.test(c));
          allEbClin.filter(c=>!INLINE_ALG_RE.test(c)).forEach(c=>clinLines.push({sec:entry.sec,grp,text:c,...(entry.sec==='immun'?{orig:sentence}:{}),...(st.ddx?{ddx:true}:{}),...(st.order?{order:true}:{})}));
          if(algC.length){work=algC.join(' and ');fromNoExc=true;}
          else continue;
         }else{st={...st,algCarry:true};continue;}
        }
       }
      }
      for(let iter=0;iter<8&&INLINE_ALG_RE.test(work);iter++){
       const noneM=work.match(/(?:(?:\b(?:no|not|never|denies|denied|without)\b|[a-z]+n['’]t\b)\s+(?:(?:being|been|having|known|any|a|an)\s+)*allerg(?:y|ies|ic)\s+to(?:\s*:\s*|\s+)anything\b|\ballerg(?:y|ies|ic)\s+to(?:\s*:\s*|\s+)(?:none|nothing|no\s+(?:meds?|drugs?)|no|nkda|nka|n\/a)\b)(.*)$/i);
       if(noneM){
        const tail=noneM[1]||'';
        const excM=tail.match(/(except(?:\s+for)?|other\s+than|but(?:\s+for)?)\s+(.+)$/i);
        const andC=tail.match(/(?:\band\s+|[-–—;.]\s*)((?:(?:also|currently|now|still)\s+)?(?:takes?|taking|uses|using|on|is\s+on|has|have|had|receiv(?:es?|ing)|started|prescribed)\b.+)$/i);
        let rightOut='';
        if(excM){
         const excKind=excM[1],excBody=excM[2].trim();
         const rv=resolveDeniedButExcept(excBody);
         if(rv.handledAny){
          rv.altAlgs.forEach(a=>extractAllergies(normAlgSep(a),allergies));
          rightOut=rv.clinOut.join(' and ');
         }else if(/^but\b/i.test(excKind)&&(INLINE_ALG_RE.test(excBody)||isInlineClinClause(excBody)||(!ALLERGY_MAP.some(([re])=>re.test(excBody))&&!isInlineBareDrug(excBody)&&hasClinicalItem(excBody,false))))rightOut=excBody;
         else{const [ebAlg,ebClin]=splitInlineAlgTail(excBody);extractAllergies(normAlgSep(ebAlg),allergies);if(ebClin)rightOut=ebClin;}
        }else if(andC)rightOut=andC[1].trim();
        const left=work.slice(0,noneM.index).replace(/\b(?:no|not|denies|denied|without|never)\s*$/i,'').trim();
        work=(left+' '+rightOut).trim();
        continue;
       }
       const mTo=work.match(INLINE_SPAN_TO_RE);
       const mName=matchInlineNameSpan(work);
       const pickTo=!!mTo&&(!mName||mTo.index<=mName.index);
       if(pickTo){
        const [algBody,clinRight]=splitInlineAlgTail(mTo[1]);
        const headPrefix=mTo[0].slice(0,mTo[0].length-mTo[1].length);
        const fullSpan=headPrefix+algBody;
        const isSpanPreNeg=/^(?:(?:the\s+)?(?:pt\.?|patient|he|she|they)\s+)?(?:(?:has|have|had|with|reports?)\s+)?(?:no|not|denies|denied|without|negative\s+for|never|[a-z]+n['’]t)\b/i.test(fullSpan.trim());
        let extraRight='';
        if(isSpanPreNeg){
         const excM=mTo[1].match(/(except(?:\s+for)?|other\s+than|but(?:\s+for)?)\s+(.+)$/i);
         if(excM){
          const excKind=excM[1],excBody=excM[2].trim();
          const rv=resolveDeniedButExcept(excBody);
          if(rv.handledAny){
           rv.altAlgs.forEach(a=>extractAllergies(normAlgSep(a),allergies));
           if(rv.reinstate){
            const deniedName=mTo[1].slice(0,excM.index).trim();
            if(deniedName)extractAllergies(normAlgSep(deniedName+(rv.contradictedAnaph?' (anaphylaxis)':'')),allergies);
           }
           extraRight=rv.clinOut.join(' and ');
          }else if(/^but\b/i.test(excKind)&&(INLINE_ALG_RE.test(excBody)||isInlineClinClause(excBody)||(!ALLERGY_MAP.some(([re])=>re.test(excBody))&&!isInlineBareDrug(excBody)&&hasClinicalItem(excBody,false))))extraRight=excBody;
          else{const [ebAlg,ebClin]=splitInlineAlgTail(excBody);extractAllergies(normAlgSep(ebAlg),allergies);if(ebClin)extraRight=ebClin;}
         }
        }else if(!isInlinePostNegAlg(fullSpan)){
         const cleanAlgBody=algBody.replace(/^anything\s+(?:with|containing)\s+/i,'').trim();
         extractAllergies(normAlgSep(cleanAlgBody),allergies);
         if(!clinRight)sawTo=true;
        }
        const left=work.slice(0,mTo.index).replace(/\s+(?:and|with|due\s+to|because\s+of|given|[-–—])\s*$/i,'').trim();
        const usedFullExc=isSpanPreNeg&&/(except(?:\s+for)?|other\s+than|but(?:\s+for)?)\s+/i.test(mTo[1]);
        work=(left+' '+extraRight+(usedFullExc?'':' '+clinRight)).replace(/^\s*(?:and|with|[-–—])\s+/i,'').replace(/\s+/g,' ').trim();
       }else if(mName){
        let afterRest=work.slice(mName.end);
        if(mName.altAlgs&&mName.altAlgs.length){
         mName.altAlgs.forEach(a=>extractAllergies(normAlgSep(a),allergies));
         if(!mName.clinOut.length)sawTo=true;
        }else if(!mName.isPreNeg&&!mName.isPostNeg){
         const [det,restAfterDet]=cutDetailTail(afterRest);
         const fullSpan=mName.body+det+(mName.contradictedAnaph?' (anaphylaxis)':'');afterRest=restAfterDet;
         if(!isInlinePostNegAlg(fullSpan))extractAllergies(normAlgSep(fullSpan),allergies);
        }
        const left=work.slice(0,mName.index).replace(/\s+(?:and|with|due\s+to|because\s+of|given|[-–—])\s*$/i,'').trim();
        const midClin=mName.clinOut&&mName.clinOut.length?mName.clinOut.join(' and '):'';
        const right=afterRest.replace(/^\s*(?:and|with|[-–—])\s+/i,'').trim();
        work=(left+' '+midClin+' '+right).replace(/\s+/g,' ').trim();
       }else break;
      }
      const rem=work.replace(/\s+(?:and|with|due\s+to|because\s+of|given|[-–—])\s*$/i,'').replace(/^\s*(?:and|with|[-–—])\s+/i,'').replace(/\s+/g,' ').trim();
      if((sawTo||fromNoExc)&&(!rem||/^[a-z][a-z \/]{1,20}:\s*$/i.test(rem)))st={...st,algCarry:true};
      if(rem&&!/^(?:[a-z][a-z \/]{1,20}:\s*)?(?:(?:the\s+)?(?:pt\.?|patient|he|she|they)\s+)?(?:(?:has|have|had)\s+)?(?:(?:not|never)\s+(?:outgrown|outgrew|resolved)|is|are|was|has|have|had|with|reports?|endorses?|states?)?$/i.test(rem)){
       if(deferredDeny){
        const dp=denyPart(rem);
        st={...st,deny:!dp.stop,denyAlg:st.denyAlg&&!dp.stop,denyAlgBare:st.denyAlgBare&&!dp.stop};
        dp.out.forEach(p2=>clinLines.push({sec:entry.sec,grp,text:p2,...(entry.sec==='immun'?{orig:sentence}:{}),...(st.ddx?{ddx:true}:{}),...(st.order?{order:true}:{})}));
       }else{
        clinLines.push({sec:entry.sec,grp,text:rem,...(entry.sec==='immun'?{orig:sentence}:{}),...(st.ddx?{ddx:true}:{}),...(st.order?{order:true}:{})});
       }
      }
      continue;
     }
     clinLines.push({sec:entry.sec,grp,text:part,...(entry.sec==='immun'?{orig:sentence}:{}),...(st.ddx?{ddx:true}:{}),...(st.order?{order:true}:{})});
    }
   }
   if(si===sentences.length-1&&/(?:,|\b(?:or|and|vs))\s*$/i.test(sentence)&&(st.deny||st.ddx||st.order))open={...st,sec:entry.sec,grp};
  }
 }

 const clinUse=clinLines.filter(x=>x.sec!=='fhx');
 const clinAll=clinUse.map(x=>x.text).join('\n');
 const tAll=clinAll.toLowerCase();

 /* 1. Context proposals (age, proc, anes, urg) — never overwrite existing S.pf unless user ticks. */
 const addCtx=(k,v,ev,def,note)=>{
  const cur=S.pf[k];if(cur===v)return;
  const rep=cur!==undefined&&cur!==''&&cur!=='u',unc=ev&&ctxUncertain(tAll,ev.toLowerCase());
  const L=k==='age'?null:CTXL[k];
  items.push({
   key:'ctx:'+k,kind:'ctx',k,v,ev:ev||'',def:rep||unc?false:def,
   label:k==='age'?`Age ${v} y`:`${CTXQ[k].q}: ${L[v]}`,
   note:[note,unc?'negated, past or uncertain context — not selected':'',ev?`text: “${ev}”`:'',rep?`replaces current: ${k==='age'?cur:(L[cur]||cur)}`:''].filter(Boolean).join('; ')
  });
 };
 const maj=tAll.match(/\b(orthognathic|le ?fort|bsso|resection|mandibulectomy|maxillectomy|orif|open reduction)\b/);
 const hi=tAll.match(/\b(implants?|bone grafts?|grafts?|grafting|biops(?:y|ies)|flaps?|sinus lift|ridge augmentation|surgical extractions?|alveoloplasty|full[- ]arch|full[- ]mouth extractions?|all[- ]on[- ]\d)\b/);
 const ex=tAll.match(/\b(\d{1,2})\s*(simple\s+)?(?:extractions?|exts?|exo)\b/);
 if(maj)addCtx('proc','major',maj[0],true);
 else if(hi)addCtx('proc','high',hi[0],true);
 else if(ex){const n=+ex[1];if(n>3)addCtx('proc','high',ex[0],true);else if(n>=1)addCtx('proc','low',ex[0],!!ex[2],ex[2]?'':'simple or surgical not stated — tick only if simple');}
 const an=[];
 for(const [v,re] of [['sed',/\b(iv sedation|ivs|iv sed|moderate sedation|deep sedation|sedation)\b/],['ga',/\b(general anesthesia|general anaesthesia|under ga|ga|intubated|intubation|nasotracheal)\b/],['la',/\b(local only|la only|local anesthesia|local anaesthesia|under local|local alone)\b/]]){
  const am=tAll.match(re);if(am)an.push([v,am[0]]);
 }
 if(an.length===1)addCtx('anes',an[0][0],an[0][1],true);
 else if(an.length>1)hints.push('More than one anesthesia type mentioned — choose it on Assessment.');
 const urg=tAll.match(/\b(urgent|urgently|emergency|emergent|elective)\b/);
 if(urg)addCtx('urg',urg[0]==='elective'?'el':'urg',urg[0],true);

 let ageVal=null;
 const ag90p=tAll.match(/(?:^|[\s,;:/])(90\+)(?=\s|$|[,;]|[mf]\b|yo\b|y\/o\b|y\.o\b|yrs?\b|years?\b|-year-old|male\b|female\b)/);
 const ag=!ag90p&&(tAll.match(/\b(\d{1,3})\s*(?:yo|y\/o|y\.o\.?|yrs? old|years? old|-year-old|year-old)(?:\s*(?:m|f|male|female))?\b/)||tAll.match(/\bage[d]?\s*:?\s*(\d{1,3})\b/)||tAll.match(/\b(?:m|f)\s*\/\s*(\d{1,3})\b/)||tAll.match(/(?:^|[\s,;])(\d{1,3})\s*(?:m|f)\b/));
 if(ag90p){ageVal=90;addCtx('age','90',ag90p[1],true,'Safe Harbor age cap (90+)');}
 else if(ag&&+ag[1]>=1&&+ag[1]<=120){
  const rawAge=+ag[1];
  if(fromAi&&rawAge>=90){ageVal=90;addCtx('age','90',ag[0].trim(),true,'Safe Harbor age cap (90+)');}
  else{ageVal=rawAge;addCtx('age',String(ageVal),ag[0].trim(),true);}
 }

 /* 2. Weight proposals (explicit kg/lb/# required; bare weight refused; multiple values conflict). */
 const wtMatches=[];
 const wtRe=/(?:\b(\d{1,3}(?:\.\d{1,2})?)\s*(kg|kgs|kilograms?|lb|lbs|pounds?)\b(?!\s*\/\s*m)|\b(\d{2,3}(?:\.\d{1,2})?)\s*#(?=\s|[,;\n]|$))/gi;
 let wm;while((wm=wtRe.exec(clinAll))){
  const rawStr=wm[1]||wm[3];
  const rawV=num(rawStr),u=wm[2]&&/^k/i.test(wm[2])?'kg':'lb';
  if(rawV==null)continue;
  const kg=u==='kg'?rawV:Math.round((rawV/LB)*10)/10;
  if(kg<1||kg>400)continue;
  /* An amount lost or gained is not the patient's weight. */
  if(/\b(?:lost|gained|loss|gain|down|up|losing|gaining)(?:\s+(?:of|about|approximately|approx|over|by|~))*\s*~?$/i.test(clinAll.slice(0,wm.index).split(/[,;\n]/).pop().trimEnd())||/^\s*(?:weight\s+)?(?:loss|gain|lighter|heavier)\b/i.test(clinAll.slice(wm.index+wm[0].length)))continue;
  const tail=clinAll.slice(wm.index,wm.index+wm[0].length+24).split(/[,;\n]/)[0].trim();
  wtMatches.push({rawVal:rawStr,unit:u,kg,ev:tail});
 }
 /* One weight printed in kg and lb (or repeated) is one weight; keep the kg copy. Printed pounds may drop up to 16 oz. */
 for(let i=wtMatches.length-1;i>=0;i--){const w=wtMatches[i];
  if(wtMatches.some((o,j)=>j!==i&&(o.unit===w.unit?j<i&&o.kg===w.kg:o.unit==='kg'&&Math.abs(o.kg-w.kg)<=0.6)))wtMatches.splice(i,1);}
 /* Height extraction for optional BMI calculation when explicit BMI is absent. */
 let heightM=null;
 const htFt=clinAll.match(/\b([3-7])\s*(?:'|ft|feet)\s*(1[01]|[0-9])(?:\s*(?:"|in|inches))?\b/i);
 const htCm=clinAll.match(/\b(?:ht|height)\s*[:=]?\s*(1\d{2}|2[01]\d)\s*cm\b/i);
 if(htFt){const totIn=+htFt[1]*12+ +htFt[2];if(totIn>=36&&totIn<=96)heightM=totIn*0.0254;}
 else if(htCm){heightM=+htCm[1]/100;}
 if(!wtMatches.length&&/\b(?:weight|wt)\s*[:=]?\s*\d{2,3}\b(?!\s*(?:kg|lb|cm|in|\/))/i.test(clinAll)){
  info.push('Weight without kg or lb unit was not recorded — enter the unit to use it.');
 }
 if(wtMatches.length===1){
  const w0=wtMatches[0];
  if(S.wt!==w0.kg){
   const rep=S.wt!=null&&S.wt>0;
   items.push({key:'wt',kind:'wt',kg:w0.kg,unit:w0.unit,rawVal:w0.rawVal,def:!rep,
    label:`Weight: ${w0.rawVal} ${w0.unit}${w0.unit==='lb'?` (${w0.kg} kg)`:''}`,
    note:rep?`replaces current: ${S.wt} kg`:`text: “${w0.ev}”`});
  }
 }else if(wtMatches.length>1){
  wtMatches.forEach((w0,idx)=>{
   items.push({key:`wt:${idx}`,kind:'wt',kg:w0.kg,unit:w0.unit,rawVal:w0.rawVal,def:false,conflict:true,
    label:`Weight: ${w0.rawVal} ${w0.unit}${w0.unit==='lb'?` (${w0.kg} kg)`:''}`,
    note:`Multiple weights found — choose one. Text: “${w0.ev}”`});
  });
  info.push('Multiple weight values found; none is selected. Choose one.');
 }

 /* 3. Labs (reuse parseLab + labState rules verbatim; comma decimals & missing units never auto-selected). */
 const labK=new Set(),missingUnitFindings=new Map(),cmpAlerts=[];
 const labRe=/\b(pt ?\/ ?inr|inr|platelet count|platelets?|plts?|hba1c|hb a1c|hgb ?a1c|hga1c|hgba1c|a1c|e ?gfr|crcl|cr cl)[^\S\n]*(?:[:=]|of|was|is)?[^\S\n]*([<>]=?|[≤≥])?[^\S\n]*(\d[\d.,]*\d|\d|\.\d+)(\s*(?:k ?\/ ?(?:[uµ]|mc)l|x ?10(?:\^|e|\*)?3 ?\/ ?(?:[uµ]|mc)l|10(?:\^|e|\*)?3 ?\/ ?(?:[uµ]|mc)l|x ?10(?:\^|e|\*)?9 ?\/ ?l|10(?:\^|e|\*)?9 ?\/ ?l|thous?(?:and)?s? ?\/ ?(?:[uµ]|mc)l|k|cells ?\/ ?(?:[uµ]|mc)l|\/ ?(?:[uµ]|mc)l|%|mmol ?\/ ?mol|ml ?\/ ?min(?: ?\/ ?1\.73 ?m(?:2|²|\^2))?)(?![a-z]))?/gi;
 const labHits=[];
 let lm;while((lm=labRe.exec(clinAll))){
  /* "HbA1c 25-OH vit D" names two tests; 25 is not a result. */
  if(/^[- ]?\(?oh\b/i.test(clinAll.slice(lm.index+lm[0].length)))continue;
  /* Comparative bounds (>60, <30, >=60) never fabricate an exact numeric lab item, but critical bounds still flag step a. */
  if(lm[2]){
   const cmpRaw=lm[3],cmpU=(lm[4]||'').trim(),isRawU=/^(?:\/|per\s+|cells\s*\/)\s*(?:[uµ]|mc)l$/i.test(cmpU),isKU=/^(?:k|x|10|thous)/i.test(cmpU);
   const cleanCmp=/^\d{1,3}(?:,\d{3})+$/.test(cmpRaw)&&isRawU?cmpRaw.replace(/,/g,''):cmpRaw;
   const cmpV=/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(cleanCmp)?num(cleanCmp):null;
   const preLine=clinAll.slice(0,lm.index).split('\n').pop()||'';
   if(cmpV!=null&&!clauseNegated(tAll,lm.index,lm[0].length)&&!/\b(?:if|when|unless|hold|call|notify|transfuse|goal|target|keep|maintain|no|not|without|denies)\b/i.test(preLine)){
    if(/inr/i.test(lm[1])&&/^[>≥]/.test(lm[2])&&cmpV>=4)cmpAlerts.push(`INR ${lm[2]}${cmpRaw} (≥4.0)`);
    if(/plt|platelet/i.test(lm[1])&&/^[<≤]/.test(lm[2])&&(isRawU||isKU)){
     const pk=isRawU?cmpV/1000:cmpV;
     if(pk<50||(lm[2]==='<'&&pk===50))cmpAlerts.push(`platelets ${lm[2]}${cmpRaw} (<50)`);
    }
   }
   continue;
  }
  let rawNum=lm[3];
  const unitStr=(lm[4]||'').trim();
  if(/^\d{1,3}(?:,\d{3})+$/.test(rawNum)&&/^(?:\/|per\s+|cells\s*\/)\s*(?:[uµ]|mc)l$/i.test(unitStr)){
   rawNum=rawNum.replace(/,/g,'');
  }
  if(!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(rawNum)){
   info.push(`${lm[1].toUpperCase()} “${lm[3]}” not recorded: unclear decimal (type without commas, e.g., 3.8).`);
   continue;
  }
  const labName=/^hg[b]?a1c$/i.test(lm[1])?'hba1c':lm[1];
  const r=parseLab(`${labName} ${rawNum}${lm[4]||''}`);
  if(!r)continue;
  if(r.crcl){info.push(`CrCl ${r.crcl} not recorded: Compass has no CrCl field and never converts CrCl to or from eGFR.`);continue;}
  if(r.bad){info.push(`${lm[0]} not recorded: invalid number.`);continue;}
  if(!r.L)continue;
  const L=r.L;
  if(L.unitSel&&!r.unit){
   missingUnitFindings.set(L.fid(),`${L.name} ${r.v} not recorded: unit not stated — enter it on the finding.`);
   continue;
  }
  labK.add(L.k);
  const st=labState(r);
  const tail=clinAll.slice(lm.index,lm.index+lm[0].length+24).split(/[,;\n]/)[0].trim();
  labHits.push({k:L.k,r,L,st,ev:tail,ai:aiGrps.has(clinUse[clinAll.slice(0,lm.index).split('\n').length-1].grp)});
 }
 /* The AI text repeats the scanned text: the same result in both is one result. */
 for(let i=labHits.length-1;i>=0;i--){const h=labHits[i];
  if(h.ai&&labHits.some(o=>!o.ai&&o.k===h.k&&o.r.v===h.r.v&&(!h.r.unit||!o.r.unit||o.r.unit===h.r.unit)))labHits.splice(i,1);}
 const labGroups=new Map();
 labHits.forEach(h=>{if(!labGroups.has(h.k))labGroups.set(h.k,[]);labGroups.get(h.k).push(h)});
 for(const [k,grp] of labGroups.entries()){
  if(grp.length===1){
   const h=grp[0];
   const recKey=k==='inr'?'inrAge':k==='plt'?'pltAge':k==='a1c'?'a1cAge':null;
   const recVal=recKey&&labRecMap[k]?labRecMap[k]:null;
   const recency=recKey&&recVal?{k:recKey,v:recVal,label:REC_LABEL[recKey][recVal]}:null;
   const cleanEv=String(h.ev||'').replace(new RegExp(DATE_NUM_RE.source,'g'),'').replace(new RegExp(DATE_MONTH_RE.source,'gi'),'').replace(/\(\s*\)/g,'').trim();
   items.push({key:'lab:'+k,kind:'lab',k,r:h.r,def:!h.st.same,ev:cleanEv,...(recency?{recency}:{}),
    label:`${h.L.name} ${h.r.v}${h.r.unit?' '+unitName(h.L,h.r.unit):''}`,
    note:[h.st.same?'already recorded':'',h.st.prev?`replaces ${h.st.prev}`:'',h.st.stale.length?'clears: '+h.st.stale.join('; '):'',recency?`recency: ${recency.label}`:'result date not recorded'].filter(Boolean).join('; ')});
  }else{
   grp.forEach((h,idx)=>{
    items.push({key:`lab:${k}:${idx}`,kind:'lab',k,r:h.r,def:false,conflict:true,ev:h.ev,
     label:`${h.L.name} ${h.r.v}${h.r.unit?' '+unitName(h.L,h.r.unit):''}`,
     note:`Multiple ${k.toUpperCase()} results — choose one current result and verify its date. Text: “${h.ev}”.`});
   });
   info.push(`Multiple ${k.toUpperCase()} results found; none is selected. Choose one.`);
  }
 }

 /* 4. Findings across clauses with active / past / negated buckets + multi-drug aggregation. */
 const fBuckets=new Map();
 const ensureBucket=id=>{if(!fBuckets.has(id))fBuckets.set(id,{active:[],past:[],neg:[]});return fBuckets.get(id)};
 const stepFlags=new Map();
 const addStep=(id,v,why)=>{
  if(RISK_STEPS.has(id)&&v===false)return; /* Safety invariant: never suggest No for a risk step. */
  if(!stepFlags.has(id))stepFlags.set(id,{v,whys:[]});
  const s=stepFlags.get(id);
  if(why&&!s.whys.includes(why))s.whys.push(why);
 };

 /* Split clauses more carefully while preserving 'head and neck radiation' and propagating leading negation across 'and'. */
 const clauses=[];
 for(const entry of clinLines){
  const protectedText=entry.text.replace(/\bhead\s+(?:and|&)\s+neck\b|\bh\s*&\s*n\b/gi,'head neck');
  const subs=protectedText.split(/\s+\band\b\s+/i).map(x=>x.trim()).filter(Boolean);
  const leadNeg=subs.length>1&&/^(?:no|not|denies|denied|negative\s+for|without)\b/i.test(subs[0]);
  const leadNegBase=leadNeg?subs[0].replace(/^(?:no\s+longer|not|no|denies|denied|negative\s+for|without)(?:\s+(?:taking|using|on|known|prior|past|previous|hx\s+of|history\s+of))*\s+/i,'').replace(TRAILING_DOSE_RE,'').replace(TRAILING_SCHED_RE,'').trim():'';
  const leadNegDrug=!!(leadNegBase&&(aiDrugName(leadNegBase)||/\b\d+(?:\.\d+)?\s*(?:mg|mcg|[µu]g|gm?|units?|iu)\b/i.test(subs[0])));
  const leadPastM=!leadNeg&&subs.length>1&&subs[0].match(/^(?:stopped|discontinued|held)\s+(?:taking\s+|using\s+)?(.+)$/i);
  const leadPastBase=leadPastM?leadPastM[1].replace(TRAILING_DOSE_RE,'').replace(TRAILING_SCHED_RE,'').trim():'';
  const leadPast=!!(leadPastBase&&aiDrugName(leadPastBase));
  const isBareDrug=s=>!/\d/.test(s)&&!TAIL_DOSE_RE.test(s)&&!/\b(?:takes?|taking|on|is|was|still|also|continues?|continued|started|restarted|resumed|daily|bid|tid|qid|prn|qhs|weekly|monthly)\b/i.test(s)&&aiDrugName(s);
  subs.forEach((sub,si)=>{
   const isPos=/^(?:also\s+)?(?:(?:recently|newly|just|now)\s+)?(?:has|have|had|takes?|taking|on|is\s+on|was\s+on|still\b|started|restarted|resumed|continues?|continued|switched|changed|prescribed|diagnosed|treated\s+for|receiv(?:es?|ing)|uses|using|prior|past|history|hx|s\/p|yes|active|current|currently(?!\s+off\b)|now(?!\s+off\b)|planned|needs?|positive|reports?|endorses?)\b/i.test(sub)||(!leadNegDrug&&/\b\d+(?:\.\d+)?\s*(?:mg|mcg|[µu]g|gm?|units?|iu)\b/i.test(sub))||/\b(?:on\s+(?:dialysis|hd|o2|oxygen|cpap|bipap|insulin|warfarin|eliquis|steroids?|home|chemo|immunotherapy))\b/i.test(sub);
   const eff=leadNeg&&si>0&&!NEG_RE.test(sub)&&!isPos?'no '+sub:(leadPast&&si>0&&!PAST_RE.test(sub)&&!NEG_RE.test(sub)&&isBareDrug(sub)?'stopped '+sub:sub);
   clauses.push({sec:entry.sec,grp:entry.grp,text:eff,low:eff.toLowerCase(),...(entry.orig?{origLow:entry.orig.toLowerCase().trim()}:{}),ddx:!!entry.ddx,order:!!entry.order});
  });
 }

 const matchedWords=new Set(),famFacts=new Map();
 let genericBt=false;
 /* Match FIND synonyms directly against the clause (exact whole-word/phrase first; closest typo fallback only
    when a finding has no exact hit, and only for a word that is not itself a known term or a real word) so earlier prefix hits (e.g., 'severe' -> 'severe valve') never shadow
    real matches (e.g., 'pulmonary hypertension') and fuzzy matching never pairs 'hyperthyroidism' with 'hypothyroidism'. */
 const scanFindHits=clLow=>{
  const nCl=' '+norm(clLow)+' ',nClSp=nCl.replace(/\//g,' ');
  const words=nClSp.trim()?nClSp.trim().split(' ').filter(w=>w.length>=5&&!BOILERPLATE_WORDS.has(w)&&!NOT_A_TYPO.has(w)&&!knownWords().has(w)):[];
  const out=[];
  for(const f of FIND){
   const exact=[];
   for(const s of f.syn){
    const ns=norm(s);if(!ns)continue;
    if(nCl.includes(' '+ns+' ')||nClSp.includes(' '+ns.replace(/\//g,' ')+' '))exact.push(s);
   }
   if(exact.length){
    exact.filter(h=>!exact.some(o=>o.length>h.length&&(' '+norm(o)+' ').includes(' '+norm(h)+' '))).forEach(hit=>out.push({f,hit}));
    continue;
   }
   if(!words.length)continue;
   let best=null,bestD=99,from='';
   for(const s of f.syn){
    const ns=norm(s);if(!ns||ns.includes(' ')||ns.length<6)continue;
    const max=ns.length>=9?2:1;
    for(const w of words){
     /* A 5-letter word can only be a 6-letter name with one letter dropped. */
     const d=w.length===5?(ns.length===6&&w[0]===ns[0]?typoDist(w,ns):99):typoGap(w,ns,max);
     if(d<=max&&d<bestD){bestD=d;best=s;from=w;}
    }
   }
   if(best)out.push({f,hit:best,from});
  }
  return out;
 };
 for(let ci=0;ci<clauses.length;ci++){
  const cl=clauses[ci];
  if(cl.sec==='immun'&&isImmunOnlyLine(cl.origLow||cl.low.trim())){
   let immActiveFollow=false,sawPosSero=false,sawOtherImmun=false;
   const isRespImm=RESP_IMMUN_RE.test(cl.low.trim());
   for(let j=ci+1;j<clauses.length&&j<=ci+6;j++){
    const nc=clauses[j];
    if(nc.grp!==cl.grp||nc.sec!=='immun')break;
    const nt=nc.low.trim();
    if(SELF_SERO_RE.test(nt)){if(ACTIVE_DISEASE_RE.test(nt))sawPosSero=true;continue;}
    if(IMMUN_START_RE.test(nt)){
     if(isRespImm&&!RESP_IMMUN_RE.test(nt)){sawOtherImmun=true;continue;}
     break;
    }
    if(sawOtherImmun){
     if(RESP_TX_RE.test(nt)){immActiveFollow=true;break;}
     continue;
    }
    if(ACTIVE_DISEASE_RE.test(nt)){
     if(sawPosSero&&!(RESP_TX_RE.test(nt)||/\b(?:cough|fever|febrile|pneumonia|long\s+covid)\b/i.test(nt)))break;
     immActiveFollow=true;break;
    }
   }
   if(!immActiveFollow)continue;
  }
  const matchLow=VACCINE_RE.test(cl.low)?cl.low.replace(VACCINE_PHRASE_RE,x=>' '.repeat(x.length)):cl.low;
  const cHits=scanFindHits(matchLow).filter(({f,hit})=>!(Object.entries(LAB_FID).some(([k,ids])=>labK.has(k)&&ids.includes(f.id)&&/inr|platelet|plt|a1c|gfr/i.test(hit))));
  const extraHits=[];
  for(const [fid,re] of EXTRA_SYN){
   re.lastIndex=0;let em;
   while((em=re.exec(matchLow))){
    if(FX[fid])extraHits.push({f:FX[fid],hit:em[0]});
   }
  }
  const allClauseHits=[...cHits,...extraHits];
  const isFmhClause=cl.sec==='fhx';
  const isDrugHit=(f,h)=>((f&&f.kind==='Medication')&&!/\b(?:adrenal|addison|hypopituitarism|disorder|dependence|addiction|abuse|withdrawal|intoxication|overdose)\b/i.test(h))||aiDrugName(h);
  allClauseHits.forEach(({f,hit,from})=>{
   const hLow=String(hit).toLowerCase();
   if(normalLabOnly(cl,f.id,hLow,clauses,ci)){hLow.split(/[^a-z0-9]+/).filter(Boolean).forEach(w=>matchedWords.add(w));return;}
   /* A misspelled or differently punctuated hit ("astma", "GLP-1") sits where the chart wrote it, so "no" before it still counts. */
   let idx=cl.low.indexOf(from||hLow),matchLen=(from||hLow).length;
   if(idx<0){
    const hm=cl.low.match(new RegExp('(?<![a-z0-9])'+norm(from||hLow).split(/[^a-z0-9]+/).filter(Boolean).join('[^a-z0-9]*')+'(?![a-z0-9])'));
    if(hm){idx=hm.index;matchLen=hm[0].length;}else matchLen=0;
   }
   const isNeg=clauseNegated(cl.low,idx,matchLen);
   const isFam=isFmhClause||clauseFamily(cl.low,idx);
   /* 'MH in brother' reads as family too: this labels the handoff only and never changes what is ticked. */
   const isRel=isFam||REL_AFTER_RE.test(cl.low.slice(Math.max(0,idx)));
   if(isRel&&!isNeg){
    const rel=(cl.low.match(REL_RE)||['relative not stated'])[0],fk=f.id+'|'+rel,had=famFacts.get(fk);
    if(!had||hLow.length>had.hit.length)famFacts.set(fk,{hit:hLow,rel});
   }
   if(isFam&&!FAM_OK.has(f.id))return;
   if(f.id==='cardiac'&&/^stents?$/.test(hLow)){
    const stMs=[...cl.low.matchAll(/\bstents?\b/g)];
    if(stMs.length&&stMs.every(m=>isNonCoronaryStent(cl.low,m.index)))return;
   }
   if(f.id==='rad'&&/^(?:radiation|radiotherapy|xrt|imrt|irradiated|chemoradiation|chemo-?rt)$/.test(hLow)&&NON_HN_SITE.test(cl.low)&&!HN_SITE.test(cl.low)){
    if(/^chemo/.test(hLow)&&!isNeg&&!isFam){const tb=ensureBucket('tx');if(!tb.clauses)tb.clauses=[];tb.active.push(hLow);if(!tb.clauses.includes(cl.low))tb.clauses.push(cl.low);}
    return;
   }
   if(f.id==='allergy'){
    if(/^latex/.test(hLow)&&/^latex[- ]free\b/i.test(cl.low.slice(idx)))return;
    if(/^(?:chlorhexidine|chx|peridex)$/.test(hLow)&&cl.sec!=='allergy'&&!/\b(?:allerg|anaphylax|reaction|hives|rash|intoleran|sensitivity)\b/i.test(cl.low))return;
   }
   if(f.id==='preg'&&/^gravid(?:a)?$/.test(hLow)&&/\bgravida?\s*\d+\s*para\s*\d+\b/i.test(cl.low)&&!/\b(?:pregnant|trimester|weeks?\s*(?:gestation|pregnant|ega)|current(?:ly)?\s+pregnant)\b/i.test(cl.low))return;
   if(f.id==='scd'&&/^(?:hydroxyurea|droxia|siklos)$/.test(hLow)&&!/\b(?:sickle|hbss|hbsc|hbs\s*beta|\bscd\b|vaso[- ]?occlusive)\b/i.test(tAll)){
    if(!isNeg&&!isFam&&cl.sec!=='past'&&!clausePast(cl.low,idx,matchLen,true)){const ab=ensureBucket('anemia');if(!ab.clauses)ab.clauses=[];ab.active.push(hLow);if(!ab.clauses.includes(cl.low))ab.clauses.push(cl.low);}
    return;
   }
   if((f.id==='doac'||f.id==='fxia')&&/^(?:blood\s+thinners?|anticoagulants?)$/.test(hLow)){
    matchedWords.add('blood');matchedWords.add('thinner');matchedWords.add('thinners');matchedWords.add('anticoagulant');
    if(!isNeg&&cl.sec!=='past'&&!clausePast(cl.low,idx,matchLen,true)&&!isFam){
     addStep('c',true,'blood thinner / anticoagulant');genericBt=true;
    }
    return;
   }
   const isPast=!isNeg&&(cl.sec==='past'||clausePast(cl.low,idx,matchLen,isDrugHit(f,hLow)));
   const b=ensureBucket(f.id);
   if(!b.clauses)b.clauses=[];
   /* Named as a test, or only in a differential or a risk talk: shown, never selected. Drugs there still count. */
   const soft=isNeg?'':testNameOnly(cl,hLow,idx)?'test':(hLow==='mronj'?cl.ddx||MRONJ_TALK_RE.test(cl.low)&&!MRONJ_SURE_RE.test(cl.low):cl.ddx&&f.kind!=='Medication')?'ddx':'';
   if(soft){(b.soft=b.soft||[]).push([soft,hLow]);hLow.split(/[^a-z0-9]+/).filter(Boolean).forEach(w=>matchedWords.add(w));return;}
   if(!isNeg)b[isRel?'fam':'own']=true;
   if(isNeg)b.neg.push(hLow);
   else if(isPast)b.past.push(hLow);
   else{b.active.push(hLow);if(!b.clauses.includes(cl.low))b.clauses.push(cl.low);}
   hLow.split(/[^a-z0-9]+/).filter(Boolean).forEach(w=>matchedWords.add(w));
  });
  /* Plural generic 'blood thinners' (syn lists singular 'blood thinner'). */
  const btPl=cl.low.match(/\bblood\s+thinners\b/);
  if(btPl&&!isFmhClause&&!clauseFamily(cl.low,btPl.index)&&!clauseNegated(cl.low,btPl.index,btPl[0].length)&&cl.sec!=='past'&&!clausePast(cl.low,btPl.index,btPl[0].length,true)){
   addStep('c',true,'blood thinner / anticoagulant');genericBt=true;
  }
  /* Case-sensitive Severe/Critical/Symptomatic AS/MS/PH (never matches lowercase 'as'). */
  const sevAbbr=cl.text.match(/\b(?:Severe|SEVERE|severe|Critical|CRITICAL|critical|Symptomatic|SYMPTOMATIC|symptomatic)\s+(?:AS|MS|PH)\b/);
  if(sevAbbr&&!isFmhClause&&!clauseFamily(cl.low,sevAbbr.index)&&!clauseNegated(cl.low,sevAbbr.index,sevAbbr[0].length)&&cl.sec!=='past'&&!clausePast(cl.low,sevAbbr.index,sevAbbr[0].length)){
   if(FX.cardiac){const b=ensureBucket('cardiac');if(!b.clauses)b.clauses=[];b.active.push(sevAbbr[0].toLowerCase());if(!b.clauses.includes(cl.low))b.clauses.push(cl.low);}
   addStep('a',true,sevAbbr[0]);
  }

  /* Step a: explicit unstable history (non-negated; skip discontinued med section/past drugs/family history/old MI-stroke) */
  if(!isFmhClause&&!cl.ddx){
   for(const [re,lbl] of STEP_A_RE){
    if(A_ACUTE_ONLY.has(lbl)){
     if(cl.sec==='past'||!aLive(matchLow,re))continue;
     if(lbl==='unoptimized thyroid / pheochromocytoma'){const tm0=matchLow.match(re);if(clausePast(cl.low,tm0?tm0.index:0,tm0?tm0[0].length:0))continue;}
     addStep('a',true,lbl);continue;
    }
    const m=matchLow.match(re);
    if(!m||clauseNegated(cl.low,m.index,m[0].length)||clauseFamily(cl.low,m.index)||cl.sec==='past')continue;
    if(lbl==='unoptimized thyroid / pheochromocytoma'&&clausePast(cl.low,m.index,m[0].length))continue;
    if(lbl==='severe anemia / neutropenia / marrow failure'&&(LEUK_REM_RE.test(cl.low)||aHistorical(cl.low,m.index,m[0].length)))continue;
    if(A_ACUTE_ONLY.has(lbl)&&aHistorical(cl.low,m.index,m[0].length))continue;
    if(lbl==='decompensated liver disease'&&A_NEONATAL_RE.test(cl.low))continue;
    if(lbl==='decompensated (liver, by context)'){if(!/^\s*(?:now\s+|is\s+)?decompensated\s*\.?\s*$/i.test(cl.low)||!/\b(?:cirrhosis|liver|hepatic|esld)\b/i.test(tAll))continue;addStep('a',true,'decompensated liver disease');continue;}
    if((lbl==='recent MI'||lbl==='recent stroke/stent')&&isOldEvent(cl.low))continue;
    addStep('a',true,lbl);
   }
   /* Step b: strictly high-risk IE cardiac conditions (non-negated, never joint replacements) */
   for(const [re,lbl] of STEP_B_RE){
    const m=matchLow.match(re);
    if(m&&!clauseNegated(cl.low,m.index,m[0].length)&&!clauseFamily(cl.low,m.index))addStep('b',true,lbl);
   }
   /* Step c: parenteral anticoagulants not in FIND */
   STEP_C_EXTRA.lastIndex=0;let pm;
   while((pm=STEP_C_EXTRA.exec(matchLow))){
    matchedWords.add(pm[0].toLowerCase());
    if(!clauseNegated(cl.low,pm.index,pm[0].length)&&!clauseFamily(cl.low,pm.index)&&cl.sec!=='past'&&!clausePast(cl.low,pm.index,pm[0].length,true)){
     addStep('c',true,pm[0]);
    }
   }
   /* Step d: head & neck / jaw radiation only (past or active, non-negated) */
   const om=matchLow.match(STEP_D_ORN);
   const rm=matchLow.match(STEP_D_RAD);
   if((om&&!clauseNegated(cl.low,om.index,om[0].length)&&!clauseFamily(cl.low,om.index))||(rm&&HN_SITE.test(matchLow)&&!clauseNegated(cl.low,rm.index,rm[0].length)&&!clauseFamily(cl.low,rm.index)))addStep('d',true,'jaw/H&N radiation');
   /* Step g: difficult airway signs (non-negated) */
   for(const [re,lbl] of STEP_G_RE){
    const gm=matchLow.match(re);
    if(gm&&!clauseNegated(cl.low,gm.index,gm[0].length)&&!clauseFamily(cl.low,gm.index))addStep('g',true,lbl);
   }
   /* Related Decide modules (never diagnoses; routing helpers only) */
   const testOnly=allClauseHits.length>0&&allClauseHits.every(({f,hit})=>{const h=String(hit).toLowerCase();return testNameOnly(cl,h,cl.low.indexOf(h))||normalLabOnly(cl,f.id,h,clauses,ci)});
   const modLive=re=>[...matchLow.matchAll(re)].some(mm=>!clauseNegated(cl.low,mm.index,mm[0].length)&&!clauseFamily(cl.low,mm.index));
   if(!testOnly&&modLive(/\b(diabetes|diabetic|dm|t1dm|t2dm|a1c|hba1c|hga1c|insulin|metformin|glp-?1|sglt2)\b/g))modSet.add('dm');
   if(modLive(/\b(htn|hypertension|high\s+blood\s+pressure)\b/g))modSet.add('htn');
   if(modLive(/\b(cirrhosis|liver\s+disease|hepatitis(?:\s+[abc])?|esld)\b/g))modSet.add('liver');
   if(modLive(/\b(pregnant|pregnancy|expecting\s+(?:a\s+baby|twins|a\s+child|triplets))\b/g))modSet.add('preg');
   if(!testOnly&&modLive(/\b(ckd|kidney\s+disease|renal|dialysis|esrd|eskd)\b/g))modSet.add('renal');
   if(modLive(/\b(steroid|prednisone|adrenal\s+insufficiency|addison)\b/g))modSet.add('steroid');
  }

  /* Unrecognized medication / clinical term collection (skip vitals, labs, plan, immunizations, screens and pure headers). */
  if(cl.sec!=='vitals'&&cl.sec!=='labs'&&cl.sec!=='plan'&&cl.sec!=='immun'&&cl.sec!=='screen'){
   const toks=cl.low
    .replace(/\b\d+(?:\.\d+)?\s*(?:mg|mcg|g|gm|kg|lb|lbs|ml|units?|iu|meq|mmol|%)\b/g,' ')
    .replace(/\b\d+\s*\/\s*\d+\b/g,' ')
    .replace(/[()[\]:=\/.,;+]/g,' ')
    .split(/\s+/)
    .filter(w=>w.length>=3&&!/^\d+$/.test(w)&&!BOILERPLATE_WORDS.has(w)&&!UNREC_SKIP.has(w)&&!matchedWords.has(w)&&!matchedWords.has(w.replace(/s$/,''))&&!(cl.sec==='meds'?scanFindHits(w):findHits(w)).length);
   /* Avoid adding leftover tokens from lines that already matched a known FIND entry, unless the token is a plausible separate drug (like metoprolol beside eliquis). */
   if(toks.length){
    toks.forEach(w=>{
     if(!allClauseHits.some(({hit})=>String(hit).toLowerCase().includes(w))){
      unrecSet.add(w);
     }
    });
   }
  }
 }

 /* Add missing-unit lab findings (e.g., platelets 45, A1c 8.2) cleanly. */
 for(const [fid,note] of missingUnitFindings.entries()){
  const b=ensureBucket(fid);
  if(!b.active.length)b.active.push(fid==='plt'?'platelets':'a1c');
  b.extraNote=note;
 }

 /* Escalate severe/operative allergies (latex, CHX, local anesthetic, anaphylaxis) to f:allergy + step org
    WITHOUT turning penicillin/aspirin allergies into active medications. */
 if(allergies.length&&FX.allergy){
  const algHi=allergies.filter(a=>/\b(latex|chlorhexidine|local\s+anesthetic|alpha[- ]?gal|sulfites?|metabisulfite)\b/i.test(a)||hasUnnegAnaph(a));
  if(algHi.length){
   const b=ensureBucket('allergy');
   b.active.push(...algHi.map(x=>x.toLowerCase()));
   b.extraPreset=b.extraPreset||{};
   const joined=algHi.join(' ').toLowerCase();
   if(/local\s+anesthetic/.test(joined))b.extraPreset.alType='la';
   else if(/chlorhexidine/.test(joined))b.extraPreset.alType='chx';
   else if(/latex/.test(joined))b.extraPreset.alType='latex';
   if(algHi.some(hasUnnegAnaph))b.extraPreset.alSev='ig';
   addStep('org',true,'severe allergy / latex / CHX / LA');
  }
 }

 if(genericBt&&!['doac','fxia','warfarin','antiplatelet'].some(id=>fBuckets.get(id)?.active.length)){
  hints.push('Generic blood thinner mentioned — confirm exact agent (warfarin, DOAC, antiplatelet or Factor XIa inhibitor).');
 }
 /* Critical vitals & labs (strict explicit units; never guess missing units or flag normal values). */
 const spo2Re=/\b(?:spo2|sao2|o2\s*sat(?:uration)?|oxygen\s*sat(?:uration)?|sat(?:uration)?)\s*[:=]?\s*(\d{2,3})\s*%/gi;
 let sm;while((sm=spo2Re.exec(clinAll))){
  const v=+sm[1];
  if(v>=50&&v<=100&&v<92&&!clauseNegated(tAll,sm.index)){
   ensureBucket('pulm').active.push(`spo2 ${v}%`);
   addStep('a',true,`SpO₂ ${v}% (<92%)`);
  }
 }
 const hrRe=/\b(?:hr|heart\s*rate|pulse)\s*[:=]?\s*(\d{2,3})(?:\s*bpm)?\b|\bp\s*[:=]\s*(\d{2,3})\b|\bp\s+(\d{2,3})\s*bpm\b/gi;
 let hm;while((hm=hrRe.exec(clinAll))){
  const v=+(hm[1]||hm[2]||hm[3]);
  if(v>=20&&v<=260&&(v<45||v>120)&&!clauseNegated(tAll,hm.index)){
   ensureBucket('cardiac').active.push(`hr ${v}`);
   addStep('a',true,`HR ${v} (<45 or >120)`);
  }
 }
 const tmpRe=/\b(?:temp(?:erature)?|tmax)\s*[:=]?\s*(\d{2,3}(?:\.\d+)?)\s*°?\s*(f|c)\b|\bt\s*[:=]\s*(\d{2,3}(?:\.\d+)?)\s*°?\s*(f|c)\b/gi;
 let tm;while((tm=tmpRe.exec(clinAll))){
  const v=+(tm[1]||tm[3]),u=(tm[2]||tm[4]).toLowerCase();
  if(((u==='f'&&v>=100.4&&v<=110)||(u==='c'&&v>=38&&v<=43.5))&&!clauseNegated(tAll,tm.index)){
   addStep('a',true,`Temp ${v}°${u.toUpperCase()}`);
  }
 }
 const hgbUnitRe=/\b(?:hgb|hb|hemoglobin)(?!\s*a1c)\s*[:=]?\s*(\d{1,2}(?:\.\d+)?)\s*g\s*\/\s*dl\b/gi;
 let hgm;const hgbUnitIdx=new Set();
 while((hgm=hgbUnitRe.exec(clinAll))){
  hgbUnitIdx.add(hgm.index);
  const v=+hgm[1];
  if(v>=2&&v<=25&&v<8&&!clauseNegated(tAll,hgm.index)){
   ensureBucket('anemia').active.push(`hgb ${v} g/dl`);
   addStep('a',true,`Hgb ${v} g/dL (<8)`);
  }
 }
 const hgbArrowRe=/\b(?:hgb|hb|hemoglobin)(?!\s*a1c)[^,;\n]{0,30}(?:->|→|\bto\b)\s*(\d{1,2}(?:\.\d+)?)\s*g\s*\/\s*dl\b/gi;
 let hga;while((hga=hgbArrowRe.exec(clinAll))){
  const v=+hga[1];
  if(v>=2&&v<=25&&v<8&&!clauseNegated(tAll,hga.index)){
   ensureBucket('anemia').active.push(`hgb ${v} g/dl`);
   addStep('a',true,`Hgb ${v} g/dL (<8)`);
  }
 }
 const hgbFollowRe=/\b(?:hgb|hb|hemoglobin)(?!\s*a1c)[^\n]{0,50}\n(?:(?:hct|hematocrit)[^\n]{0,20}\n|(?!\s*(?:now|repeat|recheck|today|post|was|prior|prev|baseline)\b)(?:[a-z.()/ -]{0,36}[:=]?\s*)?\(?\s*\d+(?:\.\d+)?\s*(?:-|–|to)\s*\d+(?:\.\d+)?[^\n]{0,20}\)?\n){0,2}(?!(?:was|prior|prev(?:ious)?|baseline)\b)(?:(?:now|repeat(?:ed)?|recheck(?:ed)?|today|current(?:ly)?|latest|most\s+recent|follow[- ]?up|f\/u|then|post[- ]?op|postop|down(?:\s+to)?|dropped(?:\s+to)?|fell(?:\s+to)?|decreased?(?:\s+to)?|declined?(?:\s+to)?)\s*)?(?:\(?\s*(?:\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{1,2}[\/.-](?:19|20)\d{2}|(?:0?[1-9]|1[0-2])\/(?:0?[1-9]|[12]\d|3[01]))\s*\)?\s*)?[:=]?\s*(\d{1,2}(?:\.\d+)?)\s*g\s*\/\s*dl\b/gi;
 let hgf;while((hgf=hgbFollowRe.exec(clinAll))){
  const v=+hgf[1];
  if(v>=2&&v<=25&&v<8&&!clauseNegated(tAll,hgf.index)){
   ensureBucket('anemia').active.push(`hgb ${v} g/dl`);
   addStep('a',true,`Hgb ${v} g/dL (<8)`);
  }
 }
 const hgbBareRe=/\b(?:hgb|hb|hemoglobin)(?!\s*a1c)\s*[:=]?\s*(\d{1,2}(?:\.\d+)?)\b(?!\s*(?:g\s*\/\s*dl|%))/gi;
 let hbm;while((hbm=hgbBareRe.exec(clinAll))){
  if(hgbUnitIdx.has(hbm.index))continue;
  info.push(`Hgb ${hbm[1]} not recorded: unit not stated (expected g/dL) — confirm on the CBC.`);
 }
 const ancRe=/\b(?:anc|absolute\s+neutrophil(?:\s+count)?)\s*[:=]?\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(k\s*\/\s*(?:[uµ]|mc)l|x\s*10(?:\^|e|\*)?3\s*\/\s*(?:[uµ]|mc)l|\/\s*(?:[uµ]|mc)l|cells\s*\/\s*(?:[uµ]|mc)l)\b/gi;
 let am2;while((am2=ancRe.exec(clinAll))){
  const rawV=+am2[1].replace(/,/g,''),cnt=/^(?:k|x)/i.test(am2[2].trim())?rawV*1000:rawV;
  if(cnt>=0&&cnt<1000&&!clauseNegated(tAll,am2.index)){
   ensureBucket('anemia').active.push(`anc ${Math.round(cnt)} /ul`);
   addStep('a',true,`ANC ${Math.round(cnt)}/µL (<1,000)`);
  }
 }
 const kRe=/\b(?:potassium|k\+?)(?=\s|[:=])\s*[:=]?\s*(\d(?:\.\d+)?)\s*(meq\s*\/\s*l|mmol\s*\/\s*l)\b/gi;
 let km;while((km=kRe.exec(clinAll))){
  const v=+km[1];
  if(v>=1.5&&v<=9.5&&(v<3||v>=5.5)&&!clauseNegated(tAll,km.index)){
   addStep('a',true,`K⁺ ${v} mEq/L (<3.0 or ≥5.5)`);
  }
 }
 const gluRe=/\b(?:glucose|bg|blood\s+glucose|fingerstick|fsbg|poc\s+glucose|accu-?chek)\s*[:=]?\s*(\d{2,3})\s*(mg\s*\/\s*dl)\b/gi;
 let gm2;while((gm2=gluRe.exec(clinAll))){
  const v=+gm2[1];
  if(v>=20&&v<=999&&(v<70||v>=300)&&!clauseNegated(tAll,gm2.index)){
   addStep('a',true,`glucose ${v} mg/dL (<70 or ≥300)`);
   modSet.add('dm');
  }
 }
 /* Single unit-confirmed lab thresholds and critical comparative bounds for INR and platelets. */
 cmpAlerts.forEach(msg=>addStep('a',true,msg));
 for(const [k,grp] of labGroups.entries()){
  if(grp.length!==1)continue;
  const h=grp[0],nv=num(h.r.v);if(nv==null)continue;
  if(k==='inr'&&nv>=4)addStep('a',true,`INR ${nv} (≥4.0)`);
  if(k==='plt'){const pk=h.r.unit==='raw'?nv/1000:nv;if(pk<50)addStep('a',true,`platelets ${pk} ×10⁹/L (<50)`);}
 }

 /* "Exposed bone" often stands apart from the drug or MRONJ, after a comma. */
 const EXPOSED_RE=/\b(?:exposed\s+bone|fistula\s+(?:to|probing)\s+bone)\b/;
 const exposedStated=c=>{const em=c.low.match(EXPOSED_RE);if(!em)return false;const i=em.index,l=em[0].length;return !c.ddx&&c.sec!=='past'&&c.sec!=='fhx'&&!clauseNegated(c.low,i,l)&&!clausePast(c.low,i,l)&&!clauseFamily(c.low,i)&&!MRONJ_TALK_RE.test(c.low.slice(0,i))&&!/^[a-z ]*?\bbone\s+(?:risks?|discuss|counsel|vs|versus)/.test(c.low.slice(i))&&!MRONJ_UNSURE_RE.test(c.low)};

 /* Build finding proposals with safe precedence & multi-drug preset aggregation. */
 for(const [fid,b] of fBuckets.entries()){
  const f=FX[fid];if(!f)continue;
  const active=[...new Set(b.active)],past=[...new Set(b.past)],neg=[...new Set(b.neg)];
  const isAct=active.length>0,isPast=!isAct&&past.length>0,isNeg=!isAct&&!isPast&&neg.length>0;
  const soft=!isAct&&!isPast&&!isNeg&&b.soft&&b.soft.length?b.soft[0][0]:'';
  if(!isAct&&!isPast&&!isNeg&&!soft)continue;
  const eff=isAct?active:(isPast&&PAST_OK.has(fid)?past:[]);
  const inA=(S.asmt||[]).includes(fid);
  /* A relative's bleeding disorder is shown but not selected as the patient's own. */
  const famBleed=fid==='bleeddx'&&b.fam&&!b.own;
  const TOPICAL_STEROID_RE=/\b(?:cream|ointment|lotion|gel|foam|shampoo|ophthalmic|eye\s+drops?|otic|ear\s+drops?|nasal\s+spray|intranasal|dental\s+paste|orabase|topical)\b/i;
  const SYS_STEROID_RE=/\b(?:oral|po\b|iv\b|im\b|tabs?|tablets?|caps?|capsules?|prednisone|prednisolone(?!\s+(?:ophthalmic|eye))|methylprednisolone|medrol|cortef|decadron|fludrocortisone|florinef|adrenal|addison|hypopituitarism)\b|\b(?:hydrocortisone|dexamethasone)\s+\d+(?:\.\d+)?\s*mg\b/i;
  const SPECIFIC_STEROID_RE=/\b(?:prednisone|prednisolone|methylprednisolone|solu-?medrol|medrol(?:\s+dose\s*pak)?|dexamethasone|decadron|hydrocortisone|cortef|fludrocortisone|florinef|triamcinolone|clobetasol|betamethasone|fluocinonide|mometasone|fluticasone|budesonide|desonide|halobetasol|adrenal\s+insufficiency|addison'?s?(?:\s+disease)?|(?:pan)?hypopituitarism)\b/i;
  const STEROID_HEAD_RE=/(?:(?:topical|ophthalmic|otic|intranasal|nasal|oral|systemic|iv|im|po)\s+)?\b(?:prednisone|prednisolone|methylprednisolone|solu-?medrol|medrol(?:\s+dose\s*pak)?|dexamethasone|decadron|hydrocortisone|cortef|fludrocortisone|florinef|triamcinolone|clobetasol|betamethasone|fluocinonide|mometasone|fluticasone|budesonide|desonide|halobetasol|glucocorticoids?|corticosteroids?|steroids?|adrenal\s+insufficiency|addison'?s?(?:\s+disease)?|(?:pan)?hypopituitarism)\b/gi;
  const topicalOnly=fid==='steroid'&&isAct&&b.clauses&&b.clauses.length>0&&b.clauses.every(c=>{
   const cScan=SPECIFIC_STEROID_RE.test(c)?c
    .replace(/\(\s*(topical|ophthalmic|otic|intranasal|nasal)?\s*(?:gluco|cortico)?steroids?\s*\)/gi,(_,r)=>r?' ('+r+')':' ')
    .replace(/\b(topical|ophthalmic|otic|intranasal|nasal)\s+(?:gluco|cortico)?steroids?\b/gi,'$1')
    .replace(/\b(?:gluco|cortico)?steroids?\s+(cream|ointment|lotion|gel|foam|shampoo|eye\s+drops?|ear\s+drops?|drops?|nasal\s+spray|spray|dental\s+paste|paste)\b/gi,'$1'):c;
   const ms=[...cScan.matchAll(STEROID_HEAD_RE)];
   if(!ms.length)return false;
   const stSegs=ms.map((m,i)=>cScan.slice(i===0?0:m.index,i+1<ms.length?ms[i+1].index:cScan.length));
   return stSegs.every(seg=>TOPICAL_STEROID_RE.test(seg)&&!SYS_STEROID_RE.test(seg));
  });
  const def=inA||famBleed||topicalOnly?false:isAct?true:isPast?PAST_OK.has(fid):false;
  const preset={};
  const notes=[];

  if(fid==='antiplatelet'&&eff.length){
   const hasAsp=eff.some(h=>ASPIRIN_HITS.has(h)||/aspirin|\basa\b/i.test(h));
   const otherSet=new Set(eff.filter(h=>OTHER_AP_HITS.has(h)));
   const hasDual=eff.some(h=>DUAL_AP_HITS.has(h));
   if(hasDual||(hasAsp&&otherSet.size>0)||otherSet.size>=2){
    preset.apReg='dual';notes.push('Dual antiplatelet (DAPT)');
   }else if(otherSet.size===1){
    preset.apReg='one';
   }else if(hasAsp){
    preset.apReg='asp';
   }
  }else if(fid==='cnsdep'&&eff.length){
   const cls=new Set();let cyp=false;
   eff.forEach(h=>{if(CNS_OP.has(h))cls.add('op');if(CNS_BZ.has(h))cls.add('bz');if(CNS_GB.has(h))cls.add('gb');if(CNS_CYP.has(h))cyp=true;});
   if(cls.size>=2)preset.cdAg='multi';
   else if(cls.size===1)preset.cdAg=[...cls][0];
   if(cyp)preset.cdCyp='y';
   if(preset.cdAg==='multi')notes.push('Multiple CNS depressants');
  }else if(fid==='rxint'&&eff.length){
   eff.forEach(h=>{const p=f.preset&&f.preset[h];if(p)Object.assign(preset,p);});
  }else if(fid==='doac'&&eff.length){
   const ags=[...new Set(eff.map(h=>f.preset&&f.preset[h]&&f.preset[h].doacAg).filter(Boolean))];
   if(ags.length===1)preset.doacAg=ags[0];
   else if(ags.length>1)notes.push('Multiple DOACs listed — confirm which');
  }else if(fid==='dmrx'&&eff.length){
   const hasBasal=eff.some(h=>BASAL_HITS.has(h)),hasMeal=eff.some(h=>MEAL_HITS.has(h));
   const hasMix=eff.some(h=>MIX_HITS.has(h)),hasPump=eff.some(h=>PUMP_HITS.has(h)),hasSu=eff.some(h=>SU_HITS.has(h));
   if(hasMix)preset.dmAg='mix';
   else if(hasPump)preset.dmAg='pump';
   else if(hasBasal&&hasMeal)preset.dmAg='bb';
   else if(hasBasal)preset.dmAg='basal';
   else if(hasSu)preset.dmAg='su';
  }else if(eff.length&&f.preset){
   const seen={};
   eff.forEach(h=>{const p=f.preset[h];if(!p)return;Object.entries(p).forEach(([k,v])=>{(seen[k]=seen[k]||new Set()).add(v)})});
   Object.entries(seen).forEach(([k,vs])=>{if(vs.size===1)preset[k]=[...vs][0]});
  }
  if(b.extraPreset)Object.entries(b.extraPreset).forEach(([k,v])=>{if(preset[k]===undefined)preset[k]=v});
  /* A resected, past or dated pheochromocytoma does not preset the pheo branch (it defers); leave the type for the clinician (Investigate). */
  if(fid==='thyroid'&&preset.thType==='pheo'){
   const pc=(b.clauses&&b.clauses.length?b.clauses:active).filter(c=>/\bpheo(?:chromocytoma)?\b/i.test(c));
   if(pc.length&&!pc.some(c=>aLive(c,/\bpheo(?:chromocytoma)?\b/i)))delete preset.thType;
  }

  /* Explicit-only contextual auto-presets (never guess unstated control/severity). */
  if(isAct){
   const srcCl=(b.clauses&&b.clauses.length?b.clauses:active).join(' ; ');
   const jAll=(active.join(' ')+' '+srcCl).toLowerCase();
   const setP=(k,v)=>{if(preset[k]===undefined)preset[k]=v;};
   const hasAct=id=>!!(fBuckets.get(id)&&fBuckets.get(id).active.length);
   if(fid==='doac'){
    if(hasAct('antiplatelet'))setP('ap','y');
    if(preset.doacAg==='riv'||preset.doacAg==='edo'){
     if(/\b(?:q\.?p\.?m\.?|q\.?h\.?s\.?|evening|dinner|supper|bedtime|night)\b/i.test(srcCl))setP('doacTime','pm');
     else if(/\b(?:q\.?a\.?m\.?|morning|breakfast)\b/i.test(srcCl))setP('doacTime','am');
    }
   }else if(fid==='warfarin'){
    if(hasAct('antiplatelet'))setP('ap','y');
   }else if(fid==='inr'){
    if(hasAct('warfarin'))setP('inrOn','war');
    else if(hasAct('doac'))setP('inrOn','doac');
   }else if(fid==='antiplatelet'){
    const stRe=/\b(?:stents?|des|bms|drug[- ]eluting|bare[- ]metal)\b/gi;let stm;
    while((stm=stRe.exec(clinAll))){
     if(!clauseNegated(tAll,stm.index)&&!clauseFamily(tAll,stm.index)&&!isNonCoronaryStent(clinAll,stm.index)){setP('stent','y');break;}
    }
   }else if(fid==='antires'){
    if(/\b(?:zometa|xgeva|myeloma|bone\s+mets?|metasta(?:tic|ses)|oncolog(?:y|ic|ical)|monthly\s+(?:zoledronic|denosumab)|q\s*4\s*w(?:ks?|eeks?)?)\b/i.test(jAll))setP('arInd','onc');
    else if(/\b(?:prolia|fosamax|alendronate|actonel|risedronate|boniva|ibandronate|reclast|evenity|romosozumab|osteoporosis|osteoporotic|osteopenia|osteopenic|q\s*6\s*mo)\b/i.test(jAll))setP('arInd','osteo');
    if((b.clauses||[]).some(c=>/\bmronj\b/i.test(c)&&(!MRONJ_TALK_RE.test(c)||MRONJ_SURE_RE.test(c))&&!MRONJ_UNSURE_RE.test(c))||clauses.some(exposedStated))setP('exposed','y');
    if(hasAct('steroid'))setP('arSteroid','y');
   }else if(fid==='rad'){
    if(HN_SITE.test(srcCl)||STEP_D_ORN.test(srcCl)){
     if(/\b(?:planned|upcoming|prior\s+to\s+radiation|before\s+radiation|pre-?xrt)\b/i.test(jAll))setP('rtWhen','planned');
     else if(/\b(?:s\/p|history\s+of|hx\s+of|prior|completed|post[- ]?(?:xrt|radiation|imrt)|(?:19|20)\d{2})\b/i.test(jAll))setP('rtWhen','done');
     const gyM=jAll.match(/\b(\d{2,3})\s*gy\b/i);
     if(gyM)setP('rtDose',+gyM[1]>=50?'y':'n');
     if(/\b(?:active\s+chemo|concurrent\s+chemo|chemoradiation)\b/i.test(jAll))setP('rtChemo','y');
    }
   }else if(fid==='cied'){
    if(/\b(?:icd|aicd|crt-?d|defibrillator|lifevest)\b/i.test(jAll))setP('cdType','icd');
    else if(/\b(?:pacemaker|pacer|ppm|crt-?p)\b/i.test(jAll))setP('cdType','pm');
    const pdm=tAll.match(/\bpac(?:er|ing)[- ]dependent\b/i);
    if(pdm&&!clauseNegated(tAll,pdm.index)&&!clauseFamily(tAll,pdm.index))setP('cdDep','y');
   }else if(fid==='bleeddx'){
    if(/\b(?:hemophilia\s*a|factor\s*(?:viii|8))\b/i.test(jAll))setP('bdType','ha');
    else if(/\b(?:hemophilia\s*b|factor\s*(?:ix|9)|christmas\s+disease)\b/i.test(jAll))setP('bdType','hb');
    else if(/\b(?:von\s+willebrand|vwd)\b/i.test(jAll))setP('bdType','vwd');
    else if(/\b(?:factor\s*(?:xi|11|vii|7)|glanzmann|bernard[- ]soulier)\b/i.test(jAll))setP('bdType','oth');
   }else if(fid==='renal'){
    if(/\b(?:hemodialysis|on\s+hd|hd\s+(?:mwf|tts|tths|mon|tue|3x)|av\s+fistula|dialysis\s+fistula)\b/i.test(jAll))setP('dial','hd');
    else if(/\b(?:peritoneal\s+dialysis|capd|ccpd)\b/i.test(jAll))setP('dial','pd');
   }else if(fid==='plt'){
    if(/\b(?:falling|dropping|down[- ]?trending|declining)\s+platelets?|\bplatelets?\s+(?:falling|dropping|down[- ]?trending)\b/i.test(jAll))setP('pltTrend','fall');
    if(/\b(?:itp|immune\s+thrombocytopeni)/i.test(jAll))setP('pltCause','itp');
    else if(/\b(?:chemo(?:therapy)?|leukemia|mds|myelodysplas(?:ia|tic)|aplastic|bmt|hsct|marrow)\b/i.test(jAll))setP('pltCause','marrow');
    else if(hasAct('liver'))setP('pltCause','liver');
   }else if(fid==='dmrx'){
    if(/\b(?:type\s*1\s*diabet(?:es|ic)?|t1dm|t1d)\b/i.test(tAll))setP('dmT1','y');
    else if(/\b(?:type\s*2\s*diabet(?:es|ic)?|t2dm|t2d)\b/i.test(tAll))setP('dmT1','n');
    const hyM=tAll.match(/\b(?:recurrent\s+hypoglycemi(?:a|c)|severe\s+(?:hypoglycemi(?:a|c)|low\s+blood\s+sugar)|hypoglycemi[a-z]*\s+(?:episodes?|unawareness))\b/i);
    if(hyM&&!clauseNegated(tAll,hyM.index)&&!clauseFamily(tAll,hyM.index))setP('dmHypo','y');
   }else if(fid==='epix'){
    if(/\b(?:amitriptyline|elavil|nortriptyline|pamelor|imipramine|doxepin|desipramine|clomipramine|tricyclic|tca)\b/i.test(jAll))setP('epAg','tca');
    else if(/\b(?:propranolol|inderal|nadolol|corgard|timolol|sotalol|carteolol|pindolol|non[- ]?selective\s+beta)\b/i.test(jAll))setP('epAg','bb');
    else if(/\b(?:cocaine|methamphetamine|meth)\b/i.test(jAll))setP('epAg','stim');
   }else if(fid==='rxint'){
    if(/\b(?:ssri|snri|sertraline|zoloft|fluoxetine|prozac|escitalopram|lexapro|citalopram|celexa|paroxetine|paxil|venlafaxine|effexor|duloxetine|cymbalta|desvenlafaxine)\b/i.test(jAll))setP('rxSsri','y');
    if(/\b(?:maoi|phenelzine|nardil|tranylcypromine|parnate|isocarboxazid|selegiline|rasagiline|linezolid)\b/i.test(jAll))setP('rxMaoi','y');
    if(/\b(?:tricyclic|amitriptyline|nortriptyline|sumatriptan|rizatriptan|zolmitriptan|eletriptan|triptan)\b/i.test(jAll))setP('rxSer','y');
    if(/\b(?:lithium|lithobid)\b/i.test(jAll))setP('rxLi','y');
    if(/\b(?:methotrexate|trexall)\b/i.test(jAll))setP('rxMtx','y');
   }else if(fid==='tx'){
    if(hasAct('steroid'))setP('txSteroid','y');
    const txSrc=srcCl+' '+active.join(' ');
    const txSot=/\b(?:organ\s+transplant|kidney\s+transplant|renal\s+transplant|liver\s+transplant|heart\s+transplant|lung\s+transplant|transplant\s+recipient|tacrolimus|prograf|cyclosporine|ciclosporin|neoral|sandimmune|sirolimus|rapamune|zortress|belatacept|nulojix)\b/i.test(txSrc);
    const txOncDrug=/\b(?:pembrolizumab|keytruda|nivolumab|opdivo|atezolizumab|tecentriq|durvalumab|imfinzi|ipilimumab|yervoy|avelumab|cemiplimab|carboplatin|cisplatin|oxaliplatin|pemetrexed|paclitaxel|docetaxel|gemcitabine|doxorubicin|fluorouracil|5-fu|capecitabine|irinotecan|temozolomide|osimertinib|tagrisso|erlotinib|gefitinib|alectinib|lorlatinib|crizotinib|imatinib|gleevec|dasatinib|nilotinib|ibrutinib|venetoclax|lenalidomide|revlimid|bortezomib|velcade|trastuzumab|herceptin|pertuzumab|cetuximab|erbitux|checkpoint\s+inhibitor)\b/i.test(txSrc);
    const txOncDx=/\b(?:lung\s+cancer|nsclc|sclc|breast\s+cancer|colon\s+cancer|colorectal\s+cancer|prostate\s+cancer|pancreatic\s+cancer|ovarian\s+cancer|melanoma|sarcoma|carcinoma|adenocarcinoma|malignan(?:cy|t)|neoplasm|oncolog(?:y|ic)|chemo(?:therapy)?|chemoradiation|chemo-?rt)\b/i.test(clinAll);
    const txImid=/\b(?:adalimumab|humira|infliximab|remicade|etanercept|enbrel|tocilizumab|actemra|abatacept|orencia|tofacitinib|xeljanz|upadacitinib|rinvoq|secukinumab|cosentyx|ustekinumab|stelara|skyrizi|risankizumab|dupixent|dupilumab|taltz|ixekizumab|tremfya|guselkumab|olumiant|baricitinib|cimzia|certolizumab|simponi|golimumab|kevzara|sarilumab|leflunomide|arava)\b/i.test(txSrc);
    const txOth=/\b(?:hiv|aids|hsct|bmt|bone\s+marrow\s+transplant|stem\s+cell\s+transplant|primary\s+immunodeficiency)\b/i.test(txSrc);
    const txCyto=/\b(?:carboplatin|cisplatin|oxaliplatin|pemetrexed|paclitaxel|docetaxel|gemcitabine|doxorubicin|cyclophosphamide|fluorouracil|5-fu|capecitabine|irinotecan|temozolomide|chemo(?:therapy)?|chemoradiation|chemo-?rt)\b/i.test(txSrc);
    const hasOnc=txOncDrug||(txOncDx&&active.some(h=>/chemo|immunosuppress|targeted|immunotherap|rituximab|cyclophosphamide/i.test(h)));
    if(txSot&&!hasOnc&&!txImid)preset.txType='sot';
    else if(hasOnc&&!txSot&&!txImid){preset.txType='onc';if(txCyto)setP('txOncTx','y');}
    else if(txImid&&!txSot&&!hasOnc)preset.txType='imid';
    else if(txOth&&!txSot&&!hasOnc&&!txImid)preset.txType='oth';
    else delete preset.txType;
   }else if(fid==='cnsdep'){
    if(hasAct('pulm')||/\b(?:osa|sleep\s+apnea|cpap|bipap|copd)\b/i.test(clinAll)||(ageVal!=null&&ageVal>=65))setP('cdResp','y');
   }else if(fid==='mh'){
    if(/\b(?:duchenne|becker|dmd|bmd)\b/i.test(jAll))setP('mhStat','dmd');
    else if(/\b(?:malignant\s+hyperthermia|\bmh\b|ryr1|cacna1s|central\s+core|king[- ]denborough)\b/i.test(jAll))setP('mhStat','hx');
   }else if(fid==='glp1'){
    if(/\b(?:nausea|vomiting|retching|bloating|abdominal\s+pain)\b/i.test(srcCl)&&!NEG_RE.test(srcCl))setP('glpGi','y');
    if(/\b(?:dose[- ]escalation|escalating|titrating\s+up|increasing\s+dose|just\s+started)\b/i.test(srcCl))setP('glpEsc','y');
   }else if(fid==='preg'){
    if(/\b(?:preeclampsia|eclampsia|high[- ]risk\s+pregnancy|gestational\s+(?:hypertension|htn))\b/.test(jAll))setP('pgTri','hi');
    else if(/\b(?:1st|first)\s+trimester\b/.test(jAll))setP('pgTri','t1');
    else if(/\b(?:2nd|second)\s+trimester\b/.test(jAll))setP('pgTri','t2');
    else if(/\b(?:3rd|third)\s+trimester\b/.test(jAll))setP('pgTri','t3');
    else{
     const wmP=srcCl.match(/\b(\d{1,2})\s*(?:w\d+d|wks?|weeks?)\b(?!\s+ago\b)/i)||srcCl.match(/\bega\s*(\d{1,2})\s*w\b/i);
     if(wmP){const wk=+wmP[1];if(wk>=1&&wk<=13)setP('pgTri','t1');else if(wk>=14&&wk<=27)setP('pgTri','t2');else if(wk>=28&&wk<=42)setP('pgTri','t3');}
    }
   }else if(fid==='liver'){
    if((b.clauses&&b.clauses.length?b.clauses:active).some(c=>!A_NEONATAL_RE.test(c)&&/\b(?:decompensated|ascites|jaundice|icterus|encephalopathy|varices|variceal|child[- ]?pugh\s*[bc]|esld|end[- ]stage\s+liver|liver\s+failure|hepatic\s+failure)\b/i.test(c)))setP('lvDec','y');
    else if(/\bcompensated\b/.test(jAll)&&!/\bdecompensated\b/.test(jAll))setP('lvDec','n');
   }else if(fid==='cardiac'){
    if(/\b(?:heart\s+failure|chf|hfref|hfpef|reduced\s+ef|(?:lv)?ef\s*[<≤:=]?\s*[1-4]\d\s*%)\b/.test(jAll))setP('cvHf','y');
    const cSrc=b.clauses&&b.clauses.length?b.clauses:active;
    if(/\b(?:unstable\s+angina|decompensated|(?:severe|critical|symptomatic)\s+(?:aortic|mitral|pulmonary|as\b|ms\b|ph\b)|hcm|hypertrophic\s+cardiomyopathy|uncontrolled\s+(?:arrhythmia|afib|a-fib|atrial\s+fibrillation))\b/.test(jAll)||cSrc.some(c=>{const rm=c.match(/\brvr\b/i);return rm&&!clauseNegated(c,rm.index)}))setP('cvType','unstable');
    else{
     const recHit=(b.clauses||active).some(c=>/\b(?:recent\s+(?:mi|stroke|cva|stent|pci|des)|nstemi|stemi|acute\s+(?:mi|vte|dvt|pe)|(?:mi|stent|pci|des|stroke|cva)\s+(?:placed\s+)?(?:[1-9]|1[0-2])\s*(?:days?|weeks?|wks?|mo|mos|months?)\s+ago)\b/i.test(c)&&!isOldEvent(c));
     if(recHit){
      setP('cvType','recent');
      if(/\b(?:(?:[1-9]|[12]\d)\s*days?|[1-4]\s*(?:wks?|weeks?))\s+ago\b/i.test(srcCl))setP('cvWin','d30');
      else if(/\b(?:(?:[5-9]|1[0-2])\s*(?:wks?|weeks?)|[1-3]\s*(?:mo|mos|months?))\s+ago\b/i.test(srcCl))setP('cvWin','m13');
      else if(/\b(?:[4-9]|1[0-2])\s*(?:mo|mos|months?)\s+ago\b/i.test(srcCl))setP('cvWin','m3p');
     }
    }
   }else if(fid==='pulm'){
    const pCl=b.clauses&&b.clauses.length?b.clauses:active;
    if(active.some(h=>/^spo2\s/i.test(h))||pCl.some(c=>aLive(c,/\b(?:pneumonia|wheez\w*|upper\s+respiratory|\buri\b|flare|exacerbation|asthma\s+attack|covid(?:-?19)?|influenza)\b/i)))setP('puStatus','acute');
    else if(/\b(?:home\s+(?:o2|oxygen)|supplemental\s+oxygen|\d+\s*l(?:\/min)?\s*(?:o2|oxygen|nc)|oxygen\s+concentrator|severe\s+(?:copd|asthma))\b/.test(jAll))setP('puStatus','sev');
    else if(/\b(?:osa|obstructive\s+sleep\s+apnea|cpap|bipap)\b/.test(jAll)&&!/\b(?:asthma|copd|emphysema|bronchitis|interstitial|fibrosis)\b/.test(jAll))setP('puStatus','osa');
   }else if(fid==='thyroid'){
    if(active.some(h=>h==='ptu'||/^graves/i.test(h)))setP('thType','hyper');
    else if(active.some(h=>/^(?:hashimoto|unithroid|np\s+thyroid|cytomel|liothyronine)/i.test(h)))setP('thType','hypo');
    if(/\b(?:(?:uncontrolled|overt|decompensated)\s+(?:hyper(?:thyroid(?:ism)?)?|hypo(?:thyroid(?:ism)?)?|graves(?:\s+disease)?|thyroid(?:\s+disease)?)|thyrotoxic(?:osis)?|thyroid\s+storm|myxedema)\b/.test(jAll))setP('thCtrl','n');
    else if(/\b(?:euthyroid|controlled\s+(?:hyper(?:thyroid(?:ism)?)?|hypo(?:thyroid(?:ism)?)?|graves(?:\s+disease)?|thyroid(?:\s+disease)?))\b/.test(jAll))setP('thCtrl','y');
   }else if(fid==='scd'){
    if(/\b(?:crisis|vaso[- ]?occlusive|acute\s+chest)\b/.test(jAll))setP('scCrisis','y');
    if(/\b(?:hbss|hbs\s*beta|hbsβ|hemoglobin\s+ss)\b/.test(jAll))setP('scGeno','y');
   }else if(fid==='anemia'){
    if(active.some(h=>/^hgb\s/i.test(h))||/\bsevere\s+anemia\b/i.test(jAll))setP('anSev','y');
    const aCl=b.clauses&&b.clauses.length?b.clauses:active;
    if(active.some(h=>/^anc\s/i.test(h))||aCl.some(c=>{const am=c.match(/\b(?:neutropen|pancytopenia|aplastic|myelodysplastic|\bmds\b|acute\s+(?:myeloid|lymphoblastic|lymphocytic)\s+leukemia|\baml\b|marrow\s+failure)\b/i);return am&&!LEUK_REM_RE.test(c)&&!aHistorical(c,am.index,am[0].length)}))setP('anAnc','y');
   }else if(fid==='mg'){
    if(/\b(?:myasthenic\s+crisis|bulbar)\b/.test(jAll))setP('mgBulbar','y');
   }else if(fid==='seizure'){
    if(/\b(?:uncontrolled\s+seizures?|status\s+epilepticus)\b/.test(jAll))setP('szCtrl','n');
   }else if(fid==='substance'){
    if((b.clauses&&b.clauses.length?b.clauses:active).some(c=>aLive(c,/\b(?:intoxicat\w*|withdrawal|delirium\s+tremens|dts)\b/i)))setP('suNow','y');
    if(/\b(?:cocaine|meth|stimulant|amphetamine)\b/.test(jAll))setP('suType','stim');
    else if(/\b(?:etoh|alcohol|\baud\b|heavy\s+drinking|daily\s+drinking)\b/.test(jAll))setP('suType','etoh');
    else if(/\b(?:weed|marijuana|cannabis|thc|edibles)\b/.test(jAll))setP('suType','can');
   }else if(fid==='steroid'){
    if(/\b(?:adrenal\s+insufficiency|addison)\b/.test(jAll))setP('stAI','y');
    const stCl=b.clauses&&b.clauses.length?b.clauses:active;
    const stExclude=/\b(?:cream|ointment|lotion|gel|ophthalmic|eye\s+drops?|drops?|nasal\s+spray|dose\s*pak|dose\s*pack|[3-7][- ]day|taper|short\s+burst|chemo(?:therapy)?\s+days?|antiemetic|0\.5\s*%|1\s*%)\b/i;
    if(stCl.some(c=>!stExclude.test(c)&&/\b(?:chronic\s+(?:prednisone|steroids?)|long[- ]term\s+steroids?|prednisone\s+(?:[5-9]|[1-9]\d)\s*mg|methylprednisolone\s+(?:[4-9]|[1-9]\d)\s*mg|dexamethasone|hydrocortisone)\b/i.test(c)))setP('stRisk','y');
   }else if(fid==='hae'){
    if(/\b(?:ace[- ]?i\s+angioedema|angioedema\s+(?:from|on|due\s+to|with)\s+(?:lisinopril|enalapril|ramipril|benazepril|ace))\b/.test(jAll))setP('haeType','acei');
    else if(/\b(?:hereditary\s+angioedema|\bhae\b|c1[- ]?(?:inh|esterase)|icatibant|firazyr|berinert|cinryze|takhzyro|lanadelumab)\b/i.test(jAll))setP('haeType','hae');
   }else if(fid==='sglt2'){
    if(/\b(?:empagliflozin|jardiance|dapagliflozin|farxiga|canagliflozin|invokana|synjardy|xigduo|invokamet|glyxambi|qtern|trijardy|bexagliflozin|brenzavvy|sotagliflozin|inpefa)\b/.test(jAll))setP('sgAg','std');
   }else if(fid==='ie'){
    const ieCl=b.clauses&&b.clauses.length?b.clauses:active;
    if(ieCl.some(c=>STEP_B_RE.some(([re])=>{const m=c.match(re);return m&&!clauseNegated(c,m.index)&&!clauseFamily(c,m.index)})))setP('ieHi','y');
    else if(/\b(?:joint\s+replacement|hip\s+replacement|knee\s+replacement|total\s+(?:knee|hip|shoulder)|tka|tha|tkr|thr|artificial\s+(?:joint|hip|knee)|prosthetic\s+joint)\b/.test(jAll)&&!/\b(?:valve|endocarditis|chd|lvad|mitraclip)\b/.test(jAll))setP('ieHi','n');
   }else if(fid==='allergy'){
    if(allergies.some(a=>/\b(?:penicillin|amoxicillin|ampicillin|augmentin)\b/i.test(a)&&hasUnnegAnaph(a))){setP('alType','abx');setP('alSev','ig');}
   }
  }

  const hitsShown=(isAct?active:isPast?past:soft?[...new Set(b.soft.map(x=>x[1]))]:neg).slice(0,3).join(', ');
  if(b.extraNote)notes.push(b.extraNote);
  notes.push(`matched “${hitsShown}”`);
  if(inA)notes.push('already in assessment');
  if(famBleed)notes.push('family history, not the patient — not selected');
  if(topicalOnly)notes.push('topical / local steroid — tick only if systemic risk');
  if(isNeg)notes.push('reads as negated — not selected');
  else if(soft)notes.push(soft==='test'?'named as a test, no result — not selected':'only in a differential diagnosis or risk discussion — not selected');
  else if(isPast)notes.push(PAST_OK.has(fid)?'past exposure still counts':'discontinued / past — tick only if active');

  items.push({key:'f:'+fid,kind:'f',id:fid,def,preset,hits:eff,label:f.t,note:notes.join('; '),...(b.fam&&!b.own?{fam:true}:{}),...(isNeg?{read:'neg'}:isPast?{read:'past'}:soft?{read:soft}:{})});

  /* Link active findings to Pre-op step triggers (never triggers step b for joint/murmur!). */
  if(isAct){
   const joined=active.join(' ');
   const srcCl=(b.clauses&&b.clauses.length?b.clauses:active);
   if(fid==='bleeddx'&&!famBleed)addStep('a',true,'bleeding disorder');
   if(['doac','fxia','warfarin','antiplatelet'].includes(fid))addStep('c',true,hitsShown);
   if(fid==='antires')addStep('d',true,hitsShown);
   if(['sglt2','glp1'].includes(fid))addStep('d2',true,hitsShown);
   if(fid==='ie'&&preset.ieHi==='y')addStep('b',true,hitsShown);
   if(fid==='cardiac'){
    const oldOnly=/\b(recent mi|myocardial infarction|heart attack|nstemi|stemi|recent stroke|cva)\b/i.test(joined)&&srcCl.every(c=>isOldEvent(c))&&!/\b(hcm|hypertrophic cardiomyopathy|decompensated (?:heart failure|hf|chf)|unstable|hr \d+|(?:severe|critical|symptomatic)\s+(?:as|ms|ph|aortic|mitral|pulmonary))\b/i.test(joined)&&!srcCl.some(c=>aLive(c,A_VTE_HTN_RE)||A_HIGH_AVB_RE.test(c));
    if(!oldOnly&&/\b(hcm|hypertrophic cardiomyopathy|decompensated (?:heart failure|hf|chf)|unstable|recent mi|myocardial infarction|heart attack|nstemi|stemi|recent stroke|cva|hr \d+|(?:severe|critical|symptomatic)\s+(?:as|ms|ph))\b/i.test(joined))addStep('a',true,hitsShown);
    /* VTE / hypertensive crisis count only when current (not history-of, dated ≥2 y or treated to completion); AV block only when high-grade. */
    if(srcCl.some(c=>aLive(c,A_VTE_HTN_RE)||A_HIGH_AVB_RE.test(c)&&!clauseNegated(c,c.search(A_HIGH_AVB_RE))))addStep('a',true,hitsShown);
    addStep('org',true,hitsShown);
   }
   if(fid==='thyroid'){
    if(srcCl.some(c=>aLive(c,/\b(thyrotoxic|thyrotoxicosis|thyroid storm|myxedema|pheochromocytoma|pheo)\b/i)))addStep('a',true,hitsShown);
    addStep('org',true,hitsShown);
   }
   if(fid==='liver'){
    if(srcCl.some(c=>!A_NEONATAL_RE.test(c)&&/\b(decompensated|ascites|jaundice|icterus|encephalopathy|varices|variceal|child[- ]?pugh\s*[bc]|esld|end[- ]stage\s+liver|liver failure|hepatic failure)\b/i.test(c)))addStep('a',true,hitsShown);
    addStep('org',true,hitsShown);
   }
   if(fid==='pulm'){
    if(preset.puStatus==='acute'){addStep('a',true,hitsShown);addStep('sedFit',true,hitsShown);}
    else if(/\b(home oxygen|home o2|supplemental oxygen|oxygen concentrator|copd|emphysema|chronic bronchitis|asthma|interstitial lung|pulmonary fibrosis|l\/min|o2|oxygen)\b/i.test(joined))addStep('org',true,hitsShown);
   }
   if(fid==='substance'){
    if(srcCl.some(c=>aLive(c,/\b(intoxicat|withdrawal|delirium tremens|dts)/i)))addStep('a',true,hitsShown);
    else addStep('org',true,hitsShown);
   }
   if(fid==='anemia'){
    if(preset.anSev==='y'||preset.anAnc==='y')addStep('a',true,hitsShown);
    else addStep('org',true,hitsShown);
   }
   if(fid==='scd'){
    if(/\b(crisis|vaso-occlusive|acute chest)\b/i.test(joined))addStep('a',true,hitsShown);
    addStep('org',true,hitsShown);
   }
   if(fid==='mh')addStep('sedFit',true,'MH susceptibility / myopathy');
   if(fid==='steroid'&&!topicalOnly)addStep('org',true,hitsShown);
   if(['renal','preg','tx','hae','mg','seizure','allergy','cied','bupe','cnsdep','rxint','epix'].includes(fid))addStep('org',true,hitsShown);
  }else if(isPast&&PAST_OK.has(fid)){
   if(fid==='antires')addStep('d',true,`prior ${hitsShown}`);
  }
 }

 /* Step a: BP ≥180/110 (strictly BP-labeled or mmHg; never matches 70/30 or 875/125). */
 const bpRe=/(?:\b(?:bp|b\/p|blood\s+pressure)\s*[:=]?\s*(\d{2,3})\s*\/\s*(\d{2,3})\b|\b(\d{2,3})\s*\/\s*(\d{2,3})\s*mm\s*hg\b)/gi;
 let bm;while((bm=bpRe.exec(clinAll))){
  const sys=+(bm[1]||bm[3]),dia=+(bm[2]||bm[4]);
  if(sys>=60&&sys<=300&&dia>=30&&dia<=200&&sys>dia){
   if(sys>=180||dia>=110)addStep('a',true,`BP ${sys}/${dia} (≥180/110)`);
  }
 }

 /* Step e: explicit anesthesia intent (ignore negated or historical mentions). */
 const planSedGa=an.length===1&&!ctxUncertain(tAll,an[0][1])&&(an[0][0]==='sed'||an[0][0]==='ga');
 if(an.length===1&&!ctxUncertain(tAll,an[0][1])){
  if(an[0][0]==='sed'||an[0][0]==='ga')addStep('e',true,an[0][1]);
  else if(an[0][0]==='la')addStep('e',false,an[0][1]);
 }
 /* Step sedFit: pediatric sedation (<13 y or <40 kg) or BMI ≥40 (explicit or from height+weight) when sedation/GA is planned. */
 const bmiM=tAll.match(/\bbmi\s*[:=]?\s*(\d{2}(?:\.\d+)?)\b/);
 const calcBmi=!bmiM&&wtMatches.length===1&&heightM?Math.round((wtMatches[0].kg/(heightM*heightM))*10)/10:null;
 const effBmi=bmiM?+bmiM[1]:calcBmi;
 if(planSedGa){
  if(effBmi!=null&&effBmi>=40)addStep('sedFit',true,bmiM?`BMI ${bmiM[1]} (≥40)`:`BMI ${calcBmi} (from height/weight)`);
  if((ageVal!=null&&ageVal<13)||(wtMatches.length===1&&wtMatches[0].kg<40))addStep('sedFit',true,'age <13 y or weight <40 kg');
 }

 /* STOP-Bang factor extraction (positive clues only; never sets sbTouched on Apply). */
 const sbKeys=[];
 const addSB=(k,cond)=>{if(cond&&!sbKeys.includes(k))sbKeys.push(k)};
 if(/\b(?:snor(?:e|es|ed|ing))\b/i.test(clinAll)&&!clauseNegated(tAll,Math.max(0,tAll.search(/\bsnor/))))addSB('s',true);
 if(/\b(?:tired|daytime\s+sleepiness|excessive\s+sleepiness|somnolence)\b/i.test(clinAll)&&!clauseNegated(tAll,Math.max(0,tAll.search(/\b(?:tired|daytime|sleepiness|somnolence)/))))addSB('t',true);
 const oIdx=tAll.search(/\b(?:observed\s+apnea|choking|osa|sleep\s+apnea|cpap|bipap)\b/);
 if(oIdx>=0&&!clauseNegated(tAll,oIdx))addSB('o',true);
 const pIdx=tAll.search(/\b(?:htn|hypertension|high\s+blood\s+pressure)\b/);
 if(pIdx>=0&&!clauseNegated(tAll,pIdx))addSB('p',true);
 if((effBmi!=null&&effBmi>35)||/\bmorbid(?:ly)?\s+obese|morbid\s+obesity\b/i.test(clinAll))addSB('b',true);
 if(ageVal!=null&&ageVal>50)addSB('a',true);
 const isMale=/\b(?:\d{1,3}\+?\s*m|m\s*\/\s*\d{1,3}\+?|male|man|(?:sex|gender)\s*[:=]?\s*(?:m|male))\b/i.test(clinAll)&&!/\b(?:\d{1,3}\+?\s*f|f\s*\/\s*\d{1,3}\+?|female|woman|(?:sex|gender)\s*[:=]?\s*(?:f|female))\b/i.test(clinAll);
 const isFemale=/\b(?:\d{1,3}\+?\s*f|f\s*\/\s*\d{1,3}\+?|female|woman|(?:sex|gender)\s*[:=]?\s*(?:f|female))\b/i.test(clinAll);
 const neckM=tAll.match(/\bneck(?:\s+circumference|\s+size)?\s*[:=]?\s*(\d{2}(?:\.\d+)?)\s*(cm|in|inch|inches|")?\b/);
 if(neckM){
  const nv=+neckM[1],u=neckM[2]||'cm',cm=/^i|^"/.test(u)?nv*2.54:nv;
  if(cm>=(isFemale&&!isMale?41:43))addSB('n',true);
 }
 if(fromAi&&/\blarge\s+neck\b/i.test(clinAll))addSB('n',true);
 if(isMale)addSB('g',true);

 const sbExp=tAll.match(/\bstop[- ]?bang\s*[:=]?\s*(\d)\b/);
 if(sbKeys.length>0){
  const lbls=SB.filter(([k])=>sbKeys.includes(k)).map(([,l])=>l);
  items.push({key:'sb',kind:'sb',keys:sbKeys,def:true,label:`STOP-Bang clues (${sbKeys.length}/8 detected)`,note:`${lbls.join(', ')} — pre-fills boxes for you to review (does not auto-skip step)`});
 }
 if((sbExp&&+sbExp[1]>=3)||sbKeys.length>=3){
  modSet.add('sed');
  addStep('f',true,sbExp&&+sbExp[1]>=3?`STOP-Bang ${sbExp[1]}/8`:`≥3 STOP-Bang clues (${sbKeys.length}/8)`);
 }

 /* Materialize step items in module order. */
 const stepOrder=['a','b','c','d','d2','org','e','sedFit','f','g'];
 const preNodes=M('preop').nodes;
 for(const sid of stepOrder){
  if(!stepFlags.has(sid))continue;
  const infoS=stepFlags.get(sid),n=preNodes[sid];if(!n||!n.q)continue;
  if(RISK_STEPS.has(sid)&&infoS.v===false)continue;
  const why=infoS.whys.join(', ');
  items.push({
   key:'step:preop:'+sid,kind:'step',mod:'preop',id:sid,val:infoS.v,why,def:true,
   label:`Pre-op: ${n.q.replace(/\?$/,'')} → ${infoS.v?'Yes':'No'}`,
   note:why?`evidence: ${why} (you confirm each step)`:'you confirm each step'
  });
 }

 /* Cross-finding post-pass for cnsdep cdResp when STOP-Bang >=3 clues are present. */
 if(sbKeys.length>=3){
  const cdIt=items.find(i=>i.key==='f:cnsdep');
  if(cdIt&&cdIt.preset&&cdIt.preset.cdResp===undefined)cdIt.preset.cdResp='y';
 }
 /* Domain coverage summary (for multi-tab EHR capture completeness strip). */
 const domains={
  meds:seenSecs.has('meds')||items.some(i=>i.kind==='f'&&FX[i.id]?.kind==='Medication'),
  pmh:seenSecs.has('pmh')||items.some(i=>i.kind==='f'&&FX[i.id]?.kind!=='Medication'&&!['inr','plt','a1c','allergy'].includes(i.id)),
  vitalsLabs:seenSecs.has('vitals')||seenSecs.has('labs')||items.some(i=>i.kind==='lab'||i.kind==='wt')||/\b(?:bp|b\/p|hr|spo2|temp|bmi)\b/i.test(clinAll),
  allergies:seenSecs.has('allergy')||allergies.length>0||/\b(?:nkda|nka|no\s+known\s+(?:drug\s+)?allergies)\b/i.test(rawStr),
  plan:items.some(i=>i.kind==='ctx'&&(i.k==='proc'||i.k==='anes'||i.k==='urg'))
 };
 const unrec=[...unrecSet].slice(0,12);
 const tPlan=clinLines.filter(x=>x.sec==='plan'&&!HIST_CTX.test(x.text)&&!PAST_RE.test(x.text)&&!isOldEvent(x.text)).map(x=>x.text).join('\n').toLowerCase();
 const aoxM=tPlan?tPlan.match(/\b(?:all[- ]?on[- ]?\d|full[- ]?arch)\b/):null;
 const impM=tPlan&&!aoxM?tPlan.match(/\bimplant/):null;
 const grfM=tPlan?tPlan.match(/\bgraft/):null;
 const sinM=tPlan?tPlan.match(/\bsinus\s+lift\b/):null;
 const v2Hint={
  proc:aoxM&&!ctxUncertain(tPlan,aoxM[0])?'aox':impM&&!ctxUncertain(tPlan,impM[0])?'imp':null,
  grf:!!(grfM&&!ctxUncertain(tPlan,grfM[0])),
  sin:!!(sinM&&!ctxUncertain(tPlan,sinM[0]))
 };
 if(secEntries.some(x=>['meds','general'].includes(x.sec)&&BARE_DOSE_RE.test(x.text)))hints.push('Some doses were scanned as a separate column or line, so Compass did not match them to a drug. Check the chart for each dose.');
 if(layoutFlags.apart)hints.push('Some vital or lab names were scanned apart from their values, so Compass did not match them. Check the chart for each value.');
 const odd=clinLines.filter(x=>x.sec==='labs'&&/^[a-z][a-z0-9 .()\/-]*\s[<>]?\d+(?:\.\d+)?(?![\d\/])/i.test(x.text)&&!vitalLabFacts([x]).labs.length&&!vitalLabFacts([x]).vitals.length).length;
 if(odd)hints.push(`${odd} lab line${odd>1?'s have a name':' has a name'} Compass does not know. Check the chart.`);
 const facts={...vitalLabFacts(clinLines),doses:doseFacts(clinLines,matchedWords),planned:plannedFacts(clinLines),history:historyFacts(clinLines),family:[...famFacts.values()].map(x=>`${x.hit} (${x.rel})`)};
 /* What only the AI wrote is offered unticked, unless the scanned text already gave that item. */
 if(aiExtra.length){
  const x=parse(aiExtra.join('\n'),{inner:true}),slot=i=>i.kind==='lab'?'lab:'+i.k:i.kind==='wt'?'wt':i.key;
  const have=new Set(items.map(slot));
  x.items.filter(i=>['f','lab','wt','ctx'].includes(i.kind)&&!have.has(slot(i))).forEach(i=>items.push({...i,def:false,read:i.read||'ai',note:['not found in the scanned text — not selected',i.note].filter(Boolean).join('; ')}));
  /* Same category, but a name the scanned text does not show: say so, never hide it. */
  const lost=x.items.filter(i=>i.kind==='f'&&have.has(slot(i))).flatMap(i=>{const cur=items.find(o=>o.key===i.key&&!o.def);return cur?matchedNames(i).filter(n=>!matchedNames(cur).includes(n)):[]});
  if(lost.length)hints.push(`The AI text also names ${[...new Set(lost)].map(n=>`“${n}”`).join(', ')}, which Compass could not confirm in the scanned text. Check the chart.`);
  const alg=x.allergies.filter(a=>!allergies.includes(a));
  if(alg.length)hints.push('The AI text names an allergy that is not in the scanned text. Check the chart.');
 }
 if(fromAi){
  items.forEach(it=>{
   it.ai=true;
   if(!/^On-device AI/i.test(it.note||''))it.note=['On-device AI — verify',it.note].filter(Boolean).join('; ');
  });
  return{items,allergies,unrec,phi,hints,info,sbKeys,modules:[...modSet],source:'ai',tabCount,domains,v2Hint,facts};
 }
 return{items,allergies,unrec,phi,hints,info,sbKeys,modules:[...modSet],tabCount,domains,v2Hint,facts,...(opts&&opts.inner?{offTerms:offTerms(fBuckets,famFacts)}:{})};
}

function apply(parsed,picks,ctxOv){
 if(!parsed||!Array.isArray(parsed.items))return false;
 const picked=it=>{
  if(picks&&Object.prototype.hasOwnProperty.call(picks,it.key))return!!picks[it.key];
  return!!it.def;
 };
 const sel=parsed.items.filter(picked);
 const ov=ctxOv&&typeof ctxOv==='object'?ctxOv:{};
 const hasOv=!!(ov.proc||ov.anes);
 if(!sel.length&&!hasOv)return false;
 /* Reject conflicting multi-selections for the same lab or weight. */
 const labs=sel.filter(i=>i.kind==='lab');
 if(labs.some(i=>labs.filter(j=>j.k===i.k).length>1))return false;
 if(sel.filter(i=>i.kind==='wt').length>1)return false;

 const before=planBeforeEdit(),cleared=[];
 S.asmt=S.asmt||[];
 const addF=id=>{if(!S.asmt.includes(id))S.asmt.push(id)};

 sel.filter(i=>i.kind==='ctx').forEach(i=>{S.pf[i.k]=i.v});
 if(ov.proc&&CTXQ.proc?.opts.some(o=>o[0]===ov.proc))S.pf.proc=ov.proc;
 if(ov.anes&&CTXQ.anes?.opts.some(o=>o[0]===ov.anes))S.pf.anes=ov.anes;
 sel.filter(i=>i.kind==='wt').forEach(i=>{S.wt=i.kg;S.wtIn={src:i.unit,raw:String(i.rawVal)}});
 sel.filter(i=>i.kind==='f').forEach(i=>{
  addF(i.id);
  const f=FX[i.id];
  if(i.preset&&f){
   Object.entries(i.preset).forEach(([k,v])=>{
    if(S.pf[k]===undefined||S.pf[k]==='u')S.pf[k]=v;
    else if(S.pf[k]!==v){
     const q=f.qs.find(x=>x.k===k),L=x=>q?((q.opts.find(o=>o[0]===x)||[])[1]||x):x;
     S.lkc=S.lkc||{};
     S.lkc[k]={fid:i.id,k,prev:S.pf[k],next:v,hit:i.hits&&i.hits[0]?i.hits[0]:i.id,prevL:L(S.pf[k]),nextL:L(v)};
    }
   });
  }
 });
 sel.filter(i=>i.kind==='lab').forEach(i=>{
  const r=i.r,L=r.L,st=labState(r);
  if(!st.same){
   const cl=L.stale.filter(k=>S.pf[k]!==undefined);
   cl.forEach(k=>{delete S.pf[k];cleared.push(k)});
   S.pf[L.k]=r.v;
   if(L.unitSel)S.pf[L.unitSel]=r.unit;
   if(S.lkc)delete S.lkc[L.k];
  }
  if(i.recency&&(S.pf[i.recency.k]===undefined||S.pf[i.recency.k]==='u'))S.pf[i.recency.k]=i.recency.v;
  addF(L.fid());
 });
 /* Pre-fill STOP-Bang boxes WITHOUT setting sbTouched so step f pauses for confirmation. */
 sel.filter(i=>i.kind==='sb').forEach(i=>{
  const inp=S.inp.preop=S.inp.preop||{};
  i.keys.forEach(k=>{inp['sb_'+k]=true});
 });
 const steps=sel.filter(i=>i.kind==='step');
 if(steps.length||ov.anes){
  const curMods=(S.scan&&S.scan.mods)||{};
  const pre={...(curMods.preop||{})};
  steps.forEach(i=>{
   if(RISK_STEPS.has(i.id)&&i.val===false)return;
   pre[i.id]={v:!!i.val,why:i.why||''};
  });
  if(ov.anes&&CTXQ.anes?.opts.some(o=>o[0]===ov.anes)){
   pre.e={v:ov.anes==='sed'||ov.anes==='ga',why:'selected in scan'};
  }
  S.scan={mods:{...curMods,preop:pre},rel:parsed.modules||[],unrecN:(parsed.unrec||[]).length};
  if(S.fast)delete S.fast;
 }
 /* Pre-stage v2 Patient Journey modifiers (in memory only; never erases existing selections). */
 if(typeof v2State==='function'){
  const v2=v2State();
  const addMod=m=>{if(typeof V2!=='undefined'&&V2.MODS.includes(m)&&!v2.mods.includes(m))v2.mods.push(m);};
  if(sel.some(i=>i.kind==='f'&&['doac','warfarin','antiplatelet','fxia'].includes(i.id)))addMod('ant');
  if(S.pf.anes==='sed'||S.pf.anes==='ga')addMod('sed');
  if(parsed.v2Hint){
   if(v2.proc==='ext3'&&parsed.v2Hint.proc)v2.proc=parsed.v2Hint.proc;
   if(parsed.v2Hint.grf)addMod('grf');
   if(parsed.v2Hint.sin)addMod('sin');
  }
 }
 recordPlanEdit(before,'preop scan',cleared);
 return true;
}

/* Pure read-only Decision Preview from ticked proposals — never mutates S and never returns 'proceed'. */
function preview(parsed,picks,ctxOv){
 if(!parsed||!Array.isArray(parsed.items))return null;
 const picked=it=>{
  if(picks&&Object.prototype.hasOwnProperty.call(picks,it.key))return!!picks[it.key];
  return!!it.def;
 };
 const sel=parsed.items.filter(picked);
 const ov=ctxOv&&typeof ctxOv==='object'?ctxOv:{};
 if(!sel.length&&!ov.proc&&!ov.anes)return null;
 const c={...S.pf};
 sel.filter(i=>i.kind==='ctx').forEach(i=>{c[i.k]=i.v;});
 if(ov.proc&&CTXQ.proc?.opts.some(o=>o[0]===ov.proc))c.proc=ov.proc;
 if(ov.anes&&CTXQ.anes?.opts.some(o=>o[0]===ov.anes))c.anes=ov.anes;
 const selLab=sel.filter(i=>i.kind==='lab');
 selLab.forEach(i=>{
  const r=i.r,L=r&&r.L;if(!L)return;
  if(c[L.k]===undefined||c[L.k]==='u'||!selLab.some(j=>j!==i&&j.k===i.k)){
   c[L.k]=r.v;if(L.unitSel)c[L.unitSel]=r.unit;
  }
  if(i.recency&&(c[i.recency.k]===undefined||c[i.recency.k]==='u'))c[i.recency.k]=i.recency.v;
 });
 const selF=sel.filter(i=>i.kind==='f');
 selF.forEach(i=>{
  if(i.preset)Object.entries(i.preset).forEach(([k,v])=>{if(c[k]===undefined||c[k]==='u')c[k]=v;});
 });
 const fids=[...new Set([...(S.asmt||[]),...selF.map(i=>i.id),...selLab.map(i=>i.r&&i.r.L&&i.r.L.fid()).filter(Boolean)])];
 let d=null,act='';
 const reasons=[],miss=[];
 const rank=x=>(typeof DRANK!=='undefined'&&DRANK[x])||0;
 for(const id of fids){
  const f=FX[id];if(!f||typeof f.plan!=='function')continue;
  try{
   const pl=f.plan(c);
   if(pl&&pl.d){
    if(!d||rank(pl.d)>rank(d)){d=pl.d;act=pl.act||'';}
    if(pl.d==='defer'||pl.d==='refer')reasons.push(`${f.t.split(' (')[0]}: ${pl.d}`);
    if(Array.isArray(pl.miss))pl.miss.forEach(m=>{if(m&&!miss.includes(m))miss.push(m);});
   }
  }catch(e){}
 }
 const steps=sel.filter(i=>i.kind==='step');
 const stA=steps.find(i=>i.id==='a'&&i.val===true);
 const stSed=steps.find(i=>i.id==='sedFit'&&i.val===true);
 if(stA&&rank('defer')>rank(d)){d='defer';act=`Pre-op step a flagged${stA.why?` (${stA.why})`:''} — defer elective surgery and optimize first.`;}
 else if(stSed&&rank('refer')>rank(d)){d='refer';act=`Office-sedation exclusion flagged${stSed.why?` (${stSed.why})`:''} — refer or move to a monitored/hospital setting.`;}
 if(stA)reasons.unshift(`Step a: ${stA.why||'unstable condition'}`);
 if(stSed)reasons.unshift(`Sedation fit: ${stSed.why||'exclusion flagged'}`);
 /* Safety invariant: preview never resolves to 'proceed'. */
 if(!d||d==='proceed'){
  d='modify';
  act=act||'Review and confirm each suggested Pre-op step and finding detail before finalizing.';
 }
 const META={
  defer:{tone:'def',label:'Preview: Likely defer elective'},
  refer:{tone:'ref',label:'Preview: Likely refer / hospital setting'},
  investigate:{tone:'inv',label:'Preview: Verify before proceeding'},
  modify:{tone:'mod',label:'Preview: Modify / confirm details'}
 };
 const m=META[d]||META.modify;
 return{d,tone:m.tone,label:m.label,act,reasons:[...new Set(reasons)].slice(0,4),miss:miss.slice(0,6),missAll:miss,fCount:fids.length,sCount:steps.length};
}

return{parse,apply,preview,detectPhi,stripPhi,detectStrengthNames,redactStrengthNames,aiAllergies,aiTerms,extractLabRecency,extractLabValues,parseCt2,isCt2,isOnDeviceScan,isAiOutput,SIRI_PROMPT,CT2_PROMPT};
})();
