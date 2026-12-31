/* OMS Compass acceptance checks: short chart note and safer typed cases (v3.90.0).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-fast-note.cjs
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
/* Contract: #qnote shows the short note, [data-qcopy] copies it, #qbox is the no-clipboard fallback. */
const shortNote=async p=>{await p.evaluate(()=>{window.__c=null});await p.click('[data-qcopy]');await p.waitForFunction(()=>window.__c!==null);return p.evaluate(()=>window.__c)};

test('1. A typed case keeps the stent and never ticks a look-alike',async()=>{
 const p=await app();
 await type(p,'64M stent 4 months ago on plavix and aspirin, 5 extractions, local');
 same(await ticked(p),['antiplatelet','cardiac'],'stent case');
 await p.click('[data-caseadd]');
 same(await p.evaluate(()=>[S.pf.cvType,S.pf.cvWin,S.pf.proc,[...S.asmt].sort()]),['recent','m3p','high',['antiplatelet','cardiac']],'recorded');
 await type(p,'68F fosamax, codeine allergy, 2 extractions local only');
 same(await ticked(p),['antires'],'fosamax and codeine case');
 must(/codeine/i.test(await p.innerText('.casecard')),'codeine is not shown');
 await done(p)});

test('2. Any misspelled drug or condition is offered unticked, marked as a spelling guess, with the typed word shown (500 random cases)',async()=>{
 const p=await app();
 const r=await p.evaluate(()=>{let s=20261230;const rnd=n=>{s=(s*1103515245+12345)&0x7fffffff;return s%n},bad=[];let guesses=0;
  const syn=FIND.flatMap(f=>f.syn).map(x=>x.toLowerCase()).filter(x=>/^[a-z]{6,}$/.test(x)),all=new Set(FIND.flatMap(f=>f.syn).flatMap(x=>norm(x).split(' ')));
  for(let i=0;i<500;i++){const w=syn[rnd(syn.length)],at=1+rnd(w.length-2),c='abcdefghijklmnopqrstuvwxyz'[rnd(26)];
   const typo=[w.slice(0,at)+c+w.slice(at+1),w.slice(0,at)+w.slice(at+1),w.slice(0,at)+w[at+1]+w[at]+w.slice(at+2)][rnd(3)];
   if(all.has(typo)||typo===w)continue;newPatient();const q=`64M ${typo}, 2 simple extractions`,c2=caseParse(q);if(!c2)continue;
   c2.items.filter(x=>x.kind==='f').forEach(x=>{guesses++;if(x.def)bad.push(typo+' ticked '+x.id);if(!/spelling guess/i.test(x.note))bad.push(typo+' not marked');if(!c2.unrec.some(u=>u.includes(typo)))bad.push(typo+' not shown')})}
  /* Correct spellings are still found and ticked. */
  let ok=0;syn.forEach(w=>{newPatient();const c=caseParse(`64M ${w}, 2 simple extractions`);if(c&&c.items.some(x=>x.kind==='f'&&x.def))ok++;else bad.push('missed '+w)});
  return{bad:bad.slice(0,10),n:bad.length,guesses,ok}});
 same(r.bad,[],r.n+' problems');must(r.guesses>100&&r.ok>100,'too few cases: '+JSON.stringify(r));await done(p)});

test('3. The Pre-op result never reads as clear after a Yes: every complete route is checked',async()=>{
 const p=await app();
 const r=await p.evaluate(()=>{const m=M('preop'),bad=[];let hit=0,clear=0;
  (function go(id,ans){const n=m.nodes[id];
   if(n.note)return go(n.next,ans);
   if(n.out){newPatient();open('preop');S.ans.preop=ans;refresh();const w=walk(m),g=gateModel(),el=document.querySelector('.plan'),t=el.innerText;
    if(w.out.tone==='urgent'||w.out===m.nodes.oAir)return;
    if(g.hits.length){hit++;if(!el.classList.contains('action'))bad.push('not amber');if(!/Proceed only with these addressed/.test(el.querySelector('.pt').innerText))bad.push('headline '+el.querySelector('.pt').innerText);
     g.hits.forEach(h=>{if(!t.includes(h[1]))bad.push('missing '+h[1])});if(!el.querySelector('[data-goasmt]'))bad.push('no Assessment button')}
    else{clear++;if(!/exclusion found by this screen/.test(el.querySelector('.pt').innerText))bad.push('clear wording')}return}
   go(n.yes,{...ans,[id]:true});go(n.no,{...ans,[id]:false})})(m.start,{});
  return{bad:[...new Set(bad)],hit,clear}});
 same(r.bad,[],'problems');must(r.hit>=30&&r.clear===2,'routes '+JSON.stringify(r));await done(p)});

