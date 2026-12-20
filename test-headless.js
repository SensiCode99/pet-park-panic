/* Pet Park Panic — headless smoke + behavior tests.
   Loads the game's <script> from index.html into a Node vm with DOM/canvas
   stubs and drives real frames through the captured rAF callback.
   The pet-select flow is driven through the real grid buttons, with a stub
   AudioContext, so the audio engine is RUNTIME-verified (the 2026-12-18
   audit could only code-verify it).
   Run: node test-headless.js   (exit code 0 = all checks passed) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const src = blocks.sort((a, b) => b.length - a.length)[0];
if (!src || src.length < 10000) { console.error('FAIL: game script not found'); process.exit(1); }

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log('  ok  ' + name); }
  else { failed++; console.log('FAIL  ' + name); }
}

/* ---------------- static checks on the shipped file ---------------- */
check('static: favicon.svg is the icon', html.includes('<link rel="icon" type="image/svg+xml" href="favicon.svg">'));
check('static: dead favicon.ico link gone', !html.includes('favicon.ico'));
check('static: dead favicon.png link gone', !html.includes('href="favicon.png"'));
check('static: dead apple-touch-icon.png link gone', !html.includes('apple-touch-icon.png'));
check('static: apple touch icon falls back to og.png', html.includes('<link rel="apple-touch-icon" sizes="180x180" href="og.png">'));
check('static: viewport locks scaling (user-scalable=no)', html.includes('user-scalable=no'));
check('static: howto teaches the streak bonus', html.includes('Catch streaks: every 10 catches in a row'));

/* ---------------- DOM / canvas stubs ---------------- */
function gradStub() { return { addColorStop() {} }; }
function ctxStub() {
  return new Proxy({}, {
    get(t, k) {
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return gradStub;
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'canvas') return null;
      if (typeof k === 'string' && !(k in t)) t[k] = function () {};
      return t[k];
    },
    set(t, k, v) { t[k] = v; return true; }
  });
}
function makeEl(tag) {
  const el = {
    tagName: (tag || 'div').toUpperCase(),
    children: [], style: {}, textContent: '', value: '',
    disabled: false, id: '', className: '', onclick: null, parentNode: null,
    _html: '',
    setAttribute(k, v) { this['attr_' + k] = v; },
    getAttribute(k) { return this['attr_' + k]; },
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; },
    addEventListener() {}, removeEventListener() {},
    focus() {}, select() {},
    getContext: () => ctxStub(),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 768, height: 480 }),
    width: 768, height: 480
  };
  const classes = new Set();
  el.classList = {
    add: (...cs) => cs.forEach(c => classes.add(c)),
    remove: (...cs) => cs.forEach(c => classes.delete(c)),
    contains: c => classes.has(c)
  };
  Object.defineProperty(el, 'innerHTML', {
    get() { return this._html; },
    set(v) { this._html = v; if (v === '') this.children = []; }
  });
  return el;
}

/* ---------------- AudioContext stub (records everything) ---------------- */
const audioLog = { constructed: 0, oscillators: 0, gains: 0, buffers: 0, sources: 0 };
function paramStub() {
  return { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {},
           exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} };
}
function nodeStub(kind) {
  return {
    kind, type: '', buffer: null, loop: false,
    gain: paramStub(), frequency: paramStub(), Q: paramStub(),
    threshold: paramStub(), knee: paramStub(), ratio: paramStub(),
    attack: paramStub(), release: paramStub(), playbackRate: paramStub(),
    connect() {}, disconnect() {}, start() {}, stop() {}
  };
}
class AudioContextStub {
  constructor() {
    audioLog.constructed++;
    this.state = 'running';
    this.sampleRate = 44100;
    this.currentTime = 0;
    this.destination = nodeStub('destination');
  }
  resume() { this.state = 'running'; }
  suspend() { this.state = 'suspended'; }
  createGain() { audioLog.gains++; return nodeStub('gain'); }
  createOscillator() { audioLog.oscillators++; return nodeStub('oscillator'); }
  createBiquadFilter() { return nodeStub('filter'); }
  createDynamicsCompressor() { return nodeStub('compressor'); }
  createBuffer(ch, len) { audioLog.buffers++; return { getChannelData: () => new Float32Array(len) }; }
  createBufferSource() { audioLog.sources++; return nodeStub('source'); }
}

