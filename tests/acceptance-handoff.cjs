/* OMS Compass acceptance checks: Transfer summary (#3) + Consult (5 Cs) & shift handoff (I-PASS) (#4).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-handoff.cjs
   Serves the repository on a local http server; every outside request is blocked. */
const path=require('path'),fs=require('fs'),http=require('http');const {chromium,devices}=require('playwright');
const ROOT=path.resolve(__dirname,'..'),T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',webmanifest:'application/manifest+json',shortcut:'application/octet-stream'};
const must=(c,m)=>{if(!c)throw new Error(m)};
const same=(a,b,m)=>must(JSON.stringify(a)===JSON.stringify(b),m+': got '+JSON.stringify(a)+', expected '+JSON.stringify(b));
const tests=[];const test=(name,fn)=>tests.push([name,fn]);
let browser,BASE,down=false;

async function app(o={}){
 const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1,serviceWorkers:o.sw?'allow':'block',colorScheme:o.dark?'dark':'light',timezoneId:'America/New_York',acceptDownloads:true});
 const p=await c.newPage();p.setDefaultTimeout(5000);p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
 await p.route(/^https?:\/\//,r=>new URL(r.request().url()).hostname!=='127.0.0.1'?r.abort():r.continue());
 await p.goto(BASE+'manifest.webmanifest');
 await p.evaluate(o=>{
  localStorage.setItem('omsCompassAck','1');
  localStorage.setItem('oms_compass_practice_mode',o.mode||'colleague');
  if(o.oncall)localStorage.setItem('omsCompassOnCall','1');
  if(o.staff)localStorage.setItem('oms_compass_staff',o.staff);
  if(o.office){
   localStorage.setItem('oms_compass_practice',JSON.stringify({n:'Harbor OMS',fax:'4015550198'}));
   localStorage.setItem('compass-office-ph','4015550199');
  }
 },{mode:o.mode,oncall:o.oncall,staff:o.staff,office:o.office});
 await p.goto(BASE);
 if(o.staff==='sos')await p.waitForSelector('#sosrun');
 else if(o.staff==='1')await p.waitForSelector('.staffhome');
 else await p.waitForSelector('#in-q');
 await stub(p);
 return p;
}
const stub=p=>p.evaluate(()=>{
 window.__c=null;window.__printed=0;
 Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:t=>{window.__c=t;return Promise.resolve()}}});
 window.print=()=>{window.__printed=(window.__printed||0)+1};
});

/* Contract:
   State: S.hf (memory only). Panel: <section class="box inner cn" id="handoff" aria-labelledby="hf-h"> with #hf-h.
   Eligibility:
   - HF_TR_ALL: ['infection','dns','pedinf','salivary','bleed'] -> [data-hf="open"] on every w.out and w.unk (on-call off or on).
   - HF_TR_URG: ['ods','jawom','mucran','trauma','mandfx','lac','dentotrauma','lacx','htn'] -> [data-hf="open"] on urgent w.out (off or on).
   - HF_OC_MODS: ['trauma','lac','mandfx','dentotrauma','infection','dns','bleed','pedinf','salivary'] -> on-call ON gives [data-hf="open"] on every w.out || w.unk with 3 modes.
   - Non-on-call urgent cards (ods, jawom, mucran, lacx, htn) never render [data-hfmode] and always open in transfer mode.
   - Home #ocq (on-call ON only): adds [data-view="handoff"] opening view('handoff') defaulting to ipass.
   Unified airway/instability trigger: air==='t', live S.ca.air==='c', sev==='u', exam in [strid,drool,voice,fom],
   any of the 19 URG_AIR outcomes, or Unknown on any of the 19 AIR_UNK questions.
   Transfer mode shows AIR_WARN; in-hospital ipass/consult show AIR_WARN_HOSP; tr=car is disabled & cleared whenever triggered. */
const TR_ALL=['infection','dns','pedinf','salivary','bleed'];
const TR_URG=['ods','jawom','mucran','trauma','mandfx','lac','dentotrauma','lacx','htn'];
const OC_MODS=['trauma','lac','mandfx','dentotrauma','infection','dns','bleed','pedinf','salivary'];
const NON_OC_URG=TR_URG.filter(x=>!OC_MODS.includes(x));
const NON_ELIG=['preop','implant','extraction','calltri','tmd','biopsy','ao','nerve','oac','dm','renal','tori'];
const AIR_WARN='Airway threat or unstable patient: call 911 / EMS — do not send by private car or lay flat for imaging.';
const AIR_WARN_HOSP='Airway threat or unstable patient: secure airway / escalate immediately — do not lay patient flat for imaging.';
const URG_AIR=['infection.oER','dns.oAir','dns.oNoCT','dns.oNec','pedinf.oHosp','salivary.oED','mucran.oAir','bleed.oEr','trauma.oAtls','trauma.oCanth','mandfx.oAir','dentotrauma.oFace','lacx.oMet','lacx.oLast','htn.oEr','jawom.oED','lac.oBig','ods.oED','calltri.o911'];
const AIR_UNK=['dns.a','dns.b','infection.a','infection.b','pedinf.a','salivary.a','bleed.a','trauma.a','trauma.b','mandfx.a','dentotrauma.a','mucran.r','jawom.a','lac.a','lacx.b','lacx.c','ods.a','htn.a','calltri.a'];
const AIR_EXAM=['strid','drool','voice','fom'];
const SINGLE_TRANSFER=['sev','tr','air','img','npo','call'];
const SINGLE_IPASS=['sev','where','air','img','npo','syn'];
const SINGLE_CONSULT=['role','where','sev','air','img','npo','ask','syn'];
const IPASS_HEADS=['I — Illness severity:','P — Patient summary:','A — Action list:','S — Situational awareness & contingency:','S — Synthesis by receiver:'];
const CONSULT_HEADS=['1. Contact:','2. Communicate:','3. Core question:','4. Collaboration:','5. Closing the loop:'];
const SRC_URLS={
 nejm:'https://pubmed.ncbi.nlm.nih.gov/25372088/',
 ped:'https://pubmed.ncbi.nlm.nih.gov/22232313/',
 kessler:'https://pubmed.ncbi.nlm.nih.gov/22905961/'
};

