// [rpboss] 챕터 5 '뮤턴트 로봇 공장' 보스 '뮤턴트 두목' 전용 AI·공격 자세·예고 그림 (2026-12-04 사용자 "보스는 처음에는 그냥 대결하다가, 외골격을 타고 2차전을 벌이는걸로 하자.")
// 모델 'rp_boss'(맨몸)·'rp_boss_exo'(외골격, 조종석에 두목)·'rp_boss_exo_empty'(빈 로봇·잔해) — chars_rpboss.js, 원화 docs/art/robotpark/boss_a·mutant_a·bg_boss
// 틀은 boss_butcher.js·boss_queen.js와 같음: 공격마다 긴 예고(청록 깜빡 + 바닥 표시)와 확실한 응징 틈, 슈퍼아머·연타 응징, 같은 편 졸개도 휘말림
//  1차전(맨몸): ① 두 주먹 내려찍기(rpbSlam): 바로 앞 + 바닥을 따라 퍼지는 충격파 고리(점프로 넘음) → 주먹이 박혀 응징 틈
//               ② 돌진 박치기(rpbCharge): 바닥 예고 줄 → 라인을 따라 돌진(위아래로 비킴) → 화면 끝·벽에 머리를 박으면 멍함(응징 틈)
//               ③ 잡아 던지기(rpbGrab): 손을 뻗어 움켜쥠 → 머리 위로 번쩍 → 바닥에 내리꽂음. J 연타로 빠져나오면 휘청(응징 틈), 빗나가면 허탕
//               ④ 졸개 던지기(rpbHurl): 천막 위에서 뛰어내린 졸개를 잡아 라인을 따라 내던짐 (던진 졸개는 떨어지며 크게 다침)
//  전환: 1차 체력바가 0이 되면(죽지 않음 — 체력 바닥 RP.floor) 무적으로 무대 가운데 빈 로봇에 뛰어올라 탐 → 경광등·전구가 켜지며 2차전 (체력바가 다시 참)
//  2차전(외골격): ⑤ 회전포 연사(rpxGun): 포신이 돌며 바닥 예고 줄 → 그 줄을 따라 예광탄(위아래로 비킴) → 포신 과열(응징 틈)
//                 ⑥ 집게 잡기(rpxClaw): 집게를 내뻗어 쥐어짬(J 연타로 풀기) → 못 풀면 바닥에 내동댕이 / 풀리면 휘청
//                 ⑦ 화염 분사(rpxFlame): 앞쪽 부채꼴 예고 → 조종석 아래 분사구에서 불길(졸개도 불탐) → 열 배출(응징 틈)
//                 ⑧ 발 구르기(rpxStomp): 발을 높이 들었다 쾅 — 발밑은 깔림(졸개는 납작), 둘레 충격파 고리(점프로 넘음)
//                 과열(2차 체력 50%↓): 빨라지고 이어 씀. 맞으면 피 대신 기름·나사·불꽃, 체력에 따라 별 간판 → 집게 팔 → 회전포 팔이 떨어져 나감
//  끝: 2차 체력바가 0이 되면 외골격이 폭발하며 무너지고 두목이 조종석에서 튕겨 나옴 → 피투성이로 기어 오는 두목을 마무리 → 산산조각 + 최후 비명(game.kill 'boss') + BOSS DOWN!!
// 수치는 config.js RPBOSS·RPBOSS_ATTACKS. 무기방: Shift+Q = 두목 소환(빈 로봇과 함께), Shift+R = 바로 2차전(외골격)
// 진입점: spawnRpBoss(game, x, z, { exo }) · 보스 목록 run.boss = 'rp_boss' (level.js 보스 구역이 RPBOSS.waves를 씀)
import { RPBOSS, ENEMIES, LANE, GRAVITY } from './config.js';
import { rand, sign, clamp, mat4 } from './math.js';
import { applyHit } from './combat.js';
import { getModel } from './models.js';
import { Actor } from './actor.js';
import { spawnMeat } from './factory_traps.js';
import { RPBOSS_MODEL } from './chars_rpboss.js';

const R = RPBOSS;
const PART_HP_RPB = { head: .5, armF: .35, armB: .35, handF: .25, handB: .25, legF: .4, legB: .4, shinF: .3, shinB: .3 };   // 조종석에서 나온 두목 팔다리 체력 (actor.js PART_HP와 같음)
const k = e => e.scale / 1.6;                          // 수치는 scale 1.6 기준
const ease = u => u * u * (3 - 2 * u);
const fl = (g, x, z, y) => { const f = g.floorAt(x, z); return f > -90 ? f : y; };
const RM = mat4.create(), PM = mat4.create(), TM = mat4.create();
const RAGE_TINT = [1, .3, .14, .2], DARK = [.05, .045, .04, .42], POWER = [1, .8, .4, .25];
const exoOn = e => e.rpPhase === 2;
const hasGun = e => e.parts.armB?.alive && e.parts.handB?.alive;
const hasClaw = e => e.parts.armF?.alive && e.parts.handF?.alive;
// 무대 효과 상태 (보스가 죽은 뒤에도 잔해·충격파·떨어진 부위가 남음)
const fx = g => (g.stage.rpb ??= { waves: [], parts: [], thrown: [], dummies: [], t: g.time ?? 0 });

// ------------------------------------------------------------------ 부위 월드 위치
function partPoint(e, part, p, out = [0, 0, 0]) {
  const root = e.rootMatrix(RM);
  e.partMatrix(part, root, PM);
  return mat4.point(out, PM, p[0], p[1], p[2]);
}
const handTip = e => partPoint(e, 'handF', [0, -e.model.handLen, 0]);
const muzzle = e => partPoint(e, 'handB', RPBOSS_MODEL.muzzle);
const clawTip = e => partPoint(e, 'handF', RPBOSS_MODEL.claw);
const nozzle = e => partPoint(e, 'torso', RPBOSS_MODEL.nozzle);

// 두목 공격이 맞힐 수 있는 몸: 주인공 편·관객은 늘, 같은 편 졸개는 bossFF 공격만 (보스 자신 제외)
function canHit(e, v, d) {
  if (v === e || v.dead || v.remove || v.hidden || v.state === 'ko' || v.grabbedBy || v.impaled || v.rpHeld) return false;
  if (v.team === e.team) return !!d.bossFF && !v.isBoss;
  return true;
}
function hit(e, v, d, o = {}) {
  const g = e.game;
  const h = { attacker: e, dmg: d.dmg * e.power, knock: d.knock, dir: sign(v.x - e.x) || e.facing, zone: 'mid', knockdown: true, sever: .8, mode: 'crush',
    hitstop: d.hitstop ?? .08, shake: d.shake ?? .15, strong: true, big: true, ...o };
  if (v.team === e.team) { h.ff = e; h.dmg = (o.dmg ?? d.dmg) * 2; }
  const ok = applyHit(g, v, h);
  if (ok) e.onHitLanded?.(v, d, h);
  return ok;
}

// ------------------------------------------------------------------ 생성 (enemy.js 생성자 → 여기)
// 체력: 단계마다 따로 — hp 바닥(rpFloor) 아래로 내려가면 그 단계가 끝남(죽지 않음). 바닥이 없는 마지막 단계(조종석에서 나온 두목)에서만 진짜 죽음
export function rpbossInit(e) {
  e.rpPhase = 1; e.rpHpMul = e.maxHp / ENEMIES.rp_boss.hp;
  e.maxHp = e.hp = Math.round(R.hp1 * e.rpHpMul);
  let hp = e.hp;
  Object.defineProperty(e, 'hp', {
    configurable: true, enumerable: true,
    get: () => hp,
    set: v => {
      if (e.rpFloor != null && v < e.rpFloor) { v = e.rpFloor; e.rpBreakDue = true; }
      if (v < hp && e.rpPhase === 2) exoDamage(e, hp - v);
      hp = v;
    },
  });
  e.rpFloor = 1;
  harden(e);
  e.onKilled = h => pilotDeath(e, h);
  e.rpSummonT = R.summonEvery; e.rpTurnT = 0;
}
// 1차전·2차전 팔다리는 잘리지 않음 (조종석 두목·외골격이 온전해야 함 — 핏자국은 묻음). 외골격 부위는 체력 비율로 따로 떨어짐(breakPart)
function harden(e) { for (const p of Object.values(e.parts)) { p.alive = true; p.hp = p.max = 1e9; p.rz = p.rx = 0; } }

// 무기방·스테이지 진입점: 두목을 (x, z)에 세움 (빈 로봇도 같이). exo = 바로 2차전
export function spawnRpBoss(g, x, z, o = {}) {
  const e = g.spawnEnemy('rp_boss', 1);
  e.x = x; e.z = z; e.entered = true;
  if (o.exo) { placeRobot(e, x, z); board(e, true); }
  return e;
}

// 무기방 Shift+R: 바로 2차전 (1차전 중이면 빈 로봇에 즉시 올라탐 — 이미 외골격이면 그대로)
export function rpbossSkipToExo(e) {
  if (!e || e.dead || e.rpPhase !== 1) return e;
  if (e.attack) e.interrupt();
  e.hitstun = 0; e.setState('idle');
  placeRobot(e, e.x, e.z);
  board(e, true);
  return e;
}

// 빈 로봇(반쯤 조립된 외골격): 잠긴 화면 가운데 뒤쪽 — 1차전 동안 서 있음
function placeRobot(e, x, z) {
  const g = e.game, S = fx(g);
  if (e.rpRobot) return;
  const cx = x ?? ((g.lock ? g.lock.cx : g.camX) + R.robot.x), cz = z ?? (LANE.zMin + R.robot.z);
  const d = dummy(g, 'rp_boss_exo_empty', cx, cz, sign(g.player.x - cx) || -1, e.scale);
  d.parts.head.alive = false;             // 별 간판은 아직 안 달림 (반쯤 조립)
  d.rpKind = 'robot';
  S.dummies.push(d); e.rpRobot = d;
}
function dummy(g, key, x, z, facing, scale) {
  const d = new Actor(g, key, { hp: 1, scale, team: 'neutral', x, z });
  d.facing = facing; d.y = fl(g, x, z, 0); d.tintRage = DARK; d.rpT = 0;
  for (const p of Object.values(d.parts)) { p.rz = 0; p.rx = 0; }
  return d;
}

// ------------------------------------------------------------------ 매 프레임 (enemy.update — physics 바로 뒤, 상태와 상관없이)
export function rpbossTick(e, dt) {
  const g = e.game, S = fx(g);
  if (!e.rpRobot && e.rpPhase === 1 && !e.dead) placeRobot(e);
  // 단계 끝: 체력 바닥에 닿음 → 넘어져 있든 맞고 있든 바로 전환
  if (e.rpBreakDue && !e.dead) {
    e.rpBreakDue = false;
    if (e.rpPhase === 1 && e.attack?.key !== 'rpbBoard') { forceAttack(e, 'rpbBoard'); }
    else if (e.rpPhase === 2 && e.attack?.key !== 'rpxWreck') { forceAttack(e, 'rpxWreck'); }
  }
  if (e.attack?.key === 'rpbBoard' || e.attack?.key === 'rpxWreck') { e.invuln = Math.max(e.invuln, .2); e.rpStunT = 0; }
  if (e.rpStunT > 0) {   // [rpease] 부위가 떨어져 멍함 (남은 시간은 게임 시계로 — 한 프레임에 여러 번 불려도 같음)
    e.rpStunT = (e.rpStunEnd ?? 0) - g.time; e.vx *= Math.pow(.02, dt); e.vz = 0;
    e.dmgTakenMul = e.rpStunT > 0 ? R.breakStun.mul : 1;
    if (Math.random() < dt * 10) g.debris.sparks(e.x + rand(-.4, .4), e.y + 2.9 * e.scale, e.z + .2, 0xfff0a0, 1, 1.5);   // 머리 위 별
    if (Math.random() < dt * 6) g.debris.puff(e.x + rand(-.5, .5), e.y + rand(1, 2.2) * e.scale, e.z + .3, [0x3a3632, 0x55504a], 1, 1, .2, .6, -.6);   // 검은 연기
  }
  // 외골격: 묵직한 발소리(걸을 때 화면이 살짝 떨림) · 과열 · 천막에서 졸개가 뛰어내림
  if (exoOn(e) && !e.dead) {
    if (e.state === 'walk') {
      const st = Math.floor(e.walkPhase / Math.PI);
      if (st !== e.rpStep) { e.rpStep = st; g.shake(.05); g.sfx?.('thud', .5); g.debris.puff(e.x + e.facing * .4 * e.scale, e.y + .1, e.z + (st % 2 ? .5 : -.5), [0x8a8274, 0x6a6458], 6, 1.6, .16, .5, .2); }
    }
    if (!e.rpRage && e.hp < e.maxHp * R.rage.hp) enrage(e);
    if (e.rpRage) rageTick(e, dt);
    if ((e.rpSummonT -= dt) <= 0) { e.rpSummonT = R.summonEvery; if (g.enemies.filter(m => !m.dead && !m.remove && !m.isBoss).length < R.maxMinions) dropMinion(e, 0); }
    if (Math.random() < dt * 3) { const p = nozzle(e); g.debris.puff(p[0] - e.facing * .2, p[1] + .2, p[2], [0x3a3632, 0x55504a], 1, .4, .14, .8, -.5); }   // 분사구 그을음
  }
  // 조종석에서 나온 두목: 피투성이로 헐떡임
  if (e.rpPhase === 3 && !e.dead && Math.random() < dt * 4) g.bleed(e.x, e.y + 1.4 * e.scale, e.z, e.facing, 2);
  updateWorld(g, dt);
}

