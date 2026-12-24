/* Search-index staleness guard (v3.29.2 follow-up).
   The search indexes (IDX keyword-by-topic, LIDX line-by-line) are memoized in memory only. These checks prove:
   - the idle prebuild runs only after all load-time content edits, so the memo equals a fresh rebuild;
   - a new deploy (content or VER change) is indexed from the new content, never from anything a previous load left behind;
   - no index, or any piece of it, is written to localStorage, sessionStorage, IndexedDB or Cache Storage.
   Software checks only; they do not establish clinical validity. No network or third-party dependencies. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..');
const src=fs.readFileSync(path.join(root,'index.html'),'utf8');
let checks=0;const ok=(c,name)=>{assert.ok(c,name);checks++};

/* Load the app scripts in a fresh context. `storage` is shared across loads, like a phone's localStorage across deploys. */
function load(html,storage){
 const noop=()=>{},elements=new Map(),timers=[],touched=[];
 const element=()=>({innerHTML:'',hidden:false,value:'',classList:{add:noop,remove:noop,toggle:noop},addEventListener:noop,querySelector:()=>null,querySelectorAll:()=>[],setAttribute:noop,insertAdjacentHTML:noop,focus:noop});
 const document={getElementById:id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id)},querySelector:()=>null,querySelectorAll:()=>[],addEventListener:noop,createElement:element,body:{classList:{add:noop,remove:noop,toggle:noop},appendChild:noop}};
 const store=(m,name)=>({getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>{touched.push([name,k,String(v)]);m.set(k,String(v))},removeItem:k=>m.delete(k),key:i=>[...m.keys()][i]??null,get length(){return m.size}});
 const forbidden=name=>new Proxy({},{get:(t,k)=>{touched.push([name,String(k),'']);return()=>{throw new Error(name+' is not allowed')}}});
 const sandbox={console,document,navigator:{},window:{scrollTo:noop},location:{hash:'',pathname:'/',search:''},history:{replaceState:noop,pushState:noop},addEventListener:noop,
  setTimeout:(f,ms)=>{timers.push({f,ms});return timers.length},clearTimeout:noop,
  localStorage:store(storage,'localStorage'),sessionStorage:store(new Map(),'sessionStorage'),indexedDB:forbidden('indexedDB'),caches:forbidden('caches')};
 vm.createContext(sandbox);
  /* one script at a time (files named by src too), as a browser runs them, so a call across blocks before the later one loads fails here too */
 [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].forEach(m=>{const s=/src="([^"]+)"/.exec(m[1]);vm.runInContext(s?fs.readFileSync(require('node:path').join(__dirname,'..',s[1]),'utf8'):m[2],sandbox)});
 const run=code=>vm.runInContext(code,sandbox);
 const prebuild=timers.filter(t=>/idx\(\);\s*lineIdx\(\)/.test(String(t.f)));
 return{run,prebuild,touched}}

/* A test-only reference card, injected into a copy of index.html (the repository file is never changed). */
const withSentinel=(html,word,ver)=>{
 let h=html.replace('const REF=[\n',`const REF=[\n{t:'Cache test card ${word}',k:'${word}',src:[],i:['${word} line used only by the search-cache test']},\n`);
 if(ver)h=h.replace(/const VER='[^']+'/,`const VER='${ver}'`);
 assert.notEqual(h,html,'sentinel injected');return h};

