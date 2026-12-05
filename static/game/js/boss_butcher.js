// 육포 공장 보스 '강철 가면 도살자' 전용 AI·공격 자세 (2026-12-01 사용자: '육포 공장 적들의 공격 패턴에 개성이 없다')
// 느리고 거대한 몸 + 양손에 키보다 긴 마체테 두 자루. 공격마다 긴 예고(청록 번쩍임 + '!')와 확실한 응징 틈이 있음
//  ① 머리 위 쌍칼 내려찍기(btChop): 두 칼을 머리 위로 → 앞으로 내리찍음. 좁은 라인(위아래로 비키면 피함), 큰 피해·부위 절단·화면 흔들림
//     → 칼이 바닥에 박혀 잠깐 못 움직임(응징 틈: 더 아프게 맞음, 움찔하지 않음)
//  ② 회전 베기(btSpin): 두 팔을 벌리고 1.75바퀴 — 칼이 길어 둘레가 아주 넓음 → 물러나서 피함. 끝나면 어지러워 휘청(응징 틈: 맞으면 움찔)
//  ③ 끌며 찌르기(btLunge): 칼끝을 바닥에 끌며(불꽃) 천천히 다가오다 라인을 따라 쭉 찌르며 돌진 → 위아래로 비킴. 찌른 뒤 몸이 앞으로 쏠림(응징 틈)
//  ④ 가위 자르기(btScissor): 두 칼을 X자로 벌렸다가 싹둑 — 가까운 앞. 사이에 낀 졸개(인간돼지 등 작은 적)는 두 동강
//  ⑤ 시체 던지기(btHurl): 허리를 숙여 구덩이의 시체를 집어 머리 위로 → 라인을 따라 내던짐 (멀리 있는 주인공)
//  격노(체력 50%↓): 더 빠르고, 공격을 이어 씀(내려찍기 → 회전 베기 등), 가끔 시체 더미에서 인간돼지가 기어 나옴, 가면 틈새로 김
//  졸개도 휘말림: 내려찍기·회전·찌르기·가위에 같은 편 졸개도 다침 (config.js BOSS_FF — 죽은 만큼 보충)
// 수치는 config.js BUTCHER. 무기방: 0 키로 보스 순환(철거반장 → 사이보그 → 도살자), Y 키 = 도살자 바로 격노
import { BUTCHER, FACTORY_FINALE, LANE } from './config.js';
import { mat4, rand, sign } from './math.js';
import { applyHit } from './combat.js';

const B = BUTCHER;
const RM = mat4.create(), PM = mat4.create();
const RAGE_TINT = [.85, .22, .12, .16];

// ------------------------------------------------------------------ 칼끝 위치
// 손(handF/handB) 격자에 칼이 들어 있으므로, 손 부위 복셀 중 관절(원점)에서 가장 먼 점 = 칼끝 (모델마다 한 번만 계산)
function tipLocal(e, k) {
  const mp = e.model.parts[k];
  if (mp.btTip) return mp.btTip;
  const v = mp.voxels; let best = [0, -1, 0], bd = 0;
  for (let i = 0; i < v.length; i += 6) { const d = v[i] * v[i] + v[i + 1] * v[i + 1]; if (d > bd) { bd = d; best = [v[i], v[i + 1], v[i + 2]]; } }
  return (mp.btTip = best);
}
// 칼끝 월드 위치 (손이 잘렸으면 null)
export function bladeTip(e, side) {
  const k = 'hand' + side;
  if (!e.parts[k]?.alive) return null;
  const root = e.rootMatrix(RM);
  e.partMatrix(k, root, PM);
  const t = tipLocal(e, k);
  return mat4.point([0, 0, 0], PM, t[0], t[1], t[2]);
}
const blades = e => (e.parts.handF?.alive ? 1 : 0) + (e.parts.handB?.alive ? 1 : 0);
// 회전 베기가 닿는 최대 반지름(m, 몸 가운데 → 칼끝, 바닥에서 본 원) = 바닥 고리 반지름. 칼끝 판정도 이 값을 넘지 않음
const spinReach = e => B.spin.reach * e.scale / 1.7;
const wrap = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