// 다른 동작을 끊고 바로 이 공격으로 (전환 연출)
function forceAttack(e, key) {
  const g = e.game;
  e.interrupt(); e.hitstun = 0; e.flung = null; e.vx = e.vz = 0;
  if (e.grabbedBy) g.releaseGrab?.(e.grabbedBy);
  e.setState('idle'); e.fall = 0;
  start(e, key, true);
}

// 충격파·던진 졸개·떨어진 부위·잔해 연기 (보스가 죽은 뒤에도)
function updateWorld(g, dt) {
  const S = fx(g);
  if (S.t === g.time) return;
  S.t = g.time;
  // 충격파 고리: 퍼지는 앞쪽 띠에 닿은 땅 위의 몸을 넘어뜨림 (점프로 넘음)
  for (let i = S.waves.length - 1; i >= 0; i--) {
    const w = S.waves[i];
    w.r += w.speed * dt;
    if (w.r > w.max) { S.waves.splice(i, 1); continue; }
    if (Math.random() < .7) { const an = Math.random() * Math.PI * 2; g.debris.puff(w.x + Math.cos(an) * w.r, w.y + .1, w.z + Math.sin(an) * w.r * .8, [0x9a9284, 0x7a7266, 0x5a544a], 1, 1.2, .2, .4, .4); }
    const e = w.owner;
    for (const v of g.actors) {
      if (w.hit.has(v) || !e || !canHit(e, v, { bossFF: true })) continue;
      const dist = Math.hypot(v.x - w.x, (v.z - w.z) * 1.15);
      if (dist > w.r + .2 || dist < w.r - w.band) continue;
      if (v.y - fl(g, v.x, v.z, v.y) > w.airY || Math.abs(v.y - w.y) > 1.2) continue;
      w.hit.add(v);
      hit(e, v, { dmg: w.dmg, knock: 6, hitstop: .04, shake: .1 }, { dir: sign(v.x - w.x) || 1, launch: 5, dmg: w.dmg * e.power });
    }
  }
  // 던진 졸개: 날아가며 주인공 편을 맞힘 → 떨어지며 크게 다침
  for (let i = S.thrown.length - 1; i >= 0; i--) {
    const T = S.thrown[i], m = T.m, e = T.owner;
    T.t += dt;
    if (m.remove || m.dead && T.t > .1) { S.thrown.splice(i, 1); continue; }
    if (Math.random() < .5) g.debris.puff(m.x, m.y + .6, m.z, [0x9a9284, 0x7a7266], 1, .4, .12, .3, 0);
    for (const v of g.actors) {
      if (v.team === e.team || T.hit.has(v) || v.dead || v.remove || v.state === 'down' || v.state === 'ko') continue;
      if (Math.abs(v.x - m.x) > .55 + (v.radius ?? .35) || Math.abs(v.z - m.z) > .6 || Math.abs(v.y + .9 - (m.y + .5)) > 1.6) continue;
      T.hit.add(v);
      applyHit(g, v, { attacker: e, dmg: R.hurl.hitDmg * e.power, knock: 8, dir: sign(m.vx) || 1, zone: 'mid', knockdown: true, sever: 0, mode: 'crush', launch: 6, hitstop: .12, shake: .3, strong: true });
      m.vx *= .4;
    }
    if (T.t > .15 && m.grounded) {   // 떨어짐: 바닥에 처박혀 크게 다침 (죽으면 터짐)
      S.thrown.splice(i, 1);
      g.shake(.2); g.sfx?.('thud'); g.debris.puff(m.x, m.y + .2, m.z, [0x9a9284, 0x7a7266], 12, 2.4, .18, .5, .3);
      if (!m.dead) {
        const dmg = Math.round(m.maxHp * R.hurl.land);
        if (m.hp - dmg <= 0) { g.kill(m, { attacker: e, dmg, dir: sign(m.vx) || 1, knock: 5, mode: 'crush', strong: true, ff: e }); g.bleed(m.x, m.y + .3, m.z, sign(m.vx) || 1, 30); g.goreBonus(m, 'rpRam'); }
        else { m.hp -= dmg; m.flash = .1; }
      }
    }
  }
  // 떨어져 나간 외골격 부위: 굴러떨어져 바닥에 남음 (연기·불꽃)
  for (const p of S.parts) {
    p.age += dt;
    if (!p.rest) {
      p.vel[1] -= 16 * dt; p.off[0] += p.vel[0] * dt; p.off[1] += p.vel[1] * dt; p.off[2] += p.vel[2] * dt; p.ang += p.spin * dt;
      const floor = fl(g, p.c[0] + p.off[0], p.c[2] + p.off[2], 0);
      if (p.c[1] + p.off[1] < floor + p.rad) {
        p.off[1] = floor + p.rad - p.c[1];
        if (Math.abs(p.vel[1]) > 3) { p.vel[1] *= -.3; p.vel[0] *= .5; p.spin *= .5; g.shake(.12); g.sfx?.('clang', .8); g.debris.puff(p.c[0] + p.off[0], floor + .1, p.c[2] + p.off[2], [0x8a8274, 0x6a6458], 10, 2, .18, .5, .3); }
        else p.rest = true;
      }
    }
    if (p.age < 10 && Math.random() < dt * 5) g.debris.puff(p.c[0] + p.off[0], p.c[1] + p.off[1] + .3, p.c[2] + p.off[2], [0x3a3632, 0x55504a, 0x2a2826], 1, .4, .2, 1.1, -.6);
    if (p.age < 6 && Math.random() < dt * 3) g.debris.sparks(p.c[0] + p.off[0], p.c[1] + p.off[1], p.c[2] + p.off[2] + .2, 0xffc060, 3, 2.5);
  }
  // 빈 로봇: 용접 불꽃이 가끔 튐 · 잔해: 연기·불꽃
  for (const d of S.dummies) {
    d.rpT += dt;
    if (d.rpKind === 'robot' && Math.random() < dt * 4) {
      const p = partPoint(d, Math.random() < .5 ? 'armF' : 'torso', [rand(-.3, .3), rand(-.4, .2), rand(-.2, .2)]);
      g.debris.sparks(p[0], p[1], p[2] + .3, 0xffd27a, 6, 3);
    }
    if (d.rpKind === 'wreck' && d.rpT < 14) {
      if (Math.random() < dt * 6) { const p = partPoint(d, 'torso', [rand(-.4, .3), rand(.3, .9), rand(-.6, .6)]); g.debris.puff(p[0], p[1], p[2], [0x3a3632, 0x55504a, 0x2a2826], 1, .5, .3, 1.4, -.7); }
      if (Math.random() < dt * 2) { const p = partPoint(d, 'torso', [rand(-.3, .3), rand(.2, .8), rand(-.6, .6)]); g.debris.sparks(p[0], p[1], p[2] + .2, 0xffc060, 5, 3); }
    }
  }
}

// ------------------------------------------------------------------ AI (enemy.js Enemy.rpboss → 여기)
export function rpbossAI(e, dt, t) {
  const g = e.game;
  if (e.rpStunT > 0) { e.vx = 0; e.vz = 0; e.cool = Math.max(e.cool, .3); return; }   // [rpease] 부위가 떨어져 멍함
  // 가만히 서 있는 주인공 응징 (도살자·여왕과 같음)
  const still = Math.hypot(t.vx ?? 0, t.vz ?? 0) < .3 && Math.abs(t.x - e.x) < R.punish.near;
  e.rpStillT = still ? (e.rpStillT ?? 0) + dt : 0;
  if (e.rpStillT > R.punish.still && e.cool > 0) { e.cool = 0; e.rpStillT = 0; }
  const side = e.x < t.x ? -1 : 1, dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z);
  const want = t.x > e.x ? 1 : -1, turn = R.turn * (exoOn(e) ? 1.5 : 1) * (e.rpRage ? .6 : 1);
  if (want !== e.facing) { e.rpTurnT += dt; if (e.rpTurnT > turn) { e.facing = want; e.rpTurnT = 0; } } else e.rpTurnT = 0;
  // 과열: 앞 공격에서 이어지는 공격
  if (e.rpChain) { const c = e.rpChain; e.rpChain = null; if (e.cool <= R.chainGap) { e.facing = want; return start(e, c, true); } }
  if (e.cool <= 0 && e.facing === want) {
    const c = choose(e, dx, dz);
    if (c) return start(e, c);
  }
  // 이동: 공격이 닿는 거리를 유지하며 라인을 맞춤 (조종석에서 나온 두목은 비틀거리며 다가옴)
  const sp = e.def.speed * (e.rpRage ? R.rage.speed : 1);
  const keep = (e.rpPhase === 3 ? 1.1 : exoOn(e) ? 3.0 : R.keep) * k(e);
  const tx = dx < keep * .55 ? e.x + side * 1.5 : t.x + side * keep;
  e.moveToward(e.inScreen(tx, .8), t.z, sp * (dx > keep + 3 && e.rpPhase !== 3 ? 1.5 : 1));
}

// 상황에 맞는 공격 고르기 (같은 공격을 연달아 잘 안 씀)
function choose(e, dx, dz) {
  const g = e.game, s = k(e), w = {};
  if (e.rpPhase === 3) { if (dx < 1.9 * s && dz < .7) return 'rpbPilot'; return null; }
  let around = 0;
  for (const a of g.actors) if (a.team !== e.team && a.team !== 'neutral' && a.alive && !a.hidden && Math.hypot(a.x - e.x, (a.z - e.z) * 1.3) < 2.6 * s) around++;
  if (e.rpPhase === 1) {
    if (dx < R.pick.near * s) { w.rpbSlam = 3; if (dz < 1.1) w.rpbGrab = 2.6; }
    else if (dx < R.pick.mid * s) { w.rpbSlam = 2; if (dz < 1.1) w.rpbGrab = .8; w.rpbHurl = 1.2; if (dx > R.charge.minDist && dz < 1.3) w.rpbCharge = 1.4; }
    else { if (dz < 1.6 && e.onScreen(.6)) w.rpbCharge = 3; w.rpbHurl = 2.4; }
    if (around >= 2) w.rpbSlam = (w.rpbSlam ?? 0) + 2.5;
  } else {
    const gun = hasGun(e), claw = hasClaw(e);
    if (dx < 2.4 * s) { w.rpxStomp = 2.6; w.rpxFlame = 2; if (claw) w.rpxClaw = 2.2; }
    else if (dx < R.flame.len * s) { w.rpxFlame = 2.4; if (claw && dx < R.claw.reach * s + .6) w.rpxClaw = 2.4; if (gun) w.rpxGun = 1.6; w.rpxStomp = .8; }
    else { if (gun) w.rpxGun = 3.4; w.rpxStomp = .6; if (!gun) w.rpxFlame = 1; }
    if (around >= 2) w.rpxStomp = (w.rpxStomp ?? 0) + 2.5;
  }
  if (e.rpLast && w[e.rpLast]) w[e.rpLast] *= .3;
  let sum = 0; for (const c in w) sum += w[c];
  if (!sum) return null;
  let r = Math.random() * sum;
  for (const c in w) { r -= w[c]; if (r <= 0) return c; }
  return null;
}

