/* OMS Compass acceptance checks: Batch 21 — final primary-source audit of 13 surgical, implant, infection & pathology modules (v3.79.0; 50/50 modules signed).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-batch21-modules.cjs
   Serves the repository on a local http server; every outside request is blocked. */
const path=require('path'),fs=require('fs'),http=require('http');const {chromium,devices}=require('playwright');
const ROOT=path.resolve(__dirname,'..'),T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',webmanifest:'application/manifest+json',shortcut:'application/octet-stream'};
const must=(c,m)=>{if(!c)throw new Error(m)};
const same=(a,b,m)=>must(JSON.stringify(a)===JSON.stringify(b),m+': got '+JSON.stringify(a)+', expected '+JSON.stringify(b));
const tests=[];const test=(name,fn)=>tests.push([name,fn]);
let browser,BASE;

const B21=['extraction','implant','graft','sinus','arch','periimpl','infection','dns','biopsy','lesion','rl','mronj','jaw'];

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

test('1. P1 & P2 clinical safety and guideline fixes across all 13 Batch 21 modules',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const errs=[];
  const strip=s=>String(s||'').replace(/<[^>]+>/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();

  // infection + ABX_TIERS
  const inf=M('infection');
  const oAbxEx=strip(inf.nodes.oAbx.ex);
  if(!/no penicillin allergy.*amoxicillin-clavulanate/i.test(oAbxEx)||!/penicillin allergy.*do not use amoxicillin-clavulanate/i.test(oAbxEx))errs.push('infection.oAbx missing penicillin-allergy gate for amox-clav: '+oAbxEx);
  const oNoSC=strip((inf.nodes.oNoSC.out||'')+' '+(inf.nodes.oNoSC.ex||''));
  if(!/acute apical abscess/i.test(oNoSC)||!/irreversible pulpitis/i.test(oNoSC)||!/delayed/i.test(oNoSC))errs.push('infection.oNoSC missing ADA 2019 exceptions: '+oNoSC);
  const infLook=strip(inf.look.flat(2).join(' '));
  if(/think lymphoma,\s*biopsy/i.test(infLook)||!/FNA|core biopsy/i.test(infLook))errs.push('infection.look missing FNA-first salivary mass guidance');
  if(inf.nodes.oER.src!=='ludwig'||inf.refs.includes('lect')||inf.refs.includes('board'))errs.push('infection.oER/refs invalid: '+JSON.stringify([inf.nodes.oER.src,inf.refs]));
  if(!/Bridwell 2021/.test(ABX_TIERS)||/Long 2021/.test(ABX_TIERS)||!/18%/.test(ABX_TIERS)||!/11%/.test(ABX_TIERS)||!/Pöschl|Poschl/i.test(ABX_TIERS))errs.push('ABX_TIERS attribution failed: '+ABX_TIERS);

  // dns
  const dns=M('dns');
  if(!/CT alone.*95%.*53%/i.test(dns.nodes.nWork.x)||!/Miller 1999/i.test(dns.nodes.nWork.x))errs.push('dns.nWork missing CT-alone/Miller 1999');
  if(!/20 mg\/kg IV loading dose/i.test(dns.nodes.nAbx.x)||!/pharmacy|levels/i.test(dns.nodes.nAbx.x))errs.push('dns.nAbx missing vancomycin loading/monitoring note');
  if(dns.nodes.oNec.src!=='endo99'||dns.nodes.oNec.src2!=='prado16'||!/IIA/i.test(dns.nodes.oNec.ex)||!/IIB/i.test(dns.nodes.oNec.ex)||!/subxiphoid/i.test(dns.nodes.oNec.ex)||!/thoracotomy/i.test(dns.nodes.oNec.ex))errs.push('dns.oNec Endo IIA/IIB or sources failed');
  if(dns.nodes.oMed.src!=='edetan18')errs.push('dns.oMed missing edetan18');
  const dnsLook=strip(dns.look.flat(2).join(' '));
  if(!/Estrera 1983/i.test(dnsLook)||!/17\.5%/.test(dnsLook)||!/Prado-Calleros 2016/i.test(dnsLook))errs.push('dns.look mortality sources failed');
  for(const b of ['lect','board','dnmrad'])if(dns.refs.includes(b))errs.push('dns.refs still contains '+b);

  // mronj
  const mr=M('mronj');
  if(!/without infection.*Stage 1/i.test(mr.nodes.c.h.join(' ')))errs.push('mronj.c missing fracture/extension without-infection safeguard');
  if(!/<8 weeks/i.test(mr.nodes.a.h.join(' '))||!/<8 weeks/i.test(mr.nodes.oRisk.ex||''))errs.push('mronj missing <8 weeks follow-up note');
  if(!/failed nonoperative|operative/i.test(mr.caveat)||!/advanced/i.test(mr.caveat))errs.push('mronj.caveat missing AAOMS early-operative guidance');
  if(mr.refs.includes('board'))errs.push('mronj.refs still contains board');

  // biopsy
  const bx=M('biopsy');
  if(!/clinically benign/i.test(bx.nodes.d.q)||!/1 cm/i.test(bx.nodes.d.q))errs.push('biopsy.d.q must require clinically benign + ~1 cm');
  if(/orientation suture if the lesion looks suspicious/i.test(bx.nodes.oExc.ex||''))errs.push('biopsy.oExc still has suspicious orientation suture');
  if(bx.nodes.oInc.src!=='aaomsLes'||bx.nodes.oExc.src!=='aaomsLes'||bx.nodes.oVB.src!=='aaomsLes'||bx.nodes.oVB.src2!=='gilvetti19')errs.push('biopsy node sources invalid');

  // jaw
  const jw=M('jaw');
  for(const k of ['aaomsLes','javm','ese23','syrev'])if(!jw.refs.includes(k))errs.push('jaw.refs missing '+k);
  if(jw.nodes.o1.src!=='aaomsLes'||jw.nodes.o1.src2!=='javm')errs.push('jaw.o1 sources invalid');
  if(!/exclude a vascular lesion on imaging.*aspirate/i.test(jw.look.flat(2).join(' ')))errs.push('jaw.look missing intrabony aspiration pearl');
  if(!/author.s practice/i.test(jw.nodes.o4.ex||''))errs.push('jaw.o4 3–6 mo not labeled author’s practice');

  // lesion
  const ls=M('lesion');
  if(!/toluidine blue/i.test(ls.caveat)||!/research/i.test(ls.caveat))errs.push('lesion.caveat missing toluidine blue / salivary research note');
  if(ls.nodes.o1.src2!=='aaomsLes')errs.push('lesion.o1 missing src2 aaomsLes');

  // extraction
  const ex=M('extraction');
  if(ex.nodes.oCor.src!=='coro22'||ex.nodes.oCor.src2!=='coro25'||!/4%/.test(ex.nodes.oCor.ex||''))errs.push('extraction.oCor invalid');
  if(ex.nodes.oRem.src!=='third')errs.push('extraction.oRem must cite third');
  if(!/not mobile/i.test(ex.nodes.d.q))errs.push('extraction.d.q missing roots not mobile');
  if(ex.nodes.oRemN.src2!=='su17')errs.push('extraction.oRemN missing src2 su17');

  // implant
  const im=M('implant');
  if(!/immediate loading/i.test(im.nodes.d.h.join(' '))||!/conservative screen/i.test(im.nodes.d.h.join(' ')))errs.push('implant.d.h missing ITI 2018 immediate-loading qualifier');
  if(!/less conclusive/i.test(im.nodes.o2.ex||''))errs.push('implant.o2.ex missing less-conclusive qualifier');
  if(!/least preferred/i.test(im.nodes.o5.ex||''))errs.push('implant.o5.ex missing ITI least-preferred note');

  // sinus
  const sn=M('sinus');
  if(sn.refs.includes('perio')||/"perio"/.test(JSON.stringify(sn)))errs.push('sinus still cites perio blog');
  if(sn.nodes.o1.src!=='testori'||sn.nodes.o1.src2!=='odsTx'||sn.nodes.o2.src!=='gcm2'||sn.nodes.o5.src!=='lyu'||sn.nodes.o5.src2!=='danesh17')errs.push('sinus upgraded outcome sources invalid');
  if(!/3 mm.*patent/i.test(sn.nodes.a.h.join(' '))||!/4 mm/i.test(sn.nodes.a.h.join(' ')))errs.push('sinus.a.h missing Testori 2023 thickening thresholds');
  if(sn.nodes.nLat.src!=='testori'||sn.nodes.nLat.next!=='nLat2'||sn.nodes.nLat2?.src!=='pjet'||sn.nodes.nLat2?.next!=='g')errs.push('sinus nLat/nLat2 split invalid');
  const snLook=strip(sn.look.flat(2).join(' '));
  if(/DBBM holds volume best/i.test(snLook)||/within about a month/i.test(snLook)||/laminar plate/i.test(snLook))errs.push('sinus.look still holds superseded claim');
  for(const rx of [/Henriques 2022/i,/Radmand 2023/i,/9 mm.*17 mm/i,/staging or aborting/i,/Raghoebar 2019/i,/Starch-Jensen 2021/i,/Sammartino 2011/i,/Epley/i])if(!rx.test(snLook))errs.push('sinus.look missing '+rx);

  // arch
  const ar=M('arch');
  if(ar.refs.includes('bont'))errs.push('arch.refs still contains unused bont');
  if(/99% of experts/i.test(JSON.stringify(ar)))errs.push('arch still holds unverified 99% of experts claim');
  if(ar.nodes.nBx.src!=='brux'||ar.nodes.nBx.next!=='nBx2'||ar.nodes.nBx2?.src!=='mijir'||ar.nodes.nBx2?.next!=='c')errs.push('arch nBx/nBx2 split invalid');
  if(!/one control patient/i.test(ar.nodes.nBx2?.x||'')||!/8–10.*6/i.test(ar.nodes.nBx2?.x||''))errs.push('arch.nBx2 missing Mijiritsky details');
  const refTxt=REF.map(r=>r.i.join(' ')).join(' ');
  if(/Torque 25–35 Ncm minimum/i.test(refTxt))errs.push('REF still states rigid Torque 25–35 Ncm minimum');

  // periimpl
  const pi=M('periimpl');
  if(!/line or profuse/i.test(pi.nodes.a.q)||!/line or profuse/i.test(pi.nodes.d.q)||!/line or profuse/i.test(pi.nodes.oAccess.ex||''))errs.push('periimpl missing EFP S3 line/profuse bleeding definition');
  if(!/aoaap25|AO\/AAP 2025/i.test(pi.caveat))errs.push('periimpl.caveat missing AO/AAP 2025 US note');

  return errs;
 });
 same(res,[],'Batch 21 P1/P2 clinical fixes');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('2. Sign-off registry (SIGNED 50/50), .rvline on all 13 Batch 21 modules, and About page counts',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(b21=>{
  const errs=[];
  const allM=Object.values(SIGNED).flat(),uM=[...new Set(allM)];
  if(allM.length!==uM.length)errs.push('duplicate id in SIGNED');
  if(MODS.length!==50||uM.length!==50)errs.push(`SIGNED count=${uM.length}/${MODS.length}, expected 50/50`);
  for(const m of MODS)if(!uM.includes(m.id))errs.push('unsigned module: '+m.id);
  const d26=SIGNED['Dec 26, 2026']||[];
  for(const id of b21){
   if(!d26.includes(id))errs.push(`SIGNED['Dec 26, 2026'] missing ${id}`);
   open(id);
   const rv=[...document.querySelectorAll('.rvline')].map(el=>el.textContent.trim());
   if(rv.length!==1||rv[0]!=='Reviewed by S. Young, DDS · Dec 26, 2026')errs.push(`open(${id}) bad rvline: ${rv.join('|')}`);
  }
  view('about');
  const ab=document.getElementById('about-view')?.textContent||'';
  if(!/50 of 50 modules, 20 of 20 emergency cards and 36 of 36 clinical finding cards/i.test(ab))errs.push('About page counts mismatch: '+ab);
  if(!/No independent clinician review is recorded/i.test(ab))errs.push('About page missing independent review disclaimer');
  return errs;
 },B21);
 same(res,[],'SIGNED 50/50, .rvline, and About');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('3. Verified primary SRC additions/upgrades, SRC_GL, clean Batch 21 refs, and chk dates',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(b21=>{
  const errs=[];
  const PRIV=/drive\.google\.com|read\.readwise\.io/;
  const reqNew={
   edetan18:'pubmed.ncbi.nlm.nih.gov/29886486/',
   miller99:'pubmed.ncbi.nlm.nih.gov/10569425/',
   endo99:'pubmed.ncbi.nlm.nih.gov/10077888/',
   estrera83:'pubmed.ncbi.nlm.nih.gov/6648776/',
   prado16:'pubmed.ncbi.nlm.nih.gov/26829352/',
   poeschl10:'pubmed.ncbi.nlm.nih.gov/20346713/',
   gilvetti19:'pubmed.ncbi.nlm.nih.gov/30580462/',
   danesh17:'pubmed.ncbi.nlm.nih.gov/27534916/',
   radmand23:'pubmed.ncbi.nlm.nih.gov/37799745/',
   raghoeb19:'pubmed.ncbi.nlm.nih.gov/30624789/',
   starch21:'pubmed.ncbi.nlm.nih.gov/33959236/',
   sammart11:'pubmed.ncbi.nlm.nih.gov/21054553/',
   henriq22:'pubmed.ncbi.nlm.nih.gov/34742634/'
  };
  const reqUpd={
   ludwig:'pubmed.ncbi.nlm.nih.gov/33383265/',
   adaAbx:'pubmed.ncbi.nlm.nih.gov/31668170/',
   oralca:'ada.org/',
   dysp:'pubmed.ncbi.nlm.nih.gov/37244288/',
   ese23:'pubmed.ncbi.nlm.nih.gov/37772327/',
   usc:'ostrowonline.usc.edu/oral-biopsy/',
   su17:'pubmed.ncbi.nlm.nih.gov/28041843/',
   joms08:'pubmed.ncbi.nlm.nih.gov/18940497/',
   coro22:'pubmed.ncbi.nlm.nih.gov/37925166/',
   aparicio14:'pubmed.ncbi.nlm.nih.gov/25123760/',
   pass06:'pubmed.ncbi.nlm.nih.gov/16569956/',
   iti13:'pubmed.ncbi.nlm.nih.gov/24660204/',
   iti18:'pubmed.ncbi.nlm.nih.gov/30328196/',
   brux:'pubmed.ncbi.nlm.nih.gov/37589382/',
   mijir:'pubmed.ncbi.nlm.nih.gov/27092916/',
   efp:'pubmed.ncbi.nlm.nih.gov/37271498/',
   efps3:'pubmed.ncbi.nlm.nih.gov/37271498/',
   testori:'pubmed.ncbi.nlm.nih.gov/37345386/',
   gcm3:'PMC12930124'
  };
  for(const [k,sub] of Object.entries({...reqNew,...reqUpd})){
   const s=SRC[k];
   if(!s){errs.push('missing SRC.'+k);continue}
   if(!/^https:\/\//.test(s.u||'')||!s.u.includes(sub))errs.push(`SRC.${k} bad url: ${s.u}`);
   if(s.chk!=='2026-12-26')errs.push(`SRC.${k} chk=${s.chk}, expected 2026-12-26`);
  }
  if(!/Bridwell, Gottlieb, Koyfman & Long/.test(SRC.ludwig?.n||''))errs.push('SRC.ludwig wrong author order');
  if(!/Updated Aug 31, 2026/i.test(SRC.oralca?.v||''))errs.push('SRC.oralca missing Aug 31, 2026 stamp');
  if(!/Malignant transformation of/i.test(SRC.ceot25?.n||''))errs.push('SRC.ceot25 missing Malignant transformation title');
  if(!/38\(2\):168–184/.test(SRC.who22?.v||''))errs.push('SRC.who22 missing 38(2):168–184');
  if(!/41732077/.test(SRC.gcm3?.v||''))errs.push('SRC.gcm3 missing PMID 41732077');
  for(const k of ['schwarz','aoaap25'])if(!SRC_GL.includes(k))errs.push('SRC_GL missing '+k);

  const cited=new Set();
  for(const id of b21){
   const m=M(id);
   for(const k of m.refs||[]){
    if(['perio','dnmrad','lect'].includes(k))errs.push(`${id} still cites ${k}`);
    if(['infection','dns','mronj'].includes(id)&&k==='board')errs.push(`${id} still cites board`);
    cited.add(k);
   }
   for(const n of Object.values(m.nodes||{})){
    for(const f of ['src','src2'])if(n[f]){
     if(['perio','dnmrad','lect'].includes(n[f]))errs.push(`${id} node still cites ${n[f]}`);
     cited.add(n[f]);
    }
   }
  }
  for(const k of cited){
   const s=SRC[k];if(!s){errs.push('missing cited SRC.'+k);continue}
   if(PRIV.test(s.u||'')){
    if(!/not publicly available|no public link/i.test(srcFull(k)))errs.push(`private SRC.${k} not labeled`);
    continue;
   }
   if(!/^\d{4}-\d{2}-\d{2}$/.test(s.chk||''))errs.push(`cited public SRC.${k} missing chk date`);
   if(!/^https:\/\//.test(s.u||'')||!srcLink(k).includes(s.u))errs.push(`Colleague srcLink(${k}) failed`);
  }
  return errs;
 },B21);
 same(res,[],'verified primary SRC additions/upgrades & clean Batch 21 refs');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('4. Preserved Batch 17, run.cjs, and graph.cjs routing contracts',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const errs=[];
  for(const [id,n] of [['extraction','o0'],['implant','o1'],['implant','o3'],['graft','o1'],['arch','o1'],['arch','o4']]){
   if(M(id).nodes[n].route!==1)errs.push(`${id}.${n} route!=1`);
  }
  if(M('mronj').start!=='eligibleDrug')errs.push('mronj.start != eligibleDrug');
  if(!/Specialist workup before intervention/.test(M('jaw').nodes.o1.out)||!/rule out vascularity/.test(M('jaw').nodes.o1.out))errs.push('jaw.o1 pinned wording broken');
  if(!/review clinically and radiographically at 1 year/.test(M('jaw').nodes.o4.ex||''))errs.push('jaw.o4 pinned wording broken');
  newPatient();S.ans.jaw={a:false,b:false,c:false,r_a:true,r_b:true};
  const jwPlan=planText(M('jaw'),walk(M('jaw')));
  if(/Next: Aspirate, then incisional biopsy/.test(jwPlan))errs.push('jaw differential wrongly shows blanket biopsy line');
  if(!/Stop\. No biopsy, aspiration or extraction until it is imaged\./.test(M('biopsy').nodes.oVasc.out))errs.push('biopsy.oVasc pinned wording broken');
  if(!/Mobility, implant fracture, or ≥50% bone loss with little support left/.test(M('periimpl').nodes.c.h.join(' ')))errs.push('periimpl.c.h pinned wording broken');
  return errs;
 });
 same(res,[],'preserved routing & pinned contracts');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('5. General case (65 seeded random walks across all 13 Batch 21 modules) keeps safety invariants, review lines, zero private links, and zero storage leaks',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(b21=>{
  let seed=2026122621;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const PRIV=/drive\.google\.com|read\.readwise\.io/;
  const errs=[];
  const baseKeys=Object.keys(localStorage).sort();

  for(let i=0;i<65;i++){
   newPatient();
   const id=b21[i%b21.length],m=M(id);
   let w=walk(m),guard=0,stoppedOnU=false;
   S.ans[id]={};
   while(w.cur&&guard<24){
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
   if(sessionStorage.length)errs.push(`case ${i} (${id}): sessionStorage non-empty`);
   if(errs.length)break;
  }
  return errs;
 },B21);
 same(res,[],'65 seeded random walks across 13 Batch 21 modules');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('6. Mobile 320/390 px, 4-theme contrast/overflow, and >=44 px targets across updated Batch 21 modules and About',async()=>{
 for(const o of [{},{dark:true},{hc:true},{hc:true,dark:true}]){
  const p=await app({...o,mode:'colleague'}),k=JSON.stringify(o),minCR=o.hc?7:4.5;
  const screens=[
   ['infection:oAbx',()=>{newPatient();S.ans.infection={a:false,b:false,c:true,d:true};open('infection')}],
   ['dns:oNec',()=>{newPatient();S.ans.dns={a:false,b:true,c:true};open('dns')}],
   ['sinus:o5',()=>{newPatient();S.ans.sinus={a:false,b:false,c:false,d:false,f:true,h:true,g:false};open('sinus')}],
   ['arch:o3',()=>{newPatient();S.ans.arch={a:true,az:false,b:false,bx:true,c:true};open('arch')}],
   ['periimpl:oRecon',()=>{newPatient();S.ans.periimpl={a:true,b:true,c:false,d:false,e:true,f:true};open('periimpl')}],
   ['mronj:oS3',()=>{newPatient();S.ans.mronj={eligibleDrug:true,eligibleExclusion:false,a:true,c:true};open('mronj')}],
   ['biopsy:oExc',()=>{newPatient();S.ans.biopsy={a:false,b:false,c:false,d:true};open('biopsy')}],
   ['jaw:o1',()=>{newPatient();S.ans.jaw={a:true};open('jaw')}],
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

test('7. Release versions stay synced across release files with Batch 21 heading and preserved Batch 20 entry',async()=>{
 const idx=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
 const sw=fs.readFileSync(path.join(ROOT,'sw.js'),'utf8');
 const ho=fs.readFileSync(path.join(ROOT,'handouts','index.html'),'utf8');
 const cl=fs.readFileSync(path.join(ROOT,'CHANGELOG.md'),'utf8');
 const ver=(idx.match(/const VER='([^']+)'/)||[])[1];
 const ch0=(idx.match(/const CHANGES=\[\s*\{v:'([^']+)'/)||[])[1];
 const swV=(sw.match(/const VERSION\s*=\s*'([^']+)'/)||[])[1];
 const hoV=(ho.match(/const CONTENT_VERSION='([^']+)'/)||[])[1];
 const clH=(cl.match(/^## v([^\n]+)/m)||[])[1]||'';
 const cl379=(cl.match(/^## v(3\.79\.0[^\n]+)/m)||[])[1]||'';
 const cl378=(cl.match(/^## v(3\.78\.0[^\n]+)/m)||[])[1]||'';
 must(ver&&ch0===ver,'CHANGES[0].v mismatch: '+ch0+' vs '+ver);
 must(swV&&swV.endsWith('-v'+ver),'sw.js VERSION mismatch: '+swV+' vs '+ver);
 must(hoV===ver,'handouts/index.html CONTENT_VERSION mismatch: '+hoV+' vs '+ver);
 must(clH.startsWith(ver),'CHANGELOG top heading mismatch: '+clH+' vs '+ver);
 must(cl379&&/Batch 21/i.test(cl379),'CHANGELOG 3.79.0 Batch 21 heading missing: '+cl379);
 must(cl378&&/Batch 20/i.test(cl378),'CHANGELOG 3.78.0 Batch 20 heading missing: '+cl378);
});

(async()=>{
 const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;
 const exe=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||process.env.COMPASS_CHROMIUM_EXECUTABLE;
 browser=await chromium.launch(exe?{executablePath:exe}:{});let bad=0;
 for(const [n,fn] of tests){try{await fn();console.log('  ✓ '+n)}catch(e){bad++;console.log('  ✗ '+n+'\n      '+String(e.message).split('\n')[0])}}
 console.log(`\nAcceptance (batch21-modules): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==7?1:0);
})();
