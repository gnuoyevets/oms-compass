/* OMS Compass acceptance checks: review batch 17 (software behavior only — not clinical validation).
 Self-contained: one numbered check per approved criterion. Run: node tests/acceptance-batch17.cjs
 The quoted wording is what Dr. Young approved on the batch 17 review page, Dec 22, 2026. */
const path=require('path'),fs=require('fs'),http=require('http');const {chromium,devices}=require('playwright');
const ROOT=path.resolve(__dirname,'..'),T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',webmanifest:'application/manifest+json'};
const must=(c,m)=>{if(!c)throw new Error(m)};
const tests=[];const test=(name,fn)=>tests.push([name,fn]);
let browser,BASE;
async function app(mode){const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1,serviceWorkers:'block'});
 const p=await c.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
 await p.route(/^https?:\/\//,r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
 await p.goto(BASE+'manifest.webmanifest');await p.evaluate(m=>{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode',m)},mode);
 await p.goto(BASE);await p.waitForSelector('#in-q');return p}
const PREG='Pregnancy is not a “yes” by itself: weigh MMF (aspiration, nutrition) against anesthesia risk, with obstetrics';
const MO='Ameloblastoma, OKC (formerly KCOT), odontogenic myxoma. Less often: CEOT (Pindborg; often with calcifications), ameloblastic fibroma.';
const MN=['Central giant cell granuloma, aneurysmal bone cyst, cherubism, brown tumor, vascular malformation (image first).','Check calcium, PTH and kidney function before surgery: brown tumor and giant cell granuloma look the same under the microscope. A high PTH raises suspicion of brown tumor even if calcium is not high (kidney disease). Treat the hyperparathyroidism first; some lesions still need surgery.'];
const UO=['Radicular (periapical), dentigerous, unicystic ameloblastoma, AOT, OKC.','Test the pulp. Non-vital tooth + classic periapical lesion: treat the tooth first, then re-image to confirm healing. Biopsy if it persists, enlarges or looks atypical.'];
const UN=['Stafne defect, nasopalatine duct cyst, traumatic (simple) bone cyst, metastasis.','Nasopalatine: suspect a cyst above 6 mm, but a normal canal can be wider; look for expansion on CBCT and test the incisors. Stafne: posterior mandible below the canal, open on the lingual side on CBCT. Surgery is rarely needed; follow with periodic radiographs. Biopsy if atypical.'];
const RL_RED='Pulsation, bruit or unexplained gum bleeding: think vascular — image before any biopsy or extraction.';
/* [module, answers, node, approved text] */
const CASES=[
 ['biopsy',{a:true},'oVasc',['Stop. No biopsy, aspiration or extraction until it is imaged.','Soft tissue: Doppler ultrasound, then MRI/MRA. In bone: contrast CT or CTA. If high-flow is suspected, refer for catheter angiography.']],
 ['rl',{a:true,b:true},'oMo',[MO,RL_RED]],['rl',{a:true,b:false},'oMn',[...MN,RL_RED]],['rl',{a:false,c:true},'oUo',[...UO,RL_RED]],['rl',{a:false,c:false},'oUn',[...UN,RL_RED]],
 ['mandfx',{a:false,b:false,c:true,d:false},'oCondClosed',['Closed treatment. Adults: short elastic MMF, then early function and physiotherapy. Children: early function without MMF.','Children: soft diet and early movement, with guiding elastics if needed. Severe displacement: surgery is an option for an experienced team. Check at 6 and 18 months, then yearly until growth is complete.']],
 ['mandfx',{a:false,b:false,c:false,e:true},'oOrif',['Isolated angle fracture: one superior-border (Champy) miniplate is usually enough; use stronger fixation if comminuted or combined with another fracture. Symphysis: at least 2 lag screws, or plates. Reconstruction plate: at least 3 screws per side, preferably 4, at least 7 mm from the fracture line. Reattach mentalis to prevent chin ptosis.','Behind the facial vessels, the marginal mandibular nerve can run below the border, sometimes more than 2 cm. Submandibular approach: incise 2–3 cm below the border.']],
 ['mandfx',{a:false,b:false,c:false,e:false},'oClosed',['Closed reduction with MMF (arch bars or hybrid bars); plan nutrition first.','Best for non-displaced favorable fractures, minimally displaced comminuted fractures, or developing dentition. Significantly displaced comminution: ORIF with a load-bearing plate. Major soft-tissue loss with too few teeth for MMF: consider external pin fixation. Keep MMF as short as healing allows.']],
 ['periimpl',{a:true,b:true,c:true},'oExp',['Remove the implant; plan site reconstruction and replacement.','Mobile or fractured: remove. Otherwise removal is a decision to make with the patient, based on bone loss, defect shape and recurrence. Replacement implants: about 86% survive in one review, and fewer after a second replacement. Control smoking and bruxism first.']]];
/* Text the user sees without opening the folded author section. */
const seen=(p,id,ans)=>p.evaluate(([id,ans])=>{newPatient();S.ans[id]=ans;open(id);const c=document.getElementById('app').cloneNode(true);c.querySelectorAll('.auhid').forEach(e=>e.remove());return c.textContent.replace(/\s+/g,' ')},[id,ans]);

test('1. Colleague mode shows every approved outcome and note word for word, in full, not folded behind the author section',async()=>{
 const p=await app('colleague');for(const [id,ans,n,txt] of CASES){const t=await seen(p,id,ans);for(const x of txt)must(t.includes(x),`${id}.${n}: missing “${x.slice(0,60)}…”`)}must(!p.errs.length,p.errs[0])});

test('2. The two question screens carry the approved hints: implant fracture is a removal trigger, and pregnancy is no longer listed among the reasons MMF is poorly tolerated but has its own line saying it is not a yes by itself',async()=>{
 const p=await app('colleague');let t=await seen(p,'periimpl',{a:true,b:true});must(t.includes('Mobility, implant fracture, or ≥50% bone loss with little support left'),'implant trigger');
 t=await seen(p,'mandfx',{a:false,b:false,c:false});must(t.includes(PREG),'no pregnancy line');
 const h=await p.evaluate(()=>M('mandfx').nodes.e.h);must(h.includes('MMF poorly tolerated: poorly controlled seizures, psychiatric or neurologic disorder, severe asthma or COPD, severe nausea or eating disorder'),'MMF list');must(h.filter(x=>/pregnan/i.test(x)).length===1,'pregnancy listed twice')});

test('3. The replaced wording is gone from the whole app',async()=>{
 const s=fs.readFileSync(path.join(ROOT,'index.html'),'utf8').replace(/const CHANGES=\[[\s\S]*?\]\}\];/,'');
 for(const r of [/~3\.8% complications/,/≥7° divergence/,/can sit 1 cm below/,/OKC \(KCOT\)/,/high values point to brown tumor/,/duct cyst \(if >6 mm\)/,/elastics over wire/,/favorable, grossly comminuted/,/psychiatric illness, pregnancy/,/Doppler, MRI\/MRA\) before any sampling/,/normal canal up to ~6 mm/])must(!r.test(s),'still in the app: '+r)});