export function rpbossStart(e, key, chained = false) { return start(e, key, chained); }   // (테스트·무기방에서도 부름)
function start(e, key, chained = false) {
  const g = e.game;
  e.rpLast = key;
  e.doAttack(key);
  if (!e.attack) return;
  e.rpLastAtk = e.attack;   // onAttackEnd 때는 e.attack이 이미 비어 있음
  const c = R.cool[key] ?? [1, 1.5];
  e.cool = rand(c[0], c[1]) * (e.rpRage ? R.rage.cool : 1);
  e.rpStuck = false; e.rpDizzy = false;
  e.rpChainNext = e.rpRage && !chained && Math.random() < R.rage.chain ? R.rage.next[key] ?? null : null;
  if (key === 'rpxGun') { g.sfx?.('engine', .6); }
  else if (key !== 'rpbBoard' && key !== 'rpxWreck') g.sfx?.('clang', .6);
  if (key === 'rpbSlam' || key === 'rpbCharge') g.scream?.('taunt', e);   // 낮은 포효 (비명 장치가 꺼져 있으면 소리 없음)
}

function enrage(e) {
  const g = e.game;
  e.rpRage = true; e.phase2 = true;
  e.atkSpeed = R.rage.atkSpeed;
  g.banner(R.rage.banner, 2.2);
  g.shake(.4); g.sfx?.('engine');
  for (let i = 0; i < 26; i++) { const p = partPoint(e, 'torso', [rand(-.6, -.2), rand(.2, 1.0), rand(-.8, .8)]); g.debris.puff(p[0], p[1], p[2], [0xd8d4cc, 0xb8b4ac], 1, 2, .2, .8, -1); }
}
function rageTick(e, dt) {
  const g = e.game;
  e.tintRage = Math.sin(g.time * 10) > .3 ? RAGE_TINT : null;   // 경광등이 미친 듯이 돌며 붉게 번쩍
  if (Math.random() < dt * 10) { const p = partPoint(e, 'torso', [rand(-.5, .5), rand(.1, 1.0), rand(-.9, .9)]); g.debris.sparks(p[0], p[1], p[2] + .3, 0xffc060, 2, 3); }
  if (Math.random() < dt * 4) { const p = partPoint(e, 'torso', [-.55, rand(.3, .9), rand(-.4, .4)]); g.debris.puff(p[0], p[1], p[2], [0xd8d4cc, 0xb8b4ac, 0x8a8478], 1, 1, .2, .8, -1); }
}

// 천막 위에서 졸개가 뛰어내림 (화면 안, 주인공 근처 위)
function dropMinion(e, near = 0) {
  const g = e.game, pool = R.minions.filter(t => ENEMIES[t]), list = pool.length ? pool : R.fallback;
  const m = g.spawnEnemy(list[Math.floor(Math.random() * list.length)], Math.random() < .5 ? -1 : 1);
  const cx = g.lock ? g.lock.cx : g.camX, hw = (g.halfAt?.(m.z) ?? g.viewHalf) - 1.5;
  m.x = near ? near : clamp(g.player.x + rand(-3, 3), cx - hw, cx + hw);
  m.z = clamp(m.z, LANE.zMin + .3, LANE.zMax - .3);
  m.y = fl(g, m.x, m.z, 0) + R.hurl.drop; m.vy = 0; m.grounded = false; m.entered = true; m.cool = rand(.8, 1.4); m.mad = true;
  m.setState('jump');
  g.debris.puff(m.x, m.y + .5, m.z, [0x9a8a6a, 0x7a6a50], 8, 1.5, .16, .6, .5);   // 천막 먼지
  return m;
}

// ------------------------------------------------------------------ 공격 중 매 프레임 (enemy.js update의 공격 분기에서 updateAttack 전에 부름)
export function rpbossAttackTick(e, dt) {
  const a = e.attack, g = e.game;
  if (!a || !(a.key.startsWith('rpb') || a.key.startsWith('rpx'))) return;
  const d = a.def, s = d.startup, end = s + d.active, ph = e.attackPhase(), sc = k(e);
  e.dmgTakenMul = 1;
  // 슈퍼아머: 예고는 armor.windup만큼 맞기 전엔 안 끊기고, 휘두르는 순간은 안 끊김 (응징 틈은 아래 공격별)
  if (ph !== 'recovery') { e.poise = R.armor.windup; if (ph === 'active') e.armorAcc = Math.min(e.armorAcc, -1e6); }
  else if (!a.rpRec) { a.rpRec = true; e.poise = e.def.poise; e.armorAcc = 0; }
  const tg = e.target ?? g.player;
  // 예고 앞쪽까지는 라인(z)을 따라옴 — 외골격은 무기(총구·집게)가 그 라인에 오게
  if (ph === 'startup' && tg && ['rpbSlam', 'rpbCharge', 'rpbGrab', 'rpbHurl', 'rpxClaw', 'rpxGun', 'rpxFlame'].includes(a.key) && a.t < s * R.track.until) {
    const off = a.key === 'rpxGun' && hasGun(e) ? muzzle(e)[2] - e.z : a.key === 'rpxClaw' && hasClaw(e) ? clawTip(e)[2] - e.z : 0;
    const st = (a.key === 'rpxClaw' ? R.claw.track : R.track.speed * (exoOn(e) ? .8 : 1)) * dt;   // 집게는 몸 앞쪽(화면 쪽)으로 멀리 나와 있어 빨리 맞춤
    e.z = clamp(e.z + clamp(tg.z - off - e.z, -st, st), LANE.zMin, LANE.zMax);
  }
  switch (a.key) {
    case 'rpbSlam': slamTick(e, a, d, dt, ph, s, end, sc); break;
    case 'rpbCharge': chargeTick(e, a, d, dt, ph, s, end, sc); break;
    case 'rpbGrab': grabTick(e, a, d, dt, ph, s, end, sc, false); break;
    case 'rpxClaw': grabTick(e, a, d, dt, ph, s, end, sc, true); break;
    case 'rpbHurl': hurlTick(e, a, d, dt, ph, s, end, sc); break;
    case 'rpbBoard': boardTick(e, a, d, dt, ph, s, end); break;
    case 'rpxWreck': wreckTick(e, a, d, dt, ph, s, end); break;
    case 'rpbPilot': if (ph === 'active' && !a.rpDone) { a.rpDone = true; for (const v of g.actors) if (v.team === 'hero' && canHit(e, v, d) && (v.x - e.x) * e.facing > -.2 && Math.abs(v.x - e.x) < 1.9 * sc && Math.abs(v.z - e.z) < .7) hit(e, v, d, { knockdown: false, hitstun: .3, launch: 0 }); } break;
    case 'rpxGun': gunTick(e, a, d, dt, ph, s, end, sc); break;
    case 'rpxFlame': flameTick(e, a, d, dt, ph, s, end, sc); break;
    case 'rpxStomp': stompTick(e, a, d, dt, ph, s, end, sc); break;
  }
  if (e.rpChainNext && a.t + dt * (e.atkSpeed || 1) >= end + d.recovery) { e.rpChain = e.rpChainNext; e.rpChainNext = null; e.cool = Math.min(e.cool, R.chainGap); }
}

// 충격파 고리 하나 (x, z에서 퍼짐)
function wave(e, x, z, W) { fx(e.game).waves.push({ x, z, y: fl(e.game, x, z, e.y), r: .4, max: W.max * k(e), speed: W.speed, band: W.band, dmg: W.dmg, airY: W.airY, owner: e, hit: new Set() }); }

// ① 두 주먹 내려찍기
function slamTick(e, a, d, dt, ph, s, end, sc) {
  const g = e.game, S = R.slam;
  if (ph === 'startup' && a.t > s * .6 && Math.random() < .3) g.debris.sparks(e.x - e.facing * .2 * e.scale, e.y + 2.6 * e.scale, e.z + .2, 0x7ff6ff, 1, 1);
  if (a.t >= s && !a.rpImpact) {
    a.rpImpact = true;
    const x = e.x + e.facing * S.reach * sc, z = e.z, y = fl(g, x, z, e.y);
    a.rpMark = [x, y, z];
    for (const v of [...g.actors]) {
      if (!canHit(e, v, d) || Math.abs(v.y - y) > 1.4) continue;
      if (Math.hypot(v.x - x, (v.z - z) * 1.15) > S.hitR * sc + (v.radius ?? .35)) continue;
      a.rpWaveHit ??= new Set(); a.rpWaveHit.add(v);
      hit(e, v, d, { dir: sign(v.x - e.x) || e.facing, launch: 6.5 });
    }
    wave(e, x, z, S.wave);
    fx(g).waves[fx(g).waves.length - 1].hit = a.rpWaveHit ?? new Set();   // 주먹에 맞은 몸은 충격파에 또 맞지 않음
    g.debris.puff(x, y + .1, z, [0x9a9284, 0x7a7266, 0x5a544a], 26, 4.5, .22, .7, .6);
    g.debris.sparks(x, y + .2, z + .2, 0xffd27a, 12, 5);
    g.stains?.add?.(x, y, z, 1, 1, .3);
    g.sfx?.('slam'); g.sfx?.('boom', .7); g.shake(.55); g.rumble?.(160, .8);
  }
  // 주먹이 바닥에 박힘: 응징 틈 (움찔하지 않는 대신 더 아프게 맞음)
  const stuck = ph === 'recovery' && a.t < end + S.stuck;
  if (stuck) {
    if (!e.rpStuck) { e.rpStuck = true; g.texts.add(e.x, e.y + 2.7 * e.scale, e.z, S.stuckText, 'item'); }
    e.armorAcc = -1e9; e.dmgTakenMul = S.stuckMul; e.vx = 0; e.vz = 0;
    if (Math.random() < dt * 6 && a.rpMark) g.debris.puff(a.rpMark[0], a.rpMark[1] + .1, a.rpMark[2], [0x9a9284, 0x7a7266], 2, 1, .14, .4, .3);
  } else if (e.rpStuck) { e.rpStuck = false; e.armorAcc = 0; }
}

