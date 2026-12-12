// [gunsfx][elecsfx] 총소리 · 전기 소리 (수치·후보 config.js GUN_SFX · ELEC_SFX, 파일 audio/sfx/gun/ · elec/)
// - 총: 쏘는 쪽이 gunSfx(game, kind, opt)를 부름 (리벳·기관총 robotpark_foes.js fireShot, 보스 회전포 boss_mutant.js gunTick, 탄 맞음 shots 갱신)
// - 전기·총열 '위잉': 매 프레임 gunElecTick(game, dt)이 살펴서 냄 — 전기 바닥(ElectricField zones: 생김·지지직·사라짐), 쇠창살 예고, 전류 폭탄 착지(전기 바닥 주인이 폭탄수),
//   여왕 철구(공격 단계)·격노 과부하, 감전(몸의 shockT가 새로 생김 — 원인이 무엇이든 같은 소리: 주인공 = 큰 '빠지지직' + 경직 동안 지글 + 떨리는 신음)
// - 종류마다 후보를 고름: 'old' = 예전 소리(부른 쪽이 그대로 냄 → 함수가 false), 'f1'~ 녹음 후보, 'synth' 합성. 무기방 Shift+1~0 (main.js), 저장 pq_gunsfx · pq_elecsfx
// - 소리 엔진(Eng)은 AudioContext를 받아 만들어 실제 재생과 미리 듣기 렌더(OfflineAudioContext — renderPreview)가 같은 코드를 씀
import { GUN_SFX as G, ELEC_SFX as E, FILE_SFX, SFX_LOAD } from './config.js';
import { audioOut, kiaiVoice } from './sfx.js';
import { ElectricField, ShockGrate } from './nightclub_lights.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = l => l[Math.floor(Math.random() * l.length)];
const sid = o => o.__sid ??= Math.random().toString(36).slice(2);   // 대상마다 고유 이름 (고리 key)
// ---------------------------------------------------------------- 고른 후보 (종류별)
function loadSel(key, D) {
  let s = {}; try { s = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch { s = {}; }
  const out = {};
  for (const [k, d] of Object.entries(D.kinds)) out[k] = d.modes.includes(s[k]) ? s[k] : null;
  return out;
}
const sel = { gun: {}, elec: {} };
function restoreSel(which, lab) {
  const D = which === 'gun' ? G : E, saved = loadSel(which === 'gun' ? 'pq_gunsfx' : 'pq_elecsfx', D);
  for (const [k, d] of Object.entries(D.kinds)) sel[which][k] = saved[k] ?? (lab ? d.labDefault : d.gameDefault);
}
restoreSel('gun', false); restoreSel('elec', false);
export function restoreGunElec() { restoreSel('gun', false); restoreSel('elec', false); }   // 무기방을 나갈 때: 저장값, 없으면 본 게임 기본
let labNow = false;   // [webpolish] 무기방은 후보 소리를 바로 들어 볼 수 있게 곧바로 전부 받음
export function labGunElec() { restoreSel('gun', true); restoreSel('elec', true); labNow = true; eng?.load(allFiles()); }        // 무기방 들어갈 때: 저장값, 없으면 시험 후보
export function gunMode(k) { return sel.gun[k]; }
export function elecMode(k) { return sel.elec[k]; }
export function setGunMode(k, m, save = false) { setMode('gun', k, m, save); }
export function setElecMode(k, m, save = false) { setMode('elec', k, m, save); }
function setMode(which, k, m, save) {
  const D = which === 'gun' ? G : E; if (!D.kinds[k]) return;
  sel[which][k] = D.kinds[k].modes.includes(m) ? m : 'old';
  if (save) try { const key = which === 'gun' ? 'pq_gunsfx' : 'pq_elecsfx', s = JSON.parse(localStorage.getItem(key) || '{}') || {}; s[k] = sel[which][k]; localStorage.setItem(key, JSON.stringify(s)); } catch { /* 저장 불가 */ }
}
export function cycleMode(which, k) { const D = which === 'gun' ? G : E, M = D.kinds[k].modes; setMode(which, k, M[(M.indexOf(sel[which][k]) + 1) % M.length], true); return sel[which][k]; }
export function modeLabel(which, k, m = sel[which][k]) { const D = which === 'gun' ? G : E; return D.sets[k]?.[m]?.name ?? (k === 'plasma' ? G.plasmaNames[m] : null) ?? D.names[m] ?? m; }
export function gunOn(k) { return sel.gun[k] !== 'old'; }
export function elecOn(k) { return sel.elec[k] !== 'old'; }
// 이 종류가 쓰는 모든 파일 (불러오기·테스트)
export function allFiles() {
  const fs = new Set();
  const add = v => { if (!v) return; for (const f of [].concat(v)) fs.add(f); };
  for (const S of [G.sets, E.sets]) for (const kind of Object.values(S)) for (const s of Object.values(kind)) { add(s.files); add(s.loop); add(s.metal); add(s.ground); add(s.casing); add(s.zap); add(s.hit); add(s.swing); add(s.slam); }
  add(G.spin.file);
  return [...fs];
}

// ---------------------------------------------------------------- 소리 엔진
const BASE = 'audio/sfx/';
class Eng {
  constructor(ctx, dest, noise) {
    this.ctx = ctx; this.noise = noise; this.bufs = {}; this.voices = []; this.last = {}; this.loops = new Map();
    this.gunBus = ctx.createGain(); this.gunBus.connect(dest);
    // 전기 소리 길: 낮은 통과 + 고음 깎기 (2kHz 위가 귀 아프지 않게)
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = E.bus.lowpass; lp.Q.value = .5;
    const sh = ctx.createBiquadFilter(); sh.type = 'highshelf'; sh.frequency.value = E.bus.shelfF; sh.gain.value = E.bus.shelf;
    this.elecBus = ctx.createGain(); this.elecBus.connect(sh); sh.connect(lp); lp.connect(dest);
  }
  load(files, base = BASE) {
    const ps = [];
    for (const f of files) {
      if (this.bufs[f]) { if (this.bufs[f].then) ps.push(this.bufs[f]); continue; }
      const p = fetch(base + f).then(r => { if (!r.ok) throw new Error('404 ' + f); return r.arrayBuffer(); }).then(a => this.ctx.decodeAudioData(a))
        .then(b => { b.__on = onsetOf(b); this.bufs[f] = b; return b; }).catch(() => { delete this.bufs[f]; });
      this.bufs[f] = p; ps.push(p);
    }
    return Promise.all(ps);
  }
  buf(f) { const b = this.bufs[f]; return b && !b.then ? b : null; }
  // 목소리 하나 (최대 개수를 넘으면 가장 오래된 것을 15ms에 줄여 끊음)
  voice(group, max, t, dur, bus) {
    const V = this.voices;
    for (let i = V.length - 1; i >= 0; i--) if (V[i].end <= t) V.splice(i, 1);
    const mine = V.filter(v => v.group === group);
    if (mine.length >= max) { const o = mine[0]; V.splice(V.indexOf(o), 1); try { o.g.gain.cancelScheduledValues(t); o.g.gain.setValueAtTime(o.g.gain.value, t); o.g.gain.linearRampToValueAtTime(0, t + .015); } catch { /* 이미 끝남 */ } }
    const g = this.ctx.createGain(); g.connect(bus);
    V.push({ group, g, end: t + dur });
    return g;
  }
  // 파일 한 번: 소리 시작(onset)부터, rate 배속, dur초에서 끊음(끝 30%는 줄임)
  file(f, { t = this.ctx.currentTime, vol = 1, rate = 1, dur = 0, group = 'gun', max = G.maxVoices, bus = this.gunBus, from = null } = {}) {
    const b = this.buf(f); if (!b) { this.load([f]); return false; }
    const off = from ?? b.__on ?? 0, len = Math.min(dur || 99, (b.duration - off) / rate);
    const g = this.voice(group, max, t, len + .02, bus), s = this.ctx.createBufferSource();
    s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol;
    if (dur) { g.gain.setValueAtTime(vol, t + dur * .7); g.gain.linearRampToValueAtTime(0, t + dur); }
    s.connect(g); s.start(t, off); if (dur) s.stop(t + dur + .02);
    return true;
  }
  // 반복음: key마다 하나. 있으면 크기·배속만 바꿈. fadeIn초에 커짐
  loopOn(key, f, { t = this.ctx.currentTime, vol = 1, rate = 1, bus = this.gunBus, fadeIn = .05, synth = null, trem = 0 } = {}) {
    let L = this.loops.get(key);
    if (L) { L.g.gain.setTargetAtTime(vol, t, .05); if (L.s) L.s.playbackRate.setTargetAtTime(rate, t, .05); L.vol = vol; return L; }
    const g = this.ctx.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(vol, t + fadeIn);
    let out = g;
    if (trem) {   // 떨림: 음량을 초당 trem번 흔듦 (몸이 덜덜)
      const tg = this.ctx.createGain(), lfo = this.ctx.createOscillator(), dep = this.ctx.createGain();
      tg.gain.value = .55; lfo.frequency.value = trem; dep.gain.value = .45; lfo.connect(dep); dep.connect(tg.gain); lfo.start(t);
      tg.connect(g); out = tg; L = { lfo };
    }
    L = { ...(L || {}), g, vol, key };
    g.connect(bus);
    this.loops.set(key, L);
    if (synth) { L.stopFns = synth(this, out, t, L); }
    else {
      const b = this.buf(f); if (!b) { this.load([f]); g.disconnect(); this.loops.delete(key); try { L.lfo?.stop(); } catch { /* 없음 */ } return null; }
      const s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; s.connect(out); s.start(t, Math.random() * b.duration * .8); L.s = s;
    }
    return L;
  }
  loopRate(key, rate, t = this.ctx.currentTime, tc = .1) { const L = this.loops.get(key); if (L?.s) L.s.playbackRate.setTargetAtTime(rate, t, tc); if (L?.rate) L.rate(rate, t, tc); }
  loopOff(key, t = this.ctx.currentTime, fade = .12) {
    const L = this.loops.get(key); if (!L) return;
    this.loops.delete(key);
    L.g.gain.cancelScheduledValues(t); L.g.gain.setValueAtTime(L.g.gain.value, t); L.g.gain.linearRampToValueAtTime(0, t + fade);
    const end = t + fade + .05;
    try { L.s?.stop(end); L.lfo?.stop(end); for (const s of L.stopFns || []) s(end); } catch { /* 이미 멈춤 */ }
  }
  // ---- 합성 재료
  env(t, peak, a, d, dest) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0005, t + a + d); g.connect(dest); return g; }
  nz(t, dur, { type = 'lowpass', f0 = 2000, f1 = f0, q = .7, peak = .5, a = .002, dest }) {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter();
    s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    s.connect(f); f.connect(this.env(t, peak, a, dur, dest)); s.start(t, Math.random() * .8); s.stop(t + a + dur + .05);
  }
  tone(t, dur, { wave = 'sine', f0 = 100, f1 = f0, peak = .5, a = .002, dest }) {
    const o = this.ctx.createOscillator(); o.type = wave; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur);
    o.connect(this.env(t, peak, a, dur, dest)); o.start(t); o.stop(t + a + dur + .05);
  }
  crackle(t, dur, n, peak, dest, f = 2400) { for (let i = 0; i < n; i++) this.nz(t + Math.random() * dur, rnd(.004, .018), { type: 'bandpass', f0: f * rnd(.6, 1.4), q: 1.2, peak: peak * rnd(.4, 1), a: .0005, dest }); }
}
function onsetOf(b) {   // 최대 크기의 절반에 처음 닿는 곳 2ms 앞 (mp3 앞 여백을 건너뜀)
  const x = b.getChannelData(0); let pk = 0;
  for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > pk) pk = v; }
  for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > pk * .5) return Math.max(0, i / b.sampleRate - .002);
  return 0;
}

