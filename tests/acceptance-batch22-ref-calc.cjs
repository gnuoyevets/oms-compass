/* OMS Compass acceptance checks: Batch 22 — Ref cards 0–24, Calc, IO & public primary sources (v3.80.0).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-batch22-ref-calc.cjs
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

test('1. P1 clinical safety fixes on Ref cards 1–3 and Calc (PADSS pain scale, pediatric mepivacaine 270 mg cap, and ASA OSA options)',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const errs=[];
  const rTxt=idx=>REF[idx].i.join(' | ');

  // REF[1] Pediatric & geriatric anesthesia
  const r1=REF[1].i;
  if(!/adult-only/i.test(r1[0]||''))errs.push('REF[1] first bullet must state adult-only');
  const t1=rTxt(1);
  if(!/Boxed Warning/i.test(t1)||!/myopathy/i.test(t1)||!/hyperkalem/i.test(t1)||!/0\.5 mg/.test(t1)||/min 0\.1 mg/i.test(t1))errs.push('REF[1] succinylcholine Boxed Warning / atropine 0.5 mg cap invalid');
  if(!/age\/4\s*\+\s*3\.5/.test(t1))errs.push('REF[1] cuffed ETT age/4 + 3.5 missing');
  if(!/4–5 mg\/kg/.test(t1)||!/midazolam.*glycopyrrolate|glycopyrrolate.*midazolam/i.test(t1))errs.push('REF[1] IM ketamine solo vs combined dosing missing');

  // REF[2] Sedation pharmacology pearls
  const t2=rTxt(2);
  if(!/pre-excited AF/i.test(t2)||!/amiodarone/i.test(t2))errs.push('REF[2] WPW pre-excited AF / amiodarone warning missing');
  if(!/congenital long QT/i.test(t2))errs.push('REF[2] ondansetron congenital long QT warning missing');
  if(!/rule out hypoxia first/i.test(t2))errs.push('REF[2] midazolam rule out hypoxia first warning missing');

  // REF[3] Neuromodulators & Kybella
  const t3=rTxt(3);
  if(!/not interchangeable/i.test(t3))errs.push('REF[3] toxin non-interchangeability warning missing');
  if(/Dysport within 4 h/i.test(t3)||!/24 h/.test(t3))errs.push('REF[3] Dysport 24 h stability missing');
  if(!/unopened.*Xeomin/i.test(t3))errs.push('REF[3] unopened Xeomin room-temp qualifier missing');
  if(!/glabella.*frontalis|frontalis.*glabella/i.test(t3))errs.push('REF[3] frontalis with glabella guidance missing');
  if(!/1–1\.5 cm/.test(t3)||!/dysphagia/i.test(t3))errs.push('REF[3] Kybella 1–1.5 cm border / dysphagia caution missing');

  // Calc PADSS pain scoring (2/1/0)
  newPatient();
  const cHtml=calcHTML();
  if(!/data-cxb="pp" data-cxv="0"/.test(cHtml)||!/Severe/i.test(cHtml))errs.push('Calc PADSS pp missing 0 (Severe) option');
  S.cx={pv:'2',pa:'2',pn:'2',pb:'2',pp:'0'};
  const pd=cxBody().padss;
  if(!/8\/10/.test(pd)||!/below 9/i.test(pd)||/meets the discharge score/i.test(pd))errs.push('Calc PADSS pp=0 with all other 2s failed: '+pd);

  // Calc pediatric mepivacaine 270 mg cap
  newPatient();S.pf.age='16';S.wt=80;
  const lr=laRows(80,true),mepi=lr.find(x=>/Mepivacaine/.test(x.n));
  if(!mepi||mepi.mg!==270)errs.push('laRows(80,true) mepivacaine cap='+mepi?.mg+', expected 270');

  // Calc ASA OSA options
  const asa2=(ASA_EX.a2||[]).join(' '),asa3=(ASA_EX.a3||[]).join(' ');
  if(!/OSA/i.test(asa2)||!/OSA/i.test(asa3))errs.push('ASA_EX missing OSA options across a2/a3');

  return errs;
 });
 same(res,[],'Batch 22 P1 clinical safety fixes');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('2. P2 guideline and evidence updates across Ref cards 0–24, Calc, and Intraop checklist (IO)',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const errs=[];
  const rTxt=idx=>REF[idx].i.join(' | ');

  if(!/>2 weeks/i.test(rTxt(0))||!/any time/i.test(rTxt(0))||!/<2-week|<2 week/i.test(rTxt(0)))errs.push('REF[0] steroid >2 wk / smoking any time / <2-wk URI missing');
  if(!/2 weeks/i.test(rTxt(4))||!/unilateral|one-sided/i.test(rTxt(4)))errs.push('REF[4] 2-week biopsy rule / one-sided PDL widening missing');
  if(!/rebound hypercalcemia/i.test(rTxt(5)))errs.push('REF[5] denosumab rebound hypercalcemia missing');
  if(!/2 weeks/i.test(rTxt(6))||!/≥5 mm/.test(rTxt(6))||!/extranodal extension/i.test(rTxt(6)))errs.push('REF[6] 2-wk rule / histologic ≥5 mm / AJCC 8 ENE missing');
  if(!/case report/i.test(rTxt(7))||!/do not stop CPAP/i.test(rTxt(7)))errs.push('REF[7] CPAP case report / do not stop CPAP missing');
  if(!REF[10].src.includes('iti18g1')||!REF[10].src.includes('shortsr')||REF[10].src.includes('iti18')||REF[10].src.includes('perio6'))errs.push('REF[10] src must use iti18g1 + shortsr (not iti18/perio6): '+JSON.stringify(REF[10].src));
  if(!/patzi/i.test(REF[11].k)||!/14\.2%/.test(rTxt(11)))errs.push('REF[11] patzi keyword or 14.2% sinusitis missing');
  if(!/96%/.test(rTxt(12))||!/93%/.test(rTxt(12))||!/79%/.test(rTxt(12)))errs.push('REF[12] 10-yr ~96% / irradiated ~93% & ~79% survival missing');
  if(!/82/.test(rTxt(13))||!/80/.test(rTxt(13))||!/2/.test(rTxt(13))||/0\.5 women/i.test(rTxt(13)))errs.push('REF[13] Steiner 82/80/2 or removed 0.5 women failed');
  if(!/8\.9%/.test(rTxt(14))||!/15\.0%/.test(rTxt(14))||!/8–12/.test(rTxt(14))||/~25%/.test(rTxt(14)))errs.push('REF[14] cleft 8.9%/15.0%, 8–12 y, or removed ~25% failed');
  if(!/congenital hemangioma/i.test(rTxt(15))||!/kaposiform hemangioendothelioma/i.test(rTxt(15)))errs.push('REF[15] congenital hemangioma / KHE missing');
  if(!/78%/.test(rTxt(16))||!/98%/.test(rTxt(16)))errs.push('REF[16] parotid FNA 78% / 98% missing');
  if(!/caution/i.test(rTxt(17))||/47%/.test(rTxt(17))||/70%/.test(rTxt(17)))errs.push('REF[17] Hyalgan caution or removed 47%/70% failed');
  if(!REF[18].src.includes('hyalsr26')||!/150–1,500/.test(rTxt(18))||/\[verify/i.test(rTxt(18)))errs.push('REF[18] hyalsr26 / 150–1,500 / no [verify failed');
  if(!/19%/.test(rTxt(20))||!/6%/.test(rTxt(20))||!/12\.6%/.test(rTxt(20))||!/21\.6%/.test(rTxt(20)))errs.push('REF[20] myxoma 19%/6%, CEOT 12.6%, GOC 21.6% missing');
  if(!/Author’s practice|Author's practice/i.test(rTxt(21))||!/11–14 mm/.test(rTxt(22))||!/2\.19/.test(rTxt(22)))errs.push('REF[21]/[22] softened narrow implants, ITI 11–14 mm zirconia, or bruxism OR 2.19 missing');
  if(!/oxcarbazepine/i.test(rTxt(23))||!/every new TN|all new TN|MRI.*TN/i.test(rTxt(23))||!/do not delay/i.test(rTxt(23))||!/≥12 L\/min/.test(rTxt(23)))errs.push('REF[23] EAN TN / EULAR GCA / EAN cluster missing');
  if(!/10 studies|10 RCTs/i.test(rTxt(24))||!/1,919/.test(rTxt(24))||!/19/.test(rTxt(24))||!/without bone augmentation/i.test(rTxt(24)))errs.push('REF[24] Cochrane 2026 figures/scope missing');

  // Calc checks
  newPatient();S.wt=70;S.pf.age='40';
  const ch=calcHTML();
  if(/6\.6%/.test(ch)||/≥11%/.test(ch)||!/7%/.test(ch)||!/11%/.test(ch))errs.push('Calc RCRI must show 7% and 11% (not 6.6% or ≥11%)');
  if(/malamed/.test(ch)||!/epi14/.test(ch)||!/lidoLbl/.test(ch)||!/mepiLbl/.test(ch))errs.push('Calc LA must cite FDA labels + epi14 (not malamed)');
  if(!/apiLbl/.test(ch)||!/rivLbl/.test(ch)||!/dabLbl/.test(ch)||!/edoLbl/.test(ch))errs.push('Calc DOAC card must cite all 4 FDA label links');
  S.wt=40;S.cx={ht:'100',sex:'f'};
  const sc=sedScale();
  if(!Number.isFinite(sc.ibw)||!Number.isFinite(sc.dex)||!Number.isFinite(sc.ket)||/Infinity|NaN/.test(sedTab()))errs.push('sedScale/sedTab produced non-finite value at ht=100, sex=f, wt=40');

  // IO checks
  const ioTxt=IO.flatMap(([g,its])=>[g,...its.map(x=>x[1])]).join(' | ');
  for(const rx of [/site marking|mark/i,/airway.*aspiration|aspiration.*airway/i,/blood loss/i,/steril/i,/60 min/i,/equipment/i,/recovery/i]){
   if(!rx.test(ioTxt))errs.push('IO missing '+rx);
  }
  if(!/author’s draft/i.test(ioTxt))errs.push('IO lost author’s draft label');
  return errs;
 });
 same(res,[],'Batch 22 P2 guideline & evidence updates');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('3. All 25 Ref cards are publicly readable in Colleague mode with zero private Drive/Readwise refs and chk 2026-12-26',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const PRIV=/drive\.google\.com|read\.readwise\.io/;
  const errs=[];
  if(REF.length!==25)errs.push('REF.length='+REF.length+', expected 25');
  REF.forEach((r,i)=>{
   if(r.chk!=='2026-12-26')errs.push(`REF[${i}] ${r.t}: chk=${r.chk}`);
   if(!r.src||!r.src.length)errs.push(`REF[${i}] ${r.t}: empty src`);
   for(const k of r.src||[]){
    const s=SRC[k];
    if(!s)errs.push(`REF[${i}] missing SRC.${k}`);
    else if(PRIV.test(s.u||''))errs.push(`REF[${i}] still cites private SRC.${k}`);
   }
  });
  view('ref');
  const sum=document.getElementById('refchk-sum')?.textContent||'';
  if(!/25 of 25 cards have a last-checked date\./.test(sum))errs.push('refchk-sum mismatch: '+sum);
  const vbody=document.getElementById('vbody');
  if(vbody.querySelectorAll('.auhid').length)errs.push('Colleague Ref view folded cards: '+vbody.querySelectorAll('.auhid').length);
  if([...vbody.querySelectorAll('a[href]')].some(a=>PRIV.test(a.getAttribute('href')||'')))errs.push('private href leaked in Colleague Ref view');
  if((M('tmd').refs||[]).includes('bontnhs'))errs.push('tmd.refs still cites dead bontnhs');
  for(const k of ['lect','goodson','perio6','bontnhs'])if(!SRC[k])errs.push('baseline SRC key deleted: '+k);
  return errs;
 });
 same(res,[],'all 25 Ref cards public & dated 2026-12-26');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('4. Verified public primary SRC additions/upgrades, SRC_GL registrations, refreshed chk dates, and zero [verify] queue items',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const errs=[];
  const reqChk=['rcs','bmj','dctmd','dcscore','gramp','bont','prptmj','fillervis','cochimp','sux','shortsr','iti18g1','hyalsr26','eantn','eulargca','eancl','aapih','ascosg','padss','padss03','epi14','cephSt','botoxLbl','dysportLbl','xeominLbl','kybellaLbl','ketLbl','midazLbl','fentLbl','ondanLbl','lidoLbl','mepiLbl','priloLbl','artiLbl','bupiLbl','apiLbl','rivLbl','edoLbl','dabLbl','hyalgan'];
  for(const k of reqChk){
   const s=SRC[k];
   if(!s){errs.push('missing SRC.'+k);continue}
   if(!/^https:\/\//.test(s.u||''))errs.push(`SRC.${k} bad url: ${s.u}`);
   if(s.chk!=='2026-12-26')errs.push(`SRC.${k} chk=${s.chk}, expected 2026-12-26`);
  }
  if(!/June 6, 2016/i.test(SRC.dcscore?.v||''))errs.push('SRC.dcscore missing June 6, 2016 stamp');
  if(!/42677885/.test(SRC.cochimp?.u||'')||!/2026/.test(SRC.cochimp?.v||''))errs.push('SRC.cochimp not updated to 2026 PMID 42677885');
  if(!/04a4e6f5-6fa1-42e1-a3f9-21fca7786b15/.test(SRC.sux?.u||''))errs.push('SRC.sux not pointing to DailyMed Anectine label');
  const reqGl=['botoxLbl','dysportLbl','xeominLbl','kybellaLbl','ketLbl','midazLbl','fentLbl','ondanLbl','lidoLbl','mepiLbl','priloLbl','artiLbl','bupiLbl','apiLbl','rivLbl','edoLbl','dabLbl','hyalgan','ketIM11','esaicPod24','ponv20','af23','neckmass17','asconeck19','ajcc8hn','efpsock19','iti23load','iti18g1','itizyg23','eantn','eulargca','eancl','aapih','ascosg'];
  for(const k of reqGl)if(!SRC_GL.includes(k))errs.push('SRC_GL missing '+k);
  const scripts=[...document.querySelectorAll('script:not([src])')].map(s=>s.textContent).join('\n');
  if(rqItems(scripts).length!==0)errs.push('rqItems non-empty: '+rqItems(scripts).length);
  return errs;
 });
 same(res,[],'SRC additions, upgrades, SRC_GL, and 0 [verify]');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('5. General case (60 seeded Ref/Calc/PADSS sweeps) enforces zero NaN/Infinity, zero private links, pediatric 270 mg mepivacaine cap, PADSS pain guard, and zero storage/URL leaks',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  let seed=2026122622;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const PRIV=/drive\.google\.com|read\.readwise\.io/;
  const queries=['patzi','nikolsky','hyaluronidase','ameloblastoma','narrow ridge','external hex','trigeminal','amoxicillin','steiner','wpw','kybella',''];
  const errs=[];
  const baseKeys=Object.keys(localStorage).sort();

  for(let i=0;i<60;i++){
   newPatient();
   const age=3+Math.floor(rnd()*88);
   const wt=12+Math.floor(rnd()*169);
   const ht=90+Math.floor(rnd()*111);
   const sex=rnd()<0.5?'m':'f';
   S.pf.age=String(age);S.wt=wt;
   const pp=['0','1','2'][i%3];
   S.cx={ht:String(ht),sex,scr:(0.5+rnd()*3.5).toFixed(1),pv:'2',pa:'2',pn:'2',pb:'2',pp};
   const lr=laRows(wt,laKid());
   if(age<18){
    const mepi=lr.find(x=>/Mepivacaine/.test(x.n));
    if(mepi&&mepi.mg>270)errs.push(`case ${i}: age ${age}, wt ${wt} mepivacaine ${mepi.mg}>270`);
   }
   const pd=cxBody().padss;
   if(pp==='0'&&/meets the discharge score/i.test(pd))errs.push(`case ${i}: PADSS pp=0 still met discharge: ${pd}`);
   const cHtml=calcHTML();
   if(/\b(?:NaN|Infinity|undefined)\b/.test(cHtml))errs.push(`case ${i}: NaN/Infinity/undefined in calcHTML`);

   S.refq=queries[i%queries.length];
   view('ref');
   const appEl=document.getElementById('app');
   if(/\b(?:NaN|Infinity|undefined)\b/.test(appEl.innerHTML))errs.push(`case ${i}: NaN/Infinity/undefined in ref query=${S.refq}`);
   if([...appEl.querySelectorAll('a[href]')].some(a=>PRIV.test(a.getAttribute('href')||'')))errs.push(`case ${i}: private href leaked on ref query=${S.refq}`);
   if(location.search||(location.hash&&location.hash!=='#ref'))errs.push(`case ${i}: URL leak ${location.search+location.hash}`);
   const extra=Object.keys(localStorage).filter(k=>!baseKeys.includes(k));
   if(extra.length)errs.push(`case ${i}: unexpected localStorage ${extra}`);
   if(sessionStorage.length)errs.push(`case ${i}: sessionStorage non-empty`);
   if(errs.length)break;
  }
  return errs;
 });
 same(res,[],'60 seeded Ref/Calc/PADSS sweeps');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('6. Mobile 320/390 px, 4-theme contrast/overflow, and >=44 px touch targets on Ref, Calc, and Intraop views',async()=>{
 for(const o of [{},{dark:true},{hc:true},{hc:true,dark:true}]){
  const p=await app({...o,mode:'colleague'}),k=JSON.stringify(o),minCR=o.hc?7:4.5;
  const screens=[
   ['ref',()=>{newPatient();S.refq='';view('ref');document.querySelectorAll('#vbody details.box').forEach((d,i)=>{if(i===1||i===2||i===3||i===10||i===24)d.open=true})}],
   ['calc',()=>{newPatient();S.pf.age='40';S.wt=85;S.cx={ht:'175',sex:'m',scr:'1.0'};view('calc');document.querySelectorAll('#vbody details.box').forEach(d=>{if(/Discharge readiness|ASA class|Local anesthetic|DOAC/.test(d.textContent))d.open=true})}],
   ['io',()=>{newPatient();S.pf.proc='high';S.pf.anes='sed';S.atab='io';asmtView()}]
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

test('7. Release versions stay synced across release files at v3.80.0 with Batch 22 heading and preserved v3.79.1 and v3.79.0 entries',async()=>{
 const idx=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
 const sw=fs.readFileSync(path.join(ROOT,'sw.js'),'utf8');
 const ho=fs.readFileSync(path.join(ROOT,'handouts','index.html'),'utf8');
 const cl=fs.readFileSync(path.join(ROOT,'CHANGELOG.md'),'utf8');
 const ver=(idx.match(/const VER='([^']+)'/)||[])[1];
 const ch0=(idx.match(/const CHANGES=\[\s*\{v:'([^']+)'/)||[])[1];
 const swV=(sw.match(/const VERSION\s*=\s*'([^']+)'/)||[])[1];
 const hoV=(ho.match(/const CONTENT_VERSION='([^']+)'/)||[])[1];
 const clH=(cl.match(/^## v([^\n]+)/m)||[])[1]||'';
 const cl380=(cl.match(/^## v(3\.80\.0[^\n]+)/m)||[])[1]||'';
 const cl3791=(cl.match(/^## v(3\.79\.1[^\n]+)/m)||[])[1]||'';
 const cl3790=(cl.match(/^## v(3\.79\.0[^\n]+)/m)||[])[1]||'';
 must(ver==='3.80.0'&&ch0===ver,'VER/CHANGES[0].v mismatch: '+ver+' vs '+ch0);
 must(swV&&swV.endsWith('-v'+ver),'sw.js VERSION mismatch: '+swV);
 must(hoV===ver,'handouts/index.html CONTENT_VERSION mismatch: '+hoV);
 must(clH.startsWith(ver),'CHANGELOG top heading mismatch: '+clH);
 must(cl380&&/Batch 22/i.test(cl380),'CHANGELOG 3.80.0 Batch 22 heading missing: '+cl380);
 must(cl3791&&/PWA Shortcut/i.test(cl3791),'CHANGELOG 3.79.1 heading missing: '+cl3791);
 must(cl3790&&/Batch 21/i.test(cl3790),'CHANGELOG 3.79.0 heading missing: '+cl3790);
});

(async()=>{
 const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'text/plain'});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;
 const exe=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||process.env.COMPASS_CHROMIUM_EXECUTABLE;
 browser=await chromium.launch(exe?{executablePath:exe}:{});let bad=0;
 for(const [n,fn] of tests){try{await fn();console.log('  ✓ '+n)}catch(e){bad++;console.log('  ✗ '+n+'\n      '+String(e.message).split('\n')[0])}}
 console.log(`\nAcceptance (batch22-ref-calc): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==7?1:0);
})();