const flat=t=>String(t||'').replace(/[‘’]/g,"'").replace(/\s+/g,' ').trim();
const count=(t,s)=>String(t||'').split(s).length-1;
const answer=(p,m,a)=>p.evaluate(([m,a])=>{open(m);S.ans[m]=a;refresh()},[m,a]);
const show=async p=>{if(!await p.locator('#handoff').count())await p.click('[data-hf="open"]');await p.waitForSelector('#handoff')};
const note=p=>p.evaluate(()=>document.querySelector('#hf-note').textContent);
const copied=async p=>{await p.evaluate(()=>{window.__c=null});await p.click('#handoff [data-hf="copy"]');await p.waitForFunction(()=>window.__c!==null);return p.evaluate(()=>window.__c)};
const routes=(p,m)=>p.evaluate(m=>{const x=M(m),out=[];(function go(id,ans,asked){const n=x.nodes[id];if(!n)return;if(n.note)return go(n.next,ans,asked);if(n.out)return out.push({ans,asked,id,out:n.out,tone:n.tone||'',ex:n.ex||''});go(n.yes,{...ans,[id]:true},[...asked,[n.q,'Yes']]);go(n.no,{...ans,[id]:false},[...asked,[n.q,'No']])})(x.start,{},[]);return out},m);
const reach=(p,m)=>p.evaluate(m=>{const x=M(m),out={};(function go(id,ans){const n=x.nodes[id];if(!n||n.out)return;if(n.note)return go(n.next,ans);out[id]=out[id]||{id,q:n.q,ans};go(n.yes,{...ans,[id]:true});go(n.no,{...ans,[id]:false})})(x.start,{});return Object.values(out)},m);
const cardWords=(p,m)=>p.evaluate(m=>Object.values(M(m).nodes).filter(n=>n.out).flatMap(n=>[n.out,n.ex]).filter(Boolean),m);

test('1. Transfer summary appears on every result/Unknown of the 5 core cards and urgent results of the 9 urgent cards (on-call off or on), only the 9 on-call cards get 3 modes with on-call on (non-on-call urgent cards stay transfer-only), Home #ocq adds Handoff keeping existing buttons, and Staff/SOS-only/other cards hide it',async()=>{
 for(const mode of ['colleague','author']){
  const p=await app({mode,oncall:false});
  same(await p.locator('#ocq [data-view="handoff"]').count(),0,'on-call off: no #ocq handoff button');
  for(const m of TR_ALL){
   for(const r of await routes(p,m)){
    await answer(p,m,r.ans);
    same(await p.locator('[data-hf="open"]').count(),1,`off ${mode} ${m}.${r.id}`);
   }
   const q0=(await reach(p,m))[0];
   await answer(p,m,{...q0.ans,[q0.id]:'u'});
   same(await p.locator('[data-hf="open"]').count(),1,`off ${mode} ${m} unknown`);
   await show(p);
   same(await p.locator('#handoff [data-hfmode]').count(),0,`off ${mode} ${m}: transfer only (no mode switcher)`);
   await p.click('[data-hf="open"]');
  }
  for(const m of TR_URG){
   for(const r of await routes(p,m)){
    await answer(p,m,r.ans);
    same(await p.locator('[data-hf="open"]').count(),r.tone==='urgent'?1:0,`off ${mode} ${m}.${r.id} (tone=${r.tone})`);
   }
  }
  for(const m of NON_ELIG){
   for(const r of await routes(p,m)){await answer(p,m,r.ans);same(await p.locator('[data-hf="open"]').count(),0,`off ${mode} non-eligible ${m}.${r.id}`)}
  }
  must(!p.errs.length,p.errs[0]);
  await p.context().close();
 }
 // On-call ON
 const p=await app({mode:'colleague',oncall:true});
 same([
  await p.locator('#ocq [data-open]').count(),
  await p.locator('#ocq [data-view="emergency"]').count(),
  await p.locator('#ocq [data-soap]').count(),
  await p.locator('#ocq [data-view="handoff"]').count()
 ],[4,1,1,1],'on-call #ocq preserves existing buttons and adds handoff');
 await p.click('#ocq [data-view="handoff"]');
 await p.waitForSelector('#handoff');
 same(await p.locator('#handoff [data-hfmode="ipass"]').getAttribute('aria-pressed'),'true','Home handoff defaults to ipass');
 for(const m of OC_MODS){
  for(const r of await routes(p,m)){
   await answer(p,m,r.ans);
   same(await p.locator('[data-hf="open"]').count(),1,`on ${m}.${r.id}`);
  }
  const q0=(await reach(p,m))[0];
  await answer(p,m,{...q0.ans,[q0.id]:'u'});
  same(await p.locator('[data-hf="open"]').count(),1,`on ${m} unknown`);
  await show(p);
  same(await p.locator('#handoff [data-hfmode]').count(),3,`on ${m}: 3 mode buttons`);
 }
 // Urgent-only non-on-call cards stay transfer-only even when on-call is ON and prior mode was ipass
 for(const m of NON_OC_URG){
  for(const r of await routes(p,m)){
   await p.evaluate(()=>{S.hf={...(S.hf||{}),mode:'ipass',open:''}});
   await answer(p,m,r.ans);
   same(await p.locator('[data-hf="open"]').count(),r.tone==='urgent'?1:0,`on urg-only ${m}.${r.id}`);
   if(r.tone==='urgent'){
    await show(p);
    same(await p.locator('#handoff [data-hfmode]').count(),0,`on urg-only ${m}.${r.id}: zero mode buttons`);
    must((await note(p)).includes('HOSPITAL / ED TRANSFER SUMMARY'),`on urg-only ${m}.${r.id}: opens in transfer mode`);
   }
  }
 }
 for(const m of NON_ELIG){
  for(const r of (await routes(p,m)).slice(0,3)){await answer(p,m,r.ans);same(await p.locator('[data-hf="open"]').count(),0,`on non-eligible ${m}.${r.id}`)}
 }
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
 for(const staff of ['1','sos']){
  const sp=await app({oncall:true,staff});
  same(await sp.locator('[data-hf],[data-view="handoff"]').count(),0,`staff=${staff} hides handoff`);
  must(!sp.errs.length,sp.errs[0]);
  await sp.context().close();
 }
});

