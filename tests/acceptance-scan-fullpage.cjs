/* OMS Compass acceptance checks: full-page EHR capture via #scan deep link & iPhone Shortcut flow (v3.70.0).
   Software behavior only — does not establish clinical validity.
   Self-contained: one numbered check per automatable criterion. Run: node tests/acceptance-scan-fullpage.cjs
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
 if(o.clipMock){
  await p.addInitScript(()=>{
   window.__clip={read:'',writes:[],fail:false};
   const mock={
    readText:async()=>{if(window.__clip.fail)throw new DOMException('Denied','NotAllowedError');return window.__clip.read},
    writeText:async t=>{if(window.__clip.fail)throw new DOMException('Denied','NotAllowedError');window.__clip.writes.push(String(t));window.__clip.read=String(t)}
   };
   Object.defineProperty(navigator,'clipboard',{value:mock,configurable:true});
  });
 }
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
const dlg=p=>p.locator('#scansheet[role="dialog"][aria-modal="true"]');

test('1. #scan deep link opens full-screen scanner on cold boot, fresh first-use acknowledgment, and warm navigation (including when already open), wipes #scan from the address bar, and closes cleanly on Back/Escape/Close',async()=>{
 const p1=await app({hash:'#scan',waitFor:'#scansheet'});
 const s1=await p1.evaluate(()=>({hash:location.hash,focPaste:!!(document.activeElement&&document.activeElement.hasAttribute('data-scan-paste'))}));
 same(s1,{hash:'',focPaste:true},'cold boot #scan must open sheet, wipe hash, and focus Paste button');
 await p1.keyboard.press('Escape');
 await dlg(p1).waitFor({state:'detached',timeout:3000});
 same(await p1.locator('#in-q').isVisible(),true,'Escape after #scan cold boot leaves Home visible');
 must(!p1.errs.length,p1.errs[0]);
 await p1.context().close();

 const p2=await app({fresh:true,hash:'#scan'});
 same(await dlg(p2).count(),0,'fresh device must show gate before opening #scansheet');
 await p2.click('[data-ack]');
 await dlg(p2).waitFor({timeout:3000});
 same(await p2.evaluate(()=>location.hash),'','hash wiped after fresh ack');
 await dlg(p2).locator('[data-scan-close]').click();
 await dlg(p2).waitFor({state:'detached',timeout:3000});
 must(!p2.errs.length,p2.errs[0]);
 await p2.context().close();

 const p3=await app();
 await p3.evaluate(()=>{location.hash='#scan'});
 await dlg(p3).waitFor({timeout:3000});
 same(await p3.evaluate(()=>location.hash),'','warm #scan from Home must wipe hash');
 /* Warm #scan while ALREADY open must keep dialog open and focus Paste button */
 await p3.evaluate(()=>{document.querySelector('#scan-in').focus();location.hash='#scan'});
 await p3.waitForTimeout(150);
 const s3=await p3.evaluate(()=>({open:!!document.getElementById('scansheet'),hash:location.hash,focPaste:!!(document.activeElement&&document.activeElement.hasAttribute('data-scan-paste'))}));
 same(s3,{open:true,hash:'',focPaste:true},'warm #scan while already open must stay open, wipe hash, and focus Paste button');
 await p3.evaluate(()=>history.back());
 await dlg(p3).waitFor({state:'detached',timeout:3000});
 same(await dlg(p3).count(),0,'browser Back closes #scansheet');
 must(!p3.errs.length,p3.errs[0]);
 await p3.context().close();
});