// ------------------------------------------------------------------ AI (enemy.js Enemy.butcher → 여기)
export function butcherAI(e, dt, t) {
  const g = e.game;
  if (!e.btInit) { e.btInit = true; e.btSummonT = B.rage.summonEvery; e.btLast = null; e.btTurnT = 0; }
  // [bossfix] 가만히 서 있는 주인공 응징: 가까이서 B.punish.still초 넘게 안 움직이면 쿨타임 무시
  const still = Math.hypot(t.vx ?? 0, t.vz ?? 0) < .3 && Math.abs(t.x - e.x) < B.punish.near;
  e.btStillT = still ? (e.btStillT ?? 0) + dt : 0;
  if (e.btStillT > B.punish.still && e.cool > 0) { e.cool = 0; e.btStillT = 0; }
  if (!e.btRage && e.hp < e.maxHp * B.rage.hp) enrage(e);
  if (e.btRage) rageTick(e, dt);
  const side = e.x < t.x ? -1 : 1;
  const dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z);
  // 거대한 몸이라 뒤돌기가 느림 → 뒤를 잡을 틈
  const want = t.x > e.x ? 1 : -1;
  if (want !== e.facing) { e.btTurnT += dt; if (e.btTurnT > (e.btRage ? B.turn * .5 : B.turn)) { e.facing = want; e.btTurnT = 0; } } else e.btTurnT = 0;
  // 격노: 앞 공격에서 이어지는 공격
  if (e.btChain) { const k = e.btChain; e.btChain = null; if (e.cool <= B.chainGap) { e.facing = want; return start(e, k, true); } }
  const sp = e.def.speed * (e.btRage ? B.rage.speed : 1);
  if (e.cool <= 0 && e.facing === want && blades(e) === 0) {   // 칼을 둘 다 잃음: 몸통 박치기·발차기만
    if (dz < .5 && dx < 2.2) { e.doAttack('eKick'); e.cool = rand(1.2, 1.8); return; }
    if (dz < .45 && dx > 3 && e.onScreen(1)) { e.doAttack('eCharge'); e.cool = rand(1.6, 2.4); return; }
  } else if (e.cool <= 0 && blades(e)) {
    const k = choose(e, dx, dz);
    if (k && (k === 'btSpin' || e.facing === want)) return start(e, k);   // 등 뒤에 붙으면 돌아서기 전에 회전 베기
  }
  // 이동: 칼 길이만큼 떨어진 거리(내려찍기가 닿는 곳)를 유지하며 라인을 맞춤
  const keep = B.keep * e.scale;
  const tx = dx < keep * .6 ? e.x + side * 1.5 : t.x + side * keep;
  e.moveToward(e.inScreen(tx, .8), t.z, sp * (dx > keep + 3 ? 1.5 : 1));   // [bossfix] 멀면 성큼성큼 다가옴 (예전 1.15·.8배)
}

// 상황에 맞는 공격 고르기 (같은 공격을 연달아 잘 안 씀)
function choose(e, dx, dz) {
  const g = e.game, s = e.scale, w = {};
  const near = dx < B.pick.near * s, mid = dx < B.pick.mid * s;
  // 주변(앞뒤)에 적대 캐릭터가 둘 이상이거나 등 뒤에 붙어 있으면 회전 베기
  let around = 0, behind = false;
  for (const a of g.actors) {
    if (a.team === e.team || !a.alive || a.hidden || a.state === 'ko') continue;
    const d = Math.hypot(a.x - e.x, (a.z - e.z) * 1.4);
    if (d < B.pick.spin * s) { around++; if ((a.x - e.x) * e.facing < 0) behind = true; }
  }
  if (around >= 2 || behind) w.btSpin = 3;
  // [bossfix] 라인(z)이 조금 어긋나도 공격을 시작함 — 예고 동안 라인을 따라옴(B.track). 예전엔 z를 딱 맞출 때까지 걷기만 해서 멈칫거림
  const R = spinReach(e);
  if (near && dz < 1.0) { w.btScissor = 3; w.btSpin = (w.btSpin ?? 0) + 1.5; w.btChop = 1.5; }
  else if (mid && dz < 1.0) { w.btChop = 4; if (dx < R) w.btSpin = (w.btSpin ?? 0) + 1.2; }
  else if (dz < 1.2 && dx < B.pick.far * s && e.onScreen(.6)) { w.btLunge = 3; if (dx > B.pick.hurl * s && blades(e) && e.hasArms()) w.btHurl = 2.6; }
  else if (dx < R && dz < R * .8) w.btSpin = (w.btSpin ?? 0) + 1;   // 라인이 많이 어긋나도 칼 둘레 안이면 회전 베기
  if (dx > B.punish.far && blades(e) && e.hasArms() && e.onScreen(.6)) w.btHurl = (w.btHurl ?? 0) + 3;   // 멀리 도망친 주인공에게 시체를 던짐
  if (e.btLast && w[e.btLast]) w[e.btLast] *= .3;
  let sum = 0; for (const k in w) sum += w[k];
  if (!sum) return null;
  let r = Math.random() * sum;
  for (const k in w) { r -= w[k]; if (r <= 0) return k; }
  return null;
}

