/* OMS Compass acceptance checks: complete scan-to-AI handoff (v3.81.0).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-scan-handoff.cjs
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

/* Invented patient; no real chart text. */
const RAW=`Patient Name: ZqxSecretName
MRN: 8877665
DOB: 04/12/1955
Age: 71 F
Weight: 82 kg
PMH: atrial fibrillation, type 2 diabetes, CKD stage 3, COPD, OSA on CPAP
Medications: apixaban 5 mg BID, metformin 1000 mg BID, alendronate 70 mg weekly, metoprolol 50 mg, prednisone 10 mg daily
Discontinued meds: warfarin 5 mg daily
Allergies: penicillin (hives), latex
Labs: A1c 8.4, eGFR 48, INR 1.1, Plt 140, Hgb 11.2
Vitals: BP 158/92, HR 78, SpO2 95%
Family history: malignant hyperthermia in brother
Plan: extraction #19, #30 with IV sedation`;
const SHORTCUT=`OMS-SCAN
Age/Sex: 71 F
Weight: 82 kg
Plan: extraction #19, #30, IV sedation
Meds: apixaban 5 mg BID, prednisone 10 mg daily
Vitals: BP 158/92, HR 78, SpO2 95%
Labs: HbA1c 8.4%, Hgb 11.2 g/dL
---RAW---
`+RAW;
const scan=async(p,txt)=>{await p.evaluate(()=>{const o=document.getElementById('scansheet');if(o)scanClose();newPatient();scanOpen(null,{fromLink:true})});await p.waitForSelector('#scansheet');await p.fill('#scan-in',txt)};
const prompt=async p=>{await p.click('#scan-results [data-ask="scan"]');await p.waitForSelector('#asksheet:not([hidden])');const v=await p.inputValue('#askprev');await p.click('[data-ask-close]');return v};
const line=(t,re)=>t.split('\n').find(l=>re.test(l))||'';
const need=(t,res,ctx)=>res.forEach(r=>must(r.test(t),ctx+' missing '+r+' in:\n'+t));

test('1. Every vital sign and lab value in the scan reaches the AI prompt, with "unit not stated" where the chart gave none (pasted text, iPhone Shortcut output and random values)',async()=>{
 const p=await app({mode:'colleague'});
 for(const [n,txt] of [['pasted',RAW],['shortcut',SHORTCUT]]){
  await scan(p,txt);const t=await prompt(p);
  need(line(t,/^Vitals:/),[/BP 158\/92/,/HR 78/,/SpO.? 95%/],n+' vitals');
  need(line(t,/^Labs:/),[/A1c 8\.4/,/Plt 140|Platelets? 140/i,/Hgb 11\.2/],n+' labs');
  must(/unverified/i.test(t),n+': scanned details must be marked unverified');
 }
 await scan(p,RAW);must(/A1c 8\.4 \(unit not stated\)/.test(line(await prompt(p),/^Labs:/)),'unitless A1c must say unit not stated');
 let s=20261226;const rnd=(a,b)=>{s=(s*1103515245+12345)%2147483648;return a+s%(b-a+1)};
 for(let i=0;i<15;i++){
  const sys=rnd(95,175),dia=rnd(50,99),hr=rnd(50,115),sp=rnd(93,100),a=rnd(5,12)+'.'+rnd(0,9),pl=rnd(60,400),hg=rnd(8,16)+'.'+rnd(0,9);
  await scan(p,`PMH: hypertension\nVitals: BP ${sys}/${dia}, HR ${hr}, SpO2 ${sp}%\nLabs: A1c ${a}%, Plt ${pl} k/uL, Hgb ${hg} g/dL`);
  const t=await prompt(p),v=line(t,/^Vitals:/),l=line(t,/^Labs:/);
  must(v.includes(`BP ${sys}/${dia}`)&&v.includes(`HR ${hr}`)&&new RegExp(`SpO.? ${sp}%`).test(v)&&l.includes(a+'%')&&l.includes(pl+' k/uL')&&l.includes(hg+' g/dL')&&!/unit not stated/.test(l),`random case ${i}: ${v} | ${l}`);
 }
 must(!p.errs.length,p.errs[0]);await p.context().close();
});

