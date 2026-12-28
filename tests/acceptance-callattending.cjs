/* OMS Compass acceptance checks: Call your attending (v3.87.0).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-callattending.cjs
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
 await p.evaluate(o=>{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode',o.mode||'colleague');if(!o.off)localStorage.setItem('omsCompassOnCall','1')},{mode:o.mode,off:o.off});
 await p.goto(BASE);await p.waitForSelector('#in-q');
 await stub(p);return p;
}
const stub=p=>p.evaluate(()=>{window.__c=null;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:t=>{window.__c=t;return Promise.resolve()}}})});

/* Contract: [data-ca="open"] opens #callatt. #ca-line is the when-to-call line on a result or an Unknown.
   Chips are [data-caf=field][data-cav=value]; fields need, where, air, img, npo. #ca-note shows the script, [data-ca="copy"] copies it,
   #ca-box is the no-clipboard fallback. [data-ca="reached|noans|changed|undo"] keep the call log, #ca-msg says what to do next.
   #ca-trig holds the published trigger list. */
const MODS=['trauma','lac','mandfx','dentotrauma','infection','dns'],FIELDS=['need','where','air','img','npo'];
const NOW='Call now. Don’t delay emergency care to make the call.',BEFORE='Call before you treat, admit or discharge.',TOOTH='Replant first, then call.';
/* Urgent results pinned here, so a changed tone on a card cannot quietly change when to call. */
const URGENT=['trauma.oAtls','trauma.oCanth','lac.oBig','lac.oDeep','mandfx.oAir','dentotrauma.oFace','infection.oER','dns.oAir','dns.oNoCT','dns.oNec'];
const lineFor=(m,id)=>URGENT.includes(m+'.'+id)?NOW:m+'.'+id==='dentotrauma.oRep'?TOOTH:BEFORE;
const TRIG=['For all critical changes in a patient’s condition, the attending will be notified promptly (generally within 1 hour following evaluation). These include:','Admission to the hospital','Transfer to the intensive care unit (ICU)','Unplanned intubation or ventilatory support','Cardiac arrest','Hemodynamic instability (including arrhythmias)','Code','Development of significant neurological changes (suspected cerebrovascular accident/seizure/new onset paralysis)','Development of major wound complications (dehiscence, evisceration)','Medication or treatment errors requiring clinical intervention (invasive procedure(s), increased monitoring, new medications except Narcan)','First blood transfusion without prior attending knowledge or instruction (before or after operation)','Development of any clinical problem requiring an invasive procedure or operation for treatment',
 'The following will be discussed with and approved by the attending before they occur:','Discharge from the hospital or from the Emergency Department','Transfer out of ICU',
 'The attending should also be contacted if:','Any trainee feels that a situation is more complicated than he or she can manage','Nursing or physician staff, or the patient request that the attending surgeon be contacted'];
const flat=t=>t.replace(/[‘’]/g,"'").replace(/\s+/g,' ').trim();
const answer=(p,m,a)=>p.evaluate(([m,a])=>{open(m);S.ans[m]=a;refresh()},[m,a]);
const show=async p=>{if(!await p.locator('#callatt').count())await p.click('[data-ca="open"]');await p.waitForSelector('#callatt')};
const note=p=>p.evaluate(()=>document.querySelector('#ca-note').textContent);
const line=async p=>flat(await p.locator('#ca-line').innerText());
const copied=async p=>{await p.evaluate(()=>{window.__c=null});await p.click('#callatt [data-ca="copy"]');await p.waitForFunction(()=>window.__c!==null);return p.evaluate(()=>window.__c)};
/* Every complete route through a card, read from the card itself. */
const routes=(p,m)=>p.evaluate(m=>{const x=M(m),out=[];(function go(id,ans,asked){const n=x.nodes[id];if(n.note)return go(n.next,ans,asked);if(n.out)return out.push({ans,asked,id,out:n.out});go(n.yes,{...ans,[id]:true},[...asked,[n.q,'Yes']]);go(n.no,{...ans,[id]:false},[...asked,[n.q,'No']])})(x.start,{},[]);return out},m);
/* Each question with the answers that lead to it. */
const reach=(p,m)=>p.evaluate(m=>{const x=M(m),out={};(function go(id,ans){const n=x.nodes[id];if(n.note)return go(n.next,ans);if(n.out)return;out[id]=out[id]||{id,q:n.q,ans};go(n.yes,{...ans,[id]:true});go(n.no,{...ans,[id]:false})})(x.start,{});return Object.values(out)},m);
const cardWords=(p,m)=>p.evaluate(m=>Object.values(M(m).nodes).filter(n=>n.out).flatMap(n=>[n.out,n.ex]).filter(Boolean),m);
const count=(t,s)=>t.split(s).length-1;
const STABLE={a:false,b:false,c:false,d:false};

