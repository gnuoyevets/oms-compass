/* OMS Compass acceptance checks: seven clinical rule changes directed by Dr. Young on Dec 30, 2026 (v3.91.0).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-clinical-seven.cjs
   Serves the repository on a local http server; every outside request is blocked. All patients are invented. */
const path=require('path'),fs=require('fs'),http=require('http');const {chromium,devices}=require('playwright');
const ROOT=path.resolve(__dirname,'..'),T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',webmanifest:'application/manifest+json'};
const must=(c,m)=>{if(!c)throw new Error(m)};
const same=(a,b,m)=>must(JSON.stringify(a)===JSON.stringify(b),m+': got '+JSON.stringify(a)+', expected '+JSON.stringify(b));
const tests=[];const test=(name,fn)=>tests.push([name,fn]);
let browser,BASE;

async function app(){
 const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1,serviceWorkers:'block'});
 const p=await c.newPage();p.setDefaultTimeout(5000);p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
 await p.route(/^https?:\/\//,r=>new URL(r.request().url()).hostname!=='127.0.0.1'?r.abort():r.continue());
 await p.goto(BASE+'manifest.webmanifest');await p.evaluate(()=>{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode','colleague')});
 await p.goto(BASE);await p.waitForSelector('#in-q');
 await p.evaluate(()=>{window.__c=null;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:t=>{window.__c=t;return Promise.resolve()}}})});
 return p;
}
const done=async p=>{same(p.errs,[],'page errors');await p.context().close()};
/* Type on Home and use the real card. */
const type=async(p,q)=>{await p.evaluate(()=>{newPatient();home()});await p.fill('#in-q',q);await p.waitForSelector('.casecard')};
const parse=(p,q)=>p.evaluate(q=>{newPatient();const c=caseParse(q);return c?{f:Object.fromEntries(c.items.filter(i=>i.kind==='f').map(i=>[i.id,{def:i.def,note:i.note,preset:i.preset||{}}])),ctx:Object.fromEntries(c.items.filter(i=>i.kind==='ctx').map(i=>[i.k,{v:i.v,def:i.def}])),un:c.unrec.join(' | ').toLowerCase()}:null},q);
const add=async(p,q)=>{await type(p,q);await p.click('[data-caseadd]');await p.waitForSelector('#qnote');return p.innerText('#qnote')};

