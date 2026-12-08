// [robotpark] 뮤턴트 로봇 공장 놀이시설 함정 (레벨 기획 docs/level/robotpark/index.html 순서)
//  회전목마 휩쓸기(SweepArm)  — 회전목마 꼭대기에서 뻗은 긴 팔에 매달린 로봇 몸통이 부채꼴로 앞길을 쓸고 지나감 (전구 깜빡·쇳소리 예고, 길 앞쪽 끝은 안전, 뛰어넘기)
//  압착 프레스                — 육포 공장 고기 압착기(factory_traps.js MeatPress) 그대로, 바닥 컨베이어 끝 (컨베이어가 프레스 쪽으로 실어 감)
//  레일 낙하(RailDrop)        — 머리 위 코스터 레일의 몸통이 주인공 근처를 겨눔(그림자가 짙어짐) → 떨어져 박힘 → 감겨 올라감
//  코스터 열차(CoasterTrain)  — 길을 가로지르는 바닥 레일(z 방향)을 녹슨 열차가 질주 (경광등·레일 떨림 예고)
//  곤돌라 낙하(GondolaDrop)   — 관람차 곤돌라에서 드럼통·로봇 몸통이 떨어짐 (그림자 예고)
//  무인 범퍼카(BumperCars)    — 울타리 안에서 여러 대가 차례로 돌진 (전조등·불꽃·덜컹 예고)
// 적도 휘말림 — 함정으로 죽인 적은 고어 보너스(작은 노란 글씨: 탈선·회전·충돌·깔림, 압착은 공장 것). 주인공도 크게 다침
// 수치 config.js ROBOTPARK_TRAPS, 무기방 Home 키 = 시험 플레이 (테스트 tools/tests/robotpark_trial.js)
import { ROBOTPARK_TRAPS as T, ROBOTPARK as RP, LANE } from './config.js';
import { mat4, sign, rand } from './math.js';
import { applyHit } from './combat.js';
import { box, cyl } from './env.js';
import { makeTrap } from './factory_traps.js';
import { getModel } from './models.js';
import { vox, parkModel, torsoFill } from './robotpark_scene.js';

const M = mat4.create();
const C = T.color, PC = RP.color;
const log = (g, k) => { g.trapLog ??= {}; g.trapLog[k] = (g.trapLog[k] || 0) + 1; };   // 테스트·확인용 횟수 (tools/tests/robotpark_trial.js)
const onScreen = (g, x, pad = 3) => Math.abs(x - g.camX) < g.viewHalf + pad;
const canHit = a => !a.dead && !a.remove && !a.hidden && !a.grabbedBy && !a.impaled && a.state !== 'ko' && !a.neutral;
// 함정이 a를 침 — 적이 이걸로 죽으면 고어 보너스 (주인공·펄리수는 크게 다침, 보스는 덜)
function trapHit(g, trap, a, P, dir, gore, extra = {}) {
  const hero = a.team === 'hero', was = a.dead;
  const h = hero ? { dmg: P.dmg, knock: P.knock, launch: P.launch, sever: .3, hitstop: .1, shake: .3 }
    : { dmg: a.isBoss ? P.bossDmg : P.enemyDmg, knock: P.knock, launch: P.launch, sever: a.isBoss ? .3 : 2.5, hitstop: .06, shake: .2 };
  a.latchOn = hero ? a.latchOn : null;
  const ok = applyHit(g, a, { attacker: null, dir, zone: 'mid', knockdown: true, mode: 'crush', ...h, ...extra });
  if (ok && a.team === 'enemy' && !was && a.dead) { g.goreBonus(a, gore); log(g, trap.kind + 'Kill'); }
  if (ok) { log(g, trap.kind + (hero ? 'HitHero' : 'HitEnemy')); g.bleed?.(a.x, a.y + .8, a.z, dir, hero ? 14 : 24); }
  return ok;
}
function warnText(g, trap, x, y, z, text) {
  if (!onScreen(g, x, 0) || g.time - (trap.textT ?? -99) < T.textEvery) return;
  trap.textT = g.time;
  g.texts.add(x, y, z, text, 'back');
}
const flashTint = f => [C.beacon[0] * f + .1, C.beacon[1] * f + .05, C.beacon[2] * f + .03, -1];
const target = g => (g.player?.alive ? g.player : null);
const floorY = (g, x) => g.stage?.floorBase?.(x) ?? 0;   // [rplevels] 그 자리 바닥 높이 (지하 정비 터널·지하 범퍼카장 — 함정 높이는 이 위로 셈)

