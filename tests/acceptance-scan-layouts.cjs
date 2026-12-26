/* OMS Compass acceptance checks: scan reading of real chart layouts and the AI handoff (v3.82.0).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-scan-layouts.cjs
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
 if(o.mocks){
  await p.addInitScript(()=>{
   window.__clip={read:'',writes:[],fail:false};
   const mock={
    readText:async()=>{if(window.__clip.fail)throw new DOMException('Denied','NotAllowedError');return window.__clip.read},
    writeText:async t=>{if(window.__clip.fail)throw new DOMException('Denied','NotAllowedError');window.__clip.writes.push(String(t));window.__clip.read=String(t)}
   };
   Object.defineProperty(navigator,'clipboard',{value:mock,configurable:true});
   window.__shares=[];
   window.__shareMode='ok';
   Object.defineProperty(navigator,'share',{value:async data=>{
    if(window.__shareMode==='missing')throw new TypeError('not supported');
    if(window.__shareMode==='abort')throw new DOMException('cancelled','AbortError');
    window.__shares.push(data);
   },configurable:true});
  });
 }
 await p.goto(BASE+'manifest.webmanifest');
 await p.evaluate(o=>{
  localStorage.setItem('omsCompassAck','1');
  localStorage.setItem('oms_compass_practice_mode',o.mode||'colleague');
  if(o.staff)localStorage.setItem('oms_compass_staff',o.staff);
  if(o.hc)localStorage.setItem('omsCompassContrast','high');
 },{mode:o.mode,staff:o.staff,hc:o.hc});
 await p.goto(BASE+(o.hash||''));
 const waitSel=o.waitFor||(o.staff==='sos'?'#em-arrest':o.staff==='1'?'[data-open="calltri"]':'#in-q');
 await p.waitForSelector(waitSel);
 return p;
}

/* Invented patients in common EHR print and phone-OCR layouts; no real chart text. */
const EPIC=`Current Outpatient Medications
• apixaban (ELIQUIS) 5 mg tablet Take 1 tablet (5 mg total) by mouth 2 (two) times a day.
• metoprolol succinate (TOPROL-XL) 50 mg 24 hr tablet Take 1 tablet by mouth daily.
• semaglutide (OZEMPIC) 1 mg/dose (4 mg/3 mL) subcutaneous pen injector Inject 1 mg under the skin once a week.
• insulin glargine (LANTUS) 100 unit/mL injection Inject 22 Units under the skin nightly.
• albuterol HFA 90 mcg/actuation inhaler Inhale 2 puffs every 6 hours as needed.
Allergies
Allergen Reactions
• Penicillins Hives
• Codeine Nausea And Vomiting
Past Medical History:
Diagnosis Date
• Atrial fibrillation (HCC)
• Type 2 diabetes mellitus (HCC) 2015
• Chronic kidney disease, stage 3b
Vitals:
BP: 158/92  Pulse: 78  Resp: 16  Temp: 98.1 °F (36.7 °C)  SpO2: 95%  Weight: 104 kg (229 lb 4.5 oz)  Height: 5' 8" (1.727 m)  BMI: 34.86 kg/m²`;
const COLUMNS=`Medication
Eliquis
Metformin
Prednisone
Dose
5 mg
1000 mg
10 mg
Frequency
BID
BID
Daily
Blood Pressure
158/92
Heart Rate
78
SpO2
95 %
Weight
104 kg
Hemoglobin A1c
8.4
Creatinine
1.62
INR
1.1`;
const NOTE=`HPI: 71 y.o. female referred for extraction of #19 and #30 due to caries. Pt had an NSTEMI with drug-eluting stent 4 months ago, EF 35%. Walks 1 block before dyspnea. Smokes 1 ppd x 40 years. Drinks 3 beers nightly. Previous difficult intubation 2019. Lives with husband Zqxbert.
Medications: clopidogrel 75 mg daily, aspirin 81 mg daily`;
const scan=async(p,txt)=>{await p.evaluate(()=>{const o=document.getElementById('scansheet');if(o)scanClose();newPatient();scanOpen(null,{fromLink:true})});await p.waitForSelector('#scansheet');await p.fill('#scan-in',txt)};
const items=p=>p.evaluate(()=>{const e=document.getElementById('scansheet');return e._parsed.items.map(i=>({key:i.key,kind:i.kind,id:i.id,def:!!i.def,kg:i.kg,read:i.read||'',label:i.label}))});
const prompt=async p=>{await p.click('#scan-results [data-ask="scan"]');await p.waitForSelector('#asksheet:not([hidden])');const v=await p.inputValue('#askprev');await p.click('[data-ask-close]');return v};
const line=(t,re)=>t.split('\n').find(l=>re.test(l))||'';
const need=(t,res,ctx)=>res.forEach(r=>must(r.test(t),ctx+' missing '+r+' in:\n'+t));
let seed=20261227;const rnd=(a,b)=>{seed=(seed*1103515245+12345)%2147483648;return a+seed%(b-a+1)};

