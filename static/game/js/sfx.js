// 합성 효과음 (WebAudio로 생성) + 녹음·생성 효과음 파일(audio/sfx/, config.js SFX_SAMPLES — 무기방에서 켜고 끔)
import { SFX_SAMPLES } from './config.js';
let ctx = null, master = null, noiseBuf = null, sawNodes = null, engNodes = null, hitBus = null;
let muted = false;
try { muted = localStorage.getItem('pixelquest_mute') === '1'; } catch { /* 저장 불가 */ }
const lastPlay = {};

function init() {
  if (ctx) return true;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    // 타격 전용 버스: 살짝 일그러뜨려(소프트 클리핑) 거칠고 크게 들리게 → 휴대폰 작은 스피커에서도 저음 '쿵'의 배음이 들림
    const shaper = ctx.createWaveShaper(), N = 2048, curve = new Float32Array(N);
    for (let i = 0; i < N; i++) { const x = i / (N - 1) * 2 - 1; curve[i] = Math.tanh(2.6 * x) / Math.tanh(2.6); }
    shaper.curve = curve; shaper.oversample = '2x';
    hitBus = ctx.createGain(); hitBus.gain.value = .9; hitBus.connect(shaper); shaper.connect(master);
    window.__sfx = { ctx, master };   // 테스트용 (소리 크기·시작 시점 측정)
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  } catch { return false; }
}

// 브라우저 정책: 사용자 입력 후에만 소리가 남
export function unlockAudio() {
  if (!init()) return;
  if (ctx.state === 'suspended') ctx.resume();
}
for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, unlockAudio, { passive: true });

export function isMuted() { return muted; }
export function setMuted(m) {
  muted = m;
  try { localStorage.setItem('pixelquest_mute', m ? '1' : '0'); } catch { /* 저장 불가 */ }
  if (master) master.gain.value = m ? 0 : 0.55;
  if (m) { sawLoop(false); engineLoop(false); }
}

function gainEnv(t, peak, attack, decay, dest = master) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(dest);
  return g;
}

function noise(t, dur, { type = 'bandpass', f0 = 1000, f1 = f0, q = 1, peak = 0.5, attack = 0.005, dest } = {}) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const flt = ctx.createBiquadFilter();
  flt.type = type; flt.Q.value = q;
  flt.frequency.setValueAtTime(f0, t);
  flt.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  src.connect(flt); flt.connect(gainEnv(t, peak, attack, dur, dest));
  src.start(t, Math.random() * 0.5); src.stop(t + dur + attack + 0.05);
}

function tone(t, dur, { wave = 'sine', f0 = 440, f1 = f0, peak = 0.4, attack = 0.005, dest } = {}) {
  const o = ctx.createOscillator();
  o.type = wave;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  o.connect(gainEnv(t, peak, attack, dur, dest));
  o.start(t); o.stop(t + dur + attack + 0.05);
}