// ---------------------------------------------------------------- 합성 후보
const SY = {
  rivet(e, t, k, dest) {   // 공압 '퉁' + 리벳이 쇠에 박히는 '깡'
    e.nz(t, .05, { f0: 3200, f1: 300, peak: .9 * k, dest });
    e.tone(t, .13, { f0: 125, f1: 42, peak: .6 * k, dest });
    e.nz(t, .06, { type: 'bandpass', f0: 900, f1: 600, q: 1.2, peak: .7 * k, dest });   // 휴대폰 스피커가 내는 중음 '탕'
    e.nz(t + .012, .07, { type: 'bandpass', f0: 1400, f1: 1100, q: 6, peak: .35 * k, dest });
    e.tone(t + .012, .09, { wave: 'triangle', f0: 1250, f1: 1180, peak: .12 * k, dest }); e.tone(t + .012, .07, { wave: 'triangle', f0: 1870, f1: 1800, peak: .07 * k, dest });
  },
  mg(e, t, k, dest) {      // 짧은 '탕' + 낮은 '퉁'
    e.nz(t, .05, { f0: 2600, f1: 220, peak: .75 * k, dest });
    e.tone(t, .06, { f0: 105, f1: 45, peak: .45 * k, dest });
    e.nz(t, .04, { type: 'bandpass', f0: 1000, f1: 700, q: 1.2, peak: .55 * k, dest });
  },
  cannon(e, t, k, dest) {  // 굵은 '쾅' + 바닥 울림
    e.nz(t, .16, { f0: 1700, f1: 110, peak: .95 * k, dest });
    e.tone(t, .2, { f0: 78, f1: 28, peak: 1 * k, dest }); e.tone(t, .09, { wave: 'triangle', f0: 160, f1: 60, peak: .4 * k, dest }); e.nz(t, .1, { type: 'bandpass', f0: 650, f1: 400, q: 1, peak: .6 * k, dest });
  },
  metal(e, t, k, dest) { e.tone(t, .14, { f0: 2100 * rnd(.9, 1.1), f1: 1950, peak: .1 * k, dest }); e.tone(t, .1, { f0: 3100 * rnd(.9, 1.1), f1: 2900, peak: .05 * k, dest }); e.nz(t, .02, { type: 'bandpass', f0: 2500, q: 2, peak: .25 * k, dest }); },
  ground(e, t, k, dest) { e.nz(t, .05, { f0: 900, f1: 200, peak: .45 * k, dest }); e.tone(t, .05, { f0: 140, f1: 60, peak: .3 * k, dest }); },
  casing(e, t, k, dest) { for (let i = 0; i < 3; i++) e.tone(t + i * rnd(.05, .09), .05, { wave: 'triangle', f0: 3600 * rnd(.9, 1.1), peak: .05 * k / (i + 1), dest }); },
  zap(e, t, k, dest) {     // '파직': 짧은 고음 잡음 여러 번 + 60Hz 윙 + 작은 '퍽'
    e.crackle(t, .1, 14, .8 * k, dest, 1600);
    e.tone(t, .14, { wave: 'sawtooth', f0: 240, f1: 120, peak: .3 * k, dest });
    e.tone(t, .07, { f0: 140, f1: 55, peak: .3 * k, dest });
  },
  burst(e, t, k, dest) { SY.zap(e, t, k * 1.1, dest); e.nz(t, .2, { f0: 1500, f1: 150, peak: .6 * k, dest }); e.tone(t, .18, { f0: 90, f1: 32, peak: .5 * k, dest }); e.crackle(t + .05, .2, 10, .5 * k, dest, 1600); },
  // 지지직 고리(합성): 60·120Hz 톱니 윙 + 띄엄띄엄 '틱' (스케줄러가 반복해서 채움)
  buzz(e, out, t, hot = 1) {
    const c = e.ctx, o1 = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o1.type = 'sawtooth'; o1.frequency.value = 120; o2.type = 'square'; o2.frequency.value = 180.7; f.type = 'lowpass'; f.frequency.value = 1400 * hot; g.gain.value = .1;   // 120Hz 윙 (60Hz는 휴대폰에서 안 들림)
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(out); o1.start(t); o2.start(t);
    let alive = true, next = t, iv = null;
    const fill = until => { while (next < until) { e.crackle(next, .05, 3, .4 * hot, out, 1600); next += rnd(.04, .14) / hot; } };
    const offline = typeof OfflineAudioContext !== 'undefined' && c instanceof OfflineAudioContext;
    if (!offline) { fill(t + .5); iv = setInterval(() => { if (alive) fill(c.currentTime + .5); }, 200); }
    return [end => { if (offline) fill(end); alive = false; if (iv) clearInterval(iv); o1.stop(end); o2.stop(end); }];
  },
  swing(e, t, k, dest) {   // 전기 철구 '부웅-지직'
    e.nz(t, .45, { type: 'bandpass', f0: 250, f1: 900, q: 1.5, peak: .5 * k, a: .25, dest });
    e.tone(t, .5, { wave: 'sawtooth', f0: 85, f1: 70, peak: .18 * k, a: .2, dest });
    e.crackle(t + .1, .35, 8, .3 * k, dest, 2000);
  },
  // ---- [plasma] 플라즈마탄 후보 (r = 음 높이 배율, L = 길이 배율 — 차지 포는 낮고 길게)
  pl_p1(e, t, k, dest, r = 1, L = 1) {   // 퓨웅: 톱니+사인이 높은 곳에서 아래로 미끄러짐 + 쉭 + 아래 '퉁'
    const d = .2 * L;
    e.tone(t, d, { wave: 'sawtooth', f0: 1900 * r, f1: 260 * r, peak: .22 * k, dest });
    e.tone(t, d, { f0: 2400 * r, f1: 380 * r, peak: .3 * k, dest });
    e.nz(t, d * .7, { type: 'bandpass', f0: 5000 * r, f1: 1200 * r, q: 2, peak: .3 * k, dest });
    e.tone(t, .09 * L, { f0: 150 * r, f1: 55, peak: .45 * k, dest });
  },
  pl_p2(e, t, k, dest, r = 1, L = 1) {   // 쀼: 아주 짧고 높은 네모파 짹 + 작은 파직
    const d = .08 * L;
    e.tone(t, d, { wave: 'square', f0: 2900 * r, f1: 1100 * r, peak: .14 * k, dest });
    e.tone(t + .005, d * 1.2, { wave: 'triangle', f0: 4300 * r, f1: 1700 * r, peak: .12 * k, dest });
    e.crackle(t, .05 * L, 4, .35 * k, dest, 3200 * r);
    e.tone(t, .05 * L, { f0: 220 * r, f1: 90, peak: .3 * k, dest });
  },
  pl_p3(e, t, k, dest, r = 1, L = 1) {   // 두웅: 어긋난 톱니 둘이 낮은 통과 필터를 열었다 닫음 + 울리는 고리음
    const c = e.ctx, d = .32 * L, f = c.createBiquadFilter(), g = e.env(t, .3 * k, .004, d, dest);
    f.type = 'lowpass'; f.Q.value = 8; f.frequency.setValueAtTime(3200 * r, t); f.frequency.exponentialRampToValueAtTime(220 * r, t + d); f.connect(g);
    for (const det of [1, 1.012]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(240 * r * det, t); o.frequency.exponentialRampToValueAtTime(70 * r * det, t + d); o.connect(f); o.start(t); o.stop(t + d + .05); }
    e.tone(t, d * .8, { f0: 660 * r, f1: 600 * r, peak: .1 * k, dest });
    e.tone(t, .12 * L, { f0: 110 * r, f1: 40, peak: .55 * k, dest });
    e.nz(t, .06, { f0: 4000, f1: 600, peak: .35 * k, dest });
  },
  pl_p4(e, t, k, dest, r = 1, L = 1) {   // 찌잉: 빠르게 떨리는 세모파 레이저 + 고음 쉭
    const c = e.ctx, d = .22 * L, o = c.createOscillator(), lfo = c.createOscillator(), dep = c.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(2600 * r, t); o.frequency.exponentialRampToValueAtTime(1200 * r, t + d);
    lfo.frequency.value = 38; dep.gain.value = 260 * r; lfo.connect(dep); dep.connect(o.frequency);
    o.connect(e.env(t, .26 * k, .003, d, dest)); o.start(t); lfo.start(t); o.stop(t + d + .05); lfo.stop(t + d + .05);
    e.nz(t, d * .6, { type: 'highpass', f0: 6000, f1: 3000, peak: .18 * k, dest });
    e.tone(t, .07 * L, { f0: 180 * r, f1: 70, peak: .35 * k, dest });
  },
};