test('1. A BMI is never read as a weight, and one weight printed in both kg and lb is one selected weight; two truly different weights still select neither',async()=>{
 const p=await app({mode:'colleague'});const wts=async t=>{await scan(p,t);return(await items(p)).filter(i=>i.kind==='wt')};
 same((await wts('Medications: apixaban 5 mg BID\nBMI 34.86 kg/m2')).length,0,'BMI alone');
 for(let i=0;i<12;i++){
  const kg=rnd(45,150),lb=Math.round(kg*2.20462),bmi=rnd(18,49)+'.'+rnd(10,99);
  for(const t of [`Weight: ${kg} kg (${lb} lb 4.5 oz)  BMI: ${bmi} kg/m²`,`Wt ${kg} kg BMI ${bmi} kg/m2`,`BMI: ${bmi} kg/m^2 Weight: ${kg} kg`]){
   const w=await wts('Medications: apixaban 5 mg BID\nVitals: '+t);must(w.length===1&&w[0].def&&w[0].kg===kg,t+' gave '+JSON.stringify(w));}
 }
 const two=await wts('Medications: apixaban 5 mg BID\nWeight: 104 kg\nWeight: 81 kg');must(two.length===2&&!two.some(w=>w.def),'conflicting weights: '+JSON.stringify(two));
 must(!p.errs.length,p.errs[0]);await p.context().close();
});

test('2. Dental caries is never read as varices or liver disease; real and misspelled varices still are',async()=>{
 const p=await app({mode:'colleague'});const liver=async t=>{await scan(p,t);return(await items(p)).some(i=>i.kind==='f'&&i.id==='liver')};
 for(const t of ['dental caries','Extraction #19 due to caries','Recurrent caries #3, #14','PMH: hypertension, rampant caries','CARIES'])must(!await liver(t),t+' read as liver disease');
 for(const t of ['PMH: esophageal varices','PMH: cirrhosis','PMH: varicies'])must(await liver(t),t+' no longer read as liver disease');
 await p.context().close();
});

test('3. Conditions under a "Past Medical History" heading are read as current; ones marked resolved, prior or discontinued are not',async()=>{
 const p=await app({mode:'colleague'});const f=async(t,id)=>{await scan(p,t);return(await items(p)).find(i=>i.kind==='f'&&i.id===id)};
 const list='Atrial fibrillation\nChronic kidney disease, stage 3b';
 await scan(p,'PMH: atrial fibrillation, chronic kidney disease stage 3b');const ids=(await items(p)).filter(i=>i.kind==='f'&&i.def).map(i=>i.id);must(ids.length>=2,'reference list');
 for(const h of ['Past Medical History:\n','Past Medical History\n','PAST MEDICAL HISTORY:\nDiagnosis Date\n','Past Medical History: '])for(const id of ids){const x=await f(h+(h.endsWith(' ')?list.replace('\n',', '):list),id);must(x&&x.def&&x.read!=='past',JSON.stringify(h)+' '+id+': '+JSON.stringify(x))}
 const old=await f('Discontinued medications: warfarin 5 mg daily','warf')||{def:false};must(!old.def,'discontinued drug selected');
 for(const id of ids){const x=await f('Past Medical History:\nPrior atrial fibrillation\nFormer chronic kidney disease',id);must(!x||!x.def,'prior condition selected: '+id)}
 await p.context().close();
});

