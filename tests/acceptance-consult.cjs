/* OMS Compass acceptance checks: medical consult rules and fax (v3.84.0).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-consult.cjs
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

/* Evaluate one finding card with the given answers. */
const plan=(p,id,pf,mode)=>p.evaluate(([id,pf,mode])=>{newPatient();if(mode)setPmode(mode);S.asmt=[id];Object.assign(S.pf,pf);prune();const r=fPlan(FX[id]);return{d:r.d,prov:r.prov,act:r.act,steps:r.steps.join(' '),txt:[r.act,...r.steps].join(' '),src:r.src,miss:r.miss}},[id,pf,mode]);
/* Evaluate the consult result: verdict and fax offices. */
const consult=(p,ids,pf,mode)=>p.evaluate(([ids,pf,mode])=>{newPatient();if(mode)setPmode(mode);S.asmt=ids;Object.assign(S.pf,pf);const c=consultModel();return{v:Object.fromEntries(c.items.map(i=>[i.id,i.v])),why:Object.fromEntries(c.items.map(i=>[i.id,i.why])),offices:c.pages.map(x=>x.office)}},[ids,pf,mode]);
const LOW={proc:'low',anes:'la',urg:'el'};

test('1. Heart card: 6/12-month stent wait applies only if a blood thinner will be stopped; under 3 months still deferred; severe aortic stenosis without symptoms split out by echo; 180/110 unchanged',async()=>{
 const p=await app(),R={cvType:'recent',cvSym:'n',cvHf:'n'};
 const free=await plan(p,'cardiac',{...LOW,...R,cvWin:'m3p',atStop:'n'});
 must(free.d==='modify'&&!free.prov&&/antiplatelet/i.test(free.txt)&&!/clears|confirm antithrombotic plan/i.test(free.act),'over 3 months, simple, local, nothing stopped: '+JSON.stringify(free));
 for(const [n,pf] of [['drug stopped',{atStop:'y'}],['not answered',{}],['unknown',{atStop:'u'}],['implants',{atStop:'n',proc:'high'}],['sedation',{atStop:'n',anes:'sed'}],['procedure unknown',{atStop:'n',proc:'u'}]]){
  const r=await plan(p,'cardiac',{...LOW,...R,cvWin:'m3p',...pf});must(r.d==='defer'&&r.prov,n+' must keep the stent wait: '+JSON.stringify(r))}
 for(const w of ['d30','m13'])must((await plan(p,'cardiac',{...LOW,...R,cvWin:w,atStop:'n'})).d==='defer',w+' must stay deferred');
 const past=await plan(p,'cardiac',{...LOW,...R,cvWin:'past',atStop:'n'});
 must(past.d==='modify'&&!/confirm antithrombotic plan/i.test(past.txt),'past window, simple, nothing stopped: '+past.txt);
 must(/confirm antithrombotic plan with cardiology/i.test((await plan(p,'cardiac',{...LOW,...R,cvWin:'past',atStop:'y'})).act),'past window with a drug stopped keeps cardiology');
 const A={cvType:'as',cvSym:'n',cvHf:'n'};
 const ok=await plan(p,'cardiac',{...LOW,...A,cvEcho:'y'});must(ok.d==='modify'&&!ok.prov&&/echo/i.test(ok.txt),'severe AS, normal recent echo: '+JSON.stringify(ok));
 for(const e of ['n','u',undefined]){const r=await plan(p,'cardiac',{...LOW,...A,cvEcho:e});must(r.d==='investigate'&&r.prov&&/echo/i.test(r.act),'severe AS, echo='+e+': '+JSON.stringify(r))}
 for(const x of [{cvEcho:'ab'},{cvEcho:'y',cvSym:'y'}])must((await plan(p,'cardiac',{...LOW,...A,...x})).d==='defer','severe AS '+JSON.stringify(x)+' must defer');
 for(const x of [{anes:'sed'},{proc:'major'},{proc:'u'},{cvSym:'u'}]){const r=await plan(p,'cardiac',{...LOW,...A,cvEcho:'y',...x});must(['investigate','refer','defer'].includes(r.d),'severe AS '+JSON.stringify(x)+' must not proceed: '+r.d)}
 const bp=await p.evaluate(()=>{const q=FX.cardiac.qs.find(q=>q.k==='cvType').opts.find(o=>o[0]==='htn')[1];return[q,JSON.stringify(M('htn'))]});
 must(/180\/110/.test(bp[0])&&!/160\/100/.test(bp[0]),'BP option changed: '+bp[0]);
 must((await plan(p,'cardiac',{...LOW,cvType:'htn',cvSym:'n'})).d==='defer','BP over 180/110 must defer');
});

