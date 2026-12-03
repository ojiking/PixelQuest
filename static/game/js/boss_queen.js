// [queen] 지옥 나이트클럽 보스 '지옥 나이트클럽 여왕' 전용 AI·공격 자세·예고 그림 (2026-12-03 사용자 '이제 신규 캐릭 적용해봐라')
// 기획: 거대한 근육질 여자(엉덩이가 유독 큼). 전류가 흐르는 쇠사슬 철구 → 감전 경직 / 점프해서 엉덩이로 깔아뭉개기
// 모델 'queen'·철구 'queen_ball'·사슬 고리 (chars_nightclub.js — 철구·사슬은 여기서 drawQueenFlail로 그림), 원화 docs/art/nightclub/v2_boss_d·v3_boss_act_a/b
// 공격마다 긴 예고(청록 깜빡 + 바닥 표시)와 응징 틈 (boss_butcher.js와 같은 틀):
//  ① 철구 휘두르기(qnSwing): 머리 위로 빙빙 돌리다 앞쪽을 크게 쓸어 감 — 바닥 부채꼴(사슬 길이) 밖으로 물러나거나 등 뒤로
//  ② 머리 위 내려찍기(qnSlam): 바닥에 찍을 자리 표시(주인공을 따라오다 굳음) → 쾅 + 그 자리 전기 바닥(감전 경직). 철구가 박혀 잠깐 응징 틈
//  ③ 철구 돌리기(qnSpin): 몸 둘레를 몇 초 동안 빙빙 — 전기 고리(바깥 띠만 맞음, 안쪽 가까이는 안전), 돌리면서 주인공 쪽으로 걸어옴. 끝나면 휘청
//  ④ 엉덩이 찍기(qnButt): 웅크렸다 높이 뛰어 공중에서 주인공을 따라옴(바닥 표시) → 엉덩이로 쿵. 바로 아래 적·관객은 납작(골드), 둘레 충격파. 주저앉아 응징 틈
//  ⑤ 사슬 감기(qnGrab): 철구를 라인으로 던져 맞은 주인공을 감아 끌어옴(감전) → 끌려오면 박치기. J 연타로 풀면 여왕이 휘청
//  격노(체력 50%↓): 배터리 과부하(몸에 파란 전기), 공격을 이어 씀(휘두르기 → 내려찍기 → 엉덩이 → 엉덩이 두 번), 길을 막는 관객·애완돼지를 쳐냄(qnSwat), 졸개 호출
//  죽음: 비명(scream 'boss') + 투구 유리가 깨져 붉은 조각이 튐 + 배터리 과부하 전기(주인공 편은 안전) + 철구가 바닥에 남음 → 보스 산산조각(game.bossDeath)
// 수치는 config.js QUEEN·QUEEN_ATTACKS. 무기방: Q 키 = 여왕 소환, R 키 = 여왕 바로 격노, O 키 = 나이트클럽 시험 플레이(꼭대기 층 보스)
import { QUEEN, ENEMIES, LANE } from './config.js';
import { rand, sign, clamp } from './math.js';
import { applyHit } from './combat.js';
import { drawQueenFlail, QUEEN_FLAIL } from './chars_nightclub.js';
import { spawnElectricZone } from './nightclub_lights.js';
import { spawnMeat } from './factory_traps.js';
import { getModel } from './models.js';
import { mat4 } from './math.js';
import { laugh, preloadLaugh, fvoice } from './scream.js';   // [queen] 여왕 웃음 · [fvoice] 여왕 포효·기합
import { FVOICE } from './config.js';   // [fvoice]

const Q = QUEEN;
const RAGE_TINT = [.35, .72, 1, .2], ZAP_TINT = [.6, .9, 1, .38];
const k = e => e.scale / 1.45;                         // 수치는 scale 1.45 기준
const ease = u => u * u * (3 - 2 * u);
const wrap = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const ballR = e => QUEEN_FLAIL.ballR * e.scale;
const fl = (g, x, z, y) => { const f = g.floorAt(x, z); return f > -50 ? f : y; };
const hasFlail = e => e.parts.handF?.alive && e.parts.armF?.alive;
// 여왕 공격이 맞힐 수 있는 몸: 주인공 편·관객은 늘, 같은 편 졸개는 bossFF 공격만 (보스 자신 제외)
function canHit(e, v, d) {
  if (v === e || v.dead || v.remove || v.hidden || v.state === 'ko' || v.grabbedBy || v.impaled) return false;
  if (v.team === e.team) return !!d.bossFF && !v.isBoss;
  return true;
}
// 여왕이 v를 침. o로 덮어씀. 주인공 편은 감전(경직 + 파란 불꽃)
function hit(e, v, d, o = {}) {
  const g = e.game, hero = v.team === 'hero';
  const h = { attacker: e, dmg: d.dmg * e.power, knock: d.knock, dir: sign(v.x - e.x) || e.facing, zone: 'mid', knockdown: true, sever: .8, mode: 'crush',
    hitstop: d.hitstop ?? .08, shake: d.shake ?? .15, strong: true, big: true, ...o };
  if (v.team === e.team) h.ff = e;
  if (hero && !h.knockdown) { h.hitstun = Q.ball.shockStun; h.shock = true; }
  const ok = applyHit(g, v, h);
  if (ok) {
    e.onHitLanded?.(v, d, h);
    if (hero || h.shock) { v.shockT = .6; v.flash = Math.max(v.flash ?? 0, .12); }
    g.debris.sparks(v.x, v.y + 1.1 * v.scale, v.z + .2, Q.ball.arcs[0], 10, 4);
    v.writhe?.(1.2);   // 관객: 경련
  }
  return ok;
}

