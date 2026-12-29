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
 ['Labels scanned apart from their values are flagged','Heart Rate\nBlood Pressure\n78\n158/92',[/scanned apart from their values/],[/HR 78|BP 158/]],
 ['Vaccine mention never hides Rituximab','Medications:\nRituximab 1000 mg IV q6 months - no live vaccines',[/TICK Immunosuppression/],[]],
 ['Vaccine mention never hides Humira','Medications:\nHumira 40 mg q2wk (hold live vaccines)',[/TICK Immunosuppression/],[]],
 ['COVID booster mention never hides Prednisone','Medications:\nPrednisone 20 mg daily - got COVID booster yesterday',[/TICK Chronic corticosteroids/,/TICK Pre-op: Organ/],[/TICK Pulmonary/]],
 ['Pneumovax mention never hides HIV','PMH: HIV - pneumovax 2024',[/TICK Immunosuppression/],[]],
 ['Epic Historical Med keeps Eliquis active','Medications:\nEliquis 5 mg BID (Historical Med)',[/TICK DOAC/,/TICK Pre-op: Taking an anticoagulant/],[]],
 ['Historical Provider keeps warfarin active','Medications:\nwarfarin 5 mg tablet - Historical Provider',[/TICK Warfarin/,/TICK Pre-op: Taking an anticoagulant/],[]],
 ['HD completed keeps ESRD active','PMH: ESRD - HD completed this AM',[/TICK Kidney disease/],[]],
 ['Echo completed keeps severe AS and step a active','PMH: Echo completed 12/2026: severe aortic stenosis',[/TICK Cardiovascular/,/STEP_A/],[]],
 ['Not resolved keeps pneumonia active','PMH: Pneumonia not resolved, on antibiotics',[/TICK Pulmonary/,/STEP_A/],[]],
 ['Completed 3 mo continuing for AFib keeps Eliquis active','Medications:\nEliquis 5 mg BID (completed 3 mo for PE, continuing for AFib)',[/TICK DOAC/],[]],
 ['Completed DAPT keeps aspirin active','Medications:\nAspirin 81 mg daily - completed DAPT 2024',[/TICK Antiplatelets/],[]],
 ['Recent chemotherapy completed keeps oncology active','PMH: Breast cancer, chemotherapy completed 2 weeks ago',[/TICK Immunosuppression/],[]],
 ['Trailing rate normal keeps AFib active','PMH: Atrial fibrillation - rate normal',[/TICK Cardiovascular/],[]],
 ['Viral load undetectable keeps HIV active','PMH: HIV on Biktarvy - viral load undetectable',[/TICK Immunosuppression/],[]],
 ['Interrogation normal keeps pacemaker active','PMH: Pacemaker - interrogation normal',[/TICK CIED|TICK Implantable|TICK Pacemaker/i],[]],
 ['Stress test WNL keeps MI active','PMH: MI 2019 - stress test WNL',[/TICK Cardiovascular/],[]],
 ['Potassium normal keeps CKD active','PMH: CKD stage 4 - potassium normal',[/TICK Kidney disease/],[]],
 ['Two paired Yes/No questions on one row stay separate','Medical History:\nHeart Attack [X] Yes [ ] No Stroke [ ] Yes [X] No',[/TICK Cardiovascular/,/STEP_A/],[]],
 ['Box-after-word paired Yes/No keeps positive and suppresses negative','Medical History:\nInherited bleeding disorder Yes [X] No [ ]\nHeart Attack Yes [ ] No [X]',[/TICK Inherited bleeding disorder/i,/STEP_A/],[/TICK Cardiovascular/]],
 ['Acute unstable angina keeps step a despite chest pain stopped','PMH: unstable angina - chest pain stopped with nitro today',[/STEP_A/],[]],
 ['Acute DKA keeps step a despite insulin held','PMH: DKA - insulin held',[/STEP_A/],[]],
 ['Male-borderline Hgb 12.1 g/dL is not suppressed','Labs:\nHemoglobin 12.1 g/dL',[/TICK Anemia/],[]],
 ['Cr 1.1 with high baseline keeps renal','Labs:\nCreatinine 1.1 mg/dL (baseline 3.2)',[/TICK Kidney disease/],[]],
 ['Arrowed Hgb drop flags anemia and step a','Labs:\nHgb 13.1 g/dL -> 6.8 g/dL',[/TICK Anemia/,/STEP_A/],[]],
 ['Systemic Cortef beside triamcinolone cream stays selected','Medications:\nCortef 15 mg daily plus triamcinolone cream',[/TICK Chronic corticosteroids/,/TICK Pre-op: Organ/],[]],
 ['Comparative critical INR >8.0 flags step a without fabricating exact lab','Labs:\nINR >8.0',[/STEP_A/],[/TICK INR 8/]],
 ['Comparative critical Platelets <20,000 /uL flags step a without fabricating exact lab','Labs:\nPlatelets <20,000 /uL',[/STEP_A/],[/TICK Platelet count 20000/]],
 ['Alc 6 beers daily is never read as A1c 6','Social history:\nAlc 6 beers daily',[],[/TICK HbA1c/,/A1c 6/i]],
 ['Multi-drug column followed by doses never cross-pairs','Medications:\nEliquis\nMetoprolol\n5 mg BID\n25 mg daily',[/TICK DOAC/],[/metoprolol\s+5\s*mg/i,/metoprolol\s+25\s*mg/i]],
 ['Heart followed by Failure to thrive never merges as cardiac','Exam:\nHeart\nFailure to thrive: no',[],[/TICK Cardiovascular/]],
 ['Hepatitis B inactive carrier keeps liver active','PMH: Hepatitis B inactive carrier',[/TICK Liver disease/],[]],
 ['Trailing bridge completed keeps Eliquis active','Medications:\nEliquis 5 mg BID - Lovenox bridge (completed)',[/TICK DOAC/,/TICK Pre-op: Taking an anticoagulant/],[]],
 ['Trailing antibiotic course completed keeps warfarin active','Medications:\nwarfarin 5 mg daily - antibiotic course: completed 12/01/2026',[/TICK Warfarin/,/TICK Pre-op: Taking an anticoagulant/],[]],
 ['Trailing CT angiogram completed keeps acute PE and step a active','PMH: Acute pulmonary embolism - CT angiogram: completed 12/20/2026',[/TICK Cardiovascular/,/STEP_A/,/TICK Pre-op: Organ/],[]],
 ['Trailing antibiotics completed keeps pneumonia and step a active','PMH: Pneumonia - antibiotics: completed 12/26/2026',[/TICK Pulmonary/,/STEP_A/,/TICK Pre-op: Any office-sedation/],[]],
 ['Trailing fistula repair completed keeps ESRD active','PMH: ESRD on HD - fistula repair (completed)',[/TICK Kidney disease/,/TICK Pre-op: Organ/],[]],
 ['Trailing anatomy scan completed keeps pregnancy active','PMH: Pregnant 20 weeks - anatomy scan: completed',[/TICK Pregnancy/,/TICK Pre-op: Organ/],[]],
 ['Trailing Expired keeps Eliquis active pending clinician rule','Medications:\nEliquis 5 mg BID - Expired',[/TICK DOAC/,/TICK Pre-op: Taking an anticoagulant/],[]],
 ['Separate RPR nonreactive keeps HIV active','PMH: HIV on Biktarvy - RPR: nonreactive',[/TICK Immunosuppression/,/TICK Pre-op: Organ/],[]],
 ['Separate HIV screen non-reactive keeps hepatitis C cirrhosis active','PMH: Hepatitis C cirrhosis - HIV screen non-reactive',[/TICK Liver disease/],[]],
 ['Separate TB test non-reactive keeps Humira active','Medications:\nHumira 40 mg q2wk - TB test non-reactive',[/TICK Immunosuppression/],[]],
 ['Paren Yes (X) No ( ) keeps Heart attack and step a active','Medical History:\nHeart attack Yes (X) No ( )',[/TICK Cardiovascular/,/STEP_A/,/TICK Pre-op: Organ/],[]],
 ['Paren Yes (x) No ( ) keeps Hemophilia and step a active','Medical History:\nHemophilia: Yes (x) No ( )',[/TICK Inherited bleeding disorder/i,/STEP_A/],[]],
 ['Dated negative bubble study keeps recent stroke and step a active','PMH: Recent stroke - bubble study negative (11/2026)',[/TICK Cardiovascular/,/STEP_A/,/TICK Pre-op: Organ/],[]],
 ['STOP warfarin continue aspirin stops warfarin and keeps aspirin active','Medications:\nSTOP taking warfarin 5 mg continue aspirin 81 mg',[/TICK Antiplatelets/],[/TICK Warfarin/]],
 ['Discontinued Eliquis with no active clot stays stopped','Medications:\nEliquis discontinued - no active clot',[],[/TICK DOAC/,/TICK Pre-op: Taking an anticoagulant/]],
 ['Conditional threshold Hold if INR >4.0 never triggers step a','Plan:\nHold and call if INR >4.0',[],[/STEP_A/]],
 ['Conditional threshold Transfuse if platelets <50 K/uL never triggers step a','Plan:\nTransfuse if platelets <50 K/uL',[],[/STEP_A/]],
 ['Negated threshold no INR >4 never triggers step a','Labs:\nno INR >4',[],[/STEP_A/]],
 ['Platelets <=50 K/uL does not emit exact (<50) alert','Labs:\nPlatelets <=50 K/uL',[],[/\(<50\)/]],
 ['Mid-list Vaccine line never resets Discontinued medications section','Discontinued medications:\nVaccine given 2024\nwarfarin 5 mg daily',[],[/TICK Warfarin/]],
 ['Mid-list Screening line never resets Family History section','Family History:\nScreening up to date\nhemophilia in brother',[],[/TICK Inherited bleeding disorder/i]],
 ['Immunizations line with rituximab keeps tx active','Immunizations: on rituximab - no live vaccines',[/TICK Immunosuppression/],[]],
 ['Dexamethasone daily plus hydrocortisone cream keeps systemic steroid active','Medications:\ndexamethasone daily plus hydrocortisone cream',[/TICK Chronic corticosteroids/],[]],
 ['Normal first Hgb never hides low second Hgb','Labs:\nHemoglobin 14.1 g/dL 7.2 g/dL',[/TICK Anemia/],[]],
 ['Creatinine 1.2 (was 0.6) is not suppressed as normal','Labs:\nCreatinine 1.2 mg/dL (was 0.6)',[/TICK Kidney disease/],[]],
 ['Alc colon 6 beers daily is never read as A1c 6','Social history:\nAlc: 6 beers daily',[],[/TICK HbA1c/,/A1c 6/i]],
 ['Multi-word drug before another drug never wraps the dose','Medications:\nMetoprolol succinate\nEliquis\n50 mg daily',[/TICK DOAC/],[/eliquis\s+50\s*mg/i]],
 ['Box-before-label paired Yes/No row keeps Heart Attack and suppresses Stroke','Medical History:\n[X] Yes [ ] No Heart Attack [ ] Yes [X] No Stroke',[/TICK Cardiovascular/,/STEP_A/],[]],
 ['Box-before-label paired Yes/No row keeps Stroke negated','Medical History:\n[X] Yes [ ] No Asthma [ ] Yes [X] No Heart Attack',[/TICK Pulmonary/],[/TICK Cardiovascular/,/STEP_A/]],
 ['COVID-19 and Influenza vaccines under PMH never trigger step a','PMH:\nCOVID-19 vaccine 10/2025\nInfluenza vaccine 10/2025',[],[/STEP_A/,/TICK Pulmonary/]]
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
   return [...r.items.filter(i=>i.def).map(i=>'TICK '+i.label),...(r.items.some(i=>i.key==='step:preop:a'&&i.def&&i.val===true)?['STEP_A']:[]),...f.vitals,...f.labs,...scanFactLines({doses:f.doses}),'HISTORY '+f.history.join('; '),...r.info||[],...r.hints||[]].join('\n')},text).catch(e=>'ERROR '+e.message);
  const miss=[...yes.filter(x=>!x.test(out)).map(x=>'missing '+x),...no.filter(x=>x.test(out)).map(x=>'found '+x)];
  if(out.startsWith('ERROR')||miss.length){bad++;console.log(`  ✗ ${name}\n    ${miss.join('\n    ')}\n    ${out.replace(/\n/g,'\n    ')}`)}else{ok++;console.log(`  ✓ ${name}`)}
 }
 await b.close();srv.close();
 console.log(`\nAcceptance (scan-misreads): ${ok} passed, ${bad} failed, ${CASES.length} total`);
 process.exit(bad?1:0);
})();