test('4. With sedation or general anesthesia planned, the plan stays provisional until the pre-op screen has been run',async()=>{
 const p=await app();
 const r=await p.evaluate(()=>{const run=(anes,screen)=>{newPatient();S.asmt=['pulm'];Object.assign(S.pf,{proc:'high',anes,urg:'el',age:'50',puStatus:'osa',puSteroid:'n'});if(screen)S.ans.preop={a:false,b:false,c:false,d:false,d2:false,org:true,e:true,sedFit:false,f:false,g:false};
   const m=asmtModel();return[m.prov,openItems(m.A,m.miss).dec.some(i=>/pre-op screen/i.test(itemLab(i)))]};
  return{sed:run('sed'),ga:run('ga'),la:run('la'),screened:run('sed',1)}});
 same(r,{sed:[true,true],ga:[true,true],la:[false,false],screened:[false,false]},'provisional / open item');await done(p)});

test('5. Stent or event 3–12 months ago with simple local surgery: “will any blood thinner be stopped?” is listed as plan-changing until answered',async()=>{
 const p=await app();
 const r=await p.evaluate(()=>{const run=x=>{newPatient();S.asmt=['cardiac','antiplatelet'];Object.assign(S.pf,{proc:'low',anes:'la',urg:'el',age:'64',cvType:'recent',cvWin:'m3p',cvSym:'n',cvHf:'n',apReg:'dual',stent:'y'},x);const m=asmtModel();return[m.od,openItems(m.A,m.miss).dec.some(i=>i.k==='atStop')]};
  return{blank:run({}),unk:run({atStop:'u'}),no:run({atStop:'n'}),yes:run({atStop:'y'})}});
 same(r,{blank:['defer',true],unk:['defer',true],no:['modify',false],yes:['defer',false]},'disposition / listed');await done(p)});

const CASES=[
 [['cardiac','doac'],{proc:'low',anes:'la',urg:'el',age:'71',cvType:'stable',cvSym:'n',cvHf:'n',atStop:'n',doacAg:'api',ap:'n'}],
 [['cardiac','antiplatelet'],{proc:'high',anes:'la',urg:'el',age:'64',cvType:'recent',cvWin:'m3p',cvSym:'n',cvHf:'n',atStop:'n',apReg:'dual',stent:'y'}],
 [['renal'],{proc:'low',anes:'la',urg:'el',age:'60',dial:'hd'}],
 [['antires'],{proc:'low',anes:'la',urg:'el',age:'74',arInd:'osteo',exposed:'n',arSteroid:'n'}],
 [['steroid'],{proc:'low',anes:'la',urg:'el',age:'55',stAI:'n',stRisk:'y',stRec:'n',stUnwell:'n'}]];
test('6. Assessment opens with the decision, then a short chart note with its own Copy button: 175 words or fewer for one- and two-problem patients, full note still there',async()=>{
 const p=await app();
 for(const [ids,pf] of CASES){await p.evaluate(([ids,pf])=>{newPatient();S.asmt=ids;Object.assign(S.pf,pf);S.wt=80;asmtView()},[ids,pf]);
  const v=await p.evaluate(()=>{const y=s=>{const e=document.querySelector(s);return e?e.getBoundingClientRect().top:null};return{od:y('#arest .disp'),q:y('#qnote'),plan:y('.reconciled'),full:y('[data-acopy]'),label:DISP[asmtModel().od][0].toUpperCase(),fits:document.documentElement.scrollWidth<=innerWidth}});
  must(v.od!==null&&v.q!==null&&v.od<v.q&&v.q<v.plan&&v.full>v.plan&&v.fits,ids+' order '+JSON.stringify(v));
  const t=await shortNote(p);same(t,await p.evaluate(()=>document.querySelector('#qnote').textContent),ids+' shown and copied differ');
  must(words(t)<=175,ids+' is '+words(t)+' words');
  const i=t.indexOf(v.label);must(i>0&&i<220,ids+' decision is not at the top: '+t.slice(0,220))}
 await p.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject()}})});await p.click('[data-qcopy]');await p.waitForSelector('#qbox');
 must((await p.inputValue('#qbox')).length>50,'fallback is empty');await done(p)});