test('4. Full EHR medication lines reach the prompt with drug, dose and directions, and allergy tables send the allergen, not column headings or reactions as allergens',async()=>{
 const p=await app({mode:'colleague'});await scan(p,EPIC);const t=await prompt(p),d=line(t,/^Drug doses:/);
 need(d,[/apixaban[^;]*5 mg[^;]*(?:2 (?:\(two\) )?times a day|twice|BID)/i,/metoprolol succinate[^;]*50 mg[^;]*daily/i,/semaglutide[^;]*1 mg[^;]*once a week/i,/insulin glargine[^;]*22 units[^;]*nightly/i,/albuterol[^;]*90 mcg[^;]*2 puffs[^;]*every 6 hours[^;]*as needed/i],'doses');
 must(!/withheld/i.test(d),'known drug withheld: '+d);
 const a=line(t,/^Allergies:/);need(a,[/penicillin/i,/codeine/i],'allergies');must(!/withheld|\bReactions\b|, *Vomiting/i.test(a),'headings or reactions sent as allergens: '+a);
 const drugs=['lisinopril','amlodipine','sertraline','atorvastatin','levothyroxine','gabapentin'],freq=[['daily',/daily/],['2 (two) times a day',/2 (?:\(two\) )?times a day|twice|BID/i],['3 (three) times a day',/3 (?:\(three\) )?times a day|TID/i],['nightly',/nightly/]];
 for(let i=0;i<15;i++){const g=drugs[rnd(0,5)],mg=rnd(1,40)*5,[f,re]=freq[rnd(0,3)];await scan(p,`Current Outpatient Medications\n• ${g} (BRANDNAME) ${mg} mg tablet Take 1 tablet (${mg} mg total) by mouth ${f}.\n• apixaban (ELIQUIS) 5 mg tablet Take 1 tablet by mouth 2 (two) times a day.`);
  const l=line(await prompt(p),/^Drug doses:/).replace(/^Drug doses: /,'').split(';').find(x=>x.includes(g))||'';must(l.includes(mg+' mg')&&re.test(l),`random ${g} ${mg} ${f}: ${l}`)}
 await p.context().close();
});

test('5. A label with its value on the next line is read; when drugs and doses arrive as separate columns they are never paired, and the prompt says so',async()=>{
 const p=await app({mode:'colleague'});await scan(p,COLUMNS);const t=await prompt(p);
 need(line(t,/^Vitals:/),[/BP 158\/92/,/HR 78/,/SpO.? 95%/],'vitals');need(line(t,/^Labs:/),[/A1c 8\.4/,/(?:Creatinine|Cr) 1\.62/i,/INR 1\.1/],'labs');
 need(t,[/eliquis|apixaban/i,/metformin/i,/prednisone/i,/doses?[^\n]*separate column[^\n]*check the chart/i],'columns');
 must(!/(?:eliquis|metformin|prednisone)\s+\d+ mg/i.test(t),'guessed a drug-dose pair:\n'+t);
 for(let i=0;i<10;i++){const s=rnd(95,175),di=rnd(50,90),h=rnd(50,115),k=rnd(3,5)+'.'+rnd(0,9);await scan(p,`Medications: apixaban 5 mg BID\nBlood Pressure\n${s}/${di}\nHeart Rate\n${h}\nPotassium\n${k}`);const x=await prompt(p);must(x.includes(`BP ${s}/${di}`)&&x.includes('HR '+h)&&new RegExp('(?:K|Potassium) '+k.replace('.','\\.')).test(x),`random ${s}/${di} ${h} ${k}:\n${x}`)}
 await p.context().close();
});