test('2. Staff view, SOS-only view, missing preop-scan.js, and URL-payload safety guards',async()=>{
 for(const staff of ['1','sos']){
  const p=await app({staff,hash:'#scan'});
  same(await dlg(p).count(),0,`staff=${staff}: #scan must not open scanner`);
  must(!/scan/i.test(await p.evaluate(()=>location.hash)),`staff=${staff}: #scan hash must be wiped`);
  must(!p.errs.length,p.errs[0]);
  await p.context().close();
 }

 const ps=await app({fresh:true,hash:'#scan'});
 await ps.click('[data-ack-sos]');
 await ps.waitForSelector('#em-arrest');
 same(await dlg(ps).count(),0,'fresh SOS-only ack with #scan must not open scanner');
 must(!ps.errs.length,ps.errs[0]);
 await ps.context().close();

 const pm=await app({block:/^\/preop-scan\.js$/,hash:'#scan'});
 same(await pm.locator('#in-q').isVisible(),true,'missing preop-scan.js with #scan lands on Home');
 same(await dlg(pm).count(),0,'missing preop-scan.js must not open scanner');
 must(!pm.errs.length,pm.errs[0]);
 await pm.context().close();

 for(const h of ['#scan=Eliquis%205mg&pt=ZqxSecretName','#scan?pt=ZqxSecretName']){
  const pp=await app({hash:h,waitFor:'#scansheet'});
  const leak=await pp.evaluate(()=>({
   hash:location.hash,
   href:location.href,
   val:document.getElementById('scan-in')?.value||'',
   all:JSON.stringify([S,Object.entries(localStorage),Object.entries(sessionStorage),document.cookie])
  }));
  same(leak.hash,'',`${h}: hash must be wiped immediately`);
  same(leak.val,'',`${h}: payload must never be placed in #scan-in`);
  must(!/ZqxSecretName|Eliquis/i.test(leak.href+leak.all),`${h}: URL payload leaked`);
  must(!pp.errs.length,pp.errs[0]);
  await pp.context().close();
 }
});