test('2. Transfer summary copies verbatim card answers, result and plan with blank name/DOB and office phone/fax, supports all single/multi-select chips (tr=car tested on non-urgent infection.oAbx; disabled/omitted on urgent infection.oER), and prints an ED transfer sheet into #rd-print',async()=>{
 const p=await app({mode:'colleague',oncall:false,office:true});
 // Full chip sweep including tr=car on non-urgent infection.oAbx
 const stableInf=(await routes(p,'infection')).find(r=>r.id==='oAbx');
 await answer(p,'infection',stableInf.ans);
 await show(p);
 const base=await note(p);
 must(base.includes('HOSPITAL / ED TRANSFER SUMMARY'),'transfer heading');
 must(base.includes('Patient name: ____________________'),'blank patient name line');
 must(base.includes('Date of birth: ____________________'),'blank DOB line');
 must(/401-555-0199|\(401\) 555-0199/.test(base)&&/401-555-0198|\(401\) 555-0198/.test(base),'sending office phone/fax included');
 must(count(base,'not recorded')>=SINGLE_TRANSFER.length,'unselected transfer chips print not recorded');
 must(base.includes('Result: '+stableInf.out),'verbatim result');
 for(const [q,a] of stableInf.asked)must(base.includes(`${q} ${a}`),`verbatim Q/A missing: ${q} ${a}`);
 must(base.includes('Plan on the card:'),'Plan on the card section present');
 must(await p.locator('#handoff input,#handoff select,#handoff textarea:visible').count()===0,'zero required typing inputs');
 for(const f of SINGLE_TRANSFER){
  const vs=await p.$$eval(`#handoff [data-hff="${f}"]`,bs=>bs.map(b=>[b.dataset.hfv,b.textContent.trim()]));
  must(vs.length>=2,`transfer single field ${f} choices`);
  for(const [v,l] of vs){
   await p.click(`#handoff [data-hff="${f}"][data-hfv="${v}"]`);
   same(await p.$$eval(`#handoff [data-hff="${f}"][aria-pressed="true"]`,bs=>bs.map(b=>b.dataset.hfv)),[v],`${f}=${v} pressed`);
   const t=await note(p);
   must(t.includes(l),`${f}=${v} label "${l}" in note`);
  }
  const last=vs[vs.length-1][0];
  await p.click(`#handoff [data-hff="${f}"][data-hfv="${last}"]`);
  same(await p.locator(`#handoff [data-hff="${f}"][aria-pressed="true"]`).count(),0,`${f} toggled off`);
 }
 // Multi-select exam & done (with none mutual exclusion)
 await p.click('#handoff [data-hfm="exam"][data-hfv="tris"]');
 await p.click('#handoff [data-hfm="exam"][data-hfv="fom"]');
 must(/Trismus/i.test(await note(p))&&/floor of mouth/i.test(await note(p)),'multi-select exam labels in note');
 await p.click('#handoff [data-hfm="done"][data-hfv="poabx"]');
 await p.click('#handoff [data-hfm="done"][data-hfv="ivabx"]');
 same(await p.$$eval('#handoff [data-hfm="done"][aria-pressed="true"]',bs=>bs.map(b=>b.dataset.hfv).sort()),['ivabx','poabx'],'multi-select done');
 await p.click('#handoff [data-hfm="done"][data-hfv="none"]');
 same(await p.$$eval('#handoff [data-hfm="done"][aria-pressed="true"]',bs=>bs.map(b=>b.dataset.hfv)),['none'],'done=none clears interventions');
 await p.click('#handoff [data-hfm="done"][data-hfv="la"]');
 same(await p.$$eval('#handoff [data-hfm="done"][aria-pressed="true"]',bs=>bs.map(b=>b.dataset.hfv)),['la'],'intervention clears done=none');
 same(await copied(p),await note(p),'copied transfer matches preview');
 // Urgent infection.oER disables tr=car and excludes Private car from copy/print
 await p.evaluate(()=>newPatient());
 const infR=(await routes(p,'infection')).find(r=>r.id==='oER');
 await answer(p,'infection',infR.ans);
 await show(p);
 same(await p.locator('#handoff [data-hff="tr"][data-hfv="car"]').isDisabled(),true,'infection.oER disables tr=car');
 must(!/Private car with escort/i.test(await copied(p)),'infection.oER copy excludes Private car');
 await p.click('#handoff [data-hf="print"]');
 const pr=await p.evaluate(()=>({n:window.__printed,t:document.getElementById('rd-print')?.textContent||''}));
 must(pr.n===1,'print invoked once');
 must(/HOSPITAL \/ ED TRANSFER SUMMARY/i.test(pr.t)&&/Harbor OMS/.test(pr.t)&&/401-555-0199|\(401\) 555-0199/.test(pr.t)&&/401-555-0198|\(401\) 555-0198/.test(pr.t),'print sheet has title, practice and callback');
 for(const lbl of [/Name/i,/DOB|Date of birth/i,/Vitals/i,/Allergies/i,/doses|times/i])must(lbl.test(pr.t),`print sheet ink blank missing ${lbl}`);
 must(pr.t.includes(infR.out),'print sheet includes verbatim result');
 must(!/Private car with escort/i.test(pr.t),'infection.oER print excludes Private car');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('3. Unified airway/instability safety: all 19 urgent outcomes, Airway Threatened, Unstable, airway exam signs, live S.ca.air=c, and Unknown airway questions trigger the alert and disable/clear Private car; in-hospital modes use in-hospital wording; panel closes on card/answer change keeping taps',async()=>{
 const p=await app({mode:'colleague',oncall:true});
 for(const spec of URG_AIR){
  const [m,id]=spec.split('.');
  const r=(await routes(p,m)).find(x=>x.id===id);
  must(!!r,`missing urgent route ${spec}`);
  await p.evaluate(()=>newPatient());
  if(m==='calltri'){
   await p.evaluate(([m,a])=>{open(m);S.ans[m]=a;view('handoff')},[m,r.ans]);
   await p.waitForSelector('#handoff');
   await p.click('#handoff [data-hfmode="transfer"]');
  }else{
   await answer(p,m,r.ans);
   const pos=await p.evaluate(()=>{
    const pt=document.querySelector('.plan .pt').getBoundingClientRect();
    const bt=document.querySelector('[data-hf="open"]').getBoundingClientRect();
    return{t:pt.top,b:pt.bottom,bt:bt.top,h:innerHeight};
   });
   must(pos.t>=0&&pos.b<=pos.h&&pos.bt>=pos.b,`${spec}: urgent instruction must sit on screen above Transfer button`);
   await show(p);
  }
  same(flat(await p.locator('#hf-air').innerText()),flat(AIR_WARN),`${spec}: #hf-air shows exact transfer warning`);
  same(await p.locator('#handoff [data-hff="tr"][data-hfv="car"]').isDisabled(),true,`${spec}: tr=car disabled`);
 }
 // Non-urgent infection.oAbx: test sev=u, air=t, each AIR_EXAM sign, stale car on urgent flip, live S.ca.air=c, and in-hospital wording
 const stableInf=(await routes(p,'infection')).find(r=>r.id==='oAbx');
 const resetStable=async()=>{
  await p.evaluate(()=>newPatient());
  await answer(p,'infection',stableInf.ans);
  await show(p);
  await p.click('#handoff [data-hfmode="transfer"]');
  same(flat(await p.locator('#hf-air').innerText()),'','stable starts empty #hf-air');
  await p.click('#handoff [data-hff="tr"][data-hfv="car"]');
  same(await p.locator('#handoff [data-hff="tr"][data-hfv="car"]').getAttribute('aria-pressed'),'true','car selected when stable');
 };
 // sev=u
 await resetStable();
 await p.click('#handoff [data-hff="sev"][data-hfv="u"]');
 same(flat(await p.locator('#hf-air').innerText()),flat(AIR_WARN),'sev=u triggers alert');
 same(await p.locator('#handoff [data-hff="tr"][data-hfv="car"]').isDisabled(),true,'sev=u disables car');
 same(await p.locator('#handoff [data-hff="tr"][data-hfv="car"]').getAttribute('aria-pressed'),'false','sev=u clears car');
 must(!/Private car with escort/i.test(await note(p)),'sev=u removes car from note');
 // Each airway exam sign
 for(const ex of AIR_EXAM){
  await resetStable();
  await p.click(`#handoff [data-hfm="exam"][data-hfv="${ex}"]`);
  same(flat(await p.locator('#hf-air').innerText()),flat(AIR_WARN),`exam=${ex} triggers alert`);
  same(await p.locator('#handoff [data-hff="tr"][data-hfv="car"]').isDisabled(),true,`exam=${ex} disables car`);
  must(!/Private car with escort/i.test(await note(p)),`exam=${ex} removes car from note`);
  await p.click(`#handoff [data-hfm="exam"][data-hfv="${ex}"]`);
  same(await p.locator('#handoff [data-hff="tr"][data-hfv="car"]').isDisabled(),false,`clearing exam=${ex} re-enables car`);
 }
 // air=t + in-hospital wording in ipass / consult
 await resetStable();
 await p.click('#handoff [data-hff="air"][data-hfv="t"]');
 same(flat(await p.locator('#hf-air').innerText()),flat(AIR_WARN),'air=t transfer warning');
 same(await p.locator('#handoff [data-hff="tr"][data-hfv="car"]').isDisabled(),true,'air=t disables car');
 await p.click('#handoff [data-hfmode="ipass"]');
 same(flat(await p.locator('#hf-air').innerText()),flat(AIR_WARN_HOSP),'ipass uses in-hospital warning');
 must(!/call 911 \/ EMS/i.test(await note(p)),'ipass omits 911/EMS wording');
 await p.click('#handoff [data-hfmode="consult"]');
 same(flat(await p.locator('#hf-air').innerText()),flat(AIR_WARN_HOSP),'consult uses in-hospital warning');
 must(!/call 911 \/ EMS/i.test(await note(p)),'consult omits 911/EMS wording');
 // Stale car cleared from preview, copy, AND print when answer flips urgent
 await resetStable();
 await p.click('#handoff [data-hff="img"][data-hfv="done"]');
 await p.evaluate(()=>{S.ans.infection.a=true;refresh()});
 same(await p.locator('#handoff').count(),0,'answer turning urgent closes #handoff');
 await show(p);
 await p.click('#handoff [data-hfmode="transfer"]');
 same(await p.locator('#handoff [data-hff="img"][data-hfv="done"]').getAttribute('aria-pressed'),'true','tap kept after close');
 same(await p.locator('#handoff [data-hff="tr"][data-hfv="car"]').isDisabled(),true,'stale car disabled after urgent flip');
 must(!/Private car with escort/i.test(await note(p)),'stale car absent from preview after urgent flip');
 must(!/Private car with escort/i.test(await copied(p)),'stale car absent from copy after urgent flip');
 await p.click('#handoff [data-hf="print"]');
 must(!/Private car with escort/i.test(await p.evaluate(()=>document.getElementById('rd-print')?.textContent||'')),'stale car absent from print after urgent flip');
 // Live S.ca.air='c' set AFTER #handoff was opened once + conflict text when S.hf.air='n'
 await resetStable();
 await p.click('#handoff [data-hff="air"][data-hfv="n"]');
 await p.click('[data-ca="open"]');
 same([await p.locator('#callatt').count(),await p.locator('#handoff').count()],[1,0],'opening #callatt closes #handoff');
 await p.click('#callatt [data-caf="air"][data-cav="c"]');
 await p.click('[data-hf="open"]');
 same([await p.locator('#handoff').count(),await p.locator('#callatt').count()],[1,0],'opening #handoff closes #callatt');
 await p.click('#handoff [data-hfmode="transfer"]');
 same(flat(await p.locator('#hf-air').innerText()),flat(AIR_WARN),'live S.ca.air=c triggers alert');
 same(await p.locator('#handoff [data-hff="tr"][data-hfv="car"]').isDisabled(),true,'live S.ca.air=c disables car');
 must(/conflict/i.test(await note(p)),'air=n + live S.ca.air=c surfaces conflict');
 // Seeding from S.ca
 await p.evaluate(()=>{newPatient();S.ca={where:'er',img:'ord',npo:'y',air:'n'}});
 await answer(p,'infection',stableInf.ans);
 await show(p);
 await p.click('#handoff [data-hfmode="ipass"]');
 same(await p.locator('#handoff [data-hff="where"][data-hfv="er"]').getAttribute('aria-pressed'),'true','seeded where=er from S.ca');
 same(await p.locator('#handoff [data-hff="img"][data-hfv="ord"]').getAttribute('aria-pressed'),'true','seeded img=ord from S.ca');
 same(await p.locator('#handoff [data-hff="npo"][data-hfv="y"]').getAttribute('aria-pressed'),'true','seeded npo=y from S.ca');
 same(await p.locator('#handoff [data-hff="air"][data-hfv="n"]').getAttribute('aria-pressed'),'true','seeded air=n from S.ca');
 // Unknown on airway question dns.a triggers alert and disables car
 await p.evaluate(()=>newPatient());
 await answer(p,'dns',{a:'u'});
 await show(p);
 await p.click('#handoff [data-hfmode="transfer"]');
 same(flat(await p.locator('#hf-air').innerText()),flat(AIR_WARN),'dns.a=u triggers alert');
 same(await p.locator('#handoff [data-hff="tr"][data-hfv="car"]').isDisabled(),true,'dns.a=u disables car');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('4. Shift handoff (I-PASS) follows the exact 5-part Starmer order, pulls active cards, Assessment findings and card red-flag box verbatim (no invented fallback text), withholds gated pediatric sed results, preserves Screen result limits, and has zero identifiers',async()=>{
 const p=await app({mode:'colleague',oncall:true});
 await p.evaluate(()=>{
  newPatient();S.wt=82;S.pf={age:'58'};S.asmt=['dmrx','warfarin'];
  open('infection');S.ans.infection={a:false,b:false,c:true,d:true};refresh();
 });
 await show(p);
 await p.click('#handoff [data-hfmode="ipass"]');
 await p.click('#handoff [data-hff="sev"][data-hfv="w"]');
 await p.click('#handoff [data-hff="where"][data-hfv="er"]');
 await p.click('#handoff [data-hfm="act"][data-hfv="lab"]');
 await p.click('#handoff [data-hfm="act"][data-hfv="or"]');
 await p.click('#handoff [data-hff="syn"][data-hfv="ok"]');
 const t=await note(p);
 const idxs=IPASS_HEADS.map(h=>t.indexOf(h));
 must(idxs.every(i=>i>=0),'all 5 I-PASS headings present: '+JSON.stringify(idxs));
 same(idxs,[...idxs].sort((a,b)=>a-b),'I-PASS headings in exact order');
 must(!/patient name|date of birth|\bDOB\b|\bMRN\b/i.test(t),'I-PASS copy has zero identifier blanks');
 must(/Watcher/i.test(t.slice(idxs[0],idxs[1])),'I section includes severity');
 const infOut=await p.evaluate(()=>M('infection').nodes.oAbx.out);
 must(t.slice(idxs[1],idxs[2]).includes(infOut),'P section includes active card result verbatim');
 must(/diabetes|anticoag|warfarin|blood thinner/i.test(t.slice(idxs[1],idxs[2])),'P section includes Assessment findings');
 must(/labs|cultures/i.test(t.slice(idxs[2],idxs[3]))&&/OR/i.test(t.slice(idxs[2],idxs[3])),'A section includes tapped OMS actions');
 const redPlain=await p.evaluate(()=>{const d=document.createElement('div');d.innerHTML=M('infection').red;return d.textContent.trim()});
 must(t.slice(idxs[3],idxs[4]).includes(redPlain),'S (contingency) includes active card red-flag box verbatim');
 must(/If ______,\s*then ______/.test(t.slice(idxs[3],idxs[4])),'S (contingency) includes If/then blank');
 must(/restated severity/i.test(t.slice(idxs[4])),'S (synthesis) includes read-back status');
 const hrefs=await p.$$eval('#handoff a[href]',as=>as.map(a=>a.getAttribute('href')));
 must(hrefs.includes(SRC_URLS.nejm)&&hrefs.includes(SRC_URLS.ped),'I-PASS links Starmer NEJM 2014 & Pediatrics 2012');
 same(await copied(p),t,'copied I-PASS matches preview');
 for(const f of SINGLE_IPASS)must(await p.locator(`#handoff [data-hff="${f}"]`).count()>=2,`ipass missing single field ${f}`);
 // Card with no red-flag box (bleed) emits no invented fallback clinical text
 await p.evaluate(()=>{newPatient();open('bleed');S.ans.bleed={a:false,b:false};view('handoff')});
 await p.waitForSelector('#handoff');
 must(!/Watch for clinical deterioration/i.test(await note(p)),'no invented Situational awareness fallback wording');
 // Withheld pediatric sed result (age 10 AND blank age) never leaks oGo in preview, copy, or print
 for(const pf of [{age:'10'},{}]){
  await p.evaluate(pf=>{newPatient();S.pf=pf;open('sed');S.ans.sed={a:false,b:false,c:false,d:true,e:false};view('handoff')},pf);
  await p.waitForSelector('#handoff');
  const it=await note(p);
  must(!/No office-sedation exclusion found by this screen/i.test(it)&&/withheld/i.test(it),`sed withheld ipass pf=${JSON.stringify(pf)}`);
  await p.click('#handoff [data-hfmode="transfer"]');
  const tt=await copied(p);
  must(!/No office-sedation exclusion found by this screen/i.test(tt)&&/withheld/i.test(tt),`sed withheld transfer copy pf=${JSON.stringify(pf)}`);
  await p.click('#handoff [data-hf="print"]');
  const pt=await p.evaluate(()=>document.getElementById('rd-print')?.textContent||'');
  must(!/No office-sedation exclusion found by this screen/i.test(pt)&&/withheld/i.test(pt),`sed withheld print pf=${JSON.stringify(pf)}`);
 }
 // htn.oGo preserves "Not covered by this screen:"
 await p.evaluate(()=>{newPatient();open('htn');S.ans.htn={a:false,b:false};view('handoff')});
 await p.waitForSelector('#handoff');
 must((await note(p)).includes('Not covered by this screen:'),'htn.oGo preserves Screen result limits');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('5. Present consult (5 Cs) switches cleanly preserving tapped facts, follows exact Kessler 2012 order, cites PMID 22905961, and contains zero identifiers',async()=>{
 const p=await app({mode:'colleague',oncall:true});
 const infR=(await routes(p,'infection')).find(r=>r.id==='oAbx');
 await answer(p,'infection',infR.ans);
 await show(p);
 await p.click('#handoff [data-hfmode="ipass"]');
 await p.click('#handoff [data-hff="sev"][data-hfv="u"]');
 await p.click('#handoff [data-hff="where"][data-hfv="er"]');
 await p.click('#handoff [data-hff="air"][data-hfv="m"]');
 await p.click('#handoff [data-hff="img"][data-hfv="done"]');
 await p.click('#handoff [data-hff="npo"][data-hfv="n"]');
 await p.click('#handoff [data-hfmode="consult"]');
 same(await p.locator('#handoff [data-hff="sev"][data-hfv="u"]').getAttribute('aria-pressed'),'true','sev kept on switch to consult');
 same(await p.locator('#handoff [data-hff="where"][data-hfv="er"]').getAttribute('aria-pressed'),'true','where kept');
 same(await p.locator('#handoff [data-hff="air"][data-hfv="m"]').getAttribute('aria-pressed'),'true','air kept');
 same(await p.locator('#handoff [data-hff="img"][data-hfv="done"]').getAttribute('aria-pressed'),'true','img kept');
 same(await p.locator('#handoff [data-hff="npo"][data-hfv="n"]').getAttribute('aria-pressed'),'true','npo kept');
 for(const f of SINGLE_CONSULT)must(await p.locator(`#handoff [data-hff="${f}"]`).count()>=2,`consult missing single field ${f}`);
 await p.click('#handoff [data-hff="role"][data-hfv="res"]');
 await p.click('#handoff [data-hff="ask"][data-hfv="adm"]');
 await p.click('#handoff [data-hff="syn"][data-hfv="pend"]');
 const t=await note(p);
 const idxs=CONSULT_HEADS.map(h=>t.indexOf(h));
 must(idxs.every(i=>i>=0),'all 5 Cs headings present: '+JSON.stringify(idxs));
 same(idxs,[...idxs].sort((a,b)=>a-b),'5 Cs headings in exact Kessler 2012 order');
 must(!/patient name|date of birth|\bDOB\b|\bMRN\b/i.test(t),'5 Cs copy has zero identifier blanks');
 must(/Resident/i.test(t.slice(idxs[0],idxs[1]))&&/\bER\b/.test(t.slice(idxs[0],idxs[1])),'Contact has role + location');
 must(/Unstable/i.test(t.slice(idxs[1],idxs[2]))&&t.slice(idxs[1],idxs[2]).includes(infR.out),'Communicate has severity + verbatim result');
 must(/Evaluate & admit/i.test(t.slice(idxs[2],idxs[3])),'Core question has ask');
 const hrefs=await p.$$eval('#handoff a[href]',as=>as.map(a=>a.getAttribute('href')));
 must(hrefs.includes(SRC_URLS.kessler),'5 Cs links Kessler Acad Emerg Med 2012');
 same(await copied(p),t,'copied 5 Cs matches preview');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('6. Unknown, unfinished, and blocked (invalid/conflict) cards print clear reasons instead of blank open questions, never invent a plan or clearance, and populate Action list (I-PASS) and Collaboration (5 Cs)',async()=>{
 const p=await app({mode:'colleague',oncall:true});
 for(const m of OC_MODS){
  const words=await cardWords(p,m);
  const target=(await reach(p,m))[0];
  await p.evaluate(()=>newPatient());
  await answer(p,m,{...target.ans,[target.id]:'u'});
  await show(p);
  for(const mode of ['transfer','ipass','consult']){
   await p.click(`#handoff [data-hfmode="${mode}"]`);
   const t=await note(p);
   must(t.includes(`Not finished — open question: ${target.q}`),`${m} ${mode}: missing open question text`);
   for(const w of words)must(!t.includes(w),`${m} ${mode}: invented plan/outcome text leaked: ${w.slice(0,40)}`);
   if(mode==='ipass'){
    const a0=t.indexOf(IPASS_HEADS[2]),a1=t.indexOf(IPASS_HEADS[3]);
    must(t.slice(a0,a1).includes(target.q),`${m} ipass: open question not in Action list`);
   }
   if(mode==='consult'){
    const c0=t.indexOf(CONSULT_HEADS[3]),c1=t.indexOf(CONSULT_HEADS[4]);
    must(t.slice(c0,c1).includes(target.q),`${m} consult: open question not in Collaboration`);
   }
  }
 }
 // Blocked invalid input (sinus rbh=-2) via Home handoff
 await p.evaluate(()=>{newPatient();open('sinus');S.inp.sinus={rbh:'-2'};view('handoff')});
 await p.waitForSelector('#handoff');
 let bt=await note(p);
 must(/Blocked/i.test(bt)&&/invalid measurement/i.test(bt)&&!/open question:\s*$/m.test(bt),'invalid card prints blocked reason');
 must(bt.slice(bt.indexOf(IPASS_HEADS[2]),bt.indexOf(IPASS_HEADS[3])).match(/invalid measurement/i),'invalid card populates Action list');
 // Blocked conflict (sinus mem=6 disagrees with manual a=false) via Home handoff
 await p.evaluate(()=>{newPatient();open('sinus');S.inp.sinus={mem:'6'};S.ans.sinus={a:false};view('handoff')});
 await p.waitForSelector('#handoff');
 bt=await note(p);
 must(/Blocked/i.test(bt)&&/disagree/i.test(bt)&&!/open question:\s*$/m.test(bt),'conflict card prints blocked reason');
 await p.click('#handoff [data-hfmode="consult"]');
 bt=await note(p);
 must(bt.slice(bt.indexOf(CONSULT_HEADS[3]),bt.indexOf(CONSULT_HEADS[4])).match(/conflict/i),'conflict card populates Collaboration');
 // Multi-card encounter from Home handoff
 await p.evaluate(()=>{newPatient();open('bleed');S.ans.bleed={a:false,b:false};open('dns');S.ans.dns={a:'u'};view('handoff')});
 await p.waitForSelector('#handoff');
 const ht=await note(p);
 const dnsQ=await p.evaluate(()=>M('dns').nodes.a.q);
 must(ht.includes(`Not finished — open question: ${dnsQ}`),'Home handoff flags unfinished dns card');
 must(ht.includes(await p.evaluate(()=>M('bleed').nodes.oOoze.out)),'Home handoff keeps finished bleed result');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('7. Zero PHI persistence & state isolation: nothing written to storage/cookies/URLs, hasPatient detects S.hf, New patient clears S.hf and #rd-print, reload clears S.hf (from #handoff and Home), and Call your attending / Call note stay intact',async()=>{
 const snap=p=>p.evaluate(()=>JSON.stringify([Object.entries(localStorage).sort(),Object.entries(sessionStorage).sort(),document.cookie,location.search]));
 const p=await app({mode:'colleague',oncall:true,office:true});
 const s0=await snap(p);
 same(await p.evaluate(()=>hasPatient()),false,'fresh hasPatient is false');
 await p.click('#ocq [data-view="handoff"]');
 await p.waitForSelector('#handoff');
 await p.click('#handoff [data-hff="sev"][data-hfv="w"]');
 same(await p.evaluate(()=>hasPatient()),true,'S.hf tap marks hasPatient true');
 same(await snap(p),s0,'zero storage/cookie/query-string writes');
 // Print sheet populated, then cleared by New patient
 await p.click('#handoff [data-hfmode="transfer"]');
 await p.click('#handoff [data-hf="print"]');
 must((await p.evaluate(()=>document.getElementById('rd-print')?.innerHTML||'')).length>0,'#rd-print populated');
 await p.evaluate(()=>newPatient());
 same(await p.evaluate(()=>({hp:hasPatient(),hf:S.hf,rp:document.getElementById('rd-print')?.innerHTML||''})),{hp:false,hf:undefined,rp:''},'New patient clears S.hf and #rd-print');
 // Reload from #handoff reopens cleanly cleared
 await p.click('#ocq [data-view="handoff"]');
 await p.waitForSelector('#handoff');
 await p.click('#handoff [data-hff="air"][data-hfv="m"]');
 await p.reload();await p.waitForSelector('#handoff');
 same(await p.evaluate(()=>({hp:hasPatient(),pressed:document.querySelectorAll('#handoff [data-hff][aria-pressed="true"],#handoff [data-hfm][aria-pressed="true"]').length})),{hp:false,pressed:0},'reload from #handoff clears taps');
 // Reload from Home lands on #in-q with S.hf undefined
 await p.evaluate(()=>{home();S.hf={sev:'w'}});
 await p.reload();await p.waitForSelector('#in-q');
 same(await p.evaluate(()=>({hp:hasPatient(),hf:S.hf})),{hp:false,hf:undefined},'reload from Home clears S.hf');
 // Existing Call note (calltri) and Call your attending (trauma) intact
 await answer(p,'calltri',{a:true});
 same([await p.locator('[data-cn="open"]').count(),await p.locator('[data-hf="open"]').count()],[1,0],'calltri keeps Call note only');
 const trR=(await routes(p,'trauma')).find(r=>r.id==='oFace');
 await answer(p,'trauma',trR.ans);
 same([await p.locator('[data-ca="open"]').count(),await p.locator('[data-hf="open"]').count()],[1,1],'trauma keeps Call your attending alongside Handoff');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('8. General case (50 seeded random walks/taps) enforces invariants, unified airway/transport gating, mode-specific wording, verbatim card wording, zero NaN/undefined/storage leaks (excluding oms_compass_recents), offline + clipboard fallback, and 320/390 px light/dark contrast & >=44 px targets',async()=>{
 const p=await app({mode:'colleague',oncall:true,office:true});
 const baseStore=await p.evaluate(()=>JSON.stringify([Object.entries(localStorage).filter(([k])=>k!=='oms_compass_recents').sort(),Object.entries(sessionStorage).sort()]));
 const res=await p.evaluate(({URG_AIR,AIR_UNK,AIR_EXAM,AIR_WARN,AIR_WARN_HOSP})=>{
  let seed=2026122703;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const mods=['trauma','lac','mandfx','dentotrauma','infection','dns','bleed','pedinf','salivary','ods','jawom','mucran','lacx','htn'];
  const ocMods=['trauma','lac','mandfx','dentotrauma','infection','dns','bleed','pedinf','salivary'];
  const trAll=['infection','dns','pedinf','salivary','bleed'];
  const errs=[];
  const allRoutes=m=>{const x=M(m),out=[];(function go(id,ans,asked){const n=x.nodes[id];if(!n)return;if(n.note)return go(n.next,ans,asked);if(n.out)return out.push({ans,asked,id,out:n.out,tone:n.tone||''});go(n.yes,{...ans,[id]:true},[...asked,[n.q,'Yes']]);go(n.no,{...ans,[id]:false},[...asked,[n.q,'No']])})(x.start,{},[]);return out};
  const heads={
   transfer:['HOSPITAL / ED TRANSFER SUMMARY','Patient name:','Date of birth:','Result:','Plan on the card:'],
   ipass:['I — Illness severity:','P — Patient summary:','A — Action list:','S — Situational awareness & contingency:','S — Synthesis by receiver:'],
   consult:['1. Contact:','2. Communicate:','3. Core question:','4. Collaboration:','5. Closing the loop:']
  };
  for(let i=0;i<50;i++){
   newPatient();
   const m=pick(mods),rs=allRoutes(m),oc=rnd()<0.7;
   const r=oc?pick(rs):(trAll.includes(m)?pick(rs):rs.find(x=>x.tone==='urgent'))||pick(rs);
   setOnCall(oc);
   open(m);S.ans[m]=r.ans;
   if(rnd()<0.25){const ks=Object.keys(r.ans);if(ks.length)S.ans[m][ks[ks.length-1]]='u'}
   refresh();
   const w=walk(M(m));
   const btn=document.querySelector('[data-hf="open"]');
   const expect=(trAll.includes(m)||(oc&&ocMods.includes(m))||(w.out&&w.out.tone==='urgent'));
   if(!!btn!==!!expect){errs.push(`i=${i} ${m} oc=${oc}: btn=${!!btn} expect=${!!expect}`);break}
   if(!btn)continue;
   btn.click();
   const allowOc=oc&&ocMods.includes(m);
   const modeBtns=document.querySelectorAll('#handoff [data-hfmode]').length;
   if(modeBtns!==(allowOc?3:0)){errs.push(`i=${i} ${m} oc=${oc}: modeBtns=${modeBtns}`);break}
   const mode=allowOc?pick(['transfer','ipass','consult']):'transfer';
   const mb=document.querySelector(`#handoff [data-hfmode="${mode}"]`);if(mb)mb.click();
   document.querySelectorAll('#handoff [data-hff]').forEach(el=>{if(rnd()<0.15&&!el.disabled)el.click()});
   document.querySelectorAll('#handoff [data-hfm]').forEach(el=>{if(rnd()<0.15)el.click()});
   const txt=document.querySelector('#hf-note')?.textContent||'';
   if(/\b(?:NaN|undefined|Infinity)\b/.test(txt)){errs.push(`i=${i} ${m} ${mode}: NaN/undefined/Infinity`);break}
   const at=heads[mode].map(h=>txt.indexOf(h));
   if(at.some(x=>x<0)){errs.push(`i=${i} ${m} ${mode}: missing heading ${JSON.stringify(at)}`);break}
   for(let j=1;j<at.length;j++)if(at[j]<at[j-1]){errs.push(`i=${i} ${m} ${mode}: heading order`);break}
   if(mode!=='transfer'&&/patient name|date of birth|\bDOB\b|\bMRN\b/i.test(txt)){errs.push(`i=${i} ${m} ${mode}: PHI blank leaked`);break}
   if(w.out&&!txt.includes(w.out.out)){errs.push(`i=${i} ${m} ${mode}: missing verbatim out`);break}
   if(w.unk&&!txt.includes('Not finished — open question: '+w.unk.n.q)){errs.push(`i=${i} ${m} ${mode}: missing unk`);break}
   const outId=w.out?(Object.entries(M(m).nodes).find(([,n])=>n===w.out)||[])[0]:'';
   const airTrig=(S.hf&&(S.hf.air==='t'||S.hf.sev==='u'||AIR_EXAM.some(k=>(S.hf.exam||{})[k])))||(S.ca&&S.ca.air==='c')||(outId&&URG_AIR.includes(m+'.'+outId))||(w.unk&&AIR_UNK.includes(m+'.'+w.unk.id));
   const airEl=document.querySelector('#hf-air')?.textContent.trim()||'';
   const expAir=airTrig?(mode==='transfer'?AIR_WARN:AIR_WARN_HOSP):'';
   if(airEl!==expAir){errs.push(`i=${i} ${m} ${mode}: airEl="${airEl}" exp="${expAir}"`);break}
   const car=document.querySelector('#handoff [data-hff="tr"][data-hfv="car"]');
   if(airTrig&&car&&(!car.disabled||(S.hf&&S.hf.tr==='car'))){errs.push(`i=${i} ${m}: car allowed with airway trigger`);break}
   if(mode==='transfer'&&airTrig&&/Private car with escort/i.test(txt)){errs.push(`i=${i} ${m}: car text leaked with airway trigger`);break}
  }
  setOnCall(true);
  return errs;
 },{URG_AIR,AIR_UNK,AIR_EXAM,AIR_WARN,AIR_WARN_HOSP});
 same(res,[],'50 seeded random sweeps');
 same(await p.evaluate(()=>JSON.stringify([Object.entries(localStorage).filter(([k])=>k!=='oms_compass_recents').sort(),Object.entries(sessionStorage).sort()])),baseStore,'no non-recents storage changes after 50 sweeps');
 await p.context().close();

 // Offline, clipboard fallback, light/dark, 320/390 px layout/contrast/target check
 for(const o of [{sw:1,oncall:true,office:true},{sw:1,dark:true,oncall:true,office:true}]){
  const op=await app(o);
  await op.evaluate(()=>navigator.serviceWorker.ready.then(()=>new Promise(r=>setTimeout(r,800))));
  await op.reload();await op.waitForSelector('#in-q',{state:'attached'});
  down=true;
  try{
   await op.reload();await op.waitForSelector('#in-q',{state:'attached'});
   await answer(op,'infection',{a:true});
   await show(op);
   await op.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(new Error('denied'))}})});
   for(const mode of ['transfer','ipass','consult']){
    await op.click(`#handoff [data-hfmode="${mode}"]`);
    await op.click('#handoff [data-hf="copy"]');
    await op.waitForFunction(()=>{const x=document.querySelector('#hf-box');return!!x&&!!x.offsetParent&&x.value===document.querySelector('#hf-note').textContent});
    for(const vw of [320,390]){
     await op.setViewportSize({width:vw,height:740});
     const look=await op.evaluate(()=>{
      const L=c=>{const v=c.match(/[\d.]+/g).slice(0,3).map(x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]};
      const bg=e=>{for(;e;e=e.parentElement){const c=getComputedStyle(e).backgroundColor;if(!/, 0\)$|transparent/.test(c))return c}return'rgb(255,255,255)'};
      const small=[...document.querySelectorAll('#handoff button,[data-hf="open"]')].filter(b=>b.offsetParent&&b.getBoundingClientRect().height<43.9).map(b=>b.textContent.trim());
      const low=[...document.querySelectorAll('#handoff button,#hf-note,#hf-air,[data-hf="open"]')].filter(e=>e.offsetParent&&e.textContent.trim()).filter(e=>{const a=L(getComputedStyle(e).color),b=L(bg(e));return(Math.max(a,b)+.05)/(Math.min(a,b)+.05)<4.5}).map(e=>e.textContent.trim().slice(0,20));
      return{over:document.documentElement.scrollWidth>innerWidth,small,low};
     });
     same(look,{over:false,small:[],low:[]},`dark=${!!o.dark} ${mode} ${vw}px`);
    }
   }
   must(!op.errs.length,op.errs[0]);
  }finally{down=false}
  await op.context().close();
 }
});

(async()=>{
 const srv=http.createServer((q,r)=>{if(down)return q.socket.destroy();let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'text/plain'});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;
 const exe=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||process.env.COMPASS_CHROMIUM_EXECUTABLE;
 browser=await chromium.launch(exe?{executablePath:exe}:{});let bad=0;
 for(const [n,fn] of tests){try{await fn();console.log('  ✓ '+n)}catch(e){bad++;console.log('  ✗ '+n+'\n      '+String(e.message).split('\n')[0])}}
 console.log(`\nAcceptance (handoff): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==8?1:0);
})();
