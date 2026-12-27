/* OMS Compass acceptance checks: the pre-op scan never selects findings the chart does not support (v3.83.0).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-scan-false-findings.cjs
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

const scanSheet=async(p,txt)=>{await p.evaluate(()=>{const o=document.getElementById('scansheet');if(o)scanClose();newPatient();scanOpen(null,{fromLink:true})});await p.waitForSelector('#scansheet');await p.fill('#scan-in',txt)};
const prompt=async p=>{await p.click('#scan-results [data-ask="scan"]');await p.waitForSelector('#asksheet:not([hidden])');const v=await p.inputValue('#askprev');await p.click('[data-ask-close]');return v};
/* Invented charts only; no real patient text. The list below is ordinary chart and English vocabulary that must never become a finding. */
const CHART=`72 y.o. female referred for evaluation of non-healing extraction sites #18 and #19.
Past Medical History:
High cholesterol
Osteoporosis
Medications:
Prolia 60 mg injection every 6 months
Prednisone 5 mg daily
Rosuvastatin 10 mg daily
Assessment: Non-healing sites. Ddx MRONJ vs osteomyelitis vs malignancy, metastatic disease
Counseling: Patients taking Fosamax for longer than 12 months are at increased risk of MRONJ.
Labs: CBC, BMP, renal fxn, HbA1c, 25-OH vit D
Plan: biopsy with local anesthesia`;
const PLAIN='sites site suites freezing granite evenly reclass tissue lingual buccal mandible maxilla mandibular maxillary palatal alveolar socket sockets healing nonhealing drainage purulent fistula suture sutures dressing irrigation irrigated debridement necrotic erythema edema tender palpation percussion mobility occlusion crowding impacted impaction eruption periapical radiolucent radiograph panoramic referral referred evaluation examination assessment counseling consent discussed reviewed records requested insurance pharmacy pharmacist address telephone provider assistant hygienist dentist orthodontic prosthodontic endodontic periodontal restoration restorative denture dentures partial complete bridge crown crowns cavity cavities enamel dentin pulpal nerve lingually swallowing breathing walking sleeping eating chewing smoking resolved improving worsening unchanged tolerated procedure instructions followup appointment scheduled returned morning afternoon Saturday February September November granted related reported regarding remaining removable reasonable sensation sensitive numbness tingling burning aching throbbing sharp constant intermittent gradual sudden previous generic brand refill dispense quantity directions label caution store counter cholesterol osteoporosis vitamin vitamins calcium magnesium multivitamin supplement supplements glucosamine turmeric biotin melatonin'.split(' ');
const parse=(p,t)=>p.evaluate(t=>{newPatient();const r=PREOP_SCAN.parse(t);return r.items.map(i=>({key:i.key,kind:i.kind,id:i.id,def:!!i.def,preset:i.preset||{},kg:i.kg,note:i.note||''}))},t);
const on=(r,kind='f')=>r.filter(i=>i.kind===kind&&i.def).map(i=>i.id);
const pick=(r,id)=>r.find(i=>i.kind==='f'&&i.id===id);
let seed=20261228;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/65536)%n};

test('1. A chart with "non-healing sites", a Fosamax counseling note, a differential and a lab order selects no liver, seizure, kidney or A1c finding, and still selects the real drugs',async()=>{
 const p=await app();
 for(const t of [CHART,CHART.replace(/\n/g,'\n\n'),'OMS-SCAN: none\n---RAW---\n'+CHART,...CHART.split('\n').map(l=>'Notes:\n'+l)]){
  const r=await parse(p,t);for(const id of ['liver','seizure','renal','a1c','tx'])must(!on(r).includes(id),id+' selected from: '+t.slice(0,90));
 }
 const r=await parse(p,CHART),ar=pick(r,'antires');
 must(ar&&ar.def&&ar.preset.arInd!=='onc'&&ar.preset.exposed===undefined,'antires '+JSON.stringify(ar));must(on(r).includes('steroid'),'prednisone lost');
 await scanSheet(p,CHART);const v=await prompt(p);must(!/liver|seizure|epilep|exposed bone[^\n]*yes/i.test(v),'handoff still lists a false finding');
 must(!p.errs.length,p.errs[0]);await p.context().close();
});

