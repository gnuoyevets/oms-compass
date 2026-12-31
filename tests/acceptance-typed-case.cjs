/* OMS Compass acceptance checks: nothing typed is lost silently (v3.90.0, second review round).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-typed-case.cjs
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
const ticked=p=>p.evaluate(()=>caseParse(S.q).items.filter(i=>i.kind==='f'&&casePicked(i)).map(i=>i.id).sort());
const words=t=>t.trim().split(/\s+/).length;
/* Contract: #unread lists typed text the app did not read; [data-unreadok] marks it checked. S.unread holds it in memory. */
const parse=(p,q)=>p.evaluate(q=>{newPatient();const c=caseParse(q);return c?{f:Object.fromEntries(c.items.filter(i=>i.kind==='f').map(i=>[i.id,{def:i.def,note:i.note,preset:i.preset||{}}])),ctx:Object.fromEntries(c.items.filter(i=>i.kind==='ctx').map(i=>[i.k,{v:i.v,def:i.def}])),un:c.unrec.join(' | ').toLowerCase()}:null},q);
const add=async(p,q)=>{await type(p,q);await p.click('[data-caseadd]');await p.waitForSelector('#qnote');return p.innerText('#qnote')};

test('1. MI, NSTEMI, PE, DVT, stroke, DES and stent are read as cardiovascular disease with their timing, at every age of the event',async()=>{
 const p=await app();
 const r=await p.evaluate(()=>{const bad=[];let n=0;const W=[[1,'days','d30'],[2,'weeks','d30'],[29,'days','d30'],[5,'weeks','m13'],[2,'months','m13'],[3,'months','m13'],[5,'months','m3p'],[11,'months','m3p']];
  for(const e of ['MI','mi','NSTEMI','PE','pe','DVT','stroke','DES','stent'])for(const [k,u,w] of W)for(const med of ['on eliquis','on plavix']){newPatient();const q=`72M ${e} ${k} ${u} ago ${med}, 1 simple extraction local only`,c=caseParse(q),i=c.items.find(x=>x.id==='cardiac');n++;
   if(!i||!i.def)bad.push(q+' not ticked');else if(i.preset.cvType!=='recent'||!(i.preset.cvWin===w||k===3&&i.preset.cvWin==='m3p'))bad.push(q+' '+JSON.stringify(i.preset))}
  return{n,bad:bad.slice(0,8),c:bad.length}});
 same(r.bad,[],r.c+' of '+r.n);
 const t=await add(p,'72M PE 5 weeks ago on eliquis, 1 simple extraction local only');must(/pulmonary embolism/i.test(t)&&/1-3 months/.test(t),'event or timing not in the note: '+t);
 const b=await parse(p,'77F BP 190/110, on plavix, 2 simple extractions');must(b.f.cardiac&&b.f.cardiac.def&&b.f.cardiac.preset.cvType==='htn','BP 190/110 not read');
 await done(p)});

test('2. Nothing typed disappears: every unread word or number is shown on the card and above the note, and the copied note says something is missing until it is marked checked (300 random cases)',async()=>{
 const p=await app();
 const r=await p.evaluate(()=>{let s=77;const rnd=n=>{s=(s*48271)%2147483647;return s%n},bad=[];const L='bcdfghjkqvwxz';
  for(let i=0;i<300;i++){const w=Array.from({length:2+rnd(5)},()=>L[rnd(L.length)]).join(''),num=[`${100+rnd(39)}/${60+rnd(30)}`,`#${1+rnd(32)}`,`${2+rnd(7)}.${1+rnd(9)}`][rnd(3)];newPatient();
   const c=caseParse(`72M on eliquis ${w} ${num}, 2 simple extractions local only`),u=c.unrec.join(' ').toLowerCase();if(!u.includes(w)&&!CASE_KNOWN.test(w))bad.push(w);if(!u.includes(num))bad.push(num)}
  return bad.slice(0,8)});
 same(r,[],'hidden');
 let t=await add(p,'72M on eliquis, metformin, BP 132/78, 2 simple extractions local only');
 const u=await p.innerText('#unread');must(/metformin/i.test(u)&&/132\/78/.test(u),'not listed above the note: '+u);
 must(await p.evaluate(()=>document.getElementById('unread').getBoundingClientRect().top<document.getElementById('qnote').getBoundingClientRect().top),'list is below the note');
 must(!/metformin|132\/78/i.test(t),'typed text copied into the note');must(/2 typed items not included/i.test(t),'note does not say items are missing: '+t);
 await p.click('[data-unreadok]');t=await p.innerText('#qnote');must(!/not included/i.test(t)&&!(await p.$('#unread')),'cannot be marked checked');
 await add(p,'72M on eliquis, metformin, 2 simple extractions local only');await p.evaluate(()=>newPatient());must(!(await p.evaluate(()=>S.unread&&S.unread.length)),'kept after New patient');
 must(!(await p.evaluate(()=>/metformin/i.test(JSON.stringify({...localStorage})+JSON.stringify({...sessionStorage})+location.href))),'stored');
 await done(p)});

