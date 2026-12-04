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

// ================================================================ 모델 (렌더러마다 한 번)
const cache = new WeakMap();
function mesh(r, key) {
  let m = cache.get(r); if (!m) { m = new Map(); cache.set(r, m); }
  if (!m.has(key)) m.set(key, BUILD[key](r));
  return m.get(key);
}
const hz = k => (k % 2 ? C.haz : C.hazDark);
const BUILD = {
  boom: r => vox(r, .3, .3, 1, [.15, .15, 0], g => box(g, 0, 0, 0, 2, 2, 9, (x, y, z) => (z % 3 === 0 ? PC.yellow[1] : C.rust))),   // 길이 1 m (z) → 늘려 그림
  rope: r => vox(r, .1, 1, .1, [.05, 1, .05], g => { for (let y = 0; y < 10; y++) g.set(0, y, 0, y % 2 ? C.chain : C.dark); }),   // 길이 1 m (아래로) → 늘려 그림
  shadow: r => vox(r, 1, .02, 1, [.5, 0, .5], g => cyl(g, 'y', 5, 5, 5, 0, 0, 0x000000), .1, { jitter: 0 }),   // 반지름 .5 m → 늘려 그림
  mark: r => vox(r, 1, .02, 1, [.5, 0, .5], g => { for (let i = 0; i < 10; i++) for (let k = 0; k < 10; k++) { const d = Math.hypot(i - 4.5, k - 4.5); if (d > 4.2 && d < 5.1 && (i + k) % 2) g.set(i, 0, k, 0xffffff); } }, .1, { jitter: 0 }),
  gantry: r => vox(r, .4, .4, 12, [.2, .2, 6.4], g => { box(g, 0, 0, 0, 3, 3, 119, (x, y, z) => (y === 1 || y === 2) && x > 0 && x < 3 ? -2 : (z % 9 === 0 ? C.dark : C.rust)); }),
  // 코스터 바닥 레일 (z 방향, 경고 줄 침목) — x 원점 = 레일 가운데
  rails: r => { const L = T.train.z1 - T.train.z0 + 4; return vox(r, 1.8, .2, L, [.9, .08, -T.train.z0 + 2], g => {
    for (let z = 0; z < g.d; z++) { for (const x of [2, 15]) box(g, x, 1, z, x + 1, 1, z, C.steel); if (z % 4 === 0) box(g, 0, 0, z, 17, 0, z, z % 8 === 0 ? C.rust : C.dark); }
  }, .1); },
  // 녹슨 코스터 열차 한 칸 (햇살 무늬 바랜 차체) — 원점 = 바닥 가운데, 길이 방향 z
  car: r => vox(r, 1.7, 1.2, 1.4, [.85, 0, .7], g => {
    box(g, 1, 1, 0, 15, 2, 13, C.dark);
    box(g, 0, 3, 0, 16, 7, 13, (x, y, z) => (Math.floor(Math.atan2(y - 3, x - 8) * 4) % 2 ? PC.red[0] : PC.yellow[1]));
    box(g, 2, 5, 2, 14, 7, 11, -1); box(g, 2, 3, 2, 14, 4, 11, PC.red[2]);
    box(g, 0, 8, 0, 16, 11, 2, (x, y) => (y === 11 ? PC.yellow[0] : PC.red[1]));   // 앞 등받이
    for (const z of [2, 11]) for (const x of [1, 15]) box(g, x, 0, z, x, 1, z + 1, C.dark);   // 바퀴
  }),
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
    const D = T.drop, vis = onScreen(g, this.xc, 2);
    this.t -= dt;
    if (this.st === 'wait') {
      this.gx += (this.xc - this.gx) * Math.min(1, dt * 2); this.tz += (-6.2 - this.tz) * Math.min(1, dt * 2);
      if (this.t <= 0 && vis) { const p = target(g); this.ax = Math.max(this.xc - D.range, Math.min(this.xc + D.range, p ? p.x + rand(-.6, .6) : this.xc)); this.az = Math.max(LANE.zMin + .3, Math.min(LANE.zMax - .3, p ? p.z + rand(-.4, .4) : rand(-2, 3))); this.st = 'aim'; this.t = D.aim; g.sfx?.('engine'); log(g, 'dropWarn'); warnText(g, this, this.ax, 2.6, this.az, '낙하'); }
    } else if (this.st === 'aim') {
      const k = Math.min(1, dt * 7); this.gx += (this.ax - this.gx) * k; this.tz += (this.az - this.tz) * k;
      this.aimK = 1 - this.t / D.aim;
      if (this.t <= 0) { this.st = 'fall'; this.t = D.fall; this.hit.clear(); g.sfx?.('clang'); }
    } else if (this.st === 'fall') {
      this.y = Math.max(0, (D.railY - 1.4) * (this.t / D.fall) ** 1.5);
      const land = this.t <= 0;
      for (const a of g.actors) {
        if (!canHit(a) || this.hit.has(a) || a.y > this.y + 1.1 || Math.hypot(a.x - this.gx, (a.z - this.tz) * 1.2) > D.r + .2) continue;
        if (!land && this.y > 1.0) continue;
        this.hit.add(a);
        trapHit(g, this, a, D, sign(a.x - this.gx) || 1, 'rpCrush');
      }
      if (land) { this.y = 0; this.st = 'lie'; this.t = D.lie; if (vis) { g.sfx?.('crush'); g.sfx?.('heavy'); g.shake(.25); } g.debris.puff(this.gx, .1, this.tz, [0xbdb6a6, 0x9c958a], 14, 3, .14, .5, -0.2); g.debris.sparks(this.gx, .2, this.tz, 0xffe0a0, 8, 4); log(g, 'dropLand'); }
    } else if (this.st === 'lie') {
      for (const a of g.actors) if (!a.dead && !a.hidden && a.y < 1 && Math.abs(a.x - this.gx) < .7 && Math.abs(a.z - this.tz) < .5) a.x = this.gx + (sign(a.x - this.gx) || 1) * .75;   // 박힌 몸통에 막힘
      if (this.t <= 0) { this.st = 'up'; this.t = D.up; }
    } else {
      this.y = (D.railY - 1.4) * (1 - this.t / D.up);
      if (this.t <= 0) { this.st = 'wait'; this.t = rand(...D.wait); this.y = D.railY - 1.4; this.aimK = 0; }
    }
  }
  draw(r, g) {
    const D = T.drop;
    if (!onScreen(g, this.xc, 6)) return;
    mat4.identity(M); mat4.translate(M, this.gx, D.railY + .2, -.7); r.drawMesh(mesh(r, 'gantry'), M);
    mat4.identity(M); mat4.translate(M, this.gx, D.railY, this.tz); r.drawMesh(parkModel(r, 'trolley'), M);
    const hook = this.y + 1.15, rope = D.railY - hook;
    if (rope > .05) { mat4.identity(M); mat4.translate(M, this.gx, D.railY, this.tz); mat4.scale(M, 1, rope, 1); r.drawMesh(mesh(r, 'rope'), M); }
    mat4.identity(M); mat4.translate(M, this.gx, hook, this.tz); if (this.st === 'lie') mat4.rotateZ(M, .15); r.drawMesh(parkModel(r, 'torso'), M);
    if (this.st === 'aim' || this.st === 'fall') {
      const k = this.st === 'fall' ? .7 : .15 + this.aimK * .5, s = D.r * 2;
      mat4.identity(M); mat4.translate(M, this.gx, .015, this.tz); mat4.scale(M, s, 1, s * .9); r.drawMesh(mesh(r, 'shadow'), M, null, 0, k);
      if (Math.floor(g.time * 9) % 2) { mat4.identity(M); mat4.translate(M, this.gx, .01, this.tz); mat4.scale(M, s, 1, s * .9); r.drawMesh(mesh(r, 'mark'), M, flashTint(1)); }
    }
  }
}

