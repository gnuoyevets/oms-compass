/* OMS Compass acceptance checks: Batch 20 — primary-source audit of 14 medical, post-op, trauma, and LA-complication modules + FIND.cardiac DES deferral update (v3.78.0).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-batch20-modules.cjs
   Serves the repository on a local http server; every outside request is blocked. */
const path=require('path'),fs=require('fs'),http=require('http');const {chromium,devices}=require('playwright');
const ROOT=path.resolve(__dirname,'..'),T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',webmanifest:'application/manifest+json',shortcut:'application/octet-stream'};
const must=(c,m)=>{if(!c)throw new Error(m)};
const same=(a,b,m)=>must(JSON.stringify(a)===JSON.stringify(b),m+': got '+JSON.stringify(a)+', expected '+JSON.stringify(b));
const tests=[];const test=(name,fn)=>tests.push([name,fn]);
let browser,BASE;

const B20=['dm','htn','renal','liver','preg','steroid','pain','calltri','ao','bleed','nerve','trauma','dentotrauma','lacx'];

async function app(o={}){
 const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1,serviceWorkers:'block',colorScheme:o.dark?'dark':'light'});
 const p=await c.newPage();p.setDefaultTimeout(5000);p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
 await p.route(/^https?:\/\//,r=>{const u=new URL(r.request().url());return u.hostname!=='127.0.0.1'?r.abort():r.continue()});
 await p.goto(BASE+'manifest.webmanifest');
 await p.evaluate(o=>{
  localStorage.setItem('omsCompassAck','1');
  localStorage.setItem('oms_compass_practice_mode',o.mode||'colleague');
  if(o.hc)localStorage.setItem('omsCompassContrast','high');
 },{mode:o.mode,hc:o.hc});
 await p.goto(BASE+(o.hash||''));
 await p.waitForSelector('#in-q');
 return p;
}

