// 합성 효과음 (WebAudio로 생성) + 녹음·생성 효과음 파일(audio/sfx/, config.js SFX_SAMPLES — 무기방에서 켜고 끔)
import { SFX_SAMPLES, SFX3, FILE_SFX, KIAI, WHIP_SFX, PROP_SFX, HERO_VO, SFX_LOAD } from './config.js';   // [herovo] HERO_VO   // [whipsfx] WHIP_SFX
let ctx = null, master = null, noiseBuf = null, sawNodes = null, engNodes = null, hitBus = null, bus3 = null, out3 = null;
let muted = false;
try { muted = localStorage.getItem('pixelquest_mute') === '1'; } catch { /* 저장 불가 */ }
let lastPlay = {};

// 소리 길(그래프) 만들기 — 실제 재생과 측정용 오프라인 렌더(renderSfx)가 똑같은 길을 쓰도록 함수로 분리
function buildChain(c, mute) {
  const m = c.createGain();
  m.gain.value = mute ? 0 : 0.55;
  // tap = 모든 소리가 모이는 마지막 지점 (스피커 직전). 테스트가 여기서 최종 출력 크기를 잼
  const tap = c.createGain(); tap.connect(c.destination);
  const comp = c.createDynamicsCompressor();
  m.connect(comp); comp.connect(tap);
  // 타격 전용 버스: 살짝 일그러뜨려(소프트 클리핑) 거칠고 크게 들리게 → 휴대폰 작은 스피커에서도 저음 '쿵'의 배음이 들림
  const shaper = c.createWaveShaper();
  shaper.curve = tanhCurve(2.6); shaper.oversample = '2x';
  const hb = c.createGain(); hb.gain.value = .9; hb.connect(shaper); shaper.connect(m);
  // 강화2(SOUNDS3) 전용 길: 마스터 압축기를 거치지 않음 (압축기가 잽과 마무리의 크기 차이를 눌러 없애던 문제)
  // 목소리별 음량 → b3 → 약한 일그러뜨림(큰 소리에만 배음) → 안전 리미터 → 마지막 부드러운 천장 → 출력
  const b3 = c.createGain(); b3.gain.value = 1;
  const sh3 = c.createWaveShaper(); sh3.curve = tanhCurve(SFX3.drive); sh3.oversample = '4x';
  const lim = c.createDynamicsCompressor();
  lim.threshold.value = SFX3.limit; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .09;
  const ceil = c.createWaveShaper(); ceil.curve = tanhCurve(1.2, .97);
  const o3 = c.createGain(); o3.gain.value = mute ? 0 : SFX3.out;
  b3.connect(sh3); sh3.connect(lim); lim.connect(ceil); ceil.connect(o3); o3.connect(tap);
  return { master: m, hitBus: hb, bus3: b3, out3: o3, tap };
}
// tanh 곡선 (drive = 일그러뜨림 세기, top = 최대 출력)
function tanhCurve(drive, top = 1) {
  const N = 2048, curve = new Float32Array(N);
  for (let i = 0; i < N; i++) { const x = i / (N - 1) * 2 - 1; curve[i] = top * Math.tanh(drive * x) / Math.tanh(drive); }
  return curve;
}
function makeNoise(c) {
  const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function init() {
  if (ctx) return true;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const ch = buildChain(ctx, muted);
    ({ master, hitBus, bus3, out3 } = ch);
    // 테스트용 (소리 크기·시작 시점 측정): master 자리에 최종 출력(tap)을 줌 — 강화2 타격음은 마스터 압축기를 거치지 않으므로 최종 출력에서 재야 함
    window.__sfx = { ctx, master: ch.tap, bus: master, out3 };
    noiseBuf = makeNoise(ctx);
    return true;
  } catch { return false; }
}