test('7. The short note leaves out nothing that matters: 400 random patients',async()=>{
 const p=await app();
 const r=await p.evaluate(()=>{let s=7;const rnd=n=>{s=(s*1103515245+12345)&0x7fffffff;return (s>>8)%n},bad=[];let multi=0,prov=0,cx=0,esc911=0;
  const has2=(t,x,why)=>{const y=asciiT(x.replace(/ \[verify[^\]]*\]/g,' [unverified]'));if(!t.includes(y))bad.push(why+': '+y.slice(0,90))};
  for(let i=0;i<400;i++){newPatient();const n=1+rnd(6);while(S.asmt.length<n){const f=FIND[rnd(FIND.length)].id;if(!S.asmt.includes(f))S.asmt.push(f)}
   if(rnd(5))S.pf.age=String(20+rnd(70));S.wt=rnd(3)?60+rnd(50):undefined;['proc','anes','urg'].forEach(k=>{const o=[...CTXQ[k].opts.map(x=>x[0]),'u',undefined],v=o[rnd(o.length)];if(v)S.pf[k]=v});
   for(let z=0;z<2;z++)S.asmt.forEach(id=>fQs(FX[id]).forEach(q=>{if(q.opts&&S.pf[q.k]===undefined&&rnd(4)){const o=[...q.opts.map(x=>x[0]),'u'];S.pf[q.k]=o[rnd(o.length)]}}));
   if(!rnd(3))S.ans.preop={a:!rnd(6),b:false,c:!!rnd(2),d:!!rnd(2),d2:!!rnd(2),org:!!rnd(2),e:!!rnd(2),sedFit:!rnd(4)};
   const m=asmtModel(),t=quickNote(m),full=asmtText();if(m.A.length>1)multi++;
   has2(t,DISP[m.od][0].toUpperCase(),'disposition');if(m.prov){prov++;if(!/provisional/i.test(t))bad.push('provisional missing')}else if(/provisional/i.test(t))bad.push('wrongly provisional');
   has2(t,m.act,'next action');m.P.forEach(({f,p})=>{has2(t,f.t.split(' (')[0],'finding');has2(t,p.act,'action');
    p.steps.filter(x=>/\bnever\b|\bdo not\b|\bavoid\b/i.test(x)).forEach(x=>has2(t,x,'do-not step'));
    p.esc.filter(x=>/911|SOS|\bED\b/.test(x)).forEach(x=>{esc911++;has2(t,x,'emergency line')})});
   m.conf.forEach(c=>{cx++;has2(t,c.t,'conflict')});gateModel().hits.forEach(h=>has2(t,h[1],'screen hit'));
   const o=openItems(m.A,m.miss.filter(x=>!/^Resolve conflict/.test(x)));[...o.dec,...o.fin].forEach(it=>has2(t,itemLab(it),'open item'));
   if(/[^\x0a\x20-\x7e]/.test(t))bad.push('non-ASCII');if(t.split(/\s+/).length>=full.split(/\s+/).length)bad.push('longer than the full note')}
  /* Copied text never loses a character silently. */
  const lost=new Set();JSON.stringify([FIND.map(f=>[f.t,f.what,f.qs,f.plan.toString()]),RULES.map(String)]).replace(/[^\x00-\x7e]/g,c=>{if(!asciiT(c))lost.add(c)});
  return{bad:[...new Set(bad)].slice(0,8),n:bad.length,multi,prov,cx,esc911,lost:[...lost],beta:asciiT('usual β-blockers, 1.73 m²')}});
 same(r.bad,[],r.n+' problems');same(r.lost,[],'lost characters');same(r.beta,'usual beta-blockers, 1.73 m^2','beta and squared');must(r.multi>200&&r.prov>50&&r.cx>100&&r.esc911>200,'weak sample '+JSON.stringify(r));await done(p)});

test('8. The short note names the drugs matched from the app’s own list, never typed or scanned text, and New patient clears them',async()=>{
 const p=await app();
 await type(p,'64M Zebulon Quackenbush stent 4 months ago on plavix and aspirin, 5 extractions, local');await p.click('[data-caseadd]');await p.waitForSelector('#qnote');
 let t=await shortNote(p);must(/plavix/i.test(t)&&/aspirin/i.test(t),'drug names missing: '+t);must(!/zebulon|quackenbush/i.test(t),'typed text leaked');
 await p.evaluate(()=>{newPatient();const s=PREOP_SCAN.parse('Zebulon Quackenbush, 71 y/o male\nMedications:\napixaban (ELIQUIS) 5 mg tablet 2 times daily\nPlan: extraction of #19 under local anesthesia');PREOP_SCAN.apply(s);asmtView()});
 t=await shortNote(p);must(/apixaban/i.test(t)&&!/zebulon|quackenbush|5 mg/i.test(t),'scanned note: '+t);
 const all=await p.evaluate(()=>{const l=new Set(FIND.flatMap(f=>f.syn).map(norm));return Object.values(S.fnames).flat().filter(x=>!l.has(norm(x)))});same(all,[],'names outside the app list');
 same(await p.evaluate(()=>/apixaban|eliquis/i.test(JSON.stringify([{...localStorage},{...sessionStorage},location.href]))),false,'stored');
 await p.evaluate(()=>{S.asmt=[];refresh();S.asmt=['doac'];asmtView()});must(!/apixaban/i.test(await shortNote(p)),'name survives removing the finding');
 await p.evaluate(()=>{newPatient();S.asmt=['doac'];asmtView()});must(!/apixaban/i.test(await shortNote(p)),'name survives New patient');await done(p)});

(async()=>{
 const srv=http.createServer((q,r)=>{let f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith(path.sep))f+='index.html';fs.readFile(f,(e,b)=>{r.writeHead(e?404:200,{'content-type':T[path.extname(f).slice(1)]||'application/octet-stream'});r.end(e?'':b)})});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;browser=await chromium.launch();let fail=0;
 for(const [n,f] of tests){try{await f();console.log('PASS',n)}catch(e){fail++;console.log('FAIL',n,'\n   ',e.message.slice(0,900))}}
 await browser.close();srv.close();console.log(`${tests.length-fail}/${tests.length} passed`);process.exit(fail?1:0);
})();
