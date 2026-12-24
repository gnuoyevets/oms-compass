/* OMS Compass acceptance checks: comprehensive Pre-op clearance (v3.69.0).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-preop-comprehensive.cjs
   Serves the repository on a local http server; every outside request is blocked. */
const path=require('path'),fs=require('fs'),http=require('http');const {chromium,devices}=require('playwright');
const ROOT=path.resolve(__dirname,'..'),T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',webmanifest:'application/manifest+json'};
const must=(c,m)=>{if(!c)throw new Error(m)};
const same=(a,b,m)=>must(JSON.stringify(a)===JSON.stringify(b),m+': got '+JSON.stringify(a)+', expected '+JSON.stringify(b));
const tests=[];const test=(name,fn)=>tests.push([name,fn]);
let browser,BASE,down=false;

async function app(o={}){
 const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1,serviceWorkers:o.sw?'allow':'block',colorScheme:o.dark?'dark':'light'});
 const p=await c.newPage();p.setDefaultTimeout(5000);p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
 await p.route(/^https?:\/\//,r=>{const u=new URL(r.request().url());return u.hostname!=='127.0.0.1'||(o.block&&o.block.test(u.pathname))?r.abort():r.continue()});
 await p.goto(BASE+'manifest.webmanifest');
 await p.evaluate(o=>{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode',o.mode||'colleague');if(o.hc)localStorage.setItem('omsCompassContrast','high')},{mode:o.mode,hc:o.hc});
 await p.goto(BASE);
 await p.waitForSelector('#in-q');
 return p;
}

test('1. Expanded Pre-op pathway (a → b → c → d → d2 → org → e → sedFit → f → g) adds org/nOrg and sedFit/oSedRisk with CZ safer defaults, preserves Step 1 mobile fit across 360×640, 390×664 and 430×740, updates the healthy-adult shortcut to “No to all 7”, and pauses safely on Unknown',async()=>{
 const p=await app();
 await p.evaluate(()=>{newPatient();open('preop')});
 const meta=await p.evaluate(()=>{
  const n=M('preop').nodes;
  return{
   hasOrg:!!(n.org&&n.org.q),
   hasNOrg:!!(n.nOrg&&n.nOrg.note),
   hasSedFit:!!(n.sedFit&&n.sedFit.q),
   hasOSedRisk:!!(n.oSedRisk&&n.oSedRisk.out),
   czOrg:CZ.preop&&CZ.preop.org,
   czSedFit:CZ.preop&&CZ.preop.sedFit,
   allNoText:(document.querySelector('[data-allno]')||{}).textContent||''
  };
 });
 must(meta.hasOrg&&meta.hasNOrg&&meta.hasSedFit&&meta.hasOSedRisk,'missing org/nOrg/sedFit/oSedRisk nodes: '+JSON.stringify(meta));
 same(meta.czOrg,1,'CZ.preop.org');
 same(meta.czSedFit,1,'CZ.preop.sedFit');
 must(/No to all 7/i.test(meta.allNoText),'healthy-adult shortcut text did not update to No to all 7: '+meta.allNoText);

 for(const [W,H] of [[360,640],[390,664],[430,740]]){
  await p.setViewportSize({width:W,height:H});
  const fit=await p.evaluate(()=>{
   const de=document.documentElement,a=document.querySelector('.fx-a'),u=document.querySelector('.fx-u');
   return{sh:de.scrollHeight,ih:innerHeight,sw:de.scrollWidth,cw:de.clientWidth,at:a&&a.getBoundingClientRect().top,ub:u&&u.getBoundingClientRect().bottom};
  });
  must(fit.sh<=fit.ih+1&&fit.sw<=fit.cw,`preop step 1 overflows at ${W}x${H}: ${JSON.stringify(fit)}`);
  must(fit.at>=56&&fit.ub<=fit.ih-56+1,`preop step 1 buttons outside thumb zone at ${W}x${H}: ${JSON.stringify(fit)}`);
 }

 await p.click('[data-allno]');
 const afterAll=await p.evaluate(()=>{
  const w=walk(M('preop')),ans=S.ans.preop||{};
  return{keys:Object.keys(ans).sort(),vals:Object.values(ans),out:w.out&&w.out.out,oLocal:M('preop').nodes.oLocal.out};
 });
 same(afterAll.keys,['a','b','c','d','d2','e','org'],'No to all 7 answered keys');
 must(afterAll.vals.every(v=>v===false),'No to all 7 must answer every step false');
 same(afterAll.out,afterAll.oLocal,'No to all 7 did not reach oLocal');

 const paths=await p.evaluate(()=>{
  const out={};
  newPatient();S.ans.preop={a:false,b:false,c:false,d:false,d2:false,org:true,e:false};
  const w1=walk(M('preop'));
  out.orgYes={out:w1.out&&w1.out.out,oLocal:M('preop').nodes.oLocal.out,hasNOrg:w1.steps.some(s=>s.id==='nOrg'&&s.note)};

  newPatient();S.ans.preop={a:false,b:false,c:false,d:false,d2:false,org:'u'};
  const w2=walk(M('preop')),p2=walkProv(M('preop'));
  out.orgUnk={unk:w2.unk&&w2.unk.id,assumed:p2.assumed.find(x=>x.id==='org')?.v};

  newPatient();S.ans.preop={a:false,b:false,c:false,d:false,d2:false,org:false,e:true,sedFit:true};
  const w3=walk(M('preop')),g3=gateDisp();
  out.sedRisk={out:w3.out&&w3.out.out,oSedRisk:M('preop').nodes.oSedRisk.out,tone:w3.out&&w3.out.tone,gate:g3&&g3.d};

  newPatient();S.ans.preop={a:false,b:false,c:false,d:false,d2:false,org:false,e:true,sedFit:'u'};
  const w4=walk(M('preop')),p4=walkProv(M('preop'));
  out.sedUnk={unk:w4.unk&&w4.unk.id,assumed:p4.assumed.find(x=>x.id==='sedFit')?.v};

  newPatient();S.ans.preop={a:false,b:false,c:false,d:false,d2:false,org:false,e:true,sedFit:false,f:false,g:false};
  const w5=walk(M('preop'));
  out.oSed={out:w5.out&&w5.out.out,exp:M('preop').nodes.oSed.out};
  return out;
 });
 same(paths.orgYes.out,paths.orgYes.oLocal,'org=true did not reach oLocal');
 must(paths.orgYes.hasNOrg,'org=true did not include note nOrg');
 same(paths.orgUnk,{unk:'org',assumed:true},'org=u must halt and assume true provisionally');
 same(paths.sedRisk,{out:paths.sedRisk.oSedRisk,oSedRisk:paths.sedRisk.oSedRisk,tone:'urgent',gate:'refer'},'sedFit=true must reach urgent oSedRisk and gate refer');
 same(paths.sedUnk,{unk:'sedFit',assumed:true},'sedFit=u must halt and assume true provisionally');
 same(paths.oSed.out,paths.oSed.exp,'sedFit=false,f=false,g=false must reach oSed');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('2. All 13 new primary-source-backed FIND cards (36 total findings) resolve canonical synonyms, render cleanly, keep Unknown/unanswered away from Proceed with actionable openItems, and carry cited non-draft sources in Colleague mode',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const newIds=['cardiac','pulm','liver','preg','thyroid','scd','anemia','hae','mh','mg','seizure','allergy','substance'];
  const synMap={
   cardiac:['aortic stenosis','heart failure','pulmonary hypertension','coronary stent'],
   pulm:['asthma','COPD','upper respiratory infection','home oxygen'],
   liver:['cirrhosis','ascites','hepatic encephalopathy'],
   preg:['pregnancy','pregnant','preeclampsia'],
   thyroid:['hyperthyroidism','methimazole','hypothyroidism','pheochromocytoma'],
   scd:['sickle cell','HbSS'],
   anemia:['severe anemia','neutropenia','MDS'],
   hae:['hereditary angioedema','Berinert','C1-INH'],
   mh:['malignant hyperthermia','central core disease','Duchenne'],
   mg:['myasthenia gravis','pyridostigmine'],
   seizure:['epilepsy','levetiracetam'],
   allergy:['latex allergy','chlorhexidine','local anesthetic allergy'],
   substance:['cannabis','alcohol withdrawal','intoxicated'],
   tx:['Humira','adalimumab','rituximab']
  };
  const errs=[];
  if(FIND.length!==36)errs.push(`FIND.length=${FIND.length}, expected 36`);
  for(const [id,terms] of Object.entries(synMap)){
   if(!FX[id]){errs.push(`missing FX.${id}`);continue}
   for(const term of terms){
    if(!findHits(term).some(h=>h.f.id===id))errs.push(`findHits("${term}") did not match ${id}`);
   }
  }
  for(const id of newIds){
   const f=FX[id];if(!f)continue;
   newPatient();S.draftMode=false;openFind(id);
   if(!document.getElementById('fdyn')?.innerHTML)errs.push(`${id}: empty #fdyn`);
   const p0=fPlan(f);
   if(p0.d==='proceed')errs.push(`${id}: unanswered resolved to proceed`);
   if(!p0.prov)errs.push(`${id}: unanswered not provisional`);
   if(p0.basis==='un')errs.push(`${id}: Colleague basis is unverified draft`);
   if(/\[verify/i.test([p0.act,...p0.steps,...p0.esc].join(' ')))errs.push(`${id}: contains [verify] tag`);
   if(!(p0.src&&p0.src.length))errs.push(`${id}: missing primary sources in p.src`);
   for(const k of p0.src||[]){if(!SRC[k]||!SRC[k].u||!String(SRC[k].u).trim())errs.push(`${id}: source ${k} missing SRC entry or URL`)}
   const oi=openItems([id],p0.miss),listed=[...oi.dec,...oi.fin];
   for(const q of fQs(f).filter(x=>!x.optional)){
    const it=listed.find(x=>x.k===q.k);
    if(!it||!it.act||!NACT[it.act[0]])errs.push(`${id}: open required question ${q.k} missing valid NACT in openItems`);
   }
   newPatient();S.draftMode=false;
   for(const q of fQs(f).filter(x=>!x.optional))S.pf[q.k]='u';
   const pu=fPlan(f);
   if(pu.d==='proceed')errs.push(`${id}: Unknown resolved to proceed`);
   if(!pu.prov)errs.push(`${id}: Unknown not provisional`);
  }
  return errs;
 });
 same(res,[],'new FIND cards check');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('3. High-lethality deferral and referral dispositions trigger accurately across all new organ-system finding cards in Colleague mode',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const evalF=(id,pf)=>{newPatient();S.draftMode=false;S.asmt=[id];S.pf={...pf};const pl=fPlan(FX[id]);return{d:pl.d,txt:[pl.act,...pl.steps,...pl.esc].join(' ')}};
  const cases=[
   ['cardiac',{cvType:'recent',cvWin:'d30',cvSym:'n',cvHf:'n',urg:'el'},r=>r.d==='defer','recent CV event <30d'],
   ['cardiac',{cvType:'unstable',cvSym:'y',cvHf:'y',urg:'el'},r=>r.d==='defer'&&/cardiology|optimiz/i.test(r.txt),'unstable cardiac'],
   ['thyroid',{thType:'hyper',thCtrl:'n',urg:'el'},r=>r.d==='defer'&&/thyroid storm|euthyroid/i.test(r.txt),'uncontrolled hyperthyroidism'],
   ['thyroid',{thType:'pheo',urg:'el'},r=>r.d==='defer'&&/epinephrine|catecholamine/i.test(r.txt),'pheochromocytoma'],
   ['pulm',{puStatus:'acute',puSteroid:'n',anes:'sed',urg:'el'},r=>r.d==='defer','acute pulm/URI'],
   ['pulm',{puStatus:'sev',puSteroid:'n',anes:'sed',urg:'el'},r=>r.d==='refer','severe pulm sedation'],
   ['liver',{lvDec:'y'},r=>r.d==='refer'&&/hepatology/i.test(r.txt)&&/2\s*g|2000\s*mg/i.test(r.txt)&&/nsaid/i.test(r.txt),'decompensated liver'],
   ['preg',{pgTri:'t2',proc:'high',anes:'sed',urg:'el'},r=>r.d==='defer','elective major in pregnancy'],
   ['preg',{pgTri:'t2',proc:'low',anes:'la',urg:'urg'},r=>r.d==='modify'&&/treat now|urgent/i.test(r.txt)&&/nitrous|n2o|n₂o/i.test(r.txt)&&/nsaid/i.test(r.txt),'urgent care in pregnancy'],
   ['hae',{haeType:'hae',haeStp:'n',proc:'low',urg:'el'},r=>r.d==='defer'&&/c1[- ]inh/i.test(r.txt)&&/laryngeal|airway|angioedema/i.test(r.txt),'HAE without prophylaxis'],
   ['scd',{scCrisis:'y',scGeno:'y',urg:'el'},r=>r.d==='defer','acute SCD crisis'],
   ['scd',{scCrisis:'n',scGeno:'y',proc:'high',anes:'sed',urg:'el'},r=>(r.d==='refer'||r.d==='investigate')&&/hematolog|transfus/i.test(r.txt),'high-risk SCD sedation'],
   ['anemia',{anSev:'y',anAnc:'n',urg:'el'},r=>r.d==='defer','severe anemia'],
   ['anemia',{anSev:'n',anAnc:'y',urg:'el'},r=>r.d==='defer'&&/neutropen|oncolog/i.test(r.txt),'neutropenia'],
   ['mg',{mgBulbar:'y',anes:'la'},r=>r.d==='defer','MG bulbar/crisis'],
   ['mg',{mgBulbar:'n',anes:'sed'},r=>r.d==='refer','MG sedation'],
   ['mg',{mgBulbar:'n',anes:'la'},r=>r.d==='modify'&&/fluoroquinolon/i.test(r.txt)&&/macrolid/i.test(r.txt),'MG antibiotic warnings'],
   ['mh',{mhStat:'hx',anes:'sed'},r=>r.d==='refer'&&/succinylcholine/i.test(r.txt)&&/volatile/i.test(r.txt),'MH sedation forbids triggers'],
   ['mh',{mhStat:'hx',anes:'la'},r=>(r.d==='proceed'||r.d==='modify')&&/local anesthetic/i.test(r.txt)&&/safe/i.test(r.txt),'MH local safe'],
   ['seizure',{szCtrl:'n',urg:'el'},r=>r.d==='defer','uncontrolled seizures'],
   ['allergy',{alType:'la',alSev:'ig',urg:'el'},r=>r.d==='defer'&&/allergist/i.test(r.txt),'IgE local anesthetic allergy'],
   ['substance',{suNow:'y',suType:'can',urg:'el'},r=>r.d==='defer'&&/intoxicat/i.test(r.txt),'acute cannabis intoxication']
  ];
  const errs=[];
  for(const [id,pf,pred,label] of cases){
   if(!FX[id]){errs.push(`${label}: missing FX.${id}`);continue}
   const r=evalF(id,pf);
   if(!pred(r))errs.push(`${label}: got d=${r.d}, txt=${r.txt.slice(0,180)}`);
  }
  return errs;
 });
 same(res,[],'organ-system dispositions');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('4. Cross-finding reconciliation suppresses routine ibuprofen and generic pain handouts in liver disease, pregnancy and heart failure, flags MG+IE and MH+sedation hazards, and detects Pre-op screen contradictions for a, org and sedFit',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const errs=[];
  const nsaidPairs=[
   ['liver',{age:'55',lvDec:'n',lvAct:'y'}],
   ['preg',{age:'29',pgTri:'t2'}],
   ['cardiac',{age:'70',cvType:'stable',cvSym:'n',cvHf:'y'}]
  ];
  for(const [fid,pf] of nsaidPairs){
   newPatient();S.asmt=['bupe',fid];S.pf={...pf};
   const m=asmtModel(),txt=asmtText();
   if(!m.suppressed.some(x=>/scheduled ibuprofen/i.test(x.text)))errs.push(`bupe+${fid}: scheduled ibuprofen not suppressed`);
   if(m.P.flatMap(x=>x.p.steps).some(t=>/scheduled ibuprofen/i.test(t)))errs.push(`bupe+${fid}: scheduled ibuprofen leaked into steps`);
   if(/scheduled ibuprofen/i.test(txt))errs.push(`bupe+${fid}: scheduled ibuprofen leaked into asmtText`);
   for(const lang of ['en','es','kea','zh']){
    if(hoText(HO[0],lang).includes('Extra Strength'))errs.push(`bupe+${fid} (${lang}): Extra Strength handout not withheld`);
   }
  }

  newPatient();S.asmt=['mg','ie'];S.pf={mgBulbar:'n',ieHi:'y',proc:'low'};
  const mgIe=asmtModel(),mgTxt=mgIe.conf.map(c=>c.t).join(' ');
  if(!(/macrolid/i.test(mgTxt)&&/fluoroquinolon/i.test(mgTxt)&&/myasthenia/i.test(mgTxt)))errs.push('mg+ie missing macrolide/fluoroquinolone warning: '+mgTxt);

  newPatient();S.asmt=['mh'];S.pf={mhStat:'hx',anes:'sed'};
  const mhSed=asmtModel(),mhTxt=mhSed.conf.map(c=>c.t).join(' ');
  if(!(/succinylcholine/i.test(mhTxt)&&/volatile/i.test(mhTxt)))errs.push('mh+sed missing succinylcholine/volatile warning: '+mhTxt);

  const screenConflicts=[
   ['thyroid',{thType:'hyper',thCtrl:'n'},{a:false},'thyroid vs preop.a=false'],
   ['steroid',{stAI:'y'},{org:false},'steroid vs preop.org=false'],
   ['hae',{haeType:'hae',haeStp:'y'},{org:false},'hae vs preop.org=false'],
   ['mh',{mhStat:'hx',anes:'sed'},{sedFit:false},'mh+sed vs preop.sedFit=false']
  ];
  for(const [fid,pf,ans,label] of screenConflicts){
   newPatient();S.asmt=[fid];S.pf={...pf};S.ans.preop={...ans};
   const m=asmtModel();
   if(!m.conf.some(c=>c.raise==='investigate'))errs.push(`${label}: no investigate conflict raised`);
   if(!m.prov)errs.push(`${label}: assessment not marked provisional`);
   if(DRANK[m.od]<DRANK.investigate)errs.push(`${label}: od=${m.od} below investigate`);
  }
  return errs;
 });
 same(res,[],'cross-finding reconciliation & screen conflicts');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('5. Upgraded on-device PREOP_SCAN detects all new organ-system conditions/meds and strictly unit-checked critical vitals/labs (SpO2, HR, Temp, Hgb, ANC, K+, glucose, BMI ≥40, pediatric sedation) without false positives on routine meds',async()=>{
 const p=await app();
 const res=await p.evaluate(()=>{
  const errs=[];
  const full=PREOP_SCAN.parse('Active Meds: Methimazole 10 mg, Pyridostigmine 60 mg, Keppra 500 mg, Humira 40 mg, Berinert\nPMH: severe aortic stenosis, decompensated cirrhosis, sickle cell disease, family history of malignant hyperthermia, pregnant 26 weeks\nAllergies: Latex, Lidocaine (anaphylaxis)');
  for(const k of ['f:thyroid','f:mg','f:seizure','f:tx','f:hae','f:cardiac','f:liver','f:scd','f:mh','f:preg','f:allergy','step:preop:a','step:preop:org','step:preop:sedFit']){
   if(!full.items.some(i=>i.key===k&&i.def===true))errs.push(`full scan missing default-ticked ${k}`);
  }
  const has=(t,k,v)=>PREOP_SCAN.parse(t).items.some(i=>i.key===k&&(v===undefined||i.val===v));
  const bChecks=[
   ['SpO2 89%',has('SpO2 89%','step:preop:a',true)&&has('SpO2 89%','f:pulm')],
   ['SpO2 97%',!has('SpO2 97%','step:preop:a')&&!has('SpO2 97%','f:pulm')],
   ['HR 132',has('HR 132','step:preop:a',true)&&has('HR 132','f:cardiac')],
   ['Pulse 40',has('Pulse 40','step:preop:a',true)&&has('Pulse 40','f:cardiac')],
   ['HR 76',!has('HR 76','step:preop:a')&&!has('HR 76','f:cardiac')],
   ['Temp 101.2 F',has('Temp 101.2 F','step:preop:a',true)],
   ['Temp 38.5 C',has('Temp 38.5 C','step:preop:a',true)],
   ['Temp 98.6 F',!has('Temp 98.6 F','step:preop:a')],
   ['Hgb 7.2 g/dL',has('Hgb 7.2 g/dL','step:preop:a',true)&&has('Hgb 7.2 g/dL','f:anemia')],
   ['Hgb 12.5 g/dL',!has('Hgb 12.5 g/dL','step:preop:a')],
   ['bare Hgb 7.2',(()=>{const r=PREOP_SCAN.parse('Hgb 7.2');return !r.items.some(i=>i.key==='step:preop:a')&&r.info.some(x=>/unit/i.test(x))})()],
   ['ANC 450 /uL',has('ANC 450 /uL','step:preop:a',true)&&has('ANC 450 /uL','f:anemia')],
   ['ANC 3500 /uL',!has('ANC 3500 /uL','step:preop:a')],
   ['K 6.1 mEq/L',has('K 6.1 mEq/L','step:preop:a',true)],
   ['K+ 2.7 mmol/L',has('K+ 2.7 mmol/L','step:preop:a',true)],
   ['K 4.2 mEq/L',!has('K 4.2 mEq/L','step:preop:a')],
   ['glucose 58 mg/dL',has('glucose 58 mg/dL','step:preop:a',true)],
   ['BG 340 mg/dL',has('BG 340 mg/dL','step:preop:a',true)],
   ['glucose 140 mg/dL',!has('glucose 140 mg/dL','step:preop:a')],
   ['BMI 44 + IV sedation',has('BMI 44, Plan: IV sedation','step:preop:sedFit',true)],
   ['Age 9, 30 kg, IV sedation',has('9yo, 30 kg, Plan: IV sedation','step:preop:sedFit',true)],
   ['mild aortic stenosis',has('mild aortic stenosis','f:cardiac')&&has('mild aortic stenosis','step:preop:org',true)&&!has('mild aortic stenosis','step:preop:a')],
   ['moderate pulmonary hypertension',has('moderate pulmonary hypertension','f:cardiac')&&has('moderate pulmonary hypertension','step:preop:org',true)&&!has('moderate pulmonary hypertension','step:preop:a')],
   ['severe pulmonary hypertension',has('severe pulmonary hypertension','f:cardiac')&&has('severe pulmonary hypertension','step:preop:a',true)],
   ['methimazole 10 mg daily',has('methimazole 10 mg daily','f:thyroid')&&has('methimazole 10 mg daily','step:preop:org',true)&&!has('methimazole 10 mg daily','step:preop:a')],
   ['Graves disease',has('Graves disease','f:thyroid')&&has('Graves disease','step:preop:org',true)&&!has('Graves disease','step:preop:a')],
   ['uncontrolled hyperthyroidism',has('uncontrolled hyperthyroidism','f:thyroid')&&has('uncontrolled hyperthyroidism','step:preop:a',true)],
   ['thyrotoxicosis',has('thyrotoxicosis','f:thyroid')&&has('thyrotoxicosis','step:preop:a',true)],
   ['pheochromocytoma',has('pheochromocytoma','f:thyroid')&&has('pheochromocytoma','step:preop:a',true)]
  ];
  for(const [label,cond] of bChecks)if(!cond)errs.push(`boundary failed: ${label}`);

  const routine=PREOP_SCAN.parse('Active Meds: metoprolol 50 mg, lisinopril 20 mg, atorvastatin 20 mg');
  for(const w of ['metoprolol','lisinopril','atorvastatin'])if(!routine.unrec.some(x=>x.toLowerCase().includes(w)))errs.push(`routine med missing from unrec: ${w}`);
  for(const k of ['f:cardiac','f:hae','f:epix'])if(routine.items.some(i=>i.key===k))errs.push(`routine meds falsely matched ${k}`);
  return errs;
 });
 same(res,[],'scanner organ-system and vital/lab boundaries');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('6. General case (80 seeded random multi-system synthetic EHR histories): deterministic parse never throws or mutates state, none of the 9 risk steps ever receives a No suggestion, active conditions/vitals/labs propose matching findings and steps, apply never auto-finalizes preop, Unknown never yields Proceed, and zero PHI leaks',async()=>{
 const p=await app();
 const snap=()=>p.evaluate(()=>JSON.stringify([Object.entries(localStorage).sort(),Object.entries(sessionStorage),document.cookie,location.href]));
 const s0=await snap();
 const res=await p.evaluate(()=>{
  let seed=2026122401;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const itemsPool=[
   ['Eliquis 5 mg BID','doac','c','med'],
   ['warfarin 5 mg daily','warfarin','c','med'],
   ['Plavix 75 mg daily','antiplatelet','c','med'],
   ['Prolia 60 mg q6mo','antires','d','med'],
   ['Ozempic 1 mg weekly','glp1','d2','med'],
   ['Jardiance 10 mg daily','sglt2','d2','med'],
   ['prednisone 10 mg daily','steroid','org','med'],
   ['methimazole 10 mg daily','thyroid','org','med'],
   ['uncontrolled hyperthyroidism','thyroid','a','pmh'],
   ['pyridostigmine 60 mg TID','mg','org','med'],
   ['Keppra 500 mg BID','seizure','org','med'],
   ['Berinert IV','hae','org','med'],
   ['severe aortic stenosis','cardiac','a','pmh'],
   ['COPD on home oxygen','pulm','org','pmh'],
   ['decompensated cirrhosis','liver','a','pmh'],
   ['sickle cell disease','scd','org','pmh'],
   ['pregnant 24 weeks','preg','org','pmh'],
   ['family history of malignant hyperthermia','mh','sedFit','pmh'],
   ['active cannabis intoxication','substance','a','pmh']
  ];
  const vitalsPool=[
   ['SpO2 88%','pulm','a',true],
   ['SpO2 98%',null,null,false],
   ['HR 136','cardiac','a',true],
   ['HR 72',null,null,false],
   ['Temp 101.8 F',null,'a',true],
   ['Temp 98.4 F',null,null,false],
   ['Hgb 7.0 g/dL','anemia','a',true],
   ['Hgb 13.1 g/dL',null,null,false],
   ['ANC 400 /uL','anemia','a',true],
   ['K 6.2 mEq/L',null,'a',true],
   ['glucose 52 mg/dL',null,'a',true],
   ['glucose 120 mg/dL',null,null,false]
  ];
  const riskSteps=new Set(['a','b','c','d','d2','org','sedFit','f','g']);
  const negPool=['warfarin','Eliquis','Jardiance','methimazole','cirrhosis'];
  const errs=[];
  for(let i=0;i<80;i++){
   newPatient();
   const phiName=`ZqxTestPatient${i}`,phiMrn=`${9000000+i}`;
   const meds=[],pmh=[],expF=new Set(),expS=new Set(),picked=new Set();
   const nItems=2+Math.floor(rnd()*4);
   for(let j=0;j<nItems;j++){
    const it=pick(itemsPool);if(picked.has(it[0]))continue;picked.add(it[0]);
    if(it[3]==='med')meds.push('- '+it[0]);else pmh.push(it[0]);
    expF.add(it[1]);if(it[2])expS.add(it[2]);
   }
   const v=pick(vitalsPool);
   if(v[1])expF.add(v[1]);if(v[2])expS.add(v[2]);
   const lines=[`Patient Name: ${phiName}`,`MRN: ${phiMrn}`];
   if(meds.length)lines.push('Active Medications:',...meds);
   if(pmh.length)lines.push('PMH: '+pmh.join(', '));
   if(rnd()<0.35)lines.push('Allergies: Latex (hives)');
   lines.push(`Vitals/Labs: 54M, BP ${rnd()<0.25?'184/96':'126/78'}, ${v[0]}`);
   if(/184\/96/.test(lines[lines.length-1]))expS.add('a');
   if(rnd()<0.35){const neg=pick(negPool);if(![...picked].some(x=>x.toLowerCase().includes(neg.toLowerCase()))){lines.push('Denies '+neg)}}
   lines.push('Plan: 2 simple extractions');
   const txt=lines.join('\n');
   const before=JSON.stringify(S);
   let parsed;
   try{parsed=PREOP_SCAN.parse(txt)}catch(e){errs.push(`case ${i}: parse threw ${e.message}`);break}
   if(JSON.stringify(S)!==before){errs.push(`case ${i}: parse mutated S`);break}
   for(const it of parsed.items){if(it.kind==='step'&&it.mod==='preop'&&riskSteps.has(it.id)&&it.val===false){errs.push(`case ${i}: risk step ${it.id} proposed No`);break}}
   for(const fid of expF){if(!parsed.items.some(it=>it.kind==='f'&&it.id===fid&&it.def===true)){errs.push(`case ${i}: missing finding ${fid}`);break}}
   for(const sid of expS){if(!parsed.items.some(it=>it.kind==='step'&&it.mod==='preop'&&it.id===sid&&it.val===true&&it.def===true)){errs.push(`case ${i}: missing step ${sid}`);break}}
   if(errs.length)break;
   PREOP_SCAN.apply(parsed);
   if(walk(M('preop')).out){errs.push(`case ${i}: preop auto-finalized`);break}
   const leak=JSON.stringify([S,asmtText(),soapText()]);
   if(leak.includes(phiName)||leak.includes(phiMrn)){errs.push(`case ${i}: PHI leaked into state/notes`);break}
   if(S.asmt.length){
    const m=asmtModel();
    if(!DISP[m.od]){errs.push(`case ${i}: invalid disposition ${m.od}`);break}
    const q=S.asmt.map(id=>fQs(FX[id]).find(x=>!x.optional)).find(Boolean);
    if(q){S.pf[q.k]='u';if(asmtModel().od==='proceed'){errs.push(`case ${i}: Unknown resolved to proceed on ${q.k}`);break}}
   }
  }
  return errs;
 });
 same(res,[],'80 seeded random EHR histories');
 same(await snap(),s0,'storage/cookie/url mutated');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('7. Offline readiness, mobile layout and AAA high-contrast readability hold across new Pre-op steps (org, sedFit) and new finding views (hae, cardiac) at 320 px and 390 px in light, dark and high-contrast modes',async()=>{
 const p=await app({sw:true});
 await p.evaluate(()=>navigator.serviceWorker.ready.then(r=>new Promise(k=>{const t=setInterval(()=>{if(r.active&&r.active.state==='activated'){clearInterval(t);k()}},50)})));
 down=true;
 try{
  const q=await p.context().newPage();
  q.errs=[];q.on('pageerror',e=>q.errs.push(e.message));
  await q.goto(BASE);await q.waitForSelector('#in-q');
  const offOk=await q.evaluate(()=>{
   newPatient();S.ans.preop={a:false,b:false,c:false,d:false,d2:false};
   const orgCur=walk(M('preop')).cur?.id;
   S.ans.preop.org=false;S.ans.preop.e=true;
   const sedCur=walk(M('preop')).cur?.id;
   const cards=['hae','mh','cardiac','thyroid'].every(id=>{openFind(id);return!!document.getElementById('fdyn')?.innerHTML});
   return{orgCur,sedCur,cards};
  });
  same(offOk,{orgCur:'org',sedCur:'sedFit',cards:true},'offline org/sedFit/finding cards');
  must(!q.errs.length,q.errs[0]);
 }finally{down=false}
 await p.context().close();

 const checkLayout=async(page,w,minCR,label)=>{
  await page.setViewportSize({width:w,height:740});
  const r=await page.evaluate(([w,minCR])=>{
   const cv=document.createElement('canvas').getContext('2d');
   const rgb=c=>{cv.fillStyle='#000';cv.fillStyle=c;cv.fillRect(0,0,1,1);return[...cv.getImageData(0,0,1,1).data].slice(0,3)};
   const lum=c=>{const[a,b,d]=rgb(c).map(v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*a+.7152*b+.0722*d};
   const cr=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
   const bgOf=n=>{for(;n;n=n.parentElement){const b=getComputedStyle(n).backgroundColor;if(b&&!/^rgba\(.*, 0\)$|transparent/.test(b))return b}return'#fff'};
   const bad=[];
   if(document.documentElement.scrollWidth>w)bad.push('page scrolls sideways');
   for(const n of document.querySelectorAll('#app *')){
    if(!n.getClientRects().length)continue;
    if(n.scrollWidth>n.clientWidth+1&&n.clientWidth&&getComputedStyle(n).display!=='inline'&&!/(auto|scroll)/.test(getComputedStyle(n).overflowX))bad.push('overflow '+n.tagName+'.'+n.className);
   }
   for(const b of document.querySelectorAll('#app button')){
    if(!b.getClientRects().length||b.closest('.fx-sheet:not(.open)'))continue;
    const rc=b.getBoundingClientRect();
    if(rc.height<44||rc.width<44)bad.push(`target ${Math.round(rc.width)}x${Math.round(rc.height)} ${b.textContent.trim().slice(0,20)}`);
   }
   for(const n of document.querySelectorAll('#app h2,#app h3,#app p,#app label,#app button,#app li,#app b,#app summary')){
    if(!n.getClientRects().length||n.closest('.fx-sheet:not(.open)'))continue;
    const hasText=[...n.childNodes].some(c=>c.nodeType===3&&c.textContent.trim());
    if(!hasText)continue;
    const q=cr(getComputedStyle(n).color,bgOf(n));
    if(q<minCR)bad.push(`contrast ${q.toFixed(2)}<${minCR} ${n.tagName} "${n.textContent.trim().slice(0,20)}"`);
   }
   return bad;
  },[w,minCR]);
  must(!r.length,`${label}: ${[...new Set(r)].slice(0,5).join('; ')}`);
 };

 for(const o of [{},{dark:true},{hc:true},{hc:true,dark:true}]){
  const pg=await app(o),k=JSON.stringify(o),minCR=o.hc?7:4.5;
  for(const w of [320,390]){
   await pg.evaluate(()=>{newPatient();S.ans.preop={a:false,b:false,c:false,d:false,d2:false};open('preop')});
   await checkLayout(pg,w,minCR,`${k} ${w}px preop:org`);
   await pg.evaluate(()=>{S.ans.preop.org=false;S.ans.preop.e=true;refresh()});
   await checkLayout(pg,w,minCR,`${k} ${w}px preop:sedFit`);
   await pg.evaluate(()=>openFind('hae'));
   await checkLayout(pg,w,minCR,`${k} ${w}px find:hae`);
   await pg.evaluate(()=>openFind('cardiac'));
   await checkLayout(pg,w,minCR,`${k} ${w}px find:cardiac`);
  }
  must(!pg.errs.length,pg.errs[0]);
  await pg.context().close();
 }
});

(async()=>{
 const srv=http.createServer((q,r)=>{if(down)return q.socket.destroy();let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;
 browser=await chromium.launch(process.env.COMPASS_CHROMIUM_EXECUTABLE?{executablePath:process.env.COMPASS_CHROMIUM_EXECUTABLE}:{});let bad=0;
 for(const [n,fn] of tests){try{await fn();console.log('  ✓ '+n)}catch(e){bad++;console.log('  ✗ '+n+'\n      '+String(e.message).split('\n')[0])}}
 console.log(`\nAcceptance (preop-comprehensive): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==7?1:0);
})();