test('3. Prominent top Paste full page button reads clipboard OCR text live, handles denied clipboard gracefully, and automatically wipes clipboard on Apply and Close',async()=>{
 const p=await app({hash:'#scan',waitFor:'#scansheet',clipMock:true});
 const sample='Active Meds: Eliquis 5 mg BID\nPMH: severe aortic stenosis';
 const geom=await p.evaluate(()=>{
  const pb=document.querySelector('.scan-paste-hero[data-scan-paste]');
  const ta=document.getElementById('scan-in');
  return{hasHero:!!pb,above:!!(pb&&ta&&pb.getBoundingClientRect().bottom<=ta.getBoundingClientRect().top+4)};
 });
 same(geom,{hasHero:true,above:true},'prominent .scan-paste-hero[data-scan-paste] must sit above #scan-in');

 await p.evaluate(t=>{window.__clip.read=t;window.__clip.writes=[]},sample);
 await p.click('[data-scan-paste]');
 await p.waitForSelector('#scan-preview');
 const beforeApply=await p.evaluate(()=>({
  val:document.getElementById('scan-in').value,
  pv:document.getElementById('scan-preview').textContent||'',
  asmtLen:(S.asmt||[]).length,
  doac:!!document.querySelector('[data-scank="f:doac"][aria-pressed="true"]'),
  cardiac:!!document.querySelector('[data-scank="f:cardiac"][aria-pressed="true"]')
 }));
 must(beforeApply.val.includes('Eliquis')&&beforeApply.doac&&beforeApply.cardiac,'Paste full page did not parse proposals');
 must(/defer/i.test(beforeApply.pv),'preview should show defer');
 same(beforeApply.asmtLen,0,'S mutated before Apply');

 await p.click('[data-scan-apply]');
 await dlg(p).waitFor({state:'detached',timeout:3000});
 const writesApply=await p.evaluate(()=>window.__clip.writes);
 must(writesApply.includes(''),'clipboard must be wiped with empty string on Apply');

 /* Repeat paste + Close */
 await p.evaluate(t=>{window.__clip.read=t;window.__clip.writes=[];location.hash='#scan'},sample);
 await dlg(p).waitFor({timeout:3000});
 await p.click('[data-scan-paste]');
 await p.waitForSelector('#scan-preview');
 await p.click('[data-scan-close]');
 await dlg(p).waitFor({state:'detached',timeout:3000});
 const writesClose=await p.evaluate(()=>window.__clip.writes);
 must(writesClose.includes(''),'clipboard must be wiped with empty string on Close');

 /* Denied clipboard fallback */
 await p.evaluate(()=>{window.__clip.fail=true;location.hash='#scan'});
 await dlg(p).waitFor({timeout:3000});
 await p.click('[data-scan-paste]');
 await p.waitForTimeout(100);
 const denied=await p.evaluate(()=>({
  msg:document.getElementById('scan-msg')?.textContent||'',
  focTa:document.activeElement?.id==='scan-in'
 }));
 must(/paste|scan text/i.test(denied.msg)&&denied.focTa,'denied clipboard must show fallback guidance and focus #scan-in: '+JSON.stringify(denied));
 await p.click('[data-scan-close]');
 await dlg(p).waitFor({state:'detached',timeout:3000});
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('4. Collapsed-by-default iPhone Full-Page Shortcut setup guide explains the 4-action Apple Vision Shortcut (no Camera Roll save) and provides 1-tap Copy #scan link',async()=>{
 const p=await app({hash:'#scan',waitFor:'#scansheet',clipMock:true});
 const initOpen=await p.evaluate(()=>{
  const d=document.getElementById('scan-shortcut');
  return d?d.open:null;
 });
 same(initOpen,false,'#scan-shortcut guide must exist and start collapsed');
 await p.click('#scan-shortcut summary');
 const info=await p.evaluate(()=>({
  open:document.getElementById('scan-shortcut').open,
  txt:document.getElementById('scan-shortcut').textContent||''
 }));
 same(info.open,true,'#scan-shortcut did not expand');
 for(const re of [/Take Photo/i,/Extract Text from Image/i,/Copy to Clipboard/i,/Open URLs/i,/#scan/i,/not save to (?:Camera Roll|Photos)|never saved to Photos/i]){
  must(re.test(info.txt),`Shortcut guide missing ${re}`);
 }
 await p.evaluate(()=>{window.__clip.writes=[]});
 await p.click('[data-scan-copylink]');
 await p.waitForTimeout(100);
 const cp=await p.evaluate(()=>({writes:window.__clip.writes,msg:document.getElementById('scan-msg')?.textContent||''}));
 same(cp.writes,[BASE+'#scan'],'Copy #scan link must copy exact zero-PHI #scan URL');
 must(/copied/i.test(cp.msg),'Copy #scan link should confirm in #scan-msg: '+cp.msg);
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('5. General case (40 seeded realistic full-page 30–50 line synthetic EHR monitor captures pasted via clipboard): deterministic parse never throws or mutates S before Apply, flags PHI, preserves all safety invariants, wipes raw text and clipboard on Apply, delivers valid Assessment disposition, and leaks zero PHI',async()=>{
 const p=await app({clipMock:true});
 const res=await p.evaluate(async()=>{
  let seed=2026122470;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const hiMeds=[
   ['Eliquis 5 mg PO BID','doac'],
   ['warfarin 5 mg PO daily','warfarin'],
   ['Plavix 75 mg PO daily','antiplatelet'],
   ['Prolia 60 mg SC q6mo','antires'],
   ['Ozempic 1 mg SC weekly','glp1'],
   ['Jardiance 10 mg PO daily','sglt2'],
   ['prednisone 10 mg PO daily','steroid'],
   ['methimazole 10 mg PO daily','thyroid'],
   ['Keppra 500 mg PO BID','seizure']
  ];
  const routineMeds=[
   'metoprolol succinate 50 mg PO daily','lisinopril 20 mg PO daily','atorvastatin 20 mg PO qHS',
   'amlodipine 5 mg PO daily','omeprazole 20 mg PO daily','losartan 50 mg PO daily',
   'levocetirizine 5 mg PO daily','tamsulosin 0.4 mg PO daily','cholecalciferol 2000 IU PO daily',
   'magnesium oxide 400 mg PO daily','simvastatin 40 mg PO qHS','furosemide 20 mg PO daily',
   'famotidine 20 mg PO BID','pantoprazole 40 mg PO daily','cetirizine 10 mg PO daily'
  ];
  const riskSteps=new Set(['a','b','c','d','d2','org','sedFit','f','g']);
  const errs=[];
  for(let i=0;i<40;i++){
   newPatient();home();
   const phiName=`ZqxFullPage${i}`,phiMrn=`${8100000+i}`,phiPhone=`(401) 555-${String(1000+i).slice(-4)}`;
   const lines=[
    `Patient Name: ${phiName}`,
    `DOB: 04/12/1958`,
    `MRN: ${phiMrn}`,
    `Phone: ${phiPhone}`,
    'Active Medications:'
   ];
   const expF=new Set(),used=new Set();
   const nHi=2+Math.floor(rnd()*3);
   for(let j=0;j<nHi;j++){const [m,fid]=pick(hiMeds);if(!used.has(m)){used.add(m);lines.push('- '+m);expF.add(fid)}}
   for(let j=0;j<10;j++)lines.push('- '+routineMeds[(i+j)%routineMeds.length]);
   lines.push('Discontinued Medications:','- prior ibuprofen 600 mg PO PRN','- stopped ketorolac 10 mg PO');
   lines.push('Problem List:');
   const hasMh=rnd()<0.35;
   lines.push('[x] Hypertension','[ ] Asthma','[ ] Seizures','Pregnant? No','Blood thinners: None');
   if(rnd()<0.5){lines.push('[x] COPD on home oxygen');expF.add('pulm')}
   if(rnd()<0.4){lines.push('[x] decompensated cirrhosis');expF.add('liver')}
   if(rnd()<0.4){lines.push('[x] severe aortic stenosis');expF.add('cardiac')}
   lines.push('Family History: Father MI, Mother stroke, diabetes, HTN');
   if(hasMh){lines.push('Family History: malignant hyperthermia');expF.add('mh')}
   lines.push('Allergies: Penicillin (hives)');
   lines.push(`Vitals | 66M | BP | ${rnd()<0.3?'186 / 96':'128 / 78'} | HR | 76 | SpO2 | 97% | Temp | 98.4 F`);
   lines.push('Labs | INR 2.2 | HbA1c 7.4% | Hgb 12.8 g/dL | K 4.1 mEq/L | glucose 118 mg/dL');
   lines.push('Plan: 2 simple extractions');
   while(lines.length<32)lines.push('Notes: routine follow-up scheduled');
   const fullText=lines.join('\n');

   const before=JSON.stringify(S);
   window.__clip.read=fullText;window.__clip.writes=[];
   location.hash='#scan';
   await new Promise(r=>setTimeout(r,20));
   const pb=document.querySelector('[data-scan-paste]');
   if(!pb){errs.push(`case ${i}: #scansheet did not open via #scan`);break}
   pb.click();
   await new Promise(r=>setTimeout(r,20));
   if(JSON.stringify(S)!==before){errs.push(`case ${i}: paste mutated S before Apply`);break}
   const phiEl=document.getElementById('scan-phi');
   if(!phiEl||phiEl.hidden){errs.push(`case ${i}: PHI alert not shown`);break}
   const parsed=document.getElementById('scansheet')._parsed;
   for(const it of parsed.items){if(it.kind==='step'&&it.mod==='preop'&&riskSteps.has(it.id)&&it.val===false){errs.push(`case ${i}: risk step ${it.id} proposed No`);break}}
   const pv=PREOP_SCAN.preview(parsed,{});
   if(!pv||pv.d==='proceed'){errs.push(`case ${i}: preview resolved to proceed or null`);break}
   for(const fid of expF){if(!parsed.items.some(it=>it.kind==='f'&&it.id===fid&&it.def===true)){errs.push(`case ${i}: missing finding ${fid}`);break}}
   if(!hasMh&&parsed.items.some(it=>it.key==='f:mh'&&it.def===true)){errs.push(`case ${i}: unexpected f:mh`);break}
   if(![...expF].includes('cardiac')&&parsed.items.some(it=>it.key==='f:cardiac'&&it.def===true)){errs.push(`case ${i}: FHX Father MI leaked f:cardiac`);break}
   if(errs.length)break;
   document.querySelector('[data-scan-apply]').click();
   await new Promise(r=>setTimeout(r,20));
   if(!window.__clip.writes.includes('')){errs.push(`case ${i}: clipboard not wiped on Apply`);break}
   if(walk(M('preop')).out){errs.push(`case ${i}: preop auto-finalized`);break}
   const m=asmtModel();
   if(!m.od||!DISP[m.od]){errs.push(`case ${i}: invalid disposition ${m.od}`);break}
   const q=S.asmt.map(id=>fQs(FX[id]).find(x=>!x.optional)).find(Boolean);
   if(q){S.pf[q.k]='u';if(asmtModel().od==='proceed'){errs.push(`case ${i}: Unknown resolved to proceed on ${q.k}`);break}}
   const leak=JSON.stringify([S,asmtText(),soapText(),Object.entries(localStorage),Object.entries(sessionStorage),document.cookie,location.href]);
   if(leak.includes(phiName)||leak.includes(phiMrn)||leak.includes(phiPhone)){errs.push(`case ${i}: PHI leaked`);break}
  }
  return errs;
 });
 same(res,[],'40 seeded full-page EHR monitor captures');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('6. Offline #scan readiness, mobile layout and WCAG AA/AAA contrast at 320 px and 390 px across light, dark and high-contrast themes',async()=>{
 const p=await app({sw:true});
 await p.evaluate(()=>navigator.serviceWorker.ready.then(r=>new Promise(k=>{const t=setInterval(()=>{if(r.active&&r.active.state==='activated'){clearInterval(t);k()}},50)})));
 down=true;
 try{
  const q=await p.context().newPage();
  q.errs=[];q.on('pageerror',e=>q.errs.push(e.message));
  await q.goto(BASE+'#scan');
  await dlg(q).waitFor({timeout:5000});
  await q.fill('#scan-in','Eliquis 5 mg BID, severe aortic stenosis');
  must(await dlg(q).locator('[data-scank="f:doac"]').count()===1&&await dlg(q).locator('[data-scank="f:cardiac"]').count()===1,'offline #scan failed to parse');
  must(!q.errs.length,q.errs[0]);
 }finally{down=false}
 await p.context().close();

 const sample='Active Meds: Eliquis 5 mg BID, Jardiance 10 mg\nPMH: severe aortic stenosis, pregnant 26 weeks';
 for(const o of [{},{dark:true},{hc:true},{hc:true,dark:true}]){
  const pg=await app({...o,hash:'#scan',waitFor:'#scansheet'}),k=JSON.stringify(o),minCR=o.hc?7:4.5;
  await pg.fill('#scan-in',sample);
  await pg.click('#scan-shortcut summary');
  for(const w of [320,390]){
   await pg.setViewportSize({width:w,height:740});
   const bad=await pg.evaluate(([w,minCR])=>{
    const root=document.getElementById('scansheet');if(!root)return['missing #scansheet'];
    const cv=document.createElement('canvas').getContext('2d');
    const rgb=c=>{cv.fillStyle='#000';cv.fillStyle=c;cv.fillRect(0,0,1,1);return[...cv.getImageData(0,0,1,1).data].slice(0,3)};
    const lum=c=>{const[a,b,d]=rgb(c).map(v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*a+.7152*b+.0722*d};
    const cr=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
    const bgOf=n=>{for(;n;n=n.parentElement){const b=getComputedStyle(n).backgroundColor;if(b&&!/^rgba\(.*, 0\)$|transparent/.test(b))return b}return'#fff'};
    const errs=[];
    if(document.documentElement.scrollWidth>w)errs.push('page scrolls sideways');
    for(const n of [root,...root.querySelectorAll('*')]){
     if(!n.getClientRects().length)continue;
     if(n.scrollWidth>n.clientWidth+1&&n.clientWidth&&getComputedStyle(n).display!=='inline'&&!/(auto|scroll)/.test(getComputedStyle(n).overflowX))errs.push('overflow '+n.tagName+'.'+n.className);
    }
    for(const b of root.querySelectorAll('button')){
     if(!b.getClientRects().length)continue;
     const rc=b.getBoundingClientRect();
     if(rc.height<44||rc.width<44)errs.push(`target ${Math.round(rc.width)}x${Math.round(rc.height)} ${b.textContent.trim().slice(0,20)}`);
    }
    for(const n of root.querySelectorAll('h2,h3,p,label,button,li,b,span,summary,code,textarea')){
     if(!n.getClientRects().length)continue;
     const hasText=n.tagName==='TEXTAREA'||[...n.childNodes].some(c=>c.nodeType===3&&c.textContent.trim());
     if(!hasText)continue;
     const q=cr(getComputedStyle(n).color,bgOf(n));
     if(q<minCR)errs.push(`contrast ${q.toFixed(2)}<${minCR} ${n.tagName} "${(n.textContent||n.id).trim().slice(0,20)}"`);
    }
    return errs;
   },[w,minCR]);
   must(!bad.length,`${k} ${w}px: ${[...new Set(bad)].slice(0,5).join('; ')}`);
  }
  must(!pg.errs.length,pg.errs[0]);
  await pg.context().close();
 }
});

(async()=>{
 const srv=http.createServer((q,r)=>{if(down)return q.socket.destroy();let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;
 browser=await chromium.launch(process.env.COMPASS_CHROMIUM_EXECUTABLE?{executablePath:process.env.COMPASS_CHROMIUM_EXECUTABLE}:{});let bad=0;
 for(const [n,fn] of tests){try{await fn();console.log('  ✓ '+n)}catch(e){bad++;console.log('  ✗ '+n+'\n      '+String(e.message).split('\n')[0])}}
 console.log(`\nAcceptance (scan-fullpage): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==6?1:0);
})();