// ---------------- 파일 효과음 (config.js FILE_SFX): 사용자가 골라 준 녹음을 늘 씀 (생성 효과음 묶음과 달리 켜고 끄는 옵션 없음) ----------------
const fileBufs = {}, fileLast = {};
// [webpolish] 효과음은 필요한 것만 먼저 받음 (예전: 첫 입력에 183개 10 MB를 한꺼번에)
//  첫 입력 = 공통 + 지금 고른 기합 목소리·비명/GO 번호 / SFX_LOAD.later(불·톱 반복음) = SFX_LOAD.delay초 뒤 하나씩 /
//  고르지 않은 후보(다른 기합 목소리·다른 번호)는 처음 쓸 때·무기방에 들어갈 때만
function loadFiles(files) {
  if (!init()) return Promise.resolve();
  return Promise.all(files.map(f => {
    if (fileBufs[f]) return null;
    fileBufs[f] = 'loading';
    return fetch('audio/sfx/' + f).then(r => r.arrayBuffer()).then(a => ctx.decodeAudioData(a)).then(b => { b.__on = onsetOf(b); fileBufs[f] = b; }).catch(() => { delete fileBufs[f]; });
  }));
}
function wantNow(k) {
  if (SFX_LOAD.later.includes(k)) return false;
  let m = /^kiai_([a-z]+)_/.exec(k);
  if (m) return m[1] === kiaiV;
  m = /^vo_([a-z]+)(?:_(\d+))?$/.exec(k);
  if (m) { const v = voSaved(m[1]); return m[2] ? v === +m[2] : v === 'rand'; }
  return true;
}
let laterT = null;
function loadLater(i = 0) { const k = SFX_LOAD.later[i]; if (k) loadFiles(FILE_SFX[k]?.files ?? []).then(() => loadLater(i + 1)); }
function loadFileSfx(all = false) {
  if (!init()) return;
  for (const [k, d] of Object.entries(FILE_SFX)) if (all || wantNow(k)) loadFiles(d.files);
  if (all) loadLater();
  else if (!laterT) laterT = setTimeout(loadLater, SFX_LOAD.delay * 1000);
}
export function loadAllFileSfx() { loadFileSfx(true); }   // 무기방: 후보를 바로 들어 볼 수 있게 전부
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => loadFileSfx(), { once: true, passive: true });
// 소리가 '터지는' 시점(최대 크기의 절반에 처음 닿는 곳)에서 2ms 앞 — 타격음 녹음은 여기서부터 틀어 화면의 타격과 박자를 맞춤
function onsetOf(b) {
  const x = b.getChannelData(0); let pk = 0;
  for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > pk) pk = v; }
  for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > pk * .5) return Math.max(0, i / b.sampleRate - .002);
  return 0;
}
// 타격음 녹음: 켜져 있으면 타격·화염·샷건은 합성음 대신 녹음. 2026-12-01 사용자 승인 → 본 게임 기본 = 켬
// 저장 키를 pq_rechits2로 바꿔 시험 때 '끔'으로 저장된 값은 무시 (무기방 / 키로 끄면 저장 → 본 게임도 합성음)
const REC_KEY = 'pq_rechits2';
const savedRec = () => { try { return localStorage.getItem(REC_KEY) !== '0'; } catch { return true; } };
let recHits = savedRec();
export function recHitsOn() { return recHits; }
export function setRecHits(on, save = false) { recHits = !!on; if (save) try { localStorage.setItem(REC_KEY, on ? '1' : '0'); } catch { /* 저장 불가 */ } }
export function restoreRecHits() { recHits = savedRec(); }
export function recHit(name, volMul = 1) { return recHits && fileSfx(name, volMul); }
// 주인공 기합 목소리 (KIAI.voices 중 하나, '' = 끔). 2026-12-01 사용자 선택: Barrett → 본 게임 기본 (저장 키 pq_kiai2, 무기방 , 키로 바꾸면 저장)
const KIAI_KEY = 'pq_kiai2', savedKiai = () => { try { const v = localStorage.getItem(KIAI_KEY); return v == null ? KIAI.main : (v || null); } catch { return KIAI.main; } };
let kiaiV = savedKiai();
export function kiaiVoice() { return kiaiV; }
export function setKiaiVoice(v, save = false) { kiaiV = v || null; if (save) try { localStorage.setItem(KIAI_KEY, kiaiV || ''); } catch { /* 저장 불가 */ } }
export function restoreKiai() { kiaiV = savedKiai(); }
export function kiai(kind, volMul = 1) { return !!kiaiV && fileSfx(`kiai_${kiaiV}_${kind}`, volMul); }
// [herovo] 주인공 죽음 비명·GO 외침 (config.js HERO_VO): 고른 값 'rand' | 1~n | 'off', 저장 pq_vo3_<종류>
const voKey = k => `pq_vo3_${k}`;   // 2026-12-11 GO 9번으로 바꾸며 키를 다시 바꿈 (예전 저장값 무시)   // 2026-12-11 사용자가 번호를 고른 뒤 키를 바꿈 (예전 시험 저장값 무시)
const voSaved = k => { try { const v = localStorage.getItem(voKey(k)); return v == null ? HERO_VO.defaults[k] : (v === 'rand' || v === 'off' ? v : +v); } catch { return HERO_VO.defaults[k]; } };
export function heroVoMode(k) { return voSaved(k); }
export function setHeroVoMode(k, v) { try { localStorage.setItem(voKey(k), String(v)); } catch { /* 저장 불가 */ } }
export function heroVo(k, volMul = 1, force) {
  const m = force ?? voSaved(k);
  if (m === 'off' || !HERO_VO.kinds[k]) return false;
  return fileSfx(m === 'rand' ? `vo_${k}` : `vo_${k}_${m}`, volMul);
}
// 냈으면 true (아직 못 불러왔거나 소리가 꺼져 있으면 false → 부른 쪽이 합성음으로 대신)
export function fileSfx(name, volMul = 1) {
  const d = FILE_SFX[name];
  if (!d || muted || !ctx || ctx.state !== 'running') return false;
  const now = ctx.currentTime;
  if (fileLast[name] != null && now - fileLast[name] < (d.gap ?? .05)) return true;   // 거의 동시에 여러 번 → 하나만 (이미 난 것으로 침)
  const f = d.files[Math.floor(Math.random() * d.files.length)], b = fileBufs[f];
  if (!b || b === 'loading') { if (!b) loadFiles(d.files); return false; }
  fileLast[name] = now;
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = b; src.playbackRate.value = 1 + (Math.random() * 2 - 1) * (d.pitch ?? 0);
  g.gain.value = (d.vol ?? .9) * volMul;
  src.connect(g); g.connect(master);
  const off = d.punchIn ? b.__on ?? 0 : d.randomStart ? Math.random() * Math.max(0, b.duration - (d.dur ?? 0) - .05) : 0;
  src.start(now, off);
  if (d.dur) { g.gain.setValueAtTime(g.gain.value, now + d.dur * .7); g.gain.linearRampToValueAtTime(0, now + d.dur); src.stop(now + d.dur + .02); }   // dur: 이만큼만 틀고 끝을 줄임   // punchIn: 앞의 커지는 부분을 건너뛰고 '퍽'부터 (타격음 녹음)
  if (d.click) noise(now, .004, { type: 'highpass', f0: 3000, peak: d.click * volMul, attack: .0005, dest: master });   // 맞는 순간 아주 짧은 '탁' — 귀가 타격 시점을 바로 잡게
  if (d.thump) tone(now, .22, { f0: 90, f1: 30, peak: .8 * d.thump * volMul });   // 밑에 저음 '쿵'
  return true;
}