test('4. No pathway step moves: every answer in the four modules leads to the same place, with the same urgency, as before',async()=>{
 const p=await app('colleague');const got=await p.evaluate(()=>Object.fromEntries(['mandfx','periimpl','biopsy','rl'].map(id=>[id,M(id).start+' '+Object.entries(M(id).nodes).map(([k,n])=>[k,n.yes,n.no,n.next,n.tone,n.go].map(x=>x||'-').join(':')).sort().join(' ')])));
 const want={
   "mandfx": "a a:oAir:b:-:-:- b:nAbx:c:-:-:- c:d:e:-:-:- d:oCondOrif:oCondClosed:-:-:- e:oOrif:oClosed:-:-:- nAbx:-:-:c:-:- oAir:-:-:-:urgent:trauma oClosed:-:-:-:-:- oCondClosed:-:-:-:-:- oCondOrif:-:-:-:action:- oOrif:-:-:-:action:-",
   "periimpl": "a a:b:oHealth:-:-:- b:c:oMuc:-:-:- c:oExp:nNS:-:-:- d:oStable:e:-:-:- e:f:oNoSurg:-:-:- f:oRecon:oAccess:-:-:- nNS:-:-:d:-:- oAccess:-:-:-:action:- oExp:-:-:-:action:- oHealth:-:-:-:-:- oMuc:-:-:-:-:- oNoSurg:-:-:-:action:- oRecon:-:-:-:action:- oStable:-:-:-:-:-",
   "biopsy": "a a:oVasc:b:-:-:- b:oVB:c:-:-:- c:oInc:d:-:-:- d:oExc:oInc:-:-:- oExc:-:-:-:-:- oInc:-:-:-:action:- oVB:-:-:-:action:- oVasc:-:-:-:urgent:-",
   "rl": "a a:b:c:-:-:- b:oMo:oMn:-:-:- c:oUo:oUn:-:-:- oMn:-:-:-:action:jaw oMo:-:-:-:action:jaw oUn:-:-:-:-:jaw oUo:-:-:-:-:jaw"
  };
 for(const id in want)must(got[id]===want[id],id+' changed: '+got[id])});

