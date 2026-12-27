/* Exercises the app script and all graph paths. Software checks,
   not clinical source validation. No network or third-party dependencies. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const noop=()=>{},elements=new Map(),listeners={};
const element=()=>({innerHTML:'',hidden:false,value:'',classList:{add:noop,remove:noop,toggle:noop},addEventListener:noop,querySelector:()=>null,querySelectorAll:()=>[],setAttribute:noop,insertAdjacentHTML:noop,focus:noop});
const document={getElementById:id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id)},querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(k,fn)=>{(listeners[k]??=[]).push(fn)},createElement:element,body:{classList:{add:noop,remove:noop,toggle:noop},appendChild:noop}};
const storage=new Map([['omsCompassAck','1']]),sandbox={console,document,navigator:{},window:{scrollTo:noop},location:{hash:'',pathname:'/',search:''},history:{replaceState:noop,pushState:noop},addEventListener:noop,setTimeout:noop,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}};
sandbox.storage=storage;vm.createContext(sandbox);const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
/* one script at a time (files named by src too), as a browser runs them, so a call across blocks before the later one loads fails here too */
[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].forEach(m=>{const s=/src="([^"]+)"/.exec(m[1]);vm.runInContext(s?fs.readFileSync(require('node:path').join(__dirname,'..',s[1]),'utf8'):m[2],sandbox)});
const run=code=>vm.runInContext(code,sandbox);let checks=0;
function check(name,code){assert.ok(run('{'+code+'}'),name);checks++}
check('new patient resets draft mode and clinical overrides',`newPatient();S.draftMode=true;S.autoOverrides={x:{reason:'abc'}};newPatient();S.draftMode===false&&!S.autoOverrides`);
check('consultation workspace removed (v3.23.1); draft gate kept',`typeof cwRender==='undefined'&&typeof cwModel==='undefined'&&!tabsHTML('decide').includes('Consult')&&typeof cwDraftRequired==='function'`);
check('new implant nerve insult bypasses months',`newPatient();S.ans.nerve={implantEarly:true};/Immediate surgeon/.test(walk(M('nerve')).out.out)`);
check('mronj eligibility required before staging',`newPatient();S.ans.mronj={a:true,c:false,d:false};walk(M('mronj')).cur.id==='eligibleDrug'`);
check('mronj exclusions stop staging',`S.ans.mronj={eligibleDrug:true,eligibleExclusion:true};/not establish/.test(walk(M('mronj')).out.out)`);
check('chemo-only route reaches chemo without false radiation answer',`newPatient();S.ans.onc={therapy:false,c:true};/agree timing with oncology/.test(walk(M('onc')).out.out)`);
check('unanswered copied question never No',`newPatient();const t=planText(M('htn'),walk(M('htn')));t.includes('Not answered')&&!t.split(String.fromCharCode(10)).some(s=>s.endsWith('damage? No'))`);
check('office sedation requires known age 13 or older (Steven, Nov 6 2026)',`newPatient();!adultSedationEligible()&&(S.pf.age='12',!adultSedationEligible())&&(S.pf.age='13',adultSedationEligible())&&(S.wt=35,!adultSedationEligible())&&(S.wt=55,adultSedationEligible())&&teenSedationNote().includes('AAP/AAPD')&&(S.pf.age='18',teenSedationNote()==='')`);
// Every specialty module is now reviewed (batch 8, Dec 18, 2026), so each gate check re-gates Salivary inside try/finally.
check('production draft-gate list is empty after review batch 8',`CW_DRAFT_MODULES.size===0`);
check('draft gate follows the app basis label, not missing check dates',`CW_DRAFT_MODULES.add('salivary');try{newPatient();!cwDraftRequired(M('calltri'),{out:M('calltri').nodes.o911,steps:[]})&&!cwDraftRequired(M('pain'),{out:M('pain').nodes.oApap,steps:[]})&&cwDraftRequired(M('salivary'),{out:M('salivary').nodes.oStone,steps:[]})}finally{CW_DRAFT_MODULES.delete('salivary')}`);
check('urgent outcomes are never hidden by the draft gate',`CW_DRAFT_MODULES.add('salivary');try{newPatient();S.pf.age='40';const m=M('salivary');cwDraftRequired(m,{out:m.nodes.oED,steps:[]})&&!planText(m,{out:m.nodes.oED,steps:[]}).startsWith('SOURCE VERIFICATION INCOMPLETE')}finally{CW_DRAFT_MODULES.delete('salivary')}`);
check('sedation export cannot bypass age guard',`S.pf.age='12';S.ans.sed={a:false,b:false,c:false,d:true,e:false};/Office sedation pathway withheld/.test(planText(M('sed'),walk(M('sed'))))`);
check('strict finite numeric parser',`['Infinity','NaN','1e3','0x10','--2'].every(v=>num(v)===null)&&num('2,5')===2.5`);
check('negative CBCT produces no approach',`newPatient();S.inp.sinus={rbh:'-1'};walk(M('sinus')).invalid.includes('rbh')&&!walk(M('sinus')).out`);
check('manual answer conflict surfaced',`newPatient();S.ans.sinus={a:false,b:false,c:true};S.inp.sinus={rbh:'1'};!!walk(M('sinus')).conflict`);
check('override tied to current numeric facts',`const w=walk(M('sinus'));S.autoOverrides={'sinus:c':{reason:'Clinical reason',fact:JSON.stringify(w.r)}};!walk(M('sinus')).conflict&&(S.inp.sinus.rbh='2',!!walk(M('sinus')).conflict)`);
check('lithium reconciles today and direct pain result',`newPatient();S.pf={age:'44',rxLi:'y',rxMtx:'n',rxSsri:'n'};S.asmt=['rxint'];S.ans.pain={a:false,b:false};!/Ibuprofen|naproxen/.test(tdAnalg({}))&&!/Ibuprofen|naproxen/.test(walk(M('pain')).out.out)`);
check('pediatric today withholds adult dose',`newPatient();S.pf.age='8';!/Ibuprofen 400|naproxen sodium 440/.test(tdAnalg({}))`);
check('liver context withholds generic fixed analgesia',`newPatient();S.pf.age='44';S.ans.liver={a:false};S.ans.pain={a:false,b:false};patientMedicationRisk().organ&&!/Ibuprofen 400|Acetaminophen 1000/.test(tdAnalg({}))`);
check('off-anticoagulant INR has no borrowed 72-hour cutoff',`newPatient();S.pf={proc:'low',inr:'1.0',inrOn:'none',inrRef:'n',inrAge:'old',inrCurrent:'y'};S.draftMode=true;FX.inr.plan(S.pf).d==='proceed'&&!fQs(FX.inr).some(q=>q.k==='inrAge')`);
check('off-anticoagulant clinical currency remains required',`S.pf.inrCurrent='u';FX.inr.plan(S.pf).prov&&FX.inr.plan(S.pf).d==='investigate'`);
check('salivary: immunocompromised, refractory or facial-palsy sialadenitis is asked at the emergency question',`/immunocompromised/.test(M('salivary').nodes.a.h.join(' '))&&/facial nerve palsy/.test(M('salivary').nodes.a.h.join(' '))&&M('salivary').nodes.a.yes==='oED'`);
check('methotrexate prescribing check flags nitrous oxide',`newPatient();S.pf={age:'50',rxSsri:'n',rxLi:'n',rxMtx:'y'};const f=FIND.find(x=>x.id==='rxint'),p=fPlan(f);/avoid nitrous oxide/.test(p.act)&&p.steps.some(x=>/avoid nitrous oxide .N2O. sedation/.test(x))&&p.src.includes('mtxLbl')`);
check('source gates render every finding without bypassing risk state',`FIND.every(f=>{newPatient();S.asmt=[f.id];const m=asmtModel(),p=fPlan(f);return DISP[m.od]&&DISP[p.d]})`);
check('unverified treatment gated without removing original',`CW_DRAFT_MODULES.add('salivary');try{newPatient();S.pmOv='colleague';S.draftMode=false;S.ans.salivary={a:false,b:false,b2:false,c:false,d:false,e:false};const m=M('salivary');const w=walk(m);const r=!!w.out&&flowHTML(m).includes('Enable draft material');S.pmOv=null;r}finally{CW_DRAFT_MODULES.delete('salivary')}`);
check('no clinical persistence introduced',`[...storage.keys()].every(k=>['omsCompassAck','oms_compass_practice_mode'].includes(k))`);

