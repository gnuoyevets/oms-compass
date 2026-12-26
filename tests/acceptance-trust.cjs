/* OMS Compass acceptance checks: trust release (software behavior only — not clinical validation).
 Self-contained: one numbered check per approved criterion. Run: node tests/acceptance-trust.cjs
 Serves the repository on a local http server; every outside request is blocked. */
const path=require('path'),fs=require('fs'),http=require('http');const {chromium,devices}=require('playwright');
const ROOT=path.resolve(__dirname,'..'),T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',webmanifest:'application/manifest+json'};
const YOUNG='+14012737802',BAYSIDE='+15084225007';
/* Sign-off dates recorded in CHANGELOG.md, review batches 1, 3–5, 8–11 and 19–21. */
const SIGNED={'Dec 16, 2026':['lac','osaref'],'Dec 17, 2026':['oac','displaced','ods','canine','onc','tmd','dysplasia'],
 'Dec 18, 2026':['salivary','jawom','mandfx','tmjdx','orthoref','tmjsurg','tori','frenum','denture','supnum','mucran','pedinf'],
 'Dec 26, 2026':['preop','sed','dm','htn','renal','liver','preg','steroid','pain','calltri','ao','bleed','nerve','trauma','dentotrauma','lacx','extraction','implant','graft','sinus','arch','periimpl','infection','dns','biopsy','lesion','rl','mronj','jaw']};
const PRIVATE=/drive\.google\.com|read\.readwise\.io/;
const STALE=/drafted Oct 23|by Claude from the sources|clinician-review draft|items tagged verify/i;
let seed=20261222;const rnd=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648,pick=a=>a[Math.floor(rnd()*a.length)];
const must=(c,m)=>{if(!c)throw new Error(m)};
const tests=[];const test=(name,fn)=>tests.push([name,fn]);
let browser,BASE;
async function page(url,ls){const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1,serviceWorkers:'block'});
 const p=await c.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
 await p.route(/^https?:\/\//,r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
 if(ls){await p.goto(BASE+'manifest.webmanifest');await p.evaluate(o=>Object.entries(o).forEach(([k,v])=>localStorage.setItem(k,v)),ls)}
 await p.goto(BASE+(url||''));return p}
const app=(mode,url)=>page(url,{omsCompassAck:'1',oms_compass_practice_mode:mode||'colleague'});

test('1. Every screen: the header shows an About button instead of DRAFT, and it opens a page that says who writes Compass, how content is reviewed, that no independent clinician review is recorded, how AI is used, conflicts of interest, and a contact',async()=>{
 const p=await app();await p.waitForSelector('#in-q');
 for(const v of ['decide','emergency','calc','ref','handouts','resident','new','about']){await p.evaluate(v=>view(v),v);
  const t=await p.locator('.top').innerText();must(!/DRAFT/.test(t),`${v}: header still says DRAFT`);must(await p.locator('.top [data-view="about"]').isVisible(),`${v}: no About button`)}
 await p.evaluate(()=>home());await p.click('.top [data-view="about"]');const t=await p.locator('#about-view').innerText();
 for(const r of [/Steven H\. Young, DDS/,/how content is reviewed/i,/no independent clinician review/i,/\bAI\b/,/conflicts? of interest/i,/contact/i,/not .*standard of care/i])must(r.test(t),'About page lacks '+r);
 must(!/\[|TODO|TBD/.test(t),'About page has a placeholder');
 await p.goto(BASE+'#about');await p.reload();must(await p.locator('#about-view').isVisible(),'#about does not open the page');must(!p.errs.length,p.errs[0])});

test('2. Review status is accurate for every module: the 21 with a recorded sign-off show “Reviewed by S. Young, DDS” and its date; every other module says no item-by-item review is recorded',async()=>{
 const p=await app();await p.waitForSelector('#in-q');const date={};Object.entries(SIGNED).forEach(([d,ids])=>ids.forEach(i=>date[i]=d));
 const ids=await p.evaluate(()=>MODS.map(m=>m.id));must(ids.length>=50,'module list too short');for(const i of Object.keys(date))must(ids.includes(i),'unknown module '+i);
 for(const id of ids){const t=await p.evaluate(id=>{open(id);const e=document.querySelectorAll('.rvline');return e.length===1?e[0].textContent:'count '+e.length},id);
  if(date[id])must(t.includes('Reviewed by S. Young, DDS · '+date[id]),`${id}: “${t}”`);else must(/no item-by-item review recorded/i.test(t)&&!/Reviewed by/.test(t),`${id}: “${t}”`)}});

test('3. The outdated draft wording is gone from every screen, module, finding card, SOS card and wall poster',async()=>{
 const p=await page('');await p.waitForSelector('[data-ack]');must(!STALE.test(await p.locator('#app').innerText()),'first-use screen');await p.click('[data-ack]');
 const bad=await p.evaluate(src=>{const R=new RegExp(src,'i'),bad=[],see=n=>{if(R.test(document.getElementById('app').textContent))bad.push(n)};
  home();see('home');for(const v of ['emergency','calc','ref','handouts','resident','about'])view(v),see(v);
  MODS.forEach(m=>{open(m.id);see('module '+m.id)});FIND.forEach(f=>{openFind(f.id);see('finding '+f.id)});return bad},STALE.source);
 must(!bad.length,bad.join(', '));for(const f of ['index.html','manifest.webmanifest']){const s=fs.readFileSync(path.join(ROOT,f),'utf8').replace(/const CHANGES=\[[\s\S]*?\]\}\];/,'');must(!STALE.test(s),f+' still holds it: '+(s.match(STALE)||[])[0])}});