// ② 돌진 박치기
function chargeTick(e, a, d, dt, ph, s, end, sc) {
  const g = e.game, C = R.charge;
  if (ph === 'startup') {   // 발로 바닥을 긁으며 머리를 숙임 (흙먼지)
    e.vx = e.vz = 0;
    if (Math.random() < dt * 14) g.debris.puff(e.x - e.facing * .5 * e.scale, e.y + .1, e.z, [0x9a9284, 0x7a7266], 2, 1.5, .16, .5, .2);
    if (Math.floor(a.t * 3) !== Math.floor((a.t - dt) * 3)) g.sfx?.('thud', .6);
    a.rpLineZ = e.z;
    return;
  }
  if (ph === 'active' && !a.rpBump) {
    e.vx = e.facing * C.speed * e.legFactor(); e.vz = 0; e.wantMove = true; e.walkPhase += dt * 16;
    if (Math.random() < .6) g.debris.puff(e.x - e.facing * .6 * e.scale, e.y + .15, e.z, [0x9a9284, 0x7a7266], 1, 1.5, .18, .5, .2);
    a.rpHits ??= new Set();
    for (const v of [...g.actors]) {
      if (a.rpHits.has(v) || !canHit(e, v, d) || v.state === 'down') continue;
      if (Math.abs(v.x - (e.x + e.facing * .5 * e.scale)) > .7 * e.scale + (v.radius ?? .35) || Math.abs(v.z - e.z) > .75 || Math.abs(v.y - e.y) > 1.5) continue;
      a.rpHits.add(v);
      const ff = v.team === e.team;
      if (hit(e, v, d, { dir: e.facing, launch: ff ? 5 : 7, knock: ff ? 11 : d.knock }) && ff) { if (v.dead) g.goreBonus(v, 'rpRam'); else v.flung = { owner: e, hit: new Set([e]) }; }
    }
    // 화면 끝·벽·낭떠러지 앞: 머리를 박음 → 멍함
    const hw = (g.halfAt?.(e.z, e.y + 1) ?? g.viewHalf) - .9 * e.scale, edge = (e.x - g.camX) * e.facing > hw;
    const nx = e.x + e.facing * .8 * e.scale, fh = g.floorAt(nx, e.z), wall = fh > e.y + .5 || fh < -90 || g.wallAt?.(nx, e.z, e.y);
    if (edge || wall) {
      a.rpBump = true; a.rpDaze = C.wallDaze; a.t = Math.max(a.t, end);
      e.vx = -e.facing * 2.5; e.vy = 3; e.grounded = false;
      g.shake(.5); g.sfx?.('crush'); g.sfx?.('slam', .7);
      g.debris.puff(e.x + e.facing * .7 * e.scale, e.y + 1.8 * e.scale, e.z, [0x9a9284, 0x7a7266, 0x6a5a4a], 20, 3, .2, .6, .3);
      g.texts.add(e.x, e.y + 2.7 * e.scale, e.z, C.dazeText, 'item');
    }
    return;
  }
  // 멍함 (벽에 박았을 때만 — 그 밖엔 미끄러지며 멈춤)
  e.vx *= Math.pow(.03, dt);
  if (a.rpDaze > 0) {
    a.rpDaze -= dt;
    if (a.rpDaze > 0) a.t = Math.min(a.t, end + .05);   // 멍한 동안 공격 끝(회복)으로 넘어가지 않음
    e.armorAcc = e.poise; e.dmgTakenMul = C.dazeMul;
    if (Math.random() < dt * 8) g.debris.sparks(e.x + rand(-.3, .3), e.y + 2.55 * e.scale, e.z + .2, 0xfff0a0, 1, 1.5);   // 머리 위 별
  } else e.armorAcc = e.poise;
}

// ③ 잡아 던지기 (맨몸) / ⑥ 집게 잡기 (외골격): 뻗음 → 잡히면 들어 올림(J 연타로 빠져나옴) → 못 빠져나오면 바닥에 내리꽂음
function grabTick(e, a, d, dt, ph, s, end, sc, claw) {
  const g = e.game, G = claw ? R.claw : R.grab;
  const tip = () => claw ? clawTip(e) : handTip(e);
  if (ph === 'startup') { e.vx = 0; if (claw && Math.random() < dt * 12) { const p = clawTip(e); g.debris.sparks(p[0], p[1], p[2] + .2, 0x7ff6ff, 1, 1); } return; }
  const H = a.rpHold;
  if (ph === 'active' && !H) {
    if (!a.rpLunge) { a.rpLunge = true; e.vx = e.facing * (claw ? 3 : 5); g.sfx?.('swing'); }
    const p = tip();
    for (const v of g.actors) {
      if (v.team !== 'hero' || !canHit(e, v, d) || v.state === 'down' || v.state === 'getup' || v.invuln > 0) continue;
      const fx0 = (v.x - e.x) * e.facing;
      if (fx0 < .2 || fx0 > (claw ? G.reach : G.reach) * sc + .4) continue;
      if (Math.abs(v.z - (claw ? p[2] : e.z)) > (claw ? .9 : .7) || Math.abs(v.y - e.y) > 1.2) continue;
      if (!applyHit(g, v, { attacker: e, dmg: 3 * e.power, knock: 0, dir: e.facing, zone: 'mid', knockdown: false, sever: 0, mode: 'crush', hitstun: 99, hitstop: .1, shake: .2 }) || v.state !== 'hurt') continue;
      a.rpHold = { v, t: 0, mash: 0, decay: 0, tick: G.tick ?? 9 };
      e.vx = 0; g.sfx?.(claw ? 'clang' : 'thud', 1);
      if (v === g.player) g.texts.add(v.x, v.y + 2.5, v.z, R.grab.text, 'item');
      break;
    }
    return;
  }
  if (H) {
    const v = H.v;
    if (v.dead || v.remove || v.state !== 'hurt') { a.rpHold = null; a.t = Math.max(a.t, end); return; }
    a.t = Math.min(a.t, s + d.active * .9);   // 잡고 있는 동안은 공격 시간이 멈춤
    H.t += dt; e.vx = e.vz = 0;
    // 들어 올림: 손(집게) 끝에 매달림 (화면 깊이는 걷는 길 안으로)
    const p = tip(), lift = Math.min(1, H.t / .35);
    v.x = p[0] - e.facing * (claw ? .1 : .2); v.z = clamp(p[2], LANE.zMin, LANE.zMax);
    v.y = Math.max(fl(g, v.x, v.z, v.y), p[1] - (claw ? .95 : 1.0) * lift); v.vx = v.vy = v.vz = 0; v.grounded = false; v.hitstun = v.st + 1;
    if (claw && (H.tick -= dt) <= 0) {   // 집게가 쥐어짬: 쇳소리 + 작은 피해
      H.tick = G.tick; v.hp = Math.max(1, v.hp - G.tickDmg * e.power); v.flash = .08;
      g.onDamage?.(v, G.tickDmg, { attacker: e, dmg: G.tickDmg }, false); g.sfx?.('crush', .6); g.bleed(v.x, v.y + 1, v.z, e.facing, 3);
      g.debris.sparks(p[0], p[1], p[2] + .2, 0xffd27a, 4, 2.5);
    }
    // J 연타로 빠져나오기 (주인공) / 펄리수는 스스로
    let free = false;
    if (v === g.player) {
      if ((H.decay -= dt) <= 0) { H.decay = G.mashDecay; H.mash = Math.max(0, H.mash - 1); }
      if (g.input?.pressed('KeyJ')) { H.mash++; H.decay = G.mashDecay; v.wriggle = .14; g.debris.sparks(v.x, v.y + 1.2, v.z + .2, 0xffffff, 3, 3); }
      free = H.mash >= (claw && e.rpRage ? G.rageMash : G.mash);
    } else free = H.t > G.botEscape;
    if (free) {
      v.hitstun = 0; v.setState('idle'); v.invuln = .6; v.vx = -e.facing * 3; v.vy = 3; v.buffer = 0;
      g.texts.add(v.x, v.y + 2.4, v.z, R.grab.freeText, 'item'); g.sfx?.('clang');
      a.rpHold = null; a.rpStagger = true; a.t = Math.max(a.t, end); e.rpEscapes = (e.rpEscapes ?? 0) + 1;
      return;
    }
    if (H.t >= G.window) {   // 바닥에 내리꽂음 / 내동댕이
      a.rpHold = null; v.hitstun = 0;
      v.y = fl(g, v.x, v.z, v.y) + .3;
      hit(e, v, d, { dir: e.facing, launch: 7.5, knock: claw ? 9 : 4 });
      g.shake(.5); g.sfx?.('slam'); g.debris.puff(v.x, v.y, v.z, [0x9a9284, 0x7a7266], 18, 3, .2, .6, .3);
      a.t = Math.max(a.t, end); e.rpSlams = (e.rpSlams ?? 0) + 1;
      return;
    }
    return;
  }
  // 회복: 빗나감(허탕) / 빠져나감(휘청) — 응징 틈
  if (ph === 'recovery') {
    e.vx *= Math.pow(.02, dt);
    if (!a.rpMissShown && !a.rpStagger && !a.rpHoldDone) { a.rpMissShown = true; if (!e.rpSlamsLast || e.rpSlamsLast === e.rpSlams) g.texts.add(e.x, e.y + 2.7 * e.scale, e.z, R.grab.missText, 'item'); e.rpSlamsLast = e.rpSlams; }
    e.armorAcc = e.poise;
    if (a.rpStagger) e.dmgTakenMul = R.claw.staggerMul;
  }
}

// ④ 졸개 던지기
function hurlTick(e, a, d, dt, ph, s, end, sc) {
  const g = e.game, Hl = R.hurl;
  if (ph === 'startup') {
    e.vx = 0;
    if (!a.rpDrop && a.t > s * .05) {   // 천막 위에서 졸개가 뛰어내림 (두목 손 바로 위)
      a.rpDrop = true;
      a.rpMinion = dropMinion(e, e.x + e.facing * .5 * e.scale);
      a.rpMinion.z = e.z + .2; a.rpMinion.vy = -2;
    }
    const m = a.rpMinion;
    if (m && !a.rpPicked && a.t > s * Hl.pickAt && !m.dead && !m.remove) { a.rpPicked = true; m.rpHeld = e; m.interrupt?.(); g.sfx?.('thud'); }
    return;
  }
  if (ph === 'active' && !a.rpThrown) {
    a.rpThrown = true;
    const m = a.rpMinion;
    if (m && m.rpHeld === e && !m.dead && !m.remove) {
      m.rpHeld = null; m.heldU = 0; m.fall = 0;
      m.setState('down'); m.downT = 0; m.hitstun = 0;
      const p = handTip(e);
      m.x = p[0]; m.y = p[1] - .4; m.z = e.z;
      // 겨눈 목표 앞에서 허리 높이로 내려오게 (머리 위로 넘어가지 않게): 날아가는 시간 = 거리 / 속도
      const tg = e.target ?? g.player, dist = clamp(Math.abs((tg?.x ?? m.x) - m.x), Hl.minDist, Hl.maxDist), tt = dist / Hl.speed;
      m.vx = e.facing * Hl.speed; m.vy = (Hl.aimY + fl(g, m.x, m.z, e.y) - m.y + .5 * GRAVITY * tt * tt) / tt; m.vz = 0; m.grounded = false;
      m.flung = { owner: e, hit: new Set([e]) };
      fx(g).thrown.push({ m, owner: e, t: 0, hit: new Set() });
      g.sfx?.('swing'); g.shake(.15);
    }
  }
  if (ph === 'recovery') e.armorAcc = e.poise;
}
// 두목이 들고 있는 졸개 (enemy.update → 여기, 몸을 두목 머리 위에 붙임)
export function rpHeldTick(m, dt) {
  const e = m.rpHeld, g = m.game;
  if (!e || e.dead || e.remove || e.attack?.key !== 'rpbHurl') { m.rpHeld = null; m.heldU = 0; m.fall = 0; m.setState('down'); m.downT = 0; return false; }
  const p = handTip(e);
  m.x = p[0] - e.facing * .2; m.y = p[1] - .15; m.z = e.z + .1; m.vx = m.vy = m.vz = 0; m.grounded = false;
  if (m.state !== 'hurt') m.setState('hurt'); m.hitstun = 99;
  m.facing = -e.facing; m.fall = Math.PI / 2; m.heldU = 1;
  m.pose(dt);
  const t = g.time * 14, P = m.parts;   // 버둥버둥
  P.legF.rz = .15 + Math.max(0, Math.sin(t)) * .7; P.legB.rz = .15 + Math.max(0, -Math.sin(t)) * .7;
  P.armF.rz = 1.3 + Math.sin(t * 1.3) * .8; P.armB.rz = 1.3 - Math.sin(t * 1.3) * .8;
  return true;
}

