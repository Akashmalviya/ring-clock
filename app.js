'use strict';
const $ = id => document.getElementById(id);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const fmt = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const mm = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = x => .5 - .5 * Math.cos(Math.PI * clamp(x, 0, 1));
const EXT = 'm4a';
const rmq = matchMedia('(prefers-reduced-motion: reduce)');
let reduced = rmq.matches;
rmq.addEventListener?.('change', e => { reduced = e.matches; });
const farMQ = matchMedia('(orientation: landscape) and (max-height: 520px)');
const inPreview = (() => { try { return !!window.claude || window.top !== window.self; } catch { return true; } })();
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const wall = () => Date.now();
const LOGKEY = { box: 'rc_log', prana: 'rc_plog', plank: 'rc_klog' };
const KINDS = { box: 'Boxing', prana: 'Pranayam', plank: 'Plank' };
addEventListener('pointerdown', () => { audio(); preloadSounds(); }, { once: true });
function pulse(el, s = 1.06) { if (!reduced && el.animate) el.animate([{ scale: s }, { scale: 1 }], { duration: 220, easing: 'cubic-bezier(.22,1,.36,1)' }); }
const prefs = Object.assign({ lead: 10, voice: true, vibe: true, pVoice: true, kVoice: true, kKg: 0, kEvery: 30, mix: true, logKind: 'box', bellSound: 'classic', breath: true }, store.get('rc_prefs', {}));
const savePrefs = () => store.set('rc_prefs', prefs);
function buzz(pattern) { if (prefs.vibe) { try { navigator.vibrate?.(pattern); } catch {} } }

/* ---------- sound ----------
   iOS: set navigator.audioSession.type BEFORE the AudioContext exists ('ambient' mixes with the user's music).
   All sound, voice included, is a recorded clip through Web Audio. NEVER speechSynthesis. */
let ac, quietT, busyUntil = 0;
function applySession() { try { if (navigator.audioSession) navigator.audioSession.type = prefs.mix ? 'ambient' : 'playback'; } catch {} }
function audio(holdSec = 0.3) {
  if (!ac) { applySession(); ac = new (window.AudioContext || window.webkitAudioContext)(); }
  if (ac.state !== 'running') ac.resume();
  busyUntil = Math.max(busyUntil, performance.now() + holdSec * 1000);
  clearTimeout(quietT);
  quietT = setTimeout(() => { if (ac?.state === 'running') ac.suspend(); }, busyUntil - performance.now() + 250);
  return ac;
}
const SOUND_NAMES = ['classic', 'soft', 'gong', 'clapper', 'rest', 'done', 'chime', 'plate', 'lights', 'crowd', 'medal'];
const sndBuf = new Map();
function loadSound(name) {
  if (sndBuf.has(name) || !ac) return;
  sndBuf.set(name, 'loading');
  fetch(`sounds/${name}.${EXT}`).then(r => r.ok ? r.arrayBuffer() : Promise.reject(name))
    .then(b => ac.decodeAudioData(b)).then(buf => sndBuf.set(name, buf)).catch(() => sndBuf.set(name, null));
}
const preloadSounds = () => SOUND_NAMES.forEach(loadSound);
function playSound(name, times = 1, gap = 0.7) {
  const buf = sndBuf.get(name);
  if (!buf || buf === 'loading') return false;
  const a = audio(times * gap + buf.duration + 0.1);
  for (let n = 0; n < times; n++) {
    const src = a.createBufferSource(), g = a.createGain();
    src.buffer = buf; g.gain.value = 1;
    src.connect(g).connect(a.destination); src.start(a.currentTime + 0.02 + n * gap);
  }
  return true;
}
const BELLS = {
  classic: { f: [880, 1320, 2210, 2960], vol: .5, len: 1.8, gap: .42 },
  soft: { f: [523, 784, 1568, 2093], vol: .3, len: 1.3, gap: .5 }
};
function bell(times = 1) {
  const kind = prefs.bellSound || 'classic';
  if (playSound(kind, times, kind === 'gong' ? 1.4 : .6)) return;
  if (kind === 'gong') { bowl(times, 147, 4.5); return; }
  const B = BELLS[kind] || BELLS.classic;
  const a = audio(times * B.gap + B.len + .1);
  for (let n = 0; n < times; n++) {
    const t0 = a.currentTime + n * B.gap;
    B.f.forEach((f, i) => {
      const o = a.createOscillator(), g = a.createGain();
      o.frequency.value = f; o.type = 'sine';
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(B.vol / (i + 1), t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + B.len - i * 0.3);
      o.connect(g).connect(a.destination); o.start(t0); o.stop(t0 + B.len + .1);
    });
  }
}
function bowl(times = 1, base = 392, len = 4) {
  const a = audio(times * 1.1 + len);
  for (let n = 0; n < times; n++) {
    const t0 = a.currentTime + n * 1.1;
    [[1, .34], [2.76, .12], [5.4, .05]].forEach(([m, v]) => {
      const o = a.createOscillator(), g = a.createGain();
      o.frequency.value = base * m; o.type = 'sine';
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(v, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + len / Math.sqrt(m));
      o.connect(g).connect(a.destination); o.start(t0); o.stop(t0 + len + 0.1);
    });
  }
}
function pip() {
  const a = audio(), o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
  o.type = 'triangle'; o.frequency.value = 990;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.25);
}
function clack() {
  if (playSound('clapper')) return;
  const a = audio(0.4);
  [0, 0.17].forEach(d => {
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + d;
    o.type = 'square'; o.frequency.value = 1500;
    g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.08);
  });
}
const clipRaw = new Map(), clipBuf = new Map();
let voiceSrc = [], voiceGen = 0;
function loadClip(id) {
  if (!clipRaw.has(id)) {
    const p = fetch(`voice/${id}.${EXT}`).then(r => r.ok ? r.arrayBuffer() : Promise.reject(id));
    p.catch(() => clipRaw.delete(id)); clipRaw.set(id, p);
  }
  return clipRaw.get(id);
}
async function clip(id) {
  if (!clipBuf.has(id)) clipBuf.set(id, await audio().decodeAudioData((await loadClip(id)).slice(0)));
  return clipBuf.get(id);
}
function stopVoice() { voiceGen++; voiceSrc.forEach(x => { try { x.stop(); } catch {} }); voiceSrc = []; }
async function say(...ids) {
  stopVoice(); const gen = voiceGen;
  let bufs;
  try { bufs = await Promise.all(ids.filter(Boolean).map(clip)); } catch { return; }
  if (gen !== voiceGen || !bufs.length) return;
  const a = audio(bufs.reduce((t, b) => t + b.duration + 0.05, 0.1));
  let t = a.currentTime + 0.02;
  voiceSrc = bufs.map(b => {
    const src = a.createBufferSource(), g = a.createGain();
    src.buffer = b; g.gain.value = 1.3;
    src.connect(g).connect(a.destination); src.start(t); t += b.duration + 0.05;
    return src;
  });
}
function prefetchVoice() {
  fetch('voice/lines.txt').then(r => r.text()).then(txt => {
    txt.split('\n').filter(l => l && l[0] !== '#').forEach(l => loadClip(l.split('|')[0]));
  }).catch(() => {});
}

/* ---------- setup data ---------- */
const cfg = store.get('rc_cfg', { warmup: 300, rounds: 3, round: 180, rest: 60 });
const BUILTIN = [
  { name: 'Amateur', p: [300, 3, 180, 60] },
  { name: 'Bag work', p: [300, 6, 120, 60] },
  { name: 'Pro bout', p: [300, 12, 180, 60] },
  { name: 'Quick burn', p: [180, 5, 60, 30] }
];
let custom = store.get('rc_presets', []);
const cfgKey = () => [cfg.warmup, cfg.rounds, cfg.round, cfg.rest].join(',');

/* ---------- session ----------
   The timer runs on a wall-clock timeline: the current phase is worked out from when the session started,
   minus time paused, plus time skipped. If the screen locks or the app closes, it picks up at the right spot. */
let S = null, L = null, ticker, wake, paused = false, pending, toastT, rTimer;
let lastIdx = -1, lastSec = -1, lastTick = 0;
function build() {
  const p = [];
  if (cfg.warmup) p.push({ t: 'warmup', s: cfg.warmup, label: 'Warm-up' });
  for (let i = 1; i <= cfg.rounds; i++) {
    p.push({ t: 'round', s: cfg.round, n: i, label: `Round ${i}` });
    if (i < cfg.rounds && cfg.rest) p.push({ t: 'rest', s: cfg.rest, label: 'Rest' });
  }
  return p;
}
function sessionPhases() {
  const p = build();
  if (prefs.lead) p.unshift({ t: 'ready', s: prefs.lead, label: 'Get ready' });
  return p;
}
const activeMs = () => (S.pausedAt ?? wall()) - S.start - S.paused;
const totalMs = () => S.phases.reduce((a, p) => a + p.s * 1000, 0);
function locate() {
  const e = activeMs() + S.shift, tot = totalMs();
  let acc = 0;
  for (let i = 0; i < S.phases.length; i++) {
    const d = S.phases[i].s * 1000;
    if (e < acc + d) return { idx: i, rem: acc + d - e, into: e - acc, left: tot - e, done: false };
    acc += d;
  }
  const last = S.phases.length - 1;
  return { idx: last, rem: 0, into: S.phases[last].s * 1000, left: 0, done: true };
}
const saveSession = () => store.set('rc_session', S);

