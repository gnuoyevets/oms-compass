/* OMS Compass acceptance checks: multi-tab EHR capture, Hybrid AI+OCR recall, zero-PHI lab recency, deep sub-question presets, in-scanner context chips & signed .shortcut downloads (v3.73.0).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-multitab-deep-scan.cjs
   Serves the repository on a local http server; every outside request is blocked. */
const path=require('path'),fs=require('fs'),http=require('http');const {chromium,devices}=require('playwright');
const ROOT=path.resolve(__dirname,'..'),T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',webmanifest:'application/manifest+json',shortcut:'application/octet-stream'};
const must=(c,m)=>{if(!c)throw new Error(m)};
const same=(a,b,m)=>must(JSON.stringify(a)===JSON.stringify(b),m+': got '+JSON.stringify(a)+', expected '+JSON.stringify(b));
const tests=[];const test=(name,fn)=>tests.push([name,fn]);
let browser,BASE,down=false;

async function app(o={}){
 const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1,serviceWorkers:o.sw?'allow':'block',colorScheme:o.dark?'dark':'light'});
 const p=await c.newPage();
 /* The sample labs carry fixed December 2026 dates, so the page clock is fixed too. */
 await p.clock.setFixedTime(new Date('2026-12-25T12:00:00Z'));p.setDefaultTimeout(5000);p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
 await p.route(/^https?:\/\//,r=>{const u=new URL(r.request().url());return u.hostname!=='127.0.0.1'||(o.block&&o.block.test(u.pathname))?r.abort():r.continue()});
 if(o.clipMock){
  await p.addInitScript(()=>{
   window.__clip={read:'',writes:[],fail:false};
   const mock={
    readText:async()=>{if(window.__clip.fail)throw new DOMException('Denied','NotAllowedError');return window.__clip.read},
    writeText:async t=>{if(window.__clip.fail)throw new DOMException('Denied','NotAllowedError');window.__clip.writes.push(String(t));window.__clip.read=String(t)}
   };
   Object.defineProperty(navigator,'clipboard',{value:mock,configurable:true});
  });
 }
 await p.goto(BASE+'manifest.webmanifest');
 await p.evaluate(o=>{
  if(!o.fresh)localStorage.setItem('omsCompassAck','1');
  localStorage.setItem('oms_compass_practice_mode',o.mode||'colleague');
  if(o.staff)localStorage.setItem('oms_compass_staff',o.staff);
  if(o.hc)localStorage.setItem('omsCompassContrast','high');
 },{fresh:!!o.fresh,mode:o.mode,staff:o.staff,hc:o.hc});
 await p.goto(BASE+(o.hash||''));
 const waitSel=o.waitFor||(o.fresh?'[data-ack]':o.staff==='sos'?'#em-arrest':o.staff==='1'?'[data-open="calltri"]':'#in-q');
 await p.waitForSelector(waitSel);
 return p;
}
const dlg=p=>p.locator('#scansheet[role="dialog"][aria-modal="true"]');