// v3.34.0 clinical review queue: every [verify] tag the app carries is listed, and nothing else is written.
{const scripts=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]).join('\n');sandbox.__rqsrc=scripts;
 sandbox.__rqdata=fs.readFileSync(path.join(root,'handouts','data.js'),'utf8');
 const raw=run('rqLits(__rqsrc.replace(/\\/\\* ===== v3\\.34\\.0[\\s\\S]*?end review queue ===== \\*\\//,"")+"\\n"+__rqdata).map(l=>l.t)');
 sandbox.__rqraw=raw;
 check('review queue lists every [verify] claim in the app (not CHANGES, labels or code)',`const it=rqItems(__rqsrc),seen=it.flatMap(x=>(x.lits||[]).concat([x.full,x.text])).map(rqNorm),cs=CHANGES.flatMap(c=>c.i).map(rqNorm);
  rqLits("x='Sample claim [verify]'").length===1&&__rqraw.filter(t=>!RQ_LABEL.test(t)).map(rqNorm).filter(k=>k&&!cs.some(c=>c.includes(k))).every(k=>seen.some(s=>s.includes(k)))`);
 check('review queue ids are unique and stable across runs',`const a=rqItems(__rqsrc).map(x=>x.id),b=rqItems(__rqsrc).map(x=>x.id);new Set(a).size===a.length&&a.join()===b.join()&&a.length===0`);
 check('every draft-gated module ID names a real module (no silent typos)',`[...CW_DRAFT_MODULES].every(id=>!!M(id))`);