/* ---------- words ---------- */
const isFinal = p => p && p.t === 'round' && p.n === S.meta.rounds && S.meta.rounds > 1;
const calm = () => S?.kind === 'prana';
const plank = () => S?.kind === 'plank';
const upward = p => plank() && p.t === 'plank';
const voiceOn = () => calm() ? prefs.pVoice : plank() ? prefs.kVoice : prefs.voice;
const isMain = p => calm() ? p.t !== 'ready' : p.t === 'round';
const gong = n => calm() ? bowl(n) : bell(n);
const phaseKey = p => isFinal(p) ? 'final' : p.t;
const phaseTitle = p => isFinal(p) ? 'Final round' : p.t === 'round' ? `Round ${p.n}` : p.label;
const nextName = n => isFinal(n) ? 'Final round' : phaseTitle(n);
const durClip = (s, pre, max) => s % 60 === 0 && s / 60 >= 1 && s / 60 <= max ? `${pre}-${s / 60}` : null;
const nameClip = p => !p ? null : isFinal(p) ? 'final-round' : p.t === 'round' ? `round-${p.n}` : p.t === 'rest' ? 'rest' : p.t === 'warmup' ? 'warm-up' : null;
const word = w => calm() ? `p-${w}` : w;
const kgText = kg => kg ? `${+kg.toFixed(1)} kg` : 'No weight';
const every = s => s % 60 ? `${s}s` : `${s / 60} min`;
const timeClips = sec => { const m = Math.floor(sec / 60), r = sec % 60; return m > 20 ? [] : [m ? `min-${m}` : null, r ? `sec-${r}` : null]; };
function subText(p, n) {
  if (calm()) return p.t === 'ready' ? (n ? `Sit tall. ${n.label} first.` : 'Sit tall.') : p.tip;
  if (plank()) return p.t === 'ready' ? (S.meta.kg ? `Plate on, ${kgText(S.meta.kg)}` : 'Elbows under shoulders') : S.meta.kg ? `${kgText(S.meta.kg)} on. Hold strong.` : 'Hold strong.';
  if (p.t === 'ready') return n ? `Gloves on. ${nextName(n)} first.` : 'Gloves on.';
  if (p.t === 'warmup') return 'Loosen up.';
  if (p.t === 'round') return S.meta.rounds > 1 ? `of ${S.meta.rounds}` : 'Go.';
  return n ? `${nextName(n)} next.` : 'Breathe.';
}
function announce(p, delay = 650) {
  if (!voiceOn()) return;
  const ids = calm() ? (p.t === 'ready' ? ['settle'] : [p.t, durClip(p.s, 'pmin', 15)])
    : plank() ? [p.t === 'ready' ? 'pk-ready' : 'go']
    : p.t === 'ready' ? ['get-ready']
    : p.t === 'warmup' ? ['warm-up', durClip(p.s, 'min', 20)]
    : p.t === 'rest' ? ['rest', durClip(p.s, 'min', 20)]
    : [nameClip(p)];
  setTimeout(() => { if (S && !S.finished) say(...ids); }, delay);
}
function toast(msg, ms = 2800) {
  const el = $('toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), ms);
}
/* Undo bar: 4 seconds after restart or back. It sits above the controls, never over them. */
let undoT, undoFn;
function hideUndo() { clearTimeout(undoT); undoFn = null; $('undo').classList.remove('show'); }
function offerUndo(msg, fn) {
  undoFn = fn; $('undoMsg').textContent = msg; const u = $('undo'); u.classList.add('show');
  if (window.Motion && !reduced) Motion.animate(u, { y: [18, 0], opacity: [0, 1] }, { type: 'spring', stiffness: 420, damping: 26 });
  $('undoBar').getAnimations().forEach(a => a.cancel());
  $('undoBar').animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: 4000, easing: 'linear', fill: 'forwards' });
  clearTimeout(undoT); undoT = setTimeout(hideUndo, 4000);
}
$('undoBtn').onclick = () => { const f = undoFn; hideUndo(); if (f) f(); };
async function lock() {
  try { if (!navigator.wakeLock) return false; wake = await navigator.wakeLock.request('screen'); return true; } catch { return false; }
}

/* ---------- start / open ---------- */
function start() {
  audio(); preloadSounds();
  S = { phases: sessionPhases(), start: wall(), paused: 0, pausedAt: null, shift: 0, readyActive: 0, readyDone: !prefs.lead, meta: { ...cfg }, finished: false, early: false };
  openClock('fresh');
}
function startPrana() {
  audio(); preloadSounds();
  const phases = pplan.filter(x => !x.off).map(({ k, m }) => ({ t: k, s: m * 60, label: PBY[k].name, tip: PBY[k].tip })).filter(p => p.s);
  phases.forEach((p, i) => p.n = i + 1);
  const meta = { rounds: phases.length };
  phases.unshift({ t: 'ready', s: 5, label: 'Settle in' });
  S = { kind: 'prana', phases, start: wall(), paused: 0, pausedAt: null, shift: 0, readyActive: 0, readyDone: false, meta, finished: false, early: false };
  openClock('fresh');
}
function startPlank() {
  audio(); preloadSounds();
  const phases = [{ t: 'ready', s: 10, label: 'Get in position' }, { t: 'plank', s: 3600, label: 'Plank' }];
  S = { kind: 'plank', phases, start: wall(), paused: 0, pausedAt: null, shift: 0, readyActive: 0, readyDone: false,
    meta: { rounds: 0, kg: prefs.kKg, every: prefs.kEvery, best: plankBest() }, finished: false, early: false };
  openClock('fresh');
}
function openClock(mode) {
  lastIdx = -1; lastSec = -1; lastTick = performance.now(); hideUndo();
  L = locate();
  V.build(S.kind || 'box', mode);
  setPausedUI(!!S.pausedAt);
  lockApp(true); $('live').classList.add('open');
  lock().then(ok => { if (!ok && mode === 'fresh') toast('Keep your screen on. The bell cannot ring while the phone is locked.', 5500); });
  saveSession();
  clearInterval(ticker); ticker = setInterval(() => tick(), 250);
  tick(mode);
  V.running(!S.pausedAt); kick();
  setTimeout(() => $('bPause').focus({ preventScroll: true }), 60);
}

/* ---------- the tick ---------- */
function tick(mode) {
  if (!S || S.finished) return;
  const t = performance.now(), gap = t - lastTick; lastTick = t;
  const live = !mode && gap < 1500;
  const loc = locate(); L = loc;
  if (loc.done) { finish(false); return; }
  if (loc.idx !== lastIdx) {
    lastIdx = loc.idx; lastSec = -1;
    enterPhase(loc, mode || (live ? 'live' : 'catchup'));
  } else if (!mode && !live && !S.pausedAt && gap > 3000) {
    toast(`Screen was off for ${mm(Math.round(gap / 1000))}. The timer kept running.`);
  }
  const p = S.phases[loc.idx];
  const sec = upward(p) ? Math.floor(loc.into / 1000) : Math.ceil(loc.rem / 1000);
  if (sec !== lastSec) {
    const first = lastSec === -1; lastSec = sec;
    V.time(fmt(sec));
    updateMeta(loc);
    const warn = !S.pausedAt && !calm() && !upward(p) && ((p.t === 'round' && sec <= 10) || sec <= 3);
    V.warn(!S.pausedAt && !calm() && !upward(p) && p.t === 'round' && sec <= 10 ? sec : -1);
    if (warn && !first && live) V.heartbeat();
    if (!first && live && !S.pausedAt) cues(loc, sec);
  }
}
function enterPhase(loc, mode) {
  const p = S.phases[loc.idx], n = S.phases[loc.idx + 1];
  if (!S.readyDone && loc.idx > 0) { S.readyActive = Math.max(0, S.phases[0].s * 1000 - S.shift); S.readyDone = true; }
  const canAdd = p.t !== 'round' && !calm() && !plank();
  const canBack = loc.idx > 0 && S.phases[loc.idx - 1].t !== 'ready';
  const canRestart = p.t !== 'ready' && !upward(p);
  $('bAdd').hidden = !canAdd;
  $('bAdd').setAttribute('aria-label', p.t === 'rest' ? 'Add 15 seconds of rest' : 'Add 15 seconds');
  $('bBack').hidden = !canBack;
  $('bBack').setAttribute('aria-label', canBack ? `Back to ${phaseTitle(S.phases[loc.idx - 1])}` : 'Back one phase');
  $('bRestart').hidden = !canRestart;
  $('restartTxt').textContent = 'Restart';
  $('bRestart').setAttribute('aria-label', `Restart ${p.t === 'rest' ? 'rest' : p.t === 'warmup' ? 'warm-up' : calm() ? 'this practice' : 'this round'}`);
  $('skipTxt').textContent = upward(p) ? 'Finish' : n ? 'Skip' : 'Finish';
  $('bSkip').setAttribute('aria-label', upward(p) ? 'Finish plank' : n ? `Skip to ${nextName(n)}` : 'Finish session');
  $('iSkip').innerHTML = upward(p) ? '<path d="M9.5 16.6 4.9 12l-1.4 1.4 6 6 11-11-1.4-1.4z"/>' : '<path d="M5 5l9 7-9 7zM16 5h3v14h-3z"/>';

  const big = p.t === 'round' || p.t === 'plank';
  V.phase(p, n, mode, loc);
  if (mode === 'fresh') {
    if (!calm() && !plank()) playSound('lights');
    if (p.t === 'ready') announce(p, 700); else { gong(1); buzz(300); announce(p); }
  } else if (mode === 'resume') {
    announce(p, 250);
  } else if (mode === 'catchup') {
    gong(1); buzz(300); announce(p);
    toast(`Screen was off. Picking up at ${nextName(p)}.`, 3500);
  } else if (mode === 'restart') {
    /* restart: no bell */
  } else {
    if (calm()) gong(p.t === 'ready' ? 1 : 2);
    else if (p.t === 'rest' && playSound('rest')) { /* the rest sound replaces the bell */ }
    else bell(big ? 2 : 1);
    if (isFinal(p)) setTimeout(() => playSound('crowd'), 500);
    buzz(big ? [250, 120, 250] : 300);
    announce(p);
  }
  saveSession();
}
function cues(loc, sec) {
  const p = S.phases[loc.idx], n = S.phases[loc.idx + 1];
  if (calm()) {
    if (p.t === 'ready') { if (sec >= 1 && sec <= 3) countdown(sec); }
    else if (sec < p.s && sec % 60 === 0 && !PBY[p.t]?.quiet) minuteCue(p, sec);
    return;
  }
  if (plank()) {
    if (p.t === 'ready') { if (sec >= 1 && sec <= 3) countdown(sec); return; }
    const ids = [];
    if (sec % S.meta.every === 0) {
      if (!playSound('plate')) bell(1);
      buzz([120, 80, 120]); toast(`${mm(sec)} held`, 2000); ids.push(...timeClips(sec));
    }
    if (S.meta.best && !S.meta.beat && sec > S.meta.best) { S.meta.beat = true; saveSession(); toast('New personal best!', 3000); buzz([60, 60, 60, 60, 200]); ids.push('pk-best'); V.newBest(); }
    if (ids.length && voiceOn()) setTimeout(() => { if (S && !S.finished) say(...ids); }, 900);
    return;
  }
  if (sec === 10 && p.s > 15) {
    if (p.t === 'round') { clack(); buzz([60, 80, 60]); if (prefs.voice) setTimeout(() => say('ten-seconds'), 350); }
    else if (n && prefs.voice) say('ten-seconds', nameClip(n));
  }
  if (sec >= 1 && sec <= 3) countdown(sec);
}
function minuteCue(p, sec) {
  const done = (p.s - sec) / 60, left = sec / 60;
  bowl(1, 660, 2.4); buzz([120, 80, 120]);
  toast(`${done} min done, ${left} to go`, 2500);
  if (voiceOn()) setTimeout(() => { if (S && !S.finished) say(`done-${done}`, `togo-${left}`); }, 700);
}
function countdown(n) {
  if (voiceOn()) say(word(['', 'one', 'two', 'three'][n]));
  pip(); buzz(40);
}
function updateMeta(loc) {
  if (!S) return;
  if (plank()) {
    V.meta(S.meta.best ? `Best ${mm(S.meta.best)}` : 'First plank', S.pausedAt ? 'Paused' : S.meta.kg ? `+${kgText(S.meta.kg)}` : 'Bodyweight');
    return;
  }
  V.meta(`${mm(Math.ceil(loc.left / 1000))} left`, S.pausedAt ? 'Paused' : 'Ends ' + new Date(wall() + loc.left).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }));
}