/* ---------------- game loader ---------------- */
function loadGame(withAudio) {
  const winListeners = {}, docListeners = {}, canvasListeners = {};
  const store = {};
  const registry = {};
  const canvas = makeEl('canvas');
  registry.game = canvas;
  canvas.addEventListener = (type, fn) => { (canvasListeners[type] = canvasListeners[type] || []).push(fn); };
  const doc = {
    hidden: false,
    getElementById: id => {
      if (!registry[id]) registry[id] = makeEl('div');
      return registry[id];
    },
    createElement: tag => makeEl(tag),
    addEventListener: (type, fn) => { (docListeners[type] = docListeners[type] || []).push(fn); },
    body: makeEl('body')
  };
  let rafCb = null;
  const intervalCbs = [];
  const sandbox = {
    console, Math, JSON, Date, Blob,
    setInterval: cb => { intervalCbs.push(cb); return intervalCbs.length; },
    clearInterval: () => {},
    setTimeout, clearTimeout,
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; }
    },
    navigator: {},
    document: doc,
    requestAnimationFrame: cb => { rafCb = cb; },
    addEventListener: (type, fn) => { (winListeners[type] = winListeners[type] || []).push(fn); }
    // fetch deliberately absent: the tracker must no-op.
  };
  if (withAudio) sandbox.AudioContext = AudioContextStub;
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.module = { exports: {} };
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: 'ppp-script.js' });
  const api = sandbox.PetParkPanic;
  if (!api) throw new Error('window.PetParkPanic hooks missing');
  // Negative-control shim: pre-remaster builds lack the new test hooks.
  // No-op stand-ins let the suite run to completion against them so the
  // new-work checks FAIL cleanly instead of crashing the run. The real
  // build always provides the genuine hooks.
  if (typeof api.freezeSpawns !== 'function') api.freezeSpawns = () => {};
  if (typeof api.clearItems !== 'function') api.clearItems = () => {};
  if (typeof api.setPaused !== 'function') api.setPaused = () => {};
  return {
    api, winListeners, docListeners, canvasListeners, doc, registry, intervalCbs,
    _ts: 0,
    frames(n, stepMs) {
      for (let i = 0; i < n; i++) {
        const cb = rafCb; rafCb = null;
        if (!cb) throw new Error('rAF chain broke at frame ' + i);
        this._ts += (stepMs || 16.7);
        cb(this._ts);
      }
    },
    keyP() { (docListeners.keydown || []).forEach(fn => fn({ key: 'p', preventDefault() {} })); },
    keyUpP() { (docListeners.keyup || []).forEach(fn => fn({ key: 'p', preventDefault() {} })); },
    blur() { (winListeners.blur || []).forEach(fn => fn()); },
    hide() { this.doc.hidden = true; (docListeners.visibilitychange || []).forEach(fn => fn()); },
    // Drive the game until cond(state) or the frame budget runs out.
    until(cond, maxFrames) {
      for (let i = 0; i < (maxFrames || 600); i++) {
        if (cond(this.api.getState())) return true;
        this.frames(5);
      }
      return cond(this.api.getState());
    }
  };
}

/* ---------------- roster integrity (the credits are the contract) ---------------- */
const EXPECTED_ROSTER = [
  ['Willow', 'Rich', false], ['Summer', 'Rich', false], ['Riley', 'Peggy', true],
  ['Diesel', 'Taz', true], ['Puzle', 'Rich', false], ['Farley', 'Taz', false],
  ['Gretsch', 'No-Go', false], ['Daphne', 'No-Go', false], ['Theo', 'HuggyBurr', false],
  ['Khloe', 'HuggyBurr', false], ['Sarg', 'CiGrip', false],
  ['The Terrier in Sunglasses', 'Community', false], ['Thick the Cat', 'WetPuh', false],
  ['Shiba', 'GoldenTipo', false], ['The Spaniel', 'bonddee', false],
  ['Grey Cat', 'Bryceguy', false], ['Orange Cat', 'Bryceguy', false],
  ['The Puppy Next Door', 'The neighbors', false]
];

/* ================= boot + select flow (audio runtime-verified) ================= */
audioLog.constructed = 0; audioLog.oscillators = 0;
const g = loadGame(true);
let st = g.api.getState();
check('boots to the pet-select screen', st.gameState === 'select');
check('audio stays lazy at boot (no context before a gesture)', audioLog.constructed === 0);
check('roster has all 18 pets', g.api.PETS.length === 18);
check('roster names + owners + specials exactly as shipped',
  EXPECTED_ROSTER.every((e, i) => {
    const p = g.api.PETS[i];
    return p && p.name === e[0] && p.owner === e[1] && !!p.special === e[2];
  }));
const grid = g.registry.petGrid;
check('select grid builds one card per pet', grid.children.length === 18);
check('cards carry the pet-color medallion hook (--pc:)',
  grid.children.every(c => typeof c.innerHTML === 'string' && c.innerHTML.includes('--pc:')));

// Click Willow's card — the real select flow, gesture and all.
grid.children[0].onclick();
st = g.api.getState();
check('clicking a pet card starts the run', st.gameState === 'playing' && st.petIndex === 0);
check('pet-select gesture creates the AudioContext (audio runtime-verified)', audioLog.constructed === 1);
// Pump the music scheduler: steps should schedule real oscillators.
for (let i = 0; i < 40; i++) g.intervalCbs.forEach(cb => cb());
check('music scheduler produces oscillators', audioLog.oscillators > 0);

/* ================= scoring ================= */
g.api.freezeSpawns(); g.api.clearItems();
g.api.setPlayerX(384);
g.api.spawnItem('bone', 384);
check('bone catch pays +10', g.until(s => s.score >= 10, 600) && g.api.getState().score === 10);
check('streak is 1 after one catch', g.api.getState().streak === 1);
g.api.spawnItem('golden', 384);
check('golden catch pays +50', g.until(s => s.score >= 60, 600) && g.api.getState().score === 60);