// ------------------------------------------------------------------ AI (enemy.js Enemy.queen → 여기)
export function queenAI(e, dt, t) {
  const g = e.game;
  if (!e.qInit) { e.qInit = true; e.qSummonT = Q.rage.summonEvery; e.qSwatT = Q.rage.swatEvery; e.qTurnT = 0; e.qLast = null; e.onKilled = h => queenDeath(e, h); preloadLaugh(Q.laugh.file); }
  // 가만히 서 있는 주인공 응징 (도살자와 같음)
  const still = Math.hypot(t.vx ?? 0, t.vz ?? 0) < .3 && Math.abs(t.x - e.x) < Q.punish.near;
  e.qStillT = still ? (e.qStillT ?? 0) + dt : 0;
  if (e.qStillT > Q.punish.still && e.cool > 0) { e.cool = 0; e.qStillT = 0; }
  if (!e.qRage && e.hp < e.maxHp * Q.rage.hp) enrage(e);
  if (e.qRage) rageTick(e, dt);
  dueLaugh(e);   // [fvoice] 격노 포효 뒤 웃음
  if ((g.player?.shockT ?? 0) > .5 && !g.player.dead && Math.hypot(g.player.x - e.x, g.player.z - e.z) < Q.laugh.shockR) queenLaugh(e);   // [queen] 주인공이 감전되면 웃음
  const side = e.x < t.x ? -1 : 1, dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z);
  const want = t.x > e.x ? 1 : -1;
  if (want !== e.facing) { e.qTurnT += dt; if (e.qTurnT > (e.qRage ? Q.turn * .5 : Q.turn)) { e.facing = want; e.qTurnT = 0; } } else e.qTurnT = 0;
  // 격노: 앞 공격에서 이어지는 공격
  if (e.qChain) { const c = e.qChain; e.qChain = null; if (e.cool <= Q.chainGap) { e.facing = want; return queenStart(e, c, true); } }
  // 격노: 길을 막는 관객·애완돼지·졸개를 철구로 쳐냄 (주인공은 안 맞음)
  if (e.qRage && hasFlail(e) && (e.qSwatT -= dt) <= 0) {
    e.qSwatT = Q.rage.swatEvery;
    const b = g.actors.find(v => v !== e && !v.dead && !v.remove && !v.hidden && (v.team === 'neutral' || (v.team === e.team && !v.isBoss)) && Math.hypot(v.x - e.x, v.z - e.z) < Q.rage.swatR * k(e) && (v.x - e.x) * want > -.5);
    if (b) { e.facing = sign(b.x - e.x) || e.facing; return queenStart(e, 'qnSwat', true); }
  }
  const sp = e.def.speed * (e.qRage ? Q.rage.speed : 1);
  if (e.cool <= 0 && e.facing === want) {
    const c = choose(e, dx, dz);
    if (c) return queenStart(e, c);
  } else if (e.cool <= 0 && hasFlail(e) && behindCount(e) >= 1 && Math.random() < dt * 3) return queenStart(e, 'qnSpin');   // 등 뒤에 붙으면 돌아서기 전에 철구 돌리기
  // 이동: 철구 길이만큼 떨어진 거리를 유지하며 라인을 맞춤 (철구를 잃으면 바짝 붙음)
  const keep = (hasFlail(e) ? Q.keep : 1.4) * k(e);
  const tx = dx < keep * .55 ? e.x + side * 1.5 : t.x + side * keep;
  e.moveToward(e.inScreen(tx, .8), t.z, sp * (dx > keep + 3 ? 1.5 : 1));
}
function behindCount(e) {
  let n = 0;
  for (const a of e.game.actors) if (a.team === 'hero' && a.alive && !a.hidden && (a.x - e.x) * e.facing < 0 && Math.hypot(a.x - e.x, a.z - e.z) < Q.pick.surround * k(e)) n++;
  return n;
}
// 상황에 맞는 공격 고르기 (같은 공격을 연달아 잘 안 씀)
function choose(e, dx, dz) {
  const g = e.game, s = k(e), w = {};
  if (!hasFlail(e)) { w.qnButt = 1; return 'qnButt'; }   // 철구를 든 팔이 잘림: 엉덩이 찍기만
  let around = 0;
  for (const a of g.actors) if (a.team !== e.team && a.team !== 'neutral' && a.alive && !a.hidden && Math.hypot(a.x - e.x, (a.z - e.z) * 1.3) < Q.pick.surround * s) around++;
  if (around >= 2) w.qnSpin = 3;
  if (dx < Q.pick.near * s) { w.qnButt = 1.8; w.qnSpin = (w.qnSpin ?? 0) + 2.4; w.qnSwing = 1.2; }
  else if (dx < Q.pick.mid * s) { w.qnSwing = dz < 2.2 ? 3 : 1; w.qnSlam = 2.6; w.qnButt = 1.2; w.qnSpin = (w.qnSpin ?? 0) + .8; if (dz < .8) w.qnGrab = .8; }
  else { w.qnSlam = dx < Q.slam.max * s + .5 ? 2 : 0; w.qnButt = 1.8; if (dz < 1.2 && e.onScreen(.6)) w.qnGrab = 3.5; }
  if (dx > Q.pick.grab * s && dz < 1.2 && e.onScreen(.6)) w.qnGrab = (w.qnGrab ?? 0) + 1.5;
  if (e.qLast && w[e.qLast]) w[e.qLast] *= .3;
  let sum = 0; for (const c in w) sum += w[c];
  if (!sum) return null;
  let r = Math.random() * sum;
  for (const c in w) { r -= w[c]; if (r <= 0) return c; }
  return null;
}
export function queenStart(e, key, chained = false) {   // (테스트·무기방에서도 부름)
  const g = e.game;
  e.qLast = key;
  e.doAttack(key);
  if (!e.attack) return;
  e.qLastAtk = e.attack;   // onAttackEnd 때는 e.attack이 이미 비어 있음
  const c = Q.cool[key] ?? [1, 1.5];
  e.cool = rand(c[0], c[1]) * (e.qRage ? Q.rage.cool : 1);
  e.qStuck = false; e.qDizzy = false; e.qSit = false;
  e.attack.qMark = null; e.attack.qChained = chained;
  // 격노: 이어 쓰기 (엉덩이 → 엉덩이는 한 번만 = 두 번 연속 찍기)
  e.qChainNext = e.qRage && !chained && Math.random() < Q.rage.chain ? Q.rage.next[key] ?? null : null;
  if (key === 'qnButt' && e.qRage && !chained) e.qChainNext = 'qnButt';
  g.sfx?.(key === 'qnSwat' ? 'swing' : 'clang', .7);
  if (key !== 'qnButt') fvoice('qAtk', e);   // [fvoice] 철구 공격 시작 기합 (확률)
}

// [queen] 여왕 웃음: 목소리(scream.js laugh — 전용 녹음) + 머리 위 작은 글씨. force = 간격 무시(격노)
function queenLaugh(e, force = false) {
  const g = e.game, L = Q.laugh, now = g.time ?? 0;
  if (!force && now - (e.qLaughT ?? -99) < L.gap) return;
  e.qLaughT = now;
  laugh(e, true, { file: L.file, rate: L.rate, vol: L.vol });
  g.texts.add(e.x, e.y + 3.6 * e.scale, e.z, L.text, 'laugh');
}
function dueLaugh(e) { if (e.qLaughDue != null && (e.game.time ?? 0) >= e.qLaughDue) { e.qLaughDue = null; queenLaugh(e, true); } }   // [fvoice]
function enrage(e) {
  const g = e.game;
  e.qRage = true; e.phase2 = true;
  e.atkSpeed = Q.rage.atkSpeed;
  e.tintRage = RAGE_TINT;
  g.banner(Q.rage.banner, 2.2);
  g.shake(.45); g.sfx?.('slam');
  e.qLaughDue = (g.time ?? 0) + (fvoice('qRoar', e) ? FVOICE.roarLaugh : 0);   // [fvoice] 격노: 포효 → 잠깐 뒤 비웃음 (여성 목소리를 끄면 바로 웃음)
  const bx = e.x - e.facing * .5 * e.scale, by = e.y + 2.1 * e.scale;   // 등 배터리
  for (let i = 0; i < 30; i++) g.debris.sparks(bx + rand(-.3, .3), by + rand(-.3, .4), e.z + rand(-.2, .2), Q.ball.arcs[i % 3], 2, 5);
  summon(e, Q.rage.first);
  e.qSummonT = Q.rage.summonEvery;
}
function rageTick(e, dt) {
  const g = e.game, s = e.scale;
  // 배터리 과부하: 몸 곳곳에 파란 전기가 튐 (등 배터리 → 투구 케이블)
  if (Math.random() < dt * 16) g.debris.sparks(e.x + rand(-.5, .5) * s, e.y + rand(.6, 2.6) * s, e.z + rand(-.3, .3), Q.ball.arcs[(Math.random() * 3) | 0], 2, 3);
  if (Math.random() < dt * 5) g.debris.sparks(e.x - e.facing * .45 * s, e.y + 2.1 * s, e.z, 0xffffff, 3, 4);
  e.tintRage = Math.sin(g.time * 9) > .2 ? RAGE_TINT : null;
  if ((e.qSummonT -= dt) <= 0) {
    e.qSummonT = Q.rage.summonEvery;
    const minions = g.enemies.filter(m => !m.dead && !m.remove && !m.isBoss).length;
    if (minions < Q.rage.maxMinions) summon(e, Q.rage.summon);
  }
}
// 졸개 호출: 채찍 여전사(나이트클럽 적이 합쳐지면) — 없으면 있는 적으로
// [queen] 격노 졸개: QUEEN.rage.minions (나이트클럽 여전사 nc_mohawk·nc_dreads, ENEMIES에 없으면 fallback)
function summon(e, n) {
  const g = e.game;
  const pool = Q.rage.minions.filter(t => ENEMIES[t]), list = pool.length ? pool : Q.rage.fallback;
  for (let i = 0; i < n; i++) {
    const m = g.spawnEnemy(list[i % list.length], i % 2 ? -1 : 1);
    m.cool = rand(.6, 1.2); m.mad = true;
  }
  if (n) g.texts.add(e.x, e.y + 3.4 * e.scale, e.z, Q.rage.summonText, 'hurt');
}