// ⑤ 회전포 연사: 예고 줄(총구 라인) → 예광탄
function gunTick(e, a, d, dt, ph, s, end, sc) {
  const g = e.game, G = R.gun;
  if (!hasGun(e)) { a.t = Math.max(a.t, end + d.recovery); return; }
  const m = muzzle(e);
  a.rpSpin = (a.rpSpin ?? 0) + dt * (ph === 'startup' ? 6 + 30 * (a.t / s) : ph === 'active' ? 40 : 40 * Math.max(0, 1 - (a.t - end) / .6));
  if (ph === 'startup') {
    e.vx = 0;
    if (a.t < s * G.lockAt || a.rpLineZ == null) a.rpLineZ = clamp(m[2], LANE.zMin - .3, LANE.zMax + .3);
    if (!g.gunOn?.('cannon') && Math.floor(a.rpSpin / 2) !== Math.floor((a.rpSpin - dt * 30) / 2) && Math.random() < .5) g.sfx?.('clang', .3);   // [gunsfx] 새 총소리면 총열 '위잉'(gunsfx.js)이 맡음
    return;
  }
  if (ph === 'active') {
    e.vx = 0;
    // 총구 불꽃 + 탄피
    g.debris.sparks(m[0], m[1], m[2], 0xffd27a, 2, 3);
    if (Math.random() < dt * 30) g.debris.spawn(m[0] - e.facing * .5, m[1] + .2, m[2], -e.facing * rand(1, 3), rand(2, 4), rand(-1, 1), .72, .6, .28, .06, .8, 1);
    a.rpTick = (a.rpTick ?? 0) - dt;
    if (a.rpTick > 0) return;
    a.rpTick = G.tick;
    if (!g.gunSfx?.('cannon', { x: m[0], owner: e }) && Math.floor(a.t / .14) !== Math.floor((a.t - G.tick) / .14)) g.sfx?.('shot', .35);   // [gunsfx] 회전포 (config.js GUN_SFX.cannon, 예전 모드면 합성 'shot')
    const z = a.rpLineZ, hw = (g.halfAt?.(z) ?? g.viewHalf) + 1, x1 = g.camX + e.facing * hw;
    // 탄이 닿는 곳: 라인 위 가장 가까운 몸 (없으면 바닥에 튐)
    let best = null, bd = Math.min(G.range, Math.abs(x1 - m[0]));
    a.rpN ??= new Map();
    for (const v of g.actors) {
      if (!canHit(e, v, d) || v.state === 'down') continue;
      const dx = (v.x - m[0]) * e.facing;
      if (dx < -.3 || dx > bd || Math.abs(v.z - z) > G.band || Math.abs(v.y - e.y) > 1.5) continue;
      best = v; bd = dx;
    }
    const hx = m[0] + e.facing * (best ? bd : bd * rand(.4, 1));
    a.rpTracers ??= [];
    a.rpTracers.push({ x0: m[0], y0: m[1], z0: m[2], x1: hx, y1: best ? best.y + 1.0 * best.scale : fl(g, hx, z, e.y) + .05, z1: z, t: g.time });
    if (a.rpTracers.length > 10) a.rpTracers.shift();
    if (best) {
      const n = a.rpN.get(best) ?? 0;
      if (n < G.hitMax) {
        a.rpN.set(best, n + 1);
        const ff = best.team === e.team, last = n + 1 >= G.hitMax;
        hit(e, best, d, { dir: e.facing, knockdown: last, launch: last ? 5 : 0, hitstun: G.stun, hitstop: .02, shake: .05, mode: ff ? 'cut' : 'crush', sever: ff ? 1.4 : .3 });
        g.debris.sparks(best.x, best.y + 1.0 * best.scale, best.z + .2, 0xfff0c0, 4, 3);
        if (ff && best.dead) g.goreBonus(best, 'rpShred');
      }
    } else { g.gunSfx?.('ground', { x: hx });   // [gunsfx] 바닥에 튐
      g.debris.puff(hx, fl(g, hx, z, e.y) + .05, z, [0x9a9284, 0x7a7266], 3, 1.6, .1, .3, .5); g.debris.sparks(hx, fl(g, hx, z, e.y) + .1, z + .1, 0xffd27a, 3, 3); }
    return;
  }
  // 포신 과열: 연기 + 응징 틈
  e.armorAcc = e.poise; e.dmgTakenMul = G.overheat;
  if (!e.rpDizzy) { e.rpDizzy = true; g.texts.add(e.x, e.y + 3.2 * e.scale, e.z, G.overText, 'item'); }
  if (Math.random() < dt * 14) g.debris.puff(m[0], m[1] + .1, m[2], [0x8a8478, 0x6a6660, 0xd8d4cc], 1, .6, .16, .8, -.8);
}

// ⑦ 화염 분사
function flameTick(e, a, d, dt, ph, s, end, sc) {
  const g = e.game, F = R.flame, p = nozzle(e);
  if (ph === 'startup') { e.vx = 0; if (Math.random() < dt * 20) g.debris.puff(p[0], p[1], p[2], [0xffa040, 0xff7020], 1, .5, .1, .3, -.2); return; }
  if (ph === 'active') {
    e.vx = 0;
    // 불길 입자: 분사구에서 앞으로 길게 (멀수록 커지며 피어오름)
    const n = Math.ceil(dt * 260);
    for (let i = 0; i < n; i++) {
      const c = [[1, .92, .45], [1, .7, .15], [1, .5, .08], [.92, .3, .06], [.45, .4, .38]][Math.floor(Math.random() * 5)];
      const sp = 8 + Math.random() * 3.5, an = rand(-F.half, F.half) * .8;
      g.debris.spawn(p[0], p[1], p[2], e.facing * sp * Math.cos(an), rand(-.4, 1.2), sp * Math.sin(an), c[0], c[1], c[2], .14 + Math.random() * .2, .38 + Math.random() * .2, -0.4);
    }
    if (Math.floor(a.t * 5) !== Math.floor((a.t - dt) * 5)) g.sfx?.('flame', .8);
    a.rpTick = (a.rpTick ?? 0) - dt;
    if (a.rpTick > 0) return;
    a.rpTick = F.tick;
    const L = F.len * sc;
    for (const v of [...g.actors]) {
      if (!canHit(e, v, d)) continue;
      const dx = (v.x - p[0]) * e.facing, dz = Math.abs(v.z - p[2]);
      if (dx < -.3 || dx > L || dz > .5 + Math.max(0, dx) * Math.tan(F.half) || Math.abs(v.y - e.y) > 1.6) continue;
      if (v.team === e.team) { if (g.ignite(v, F.burn, e)) g.debris.puff(v.x, v.y + 1, v.z, [0xffa040], 4, 1, .12, .3, -.4); hit(e, v, d, { knockdown: false, hitstun: .2, hitstop: 0, shake: 0, mode: 'crush', dmg: d.dmg }); if (v.dead) g.goreBonus(v, 'burn'); continue; }
      hit(e, v, d, { dir: e.facing, knockdown: false, hitstun: .32, hitstop: .02, shake: .05, launch: 0 });
      v.flash = 0; g.debris.puff(v.x, v.y + 1, v.z, [0xffa040, 0xff7020], 3, 1, .12, .3, -.4);
    }
    return;
  }
  // 열 배출: 등 통풍구에서 김 + 응징 틈
  e.armorAcc = e.poise; e.dmgTakenMul = F.vent;
  if (!e.rpDizzy) { e.rpDizzy = true; g.texts.add(e.x, e.y + 3.2 * e.scale, e.z, F.ventText, 'item'); }
  if (Math.random() < dt * 20) { const q = partPoint(e, 'torso', [-.55, rand(.3, .9), rand(-.4, .4)]); g.debris.puff(q[0], q[1], q[2], [0xd8d4cc, 0xb8b4ac], 1, 1.4, .22, .7, -1); }
}

// ⑧ 발 구르기
function stompTick(e, a, d, dt, ph, s, end, sc) {
  const g = e.game, S = R.stomp;
  if (ph === 'startup') { e.vx = 0; a.rpMark = [e.x + e.facing * .5 * e.scale, fl(g, e.x, e.z, e.y), e.z + .4]; return; }
  if (a.rpImpact) { e.armorAcc = e.poise; return; }
  a.rpImpact = true;
  const [x, y, z] = a.rpMark;
  for (const v of [...g.actors]) {
    if (v === e || !canHit(e, v, { bossFF: true }) || Math.abs(v.y - y) > 1.6) continue;
    const dist = Math.hypot(v.x - x, (v.z - z) * 1.2);
    if (dist > S.crushR * sc + (v.radius ?? .35) * .5) continue;
    if (v.team === 'hero') hit(e, v, d, { dir: sign(v.x - x) || e.facing, launch: 6 });
    else pancake(e, v, sign(v.x - x) || e.facing);
  }
  wave(e, x, z, S.wave);
  for (let i = 0; i < 24; i++) { const an = i / 24 * Math.PI * 2; g.debris.puff(x + Math.cos(an) * 1.6, y + .1, z + Math.sin(an) * 1.2, [0x9a9284, 0x7a7266, 0x5a544a], 1, 3, .22, .7, .6); }
  g.debris.sparks(x, y + .2, z + .3, 0xffd27a, 14, 6);
  g.sfx?.('slam'); g.sfx?.('boom', .9); g.sfx?.('crush'); g.shake(.7); g.rumble?.(220, .9);
  if (e.rpRage && g.enemies.filter(m => !m.dead && !m.remove && !m.isBoss).length < R.maxMinions + 1) dropMinion(e, 0);   // 과열: 쿵 소리에 천막에서 졸개가 떨어짐
}
// 외골격 발에 깔린 졸개: 납작하게 터짐 (여왕 엉덩이와 같은 고어 보너스)
function pancake(e, v, dir) {
  const g = e.game, y = fl(g, v.x, v.z, v.y);
  const h = { attacker: e, dmg: 999, knock: 1, dir, zone: 'all', knockdown: true, sever: 0, mode: 'crush', strong: true, hitstop: 0, shake: 0 };
  if (v.team === e.team) h.ff = e;
  v.invuln = 0;
  if (v.state === 'down' || v.state === 'getup') v.setState('idle');
  applyHit(g, v, h);
  if (!v.dead) return;
  g.bleed(v.x, y + .2, v.z, dir, 30); g.bleed(v.x, y + .2, v.z, -dir, 20);
  for (let i = 0; i < 5; i++) g.stains?.add?.(v.x + rand(-.6, .6), y, v.z + rand(-.4, .4), 1, 1, .7);
  if (!v.remove && v.destructible) v.spikeShred?.(true);
  spawnMeat(g, v.x, y, v.z, 'patty', 1);
  g.goreBonus(v, 'pancake');
}

