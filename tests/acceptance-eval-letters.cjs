/* OMS Compass acceptance checks: evaluation plan (#evaluation) and "Who needs a letter" page (#letters), v3.93.0.
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-eval-letters.cjs
   Serves the repository on a local http server; every outside request is blocked. All offices and patients are invented. */
const path=require('path'),fs=require('fs'),http=require('http');const {chromium,devices}=require('playwright');
const ROOT=path.resolve(__dirname,'..'),T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',webmanifest:'application/manifest+json'};
const must=(c,m)=>{if(!c)throw new Error(m)};
const same=(a,b,m)=>must(JSON.stringify(a)===JSON.stringify(b),m+': got '+JSON.stringify(a)+', expected '+JSON.stringify(b));
const tests=[];const test=(name,fn)=>tests.push([name,fn]);
let browser,BASE;
const NOW='2027-02-10T12:00:00';

async function app({hash='',ack=true,mode='colleague',staff='',path:pth=''}={}){
 const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1,serviceWorkers:'block',acceptDownloads:true});
 const p=await c.newPage();p.setDefaultTimeout(5000);p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
 await p.route(/^https?:\/\//,r=>new URL(r.request().url()).hostname!=='127.0.0.1'?r.abort():r.continue());
 await p.clock.setFixedTime(new Date(NOW));
 await p.goto(BASE+'manifest.webmanifest');await p.evaluate(([a,m,s])=>{if(a)localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode',m);if(s)localStorage.setItem('oms_compass_staff',s)},[ack,mode,staff]);
 await p.goto(BASE+pth+(hash?'#'+hash:''));await p.evaluate(()=>{window.print=()=>{window.__printed=(window.__printed||0)+1;window.__html=(document.getElementById('rd-print')||{}).innerText||''}});
 return p;
}
const done=async p=>{same(p.errs,[],'page errors');await p.context().close()};
const text=p=>p.evaluate(()=>document.getElementById('app')?document.getElementById('app').innerText:document.body.innerText);
/* An invented office with any part of its records filled in. f: which parts are complete. */
const office=(p,f)=>p.evaluate(f=>{const now=Date.now(),on=k=>f==='all'||f.includes(k);Object.keys(localStorage).forEach(k=>{if(!['omsCompassAck','oms_compass_practice_mode','oms_compass_staff'].includes(k))localStorage.removeItem(k)});
 if(on('office')){prSave({n:'Harbor Oral Surgery'});setOwnPh('6175550100');LS.set(AD_KEY+'own','1 Main St, Boston MA')}
 if(on('ems'))LS.set(EMS_KEY+'own','Side door, ramp');
 if(on('team'))tmSave({a:'Surgeon',d:'Assistant 1',c:'Front desk',r:'Assistant 2'});
 if(on('certs'))ctSave({p:[{n:'Surgeon',t:'ACLS',x:'2028-06'},{n:'Assistant 1',t:'BLS',x:'2028-07'}],oae:'2022-03',sim:''});
 if(on('cart'))cartSave({items:DRUG_CATS.map(([k,l])=>({n:l,x:on('expiry')?'2028-05':'',...(on('cats')?{k}:{})})),checks:on('cartcheck')?[now-864e5]:[],na:false});
 const s={};EQUIP.forEach((g,i)=>{if(on('eq'+i))g[1].forEach(r=>s[r[0]]='ok')});eqSave({s,checks:on('eqcheck')?[now-864e5]:[]});
 const r={};EMS.forEach((e,i)=>{if(on('sos'+Math.floor(i/4)))r[e.id]={d:now-864e5,by:'Surgeon',h:rvHash(e)}});rvSave({by:'Surgeon',r});
 if(on('drill'))LS.set(DL_KEY,JSON.stringify([{t0:now-5*864e5,end:now-5*864e5+6e5,n:4,t911:null,c:[EMS[0].t]}]));return pktGaps()},f);
const PARTS=['office','ems','team','certs','cart','expiry','cats','cartcheck','eq0','eq1','eq2','eq3','eq4','eq5','eq6','eq7','eqcheck','sos0','sos1','sos2','sos3','sos4','drill'];
const rng=s=>()=>(s=Math.imul(s^s>>>15,s|1),s^=s+Math.imul(s^s>>>7,s|61),((s^s>>>14)>>>0)/4294967296);
const setDate=async(p,d)=>{await p.evaluate(d=>{const i=document.getElementById('ev-date');i.value=d;i.dispatchEvent(new Event('change',{bubbles:true}))},d)};
const plan=p=>p.evaluate(()=>{const e=evPlan();return{date:e.date,left:e.left,per:e.per,tasks:e.tasks.map(t=>({k:t.k,t:t.t,ok:t.ok})),next:e.next&&e.next.k}});

test('1. Both links open their page on a phone that has never used Compass: the safety notice, then the page, with nothing else to set up; the evaluation page also opens in Staff view, and the letters page does not',async()=>{
 for(const [hash,re] of [['evaluation',/evaluation/i],['letters',/who needs a letter/i]]){
  const p=await app({hash,ack:false});must(await p.$('[data-ack]')&&!await p.$('#ev-date,#lt-q'),hash+': safety notice skipped');await p.click('[data-ack]');
  await p.waitForSelector(hash==='evaluation'?'#ev-date':'#lt-q');must(re.test(await text(p)),hash+' title');
  must((await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth))<=0,hash+' scrolls sideways');await done(p)}
 const s=await app({hash:'evaluation',staff:'1'});await s.waitForSelector('#ev-date');await done(s);
 const l=await app({hash:'letters',staff:'1'});must(!await l.$('#lt-q'),'letters page opened in Staff view');await done(l)});

test('2. The plan is at most 30 tasks and ticks itself from the office records already on the phone; when every task is done, the inspection packet has nothing open except the four-drills-a-year count and the evaluation date itself (200 random offices)',async()=>{
 const p=await app({hash:'evaluation'});await p.waitForSelector('#ev-date');
 const none=await office(p,[]),a=await plan(p);must(none.length>5&&a.tasks.length>=10&&a.tasks.length<=30&&a.tasks.every(t=>!t.ok),'empty office: '+JSON.stringify(a.tasks));
 const left=await office(p,'all'),z=await plan(p);must(z.tasks.every(t=>t.ok),'complete office not done: '+JSON.stringify(z.tasks.filter(t=>!t.ok)));
 must(left.every(x=>/mock drills logged|evaluation/i.test(x)),'packet still open: '+JSON.stringify(left));
 const r=rng(20270210);for(let i=0;i<200;i++){const f=PARTS.filter(()=>r()<0.75),g=(await office(p,f)).filter(x=>!/mock drills logged|evaluation/i.test(x)),x=await plan(p),open=x.tasks.filter(t=>!t.ok);
  must((open.length===0)===(g.length===0),`office ${JSON.stringify(f)}: ${open.length} tasks open, packet gaps ${JSON.stringify(g)}`);same(x.next||null,open.length?open[0].k:null,'next task')}
 await done(p)});

test('3. With a date set, the page shows the days left, the next task with a button that opens it, and how many a day are needed; a date today or past asks what happened; it never says the office is ready, compliant or will pass',async()=>{
 const p=await app({hash:'evaluation'});await p.waitForSelector('#ev-date');await office(p,['office']);
 for(const [d,left] of [['2027-03-12',30],['2027-02-17',7],['2027-02-11',1]]){await setDate(p,d);const x=await plan(p),open=x.tasks.filter(t=>!t.ok).length,t=await text(p);same(x.left,left,d+' days left');same(x.per,Math.max(1,Math.ceil(open/left)),d+' a day');must(new RegExp('\\b'+left+' days? ').test(t),d+' not shown: '+t.slice(0,400));if(x.per>1)must(new RegExp('\\b'+x.per+' a day').test(t),d+' pace not shown')}
 const nx=await plan(p);must((await p.innerText('#ev-next')).includes(nx.tasks.find(t=>t.k===nx.next).t),'next task not shown');
 await p.click('#ev-next button');await p.waitForSelector('#ready[open]');
 await p.evaluate(()=>view('evaluation'));for(const d of ['2027-02-10','2027-01-20']){await setDate(p,d);must(await p.$('[data-ev="done"]'),d+': no way to record it')}
 await office(p,'all');await p.evaluate(()=>view('evaluation'));await setDate(p,'2027-03-12');const t=await text(p);must(!/\b(you are ready|fully ready|compliant|you will pass|guarantee)/i.test(t),'overclaims: '+t);must(/not an official AAOMS/i.test(t)&&/state/i.test(t),'limits not stated');must(/1 of 4/.test(t),'drill count hidden');
 await done(p)});

test('4. The calendar file holds one reminder a day from today to the day before the evaluation, covering every open task once, plus the evaluation day; fewer days than tasks doubles them up; a name that looks like a patient detail blocks it',async()=>{
 const p=await app({hash:'evaluation'});await p.waitForSelector('#ev-date');
 for(const d of ['2027-03-25','2027-02-15','2027-02-11'])for(const f of [[],['office','ems','team','eq0','sos1']]){await office(p,f);await setDate(p,d);const x=await plan(p),open=x.tasks.filter(t=>!t.ok),ev=await p.evaluate(()=>evEvents());
  const days=ev.slice(0,-1).map(e=>e.d),last=ev[ev.length-1];same(last.d,d,'evaluation day');same(new Set(days).size,days.length,'two reminders on one day');must(days.every(q=>q>='2027-02-10'&&q<d)&&days[0]==='2027-02-10','outside the window: '+days);
  const all=ev.slice(0,-1).map(e=>e.t+' '+e.x).join('\n');open.forEach(t=>must(all.split(t.t).length>=2,d+' task missing: '+t.t));must(days.length===Math.min(open.length,x.left),d+' days used '+days.length)}
 const [dl]=await Promise.all([p.waitForEvent('download'),p.click('[data-ev="cal"]')]);const s=fs.readFileSync(await dl.path(),'utf8');must(/^BEGIN:VCALENDAR\r\n/.test(s)&&/END:VCALENDAR\r\n$/.test(s)&&/DTSTART;VALUE=DATE:20270211/.test(s),'not a calendar file');must(s.split('\r\n').every(l=>Buffer.byteLength(l)<=75),'long line');
 await p.evaluate(()=>prSave({n:'Jones DOB 01/02/1980'}));await p.click('[data-ev="cal"]');must(/not saved/i.test(await text(p)),'identifier not blocked');
 await done(p)});

test('5. The evaluation date is saved on this phone with the certification records, goes into the office backup and comes back; older backups still restore; recording the evaluation as done sets the last-evaluation month and clears the plan',async()=>{
 const p=await app({hash:'evaluation'});await p.waitForSelector('#ev-date');await setDate(p,'2027-03-12');
 const k=await p.evaluate(()=>Object.keys(localStorage).filter(k=>/2027-03-12/.test(localStorage.getItem(k))));same(k,['oms_compass_certs'],'saved under');must(!/2027/.test(p.url()),'date in the address');
 const b=await p.evaluate(()=>{const t=JSON.stringify(bkFile());localStorage.removeItem('oms_compass_certs');const r=bkParse(t);if(r.err)return r.err;bkApply(r.d);return evPlan().date});same(b,'2027-03-12','backup');
 const o=await p.evaluate(()=>{const f=bkFile();f.data.certs={p:[],oae:'2023-01',sim:''};const r=bkParse(JSON.stringify(f));return r.err||'ok'});same(o,'ok','older backup');
 const bad=await p.evaluate(()=>{const f=bkFile();f.data.certs={p:[],oae:'',sim:'',ev:'John Smith'};return !!bkParse(JSON.stringify(f)).err});must(bad,'text accepted as a date');
 await p.reload();await p.waitForSelector('#ev-date');same(await p.inputValue('#ev-date'),'2027-03-12','after reload');
 await p.evaluate(()=>home());must(/evaluation/i.test(await p.innerText('#ev-home'))&&/30 days/.test(await p.innerText('#ev-home')),'Home line');
 await p.evaluate(()=>view('evaluation'));await setDate(p,'2027-02-09');await p.click('[data-ev="done"]');same(await p.evaluate(()=>[ctData().oae,evPlan().date||'']),['2027-02',''],'done');
 await p.evaluate(()=>home());must(!await p.$('#ev-home'),'Home line stays');
 await done(p)});

test('6. The letters page gives exactly the answers the Assessment gives (250 random cases), most urgent first, and says on screen that "No letter" is not clearance',async()=>{
 const p=await app({hash:'letters'});await p.waitForSelector('#lt-q');
 const r=await p.evaluate(()=>{let s=77;const R=()=>(s=(s*16807)%2147483647)/2147483647,pick=a=>a[Math.floor(R()*a.length)],bad=[];const ids=FIND.map(f=>f.id);
  for(let i=0;i<250;i++){newPatient();S.asmt=[...new Set([pick(ids),pick(ids),pick(Object.keys(CONSULT))])];if(R()<.8)S.pf.proc=pick(['low','high','major']);if(R()<.8)S.pf.anes=pick(['la','sed','ga']);if(R()<.8)S.pf.urg=pick(['el','urg']);
   S.asmt.forEach(id=>FX[id].qs.forEach(q=>{if(q.opts&&R()<.6)S.pf[q.k]=pick(q.opts)[0]}));prune();
   const want=consultModel().items.map(x=>FX[x.id].t+'|'+CV_L[x.v]).sort();view('letters');
   const got=[...document.querySelectorAll('#consult-panel .cv')].map(x=>x.querySelector('b').textContent+'|'+x.querySelector('.cv-v').textContent);
   if(JSON.stringify([...got].sort())!==JSON.stringify(want))bad.push([want,got]);
   const ord=['Stop first','Ask','Answer needed','Unclear','No letter'],n=got.map(x=>ord.indexOf(x.split('|')[1]));if(n.some((v,j)=>j&&v<n[j-1]))bad.push(['order',got]);
   if(!/not clearance/i.test(document.getElementById('app').innerText))bad.push('no limit shown')}
  return bad.slice(0,2)});same(r,[],'differences');
 await done(p)});

test('7. Typing or tapping adds a finding: "Eliquis" alone, a full typed case, or a button for each of the findings with letter rules; findings without rules are named as not covered; words it could not read are listed',async()=>{
 const p=await app({hash:'letters'});await p.waitForSelector('#lt-q');
 const c=await p.evaluate(()=>({btn:[...document.querySelectorAll('[data-lt-add]')].map(b=>b.getAttribute('data-lt-add')).sort(),rules:Object.keys(CONSULT).sort(),none:FIND.filter(f=>!CONSULT[f.id]).map(f=>f.t.split(' (')[0]),txt:document.getElementById('lt-none').textContent}));
 same(c.btn,c.rules,'buttons');must(c.none.every(t=>c.txt.includes(t)),'not named as not covered: '+c.none.filter(t=>!c.txt.includes(t)));
 await p.fill('#lt-q','Eliquis');await p.click('#lt-hits [data-lt-add="doac"]');same(await p.evaluate(()=>[S.asmt,S.pf.doacAg,S.view]),[['doac'],'api','letters'],'single name');must(/DOAC/.test(await p.innerText('#consult-panel')),'not shown');
 await p.evaluate(()=>{newPatient();view('letters')});await p.fill('#lt-q','72M on warfarin, INR 2.6, zorblax, 2 simple extractions local only');await p.click('#lt-hits [data-caseadd]');
 same(await p.evaluate(()=>[S.view,S.asmt.includes('warfarin'),S.pf.proc,S.pf.anes]),['letters',true,'low','la'],'typed case');must(/zorblax/i.test(await text(p)),'unread word hidden');
 await p.click('[data-lt-rm="warfarin"]');must(!await p.evaluate(()=>S.asmt.includes('warfarin')),'cannot remove');
 await done(p)});

test('8. Answering on the page updates it in place, one tap prints one fax page per office, and nothing about the patient is saved, put in the address or left after New patient',async()=>{
 const p=await app({hash:'letters'});await p.waitForSelector('#lt-q');const before=await p.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
 await p.click('[data-lt-add="cardiac"]');await p.click('#lt-ctx [data-pf="proc"][data-pv="high"]');await p.click('#lt-ctx [data-pf="anes"][data-pv="sed"]');
 must(/Answer needed/.test(await p.innerText('#consult-panel')),'no question');await p.click('#consult-panel [data-pf="cvType"][data-pv="unstable"]');same(await p.evaluate(()=>S.view),'letters','left the page');must(/Ask|Stop first/.test(await p.innerText('#consult-panel .cv-v')),'answer ignored');
 await p.click('[data-lt-add="steroid"]');await p.evaluate(()=>{S.consultAdd=['steroid'];view('letters')});const n=await p.evaluate(()=>consultModel().pages.length);must(n>=2,'pages '+n);await p.click('[data-cfax]');
 const f=await p.evaluate(()=>[window.__printed,document.querySelectorAll('#rd-print .cfx').length]);same(f,[1,n],'fax');must(!/\b(cleared|safe to proceed)\b/i.test(await p.evaluate(()=>window.__html)),'fax claims clearance');
 same(await p.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),before,'saved on the phone');must(/#letters$/.test(p.url()),'address '+p.url());
 await p.click('.bar [data-newpt], [data-newpt] >> nth=0');await p.click('.bar [data-newpt], [data-newpt] >> nth=0');same(await p.evaluate(()=>[(S.asmt||[]).length,Object.keys(S.pf).length]),[0,0],'not cleared');
 await p.evaluate(()=>home());must(await p.$('[data-view="letters"]'),'no way in from Home');
 await done(p)});


(async()=>{
 const srv=http.createServer((q,r)=>{let f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith(path.sep))f+='index.html';fs.readFile(f,(e,b)=>{r.writeHead(e?404:200,{'content-type':T[path.extname(f).slice(1)]||'application/octet-stream'});r.end(e?'':b)})});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;browser=await chromium.launch();let fail=0;
 for(const [n,f] of tests){try{await f();console.log('PASS',n)}catch(e){fail++;console.log('FAIL',n,'\n   ',e.message.slice(0,900))}}
 await browser.close();srv.close();console.log(`${tests.length-fail}/${tests.length} passed`);process.exit(fail?1:0);
})();