// ------------------------------------------------------------------ 철구 위치
// 철구가 손에서 늘어져 바닥에 끌림 (공격 중이 아닐 때·끝나 갈 때)
function restBall(e) {
  const g = e.game, s = k(e), x = e.x + e.facing * .75 * s, z = e.z + .45;
  return [x, fl(g, x, z, e.y) + ballR(e), z];
}
function moveBall(e, p, dt, rate) {
  if (e.qBall && !hasFlail(e)) return;   // 철구를 든 팔이 잘림: 철구는 떨어진 자리에 그대로
  const b = e.qBall ??= restBall(e);
  const u = rate == null ? 1 : Math.min(1, dt * rate);
  for (let i = 0; i < 3; i++) b[i] += (p[i] - b[i]) * u;
  const f = fl(e.game, b[0], b[2], e.y) + ballR(e);   // 바닥을 뚫지 않게
  if (b[1] < f) b[1] = f;
}
// 머리 위에서 빙빙 (예고)
function overhead(e, w, r = 1.1, up = 0) {
  const s = k(e);
  return [e.x - e.facing * .3 * s + Math.cos(w) * r * s, e.y + e.model.height * e.scale * .98 + up * s, e.z + Math.sin(w) * r * s * .8];
}
const swingAng = (e, u) => -Q.swing.arc + 2 * Q.swing.arc * ease(u);   // 휘두르기 각 (앞 = 0, 뒤쪽 z- 에서 시작해 앞을 지나 z+ 로)
const swingPos = (e, ang, R) => [e.x + e.facing * Math.cos(ang) * R, 0, e.z + Math.sin(ang) * R];

// ------------------------------------------------------------------ 공격 중 매 프레임 (enemy.js update의 공격 분기에서 updateAttack 전에 부름)
export function queenAttackTick(e, dt) {
  const a = e.attack, g = e.game;
  if (!a || !a.key.startsWith('qn')) return;
  if (!e.qRage && e.hp < e.maxHp * Q.rage.hp && e.qInit) enrage(e);   // 긴 공격(철구 돌리기 등) 도중에도 바로 격노
  dueLaugh(e);   // [fvoice]
  const d = a.def, s = d.startup, end = s + d.active, ph = e.attackPhase(), sc = k(e);
  e.dmgTakenMul = 1;
  // 슈퍼아머: 예고는 armor.windup만큼 맞기 전엔 안 끊기고, 휘두르는 순간은 안 끊김 (응징 틈은 아래 공격별)
  if (ph !== 'recovery') { e.poise = Q.armor.windup; if (ph === 'active') e.armorAcc = Math.min(e.armorAcc, -1e6); }
  else if (!a.qRec) { a.qRec = true; e.poise = e.def.poise; e.armorAcc = 0; }
  const tg = e.target ?? g.player;
  // 예고 앞쪽까지는 라인(z)을 따라옴 (휘두르기·돌리기·엉덩이 제외)
  if (ph === 'startup' && tg && (a.key === 'qnSlam' || a.key === 'qnGrab') && a.t < s * Q.track.until) {
    const st = Q.track.speed * dt;
    e.z = clamp(e.z + clamp(tg.z - e.z, -st, st), LANE.zMin, LANE.zMax);
  }
  const zap = () => { if (e.qBall && Math.random() < dt * 30) g.debris.sparks(e.qBall[0] + rand(-.2, .2), e.qBall[1] + rand(-.2, .2), e.qBall[2] + rand(-.2, .2), Q.ball.arcs[(Math.random() * 3) | 0], 1, 3); };
  switch (a.key) {
    case 'qnSwing': {
      const R = Q.swing.reach * sc;
      if (ph === 'startup') {
        const u = a.t / s, w = a.t * (7 + 8 * u);
        if (u < .78) moveBall(e, overhead(e, w, 1.1, Q.swing.overY), dt, 14);
        else { const p = swingPos(e, -Q.swing.arc, R); p[1] = e.y + Q.swing.y * sc + (1 - (u - .78) / .22) * 1.5 * sc; moveBall(e, p, dt, 18); }
        if (Math.floor(a.t * 3) !== Math.floor((a.t - dt) * 3)) g.whip?.('swing', g.whipQueen) || g.sfx?.('swing', .5);   // [whipsfx] 철구 '휙' (새 채찍 소리면 낮고 굵게)
      } else if (ph === 'active') {
        const ang = swingAng(e, (a.t - s) / d.active), p = swingPos(e, ang, R); p[1] = e.y + Q.swing.y * sc;
        moveBall(e, p, dt); zap();
      } else {
        const r = (a.t - end) / d.recovery, p = r < .5 ? swingPos(e, Q.swing.arc, Q.swing.reach * sc * (1 - r * .6)) : restBall(e);
        if (r < .5) p[1] = e.y; moveBall(e, p, dt, 8);
        if (r < .4 && Math.random() < dt * 20) g.debris.sparks(e.qBall[0], e.qBall[1] - ballR(e) + .05, e.qBall[2], 0xffd27a, 2, 2.5);   // 바닥을 긁음
        e.armorAcc = e.poise;   // 크게 휘두른 뒤: 맞으면 움찔
      }
      break;
    }
    case 'qnSlam': {
      if (ph === 'startup') {
        if (!a.qMark || a.t < s * Q.butt.lockAt) a.qMark = slamMark(e, tg);
        const u = a.t / s;
        moveBall(e, overhead(e, a.t * (5 + 6 * u), .9 - .5 * u, .4 + 1.1 * ease(u)), dt, 14);
      } else if (ph === 'active') {
        const u = Math.min(1, (a.t - s) / d.active), m = a.qMark, o = a.qFrom ??= [...e.qBall];
        moveBall(e, [o[0] + (m[0] - o[0]) * u, o[1] + (m[1] + ballR(e) - o[1]) * u * u, o[2] + (m[2] - o[2]) * u], dt);
      } else {
        const m = a.qMark;
        if (!a.qImpact) { a.qImpact = true; slamImpact(e, a, d); }
        const stuck = a.t < end + Q.slam.stuck;
        if (stuck) {
          if (!e.qStuck) { e.qStuck = true; g.texts.add(e.x, e.y + 3.3 * e.scale, e.z, Q.slam.stuckText, 'item'); }
          e.armorAcc = -1e9; e.dmgTakenMul = Q.slam.stuckMul; e.vx = 0;   // 철구를 빼느라 움찔도 못 함 (더 아프게 맞음)
          moveBall(e, [m[0], m[1] + ballR(e), m[2]], dt);
          if (Math.random() < dt * 10) g.debris.sparks(m[0], m[1] + .1, m[2], Q.ball.arcs[0], 2, 2.5);
        } else { if (e.qStuck) { e.qStuck = false; e.armorAcc = 0; } moveBall(e, restBall(e), dt, 7); }
      }
      break;
    }
    case 'qnSpin': {
      const R = Q.spin.reach * sc;
      if (ph === 'startup') {
        const u = a.t / s;
        a.qAng = (a.qAng ?? 0) + dt * (5 + 7 * u) * e.facing;
        moveBall(e, u < .7 ? overhead(e, a.qAng, 1.0, .5) : [e.x + Math.cos(a.qAng) * R, e.y + 1.0 * sc + (1 - u) * 2 * sc, e.z + Math.sin(a.qAng) * R], dt, 14);
        if (Math.floor(a.t * 4) !== Math.floor((a.t - dt) * 4)) g.whip?.('swing', g.whipQueen) || g.sfx?.('swing', .5);   // [whipsfx] 철구 '휙' (새 채찍 소리면 낮고 굵게)
      } else if (ph === 'active') {
        a.qAng = (a.qAng ?? 0) + dt * Q.spin.rps * Math.PI * 2 * (e.atkSpeed || 1) * e.facing;
        moveBall(e, [e.x + Math.cos(a.qAng) * R, e.y + 1.0 * sc, e.z + Math.sin(a.qAng) * R], dt); zap();
        // 돌리면서 주인공 쪽으로 걸어옴 (낭떠러지·벽 앞에선 멈춤)
        if (tg) {
          const dx = tg.x - e.x, dz = tg.z - e.z, dl = Math.hypot(dx, dz);
          const vx = dl > .6 ? dx / dl * Q.spin.walk : 0, vz = dl > .6 ? dz / dl * Q.spin.walk * .8 : 0;
          const nx = e.x + sign(vx) * .7, ok = Math.abs(fl(g, nx, e.z, -99) - e.y) < .4;
          e.vx = ok ? vx : 0; e.vz = vz; e.walkPhase += dt * 6;
        }
        if (Math.floor(a.t * 3) !== Math.floor((a.t - dt) * 3)) g.whip?.('swing', g.whipQueen) || g.sfx?.('swing', .8);   // [whipsfx] 철구 '휙' (새 채찍 소리면 낮고 굵게)
      } else {
        e.vx *= Math.pow(.02, dt); e.vz *= Math.pow(.02, dt);
        moveBall(e, restBall(e), dt, 5);
        if (!e.qDizzy) { e.qDizzy = true; g.texts.add(e.x, e.y + 3.3 * e.scale, e.z, Q.spin.dizzyText, 'item'); }
        e.armorAcc = e.poise; e.dmgTakenMul = Q.spin.dizzyMul;
      }
      break;
    }
    case 'qnButt': buttTick(e, a, d, dt, tg); break;
    case 'qnGrab': grabTick(e, a, d, dt, tg); break;
    case 'qnSwat': {
      const R = Q.rage.swatR * sc;
      if (ph === 'startup') moveBall(e, [e.x - e.facing * 1.2 * sc, e.y + 2.4 * sc, e.z - .4], dt, 16);
      else if (ph === 'active') { const ang = -1.1 + 2.2 * ((a.t - s) / d.active), p = swingPos(e, ang, R); p[1] = e.y + 1.0 * sc; moveBall(e, p, dt); }
      else moveBall(e, restBall(e), dt, 8);
      break;
    }
  }
  if (e.qChainNext && a.t + dt * (e.atkSpeed || 1) >= end + d.recovery) { e.qChain = e.qChainNext; e.qChainNext = null; e.cool = Math.min(e.cool, Q.chainGap); }
}