// ================================================================ 모델 (렌더러마다 한 번)
const cache = new WeakMap();
function mesh(r, key) {
  let m = cache.get(r); if (!m) { m = new Map(); cache.set(r, m); }
  if (!m.has(key)) m.set(key, BUILD[key](r));
  return m.get(key);
}
const hz = k => (k % 2 ? C.haz : C.hazDark);
// [dragoncoaster] 청룡열차 색 — 햇볕에 바랜 청록 비늘 (네온 금지, 흙빛 안의 탁한 청록)
const DC = { scale: [0x3e5a52, 0x466258, 0x36504a], belly: PC.cream, seat: PC.red, gold: PC.yellow, horn: 0x8a7e66, tooth: 0xc4b89c, mouth: 0x3a1c18 };
const scaleC = (x, y, z) => DC.scale[((x >> 1) + (y >> 1) * 2 + ((z + (y & 2)) >> 1)) % 3];
function carFill(g, isHead) {
  const W = Math.round(T.train.w / .1), D = Math.round(T.train.carLen / .1), w1 = W - 1, d1 = D - 1;
  box(g, 1, 0, 1, w1 - 1, 2, d1 - 1, C.dark);                                                // 바퀴 틀
  for (const z of [2, d1 - 3]) for (const x of [0, w1]) box(g, x, 0, z, x, 2, z + 2, 0x24201e); // 바퀴
  box(g, 0, 3, 0, w1, 9, d1, (x, y, z) => (y <= 4 ? DC.belly[(x + z) % 3] : y === 9 ? DC.gold[(x + z) % 2] : scaleC(x, y, z)));   // 차체 (배 띠 · 비늘 · 금테)
  box(g, 2, 6, 2, w1 - 2, 9, d1 - 2, -1);                                                    // 좌석 자리 파냄
  box(g, 2, 5, 2, w1 - 2, 5, d1 - 2, DC.seat[2]);                                            // 바닥
  for (const z0 of [Math.round(D * .18), Math.round(D * .58)]) {                              // 두 줄 좌석
    box(g, 3, 6, z0, w1 - 3, 7, z0 + 3, DC.seat[0]); box(g, 3, 8, z0, w1 - 3, 13, z0 + 1, (x, y) => (y === 13 ? DC.seat[2] : DC.seat[1]));
    box(g, 2, 14, z0 + 5, w1 - 2, 14, z0 + 5, C.steel);                                      // 안전바
  }
  if (!isHead) { box(g, 0, 9, d1, w1, 12, d1, (x, y) => scaleC(x, y, 0)); for (let x = 2; x < w1; x += 4) box(g, x, 13, d1 - 1, x + 1, 15, d1, DC.gold[0]); }   // 앞 등받이 + 등지느러미
  for (let z = 1; z < d1; z += 2) { g.set(0, 6 + (z % 4 ? 0 : 1), z, DC.gold[1]); g.set(w1, 6 + (z % 4 ? 0 : 1), z, DC.gold[1]); }   // 옆 금 비늘점
}
// 용머리: 칸 앞에서 목이 솟고(높이 ~3 m), 머리는 앞(+z)을 봄 — 두개골·눈썹뼈·뿔(뒤로 휨)·주둥이(콧구멍)·벌린 아래턱(이빨·붉은 입속)·금 갈기·늘어진 수염
//  (위에서 내려다보는 카메라라 앞에서 아가리·이빨이 보이게 머리를 높이 세움). 눈은 따로 빛나게 그림 (CoasterTrain.draw — HEAD_EYE)
function dragonHead(g) {
  const D = Math.round(T.train.carLen / .1), c = Math.round(T.train.w / .2) - .5;   // c = 가운데 x
  const X = (dx0, dx1) => [Math.round(c + dx0), Math.round(c + dx1)];
  const bx = (dx0, y0, z0, dx1, y1, z1, col) => { const [x0, x1] = X(dx0, dx1); box(g, x0, y0, D + z0, x1, y1, D + z1, col); };
  bx(-5.5, 9, -6, 5.5, 22, 0, scaleC);                                     // 목 (칸 앞에서 솟음)
  bx(-4.5, 9, 0, 4.5, 21, 2, (x, y, z) => DC.belly[(y + z) % 3]);          // 목 앞 배 비늘 (크림)
  bx(-6.5, 21, -3, 6.5, 29, 6, scaleC);                                    // 두개골
  bx(-6.5, 28, 3, -3.5, 30, 6, C.rust); bx(3.5, 28, 3, 6.5, 30, 6, C.rust); // 눈썹뼈 (녹)
  for (let z = 7; z <= 16; z++) { const k = (z - 7) / 9, hw = 5.5 - k * 1.5, top = Math.round(27 - k * 3);   // 주둥이 (앞으로 가늘어짐)
    bx(-hw, 20, z, hw, top, z, (x, y) => (y === top && (x + z) % 3 === 0 ? C.rust : scaleC(x, y, z))); }
  bx(-3, 23, 16, -1.5, 24, 16, DC.mouth); bx(1.5, 23, 16, 3, 24, 16, DC.mouth);   // 콧구멍
  bx(-5.5, 16, 6, 5.5, 19, 16, DC.mouth);                                  // 벌린 입속 (어둡고 붉음)
  for (let z = 4; z <= 15; z++) { const y = Math.round(16 - (z - 4) * .35);   // 아래턱 (앞으로 처짐 = 아가리를 벌림)
    bx(-5, y - 2, z, 5, y, z, (x, yy) => (yy === y - 2 ? DC.scale[2] : DC.belly[(x + z) % 3])); }
  for (let z = 7; z <= 16; z += 2) for (const sx of [-5, 5]) { bx(sx, 18, z, sx, 19, z, DC.tooth); }    // 위 이빨
  for (let z = 8; z <= 15; z += 2) for (const sx of [-4.5, 4.5]) { const y = Math.round(16 - (z - 4) * .35); bx(sx, y + 1, z, sx, y + 2, z, DC.tooth); }   // 아래 이빨
  bx(-1, 17, 15, 1, 19, 16, DC.tooth);                                     // 앞 송곳니
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 9; i++) bx(sx * (4.5 + i * .2), 29 + i, -2 - i, sx * (4.5 + i * .2) + 1, 30 + i, -1 - i, i > 6 ? C.rust : DC.horn);   // 뿔 (위·뒤로 휨)
    for (let i = 0; i < 10; i++) bx(sx * 6.5, 21 - i, 13 - i * .3, sx * 6.5, 22 - i, 14 - i * .3, DC.gold[i % 2]);   // 늘어진 수염
    bx(sx * 7, 22, -2, sx * 7, 27, 4, DC.gold[1]);                            // 볼 갈기판
  }
  for (let y = 10; y < 30; y += 3) bx(-1, y, -7 + (y - 10) * .25, 1, y + 2, -6 + (y - 10) * .25, DC.gold[(y / 3) % 2 | 0]);   // 목 뒤 금 갈기
}
const HEAD_EYE = { x: .62, y: 2.55, z: .55 };   // 눈 자리 (칸 앞 끝에서, m)
const BUILD = {
  boom: r => vox(r, .3, .3, 1, [.15, .15, 0], g => box(g, 0, 0, 0, 2, 2, 9, (x, y, z) => (z % 3 === 0 ? PC.yellow[1] : C.rust))),   // 길이 1 m (z) → 늘려 그림
  rope: r => vox(r, .1, 1, .1, [.05, 1, .05], g => { for (let y = 0; y < 10; y++) g.set(0, y, 0, y % 2 ? C.chain : C.dark); }),   // 길이 1 m (아래로) → 늘려 그림
  shadow: r => vox(r, 1, .02, 1, [.5, 0, .5], g => cyl(g, 'y', 5, 5, 5, 0, 0, 0x000000), .1, { jitter: 0 }),   // 반지름 .5 m → 늘려 그림
  mark: r => vox(r, 1, .02, 1, [.5, 0, .5], g => { for (let i = 0; i < 10; i++) for (let k = 0; k < 10; k++) { const d = Math.hypot(i - 4.5, k - 4.5); if (d > 4.2 && d < 5.1 && (i + k) % 2) g.set(i, 0, k, 0xffffff); } }, .1, { jitter: 0 }),
  gantry: r => vox(r, .4, .4, 12, [.2, .2, 6.4], g => { box(g, 0, 0, 0, 3, 3, 119, (x, y, z) => (y === 1 || y === 2) && x > 0 && x < 3 ? -2 : (z % 9 === 0 ? C.dark : C.rust)); }),
  // [dragoncoaster] 청룡열차 레일 한 토막 (길이 .6 m, z 방향 — 경사 따라 기울여 여러 번 그림). 원점 = 토막 가운데 바닥
  track: r => { const W = T.train.gauge; return vox(r, W + .6, .3, .6, [(W + .6) / 2, .1, .3], g => {
    const L = Math.round((W / 2 + .3 - W / 2) / .1), R = g.w - 1 - L;
    for (let z = 0; z < g.d; z++) {
      for (const x of [L, R]) { box(g, x - 1, 1, z, x + 1, 2, z, C.steel); g.set(x, 2, z, 0x8a847c); }   // 두 레일 (윗면 닳아 밝음)
      box(g, Math.floor(g.w / 2) - 1, 0, z, Math.floor(g.w / 2) + 1, 1, z, z % 3 ? C.dark : C.haz);    // 가운데 등뼈 (체인 홈)
    }
    for (const z of [1, 4]) box(g, 0, 0, z, g.w - 1, 0, z, z === 1 ? C.rust : C.dark);   // 침목
  }, .1); },
  // 레일 받침 기둥 (높이 1 m → 늘려 그림, 녹슨 격자)
  post: r => vox(r, .4, 1, .4, [.2, 0, .2], g => { box(g, 0, 0, 0, 3, 9, 3, (x, y, z) => ((x === 0 || x === 3) && (z === 0 || z === 3) ? C.rust : (y + x + z) % 4 ? -1 : C.dark)); }),
  // 청룡열차 한 칸 (바랜 청록 비늘 차체, 크림 배 띠, 붉은 좌석, 앞 등받이·안전바) — 원점 = 바닥 가운데, 앞 = +z
  car: r => { const Tr = T.train; return vox(r, Tr.w, 1.7, Tr.carLen, [Tr.w / 2, 0, Tr.carLen / 2], g => carFill(g, false)); },
  // 맨 앞 칸 = 용머리 (녹슨 뿔·이빨, 아가리 벌림) — 칸 앞(+z)으로 머리가 튀어나옴
  head: r => { const Tr = T.train; return vox(r, Tr.w, 4.0, Tr.carLen + 1.8, [Tr.w / 2, 0, Tr.carLen / 2], g => { carFill(g, true); dragonHead(g); }); },
  eye: r => vox(r, .2, .2, .1, [.1, .1, .05], g => { g.set(0, 0, 0, 0xffffff); g.set(1, 0, 0, 0xffffff); g.set(0, 1, 0, 0xffffff); g.set(1, 1, 0, 0xffffff); }),
  // 범퍼카 (바랜 빨강·크림, 검은 고무 테, 뒤에 전기 막대) — 원점 = 바닥 가운데, 앞 = +x
  bump: r => vox(r, 1.6, 2.2, 1.2, [.8, 0, .6], g => {
    box(g, 0, 0, 0, 15, 2, 11, (x, y) => (y === 1 ? 0x1e1c1a : 0x2c2a28));
    box(g, 1, 3, 1, 14, 5, 10, (x, y, z) => (x > 9 ? PC.cream[0] : PC.red[(x + z) % 2]));
    box(g, 2, 4, 3, 8, 5, 8, -1); box(g, 3, 3, 3, 7, 4, 8, 0x3a2a26);   // 빈 자리
    box(g, 1, 6, 2, 3, 8, 9, PC.red[1]);   // 등받이
    for (let y = 6; y < 22; y++) g.set(1, y, 6, y % 3 ? C.steel : C.dark);   // 전기 막대
  }),
  bumpLights: r => vox(r, .1, .1, .8, [0, 0, .4], g => { g.set(0, 0, 0, RP.color.bulb); g.set(0, 0, 7, RP.color.bulb); }),
  beacon: r => vox(r, .2, .2, .2, [.1, 0, .1], g => box(g, 0, 0, 0, 1, 1, 1, 0xffffff)),
  pole: r => vox(r, .2, 2.3, .2, [.1, 0, .1], g => box(g, 0, 0, 0, 1, 22, 1, (x, y) => hz(y >> 2))),
  hubcap: r => vox(r, 1.0, .6, 1.0, [.5, .3, .5], g => { cyl(g, 'y', 5, 5, 5, 0, 5, (x, y, z) => (y === 5 ? (Math.floor(Math.atan2(z - 5, x - 5) * 3) % 2 ? PC.yellow[1] : C.rust) : C.steel)); }),   // 회전목마 팔 축
};