function start(e, k, chained = false) {
  const g = e.game;
  e.btLast = k;
  e.doAttack(k);
  const c = B.cool[k] ?? [1.4, 2.0];
  e.cool = rand(c[0], c[1]) * (e.btRage ? B.rage.cool : 1);
  e.btStuck = false; e.btStuckT = 0; e.btDizzy = false;
  // 격노: 내려찍기·찌르기 다음에 회전 베기 / 가위 다음에 내려찍기를 이어 씀
  if (e.btRage && !chained && Math.random() < B.rage.chain) e.btChainNext = { btChop: 'btSpin', btLunge: 'btSpin', btScissor: 'btChop' }[k] ?? null;
  else e.btChainNext = null;
  if (k === 'btLunge' || k === 'btChop') g.sfx?.('clang');
}

function enrage(e) {
  const g = e.game;
  e.btRage = true; e.phase2 = true;
  e.atkSpeed = B.rage.atkSpeed;
  e.tintRage = RAGE_TINT;
  g.banner(B.rage.banner, 2.2);
  g.shake(.45); g.sfx?.('slam');
  g.scream?.('taunt', e);   // 가면 속에서 낮게 웃음 (비명 장치가 꺼져 있으면 소리 없음)
  for (let i = 0; i < 26; i++) g.debris.puff(e.x + rand(-.4, .4), e.y + 2.6 * e.scale, e.z + rand(-.2, .2), [0xd8d4cc, 0xb8b4ac], 1, 2.2, .2, .9, -1.2);
  summon(e, B.rage.first);
  e.btSummonT = B.rage.summonEvery;
}

function rageTick(e, dt) {
  const g = e.game;
  // 가면 틈새로 뿜는 김 + 피 섞인 침
  if (Math.random() < dt * 9) g.debris.puff(e.x + e.facing * .25 * e.scale + rand(-.1, .1), e.y + 2.05 * e.scale, e.z + .15, [0xd8d4cc, 0xc4c0b8, 0x9a9690], 1, .9, .16, .8, -1.4);
  if (Math.random() < dt * 2) g.debris.sparks(e.x + e.facing * .3 * e.scale, e.y + 1.9 * e.scale, e.z + .2, 0x9a1418, 2, 1.5);
  e.tintRage = Math.sin(g.time * 7) > 0 ? RAGE_TINT : null;
  if ((e.btSummonT -= dt) <= 0) {
    e.btSummonT = B.rage.summonEvery;
    const minions = g.enemies.filter(m => !m.dead && !m.remove && !m.isBoss).length;
    if (minions < B.rage.maxMinions) summon(e, B.rage.summon);
  }
}

// 시체 더미(화면 양 끝)에서 인간돼지가 기어 나옴
//  [finale] 육포 공장 시체 방: 잠긴 화면 양쪽 안쪽의 뒤 가장자리 시체 더미 앞(FACTORY_FINALE.rageZ)에서 튀어나옴 (방 밖·통로에서 오지 않게)
function summon(e, n) {
  const g = e.game, fin = g.stage.factory?.finale, L = g.lock;
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? -1 : 1, m = g.spawnEnemy(B.rage.minion, side);
    m.mad = true; m.cool = rand(.6, 1.2);
    if (fin?.st.landed && L && L.cx > fin.room) {
      const F = FACTORY_FINALE, x = Math.min(fin.b - 1, Math.max(fin.room + 1, L.cx + side * (g.viewHalf - rand(F.rageIn[0], F.rageIn[1]))));
      m.x = x; m.z = Math.max(LANE.zMin + .05, F.rageZ); m.y = fin.floorY + .5; m.groundY = fin.floorY; m.vy = 4.2; m.facing = -side; m.fromPile = true;
      g.debris.puff(m.x, fin.floorY + .6, m.z - .8, [0xbc937c, 0x7a1010, 0x9c8a74], 12, 2.2, .16, .7, .2);   // 시체 더미가 들썩이며 살점이 튐
    }
    g.debris.puff(m.x, m.y + .3, m.z, [0x7a1010, 0x5a0c0c, 0x9c8a74], 10, 1.8, .14, .6, .4);
    g.bleed(m.x, m.y + .4, m.z, i % 2 ? 1 : -1, 10);
  }
  if (n) g.texts.add(e.x, e.y + 2.6 * e.scale, e.z, B.rage.summonText, 'hurt');
}