// 내려찍을 자리: 주인공 쪽 (앞으로 min~max, 라인은 여왕 둘레 ±1.6), 같은 높이 바닥만
function slamMark(e, tg) {
  const g = e.game, sc = k(e);
  let dx = tg ? clamp((tg.x - e.x) * e.facing, Q.slam.min * sc, Q.slam.max * sc) : Q.slam.min * sc;
  const z = tg ? clamp(tg.z, Math.max(LANE.zMin, e.z - 1.6), Math.min(LANE.zMax, e.z + 1.6)) : e.z;
  for (let i = 0; i < 8; i++) { const f = g.floorAt(e.x + e.facing * dx, z); if (f > -50 && Math.abs(f - e.y) < .45) break; dx *= .8; }
  const x = e.x + e.facing * dx;
  return [x, fl(g, x, z, e.y), z];
}
function slamImpact(e, a, d) {
  const g = e.game, m = a.qMark, R = Q.slam.hitR * k(e);
  for (const v of [...g.actors]) {
    if (!canHit(e, v, d) || Math.abs(v.y - m[1]) > 1.3) continue;
    if (Math.hypot(v.x - m[0], (v.z - m[2]) * 1.15) > R + (v.radius ?? .35)) continue;
    hit(e, v, d, { dir: sign(v.x - m[0]) || e.facing, launch: 6 });
  }
  const Z = Q.slam.zone;
  spawnElectricZone(g, m[0], m[2], { r: Z.r * k(e), warn: .05, dur: Z.dur, dmg: Z.dmg, stun: Z.stun, owner: e });
  g.debris.puff(m[0], m[1] + .1, m[2], [0x4a4650, 0x2a2830, 0x6a6672], 22, 4, .2, .6, .5);   // 깨진 돌 바닥 조각
  g.debris.sparks(m[0], m[1] + .2, m[2] + .2, Q.ball.arcs[1], 26, 7);
  g.debris.sparks(m[0], m[1] + .2, m[2] + .2, 0xffd27a, 10, 5);
  g.sfx?.('slam'); g.sfx?.('boom', .6); g.shake(.5);
}

// ④ 엉덩이 찍기: 웅크림 → 뛰어오름 → 공중에서 따라옴 → 쿵 → 주저앉음
function buttTick(e, a, d, dt, tg) {
  const g = e.game, B = Q.butt, s = d.startup, end = s + d.active, ph = e.attackPhase(), sc = k(e);
  if (a.t < B.crouch) { moveBall(e, restBall(e), dt, 6); a.qMark = buttMark(e, tg); return; }
  if (ph !== 'recovery') {
    if (!a.qJump) { a.qJump = { y0: e.y }; g.sfx?.('jump'); fvoice('qJump', e); g.debris.puff(e.x, e.y + .1, e.z, [0x4a4650, 0x6a6672], 16, 3, .18, .5, .3); g.shake(.15); }   // [fvoice] 도약 기합
    const J = a.qJump, u = (a.t - B.crouch) / (s - B.crouch);
    if (ph === 'startup' && u < B.lockAt) a.qMark = buttMark(e, tg);
    const m = a.qMark ?? [e.x, J.y0, e.z];
    // 공중: 착지 자리 쪽으로 다가감 (따라오는 속도 한도)
    const step = B.follow * dt, dx = m[0] - e.x, dz = m[2] - e.z, dl = Math.hypot(dx, dz);
    const mv = ph === 'active' ? 1 : Math.min(1, step / Math.max(dl, 1e-3));
    e.x += dx * mv; e.z += dz * mv;
    const top = J.y0 + B.height * sc;
    e.y = ph === 'active' ? top + (m[1] - top) * Math.min(1, (a.t - s) / d.active) : J.y0 + (top - J.y0) * ease(Math.min(1, u / .3)) + Math.sin(u * 9) * .05;
    e.vx = e.vz = e.vy = 0; e.grounded = false;
    moveBall(e, [e.x - e.facing * .6 * sc, e.y + .3 * sc, e.z + .5], dt, 10);
    return;
  }
  // 착지 순간
  if (!a.qImpact) { a.qImpact = true; buttImpact(e, a, d); }
  const m = a.qMark; e.x = m[0]; e.z = m[2];
  const f = fl(g, e.x, e.z, e.y); e.y = f; e.vy = 0; e.grounded = true;
  const sit = a.t < end + B.sit;
  if (sit) {
    if (!e.qSit) { e.qSit = true; g.texts.add(e.x, e.y + 2.4 * e.scale, e.z, B.sitText, 'item'); queenLaugh(e); }   // [queen] 깔아뭉갠 뒤 웃음
    e.armorAcc = -1e9; e.dmgTakenMul = B.sitMul; e.vx = 0; e.vz = 0;   // 주저앉아 꼼짝 못 함 (더 아프게 맞음)
    e.lowered = e.model.legLen * .78;   // 그릴 때만 몸을 내려 엉덩이가 바닥에 닿게 (physics가 매 프레임 되돌림)
  } else if (e.qSit) { e.qSit = false; e.armorAcc = 0; }
  else e.lowered = e.model.legLen * .78 * Math.max(0, 1 - (a.t - end - B.sit) / .3);
  moveBall(e, restBall(e), dt, 6);
}
function buttMark(e, tg) {
  const g = e.game;
  if (!tg) return [e.x, e.y, e.z];
  const L = g.lock, cx = L ? L.cx : g.camX;
  let z = clamp(tg.z, LANE.zMin + .1, LANE.zMax - .1);
  const hw = (g.halfAt?.(z) ?? g.viewHalf) - 1.2;   // [onscreen] 깊이마다 다른 화면 폭
  let x = clamp(tg.x, cx - hw, cx + hw);
  const y0 = a0(e);
  if (Math.abs(fl(g, x, z, -99) - y0) > .45) { x = e.x; z = e.z; }   // 다른 높이(계단·런웨이·허공)로는 안 뜀
  return [x, fl(g, x, z, y0), z];
}
const a0 = e => e.attack?.qJump?.y0 ?? e.groundY ?? e.y;
function buttImpact(e, a, d) {
  const g = e.game, B = Q.butt, m = a.qMark, sc = k(e);
  e.y = m[1];
  const crushR = B.crushR * sc, waveR = B.waveR * sc;
  for (const v of [...g.actors]) {
    if (v === e || v.dead || v.remove || v.hidden || v.state === 'ko' || v.grabbedBy || v.impaled || v.isBoss) continue;
    const dist = Math.hypot(v.x - m[0], (v.z - m[2]) * 1.2), air = v.y - fl(g, v.x, v.z, v.y) > .35;
    if (Math.abs(v.y - m[1]) > 1.6) continue;
    const dir = sign(v.x - m[0]) || e.facing;
    if (dist < crushR + (v.radius ?? .35) * .5) {
      if (v.team === 'hero') hit(e, v, d, { dir, launch: 5 });
      else pancake(e, v, dir);   // 바로 아래 적·관객: 납작
    } else if (dist < waveR && !air) {
      // 충격파: 넘어뜨리며 밀어냄 (점프로 피함)
      if (v.team === 'hero') hit(e, v, d, { dir, dmg: B.waveDmg * e.power, knock: 9, launch: 4.5, hitstop: .05 });
      else hit(e, v, { ...d, bossFF: true }, { dir, dmg: B.waveDmg * 2, knock: 9, launch: 4.5, hitstop: 0, shake: 0 });
    }
  }
  // 바닥이 갈라지고 전기가 사방으로
  for (let i = 0; i < 28; i++) { const an = i / 28 * Math.PI * 2; g.debris.puff(m[0] + Math.cos(an) * waveR * .7, m[1] + .1, m[2] + Math.sin(an) * waveR * .55, [0x4a4650, 0x6a6672, 0x2a2830], 1, 3, .22, .7, .6); }
  g.debris.sparks(m[0], m[1] + .3, m[2] + .3, Q.ball.arcs[1], 34, 8);
  g.sfx?.('slam'); g.sfx?.('boom', .9); g.sfx?.('crush', 1.2); g.shake(.75); g.rumble?.(220, .9);
}
// 엉덩이에 깔린 적·관객: 납작하게 터짐 + 핏자국 + 눌린 고기 판(육포 공장 압착기와 같은 조각) + 작은 노란 골드
function pancake(e, v, dir) {
  const g = e.game, y = fl(g, v.x, v.z, v.y);
  const h = { attacker: e, dmg: 999, knock: 1, dir, zone: 'all', knockdown: true, sever: 0, mode: 'crush', strong: true, hitstop: 0, shake: 0 };
  if (v.team === e.team) h.ff = e;
  v.invuln = 0;
  if (v.state === 'down' || v.state === 'getup') v.setState('idle');   // 쓰러져 있어도 깔림
  applyHit(g, v, h);
  if (!v.dead) return;
  g.bleed(v.x, y + .2, v.z, dir, 30); g.bleed(v.x, y + .2, v.z, -dir, 20);
  for (let i = 0; i < 6; i++) g.stains?.add?.(v.x + rand(-.6, .6), y, v.z + rand(-.4, .4), 1, 1, .7);
  if (!v.remove && v.destructible) v.spikeShred?.(true);
  spawnMeat(g, v.x, y, v.z, 'patty', 1);
  g.goreBonus(v, 'pancake');
}