// ================================================================ 회전목마 휩쓸기
export class SweepArm {
  constructor(o = {}) { const S = T.sweep; this.kind = 'sweep'; this.x = S.x; this.z = S.pz; this.t = o.t ?? 1; this.hit = new Set(); this.ang = S.ang0; this.hy = S.high; }
  get cycle() { const S = T.sweep; return S.idle + S.warn + S.sweep + S.back; }
  get phase() { const S = T.sweep, t = this.t; return t < S.idle ? 'idle' : t < S.idle + S.warn ? 'warn' : t < S.idle + S.warn + S.sweep ? 'sweep' : 'back'; }
  body() { const S = T.sweep; return [S.x + Math.sin(this.ang) * S.len, S.pz + Math.cos(this.ang) * S.len]; }
  update(dt, g) {
    const S = T.sweep, ph0 = this.phase;
    this.t = (this.t + dt) % this.cycle;
    const ph = this.phase, vis = onScreen(g, S.x, 10), t = this.t;
    const ease = u => u * u * (3 - 2 * u);
    if (ph === 'idle') { this.ang = S.ang0; this.hy = S.high; }
    else if (ph === 'warn') { this.ang = S.ang0; this.hy = S.high + (S.low - S.high) * ease(Math.min(1, (t - S.idle) / S.warn)); }
    else if (ph === 'sweep') { const u = (t - S.idle - S.warn) / S.sweep; this.ang = S.ang0 + (S.ang1 - S.ang0) * u; this.hy = S.low; }
    else { const u = (t - S.idle - S.warn - S.sweep) / S.back; this.hy = S.low + (S.high - S.low) * ease(Math.min(1, u * 3)); this.ang = S.ang1 + (S.ang0 - S.ang1) * ease(u); }
    g.carouselWarn = ph === 'warn';
    if (ph0 !== ph && vis) {
      if (ph === 'warn') { g.sfx?.('alarm'); g.sfx?.('clang'); log(g, 'sweepWarn'); const [bx, bz] = this.body(); warnText(g, this, bx + 2, 2.2, bz + 2, '회전목마'); }
      if (ph === 'sweep') { g.sfx?.('engine'); this.hit.clear(); }
    }
    if (ph !== 'sweep') return;
    const [bx, bz] = this.body();
    if (vis && Math.random() < dt * 20) g.debris.sparks(bx, this.hy + .2, bz, 0xffe0a0, 1, 2);
    for (const a of g.actors) {
      if (!canHit(a) || this.hit.has(a) || a.y > S.hitY || Math.hypot(a.x - bx, (a.z - bz) * 1.2) > S.hitR + (a.scale ?? 1) * .25) continue;
      this.hit.add(a);
      const dir = Math.cos(this.ang) > 0 ? 1 : -1;   // 쓸고 가는 방향 (팔이 도는 쪽)
      if (trapHit(g, this, a, S, dir, 'rpSpin')) { g.sfx?.('heavy'); g.sfx?.('clang'); }
    }
  }
  draw(r, g) {
    const S = T.sweep;
    if (!onScreen(g, S.x, 14)) return;
    const [bx, bz] = this.body(), hookY = this.hy + 1.15;
    mat4.identity(M); mat4.translate(M, S.x, S.y - .3, S.pz); r.drawMesh(mesh(r, 'hubcap'), M);
    mat4.identity(M); mat4.translate(M, S.x, S.y, S.pz); mat4.rotateY(M, this.ang); mat4.scale(M, 1, 1, S.len); r.drawMesh(mesh(r, 'boom'), M);
    mat4.identity(M); mat4.translate(M, bx, S.y, bz); mat4.scale(M, 1, S.y - hookY, 1); r.drawMesh(parkModel(r, 'chain'), M);
    mat4.identity(M); mat4.translate(M, bx, hookY, bz); mat4.rotateY(M, this.ang); mat4.rotateX(M, this.phase === 'sweep' ? -.25 : 0); r.drawMesh(parkModel(r, 'torso'), M);
    if (this.phase === 'warn' || this.phase === 'sweep') { const f = Math.floor(g.time * 10) % 2 ? 1 : .3; mat4.identity(M); mat4.translate(M, bx, S.y + .1, bz); r.drawMesh(mesh(r, 'beacon'), M, flashTint(f)); }
  }
}