test('3. A denial covers the whole list, and never the findings stated after it',async()=>{
 const p=await app();
 for(const [q,no,yes] of [['55F denies chest pain, dvt or stroke, on plavix, 2 simple extractions',['cardiac'],['antiplatelet']],['60M no cad, chf or copd, on eliquis, 1 simple extraction',['cardiac','pulm'],['doac']],['60M no asthma, osa. on eliquis, 1 simple extraction',['pulm'],['doac']],['60M NKDA, afib, on eliquis, 1 simple extraction',[],['cardiac','doac']],['60M no allergies, asthma, 1 simple extraction',[],['pulm']],['60M no aspirin, on plavix, 1 simple extraction',[],['antiplatelet']]]){
  const c=await parse(p,q);no.forEach(id=>must(!c.f[id]||!c.f[id].def,`${q}: ${id} ticked`));yes.forEach(id=>must(c.f[id]&&c.f[id].def,`${q}: ${id} not ticked`));no.forEach(id=>must(c.f[id],`${q}: ${id} not shown`))}
 const o=await parse(p,'60M no asthma, osa. on eliquis, 1 simple extraction');must(/asthma/i.test(o.f.pulm.note)&&/osa/i.test(o.f.pulm.note),'both denied names not shown: '+o.f.pulm.note);
 await done(p)});

test('4. Stopped, past and family items are shown but not ticked; a family history of malignant hyperthermia stays ticked',async()=>{
 const p=await app();
 for(const [q,id] of [['60M off xarelto since 2023, 1 simple extraction','doac'],['60M used to take xarelto, 1 simple extraction','doac'],['60M completed eliquis in 2023, 1 simple extraction','doac'],['60M mother has asthma, 1 simple extraction','pulm'],['60M father had a stroke, 1 simple extraction','cardiac']]){const c=await parse(p,q);must(c.f[id],q+': not shown');must(!c.f[id].def,q+': ticked')}
 for(const [q,id] of [['60M mother had malignant hyperthermia, 1 simple extraction','mh'],['60M on eliquis, off plavix, 1 simple extraction','doac'],['60M on fosamax until 2020, stopped, 1 simple extraction','antires']]){const c=await parse(p,q);must(c.f[id]&&c.f[id].def,q+': not ticked')}
 must(!(await parse(p,'60M on eliquis, off plavix, 1 simple extraction')).f.antiplatelet.def,'plavix ticked');
 await done(p)});

test('5. The short note carries the recorded numbers and event timing, says nothing twice, and has no app counters',async()=>{
 const p=await app();
 const t=await add(p,'70M afib on warfarin INR 3.8, 2 simple extractions local only');must(/INR 3\.8/.test(t),'INR value missing: '+t);must(/afib/i.test(t),'afib missing');
 const r=await p.evaluate(()=>{const bad=[];let s=4242;const rnd=n=>{s=(s*48271)%2147483647;return s%n};
  for(let i=0;i<200;i++){newPatient();S.asmt=[...new Set(Array.from({length:1+rnd(4)},()=>FIND[rnd(FIND.length)].id))];S.pf={proc:['low','high'][rnd(2)],anes:['la','sed'][rnd(2)],urg:'el',...(rnd(2)?{inr:'2.7'}:{})};
   const t=quickNote(asmtModel()),lines=t.split('\n').map(x=>x.replace(/^[A-Z -]+: |^- /,'')),open=(t.match(/^OPEN: (.*)$/m)||['',''])[1].split('; ');
   if(new Set(lines).size!==lines.length)bad.push('line twice '+S.asmt);if(new Set(open).size!==open.length)bad.push('open item twice '+S.asmt);
   if(/more steps? in the full note|not run/i.test(t)&&S.pf.anes==='la')bad.push('app text');if(/more steps? in/i.test(t))bad.push('counter');
   if(S.pf.inr&&S.asmt.includes('warfarin')&&!/INR 2\.7/.test(t))bad.push('INR missing')}
  return[...new Set(bad)].slice(0,8)});same(r,[],'random notes');
 await done(p)});