test('2. Cancer, transplant, biologic and HIV card: finished chemo choice, stable kidney transplant without a letter, biologics only for a dose change, CD4 no longer a gate',async()=>{
 const p=await app(),L={...LOW,txSteroid:'n'};
 const act=await plan(p,'tx',{...L,txType:'onc',txOncTx:'y'});
 must(act.d==='defer'&&act.src.includes('aafpMed')&&/1,000/.test(act.txt)&&/AAFP/.test(act.txt),'active chemo credits AAFP: '+JSON.stringify(act));
 const F={...L,txType:'onc',txOncTx:'d'};
 const done=await plan(p,'tx',{...F,txLate:'n',txCbc:'y'});must(done.d==='modify'&&!done.prov&&/no (routine )?letter/i.test(done.txt)&&/no direct evidence/i.test(done.txt),'finished chemo: '+JSON.stringify(done));
 for(const x of [{txLate:'y',txCbc:'y'},{txLate:'u',txCbc:'y'},{txCbc:'y'},{txLate:'n'},{txLate:'n',txCbc:'n'},{txLate:'n',txCbc:'u'}]){const r=await plan(p,'tx',{...F,...x});must(r.d==='investigate'&&!/no (routine )?letter/i.test(r.txt),'finished chemo '+JSON.stringify(x)+': '+JSON.stringify(r))}
 const K={...L,txType:'sot',txRecent:'n'};
 const kid=await plan(p,'tx',{...K,txOrgan:'kid'});must(kid.d==='modify'&&/no (routine )?letter/i.test(kid.txt)&&/NSAID/.test(kid.txt),'stable kidney: '+JSON.stringify(kid));
 for(const x of [{txOrgan:'oth'},{},{txOrgan:'kid',proc:'high'},{txOrgan:'kid',anes:'sed'},{txOrgan:'kid',proc:'u'}])must(/confirming with the transplant team/i.test((await plan(p,'tx',{...K,...x})).act),'transplant '+JSON.stringify(x)+' must keep the team');
 must((await plan(p,'tx',{...K,txOrgan:'kid',txRecent:'y'})).d==='defer','recent transplant must defer');
 const im=await plan(p,'tx',{...L,txType:'imid',txHold:'n'});must(im.d==='modify'&&/unclear/i.test(im.txt)&&/do not stop/i.test(im.txt)&&!/coordinate timing/i.test(im.act),'biologic, no dose change: '+JSON.stringify(im));
 for(const x of [{txHold:'y'},{},{txHold:'n',proc:'high'},{txHold:'n',txSteroid:'y'}])must(/rheumatology or the prescriber/i.test((await plan(p,'tx',{...L,txType:'imid',...x})).act),'biologic '+JSON.stringify(x)+' must ask the prescriber');
 const hiv=await plan(p,'tx',{...L,txType:'oth',txOth:'hiv',txHiv:'n'});must(hiv.d==='modify'&&/CD4/.test(hiv.txt)&&/do not (delay|wait)/i.test(hiv.txt),'HIV, well: '+JSON.stringify(hiv));
 for(const h of ['y','u',undefined])must((await plan(p,'tx',{...L,txType:'oth',txOth:'hiv',txHiv:h})).d==='investigate','HIV, txHiv='+h);
 const oth=await plan(p,'tx',{...L,txType:'oth'});must(oth.d==='investigate'&&!/CD4/.test(oth.act),'other immunosuppression must not ask for CD4: '+oth.act);
});

