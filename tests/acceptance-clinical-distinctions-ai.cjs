/* OMS Compass acceptance checks: clinical category distinctions across decision trees/findings/scanner + bottom-of-screen AI validation handoff (v3.75.0).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-clinical-distinctions-ai.cjs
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

test('1. Lung cancer + immunosuppressant/chemo/immunotherapy/TKI never assumes solid organ transplant or jaw ORN',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const runCase=txt=>{
   newPatient();
   const pr=PREOP_SCAN.parse(txt);
   PREOP_SCAN.apply(pr);
   const tx=pr.items.find(i=>i.key==='f:tx');
   return{
    fids:pr.items.filter(i=>i.kind==='f'&&i.def).map(i=>i.id).sort(),
    steps:pr.items.filter(i=>i.kind==='step'&&i.mod==='preop'&&i.def).map(i=>i.id+':'+i.val).sort(),
    txPreset:tx?tx.preset:null,
    asmt:asmtText(),
    txPlan:FX.tx?fPlan(FX.tx):null
   };
  };
  const c1=runCase('68M, stage IIIB NSCLC lung cancer, on carboplatin, pemetrexed, pembrolizumab (Keytruda), immunosuppressed');
  const c2=runCase('70M, lung cancer on osimertinib (tyrosine kinase inhibitor), s/p chest radiation 60 Gy');
  const c3=runCase('62F, lung cancer on immunosuppressant chemo');
  const bare=runCase('PMH: immunosuppressed');
  const shared=['mycophenolate 500 mg BID','azathioprine 50 mg daily','rituximab infusion'].map(t=>{
   newPatient();
   const pr=PREOP_SCAN.parse(t);
   const tx=pr.items.find(i=>i.key==='f:tx');
   return{t,hasTx:!!tx,txType:tx?.preset?.txType,d:tx?(PREOP_SCAN.apply(pr),fPlan(FX.tx).d):null};
  });
  return{c1,c2,c3,bare,shared};
 });
 const errs=[];
 // Case 1: NSCLC + carboplatin/pemetrexed/pembrolizumab
 if(!res.c1.fids.includes('tx'))errs.push('c1 missing f:tx');
 if(res.c1.fids.includes('rad'))errs.push('c1 falsely added f:rad');
 if(res.c1.steps.includes('d:true'))errs.push('c1 falsely flagged step:preop:d');
 if(!res.c1.steps.includes('org:true'))errs.push('c1 missing step:preop:org');
 if(res.c1.txPreset?.txType!=='onc'||res.c1.txPreset?.txOncTx!=='y')errs.push('c1 bad txPreset: '+JSON.stringify(res.c1.txPreset));
 if(!/oncolog/i.test(res.c1.asmt)||!/\bCBC\b|neutrophil|ANC/i.test(res.c1.asmt)||!/platelet/i.test(res.c1.asmt))errs.push('c1 asmtText missing oncology/CBC/ANC/platelet guidance');
 if(/Solid organ transplant|transplant team|\brejection\b|osteoradionecrosis/i.test(res.c1.asmt))errs.push('c1 asmtText leaked transplant/ORN wording');
 // Case 2: Lung cancer + osimertinib TKI + chest radiation 60 Gy
 if(!res.c2.fids.includes('tx'))errs.push('c2 missing f:tx');
 if(res.c2.fids.includes('antires'))errs.push('c2 falsely mapped osimertinib TKI to f:antires');
 if(res.c2.fids.includes('rad'))errs.push('c2 falsely mapped chest radiation to f:rad');
 if(res.c2.steps.includes('d:true'))errs.push('c2 falsely flagged step:preop:d');
 if(res.c2.txPreset?.txType!=='onc')errs.push('c2 bad txPreset: '+JSON.stringify(res.c2.txPreset));
 if(/Solid organ transplant|transplant team|\brejection\b|osteoradionecrosis/i.test(res.c2.asmt))errs.push('c2 asmtText leaked transplant/ORN wording');
 // Case 3: lung cancer on immunosuppressant chemo
 if(!res.c3.fids.includes('tx')||res.c3.txPreset?.txType!=='onc')errs.push('c3 bad txPreset: '+JSON.stringify(res.c3.txPreset));
 if(res.c3.fids.includes('rad'))errs.push('c3 falsely added f:rad');
 if(/Solid organ transplant|transplant team|\brejection\b|osteoradionecrosis/i.test(res.c3.asmt))errs.push('c3 asmtText leaked transplant/ORN wording');
 // Bare immunosuppressed + shared agents must stay unset (never assume transplant)
 if(res.bare.txPreset?.txType!==undefined)errs.push('bare immunosuppressed assumed txType='+res.bare.txPreset.txType);
 if(res.bare.txPlan?.d!=='investigate'||!res.bare.txPlan?.prov)errs.push('bare immunosuppressed must investigate/provisional: '+JSON.stringify(res.bare.txPlan));
 for(const s of res.shared){
  if(!s.hasTx)errs.push(`${s.t}: missing f:tx`);
  if(s.txType!==undefined)errs.push(`${s.t}: assumed txType=${s.txType}`);
  if(s.d!=='investigate')errs.push(`${s.t}: expected investigate, got ${s.d}`);
 }
 same(errs,[],'lung cancer / immunosuppressant distinctions');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('2. Three-way tx distinction + rad, antires, onc, and preop decision-tree distinctions (preserving FIND.length === 36 and feature-baseline.json)',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const errs=[];
  if(FIND.length!==36)errs.push(`FIND.length=${FIND.length}, expected 36`);
  const evalF=(ids,pf)=>{newPatient();S.asmt=ids;S.pf={...pf};const m=asmtModel();return{m,p:fPlan(FX[ids[0]]),txt:asmtText()}};

  // tx: sot
  const sotOk=evalF(['tx'],{txType:'sot',txRecent:'n',txSteroid:'n'});
  if(sotOk.p.d!=='modify'||!/transplant team/i.test(sotOk.p.act)||!/tacrolimus|cyclosporine|NSAID/i.test(sotOk.p.steps.join(' ')))errs.push('tx sot stable mismatch: '+JSON.stringify(sotOk.p));
  const sotRec=evalF(['tx'],{txType:'sot',txRecent:'y',txSteroid:'n'});
  if(sotRec.p.d!=='defer')errs.push('tx sot recent must defer');
  const sotLegacy=evalF(['tx'],{txRecent:'y',txSteroid:'n'});
  if(sotLegacy.p.d!=='defer')errs.push('tx legacy {txRecent:y} must defer');
  const bupeSot=evalF(['bupe','tx'],{age:'60',proc:'low',txType:'sot',txRecent:'n',txSteroid:'n'});
  if(!bupeSot.m.suppressed.some(x=>/ibuprofen/i.test(x.text)))errs.push('bupe+tx(sot) must suppress ibuprofen');
  const bupeUnset=evalF(['bupe','tx'],{age:'60',proc:'low'});
  if(!bupeUnset.m.suppressed.some(x=>/ibuprofen/i.test(x.text)))errs.push('bupe+tx(unset) must suppress ibuprofen');

  // tx: onc
  const oncAct=evalF(['tx'],{txType:'onc',txOncTx:'y',txSteroid:'n'});
  if(oncAct.p.d!=='defer'||!/oncolog/i.test(oncAct.p.act)||!/ANC|neutrophil|platelet|CBC/i.test(oncAct.p.act+' '+oncAct.p.steps.join(' ')))errs.push('tx onc active mismatch: '+JSON.stringify(oncAct.p));
  const oncQuiet=evalF(['tx'],{txType:'onc',txOncTx:'n',txSteroid:'n'});
  if(oncQuiet.p.d!=='modify'||!/oncolog/i.test(oncQuiet.p.act)||!/irAE|immune-related|steroid/i.test(oncQuiet.p.steps.join(' ')))errs.push('tx onc non-cytotoxic mismatch: '+JSON.stringify(oncQuiet.p));
  const bupeOnc=evalF(['bupe','tx'],{age:'60',proc:'low',txType:'onc',txOncTx:'n',txSteroid:'n'});
  if(bupeOnc.m.suppressed.some(x=>/transplant/i.test(x.reason)))errs.push('bupe+tx(onc) cited transplant for NSAID suppression');

  // tx: imid (Humira, Enbrel, Skyrizi, Dupixent)
  const imid=evalF(['tx'],{txType:'imid',txSteroid:'n'});
  if(imid.p.d!=='modify'||!/rheumat|prescriber/i.test(imid.p.act+' '+imid.p.steps.join(' '))||/transplant team|organ transplant|rejection/i.test(imid.p.act+' '+imid.p.steps.join(' ')))errs.push('tx imid mismatch: '+JSON.stringify(imid.p));
  const bupeImid=evalF(['bupe','tx'],{age:'60',proc:'low',txType:'imid',txSteroid:'n'});
  if(bupeImid.m.suppressed.some(x=>/ibuprofen/i.test(x.text)))errs.push('bupe+tx(imid) falsely suppressed ibuprofen as transplant');
  for(const drug of ['Humira','Enbrel','Skyrizi','Dupixent']){
   const pr=PREOP_SCAN.parse('Active Meds: '+drug);
   const it=pr.items.find(i=>i.key==='f:tx');
   if(!it||it.preset?.txType!=='imid')errs.push(`${drug} did not preset txType=imid: ${JSON.stringify(it?.preset)}`);
  }

  // tx: oth
  const oth=evalF(['tx'],{txType:'oth',txSteroid:'n'});
  if(oth.p.d!=='investigate'||!/hematolog|immunolog|ID|infectious/i.test(oth.p.act+' '+oth.p.steps.join(' '))||!/CD4|CBC/i.test(oth.p.act+' '+oth.p.steps.join(' ')))errs.push('tx oth mismatch: '+JSON.stringify(oth.p));

  // rad: rtWhen='none' & RULES gating
  const radChemo=evalF(['rad'],{rtWhen:'none',rtChemo:'y'});
  if(radChemo.p.d!=='defer'||/radiation oncology|ORN|osteoradionecrosis/i.test(radChemo.p.act+' '+radChemo.p.steps.join(' ')))errs.push('rad none+chemo mismatch: '+JSON.stringify(radChemo.p));
  const radNone=evalF(['rad'],{rtWhen:'none',rtChemo:'n'});
  if(radNone.p.d!=='proceed'||/ORN|osteoradionecrosis/i.test(radNone.p.act+' '+radNone.p.steps.join(' ')))errs.push('rad none+no chemo mismatch: '+JSON.stringify(radNone.p));
  newPatient();S.asmt=['antires','rad'];S.pf={rtWhen:'none',rtChemo:'y'};S.ans.preop={d:false};
  const radRules=asmtModel().conf.map(c=>c.t).join(' ');
  if(/irradiated field|ORN/i.test(radRules))errs.push('RULES fired jaw-radiation conflict when rtWhen=none: '+radRules);
  if(!/Bone-risk treatment/i.test(radRules))errs.push('RULES dropped antires Bone-risk conflict when antires present: '+radRules);
  newPatient();S.asmt=['rad'];S.pf={rtWhen:'none',rtChemo:'y'};S.ans.preop={d:false};
  const radOnlyRules=asmtModel().conf.map(c=>c.t).join(' ');
  if(/irradiated field|ORN|Bone-risk treatment/i.test(radOnlyRules))errs.push('RULES fired Bone-risk/ORN conflict for rad-only rtWhen=none: '+radOnlyRules);

  // Distant-site radiation & prior chemo
  for(const t of ['chest radiation 60 Gy','breast radiation','pelvic XRT','prostate radiation']){
   const pr=PREOP_SCAN.parse('PMH: '+t);
   if(pr.items.some(i=>i.key==='f:rad'||(i.key==='step:preop:d'&&i.val===true)))errs.push(`distant radiation falsely flagged rad/step d: ${t}`);
  }
  const priorChemo=PREOP_SCAN.parse('PMH: Prior chemotherapy 2021');
  const pcRad=priorChemo.items.find(i=>i.key==='f:rad');
  if(pcRad?.preset?.rtWhen==='done')errs.push('Prior chemotherapy 2021 falsely preset rtWhen=done');

  // antires & preop.d: VEGF only, bare everolimus unset, no blanket TKIs
  for(const v of ['bevacizumab','sunitinib','cabozantinib']){
   const pr=PREOP_SCAN.parse('Active Meds: '+v);
   if(!pr.items.some(i=>i.key==='f:antires')||!pr.items.some(i=>i.key==='step:preop:d'&&i.val===true))errs.push(`VEGF agent ${v} missing antires/step d`);
  }
  for(const tki of ['osimertinib','alectinib','erlotinib','imatinib','tyrosine kinase inhibitor']){
   const pr=PREOP_SCAN.parse('Active Meds: '+tki);
   if(pr.items.some(i=>i.key==='f:antires'||(i.key==='step:preop:d'&&i.val===true)))errs.push(`non-antiangiogenic TKI ${tki} falsely flagged antires/step d`);
  }
  const evBare=PREOP_SCAN.parse('Active Meds: everolimus');
  const evIt=evBare.items.find(i=>i.key==='f:antires');
  if(evIt?.preset?.arInd!==undefined)errs.push('bare everolimus must leave arInd undefined, got '+evIt.preset.arInd);
  const preopDH=M('preop').nodes.d.h.join(' ');
  if(/\bTKIs\b/.test(preopDH)||!/VEGF|antiangiogenic/i.test(preopDH))errs.push('preop.d help text still says blanket TKIs: '+preopDH);

  return errs;
 });
 same(res,[],'tx / rad / antires / onc / preop distinctions');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('3. Eliminated false-positive conflations across anemia, pulm, cardiac, ie, steroid, liver, bleeddx, allergy, scd, substance, preg, and seizure',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const errs=[];
  const P=t=>PREOP_SCAN.parse(t);
  const f= (pr,id)=>pr.items.find(i=>i.key==='f:'+id);
  const st=(pr,id)=>pr.items.some(i=>i.key==='step:preop:'+id&&i.val===true);

  // anemia
  const a1=P('mild anemia, Hgb 12.8 g/dL');
  if(!f(a1,'anemia')||f(a1,'anemia')?.preset?.anSev==='y'||st(a1,'a'))errs.push('mild anemia Hgb 12.8 wrongly escalated: '+JSON.stringify(a1.items));
  const a2=P('CLL, ANC 2400 /uL');
  if(f(a2,'anemia')?.preset?.anAnc==='y')errs.push('CLL ANC 2400 wrongly preset anAnc=y');
  const a3=P('history of leukemia in remission 2015');
  if(st(a3,'a'))errs.push('leukemia in remission 2015 wrongly triggered step a');

  // pulm
  const pu1=P('PMH: asthma, SpO2 98% RA');
  if(!f(pu1,'pulm')||f(pu1,'pulm')?.preset?.puStatus==='acute'||st(pu1,'a'))errs.push('asthma SpO2 98% wrongly escalated to acute/step a');
  for(const t of ['history of pneumonia 2019','COVID-19 2021']){
   const pr=P('PMH: '+t);
   if(f(pr,'pulm')?.preset?.puStatus==='acute'||st(pr,'a'))errs.push(`${t} wrongly escalated to acute/step a`);
  }

  // cardiac & antiplatelet non-coronary stents + AFib without RVR
  for(const s of ['ureteral stent','biliary stent','carotid stent']){
   const pr=P(`PMH: ${s}, Active Meds: aspirin 81 mg daily`);
   if(f(pr,'cardiac'))errs.push(`${s} wrongly triggered f:cardiac`);
   if(f(pr,'antiplatelet')?.preset?.stent==='y')errs.push(`${s} wrongly set antiplatelet.stent=y`);
  }
  const af=P('PMH: AFib without RVR');
  if(f(af,'cardiac')?.preset?.cvType==='unstable')errs.push('AFib without RVR wrongly preset unstable');

  // ie
  const ie1=P('PMH: TKA, denies prior endocarditis');
  if(f(ie1,'ie')?.preset?.ieHi==='y')errs.push('TKA + denies prior endocarditis wrongly preset ieHi=y');

  // steroid
  for(const s of ['hydrocortisone 1% cream PRN','dexamethasone eye drops','Medrol Dosepak 6-day taper','dexamethasone 4 mg on chemo days']){
   const pr=P('Active Meds: '+s);
   if(f(pr,'steroid')?.preset?.stRisk==='y')errs.push(`${s} wrongly preset stRisk=y`);
  }
  const stReal=P('Active Meds: prednisone 10 mg daily');
  if(f(stReal,'steroid')?.preset?.stRisk!=='y')errs.push('prednisone 10 mg daily must preset stRisk=y');

  // liver
  newPatient();S.asmt=['liver'];S.pf={lvDec:'n',lvAct:'n'};
  const lvP=fPlan(FX.liver);
  if(/ASA III|cirrhosis.*avoid|max 2 g/i.test(lvP.act))errs.push('liver lvDec=n,lvAct=n gave cirrhosis/ASA III action: '+lvP.act);
  newPatient();S.asmt=['bupe','liver'];S.pf={age:'55',lvDec:'n',lvAct:'n'};
  if(asmtModel().suppressed.some(x=>/ibuprofen/i.test(x.text)))errs.push('bupe+liver(non-cirrhotic) falsely suppressed ibuprofen');
  for(const t of ['Hep B vaccine','HBV immune']){
   if(f(P('PMH: '+t),'liver'))errs.push(`${t} falsely flagged f:liver`);
  }

  // bleeddx
  for(const t of ['clotting disorder','coagulopathy']){
   if(f(P('PMH: '+t),'bleeddx'))errs.push(`${t} falsely mapped to inherited hemophilia f:bleeddx`);
  }
  newPatient();S.asmt=['bleeddx'];S.pf={bdType:'oth',proc:'low'};
  const bdOth=fPlan(FX.bleeddx);
  if(/hemophilia treatment center/i.test(bdOth.act)||!/hematolog/i.test(bdOth.act))errs.push('bleeddx oth must refer to hematology, not HTC: '+bdOth.act);

  // allergy
  for(const t of ['Active Medications: Peridex 0.12% BID','Plan: ext with Septocaine and Marcaine','latex-free gloves']){
   if(f(P(t),'allergy'))errs.push(`${t} falsely flagged f:allergy`);
  }
  const algReal=P('Allergies: Latex, Chlorhexidine');
  if(!f(algReal,'allergy'))errs.push('Allergies: Latex, Chlorhexidine missed f:allergy');

  // scd, substance, preg, seizure
  const pv=P('PMH: polycythemia vera on hydroxyurea');
  if(f(pv,'scd'))errs.push('PV on hydroxyurea falsely flagged f:scd');
  if(!f(pv,'anemia'))errs.push('PV on hydroxyurea missing f:anemia CBC check');
  const mg=P('PMH: myasthenia gravis with slurred speech');
  if(f(mg,'substance'))errs.push('MG with slurred speech falsely flagged f:substance');
  for(const t of ['expecting extraction','gravida 2 para 2']){
   if(f(P(t),'preg'))errs.push(`${t} falsely flagged f:preg`);
  }
  newPatient();S.asmt=['seizure'];S.pf={szCtrl:'none'};
  const szP=fPlan(FX.seizure);
  if(szP.d!=='modify'||!/non-epilepsy|mood|migraine|neuralgia/i.test(szP.act))errs.push('seizure szCtrl=none mismatch: '+JSON.stringify(szP));

  return errs;
 });
 same(res,[],'audited conflations');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('4. Bottom-of-screen AI validation handoff (Claude, ChatGPT, native Share Sheet to installed AI apps) with zero-PHI URLs, structured-only scan context, and #askq PHI scrubber',async()=>{
 const p=await app({mode:'colleague',mocks:true});

 // Home has bottom button
 const homeBtn=await p.evaluate(()=>{
  const bs=[...document.querySelectorAll('#app [data-ask="home"]')];
  return{n:bs.length,txt:bs[0]?.textContent||''};
 });
 must(homeBtn.n===1,'Home missing [data-ask="home"]');

 // Assessment has bottom button and sends full asmtText()
 await p.evaluate(()=>{newPatient();S.asmt=['tx'];S.pf={age:'68',txType:'onc',txOncTx:'y',txSteroid:'n'};S.wt=75;asmtView()});
 must(await p.locator('#arest [data-ask="asmt"]').count()===1,'Assessment missing bottom [data-ask="asmt"]');
 await p.click('#arest [data-ask="asmt"]');
 await p.waitForSelector('#asksheet:not([hidden])');
 const asmtCheck=await p.evaluate(()=>{
  const links=[...document.querySelectorAll('#asksheet [data-ask-go]')].map(a=>a.getAttribute('href'));
  const z=+getComputedStyle(document.getElementById('asksheet')).zIndex;
  return{links,z,prev:document.getElementById('askprev').value,hasShare:!!document.querySelector('#asksheet [data-ask-share]')};
 });
 same(asmtCheck.links,['https://claude.ai/new','https://chatgpt.com/'],'#asksheet links must stay exact zero-PHI Universal Links');
 must(asmtCheck.links.every(h=>!/[?#]/.test(h)),'AI handoff URLs must carry zero query or hash params');
 must(asmtCheck.z>96,'#asksheet z-index must exceed #scansheet (96): '+asmtCheck.z);
 must(asmtCheck.hasShare,'#asksheet missing [data-ask-share]');
 must(/Patient assessment/.test(asmtCheck.prev)&&/age 68, weight 75 kg/.test(asmtCheck.prev)&&/oncolog/i.test(asmtCheck.prev),'Assessment AI prompt missing context');

 // Share Sheet invocation + clipboard fallback
 await p.click('#asksheet [data-ask-share]');
 await p.waitForTimeout(50);
 const sh=await p.evaluate(()=>({len:window.__shares.length,txt:window.__shares[0]?.text||'',prev:document.getElementById('askprev').value}));
 must(sh.len===1&&sh.txt===sh.prev,'navigator.share must send exact previewed prompt');
 await p.evaluate(()=>{window.__shareMode='missing';window.__clip.writes=[]});
 await p.click('#asksheet [data-ask-share]');
 await p.waitForTimeout(50);
 const fb=await p.evaluate(()=>({writes:[...window.__clip.writes],st:document.getElementById('askst')?.textContent||''}));
 must(fb.writes.length===1&&/copied/i.test(fb.st),'share fallback must copy prompt to clipboard');

 // Live PHI detection and 1-tap scrub in #askq
 await p.fill('#askq','Verify MRN 1234567 DOB 04/12/1958 NSCLC chemo');
 const phiOn=await p.evaluate(()=>({hid:document.getElementById('ask-phi')?.hidden,txt:document.getElementById('ask-phi')?.textContent||''}));
 must(phiOn.hid===false&&/MRN|DOB/i.test(phiOn.txt),'#ask-phi must appear when identifiers entered in #askq');
 await p.click('[data-ask-scrub]');
 const phiOff=await p.evaluate(()=>({hid:document.getElementById('ask-phi')?.hidden,q:document.getElementById('askq').value,prev:document.getElementById('askprev').value}));
 must(phiOff.hid===true&&!/1234567|04\/12\/1958/.test(phiOff.q)&&!/1234567|04\/12\/1958/.test(phiOff.prev),'[data-ask-scrub] must remove identifiers from #askq and preview');
 await p.click('[data-ask-close]');

 // Module bottom bar button (.fx-ai) keeps .plan clean and .fx-chip[data-ask] === 0
 await p.evaluate(()=>{newPatient();S.asmt=['tx'];S.pf={age:'68',txType:'onc',txOncTx:'y',txSteroid:'n'};open('preop')});
 const modCheck=await p.evaluate(()=>({
  fxAi:document.querySelectorAll('#fxsheet .fx-ai[data-ask]').length,
  chipAsk:document.querySelectorAll('.fx-chip[data-ask]').length,
  toolsAsk:document.querySelectorAll('#fxbody .fx-tools [data-ask]').length,
  planAsk:document.querySelectorAll('.plan [data-ask]').length
 }));
 same(modCheck,{fxAi:1,chipAsk:0,toolsAsk:1,planAsk:0},'Module AI button placement invariant');
 await p.click('#fxsheet .fx-ai[data-ask]');
 await p.waitForSelector('#asksheet:not([hidden])');
 must(/Active assessment summary:/i.test(await p.inputValue('#askprev')),'Module AI prompt must append active assessment summary');
 await p.click('[data-ask-close]');

 // Scan sheet: hidden when empty, visible when parsed, NEVER leaks raw #scan-in text, Escape closes only #asksheet
 await p.evaluate(()=>{scanOpen(null,{fromLink:true})});
 await p.waitForSelector('#scansheet');
 const scanEmpty=await p.evaluate(()=>({
  askN:document.querySelectorAll('#scansheet [data-ask]').length,
  cBox:document.querySelectorAll('#scan-claude').length,
  cOpen:document.querySelectorAll('[data-scan-claude-open]').length,
  cCopy:document.querySelectorAll('[data-scan-claude-copy]').length
 }));
 same(scanEmpty,{askN:0,cBox:0,cOpen:0,cCopy:0},'Empty #scansheet must have zero AI/Claude controls');
 await p.fill('#scan-in','Patient Name: ZqxSecretName\nMRN: 8877665\nPMH: lung cancer on pembrolizumab, carboplatin\nUnrec: mysterydrugxyz');
 await p.waitForSelector('#scan-results [data-ask="scan"]');
 await p.click('#scan-results [data-ask="scan"]');
 await p.waitForSelector('#asksheet:not([hidden])');
 const scanPrev=await p.inputValue('#askprev');
 must(/Immunosuppression|pembrolizumab|carboplatin|mysterydrugxyz/i.test(scanPrev),'Scan AI prompt missing structured items');
 must(!/ZqxSecretName|8877665/.test(scanPrev),'Scan AI prompt leaked raw PHI from #scan-in!');
 await p.keyboard.press('Escape');
 await p.waitForTimeout(40);
 const escState=await p.evaluate(()=>({askHid:document.getElementById('asksheet')?.hidden,scanOpen:!!document.getElementById('scansheet')}));
 same(escState,{askHid:true,scanOpen:true},'Escape must close #asksheet without closing #scansheet');
 await p.click('[data-scan-close]');

 // SOS and Staff views must never show [data-ask]
 await p.evaluate(()=>{view('emergency')});
 same(await p.locator('[data-ask]').count(),0,'SOS must have zero [data-ask] buttons');
 await p.evaluate(()=>{setStaff('1');home()});
 same(await p.locator('[data-ask]').count(),0,'Staff view must have zero [data-ask] buttons');

 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('5. General case (60 seeded random multi-domain synthetic charts) preserves transplant/oncology/radiation/allergy/acute distinctions, risk-step safety, and zero PHI leaks',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  let seed=2026122505;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const cohorts=[
   {name:'onc-lung',txt:'NSCLC lung cancer, on carboplatin, pemetrexed, pembrolizumab',expectTx:'onc',forbidRad:true,forbidSotText:true},
   {name:'onc-tki',txt:'lung cancer on osimertinib, s/p chest radiation 60 Gy',expectTx:'onc',forbidRad:true,forbidAntires:true,forbidSotText:true},
   {name:'imid',txt:'rheumatoid arthritis on Humira 40 mg q2w',expectTx:'imid',forbidRad:true,forbidSotText:true},
   {name:'sot',txt:'renal transplant recipient on tacrolimus 3 mg BID',expectTx:'sot',forbidRad:true,forbidSotText:false}
  ];
  const traps=[
   'PMH: ureteral stent','Active Medications: Peridex 0.12% BID','Vitals: SpO2 98% RA','Labs: Hgb 12.6 g/dL',
   'PMH: history of pneumonia 2019','Active Meds: hydrocortisone 1% cream PRN','Plan: expecting follow-up','PMH: Hep B vaccine'
  ];
  const risk=new Set(['a','b','c','d','d2','org','sedFit','f','g']);
  const errs=[];
  for(let i=0;i<60;i++){
   newPatient();
   const c=pick(cohorts),phi=`ZqxCase${i}Name`,mrn=`7700${String(i).padStart(3,'0')}`;
   const pickedTraps=[pick(traps),pick(traps)];
   const acute=rnd()<0.3?'Vitals: SpO2 88%':'';
   const raw=[`Patient Name: ${phi}`,`MRN: ${mrn}`,c.txt,...pickedTraps,acute,'Plan: 2 simple extractions'].filter(Boolean).join('\n');
   const pr=PREOP_SCAN.parse(raw);
   const tx=pr.items.find(x=>x.key==='f:tx');
   if(!tx||tx.preset?.txType!==c.expectTx){errs.push(`case ${i} (${c.name}): txType=${tx?.preset?.txType}, expected ${c.expectTx}`);break}
   if(c.forbidRad&&pr.items.some(x=>x.key==='f:rad'||(x.key==='step:preop:d'&&x.val===true))){errs.push(`case ${i} (${c.name}): false rad/step d`);break}
   if(c.forbidAntires&&pr.items.some(x=>x.key==='f:antires')){errs.push(`case ${i} (${c.name}): false antires`);break}
   if(pr.items.some(x=>x.key==='f:cardiac')){errs.push(`case ${i}: ureteral stent trap triggered cardiac`);break}
   if(pr.items.some(x=>x.key==='f:allergy')){errs.push(`case ${i}: Peridex trap triggered allergy`);break}
   if(pr.items.some(x=>x.key==='f:preg')){errs.push(`case ${i}: expecting follow-up trap triggered preg`);break}
   if(pr.items.some(x=>x.key==='f:liver')){errs.push(`case ${i}: Hep B vaccine trap triggered liver`);break}
   if(pr.items.some(x=>x.kind==='step'&&risk.has(x.id)&&x.val===false)){errs.push(`case ${i}: risk step emitted No`);break}
   if(acute&&!pr.items.some(x=>x.key==='step:preop:a'&&x.val===true)){errs.push(`case ${i}: missed acute SpO2 88%`);break}
   if(!acute&&pr.items.some(x=>x.key==='step:preop:a'&&x.val===true)){errs.push(`case ${i}: false step a on benign traps`);break}
   PREOP_SCAN.apply(pr);
   if(walk(M('preop')).out){errs.push(`case ${i}: preop auto-finalized`);break}
   const out=asmtText();
   if(c.forbidSotText&&/Solid organ transplant|transplant team|\brejection\b/i.test(out)){errs.push(`case ${i} (${c.name}): leaked transplant wording`);break}
   const leak=JSON.stringify([S,out,soapText(),Object.entries(localStorage),location.href]);
   if(leak.includes(phi)||leak.includes(mrn)){errs.push(`case ${i}: PHI leaked`);break}
  }
  return errs;
 });
 same(res,[],'60 seeded synthetic charts');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('6. Mobile 320/390 px, 4-theme contrast/overflow, >=44px targets, and Pre-op focus layout fit (360×640, 390×664, 430×740)',async()=>{
 // Pre-op focus layout fit + .plan/.pact constraints
 const pf=await app({mode:'colleague'});
 for(const [W,H] of [[360,640],[390,664],[430,740]]){
  await pf.setViewportSize({width:W,height:H});
  await pf.evaluate(()=>{newPatient();open('preop')});
  const fit=await pf.evaluate(()=>({
   scroll:document.documentElement.scrollHeight<=innerHeight+1,
   sideways:document.documentElement.scrollWidth<=innerWidth+1,
   fxAi:(()=>{const r=document.querySelector('#fxsheet .fx-ai')?.getBoundingClientRect();return r?{w:r.width,h:r.height,right:r.right<=innerWidth+1}:null})()
  }));
  must(fit.scroll&&fit.sideways,`preop ${W}x${H} overflow: ${JSON.stringify(fit)}`);
  must(fit.fxAi&&fit.fxAi.w>=44&&fit.fxAi.h>=44&&fit.fxAi.right,`preop ${W}x${H} .fx-ai target/bounds: ${JSON.stringify(fit.fxAi)}`);
 }
 await pf.context().close();

 // 4-theme contrast/overflow audit on Assessment, Module (.fx-hdbar), #scansheet (with Validate), and #asksheet
 for(const o of [{},{dark:true},{hc:true},{hc:true,dark:true}]){
  const pg=await app({...o,mode:'colleague',mocks:true}),k=JSON.stringify(o),minCR=o.hc?7:4.5;
  const audit=async(sel,label,w)=>{
   await pg.setViewportSize({width:w,height:740});
   const bad=await pg.evaluate(([sel,w,minCR])=>{
    const root=document.querySelector(sel);if(!root)return['missing '+sel];
    const cv=document.createElement('canvas').getContext('2d');
    const rgb=c=>{cv.fillStyle='#000';cv.fillStyle=c;cv.fillRect(0,0,1,1);return[...cv.getImageData(0,0,1,1).data].slice(0,3)};
    const lum=c=>{const[a,b,d]=rgb(c).map(v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*a+.7152*b+.0722*d};
    const cr=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
    const bgOf=n=>{for(;n;n=n.parentElement){const b=getComputedStyle(n).backgroundColor;if(b&&!/^rgba\(.*, 0\)$|transparent/.test(b))return b}return'#fff'};
    const errs=[];
    if(document.documentElement.scrollWidth>w)errs.push('page sideways');
    for(const b of root.querySelectorAll('[data-ask],[data-ask-go],[data-ask-share],[data-ask-scrub],.fx-handle,.fx-ai')){
     if(!b.getClientRects().length)continue;
     const rc=b.getBoundingClientRect();
     if(rc.height<44||rc.width<44)errs.push(`target ${Math.round(rc.width)}x${Math.round(rc.height)} ${b.textContent.trim().slice(0,20)}`);
     const q=cr(getComputedStyle(b).color,bgOf(b));
     if(q<minCR)errs.push(`contrast ${q.toFixed(2)}<${minCR} "${b.textContent.trim().slice(0,20)}"`);
    }
    return errs;
   },[sel,w,minCR]);
   must(!bad.length,`${k} ${label} ${w}px: ${[...new Set(bad)].slice(0,5).join('; ')}`);
  };
  for(const w of [320,390]){
   await pg.evaluate(()=>{newPatient();S.asmt=['tx'];S.pf={txType:'onc',txOncTx:'y',txSteroid:'n'};asmtView()});
   await audit('#arest',`asmt`,w);
   await pg.evaluate(()=>{open('preop')});
   await audit('#fxsheet',`module`,w);
   await pg.click('#fxsheet .fx-ai[data-ask]');
   await pg.waitForSelector('#asksheet:not([hidden])');
   await audit('#asksheet',`asksheet`,w);
   await pg.click('[data-ask-close]');
   await pg.evaluate(()=>{scanOpen(null,{fromLink:true})});
   await pg.fill('#scan-in','PMH: lung cancer on pembrolizumab');
   await pg.waitForSelector('#scan-results [data-ask="scan"]');
   await audit('#scan-results',`scan-results`,w);
   await pg.click('[data-scan-close]');
  }
  must(!pg.errs.length,pg.errs[0]);
  await pg.context().close();
 }
});

test('7. Version synced across all release files and 3.75.0 entry remains marked pending clinician review',async()=>{
 const idx=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
 const sw=fs.readFileSync(path.join(ROOT,'sw.js'),'utf8');
 const ho=fs.readFileSync(path.join(ROOT,'handouts','index.html'),'utf8');
 const cl=fs.readFileSync(path.join(ROOT,'CHANGELOG.md'),'utf8');
 const ver=(idx.match(/const VER='([^']+)'/)||[])[1];
 const ch0=(idx.match(/const CHANGES=\[\s*\{v:'([^']+)'/)||[])[1];
 const swV=(sw.match(/const VERSION\s*=\s*'([^']+)'/)||[])[1];
 const hoV=(ho.match(/const CONTENT_VERSION='([^']+)'/)||[])[1];
 const clH=(cl.match(/^## v([^\n]+)/m)||[])[1]||'';
 const cl375=(cl.match(/^## v(3\.75\.0[^\n]+)/m)||[])[1]||'';
 must(!!ver&&ch0===ver,`CHANGES[0].v=${ch0} must match VER=${ver}`);
 must(swV&&swV.endsWith('-v'+ver),'sw.js VERSION: '+swV);
 same(hoV,ver,'handouts/index.html CONTENT_VERSION');
 must(clH.startsWith(ver),'CHANGELOG top heading: '+clH);
 must(cl375&&/pending/i.test(cl375)&&!/approved by/i.test(cl375),'CHANGELOG 3.75.0 must stay marked pending review, not approved: '+cl375);
});

(async()=>{
 const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;
 const exe=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||process.env.COMPASS_CHROMIUM_EXECUTABLE;
 browser=await chromium.launch(exe?{executablePath:exe}:{});let bad=0;
 for(const [n,fn] of tests){try{await fn();console.log('  ✓ '+n)}catch(e){bad++;console.log('  ✗ '+n+'\n      '+String(e.message).split('\n')[0])}}
 console.log(`\nAcceptance (clinical-distinctions-ai): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==7?1:0);
})();
