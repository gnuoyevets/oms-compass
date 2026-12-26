/* OMS Compass acceptance checks: Batch 19 — primary-source audit of v3.75.0, preop/sed, and all 36 FIND cards (v3.77.0).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-batch19-preop-find.cjs
   Serves the repository on a local http server; every outside request is blocked. */
const path=require('path'),fs=require('fs'),http=require('http');const {chromium,devices}=require('playwright');
const ROOT=path.resolve(__dirname,'..'),T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',webmanifest:'application/manifest+json',shortcut:'application/octet-stream'};
const must=(c,m)=>{if(!c)throw new Error(m)};
const same=(a,b,m)=>must(JSON.stringify(a)===JSON.stringify(b),m+': got '+JSON.stringify(a)+', expected '+JSON.stringify(b));
const tests=[];const test=(name,fn)=>tests.push([name,fn]);
let browser,BASE;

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

test('1. Clinical safety & guideline fixes on preop, sed, doac, cardiac, and sglt2',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const errs=[];
  const strip=s=>String(s||'').replace(/<[^>]+>/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();

  // preop.nBleed & Colleague FIND.doac: CHEST 2022 dabigatran CrCl <50 mL/min: 2 d low/mod, 4 d high
  const preop=M('preop');
  const nb=strip(preop.nodes.nBleed.x);
  if(!/CrCl <50 mL\/min:\s*2 days before low\/moderate-risk;\s*4 days before high-risk/i.test(nb)||/eGFR <50:\s*3 days/i.test(nb))errs.push('preop.nBleed dabigatran rule failed: '+nb);
  newPatient();Object.assign(S.pf,{proc:'high',doacAg:'api',ap:'n'});
  const dp=fPlan(FX.doac),ds=strip(dp.steps.join(' '));
  if(!/CrCl <50 mL\/min:\s*2 days before low\/moderate-risk;\s*4 days before high-risk/i.test(ds)||/eGFR <50:\s*3 days/i.test(ds))errs.push('FIND.doac dabigatran rule failed: '+ds);

  // preop.look & FIND.cardiac: 2024 AHA/ACC MI >=60 d, DES elective >=6 mo (CCD) / >=12 mo (ACS), time-sensitive >=3 mo
  const cvLook=strip((preop.look.find(([t])=>/Cardiovascular/i.test(t))||[,[]])[1].join(' '));
  for(const rx of [/MI ≥60 d/,/≥6 mo/,/≥12 mo/,/≥3 mo/,/CCD/,/ACS/]){
   if(!rx.test(cvLook))errs.push('preop.look missing '+rx+': '+cvLook);
  }
  const cWhat=strip(FX.cardiac.what.join(' '));
  for(const rx of [/MI ≥60 d/,/≥6 mo/,/≥12 mo/,/≥3 mo/]){
   if(!rx.test(cWhat))errs.push('FIND.cardiac.what missing '+rx+': '+cWhat);
  }
  newPatient();Object.assign(S.pf,{cvType:'recent',cvWin:'m13',cvSym:'n',cvHf:'n',urg:'el'});
  const cm13=fPlan(FX.cardiac),cm13s=strip(cm13.steps.join(' '));
  if(cm13.d!=='defer')errs.push('cardiac m13 expected defer, got '+cm13.d);
  for(const rx of [/MI ≥60 d/,/≥6 mo/,/≥12 mo/,/≥3 mo/]){
   if(!rx.test(cm13s))errs.push('cardiac m13 steps missing '+rx+': '+cm13s);
  }
  newPatient();Object.assign(S.pf,{cvType:'recent',cvWin:'m3p',cvSym:'n',cvHf:'n',urg:'el'});
  const cm3p=fPlan(FX.cardiac);
  if(!/≥6 mo/.test(cm3p.act)||!/≥12 mo/.test(cm3p.act))errs.push('cardiac m3p missing 6/12 mo note: '+cm3p.act);

  // FIND.sglt2: bexagliflozin/Brenzavvy and sotagliflozin/Inpefa preset sgAg:'std' and generic 3-day still asks agent
  for(const term of ['bexagliflozin','brenzavvy','sotagliflozin','inpefa']){
   if(FX.sglt2.preset?.[term]?.sgAg!=='std')errs.push(`sglt2 missing preset sgAg='std' for ${term}`);
  }
  const stdOpt=(FX.sglt2.qs.find(q=>q.k==='sgAg')?.opts.find(o=>o[0]==='std')||[])[1]||'';
  if(!/bexagliflozin/i.test(stdOpt)||!/sotagliflozin/i.test(stdOpt))errs.push('sglt2 sgAg std option missing bexagliflozin/sotagliflozin: '+stdOpt);
  newPatient();Object.assign(S.pf,{anes:'sed',proc:'low',sgDays:'3',sgVer:'y',urg:'el'});
  const sgUnk=fPlan(FX.sglt2);
  if(sgUnk.d!=='investigate'||!/Identify the agent/i.test(sgUnk.act))errs.push('sglt2 generic 3-day check failed: '+JSON.stringify(sgUnk));

  // sed.n3 keeps mysed and Author's practice label
  const sed=M('sed');
  if(sed.nodes.n3.src!=='mysed'||!/personal protocol; doses not label-verified/i.test(sed.nodes.n3.x))errs.push('sed.n3 mysed label broken');
  newPatient();S.pf.age='40';S.ans.sed={a:false,b:true,c:false,d:true,e:false};open('sed');
  if(!/Author’s practice/i.test(document.getElementById('flow')?.textContent||''))errs.push('sed.n3 missing Author’s practice label in Colleague UI');

  return errs;
 });
 same(res,[],'clinical safety & guideline checks');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('2. Sign-off registries (SIGNED >=23/50, SIGNED_FIND 36/36), #fwhy review status, and About page',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const errs=[];
  const allM=Object.values(SIGNED).flat(),uM=[...new Set(allM)];
  if(allM.length!==uM.length)errs.push('duplicate id in SIGNED');
  if(uM.length<23)errs.push(`SIGNED count=${uM.length}, expected >=23`);
  for(const id of ['preop','sed']){
   if(!SIGNED['Dec 26, 2026']?.includes(id))errs.push(`SIGNED['Dec 26, 2026'] missing ${id}`);
   open(id);
   const rv=[...document.querySelectorAll('.rvline')].map(el=>el.textContent.trim());
   if(rv.length!==1||rv[0]!=='Reviewed by S. Young, DDS · Dec 26, 2026')errs.push(`open(${id}) bad rvline: ${rv.join('|')}`);
  }

  if(typeof SIGNED_FIND==='undefined')errs.push('SIGNED_FIND missing');
  else{
   const allF=Object.values(SIGNED_FIND).flat(),uF=[...new Set(allF)];
   if(allF.length!==uF.length)errs.push('duplicate id in SIGNED_FIND');
   if(FIND.length!==36||uF.length!==36)errs.push(`SIGNED_FIND count=${uF.length}, FIND.length=${FIND.length}`);
   for(const f of FIND){
    if(!uF.includes(f.id))errs.push('unsigned FIND card: '+f.id);
    openFind(f.id);
    const w=document.getElementById('fwhy')?.textContent||'';
    if(!/Reviewed by S\. Young, DDS · Dec 26, 2026/.test(w))errs.push(`#fwhy ${f.id} missing review date`);
    if(!/independent clinician review not recorded/i.test(w))errs.push(`#fwhy ${f.id} missing independent review disclaimer`);
   }
  }

  view('about');
  const ab=document.getElementById('about-view')?.textContent||'';
  if(!/\d+ of 50 modules, 20 of 20 emergency cards and 36 of 36 clinical finding cards/i.test(ab))errs.push('About page counts mismatch: '+ab);
  if(!/No independent clinician review is recorded/i.test(ab))errs.push('About page missing independent review disclaimer');
  return errs;
 });
 same(res,[],'SIGNED 23/50, SIGNED_FIND 36/36, #fwhy, and About');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('3. Primary public SRC upgrades, zero private URLs on Colleague FIND cards, SRC_GL, and chk dates',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const errs=[];
  const PRIV=/drive\.google\.com|read\.readwise\.io/;
  const reqNew={
   nciOnc:'cancer.gov/about-cancer/treatment/side-effects/mouth-and-throat/oral-complications-hp-pdq',
   proctor05:'pubmed.ncbi.nlm.nih.gov/15723858/',
   yagiela99:'pubmed.ncbi.nlm.nih.gov/10332135/',
   cochTxa:'pubmed.ncbi.nlm.nih.gov/29963686/'
  };
  const reqUpd={
   chest:'pubmed.ncbi.nlm.nih.gov/35964703/',
   fast:'pubmed.ncbi.nlm.nih.gov/36629465/',
   asamon:'asahq.org/standards-and-practice-parameters/standards-for-basic-anesthetic-monitoring',
   stopbang:'pubmed.ncbi.nlm.nih.gov/26378880/',
   rood:'pubmed.ncbi.nlm.nih.gov/2322523/',
   aaoms:'mronj_position_paper.pdf',
   giai:'glucocorticoid-induced-adrenal-insufficiency',
   aha:'CIR.0000000000000969',
   sglt2:'http'
  };
  for(const [k,sub] of Object.entries({...reqNew,...reqUpd})){
   const s=SRC[k];
   if(!s){errs.push('missing SRC.'+k);continue}
   if(!/^https:\/\//.test(s.u||'')||!s.u.includes(sub))errs.push(`SRC.${k} bad url: ${s.u}`);
   if(s.chk!=='2026-12-26')errs.push(`SRC.${k} chk=${s.chk}, expected 2026-12-26`);
  }
  if(!/35300956/.test(SRC.aaoms?.v||''))errs.push('SRC.aaoms missing PMID 35300956');
  if(!/38724043/.test(SRC.giai?.v||''))errs.push('SRC.giai missing PMID 38724043');
  if(!/33853363/.test(SRC.aha?.v||''))errs.push('SRC.aha missing PMID 33853363');
  if(!/Brenzavvy/i.test(SRC.sglt2?.v||'')||!/Inpefa/i.test(SRC.sglt2?.v||''))errs.push('SRC.sglt2 missing Brenzavvy/Inpefa');

  // Verify upgraded citations on FIND cards
  const chkCite=(id,pf,want,banned)=>{
   newPatient();Object.assign(S.pf,pf);
   const src=fPlan(FX[id]).src;
   for(const w of want)if(!src.includes(w))errs.push(`${id} (${JSON.stringify(pf)}) missing src ${w}: ${src}`);
   for(const b of banned)if(src.includes(b))errs.push(`${id} (${JSON.stringify(pf)}) still cites ${b}: ${src}`);
  };
  chkCite('tx',{txType:'onc',txOncTx:'y',txSteroid:'n'},['nciOnc'],['filippi']);
  chkCite('tx',{txType:'onc',txOncTx:'n',txSteroid:'n'},['nciOnc'],['filippi']);
  chkCite('rad',{rtWhen:'none',rtChemo:'y'},['nciOnc'],['filippi']);
  chkCite('anemia',{anSev:'n',anAnc:'n',urg:'el'},['nciOnc'],['filippi']);
  chkCite('renal',{dial:'hd'},['proctor05'],['andersson','dialysis']);
  chkCite('renal',{dial:'no',esrd:'n'},['proctor05'],['andersson','dialysis']);
  chkCite('epix',{epAg:'tca'},['yagiela99'],['malamed']);
  if(!M('preop').refs.includes('cochTxa'))errs.push('preop.refs missing cochTxa');

  for(const k of ['nciOnc','fdaOpBz','fdaGaba','mtxLbl','paxSpc','tramLbl']){
   if(!SRC_GL.includes(k))errs.push('SRC_GL missing '+k);
  }

  // All audited public SRC keys cited on preop, sed, and FIND (excluding spaqi abstract-only and private Drive/Readwise)
  const used=new Set([...M('preop').refs,...M('sed').refs]);
  const samplePfs=[
   {},
   {proc:'low',anes:'la',urg:'el'},
   {proc:'high',anes:'sed',urg:'el',doacAg:'api',doacTime:'am',ap:'n',inr:'2.5',inrAge:'d1',inrOn:'war',apReg:'dual',stent:'y',arInd:'osteo',exposed:'n',glpGi:'n',glpEsc:'n',glpRisk:'y',sgAg:'std',sgDays:'3',sgVer:'y',stAI:'n',stRisk:'y',stRec:'n',rtWhen:'none',rtChemo:'y',plt:'60',pltU:'k',pltAge:'wk',pltTrend:'st',pltCause:'itp',a1c:'7.5',a1cU:'pct',a1cAge:'r3',dial:'hd',bdType:'vwd',ieHi:'n',cdType:'icd',cdDep:'y',cdMono:'y',epAg:'tca',cdAg:'none',cdCyp:'y',rxSsri:'y',rxMaoi:'y',rxSer:'y',rxLi:'y',rxMtx:'y',dmAg:'basal',dmT1:'y',dmHypo:'n',txType:'onc',txOncTx:'y',txSteroid:'n',iaType:'cac',iaRead:'conf',cvType:'recent',cvWin:'m13',cvSym:'n',cvHf:'y',puStatus:'osa',puSteroid:'n',lvDec:'n',lvAct:'y',pgTri:'t2',thType:'hyper',thCtrl:'y',scCrisis:'n',scGeno:'y',anSev:'n',anAnc:'n',haeType:'hae',haeStp:'n',mhStat:'hx',mgBulbar:'n',szCtrl:'y',alType:'la',alSev:'ig',suNow:'n',suType:'can'}
  ];
  for(const f of FIND)for(const pf of samplePfs){newPatient();Object.assign(S.pf,pf);fPlan(f).src.forEach(k=>used.add(k))}
  for(const k of [...used]){
   if(k==='spaqi')continue;
   const s=SRC[k];if(!s){errs.push('missing cited SRC.'+k);continue}
   if(PRIV.test(s.u||''))continue;
   if(!/^\d{4}-\d{2}-\d{2}$/.test(s.chk||''))errs.push(`public cited SRC.${k} missing chk date`);
   if(!srcLink(k).includes(s.u))errs.push(`Colleague srcLink(${k}) did not render public url`);
  }
  return errs;
 });
 same(res,[],'primary SRC upgrades, SRC_GL, and public links');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('4. v3.75.0 clinical distinctions verified & approved (tx 3-way split, rad none, antires/preop VEGF)',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const errs=[];
  const run=(id,pf)=>{newPatient();Object.assign(S.pf,pf);return fPlan(FX[id])};
  // tx 3-way split + oth
  const txOnc=run('tx',{txType:'onc',txOncTx:'n',txSteroid:'n'});
  if(txOnc.basis!=='gl'||!txOnc.src.includes('nciOnc')||/solid.organ transplant|ORN/i.test(txOnc.act))errs.push('tx onc distinction failed: '+JSON.stringify(txOnc));
  const txSot=run('tx',{txType:'sot',txRecent:'n',txSteroid:'n'});
  if(!/transplant team/i.test(txSot.act))errs.push('tx sot failed: '+txSot.act);
  const txImid=run('tx',{txType:'imid',txSteroid:'n'});
  if(!/autoimmune biologic/i.test(txImid.act)||!/No calcineurin-inhibitor NSAID ban/i.test(txImid.steps.join(' ')))errs.push('tx imid failed');
  const txOth=run('tx',{txType:'oth',txSteroid:'n'});
  if(txOth.d!=='investigate')errs.push('tx oth expected investigate, got '+txOth.d);

  // rad rtWhen='none'
  const rChemo=run('rad',{rtWhen:'none',rtChemo:'y'});
  if(rChemo.d!=='defer'||rChemo.basis!=='gl'||!rChemo.src.includes('nciOnc')||/ORN/i.test(rChemo.act))errs.push('rad none+chemo failed: '+JSON.stringify(rChemo));
  const rNone=run('rad',{rtWhen:'none',rtChemo:'n'});
  if(rNone.d!=='proceed'||rNone.basis==='un')errs.push('rad none+no chemo failed: '+JSON.stringify(rNone));

  // antires & preop.d narrow to VEGF/antiangiogenics
  if(!/VEGF\/antiangiogenic/i.test(FX.antires.what.join(' '))||!/do not assume all tyrosine kinase inhibitors/i.test(FX.antires.what.join(' ')))errs.push('antires VEGF wording missing');
  if(!/VEGF\/antiangiogenic/i.test(M('preop').nodes.d.h.join(' '))||!/not all kinase inhibitors/i.test(M('preop').nodes.d.h.join(' ')))errs.push('preop.d VEGF wording missing');
  return errs;
 });
 same(res,[],'v3.75.0 clinical distinctions');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('5. General case (60 seeded random combinations across all 36 FIND cards) keeps safety invariants, review lines, zero private links, and zero storage leaks',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  let seed=2026122619;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const PRIV=/drive\.google\.com|read\.readwise\.io/;
  const errs=[];
  const baseKeys=Object.keys(localStorage).sort();
  for(let i=0;i<60;i++){
   newPatient();
   const pool=FIND.map(f=>f.id);
   const n=1+Math.floor(rnd()*3),chosen=[];
   while(chosen.length<n){const id=pick(pool);if(!chosen.includes(id))chosen.push(id)}
   S.asmt=chosen;
   if(rnd()>.25)S.pf.proc=pick(['none','low','high','major','u']);
   if(rnd()>.25)S.pf.anes=pick(['la','sed','ga','u']);
   if(rnd()>.25)S.pf.urg=pick(['el','urg','u']);
   if(rnd()>.3)S.pf.age=String(pick([8,14,26,45,68,82]));
   if(rnd()>.3)S.wt=pick([25,48,72,95,120]);
   for(const id of chosen){
    const f=FX[id];
    for(const q of f.qs){
     const roll=rnd();
     if(roll<0.3)continue;
     if(roll<0.5){S.pf[q.k]='u';continue}
     if(q.opts&&q.opts.length)S.pf[q.k]=pick(q.opts)[0];
     else if(q.type==='num')S.pf[q.k]=q.k==='inr'?'2.2':q.k==='plt'?'90':q.k==='a1c'?'7.4':q.k==='sgDays'?'3':q.k==='egfr'?'55':'1';
    }
   }
   const m=asmtModel();
   const ah=asmtRestHTML();
   if(/\b(?:NaN|Infinity|undefined)\b/.test(ah))errs.push(`case ${i}: NaN/Infinity/undefined in asmtRestHTML`);
   if(!m.od)errs.push(`case ${i}: missing overall disposition`);
   for(const id of chosen){
    openFind(id);
    const body=document.getElementById('app')?.innerHTML||'';
    if(/\b(?:NaN|Infinity|undefined)\b/.test(body))errs.push(`case ${i} (${id}): NaN/Infinity/undefined rendered`);
    const w=document.getElementById('fwhy');
    const wt=w?.textContent||'';
    if(!/Reviewed by S\. Young, DDS · Dec 26, 2026/.test(wt)||!/independent clinician review not recorded/i.test(wt))errs.push(`case ${i} (${id}): bad #fwhy review line`);
    if([...(w?.querySelectorAll('a[href]')||[])].some(a=>PRIV.test(a.getAttribute('href')||'')))errs.push(`case ${i} (${id}): private href leaked in #fwhy`);
    const f=FX[id],p=fPlan(f);
    const hasMissing=fQs(f).some(q=>!q.optional&&!has(S.pf[q.k]));
    if(hasMissing&&p.d==='proceed')errs.push(`case ${i} (${id}): missing/Unknown resolved to proceed`);
   }
   if(location.search||location.hash)errs.push(`case ${i}: URL leak ${location.search+location.hash}`);
   const afterKeys=Object.keys(localStorage).sort();
   if(JSON.stringify(afterKeys)!==JSON.stringify(baseKeys))errs.push(`case ${i}: localStorage mutated ${afterKeys}`);
   if(sessionStorage.length)errs.push(`case ${i}: sessionStorage non-empty`);
   if(errs.length)break;
  }
  return errs;
 });
 same(res,[],'60 seeded random FIND combinations');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('6. Mobile 320/390 px, 4-theme contrast/overflow, and >=44 px targets across preop, sed, updated FIND cards, and About',async()=>{
 for(const o of [{},{dark:true},{hc:true},{hc:true,dark:true}]){
  const p=await app({...o,mode:'colleague'}),k=JSON.stringify(o),minCR=o.hc?7:4.5;
  const screens=[
   ['preop',()=>{newPatient();open('preop')}],
   ['sed',()=>{newPatient();S.pf.age='40';S.ans.sed={a:false,b:true,c:false,d:true,e:false};open('sed')}],
   ['find:cardiac',()=>{newPatient();Object.assign(S.pf,{cvType:'recent',cvWin:'m13',cvSym:'n',cvHf:'y',urg:'el'});openFind('cardiac');document.getElementById('fwhy').open=true}],
   ['find:doac',()=>{newPatient();Object.assign(S.pf,{proc:'high',doacAg:'api',ap:'n'});openFind('doac');document.getElementById('fwhy').open=true}],
   ['find:tx',()=>{newPatient();Object.assign(S.pf,{txType:'onc',txOncTx:'y',txSteroid:'n'});openFind('tx');document.getElementById('fwhy').open=true}],
   ['find:sglt2',()=>{newPatient();Object.assign(S.pf,{anes:'sed',proc:'low',sgAg:'std',sgDays:'3',sgVer:'y',urg:'el'});openFind('sglt2');document.getElementById('fwhy').open=true}],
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

test('7. Release versions stay synced across release files with Batch 19 and v3.75.0 approval entries',async()=>{
 const idx=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
 const sw=fs.readFileSync(path.join(ROOT,'sw.js'),'utf8');
 const ho=fs.readFileSync(path.join(ROOT,'handouts','index.html'),'utf8');
 const cl=fs.readFileSync(path.join(ROOT,'CHANGELOG.md'),'utf8');
 const ver=(idx.match(/const VER='([^']+)'/)||[])[1];
 const ch0=(idx.match(/const CHANGES=\[\s*\{v:'([^']+)'/)||[])[1];
 const swV=(sw.match(/const VERSION\s*=\s*'([^']+)'/)||[])[1];
 const hoV=(ho.match(/const CONTENT_VERSION='([^']+)'/)||[])[1];
 const clH=(cl.match(/^## v([^\n]+)/m)||[])[1]||'';
 const cl377=(cl.match(/^## v(3\.77\.0[^\n]+)/m)||[])[1]||'';
 const cl375=(cl.match(/^## v(3\.75\.0[^\n]+)/m)||[])[1]||'';
 const cl376=(cl.match(/^## v(3\.76\.0[^\n]+)/m)||[])[1]||'';
 must(ver&&ch0===ver,'CHANGES[0].v mismatch: '+ch0+' vs '+ver);
 must(swV&&swV.endsWith('-v'+ver),'sw.js VERSION mismatch: '+swV+' vs '+ver);
 must(hoV===ver,'handouts/index.html CONTENT_VERSION mismatch: '+hoV+' vs '+ver);
 must(clH.startsWith(ver),'CHANGELOG top heading mismatch: '+clH+' vs '+ver);
 must(cl377&&/Batch 19/i.test(cl377),'CHANGELOG 3.77.0 Batch 19 heading missing: '+cl377);
 must(cl375&&/Batch 19 review approved by Steven/i.test(cl375),'CHANGELOG 3.75.0 must reflect Batch 19 approval: '+cl375);
 must(cl376&&/Batch 18/i.test(cl376),'CHANGELOG 3.76.0 Batch 18 heading missing: '+cl376);
});

(async()=>{
 const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;
 const exe=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||process.env.COMPASS_CHROMIUM_EXECUTABLE;
 browser=await chromium.launch(exe?{executablePath:exe}:{});let bad=0;
 for(const [n,fn] of tests){try{await fn();console.log('  ✓ '+n)}catch(e){bad++;console.log('  ✗ '+n+'\n      '+String(e.message).split('\n')[0])}}
 console.log(`\nAcceptance (batch19-preop-find): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==7?1:0);
})();