// ---------------- [whipsfx] 채찍 소리 (config.js WHIP_SFX, 무기방 소리 탭에서 고름) ----------------
// 모드: 'old' = 예전 합성 'swing'(부른 쪽이 그대로 냄) / 's1'~ = 파일 후보 / 'synth' = 새 합성 채찍
// 고른 값은 저장(pq_whip) → 본 게임에도. 저장값이 없으면 본 게임 = WHIP_SFX.gameDefault(후보1), 무기방 = WHIP_SFX.labDefault (저장 안 함)
const WHIP_KEY = 'pq_whip';
const savedWhip = () => { try { const v = localStorage.getItem(WHIP_KEY); return WHIP_SFX.modes.includes(v) ? v : null; } catch { return null; } };
let whipM = savedWhip() ?? WHIP_SFX.gameDefault;
const whipVoices = [];   // 지금 나는 채찍 소리 { g: 음량 노드, end: 끝나는 시각 }
let comboWait = [];      // 'combo' 후보: 휘두름 때 이미 '딱'까지 튼 것 — 곧 올 '딱' 호출은 건너뜀 (끝나는 시각 목록)
export function whipMode() { return whipM; }
export function whipLabel(m = whipM) { return WHIP_SFX.sets[m]?.name ?? WHIP_SFX.names[m] ?? m; }
export function setWhipMode(m, save = false) { whipM = WHIP_SFX.modes.includes(m) ? m : 'old'; if (save) try { localStorage.setItem(WHIP_KEY, whipM); } catch { /* 저장 불가 */ } }
export function restoreWhip() { whipM = savedWhip() ?? WHIP_SFX.gameDefault; }
export function labWhip() { whipM = savedWhip() ?? WHIP_SFX.labDefault; }   // 무기방 들어갈 때: 저장값, 없으면 시험 후보
export function whipOn() { return whipM !== 'old'; }
function peakOf(b) { const x = b.getChannelData(0); let pk = 0, at = 0; for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > pk) { pk = v; at = i; } } return at / b.sampleRate; }
// 목소리 하나 열기 (최대 개수를 넘으면: steal이면 가장 오래된 것을 끊고, 아니면 null)
function whipVoice(now, dur, steal) {
  for (let i = whipVoices.length - 1; i >= 0; i--) if (whipVoices[i].end <= now) whipVoices.splice(i, 1);
  if (whipVoices.length >= WHIP_SFX.maxVoices) {
    if (!steal) return null;
    const o = whipVoices.shift(); o.g.gain.cancelScheduledValues(now); o.g.gain.setValueAtTime(o.g.gain.value, now); o.g.gain.linearRampToValueAtTime(0, now + .015);
  }
  const g = ctx.createGain(); g.connect(master);
  whipVoices.push({ g, end: now + dur });
  return g;
}
// 파일 틀기: at = 파일 안에서 시작할 곳(초), when = 시작 시각
function whipFile(f, vol, rate, now, when, at, steal) {
  const b = fileBufs[f];
  if (!b || b === 'loading') { if (!b) loadFiles([f]); return false; }
  b.__pk ??= peakOf(b);
  at = Math.max(0, Math.min(b.duration - .02, typeof at === 'function' ? at(b) : at));
  const g = whipVoice(now, (when - now) + (b.duration - at) / rate, steal);
  if (!g) return true;
  const src = ctx.createBufferSource();
  src.buffer = b; src.playbackRate.value = rate; g.gain.value = vol;
  src.connect(g); src.start(when, at);
  return true;
}
// 합성 채찍: '휙' = 띠 통과 필터가 올라가는 잡음, '딱' = 아주 짧은 고음 잡음 터짐 + 작은 '틱' 음 + 살짝 중음 '팍'
function whipSynth(kind, vol, rate, now, steal) {
  if (kind === 'swing') {
    const L = WHIP_SFX.lead, g = whipVoice(now, L + .06, steal); if (!g) return true;
    noise(now, L, { type: 'bandpass', f0: 500 * rate, f1: 3800 * rate, q: 2.2, peak: .5 * vol, attack: L * .85, dest: g });   // 점점 커지며 높아지는 휘익
    noise(now + L * .5, L * .5, { type: 'highpass', f0: 2500 * rate, f1: 6000 * rate, peak: .18 * vol, attack: L * .4, dest: g });   // 끝으로 갈수록 날카로운 쉭
    return true;
  }
  const g = whipVoice(now, .2, steal); if (!g) return true;
  noise(now, .028, { type: 'highpass', f0: 4200 * rate, f1: 2600 * rate, peak: 1.1 * vol, attack: .0005, dest: g });   // 초음속 '딱'
  noise(now, .06, { type: 'bandpass', f0: 1800 * rate, f1: 900 * rate, q: 1.5, peak: .45 * vol, attack: .001, dest: g });   // '팍' 몸통
  tone(now, .008, { wave: 'square', f0: 2600 * rate, f1: 1300 * rate, peak: .3 * vol, attack: .0003, dest: g });   // 아주 짧은 '틱'
  return true;
}
// kind: 'swing'(예고 끝에서 WHIP_SFX.lead초 앞) / 'crack'(채찍 끝이 뻗는 순간). opt: { rate, vol, swingOnly }
// swingOnly(여왕 철구): '휘익-딱' 한 파일 후보는 '딱'까지 나므로 대신 합성 '휙'
// 냈으면(또는 새 소리를 쓰는 모드라 예전 소리를 낼 필요가 없으면) true, 'old' 모드면 false → 부른 쪽이 예전 합성 'swing'
export function whip(kind, opt = null) {
  if (whipM === 'old') return false;
  if (muted || !init() || ctx.state !== 'running') return true;
  const W = WHIP_SFX, now = ctx.currentTime, rate = (opt?.rate ?? 1) * (1 + (Math.random() * 2 - 1) * W.pitch), vm = opt?.vol ?? 1;
  const set = W.sets[whipM];
  if (whipM === 'synth' || !set) return whipSynth(kind, W.vol.synth * vm, rate, now, kind === 'crack');
  if (kind === 'swing') {
    // 휘두름(또는 '휘익-딱' 한 파일)의 가장 큰 곳이 lead초 뒤(= 타격 순간)에 오도록 앞을 잘라 틂
    const f = set.swing ?? (opt?.swingOnly ? null : set.combo), ok = f && whipFile(f, (set.swing ? W.vol.swing : W.vol.combo) * vm, rate, now, now, b => b.__pk - W.lead * rate, false);
    if (ok && !set.swing) comboWait.push(now + W.lead + .12);
    return ok || whipSynth(kind, W.vol.synth * vm, rate, now, false);   // 아직 못 불러왔으면 합성으로 대신
  }
  comboWait = comboWait.filter(t => t > now);
  if (!set.crack && comboWait.length) { comboWait.shift(); return true; }   // '휘익-딱' 파일이 이미 '딱'을 냄
  const f = set.crack ?? set.combo;
  const ok = f && whipFile(f, (set.crack ? W.vol.crack : W.vol.combo) * vm, rate, now, now, set.crack ? b => b.__on ?? 0 : b => b.__pk - .012, true);   // 연타 등 휘두름 없이 온 '딱': 한 파일 후보는 '딱' 바로 앞부터
  return ok || whipSynth(kind, W.vol.synth * vm, rate, now, true);
}
// 무기방 '들어 보기': 휘두름 + '딱' 한 번 (lead초 뒤 '딱')
export function whipTest() {
  if (whipM === 'old') { play('swing'); return; }
  unlockAudio(); loadFileSfx();
  whip('swing'); setTimeout(() => whip('crack'), WHIP_SFX.lead * 1000);
}

