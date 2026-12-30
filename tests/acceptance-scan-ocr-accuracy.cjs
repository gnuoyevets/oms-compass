/* OMS Compass acceptance checks: Pre-op Scan OCR & Real-Chart Accuracy (v3.89.0).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-scan-ocr-accuracy.cjs
   Serves the repository on a local http server; every outside request is blocked. */
const path=require('path'),fs=require('fs'),http=require('http');const {chromium,devices}=require('playwright');
const ROOT=path.resolve(__dirname,'..'),T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',webmanifest:'application/manifest+json',shortcut:'application/octet-stream'};
const must=(c,m)=>{if(!c)throw new Error(m)};
const same=(a,b,m)=>must(JSON.stringify(a)===JSON.stringify(b),m+': got '+JSON.stringify(a)+', expected '+JSON.stringify(b));
const tests=[];const test=(name,fn)=>tests.push([name,fn]);
let browser,BASE;

async function app(o={}){
 const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1,serviceWorkers:'block',colorScheme:o.dark?'dark':'light'});
 const p=await c.newPage();p.setDefaultTimeout(5000);p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
 await p.route(/^https?:\/\//,r=>{const u=new URL(r.request().url());return u.hostname!=='127.0.0.1'?r.abort():r.continue()});
 await p.goto(BASE+'manifest.webmanifest');
 await p.evaluate(()=>{
  localStorage.setItem('omsCompassAck','1');
  localStorage.setItem('oms_compass_practice_mode','colleague');
 });
 await p.goto(BASE);
 await p.waitForSelector('#in-q');
 return p;
}

const parseRaw=(p,txt,opts)=>p.evaluate(({t,o})=>{
 newPatient();
 const r=PREOP_SCAN.parse(t,o);
 return {
  items:(r.items||[]).map(i=>({key:i.key,kind:i.kind,id:i.id,k:i.k,val:i.val,def:!!i.def,preset:i.preset||{},note:i.note||'',label:i.label||'',r:i.r?{v:i.r.v,unit:i.r.unit}:null})),
  allergies:r.allergies||[],
  info:r.info||[],
  hints:r.hints||[],
  unrec:r.unrec||[],
  modules:r.modules||[],
  facts:r.facts||{vitals:[],labs:[],doses:[],planned:[],history:[],family:[]}
 };
},{t:txt,o:opts});

const defItem=(res,key)=>res.items.find(i=>i.key===key&&i.def===true);
const defIds=res=>res.items.filter(i=>i.kind==='f'&&i.def===true).map(i=>i.id);
const defSteps=res=>res.items.filter(i=>i.kind==='step'&&i.def===true).map(i=>i.id);