/* ---------- controls ---------- */
function setPausedUI(p) {
  paused = p;
  $('iPause').innerHTML = p ? '<path d="M7 5l12 7-12 7z"/>' : '<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>';
  $('pauseTxt').textContent = p ? 'Resume' : 'Pause';
  $('bPause').setAttribute('aria-label', p ? 'Resume' : 'Pause');
  if (S && L) { V.pausedLook(p, S.phases[L.idx], S.phases[L.idx + 1]); updateMeta(L); }
}
function togglePause() {
  if (!S || S.finished) return;
  audio();
  if (S.pausedAt) {
    S.paused += wall() - S.pausedAt; S.pausedAt = null; lastTick = performance.now();
    setPausedUI(false); if (voiceOn()) say(word('go'));
  } else {
    S.pausedAt = wall(); setPausedUI(true);
    if (voiceOn()) say(word('paused'));
  }
  buzz(30); V.warn(-1); V.running(!S.pausedAt); kick();
  saveSession();
}
function skip() {
  if (!S || S.finished) return;
  const l = locate();
  if (upward(S.phases[l.idx])) { endEarly(); return; }
  hideUndo();
  (S.skipped ||= {})[l.idx] = l.into;
  S.shift += l.rem; lastTick = performance.now();
  stopVoice();
  tick('skip'); kick();
}
function restartRound() {
  if (!S || S.finished) return;
  const l = locate(), p = S.phases[l.idx];
  if (upward(p) || p.t === 'ready') return;
  const before = S.shift, lostBefore = { ...(S.lost || {}) };
  S.lost ||= {}; S.lost[l.idx] = (S.lost[l.idx] || 0) + l.into; // pranayam keeps the time already done
  S.shift -= l.into; lastTick = performance.now(); lastSec = -1;
  stopVoice(); buzz(30); pip();
  V.rewind(l);
  tick('restart'); saveSession(); kick();
  offerUndo(p.t === 'rest' ? 'Rest restarted' : calm() ? 'Practice restarted' : p.t === 'warmup' ? 'Warm-up restarted' : `Round ${p.n} restarted`, () => {
    S.shift = before; S.lost = lostBefore; lastSec = -1; lastTick = performance.now(); V.rewind(locate()); tick('restart'); saveSession(); kick(); toast('Back where you were', 1500);
  });
}
function backPhase() {
  if (!S || S.finished) return;
  const l = locate(), i = l.idx;
  if (i <= 0 || S.phases[i - 1].t === 'ready') return;
  const before = S.shift, skipped = { ...(S.skipped || {}) }, lostBefore = { ...(S.lost || {}) }, prev = S.phases[i - 1];
  S.skipped ||= {}; S.lost ||= {};
  S.lost[i - 1] = (S.lost[i - 1] || 0) + (skipped[i - 1] ?? prev.s * 1000);
  S.lost[i] = (S.lost[i] || 0) + l.into;
  delete S.skipped[i - 1]; delete S.skipped[i];
  S.shift -= l.into + prev.s * 1000; lastTick = performance.now();
  stopVoice(); V.rewind(l);
  tick('skip'); saveSession(); kick();
  offerUndo(`Back to ${nextName(prev)}`, () => { S.shift = before; S.skipped = skipped; S.lost = lostBefore; lastTick = performance.now(); stopVoice(); tick('skip'); saveSession(); kick(); });
}
function extend() {
  if (!S || S.finished) return;
  const loc = locate(), p = S.phases[loc.idx];
  if (p.t === 'round') return;
  hideUndo();
  p.s += 15; lastSec = -1;
  saveSession(); tick('extend'); kick();
  toast(p.t === 'rest' ? '15 more seconds of rest' : '15 more seconds', 1600);
  buzz(20);
}
function endEarly() { if (!S || S.finished) return; stopVoice(); finish(true); }
(function holdToEnd() {
  const b = $('bStop'); let timer = null, t1 = 0;
  const cancel = () => {
    if (!timer) return;
    clearTimeout(timer); timer = null; b.classList.remove('holding');
    if (performance.now() - t1 < 400) toast('Hold the button to end', 2000);
  };
  b.addEventListener('pointerdown', e => {
    if (!S || S.finished) return;
    e.preventDefault(); t1 = performance.now(); b.classList.add('holding'); buzz(15);
    timer = setTimeout(() => { timer = null; b.classList.remove('holding'); endEarly(); }, 1000);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, cancel));
  b.addEventListener('click', e => { if (e.detail === 0) endEarly(); });
  b.addEventListener('contextmenu', e => e.preventDefault());
})();
$('bPause').onclick = togglePause; $('bSkip').onclick = skip; $('bBack').onclick = backPhase; $('bRestart').onclick = restartRound; $('bAdd').onclick = extend;
document.addEventListener('keydown', e => {
  if (!S || S.finished || !$('live').classList.contains('open')) return;
  if (e.target.closest('input, textarea, button, [role="button"]')) return;
  if (e.key === ' ') { e.preventDefault(); togglePause(); }
  else if (e.key === 'ArrowRight') skip();
  else if (e.key === 'ArrowLeft') backPhase();
  else if (e.key === 'r' || e.key === 'R') restartRound();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && S && !S.finished) { lock(); tick(); kick(); } });
addEventListener('pagehide', () => { if (S) saveSession(); });