// 화염 스프레이 쏘는 동안 반복음 (FILE_SFX.flameLoop, 타격음 녹음이 켜져 있을 때). 켰으면 true — 아직 못 불러왔으면 false(부른 쪽이 예전 합성음)
let flameNodes = null;
export function flameLoop(on) {
  if (!ctx || ctx.state !== 'running') return false;
  const d = FILE_SFX.flameLoop, b = fileBufs[d.files[0]];
  if (on && !flameNodes) {
    if (muted || !recHits) return false;
    if (!b || b === 'loading') { if (!b) loadFiles(d.files); return false; }
    const src = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime;
    src.buffer = b; src.loop = true;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(d.vol, t + .04);   // 거의 바로 '쏴아'
    src.connect(g); g.connect(master); src.start(t, Math.random() * b.duration);   // 매번 다른 곳에서 시작 (같은 소리 반복 느낌 줄임)
    flameNodes = { src, g };
  } else if (!on && flameNodes) {
    const { src, g } = flameNodes, t = ctx.currentTime;
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + .12);
    src.stop(t + .15); flameNodes = null;
  }
  return !!flameNodes;
}

// 전기톱 녹음 (타격음 녹음이 켜져 있을 때): 도는 소리 반복 + 적에 닿아 있는 동안 갈리는 소리를 겹침. 켰으면 true — 못 불러왔으면 false(부른 쪽이 예전 합성 엔진음)
let sawRecNodes = null;
export function sawRec(on, grinding = false) {
  if (!ctx || ctx.state !== 'running') return false;
  const R = FILE_SFX.sawRun, G = FILE_SFX.sawGrind, br = fileBufs[R.files[0]], bg = fileBufs[G.files[0]];
  const t = ctx.currentTime;
  if (on && !sawRecNodes) {
    if (muted || !recHits) return false;
    if (!br || br === 'loading' || !bg || bg === 'loading') { loadFiles([...R.files, ...G.files]); return false; }
    const mk = (b, vol) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = vol; s.connect(g); g.connect(master); s.start(t, Math.random() * b.duration); return { s, g }; };
    const run = mk(br, 0), grind = mk(bg, 0);
    // '부릉!': 느리게(0.62배) 시작해 0.18초 만에 1.1배로 치솟았다가 1배로
    run.s.playbackRate.setValueAtTime(.62, t); run.s.playbackRate.linearRampToValueAtTime(1.1, t + .18); run.s.playbackRate.linearRampToValueAtTime(1, t + .32);
    run.g.gain.setValueAtTime(0, t); run.g.gain.linearRampToValueAtTime(R.vol * 1.25, t + .12); run.g.gain.linearRampToValueAtTime(R.vol, t + .35);
    sawRecNodes = { run, grind, grinding: false };
  } else if (!on && sawRecNodes) {
    const { run, grind } = sawRecNodes;   // '부우웅': 느려지며 작아짐
    for (const n of [run, grind]) { n.g.gain.cancelScheduledValues(t); n.g.gain.setValueAtTime(n.g.gain.value, t); n.g.gain.linearRampToValueAtTime(0, t + .3); n.s.stop(t + .32); }
    run.s.playbackRate.cancelScheduledValues(t); run.s.playbackRate.setValueAtTime(run.s.playbackRate.value, t); run.s.playbackRate.linearRampToValueAtTime(.5, t + .3);
    sawRecNodes = null;
  }
  if (sawRecNodes && sawRecNodes.grinding !== grinding) {   // 갈리는 소리: 닿으면 빠르게 커지고 떨어지면 줄어듦, 도는 소리는 살짝 눌림(엔진에 부하)
    const { run, grind } = sawRecNodes; sawRecNodes.grinding = grinding;
    grind.g.gain.cancelScheduledValues(t); grind.g.gain.setValueAtTime(grind.g.gain.value, t); grind.g.gain.linearRampToValueAtTime(grinding ? G.vol : 0, t + (grinding ? .04 : .15));
    run.s.playbackRate.cancelScheduledValues(t); run.s.playbackRate.setValueAtTime(run.s.playbackRate.value, t); run.s.playbackRate.linearRampToValueAtTime(grinding ? .9 : 1, t + .12);
  }
  return !!sawRecNodes;
}