// ---------------- 강화 합성 타격음 (2026-11-30, 사용자 승인 → 본 게임 기본값) ----------------
// 여러 겹: ① 맞는 순간 날카로운 '탁'(1~2ms 고음 잡음) ② 몸통 '퍽'(중음 잡음) ③ 저음 '쿵'(음 높이가 뚝 떨어지는 사인파) ④ 필요하면 뼈 '우직'·살 '철퍽'
// 모두 hitBus(살짝 일그러뜨림)를 거침. k = 세기(피해량에 따라 0.8~1.4: 클수록 크고 낮고 길게), 매번 음 높이를 ±10% 흔듦
const H = () => ({ dest: hitBus });
const jit = () => 0.9 + Math.random() * 0.2;
function crack(t, k, n = 3, spread = .012) {   // 뼈 '우직': 아주 짧은 고음 잡음 여러 번
  for (let i = 0; i < n; i++) noise(t + i * spread * (0.6 + Math.random() * 0.8), .012, { f0: 2200 + Math.random() * 2200, q: 5, peak: .45 * k, attack: .001, ...H() });
}
const SOUNDS2 = {
  hit: (t, k = 1) => { const r = jit();   // 잽·가벼운 주먹: 짧고 날카롭게
    noise(t, .014, { type: 'highpass', f0: 3200, peak: .55 * k, attack: .001, ...H() });
    noise(t, .05, { f0: 1100 * r, f1: 500, q: 1.3, peak: .5 * k, attack: .001, ...H() });
    tone(t, .09 * k, { f0: 190 * r, f1: 55, peak: .85 * k, attack: .001, ...H() }); },
  heavy: (t, k = 1) => { const r = jit();   // 묵직한 주먹·발: 두 번 겹친 '쿵' + 저음 꼬리
    noise(t, .016, { type: 'highpass', f0: 2600, peak: .6 * k, attack: .001, ...H() });
    noise(t, .09, { type: 'lowpass', f0: 1600 * r, f1: 180, peak: .75 * k, attack: .001, ...H() });
    tone(t, .14 * k, { f0: 150 * r, f1: 42, peak: 1.0 * k, attack: .001, ...H() });
    tone(t + .022, .2 * k, { f0: 85 * r, f1: 30, peak: .8 * k, attack: .002, ...H() }); },
  blunt: (t, k = 1) => { SOUNDS2.heavy(t, k); crack(t + .004, k, 3);   // 둔기: 묵직한 타격 + 나무·뼈 '딱'
    noise(t, .03, { f0: 900, q: 6, peak: .35 * k, attack: .001, ...H() }); },
  cut: (t, k = 1) => { const r = jit();   // 칼날: 쇳소리 '샥' + 살 '철퍽'
    noise(t, .05, { type: 'highpass', f0: 3500, f1: 8000, peak: .5 * k, attack: .001, ...H() });
    tone(t, .06, { wave: 'triangle', f0: 2600 * r, f1: 1800, peak: .12 * k, attack: .001, ...H() });
    noise(t + .015, .11, { type: 'lowpass', f0: 900, f1: 220, peak: .55 * k, attack: .002, ...H() });
    tone(t, .08, { f0: 140 * r, f1: 50, peak: .55 * k, attack: .001, ...H() }); },
  crush: (t, k = 1) => { SOUNDS2.heavy(t, k * 1.1); crack(t + .01, k, 5, .016);   // 분쇄: 묵직함 + 뼈 여러 번
    noise(t + .03, .16, { type: 'lowpass', f0: 700, f1: 150, peak: .6 * k, attack: .003, ...H() }); },
  kill: (t, k = 1) => { const r = jit();   // 처치(부서짐): 가장 크고 길게 — 뼈 으스러짐 + 살 터짐 + 낮은 붐
    crack(t + .006, k, 6, .014);
    noise(t + .02, .22, { type: 'lowpass', f0: 1100, f1: 120, peak: .7 * k, attack: .002, ...H() });
    for (let i = 0; i < 4; i++) noise(t + .04 + i * .03, .03, { f0: 400 + Math.random() * 700, q: 4, peak: .3 * k, attack: .001, ...H() });
    tone(t, .32 * k, { f0: 95 * r, f1: 26, peak: 1.0 * k, attack: .001, ...H() }); },
  slam: (t, k = 1) => { const r = jit();   // 내동댕이: 바닥 '쿠웅' + 잔해 달그락
    noise(t, .02, { type: 'highpass', f0: 2000, peak: .5 * k, attack: .001, ...H() });
    tone(t, .38 * k, { f0: 75 * r, f1: 24, peak: 1.0 * k, attack: .001, ...H() });
    noise(t, .3, { type: 'lowpass', f0: 600, f1: 80, peak: .8 * k, attack: .002, ...H() });
    crack(t + .03, k * .8, 4, .03); },
};
let punchy = true;   // 강화 합성 타격음 사용 여부 — 사용자 승인(2026-11-30)으로 본 게임 기본값. 무기방 [ 키로 예전 소리와 비교 (저장된 '0'이면 예전 소리)
try { punchy = localStorage.getItem('pq_punchy') !== '0'; } catch { /* 저장 불가 */ }
const savedPunchy = punchy;
export function punchyOn() { return punchy; }
export function setPunchy(on, save = false) { punchy = !!on; if (save) try { localStorage.setItem('pq_punchy', on ? '1' : '0'); } catch { /* 저장 불가 */ } }
export function restorePunchy() { try { punchy = localStorage.getItem('pq_punchy') !== '0'; } catch { punchy = savedPunchy; } }