check('review queue lists a [verify] tag placed in shared handout text (handouts/data.js), with an ID that survives a wording edit',`(()=>{const h=HO[0],l=h.i.es,was=l[0];l[0]=was+' [verify]';try{const a=rqItems('').find(x=>x.area==='Patient handouts'&&x.text===l[0]);l[0]=was+' (edited) [verify]';const b=rqItems('').find(x=>x.area==='Patient handouts'&&x.text===l[0]);return!!a&&!!b&&a.id===b.id&&a.h!==b.h}finally{l[0]=was}})()`);
check('review queue also lists tags in patient-page and option-grid labels',`(()=>{const a=PATIENT_UI.kea.meds,b=OG_UI.zh.h;PATIENT_UI.kea.meds=a+' [verify]';OG_UI.zh.h=b+' [verify]';try{const it=rqItems('');return it.some(x=>x.id==='p:PATIENT_UI.v.kea.meds')&&it.some(x=>x.id==='p:OG_UI.v.zh.h')}finally{PATIENT_UI.kea.meds=a;OG_UI.zh.h=b}})()`);
check('review queue covers every draft-gated module, How and Consent list',`const ids=new Set(rqItems(__rqsrc).map(x=>x.id));[...CW_DRAFT_MODULES].filter(id=>!M(id).hidden).every(id=>ids.has('g:'+id))&&Object.keys(HOW).every(k=>HOW_OK.has(k)!==ids.has('h:'+k))&&[...HOW_OK].every(k=>!!HOW[k])&&Object.keys(CONSENT).every(k=>CONSENT_OK.has(k)!==ids.has('c:'+k))&&[...CONSENT_OK].every(k=>k==='_base'||!!CONSENT[k])&&CONSENT_OK.has('_base')!==ids.has('c:_base')&&!ids.has('g:lesion-dysplasia')`);
 check('review decisions touch only their own device key',`const k0=[...storage.keys()];const v=rqData();v.by='T';v.r['h:graft']={s:'ok',d:1,by:'T',h:'x'};rqSave(v);const k1=[...storage.keys()].filter(k=>!k0.includes(k));const ok=k1.length===1&&k1[0]==='oms_compass_content_review';LS.set(RQ_KEY,null);ok`)}