// 캐딜락 톱날 윙윙 (k = 속도 비율 → 높이). 녹음을 못 불러왔으면 조용히
let whine = null;
export function bladeLoop(on, k = 0) {
  if (!ctx || ctx.state !== 'running') return;
  const d = FILE_SFX.sawWhine, b = fileBufs[d.files[0]], t = ctx.currentTime;
  if (on && !whine && !muted) {
    if (!b || b === 'loading') { loadFiles(d.files); return; }
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = true; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(d.vol, t + .4);
    s.connect(g); g.connect(master); s.start(t, Math.random() * b.duration); whine = { s, g };
  } else if (!on && whine) { const { s, g } = whine; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + .3); s.stop(t + .32); whine = null; }
  if (whine) whine.s.playbackRate.setTargetAtTime(1.15 + Math.max(0, Math.min(1.3, k)) * .35, t, .15);
}

// 다른 모듈(비명 장치 scream.js)이 같은 오디오 출력에 소리를 낼 때: 소리가 꺼져 있거나 아직 못 열었으면 null
export function audioOut() { return init() && !muted && ctx.state === 'running' ? { ctx, dest: master, noise: noiseBuf } : null; }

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
  if (out3) out3.gain.value = m ? 0 : SFX3.out;
  if (m) { sawLoop(false); engineLoop(false); flameLoop(false); sawRec(false); bladeLoop(false); }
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
// 타격음 세트: 0 = 예전(SOUNDS), 1 = 강화(SOUNDS2, 사용자 승인 2026-11-30 → 본 게임 기본값), 2 = 강화2(SOUNDS3, 무기방 시험용)
// 저장 키 pq_punchy: '0' 예전 / 그 밖(없음·'1'·'2') = 강화2 (2026-11-30 사용자 승인으로 기본값을 강화2로). 무기방의 [ 키 순환은 저장하지 않음
let soundSetN = readSet();
function readSet() { try { const v = localStorage.getItem('pq_punchy'); return v === '0' ? 0 : 2; } catch { return 2; } }
export function soundSet() { return soundSetN; }
export function setSoundSet(n, save = false) { soundSetN = n | 0; if (save) try { localStorage.setItem('pq_punchy', String(soundSetN)); } catch { /* 저장 불가 */ } }
export function punchyOn() { return soundSetN > 0; }
export function setPunchy(on, save = false) { setSoundSet(on ? 1 : 0, save); }
export function restorePunchy() { soundSetN = readSet(); }