test('1. Multi-tab desktop EHR stacking ([data-scan-paste-tab] & --- TAB ---), Hybrid OMS-SCAN + ---RAW--- rare-drug recovery, competing-weight conflict handling, and live Domain Coverage Strip (#scan-coverage)',async()=>{
 const p=await app({hash:'#scan',waitFor:'#scansheet',clipMock:true});
 const tab1='OMS-SCAN\nMeds: Eliquis 5 mg BID';
 const tab2='OMS-SCAN\nConditions: severe aortic stenosis, TAVR';
 const tab3='OMS-SCAN\nLabs: INR 2.6, HbA1c 7.8%\nAllergies: Latex';

 await p.evaluate(t=>{window.__clip.read=t},tab1);
 await p.click('[data-scan-paste]');
 await p.waitForSelector('[data-scan-paste-tab]');
 await p.evaluate(t=>{window.__clip.read=t},tab2);
 await p.click('[data-scan-paste-tab]');
 await p.waitForTimeout(80);
 await p.evaluate(t=>{window.__clip.read=t},tab3);
 await p.click('[data-scan-paste-tab]');
 await p.waitForTimeout(80);

 const mt=await p.evaluate(()=>{
  const parsed=document.getElementById('scansheet')._parsed;
  const cov=document.getElementById('scan-coverage');
  const risk=['a','b','c','d','d2','org','sedFit','f','g'];
  return{
   tabCount:parsed.tabCount,
   domains:parsed.domains,
   covTxt:cov?cov.textContent:'MISSING',
   fids:parsed.items.filter(i=>i.kind==='f'&&i.def).map(i=>i.id).sort(),
   labs:parsed.items.filter(i=>i.kind==='lab'&&i.def).map(i=>i.k).sort(),
   badRisk:parsed.items.filter(i=>i.kind==='step'&&risk.includes(i.id)&&i.val===false).map(i=>i.id)
  };
 });
 same(mt.tabCount,3,'expected tabCount === 3 across 3 stacked tabs');
 for(const id of ['allergy','cardiac','doac','ie'])must(mt.fids.includes(id),`missing stacked finding ${id} in ${JSON.stringify(mt.fids)}`);
 for(const lk of ['a1c','inr'])must(mt.labs.includes(lk),`missing stacked lab ${lk} in ${JSON.stringify(mt.labs)}`);
 same(mt.badRisk,[],'no Pre-op risk step may emit val:false');
 must(/3\s+EHR\s+tabs/i.test(mt.covTxt),`#scan-coverage missing 3 EHR tabs label: ${mt.covTxt}`);
 same(mt.domains,{meds:true,pmh:true,vitalsLabs:true,allergies:true,plan:false},'domain coverage mismatch');

 const hyb=await p.evaluate(()=>{
  const raw='OMS-SCAN\nAge/Sex: 68M\nMeds: Eliquis 5 mg BID\n---RAW---\nActive Medications:\n- Evenity 210 mg SC monthly\n- Mestinon 60 mg PO TID\n- Brenzavvy 20 mg PO daily';
  const r=PREOP_SCAN.parse(raw);
  const fItems=r.items.filter(i=>i.kind==='f');
  const doacCount=fItems.filter(i=>i.id==='doac').length;
  const wConflict=PREOP_SCAN.parse('Weight: 78 kg\n\n--- TAB ---\n\nWeight: 84 kg');
  const wts=wConflict.items.filter(i=>i.kind==='wt');
  return{
   source:r.source,
   fids:fItems.map(i=>i.id).sort(),
   doacCount,
   wts:wts.map(i=>({kg:i.kg,def:i.def,conflict:!!i.conflict}))
  };
 });
 same(hyb.source,'ai','hybrid payload must retain source="ai"');
 same(hyb.doacCount,1,'hybrid payload must not duplicate doac');
 for(const id of ['antires','doac','mg','sglt2'])must(hyb.fids.includes(id),`hybrid payload missed rare drug finding ${id} in ${JSON.stringify(hyb.fids)}`);
 same(hyb.wts.length,2,'competing weights across tabs must both appear');
 must(hyb.wts.every(w=>w.def===false&&w.conflict===true),`competing weights must be unselected conflict items: ${JSON.stringify(hyb.wts)}`);

 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('2. Zero-PHI in-memory relative lab recency (inrAge, pltAge, a1cAge) is computed before date scrubbing and preserved across 1-tap Safe Harbor Scrub without leaking calendar dates',async()=>{
 const p=await app({hash:'#scan',waitFor:'#scansheet'});
 const unit=await p.evaluate(()=>{
  const nowMs=Date.UTC(2026,11,25,12,0,0);
  const rec=s=>{
   const r=PREOP_SCAN.parse(s,{nowMs});
   const l=r.items.find(i=>i.kind==='lab');
   return l&&l.recency?{k:l.recency.k,v:l.recency.v,note:l.note}:null;
  };
  return{
   inrTodayDate:rec('INR 2.5 (12/25/2026)'),
   inrTodayWord:rec('INR 2.5 today'),
   inrD3Date:rec('INR 2.5 (12/23/2026)'),
   inrD3Word:rec('INR 2.5 (2 days ago)'),
   inrOld:rec('INR 2.5 (12/10/2026)'),
   pltWk:rec('Platelets 85 k/uL (12/22/2026)'),
   pltOld:rec('Platelets 85 k/uL (12/01/2026)'),
   a1cR3:rec('HbA1c 7.6% (11/15/2026)'),
   a1cOld:rec('HbA1c 7.6% (05/01/2026)')
  };
 });
 for(const [label,got,ek,ev] of [
  ['inrTodayDate',unit.inrTodayDate,'inrAge','d1'],
  ['inrTodayWord',unit.inrTodayWord,'inrAge','d1'],
  ['inrD3Date',unit.inrD3Date,'inrAge','d3'],
  ['inrD3Word',unit.inrD3Word,'inrAge','d3'],
  ['inrOld',unit.inrOld,'inrAge','old'],
  ['pltWk',unit.pltWk,'pltAge','wk'],
  ['pltOld',unit.pltOld,'pltAge','old'],
  ['a1cR3',unit.a1cR3,'a1cAge','r3'],
  ['a1cOld',unit.a1cOld,'a1cAge','old']
 ]){
  must(got&&got.k===ek&&got.v===ev,`${label} mismatch: got ${JSON.stringify(got)}, expected ${ek}=${ev}`);
  must(!/\d{1,2}\/\d{1,2}\/\d{4}/.test(got.note||''),`${label} leaked raw calendar date in note: ${got.note}`);
 }

 const dirty='DOE, JANE | DOB: 04/12/1954\nMeds: warfarin 5 mg daily\nLabs: INR 2.6 (12/24/2026), Platelets 88 k/uL (12/23/2026), HbA1c 7.7% (11/20/2026)';
 await p.fill('#scan-in',dirty);
 must(await dlg(p).locator('#scan-phi').isVisible(),'#scan-phi must show before scrub');
 await dlg(p).locator('[data-scan-strip]').click();
 const scrubbed=await p.inputValue('#scan-in');
 for(const d of ['12/24/2026','12/23/2026','11/20/2026','04/12/1954','DOE, JANE']){
  must(!scrubbed.includes(d),`raw date/PHI survived scrub: ${d}`);
 }
 must(await dlg(p).locator('#scan-phi').isHidden(),'#scan-phi must hide after scrub');
 await p.click('[data-scan-apply]');
 await dlg(p).waitFor({state:'detached',timeout:3000});
 const after=await p.evaluate(()=>({
  inrAge:S.pf.inrAge,pltAge:S.pf.pltAge,a1cAge:S.pf.a1cAge,
  leak:JSON.stringify([S,asmtText(),soapText()])
 }));
 must(['d1','d3'].includes(after.inrAge),`expected inrAge d1/d3 preserved across scrub, got ${after.inrAge}`);
 same(after.pltAge,'wk','pltAge must be preserved across scrub');
 same(after.a1cAge,'r3','a1cAge must be preserved across scrub');
 for(const d of ['12/24/2026','12/23/2026','11/20/2026','04/12/1954','DOE, JANE']){
  must(!after.leak.includes(d),`date/PHI leaked after Apply: ${d}`);
 }
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('3. Deep explicit auto-presets populate ~20 follow-up sub-questions from unambiguous chart facts without ever guessing unstated risks',async()=>{
 const p=await app();
 const r=await p.evaluate(()=>{
  const getP=(txt,fid)=>{const pr=PREOP_SCAN.parse(txt);const it=pr.items.find(i=>i.key==='f:'+fid);return it?it.preset:null};
  const d1=getP('Eliquis 5 mg BID, aspirin 81 mg daily','doac');
  const a1=getP('Eliquis 5 mg BID, aspirin 81 mg daily','antiplatelet');
  const xPm=getP('Xarelto 20 mg PO QPM with dinner','doac');
  const xAm=getP('Xarelto 20 mg PO QAM','doac');
  const pro=PREOP_SCAN.parse('Prolia 60 mg q6mo for osteoporosis, prednisone 10 mg daily');
  const zom=getP('Zometa 4 mg IV q4w for multiple myeloma','antires');
  const bareDen=getP('denosumab','antires');
  const plv=PREOP_SCAN.parse('Plavix 75 mg daily, DES coronary stent placed 2 months ago');
  const rad=getP('s/p 66 Gy IMRT head and neck radiation 2021','rad');
  const icd=getP('CRT-D / ICD, pacing-dependent','cied');
  const pm=getP('pacemaker','cied');
  const vwd=getP('von Willebrand disease','bleeddx');
  const ha=getP('hemophilia A','bleeddx');
  const hb=getP('hemophilia B','bleeddx');
  const hd=getP('ESRD on hemodialysis MWF','renal');
  const pd=getP('peritoneal dialysis','renal');
  const t1=getP('Type 1 diabetes on Lantus and Humalog, recurrent hypoglycemia','dmrx');
  const bb=getP('propranolol 40 mg BID','epix');
  const tca=getP('amitriptyline 25 mg qHS','epix');
  const dmd=getP('Duchenne muscular dystrophy','mh');
  const mhHx=getP('family history of MH','mh');
  const op=getP('oxycodone 10 mg Q6H, OSA on CPAP','cnsdep');
  const bareAsth=PREOP_SCAN.parse('PMH: asthma');
  return{
   d1,a1,xPm,xAm,
   proAr:pro.items.find(i=>i.key==='f:antires')?.preset,
   proSt:pro.items.find(i=>i.key==='f:steroid')?.preset,
   zom,bareDen,
   plvAp:plv.items.find(i=>i.key==='f:antiplatelet')?.preset,
   plvCv:plv.items.find(i=>i.key==='f:cardiac')?.preset,
   rad,icd,pm,vwd,ha,hb,hd,pd,t1,bb,tca,dmd,mhHx,op,
   bareAsthPu:bareAsth.items.find(i=>i.key==='f:pulm')?.preset?.puStatus,
   bareAsthD:PREOP_SCAN.preview(bareAsth,{})?.d
  };
 });
 must(r.d1?.doacAg==='api'&&r.d1?.ap==='y'&&r.a1?.apReg==='asp',`Eliquis+ASA mismatch: ${JSON.stringify([r.d1,r.a1])}`);
 must(r.xPm?.doacAg==='riv'&&r.xPm?.doacTime==='pm'&&r.xAm?.doacTime==='am',`Xarelto timing mismatch: ${JSON.stringify([r.xPm,r.xAm])}`);
 must(r.proAr?.arInd==='osteo'&&r.proAr?.arSteroid==='y'&&r.proSt?.stRisk==='y',`Prolia+prednisone mismatch: ${JSON.stringify([r.proAr,r.proSt])}`);
 same(r.zom?.arInd,'onc','Zometa myeloma must preset arInd=onc');
 same(r.bareDen?.arInd,undefined,'bare denosumab must leave arInd undefined');
 must(r.plvAp?.apReg==='one'&&r.plvAp?.stent==='y'&&r.plvCv?.cvType==='recent'&&r.plvCv?.cvWin==='m13',`Plavix+DES mismatch: ${JSON.stringify([r.plvAp,r.plvCv])}`);
 must(r.rad?.rtWhen==='done'&&r.rad?.rtDose==='y',`radiation preset mismatch: ${JSON.stringify(r.rad)}`);
 must(r.icd?.cdType==='icd'&&r.icd?.cdDep==='y'&&r.pm?.cdType==='pm',`CIED preset mismatch: ${JSON.stringify([r.icd,r.pm])}`);
 must(r.vwd?.bdType==='vwd'&&r.ha?.bdType==='ha'&&r.hb?.bdType==='hb',`bleeddx preset mismatch: ${JSON.stringify([r.vwd,r.ha,r.hb])}`);
 must(r.hd?.dial==='hd'&&r.pd?.dial==='pd',`renal preset mismatch: ${JSON.stringify([r.hd,r.pd])}`);
 must(r.t1?.dmAg==='bb'&&r.t1?.dmT1==='y'&&r.t1?.dmHypo==='y',`dmrx preset mismatch: ${JSON.stringify(r.t1)}`);
 must(r.bb?.epAg==='bb'&&r.tca?.epAg==='tca',`epix preset mismatch: ${JSON.stringify([r.bb,r.tca])}`);
 must(r.dmd?.mhStat==='dmd'&&r.mhHx?.mhStat==='hx',`mh preset mismatch: ${JSON.stringify([r.dmd,r.mhHx])}`);
 must(r.op?.cdAg==='op'&&r.op?.cdResp==='y',`cnsdep preset mismatch: ${JSON.stringify(r.op)}`);
 same(r.bareAsthPu,undefined,'bare asthma must leave puStatus undefined');
 same(r.bareAsthD,'investigate','bare asthma must preview investigate (never proceed)');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('4. In-scanner missing-context quick-chips (#scan-quick-ctx) capture Today’s Procedure & Anesthesia without mutating S before Apply and pre-stage v2 Patient Journey modifiers on Apply',async()=>{
 const p=await app({hash:'#scan',waitFor:'#scansheet'});
 await p.fill('#scan-in','Active Meds: Xarelto 20 mg QPM');
 await p.waitForSelector('#scan-quick-ctx');
 const hasChips=await p.evaluate(()=>({
  proc:['none','low','high','major'].every(v=>!!document.querySelector(`[data-scan-ctx="proc:${v}"]`)),
  anes:['la','sed','ga'].every(v=>!!document.querySelector(`[data-scan-ctx="anes:${v}"]`))
 }));
 same(hasChips,{proc:true,anes:true},'missing proc/anes quick chips must appear');

 await p.click('[data-scan-ctx="proc:high"]');
 await p.click('[data-scan-ctx="anes:sed"]');
 const before=await p.evaluate(()=>({
  pfProc:S.pf.proc,pfAnes:S.pf.anes,
  procOn:document.querySelector('[data-scan-ctx="proc:high"]')?.getAttribute('aria-pressed'),
  anesOn:document.querySelector('[data-scan-ctx="anes:sed"]')?.getAttribute('aria-pressed'),
  pv:document.getElementById('scan-preview')?.textContent||''
 }));
 same(before.pfProc,undefined,'S.pf.proc must not mutate before Apply');
 same(before.pfAnes,undefined,'S.pf.anes must not mutate before Apply');
 same(before.procOn,'true','proc:high chip must be aria-pressed=true');
 same(before.anesOn,'true','anes:sed chip must be aria-pressed=true');
 must(/Preview:/i.test(before.pv),'live preview missing after selecting quick chips');

 await p.click('[data-scan-apply]');
 await dlg(p).waitFor({state:'detached',timeout:3000});
 const after=await p.evaluate(()=>({
  proc:S.pf.proc,anes:S.pf.anes,
  stepE:S.scan?.mods?.preop?.e?.v,
  v2Mods:[...(S.v2?.mods||[])].sort()
 }));
 same(after.proc,'high','applied S.pf.proc mismatch');
 same(after.anes,'sed','applied S.pf.anes mismatch');
 same(after.stepE,true,'selected sed must set preop step e=true');
 must(after.v2Mods.includes('ant')&&after.v2Mods.includes('sed'),`expected S.v2.mods to include ant & sed, got ${JSON.stringify(after.v2Mods)}`);

 await p.evaluate(()=>{newPatient()});
 same(await p.evaluate(()=>S.v2),undefined,'newPatient() must clear pre-staged S.v2');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('5. Multi-Tab & Hybrid Shortcut guide (#scan-shortcut) starts collapsed, covers multi-tab capture, Local Only clipboard, Share Sheet PDF/image, Instant OCR mode, signed AEA1 .shortcut downloads, and 1-tap prompt/link copies',async()=>{
 const p=await app({hash:'#scan',waitFor:'#scansheet',clipMock:true});
 same(await p.evaluate(()=>document.getElementById('scan-shortcut')?.open),false,'#scan-shortcut must start collapsed');
 await p.click('#scan-shortcut summary');
 const info=await p.evaluate(async()=>{
  const txt=document.getElementById('scan-shortcut')?.textContent||'';
  const links=[...document.querySelectorAll('#scan-shortcut a[href$=".shortcut"]')].map(a=>a.getAttribute('href'));
  const hdrs=[];
  for(const href of links){
   const r=await fetch(href);
   const b=new Uint8Array(await r.arrayBuffer());
   hdrs.push({href,status:r.status,magic:String.fromCharCode(...b.slice(0,4)),len:b.length});
  }
  return{txt,links,hdrs,prompt:PREOP_SCAN.SIRI_PROMPT||''};
 });
 for(const re of [
  /Take Photo/i,/Extract Text from Image/i,/Use Model/i,/On-Device/i,/Copy to Clipboard/i,/Open URLs/i,/#scan/i,
  /never saved to Photos|not save to Camera Roll/i,/Local Only/i,/Share Sheet|PDF/i,/multi[- ]?tab|2.?3\s+(?:tabs|screens)/i,/Instant/i
 ]){
  must(re.test(info.txt),`#scan-shortcut missing ${re}`);
 }
 must(info.links.includes('shortcuts/Compass-Scan.shortcut')&&info.links.includes('shortcuts/Compass-Scan-Instant.shortcut'),`missing .shortcut download links: ${JSON.stringify(info.links)}`);
 for(const h of info.hdrs){
  must(h.status===200&&h.magic==='AEA1'&&h.len>1000,`invalid signed shortcut ${JSON.stringify(h)}`);
 }
 await p.evaluate(()=>{window.__clip.writes=[]});
 await p.click('[data-scan-copyprompt]');
 await p.waitForTimeout(80);
 same(await p.evaluate(()=>window.__clip.writes),[info.prompt],'Copy prompt button mismatch');
 await p.evaluate(()=>{window.__clip.writes=[]});
 await p.click('[data-scan-copylink]');
 await p.waitForTimeout(80);
 same(await p.evaluate(()=>window.__clip.writes),[BASE+'#scan'],'Copy #scan link mismatch');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('6. General case (40 seeded 2–3 tab desktop EHR captures with Hybrid AI+OCR, dated labs & multi-category PHI): scrubbing clears all PHI, multi-tab stacking keeps every finding without mutating S before Apply, recency codes never leak dates, zero risk steps emit No, preview never returns proceed, Apply wipes clipboard, Unknown ≠ Proceed, and zero PHI leaks',async()=>{
 const p=await app({clipMock:true});
 const res=await p.evaluate(async()=>{
  if(typeof PREOP_SCAN.extractLabRecency!=='function')return['extractLabRecency missing'];
  let seed=2026122573;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const medPool=[
   ['Eliquis 5 mg PO BID','doac'],['warfarin 5 mg PO daily','warfarin'],['Plavix 75 mg PO daily','antiplatelet'],
   ['Prolia 60 mg SC q6mo for osteoporosis','antires'],['Evenity 210 mg SC monthly','antires'],
   ['Brenzavvy 20 mg PO daily','sglt2'],['Mestinon 60 mg PO TID','mg'],['Ozempic 1 mg SC weekly','glp1']
  ];
  const condPool=[
   ['severe aortic stenosis','cardiac'],['TAVR','ie'],['decompensated cirrhosis','liver'],
   ['COPD on home oxygen','pulm'],['von Willebrand disease','bleeddx']
  ];
  const riskSteps=new Set(['a','b','c','d','d2','org','sedFit','f','g']);
  const errs=[];
  for(let i=0;i<40;i++){
   newPatient();home();
   const tag=String.fromCharCode(65+(i%26))+String.fromCharCode(65+Math.floor(i/26));
   const fn=`ZQXMTAB${tag}`,ln=`LASTTAB${tag}`,doc=`Qxdoc${tag.toLowerCase()}`,mrn=`${9300000+i}`,phone=`(401) 555-${String(4000+i).slice(-4)}`;
   const age=i%4===0?92+(i%8):35+(i%50);
   const expF=new Set();
   const mPair=pick(medPool);
   const mPair2=pick(medPool);expF.add(mPair2[1]);
   const cPair=pick(condPool);expF.add(cPair[1]);
   /* v3.83.0: a drug only the AI wrote, missing from the scanned text beside it, is shown but not selected. */
   const aiOnly=expF.has(mPair[1])?'':mPair[1];
   const tab1=`${ln}, ${fn} | DOB: 04/12/1940 | MRN: ${mrn}\nDr. ${doc} Lee\nPhone: ${phone}\nOMS-SCAN\nAge/Sex: ${age>89?'90+':age}M\nMeds: ${mPair[0]}\n---RAW---\nActive Medications:\n- ${mPair2[0]}`;
   const tab2=`OMS-SCAN\nConditions: ${cPair[0]}\nAllergies: Latex`;expF.add('allergy');
   const tab3=`Labs: INR 2.4 (12/24/2026), Platelets 92 k/uL (12/22/2026), HbA1c 7.9% (11/10/2026)`;

   const sTab1=PREOP_SCAN.stripPhi(tab1);
   if(PREOP_SCAN.detectPhi(sTab1).length){errs.push(`case ${i}: PHI survived stripPhi`);break}
   for(const bad of [fn,ln,mrn,phone,doc,'04/12/1940']){if(sTab1.includes(bad)){errs.push(`case ${i}: leaked ${bad}`);break}}
   if(errs.length)break;

   const before=JSON.stringify(S);
   location.hash='#scan';
   await new Promise(r=>setTimeout(r,20));
   window.__clip.read=tab1;window.__clip.writes=[];
   document.querySelector('[data-scan-paste]').click();
   await new Promise(r=>setTimeout(r,20));
   window.__clip.read=tab2;
   document.querySelector('[data-scan-paste-tab]').click();
   await new Promise(r=>setTimeout(r,20));
   window.__clip.read=tab3;
   document.querySelector('[data-scan-paste-tab]').click();
   await new Promise(r=>setTimeout(r,20));
   if(JSON.stringify(S)!==before){errs.push(`case ${i}: paste mutated S before Apply`);break}
   const parsed=document.getElementById('scansheet')._parsed;
   if(parsed.tabCount!==3){errs.push(`case ${i}: expected tabCount=3, got ${parsed.tabCount}`);break}
   for(const it of parsed.items){if(it.kind==='step'&&it.mod==='preop'&&riskSteps.has(it.id)&&it.val===false){errs.push(`case ${i}: risk step ${it.id} proposed No`);break}}
   const pv=PREOP_SCAN.preview(parsed,{},{});
   if(!pv||pv.d==='proceed'){errs.push(`case ${i}: preview resolved to proceed/null`);break}
   for(const fid of expF){if(!parsed.items.some(it=>it.kind==='f'&&it.id===fid&&it.def===true)){errs.push(`case ${i}: missing finding ${fid}`);break}}
   if(aiOnly&&!parsed.items.some(it=>it.kind==='f'&&it.id===aiOnly&&it.def===false&&/not found in the scanned text/.test(it.note))){errs.push(`case ${i}: AI-only ${aiOnly} not shown unselected`);break}
   const labNotes=parsed.items.filter(it=>it.kind==='lab').map(it=>it.note||'').join(' ');
   if(/12\/24\/2026|12\/22\/2026|11\/10\/2026/.test(labNotes)){errs.push(`case ${i}: raw lab date leaked in note`);break}
   if(errs.length)break;

   document.querySelector('[data-scan-apply]').click();
   await new Promise(r=>setTimeout(r,20));
   if(!window.__clip.writes.includes('')){errs.push(`case ${i}: clipboard not wiped`);break}
   if(walk(M('preop')).out){errs.push(`case ${i}: preop auto-finalized`);break}
   const m=asmtModel();
   if(!m.od||!DISP[m.od]){errs.push(`case ${i}: invalid disposition`);break}
   const q=S.asmt.map(id=>fQs(FX[id]).find(x=>!x.optional)).find(Boolean);
   if(q){S.pf[q.k]='u';if(asmtModel().od==='proceed'){errs.push(`case ${i}: Unknown resolved to proceed on ${q.k}`);break}}
   const leak=JSON.stringify([S,asmtText(),soapText(),Object.entries(localStorage),Object.entries(sessionStorage),document.cookie,location.href]);
   if(leak.includes(fn)||leak.includes(ln)||leak.includes(mrn)||leak.includes(phone)||leak.includes('12/24/2026')||leak.includes('11/10/2026')){errs.push(`case ${i}: PHI/date leaked after Apply`);break}
  }
  return errs;
 });
 same(res,[],'40 seeded multi-tab Hybrid EHR captures');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('7. Offline #scan multi-tab stacking, coverage strip, quick context chips, lab recency & Safe Harbor scrubbing, plus mobile layout and WCAG AA/AAA contrast at 320 px and 390 px across light, dark and high-contrast themes',async()=>{
 const p=await app({sw:true,clipMock:true});
 await p.evaluate(()=>navigator.serviceWorker.ready.then(r=>new Promise(k=>{const t=setInterval(()=>{if(r.active&&r.active.state==='activated'){clearInterval(t);k()}},50)})));
 down=true;
 try{
  const q=await p.context().newPage();
  q.setDefaultTimeout(5000);q.errs=[];q.on('pageerror',e=>q.errs.push(e.message));
  await q.goto(BASE+'#scan');
  await dlg(q).waitFor({timeout:5000});
  await q.fill('#scan-in','OMS-SCAN\nMeds: Eliquis 5 mg BID\n\n--- TAB ---\n\nLabs: INR 2.4 (12/24/2026)');
  await q.waitForSelector('#scan-coverage');
  await q.waitForSelector('#scan-quick-ctx');
  must(await dlg(q).locator('[data-scank="f:doac"]').count()===1&&await dlg(q).locator('[data-scank="lab:inr"]').count()===1,'offline multi-tab scan failed');
  must(!q.errs.length,q.errs[0]);
 }finally{down=false}
 await p.context().close();

 const sample='OMS-SCAN\nMeds: Xarelto 20 mg QPM\n\n--- TAB ---\n\nConditions: severe aortic stenosis, TAVR\nLabs: INR 2.5 (12/24/2026)';
 for(const o of [{},{dark:true},{hc:true},{hc:true,dark:true}]){
  const pg=await app({...o,hash:'#scan',waitFor:'#scansheet'}),k=JSON.stringify(o),minCR=o.hc?7:4.5;
  await pg.fill('#scan-in',sample);
  await pg.waitForSelector('#scan-coverage');
  await pg.waitForSelector('#scan-quick-ctx');
  await pg.click('#scan-shortcut summary');
  for(const w of [320,390]){
   await pg.setViewportSize({width:w,height:740});
   const bad=await pg.evaluate(([w,minCR])=>{
    const root=document.getElementById('scansheet');if(!root)return['missing #scansheet'];
    const cv=document.createElement('canvas').getContext('2d');
    const rgb=c=>{cv.fillStyle='#000';cv.fillStyle=c;cv.fillRect(0,0,1,1);return[...cv.getImageData(0,0,1,1).data].slice(0,3)};
    const lum=c=>{const[a,b,d]=rgb(c).map(v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*a+.7152*b+.0722*d};
    const cr=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
    const bgOf=n=>{for(;n;n=n.parentElement){const b=getComputedStyle(n).backgroundColor;if(b&&!/^rgba\(.*, 0\)$|transparent/.test(b))return b}return'#fff'};
    const errs=[];
    if(document.documentElement.scrollWidth>w)errs.push('page scrolls sideways');
    for(const n of [root,...root.querySelectorAll('*')]){
     if(!n.getClientRects().length)continue;
     if(n.scrollWidth>n.clientWidth+1&&n.clientWidth&&getComputedStyle(n).display!=='inline'&&!/(auto|scroll)/.test(getComputedStyle(n).overflowX))errs.push('overflow '+n.tagName+'.'+n.className);
    }
    for(const b of root.querySelectorAll('button')){
     if(!b.getClientRects().length)continue;
     const rc=b.getBoundingClientRect();
     if(rc.height<44||rc.width<44)errs.push(`target ${Math.round(rc.width)}x${Math.round(rc.height)} ${b.textContent.trim().slice(0,20)}`);
    }
    for(const n of root.querySelectorAll('h2,h3,h4,p,label,button,li,b,span,summary,code,textarea,a')){
     if(!n.getClientRects().length)continue;
     const hasText=n.tagName==='TEXTAREA'||[...n.childNodes].some(c=>c.nodeType===3&&c.textContent.trim());
     if(!hasText)continue;
     const q=cr(getComputedStyle(n).color,bgOf(n));
     if(q<minCR)errs.push(`contrast ${q.toFixed(2)}<${minCR} ${n.tagName} "${(n.textContent||n.id).trim().slice(0,20)}"`);
    }
    return errs;
   },[w,minCR]);
   must(!bad.length,`${k} ${w}px: ${[...new Set(bad)].slice(0,5).join('; ')}`);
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
 console.log(`\nAcceptance (multitab-deep-scan): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==7?1:0);
})();