// ================================================================ 코스터 열차
export class CoasterTrain {
  constructor(o = {}) { const Tr = T.train; this.kind = 'train'; this.x = Tr.x; this.z = 0; this.t = o.t ?? Tr.idle * .5; this.st = 'idle'; this.dir = 1; this.tz = Tr.z0; this.hit = new Set(); this.shake = 0; }
  update(dt, g) {
    const Tr = T.train, vis = onScreen(g, Tr.x, 2);
    this.t -= dt;
    if (this.st === 'idle') { if (this.t <= 0 && vis) { this.st = 'warn'; this.t = Tr.warn; g.sfx?.('alarm'); log(g, 'trainWarn'); warnText(g, this, Tr.x + 1.5, 2.4, 1, '열차'); } else if (this.t <= 0) this.t = .5; }
    else if (this.st === 'warn') { this.shake = (Math.random() - .5) * .05; if (Math.random() < dt * 12) g.debris.sparks(Tr.x + rand(-.7, .7), .1, rand(-3, 4.5), 0xfff0b0, 1, 1.5); if (this.t <= 0) { this.st = 'run'; this.hit.clear(); g.sfx?.('engine'); g.sfx?.('boom'); } }
    else {
      this.shake = 0;
      this.tz += this.dir * Tr.speed * dt;
      if (vis && Math.random() < dt * 30) g.debris.sparks(Tr.x + (Math.random() < .5 ? -.6 : .6), .1, this.tz - this.dir * Tr.len / 2, 0xffd890, 2, 3);
      for (const a of g.actors) {
        if (!canHit(a) || this.hit.has(a) || a.y > Tr.hitY || Math.abs(a.x - Tr.x) > Tr.w / 2 + .3 || Math.abs(a.z - this.tz) > Tr.len / 2 + .3) continue;
        this.hit.add(a);
        const dir = a.x >= Tr.x ? 1 : -1;   // 옆으로 날려 버림
        if (trapHit(g, this, a, Tr, dir, 'rpDerail')) { g.sfx?.('heavy'); if (vis) g.shake(.3); }
      }
      if ((this.dir > 0 && this.tz > Tr.z1) || (this.dir < 0 && this.tz < Tr.z0)) { this.tz = this.dir > 0 ? Tr.z1 : Tr.z0; this.dir = -this.dir; this.st = 'idle'; this.t = Tr.idle; log(g, 'trainRun'); }
    }
  }
  draw(r, g) {
    const Tr = T.train;
    if (!onScreen(g, Tr.x, 6)) return;
    mat4.identity(M); mat4.translate(M, Tr.x + this.shake, 0, 0); r.drawMesh(mesh(r, 'rails'), M, null, 0, 1, null, true);
    for (let i = 0; i < 3; i++) { mat4.identity(M); mat4.translate(M, Tr.x, .02, this.tz + (i - 1) * 1.42); if (this.dir < 0) mat4.rotateY(M, Math.PI); r.drawMesh(mesh(r, 'car'), M); }
    const f = this.st === 'warn' || this.st === 'run' ? (Math.floor(g.time * 10) % 2 ? 1 : .2) : .15;
    for (const dx of [-1.6, 1.6]) for (const z of [-4.5]) { mat4.identity(M); mat4.translate(M, Tr.x + dx, 2.3, z); r.drawMesh(mesh(r, 'beacon'), M, flashTint(f)); }
  }
}

