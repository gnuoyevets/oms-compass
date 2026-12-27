/* OMS Compass acceptance checks: two-minute huddle drill (v3.85.0).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-huddle.cjs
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

/* Contract: any [data-hd="start"] opens #huddle, whose data-stage is ready, check, find or done. The record is saved on reaching done. */
const KEY='oms_compass_huddle';
const stage=(p,s)=>p.waitForSelector(`#huddle[data-stage="${s}"]`);
const log=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),KEY);
const setCart=(p,names)=>p.evaluate(n=>LS.set(CART_KEY,JSON.stringify({items:n.map(x=>({n:x,x:''})),checks:[]})),names);
const open=async p=>{await p.evaluate(()=>{const b=[...document.querySelectorAll('[data-hd="start"]')].find(x=>x.offsetParent);if(!b)throw new Error('no visible huddle button');b.click()});await stage(p,'ready')};
/* One whole huddle. miss = step numbers missed; recall = 'miss' leaves last time's steps missed; found = answer to the item. */
async function run(p,o={}){await open(p);const t=await p.locator('#hd-title').innerText();await p.click('#huddle [data-hd="show"]');await stage(p,'check');
 for(const i of o.miss||[])await p.click(`#hd-steps [data-hd-miss="${i}"]`);
 const recall=await p.locator('#huddle [data-hd-recall]').allTextContents();
 if(o.recall==='miss')for(let i=0;i<recall.length;i++)await p.locator('#huddle [data-hd-recall]').nth(i).click();
 await p.click('#huddle [data-hd="next"]');await p.waitForSelector('#huddle[data-stage="find"],#huddle[data-stage="done"]');
 let item='';if(await p.getAttribute('#huddle','data-stage')==='find'){item=await p.locator('#hd-item').innerText();await p.click(`#huddle [data-hd="${o.found===false?'notfound':'found'}"]`)}
 await stage(p,'done');const done=await p.locator('#huddle').innerText();await p.click('#huddle [data-hd="close"]');await p.waitForSelector('#huddle',{state:'detached'});return{t,item,recall,done}}

test('1. One tap on Home (all staff, staff view too) or in SOS opens a huddle drill: scenario, what you see and the four roles, with the steps hidden until Show the steps; nothing to type; buttons at least 44 px, no sideways scroll',async()=>{
 for(const o of [{},{staff:'1'},{staff:'sos'}]){const p=await app(o);
  await open(p);const u=await p.evaluate(()=>{const h=document.getElementById('huddle'),e=EMS.find(x=>x.t===document.getElementById('hd-title').textContent.trim());return{card:!!e,sign:!!e&&h.innerText.includes(e.s),roles:TM_ROLES.every(r=>h.innerText.includes(r[1])),steps:!!document.querySelector('#hd-steps li')}});
  same(u,{card:true,sign:true,roles:true,steps:false},'opening screen '+JSON.stringify(o));
  const fit=async s=>{const v=await p.evaluate(()=>{const h=document.getElementById('huddle');return{small:[...h.querySelectorAll('button')].filter(b=>b.offsetParent&&b.getBoundingClientRect().height<44).map(b=>b.textContent),wide:document.documentElement.scrollWidth>innerWidth||h.scrollWidth>h.clientWidth+1,typed:h.querySelectorAll('input,textarea,select,[contenteditable]').length}});same(v,{small:[],wide:false,typed:0},s)};
  await fit('ready');await p.click('#huddle [data-hd="show"]');await stage(p,'check');must(await p.locator('#hd-steps li').count()>0,'steps after Show');await fit('check');
  same(p.errs,[],'page errors');await p.context().close()}
 const p=await app();await p.evaluate(()=>view('emergency'));must(await p.locator('[data-hd="start"]').count()>0,'button in SOS');await p.context().close();
});

test('2. All 20 scenarios show the SOS card’s own steps word for word, as adult doses with no patient weight, even when a patient’s weight and age are entered; that patient’s entries are unchanged afterwards',async()=>{
 const p=await app();const n=await p.evaluate(()=>EMS.length);same(n,20,'scenarios');
 const want=await p.evaluate(()=>{newPatient();return Object.fromEntries(EMS.map(e=>{const d=document.createElement('div');d.innerHTML=emSteps(e);return[e.t,[...d.querySelectorAll('ol li')].map(x=>x.textContent.trim())]}))});
 await p.evaluate(()=>{S.pf.age='6';S.wt=20});const seen=new Set();
 for(let i=0;i<n;i++){await open(p);const t=await p.locator('#hd-title').innerText();await p.click('#huddle [data-hd="show"]');await stage(p,'check');
  same((await p.locator('#hd-steps [data-hd-miss]').allTextContents()).map(x=>x.trim()),want[t],t);seen.add(t);await p.click('#huddle [data-hd="next"]');await stage(p,'done');await p.click('#huddle [data-hd="close"]')}
 same(seen.size,n,'every card checked');same(await p.evaluate(()=>[S.pf.age,S.wt]),['6',20],'patient entries');await p.context().close();
});