test('2. Ordinary words and the names of known drugs or diseases never select a different finding; one-letter misspellings of long drug names still select the right one',async()=>{
 const p=await app();
 const bad=await p.evaluate(words=>{newPatient();const out=[];for(const w of words)for(const t of ['Notes: '+w,'Medications:\n'+w]){const hit=PREOP_SCAN.parse(t).items.filter(i=>i.kind==='f'&&i.def);if(hit.length)out.push(w+'>'+hit.map(i=>i.id))}return out},PLAIN);
 same(bad,[],'ordinary words selected');
 const cross=await p.evaluate(()=>{newPatient();const owners={};for(const f of FIND)for(const s of f.syn){const n=s.toLowerCase();if(/^[a-z]{6,}$/.test(n))(owners[n]=owners[n]||[]).push(f.id)}
  const out=[];for(const [w,ids] of Object.entries(owners)){const base=new Set(ids);for(const i of PREOP_SCAN.parse('Medications:\n'+w).items)if(i.kind==='f'&&i.def&&!base.has(i.id)&&/matched/.test(i.note)){const hits=(i.hits||[]).map(h=>String(h).toLowerCase());if(hits.length&&!hits.some(h=>w.includes(h)||h.includes(w)))out.push(w+'>'+i.id+':'+hits)}}return out});
 same(cross,[],'known terms selected another finding');
 const names=[['apixaban','doac'],['rivaroxaban','doac'],['clopidogrel','antiplatelet'],['alendronate','antires'],['denosumab','antires'],['semaglutide','glp1'],['empagliflozin','sglt2'],['prednisone','steroid'],['warfarin','warfarin'],['cirrhosis','liver']];
 for(let i=0;i<60;i++){const [n,id]=names[i%names.length],at=2+rnd(n.length-3),k=rnd(3);
  const w=k===0?n.slice(0,at)+n.slice(at+1):k===1?n.slice(0,at)+n[at]+n.slice(at):n.slice(0,at)+n[at+1]+n[at]+n.slice(at+2);
  must(on(await parse(p,'Medications:\n'+w+' daily')).includes(id),'misspelling lost: '+w+' ('+n+')');}
 await p.context().close();
});

test('3. A test that is only ordered or named, without a result, selects no finding; a real result or diagnosis still does',async()=>{
 const p=await app();
 for(const t of ['Labs: renal fxn, HbA1c, 25-OH vit D','Labs: HbA1c, INR, platelets, eGFR','Plan: check HbA1c and renal function','Order INR and platelet count','Labs:\nHbA1c\n25-OH vitamin D']){
  const r=await parse(p,t);same(on(r).filter(x=>['renal','a1c','inr','plt','anemia'].includes(x)),[],t);must(!r.some(i=>i.kind==='lab'),t+' read a lab value');}
 must(on(await parse(p,'Labs: HbA1c 8.4%'),'lab').length===1||(await parse(p,'Labs: HbA1c 8.4%')).some(i=>i.kind==='lab'&&i.def),'A1c result lost');
 for(const t of ['PMH: CKD stage 3','PMH: chronic kidney disease','PMH: renal failure'])must(on(await parse(p,t)).includes('renal'),t+' lost');
 await p.context().close();
});

test('4. Conditions listed as a differential are shown but not selected, and MRONJ in a differential or counseling line never answers "exposed bone" or "cancer dose"; a stated diagnosis still does',async()=>{
 const p=await app();
 for(const t of ['Ddx MRONJ vs osteomyelitis vs malignancy, metastatic disease','Differential diagnosis: MRONJ, metastatic disease, osteomyelitis','Discussed the risk of MRONJ']){
  const a=pick(await parse(p,'Medications: Prolia 60 mg every 6 months\nNotes:\n'+t),'antires');must(a&&a.def&&a.preset.exposed===undefined&&a.preset.arInd==='osteo',t+' '+JSON.stringify(a));}
 for(const [t,id] of [['Ddx: cirrhosis vs hepatitis','liver'],['Differential: epilepsy, syncope','seizure']]){const f=pick(await parse(p,'Notes:\n'+t),id);must(f&&!f.def,t+' '+JSON.stringify(f));}
 const real=pick(await parse(p,'Medications: Xgeva monthly\nPMH: exposed bone, bone mets'),'antires');must(real&&real.def&&real.preset.arInd==='onc','oncology dosing lost');
 const eb=pick(await parse(p,'Medications: Prolia\nExam: MRONJ with exposed bone #30'),'antires');must(eb&&eb.preset.exposed==='y','exposed bone lost');
 await p.context().close();
});