// ⑤ 사슬 감기: 던짐 → 감김(끌려옴, J 연타로 풀림) → 박치기 / 빗나가면 감아 들임
function grabTick(e, a, d, dt, tg) {
  const g = e.game, G = Q.grab, s = d.startup, end = s + d.active, ph = e.attackPhase(), sc = k(e);
  if (ph === 'startup') {   // 옆에서 올가미처럼 빙빙
    const w = a.t * 13;
    moveBall(e, [e.x + e.facing * .5 * sc + Math.cos(w) * 1.0 * sc, e.y + 2.9 * sc, e.z + Math.sin(w) * .8 * sc], dt, 16);
    return;
  }
  if (ph === 'recovery') { moveBall(e, restBall(e), dt, 8); if (a.qStagger) { e.armorAcc = e.poise; e.dmgTakenMul = G.staggerMul; } return; }
  const S = a.qThrow ??= { dist: .6, phase: 'out', dir: e.facing, y: e.y + 1.5 * sc, z: e.z, hitSet: new Set(), mash: 0, decay: 0, tick: 0 };
  const hx = e.x + S.dir * .8 * sc;
  if (S.phase === 'out') {
    S.dist += G.speed * dt;
    const maxD = Math.min(G.range * sc, Math.abs((g.camX + S.dir * ((g.halfAt?.(e.z) ?? g.viewHalf) - .3)) - hx));
    const bx = hx + S.dir * S.dist;
    moveBall(e, [bx, S.y, S.z], dt); zapBall(e, dt);
    for (const v of g.actors) {
      if (!canHit(e, v, d) || S.hitSet.has(v) || Math.abs(v.x - bx) > .45 + (v.radius ?? .35) || Math.abs(v.z - S.z) > .5 || v.y - fl(g, v.x, v.z, v.y) > 1.2 || Math.abs(v.y - e.y) > 1.5) continue;
      S.hitSet.add(v);
      if (v.team !== 'hero') { hit(e, v, d, { dmg: 10, knock: 3, knockdown: false, hitstun: .5 }); continue; }   // 관객·졸개는 맞고 날아감 (철구는 계속 날아감)
      if (v.state === 'down' || v.state === 'getup' || v.invuln > 0) continue;
      const ok = applyHit(g, v, { attacker: e, dmg: 4 * e.power, knock: 0, dir: S.dir, zone: 'mid', knockdown: false, sever: 0, mode: 'crush', hitstun: 99, hitstop: .08, shake: .15, shock: true });
      if (!ok || v.state !== 'hurt') continue;
      S.phase = 'pull'; S.victim = v; S.t = 0; v.shockT = .6;
      // 끌려오는 시간이 거리와 상관없이 window초 이상 → 가까이서 감겨도 사람이 J 연타로 풀 틈이 있음
      S.pullV = Math.min(G.pull, Math.max(.6, Math.abs(e.x + S.dir * 1.35 * sc - v.x) / G.window));
      g.sfx?.('clang'); g.debris.sparks(v.x, v.y + 1.2, v.z + .2, Q.ball.arcs[1], 16, 5);
      if (v === g.player) g.texts.add(v.x, v.y + 2.5, v.z, G.text, 'item');
      break;
    }
    if (S.phase === 'out' && S.dist >= maxD) S.phase = 'back';
  } else if (S.phase === 'pull') {
    const v = S.victim, tx = e.x + S.dir * 1.35 * sc;
    S.t += dt;
    const lost = v.dead || v.state !== 'hurt' || v.remove;
    if (lost) { S.phase = 'back'; return; }
    // 끌어옴 (벽·허공 앞에서 멈춤) — 감긴 동안 감전
    const step = Math.min(Math.abs(tx - v.x), (S.pullV ?? G.pull) * dt) * sign(tx - v.x), nx = v.x + step;
    if (!g.wallAt(nx, v.z, v.y) && g.floorAt(nx, v.z) > -50) v.x = nx;
    v.z += (e.z - v.z) * Math.min(1, dt * 5); v.vx = v.vz = 0; v.hitstun = v.st + 1; v.shockT = .4;
    moveBall(e, [v.x, v.y + 1.0 * v.scale, v.z + .15], dt);
    if (Math.random() < dt * 20) g.debris.sparks(v.x + rand(-.3, .3), v.y + rand(.3, 1.5), v.z + .2, Q.ball.arcs[(Math.random() * 3) | 0], 1, 3);
    if ((S.tick -= dt) <= 0) { S.tick = G.tick; v.hp = Math.max(1, v.hp - G.tickDmg * e.power); v.flash = .08; g.onDamage?.(v, G.tickDmg, { attacker: e, dmg: G.tickDmg, kind: 'shock' }, false); }
    // J 연타로 풀기 (주인공) / 펄리수는 스스로 풀림
    let free = false;
    if (v === g.player) {
      if ((S.decay -= dt) <= 0) { S.decay = G.mashDecay; S.mash = Math.max(0, S.mash - 1); }
      if (g.input?.pressed('KeyJ')) { S.mash++; S.decay = G.mashDecay; v.wriggle = .14; g.debris.sparks(v.x, v.y + 1.2, v.z + .2, 0xffffff, 3, 3); }
      free = S.mash >= (e.qRage ? G.rageMash : G.mash);
    } else free = S.t > G.botEscape;
    if (free) {
      v.hitstun = 0; v.setState('idle'); v.invuln = .5; v.vx = S.dir * 4; v.shockT = 0; v.buffer = 0;
      g.texts.add(v.x, v.y + 2.4, v.z, G.freeText, 'item'); g.sfx?.('clang');
      S.phase = 'back'; a.qStagger = true; a.t = Math.max(a.t, end); e.qGrabs = (e.qGrabs ?? 0) + 1; e.qEscapes = (e.qEscapes ?? 0) + 1;
      return;
    }
    if ((Math.abs(tx - v.x) < .15 && S.t >= G.window) || S.t > G.window + .6) {   // 다 끌려와도 window초는 버틸 틈   // 다 끌려옴 → 전기 박치기
      v.hitstun = 0;
      e.facing = sign(v.x - e.x) || e.facing;
      hit(e, v, d, { dir: e.facing, launch: 6.5 });
      g.shake(.4); g.sfx?.('slam');
      S.phase = 'back'; a.t = Math.max(a.t, end); e.qGrabs = (e.qGrabs ?? 0) + 1;
      return;
    }
  } else {   // 감아 들임
    S.dist = Math.max(0, S.dist - G.speed * dt);
    moveBall(e, [hx + S.dir * S.dist, S.y, S.z], dt);
    if (S.dist <= 0) a.t = Math.max(a.t, end);
  }
}
function zapBall(e, dt) { const b = e.qBall, g = e.game; if (b && Math.random() < dt * 30) g.debris.sparks(b[0] + rand(-.2, .2), b[1] + rand(-.2, .2), b[2] + rand(-.2, .2), Q.ball.arcs[(Math.random() * 3) | 0], 1, 3); }

