/* v3.82.0 regression cases for wrong facts in the Pre-op scan. All chart text is invented.
   Software checks only; not clinical validation. Run: node tests/acceptance-scan-misreads.cjs */
const {chromium,devices}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..');
const TYPES={'.html':'text/html','.js':'text/javascript','.css':'text/css'};
const Y=new Date().getFullYear();
/* [name, chart text, must match, must not match]; matched against "item labels that are ticked | facts | notes". */
const CASES=[
 ['A reference range before the result is not the result','Component Value\nHemoglobin 13.5 - 17.5 g/dL 11.2 (L)\nPlatelets 150 - 400 K/uL 90 (L)\nINR 0.9 - 1.1 2.8 (H)',[/TICK INR 2\.8/,/Hgb 11\.2 g\/dL low/,/Plt 90 K\/uL low/,/INR 2\.8 high/],[/INR 0\.9/,/Hgb 13\.5/,/Plt 150/]],
 ['A range alone is not a result','INR 2.0-3.0',[],[/INR [23]/]],
 ['An ejection fraction range is kept','EF 35-40%',[/LVEF 35-40%/],[]],
 ['A dated ">" result is kept','eGFR >60 mL/min/1.73m2 2026-11-02',[/eGFR >60/],[/2026/]],
 ['A unit after the flag is read','Hemoglobin 11.2 (L) g/dL',[/Hgb 11\.2 g\/dL low/],[/unit not stated/]],
 ['CrCl is not chloride','Labs: Cr Cl 45 mL/min',[/CrCl 45/],[/Chloride/]],
 ['Weight lost is not the weight','He lost about 20 lb. Weight loss 15 lb. Weight: 90 kg',[/TICK Weight: 90 kg/],[/Weight: (?:15|20) lb/]],
 ['"Every evening" is not Evenity','Medications:\nwarfarin (COUMADIN) 5 mg tablet Take 1 tablet by mouth every evening.',[/warfarin 5 mg, 1 tablet every evening/],[/Antiresorptives/]],
 ['STOP taking marks a drug stopped','STOP taking clopidogrel (PLAVIX) 75 mg tablet Take 1 tablet by mouth daily.',[/clopidogrel 75 mg, 1 tablet daily \(stopped or held\)/],[/TICK Antiplatelets/]],
 ['Two amounts in the directions are flagged','Medications:\nwarfarin 5 mg tablet Take 0.5 tablets by mouth daily. Take 5 mg on Mondays.',[/more than one amount in the directions; check the chart/],[]],
 ['Two drugs on one line keep their own doses','Medications: aspirin 81 mg daily take metformin 500 mg BID',[/aspirin 81 mg daily/i,/metformin 500 mg BID/i],[/aspirin 500/i]],
 ['A drug after "start" on the heading line is kept','Medications: start apixaban 5 mg BID',[/TICK DOAC/,/apixaban 5 mg BID/i],[]],
 ['A resolved condition is not ticked','Past Medical History\nResolved: Hepatitis C\nAsthma',[/TICK Pulmonary/],[/TICK Liver/]],
 ['Injections, nerve blocks and physical exam are not history','PE: 11/02/2020 lungs clear. Received a shot today. Had a block. Denies 3 drinks per day.',[],[/HISTORY \S/]],
 ['Smoking and alcohol keep their own status',`Former smoker, quit ${Y-8}. Drinks 4 beers daily.\nQuit smoking ${Y-16}; recent NSTEMI`,[/alcohol: 4 beers daily(?! \(past)/],[/NSTEMI about 16/]],
 ['A current smoker is not marked as quit',`Current smoker 1 ppd; quit drinking 2 years ago`,[/current smoker/],[/current smoker \(quit/]],
 ['An event date is not taken as the quit date',`Quit smoking and had MI in ${Y-6}`,[/MI about 6 years ago/],[/quit about/]],
 ['Sentence-separated event date is not taken as quit date',`Quit smoking. Had MI in 2020.`,[/MI about \d+ years ago/,/smoking: quit(?! about)/],[/quit about/]],
 ['True smoking cessation date in its own clause is kept',`Quit smoking in 2020.`,[/smoking: quit about \d+ years ago/],[]],
 ['Quit and event dates stay apart',`Quit smoking ${Y-16} and had MI in ${Y-6}`,[/MI about 6 years ago/,/quit about 16 years ago/],[/MI about 16/]],
 ['An approximate quit date is not given to the next event',`Quit smoking approx. ${Y-16} with recent NSTEMI`,[/quit about 16 years ago/],[/NSTEMI about/]],
 ['A quit-drinking date is not the smoking date',`Quit drinking ${Y-6} and quit smoking`,[/smoking: quit/],[/about 6 years/]],
 ['A bare recent year is not turned into a precise time',`NSTEMI ${Y-1}`,[/NSTEMI last calendar year \(month not stated\)/],[/about 1 year/]],
 ['Labels scanned apart from their values are flagged','Heart Rate\nBlood Pressure\n78\n158/92',[/scanned apart from their values/],[/HR 78|BP 158/]]
];
(async()=>{
 const srv=http.createServer((q,r)=>{let f=path.join(ROOT,q.url.split(/[?#]/)[0]);if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{r.writeHead(e?404:200,{'content-type':TYPES[path.extname(f)]||'text/plain'});r.end(d||'')})});
 await new Promise(r=>srv.listen(0,r));
 const b=await chromium.launch(),c=await b.newContext({...devices['iPhone 13'],serviceWorkers:'block'}),p=await c.newPage();
 await p.addInitScript(()=>localStorage.setItem('omsCompassAck','1'));
 await p.goto(`http://127.0.0.1:${srv.address().port}/`);
 let ok=0,bad=0;
 for(const [name,text,yes,no] of CASES){
  const out=await p.evaluate(t=>{newPatient();const r=PREOP_SCAN.parse(t),f=r.facts;
   return [...r.items.filter(i=>i.def).map(i=>'TICK '+i.label),...f.vitals,...f.labs,...scanFactLines({doses:f.doses}),'HISTORY '+f.history.join('; '),...r.info||[],...r.hints||[]].join('\n')},text).catch(e=>'ERROR '+e.message);
  const miss=[...yes.filter(x=>!x.test(out)).map(x=>'missing '+x),...no.filter(x=>x.test(out)).map(x=>'found '+x)];
  if(out.startsWith('ERROR')||miss.length){bad++;console.log(`  ✗ ${name}\n    ${miss.join('\n    ')}\n    ${out.replace(/\n/g,'\n    ')}`)}else{ok++;console.log(`  ✓ ${name}`)}
 }
 await b.close();srv.close();
 console.log(`\nAcceptance (scan-misreads): ${ok} passed, ${bad} failed, ${CASES.length} total`);
 process.exit(bad?1:0);
})();
