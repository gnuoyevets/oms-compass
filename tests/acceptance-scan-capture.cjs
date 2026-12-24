/* OMS Compass acceptance checks: EHR screen-capture parsing & streamlined scan-to-decision UX (v3.69.0).
   Software behavior only — does not establish clinical validity.
   Self-contained Playwright iPhone 13 suite. Run: node tests/acceptance-scan-capture.cjs
   Serves the repository on a local http server; every outside request is blocked. */
const path=require('path'),fs=require('fs'),http=require('http');const {chromium,devices}=require('playwright');
const ROOT=path.resolve(__dirname,'..'),T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',webmanifest:'application/manifest+json'};
const must=(c,m)=>{if(!c)throw new Error(m)};
const same=(a,b,m)=>must(JSON.stringify(a)===JSON.stringify(b),m+': got '+JSON.stringify(a)+', expected '+JSON.stringify(b));
const tests=[];const test=(name,fn)=>tests.push([name,fn]);
let browser,BASE;

async function app(o={}){
 const c=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1,serviceWorkers:'block',colorScheme:o.dark?'dark':'light'});
 const p=await c.newPage();p.setDefaultTimeout(5000);p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
 await p.route(/^https?:\/\//,r=>{const u=new URL(r.request().url());return u.hostname!=='127.0.0.1'?r.abort():r.continue()});
 await p.goto(BASE+'manifest.webmanifest');
 await p.evaluate(o=>{localStorage.setItem('omsCompassAck','1');localStorage.setItem('oms_compass_practice_mode',o.mode||'colleague');if(o.staff)localStorage.setItem('oms_compass_staff',o.staff);if(o.hc)localStorage.setItem('omsCompassContrast','high')},{mode:o.mode,staff:o.staff,hc:o.hc});
 await p.goto(BASE);
 await p.waitForSelector(o.staff==='sos'?'#em-arrest':o.staff==='1'?'[data-open="calltri"]':'#in-q');
 return p;
}
const dlg=p=>p.locator('#scansheet[role="dialog"][aria-modal="true"]');