// ---------------------------------------------------------------- 실제 재생
let eng = null;
function live() {
  if (eng) return eng.ctx.state === 'running' ? eng : null;
  const o = audioOut(); if (!o) return null;
  eng = new Eng(o.ctx, o.dest, o.noise);
  const e0 = eng; setTimeout(() => e0.load(allFiles()), labNow ? 0 : SFX_LOAD.gunDelay * 1000);   // [webpolish] 총·전기 소리는 조금 뒤에 (쓸 때 아직이면 그 파일만 바로 받음)
  window.__gunElec = { eng, sel };   // 테스트용
  return eng;
}
// 화면 밖이면 작게
function farK(game, x) {
  if (x == null || !game) return 1;
  const dx = Math.abs(x - (game.camX ?? x)) - (game.viewHalf ?? 9);
  return dx <= 0 ? 1 : Math.max(G.far.min, 1 - dx / G.far.edge);
}
// 호출 기록 (테스트용)
const log = (k) => { const L = (window.__gunLog ??= []); L.push(k); if (L.length > 400) L.splice(0, 200); };

// 총소리 kind: 'rivet' · 'mg' · 'cannon' (한 발) · 'metal' · 'ground' · 'body' (탄 맞음) · 'casing'. opt: { x, owner }
// 냈으면(또는 새 소리를 쓰는 모드라 예전 소리가 필요 없으면) true, 'old' 모드면 false → 부른 쪽이 예전 소리
export function gunSfx(game, kind, opt = {}) {
  const k0 = kind === 'metal' || kind === 'ground' || kind === 'body' || kind === 'casing' ? 'impact' : kind;
  const m = sel.gun[k0]; if (!m || m === 'old') return false;
  log(kind);
  const e = live(); if (!e) return true;
  const k = farK(game, opt.x), ok = playGun(e, kind, k0, m, k, opt, e.ctx.currentTime);
  if (kind === 'mg' && sel.gun.impact !== 'old' && Math.random() < G.casingChance) playGun(e, 'casing', 'impact', sel.gun.impact, k, opt, e.ctx.currentTime + rnd(.15, .35));   // 탄피 '짤랑'
  return ok;
}
function playGun(e, kind, k0, m, k, opt, t) {
  const kv = k * (1 + (Math.random() * 2 - 1) * G.volVary), rate0 = 1 + (Math.random() * 2 - 1) * G.pitch;
  if (k0 === 'impact') {
    if (kind === 'body') return true;   // 몸에 맞으면 맞는 타격음(combat.js)이 맡음
    if (t - (e.last['i:' + kind] ?? -1) < .05) return true;   // 탄이 한꺼번에 떨어져도 '핑'이 뭉개지지 않게
    e.last['i:' + kind] = t;
    if (m === 'synth') { SY[kind](e, t, kv, e.voice('imp', 4, t, .3, e.gunBus)); return true; }
    const s = G.sets.impact[m], list = s[kind]; if (!list) return true;
    e.file(pick(list), { t, vol: s.vol * kv * (kind === 'casing' ? .6 : 1), rate: rate0, group: 'imp', max: 4 });
    return true;
  }
  const lk = (e.last[k0] ?? -1);
  if (t - lk < G.minGap) return true;
  if (k0 === 'plasma') {   // [plasma] 합성 후보 (opt.big = 차지 포: 낮고 길게, 끝에 쿵)
    e.last[k0] = t;
    const B = G.plasma.big, big = !!opt.big, dest = e.voice('gun', G.maxVoices, t, big ? .9 : .45, e.gunBus);
    SY['pl_' + (m === 'p5' ? 'p3' : m)](e, t, kv * G.plasma.vol[m] * (big ? B.vol : 1), dest, rate0 * (big ? B.pitch : 1), big ? B.len : 1);
    if (m === 'p5') {   // 후보5: 두웅(후보3) 위에 예전 리벳총 녹음을 겹침 (리벳총이 고른 녹음 후보, 없으면 후보2) — 차지 포는 낮게
      const rs = G.sets.rivet[sel.gun.rivet] ?? G.sets.rivet.f2;
      e.file(pick(rs.files), { t, vol: rs.vol * kv * G.plasma.mix.rivet, rate: (rs.rate ?? 1) * rate0 * (big ? .7 : 1) });
      // '띠융' 강조: 높은 음에서 아래로 휘는 사인 + 반 옥타브 위 세모파, 살짝 떨림 (차지 포는 낮고 길게)
      const X = G.plasma.mix, r = rate0 * (big ? B.pitch : 1), d = X.zt * (big ? B.len : 1), c = e.ctx;
      for (const [w, mul, pk] of [['sine', 1, 1], ['triangle', 1.5, .45]]) {
        const o = c.createOscillator(), lfo = c.createOscillator(), dep = c.createGain();
        o.type = w; o.frequency.setValueAtTime(X.zf[0] * r * mul, t); o.frequency.exponentialRampToValueAtTime(X.zf[1] * r * mul, t + d);
        lfo.frequency.value = 24; dep.gain.value = 40 * r * mul; lfo.connect(dep); dep.connect(o.frequency);
        o.connect(e.env(t, X.zing * pk * kv * (big ? B.vol : 1), .004, d, dest)); o.start(t); lfo.start(t); o.stop(t + d + .06); lfo.stop(t + d + .06);
      }
    }
    if (big) { e.tone(t, .35, { f0: 70, f1: 28, peak: .3 * kv, dest }); e.nz(t, .3, { f0: 1500, f1: 120, peak: .2 * kv, dest }); }
    return true;
  }   // 여러 마리가 함께 쏴도 뭉개지지 않게
  if (m === 'synth') { e.last[k0] = t; SY[k0](e, t, kv * (k0 === 'mg' ? .8 : 1), e.voice('gun', G.maxVoices, t, .3, e.gunBus)); return true; }
  const s = G.sets[k0][m];
  if (s.loop) {   // 연사 고리: 쏘는 동안 이어서 틀고, 탄이 끊기면 tick에서 끔
    const key = 'fire:' + (opt.owner ? sid(opt.owner) : k0) + ':' + k0;
    e.loopOn(key, s.loop, { t, vol: s.vol * k, rate: (s.rate ?? 1), fadeIn: .02 });
    const L = e.loops.get(key); if (L) L.until = t + .2;
    return true;
  }
  const own = opt.owner; if (own && s.every > 1) { own.__gunN = (own.__gunN ?? 0) + 1; if ((own.__gunN - 1) % s.every) return true; }
  e.last[k0] = t;
  e.file(pick(s.files), { t, vol: s.vol * kv, rate: (s.rate ?? 1) * rate0, dur: s.dur ?? 0 });
  return true;
}
// 전기 한 번 소리 kind: 'zap'(바닥 생김) · 'off'(사라짐) · 'tick'(쇠창살 예고) · 'bomb' · 'heroHit' · 'enemyHit' · 'swing' · 'slam' · 'overload'
export function elecSfx(game, kind, opt = {}) {
  const k0 = ELEC_KIND[kind], m = sel.elec[k0]; if (!m || m === 'old') return false;
  log('e:' + kind);
  const e = live(); if (!e) return true;
  playElec(e, kind, k0, m, farK(game, opt.x) * (opt.vol ?? 1), e.ctx.currentTime);
  return true;
}
const ELEC_KIND = { zap: 'floor', off: 'floor', tick: 'floor', bomb: 'bomb', heroHit: 'hero', enemyHit: 'hero', swing: 'flail', slam: 'flail', overload: 'flail' };
function playElec(e, kind, k0, m, k, t) {
  const bus = e.elecBus, V = (dur) => e.voice('elec', E.maxVoices, t, dur, bus), rate0 = 1 + (Math.random() * 2 - 1) * .06;
  if (m === 'synth') {
    if (kind === 'zap') SY.zap(e, t, k * .8, V(.3));
    else if (kind === 'off') e.crackle(t, .06, 3, .25 * k, V(.15), 1800);
    else if (kind === 'tick') e.crackle(t, .03, 2, .35 * k, e.voice('crk', 3, t, .08, bus), 2400);
    else if (kind === 'bomb') SY.burst(e, t, k, V(.5));
    else if (kind === 'heroHit') { const d = V(.6); SY.burst(e, t, k * 1.1, d); e.crackle(t + .1, .4, 22, .55 * k, d, 1700); }
    else if (kind === 'enemyHit') SY.zap(e, t, k * E.enemyVol * 1.4, V(.25));
    else if (kind === 'swing') SY.swing(e, t, k, V(.6));
    else if (kind === 'slam' || kind === 'overload') { const d = V(.8); SY.burst(e, t, k * 1.2, d); if (kind === 'overload') e.tone(t, .7, { wave: 'sawtooth', f0: 60, f1: 240, peak: .25 * k, a: .5, dest: d }); }
    return;
  }
  const s = E.sets[k0][m], rate = (s.rate ?? 1) * rate0;
  if (kind === 'zap') e.file(pick(s.zap), { t, vol: s.vol * k, rate, group: 'elec', max: E.maxVoices, bus });
  else if (kind === 'off') e.file(pick(s.tick ?? s.zap), { t, vol: s.vol * (s.tickVolMul ?? 1) * .35 * k, rate: rate * 1.25, dur: .08, group: 'elec', max: E.maxVoices, bus });
  else if (kind === 'tick') e.file(pick(s.tick ?? s.zap), { t, vol: s.vol * (s.tickVolMul ?? 1) * (s.tickVol ?? .45) * k, rate: rate * rnd(...(s.tickRate ?? [1.1, 1.5])), dur: s.tickDur ?? .06, group: 'crk', max: 3, bus });
  else if (kind === 'bomb') { e.file(pick(s.zap), { t, vol: s.vol * k, rate, group: 'elec', max: E.maxVoices, bus }); if (s.thump) e.tone(t, .18, { f0: 95, f1: 32, peak: .7 * s.thump * k, dest: V(.25) }); }
  else if (kind === 'heroHit' || kind === 'enemyHit') e.file(pick(s.hit), { t, vol: s.vol * k * (kind === 'enemyHit' ? E.enemyVol : 1), rate: kind === 'enemyHit' ? rate * 1.15 : rate, dur: kind === 'enemyHit' ? .3 : 0, group: 'elec', max: E.maxVoices, bus });
  else if (kind === 'swing') e.file(pick(s.swing), { t, vol: s.vol * k, rate, group: 'elec', max: E.maxVoices, bus, dur: .9 });
  else if (kind === 'slam' || kind === 'overload') { e.file(pick(s.slam), { t, vol: s.vol * 1.3 * k, rate: rate * (kind === 'overload' ? .8 : 1), group: 'elec', max: E.maxVoices, bus }); e.tone(t, .2, { f0: 80, f1: 30, peak: .6 * k, dest: V(.3) }); }
}
// 전기 고리 (key마다 하나): kind 'floor' | 'hero' | 'flail'
function elecLoop(e, key, k0, vol, t, opt = {}) {
  const m = sel.elec[k0]; if (!m || m === 'old') return;
  if (m === 'synth') { e.loopOn(key, null, { t, vol: vol * (k0 === 'hero' ? 1.1 : .8), bus: e.elecBus, synth: (en, out, tt) => SY.buzz(en, out, tt, k0 === 'hero' ? 2.2 : k0 === 'flail' ? 1.5 : 1), trem: opt.trem ?? 0, fadeIn: opt.fadeIn ?? .05 }); return; }
  const s = E.sets[k0][m];
  if (!s.loop) return;   // 고리 없는 후보 (전기 바닥 후보4)
  e.loopOn(key, s.loop, { t, vol: (s.loopVol ?? .5) * vol, rate: (s.loopRate ?? 1) * (s.rate ?? 1), bus: e.elecBus, trem: opt.trem ?? 0, fadeIn: opt.fadeIn ?? .05 });
}
// 주인공 감전 신음: Barrett '윽!'에 떨림 (기합 목소리를 끄면 소리만)
function heroVoice(e, t, force = false) {
  const v = kiaiVoice(); if (!v || (!force && Math.random() > E.heroVoice.chance)) return;
  const d = FILE_SFX[`kiai_${v}_hurt`] ?? FILE_SFX[`kiai_${v}_short`]; if (!d) return;
  const f = pick(d.files); e.load([f], BASE);
  const b = e.buf(f); if (!b) return;
  const g = e.voice('voice', 1, t, b.duration + .1, e.gunBus), tg = e.ctx.createGain(), lfo = e.ctx.createOscillator(), dep = e.ctx.createGain();
  tg.gain.value = 1 - E.heroVoice.depth / 2; dep.gain.value = E.heroVoice.depth / 2; lfo.frequency.value = E.tremolo; lfo.connect(dep); dep.connect(tg.gain);
  const s = e.ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = E.heroVoice.rate; g.gain.value = E.heroVoice.vol;
  s.connect(tg); tg.connect(g); s.start(t + .03); lfo.start(t); lfo.stop(t + b.duration / E.heroVoice.rate + .2);
}