/* Contract, new answers: cvWhich (as|ms|ph|hcm|oth) which unstable condition; cvStent (y|n) stent placed; arDmab (y|n) denosumab (Prolia); doacTook (y|n) morning dose already taken. */
const plan=(p,id,pf,names)=>p.evaluate(([id,pf,names])=>{newPatient();S.asmt=[id];Object.assign(S.pf,pf);if(names)S.fnames={[id]:names};prune();const r=fPlan(FX[id]),m=asmtModel();return{d:r.d,prov:r.prov,act:r.act,steps:r.steps,tags:r.tags,miss:r.miss,txt:[r.act,...r.steps].join(' | '),note:quickNote(m),od:m.od}},[id,pf,names||null]);
const LOW={proc:'low',anes:'la',urg:'el'},HIGH={proc:'high',anes:'la',urg:'el'};
const RX={as:/avoid hypotension and tachycardia/i,ph:/pulmonary hypertension:/i,hcm:/HCM \(Class 3/i,bp:/BP .180\/110 after rest/i};
const PROLIA=/3.4 months after the last dose/i,DAPT=/dual antiplatelet therapy after a stent|do not stop DAPT/i;

test('1. Typed "severe AS" asks about symptoms, an echo within a year and the procedure, instead of assuming it is unstable; stated symptoms, critical AS, another unstable condition or BP 190/110 still defer',async()=>{
 const p=await app();
 for(const q of ['81F severe AS, 2 simple extractions local only','81F severe aortic stenosis, 2 simple extractions local only','81F severe AS denies syncope or chest pain, 2 simple extractions local only']){
  const c=await parse(p,q);must(c.f.cardiac&&c.f.cardiac.def&&c.f.cardiac.preset.cvType==='as'&&c.f.cardiac.preset.cvSym===undefined,q+': '+JSON.stringify(c.f.cardiac));
  const t=await add(p,q);must(/DECISION: VERIFY/i.test(t)&&/symptom/i.test(t)&&/echo/i.test(t)&&RX.as.test(t),q+' note: '+t);must(!/HCM|without symptoms|no symptoms/i.test(t),q+' says too much: '+t)}
 for(const q of ['81F severe AS with syncope, 2 simple extractions','81F severe AS, chest pain on exertion, 2 simple extractions','81F symptomatic severe AS, 2 simple extractions','81F critical aortic stenosis, 2 simple extractions','81F severe AS, decompensated heart failure, 2 simple extractions','81F severe AS, HCM, 2 simple extractions','81F severe AS, BP 190/110, 2 simple extractions']){
  const t=await add(p,q);must(/DECISION: DEFER/i.test(t),q+' must defer: '+t)}
 const A={...LOW,cvType:'as',cvHf:'n'};
 const ok=await plan(p,'cardiac',{...A,cvSym:'n',cvEcho:'y'});must(ok.d==='modify'&&!ok.prov,'normal echo, no symptoms, simple: '+JSON.stringify(ok));
 for(const x of [{cvEcho:'y'},{cvSym:'u',cvEcho:'y'},{cvSym:'n'},{cvSym:'n',cvEcho:'n'},{cvSym:'n',cvEcho:'y',proc:'high'},{cvSym:'n',cvEcho:'y',anes:'sed'}])must(!['proceed','modify'].includes((await plan(p,'cardiac',{...A,...x})).d),'must not proceed: '+JSON.stringify(x));
 await done(p)});

test('2. An unstable heart condition prints the caution for that condition only; if it was not said which, every caution stays',async()=>{
 const p=await app();
 for(const urg of ['el','urg'])for(const [w,keep] of [['as',['as']],['ms',[]],['ph',['ph']],['hcm',['hcm']],['oth',[]],[undefined,['ph','hcm','bp']],['u',['ph','hcm','bp']]]){
  const r=await plan(p,'cardiac',{...LOW,urg,cvType:'unstable',cvSym:'y',cvHf:'n',...(w?{cvWhich:w}:{})});must(r.d===(urg==='urg'?'refer':'defer'),w+' '+r.d);
  Object.entries(RX).forEach(([k,x])=>{if(!w||w==='u'){if(k!=='as')must(x.test(r.txt),`${w}: ${k} lost`)}else must(x.test(r.txt)===keep.includes(k),`${w}: ${k} caution wrong: ${r.txt}`)})}
 const bp=await plan(p,'cardiac',{...LOW,cvType:'htn',cvSym:'n'});must(bp.d==='defer'&&RX.bp.test(bp.txt)&&!RX.hcm.test(bp.txt)&&!RX.ph.test(bp.txt),'BP: '+bp.txt);
 const as=await plan(p,'cardiac',{...LOW,cvType:'as',cvSym:'y',cvEcho:'y'});must(as.d==='defer'&&RX.as.test(as.txt)&&!RX.hcm.test(as.txt),'AS with symptoms: '+as.txt);
 const t=await add(p,'60M HCM, 1 simple extraction local only');must(/HCM \(Class 3/i.test(t),'HCM caution lost: '+t);
 await done(p)});

test('3. Stable heart disease is Verify first until symptoms are answered (every procedure, anesthesia and urgency)',async()=>{
 const p=await app();
 for(const proc of ['none','low','high','major',undefined])for(const anes of ['la','sed','ga'])for(const urg of ['el','urg'])for(const cvSym of [undefined,'u']){const pf={anes,urg,cvType:'stable',cvHf:'n',...(proc?{proc}:{}),...(cvSym?{cvSym}:{})},r=await plan(p,'cardiac',pf);
  must(r.d==='investigate'&&r.prov&&/symptom/i.test(r.act),JSON.stringify(pf)+': '+r.d+' '+r.act)}
 const ok=await plan(p,'cardiac',{...LOW,cvType:'stable',cvSym:'n',cvHf:'n'});must(ok.d==='modify'&&!ok.prov,'no symptoms: '+JSON.stringify(ok));
 must((await plan(p,'cardiac',{...LOW,cvType:'stable',cvSym:'y',cvHf:'n'})).d==='defer','symptoms must defer');
 await done(p)});

test('4. Cancer dosing (Xgeva, Zometa) gives a plan for a tooth that cannot be restored: crown removal and root canal treatment of the roots, extraction only if necessary; still deferred, still no implants',async()=>{
 const p=await app();
 for(const q of ['64F xgeva, 1 simple extraction local only','64F zometa, 1 simple extraction local only']){const t=await add(p,q+', no exposed bone');
  must(/crown/i.test(t)&&/endodontic/i.test(t)&&/extract only if necessary/i.test(t)&&/avoid elective extractions and implants/i.test(t)&&/DEFER/.test(t),q+': '+t);must(!PROLIA.test(t),'Prolia timing for '+q)}
 const o=await plan(p,'antires',{...LOW,arInd:'osteo',exposed:'n',arSteroid:'n',arDmab:'n'});must(o.d==='modify'&&!/crown/i.test(o.txt),'osteoporosis dosing changed: '+o.txt);
 await done(p)});

test('5. Cirrhosis recorded, then answered No: Verify first, says the two disagree, keeps the NSAID caution and never gives "No letter"; hepatitis without cirrhosis is unchanged',async()=>{
 const p=await app();await add(p,'58M cirrhosis, 1 simple extraction local only');
 const r=await p.evaluate(()=>{Object.assign(S.pf,{lvDec:'n',lvAct:'n'});prune();const f=fPlan(FX.liver),m=asmtModel(),v=CONSULT.liver.rule(S.pf);const a={d:f.d,prov:f.prov,tags:f.tags,txt:[f.act,...f.steps].join(' | '),note:quickNote(m),v:v[0]};S.pf.lvAct='y';S.pf.lvLab='n';const g=fPlan(FX.liver);return{...a,yes:g.d,yp:g.prov}});
 must(r.d==='investigate'&&r.prov&&/cirrhosis/i.test(r.txt)&&/disagree|conflict/i.test(r.txt),'not flagged: '+JSON.stringify(r));must(r.tags.includes('nsaid')&&/avoid systemic NSAIDs/i.test(r.note),'NSAID caution lost: '+r.note);must(!/No decompensation, cirrhosis/i.test(r.note),'note contradicts itself: '+r.note);must(r.v!=='no','consult says no letter');
 must(r.yes==='modify'&&!r.yp,'answering Yes must resolve it: '+JSON.stringify(r));
 const h=await plan(p,'liver',{...LOW,lvDec:'n',lvAct:'n'},['hepatitis c']);must(h.d==='modify'&&!h.tags.includes('nsaid'),'hepatitis changed: '+JSON.stringify(h));
 await done(p)});

test('6. Eliquis or Pradaxa, higher-bleeding surgery, morning dose already taken: elective is rescheduled, urgent waits until later that day, urgency not said is Verify first',async()=>{
 const p=await app();
 for(const doacAg of ['api','dab']){const D={...HIGH,doacAg,ap:'n'};
  const e=await plan(p,'doac',{...D,doacTook:'y'});must(e.d==='defer'&&/reschedule/i.test(e.act)&&/Dr\. Young/.test(e.act)&&/reschedule/i.test(e.note),'elective: '+JSON.stringify(e));
  const u=await plan(p,'doac',{...D,urg:'urg',doacTook:'y'});must(u.d==='modify'&&/later (in the|that) day/i.test(u.act)&&!/reschedule/i.test(u.act)&&u.steps.some(x=>/4 h after hemostasis/.test(x)),'urgent: '+JSON.stringify(u));
  for(const urg of [undefined,'u']){const x=await plan(p,'doac',{...D,urg,doacTook:'y'});must(x.d==='investigate'&&x.prov,'urgency '+urg+': '+JSON.stringify(x))}
  for(const took of [undefined,'n','u']){const n=await plan(p,'doac',{...D,...(took?{doacTook:took}:{})});must(n.d==='modify'&&!n.prov&&/skip the morning dose/i.test(n.act),'not taken: '+JSON.stringify(n));if(took!=='n')must(/already taken/i.test(n.txt),'no word on a dose already taken')}
  const c=await plan(p,'doac',{...D,doacTook:'y',ap:'y'});must(c.d==='defer','antiplatelet must not lower it');
  must(/without interruption/i.test((await plan(p,'doac',{...D,proc:'low',doacTook:'y'})).act),'1-3 simple extractions changed')}
 await done(p)});

test('7. The Prolia timing paragraph shows for Prolia only: never for Fosamax, Reclast, Evenity or Xgeva; if the drug was not said, the app asks',async()=>{
 const p=await app(),q=d=>`74F ${d}, 1 simple extraction local only`;
 for(const d of ['fosamax','actonel','boniva','reclast','evenity','xgeva','zometa','alendronate']){await add(p,q(d));const r=await p.evaluate(()=>{Object.assign(S.pf,{exposed:'n',arSteroid:'n'});if(!S.pf.arInd)S.pf.arInd='osteo';prune();const f=fPlan(FX.antires);return[f.act,...f.steps].join(' | ')});must(!PROLIA.test(r),d+': '+r)}
 await add(p,q('prolia'));const r=await p.evaluate(()=>{Object.assign(S.pf,{exposed:'n',arSteroid:'n'});prune();const f=fPlan(FX.antires);return{t:f.steps.join(' | '),v:f.prov}});must(PROLIA.test(r.t)&&/never let a dose lapse/i.test(r.t)&&!r.v,'Prolia: '+JSON.stringify(r));
 const u=await plan(p,'antires',{...LOW,arInd:'osteo',exposed:'n',arSteroid:'n'});must(!PROLIA.test(u.txt)&&u.prov&&u.miss.some(x=>/prolia/i.test(x)),'drug not said: '+JSON.stringify(u));
 await done(p)});

test('8. The stent and dual antiplatelet warning shows only when a stent is recorded; under 3 months with the stent not answered, the app asks; the decision does not change',async()=>{
 const p=await app();
 for(const cvWin of ['d30','m13'])for(const urg of ['el','urg']){const R={...LOW,urg,cvType:'recent',cvWin,cvSym:'n',cvHf:'n'};
  for(const [s,on] of [['y',true],['n',false],[undefined,false],['u',false]]){const r=await plan(p,'cardiac',{...R,...(s?{cvStent:s}:{})});must(DAPT.test(r.txt)===on,`${cvWin} ${urg} stent=${s}: ${r.txt}`);must(r.d===(urg==='urg'?'refer':'defer'),'decision changed: '+r.d);if(s!=='y'&&s!=='n')must(r.miss.some(x=>/stent/i.test(x)),'does not ask about a stent')}}
 for(const e of ['PE','MI','stroke'])must(!DAPT.test(await add(p,`72M ${e} 5 weeks ago on eliquis, 1 simple extraction local only`)),e+' gets the stent warning');
 for(const e of ['stent','DES','drug eluting stent'])must(DAPT.test(await add(p,`72M ${e} 5 weeks ago on plavix, 1 simple extraction local only`)),e+' lost the stent warning');
 must(!DAPT.test(await add(p,'72M MI 5 weeks ago no stent, on eliquis, 1 simple extraction local only')),'"no stent" gets the warning');
 must(await p.evaluate(()=>{const i=PREOP_SCAN.parse('PMH: coronary stent 5 weeks ago').items.find(i=>i.id==='cardiac');return i&&i.preset.cvStent==='y'}),'a scanned stent is not recorded');
 await done(p)});


(async()=>{
 const srv=http.createServer((q,r)=>{let f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith(path.sep))f+='index.html';fs.readFile(f,(e,b)=>{r.writeHead(e?404:200,{'content-type':T[path.extname(f).slice(1)]||'application/octet-stream'});r.end(e?'':b)})});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;browser=await chromium.launch();let fail=0;
 for(const [n,f] of tests){try{await f();console.log('PASS',n)}catch(e){fail++;console.log('FAIL',n,'\n   ',e.message.slice(0,900))}}
 await browser.close();srv.close();console.log(`${tests.length-fail}/${tests.length} passed`);process.exit(fail?1:0);
})();