// 공격이 끝나거나 끊김: 감겨 있던 몸은 풀어 줌
export function queenAttackEnd(e, interrupted) {
  const a = e.qLastAtk;
  e.dmgTakenMul = 1; e.qStuck = false; e.qDizzy = false; e.qSit = false; e.poise = e.def.poise;
  const v = a?.qThrow?.victim;
  if (v && a.qThrow.phase === 'pull' && v.state === 'hurt') { v.hitstun = v.st + .1; }
  if (interrupted) { e.qChain = null; e.qChainNext = null; }
}

// ------------------------------------------------------------------ 판정 (actor.activeFrame → enemy.customActive → 여기)
// 휘두르기·돌리기·쳐내기: 철구(와 사슬 바깥쪽)가 지나간 부채꼴 안의 몸을 침. 내려찍기·엉덩이·사슬 감기는 queenAttackTick이 직접
export function queenActive(e, a, dt) {
  if (a.def.custom !== 'queen') return false;
  const g = e.game, d = a.def, sc = k(e), key = a.key;
  let ang, rIn, rOut, maxHits = 1, gap = 9, only = null;
  if (key === 'qnSwing') { ang = swingAng(e, Math.min(1, (a.t - d.startup) / d.active)); rIn = Q.swing.inner * sc; rOut = Q.swing.reach * sc; }
  else if (key === 'qnSwat') { ang = -1.1 + 2.2 * Math.min(1, (a.t - d.startup) / d.active); rIn = .3; rOut = Q.rage.swatR * sc; only = 'minion'; }
  else if (key === 'qnSpin') {
    if (!e.qBall) return true;
    ang = Math.atan2(e.qBall[2] - e.z, (e.qBall[0] - e.x) * e.facing); rOut = Q.spin.reach * sc; rIn = rOut - Q.spin.band * sc; maxHits = Q.spin.hitMax; gap = Q.spin.hitGap;
  } else return true;   // 그 밖(내려찍기·엉덩이·사슬)은 tick에서
  const prev = a.qPrev; a.qPrev = ang;
  if (prev == null) return true;
  const sweep = wrap(ang - prev);
  a.qHits ??= new Map();
  for (const v of [...g.actors]) {
    if (!canHit(e, v, d) || Math.abs(v.y - e.y) > 1.6) continue;
    if (only === 'minion' && v.team === 'hero') continue;
    const n = a.qHits.get(v) ?? 0; if (n >= maxHits || g.time - (v.qHitT ?? -9) < gap && n) continue;
    const dx = (v.x - e.x) * e.facing, dz = v.z - e.z, dist = Math.hypot(dx, dz), rad = (v.radius ?? .35) + ballR(e);
    if (dist > rOut + rad || dist < rIn - rad) continue;
    const va = Math.atan2(dz, dx), w = Math.asin(Math.min(1, rad / Math.max(dist, .01)));
    const off = wrap(va - prev);
    if (!(sweep >= 0 ? off >= -w && off <= sweep + w : off <= w && off >= sweep - w)) continue;
    a.qHits.set(v, n + 1); v.qHitT = g.time;
    const spin = key === 'qnSpin';
    hit(e, v, d, { knockdown: !spin || n + 1 >= maxHits, launch: spin ? 4 : 5.5, dir: sign(v.x - e.x) || e.facing, ...(key === 'qnSwat' ? { hitstop: 0, shake: 0 } : {}) });
  }
  return true;
}

// 공격 중이 아닐 때 맞으면 (combat.applyHit → enemy.hitGuard → 여기). true = 피해만 받고 움찔하지 않음 (도살자와 같음 — 연타에 갇히지 않게)
export function queenGuard(e, dmg, h) {
  if (e.state === 'attack' || e.state === 'down' || e.state === 'getup' || h.explosion) return false;
  const g = e.game, A = Q.armor, now = g.time;
  e.qHeat = (e.qHeat ?? 0) * Math.exp(-(now - (e.qHeatT ?? now)) / A.burstWin) + dmg; e.qHeatT = now;
  if (e.qHeat >= A.burst && e.grounded && e.hp > 0) {
    e.qHeat = 0; e.interrupt?.();
    queenStart(e, hasFlail(e) ? 'qnSpin' : 'qnButt', true); e.cool = Math.max(e.cool, .4);
    return true;
  }
  if (now - (e.qFlinchAt ?? -9) < A.flinchGap) { e.vx += (h.dir || 0) * .8; return true; }
  e.qFlinchAt = now; e.cool = Math.min(e.cool, A.flinchCool);
  return false;
}

// ------------------------------------------------------------------ 죽음 (kill → v.onKilled → 여기, 그다음 game.bossDeath가 산산조각)
function queenDeath(e, h) {
  const g = e.game, s = e.scale;
  // 투구 붉은 유리가 깨져 조각이 사방으로 (얼굴 쪽 = 앞)
  const hy = e.y + 2.75 * s, hx = e.x + e.facing * .35 * s;
  const glass = [[1, .29, .16], [.91, .2, .12], [1, .6, .44], [.72, .13, .1]];
  for (let i = 0; i < Q.death.shards; i++) {
    const c = glass[i % 4];
    g.debris.spawn(hx + rand(-.15, .15), hy + rand(-.15, .15), e.z + rand(-.2, .2), e.facing * rand(1, 6) + rand(-2, 2), rand(2, 7), rand(-2.5, 2.5), c[0], c[1], c[2], rand(.04, .09), rand(.7, 1.4), 1);
  }
  g.debris.sparks(hx, hy, e.z + .2, 0xff5a3a, 20, 6);
  // 등 배터리 과부하: 파란 전기 + 그 자리 전기 바닥(주인공 편은 안전 — 주변 관객·졸개만 감전)
  for (let i = 0; i < 40; i++) g.debris.sparks(e.x - e.facing * .5 * s + rand(-.4, .4), e.y + rand(1.4, 2.6) * s, e.z + rand(-.3, .3), Q.ball.arcs[i % 3], 2, 7);
  spawnElectricZone(g, e.x, e.z, { r: Q.death.zone.r, warn: .05, dur: Q.death.zone.dur, spare: 'hero', owner: e });
  g.texts.add(e.x, e.y + 3.4 * s, e.z, '투구 유리 박살', 'sever');
  // 철구는 그 자리 바닥에 남음 (game.stage.qnRelics → drawQueenFx)
  const b = e.qBall ?? restBall(e);
  (g.stage.qnRelics ??= []).push({ x: b[0], y: fl(g, b[0], b[2], e.y) + ballR(e), z: b[2], s: e.scale, t: g.time });
  queenAttackEnd(e, true);
}