test('6. Every result in a lab table is sent, high/low flags included, and history details in a note are sent: event timing, exercise tolerance, smoking, alcohol, past difficult intubation',async()=>{
 const p=await app({mode:'colleague'});
 await scan(p,'Component Value Date\nHGB 11.2 (L) 11/02/2026\nPLT 140 (L) 11/02/2026\nWBC 7.8 11/02/2026\nCREATININE 1.62 (H) 11/02/2026\nEGFR 38 (L) 11/02/2026\nPOTASSIUM 4.9 11/02/2026\nHEMOGLOBIN A1C 8.4 (H) 11/02/2026\nINR 1.1 11/02/2026\nGLUCOSE 212 (H) 11/02/2026');
 let t=await prompt(p),l=line(t,/^Labs:/);need(l,[/Hgb 11\.2[^,]*\blow\b/i,/Plt 140[^,]*\blow\b/i,/WBC 7\.8/,/(?:Creatinine|Cr) 1\.62[^,]*\bhigh\b/i,/eGFR 38[^,]*\blow\b/i,/(?:Potassium|K) 4\.9/,/A1c 8\.4[^,]*\bhigh\b/i,/INR 1\.1/,/Glucose 212[^,]*\bhigh\b/i],'labs');must(!/WBC 7\.8[^,]*\b(?:high|low)\b/i.test(l),'invented flag');must(!/11\/02/.test(t),'date sent');
 await scan(p,NOTE);t=await prompt(p);const h=line(t,/^History details:/);
 need(h,[/NSTEMI[^;]*4 months ago/i,/1 block/i,/1 ppd[^;]*40 years/i,/3 beers nightly/i,/difficult intubation/i],'history');
 await p.context().close();
});

test('7. Compass wording is never garbled ("dose" stays "dose"), and names, record numbers, dates and phone numbers in these layouts never reach the prompt',async()=>{
 const p=await app({mode:'colleague'});
 same(await p.evaluate(()=>['Steroid dose, duration','written dose plan','last dose'].map(x=>PREOP_SCAN.stripPhi(x))),['Steroid dose, duration','written dose plan','last dose'],'scrubber');
 must(!/11\/02/.test(await p.evaluate(()=>PREOP_SCAN.stripPhi('DOS: 11/02/2026'))),'date of service kept');
 const id='Zqxworth, Yvorna  MRN: 8877665  DOB: 04/12/1955\nPhone: 555-867-5309\nPCP: Dr. Vexhall\n';
 for(const c of [EPIC,COLUMNS,NOTE]){await scan(p,id+c+'\nBrought by daughter Quillara\nSmokes with Zorvath 1 ppd');const t=await prompt(p);
  must(!/Zqxworth|Yvorna|Vexhall|Zqxbert|Quillara|Zorvath|8877665|04\/12|1955|867-5309/i.test(t),'identifier sent:\n'+t);must(!/\bwritten e plan|Steroid e\b/.test(t),'garbled:\n'+t)}
 await p.context().close();
});

test('8. After the prompt is copied, closing or applying the scan does not erase it from the clipboard; pasted chart text is still cleared when no prompt was copied',async()=>{
 const p=await app({mode:'colleague',mocks:true});
 const paste=async()=>{await scan(p,'');await p.evaluate(t=>{window.__clip.read=t},EPIC);await p.click('[data-scan-paste]');await p.waitForSelector('#scan-results [data-ask="scan"]')};
 const clip=()=>p.evaluate(()=>window.__clip.read);
 for(const end of ['close','apply'])for(const how of ['none','copy']){
  await paste();
  if(how==='copy'){await p.click('#scan-results [data-ask="scan"]');await p.evaluate(()=>document.querySelector('#asksheet a[data-ask-go]').addEventListener('click',e=>e.preventDefault()));await p.evaluate(()=>{const a=document.querySelector('#asksheet a[data-ask-go]');a.removeAttribute('href')});await p.click('#asksheet a[data-ask-go]');await p.waitForFunction(()=>/OMS Compass/.test(window.__clip.read));await p.click('[data-ask-close]')}
  if(end==='close')await p.evaluate(()=>scanClose());else await p.click('[data-scan-apply]');
  await p.waitForFunction(()=>!document.getElementById('scansheet'));const c=await clip();
  if(how==='copy')must(/What Compass shows/.test(c),end+': copied prompt was erased');else same(c,'',end+': chart text left on clipboard');
 }
 must(!p.errs.length,p.errs[0]);await p.context().close();
});

(async()=>{
 const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;
 const exe=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||process.env.COMPASS_CHROMIUM_EXECUTABLE;
 browser=await chromium.launch(exe?{executablePath:exe}:{});let bad=0;
 for(const [n,fn] of tests){try{await fn();console.log('  ✓ '+n)}catch(e){bad++;console.log('  ✗ '+n+'\n      '+String(e.message).split('\n')[0])}}
 console.log(`\nAcceptance (scan-layouts): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==8?1:0);
})();