// ================================================================ 레일 낙하
export class RailDrop {
  constructor(o) { const D = T.drop; this.kind = 'drop'; this.xc = o.x; this.x = o.x; this.z = -6.2; this.gx = o.x; this.tz = -6.2; this.y = D.railY - 1.4; this.st = 'wait'; this.t = rand(...D.wait); this.hit = new Set(); this.aimK = 0; }
  update(dt, g) {
    const D = T.drop, vis = onScreen(g, this.xc, 2), fy = this.fy = floorY(g, this.gx);   // [rplevels]
    this.t -= dt;
    if (this.st === 'wait') {
      this.gx += (this.xc - this.gx) * Math.min(1, dt * 2); this.tz += (-6.2 - this.tz) * Math.min(1, dt * 2);
      if (this.t <= 0 && vis) { const p = target(g); this.ax = Math.max(this.xc - D.range, Math.min(this.xc + D.range, p ? p.x + rand(-.6, .6) : this.xc)); this.az = Math.max(LANE.zMin + .3, Math.min(LANE.zMax - .3, p ? p.z + rand(-.4, .4) : rand(-2, 3))); this.st = 'aim'; this.t = D.aim; g.sfx?.('engine'); log(g, 'dropWarn'); warnText(g, this, this.ax, 2.6 + floorY(g, this.ax), this.az, '낙하'); }
    } else if (this.st === 'aim') {
      const k = Math.min(1, dt * 7); this.gx += (this.ax - this.gx) * k; this.tz += (this.az - this.tz) * k;
      this.aimK = 1 - this.t / D.aim;
      if (this.t <= 0) { this.st = 'fall'; this.t = D.fall; this.hit.clear(); g.sfx?.('clang'); }
    } else if (this.st === 'fall') {
      this.y = Math.max(0, (D.railY - 1.4) * (this.t / D.fall) ** 1.5);
      const land = this.t <= 0;
      for (const a of g.actors) {
        if (!canHit(a) || this.hit.has(a) || a.y - fy > this.y + 1.1 || Math.hypot(a.x - this.gx, (a.z - this.tz) * 1.2) > D.r + .2) continue;
        if (!land && this.y > 1.0) continue;
        this.hit.add(a);
        trapHit(g, this, a, D, sign(a.x - this.gx) || 1, 'rpCrush');
      }
      if (land) { this.y = 0; this.st = 'lie'; this.t = D.lie; if (vis) { g.sfx?.('crush'); g.sfx?.('heavy'); g.shake(.25); } g.debris.puff(this.gx, fy + .1, this.tz, [0xbdb6a6, 0x9c958a], 14, 3, .14, .5, -0.2); g.debris.sparks(this.gx, fy + .2, this.tz, 0xffe0a0, 8, 4); log(g, 'dropLand'); }
    } else if (this.st === 'lie') {
      for (const a of g.actors) if (!a.dead && !a.hidden && a.y - fy < 1 && Math.abs(a.x - this.gx) < .7 && Math.abs(a.z - this.tz) < .5) a.x = this.gx + (sign(a.x - this.gx) || 1) * .75;   // 박힌 몸통에 막힘
      if (this.t <= 0) { this.st = 'up'; this.t = D.up; }
    } else {
      this.y = (D.railY - 1.4) * (1 - this.t / D.up);
      if (this.t <= 0) { this.st = 'wait'; this.t = rand(...D.wait); this.y = D.railY - 1.4; this.aimK = 0; }
    }
  }
  draw(r, g) {
    const D = T.drop;
    if (!onScreen(g, this.xc, 6)) return;
    const fy = this.fy ?? floorY(g, this.gx), rY = D.railY + fy;   // [rplevels] 그 자리 바닥 기준
    mat4.identity(M); mat4.translate(M, this.gx, rY + .2, -.7); r.drawMesh(mesh(r, 'gantry'), M);
    mat4.identity(M); mat4.translate(M, this.gx, rY, this.tz); r.drawMesh(parkModel(r, 'trolley'), M);
    const hook = this.y + 1.15 + fy, rope = rY - hook;
    if (rope > .05) { mat4.identity(M); mat4.translate(M, this.gx, rY, this.tz); mat4.scale(M, 1, rope, 1); r.drawMesh(mesh(r, 'rope'), M); }
    mat4.identity(M); mat4.translate(M, this.gx, hook, this.tz); if (this.st === 'lie') mat4.rotateZ(M, .15); r.drawMesh(parkModel(r, 'torso'), M);
    if (this.st === 'aim' || this.st === 'fall') {
      const k = this.st === 'fall' ? .7 : .15 + this.aimK * .5, s = D.r * 2;
      mat4.identity(M); mat4.translate(M, this.gx, fy + .015, this.tz); mat4.scale(M, s, 1, s * .9); r.drawMesh(mesh(r, 'shadow'), M, null, 0, k);
      if (Math.floor(g.time * 9) % 2) { mat4.identity(M); mat4.translate(M, this.gx, fy + .01, this.tz); mat4.scale(M, s, 1, s * .9); r.drawMesh(mesh(r, 'mark'), M, flashTint(1)); }
    }
  }
}