// ---------------- 강화2 타격음 SOUNDS3 (2026-11-30, 무기방 시험용 — 수치는 config.js SFX3) ----------------
// 강화 타격음과 다른 점 (측정 근거는 docs/sfx_v3_report.md)
//  ① 강약 대비: 가벼운 타격(콤보 1·2타)은 짧고 작게 '탁', 마무리·넘어뜨리기·처치는 크고 길게 — 마스터 압축기를 거치지 않아 차이가 그대로 남음
//  ② 휴대폰 대응: 저음 '쿵'은 48Hz 아래로 내려가지 않고, 2·3배음(150~400Hz)을 같이 내서 작은 스피커에서도 '쿵'이 들림
//  ③ 연타 정리: 목소리마다 음량 노드를 따로 두고, 같은 순간 겹치면 버리거나 줄임 (hit3)
//  ④ 히트스톱 동기: 마무리는 2ms 안에 최대가 되는 '탁' + 멈칫(약 .1~.3초) 동안 이어지는 저역 꼬리
let vdest = null, voices = [], bigCurve = null;   // 지금 만드는 목소리의 음량 노드 / 울리고 있는 목소리 목록 / 큰 타격용 일그러뜨림 곡선
const D = () => ({ dest: vdest });
const fl = f => Math.max(SFX3.subMin, f);   // 저음 바닥 (휴대폰이 못 내는 초저음으로 떨어지지 않게)
// 저음 '쿵' + 배음: 기본음이 안 들리는 작은 스피커에서도 2·3배음으로 '쿵'이 들림 (뇌가 기본음을 채워 들음)
function thump(t, dur, f0, f1, peak, harm = .5) {
  tone(t, dur, { f0, f1: fl(f1), peak, attack: .001, ...D() });
  tone(t, dur * .7, { f0: f0 * 2, f1: fl(f1) * 2, peak: peak * harm, attack: .001, ...D() });
  tone(t, dur * .5, { f0: f0 * 3, f1: fl(f1) * 3, peak: peak * harm * .5, attack: .001, ...D() });
}
function snap(t, peak, f = 3500) {   // 맞는 순간 '탁': 1ms 안에 최대가 되는 아주 짧은 고음 잡음
  noise(t, .008, { type: 'highpass', f0: f, peak, attack: .0008, ...D() });
  noise(t, .022, { f0: f * .45, q: 1.4, peak: peak * .7, attack: .0008, ...D() });
}
function crack3(t, k, n, spread, f = 2400) {   // 뼈 '우직': 짧은 고음 잡음 여러 번
  for (let i = 0; i < n; i++) noise(t + i * spread * (0.6 + Math.random() * 0.8), .01, { f0: f + Math.random() * 2200, q: 6, peak: .4 * k, attack: .0008, ...D() });
}
function body(t, dur, f0, f1, peak) {   // 몸통 '퍽': 중음(150~600Hz) 사인 + 대역 잡음
  tone(t, dur, { f0, f1, peak, attack: .001, ...D() });
  noise(t, dur * .8, { f0: f0 * 2.2, f1: f1 * 1.5, q: 1.1, peak: peak * .8, attack: .001, ...D() });
}
function tail(t, dur, peak, f0 = 520) {   // 멈칫 동안 이어지는 묵직한 꼬리 (저역 잡음 웅~)
  noise(t, dur, { type: 'lowpass', f0, f1: 90, peak, attack: .006, ...D() });
}
function punch(t, k, dur = .08) {   // 큰 타격의 중음 '퍽' (300~900Hz): 휴대폰 스피커가 제일 잘 내는 대역에 무게를 실음
  noise(t, dur, { f0: 620, f1: 300, q: .9, peak: .55 * k, attack: .001, ...D() });
}
function splat(t, k, n = 4) {   // 살 '철퍽' 조각들
  for (let i = 0; i < n; i++) noise(t + i * .028, .03, { f0: 380 + Math.random() * 700, q: 4, peak: .32 * k, attack: .001, ...D() });
}
// 각 소리: (t, k = 세기, big = 마무리급인지)
const SOUNDS3 = {
  hit: (t, k, big) => { const r = jit();   // 주먹: 가벼우면 짧은 '탁', 마무리면 heavy
    if (big) return SOUNDS3.heavy(t, k, true);
    snap(t, .6 * k);
    body(t, SFX3.tailLight, 320 * r, 160, .5 * k);
    thump(t, SFX3.tailLight * 1.3, 150 * r, 95, .42 * k, .6); },
  heavy: (t, k, big = true) => { const r = jit();   // 묵직한 주먹·발·마무리: '탁' + 두 번 겹친 '쿵' + 멈칫 동안 꼬리
    if (!big) return SOUNDS3.hit(t, k, false);
    snap(t, .75 * k, 3000);
    body(t, .1, 360 * r, 120, .75 * k);
    punch(t, k);
    thump(t, .2 * k, 125 * r, 50, 1.0 * k, .9);
    thump(t + .018, .16 * k, 82 * r, 48, .6 * k, .8);
    tail(t + .02, SFX3.tailBig * k, .42 * k); },
  blunt: (t, k, big) => { const r = jit();   // 둔기: 나무·뼈 '딱' (공명하는 짧은 음) + 몸통
    noise(t, .03, { f0: 1700 * r, q: 8, peak: .5 * k, attack: .0008, ...D() });
    tone(t, .045, { wave: 'triangle', f0: 760 * r, f1: 620, peak: .35 * k, attack: .0008, ...D() });
    if (!big) { snap(t, .5 * k, 3200); body(t, SFX3.tailLight, 280 * r, 140, .45 * k); thump(t, SFX3.tailLight * 1.3, 140 * r, 90, .4 * k, .6); return; }
    SOUNDS3.heavy(t, k, true); crack3(t + .004, k, 3, .012); },
  cut: (t, k, big) => { const r = jit();   // 칼날: 쇳소리 '샥'(서로 안 어울리는 높은 음 둘) + 살 '철퍽'
    noise(t, .045, { type: 'highpass', f0: 4000, f1: 9000, peak: .5 * k, attack: .0008, ...D() });
    tone(t, .07, { wave: 'triangle', f0: 3100 * r, f1: 2600, peak: .1 * k, attack: .0008, ...D() });
    tone(t, .05, { wave: 'triangle', f0: 4350 * r, f1: 3900, peak: .07 * k, attack: .0008, ...D() });
    noise(t + .008, big ? .14 : .06, { type: 'lowpass', f0: 1000, f1: 230, peak: .55 * k, attack: .002, ...D() });
    if (!big) { thump(t, SFX3.tailLight * 1.2, 170 * r, 100, .32 * k, .6); return; }
    body(t, .08, 240 * r, 100, .5 * k);
    punch(t + .006, k * .8);
    thump(t, .18 * k, 115 * r, 50, .85 * k, .9);
    splat(t + .03, k, 4);
    tail(t + .02, SFX3.tailBig * k * .9, .34 * k); },
  crush: (t, k) => {   // 분쇄(콘크리트 블록·오함마·내려찍기): 묵직함 + 뼈 여러 번 + 으스러지는 잡음
    SOUNDS3.heavy(t, k * 1.05, true); crack3(t + .008, k, 5, .016);
    noise(t + .02, .16, { f0: 700, f1: 260, q: 2, peak: .45 * k, attack: .003, ...D() }); },
  kill: (t, k) => { const r = jit();   // 처치(부서짐): 가장 크고 길게 — 뼈 으스러짐 + 살 터짐 + 낮은 붐
    snap(t, .7 * k, 2800);
    crack3(t + .005, k, 6, .014);
    body(t, .12, 250 * r, 95, .7 * k);
    punch(t, k, .1);
    thump(t, .36 * k, 105 * r, 48, 1.0 * k, .9);
    splat(t + .035, k, 4);
    tail(t + .02, (SFX3.tailBig + .06) * k, .5 * k, 700); },
  slam: (t, k) => { const r = jit();   // 내동댕이: 바닥 '쿠웅' + 잔해 달그락
    snap(t, .55 * k, 2000);
    punch(t, k, .1);
    thump(t, .38 * k, 92 * r, 48, 1.0 * k, .9);
    noise(t, .34, { type: 'lowpass', f0: 1300, f1: 100, peak: .7 * k, attack: .002, ...D() });
    crack3(t + .03, k * .7, 4, .03, 1600); },
};
// 강화2 타격음 한 번 내기 (동시 발음 정리 포함). opt = { fin: 마무리 공격, kd: 넘어뜨림 } (combat.js applyHit에서 넘김)
function hit3(name, t, k, opt) {
  const P = SFX3.poly;
  const big = name === 'kill' || name === 'slam' || name === 'crush' || name === 'heavy' || !!(opt && (opt.fin || opt.kd));
  const prio = name === 'kill' || name === 'slam' ? 2 : big ? 1 : 0;
  voices = voices.filter(v => v.end > t);
  if (voices.some(v => v.name === name && Math.abs(t - v.t) < P.same)) return;   // 같은 순간 같은 소리(광역기로 여럿 맞음) → 하나만
  const recent = voices.filter(v => t - v.t < P.win);
  if (recent.length >= P.max && prio <= Math.max(...recent.map(v => v.prio))) return;   // 너무 많이 겹침 → 버림
  const duck = (v, to) => { v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(v.gain, t); v.g.gain.linearRampToValueAtTime(to, t + .012); v.gain = to; };
  for (const v of voices) {
    if (t - v.t < P.win) { if (v.prio < prio) duck(v, v.gain * P.duckPrev); }   // 거의 동시에 더 센 소리가 옴 → 앞 소리를 줄임 (맞는 순간 '탁'은 이미 났음)
    else duck(v, Math.min(v.gain, v.base * P.tailDuck));   // 앞 소리의 꼬리가 아직 울림 → 꼬리를 줄여 새 타격이 또렷하게
  }
  const n = recent.filter(v => v.prio >= prio).length;   // 거의 동시에 난 같거나 센 소리 위에 오면 작게
  const gain = (big ? SFX3.big : SFX3.light) * Math.max(P.minGain, P.duckNew ** n);
  const g = ctx.createGain(); g.gain.value = gain;
  if (big) {   // 큰 타격: 목소리 하나만 세게 일그러뜨려 저음의 배음을 만듦 (휴대폰 대응) → 음량은 bigTrim으로 되돌림
    const ws = ctx.createWaveShaper(), trim = ctx.createGain();
    ws.curve = bigCurve ??= tanhCurve(SFX3.bigDrive); ws.oversample = '2x'; trim.gain.value = SFX3.bigTrim;
    g.connect(ws); ws.connect(trim); trim.connect(bus3);
  } else g.connect(bus3);
  vdest = g;
  try { SOUNDS3[name](t, Math.max(SFX3.kMin, Math.min(SFX3.kMax, k)), big); } finally { vdest = null; }
  const end = t + (big ? SFX3.tailBig + .15 : SFX3.tailLight + .05);
  voices.push({ name, t, prio, g, gain, base: gain, end });
  // 다 울린 목소리의 음량 노드를 떼어 냄 (오래 싸워도 노드가 쌓이지 않게). 측정용 오프라인 렌더에서는 하지 않음
  if (!(typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext)) setTimeout(() => { try { g.disconnect(); } catch { /* 이미 떨어짐 */ } }, (end - t + .5) * 1000);
}