test('6. Everyday shorthand is read: local, ext x3, ext #19, 90 kg, IV sedation with local',async()=>{
 const p=await app();
 for(const [q,k,v] of [['72M on eliquis, 2 simple extractions, local','anes','la'],['72M on eliquis, 2 simple extractions, IV sedation with local','anes','sed'],['72M on eliquis, ext x3, local','proc','low'],['72M on eliquis, ext x5, local','proc','high'],['72M on eliquis, ext #19, local','proc','low'],['72M on eliquis, ext #1, #16, #17, #32, local','proc','high']]){const c=await parse(p,q);must(c.ctx[k]&&c.ctx[k].v===v,q+': '+JSON.stringify(c.ctx))}
 must(!(await parse(p,'72M on eliquis, 2 simple extractions, local anesthetic allergy')).ctx.anes,'local anesthetic allergy read as local anesthesia');
 await add(p,'72M 90 kg on eliquis, 2 simple extractions, local');same(await p.evaluate(()=>+S.wt),90,'weight');
 await done(p)});

test('7. On an iPhone, the decision and the Copy button are visible without scrolling for a two-problem patient',async()=>{
 const p=await app();await p.setViewportSize({width:390,height:664});await add(p,'72M afib on eliquis, 2 simple extractions local only');
 const r=await p.evaluate(()=>{const y=q=>{const b=document.querySelector(q).getBoundingClientRect(),h=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return[b.top,b.bottom,!!h&&!!h.closest(q)]};return{s:scrollY,d:y('#arest .disp'),c:y('[data-qcopy]'),h:innerHeight}});
 must(r.s===0&&r.d[1]<r.h&&r.c[1]<r.h&&r.c[2],'not on the first screen: '+JSON.stringify(r));await done(p)});

test('8. Scanned text: a lab line under Allergies or Family history is read as a lab, never as an allergy and never dropped',async()=>{
 const p=await app();
 const r=await p.evaluate(()=>{const bad=[];for(const h of ['Allergies: sulfa','Allergies:\nsulfa','Family history: father MI','Family history:\nfather MI'])for(const [lab,k] of [['INR 3.4','inr'],['INR: 3.4','inr'],['Plt 48 K/uL','plt'],['A1c 9.2%','a1c'],['INR 3.4 H','inr']]){newPatient();
   const x=PREOP_SCAN.parse(`${h}\n${lab}\nMeds: warfarin`),ref=PREOP_SCAN.parse(`Labs:\n${lab}\nMeds: warfarin`),labs=z=>z.items.filter(i=>i.kind==='lab').map(i=>i.key+i.label).sort();
   if(x.allergies.some(a=>/inr|plt|a1c/i.test(a)))bad.push(h+' / '+lab+' is an allergy');if(!labs(ref).length||JSON.stringify(labs(x))!==JSON.stringify(labs(ref)))bad.push(h+' / '+lab+' '+JSON.stringify([labs(x),labs(ref)]));if(/sulfa/.test(h)&&!x.allergies.includes('Sulfa'))bad.push('sulfa lost')}
  return bad.slice(0,6)});same(r,[],'labs');await done(p)});


(async()=>{
 const srv=http.createServer((q,r)=>{let f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith(path.sep))f+='index.html';fs.readFile(f,(e,b)=>{r.writeHead(e?404:200,{'content-type':T[path.extname(f).slice(1)]||'application/octet-stream'});r.end(e?'':b)})});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;browser=await chromium.launch();let fail=0;
 for(const [n,f] of tests){try{await f();console.log('PASS',n)}catch(e){fail++;console.log('FAIL',n,'\n   ',e.message.slice(0,900))}}
 await browser.close();srv.close();console.log(`${tests.length-fail}/${tests.length} passed`);process.exit(fail?1:0);
})();