/* ---------- finish ---------- */
function finish(early, silent) {
  if (!S) return;
  const loc = locate();
  hideUndo();
  if (plank() && (loc.idx !== 1 || loc.into < 1000)) { stopVoice(); V.running(false); try { wake?.release(); } catch {} closeSession(false); return; } // nothing was held, so nothing to save
  if (!S.pausedAt) S.pausedAt = wall();
  if (!S.readyDone && loc.idx > 0) { S.readyActive = Math.max(0, S.phases[0].s * 1000 - S.shift); S.readyDone = true; }
  const skipped = S.skipped || {};
  const roundOk = (p, i) => p.t === 'round' && !(i in skipped) && (!early || i < loc.idx || (i === loc.idx && loc.into > 1000)); // a skipped round is not a done round
  let rounds = 0; const marks = [];
  S.phases.forEach((p, i) => { if (p.t === 'round') { const ok = roundOk(p, i); if (ok) rounds++; marks.push({ ok, fin: isFinal(p), n: p.n }); } });
  const fightMs = !early ? totalMs() - S.shift - S.readyActive : (S.readyDone ? activeMs() - S.readyActive : 0);
  const total = Math.max(0, Math.round(fightMs / 1000));
  S.finished = true; S.early = early; saveSession();
  clearInterval(ticker); setPausedUI(true); V.warn(-1); V.running(false);
  try { wake?.release(); } catch {}
  if (!silent) {
    if (!playSound('done')) gong(3);
    setTimeout(() => playSound('medal'), 650);
    buzz([300, 150, 300, 150, 300]);
    if (voiceOn()) setTimeout(() => say(plank() ? 'pk-done' : calm() ? (early ? 'practice-ended' : 'prana-complete') : early ? 'session-ended' : 'session-complete'), calm() ? 2600 : 1300);
  }
  const kind = plank() ? 'plank' : calm() ? 'prana' : 'box';
  const dates = [S.start, ...store.get(LOGKEY[kind], []).map(e => e.date)];
  const streakN = streak(dates.map(date => ({ date })));
  const info = { kind, early, silent, streakN, total: 0, marks };
  if (plank()) {
    const held = Math.floor(loc.into / 1000); // the same second the clock showed
    pending = { kind: 'plank', date: S.start, total: held, kg: S.meta.kg };
    const best = Math.max(S.meta.best || 0, held);
    Object.assign(info, { held, best, newBest: !!S.meta.best && held > S.meta.best, first: !S.meta.best && held > 0 });
  } else if (calm()) {
    const credit = (p, i) => i > loc.idx ? 0 : Math.min(p.s * 1000, (S.skipped?.[i] ?? (i === loc.idx && !loc.done ? loc.into : p.s * 1000)) + (S.lost?.[i] || 0));
    const steps = S.phases.map((p, i) => ({ k: p.t, s: Math.round(credit(p, i) / 1000) })).filter(x => x.k !== 'ready');
    const ptotal = steps.reduce((a, x) => a + x.s, 0);
    pending = { kind: 'prana', date: S.start, total: ptotal, steps };
    Object.assign(info, { steps, total: ptotal });
  } else {
    pending = { date: S.start, rounds, round: S.meta.round, rest: S.meta.rest, warmup: S.meta.warmup, total };
    Object.assign(info, { rounds, of: S.meta.rounds, round: S.meta.round, total });
  }
  info.date = S.start;
  Done.show(info);
}
function closeSession(save) {
  if (save && pending) {
    const kind = pending.kind || 'box', log = store.get(LOGKEY[kind], []);
    if (kind === 'plank') prefs.kKg = pending.kg;
    log.unshift({ ...pending, note: $('dNote').value.trim() }); store.set(LOGKEY[kind], log);
    prefs.logKind = kind; savePrefs();
  }
  Done.hide();
  $('live').classList.remove('open'); lockApp(false); V.home(pending?.kind || S?.kind || 'box', save);
  store.set('rc_session', null); S = null; L = null; pending = null;
  clearInterval(ticker);
  renderLog(); renderPlank(); kick();
}

/* ---------- reopening mid-session ---------- */
function checkSaved() {
  const s = store.get('rc_session', null);
  if (!s || !Array.isArray(s.phases) || !s.phases.length || !s.meta) return;
  if (wall() - s.start > 4 * 3600e3) { store.set('rc_session', null); return; }
  if (s.bank && !s.lost) s.lost = s.bank; // a session started in version 9
  S = s;
  if (S.finished) { S.pausedAt ||= wall(); L = locate(); openOverlayFinish(); return; }
  if (locate().done) { openOverlayFinish(); return; }
  const paint = () => {
    const l = locate();
    if (l.done) { clearInterval(rTimer); closeOv('resume'); openOverlayFinish(); return; }
    const p = S.phases[l.idx];
    $('rWhere').textContent = p.t === 'round' ? `Round ${p.n} of ${S.meta.rounds}` : phaseTitle(p);
    $('rLeft').textContent = upward(p) ? `${fmt(Math.floor(l.into / 1000))} held` : `${fmt(Math.ceil(l.rem / 1000))} left`;
  };
  $('rNote').textContent = S.pausedAt ? 'Paused. Pick up right where you stopped.' : 'Your session kept running while the app was closed.';
  paint(); clearInterval(rTimer); rTimer = setInterval(paint, 500);
  openOv('resume');
}
function openOverlayFinish() { V.build(S.kind || 'box'); $('live').classList.add('open'); lockApp(true); finish(!!S.early || !locate().done ? !!S.early : false, true); }
$('rGo').onclick = () => {
  clearInterval(rTimer); closeOv('resume');
  audio(); preloadSounds();
  if (locate().done) { openOverlayFinish(); return; }
  openClock('resume');
};
$('rEnd').onclick = () => { clearInterval(rTimer); closeOv('resume'); V.build(S.kind || 'box'); $('live').classList.add('open'); lockApp(true); finish(true, true); };

/* ---------- the bridge between the timer and the 3D world ----------
   The timer (02-session.js) decides what time it is. This file tells the scene, and the few words around it. */
const BREATH = { om: [4, 8], bhastrika: [1.5, 1.5], anulom: [4, 6], kapal: [1, 1], bhramari: [4, 8], tratak: [8, 8], ready: [4, 6], rest: [4, 6] };
function breathAt(t, sec) {
  const [i, o] = BREATH[t] || [4, 6], c = sec % (i + o), inhale = c < i, k = inhale ? c / i : (c - i) / o, slow = i >= 3;
  let b = inhale ? smooth(k) : 1 - smooth(k); if (!slow) b = .30 + b * .45;
  let side = 0; if (t === 'anulom') { const odd = Math.floor(sec / (i + o)) % 2; side = (inhale !== !!odd) ? -1 : 1; } // in left, out right, in right, out left
  return { b, inhale, p: k, slow, side };
}
const G3 = window.Stage3D;
let gl = false;
const root = document.documentElement;
const rectOf = el => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
const TABK = ['box', 'prana', 'plank', 'log'];
function look(name) { if (root.dataset.look !== name) { root.dataset.look = name; const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = getComputedStyle(root).getPropertyValue('--bg').trim(); } }
function scrim(el) { const r = rectOf(el), H = innerHeight; const b = (r.y + r.h) / H * 100; $('scrim').style.setProperty('--s0', Math.max(0, b - 9) + '%'); $('scrim').style.setProperty('--s1', Math.min(100, b + 5) + '%'); $('scrim').style.setProperty('--sh', Math.max(90, r.y + (S && V.kind === 'prana' ? 70 : 0)) + 'px'); }
function cut(fn) { if (!gl) { fn(); return; } $('gl').style.transition = ''; $('gl').style.opacity = ''; $('gl').classList.add('cut'); setTimeout(() => { fn(); requestAnimationFrame(() => requestAnimationFrame(() => $('gl').classList.remove('cut'))); }, reduced ? 0 : 280); }

