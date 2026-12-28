/* OMS Compass acceptance checks: post-op call note and call-back reminder (v3.86.0).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-callnote.cjs
   Serves the repository on a local http server; every outside request is blocked. */
const path=require('path'),fs=require('fs'),http=require('http');const {chromium,devices}=require('playwright');
const ROOT=path.resolve(__dirname,'..'),T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',webmanifest:'application/manifest+json'};
const must=(c,m)=>{if(!c)throw new Error(m)};
const same=(a,b,m)=>must(JSON.stringify(a)===JSON.stringify(b),m+': got '+JSON.stringify(a)+', expected '+JSON.stringify(b));
const tests=[];const test=(name,fn)=>tests.push([name,fn]);
let browser,BASE,down=false;

async function app(o={}){
 const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1,serviceWorkers:o.sw?'allow':'block',colorScheme:o.dark?'dark':'light',timezoneId:'America/New_York',acceptDownloads:true});
 const p=await c.newPage();p.setDefaultTimeout(5000);p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
 await p.route(/^https?:\/\//,r=>new URL(r.request().url()).hostname!=='127.0.0.1'?r.abort():r.continue());
 await p.goto(BASE+'manifest.webmanifest');
 await p.evaluate(o=>{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode',o.mode||'colleague');if(o.staff)localStorage.setItem('oms_compass_staff','1')},{mode:o.mode,staff:o.staff});
 await p.goto(BASE);await p.waitForSelector(o.staff?'[data-open="calltri"]':'#in-q');
 await stub(p);return p;
}
const stub=p=>p.evaluate(()=>{window.__c=null;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:t=>{window.__c=t;return Promise.resolve()}}})});

/* Contract: [data-cn="open"] opens #callnote. Chips are [data-cnf=field][data-cnv=value]; fields proc, day, sed, by, told, fu.
   #cn-note shows the note, [data-cn="copy"] copies it, [data-cn="text"] copies the short version, #cn-box is the no-clipboard fallback.
   #cn-when takes the call-back time, [data-cn="remind"] saves the calendar file and #cn-msg says what happened. */
const FIELDS=['proc','day','sed','by','told','fu'];
const answer=(p,a)=>p.evaluate(a=>{open('calltri');S.ans.calltri=a;refresh()},a);
const show=async p=>{if(!await p.locator('#callnote').count())await p.click('[data-cn="open"]');await p.waitForSelector('#callnote')};
const note=p=>p.evaluate(()=>document.querySelector('#cn-note').textContent);
const copied=async(p,k)=>{await p.evaluate(()=>{window.__c=null});await p.click(`#callnote [data-cn="${k}"]`);await p.waitForFunction(()=>window.__c!==null);return p.evaluate(()=>window.__c)};
/* Every complete route through the card, read from the card itself. */
const routes=p=>p.evaluate(()=>{const m=M('calltri'),out=[];(function go(id,ans,asked){const n=m.nodes[id];if(n.out)return out.push({ans,asked,id,out:n.out,ex:n.ex||''});go(n.yes,{...ans,[id]:true},[...asked,[n.q,'Yes']]);go(n.no,{...ans,[id]:false},[...asked,[n.q,'No']])})(m.start,{},[]);return out});
const questions=p=>p.evaluate(()=>Object.values(M('calltri').nodes).filter(n=>n.q).map(n=>n.q));
const OK={a:false,b:false,c:false,d:false,e:false,f:false,g:false,h:false};
const count=(t,s)=>t.split(s).length-1;

test('1. Every triage result has a Call note button in place of the generic Copy note, in Clinician view (both practice modes), on call and in Staff view',async()=>{
 for(const o of [{},{mode:'author'},{staff:1},{oncall:1}]){const p=await app(o),w=JSON.stringify(o);if(o.oncall)await p.evaluate(()=>{setOnCall(true);home()});
  const rs=await routes(p);same(new Set(rs.map(r=>r.id)).size,10,w+' results');
  for(const r of rs){await answer(p,r.ans);const b=p.locator('.plan [data-cn="open"]');same(await b.count(),1,w+' '+r.id+' button');must(/call note/i.test(await b.innerText()),w+' label');same(await p.locator('.plan [data-copy]').count(),0,w+' '+r.id+' old button');
   await show(p);must((await note(p)).includes(r.out),w+' '+r.id+' note')}
  same(await p.evaluate(()=>{open('biopsy');return document.querySelectorAll('[data-cn]').length}),0,w+' other cards');same(p.errs,[],'page errors');await p.context().close()}
});