// ---------------------------------------------------------------- 매 프레임: 총열 '위잉' · 전기 바닥 · 쇠창살 · 폭탄 · 여왕 철구 · 감전
const seen = new WeakMap();   // 대상마다 지난 상태
const st = o => { let s = seen.get(o); if (!s) { s = {}; seen.set(o, s); } return s; };
let wasOn = false;
const lastZones = new Set();   // 지난 프레임에 켜져 있던 전기 바닥 영역
export function gunElecTick(game, dt, running) {
  const e = live();
  if (!e) return;
  const t = e.ctx.currentTime;
  if (!running || !game?.stage) { if (wasOn) { for (const k of [...e.loops.keys()]) e.loopOff(k, t); wasOn = false; } return; }
  wasOn = true;
  const want = new Map();   // 이번 프레임에 켜 둘 고리 key → 크기
  // 연사 고리: 탄이 끊기면 끔
  for (const [k, L] of e.loops) if (k.startsWith('fire:') && L.until < t) e.loopOff(k, t, .06);
  // ---- 총열 회전 (해골 로봇 회전 기관총 · 보스 6연장)
  for (const a of game.enemies) {
    const at = a.attack, boss = at?.key === 'rpxGun', gat = at?.def?.rp === 'gatling';
    const s = st(a), key = 'spin:' + sid(a);
    const k0 = boss ? 'cannon' : 'mg';
    if ((boss || gat) && !a.dead && sel.gun[k0] !== 'old') {
      const ph = a.attackPhase?.() ?? 'active', r = boss ? G.spin.bossRate : 1;
      if (!s.spin) { s.spin = true; log('spinUp'); spinOn(e, key, t, r, farK(game, a.x), k0); }
      else if (!s.down && e.loops.has(key)) e.loops.get(key).g.gain.setTargetAtTime(G.spin.vol * farK(game, a.x) * (k0 === 'cannon' ? 1.2 : 1) * (sel.gun[k0] === 'synth' ? 1.4 : 1), t, .1);   // 화면 밖이면 작게
      if (ph === 'recovery' && !s.down) { s.down = true; log('spinDown'); e.loopRate(key, G.spin.low * r, t, G.spin.down / 3); const L = e.loops.get(key); if (L) { L.g.gain.setTargetAtTime(0, t + G.spin.down * .4, G.spin.down / 3); L.offAt = t + G.spin.down; } }
    } else if (s.spin) { s.spin = false; s.down = false; if (e.loops.has(key)) { e.loopRate(key, G.spin.low, t, G.spin.down / 3); e.loopOff(key, t, G.spin.down * .6); } }
  }
  for (const [k, L] of e.loops) if (L.offAt && L.offAt < t) e.loopOff(k, t, .05);
  // ---- 전기 바닥
  const field = game.traps?.find?.(x => x instanceof ElectricField);
  if (field) {
    const act = [];
    for (const zn of field.zones) {
      const s = st(zn), on = zn.t >= zn.warn && !zn.done;
      if (!s.born) { s.born = true; s.owner = zn.owner?.def?.ai === 'ncbomber' ? 'bomb' : zn.owner?.type === 'queen' ? 'queen' : 'floor'; }
      if (on && !s.on) {
        s.on = true;
        if (s.owner === 'bomb') elecSfx(game, 'bomb', { x: zn.x });
        else if (s.owner === 'queen') elecSfx(game, 'slam', { x: zn.x });
        else elecSfx(game, 'zap', { x: zn.x });
      }
      if (on) act.push(zn);
    }
    // 고리 없는 후보(전기 바닥 후보4)는 고리를 끌 때 대신 영역이 사라지면 '픽'
    const noLoop = !E.sets.floor[sel.elec.floor]?.loop && sel.elec.floor !== 'synth' && sel.elec.floor !== 'old';
    for (const z of lastZones) if (!field.zones.includes(z) || z.done) { lastZones.delete(z); const s = st(z); if (noLoop && s.on && !s.offd) { s.offd = true; elecSfx(game, 'off', { x: z.x }); } }
    for (const z of act) lastZones.add(z);
    act.sort((p, q) => Math.abs(p.x - game.camX) - Math.abs(q.x - game.camX));
    for (const zn of act.slice(0, E.maxLoops)) want.set(zn, farK(game, zn.x));
  }
  // 바닥 고리 켜고 끄기 (가까운 것 maxLoops개만)
  for (const [k, L] of e.loops) if (k.startsWith('zone:') && ![...want.keys()].some(z => st(z).lk === k)) { e.loopOff(k, t, .15); if (!L.quiet) elecSfx(game, 'off', { x: L.x }); }
  for (const [zn, v] of want) {
    const s = st(zn); s.lk ??= 'zone:' + Math.random(); elecLoop(e, s.lk, 'floor', v, t, { fadeIn: .03 }); const L = e.loops.get(s.lk); if (L) { L.x = zn.x; L.quiet = zn.t < zn.warn + zn.dur - .1; }
    s.crk = (s.crk ?? 0) - dt; if (s.crk <= 0) { s.crk = rnd(...(E.sets.floor[sel.elec.floor]?.crackle ?? E.crackle)); elecSfx(game, 'tick', { x: zn.x, vol: E.crackleVol }); }   // 고리 위에 띄엄띄엄 '지직' (윙 소리만으론 전기 맛이 약함)
  }
  // ---- 쇠창살 예고 '틱틱'
  for (const tr of game.traps ?? []) {
    if (!(tr instanceof ShockGrate) || tr.ph !== 'warn' || Math.abs(tr.x - game.camX) > (game.viewHalf ?? 9) + 4) continue;
    const s = st(tr); s.tickT = (s.tickT ?? 0) - dt;
    if (s.tickT <= 0) { s.tickT = rnd(...E.grateTick); elecSfx(game, 'tick', { x: tr.x }); }
  }
  // ---- 여왕 전기 철구: 휘두름·던지기 '부웅-지직', 돌리기 고리, 격노 과부하
  for (const q of game.enemies) {
    if (q.type !== 'queen' || q.dead) continue;
    const s = st(q), at = q.attack, key = 'flail:' + sid(q);
    if (q.qRage && !s.rage) { s.rage = true; elecSfx(game, 'overload', { x: q.x }); }
    const ph = at ? q.attackPhase?.() : null, akey = at?.key;
    if (at !== s.at) { s.at = at; s.swung = false; }
    if (at && !s.swung && ph === 'active' && (akey === 'qnSwing' || akey === 'qnGrab' || akey === 'qnSpin')) { s.swung = true; elecSfx(game, 'swing', { x: q.x }); }
    if (akey === 'qnSpin' && ph === 'active') elecLoop(e, key, 'flail', farK(game, q.x), t, { fadeIn: .1 });
    else if (e.loops.has(key)) e.loopOff(key, t, .25);
  }
  // ---- 감전 (원인이 무엇이든: shockT가 새로 생김)
  const hero = game.player;
  for (const a of game.actors) {
    const s = st(a), sh = (a.shockT ?? 0) > 0;
    if (sh && !s.sh) {
      if (a === hero) { if (elecSfx(game, 'heroHit')) { log('heroShock'); heroVoice(e, t); s.heroLoop = true; } }
      else if (Math.abs(a.x - game.camX) < (game.viewHalf ?? 9) + 3 && t - (e.last.enemyZap ?? -1) > E.enemyGap) { e.last.enemyZap = t; elecSfx(game, 'enemyHit', { x: a.x }); }
    }
    s.sh = sh;
  }
  // 주인공 지글 고리: 감전(shockT) 또는 감전으로 생긴 경직이 끝날 때까지
  const hs = st(hero), stunned = hero && !hero.dead && ((hero.shockT ?? 0) > 0 || (hs.heroLoop && hero.state === 'hurt' && (hero.hitstun ?? 0) > 0) || (hero.ncStunT ?? 0) > 0 && (hero.shockT ?? 0) > 0);
  if (hs.heroLoop && stunned) elecLoop(e, 'hero', 'hero', 1, t, { trem: E.tremolo, fadeIn: .02 });
  else if (hs.heroLoop) { hs.heroLoop = false; e.loopOff('hero', t, .08); log('heroShockEnd'); }
}
function spinOn(e, key, t, r, k, k0) {
  if (sel.gun[k0] === 'synth') {
    e.loopOn(key, null, { t, vol: G.spin.vol * k * 1.4, synth: (en, out, tt, L) => spinSynth(en, out, tt, r, L), fadeIn: .1 });
  } else e.loopOn(key, G.spin.file, { t, vol: G.spin.vol * k * (k0 === 'cannon' ? 1.2 : 1), rate: G.spin.low * r, fadeIn: .12 });
  e.loopRate(key, r, t, G.spin.up / 3);
}
// 합성 총열 '위잉': 톱니 + 띠 통과, 배속으로 높이를 올리고 내림
function spinSynth(e, out, t, r, L) {
  const c = e.ctx, o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
  o.type = 'sawtooth'; o2.type = 'triangle'; f.type = 'bandpass'; f.Q.value = 2; g.gain.value = .35;
  const base = 110 * r;
  o.frequency.setValueAtTime(base * G.spin.low, t); o2.frequency.setValueAtTime(base * 2.01 * G.spin.low, t); f.frequency.setValueAtTime(700 * r, t);
  o.connect(f); o2.connect(f); f.connect(g); g.connect(out); o.start(t); o2.start(t);
  if (L) L.rate = (rate, tt, tc) => { o.frequency.setTargetAtTime(base * rate, tt, tc); o2.frequency.setTargetAtTime(base * 2.01 * rate, tt, tc); };
  return [end => { o.stop(end); o2.stop(end); }];
}