// v3.35.0 office backup: strict parse, patient-detail screen, merge never erases.
check('backup patient-detail screen flags names, dates, numbers and emails but passes office items',`['Patient Smith','DOB 3/4/1950','Mrs. Jones','MRN 1234567','a@b.com','123-45-6789','pt Jones'].every(t=>bkPhi(t))&&['Epinephrine 1 mg/mL','Naloxone 0.4 mg','AED pads','Dr. Young','Office surgeon','Lot 4C2X'].every(t=>!bkPhi(t))`);
check('backup restore rejects other files, extra fields and patient details',`const ok=JSON.stringify({kind:'oms-compass-office-backup',v:1,ver:'3.35.0',made:'2026-12-13',data:{drills:[],cart:{items:[{n:'AED pads',x:'2027-01'}],checks:[1]},sosReview:{by:'',r:{}},contentReview:{by:'',r:{}},office:{phone:'4015551212',site:'own',addr:{own:'1 Main St'}}}});
 const f=x=>{const o=JSON.parse(ok);x(o);return JSON.stringify(o)};
 !bkParse(ok).err&&bkParse('{}').err&&bkParse('nope').err&&bkParse(f(o=>o.data.notes='x')).err&&bkParse(f(o=>o.data.cart.items[0].patient='x')).err&&/Blocked/.test(bkParse(f(o=>o.data.cart.items.push({n:'For patient Smith'}))).err)&&bkParse(f(o=>o.data.sosReview.r.bogus={d:1,by:'x'})).err&&bkParse(f(o=>o.data.office.phone='12')).err&&bkParse(f(o=>o.data.drills=[{t0:1,end:2,n:1,c:['Not a card']}])).err`);
check('backup restore merges and never erases this device',`LS.set(CART_KEY,JSON.stringify({items:[{n:'Mine',x:''}],checks:[5]}));const p=bkParse(JSON.stringify({kind:'oms-compass-office-backup',v:1,data:{drills:[],cart:{items:[{n:'AED pads',x:'2027-01'},{n:'mine',x:''}],checks:[5,9]},sosReview:{by:'',r:{}},contentReview:{by:'',r:{}},office:{phone:'',site:'',addr:{}}}}));
 const pl=bkPlan(p.d);bkApply(p.d);const c=cart();const r=pl.items===1&&pl.checks===1&&c.items.length===2&&c.items.some(i=>i.n==='Mine')&&c.checks.length===2;LS.set(CART_KEY,null);r`);
check('backup file never carries the SOS event log',`LS.set(SR_KEY,JSON.stringify({t0:1,ev:[[1,'Pt John Smith']]}));const t=JSON.stringify(bkFile());LS.set(SR_KEY,null);!/John/.test(t)&&!/sos_run/.test(t)`);

// v3.36.0 readiness due line: shown only for tracked, due items.
check('due line is empty for an office with no records',`storage.delete(CART_KEY);storage.delete(DL_KEY);storage.delete(RV_KEY);dueItems().length===0&&dueHTML()===''`);
check('due line flags expired and this-month cart items, not later ones or items without a month',`cartSave({items:[{n:'A',x:'2000-01'},{n:'B',x:ymNow(0)},{n:'C',x:ymNow(1)},{n:'D',x:''}],checks:[]});const d=dueItems().join('|');storage.delete(CART_KEY);d==='1 cart item expired|1 expiring this month'`);
check('due line flags a full drill only after 90 days',`const n=Date.now();LS.set(DL_KEY,JSON.stringify([{t0:n-89*864e5,end:n-89*864e5+1,n:1,c:[]}]));const a=dueItems(n).length;LS.set(DL_KEY,JSON.stringify([{t0:n-91*864e5,end:n-91*864e5+1,n:1,c:[]}]));const b=dueItems(n).join();storage.delete(DL_KEY);a===0&&/last full drill 91 days ago/.test(b)`);
check('due line flags overdue and updated SOS reviews, not current ones',`const e=EMS[0],f=EMS[1],g=EMS[2];rvSave({by:'x',r:{[e.id]:{d:Date.now()-400*864e5,by:'x',h:rvHash(e)},[f.id]:{d:Date.now(),by:'x',h:'old'},[g.id]:{d:Date.now(),by:'x',h:rvHash(g)}}});const d=dueItems().join('|');storage.delete(RV_KEY);d==='1 SOS review overdue|1 SOS card updated · review again'`);
check('Not now hides the due line for this session only (memory)',`cartSave({items:[{n:'A',x:'2000-01'}],checks:[]});const k0=[...storage.keys()].join();S.dueHide=true;const h=dueHTML();S.dueHide=false;const v=dueHTML();const k1=[...storage.keys()].join();storage.delete(CART_KEY);h===''&&/Readiness due/.test(v)&&k0===k1`);

