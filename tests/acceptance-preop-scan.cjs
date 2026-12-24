/* OMS Compass acceptance checks: on-device Pre-op med-list & history scan (software behavior only — not clinical validation).
 Self-contained: one numbered check per proposed criterion. Run: node tests/acceptance-preop-scan.cjs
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
 await p.evaluate(o=>{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode',o.mode||'colleague');if(o.staff)localStorage.setItem('oms_compass_staff',o.staff);if(o.hc)localStorage.setItem('omsCompassContrast','high')},{mode:o.mode,staff:o.staff,hc:o.hc});
 await p.goto(BASE);
 await p.waitForSelector(o.staff==='sos'?'#em-arrest':o.staff==='1'?'[data-open="calltri"]':'#in-q');
 return p;
}
const dlg=p=>p.locator('#scansheet[role="dialog"][aria-modal="true"]');
const openScan=async p=>{await p.locator('[data-scan-open]').locator('visible=true').first().click();await dlg(p).waitFor({timeout:3000})};

test('1. Scan button opens a full-screen dialog from Pre-op clearance and Assessment (both modes, never Staff or SOS-only), closes via Close, Escape or browser Back with focus restored and answers intact, and keeps Pre-op step-1 focus layout fitting 360×640, 390×664 and 430×740 with no page scroll',async()=>{
 for(const mode of ['colleague','author']){
  const p=await app({mode});
  await p.evaluate(()=>{newPatient();open('preop')});
  const b1=await p.locator('[data-scan-open]').locator('visible=true').first().boundingBox();
  must(b1&&b1.height>=44&&b1.width>=44,`${mode} preop: scan button missing or <44px`);
  await p.evaluate(()=>asmtView());
  const b2=await p.locator('[data-scan-open]').locator('visible=true').first().boundingBox();
  must(b2&&b2.height>=44&&b2.width>=44,`${mode} asmt: scan button missing or <44px`);
  await p.context().close();
 }
 for(const staff of ['1','sos']){
  const p=await app({staff});
  same(await p.locator('[data-scan-open]').count(),0,`staff=${staff}: scan button on home`);
  await p.evaluate(()=>view('emergency'));
  same(await p.locator('[data-scan-open]').count(),0,`staff=${staff}: scan button on SOS`);
  await p.context().close();
 }
 const p=await app();
 await p.evaluate(()=>{newPatient();open('preop')});
 for(const [W,H] of [[360,640],[390,664],[430,740]]){
  await p.setViewportSize({width:W,height:H});
  const fit=await p.evaluate(()=>{
   const de=document.documentElement,a=document.querySelector('.fx-a'),u=document.querySelector('.fx-u');
   return{sh:de.scrollHeight,ih:innerHeight,sw:de.scrollWidth,cw:de.clientWidth,at:a&&a.getBoundingClientRect().top,ub:u&&u.getBoundingClientRect().bottom};
  });
  must(fit.sh<=fit.ih+1&&fit.sw<=fit.cw,`preop step 1 overflows at ${W}x${H}: ${JSON.stringify(fit)}`);
  must(fit.at>=56&&fit.ub<=fit.ih-56+1,`preop step 1 buttons outside thumb zone at ${W}x${H}: ${JSON.stringify(fit)}`);
 }
 await p.setViewportSize({width:390,height:664});
 await p.evaluate(()=>{S.ans.preop={a:false};refresh()});
 const ways={
  Close:()=>dlg(p).locator('[data-scan-close]').first().click(),
  Escape:()=>p.keyboard.press('Escape'),
  Back:()=>p.evaluate(()=>history.back())
 };
 for(const [name,closeFn] of Object.entries(ways)){
  await openScan(p);
  const info=await dlg(p).evaluate(el=>{
   const r=el.getBoundingClientRect(),txt=el.textContent||'';
   return{full:r.left<=0&&r.top<=0&&r.right>=innerWidth&&r.bottom>=innerHeight,foc:el.contains(document.activeElement),st:/Scan Text/i.test(txt),priv:/on-device|on this phone|never leaves|nothing is sent/i.test(txt)};
  });
  must(info.full,`${name}: scan dialog not full screen`);
  must(info.foc,`${name}: focus not moved inside dialog`);
  must(info.st&&info.priv,`${name}: dialog missing Scan Text or on-device notice`);
  await closeFn();
  await dlg(p).waitFor({state:'detached',timeout:3000}).catch(()=>{});
  same(await dlg(p).count(),0,`${name}: dialog did not close`);
  const st=await p.evaluate(()=>({a:S.ans.preop&&S.ans.preop.a,foc:!!(document.activeElement&&document.activeElement.hasAttribute('data-scan-open'))}));
  must(st.a===false,`${name}: preop answer changed`);
  must(st.foc,`${name}: focus did not return to scan button`);
 }
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('2. Typing or pasting an EHR med list and history updates proposals live without mutating patient state until Apply; unticking excludes items; after Apply, Pre-op pauses on every suggested step with its evidence, hides the “No to all 6” shortcut, and never suggests No for unseen risk steps',async()=>{
 const p=await app();
 await p.evaluate(()=>{newPatient();open('preop')});
 await openScan(p);
 const note='Active Medications:\n- Eliquis 5 mg PO BID\n- Ozempic 1 mg subQ weekly\n- Prolia 60 mg q6mo\nPMH:\n- TAVR 2023\n- OSA on CPAP, HTN, BMI 38\nVitals: 72M, 82 kg\nLabs: INR 2.4, HbA1c 8.4%\nPlan: 4 surgical extractions under IV sedation';
 await p.fill('#scan-in',note);
 const preState=await p.evaluate(()=>({asmt:S.asmt.length,pf:Object.keys(S.pf).length,wt:S.wt??null,ans:Object.keys(S.ans.preop||{}).length,scan:!!S.scan}));
 same(preState,{asmt:0,pf:0,wt:null,ans:0,scan:false},'state mutated before Apply');
 for(const k of ['step:preop:b','step:preop:c','step:preop:d','step:preop:d2','step:preop:e','step:preop:f','f:doac','f:glp1','f:antires','f:ie','lab:inr','lab:a1c','wt','ctx:age','ctx:proc','ctx:anes']){
  const btn=dlg(p).locator(`[data-scank="${k}"]`);
  must(await btn.count()===1&&await btn.getAttribute('aria-pressed')==='true',`expected ticked proposal ${k}`);
 }
 same(await dlg(p).locator('[data-scank="step:preop:a"]').count(),0,'step a should not be proposed');
 same(await dlg(p).locator('[data-scank="step:preop:g"]').count(),0,'step g should not be proposed');
 await dlg(p).locator('[data-scank="f:antires"]').click();
 await dlg(p).locator('[data-scank="step:preop:d"]').click();
 same(await dlg(p).locator('[data-scank="f:antires"]').getAttribute('aria-pressed'),'false','untick antires failed');
 same(await dlg(p).locator('[data-scank="step:preop:d"]').getAttribute('aria-pressed'),'false','untick step d failed');
 await dlg(p).locator('[data-scan-apply]').click();
 await dlg(p).waitFor({state:'detached',timeout:3000}).catch(()=>{});
 same(await dlg(p).count(),0,'dialog stayed open after Apply');
 const post=await p.evaluate(()=>({asmt:S.asmt,wt:S.wt,pf:S.pf,cur:walk(M('preop')).cur&&{id:walk(M('preop')).cur.id,sug:walk(M('preop')).cur.sug},allno:document.querySelectorAll('[data-allno]').length}));
 for(const id of ['doac','glp1','ie','a1c'])must(post.asmt.includes(id),`missing finding ${id}`);
 must(!post.asmt.includes('antires'),'unticked antires was applied');
 same(post.wt,82,'weight');same(post.pf.age,'72','age');same(post.pf.proc,'high','proc');same(post.pf.anes,'sed','anes');
 same(post.pf.inr,'2.4','inr');same(post.pf.a1c,'8.4','a1c');same(post.pf.a1cU,'pct','a1cU');same(post.pf.doacAg,'api','doacAg');
 must(post.cur&&post.cur.id==='a'&&post.cur.sug===undefined,'preop did not stay on unanswered step a');
 same(post.allno,0,'No to all 6 shortcut must hide after Apply');
 const stepCheck=await p.evaluate(()=>{
  const out={};
  S.ans.preop={a:false};refresh();
  const wb=walk(M('preop'));out.b={id:wb.cur&&wb.cur.id,sug:wb.cur&&wb.cur.sug,hint:(document.querySelector('.trihint')||{}).textContent||''};
  S.ans.preop.b=true;S.ans.preop.ieProcedure=true;S.ans.preop.c=true;
  const wd=walk(M('preop'));out.d={id:wd.cur&&wd.cur.id,sug:wd.cur&&wd.cur.sug};
  S.ans.preop.d=false;const wd2=walk(M('preop'));out.d2={id:wd2.cur&&wd2.cur.id,sug:wd2.cur&&wd2.cur.sug};
  S.ans.preop.d2=true;S.ans.preop.org=false;const we=walk(M('preop'));out.e={id:we.cur&&we.cur.id,sug:we.cur&&we.cur.sug};
  S.ans.preop.e=true;S.ans.preop.sedFit=false;const wf=walk(M('preop'));out.f={id:wf.cur&&wf.cur.id,sug:wf.cur&&wf.cur.sug};
  return out;
 });
 must(stepCheck.b.id==='b'&&stepCheck.b.sug===true&&/TAVR/i.test(stepCheck.b.hint),'step b did not pause with TAVR evidence: '+JSON.stringify(stepCheck.b));
 must(stepCheck.d.id==='d'&&stepCheck.d.sug===undefined,'unticked step d still suggested: '+JSON.stringify(stepCheck.d));
 must(stepCheck.d2.id==='d2'&&stepCheck.d2.sug===true,'step d2 did not pause with suggestion');
 must(stepCheck.e.id==='e'&&stepCheck.e.sug===true,'step e did not pause with suggestion');
 must(stepCheck.f.id==='f'&&stepCheck.f.sug===true,'step f did not pause with suggestion (must not auto-skip via sbTouched)');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('3. Multi-drug combinations, negations, stopped meds, allergies and unrecognized drugs are handled safely: aspirin + clopidogrel proposes DAPT, multiple CNS depressants propose multi, multiple rxint drugs keep every flag, allergies/negated/stopped meds are not active by default (past antiresorptive/radiation still count), and unrecognized meds are listed cleanly',async()=>{
 const p=await app();
 await p.evaluate(()=>{newPatient();open('preop')});
 await openScan(p);
 await p.fill('#scan-in','Medications:\n- Aspirin 81 mg EC daily\n- Plavix 75 mg daily\n- Oxycodone 5 mg PRN\n- Alprazolam 0.5 mg BID\n- Sertraline 50 mg daily\n- Lithium 300 mg BID\n- Metoprolol succinate ER 50 mg daily\n- Lisinopril 20 mg daily');
 const apText=await dlg(p).locator('[data-scank="f:antiplatelet"]').textContent();
 must(/dual|DAPT/i.test(apText||''),'antiplatelet proposal did not mention dual/DAPT: '+apText);
 const unrec=await dlg(p).locator('#scan-unrec').textContent();
 must(/metoprolol/i.test(unrec||'')&&/lisinopril/i.test(unrec||''),'unrecognized list missing metoprolol or lisinopril: '+unrec);
 must(!/\b50\s*mg\b|\bdaily\b/i.test(unrec||''),'unrecognized list cluttered with dose words: '+unrec);
 await dlg(p).locator('[data-scan-apply]').click();
 const pf=await p.evaluate(()=>({apReg:S.pf.apReg,cdAg:S.pf.cdAg,rxSsri:S.pf.rxSsri,rxLi:S.pf.rxLi}));
 same(pf,{apReg:'dual',cdAg:'multi',rxSsri:'y',rxLi:'y'},'multi-drug preset flags');

 await p.evaluate(()=>{newPatient();open('preop')});
 await openScan(p);
 await p.fill('#scan-in','Allergies: Penicillin (hives), Aspirin (rash), Latex\nDiscontinued Medications:\n- Plavix 75 mg\n- Zometa 4 mg IV\nPMH: denies Eliquis, no Jardiance, prior head and neck radiation 2021');
 const alg=await dlg(p).locator('#scan-allergies').textContent();
 must(/penicillin/i.test(alg||'')&&/aspirin|nsaid/i.test(alg||'')&&/latex/i.test(alg||''),'allergies box missing items: '+alg);
 for(const k of ['f:antiplatelet','f:doac','f:sglt2']){
  const el=dlg(p).locator(`[data-scank="${k}"]`);
  must(await el.count()===0||await el.getAttribute('aria-pressed')==='false',`${k} should not be active by default`);
 }
 for(const k of ['f:antires','f:rad']){
  const el=dlg(p).locator(`[data-scank="${k}"]`);
  must(await el.count()===1&&await el.getAttribute('aria-pressed')==='true',`past exposure ${k} must stay ticked by default`);
 }
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('4. Strict units, competing values and BP boundaries: missing lab units, comma decimals, bare weights and competing INRs or weights are never auto-selected; picking one competing value deselects the other; BP ≥180/110 flags Pre-op step a while 179/109, 70/30 insulin and 875/125 do not',async()=>{
 const p=await app();
 await p.evaluate(()=>{newPatient();open('preop')});
 await openScan(p);
 await p.fill('#scan-in','platelets 45, A1c 8.2, INR 3,8, weight 80, Humulin 70/30, Augmentin 875/125, BP 179/109');
 const bad=await dlg(p).evaluate(el=>[...el.querySelectorAll('[data-scank]')].filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.getAttribute('data-scank')).filter(k=>/^(lab:plt|lab:a1c|lab:inr|wt|step:preop:a)/.test(k)));
 same(bad,[],'missing-unit/ambiguous/below-cutoff items must not default-tick');
 const pltT=await dlg(p).locator('[data-scank="f:plt"]').textContent();
 const a1cT=await dlg(p).locator('[data-scank="f:a1c"]').textContent();
 must(/unit/i.test(pltT||'')&&/unit/i.test(a1cT||''),'missing unit note absent on plt/a1c');
 must(/unclear|comma/i.test(await dlg(p).textContent()||''),'comma-decimal warning absent');

 await p.fill('#scan-in','INR 2.1 last month, INR 4.6 today, 70 kg clinic, 82 kg home');
 for(const pair of [['lab:inr:0','lab:inr:1'],['wt:0','wt:1']]){
  const a=dlg(p).locator(`[data-scank="${pair[0]}"]`),b=dlg(p).locator(`[data-scank="${pair[1]}"]`);
  same(await a.getAttribute('aria-pressed'),'false',`${pair[0]} must start unticked`);
  same(await b.getAttribute('aria-pressed'),'false',`${pair[1]} must start unticked`);
  await a.click();
  same(await a.getAttribute('aria-pressed'),'true',`${pair[0]} should tick`);
  same(await b.getAttribute('aria-pressed'),'false',`${pair[1]} should stay unticked`);
  await b.click();
  same(await a.getAttribute('aria-pressed'),'false',`${pair[0]} should untick when ${pair[1]} picked`);
  same(await b.getAttribute('aria-pressed'),'true',`${pair[1]} should tick`);
 }
 const bp=await p.evaluate(()=>({
  hiS:PREOP_SCAN.parse('BP 180/90').items.some(i=>i.key==='step:preop:a'&&i.val===true&&i.def===true),
  hiD:PREOP_SCAN.parse('BP 150/110').items.some(i=>i.key==='step:preop:a'&&i.val===true&&i.def===true),
  lo:PREOP_SCAN.parse('BP 179/109').items.some(i=>i.key==='step:preop:a'),
  nl:PREOP_SCAN.parse('BP 120/80').items.some(i=>i.key==='step:preop:a'),
  ins:PREOP_SCAN.parse('Humulin 70/30').items.some(i=>i.key==='step:preop:a'),
  aug:PREOP_SCAN.parse('Augmentin 875/125').items.some(i=>i.key==='step:preop:a')
 }));
 same(bp,{hiS:true,hiD:true,lo:false,nl:false,ins:false,aug:false},'BP boundaries');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('5. General case (60 seeded random synthetic EHR histories): deterministic parsing never throws or mutates state, risk steps never get a No suggestion, every active high-risk drug/BP/≥3-STOP-Bang case produces its matching proposal, and every applied state keeps asmtModel() valid with Unknown never resolving to Proceed',async()=>{
 const p=await app();
 const res=await p.evaluate(()=>{
  let seed=20261224;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const drugs=[
   ['Eliquis 5 mg BID','doac','c'],['Xarelto 20 mg daily','doac','c'],['warfarin 5 mg daily','warfarin','c'],
   ['Plavix 75 mg daily','antiplatelet','c'],['aspirin 81 mg daily','antiplatelet','c'],
   ['Prolia 60 mg q6mo','antires','d'],['Ozempic 1 mg weekly','glp1','d2'],['Jardiance 10 mg daily','sglt2','d2'],
   ['prednisone 10 mg daily','steroid',null],['gabapentin 300 mg TID','cnsdep',null],
   ['sertraline 50 mg daily','rxint',null],['lithium 300 mg BID','rxint',null],['Lantus 20 units qHS','dmrx',null]
  ];
  const unrecs=['atorvastatin 20 mg daily','amlodipine 5 mg daily','omeprazole 20 mg daily','losartan 50 mg daily'];
  const sbPool=['snoring','tired','observed apnea','HTN','BMI 38','neck 45 cm'];
  const riskSteps=new Set(['a','b','c','d','d2','f','g']);
  const errs=[];
  for(let i=0;i<60;i++){
   newPatient();
   const lines=['Active Medications:'],expF=[],expS=[],used=new Set();
   const nD=1+Math.floor(rnd()*4);
   for(let j=0;j<nD;j++){const d=pick(drugs);if(used.has(d[0]))continue;used.add(d[0]);lines.push('- '+d[0]);expF.push(d[1]);if(d[2])expS.push(d[2])}
   if(rnd()<0.5)lines.push('- '+pick(unrecs));
   const pmh=[];
   if(rnd()<0.35){pmh.push('TAVR');expF.push('ie');expS.push('b')}
   const sbN=Math.floor(rnd()*6);const sbPick=sbPool.slice(0,sbN);pmh.push(...sbPick);
   const isMale=rnd()<0.5,isOld=rnd()<0.5;
   const sbScore=sbN+(isMale?1:0)+(isOld?1:0);
   if(sbScore>=3)expS.push('f');
   if(pmh.length)lines.push('PMH: '+pmh.join(', '));
   const hiBP=rnd()<0.3;
   lines.push(`Vitals: ${isOld?'68':'34'}${isMale?'M':'F'}, BP ${hiBP?(rnd()<0.5?'186/94':'142/112'):'124/76'}`);
   if(hiBP)expS.push('a');
   if(rnd()<0.4)lines.push(rnd()<0.5?'Labs: INR 2.3':'Labs: platelets 50');
   if(rnd()<0.4)lines.push('Allergies: Penicillin (rash)');
   if(rnd()<0.35){const neg=pick(['warfarin','Jardiance','Eliquis']);if(![...used].some(u=>u.toLowerCase().includes(neg.toLowerCase())))lines.push('Denies '+neg)}
   const txt=lines.join('\n');
   const before=JSON.stringify(S);
   let parsed;
   try{parsed=PREOP_SCAN.parse(txt)}catch(e){errs.push(`case ${i}: parse threw ${e.message}`);break}
   if(JSON.stringify(S)!==before){errs.push(`case ${i}: parse mutated S`);break}
   for(const it of parsed.items){if(it.kind==='step'&&it.mod==='preop'&&riskSteps.has(it.id)&&it.val===false){errs.push(`case ${i}: risk step ${it.id} proposed No`);break}}
   for(const fid of [...new Set(expF)]){if(!parsed.items.some(it=>it.kind==='f'&&it.id===fid&&it.def)){errs.push(`case ${i}: missing finding ${fid} for\n${txt}`);break}}
   for(const sid of [...new Set(expS)]){if(!parsed.items.some(it=>it.kind==='step'&&it.mod==='preop'&&it.id===sid&&it.val===true&&it.def)){errs.push(`case ${i}: missing step ${sid} for\n${txt}`);break}}
   if(errs.length)break;
   PREOP_SCAN.apply(parsed);
   if(walk(M('preop')).out){errs.push(`case ${i}: preop auto-finalized`);break}
   if(S.asmt.length){
    const m=asmtModel();
    if(!DISP[m.od]){errs.push(`case ${i}: invalid disposition ${m.od}`);break}
    const q=S.asmt.map(id=>fQs(FX[id]).find(x=>!x.optional)).find(Boolean);
    if(q){S.pf[q.k]='u';if(asmtModel().od==='proceed'){errs.push(`case ${i}: Unknown resolved to proceed on ${q.k}`);break}}
   }
  }
  return errs;
 });
 same(res,[],'seeded random EHR histories');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('6. Zero PHI persistence and 1-tap identifier scrubbing: names, DOBs, MRNs, phones, emails and SSNs trigger a privacy alert and Strip identifiers removes them while keeping clinical text; raw scanned text is wiped on Apply, Close and New patient and never enters storage, cookies, URL or copied notes',async()=>{
 const p=await app();
 await p.evaluate(()=>{newPatient();open('preop')});
 const snap=()=>p.evaluate(()=>JSON.stringify([Object.entries(localStorage).sort(),Object.entries(sessionStorage),document.cookie,location.href]));
 const s0=await snap();
 await openScan(p);
 await p.fill('#scan-in','Patient Name: Jane Doe\nDOB: 04/12/1954\nMRN: 8841209\nPhone: (401) 555-0199\nEmail: jane@example.com\nSSN: 123-45-6789\nMeds: Eliquis 5 mg BID, Ozempic 1 mg weekly\nPlan: 2 simple extractions');
 must(await dlg(p).locator('#scan-phi[role="alert"]').isVisible(),'privacy alert not visible');
 await dlg(p).locator('[data-scan-strip]').click();
 const scrubbed=await dlg(p).locator('#scan-in').inputValue();
 for(const bad of ['Jane Doe','04/12/1954','8841209','555-0199','jane@example.com','123-45-6789'])must(!scrubbed.includes(bad),`identifier survived strip: ${bad}`);
 must(await dlg(p).locator('#scan-phi').isHidden(),'privacy alert stayed visible after strip');
 must(await dlg(p).locator('[data-scank="f:doac"]').getAttribute('aria-pressed')==='true'&&await dlg(p).locator('[data-scank="f:glp1"]').getAttribute('aria-pressed')==='true','clinical proposals lost after strip');
 await dlg(p).locator('[data-scan-close]').click();
 same(await snap(),s0,'storage/cookie/url changed after open+strip+close');

 await openScan(p);
 await p.fill('#scan-in','Patient: Zqxpatientname\nMRN: 99887766\nEliquis 5 mg BID, Ozempic 1 mg');
 await dlg(p).locator('[data-scan-apply]').click();
 const leak=await p.evaluate(()=>JSON.stringify([S,asmtText(),soapText()]));
 must(!/Zqxpatientname|99887766/.test(leak),'raw scanned PHI leaked into state or copied notes');
 same(await snap(),s0,'storage/cookie/url changed after Apply');
 const cleared=await p.evaluate(()=>{newPatient();return{scan:S.scan,has:hasPatient()}});
 must(!cleared.scan&&cleared.has===false,'New patient did not clear scan state');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('7. Works completely offline after one visit; if preop-scan.js fails to load, scan buttons disappear cleanly with zero errors and Pre-op clearance still works in full',async()=>{
 const p=await app({sw:true});
 await p.evaluate(()=>navigator.serviceWorker.ready.then(r=>new Promise(k=>{const t=setInterval(()=>{if(r.active&&r.active.state==='activated'){clearInterval(t);k()}},50)})));
 down=true;
 try{
  const q=await p.context().newPage();
  q.errs=[];q.on('pageerror',e=>q.errs.push(e.message));
  await q.goto(BASE);await q.waitForSelector('#in-q');
  await q.evaluate(()=>{newPatient();open('preop')});
  await openScan(q);
  await q.fill('#scan-in','Eliquis 5 mg BID, Prolia');
  must(await dlg(q).locator('[data-scank="f:doac"]').count()===1&&await dlg(q).locator('[data-scank="f:antires"]').count()===1,'offline scan proposals missing');
  must(!q.errs.length,q.errs[0]);
 }finally{down=false}
 await p.context().close();

 const m=await app({block:/^\/preop-scan\.js$/});
 await m.evaluate(()=>{newPatient();open('preop')});
 same(await m.locator('[data-scan-open]').count(),0,'scan button shown when preop-scan.js failed');
 for(const [id,v] of [['a',0],['b',0],['c',0],['d',0],['d2',0],['org',0],['e',0]])await m.click(`.cur [data-a="${id}"][data-v="${v}"]`);
 must(await m.locator('.plan').count()===1,'preop failed without preop-scan.js');
 await m.evaluate(()=>asmtView());
 same(await m.locator('[data-scan-open]').count(),0,'asmt scan button shown when preop-scan.js failed');
 must(!m.errs.length,m.errs[0]);
 await m.context().close();
});

test('8. Readable at 320 px and 390 px in light, dark and high-contrast modes: zero horizontal overflow, ≥44 px touch targets, and contrast ≥4.5:1 (≥7:1 in high contrast)',async()=>{
 const sample='Patient: Jane Doe\nAllergies: Penicillin (hives), Latex\nMeds: Eliquis 5 mg BID, Ozempic 1 mg weekly, metoprolol 50 mg\nLabs: INR 2.4\nPlan: 2 simple extractions';
 for(const o of [{},{dark:true},{hc:true},{hc:true,dark:true}]){
  const p=await app(o),k=JSON.stringify(o),minCR=o.hc?7:4.5;
  for(const w of [320,390]){
   await p.setViewportSize({width:w,height:740});
   await p.evaluate(()=>{newPatient();open('preop')});
   await openScan(p);
   await p.fill('#scan-in',sample);
   const r=await dlg(p).evaluate((el,[w,minCR])=>{
    const cv=document.createElement('canvas').getContext('2d');
    const rgb=c=>{cv.fillStyle='#000';cv.fillStyle=c;cv.fillRect(0,0,1,1);return[...cv.getImageData(0,0,1,1).data].slice(0,3)};
    const lum=c=>{const[a,b,d]=rgb(c).map(v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*a+.7152*b+.0722*d};
    const cr=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
    const bgOf=n=>{for(;n;n=n.parentElement){const b=getComputedStyle(n).backgroundColor;if(b&&!/^rgba\(.*, 0\)$|transparent/.test(b))return b}return'#fff'};
    const bad=[];
    if(document.documentElement.scrollWidth>w)bad.push('page scrolls sideways');
    for(const n of [el,...el.querySelectorAll('*')]){
     if(n.scrollWidth>n.clientWidth+1&&n.clientWidth&&getComputedStyle(n).display!=='inline'&&!/(auto|scroll)/.test(getComputedStyle(n).overflowX))bad.push('overflow '+n.tagName+'.'+n.className);
    }
    for(const b of el.querySelectorAll('button')){
     if(!b.getClientRects().length)continue;
     const r=b.getBoundingClientRect();
     if(r.height<44||r.width<44)bad.push(`target ${Math.round(r.width)}x${Math.round(r.height)} ${b.textContent.trim().slice(0,20)}`);
    }
    for(const n of el.querySelectorAll('h2,h3,p,label,button,li,b,summary,textarea')){
     if(!n.getClientRects().length)continue;
     const hasText=n.tagName==='TEXTAREA'||[...n.childNodes].some(c=>c.nodeType===3&&c.textContent.trim());
     if(!hasText)continue;
     const q=cr(getComputedStyle(n).color,bgOf(n));
     if(q<minCR)bad.push(`contrast ${q.toFixed(2)}<${minCR} ${n.tagName} "${(n.textContent||n.id).trim().slice(0,20)}"`);
    }
    return bad;
   },[w,minCR]);
   must(!r.length,`${k} ${w}px: ${[...new Set(r)].slice(0,5).join('; ')}`);
   await dlg(p).locator('[data-scan-close]').click();
  }
  must(!p.errs.length,p.errs[0]);
  await p.context().close();
 }
});

(async()=>{
 const srv=http.createServer((q,r)=>{if(down)return q.socket.destroy();let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;
 browser=await chromium.launch(process.env.COMPASS_CHROMIUM_EXECUTABLE?{executablePath:process.env.COMPASS_CHROMIUM_EXECUTABLE}:{});let bad=0;
 for(const [n,fn] of tests){try{await fn();console.log('  ✓ '+n)}catch(e){bad++;console.log('  ✗ '+n+'\n      '+String(e.message).split('\n')[0])}}
 console.log(`\nAcceptance (preop-scan): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==8?1:0);
})();