test('1. Home 1-tap Scan EHR screen button sits below the 4 pinned entries (hidden in Staff & SOS-only), and applying a scan with findings lands directly on Assessment with overall disposition',async()=>{
 for(const staff of ['1','sos']){
  const p=await app({staff});
  same(await p.locator('.scan-home,[data-scan-open]').count(),0,`staff=${staff}: Home scan button must be hidden`);
  await p.context().close();
 }
 const p=await app();
 same(await p.locator('#pins .pins .pin').count(),4,'Home pinned row must keep 4 entries');
 const homeBtn=p.locator('#pins .scan-home[data-scan-open]');
 must(await homeBtn.isVisible(),'Home scan button not visible');
 await homeBtn.click();
 await dlg(p).waitFor({timeout:3000});
 await p.fill('#scan-in','PMH: decompensated cirrhosis\nActive Meds: Eliquis 5 mg BID');
 const pv=await dlg(p).locator('#scan-preview').textContent();
 must(/defer/i.test(pv||''),'live preview should warn defer: '+pv);
 const applyBtn=dlg(p).locator('[data-scan-apply="asmt"]');
 must(await applyBtn.count()===1,'Home scan with findings should default primary Apply to Assessment');
 must(/view decision/i.test(await applyBtn.textContent()||''),'primary Apply label should mention view decision');
 await applyBtn.click();
 await dlg(p).waitFor({state:'detached',timeout:3000});
 const st=await p.evaluate(()=>({view:S.view,asmt:S.asmt,od:asmtModel().od,hasDisp:!!document.querySelector('.dtag')}));
 same(st.view,'asmt','did not land on Assessment');
 must(st.asmt.includes('liver')&&st.asmt.includes('doac'),'missing liver/doac in Assessment');
 same(st.od,'refer','overall disposition should be refer (hepatology for decompensated cirrhosis)');
 must(st.hasDisp,'overall disposition tag missing on Assessment');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('2. Dental/EHR checkboxes ([x], ☑, [ ], ☐) and questionnaire negations (Asthma: No, Pregnant? No, Blood thinners: None, Artificial heart valve: N, Denies: warfarin, Eliquis, seizures) keep unchecked/negated items inactive',async()=>{
 const p=await app();
 const r=await p.evaluate(()=>{
  const q1=PREOP_SCAN.parse('[x] Eliquis 5 mg BID\n☑ Diabetes\n[ ] Warfarin\n☐ Asthma\n☐ Seizures');
  const q2=PREOP_SCAN.parse('Asthma: No\nPregnant? No\nBlood thinners: None\nArtificial heart valve: N\nDenies: warfarin, Eliquis, seizures');
  const active=(pr,k)=>pr.items.some(i=>i.key===k&&i.def===true);
  const stepOn=(pr,sid)=>pr.items.some(i=>i.key==='step:preop:'+sid&&i.val===true&&i.def===true);
  return{
   q1Doac:active(q1,'f:doac'),
   q1Dm:q1.modules.includes('dm'),
   q1Warf:active(q1,'f:warfarin'),
   q1Pulm:active(q1,'f:pulm'),
   q1Sz:active(q1,'f:seizure'),
   q2Pulm:active(q2,'f:pulm'),
   q2Preg:active(q2,'f:preg'),
   q2StepC:stepOn(q2,'c'),
   q2StepB:stepOn(q2,'b'),
   q2Warf:active(q2,'f:warfarin'),
   q2Doac:active(q2,'f:doac'),
   q2Sz:active(q2,'f:seizure')
  };
 });
 same(r,{q1Doac:true,q1Dm:true,q1Warf:false,q1Pulm:false,q1Sz:false,q2Pulm:false,q2Preg:false,q2StepC:false,q2StepB:false,q2Warf:false,q2Doac:false,q2Sz:false},'checkbox and questionnaire negation check');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('3. Family History isolation excludes parental MI/stroke/DM/HTN and STOP-Bang pollution while retaining MH/HAE/bleeddx/scd; remote dated MI/stroke avoids step a while recent NSTEMI triggers step a + cvType/cvWin',async()=>{
 const p=await app();
 const r=await p.evaluate(()=>{
  const f1=PREOP_SCAN.parse('Family History: Father MI, Mother stroke, diabetes, HTN\nPMH: healthy');
  const f2=PREOP_SCAN.parse('Family History: malignant hyperthermia');
  const old1=PREOP_SCAN.parse('PMH: MI 2018');
  const old2=PREOP_SCAN.parse('PMH: heart attack 5 years ago');
  const rec=PREOP_SCAN.parse('PMH: NSTEMI 2 weeks ago');
  const act=(pr,k)=>pr.items.some(i=>i.key===k&&i.def===true);
  const fCard=rec.items.find(i=>i.key==='f:cardiac');
  return{
   f1Card:act(f1,'f:cardiac'),f1StepA:act(f1,'step:preop:a'),f1Dm:f1.modules.includes('dm'),f1Htn:f1.modules.includes('htn'),f1Sb:f1.sbKeys,
   f2Mh:act(f2,'f:mh'),f2Sed:act(f2,'step:preop:sedFit'),
   old1Card:act(old1,'f:cardiac'),old1Org:act(old1,'step:preop:org'),old1A:act(old1,'step:preop:a'),
   old2Card:act(old2,'f:cardiac'),old2Org:act(old2,'step:preop:org'),old2A:act(old2,'step:preop:a'),
   recCard:act(rec,'f:cardiac'),recA:act(rec,'step:preop:a'),recPreset:fCard&&fCard.preset
  };
 });
 same(r.f1Card,false,'FHX father MI must not create f:cardiac');
 same(r.f1StepA,false,'FHX father MI must not raise step a');
 same(r.f1Dm,false,'FHX diabetes must not add dm module');
 same(r.f1Htn,false,'FHX HTN must not add htn module');
 same(r.f1Sb,[],'FHX HTN must not pollute STOP-Bang');
 same(r.f2Mh,true,'FHX MH must create f:mh');
 same(r.f2Sed,true,'FHX MH must raise step sedFit');
 same([r.old1Card,r.old1Org,r.old1A],[true,true,false],'MI 2018 -> cardiac+org, not step a');
 same([r.old2Card,r.old2Org,r.old2A],[true,true,false],'heart attack 5 years ago -> cardiac+org, not step a');
 same([r.recCard,r.recA],[true,true],'NSTEMI 2 weeks ago -> cardiac+step a');
 same(r.recPreset,{cvType:'recent',cvWin:'d30'},'NSTEMI 2 weeks ago preset');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('4. Diverse EHR wordings, abbreviations, table pipes, height+weight BMI, case-sensitive Severe AS, generic blood thinners, and routine med isolation parse accurately',async()=>{
 const p=await app();
 const r=await p.evaluate(()=>{
  const has=(t,k,v)=>PREOP_SCAN.parse(t).items.some(i=>i.key===k&&(v===undefined||i.val===v));
  const pPipes=PREOP_SCAN.parse('BP | 186 / 98\nHgA1c 9.1%\nHb 7.4 g/dL');
  const pMeds=PREOP_SCAN.parse('Active Meds: ASA 81, cilostazol 100 mg, PTU 50 mg');
  const pValves=PREOP_SCAN.parse('PMH: SAVR, TKA');
  const pTka=PREOP_SCAN.parse('PMH: TKA');
  const pOrg=PREOP_SCAN.parse('PMH: CKD 4, ESLD, Child-Pugh C, 2L O2\nVitals: M/72, 185#');
  const pBmi=PREOP_SCAN.parse('Vitals: 5\'9", 295 lbs\nPlan: IV sedation');
  const pSevAs=PREOP_SCAN.parse('PMH: Severe AS');
  const pLowerAs=PREOP_SCAN.parse('pain severe as yesterday');
  const pBt=PREOP_SCAN.parse('takes blood thinners');
  const pRoutine=PREOP_SCAN.parse('Meds: metoprolol 50 mg, lisinopril 20 mg, atorvastatin 20 mg');
  const wt185=pOrg.items.find(i=>i.kind==='wt');
  const age72=pOrg.items.find(i=>i.key==='ctx:age');
  return{
   pipeA:pPipes.items.some(i=>i.key==='step:preop:a'&&i.val===true),
   pipeA1c:pPipes.items.some(i=>i.key==='lab:a1c'&&i.r.v==='9.1'),
   pipeAn:pPipes.items.some(i=>i.key==='f:anemia'&&i.def===true),
   medAp:pMeds.items.find(i=>i.key==='f:antiplatelet')?.preset?.apReg,
   medTh:pMeds.items.find(i=>i.key==='f:thyroid')?.preset?.thType,
   savrB:pValves.items.some(i=>i.key==='step:preop:b'&&i.val===true),
   tkaNoB:!pTka.items.some(i=>i.key==='step:preop:b'),
   tkaIeN:pTka.items.find(i=>i.key==='f:ie')?.preset?.ieHi,
   orgRenal:pOrg.items.some(i=>i.key==='f:renal'&&i.def===true),
   orgLiver:pOrg.items.some(i=>i.key==='f:liver'&&i.def===true),
   orgLiverA:pOrg.items.some(i=>i.key==='step:preop:a'&&i.val===true),
   orgPulm:pOrg.items.some(i=>i.key==='f:pulm'&&i.def===true),
   orgWtOk:!!wt185&&wt185.unit==='lb'&&wt185.rawVal==='185',
   orgAge:age72&&age72.v,
   bmiSed:pBmi.items.some(i=>i.key==='step:preop:sedFit'&&i.val===true&&/height\/weight/i.test(i.why||'')),
   sevAsA:pSevAs.items.some(i=>i.key==='step:preop:a'&&i.val===true)&&pSevAs.items.some(i=>i.key==='f:cardiac'),
   lowerAsNone:!pLowerAs.items.some(i=>i.key==='f:cardiac')&&!pLowerAs.items.some(i=>i.key==='step:preop:a'),
   btStepC:pBt.items.some(i=>i.key==='step:preop:c'&&i.val===true),
   btNoFxia:!pBt.items.some(i=>i.key==='f:fxia')&&!pBt.items.some(i=>i.key==='f:doac'),
   btHint:pBt.hints.some(h=>/blood thinner/i.test(h)),
   routineUnrec:['metoprolol','lisinopril','atorvastatin'].every(w=>pRoutine.unrec.some(u=>u.includes(w))),
   routineClean:!pRoutine.items.some(i=>i.kind==='f')
  };
 });
 same(r,{
  pipeA:true,pipeA1c:true,pipeAn:true,medAp:'dual',medTh:'hyper',savrB:true,tkaNoB:true,tkaIeN:'n',
  orgRenal:true,orgLiver:true,orgLiverA:true,orgPulm:true,orgWtOk:true,orgAge:'72',
  bmiSed:true,sevAsA:true,lowerAsNone:true,btStepC:true,btNoFxia:true,btHint:true,routineUnrec:true,routineClean:true
 },'diverse wording and EHR quirk checks');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('5. Explicit-only auto-presets populate known details while bare conditions remain Investigate (never Proceed), live preview never mutates S, and Next screen appends cleanly',async()=>{
 const p=await app();
 const r=await p.evaluate(()=>{
  newPatient();
  const s0=JSON.stringify(S);
  const full=PREOP_SCAN.parse('PMH: pregnant 26 weeks, CHF, decompensated cirrhosis, TAVR, uncontrolled hyperthyroidism\nActive Meds: Jardiance 10 mg');
  const getP=k=>full.items.find(i=>i.key===k)?.preset;
  const pvFull=PREOP_SCAN.preview(full,{});
  const bare=PREOP_SCAN.parse('PMH: asthma');
  const pvBare=PREOP_SCAN.preview(bare,{});
  const mutAfter=JSON.stringify(S)!==s0;
  /* CHF preset suppresses scheduled ibuprofen when combined with bupe */
  newPatient();
  PREOP_SCAN.apply(PREOP_SCAN.parse('PMH: CHF\nActive Meds: Suboxone 8 mg'));
  const m=asmtModel();
  const ibuSup=m.suppressed.some(x=>/scheduled ibuprofen/i.test(x.text));
  return{
   pgTri:getP('f:preg')?.pgTri,
   cvHf:getP('f:cardiac')?.cvHf,
   lvDec:getP('f:liver')?.lvDec,
   ieHi:getP('f:ie')?.ieHi,
   thCtrl:getP('f:thyroid')?.thCtrl,
   sgAg:getP('f:sglt2')?.sgAg,
   pvFullD:pvFull&&pvFull.d,
   pvBareD:pvBare&&pvBare.d,
   mutAfter,
   ibuSup
  };
 });
 same(r,{pgTri:'t2',cvHf:'y',lvDec:'y',ieHi:'y',thCtrl:'n',sgAg:'std',pvFullD:'defer',pvBareD:'investigate',mutAfter:false,ibuSup:true},'auto-presets and read-only preview');

 await p.evaluate(()=>{newPatient();home()});
 await p.locator('.scan-home[data-scan-open]').click();
 await dlg(p).waitFor({timeout:3000});
 await p.fill('#scan-in','Active Meds: Eliquis 5 mg BID');
 await dlg(p).locator('[data-scan-append]').click();
 const valAfterAppendBtn=await p.locator('#scan-in').inputValue();
 must(valAfterAppendBtn.endsWith('\n\n'),'Next screen button should append blank-line separator');
 await p.fill('#scan-in',valAfterAppendBtn+'PMH: TAVR');
 must(await dlg(p).locator('[data-scank="f:doac"]').count()===1&&await dlg(p).locator('[data-scank="f:ie"]').count()===1,'multi-screen append lost first or second screen item');
 must(/Preview:/i.test(await dlg(p).locator('#scan-preview').textContent()||''),'preview missing on appended scan');
 must(!p.errs.length,p.errs[0]);
 await p.context().close();
});

test('6. Home .scan-home and #scansheet (with live #scan-preview, Paste, Next screen and Clear text) stay overflow-free with ≥44 px targets and WCAG AA/AAA contrast at 320 px and 390 px across light, dark and high-contrast themes',async()=>{
 const sample='Active Meds: Eliquis 5 mg BID, Jardiance 10 mg\nPMH: severe aortic stenosis, pregnant 26 weeks';
 const checkEl=async(page,sel,w,minCR,label)=>{
  await page.setViewportSize({width:w,height:740});
  const bad=await page.evaluate(([sel,w,minCR])=>{
   const root=document.querySelector(sel);if(!root)return['missing '+sel];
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
   for(const b of (sel==='#scansheet'?root.querySelectorAll('button'):[root])){
    if(!b.getClientRects().length)continue;
    const rc=b.getBoundingClientRect();
    if(rc.height<44||rc.width<44)errs.push(`target ${Math.round(rc.width)}x${Math.round(rc.height)} ${b.textContent.trim().slice(0,20)}`);
   }
   for(const n of root.querySelectorAll('h2,h3,p,label,button,li,b,span,textarea')){
    if(!n.getClientRects().length)continue;
    const hasText=n.tagName==='TEXTAREA'||[...n.childNodes].some(c=>c.nodeType===3&&c.textContent.trim());
    if(!hasText)continue;
    const q=cr(getComputedStyle(n).color,bgOf(n));
    if(q<minCR)errs.push(`contrast ${q.toFixed(2)}<${minCR} ${n.tagName} "${(n.textContent||n.id).trim().slice(0,20)}"`);
   }
   return errs;
  },[sel,w,minCR]);
  must(!bad.length,`${label}: ${[...new Set(bad)].slice(0,5).join('; ')}`);
 };

 for(const o of [{},{dark:true},{hc:true},{hc:true,dark:true}]){
  const p=await app(o),k=JSON.stringify(o),minCR=o.hc?7:4.5;
  for(const w of [320,390]){
   await checkEl(p,'.scan-home',w,minCR,`${k} ${w}px home .scan-home`);
   await p.locator('.scan-home[data-scan-open]').click();
   await dlg(p).waitFor({timeout:3000});
   await p.fill('#scan-in',sample);
   await checkEl(p,'#scansheet',w,minCR,`${k} ${w}px #scansheet`);
   await dlg(p).locator('[data-scan-close]').click();
  }
  must(!p.errs.length,p.errs[0]);
  await p.context().close();
 }
});

(async()=>{
 const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));BASE=`http://127.0.0.1:${srv.address().port}/`;
 browser=await chromium.launch(process.env.COMPASS_CHROMIUM_EXECUTABLE?{executablePath:process.env.COMPASS_CHROMIUM_EXECUTABLE}:{});let bad=0;
 for(const [n,fn] of tests){try{await fn();console.log('  ✓ '+n)}catch(e){bad++;console.log('  ✗ '+n+'\n      '+String(e.message).split('\n')[0])}}
 console.log(`\nAcceptance (scan-capture): ${tests.length-bad} passed, ${bad} failed, ${tests.length} total`);
 await browser.close();srv.close();process.exit(bad||tests.length!==6?1:0);
})();
