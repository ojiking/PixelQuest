// 비명 장치: 적이 상황에 맞는 비명을 지름 (과장된 B급 호러). 수치는 config.js SCREAM.
// 비명 재료(config.js SCREAM.pools)를 상황·적 종류에 따라 다르게 틀어 여러 목소리로 씀:
//   pain(맞음: 앞부분만 짧게) · death(단말마) · sever(팔다리 잘림: 높게) · headOff(머리 날아감: 뚝 끊기고 꾸르륵)
//   burn(불붙어 패닉: 떨리는 비명 반복) · fall(낭떠러지: 음이 떨어지며 멀어짐) · boss(보스 최후: 아주 낮고 길게)
// 소리는 sfx.js의 같은 출력(M 키 음소거 따라감)으로 냄
import { SCREAM, NIGHTCLUB_FOES } from './config.js';   // [ncfoes] 웃음 목소리 수치
import { audioOut } from './sfx.js';

// 2026-12-01 사용자 승인: 기본 = 켬. 저장 키를 pq_scream2로 바꿔 시험 때 '끔'으로 저장된 값은 무시 (무기방 ; 키로 끄면 저장)
const KEY = 'pq_scream2';
const saved = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
let on = saved();
export function screamOn() { return on; }
export function setScreamOn(v, save = false) { on = !!v; if (save) try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* 저장 불가 */ } if (on) loadScreams(); }
export function restoreScream() { on = saved(); }

const bufs = {};          // 파일 → AudioBuffer ('loading' = 불러오는 중)
let live = [];            // 울리고 있는 비명 { end, src, g }
export function loadScreams() {
  const o = audioOut(); if (!o) return;
  for (const f of new Set(Object.values(SCREAM.pools).flat())) {
    if (bufs[f]) continue;
    bufs[f] = 'loading';
    fetch('audio/sfx/' + f).then(r => r.arrayBuffer()).then(a => o.ctx.decodeAudioData(a)).then(b => { bufs[f] = b; }).catch(() => { delete bufs[f]; });
  }
}
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { if (on) loadScreams(); }, { passive: true });

const rnd = (a, b) => a + Math.random() * (b - a);
// 적 한 명의 목소리 높이 (태어날 때 한 번 정해 둠)
function voiceOf(a) {
  if (a.screamVoice == null) a.screamVoice = (SCREAM.voice[a.type] ?? 1) * rnd(.92, 1.08);
  return a.screamVoice;
}

// 비명 한 번. kind = pain / death / sever / headOff / burn / fall / boss. 냈으면 비명 길이(초), 못 냈으면 0
export function scream(kind, a, force = false) {
  if (!on && !force) return 0;
  const o = audioOut(); if (!o) return 0;
  const S = SCREAM[kind]; if (!S) return 0;
  if (S.chance != null && Math.random() > S.chance) return 0;
  const { ctx } = o, now = ctx.currentTime;
  live = live.filter(v => v.end > now);
  // 한 적은 잠깐 동안 한 번만 (단, 머리 날아감·추락·보스 최후는 앞 비명을 끊고 냄)
  const urgent = kind === 'headOff' || kind === 'fall' || kind === 'boss';
  if (a && !urgent && a.screamAt != null && now - a.screamAt < SCREAM.actorGap) return 0;
  if (a && urgent && a.screamNode) { try { a.screamNode.g.gain.setTargetAtTime(0, now, .01); a.screamNode.src.stop(now + .05); } catch { /* 이미 끝남 */ } }
  if (live.length >= SCREAM.max && !urgent) return 0;
  const pool = SCREAM.pools[S.pool] ?? SCREAM.pools.all;
  const f = pool[Math.floor(Math.random() * pool.length)], b = bufs[f];
  if (!b || b === 'loading') { if (!b) loadScreams(); return 0; }

  const rate = (S.rate ?? 1) * (a ? voiceOf(a) : 1) * (1 + rnd(-1, 1) * SCREAM.jitter);
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = b; src.playbackRate.value = rate;
  let dest = g, len = b.duration / rate;
  const vol = SCREAM.vol * (S.vol ?? 1);
  g.gain.value = vol;
  if (S.len && kind !== 'headOff') {   // 앞에서부터 일부만 쓰고 끝을 줄임 (맞음 '억!'·단말마·팔다리 잘림)
    len = Math.min(len, rnd(S.len[0], S.len[1]));
    const fd = Math.min(SCREAM.endFade, len * .4);
    g.gain.setValueAtTime(vol, now + len - fd); g.gain.linearRampToValueAtTime(0, now + len);
  }
  if (kind === 'headOff') {   // 비명이 뚝 끊김 → 목에서 꾸르륵
    len = rnd(S.cut[0], S.cut[1]);
    g.gain.setValueAtTime(vol, now + len - .008); g.gain.linearRampToValueAtTime(0, now + len);
    gurgle(o, now + len + .03, rnd(S.gurgle[0], S.gurgle[1]), S.gurgleVol * SCREAM.vol);
  } else if (kind === 'burn') {   // 떨리는 비명 (재생 속도를 빠르게 흔듦)
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = S.vibrato * rnd(.85, 1.15); lg.gain.value = rate * S.depth;
    lfo.connect(lg); lg.connect(src.playbackRate); lfo.start(now); lfo.stop(now + len + .1);
  } else if (kind === 'fall') {   // 낭떠러지: 음이 뚝 떨어지며 작아지고 먹먹해짐 (멀어지는 느낌)
    len = b.duration / (rate * (1 - S.drop * .5));
    src.playbackRate.setValueAtTime(rate, now); src.playbackRate.linearRampToValueAtTime(rate * (1 - S.drop), now + len);
    g.gain.setValueAtTime(vol, now); g.gain.linearRampToValueAtTime(vol * .15, now + len);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(6000, now); lp.frequency.exponentialRampToValueAtTime(700, now + len);
    g.connect(lp); dest = lp;
  }
  src.connect(g); dest.connect(o.dest);
  src.start(now); src.stop(now + len + .05);
  const node = { end: now + len, src, g };
  live.push(node);
  if (a) { a.screamAt = now; a.screamNode = node; }
  window.__screamLog?.push({ kind, f, len });   // 테스트용 기록 (tools/tests/scream.js)
  return len;
}