const V = {
  kind: 'box', last: '',
  build(kind, mode) {
    this.kind = kind; this.last = ''; root.classList.add('busy'); $('live').dataset.kind = kind; $('bestTag').hidden = true; $('say').textContent = '';
    if (gl) { G3.mode = 'live'; G3.s.ring.preview = false; if (kind === 'box' && mode === 'fresh' && !reduced) G3.ring.lightsUp(); }
    if (kind === 'plank' && gl) Object.assign(G3.s.plank, { setup: false, idle: false, held: 0, every: S.meta.every, best: S.meta.best || 0, kg: S.meta.kg || 0, beat: !!S.meta.beat });
    this.rebuildPips(); this.fit();
  },
  fit() {
    if (!gl || !S) return; const hole = $('stage');
    if (S.finished) return;
    const far = farMQ.matches; scrim(hole); G3.frame(this.kind === 'box' ? (far ? 'boxFar' : 'boxLive') : this.kind === 'prana' ? 'pranaLive' : 'plankLive', rectOf(hole), { pos: TABK.indexOf(this.kind), rate: 2.6 });
  },
  home(kind, saved) { // back to the set-up screens
    root.classList.remove('busy'); if (!gl) { setTimeout(() => Pager.jump(saved ? 3 : TABK.indexOf(kind))); return; }
    cut(() => { G3.mode = 'setup'; root.classList.remove('fin'); Object.assign(G3.s.plank, { setup: true, idle: true, held: 0, beat: false }); G3.plank.dn = -1; Pager.jump(saved ? 3 : TABK.indexOf(kind)); if (saved) G3.medal.strike(); });
  },
  rebuildPips() { const n = S?.meta?.rounds || 0, el = $('pips'); el.hidden = this.kind === 'plank' || !n; el.classList.toggle('many', n > 10); if (el.childElementCount !== n) el.innerHTML = '<i></i>'.repeat(n); },
  pips(idx) { const p = S.phases[idx], cur = isMain(p) ? p.n : 0, done = S.phases.slice(0, idx).filter(isMain).length; [...$('pips').children].forEach((c, i) => { c.classList.toggle('done', i < done); c.classList.toggle('now', i + 1 === cur); }); },
  time(s) { if (s === this.last) return; this.last = s; $('time').textContent = s; if (gl && this.kind === 'box') G3.ring.digits(s.replace(':', ''), reduced); kick(); },
  warn(sec) { this.w = sec; },
  heartbeat() { if (gl && !reduced && this.kind === 'box') { G3.ring.warn(); kick(); } },
  meta(l, r) { $('mL').textContent = l; $('mR').textContent = r; },
  running(on) { if (gl) { G3.s.ring.run = on; G3.s.plank.run = on; } kick(); },
  pausedLook(p, ph, nx) { if (ph) $('sub').textContent = p ? 'Paused' : subText(ph, nx); },
  rewind() { kick(); },
  phase(p, n, mode, loc) {
    const k = this.kind, pk = phaseKey(p);
    $('phase').textContent = k === 'plank' && p.t === 'plank' ? 'Plank' : phaseTitle(p); $('sub').textContent = S.pausedAt ? 'Paused' : subText(p, n);
    $('next').textContent = k === 'plank' ? (p.t === 'ready' ? '' : `A plate lands every ${every(S.meta.every)}`) : n ? `Next: ${nextName(n)}, ${mm(n.s)}` : '';
    if (!reduced && mode !== 'fresh') $('phase').animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 500, easing: 'cubic-bezier(.2,.8,.2,1)' });
    look(k === 'box' ? pk : k === 'plank' ? 'plank' : p.t === 'tratak' ? 'tratak' : 'prana');
    if (k !== 'plank') this.pips(loc.idx);
    if (gl) {
      if (k === 'box') { G3.ring.setPhase(pk); if (mode !== 'fresh' && mode !== 'restart' && mode !== 'extend' && !reduced) G3.ring.strike(); }
      else if (k === 'prana') G3.lotus.set(p.t);
    }
    requestAnimationFrame(() => this.fit()); kick();
  },
  newBest() { if (gl) G3.s.plank.beat = true; kick(); },
  say(t) { const e = $('say'); if (e.textContent !== t) e.textContent = t; },
  render() {
    if (!S || !L || S.finished) return;
    const loc = (L = locate()), p = S.phases[loc.idx], paused = !!S.pausedAt, frac = clamp(loc.into / (p.s * 1000), 0, 1);
    if (this.kind === 'box') {
      const br = p.t === 'rest' && prefs.breath && !paused ? breathAt('rest', loc.into / 1000) : null; this.say(br ? (br.inhale ? 'Breathe in' : 'Breathe out') : '');
      if (gl) Object.assign(G3.s.ring, { el: p.t === 'ready' ? 0 : frac, wedge: p.t !== 'ready', breath: br && !reduced ? br.b : 0 });
    } else if (this.kind === 'prana') {
      const a = breathAt(p.t, loc.into / 1000);
      this.say(paused || p.t === 'tratak' || !a.slow ? '' : `Breathe ${a.inhale ? 'in' : 'out'}${a.side ? (a.side < 0 ? ', left' : ', right') : ''}`);
      if (gl && !paused) Object.assign(G3.s.lotus, { b: a.b, inhale: a.inhale, p: a.p, side: a.side, frac: p.t === 'ready' ? 0 : frac, fast: !a.slow, air: a.slow && p.t !== 'tratak' && !reduced }); else if (gl) G3.s.lotus.air = false;
    } else {
      const held = p.t === 'plank' ? loc.into / 1000 : 0;
      if (gl) {
        Object.assign(G3.s.plank, { held: p.t === 'plank' ? held : 0, idle: p.t !== 'plank', beat: !!S.meta.beat });
        const show = S.meta.best > 0 && !S.meta.beat && p.t === 'plank', tag = $('bestTag');
        if (show) { const [x, y] = G3.project(.55 + 1.05, G3.plank.pbY || 1.5, .75), r = this.rect ||= rectOf($('stage')); tag.hidden = y < rectOf($('stage')).y + 4; tag.textContent = `Best ${mm(S.meta.best)}`; tag.style.transform = `translate(${Math.min(x, innerWidth - 98)}px,${y - 14}px)`; } else tag.hidden = true;
      }
    }
  }
};
/* what the scenes do while nobody is training */
function idle(now) {
  if (S || !gl) return; const t = now / 1000, a = breathAt('ready', t);
  Object.assign(G3.s.lotus, { b: reduced ? .8 : a.b * .75 + .2, inhale: a.inhale, p: a.p, side: 0, frac: .2, fast: false, air: !reduced });
  Object.assign(G3.s.ring, { el: reduced ? .16 : (t / 60) % 1, wedge: true, run: false, breath: 0, preview: true });
  if (Pager.pos > 2 && $('medalHole')) { const r = rectOf($('medalHole')); if (G3.rect && Pager.pos > 2.98) { G3.off[1] += r.y - G3.rect.y; G3.rect = r; } $('gl').style.opacity = clamp(1.25 - $('p-log').scrollTop / 170, 0, 1); }
}
let raf = 0;
function kick() { if (gl) G3.kick(.4); else if (!raf) raf = requestAnimationFrame(function f() { raf = 0; if (S && !S.finished) { tick(); V.render(); if (!S.pausedAt && !document.hidden) raf = requestAnimationFrame(f); } }); }
try {
  if (!G3) throw 0;
  G3.init($('gl'), { calm: () => reduced, frame: now => { if (S && !S.finished && $('live').classList.contains('open')) { tick(); V.render(); } else idle(now); } });
  gl = true;
} catch (e) { root.classList.add('nogl'); $('gl').hidden = true; console.warn('3D is off:', e); }
addEventListener('resize', () => setTimeout(() => { if (S && !S.finished) V.fit(); else if (S) Done.fit(); else Pager.fit(true); }, 60));

/* tap the scene to pause, drag it to look around */
(function touchScene() {
  let st = null; const el = $('stage');
  el.addEventListener('pointerdown', e => { st = { x: e.clientX, y: e.clientY, m: false }; try { el.setPointerCapture(e.pointerId); } catch {} });
  el.addEventListener('pointermove', e => { if (!st) return; const dx = e.clientX - st.x, dy = e.clientY - st.y; if (!st.m && Math.hypot(dx, dy) < 8) return; st.m = true; st.x = e.clientX; st.y = e.clientY; if (gl && !reduced) G3.look(dx, dy); });
  const up = () => { if (st?.m) { el._drag = true; setTimeout(() => el._drag = false, 50); } st = null; if (gl) G3.look(0, 0, true); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('click', () => { if (!el._drag) togglePause(); });
  for (const id of ['medalHole', 'doneHole']) { const h = $(id); let q = null; h.addEventListener('pointerdown', e => { q = e.clientX; try { h.setPointerCapture(e.pointerId); } catch {} }); h.addEventListener('pointermove', e => { if (q === null) return; if (gl) G3.look(e.clientX - q, 0); q = e.clientX; }); const u = () => { q = null; if (gl) G3.look(0, 0, true); }; h.addEventListener('pointerup', u); h.addEventListener('pointercancel', u); }
})();

/* ---------- overlays ---------- */
function lockApp(on) { $('app').inert = on; }
let ovReturn = null;
function openOv(id) { const el = $(id); ovReturn = document.activeElement; el.classList.add('open'); el.scrollTop = 0; el.querySelector('.sheet') && (el.querySelector('.sheet').scrollTop = 0); setTimeout(() => (el.querySelector('input') || el.querySelector('.go'))?.focus({ preventScroll: true }), 60); }
function closeOv(id) { $(id).classList.remove('open'); try { ovReturn?.focus({ preventScroll: true }); } catch {} }
/* ---------- the medal ---------- */
const DLOOK = { box: ['round', '#3C0808'], prana: ['prana', '#1C1E48'], plank: ['plank', '#0E4A3F'] };
const dayText = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase();
const Done = {
  info: null,
  rows() {
    const i = this.info, r = i.kind === 'box' ? [['Rounds', `${i.rounds} of ${i.of}`], ['Time', mm(i.total)]] : i.kind === 'prana' ? [['Practices', `${i.steps.filter(x => x.s).length} of ${i.steps.length}`], ['Time', mm(i.total)]] : [['Held', mm(i.held)], ['Best', mm(i.best)]];
    r.push(['Day streak', i.streakN]);
    $('dRows').innerHTML = r.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  },
  fit() { if (gl) G3.frame('done', rectOf($('doneHole')), { pos: 3, now: true }); },
  show(i) {
    this.info = i; const none = i.kind === 'box' ? !i.rounds : i.kind === 'plank' ? !i.held : !i.total;
    $('dTitle').textContent = i.newBest ? 'New personal best' : i.early && i.kind !== 'plank' ? 'Ended early' : i.kind === 'box' ? (i.of === 1 ? 'Round done' : 'All rounds done') : i.kind === 'prana' ? 'Practice done' : 'Good hold';
    const d = new Date(i.date); $('dDate').textContent = d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) + ', ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    $('dKgRow').hidden = i.kind !== 'plank'; if (i.kind === 'plank') paintDoneKg();
    $('dNote').placeholder = i.kind === 'box' ? 'How did it feel? Footwork sharp, gassed in round 3' : i.kind === 'prana' ? 'How did it feel? Calm, left nostril a bit blocked' : 'How did it feel? Core shaking at 1:30'; $('dNote').value = S?.note || '';
    this.rows(); const [lk, bg] = DLOOK[i.kind];
    if (gl) {
      G3.medal.face({ top: { box: 'BOXING', prana: 'PRANAYAM', plank: 'PLANK' }[i.kind], bottom: dayText(i.date), big: i.kind === 'box' ? String(i.rounds) : i.kind === 'plank' ? mm(i.held) : String(Math.max(none ? 0 : 1, Math.round(i.total / 60))), sub: i.kind === 'box' ? (i.rounds === 1 ? 'ROUND' : 'ROUNDS') : i.kind === 'plank' ? 'HELD' : (i.total < 90 ? 'MINUTE' : 'MINUTES') });
      cut(() => { look(lk); root.classList.add('fin'); G3.mode = 'done'; $('gl').style.opacity = ''; G3.medal.bg.to(G3.hex(bg), true); this.fit(); if (!reduced) G3.medal.strike(); });
    } else { look(lk); root.classList.add('fin'); }
    root.classList.add('busy'); $('done').classList.add('open'); $('done').scrollTop = 0; setTimeout(() => $('dSave').focus({ preventScroll: true }), 400);
    if (!i.silent && !i.early && !reduced && window.confetti) setTimeout(() => confetti({ particleCount: 46, spread: 90, startVelocity: 30, gravity: .8, ticks: 220, scalar: .9, origin: { y: .3 }, zIndex: 3, disableForReducedMotion: true, colors: ['#FFC23A', '#FFF3E0', { box: '#E8261A', prana: '#E4577F', plank: '#2BA88C' }[i.kind]] }), 950);
  },
  hide() { $('done').classList.remove('open'); if (!gl) root.classList.remove('fin'); }
};
$('dNote').addEventListener('input', () => { if (S?.finished) { S.note = $('dNote').value; saveSession(); } });
$('dSave').onclick = () => closeSession(true); $('dSkip').onclick = () => closeSession(false);