// 1. Prebuild ordering: nothing is indexed during load; the deferred prebuild sees the finished content.
{const storage=new Map([['omsCompassAck','1']]);const a=load(src,storage);
 ok(a.prebuild.length===1,'one deferred search-index prebuild is scheduled at launch');
 ok(a.run('IDX===null&&LIDX===null'),'no search index is built synchronously during load (so load-time content edits cannot be missed)');
 a.prebuild[0].f();
 ok(a.run('Array.isArray(IDX)&&Array.isArray(LIDX)&&IDX.length>0&&LIDX.length>0'),'deferred prebuild fills both indexes');
 ok(a.run(`const m=JSON.stringify([IDX,LIDX]);IDX=null;LIDX=null;m===JSON.stringify([idx(),lineIdx()])`),'memoized index equals a fresh rebuild from the current content');
 ok(a.run(`idx().some(e=>e.k==='mod'&&e.id==='lesion'&&e.t===M('lesion').title)&&!idx().some(e=>e.k==='mod'&&e.id==='dysplasia')`),'index reflects Home consolidation edits made after the module table (title updated, absorbed guest hidden)');
 ok(a.run(`idx().filter(e=>e.k==='mod').length===MODS.filter(m=>!m.hidden).length&&idx().filter(e=>e.k==='em').length===EMS.length&&idx().filter(e=>e.k==='ref').length===REF.length`),'index covers every visible module, SOS card and Ref card exactly once');
}

// 2. New deploy: a content + VER change is indexed from the new page; nothing from the previous load survives.
{const storage=new Map([['omsCompassAck','1']]);
 const v1=load(withSentinel(src,'zqxoldsentinel'),storage);v1.prebuild[0].f();
 ok(v1.run(`idx().some(e=>e.x.includes('zqxoldsentinel'))&&kwHTML(['zqxoldsentinel']).includes('zqxoldsentinel')`),'v1: test card is searchable');
 v1.run(`kwHTML(['lipid']);kwHTML(['zqxoldsentinel']);idx()`);
 const v2=load(withSentinel(src,'zqxnewsentinel','9.9.9-test'),storage);
 ok(v2.run(`VER==='9.9.9-test'&&IDX===null&&LIDX===null`),'v2: starts with no index, even though device storage carried over');
 ok(v2.run(`kwHTML(['zqxoldsentinel'])===''&&!idx().some(e=>e.x.includes('zqxoldsentinel'))&&!lineIdx().some(e=>e.lx.includes('zqxoldsentinel'))`),'v2: content removed by the deploy never appears in search');
 ok(v2.run(`idx().some(e=>e.x.includes('zqxnewsentinel'))&&kwHTML(['zqxnewsentinel']).includes('zqxnewsentinel')`),'v2: content added by the deploy is searchable');
 const writes=[...v1.touched,...v2.touched];
 ok(!writes.some(([s])=>s==='indexedDB'||s==='caches'),'page script never touches IndexedDB or Cache Storage: '+JSON.stringify(writes.filter(([s])=>s==='indexedDB'||s==='caches')));
 ok(!writes.some(([s])=>s==='sessionStorage'),'page script writes nothing to sessionStorage');
 ok(![...storage.entries()].some(([k,v])=>/zqx|idx|index|search/i.test(k)||/zqx/.test(v)||v.length>2000),'localStorage holds no search index or indexed content: '+JSON.stringify([...storage.keys()]));
}

// 3. Source guard: a future persistent cache must come with its own invalidation and tests (fails here first).
{const files=['index.html','handouts/v2.js','handouts/data.js','diagrams.js','preop-scan.js'].map(f=>[f,fs.readFileSync(path.join(root,f),'utf8')]);
 for(const [f,t] of files)ok(!/indexedDB/.test(t),f+': no IndexedDB use (search index stays in memory)');
 ok(!/(setItem|\.put|\.add|\.set)\([^)]*\b(IDX|LIDX|idx\(\)|lineIdx\(\))/.test(src),'index.html: IDX/LIDX are never handed to a storage write');
 ok(/let IDX=null,LIDX=null;/.test(src)&&/function idx\(\)\{if\(IDX\)return IDX;/.test(src)&&/function lineIdx\(\)\{if\(LIDX\)return LIDX;/.test(src),'index.html: indexes are plain in-memory memos (update this test if the cache design changes)');
}

console.log(`${checks} search-cache staleness checks passed (memo equals rebuild; deploys never reuse an old index; nothing persisted). Software checks only, not clinical validation.`);
