/* OMS Compass acceptance checks: unified CT2 AI extraction, HIPAA Safe Harbor 18-identifier scrubber & 3-path Shortcut workflow (v3.71.0).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-ct2-ai-scan.cjs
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
 if(o.openMock){
  await p.addInitScript(()=>{
   window.__opened=[];
   window.open=(u,t,f)=>{window.__opened.push({u:String(u||''),t:String(t||''),f:String(f||'')});return null};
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

test('1. HIPAA Safe Harbor (18-identifier) detection & scrubbing removes EHR banners, names, providers, clinics, addresses, ZIPs, calendar dates, ages >89 (capped to 90+), phones, fax, email, URLs, IPs, SSNs, and account/policy/Rx/device IDs while preserving clinical facts and avoiding false positives on clean acronyms',async()=>{
 const p=await app();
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
  const dDirty=PREOP_SCAN.detectPhi(dirty);
  const clean=PREOP_SCAN.stripPhi(dirty);
  const dClean=PREOP_SCAN.detectPhi(clean);
  const dAcronyms=PREOP_SCAN.detectPhi('PMH: SAVR, TKA, TAVR, HTN\nBP 138/84\nMI 2018');
  return{dDirty,clean,dClean,dAcronyms};
 });
 must(res.dDirty.length>=4,`expected broad PHI detections on dirty sample, got ${JSON.stringify(res.dDirty)}`);
 const dStr=res.dDirty.join(' | ');
 for(const re of [/name|banner/i,/date|dob/i,/90|age/i,/address|zip/i,/mrn|id/i,/url|ip|email|phone|fax|ssn/i]){
  must(re.test(dStr),`detectPhi missing category ${re} in ${dStr}`);
 }
 const badTokens=[
  'DOE, JANE','04/12/1932','8841209','Robert Lee','Bayside OMS','Sarah Chen','John Smith',
  '123 Oak Street','Apt 4B','Providence, RI','02903-1142','Jan 14, 2026','14 Mar 2026',
  '2026-11-02','05/19/2025','94M','Age: 92','91yo','555-0199','555-0144','jane@example.com',
  'portal.example.org','192.168.1.44','123-45-6789','UHC994812','5541290','SN-88412'
 ];
 for(const tok of badTokens){
  must(!res.clean.includes(tok),`identifier survived stripPhi: "${tok}" in:\n${res.clean}`);
 }
 must(/90\+/.test(res.clean),`expected >89 ages capped to 90+ in:\n${res.clean}`);
 same(res.dClean,[],'detectPhi on scrubbed output must be empty');
 const keepTokens=['SAVR','TKA','MI 2018','138/84','3 weeks ago','95,000','Eliquis','70/30','2 simple extractions'];
 for(const tok of keepTokens){
  must(res.clean.includes(tok),`clinical fact lost during stripPhi: "${tok}" in:\n${res.clean}`);
 }
 same(res.dAcronyms,[],'clean clinical acronyms must not trigger detectPhi');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('2. Strict CT2 parser imports standalone and prose-wrapped AI extractions into AI-badged proposals across ctx, findings with presets, unit-checked labs, STOP-Bang, positive Pre-op steps, and allergies without mutating S before Apply or auto-finalizing Pre-op',async()=>{
 const p=await app({hash:'#scan',waitFor:'#scansheet'});
 const prose='Here is the extraction:\n**`CT2;ctx:age=72,wt=82kg,proc=high,anes=sed,urg=el;f:doac(doacAg=api),cardiac(cvType=unstable,cvHf=y),ie(ieHi=y),liver(lvDec=y);lab:inr=2.8,plt=95k,a1c=7.8%,egfr=42;sb:s,p,a,g;preop:a,b,c,e,org,g;alg:Penicillin (hives),Latex`**\nNo anticoagulants were missed.';
 const direct='CT2;ctx:age=72,wt=82kg,proc=high,anes=sed,urg=el;f:doac(doacAg=api),cardiac(cvType=unstable,cvHf=y),ie(ieHi=y),liver(lvDec=y);lab:inr=2.8,plt=95k,a1c=7.8%,egfr=42;sb:s,p,a,g;preop:a,b,c,e,org,g;alg:Penicillin (hives),Latex';
 const unit=await p.evaluate(([prose,direct])=>{
  if(typeof PREOP_SCAN.parseCt2!=='function'||typeof PREOP_SCAN.isCt2!=='function')return{missing:true};
  const a=PREOP_SCAN.parseCt2(direct);
  const b=PREOP_SCAN.parse(prose);
  const c90=PREOP_SCAN.parseCt2('CT2;ctx:age=90+');
  const age90=c90.items.find(i=>i.key==='ctx:age');
  return{
   missing:false,
   isProse:PREOP_SCAN.isCt2(prose),
   isPlain:PREOP_SCAN.isCt2('Eliquis 5 mg BID'),
   sameKeys:JSON.stringify(a.items.map(i=>i.key).sort())===JSON.stringify(b.items.map(i=>i.key).sort()),
   sameSrc:a.source==='ct2'&&b.source==='ct2',
   age90:age90?{v:age90.v,note:age90.note}:null
  };
 },[prose,direct]);
 same(unit.missing,false,'PREOP_SCAN.parseCt2 / isCt2 missing');
 same(unit.isProse,true,'isCt2 must detect prose-wrapped CT2 line');
 same(unit.isPlain,false,'isCt2 must be false on ordinary text');
 same(unit.sameKeys,true,'prose-wrapped CT2 must match standalone CT2 items exactly (prose ignored)');
 same(unit.sameSrc,true,'source must be "ct2"');
 must(unit.age90&&unit.age90.v==='90'&&/safe harbor|90\+/i.test(unit.age90.note||''),`ctx:age=90+ mismatch: ${JSON.stringify(unit.age90)}`);

 await p.fill('#scan-in',prose);
 await p.waitForSelector('#scan-ai-note');
 const before=await p.evaluate(()=>({
  aiNote:document.getElementById('scan-ai-note')?.textContent||'',
  itemsText:document.getElementById('scan-results')?.textContent||'',
  pv:document.getElementById('scan-preview')?.textContent||'',
  asmtLen:(S.asmt||[]).length,
  wt:S.wt
 }));
 must(/AI-extracted/i.test(before.aiNote),'#scan-ai-note missing AI-extracted warning');
 must(/AI-extracted\s*[—-]\s*verify/i.test(before.itemsText),'proposal items missing "AI-extracted — verify" badge/note');
 must(/defer/i.test(before.pv),'preview must show defer for unstable cardiac');
 same(before.asmtLen,0,'S.asmt mutated before Apply');
 must(before.wt==null,'S.wt mutated before Apply');

 await p.click('[data-scan-apply]');
 await dlg(p).waitFor({state:'detached',timeout:3000});
 const after=await p.evaluate(()=>({
  asmt:[...(S.asmt||[])].sort(),
  pf:{
   age:S.pf.age,proc:S.pf.proc,anes:S.pf.anes,urg:S.pf.urg,
   doacAg:S.pf.doacAg,cvType:S.pf.cvType,cvHf:S.pf.cvHf,ieHi:S.pf.ieHi,lvDec:S.pf.lvDec,
   inr:S.pf.inr,plt:S.pf.plt,pltU:S.pf.pltU,a1c:S.pf.a1c,a1cU:S.pf.a1cU,egfr:S.pf.egfr
  },
  wt:S.wt,
  sb:{s:S.inp.preop?.sb_s,p:S.inp.preop?.sb_p,a:S.inp.preop?.sb_a,g:S.inp.preop?.sb_g,touched:S.inp.preop?.sbTouched},
  steps:S.scan?.mods?.preop||{},
  out:walk(M('preop')).out
 }));
 for(const id of ['doac','cardiac','ie','liver','inr','plt','a1c','renal','allergy']){
  must(after.asmt.includes(id),`missing applied finding ${id} in ${JSON.stringify(after.asmt)}`);
 }
 same(after.pf,{
  age:'72',proc:'high',anes:'sed',urg:'el',
  doacAg:'api',cvType:'unstable',cvHf:'y',ieHi:'y',lvDec:'y',
  inr:'2.8',plt:'95',pltU:'k',a1c:'7.8',a1cU:'pct',egfr:'42'
 },'applied S.pf mismatch');
 same(after.wt,82,'applied S.wt mismatch');
 same(after.sb,{s:true,p:true,a:true,g:true,touched:undefined},'STOP-Bang prefill must not set sbTouched');
 for(const sid of ['a','b','c','e','org','g']){
  same(after.steps[sid]?.v,true,`missing preop step ${sid}=true`);
 }
 must(!after.out,'Pre-op must never auto-finalize on Apply');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('3. CT2 safety, unit, and input-hardening invariants: never emits No for risk steps, refuses unitless weight/plt/a1c, comma decimals and CrCl, handles CT2;none and malformed codes, prevents prototype pollution and XSS injection, and preview never returns proceed',async()=>{
 const p=await app({hash:'#scan',waitFor:'#scansheet'});
 const r=await p.evaluate(()=>{
  if(typeof PREOP_SCAN.parseCt2!=='function')return{missing:true};
  const neg=PREOP_SCAN.parseCt2('CT2;preop:a0,b0,c0,d0,d20,org0,sedFit0,f0,g0,e0');
  const risk=['a','b','c','d','d2','org','sedFit','f','g'];
  const badRisk=neg.items.filter(i=>i.kind==='step'&&risk.includes(i.id)&&i.val===false).map(i=>i.id);
  const eStep=neg.items.find(i=>i.key==='step:preop:e');

  const units=PREOP_SCAN.parseCt2('CT2;ctx:wt=82;lab:plt=95,a1c=7.8,inr=3,8,crcl=45');
  const hasWt=units.items.some(i=>i.kind==='wt');
  const hasLabVal=units.items.some(i=>i.kind==='lab');
  const infoStr=units.info.join(' | ');

  const none=PREOP_SCAN.parseCt2('CT2;none');
  const garbled=PREOP_SCAN.parseCt2('CT2;garbage:::123');

  const evil=PREOP_SCAN.parseCt2('CT2;ctx:__proto__=bad,evil=1;f:nonexistent,doac(doacAg=evil,__proto__=x),<script>alert(1)</script>;alg:<img src=x onerror=alert(1)>');
  const doacItem=evil.items.find(i=>i.key==='f:doac');
  const pv=PREOP_SCAN.preview(evil,{});
  return{
   missing:false,
   badRisk,
   eVal:eStep?eStep.val:null,
   hasWt,hasLabVal,infoStr,
   noneLen:none.items.length,noneHint:none.hints.join(' '),
   garbLen:garbled.items.length,garbHint:garbled.hints.join(' '),
   polluted:({}).bad!==undefined||Object.prototype.hasOwnProperty.call({},'bad'),
   hasNonexistent:evil.items.some(i=>i.id==='nonexistent'),
   doacPreset:doacItem?doacItem.preset:null,
   pvD:pv?pv.d:null
  };
 });
 same(r.missing,false,'PREOP_SCAN.parseCt2 missing');
 same(r.badRisk,[],'CT2 must never emit val:false for Pre-op risk steps');
 same(r.eVal,false,'CT2 preop:e0 must be allowed as val:false');
 same(r.hasWt,false,'unitless wt=82 must not produce wt item');
 same(r.hasLabVal,false,'unitless plt/a1c, comma decimal INR, and CrCl must not produce lab items');
 for(const re of [/weight|wt/i,/plt|platelet/i,/a1c/i,/comma|decimal|3,8/i,/crcl/i]){
  must(re.test(r.infoStr),`missing unit/refusal note ${re} in: ${r.infoStr}`);
 }
 same(r.noneLen,0,'CT2;none must yield zero items');
 must(/none|no\b|nothing|verify/i.test(r.noneHint),`CT2;none missing safe hint: ${r.noneHint}`);
 same(r.garbLen,0,'malformed CT2 must yield zero items');
 must(r.garbHint.length>0,'malformed CT2 must yield safe guidance hint');
 same(r.polluted,false,'prototype pollution detected');
 same(r.hasNonexistent,false,'unknown finding ID must be dropped');
 same(r.doacPreset,{},'invalid doacAg preset and __proto__ must be dropped');
 must(r.pvD&&r.pvD!=='proceed',`preview must never return proceed, got ${r.pvD}`);

 await p.fill('#scan-in','CT2;f:doac,<script>alert(1)</script>;alg:<img src=x onerror=alert(1)>');
 await p.waitForTimeout(100);
 const xss=await p.evaluate(()=>({
  scripts:document.querySelectorAll('#scansheet script').length,
  imgs:document.querySelectorAll('#scansheet img').length
 }));
 same(xss,{scripts:0,imgs:0},'DOM XSS injection inside #scansheet');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('4. Safe-Harbor-gated in-app Claude handoff (#scan-claude) starts collapsed, blocks sending until identifiers are scrubbed and visually confirmed, resets confirmation on edits, copies/opens zero-PHI prompt, and CT2 Paste replaces text cleanly while plain Paste still appends',async()=>{
 const p=await app({hash:'#scan',waitFor:'#scansheet',clipMock:true,openMock:true});
 const initOpen=await p.evaluate(()=>{const d=document.getElementById('scan-claude');return d?d.open:null});
 same(initOpen,false,'#scan-claude must exist and start collapsed');
 await p.click('#scan-claude summary');

 /* Empty text: buttons disabled */
 const emptyDis=await p.evaluate(()=>({
  open:!!document.querySelector('[data-scan-claude-open]')?.disabled,
  copy:!!document.querySelector('[data-scan-claude-copy]')?.disabled
 }));
 same(emptyDis,{open:true,copy:true},'Claude buttons must be disabled when #scan-in is empty');

 /* Dirty PHI: buttons stay disabled even if trying to click visual-check toggle */
 await p.fill('#scan-in','DOE, JANE\nDOB: 04/12/1954\nMeds: Eliquis 5 mg BID');
 const dirty=await p.evaluate(()=>{
  const chk=document.querySelector('[data-scan-sh-ok]');
  if(chk)chk.click();
  return{
   status:document.getElementById('scan-sh-status')?.textContent||'',
   open:!!document.querySelector('[data-scan-claude-open]')?.disabled,
   copy:!!document.querySelector('[data-scan-claude-copy]')?.disabled,
   chkPressed:chk?.getAttribute('aria-pressed')
  };
 });
 must(/identifier|blocked|scrub/i.test(dirty.status),`expected PHI warning in #scan-sh-status: ${dirty.status}`);
 same(dirty.open,true,'open button must stay disabled with PHI present');
 same(dirty.copy,true,'copy button must stay disabled with PHI present');

 /* Scrub PHI: buttons STILL disabled until visual check ticked */
 await p.locator('#scan-phi [data-scan-strip]').click();
 const afterScrub=await p.evaluate(()=>({
  phiHidden:!!document.getElementById('scan-phi')?.hidden,
  open:!!document.querySelector('[data-scan-claude-open]')?.disabled,
  copy:!!document.querySelector('[data-scan-claude-copy]')?.disabled,
  chkPressed:document.querySelector('[data-scan-sh-ok]')?.getAttribute('aria-pressed')
 }));
 same(afterScrub,{phiHidden:true,open:true,copy:true,chkPressed:'false'},'after scrub, buttons must stay disabled until visual check is confirmed');

 /* Tick visual check -> enabled; edit #scan-in -> automatically resets to false & re-disabled */
 await p.click('[data-scan-sh-ok]');
 same(await p.evaluate(()=>({
  chk:document.querySelector('[data-scan-sh-ok]')?.getAttribute('aria-pressed'),
  open:!!document.querySelector('[data-scan-claude-open]')?.disabled,
  copy:!!document.querySelector('[data-scan-claude-copy]')?.disabled
 })),{chk:'true',open:false,copy:false},'visual check must enable Claude buttons');

 await p.fill('#scan-in',(await p.inputValue('#scan-in'))+'\nPlan: 2 simple extractions');
 same(await p.evaluate(()=>({
  chk:document.querySelector('[data-scan-sh-ok]')?.getAttribute('aria-pressed'),
  open:!!document.querySelector('[data-scan-claude-open]')?.disabled,
  copy:!!document.querySelector('[data-scan-claude-copy]')?.disabled
 })),{chk:'false',open:true,copy:true},'editing #scan-in must reset Safe Harbor confirmation');

 /* Re-tick, copy prompt, and open Claude */
 await p.click('[data-scan-sh-ok]');
 await p.evaluate(()=>{window.__clip.writes=[];window.__opened=[]});
 await p.click('[data-scan-claude-copy]');
 await p.waitForTimeout(100);
 const cpRes=await p.evaluate(()=>({writes:[...window.__clip.writes],msg:document.getElementById('scan-msg')?.textContent||''}));
 must(cpRes.writes.length===1&&/CT2;/.test(cpRes.writes[0])&&/Eliquis/.test(cpRes.writes[0]),'copy must write CT2 prompt + scrubbed clinical text');
 must(!/DOE, JANE|04\/12\/1954/.test(cpRes.writes[0]),'PHI leaked into copied Claude prompt');
 must(/copied/i.test(cpRes.msg),`expected copy confirmation in #scan-msg: ${cpRes.msg}`);

 await p.evaluate(()=>{window.__clip.writes=[];window.__opened=[]});
 await p.click('[data-scan-claude-open]');
 await p.waitForTimeout(100);
 const opRes=await p.evaluate(()=>({opened:[...window.__opened],writes:[...window.__clip.writes]}));
 same(opRes.opened.length,1,'window.open must be called once');
 must(opRes.opened[0].u.startsWith('https://claude.ai/new')&&opRes.opened[0].u.length<=6000,`unexpected Claude URL: ${opRes.opened[0].u.slice(0,120)}`);
 must(!/DOE%2C%20JANE|DOE, JANE|04%2F12%2F1954|04\/12\/1954/.test(decodeURIComponent(opRes.opened[0].u)),'PHI leaked into Claude URL');
 must(opRes.writes.length===1&&/CT2;/.test(opRes.writes[0]),'open Claude must also copy prompt');

 /* Plain non-CT2 Paste still appends */
 await p.evaluate(()=>{window.__clip.read='PMH: HTN'});
 await p.click('[data-scan-paste]');
 await p.waitForTimeout(100);
 const appended=await p.inputValue('#scan-in');
 must(appended.includes('Eliquis')&&appended.includes('PMH: HTN'),'plain non-CT2 paste should append to existing text');

 /* CT2 Paste replaces #scan-in cleanly, then Apply wipes clipboard */
 const ct2='CT2;ctx:age=70,proc=low;f:doac(doacAg=api);preop:c';
 await p.evaluate(t=>{window.__clip.read=t;window.__clip.writes=[]},ct2);
 await p.click('[data-scan-paste]');
 await p.waitForSelector('#scan-ai-note');
 same(await p.inputValue('#scan-in'),ct2,'CT2 paste must replace #scan-in instead of appending');
 await p.click('[data-scan-apply]');
 await dlg(p).waitFor({state:'detached',timeout:3000});
 must(await p.evaluate(()=>window.__clip.writes.includes('')),'Apply after CT2 paste must wipe clipboard');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('5. Unified iPhone Shortcut setup guide (#scan-shortcut) starts collapsed, covers On-Device Vision, iOS 26 Use Model (On-Device), Consumer Claude Safe Harbor, and HIPAA-BAA Claude API, and copies both #scan link and compact CT2 prompt',async()=>{
 const p=await app({hash:'#scan',waitFor:'#scansheet',clipMock:true});
 const initOpen=await p.evaluate(()=>{const d=document.getElementById('scan-shortcut');return d?d.open:null});
 same(initOpen,false,'#scan-shortcut must exist and start collapsed');
 await p.click('#scan-shortcut summary');
 const info=await p.evaluate(()=>({
  open:document.getElementById('scan-shortcut').open,
  txt:document.getElementById('scan-shortcut').textContent||'',
  prompt:PREOP_SCAN.CT2_PROMPT||''
 }));
 same(info.open,true,'#scan-shortcut did not expand');
 for(const re of [
  /Take Photo/i,/Extract Text from Image/i,/Copy to Clipboard/i,/Open URLs/i,/#scan/i,
  /not save to (?:Camera Roll|Photos)|never saved to Photos/i,
  /Use Model/i,/On-Device/i,/Safe Harbor/i,/BAA/i,/Claude API/i
 ]){
  must(re.test(info.txt),`Shortcut guide missing ${re}`);
 }
 must(info.prompt.length>100&&info.prompt.length<=2500,`CT2_PROMPT length out of range: ${info.prompt.length}`);
 must(/CT2;/.test(info.prompt)&&/unknown|unseen/i.test(info.prompt)&&/identifier|name|dob|mrn|90\+/i.test(info.prompt),'CT2_PROMPT missing required safety instructions');

 await p.evaluate(()=>{window.__clip.writes=[]});
 await p.click('[data-scan-copylink]');
 await p.waitForTimeout(100);
 same(await p.evaluate(()=>window.__clip.writes),[BASE+'#scan'],'Copy #scan link must copy exact zero-PHI URL');

 await p.evaluate(()=>{window.__clip.writes=[]});
 await p.click('[data-scan-copyprompt]');
 await p.waitForTimeout(100);
 const pr=await p.evaluate(()=>({writes:[...window.__clip.writes],msg:document.getElementById('scan-msg')?.textContent||''}));
 same(pr.writes,[info.prompt],'Copy AI CT2 prompt must copy PREOP_SCAN.CT2_PROMPT verbatim');
 must(/copied/i.test(pr.msg),`Copy AI CT2 prompt should confirm in #scan-msg: ${pr.msg}`);
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('6. General case (40 seeded dirty-EHR → Safe Harbor scrub → CT2 round-trips): scrubbing clears all PHI, CT2 paste preserves S before Apply, never emits No for risk steps, never returns proceed in preview, wipes clipboard on Apply, delivers valid disposition, enforces Unknown ≠ Proceed, and leaks zero PHI',async()=>{
 const p=await app({clipMock:true});
 const res=await p.evaluate(async()=>{
  if(typeof PREOP_SCAN.parseCt2!=='function')return['PREOP_SCAN.parseCt2 missing'];
  let seed=2026122471;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const fPool=[
   ['doac','doac(doacAg=api)'],['warfarin','warfarin'],['antiplatelet','antiplatelet(apReg=dual)'],
   ['antires','antires'],['glp1','glp1'],['sglt2','sglt2(sgAg=std)'],['steroid','steroid(stAI=y)'],
   ['ie','ie(ieHi=y)'],['cardiac','cardiac(cvType=unstable,cvHf=y)'],['pulm','pulm(puStatus=acute)'],
   ['liver','liver(lvDec=y)'],['preg','preg(pgTri=t2)'],['thyroid','thyroid(thType=hyper,thCtrl=n)'],
   ['scd','scd(scCrisis=y)'],['anemia','anemia(anSev=y)'],['seizure','seizure(szCtrl=n)'],
   ['substance','substance(suNow=y,suType=stim)'],['mh','mh'],['bleeddx','bleeddx']
  ];
  const riskSteps=new Set(['a','b','c','d','d2','org','sedFit','f','g']);
  const errs=[];
  for(let i=0;i<40;i++){
   newPatient();home();
   const tag=String.fromCharCode(65+(i%26))+String.fromCharCode(65+Math.floor(i/26));
   const fn=`ZQXBANNER${tag}`,ln=`LASTNM${tag}`,doc=`Qxdoc${tag.toLowerCase()}`,mrn=`${9100000+i}`,phone=`(401) 555-${String(2000+i).slice(-4)}`;
   const email=`zqxpt${i}@example.org`,zip=`029${String(10+i).slice(-2)}-${1000+i}`,addr=`${100+i} Maple Ave`;
   const age=i%3===0?90+(i%12):32+(i%55);
   const dirty=[
    `${ln}, ${fn} | DOB: 03/14/${1930+(i%55)} | MRN: ${mrn}`,
    `Dr. ${doc} Stevens`,
    `Clinic: Zqxclinic${i} OMS`,
    `${addr}`,
    `Providence, RI ${zip}`,
    `Visit: ${pick(months)} ${1+(i%28)}, 2026`,
    `Age: ${age}`,
    `Phone: ${phone}`,
    `Email: ${email}`,
    'PMH: SAVR, TKA, MI 2018',
    'Meds: Eliquis 5 mg BID'
   ].join('\n');
   const scrubbed=PREOP_SCAN.stripPhi(dirty);
   const remPhi=PREOP_SCAN.detectPhi(scrubbed);
   if(remPhi.length){errs.push(`case ${i}: detectPhi after scrub: ${remPhi.join(',')}`);break}
   for(const bad of [fn,ln,mrn,phone,email,zip,addr,doc,`Zqxclinic${i}`]){
    if(scrubbed.includes(bad)){errs.push(`case ${i}: leaked ${bad} after scrub`);break}
   }
   if(errs.length)break;
   if(age>89&&!/90\+/.test(scrubbed)){errs.push(`case ${i}: age ${age} not capped to 90+`);break}

   const chosen=[];const used=new Set();const nF=2+Math.floor(rnd()*4);
   for(let j=0;j<nF;j++){const pair=pick(fPool);if(!used.has(pair[0])){used.add(pair[0]);chosen.push(pair)}}
   const labs=[];
   if(rnd()<0.7)labs.push(`inr=${(1.1+rnd()*3.1).toFixed(1)}`);
   if(rnd()<0.7)labs.push(`plt=${40+Math.floor(rnd()*220)}k`);
   if(rnd()<0.6)labs.push(`a1c=${(5.5+rnd()*4.5).toFixed(1)}%`);
   if(rnd()<0.6)labs.push(`egfr=${20+Math.floor(rnd()*80)}`);
   const sb=['s','t','o','p','b','a','n','g'].filter(()=>rnd()<0.45);
   const preop=['a0','c0','g0','d0','f0'];
   if(rnd()<0.5)preop.push('a');
   if(rnd()<0.5)preop.push('c');
   if(rnd()<0.4)preop.push('e');
   const ct2=`CT2;ctx:age=${age>89?'90+':age},wt=${50+Math.floor(rnd()*75)}kg,proc=${pick(['low','high','major'])},anes=${pick(['la','sed','ga'])},urg=${pick(['el','urg'])};f:${chosen.map(x=>x[1]).join(',')};${labs.length?'lab:'+labs.join(',')+';':''}${sb.length?'sb:'+sb.join(',')+';':''}preop:${preop.join(',')}`;

   const before=JSON.stringify(S);
   window.__clip.read=ct2;window.__clip.writes=[];
   location.hash='#scan';
   await new Promise(r=>setTimeout(r,20));
   const pb=document.querySelector('[data-scan-paste]');
   if(!pb){errs.push(`case ${i}: #scansheet did not open`);break}
   pb.click();
   await new Promise(r=>setTimeout(r,20));
   if(JSON.stringify(S)!==before){errs.push(`case ${i}: CT2 paste mutated S before Apply`);break}
   const parsed=document.getElementById('scansheet')._parsed;
   if(parsed.source!=='ct2'){errs.push(`case ${i}: expected source=ct2`);break}
   for(const it of parsed.items){if(it.kind==='step'&&it.mod==='preop'&&riskSteps.has(it.id)&&it.val===false){errs.push(`case ${i}: risk step ${it.id} proposed No`);break}}
   const pv=PREOP_SCAN.preview(parsed,{});
   if(!pv||pv.d==='proceed'){errs.push(`case ${i}: preview resolved to proceed/null`);break}
   for(const [fid] of chosen){if(!parsed.items.some(it=>it.kind==='f'&&it.id===fid&&it.def===true)){errs.push(`case ${i}: missing finding ${fid}`);break}}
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
 same(res,[],'40 seeded Safe Harbor + CT2 round-trips');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('7. Offline #scan + CT2 + Safe Harbor scrubbing, mobile layout and WCAG AA/AAA contrast at 320 px and 390 px across light, dark and high-contrast themes with both #scan-shortcut and #scan-claude expanded (disabled and enabled buttons)',async()=>{
 const p=await app({sw:true});
 await p.evaluate(()=>navigator.serviceWorker.ready.then(r=>new Promise(k=>{const t=setInterval(()=>{if(r.active&&r.active.state==='activated'){clearInterval(t);k()}},50)})));
 down=true;
 try{
  const q=await p.context().newPage();
  q.setDefaultTimeout(5000);
  q.errs=[];q.on('pageerror',e=>q.errs.push(e.message));
  await q.goto(BASE+'#scan');
  await dlg(q).waitFor({timeout:5000});
  await q.fill('#scan-in','CT2;ctx:age=68,proc=high;f:doac(doacAg=api),cardiac(cvType=unstable);preop:a,c');
  await q.waitForSelector('#scan-ai-note');
  must(await dlg(q).locator('[data-scank="f:doac"]').count()===1&&await dlg(q).locator('[data-scank="f:cardiac"]').count()===1,'offline CT2 failed to parse');
  await q.fill('#scan-in','DOE, JANE | DOB: 04/12/1932\nEliquis 5 mg BID');
  await dlg(q).locator('#scan-phi [data-scan-strip]').click();
  must(await dlg(q).locator('#scan-phi').isHidden(),'offline Safe Harbor scrub failed');
  must(!q.errs.length,q.errs[0]);
 }finally{down=false}
 await p.context().close();

 const sample='Active Meds: Eliquis 5 mg BID, Jardiance 10 mg\nPMH: severe aortic stenosis, pregnant 26 weeks';
 const checkLayoutContrast=(pg,w,minCR)=>pg.evaluate(([w,minCR])=>{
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

 for(const o of [{},{dark:true},{hc:true},{hc:true,dark:true}]){
  const pg=await app({...o,hash:'#scan',waitFor:'#scansheet'}),k=JSON.stringify(o),minCR=o.hc?7:4.5;
  await pg.fill('#scan-in',sample);
  await pg.click('#scan-shortcut summary');
  await pg.click('#scan-claude summary');
  for(const w of [320,390]){
   await pg.setViewportSize({width:w,height:740});
   const badDis=await checkLayoutContrast(pg,w,minCR);
   must(!badDis.length,`${k} ${w}px (disabled Claude btns): ${[...new Set(badDis)].slice(0,5).join('; ')}`);
  }
  await pg.click('[data-scan-sh-ok]');
  for(const w of [320,390]){
   await pg.setViewportSize({width:w,height:740});
   const badEn=await checkLayoutContrast(pg,w,minCR);
   must(!badEn.length,`${k} ${w}px (enabled Claude btns): ${[...new Set(badEn)].slice(0,5).join('; ')}`);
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
 console.log(`\nAcceptance (ct2-ai-scan): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==7?1:0);
})();