const SOUNDS = {
  hit: t => { noise(t, .06, { f0: 1800, q: .8, peak: .35 }); tone(t, .08, { f0: 160, f1: 60, peak: .45 }); },
  heavy: t => { noise(t, .16, { type: 'lowpass', f0: 1200, f1: 200, peak: .6 }); tone(t, .2, { f0: 110, f1: 40, peak: .7 }); },
  cut: t => { noise(t, .09, { type: 'highpass', f0: 2500, f1: 6000, peak: .35 }); tone(t, .07, { wave: 'sawtooth', f0: 1400, f1: 500, peak: .12 }); noise(t + .02, .12, { type: 'lowpass', f0: 700, f1: 200, peak: .3 }); },
  splat: t => { noise(t, .22, { type: 'lowpass', f0: 900, f1: 120, peak: .55 }); for (let i = 0; i < 4; i++) noise(t + .03 + i * .035, .03, { f0: 500 + Math.random() * 900, q: 4, peak: .25 }); },
  crush: t => { noise(t, .28, { f0: 500, f1: 150, q: 1.4, peak: .7 }); tone(t, .22, { f0: 90, f1: 35, peak: .6 }); noise(t + .05, .1, { type: 'highpass', f0: 3000, peak: .2 }); },
  boom: t => { noise(t, .9, { type: 'lowpass', f0: 900, f1: 60, peak: .9, attack: .01 }); tone(t, .7, { f0: 70, f1: 25, peak: .8 }); },
  batswing: t => { noise(t, .22, { f0: 260, f1: 1600, q: 1.2, peak: .32, attack: .04 }); noise(t + .03, .14, { f0: 900, f1: 3000, q: 2, peak: .12, attack: .02 }); },   // 배트 풀스윙 '부웅'
  swing: t => noise(t, .13, { f0: 500, f1: 2400, q: 1.5, peak: .16, attack: .02 }),
  jump: t => tone(t, .09, { wave: 'square', f0: 280, f1: 560, peak: .08 }),
  land: t => tone(t, .1, { f0: 120, f1: 50, peak: .25 }),
  dash: t => noise(t, .16, { f0: 1600, f1: 350, q: 1.2, peak: .3, attack: .01 }),
  thud: t => { tone(t, .16, { f0: 120, f1: 45, peak: .6 }); noise(t, .1, { type: 'lowpass', f0: 800, f1: 150, peak: .4 }); },
  pickup: t => { tone(t, .05, { wave: 'square', f0: 660, peak: .08 }); tone(t + .06, .07, { wave: 'square', f0: 990, peak: .08 }); },
  coin: t => tone(t, .06, { wave: 'triangle', f0: 1320, f1: 1500, peak: .1 }),
  fall: t => { tone(t, .9, { wave: 'triangle', f0: 800, f1: 140, peak: .2, attack: .02 }); },
  death: t => { SOUNDS.boom(t); SOUNDS.splat(t + .05); tone(t + .1, 1.2, { wave: 'sawtooth', f0: 220, f1: 40, peak: .15 }); },
  ui: t => tone(t, .05, { wave: 'square', f0: 880, peak: .06 }),
  rage: t => { tone(t, .6, { wave: 'sawtooth', f0: 110, f1: 55, peak: .28, attack: .02 }); tone(t, .6, { wave: 'square', f0: 165, f1: 70, peak: .1, attack: .02 }); noise(t, .5, { type: 'lowpass', f0: 900, f1: 200, peak: .45 }); noise(t + .05, .35, { type: 'highpass', f0: 3000, peak: .12 }); },
  pump: t => { noise(t, .05, { type: 'highpass', f0: 2200, peak: .35 }); tone(t, .05, { wave: 'square', f0: 420, f1: 300, peak: .12 }); noise(t + .13, .06, { type: 'highpass', f0: 1800, peak: .4 }); tone(t + .13, .06, { wave: 'square', f0: 360, f1: 520, peak: .14 }); },
  clang: t => { tone(t, .25, { wave: 'square', f0: 1300, f1: 900, peak: .12 }); tone(t, .3, { wave: 'triangle', f0: 2600, f1: 2200, peak: .08 }); noise(t, .05, { type: 'highpass', f0: 3000, peak: .3 }); },
  shot: t => { noise(t, .4, { type: 'lowpass', f0: 4000, f1: 150, peak: 1, attack: .002 }); tone(t, .3, { f0: 140, f1: 35, peak: .9 }); noise(t + .28, .03, { f0: 2500, q: 3, peak: .3 }); noise(t + .36, .03, { f0: 1800, q: 3, peak: .3 }); },
  flame: t => noise(t, .14, { f0: 700, f1: 400, q: .6, peak: .2, attack: .01 }),
  engine: t => { tone(t, .7, { wave: 'sawtooth', f0: 70, f1: 210, peak: .22, attack: .03 }); tone(t, .7, { wave: 'square', f0: 35, f1: 105, peak: .1, attack: .03 }); noise(t, .6, { type: 'lowpass', f0: 400, f1: 1200, peak: .2 }); },
  alarm: t => { for (let i = 0; i < 4; i++) tone(t + i * .22, .2, { wave: 'square', f0: i % 2 ? 620 : 860, peak: .06 }); },
  hurt: t => { tone(t, .12, { wave: 'square', f0: 300, f1: 120, peak: .12 }); noise(t, .06, { f0: 1200, peak: .25 }); },
};