const PV = () => PROP_SFX.vol, PH = () => PROP_SFX.vol * PROP_SFX.hitVol, PB = () => PROP_SFX.vol * PROP_SFX.breakVol;   // [propsfx] 상자·드럼통 소리 음량 배수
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
  // [propsfx] 상자·드럼통 (2026-12-07 사용자 "박스나 드럼통을 타격할때와 박스가 부서질때의 효과음이 없어")
  woodHit: t => { const r = jit();   // 나무 상자 두드림 '똑딱': 짧은 나무 공명 두 음 + 마른 잡음
    tone(t, .07, { wave: 'triangle', f0: 230 * r, f1: 150 * r, peak: .38 * PH(), attack: .001 });
    tone(t, .045, { wave: 'triangle', f0: 560 * r, f1: 400 * r, peak: .16 * PH(), attack: .001 });
    noise(t, .05, { f0: 1500 * r, q: 2, peak: .45 * PH(), attack: .0008 });
    tone(t, .14, { f0: 110 * r, f1: 55, peak: .32 * PH() });   // 묵직한 '퍽' (상자 몸통)
    noise(t, .09, { type: 'lowpass', f0: 700, f1: 120, peak: .3 * PH(), attack: .002 }); },
  woodBreak: t => { const r = jit();   // 나무 상자 부서짐 '와지끈': 두드림 + 판자 쪼개지는 '빠직' 여러 번 + 쏟아지는 '와르르' + 낮은 '쿵'
    SOUNDS.woodHit(t);
    tone(t, .32, { f0: 75 * r, f1: 32, peak: .35 * PB() });   // 묵직한 '쿵' 하나 더 (부서지는 무게)
    for (let i = 0; i < 6; i++) noise(t + .01 + i * (.018 + Math.random() * .025), .025, { f0: 1400 + Math.random() * 2400, q: 3, peak: .42 * PB(), attack: .0008 });
    noise(t + .02, .32, { type: 'lowpass', f0: 1600 * r, f1: 150, peak: .5 * PB(), attack: .004 });
    tone(t, .2, { f0: 100 * r, f1: 42, peak: .5 * PB() });
    for (let i = 0; i < 4; i++) noise(t + .14 + i * .05 + Math.random() * .03, .03, { f0: 700 + Math.random() * 900, q: 4, peak: .18 * PB(), attack: .001 }); },   // 떨어지는 판자 달그락
  drumHit: t => { const r = jit();   // 빈 쇠 드럼통 '텅': 어울리지 않는 음 여럿(쇳소리) + 맞는 순간 '깡'
    tone(t, .38, { f0: 175 * r, f1: 160 * r, peak: .4 * PV(), attack: .001 });
    tone(t, .26, { f0: 420 * r, f1: 395 * r, peak: .16 * PV(), attack: .001 });
    tone(t, .18, { wave: 'triangle', f0: 760 * r, f1: 720 * r, peak: .09 * PV(), attack: .001 });
    noise(t, .03, { type: 'highpass', f0: 2600, peak: .32 * PV(), attack: .0005 });
    noise(t, .2, { f0: 900 * r, q: 4, peak: .14 * PV(), attack: .001 }); },
  hurt: t => { tone(t, .12, { wave: 'square', f0: 300, f1: 120, peak: .12 }); noise(t, .06, { f0: 1200, peak: .25 }); },
};