test('2. On every route through the card the note lists each question asked once with its answer, no question that was not asked, and the card’s own result and advice word for word',async()=>{
 const p=await app(),qs=await questions(p);
 for(const r of await routes(p)){await answer(p,r.ans);await show(p);const t=await note(p),ls=t.split('\n');
  for(const q of qs){const a=r.asked.find(x=>x[0]===q);same(count(t,q),a?1:0,r.id+' lists: '+q.slice(0,40));if(a){const l=ls.find(x=>x.includes(q));must(new RegExp('\\b'+a[1]+'$').test(l)&&!new RegExp('\\b'+(a[1]==='Yes'?'No':'Yes')+'$').test(l),r.id+' answer: '+l)}}
  const at=r.asked.map(x=>t.indexOf(x[0]));same(at,[...at].sort((x,y)=>x-y),r.id+' order');
  same([count(t,r.out),r.ex?count(t,r.ex):1],[1,1],r.id+' result and advice');same(await copied(p,'copy'),t,r.id+' copied text');
  const rest=[...r.asked.map(x=>x[0]),r.out,r.ex].filter(Boolean).reduce((s,x)=>s.replace(x,''),t);
  must(!/\b(mg|antibiotic|opioid|ibuprofen|acetaminophen|gauze|pressure|emergency room|911|normal|healing|infection|dry socket)\b/i.test(rest),r.id+' wording added: '+rest)}
 await p.context().close();
});

test('3. Procedure, days since surgery, sedation, who took the call, whether the surgeon or attending was told and follow-up are single taps; each reaches the note, tapping again clears it, and anything skipped prints “not recorded”',async()=>{
 const p=await app({staff:1});await answer(p,OK);await show(p);
 const n=count(await note(p),'not recorded');same(n,FIELDS.length,'all six start as not recorded');
 same(await p.locator('#callnote input:not(#cn-when),#callnote select,#callnote textarea:visible').count(),0,'nothing to type');
 for(const f of FIELDS){const vs=await p.$$eval(`#callnote [data-cnf="${f}"]`,b=>b.map(x=>[x.dataset.cnv,x.textContent.trim()]));must(vs.length>=2,f+' choices');const base=(await note(p)).split('\n');
  for(const [v,l] of vs){await p.click(`#callnote [data-cnf="${f}"][data-cnv="${v}"]`);const t=(await note(p)).split('\n'),ch=t.filter((x,i)=>x!==base[i]);same(ch.length,1,f+' '+v+' changes one line');must(ch[0].endsWith(': '+l),f+' line: '+ch[0]);
   same(await p.$$eval(`#callnote [data-cnf="${f}"][aria-pressed="true"]`,b=>b.map(x=>x.dataset.cnv)),[v],f+' pressed')}
  await p.click(`#callnote [data-cnf="${f}"][data-cnv="${vs[vs.length-1][0]}"]`);same((await note(p)).split('\n'),base,f+' cleared')}
 const lab=await p.locator('#callnote').innerText();for(const x of [/assistant/i,/resident/i,/surgeon/i,/attending/i])must(x.test(lab),'offers '+x);
 await p.context().close();
});

test('4. An unfinished or Unknown triage says “Triage not finished” with the open question and never a result; changing an answer updates the note and keeps the taps',async()=>{
 const p=await app(),rs=await routes(p),qs=await p.evaluate(()=>Object.entries(M('calltri').nodes).filter(([,n])=>n.q).map(([k,n])=>[k,n.q])),texts=await p.evaluate(()=>Object.values(M('calltri').nodes).filter(n=>n.out).flatMap(n=>[n.out,n.ex]).filter(Boolean));
 for(const [k,q] of qs){const r=rs.find(x=>k in x.ans),a={};for(const i of Object.keys(r.ans)){if(i===k)break;a[i]=r.ans[i]}a[k]='u';
  await answer(p,a);await show(p);for(const t of [await note(p),await copied(p,'copy'),await copied(p,'text')]){must(/Triage not finished/i.test(t),k+' unfinished');must(t.includes(q),k+' open question');for(const x of texts)must(!t.includes(x),k+' shows a result: '+x.slice(0,40))}}
 await answer(p,OK);await show(p);const c=p.locator('#callnote [data-cnf="proc"]').first(),l=(await c.innerText()).trim();await c.click();must(/Expected healing/.test(await note(p)),'before');
 await p.evaluate(()=>document.querySelector('#fxsheet [data-a="c"][data-v="1"]').click());await show(p);const t=await note(p);must(!/Expected healing/.test(t)&&/Same-day visit/.test(t),'result follows the answer');must(t.includes(': '+l),'tap kept');
 await answer(p,{a:false});same(await p.locator('#callnote').count(),0,'no note while questions remain');await p.context().close();
});

