/* OMS Compass acceptance checks: six follow-up gaps chosen by Dr. Young on Dec 31, 2026 (v3.92.0).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-clinical-gaps.cjs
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

const plan=(p,id,pf)=>p.evaluate(([id,pf])=>{newPatient();S.asmt=[id];Object.assign(S.pf,pf);prune();const r=fPlan(FX[id]),m=asmtModel();return{d:r.d,prov:r.prov,act:r.act,steps:r.steps,miss:r.miss,basis:r.basis,txt:[r.act,...r.steps].join(' | '),note:quickNote(m),od:m.od}},[id,pf]);
const scan=(p,q)=>p.evaluate(q=>{newPatient();const it=PREOP_SCAN.parse(q).items,c=it.find(i=>i.id==='cardiac');return{type:c&&c.def?(c.preset||{}).cvType:'NOT TICKED',sym:c&&(c.preset||{}).cvSym,a:it.some(i=>i.key==='step:preop:a'&&i.val===true),ie:it.some(i=>i.id==='ie'&&i.def)}},q);
const AS_RX=/avoid hypotension and tachycardia/i,OTHERS=/HCM \(Class 3|pulmonary hypertension:|BP .180\/110 after rest/i;
/* Every combination, so a fixed example cannot pass on its own. */
const SYM=['syncope','chest pain','dyspnea','dizziness','palpitations','shortness of breath'],WHEN=['yesterday','today','last night','last week','this morning','3 days ago','2 weeks ago'];

test('1. Typed severe AS, "denies chest pain, syncope yesterday": a symptom with its own time after a comma counts as present (every symptom and time), so it defers; a plain denied list, or one with "or"/"and", is still all denied',async()=>{
 const p=await app(),bad=[];
 for(const s of SYM)for(const w of WHEN){const d=s==='chest pain'?'dyspnea':'chest pain',c=await parse(p,`81F severe AS, denies ${d}, ${s} ${w}, 2 simple extractions local only`);if(c.f.cardiac.preset.cvType!=='unstable')bad.push(s+' '+w)}
 same(bad,[],'read as denied');
 must(/DECISION: DEFER/i.test(await add(p,'81F severe AS, denies chest pain, syncope yesterday, 2 simple extractions local only')),'must defer');
 for(const q of ['denies chest pain, syncope','denies chest pain, dyspnea, syncope','denies chest pain or syncope','denies chest pain and syncope today','no syncope, chest pain, or dyspnea','denies chest pain, syncope, dyspnea in the past 6 months']){const c=await parse(p,`81F severe AS, ${q}, 2 simple extractions local only`);must(c.f.cardiac.preset.cvType==='as'&&c.f.cardiac.preset.cvSym===undefined,q+': '+JSON.stringify(c.f.cardiac))}
 await done(p)});