test('1. Vision OCR character and lab-unit normalization handles rng, Sp02, HbAlc, lNR, comma-grouped platelet counts, and Quest/LabCorp platelet units without weakening unclear-decimal or missing-unit rejections',async()=>{
 const p=await app();
 const chart='Medications:\nEliquis 5 rng BID\nPrednisone 10 rng daily\nVitals: Sp02 89%\nLabs:\nHbAlc 8.9%\nlNR 2.9\nPlatelets 42,000 /uL\nANC 800 /uL';
 const r=await parseRaw(p,chart);
 for(const k of ['f:doac','f:steroid','f:pulm','f:anemia','lab:a1c','lab:inr','lab:plt','step:preop:a']){
  must(!!defItem(r,k),`missing default-selected ${k}; got ${JSON.stringify(r.items.filter(i=>i.def).map(i=>i.key))}`);
 }
 same(defItem(r,'f:steroid').preset.stRisk,'y','prednisone 10 rng daily must preset stRisk=y');
 same(defItem(r,'lab:a1c').r,{v:'8.9',unit:'pct'},'HbAlc 8.9% lab value');
 same(defItem(r,'lab:inr').r.v,'2.9','lNR 2.9 lab value');
 same(defItem(r,'lab:plt').r,{v:'42000',unit:'raw'},'Platelets 42,000 /uL lab value');
 same(defItem(r,'step:preop:a').val,true,'step a must be true');
 const doses=(r.facts.doses||[]).join(' | ');
 must(/eliquis\s+5\s*mg/i.test(doses),`doses missing eliquis 5 mg: ${doses}`);
 must(/prednisone\s+10\s*mg/i.test(doses),`doses missing prednisone 10 mg: ${doses}`);
 must(!r.unrec.includes('rng'),`unrec should not include rng: ${JSON.stringify(r.unrec)}`);

 for(const line of ['Labs: Platelets 45 x10E3/uL','Labs: Platelets 45 K/mcL','Labs: Platelets 45 thou/uL','Labs: Platelets 45 Thousand/uL']){
  const vr=await parseRaw(p,line);
  const pl=defItem(vr,'lab:plt');
  must(pl&&pl.r&&pl.r.v==='45'&&pl.r.unit==='k',`${line} lab:plt mismatch: ${JSON.stringify(pl)}`);
  const sa=defItem(vr,'step:preop:a');
  must(sa&&sa.val===true,`${line} must flag step a`);
 }

 const bad=await parseRaw(p,'Labs: INR 3,8, Platelets 45');
 must(!bad.items.some(i=>i.key==='lab:inr'),`INR 3,8 must not produce lab:inr`);
 must(!bad.items.some(i=>i.key==='lab:plt'),`Platelets 45 must not produce lab:plt`);
 must(bad.info.some(x=>/unclear|comma/i.test(x)),`missing unclear-decimal warning: ${JSON.stringify(bad.info)}`);
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('2. Routine normal CBC/CMP and comparative eGFR (>60, >=60) never create false disease findings; abnormal eGFR <30, Hgb 7.4 g/dL, and elevated Cr 2.4 mg/dL (H) still flag appropriately',async()=>{
 const p=await app();
 const nl='Vitals: BP 124/78 HR 72 SpO2 99% Temp 98.4 F\nLabs:\nWBC 6.8 K/uL\nHemoglobin 14.2 g/dL\nAbsolute Neutrophil Count 4.2 K/uL\nCreatinine 0.88 mg/dL\neGFR >60 mL/min/1.73m2\neGFR >=60\nPotassium 4.1 mEq/L\nGlucose 94 mg/dL';
 const r=await parseRaw(p,nl);
 for(const k of ['f:anemia','f:renal','step:preop:org','step:preop:a']){
  must(!defItem(r,k),`normal panel must not select ${k}; got ${JSON.stringify(r.items.filter(i=>i.def).map(i=>i.key))}`);
 }
 must((r.facts.labs||[]).some(x=>/eGFR\s*>60/i.test(x)),`facts.labs missing eGFR >60: ${JSON.stringify(r.facts.labs)}`);

 const eg=await parseRaw(p,'Labs: eGFR <30 mL/min/1.73m2');
 must(!!defItem(eg,'f:renal'),'eGFR <30 must select f:renal');
 must(!!defItem(eg,'step:preop:org'),'eGFR <30 must select step:preop:org');
 must(!eg.items.some(i=>i.key==='lab:egfr'),'eGFR <30 must not fabricate numeric lab:egfr');

 const hb=await parseRaw(p,'Labs: Hemoglobin 7.4 g/dL');
 must(!!defItem(hb,'f:anemia'),'Hgb 7.4 g/dL must select f:anemia');
 must(!!defItem(hb,'step:preop:a'),'Hgb 7.4 g/dL must select step:preop:a');

 const cr=await parseRaw(p,'Labs: Creatinine 2.4 mg/dL (H)');
 must(!!defItem(cr,'f:renal'),'Cr 2.4 mg/dL (H) must select f:renal');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('3. APAP (acetaminophen) and topical/local steroids never create false airway or systemic-steroid findings; OSA on APAP and systemic prednisone still do',async()=>{
 const p=await app();
 const r1=await parseRaw(p,'Medications:\nAPAP 650 mg PO q6h PRN\nHydrocortisone 1% topical cream\nDexamethasone eye drops\nTriamcinolone dental paste');
 for(const k of ['f:pulm','f:steroid','step:preop:org']){
  must(!defItem(r1,k),`benign APAP/topical steroids must not select ${k}; got ${JSON.stringify(r1.items.filter(i=>i.def).map(i=>i.key))}`);
 }

 const r2=await parseRaw(p,'Medications:\nHydrocodone-APAP 5-325 mg PO q6h PRN');
 must(!!defItem(r2,'f:cnsdep'),'Hydrocodone-APAP must select f:cnsdep');
 must(!defItem(r2,'f:pulm'),'Hydrocodone-APAP must not select f:pulm');

 const r3=await parseRaw(p,'PMH: OSA on APAP therapy');
 must(!!defItem(r3,'f:pulm'),'OSA on APAP therapy must select f:pulm');

 const r4=await parseRaw(p,'Active Medications:\nPrednisone 10 mg daily');
 const st=defItem(r4,'f:steroid');
 must(st&&st.preset.stRisk==='y','Prednisone 10 mg daily must select f:steroid with stRisk=y');
 must(!!defItem(r4,'step:preop:org'),'Prednisone 10 mg daily must select step:preop:org');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('4. Immunizations, vaccines, and negative preventive screens never trigger active infection or organ-disease flags; active influenza, HIV, and chronic hepatitis C still do',async()=>{
 const p=await app();
 const imm='Immunizations:\nInfluenza vaccine 10/2025\nCOVID-19 mRNA vaccine 10/2025\nRSV vaccine 09/2025\nHepatitis B vaccine 2018\nHepatitis A vaccine 2018\nHealth Maintenance:\nHIV screening - nonreactive\nHep C Ab - non-reactive\nTB QuantiFERON - negative';
 const r1=await parseRaw(p,imm);
 for(const k of ['f:pulm','f:liver','f:tx','step:preop:a','step:preop:sedFit','step:preop:org']){
  must(!defItem(r1,k),`immunizations/screens must not select ${k}; got ${JSON.stringify(r1.items.filter(i=>i.def).map(i=>i.key))}`);
 }

 const r2=await parseRaw(p,'PMH: active influenza, HIV, chronic hepatitis C');
 for(const k of ['f:pulm','f:tx','f:liver','step:preop:a']){
  must(!!defItem(r2,k),`active conditions must select ${k}; got ${JSON.stringify(r2.items.filter(i=>i.def).map(i=>i.key))}`);
 }
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('5. Trailing problem/medication status markers keep resolved, cured, inactive, and completed items out of active findings while keeping active items and past antiresorptives',async()=>{
 const p=await app();
 const off='Problem List:\nAsthma (Resolved)\nHepatitis C - Cured 2019\nDVT - Inactive\nMedications:\nPrednisone 10 mg daily (Inactive)\nPrednisone 20 mg tablet - Completed 03/01/2026';
 const r1=await parseRaw(p,off);
 same(defIds(r1),[],'resolved/cured/inactive/completed chart must select zero findings');
 must(!defItem(r1,'step:preop:a'),'inactive chart must not select step:preop:a');
 must(!defItem(r1,'step:preop:org'),'inactive chart must not select step:preop:org');

 const mixed='Problem List:\nAsthma (Resolved)\nHepatitis C - Cured 2019\nDVT - Inactive\nAtrial fibrillation (Active)\nMedications:\nPrednisone 10 mg daily (Inactive)\nPrednisone 20 mg tablet - Completed 03/01/2026\nApixaban 5 mg BID (Active)\nAlendronate 70 mg weekly - Discontinued 2022';
 const r2=await parseRaw(p,mixed);
 for(const k of ['f:cardiac','f:doac','f:antires','step:preop:c','step:preop:d']){
  must(!!defItem(r2,k),`mixed chart must select ${k}; got ${JSON.stringify(r2.items.filter(i=>i.def).map(i=>i.key))}`);
 }
 for(const k of ['f:pulm','f:liver','f:steroid','step:preop:a']){
  must(!defItem(r2,k),`mixed chart must not select ${k}; got ${JSON.stringify(r2.items.filter(i=>i.def).map(i=>i.key))}`);
 }
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('6. Paired Yes/No intake checkboxes and pipe-delimited allergy tables parse cleanly without false positives or column-header/severity leakage',async()=>{
 const p=await app();
 const r1=await parseRaw(p,'Medical History:\nHeart Attack [ ] Yes [X] No\nAsthma [ ] Yes [X] No\nDiabetes [X] Yes [ ] No\nBlood thinners [X] Yes [ ] No');
 for(const k of ['f:cardiac','f:pulm','step:preop:a']){
  must(!defItem(r1,k),`paired [X] No must not select ${k}; got ${JSON.stringify(r1.items.filter(i=>i.def).map(i=>i.key))}`);
 }
 must(!!defItem(r1,'step:preop:c'),'Blood thinners [X] Yes must select step:preop:c');
 must(r1.modules.includes('dm'),`Diabetes [X] Yes must include dm module: ${JSON.stringify(r1.modules)}`);

 const r2=await parseRaw(p,'[x] Eliquis 5 mg BID\n[ ] Warfarin\n☐ Asthma');
 must(!!defItem(r2,'f:doac'),'single [x] Eliquis must select f:doac');
 must(!defItem(r2,'f:warfarin'),'single [ ] Warfarin must not select f:warfarin');
 must(!defItem(r2,'f:pulm'),'single ☐ Asthma must not select f:pulm');

 const r3=await parseRaw(p,'Allergies\nAllergen | Reaction | Severity\nPenicillin | Hives | Moderate\nLatex | Rash | Mild\nCodeine | Nausea | Mild');
 must(r3.allergies.some(a=>/Penicillin/i.test(a)&&/Hives/i.test(a)),`missing Penicillin (Hives): ${JSON.stringify(r3.allergies)}`);
 must(r3.allergies.some(a=>/Latex/i.test(a)&&/Rash/i.test(a)),`missing Latex (Rash): ${JSON.stringify(r3.allergies)}`);
 must(r3.allergies.some(a=>/Codeine/i.test(a)&&/Nausea/i.test(a)),`missing Codeine (Nausea): ${JSON.stringify(r3.allergies)}`);
 must(!r3.allergies.some(a=>/^(?:Allergen|Reaction|Severity|Moderate|Mild)$/i.test(a.trim())),`header/severity leaked into allergies: ${JSON.stringify(r3.allergies)}`);
 must(!!defItem(r3,'f:allergy'),'Latex allergy must select f:allergy');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('7. Wrapped multi-line OCR terms recover split diagnoses and single drug-sig wraps without cross-pairing columns, and ROS/immunization boilerplate stays out of unrecognized terms',async()=>{
 const p=await app();
 const wrapped='Past Medical History\nAtrial\nfibrillation\nCongestive heart\nfailure\nObstructive sleep\napnea\nChronic kidney\ndisease\nActive Medications\nApixaban\n5 mg tablet BID';
 const r1=await parseRaw(p,wrapped);
 for(const k of ['f:cardiac','f:pulm','f:renal','f:doac']){
  must(!!defItem(r1,k),`wrapped chart missing ${k}; got ${JSON.stringify(r1.items.filter(i=>i.def).map(i=>i.key))}`);
 }
 must((r1.facts.doses||[]).some(d=>/apixaban\s+5\s*mg.*bid/i.test(d)),`wrapped drug missing dose/freq: ${JSON.stringify(r1.facts.doses)}`);

 const cols='Medication\nEliquis\nMetformin\nPrednisone\nDose\n5 mg\n1000 mg\n10 mg';
 const r2=await parseRaw(p,cols);
 const colDoses=(r2.facts.doses||[]).join(' | ');
 must(!/(?:eliquis\s+5\s*mg|metformin\s+1000\s*mg|prednisone\s+10\s*mg)/i.test(colDoses),`separate columns must not cross-pair: ${colDoses}`);
 must(r2.hints.some(h=>/separate column/i.test(h)),`missing separate column hint: ${JSON.stringify(r2.hints)}`);

 const ros='Review of Systems:\nConstitutional: Negative for fever, chills.\nCardiovascular: Negative for chest pain, palpitations.\nImmunizations:\nInfluenza vaccine 10/2025';
 const r3=await parseRaw(p,ros);
 const badUnrec=['review','systems','constitutional','fever','chills','cardiovascular','palpitations','immunizations','vaccine'].filter(w=>r3.unrec.includes(w));
 same(badUnrec,[],`ROS/immunization boilerplate leaked into unrec: ${JSON.stringify(r3.unrec)}`);
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('8. Seeded stress test across 40 synthetic OCR-garbled charts preserves true positives, suppresses benign traps, never emits No for risk steps or Proceed in preview, does not mutate parse options, and leaks zero PHI',async()=>{
 const p=await app();
 const errs=await p.evaluate(()=>{
  let seed=20261229;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const sample=(arr,n)=>{const c=[...arr],out=[];while(out.length<n&&c.length)out.push(c.splice(Math.floor(rnd()*c.length),1)[0]);return out};
  const posPool=[
   {name:'eliquis-rng',txt:'Medications:\nEliquis 5 rng BID',keys:['f:doac','step:preop:c'],acute:false},
   {name:'pred-rng',txt:'Medications:\nPrednisone 10 rng daily',keys:['f:steroid','step:preop:org'],acute:false},
   {name:'hbalc',txt:'Labs:\nHbAlc 8.7%',keys:['lab:a1c'],acute:false},
   {name:'lnr',txt:'Labs:\nlNR 2.8',keys:['lab:inr'],acute:false},
   {name:'plt-e3',txt:'Labs:\nPlatelets 44 x10E3/uL',keys:['lab:plt','step:preop:a'],acute:true},
   {name:'plt-comma',txt:'Labs:\nPlatelets 42,000 /uL',keys:['lab:plt','step:preop:a'],acute:true},
   {name:'sp02',txt:'Vitals:\nSp02 89%',keys:['f:pulm','step:preop:a','step:preop:sedFit'],acute:true},
   {name:'afib-wrap',txt:'Past Medical History\nAtrial\nfibrillation',keys:['f:cardiac','step:preop:org'],acute:false}
  ];
  const trapPool=[
   {name:'hgb-nl',txt:'Labs:\nHemoglobin 14.3 g/dL',forbid:['f:anemia'],acute:false},
   {name:'anc-nl',txt:'Labs:\nAbsolute Neutrophil Count 4.1 K/uL',forbid:['f:anemia'],acute:false},
   {name:'cr-nl',txt:'Labs:\nCreatinine 0.86 mg/dL',forbid:['f:renal'],acute:false},
   {name:'egfr-gt60',txt:'Labs:\neGFR >60 mL/min/1.73m2',forbid:['f:renal'],acute:false},
   {name:'apap',txt:'Medications:\nAPAP 650 mg PO q6h',forbid:['f:pulm'],acute:false},
   {name:'hc-cream',txt:'Medications:\nHydrocortisone 1% topical cream',forbid:['f:steroid'],acute:false},
   {name:'imm',txt:'Immunizations:\nInfluenza vaccine 10/2025\nCOVID-19 vaccine 10/2025',forbid:['f:pulm','step:preop:sedFit'],acute:false},
   {name:'hiv-nr',txt:'Health Maintenance:\nHIV screening - nonreactive',forbid:['f:tx'],acute:false},
   {name:'asthma-res',txt:'Problem List:\nAsthma (Resolved)',forbid:['f:pulm'],acute:false},
   {name:'dvt-inact',txt:'Problem List:\nDVT - Inactive',forbid:['f:cardiac'],acute:false},
   {name:'mi-no',txt:'Medical History:\nHeart Attack [ ] Yes [X] No',forbid:['f:cardiac'],acute:false}
  ];
  const risk=new Set(['a','b','c','d','d2','org','sedFit','f','g']);
  const out=[];
  for(let i=0;i<40;i++){
   newPatient();
   const pos=sample(posPool,1+(i%2));
   const traps=sample(trapPool,2+(i%2));
   const phi=`ZqxScan${i}, Yvorna | MRN: 99100${i} | DOB: 05/14/1952`;
   const txt=[phi,...pos.map(x=>x.txt),...traps.map(x=>x.txt)].join('\n');
   const opts={labRecency:{},labSnap:{}};
   const optsSnap=JSON.stringify(opts);
   const r=PREOP_SCAN.parse(txt,opts);
   if(JSON.stringify(opts)!==optsSnap){out.push(`case ${i}: parse mutated opts`);break}
   const defKeys=new Set(r.items.filter(x=>x.def===true).map(x=>x.key));
   const expKeys=new Set(pos.flatMap(x=>x.keys));
   const expectAcute=pos.some(x=>x.acute);
   for(const k of expKeys){
    if(!defKeys.has(k)){out.push(`case ${i} (${pos.map(x=>x.name).join('+')}): missing ${k}`);break}
   }
   if(out.length)break;
   if(expectAcute&&!defKeys.has('step:preop:a')){out.push(`case ${i}: expected acute step:preop:a`);break}
   if(!expectAcute&&defKeys.has('step:preop:a')){out.push(`case ${i}: unexpected acute step:preop:a (${pos.map(x=>x.name).join('+')} | ${traps.map(x=>x.name).join('+')})`);break}
   for(const tr of traps){
    for(const fk of tr.forbid){
     if(!expKeys.has(fk)&&defKeys.has(fk)){out.push(`case ${i}: trap ${tr.name} triggered ${fk}`);break}
    }
    if(out.length)break;
   }
   if(out.length)break;
   const badRisk=r.items.filter(x=>x.kind==='step'&&risk.has(x.id)&&x.val===false).map(x=>x.id);
   if(badRisk.length){out.push(`case ${i}: risk step emitted false: ${badRisk}`);break}
   const pv=PREOP_SCAN.preview(r,{});
   if(!pv||pv.d==='proceed'){out.push(`case ${i}: preview returned ${pv&&pv.d}`);break}
   PREOP_SCAN.apply(r);
   const leak=JSON.stringify([asmtText(),soapText(),Object.entries(localStorage),Object.entries(sessionStorage),location.href]);
   if(/ZqxScan|Yvorna|99100/.test(leak)){out.push(`case ${i}: PHI leaked after Apply`);break}
  }
  return out;
 });
 same(errs,[],'40 seeded OCR stress charts');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

(async()=>{
 const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;
 const exe=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||process.env.COMPASS_CHROMIUM_EXECUTABLE;
 browser=await chromium.launch(exe?{executablePath:exe}:{});let bad=0;
 for(const [n,fn] of tests){try{await fn();console.log('  ✓ '+n)}catch(e){bad++;console.log('  ✗ '+n+'\n      '+String(e.message).split('\n')[0])}}
 console.log(`\nAcceptance (scan-ocr-accuracy): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==8?1:0);
})();