// ================================================================ 코스터 열차 → [dragoncoaster] 청룡열차
// 사용자 2026-12-04 "이런 이상한 열차 말고, 청룡열차 같은게 막 내려와서 지나가면 더 멋질거 같은데 철로도 더 넓고 열차도 더 컸으면 해"
// 뒤쪽 높은 언덕 레일(꼭대기 y = H) → 꼭대기에서 덜컹덜컹 기어 넘다가(warn) → 내리꽂혀(run, 내려갈수록 빨라짐) 길을 가로질러 앞으로 빠져나감 → 화면 밖에서 다시 꼭대기 뒤로
// 레일은 z 방향, 높이 yAt(z). 칸 위치는 레일 길이(s)로 — 경사에서도 칸 간격이 그대로
const trackY = z => { const Tr = T.train; if (z <= Tr.crest) return Tr.H; if (z >= Tr.foot) return 0; return Tr.H * (1 + Math.cos(Math.PI * (z - Tr.crest) / (Tr.foot - Tr.crest))) / 2; };
let SZ = null;   // 레일 길이 표: [z, s]
function sTable() {
  if (SZ) return SZ; const Tr = T.train; SZ = []; let sAcc = 0, pz = Tr.z0, py = trackY(Tr.z0);
  for (let z = Tr.z0; z <= Tr.z1 + 6; z += .05) { const y = trackY(z); sAcc += Math.hypot(z - pz, y - py); SZ.push([z, sAcc]); pz = z; py = y; }
  return SZ;
}
const zOfS = s => { const t = sTable(); if (s <= 0) return t[0][0] + s; let lo = 0, hi = t.length - 1; if (s >= t[hi][1]) return t[hi][0] + (s - t[hi][1]); while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m][1] < s) lo = m; else hi = m; } const [z0, s0] = t[lo], [z1, s1] = t[hi]; return z0 + (z1 - z0) * (s - s0) / (s1 - s0 || 1); };
const sOfZ = z => { const t = sTable(); const i = Math.max(0, Math.min(t.length - 1, Math.round((z - t[0][0]) / .05))); return t[i][1]; };
const pitchAt = z => -Math.atan2(trackY(z + .05) - trackY(z - .05), .1);
// [dragoncoaster] 사용자 "철로도 위에서 아래로 내려오는 연출이 필요해" — 내리막 토막(crest~foot)은 꼭대기를 축으로 평소엔 위로 들려 있다가(ramp = 1, 끝이 수평) 열차가 오기 전에 쾅 내려옴(ramp = 0)
const rampMax = () => { const Tr = T.train; return Math.atan2(Tr.H, Tr.foot - Tr.crest); };
function rampPt(z, ramp) {   // 내리막 위 점 z의 (z, y, pitch) — 들린 각도만큼 꼭대기 축으로 돌림
  const Tr = T.train, y = trackY(z), p = pitchAt(z);
  if (z <= Tr.crest || z >= Tr.foot || ramp <= 0) return [z, y, p];
  const a = rampMax() * ramp, dz = z - Tr.crest, dy = y - Tr.H, c = Math.cos(a), sn = Math.sin(a);
  return [Tr.crest + dz * c - dy * sn, Tr.H + dz * sn + dy * c, p - a];
}
export class CoasterTrain {
  constructor(o = {}) { const Tr = T.train; this.kind = 'train'; this.x = Tr.x; this.z = 0; this.t = o.t ?? Tr.idle * .5; this.st = 'idle'; this.hit = new Set(); this.shake = 0; this.ramp = 1; this.landed = false; this.park(); }
  park() { const Tr = T.train; this.s = sOfZ(Tr.crest) - Tr.crawl * Tr.warn - .5; this.v = 0; }   // 머리 = 꼭대기 바로 뒤 (화면 위 밖)
  go() { const Tr = T.train; this.st = 'run'; this.ramp = 0; this.landed = true; this.s = sOfZ(Tr.crest); this.v = Tr.crawl; this.hit.clear(); }   // 테스트·무기방: 바로 내리꽂힘
  get tz() { return zOfS(this.s); }
  cars() { const Tr = T.train, out = []; for (let i = 0; i < Tr.cars; i++) { const z = zOfS(this.s - i * (Tr.carLen + Tr.gap)); out.push({ z, y: trackY(z), p: pitchAt(z), head: i === 0 }); } return out; }
  update(dt, g) {
    const Tr = T.train, vis = onScreen(g, Tr.x, 2);
    this.t -= dt;
    if (this.st === 'idle') this.ramp = Math.min(1, this.ramp + dt / Tr.raise);   // 열차가 지나가면 다시 천천히 들어 올림
    if (this.st === 'idle') { if (this.ramp < 1) { /* 아직 들어 올리는 중 */ } else if (this.t <= 0 && vis) { this.st = 'warn'; this.t = Tr.warn; this.park(); this.landed = false; g.sfx?.('alarm'); log(g, 'trainWarn'); warnText(g, this, Tr.x + 2, 2.6, 1, '열차'); } else if (this.t <= 0) this.t = .5; }
    else if (this.st === 'warn') {   // 꼭대기를 덜컹덜컹 기어 넘음 (체인 소리 · 레일 떨림 · 불꽃)
      const k = Math.min(1, (Tr.warn - this.t) / Tr.lower); this.ramp = 1 - k * k;   // 떨어지듯 빨라지며 내려옴
      if (k >= 1 && !this.landed) { this.landed = true; g.sfx?.('crush'); g.sfx?.('clang'); if (vis) g.shake(.25); g.debris.puff(Tr.x, .1, Tr.foot, [0xbdb6a6, 0x9c958a], 16, 3, .14, .5, -0.2); g.debris.sparks(Tr.x, .2, Tr.foot, 0xfff0b0, 10, 4); log(g, 'trainRamp'); }
      this.s += Tr.crawl * dt; this.shake = this.landed ? (Math.random() - .5) * .05 : 0;
      if (Math.random() < dt * 6) g.sfx?.('clang');
      if (Math.random() < dt * 12) g.debris.sparks(Tr.x + rand(-1, 1), .1, rand(-4, 4.5), 0xfff0b0, 1, 1.5);
      if (this.t <= 0) { this.st = 'run'; this.v = Tr.crawl; this.hit.clear(); g.sfx?.('engine'); g.sfx?.('boom'); }
    } else {
      this.shake = 0;
      const hz = this.tz, y = trackY(hz);
      this.v = Math.min(Tr.speed, this.v + (Tr.accel + (y > .05 ? Tr.dropAccel : 0)) * dt);   // 내리막에서 확 빨라짐
      this.s += this.v * dt;
      const cs = this.cars();
      if (vis && Math.random() < dt * 40) { const c = cs[(Math.random() * cs.length) | 0]; g.debris.sparks(Tr.x + (Math.random() < .5 ? -1 : 1) * Tr.gauge / 2, c.y + .1, c.z, 0xffd890, 2, 3); }
      for (const a of g.actors) {
        if (!canHit(a) || this.hit.has(a) || Math.abs(a.x - Tr.x) > Tr.w / 2 + .3) continue;
        if (!cs.some(c => c.y < Tr.hitY && a.y < c.y + Tr.hitY && Math.abs(a.z - c.z) < Tr.carLen / 2 + (c.head ? 1.2 : .3))) continue;
        this.hit.add(a);
        const dir = a.x >= Tr.x ? 1 : -1;   // 옆으로 날려 버림
        if (trapHit(g, this, a, Tr, dir, 'rpDerail')) { g.sfx?.('heavy'); if (vis) g.shake(.35); }
      }
      if (zOfS(this.s - (Tr.cars - 1) * (Tr.carLen + Tr.gap)) > Tr.z1) { this.st = 'idle'; this.t = Tr.idle; this.park(); log(g, 'trainRun'); }   // 꼬리까지 앞으로 빠져나감
    }
  }
  draw(r, g) {
    const Tr = T.train;
    if (!onScreen(g, Tr.x, 6)) return;
    for (let z = Tr.z0; z < Tr.z1 + 1; z += .5) {   // 레일 (경사 따라 토막, 내리막은 들렸다 내려옴) + 받침 기둥
      const y = trackY(z), [rz, ry, rp] = rampPt(z, this.ramp);
      mat4.identity(M); mat4.translate(M, Tr.x + this.shake, ry, rz); mat4.rotateX(M, rp); r.drawMesh(mesh(r, 'track'), M, null, 0, 1, null, ry < .05);
      if (z <= Tr.crest && y > .6 && Math.abs(z * 2 % 4) < .01) for (const dx of [-1, 1]) { mat4.identity(M); mat4.translate(M, Tr.x + dx * (Tr.gauge / 2 + .1), 0, z); mat4.scale(M, 1, y, 1); r.drawMesh(mesh(r, 'post'), M); }
    }
    { const [ez, ey] = rampPt(Tr.foot - .01, this.ramp); for (const dx of [-1, 1]) {   // 들린 내리막 끝을 매단 사슬 (꼭대기 탑 위에서)
      const x = Tr.x + dx * (Tr.gauge / 2 + .2), top = Tr.H + Tr.towerH, len = Math.hypot(ez - Tr.crest, top - ey), ang = Math.atan2(ez - Tr.crest, top - ey);
      if (this.ramp > .02) { mat4.identity(M); mat4.translate(M, x, top, Tr.crest); mat4.rotateX(M, -ang); mat4.scale(M, 1, len, 1); r.drawMesh(mesh(r, 'rope'), M); }
      mat4.identity(M); mat4.translate(M, x + dx * .3, 0, Tr.crest); mat4.scale(M, 1, top, 1); r.drawMesh(mesh(r, 'post'), M); } }
    if (this.st !== 'idle') for (const c of this.cars()) {
      if (c.z < Tr.z0 - 1) continue;
      mat4.identity(M); mat4.translate(M, Tr.x, c.y + .02, c.z); mat4.rotateX(M, c.p); r.drawMesh(mesh(r, c.head ? 'head' : 'car'), M);
      if (c.head) { for (const s of [-1, 1]) { mat4.identity(M); mat4.translate(M, Tr.x, c.y, c.z); mat4.rotateX(M, c.p); mat4.translate(M, s * HEAD_EYE.x, HEAD_EYE.y, Tr.carLen / 2 + HEAD_EYE.z); r.drawMesh(mesh(r, 'eye'), M, [2.2, .35, .12, -1]); } }
    }
    const f = this.st === 'warn' || this.st === 'run' ? (Math.floor(g.time * 10) % 2 ? 1 : .2) : .15;
    for (const dx of [-1, 1]) { const x = Tr.x + dx * (Tr.gauge / 2 + .9); mat4.identity(M); mat4.translate(M, x, 0, Tr.foot); r.drawMesh(mesh(r, 'pole'), M); mat4.identity(M); mat4.translate(M, x, 2.3, Tr.foot); r.drawMesh(mesh(r, 'beacon'), M, flashTint(f)); }
  }
}