// ------------------------------------------------------------------ 공격 중 매 프레임 (enemy.js update의 공격 분기에서 updateAttack 전에 부름)
export function butcherAttackTick(e, dt) {
  const a = e.attack, g = e.game;
  if (!a || !a.key.startsWith('bt')) return;
  const d = a.def, s = d.startup, end = s + d.active, ph = e.attackPhase();
  e.dmgTakenMul = 1;
  // [bossfix] 슈퍼아머: 예고(startup)는 B.armor.windup만큼 맞기 전엔 안 끊기고, 휘두르는 순간(active)은 안 끊김. 응징 틈(recovery)은 아래 패턴별 (칼 박힘·휘청·쏠림)
  if (ph !== 'recovery') { e.poise = B.armor.windup; if (ph === 'active') e.armorAcc = Math.min(e.armorAcc, -1e6); }
  else if (!a.btRec) { a.btRec = true; e.poise = e.def.poise; e.armorAcc = 0; }
  // [bossfix] 예고 앞쪽(track.until)까지는 라인(z)을 따라옴 — 끝에 위아래로 비키면 피함
  const tg = e.target;
  if (ph === 'startup' && tg && a.key !== 'btSpin' && a.t < s * B.track.until) {
    const dz = tg.z - e.z, st = B.track.speed * dt;
    e.z = Math.max(LANE.zMin, Math.min(LANE.zMax, e.z + Math.max(-st, Math.min(st, dz))));
  }
  if (a.key === 'btChop') {
    if (ph === 'startup' && Math.random() < .3) g.debris.sparks(e.x - e.facing * .3 * e.scale, e.y + 3.4 * e.scale, e.z + .2, 0x7ff6ff, 1, 1);
    if (a.t >= s && !a.btImpact) {   // 내리찍은 순간: 칼끝이 바닥에 박힘 — 흙먼지·불꽃·핏물, 화면 흔들림
      a.btImpact = true;
      for (const sd of ['F', 'B']) {
        const tp = bladeTip(e, sd); if (!tp) continue;
        const fy = Math.max(g.floorAt(tp[0], tp[2]), e.y - 1);
        g.debris.puff(tp[0], fy + .1, tp[2], [0xbdb6a6, 0x9c958a, 0x7a7266], 18, 3.4, .2, .55, .6);
        g.debris.sparks(tp[0], fy + .15, tp[2] + .2, 0xffd27a, 14, 5);
        g.stains?.add?.(tp[0], fy, tp[2], 1, 1, .6);
      }
      g.sfx?.('slam'); g.shake(B.chop.shake);
    }
    // 칼이 바닥에 박힘: 응징 틈 (움찔하지 않는 대신 더 아프게 맞음), 뽑아낼 때 끙끙
    const stuck = a.t >= end && a.t < end + B.chop.stuck;
    if (!stuck && e.btStuck) { e.btStuck = false; e.armorAcc = 0; }   // 칼을 뽑아냄
    if (stuck) {
      if (!e.btStuck) { e.btStuck = true; g.texts.add(e.x, e.y + 2.7 * e.scale, e.z, B.chop.stuckText, 'item'); }
      e.armorAcc = -1e9; e.dmgTakenMul = B.chop.stuckMul; e.vx = 0;   // 박혀서 움찔할 수도 없음 (끝나면 endAttack이 0으로)
      if (Math.random() < dt * 8) for (const sd of ['F', 'B']) { const tp = bladeTip(e, sd); if (tp) g.debris.sparks(tp[0], g.floorAt(tp[0], tp[2]) + .1, tp[2] + .2, 0xffd27a, 2, 2); }
    }
  } else if (a.key === 'btSpin') {
    if (ph === 'active') for (const sd of ['F', 'B']) { const tp = bladeTip(e, sd); if (tp && Math.random() < .8) g.debris.sparks(tp[0], Math.max(tp[1], g.floorAt(tp[0], tp[2]) + .05), tp[2], 0xffd27a, 2, 2.5); }   // 칼끝이 바닥을 긁으며 불꽃 (고리를 따라)
    if (ph === 'startup' && !a.btGrind && a.t > s * .35) { a.btGrind = true; g.sfx?.('clang', .7); }   // 칼을 비비며 예고
    // 다 돌고 나면 어지러워 휘청: 응징 틈 (맞으면 움찔 — 버팀 없음)
    if (ph === 'recovery') { if (!e.btDizzy) { e.btDizzy = true; g.texts.add(e.x, e.y + 2.7 * e.scale, e.z, B.spin.dizzyText, 'item'); } e.armorAcc = e.poise; e.dmgTakenMul = B.spin.dizzyMul; }
  } else if (a.key === 'btLunge') {
    if (ph === 'startup') {   // 칼끝을 바닥에 끌며 천천히 다가옴 (불꽃)
      e.vx = e.facing * B.lunge.creep * e.legFactor();
      if (Math.random() < .6) for (const sd of ['F', 'B']) { const tp = bladeTip(e, sd); if (tp) g.debris.sparks(tp[0], g.floorAt(tp[0], tp[2]) + .08, tp[2] + .15, 0xffc060, 2, 3); }
      if (Math.floor(a.t * 7) !== Math.floor((a.t - dt) * 7)) g.sfx?.('clang', .5);
    }
    if (ph === 'recovery') { e.armorAcc = e.poise; e.dmgTakenMul = B.lunge.overMul; e.vx *= Math.pow(.02, dt); }
  } else if (a.key === 'btScissor') {
    if (a.t >= s && !a.btSnip) { a.btSnip = true; g.sfx?.('cut', 1.2); }
    if (ph === 'recovery') e.armorAcc = e.poise;
  } else if (a.key === 'btHurl') {
    // 허리를 숙여 시체를 집어 올림 (집기 전에 맞아 끊기면 시체는 생기지 않음)
    if (!e.carry && !a.btPicked && a.t > s * B.hurl.pickAt) {
      a.btPicked = true; e.carry = { kind: 'bt_corpse' };
      g.bleed(e.x + e.facing * .9 * e.scale, e.y + .4, e.z, e.facing, 12); g.sfx?.('splat');
    }
  }
  if (e.btChainNext && a.t + dt * (e.atkSpeed || 1) >= end + d.recovery) { e.btChain = e.btChainNext; e.btChainNext = null; e.cool = Math.min(e.cool, B.chainGap); }
}