// ---------------------------------------------------------------- 무기방 '들어 보기' (지금 고른 후보로 장면 하나)
export function auditionGun(game, kind = 'gun') { const e = live(); if (!e) return; log('aud:' + kind); scene(e, kind, e.ctx.currentTime + .05, game); }
export function auditionElec(game, kind = 'elec') { const e = live(); if (!e) return; log('aud:' + kind); scene(e, kind, e.ctx.currentTime + .05, game); }
// 장면: 'rivet' 'mg' 'cannon' 'impact' 'floor' 'bomb' 'hero' 'flail' 또는 묶음 'gun'·'elec'. 실제 게임과 같은 간격으로 예약
function scene(e, name, t0, game, modeOver = null) {
  const gm = k => modeOver?.[k] ?? sel.gun[k], em = k => modeOver?.[k] ?? sel.elec[k];
  const shot = (k0, kind, t, owner) => { const m = gm(k0); if (m && m !== 'old') playGun(e, kind, k0, m, 1, { owner }, t); else if (k0 !== 'impact') oldGun(e, kind, t); };
  const at = (t, fn) => { if (e.ctx instanceof (globalThis.OfflineAudioContext || Function)) fn(t); else setTimeout(() => fn(e.ctx.currentTime), Math.max(0, (t - e.ctx.currentTime) * 1000)); };
  let t = t0;
  const run = list => { for (const n of list) { t = sceneOne(n, t); t += .5; } };
  const owner = { id: 'aud' + Math.random() };
  function sceneOne(n, t) {
    if (n === 'rivet') { for (let i = 0; i < 3; i++) at(t + i * .14, tt => shot('rivet', 'rivet', tt)); return t + .7; }
    if (n === 'mg' || n === 'cannon') {
      const boss = n === 'cannon', r = boss ? G.spin.bossRate : 1, start = boss ? .9 : .65, dur = boss ? 1.7 : 1.1, gap = boss ? .07 : .075, key = 'aud:' + n;
      if (gm(n) !== 'old') at(t, tt => spinOn(e, key, tt, r, 1, n));
      const o = {};
      for (let s = 0; s * gap < dur; s++) at(t + start + s * gap, tt => { shot(n, n, tt, o); if (n === 'mg' && Math.random() < G.casingChance) shot('impact', 'casing', tt); if (s % 3 === 0) shot('impact', s % 2 ? 'metal' : 'ground', tt + .05); });
      at(t + start + dur, tt => { for (const [k, L] of e.loops) if (k.startsWith('fire:')) e.loopOff(k, tt, .06); if (e.loops.has(key)) { e.loopRate(key, G.spin.low * r, tt, G.spin.down / 3); e.loopOff(key, tt + .1, G.spin.down * .8); } });
      return t + start + dur + G.spin.down + .2;
    }
    if (n === 'plasma') {   // [plasma] 동료 연발(3발) 두 번 → 차지 포 한 방. 'old'면 리벳총 소리
      const o = sel.gun.rivet, pshot = (tt, big) => { const m = gm('plasma'); if (m && m !== 'old') playGun(e, 'plasma', 'plasma', m, 1, { big }, tt); else if (o && o !== 'old') playGun(e, 'rivet', 'rivet', o, 1, {}, tt); else oldGun(e, 'rivet', tt); };
      for (let b = 0; b < 2; b++) for (let i = 0; i < 3; i++) at(t + b * .7 + i * .11, tt => pshot(tt, false));
      at(t + 1.6, tt => pshot(tt, true));
      return t + 2.6;
    }
    if (n === 'impact') { ['metal', 'ground', 'metal', 'casing', 'ground'].forEach((k, i) => at(t + i * .3, tt => shot('impact', k, tt))); return t + 1.6; }
    const em0 = em(n === 'floor' ? 'floor' : n); if (!em0 || em0 === 'old') return t;
    const play = (kind, tt) => playElec(e, kind, ELEC_KIND[kind], em(ELEC_KIND[kind]), 1, tt);
    const crk = (a, b, fm) => { if (!fm || fm === 'old') return; for (let x = a; x < b; x += rnd(...(E.sets.floor[fm]?.crackle ?? E.crackle))) at(x, tt => playElec(e, 'tick', 'floor', fm, E.crackleVol, tt)); };
    if (n === 'floor') {
      for (let i = 0; i < 4; i++) at(t + i * .2, tt => play('tick', tt));   // 쇠창살 예고
      at(t + .9, tt => { play('zap', tt); elecLoopM(e, 'aud:floor', 'floor', em0, tt); });
      crk(t + 1.0, t + 2.9, em0);
      at(t + 2.9, tt => { e.loopOff('aud:floor', tt, .15); play('off', tt); });
      return t + 3.2;
    }
    if (n === 'bomb') { at(t, tt => play('bomb', tt)); at(t + .02, tt => elecLoopM(e, 'aud:bomb', 'floor', em('floor'), tt)); crk(t + .3, t + 1.6, em('floor')); at(t + 1.6, tt => { e.loopOff('aud:bomb', tt, .15); play('off', tt); }); return t + 1.9; }
    if (n === 'hero') {
      at(t, tt => { play('heroHit', tt); heroVoice(e, tt, true); elecLoopM(e, 'aud:hero', 'hero', em0, tt, { trem: E.tremolo, fadeIn: .02 }); });
      at(t + 1.1, tt => e.loopOff('aud:hero', tt, .08));   // 경직 1.1초 (전기 바닥 기본 stun)
      return t + 1.4;
    }
    if (n === 'flail') {
      at(t, tt => play('swing', tt));
      at(t + 1.1, tt => elecLoopM(e, 'aud:flail', 'flail', em0, tt, { fadeIn: .1 })); at(t + 2.6, tt => e.loopOff('aud:flail', tt, .25));
      at(t + 3.0, tt => play('slam', tt));
      return t + 3.8;
    }
    return t;
  }
  if (name === 'gun') run(['rivet', 'mg', 'cannon', 'impact']);
  else if (name === 'elec') run(['floor', 'bomb', 'hero', 'flail']);
  else run([name]);
  return t;
}
// 고른 모드를 잠깐 바꿔 고리 켜기 (미리 듣기 렌더용)
function elecLoopM(e, key, k0, m, t, opt) { const o = sel.elec[k0]; sel.elec[k0] = m; elecLoop(e, key, k0, 1, t, opt); sel.elec[k0] = o; }
// 예전 총소리 (미리 듣기 '_current'용 — 게임에선 부른 쪽이 sfx.js 합성음을 냄): 리벳·기관총 '쨍'(clang), 보스 'shot'
function oldGun(e, kind, t) {
  const d = e.voice('gun', G.maxVoices, t, .5, e.gunBus);
  if (kind === 'cannon') { e.nz(t, .4, { f0: 4000, f1: 150, peak: 1, dest: d }); e.tone(t, .3, { f0: 140, f1: 35, peak: .9, dest: d }); }
  else if (kind === 'rivet' || Math.random() < .3) { e.tone(t, .25, { wave: 'square', f0: 900, f1: 600, peak: .2, dest: d }); e.tone(t, .2, { wave: 'square', f0: 1350, f1: 1200, peak: .12, dest: d }); }
}

// ---------------------------------------------------------------- 미리 듣기 렌더 (테스트·사용자 검사용 파일): OfflineAudioContext로 장면 하나를 그려 Float32Array로
export async function renderPreview(name, modes, { dur = 4, rate = 44100, base = BASE } = {}) {
  const oc = new OfflineAudioContext(1, Math.ceil(dur * rate), rate);
  const nb = oc.createBuffer(1, rate, rate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const en = new Eng(oc, oc.destination, nb);
  await en.load([...allFiles(), ...Object.values(FILE_SFX).filter(v => v?.files).flatMap(v => v.files).filter(f => f.startsWith('kiai/barrett_hurt'))], base);
  const saved = { ...sel.gun }, savedE = { ...sel.elec };
  Object.assign(sel.gun, modes); Object.assign(sel.elec, modes);
  try { scene(en, name, .2, null, modes); } finally { Object.assign(sel.gun, saved); Object.assign(sel.elec, savedE); }
  const buf = await oc.startRendering();
  return buf.getChannelData(0);
}