// ------------------------------------------------------------------ 전환: 로봇에 올라탐 (rpbBoard)
function boardTick(e, a, d, dt, ph, s, end) {
  const g = e.game, rb = e.rpRobot;
  e.vx = e.vz = 0; e.invuln = .3;
  if (ph === 'startup') {   // 포효: 웅크려 몸을 떨며 김을 뿜음
    if (!a.rpRoar) { a.rpRoar = true; g.banner?.(R.board.banner, 2.2); g.scream?.('taunt', e); g.shake(.35); }
    if (Math.random() < dt * 10) g.debris.puff(e.x + e.facing * .3 * e.scale, e.y + 2.3 * e.scale, e.z + .1, [0xd8d4cc, 0xb8b4ac], 1, 1, .16, .6, -1);
    if (rb) e.facing = sign(rb.x - e.x) || e.facing;
    a.rpFrom = [e.x, e.y, e.z];
    return;
  }
  if (ph === 'active' && rb) {   // 높이 뛰어 로봇 조종석으로
    const u = Math.min(1, (a.t - s) / d.active), o = a.rpFrom;
    e.x = o[0] + (rb.x - o[0]) * ease(u); e.z = o[2] + (rb.z - o[2]) * ease(u);
    e.y = o[1] + (rb.y + 1.6 - o[1]) * u + Math.sin(u * Math.PI) * 4.2; e.vy = 0; e.grounded = false;
    if (!a.rpJump) { a.rpJump = true; g.sfx?.('jump'); g.debris.puff(o[0], o[1] + .1, o[2], [0x9a9284, 0x7a7266], 16, 3, .2, .5, .3); g.shake(.2); }
    return;
  }
  if (!a.rpBoarded) { a.rpBoarded = true; board(e, false); }
  // 시동: 전구·경광등이 깜빡이며 켜지고 김을 뿜음
  const r = (a.t - end) / d.recovery;
  e.tintRage = r < .8 ? (Math.floor(g.time * (6 + r * 14)) % 2 ? POWER : DARK) : null;
  if (Math.random() < dt * 14) { const p = partPoint(e, 'torso', [-.5, rand(.2, .9), rand(-.6, .6)]); g.debris.puff(p[0], p[1], p[2], [0xd8d4cc, 0xb8b4ac], 1, 1.4, .22, .7, -1); }
  if (Math.random() < dt * 6) { const p = partPoint(e, 'torso', [rand(-.3, .4), rand(.6, 1.0), rand(-.8, .8)]); g.debris.sparks(p[0], p[1], p[2] + .3, 0xffd27a, 4, 3); }
  if (Math.floor(r * 4) !== Math.floor((a.t - dt - end) / d.recovery * 4)) { g.sfx?.('clang', .7); g.shake(.12); }
}
// 외골격으로 바꿈 (instant = 무기방 바로 2차전)
function board(e, instant) {
  const g = e.game, rb = e.rpRobot, S = fx(g);
  if (rb) { e.x = rb.x; e.z = rb.z; e.y = rb.y; e.facing = rb.facing; S.dummies.splice(S.dummies.indexOf(rb), 1); e.rpRobot = null; }
  e.model = getModel(g.r, 'rp_boss_exo'); e.modelKey = 'rp_boss_exo';
  e.scale = R.exo.scale; e.radius = .32 * e.scale * 1.3;
  e.def = { ...ENEMIES.rp_boss, name: R.exo.name, speed: R.exo.speed, poise: R.exo.poise, scale: R.exo.scale, model: 'rp_boss_exo' };
  e.poise = R.exo.poise;
  e.destructible = false;   // 피 대신 기름 (부위는 exoDamage·breakPart가 직접)
  e.blood = null;
  e.rpPhase = 2; e.rpBroken = new Set(); e.rpRage = false; e.atkSpeed = 1;
  e.rpFloor = null; e.maxHp = Math.round(R.hp2 * e.rpHpMul); e.hp = e.maxHp; e.rpFloor = 1;
  harden(e);
  e.grounded = true; e.vy = 0; e.cool = .8; e.rpSummonT = R.summonEvery * .6;
  g.shake(.5); g.sfx?.('slam'); g.sfx?.('engine');
  g.debris.puff(e.x, e.y + .2, e.z, [0x9a9284, 0x7a7266], 24, 4, .22, .6, .4);
  if (instant) { e.tintRage = null; e.interrupt(); e.setState('idle'); }
  else if (R.board.food) g.supplyDrop?.(R.board.food);   // [rpease] 1차전을 깨면 회복 음식 (2026-12-08 사용자 "1차전을 깨면 회복음식을 줘")
}

// ------------------------------------------------------------------ 외골격 피해: 기름·나사·불꽃, 체력 비율에 따라 부위가 떨어짐
function exoDamage(e, dmg) {
  const g = e.game, now = g.time ?? 0;
  if (now - (e.rpFxT ?? -9) > .06) {
    e.rpFxT = now;
    const p = partPoint(e, 'torso', [rand(-.2, .5), rand(.1, .9), rand(-.7, .7)]);
    for (let i = 0; i < Math.min(10, 2 + dmg / 3); i++) g.debris.spawn(p[0], p[1], p[2] + .3, rand(-2.5, 2.5), rand(1, 4), rand(-1, 2), .06, .05, .045, rand(.06, .11), rand(.6, 1.1), 1);   // 검은 기름 방울
    if (Math.random() < .6) for (let i = 0; i < 2; i++) g.debris.spawn(p[0], p[1], p[2] + .3, rand(-3, 3), rand(2, 5), rand(-1, 2), .62, .6, .56, .06, rand(.8, 1.3), 1.2);   // 나사·볼트
    g.debris.sparks(p[0], p[1], p[2] + .3, 0xffd27a, 5, 4);
  }
  const frac = (e.hp - dmg) / e.maxHp;
  for (const [part, f] of R.breaks) if (!e.rpBroken.has(part) && frac <= f) breakPart(e, part);
}
const PART_NAME = { head: '별 간판이 떨어짐', armF: '집게 팔이 떨어짐', armB: '회전포 팔이 떨어짐' };
function breakPart(e, part) {
  const g = e.game, S = fx(g), child = { armF: 'handF', armB: 'handB' }[part];
  e.rpBroken.add(part);
  if (e.attack && ((part === 'armB' && e.attack.key === 'rpxGun') || (part === 'armF' && e.attack.key === 'rpxClaw'))) { const h = e.attack.rpHold; if (h) { h.v.hitstun = 0; h.v.setState('idle'); h.v.invuln = .5; } e.interrupt(); e.setState('idle'); }
  const root = e.rootMatrix(RM), keys = [part, ...(child ? [child] : [])];
  const mats = keys.map(kk => mat4.copy(mat4.create(), e.partMatrix(kk, root, PM))), meshes = keys.map(kk => e.model.parts[kk].mesh);
  // 부서지는 철판 조각 + 기름 + 나사 + 불꽃
  keys.forEach((kk, i) => g.debris.burst(e.model.parts[kk].voxels, mats[i], { frac: .18, size: .12, spread: 3.2, impulse: [e.facing * -1, 2, 1] }));
  const c = mat4.point([0, 0, 0], mats[mats.length - 1], 0, 0, 0), c0 = mat4.point([0, 0, 0], mats[0], 0, 0, 0);
  const cen = [(c[0] + c0[0]) / 2, (c[1] + c0[1]) / 2, (c[2] + c0[2]) / 2];
  for (let i = 0; i < 30; i++) g.debris.spawn(c0[0], c0[1], c0[2] + .3, rand(-3, 3), rand(1, 5), rand(-1, 2.5), .06, .05, .045, rand(.07, .13), rand(.8, 1.4), 1);
  for (let i = 0; i < 10; i++) g.debris.spawn(c0[0], c0[1], c0[2] + .3, rand(-4, 4), rand(2, 6), rand(-1, 2.5), .62, .6, .56, .07, rand(1, 1.6), 1.2);
  g.debris.sparks(c0[0], c0[1], c0[2] + .3, 0xffd27a, 26, 6); g.debris.sparks(c0[0], c0[1], c0[2] + .3, 0xffffff, 10, 5);
  g.debris.puff(c0[0], c0[1], c0[2], [0x3a3632, 0x55504a, 0xffa040], 16, 2.5, .25, .8, -.4);
  S.parts.push({ mats, meshes, c: cen, off: [0, 0, 0], vel: [-e.facing * rand(1.5, 3), rand(3, 5), rand(.5, 1.5)], ang: 0, spin: rand(-4, 4), rad: part === 'head' ? .35 : .45, age: 0, rest: false });
  for (const kk of keys) { e.parts[kk].alive = false; }
  g.texts.add(e.x, e.y + 3.4 * e.scale, e.z, PART_NAME[part], 'item');
  g.sfx?.('crush'); g.sfx?.('boom', .6); g.sfx?.('clang'); g.shake(.4);
  g.goreBonus(e, 'shatter');
  // [rpease] 멍함 = 응징 틈 (2026-12-08 사용자가 고른 안 2): 하던 공격을 끊고 제자리에서 비틀거림, 받는 피해 R.breakStun.mul배
  const B = R.breakStun, k0 = e.attack?.key;
  if (B && k0 !== 'rpbBoard' && k0 !== 'rpxWreck' && !e.rpBreakDue) {
    if (e.attack) { e.interrupt(); e.setState('idle'); }
    e.rpStunT = B.time; e.rpStunEnd = g.time + B.time; e.rpChain = null; e.cool = Math.max(e.cool, .3);
    g.texts.add(e.x, e.y + 3.0 * e.scale, e.z, B.text, 'item');
    g.stunLog = (g.stunLog ?? 0) + 1;   // 확인용 (테스트)
  }
}

// ------------------------------------------------------------------ 끝: 외골격이 무너짐 → 두목이 튕겨 나옴 (rpxWreck)
function wreckTick(e, a, d, dt, ph, s, end) {
  const g = e.game;
  e.vx = e.vz = 0; e.invuln = .3;
  if (ph === 'startup') {   // 여기저기 폭발하며 비틀거림
    if (!a.rpStart) { a.rpStart = true; g.shake(.5); g.sfx?.('boom'); g.banner?.('외골격이 무너진다', 1.6); e.tintRage = null; }
    if (Math.random() < dt * 5) {
      const p = partPoint(e, 'torso', [rand(-.5, .5), rand(.1, 1.0), rand(-.9, .9)]);
      g.debris.puff(p[0], p[1], p[2], [0xffe14a, 0xff8a1f, 0xd94a2a, 0x3a3632], 18, 3.5, .25, .6, -.3);
      g.debris.sparks(p[0], p[1], p[2] + .3, 0xffd27a, 14, 6);
      for (let i = 0; i < 6; i++) g.debris.spawn(p[0], p[1], p[2] + .3, rand(-3, 3), rand(1, 5), rand(-1, 2.5), .06, .05, .045, rand(.07, .12), rand(.8, 1.2), 1);
      g.sfx?.('boom', .5); g.shake(.25);
    }
    e.tintRage = Math.floor(g.time * 12) % 3 === 0 ? POWER : null;
    return;
  }
  if (a.rpEject) return;
  a.rpEject = true;
  eject(e);
}
function eject(e) {
  const g = e.game, S = fx(g);
  // 잔해: 무릎 꿇고 앞으로 고꾸라진 빈 외골격 (떨어진 부위는 그대로 없음)
  const w = dummy(g, 'rp_boss_exo_empty', e.x, e.z, e.facing, e.scale);
  for (const kk in w.parts) w.parts[kk].alive = e.parts[kk].alive;
  Object.assign(w.parts.legF, { rz: 1.5 }); Object.assign(w.parts.shinF, { rz: -2.3 }); Object.assign(w.parts.legB, { rz: 1.2 }); Object.assign(w.parts.shinB, { rz: -2.2 });
  w.parts.torso.rz = -.45; w.parts.head.rz = -.3; w.parts.armF.rz = .5; w.parts.armB.rz = .3; w.parts.handF.rz = .4; w.parts.handB.rz = .5;
  w.lowered = .75; w.rpKind = 'wreck'; w.tintRage = [.08, .06, .05, .35];
  S.dummies.push(w);
  const cp = partPoint(e, 'torso', RPBOSS_MODEL.cockpit);
  g.debris.puff(cp[0], cp[1], cp[2] + .3, [0xffe14a, 0xff8a1f, 0xd94a2a, 0x3a3632], 40, 5, .3, .8, -.3);
  g.debris.sparks(cp[0], cp[1], cp[2] + .3, 0xffd27a, 30, 8);
  g.sfx?.('boom', 1.2); g.sfx?.('crush'); g.shake(.8); g.rumble?.(300, 1);
  // 두목: 맨몸 모델로 돌아가 조종석에서 튕겨 나옴 (피투성이)
  e.interrupt();
  e.model = getModel(g.r, 'rp_boss'); e.modelKey = 'rp_boss';
  e.scale = ENEMIES.rp_boss.scale; e.radius = .32 * e.scale;
  e.def = { ...ENEMIES.rp_boss, name: R.pilot.name, speed: R.pilot.speed, poise: 0, attacks: ['rpbPilot'] };
  e.poise = 0; e.destructible = true; e.tintRage = null; e.rpRage = false; e.atkSpeed = 1;
  e.rpPhase = 3; e.rpFloor = null;
  e.maxHp = Math.max(10, Math.round(R.pilot.hp * e.rpHpMul)); e.hp = e.maxHp;
  for (const kk in e.parts) { const p = e.parts[kk], mx = (PART_HP_RPB[kk] ?? 0) * e.maxHp; Object.assign(p, { alive: true, hp: mx, max: mx, rz: 0, rx: 0 }); }   // 이제 팔다리도 잘림 (마무리 고어)
  e.blood = null; for (const kk of ['torso', 'head', 'armF', 'armB', 'legF']) e.addBlood(kk, .7);
  e.x = cp[0]; e.y = cp[1]; e.z = clamp(cp[2], LANE.zMin, LANE.zMax);
  e.setState('down'); e.downT = -.6; e.vx = e.facing * 4.5; e.vy = 6.5; e.grounded = false; e.fall = 0;
  e.cool = 1.5; e.invuln = 0;
  g.bleed(e.x, e.y + 1, e.z, e.facing, 40);
  g.texts.add(e.x, e.y + 2.6 * e.scale, e.z, R.pilot.text, 'item');
}