test('5. "Denies a, b, c" covers the whole list (random lists); a drug with a dose or a positive statement after it is still selected',async()=>{
 const p=await app();const pool=[['epilepsy','seizure'],['cirrhosis','liver'],['asthma','pulm'],['hemophilia','bleeddx'],['pacemaker','cied'],['sickle cell disease','scd'],['myasthenia gravis','mg']];
 for(let i=0;i<30;i++){const l=[...pool].sort(()=>rnd(3)-1).slice(0,3+rnd(3)),lead=['Denies ','Patient denies ','Negative for ','No history of '][rnd(4)];
  const names=l.map(x=>x[0]),t=i%2?names.join(', '):names.slice(0,-1).join(', ')+', or '+names[names.length-1];
  const r=await parse(p,'PMH: '+lead+t);same(on(r).filter(id=>pool.some(x=>x[1]===id)),[],lead+t);}
 for(const t of ['Denies chest pain, epilepsy, apixaban 5 mg BID','Denies chest pain, epilepsy, takes apixaban','Denies chest pain, epilepsy, but on apixaban','Denies chest pain, epilepsy. Apixaban 5 mg BID']){const r=on(await parse(p,'Notes: '+t));must(r.includes('doac')&&!r.includes('seizure'),t+' '+r);}
 await p.context().close();
});

test('6. When the scan carries both the AI text and the scanned text, anything only the AI wrote is not selected and is labelled; correct spelling fixes by the AI are kept, and the AI cannot override "denies" or "family history"',async()=>{
 const p=await app();const raw='Medications:\nEliqius 5 mg BID\nPrednisnoe 10 mg daily\nPMH: osteoporosis\nDenies asthma\nFamily history: hemophilia in brother';
 const inv=[['Weight: 90 kg','wt'],['Conditions: epilepsy','seizure'],['Conditions: cirrhosis','liver'],['Conditions: malignant hyperthermia','mh'],['Conditions: jaw radiation','rad'],['Labs: platelets 40 k/uL','plt'],['Conditions: HAE','hae'],['Conditions: asthma','pulm'],['Conditions: hemophilia','bleeddx']];
 for(const [l,id] of inv){
  const r=await parse(p,`OMS-SCAN\nMeds: Eliquis 5 mg BID, prednisone 10 mg daily\n${l}\n---RAW---\n${raw}`);
  const hit=r.filter(i=>i.id===id||(id==='wt'&&i.kind==='wt')||(id==='plt'&&i.kind==='lab'));must(!hit.some(i=>i.def),l+' selected');
  if(!['pulm','bleeddx'].includes(id))must(hit.some(i=>/not found in the scanned text/i.test(i.note)),l+' not labelled: '+JSON.stringify(hit));
  must(on(r).includes('doac')&&on(r).includes('steroid'),'AI spelling fix lost with '+l);
  must(!on(r,'step').some(s=>s==='a'||s==='d'),l+' set a risk step');}
 await p.context().close();
});

test('7. The app prompt says to copy and correct only, add nothing, keep negations and numbers, and names no drug or disease the model could echo; it still removes identifiers',async()=>{
 const p=await app();const t=await p.evaluate(()=>PREOP_SCAN.SIRI_PROMPT);
 for(const re of [/OMS-SCAN/,/OMS-SCAN:\s*none/,/add nothing/i,/misspelled/i,/never change a number or unit/i,/denies/i,/family history/i,/stopped/i,/patient names/i,/doctor names/i,/birth dates/i,/phone numbers/i,/addresses/i,/ID numbers/i])must(re.test(t),'prompt missing '+re);
 const echo=await p.evaluate(()=>{newPatient();return PREOP_SCAN.parse(PREOP_SCAN.SIRI_PROMPT.replace(/OMS-SCAN(?:: none)?/g,'')).items.filter(i=>i.kind!=='sb').map(i=>i.key)});same(echo,[],'prompt text itself produces findings');
 must(t.length<1100,'prompt length '+t.length);await p.context().close();
});

(async()=>{
 const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;
 const exe=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||process.env.COMPASS_CHROMIUM_EXECUTABLE;
 browser=await chromium.launch(exe?{executablePath:exe}:{});let bad=0;
 for(const [n,fn] of tests){try{await fn();console.log('  ✓ '+n)}catch(e){bad++;console.log('  ✗ '+n+'\n      '+String(e.message).split('\n')[0])}}
 console.log(`\nAcceptance (scan-false-findings): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==7?1:0);
})();