test('4. Colleague mode never links to a private Drive or Readwise page: those sources stay listed and are labeled “not publicly available” (books: “no public link”); every public source keeps its link',async()=>{
 const p=await app();await p.waitForSelector('#in-q');
 const r=await p.evaluate(src=>{const R=new RegExp(src),bad=[],lost=[],un=[];let priv=0,pub=0;const root=document.getElementById('app');
  const links=()=>[...root.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')),leak=n=>{if(links().some(h=>R.test(h)))bad.push(n)};
  for(const v of ['emergency','calc','ref','handouts','resident','about'])view(v),leak(v);
  MODS.forEach(m=>{open(m.id);leak('module '+m.id);const L=links(),t=root.textContent;(m.refs||[]).forEach(k=>{const s=SRC[k];if(R.test(s.u)){priv++;if(!/not publicly available|no public link/i.test(t))un.push(m.id+'.'+k)}else{pub++;if(!L.includes(s.u))lost.push(m.id+'.'+k)}})});
  FIND.forEach(f=>{openFind(f.id);leak('finding '+f.id)});
  Object.keys(SRC).forEach(k=>{const h=srcFull(k)+srcLink(k);if(R.test(h))bad.push('source '+k);else if(R.test(SRC[k].u)?!/not publicly available|no public link/i.test(h):!h.includes(SRC[k].u))un.push('source '+k)});
  return{bad,lost,un,priv,pub}},PRIVATE.source);
 must(!r.bad.length,'private links: '+r.bad.slice(0,8).join(', '));must(!r.lost.length,'public links lost: '+r.lost.slice(0,8).join(', '));must(!r.un.length,'not labeled: '+r.un.slice(0,8).join(', '));must(r.priv>5&&r.pub>50,'too few sources checked');
 const h=await p.evaluate(()=>{setPmode('author');return srcFull('lect')});must(/drive\.google\.com/.test(h),'Author mode lost the Drive link')});

test('5. Patient links always name the practice they belong to: 200 random app links carry the right number, Colleague mode without a phone offers no patient link at all, a damaged practice code shows no number, and printed Dr. Young QR codes keep working',async()=>{
 const a=await app();await a.waitForSelector('#in-q');const ids=await a.evaluate(()=>[HO.map(x=>x.id),V2.PROCS,V2.STAGES]),h=await page('handouts/index.html'),cases=[];
 for(let i=0;i<200;i++){const own=String(2+Math.floor(rnd()*8))+String(Math.floor(rnd()*1e9)).padStart(9,'0');cases.push({mode:pick(['author','colleague']),site:pick(['young','bayside']),own,id:pick(ids[0]),l:pick(['en','es','kea','zh']),v2:rnd()<.3,proc:pick(ids[1]),stage:pick(ids[2])})}
 const urls=await a.evaluate(cs=>cs.map(c=>{S.pmOv=c.mode;S.site=c.site;setOwnPh(c.own);if(c.v2){S.lang='en';S.v2={proc:c.proc,stage:c.stage,mods:[]};return v2URL(false)}return patientURL(c.id,c.l)}),cases);
 const tels=()=>h.evaluate(()=>[...document.querySelectorAll('a[href^="tel:"]')].map(a=>a.getAttribute('href').slice(4)));
 const go=async u=>{await h.goto('about:blank');await h.goto(BASE+'handouts/index.html'+u);await h.waitForSelector('h2,.card');return tels()};
 for(let i=0;i<cases.length;i++){const c=cases[i],u=new URL(urls[i]),want=c.mode==='colleague'?'+1'+c.own:c.site==='bayside'?BAYSIDE:YOUNG;
  must(c.mode==='colleague'?u.searchParams.get('ph')===c.own:u.searchParams.get('site')===c.site,'link does not name its practice: '+u);const t=await go(u.search+u.hash);must(t.length&&t.every(x=>x===want),`${u}: got ${t}, want ${want}`)}
 for(const L of ['en','es','zh']){const off=await a.evaluate(L=>{S.pmOv='colleague';setOwnPh('');S.lang=L;view('handouts');shareHO('ext');return document.getElementById('app').innerHTML},L);
  must(/oph-need/.test(off),'no phone: does not ask for one');must(!/href="[^"]*\/handouts\/[^"]*"/.test(off)&&!/svg class="qr"/.test(off),'no phone: still offers a patient link')}
 for(const q of ['?ph=401','?site=clinic','?ph=','?ph=40155512345'])for(const x of ['#ext-en','#ext-es','','#v-ext3-r-en']){const t=await go(q+x);must(!t.length,`${q}${x}: shows ${t}`);must(!/273-7802|422-5007/.test(await h.locator('#app').innerText()),q+x+': shows a practice number');
  await h.reload();must(!(await tels()).length,q+x+': number appears after a reload')}
 for(const x of ['#-en','#ext-es','#ext-zh','#v-ext3-r-en']){const t=await go(x);must(t.length&&t.every(y=>y===YOUNG),'printed code '+x+' lost its number')}
 must(!h.errs.length,h.errs[0])});

test('6. Problem reports go to a named contact: the relay address is gone, and the About page shows the name and address as readable text with a report link',async()=>{
 const p=await app();await p.waitForSelector('#in-q');must(!/zeniths-raised/.test(fs.readFileSync(path.join(ROOT,'index.html'),'utf8')),'relay address still in the app');
 await p.evaluate(()=>view('about'));const c=p.locator('#about-contact'),t=await c.innerText();must(/Steven/.test(t)&&/Young/.test(t),'no name');
 const to=await p.evaluate(()=>FEEDBACK);must(/^[^@\s]+@[^@\s]+\.[a-z]+$/i.test(to)&&t.includes(to),'address not shown as text');must(await c.locator(`a[href^="mailto:${to}"]`).count()===1,'no report link');
 await p.evaluate(()=>home());must(await p.locator(`a[href^="mailto:${to}"]`).count()>=1,'Home: no report link')});

test('7. SOS-only view: offered on the first-use screen and in Settings, opens straight to SOS with every emergency card unchanged, hides everything else, survives a reload, saves nothing new, and one tap returns to full Compass (full Compass stays the default)',async()=>{
 const f=await page('');await f.waitForSelector('[data-ack]');await f.click('[data-ack]');must(await f.locator('#in-q').isVisible(),'“I understand” no longer opens full Compass');
 const full=await f.evaluate(()=>{view('emergency');return emHTMLCore()});
 const keys=await f.evaluate(()=>Object.keys(localStorage).sort());
 const p=await page('');await p.waitForSelector('[data-ack-sos]');await p.click('[data-ack-sos]');
 const only=async w=>{const s=await p.evaluate(()=>({v:S.view,tabs:[...document.querySelectorAll('.tabs [data-view]')].map(b=>b.getAttribute('data-view')),core:emHTMLCore(),q:!!document.getElementById('in-q'),mods:document.querySelectorAll('[data-open]').length,exit:[...document.querySelectorAll('[data-staff="0"]')].filter(b=>b.getBoundingClientRect().height>=44).length}));
  must(s.v==='emergency',w+': not on SOS');must(s.tabs.every(t=>t==='emergency'),w+': other tabs '+s.tabs);must(s.core===full,w+': SOS cards differ from full Compass');must(!s.q&&!s.mods,w+': search or modules showing');must(s.exit===1,w+': no single 44 px exit button')};
 await only('first use');must(await p.locator('a[href="tel:911"]').count()>=1||/911/.test(await p.locator('#vbody').innerText()),'no 911');
 await p.reload();await p.waitForSelector('#vbody');await only('after reload');
 for(const v of ['decide','calc','ref','handouts','resident','review']){await p.evaluate(v=>view(v),v);await only('view '+v)}
 await p.evaluate(()=>home());await only('Home');const ids=await p.evaluate(()=>[MODS.map(m=>m.id),FIND.map(x=>x.id)]);
 for(let i=0;i<20;i++){const m=pick(ids[0]),d=pick(ids[1]);await p.evaluate(m=>open(m),m);await only('module '+m);await p.evaluate(d=>openFind(d),d);await only('finding '+d)}
 for(const x of ['#calc','#handouts','#preop']){await p.goto('about:blank');await p.goto(BASE+x);await p.waitForSelector('#vbody');await only('link '+x)}
 const k2=await p.evaluate(()=>[Object.keys(localStorage),pmode()]);must(k2[0].every(k=>keys.includes(k)||k==='oms_compass_staff'),'new saved item: '+k2[0]);must(k2[1]==='colleague','mode changed');
 await p.click('[data-staff="0"]');must(await p.locator('#in-q').isVisible(),'exit does not return to full Compass');await p.reload();must(await p.locator('#in-q').isVisible(),'full Compass not kept after a reload');
 await p.click('#settings summary');await p.click('#settings [data-staff="sos"]');await only('from Settings');must(!p.errs.length&&!f.errs.length,p.errs[0]||f.errs[0])});

(async()=>{const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'text/plain'});r.end(fs.readFileSync(f))});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;
 browser=await chromium.launch(process.env.COMPASS_CHROMIUM_EXECUTABLE?{executablePath:process.env.COMPASS_CHROMIUM_EXECUTABLE}:{});let bad=0;
 for(const [n,fn] of tests){try{await fn();console.log('  ✓ '+n)}catch(e){bad++;console.log('  ✗ '+n+'\n      '+String(e.message).split('\n')[0])}}
 console.log(`\nAcceptance (trust release): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);await browser.close();srv.close();process.exit(bad||tests.length!==7?1:0)})();