// 마무리 (kill → v.onKilled → 여기, 그다음 game.kill이 최후 비명 'boss' + game.bossDeath가 슬로 모션·산산조각)
function pilotDeath(e, h) {
  const g = e.game;
  if (e.rpPhase !== 3) return;
  if (h?.attacker === g.player || h?.attacker === g.bot) g.goreBonus(e, 'rpPilot');
  for (let i = 0; i < 4; i++) g.bleed(e.x + rand(-.4, .4), e.y + rand(.6, 2) * e.scale, e.z, i % 2 ? 1 : -1, 40);
}

// 공격이 끝나거나 끊김: 들고 있던 몸은 놓아 줌
export function rpbossAttackEnd(e, interrupted) {
  const a = e.rpLastAtk;
  e.dmgTakenMul = 1; e.rpStuck = false; e.rpDizzy = false; e.poise = e.def.poise;
  const H = a?.rpHold;
  if (H && H.v.state === 'hurt') { H.v.hitstun = H.v.st + .1; a.rpHold = null; }
  const m = a?.rpMinion;
  if (m?.rpHeld === e) { m.rpHeld = null; m.heldU = 0; m.fall = 0; m.setState('down'); m.downT = 0; }
  if (interrupted) { e.rpChain = null; e.rpChainNext = null; }
  // 전환 연출이 끊기면(만약) 바로 마무리
  if (a?.key === 'rpbBoard' && !a.rpBoarded && e.rpPhase === 1 && !e.dead) board(e, true);
  if (a?.key === 'rpxWreck' && !a.rpEject && e.rpPhase === 2 && !e.dead) eject(e);
}

// ------------------------------------------------------------------ 판정 (actor.activeFrame → enemy.customActive → 여기) — 모두 tick에서 직접 하므로 기본 판정만 막음
export function rpbossActive(e, a) { return a.def.custom === 'rpboss'; }

// 공격 중이 아닐 때 맞으면 (combat.applyHit → enemy.hitGuard → 여기). true = 피해만 받고 움찔하지 않음 (도살자·여왕과 같음)
export function rpbossGuard(e, dmg, h) {
  if (e.rpPhase === 3) return false;   // 조종석에서 나온 두목은 맞으면 움찔
  if (e.state === 'attack' || e.state === 'down' || e.state === 'getup' || h.explosion) return false;
  if (e.rpStunT > 0) { e.vx += (h.dir || 0) * .2; return true; }   // [rpease] 멍한 동안은 연타 응징 반격 없음
  const g = e.game, A = R.armor, now = g.time;
  e.rpHeat = (e.rpHeat ?? 0) * Math.exp(-(now - (e.rpHeatT ?? now)) / A.burstWin) + dmg; e.rpHeatT = now;
  if (e.rpHeat >= A.burst && e.grounded && e.hp > 0) {
    e.rpHeat = 0; e.interrupt?.();
    start(e, exoOn(e) ? 'rpxStomp' : 'rpbSlam', true); e.cool = Math.max(e.cool, .4);
    return true;
  }
  if (exoOn(e)) { e.vx += (h.dir || 0) * .3; return true; }   // 외골격은 움찔하지 않음 (응징 틈에서만 크게 흔들림)
  if (now - (e.rpFlinchAt ?? -9) < A.flinchGap) { e.vx += (h.dir || 0) * .8; return true; }
  e.rpFlinchAt = now; e.cool = Math.min(e.cool, A.flinchCool);
  return false;
}

// ------------------------------------------------------------------ 바닥 예고·예광탄·충격파·떨어진 부위·빈 로봇 (game.render → 캐릭터 다음)
const FX = new Float32Array(1600 * 7);
const PO = mat4.create(), REST_TINT = [.05, .04, .03, .25];
export function drawRpBossFx(r, g) {
  const S = g.stage?.rpb;
  if (!S) return;
  // 빈 로봇·잔해 (Actor 틀로 그림 — 판정 없음)
  for (const d of S.dummies) {
    if (Math.abs(d.x - g.camX) > g.viewHalf + 8) continue;
    if (d.rpKind === 'robot') { const t = g.time; d.parts.torso.rz = -.08 + Math.sin(t * .7) * .01; d.parts.armF.rz = .1; d.parts.armB.rz = -.05; d.parts.handB.rz = .2; d.parts.legF.rz = .1; d.parts.legB.rz = -.1; }
    d.draw(r);
  }
  // 떨어져 나간 부위
  for (const p of S.parts) {
    if (Math.abs(p.c[0] + p.off[0] - g.camX) > g.viewHalf + 8) continue;
    mat4.identity(PO); mat4.translate(PO, p.c[0] + p.off[0], p.c[1] + p.off[1], p.c[2] + p.off[2]); mat4.rotateZ(PO, p.ang); mat4.rotateX(PO, p.ang * .4); mat4.translate(PO, -p.c[0], -p.c[1], -p.c[2]);
    p.mats.forEach((m0, i) => { mat4.multiply(TM, PO, m0); r.drawMesh(p.meshes[i], TM, p.rest ? REST_TINT : undefined); });
  }
  const RG = R.ring;
  let n = 0;
  const put = (x, y, z, s, c) => { if (n >= 1600) return; const o = n * 7; FX[o] = x; FX[o + 1] = y; FX[o + 2] = z; FX[o + 3] = s; FX[o + 4] = c[0]; FX[o + 5] = c[1]; FX[o + 6] = c[2]; n++; };
  const circle = (x, y, z, rad, c, sz, k2 = 1) => { const m = Math.max(16, Math.round(RG.n * rad / 2.5)); for (let i = 0; i < m; i++) { const t = i / m * Math.PI * 2; put(x + Math.cos(t) * rad, y, z + Math.sin(t) * rad * .85 * k2, sz, c); } };
  // 충격파 고리
  for (const w of S.waves) { circle(w.x, w.y + .06, w.z, w.r, RG.dark, RG.size * 1.3); circle(w.x, w.y + .07, w.z, w.r - .08, [.92, .86, .7], RG.size * 1.05); }
  for (const e of g.enemies) {
    if (e.def.ai !== 'rpboss' || e.dead || !e.attack) continue;
    const a = e.attack, ph = e.attackPhase(), S1 = ph === 'startup', u = S1 ? Math.min(1, a.t / a.def.startup) : 1, sc = k(e);
    const warnC = Math.floor(g.time * 14) % 2 ? RG.warn : RG.dark;
    const fy = (x, z) => fl(g, x, z, e.y) + .05;
    switch (a.key) {
      case 'rpbSlam': if (S1 && u > .25) {   // 주먹이 떨어질 자리 + 충격파가 퍼질 둘레(점선)
        const x = e.x + e.facing * R.slam.reach * sc, z = e.z, y = fy(x, z);
        circle(x, y, z, R.slam.hitR * sc, warnC, RG.size * 1.2);
        if (u > .5) { const m = 48; for (let i = 0; i < m; i += 2) { const t = i / m * Math.PI * 2 + g.time; put(x + Math.cos(t) * R.slam.wave.max * sc * (.5 + .5 * u), y, z + Math.sin(t) * R.slam.wave.max * sc * .85 * (.5 + .5 * u), RG.size * .7, RG.warn); } }
      } break;
      case 'rpbCharge': if (S1) {   // 돌진할 줄: 화면 끝까지 화살촉 점선
        const hw = (g.halfAt?.(e.z) ?? g.viewHalf), x1 = g.camX + e.facing * hw, len = Math.abs(x1 - e.x);
        for (let x = .8; x < len; x += .42) { const px = e.x + e.facing * x, on = (Math.floor(x / .42) + Math.floor(g.time * 12)) % 3 !== 0; put(px, fy(px, e.z), e.z - .32, RG.size * (.6 + .4 * u), on ? warnC : RG.dark); put(px, fy(px, e.z), e.z + .32, RG.size * (.6 + .4 * u), on ? warnC : RG.dark); }
      } break;
      case 'rpbGrab': case 'rpxClaw': if (S1 && u > .2) {   // 손·집게가 닿는 범위 (앞쪽 사각형)
        const reach = (a.key === 'rpxClaw' ? R.claw.reach : R.grab.reach) * sc, z = a.key === 'rpxClaw' && hasClaw(e) ? clawTip(e)[2] : e.z;
        for (let x = .4; x <= reach; x += .3) { const px = e.x + e.facing * x; put(px, fy(px, z), z - .65, RG.size * .9, warnC); put(px, fy(px, z), z + .65, RG.size * .9, warnC); }
        for (let dz = -.65; dz <= .65; dz += .26) { const px = e.x + e.facing * reach; put(px, fy(px, z), z + dz, RG.size * .9, warnC); }
      } break;
      case 'rpbHurl': if (S1 && u > .5) {   // 던질 줄
        const hw = (g.halfAt?.(e.z) ?? g.viewHalf), x1 = g.camX + e.facing * hw, len = Math.abs(x1 - e.x);
        for (let x = 1; x < len; x += .5) { const px = e.x + e.facing * x; put(px, fy(px, e.z), e.z, RG.size * (.5 + .5 * u), (Math.floor(x / .5) + Math.floor(g.time * 10)) % 2 ? warnC : RG.dark); }
      } break;
      case 'rpxGun': {
        if (S1 && a.rpLineZ != null) {   // 예고 줄: 총구 라인을 따라 화면 끝까지 (굳으면 붉은 점선이 빨리 흐름)
          const m = hasGun(e) ? muzzle(e) : [e.x, e.y, e.z], z = a.rpLineZ, hw = (g.halfAt?.(z) ?? g.viewHalf), x1 = g.camX + e.facing * hw, len = Math.min(R.gun.range, Math.abs(x1 - m[0]));
          const locked = u >= R.gun.lockAt, c = locked ? (Math.floor(g.time * 20) % 2 ? RG.fire : RG.dark) : warnC;
          for (let x = .3; x < len; x += .3) { const px = m[0] + e.facing * x; for (const dz of [-R.gun.band, R.gun.band]) put(px, fy(px, z), z + dz, RG.size * .8, (Math.floor(x / .3) + Math.floor(g.time * (locked ? 24 : 8))) % 3 ? c : RG.dark); }
        }
        for (const tr of a.rpTracers ?? []) {   // 예광탄
          const age = g.time - tr.t; if (age > .09) continue;
          const L = Math.hypot(tr.x1 - tr.x0, tr.y1 - tr.y0, tr.z1 - tr.z0), m = Math.ceil(L / .22);
          for (let i = 0; i <= m; i++) { const f = i / m; put(tr.x0 + (tr.x1 - tr.x0) * f, tr.y0 + (tr.y1 - tr.y0) * f, tr.z0 + (tr.z1 - tr.z0) * f, .07 * (1 - age / .09) + .03, RG.bullet); }
        }
        if (ph === 'active' && hasGun(e)) { const m = muzzle(e); put(m[0] + e.facing * .15, m[1], m[2], .22 + Math.random() * .18, [1, .9, .55]); }
      } break;
      case 'rpxFlame': if (S1 && u > .2) {   // 불길이 닿는 부채꼴
        const p = nozzle(e), L = R.flame.len * sc, th = Math.tan(R.flame.half);
        for (let x = .4; x <= L; x += .35) { const px = p[0] + e.facing * x, w = .5 + x * th; put(px, fy(px, p[2] - w), p[2] - w, RG.size * .9, warnC); put(px, fy(px, p[2] + w), p[2] + w, RG.size * .9, warnC); }
        const w = .5 + L * th; for (let dz = -w; dz <= w; dz += .3) { const px = p[0] + e.facing * L; put(px, fy(px, p[2] + dz), p[2] + dz, RG.size * .9, warnC); }
      } break;
      case 'rpxStomp': if (S1 && a.rpMark) {   // 발밑(깔림) + 충격파 둘레 — [rpease] 예고 처음부터 깔림 범위를 바닥에 칠하고, 밟을 때가 가까울수록 빨리 깜빡임
        const [x, y, z] = a.rpMark, cr = R.stomp.crushR * sc, bk = R.stomp.warnBlink;
        const on = Math.floor(g.time * (bk[0] + u * bk[1])) % 2 === 0, cC = on ? RG.warn : RG.dark;
        circle(x, y + .05, z, cr, cC, RG.size * 1.5);
        for (let i = 1; i <= 4; i++) circle(x, y + .04, z, cr * i / 5, on ? RG.warn : RG.dark, RG.size * (on ? 1.1 : .8));   // 깔리는 곳 채움
        circle(x, y + .045, z, cr + (R.stomp.wave.max * sc - cr) * (1 - u), RG.warn, RG.size * .9);   // 조여드는 고리 = 남은 시간
        circle(x, y + .04, z, R.stomp.wave.max * sc, RG.dark, RG.size * .6);   // 충격파가 닿는 끝 (점프로 넘음)
      } break;
    }
  }
  if (n) r.drawInstances(FX, n, .9, true);
}