test('3. Steroid card and pathway: at-risk dose, non-major surgery under local, well today = usual daily dose, no letter, with the guideline disagreement beside it; everything else keeps cover. Liver card: INR 2.5 or more with platelets 40 or less goes to hepatology',async()=>{
 const p=await app(),B={...LOW,stAI:'n',stRisk:'y',stRec:'n',stUnwell:'n'};
 for(const proc of ['low','high']){const r=await plan(p,'steroid',{...B,proc});must(r.d==='modify'&&!r.prov&&/usual daily dose/i.test(r.act)&&!/stress-dose cover; dose/i.test(r.act)&&/2024/.test(r.steps)&&/disagree/i.test(r.steps)&&r.src.includes('sterRct')&&r.src.includes('giai'),proc+': '+JSON.stringify(r))}
 for(const x of [{anes:'ga'},{anes:'sed'},{proc:'major'},{stUnwell:'y'},{stUnwell:'u'},{stRisk:'u'},{stAI:'u'},{anes:'u'},{proc:'u'}]){const r=await plan(p,'steroid',{...B,...x});must(/cover/i.test(r.act)&&!/no letter/i.test(r.txt),'steroid '+JSON.stringify(x)+' must keep cover: '+r.act)}
 must(/adrenal insufficiency/i.test((await plan(p,'steroid',{...B,stAI:'y'})).act),'known adrenal insufficiency keeps cover');
 const mod=await p.evaluate(()=>{const n=M('steroid').nodes;return{o:n.oOral.out+' '+n.oOral.ex,ai:n.oAI.out,par:n.oPar.out}});
 must(/usual daily dose/i.test(mod.o)&&/disagree/i.test(mod.o),'steroid pathway: '+mod.o);must(/give steroid cover/i.test(mod.ai)&&/parenteral/i.test(mod.par),'other steroid outcomes changed');
 const V={...LOW,lvDec:'n',lvAct:'y'};
 const bad=await plan(p,'liver',{...V,lvLab:'y'});must(bad.d==='refer'&&/hepatology/i.test(bad.act)&&/2\.5/.test(bad.txt)&&/40/.test(bad.txt),'INR and platelets: '+JSON.stringify(bad));
 must((await plan(p,'liver',{...V,lvLab:'n'})).d==='modify','compensated liver disease');
 must((await plan(p,'liver',{...V,lvLab:'u'})).prov,'unknown labs stay provisional');
});

test('4. Pathway and source wording: ASA III optimizes only what is uncontrolled or unknown, sleep referral runs alongside planning, 60 days credited to the 2014 guideline, NCI no longer credited with the count numbers',async()=>{
 const p=await app();
 const r=await p.evaluate(()=>({n3:M('sed').nodes.n3.x,air:M('preop').nodes.oAir.ex,nci:SRC.nciOnc.v,look:JSON.stringify(M('preop').look),what:FX.cardiac.what.join(' '),src:['aafpMed','acc14','sterRct','sasm'].map(k=>[k,!!SRC[k]&&/^https:/.test(SRC[k].u||'')])}));
 must(/uncontrolled or (its control is )?unknown/i.test(r.n3)&&!/Optimize with the physician first/i.test(r.n3),'ASA III: '+r.n3);
 must(/alongside/i.test(r.air)&&/sleep/i.test(r.air),'sleep referral: '+r.air);
 must(!/ANC|platelet/i.test(r.nci),'NCI source note: '+r.nci);
 for(const t of [r.look,r.what])must(/MI ≥60 d \([^)]*2014/.test(t),'60 days must name 2014: '+t.slice(0,300));
 r.src.forEach(([k,ok])=>must(ok,'missing source '+k));
});