test('1. With Hospital on-call on, every result in the six on-call cards has one “Call your attending” button beside the copy button, in both practice modes; with the switch off, and on every other card, it is absent',async()=>{
 for(const o of [{},{mode:'author'}]){const p=await app(o);
  for(const m of MODS)for(const r of await routes(p,m)){await answer(p,m,r.ans);const b=p.locator('.plan [data-ca="open"]');same([await b.count(),await p.locator('.plan [data-copy],.plan [data-soap]').count(),await p.locator('#callatt').count()],[1,1,0],m+' '+r.id);must(/^call your attending$/i.test((await b.innerText()).trim()),m+' label')}
  const others=await p.evaluate(ms=>[...document.querySelectorAll('[data-open]')].map(b=>b.dataset.open).concat('calltri','biopsy','bleed').filter((x,i,a)=>M(x)&&!ms.includes(x)&&a.indexOf(x)===i).filter(x=>{open(x);return document.querySelector('[data-ca],#ca-line')}),MODS);same(others,[],'other cards');same(p.errs,[],'page errors');
  await p.context().close()}
 const p=await app({off:1});for(const m of MODS)for(const r of await routes(p,m)){await answer(p,m,r.ans);same(await p.locator('[data-ca],#ca-line').count(),0,'switch off '+m+' '+r.id)}
 await answer(p,'trauma',{});same(await p.locator('[data-ca]').count(),0,'switch off, question');await p.context().close();
});

test('2. Every result shows when to call, on screen without scrolling: urgent results “Call now”, a replantable permanent tooth “Replant first, then call”, everything else “Call before you treat, admit or discharge”; nothing ever says a call is not needed',async()=>{
 for(const mode of ['colleague','author']){const p=await app({mode});const seen=new Set();
  for(const m of MODS)for(const r of await routes(p,m)){await answer(p,m,r.ans);seen.add(m+'.'+r.id);const w=m+' '+r.id;same(await line(p),flat(lineFor(m,r.id)),w);
   const g=await p.evaluate(()=>{const e=document.querySelector('#ca-line'),x=e.getBoundingClientRect(),h=document.elementFromPoint(x.left+x.width/2,x.top+x.height/2);return x.top>=0&&x.bottom<=innerHeight&&!!h&&(h===e||e.contains(h))});must(g,w+' line on screen');
   await show(p);let t=await p.locator('#callatt').innerText();for(const c of await cardWords(p,m))t=t.split(c).join('');must(!/(no|not|n[’']t) (need|have|necessary|required)[^.\n]*call|call (is|isn[’']t) (not )?(needed|necessary|required|optional)|no call/i.test(t),w+' says no call')}
  for(const u of [...URGENT,'dentotrauma.oRep'])must(seen.has(u),'result still exists: '+u);await p.context().close()}
});

