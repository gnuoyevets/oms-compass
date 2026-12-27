#!/usr/bin/env node
/* Acceptance tests for Codex review findings:
   1. PR #105 (P1): block/redact person names from AI handoff (scanFactLines, doseDrug, outbound Copy/Share full-prompt check).
   2. PR #107 (P2): clause-scoped quit/stopped guard in historyFacts().
   Zero external dependencies (Node vm). Run: node tests/acceptance-codex-105-107.cjs */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

function bootApp() {
  const noop = () => {};
  const elements = new Map();
  const listeners = {};
  const makeEl = (tag = 'div') => {
    const attrs = new Map();
    const classes = new Set();
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      innerHTML: '',
      textContent: '',
      value: '',
      hidden: false,
      disabled: false,
      style: {},
      dataset: {},
      classList: {
        add: c => classes.add(c),
        remove: c => classes.delete(c),
        toggle: (c, f) => { if (f === undefined) { classes.has(c) ? classes.delete(c) : classes.add(c); } else if (f) classes.add(c); else classes.delete(c); },
        contains: c => classes.has(c)
      },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: k => attrs.has(k) ? attrs.get(k) : null,
      removeAttribute: k => attrs.delete(k),
      hasAttribute: k => attrs.has(k),
      addEventListener: (k, fn) => { (el._ev[k] ??= []).push(fn); },
      dispatchEvent: ev => { (el._ev[ev.type] || []).forEach(fn => fn(ev)); },
      _ev: {},
      closest: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      insertAdjacentHTML: noop,
      appendChild: c => { children.push(c); return c; },
      focus: noop,
      select: noop
    };
    return el;
  };
  const document = {
    getElementById: id => { if (!elements.has(id)) elements.set(id, makeEl()); return elements.get(id); },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: (k, fn) => { (listeners[k] ??= []).push(fn); },
    createElement: tag => makeEl(tag),
    body: makeEl('body'),
    documentElement: makeEl('html')
  };
  const storage = new Map([['omsCompassAck', '1']]);
  let copied = null;
  let shared = null;
  const navigator = {
    clipboard: { writeText: async t => { copied = t; } },
    share: async obj => { shared = obj; }
  };
  const sandbox = {
    console, document, navigator,
    scrollTo: noop,
    location: { hash: '', pathname: '/', search: '', href: 'http://127.0.0.1/' },
    history: { replaceState: noop, pushState: noop },
    addEventListener: noop,
    setTimeout: noop,
    clearTimeout: noop,
    Event: function Event(type) { this.type = type; },
    localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: k => storage.delete(k) },
    URL, URLSearchParams, Intl, Math, Date, JSON, RegExp, Object, Array, Set, Map, String, Number, Boolean, Error, Promise
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  for (const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
    const s = /src="([^"]+)"/.exec(m[1]);
    vm.runInContext(s ? fs.readFileSync(path.join(ROOT, s[1]), 'utf8') : m[2], sandbox);
  }
  return {
    sandbox,
    listeners,
    elements,
    getCopied: () => copied,
    getShared: () => shared,
    resetOutbound: () => { copied = null; shared = null; },
    run: code => vm.runInContext(code, sandbox)
  };
}

test('1. scanFactLines() scrubs every SCAN_FACTS bucket through scanScrub(), not only off and notes', () => {
  const { run } = bootApp();
  const buckets = ['vitals', 'labs', 'doses', 'history', 'planned', 'chosen', 'family', 'off', 'notes'];
  for (const k of buckets) {
    const out = run(`scanFactLines({ ${k}: ['Dr. Jane Smith 555-123-4567 jane@example.com 01/15/1980'] }).join('\\n')`);
    assert.ok(!/Jane\s+Smith/i.test(out), `bucket "${k}" leaked titled name: ${out}`);
    assert.ok(!/555-123-4567/.test(out), `bucket "${k}" leaked phone: ${out}`);
    assert.ok(!/jane@example\.com/i.test(out), `bucket "${k}" leaked email: ${out}`);
    assert.ok(!/01\/15\/1980/.test(out), `bucket "${k}" leaked date: ${out}`);
  }
  // Legitimate clinical facts stay intact
  const clean = run(`scanFactLines({
    vitals: ['BP 142/88', 'HR 78'],
    labs: ['INR 2.6', 'Hgb 11.2 g/dL low'],
    doses: ['apixaban 5 mg BID'],
    history: ['MI about 6 years ago'],
    planned: ['#17', 'extraction'],
    family: ['father: MI']
  }).join('\\n')`);
  assert.match(clean, /BP 142\/88/);
  assert.match(clean, /INR 2\.6/);
  assert.match(clean, /apixaban 5 mg BID/);
  assert.match(clean, /MI about 6 years ago/);
});