test('5. Every added finding gets a consult result (No letter, Ask, Stop first, Unclear or Answer needed), matching the approved table',async()=>{
 const p=await app();
 const T=[
  [['cardiac'],{...LOW,cvType:'stable',cvSym:'n',atStop:'n'},'no'],[['cardiac'],{...LOW,cvType:'stable',cvSym:'n',atStop:'n',anes:'sed'},'unclear'],[['cardiac'],{...LOW,cvType:'stable',cvSym:'n',atStop:'y'},'ask'],[['cardiac'],{...LOW,cvType:'stable',cvSym:'n'},'open'],
  [['cardiac'],{...LOW,cvType:'unstable',cvSym:'n'},'stop'],[['cardiac'],{...LOW,cvType:'as',cvSym:'n',cvEcho:'n'},'ask'],[['cardiac'],{...LOW,cvType:'as',cvSym:'n',cvEcho:'y'},'no'],
  [['doac'],{...LOW,doacAg:'api',ap:'n',atStop:'n'},'no'],[['doac'],{...LOW,doacAg:'api',ap:'y',atStop:'n'},'ask'],[['doac'],{...LOW,doacAg:'api',ap:'n'},'open'],[['doac'],{...LOW,proc:'major',doacAg:'api',ap:'n',atStop:'n'},'ask'],
  [['bleeddx'],{...LOW,bdType:'ha'},'ask'],[['liver'],{...LOW,lvDec:'y'},'ask'],[['liver'],{...LOW,lvDec:'n',lvAct:'y',lvLab:'n'},'no'],[['liver'],{...LOW,lvDec:'n',lvAct:'y'},'open'],
  [['tx'],{...LOW,txType:'onc',txOncTx:'y',txSteroid:'n'},'stop'],[['tx'],{...LOW,txType:'onc',txOncTx:'d',txLate:'n',txCbc:'y',txSteroid:'n'},'no'],[['tx'],{...LOW,txType:'onc',txOncTx:'d',txLate:'u',txCbc:'y',txSteroid:'n'},'ask'],[['tx'],{...LOW,txType:'sot',txRecent:'n',txOrgan:'kid',txSteroid:'n'},'no'],[['tx'],{...LOW,txType:'sot',txRecent:'n',txOrgan:'oth',txSteroid:'n'},'unclear'],[['tx'],{...LOW,txType:'imid',txHold:'n',txSteroid:'n'},'unclear'],[['tx'],{...LOW,txType:'imid',txHold:'y',txSteroid:'n'},'ask'],
  [['steroid'],{...LOW,stAI:'n',stRisk:'y',stRec:'n',stUnwell:'n'},'no'],[['steroid'],{...LOW,stAI:'y',stUnwell:'n'},'ask'],[['hae'],{...LOW,haeType:'hae',haeStp:'n'},'ask'],[['seizure'],{...LOW,szCtrl:'y'},'no'],[['seizure'],{...LOW,szCtrl:'n'},'ask'],[['preg'],{...LOW,pgTri:'hi'},'ask'],
  [['mg'],{...LOW},'unclear']];
 for(const [ids,pf,v] of T){const r=await consult(p,ids,pf,'colleague');must(r.v[ids[0]]===v,`${ids} ${JSON.stringify(pf)}: got ${r.v[ids[0]]}, expected ${v} (${r.why[ids[0]]})`)}
 must(/not (been )?reviewed/i.test((await consult(p,['mg'],LOW)).why.mg),'a card without a reviewed rule must say so');
});