// 목에서 꾸르륵: 좁은 대역의 잡음 방울을 불규칙하게 (점점 약해짐)
function gurgle(o, t0, dur, vol) {
  const { ctx, noise } = o; if (!noise) return;
  let t = t0;
  while (t < t0 + dur) {
    const k = 1 - (t - t0) / dur, d = rnd(.035, .09);
    const s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; bp.type = 'bandpass'; bp.Q.value = rnd(6, 12);
    const f = rnd(220, 650); bp.frequency.setValueAtTime(f, t); bp.frequency.linearRampToValueAtTime(f * rnd(1.3, 1.8), t + d);   // 방울이 터지며 음이 살짝 올라감
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * k * rnd(.6, 1.2) * 3, t + .008); g.gain.exponentialRampToValueAtTime(.0005, t + d);
    s.connect(bp); bp.connect(g); g.connect(o.dest);
    s.start(t, Math.random() * Math.max(0, noise.duration - d - .01)); s.stop(t + d + .02);
    t += d * rnd(.6, 1.4);
  }
}

// ================================================================ [ncfoes] 웃음 목소리 '오호호호호!!' (채찍 여전사 — 사용자 2026-12-03)
// 재료: NIGHTCLUB_FOES.laugh.files (audio/sfx/laugh/ 후보 녹음 — 있는 것만) → 없으면 도발 웃음 녹음(SCREAM.pools.laugh)을 높여서 → 그것도 없으면 합성 '호호호'
// 고르기(무기방 소리 탭 Shift+;, 저장 pq_laugh2): 기본 = 후보 1번(laugh.pick, 2026-12-03 사용자 승인) · '1'~'6' = 그 후보만 · 'auto' = 무작위 · 'off' = 끔
// 속도(무기방 버튼, 저장 pq_laugh_rate): 기본 laugh.rate 1.3배. 적마다 고정된 목소리 차이 ±laugh.vary
// 비명 장치(; 키)를 꺼도 웃음은 따로 (웃음만 끄려면 'off')
const LKEY = 'pq_laugh2', RKEY = 'pq_laugh_rate';
let laughMode = (() => { try { return localStorage.getItem(LKEY) || String(NIGHTCLUB_FOES.laugh.pick); } catch { return String(NIGHTCLUB_FOES.laugh.pick); } })();
let laughRate = (() => { try { return +localStorage.getItem(RKEY) || NIGHTCLUB_FOES.laugh.rate; } catch { return NIGHTCLUB_FOES.laugh.rate; } })();
export function getLaughRate() { return laughRate; }
export function cycleLaughRate() { const R = NIGHTCLUB_FOES.laugh.rates, i = R.indexOf(laughRate); laughRate = R[(i + 1) % R.length]; try { localStorage.setItem(RKEY, String(laughRate)); } catch { /* 저장 불가 */ } return laughRate; }
const lbufs = {};   // 파일 → AudioBuffer · 'loading' · 'missing'
let laughLive = [], laughAt = -9;
export function laughModes() { return [...NIGHTCLUB_FOES.laugh.files.map((_, i) => String(i + 1)), 'auto', 'off']; }
export function getLaughMode() { return laughMode; }
export function setLaughMode(m, save = false) { laughMode = m; if (save) try { localStorage.setItem(LKEY, m); } catch { /* 저장 불가 */ } loadLaughs(); }
export function laughLabel() { return laughMode === 'auto' ? '후보 무작위' : laughMode === 'off' ? '끔' : `후보 ${laughMode}번`; }
export function loadLaughs() {
  const o = audioOut(); if (!o) return;
  for (const f of [...NIGHTCLUB_FOES.laugh.files, ...(SCREAM.pools.laugh ?? [])]) {
    if (lbufs[f]) continue;
    lbufs[f] = 'loading';
    fetch('audio/sfx/' + f).then(r => { if (!r.ok) throw new Error('없음'); return r.arrayBuffer(); }).then(a => o.ctx.decodeAudioData(a)).then(b => { lbufs[f] = b; }).catch(() => { lbufs[f] = 'missing'; });
  }
}
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { if (laughMode !== 'off') loadLaughs(); }, { passive: true });
const ready = f => lbufs[f] && typeof lbufs[f] === 'object';
// [queen] 전용 웃음 파일 미리 불러오기 (보스가 나올 때 — 첫 웃음부터 녹음으로)
export function preloadLaugh(f) {
  const o = audioOut(); if (!o || lbufs[f]) return;
  lbufs[f] = 'loading';
  fetch('audio/sfx/' + f).then(r => { if (!r.ok) throw new Error('없음'); return r.arrayBuffer(); }).then(b => o.ctx.decodeAudioData(b)).then(b => { lbufs[f] = b; }).catch(() => { lbufs[f] = 'missing'; });
}
// 웃음 한 번 (a: 웃는 적, 없으면 무기방 시험). 냈으면 길이(초), 못 냈으면 0
export function laugh(a, force = false, opt = null) {   // opt: [queen] 보스 전용 목소리 {file, rate, vol} — 후보 고르기·속도 설정을 따르지 않음
  const L = NIGHTCLUB_FOES.laugh;
  if (laughMode === 'off' && !force) return 0;
  const o = audioOut(); if (!o) return 0;
  const { ctx } = o, now = ctx.currentTime;
  laughLive = laughLive.filter(v => v > now);
  if (!force) {
    if (now - laughAt < L.globalGap || laughLive.length >= L.max) return 0;
    if (a && a.laughAt != null && now - a.laughAt < L.gap) return 0;
  }
  loadLaughs();
  const voice = a ? (a.laughVoice ??= rnd(1 - L.vary, 1 + L.vary)) : 1;   // 적마다 고정된 작은 목소리 차이
  let f = null, rate = (opt?.rate ?? laughRate) * voice;
  if (opt?.file) { preloadLaugh(opt.file); f = opt.file; }
  else if (/^\d+$/.test(laughMode)) f = L.files[+laughMode - 1];
  else { const have = L.files.filter(ready); if (have.length) f = have[Math.floor(Math.random() * have.length)]; }
  if (f && !ready(f)) f = null;
  if (!f) { const t = (SCREAM.pools.laugh ?? []).filter(ready); if (t.length) { f = t[Math.floor(Math.random() * t.length)]; rate *= L.taunt; } }
  let len;
  if (f) {
    const b = lbufs[f], src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = b; src.playbackRate.value = rate; g.gain.value = opt?.vol ?? L.vol;
    len = b.duration / rate;
    src.connect(g); g.connect(o.dest); src.start(now); src.stop(now + len + .05);
  } else len = synthLaugh(o, now, rate, L);   // 녹음이 하나도 없음: 합성 '호호호'
  laughLive.push(now + len); laughAt = now;
  if (a) a.laughAt = now;
  window.__laughLog?.push({ f: f ?? 'synth', rate: +rate.toFixed(3), len: +len.toFixed(2) });   // 테스트용 기록 (tools/tests/nightclub_foes.js)
  return len;
}
// 합성 '호호호': 톱니파 성대음을 'ㅗ' 모음 두 공명(약 520·900Hz)에 통과, 짧은 숨 덩어리를 음이 조금씩 내려가며 여러 번
function synthLaugh(o, t0, voice, L) {
  const { ctx } = o, S = L.synth;
  for (let i = 0; i < S.pulses; i++) {
    const t = t0 + i * S.gap, f0 = S.f0 * voice * Math.pow(S.fall, i) * rnd(.97, 1.03);
    const osc = ctx.createOscillator(), g = ctx.createGain(), f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(), mix = ctx.createGain();
    osc.type = 'sawtooth'; osc.frequency.setValueAtTime(f0 * 1.08, t); osc.frequency.exponentialRampToValueAtTime(f0, t + S.dur);
    f1.type = 'bandpass'; f1.frequency.value = 520; f1.Q.value = 5; f2.type = 'bandpass'; f2.frequency.value = 900; f2.Q.value = 6;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(L.vol * .9, t + .015); g.gain.exponentialRampToValueAtTime(.0005, t + S.dur);
    osc.connect(f1); osc.connect(f2); f1.connect(mix); f2.connect(mix); mix.gain.value = 1.6; mix.connect(g); g.connect(o.dest);
    osc.start(t); osc.stop(t + S.dur + .02);
  }
  return S.pulses * S.gap + S.dur;
}