// 공격이 끝나거나 끊김
export function butcherAttackEnd(e, interrupted) {
  e.dmgTakenMul = 1; e.btStuck = false; e.btDizzy = false; e.poise = e.def.poise; e.btTrail = null;
  if (interrupted) { e.btChain = null; e.btChainNext = null; }
}

// ------------------------------------------------------------------ [bossfix] 회전 베기 판정 (actor.activeFrame → enemy.customActive → 여기)
// 2026-12-02 사용자: '회전 공격이 어떻게 맞는 건지 모르겠다' → 예전엔 앞뒤 4.4 m × 라인 1.5 m 상자 한 번 판정이라 보이는 칼과 맞는 곳이 달랐음.
//  이제 두 칼끝을 매 프레임 따라가며, 칼이 지나간 부채꼴(몸 가운데 → 칼끝 반지름) 안의 몸을 벰 — 칼이 지나갈 때마다 한 번씩(최대 hitMax번, downAt번째에 넘어짐).
//  바닥 고리(drawButcherFx)의 반지름도 같은 칼끝 거리라 고리 밖에 있으면 안 맞음
export function butcherActive(e, a, dt) {
  if (a.def.custom !== 'spin') return false;
  const g = e.game, S = B.spin, d = a.def;
  a.btHits ??= new Map();
  const tips = [];
  for (const sd of ['F', 'B']) {
    const tp = bladeTip(e, sd); if (!tp) continue;
    const ang = Math.atan2(tp[2] - e.z, tp[0] - e.x), r = Math.min(spinReach(e), Math.hypot(tp[0] - e.x, tp[2] - e.z));
    e.btSpinR = r;   // 지금 칼끝 반지름 (테스트용)
    const prev = a['btAng' + sd]; a['btAng' + sd] = ang;
    const tr = (e.btTrail ??= { F: [], B: [] })[sd]; tr.push([ang, r, tp[1], g.time]); if (tr.length > 12) tr.shift();
    if (prev == null) continue;
    const sweep = wrap(ang - prev);
    if (sd === 'F') { a.btTurn = (a.btTurn ?? 0) + Math.abs(sweep); if (a.btTurn > Math.PI) { a.btTurn -= Math.PI; g.sfx?.('swing'); } }   // 반 바퀴마다 '휙'
    tips.push({ prev, sweep, r });
  }
  for (const v of g.actors) {
    const ff = d.bossFF && v !== e && v.team === e.team;
    if ((v.team === e.team && !ff) || v.dead || v.hidden || v.remove || Math.abs(v.y - e.y) > 1.3) continue;
    const dx = v.x - e.x, dz = v.z - e.z, dist = Math.hypot(dx, dz), rad = v.radius ?? .4;
    const n = a.btHits.get(v) ?? 0;
    if (n >= S.hitMax || dist < S.inner || g.time - (v.btSpinT ?? -9) < .14) continue;
    const va = Math.atan2(dz, dx), w = Math.asin(Math.min(1, rad / Math.max(dist, .01)));
    let hit = false;
    for (const t of tips) {
      if (dist > t.r + rad) continue;
      const off = wrap(va - t.prev);
      if (t.sweep >= 0 ? off >= -w && off <= t.sweep + w : off <= w && off >= t.sweep - w) { hit = true; break; }
    }
    if (!hit) continue;
    const h = { attacker: e, dmg: d.dmg, knock: d.knock, dir: sign(dx) || e.facing, zone: d.zone, knockdown: n + 1 >= S.downAt, sever: d.sever, mode: 'cut',
      hitstop: d.hitstop, shake: d.shake, strong: true, big: n + 1 >= S.downAt };
    if (ff) h.ff = e;
    a.btHits.set(v, n + 1); v.btSpinT = g.time;
    if (applyHit(g, v, h)) {
      e.onHitLanded?.(v, d, h);
      g.debris.sparks(v.x - h.dir * .15, v.y + 1.1 * v.scale, v.z + .25, 0xfff0c0, 10, 4);   // 칼이 몸을 스치며 튀는 불꽃
    }
  }
  return true;
}