// ================================================================ 곤돌라 낙하
export class GondolaDrop {
  constructor() { const Gd = T.gondola; this.kind = 'gondola'; this.x = undefined; this.z = undefined; this.cx = (Gd.x0 + Gd.x1) / 2; this.st = 'wait'; this.t = rand(...Gd.wait); this.hit = new Set(); this.ox = 0; this.oz = 0; this.y = 12; this.kindObj = 'barrel'; }
  update(dt, g) {
    const Gd = T.gondola, p = target(g), fy = floorY(g, this.ox);   // [rplevels] 떨어지는 자리 바닥 높이
    const inRange = p && p.x > Gd.x0 - 3 && p.x < Gd.x1 + 3;
    this.t -= dt;
    if (this.st === 'wait') {
      if (this.t <= 0 && inRange) { this.ox = Math.max(Gd.x0, Math.min(Gd.x1, p.x + rand(-1.2, 1.2) + (p.vx ?? 0) * .4)); this.oz = Math.max(LANE.zMin + .3, Math.min(LANE.zMax - .3, p.z + rand(-1, 1))); this.st = 'aim'; this.t = Gd.aim; this.kindObj = Math.random() < .55 ? 'barrel' : 'torso'; log(g, 'gondolaWarn'); g.sfx?.('clang'); warnText(g, this, this.ox, 2.6 + floorY(g, this.ox), this.oz, '곤돌라'); }
    } else if (this.st === 'aim') { if (this.t <= 0) { this.st = 'fall'; this.t = Gd.fall; this.hit.clear(); } }
    else if (this.st === 'fall') {
      this.y = Math.max(0, 12 * (this.t / Gd.fall) ** 2);
      const land = this.t <= 0;
      for (const a of g.actors) {
        if (!canHit(a) || this.hit.has(a) || (!land && this.y > 1.2) || a.y - fy > this.y + 1.2 || Math.hypot(a.x - this.ox, (a.z - this.oz) * 1.2) > Gd.r + .2) continue;
        this.hit.add(a);
        trapHit(g, this, a, Gd, sign(a.x - this.ox) || 1, 'rpCrush');
      }
      if (land) { this.y = 0; this.st = 'rest'; this.t = Gd.rest; g.sfx?.('crush'); g.shake(.2); g.debris.puff(this.ox, fy + .1, this.oz, [0xbdb6a6, 0x9c958a], 12, 3, .14, .5, -0.2); log(g, 'gondolaLand'); }
    } else if (this.st === 'rest') { if (this.t <= 0) { g.debris.puff(this.ox, fy + .3, this.oz, [0x9c958a, 0x7a7266], 8, 1.5, .14, .35, -0.3); this.st = 'wait'; this.t = rand(...Gd.wait); } }
  }
  draw(r, g) {
    const Gd = T.gondola;
    if (this.st === 'wait' || !onScreen(g, this.ox, 4)) return;
    const fy = floorY(g, this.ox);   // [rplevels]
    if (this.st === 'aim' || this.st === 'fall') {
      const k = this.st === 'fall' ? .65 : .15 + (1 - this.t / Gd.aim) * .45, s = Gd.r * 2;
      mat4.identity(M); mat4.translate(M, this.ox, fy + .015, this.oz); mat4.scale(M, s, 1, s * .9); r.drawMesh(mesh(r, 'shadow'), M, null, 0, k);
      if (Math.floor(g.time * 9) % 2) { mat4.identity(M); mat4.translate(M, this.ox, fy + .01, this.oz); mat4.scale(M, s, 1, s * .9); r.drawMesh(mesh(r, 'mark'), M, flashTint(1)); }
    }
    if (this.st === 'aim') return;
    mat4.identity(M);
    if (this.kindObj === 'barrel') { mat4.translate(M, this.ox, this.y + fy, this.oz); if (this.st === 'rest') { mat4.translate(M, 0, .3, 0); mat4.rotateX(M, Math.PI / 2); } r.drawMesh(getModel(r, 'barrel').mesh, M); }
    else { mat4.translate(M, this.ox, this.y + 1.15 + fy, this.oz); mat4.rotateZ(M, this.st === 'rest' ? .3 : this.y * .2); r.drawMesh(parkModel(r, 'torso'), M); }
  }
}