test('5. Every approved outcome cites a published source with a working public link and a check date, never private lecture or board notes, and each source is listed in its module',async()=>{
 const p=await app('colleague');const bad=await p.evaluate(cs=>{const bad=[];for(const [id,,n] of cs){const o=M(id).nodes[n],ks=[o.src,o.src2].filter(Boolean);if(!ks.length)bad.push(id+'.'+n+': none');
  for(const k of ks){const s=SRC[k];if(!s||SRC_AU.includes(k)||SRC_UN.includes(k)||!/^https:\/\//.test(s.u)||!/^2026-12-2\d$/.test(s.chk||''))bad.push(`${id}.${n}: ${k}`);if(!M(id).refs.includes(k))bad.push(`${id} does not list ${k}`)}}
  if(M('rl').refs.includes('board'))bad.push('rl still lists board notes');return bad},CASES);must(!bad.length,bad.join('; '))});

test('6. The rest of the app agrees: the Jaw lesion module (which shows the radiolucency list) gives the same approved text and warns about extraction as well as sampling, and the two Ref lines on nasopalatine cyst and giant cell granuloma match',async()=>{
 const p=await app('colleague');for(const [r,txt] of [[{r_a:true,r_b:true},[MO]],[{r_a:true,r_b:false},MN],[{r_a:false,r_c:true},UO],[{r_a:false,r_c:false},UN]]){const t=await seen(p,'jaw',{a:false,b:false,c:false,...r});
  for(const x of txt)must(t.includes(x),'jaw: missing “'+x.slice(0,60)+'…”');must(t.includes('stop and image before any sampling or extraction'),'jaw banner');must(!/board-review notes/.test(t),'jaw still credits board notes')}
 const ref=await p.evaluate(()=>{view('ref');return document.getElementById('app').textContent});must(/Nasopalatine duct cyst:[^;]*; suspect a cyst above 6 mm, but a normal canal can be wider/.test(ref),'Ref: nasopalatine');must(/CGCG: check calcium, PTH and kidney function before surgery/.test(ref),'Ref: CGCG')});

(async()=>{const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;
 browser=await chromium.launch(process.env.COMPASS_CHROMIUM_EXECUTABLE?{executablePath:process.env.COMPASS_CHROMIUM_EXECUTABLE}:{});let bad=0;
 for(const [n,fn] of tests){try{await fn();console.log('  ✓ '+n)}catch(e){bad++;console.log('  ✗ '+n+'\n      '+String(e.message).split('\n')[0])}}
 console.log(`\nAcceptance (batch 17): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);await browser.close();srv.close();process.exit(bad||tests.length!==6?1:0)})();