test('2. doseDrug() redacts/blocks person-name tokens immediately before a strength (e.g., "Smith 5 mg") while preserving real drugs', () => {
  const { run } = bootApp();
  // Verify doseFacts / parse output AND doseDrug directly via PREOP_SCAN
  const r = run(`(() => {
    const p = PREOP_SCAN.parse('Medications: Smith 5 mg, apixaban 5 mg BID, MS Contin 15 mg BID');
    return { doses: p.facts.doses, hasRedactor: typeof PREOP_SCAN.redactStrengthNames === 'function', redacted: typeof PREOP_SCAN.redactStrengthNames === 'function' ? PREOP_SCAN.redactStrengthNames('Smith 5 mg and apixaban 5 mg BID') : '' };
  })()`);
  assert.ok(!r.doses.some(d => /\bSmith\b/i.test(d)), `parse doses leaked Smith: ${JSON.stringify(r.doses)}`);
  assert.ok(r.doses.some(d => /apixaban 5 mg BID/i.test(d)), `parse lost apixaban: ${JSON.stringify(r.doses)}`);
  assert.ok(r.hasRedactor, 'PREOP_SCAN must expose redactStrengthNames()');
  assert.ok(!/\bSmith\b/i.test(r.redacted), `redactStrengthNames leaked Smith: ${r.redacted}`);
  assert.match(r.redacted, /5 mg/, 'redactStrengthNames preserves dose');
  assert.match(r.redacted, /apixaban 5 mg BID/, 'redactStrengthNames preserves real drug');

  // Verify doseDrug() itself never returns "Smith" (inspect source-level / direct call)
  const src = fs.readFileSync(path.join(ROOT, 'preop-scan.js'), 'utf8');
  assert.match(src, /function doseDrug\([\s\S]*?aiDrugName\(/, 'doseDrug() itself must check aiDrugName() and redact unrecognized names');
});

test('3. Outbound Copy/Share handlers validate the full composed prompt and prevent "Smith 5 mg" from leaking unscrubbed', () => {
  const env = bootApp();
  const { run, listeners } = env;
  // Simulate a prompt where "Smith 5 mg" is injected into S.scanAI.doses (bypassing parse) OR typed into #askq
  const check = run(`(() => {
    newPatient();
    S.pf.age = '72'; S.wt = 80;
    S.scanAI = { doses: ['Smith 5 mg', 'apixaban 5 mg BID'] };
    const fromScanAI = askPrompt('asmt', '');
    const hitsFromQ = askPromptPhi('asmt', 'Is Smith 5 mg safe?', askPrompt('asmt', 'Is Smith 5 mg safe?'));
    const hitsClean = askPromptPhi('asmt', 'Check bleeding risk', askPrompt('asmt', 'Check bleeding risk'));
    return { fromScanAI, hitsFromQ, hitsClean };
  })()`);
  assert.ok(!/\bSmith\b/i.test(check.fromScanAI), `askPrompt leaked Smith from S.scanAI.doses: ${check.fromScanAI}`);
  assert.ok(check.hitsFromQ.length > 0, `full-prompt validator must flag "Smith 5 mg" in question: ${JSON.stringify(check.hitsFromQ)}`);
  assert.equal(check.hitsClean.length, 0, `clean prompt must have 0 PHI false positives, got: ${JSON.stringify(check.hitsClean)}`);

  // Simulate clicking Copy ([data-ask-go]) and Share ([data-ask-share]) when composed prompt contains "Smith 5 mg"
  const clickHandlers = listeners.click || [];
  assert.ok(clickHandlers.length > 0, 'document click handler missing');
  const blockedResult = run(`(() => {
    newPatient(); S.pf.age = '72'; S.wt = 80;
    const askEl = document.getElementById('asksheet');
    askEl.hidden = false;
    S.askK = 'asmt';
    const qEl = { value: 'Check Smith 5 mg before extraction' };
    const stEl = { textContent: '' };
    const scEl = { focus() {} };
    askEl.querySelector = sel => sel === '#askq' ? qEl : sel === '#askst' ? stEl : sel === '[data-ask-scrub]' ? scEl : null;
    return { qEl, stEl };
  })()`);
  env.resetOutbound();
  const makeClickEv = attr => {
    let prevented = false;
    return {
      target: { closest: sel => sel === `[${attr}]` ? {} : null },
      preventDefault: () => { prevented = true; },
      stopImmediatePropagation: () => {},
      wasPrevented: () => prevented
    };
  };
  const evShare = makeClickEv('data-ask-share');
  clickHandlers.forEach(fn => fn(evShare));
  assert.equal(env.getShared(), null, 'Share handler must block outbound share when prompt contains "Smith 5 mg"');
  assert.equal(env.getCopied(), null, 'Share handler must not fall back to clipboard copy when blocked');

  const evGo = makeClickEv('data-ask-go');
  clickHandlers.forEach(fn => fn(evGo));
  assert.ok(evGo.wasPrevented(), 'Copy & open link must be prevented when prompt contains "Smith 5 mg"');
  assert.equal(env.getCopied(), null, 'Copy handler must not write "Smith 5 mg" to clipboard');

  // Verify zero false positives across all 25 REF cards, 50 MODS, and 36 FIND prompts
  const fp = run(`(() => {
    const bad = [];
    newPatient(); S.pf.age = '72'; S.wt = 80;
    for (let i = 0; i < REF.length; i++) {
      const p = askPrompt('ref:' + i, '');
      const h = askPromptPhi('ref:' + i, '', p);
      if (h.length) bad.push(['ref:' + i, h]);
    }
    for (const m of MODS) {
      newPatient(); S.pf.age = '72'; S.wt = 80; S.mod = m.id;
      const p = askPrompt('', '');
      const h = askPromptPhi('', '', p);
      if (h.length) bad.push(['mod:' + m.id, h]);
    }
    for (const f of FIND) {
      newPatient(); S.pf.age = '72'; S.wt = 80; S.view = 'find'; S.fid = f.id;
      const p = askPrompt('', '');
      const h = askPromptPhi('', '', p);
      if (h.length) bad.push(['find:' + f.id, h]);
    }
    return bad;
  })()`);
  assert.deepEqual([...fp], [], `False positives in askPromptPhi across app screens: ${JSON.stringify(fp)}`);
});

test('4. historyFacts() scopes quit/stopped guard to the same sentence/clause: "Quit smoking. Had MI in 2020." vs "Quit smoking in 2020."', () => {
  const { run } = bootApp();
  const Y = new Date().getFullYear();
  const yr6 = Y - 6;
  const yr16 = Y - 16;

  // Case A: Quit smoking. Had MI in 2020. (exact prompt case)
  const a = run(`PREOP_SCAN.parse('Quit smoking. Had MI in 2020.').facts.history`);
  assert.ok(a.some(x => /\bMI\b.*years ago/i.test(x)), `expected dated MI event, got: ${JSON.stringify(a)}`);
  assert.ok(a.some(x => x === 'smoking: quit'), `expected undated "smoking: quit", got: ${JSON.stringify(a)}`);
  assert.ok(!a.some(x => /quit.*(?:years ago|2020|ago)/i.test(x)), `must not assign 2020 to smoking quit: ${JSON.stringify(a)}`);

  // Case B: True smoking cessation date: "Quit smoking in 2020."
  const b = run(`PREOP_SCAN.parse('Quit smoking in 2020.').facts.history`);
  assert.ok(b.some(x => /smoking: quit.*years ago/i.test(x)), `expected dated smoking quit, got: ${JSON.stringify(b)}`);

  // Case C: Sentence / clause boundaries without an event token — must NOT steal date from another clause!
  for (const s of [
    'Quit smoking. Routine checkup in 2020.',
    'Quit smoking.Routine checkup in 2020.',
    'Quit smoking — routine checkup in 2020.',
    'Quit smoking and had dental visit in 2020.'
  ]) {
    const c = run(`PREOP_SCAN.parse(${JSON.stringify(s)}).facts.history`);
    assert.ok(c.some(x => x === 'smoking: quit'), `expected undated "smoking: quit" for "${s}", got: ${JSON.stringify(c)}`);
    assert.ok(!c.some(x => /quit.*(?:years ago|2020|ago)/i.test(x)), `must not steal 2020 across clause boundary for "${s}": ${JSON.stringify(c)}`);
  }

  // Case D: Semicolon boundary separating quit and event
  const d = run(`PREOP_SCAN.parse('Stopped smoking; had stroke in ${yr6}.').facts.history`);
  assert.ok(d.some(x => /stroke about 6 years ago/i.test(x)), `expected dated stroke, got: ${JSON.stringify(d)}`);
  assert.ok(!d.some(x => /quit.*about 6/i.test(x)), `must not assign stroke date to quit across semicolon: ${JSON.stringify(d)}`);

  // Case E: Intervening word in same quit clause + separate event clause
  const e = run(`PREOP_SCAN.parse('Quit smoking completely in ${yr16}. Had MI in ${yr6}.').facts.history`);
  assert.ok(e.some(x => /smoking: quit about 16 years ago/i.test(x)), `expected quit about 16 years ago, got: ${JSON.stringify(e)}`);
  assert.ok(e.some(x => /MI about 6 years ago/i.test(x)), `expected MI about 6 years ago, got: ${JSON.stringify(e)}`);
});

test('5. General case: seeded person-name-before-strength sweep across 25 surnames never leaks into AI prompt or Copy/Share', () => {
  const { run } = bootApp();
  const names = ['Smith', 'Johnson', 'Patel', 'Garcia', 'Kim', 'Nguyen', 'OConnor', 'Petraitis', 'Kowalski', 'Alvarez',
    'Chatterjee', 'Desai', 'Fischer', 'Galloway', 'Hernandez', 'Ivanov', 'Keller', 'Lombardi', 'Mendoza', 'Nakamura',
    'Okonkwo', 'Pellegrini', 'Rosenberg', 'Sorensen', 'Yamamoto'];
  const units = ['5 mg', '10 mg', '25 mcg', '500 mg', '20 mEq'];
  const leaks = run(`(() => {
    const names = ${JSON.stringify(names)};
    const units = ${JSON.stringify(units)};
    const bad = [];
    for (let i = 0; i < names.length; i++) {
      const n = names[i], u = units[i % units.length];
      const p = PREOP_SCAN.parse('Medications: ' + n + ' ' + u + ', apixaban 5 mg BID');
      const lines = scanFactLines(p.facts).join('\\n');
      if (new RegExp('\\\\b' + n + '\\\\b', 'i').test(lines)) bad.push('parse:' + n);
      const qHits = askPromptPhi('asmt', 'Review ' + n + ' ' + u, askPrompt('asmt', 'Review ' + n + ' ' + u));
      if (!qHits.length) bad.push('prompt-missed:' + n + ' ' + u);
    }
    return bad;
  })()`);
  assert.deepEqual([...leaks], [], `Leaked or missed person names before strength: ${JSON.stringify(leaks)}`);
});

let passed = 0, failed = 0;
for (const [name, fn] of tests) {
  try {
    fn();
    console.log('  ✓ ' + name);
    passed++;
  } catch (e) {
    console.error('  ✗ ' + name + '\n      ' + (e && e.message ? e.message : e));
    failed++;
  }
}
console.log(`\nAcceptance (codex-105-107): ${passed} passed, ${failed} failed, ${tests.length} total`);
process.exit(failed ? 1 : 0);
