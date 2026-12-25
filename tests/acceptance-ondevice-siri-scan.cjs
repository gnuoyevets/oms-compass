/* OMS Compass acceptance checks: focused iPhone On-Device Apple Intelligence & Siri Shortcut scan (v3.72.0).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-ondevice-siri-scan.cjs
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

test('1. On-Device Apple Intelligence / Siri prompt (PREOP_SCAN.SIRI_PROMPT) fits the local model budget, mandates HIPAA de-identification (90+ cap), never assumes unseen items negative, enforces units and family/past-med rules, uses OMS-SCAN format, and lists every OMS Compass parameter group',async()=>{
 const p=await app();
 const pr=await p.evaluate(()=>typeof PREOP_SCAN.SIRI_PROMPT==='string'?PREOP_SCAN.SIRI_PROMPT:'');
 must(pr.length>400&&pr.length<=2400,`SIRI_PROMPT length out of range: ${pr.length}`);
 const reqs=[
  [/OMS-SCAN/, 'OMS-SCAN header'],
  [/OMS-SCAN:\s*none/i, 'OMS-SCAN: none fallback'],
  [/name/i, 'de-id names'],
  [/DOB|date/i, 'de-id DOB/dates'],
  [/address/i, 'de-id address'],
  [/ZIP/i, 'de-id ZIP'],
  [/phone/i, 'de-id phone'],
  [/email/i, 'de-id email'],
  [/MRN/i, 'de-id MRN'],
  [/doctor|provider|clinic/i, 'de-id provider/clinic'],
  [/90\+/, 'Safe Harbor 90+ cap'],
  [/unseen|unknown|never\s+(?:guess|assume)/i, 'never assume unseen items negative'],
  [/unit/i, 'explicit units'],
  [/family\s+history/i, 'family-history rule'],
  [/stopped|discontinued/i, 'past-med rule'],
  [/Age\/Sex/i, 'Age/Sex group'],
  [/Weight/i, 'Weight group'],
  [/Plan/i, 'Plan group'],
  [/Meds/i, 'Meds group'],
  [/anticoagulant|warfarin|Eliquis|DOAC/i, 'anticoagulants'],
  [/antiplatelet|aspirin|clopidogrel|Plavix/i, 'antiplatelets'],
  [/antiresorptive|bisphosphonate|denosumab|Prolia/i, 'antiresorptives'],
  [/GLP-?1/i, 'GLP-1'],
  [/SGLT2/i, 'SGLT2'],
  [/insulin/i, 'insulin'],
  [/steroid/i, 'steroids'],
  [/opioid|benzo/i, 'opioids/benzos'],
  [/biologic|immunosuppress/i, 'biologics/immunosuppressants'],
  [/antithyroid|methimazole|PTU/i, 'antithyroid'],
  [/seizure/i, 'seizures'],
  [/Conditions/i, 'Conditions group'],
  [/cardiac|heart/i, 'cardiac'],
  [/valve|TAVR/i, 'valve/TAVR'],
  [/HTN|hypertension/i, 'HTN'],
  [/asthma|COPD/i, 'asthma/COPD'],
  [/O2|oxygen/i, 'oxygen'],
  [/OSA|sleep\s+apnea/i, 'OSA'],
  [/diabetes/i, 'diabetes'],
  [/CKD|dialysis|kidney/i, 'CKD/dialysis'],
  [/liver|cirrhosis/i, 'liver/cirrhosis'],
  [/pregnan/i, 'pregnancy'],
  [/thyroid|pheo/i, 'thyroid/pheo'],
  [/bleed/i, 'bleeding'],
  [/sickle/i, 'sickle cell'],
  [/anemia/i, 'anemia'],
  [/HAE|angioedema/i, 'HAE'],
  [/malignant\s+hyperthermia|\bMH\b/i, 'MH'],
  [/myasthenia/i, 'myasthenia'],
  [/radiation/i, 'radiation'],
  [/CIED|pacemaker|ICD/i, 'CIED'],
  [/substance|alcohol|stimulant/i, 'substance'],
  [/Vitals/i, 'Vitals group'],
  [/Labs/i, 'Labs group'],
  [/Allergies/i, 'Allergies group'],
  [/Airway/i, 'Airway group'],
  [/STOP-Bang/i, 'STOP-Bang group']
 ];
 for(const [re,lbl] of reqs){
  must(re.test(pr),`SIRI_PROMPT missing ${lbl} (${re})`);
 }
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('2. Clean Siri-focused #scansheet UI removes Claude handoff clutter and presents a collapsed-by-default dead-simple 5-step Apple Intelligence Shortcut guide with 1-tap prompt and #scan link copy buttons',async()=>{
 const p=await app({hash:'#scan',waitFor:'#scansheet',clipMock:true});
 const clutter=await p.evaluate(()=>({
  claudeBox:document.querySelectorAll('#scan-claude').length,
  claudeOpen:document.querySelectorAll('[data-scan-claude-open]').length,
  claudeCopy:document.querySelectorAll('[data-scan-claude-copy]').length,
  scOpen:document.getElementById('scan-shortcut')?.open
 }));
 same(clutter,{claudeBox:0,claudeOpen:0,claudeCopy:0,scOpen:false},'#scansheet must have zero Claude controls and #scan-shortcut must start collapsed');

 await p.click('#scan-shortcut summary');
 const scTxt=await p.evaluate(()=>document.getElementById('scan-shortcut').textContent||'');
 must(!/Consumer Claude|Claude API|\bBAA\b/i.test(scTxt),'#scan-shortcut must not contain Consumer Claude, Claude API, or BAA clutter');
 for(const re of [
  /Shortcuts/i,/Compass Scan/i,/Hey Siri/i,/Take Photo/i,/never saved to Photos|not save to Camera Roll/i,
  /Extract Text from Image/i,/Use Model/i,/On-Device/i,/Text from Image/i,/Copy to Clipboard/i,
  /Open URLs/i,/#scan/i,/Older iPhone|without Apple Intelligence/i
 ]){
  must(re.test(scTxt),`#scan-shortcut missing ${re}`);
 }

 const prompt=await p.evaluate(()=>PREOP_SCAN.SIRI_PROMPT||'');
 await p.evaluate(()=>{window.__clip.writes=[]});
 await p.click('[data-scan-copyprompt]');
 await p.waitForTimeout(100);
 const prRes=await p.evaluate(()=>({writes:[...window.__clip.writes],msg:document.getElementById('scan-msg')?.textContent||''}));
 same(prRes.writes,[prompt],'Copy prompt button must copy exact PREOP_SCAN.SIRI_PROMPT');
 must(/copied/i.test(prRes.msg),`expected copied confirmation for prompt: ${prRes.msg}`);

 await p.evaluate(()=>{window.__clip.writes=[]});
 await p.click('[data-scan-copylink]');
 await p.waitForTimeout(100);
 const lkRes=await p.evaluate(()=>({writes:[...window.__clip.writes],msg:document.getElementById('scan-msg')?.textContent||''}));
 same(lkRes.writes,[BASE+'#scan'],'Copy #scan link button must copy exact zero-PHI URL');
 must(/copied/i.test(lkRes.msg),`expected copied confirmation for link: ${lkRes.msg}`);

 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('3. OMS-SCAN on-device AI extraction parses markdown-formatted output across all OMS Compass parameters (including Safe Harbor 90+ and leaked age >=90 normalization, plus backwards-compatible CT2;) into AI-badged proposals without mutating S before Apply or auto-finalizing Pre-op',async()=>{
 const p=await app({hash:'#scan',waitFor:'#scansheet'});
 const sample=[
  '**OMS-SCAN**',
  '- **Age/Sex:** 90+M',
  '- **Weight:** 82 kg',
  '- **Plan:** 4 surgical extractions, IV sedation, elective',
  '- **Meds:** Eliquis 5 mg BID, Ozempic 1 mg weekly, Prolia',
  '- **Conditions:** severe aortic stenosis, TAVR, decompensated cirrhosis, OSA on CPAP, HTN',
  '- **Vitals:** BP 186/94, SpO2 91%',
  '- **Labs:** INR 2.8, Platelets 95 k/uL, HbA1c 7.8%, eGFR 42',
  '- **Allergies:** Penicillin (hives), Latex',
  '- **Airway:** Mallampati IV, limited opening',
  '- **STOP-Bang:** snores, tired, observed apnea',
  '- **Other:** N/A'
 ].join('\n');

 const unit=await p.evaluate(s=>{
  if(typeof PREOP_SCAN.isAiOutput!=='function')return{missing:true};
  const p94=PREOP_SCAN.parse('OMS-SCAN\nAge/Sex: 94M\nMeds: Eliquis 5 mg BID');
  const a94=p94.items.find(i=>i.key==='ctx:age');
  const ct2=PREOP_SCAN.parse('CT2;ctx:age=94,proc=high;f:doac(doacAg=api);preop:c');
  const c94=ct2.items.find(i=>i.key==='ctx:age');
  return{
   missing:false,
   isAiSample:PREOP_SCAN.isAiOutput(s),
   isAiPlain:PREOP_SCAN.isAiOutput('Eliquis 5 mg BID'),
   a94:a94?{v:a94.v,note:a94.note}:null,
   c94:c94?{v:c94.v,note:c94.note}:null
  };
 },sample);
 same(unit.missing,false,'PREOP_SCAN.isAiOutput missing');
 same(unit.isAiSample,true,'isAiOutput must return true for OMS-SCAN');
 same(unit.isAiPlain,false,'isAiOutput must return false for plain chart text');
 must(unit.a94&&unit.a94.v==='90'&&/Safe Harbor|90\+/i.test(unit.a94.note||''),`OMS-SCAN Age 94M not capped to 90+: ${JSON.stringify(unit.a94)}`);
 must(unit.c94&&unit.c94.v==='90'&&/Safe Harbor|90\+/i.test(unit.c94.note||''),`CT2 age 94 not capped to 90+: ${JSON.stringify(unit.c94)}`);

 await p.fill('#scan-in',sample);
 await p.waitForSelector('#scan-ai-note');
 const before=await p.evaluate(()=>({
  aiNote:document.getElementById('scan-ai-note')?.textContent||'',
  itemsText:document.getElementById('scan-results')?.textContent||'',
  unrecText:document.getElementById('scan-unrec')?.textContent||'',
  pv:document.getElementById('scan-preview')?.textContent||'',
  asmtLen:(S.asmt||[]).length,
  wt:S.wt
 }));
 must(/On-device AI/i.test(before.aiNote),`#scan-ai-note missing On-device AI wording: ${before.aiNote}`);
 must(/On-device AI\s*[—-]\s*verify/i.test(before.itemsText),'proposal items missing "On-device AI — verify" label');
 must(!/\bN\/A\b|\bother\b/i.test(before.unrecText),`placeholder N/A or label leaked into #scan-unrec: ${before.unrecText}`);
 must(/defer/i.test(before.pv),'preview must show defer');
 same(before.asmtLen,0,'S.asmt mutated before Apply');
 must(before.wt==null,'S.wt mutated before Apply');

 await p.click('[data-scan-apply]');
 await dlg(p).waitFor({state:'detached',timeout:3000});
 const after=await p.evaluate(()=>({
  asmt:[...(S.asmt||[])].sort(),
  pf:{
   age:S.pf.age,proc:S.pf.proc,anes:S.pf.anes,urg:S.pf.urg,
   doacAg:S.pf.doacAg,cvType:S.pf.cvType,ieHi:S.pf.ieHi,lvDec:S.pf.lvDec,
   inr:S.pf.inr,plt:S.pf.plt,pltU:S.pf.pltU,a1c:S.pf.a1c,a1cU:S.pf.a1cU,egfr:S.pf.egfr
  },
  wt:S.wt,
  sb:{s:S.inp.preop?.sb_s,t:S.inp.preop?.sb_t,o:S.inp.preop?.sb_o,p:S.inp.preop?.sb_p,a:S.inp.preop?.sb_a,g:S.inp.preop?.sb_g,touched:S.inp.preop?.sbTouched},
  steps:S.scan?.mods?.preop||{},
  out:walk(M('preop')).out
 }));
 for(const id of ['doac','glp1','antires','cardiac','ie','liver','pulm','inr','plt','a1c','renal','allergy']){
  must(after.asmt.includes(id),`missing applied finding ${id} in ${JSON.stringify(after.asmt)}`);
 }
 same(after.pf,{
  age:'90',proc:'high',anes:'sed',urg:'el',
  doacAg:'api',cvType:'unstable',ieHi:'y',lvDec:'y',
  inr:'2.8',plt:'95',pltU:'k',a1c:'7.8',a1cU:'pct',egfr:'42'
 },'applied S.pf mismatch');
 same(after.wt,82,'applied S.wt mismatch');
 same(after.sb,{s:true,t:true,o:true,p:true,a:true,g:true,touched:undefined},'STOP-Bang prefill must not set sbTouched');
 for(const sid of ['a','b','c','d','d2','org','e','f','g']){
  same(after.steps[sid]?.v,true,`missing preop step ${sid}=true`);
 }
 must(!after.out,'Pre-op must never auto-finalize on Apply');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('4. Safety, strict unit checks, accidental leaked-PHI scrubbing fallback, and smart Paste replacement for OMS-SCAN (and clipboard wipe on Apply/Close)',async()=>{
 const p=await app({hash:'#scan',waitFor:'#scansheet',clipMock:true});
 const checks=await p.evaluate(()=>{
  const none=PREOP_SCAN.parse('OMS-SCAN: none');
  const units=PREOP_SCAN.parse('OMS-SCAN\nWeight: 82\nLabs: platelets 95, A1c 7.8, INR 3,8, CrCl 45, Hgb 7.2');
  const risk=['a','b','c','d','d2','org','sedFit','f','g'];
  const badRisk=units.items.filter(i=>i.kind==='step'&&risk.includes(i.id)&&i.val===false).map(i=>i.id);
  const pv=PREOP_SCAN.preview(units,{});
  return{
   noneLen:none.items.length,
   noneHint:none.hints.join(' '),
   noneSrc:none.source,
   hasWt:units.items.some(i=>i.kind==='wt'),
   hasLabVal:units.items.some(i=>i.kind==='lab'),
   infoStr:units.info.join(' | '),
   hasHgbStepA:units.items.some(i=>i.key==='step:preop:a'),
   badRisk,
   pvD:pv?pv.d:null
  };
 });
 same(checks.noneLen,0,'OMS-SCAN: none must produce zero items');
 same(checks.noneSrc,'ai','OMS-SCAN: none must keep source="ai"');
 must(/none|no\b|verify/i.test(checks.noneHint),`OMS-SCAN: none missing hint: ${checks.noneHint}`);
 same(checks.hasWt,false,'unitless Weight: 82 must not create wt item');
 same(checks.hasLabVal,false,'unitless platelets/A1c, comma INR, CrCl must not create lab items');
 same(checks.hasHgbStepA,false,'unitless Hgb 7.2 must not trigger step a');
 same(checks.badRisk,[],'no Pre-op risk step may be val:false');
 must(checks.pvD!=='proceed','preview must never return proceed');

 /* Accidental leaked PHI inside OMS-SCAN still triggers #scan-phi and scrubs cleanly */
 await p.fill('#scan-in','OMS-SCAN\nDOE, JANE | DOB: 04/12/1932 | MRN: 8841209\nAge/Sex: 94M\nMeds: Eliquis 5 mg BID');
 must(await dlg(p).locator('#scan-phi').isVisible(),'#scan-phi must show on leaked PHI inside OMS-SCAN');
 await dlg(p).locator('[data-scan-strip]').click();
 const scrubbed=await p.inputValue('#scan-in');
 for(const bad of ['DOE, JANE','04/12/1932','8841209','94M'])must(!scrubbed.includes(bad),`leaked PHI survived strip: ${bad}`);
 must(/90\+M/.test(scrubbed),'94M must be capped to 90+M');
 must(await dlg(p).locator('#scan-phi').isHidden(),'#scan-phi must hide after strip');
 must(await dlg(p).locator('[data-scank="f:doac"]').getAttribute('aria-pressed')==='true','f:doac lost after strip');

 /* Plain Paste appends */
 await p.evaluate(()=>{window.__clip.read='PMH: HTN'});
 await p.click('[data-scan-paste]');
 await p.waitForTimeout(100);
 const appended=await p.inputValue('#scan-in');
 must(appended.includes('Eliquis')&&appended.includes('PMH: HTN'),'plain Paste should append');

 /* OMS-SCAN Paste replaces #scan-in cleanly and Apply wipes clipboard */
 const aiTxt='OMS-SCAN\nAge/Sex: 70M\nPlan: 2 simple extractions\nMeds: Eliquis 5 mg BID';
 await p.evaluate(t=>{window.__clip.read=t;window.__clip.writes=[]},aiTxt);
 await p.click('[data-scan-paste]');
 await p.waitForSelector('#scan-ai-note');
 same(await p.inputValue('#scan-in'),aiTxt,'OMS-SCAN Paste must replace #scan-in instead of appending');
 await p.click('[data-scan-apply]');
 await dlg(p).waitFor({state:'detached',timeout:3000});
 must(await p.evaluate(()=>window.__clip.writes.includes('')),'Apply must wipe clipboard with empty string');

 /* Repeat + Close wipes clipboard */
 await p.evaluate(t=>{window.__clip.read=t;window.__clip.writes=[];location.hash='#scan'},aiTxt);
 await dlg(p).waitFor({timeout:3000});
 await p.click('[data-scan-paste]');
 await p.waitForSelector('#scan-ai-note');
 await p.click('[data-scan-close]');
 await dlg(p).waitFor({state:'detached',timeout:3000});
 must(await p.evaluate(()=>window.__clip.writes.includes('')),'Close must wipe clipboard with empty string');

 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('5. 18-identifier HIPAA Safe Harbor scrubbing preserves clinical facts without false positives on clean acronyms, and OMS-SCAN / CT2 resist XSS and prototype pollution',async()=>{
 const p=await app({hash:'#scan',waitFor:'#scansheet'});
 const res=await p.evaluate(()=>{
  const dirty=[
   'DOE, JANE | DOB: 04/12/1932 | MRN: 8841209',
   'Dr. Robert Lee',
   'Clinic: Bayside OMS',
   'PCP: Sarah Chen',
   'Mr. John Smith',
   '123 Oak Street Apt 4B',
   'Providence, RI 02903-1142',
   'Visit: Jan 14, 2026',
   'Last lab: 14 Mar 2026',
   'DOS: 2026-11-02',
   'Prior note: 05/19/2025',
   '94M',
   'Age: 92',
   '91yo',
   'Phone: (401) 555-0199',
   'Fax: 401-555-0144',
   'Email: jane@example.com',
   'https://portal.example.org/pt/99',
   'IP: 192.168.1.44',
   'SSN: 123-45-6789',
   'Member ID: UHC994812',
   'Rx#: 5541290',
   'Device ID: SN-88412',
   'PMH: SAVR, TKA, MI 2018',
   'BP 138/84',
   'stent placed 3 weeks ago',
   'platelets 95,000 /uL',
   'Eliquis 5 mg BID',
   'Humulin 70/30',
   'Plan: 2 simple extractions'
  ].join('\n');
  const clean=PREOP_SCAN.stripPhi(dirty);
  const dClean=PREOP_SCAN.detectPhi(clean);
  const dAcronyms=PREOP_SCAN.detectPhi('PMH: SAVR, TKA, TAVR, HTN\nBP 138/84\nMI 2018');
  PREOP_SCAN.parse('CT2;ctx:__proto__=bad;f:doac(doacAg=evil,__proto__=x),<script>alert(1)</script>;alg:<img src=x onerror=alert(1)>');
  return{clean,dClean,dAcronyms,polluted:({}).bad!==undefined||Object.prototype.hasOwnProperty.call({},'bad')};
 });
 for(const tok of ['DOE, JANE','04/12/1932','8841209','Robert Lee','Bayside OMS','Sarah Chen','John Smith','123 Oak Street','Apt 4B','Providence, RI','02903-1142','Jan 14, 2026','14 Mar 2026','2026-11-02','05/19/2025','94M','Age: 92','91yo','555-0199','555-0144','jane@example.com','portal.example.org','192.168.1.44','123-45-6789','UHC994812','5541290','SN-88412']){
  must(!res.clean.includes(tok),`identifier survived stripPhi: "${tok}"`);
 }
 must(/90\+/.test(res.clean),'ages >89 must cap to 90+');
 same(res.dClean,[],'detectPhi on scrubbed output must be empty');
 for(const keep of ['SAVR','TKA','MI 2018','138/84','3 weeks ago','95,000','Eliquis','70/30','2 simple extractions']){
  must(res.clean.includes(keep),`clinical fact lost: "${keep}"`);
 }
 same(res.dAcronyms,[],'clean clinical acronyms must not trigger detectPhi');
 same(res.polluted,false,'prototype pollution detected');

 for(const xssTxt of [
  'OMS-SCAN\nMeds: Eliquis <script>alert(1)</script>\nAllergies: <img src=x onerror=alert(1)>',
  'CT2;f:doac,<script>alert(1)</script>;alg:<img src=x onerror=alert(1)>'
 ]){
  await p.fill('#scan-in',xssTxt);
  await p.waitForTimeout(80);
  const dom=await p.evaluate(()=>({scripts:document.querySelectorAll('#scansheet script').length,imgs:document.querySelectorAll('#scansheet img').length}));
  same(dom,{scripts:0,imgs:0},`XSS DOM injection for: ${xssTxt.slice(0,20)}`);
 }
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('6. General case (40 seeded realistic OMS-SCAN On-Device AI extractions + accidental leaked-PHI round-trips): scrubbing clears all PHI, Paste leaves S untouched, source is "ai", never emits No for risk steps, never previews proceed, wipes clipboard on Apply, never auto-finalizes Pre-op, enforces Unknown ≠ Proceed, and leaks zero PHI',async()=>{
 const p=await app({clipMock:true});
 const res=await p.evaluate(async()=>{
  if(typeof PREOP_SCAN.isAiOutput!=='function')return['PREOP_SCAN.isAiOutput missing'];
  let seed=2026122472;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const medPool=[
   ['Eliquis 5 mg PO BID','doac'],['warfarin 5 mg PO daily','warfarin'],['Plavix 75 mg PO daily','antiplatelet'],
   ['Prolia 60 mg SC q6mo','antires'],['Ozempic 1 mg SC weekly','glp1'],['Jardiance 10 mg PO daily','sglt2'],
   ['prednisone 10 mg PO daily','steroid'],['methimazole 10 mg PO daily','thyroid'],['Keppra 500 mg PO BID','seizure']
  ];
  const condPool=[
   ['severe aortic stenosis','cardiac'],['TAVR','ie'],['decompensated cirrhosis','liver'],
   ['COPD on home oxygen','pulm'],['pregnant 24 weeks','preg'],['myasthenia gravis','mg']
  ];
  const riskSteps=new Set(['a','b','c','d','d2','org','sedFit','f','g']);
  const errs=[];
  for(let i=0;i<40;i++){
   newPatient();home();
   const tag=String.fromCharCode(65+(i%26))+String.fromCharCode(65+Math.floor(i/26));
   const fn=`ZQXBANNER${tag}`,ln=`LASTNM${tag}`,doc=`Qxdoc${tag.toLowerCase()}`,mrn=`${9200000+i}`,phone=`(401) 555-${String(3000+i).slice(-4)}`;
   const email=`zqxpt${i}@example.org`,zip=`029${String(10+i).slice(-2)}-${1000+i}`,addr=`${100+i} Maple Ave`;
   const age=i%3===0?91+(i%11):34+(i%50);
   const dirty=[
    `${ln}, ${fn} | DOB: 03/14/${1930+(i%55)} | MRN: ${mrn}`,
    `Dr. ${doc} Stevens`,
    `Clinic: Zqxclinic${i} OMS`,
    addr,`Providence, RI ${zip}`,
    `Visit: ${pick(months)} ${1+(i%28)}, 2026`,
    `Age: ${age}`,`Phone: ${phone}`,`Email: ${email}`,
    'PMH: SAVR, TKA, MI 2018','Meds: Eliquis 5 mg BID'
   ].join('\n');
   const scrubbed=PREOP_SCAN.stripPhi(dirty);
   const remPhi=PREOP_SCAN.detectPhi(scrubbed);
   if(remPhi.length){errs.push(`case ${i}: detectPhi after scrub: ${remPhi.join(',')}`);break}
   for(const bad of [fn,ln,mrn,phone,email,zip,addr,doc,`Zqxclinic${i}`]){
    if(scrubbed.includes(bad)){errs.push(`case ${i}: leaked ${bad}`);break}
   }
   if(errs.length)break;

   const expF=new Set(),meds=[],conds=[];
   const nM=1+Math.floor(rnd()*3);
   for(let j=0;j<nM;j++){const [m,id]=pick(medPool);if(!expF.has(id)){expF.add(id);meds.push(m)}}
   const nC=1+Math.floor(rnd()*2);
   for(let j=0;j<nC;j++){const [c,id]=pick(condPool);if(!expF.has(id)){expF.add(id);conds.push(c)}}
   const ageStr=age>89?(rnd()<0.5?'90+':String(age)):String(age);
   const labs=[`INR ${(1.2+rnd()*2.8).toFixed(1)}`,`platelets ${55+Math.floor(rnd()*200)} k/uL`,`HbA1c ${(5.6+rnd()*4.2).toFixed(1)}%`,`eGFR ${25+Math.floor(rnd()*70)}`];
   const aiScan=[
    'OMS-SCAN',
    `Age/Sex: ${ageStr}${rnd()<0.5?'M':'F'}`,
    `Weight: ${52+Math.floor(rnd()*70)} kg`,
    `Plan: ${pick(['2 simple extractions','4 surgical extractions, IV sedation, elective','implant, local only'])}`,
    `Meds: ${meds.join(', ')}`,
    `Conditions: ${conds.join(', ')}`,
    `Vitals: BP ${rnd()<0.4?'184/96':'128/78'}, SpO2 ${rnd()<0.3?'90%':'97%'}`,
    `Labs: ${labs.join(', ')}`,
    'STOP-Bang: snores, tired, observed apnea',
    'Other: N/A'
   ].join('\n');

   const before=JSON.stringify(S);
   window.__clip.read=aiScan;window.__clip.writes=[];
   location.hash='#scan';
   await new Promise(r=>setTimeout(r,20));
   const pb=document.querySelector('[data-scan-paste]');
   if(!pb){errs.push(`case ${i}: #scansheet did not open`);break}
   pb.click();
   await new Promise(r=>setTimeout(r,20));
   if(JSON.stringify(S)!==before){errs.push(`case ${i}: Paste mutated S before Apply`);break}
   const parsed=document.getElementById('scansheet')._parsed;
   if(parsed.source!=='ai'){errs.push(`case ${i}: expected source=ai, got ${parsed.source}`);break}
   for(const it of parsed.items){if(it.kind==='step'&&it.mod==='preop'&&riskSteps.has(it.id)&&it.val===false){errs.push(`case ${i}: risk step ${it.id} proposed No`);break}}
   const pv=PREOP_SCAN.preview(parsed,{});
   if(!pv||pv.d==='proceed'){errs.push(`case ${i}: preview resolved to proceed/null`);break}
   for(const fid of expF){if(!parsed.items.some(it=>it.kind==='f'&&it.id===fid&&it.def===true)){errs.push(`case ${i}: missing finding ${fid}`);break}}
   const ageIt=parsed.items.find(it=>it.key==='ctx:age');
   if(age>89&&(!ageIt||ageIt.v!=='90')){errs.push(`case ${i}: age ${age} not capped to 90`);break}
   if(errs.length)break;

   document.querySelector('[data-scan-apply]').click();
   await new Promise(r=>setTimeout(r,20));
   if(!window.__clip.writes.includes('')){errs.push(`case ${i}: clipboard not wiped on Apply`);break}
   if(walk(M('preop')).out){errs.push(`case ${i}: preop auto-finalized`);break}
   const m=asmtModel();
   if(!m.od||!DISP[m.od]){errs.push(`case ${i}: invalid disposition ${m.od}`);break}
   const q=S.asmt.map(id=>fQs(FX[id]).find(x=>!x.optional)).find(Boolean);
   if(q){S.pf[q.k]='u';if(asmtModel().od==='proceed'){errs.push(`case ${i}: Unknown resolved to proceed on ${q.k}`);break}}
   const leak=JSON.stringify([S,asmtText(),soapText(),Object.entries(localStorage),Object.entries(sessionStorage),document.cookie,location.href]);
   if(leak.includes(fn)||leak.includes(ln)||leak.includes(mrn)||leak.includes(email)){errs.push(`case ${i}: PHI leaked`);break}
  }
  return errs;
 });
 same(res,[],'40 seeded OMS-SCAN round-trips');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('7. Offline #scan + OMS-SCAN + Safe Harbor scrubbing, mobile layout and WCAG AA/AAA contrast at 320 px and 390 px across light, dark and high-contrast themes with #scan-shortcut expanded',async()=>{
 const p=await app({sw:true});
 await p.evaluate(()=>navigator.serviceWorker.ready.then(r=>new Promise(k=>{const t=setInterval(()=>{if(r.active&&r.active.state==='activated'){clearInterval(t);k()}},50)})));
 down=true;
 try{
  const q=await p.context().newPage();
  q.setDefaultTimeout(5000);
  q.errs=[];q.on('pageerror',e=>q.errs.push(e.message));
  await q.goto(BASE+'#scan');
  await dlg(q).waitFor({timeout:5000});
  await q.fill('#scan-in','OMS-SCAN\nAge/Sex: 90+M\nMeds: Eliquis 5 mg BID\nConditions: severe aortic stenosis');
  await q.waitForSelector('#scan-ai-note');
  must(await dlg(q).locator('[data-scank="f:doac"]').count()===1&&await dlg(q).locator('[data-scank="f:cardiac"]').count()===1,'offline OMS-SCAN failed to parse');
  await q.fill('#scan-in','DOE, JANE | DOB: 04/12/1932\nEliquis 5 mg BID');
  await dlg(q).locator('#scan-phi [data-scan-strip]').click();
  must(await dlg(q).locator('#scan-phi').isHidden(),'offline Safe Harbor scrub failed');
  must(!q.errs.length,q.errs[0]);
 }finally{down=false}
 await p.context().close();

 const sample='OMS-SCAN\nAge/Sex: 90+M\nMeds: Eliquis 5 mg BID, Jardiance 10 mg\nConditions: severe aortic stenosis, pregnant 26 weeks';
 for(const o of [{},{dark:true},{hc:true},{hc:true,dark:true}]){
  const pg=await app({...o,hash:'#scan',waitFor:'#scansheet'}),k=JSON.stringify(o),minCR=o.hc?7:4.5;
  await pg.fill('#scan-in',sample);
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
    for(const n of root.querySelectorAll('h2,h3,h4,p,label,button,li,b,span,summary,code,textarea')){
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
 console.log(`\nAcceptance (ondevice-siri-scan): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==7?1:0);
})();