// ================================================================ 곤돌라 낙하
export class GondolaDrop {
  constructor() { const Gd = T.gondola; this.kind = 'gondola'; this.x = undefined; this.z = undefined; this.cx = (Gd.x0 + Gd.x1) / 2; this.st = 'wait'; this.t = rand(...Gd.wait); this.hit = new Set(); this.ox = 0; this.oz = 0; this.y = 12; this.kindObj = 'barrel'; }
  update(dt, g) {
    const Gd = T.gondola, p = target(g);
    const inRange = p && p.x > Gd.x0 - 3 && p.x < Gd.x1 + 3;
    this.t -= dt;
    if (this.st === 'wait') {
      if (this.t <= 0 && inRange) { this.ox = Math.max(Gd.x0, Math.min(Gd.x1, p.x + rand(-1.2, 1.2) + (p.vx ?? 0) * .4)); this.oz = Math.max(LANE.zMin + .3, Math.min(LANE.zMax - .3, p.z + rand(-1, 1))); this.st = 'aim'; this.t = Gd.aim; this.kindObj = Math.random() < .55 ? 'barrel' : 'torso'; log(g, 'gondolaWarn'); g.sfx?.('clang'); warnText(g, this, this.ox, 2.6, this.oz, '곤돌라'); }
    } else if (this.st === 'aim') { if (this.t <= 0) { this.st = 'fall'; this.t = Gd.fall; this.hit.clear(); } }
    else if (this.st === 'fall') {
      this.y = Math.max(0, 12 * (this.t / Gd.fall) ** 2);
      const land = this.t <= 0;
      for (const a of g.actors) {
        if (!canHit(a) || this.hit.has(a) || (!land && this.y > 1.2) || a.y > this.y + 1.2 || Math.hypot(a.x - this.ox, (a.z - this.oz) * 1.2) > Gd.r + .2) continue;
        this.hit.add(a);
        trapHit(g, this, a, Gd, sign(a.x - this.ox) || 1, 'rpCrush');
      }
      if (land) { this.y = 0; this.st = 'rest'; this.t = Gd.rest; g.sfx?.('crush'); g.shake(.2); g.debris.puff(this.ox, .1, this.oz, [0xbdb6a6, 0x9c958a], 12, 3, .14, .5, -0.2); log(g, 'gondolaLand'); }
    } else if (this.st === 'rest') { if (this.t <= 0) { g.debris.puff(this.ox, .3, this.oz, [0x9c958a, 0x7a7266], 8, 1.5, .14, .35, -0.3); this.st = 'wait'; this.t = rand(...Gd.wait); } }
  }
  draw(r, g) {
    const Gd = T.gondola;
    if (this.st === 'wait' || !onScreen(g, this.ox, 4)) return;
    if (this.st === 'aim' || this.st === 'fall') {
      const k = this.st === 'fall' ? .65 : .15 + (1 - this.t / Gd.aim) * .45, s = Gd.r * 2;
      mat4.identity(M); mat4.translate(M, this.ox, .015, this.oz); mat4.scale(M, s, 1, s * .9); r.drawMesh(mesh(r, 'shadow'), M, null, 0, k);
      if (Math.floor(g.time * 9) % 2) { mat4.identity(M); mat4.translate(M, this.ox, .01, this.oz); mat4.scale(M, s, 1, s * .9); r.drawMesh(mesh(r, 'mark'), M, flashTint(1)); }
    }
    if (this.st === 'aim') return;
    mat4.identity(M);
    if (this.kindObj === 'barrel') { mat4.translate(M, this.ox, this.y, this.oz); if (this.st === 'rest') { mat4.translate(M, 0, .3, 0); mat4.rotateX(M, Math.PI / 2); } r.drawMesh(getModel(r, 'barrel').mesh, M); }
    else { mat4.translate(M, this.ox, this.y + 1.15, this.oz); mat4.rotateZ(M, this.st === 'rest' ? .3 : this.y * .2); r.drawMesh(parkModel(r, 'torso'), M); }
  }
}