export function play(name, k = 1, onlyPunchy = false) {
  if (onlyPunchy && !punchy) return;   // 강화 타격음에만 있는 소리 (예: 처치 'kill')
  if (muted || !ctx || ctx.state !== 'running' || (!SOUNDS[name] && !SOUNDS2[name])) return;
  if (punchy && SOUNDS2[name]) {   // 강화 합성 타격음
    const now = ctx.currentTime;
    if (lastPlay['p:' + name] && now - lastPlay['p:' + name] < 0.03) return;
    lastPlay['p:' + name] = now;
    SOUNDS2[name](now, Math.max(.7, Math.min(1.45, k)));
    return;
  }
  if (!SOUNDS[name]) name = name === 'blunt' ? 'heavy' : name === 'kill' ? 'crush' : name === 'slam' ? 'heavy' : name;   // 예전 소리에 없는 이름은 비슷한 것으로
  if (!SOUNDS[name]) return;
  const now = ctx.currentTime;
  if (lastPlay[name] && now - lastPlay[name] < 0.035) return; // 같은 소리 겹침 제한
  lastPlay[name] = now;
  if (useSamples && SYNTH_TO_SAMPLE[name] && sample(SYNTH_TO_SAMPLE[name])) return;   // 새 효과음이 켜져 있으면 휘두름·쓰러짐은 녹음으로
  SOUNDS[name](now);
  if (name === 'jump' && useSamples) sample('heroHup');   // 점프할 때 가끔 '흡' (점프 소리는 주인공만 냄)
}

// 전기톱 엔진 소리 (켜고 끄기)
export function sawLoop(on) {
  if (!ctx || ctx.state !== 'running') return;
  if (on && !sawNodes && !muted) {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 85;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 22;
    const lfoG = ctx.createGain(); lfoG.gain.value = 25;
    lfo.connect(lfoG); lfoG.connect(o.frequency);
    const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 1400;
    const g = ctx.createGain(); g.gain.value = 0.0001;
    g.gain.exponentialRampToValueAtTime(0.13, ctx.currentTime + 0.05);
    o.connect(flt); flt.connect(g); g.connect(master);
    o.start(); lfo.start();
    sawNodes = { o, lfo, g };
  } else if (!on && sawNodes) {
    const { o, lfo, g } = sawNodes;
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.08);
    o.stop(ctx.currentTime + 0.1); lfo.stop(ctx.currentTime + 0.1);
    sawNodes = null;
  }
}