// v3.24.0 provisional safer assumption and SOAP note.
check('every CZ key is a real question node',`Object.entries(CZ).every(([mid,o])=>M(mid)&&Object.keys(o).every(id=>M(mid).nodes[id]&&M(mid).nodes[id].q))`);
check('Unknown still halts walk; provisional walk does not mutate answers',`newPatient();S.pf.age='40';S.ans.pain={a:'u'};const before=JSON.stringify(S.ans);const p=walkProv(M('pain'));!walk(M('pain')).out&&!!walk(M('pain')).unk&&JSON.stringify(S.ans)===before&&p.assumed[0].v===true&&/Acetaminophen/.test(p.out.out)`);
check('provisional walk restores an absent module key',`newPatient();walkProv(M('htn'));!('htn' in S.ans)`);
check('NSAID unknown assumes contraindicated; fasting unknown assumes not met',`czVal('pain','a')===true&&czVal('sed','d')===false&&czVal('pain','b')===false`);
check('Unknown on the new sinus-infection question pauses with no assumed answer',`newPatient();S.ans.oac={a:false,s:'u'};czVal('oac','s')===undefined&&walkProv(M('oac')).assumed.length===0&&!walk(M('oac')).out`);
check('measurement questions have no safer default and stay paused',`newPatient();S.ans.oac={a:false,s:false,b:'u'};const h=flowHTML(M('oac'));czVal('oac','b')===undefined&&walkProv(M('oac')).assumed.length===0&&h.includes('cz-none')`);
check('pending panel shows both branches and the provisional path',`newPatient();S.pf.age='40';S.ans.htn={a:false,b:'u'};const h=flowHTML(M('htn'));h.includes('cz-decides')&&h.includes('cz-prov')&&h.includes('Defer elective')&&h.includes('Plan pending')`);
check('copied pending note keeps the pending line and adds verify list',`const t=planText(M('htn'),walk(M('htn')));t.includes('Plan pending')&&t.includes('PROVISIONAL (not a plan)')&&t.includes('Verify before finalizing')`);
check('provisional outcome respects the draft gate',`CW_DRAFT_MODULES.add('salivary');try{newPatient();S.pf.age='40';const m=M('salivary');S.ans.salivary={a:false,b:false,b2:false,c:false,d:'u'};const p=walkProv(m);!!p.out&&czGated(m,p)&&!flowHTML(m).includes(p.out.out)}finally{CW_DRAFT_MODULES.delete('salivary')}`);
check('SOAP note has four sections, module outcomes and verify list',`newPatient();S.pf.age='40';S.ans.htn={a:false,b:'u'};S.ans.extraction={a:false,b:false};const t=soapText();['S - SUBJECTIVE','O - OBJECTIVE','A - ASSESSMENT','P - PLAN'].every(x=>t.includes(x))&&t.includes('Hypertension: PENDING')&&t.includes('VERIFY BEFORE FINALIZING')&&t.includes('Third molars & extractions:')&&asciiT(t)===t`);
check('SOAP note respects the draft gate',`CW_DRAFT_MODULES.add('salivary');try{newPatient();S.pf.age='40';const m=M('salivary');S.ans.salivary={a:false,b:false,b2:false,c:false,d:false,e:false};const w=walk(m);const t=soapText();!!w.out&&!t.includes(asciiT(w.out.out))&&t.includes('SOURCE VERIFICATION INCOMPLETE')}finally{CW_DRAFT_MODULES.delete('salivary')}`);
check('test re-gating leaves production clean',`CW_DRAFT_MODULES.size===0`);

check('branch preview applies age reconciliation (no adult dose for a child)',`newPatient();S.pf.age='8';S.ans.pain={a:'u'};const h=flowHTML(M('pain'));!h.includes('1000 mg')&&h.includes('generic adult regimen is withheld')`);
check('SOAP reports blocked modules (conflict, invalid data)',`newPatient();S.pf.age='40';S.ans.sinus={a:false,b:false,c:true};S.inp.sinus={rbh:'1'};const t1=soapText();newPatient();S.inp.sinus={rbh:'-1'};const t2=soapText();t1.includes('Sinus lift: BLOCKED')&&t1.includes('VERIFY BEFORE FINALIZING')&&t2.includes('invalid measurement')`);