// [bossfix] 공격 중이 아닐 때 맞으면 (combat.applyHit → enemy.hitGuard → 여기). true = 피해만 받고 움찔하지 않음
//  예전: 맞을 때마다 0.18초 움찔(hurt) → 그동안 쿨타임도 안 줄어 연타에 갇혀 '서서 맞기만' 했음
//  이제: 움찔은 B.armor.flinchGap초에 한 번, 움찔하면 곧바로 반격(flinchCool), burstWin초 안에 burst 넘게 맞으면 회전 베기로 털어냄
export function butcherGuard(e, dmg, h) {
  if (e.state === 'attack' || e.state === 'down' || e.state === 'getup' || h.explosion) return false;
  const g = e.game, A = B.armor, now = g.time;
  e.btHeat = (e.btHeat ?? 0) * Math.exp(-(now - (e.btHeatT ?? now)) / A.burstWin) + dmg; e.btHeatT = now;
  if (e.btHeat >= A.burst && blades(e) && e.grounded && e.hp > 0) {
    e.btHeat = 0; e.interrupt?.();
    start(e, 'btSpin', true); e.cool = Math.max(e.cool, .4);
    return true;
  }
  if (now - (e.btFlinchAt ?? -9) < A.flinchGap) { e.vx += (h.dir || 0) * .8; return true; }
  e.btFlinchAt = now; e.cool = Math.min(e.cool, A.flinchCool);
  return false;
}

// [bossfix] 회전 베기 예고·궤적 (game.render → 캐릭터 다음): 예고 동안 칼끝이 닿는 둘레를 바닥 고리로(청록·핏빛 깜빡, 점점 진하게),
//  도는 동안은 불꽃빛 고리 + 칼끝 뒤로 끌리는 궤적. 고리 반지름 = 판정 최대 반지름 (spinReach)
const FXB = new Float32Array(700 * 7);
export function drawButcherFx(r, g) {
  const S = B.spin, RG = S.ring;
  let n = 0;
  const put = (x, y, z, s, c) => { if (n >= 700) return; const o = n * 7; FXB[o] = x; FXB[o + 1] = y; FXB[o + 2] = z; FXB[o + 3] = s; FXB[o + 4] = c[0]; FXB[o + 5] = c[1]; FXB[o + 6] = c[2]; n++; };
  let alpha = .8;
  for (const e of g.enemies) {
    if (e.def.ai !== 'butcher' || e.dead || e.attack?.key !== 'btSpin') continue;
    const a = e.attack, ph = e.attackPhase(), R = spinReach(e);
    const fl = g.floorAt(e.x, e.z), fy = (fl > -90 ? fl : e.y) + .04;
    if (ph === 'startup' || ph === 'active') {
      const u = ph === 'startup' ? Math.min(1, a.t / a.def.startup) : 1;
      const c = ph === 'startup' ? (Math.floor(g.time * 14) % 2 ? RG.warn : RG.bone) : RG.spark;
      alpha = ph === 'startup' ? .45 + .5 * u : .85;
      for (const [rr, col, k] of [[R + .1, RG.dark, 1.15], [R, c, 1], [R - .11, c, .8]]) for (let i = 0; i < RG.n; i++) {   // 바깥 검은 테 + 두 줄 고리
        const t = i / RG.n * Math.PI * 2;
        put(e.x + Math.cos(t) * rr, fy - (col === RG.dark ? .01 : 0), e.z + Math.sin(t) * rr, RG.size * k * (ph === 'startup' ? .7 + .3 * u : 1), col);
      }
    }
    // 칼끝 궤적: 최근 칼끝 각도 사이를 촘촘히 이어 그림 (최근일수록 큼)
    if (ph === 'active' && e.btTrail) for (const sd of ['F', 'B']) {
      const tr = e.btTrail[sd];
      for (let i = 1; i < tr.length; i++) {
        const [a0, r0, y0, t0] = tr[i - 1], [a1, r1, y1, t1] = tr[i], age = g.time - t1;
        if (age > .22) continue;
        const sw = wrap(a1 - a0), k = Math.max(2, Math.ceil(Math.abs(sw) / .09));
        for (let j = 0; j < k; j++) {
          const f = j / k, an = a0 + sw * f, rr = r0 + (r1 - r0) * f, yy = y0 + (y1 - y0) * f;
          const s = .13 * (1 - age / .22) * (.5 + .5 * f);
          for (const q of [1, .82, .64]) put(e.x + Math.cos(an) * rr * q, yy, e.z + Math.sin(an) * rr * q, s * (q === 1 ? 1 : .7), RG.trail);
        }
      }
    }
  }
  if (n) r.drawInstances(FXB, n, alpha, true);
}