test('3. Rotation: 20 huddles in a row cover all 20 scenarios with no repeat, then the longest-ago one returns; Different scenario offers another',async()=>{
 const p=await app();const got=[];for(let i=0;i<20;i++)got.push((await run(p)).t);same(new Set(got).size,20,'no repeat in 20');
 await open(p);const a=await p.locator('#hd-title').innerText();same(a,got[0],'longest ago returns');
 await p.click('#huddle [data-hd="other"]');const b=await p.locator('#hd-title').innerText();must(b!==a,'Different scenario');same(b,got[1],'next longest ago');await p.context().close();
});

test('4. Miss list: a step marked missed comes back in the next huddle, word for word with its card name, until the team gets it; if that SOS card changes, its old misses are dropped',async()=>{
 const p=await app();const first=await run(p,{miss:[1]});same(first.recall,[],'nothing to recall at first');
 const step=await p.evaluate(t=>{newPatient();const d=document.createElement('div');d.innerHTML=emSteps(EMS.find(e=>e.t===t));return d.querySelectorAll('ol li')[1].textContent.trim()},first.t);
 await open(p);must((await p.locator('#huddle').innerText()).includes(first.t),'the opening screen names the card to recall');must(!(await p.locator('#huddle').innerText()).includes(step),'step stays hidden until Show');await p.click('#huddle [data-hd="close"]');
 const second=await run(p,{recall:'miss'});same(second.recall.length,1,'one step back');must(second.recall[0].includes(step),'same words');
 const third=await run(p);same(third.recall.length,1,'still back while missed');same((await run(p)).recall.length,0,'gone once the team gets it');
 const last=await run(p,{miss:[0]});await p.evaluate(t=>{const e=EMS.find(x=>x.t===t),f=e.steps;e.steps=()=>f().concat('Changed.')},last.t);
 same((await run(p)).recall.length,0,'changed card drops old misses');await p.context().close();
});

test('5. Find it: names an item from the office’s own crash-cart list, every item comes up before any repeats, and one not found is listed at the end; with no list it is skipped and says how to add one',async()=>{
 const p=await app();const none=await run(p);same(none.item,'','no item without a list');must(/crash-cart list/i.test(none.done),'says how to add one');
 const items=['Epinephrine 1 mg/mL','Yankauer <b>suction</b>','Bag-valve mask','Glucagon kit'];await setCart(p,items);const got=[];
 for(let i=0;i<items.length;i++){const r=await run(p,{found:i!==2});got.push(r.item);if(i===2)must(r.done.includes(r.item)&&/not found/i.test(r.done),'not found listed')}
 same(got.slice().sort(),items.slice().sort(),'every item once');await p.context().close();
});

test('6. Saves only date, length, scenario, missed step numbers and whether the item was found (no names, no typing), and only when finished; at most 104 are kept; the office backup carries them and older backups still restore',async()=>{
 const p=await app();await setCart(p,['Zebra marker item']);await p.evaluate(()=>{const t=tmData();tmSave({...t,a:'Quincy Teamname'})});
 await open(p);await p.click('#huddle [data-hd="show"]');await p.click('#huddle [data-hd="close"]');same((await log(p)).length,0,'closing early saves nothing');
 const before=await p.evaluate(()=>Object.keys(localStorage).sort());await run(p,{miss:[0,2],found:false});const l=await log(p);
 same(l.length,1,'one record');same(Object.keys(l[0]).sort(),['end','found','h','id','item','miss','rec','t0'],'fields');same(l[0].miss,[0,2],'missed');same(l[0].found,false,'found');
 must(!/Quincy|Zebra/.test(JSON.stringify(l)),'no names or item text');same((await p.evaluate(()=>Object.keys(localStorage).sort())).filter(k=>!before.includes(k)),[KEY],'only one new key');
 same(await p.evaluate(()=>[sessionStorage.length,location.search]),[0,''],'session and URL');
 const f=await p.evaluate(()=>JSON.stringify(bkFile()));
 same(await p.evaluate(([f,k])=>{localStorage.removeItem(k);const r=bkParse(f);if(r.err)return r.err;bkApply(r.d||r.data||r);return JSON.parse(localStorage.getItem(k)||'[]').length},[f,KEY]),1,'restored');
 same(await p.evaluate(f=>{const o=JSON.parse(f);delete o.data.huddles;return bkParse(JSON.stringify(o)).err||''},f),'','older backup');
 must(await p.evaluate(f=>{const o=JSON.parse(f);o.data.huddles[0].note='Jane Doe';return!!bkParse(JSON.stringify(o)).err},f),'unknown field refused');
 await p.evaluate(k=>{const r=JSON.parse(localStorage.getItem(k))[0];localStorage.setItem(k,JSON.stringify(Array.from({length:104},(_,i)=>({...r,t0:r.t0-(i+1)*864e5,end:r.end-(i+1)*864e5}))))},KEY);
 await run(p);same((await log(p)).length,104,'cap');await p.context().close();
});