// v3.29.2 search index holds no patient data.
check('search index built with a weight holds no weight-derived dose; weight restored',`newPatient();IDX=null;LIDX=null;S.wt=70;const l=lineIdx(),x=idx();S.wt===70&&!l.some(e=>e.k==='em'&&e.line.includes('105 mL'))&&!x.some(e=>e.k==='em'&&e.x.includes('105 ml'))&&l.some(e=>e.k==='em'&&e.line.includes('1.5 mL/kg'))`);
check('search after New patient never shows the previous weight dose',`newPatient();S.wt=70;IDX=null;LIDX=null;lineIdx();newPatient();S.wt=50;!kwHTML(['lipid']).includes('105 mL')`);
check('search index stays identical across patient weights',`newPatient();IDX=null;LIDX=null;S.wt=20;const a=JSON.stringify([idx(),lineIdx()]);IDX=null;LIDX=null;S.wt=120;const b=JSON.stringify([idx(),lineIdx()]);newPatient();a===b`);

// All original feature IDs/languages/helpers must remain reachable in the source.
const baseline=JSON.parse(fs.readFileSync(path.join(__dirname,'feature-baseline.json'),'utf8'));sandbox.baseline=baseline;
check('every baseline module and node retained',`baseline.modules.every(b=>{const m=M(b.id);return m&&b.nodeIds.every(id=>m.nodes[id])})`);
check('every baseline finding/question retained',`baseline.findings.every(b=>{const f=FX[b.id];return f&&b.questionIds.every(id=>f.qs.some(q=>q.k===id))})`);
check('all emergency and pediatric cards retained',`baseline.emergency.every(e=>EMS.some(x=>x.id===e.id))&&baseline.pediatricEmergency.every(id=>PEDS[id])`);
check('all baseline patient materials/languages retained',`[[baseline.handouts,HO],[baseline.faqs,FAQ],[baseline.optionGrids,OG]].every(([bs,now])=>bs.every(b=>{const n=now.find(x=>x.id===b.id);return n&&b.languages.every(l=>n.t[l])}))`);
check('all reference, intraop and pinned features retained',`baseline.referenceCards.every(t=>REF.some(x=>x.t===t))&&baseline.intraop.every(g=>g.items.every(b=>IO.some(([,items])=>items.some(([id])=>id===b.id))))&&baseline.pins.every(b=>PINS.some(([id])=>id===b.id))`);
check('all original named functions remain callable',`baseline.functionNames.every(k=>typeof globalThis[k]==='function')`);

// Exhaustively exercise every terminal path and Unknown stop with the extension loaded.
const modules=run('MODS');let paths=0,unknown=0,nodes=0;
for(const m of modules){const terminals=[],seen=new Set();function dfs(id,answers,stack){assert.ok(m.nodes[id],m.id+': missing target '+id);assert.ok(!stack.includes(id),m.id+': cycle '+id);seen.add(id);const n=m.nodes[id];if(n.out){terminals.push(answers);return}if(n.note)dfs(n.next,answers,[...stack,id]);else{dfs(n.yes,[...answers,[id,true]],[...stack,id]);dfs(n.no,[...answers,[id,false]],[...stack,id])}}dfs(m.start,[],[]);nodes+=Object.keys(m.nodes).length;
 for(const a of terminals){sandbox.mid=m.id;sandbox.answers=Object.fromEntries(a);run(`newPatient();S.pf.age='40';S.ans[mid]=answers;S.draftMode=true`);assert.ok(run('walk(M(mid)).out'),m.id+' terminal path');assert.doesNotThrow(()=>run('flowHTML(M(mid));planText(M(mid),walk(M(mid)))'),m.id+' render/export');paths++}
 for(const [id,n] of Object.entries(m.nodes)){if(!n.q)continue;const p=terminals.find(a=>a.some(([k])=>k===id));assert.ok(p,m.id+'.'+id+' question reachable');const ix=p.findIndex(([k])=>k===id);sandbox.answers=Object.fromEntries([...p.slice(0,ix),[id,'u']]);sandbox.mid=m.id;run(`newPatient();S.pf.age='40';S.ans[mid]=answers`);assert.equal(run('walk(M(mid)).unk?.id'),id,m.id+'.'+id+' Unknown');unknown++}
}
console.log(`${checks} audit/gate/preservation checks passed; ${nodes} nodes, ${paths} terminal paths and ${unknown} Unknown stops exercised. Software behavior only, not clinical validation.`);
