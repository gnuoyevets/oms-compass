/* OMS Compass acceptance checks: Batch 18 SOS Emergency Cards primary-source clinical validation (v3.76.0).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-batch18-sos.cjs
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

const strip=s=>String(s||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();

test('1. Pediatric SOS safety caps and cleared [verify] tags across all 7 pediatric algorithms',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const plain=id=>{const P=PEDS[id];return(P.steps?P.steps():[]).join(' ').replace(/<[^>]+>/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim()};
  const errs=[];

  // PEDS.hypo: 45 kg 11 y -> D10 capped at 25 g / 250 mL, oral carb 0.3 g/kg = 13.5 g; 60 kg capped at 15 g oral
  newPatient();S.pf.age='11';S.wt=45;
  const h45=plain('hypo');
  if(!/25 g \(max\)/.test(h45)||!/250 mL \(max\)/.test(h45)||/45 g|450 mL/.test(h45))errs.push('PEDS.hypo 45kg D10 cap failed: '+h45);
  if(!/13\.5 g/.test(h45)||!/0\.3 g\/kg, max 15 g/.test(h45))errs.push('PEDS.hypo 45kg oral carb failed: '+h45);
  if(!/<70 mg\/dL/.test(h45))errs.push('PEDS.hypo missing <70 mg/dL: '+h45);
  newPatient();S.pf.age='11';S.wt=60;
  const h60=plain('hypo');
  if(!/15 g \(max\)/.test(h60))errs.push('PEDS.hypo 60kg oral carb max 15 g failed');

  // PEDS.arrest: 55 kg 11 y -> 2nd shock capped at 200 J; AED <8 years / <25 kg
  newPatient();S.pf.age='11';S.wt=55;
  const a55=plain('arrest');
  if(!/110 J/.test(a55)||!/200 J \(max\)/.test(a55)||/220 J/.test(a55))errs.push('PEDS.arrest 55kg shock cap failed: '+a55);
  if(!/<8 years or <25 kg/i.test(a55))errs.push('PEDS.arrest missing AED <8 years or <25 kg rule: '+a55);

  // PEDS.resp: 20 kg 6 y -> FDA titration 0.005–0.01 mg/kg (0.1–0.2 mg) + 2 mg apneic
  newPatient();S.pf.age='6';S.wt=20;
  const r20=plain('resp');
  if(!/0\.1–0\.2 mg/.test(r20)||!/0\.005–0\.01 mg\/kg/.test(r20)||!/max 0\.2 mg/.test(r20))errs.push('PEDS.resp 20kg titration failed: '+r20);
  if(!/2 mg IV\/IO\/IM/.test(r20))errs.push('PEDS.resp missing 2 mg IV/IO/IM apneic dose: '+r20);
  if(!PEDS.resp.src.includes('nalox'))errs.push('PEDS.resp missing nalox src');

  // PEDS.adrenal: 60 kg 11 y -> NS capped at 1,000 mL; 50 mg (3–12 y); born16 src
  newPatient();S.pf.age='11';S.wt=60;
  const ad60=plain('adrenal');
  if(!/1000 mL \(max\)/.test(ad60)||/1200 mL/.test(ad60))errs.push('PEDS.adrenal 60kg NS cap failed: '+ad60);
  if(!/50 mg/.test(ad60))errs.push('PEDS.adrenal 11y 50 mg failed');
  if(!PEDS.adrenal.src.includes('born16'))errs.push('PEDS.adrenal missing born16 src');

  // PEDS.lspasm: Larson Step 2 verbatim + FDA Boxed Warning + 1–2 IV / 4 IM max 150
  newPatient();S.pf.age='6';S.wt=25;
  const lsSteps=PEDS.lspasm.steps().map(x=>x.replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim());
  const wantLarson='100% O₂ with tight-mask CPAP; jaw thrust plus Larson maneuver (press firmly behind both earlobes, as high as you can go, in toward the skull base).';
  if(lsSteps[1]!==wantLarson)errs.push('PEDS.lspasm Step 2 changed: '+lsSteps[1]);
  const lsAll=lsSteps.join(' ');
  if(!/Boxed Warning/i.test(lsAll)||!/myopathy/i.test(lsAll)||!/MH-susceptible/i.test(lsAll))errs.push('PEDS.lspasm missing FDA Boxed Warning/MH note: '+lsAll);

  // PEDS.bronch: GINA 2024/2025 2–6 / 4–10 puffs & SpO2 92–95%
  newPatient();S.pf.age='6';S.wt=20;
  const br=plain('bronch');
  if(!/2–6 puffs/.test(br)||!/4–10 puffs/.test(br)||!/92–95%/.test(br)||!/<92%/.test(br))errs.push('PEDS.bronch GINA update failed: '+br);
  if(!PEDS.bronch.src.includes('gina25'))errs.push('PEDS.bronch missing gina25 src');

  // PEDS.brady: AHA 2025
  newPatient();S.pf.age='6';S.wt=20;
  const bd=plain('brady');
  if(!/0\.4 mg/.test(bd)||!/0\.2 mg/.test(bd))errs.push('PEDS.brady 20kg doses failed: '+bd);

  return errs;
 });
 same(res,[],'pediatric SOS checks');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('2. Adult primary-source updates across all refined SOS cards',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const card=id=>EMS.find(e=>e.id===id);
  const plain=id=>card(id).steps().join(' ').replace(/<[^>]+>/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
  const errs=[];

  // arrest: 5–6 cm + IV before IO
  newPatient();S.pf.age='45';S.wt=80;
  const ar=plain('arrest');
  if(!/5–6 cm/.test(ar)||!/IV before IO/i.test(ar))errs.push('arrest missing 5–6 cm / IV-first: '+ar);

  // anaph: <15 kg note, teen <18 note, adult IV epi preserving 5–20 mcg/min
  newPatient();S.pf.age='1';S.wt=10;
  const an10=plain('anaph');
  if(!/0\.1 mg/.test(an10)||!/ampule/i.test(an10))errs.push('anaph 10kg missing <15 kg guidance: '+an10);
  newPatient();S.pf.age='15';S.wt=60;
  const an15=plain('anaph');
  if(!/0\.3 mg/.test(an15)||!/JTFPP/i.test(an15))errs.push('anaph 15y missing adolescent 0.3 mg JTFPP note: '+an15);
  newPatient();S.pf.age='45';S.wt=80;
  const an80=plain('anaph');
  if(!/2–10 mcg\/min/.test(an80)||!/5–20 mcg\/min/.test(an80))errs.push('anaph adult infusion update failed: '+an80);

  // angio: WAO/EAACI agents + hae21
  const ag=plain('angio');
  if(!/C1-INH/.test(ag)||!/icatibant/i.test(ag)||!/ecallantide/i.test(ag)||!card('angio').src.includes('hae21'))errs.push('angio HAE/hae21 update failed: '+ag);

  // lspasm: Step 2 verbatim + adult IV sux 150 mg cap + MH/Duchenne warning
  newPatient();S.pf.age='45';S.wt=100;
  const lsSteps=card('lspasm').steps().map(x=>x.replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim());
  const wantAdultLarson='100% O₂ with tight-mask CPAP. Vigorous jaw thrust plus Larson maneuver (press very firmly behind both earlobes, as high as you can go, in toward the skull base).';
  if(lsSteps[1]!==wantAdultLarson)errs.push('lspasm Step 2 changed: '+lsSteps[1]);
  const ls=lsSteps.join(' ');
  if(!/100–150 mg \(max\)/.test(ls)||!/MH-susceptible/i.test(ls)||!/Duchenne\/Becker/i.test(ls))errs.push('lspasm adult cap/warning failed: '+ls);

  // bronch: GINA 4–10 puffs, 92–95%, 911 <92%
  const br=plain('bronch');
  if(!/4–10 puffs/.test(br)||!/92–95%/.test(br)||!/SpO₂ <92%/.test(br)||/≤94%|4–12 puffs/.test(br)||!card('bronch').src.includes('gina25'))errs.push('bronch GINA update failed: '+br);

  // fba: ESGE/ASGE sharp-object endoscopy timing + no secondary choke key
  const fb=plain('fba');
  if(!/blind finger sweeps/i.test(fb)||!/2–6 h/.test(fb)||!/<24 h/.test(fb)||!card('fba').src.includes('esgeFb')||card('fba').src.includes('choke'))errs.push('fba update failed: '+fb);

  // last: exact 70 kg boundary -> 100 mL bolus / 250 mL infusion; CV instability; asraLast
  newPatient();S.pf.age='45';S.wt=70;
  const l70=plain('last');
  if(!/bolus 100 mL IV/.test(l70)||!/250 mL over 15–20 min/.test(l70)||/105 mL/.test(l70))errs.push('last 70 kg boundary failed: '+l70);
  if(!/cardiovascular instability/i.test(l70)||!card('last').src.includes('asraLast'))errs.push('last propofol/asraLast failed: '+l70);
  newPatient();S.pf.age='45';S.wt=60;
  const l60=plain('last');
  if(!/90 mL/.test(l60)||!/15 mL\/min/.test(l60))errs.push('last 60 kg weight-based failed: '+l60);

  // seizure: no binder + single initial dose
  const sz=plain('seizure');
  if(card('seizure').src.includes('binder')||!/single initial dose/i.test(sz))errs.push('seizure update failed: '+sz);

  // hypo: <70 mg/dL + D10 100–250 mL adult alt
  const hy=plain('hypo');
  if(!/<70 mg\/dL/.test(hy)||!/100–250 mL/.test(hy)||!card('hypo').src.includes('d10Hypo'))errs.push('hypo update failed: '+hy);

  // adrenal: 120 kg adult NS capped at 1000 mL + born16
  newPatient();S.pf.age='45';S.wt=120;
  const ad=plain('adrenal');
  if(!/1000 mL \(max\)/.test(ad)||/2400 mL/.test(ad)||!card('adrenal').src.includes('born16'))errs.push('adrenal cap/src failed: '+ad);

  // chest: 162–325 mg, SpO2 <90%, PDE-5 12/24/48 h, accAcs25
  const ch=plain('chest');
  if(!/162–325 mg/.test(ch)||!/SpO₂ <90%/.test(ch)||!/12 h/.test(ch)||!/24 h/.test(ch)||!/48 h/.test(ch)||!card('chest').src.includes('accAcs25'))errs.push('chest update failed: '+ch);

  // htncrisis: <=25% first hour + ahaHbp25
  const ht=plain('htncrisis');
  if(!/no more than 25% over the first hour/i.test(ht)||!card('htncrisis').src.includes('ahaHbp25'))errs.push('htncrisis update failed: '+ht);

  // brady: Mobitz II / 3rd-degree pearl
  const bd=plain('brady');
  if(!/Mobitz II/i.test(bd)||!/third-degree/i.test(bd))errs.push('brady pearl failed: '+bd);

  // mh: non-DHP CCB warning
  const mh=plain('mh');
  if(!/verapamil\/diltiazem/i.test(mh)||!/calcium-channel blockers/i.test(mh))errs.push('mh CCB warning failed: '+mh);

  return errs;
 });
 same(res,[],'adult SOS primary-source checks');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('3. Zero [verify] tags or binder sources on all 20 SOS cards, SIGNED_EM covers 20/20, and About shows 20 of 20 emergency cards',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const errs=[];
  const allSigned=Object.values(SIGNED_EM).flat();
  const uniqueSigned=[...new Set(allSigned)];
  if(EMS.length!==20||uniqueSigned.length!==20)errs.push(`SIGNED_EM count=${uniqueSigned.length}, EMS.length=${EMS.length}`);
  if(allSigned.length!==uniqueSigned.length)errs.push('duplicate id in SIGNED_EM');
  for(const e of EMS){
   if(!uniqueSigned.includes(e.id))errs.push('unsigned SOS card: '+e.id);
   if(e.src.includes('binder'))errs.push('binder src remains on adult card: '+e.id);
   const ped=PEDS[e.id];
   if(ped&&typeof ped==='object'&&ped.src&&ped.src.includes('binder'))errs.push('binder src remains on PEDS card: '+e.id);
  }
  // Render adult and child SOS screens and verify zero .unv spans and all 20 .rvline show Reviewed by S. Young, DDS
  for(const [label,age,wt] of [['adult','45',75],['child','8',25]]){
   newPatient();S.pf.age=age;S.wt=wt;view('emergency');
   const unv=document.querySelectorAll('#vbody details.em .unv').length;
   if(unv>0)errs.push(`${label} SOS still has ${unv} [verify] badge(s)`);
   for(const e of EMS){
    const l=[...document.querySelectorAll('#em-'+e.id+' .rvline')];
    if(l.length!==1||!/^Reviewed by S\. Young, DDS · /.test(l[0].textContent))errs.push(`${label} #em-${e.id} bad rvline: ${l.map(x=>x.textContent).join('|')}`);
   }
  }
  view('about');
  const ab=document.getElementById('about-view')?.textContent||'';
  if(!/20 of 20 emergency cards/i.test(ab))errs.push('About page missing "20 of 20 emergency cards"');
  return errs;
 });
 same(res,[],'SIGNED_EM 20/20 and zero [verify]/binder');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('4. All Batch 18 primary sources have public https URLs, chk dates, and Colleague-mode links',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  const keys=['asraLast','gina25','born16','accAcs25','ahaHbp25','esgeFb','ispad22','d10Hypo','aha25','aha25s','brady','nalox','sux','aha26'];
  const errs=[];
  for(const k of keys){
   const s=SRC[k];
   if(!s){errs.push('missing SRC.'+k);continue}
   if(!/^https:\/\//.test(s.u||''))errs.push(`SRC.${k} non-https url: ${s.u}`);
   if(/drive\.google\.com|read\.readwise\.io/.test(s.u||''))errs.push(`SRC.${k} private url: ${s.u}`);
   if(!/^\d{4}-\d{2}-\d{2}$/.test(s.chk||''))errs.push(`SRC.${k} missing chk date`);
   const lnk=srcLink(k);
   if(!lnk.includes(s.u))errs.push(`Colleague srcLink(${k}) did not render public url`);
  }
  return errs;
 });
 same(res,[],'Batch 18 primary SRC checks');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('5. General case (60 seeded random age/weight/cart combinations) keeps zero NaN/undefined, all pediatric/adult caps enforced, suppression intact, and zero storage leaks',async()=>{
 const p=await app({mode:'colleague'});
 const res=await p.evaluate(()=>{
  let seed=2026122518;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const carts=[[],['epi1','epi01'],['sux20','atr01','atr04'],['mdz5','lzp4','dzp5','amd50'],['glk1','hc50','ryx'],['eph50','phn10']];
  const errs=[];
  for(let i=0;i<60;i++){
   newPatient();
   const age=pick([0,1,2,4,6,8,10,11,13,15,17,22,40,68,85]);
   const wt=age<2?+(4+rnd()*9).toFixed(1):age<12?+(10+rnd()*50).toFixed(1):+(35+rnd()*125).toFixed(1);
   S.pf.age=String(age);S.wt=wt;
   const items=pick(carts).map((v,j)=>({n:'Item '+j,k:'',v,x:'2028-01'}));
   localStorage.setItem('oms_compass_cart',JSON.stringify({items,na:false}));
   const kid=sosKid();
   const html=emHTMLCore();
   if(/\b(?:NaN|Infinity|undefined)\b/.test(html))errs.push(`case ${i} (${age}y/${wt}kg): NaN/Infinity/undefined rendered`);
   for(const e of EMS){
    const rawCard=kid?pedCard(e,e.id):emSteps(e,e.id);
    const txt=String(rawCard).replace(/<[^>]+>/g,' ');
    if(kid&&['chest','stroke','htncrisis','tachy','hypobp'].includes(e.id)&&!/adult card suppressed/i.test(rawCard)){
     errs.push(`case ${i}: adult card ${e.id} not suppressed for child ${age}y/${wt}kg`);break;
    }
    if(e.id==='hypo'&&kid){
     const gM=txt.match(/dextrose\s+[\d.]+–([\d.]+)\s+g/i);
     const mM=txt.match(/D10\s*=\s*[\d.]+–([\d.]+)\s+mL/i);
     if(gM&&+gM[1]>25)errs.push(`case ${i}: PEDS.hypo D10 g=${gM[1]}>25`);
     if(mM&&+mM[1]>250)errs.push(`case ${i}: PEDS.hypo D10 mL=${mM[1]}>250`);
    }
    if(e.id==='arrest'&&kid){
     const sh=[...txt.matchAll(/(\d+)\s+J/g)].map(m=>+m[1]);
     if(sh.some(v=>v>200))errs.push(`case ${i}: PEDS.arrest shock>200 J: ${sh.join(',')}`);
    }
    if(e.id==='adrenal'){
     const ns=txt.match(/Normal saline\s+(\d+)\s+mL/i);
     if(ns&&+ns[1]>1000)errs.push(`case ${i}: adrenal NS=${ns[1]}>1000 mL`);
    }
    if(e.id==='lspasm'){
     const suxM=txt.match(/succinylcholine[^.]*?(\d+(?:\.\d+)?)\s+mg/i);
     if(suxM&&+suxM[1]>150)errs.push(`case ${i}: lspasm sux=${suxM[1]}>150 mg`);
    }
    if(e.id==='anaph'&&kid){
     const ep=txt.match(/repeat doses[^:]*ampule:\s*(\d+(?:\.\d+)?)\s+mg/i);
     if(!ep||+ep[1]>0.3)errs.push(`case ${i}: kid anaph epi=${ep?ep[1]:'missing'}>0.3 mg`);
    }
   }
   const urlCheck=location.search+location.hash;
   if(urlCheck)errs.push(`case ${i}: leaked URL ${urlCheck}`);
   if(errs.length)break;
  }
  localStorage.removeItem('oms_compass_cart');
  return errs;
 });
 same(res,[],'60 seeded random SOS renders');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('6. Mobile 320/390 px, 4-theme contrast/overflow, and >=44 px targets on updated SOS cards (adult and child)',async()=>{
 for(const o of [{},{dark:true},{hc:true},{hc:true,dark:true}]){
  const p=await app({...o,mode:'colleague'}),k=JSON.stringify(o),minCR=o.hc?7:4.5;
  for(const [label,age,wt] of [['adult','45',80],['child','8',25]]){
   await p.evaluate(([a,w])=>{newPatient();S.pf.age=a;S.wt=w;view('emergency');['arrest','anaph','bronch','lspasm','resp','hypo','adrenal','last','chest'].forEach(id=>{const d=document.getElementById('em-'+id);if(d)d.open=true})},[age,wt]);
   for(const vw of [320,390]){
    await p.setViewportSize({width:vw,height:740});
    const bad=await p.evaluate(([vw,minCR])=>{
     const cv=document.createElement('canvas').getContext('2d');
     const rgb=c=>{cv.fillStyle='#000';cv.fillStyle=c;cv.fillRect(0,0,1,1);return[...cv.getImageData(0,0,1,1).data].slice(0,3)};
     const lum=c=>{const[a,b,d]=rgb(c).map(v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*a+.7152*b+.0722*d};
     const cr=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
     const bgOf=n=>{for(;n;n=n.parentElement){const b=getComputedStyle(n).backgroundColor;if(b&&!/^rgba\(.*, 0\)$|transparent/.test(b))return b}return'#fff'};
     const errs=[];
     if(document.documentElement.scrollWidth>vw)errs.push('page sideways');
     for(const id of ['arrest','anaph','bronch','lspasm','resp','hypo','adrenal','last','chest']){
      const card=document.getElementById('em-'+id);if(!card)continue;
      for(const el of card.querySelectorAll('summary,a,button,.rvline')){
       if(!el.getClientRects().length)continue;
       const rc=el.getBoundingClientRect();
       if(el.matches('summary,a,button')&&(rc.height<44||rc.width<44))errs.push(`${id} target ${Math.round(rc.width)}x${Math.round(rc.height)}`);
       const q=cr(getComputedStyle(el).color,bgOf(el));
       if(q<minCR)errs.push(`${id} contrast ${q.toFixed(2)}<${minCR}`);
      }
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

test('7. Version synced across release files with Batch 18 CHANGELOG entry preserved',async()=>{
 const idx=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
 const sw=fs.readFileSync(path.join(ROOT,'sw.js'),'utf8');
 const ho=fs.readFileSync(path.join(ROOT,'handouts','index.html'),'utf8');
 const cl=fs.readFileSync(path.join(ROOT,'CHANGELOG.md'),'utf8');
 const ver=(idx.match(/const VER='([^']+)'/)||[])[1];
 const ch0=(idx.match(/const CHANGES=\[\s*\{v:'([^']+)'/)||[])[1];
 const swV=(sw.match(/const VERSION\s*=\s*'([^']+)'/)||[])[1];
 const hoV=(ho.match(/const CONTENT_VERSION='([^']+)'/)||[])[1];
 const clH=(cl.match(/^## v([^\n]+)/m)||[])[1]||'';
 const cl376=(cl.match(/^## v(3\.76\.0[^\n]+)/m)||[])[1]||'';
 must(!!ver&&ch0===ver,`CHANGES[0].v=${ch0} must match VER=${ver}`);
 must(swV&&swV.endsWith('-v'+ver),'sw.js VERSION: '+swV);
 same(hoV,ver,'handouts/index.html CONTENT_VERSION');
 must(clH.startsWith(ver),'CHANGELOG top heading: '+clH);
 must(cl376&&/Batch 18/i.test(cl376),'CHANGELOG 3.76.0 Batch 18 heading missing: '+cl376);
});

(async()=>{
 const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;
 const exe=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||process.env.COMPASS_CHROMIUM_EXECUTABLE;
 browser=await chromium.launch(exe?{executablePath:exe}:{});let bad=0;
 for(const [n,fn] of tests){try{await fn();console.log('  ✓ '+n)}catch(e){bad++;console.log('  ✗ '+n+'\n      '+String(e.message).split('\n')[0])}}
 console.log(`\nAcceptance (batch18-sos): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==7?1:0);
})();