// ================================================================ 무인 범퍼카
export class BumperCars {
  constructor() {
    const B = T.bumper; this.kind = 'bumper'; this.x = undefined; this.z = undefined;
    this.cars = Array.from({ length: B.n }, (_, i) => ({ x: i % 2 ? B.b - .9 : B.a + .9, z: [-2.2, 2.8, .4, 4.0][i % 4], dir: i % 2 ? -1 : 1, st: 'park', t: 1 + i * .9, hit: new Set(), tz: 0 }));
  }
  update(dt, g) {
    const B = T.bumper, p = target(g), on = p && p.x > B.a - 3 && p.x < B.b + 3;
    const running = this.cars.filter(c => c.st !== 'park').length;
    for (const c of this.cars) {
      c.t -= dt;
      if (c.st === 'park') {
        if (on && c.t <= 0 && running < 2) { c.st = 'rev'; c.t = B.rev; c.tz = Math.max(LANE.zMin + .5, Math.min(LANE.zMax - .5, p.z + rand(-.3, .3))); g.sfx?.('engine'); log(g, 'bumperWarn'); warnText(g, this, c.x, 1.8, c.z, '범퍼카'); }
      } else if (c.st === 'rev') {
        c.z += (c.tz - c.z) * Math.min(1, dt * 5);
        if (Math.random() < dt * 14) g.debris.sparks(c.x - c.dir * .7, 2.2, c.z, 0xbfe4ff, 2, 2);   // 막대 끝 전기 불꽃
        if (c.t <= 0) { c.st = 'run'; c.hit.clear(); }
      } else {
        c.x += c.dir * B.speed * dt;
        for (const a of g.actors) {
          if (!canHit(a) || c.hit.has(a) || a.y > B.hitY || Math.abs(a.x - c.x) > B.hitR || Math.abs(a.z - c.z) > .75) continue;
          c.hit.add(a);
          if (trapHit(g, this, a, B, c.dir, 'rpBump')) g.sfx?.('heavy');
        }
        const end = c.dir > 0 ? B.b - .9 : B.a + .9;
        if ((c.dir > 0 && c.x >= end) || (c.dir < 0 && c.x <= end)) {
          c.x = end; c.dir = -c.dir; c.st = 'park'; c.t = rand(...B.park);
          if (onScreen(g, c.x, 0)) { g.sfx?.('clang'); g.shake(.08); g.debris.sparks(c.x + c.dir * -.8, .5, c.z, 0xfff0b0, 6, 3); }
          log(g, 'bumperCrash');
        }
      }
    }
  }
  draw(r, g) {
    const B = T.bumper;
    if (!onScreen(g, (B.a + B.b) / 2, (B.b - B.a) / 2 + 3)) return;
    for (const c of this.cars) {
      const jig = c.st === 'rev' ? (Math.random() - .5) * .05 : 0;
      mat4.identity(M); mat4.translate(M, c.x + jig, 0, c.z); if (c.dir < 0) mat4.rotateY(M, Math.PI); r.drawMesh(mesh(r, 'bump'), M);
      const f = c.st === 'rev' ? (Math.floor(g.time * 12) % 2 ? 1.8 : .3) : c.st === 'run' ? 1.4 : .25;
      mat4.identity(M); mat4.translate(M, c.x + c.dir * .81, .35, c.z); r.drawMesh(mesh(r, 'bumpLights'), M, [f, f, f, -1]);
    }
  }
}

// 배치: 레벨 기획 순서대로 (구역 2·3·4·5·6·7)
export function makeParkTraps() {
  return [
    new SweepArm(),
    makeTrap({ kind: 'press', x: T.press.x }),
    ...T.drop.xs.map((x, i) => { const d = new RailDrop({ x }); d.t += i * .8; return d; }),
    new CoasterTrain(),
    new GondolaDrop(),
    new BumperCars(),
  ];
}