test('6. General safety check, 1,500 random patients: “No letter” never appears when the card says verify, refer or defer, never when the answers are unknown, and only Ask or Stop first create a fax',async()=>{
 const p=await app();
 const errs=await p.evaluate(()=>{const errs=[];let s=20261227;const rnd=()=>(s=(s*1103515245+12345)&0x7fffffff)/0x7fffffff,pick=a=>a[Math.floor(rnd()*a.length)];
  for(let n=0;n<1500&&errs.length<5;n++){newPatient();setPmode(pick(['colleague','author']));const ids=[...new Set([pick(FIND).id,pick(FIND).id,pick(FIND).id])];S.asmt=ids;
   ['proc','anes','urg'].forEach(k=>{const v=pick([...CTXQ[k].opts.map(o=>o[0]),'u',undefined]);if(v)S.pf[k]=v});
   for(let r=0;r<3;r++)ids.forEach(id=>fQs(FX[id]).forEach(q=>{if(q.opts&&S.pf[q.k]===undefined){const v=pick([...q.opts.map(o=>o[0]),'u',undefined]);if(v)S.pf[q.k]=v}}));
   if(rnd()<.7)S.pf.atStop=pick(['y','n','u']);
   const m=asmtModel(),c=consultModel();
   if(c.items.length!==ids.length)errs.push('missing item: '+ids);
   c.items.forEach(i=>{const d=m.P.find(x=>x.f.id===i.id).p.d;if(i.v==='no'&&DRANK[d]>=DRANK.investigate)errs.push(i.id+' no letter while card says '+d+' '+JSON.stringify(S.pf))});
   const faxed=c.pages.flatMap(x=>x.items.map(i=>i.id)).sort(),want=c.items.filter(i=>i.v==='ask'||i.v==='stop').map(i=>i.id).sort();
   if(JSON.stringify(faxed)!==JSON.stringify(want))errs.push('fax items '+faxed+' vs '+want);
   if(new Set(c.pages.map(x=>x.office)).size!==c.pages.length)errs.push('two pages for one office');
   Object.keys(S.pf).forEach(k=>S.pf[k]='u');consultModel().items.forEach(i=>{if(i.v==='no')errs.push(i.id+' no letter with everything unknown')})}
  return errs});
 same(errs,[],'random patients');
});

test('7. Fax: one printed page per office with the plan, tick-box questions, handwritten name and birth date, practice name, phone and fax on top; no patient details stored; New patient clears it',async()=>{
 const p=await app();
 await p.evaluate(()=>{localStorage.setItem('oms_compass_practice',JSON.stringify({n:'Test Oral Surgery',logo:'',fax:'3025550199'}));window.__pr=[];window.print=()=>{window.__pr.push(document.getElementById('rd-print').innerHTML);window.__cls=document.body.className};
  newPatient();S.pf.age='61';S.wt=82;S.asmt=['tx','hae','cardiac'];Object.assign(S.pf,{proc:'low',anes:'la',urg:'el',txType:'onc',txOncTx:'y',txSteroid:'n',haeType:'hae',haeStp:'n',cvType:'stable',cvSym:'n',atStop:'n'});asmtView()});
 const before=await p.evaluate(()=>JSON.stringify(localStorage)+JSON.stringify(sessionStorage)+location.href);
 const panel=p.locator('#consult-panel');must(await panel.count()===1,'consult panel missing');
 if(!await panel.evaluate(e=>e.open))await panel.locator('summary').first().click();
 await p.click('[data-cfax]');
 const r=await p.evaluate(()=>{const d=document.createElement('div');d.innerHTML=window.__pr[0]||'';return{cls:window.__cls,pages:[...d.querySelectorAll('.cfx')].map(x=>x.textContent.replace(/\s+/g,' ')),boxes:[...d.querySelectorAll('.cfx')].map(x=>(x.textContent.match(/☐/g)||[]).length)}});
 must(/rd-printing/.test(r.cls),'print mode');must(r.pages.length===2,'expected oncology and allergy pages, got '+r.pages.length);
 r.pages.forEach((t,i)=>{must(/Test Oral Surgery/.test(t)&&/\(302\) 555-0199/.test(t),'practice heading: '+t.slice(0,200));must(/Patient/.test(t)&&/Date of birth/i.test(t)&&/Signature/i.test(t)&&/fax back/i.test(t),'blanks: '+t);must(/1–3 simple extractions/.test(t)&&/local/i.test(t),'plan: '+t);must(!/\b61\b|\b82\b/.test(t),'age or weight on the fax');must(r.boxes[i]>=2,'tick boxes')});
 const onc=r.pages.find(t=>/Oncology/.test(t));must(onc&&/neutrophils/i.test(onc)&&/platelets/i.test(onc)&&/Zometa/.test(onc)&&/Xgeva/.test(onc)&&/Avastin/.test(onc),'oncology questions: '+onc);
 same(await p.evaluate(()=>JSON.stringify(localStorage)+JSON.stringify(sessionStorage)+location.href),before,'storage or address changed');
 await p.click('#consult-panel [data-cadd="cardiac"]');must(await p.evaluate(()=>consultModel().pages.length)===3,'“Ask anyway” must add the cardiology page');
 must(await p.evaluate(()=>{newPatient();S.asmt=['cardiac'];Object.assign(S.pf,{proc:'low',anes:'la',cvType:'stable',cvSym:'n',atStop:'n'});return consultModel().pages.length})===0,'New patient must clear “Ask anyway”');
 same(p.errs,[],'page errors');
});