test('1. Clinical safety & guideline updates on FIND.cardiac and Batch 20 modules',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const errs=[];
  const strip=s=>String(s||'').replace(/<[^>]+>/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();

  // FIND.cardiac: cvDes removed; cvWin missing/'u' -> investigate+prov; m3p el/omitted/u -> defer+prov (no unstable); m3p urg -> modify (no unstable); past -> modify (no unstable); d30/m13 preserved
  if(FX.cardiac.qs.some(q=>q.k==='cvDes'))errs.push('FIND.cardiac.qs still contains cvDes');
  for(const win of [undefined,'u']){
   newPatient();Object.assign(S.pf,{cvType:'recent',cvSym:'n',cvHf:'n',urg:'el'});
   if(win!==undefined)S.pf.cvWin=win;
   const r=fPlan(FX.cardiac);
   if(r.d!=='investigate'||r.prov!==true)errs.push(`cardiac cvWin=${win}: expected investigate+prov, got ${r.d}/${r.prov}`);
  }
  for(const urg of ['el',undefined,'u']){
   newPatient();Object.assign(S.pf,{cvType:'recent',cvWin:'m3p',cvSym:'n',cvHf:'n'});
   if(urg!==undefined)S.pf.urg=urg;
   const r=fPlan(FX.cardiac);
   if(r.d!=='defer'||r.prov!==true||r.tags.includes('unstable'))errs.push(`cardiac m3p urg=${urg}: expected defer+prov without unstable, got ${r.d}/${r.prov}/${JSON.stringify(r.tags)}`);
   if(!r.miss.includes('DES indication and exact date (≥6 mo CCD / ≥12 mo ACS)'))errs.push(`cardiac m3p urg=${urg}: bad miss ${JSON.stringify(r.miss)}`);
   if(!/Defer elective surgery until full 2024 AHA\/ACC window has elapsed \(DES ≥6 mo CCD \/ ≥12 mo ACS\)/.test(r.act))errs.push(`cardiac m3p urg=${urg}: bad act ${r.act}`);
   if(!r.steps.includes('Once past the full window, select “Past full window” and confirm antithrombotic plan with cardiology.'))errs.push(`cardiac m3p urg=${urg}: missing Past full window guidance`);
  }
  newPatient();Object.assign(S.pf,{cvType:'recent',cvWin:'m3p',cvSym:'n',cvHf:'n',urg:'urg'});
  const cUrg=fPlan(FX.cardiac);
  if(cUrg.d!=='modify'||cUrg.tags.includes('unstable')||!/Time-sensitive\/urgent case past 3-month window/.test(cUrg.act))errs.push('cardiac m3p urg=urg failed: '+JSON.stringify(cUrg));
  newPatient();Object.assign(S.pf,{cvType:'recent',cvWin:'past',cvSym:'n',cvHf:'n',urg:'el'});
  const cPast=fPlan(FX.cardiac);
  if(cPast.d!=='modify'||cPast.tags.includes('unstable')||!/Past full 2024 AHA\/ACC deferral window/.test(cPast.act))errs.push('cardiac past failed: '+JSON.stringify(cPast));
  for(const win of ['d30','m13']){
   newPatient();Object.assign(S.pf,{cvType:'recent',cvWin:win,cvSym:'n',cvHf:'n',urg:'el'});
   const re=fPlan(FX.cardiac);
   if(re.d!=='defer'||!re.tags.includes('unstable'))errs.push(`cardiac ${win} el failed: ${JSON.stringify(re)}`);
   newPatient();Object.assign(S.pf,{cvType:'recent',cvWin:win,cvSym:'n',cvHf:'n',urg:'urg'});
   const ru=fPlan(FX.cardiac);
   if(ru.d!=='refer'||!ru.tags.includes('unstable'))errs.push(`cardiac ${win} urg failed: ${JSON.stringify(ru)}`);
  }

  // dentotrauma: IADT 2020 Fouad/AAPD oRep (flexible 2 wk, more rigid ~4 wk w/ alveolar/jaw fx, amox/pen first choice, doxy >=12 y only); Bourguignon oAlv (flexible 4 wk); zero oep
  const dt=M('dentotrauma'),dtJson=JSON.stringify(dt),repEx=strip(dt.nodes.oRep.ex),alvOut=strip(dt.nodes.oAlv.out);
  if(!/Passive,\s*flexible splint 2 weeks/i.test(repEx)||!/more rigid splint for ~4 weeks with associated alveolar or jaw fracture/i.test(repEx))errs.push('dentotrauma.oRep splint wording invalid: '+repEx);
  if(!/Amoxicillin or penicillin 7 days \(first choice\)/i.test(repEx)||!/doxycycline is an alternative at ≥12 y only/i.test(repEx)||!/avoid <12 y due to permanent tooth discoloration/i.test(repEx))errs.push('dentotrauma.oRep antibiotic wording invalid: '+repEx);
  if(!/passive,\s*flexible splint for 4 weeks/i.test(alvOut))errs.push('dentotrauma.oAlv splint wording invalid: '+alvOut);
  if(/"oep"/.test(dtJson)||dt.refs.includes('oep'))errs.push('dentotrauma still references oep');

  // nerve: calaNerve + meyer11 on oOne/oObs, suhaym21 + meyer11 on oThree; zero meyer/andersson/secrets
  const nv=M('nerve'),nvJson=JSON.stringify(nv);
  if(nv.nodes.oOne.src!=='calaNerve'||nv.nodes.oOne.src2!=='meyer11'||!/1 month/i.test(nv.nodes.oOne.out)||!/2–3 months/i.test(nv.nodes.oOne.out))errs.push('nerve.oOne update failed: '+JSON.stringify(nv.nodes.oOne));
  if(nv.nodes.oThree.src!=='suhaym21'||nv.nodes.oThree.src2!=='meyer11')errs.push('nerve.oThree citation failed: '+JSON.stringify(nv.nodes.oThree));
  if(nv.nodes.oObs.src!=='calaNerve'||nv.nodes.oObs.src2!=='meyer11')errs.push('nerve.oObs citation failed: '+JSON.stringify(nv.nodes.oObs));
  for(const bad of ['meyer','andersson','secrets'])if(nv.refs.includes(bad)||new RegExp('"'+bad+'"').test(nvJson))errs.push('nerve still references '+bad);

  // dm, htn, liver, renal, lacx, trauma, calltri, bleed targeted updates & citations
  const dm=M('dm');
  if(dm.refs.includes('filippi')||/Filippi|consider antibiotics/i.test(dm.nodes.oOk.ex||''))errs.push('dm still references Filippi/routine antibiotics');
  const htn=M('htn');
  if(!htn.refs.includes('ahaHbp25')||htn.nodes.oEr.src2!=='ahaHbp25')errs.push('htn missing ahaHbp25');
  const liv=M('liver');
  if(!liv.refs.includes('aasldPal')||liv.nodes.oDec.src2!=='aasldPal')errs.push('liver missing aasldPal');
  const ren=M('renal');
  if(!ren.refs.includes('proctor05')||!ren.refs.includes('nkfpain')||ren.refs.includes('andersson')||ren.refs.includes('dialysis'))errs.push('renal refs invalid: '+JSON.stringify(ren.refs));
  if(ren.nodes.nHd.src!=='proctor05'||ren.nodes.oHd.src!=='proctor05'||ren.nodes.oHd.src2!=='nkfpain'||ren.nodes.oCkd.src!=='nkfpain')errs.push('renal node sources invalid');
  const lx=M('lacx');
  if(!lx.refs.includes('asraLast')||lx.nodes.oLast.src!=='asraLast')errs.push('lacx.oLast missing asraLast');
  if(!lx.refs.includes('jenyon20')||!lx.refs.includes('tzermp12')||lx.nodes.oPalsy.src!=='jenyon20'||lx.nodes.oPalsy.src2!=='tzermp12')errs.push('lacx.oPalsy missing jenyon20/tzermp12');
  if(!lx.refs.includes('garisto10')||lx.nodes.oPar.src!=='garisto10'||lx.nodes.oPar.src2!=='kodsi')errs.push('lacx.oPar missing garisto10/kodsi');
  const tr=M('trauma');
  if(tr.nodes.oFace.src!=='atls'||tr.nodes.oFace.src2!=='fxabx')errs.push('trauma.oFace missing atls/fxabx');
  const ct=M('calltri');
  if(ct.nodes.o911.src!=='mcgill'||ct.nodes.o911.src2!=='hsdm'||ct.nodes.oBleedNow.src!=='mcgill'||ct.nodes.oBleedNow.src2)errs.push('calltri citations invalid');
  const bl=M('bleed');
  if(bl.nodes.oOoze.src!=='mcgill'||bl.nodes.oDone.src!=='sdcepFull')errs.push('bleed oOoze/oDone citations invalid');

  return errs;
 });
 same(res,[],'clinical safety & guideline checks');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('2. Sign-off registry (SIGNED >=37/50), .rvline on all 14 modules, and About page counts',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(b20=>{
  const errs=[];
  const allM=Object.values(SIGNED).flat(),uM=[...new Set(allM)];
  if(allM.length!==uM.length)errs.push('duplicate id in SIGNED');
  if(uM.length<37)errs.push(`SIGNED count=${uM.length}, expected >=37`);
  const d26=SIGNED['Dec 26, 2026']||[];
  for(const id of ['preop','sed',...b20]){
   if(!d26.includes(id))errs.push(`SIGNED['Dec 26, 2026'] missing ${id}`);
  }
  for(const id of b20){
   open(id);
   const rv=[...document.querySelectorAll('.rvline')].map(el=>el.textContent.trim());
   if(rv.length!==1||rv[0]!=='Reviewed by S. Young, DDS · Dec 26, 2026')errs.push(`open(${id}) bad rvline: ${rv.join('|')}`);
  }
  view('about');
  const ab=document.getElementById('about-view')?.textContent||'';
  if(!/\d+ of 50 modules, 20 of 20 emergency cards and 36 of 36 clinical finding cards/i.test(ab))errs.push('About page counts mismatch: '+ab);
  if(!/No independent clinician review is recorded/i.test(ab))errs.push('About page missing independent review disclaimer');
  return errs;
 },B20);
 same(res,[],'SIGNED 37/50, .rvline, and About');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('3. Verified primary SRC additions/upgrades, SRC_GL, zero private/secondary refs on the 14 modules, and chk dates',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(b20=>{
  const errs=[];
  const PRIV=/drive\.google\.com|read\.readwise\.io/;
  const BANNED_MOD_KEYS=new Set(['oep','steroid','dialysis']);
  const reqNew={
   iadtPrim:'pubmed.ncbi.nlm.nih.gov/32458553/',
   suhaym21:'pubmed.ncbi.nlm.nih.gov/33168370/',
   meyer11:'pubmed.ncbi.nlm.nih.gov/21277501/',
   septHem25:'pubmed.ncbi.nlm.nih.gov/39434415/',
   garisto10:'pubmed.ncbi.nlm.nih.gov/20592403/',
   jenyon20:'pubmed.ncbi.nlm.nih.gov/32900723/',
   tzermp12:'pubmed.ncbi.nlm.nih.gov/22428971/'
  };
  const reqUpd={
   ada24:'pubmed.ncbi.nlm.nih.gov/38325969/',
   aotx:'pubmed.ncbi.nlm.nih.gov/36156769/',
   aoprev:'pubmed.ncbi.nlm.nih.gov/23235637/',
   canth:'pubmed.ncbi.nlm.nih.gov/32491408/',
   fxabx:'pubmed.ncbi.nlm.nih.gov/37309842/',
   iadtfx:'pubmed.ncbi.nlm.nih.gov/32475015/',
   needle:'pubmed.ncbi.nlm.nih.gov/24471054/',
   aapdav:'r_traumaflowsheet25.pdf'
  };
  for(const [k,sub] of Object.entries({...reqNew,...reqUpd})){
   const s=SRC[k];
   if(!s){errs.push('missing SRC.'+k);continue}
   if(!/^https:\/\//.test(s.u||'')||!s.u.includes(sub))errs.push(`SRC.${k} bad url: ${s.u}`);
   if(s.chk!=='2026-12-26')errs.push(`SRC.${k} chk=${s.chk}, expected 2026-12-26`);
  }
  if(!/32460393/.test(SRC.aapdav?.v||''))errs.push('SRC.aapdav missing PMID 32460393');
  if(!/50\(6\):820–829/.test(SRC.suhaym21?.v||'')||!/2-, 3-, and 6-month/.test(SRC.suhaym21?.v||''))errs.push('SRC.suhaym21 metadata mismatch: '+SRC.suhaym21?.v);
  if(!/Jackson, Jia & Edafe/.test(SRC.septHem25?.n||'')||!/139\(3\):153–159/.test(SRC.septHem25?.v||''))errs.push('SRC.septHem25 metadata mismatch');
  if(!SRC_GL.includes('iadtPrim'))errs.push('SRC_GL missing iadtPrim');

  const cited=new Set();
  for(const id of b20){
   const m=M(id);
   for(const k of m.refs||[])cited.add(k);
   for(const n of Object.values(m.nodes||{})){
    for(const f of ['src','src2'])if(n[f])cited.add(n[f]);
   }
   for(const k of [...(m.refs||[]),...Object.values(m.nodes||{}).flatMap(n=>[n.src,n.src2].filter(Boolean))]){
    const s=SRC[k];
    if(!s){errs.push(`${id} cites missing SRC.${k}`);continue}
    if(PRIV.test(s.u||''))errs.push(`${id} cites private source ${k}`);
    if(BANNED_MOD_KEYS.has(k))errs.push(`${id} cites banned secondary source ${k}`);
   }
  }
  for(const k of cited){
   const s=SRC[k];if(!s)continue;
   if(!/^\d{4}-\d{2}-\d{2}$/.test(s.chk||''))errs.push(`cited SRC.${k} missing chk date`);
   if(!/^https:\/\//.test(s.u||'')||!srcLink(k).includes(s.u))errs.push(`Colleague srcLink(${k}) failed for ${s.u}`);
  }
  return errs;
 },B20);
 same(res,[],'verified primary SRC additions/upgrades & clean Batch 20 refs');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('4. Preserved safety invariants across calltri, pain, bleed, trauma, dentotrauma, and lacx',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const errs=[];
  const strip=s=>String(s||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
  const run=(id,ans)=>{newPatient();S.ans[id]=ans;return walk(M(id))};

  // calltri
  const ct911=run('calltri',{a:true});
  if(!/911/.test(ct911.out?.out||''))errs.push('calltri a:true lost 911');
  const ctB=run('calltri',{a:false,b:true,b2:true});
  if(!/Come in now/i.test(ctB.out?.out||'')||ctB.out?.go!=='bleed')errs.push('calltri heavy bleed failed: '+JSON.stringify(ctB.out));
  newPatient();S.ans.calltri={};const cm=M('calltri');let w=walk(cm),n=0;while(w.cur&&n<20){S.ans.calltri[w.cur.id]=false;w=walk(cm);n++}
  if(!/Expected healing/i.test(w.out?.out||''))errs.push('calltri all-no lost Expected healing');

  // pain
  const pc=M('pain').caveat,pa=M('pain').nodes.oApap.ex||'';
  for(const rx of [/2400 mg/,/1100 mg/,/4000 mg/])if(!rx.test(pc))errs.push('pain caveat missing '+rx);
  if(!/2 g\/day/.test(pa))errs.push('pain oApap missing 2 g/day cirrhosis cap');

  // bleed
  const bl=M('bleed');
  if(bl.nodes.oEr.route!==1)errs.push('bleed.oEr route!=1');
  if(!/tranexamic acid 5% 10 mL, hold 2 min, QID for 2–5 days/i.test(bl.nodes.nLocal.x||''))errs.push('bleed.nLocal TXA line changed');

  // trauma
  const tr=M('trauma');
  if(!/xABCDE/.test(strip(tr.red)))errs.push('trauma missing xABCDE');
  if(!/IOP >40/.test(tr.nodes.b.h.join(' '))||!/2 h/.test(tr.nodes.oCanth.ex||''))errs.push('trauma orbital compartment rule changed');
  if(!/Incise and drain now/i.test(tr.nodes.nSept.x||''))errs.push('trauma septal hematoma drainage changed');
  if(tr.nodes.oMand.route!==1)errs.push('trauma.oMand route!=1');

  // dentotrauma
  const dt=M('dentotrauma');
  if(dt.nodes.oFace.route!==1)errs.push('dentotrauma.oFace route!=1');
  if(!/Do not replant an avulsed primary tooth/i.test(dt.nodes.oPrim.out||''))errs.push('dentotrauma.oPrim warning changed');

  // lacx
  const lxEx=M('lacx').nodes.oMet.ex||'';
  for(const rx of [/1 mg\/kg/,/G6PD/,/serotonin syndrome/i])if(!rx.test(lxEx))errs.push('lacx.oMet missing '+rx);

  return errs;
 });
 same(res,[],'preserved safety invariants');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('5. General case (60 seeded random walks across all 14 Batch 20 modules) keeps safety invariants, review lines, zero private links, and zero storage leaks',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(b20=>{
  let seed=2026122620;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const PRIV=/drive\.google\.com|read\.readwise\.io/;
  const errs=[];
  const baseKeys=Object.keys(localStorage).sort();

  for(let i=0;i<60;i++){
   newPatient();
   const id=b20[i%b20.length],m=M(id);
   let w=walk(m),guard=0,stoppedOnU=false;
   S.ans[id]={};
   while(w.cur&&guard<20){
    const roll=rnd();
    if(roll<0.2){
     S.ans[id][w.cur.id]='u';
     const curId=w.cur.id;
     const wu=walk(m);
     if(wu.out){errs.push(`case ${i} (${id}.${curId}='u'): Unknown resolved to outcome ${wu.out.out}`);break}
     if(!wu.unk||wu.unk.id!==curId){errs.push(`case ${i} (${id}.${curId}='u'): Unknown bypassed node`);break}
     stoppedOnU=true;break;
    }
    S.ans[id][w.cur.id]=roll<0.6;
    w=walk(m);guard++;
   }
   open(id);
   const appEl=document.getElementById('app');
   const html=appEl?.innerHTML||'';
   if(/\b(?:NaN|Infinity|undefined)\b/.test(html))errs.push(`case ${i} (${id}): NaN/Infinity/undefined rendered`);
   const rv=[...document.querySelectorAll('.rvline')].map(el=>el.textContent.trim());
   if(rv.length!==1||rv[0]!=='Reviewed by S. Young, DDS · Dec 26, 2026')errs.push(`case ${i} (${id}): bad .rvline ${rv.join('|')}`);
   if([...appEl.querySelectorAll('a[href]')].some(a=>PRIV.test(a.getAttribute('href')||'')))errs.push(`case ${i} (${id}): private href leaked`);
   if(stoppedOnU){
    const pl=document.querySelector('.plan');
    if(!pl||!/Plan pending/i.test(pl.textContent)||!/Can’t finalize/i.test(pl.textContent))errs.push(`case ${i} (${id}): Unknown did not render Plan pending box`);
   }
   if(location.search||(location.hash&&location.hash!=='#'+id))errs.push(`case ${i} (${id}): URL leak ${location.search+location.hash}`);
   const extraKeys=Object.keys(localStorage).filter(k=>!baseKeys.includes(k));
   if(extraKeys.some(k=>k!=='oms_compass_recents'))errs.push(`case ${i} (${id}): unexpected localStorage key ${extraKeys}`);
   if(localStorage.getItem('oms_compass_recents')){
    try{const arr=JSON.parse(localStorage.getItem('oms_compass_recents'));if(!Array.isArray(arr)||arr.some(x=>!b20.includes(x)))errs.push(`case ${i} (${id}): bad recents ${arr}`)}catch(e){errs.push(`case ${i} (${id}): corrupt recents`)}
   }
   if(sessionStorage.length)errs.push(`case ${i} (${id}): sessionStorage non-empty`);
   if(errs.length)break;
  }
  return errs;
 },B20);
 same(res,[],'60 seeded random walks across 14 Batch 20 modules');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('6. Mobile 320/390 px, 4-theme contrast/overflow, and >=44 px targets across Batch 20 modules, FIND.cardiac, and About',async()=>{
 for(const o of [{},{dark:true},{hc:true},{hc:true,dark:true}]){
  const p=await app({...o,mode:'colleague'}),k=JSON.stringify(o),minCR=o.hc?7:4.5;
  const screens=[
   ['pain',()=>{newPatient();open('pain')}],
   ['calltri',()=>{newPatient();open('calltri')}],
   ['nerve',()=>{newPatient();S.ans.nerve={implantEarly:false,a:false,b:true};open('nerve')}],
   ['trauma',()=>{newPatient();S.ans.trauma={a:false,b:false,c:true};open('trauma')}],
   ['dentotrauma',()=>{newPatient();S.ans.dentotrauma={a:false,b:false,c:true,d:false,e:true};open('dentotrauma')}],
   ['lacx',()=>{newPatient();S.ans.lacx={a:false,b:true};open('lacx')}],
   ['find:cardiac',()=>{newPatient();Object.assign(S.pf,{cvType:'recent',cvWin:'m3p',cvSym:'n',cvHf:'n',urg:'el'});openFind('cardiac');document.getElementById('fwhy').open=true}],
   ['about',()=>{view('about')}]
  ];
  for(const [label,fn] of screens){
   await p.evaluate(fn);
   for(const vw of [320,390]){
    await p.setViewportSize({width:vw,height:740});
    const bad=await p.evaluate(([vw,minCR])=>{
     const cv=document.createElement('canvas').getContext('2d');
     const rgb=c=>{cv.fillStyle='#000';cv.fillStyle=c;cv.fillRect(0,0,1,1);return[...cv.getImageData(0,0,1,1).data].slice(0,3)};
     const lum=c=>{const[a,b,d]=rgb(c).map(v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*a+.7152*b+.0722*d};
     const cr=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
     const bgOf=n=>{for(;n;n=n.parentElement){const b=getComputedStyle(n).backgroundColor;if(b&&!/^rgba\(.*, 0\)$|transparent/.test(b))return b}return'#fff'};
     const errs=[];
     if(document.documentElement.scrollWidth>vw)errs.push('page scrolls sideways');
     for(const n of document.querySelectorAll('#app *')){
      if(!n.getClientRects().length)continue;
      if(n.scrollWidth>n.clientWidth+1&&n.clientWidth&&getComputedStyle(n).display!=='inline'&&!/(auto|scroll)/.test(getComputedStyle(n).overflowX)&&getComputedStyle(n).textOverflow!=='ellipsis')errs.push('overflow '+n.tagName+'.'+n.className);
     }
     for(const el of document.querySelectorAll('#app button,#fwhy summary')){
      if(!el.getClientRects().length||el.closest('.fx-sheet:not(.open)'))continue;
      const rc=el.getBoundingClientRect();
      if(rc.height<44||rc.width<44)errs.push(`target ${Math.round(rc.width)}x${Math.round(rc.height)} ${el.textContent.trim().slice(0,20)}`);
     }
     for(const n of document.querySelectorAll('#app h2,#app h3,#app h4,#app p,#app label,#app button,#app li,#app b,#app summary')){
      if(!n.getClientRects().length||n.closest('.fx-sheet:not(.open)'))continue;
      if(![...n.childNodes].some(c=>c.nodeType===3&&c.textContent.trim()))continue;
      const q=cr(getComputedStyle(n).color,bgOf(n));
      if(q<minCR)errs.push(`contrast ${q.toFixed(2)}<${minCR} ${n.tagName} "${n.textContent.trim().slice(0,20)}"`);
     }
     return errs;
    },[vw,minCR]);
    must(!bad.length,`${k} ${label} ${vw}px: ${[...new Set(bad)].slice(0,5).join('; ')}`);
   }
  }
  must(!p.errs.length,p.errs[0]);
  await p.context().close();
 }
});

test('7. Release versions stay synced across release files with Batch 20 heading and preserved Batch 19 entry',async()=>{
 const idx=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
 const sw=fs.readFileSync(path.join(ROOT,'sw.js'),'utf8');
 const ho=fs.readFileSync(path.join(ROOT,'handouts','index.html'),'utf8');
 const cl=fs.readFileSync(path.join(ROOT,'CHANGELOG.md'),'utf8');
 const ver=(idx.match(/const VER='([^']+)'/)||[])[1];
 const ch0=(idx.match(/const CHANGES=\[\s*\{v:'([^']+)'/)||[])[1];
 const swV=(sw.match(/const VERSION\s*=\s*'([^']+)'/)||[])[1];
 const hoV=(ho.match(/const CONTENT_VERSION='([^']+)'/)||[])[1];
 const clH=(cl.match(/^## v([^\n]+)/m)||[])[1]||'';
 const cl378=(cl.match(/^## v(3\.78\.0[^\n]+)/m)||[])[1]||'';
 const cl377=(cl.match(/^## v(3\.77\.0[^\n]+)/m)||[])[1]||'';
 must(ver&&ch0===ver,'CHANGES[0].v mismatch: '+ch0+' vs '+ver);
 must(swV&&swV.endsWith('-v'+ver),'sw.js VERSION mismatch: '+swV+' vs '+ver);
 must(hoV===ver,'handouts/index.html CONTENT_VERSION mismatch: '+hoV+' vs '+ver);
 must(clH.startsWith(ver),'CHANGELOG top heading mismatch: '+clH+' vs '+ver);
 must(cl378&&/Batch 20/i.test(cl378),'CHANGELOG 3.78.0 Batch 20 heading missing: '+cl378);
 must(cl377&&/Batch 19/i.test(cl377),'CHANGELOG 3.77.0 Batch 19 heading missing: '+cl377);
});

(async()=>{
 const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;
 const exe=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||process.env.COMPASS_CHROMIUM_EXECUTABLE;
 browser=await chromium.launch(exe?{executablePath:exe}:{});let bad=0;
 for(const [n,fn] of tests){try{await fn();console.log('  ✓ '+n)}catch(e){bad++;console.log('  ✗ '+n+'\n      '+String(e.message).split('\n')[0])}}
 console.log(`\nAcceptance (batch20-modules): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==7?1:0);
})();