// ================================================================ 무인 범퍼카
export class BumperCars {
  constructor() {
    const B = T.bumper; this.kind = 'bumper'; this.x = undefined; this.z = undefined;
    this.cars = Array.from({ length: B.n }, (_, i) => ({ x: i % 2 ? B.b - .9 : B.a + .9, z: [-2.2, 2.8, .4, 4.0][i % 4], dir: i % 2 ? -1 : 1, st: 'park', t: 1 + i * .9, hit: new Set(), tz: 0 }));
  }
  update(dt, g) {
    const B = T.bumper, p = target(g), on = p && p.x > B.a - 3 && p.x < B.b + 3, fy = floorY(g, (B.a + B.b) / 2);   // [rplevels] 지하 범퍼카장 바닥
    const running = this.cars.filter(c => c.st !== 'park').length;
    for (const c of this.cars) {
      c.t -= dt;
      if (c.st === 'park') {
        if (on && c.t <= 0 && running < 2) { c.st = 'rev'; c.t = B.rev; c.tz = Math.max(LANE.zMin + .5, Math.min(LANE.zMax - .5, p.z + rand(-.3, .3))); g.sfx?.('engine'); log(g, 'bumperWarn'); warnText(g, this, c.x, 1.8 + fy, c.z, '범퍼카'); }
      } else if (c.st === 'rev') {
        c.z += (c.tz - c.z) * Math.min(1, dt * 5);
        if (Math.random() < dt * 14) g.debris.sparks(c.x - c.dir * .7, 2.2 + fy, c.z, 0xbfe4ff, 2, 2);   // 막대 끝 전기 불꽃
        if (c.t <= 0) { c.st = 'run'; c.hit.clear(); }
      } else {
        c.x += c.dir * B.speed * dt;
        for (const a of g.actors) {
          if (!canHit(a) || c.hit.has(a) || a.y - fy > B.hitY || Math.abs(a.x - c.x) > B.hitR || Math.abs(a.z - c.z) > .75) continue;
          c.hit.add(a);
          if (trapHit(g, this, a, B, c.dir, 'rpBump')) g.sfx?.('heavy');
        }
        const end = c.dir > 0 ? B.b - .9 : B.a + .9;
        if ((c.dir > 0 && c.x >= end) || (c.dir < 0 && c.x <= end)) {
          c.x = end; c.dir = -c.dir; c.st = 'park'; c.t = rand(...B.park);
          if (onScreen(g, c.x, 0)) { g.sfx?.('clang'); g.shake(.08); g.debris.sparks(c.x + c.dir * -.8, fy + .5, c.z, 0xfff0b0, 6, 3); }
          log(g, 'bumperCrash');
        }
      }
    }
  }
  draw(r, g) {
    const B = T.bumper;
    if (!onScreen(g, (B.a + B.b) / 2, (B.b - B.a) / 2 + 3)) return;
    const fy = floorY(g, (B.a + B.b) / 2);   // [rplevels]
    for (const c of this.cars) {
      const jig = c.st === 'rev' ? (Math.random() - .5) * .05 : 0;
      mat4.identity(M); mat4.translate(M, c.x + jig, fy, c.z); if (c.dir < 0) mat4.rotateY(M, Math.PI); r.drawMesh(mesh(r, 'bump'), M);
      const f = c.st === 'rev' ? (Math.floor(g.time * 12) % 2 ? 1.8 : .3) : c.st === 'run' ? 1.4 : .25;
      mat4.identity(M); mat4.translate(M, c.x + c.dir * .81, fy + .35, c.z); r.drawMesh(mesh(r, 'bumpLights'), M, [f, f, f, -1]);
    }
  }
}

// 배치: 레벨 기획 순서대로 (구역 2·3·4·5·6·7)
export function makeParkTraps(lay, elev = () => 0) {   // [rplevels] elev: 바닥 높이 함수 (압착 프레스를 지하 정비 터널 바닥에)
  return [
    new SweepArm(),
    makeTrap({ kind: 'press', x: T.press.x, y: elev(T.press.x) }),
    ...T.drop.xs.map((x, i) => { const d = new RailDrop({ x }); d.t += i * .8; return d; }),
    new CoasterTrain(),
    new GondolaDrop(),
    new BumperCars(),
  ];
}