// 가위 자르기에 낀 졸개: 작은 적은 두 동강 (보스 자신·큰 적은 그냥 맞음)
export function butcherSnip(e, v, hit) {
  const g = e.game;
  if (v.team !== e.team || v.isBoss || v.dead || v.maxHp > B.scissor.snipMaxHp) return;
  g.kill(v, { ...hit, dmg: 999, bisect: 1, strong: true, mode: 'cut', ff: e, knock: 3 });
  g.bleed(v.x, v.y + 1, v.z, hit.dir, 30);
  g.texts.add(v.x, v.y + 2, v.z, B.scissor.snipText, 'sever');
}

// ------------------------------------------------------------------ 공격 자세 (actor.js attackPose → anim 이름이 bt로 시작하면 여기)
// 칼 방향(아래 = 0, 앞 = π/2, 위 = π) = 팔(arm) + 팔꿈치(hand) + 손 격자 안의 칼 각(앞손 .79, 뒷손 1.37 — chars_butcher.js MACHETE.tilt)
const OFF = { F: Math.PI / 2 - .78, B: Math.PI / 2 - .2 };
const aim = (T, sd, arm, th) => { T['arm' + sd] = arm; T['hand' + sd] = th - arm - OFF[sd]; };
const ease = u => u * u * (3 - 2 * u);
export function butcherPose(e, T, a, d, ph) {
  const t = e.game.time, S = ph === 'startup', A = ph === 'active';
  const u = S ? Math.min(1, a.t / d.startup) : 1, r = ph === 'recovery' ? (a.t - d.startup - d.active) / d.recovery : 0;
  switch (d.anim) {
    case 'btChop': {   // 두 칼을 머리 위로 천천히 → 앞 바닥으로 내리찍음 → 박힌 채 버팀 → 뽑아냄
      const stuckR = B.chop.stuck / d.recovery;
      if (S) {
        // 팔을 머리 위로 올리며 칼을 먼저 세우고(위) → 등 뒤로 젖힘. 칼이 아주 길어 똑바로 세우면 화면 위로 나가므로 끝 자세는 뒤로 비스듬히
        const k = ease(u), sh = u > .8 ? Math.sin(t * 40) * .04 : 0, up = Math.sin(Math.PI * Math.min(1, u * 1.15)) * .9;   // 끝에서 부르르
        aim(T, 'F', .4 + k * 2.3, 1.39 + k * (B.chop.windup - 1.39) + up + sh); aim(T, 'B', .3 + k * 2.3, 1.39 + k * (B.chop.windup - 1.39) + up - .1 - sh);
        T.torso = .38 * k; T.head = -.25 * k; T.legF = .45; T.shinF = -.25; T.legB = -.45; T.shinB = -.2;
        e.poseRate = 9;
      } else if (A || r < stuckR) {
        const w = A ? 0 : Math.sin(t * 26) * .03;   // 박힌 칼을 빼려고 끙끙
        aim(T, 'F', .95 + w, B.chop.bladeDown); aim(T, 'B', .85 - w, B.chop.bladeDown + .05);
        T.torso = -.55 + w; T.head = .2; T.legF = .7; T.shinF = -.55; T.legB = -.55; T.shinB = -.35;
        e.poseRate = A ? 60 : 30;
      } else {
        aim(T, 'F', .4, 1.4); aim(T, 'B', .3, 1.3); T.torso = -.1; T.legF = .4; T.legB = -.35; e.poseRate = 8;
      }
      break;
    }
    case 'btSpin': {   // 웅크려 몸을 비틀었다가(예고) 두 팔을 앞뒤로 쭉 뻗고 빙글빙글 → 어지러워 휘청
      if (S || A) {
        const SP = B.spin.pose;   // [bossfix] 칼끝이 그리는 원 = 판정 원 (예전 자세는 칼끝 반지름 6.2 m — 화면 대부분을 덮어 어디까지 닿는지 읽을 수 없었음)
        aim(T, 'F', SP.armF, SP.bladeF); aim(T, 'B', SP.armB, SP.bladeB);
        T.torso = -.15; T.legF = .55; T.shinF = -.45; T.legB = -.5; T.shinB = -.4;
        if (S) { T.twist = 1.1 * ease(u); e.poseRate = 7; }
        else { e.spin = ((a.t - d.startup) / d.active) * Math.PI * 2 * B.spin.turns; e.poseRate = 40; }
      } else {
        const w = Math.sin(t * 6);
        aim(T, 'F', .3 + w * .15, .9); aim(T, 'B', .2 - w * .15, .7);
        T.torso = .15 + w * .12; T.head = Math.sin(t * 9) * .35; T.legF = .3 + w * .2; T.legB = -.3 + w * .2; e.poseRate = 10;
      }
      break;
    }
    case 'btLunge': {   // 칼끝을 앞 바닥에 끌며 걸어옴 → 두 칼을 앞으로 내지르며 돌진 → 앞으로 쏠림
      if (S) {
        const w = Math.sin(a.t * 9);
        aim(T, 'F', .15, B.lunge.drag); aim(T, 'B', .05, B.lunge.drag + .08);
        T.torso = -.35; T.head = .15; T.legF = w * .45; T.legB = -w * .45; T.shinF = -Math.max(0, -w) * .7; T.shinB = -Math.max(0, w) * .7;
        e.poseRate = 14;
      } else if (A) {
        const w = Math.sin(t * 30);
        aim(T, 'F', 1.45, Math.PI / 2); aim(T, 'B', 1.3, Math.PI / 2 - .12);
        T.torso = -.65; T.head = .35; T.legF = .9 + w * .3; T.shinF = -.3; T.legB = -.7 - w * .3; T.shinB = -.8; e.poseRate = 45;
      } else {
        aim(T, 'F', 1.2, 1.35); aim(T, 'B', 1.0, 1.25); T.torso = -.7 + r * .5; T.head = .3; T.legF = .9; T.shinF = -.5; T.legB = -.6; T.shinB = -.6; e.poseRate = 10;
      }
      break;
    }
    case 'btScissor': {   // 두 칼을 위아래로 크게 벌려 X자 → 싹둑 교차
      if (S) {
        const k = ease(u);
        aim(T, 'F', 1.0 + .5 * k, 1.6 + .9 * k); aim(T, 'B', 1.0 + .3 * k, 1.4 - .75 * k);
        T.torso = .1 * k; T.legF = .45; T.legB = -.4; T.shinB = -.25; e.poseRate = 10;
      } else {
        aim(T, 'F', 1.3, 1.52); aim(T, 'B', 1.4, 1.64);   // 두 날이 겹쳐 닫힘
        T.torso = -.25; T.head = .1; T.legF = .55; T.shinF = -.2; T.legB = -.45; T.shinB = -.3; e.poseRate = A ? 70 : 12;
      }
      break;
    }
    case 'btHurl': {   // 허리를 깊이 숙여 시체를 집음 → 머리 위로 번쩍 → 앞으로 내던짐
      const pick = B.hurl.pickAt;
      if (S && u < pick) {
        aim(T, 'F', .9, 1.0); aim(T, 'B', .8, 1.0); T.torso = -.95; T.head = .4; T.legF = .7; T.shinF = -.9; T.legB = -.3; T.shinB = -.8; e.poseRate = 8;
      } else if (S) {
        aim(T, 'F', 1.85, 3.1); aim(T, 'B', 1.75, 3.0); T.torso = .3; T.head = -.15; T.legF = .3; T.legB = -.35; e.poseRate = 10;   // 시체를 가슴 앞에 치켜들고 뒤로 젖힘
      } else {
        aim(T, 'F', 1.0, 1.4); aim(T, 'B', .9, 1.3); T.torso = -.4; T.legF = -.25; T.legB = .35; e.poseRate = 30;
      }
      break;
    }
  }
}