// 보너스 스테이지 캐딜락 엔진 (켜고 끄기, k = 속도 비율 0~1 → 음 높이)
export function engineLoop(on, k = 0) {
  if (!ctx || ctx.state !== 'running') return;
  if (on && !engNodes && !muted) {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 45;
    const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 22.5;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 9;
    const lfoG = ctx.createGain(); lfoG.gain.value = 6;
    lfo.connect(lfoG); lfoG.connect(o.frequency);
    const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 420;
    const g = ctx.createGain(); g.gain.value = 0.0001;
    g.gain.exponentialRampToValueAtTime(0.07, ctx.currentTime + 0.3);
    o.connect(flt); o2.connect(flt); flt.connect(g); g.connect(master);
    o.start(); o2.start(); lfo.start();
    engNodes = { o, o2, lfo, g, flt };
  } else if (!on && engNodes) {
    const { o, o2, lfo, g } = engNodes;
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
    for (const n of [o, o2, lfo]) n.stop(ctx.currentTime + 0.3);
    engNodes = null;
  }
  if (on && engNodes) {
    const f = 40 + Math.max(0, Math.min(1.3, k)) * 55, t = ctx.currentTime;
    engNodes.o.frequency.setTargetAtTime(f, t, 0.15); engNodes.o2.frequency.setTargetAtTime(f / 2, t, 0.15);
    engNodes.flt.frequency.setTargetAtTime(300 + k * 500, t, 0.2);
  }
}

// ---------------- 녹음·생성 효과음 (audio/sfx/) ----------------
// useSamples가 켜져 있으면(기본) 타격음·목소리를 파일로 냄 (무기방 옵션으로 끄고 켬, 브라우저에 저장). 첫 입력 때 파일을 내려받아 해독
let useSamples = false;
try { useSamples = localStorage.getItem('pq_sfx_samples2') === '1'; } catch { /* 저장 불가 */ }   // 기본 = 예전 합성음. 생성 효과음은 품질 문제(싱크·노이즈)로 사용자 반려(2026-11-30) — 무기방에서만 켜서 비교 가능
const buffers = {};
const SYNTH_TO_SAMPLE = { swing: 'whooshLight', batswing: 'whooshHeavy', thud: 'bodyFall' };   // 합성음 이름 → 대신 낼 녹음 묶음      // 파일 → AudioBuffer (불러오는 중이면 'loading')
export function samplesOn() { return useSamples; }
export function setSamplesOn(on) {
  useSamples = !!on;
  try { localStorage.setItem('pq_sfx_samples2', on ? '1' : '0'); } catch { /* 저장 불가 */ }
  if (on) loadSamples();
}
export function loadSamples() {
  if (!init()) return;
  for (const set of Object.values(SFX_SAMPLES.sets)) for (const f of set.files) {
    if (buffers[f]) continue;
    buffers[f] = 'loading';
    fetch('audio/sfx/' + f).then(r => r.arrayBuffer()).then(a => ctx.decodeAudioData(a)).then(b => { buffers[f] = b; }).catch(() => { delete buffers[f]; });
  }
}
// 묶음 하나를 재생 (확률·음량·음 높이 흔들기). force = 확률 무시(무기방 '듣기' 버튼). 재생했으면 true
export function sample(setName, force = false, volMul = 1) {
  const S = SFX_SAMPLES.sets[setName];
  if (!S || muted || !ctx || ctx.state !== 'running' || (!useSamples && !force)) return false;
  if (!force && S.chance != null && Math.random() > S.chance) return false;
  const now = ctx.currentTime;
  if (!force && lastPlay['s:' + setName] && now - lastPlay['s:' + setName] < 0.06) return false;   // 같은 묶음 겹침 제한
  const f = S.files[Math.floor(Math.random() * S.files.length)], b = buffers[f];
  if (!b || b === 'loading') { if (!b) loadSamples(); return false; }
  lastPlay['s:' + setName] = now;
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = b; src.playbackRate.value = 1 + (Math.random() * 2 - 1) * SFX_SAMPLES.pitch;
  g.gain.value = (S.vol ?? .8) * volMul;
  src.connect(g); g.connect(master); src.start(now);
  if (S.thump) tone(now, .18, { f0: 95, f1: 32, peak: .75 * S.thump * Math.min(1.3, volMul) });   // 저음 '쿵' 겹치기 (몸으로 느끼는 무게)
  return true;
}
if (useSamples) addEventListener('pointerdown', () => loadSamples(), { once: true, passive: true });
if (useSamples) addEventListener('keydown', () => loadSamples(), { once: true, passive: true });