/* ---------- boxing set-up: pick a number, slide the tape, the ring shows it ---------- */
const range = (a, b, st) => { const o = []; for (let v = a; v <= b; v += st) o.push(v); return o; };
const NUMS = {
  rounds: { vals: range(1, 30, 1), big: 5, label: 'Rounds', f: String },
  round: { vals: range(30, 600, 15), big: 4, label: 'Round length', f: mm },
  rest: { vals: range(0, 300, 15), big: 4, label: 'Rest', f: v => v ? mm(v) : 'None' },
  warmup: { vals: range(0, 1200, 30), big: 4, label: 'Warm-up', f: v => v ? mm(v) : 'None' }
};
let activeNum = 'round', tapeLock = 0;
const nearest = (k, v) => NUMS[k].vals.reduce((b, x, i, a) => Math.abs(x - v) < Math.abs(a[b] - v) ? i : b, 0);
function preview(now) { // the mat shows the number being set, in the light of its phase
  if (S) return; const v = cfg[activeNum]; if (Pager.i === 0) look(activeNum === 'rest' ? 'rest' : activeNum === 'warmup' ? 'warmup' : 'round');
  if (!gl) return; G3.ring.setPhase(activeNum === 'rest' ? 'rest' : activeNum === 'warmup' ? 'warmup' : 'round', now);
  G3.ring.digits(activeNum === 'rounds' ? String(v).padStart(2, '0') + '  ' : fmt(v).replace(':', ''), now || reduced); kick();
}
function drawTape() {
  const n = NUMS[activeNum], t = $('tape'); $('ticks').innerHTML = n.vals.map((v, i) => { const m = activeNum === 'rounds' ? v === 1 || v % 5 === 0 : (activeNum === 'round' ? v % 60 === 0 : activeNum === 'rest' ? v % 60 === 0 : v % 120 === 0); return `<i class="${m ? 'm' : ''}">${m ? `<span>${activeNum === 'rounds' ? v : v / 60 + (v ? ' min' : '')}</span>` : ''}</i>`; }).join('');
  const pad = t.clientWidth / 2 - 9; $('ticks').style.padding = `0 ${pad}px`; toTape(false); t.setAttribute('aria-label', n.label); t.setAttribute('aria-valuemin', n.vals[0]); t.setAttribute('aria-valuemax', n.vals.at(-1));
}
function toTape(sm) { tapeLock = performance.now() + (sm ? 380 : 90); $('tape').scrollTo({ left: nearest(activeNum, cfg[activeNum]) * 18, behavior: sm && !reduced ? 'smooth' : 'instant' }); }
$('tape').addEventListener('scroll', () => { if (performance.now() < tapeLock) return; const n = NUMS[activeNum], i = clamp(Math.round($('tape').scrollLeft / 18), 0, n.vals.length - 1); if (n.vals[i] !== cfg[activeNum]) { cfg[activeNum] = n.vals[i]; buzz(4); refresh(); } }, { passive: true });
$('tape').addEventListener('pointerdown', () => { tapeLock = 0; });
function nudge(d) { const n = NUMS[activeNum], i = clamp(nearest(activeNum, cfg[activeNum]) + d, 0, n.vals.length - 1); cfg[activeNum] = n.vals[i]; buzz(4); refresh(); toTape(true); }
$('less').onclick = () => nudge(-1); $('more').onclick = () => nudge(1);
$('tape').addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); nudge(d); } });
$$('.cell').forEach(b => b.onclick = () => { activeNum = b.dataset.n; buzz(6); drawTape(); refresh(); });
function refresh(now) {
  $$('.cell').forEach(b => { const k = b.dataset.n, t = NUMS[k].f(cfg[k]), v = b.lastElementChild; if (v.textContent !== t) v.textContent = t; b.setAttribute('aria-pressed', String(k === activeNum)); });
  const n = NUMS[activeNum]; $('less').disabled = cfg[activeNum] <= n.vals[0]; $('more').disabled = cfg[activeNum] >= n.vals.at(-1); $('tape').setAttribute('aria-valuenow', cfg[activeNum]); $('tape').setAttribute('aria-valuetext', n.f(cfg[activeNum]));
  $('total').textContent = `${Math.round((cfg.warmup + cfg.rounds * cfg.round + (cfg.rounds - 1) * cfg.rest) / 60)} min`;
  markPreset(); store.set('rc_cfg', cfg); preview(now);
}
function renderPresets() {
  const box = $('presets'); box.replaceChildren();
  [...BUILTIN, ...custom].forEach((x, i) => {
    const [, r, rl] = x.p, w = document.createElement('div'); w.className = 'chipw'; w.setAttribute('role', 'listitem');
    const b = document.createElement('button'); b.className = 'chip'; b.dataset.p = x.p.join(','); b.innerHTML = `<b>${r}<i>×</i>${mm(rl)}</b><span></span>`; b.lastElementChild.textContent = x.name;
    b.setAttribute('aria-label', `${x.name}: ${r} rounds of ${mm(rl)}, rest ${mm(x.p[3])}, warm-up ${mm(x.p[0])}`);
    b.onclick = () => { [cfg.warmup, cfg.rounds, cfg.round, cfg.rest] = x.p; buzz(6); refresh(); toTape(true); }; w.append(b);
    if (i >= BUILTIN.length) { const d = document.createElement('button'); d.className = 'del'; d.textContent = '×'; d.setAttribute('aria-label', `Delete ${x.name}`); d.onclick = () => { const was = custom.slice(); custom.splice(i - BUILTIN.length, 1); store.set('rc_presets', custom); renderPresets(); snack('Set-up deleted', () => { custom = was; store.set('rc_presets', custom); renderPresets(); }); }; w.append(d); }
    box.append(w);
  });
  const add = document.createElement('button'); add.className = 'chip'; add.id = 'addPreset'; add.textContent = 'Save this set-up'; add.onclick = () => { $('presetName').value = ''; openOv('save'); }; box.prepend(add); markPreset();
}
function markPreset() { const key = cfgKey(); let hit = false; $$('.chip[data-p]').forEach(c => { const on = c.dataset.p === key; hit ||= on; c.classList.toggle('on', on); }); if ($('addPreset')) $('addPreset').hidden = hit; }
$('saveCancel').onclick = () => closeOv('save');
$('saveForm').addEventListener('submit', e => { e.preventDefault(); const p = [cfg.warmup, cfg.rounds, cfg.round, cfg.rest]; custom.push({ name: $('presetName').value.trim() || 'My set-up', p }); store.set('rc_presets', custom); closeOv('save'); renderPresets(); $('presets').scrollTo({ left: 1e4 }); });

/* ---------- prefs wiring ---------- */
const PREFX = {
  voice: () => { if (prefs.voice) { audio(); say('voice-coach-on'); } }, kVoice: () => { if (prefs.kVoice) { audio(); say('voice-coach-on'); } },
  pVoice: () => { if (prefs.pVoice) { audio(); say('voice-guide-on'); } }, vibe: () => buzz(40), breath: () => buzz(15),
  mix: () => { if (ac) { ac.close().catch(() => {}); ac = null; sndBuf.forEach((v, k) => { if (v === 'loading') sndBuf.delete(k); }); } bell(1); preloadSounds(); }
};
$$('[data-pref]').forEach(b => b.onclick = () => { const k = b.dataset.pref; prefs[k] = !prefs[k]; renderPrefs(); PREFX[k]?.(); });
const logView = { v: store.get('rc_logview', 'all') };
const SEGS = {
  lead: { get: () => prefs.lead, set: v => { prefs.lead = +v; } },
  bellSound: { get: () => prefs.bellSound, set: v => { prefs.bellSound = v; audio(); preloadSounds(); setTimeout(() => bell(1), 150); } },
  kEvery: { get: () => prefs.kEvery, set: v => { prefs.kEvery = +v; } },
  logView: { get: () => logView.v, set: v => { logView.v = v; store.set('rc_logview', v); selDay = null; renderLog(); } }
};
$$('[data-seg]').forEach(g => $$('button', g).forEach(b => b.onclick = () => { SEGS[g.dataset.seg].set(b.dataset.v); renderPrefs(); }));
function renderPrefs() {
  $$('[data-pref]').forEach(b => b.setAttribute('aria-checked', String(!!prefs[b.dataset.pref])));
  $$('[data-seg]').forEach(g => { const cur = String(SEGS[g.dataset.seg].get()); $$('button', g).forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === cur))); });
  savePrefs(); if (typeof renderPlank === 'function') renderPlank();
}
if (!('vibrate' in navigator)) $('vibeRow').hidden = true;