test('2. HOCM, hypertrophic obstructive cardiomyopathy and "aortic/mitral valve stenosis" are read like the names already in the list, typed and scanned; "aortic valve replacement" still ticks the endocarditis finding',async()=>{
 const p=await app(),tail=', 2 simple extractions local only';
 for(const n of ['HOCM','hocm','hypertrophic obstructive cardiomyopathy']){const t=await add(p,'60M '+n+tail);must(/DECISION: DEFER/i.test(t)&&/HCM \(Class 3/i.test(t),n+': '+t);
  const c=await parse(p,'60M '+n+tail);must(!/hocm|hypertrophic|obstructive/.test(c.un)&&!c.f.pulm,n+' left over: '+JSON.stringify(c));const s=await scan(p,'PMH: '+n);must(s.type==='unstable'&&s.a,n+' scanned: '+JSON.stringify(s))}
 must(!((await parse(p,'60M denies HOCM, on eliquis'+tail)).f.cardiac||{}).def,'a denied HOCM is ticked');
 const c=await parse(p,'81F severe aortic valve stenosis'+tail);must(c.f.cardiac&&c.f.cardiac.def&&c.f.cardiac.preset.cvType==='as'&&!(c.f.ie&&c.f.ie.def),'typed valve stenosis: '+JSON.stringify(c.f));
 const a=await scan(p,'PMH: severe aortic valve stenosis');must(a.type==='as'&&!a.ie,'scanned valve stenosis: '+JSON.stringify(a));
 const m=await scan(p,'PMH: severe mitral valve stenosis');must(m.type==='unstable'&&!m.ie,'scanned mitral: '+JSON.stringify(m));
 must((await scan(p,'PMH: aortic valve replacement')).ie&&(await scan(p,'PMH: severe aortic valve stenosis, aortic valve replacement')).ie,'valve replacement lost');
 await done(p)});

test('3. Scanned "severe AS" alone is Verify first with only the aortic stenosis caution, as when typed; a symptom, critical or symptomatic AS, heart failure, low EF, an undated or recent heart event, another unstable condition or BP 180/110 or higher still defers; Pre-op clearance step 1 stays ticked',async()=>{
 const p=await app();
 for(const q of ['PMH: severe AS','PMH: Severe aortic stenosis','PMH: severe aortic stenosis\nROS: denies chest pain, syncope, dyspnea','Active Meds: metoprolol 25 mg\nPMH: severe AS, HTN\nVitals: BP 138/76','OMS-SCAN\nConditions: severe aortic stenosis']){
  const s=await scan(p,q);must(s.type==='as'&&s.sym===undefined&&s.a,q+': '+JSON.stringify(s))}
 const extra=['syncope last week','chest pain on exertion','critical aortic stenosis','symptomatic AS','decompensated heart failure','CHF','EF 35%','MI','stroke 2 months ago','HCM','severe pulmonary hypertension','unstable angina','AFib with RVR'],bad=[];
 for(const x of extra)for(const q of [`PMH: severe AS, ${x}`,`PMH: ${x}\nProblems: severe aortic stenosis`]){const s=await scan(p,q);if(s.type!=='unstable'&&s.type!=='recent')bad.push(q)}
 for(const q of ['PMH: severe AS\nROS: dyspnea on exertion','PMH: severe AS\nVitals: BP 186/94','PMH: severe AS\nVitals: BP 150/112']){const s=await scan(p,q);if(s.type!=='unstable')bad.push(q)}
 same(bad,[],'no longer defers');
 const r=await p.evaluate(()=>{newPatient();const c=PREOP_SCAN.parse('PMH: severe AS').items.find(i=>i.id==='cardiac');S.asmt=['cardiac'];Object.assign(S.pf,{proc:'low',anes:'la',urg:'el'},c.preset);prune();const f=fPlan(FX.cardiac);return{d:f.d,prov:f.prov,t:[f.act,...f.steps].join(' | ')}});
 must(r.d==='investigate'&&r.prov&&/symptom/i.test(r.t)&&/echo/i.test(r.t)&&AS_RX.test(r.t)&&!OTHERS.test(r.t),JSON.stringify(r));
 await done(p)});

test('4. Xarelto or Savaysa, higher-bleeding surgery, morning dose already taken: elective is rescheduled (Dr. Young’s rule), urgent waits until later in the day where possible (SDCEP 2022), urgency not said is Verify first; not taken, evening dosing and simple extractions are unchanged',async()=>{
 const p=await app();
 for(const doacAg of ['riv','edo']){const D={proc:'high',anes:'la',urg:'el',doacAg,ap:'n'};
  for(const doacTime of ['am',undefined]){const T=doacTime?{doacTime}:{};
   const e=await plan(p,'doac',{...D,...T,doacTook:'y'});must(e.d==='defer'&&e.basis==='au'&&/reschedule/i.test(e.act)&&/Dr\. Young/.test(e.act)&&/reschedule/i.test(e.note)&&/delay (that|the morning) dose until 4 h after hemostasis/i.test(e.txt),'elective: '+JSON.stringify(e));
   const u=await plan(p,'doac',{...D,...T,urg:'urg',doacTook:'y'});must(u.d==='modify'&&/later in the day where possible/i.test(u.act)&&/SDCEP/.test(u.act)&&!/reschedule/i.test(u.act)&&/next dose as usual the following morning/i.test(u.txt)&&!/evening dose|skip the morning/i.test(u.txt),'urgent: '+JSON.stringify(u));
   for(const urg of [undefined,'u']){const x=await plan(p,'doac',{...D,...T,urg,doacTook:'y'});must(x.d==='investigate'&&x.prov,'urgency '+urg+': '+JSON.stringify(x))}
   must((await plan(p,'doac',{...D,...T,doacTook:'y',ap:'y'})).d==='defer','antiplatelet must not lower it')}
  for(const took of [undefined,'n','u']){const n=await plan(p,'doac',{...D,doacTime:'am',...(took?{doacTook:took}:{})});must(n.d==='modify'&&!n.prov&&/delay that dose until 4 h/i.test(n.act),'not taken: '+JSON.stringify(n));if(took!=='n')must(/already taken/i.test(n.txt),'no word on a dose already taken')}
  for(const took of ['y',undefined]){const n=await plan(p,'doac',{...D,doacTime:'pm',...(took?{doacTook:took}:{})});must(n.d==='modify'&&/taken in the evening: no change/i.test(n.act),'evening: '+JSON.stringify(n))}
  must(/without interruption/i.test((await plan(p,'doac',{...D,proc:'low',doacTook:'y'})).act),'simple extractions changed')}
 await done(p)});

test('5. Heart event 3–12 months ago with "Was a stent placed?" answered No: the stent waiting windows do not show and the plan is the same as past the full window; Yes or not answered keeps today’s wait, and not answered lists the stent question; a stent recorded on the antiplatelet finding still counts',async()=>{
 const p=await app(),WAIT=/DES|stent wait|6 mo|12 mo|12-month/i;
 for(const proc of ['low','high'])for(const urg of ['el','urg'])for(const atStop of ['n','y',undefined]){const B={proc,anes:'la',urg,cvType:'recent',cvSym:'n',cvHf:'n',...(atStop?{atStop}:{})},tag=JSON.stringify([proc,urg,atStop]);
  const n=await plan(p,'cardiac',{...B,cvWin:'m3p',cvStent:'n'}),past=await plan(p,'cardiac',{...B,cvWin:'past',cvStent:'n'});
  must(!WAIT.test(n.txt+n.miss.join()),tag+' still shows a stent wait: '+n.txt);same([n.d,n.prov,n.act,n.steps],[past.d,past.prov,past.act,past.steps],tag+' differs from past the full window');
  const y=await plan(p,'cardiac',{...B,cvWin:'m3p',cvStent:'y'});must(WAIT.test(y.txt),tag+' stent lost its wait: '+y.txt);
  const q=await plan(p,'cardiac',{...B,cvWin:'m3p'});same([q.d,q.act],[y.d,y.act],tag+' not answered must match Yes');if(q.prov)must(q.miss.some(x=>/stent placed/i.test(x)),tag+' does not ask: '+JSON.stringify(q.miss));
  const s=await plan(p,'cardiac',{...B,cvWin:'m3p',cvStent:'n',stent:'y'});must(WAIT.test(s.txt),tag+' conflicting stent answer dropped the wait: '+s.txt)}
 must((await plan(p,'cardiac',{proc:'low',anes:'la',urg:'el',cvType:'recent',cvWin:'m3p',cvStent:'n',cvSym:'y',cvHf:'n'})).d==='defer','symptoms must defer');
 for(const cvWin of ['d30','m13'])must((await plan(p,'cardiac',{proc:'low',anes:'la',urg:'el',cvType:'recent',cvWin,cvStent:'n',cvSym:'n',cvHf:'n'})).d==='defer','under 3 months must defer');
 await done(p)});


(async()=>{
 const srv=http.createServer((q,r)=>{let f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith(path.sep))f+='index.html';fs.readFile(f,(e,b)=>{r.writeHead(e?404:200,{'content-type':T[path.extname(f).slice(1)]||'application/octet-stream'});r.end(e?'':b)})});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;browser=await chromium.launch();let fail=0;
 for(const [n,f] of tests){try{await f();console.log('PASS',n)}catch(e){fail++;console.log('FAIL',n,'\n   ',e.message.slice(0,900))}}
 await browser.close();srv.close();console.log(`${tests.length-fail}/${tests.length} passed`);process.exit(fail?1:0);
})();