test('8. On the phone: office fax number saves in Your practice and survives a name change; panel buttons are at least 44 px with no sideways scroll; missing answers can be given in the panel; the earlier consultation draft still works',async()=>{
 const p=await app();
 await p.evaluate(()=>{prSave({n:'A',logo:'',fax:'302-555-0199'});prSave({...prData(),n:'B'})});
 same(await p.evaluate(()=>[prData().n,prData().fax]),['B','3025550199'],'fax number');
 same(await p.evaluate(()=>{prSave({...prData(),fax:'12'});return prData().fax}),'','a partial number is not kept');
 must(await p.evaluate(()=>/id="pr-fax"/.test(prHTML())),'fax field in Your practice');
 await p.evaluate(()=>{newPatient();S.asmt=['doac'];Object.assign(S.pf,{proc:'low',anes:'la',urg:'el',doacAg:'api',ap:'n'});asmtView();document.getElementById('consult-panel').open=true});
 must(/Answer needed/.test(await p.locator('#consult-panel').innerText()),'answer needed label');
 await p.click('#consult-panel [data-pf="atStop"][data-pv="n"]');
 must(await p.evaluate(()=>consultModel().items[0].v)==='no','answer in the panel must update the result');
 const u=await p.evaluate(()=>{const e=document.getElementById('consult-panel');return{open:e.open,small:[...e.querySelectorAll('button')].filter(b=>b.offsetParent&&b.getBoundingClientRect().height<44).map(b=>b.textContent),wide:document.documentElement.scrollWidth>innerWidth,txt:e.innerText}});
 must(u.open,'panel must stay open after an answer');same(u.small,[],'small buttons');must(!u.wide,'sideways scroll');must(/No letter/.test(u.txt),'No letter label');
 must(await p.evaluate(()=>/Decision requested:/.test(consultText(asmtModel()))&&!!document.querySelector('[data-consult-copy]')),'earlier draft');
 same(p.errs,[],'page errors');
});

(async()=>{
 const srv=http.createServer((q,r)=>{if(down)return q.socket.destroy();let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;
 browser=await chromium.launch(process.env.COMPASS_CHROMIUM_EXECUTABLE?{executablePath:process.env.COMPASS_CHROMIUM_EXECUTABLE}:{});let bad=0;
 for(const [n,fn] of tests){try{await fn();console.log('  ✓ '+n)}catch(e){bad++;console.log('  ✗ '+n+'\n      '+String(e.message).split('\n')[0])}}
 console.log(`\nAcceptance (consult): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==8?1:0);
})();