/* ================= streaks: milestone, drop reset, hazard reset ================= */
for (let i = 0; i < 7; i++) { // streak 3..9
  g.api.spawnItem('bone', 384);
  const before = g.api.getState().score;
  g.until(s => s.score > before, 600);
}
check('streak reaches 9', g.api.getState().streak === 9);
{
  const before = g.api.getState().score;
  g.api.spawnItem('bone', 384);
  g.until(s => s.score > before, 600);
  const after = g.api.getState();
  check('10th straight catch pays the +25 streak bonus (10 + 25)',
    after.streak === 10 && after.score === before + 35);
  check('bestStreak remembers 10', after.bestStreak === 10);
}
// A dropped treat resets the streak: park the pet far from the drop.
g.api.setPlayerX(60);
g.api.spawnItem('bone', 700);
check('dropped treat resets the streak to 0',
  g.until(s => s.itemCount === 0, 900) && g.api.getState().streak === 0);
// A hazard catch costs a life and resets the streak.
g.api.setPlayerX(384);
g.api.spawnItem('bone', 384);
g.until(s => s.streak === 1, 600);
const livesBefore = g.api.getState().lives;
g.api.spawnItem('onion', 384);
check('onion catch costs a life and resets the streak',
  g.until(s => s.lives < livesBefore, 600) && g.api.getState().streak === 0);
// Invulnerability: a second hazard arriving in the same moment falls
// straight through the pet (the window is 1.2s from the hit; a fresh spawn
// from the top would land after it expires, so the pair drops together).
g.api.spawnItem('bone', 384);
g.until(s => s.streak === 1, 600);
const livesPair = g.api.getState().lives;
g.api.spawnItem('onion', 384);
g.api.spawnItem('choc', 384);
g.until(s => s.lives < livesPair, 600);
g.until(s => s.itemCount === 0, 900); // the chocolate falls past and off-screen
check('hazard passes through while invulnerable (no second life lost)',
  g.api.getState().lives === livesPair - 1);

/* ================= angel catch radius ================= */
{
  const g2 = loadGame(false);
  g2.api.startGame(2); // Riley — angel, radius 56
  g2.api.freezeSpawns(); g2.api.clearItems();
  g2.api.setPlayerX(384);
  g2.api.spawnItem('bone', 384 + 50); // 50px off-center: outside 36, inside 56
  check('angel pet catches at 50px off-center (wider zone)',
    g2.until(s => s.score >= 10, 600));
  const g3 = loadGame(false);
  g3.api.startGame(0); // Willow — radius 36
  g3.api.freezeSpawns(); g3.api.clearItems();
  g3.api.setPlayerX(384);
  g3.api.spawnItem('bone', 384 + 50);
  g3.frames(300);
  check('regular pet does NOT catch at 50px off-center', g3.api.getState().score === 0);
}

/* ================= pause: P key, freeze, blur / tab-hide auto-pause ================= */
{
  const g4 = loadGame(false);
  g4.api.startGame(0);
  g4.api.freezeSpawns();
  g4.api.spawnItem('bone', 200);
  g4.frames(30);
  g4.keyP();
  check('P key pauses', g4.api.getState().paused === true);
  const snap = JSON.stringify(g4.api.getState());
  g4.frames(120);
  const snap2 = JSON.stringify(g4.api.getState());
  check('paused sim is frozen bit-for-bit (items, score, elapsed)', snap === snap2);
  g4.keyP();
  check('P key resumes', g4.api.getState().paused === false);
  g4.blur();
  check('window blur auto-pauses', g4.api.getState().paused === true);
  g4.api.setPaused(false);
  g4.hide();
  check('tab hide auto-pauses', g4.api.getState().paused === true);
}

/* ================= movement + game over ================= */
{
  const g5 = loadGame(false);
  g5.api.startGame(1);
  const x0 = g5.api.getState().playerX;
  g5.api.key('left', true);
  g5.frames(30);
  check('holding left moves the pet left', g5.api.getState().playerX < x0);
  g5.api.key('left', false);

  const g6 = loadGame(false);
  g6.api.startGame(0);
  g6.api.freezeSpawns(); g6.api.clearItems();
  g6.api.setPlayerX(384);
  for (let hit = 0; hit < 3; hit++) {
    const lb = g6.api.getState().lives;
    g6.api.spawnItem('onion', 384);
    g6.until(s => s.lives < lb || s.gameState === 'over', 600);
    g6.frames(100); // outlast the 1.2s invulnerability window
  }
  check('three hazard hits end the game', g6.api.getState().gameState === 'over');
  check('game-over screen is revealed',
    !g6.registry.endScreen.classList.contains('hidden'));
  check('end text reports the longest streak',
    String(g6.registry.endText.textContent).includes('Longest catch streak:'));
}

/* ================= boot without audio (degrade silently) ================= */
{
  const g7 = loadGame(false);
  g7.api.startGame(4);
  g7.frames(60);
  check('game runs fine with no AudioContext at all', g7.api.getState().gameState === 'playing');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
