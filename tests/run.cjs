/* OMS Compass automated checks (software behavior only — not clinical validation).
 Run: npm i -D playwright && npx playwright install chromium && node tests/run.cjs
 Loads index.html in a phone-sized Chromium; external requests blocked.
 Existing-content fixtures explicitly select draft mode. New tests cover its default and reset. */
const path=require('path');const {chromium,devices}=require('playwright');
const FILE=process.env.COMPASS_TEST_URL||'file://'+path.resolve(__dirname,'..','index.html');
/* Chromium does not reliably keep file:// localStorage across a reload (about 1 in 4 runs loses every key the page wrote,
 even after waiting). Real users load over https, so sections that check device settings survive a reload use a local http server. */
let persistSrv=null;
async function persistURL(){if(/^https?:/.test(FILE))return FILE;if(!persistSrv){const http=require('http'),fs=require('fs'),root=path.resolve(__dirname,'..'),T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',webmanifest:'application/manifest+json'};
 persistSrv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(root,u);if(!f.startsWith(root)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream','cache-control':'no-cache'});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>persistSrv.listen(0,'127.0.0.1',r))}return `http://127.0.0.1:${persistSrv.address().port}/index.html`}
const localOnly=r=>/^(127\.0\.0\.1|localhost)$/.test(new URL(r.request().url()).hostname)?r.continue():r.abort();
let pass=0,fail=0;const fails=[];
function ok(c,msg){if(c){pass++}else{fail++;fails.push(msg);console.log('  ✗ '+msg)}}
async function fresh(ctx){const page=await ctx.newPage();
 page.on('pageerror',e=>{fail++;fails.push('pageerror: '+e.message);console.log('  ✗ pageerror '+e.message)});
 await page.route(/^https?:\/\//,localOnly);
 await page.goto(FILE);await page.waitForSelector('#in-q');await page.evaluate(()=>{S.draftMode=true});return page}
const E=(page,fn,arg)=>page.evaluate(fn,arg);
const openSet=async page=>{if(!(await page.evaluate(()=>{const d=document.getElementById('settings');return !!(d&&d.open)})))await page.click('#settings summary')};

(async()=>{
 const browser=await chromium.launch(process.env.COMPASS_CHROMIUM_EXECUTABLE?{executablePath:process.env.COMPASS_CHROMIUM_EXECUTABLE}:{});
 const ctx=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});
 await ctx.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','author')}catch(e){}});
 let page=await fresh(ctx);

 console.log('1. Brand and generic searches reach the same guidance');
 const pairs=[['Eliquis','apixaban','doac'],['Xarelto','rivaroxaban','doac'],['Pradaxa','dabigatran','doac'],['Coumadin','warfarin','warfarin'],['Plavix','clopidogrel','antiplatelet'],['Brilinta','ticagrelor','antiplatelet'],['Prolia','denosumab','antires'],['Zometa','zoledronic acid','antires'],['Fosamax','alendronate','antires'],['Ozempic','semaglutide','glp1'],['Mounjaro','tirzepatide','glp1'],['Jardiance','empagliflozin','sglt2'],['Farxiga','dapagliflozin','sglt2'],['Medrol','methylprednisolone','steroid'],['HbA1c','A1C','a1c'],['PT/INR','INR','inr'],['platelets','thrombocytopenia','plt'],['eGFR','dialysis','renal'],['radiotherapy','osteoradionecrosis','rad']];
 for(const [a,b,id] of pairs){const r=await E(page,([a,b])=>[findHits(a).map(h=>h.f.id),findHits(b).map(h=>h.f.id)],[a,b]);
  ok(r[0][0]===id&&r[1][0]===id,`${a} / ${b} → ${id} (got ${r[0]} / ${r[1]})`)}
 for(const t of ['xeralto','eliqis','ozempick','plavics'])ok((await E(page,t=>findHits(t).length,t))>0,`typo “${t}” finds a finding`);
 for(const t of ['sinus','implant','extraction','infection','sedation','avulsion','Dantrium','biopsy','canine','nerve'])ok((await E(page,t=>findHits(t).length,t))===0,`“${t}” does not trigger a false finding`);
 await page.fill('#in-q','Eliquis');ok(await page.locator('#hits [data-find="doac"]').count()===1,'UI: Eliquis shows the DOAC finding (live-app regression)');
 await page.fill('#in-q','metoprolol');const nm=await page.locator('#hits .nomatch').innerText();ok(/not the same as “no surgical implications/.test(nm),'Unsupported query is explicit, not “no implications”');
 const same=await E(page,()=>{openFind('doac','Eliquis');const a=JSON.stringify(fPlan(FX.doac));newPatient();S.draftMode=true;openFind('doac','apixaban');const b=JSON.stringify(fPlan(FX.doac));newPatient();S.draftMode=true;return a===b});
 ok(same,'Brand and generic open identical DOAC plans (agent preset apixaban both ways)');

 console.log('2. Unknown never yields a negative finding or definitive clearance');
 const r2=await E(page,()=>{const bad=[];let n=0;
  for(const m of MODS){for(const [id,nd] of Object.entries(m.nodes)){if(!nd.q)continue;S.ans={};S.inp={};
    /* reach this node by walking, answering Unknown here */
    const path={};let cur=m.start,g=0;while(cur&&cur!==id&&g++<40){const x=m.nodes[cur];if(!x)break;if(x.note){cur=x.next;continue}if(x.out)break;
     const yes=x.yes,ok=(function reach(k,d){if(d>40||!k)return false;if(k===id)return true;const z=m.nodes[k];if(!z)return false;if(z.note)return reach(z.next,d+1);if(z.out)return false;return reach(z.yes,d+1)||reach(z.no,d+1)})(yes,0);path[cur]=ok;cur=ok?x.yes:x.no}
    if(cur!==id)continue;S.ans[m.id]={...path,[id]:'u'};const w=walk(m);n++;
    if(w.out||!w.unk)bad.push(m.id+'.'+id)}}
  S.ans={};return{n,bad}});
 ok(r2.bad.length===0,`Unknown halts every module path (${r2.n} questions checked; bad: ${r2.bad.join(',')})`);
 const r2b=await E(page,()=>{const bad=[];
  for(const f of FIND){for(let i=0;i<400;i++){newPatient();S.draftMode=true;S.fid=f.id;
   for(let pass=0;pass<4;pass++)fQs(f).forEach(q=>{if(S.pf[q.k]!==undefined)return;const r=Math.random();
    if(q.type==='num'){if(r<.7)S.pf[q.k]=String(q.k==='plt'?Math.round(Math.random()*300):q.k==='a1c'?(5+Math.random()*6).toFixed(1):q.k==='age'?'50':(0.9+Math.random()*4).toFixed(1))}
    else if(r<.85)S.pf[q.k]=[...q.opts.map(o=>o[0]),'u'][Math.floor(Math.random()*(q.opts.length+1))]});
   prune();const p=fPlan(f);const open=fQs(f).some(q=>!q.optional&&!has(S.pf[q.k]));
   if(open&&!p.prov)bad.push(f.id+':not provisional '+JSON.stringify(S.pf));
   if(open&&p.d==='proceed'&&!p.prov)bad.push(f.id+':clearance');
   if(!DISP[p.d])bad.push(f.id+':bad disp '+p.d)}}
  newPatient();S.draftMode=true;return bad.slice(0,5)});
 ok(r2b.length===0,'Findings: unanswered/Unknown always provisional (2,400 random cases) '+r2b.join(' | '));
 const r2c=await E(page,()=>{const t=[];const P=(id,pf)=>{newPatient();S.draftMode=true;Object.assign(S.pf,pf);S.fid=id;prune();return fPlan(FX[id])};
  t.push(['glp1 GI unknown ≠ No',P('glp1',{anes:'sed',glpEsc:'n',glpGi:'u'}).d!=='proceed']);
  t.push(['warfarin INR date unknown → verify',P('warfarin',{proc:'low',inr:'2.1',inrAge:'u',ap:'n'}).d==='investigate']);
  t.push(['antires dosing unknown → verify, plan as oncologic',P('antires',{proc:'high',exposed:'n',arInd:'u'}).d==='investigate']);
  t.push(['DOAC procedure unknown → provisional',P('doac',{doacAg:'api'}).prov===true]);
  t.push(['module preop: Unknown on stent question gives no plan',(()=>{S.ans={preop:{a:'u'}};const w=walk(M('preop'));return!w.out&&!!w.unk})()]);
  newPatient();S.draftMode=true;return t});
 r2c.forEach(([m,v])=>ok(v,m));

 console.log('3. Units, invalid values, dates and trends');
 const r3=await E(page,()=>{const P=(id,pf)=>{newPatient();S.draftMode=true;Object.assign(S.pf,pf);S.fid=id;prune();return fPlan(FX[id])};const t=[];
  let p=P('warfarin',{proc:'low',inr:'25',inrAge:'d1',ap:'n'});t.push(['INR 25 treated as possibly real → urgent verification, no surgery',p.d==='refer'&&/verify urgently/.test(p.act)&&!/invalid/i.test(p.act)]);
  p=P('warfarin',{proc:'low',inr:'4.2',inrAge:'d1',ap:'n'});t.push(['INR 4.2 → defer',p.d==='defer']);
  p=P('warfarin',{proc:'high',inr:'3.6',inrAge:'d1',ap:'n'});t.push(['INR 3.6 → defer (author threshold 3.5, labeled)',p.d==='defer'&&p.basis==='au'&&/SDCEP allows/.test(p.steps.join(' '))]);
  p=P('warfarin',{proc:'high',inr:'3.4',inrAge:'d1',ap:'n'});t.push(['INR 3.4 recent → continue',p.d==='modify'&&/continue warfarin/.test(p.act)]);
  p=P('warfarin',{proc:'low',inr:'2.5',inrAge:'old',ap:'n'});t.push(['INR >72 h → repeat',p.d==='investigate'&&/Repeat within 24 h/.test(p.act)]);
  p=P('warfarin',{proc:'low',inr:'2.5',inrAge:'d3',stable:'y',ap:'n'});t.push(['INR 25–72 h stable → proceed',p.d==='proceed'&&!p.prov]);
  p=P('plt',{proc:'high',plt:'150000',pltU:'k',pltAge:'wk',pltTrend:'st',pltCause:'itp'});t.push(['raw count in ×10³ unit flagged',/raw count/.test(p.act)]);
  p=P('plt',{proc:'high',plt:'45000',pltU:'raw',pltAge:'wk',pltTrend:'st',pltCause:'itp'});t.push(['45,000/µL → 45 → refer for surgical',p.d==='refer'&&/45 ×10⁹/.test(p.act)]);
  p=P('plt',{proc:'low',plt:'45',pltU:'k',pltAge:'wk',pltTrend:'st',pltCause:'itp'});t.push(['45 for simple extraction → proceed with changes',p.d==='modify']);
  p=P('plt',{proc:'low',plt:'45',pltU:'k',pltAge:'wk',pltTrend:'fall',pltCause:'itp'});t.push(['falling trend → verify first',p.d==='investigate']);
  p=P('plt',{proc:'low',plt:'45',pltU:'k',pltAge:'old',pltTrend:'st',pltCause:'itp'});t.push(['old platelet result → verify first',p.d==='investigate']);
  p=P('a1c',{a1c:'75',a1cU:'mmol',a1cAge:'r3',urg:'el'});t.push(['75 mmol/mol → ≈9.0% → higher risk, not deferred on A1C alone',p.d==='modify'&&/≈9\.0\d?%/.test(p.act)&&/Not a stand-alone/.test(p.act)]);
  p=P('a1c',{a1c:'64',a1cU:'pct',a1cAge:'r3',urg:'el'});t.push(['64 entered as % flagged wrong unit',/mmol\/mol/.test(p.act)&&p.d==='investigate']);
  p=P('a1c',{a1c:'9.1',a1cU:'pct',a1cAge:'r3',urg:'urg'});t.push(['A1C 9.1 urgent → not deferred',p.d!=='defer']);
  p=P('a1c',{a1c:'7.1',a1cU:'pct',a1cAge:'old',urg:'el'});t.push(['A1C older than 3 months → verify',p.d==='investigate']);
  newPatient();S.draftMode=true;return t});
 r3.forEach(([m,v])=>ok(v,m));
 // UI: typing a number keeps focus and updates the action live
 await E(page,()=>{newPatient();S.draftMode=true;S.pf.proc='low';S.pf.inrAge='d1';S.pf.ap='n';openFind('warfarin','warfarin')});
 await page.click('#pf-inr');await page.keyboard.type('4.5');
 ok(await E(page,()=>document.activeElement&&document.activeElement.id==='pf-inr'),'Typing INR keeps the field focused (no re-render)');
 ok(/Defer/i.test(await page.locator('#ftop').innerText()),'Action updates live while typing (INR 4.5 → Defer)');
 ok(await E(page,()=>document.getElementById('pf-inr').getAttribute('inputmode')==='decimal'),'INR field uses a decimal keypad');

 console.log('4. Procedure and anesthesia questions only when relevant');
 const r4=await E(page,()=>{newPatient();S.draftMode=true;const ks=id=>{S.fid=id;prune();return fQs(FX[id]).map(q=>q.k)};const t=[];
  t.push(['GLP-1 asks anesthesia, not procedure',ks('glp1').includes('anes')&&!ks('glp1').includes('proc')]);
  t.push(['GLP-1 GI questions hidden until sedation',!ks('glp1').includes('glpGi')]);S.pf.anes='sed';t.push(['GLP-1 GI questions shown for sedation',ks('glp1').includes('glpGi')]);
  newPatient();S.draftMode=true;t.push(['DOAC asks procedure, not anesthesia',ks('doac').includes('proc')&&!ks('doac').includes('anes')]);
  S.pf.doacAg='riv';S.pf.proc='high';t.push(['No dose-timing question: DOAC continues uninterrupted (author decision)',!ks('doac').includes('doacTime')]);
  newPatient();S.draftMode=true;t.push(['Kidney card asks no procedure/anesthesia',!ks('renal').some(k=>['proc','anes','urg'].includes(k))]);
  t.push(['HbA1c asks urgency only',ks('a1c').includes('urg')&&!ks('a1c').includes('proc')]);
  newPatient();S.draftMode=true;return t});
 r4.forEach(([m,v])=>ok(v,m));

 console.log('5. Context changes recompute and drop stale answers');
 const r5=await E(page,()=>{newPatient();S.draftMode=true;S.asmt=['glp1','doac'];const t=[];
  Object.assign(S.pf,{anes:'sed',glpEsc:'n',glpGi:'y'});prune();t.push(['GLP-1 + GI symptoms under sedation → defer',fPlan(FX.glp1).d==='defer']);
  S.pf.anes='la';prune();t.push(['Switch to local → GI answer dropped',S.pf.glpGi===undefined&&S.pf.glpEsc===undefined]);t.push(['…and plan recomputed (no deferral)',fPlan(FX.glp1).d!=='defer']);
  S.pf.anes='sed';prune();t.push(['Back to sedation → asked again, not remembered',S.pf.glpGi===undefined&&fPlan(FX.glp1).d==='investigate']);
  Object.assign(S.pf,{doacAg:'riv',proc:'high',ap:'n'});prune();t.push(['Rivaroxaban, higher risk → continue without interruption, labeled author’s practice',/without interruption/.test(fPlan(FX.doac).act)&&fPlan(FX.doac).basis==='au']);
  S.pf.proc='low';prune();t.push(['Low risk → continue without interruption',/Continue without interruption/.test(fPlan(FX.doac).act)]);
  newPatient();S.draftMode=true;return t});
 r5.forEach(([m,v])=>ok(v,m));
 // UI: changing context in the assessment view updates the finding rows
 await E(page,()=>{newPatient();S.draftMode=true;S.asmt=['doac'];S.pf.doacAg='api';S.pf.ap='n';S.ctxOpen=true;asmtView()});
 await page.click('[data-pf="proc"][data-pv="high"]');ok(/author’s practice/i.test(await page.locator('#arest').innerText()),'Assessment: choosing higher-risk procedure updates the DOAC row');
 await page.click('[data-pf="proc"][data-pv="low"]');ok(/Continue without interruption/i.test(await page.locator('#arest').innerText()),'Assessment: switching back updates it again');

 console.log('6. Combined findings expose supported conflicts and unresolved issues');
 const r6=await E(page,()=>{newPatient();S.draftMode=true;S.asmt=['doac','antiplatelet','renal'];Object.assign(S.pf,{proc:'high',doacAg:'api',apReg:'asp',dial:'no',esrd:'n',ap:'y'});const m=asmtModel();newPatient();S.draftMode=true;
  return{conf:m.conf.map(c=>c.t),worst:m.od,miss:m.miss}});
 ok(r6.conf.some(t=>/Anticoagulant \+ antiplatelet/.test(t)),'Conflict: anticoagulant + antiplatelet');
 ok(r6.conf.some(t=>/avoid NSAIDs/.test(t)),'Conflict: NSAID analgesia vs antithrombotic/kidney');
 ok(r6.conf.some(t=>/another bleeding risk/.test(t)),'Overlap: antithrombotic + renal impairment');
 ok(r6.worst==='investigate','Overall = most restrictive (verify first)');
 const r6d=await E(page,()=>{newPatient();S.draftMode=true;S.asmt=['doac','antiplatelet'];Object.assign(S.pf,{proc:'low',doacAg:'api',apReg:'asp',ap:'n'});const m=asmtModel();newPatient();S.draftMode=true;return{od:m.od,c:m.conf.map(c=>c.t)}});
 ok(r6d.od==='investigate'&&r6d.c.some(t=>/reconcile/.test(t)),'Contradictory entries (antiplatelet listed vs “no antiplatelet”) flagged and overall raised');
 const r6b=await E(page,()=>{newPatient();S.draftMode=true;S.asmt=['glp1'];S.pf.anes='la';const m=asmtModel();newPatient();S.draftMode=true;return m.conf.length});ok(r6b===0,'No invented conflicts for a single finding');
 const r6c=await E(page,()=>{newPatient();S.draftMode=true;S.asmt=['doac','glp1'];const m=asmtModel();newPatient();S.draftMode=true;return{miss:m.miss,prov:m.prov}});ok(r6c.prov&&r6c.miss.length>=2,'Unresolved items listed when context is missing');
 // copy text is de-identified and complete
 const txt=await E(page,()=>{newPatient();S.draftMode=true;S.asmt=['doac'];Object.assign(S.pf,{age:'67',proc:'high',doacAg:'api',ap:'n'});const t=asmtText();newPatient();S.draftMode=true;return t});
 ok(/age: 67 y|Age: 67 y/.test(txt)&&/DOAC/.test(txt)&&!/\d{1,2}\/\d{1,2}\/\d{2,4}/.test(txt),'Copied note has context and findings, no dates');

 console.log('7. New patient clears all patient-specific state');
 await E(page,()=>{newPatient();S.draftMode=true;S.lang='es';S.site='bayside';S.asmt=['doac'];S.pf={proc:'high',age:'70',doacAg:'api'};S.ans={preop:{a:false,b:true}};S.inp={preop:{sbTouched:true,sb_s:true}};S.wt=80;S.rcri={0:true};S.asa='3';S.q='eliquis';loadTri('CT1;preop:a0,b1;asa:3;sb:4');home()});
 ok(await page.locator('#abar:not([hidden])').count()===1,'Bottom bar visible once patient data exists');
 await page.click('#abar [data-newpt]');ok(/Tap again/.test(await page.locator('#abar .np').innerText()),'New patient asks for a second tap');
 await page.click('#abar [data-newpt]');
 const st=await E(page,()=>({pf:Object.keys(S.pf).length,asmt:S.asmt.length,ans:Object.keys(S.ans).length,inp:Object.keys(S.inp).length,tri:!!S.tri,wt:S.wt,rcri:Object.keys(S.rcri).length,asa:S.asa,q:S.q,lang:S.lang,site:S.site,has:hasPatient(),qval:document.getElementById('in-q').value,ls:Object.keys(localStorage),ss:Object.keys(sessionStorage),hash:location.hash}));
 ok(!st.pf&&!st.asmt&&!st.ans&&!st.inp&&!st.tri&&!st.wt&&!st.rcri&&!st.asa&&!st.q&&!st.has&&st.qval==='','All patient-specific state cleared '+JSON.stringify(st));
 ok(st.lang==='es'&&st.site==='bayside','Non-clinical preferences kept (language, site)');
 ok(st.ls.every(k=>['omsCompassAck','oms_compass_practice_mode'].includes(k))&&st.ss.length===0,'Storage holds only the disclaimer acknowledgement and the migrated mode preference (v3.10)');
 ok(await page.locator('#abar[hidden]').count()===1,'Bottom bar hides after clearing');

 console.log('7b. No clinical data in URLs');
 await page.close();page=await ctx.newPage();await page.route(/^https?:\/\//,localOnly);await page.goto(FILE+'#triage=CT1;preop:a0,b1;asa:3');await page.waitForSelector('.bar');
 const t7=await E(page,()=>({hash:location.hash,tri:!!S.tri,err:S.triErr}));
 ok(!/triage|CT1/i.test(t7.hash)&&!t7.tri&&/no longer carry data/.test(t7.err),'Old triage link is wiped unread and explains paste-only');
 await page.fill('#in-tri','CT1;preop:a0,b1;asa:3;sb:4');await page.click('[data-triload]');
 ok(await E(page,()=>!!S.tri&&!/CT1|triage/i.test(location.href)),'Pasted triage code loads without touching the URL');
 await E(page,()=>{newPatient();S.draftMode=true;openFind('doac','Eliquis');S.pf.proc='high'});ok(await E(page,()=>!/eliquis|doac|high/i.test(location.href)),'Finding view keeps the URL clean');

 console.log('8. Existing modules, SOS, calculators, references, handouts');
 page=await fresh(ctx);
 const r8=await E(page,()=>{const bad=[];for(const m of MODS){try{open(m.id);if(!document.getElementById('flow').innerHTML)bad.push(m.id)}catch(e){bad.push(m.id+':'+e.message)}}
  for(const v of ['emergency','calc','ref','handouts','new']){try{view(v);if(!document.getElementById('vbody').innerHTML.length)bad.push(v)}catch(e){bad.push(v+':'+e.message)}}return{n:MODS.length,bad}});
 ok(r8.bad.length===0&&r8.n===50,`All ${r8.n} modules and 5 tabs render (bad: ${r8.bad})`);
 await E(page,()=>home());await page.fill('#in-q','Dantrium');ok(await page.locator('#hits [data-em]').count()>0,'Search still reaches SOS (Dantrium)');
 await page.fill('#in-q','avulsion');ok(await page.locator('#hits [data-open="dentotrauma"]').count()>0,'Search still reaches modules (avulsion)');
 await page.fill('#in-q','laceration');ok(await page.locator('#hits [data-open="lac"]').count()>0,'Search reaches facial laceration');
 await page.fill('#in-q','tooth removal');ok(await page.locator('#hits [data-ho]').count()>0,'Search still reaches handouts');
 // Patient tab: renamed from Post-op; FAQs
 ok(await E(page,()=>{home();const t=document.querySelector('[data-view="handouts"]');return t&&t.textContent==='Patient'}),'Tab labelled “Patient”');
 const fq=await E(page,()=>{S.lang='en';view('handouts');return{n:FAQ.length,dom:FAQ.filter(f=>document.getElementById('ho-'+f.id)).length,proc:FAQ.filter(f=>f.k==='proc').length,dx:FAQ.filter(f=>f.k==='dx').length,
  par:FAQ.every(f=>f.t.en&&f.t.es&&f.i.en.length===f.i.es.length&&f.i.en.concat(f.i.es).every(x=>x.length===2&&x[0]&&x[1])),src:FAQ.every(f=>f.src.length&&f.src.every(k=>SRC[k])),uniq:new Set([...HO,...FAQ].map(x=>x.id)).size===HO.length+FAQ.length,heads:!!document.getElementById('ho-sec-proc')&&!!document.getElementById('ho-sec-dx')}});
 ok(fq.n===15&&fq.dom===15&&fq.proc===8&&fq.dx===7&&fq.heads,`Patient tab shows 8 procedure + 7 diagnosis FAQs (got ${fq.proc}+${fq.dx}, rendered ${fq.dom})`);
 ok(fq.par&&fq.src&&fq.uniq,'FAQs: EN/ES question counts match, sources resolve, ids unique');
 await E(page,()=>home());await page.fill('#in-q','dry socket');ok(await page.locator('#hits [data-ho="fao"]').count()===1,'Search reaches the dry socket FAQ');
 const ft=await E(page,()=>{S.site='young';return faqText(FAQ.find(f=>f.id==='fwis'),'es')});ok(/^Extracción de muelas del juicio/.test(ft)&&/Teléfono: \(401\) 273-7802\n/.test(ft),'FAQ share text in Spanish with office phone');
 ok(await E(page,()=>Object.entries(FAQ_FOR).every(([m,f])=>M(m)&&FAQ.some(x=>x.id===f))&&FAQ.every(f=>Object.values(FAQ_FOR).includes(f.id))),'Every FAQ is linked from a real module');
 await E(page,()=>{newPatient();S.draftMode=true;S.ans.ao={};open('ao');for(let i=0;i<12&&!document.querySelector('.plan');i++){const b=document.querySelector('.cur [data-a]');if(!b)break;b.click()}});
 const fb=page.locator('.plan [data-ho="fao"]');if(await fb.count()){await fb.click();ok(await E(page,()=>S.view==='handouts'&&document.getElementById('ho-fao').open),'Dry socket plan “Patient FAQ” opens the FAQ on the Patient tab')}else ok(false,'Dry socket plan shows a Patient FAQ button');
 // v3.8 Ref cards
 const rf=await E(page,()=>({n:REF.length,src:REF.every(r=>r.src.every(k=>SRC[k])),bad:REF.filter(r=>!r.t||!r.i.length).length}));
 ok(rf.n===25&&rf.src&&rf.bad===0,`Ref: 25 cards, every source resolves (got ${rf.n})`);
 for(const [q,t] of [['Nikolsky','Oral pathology chairside framework'],['hyaluronidase','Filler complications & vision loss'],['ameloblastoma','Odontogenic cysts & tumors: management'],['narrow ridge','GBR & narrow ridge'],['external hex','Implant biomechanics & restorative space'],['trigeminal','Orofacial pain red flags'],['amoxicillin','Implant antibiotic prophylaxis']])
  ok(await E(page,([q,t])=>{S.refq=q;view('ref');const s=[...document.querySelectorAll('#vbody details.box summary')].map(x=>x.textContent);S.refq='';return s.some(x=>x.includes(t))},[q,t]),`Ref search “${q}” finds ${t}`);
 ok(await E(page,()=>{S.refq='hyaluronidase';view('ref');const t=document.querySelector('#vbody details.box summary').textContent;S.refq='';return!/Unverified draft/.test(t)&&/Filler complications/.test(t)}),'Signed-off Ref card (hyaluronidase, Dec 13, 2026) is no longer labelled Unverified draft');
 // Standalone patient page (/handouts/) mirrors Compass text
 const cmp=await E(page,()=>JSON.stringify({HO:HO.map(({id,t,i})=>({id,t,i})),FAQ:FAQ.map(({id,k,t,i})=>({id,k,t,i})),OG:OG.map(({id,t,o,r})=>({id,t,o,r}))}));
 const hp=await ctx.newPage();hp.on('pageerror',e=>{fail++;fails.push('handouts pageerror: '+e.message)});await hp.route(/^https?:\/\//,localOnly);
 await hp.goto(FILE.replace(/index\.html$/,'handouts/index.html')+'#-en');await hp.waitForSelector('.card');
 ok(await E(hp,()=>JSON.stringify({HO:HO.map(({id,t,i})=>({id,t,i})),FAQ:FAQ.map(({id,k,t,i})=>({id,k,t,i})),OG:OG.map(({id,t,o,r})=>({id,t,o,r}))}))===cmp,'Handouts page: post-op, FAQ and option-grid text identical to Compass');
 ok(await hp.locator('.card').count()===23&&await hp.locator('h3.sec').count()===4,'Handouts page home lists 5 instructions + 15 FAQs + 3 option grids in 4 sections');
 await E(hp,()=>{location.hash='#ogimp-es'});await hp.waitForFunction(()=>/Reemplazar/.test(document.querySelector('h2')?.textContent||''));ok(await hp.locator('.og h3').count()===6&&/promedios/.test(await hp.locator('#app').innerText()),'Handouts page: #ogimp-es opens the Spanish implant/bridge grid with the caveat');
 await E(hp,()=>{location.hash='#oggraft-zh'});await hp.waitForFunction(()=>/拔牙後/.test(document.querySelector('h2')?.textContent||''));ok(await hp.locator('.og h3').count()===5,'Handouts page: 中文 graft grid');
 await E(hp,()=>{location.hash='#ogcoro-kea'});await hp.waitForFunction(()=>/juízu/.test(document.querySelector('h2')?.textContent||''));ok(await E(hp,()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Handouts page: Kriolu coronectomy grid, no horizontal scroll');await E(hp,()=>{location.hash='#-en'});await hp.waitForSelector('.card');
 await E(hp,()=>{location.hash='#fao-es'});await hp.waitForSelector('.qa');ok(/Alveolitis seca/.test(await hp.locator('h2').innerText())&&await hp.locator('.qa h3').count()===5,'Handouts page: FAQ link #fao-es opens Spanish dry socket FAQ');
 await E(hp,()=>{location.hash='#finf-zh'});await hp.waitForFunction(()=>/牙齒感染/.test(document.querySelector('h2')?.textContent||''));ok(!/英文和西班牙文/.test(await hp.locator('#app').innerText())&&await hp.locator('.qa p.warn').count()===1,'Handouts page: 中文 FAQ in Chinese, no fallback note; 911 answer highlighted');
 await E(hp,()=>{location.hash='#fao-kea'});await hp.waitForFunction(()=>/Alvéolu seku/.test(document.querySelector('h2')?.textContent||''));ok(await hp.locator('.qa h3').count()===5,'Handouts page: Kriolu dry socket FAQ link works');
 ok(await E(hp,()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Handouts page FAQ: no horizontal scroll');await hp.close();
 ok(await E(page,()=>{S.lang='zh';view('handouts');const ok=!/English shown/.test(document.getElementById('vbody').textContent)&&/拔除智齒/.test(document.getElementById('ho-fwis').textContent);S.lang='kea';view('handouts');const ok2=/Tira denti di juízu/.test(document.getElementById('ho-fwis').textContent);S.lang='en';return ok&&ok2}),'Kriolu and 中文 FAQs show in their own language, no fallback note');
 ok(await E(page,()=>{S.lang='en';view('handouts');document.querySelector('#vbody button[data-lang="zh"]').click();const b=document.querySelector('#vbody button[data-lang="zh"]');const r=S.lang==='zh'&&/拔牙後須知/.test(document.getElementById('vbody').textContent)&&b.getAttribute('lang')==='zh-Hant-TW';S.lang='en';return r}),'Handouts tab: tapping 繁體中文 switches to Traditional Chinese (internal key zh, lang zh-Hant-TW)');
 ok(await E(page,()=>FAQ.every(f=>['kea','zh'].every(l=>f.t[l]&&f.i[l].length===f.i.en.length&&f.i[l].every(x=>x.length===2&&x[0]&&x[1])))),'FAQs: Kriolu and 中文 complete, question counts match English');
 ok(await E(page,()=>/^拔除智齒/.test(faqText(FAQ.find(f=>f.id==='fwis'),'zh'))&&/電話: /.test(faqText(FAQ[0],'zh'))),'中文 FAQ share text in Chinese with phone label');

 console.log('9. Basis, assumptions and review status shown');
 await E(page,()=>{newPatient();S.draftMode=true;open('preop')});for(const [id,v] of [['a',0],['b',0],['c',0],['d',0],['d2',0],['org',0],['e',0]])await page.click(`.cur [data-a="${id}"][data-v="${v}"]`);
 const plan=await page.locator('.plan').innerText();
 ok(/Screen result · not a clearance/i.test(plan)&&/Not covered by this screen/.test(plan),'Short screen labelled “not a clearance” with what it did not cover');
 ok(await page.locator('.plan .bas').count()===0&&await page.locator('.plan .rev').count()===1,'Uncited screen result: no basis chip (v3.25.0); review line kept');
 await E(page,()=>{newPatient();S.draftMode=true;S.pf.age='40';S.ans.preop={a:false,b:true};open('preop')});ok(await page.locator('.plan .bas').count()===1||await page.locator('.cur').count()===1,'Cited module plan still shows its basis chip');
 await E(page,()=>{newPatient();S.draftMode=true;open('preop')});for(const [id,v] of [['a',0],['b',0],['c',0],['d',0],['d2',0],['org',0],['e',0]])await page.click(`.cur [data-a="${id}"][data-v="${v}"]`);
 await E(page,()=>{open('sed');S.pf.age='40';S.ans.sed={a:false,b:true,c:false,d:true,e:false};refresh()});ok(/Author’s practice|Unverified draft/i.test(await page.locator('#flow').innerText()),'Personal sedation note labelled author’s practice / unverified');
 await E(page,()=>{newPatient();S.draftMode=true;openFind('doac','Eliquis')});
 ok(await page.locator('#ftop .bas').count()===1,'Finding shows a basis chip');ok(/Provisional action/i.test(await page.locator('#ftop').innerText()),'Finding with missing context says “Provisional”');
 ok(/Planned procedure/.test(await page.locator('#ftop #unc').innerText()),'Finding lists what it depends on (v3.10 unresolved panel)');
 await page.click('#fwhy summary');ok(/Checked: 2026-\d{2}-\d{2}/.test(await page.locator('#fwhy').innerText())&&/clinician review not recorded/.test(await page.locator('#fwhy').innerText()),'Why shows source check date and honest review status');

 console.log('10. Phone controls with the keyboard open');
 await E(page,()=>{newPatient();S.draftMode=true;S.asmt=['warfarin'];openFind('warfarin','warfarin')});
 ok(await page.locator('#abar:not([hidden])').count()===1,'Bar visible before typing');
 await page.click('[data-pf="proc"][data-pv="low"]');await page.click('#pf-inr');
 ok(await E(page,()=>document.body.classList.contains('kb')&&getComputedStyle(document.getElementById('abar')).display==='none'),'Bottom bar hides while a field has focus (keyboard open)');
 const tgt=await E(page,()=>[...document.querySelectorAll('.chips .tg,.abtn,.gobtn,.icon-btn')].filter(b=>b.offsetParent).map(b=>b.getBoundingClientRect().height).filter(h=>h<44).length);
 ok(tgt===0,'All finding/assessment controls ≥44 px tall');
 const ov=await E(page,()=>document.documentElement.scrollWidth<=window.innerWidth+1);ok(ov,'No horizontal scroll at phone width');

 console.log('11. v3.1 medical gate, on-call switch, intraop checklist');
 await E(page,()=>{newPatient();S.draftMode=true;open('extraction')});
 ok(await page.locator('.mgate.g-none').count()===1,'Gate shows "not run" before pre-op answers');
 ok(await page.locator('.mgate [data-open="preop"]').count()===1,'Gate links to Pre-op clearance');
 ok(await E(page,()=>{open('preop');return true})&&await page.locator('.mgate').count()===0,'No gate on Pre-op clearance itself');
 const g=await E(page,()=>{const t=a=>{S.ans.preop=a;return gateModel().tone};
  return{red:t({a:true}),amberHit:t({a:false,b:false,c:true,d:false,d2:false,org:false,e:false}),unk:t({a:false,b:'u'}),inc:t({a:false}),ok:t({a:false,b:false,c:false,d:false,d2:false,org:false,e:false})}});
 ok(g.red==='def','Unstable condition → red gate');ok(g.amberHit==='mod','Antithrombotic → amber gate');
 ok(g.unk==='mod','Unknown on pre-op → amber (never green)');ok(g.inc==='mod','Incomplete pre-op → amber (never green)');ok(g.ok==='ok','Completed clean screen → green');
 await E(page,()=>{S.ans.preop={a:false,b:false,c:false,d:false,d2:false,org:false,e:false};open('implant')});
 ok(/not a clearance/.test(await page.locator('.mgate').innerText()),'Green gate says "not a clearance"');
 await E(page,()=>{newPatient();S.draftMode=true;setOnCall(false);home()});
 ok(await page.locator('#groups [data-open="trauma"]').count()===0&&await page.locator('#groups [data-open="mandfx"]').count()===0,'On-call off hides trauma triage and mandible fracture');
 ok(await page.locator('#groups [data-open="lac"]').count()===0,'On-call off hides facial laceration');
 ok(await page.locator('#groups [data-open="dentotrauma"]').count()===1&&await page.locator('#groups [data-open="infection"]').count()===1,'On-call off keeps dentoalveolar trauma and infection');
 await openSet(page);await page.click('#settings [data-oncall]');
 ok(await page.locator('#settings [data-oncall][aria-checked="true"]').count()===1,'On-call switch turns on');
 ok(await E(page,()=>document.querySelector('#groups .lab.group').textContent==='Hospital on-call'),'On-call group listed first');
 ok(await E(page,()=>{const g=[...document.querySelectorAll('#groups .lab.group')].find(x=>x.textContent==='Hospital on-call');return !!g&&!!g.nextElementSibling.querySelector('[data-open="lac"]')}),'On-call on: facial laceration listed under Hospital on-call');
 ok(await page.locator('#groups [data-open]').count()===await E(page,()=>MODS.filter(m=>!m.hidden&&homeGroup(m,true)!=='Start here').length)&&await page.locator('#pins [data-open="preop"]').count()===1,'On-call on: every visible module listed exactly once (Pre-op clearance in the pinned row, v3.38.0)');
 ok(await E(page,()=>localStorage.getItem('omsCompassOnCall')==='1'),'On-call preference remembered');
 await E(page,()=>{delete S.oc;home()});/* re-read from storage (file:// reloads in headless Chromium can drop unflushed storage) */
 ok(await page.locator('#settings [data-oncall][aria-checked="true"]').count()===1,'On-call preference re-read from storage');
 await openSet(page);await page.click('#settings [data-oncall]');
 await E(page,()=>open('extraction'));
 ok(await page.locator('#fxsheet [data-atab="io"]').count()===1,'Intraop button in the module reference drawer (v3.6 focus mode replaces the bottom bar inside modules)');
 await page.click('#fxsheet .fx-handle');await page.click('#fxsheet [data-atab="io"]');
 ok(await page.locator('.atabs [data-atab="io"].on').count()===1&&await page.locator('.ioi').count()>15,'Drawer opens on the Intraop checklist tab');
 await page.click('[data-io="cnt"]');
 ok(await page.locator('[data-io="cnt"][aria-checked="true"]').count()===1,'Checklist item toggles');
 await page.click('[data-atab="find"]');ok(await page.locator('#arest').count()===1,'Findings tab still shows the assessment');
 await page.click('[data-atab="io"]');ok(await page.locator('[data-io="cnt"][aria-checked="true"]').count()===1,'Checklist state kept across tabs');
 await E(page,()=>{newPatient();S.draftMode=true});ok(await E(page,()=>!Object.values(S.io||{}).some(Boolean)),'New patient clears the checklist');
 ok(await E(page,()=>!Object.keys(localStorage).some(k=>/io|asmt|ans/i.test(k)&&k!=='omsCompassOnCall'&&k!=='omsCompassAck')),'Checklist not written to device storage');
 await E(page,()=>{S.atab='io';asmtView()});
 const t2=await E(page,()=>[...document.querySelectorAll('.ioi,.atabs button,.abtn')].filter(b=>b.offsetParent).map(b=>b.getBoundingClientRect().height).filter(h=>h<44).length);
 ok(t2===0,'Checklist controls ≥44 px tall');
 ok(await E(page,()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Checklist: no horizontal scroll');

 console.log('11b. Photo triage works without the author’s skill');
 const tp=await E(page,()=>({p:TRIAGE_PROMPT,ok:['preop','sed'].every(m=>TRI_STEPS[m].every(([k])=>M(m).nodes[k]&&M(m).nodes[k].q)),url:('https://claude.ai/new?q='+encodeURIComponent(TRIAGE_PROMPT)).length}));
 ok(tp.ok,'Every step id in the prompt is a real question in Pre-op clearance / Office sedation');
 ok(/You may use a pre-op triage skill if you have one, but the output below is required either way/.test(tp.p)&&/CT1;preop:<answers>/.test(tp.p)&&/Never repeat a name/.test(tp.p)&&/never assume it is normal/.test(tp.p),'Prompt is self-contained: output format, de-identification, unknown ≠ normal');
 ok(tp.url<8000,'Hand-off link stays under 8,000 characters ('+tp.url+')');
 const rep='**Red flags:** apixaban; prosthetic aortic valve.\nASA III.\n\n```\nCT1;preop:a0,b1,c1,d0,d20,e1,f1,g0;sed:a0,b1,c1;asa:3;sb:4\n```\nAdvisory only — not a clearance.';
 const pr=await E(page,r=>{const t=parseTri(r);return{err:t.err||'',asa:t.asa,sb:t.sb,b:t.mods&&t.mods.preop&&t.mods.preop.b,d2:t.mods&&t.mods.preop&&t.mods.preop.d2,sb3:t.mods&&t.mods.sed&&t.mods.sed.c}},rep);
 ok(!pr.err&&pr.asa===3&&pr.sb===4&&pr.b===true&&pr.d2===false&&pr.sb3===true,'A whole pasted report (code in a code block) loads correctly');
 ok(/nothing could be read/.test(await E(page,()=>parseTri('Report… CT1;none').err)),'CT1;none explains that nothing was readable');
 await E(page,()=>{newPatient();S.draftMode=true;open('preop')});await page.click('.fx-handle');await page.fill('#in-tri',rep);await page.click('[data-triload]');
 ok(await E(page,()=>!!S.tri&&S.tri.asa===3),'Report pasted into the box loads through the UI');
 await E(page,()=>{newPatient();S.draftMode=true});

 console.log('12. v3.3 quality gate');
 // Gate 1: adult-only sedation scope is distinct from pediatric SOS/LA
 await E(page,()=>{newPatient();S.draftMode=true;S.pf.age='40';view('calc')});
 await page.fill('#in-wt','70');ok(await page.locator('.ctab td:text("Precedex")').count()===1,'Adult: Precedex row shown on Calc');
 await page.fill('#in-age','10');
 ok(await page.locator('#adult-sedation-gate').count()===1&&/13 or older/.test(await page.locator('#adult-sedation-gate').innerText()),'Age 10: lockout card shown (sedation from age 13)');
 const calcTxt=await page.locator('#vbody').innerText();
 ok(!/Precedex|Ketamine|Midazolam|Propofol|Glycopyrrolate/.test(calcTxt.replace(/Adult non-pump IV sedation protocol[^.]*\./,'')),'Age 10: no adult sedation drug rows on Calc');
 ok(await E(page,()=>document.activeElement&&document.activeElement.id==='in-age'),'Typing age keeps the field focused');
 ok(/300 mg \(cap\)\s+8\.8\b/.test(calcTxt)&&/AAPD/.test(calcTxt),'Age 10: LA maximum uses AAPD mg/kg and the AAPD 300 mg cap (lidocaine 300 mg = 8.8 carps at 70 kg)');
 ok(/110 mL\/h/.test(await page.locator('#mfluid').textContent()),'Age 10: 4-2-1 fluids still calculated');
 await page.click('[data-view="emergency"]');ok(await page.locator('#peds-sos').count()===1&&await page.locator('details.em').count()===await E(page,()=>EMS.length),'Age 10: SOS active with pediatric banner');
 ok(/0\.3 mg/.test(await E(page,()=>EMS.find(e=>e.id==='anaph').steps().join(' '))),'SOS anaphylaxis repeat dose scales (0.01 mg/kg; child max 0.3 mg)');
 await E(page,()=>open('sed'));ok(await page.locator('#adult-sedation-gate').count()===1&&await page.locator('.cur').count()===0,'Age 10: Office sedation screen locked out');
 const lk=await E(page,()=>{const r=[];newPatient();S.draftMode=true;S.wt=35;r.push(pedsLock());S.pf.age='14';r.push(pedsLock());delete S.pf.age;S.wt=45;r.push(pedsLock());S.pf.age='11';r.push(pedsLock());newPatient();S.draftMode=true;return r});
 ok(JSON.stringify(lk)==='[true,false,false,true]','Lockout trigger: no age & <40 kg → on; age 14 → off; 45 kg → off; age 11 → on');
 // Gate 2: lb → kg sync
 await E(page,()=>{newPatient();S.draftMode=true;view('calc')});await page.click('#in-lb');await page.keyboard.type('154');
 const w2=await E(page,()=>S.wt);ok(w2===69.9,'154 lb → 69.9 kg (lb ÷ 2.20462, 1 decimal) got '+w2);
 ok(await E(page,()=>document.getElementById('in-wt').value==='69.9'&&document.activeElement.id==='in-lb'),'Calc kg field fills while lb keeps focus');
 ok(/69\.9 kg \(154 lb\)/.test(await page.locator('#wtx').innerText()),'Both units displayed');
 await page.click('[data-view="emergency"]');ok(await E(page,()=>document.getElementById('in-wt').value==='69.9'),'SOS shows the same weight');
 await E(page,()=>{S.ctxOpen=true;S.atab='find';asmtView()});ok(await E(page,()=>document.getElementById('in-wt2').value==='69.9'&&document.getElementById('in-lb2').value==='154'),'Assessment shows the same weight');
 await page.fill('#pf-age','45');await E(page,()=>view('calc'));ok(await E(page,()=>document.getElementById('in-age').value==='45'),'Age typed in the Assessment appears on Calc');
 await page.fill('#in-wt','80');ok(await E(page,()=>document.getElementById('in-lb').value==='176'),'kg → lb display (80 kg → 176 lb)');
 // Gate 3: colleague mode
 await E(page,()=>{newPatient();S.draftMode=true;home()});await openSet(page);await page.click('[data-pm="colleague"]');
 ok(await E(page,()=>localStorage.getItem('oms_compass_practice_mode')==='colleague'),'Practice mode stored under oms_compass_practice_mode');
 await E(page,()=>{S.hoOpen='ext';view('handouts')});
 ok(await page.locator('[data-site]').count()===0&&/Oral & Maxillofacial Surgery — Patient Instructions/.test(await page.locator('#ho-neutral').textContent()),'Colleague: no Dr. Young/Bayside pills, neutral header');
 ok(await E(page,()=>{const t=faqText(FAQ[0],'en');return/^Oral & Maxillofacial Surgery — Patient Instructions/.test(t)&&!/Young|Bayside|401|508/.test(t)}),'Colleague: shared FAQ has neutral header, no practice phone');
 const ht=await E(page,()=>hoText(HO[0],'en'));ok(!/Young|Bayside|401|508|g\.page/.test(ht)&&/^Oral & Maxillofacial Surgery — Patient Instructions/.test(ht),'Colleague: shared handout has no practice name, phone or review link');
 await E(page,()=>{S.pf.age='40';view('calc')});ok(await page.locator('.audisc').count()>=1&&await E(page,()=>{const d=document.querySelector('.auhid');return d.hidden&&/Your sedation protocol/.test(d.textContent)}),'Colleague: Calc sedation protocol collapsed');
 await page.click('.audisc');ok(await E(page,()=>!document.querySelector('.auhid').hidden),'Disclosure opens the author protocol');
 await E(page,()=>{S.refq='socket shield';view('ref')});ok(await E(page,()=>{const b=document.querySelector('#vbody details.box');return!!b&&!b.querySelector('.auhid')&&/Author’s practice:/.test(b.textContent)&&![...b.querySelectorAll('a[href]')].some(a=>/drive\.google\.com|read\.readwise\.io/.test(a.getAttribute('href')||''))}),'Colleague: published-source Ref card (socket shield) is readable with inline Author’s practice labels and zero private links (Batch 22)');
 await E(page,()=>{newPatient();S.draftMode=true;S.pf.age='40';S.ans.sed={a:false,b:true,c:false,d:true,e:false};open('sed')});
 ok(await E(page,()=>{const h=[...document.querySelectorAll('.plan .auhid')];return h.length===1&&/Your card|Precedex/.test(h[0].textContent)&&!/Precedex/.test(document.querySelector('.plan').textContent.replace(h[0].textContent,''))}),'Colleague: author sedation note folded in the Decide plan');
 await E(page,()=>{setPmode('author');newPatient();S.draftMode=true;S.pf.age='40';S.ans.sed={a:false,b:true,c:false,d:true,e:false};open('sed')});
 ok(await page.locator('.plan .audisc').count()===0&&/Precedex/.test(await page.locator('.plan').innerText()),'Author mode: no disclosure, protocol visible');
 await E(page,()=>view('handouts'));ok(await page.locator('[data-site]').count()===2,'Author mode: Dr. Young / Bayside pills back');
 // Gate 4: EMR note
 const note=await E(page,()=>{newPatient();S.draftMode=true;S.asmt=['doac','renal'];Object.assign(S.pf,{age:'72',proc:'high',doacAg:'api',ap:'n'});S.wt=70;S.ans.preop={a:false,b:false,c:true};const t=asmtText();newPatient();S.draftMode=true;return t});
 const heads=['HISTORY:','FINDINGS & RISK:','ANESTHESIA & LIMITS:','PLAN & ALERTS:'],pos=heads.map(h=>note.indexOf('\n'+h));
 ok(pos.every(p=>p>0)&&pos.every((p,i)=>!i||p>pos[i-1]),'Note has the four headers in order');
 ok(/Lidocaine 2% \+ epi: 490 mg = 14\.4 carpules/.test(note)&&/Articaine 4% \+ epi: 490 mg = 7\.2 carpules/.test(note),'Note has calculated LA cartridge limits');
 ok(/ALERT - NSAID \/ anticoagulant conflict: avoid NSAIDs/.test(note),'Note has the NSAID–anticoagulant alert');
 ok(/Age: 72 y; Weight: 70 kg \(154 lb\)/.test(note)&&/Pre-op screen: /.test(note),'Note history has age, both weights and pre-op screen answers');
 ok(/^[\x09\x0a\x20-\x7e]*$/.test(note),'Note is plain ASCII (pastes cleanly into Dentrix/Epic)');
 ok(!/\d{1,2}\/\d{1,2}\/\d{2,4}/.test(note),'Note has no dates');
 const kidNote=await E(page,()=>{newPatient();S.draftMode=true;S.pf.age='9';S.wt=30;const t=asmtText();newPatient();S.draftMode=true;return t});
 ok(/PEDIATRIC LOCKOUT/.test(kidNote)&&/Lidocaine 2% \+ epi: 132 mg = 3\.8 carpules/.test(kidNote)&&/Articaine 4% \+ epi: 210 mg/.test(kidNote),'Pediatric note: lockout line and AAPD-scaled LA (lidocaine 4.4 mg/kg)');
 await E(page,()=>{newPatient();S.draftMode=true;S.pf.age='50';S.wt=70;S.atab='find';asmtView()});ok(await page.locator('[data-acopy]').count()===1,'Copy button available with context only (no findings)');
 // Gate 5: no regression + privacy
 await E(page,()=>{newPatient();S.draftMode=true;S.pf.age='10';S.wt=30;S.wtIn={src:'lb',raw:'66'};home()});
 await page.click('#abar [data-newpt]');await page.click('#abar [data-newpt]');
 const st5=await E(page,()=>({wt:S.wt,wtIn:S.wtIn,age:S.pf.age,ls:Object.keys(localStorage).sort()}));
 ok(!st5.wt&&!st5.wtIn&&!st5.age,'New patient clears age, kg and lb');
 ok(st5.ls.every(k=>['omsCompassAck','omsCompassOnCall','oms_compass_practice_mode','oms_compass_recents'].includes(k)),'Storage holds only device preferences '+st5.ls.join(','));
 await E(page,()=>view('calc'));const small=await E(page,()=>[...document.querySelectorAll('.pmode .tg,.wtbar input,.audisc,.toggles .tg')].filter(b=>b.offsetParent).map(b=>b.getBoundingClientRect().height).filter(h=>h<44).length);
 await E(page,()=>home());const small2=await E(page,()=>[...document.querySelectorAll('.pmode .tg')].filter(b=>b.offsetParent).map(b=>b.getBoundingClientRect().height).filter(h=>h<44).length);
 ok(small===0&&small2===0,'New controls ≥44 px tall');
 for(const v of ['calc','emergency','handouts','ref']){await E(page,v=>view(v),v);ok(await E(page,()=>document.documentElement.scrollWidth<=window.innerWidth+1),`${v}: no horizontal scroll`)}
 ok(await E(page,()=>new RegExp('About · v'+VER.replace(/\./g,'\\.')).test(document.querySelector('.top').textContent)),'Header shows About · current version');
 ok(await E(page,()=>{const o=document.getElementById('offl');return!!o&&o.hidden===!swOK()}),'Offline badge reflects service-worker control');

 console.log('13. v3.3.1 audit — reported defects, Unknown, units, boundaries, conflicts, modes, search, phone');
 await E(page,()=>{newPatient();S.draftMode=true;setPmode('author')});
 // R1 pediatric SOS
 await E(page,()=>{S.pf.age='9';S.wt=30;view('emergency')});
 const sosTxt=await E(page,()=>{document.querySelectorAll('details.em').forEach(d=>d.open=true);return document.getElementById('vbody').innerText});
 ok(!/120–200 J|1 mg IV\/IO q3–5|amiodarone 300 mg|Aspirin 160–325|Nitroglycerin 0\.4|atropine 1 mg IV/i.test(sosTxt),'Age 9, 30 kg: no adult arrest doses, shock energies, aspirin, nitroglycerin or adult atropine on SOS');
 ok(/60 J/.test(sosTxt)&&/120 J/.test(sosTxt)&&/0\.3 mg IV\/IO/.test(sosTxt)&&/150 mg IV\/IO/.test(sosTxt),'Pediatric arrest: 2 J/kg = 60 J, 4 J/kg = 120 J, epinephrine 0.3 mg, amiodarone 150 mg at 30 kg');
 ok(/15:2/.test(sosTxt)&&/0\.5 mg IV\/IO|0\.5 mg\b/.test(sosTxt),'Pediatric CPR ratio and atropine capped at 0.5 mg (0.02 mg/kg = 0.6 → 0.5)');
 ok(/2 mg IV\/IO\/IM/.test(sosTxt)&&/flumazenil 0\.2 mg \(max\) IV over 15 s/.test(sosTxt),'Naloxone 2 mg (≥20 kg) and flumazenil 0.2 mg (cap) at 30 kg');
 ok(/1 mg IM/.test(sosTxt)&&/15–25 g/.test(sosTxt)&&/50 mg/.test(sosTxt),'Glucagon 1 mg (≥25 kg), dextrose 0.5–1 g/kg (max 25 g), hydrocortisone 50 mg (age 3–12)');
 ok((sosTxt.match(/adult card suppressed/g)||[]).length===5,'Chest pain, stroke, hypertensive crisis, fast rhythm and low blood pressure suppressed with pediatric referral guidance');
 ok(await E(page,()=>['tachy','hypobp'].every(id=>{const d=document.getElementById('em-'+id);return d&&/adult card suppressed/.test(d.textContent)&&!/6 mg rapid|150 mg IV|5–10 mg IV|40–100 mcg|≥150|under 90/.test(d.textContent)})),'Fast rhythm and low BP show only referral guidance to a child (no adult doses or cutoffs)');
 ok(await E(page,()=>{S.pf.age='9';S.wt=null;rebody();return /Enter weight/.test(document.getElementById('peds-sos').textContent)&&/0\.01 mg\/kg/.test(PEDS.arrest.steps().join(' '))}),'Child, no weight: doses shown per kg with a prompt to enter weight');
 ok(await E(page,()=>{newPatient();S.draftMode=true;S.pf.age='40';S.wt=80;return !sosKid()&&/120–200 J/.test(EMS[0].steps().join(' '))}),'Adult: adult algorithm unchanged');
 ok(await E(page,()=>{const r=[];newPatient();S.draftMode=true;S.pf.age='15';S.wt=35;r.push(sosKid());S.wt=60;r.push(sosKid());delete S.pf.age;S.wt=38;r.push(sosKid());newPatient();S.draftMode=true;return JSON.stringify(r)})==='[true,false,true]','SOS child rule: age 15/35 kg → child; age 15/60 kg → adult; no age/38 kg → child');
 // R2 LA age limits
 await E(page,()=>{newPatient();S.draftMode=true;S.pf.age='9';S.wt=30;view('calc')});
 const laT=await page.locator('#vbody table.ctab').last().innerText();
 ok(/Bupivacaine[^\n]*\n?[^\n]*Not recommended under 12 y/.test(laT),'Age 9: bupivacaine blocked (label <12 y)');
 ok(/Articaine 4% \+ epi[\s\S]*210 mg/.test(laT),'Age 9: articaine allowed (≥4 y), 7 mg/kg');
 ok(await E(page,()=>{newPatient();S.draftMode=true;S.pf.age='3';S.wt=15;const r=laRows(15,laKid());newPatient();S.draftMode=true;return r.find(x=>/Articaine/.test(x.n)).blocked&&r.find(x=>/Bupi/.test(x.n)).blocked}),'Age 3: articaine and bupivacaine blocked');
 ok(await E(page,()=>{newPatient();S.draftMode=true;S.pf.age='12';S.wt=45;const r=laRows(45,laKid());newPatient();S.draftMode=true;return !r.find(x=>/Bupi/.test(x.n)).blocked}),'Age 12 boundary: bupivacaine allowed');
 ok(await E(page,()=>{newPatient();S.draftMode=true;S.wt=30;const r=laRows(30,laKid());newPatient();S.draftMode=true;return r.find(x=>/Bupi/.test(x.n)).ageQ}),'No age, 30 kg: bupivacaine row asks for age');
 ok(await E(page,()=>{newPatient();S.draftMode=true;S.pf.age='9';S.wt=30;const t=asmtText();newPatient();S.draftMode=true;return /Bupivacaine 0\.5% \+ epi: NOT RECOMMENDED under 12 y/.test(t)}),'Note marks bupivacaine not recommended at age 9');
 // R3 A1c / R4 steroids
 const cl=await E(page,()=>{const P=(id,pf)=>{newPatient();S.draftMode=true;Object.assign(S.pf,pf);S.fid=id;prune();return fPlan(FX[id])};const o={};
  o.a1c85=P('a1c',{a1c:'8.5',a1cU:'pct',a1cAge:'r3',urg:'el'});o.a1c64=P('a1c',{a1c:'64',a1cU:'mmol',a1cAge:'r3',urg:'el'});o.a1c63=P('a1c',{a1c:'63',a1cU:'mmol',a1cAge:'r3',urg:'el'});o.a1cNoU=P('a1c',{a1c:'9',a1cAge:'r3',urg:'el'});o.a1cU=P('a1c',{a1c:'u',a1cAge:'r3',urg:'el'});
  o.stLow=P('steroid',{anes:'la',proc:'low',stAI:'n',stRisk:'n',stUnwell:'n'});o.stRisk=P('steroid',{anes:'la',proc:'low',stAI:'n',stRisk:'y',stRec:'n',stUnwell:'n'});o.stGA=P('steroid',{anes:'ga',proc:'high',stAI:'n',stRisk:'y',stRec:'n',stUnwell:'n'});o.stUnk=P('steroid',{anes:'la',proc:'low',stAI:'n',stRisk:'u',stUnwell:'n'});o.stAI=P('steroid',{anes:'la',proc:'low',stAI:'y',stUnwell:'n'});o.stRec=P('steroid',{anes:'la',proc:'low',stAI:'n',stRisk:'y',stRec:'y',stUnwell:'n'});
  newPatient();S.draftMode=true;o.dmStart=M('dm').start;o.dmNoA1cGate=!JSON.stringify(M('dm').nodes).includes('A1C >8% (within 3 months)?');return o});
 ok(cl.a1c85.d!=='defer'&&/Not a stand-alone/.test(cl.a1c85.act),'A1C 8.5% elective: not deferred on A1C alone');
 ok(/≥8%/.test(cl.a1c64.act)&&!/≥8%/.test(cl.a1c63.act),'64 mmol/mol (8.006%, unrounded) counts as ≥8%; 63 does not');
 ok(cl.a1cNoU.d==='investigate'&&cl.a1cNoU.prov,'A1C without a unit is not interpreted');
 ok(cl.a1cU.d==='investigate'&&/not assumed normal/.test(cl.a1cU.act),'A1C Unknown is not assumed normal');
 ok(cl.dmStart==='nA1c'&&cl.dmNoA1cGate,'Diabetes module: A1C is context, not a yes/no gate');
 ok(cl.stLow.d==='proceed'&&cl.stRisk.d==='modify'&&/usual daily dose/.test(cl.stRisk.act)&&/parenteral/.test(cl.stGA.act),'Steroids: low risk → usual dose; at risk, well, under local → usual daily dose; GA → parenteral');
 const cv=await E(page,()=>{const run=(ids,pf)=>{newPatient();S.asmt=ids;Object.assign(S.pf,{proc:'low',anes:'la',urg:'el',...pf});return consultModel().items.map(i=>i.v).join()},D={doacAg:'api',ap:'n',atStop:'n'},W={inr:'2.5',inrAge:'d3',ap:'n',atStop:'n'};
  const r=[run(['doac','antiplatelet'],{...D,apReg:'asp'}),run(['doac','renal'],{...D,dial:'no',esrd:'n'}),run(['doac','warfarin'],{...D,...W,stable:'y'}),run(['warfarin'],{...W,stable:'y'}),run(['warfarin'],{...W,stable:'n'}),run(['warfarin'],W),run(['plt'],{plt:'90',pltAge:'old',pltTrend:'st',pltCause:'itp'})];newPatient();return r});
 ok(cv[0]==='ask,ask'&&cv[1].startsWith('ask')&&cv[2]==='open,open'&&cv[3]==='no'&&cv[4]==='open'&&cv[5]==='open'&&cv[6]==='open','Consults: listed drug pairs, an unstable INR and an old platelet count never give “No letter” ('+cv.join(' | ')+')');
 ok(cl.stUnk.d==='modify'&&/treat as at risk/.test(cl.stUnk.act)&&cl.stUnk.prov,'Steroids: unknown history treated as at risk, provisional');
 ok(/Adrenal insufficiency/.test(cl.stAI.act)&&cl.stRec.d==='proceed','Known AI → cover; documented recovery → usual dose');
 ok(await E(page,()=>{newPatient();S.draftMode=true;S.ans.steroid={a:false,b:'u'};const w=walk(M('steroid'));newPatient();S.draftMode=true;return !!w.unk&&!w.out}),'Steroid module: Unknown risk halts (never “no cover”)');
 // R5 labs
 const lb=await E(page,()=>{const P=(id,pf)=>{newPatient();S.draftMode=true;Object.assign(S.pf,pf);S.fid=id;prune();return fPlan(FX[id])};const o={};
  o.inr18=P('warfarin',{proc:'low',inr:'18',inrAge:'d1',ap:'n'});o.inr10=P('warfarin',{proc:'low',inr:'10',inrAge:'d1',ap:'n'});o.inrU=P('warfarin',{proc:'low',inr:'u',inrAge:'d1',ap:'n'});o.inrBad=P('warfarin',{proc:'low',inr:'abc',inrAge:'d1',ap:'n'});
  o.inrLab7=P('inr',{proc:'low',inr:'7',inrOn:'none'});o.inrLabU=P('inr',{proc:'low',inr:'u',inrOn:'none'});
  o.plt304=P('plt',{proc:'low',plt:'30.4',pltU:'k',pltAge:'wk',pltTrend:'st',pltCause:'itp'});o.plt30=P('plt',{proc:'low',plt:'30',pltU:'k',pltAge:'wk',pltTrend:'st',pltCause:'itp'});o.pltNoU=P('plt',{proc:'high',plt:'45',pltAge:'wk',pltTrend:'st',pltCause:'itp'});o.pltU=P('plt',{proc:'high',plt:'u',pltAge:'wk',pltTrend:'st',pltCause:'itp'});
  newPatient();S.draftMode=true;return o});
 ok(lb.inr18.d==='refer'&&/possibly real/.test(lb.inr18.act)&&lb.inr18.prov,'INR 18: possibly real, urgent verification, no surgery');
 ok(lb.inr10.d==='refer','INR 10 boundary → urgent verification');
 ok(lb.inrU.d==='investigate'&&/not assumed/.test(lb.inrU.act),'INR Unknown → verify, not normal');
 ok(lb.inrBad.d==='investigate'&&/not a usable number/.test(lb.inrBad.act),'Non-numeric INR flagged as entry error');
 ok(lb.inrLab7.d==='refer'&&lb.inrLabU.d==='investigate','INR lab card: 7 off warfarin → urgent; Unknown → verify');
 ok(lb.plt304.d==='modify'&&lb.plt30.d==='refer','Platelets compared unrounded: 30.4 above 30 for simple extraction; 30.0 at threshold → refer');
 ok(lb.pltNoU.d==='investigate'&&/unit/i.test(lb.pltNoU.act)&&lb.pltU.d==='investigate','Platelets: no unit → not interpreted; Unknown → verify');
 await E(page,()=>{newPatient();S.draftMode=true;openFind('plt','platelets')});
 ok(await page.locator('#pf-pltU option[value=""]').count()===1&&await E(page,()=>document.getElementById('pf-pltU').value==='')&&await page.locator('[data-pf="plt"][data-pv="u"]').count()===1,'Numeric field: unit starts unset and Unknown button offered');
 await page.click('[data-pf="plt"][data-pv="u"]');ok(await E(page,()=>S.pf.plt==='u'&&document.getElementById('pf-plt').placeholder==='unknown'),'Tapping Unknown sets the value to Unknown');
 await page.fill('#pf-plt','40');ok(await E(page,()=>S.pf.plt==='40'),'Typing a value replaces Unknown');
 // R7 combined assessment
 const ca=await E(page,()=>{const o={};newPatient();S.draftMode=true;S.asmt=['doac','renal'];Object.assign(S.pf,{proc:'high',doacAg:'api',ap:'n',dial:'hd'});let m=asmtModel();o.dr={od:m.od,prov:m.prov,miss:m.miss.some(x=>/^Resolve conflict/.test(x))};
  newPatient();S.draftMode=true;S.asmt=['glp1','sglt2'];Object.assign(S.pf,{anes:'sed',glpGi:'n',glpEsc:'n',glpRisk:'n'});m=asmtModel();o.gs=m.od;
  newPatient();S.draftMode=true;S.asmt=['doac','renal'];Object.assign(S.pf,{proc:'high',doacAg:'api',ap:'n',dial:'hd'});S.wt=70;const t=asmtText();o.note={unres:/UNRESOLVED - Resolve conflict/.test(t),steps:/Local hemostatic bundle/.test(t),esc:/Escalate if/.test(t)};
  newPatient();S.draftMode=true;S.asmt=['doac'];Object.assign(S.pf,{proc:'high',doacAg:'api',ap:'n'});m=asmtModel();o.single={od:m.od,res:m.miss.some(x=>/^Resolve/.test(x))};newPatient();S.draftMode=true;return o});
 ok(ca.dr.od==='investigate'&&ca.dr.prov&&ca.dr.miss,'Antithrombotic + renal: overall raised to Verify first, conflict listed as unresolved');
 ok(await E(page,(od)=>DRANK[od]>=DRANK.modify,ca.gs),'GLP-1 + SGLT2 under sedation raises at least to Proceed with changes');
 ok(ca.note.unres&&ca.note.steps&&ca.note.esc,'Note carries unresolved conflicts, essential steps and escalation');
 ok(ca.single.od!=='investigate'&&!ca.single.res,'Single finding: no invented conflict');
 await E(page,()=>{newPatient();S.draftMode=true;S.asmt=['doac','renal'];Object.assign(S.pf,{proc:'high',doacAg:'api',ap:'n',dial:'hd'});S.atab='find';asmtView()});
 const asTxt=await page.locator('#arest').innerText();
 ok(/hemostatic bundle/i.test(asTxt)&&/Follow-up \/ escalat(e if|ion)/i.test(asTxt)&&/Resolve conflict/i.test(asTxt),'Assessment screen shows steps, follow-up/escalation and the unresolved conflict');
 await page.click('[data-pf="proc"][data-pv="low"]');const cc=await E(page,()=>{const m=asmtModel();return{od:m.od,doac:fPlan(FX.doac).act,res:m.miss.some(x=>/^Resolve conflict/.test(x))}});
 ok(/Continue without interruption/.test(cc.doac)&&cc.od==='investigate'&&cc.res,'Context change (procedure → low) recomputes the DOAC plan; the renal conflict stays unresolved');
 // R8 practice modes
 const pm=await E(page,()=>{const P=(id,pf)=>{newPatient();S.draftMode=true;Object.assign(S.pf,pf);S.fid=id;prune();return fPlan(FX[id])};const o={};
  setPmode('author');o.aw=P('warfarin',{proc:'high',inr:'3.7',inrAge:'d1',ap:'n'});o.aw33=P('warfarin',{proc:'high',inr:'3.3',inrAge:'d1',ap:'n'});o.ad=P('doac',{proc:'high',doacAg:'api',ap:'n'});o.preopA=M('preop').nodes.nBleed.x;
  setPmode('colleague');o.cw=P('warfarin',{proc:'high',inr:'3.7',inrAge:'d1',ap:'n'});o.cd=P('doac',{proc:'high',doacAg:'api',ap:'n'});o.cdq=(()=>{newPatient();S.draftMode=true;Object.assign(S.pf,{proc:'high',doacAg:'riv'});S.fid='doac';return fQs(FX.doac).map(q=>q.k)})();o.preopC=M('preop').nodes.nBleed.x;
  newPatient();S.draftMode=true;S.asmt=['doac'];Object.assign(S.pf,{proc:'high',doacAg:'api',ap:'n'});o.noteC=asmtText();
  setPmode('author');newPatient();S.draftMode=true;S.asmt=['doac'];Object.assign(S.pf,{proc:'high',doacAg:'api',ap:'n'});o.noteA=asmtText();newPatient();S.draftMode=true;return o});
 ok(pm.aw.d==='defer'&&pm.aw.author==='inr'&&pm.aw.basis==='au','Author: INR 3.7 → defer under author threshold 3.5, labeled author');
 ok(pm.aw33.author==='inr','Author: INR 3.3 (between 3 and 4) shows the author-protocol box');
 ok(pm.ad.author==='doac'&&/without interruption/.test(pm.ad.act),'Author: DOAC uninterrupted, labeled author');
 ok(pm.cw.d==='modify'&&!pm.cw.author&&pm.cd.act&&/skip the morning dose/.test(pm.cd.act)&&!pm.cd.author,'Colleague: SDCEP rules applied (INR 3.7 proceeds; DOAC one-dose retiming)');
 ok(pm.cdq.includes('doacTime'),'Colleague: once-daily DOAC asks dose time');
 ok(/<3\.5 \(author’s protocol/.test(pm.preopA)&&/<4 \(SDCEP\)/.test(pm.preopC),'Pre-op antithrombotic note follows the mode');
 ok(/Practice mode: Colleague/.test(pm.noteC)&&/Practice mode: Author/.test(pm.noteA)&&/Author protocol applied: DOACs/.test(pm.noteA)&&/Guidance instead/.test(pm.noteA),'Note records the mode and any author protocol with the guideline difference');
 await E(page,()=>{newPatient();S.draftMode=true;S.pf.proc='high';S.pf.doacAg='api';S.pf.ap='n';openFind('doac','Eliquis')});
 ok(/Author’s protocol · differs from guidance/i.test(await page.locator('#ftop').innerText())&&/Applies to/.test(await page.locator('#ftop').innerText()),'Finding shows applicability and difference from guidance');
 await E(page,()=>home());await openSet(page);ok(await page.locator('[data-pm="author"]').innerText()==='Author','Mode label reads “Author”');
 ok(/guideline rules where a guideline exists/i.test(await E(page,()=>{setPmode('colleague');home();const t=document.getElementById('pmdesc').textContent;setPmode('author');return t})),'Colleague description states what changes');
 // R9 search
 await E(page,()=>{newPatient();S.draftMode=true;S.pf.doacAg='api';openFind('doac','Xarelto')});
 ok(await E(page,()=>S.pf.doacAg==='api'&&!!S.lkc.doacAg)&&await page.locator('.lkc').count()===1,'Xarelto after apixaban: choice kept, conflict flagged');
 ok(await E(page,()=>{const p=fPlan(FX.doac);return p.prov&&p.d==='investigate'}),'Finding with a lookup conflict is provisional and Verify first');
 ok(await E(page,()=>{S.asmt=['doac'];const m=asmtModel();return m.od==='investigate'&&m.miss.some(x=>/Lookup conflict/.test(x))}),'Lookup conflict raises the assessment and stays unresolved');
 await page.click('[data-lkuse="doacAg"]');ok(await E(page,()=>S.pf.doacAg==='riv'&&!S.lkc.doacAg)&&await page.locator('.lkc').count()===0,'Resolving the conflict switches to rivaroxaban and clears it');
 for(const t of ['ASA','asa 81','Ecotrin','acetylsalicylic acid','Bayer aspirin'])ok(await E(page,t=>findHits(t)[0]&&findHits(t)[0].f.id==='antiplatelet',t),`“${t}” → antiplatelet`);
 ok(await E(page,()=>{newPatient();S.draftMode=true;openFind('antiplatelet','ASA');const v=S.pf.apReg;newPatient();S.draftMode=true;return v==='asp'}),'ASA preset = aspirin alone');
 // R10 add button near recommendation
 await E(page,()=>{newPatient();S.draftMode=true;openFind('doac','Eliquis')});
 const gap=await E(page,()=>Math.round(document.querySelector('[data-addf]').getBoundingClientRect().top-document.querySelector('.disp').getBoundingClientRect().bottom));
 ok(gap>=0&&gap<40&&await E(page,()=>document.querySelector('[data-addf]').getBoundingClientRect().bottom<window.innerHeight),'Add to assessment sits right under the recommendation, on the first screen');
 await page.click('[data-addf]');ok(await E(page,()=>S.asmt.includes('doac'))&&/In assessment/.test(await page.locator('[data-addf]').innerText()),'Add button works from its new place');
 // reset & phone
 await E(page,()=>{newPatient();S.draftMode=true;S.pf.doacAg='api';openFind('doac','Xarelto');S.pf.plt='u'});await E(page,()=>home());
 await page.click('#abar [data-newpt]');await page.click('#abar [data-newpt]');
 ok(await E(page,()=>!S.lkc&&!Object.keys(S.pf).length&&!hasPatient()),'New patient clears lookup conflicts and Unknown lab values');
 for(const v of ['emergency','calc']){await E(page,v=>{S.pf.age='9';S.wt=30;view(v)},v);ok(await E(page,()=>document.documentElement.scrollWidth<=window.innerWidth+1),`${v} (child): no horizontal scroll`)}
 await E(page,()=>{newPatient();S.draftMode=true;openFind('plt','platelets')});
 ok(await E(page,()=>[...document.querySelectorAll('#fdyn button,#fdyn select,#fdyn input')].filter(b=>b.offsetParent).map(b=>b.getBoundingClientRect().height).filter(h=>h<44).length===0),'Finding controls ≥44 px (incl. Unknown, unit select, Add button)');
 await E(page,()=>{newPatient();S.draftMode=true});

 console.log('14. v3.3.3 audit fixes — doses, findings, home and SOS');
 page=await fresh(ctx);
 const d=await E(page,()=>{const t=x=>x.replace(/<[^>]+>/g,'');const r={};newPatient();S.draftMode=true;
  S.wt=80;r.sux=t(EMS.find(e=>e.id==='lspasm').steps()[3]);
  r.lip80=t(EMS.find(e=>e.id==='last').steps().slice(2,4).join(' '));
  S.wt=60;r.lip60=t(EMS.find(e=>e.id==='last').steps().slice(2,4).join(' '));
  S.wt=10;S.pf.age='14';r.mz10=t(EMS.find(e=>e.id==='seizure').steps()[2]);
  S.wt=30;r.mz30=t(EMS.find(e=>e.id==='seizure').steps()[2]);
  S.wt=80;S.pf.age='16';r.la16=Object.fromEntries(laRows(80,laKid()).map(x=>[x.n,x.mg]));
  S.pf.age='40';r.la40=Object.fromEntries(laRows(80,laKid()).map(x=>[x.n,x.mg]));
  S.wt=null;S.pf={};r.lipNo=t(EMS.find(e=>e.id==='last').steps()[2]);return r});
 ok(/240–150|150 mg \(max\)|150 mg/.test(d.sux)&&!/320/.test(d.sux),'Adult IM succinylcholine capped at 150 mg (got '+d.sux+')');
 ok(/100 mL/.test(d.lip80)&&/250 mL over 15–20 min/.test(d.lip80)&&!/120 mL/.test(d.lip80),'LAST >70 kg: 100 mL bolus, 250 mL infusion');
 ok(/90 mL/.test(d.lip60)&&/15 mL\/min/.test(d.lip60),'LAST 60 kg: 1.5 mL/kg and 0.25 mL/kg/min');
 ok(/≥70 kg/.test(d.lipNo)&&/(&lt;|<)70 kg/.test(d.lipNo),'LAST without weight shows both rules');
 ok(/2 mg/.test(d.mz10)&&!/5 mg/.test(d.mz10),'IM midazolam 10 kg = 0.2 mg/kg (got '+d.mz10+')');
 ok(/5 mg IM/.test(d.mz30),'IM midazolam 30 kg = 5 mg');
 ok(d.la16['Lidocaine 2% + epi']===300&&d.la16['Mepivacaine 3% plain']===270&&d.la16['Articaine 4% + epi']===500,'Under 18: pediatric caps 300/270/500 mg (mepivacaine 270 mg per FDA Carbocaine label)');
 ok(d.la40['Lidocaine 2% + epi']===500&&d.la40['Mepivacaine 3% plain']===400,'Adult caps unchanged');
 const fpairs=[['hemophilia','bleeddx'],['von Willebrand','bleeddx'],['TAVR','ie'],['prosthetic joint','ie'],['pacemaker','cied'],['ICD','cied'],['Suboxone','bupe'],['Sublocade','bupe'],['amitriptyline','epix'],['propranolol','epix'],['cocaine','epix'],['tacrolimus','tx'],['kidney transplant','tx']];
 for(const [q,id] of fpairs)ok((await E(page,q=>findHits(q).map(h=>h.f.id),q)).includes(id),`“${q}” finds ${id}`);
 for(const q of ['metoprolol','implant','sinus','sedation','extraction','canine'])ok(!(await E(page,q=>findHits(q).map(h=>h.f.id),q)).some(x=>['bleeddx','ie','cied','bupe','epix','tx'].includes(x)),`“${q}” does not hit a new finding`);
 const fp=await E(page,()=>{const o={};const P=(id,pf)=>{newPatient();S.draftMode=true;Object.assign(S.pf,pf);return fPlan(FX[id])};
  o.bdHigh=P('bleeddx',{proc:'high',bdType:'ha'}).d;o.bdNone=P('bleeddx',{proc:'none',bdType:'vwd'}).d;
  o.ieHi=P('ie',{proc:'low',ieHi:'y'}).act;o.ieNo=P('ie',{proc:'high',ieHi:'n'}).d;o.ieU=P('ie',{proc:'high',ieHi:'u'}).d;
  o.cdMono=P('cied',{cdType:'icd',cdDep:'n',cdMono:'y'}).d;o.cdNo=P('cied',{cdType:'pm',cdDep:'n',cdMono:'n'}).d;
  o.bupe=P('bupe',{}).act;o.coc=P('epix',{epAg:'stim',ep24:'y'}).d;o.tca=P('epix',{epAg:'tca'}).d;o.epU=P('epix',{}).d;
  o.txR=P('tx',{txRecent:'y',txSteroid:'n'}).d;o.txU=P('tx',{}).prov;newPatient();S.draftMode=true;return o});
 ok(fp.bdHigh==='refer'&&fp.bdNone==='proceed','Bleeding disorder: surgery → HTC; exam → proceed');
 ok(/amoxicillin 2 g/.test(fp.ieHi)&&fp.ieNo==='proceed'&&fp.ieU==='investigate','IE: high-risk gets prophylaxis; not high-risk none; Unknown not cleared');
 ok(fp.cdMono==='investigate'&&fp.cdNo==='proceed','CIED: monopolar → device clinic; none → proceed');
 ok(/Continue buprenorphine/.test(fp.bupe),'Buprenorphine: continue');
 ok(fp.coc==='defer'&&fp.tca==='modify'&&fp.epU==='investigate','Epinephrine interactions: cocaine <24 h defers; TCA modifies; unknown investigates');
 ok(fp.txR==='defer'&&fp.txU===true,'Transplant: recent defers; unanswered stays provisional');
 await E(page,()=>{newPatient();S.draftMode=true;home()});
 ok(await page.locator('#settings').count()===1&&!(await E(page,()=>document.getElementById('settings').open)),'Home: settings collapsed by default');
 ok(/On-call off · Author mode/.test(await page.locator('#settings summary').innerText()),'Settings summary shows current state');
 const firstMod=await E(page,()=>document.querySelector('#groups .mod').getBoundingClientRect().top);ok(firstMod<700,'First module visible without scrolling (top '+Math.round(firstMod)+')');
 await E(page,()=>view('emergency'));ok(await page.locator('.jump [data-em]').count()===20,'SOS: one jump chip per card');
 await page.click('.jump [data-em="mh"]');ok(await E(page,()=>document.getElementById('em-mh').open),'SOS: jump chip opens its card');


 console.log('15. v3.4 review — reconciled plan, comparisons, change notices, consultation draft, a11y, phone, offline');
 const dupIds=()=>E(page,()=>{const c={};document.querySelectorAll('[id]').forEach(e=>{c[e.id]=(c[e.id]||0)+1});return Object.keys(c).filter(k=>c[k]>1)});
 const unnamed=()=>E(page,()=>[...document.querySelectorAll('#app button,#app input,#app select,#app textarea')].filter(e=>e.offsetParent!==null).filter(e=>{const t=(e.getAttribute('aria-label')||e.textContent||'').trim();if(e.matches('button'))return!t;const l=e.id&&document.querySelector(`label[for="${e.id}"]`);return!(l||e.getAttribute('aria-label')||e.closest('label'))}).map(e=>e.outerHTML.slice(0,80)));
 // Comparison through the UI: preview only, then explicit Apply
 await E(page,()=>{newPatient();S.draftMode=true;S.asmt=['glp1'];Object.assign(S.pf,{anes:'sed',glpGi:'y',glpEsc:'n'});S.atab='find';asmtView()});
 ok(await page.locator('.reconciled').count()===1,'Assessment shows one reconciled plan');
 ok((await dupIds()).length===0,'Assessment page: no duplicate element IDs ('+(await dupIds()).join(',')+')');
 await page.click('#compare-panel summary');await page.click('[data-cmp="local"]');
 ok(await page.locator('.cmp-result').isVisible(),'Compare: Local-only preview renders');
 ok(await E(page,()=>S.pf.anes==='sed'&&/IV sedation/.test(asmtText())),'Compare: real context and copied note unchanged during preview');
 const tgt15=await E(page,()=>[...document.querySelectorAll('[data-cmp],[data-cmpapply],[data-consult-copy],[data-question]')].filter(e=>e.offsetParent!==null).map(e=>Math.round(e.getBoundingClientRect().height)));
 ok(tgt15.length>=3&&tgt15.every(h=>h>=44),'New controls are at least 44 px tall ('+tgt15.join(',')+')');
 await page.click('[data-cmpapply]');
 ok(await E(page,()=>S.pf.anes==='la'&&S.compare===undefined),'Compare: Apply changes the real context');
 ok(/Approach comparison applied/.test(await page.locator('.delta[role="status"]').first().innerText()),'Change notice names the reason for the change');
 // Staged comparison requires explicit qualification
 await E(page,()=>{newPatient();S.draftMode=true;S.asmt=['doac'];Object.assign(S.pf,{proc:'high',doacAg:'api',ap:'n'});asmtView()});
 await page.click('#compare-panel summary');await page.click('[data-cmp="staged"]');
 ok(await page.locator('.cmp-result').count()===0&&await page.locator('[data-cmpapply]').count()===0,'Staged: no lower-risk result or Apply before qualification');
 await page.click('[data-cmpqualify]');
 ok(await page.locator('.cmp-result').count()===1&&await E(page,()=>S.pf.proc==='high'),'Staged: qualified preview shown; real procedure still high');
 // Context change through the UI records a reason
 await E(page,()=>{S.ctxOpen=true;delete S.compare;asmtView()});
 await page.click('#actxd [data-pf="proc"][data-pv="low"]');
 ok(/Changed because: Planned procedure/.test(await page.locator('.delta[role="status"]').first().innerText()),'Context edit shows a change explanation');
 // Consultation draft
 const cd=await E(page,()=>document.querySelector('textarea[aria-label="De-identified consultation draft"]').value);
 ok(/Decision requested:/.test(cd)&&!/@|DOB|MRN|Patient name/.test(cd)&&/does not send/.test(cd),'Consultation draft: decision requested, no identifier fields, not sent');
 await page.click('#app details:has([data-consult-copy]) summary');await page.click('[data-consult-copy]');
 ok(true,'Consultation copy button runs without page error');
 // Reconciled conflict in UI: buprenorphine + kidney disease
 await E(page,()=>{newPatient();S.draftMode=true;S.asmt=['bupe','renal'];Object.assign(S.pf,{age:'60',proc:'low',dial:'no',esrd:'n'});asmtView()});
 const rp=await page.locator('.reconciled').innerText();
 ok(!/scheduled ibuprofen/.test(rp)&&/scheduled acetaminophen/.test(rp),'Reconciled plan hides the conflicting NSAID step, keeps acetaminophen');
 ok(await page.locator('summary:has-text("Advice suppressed")').count()===1,'Suppressed advice is disclosed with a reason');
 // Author protocol stays visible in the reconciled plan
 await E(page,()=>{setPmode('author');newPatient();S.draftMode=true;S.asmt=['warfarin'];Object.assign(S.pf,{proc:'low',inr:'3.6',inrAge:'d1',ap:'n'});asmtView()});
 ok(/Author’s protocol/.test(await page.locator('.reconciled').innerText()),'Author protocol shown in the reconciled plan');
 // Accessibility across findings
 const fa=[];for(const id of await E(page,()=>FIND.map(f=>f.id))){await E(page,id=>{newPatient();S.draftMode=true;openFind(id)},id);const d=await dupIds(),u=await unnamed();if(d.length||u.length)fa.push(id+':'+d.join(',')+u.join(','))}
 ok(fa.length===0,'All 22 finding pages: unique IDs, every visible control named '+fa.slice(0,3).join(' | '));
 await E(page,()=>{newPatient();S.draftMode=true;S.asmt=['doac','renal','glp1'];Object.assign(S.pf,{proc:'high',anes:'sed'});asmtView()});
 ok((await unnamed()).length===0,'Assessment: every visible control has an accessible name');
 // Age field keeps focus while typing two digits
 await E(page,()=>{newPatient();S.draftMode=true;openFind('bleeddx')});await page.click('#pf-age');await page.keyboard.type('65');
 ok(await E(page,()=>S.pf.age==='65'&&document.activeElement.id==='pf-age'),'Age field accepts a two-digit age without losing focus');
 // Phone widths: no horizontal overflow with every panel open
 for(const w of [320,390]){await page.setViewportSize({width:w,height:740});
  await E(page,()=>{newPatient();S.draftMode=true;S.asmt=['doac','renal','bupe','glp1'];Object.assign(S.pf,{proc:'high',anes:'sed'});S.compare='local';S.ctxOpen=true;asmtView();document.querySelectorAll('#app details').forEach(d=>d.open=true)});
  ok(await E(page,()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),`No horizontal overflow at ${w} px with all panels open`)}
 await page.setViewportSize({width:390,height:664});
 // Reset through the bottom bar double tap
 await page.click('.abar [data-newpt]');await page.click('.abar [data-newpt]');
 ok(await E(page,()=>!hasPatient()&&!S.changes.length&&S.compare===undefined&&!document.querySelector('.delta')),'New patient (double tap) clears context, comparison, change history');
 ok(await E(page,()=>{const k=Object.keys(localStorage);return k.every(x=>['omsCompassAck','omsCompassOnCall','oms_compass_practice_mode','oms_compass_recents'].includes(x))&&JSON.parse(localStorage.getItem('oms_compass_recents')||'[]').every(x=>!!M(x))&&sessionStorage.length===0}),'Storage holds settings only, no patient data');

 // Offline and update behavior via a real service worker over HTTP
 {const fs=require('fs'),os=require('os'),http=require('http');const root=fs.mkdtempSync(path.join(os.tmpdir(),'compass-'));const app=path.join(root,'oms-compass');fs.mkdirSync(app);
  for(const f of fs.readdirSync(path.resolve(__dirname,'..')))if(/\.(html|js|css|png|webmanifest)$/.test(f))fs.copyFileSync(path.resolve(__dirname,'..',f),path.join(app,f));
  fs.mkdirSync(path.join(app,'handouts'));for(const f of ['index.html','v2.js','data.js'])fs.copyFileSync(path.resolve(__dirname,'..','handouts',f),path.join(app,'handouts',f));
  /* Search-cache staleness: a test-only Ref card in the served copy (the repository file is unchanged); the update swaps it. */
  {const f=path.join(app,'index.html'),h=fs.readFileSync(f,'utf8'),h2=h.replace('const REF=[\n',"const REF=[\n{t:'Cache test card',k:'zqxoldsentinel',src:[],i:['zqxoldsentinel line used only by the search-cache test']},\n");if(h2===h){fail++;fails.push('search-cache sentinel not injected')}fs.writeFileSync(f,h2)}
  const T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',webmanifest:'application/manifest+json'};
  const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(root,u);if(!f.startsWith(root)||!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream','cache-control':'no-cache'});fs.createReadStream(f).pipe(r)});
  await new Promise(r=>srv.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${srv.address().port}/oms-compass/`;
  const oc=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});await oc.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
  let op=await oc.newPage();op.on('pageerror',e=>{fail++;fails.push('offline pageerror: '+e.message)});
  await op.goto(base);await op.evaluate(()=>navigator.serviceWorker.ready);await op.reload();await op.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const v1=await op.evaluate(()=>caches.keys());ok(v1.length===1&&v1[0].endsWith('v'+(await op.evaluate(()=>VER))),'Service worker installs one versioned cache ('+v1+')');
  await oc.setOffline(true);await op.reload();ok(await op.locator('#in-q').count()===1&&await op.evaluate(()=>VER)===await page.evaluate(()=>VER),'Offline reload serves the cached app');
  await op.evaluate(()=>{openFind('doac');S.pf.proc='high'});ok(await op.evaluate(()=>!!fPlan(FX.doac).act),'Offline: findings compute');
  ok(await op.evaluate(()=>idx().some(e=>e.x.includes('zqxoldsentinel'))&&kwHTML(['zqxoldsentinel']).includes('zqxoldsentinel')),'Search cache: old version indexed (memo warm before update)');
  await oc.setOffline(false);
  fs.writeFileSync(path.join(app,'sw.js'),fs.readFileSync(path.join(app,'sw.js'),'utf8').replace(/const VERSION = '[^']+'/,"const VERSION = 'compass-test-update'"));
  fs.writeFileSync(path.join(app,'index.html'),fs.readFileSync(path.join(app,'index.html'),'utf8').replace(/const VER='[^']+'/,"const VER='9.9.9-test'").split('zqxoldsentinel').join('zqxnewsentinel'));
  fs.writeFileSync(path.join(app,'handouts','v2.js'),fs.readFileSync(path.join(app,'handouts','v2.js'),'utf8').replace(/const V2_VERSION = '[^']+'/,"const V2_VERSION = '9.9.9-v2test'"));
  await op.evaluate(()=>navigator.serviceWorker.getRegistration().then(r=>r.update()));
  await op.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting);
  ok(await op.evaluate(()=>S.pf.proc==='high'),'Update waits without resetting an active encounter');
  ok(await op.evaluate(()=>fetch('./handouts/v2.js').then(r=>r.text()).then(t=>t.includes('9.9.9-v2test'))),'Update: JS assets fetch network-first (no version skew while old worker waits)');
  await op.close();op=await oc.newPage();await op.goto(base);
  await op.waitForFunction(async()=>!(await navigator.serviceWorker.getRegistration()).waiting);
  let upd=[];for(let i=0;i<30;i++){upd=await op.evaluate(()=>caches.keys());if(upd.length===1&&upd[0]==='compass-test-update')break;await op.waitForTimeout(100)}
  ok(JSON.stringify(upd)==='["compass-test-update"]','Update activates after old clients close and deletes old cache ('+upd+')');
  await op.reload();ok(await op.evaluate(()=>VER==='9.9.9-test'&&V2.V2_VERSION==='9.9.9-v2test'),'Update: online open serves the new version and v2.js');
  ok(await op.evaluate(()=>kwHTML(['zqxoldsentinel'])===''&&!idx().some(e=>e.x.includes('zqxoldsentinel'))&&idx().some(e=>e.x.includes('zqxnewsentinel'))&&kwHTML(['zqxnewsentinel']).includes('zqxnewsentinel')),'Search cache: after a content + VER update, search shows only the new content');
  ok(await op.evaluate(async()=>{const dbs=indexedDB.databases?await indexedDB.databases():[];const ls=Object.keys(localStorage).concat(Object.keys(sessionStorage));return dbs.length===0&&!ls.some(k=>/idx|index|search|zqx/i.test(k))&&!Object.values(localStorage).some(v=>/zqx/.test(v))}),'Search cache: no index in IndexedDB, localStorage or sessionStorage');
  await oc.setOffline(true);await op.reload();ok(await op.evaluate(()=>VER==='9.9.9-test'&&V2.V2_VERSION==='9.9.9-v2test'),'Update: new version and v2.js available offline');
  ok(await op.evaluate(()=>kwHTML(['zqxoldsentinel'])===''&&kwHTML(['zqxnewsentinel']).includes('zqxnewsentinel')),'Search cache: offline after the update, search shows only the new content');
  await op.goto(base+'handouts/?site=bayside#v-ext3-r-sed-en-d');await op.waitForSelector('.v2');ok(await op.locator('[data-pane="rec"]').isVisible()&&/508/.test(await op.locator('a.call').innerText()),'Offline: patient page and v2 draft open from the cache');
  await oc.close();srv.close();fs.rmSync(root,{recursive:true,force:true})}

 console.log('16. v3.6 chairside focus mode — one decision per screen, header, drawer, back-step, latency, contrast');
 {const fc=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});await fc.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
  const fp=await fc.newPage();fp.on('pageerror',e=>{fail++;fails.push('focus pageerror: '+e.message)});await fp.route(/^https?:\/\//,localOnly);await fp.goto(FILE);await fp.waitForSelector('#in-q');
  const reachAll=`(()=>{const out=[];for(const m of MODS){for(const [id,nd] of Object.entries(m.nodes)){if(!nd.q)continue;const path={};let cur=m.start,g=0;
   while(cur&&cur!==id&&g++<40){const x=m.nodes[cur];if(!x)break;if(x.note){cur=x.next;continue}if(x.out)break;
    const ok=(function reach(k,d){if(d>40||!k)return false;if(k===id)return true;const z=m.nodes[k];if(!z)return false;if(z.note)return reach(z.next,d+1);if(z.out)return false;return reach(z.yes,d+1)||reach(z.no,d+1)})(x.yes,0);path[cur]=ok;cur=ok?x.yes:x.no}
   if(cur===id)out.push([m.id,id,path])}}return out})()`;
  // Header
  await fp.evaluate(()=>{newPatient();S.draftMode=true;open('preop')});
  const hd=await fp.evaluate(()=>{const h=document.querySelector('.fx-hd'),r=h.getBoundingClientRect(),cs=getComputedStyle(h);return{h:r.height,pos:cs.position,back:!!h.querySelector('[data-back]'),sos:!!h.querySelector('.fx-sos[data-view="emergency"]'),c:document.getElementById('fxc').textContent,title:h.querySelector('h2').textContent}});
  ok(hd.h===56&&hd.pos==='fixed'&&hd.back&&hd.sos&&/^Step 1 of \d/.test(hd.c)&&hd.title==='Pre-op clearance','Fixed 56 px header: back arrow, title, step counter, SOS badge '+JSON.stringify(hd));
  ok(await fp.evaluate(()=>getComputedStyle(document.querySelector('.fx-sos')).backgroundColor==='rgb(165, 0, 0)'),'SOS badge is solid red');
  // Binary screen
  const bs=await fp.evaluate(()=>{const c=document.querySelector('.cur'),q=c.querySelector('.q'),a=c.querySelector('.fx-a'),b=c.querySelector('.fx-b'),cs=getComputedStyle(q);
   return{n:document.querySelectorAll('.cur').length,qs:document.querySelectorAll('#flow .q').length,fs:parseFloat(cs.fontSize),fw:+cs.fontWeight,aw:a.getBoundingClientRect().width,bw:b.getBoundingClientRect().width,ah:a.getBoundingClientRect().height,bh:b.getBoundingClientRect().height,cw:c.clientWidth,abg:getComputedStyle(a).backgroundColor,bbg:getComputedStyle(b).backgroundColor,bbd:parseFloat(getComputedStyle(b).borderTopWidth),stack:b.getBoundingClientRect().top>a.getBoundingClientRect().bottom}});
  ok(bs.n===1&&bs.qs===1,'Exactly one question on screen');
  ok(bs.fs>=18&&bs.fs<=20&&bs.fw>=700,'Question bold 18–20 px '+bs.fs);
  ok(bs.ah>=48&&bs.bh>=48&&bs.stack&&Math.abs(bs.aw-bs.bw)<1&&bs.aw>=bs.cw-34,'Yes/No stacked, full width, ≥48 px '+JSON.stringify(bs));
  ok(bs.abg!=='rgba(0, 0, 0, 0)'&&bs.bbd>=2,'Yes filled, No outlined');
  // Every question screen fits one viewport at 360, 390 and 430 px widths
  const all=await fp.evaluate(reachAll);let bad=[],clip=[];
  for(const [W,H] of [[360,640],[390,664],[430,740]]){await fp.setViewportSize({width:W,height:H});
   const r=await fp.evaluate(([list,W,H])=>{const bad=[],clip=[];for(const [mid,id,path] of list){newPatient();S.draftMode=true;S.pf.age='40';S.ans[mid]={...path};open(mid);if(!document.querySelector(`.cur [data-a="${id}"]`)){if(!document.getElementById('plock'))bad.push(mid+'.'+id+':notshown');continue}
     const de=document.documentElement,a=document.querySelector('.fx-a'),u=document.querySelector('.fx-u'),qw=document.querySelector('.fx-qwrap');
     if(de.scrollHeight>innerHeight+1||de.scrollWidth>de.clientWidth)bad.push(mid+'.'+id+':pagescroll');
     if(u.getBoundingClientRect().bottom>innerHeight-56+1||a.getBoundingClientRect().top<56)bad.push(mid+'.'+id+':buttons');
     const q=document.querySelector('#fxq');if(q.getBoundingClientRect().bottom>qw.getBoundingClientRect().bottom+1)clip.push(mid+'.'+id)}
    newPatient();S.draftMode=true;return{bad,clip}},[all,W,H]);
   bad.push(...r.bad.map(x=>W+':'+x));if(W===360)clip=r.clip}
  ok(bad.length===0,`All ${all.length} question screens: no page scroll, buttons in the thumb zone above the drawer at 360/390/430 px (bad: ${bad.slice(0,6)})`);
  ok(clip.length===0,`Question text never needs scrolling at 360×640 (clipped: ${clip.slice(0,6)})`);
  await fp.setViewportSize({width:390,height:664});
  // Back-step: arrow, swipe, system back
  await fp.evaluate(()=>{newPatient();S.draftMode=true;open('preop')});
  await fp.click('.cur [data-a="a"][data-v="0"]');await fp.click('.cur [data-a="b"][data-v="0"]');
  const c2=await fp.textContent('#fxc');ok(/^Step 3 of/.test(c2),'Counter advances ('+c2+')');
  await fp.click('.fx-hd [data-back]');ok(await fp.evaluate(()=>S.ans.preop.b===undefined&&S.ans.preop.a===false&&/^Step 2 of/.test(document.getElementById('fxc').textContent)),'Back arrow undoes exactly one answer');
  await fp.click('.cur [data-a="b"][data-v="0"]');
  const swipe=(x0,x1)=>fp.evaluate(([x0,x1])=>{const el=document.querySelector('#flow .cur'),mk=x=>new Touch({identifier:1,target:el,clientX:x,clientY:300});
   el.dispatchEvent(new TouchEvent('touchstart',{touches:[mk(x0)],changedTouches:[mk(x0)],bubbles:true}));el.dispatchEvent(new TouchEvent('touchend',{touches:[],changedTouches:[mk(x1)],bubbles:true}))},[x0,x1]);
  await swipe(60,220);ok(await fp.evaluate(()=>S.ans.preop.b===undefined&&S.ans.preop.a===false),'Swipe right steps back one node');
  await swipe(220,60);ok(await fp.evaluate(()=>S.ans.preop.a===false&&S.view==='mod'),'Swipe left does nothing');
  await swipe(5,200);ok(await fp.evaluate(()=>S.ans.preop.a===false),'Edge swipe (x<16) left to the browser');
  await fp.evaluate(()=>history.back());await fp.waitForFunction(()=>S.ans.preop.a===undefined);
  ok(await fp.evaluate(()=>S.view==='mod'&&S.mod==='preop'&&history.state&&history.state.cs===1),'System back (popstate) steps back one node and stays in the module');
  await fp.evaluate(()=>history.back());await fp.waitForFunction(()=>S.view==='decide');ok(true,'System back on the first question returns to the module list');
  // Latency: full walk, no page reload
  await fp.evaluate(()=>{window.__noReload=1;newPatient();S.draftMode=true;open('preop')});
  const lat=await fp.evaluate(()=>{const t=[];for(let i=0;i<12;i++){const b=document.querySelector('.cur .fx-b');if(!b)break;const t0=performance.now();b.click();t.push(performance.now()-t0)}return{t,max:Math.max(...t),out:!!document.querySelector('.plan .pact'),nav:performance.getEntriesByType('navigation').length,flag:window.__noReload}});
  ok(lat.max<100&&lat.t.length>=3&&lat.out,`Node-to-node update <100 ms (max ${lat.max.toFixed(1)} ms over ${lat.t.length} steps)`);
  ok(lat.nav===1&&lat.flag===1,'No page reload between nodes');
  // Terminal card
  const tc=await fp.evaluate(()=>{const p=document.querySelector('.plan'),pa=p.querySelector('.pact');return{copy:!!pa.querySelector('[data-copy]'),one:pa.querySelectorAll('button').length===1&&!p.querySelector('[data-soap],[data-endsess],[data-ask],[data-reg]'),vis:pa.getBoundingClientRect().bottom<=innerHeight-56+1,scroll:document.documentElement.scrollHeight<=innerHeight+1}});
  ok(tc.copy&&tc.one&&tc.vis&&tc.scroll,'Terminal card: one Copy note button pinned on screen; no Close, SOAP, Ask Claude or registry button on the plan (v3.38.0) '+JSON.stringify(tc));
  ok(await fp.evaluate(()=>{open('dm');const m=M('dm');S.ans.dm={};let w=walk(m),n=0;while(w.cur&&n<20){S.ans.dm[w.cur.id]=false;w=walk(m);n++}refresh();const b=document.querySelector('.plan .pact [data-soap]');return!!b&&!document.querySelector('.plan .pact [data-copy]')&&/Copy SOAP note/.test(b.textContent)}),'Two decisions used: the one Copy button copies the whole-encounter SOAP note');
  // Drawer
  await fp.evaluate(()=>{newPatient();S.draftMode=true;open('extraction')});
  ok(await fp.evaluate(()=>{const b=document.getElementById('fxbody');return b.hasAttribute('inert')&&!document.getElementById('fxsheet').classList.contains('open')}),'Drawer starts collapsed and inert');
  const hand=await fp.evaluate(()=>{const h=document.querySelector('.fx-handle');const mk=y=>new Touch({identifier:2,target:h,clientX:200,clientY:y});h.dispatchEvent(new TouchEvent('touchstart',{touches:[mk(640)],changedTouches:[mk(640)],bubbles:true}));h.dispatchEvent(new TouchEvent('touchend',{touches:[],changedTouches:[mk(520)],bubbles:true}));return S.drOpen});
  ok(hand===true,'Swipe up on the handle opens the reference drawer');
  ok(await fp.locator('#fxbody #fxpath').count()===1&&await fp.locator('#fxbody [data-reset]').count()===1&&await fp.locator('#fxbody details.box').count()>=1,'Drawer holds answers, sources/look-fors and reset');
  await fp.keyboard.press('Escape');ok(await fp.evaluate(()=>!S.drOpen),'Escape closes the drawer');
  const crit=await fp.evaluate(()=>{for(const m of MODS)for(const [id,n] of Object.entries(m.nodes))if(n.h&&m.start===id)return m.id;return null});
  if(crit){await fp.evaluate(id=>{newPatient();S.draftMode=true;open(id)},crit);ok(await fp.locator('.cur .fx-inline-criteria').isVisible(),'Criteria are visible inline without a drawer tap');await fp.click('.fx-handle');ok(await fp.evaluate(()=>S.drOpen&&!document.getElementById('fxcrit')&&!document.getElementById('sec-crit')),'Reference drawer no longer repeats the current step (v3.38.0)')}
  ok(await fp.evaluate(()=>{const m=MODS.find(x=>x.inputs&&x.inputs.includes('cbct'));newPatient();S.draftMode=true;open(m.id);return!!document.querySelector('.fx-chip[data-drawer="inputs"]')&&!!document.querySelector('#fxbody #in-rbh')}),'Data inputs (e.g. CBCT) live in the drawer, reached from a chip');
  // SOS from a module and back
  await fp.evaluate(()=>{newPatient();S.draftMode=true;open('preop')});await fp.click('.cur [data-a="a"][data-v="0"]');await fp.click('.fx-sos');
  ok(await fp.evaluate(()=>S.view==='emergency'&&!!document.querySelector('.fx-ret[data-open="preop"]')),'SOS from a module offers a way back');
  await fp.click('.fx-ret');ok(await fp.evaluate(()=>S.view==='mod'&&S.ans.preop.a===false),'Back from SOS keeps the answers');
  // High contrast (AAA)
  await fp.evaluate(()=>{newPatient();S.draftMode=true;home()});await fp.evaluate(()=>{toggleHC();open('preop')});
  const hc=await fp.evaluate(()=>{const cs=getComputedStyle(document.documentElement),v=k=>cs.getPropertyValue(k).trim();
   const L=h=>{h=h.replace('#','');if(h.length===3)h=h.split('').map(c=>c+c).join('');const c=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255).map(x=>x<=.03928?x/12.92:((x+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
   const cr=(a,b)=>{const x=L(a),y=L(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
   const P=[['--ink','--bg'],['--muted','--bg'],['--muted','--surface'],['--accent','--bg'],['--accent-ink','--accent'],['--chip-ink','--chip'],['--warn-ink','--warn-bg'],['--red-ink','--red-bg'],['--ok-ink','--ok-bg'],['--bg','--ink']];
   return{attr:document.documentElement.dataset.contrast,low:P.map(([a,b])=>[a,b,cr(v(a),v(b))]).filter(x=>x[2]<7).map(x=>x[0]+'/'+x[1]+' '+x[2].toFixed(2)),sos:cr('#ffffff','#a50000'),ls:localStorage.getItem('omsCompassContrast')}});
  ok(hc.attr==='high'&&hc.ls==='high','High-contrast toggle applies and is remembered (setting, not patient data)');
  ok(hc.low.length===0&&hc.sos>=7,'High-contrast tokens all ≥7:1 (WCAG AAA); SOS badge '+hc.sos.toFixed(2)+':1 '+hc.low);
  await fp.evaluate(()=>{newPatient();S.draftMode=true});ok(await fp.evaluate(()=>document.documentElement.dataset.contrast==='high'),'New patient keeps the contrast setting');
  await fc.close()}

 console.log('17. v3.10 encounter — actionable uncertainty, confirmed lab capture, encounter checklist, practice mode');
 {const c17=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});
  await c17.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
  const p=await fresh(c17);const X=(fn,a)=>p.evaluate(fn,a);
  // A. Lab capture requires confirmation; never infers unit, date or trend
  await X(()=>{newPatient();S.draftMode=true;home()});await p.fill('#in-q','INR 2.6');
  ok(await p.locator('.labcap [data-labrec]').count()===1&&await X(()=>S.pf.inr===undefined),'“INR 2.6” shows a confirm card; nothing recorded before confirmation');
  await p.click('[data-labrec]');
  ok(await X(()=>S.pf.inr==='2.6'&&S.pf.inrAge===undefined&&S.view==='find'&&S.fid==='inr'),'Confirm records INR 2.6, opens the INR finding, date left unanswered');
  const rp=await X(()=>{newPatient();S.draftMode=true;Object.assign(S.pf,{inr:'3.1',inrAge:'d1',inrRef:'n',inrOn:'none',proc:'low'});S.q='INR 2.6';home();const t=document.querySelector('.labcap').innerText;recordLab();return{t,pf:{...S.pf}}});
  ok(/Replaces INR 3\.1/.test(rp.t)&&/Clears/.test(rp.t)&&rp.pf.inr==='2.6'&&rp.pf.inrAge===undefined&&rp.pf.inrRef===undefined&&rp.pf.inrOn==='none'&&rp.pf.proc==='low','Replacing a result clears its date and range answer, keeps unrelated facts');
  ok(await X(()=>/New result: cleared/.test(document.querySelector('#ftop').innerText)),'Change notice says which answers were cleared');
  await X(()=>{newPatient();S.draftMode=true;home()});await p.fill('#in-q','platelets 45');
  ok(await p.locator('[data-labrec][disabled]').count()===1&&await X(()=>S.pf.plt===undefined),'Platelets without a unit: record disabled until a unit is chosen');
  await X(()=>{S.pf.pltAge='wk';S.pf.pltTrend='st';S.pf.pltCause='itp';S.pf.plt='120';S.pf.pltU='k'});await p.fill('#in-q','platelets 45');
  await p.click('[data-labu="k"]');await p.click('[data-labrec]');
  ok(await X(()=>S.pf.plt==='45'&&S.pf.pltU==='k'&&S.pf.pltAge===undefined&&S.pf.pltTrend===undefined&&S.pf.pltCause==='itp'),'Platelet unit chosen explicitly; date and trend cleared on replacement; cause kept');
  const pu=await X(()=>[parseLab('platelets 45 k').unit,parseLab('plt 45000 /uL').unit,parseLab('A1c 8.2').unit,parseLab('a1c 8.2 %').unit,parseLab('HbA1c 64 mmol/mol').unit,!!parseLab('platelets 45,000').bad,parseLab('INR 2.6 today').extra,parseLab('eGFR 28 mL/min/1.73m2').extra,!!parseLab('CrCl 40').crcl,parseLab('Eliquis'),parseLab('dry socket 3')]);
  ok(pu[0]==='k'&&pu[1]==='raw'&&pu[2]===null&&pu[3]==='pct'&&pu[4]==='mmol'&&pu[5]&&pu[6]==='today'&&pu[7]===''&&pu[8]&&pu[9]===null&&pu[10]===null,'Lab parser: explicit units only, commas rejected, extra text not interpreted, non-labs ignored '+JSON.stringify(pu));
  await X(()=>{newPatient();S.draftMode=true;home()});await p.fill('#in-q','INR 2.6 today');await p.click('[data-labrec]');
  ok(await X(()=>S.pf.inr==='2.6'&&S.pf.inrAge===undefined),'“today” in the query is not recorded as the result date');
  await X(()=>{newPatient();S.draftMode=true;home()});await p.fill('#in-q','CrCl 40');
  ok(await p.locator('.labcap [data-labrec]').count()===0&&/never converts CrCl/.test(await p.locator('.labcap').innerText())&&await X(()=>Object.keys(S.pf).length===0),'CrCl is acknowledged, not stored and not converted');
  await X(()=>{newPatient();S.draftMode=true;home()});await p.fill('#in-q','eGFR 28');await p.click('[data-labrec]');
  const eg=await X(()=>{const r={fid:S.fid,v:S.pf.egfr,txt:fPlan(FX.renal).steps.join(' ')};S.pf.dial='no';S.pf.esrd='n';const a=fPlan(FX.renal).d;delete S.pf.egfr;const b=fPlan(FX.renal).d;
   newPatient();S.draftMode=true;S.asmt=['doac'];Object.assign(S.pf,{proc:'major',doacAg:'api',ap:'n',egfr:'28'});const d=asmtModel();r.same=a===b;r.crcl=d.miss.some(x=>/CrCl/.test(x))&&d.P[0].p.steps.some(x=>/not substituted for CrCl/.test(x));r.noKey=S.pf.crcl===undefined;return r});
  ok(eg.fid==='renal'&&eg.v==='28'&&/not a CrCl/i.test(eg.txt)&&eg.same,'eGFR 28 recorded on the kidney finding; documented, disposition unchanged');
  ok(eg.crcl&&eg.noKey,'DOAC interruption still asks for CrCl when eGFR is recorded (eGFR never substituted)');
  ok(await X(()=>{newPatient();S.draftMode=true;S.fid='warfarin';Object.assign(S.pf,{proc:'low',inr:'2.1',inrAge:'d1'});openFind('warfarin');const i=document.getElementById('pf-inr');i.value='2.4';i.dispatchEvent(new Event('input',{bubbles:true}));return S.pf.inr==='2.4'&&S.pf.inrAge===undefined}),'Editing an entered INR on the finding clears its date');
  // B. Actionable uncertainty: one item per question, next action, provisional plan visible and copyable
  const un=await X(()=>{newPatient();S.draftMode=true;S.asmt=['doac','warfarin','inr','renal'];S.pf.proc='high';const m=asmtModel(),o=openItems(m.A,m.miss),all=[...o.dec,...o.fin];
   const keys=all.filter(i=>i.q).map(i=>i.k),labs=all.map(itemLab);S.atab='find';asmtView();
   return{dup:keys.length!==new Set(keys).size,apOnce:keys.filter(k=>k==='ap').length,inrDup:labs.filter(l=>/^INR value and date/.test(l)).length,acts:all.every(i=>NACT[i.act[0]]),od:m.od,copy:!!document.querySelector('[data-acopy]'),disp:!!document.querySelector('#arest .disp'),txt:asmtText()}});
  ok(!un.dup&&un.apOnce===1&&un.inrDup===0,'Unresolved list: each question once across findings (antiplatelet once; INR not restated)');
  ok(un.acts&&/OPEN \(changes plan\) - (Ask patient|Obtain result|Check records|Decide plan)/.test(un.txt),'Each open item names a next action; copied note carries it');
  ok(un.copy&&un.disp&&!['defer','refer'].includes(un.od)&&/provisional/.test(un.txt),'Incomplete history: provisional plan stays visible and copyable, no automatic defer/refer');
  ok(await X(()=>FIND.every(f=>{newPatient();S.draftMode=true;S.fid=f.id;return!['defer','refer'].includes(fPlan(f).d)})),'No finding defers or refers solely because nothing is entered');
  const keep=await X(()=>{const bad=[];for(let i=0;i<300;i++){newPatient();S.draftMode=true;const ids=FIND.map(f=>f.id).filter(()=>Math.random()<.3);if(!ids.length)continue;S.asmt=ids;
    for(const id of ids)fQs(FX[id]).forEach(q=>{if(Math.random()<.5)S.pf[q.k]=q.type==='num'?(Math.random()<.2?'u':String(Math.round(Math.random()*60)/10)):[...q.opts.map(o=>o[0]),'u'][Math.floor(Math.random()*(q.opts.length+1))]});prune();
    const m=asmtModel(),o=openItems(m.A,m.miss),all=[...o.dec,...o.fin],ks=new Set(all.filter(x=>x.q).map(x=>x.k));
    m.miss.forEach(t=>{const tt=t.replace(/ — unknown$/,'');const hit=MISS_Q.find(([re])=>re.test(tt));const listed=all.some(x=>x.t===tt)||all.some(x=>x.q&&x.q.q===tt)||(hit&&hit[1].some(k=>ks.has(k)));if(!listed)bad.push(t)})}newPatient();S.draftMode=true;return bad.slice(0,3)});
  ok(keep.length===0,'Consolidation never drops an unresolved item (300 random combined cases) '+keep.join(' | '));
  const gate=await X(()=>{newPatient();S.draftMode=true;S.asmt=['warfarin'];S.pf.proc='high';const o=openItems(['warfarin'],asmtModel().miss);const ia=[...o.dec,...o.fin].find(x=>x.k==='inrAge');return{dec:ia.dec,t:condText(ia)}});
  ok(gate.dec&&/once “Most recent INR” is known/.test(gate.t),'INR date stays “changes the plan”, labelled as waiting on the INR value');
  // C. Practice mode
  const pm=await X(()=>{newPatient();S.draftMode=true;setPmode('author');S.asmt=['doac','warfarin'];Object.assign(S.pf,{proc:'high',doacAg:'riv',doacTime:'am',ap:'n',inr:'3.7',inrAge:'d1'});S.atab='find';asmtView();
   const before=JSON.stringify(S.pf),a=asmtModel().od,an=asmtText();document.querySelector('[data-pmsw]').click();const after=JSON.stringify(S.pf),c=asmtModel().od,cn=asmtText();
   document.querySelector('[data-pmsw]').click();const back=JSON.stringify(S.pf);setPmode('author');
   return{same:before===after&&after===back,a,c,an,cn,mode:localStorage.getItem('oms_compass_practice_mode'),notice:/Practice mode/.test(document.querySelector('#arest').innerText)}});
  ok(pm.same,'Switching mode keeps every entered fact (including the Colleague-only DOAC dose-time answer)');
  ok(pm.a==='defer'&&pm.c!=='defer','Mode switch recomputes: INR 3.7 defers under Author (<3.5), not under Colleague (<4)');
  ok(/Practice mode: Author/.test(pm.an)&&/Departures from guidelines: Author protocol applied/.test(pm.an)&&/Practice mode: Colleague/.test(pm.cn)&&/Departures from guidelines: none flagged/.test(pm.cn),'Copied note names the active mode and departures from guidelines');
  ok(pm.notice,'Change notice records the mode switch');
  ok(await X(()=>{newPatient();S.draftMode=true;open('extraction');return/Practice mode: (Author|Colleague)/.test(planText(M('extraction'),walk(M('extraction'))))}),'Module plan note names the practice mode');
  ok(await X(()=>{newPatient();S.draftMode=true;setPmode('author');S.asmt=['doac'];S.pf.proc='high';const c=consultText(asmtModel());return/Practice mode: Author/.test(c)}),'Consultation draft names the practice mode');
  {const cn=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});const q=await cn.newPage();await q.route(/^https?:\/\//,localOnly);await q.goto(FILE);
   const r=await q.evaluate(()=>({m:pmode(),ls:localStorage.getItem('oms_compass_practice_mode')}));ok(r.m==='colleague'&&r.ls==='colleague','New user (no prior use) starts in Colleague mode');await cn.close()}
  {const cn=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});await cn.addInitScript(()=>{try{if(!sessionStorage.getItem('x')){localStorage.setItem('omsCompassAck','1');sessionStorage.setItem('x','1')}}catch(e){}});const q=await cn.newPage();await q.route(/^https?:\/\//,localOnly);await q.goto(FILE);await q.waitForSelector('#in-q');
   ok(await q.evaluate(()=>pmode()==='colleague'&&localStorage.getItem('oms_compass_practice_mode')==='colleague'),'Acknowledgment without a stored choice stays Colleague');
   ok(await q.evaluate(()=>{setPmode('colleague');migratePmode();return pmode()==='colleague'&&localStorage.getItem('oms_compass_practice_mode')==='colleague'}),'A stored Colleague choice is preserved (migration never overrides it)');await cn.close()}
  // D. Encounter checklist
  const io=await X(()=>{newPatient();S.draftMode=true;setPmode('author');S.asmt=['warfarin','renal'];Object.assign(S.pf,{proc:'high',anes:'sed'});S.atab='io';asmtView();
   const snap=()=>JSON.stringify([S.pf,S.ans,S.asmt,outcomeKey(asmtModel())]),s0=snap();
   document.querySelectorAll('[data-io]').forEach(b=>b.click());const s1=snap();document.querySelectorAll('[data-iost][data-v="na"]').forEach(b=>b.click());const s2=snap();
   const r={iso:s0===s1&&s1===s2,x:!!document.querySelector('[data-io="x_warfarin"]')&&!!document.querySelector('[data-io="x_renal"]'),open:!!document.querySelector('.ioopen')};
   S.io={};S.ioSig={};ioSet('mon','done');ioSet('cons','done');ioSet('cnt','pend');ioSet('id','na');
   r.tri=ioVal('mon')==='done'&&ioVal('cnt')==='pend'&&ioVal('id')==='na';
   S.pf.anes='ga';ioSync();r.monReset=ioVal('mon')===null&&ioVal('cnt')==='pend'&&ioVal('id')==='na';
   S.pf.dial='hd';ioSync();r.consReset=ioVal('cons')===null&&ioVal('id')==='na';
   S.pf.anes='la';asmtView();r.fold=!!document.querySelector('.iohid [data-io="mon"]')&&!document.querySelector('.io>.ioit [data-io="mon"]');
   S.pf.proc='low';asmtView();r.foldImpl=!!document.querySelector('.iohid [data-io="kit"]');r.resetMsg=/Reset because the plan changed/.test(document.getElementById('iobody').innerText);
   newPatient();S.draftMode=true;r.cleared=!S.io||Object.keys(S.io).length===0;r.sig=!S.ioSig;return r});
  ok(io.iso,'Checklist isolation: Done/N/A on every item never changes facts, answers or the plan');
  ok(io.x&&io.open,'Checklist adds one check per assessment finding and lists unresolved questions (read-only)');
  ok(io.tri,'Checklist supports Done, Pending and N/A');
  ok(io.monReset&&io.consReset,'Checks reset when the facts they covered change (anesthesia → monitors; plan → consent); unrelated checks kept');
  ok(io.fold&&io.foldImpl,'Sedation and implant checks fold (not deleted) when local only / low-risk procedure is entered');
  ok(io.resetMsg,'Checklist says which checks were reset');
  ok(io.cleared&&io.sig,'New patient clears checklist statuses and their plan signatures');
  ok(await X(()=>{newPatient();S.draftMode=true;S.atab='io';asmtView();return document.querySelectorAll('.iohid').length===0&&/not entered: all checks shown/.test(document.getElementById('iobody').innerText)}),'Unset context folds nothing and says so (never assumed)');
  ok(await X(()=>Object.keys(localStorage).every(k=>['omsCompassAck','omsCompassOnCall','oms_compass_practice_mode','omsCompassContrast','oms_compass_recents'].includes(k))&&JSON.parse(localStorage.getItem('oms_compass_recents')||'[]').every(x=>!!M(x))&&sessionStorage.length===0),'v3.10 state stays in memory (storage holds settings only)');
  // E. Phone layouts
  for(const w of [320,360,390,430]){await p.setViewportSize({width:w,height:780});
   const ov=await X(async()=>{const res=[];const chk=n=>{if(document.documentElement.scrollWidth>innerWidth+1)res.push(n)};
    newPatient();S.draftMode=true;S.q='platelets 45';home();chk('labcap');
    S.asmt=['warfarin','renal','plt','doac'];S.pf.proc='high';openFind('plt');chk('finding');S.atab='find';asmtView();chk('assessment');S.atab='io';asmtView();chk('checklist');newPatient();S.draftMode=true;home();return res});
   ok(ov.length===0,`No horizontal overflow at ${w}px: lab card, finding, assessment, checklist ${ov}`)}
  await p.setViewportSize({width:390,height:844});
  const small=await X(()=>{newPatient();S.draftMode=true;S.q='platelets 45';home();const a=[...document.querySelectorAll('.labcap button')];S.asmt=['warfarin'];S.pf.proc='high';S.atab='find';asmtView();a.push(...document.querySelectorAll('.unc .go,.unc .tg,.mbar .tg'));S.atab='io';asmtView();a.push(...document.querySelectorAll('.iost .tg,.ioi,.ioopen .go'));
   return a.filter(b=>b.isConnected&&b.offsetParent).map(b=>b.getBoundingClientRect()).filter(r=>r.height<44||r.width<44).length});
  ok(small===0,'v3.10 controls are at least 44 px ('+small+' smaller)');
  await c17.close()}

 console.log('18. v3.11 fast path — pinned row, Today’s plan, equal Yes/No, step-1 chips, More fold');
 {const c18=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});
  await c18.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
  const p=await fresh(c18),X=f=>p.evaluate(f);
  ok(await p.locator('#pins .pins .pin').count()===4,'Pinned row has 4 entries');
  ok(await X(()=>[...document.querySelectorAll('#pins .pin')].map(b=>b.dataset.open||b.dataset.view||(b.hasAttribute('data-triage')?'triage':'')).join()==='preop,implant,extraction,calltri'),'Pinned: pre-op, implants, extractions, call triage (photo triage and handouts removed, v3.38.0)');
  ok(await X(()=>{const m=[...document.querySelectorAll('#groups .mods')].pop(),s=document.getElementById('settings');return !!(m.compareDocumentPosition(s)&Node.DOCUMENT_POSITION_FOLLOWING)}),'Settings sit below the module list');
  await p.fill('#in-q','Eliquis');ok(await X(()=>document.getElementById('pins').hidden),'Pinned row hides while searching');await p.fill('#in-q','');
  ok(await X(()=>{home();return document.getElementById('pins').hidden===false}),'Pinned row returns when search clears');
  await X(()=>{S.pf.age='40';S.ans.pain={a:false,b:false}});await p.click('.pin[data-open="preop"]');
  const st=await X(()=>{const a=getComputedStyle(document.querySelector('.fx-a')),b=getComputedStyle(document.querySelector('.fx-b'));return a.backgroundColor===b.backgroundColor&&a.color===b.color});
  ok(st,'Yes and No have equal visual weight');
  ok(!/Photo triage/.test(await p.locator('#fxchips').innerText())&&await p.locator('#fxbody #sec-tri a[data-triage]').count()===1,'Photo triage lives in the drawer only, no header chip (v3.38.0)');
  await p.click('.fx-b');
  ok(!/Photo triage|Data inputs/.test(await p.locator('#fxchips').innerText()),'Triage and inputs chips hidden after the first answer');
  ok(await p.locator('#sec-tri').count()===1&&await p.locator('#sec-inputs').count()===1,'Triage and inputs remain in the drawer');
  for(let i=0;i<6;i++)await p.click('.fx-b');
  ok(await p.locator('#today').count()===1,'Healthy local path ends on Today’s plan');
  ok(await X(()=>!!document.querySelector('.plan details.more .rev')&&!document.querySelector('.plan details.more').open),'Review status folded under More');
  ok(/Ibuprofen 400 mg/.test(await p.locator('#today').innerText()),'No antithrombotic: NSAID-first analgesia');
  ok(/Enter weight/.test(await p.locator('#today-la').innerText()),'LA maximum asks for weight');
  await p.fill('#in-wtt','70');
  ok(await X(()=>document.activeElement&&document.activeElement.id==='in-wtt'),'Typing weight keeps focus');
  const la=await p.locator('#today-la').innerText();
  ok(/Lidocaine 2% \+ epi: 490 mg · 14\.4 carps/.test(la),'70 kg lidocaine maximum matches Calc (490 mg, 14.4 carps)');
  ok(await X(()=>{view('calc');const t=document.body.innerText;S.mod=null;return /490 mg/.test(t)}),'Calc shows the same weight-based maximum');
  await X(()=>open('preop'));
  await p.click('[data-tasa="2"]');
  ok(await X(()=>S.today.asa===2&&S.asa==='12'),'ASA II recorded and Calc sedation card set to ASA I–II');
  const note=await X(()=>{const m=M('preop');return planText(m,walk(m))});
  ok(/ASA class: ASA II/.test(note)&&/LA maximum \(70 kg/.test(note)&&/Analgesia: Ibuprofen/.test(note),'Copy note carries ASA, LA maximum and analgesia');
  await p.click('[data-tasa="4"]');ok(/not an office sedation case/.test(await p.locator('#today').innerText()),'ASA IV shows the office-sedation exclusion');
  await p.click('[data-tasa="4"]');ok(await X(()=>S.today.asa===undefined),'Tapping the selected ASA clears it');
  await X(()=>{newPatient();S.draftMode=true});ok(await X(()=>S.today===undefined&&!S.wt),'New patient clears Today’s plan and weight');
  await X(()=>{S.pf.age='40';open('preop')});await p.click('.fx-b');await p.click('.fx-b');await p.click('.fx-a');for(let i=0;i<4;i++)await p.click('.fx-b');
  const t2=await p.locator('#today').innerText();
  ok(/^Acetaminophen 1000 mg/m.test(t2)&&!/Ibuprofen/.test(t2),'Anticoagulant/antiplatelet: acetaminophen, no NSAID');
  await X(()=>{newPatient();S.draftMode=true});await X(()=>open('preop'));for(let i=0;i<6;i++)await p.click('.fx-b');await p.click('.fx-a');await p.click('.fx-b');
  ok(/Data inputs/.test(await p.locator('#fxchips').innerText()),'Inputs chip returns on the STOP-Bang step (reads entered data)');
  await p.click('.fx-b');await p.click('.fx-b');
  ok(/Before sedation/.test(await p.locator('#today .hob').innerText()),'Sedation path offers sedation handouts');
  await X(()=>{newPatient();S.draftMode=true});await X(()=>open('preop'));await p.click('.fx-a');
  ok(await p.locator('#today').count()===0,'Defer outcome shows no Today’s plan');
  await c18.close()}


 console.log('19. v3.12 patient side — red flags first, pictograms, teach-back, option grids, day-7, registry line');
 {const c19=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});
  await c19.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
  const p=await fresh(c19),X=f=>p.evaluate(f);await X(()=>setPmode('author'));
  ok(await X(()=>HO.every(h=>(HO_ICON[h.id]||[]).length===h.i.en.length)),'Every handout line has a pictogram');
  ok(await X(()=>HO.every(h=>['en','es','kea','zh'].every(l=>{return h.i[l].map(HO_WARN).join()===h.i.en.map(HO_WARN).join()}))),'Red-flag lines detected in all four languages, at the same positions as English');
  ok(await X(()=>{const it=hoItems(HO.find(h=>h.id==='ext'),'en');return it[0].w&&it[1].w&&/^Call us/.test(it[0].t)&&/911/.test(it[1].t)&&!it[2].w&&it.some(x=>/hives.*911/i.test(x.t))}),'Extraction handout: call-us and 911 lines first; antibiotic hives → 911 kept in place');
  ok(await X(()=>{const t=hoText(HO.find(h=>h.id==='ext'),'es');return t.indexOf('911')<t.indexOf('🩸')}),'Shared text (Español): red flags before bleeding care');
  ok(await X(()=>HO.every(h=>hoItems(h,'en').length===h.i.en.length)),'Reordering keeps every line');
  await X(()=>{view('handouts')});
  ok(await p.locator('#vbody ul.hol li.warn').count()>=5,'Patient tab highlights red-flag lines');
  ok(await p.locator('#vbody .tb').count()===5,'Teach-back under each of the 5 post-op handouts');
  ok(await X(()=>!/Teach-back|explained it well/.test(hoText(HO[0],'en'))),'Teach-back is not in shared handout text');
  ok(await p.locator('#vbody #ho-ogcoro').count()===1&&await p.locator('#vbody #ho-ogimp').count()===1&&await p.locator('#vbody #ho-oggraft').count()===1,'Three option grids on the Patient tab');
  ok(await X(()=>OG.every(g=>['en','es','kea','zh'].every(l=>g.r[l].length===g.r.en.length&&g.r[l].every(([q,a])=>q&&a.length===g.o[l].length&&a.every(x=>x&&x.length<260))))),'Option grids: all 4 languages complete, every row answers every option');
  ok(await X(()=>OG.every(g=>g.src.every(k=>SRC[k]))),'Option grids cite known sources');
  ok(await X(()=>/Numbers are averages/.test(ogText(OG[0],'en'))&&/promedios/.test(ogText(OG[0],'es'))&&/平均值/.test(ogText(OG[0],'zh'))),'Option grid share text carries the caveat in its language');
  ok(await X(()=>{S.lang='kea';view('handouts');const t=document.getElementById('ho-ogimp').textContent;S.lang='en';view('handouts');return/Implanti/.test(t)&&/Dexa spasu/.test(t)}),'Patient tab shows grids in the selected language (Kriolu)');
  ok(await p.locator('#vbody #ho-d7').count()===1&&/g\.page\/r\//.test(await X(()=>d7Text('en'))),'Day-7 message with review link (Author mode)');
  ok(await X(()=>{S.site='bayside';const t=d7Text('es');S.site='young';return/Bayside/.test(t)&&/508/.test(t)&&/Hola/.test(t)}),'Day-7 message follows site and language');
  ok(await X(()=>{const was=pmode();setPmode('colleague');view('handouts');const n=document.querySelectorAll('#vbody #ho-d7').length;setPmode('author');view('handouts');const m=document.querySelectorAll('#vbody #ho-d7').length;setPmode(was);return n===0&&m===1}),'Colleague mode hides the day-7 message');
  await X(()=>{newPatient();S.draftMode=true;open('extraction')});
  ok(await X(()=>{S.ans.extraction={};const m=M('extraction');let w=walk(m),n=0;while(w.cur&&n<20){S.ans.extraction[w.cur.id]=false;w=walk(m);n++}refresh();return !!w.out}),'Extraction module reaches a plan');
  ok(await p.locator('.plan [data-ho="ogcoro"]').count()===1&&await p.locator('.plan [data-ho="oggraft"]').count()===1,'Extraction plan links both option grids');
  await p.click('.plan [data-ho="ogcoro"]');ok(await X(()=>S.view==='handouts'&&document.getElementById('ho-ogcoro').open),'Option-grid button opens that grid');
  await X(()=>{newPatient();S.draftMode=true;open('preop');S.ans.preop={a:false,b:false,c:true,d:false,d2:false,org:false,e:true,sedFit:false,f:false,g:false};S.today={asa:2};S.pf.age='52';open('implant');const m=M('implant');let w=walk(m),n=0;S.ans.implant={};while(w.cur&&n<20){S.ans.implant[w.cur.id]=false;w=walk(m);n++}refresh()});
  ok(await p.locator('.plan [data-reg]').count()===0&&await X(()=>typeof regLine==='undefined'),'Author mode: outcomes registry button removed (v3.38.0)');
  await X(()=>home());
  ok(await p.locator('.qset').count()===0&&await p.locator('#settings [data-oncall]').count()===1&&await p.locator('#settings [data-hc]').count()===1,'On-call, mode and high contrast live in Settings only (v3.38.0)');
  ok(await X(()=>{setPmode('author');home();const a=/AUTHOR/.test(document.querySelector('.top').innerText);setPmode('colleague');home();return a&&!/AUTHOR/.test(document.querySelector('.top').innerText)}),'Author mode shows an AUTHOR badge in the header; Colleague does not');
  // v3.14 nerve-risk signs and phone triage
  await X(()=>{newPatient();S.draftMode=true;open('extraction');S.ans.extraction={a:false,b:true};refresh()});
  ok(/Panoramic sign/.test(await p.locator('.cur').innerText()),'Extraction reaches the panoramic-sign step');
  await X(()=>{S.inp.extraction={rs_narr:true};refresh()});ok(/Panoramic sign/.test(await p.locator('.cur').innerText())&&/Weaker sign/.test(await X(()=>R('extraction').rsMsg)),'Weaker sign only: step left to judgment');
  await X(()=>{S.inp.extraction={rs_div:true};refresh()});ok(await X(()=>{const w=walk(M('extraction'));return w.steps.some(s=>s.id==='c'&&s.val===true&&s.auto)}),'Diversion of the canal answers the step Yes automatically');
  ok(/high-risk/.test(await X(()=>R('extraction').rsMsg))&&/CBCT/.test(await X(()=>R('extraction').rsMsg)),'Strong sign message suggests CBCT');
  await X(()=>{S.inp.extraction={rs_sup:true};refresh()});ok(await X(()=>!walk(M('extraction')).steps.some(s=>s.id==='c'&&s.auto))&&/does not rule out/.test(await X(()=>R('extraction').rsMsg)),'Overlap without a sign never auto-answers No');
  await X(()=>{newPatient();S.draftMode=true;open('calltri')});
  ok(/breathing or swallowing/.test(await p.locator('.cur').innerText()),'Phone triage asks the emergency question first');
  await p.click('.fx-a');ok(/Call 911/.test(await p.locator('.plan').innerText()),'Emergency answer goes straight to 911');
  await X(()=>{newPatient();S.draftMode=true;open('calltri');S.ans.calltri={a:false,b:true,b2:true};refresh()});ok(/Come in now/.test(await p.locator('.plan').innerText())&&await p.locator('.plan [data-open="bleed"]').count()===1,'Heavy bleeding or blood thinner: come in now, links Post-op bleeding');
  await X(()=>{newPatient();S.draftMode=true;open('calltri');const m=M('calltri');S.ans.calltri={};let w=walk(m),n=0;while(w.cur&&n<20){S.ans.calltri[w.cur.id]=false;w=walk(m);n++}refresh()});
  ok(/Expected healing/.test(await p.locator('.plan').innerText())&&await p.locator('.plan [data-ho="ext"]').count()===1,'All No: reassure, with the handout button');
  ok(await X(()=>{setOnCall(true);home();const g=[...document.querySelectorAll('#groups .lab.group')].find(x=>x.textContent==='Hospital on-call');let n=g.nextElementSibling;const ok=!!n.querySelector('[data-open="calltri"]');setOnCall(false);home();return ok}),'Phone triage listed under Hospital on-call when on-call is on');
  await c19.close()}

 console.log('20. v3.15 read as a case (typed text) and imaging AI flags');
 {const c20=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});
  await c20.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
  const p=await fresh(c20),X=(f,a)=>p.evaluate(f,a);
  const card=async q=>{await p.fill('#in-q',q);await p.waitForTimeout(30);return X(()=>{const c=document.querySelector('#hits .casecard');return c?{items:[...c.querySelectorAll('.caseb')].map(b=>({on:b.getAttribute('aria-pressed')==='true',t:b.innerText})),txt:c.innerText}:null})};
  let c=await card('72M on Eliquis, INR 2.6, 3 simple extractions under IV sedation, metformin');
  const has=(c,re)=>c.items.find(i=>re.test(i.t));
  ok(c&&has(c,/Planned procedure: low/)?.on&&has(c,/Anesthesia: IV sedation/)?.on&&has(c,/Age 72/)?.on&&has(c,/INR 2\.6/)?.on&&has(c,/DOAC/)?.on,'Typed case: procedure, anesthesia, age, INR and DOAC proposed and ticked');
  ok(await X(()=>!(S.asmt||[]).length&&!Object.keys(S.pf).length),'Nothing is recorded before Add');
  ok(/No Compass entry for:.*metformin/.test(c.txt)&&/not the same as no surgical implications/.test(c.txt),'Unrecognized drug listed, not read as harmless');
  ok(/not AI/.test(c.txt)&&/not saved or copied into notes/.test(c.txt),'Card says fixed rules, nothing sent, text not saved');
  ok(await p.locator('#hits .labcap:not(.casecard)').count()===0,'Single-lab card is not duplicated under the case card');
  await p.click('#hits .caseb >> nth=3');ok(/Add 4 items/.test(await p.locator('[data-caseadd]').innerText()),'Unticking an item updates the count');
  await p.click('[data-caseadd]');await p.waitForTimeout(50);
  let st=await X(()=>({v:S.view,a:S.asmt,pf:S.pf,q:S.q,ch:S.changes.at(-1)?.label}));
  ok(st.v==='asmt'&&st.a.includes('doac')&&st.pf.proc==='low'&&st.pf.anes==='sed'&&st.pf.age==='72'&&st.pf.inr===undefined&&st.q==='','Add records only ticked items and opens the assessment');
  ok(st.pf.doacAg==='api','Brand name presets the agent, as from search');
  ok(st.ch==='Read as a case','Change notice names the source');
  ok(await X(()=>{const t=asmtText(asmtModel(S.asmt));return!/metformin|Eliquis,|simple extractions under/i.test(t)}),'Copied note holds structured facts only, never the typed text');
  await X(()=>{newPatient();S.draftMode=true;home()});
  c=await card('pt denies blood thinners, on alendronate, implants planned');
  ok(!has(c,/DOAC/).on&&/negated/.test(has(c,/DOAC/).t)&&has(c,/Antiresorptives/).on&&has(c,/higher bleeding risk/).on,'Negated drug unticked; others ticked');
  c=await card('stopped plavix last week, took fosamax for 5 years, 4 extractions');
  ok(!has(c,/Antiplatelets/).on&&/past or held/.test(has(c,/Antiplatelets/).t)&&has(c,/Antiresorptives/).on&&has(c,/higher bleeding risk/).on,'Held drug unticked; past antiresorptive still counts; >3 extractions = higher risk');
  c=await card('platelets 45, a1c 8.2 %, dob 01/02/1950');
  ok(/unit not stated/.test(has(c,/Platelet/).t)&&has(c,/HbA1c 8\.2 %/)&&/looks like an identifier/.test(c.txt),'Missing unit not recorded; unit as typed kept; identifier warning');
  c=await card('on eliquis, 2 extractions');ok(!has(c,/Planned procedure/).on&&/simple or surgical not stated/.test(has(c,/Planned procedure/).t),'Extraction count without “simple” is not ticked');
  await X(()=>{S.pf.anes='la'});c=await card('on eliquis under iv sedation, elective');
  ok(!has(c,/Anesthesia/).on&&/replaces current: local only/.test(has(c,/Anesthesia/).t),'Existing answer is not overwritten unless ticked');
  await X(()=>{newPatient();S.draftMode=true;S.asmt=['warfarin'];Object.assign(S.pf,{inr:'2.0',inrAge:'d1',stable:'y'});home()});
  c=await card('warfarin, INR 3.1, 2 simple extractions');await p.click('[data-caseadd]');await p.waitForTimeout(30);
  st=await X(()=>({pf:S.pf,a:S.asmt,ch:S.changes.at(-1)}));
  ok(st.pf.inr==='3.1'&&st.pf.inrAge===undefined&&st.pf.stable===undefined&&st.ch.cleared.length===2,'Replacing a lab clears answers about the old result');
  await X(()=>{newPatient();S.draftMode=true;home()});
  ok(await card('INR 2.6')===null&&await p.locator('#hits .labcap').count()===1,'Single lab still uses the lab card');
  ok(await card('eliquis')===null,'Single drug: ordinary search, no case card');
  await p.fill('#in-q','how long to hold eliquis before extraction');await p.waitForTimeout(30);
  ok(await p.locator('#hits .lab.group:has-text("Closest modules")').count()===1&&await p.locator('#hits .nomatch').count()===0,'Free-text question: closest modules shown instead of no match');
  await p.fill('#in-q','72M on Eliquis, INR 2.6, 3 simple extractions under IV sedation');await p.waitForTimeout(30);
  ok(await X(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),'Case card: no horizontal scroll');
  await X(()=>{S.casePick={q:S.q,t:{}};newPatient()});ok(await X(()=>S.casePick===undefined),'New patient clears case ticks');
  // Imaging AI flags
  await p.fill('#in-q','parl');await p.waitForTimeout(30);ok(await p.locator('#hits [data-find="imgai"]').count()===1,'“parl” finds the imaging AI flag');
  await p.fill('#in-q','overjet');await p.waitForTimeout(30);ok(await p.locator('#hits [data-find="imgai"]').count()===1,'Vendor name is a search term');
  await X(()=>{newPatient();S.draftMode=true;openFind('imgai','parl')});
  ok(await X(()=>S.pf.iaType==='pa'&&fPlan(FX.imgai).d==='investigate'),'Flag type preset; plan waits for your own read');
  ok(/does not read images/.test(await p.locator('#app').innerText()),'Finding says Compass does not read images');
  ok(await X(()=>{delete S.pf.iaType;return fPlan(FX.imgai).d!=='defer'}),'Empty imaging flag never defers');
  ok(await X(()=>{S.pf.iaType='pa';S.pf.iaRead='not';return fPlan(FX.imgai).d==='proceed'}),'Not seen on your read: plan unchanged');
  ok(await X(()=>{S.pf.iaType='cac';S.pf.iaRead='conf';const x=fPlan(FX.imgai);return x.d==='modify'&&/physician/.test(x.act)&&x.src.includes('cacRev')}),'Confirmed carotid flag: refer with the image, cited');
  ok(await X(()=>{S.pf.iaType='ian';return FX.imgai.link.some(l=>l[0]==='extraction'&&l[1]==='c')&&M('extraction').nodes.c}),'IAN flag links to the panoramic-sign step');
  ok(await X(()=>{const c=caseParse('INR 2.6, platelets 45 k, a1c 8 %, egfr 28');return new Set(c.items.map(caseKey)).size===c.items.length}),'Each proposed item has its own tick box');
  ok(await X(()=>{const c=caseParse('warfarin, INR 3,8, 2 simple extractions');return!c.items.some(i=>i.kind==='lab')&&c.info.some(x=>/unclear/.test(x))}),'Codex P1: “INR 3,8” is not recorded as INR 3');
  ok(await X(()=>{const c=caseParse('on eliquis metformin, 2 simple extractions');return c.unrec.some(u=>/metformin/.test(u))}),'Codex P2: unknown drug beside a known one is still listed');
  ok(await X(()=>{const c=caseParse('on eliquis/metformin, 2 simple extractions');return c.unrec.some(u=>/metformin/.test(u))}),'Codex P2: slash-separated unknown drug is listed');
  await X(()=>{newPatient();S.draftMode=true;S.pf.iaType='pa';S.pf.iaRead='not';openFind('imgai')});await p.click('[data-pf="iaType"][data-pv="les"]');
  ok(await X(()=>S.pf.iaType==='les'&&S.pf.iaRead===undefined&&fPlan(FX.imgai).d==='investigate'),'Codex P2: changing the flag type clears the previous read');
  ok(await X(()=>{S.pf.iaType='les';S.pf.iaRead='uns';return fPlan(FX.imgai).d==='investigate'}),'Unsure: verify first');
  await c20.close()}



 console.log('21. Clinical workflow fixes — negation, result selection, first-use mode, patient export preview');
 {const cn=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});
  const p=await cn.newPage();await p.route(/^https?:\/\//,localOnly);await p.goto(await persistURL());
  await p.click('[data-ack]');await p.waitForSelector('#in-q');
  ok(await p.evaluate(()=>pmode()==='colleague'),'First acknowledgment starts Colleague');
  await p.reload();await p.waitForSelector('#in-q');
  ok(await p.evaluate(()=>pmode()==='colleague'),'Reload after first acknowledgment stays Colleague');
  await p.evaluate(()=>setPmode('author'));await p.reload();await p.waitForSelector('#in-q');
  ok(await p.evaluate(()=>pmode()==='author'),'Explicit Author choice survives reload');
  await p.fill('#in-q','72M, no IV sedation, 2 simple extractions');
  ok(await p.locator('[data-casek="ctx:anes"]').getAttribute('aria-pressed')==='false','Negated sedation is unticked in the actual UI');
  await p.fill('#in-q','72M, INR 2.1 last month, INR 4.8 today, 2 simple extractions');
  ok(await p.locator('[data-casek="lab:inr:0"]').getAttribute('aria-pressed')==='false'&&await p.locator('[data-casek="lab:inr:1"]').getAttribute('aria-pressed')==='false','Competing INR values both start unticked');
  await p.click('[data-casek="lab:inr:0"]');await p.click('[data-casek="lab:inr:1"]');
  ok(await p.locator('[data-casek="lab:inr:0"]').getAttribute('aria-pressed')==='false'&&await p.locator('[data-casek="lab:inr:1"]').getAttribute('aria-pressed')==='true','Selecting the second result deselects the first');
  await p.click('[data-caseadd]');
  ok(await p.evaluate(()=>S.pf.inr==='4.8'&&!S.pf.inrAge),'Only explicitly selected INR imported; date still unconfirmed');
  await p.evaluate(()=>{newPatient();S.draftMode=true;open('preop')});
  ok(await p.locator('.fx-inline-criteria').isVisible()&&/BP ≥180\/110/.test(await p.locator('.fx-inline-criteria').innerText()),'Pre-op criteria visible before an answer without opening drawer');
  if(process.env.COMPASS_REVIEW_OUTPUT)await p.screenshot({path:require('path').join(process.env.COMPASS_REVIEW_OUTPUT,'oms-compass-decision-preview.png')});
  await p.evaluate(()=>{newPatient();S.draftMode=true;S.asmt=['renal'];S.pf={dial:'no',esrd:'n'};S.hoOpen='ext';view('handouts');window.auditShares=[];Object.defineProperty(navigator,'share',{configurable:true,value:async x=>window.auditShares.push(x.text)})});
  await p.click('#ho-ext [data-share]');
  ok(await p.locator('#patient-export-preview').isVisible()&&await p.evaluate(()=>window.auditShares.length===0),'Review opens before sharing; no transfer on preview');
  if(process.env.COMPASS_REVIEW_OUTPUT)await p.screenshot({path:require('path').join(process.env.COMPASS_REVIEW_OUTPUT,'oms-compass-patient-preview.png')});
  const preview=await p.locator('[aria-label="Patient export text"]').inputValue();
  ok(!/Extra Strength/.test(preview)&&/individual written plan/.test(preview)&&/Do not take ibuprofen/.test(preview),'Preview carries medication precaution and withholds generic adult dose');
  ok(await p.locator('#patient-export-preview #qr-held').count()===1&&await p.locator('#patient-export-preview svg.qr').count()===0,'Medication precaution: no QR or link (patient page lists general doses)');
  await p.click('[data-patient-share]');
  ok(await p.evaluate(()=>window.auditShares.length===1&&window.auditShares[0]===patientPreviewText()&&!patientPreviewText().includes(HO_URL)),'Share from my phone sends exactly the reviewed text; no link when doses are withheld');
  await p.click('[data-lang="es"]');
  ok(/Traducción automática/.test(await p.locator('[aria-label="Patient export text"]').inputValue()),'Language change updates preview and carries translation review status');
  for(const width of [320,390]){await p.setViewportSize({width,height:844});ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`Patient preview fits ${width}px`)}
  await p.click('[data-patient-cancel]');
  ok(await p.locator('#patient-export-preview').count()===0,'Preview closes without sending');
  await p.evaluate(()=>{newPatient();S.draftMode=true});ok(await p.evaluate(()=>!S.hoExport),'New patient removes previous export selection');
  await cn.close()}

 console.log('22. v3.16.1 app audit: header wraps, outcome rows, mode bar only where it matters');
 {const c21=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});
  await c21.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
  const p=await fresh(c21),X=(f,a)=>p.evaluate(f,a);
  await p.setViewportSize({width:400,height:844});
  await X(()=>{setPmode('colleague');newPatient();S.draftMode=true;openFind('doac','eliquis')});
  ok(await X(()=>{const t=document.querySelector('.bar h2 .ft'),d=document.querySelector('#fmini .dtag');return t&&getComputedStyle(t).whiteSpace!=='nowrap'&&d&&d.scrollWidth<=d.clientWidth+1}),'Finding header: title and disposition wrap instead of being cut off');
  ok(await X(()=>document.querySelectorAll('#unc .condr li .dtag').length>=2),'Each answer outcome shows as its own row with a disposition pill');
  ok(await X(()=>/Provisional until these are answered\. Unknown is never read as normal\./.test(document.getElementById('unc').innerText)),'Panel keeps the safety rule in one short line');
  ok(await X(()=>{const it=openItems(['doac'],fPlan(FX.doac).miss).dec.find(x=>x.k==='proc');return/→ Proceed/.test(condText(it))}),'Copied note still carries the outcome text');
  await X(()=>{newPatient();S.draftMode=true;openFind('cied')});ok(await p.locator('.mbar').count()===0,'Mode bar hidden where the mode changes nothing (pacemaker)');
  await X(()=>{newPatient();S.draftMode=true;Object.assign(S.pf,{proc:'low',inr:'3.7',inrAge:'d1',ap:'n'});openFind('warfarin')});ok(await p.locator('.mbar').count()===1,'Mode bar shown where the mode changes the plan (warfarin INR 3.7)');
  await X(()=>{setPmode('author');redraw()});ok(await p.locator('.mbar').count()===1,'… in either mode');
  await X(()=>{setPmode('colleague');home()});ok(await p.locator('[data-pm]').count()>=1,'Home keeps the mode switch');
  await c21.close()}

 console.log('23. v3.17 drug coverage: sedation interactions, post-op prescribing check, insulin & sulfonylureas');
 {const c23=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});
  await c23.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
  const p=await fresh(c23),X=(f,a)=>p.evaluate(f,a);
  const plan=(ids,pf)=>X(([ids,pf])=>{newPatient();S.draftMode=true;S.asmt=ids;S.pf=pf;const m=asmtModel();return{od:m.od,prov:m.prov,P:m.P.map(x=>({id:x.f.id,d:x.p.d,act:x.p.act,steps:x.p.steps})),sup:m.suppressed.map(x=>x.text)}},[ids,pf]);
  ok(await X(()=>['gabapentin','xanax','oxycodone','tramadol','paxlovid'].every(q=>findHits(q)[0]?.f?.id==='cnsdep'||findHits(q)[0]?.id==='cnsdep')),'Opioid, benzodiazepine, gabapentinoid and Paxlovid searches reach the sedation-interaction finding');
  ok(await X(()=>['zoloft','lithium','methotrexate'].every(q=>(findHits(q)[0]?.f?.id||findHits(q)[0]?.id)==='rxint')&&['lantus','glipizide','insulin'].every(q=>(findHits(q)[0]?.f?.id||findHits(q)[0]?.id)==='dmrx')),'SSRI, lithium, methotrexate, insulin and sulfonylurea searches reach their findings');
  ok(await X(()=>JSON.stringify(FX.cnsdep.preset.xanax)==='{"cdAg":"bz"}'&&FX.rxint.preset.lithium.rxLi==='y'&&FX.dmrx.preset.glipizide.dmAg==='su'),'Brand presets fill the drug answer');
  let m=await plan(['cnsdep'],{anes:'sed',cdAg:'multi',cdResp:'n',cdCyp:'n'});
  ok(m.od==='modify'&&/Higher breathing risk/.test(m.P[0].act),'Two sedating drugs under sedation: higher-risk plan');
  m=await plan(['cnsdep'],{anes:'sed',cdAg:'gb'});
  ok(m.od==='investigate'&&m.prov,'Unknown breathing risk under sedation is not read as normal');
  m=await plan(['cnsdep'],{anes:'sed',cdAg:'none',cdCyp:'y'});
  ok(/no oral midazolam/.test(m.P[0].act)&&!/\[verify/.test(m.P[0].act),'Paxlovid alone: midazolam caution (signed off, no verify tag)');
  m=await plan(['cnsdep'],{anes:'la',cdAg:'op'});
  ok(m.P[0].steps.some(t=>/boxed warning/.test(t))&&m.P[0].steps.some(t=>/Do not stop/.test(t)),'Local only: continue the drug; post-op opioid caution kept');
  m=await plan(['rxint','bupe'],{rxLi:'y'});
  ok(m.sup.some(t=>/ibuprofen/.test(t))&&m.od==='investigate','Lithium suppresses routine ibuprofen advice from another finding and raises a conflict');
  m=await plan(['rxint'],{rxSsri:'y'});
  ok(/no tramadol/.test(m.P[0].act)&&m.P[0].steps.some(t=>/Not checked: MAOI, TCA or triptan, lithium, methotrexate/.test(t)),'SSRI: no tramadol; unanswered drugs listed as not checked');
  m=await plan(['rxint'],{rxSsri:'n',rxMaoi:'n',rxSer:'n',rxLi:'n',rxMtx:'n'});
  ok(m.od==='proceed'&&!m.prov,'Prescribing check answered No to all five resolves');
  m=await plan(['rxint'],{rxSsri:'n',rxLi:'n',rxMtx:'n'});
  ok(m.od!=='proceed','MAOI and TCA/triptan unanswered: not Proceed');
  ok(await X(()=>{newPatient();S.draftMode=true;S.asmt=['rxint'];S.pf={age:'40',rxLi:'y'};const r=patientMedicationRisk();S.pf={age:'40',rxSsri:'n',rxLi:'n',rxMtx:'n'};const r2=patientMedicationRisk();return r.nsaid&&r.withhold&&!r2.nsaid}),'Lithium on the prescribing check withholds NSAID dosing from patient handouts; all-No does not');
  m=await plan(['rxint'],{});
  ok(m.od==='investigate'&&m.prov,'Post-op check with nothing answered stays unresolved');
  m=await plan(['dmrx'],{anes:'sed',dmAg:'bb',dmT1:'y',dmHypo:'n'});
  ok(m.od==='modify'&&m.P[0].steps.some(t=>/never omit basal/.test(t))&&m.P[0].steps.some(t=>/Mealtime insulin: not taken while fasting/.test(t)),'Fasting basal-bolus type 1: keep basal, mealtime insulin held (signed off)');
  m=await plan(['dmrx'],{anes:'la',dmAg:'su',dmHypo:'n'});
  ok(m.od==='proceed'&&/usual doses/.test(m.P[0].act),'Local with normal eating: usual doses');
  m=await plan(['dmrx'],{anes:'sed',dmAg:'pump',dmHypo:'n'});
  ok(m.od==='investigate','Pump while fasting: individualized plan first');
  m=await plan(['dmrx'],{anes:'sed',dmAg:'basal',dmT1:'n',dmHypo:'y'});
  ok(m.od==='investigate','Recurrent hypoglycemia: individualized plan first');
  await X(()=>{newPatient();S.draftMode=true;openFind('pain')}).catch(()=>{});
  ok(await X(()=>{const n=MODS.find(x=>x.id==='pain').nodes;return n.a.h.some(t=>/Lithium or methotrexate/.test(t))&&/not tramadol/.test(n.oOp.ex)}),'Post-op analgesia pathway lists lithium/methotrexate and tramadol cautions');
  for(const id of ['cnsdep','rxint','dmrx']){await p.setViewportSize({width:320,height:700});await X(i=>{newPatient();S.draftMode=true;openFind(i)},id);ok(await X(()=>document.documentElement.scrollWidth<=innerWidth+1),`${id} page fits 320px`)}
  await c23.close()}

 console.log('24. Unified disposition, SGLT2 readiness, top open question, biopsy follow-up');
 {const c24=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});
  await c24.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
  const p=await fresh(c24),X=(f,a)=>p.evaluate(f,a);
  const same=async(label,ids,pf,pre,mod)=>{const r=await X(([ids,pf,pre,mod])=>{newPatient();S.draftMode=true;S.asmt=ids;S.pf=pf;S.ans.preop=pre;const m=asmtModel();
    const note=asmtText(),ov=(note.match(/Overall: ([A-Z /]+?) \(/)||[])[1];open(mod);const chip=document.getElementById('fxchips').innerText;const gate=gateHTML(mod).replace(/<[^>]+>/g,' ');
    return{od:m.od,label:DISP[m.od]?.[0],ov,chip,gate,act:m.act,note}},[ids,pf,pre,mod]);
   return r};
  let r=await same('stop-elective',[],{urg:'el'},{a:true},'extraction');
  ok(r.od==='defer'&&r.ov==='DEFER ELECTIVE CARE'&&/Overall: Defer elective care/.test(r.chip)&&/Defer elective care/.test(r.gate)&&/Next action: Defer elective surgery/.test(r.note),'Gate STOP with no findings: Assessment, procedure chip, gate box and note all say Defer, with the next action');
  r=await same('stop-urgent',[],{urg:'urg'},{a:true},'extraction');
  ok(r.od==='refer'&&/REFER/.test(r.ov)&&/Overall: Refer/.test(r.chip)&&/urgent need: monitored or hospital setting/.test(r.gate)&&/do not defer/.test(r.note),'Gate STOP with an urgent need escalates (refer / change setting), not defer, everywhere');
  r=await same('stop-urg-unknown',['a1c'],{a1c:'6.5',a1cU:'pct',a1cAge:'r3'},{a:true},'extraction');
  ok(r.od==='defer'&&/provisional/.test(r.chip)&&/If the need is urgent, set Urgency/.test(r.note),'Gate STOP with unknown urgency: defer, provisional, asks elective vs urgent');
  r=await same('incomplete',['a1c'],{a1c:'6.5',a1cU:'pct',a1cAge:'r3',urg:'el'},{a:false},'extraction');
  ok(r.od==='investigate'&&/Finish the pre-op screen/.test(r.note)&&/Verify first/.test(r.chip),'Incomplete pre-op screen keeps the overall result at Verify first in all views');
  r=await same('mod-hit',['a1c'],{a1c:'6.5',a1cU:'pct',a1cAge:'r3',urg:'el'},{a:false,b:true,ieProcedure:true,c:false,d:false,d2:false,org:false,e:false},'extraction');
  ok(r.od==='modify'&&/Endocarditis prophylaxis indicated/.test(r.act),'Gate finding (IE prophylaxis) makes Proceed into Proceed with changes, with the reason');
  const sg=pf=>X(pf=>{newPatient();S.draftMode=true;S.asmt=['sglt2'];S.pf=pf;const m=asmtModel();return{od:m.od,act:m.P[0].p.act,note:asmtText()}},pf);
  let q=await sg({anes:'sed',proc:'low',sgAg:'std',sgDays:'3',sgVer:'y',urg:'el'});ok(q.od==='proceed'&&/Hold met/.test(q.act),'SGLT2: confirmed 3 dose-free days before sedation → proceed');
  q=await sg({anes:'sed',proc:'low',sgAg:'ertu',sgDays:'3',sgVer:'y',urg:'el'});ok(q.od==='defer'&&/3 of 4/.test(q.act)&&/DEFER/.test(q.note),'SGLT2: ertugliflozin with 3 days is a missed hold → elective defer, in the note too');
  q=await sg({anes:'sed',proc:'low',sgAg:'std',sgDays:'1',sgVer:'y',urg:'urg'});ok(q.od==='modify'&&/do not delay/.test(q.act)&&/ketoacidosis/.test(q.act),'SGLT2: missed hold, urgent → proceed with ketoacidosis monitoring');
  q=await sg({anes:'sed',proc:'low',sgAg:'std',sgDays:'5',sgVer:'n',urg:'el'});ok(q.od==='investigate'&&/not read as a completed hold/.test(q.act),'SGLT2: unconfirmed timing is not read as a completed hold');
  q=await sg({anes:'la',proc:'low',sgAg:'std',sgFast:'n',urg:'el'});ok(q.od==='modify'&&/not minor local-only dental care/.test(q.act),'SGLT2: local with normal eating → guidance gap stated, no hold rule applied');
  q=await sg({anes:'sed',proc:'low',sgDays:'3',sgVer:'y',urg:'el'});ok(q.od==='investigate'&&/Identify the agent/.test(q.act),'SGLT2: unknown agent with 3 days asks for the agent instead of deferring');
  ok(await X(()=>!/\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4}/.test(JSON.stringify(FX.sglt2.qs.map(x=>x.q)))),'SGLT2 readiness asks for an interval, never a calendar date');
  await X(()=>{newPatient();S.draftMode=true;S.asmt=['doac'];S.pf={doacAg:'api'};S.topqOpen=false;open('extraction')});
  ok(/Changes the plan:\s*Planned procedure/.test(await p.locator('#fxtopq').innerText()),'Procedure view shows the top open question from the assessment');
  await p.click('#fxtopq summary');await p.locator('#fxtopq [data-pf="proc"][data-pv="low"]').click();
  ok(await X(()=>S.pf.proc==='low')&&!/Planned procedure/.test(await p.locator('#fxtopq').innerText()),'Answering it in place records the answer and moves to the next decisive question');
  ok(await X(()=>document.documentElement.scrollWidth<=innerWidth+1),'Procedure view with the top question fits the phone width');
  await X(()=>{setPmode('author');newPatient();S.draftMode=true;S.asmt=['warfarin'];S.pf={proc:'low',ap:'n'};S.topqOpen=true;open('extraction')});
  await p.locator('#fxtopq input[data-pfn="inr"]').click();await p.keyboard.type('3.6',{delay:40});
  ok(await X(()=>S.pf.inr==='3.6')&&await p.locator('#fxtopq input[data-pfn="inr"]').count()===1,'Top question keeps a number field mounted while typing (INR 3.6, not 3)');
  await p.locator('.fx-hd h2').click();await p.waitForTimeout(50);
  ok(!/Most recent INR/.test(await p.locator('#fxtopq').innerText())&&/Defer/.test(await p.locator('#fxchips').innerText()),'Finishing the entry advances the top question; overall follows the full value');
  await X(()=>setPmode('colleague'));
  await X(()=>{newPatient();S.draftMode=true;S.ans.biopsy={a:false,b:false,c:true};open('biopsy');refresh()});
  ok(await p.locator('.bx').count()===1,'Biopsy plan shows the result follow-up block');
  let t=await X(()=>bxText());ok(/Result owner: NOT ASSIGNED/.test(t)&&/turnaround NOT SET/.test(t),'Unset owner and turnaround are flagged, not left blank');
  await p.selectOption('#bx-own','staff');await p.fill('#bx-days','10');await p.selectOption('#bx-told','n');
  t=await X(()=>bxText());ok(/Designated result tracker/.test(t)&&/within 10 days/.test(t)&&/NO - tell the patient/.test(t)&&/Overdue action/.test(t)&&!/\d{4}-\d{2}-\d{2}/.test(t),'Follow-up block: owner role, interval due date, overdue action, no calendar date');
  await X(()=>{newPatient();S.draftMode=true});ok(await X(()=>Object.keys(S.bx).length===0),'New patient clears the follow-up block');
  await c24.close()}

 console.log('25. Four new pathways: salivary, jaw osteomyelitis, odontogenic sinusitis, adult OSA referral');
 {const c25=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});
  await c25.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
  const p=await fresh(c25),X=(f,a)=>p.evaluate(f,a);
  const P={salivary:['submandibular swelling',[1],[0,0,0,0,0,1],/duct obstruction/],jawom:['osteomyelitis',[1],[0,0,0,0,1],/debride necrotic bone/],ods:['odontogenic sinusitis',[1],[0,0,0,1],/ENT assessment/],osaref:['sleep apnea',null,[0,1,0],/Refer for sleep evaluation/]};
  for(const [id,[q,urg,rout,rx]] of Object.entries(P)){
   await X(()=>{newPatient();S.draftMode=true;home()});await p.fill('#in-q',q);ok(await p.locator(`#hits [data-open="${id}"]`).count()>0,`Search "${q}" reaches ${id}`);
   const go=async ans=>{await X(i=>{newPatient();S.draftMode=true;open(i)},id);for(const a of ans)await p.locator(`.cur [data-v="${a}"]`).click();return X(i=>{const m=M(i);return{flow:document.getElementById('flow').innerText,note:planText(m,walk(m))}},id)};
   if(urg){const r=await go(urg);ok(/Stop · act now/i.test(r.flow)&&/Emergency/.test(r.note),`${id}: emergency branch shows Stop and copies the emergency plan`)}
   const u=await go(['u']);ok(/Plan pending/i.test(u.flow)&&/Unknown — verify/.test(u.note)&&/Plan pending/.test(u.note),`${id}: Unknown is not read as No (screen and note)`);
   const r=await go(rout);ok(rx.test(r.flow)&&rx.test(r.note),`${id}: routine branch plan matches screen and note`);
   for(const w of [320,390]){await p.setViewportSize({width:w,height:700});ok(await X(()=>document.documentElement.scrollWidth<=innerWidth+1),`${id} fits ${w}px`)}
   await p.setViewportSize({width:390,height:844})}
  await X(()=>{newPatient();S.draftMode=true;open('salivary');S.ans.salivary={a:false,b:false,b2:false,c:true};refresh()});ok(await p.locator('#flow [data-open="infection"]').count()===1,'Salivary dental source links to Odontogenic infection');
  await X(()=>{newPatient();S.draftMode=true;open('jawom');S.ans.jawom={a:false,c:false,b:true};refresh()});ok(await p.locator('#flow [data-open="mronj"]').count()===1,'Osteomyelitis ORN/MRONJ outcome links to MRONJ staging');
  await X(()=>{newPatient();S.draftMode=true;open('jawom');S.ans.jawom={a:false,c:true};refresh()});
  ok(await X(()=>{const w=walk(M('jawom'));return w.out&&w.out.tone==='action'&&/possible malignancy/.test(w.out.out)})&&!/Stop · act now/i.test(await p.locator('#flow').innerText()),'Osteomyelitis: atypical lesion is asked first and is expedited (amber), not the emergency box');
  ok(await X(()=>M('jawom').nodes.a.no==='c'&&M('jawom').nodes.c.no==='b'),'Osteomyelitis: lesion question precedes radiation/antiresorptive history');
  ok(await X(()=>{const o=M('jawom').nodes;return /Author’s practice: sample bone or deep tissue before antibiotics/.test(o.oWork.ex)&&/squamous cell carcinoma/.test(o.oWork.ex)&&o.oWork.src==='jom25'&&o.s.yes==='oDso'&&/no difference from placebo at 12 months/.test(o.oDso.ex)&&/does not recommend routine biopsy/.test(o.oLesion.ex)&&SRC.orn.u.includes('10.1200/JCO.23.02750')&&!Object.values(o).some(n=>n.src==='boneDx'||n.src2==='boneDx')}),'Batch 8: jaw osteomyelitis rebuilt on jaw-specific sources; antibiotics and sampling labelled author’s practice; DSO branch; ORN biopsy caution');
  await X(()=>{newPatient();S.draftMode=true;open('jawom');S.ans.jawom={a:false,c:false,b:false,s:false,d:true};refresh()});ok(/Author’s practice: sample bone/.test(await p.locator('#flow').innerText()),'Osteomyelitis workup shows its author’s-practice line');
  await X(()=>{newPatient();S.draftMode=true;open('salivary');S.ans.salivary={a:false,b:false,b2:true};refresh()});ok(await X(()=>{const m=M('salivary'),pm=S.pmOv;S.pmOv='colleague';const c=flowHTML(m);S.pmOv='author';const a=flowHTML(m);S.pmOv=pm;const i=c.indexOf('Medical evaluation'),k=c.indexOf('class="auhid"');return walk(m).out===m.nodes.oMed&&k>=0&&i>k&&a.includes('Medical evaluation')}),'Salivary: bilateral, viral or systemic swelling routes to medical evaluation (author content, folded in Colleague mode)');
  await X(()=>{newPatient();S.draftMode=true;open('ods');S.ans.ods={a:false,a2:true};refresh()});ok(await p.locator('#flow [data-open="oac"]').count()===1,'Odontogenic sinusitis: recent sinus opening, graft or implant links to Oroantral communication');
  await c25.close()}

 console.log('26. Keyword search, Decide start, triage output, All-on-X checkpoints, new Ref cards, calculators');
 {const c26=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});
  await c26.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
  const p=await c26.newPage();await p.route(/^https?:\/\//,localOnly);await p.goto(FILE+'#extraction');await p.waitForTimeout(300);const X=(f,a)=>p.evaluate(f,a);
  ok(await X(()=>S.view==='decide'&&!location.hash),'Opening with a leftover module address starts on Decide and clears it');
  await X(()=>{newPatient();S.draftMode=true;home()});await p.fill('#in-q','tranexamic');
  ok(await p.locator('#hits .kw mark').count()>0&&/Keyword matches/i.test(await p.locator('#hits').innerText()),'Search shows keyword matches with the matching sentence highlighted');
  await p.fill('#in-q','ondansetron');ok(/Sedation pharmacology pearls/.test(await p.locator('#hits .kw').innerText()),'Keyword match reaches a sentence inside a Ref card');
  await p.fill('#in-q','zzqqxx');ok(/No Compass entry/.test(await p.locator('#hits').innerText()),'No match still says No Compass entry');
  ok(await X(()=>/ALWAYS end with the code line/.test(TRIAGE_PROMPT)&&/Red flags/.test(TRIAGE_PROMPT)&&/Recommendations/.test(TRIAGE_PROMPT)&&/even when you use a skill/.test(TRIAGE_PROMPT)),'Triage prompt requires the CT1 line even with a skill, plus red flags and recommendations');
  ok(await X(()=>IO.some(([h,items])=>/All-on-X/.test(h)&&items.length>=8&&items.every(([k])=>IO_FOLD[k]==='impl'&&IO_DEP[k]))),'Intraop checklist has an All-on-X group that folds for low-tier procedures');
  ok(await X(()=>['Asthma & COPD around surgery','Pediatric & geriatric anesthesia','Sedation pharmacology pearls','Neuromodulators & Kybella','Radiograph interpretation pearls','Non-odontogenic jaw lesions','Oral cancer workup & neck','Full-arch & digital workflow'].every(t=>REF.some(r=>r.t===t&&r.src.every(k=>SRC[k])))),'Eight new Ref cards with valid sources');
  await X(()=>{newPatient();S.draftMode=true;S.pf.age='70';S.wt=80;view('calc');document.querySelectorAll('#vbody details').forEach(d=>d.open=true)});
  await p.locator('[data-cxb="sex"][data-cxv="f"]').first().click();await X(()=>document.querySelectorAll('#vbody details').forEach(d=>d.open=true));
  await p.locator('#cx-scr').fill('1.2');ok(/CrCl ≈ 55 mL\/min/.test(await p.locator('#cxo-crcl').innerText()),'Cockcroft-Gault: 70 y, 80 kg, female, Cr 1.2 → 55 mL/min');
  await p.locator('#cx-ht').fill('160');ok(/BMI 31\.2 · ideal 52\.4 kg · lean 45\.2 kg/.test(await p.locator('#cxo-bw').innerText()),'BMI, ideal and lean body weight computed');
  await X(()=>{S.cx.dag='dab';S.cx.dhr='12';S.cx.ityp='nph';S.cx.ins='30';cxSync()});
  ok(/0\.7–1 half-lives/.test(await p.locator('#cxo-doac').innerText()),'DOAC timer shows elapsed half-lives');
  ok(/about 15 units/.test(await p.locator('#cxo-ins').innerText()),'NPH dose is one-half');
  ok(await X(()=>{S.cx.asa={a2_0:true,a4_1:true};return /ASA <b>IV<\/b>/.test(cxBody().asa)}),'ASA helper suggests the highest checked class');
  ok(await X(()=>{['pv','pa','pn','pp'].forEach(k=>S.cx[k]='2');S.cx.pb='0';return /8\/10/.test(cxBody().padss)&&/below 9/.test(cxBody().padss)}),'PADSS below 9 is not discharge-ready');
  ok(await X(()=>{newPatient();S.draftMode=true;return Object.keys(S.cx).length===0}),'New patient clears calculator entries');
  for(const w of [320,390]){await p.setViewportSize({width:w,height:800});await X(()=>{view('calc');document.querySelectorAll('#vbody details').forEach(d=>d.open=true)});ok(await X(()=>document.documentElement.scrollWidth<=innerWidth+1),`Calc tab fits ${w}px with all calculators open`)}
  await c26.close()}

 console.log('27. Home: Pathology & pain consolidated; photo triage pinned');
 {const c27=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});
  await c27.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
  const p=await fresh(c27),X=(f,a)=>p.evaluate(f,a);
  ok(await p.locator('.pins a[data-triage]').count()===0&&await p.locator('.pins [data-open="sed"]').count()===0,'Pinned row: no photo triage or sedation pin (photo triage is in the Pre-op drawer, v3.38.0)');
  ok(await X(()=>['rl','dysplasia'].every(id=>!document.querySelector(`#groups [data-open="${id}"]`))&&!!document.querySelector('#groups [data-open="lesion"]')&&!!document.querySelector('#groups [data-open="jaw"]')),'Home lists the combined pathways only');
  const run=async(id,ans)=>{await X(i=>{newPatient();S.draftMode=true;open(i)},id);for(const a of ans)await p.locator(`.cur [data-v="${a}"]`).click();return X(i=>{const m=M(i);return planText(m,walk(m))},id)};
  ok(/Biopsy now/.test(await run('lesion',[0,1])),'Mucosal lesion: new suspicious lesion → biopsy now');
  ok(/Scalpel or laser excision with margins/.test(await run('lesion',[1,1])),'Mucosal lesion: dysplasia report, high grade → excision');
  ok(/Specialist workup before intervention/.test(await run('jaw',[1])),'Jaw lesion: aggressive signs checked first');
  const jd=await run('jaw',[0,0,0,1,1]);ok(/Ameloblastoma/.test(jd)&&/Choose observation, radiology review or sampling/.test(jd)&&!/Next: Aspirate, then incisional biopsy/.test(jd),'Jaw differential retains diagnosis-specific next-action planning without a blanket biopsy');
  ok(await X(()=>{open('rl');return !!document.getElementById('flow').innerHTML}),'Old Jaw radiolucency link still opens');
  await X(()=>{newPatient();S.draftMode=true;home()});await p.fill('#in-q','dysplasia');ok(await p.locator('#hits [data-open="dysplasia"]').count()===0&&await p.locator('#hits [data-open="lesion"]').count()>0,'Search reaches the combined pathway, not the hidden one');
  await c27.close()}

 console.log('28. Calc tab: typing age and weight keeps the field (phone keyboard stays open)');
 {const c28=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});
  await c28.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
  const p=await fresh(c28),X=(f,a)=>p.evaluate(f,a);
  await X(()=>{newPatient();S.draftMode=true;view('calc')});
  await p.locator('#in-wt').click();await X(()=>{window.__wt=document.getElementById('in-wt')});
  await p.keyboard.type('80,5',{delay:40});
  ok(await X(()=>document.getElementById('in-wt')===window.__wt&&document.activeElement===window.__wt),'Weight field is the same element and keeps focus while typing');
  ok(await X(()=>S.wt===80.5),'Comma decimal accepted for weight (80,5 → 80.5 kg)');
  ok(/mL\/h/.test(await p.locator('#mfluid').textContent()),'Maintenance fluids updates while typing weight');
  await p.locator('#in-age').click();await X(()=>{window.__ag=document.getElementById('in-age')});await p.keyboard.type('70',{delay:40});
  ok(await X(()=>document.getElementById('in-age')===window.__ag&&S.pf.age==='70'),'Age field keeps focus; age recorded');
  await X(()=>document.querySelectorAll('#vbody details').forEach(d=>d.open=true));
  await p.locator('[data-cxb="sex"][data-cxv="m"]').first().click();await p.locator('#cx-scr').click();await p.keyboard.type('1,0',{delay:40});
  ok(/CrCl ≈ 78 mL\/min/.test(await p.locator('#cxo-crcl').innerText()),'CrCl appears from bar age and weight with comma creatinine (70 y, 80.5 kg, male, 1,0 → 78)');
  await p.locator('#cx-ht').click();await p.keyboard.type('175',{delay:40});ok(/BMI 26\.3/.test(await p.locator('#cxo-bw').innerText()),'Body weight result appears');
  await X(()=>{newPatient();S.draftMode=true;view('calc')});ok(/bar at top/.test(await X(()=>cxBody().crcl)),'Missing inputs point to the bar at the top');
  await X(()=>{newPatient();S.draftMode=true;view('emergency')});
  const inp=p.locator('#vbody #in-wt');if(await inp.count()){await inp.click();await X(()=>{window.__e=document.querySelector('#vbody #in-wt')});await p.keyboard.type('25',{delay:40});ok(await X(()=>document.querySelector('#vbody #in-wt')===window.__e&&S.wt===25),'SOS weight field also keeps focus while typing')}
  await c28.close()}

 console.log('29. Send to patient: QR card, front-desk text, office phone always, patient page call bar');
 {const c29=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1,permissions:['clipboard-read','clipboard-write']});
  await c29.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','author')}catch(e){}});
  const p=await fresh(c29),X=(f,a)=>p.evaluate(f,a);
  await X(()=>{newPatient();S.draftMode=true;S.pmOv='author';S.site='young';S.lang='en';S.hoOpen='ext';view('handouts')});
  await p.click('#ho-ext [data-share]');
  ok(await p.locator('#patient-export-preview svg.qr').isVisible(),'Author: QR shown on the card');
  ok(await p.locator('#patient-export-preview a.pcall[href="tel:+14012737802"]').isVisible(),'Card: tappable Call the office button');
  ok(await p.locator('#patient-export-preview .pcard li.warn').count()===2,'Card: call-us and 911 lines');
  ok(!(await p.locator('#patient-export-preview details.more').evaluate(d=>d.open)),'Full text folded under Show full text');
  await p.click('[data-patient-confirm]');
  const clip=await p.evaluate(()=>navigator.clipboard.readText());
  ok(clip===await X(()=>patientShortText())&&clip.includes('#ext-en')&&!/g\.page/.test(clip),'Copy for front desk: short text with link, no review request');
  for(const width of [320,390]){await p.setViewportSize({width,height:844});ok(await X(()=>document.documentElement.scrollWidth<=innerWidth+1),`Send card fits ${width}px`)}
  ok(/Pain Medication Instructions[\s\S]*Extra Strength/.test(await p.locator('#ho-ext').innerText())&&await p.locator('#ho-ext li').filter({hasText:'Pain Medication Instructions'}).evaluate(li=>getComputedStyle(li).whiteSpace==='pre-line'),'Pain instructions show as separate lines');
  // Colleague: asks for office phone, then QR uses ?ph=
  await X(()=>{S.pmOv='colleague';setOwnPh('');rebody()});
  ok(await p.locator('#oph-need').isVisible()&&await p.locator('[data-patient-confirm]').count()===0,'Colleague without phone: asks for it before any send');
  await p.fill('#oph-in','401 555 0100');await p.click('[data-oph-save="oph-in"]');
  ok(await p.locator('#patient-export-preview svg.qr').isVisible()&&await X(()=>patientPreviewText().includes('?ph=4015550100#ext-en')),'Colleague phone saved: QR and link carry the office number');
  ok(await X(()=>localStorage.getItem('compass-office-ph')==='4015550100'),'Office phone saved on this device');
  await X(()=>{setOwnPh('');delete S.pmOv});
  // Patient page: sticky call bar, ?ph=, no review on post-op handout
  const hp=await c29.newPage();await hp.route(/^https?:\/\//,localOnly);
  await hp.goto(FILE.replace(/index\.html$/,'handouts/index.html')+'?ph=4015550100#ext-en');await hp.waitForSelector('h2');
  ok(await hp.locator('a.call.top[href="tel:+14015550100"]').count()===1&&/\(401\) 555-0100/.test(await hp.locator('a.call.top').innerText()),'Patient page: colleague number from ?ph=');
  await hp.evaluate(()=>scrollTo(0,document.body.scrollHeight));
  ok(await hp.locator('a.call.top').evaluate(a=>{const r=a.getBoundingClientRect();return r.top>=0&&r.top<5&&getComputedStyle(a).position==='sticky'}),'Patient page: call bar stays on screen while scrolling');
  ok(await hp.locator('.revs').count()===0&&await hp.locator('a.all').count()===1,'Patient page post-op: no review link; All instructions and FAQs link at bottom');
  await hp.click('a.all');await hp.waitForSelector('.card');ok(await hp.locator('.card').count()===23,'All instructions link opens the full list');
  await hp.goto(FILE.replace(/index\.html$/,'handouts/index.html')+'?site=bayside#ext-es');await hp.waitForSelector('h2');
  ok(await hp.locator('a.call.top[href="tel:+15084225007"]').count()===1,'Patient page: Bayside number from ?site=bayside');
  await hp.close();await c29.close()}

 console.log('30. v3.23.0 review: default view (draft mode off) keeps verified content; sedation from age 13');
 {const c30=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});
  await c30.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','author')}catch(e){}});
  const p=await c30.newPage();await p.route(/^https?:\/\//,localOnly);await p.goto(FILE);await p.waitForSelector('#in-q');const X=(f,a)=>p.evaluate(f,a);
  ok(await X(()=>S.draftMode!==true),'Default: draft mode off');
  await X(()=>{newPatient();S.pf.age='40';S.ans.calltri={};const m=M('calltri');const k=Object.keys(m.nodes).find(k=>m.nodes[k].out==m.nodes.o911.out);open('calltri')});
  const em=await X(()=>{newPatient();const m=M('calltri');return planText(m,{out:m.nodes.o911,steps:[]})});
  ok(/Call 911 now/.test(em)&&!/SOURCE VERIFICATION INCOMPLETE/.test(em),'Default: call-triage 911 outcome shown in full');
  const dn=await X(()=>{newPatient();const m=M('dns'),k=Object.keys(m.nodes).find(k=>m.nodes[k].out&&m.nodes[k].tone==='urgent');return planText(m,{out:m.nodes[k],steps:[]})});
  ok(!/SOURCE VERIFICATION INCOMPLETE/.test(dn)&&dn.length>40,'Default: urgent deep-space infection outcome shown in full');
  await X(()=>{newPatient();view('ref')});
  ok(await p.locator('#vbody details.box').count()===25&&await p.locator('#vbody details.box [data-cw-enable-draft]').count()===0,'Author Ref (v3.25.0): 25 cards, none gated');
  await X(()=>{setPmode('colleague');newPatient();view('ref')});
  ok(await p.locator('#vbody details.box').count()===25&&await p.locator('#vbody details.box [data-cw-enable-draft]').count()===0,'Colleague Ref: 25 cards; none gated after Dr. Young\'s Dec 13, 2026 sign-off of the [verify] items');
  await X(()=>{setPmode('author')});
  await X(()=>{newPatient();S.pf.age='13';view('calc')});
  ok(await p.locator('#adult-sedation-gate').count()===0&&await p.locator('#teen-sedation-note').count()===1,'Age 13: sedation shown with adolescent (AAP/AAPD) note');
  await X(()=>{newPatient();S.pf.age='12';view('calc')});ok(await p.locator('#adult-sedation-gate').count()===1,'Age 12: sedation gated');
  await X(()=>{newPatient();S.pf.age='15';S.wt=35;view('calc')});ok(await p.locator('#adult-sedation-gate').count()===1,'Age 15, 35 kg: sedation gated by weight');
  await X(()=>{newPatient();S.pf.age='15';S.wt=60;open('sed')});ok(await p.locator('#adult-sedation-gate').count()===0&&await p.locator('#teen-sedation-note').count()===1,'Age 15, 60 kg: Office sedation pathway open with adolescent note');
  await c30.close()}

 console.log('31. v3.24.0: obese sedation scaling (adjusted weight for Precedex, ideal for ketamine)');
 {page=await fresh(ctx);
  const T=()=>page.locator('#sedtab').innerText();
  await E(page,()=>{newPatient();S.draftMode=true;S.pf.age='50';S.wt=120;S.asa='12';view('calc')});
  ok(/0\.5 mcg\/kg|60 mcg/.test(await T())&&/Add height and sex/.test(await T()),'120 kg without height/sex: actual-weight doses plus prompt');
  await E(page,()=>{S.cx={sex:'m',ht:'170'};view('calc')});let t=await T();
  ok(/44 mcg/.test(t)&&/16–33 mg/.test(t)&&/Obese \(182% of ideal/.test(t),'170 cm male 120 kg: Precedex 44 mcg (adjusted 87.6 kg), ketamine 16–33 mg (ideal 65.9 kg) — got '+t.slice(0,160));
  ok(/More/.test(t)&&/60 mcg/.test(await page.locator('#sedtab details').textContent()),'Actual-weight doses kept under More');
  ok(/21\.9 mcg/.test(t),'Fast load scaled: 0.25 mcg/kg × 87.6 = 21.9 mcg');
  await E(page,()=>{S.asa='3';view('calc')});t=await T();
  ok(/26–44 mcg/.test(t)&&/9–18 mcg/.test(t)&&/10–20 mg touches/.test(t),'ASA III obese: load 26–44, re-bolus 9–18 mcg, ketamine touches fixed');
  await E(page,()=>{S.asa='12';S.wt=68;S.cx={sex:'f',ht:'165'};view('calc')});t=await T();
  ok(/34 mcg/.test(t)&&/17–34 mg/.test(t)&&!/Obese/.test(t),'Non-obese 68 kg female 165 cm (119% of ideal, BMI 25): actual weight');
  await E(page,()=>{S.wt=120;S.cx={sex:'m'};view('calc')});await E(page,()=>{document.getElementById('cx-ht').closest('details').open=true});await page.fill('#cx-ht','170');
  ok(/44 mcg/.test(await T()),'Typing height updates the sedation table live');
  ok(/8\.3 mg\/mL each/.test(await page.locator('#sedtab').textContent()),'Ketofol 1:1 line present');
  await page.close()}

 console.log('32. v3.24.0: height in cm or ft/in; Home on every page; pre-sedation smoking 2 days');
 {page=await fresh(ctx);
  await E(page,()=>{newPatient();S.draftMode=true;S.pf.age='50';S.wt=120;S.cx={sex:'m'};view('calc')});
  await E(page,()=>{document.getElementById('cx-ht').closest('details').open=true});
  await page.fill('#cx-htft','5');await page.fill('#cx-htin','7');
  ok(await page.inputValue('#cx-ht')==='170.2','5 ft 7 in → 170.2 cm');
  ok(/ideal 66\.1 kg/.test(await page.locator('#cxo-bw').innerText()),'Body weight card uses converted height');
  ok(/44 mcg/.test(await page.locator('#sedtab').innerText()),'Sedation table updates from ft/in');
  await page.fill('#cx-ht','180');ok(await page.inputValue('#cx-htft')==='5'&&await page.inputValue('#cx-htin')==='10.9','180 cm → 5 ft 10.9 in');
  await page.fill('#in-lb','220');ok(await E(page,()=>S.wt)===99.8,'Weight in lb converts to kg (220 lb → 99.8 kg)');
  for(const v of ['emergency','calc','ref','new','handouts']){await E(page,v=>view(v),v);
   const n=await page.locator('[data-home]').count();ok(n>=1,'Home button on '+v);if(v==='ref'){await page.locator('.homebtn').click();ok(await page.locator('#in-q').count()===1,'Home button returns to the search page')}}
  await E(page,()=>home());ok(await page.locator('.homebtn').count()===0,'No Home button on the home page itself');
  await E(page,()=>open('sed'));ok(await page.locator('.fx-hd [data-home]').count()===1,'Module page has Home');
  await E(page,()=>openFind('doac','Eliquis'));ok(await page.locator('.bar [data-home]').count()>=1,'Finding page has Home');
  const so=await E(page,()=>JSON.stringify(HO));ok(/at least 2 days and no cannabis/.test(so)&&!/No smoking for 12 hours/.test(so),'Before-sedation handout: no smoking ≥2 days');
  await page.close()}

 console.log('33. v3.25.0: Author mode opens draft content; healthy-adult shortcut; Ask-Claude handoff');
 {const c33=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});
  await c33.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','author')}catch(e){};window.__clip='';try{navigator.clipboard.writeText=async t=>{window.__clip=t}}catch(e){}});
  const p=await c33.newPage();await p.route(/^https?:\/\//,localOnly);await p.goto(FILE);await p.waitForSelector('#in-q');const X=(f,a)=>p.evaluate(f,a);
  await X(()=>{newPatient();open('preop')});
  ok(await p.locator('[data-allno]').count()===1,'Author: shortcut button on the first Pre-op question');
  await p.click('[data-allno]');
  ok(await p.locator('.plan').count()===1&&await p.locator('[data-cw-enable-draft]').count()===0,'Shortcut: plan shown in one tap, no draft gate');
  const n1=await X(()=>planText(M('preop'),walk(M('preop'))));
  ok(/ASA class: ASA I|ASA class: I\b|ASA I/.test(n1)&&!/not recorded/.test(n1),'Shortcut note: ASA I recorded');
  ok(!/weight not entered/.test(n1)&&!/generic adult regimen is withheld/.test(n1),'Shortcut note: no empty LA line; age hold on analgesia lifted');
  ok(/Clinician confirmed in one tap: adult 18 or older/.test(n1)&&!/Draft content|DRAFT MODE SELECTED/.test(n1)&&await p.locator('.plan .b-un').count()===0,'Shortcut note: one-tap assertion; screen result carries no draft label or line');
  ok(await X(()=>Object.values(S.ans.preop).length===7&&Object.values(S.ans.preop).every(v=>v===false)),'Shortcut: exactly the seven questions answered No');
  await X(()=>{S.ans.preop.c=true;refresh()});
  ok(await X(()=>!S.fast&&!S.adultOK&&!(S.today&&S.today.asa)),'Changing an answer to Yes clears the shortcut ASA I and adult assertion');
  await X(()=>{newPatient();S.pf.age='15';open('preop')});await p.click('[data-allno]');
  ok(/generic adult regimen is withheld/.test(await X(()=>planText(M('preop'),walk(M('preop'))))),'Entered age under 18 still withholds the adult analgesic plan');
  await X(()=>{newPatient();S.wt=45;open('preop')});await p.click('[data-allno]');
  ok(/generic adult regimen is withheld/.test(await X(()=>planText(M('preop'),walk(M('preop'))))),'Entered weight under 50 kg still withholds the adult analgesic plan');
  await X(()=>{newPatient();open('preop')});await p.click('.cur [data-a="a"][data-v="0"]');
  ok(await p.locator('[data-allno]').count()===0,'Shortcut only before the first answer');
  ok(await X(()=>{newPatient();return !S.fast&&!S.adultOK}),'New patient clears the shortcut state');
  await X(()=>{setPmode('colleague');newPatient();open('preop')});
  ok(await p.locator('[data-allno]').count()===1,'Colleague: shortcut offered too (v3.38.0, Steven Dec 13, 2026)');
  await p.click('[data-allno]');
  ok(await X(()=>{const m=M('preop'),t=planText(m,walk(m));return !!document.querySelector('.plan')&&/Clinician confirmed in one tap: adult 18 or older/.test(t)&&/Practice mode: Colleague/.test(t)&&!document.querySelector('.plan .b-un')}),'Colleague shortcut: one-tap plan and note line, no draft label');
  await X(()=>{newPatient();open('preop')});
  for(const [id,v] of [['a',0],['b',0],['c',0],['d',0],['d2',0],['org',0],['e',0]])await p.click(`.cur [data-a="${id}"][data-v="${v}"]`);
  ok(await p.locator('[data-cw-enable-draft]').count()===0&&await p.locator('.plan').count()===1&&await p.locator('.plan .b-un').count()===0,'Colleague: healthy screen result shown, no draft label');
  await X(()=>{newPatient();S.pf.age='40';S.ans.oac={a:false,b:false,c:false};open('oac')});
  ok(await X(()=>{const m=M('oac'),w=walk(m);return !w.out||(flowHTML(m).includes('Enable draft material')&&/SOURCE VERIFICATION INCOMPLETE/.test(planText(m,w)))}),'Colleague: gate and withheld note unchanged on a listed specialty module');
  await X(()=>{setPmode('author');newPatient();S.pf.age='40';S.ans.oac={a:false,b:false,c:false};open('oac')});
  ok(await X(()=>{const m=M('oac'),w=walk(m);return !w.out||(!flowHTML(m).includes('Enable draft material')&&flowHTML(m).includes('plan'))}),'Author: listed specialty module plan shown without the gate');
  await X(()=>{newPatient();S.pf.age='52';S.wt=80;open('preop')});await p.click('.cur [data-a="a"][data-v="0"]');
  ok(await p.locator('.fx-chip[data-ask]').count()===0&&await p.locator('#fxbody .fx-tools [data-ask]').count()===1,'Ask Claude: one button, in the drawer tools row, not a header chip (v3.38.0)');
  ok(await X(()=>{const h=document.querySelector('.fx-hd').getBoundingClientRect(),b=document.querySelector('.fx-sos').getBoundingClientRect(),c=document.querySelector('.fx-chip');return b.bottom<=h.bottom+1&&b.top>=h.top-1&&(!c||c.getBoundingClientRect().top>=b.bottom)}),'SOS stays inside the top bar and clear of the chips');
  await p.click('.fx-handle');await p.click('#fxbody [data-ask]');await p.fill('#askq','Does a drug-eluting stent 4 months ago change this?');
  const prev=await p.inputValue('#askprev');
  ok(/OMS Compass v3\.\d+\.\d+/.test(prev)&&/Pre-op clearance/.test(prev)&&/Unstable or unoptimized medical condition\? No/.test(prev)&&/Open question: High-risk cardiac/.test(prev)&&/age 52, weight 80 kg/.test(prev)&&/drug-eluting stent/.test(prev)&&/Do not recalculate doses/.test(prev),'Handoff prompt: version, module, answers, open question, age/weight, question, dose rule');
  const hrefs=await p.locator('#asksheet [data-ask-go]').evaluateAll(a=>a.map(x=>x.getAttribute('href')));
  ok(hrefs.length===2&&hrefs[0]==='https://claude.ai/new'&&hrefs[1]==='https://chatgpt.com/'&&hrefs.every(h=>!/[?#]/.test(h)),'Handoff links carry no query or clinical data');
  await p.locator('#asksheet [data-ask-go]').first().evaluate(a=>{a.addEventListener('click',e=>e.preventDefault());a.click()});
  ok(await X(()=>window.__clip)===prev,'Handoff: the previewed prompt is what gets copied');
  await p.click('[data-ask-close]');ok(await p.locator('#asksheet').isHidden(),'Handoff sheet closes');
  await X(()=>{newPatient();view('ref')});await p.locator('#vbody details.box summary').first().click();await p.locator('#vbody details.box [data-ask]').first().click();
  ok(/Reference card: /.test(await p.inputValue('#askprev')),'Ask Claude on a Ref card names the card');
  await p.click('[data-ask-close]');
  await X(()=>{newPatient();openFind('doac','Eliquis')});await p.click('.askrow [data-ask]');
  ok(/Compass disposition: /.test(await p.inputValue('#askprev'))&&!/eliquis/i.test(await p.evaluate(()=>location.href)),'Ask Claude on a finding; URL stays clean');
  await p.click('[data-ask-close]');
  await X(()=>{newPatient();view('emergency')});ok(await p.locator('[data-ask]').count()===0,'No Ask Claude on SOS');
  await p.close();await c33.close()}

 console.log('34. v3.26.0: Recent row, Staff view, SOS run mode and 911 script, Ref card dates');
 {const c34=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});
  await c34.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');if(!localStorage.getItem('oms_compass_practice_mode'))localStorage.setItem('oms_compass_practice_mode','author')}catch(e){};window.__clip='';try{navigator.clipboard.writeText=async t=>{window.__clip=t}}catch(e){}});
  /* Served over http so device storage persists across reloads, as it does on the installed app. */
  const http34=require('http'),fs34=require('fs'),root34=path.resolve(__dirname,'..'),T34={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',webmanifest:'application/manifest+json'};
  const srv34=http34.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(root34,u);if(!f.startsWith(root34)||!fs34.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T34[f.split('.').pop()]||'application/octet-stream','cache-control':'no-cache'});fs34.createReadStream(f).pipe(r)});
  await new Promise(r=>srv34.listen(0,'127.0.0.1',r));const URL34=`http://127.0.0.1:${srv34.address().port}/index.html`;
  const p=await c34.newPage();await p.route(/^https?:\/\//,localOnly);await p.goto(URL34);await p.waitForSelector('#in-q');const X=(f,a)=>p.evaluate(f,a);
  ok(await p.locator('#recents').count()===0,'No Recent row before anything is opened');
  await X(()=>{open('preop');home()});ok(await p.locator('#recents').count()===0,'Pinned modules do not repeat in Recent');
  await X(()=>{for(const id of ['dm','htn','renal','liver','preg'])open(id);home()});
  const rc=await p.locator('#recents .pin').allInnerTexts();
  ok(rc.length===4&&/Pregnancy/.test(rc[0])&&/Liver/.test(rc[1])&&!rc.some(x=>/Diabetes/.test(x)),'Recent row: last four opened, newest first');
  ok(await X(()=>document.getElementById('recents').getBoundingClientRect().height<=60&&document.querySelector('#groups .mod').getBoundingClientRect().top<760),'Recent row is one line; first module still on the first screen');
  ok(await X(()=>{const a=[...document.querySelectorAll('#groups .mod b')].map(b=>b.textContent);return a[0]==='Office sedation plan'&&!a.includes('Pre-op clearance')&&document.querySelector('#pins .pins .pin').dataset.open==='preop'&&a.indexOf('Diabetes')<a.indexOf('Hypertension')}),'Module list order unchanged; Pre-op clearance leads the pinned row, not repeated below (v3.38.0)');
  await p.reload();await p.waitForSelector('#recents');ok(await p.locator('#recents .pin').count()===4,'Recent row survives reload');
  ok(await X(()=>!/eliquis|INR|age/i.test(localStorage.getItem('oms_compass_recents'))&&JSON.parse(localStorage.getItem('oms_compass_recents')).every(x=>typeof x==='string'&&!!M(x))),'Recent list stores module ids only');
  await X(()=>{S.setOpen=true;home()});await p.click('[data-staff="1"]');
  ok(await p.locator('.staffhome .mod').count()===3&&await p.locator('#in-q').count()===0&&await p.locator('.tabs button').count()===3,'Staff view: three tools, no search, three tabs');
  await X(()=>view('calc'));ok(await p.locator('.staffhome').count()===1,'Staff: Calc blocked');
  await X(()=>view('ref'));ok(await p.locator('.staffhome').count()===1,'Staff: Ref blocked');
  await X(()=>open('preop'));ok(await p.locator('.staffhome').count()===1,'Staff: decision modules blocked');
  await X(()=>openFind('doac','Eliquis'));ok(await p.locator('.staffhome').count()===1,'Staff: findings blocked');
  await p.click('.staffhome [data-open="calltri"]');ok(await p.locator('.cur, .plan').count()>=1&&await p.locator('[data-ask]').count()===0,'Staff: call triage opens; no Ask Claude');
  ok(await X(()=>{const v=s=>{const e=document.querySelector(s);return !e||getComputedStyle(e).display==='none'};return v('.fx-tools [data-goasmt]')&&v('.fx-tools [data-atab]')}),'Staff: Assessment and Intraop buttons hidden');
  await X(()=>home());await p.click('.staffhome [data-view="handouts"]');ok(await p.locator('#vbody').count()===1&&/POST-OP|Post-op/i.test(await p.locator('#vbody').innerText()),'Staff: handouts open');
  await p.reload();await p.waitForSelector('#vbody');ok(await p.locator('.tabs button').count()===3&&await X(()=>document.body.classList.contains('staff')),'Staff view survives reload on an allowed page');
  await p.goto(URL34+'#calc');await p.reload();await p.waitForSelector('.staffhome');ok(await p.locator('.tabs button').count()===3,'Staff: launching on a blocked page lands on staff home');
  await p.click('[data-staff="0"]');ok(await p.locator('#in-q').count()===1&&await X(()=>!document.body.classList.contains('staff')),'Clinician view restores the full home');
  await X(()=>view('emergency'));
  ok(await p.locator('#sosrun [data-sr="start"]').count()===1&&await p.locator('#sosrun [data-sr="drill"]').count()===1&&await p.locator('#sosrun a[href="tel:911"]').count()===1,'SOS idle: start, drill and Call 911');
  ok(await p.locator('details.em').count()===20,'SOS: all 20 cards still listed');
  ok(await X(()=>['aspir','tachy','hypobp','fire'].every(id=>{const e=EMS.find(x=>x.id===id);return e&&e.src.every(k=>SRC[k])})),'New SOS cards (aspiration, fast rhythm, low BP, fire) are listed with real sources');
  ok(await X(()=>{const t=EMS.find(x=>x.id==='hypobp').steps().join(' '),f=EMS.find(x=>x.id==='fire').steps().join(' '),c=EMS.find(x=>x.id==='tachy').steps().join(' ');return /Must be diluted/.test(t)&&/200 mcg/.test(t)&&/50 mg/.test(t)&&/nitrous oxide/.test(f)&&/1–3 min/.test(f)&&/AED cannot deliver synchronized/.test(c)&&/150 mg IV over 10 min/.test(c)}),'Low BP card warns to dilute and caps doses; fire card covers nitrous oxide; fast-rhythm card covers AED limits and amiodarone');
  ok(await X(()=>{const m=M('arch');newPatient();S.ans.arch={a:true,az:true,b:true};const h=flowHTML(m);newPatient();S.ans.arch={a:true,az:false};const w=walk(m);newPatient();return /Atrophic maxilla: options by bone pattern/.test(h)&&/pterygoid/i.test(h)&&!w.steps.some(x=>x.id==='nAtro')&&m.look.some(g=>/^1b · Selection/.test(g[0]))&&m.look.some(g=>/^1c · Records/.test(g[0])&&g[1].some(x=>/Facial photos/.test(x)))&&HOW.arch.length===7}),'Full-arch: atrophic-maxilla step, selection and records checklists, technique notes');
  await X(()=>view('emergency'));
  await p.click('[data-sr="drill"]');
  ok(await p.locator('.sr-top.drill').count()===1&&await p.locator('#sosrun a[href^="tel:"]').count()===0,'Drill: running, no dialing link anywhere');
  await p.click('.sr-top [data-sr="911"]');await p.waitForSelector('#sr-script');
  ok(/DRILL/.test(await p.locator('#sr-script').innerText())&&/1414 Atwood Ave, Suite 340, Johnston, RI 02919/.test(await p.locator('#sr-script').innerText())&&/\(401\) 273-7802/.test(await p.locator('#sr-script').innerText()),'Drill 911: script shown with the Johnston address and call-back number');
  await p.click('[data-sr-site="bayside"]');ok(/1265 Fall River Ave, Seekonk, MA 02771/.test(await p.locator('#sr-script').innerText())&&/\(508\) 422-5007/.test(await p.locator('#sr-script').innerText()),'Bayside: address and number in the script');
  await p.click('[data-sr-site="young"]');await p.fill('#sr-addr','1 Test Street, Johnston, RI');await p.locator('#sr-addr').dispatchEvent('change');await p.click('[data-sr-log="O₂ on"]');
  ok(/1 Test Street, Johnston, RI/.test(await p.locator('#sr-script').innerText()),'Typed address is saved and shown');
  await p.fill('#sr-note','epinephrine 0.3 mg IM');await p.click('[data-sr="add"]');
  await p.locator('#em-anaph summary').click();await p.waitForFunction(()=>JSON.parse(localStorage.getItem('oms_compass_sos_run')).ev.some(e=>e[1]==='Opened card: Anaphylaxis'));
  const log1=await X(()=>JSON.parse(localStorage.getItem('oms_compass_sos_run')).ev.map(e=>e[1]));
  ok(log1[0]==='DRILL started'&&log1.includes('DRILL: 911 call simulated')&&log1.includes('O₂ on')&&log1.includes('epinephrine 0.3 mg IM')&&log1.some(x=>/^Opened card: /.test(x)),'Log: start, 911, preset, typed entry and opened card');
  const el1=await p.locator('#sr-el').innerText();await X(()=>new Promise(r=>setTimeout(r,2100)));const el2=await p.locator('#sr-el').innerText();ok(/^\d\d:\d\d$/.test(el2)&&el2>el1,'Elapsed timer runs ('+el1+' → '+el2+')');
  ok(await p.locator('#em-anaph').evaluate(d=>d.open),'Timer ticks do not close the open card');
  await X(()=>newPatient());await p.reload();await p.waitForSelector('#in-q');await X(()=>view('emergency'));
  ok(await p.locator('.sr-top').count()===1&&await X(()=>JSON.parse(localStorage.getItem('oms_compass_sos_run')).ev.length)===log1.length,'Log survives New patient and reload');
  ok(await X(()=>document.getElementById('sosrun').getBoundingClientRect().height<260),'Run panel stays compact so the cards are near the top');
  await p.click('.sr-log summary');await p.click('[data-sr="copy"]');const rec=await X(()=>window.__clip);
  ok(/Emergency event record \(DRILL\) · no patient identifiers/.test(rec)&&/epinephrine 0\.3 mg IM/.test(rec)&&/Still running when copied/.test(rec),'Copied record: header, entries and status');
  await p.click('[data-sr="end"]');ok(await X(()=>!JSON.parse(localStorage.getItem('oms_compass_sos_run')).end),'End needs a second tap');
  await p.click('[data-sr="end"]');ok(await X(()=>!!JSON.parse(localStorage.getItem('oms_compass_sos_run')).end)&&await p.locator('[data-sr="clear"]').count()===1,'Second tap ends the run; log kept');
  await p.click('[data-sr="clear"]');ok(await X(()=>!!localStorage.getItem('oms_compass_sos_run')),'Clear needs a second tap');
  await p.click('[data-sr="clear"]');ok(await X(()=>!localStorage.getItem('oms_compass_sos_run'))&&await p.locator('[data-sr="start"]').count()===1,'Second tap erases the log');
  await p.locator('#sosrun a[data-sr="911"]').evaluate(a=>{a.addEventListener('click',e=>e.preventDefault());a.click()});await p.waitForSelector('#sr-script');
  ok(await X(()=>{const r=JSON.parse(localStorage.getItem('oms_compass_sos_run'));return !r.drill&&r.ev[1][1]==='911 dialed from this phone'})&&await p.locator('.sr-top a[href="tel:911"]').count()===1,'Live Call 911 starts the timer, logs the call and keeps a dial link');
  await X(()=>{localStorage.removeItem('oms_compass_sos_run');view('ref')});
  ok(/25 of 25 cards have a last-checked date/.test(await p.locator('#refchk-sum').innerText())&&await p.locator('.refchk').count()===25,'Ref: every card shows its check status; all 25 dated (Batch 22)');
  await p.close();await c34.close();await new Promise(r=>srv34.close(r))}

 console.log('35. v3.28.0: v2 composer (author, draft) and patient journey page');
 {const c35=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});await c35.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
  const page=await c35.newPage();page.on('pageerror',e=>{fail++;fails.push('v2 composer pageerror: '+e.message)});await page.route(/^https?:\/\//,localOnly);await page.goto(FILE);await page.waitForSelector('#in-q');
  const X=(f,a)=>page.evaluate(f,a);
  await X(()=>{V2.V2_LIVE=false});/* the draft-mode behaviour below still applies to any future v2 language or content before review */
  ok(await X(()=>typeof V2==='object'&&JSON.stringify(V2L.proc.map(x=>x[0]))===JSON.stringify(V2.PROCS)&&JSON.stringify(V2L.stage.map(x=>x[0]))===JSON.stringify(V2.STAGES)),'Composer uses the v2 code lists from handouts/v2.js');
  await X(()=>{setPmode('colleague');newPatient();S.lang='en';view('handouts')});ok(await page.locator('#v2-composer').count()===0,'Colleague mode: no v2 composer while v2 is a draft');
  await X(()=>{setPmode('author');newPatient();S.lang='en';S.site='bayside';view('handouts')});
  ok(await page.locator('#v2-composer').count()===1&&await page.locator('#v2-composer [data-v2p]').count()===3&&await page.locator('#v2-composer [data-v2s]').count()===3&&await page.locator('#v2-composer [data-v2m]').count()===7,'Author mode: composer with 3 procedures, 3 stages, 7 modifier chips');
  ok(await page.locator('#v2-composer .tg').evaluateAll(bs=>bs.every(b=>{const r=b.getBoundingClientRect();return r.height>=48&&r.width>=48})),'Composer buttons are at least 48 px');
  await page.click('[data-v2p="imp"]');await page.click('[data-v2s="a"]');await page.click('[data-v2m="sin"]');await page.click('[data-v2m="sed"]');
  const x=await X(()=>({e:patientExport(),pv:v2URL(true),len:document.getElementById('v2-len')?.textContent||'',gate:!!document.getElementById('v2-gate'),qr:!!document.querySelector('#patient-export-preview svg.qr'),href:document.getElementById('v2-preview')?.getAttribute('href')}));
  ok(x.e.url==='https://gnuoyevets.github.io/oms-compass/handouts/?site=bayside#imp-en'&&x.gate&&x.qr,'Draft: QR opens the approved implant handout, with a notice');
  ok(x.href===x.pv&&/#v-imp-a-sed\.sin-en-d$/.test(x.pv),'Preview link opens the v2 draft with chips in canonical order');
  ok(/characters/.test(x.len)&&/under 150/.test(x.len),'Character count shown and under 150');
  await X(()=>{S.ans.pain={a:true};rebody()});
  ok(await X(()=>/\.nd-en-d$/.test(v2URL(true))&&!!document.getElementById('v2-nd')&&!!document.getElementById('qr-held')),'Medication precaution: preview adds nd; draft QR still withheld as today');
  await X(()=>{V2.V2_LIVE=true;setPmode('colleague');setOwnPh('401-555-0100');newPatient();S.lang='en';view('handouts')});
  ok(await page.locator('#v2-composer').count()===1,'Live: v2 composer shows in Colleague mode');
  await page.click('[data-v2p="imp"]');await page.click('[data-v2s="a"]');
  const y=await X(()=>({e:patientExport(),gate:!!document.getElementById('v2-gate'),href:document.getElementById('v2-preview')?.getAttribute('href')||''}));
  ok(/\?ph=4015550100#v-imp-a-en$/.test(y.e.url)&&!y.gate&&/#v-imp-a-en$/.test(y.href)&&y.e.hold===false,'Live: English QR and preview open the reviewed v2 page, no draft notice or -d');
  const z=await X(()=>{S.lang='es';const e=patientExport();S.lang='en';return e});
  ok(/#imp-es$/.test(z.url)&&!z.v2.live,'Live: Spanish (no v2 translation) still opens the approved implant handout');
  const w=await X(()=>{S.ans.pain={a:true};const en=patientExport();S.lang='es';const es=patientExport();S.lang='en';delete S.ans.pain;return{en,es}});
  ok(/[-.]nd-en$/.test(w.en.url)&&w.en.hold===false&&/#imp-es$/.test(w.es.url)&&w.es.hold===true&&/-d$/.test(w.es.v2.preview),'Live + medication precaution: English v2 adds nd (doses withheld in the page); Spanish keeps the approved handout with the hold, and its preview stays the draft view');
  await X(()=>{setOwnPh('')});
  await X(()=>{newPatient()});ok(await X(()=>!S.v2),'New patient clears the composer');
  const hp=await c35.newPage();hp.on('pageerror',e=>{fail++;fails.push('v2 page error: '+e.message)});await hp.route(/^https?:\/\//,localOnly);
  const HP=FILE.replace(/index\.html$/,'handouts/index.html');
  await hp.goto(HP+'?site=bayside&name=Jane#v-ext3-a-sed.ant-en-d');await hp.waitForSelector('.v2');
  ok(!/name=/.test(hp.url())&&/\?site=bayside#/.test(hp.url()),'Patient page drops an unexpected query parameter and keeps ?site=');
  ok(await hp.locator('.v2draft').count()===1&&await hp.locator('[data-v2tab]').count()===3&&/508/.test(await hp.locator('a.call').innerText()),'Draft link: banner, 3 tabs, Bayside phone');
  ok(await hp.locator('[data-v2tab]').evaluateAll(bs=>bs.every(b=>b.getBoundingClientRect().height>=48)),'Patient tabs are at least 48 px');
  await hp.click('[data-v2tab="risk"]');ok(await hp.locator('[data-pane="risk"]').isVisible()&&/Applies to your surgery/.test(await hp.locator('.applies').innerText())&&/does not replace/.test(await hp.locator('[data-pane="risk"]').innerText()),'Risks tab: applied modifier risks and education-only note');
  await hp.click('[data-v2tab="rec"]');const rec=await hp.locator('[data-pane="rec"]').innerText();
  ok(/Emergency/.test(rec)&&/911/.test(rec)&&!/Advil/.test(rec)&&/written plan/.test(rec)&&await hp.locator('.v2faq details').count()<=8,'Recovery: escalation, doses withheld for bleeding precaution, ≤ 8 FAQs');
  ok(await hp.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'v2 page: no horizontal scroll at 390 px');
  await hp.goto(HP+'#v-ext3-r-sed-zh');await hp.waitForSelector('h2');
  ok(/#ext-zh$/.test(hp.url())&&/拔牙後須知/.test(await hp.locator('h2').innerText())&&await hp.locator('.v2').count()===0,'Non-English v2 link (no v2 translation) opens the approved handout in the patient’s language while English v2 is live');
  await hp.goto(HP+'#v-ext3-r-sed-en');await hp.waitForSelector('.v2');ok(await hp.locator('.v2draft').count()===0&&await hp.locator('[data-pane="rec"]').count()===1&&/911/.test(await hp.locator('.v2').innerText()),'Live: an English v2 link opens the reviewed v2 page with no draft banner');
  await hp.goto(HP+'#v-ext3-r-jane-en');await hp.waitForSelector('.card');ok(await hp.locator('.v2').count()===0,'Malformed v2 link shows the topic list, nothing composed');
  await hp.close();await c35.close()}

 console.log('36. v3.28.1: a Home button on every screen');
 {const c36=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});await c36.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','author')}catch(e){}});
  const p=await c36.newPage();p.on('pageerror',e=>{fail++;fails.push('home audit pageerror: '+e.message)});await p.route(/^https?:\/\//,localOnly);await p.goto(FILE);await p.waitForSelector('#in-q');
  const homes=()=>p.evaluate(()=>[...document.querySelectorAll('[data-home],[data-ask-home]')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0}).length);
  const miss=[];const chk=async(n,f,a)=>{await p.evaluate(f,a);if(!(await homes()))miss.push(n)};
  for(const v of ['emergency','calc','ref','handouts','new'])await chk('view '+v,v=>view(v),v);
  for(const m of await p.evaluate(()=>MODS.filter(m=>!m.hidden).map(m=>m.id)))await chk('module '+m,m=>{newPatient();open(m)},m);
  for(const f of await p.evaluate(()=>FIND.map(f=>f.id)))await chk('finding '+f,f=>{newPatient();S.asmt=[f];openFind(f)},f);
  await chk('assessment',()=>{newPatient();S.asmt=['renal'];document.querySelector('[data-asmt]').click()});
  await chk('intraop',()=>{document.querySelector('[data-ioopen]').click()});
  ok(miss.length===0,'Every view, module, finding, Assessment and Intraop screen shows Home'+(miss.length?': missing on '+miss.join(', '):''));
  await p.evaluate(()=>{newPatient();open('extraction')});await p.click('.fx-handle');await p.click('#fxbody button[data-ask]');await p.click('[data-ask-home]');
  ok(await p.evaluate(()=>S.view==='decide'&&document.getElementById('asksheet').hidden),'Ask Claude sheet: Home closes it and goes home');
  const hp=await c36.newPage();await hp.route(/^https?:\/\//,localOnly);await hp.goto(FILE.replace(/index\.html$/,'handouts/index.html')+'#v-ext3-r-en-d');await hp.waitForSelector('.v2');
  ok(await hp.locator('.v2').evaluate(v=>{const b=document.querySelector('button.back[data-home]');return!!b&&b.getBoundingClientRect().top<v.getBoundingClientRect().top}),'v2 patient page: All topics button at the top');
  for(const h of ['#ext-en','#fao-es','#ogimp-zh']){await hp.goto(FILE.replace(/index\.html$/,'handouts/index.html')+h);await hp.waitForSelector('h2');ok(await hp.locator('button.back[data-home]').count()===1,'Patient page '+h+': All topics button')}
  await c36.close()}

 console.log('37. v3.29.0: colleague default, gate labels, on-call drawer and quick row, docked intraop bar');
 {const c37=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});await c37.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){};window.__clip='';try{navigator.clipboard.writeText=async t=>{window.__clip=t}}catch(e){}});
  const p=await c37.newPage();p.on('pageerror',e=>{fail++;fails.push('v3.29 pageerror: '+e.message)});await p.route(/^https?:\/\//,localOnly);await p.goto(FILE);await p.waitForSelector('#in-q');const X=(f,a)=>p.evaluate(f,a);
  ok(await X(()=>pmode()==='colleague'&&localStorage.getItem('oms_compass_practice_mode')!=='author'),'First start with no stored choice: Colleague mode');
  ok(await X(()=>GATE_LABEL({tone:'none',unk:[],done:false})===''&&GATE_LABEL({tone:'mod',unk:['x'],done:false})==='Verify first'&&GATE_LABEL({tone:'mod',unk:[],done:false})==='Verify first'&&GATE_LABEL({tone:'mod',unk:[],done:true})==='Address first'&&/^Proceed · .*not a clearance$/.test(GATE_LABEL({tone:'ok',unk:[],done:true}))),'Gate label: Unknown or incomplete is Verify first, never Proceed; Proceed says not a clearance');
  ok(await X(()=>{S.pf.urg='el';const a=GATE_LABEL({tone:'def',unk:[],done:true});S.pf.urg='urg';const b=GATE_LABEL({tone:'def',unk:[],done:true});delete S.pf.urg;return a==='Defer elective'&&/^Escalate/.test(b)}),'Gate label: unstable condition defers elective care and escalates urgent care');
  ok(await X(()=>{newPatient();const h=gateHTML('extraction');return!/gdec/.test(h)}),'Gate not run: no decision label');
  ok(await X(()=>{const g=gateModel;gateModel=()=>({tone:'def',t:'STOP · defer elective surgery',hits:[['def','Uncontrolled hypertension']],unk:[],done:true});const h=gateHTML('extraction');gateModel=g;return/Defer elective/.test(h)&&/Defer because:<\/b> Uncontrolled hypertension/.test(h)}),'Defer card names the defer criteria');
  await X(()=>{setOnCall(false);newPatient();home()});ok(await p.locator('#ocq').count()===0,'Outpatient: no on-call quick row');
  await X(()=>{setOnCall(true);home()});ok(await p.locator('#ocq [data-open]').count()===4&&await p.locator('#ocq [data-view="emergency"]').count()===1&&await p.locator('#ocq [data-soap]').count()===1,'On-call: quick row with trauma, fracture, infection, bleeding, SOS and SOAP note');
  ok(await X(()=>localStorage.getItem('omsCompassOnCall')==='1'),'On-call switch remembered on the device');
  await p.click('#ocq [data-soap]');ok(/SOAP note/.test(await X(()=>window.__clip)),'Quick row copies the SOAP note');
  await X(()=>open('extraction'));await p.click('[data-drawer]');
  ok(await p.locator('#sec-outpt').count()===0&&await X(()=>{const t=document.createElement('div'),ks=OC_RED.filter(k=>M(k).red),els=[...document.querySelectorAll('#sec-oncall details > .inner > .red')];return ks.length===2&&els.length===ks.length&&els.every((d,i)=>{t.innerHTML=M(ks[i]).red;return d.innerHTML===t.innerHTML})})&&await p.locator('#sec-oncall .fx-qr [data-open="mandfx"]').count()===1,'On-call drawer: trauma and infection red flags reused verbatim; Mandible fracture (no red-flag text) linked');
  await X(()=>{S.drOpen=false;setOnCall(false);open('extraction')});await p.click('[data-drawer]');
  ok(await p.locator('#sec-outpt [data-view="calc"]').count()===1&&await p.locator('#sec-oncall').count()===0,'Outpatient drawer: chairside quick reference instead');
  await X(()=>{S.drOpen=false;newPatient();view('calc')});ok(!(await p.locator('#iodock').isVisible().catch(()=>false)),'No dock before any checklist item is set');
  await X(()=>{S.pf.proc='none';S.atab='io';asmtView()});ok(await X(()=>['exroot','grcl','imppos'].every(k=>!!ioFold(k))),'No-bleeding procedure: extraction, graft and implant steps fold away');
  await X(()=>{S.pf.proc='high';document.getElementById('iobody').innerHTML=ioHTML()});ok(await X(()=>['exroot','grcl','imppos'].every(k=>!ioFold(k)))&&/author’s draft/.test(await p.locator('#iobody').innerText()),'Surgical procedure: draft extraction, graft and implant steps shown');
  await p.click('[data-io="id"]');await X(()=>view('ref'));ok(await p.locator('#iodock').isVisible()&&/Time-out 1\/7/.test(await p.locator('#iodock').innerText()),'Dock stays on other screens once a step is set');
  await X(()=>open('extraction'));const db=await p.locator('#iodock').boundingBox(),hb=await p.locator('.fx-handle').boundingBox();
  ok(await p.locator('#iodock').isVisible()&&db.y+db.height<=hb.y+1&&db.height>=48,'Dock in a module sits above the drawer handle, ≥ 48 px');
  await p.click('[data-iodock]');ok(await X(()=>S.view==='asmt'&&S.atab==='io')&&!(await p.locator('#iodock').isVisible()),'Tapping the dock opens the checklist; dock hides there');
  await X(()=>view('calc'));await p.click('[data-iodreset]');ok(await X(()=>Object.keys(S.io).length===1),'Next patient needs a second tap');
  await p.click('[data-iodreset]');ok(await X(()=>Object.keys(S.io).length===0)&&!(await p.locator('#iodock').isVisible()),'Second tap resets the checklist and removes the dock');
  ok(await X(()=>{newPatient();S.pf.proc='high';S.io={};ioSet('id','done');view('calc');const before=/Time-out 1\//.test(document.getElementById('iodock').textContent);S.pf.proc='low';updBar();return before&&!S.io.id&&document.getElementById('iodock').hidden}),'Dock re-syncs: a step reset by a context change is no longer counted');
  await X(()=>{S.io={id:'done'};updBar();newPatient()});ok(!(await p.locator('#iodock').isVisible()),'New patient also clears the dock');
  ok(await X(()=>{const k=Object.keys(localStorage);return!k.some(x=>/io|asmt|ans/i.test(x)&&!/oncall|contrast|practice/i.test(x))}),'Checklist and answers are not written to device storage');
  await c37.close()}

 console.log('38. v3.29.3: SOS fits a phone (no sideways scroll, 44 px emergency buttons)');
 for(const w of [320,390]){const c38=await browser.newContext({viewport:{width:w,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});await c38.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
  const p=await c38.newPage();p.on('pageerror',e=>{fail++;fails.push('v3.29.3 pageerror: '+e.message)});await p.route(/^https?:\/\//,localOnly);await p.goto(FILE);await p.waitForSelector('#in-q');
  for(const wt of ['','50','120']){await p.evaluate(()=>view('emergency'));if(wt){await p.locator('input[data-wt]:visible').first().fill(wt)}
   await p.evaluate(()=>document.querySelectorAll('#view details, details').forEach(d=>d.open=true));await p.waitForTimeout(30);
   ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),'SOS at '+w+' px'+(wt?' with '+wt+' kg':'')+': every card open, no sideways scroll')}
  ok(await p.evaluate(()=>{view('emergency');const b=[...document.querySelectorAll('.jump .tg')].filter(e=>e.getBoundingClientRect().height);return b.length>=10&&b.every(e=>e.getBoundingClientRect().height>=44)}),'SOS at '+w+' px: emergency buttons at least 44 px tall');
  await c38.close()}
 {const hit=[];for(const w of [320,330,340,350,360,375,390,414,430]){const c=await browser.newContext({viewport:{width:w,height:700},isMobile:true,hasTouch:true,deviceScaleFactor:1});await c.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','author');localStorage.setItem('omsCompassOnCall','1')}catch(e){}});
  const p=await c.newPage();await p.route(/^https?:\/\//,localOnly);await p.goto(FILE);await p.waitForSelector('#in-q');
  for(const v of ['home','calc','ref','emergency','handouts','new']){await p.evaluate(v=>v==='home'?home():view(v),v);const o=await p.evaluate(()=>{const h=document.querySelector('.top h1'),s=document.querySelector('.top .small');if(!h||!s)return 0;const r=document.createRange();r.selectNodeContents(h);const cs=getComputedStyle(h),clip=cs.overflow==='hidden'||cs.overflowX==='hidden';const right=clip?Math.min(r.getBoundingClientRect().right,h.getBoundingClientRect().right):r.getBoundingClientRect().right;return right-s.getBoundingClientRect().left});if(o>0)hit.push(w+' '+v)}
  await c.close()}
  ok(hit.length===0,'Header: OMS Compass title never runs into About · version (320–430 px)'+(hit.length?': '+hit.join(', '):''))}

 console.log('39. v3.31.0: readiness · drill logbook and crash-cart check');
 {const c39=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});await c39.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','author')}catch(e){};window.__clip='';try{navigator.clipboard.writeText=async t=>{window.__clip=t}}catch(e){}});
  const p=await c39.newPage();p.on('pageerror',e=>{fail++;fails.push('v3.31 pageerror: '+e.message)});await p.route(/^https?:\/\//,localOnly);await p.goto(await persistURL());await p.waitForSelector('#in-q');const X=(f,a)=>p.evaluate(f,a);
  await X(()=>view('emergency'));
  ok(await p.locator('details#ready').count()===1&&!(await X(()=>document.getElementById('ready').open))&&await X(()=>{const r=document.getElementById('ready'),c=[...document.querySelectorAll('details.em')].pop();return !!(c.compareDocumentPosition(r)&Node.DOCUMENT_POSITION_FOLLOWING)}),'Readiness panel is closed and sits below every SOS card');
  ok(/No drills logged/.test(await p.locator('#rd-sum').innerText())&&await X(()=>!localStorage.getItem('oms_compass_drill_log')&&!localStorage.getItem('oms_compass_cart')),'Nothing stored before use');
  await p.click('[data-sr="start"]');await X(()=>{document.querySelector('.sr-log').open=true});await p.click('[data-sr="end"]');await p.click('[data-sr="end"]');
  ok(await X(()=>!localStorage.getItem('oms_compass_drill_log')),'A real (non-drill) run is not added to the drill logbook');
  await p.click('[data-sr="clear"]');await p.click('[data-sr="clear"]');
  await p.click('[data-sr="drill"]');await p.click('.sr-top [data-sr="911"]');await p.waitForSelector('#sr-script');await p.locator('#em-anaph summary').click();await p.waitForFunction(()=>JSON.parse(localStorage.getItem('oms_compass_sos_run')).ev.some(e=>e[1]==='Opened card: Anaphylaxis'));
  await p.fill('#sr-note','typed-entry-xyz');await p.click('[data-sr="add"]');await X(()=>sosLog('Opened card: typed-card-xyz'));
  await X(()=>{document.querySelector('.sr-log').open=true});await p.click('[data-sr="end"]');await p.click('[data-sr="end"]');
  ok(await X(()=>{const a=JSON.parse(localStorage.getItem('oms_compass_drill_log'));return a.length===1&&a[0].end>a[0].t0&&typeof a[0].t911==='number'&&a[0].c.includes('Anaphylaxis')}),'Ending a drill saves it to the logbook');
  ok(await X(()=>!/typed-entry-xyz/.test(localStorage.getItem('oms_compass_drill_log'))&&!('ev' in JSON.parse(localStorage.getItem('oms_compass_drill_log'))[0])),'Drill logbook keeps metadata only, never typed log text');
  await p.click('#ready summary');
  ok(/Last drill \d{4}-\d\d-\d\d · 1 of 4 in 12 months \(AAOMS minimum\)/.test(await p.locator('#rd-sum').innerText())&&/911 at \+\d\d:\d\d/.test(await p.locator('#rd-drills').innerText())&&/Anaphylaxis/.test(await p.locator('#rd-drills').innerText()),'Logbook shows date, 911 time and cards opened');
  await X(()=>srRender());ok(await X(()=>JSON.parse(localStorage.getItem('oms_compass_drill_log')).length)===1,'Re-rendering does not save the same drill twice');
  await p.click('[data-sr="clear"]');await p.click('[data-sr="clear"]');ok(await X(()=>JSON.parse(localStorage.getItem('oms_compass_drill_log')).length)===1,'Clearing the run keeps the logbook');
  const ym=o=>X(o=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()+o);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')},o);
  for(const[n,o]of[['Item A',-1],['Item B',0],['Item C',1],['Item D',6]]){await p.fill('#rd-name',n);await p.fill('#rd-exp',await ym(o));await p.click('[data-rd="cadd"]')}
  await p.fill('#rd-name','Item E');await p.press('#rd-name','Enter');
  const ct=await p.locator('#rd-cart').innerText();
  ok(/Item A[\s\S]*Expired/.test(ct)&&/Item B\s*Expires this month/.test(ct)&&/Item C\s*Expires next month/.test(ct)&&/Item D\s*Expires \d{4}-\d\d/.test(ct)&&/Item E\s*No expiry entered/.test(ct),'Cart: expired, this month, next month, later and no-date statuses');
  ok(/Cart: 1 expired, 3 to check/.test(await p.locator('#rd-sum').innerText()),'Summary counts expired and due items');
  await p.click('[data-rd="cdel"][data-i="0"]');ok(await X(()=>cart().items.length)===5,'Remove needs a second tap');
  await p.click('[data-rd="cdel"][data-i="0"]');ok(await X(()=>cart().items.length)===4,'Second tap removes the item');
  await p.click('[data-rd="ccheck"]');ok(/Last checked \d{4}-\d\d-\d\d \d\d:\d\d · 1 check logged/.test(await p.locator('#rd-checks').innerText()),'Cart check is logged with date and time');
  await p.click('[data-rd="copy"]');const rt=await X(()=>window.__clip);
  ok(/Readiness record/.test(rt)&&/no patient identifiers/.test(rt)&&/DRILL LOGBOOK/.test(rt)&&/Item B · Expires this month/.test(rt)&&/CART CHECKS\n\d{4}-/.test(rt),'Copy gives the drill log, cart and checks as text');
  await X(()=>{window.print=()=>{window.__printed=document.body.classList.contains('rd-printing')&&document.getElementById('rd-print').innerHTML}});await p.click('[data-rd="print"]');
  ok(await X(()=>/Debrief \/ initials/.test(window.__printed||'')&&/Item C/.test(window.__printed)),'Print builds the binder record (drill table with debrief column, cart list)');
  await p.emulateMedia({media:'print'});await X(()=>document.body.classList.add('rd-printing'));
  ok(await X(()=>getComputedStyle(document.getElementById('rd-print')).display!=='none'&&getComputedStyle(document.getElementById('app')||document.querySelector('.tabs')).display==='none'),'Printing shows only the readiness record');
  await X(()=>document.body.classList.remove('rd-printing'));await p.emulateMedia({media:'screen'});
  await X(()=>newPatient());await p.reload();await p.waitForSelector('#in-q');await X(()=>view('emergency'));
  ok(await X(()=>drills().length===1&&cart().items.length===4&&cart().checks.length===1),'Logbook and cart survive New patient and reload');
  ok(await X(()=>Object.keys(localStorage).every(k=>['omsCompassAck','oms_compass_practice_mode','oms_compass_drill_log','oms_compass_cart','oms_compass_recents'].includes(k))&&sessionStorage.length===0),'Storage holds only settings, the drill log and the cart list');
  await X(()=>{LS.set('oms_compass_staff','1');document.body.classList.add('staff');view('emergency')});ok(await p.locator('details#ready').count()===1,'Staff view: readiness panel available in SOS');
  await X(()=>{LS.set('oms_compass_staff',null);document.body.classList.remove('staff');view('emergency');document.getElementById('ready').open=true});
  await p.click('[data-rd="dclear"]');ok(await X(()=>drills().length)===1,'Clear drill log needs a second tap');
  await p.click('[data-rd="dclear"]');ok(await X(()=>!localStorage.getItem('oms_compass_drill_log')),'Second tap erases the drill log');
  await p.click('[data-rd="cclear"]');await p.click('[data-rd="cclear"]');ok(await X(()=>!localStorage.getItem('oms_compass_cart')),'Clear cart list erases it after two taps');
  await c39.close()}
 {const c=await browser.newContext({viewport:{width:320,height:700},isMobile:true,hasTouch:true,deviceScaleFactor:1});await c.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_cart',JSON.stringify({items:[{n:'A very long cart item name that might wrap on a small phone screen',x:'2020-01'}],checks:[Date.now()]}));localStorage.setItem('oms_compass_drill_log',JSON.stringify([{t0:Date.now()-6e5,end:Date.now(),n:3,t911:6e4,c:['Local anesthetic systemic toxicity (LAST)']}]))}catch(e){}});
  const p=await c.newPage();await p.route(/^https?:\/\//,localOnly);await p.goto(FILE);await p.waitForSelector('#in-q');await p.evaluate(()=>{view('emergency');document.getElementById('ready').open=true});await p.waitForTimeout(30);
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),'Readiness at 320 px: no sideways scroll');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#ready button, #ready input')].every(e=>e.getBoundingClientRect().height>=44)),'Readiness at 320 px: buttons and inputs at least 44 px tall');
  await c.close()}

 console.log('40. v3.32.0: back to the previous screen (button, swipe, system back)');
 {const c40=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});await c40.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
  const p=await c40.newPage();p.on('pageerror',e=>{fail++;fails.push('v3.32 pageerror: '+e.message)});await p.route(/^https?:\/\//,localOnly);await p.goto(FILE);await p.waitForSelector('#in-q');const X=(f,a)=>p.evaluate(f,a);
  ok(await p.locator('[data-navback]').count()===0,'Home: no back button (Home is the root)');
  await p.click('.tabs [data-view="emergency"]');ok(await p.locator('.top [data-navback]').count()===1,'SOS from Home: ‹ shown next to ⌂');
  await p.click('.tabs [data-view="calc"]');await p.click('[data-navback]');ok(await X(()=>S.view==='emergency'),'‹ on Calc returns to SOS');
  await p.click('[data-navback]');ok(await X(()=>S.view==='decide')&&await p.locator('[data-navback]').count()===0,'‹ on SOS returns Home; no ‹ there');
  await X(()=>{asmtView()});ok(await p.locator('.bar [data-navback]').count()===1,'Assessment shows ‹');
  await X(()=>open('preop'));await p.click('.fx-hd [data-back]');ok(await X(()=>S.view==='asmt'),'Decision ‹ with no answers returns to the screen it came from (Assessment)');
  await X(()=>history.back());await p.waitForFunction(()=>S.view==='decide');ok(await X(()=>!NAV.armed&&NAV.st.length===0),'System back from Assessment goes Home; no leftover history entry');
  await p.click('.tabs [data-view="ref"]');ok(await X(()=>NAV.armed&&history.state&&history.state.cs===1),'Leaving Home adds one history entry');
  const sw=(x0,x1,sel)=>X(([x0,x1,sel])=>{const el=document.querySelector(sel),mk=x=>new Touch({identifier:1,target:el,clientX:x,clientY:300});
   el.dispatchEvent(new TouchEvent('touchstart',{touches:[mk(x0)],changedTouches:[mk(x0)],bubbles:true}));el.dispatchEvent(new TouchEvent('touchend',{touches:[],changedTouches:[mk(x1)],bubbles:true}))},[x0,x1,sel]);
  await sw(220,60,'#vbody');ok(await X(()=>S.view==='ref'),'Swipe left on Ref does nothing');
  await sw(60,220,'#vbody');ok(await X(()=>S.view==='decide'),'Swipe right on Ref returns to the previous screen');
  await p.click('.tabs [data-view="calc"]');await p.click('.tabs [data-view="emergency"]');await p.click('.tabs [data-view="calc"]');
  ok(await X(()=>JSON.stringify(NAV.st)==='["h","v:emergency"]'),'Revisiting a screen does not grow a loop in the back trail');
  await X(()=>open('preop'));await p.click('.cur [data-a="a"][data-v="0"]');await X(()=>history.back());await p.waitForFunction(()=>S.ans.preop.a===undefined);
  ok(await X(()=>S.view==='mod'&&location.hash==='#preop'&&NAV.armed),'System back inside a module re-arms with the module URL, not the previous tab');
  await X(()=>home());
  ok(await X(()=>Object.keys(localStorage).every(k=>['omsCompassAck','oms_compass_practice_mode','oms_compass_recents'].includes(k))&&sessionStorage.length===0&&!/[?]/.test(location.href)),'Back trail is memory-only (no storage, no query string)');
  console.log('41. v3.32.0: plan-step resources (how, sources, related; collapsed by default)');
  await X(()=>{newPatient();open('extraction')});
  for(let i=0;i<14;i++){const n=await p.locator('.cur .fx-b').count();if(!n)break;await p.click('.cur .fx-b')}
  const sx=await X(()=>{const d=[...document.querySelectorAll('.plan details.sx')];return{n:d.length,closed:d.every(x=>!x.open),src:d.some(x=>/Sources/.test(x.textContent)&&x.querySelector('a[target="_blank"][rel="noopener"]'))}});
  ok(sx.n>=1&&sx.closed&&sx.src,`Plan steps carry a collapsed How & sources expander with source links (${JSON.stringify(sx)})`);
  ok(await X(()=>{const w=walk(M(S.mod)),t=planText(M(S.mod),w);return !/How & sources|Related ·/.test(t)}),'Copied note does not include the expanders');
  ok(await X(()=>{const h=document.querySelector('.plan').innerHTML;return /Consent · discuss</.test(h)&&!/Consent · discuss · DRAFT/.test(h)&&/practice consent forms/.test(h)}),'Colleague default: approved consent talking list shows without the draft label, current forms named');
  ok(await X(()=>{const pm=S.pmOv,dm=S.draftMode;let g,d;try{S.pmOv='colleague';S.draftMode=false;CONSENT_OK.delete('extraction');g=consentHTML('extraction');S.draftMode=true;d=consentHTML('extraction')}finally{S.pmOv=pm;S.draftMode=dm;CONSENT_OK.add('extraction')}return g===''&&/Consent · discuss · DRAFT \[verify\]/.test(d)}),'An unapproved consent list stays draft-gated in Colleague mode');
  await X(()=>{S.draftMode=true;refresh()});
  ok(await X(()=>{const h=document.querySelector('.plan').innerHTML;return /Consent · discuss/.test(h)&&/Dry socket/.test(h)&&/OMSNIC format/.test(h)&&/Extraction is irreversible/.test(h)}),'Draft mode: consent talking list (paraphrased, source named) in the expander');
  ok(await X(()=>{const t=planText(M(S.mod),walk(M(S.mod)));return !/Consent · discuss|Dry socket: slow healing/.test(t)}),'Consent list is not in the copied note');
  ok(await X(()=>Object.keys(CONSENT).every(k=>M(k))&&!Object.keys(localStorage).some(k=>/consent/i.test(k))),'Consent lists map to real modules; nothing stored');
  ok(await X(()=>Object.entries(HOW).every(([k,v])=>M(k)&&v.every(([x,s])=>SRC[s]&&!/\d\s?(mg|mcg|mL|units?)\b/i.test(x)))),'How lists: real modules, every point sourced, no doses');
  await X(()=>{open('infection')});ok(await X(()=>{const pm=S.pmOv,dm=S.draftMode;let h,g,d;try{S.pmOv='colleague';S.draftMode=false;h=howHTML('infection');HOW_OK.delete('infection');g=howHTML('infection');S.draftMode=true;d=howHTML('infection')}finally{S.pmOv=pm;S.draftMode=dm;HOW_OK.add('infection')}return /How · technique<\/h5>/.test(h)&&!/DRAFT/.test(h)&&/MSD Manual|Powers/.test(h)&&g===''&&/How · technique · DRAFT \[verify\]/.test(d)}),'Approved How lists render without the draft label; an unapproved list stays gated in Colleague mode');
  await X(()=>{S.draftMode=false});
  ok(await X(()=>{let bad=[];MODS.filter(m=>!m.hidden).forEach(m=>Object.values(m.nodes||{}).forEach(n=>{if(n.out||n.note){const h=stepX(m.id,[n.src,n.src2],{how:!!n.out,go:[n.go,n.go2]});if(h&&!/<details class="sx">/.test(h))bad.push(m.id)}}));return bad.length===0}),'Every outcome and note renders a valid expander or none');
  await c40.close()}
 console.log('42. v3.33.0: yearly SOS protocol review sign-off');
 {const c42=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});await c42.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','author')}catch(e){};window.__clip='';try{navigator.clipboard.writeText=async t=>{window.__clip=t}}catch(e){}});
  const p=await c42.newPage();p.on('pageerror',e=>{fail++;fails.push('v3.33 pageerror: '+e.message)});await p.route(/^https?:\/\//,localOnly);await p.goto(await persistURL());await p.waitForSelector('#in-q');const X=(f,a)=>p.evaluate(f,a);
  await X(()=>view('emergency'));
  ok(await X(()=>document.querySelectorAll('details.em .rv-foot').length===EMS.length&&[...document.querySelectorAll('.rv-foot')].every(f=>/Office review not recorded/.test(f.textContent))),'Every SOS card has a quiet review footer (not recorded yet)');
  ok(await X(()=>{const d=document.getElementById('em-anaph'),f=d.querySelector('.rv-foot'),o=d.querySelector('ol');return !!(o.compareDocumentPosition(f)&Node.DOCUMENT_POSITION_FOLLOWING)}),'Review footer sits below the card steps');
  ok(/Protocol review: 0 of 20 current/.test(await p.locator('#rd-sum').innerText())&&await X(()=>!localStorage.getItem('oms_compass_sos_review')),'Summary shows review status; nothing stored before use');
  await p.click('#ready summary');
  await p.click('[data-rv="one"][data-id="anaph"]');ok(await X(()=>!localStorage.getItem('oms_compass_sos_review'))&&/reviewer name or role first/.test(await p.locator('#rv-msg').innerText()),'Recording a review needs a reviewer');
  await p.fill('#rv-by','Office surgeon');await p.click('[data-rv="one"][data-id="anaph"]');
  ok(await X(()=>{const v=JSON.parse(localStorage.getItem('oms_compass_sos_review'));return v.by==='Office surgeon'&&v.r.anaph.by==='Office surgeon'&&typeof v.r.anaph.d==='number'&&Object.keys(v.r).length===1}),'Reviewed today stores the date and reviewer for that card only');
  ok(await X(()=>/Protocol reviewed \d{4}-\d\d-\d\d by Office surgeon · next due \d{4}-\d\d-\d\d/.test(document.getElementById('rvf-anaph').textContent)),'Card footer updates at once');
  await X(()=>{const v=rvData(),y=new Date();y.setFullYear(y.getFullYear()-1);y.setDate(y.getDate()-1);v.r.arrest={d:y.getTime(),by:'Dr. A',h:rvHash(EMS[0])};const s=new Date();s.setFullYear(s.getFullYear()-1);s.setDate(s.getDate()+10);v.r.last={d:s.getTime(),by:'Dr. B',h:rvHash(EMS.find(e=>e.id==='last'))};rvSave(v);view('emergency')});
  ok(await X(()=>document.getElementById('rvf-arrest').classList.contains('x')&&/Review overdue since/.test(document.getElementById('rvf-arrest').textContent)&&document.getElementById('rvf-last').classList.contains('w')&&/Review due/.test(document.getElementById('rvf-last').textContent)),'After 12 months the review is overdue; in the last 30 days it is due soon');
  ok(/Protocol review: 1 of 20 current, 1 overdue, 1 due soon/.test(await p.locator('#rd-sum').innerText()),'Summary counts current, overdue and due-soon reviews');
  ok(await X(()=>rvSt({d:Date.now()-364*864e5,by:'x'})[0]!=='x'&&rvSt({d:Date.now()-367*864e5,by:'x'})[0]==='x'),'Overdue boundary is 12 months');
  await X(()=>{document.getElementById('ready').open=true});
  ok(await p.locator('[data-rv="all"]').count()===0&&!/Mark all/.test(await p.locator('#ready').innerText()),'No review-all shortcut (Steven, Dec 10, 2026)');
  for(const id of await X(()=>EMS.map(e=>e.id)))await p.click(`[data-rv="one"][data-id="${id}"]`);
  ok(await X(()=>Object.keys(rvData().r).length===EMS.length&&EMS.every(e=>rvSt(rvData().r[e.id],0,e)[0]==='ok')),'Reviewing each card records every card as current');
  ok(await X(()=>{const e=EMS.find(x=>x.id==='anaph'),h=rvHash(e),ps=rvHash(EMS.find(x=>x.id==='arrest')),w0=rvHash(e);S.wt=70;const w1=rvHash(e);delete S.wt;return h===w0&&w0===w1&&h!==ps&&/^[0-9a-z]+$/.test(h)}),'Card fingerprint is stable, per card, and independent of patient weight');
  ok(await X(()=>{const e=EMS.find(x=>x.id==='arrest'),h=rvHash(e),o=DR;DR=(...a)=>'<span class="dose">changed</span>';const h2=rvHash(e);DR=o;return h2!==h&&rvHash(e)===h}),'A change to a shared dose helper also resets the review');
  ok(await X(()=>{const e=EMS.find(x=>x.id==='hypo'),o=e.steps;e.steps=()=>['changed protocol text'];const a=rvSt(rvData().r.hypo,0,e)[0];e.steps=o;return a==='chg'&&rvSt(rvData().r.hypo,0,e)[0]==='ok'}),'Changing a card\'s protocol text resets its review');
  await X(()=>{const v=rvData();v.r.seizure.h='oldfingerprint';rvSave(v);view('emergency')});
  ok(await X(()=>document.getElementById('rvf-seizure').classList.contains('w')&&/Card updated since the review on \d{4}-\d\d-\d\d by Office surgeon · review again/.test(document.getElementById('rvf-seizure').textContent)),'A card updated since its review shows Card updated · review again');
  ok(/Protocol review: 19 of 20 current, 1 updated since review/.test(await p.locator('#rd-sum').innerText()),'Summary counts cards updated since review');
  await X(()=>{document.getElementById('ready').open=true});await p.click('[data-rv="one"][data-id="seizure"]');ok(await X(()=>rvSt(rvData().r.seizure,0,EMS.find(e=>e.id==='seizure'))[0]==='ok'),'Reviewing again clears the updated flag');
  await p.click('[data-rv="clear"]');await X(()=>{view('decide');view('emergency');document.getElementById('ready').open=true});ok(/Clear reviews/.test(await p.locator('[data-rv="clear"]').innerText())&&await X(()=>!!localStorage.getItem('oms_compass_sos_review')),'Leaving SOS cancels a pending Clear');
  ok(/Protocol review: all 20 current/.test(await p.locator('#rd-sum').innerText()),'Summary shows all current');
  await p.click('[data-rd="copy"]');const rt=await X(()=>window.__clip);
  ok(/SOS PROTOCOL REVIEW/.test(rt)&&/Anaphylaxis · reviewed \d{4}-\d\d-\d\d by Office surgeon · due \d{4}-/.test(rt),'Copy includes the review list');
  await X(()=>{window.print=()=>{window.__printed=document.getElementById('rd-print').innerHTML}});await p.click('[data-rd="print"]');
  ok(await X(()=>/SOS protocol review/.test(window.__printed||'')&&/Signature/.test(window.__printed)),'Print includes the review table with a signature column');
  await X(()=>newPatient());await p.reload();await p.waitForSelector('#in-q');await X(()=>view('emergency'));
  ok(await X(()=>Object.keys(rvData().r).length===EMS.length),'Reviews survive New patient and reload');
  ok(await X(()=>Object.keys(localStorage).every(k=>['omsCompassAck','oms_compass_practice_mode','oms_compass_sos_review','oms_compass_recents'].includes(k))&&sessionStorage.length===0),'Storage holds only settings and the review dates');
  await X(()=>{LS.set(RV_KEY,JSON.stringify({by:'<img src=x onerror=window.__xss=1>',r:{anaph:{d:Date.now(),by:'<b>x</b>'},bogus:{d:1,by:'y'}}}));view('emergency');document.getElementById('ready').open=true});
  ok(await X(()=>!window.__xss&&!document.querySelector('#rvf-anaph b')&&!('bogus' in rvData().r)),'Reviewer text is escaped; unknown card ids are ignored');
  await p.click('[data-rv="clear"]');ok(await X(()=>!!localStorage.getItem('oms_compass_sos_review')),'Clear reviews needs a second tap');
  await p.click('[data-rv="clear"]');ok(await X(()=>!localStorage.getItem('oms_compass_sos_review'))&&await X(()=>/Office review not recorded/.test(document.getElementById('rvf-anaph').textContent)),'Second tap erases reviews and footers reset');
  await c42.close()}

 console.log('43. v3.34.0: clinical review queue');
 {const c43=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});await c43.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','colleague')}catch(e){};window.__clip='';try{navigator.clipboard.writeText=async t=>{window.__clip=t}}catch(e){}});
  const p=await c43.newPage();p.on('pageerror',e=>{fail++;fails.push('v3.34 pageerror: '+e.message)});await p.route(/^https?:\/\//,localOnly);await p.goto(await persistURL());await p.waitForSelector('#in-q');const X=(f,a)=>p.evaluate(f,a);
  ok(await p.locator('#rq-open').count()===0||!(await p.locator('#rq-open').isVisible()),'Review queue is not on the Home fast path (inside collapsed Settings)');
  ok(await X(()=>RQ_CACHE===null),'Home does not scan content for the queue at launch');
  await openSet(p);await p.waitForFunction(()=>/Clinical review queue · \d+ to review/.test(document.getElementById('rq-open').textContent),null,{timeout:3000}).catch(()=>{});ok(/Clinical review queue · \d+ to review/.test(await p.locator('#rq-open').innerText()),'Settings shows the review queue with an open count once opened');
  const before=await X(()=>{S.draftMode=false;return JSON.stringify([flowHTML(M('lac')),FIND.map(f=>{newPatient();return JSON.stringify(fPlan(f))}),refHTML(),howHTML('graft'),consentHTML('extraction')]).replace(/\bau\d+\b/g,"au")});
  await p.click('#rq-open');await p.waitForSelector('#rq');
  ok(await X(()=>location.hash==='#review'&&[...document.querySelectorAll('details.rq-area')].every(d=>!d.open)),'Queue opens with areas collapsed');
  const n=await X(()=>rqAll().length);ok(n===0,'Review queue is empty after batch 8 ('+n+' items)');
  ok(await X(()=>new Set(rqAll().map(i=>i.id)).size===rqAll().length&&rqAll().every(i=>i.area&&i.where&&i.text&&i.why&&Array.isArray(i.src))),'Every item has a unique id, place, text, reason and source list');
  ok(await X(()=>!rqAll().some(i=>i.area==='Consent · discuss drafts')&&[...CONSENT_OK].length===Object.keys(CONSENT).length+1&&!rqAll().some(i=>i.area==='How · technique drafts')&&[...HOW_OK].length===Object.keys(HOW).length&&!rqAll().some(i=>i.area==='Specialty modules (draft gate)')&&CW_DRAFT_MODULES.size===0&&!rqAll().some(i=>i.why==='Tagged [verify]')),'No draft-gated modules remain (batch 8); all How (batch 6) and Consent (batch 7) lists approved; no [verify] tags remain (signed off Dec 13, 2026)');
  // The queue is empty after batch 8; re-gate three modules in this test page only so the queue controls have items to act on.
  await X(()=>{['salivary','mandfx','jawom'].forEach(id=>CW_DRAFT_MODULES.add(id));RQ_CACHE=null;S.rqF='open';rqRender()});const n2=await X(()=>rqAll().length);
  ok(n2>=3&&await X(()=>document.querySelectorAll('details.rq-area').length>=1&&[...document.querySelectorAll('details.rq-area')].every(d=>!d.open)&&rqAll().every(i=>i.id&&i.area&&i.where&&i.why)&&new Set(rqAll().map(i=>i.id)).size===rqAll().length),'Re-gated test queue renders collapsed areas with well-formed, unique items ('+n2+')');
  await X(()=>{document.querySelector('details.rq-area').open=true});const first=await X(()=>document.querySelector('.rq-item [data-rq="ok"]').getAttribute('data-id'));
  await p.click(`[data-rq="ok"][data-id="${first}"]`);ok(/Type the reviewer name or role first/.test(await p.locator('#rq-msg').innerText())&&await X(()=>!localStorage.getItem('oms_compass_content_review')),'Approve needs a reviewer name or role');
  await p.fill('#rq-by','Dr. Test');await p.click(`[data-rq="ok"][data-id="${first}"]`);
  ok(await X(id=>rqData().r[id]&&rqData().r[id].s==='ok'&&rqData().r[id].by==='Dr. Test',first),'Approve as written is recorded with date and reviewer');
  ok(await X(id=>!document.querySelector(`[data-rq="ok"][data-id="${id}"]`),first),'Approved item leaves the To review list');
  await p.click('[data-rq-f="ok"]');ok(await p.locator('.rq-item').count()===0||await X(()=>{document.querySelectorAll('details.rq-area').forEach(d=>d.open=true);return document.querySelectorAll('.rq-item').length===1}),'Approved filter shows the approved item');
  await p.click('[data-rq-f="open"]');await X(()=>{document.querySelector('details.rq-area').open=true});
  const second=await X(()=>document.querySelector('.rq-item [data-rq="edit"]').getAttribute('data-id'));
  await p.click(`[data-rq="edit"][data-id="${second}"]`);await p.click(`[data-rq="save"][data-id="${second}"]`);ok(/Say what should change/.test(await p.locator('#rq-msg').innerText()),'An edit request needs a note');
  await p.fill('#rq-note','Cite the primary source <b>x</b>');await p.click(`[data-rq="save"][data-id="${second}"]`);
  ok(await X(id=>rqData().r[id].s==='edit'&&/Cite the primary/.test(rqData().r[id].n),second),'Edit request is recorded with its note');
  await p.click('[data-rq-f="edit"]');await X(()=>{document.querySelectorAll('details.rq-area').forEach(d=>d.open=true)});ok(await X(()=>!!document.querySelector('.rq-note')&&!document.querySelector('.rq-note b')),'Edit request note shows, escaped');
  await p.click('[data-rq="copy"]');const t=await X(()=>window.__clip);
  ok(/Clinical review list/.test(t)&&/no patient identifiers/.test(t)&&/APPROVED AS WRITTEN \(1\)/.test(t)&&/EDIT REQUESTED \(1\)/.test(t)&&/Request: Cite the primary/.test(t)&&new RegExp('NOT YET REVIEWED \\('+(n2-2)+'\\)').test(t),'Copy gives approved, edit-requested and not-yet-reviewed lists');
  const after=await X(()=>{S.draftMode=false;return JSON.stringify([flowHTML(M('lac')),FIND.map(f=>{newPatient();return JSON.stringify(fPlan(f))}),refHTML(),howHTML('graft'),consentHTML('extraction')]).replace(/\bau\d+\b/g,"au")});
  ok(before===after,'Decisions change no clinical content and un-gate nothing');
  ok(await X(id=>{const it=rqAll().find(x=>x.id===id),h=it.h;it.h='changed';const s=rqSt(it,rqData().r[id]);it.h=h;return s==='chg'&&rqSt(it,rqData().r[id])==='ok'},first),'A decision resets when the item text changes');
  await X(()=>view('review'));await p.click('[data-rq="clear"]');ok(await X(()=>!!localStorage.getItem('oms_compass_content_review')),'Clear decisions needs a second tap');
  await X(()=>{view('decide');view('review')});ok(/Clear decisions/.test(await p.locator('[data-rq="clear"]').innerText()),'Leaving the queue cancels a pending Clear');
  await X(()=>{newPatient()});await p.reload();await p.waitForSelector('#in-q');ok(await X(()=>Object.keys(rqData().r).length===2&&rqData().by==='Dr. Test'),'Decisions survive New patient and reload');
  ok(await X(()=>Object.keys(localStorage).every(k=>['omsCompassAck','oms_compass_practice_mode','oms_compass_content_review','oms_compass_recents'].includes(k))&&sessionStorage.length===0),'Storage holds only settings and review decisions');
  await X(()=>{LS.set(RQ_KEY,JSON.stringify({by:'<img src=x onerror=window.__xss=1>',r:{bogus:{s:'nope',d:1,by:'y'}}}));view('review')});
  ok(await X(()=>!window.__xss&&!('bogus' in rqData().r)),'Reviewer text is escaped; malformed decisions are ignored');
  await X(()=>{LS.set('oms_compass_staff','1');view('review')});ok(await p.locator('#rq').count()===0,'Staff view cannot open the review queue');await X(()=>LS.set('oms_compass_staff',null));
  await p.setViewportSize({width:320,height:640});await X(()=>{view('review');S.rqF='all';rqRender();document.querySelectorAll('details.rq-area').forEach(d=>d.open=true)});
  {const w=await X(()=>{const W=document.documentElement.clientWidth;return document.documentElement.scrollWidth<=W+1?'':[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>W+1).slice(0,4).map(e=>e.tagName+'.'+e.className+' '+Math.round(e.getBoundingClientRect().right)+': '+e.textContent.slice(0,40)).join(' | ')});
  ok(!w,'Review queue at 320 px: no sideways scroll'+(w?' (wide: '+w+')':''))}
  ok(await X(()=>[...document.querySelectorAll('#rq .rq-acts button, #rq .sr-row button, #rq input')].every(e=>e.getBoundingClientRect().height>=44)),'Review queue at 320 px: buttons and inputs at least 44 px tall');
  await c43.close()}

 console.log('44. v3.35.0: office backup and restore');
 {const fs=require('fs'),os=require('os');const c44=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1,acceptDownloads:true});await c44.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','colleague')}catch(e){}});
  const p=await c44.newPage();p.on('pageerror',e=>{fail++;fails.push('v3.35 pageerror: '+e.message)});await p.route(/^https?:\/\//,localOnly);await p.goto(FILE);await p.waitForSelector('#in-q');const X=(f,a)=>p.evaluate(f,a);
  await X(()=>{LS.set(DL_KEY,JSON.stringify([{t0:Date.now()-864e5,end:Date.now()-864e5+300000,n:6,t911:60000,c:[EMS[0].t]}]));cartSave({items:[{n:'AED pads',x:'2027-01'}],checks:[Date.now()]});const v=rvData();v.by='Office surgeon';v.r[EMS[0].id]={d:Date.now(),by:'Office surgeon',h:rvHash(EMS[0])};rvSave(v);setOwnPh('4015551212');LS.set(AD_KEY+'own','1 Main St, Town, RI');LS.set(SR_KEY,JSON.stringify({t0:1,ev:[[1,'Typed name here']]}));view('emergency');document.getElementById('ready').open=true});
  ok(await p.locator('[data-bk="save"]').count()===1&&await p.locator('#bk-file').count()===1,'Readiness has Save backup file and Restore from file');
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('[data-bk="save"]')]);ok(/^oms-compass-office-backup-\d{4}-\d\d-\d\d\.json$/.test(dl.suggestedFilename()),'Backup downloads as a dated .json file');
  const fp=path.join(os.tmpdir(),'compass-bk-'+Date.now()+'.json');await dl.saveAs(fp);const txt=fs.readFileSync(fp,'utf8'),o=JSON.parse(txt);
  ok(o.kind==='oms-compass-office-backup'&&o.data.drills.length===1&&o.data.cart.items[0].n==='AED pads'&&o.data.office.phone==='4015551212'&&!/Typed name here/.test(txt),'File holds drills, cart, reviews and office details, never the SOS event log');
  const p2=await c44.newPage();await p2.route(/^https?:\/\//,localOnly);await p2.goto(FILE);await p2.waitForSelector('#in-q');const Y=(f,a)=>p2.evaluate(f,a);
  await Y(()=>{localStorage.clear();localStorage.setItem('omsCompassAck','1');cartSave({items:[{n:'Glucose gel',x:''}],checks:[]});view('emergency');document.getElementById('ready').open=true});
  await p2.setInputFiles('#bk-file',fp);await p2.waitForSelector('#bk-preview');
  ok(/1 drill, 1 cart item, 1 cart check, 1 SOS review, the office phone, 1 office address/.test(await p2.locator('#bk-preview').innerText()),'Restore previews what the file adds');
  ok(await Y(()=>drills().length===0),'Nothing is written before Restore is tapped');
  await p2.click('[data-bk="apply"]');
  ok(await Y(()=>drills().length===1&&cart().items.length===2&&cart().items.some(i=>i.n==='Glucose gel')&&ownPh()==='4015551212'&&Object.keys(rvData().r).length===1),'Restore merges the records and keeps what the device had');
  ok(/Restored\. Added:/.test(await p2.locator('#bk-msg').innerText()),'Restore confirms what was added');
  const bad=JSON.parse(txt);bad.data.cart.items.push({n:'Bring chart for patient Doe',x:''});const bp=fp.replace('.json','-phi.json');fs.writeFileSync(bp,JSON.stringify(bad));
  await Y(()=>{document.getElementById('ready').open=true});await p2.setInputFiles('#bk-file',bp);await p2.waitForFunction(()=>/Blocked/.test(document.getElementById('bk-msg').textContent));
  ok(await p2.locator('#bk-preview').count()===0&&await Y(()=>!cart().items.some(i=>/Doe/.test(i.n))),'A file with a patient detail is blocked and nothing is written');
  const ex=JSON.parse(txt);ex.data.patients=[{n:'x'}];const ep=fp.replace('.json','-x.json');fs.writeFileSync(ep,JSON.stringify(ex));
  await p2.setInputFiles('#bk-file',ep);await p2.waitForFunction(()=>/never has/.test(document.getElementById('bk-msg').textContent));ok(true,'A file with unknown fields is rejected');
  await X(()=>{cartSave({items:[{n:'Mrs. Smith kit',x:''}],checks:[]});view('emergency');document.getElementById('ready').open=true});await p.click('[data-bk="save"]');
  ok(/Not saved:/.test(await p.locator('#bk-msg').innerText()),'Backup refuses to save typed text that looks like a patient detail');
  ok(await Y(()=>Object.keys(localStorage).every(k=>['omsCompassAck','oms_compass_drill_log','oms_compass_cart','oms_compass_sos_review','compass-office-ph','oms_compass_addr_own','oms_compass_site'].includes(k))),'Restore writes only allowlisted device keys');
  await p2.setViewportSize({width:320,height:640});await Y(()=>{view('emergency');document.getElementById('ready').open=true});
  ok(await Y(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1&&[...document.querySelectorAll('[data-bk], .bk-pick')].every(e=>e.getBoundingClientRect().height>=44)),'Backup controls at 320 px: no sideways scroll, 44 px targets');
  [fp,bp,ep].forEach(f=>{try{fs.unlinkSync(f)}catch(e){}});await c44.close()}

 console.log('45. v3.36.0: readiness due line on Home');
 {const c45=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});await c45.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','colleague')}catch(e){}});
  const p=await c45.newPage();p.on('pageerror',e=>{fail++;fails.push('v3.36 pageerror: '+e.message)});await p.route(/^https?:\/\//,localOnly);await p.goto(await persistURL());await p.waitForSelector('#in-q');const X=(f,a)=>p.evaluate(f,a);
  ok(await p.locator('#due').count()===0,'No due line for an office with no readiness records');
  await X(()=>{cartSave({items:[{n:'Epinephrine',x:'2000-01'}],checks:[]});LS.set(DL_KEY,JSON.stringify([{t0:Date.now()-95*864e5,end:Date.now()-95*864e5+60000,n:3,c:[]}]))});
  await p.reload();await p.waitForSelector('#in-q');
  ok(await p.locator('#due').count()===1&&/1 cart item expired · last full drill 95 days ago/.test(await p.locator('#due').innerText()),'Due line shows at launch with what is due');
  ok(await X(()=>{const d=document.getElementById('due'),q=document.querySelector('.srch'),pins=document.querySelector('.pins');return !!(q.compareDocumentPosition(d)&Node.DOCUMENT_POSITION_FOLLOWING)&&!!(pins.compareDocumentPosition(d)&Node.DOCUMENT_POSITION_FOLLOWING)}),'Due line sits below search and the pinned row (not in the fast path)');
  await p.fill('#in-q','INR');ok(!(await p.locator('#due').isVisible()),'Due line hides while searching');await p.fill('#in-q','');
  await X(()=>home());await p.click('[data-due="go"]');
  ok(await X(()=>S.view==='emergency'&&document.getElementById('ready').open),'Tapping it opens SOS with Readiness open');
  await X(()=>home());await p.click('[data-due="hide"]');ok(await p.locator('#due').count()===0,'Not now hides it');
  await X(()=>home());ok(await p.locator('#due').count()===0,'Stays hidden for this session');
  ok(await X(()=>Object.keys(localStorage).every(k=>['omsCompassAck','oms_compass_practice_mode','oms_compass_cart','oms_compass_drill_log','oms_compass_recents'].includes(k))),'Not now stores nothing');
  await p.reload();await p.waitForSelector('#in-q');ok(await p.locator('#due').count()===1,'Shows again after the app is reopened');
  await X(()=>{LS.set('oms_compass_staff','1');home()});ok(await p.locator('#due').count()===1,'Staff view Home shows the due line too');await X(()=>{LS.set('oms_compass_staff',null);home()});
  await X(()=>{cartSave({items:[{n:'Epinephrine',x:ymNow(6)}],checks:[]});LS.set(DL_KEY,JSON.stringify([{t0:Date.now()-2*864e5,end:Date.now()-2*864e5+60000,n:3,c:[]}]));home()});
  ok(await p.locator('#due').count()===0,'Due line disappears once nothing is due');
  await X(()=>{cartSave({items:[{n:'A very long crash cart item name that wraps',x:'2000-01'}],checks:[]});home()});await p.setViewportSize({width:320,height:640});await X(()=>home());
  ok(await X(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1&&[...document.querySelectorAll('#due button')].every(b=>b.getBoundingClientRect().height>=44)),'Due line at 320 px: no sideways scroll, 44 px targets');
  await c45.close()}
 console.log('46. v3.37.0 evidence audit — pediatric SOS, prescribing checks, handouts');
 {const c46=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});await c46.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','colleague')}catch(e){}});
  const p44=await c46.newPage();p44.on('pageerror',e=>{fail++;fails.push('v3.37 pageerror: '+e.message)});await p44.route(/^https?:\/\//,localOnly);await p44.goto(FILE);await p44.waitForSelector('#in-q');const E4=(f,a)=>p44.evaluate(f,a);
 {const x=await E4(()=>{const r={};const txt=id=>{const e=EMS.find(e=>e.id===id);return pedCard(e).replace(/<[^>]+>/g,'')};
   newPatient();S.draftMode=true;S.pf.age='10';S.wt=40;r.kid40=sosKid();
   newPatient();S.draftMode=true;S.pf.age='9';S.wt=35;r.an=txt('anaph');
   newPatient();S.draftMode=true;S.pf.age='0';S.wt=8;r.inf=txt('fba');r.sz=EMS.find(e=>e.id==='seizure').steps().join(' ').replace(/<[^>]+>/g,'');
   newPatient();S.draftMode=true;S.pf.age='40';S.wt=80;r.adA=EMS.find(e=>e.id==='anaph').steps().join(' ');r.adF=EMS.find(e=>e.id==='fba').steps().join(' ');
   newPatient();S.draftMode=true;return r});
  ok(/0\.3 mg \(max\)/.test(x.an)&&/0\.3 mL IM/.test(x.an)&&!/0\.35/.test(x.an),'Child 35 kg: repeat IM epinephrine capped at 0.3 mg / 0.3 mL');
  ok(!/5–20 mcg\/min/.test(x.an)&&/weight-based/.test(x.an),'Child: adult epinephrine infusion not shown');
  ok(/0\.7–1 mg/.test(x.an)&&!/1–5 mg IV/.test(x.an),'Child 35 kg: glucagon 20–30 mcg/kg (0.7–1 mg), no adult 1–5 mg');
  ok(/5 back blows and 5 chest thrusts/.test(x.inf)&&!/alternate 5 back blows and 5 abdominal/.test(x.inf),'Infant: back blows + chest thrusts, no abdominal thrusts');
  ok(/1\.6 mg intranasal/.test(x.sz),'Seizure 8 kg: intranasal midazolam 0.2 mg/kg');
  ok(/0\.5 mg \(max\)|0\.5 mL/.test(x.adA)&&/5–20 mcg\/min/.test(x.adA)&&/1–5 mg IV/.test(x.adA)&&/abdominal thrusts/.test(x.adF)&&!/chest thrusts/.test(x.adF),'Adult anaphylaxis and choking cards unchanged')}
 {const x=await E4(()=>{const f=FIND.find(f=>f.id==='rxint');const r={};
   const run=a=>{newPatient();S.draftMode=true;Object.assign(S.pf,a);const p=fPlan(f);return{d:p.d,act:p.act,steps:p.steps.slice()}};
   r.mao=run({rxSsri:'n',rxMaoi:'y',rxSer:'n',rxLi:'n',rxMtx:'n'});r.li=run({rxSsri:'n',rxMaoi:'n',rxSer:'n',rxLi:'y',rxMtx:'n'});r.tca=run({rxSsri:'n',rxMaoi:'n',rxSer:'y',rxLi:'n',rxMtx:'n'});
   r.unk=run({rxSsri:'n',rxLi:'n',rxMtx:'n'});newPatient();S.draftMode=true;return r});
  ok(/contraindicated/.test(x.mao.act+x.mao.steps.join(' ')),'MAOI: tramadol contraindicated');
  ok(/metronidazole/.test(x.li.steps.join(' '))&&/tramadol/.test(x.li.steps.join(' ')),'Lithium: flags metronidazole and tramadol');
  ok(/tramadol/.test(x.tca.act),'TCA/triptan: no tramadol');
  ok(x.unk.d!=='proceed','Unanswered MAOI/TCA questions never resolve to Proceed')}
 ok(await E4(()=>{const a=HO.find(h=>h.id==='arch');return (JSON.stringify(a).match(/911/g)||[]).length>=4&&HO_ICON.arch.includes('🚑')}),'Full-arch handout has a 911 line in all four languages');
  await c46.close()}

 console.log('47. v3.39.1: each tab opens directly from a link on a fresh device');
 for(const h of ['emergency','calc','ref','new','handouts']){const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});await c.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
  const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));await p.route(/^https?:\/\//,localOnly);await p.goto(FILE+'#'+h);await p.waitForFunction(()=>document.getElementById('app')&&document.getElementById('app').innerHTML.length>200,null,{timeout:5000}).catch(()=>{});
  ok(!errs.length&&await p.evaluate(v=>S.view===v&&pmode()==='colleague',h),`Cold start at #${h}: opens that tab with no page error, Colleague mode`+(errs.length?' ('+errs[0]+')':''));await c.close()}

 console.log('48. v3.40.0: audit fixes — head, fonts, OSA gate, v2 holds, dark contrast, backup notes, New patient, a11y');
 {const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1,colorScheme:'dark'});await c.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
  const p=await c.newPage();p.on('pageerror',e=>{fail++;fails.push('v3.40 pageerror: '+e.message)});const ext=[];p.on('request',r=>{if(!/^(file:|data:|blob:)/.test(r.url())&&!/127\.0\.0\.1|localhost/.test(r.url()))ext.push(r.url())});
  await p.route(/^https?:\/\//,localOnly);await p.goto(FILE);await p.waitForSelector('#in-q');const X=(f,a)=>p.evaluate(f,a);
  ok(await X(()=>document.documentElement.lang==='en'&&!!document.head.querySelector('link[rel=manifest]')&&!!document.head.querySelector('link[rel=apple-touch-icon]')&&!!document.head.querySelector('title')&&!document.querySelector('link[href*="fonts.g"]')),'Head holds manifest, icon and title; html lang="en"; no Google Fonts link');
  ok(!ext.length,'No third-party requests on load'+(ext.length?' ('+ext[0]+')':''));
  ok(await X(()=>{const L=c=>{const m=c.match(/\d+(\.\d+)?/g).map(Number).slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*m[0]+.7152*m[1]+.0722*m[2]};const ratio=(a,b)=>{const x=L(a),y=L(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
    const d=document.createElement('div');d.innerHTML='<button class="fx-all">x</button><div id="iodock"><button class="iod-reset arm">x</button></div>';document.body.appendChild(d);
    const r=[...d.querySelectorAll('button')].map(b=>{const s=getComputedStyle(b);return ratio(s.color,s.backgroundColor)});d.remove();return r.every(v=>v>=4.5)}),'Dark mode: Show-all and armed Reset buttons meet 4.5:1 contrast');
  ok(await X(()=>!CW_DRAFT_MODULES.has('osaref')&&!CW_DRAFT_MODULES.has('lac')&&cwDraftRequired(M('osaref'),{out:M('osaref').nodes.oSleep,steps:[]})===false),'OSA referral and Facial laceration are no longer draft-gated (review batch 1)');
  ok(await X(()=>{const ids=rqAll().map(i=>i.id),r=[['trauma','oMand'],['extraction','o0'],['implant','o1'],['graft','o1'],['arch','o1'],['arch','o4'],['oac','oDisp'],['dentotrauma','oFace'],['bleed','oEr']];return r.every(([m,o])=>M(m).nodes[o].route===1&&!ids.includes('m:'+m+':'+o))&&!ids.some(i=>/^g:(lac|osaref)$/.test(i))}),'Routing steps and the batch-1 gates leave the review queue');
  ok(await X(()=>{const ids=rqAll().map(i=>i.id),g=id=>!CW_DRAFT_MODULES.has(id)&&!ids.includes('g:'+id);const o=M('oac').nodes;return g('oac')&&g('displaced')&&o.a.no==='s'&&o.s.yes==='oSin'&&/>5 mm/.test(o.b.q)&&/2–5 mm/.test(o.c.q)&&/antibiotics and decongestants/i.test(o.oNone.out)&&!/4–6 weeks/.test(M('displaced').nodes.oLater.ex)&&['m:extraction:oRem','m:implant:o2','m:implant:o3','m:graft:o2','m:graft:o3','m:graft:o4','m:jaw:o3','m:jaw:o4'].every(i=>!ids.includes(i))}),'Batch 3: oroantral and displaced-root gates lifted with the approved changes; eight outcomes leave the queue');
  ok(await X(()=>{const ids=rqAll().map(i=>i.id),o=M('ods').nodes,ex=o.oPlan.ex+o.oWork.ex;return !CW_DRAFT_MODULES.has('ods')&&!ids.includes('g:ods')&&/proptosis/.test(o.a.q)&&/temporizing/.test(o.oPlan.ex)&&/temporizing/.test(o.oWork.ex)&&/mobile or has peri-implantitis/.test(ex)&&/no oroantral fistula: no dental treatment/.test(ex)&&!/foreign material is in the sinus/.test(ex)}),'Batch 4: odontogenic sinusitis gate lifted with the four approved edits');
  ok(await X(()=>{const m=M('canine'),o=m.nodes;const ids=rqAll().map(i=>i.id);return !CW_DRAFT_MODULES.has('canine')&&!ids.includes('g:canine')&&/Palatally ectopic/.test(m.title)&&m.start==='r'&&o.r.no==='a'&&o.a.no==='b'&&o.r.yes==='r2'&&o.r2.yes==='oExpR'&&o.r2.no==='oExt'&&o.b.no==='d'&&o.d.yes==='oTrans'&&o.d.no==='p'&&o.p.no==='oMon'&&o.p.yes==='oPath'&&/selected cases/.test(m.caveat)&&/within 10 days/.test(o.oTrans.ex)&&/repeat surgery is more common with closed/.test(o.oExp.ex)&&Object.values(o).filter(n=>n.out).every(n=>n.src==='rcscan')}),'Batch 4: canine rebuilt on the RCS guideline (incisor-resorption split, transplantation reachable); gate lifted');
  ok(await X(()=>{const m=M('salivary'),o=m.nodes;return !CW_DRAFT_MODULES.has('salivary')&&/Adult pathway/.test(m.caveat)&&/Ludwig/.test(o.a.q)&&/trismus/.test(o.a.q)&&/secretions/.test(o.a.q)&&/swallowing/.test(o.a.q)&&/swallowing/.test(m.red)&&/Ludwig/.test(m.red)&&/secretions/.test(m.red)&&o.oMed.src==='syrev'&&o.oInfect.src==='syrev'&&!CW_DRAFT_MODULES.has('jawom')}),'Batch 4: salivary gets the NSW red flags, an adult label and author labels (gates lifted in batch 8)');
  ok(await X(()=>{const ids=rqAll().map(i=>i.id),o=M('onc').nodes;return ['onc','tmd','dysplasia'].every(id=>!CW_DRAFT_MODULES.has(id)&&!ids.includes('g:'+id))&&!ids.includes('g:lesion-dysplasia')&&/≥4 weeks/.test(o.nOrn.x)&&/cancer-free/.test(o.nOrn.x)&&/author’s practice/.test(o.nOrn.x)&&/twice daily/.test(o.nOrn.x)&&/anterior mandible/.test(o.b.h[0])&&/jaw dose/.test(o.oPre.ex)&&!cwDraftRequired(M('lesion'),{out:M('lesion').nodes.d_oLo,steps:[{id:'d_a'},{id:'d_b'}]})&&!cwDraftRequired(M('onc'),{out:o.oPre,steps:[]})&&!cwDraftRequired(M('tmd'),{out:M('tmd').nodes.o5,steps:[]})&&!CW_DRAFT_MODULES.has('mandfx')}),'Batch 5: radiation & chemotherapy, TMD and the dysplasia branch are no longer draft-gated; ORN caveats added');
  ok(await X(()=>{const m=M('tmd'),o=m.nodes,pm=S.pmOv;S.pmOv='colleague';newPatient();S.ans.tmd={a:false,b:true,c:false,d:false,d2:false,bx:true};const h=flowHTML(m),k=h.indexOf('class="auhid"'),i=h.indexOf('botulinum toxin A to the masseters');newPatient();const lo=M('lesion');const dl=lo.nodes.d_oLo,ds=lo.nodes.d_oSev;const r=/nasal discharge/.test(m.red)&&/with or without swelling/.test(m.red)&&o.oBx.src2==='syrev'&&!/PHQ-4/.test(o.e.q)&&/usual care/.test(o.o4.ex)&&/talking therapies/.test(o.o5.ex)&&/Urgent referral/.test(o.o3.out)&&o.o3.tone==='urgent'&&/Early referral/.test(o.o3e.out)&&o.o3e.tone==='action'&&o.d.no==='d2'&&o.d2.yes==='o3e'&&o.d2.no==='bx'&&o.d.auto({jointU:true})===true&&o.d.auto({jointE:true})===undefined&&o.d2.auto({jointE:true})===true&&/painful TMD/.test(o.o2.out)&&/moderate with moderate risk/.test(dl.ex)&&!/29%/.test(dl.ex)&&/29%/.test(ds.ex)&&basisOf([o.oBx.src,o.oBx.src2],'')==='au'&&k>=0&&i>k&&o.e.auto({grade:'II',phq:6})===undefined&&o.e.auto({grade:'III'})===true&&!/PHQ/.test(o.e.ah({grade:'II',cpi:40,phq:6}));S.pmOv=pm;return r}),'Batch 5: TMD edits (red flags, referral split, BMJ list, PHQ-4 advice, Botox folded as author protocol); dysplasia low-risk tiers');
  ok(await X(()=>{const m=M('mandfx'),o=m.nodes;return !CW_DRAFT_MODULES.has('mandfx')&&/≥10°/.test(o.d.h[0])&&!/45°/.test(o.d.h[0])&&!/Cochrane/.test(o.oCondOrif.ex)&&o.oCondOrif.src2==='cfx25'&&/comminut/.test(o.b.q)&&/signs of infection need treatment/.test(o.nAbx.x)}),'Batch 5: mandible fracture corrections (gate lifted in batch 8)');
  ok(await X(()=>{const pm=S.pmOv,dm=S.draftMode;S.pmOv='colleague';S.draftMode=false;const pt=(id,a)=>{newPatient();S.ans[id]=a;const m=M(id);return planText(m,walk(m))};try{return /Reduce now by hand/.test(pt('tmjdx',{s:true,a:false,b:false,c:false}))&&/extraoral reduction/.test(pt('tmjdx',{s:true,a:false,b:false,c:true}))&&/Image before reducing/.test(pt('tmjdx',{s:true,a:true}))&&/surgical reduction/.test(pt('tmjdx',{s:true,a:false,b:true}))&&/prevent recurrence/.test(pt('tmjdx',{s:false,r:true}))&&/Possible active condylar disease/.test(pt('orthoref',{a:true}))&&/alongside the specialist/.test(pt('orthoref',{a:false,b:false,c:true}))&&/After reduction: soft food/.test(pt('tmjdx',{s:false,r:false}))&&/TMJ imaging and evaluation/.test(pt('tmjsurg',{a:true}))&&/Start nonsurgical care/.test(pt('tmjsurg',{a:false,b:true,c:false}))&&/Continue nonsurgical care/.test(pt('tmjsurg',{a:false,b:true,c:true,d:false}))&&/combined orthodontic and OMS/.test(pt('orthoref',{a:false,b:true}))&&/case by case/.test(pt('orthoref',{a:false,b:false,c:false}))&&/not a surgical problem/.test(pt('tmjsurg',{a:false,b:false}))&&/minimally invasive options only/.test(pt('tmjsurg',{a:false,b:true,c:true,d:true,e:true}))&&/Refer to OMS for arthrocentesis or arthroscopy/.test(pt('tmjsurg',{a:false,b:true,c:true,d:true,e:false}))}finally{newPatient();S.pmOv=pm;S.draftMode=dm}}),'Batch 9: TMJ dislocation, orthognathic referral and TMJ surgical referral reach their sourced outcomes in Colleague mode, ungated');
  ok(await X(()=>{const o=M('tmjsurg').nodes,d=M('tmjdx').nodes,r=M('orthoref').nodes;return ['tmjdx','orthoref','tmjsurg','tmd'].every(id=>M(id).g==='TMJ & orthognathic'&&!CW_DRAFT_MODULES.has(id))&&/BMJ 2023/.test(M('tmjsurg').caveat)&&/strong against discectomy/.test(o.oRef.ex)&&o.oMus.go==='tmd'&&r.oDys.go===undefined&&/sleep apnea referral/.test(r.oDys.ex)&&/fracture; MRI when needed for treatment planning/.test(d.oImg.out)&&d.oImg.go==='trauma'&&/MRI/.test(d.oImg.out)&&!/\bCT\b/.test(d.oImg.out)&&/no rigid fixation/.test(d.oInt.ex)&&/ulnar/.test(d.oInt.ex)&&/Supraeruption/.test(r.b.h.join(' '))&&!/hyperplasia/i.test(JSON.stringify(r)+JSON.stringify(o))&&!/splint.*slow/i.test(o.oStruct.ex)&&czVal('tmjdx','a')===true&&czVal('orthoref','a')===true&&czVal('tmjsurg','a')===true&&basisOf(['tmjdx18'])==='gl'&&basisOf(['aaomsTmj'])==='ev'&&basisOf(['aaomsOrtho'])==='gl'&&basisOf(['pcr24'])==='ev'&&czVal('tmjdx','s')===undefined}),'Batch 9: new TMJ & orthognathic group with TMD; Gemini corrections hold (MRI not CT, ulnar rotation, supraeruption, no hyperplasia or splint claim); Unknown on the trauma (TMJ dislocation) and progressive-change questions assumes Yes');
  ok(await X(()=>{home();const g=[...document.querySelectorAll('#groups .lab.group')].map(e=>e.textContent).join('|');return /TMJ & orthognathic/.test(g)&&['tmjdx','orthoref','tmjsurg','tmd'].every(id=>!!document.querySelector(`#groups [data-open="${id}"]`))}),'Home lists the TMJ & orthognathic group with its four modules');
  ok(await X(()=>{const pm=S.pmOv,dm=S.draftMode;S.pmOv='colleague';S.draftMode=false;const pt=(id,a)=>{newPatient();S.ans[id]=a;const m=M(id);return planText(m,walk(m))};try{return /Not a typical torus/.test(pt('tori',{a:true}))&&/MRONJ pathway/.test(pt('tori',{a:false,b:true}))&&/radiation pathway/.test(pt('tori',{a:false,b:false,b2:true}))&&/(?:^|: )Remove\./m.test(pt('tori',{a:false,b:false,b2:false,c:true}))&&/excision isn’t recommended without symptoms/.test(pt('tori',{a:false,b:false,b2:false,c:false}))&&/Lactation support and a full feeding assessment first/.test(pt('frenum',{a:true,a2:false,b:false}))&&/Pediatrician assessment first/.test(pt('frenum',{a:true,a2:true}))&&/Frenotomy can reasonably be offered/.test(pt('frenum',{a:true,a2:false,b:true}))&&/no frenum surgery before the permanent canines erupt/.test(pt('frenum',{a:false,c:true,d:false}))&&/Frenectomy with the orthodontist/.test(pt('frenum',{a:false,c:true,d:true,d2:true}))&&/No frenectomy; orthodontic or restorative/.test(pt('frenum',{a:false,c:true,d:true,d2:false}))&&/Speech-language pathologist assessment/.test(pt('frenum',{a:false,c:false,e:true}))&&/Control plaque and inflammation first/.test(pt('frenum',{a:false,c:false,e:false,f:true}))&&/No surgery for appearance alone/.test(pt('frenum',{a:false,c:false,e:false,f:false}))&&/Biopsy now or refer promptly/.test(pt('denture',{a:true}))&&/relieve the flange/.test(pt('denture',{a:false,b:true}))&&/recheck in 10–14 days/.test(pt('denture',{a:false,b:false,c:true,c2:true}))&&/No clear cause: biopsy/.test(pt('denture',{a:false,b:false,c:true,c2:false}))&&/Daily biofilm removal/.test(pt('denture',{a:false,b:false,c:false,d:true}))&&/review yearly/.test(pt('denture',{a:false,b:false,c:false,d:false}))}finally{newPatient();S.pmOv=pm;S.draftMode=dm}}),'Batch 10: tori, frenum and denture modules reach all 20 outcomes in Colleague mode, ungated');
  ok(await X(()=>{const t=M('tori').nodes,f=M('frenum').nodes,d=M('denture').nodes;return ['tori','frenum','denture'].every(id=>M(id).g==='Preprosthetic & soft tissue'&&!CW_DRAFT_MODULES.has(id))&&M('tori').start==='a'&&/Atypical/.test(t.a.q)&&t.oAtyp.route===1&&t.oAtyp.go==='jaw'&&t.oRisk.go==='mronj'&&t.oRisk.src==='aaoms'&&t.oRad.go==='onc'&&t.oRad.src==='orn'&&f.a.yes==='a2'&&f.a2.yes==='oPeds'&&czVal('tori','b2')===true&&!/periodontal/.test(t.oLeave.out)&&/Author’s practice: time removal/.test(t.oRemove.ex)&&/Author’s practice: send excised tissue/.test(d.oEF.ex)&&!/better outcomes/.test(d.oEF.ex)&&!/lower front/.test(d.oEF.ex)&&d.oUnexp.go==='lesion'&&/not metal partial/.test(d.oDS.ex)&&/Breastfeeding infant/.test(f.a.q)&&f.d.no==='oWait'&&f.d2.no==='oNoLab'&&!/sleep apnea/.test(f.oSpeech.ex)&&/under 6 months/.test(f.oFren.ex)&&czVal('tori','a')===true&&czVal('tori','b')===true&&czVal('denture','a')===true&&czVal('frenum','a')===undefined&&['aap24','aapd25','acp11'].every(k=>basisOf([k])==='gl')&&['toriRev','toriPal','huang95','efsr','efcase'].every(k=>basisOf([k])==='ev')}),'Batch 10: new Preprosthetic & soft tissue group; Gemini corrections hold (atypical first, no hypothesis-as-finding, unexplained ulcer to biopsy, canine timing split, infant-only AAP line); author lines labeled');
  ok(await X(()=>{home();const g=[...document.querySelectorAll('#groups .lab.group')].map(e=>e.textContent).join('|');return /Preprosthetic & soft tissue/.test(g)&&['tori','frenum','denture'].every(id=>!!document.querySelector(`#groups [data-open="${id}"]`))}),'Home lists the Preprosthetic & soft tissue group with its three modules');
  ok(await X(()=>{const pm=S.pmOv,dm=S.draftMode;S.pmOv='colleague';S.draftMode=false;const pt=(id,a)=>{newPatient();S.ans[id]=a;const m=M(id);return planText(m,walk(m))};try{return /Usually leave it/.test(pt('supnum',{a:true,b:true}))&&/two-thirds root development/.test(pt('supnum',{a:true,b:false,c:true}))&&/Plan with the orthodontist/.test(pt('supnum',{a:true,b:false,c:false}))&&/Find the cause with the orthodontist/.test(pt('supnum',{a:false,e:true}))&&/routine monitoring/.test(pt('supnum',{a:false,e:false}))&&/Urgent airway assessment/.test(pt('mucran',{r:true}))&&/Plunging ranula: image/.test(pt('mucran',{r:false,a:true,b:true}))&&/Oral ranula: discuss options/.test(pt('mucran',{r:false,a:true,b:false}))&&/down to the muscle layer/.test(pt('mucran',{r:false,a:false,c:true}))&&/Not a typical mucocele or ranula/.test(pt('mucran',{r:false,a:false,c:false}))&&/Emergency care: immediate surgical intervention/.test(pt('pedinf',{a:true}))&&/Same-day dental care/.test(pt('pedinf',{a:false,b:true}))&&/source control alone; no antibiotics/.test(pt('pedinf',{a:false,b:false}))}finally{newPatient();S.pmOv=pm;S.draftMode=dm}}),'Batch 11: supernumerary, mucocele/ranula and pediatric infection modules reach all 13 outcomes in Colleague mode, ungated');
  ok(await X(()=>{const s=M('supnum').nodes,m=M('mucran').nodes,p=M('pedinf').nodes;return ['supnum','mucran','pedinf'].every(id=>M(id).g==='Pediatric'&&!CW_DRAFT_MODULES.has(id))&&s.oOther.route===1&&/Author’s routing/.test(s.oOther.ex)&&s.oErupt.go==='canine'&&!/\brcs\b|rcscan/i.test(JSON.stringify(M('supnum')))&&m.oAir.tone==='urgent'&&M('mucran').start==='r'&&!/micromarsupialization/i.test(m.oOral.out)&&m.oOther.route===1&&m.oOther.go==='lesion'&&/below the jaw/.test(m.a.h[0])&&/5\.9%.*6\.7%/.test(m.oMuco.ex)&&!/biting/.test(m.c.q)&&!/hospital stay/.test(p.oHosp.ex)&&/lymphadenopathy/.test(p.a.h.join(' '))&&/can’t cooperate/.test(p.oFace.out)&&/5–7 days/.test(p.oFace.ex)&&!/drooling|toxic/i.test(M('pedinf').red)&&!/\b(?:\d+\s*(?:mg|mcg|g|ml|units?)|mg\/kg|ml\/kg|q\d+h)\b/i.test(JSON.stringify(M('pedinf')))&&czVal('mucran','r')===true&&czVal('pedinf','a')===true&&czVal('supnum','a')===undefined&&['aapdOs','aapdAbx'].every(k=>basisOf([k])==='gl')&&['ranNma','ranPed','mucoPed'].every(k=>basisOf([k])==='ev')}),'Batch 11: new Pediatric group; Gemini corrections hold (no reference-title claim, AAPD triage, exact mucocele figures, no micromarsupialization lead, AAPD red-box wording, no doses, RCS kept out)');
  ok(await X(()=>{home();const g=[...document.querySelectorAll('#groups .lab.group')].map(e=>e.textContent).join('|');return /Preprosthetic & soft tissue\|Pediatric/.test(g)&&['supnum','mucran','pedinf'].every(id=>!!document.querySelector(`#groups [data-open="${id}"]`))}),'Home lists the Pediatric group with its three modules');
  ok(await X(()=>{const t=k=>HOW[k].map(x=>x[0]).join(' '),src=k=>HOW[k].map(x=>x[1]);return /Michel’s solution/.test(t('lesion'))&&/pigmented/.test(t('lesion'))&&/pulsatile/.test(t('biopsy'))&&/deep enough/.test(t('infection'))&&/infraorbital or mental/.test(t('infection'))&&/extraoral/.test(t('infection'))&&/usually only if/.test(t('infection'))&&/Palatally displaced/.test(t('canine'))&&/very low-certainty/.test(t('canine'))&&src('arch').includes('gcm2')&&!/MRONJ/.test(HOW.arch.filter(x=>x[1]==='aparicio14').map(x=>x[0]).join(' '))&&src('sinus').includes('syrev')&&!/cortical perforation|fixed membrane/.test(t('graft'))}),'Batch 6: How lists approved with the cross-checked edits');
  ok(await X(()=>{const b=CONSENT_BASE.join(' '),a=CONSENT_ANES.join(' '),r=k=>CONSENT[k].r.join(' ');return !/\bRare heart|rarely lasting/i.test(a)&&/may be permanent/.test(a)&&/at least 6 hours/.test(a)&&/life-threatening/.test(a)&&/sips of water/.test(a)&&/tooth loss/.test(b)&&/stress or damage to the jaw joints/.test(b)&&/numbness/.test(b)&&/face/.test(b)&&/general anesthesia, the doctor may modify/.test(b)&&/irreversible/.test(r('extraction'))&&/bone to heal/.test(r('extraction'))&&/functional/.test(r('implant'))&&/rejection/.test(r('implant'))&&/mouth open/.test(r('oac'))&&/\(may be permanent\)/.test(r('rl'))&&CONSENT.oac.s==='old'&&CONSENT.extraction.s==='cur'&&/author note/.test(r('graft'))}),'Batch 7: consent lists match the current practice forms; softened anesthesia risks restored; 2015 lists labeled');
  ok(await X(()=>{const pm=S.pmOv,dm=S.draftMode;let r;try{S.pmOv='colleague';S.draftMode=false;const old=consentHTML('oac'),cur=consentHTML('extraction');CONSENT_OK.delete('_base');const nb=consentHTML('extraction');CONSENT_OK.delete('oac');const q=rqItems(rqSource()).map(i=>i.id);r=/2015 edition .*approved as author content/.test(old)&&/Dr. Young’s practice consent forms/.test(cur)&&/Common to every form/.test(cur)&&!/Common to every form/.test(nb)&&q.includes('c:oac')&&q.includes('c:_base')&&Object.values(CONSENT).every(c=>c.s==='cur'||c.s==='old')}finally{S.pmOv=pm;S.draftMode=dm;CONSENT_OK.add('_base');CONSENT_OK.add('oac')}return r}),'Consent gate: 2015 lists show their approval label; an unapproved common section is hidden in Colleague mode; unapproved lists return to the queue');
  ok(await X(()=>{const sm=M('salivary').nodes.oMass,mf=M('mandfx'),atro=mf.look.find(g=>/Atrophic/.test(g[0]))[1].join(' ');return /ultrasound-guided fine-needle aspiration first/.test(sm.ex)&&/Avoid open biopsy/.test(sm.ex)&&/Minor salivary gland mass/.test(sm.ex)&&sm.src2==='esmo22'&&/not for a parotid or submandibular gland mass/.test(HOW.biopsy[0][0])&&/not for a parotid or submandibular gland mass/.test(HOW.lesion[1][0])&&/parotid or submandibular/.test(M('biopsy').nodes.oInc.ex)&&/two: one lateral, one inferior/.test(atro)&&/debated/.test(atro)&&!/minimize stripping/.test(atro)&&!/Antibiotic prophylaxis/.test(atro)&&/^Author’s practice/.test(mf.caveat)}),'Batch 8: salivary mass workup (ESMO), biopsy carve-outs, atrophic-mandible checklist sourced');
  ok(await X(()=>{const pm=S.pmOv;S.pmOv='colleague';newPatient();S.ans.graft={a:true,b:false,c:true};const g=flowHTML(M('graft'));newPatient();S.ans.jaw={a:false,b:false,c:true};const j=flowHTML(M('jaw'));newPatient();S.pmOv=pm;const vis=(x,t)=>{const i=x.indexOf(t),k=x.indexOf('class="auhid"');return i>=0&&(k<0||i<k)};return vis(g,'Staged augmentation')&&vis(j,'review clinically and radiographically at 1 year')}),'Colleague mode shows the sourced staged-grafting and treat-the-tooth outcomes in full');
  ok(await X(()=>{newPatient();S.ans.extraction={a:true};const h=flowHTML(M('extraction'));newPatient();S.ans.bleed={a:true};const g=flowHTML(M('bleed'));newPatient();return h.includes('Routing step')&&!h.includes('Unverified draft')&&g.includes('Stop · act now')&&!g.includes('Unverified draft')}),'A routing step is labelled Routing step, never Unverified draft; urgent ones keep Stop · act now');
  ok(await X(()=>{const pm=S.pmOv;S.pmOv='colleague';newPatient();S.ans.mandfx={a:true};const h=flowHTML(M('mandfx'));newPatient();S.ans.jaw={a:true};const j=flowHTML(M('jaw'));newPatient();const c=colleague();S.pmOv=pm;const vis=(x,t)=>{const i=x.indexOf(t),k=x.indexOf('class="auhid"');return i>=0&&(k<0||i<k)};return c&&vis(h,'pull the segment forward')&&vis(j,'rule out vascularity')}),'Urgent author-content outcomes show in full in Colleague mode');
  ok(await X(()=>{newPatient();const a=hasPatient();S.cx={scr:'1.1'};const b=hasPatient();S.cx={scr:'',asa:{x:false}};const b0=!hasPatient();newPatient();S.bx={k:'v'};const c2=hasPatient();newPatient();v2State().mods.push('x');const d=hasPatient();newPatient();return!a&&b&&b0&&c2&&d}),'New patient shows after Calc, biopsy follow-up or v2 composer input');
  ok(await X(()=>!bkPhi('PMID 31234567')&&!bkPhi('PT/INR wording')&&!bkPhi('patient handout should change')&&!bkPhi('doi:10.1016/j.joms.2024.01.002')&&!!bkPhi('Mrs Smith')&&!!bkPhi('MRN 1234567')&&!!bkPhi('patient Jones')&&!!bkPhi('DOI 10.12.2025')&&!!bkPhi('PMID 10/12/1980')&&!!bkPhi('PMID 123-45-6789')),'Backup screen allows citations, PT/INR and "patient handout"; still blocks names, record numbers and dates or SSNs disguised as citations');
  ok(await X(()=>{newPatient();setPmode('colleague');const was=V2.V2_LIVE;V2.V2_LIVE=true;try{S.pf.age='12';const risk=patientMedicationRisk().withhold;const es=v2Export('es','');const en=v2Export('en','');return risk===true&&es.hold===true&&es.v2.live===false&&es.url===patientURL(V2.LEGACY[v2State().proc],'es')&&en.hold===false&&en.v2.live===true}finally{V2.V2_LIVE=was;newPatient()}}),'v2 live: non-English links keep the approved handout and its medication hold');
  ok(await X(()=>{home();const n=document.querySelector('.tabs[role=navigation]');return!!n&&n.querySelectorAll('[aria-current=page]').length===1&&document.getElementById('app').getAttribute('role')==='main'}),'Section tabs are navigation with one current page; app is the main landmark');
  await c.close()}
 {const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});await c.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
  const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));await p.route(/^https?:\/\//,localOnly);await p.goto(FILE+'#review');await p.waitForFunction(()=>document.getElementById('app')&&document.getElementById('app').innerHTML.length>200,null,{timeout:5000}).catch(()=>{});
  ok(!errs.length&&await p.evaluate(()=>S.view==='review'),'Cold start at #review opens the review queue'+(errs.length?' ('+errs[0]+')':''));
  const hp=await c.newPage();hp.on('pageerror',e=>{fail++;fails.push('v3.40 handouts pageerror: '+e.message)});await hp.route(/^https?:\/\//,localOnly);
  await hp.goto(FILE.replace(/index\.html$/,'handouts/index.html')+'#-en');await hp.waitForSelector('.card');
  ok(await hp.evaluate(()=>{const r=v2line(V2.DOSE);return r.length===2&&/^Skip ibuprofen/.test(r[1])&&/Ask us first/.test(r[1])&&!!document.querySelector('main#app')}),'v2 dose line always carries the skip / ask-us-first warnings; patient page has a main landmark');
  await c.close()}

 console.log('49. v3.41.0: one shared handout file; an interrupted update still leaves usable pages');
 {const base=await persistURL(),c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1,serviceWorkers:'block'});await c.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
  const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));await p.route(/^https?:\/\//,r=>/\/handouts\/data\.js$/.test(r.request().url())?r.abort():localOnly(r));
  await p.goto(base);await p.waitForSelector('#in-q');
  ok(!errs.length&&await p.isVisible('#data-missing')&&await p.evaluate(()=>{view('emergency');return/911/.test(document.getElementById('app').innerText)}),'App without data.js: says so, no page error, SOS still works'+(errs.length?' ('+errs[0]+')':''));
  const hp=await c.newPage();await hp.route(/^https?:\/\//,r=>/\/handouts\/data\.js$/.test(r.request().url())?r.abort():localOnly(r));await hp.goto(base.replace(/index\.html$/,'handouts/index.html')+'#ext-en');
  ok(await hp.evaluate(()=>/did not finish updating/.test(document.body.innerText)&&/911/.test(document.body.innerText)&&!!document.querySelector('a[href^="tel:"]')),'Patient page without data.js: reload message, office phone and 911, not a blank page');
  const ok2=await c.newPage();await ok2.route(/^https?:\/\//,localOnly);await ok2.goto(base.replace(/index\.html$/,'handouts/index.html')+'#ext-en');await ok2.waitForSelector('h2');
  ok(await ok2.evaluate(()=>isWarn===HO_WARN&&ICON===HO_ICON&&document.querySelectorAll('ul.hol li').length===HO.find(h=>h.id==='ext').i.en.length&&!document.getElementById('data-missing')),'Patient page uses the shared red-flag rule and pictograms and renders every extraction line');
  await c.close()}

 console.log('50. v3.57.0: practice setup, drill team roles, SOS wall posters');
 {const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});await c.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','colleague')}catch(e){}});
  const p=await c.newPage();p.on('pageerror',e=>{fail++;fails.push('v3.57 pageerror: '+e.message)});await p.route(/^https?:\/\//,localOnly);await p.goto(await persistURL());await p.waitForSelector('#in-q');const X=(f,a)=>p.evaluate(f,a);
  await X(()=>{view('emergency');document.getElementById('ready').open=true});
  ok(await X(()=>!localStorage.getItem('oms_compass_practice')&&!localStorage.getItem('oms_compass_team')&&!!document.getElementById('pr-name')&&document.querySelectorAll('[data-tm]').length===4),'Readiness shows practice setup and 4 team roles; nothing stored before use');
  const set=async(sel,v)=>{await p.fill(sel,v);await p.locator(sel).dispatchEvent('change')};
  await set('#pr-name','Mrs. Smith');ok(await X(()=>!localStorage.getItem('oms_compass_practice')&&/Not saved/.test(document.getElementById('pr-msg').textContent)),'A practice name that looks like a patient name is not saved');
  ok(await X(()=>!/Smith/.test(document.getElementById('pr-signup').href)),'A rejected name never reaches the sign-up email link');
  await set('#pr-name','Harbor Oral Surgery');await set('#pr-ph','401 555 1234');await set('#pr-addr','10 Main St, Providence, RI');
  ok(await X(()=>prData().n==='Harbor Oral Surgery'&&ownPh()==='4015551234'&&sosAddr()==='10 Main St, Providence, RI'&&/Harbor%20Oral%20Surgery/.test(document.getElementById('pr-signup').href)),'Practice name, phone and 911 address saved; sign-up link carries the name');
  for(const[k,v]of[['a','Dr. Lee'],['d','Assistant 1'],['c','Front desk'],['r','Hygienist']])await set(`[data-tm="${k}"]`,v);
  ok(await X(()=>{const t=tmData();return t.a==='Dr. Lee'&&t.r==='Hygienist'}),'Team roles saved');
  await p.setInputFiles('#pr-file',{name:'logo.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==','base64')});
  await p.waitForFunction(()=>prData().logo.startsWith('data:image/'));ok(await X(()=>!!document.querySelector('.pr-logo img')),'Logo is scaled on the device, saved and shown');
  await p.click('[data-sr="drill"]');ok(/Airway: Dr\. Lee/.test(await p.locator('#sr-team').innerText()),'Running drill shows the team');
  await set('[data-tm="r"]','Assistant 2');ok(/Recorder: Assistant 2/.test(await p.locator('#sr-team').innerText())&&/saved/.test(await p.locator('#tm-msg').innerText()),'Changing a role during a drill updates the team line; message shows under the roles');await set('[data-tm="r"]','Hygienist');
  await X(()=>{document.querySelector('.sr-log').open=true});await p.click('[data-sr="end"]');await p.click('[data-sr="end"]');
  ok(await X(()=>{const a=JSON.parse(localStorage.getItem('oms_compass_drill_log'));return a.length===1&&a[0].tm.a==='Dr. Lee'&&a[0].tm.c==='Front desk'}),'Ended drill saves the team with it');
  await X(()=>{document.getElementById('ready').open=true});ok(/Team: Airway: Dr\. Lee/.test(await p.locator('#rd-drills').innerText()),'Drill logbook shows the team');
  await X(()=>{S.wt=70;window.print=()=>{window.__printed=document.body.classList.contains('rd-printing')&&document.getElementById('rd-print').innerHTML}});await p.click('[data-pst="print"]');
  ok(await X(()=>{const h=window.__printed||'',d=document.createElement('div');d.innerHTML=h;return d.querySelectorAll('section.pst').length===EMS.length&&/Harbor Oral Surgery/.test(h)&&/\(401\) 555-1234/.test(h)&&/10 Main St/.test(h)&&/Airway: Dr\. Lee/.test(h)&&/mg\/kg/.test(h)&&!!d.querySelector('header img')&&S.wt===70}),'Posters: one page per SOS card with practice name, logo, 911 details, team, per-kg doses; weight untouched');
  ok(await X(()=>{const h=window.__printed,d=document.createElement('div');d.innerHTML=h;const e=EMS[0];return d.querySelector('section.pst h1').textContent===e.t&&/Office review not recorded/.test(h)}),'Posters keep card titles and the office review status');
  ok(await X(()=>{const pf=S.pf;S.pf={};const w=S.wt;S.wt=null;const adult=EMS.find(e=>e.id==='anaph').steps().join('|');S.pf=pf;S.wt=w;S.pf.age='8';S.wt=25;const d=document.createElement('div');d.innerHTML=pstHTML();const sec=[...d.querySelectorAll('section.pst')].find(x=>x.querySelector('h1').textContent===EMS.find(e=>e.id==='anaph').t),tmp=document.createElement('ol');tmp.innerHTML=adult.split('|').map(x=>'<li>'+x+'</li>').join('');const same=sec.querySelector('ol').innerHTML===tmp.innerHTML;const kept=S.pf.age==='8'&&S.wt===25;delete S.pf.age;S.wt=70;return same&&kept}),'Posters stay adult when a child age and weight are entered; patient context untouched');
  await X(()=>{window.__printed=''});await p.click('[data-rd="print"]');ok(await X(()=>/Harbor Oral Surgery/.test(window.__printed)&&/<th>Team<\/th>/.test(window.__printed)&&/Airway: Dr\. Lee/.test(window.__printed)),'Binder record shows the practice name and a team column');
  ok(await X(()=>{const f=bkFile(),r=bkParse(JSON.stringify(f));return !r.err&&r.d.practice.n==='Harbor Oral Surgery'&&r.d.practice.logo.startsWith('data:image/')&&r.d.team.a==='Dr. Lee'&&r.d.drills[0].tm.a==='Dr. Lee'}),'Backup carries practice, logo, team and drill teams');
  ok(await X(()=>{const f=bkFile();f.data.practice.logo='javascript:alert(1)';const g=bkFile();g.data.team.x='y';const h=bkFile();h.data.team.a='Mrs. Jones';return !!bkParse(JSON.stringify(f)).err&&!!bkParse(JSON.stringify(g)).err&&/Blocked/.test(bkParse(JSON.stringify(h)).err||'')}),'Backup rejects a bad logo, unknown team fields and patient-like names');
  ok(await X(()=>{const f=bkFile();delete f.data.practice;delete f.data.team;return !bkParse(JSON.stringify(f)).err}),'Older backups without practice or team still restore');
  ok(await X(()=>{const r=bkParse(JSON.stringify(bkFile()));['oms_compass_practice','oms_compass_team'].forEach(k=>localStorage.removeItem(k));const pl=bkPlan(r.d);bkApply(r.d);return pl.pname&&pl.logo&&pl.team&&prData().n==='Harbor Oral Surgery'&&tmData().d==='Assistant 1'}),'Restore fills an empty practice and team');
  ok(await X(()=>Object.keys(localStorage).every(k=>['omsCompassAck','oms_compass_practice_mode','oms_compass_drill_log','oms_compass_practice','oms_compass_team','compass-office-ph','oms_compass_addr_own','oms_compass_sos_run','oms_compass_recents'].includes(k))&&sessionStorage.length===0),'Storage holds only settings and office records');
  await c.close()}

 console.log('51. v3.58.0: readiness mapped to the AAOMS office anesthesia evaluation');
 {const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});await c.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','colleague')}catch(e){};window.__clip='';try{navigator.clipboard.writeText=async t=>{window.__clip=t}}catch(e){}});
  const p=await c.newPage();p.on('pageerror',e=>{fail++;fails.push('v3.58 pageerror: '+e.message)});await p.route(/^https?:\/\//,localOnly);await p.goto(await persistURL());await p.waitForSelector('#in-q');const X=(f,a)=>p.evaluate(f,a);
  await X(()=>{view('emergency');document.getElementById('ready').open=true});
  ok(/No drills logged · 0 of 4 in 12 months \(AAOMS minimum\) · drill due/.test(await p.locator('#rd-sum').innerText()),'Drill count shows 0 of 4 and a reminder before any drill');
  ok(await X(()=>{const d=Date.now(),a=[0,40,100,200,400].map(k=>({t0:d-k*864e5,end:d-k*864e5+60000,n:3,t911:null,c:[]}));localStorage.setItem('oms_compass_drill_log',JSON.stringify(a));return /4 of 4 in 12 months/.test(drillFreq())&&!/drill due/.test(drillFreq())&&/drill due/.test(drillFreq(d+95*864e5))}),'12-month count ignores older drills; reminder only after 90 days');
  await X(()=>{rdRender();document.getElementById('ready').open=true});
  ok(await X(()=>!localStorage.getItem('oms_compass_equip')&&!localStorage.getItem('oms_compass_certs')&&!Object.keys(localStorage).some(k=>k.startsWith('oms_compass_ems_'))),'Nothing new stored before use');
  await p.click('#rd-drills [data-db="edit"] >> nth=0');await p.waitForSelector('#db-form');
  await p.selectOption('#db-sc','Anaphylaxis');await p.selectOption('#db-loc','Waiting room');await p.fill('#db-a','Opened airway, O2 on');await p.fill('#db-cr','Mrs. Smith slow to start');await p.click('[data-db="save"]');
  ok(await X(()=>!JSON.parse(localStorage.getItem('oms_compass_drill_log'))[0].db&&/Not saved/.test(document.getElementById('db-msg').textContent)),'Debrief with a patient-like name is not saved');
  await p.fill('#db-cr','Epi drawn up late');await p.fill('#db-im','Pre-label the epi kit');await p.click('[data-db="save"]');
  ok(await X(()=>{const db=JSON.parse(localStorage.getItem('oms_compass_drill_log'))[0].db;return db.sc==='Anaphylaxis'&&db.loc==='Waiting room'&&db.a==='Opened airway, O2 on'&&db.im==='Pre-label the epi kit'&&!document.getElementById('db-form')}),'Debrief saved with the drill: scenario, room, role action, critique, plan');
  ok(/Scenario: Anaphylaxis, Waiting room/.test(await p.locator('#rd-drills').innerText()),'Logbook shows the debrief');
  await p.fill('#rd-name','Epinephrine 1 mg/mL');await p.fill('#rd-exp','2030-01');await p.selectOption('#rd-cat','vaso');await p.click('[data-rd="cadd"]');
  await p.fill('#rd-name','Naloxone');await p.fill('#rd-exp','2030-02');await p.click('[data-rd="cadd"]');
  await p.selectOption('[data-rd-k="1"]','opi');
  ok(await X(()=>{const c=cart();return c.items[0].k==='vaso'&&c.items[1].k==='opi'}),'Cart items take a drug category when added or later');
  await p.click('[data-rd="dna"]');ok(await X(()=>cart().na===true&&/2 of 13 \(dantrolene N\/A\)/.test(document.getElementById('rd-dc').textContent)),'Category count and dantrolene N/A');
  await p.click('[data-eq="bp"]');await p.click('[data-eq="temp"]');await p.click('[data-eq="temp"]');await p.click('[data-eq-check]');
  ok(await X(()=>{const e=eqData();return e.s.bp==='ok'&&e.s.temp==='na'&&e.checks.length===1&&/1 present, 1 N\/A/.test(document.getElementById('eq-sum').textContent)}),'Equipment rows cycle present / N/A; dated check logged');
  await p.click('[data-eq="bp"]');await p.click('[data-eq="bp"]');ok(await X(()=>!eqData().s.bp),'Third tap returns a row to not checked');await p.click('[data-eq="bp"]');
  const ymo=o=>X(o=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()+o);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')},o);
  for(const[n,t,o]of[['Dr. Lee','ACLS',12],['Assistant 1','BLS',0],['Front desk','BLS',-1],['Assistant 2','DAANCE',24]]){await p.fill('#ct-name',n);await p.selectOption('#ct-type',t);await p.fill('#ct-exp',await ymo(o));await p.click('[data-ct="add"]')}
  const cl=await p.locator('#ct-list').innerText();
  ok(/Front desk[\s\S]*Expired/.test(cl)&&/Assistant 1[\s\S]*within 60 days/.test(cl)&&/Dr\. Lee[\s\S]*Valid through/.test(cl),'Certifications: expired, due within 60 days, valid');
  ok(await X(()=>{const a=dueItems();return a.includes('1 certification expired')&&a.includes('1 certification expiring within 60 days')}),'Home due line counts expired and soon-expiring certifications');
  await p.fill('#ct-name','Mrs. Jones');await p.fill('#ct-exp','2030-01');await p.click('[data-ct="add"]');ok(await X(()=>ctData().p.length===4&&/Not saved/.test(document.getElementById('ct-msg').textContent)),'Patient-like certification name is refused');
  await p.fill('#ct-oae',await ymo(-60));await p.locator('#ct-oae').dispatchEvent('change');ok(await X(()=>ctData().oae&&dueItems().includes('office anesthesia evaluation due soon')),'OAE date: due soon near the 5-year mark');
  await p.fill('#pr-ems','Rear door, elevator B');await p.locator('#pr-ems').dispatchEvent('change');await p.fill('[data-tm="c"]','Front desk');await p.locator('[data-tm="c"]').dispatchEvent('change');
  await p.click('[data-sr="drill"]');await p.click('.sr-top [data-sr="911"]');await p.waitForSelector('#sr-script');
  ok(/EMS entry: Rear door, elevator B/.test(await p.locator('#sr-script').innerText()),'911 script shows the EMS entry');
  await X(()=>{window.print=()=>{window.__printed=document.getElementById('rd-print').innerHTML}});await X(()=>{document.querySelector('[data-pst="print"]').click()});
  ok(await X(()=>/EMS entry: <b>Rear door, elevator B<\/b>/.test(window.__printed)&&/Meets EMS: <b>Front desk<\/b>/.test(window.__printed)),'Posters show the EMS entry and who meets EMS');
  await X(()=>{window.__printed='';document.querySelector('[data-rd="print"]').click()});
  ok(await X(()=>{const h=window.__printed;return /Drug categories/.test(h)&&/Opioid reversal<\/td><td>Naloxone/.test(h)&&/N\/A: no triggering agents used/.test(h)&&/Equipment checklist/.test(h)&&/Team certifications/.test(h)&&/Not an official AAOMS form/.test(h)&&/of 4 in 12 months/.test(h)&&/Pre-label the epi kit/.test(h)}),'Binder record: drill count, debrief, drug categories, equipment, certifications, AAOMS label');
  await X(()=>{document.querySelector('[data-rd="copy"]').click()});ok(/DRUG CATEGORIES/.test(await X(()=>window.__clip))&&/TEAM CERTIFICATIONS/.test(await X(()=>window.__clip)),'Copied text includes the new sections');
  ok(await X(()=>{const r=bkParse(JSON.stringify(bkFile()));return !r.err&&r.d.equip.s.temp==='na'&&r.d.certs.p.length===4&&r.d.cart.na===true&&r.d.cart.items[0].k==='vaso'&&r.d.office.ems.own==='Rear door, elevator B'&&r.d.drills.some(x=>x.db&&x.db.sc==='Anaphylaxis')}),'Backup carries debriefs, categories, equipment, certifications and EMS entry');
  ok(await X(()=>{const bad=f=>{const o=bkFile();f(o.data);return !!bkParse(JSON.stringify(o)).err};return bad(d=>d.cart.items[0].k='zzz')&&bad(d=>d.equip.s.bp='yes')&&bad(d=>d.certs.p[0].t='XYZ')&&bad(d=>d.drills[0].db={zz:'1'})&&bad(d=>{const r=d.drills.find(x=>x.db);r.db.sc='Mrs. Smith free text'})&&bad(d=>d.certs.p[0].x='2026-13')&&bad(d=>d.certs.oae=['2026-01'])&&bad(d=>{d.certs.p[0].n='Mrs. Jones'})}),'Backup rejects bad categories, equipment states, certification types, debrief fields and patient-like names');
  ok(await X(()=>{const o=bkFile();['equip','certs'].forEach(k=>delete o.data[k]);delete o.data.office.ems;delete o.data.cart.na;return !bkParse(JSON.stringify(o)).err}),'Older backups without the new sections still restore');
  ok(await X(()=>{const r=bkParse(JSON.stringify(bkFile()));['oms_compass_equip','oms_compass_certs','oms_compass_ems_own'].forEach(k=>localStorage.removeItem(k));const pl=bkPlan(r.d);bkApply(r.d);return pl.equip&&pl.certs===4&&pl.ems===1&&eqData().s.temp==='na'&&ctData().p.length===4&&emsEntry()==='Rear door, elevator B'}),'Restore fills empty equipment, certifications and EMS entry');
  ok(await X(()=>{const r=bkParse(JSON.stringify(bkFile()));localStorage.setItem('oms_compass_equip',JSON.stringify({s:{bp:'na'},checks:[1]}));const c=cart();c.items.forEach(i=>delete i.k);cartSave(c);const pl=bkPlan(r.d);bkApply(r.d);const e=eqData();return e.s.bp==='na'&&e.s.temp==='na'&&e.checks.length===2&&cart().items[0].k==='vaso'&&pl.cats===2&&pl.equip>=2}),'Restore merges missing equipment rows, check dates and drug categories without overwriting local values');
  ok(await X(()=>Object.keys(localStorage).every(k=>['omsCompassAck','oms_compass_practice_mode','oms_compass_drill_log','oms_compass_cart','oms_compass_equip','oms_compass_certs','oms_compass_ems_own','oms_compass_team','oms_compass_sos_run','oms_compass_recents'].includes(k))&&sessionStorage.length===0),'Storage holds only settings and office records');
  await c.close()}
 {const c=await browser.newContext({viewport:{width:320,height:700},isMobile:true,hasTouch:true,deviceScaleFactor:1});await c.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_certs',JSON.stringify({p:[{n:'A very long staff role name here',t:'DAANCE',x:'2030-01'}],oae:'2025-01',sim:''}));localStorage.setItem('oms_compass_cart',JSON.stringify({items:[{n:'Epinephrine 1 mg/mL ampule, long label',x:'2030-01',k:'arrest'}],checks:[]}));localStorage.setItem('oms_compass_drill_log',JSON.stringify([{t0:Date.now()-864e5,end:Date.now()-864e5+60000,n:3,t911:null,c:[]}]))}catch(e){}});
  const p=await c.newPage();await p.route(/^https?:\/\//,localOnly);await p.goto(FILE);await p.waitForSelector('#in-q');await p.evaluate(()=>{view('emergency');S.dbEdit=drills()[0].t0;rdRender();document.getElementById('ready').open=true});await p.waitForTimeout(30);
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),'v3.58 readiness at 320 px: no sideways scroll');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#ready select')].every(e=>e.getBoundingClientRect().height>=44)),'v3.58 readiness at 320 px: selects at least 44 px tall');
  await c.close()}

 console.log('52. v3.59.0: crash-cart vial strengths shown as mL on the SOS cards');
 {const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});await c.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','colleague')}catch(e){}});
  const p=await c.newPage();p.on('pageerror',e=>{fail++;fails.push('v3.59 pageerror: '+e.message)});await p.route(/^https?:\/\//,localOnly);await p.goto(await persistURL());await p.waitForSelector('#in-q');const X=(f,a)=>p.evaluate(f,a);
  /* Helpers in the page: set the cart's linked vials, the weight and age, then read one card's steps as text. */
  await X(()=>{window.__setCart=items=>cartSave({items:items.map((v,i)=>typeof v==='string'?{n:'Item '+i,x:'2030-01',v}:v),checks:[],na:false});
   window.__st=(id,wt,age,kid)=>{const w=S.wt,pf=S.pf;S.wt=wt;S.pf=age==null?{}:{age:String(age)};try{const e=EMS.find(x=>x.id===id),pd=PEDS[id];const st=(kid&&pd&&typeof pd!=='string'?pd:e).steps();const d=document.createElement('div');d.innerHTML=st.join('\n');return d.textContent}finally{S.wt=w;S.pf=pf}}});
  ok(await X(()=>{__setCart([{n:'Epinephrine',x:'2030-01'}]);const a=EMS.map(e=>{const w=S.wt;S.wt=70;try{return e.steps().join('|')}finally{S.wt=w}}).join('#');return !/class="vol"/.test(a)}),'No linked vial: no card step changes');
  ok(await X(()=>{__setCart(['epi1','epi01']);return /1 mg IV\/IO q3–5 min \(= 10 mL of your 0\.1 mg\/mL\)/.test(__st('arrest',70))&&/0\.5 mg \(max\) \(= 0\.5 mL of your 1 mg\/mL; use a 1 mL syringe\)/.test(__st('anaph',70))}),'Epinephrine: IV/IO arrest from 0.1 mg/mL, IM anaphylaxis from 1 mg/mL');
  ok(await X(()=>{__setCart(['epi1']);const a=__st('arrest',70);return /No 0\.1 mg\/mL syringe on your cart list; no volume shown/.test(a)&&!/mL of your 1 mg\/mL/.test(a)}),'Only 1 mg/mL on the cart: no IV push volume, and the step says why');
  ok(await X(()=>{__setCart(['epi01']);return /No 1 mg\/mL epinephrine on your cart list/.test(__st('anaph',70))&&!/mL of your 0\.1/.test(__st('anaph',70))}),'Only 0.1 mg/mL on the cart: no IM volume');
  ok(await X(()=>{__setCart(['mdz1']);const a=__st('seizure',70);__setCart(['mdz5']);const b=__st('seizure',70),k=__st('seizure',12);return /No 5 mg\/mL midazolam on your cart list/.test(a)&&!/10 mL of your 1 mg/.test(a)&&/10 mg IM \(= 2 mL of your 5 mg\/mL\)/.test(b)&&/2\.4 mg \(= 0\.48 mL of your 5 mg\/mL; use a 1 mL syringe; split between nostrils\) intranasal/.test(k)}),'Midazolam IM and intranasal use 5 mg/mL only');
  ok(await X(()=>{__setCart(['atr005']);const a=__st('brady',70);__setCart(['atr1']);const k=__st('brady',10,2,1);__setCart(['atr01']);const k2=__st('brady',10,2,1);return !/20 mL/.test(a)&&/no volume shown/.test(a)&&/Use the 0\.1 mg\/mL syringe/.test(k)&&/0\.2 mg \(= 2 mL of your 0\.1 mg\/mL\)/.test(k2)}),'Atropine: 0.05 mg/mL never on adult steps, 1 mg/mL never on pediatric steps');
  ok(await X(()=>{__setCart(['atr01','atr04']);return /Two strengths on your cart list: check the vial label/.test(__st('brady',70))}),'Two strengths fit one step: no volume');
  ok(await X(()=>[mlFmt(1),mlFmt(0.125),mlFmt(0.5),mlFmt(7.5),mlFmt(15.6),mlFmt(10)].join()==='1,0.13,0.5,7.5,16,10'),'Volumes: no trailing zero, 0.01 / 0.1 / whole-mL steps');
  ok(await X(()=>{__setCart(['sux20']);return /150 mg \(max\) \(= 7\.5 mL of your 20 mg\/mL; large volume: split between two sites\) IM/.test(__st('lspasm',70))}),'IM over 3 mL (adult): split between two sites');
  ok(await X(()=>{__setCart(['sux20']);return /40 mg \(= 2 mL of your 20 mg\/mL\) IM/.test(__st('lspasm',10,2,1))&&/60 mg \(= 3 mL of your 20 mg\/mL; large volume: split between two sites\) IM/.test(__st('lspasm',15,3,1))}),'IM over 2 mL (child): split between two sites');
  ok(await X(()=>{__setCart(['nlx04']);return /0\.4–2 mg IV \(= 1–5 mL of your 0\.4 mg\/mL; if IM, split between two sites\)/.test(__st('resp',70))}),'Naloxone 2 mg from 0.4 mg/mL: split note for IM');
  ok(await X(()=>{__setCart(['amd50','lzp4','dzp5']);const t=__st('tachy',70),s=__st('seizure',70);return /150 mg IV over 10 min \(= 3 mL of your 50 mg\/mL; in 100 mL D5W, over 10 min\)/.test(t)&&/4 mg \(max\) \(= 1 mL of your 4 mg\/mL; then dilute with an equal volume/.test(s)&&/10 mg \(max\) \(= 2 mL of your 5 mg\/mL; do not dilute\)/.test(s)}),'Amiodarone and lorazepam diluted; diazepam not');
  ok(await X(()=>{__setCart(['eph5','phn100']);const a=__st('hypobp',70);__setCart(['eph50','phn10']);const b=__st('hypobp',70);__setCart([]);const n=__st('hypobp',70);
   return /5–10 mg IV bolus \(= 1–2 mL of your 5 mg\/mL ready-to-use; do not dilute\)/.test(a)&&!/must be diluted: 1 mL/.test(a)&&/40–100 mcg IV bolus \(= 0\.4–1 mL of your 100 mcg\/mL ready-to-use; do not dilute; use a 1 mL syringe\)/.test(a)
    &&/= 1–2 mL of your 50 mg\/mL, diluted to 5 mg\/mL/.test(b)&&/must be diluted: 1 mL \+ 9 mL saline/.test(b)&&/never give 10 mg\/mL straight/.test(b)&&/must be diluted: 1 mL \+ 9 mL saline/.test(n)}),'Must-dilute vials keep the recipe and give mL of the diluted solution; ready-to-use vials say do not dilute');
  ok(await X(()=>{__setCart(['ryx']);const a=__st('mh',70);__setCart([]);const n=__st('mh',70);__setCart(['ryx','dntd']);const both=__st('mh',70);
   return /Ryanodex \(250 mg vial\): 1 vial for the first dose \(3\.5 mL of 50 mg\/mL\)/.test(a)&&/never turns clear/.test(a)&&!/Shake until clear/.test(a)&&/push into a running IV line, then flush/.test(a)&&/No extra mannitol needed/.test(a)
    &&/Dantrium \(20 mg vial\): 9 vials/.test(n)&&/Shake until clear/.test(n)&&!/Ryanodex \(250/.test(n)&&/Check the vial in hand: Ryanodex 250 mg takes 5 mL water/.test(n)&&/Check the vial in hand/.test(a)&&/Ryanodex \(250/.test(both)&&/Dantrium \(20 mg/.test(both)}),'MH: Ryanodex lines when linked; Dantrium text otherwise; the vial check line always');
  ok(await X(()=>{__setCart(['glk1','hc50']);return /1–5 mg IV \(= 1–5 mL of your 1 mg\/mL; after mixing; 1–5 kits\)/.test(__st('anaph',70))&&/25 mg \(= 0\.5 mL of your 50 mg\/mL; after mixing; use a 1 mL syringe\)/.test(__st('adrenal',10,2,1))}),'Glucagon kit and Solu-Cortef: volumes after mixing, kit count');
  ok(await X(()=>{__setCart([{n:'Old epi',x:'2020-01',v:'epi01'}]);return /listed as expired, 2020-01/.test(__st('arrest',70))}),'Expired linked item: volume flagged as expired');
  ok(await X(()=>{__setCart([{n:'Old Ryanodex',x:'2020-01',v:'ryx'}]);return /Ryanodex \(250 mg vial\) \(listed as expired, 2020-01\)/.test(__st('mh',70))&&/1 vial for the first dose \(0\.5 mL of 50 mg\/mL; use a 1 mL syringe\)/.test(__st('mh',10))}),'MH: expired Ryanodex flagged; small volume gets the 1 mL syringe note');
  ok(await X(()=>{__setCart(['sux20','glk1']);return /7–35 mg \(= 0\.35–1\.8 mL of your 20 mg\/mL; use a 1 mL syringe\) IV/.test(__st('lspasm',70))&&/; 1 kit\)/.test(__st('anaph',20,5))}),'A range crossing 1 mL gets the syringe note; one kit is "1 kit"');
  ok(await X(()=>{__setCart(['sux20']);return /0\.15–0\.2 mL\/kg, max 7\.5 mL of your 20 mg\/mL; over 3 mL: split between two sites\) IM/.test(__st('lspasm',null))&&/0\.2 mL\/kg, max 7\.5 mL of your 20 mg\/mL; over 2 mL: split between two sites\) IM/.test(__st('lspasm',null,2,1))}),'No weight: IM per-kg volumes keep the split note');
  ok(await X(()=>{__setCart(['atr1']);return /Use the 0\.1 mg\/mL syringe/.test(__st('lspasm',null,2,1))}),'Pediatric laryngospasm with no weight: atropine strength rule still applies');
  ok(await X(()=>{__setCart(['epi1']);VOL.poster=true;const w=S.wt;S.wt=null;try{return /= 0\.01 mL\/kg, max 0\.5 mL/.test(EMS.find(e=>e.id==='anaph').steps().join(' '))}finally{S.wt=w;VOL.poster=false}}),'Posters keep the approved anaphylaxis volume text');
  ok(await X(()=>{__setCart([]);const a=__st('seizure',10,2,1),b=__st('lspasm',10,2,1);return /diazepam 1\.5–2 mg/.test(a)&&/propofol 5 mg/.test(b)}),'Small pediatric doses show one decimal under 10 mg');
  ok(await X(()=>{__setCart([]);const h1=EMS.map(rvHash).join();__setCart(['epi1','epi01','ryx','mdz5','sux20']);return EMS.map(rvHash).join()===h1}),'Linking vials never resets a protocol review');
  ok(await X(()=>{__setCart(['epi01']);const w=S.wt;S.wt=null;try{return /\(0\.01 mg\/kg; max 1 mg\) <span class="vol">\(= 0\.1 mL\/kg, max 10 mL of your 0\.1 mg\/mL\)/.test(PEDS.arrest.steps().join(' '))}finally{S.wt=w}}),'No weight: mL/kg with the cap');
  await X(()=>{__setCart([]);view('emergency');document.getElementById('ready').open=true});
  await p.fill('#rd-name','Epinephrine syringe');await p.fill('#rd-exp','2030-03');await p.selectOption('#rd-vial','epi01');await p.click('[data-rd="cadd"]');
  ok(await X(()=>cart().items[0].v==='epi01'&&/= 10 mL of your 0\.1 mg\/mL/.test(document.getElementById('em-arrest').textContent)&&!!document.querySelector('#em-arrest .vol-note')),'Adding an item with a vial strength updates the SOS cards at once');
  await p.selectOption('[data-rd-v="0"]','');ok(await X(()=>!cart().items[0].v&&!/mL of your/.test(document.getElementById('em-arrest').textContent)&&!document.querySelector('#em-arrest .vol-note')),'Unlinking a vial restores the card');
  await p.selectOption('[data-rd-v="0"]','epi01');
  ok(await X(()=>{const r=bkParse(JSON.stringify(bkFile()));return !r.err&&r.d.cart.items[0].v==='epi01'}),'Backup carries the linked strength');
  ok(await X(()=>{const o=bkFile();o.data.cart.items[0].v='epi2';const o2=bkFile();o2.data.cart.items[0].c='1';return !!bkParse(JSON.stringify(o)).err&&!!bkParse(JSON.stringify(o2)).err}),'Backup refuses an unknown strength or a typed concentration');
  ok(await X(()=>{const r=bkParse(JSON.stringify(bkFile()));const c=cart();delete c.items[0].v;cartSave(c);const pl=bkPlan(r.d);bkApply(r.d);return pl.vials===1&&/1 vial strength/.test(bkPlanText(pl))&&cart().items[0].v==='epi01'}),'Restore fills a missing strength and counts it');
  await X(()=>{window.print=()=>{window.__printed=document.getElementById('rd-print').innerHTML}});await X(()=>{document.querySelector('[data-pst="print"]').click()});
  ok(await X(()=>{const h=window.__printed;return /= 10 mL of your 0\.1 mg\/mL/.test(h)&&/reprint if your cart stock changes/.test(h)&&!/mL\/kg of your/.test(h)}),'Posters: fixed-dose volumes and the reprint line, never mL/kg');
  await X(()=>{window.__printed='';document.querySelector('[data-rd="print"]').click()});ok(await X(()=>/Epinephrine 0\.1 mg\/mL \(10 mL syringe\)/.test(window.__printed)),'Binder printout lists the linked strength');
  ok(await X(()=>Object.keys(localStorage).every(k=>['omsCompassAck','oms_compass_practice_mode','oms_compass_cart','oms_compass_recents'].includes(k))&&!/"c":/.test(localStorage.getItem('oms_compass_cart'))),'Only the cart list stores the strength, as an ID');
  await c.close()}

 console.log('53. v3.60.0: guided office setup and calendar reminders');
 {const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});await c.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','colleague')}catch(e){}});
  const p=await c.newPage();p.on('pageerror',e=>{fail++;fails.push('v3.60 pageerror: '+e.message)});await p.route(/^https?:\/\//,localOnly);await p.goto(await persistURL());await p.waitForSelector('#in-q');const X=(f,a)=>p.evaluate(f,a);
  ok(await X(()=>suDone()===0&&suSteps().length===7&&!!document.getElementById('su-home')&&/0 of 7 steps/.test(document.getElementById('su-home').textContent)),'New office: Home shows the setup line with 0 of 7 steps');
  await p.click('[data-suh="go"]');
  ok(await X(()=>S.view==='emergency'&&document.getElementById('ready').open&&/Set up your office · 0 of 7 done/.test(document.getElementById('su').textContent)),'Setup line opens SOS with Readiness open at the checklist');
  await p.click('[data-su="pr-name"]');ok(await X(()=>document.activeElement&&document.activeElement.id==='pr-name'),'Go focuses the step\'s field');
  await p.fill('#pr-name','Harbor Oral Surgery');await p.press('#pr-name','Tab');await p.waitForTimeout(30);
  ok(await X(()=>/1 of 7 done/.test(document.getElementById('su').textContent)&&!!prData().n),'Saving the practice name ticks step 1 without a reload');
  await X(()=>{window.__b=document.querySelector('[data-su="rd-name"]');document.getElementById('pr-name').dispatchEvent(new Event('change',{bubbles:true}))});await p.waitForTimeout(30);ok(await X(()=>window.__b.isConnected),'A saved edit updates the checklist in place (its buttons stay put for the tap)');
  await p.click('[data-su="sosrun"]');ok(await X(()=>{const r=document.getElementById('sosrun').getBoundingClientRect();return r.top<window.innerHeight&&r.bottom>0}),'First-drill step scrolls to the drill button');
  await X(()=>{home()});ok(await X(()=>/1 of 7 steps/.test(document.getElementById('su-home').textContent)),'Home line counts done steps');
  await p.click('[data-suh="hide"]');ok(await X(()=>{home();return !document.getElementById('su-home')}),'Not now hides the Home line for this session');
  ok(await X(()=>{S.suHide=false;localStorage.setItem('oms_compass_staff','1');let r;try{r=suHomeHTML()===''}finally{localStorage.removeItem('oms_compass_staff')}return r&&suHomeHTML()!==''}),'Staff view never shows the setup line');
  /* Fill every step from records, then the checklist reports done and Home stays quiet. */
  await X(()=>{setOwnPh('6175550100');LS.set(AD_KEY+sosSite(),'1 Main St, Boston');tmSave({a:'Dr. Lee',d:'',c:'',r:''});cartSave({items:[{n:'Epinephrine 1 mg/mL',x:'2030-03'},{n:'Old naloxone',x:'2020-01'}],checks:[],na:false});
   ctSave({p:[{n:'Front desk',t:'BLS',x:'2030-05'}],oae:'2026-01',sim:''});const s={};EQ_IDS.forEach(k=>s[k]='ok');eqSave({s,checks:[]});
   {const t0=new Date(2026,11,10).getTime();LS.set(DL_KEY,JSON.stringify([{t0,end:t0+6e5,n:4,t911:null,c:[]}]))}});
  ok(await X(()=>{home();return suDone()===7&&!document.getElementById('su-home')}),'All seven steps done: no Home line');
  ok(await X(()=>{view('emergency');return /Office setup complete/.test(document.getElementById('su').textContent)&&!!document.querySelector('#su [data-pst="print"]')&&!!document.querySelector('#su [data-ics="save"]')}),'Completed setup keeps posters and reminders one tap away');
  ok(await X(()=>{const ev=icsEvents(new Date(2026,11,20).getTime()),f=x=>ev.find(v=>v.t.includes(x));
   return f('Epinephrine').d==='2030-02-01'&&f('Old naloxone').d==='2026-12-20'&&/expired 2020-01/.test(f('Old naloxone').t)&&f('BLS for Front desk').d==='2030-04-02'&&f('Office anesthesia evaluation due 2031-01').d==='2030-12-03'&&f('Emergency drill').rr==='FREQ=DAILY;INTERVAL=90;COUNT=8'&&f('Crash cart and equipment check').d==='2027-01-01'&&f('Crash cart and equipment check').rr==='FREQ=MONTHLY;BYMONTHDAY=1;COUNT=24'&&/not an AAOMS requirement/.test(f('Crash cart and equipment check').x)&&f('Emergency drill').d===dAdd(ymd(drills()[0].t0),90)}),'Reminder dates follow the app\'s own warning windows; past dates move to today');
  ok(await X(()=>icsEvents(new Date(2027,0,1).getTime()).find(v=>v.id==='check').d==='2027-01-01'),'On the 1st, the monthly check starts that day');
  ok(await X(()=>{const t0=new Date(2026,2,15).getTime(),v={by:'Dr. Lee',r:{}};EMS.slice(0,2).forEach(e=>v.r[e.id]={d:t0,by:'Dr. Lee',h:rvHash(e)});rvSave(v);const ev=icsEvents(new Date(2026,11,20).getTime()).filter(x=>x.id.startsWith('rv-'));return ev.length===1&&/2 cards/.test(ev[0].t)&&ev[0].d==='2027-02-13'}),'SOS reviews due on the same day share one reminder, 30 days ahead');
  ok(await X(()=>{const t=icsText(new Date(2026,11,20).getTime()),ls=t.split('\r\n');const enc=new TextEncoder();return t.startsWith('BEGIN:VCALENDAR\r\n')&&t.endsWith('END:VCALENDAR\r\n')&&ls.every(l=>enc.encode(l).length<=75)&&!/[^\r]\n/.test(t)&&/SUMMARY:Crash cart: Epinephrine 1 mg\/mL expires end of 2030-03/.test(t)&&/X-WR-CALNAME:Harbor Oral Surgery · OMS Compass readiness/.test(t)&&(t.match(/BEGIN:VEVENT/g)||[]).length===(t.match(/END:VEVENT/g)||[]).length}),'Calendar file is valid: CRLF lines folded at 75 bytes, balanced events');
  ok(await X(()=>icsEsc('a,b;c\\d\ne\rf')==='a\\,b\\;c\\\\d\\ne\\nf'),'Calendar text escapes commas, semicolons, backslashes and new lines');
  ok(await X(()=>{window.__ics='';const o=URL.createObjectURL;URL.createObjectURL=b=>{b.text().then(x=>window.__ics=x);return 'blob:x'};try{return icsSave()}finally{URL.createObjectURL=o}}),'Add reminders saves the file');
  await p.waitForTimeout(30);ok(await X(()=>/BEGIN:VEVENT/.test(window.__ics)&&/with \d+ reminders/.test(S.icsMsg)),'Saved file holds the reminders and the message counts them');
  ok(await X(()=>{const c=cart();c.items.push({n:'Epinephrine 1 mg/mL',x:'2030-03'});cartSave(c);const ids=icsEvents().map(v=>v.id);c.items.pop();cartSave(c);return new Set(ids).size===ids.length}),'Two identical cart items still get distinct calendar IDs');
  ok(await X(()=>{const p=prData();localStorage.setItem('oms_compass_practice',JSON.stringify({n:'Patient DOB 01/02/1990'}));const r=icsSave();prSave(p);return r===false&&/practice name/.test(S.icsMsg)}),'Reminders refuse a practice name that looks like a patient detail');
  ok(await X(()=>{const c=cart();c.items.push({n:'DOB 01/02/1990',x:'2030-01'});cartSave(c);const r=icsSave();const c2=cart();c2.items.pop();cartSave(c2);return r===false&&/^Not saved/.test(S.icsMsg)}),'Reminders refuse text that looks like a patient detail');
  ok(await X(()=>Object.keys(localStorage).every(k=>['omsCompassAck','oms_compass_practice_mode','oms_compass_practice','compass-office-ph','oms_compass_team','oms_compass_cart','oms_compass_certs','oms_compass_equip','oms_compass_drill_log','oms_compass_sos_review','oms_compass_recents'].includes(k)||k.startsWith('oms_compass_addr')||k.startsWith(AD_KEY))),'The setup steps and reminders store nothing new: only the existing office records');
  await X(()=>{localStorage.removeItem('oms_compass_equip');S.suHide=false;home()});ok(await X(()=>!!document.getElementById('su-home')),'Setup line back once a step is undone');
  await p.click('[data-suh="off"]');ok(await X(()=>!document.getElementById('su-home')&&localStorage.getItem('oms_compass_setup_hide')==='1'),'Don\'t show again hides the line and saves only the switch');
  await p.reload();await p.waitForSelector('#in-q');ok(await X(()=>!document.getElementById('su-home')),'Don\'t show again lasts after the app is reopened');
  await X(()=>{view('emergency');document.getElementById('ready').open=true});await p.click('#su [data-suh="home"]');
  ok(await X(()=>localStorage.getItem('oms_compass_setup_hide')===null&&/Don’t show this checklist on Home/.test(document.getElementById('su').textContent)&&(home(),!!document.getElementById('su-home'))),'The checklist turns the Home line back on');
  await X(()=>{view('emergency');document.getElementById('ready').open=true});  await p.click('#su [data-suh="home"]');ok(await X(()=>localStorage.getItem('oms_compass_setup_hide')==='1'&&(home(),!document.getElementById('su-home'))&&(view('emergency'),document.getElementById('ready').open=true,true)),'The checklist can also turn the Home line off');
  await p.click('#su [data-suh="home"]');ok(await X(()=>document.activeElement&&document.activeElement.getAttribute('data-suh')==='home'&&localStorage.getItem('oms_compass_setup_hide')===null),'Focus stays on the toggle after it redraws');
  ok(await X(()=>!JSON.stringify(bkFile()).includes('setup_hide')),'The switch is a device setting, never in the backup');
  await c.close()}
 {const c=await browser.newContext({viewport:{width:320,height:700},isMobile:true,hasTouch:true,deviceScaleFactor:1});await c.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','colleague')}catch(e){}});
  const p=await c.newPage();await p.route(/^https?:\/\//,localOnly);await p.goto(FILE);await p.waitForSelector('#in-q');
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),'v3.60 Home setup line at 320 px: no sideways scroll');
  await p.evaluate(()=>{view('emergency');document.getElementById('ready').open=true});await p.waitForTimeout(30);
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1&&[...document.querySelectorAll('#su button')].every(b=>b.getBoundingClientRect().height>=44)),'v3.60 setup checklist at 320 px: no sideways scroll, buttons at least 44 px');
  await c.close()}

 console.log('54. v3.61.0: starter crash-cart list (review batch 16)');
 {const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});await c.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','colleague')}catch(e){}});
  const p=await c.newPage();p.on('pageerror',e=>{fail++;fails.push('v3.61 pageerror: '+e.message)});await p.route(/^https?:\/\//,localOnly);await p.goto(await persistURL());await p.waitForSelector('#in-q');const X=(f,a)=>p.evaluate(f,a);
  await X(()=>{view('emergency');document.getElementById('ready').open=true});
  ok(await X(()=>!!document.querySelector('[data-st="start"]')&&/Not an official AAOMS list/.test(document.getElementById('rd-start').textContent)),'Empty cart offers Start from a list, labeled not an official AAOMS list');
  const h0=await X(()=>EMS.map(rvHash).join());
  await p.click('[data-st="start"]');
  ok(await X(()=>{const c=cart();return c.items.length===15&&c.items.every(i=>!i.x&&!i.v)&&/13 of 13/.test(document.getElementById('rd-dc').textContent)}),'Starter adds 15 items, every AAOMS category tagged, no strengths or expiry months');
  ok(await X(()=>{const n=cart().items.map(i=>i.n);return n.includes('Ephedrine')&&n.includes('Labetalol (hydralazine if asthmatic)')&&n.includes('Diphenhydramine')&&n.includes('Sterile water, no preservative (for dantrolene)')&&cart().items.find(i=>i.n==='Ephedrine').k==='vaso'}),'Starter names: ephedrine as vasopressor, diphenhydramine, labetalol with the asthma note, sterile water');
  ok(await X(()=>!document.querySelector('[data-st="start"]')&&!!document.querySelector('[data-st="more"]')&&/No expiry entered/.test(document.getElementById('rd-cart').textContent)),'Start button gone; the optional second button appears; items show No expiry entered');
  ok(await X(()=>{const a=EMS.map(e=>{const w=S.wt;S.wt=70;try{return e.steps().join('|')}finally{S.wt=w}}).join('#');return !/class="vol"/.test(a)}),'No starter item changes an SOS card (no strengths linked)');
  ok(await X(()=>EMS.map(rvHash).join())===h0,'Protocol reviews stay valid after the starter list');
  await p.click('[data-st="more"]');
  ok(await X(()=>{const n=cart().items.map(i=>i.n);return n.length===26&&n.includes('EpiPen Jr 0.15 mg auto-injector')&&n.includes('Oral glucose gel')&&!document.querySelector('[data-st="more"]')}),'Second button adds the 11 other SOS-card drugs once, then hides');
  ok(await X(()=>{const c=cart();['Glucagon','Adenosine'].forEach(n=>c.items.splice(c.items.findIndex(i=>i.n===n),1));c.items.push({n:'glucagon',x:'2030-01'});cartSave(c);rdRender();return /\(1\)/.test(document.querySelector('[data-st="more"]').textContent)}),'Second button counts only the missing names');
  await p.click('[data-st="more"]');ok(await X(()=>{const n=cart().items.map(i=>i.n.toLowerCase());return n.filter(x=>x==='glucagon').length===1&&n.includes('adenosine')&&n.length===26}),'Second button adds only the missing names; a name already there (any case) is not added twice');
  ok(await X(()=>{S.rdDel=0;rdRender();const c=cart();c.items.splice(c.items.findIndex(i=>i.n==='Adenosine'),1);cartSave(c);rdRender();document.querySelector('[data-st="more"]').click();return S.rdDel===null}),'Starter buttons clear a half-tapped Remove');
  ok(await X(()=>/MHAUS minimum stock: 36 Dantrium or Revonto 20 mg vials, or 3 Ryanodex 250 mg vials/.test(document.getElementById('rd-dcw').textContent)),'A dantrolene item shows the MHAUS minimum stock');
  ok(await X(()=>/including succinylcholine/.test(document.querySelector('[data-rd="dna"]').textContent)&&!document.getElementById('rd-mhw')),'N/A button names succinylcholine; no warning before N/A');
  await p.click('[data-rd="dna"]');
  ok(await X(()=>cart().na===true&&/MHAUS \(2018\).*within 10 minutes/.test(document.getElementById('rd-mhw').textContent)),'Marking dantrolene N/A with succinylcholine on the list warns, and still records N/A');
  ok(await X(()=>{const c=cart();c.items=c.items.filter(i=>!/succinyl/i.test(i.n));cartSave(c);rdRender();return !document.getElementById('rd-mhw')}),'No warning once succinylcholine is removed');
  ok(await X(()=>{const c=cart();c.items=c.items.filter(i=>i.k!=='dant');cartSave(c);rdRender();return cart().items.some(i=>/water/i.test(i.n))&&!document.getElementById('rd-mhq')}),'Sterile water alone does not show the dantrolene stock line');
  ok(await X(()=>{const c=cart();c.items.push({n:'MH kit',x:'',v:'ryx'});cartSave(c);rdRender();const r=!!document.getElementById('rd-mhq');c.items.pop();cartSave(c);rdRender();return r}),'A dantrolene strength linked under any name shows the stock line');
  ok(await X(()=>{const c=cart();c.items.push({n:'Sux',x:'',v:'sux20'});cartSave(c);rdRender();const r=!!document.getElementById('rd-mhw');c.items.pop();cartSave(c);rdRender();return r}),'A succinylcholine strength linked under any name also warns');
  ok(await X(()=>{const c=cart();c.items=Array.from({length:75},(_,i)=>({n:'Item '+i,x:''}));c.items.push({n:'Naloxone',x:''});c.na=false;cartSave(c);rdRender();return stAdd('more')===0&&!document.querySelector('[data-st="more"]')&&/past 80 items/.test(document.getElementById('rd-start').textContent)}),'Near the 80-item cap the second button is replaced by a note');
  ok(await X(()=>{const c=cart();c.items=[];c.na=false;cartSave(c);c.items=Array.from({length:70},(_,i)=>({n:'Item '+i,x:''}));cartSave(c);return stAdd('start')===0&&cart().items.length===70}),'Starter never pushes the list past 80 items');
  ok(await X(()=>{const c=cart();c.items=[];cartSave(c);stAdd('start');const r=bkParse(JSON.stringify(bkFile()));return !r.err&&r.d.cart.items.length===15}),'Backup carries starter items');
  ok(await X(()=>Object.keys(localStorage).every(k=>['omsCompassAck','oms_compass_practice_mode','oms_compass_cart','oms_compass_recents'].includes(k))),'Nothing new is stored');
  await c.close()}

 console.log('55. v3.62.0: one-click inspection packet');
 {const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});await c.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','colleague')}catch(e){};window.__clip='';try{navigator.clipboard.writeText=async t=>{window.__clip=t}}catch(e){}});
  const p=await c.newPage();p.on('pageerror',e=>{fail++;fails.push('v3.62 pageerror: '+e.message)});await p.route(/^https?:\/\//,localOnly);await p.goto(await persistURL());await p.waitForSelector('#in-q');const X=(f,a)=>p.evaluate(f,a);
  await X(()=>{view('emergency');document.getElementById('ready').open=true});
  ok(await X(()=>!!document.querySelector('#su [data-pkt="print"]')&&/open items? to check/.test(document.getElementById('pkt-sum').textContent)&&!!document.querySelector('[data-rd="print"]')&&document.querySelector('[data-pkt="posters"]').getAttribute('aria-pressed')==='false'&&!!document.querySelector('[data-rd="copy"]')&&!!document.querySelector('[data-pst="print"]')),'Empty office shows inspection packet controls, setup button, open-items summary, posters toggle off, copy and posters-only');
  /* Live #pkt-sum updates in place when editing a Readiness field. */
  await p.fill('#pr-name','Harbor: Oral/Surgery');await p.press('#pr-name','Tab');await p.waitForTimeout(30);
  ok(await X(()=>/Harbor: Oral\/Surgery/.test(prData().n)&&/open items? to check/.test(document.getElementById('pkt-sum').textContent)),'Editing practice name refreshes packet summary in place');
  /* Populate a full office record with 15 drills (>12 cap), expired items, linked vials, certs, OAE/sim, equipment checks and SOS reviews. */
  await X(()=>{
   const now=Date.now(),logo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
   prSave({n:'Harbor: Oral/Surgery',logo});setOwnPh('4015551234');LS.set(AD_KEY+sosSite(),'10 Main St, Providence, RI');LS.set(EMS_KEY+sosSite(),'Rear door, elevator B');
   tmSave({a:'Dr. Lee',d:'Assistant 1',c:'Front desk',r:'Hygienist'});
   const ymo=o=>{const d=new Date(now);d.setDate(1);d.setMonth(d.getMonth()+o);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')};
   ctSave({p:[{n:'Dr. Lee',t:'ACLS',x:ymo(12)},{n:'Assistant 1',t:'BLS',x:ymo(6)},{n:'Front desk',t:'BLS',x:ymo(-1)},{n:'Assistant 2',t:'DAANCE',x:ymo(24)}],oae:ymo(-59),sim:ymo(-3)});
   const es={};EQ_IDS.forEach((k,i)=>{es[k]=i===0?'na':'ok'});eqSave({s:es,checks:[now-864e5,now-10*864e5]});
   cartSave({items:[],checks:[],na:false});stAdd('start');
   const cc=cart();cc.items[0].x=ymo(6);cc.items[1].x=ymo(6);cc.items[1].v='epi1';cc.items[5].v='epi01';cc.items[6].x=ymo(-1);cc.checks=[now-864e5,now-30*864e5];cc.na=true;cartSave(cc);
   const dl=Array.from({length:15},(_,i)=>{const t0=now-(i*20+2)*864e5;return{t0,end:t0+300000,n:5,t911:45000,c:[EMS[i%EMS.length].t],tm:{a:'Dr. Lee',d:'Assistant 1',c:'Front desk',r:'Hygienist'},...(i===0?{db:{sc:'Anaphylaxis',loc:'Operatory',a:'Airway open',cr:'Slow epi',im:'Pre-label kit'}}:{})}});
   LS.set(DL_KEY,JSON.stringify(dl));
   const rv={by:'Dr. Lee',r:{}};EMS.slice(0,18).forEach(e=>{rv.r[e.id]={d:now-15*864e5,by:'Dr. Lee',h:rvHash(e)}});rvSave(rv);
   window.__printCalls=0;window.print=()=>{window.__printCalls++;window.__printTitle=document.title;window.__printed=document.body.classList.contains('rd-printing')&&document.getElementById('rd-print').innerHTML};
   rdRender();document.getElementById('ready').open=true});
  await p.click('[data-rd="print"]');
  ok(await X(()=>{
   const h=window.__printed||'',d=document.createElement('div');d.innerHTML=h;
   const cov=d.querySelector('section.pkt-cover'),secs=d.querySelectorAll('section.pkt-sec');
   return window.__printCalls===1&&/^Harbor Oral Surgery - OMS Compass Inspection Packet \d{4}-\d\d-\d\d$/.test(window.__printTitle)&&!!cov&&secs.length===5&&d.querySelectorAll('section.pst').length===0}),'Packet prints cover + 5 sections, 0 posters when toggle is off, with sanitized dated PDF title');
  ok(await X(()=>{
   const d=document.createElement('div');d.innerHTML=window.__printed||'';
   const cov=d.querySelector('.pkt-cover'),s1=d.querySelectorAll('.pkt-sec')[0],s2=d.querySelectorAll('.pkt-sec')[1],s3=d.querySelectorAll('.pkt-sec')[2],s4=d.querySelectorAll('.pkt-sec')[3],s5=d.querySelectorAll('.pkt-sec')[4];
   return !!cov.querySelector('img')&&/10 Main St/.test(cov.textContent)&&/\(401\) 555-1234/.test(cov.textContent)&&/Rear door, elevator B/.test(cov.textContent)&&/Airway: Dr\. Lee/.test(cov.textContent)&&cov.querySelectorAll('table tbody tr').length===5&&!!cov.querySelector('.pkt-warn')&&/Surgeon \/ Medical Director signature/.test(cov.textContent)&&/Not an official AAOMS form/.test(cov.textContent)
    &&!!s1.querySelector('thead')&&s1.querySelectorAll('table')[0].querySelectorAll('tbody tr').length===4&&/AAOMS simulation training: completed/.test(s1.textContent)&&/Last office anesthesia evaluation/.test(s1.textContent)&&/Rear door, elevator B/.test(s1.textContent)
    &&s2.querySelectorAll('table tbody tr').length===EQ_IDS.length&&/Equipment checks/.test(s2.textContent)&&/\d{4}-\d\d-\d\d/.test(s2.textContent)
    &&s3.querySelectorAll('table')[0].querySelectorAll('tbody tr').length===DRUG_CATS.length&&/MHAUS minimum stock/.test(s3.textContent)&&/MHAUS \(2018\)/.test(s3.textContent)&&/within 10 minutes/.test(s3.textContent)&&/Linked vial strength/.test(s3.textContent)&&/Epinephrine 0\.1 mg\/mL \(10 mL syringe\)/.test(s3.textContent)&&/Cart checks/.test(s3.textContent)
    &&s4.querySelectorAll('table tbody tr').length===15&&/<th>Team<\/th>/.test(s4.innerHTML)&&/<th>Debrief \/ initials<\/th>/.test(s4.innerHTML)&&/Pre-label kit/.test(s4.textContent)
    &&!!s5.querySelector('thead')&&s5.querySelectorAll('table tbody tr').length===EMS.length&&/Signature/.test(s5.textContent)}),'Cover and all 5 AAOMS-mapped sections hold complete records including all 15 drills, 24 equipment rows, 13 drug categories, MHAUS notes and 20 SOS cards');
  await X(()=>{const first=window.__printed;document.querySelector('#su [data-pkt="print"]').click();window.__samePkt=window.__printed===first});
  ok(await X(()=>window.__samePkt),'Setup checklist button prints the exact same inspection packet');
  ok(await X(()=>{window.dispatchEvent(new Event('afterprint'));return !document.body.classList.contains('rd-printing')&&document.title==='OMS Compass'}),'afterprint clears rd-printing and restores document.title');
  ok(await X(()=>{document.querySelector('[data-rd="print"]').click();document.querySelector('[data-pst="print"]').click();const mid=/SOS Wall Posters/.test(document.title);window.dispatchEvent(new Event('afterprint'));return mid&&!document.body.classList.contains('rd-printing')&&document.title==='OMS Compass'}),'Printing twice before afterprint still restores original document.title');
  /* Optional wall posters toggle. */
  await p.click('[data-pkt="posters"]');
  ok(await X(()=>{const b=document.querySelector('[data-pkt="posters"]');return S.pktPosters===true&&b.getAttribute('aria-pressed')==='true'&&/Included: 20 SOS wall posters/.test(b.textContent)&&/\+ 20 wall posters/.test(document.getElementById('pkt-sum').textContent)&&document.activeElement===b}),'Posters toggle turns on in place, keeps focus and updates summary');
  await X(()=>{S.pf={age:'8'};S.wt=25;document.querySelector('[data-rd="print"]').click()});
  ok(await X(()=>{const d=document.createElement('div');d.innerHTML=window.__printed||'';const kept=S.pf.age==='8'&&S.wt===25;S.pf={};delete S.wt;return !!d.querySelector('.pkt-posters')&&d.querySelectorAll('section.pst').length===EMS.length&&d.querySelector('.pkt-cover table tbody').children.length===6&&kept}),'When enabled, packet appends all 20 adult wall posters and keeps child patient context untouched');
  await p.click('[data-pkt="posters"]');
  ok(await X(()=>S.pktPosters===false&&document.querySelector('[data-pkt="posters"]').getAttribute('aria-pressed')==='false'),'Posters toggle turns back off');
  await X(()=>{S.pktPosters=true;S.pktMsg='Old msg';view('decide');view('emergency')});
  ok(await X(()=>S.pktPosters===false&&S.pktMsg===''),'Leaving SOS resets posters toggle and packet message');
  /* Complete office with fixed clock (without DAANCE or PALS). */
  ok(await X(()=>{
   const now=new Date(2026,11,20,12,0,0).getTime(),ymo=o=>{const d=new Date(now);d.setDate(1);d.setMonth(d.getMonth()+o);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')};
   prSave({n:'Harbor Oral Surgery',logo:''});setOwnPh('4015551234');LS.set(AD_KEY+sosSite(),'10 Main St, Providence, RI');LS.set(EMS_KEY+sosSite(),'Front door');
   tmSave({a:'Dr. Lee',d:'Assistant 1',c:'Front desk',r:'Hygienist'});
   ctSave({p:[{n:'Dr. Lee',t:'ACLS',x:ymo(12)},{n:'Assistant 1',t:'BLS',x:ymo(12)}],oae:ymo(-12),sim:''});
   const es={};EQ_IDS.forEach(k=>es[k]='ok');eqSave({s:es,checks:[now-864e5]});
   cartSave({items:[],checks:[],na:false});stAdd('start');const cc=cart();cc.items.forEach(i=>i.x=ymo(12));cc.checks=[now-864e5];cartSave(cc);
   const dl=[10,40,100,200].map(k=>({t0:now-k*864e5,end:now-k*864e5+300000,n:4,t911:30000,c:[]}));LS.set(DL_KEY,JSON.stringify(dl));
   const rv={by:'Dr. Lee',r:{}};EMS.forEach(e=>{rv.r[e.id]={d:now-10*864e5,by:'Dr. Lee',h:rvHash(e)}});rvSave(rv);
   const g=pktGaps(now),h=pktPrintHTML({},now),sum=pktSummaryLine(now);
   return g.length===0&&/No open items found in the records on this device\./.test(h)&&/all tracked items complete/.test(sum)}),'Complete office without DAANCE or PALS has zero open items');
  ok(await X(()=>{
   const now=new Date(2026,11,20,12,0,0).getTime(),ymo=o=>{const d=new Date(now);d.setDate(1);d.setMonth(d.getMonth()+o);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')};
   ctSave({p:[{n:'Assistant 2',t:'DAANCE',x:ymo(12)}],oae:ymo(-12),sim:''});const g1=pktGaps(now).join(' | ');
   ctSave({p:[{n:'Dr. Lee',t:'ACLS',x:ymo(12)}],oae:ymo(-12),sim:''});const g2=pktGaps(now).join(' | ');
   ctSave({p:[{n:'Dr. Lee',t:'ACLS',x:ymo(12)},{n:'Assistant 1',t:'BLS',x:ymo(12)}],oae:ymo(-12),sim:''});
   return /No ACLS certification entered/.test(g1)&&/No BLS certification entered/.test(g1)&&!/DAANCE|PALS/.test(g1)&&!/No ACLS/.test(g2)&&/No BLS certification entered/.test(g2)}),'Missing required ACLS or BLS is flagged even when optional certifications are present');
  ok(await X(()=>{
   const now=new Date(2026,11,20,12,0,0).getTime();
   const fut=[40,30,20,10,-100].map(k=>({t0:now+k*864e5,end:now+k*864e5+300000,n:4,t911:30000,c:[]}));LS.set(DL_KEY,JSON.stringify(fut));
   const g=pktGaps(now).join(' | '),fr=drillFreq(now);
   const dl=[10,40,100,200].map(k=>({t0:now-k*864e5,end:now-k*864e5+300000,n:4,t911:30000,c:[]}));LS.set(DL_KEY,JSON.stringify(dl));
   return /1 of 4 mock drills/.test(g)&&/over 90 days/.test(g)&&/1 of 4 in 12 months/.test(fr)&&/drill due \(over 90 days\)/.test(fr)}),'Future-dated drills do not count toward the 12-month minimum or suppress the 90-day reminder');
  /* Print CSS check under emulateMedia(print). */
  await X(()=>{document.querySelector('[data-rd="print"]').click();window.dispatchEvent(new Event('afterprint'));document.getElementById('rd-print').innerHTML=pktPrintHTML();document.body.classList.add('rd-printing')});
  await p.emulateMedia({media:'print'});
  ok(await X(()=>{const r=getComputedStyle(document.getElementById('rd-print')),ap=getComputedStyle(document.getElementById('app')),sc=getComputedStyle(document.querySelector('#rd-print .pkt-sec')),th=getComputedStyle(document.querySelector('#rd-print thead'));
   return r.display!=='none'&&ap.display==='none'&&(sc.breakBefore==='page'||sc.pageBreakBefore==='always')&&th.display==='table-header-group'}),'Print media shows packet only, paginates sections and repeats table headers');
  await X(()=>document.body.classList.remove('rd-printing'));await p.emulateMedia({media:'screen'});
  /* Copy as text enrichments. */
  await X(()=>{rdRender();document.getElementById('ready').open=true});await p.click('[data-rd="copy"]');
  ok(await X(()=>{const t=window.__clip||'';return /OFFICE & 911 DETAILS/.test(t)&&/OPEN ITEMS BEFORE INSPECTION/.test(t)&&/EQUIPMENT CHECKS/.test(t)&&/MHAUS minimum stock/.test(t)}),'Copy as text includes office & 911 details, open items, equipment checks and MHAUS stock line');
  /* PHI blocking and XSS escaping. */
  ok(await X(()=>{
   window.__printCalls=0;const c=cart();c.items.push({n:'Patient DOB 01/02/1990',x:'2030-01'});cartSave(c);
   const r1=pktPrint(),m1=document.getElementById('pkt-msg').textContent,r2=!document.body.classList.contains('rd-printing')&&window.__printCalls===0;
   document.querySelector('#su [data-pkt="print"]').click();const m2=document.querySelector('#su [data-pkt-msg]').textContent;
   c.items.pop();cartSave(c);
   const rv=rvData();rv.r[EMS[0].id]={d:Date.now(),by:'Mrs. Smith',h:rvHash(EMS[0])};rvSave(rv);
   const r3=pktPrint(),m3=document.getElementById('pkt-msg').textContent;
   rv.r[EMS[0].id].by='Dr. Lee';rvSave(rv);S.pktMsg='';
   return r1===false&&/^Not printed:/.test(m1)&&/^Not printed:/.test(m2)&&r2&&r3===false&&/^Not printed:/.test(m3)&&window.__printCalls===0}),'PHI screen blocks packet printing from both buttons for cart items and SOS reviewers');
  ok(await X(()=>{
   window.__xss=0;prSave({n:'<img src=x onerror=window.__xss=1>',logo:''});
   const c=cart();c.items[0].n='<b>Cart</b>';cartSave(c);
   const rv=rvData();rv.r[EMS[0].id]={d:Date.now(),by:'<i>Rev</i>',h:rvHash(EMS[0])};rvSave(rv);
   const d=document.createElement('div');d.innerHTML=pktPrintHTML();
   return !window.__xss&&!d.querySelector('img[src="x"]')&&d.querySelector('.pr-head b').textContent==='<img src=x onerror=window.__xss=1>'&&!d.querySelector('td b, td i')}),'Typed practice name, cart item and reviewer are HTML-escaped in the packet');
  ok(await X(()=>Object.keys(localStorage).every(k=>['omsCompassAck','oms_compass_practice_mode','oms_compass_practice','compass-office-ph','oms_compass_team','oms_compass_cart','oms_compass_certs','oms_compass_equip','oms_compass_drill_log','oms_compass_sos_review','oms_compass_recents','oms_compass_ems_own'].includes(k)||k.startsWith(AD_KEY))&&sessionStorage.length===0&&!JSON.stringify(bkFile()).includes('pktPosters')),'Zero new storage keys and backup schema unchanged');
  await c.close()}
 {const c=await browser.newContext({viewport:{width:320,height:700},isMobile:true,hasTouch:true,deviceScaleFactor:1});await c.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','colleague')}catch(e){}});
  const p=await c.newPage();await p.route(/^https?:\/\//,localOnly);await p.goto(FILE);await p.waitForSelector('#in-q');await p.evaluate(()=>{view('emergency');document.getElementById('ready').open=true});await p.waitForTimeout(30);
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1&&[...document.querySelectorAll('#su button, #ready button')].every(b=>b.getBoundingClientRect().height>=44)),'v3.62 inspection packet controls at 320 px: no sideways scroll, all buttons at least 44 px tall');
  await c.close()}

 console.log('56. v3.63.0: drill rotation and Resident mode');
 {const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});await c.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','colleague')}catch(e){}});
  const p=await c.newPage();p.on('pageerror',e=>{fail++;fails.push('v3.63 pageerror: '+e.message)});await p.route(/^https?:\/\//,localOnly);await p.goto(await persistURL());await p.waitForSelector('#in-q');const X=(f,a)=>p.evaluate(f,a);
  /* 1. Drill rotation — empty log */
  await X(()=>{view('emergency');document.getElementById('ready').open=true});
  ok(await X(()=>{const el=document.getElementById('dr-rot');return !!el&&/0 of 20 scenarios drilled/.test(el.textContent)&&/Cardiac arrest/.test(el.textContent)&&/Never drilled/.test(el.textContent)}),'Empty drill log suggests Cardiac arrest as never drilled (0 of 20)');
  await X(()=>{window.__rd=document.getElementById('ready')});
  await p.click('#dr-rot [data-dr="next"]');
  ok(await X(()=>document.getElementById('ready')===window.__rd&&/Anaphylaxis/.test(document.getElementById('dr-rot').textContent)&&document.activeElement&&document.activeElement.getAttribute('data-dr')==='next'),'Next suggestion cycles to Anaphylaxis in place and keeps focus');
  await p.click('#dr-rot [data-dr="start"]');
  ok(await X(()=>{const r=sosRun();return !!r&&r.drill===true&&!r.end&&r.ev.some(x=>x[1]==='Opened card: Anaphylaxis')&&!r.ev.some(x=>/911/.test(x[1]))&&document.getElementById('em-anaph').open}),'Start drill launches a timed drill, opens Anaphylaxis and never dials 911');
  /* 2. Safety around active emergency and un-cleared ended run */
  await X(()=>{sosSave({t0:Date.now()-5000,drill:false,ev:[[Date.now()-5000,'Timer started']]});view('emergency');document.getElementById('ready').open=true});
  await p.click('#dr-rot [data-dr="start"]');
  ok(await X(()=>sosRun().drill===false&&/emergency timer is running/.test(document.getElementById('dr-msg').textContent)),'Drill rotation refuses to interrupt an active emergency timer');
  await X(()=>{const t=Date.now();sosSave({t0:t-10000,end:t-1000,drill:true,ev:[[t-10000,'DRILL started'],[t-1000,'Ended']]});view('emergency');document.getElementById('ready').open=true});
  await p.click('#dr-rot [data-dr="start"]');
  ok(await X(()=>!!sosRun().end&&/Clear the ended run/.test(document.getElementById('dr-msg').textContent)),'Drill rotation asks to clear an ended run before starting a new drill');
  await X(()=>{sosSave(null)});
  /* 3. Ranking, future exclusion, rooms, roles and inspection packet line */
  ok(await X(()=>{
   const now=new Date(2026,11,21,12,0,0).getTime();
   const dl=[
    {t0:now-10*864e5,end:now-10*864e5+300000,n:4,t911:null,c:['Cardiac arrest']},
    {t0:now-60*864e5,end:now-60*864e5+300000,n:4,t911:null,c:['Anaphylaxis'],tm:{a:'Dr. Lee',d:'RN 1',c:'',r:''},db:{sc:'Anaphylaxis',loc:'Operatory',a:'Airway',d:'',c:'',r:'',cr:'',im:''}},
    {t0:now+15*864e5,end:now+15*864e5+300000,n:4,t911:null,c:['Angioedema']}];
   LS.set(DL_KEY,JSON.stringify(dl));
   const st=drStats(now),pkt=pktPrintHTML({},now);
   const r1=st.drilledCount===2&&st.ranked[0].e.id==='angio'&&st.roomsMissing.join(',')==='Recovery,Waiting room,Hallway,Restroom'&&st.rolesMissing.map(x=>x[1]).join(',')==='911 and door,Recorder'&&/Drill rotation: 2 of 20 SOS scenarios drilled · next suggested: Angioedema · rooms not yet drilled: Recovery, Waiting room, Hallway, Restroom · roles not yet logged: 911 and door, Recorder\./.test(pkt);
   const all=EMS.map((e,i)=>({t0:now-(i===3?200:i+5)*864e5,end:now-(i===3?200:i+5)*864e5+300000,n:4,t911:null,c:[e.t]}));
   LS.set(DL_KEY,JSON.stringify(all));const stAll=drStats(now);
   /* Step 7 reads this log with the real clock, so move it to today; the "future" drill must stay in the future. */
   LS.set(DL_KEY,JSON.stringify(dl.map(r=>({...r,t0:r.t0+Date.now()-now,end:r.end+Date.now()-now}))));
   return r1&&stAll.drilledCount===20&&stAll.ranked[0].e.id===EMS[3].id}),'Rotation excludes future drills, tracks missing rooms/roles, updates packet Section 4 and ranks longest-ago first when all 20 are drilled');
  /* 4. Resident mode entry points, Staff view block and empty review queue */
  ok(await X(()=>rqAll().length===0),'Review queue stays empty (zero [verify tags added)');
  await X(()=>home());await openSet(p);
  ok(await p.locator('#res-open').count()===1,'Settings offers Resident mode');
  await p.click('#res-open');await p.waitForSelector('#res');
  ok(await X(()=>S.view==='resident'&&location.hash==='#resident'),'Settings button opens Resident mode');
  await X(()=>{view('emergency')});
  ok(await p.locator('#sos-res').count()===1,'SOS offers Resident mode below Readiness');
  await X(()=>{LS.set('oms_compass_staff','1');document.body.classList.add('staff');view('emergency')});
  ok(await p.locator('#sos-res').count()===0,'SOS hides Resident mode in Staff view');
  await X(()=>{view('resident')});ok(await p.locator('.staffhome').count()===1,'Staff view cannot open Resident mode');
  await X(()=>{LS.set('oms_compass_staff',null);document.body.classList.remove('staff')});
  /* 5. Quiz tab */
  await X(()=>{view('resident')});
  ok(await X(()=>{
   const a=resQuizBank('all',1),s=resQuizBank('sos',1),pd=resQuizBank('peds',1);
   const valid=xs=>xs.every(q=>new Set(q.opts.map(o=>o.label)).size===q.opts.length&&q.opts.filter(o=>o.ok).length===1);
   return a.length===EMS.length+Object.keys(PEDS).length&&s.length===EMS.length&&pd.length===Object.keys(PEDS).length&&valid(a)&&valid(s)&&valid(pd)}),'Quiz banks: 32 total (20 SOS + 12 pediatric), unique options, exactly 1 right answer each');
  ok(await X(()=>resQuizBank('peds',1).every(q=>/age <12 y, or <18 y \/ age unknown and <40 kg/.test(q.q))),'Pediatric quiz prompts match the sosKid() age and weight rule');
  await p.click('[data-res-deck="sos"]');
  await X(()=>{S.wt=82;S.pf={age:'55'}});
  const firstOk=await X(()=>resQuizBank('sos',resState().seed)[0].opts.findIndex(o=>o.ok));
  await p.click(`[data-res-ans="${firstOk}"]`);
  ok(await X(()=>document.getElementById('res-score').textContent==='Score: 1/1'&&!!document.getElementById('res-rev')&&document.querySelector('[data-res-ans="0"]').disabled&&document.querySelectorAll('.res-opt.ok').length===1&&S.wt===82&&S.pf.age==='55'),'Answering SOS quiz updates score, locks options, reveals protocol and keeps clinical weight/age untouched');
  await p.click('[data-res="q-next"]');ok(await X(()=>resState().qi===1&&resState().pick===null),'Next question advances cleanly');
  await p.click('[data-res-deck="peds"]');
  await p.click('[data-res-ans="0"]');
  ok(await X(()=>/Pediatric|pediatric|adult card suppressed|PALS/i.test(document.getElementById('res-rev').textContent)&&S.wt===82&&S.pf.age==='55'),'Pediatric quiz reveal shows pediatric guidance even with adult preset and leaves clinical state untouched');
  await p.click('[data-res="q-shuf"]');ok(await X(()=>resState().qi===0&&resState().done===0&&resState().right===0),'Shuffle & restart resets score and progress');
  /* 6. Flashcards tab */
  await p.click('[data-res-tab="flash"]');
  ok(await X(()=>/0 of 20 mastered.*20 remaining/.test(document.getElementById('res-fc-prog').textContent)&&!document.querySelector('#res-fc .res-reveal')),'SOS flashcards start hidden at 0 of 20 mastered');
  await p.click('[data-res="fc-rev"]');
  ok(await X(()=>!!document.querySelector('#res-fc .res-reveal')&&document.querySelector('#res-fc .res-reveal ol')&&S.wt===82),'Reveal shows protocol steps while preserving clinical weight');
  await p.click('[data-res-pre="k20"]');
  ok(await X(()=>{const t=document.getElementById('res-fc').textContent;return /Child · 6 y, 20 kg/.test(t)&&/1\/3|⅓|15:2/.test(t)&&S.wt===82&&S.pf.age==='55'}),'Switching to Child 6 y / 20 kg preset updates revealed doses to pediatric without mutating S.wt/S.pf');
  const firstCid=await X(()=>resState().fcQueue[0]);
  await p.click('[data-res="fc-again"]');
  ok(await X(id=>resState().fcQueue.length===20&&resState().fcQueue[resState().fcQueue.length-1]===id&&!resState().fcRev,firstCid),'Review again moves card to back of queue and hides next card');
  await p.click('[data-res="fc-rev"]');await p.click('[data-res="fc-ok"]');
  ok(await X(()=>resState().fcDone.length===1&&resState().fcQueue.length===19&&/1 of 20 mastered/.test(document.getElementById('res-fc-prog').textContent)),'Got it marks card mastered and shrinks remaining queue');
  await p.click('[data-res="fc-reset"]');ok(await X(()=>resState().fcDone.length===0&&resState().fcQueue.length===20),'Reset deck restores all 20 SOS flashcards');
  await p.click('[data-res-fc="decide"]');
  ok(await X(()=>resDecideItems().length>=12&&new RegExp('0 of '+resDecideItems().length+' mastered').test(document.getElementById('res-fc-prog').textContent)),'Decide urgent-triage deck loads vetted guideline/evidence items');
  await p.click('[data-res="fc-rev"]');
  ok(await X(()=>!!document.querySelector('#res-fc .res-reveal a[href^="http"]')&&!!document.querySelector('#res-fc [data-open]')),'Decide flashcard reveal shows source link and Open pathway button');
  await X(()=>{newPatient()});
  /* 7. Drill practice tab */
  await X(()=>{view('resident')});await p.click('[data-res-tab="drill"]');
  ok(await X(()=>/2 of 20 drilled/.test(document.getElementById('res').textContent)&&/Suggested room: Recovery/.test(document.getElementById('res-brief').textContent)),'Drill practice shows rotation coverage and suggests undrilled room');
  const sc0=await X(()=>resState().drId);await p.click('[data-res="dr-rot"]');
  ok(await X(prev=>resState().drId!==prev,sc0),'Next in rotation switches drill scenario');
  const sc1=await X(()=>resState().drId);await p.click('[data-res="dr-rand"]');
  ok(await X(prev=>resState().drId!==prev,sc1),'Random scenario picks a different scenario');
  await p.click('[data-res="dr-blind"]');
  ok(await X(()=>resState().blind===true&&document.querySelector('[data-res="dr-blind"]').getAttribute('aria-pressed')==='true'&&/Hidden \(blind drill/.test(document.getElementById('res-brief').textContent)),'Blind mode hides scenario title in the briefing');
  await p.click('[data-res="dr-go"]');
  ok(await X(()=>{const r=sosRun();return S.view==='emergency'&&!!r&&r.drill===true&&[...document.querySelectorAll('details.em')].every(d=>!d.open)&&!r.ev.some(x=>/^Opened card:/.test(x[1]))}),'Start blind drill launches timed drill with all SOS cards collapsed');
  await X(()=>{sosSave(null);view('resident')});await p.click('[data-res-tab="drill"]');await p.click('[data-res="setup"]');
  ok(await X(()=>S.view==='emergency'&&document.getElementById('ready').open&&!!document.getElementById('su')),'Open office setup opens SOS with Readiness open at checklist');
  /* 8. Zero new storage and clean patient state */
  ok(await X(()=>!hasPatient()&&Object.keys(localStorage).every(k=>['omsCompassAck','oms_compass_practice_mode','oms_compass_drill_log','oms_compass_recents'].includes(k))&&sessionStorage.length===0),'Resident mode and drill rotation store nothing new and leave no patient state');
  await c.close()}
 /* 9. Cold start at #resident + 320 px mobile layout */
 {const c=await browser.newContext({viewport:{width:320,height:700},isMobile:true,hasTouch:true,deviceScaleFactor:1});await c.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
  const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));await p.route(/^https?:\/\//,localOnly);
  await p.goto(FILE+'#resident');await p.waitForSelector('#res');
  let wide='',short=0;
  for(const tab of ['quiz','flash','drill']){await p.click(`[data-res-tab="${tab}"]`);if(tab==='flash')await p.click('[data-res="fc-rev"]');await p.waitForTimeout(20);
   const r=await p.evaluate(()=>({w:document.documentElement.scrollWidth<=document.documentElement.clientWidth+1,s:[...document.querySelectorAll('#res button, #res select')].filter(e=>e.getBoundingClientRect().height>0&&e.getBoundingClientRect().height<44).length}));
   if(!r.w)wide+=tab+' ';short+=r.s}
  await p.evaluate(()=>{view('emergency');document.getElementById('ready').open=true});await p.waitForTimeout(20);
  const sosOk=await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1&&[...document.querySelectorAll('#dr-rot button, #sos-res-card button')].every(e=>e.getBoundingClientRect().height>=44));
  ok(!errs.length&&!wide&&short===0&&sosOk,'Cold start #resident + 320 px layout (Quiz, Flashcards, Drill practice, #dr-rot, #sos-res): zero errors, no sideways scroll, 44 px targets'+(errs.length?' err='+errs[0]:'')+(wide?' wide='+wide:'')+(short?' short='+short:''));
  await c.close()}

 console.log('57. v3.64.0: SOS accessibility, stress-proof layout, and clean-install offline resilience');
 {const ratioHelper=`
   const parseRGB=str=>{const m=String(str||'').match(/rgba?\\(\\s*([\\d.]+)\\s*,\\s*([\\d.]+)\\s*,\\s*([\\d.]+)(?:\\s*,\\s*([\\d.]+))?\\s*\\)/);return m?[+m[1],+m[2],+m[3],m[4]===undefined?1:+m[4]]:null};
   const blend=(fg,bg)=>{const a=fg[3];return[fg[0]*a+bg[0]*(1-a),fg[1]*a+bg[1]*(1-a),fg[2]*a+bg[2]*(1-a),1]};
   const effBg=el=>{const ch=[];for(let n=el;n;n=n.parentElement){const bg=parseRGB(getComputedStyle(n).backgroundColor);if(bg&&bg[3]>0)ch.unshift(bg)}let cur=[255,255,255,1];for(const c of ch)cur=blend(c,cur);return cur};
   const lum=rgb=>{const c=rgb.slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*c[0]+.7152*c[1]+.0722*c[2]};
   const cr=(fg,bg)=>{const f=fg[3]<1?blend(fg,bg):fg,l1=lum(f),l2=lum(bg);return(Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05)};
 `;
  const checkContrast=async(label,opts,hc)=>{
   const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1,...opts});
   await c.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
   const p=await c.newPage();p.on('pageerror',e=>{fail++;fails.push('v3.64 contrast '+label+' pageerror: '+e.message)});
   await p.route(/^https?:\/\//,localOnly);await p.goto(FILE);await p.waitForSelector('#in-q');
   await p.evaluate(hc=>{if(hc){localStorage.setItem('omsCompassContrast','high');applyHC()}
    LS.set('oms_compass_cart',JSON.stringify({items:[{n:'Old Epi',x:'2020-01',v:'epi1'},{n:'Epi IV',x:'2030-01',v:'epi01'},{n:'Atr A',x:'2030-01',v:'atr01'},{n:'Atr B',x:'2030-01',v:'atr04'}],checks:[]}));
    S.pf.age='6';S.wt=20;sosStart(true);sosLog('O₂ on');S.srScript=true;view('emergency');
    ['em-arrest','em-anaph','em-brady','em-mh'].forEach(id=>{const d=document.getElementById(id);if(d)d.open=true})},hc);
   await p.waitForTimeout(40);
   const r=await p.evaluate(`(()=>{${ratioHelper}
    const failAA=[],failHC=[],failCore=[];
    const coreSel='details.em>summary, details.em>summary span, .em ol li, .dose, .vol, .vol.vol-warn, .vol.vol-exp, .jump .tg, .sr-top b, .sr-top span, .sr-log>summary, .wtbar.sos-wt .fld, .wtbar.sos-wt .note';
    const coreEls=new Set(document.querySelectorAll(coreSel));
    for(const el of document.querySelectorAll('#app *')){
     if(el.closest('#ready')&&!el.closest('#ready > summary'))continue;
     if(el.classList&&el.classList.contains('sr-only'))continue;
     const rect=el.getBoundingClientRect();if(rect.width===0||rect.height===0)continue;
     const hasTxt=[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim().length>0);if(!hasTxt)continue;
     const cs=getComputedStyle(el),fg=parseRGB(cs.color),bg=effBg(el);if(!fg||!bg)continue;
     const ratio=cr(fg,bg),fs=parseFloat(cs.fontSize),fw=parseInt(cs.fontWeight,10)||400;
     const large=fs>=24||(fs>=18.66&&fw>=700),aa=large?3:4.5,aaa=large?4.5:7;
     const tag=el.tagName.toLowerCase()+(el.id?'#'+el.id:'')+(typeof el.className==='string'&&el.className.trim()?'.'+el.className.trim().split(/\\s+/).join('.'):'');
     if(ratio<aa)failAA.push(tag+'='+ratio.toFixed(2));
     if(${hc?'true':'false'}&&ratio<aaa)failHC.push(tag+'='+ratio.toFixed(2));
     if(coreEls.has(el)&&ratio<aaa)failCore.push(tag+'='+ratio.toFixed(2)+' ('+el.textContent.trim().slice(0,22)+')');
    }
    return{failAA:[...new Set(failAA)],failHC:[...new Set(failHC)],failCore:[...new Set(failCore)]}})()`);
   ok(r.failAA.length===0,'SOS '+label+': zero text below WCAG AA'+(r.failAA.length?' ('+r.failAA.slice(0,5).join(', ')+')':''));
   ok(hc?r.failHC.length===0:r.failCore.length===0,'SOS '+label+': '+(hc?'all visible text ≥7:1 AAA':'core SOS elements ≥7:1 AAA')+(r.failHC.length?' ('+r.failHC.slice(0,5).join(', ')+')':'')+(r.failCore.length?' ('+r.failCore.slice(0,5).join(', ')+')':''));
   await c.close()};
  await checkContrast('light',{colorScheme:'light'},false);
  await checkContrast('dark',{colorScheme:'dark'},false);
  await checkContrast('high-contrast',{colorScheme:'light'},true);

  /* Semantics, tap targets, overflow, and stress-proof interactions */
  for(const w of [320,390]){
   const c=await browser.newContext({viewport:{width:w,height:740},isMobile:true,hasTouch:true,deviceScaleFactor:1});
   await c.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
   const p=await c.newPage();p.on('pageerror',e=>{fail++;fails.push('v3.64 layout '+w+' pageerror: '+e.message)});
   await p.route(/^https?:\/\//,localOnly);await p.goto(FILE);await p.waitForSelector('#in-q');
   const lay=await p.evaluate(()=>{
    LS.set('oms_compass_cart',JSON.stringify({items:[{n:'Old Epi',x:'2020-01',v:'epi1'},{n:'Epi IV',x:'2030-01',v:'epi01'},{n:'Atr A',x:'2030-01',v:'atr01'},{n:'Atr B',x:'2030-01',v:'atr04'}],checks:[]}));
    S.pf.age='6';S.wt=20;sosStart(true);view('emergency');
    const compactH=Math.round(document.getElementById('sosrun').getBoundingClientRect().height);
    S.srScript=true;rebody();document.querySelectorAll('details.em').forEach(d=>d.open=true);
    const small=[];
    for(const el of document.querySelectorAll('#app button, #app a, #app summary, #app input, #app select')){
     if(el.closest('#ready')&&!el.closest('#ready > summary'))continue;
     const r=el.getBoundingClientRect();if(r.width===0||r.height===0)continue;
     if(r.height<44||((el.tagName==='BUTTON'||el.classList.contains('sr-btn')||el.classList.contains('vbtn'))&&r.width<44))
      small.push(el.tagName+'.'+(el.className||'')+' '+Math.round(r.width)+'x'+Math.round(r.height)+' '+el.textContent.trim().slice(0,20));
    }
    const overflow=document.documentElement.scrollWidth>document.documentElement.clientWidth+1;
    const hs=[...document.querySelectorAll('h1,h2,h3')].filter(h=>!h.closest('#ready')).map(h=>h.tagName);
    const roles=!!document.querySelector('#peds-sos[role="alert"]')&&!!document.querySelector('#sr-el[role="timer"]')&&!!document.querySelector('#sr-live[role="status"]');
    return{compactH,small,overflow,hs,roles};
   });
   ok(lay.compactH<260&&!lay.overflow&&lay.small.length===0&&lay.hs[0]==='H1'&&lay.hs[1]==='H2'&&lay.roles,
    'SOS at '+w+' px: compact #sosrun ('+lay.compactH+'px), no overflow, all targets ≥44 px, semantic headings/ARIA'+(lay.small.length?' small='+lay.small.slice(0,4).join('; '):'')+(lay.overflow?' overflow':'')+' hs='+lay.hs.join('>'));
   await c.close()}

  /* Stress-proof interactions */
  {const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});
   await c.addInitScript(()=>{try{localStorage.setItem('omsCompassAck','1')}catch(e){}});
   const p=await c.newPage();p.on('pageerror',e=>{fail++;fails.push('v3.64 interact pageerror: '+e.message)});
   await p.route(/^https?:\/\//,localOnly);await p.goto(FILE);await p.waitForSelector('#in-q');const X=(f,a)=>p.evaluate(f,a);
   await X(()=>{view('emergency')});
   await p.click('[data-sr="drill"]');await p.fill('#sr-note','epi 0.3 mg');
   await p.click('.jump [data-em="mh"]');await p.waitForTimeout(60);
   const j=await X(()=>{const r=sosRun(),mh=document.getElementById('em-mh'),ch=document.querySelector('.jump [data-em="mh"]'),dk=document.getElementById('sr-dock'),top=document.querySelector('#sosrun .sr-top');
    const stickB=dk&&!dk.hidden?dk.getBoundingClientRect().bottom:top.getBoundingClientRect().bottom;
    return{note:(document.getElementById('sr-note')||{}).value,logged:r.ev.some(e=>e[1]==='Opened card: Malignant hyperthermia'),pressed:ch.getAttribute('aria-pressed'),focusSum:document.activeElement===mh.querySelector('summary'),cov:Math.max(0,Math.round(stickB-mh.getBoundingClientRect().top)),dockVis:dk&&!dk.hidden,telCount:document.querySelectorAll('a[href^="tel:"]').length}});
   ok(j.note==='epi 0.3 mg'&&j.logged&&j.pressed==='true'&&j.focusSum&&j.cov<=1,'Jump chip during drill keeps typed note, logs card, sets aria-pressed, focuses summary, zero sticky overlap (covered '+j.cov+'px)');
   ok(j.dockVis&&j.telCount===0,'Scrolling down during drill shows live #sr-dock with zero tel: links anywhere');
   await p.click('[data-em-close="mh"]');
   await p.fill('#in-wt','70');await p.waitForTimeout(40);
   ok(await X(()=>!document.getElementById('em-mh').open&&document.querySelector('.jump [data-em="mh"]').getAttribute('aria-pressed')==='false'),'Closing a jumped-to card then editing weight does not reopen it');
   await p.click('[data-sr-dock="top"]');await p.waitForTimeout(40);
   ok(await X(()=>document.getElementById('sr-dock').hidden),'Log ↑ hides #sr-dock back at the top');
   await p.click('[data-sr-log="O₂ on"]');await p.click('[data-sr-log="O₂ on"]');
   ok(await X(()=>{const b=document.querySelector('[data-sr-log="O₂ on"]');return b.classList.contains('logged')&&/✓/.test(b.textContent)&&/· 2/.test(b.textContent)&&/Logged: O₂ on/.test(document.getElementById('sr-live').textContent)}),'Quick-log chips show checkmark, repeat count and live-region announcement');
   await p.fill('#sos-q','dantrolene');
   const f1=await X(()=>({st:document.getElementById('sos-q-st').textContent,vis:[...document.querySelectorAll('details.em')].filter(d=>!d.hidden).map(d=>d.id)}));
   await p.fill('#sos-q','stridor');
   const f2=await X(()=>({n:[...document.querySelectorAll('details.em')].filter(d=>!d.hidden).length,st:document.getElementById('sos-q-st').textContent}));
   await p.click('#sos-q-clr');
   const f3=await X(()=>({n:[...document.querySelectorAll('details.em')].filter(d=>!d.hidden).length,st:document.getElementById('sos-q-st').textContent}));
   ok(f1.st==='1 of 20 SOS cards'&&f1.vis.join()==='em-mh'&&f2.n>=2&&f2.n<20&&f3.n===20&&f3.st==='','SOS filter matches dantrolene (1/20) and stridor (≥2), announces count, and Clear restores all 20');
   const vc=await X(()=>{S.wt=70;S.pf={};
    const mk=items=>cartSave({items,checks:[],na:false});
    mk([{n:'Epi IV',x:'2030-01',v:'epi01'}]);const n=EMS.find(e=>e.id==='arrest').steps().join(' ');
    mk([{n:'Epi IM',x:'2030-01',v:'epi1'}]);const m=EMS.find(e=>e.id==='arrest').steps().join(' ');
    mk([{n:'Atr A',x:'2030-01',v:'atr01'},{n:'Atr B',x:'2030-01',v:'atr04'}]);const t=EMS.find(e=>e.id==='brady').steps().join(' ');
    mk([{n:'Old Epi',x:'2020-01',v:'epi01'}]);const ex=EMS.find(e=>e.id==='arrest').steps().join(' ');
    return{norm:/<span class="vol">/.test(n)&&!/vol-warn|vol-exp/.test(n),miss:/vol-warn/.test(m),two:/vol-warn/.test(t),exp:/vol-exp/.test(ex)}});
   ok(vc.norm&&vc.miss&&vc.two&&vc.exp,'Vial volume classes: normal=vol, missing/two-strength=vol-warn, expired=vol-exp');
   await p.click('#sos-hc');
   const hc1=await X(()=>({attr:document.documentElement.dataset.contrast,tc:document.getElementById('tc-hc')?.content||''}));
   await p.click('#sos-hc');
   const hc2=await X(()=>({attr:document.documentElement.dataset.contrast,tc:!!document.getElementById('tc-hc')}));
   ok(hc1.attr==='high'&&hc1.tc==='#ffffff'&&hc2.attr==='normal'&&!hc2.tc,'#sos-hc toggles High contrast and syncs light theme-color meta');
   await X(()=>view('ref'));
   ok(await X(()=>document.getElementById('sr-dock').hidden),'Leaving SOS hides #sr-dock');
   ok(await X(()=>Object.keys(localStorage).every(k=>['omsCompassAck','oms_compass_practice_mode','omsCompassContrast','oms_compass_sos_run','oms_compass_cart','oms_compass_recents'].includes(k))&&sessionStorage.length===0),'SOS polish adds zero new localStorage keys');
   await c.close()}

  /* Clean-install iPhone offline (NO reload before offline!), lie-fi recovery, handouts cold install, and safe waiting-update apply */
  {const fs=require('fs'),os=require('os'),http=require('http');
   const root=fs.mkdtempSync(path.join(os.tmpdir(),'compass-off-'));
   const appDir=path.join(root,'oms-compass');fs.mkdirSync(appDir);
   for(const f of fs.readdirSync(path.resolve(__dirname,'..')))if(/\.(html|js|css|png|webmanifest)$/.test(f))fs.copyFileSync(path.resolve(__dirname,'..',f),path.join(appDir,f));
   fs.mkdirSync(path.join(appDir,'handouts'));
   for(const f of ['index.html','v2.js','data.js'])fs.copyFileSync(path.resolve(__dirname,'..','handouts',f),path.join(appDir,'handouts',f));
   let hangMode=false;const hung=[];
   const T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',webmanifest:'application/manifest+json'};
   const srv=http.createServer((q,r)=>{if(hangMode){hung.push(r);return}let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(root,u);if(!f.startsWith(root)||!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream','cache-control':'no-cache'});fs.createReadStream(f).pipe(r)});
   await new Promise(r=>srv.listen(0,'127.0.0.1',r));
   const base=`http://127.0.0.1:${srv.address().port}/oms-compass/`;
   const oc=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});
   const op=await oc.newPage();const errs=[];op.on('pageerror',e=>errs.push(e.message));
   await op.goto(base);await op.waitForSelector('[data-ack]');
   await op.waitForFunction(()=>!!(navigator.serviceWorker&&navigator.serviceWorker.controller),null,{timeout:5000});
   ok(await op.evaluate(()=>!document.getElementById('offl').hidden),'Clean install (no reload): #offl lights up via clients.claim()');
   await op.click('[data-ack]');await op.waitForSelector('#in-q');
   await op.click('#settings summary');
   await op.waitForFunction(()=>/13 of 13 core files cached/.test(document.getElementById('off-st')?.textContent||''),null,{timeout:5000});
   ok(await op.evaluate(()=>/13 of 13 core files cached/.test(document.getElementById('off-st').textContent)&&/Add to Home Screen/.test(document.getElementById('off-st').textContent)),'Settings Offline readiness reports 13 of 13 core files cached and iPhone install hint');

   /* Immediately go offline WITHOUT any second online reload */
   await oc.setOffline(true);
   const offURLs=[
    [base,'#in-q'],[base+'index.html','#in-q'],[base+'#emergency','details.em'],[base+'?source=pwa','#in-q'],
    [base+'handouts/','.card'],[base+'handouts/index.html','.card'],[base+'handouts/?site=bayside#ext-es','h2'],[base+'handouts/?ph=4015551234#v-ext3-r-sed-en','.v2']
   ];
   const offBad=[];
   for(const [u,sel] of offURLs){
    try{const resp=await op.goto(u,{waitUntil:'domcontentloaded',timeout:5000});await op.waitForSelector(sel,{timeout:5000});
     const miss=await op.evaluate(()=>!!document.getElementById('data-missing'));
     if(!resp||resp.status()!==200||miss)offBad.push(u)}
    catch(e){offBad.push(u+' ('+e.message.split('\n')[0]+')')}}
   ok(offBad.length===0&&!errs.length,'Clean-install offline (no reload): all 8 app & handout URLs open offline'+(offBad.length?' bad='+offBad.join(', '):'')+(errs.length?' err='+errs[0]:''));
   await op.goto(base+'#emergency',{waitUntil:'domcontentloaded'});
   ok(await op.evaluate(async()=>{const m=await fetch('./manifest.webmanifest'),ic=await fetch('./icon-192.png'),ap=await fetch('./apple-touch-icon.png');return m.ok&&ic.ok&&ap.ok}),'Clean-install offline: manifest and app icons serve from cache');
   await op.evaluate(()=>{S.pf.age='6';S.wt=20;sosStart(true);rebody()});
   ok(await op.evaluate(()=>!!document.getElementById('peds-sos')&&document.querySelectorAll('details.em').length===20&&document.getElementById('offl').textContent.includes('Offline · cached')),'Offline: 20 kg pediatric SOS works and badge switches to Offline · cached');
   await op.reload({waitUntil:'domcontentloaded'});await op.waitForSelector('details.em');
   ok(await op.evaluate(()=>!!sosRun()&&sosRun().drill===true),'Offline reload preserves active SOS timer');
   await op.evaluate(()=>{sosSave(null);view('calc');S.wt=70;rebody();openFind('doac')});
   ok(await op.evaluate(()=>!!fPlan(FX.doac).act),'Offline: Calc and Decide compute');

   /* Lie-fi recovery: server stalls while online (real navigation from about:blank hits sw.js) */
   await oc.setOffline(false);hangMode=true;
   await op.goto('about:blank');
   const t0=Date.now();await op.goto(base+'#emergency',{waitUntil:'domcontentloaded',timeout:6000});const dt=Date.now()-t0;
   hangMode=false;while(hung.length)try{hung.pop().destroy()}catch(e){}
   ok(dt>=2000&&dt<5000&&await op.locator('details.em').count()===20,'Lie-fi recovery: stalled network still opens SOS offline in '+dt+' ms');

   /* Clean-install starting from handouts/ */
   const hc=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});
   const hp=await hc.newPage();await hp.goto(base+'handouts/#ext-en');
   await hp.waitForFunction(()=>!!(navigator.serviceWorker&&navigator.serviceWorker.controller),null,{timeout:5000});
   await hc.setOffline(true);
   await hp.goto(base+'handouts/#ext-es',{waitUntil:'domcontentloaded',timeout:5000});await hp.waitForSelector('h2');
   const esOk=/Extracci|extraer|Instrucciones/i.test(await hp.locator('h2').innerText());
   await hp.goto(base+'#emergency',{waitUntil:'domcontentloaded',timeout:5000});await hp.waitForSelector('[data-ack]');
   ok(esOk&&await hp.locator('[data-ack]').count()===1,'Clean-install from handouts/: SW caches both Spanish handout and main app for offline use');
   await hc.close();

   /* Safe waiting-update apply from Settings */
   await op.goto('about:blank');
   await op.goto(base,{waitUntil:'domcontentloaded'});await op.waitForSelector('#in-q');
   fs.writeFileSync(path.join(appDir,'sw.js'),fs.readFileSync(path.join(appDir,'sw.js'),'utf8').replace(/const VERSION = '[^']+'/,"const VERSION = 'compass-test-v364-upd'"));
   fs.writeFileSync(path.join(appDir,'index.html'),fs.readFileSync(path.join(appDir,'index.html'),'utf8').replace(/const VER='[^']+'/,"const VER='9.9.8-updtest'"));
   await op.evaluate(()=>navigator.serviceWorker.getRegistration().then(r=>r.update()));
   await op.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting,null,{timeout:5000});
   await op.evaluate(()=>{S.wt=70;home()});await op.click('#settings summary');
   await op.waitForFunction(()=>/Update waiting/.test(document.getElementById('off-st')?.textContent||''),null,{timeout:5000});
   ok(await op.evaluate(()=>document.getElementById('off-upd').hidden),'Waiting update button stays hidden while patient data is entered');
   await op.evaluate(()=>{newPatient();sosStart(true);home()});await openSet(op);
   await op.waitForFunction(()=>/Update waiting/.test(document.getElementById('off-st')?.textContent||''),null,{timeout:5000});
   ok(await op.evaluate(()=>document.getElementById('off-upd').hidden),'Waiting update button stays hidden while an SOS timer is actively running');
   await op.evaluate(()=>{const r=sosRun();r.end=Date.now();sosSave(r);home();offInspect(false)});await openSet(op);
   await op.waitForFunction(()=>!document.getElementById('off-upd').hidden,null,{timeout:5000});
   await op.click('#off-upd');
   await op.waitForFunction(()=>VER==='9.9.8-updtest',null,{timeout:5000});
   ok(await op.evaluate(()=>VER==='9.9.8-updtest'&&!!sosRun()&&!!sosRun().end),'Apply waiting update reloads cleanly into the new version after SOS timer ends and preserves the ended log');
   await oc.close();srv.close();fs.rmSync(root,{recursive:true,force:true})}}

 console.log('58. v3.65.0: SOS-only view shows every card; review status on SOS cards');
 {const x58=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1}),p58=await x58.newPage();
  await p58.route(/^https?:\/\//,localOnly);await p58.goto(FILE);await p58.click('[data-ack-sos]');
  ok(await p58.evaluate(()=>{const c=[...document.querySelectorAll('#vbody details.em')];return c.length===EMS.length&&c.every(e=>e.getBoundingClientRect().height>=44&&getComputedStyle(e).visibility==='visible')}),'SOS-only view: every emergency card is on screen and visible');
  ok(await p58.evaluate(()=>EMS.every(e=>{const l=document.querySelectorAll('#em-'+e.id+' .rvline'),d=Object.keys(SIGNED_EM).find(k=>SIGNED_EM[k].includes(e.id));return l.length===1&&l[0].textContent===(d?'Reviewed by S. Young, DDS · '+d:'No item-by-item review recorded')})&&Object.values(SIGNED_EM).flat().length===EMS.length),'SOS cards: every card with a recorded review shows its date (20/20 after Batch 18)');
  ok(await p58.evaluate(()=>{S.sosQ='zzz';view('about');home();return S.view==='emergency'&&!S.sosQ&&[...document.querySelectorAll('#vbody details.em')].every(e=>e.getBoundingClientRect().height>=44)}),'SOS-only view: returning from About clears an old filter, so no card stays hidden');
  await p58.evaluate(()=>{setStaff(null);home();view('calc')});await p58.goto(FILE+'#about');
  ok(await p58.evaluate(()=>S.view==='about'),'A tab link followed while Compass is open opens that screen');
  await p58.evaluate(()=>history.back());await p58.waitForFunction(()=>S.view==='calc');ok(true,'System back after that link still returns to the screen before it');
  await p58.evaluate(()=>home());await p58.evaluate(()=>view('calc'));await p58.evaluate(()=>history.back());await p58.waitForFunction(()=>S.view==='decide');await p58.goto(FILE+'#ref');
  ok(await p58.evaluate(()=>S.view==='ref'),'A tab link followed after going back opens too');
  await p58.evaluate(()=>{setStaff('sos');home()});ok(await p58.evaluate(()=>navKey()==='h'&&!NAV.st.length&&!document.querySelector('[data-navback]')),'SOS-only view: the emergency list is the root screen, so Back is never trapped');
  await p58.evaluate(()=>{setStaff(null);home();open('preop')});await p58.click('.cur [data-a="a"][data-v="0"]');await p58.goto(FILE+'#lac');
  ok(await p58.evaluate(()=>S.mod==='preop'&&S.ans.preop.a===false),'Following another link inside a decision never deletes an answer');
  ok(await p58.evaluate(()=>MODS.every(m=>{open(m.id);return S.view!=='mod'||document.querySelectorAll('[data-view="about"]').length===1})&&FIND.every(f=>{openFind(f.id);return document.querySelectorAll('[data-view="about"]').length===1})),'Every module and finding card links to About');
  const g58=await (await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1})).newPage();await g58.route(/^https?:\/\//,localOnly);await g58.goto(FILE);await g58.goto(FILE+'#calc');
  ok(await g58.locator('[data-ack]').count()===1&&await g58.locator('#vbody').count()===0,'A tab link never skips the first-use screen');await g58.context().close();
  await x58.close()}

 console.log('59. v3.67.0: Back closes a picture opened from the root SOS screen');
 {const x59=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1}),p59=await x59.newPage();
  await p59.route(/^https?:\/\//,localOnly);await p59.goto(FILE);await p59.click('[data-ack-sos]');
  await p59.click('#em-lspasm summary');await p59.click('#em-lspasm [data-dg="larson"]');
  ok(await p59.locator('#dgv').count()===1,'SOS-only view: the picture opens');
  await p59.evaluate(()=>history.back());await p59.waitForTimeout(400);
  ok(p59.url().startsWith('file:')&&await p59.evaluate(()=>!document.getElementById('dgv')&&S.view==='emergency'&&document.getElementById('em-lspasm').open),'SOS-only view: Back closes only the picture and stays on the open card');
  await p59.evaluate(()=>{setTimeout(()=>history.back(),50)});await p59.waitForURL('about:blank',{timeout:5000}).catch(()=>{});
  ok(p59.url()==='about:blank','SOS-only view: the next Back leaves the app as before');
  await p59.goto(FILE);await p59.click('#em-lspasm summary');await p59.click('#em-lspasm [data-dg="larson"]');await p59.click('[data-dg-close]');
  await p59.evaluate(()=>{setTimeout(()=>history.back(),50)});await p59.waitForURL('about:blank',{timeout:5000}).catch(()=>{});
  ok(p59.url()==='about:blank','SOS-only view: after the Close button, one Back leaves the app');
  await x59.close()}

 console.log('60a. v3.81.0: only recognized drug, allergy and condition words reach the AI prompt (Codex P1)');
 {const x60a=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1}),p60a=await x60a.newPage();
  await p60a.route(/^https?:\/\//,localOnly);await p60a.goto(FILE);await p60a.click('[data-ack]');await p60a.waitForSelector('#in-q');
  const send=t=>p60a.evaluate(t=>{newPatient();scanOpen(null,{fromLink:true});const e=document.querySelector('#scan-in');e.value=t;e.dispatchEvent(new Event('input',{bubbles:true}));const el=document.getElementById('scansheet'),o={scan:askPrompt('scan',''),unrec:el._parsed.unrec.join(' ')};
   PREOP_SCAN.apply(el._parsed,el._picks,el._ctxOv);S.scanAI=scanKeep(el._parsed,el._picks||{},el._ctxOv||{});scanClose();o.asmt=askPrompt('asmt','');return o},t);
  const bad=[];
  for(const n of ['Smith','Petraitis','Theodosis','García',"O'Brien"])for(const t of [`Medications: ${n} 5 mg, apixaban 5 mg BID`,`Medications: ${n} daily, apixaban 5 mg BID`,`Medications: 5 mg ${n}, apixaban 5 mg BID`,`Medications: ${n} xr 20 mg daily, apixaban 5 mg BID`,`Medications: apixaban 5 mg BID\nAllergies: ${n}, penicillin (per ${n})`,`PMH: gout, ${n}\nMedications: apixaban 5 mg BID`]){
   const r=await send(t),re=new RegExp(n.replace(/^O'/,''),'i');if(re.test(r.scan)||re.test(r.asmt))bad.push(t);if(!/apixaban 5 mg BID/.test(r.scan))bad.push('lost apixaban: '+t)}
  ok(!bad.length,'A person name in the drug, allergy or unrecognized-term slot never reaches the prompt'+(bad.length?': '+bad.join(' | '):''));
  ok(/withheld, check the chart\] 5 mg/.test((await send('Medications: Addison 5 mg, apixaban 5 mg BID')).scan),'A name that is also a disease name is not sent as a drug');
  ok(/Allergies: .*PCN|Allergies: Penicillin/i.test((await send('Medications: apixaban 5 mg BID\nAllergies: PCN (anaphylaxis)')).scan),'PCN allergy is sent');
  const r=await send('Medications: zorbafen 12 mg daily, lisinopril-HCTZ 20 mg daily, levothyroxine 50 mcg daily, hydrocodone/acetaminophen 5/325 mg q6h, MS Contin 15 mg BID, Toprol-XL 50 mg daily, potassium chloride 20 mEq daily, invokana 100 mg daily\nAllergies: zorbafen (hives), latex');
  ok(/drug name withheld, check the chart\] 12 mg daily/.test(r.scan)&&!/zorbafen/i.test(r.scan)&&/zorbafen/i.test(r.unrec),'An unknown drug keeps its dose, is marked withheld and stays on the scan screen');
  ok(/lisinopril-HCTZ 20 mg daily/.test(r.scan)&&/levothyroxine 50 mcg daily/.test(r.scan)&&/potassium chloride 20 meq daily/.test(r.scan)&&/invokana 100 mg daily/.test(r.scan)&&/hydrocodone\/acetaminophen 5\/325 mg q6h/.test(r.scan)&&/MS Contin 15 mg BID/.test(r.scan)&&/Toprol-XL 50 mg daily/.test(r.scan),'Listed drugs, combinations and salts keep their names');
  ok(/Allergies:.*word withheld, check the chart\] \(hives\).*latex/i.test(r.scan),'An unknown allergy is marked withheld with its reaction, never dropped');
  const outBlock=await p60a.evaluate(()=>{
   newPatient();S.pf.age='72';S.wt=80;
   let copied=null,shared=null;
   try{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{copied=t}}})}catch(e){}
   try{Object.defineProperty(navigator,'share',{configurable:true,value:async o=>{shared=o}})}catch(e){}
   askSheet('asmt');const qi=document.querySelector('#askq');qi.value='Check Smith 5 mg before extraction';qi.dispatchEvent(new Event('input',{bubbles:true}));
   const shDisabled=!!document.querySelector('[data-ask-share]').disabled;
   const goBlocked=document.querySelector('[data-ask-go]').classList.contains('ask-blocked');
   document.querySelector('[data-ask-share]').click();
   document.querySelector('[data-ask-go]').click();
   document.querySelector('[data-ask-scrub]').click();
   const scrubbed=qi.value;
   const afterScrubBlocked=!!document.querySelector('[data-ask-share]').disabled;
   return{shDisabled,goBlocked,copied,shared,scrubbed,afterScrubBlocked};
  });
  ok(outBlock.shDisabled&&outBlock.goBlocked&&outBlock.copied===null&&outBlock.shared===null&&!/\bSmith\b/i.test(outBlock.scrubbed)&&!outBlock.afterScrubBlocked,'Outbound Copy/Share blocks "Smith 5 mg" in composed prompt and Scrub redacts it cleanly '+JSON.stringify(outBlock));
  await x60a.close()}

 console.log('60. v3.68.0: Pre-op scan precision (Codex review fixes)');
 {const x60=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1}),p60=await x60.newPage();
  await p60.route(/^https?:\/\//,localOnly);await p60.goto(FILE);await p60.click('[data-ack]');await p60.waitForSelector('#in-q');
  const r=await p60.evaluate(()=>{
   const has=(t,k,v)=>PREOP_SCAN.parse(t).items.some(i=>i.key===k&&(v===undefined||i.val===v));
   return{
    htNoB:!has('PMH: heart transplant','step:preop:b'),
    htTx:has('PMH: heart transplant','f:tx'),
    htValveB:has('PMH: heart transplant with valve regurgitation','step:preop:b',true),
    brNoD:!has('PMH: prior breast radiation, prostate radiotherapy','step:preop:d'),
    hnD:has('PMH: prior head and neck radiation 2021','step:preop:d',true),
    ornD:has('PMH: osteoradionecrosis','step:preop:d',true),
    noGa:!has('no general anesthesia planned','step:preop:e'),
    gaNot:!has('general anesthesia not planned','step:preop:e'),
    priorSed:!has('prior sedation','step:preop:e'),
    hxSed:!has('history of IV sedation','step:preop:e'),
    planSed:has('Plan: 4 surgical extractions under IV sedation','step:preop:e',true),
    planLa:has('Plan: local only','step:preop:e',false)
   };
  });
  ok(r.htNoB&&r.htTx&&r.htValveB,'Heart transplant flags IE step b only when valve disease is mentioned '+JSON.stringify(r));
  ok(r.brNoD&&r.hnD&&r.ornD,'Radiation flags step d only for head-and-neck/jaw exposure or ORN '+JSON.stringify(r));
  ok(r.noGa&&r.gaNot&&r.priorSed&&r.hxSed&&r.planSed&&r.planLa,'Anesthesia step e ignores negated/historical mentions and flags planned cases '+JSON.stringify(r));
  await x60.close()}

 await browser.close();if(persistSrv)await new Promise(r=>persistSrv.close(r));
 
 console.log(`\n${pass} passed, ${fail} failed`);if(fail){console.log(fails.join('\n'));process.exit(1)}
})();