test('5. On a 911 result the 911 instruction stays first and on screen, with the note button below it; the note never opens by itself, and once opened it sits below the 911 instruction',async()=>{
 for(const o of [{},{staff:1},{mode:'author'}]){const p=await app(o);await answer(p,OK);await show(p);await answer(p,{a:true});same(await p.locator('#callnote').count(),0,'open note closes when the result becomes 911');
  const g=()=>p.evaluate(()=>{const r=x=>document.querySelector(x).getBoundingClientRect();return{pt:r('.plan .pt'),b:r('[data-cn="open"]'),h:innerHeight,n:document.querySelector('#callnote')&&r('#callnote').top,t:document.querySelector('.plan .pt').textContent}});
  await p.evaluate(()=>{newPatient();open('calltri');S.ans.calltri={a:true};refresh()});let x=await g();must(/^Call 911 now/.test(x.t),'911 text');must(x.pt.top>=0&&x.pt.bottom<=x.h,'911 on screen');must(x.b.top>=x.pt.bottom,'button below');same(x.n,null,'not opened by itself');
  await show(p);x=await g();must(x.n>=x.pt.bottom,'note below 911');same(await p.locator('.plan.urgent').count(),1,'urgent card stays');
  const t=await note(p);must(t.includes(x.t),'911 in the note');await p.context().close()}
});

test('6. The call-back reminder saves a calendar file for exactly the time picked, titled “Post-op call-back due”, with an alert and no call details; no time is suggested, and an empty or past time is refused',async()=>{
 const p=await app();await answer(p,{a:false,b:true,b2:false});await show(p);for(const f of FIELDS)await p.locator(`#callnote [data-cnf="${f}"]`).first().click();
 same(await p.inputValue('#cn-when'),'','no time suggested');let dl=0;p.on('download',()=>dl++);
 const local=ms=>p.evaluate(ms=>{const d=new Date(ms),z=n=>String(n).padStart(2,'0');return`${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`},ms);
 await p.click('[data-cn="remind"]');must((await p.locator('#cn-msg').innerText()).trim().length>5,'empty refused');
 await p.fill('#cn-when',await local(Date.now()-36e5));await p.click('[data-cn="remind"]');must(/past|later|future/i.test(await p.locator('#cn-msg').innerText()),'past refused');await p.waitForTimeout(200);same(dl,0,'no file');
 const texts=await p.evaluate(()=>[...Object.values(M('calltri').nodes).flatMap(n=>[n.q,n.out,n.ex]).filter(Boolean),...[...document.querySelectorAll('#callnote [data-cnf][aria-pressed="true"]')].map(b=>b.textContent.trim()).filter(x=>x.length>3)]);
 let s=20261227;const rnd=()=>(s=(s*48271)%2147483647)/2147483647;
 for(let i=0;i<12;i++){const v=await local(Date.now()+Math.floor(6e5+rnd()*(i<6?864e5:300*864e5)));await p.fill('#cn-when',v);const want=await p.evaluate(v=>new Date(v).toISOString().replace(/[-:]/g,'').replace(/\.\d+/,''),v);
  /* Chromium drops more than 10 saves a second. */await p.waitForTimeout(150);
  const [d]=await Promise.all([p.waitForEvent('download'),p.click('[data-cn="remind"]')]);must(/\.ics$/.test(d.suggestedFilename()),'file type');const raw=fs.readFileSync(await d.path(),'utf8'),t=raw.replace(/\r\n[ \t]/g,'');
  must(/^BEGIN:VCALENDAR\r\n/.test(raw)&&/END:VCALENDAR\r\n$/.test(raw)&&!/[^\r]\n/.test(raw),'calendar format');same(raw.split('\r\n').filter(l=>Buffer.byteLength(l)>75).length,0,'line length');
  same([count(t,'BEGIN:VEVENT'),count(t,'BEGIN:VALARM'),(t.match(/^DTSTART:(.*)\r$/m)||[])[1]],[1,1,want],'time for '+v);must(/^SUMMARY:Post-op call-back due\r$/m.test(t),'title');must(/^UID:\S+\r$/m.test(t)&&/^DTSTAMP:\d{8}T\d{6}Z\r$/m.test(t),'required fields');
  const plain=t.replace(/\\([,;\\])/g,'$1');for(const x of texts)must(!plain.includes(x)&&!d.suggestedFilename().includes(x),'call detail in the file: '+x.slice(0,40))}
 await p.context().close();
});