test('3. On any open or Unknown question the button reads “Can’t answer this? Call now” and the script names that question and gives no plan; Yes, No and Unknown stay on screen',async()=>{
 const p=await app();
 for(const m of MODS){const words=await cardWords(p,m);for(const n of await reach(p,m)){const w=m+' '+n.id;
  await answer(p,m,n.ans);const b=p.locator('.cur [data-ca="open"]');same(flat(await b.innerText()),"Can't answer this? Call now",w+' button');
  const vis=await p.evaluate(()=>['.fx-a','.fx-b','.fx-u','.cur [data-ca="open"]'].filter(s=>{const e=document.querySelector(s),r=e.getBoundingClientRect(),h=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return!(r.top>=0&&r.bottom<=innerHeight&&h&&(h===e||e.contains(h)))}));same(vis,[],w+' on screen');
  for(const u of [0,1]){if(u){await answer(p,m,{...n.ans,[n.id]:'u'});must(/^Can't answer this\? Call now/.test(await line(p)),w+' unknown line')}
   await show(p);for(const t of [await note(p),await copied(p)]){must(/not finished/i.test(t),w+' not finished');same(count(t.slice(t.search(/unsure about/i)),n.q),1,w+' names the open question');for(const x of words)must(!t.includes(x),w+' shows a plan: '+x.slice(0,40))}
   await p.click('[data-ca="open"]')}}}
 await p.context().close();
});

test('4. The script always runs in the same order: what I need, the result, the findings, the card’s plan, what I’ve done, what I’m unsure about; on every route the questions asked, their answers, the result and the plan are the card’s own words, and nothing not asked appears',async()=>{
 for(const mode of ['colleague','author']){const p=await app({mode});
  for(const m of MODS){const qs=(await reach(p,m)).map(x=>x.q);for(const r of await routes(p,m)){const w=mode+' '+m+' '+r.id;await answer(p,m,r.ans);await show(p);const t=await note(p),ls=t.split('\n');
   const at=[/^What I need from you:/m,/^Result:/m,/^Findings:/m,/^Plan on the card:/m,/^What I[’']ve done:/m,/^What I[’']m unsure about:/m].map(x=>t.search(x));must(at.every(x=>x>=0),w+' sections: '+at);same(at,[...at].sort((x,y)=>x-y),w+' order');must(/^What I need/.test(t),w+' the ask comes first');
   must(ls.includes('Result: '+r.out),w+' result');
   for(const q of qs){const a=r.asked.find(x=>x[0]===q),l=ls.filter(x=>x.includes(q));same(l.length,a?1:0,w+' lists: '+q.slice(0,40));if(a){must(l[0].endsWith(q+' '+a[1]),w+' answer: '+l[0]);const i=t.indexOf(q);must(i>at[2]&&i<at[3],w+' under findings')}}
   /* The plan is the same wording the card's own Copy note gives, including its author-content notice. */
   const plan=await p.evaluate(m=>{const L=planText(M(m),walk(M(m))).split('\n');return L.slice(L.findIndex(x=>/^(Departure|Plan:)/.test(x))).filter(x=>!/^(Plan: |Decision support only)/.test(x))},m),part=t.slice(at[3],at[4]);
   for(const x of plan)must(part.includes(x),w+' plan line: '+x.slice(0,50));same(await copied(p),t,w+' copied text')}}
  await p.context().close()}
});

test('5. What I need, where the patient is, airway, imaging and NPO are single taps; each reaches the script, tapping again clears it, anything skipped prints “not recorded”, and there is nothing to type',async()=>{
 const p=await app();await answer(p,'trauma',STABLE);await show(p);same(count(await note(p),'not recorded'),FIELDS.length,'all start as not recorded');same(await p.locator('#callatt input,#callatt select,#callatt textarea:visible').count(),0,'nothing to type');
 for(const f of FIELDS){const vs=await p.$$eval(`#callatt [data-caf="${f}"]`,b=>b.map(x=>[x.dataset.cav,x.textContent.trim()]));must(vs.length>=2,f+' choices');const base=(await note(p)).split('\n');
  for(const [v,l] of vs){await p.click(`#callatt [data-caf="${f}"][data-cav="${v}"]`);const t=(await note(p)).split('\n'),ch=t.filter((x,i)=>x!==base[i]);same([t.length,ch.length],[base.length,1],f+' '+v+' changes one line');must(ch[0].endsWith(': '+l),f+' line: '+ch[0]);
   same(await p.$$eval(`#callatt [data-caf="${f}"][aria-pressed="true"]`,b=>b.map(x=>x.dataset.cav)),[v],f+' pressed')}
  await p.click(`#callatt [data-caf="${f}"][data-cav="${vs[vs.length-1][0]}"]`);same((await note(p)).split('\n'),base,f+' cleared')}
 const need=await p.$$eval('#callatt [data-caf="need"]',b=>b.map(x=>x.textContent.trim()));same(need,['Come in','Approve the plan','Advice'],'the asks');
 await p.context().close();
});

test('6. Tapping an airway “Concern” changes the line to “Call now” on every result, including the replantable tooth; clearing it restores the card’s line',async()=>{
 const p=await app();for(const m of MODS)for(const r of await routes(p,m)){await p.evaluate(()=>newPatient());await answer(p,m,r.ans);await show(p);await p.locator('#callatt [data-caf="air"]').getByText('Concern',{exact:true}).click();same(await line(p),flat(NOW),m+' '+r.id+' concern');await p.locator('#callatt [data-caf="air"]').getByText('Concern',{exact:true}).click();same(await line(p),flat(lineFor(m,r.id)),m+' '+r.id+' cleared')}
 await p.context().close();
});

test('7. Reached, No answer and Plan changed each add a timed line that says which result it was about; No answer says to use the program’s backup call list; Undo removes only the last line',async()=>{
 const p=await app();await answer(p,'trauma',STABLE);await show(p);const out=(await routes(p,'trauma')).find(r=>r.id==='oFace').out,base=await note(p);must(!/Reached|No answer|Plan changed/.test(base),'no log to start');same(await p.locator('[data-ca="undo"]:visible').count(),0,'nothing to undo');
 const logs=t=>t.split('\n').filter(x=>/\d{4}-\d\d-\d\d \d\d:\d\d/.test(x)&&/(No answer|Reached|Plan changed)/.test(x));
 const stamp=()=>p.evaluate(()=>{const d=new Date(),z=n=>String(n).padStart(2,'0');return`${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`});
 const seq=[['noans','No answer'],['reached','Reached'],['changed','Plan changed']];for(let i=0;i<3;i++){const s0=await stamp();await p.click(`#callatt [data-ca="${seq[i][0]}"]`);const s1=await stamp(),g=logs(await note(p));same(g.length,i+1,seq[i][1]+' adds one');must(g[i].includes(seq[i][1])&&(g[i].includes(s0)||g[i].includes(s1))&&g[i].includes(out),'line: '+g[i]);
  same(/Use your program's backup call list\./.test(flat(await p.locator('#ca-msg').innerText())),i===0,seq[i][1]+' backup message')}
 const three=logs(await note(p));same(logs(await copied(p)),three,'copied with the log');
 await answer(p,'infection',{a:false,b:false,c:true,d:false});await show(p);same(logs(await note(p)),three,'earlier calls keep the result they were about');
 await p.click('#callatt [data-ca="undo"]');same(logs(await note(p)),three.slice(0,2),'undo');await p.context().close();
});

test('8. “Also call for any of these” shows the published trigger list word for word, in order, with its source link and the note that it was written for patients admitted to surgical services',async()=>{
 const p=await app();for(const m of MODS){await answer(p,m,{});await show(p);const d=p.locator('#ca-trig');must(/also call for any of these/i.test(await p.locator('#callatt').innerText()),'heading');await d.evaluate(e=>{const x=e.closest('details')||e;if('open'in x)x.open=true});
  same((await d.locator('[data-trig]').allTextContents()).map(flat),TRIG.map(flat),m+' list');same(await d.locator('a').getAttribute('href'),'https://psnet.ahrq.gov/perspective/conversation-withgeri-amori-phd','source');must(/patients admitted to surgical services/i.test(await d.innerText()),'who it was written for');must(!(await note(p)).includes('Unplanned intubation'),'list stays out of the script')}
 await p.context().close();
});

test('9. On an urgent result the instruction stays first and on screen with the call line below it and the script closed; an open script closes when an answer, or another card, makes the result urgent',async()=>{
 for(const mode of ['colleague','author']){const p=await app({mode});for(const m of MODS)for(const r of (await routes(p,m)).filter(r=>URGENT.includes(m+'.'+r.id))){const w=mode+' '+m+' '+r.id;await p.evaluate(()=>newPatient());
  /* start from an open script on a result that is not urgent */await answer(p,'infection',{a:false,b:false,c:true,d:false});await show(p);await p.locator('#callatt [data-caf="img"]').first().click();await answer(p,m,r.ans);same(await p.locator('#callatt').count(),0,w+' closes');
  const g=()=>p.evaluate(()=>{const r=x=>document.querySelector(x).getBoundingClientRect(),a=r('.plan .pt');return{t:a.top,b:a.bottom,l:r('#ca-line').top,o:r('[data-ca="open"]').top,n:document.querySelector('#callatt')&&r('#callatt').top,h:innerHeight,s:document.querySelector('.plan .pt').textContent}});
  let x=await g();same(x.s,r.out,w+' instruction');must(x.t>=0&&x.b<=x.h&&x.l>=x.b&&x.o>=x.b,w+' order on screen');await show(p);x=await g();must(x.n>=x.b,w+' script below');must(!/Imaging: not recorded/.test(await note(p)),w+' taps kept')}
  /* same card, one changed answer */await p.evaluate(()=>newPatient());await answer(p,'trauma',STABLE);await show(p);await p.evaluate(()=>{S.ans.trauma.a=true;refresh()});same(await p.locator('#callatt').count(),0,'same card closes');await p.context().close()}
});

test('10. Nothing is saved and no name or birth date is in the script; New patient and a reload clear it; works offline, without a clipboard, in dark mode, with 44 px buttons and no sideways scroll',async()=>{
 const snap=p=>p.evaluate(()=>JSON.stringify([Object.entries(localStorage).sort(),Object.entries(sessionStorage).sort(),document.cookie,location.href]));
 for(const o of [{sw:1},{dark:1,mode:'author',sw:1}]){const p=await app(o);await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>new Promise(r=>setTimeout(r,800))));await p.reload();await p.waitForSelector('#in-q',{state:'attached'});
  down=true;try{await p.reload();await p.waitForSelector('#in-q',{state:'attached'});await stub(p);await answer(p,'trauma',STABLE);const s0=await snap(p);await show(p);
   for(const f of FIELDS)await p.locator(`#callatt [data-caf="${f}"]`).first().click();for(const k of ['noans','reached','changed'])await p.click(`#callatt [data-ca="${k}"]`);const t=await copied(p);must(!/patient name|birth|DOB|MRN/i.test(t),'identifiers: '+t);same(await snap(p),s0,'storage and address');
   const look=()=>p.evaluate(()=>{const L=c=>{const v=c.match(/[\d.]+/g).slice(0,3).map(x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]},bg=e=>{for(;e;e=e.parentElement){const c=getComputedStyle(e).backgroundColor;if(!/, 0\)$|transparent/.test(c))return c}return'rgb(255,255,255)'};
    return{small:[...document.querySelectorAll('#callatt button,#callatt summary,[data-ca="open"]')].filter(b=>b.offsetParent&&b.getBoundingClientRect().height<43.9).map(b=>b.textContent.trim()),over:document.documentElement.scrollWidth>innerWidth,low:[...document.querySelectorAll('#callatt button,#ca-note,#ca-line,#ca-msg,[data-ca="open"]')].filter(e=>e.offsetParent&&e.textContent.trim()).filter(e=>{const a=L(getComputedStyle(e).color),b=L(bg(e));return(Math.max(a,b)+.05)/(Math.min(a,b)+.05)<4.5}).map(e=>e.textContent.trim().slice(0,20))}});
   same(await look(),{small:[],over:false,low:[]},'result: size, width, contrast');
   await p.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(new Error('no'))}})});await p.click('#callatt [data-ca="copy"]');await p.waitForFunction(()=>{const x=document.querySelector('#ca-box');return!!x&&!!x.offsetParent&&x.value===document.querySelector('#ca-note').textContent});
   for(const [m,a] of [['trauma',{a:true}],['dns',{}],['lac',{a:'u'}]]){await answer(p,m,a);same(await look(),{small:[],over:false,low:[]},m+' size, width, contrast')}
   const fresh=async w=>{await answer(p,'trauma',STABLE);same(await p.locator('#callatt').count(),0,w+' closed');await show(p);const x=await note(p);same([count(x,'not recorded'),/Reached|No answer|Plan changed/.test(x)],[FIELDS.length,false],w+' cleared')};
   await p.evaluate(()=>newPatient());await fresh('New patient');await p.locator('#callatt [data-caf="img"]').first().click();await p.reload();await p.waitForSelector('#in-q',{state:'attached'});await fresh('reload');same(p.errs,[],'page errors')}finally{down=false}
  await p.context().close()}
});

(async()=>{
 const srv=http.createServer((q,r)=>{if(down)return q.socket.destroy();let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;
 browser=await chromium.launch(process.env.COMPASS_CHROMIUM_EXECUTABLE?{executablePath:process.env.COMPASS_CHROMIUM_EXECUTABLE}:{});let bad=0;
 for(const [n,fn] of tests){try{await fn();console.log('  ✓ '+n)}catch(e){bad++;console.log('  ✗ '+n+'\n      '+String(e.message).split('\n')[0])}}
 console.log(`\nAcceptance (call your attending): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==10?1:0);
})();