// ------------------------------------------------------------------ 공격 자세 (actor.js attackPose → anim 이름이 qn으로 시작하면 여기)
// 팔 각: 아래 0 · 앞 π/2 · 위 π (팔꿈치 hand는 굽힘). 철구는 앞손(handF)에 쥠
export function queenPose(e, T, a, d, ph) {
  const t = e.game.time, S = ph === 'startup', A = ph === 'active', R = ph === 'recovery';
  const u = S ? Math.min(1, a.t / d.startup) : 1, r = R ? (a.t - d.startup - d.active) / d.recovery : 0;
  const wide = () => { T.legF = .45; T.shinF = -.35; T.legB = -.45; T.shinB = -.3; };
  switch (d.anim) {
    case 'qnSwing': {   // 철구를 머리 위로 빙빙 → 몸을 비틀며 앞으로 크게 쓸어 감 → 끌림
      wide();
      if (S) { T.armF = 2.85 + Math.sin(a.t * 14) * .15; T.handF = .35 + Math.cos(a.t * 14) * .2; T.armB = .9; T.handB = 1.4; T.torso = .18; T.twist = -.5 * ease(u); e.poseRate = 10; }
      else if (A) { const v = (a.t - d.startup) / d.active; T.armF = 1.55; T.handF = .1; T.armB = -.3; T.handB = .8; T.torso = -.35; T.twist = -.6 + 1.5 * ease(v); e.poseRate = 40; }
      else { T.armF = .9 - r * .5; T.handF = .3; T.armB = .3; T.torso = -.2 * (1 - r); T.twist = .9 * (1 - r); e.poseRate = 10; }
      break;
    }
    case 'qnSlam': {   // 철구를 머리 위로 높이 → 앞 바닥에 내려찍음 → 박힌 철구를 끌어당김
      if (S) { const kk = ease(u); T.armF = 1.6 + 1.5 * kk + (u > .8 ? Math.sin(t * 40) * .05 : 0); T.handF = .3; T.armB = 1.2 + 1.4 * kk; T.handB = .8; T.torso = .3 * kk; T.head = -.2 * kk; T.legF = .5; T.shinF = -.3; T.legB = -.5; T.shinB = -.25; e.poseRate = 9; }
      else if (A || r < Q.slam.stuck / d.recovery) { const w = A ? 0 : Math.sin(t * 24) * .05; T.armF = 1.15 + w; T.handF = .1; T.armB = 1.0 - w; T.handB = .6; T.torso = A ? -.55 : .25 + w; T.head = A ? .25 : -.1; T.legF = .65; T.shinF = -.55; T.legB = -.6; T.shinB = -.35; e.poseRate = A ? 60 : 25; }
      else { T.armF = .6; T.handF = .4; T.armB = .3; T.torso = 0; T.legF = .35; T.legB = -.3; e.poseRate = 8; }
      break;
    }
    case 'qnSpin': {   // 철구를 머리 위에서 돌리다 → 팔을 쭉 뻗고 몸째 빙글빙글 (몸이 철구 쪽을 봄) → 휘청
      if (S && u < .7) { T.armF = 2.9; T.handF = .3 + Math.sin(a.t * 16) * .25; T.armB = 1.0; T.handB = 1.3; T.torso = .1; wide(); e.poseRate = 12; }
      else if (S || A) {
        T.armF = 1.45; T.handF = .05; T.armB = -.6; T.handB = .9; T.torso = -.1; T.head = .1;
        const w = Math.sin(e.walkPhase); T.legF = .4 + w * .3; T.shinF = -.4; T.legB = -.4 - w * .3; T.shinB = -.4;
        const ang = a.qAng ?? 0;
        e.spin = (e.facing === 1 ? -ang : Math.PI - ang) + .42 * e.facing;   // 몸 앞(+x)이 철구 쪽 (rootMatrix: rotateY(-0.42·facing + spin) · scale(facing) → 앞 = (cos β, -sin β)·facing)
        e.poseRate = 30;
      } else { const w = Math.sin(t * 6); T.armF = .4 + w * .2; T.handF = .5; T.armB = .3 - w * .2; T.torso = .15 + w * .12; T.head = Math.sin(t * 9) * .35; T.legF = .3 + w * .2; T.legB = -.3 + w * .2; e.poseRate = 10; }
      break;
    }
    case 'qnButt': {   // 깊이 웅크림 → 무릎을 가슴까지 당기고 두 팔을 치켜든 채 공중 → 엉덩이로 앉음(다리를 앞으로 뻗음) → 일어남
      const crouch = Q.butt.crouch;
      if (S && a.t < crouch) { T.legF = 1.1; T.shinF = -1.9; T.legB = .9; T.shinB = -1.7; T.torso = -.35; T.armF = -.4; T.handF = .6; T.armB = -.5; T.handB = .6; T.head = .2; e.poseRate = 14; }
      else if (S || A) { T.legF = 1.75; T.shinF = -2.0; T.legB = 1.55; T.shinB = -1.9; T.torso = .15; T.armF = 2.55; T.handF = 1.7; T.armB = 2.45; T.handB = 1.7; T.head = -.15; e.poseRate = 16; }
      else if (r < Q.butt.sit / d.recovery) { const w = Math.sin(t * 5) * .04; T.legF = 1.5; T.shinF = -.15; T.legB = 1.4; T.shinB = -.2; T.torso = .2 + w; T.armF = .9; T.handF = .5; T.armB = .8; T.handB = .5; T.head = -.1; e.poseRate = 30; }
      else { T.legF = .9; T.shinF = -1.4; T.legB = .5; T.shinB = -1.0; T.torso = -.3; T.armF = .6; T.armB = .5; e.poseRate = 10; }
      break;
    }
    case 'qnGrab': {   // 옆에서 철구를 올가미처럼 돌림 → 팔을 쭉 뻗어 던짐 → 몸을 뒤로 젖혀 끌어당김
      wide();
      const pull = a.qThrow?.phase === 'pull';
      if (S) { T.armF = 2.3 + Math.sin(a.t * 13) * .3; T.handF = .6 + Math.cos(a.t * 13) * .3; T.armB = .7; T.handB = 1.5; T.torso = .1; e.poseRate = 12; }
      else if (A && pull) { const w = Math.sin(t * 18) * .06; T.armF = 1.25 + w; T.handF = .9; T.armB = 1.0; T.handB = 1.3; T.torso = .3; T.head = -.1; T.legF = .7; T.shinF = -.2; T.legB = -.7; T.shinB = -.5; e.poseRate = 20; }
      else if (A) { T.armF = 1.6; T.handF = 0; T.armB = -.4; T.handB = .7; T.torso = -.3; T.head = .2; e.poseRate = 40; }
      else { T.armF = .7; T.handF = .4; T.armB = .3; T.torso = 0; e.poseRate = 8; if (a.qStagger) { T.torso = .35 + Math.sin(t * 8) * .1; T.head = Math.sin(t * 9) * .3; } }
      break;
    }
    case 'qnSwat': {   // 뒤로 젖혔다 손등으로 휙
      wide();
      T.armF = S ? 2.4 : A ? 1.1 : .7; T.handF = S ? 1.2 : .2; T.twist = S ? -.6 : A ? .6 : .2; T.torso = A ? -.2 : 0; e.poseRate = A ? 40 : 14;
      break;
    }
  }
}