test('7. Text to surgeon copies a short version: the result word for word, procedure, day, sedation and the “yes” answers only, with no name, birth date or call time; it is shorter than the note',async()=>{
 const p=await app({staff:1});
 for(const r of await routes(p)){await answer(p,r.ans);await show(p);const l={};for(const f of ['proc','day','sed']){const b=p.locator(`#callnote [data-cnf="${f}"]`).first();if(await b.getAttribute('aria-pressed')!=='true')await b.click();l[f]=(await b.innerText()).trim()}
  const t=await copied(p,'text'),full=await note(p);same(count(t,r.out),1,r.id+' result');must(t.length<full.length,r.id+' shorter');for(const f in l)must(t.includes(l[f]),r.id+' '+f);
  for(const [q,a] of r.asked)same(t.includes(q),a==='Yes',r.id+' yes only: '+q.slice(0,40));if(!r.asked.some(x=>x[1]==='Yes'))must(/yes answers?: none/i.test(t),r.id+' says none');
  must(!/name|birth|DOB|____|\d{4}-\d\d-\d\d|\d\d:\d\d/i.test(t),r.id+' identifiers: '+t);must(/name/i.test(full)&&/birth/i.test(full)&&/____/.test(full)&&/\d{4}-\d\d-\d\d \d\d:\d\d/.test(full),'note has blanks and the call time')}
 await p.context().close();
});

test('8. Nothing is saved: storage, cookies and the address are unchanged; New patient and a reload clear it; works offline, without a clipboard, in dark mode, with 44 px buttons and no sideways scroll',async()=>{
 const snap=p=>p.evaluate(()=>JSON.stringify([Object.entries(localStorage).sort(),Object.entries(sessionStorage).sort(),document.cookie,location.href]));
 for(const o of [{sw:1},{dark:1,staff:1,sw:1}]){const p=await app(o);await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>new Promise(r=>setTimeout(r,800))));await p.reload();await p.waitForSelector('[data-open="calltri"]',{state:'attached'});
  down=true;try{await p.reload();await p.waitForSelector('[data-open="calltri"]',{state:'attached'});await stub(p);await answer(p,OK);const s0=await snap(p);await show(p);
   for(const f of FIELDS)await p.locator(`#callnote [data-cnf="${f}"]`).first().click();await copied(p,'copy');await copied(p,'text');
   await p.fill('#cn-when','2030-01-02T09:30');await Promise.all([p.waitForEvent('download'),p.click('[data-cn="remind"]')]);same(await snap(p),s0,'storage and address');
   const g=await p.evaluate(()=>({small:[...document.querySelectorAll('#callnote button,#cn-when,[data-cn="open"]')].filter(b=>b.offsetParent&&b.getBoundingClientRect().height<43.9).map(b=>b.textContent.trim()||b.id),over:document.documentElement.scrollWidth-innerWidth,
    low:(()=>{const L=c=>{const v=c.match(/[\d.]+/g).slice(0,3).map(x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]},bg=e=>{for(;e;e=e.parentElement){const c=getComputedStyle(e).backgroundColor;if(!/, 0\)$|transparent/.test(c))return c}return'rgb(255,255,255)'};return[...document.querySelectorAll('#callnote button,#cn-note,#cn-when')].filter(e=>{const a=L(getComputedStyle(e).color),b=L(bg(e));return(Math.max(a,b)+.05)/(Math.min(a,b)+.05)<4.5}).map(e=>e.textContent.trim().slice(0,20)||e.id)})()}));
   same([g.small,g.over<=0,g.low],[[],true,[]],'button size, width, contrast');
   for(const k of ['copy','text']){await p.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(new Error('no'))}})});await p.click(`#callnote [data-cn="${k}"]`);await p.waitForFunction(k=>{const x=document.querySelector('#cn-box'),n=document.querySelector('#cn-note').textContent;return!!x&&!!x.offsetParent&&x.value.includes('Expected healing')&&(k==='copy')===(x.value===n)},k)}
   await p.evaluate(()=>newPatient());await answer(p,OK);same(await p.locator('#callnote').count(),0,'closed after New patient');await show(p);same([count(await note(p),'not recorded'),await p.inputValue('#cn-when')],[FIELDS.length,''],'cleared by New patient');
   await p.locator('#callnote [data-cnf="proc"]').first().click();await p.reload();await p.waitForSelector('[data-open="calltri"]',{state:'attached'});await answer(p,OK);await show(p);same(count(await note(p),'not recorded'),FIELDS.length,'cleared by reload');same(p.errs,[],'page errors')}finally{down=false}
  await p.context().close()}
});

(async()=>{
 const srv=http.createServer((q,r)=>{if(down)return q.socket.destroy();let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;
 browser=await chromium.launch(process.env.COMPASS_CHROMIUM_EXECUTABLE?{executablePath:process.env.COMPASS_CHROMIUM_EXECUTABLE}:{});let bad=0;
 for(const [n,fn] of tests){try{await fn();console.log('  ✓ '+n)}catch(e){bad++;console.log('  ✗ '+n+'\n      '+String(e.message).split('\n')[0])}}
 console.log(`\nAcceptance (call note): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==8?1:0);
})();