// ------------------------------------------------------------------ 공격 자세 (actor.js attackPose → anim 이름이 rpb·rpx로 시작하면 여기)
// 팔 각: 아래 0 · 앞 π/2 · 위 π (팔꿈치 hand는 굽힘)
export function rpbossPose(e, T, a, d, ph) {
  const t = e.game.time, S = ph === 'startup', A = ph === 'active', Rr = ph === 'recovery';
  const u = S ? Math.min(1, a.t / d.startup) : 1, r = Rr ? (a.t - d.startup - d.active) / d.recovery : 0;
  const wide = () => { T.legF = .45; T.shinF = -.35; T.legB = -.45; T.shinB = -.3; };
  switch (d.anim) {
    case 'rpbSlam': {   // 두 주먹을 머리 위로 깍지 → 앞 바닥에 내리찍음 → 박힌 채 버팀 → 뽑아냄
      wide();
      const kk = ease(u), sh = u > .8 ? Math.sin(t * 40) * .04 : 0;
      if (S) { T.armF = T.armB = .3 + 2.7 * kk + sh; T.handF = T.handB = .6 * kk; T.torso = .3 * kk; T.head = -.2 * kk; e.poseRate = 9; }
      else if (A || r < R.slam.stuck / d.recovery) { const w = A ? 0 : Math.sin(t * 26) * .03; T.armF = 1.0 + w; T.armB = .9 - w; T.handF = T.handB = .15; T.torso = -.7 + w; T.head = .3; T.legF = .75; T.shinF = -.6; T.legB = -.6; T.shinB = -.4; e.poseRate = A ? 60 : 30; }
      else { T.armF = .5; T.armB = .4; T.handF = T.handB = .6; T.torso = -.2; e.poseRate = 8; }
      break;
    }
    case 'rpbCharge': {   // 고개를 숙이고 발을 긁음 → 어깨부터 들이받으며 달림 → 머리를 박고 휘청
      if (S) { const w = Math.sin(a.t * 10); T.torso = -.6; T.head = .45; T.armF = -.3; T.armB = .4; T.handF = T.handB = 1.2; T.legF = .5; T.shinF = -.4; T.legB = -.6 + w * .25; T.shinB = -.6 - Math.max(0, w) * .5; e.poseRate = 12; }
      else if (A && !a.rpBump) { const w = Math.sin(e.walkPhase); T.torso = -.85; T.head = .55; T.armF = -.5 + w * .5; T.armB = .3 - w * .5; T.handF = T.handB = 1.3; T.legF = w * .95; T.legB = -w * .95; T.shinF = -Math.max(0, -w) * 1.2; T.shinB = -Math.max(0, w) * 1.2; e.poseRate = 30; }
      else { const w = Math.sin(t * 6); T.torso = .25 + w * .12; T.head = Math.sin(t * 9) * .4; T.armF = .3 + w * .2; T.armB = .2 - w * .2; T.handF = T.handB = .6; T.legF = .3 + w * .2; T.legB = -.3 + w * .2; e.poseRate = 10; }
      break;
    }
    case 'rpbGrab': {   // 손을 뒤로 젖혔다 → 쭉 뻗어 움켜쥠 → 머리 위로 번쩍 → (빗나가면 앞으로 쏠림)
      wide();
      if (S) { T.armF = -.6 - .4 * ease(u); T.handF = 1.2; T.armB = .9; T.handB = 1.4; T.torso = .2; T.twist = -.4 * ease(u); e.poseRate = 10; }
      else if (a.rpHold) { const lift = Math.min(1, a.rpHold.t / .35), w = Math.sin(t * 20) * .05; T.armF = 1.6 + 1.3 * lift + w; T.handF = .2; T.armB = 1.5 + 1.2 * lift - w; T.handB = .6; T.torso = .25 * lift; T.head = -.25 * lift; e.poseRate = 16; }
      else if (A) { T.armF = 1.55; T.handF = .05; T.armB = .5; T.handB = 1.2; T.torso = -.35; T.twist = .5; T.legF = .8; T.shinF = -.3; e.poseRate = 40; }
      else { T.armF = 1.1 - r * .6; T.handF = .4; T.armB = .4; T.torso = -.45 * (1 - r); T.head = .2; T.legF = .7; T.shinF = -.4; e.poseRate = 10; if (a.rpStagger) { T.torso = .3 + Math.sin(t * 8) * .1; T.head = Math.sin(t * 9) * .3; } }
      break;
    }
    case 'rpbHurl': {   // 위로 손을 뻗어 떨어지는 졸개를 잡음 → 머리 위로 치켜듦 → 앞으로 내던짐
      wide();
      if (S && u < R.hurl.pickAt) { T.armF = 2.7; T.handF = .3; T.armB = 2.5; T.handB = .4; T.head = -.35; T.torso = .15; e.poseRate = 10; }
      else if (S) { const kk = ease((u - R.hurl.pickAt) / (1 - R.hurl.pickAt)); T.armF = 2.9 + .3 * kk; T.handF = .3 + .4 * kk; T.armB = 2.8 + .3 * kk; T.handB = .5 + .3 * kk; T.torso = .25 + .15 * kk; T.head = -.2; e.poseRate = 10; }
      else { T.armF = 1.3; T.handF = .3; T.armB = 1.1; T.handB = .5; T.torso = -.45; T.head = .2; T.legF = .7; T.shinF = -.3; T.legB = -.5; e.poseRate = A ? 50 : 12; }
      break;
    }
    case 'rpbBoard': {   // 웅크려 포효 → 두 팔을 치켜들고 뛰어오름 → (외골격) 시동: 팔을 들어 올렸다 내림
      if (e.rpPhase === 1) {
        if (S) { const w = Math.sin(t * 30) * .05; T.legF = 1.0; T.shinF = -1.6; T.legB = .8; T.shinB = -1.5; T.torso = .35 + w; T.head = -.5; T.armF = .6 + w; T.handF = 1.6; T.armB = .5 - w; T.handB = 1.6; e.poseRate = 12; }
        else { T.legF = 1.4; T.shinF = -1.9; T.legB = 1.2; T.shinB = -1.8; T.torso = .1; T.armF = 2.8; T.handF = .3; T.armB = 2.6; T.handB = .3; T.head = -.2; e.poseRate = 16; }
      } else {
        const w = Math.sin(r * Math.PI * 3);
        T.armF = .4 + Math.max(0, w) * 1.3; T.handF = .5; T.armB = .3 + Math.max(0, -w) * 1.4; T.handB = .4; T.torso = -.1 + w * .05; T.legF = .25; T.legB = -.25; e.poseRate = 8;
      }
      break;
    }
    case 'rpbPilot': {   // 피투성이로 할퀴기
      if (S) { T.armF = 2.3; T.handF = 1.2; T.armB = .6; T.handB = 1.0; T.torso = .15; T.legF = .4; T.legB = -.4; e.poseRate = 10; }
      else if (A) { T.armF = 1.0; T.handF = .1; T.torso = -.4; T.legF = .6; T.legB = -.4; e.poseRate = 50; }
      else { T.armF = .5; T.handF = .6; T.torso = -.3 + Math.sin(t * 5) * .08; T.head = .3; T.legF = .4; T.legB = -.4; e.poseRate = 8; }
      break;
    }
    case 'rpxGun': {   // 회전포 팔을 앞으로 들어 겨눔 → 연사(반동으로 흔들림) → 과열로 축 처짐
      T.legF = .3; T.shinF = -.2; T.legB = -.35; T.shinB = -.2;
      const recoil = A ? Math.sin(t * 60) * .04 : 0;
      if (S || A) { T.armB = Math.PI / 2 * ease(Math.min(1, u * 1.6)) + recoil; T.handB = 0; T.armF = .5; T.handF = .6; T.torso = -.08 + recoil; e.poseRate = S ? 9 : 40; }
      else { T.armB = 1.1 - r * .6; T.handB = .3; T.armF = .3; T.torso = -.05; e.poseRate = 6; }
      break;
    }
    case 'rpxClaw': {   // 집게 팔을 뒤로 젖힘 → 앞으로 쭉 내뻗음 → (잡으면) 들어 올림
      T.legF = .35; T.shinF = -.25; T.legB = -.4; T.shinB = -.25;
      if (S) { T.armF = -.5 * ease(u); T.handF = 1.4 * ease(u); T.armB = .5; T.handB = .5; T.torso = .15; T.twist = -.3 * ease(u); e.poseRate = 9; }
      else if (a.rpHold) { const lift = Math.min(1, a.rpHold.t / .35), w = Math.sin(t * 24) * .04; T.armF = 1.55 + .65 * lift + w; T.handF = .1 + .2 * lift; T.armB = .4; T.torso = .1 * lift; e.poseRate = 14; }
      else if (A) { T.armF = 1.55; T.handF = 0; T.armB = .2; T.handB = .5; T.torso = -.25; T.twist = .3; T.legF = .6; e.poseRate = 40; }
      else { T.armF = 1.0 - r * .6; T.handF = .3; T.armB = .3; T.torso = -.15 * (1 - r); e.poseRate = 8; if (a.rpStagger) { T.torso = .2 + Math.sin(t * 7) * .08; } }
      break;
    }
    case 'rpxFlame': {   // 상체를 숙여 분사구를 앞으로 → 불길 (몸이 떨림) → 열 배출
      T.legF = .45; T.shinF = -.35; T.legB = -.5; T.shinB = -.3; T.armF = .35; T.handF = .9; T.armB = .3; T.handB = .9;
      if (S) { T.torso = -.25 * ease(u); e.poseRate = 8; }
      else if (A) { T.torso = -.28 + Math.sin(t * 40) * .02; e.poseRate = 30; }
      else { T.torso = .1 * (1 - r); T.armF = T.armB = .15; e.poseRate = 6; }
      break;
    }
    case 'rpxStomp': {   // 앞발을 높이 들어 올림 → 쾅 → 무게를 실은 채 버팀
      if (S) { const kk = ease(u); T.legF = 1.5 * kk; T.shinF = -1.4 * kk; T.legB = -.15; T.shinB = -.1; T.torso = .18 * kk; T.armF = .5 + .5 * kk; T.armB = .5 + .4 * kk; T.handF = T.handB = .8; e.poseRate = 7; }
      else { T.legF = .45; T.shinF = -.3; T.legB = -.45; T.shinB = -.2; T.torso = -.3; T.armF = .2; T.armB = .2; T.handF = T.handB = .5; e.poseRate = A ? 60 : 10; }
      break;
    }
    case 'rpxWreck': {   // 비틀거리며 무릎이 꺾임
      const w = Math.sin(t * 7), kk = ease(u);
      T.legF = .6 * kk + w * .1; T.shinF = -1.0 * kk; T.legB = .4 * kk; T.shinB = -.9 * kk; T.torso = -.2 - .3 * kk + w * .08; T.armF = .3 + w * .2; T.armB = .2 - w * .2; T.handF = T.handB = .5; T.head = w * .2;
      e.lowered = .35 * kk; e.poseRate = 6;
      break;
    }
  }
}