// ------------------------------------------------------------------ 철구·사슬 + 바닥 예고 (game.render → 캐릭터 다음)
const FX = new Float32Array(1400 * 7), M = mat4.create();
export function drawQueenFx(r, g) {
  let n = 0;
  const put = (x, y, z, s, c, kk = 1) => { if (n >= 1400) return; const o = n * 7; FX[o] = x; FX[o + 1] = y; FX[o + 2] = z; FX[o + 3] = s; FX[o + 4] = c[0] * kk; FX[o + 5] = c[1] * kk; FX[o + 6] = c[2] * kk; n++; };
  const RG = Q.ring, blink = Math.floor(g.time * 14) % 2;
  const circle = (x, y, z, R, c, size = RG.size, zk = 1, a0 = 0, a1 = Math.PI * 2, kk = 1) => {
    const m = Math.max(10, Math.round(RG.n * Math.min(1.6, R / 2.5) * (a1 - a0) / (Math.PI * 2)));
    for (let i = 0; i <= m; i++) { const t = a0 + (a1 - a0) * i / m; put(x + Math.cos(t) * R, y, z + Math.sin(t) * R * zk, size, c, kk); }
  };
  for (const e of g.enemies) {
    if (e.def.ai !== 'queen' || e.dead || e.remove || e.hidden) continue;
    const a = e.attack, ph = e.attackPhase(), sc = k(e), fy = fl(g, e.x, e.z, e.y) + .04;
    // 철구 (팔이 잘렸으면 바닥에 남은 것처럼). 공격 중이 아닐 땐 손에서 늘어져 바닥에 끌려옴
    if (!e.qBall) e.qBall = restBall(e);
    const dtf = Math.min(.1, Math.max(0, g.time - (e.qDrawT ?? g.time))); e.qDrawT = g.time;
    if (!a || !a.key.startsWith('qn')) moveBall(e, restBall(e), dtf, 6);
    if (hasFlail(e)) {
      const hot = e.qRage || (a && (ph === 'active' || a.qThrow?.phase === 'pull' || e.qStuck));
      const sag = !a ? .45 : a.key === 'qnSlam' && e.qStuck ? .25 : ph === 'recovery' ? .3 : a.key === 'qnButt' ? .2 : .03;
      drawQueenFlail(r, e, e.qBall, { sag, spin: g.time * (a ? 9 : 1.5), tint: hot && blink ? ZAP_TINT : null });
      if (hot) for (let i = 0; i < 5; i++) { const b = e.qBall, an = Math.random() * Math.PI * 2, rr = ballR(e) * rand(1, 1.7); put(b[0] + Math.cos(an) * rr, b[1] + rand(-.3, .3), b[2] + Math.sin(an) * rr, rand(.03, .06), Q.ball.arcs[i % 3], 1.6); }
    } else drawBall(r, g, e.qBall, e.scale);
    if (!a) continue;
    const S = ph === 'startup', u = S ? Math.min(1, a.t / a.def.startup) : 1, warnC = blink ? RG.warn : RG.bolt;
    switch (a.key) {
      case 'qnSwing': if (ph !== 'recovery') {   // 바닥 부채꼴: 철구가 그리는 원 + 양쪽 끝선
        const R = Q.swing.reach * sc + ballR(e), A0 = Q.swing.arc, sz = RG.size * (S ? .7 + .3 * u : 1.1), c = S ? warnC : RG.bolt;
        const ang = t => [e.x + e.facing * Math.cos(t), e.z + Math.sin(t)];
        for (let i = 0; i <= 60; i++) { const t = -A0 + 2 * A0 * i / 60, [cx, cz] = ang(t); put(e.x + (cx - e.x) * (R + .1), fy - .01, e.z + (cz - e.z) * (R + .1), sz * 1.15, RG.dark); put(e.x + (cx - e.x) * R, fy, e.z + (cz - e.z) * R, sz, c); }
        for (const t of [-A0, A0]) for (let i = 2; i <= 14; i++) { const [cx, cz] = ang(t); put(e.x + (cx - e.x) * R * i / 14, fy, e.z + (cz - e.z) * R * i / 14, sz * .7, c); }
      } break;
      case 'qnSlam': if (a.qMark && ph !== 'recovery') {   // 찍을 자리: 바깥 고리 + 줄어드는 안쪽 고리(카운트다운) + 십자
        const m = a.qMark, R = Q.slam.hitR * sc, locked = S && u >= Q.butt.lockAt, c = locked ? RG.mark : warnC;
        circle(m[0], m[1] + .05, m[2], R + .1, RG.dark, RG.size * 1.2);
        circle(m[0], m[1] + .06, m[2], R, c, RG.size * (locked ? 1.2 : .9));
        circle(m[0], m[1] + .06, m[2], Math.max(.15, R * (1 - u)), RG.bolt, RG.size * .7);
        for (let i = -6; i <= 6; i++) { put(m[0] + i * R / 8, m[1] + .06, m[2], RG.size * .6, c); put(m[0], m[1] + .06, m[2] + i * R / 8, RG.size * .6, c); }
      } break;
      case 'qnSpin': if (ph !== 'recovery') {   // 전기 고리: 판정 띠의 바깥·안쪽 테 (안쪽 원 안은 안전)
        const R = Q.spin.reach * sc + ballR(e), Ri = Q.spin.reach * sc - Q.spin.band * sc, c = S ? warnC : (Math.random() < .5 ? RG.bolt : RG.warn);
        circle(e.x, fy - .01, e.z, R + .1, RG.dark, RG.size * 1.2);
        circle(e.x, fy, e.z, R, c, RG.size * (S ? .8 : 1.1));
        circle(e.x, fy, e.z, Ri, RG.dark, RG.size * .8);
        if (!S) for (let i = 0; i < 18; i++) { const an = Math.random() * Math.PI * 2, rr = rand(Ri, R); put(e.x + Math.cos(an) * rr, fy + rand(0, .15), e.z + Math.sin(an) * rr, .05, Q.ball.arcs[i % 3], 1.5); }
      } break;
      case 'qnButt': if (a.qMark && ph !== 'recovery' && a.t > Q.butt.crouch * .5) {   // 착지 자리: 납작 원 + 충격파 고리
        const m = a.qMark, locked = S && (a.t - Q.butt.crouch) / (a.def.startup - Q.butt.crouch) >= Q.butt.lockAt, c = locked ? RG.mark : warnC;
        circle(m[0], m[1] + .05, m[2], Q.butt.crushR * sc + .1, RG.dark, RG.size * 1.3, 1);
        circle(m[0], m[1] + .06, m[2], Q.butt.crushR * sc, c, RG.size * 1.2, 1);
        circle(m[0], m[1] + .05, m[2], Q.butt.waveR * sc, c, RG.size * .55, 1, 0, Math.PI * 2, .7);
        for (let i = 0; i < 3; i++) circle(m[0], m[1] + .04, m[2], Q.butt.crushR * sc * (.25 + i * .25), RG.dark, RG.size * 1.1);   // 그림자처럼 짙게
      } break;
      case 'qnGrab': if (S && u > .3) {   // 던질 라인: 점선
        const range = Math.min(Q.grab.range * sc, Math.abs((g.camX + e.facing * ((g.halfAt?.(e.z) ?? g.viewHalf) - .3)) - e.x));
        for (let x = 1; x < range; x += .45) put(e.x + e.facing * x, fl(g, e.x + e.facing * x, e.z, e.y) + .05, e.z, RG.size * (.6 + .4 * u), (Math.floor(x / .45) + Math.floor(g.time * 10)) % 2 ? warnC : RG.dark);
      } break;
    }
  }
  for (const b of g.stage?.qnRelics ?? []) { drawBall(r, g, [b.x, b.y, b.z], b.s); if (g.time - b.t < 3 && Math.random() < .5) put(b.x + rand(-.3, .3), b.y + rand(-.2, .3), b.z + rand(-.3, .3), .05, Q.ball.arcs[0], 1.5); }
  if (n) r.drawInstances(FX, n, .9, true);
}
function drawBall(r, g, p, s) {
  mat4.identity(M); mat4.translate(M, p[0], p[1], p[2]); mat4.rotateZ(M, .6); mat4.scale(M, s, s, s);
  r.drawMesh(getModel(r, 'queen_ball').mesh, M);
}