test('7. Huddles never count toward the AAOMS four, the drill rotation or the 90-day drill reminder; Home reminds about a huddle after 7 days and a full drill after 90 (was 30), and only once the office has started them',async()=>{
 const p=await app();const base=await p.evaluate(()=>[drillFreq(),drStats().drilledCount,drills().length,icsEvents().filter(e=>/drill/i.test(e.t)).length,dueItems().length]);same(base[4],0,'nothing due before starting');
 for(let i=0;i<5;i++)await run(p);same(await p.evaluate(()=>[drillFreq(),drStats().drilledCount,drills().length,icsEvents().filter(e=>/drill/i.test(e.t)).length]),base.slice(0,4),'full-drill records');
 same(await p.evaluate(()=>/huddle/i.test(drillFreq())),false,'not in the AAOMS count');
 const due=d=>p.evaluate(d=>dueItems(Date.now()+d*864e5).join(' | '),d);must(!/huddle/i.test(await due(6)),'6 days');must(/huddle/i.test(await due(8)),'8 days');
 await p.evaluate(k=>{localStorage.removeItem(k);const n=Date.now();LS.set(DL_KEY,JSON.stringify([{t0:n,end:n+1,n:1,c:[]}]))},KEY);
 must(!/drill/i.test(await due(89)),'89 days');must(/last (full )?drill 91 days ago/i.test(await due(91)),'91 days');await p.context().close();
});

test('8. Safety: every screen says DRILL and has a Real emergency button that opens SOS in one tap and saves nothing; a huddle will not start while a real emergency timer is running; the back button closes only the huddle',async()=>{
 const p=await app();await setCart(p,['Oxygen']);
 for(const s of ['ready','check','find','done']){await p.evaluate(()=>view('decide'));await p.evaluate(k=>localStorage.removeItem(k),KEY);await open(p);
  if(s!=='ready'){await p.click('#huddle [data-hd="show"]');await stage(p,'check')}if(s==='find'||s==='done'){await p.click('#huddle [data-hd="next"]');await stage(p,'find')}if(s==='done'){await p.click('#huddle [data-hd="found"]');await stage(p,'done')}
  must(/DRILL/.test(await p.locator('#huddle').innerText()),s+': DRILL label');must(await p.evaluate(()=>{const r=document.querySelector('#huddle [data-hd="sos"]').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}),s+': Real emergency in view without scrolling');
  await p.click('#huddle [data-hd="sos"]');await p.waitForSelector('#em-arrest');same([await p.locator('#huddle').count(),(await log(p)).length],[0,s==='done'?1:0],s+': closed, unsaved')}
 await p.evaluate(()=>view('decide'));await open(p);await p.goBack();await p.waitForSelector('#huddle',{state:'detached'});must(await p.evaluate(()=>S.view==='decide'),'back stays on Home');
 await p.evaluate(()=>{view('emergency');sosStart(false);view('decide')});must(await p.evaluate(()=>{const r=sosRun();return!!r&&!r.drill&&!r.end}),'real timer running');
 await p.evaluate(()=>{const b=document.querySelector('[data-hd="start"]');if(b)b.click()});await p.waitForTimeout(200);same(await p.locator('#huddle').count(),0,'refused during a real emergency');
 same(p.errs,[],'page errors');await p.context().close();
});

(async()=>{
 const srv=http.createServer((q,r)=>{if(down)return q.socket.destroy();let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;
 browser=await chromium.launch(process.env.COMPASS_CHROMIUM_EXECUTABLE?{executablePath:process.env.COMPASS_CHROMIUM_EXECUTABLE}:{});let bad=0;
 for(const [n,fn] of tests){try{await fn();console.log('  ✓ '+n)}catch(e){bad++;console.log('  ✗ '+n+'\n      '+String(e.message).split('\n')[0])}}
 console.log(`\nAcceptance (huddle): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==8?1:0);
})();