test('2. Drug doses and frequencies reach the prompt, for drugs Compass knows and drugs it does not; stopped drugs are marked stopped',async()=>{
 const p=await app({mode:'colleague'});await scan(p,RAW);
 const t=await prompt(p),d=line(t,/^Drug doses:/);
 need(d,[/apixaban 5 mg BID/i,/metformin 1000 mg BID/i,/alendronate 70 mg weekly/i,/metoprolol 50 mg/i,/prednisone 10 mg daily/i,/warfarin 5 mg daily \(stopped or held\)/i],'doses');
 must((d.match(/stopped or held/g)||[]).length===1,'only the discontinued drug may be marked stopped: '+d);
 await scan(p,'Medications: apixaban 5 mg BID, prednisone 20 mg daily stopped');
 const d2=line(await prompt(p),/^Drug doses:/);must(/prednisone 20 mg daily \(stopped or held\)/i.test(d2)&&!/apixaban 5 mg BID \(/i.test(d2),'inline stopped: '+d2);
 await p.context().close();
});

test('3. The planned procedure, tooth numbers and the procedure/anesthesia buttons chosen on the scan screen reach the prompt',async()=>{
 const p=await app({mode:'colleague'});await scan(p,RAW);
 need(line(await prompt(p),/^Planned procedure:/),[/extraction/i,/#19/,/#30/],'procedure');
 await scan(p,'Medications: apixaban 5 mg BID\nPast surgical history: extraction #3 in 2015');
 const none=await prompt(p);must(!/^Planned procedure:.*#3\b/m.test(none),'past surgery must not be sent as planned');
 await p.click('[data-scan-ctx="proc:high"]');await p.click('[data-scan-ctx="anes:sed"]');
 need(await prompt(p),[/^Chosen on the scan screen:.*Surgical\/Implant|^Chosen on the scan screen:.*high/im,/^Chosen on the scan screen:.*sedation/im],'chips');
 await p.context().close();
});

test('4. Family history is sent as family history with the relative named, never as the patient’s own diagnosis',async()=>{
 const p=await app({mode:'colleague'});await scan(p,RAW);
 const t=await prompt(p);
 need(line(t,/^Family history/),[/not the patient/i,/malignant hyperthermia/i,/brother/i],'family');
 t.split('\n').filter(l=>/\[malignant hyperthermia\]/i.test(l)).forEach(l=>must(/family history/i.test(l),'reads as the patient’s own: '+l));
 await scan(p,'PMH: malignant hyperthermia, atrial fibrillation\nMedications: apixaban 5 mg BID');
 const own=await prompt(p);must(/malignant hyperthermia/i.test(own)&&!/family history/i.test(own),'personal MH must not be labelled family history');
 await scan(p,'Medications: apixaban 5 mg BID\nFamily history: no malignant hyperthermia');
 must(!/^Family history/m.test(await prompt(p)),'negated family history must not be sent as positive');
 await p.context().close();
});

test('5. Items left unticked, the full "still to confirm" list and Compass’s own scan notes are included, each labelled',async()=>{
 const p=await app({mode:'colleague'});await scan(p,RAW);
 await p.click('[data-scank="f:steroid"]');
 const x=await p.evaluate(()=>{const e=document.getElementById('scansheet');return{miss:PREOP_SCAN.preview(e._parsed,e._picks,e._ctxOv).miss,info:[...e._parsed.info,...e._parsed.hints]}});
 const t=await prompt(p),u=line(t,/^Not ticked/);
 must(/corticosteroid/i.test(u),'unticked item missing: '+u);
 must(!t.split('\n').some(l=>/^- .*Chronic corticosteroids/i.test(l)),'unticked item still listed as selected');
 must(x.miss.length>0,'test case needs open items');x.miss.forEach(m=>must(line(t,/^Still to confirm:/).includes(m),'open item missing: '+m));
 must(x.info.length>0,'test case needs notes');x.info.forEach(m=>must(t.includes(m),'note missing: '+m));
 await p.context().close();
});

test('6. With no question typed the prompt asks for a check of errors, missed risks and missing information; a typed question replaces it',async()=>{
 const p=await app({mode:'colleague'});await scan(p,RAW);
 const t=await prompt(p);
 must(!/type your question here/i.test(t),'placeholder was sent');need(line(t,/^My question:/),[/errors/i,/missed risks/i,/missing information/i],'default question');
 await p.click('#scan-results [data-ask="scan"]');await p.fill('#askq','Is a morning dose hold needed?');
 const q=line(await p.inputValue('#askprev'),/^My question:/);same(q,'My question: Is a morning dose hold needed?','typed question');
 await p.context().close();
});

test('7. Privacy: identifiers and free text around the values never reach the prompt, links carry nothing, and nothing is stored',async()=>{
 const p=await app({mode:'colleague',mocks:true});
 for(const txt of [RAW,SHORTCUT]){await scan(p,txt);const t=await prompt(p);must(!/Zqx|SecretName|8877665|04\/12\/1955/i.test(t),'identifier leaked')}
 const names=['Zorblatt','Quillfeather','Vexmoor'];
 for(const n of names){
  await scan(p,`Patient: ${n}, Testy\nPhone: 617-555-0142\nAddress: 12 ${n} Street\nMedications: apixaban 5 mg BID\nVitals: BP 140/80 taken by ${n} RN at desk, HR 70 per ${n}\nLabs: Hgb 11.2 g/dL called to ${n}\nPlan: extraction #19 with Dr. ${n} on 01/14/2027, ${n} to drive home`);
  const t=await prompt(p);must(!new RegExp(n,'i').test(t)&&!/617-555|01\/14\/2027|drive home|at desk/i.test(t),'free text or identifier leaked for '+n+':\n'+t);
  need(t,[/BP 140\/80/,/HR 70/,/Hgb 11\.2 g\/dL/,/#19/],'values beside a name');
 }
 const s=await p.evaluate(()=>({links:[...document.querySelectorAll('#asksheet [data-ask-go]')].map(a=>a.getAttribute('href')),store:JSON.stringify({...localStorage})+JSON.stringify({...sessionStorage}),url:location.href,ck:document.cookie}));
 same(s.links,['https://claude.ai/new','https://chatgpt.com/'],'links');
 must(!/140\/80|11\.2|apixaban/i.test(s.store+s.url+s.ck),'scan details were stored');
 await p.context().close();
});

test('8. After Apply, the Assessment and Pre-op prompts still carry the scan details; copied notes do not; New patient and clearing the scan remove them',async()=>{
 const p=await app({mode:'colleague'});
 const ctx=k=>p.evaluate(k=>askPrompt(k,''),k);
 await scan(p,RAW);await p.click('[data-scan-apply]');
 await p.evaluate(()=>{S.mod=null;asmtView()});
 const want=[/BP 158\/92/,/Hgb 11\.2/,/prednisone 10 mg daily/i,/#19/,/brother/i];
 need(await ctx('asmt'),want,'Assessment prompt');
 must(!/BP 158\/92|Hgb 11\.2/.test(await p.evaluate(()=>asmtText())),'scan details must stay out of the copied assessment');
 await p.evaluate(()=>open('preop'));need(await ctx(''),want,'Pre-op prompt');
 must(!/BP 158\/92|Hgb 11\.2/.test(await p.evaluate(()=>{const m=M('preop');return planText(m,walk(m))})),'scan details must stay out of the copied note');
 await p.click('[data-drawer]');await p.click('[data-scanclear]');must(!/BP 158\/92/.test(await ctx('')),'clearing the scan must remove its details');
 await scan(p,RAW);await p.click('[data-scan-apply]');
 await p.evaluate(()=>{newPatient();S.wt=70;S.mod=null;asmtView()});must(!/BP 158\/92|brother/.test(await ctx('asmt')),'New patient must remove scan details');
 must(!p.errs.length,p.errs[0]);await p.context().close();
});

(async()=>{
 const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;
 const exe=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||process.env.COMPASS_CHROMIUM_EXECUTABLE;
 browser=await chromium.launch(exe?{executablePath:exe}:{});let bad=0;
 for(const [n,fn] of tests){try{await fn();console.log('  ✓ '+n)}catch(e){bad++;console.log('  ✗ '+n+'\n      '+String(e.message).split('\n')[0])}}
 console.log(`\nAcceptance (scan-handoff): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==8?1:0);
})();