/* ---------- pranayam ---------- */
const PRANA = [
  { k: 'om', name: 'Om chanting', short: 'Om', tip: 'Long, steady Om on every breath out' },
  { k: 'bhastrika', name: 'Bhastrika', short: 'Bhastrika', tip: 'Deep, forceful breaths in and out' },
  { k: 'anulom', name: 'Anulom Vilom', short: 'Anulom Vilom', tip: 'Alternate nostrils, slow and even' },
  { k: 'kapal', name: 'Kapalbhati', short: 'Kapalbhati', tip: 'Sharp breaths out, belly snaps in' },
  { k: 'bhramari', name: 'Bhramari', short: 'Bhramari', tip: 'Ears closed, hum like a bee' },
  { k: 'tratak', name: 'Tratak', short: 'Tratak', tip: 'Candle gaze, few blinks. No bells till the end.', opt: true, quiet: true }
];
const PBY = Object.fromEntries(PRANA.map(x => [x.k, x]));
const PDEF = [['om', 1], ['bhastrika', 1], ['anulom', 4], ['kapal', 4], ['bhramari', 1], ['tratak', 10]].map(([k, m]) => ({ k, m }));
let pplan = store.get('rc_prana', PDEF);
if (Array.isArray(pplan) && pplan.length <= PRANA.length && pplan.every(Number.isFinite)) pplan = pplan.map((m, i) => ({ k: PRANA[i].k, m }));
if (!Array.isArray(pplan) || !pplan.every(x => PBY[x?.k])) pplan = [];
PDEF.forEach(d => { if (!pplan.some(x => x.k === d.k)) pplan.push({ ...d }); });
const onMin = x => x.off ? 0 : x.m;
const GRIP = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>';
function initPrana() {
  $('pSteps').innerHTML = PRANA.map(x => `<div class="step" data-k="${x.k}"><button class="grip" aria-label="Move ${x.name}. Drag, or use the up and down arrow keys">${GRIP}</button><button class="nm">${x.name}</button><div class="stepper"><button data-d="-1" aria-label="Shorter ${x.name}">&minus;</button><output></output><button data-d="1" aria-label="Longer ${x.name}">+</button></div></div>`).join('');
  $$('.step').forEach(row => {
    const k = row.dataset.k; row.querySelector('.nm').onclick = () => { if (gl) { G3.lotus.set(k); kick(); } look(k === 'tratak' ? 'tratak' : 'prana'); };
    $$('.stepper button', row).forEach(b => b.onclick = () => { const st = pplan.find(x => x.k === k), d = +b.dataset.d; if (st.off) { if (d > 0) { st.off = false; st.m ||= 1; } } else if (st.m + d < 1) st.off = true; else st.m = clamp(st.m + d, 1, 15); refreshPrana(); buzz(10); });
    dragRow(row);
  });
  refreshPrana();
}
function moveStep(from, to) { if (to < 0 || to >= pplan.length || from === to) return; pplan.splice(to, 0, pplan.splice(from, 1)[0]); refreshPrana(); buzz(15); }
function dragRow(row) {
  const grip = row.querySelector('.grip'); let y0, from, to, rows, mids, h;
  grip.addEventListener('pointerdown', e => {
    e.preventDefault(); grip.setPointerCapture(e.pointerId);
    rows = [...$('pSteps').children]; from = to = rows.indexOf(row); y0 = e.clientY;
    h = row.getBoundingClientRect().height;
    mids = rows.map(r => { const b = r.getBoundingClientRect(); return b.top + b.height / 2; });
    row.classList.add('dragging'); $('pSteps').classList.add('sorting');
  });
  grip.addEventListener('pointermove', e => {
    if (!row.classList.contains('dragging')) return;
    const dy = e.clientY - y0, mid = mids[from] + dy;
    row.style.transform = `translateY(${dy}px)`;
    const next = mids.filter((m, i) => i !== from && m < mid).length;
    if (next !== to) { to = next; buzz(8); }
    rows.forEach((r, i) => { if (r === row) return; const shift = from < to && i > from && i <= to ? -h : from > to && i >= to && i < from ? h : 0; r.style.transform = shift ? `translateY(${shift}px)` : ''; });
  });
  const drop = () => {
    if (!row.classList.contains('dragging')) return;
    const before = row.getBoundingClientRect().top;
    rows.forEach(r => { r.style.transition = 'none'; r.style.transform = ''; });
    row.classList.remove('dragging'); $('pSteps').classList.remove('sorting');
    if (to !== from) moveStep(from, to);
    const after = row.getBoundingClientRect().top;
    rows.forEach(r => { void r.offsetWidth; r.style.transition = ''; });
    if (!reduced && before !== after) row.animate([{ transform: `translateY(${before - after}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' });
  };
  grip.addEventListener('pointerup', drop); grip.addEventListener('pointercancel', drop);
  grip.addEventListener('keydown', e => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault(); const i = pplan.findIndex(x => x.k === row.dataset.k);
    moveStep(i, i + (e.key === 'ArrowDown' ? 1 : -1)); grip.focus();
  });
}
function refreshPrana() {
  pplan.forEach(x => {
    const row = $('pSteps').querySelector(`[data-k="${x.k}"]`), [less, more] = row.querySelectorAll('.stepper button'); $('pSteps').append(row);
    if (!x.m) { x.off = true; x.m = 1; }
    row.querySelector('output').textContent = x.off ? 'Off' : `${x.m} min`; row.classList.toggle('off', !!x.off); less.disabled = !!x.off; more.disabled = !x.off && x.m >= 15;
  });
  const total = pplan.reduce((a, x) => a + onMin(x), 0); $('pTxt').textContent = total ? `${total} min` : 'Add a practice'; $('pStartBtn').disabled = !total; store.set('rc_prana', pplan);
}

/* ---------- plank ---------- */
const KG_STEP = 2.5, KG_MAX = 60;
const plankBest = () => store.get(LOGKEY.plank, []).reduce((a, e) => Math.max(a, e.total), 0);
function kgStepper(minus, plus, out, get, set) {
  const paint = () => { const kg = get(); out.textContent = kg ? kgText(kg) : 'None'; minus.disabled = !kg; plus.disabled = kg >= KG_MAX; };
  [minus, plus].forEach(b => b.onclick = () => { set(clamp(get() + +b.dataset.d * KG_STEP, 0, KG_MAX)); paint(); buzz(10); });
  paint(); return paint;
}
const paintKg = kgStepper($('kMinus'), $('kPlus'), $('kKg'), () => prefs.kKg, kg => { prefs.kKg = kg; savePrefs(); plankScene(); });
const paintDoneKg = kgStepper($('dKMinus'), $('dKPlus'), $('dKg'), () => pending?.kg || 0, kg => { if (pending) { pending.kg = kg; if (S?.finished) { S.meta.kg = kg; saveSession(); } } });
function plankScene() { if (gl && !S) { Object.assign(G3.s.plank, { setup: true, idle: true, held: 0, kg: prefs.kKg, every: prefs.kEvery, best: plankBest(), run: false }); kick(); } }
function renderPlank() {
  const last = store.get(LOGKEY.plank, [])[0], best = plankBest(); $('kBest').textContent = best ? mm(best) : '0:00';
  $('kLast').textContent = last ? `Last time ${mm(last.total)}${last.kg ? `, ${kgText(last.kg)}` : ''}` : 'Your first hold sets it';
  paintKg(); plankScene();
}

/* ---------- log: the calendar print ---------- */
let snackT, snackFn, selDay = null, clearArmed = false, clearT, shown = 40;
const mon = new Date(); let mView = { y: mon.getFullYear(), m: mon.getMonth() };
const dayKey = d => { d = new Date(d); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
function snack(msg, undo) {
  $('snackMsg').textContent = msg; snackFn = undo; $('snack').classList.add('show');
  clearTimeout(snackT); snackT = setTimeout(() => { $('snack').classList.remove('show'); snackFn = null; }, 6000);
}
$('snackUndo').onclick = () => { if (snackFn) snackFn(); snackFn = null; clearTimeout(snackT); $('snack').classList.remove('show'); };
function streak(log) {
  const days = new Set(log.map(e => new Date(e.date).toDateString()));
  const d = new Date(); let n = 0;
  if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1);
  while (days.has(d.toDateString())) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function bestStreak(dates) {
  const s = [...new Set(dates.map(d => { const x = new Date(d); x.setHours(12, 0, 0, 0); return Math.round(x.getTime() / 864e5); }))].sort((a, b) => a - b);
  let best = 0, run = 0, prev = null; s.forEach(v => { run = prev !== null && v === prev + 1 ? run + 1 : 1; prev = v; best = Math.max(best, run); }); return best;
}
function allEntries(view) {
  const out = [];
  Object.keys(LOGKEY).forEach(k => { if (view === 'all' || view === k) store.get(LOGKEY[k], []).forEach(e => out.push({ k, e })); });
  return out.sort((a, b) => b.e.date - a.e.date);
}
function disarmClear() { clearArmed = false; clearTimeout(clearT); $('clearLog').classList.remove('armed'); $('clearLog').textContent = logView.v === 'all' ? '' : `Clear ${KINDS[logView.v].toLowerCase()} log`; }
function deleteEntry(k, e) {
  const key = LOGKEY[k], log = store.get(key, []), before = log.slice();
  const i = log.findIndex(x => x.date === e.date && x.total === e.total); if (i < 0) return;
  log.splice(i, 1); store.set(key, log);
  renderLog(true); renderPlank();
  snack('Session deleted', () => { store.set(key, before); renderLog(true); renderPlank(); });
}
const TOK = { box: 'assets/tok_box.webp', prana: 'assets/tok_prana.webp', plank: 'assets/tok_plank.webp' };
function renderLog() {
  const view = logView.v, items = allEntries(view), dates = items.map(x => x.e.date), first = new Date(mView.y, mView.m, 1), lead = (first.getDay() + 6) % 7, dim = new Date(mView.y, mView.m + 1, 0).getDate();
  $('mName').textContent = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const byDay = {}; items.forEach(x => (byDay[dayKey(x.e.date)] ||= new Set()).add(x.k)); const today = dayKey(Date.now());
  let h = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<div class="wd">${d}</div>`).join('') + '<div></div>'.repeat(lead);
  for (let d = 1; d <= dim; d++) { const key = `${mView.y}-${mView.m}-${d}`, ks = byDay[key] ? ['box', 'prana', 'plank'].filter(k => byDay[key].has(k)) : []; h += `<button class="day${key === today ? ' today' : ''}${selDay === key ? ' sel' : ''}${ks.length ? ` has n${ks.length}` : ''}" data-d="${key}" aria-pressed="${selDay === key}" aria-label="${d} ${$('mName').textContent}${ks.length ? ', ' + ks.map(k => KINDS[k]).join(' and ') : ''}">${d}${ks.map(k => `<img src="${TOK[k]}" alt="" width="96" height="96">`).join('')}</button>`; }
  $('cal').innerHTML = h; $$('.day[data-d]').forEach(b => b.onclick = () => { selDay = selDay === b.dataset.d ? null : b.dataset.d; shown = 40; renderLog(); });
  const st = streak(items.map(x => x.e)); $('fS').textContent = items.length; $('fM').textContent = Math.round(items.reduce((a, x) => a + (x.e.total || 0), 0) / 60); $('fB').textContent = bestStreak(dates);
  if (gl && !S) logMedal(st);
  const list = selDay ? items.filter(x => dayKey(x.e.date) === selDay) : items, box = $('entries'); disarmClear(); $('clearLog').hidden = view === 'all' || !items.length; $('moreBtn').hidden = list.length <= shown;
  if (!list.length) { box.innerHTML = `<p class="empty">${selDay ? 'Nothing on this day.' : 'Nothing here yet. Finish a session and save it.'}</p>`; return; }
  const frag = document.createDocumentFragment(), best = plankBest();
  list.slice(0, shown).forEach(({ k, e }) => {
    const d = new Date(e.date), when = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }), did = k === 'prana' ? e.steps.filter(x => x.s).length : 0;
    const el = document.createElement('div'); el.className = 'entry';
    el.innerHTML = `<img src="${TOK[k]}" alt="${KINDS[k]}" width="96" height="96"><b>${k === 'prana' ? (did === e.steps.length ? 'Full practice' : `${did} of ${e.steps.length} practices`) : k === 'plank' ? `${mm(e.total)} hold${e.total === best ? ', best' : ''}` : `${e.rounds} × ${mm(e.round)}`}</b><span class="tot">${k === 'plank' ? (e.kg ? kgText(e.kg) : '') : mm(e.total)}</span><small>${when}</small>`;
    const del = document.createElement('button'); del.className = 'del'; del.textContent = '×'; del.setAttribute('aria-label', `Delete session from ${when}`); del.onclick = () => deleteEntry(k, e); el.append(del);
    if (e.note) { const n = document.createElement('div'); n.className = 'note'; n.textContent = e.note; el.append(n); } frag.append(el);
  });
  box.replaceChildren(frag);
}
function logMedal(st) { G3.medal.face({ top: 'RING CLOCK', bottom: { all: 'STREAK', box: 'BOXING', prana: 'PRANAYAM', plank: 'PLANK' }[logView.v], big: String(st), sub: st === 1 ? 'DAY' : 'DAYS' }); kick(); }
$('moreBtn').onclick = () => { shown += 40; renderLog(true); };
$('clearLog').onclick = () => {
  const k = logView.v, key = LOGKEY[k], log = store.get(key, []);
  if (!clearArmed) { clearArmed = true; $('clearLog').classList.add('armed'); $('clearLog').textContent = `Tap again to delete all ${log.length}`; clearT = setTimeout(disarmClear, 3500); return; }
  store.set(key, []); renderLog(); renderPlank();
  snack('Log cleared', () => { store.set(key, log); renderLog(true); renderPlank(); });
};
$('mPrev').onclick = () => { selDay = null; shown = 40; mView = { y: mView.m ? mView.y : mView.y - 1, m: (mView.m + 11) % 12 }; renderLog(true); };
$('mNext').onclick = () => { selDay = null; shown = 40; mView = { y: mView.m < 11 ? mView.y : mView.y + 1, m: (mView.m + 1) % 12 }; renderLog(true); };

/* ---------- four places in one world: swiping the page moves the camera ---------- */
const HOLES = $$('.page .hole'), POSES = ['box', 'prana', 'plank', 'log'];
const Pager = {
  i: 0, pos: 0,
  jump(i) { $('gl').style.opacity = ''; const p = $('pager'); p.scrollTo({ left: i * p.clientWidth, behavior: 'instant' }); this.settle(i); this.fit(true); },
  go(i) { const p = $('pager'); if (reduced) { this.jump(i); return; } p.scrollTo({ left: i * p.clientWidth, behavior: 'smooth' }); },
  settle(i) {
    this.pos = i; const ch = this.i !== i; this.i = i; $$('#tabs button').forEach((b, k) => b.setAttribute('aria-current', String(k === i))); $('under').style.transform = `translateX(${i * 100}%)`;
    if (i === 0) preview(); else look(['', 'prana', 'plank', 'log'][i]); if (gl && i === 1) G3.lotus.set('om'); if (gl && i === 3) { G3.medal.bg.to(G3.hex('#E3D3B4'), true); if (ch) renderLog(); }
  },
  rect(i) { const r = rectOf(HOLES[i]); r.x = 0; return r; },
  fit(now) { if (!gl || S) return; const r = this.rect(this.i); scrim(HOLES[this.i]); G3.frame(POSES[this.i], r, { pos: this.pos, now }); }
};
$('pager').addEventListener('scroll', () => {
  if (S) return; const p = $('pager'), pos = clamp(p.scrollLeft / Math.max(1, p.clientWidth), 0, 3); Pager.pos = pos; { const d = Math.abs(pos - Math.round(pos)); if (d > .01 || pos < 2.9) { $('gl').style.transition = 'none'; $('gl').style.opacity = d < .01 ? 1 : 1 - smooth(clamp((d - .12) / .34, 0, 1)); } } $('under').style.transform = `translateX(${pos * 100}%)`;
  const i = Math.round(pos); if (i !== Pager.i) { Pager.settle(i); Pager.pos = pos; if (gl) Pager.fit(); }
  if (gl) G3.setPos(pos);
}, { passive: true });
$$('#tabs button').forEach(b => b.onclick = () => Pager.go(+b.dataset.i));

/* ---------- settings and updates ---------- */
$('setBtn').onclick = () => openOv('sheet');
$$('.ov').forEach(o => o.addEventListener('click', e => { if (e.target === o && o.id !== 'resume') closeOv(o.id); }));
$('sClose').onclick = () => closeOv('sheet');
document.addEventListener('keydown', e => { if (e.key === 'Escape') { ['sheet', 'save'].forEach(i => { if ($(i).classList.contains('open')) closeOv(i); }); } });
const APP_VERSION = 11;
$('appVer').textContent = `Version ${APP_VERSION}`;
$('updBtn').onclick = async () => {
  const btn = $('updBtn');
  const show = (text, ms) => { btn.textContent = text; if (ms) setTimeout(() => { btn.textContent = 'Check for updates'; btn.disabled = false; }, ms); };
  btn.disabled = true; show('Checking…');
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.update().catch(() => {});
    const html = await (await fetch('index.html?check=' + Date.now(), { cache: 'reload' })).text();
    const live = +(html.match(/const APP_VERSION = (\d+)/) || [])[1];
    if (live > APP_VERSION) { show(`Updating to version ${live}…`); setTimeout(() => location.reload(), 600); }
    else show('You are up to date', 2500);
  } catch { show('Offline. Try again with internet', 3000); }
};
if ('serviceWorker' in navigator && !inPreview) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

/* ---------- start buttons ---------- */
$('startBtn').onclick = start; $('pStartBtn').onclick = startPrana; $('kStartBtn').onclick = startPlank;

/* ---------- boot ---------- */
initPrana(); renderPlank(); renderPrefs(); applySession(); renderPresets(); drawTape(); refresh(true); Pager.fit(true); renderLog();
document.fonts?.load('900 40px "RC Display"').then(() => { if (gl) { G3.medal.key = ''; renderLog(); } drawTape(); });
checkSaved();
setTimeout(prefetchVoice, 3000);
window.__rc = { S: () => S, warp(ms) { if (S) { S.shift += ms; tick(); kick(); } }, go: i => Pager.jump(i) };