export function play(name, k = 1, onlyPunchy = false, opt = null) {   // opt: 강화2 타격음용 정보 { fin, kd }
  if (onlyPunchy && !soundSetN) return;   // 강화 타격음에만 있는 소리 (예: 처치 'kill')
  if (muted || !ctx || ctx.state !== 'running') return;
  trigger(soundSetN, name, ctx.currentTime, k, opt);
}
// 세트(set)에 맞는 소리를 now에 냄 — play()와 측정용 renderSfx()가 같이 씀
function trigger(set, name, now, k, opt) {
  if (set === 2 && SOUNDS3[name]) return hit3(name, now, k, opt);   // 강화2 합성 타격음
  if (set >= 1 && SOUNDS2[name]) {   // 강화 합성 타격음
    if (lastPlay['p:' + name] && now - lastPlay['p:' + name] < 0.03) return;
    lastPlay['p:' + name] = now;
    SOUNDS2[name](now, Math.max(.7, Math.min(1.45, k)));
    return;
  }
  if (!SOUNDS[name]) name = name === 'blunt' ? 'heavy' : name === 'kill' ? 'crush' : name === 'slam' ? 'heavy' : name;   // 예전 소리에 없는 이름은 비슷한 것으로
  if (!SOUNDS[name]) return;
  if (lastPlay[name] && now - lastPlay[name] < 0.035) return; // 같은 소리 겹침 제한
  lastPlay[name] = now;
  if (useSamples && SYNTH_TO_SAMPLE[name] && sample(SYNTH_TO_SAMPLE[name])) return;   // 새 효과음이 켜져 있으면 휘두름·쓰러짐은 녹음으로
  SOUNDS[name](now);
  if (name === 'jump' && useSamples) sample('heroHup');   // 점프할 때 가끔 '흡' (점프 소리는 주인공만 냄)
}

// 측정용: 소리들을 오프라인으로 렌더해 최종 출력 파형을 돌려줌 (tools/tests/sfx_measure.js). 본 게임 재생에는 영향 없음
// events = [{ name, t, k, opt }], set = 0 예전 / 1 강화 / 2 강화2. 실제와 같은 길(buildChain)을 거침
export async function renderSfx(events, { set = 1, dur = 1, rate = 48000 } = {}) {
  const oc = new OfflineAudioContext(1, Math.ceil(dur * rate), rate);
  const saved = { ctx, master, hitBus, bus3, out3, noiseBuf, lastPlay, voices };
  ctx = oc; ({ master, hitBus, bus3, out3 } = buildChain(oc, false)); noiseBuf = makeNoise(oc); lastPlay = {}; voices = [];
  try { for (const e of events) trigger(set, e.name, e.t ?? 0, e.k ?? 1, e.opt); }
  finally { ({ ctx, master, hitBus, bus3, out3, noiseBuf, lastPlay, voices } = saved); }
  return (await oc.startRendering()).getChannelData(0);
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
