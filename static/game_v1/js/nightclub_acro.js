// [acro] 채찍 여전사 체술 (2026-12-03 기획 "여전사들은 이전의 닌자처럼 체술을 쓰게 — 순식간에 움직이고, 채찍질도 재빠르게, 얄밉게.
//  닌자가 멀리서 공격하고 재주를 넘는 캐릭이라면 이 캐릭은 재주를 넘으면서 멀리서 채찍으로 재빨리 치는 캐릭")
//  몸놀림(셋 공통): 뒤로 재주넘기 회피 · 옆으로 공중제비(라인 바꾸기) · 순간 돌진(잔상) · 주인공 머리 위로 넘어 뒤에 착지 · 맞힌 뒤 깔깔 웃으며 재주넘어 빠지기 · 바짝 붙으면 발차기
//  공중 채찍: 뒤로 재주넘다 꼭대기에서 '딱'(공중에 잠깐 멈춤) · 앞으로 재주넘어 내려치기
//  공정함: 회피는 재사용·확률(config) · 공격이 끝난 뒤 open초는 피하지 않음(응징 틈) · 맞음·넘어짐·잡힘·감전 중엔 못 피함 · 착지 자리는 늘 화면 안([onscreen])
// 수치 config.js NIGHTCLUB_FOES.whip.acro, 무기방 Shift+E = 켜고 끄기(game.ncAcro). 연결: nightclub_foes.js(AI·매 프레임), actor.js(자세·잔상·옆 공중제비 회전), game.js(몸 밀어내기 건너뜀)
import { NIGHTCLUB_FOES as F, LANE, GRAVITY, ONSCREEN } from './config.js';
import { clamp, rand, sign } from './math.js';

let H = { log() {}, laugh() {} };
export function setAcroHooks(h) { H = h; }   // nightclub_foes.js가 넘겨 줌 (횟수 기록·웃음)

const C = () => F.whip.acro;
const V = e => C().v[e.def.nc];
const NO_EVADE = ['hurt', 'down', 'getup', 'dying', 'ko', 'headless', 'panic', 'taunt', 'attack', 'latched'];
const DUST = [0xbdb6a6, 0x9c958a];

// 체술을 쓰는가 (설정·무기방 켜기·두 다리·팔)
export function acroOn(e) {
  const A = C();
  return A.on && e.game.ncAcro !== false && !!V(e) && e.legCount() === 2 && e.hasArms() && !e.mounted && !e.leash;
}

// 가중치로 하나 고르기 (ok가 거짓인 것은 빼고)
function pickW(w, ok) {
  const list = []; let sum = 0;
  for (const k in w) if (w[k] > 0 && ok(k)) { list.push([k, w[k]]); sum += w[k]; }
  if (!sum) return null;
  let r = Math.random() * sum;
  for (const [k, p] of list) if ((r -= p) <= 0) return k;
  return list[list.length - 1][0];
}

// 착지 자리 확인: 화면 안([onscreen] 그 깊이의 화면 폭) · 걷는 길 안 · 같은 높이 바닥 · 가는 길에 벽 없음 (ground: 땅으로 달림 → 구덩이도 안 됨)
function landOk(e, x, z, ground = false) {
  const g = e.game;
  if (Math.abs(e.inScreen(x, ONSCREEN.aiMargin, z) - x) > .01) return false;
  if (Math.abs(e.inLane(z) - z) > .01) return false;
  const zr = g.stage.zRange?.(x); if (zr && (z < zr[0] || z > zr[1])) return false;
  const fl = g.floorAt(x, z); if (fl < -90 || Math.abs(fl - e.y) > .45) return false;
  for (let i = 1; i <= 5; i++) {
    const u = i / 5, px = e.x + (x - e.x) * u, pz = e.z + (z - e.z) * u;
    if (g.wallAt(px, pz, e.y + .2)) return false;
    if (ground && Math.abs(g.floorAt(px, pz) - e.y) > .4) return false;
  }
  return true;
}

// 뛰어오름: (tx, tz)에 내려앉게 속도를 맞춤. spin: 1 = 뒤로 재주넘기, -1 = 앞으로, roll = 옆 공중제비(깊이 방향)
function leap(e, kind, tx, tz, mv, o = {}) {
  const g = e.game, A = C(), T = 2 * mv.vy / GRAVITY;
  e.interrupt();
  e.vx = (tx - e.x) / T; e.vz = (tz - e.z) / T; e.vy = mv.vy; e.grounded = false;
  e.liftOff?.(); e.setState('jump');
  e.acro = { kind, t: 0, T, spin: o.spin ?? 1, spinT: o.spinT ?? T * .85, roll: !!o.roll, key: o.key, atkAt: o.atkAt, then: o.then, chain: o.chain ?? 0, pass: true, tx, tz };
  e.flip = 0; e.roll = 0;
  if (mv.inv) e.invuln = Math.max(e.invuln, mv.inv);   // 뛰어오르는 순간만 잠깐 무적 (꼭대기·착지는 맞음)
  e.ghostT = A.ghost.flip;
  g.debris.puff(e.x, e.y + .05, e.z, DUST, 6, 1.6, .1, .35, -0.1);
  g.sfx?.('swing');
  H.log(g, kind); H.log(g, 'flip');
}
// 순간 돌진 (땅 위, 잔상)
function dash(e, tx, tz, then) {
  const g = e.game, A = C(), M = A.move.dash, v = V(e);
  e.interrupt();
  e.facing = sign(tx - e.x) || e.facing;
  e.acro = { kind: 'dash', t: 0, tx, tz, sp: M.speed * (v.spd ?? 1), max: M.maxT, then, pass: true };
  e.ghostT = A.ghost.dash;
  g.debris.puff(e.x - e.facing * .3, e.y + .05, e.z, DUST, 8, 2.2, .12, .35, -0.1);
  g.sfx?.('swing');
  H.log(g, 'dash');
}

// ---------------------------------------------------------------- 기술별 시작 (가능하면 true)
// 뒤로 재주넘기 (주인공 반대쪽으로)
function tryBack(e, p, go) {
  const M = C().move.back, side = sign(e.x - p.x) || -e.facing, tx = e.x + side * rand(...M.dist) * e.scale;
  if (!landOk(e, tx, e.z)) return false;
  if (go) { e.facing = -side; leap(e, 'back', tx, e.z, M, { spin: 1 }); }
  return true;
}
// 뒤로 재주넘으며 꼭대기에서 채찍 '딱' (key: 공격, chain: 이어서 몇 번 더)
function tryAir(e, p, go, chain = 0) {
  const M = C().move.air, v = V(e), side = sign(e.x - p.x) || -e.facing, tx = e.x + side * rand(...M.dist) * e.scale;
  if (Math.abs(p.z - e.z) > .5 || !landOk(e, tx, e.z)) return false;
  if (go) {
    const at = M.vy / GRAVITY * M.at;
    e.facing = -side; leap(e, 'air', tx, e.z, M, { spin: 1, spinT: at * .95, key: v.airKey ?? 'ncAirCrack', atkAt: at, chain });
  }
  return true;
}
// 앞으로 재주넘어 내려치기 (주인공 앞 stop m에 착지하며 '딱')
function tryFlip(e, p, go) {
  const M = C().move.flip, side = sign(e.x - p.x) || -e.facing, tx = p.x + side * M.stop * e.scale, tz = e.inLane(p.z);
  if ((tx - e.x) * side > -.6 || Math.abs(p.x - e.x) > M.max * e.scale || Math.abs(p.z - e.z) > .6 || !landOk(e, tx, tz)) return false;   // 앞으로 나아가는 경우만
  if (go) {
    const T = 2 * M.vy / GRAVITY, at = T - 0.22 - .03;
    e.facing = -side; leap(e, 'flip', tx, tz, M, { spin: -1, spinT: at * .95, key: 'ncFlipLash', atkAt: at });
  }
  return true;
}
// 주인공 머리 위로 넘어 뒤에 착지 → 돌아서서 then 공격
function tryVault(e, p, go) {
  const M = C().move.vault, v = V(e), side = sign(e.x - p.x) || -e.facing, dx = Math.abs(p.x - e.x);
  if (dx < M.range[0] || dx > M.range[1] || Math.abs(p.z - e.z) > M.dz) return false;
  const tx = p.x - side * M.over * e.scale, tz = e.inLane(p.z);
  if (!landOk(e, tx, tz)) return false;
  if (go) { e.facing = -side; leap(e, 'vault', tx, tz, M, { spin: -1, then: v.vaultThen ?? 'quick' }); }
  return true;
}
// 옆으로 공중제비 (라인 바꾸기, 주인공에게서 살짝 멀어짐). tz를 주면 그 깊이로
function tryRoll(e, p, go, tz = null) {
  const M = C().move.roll, side = sign(e.x - p.x) || -e.facing;
  if (tz == null) { const up = (LANE.zMax - e.z) > (e.z - LANE.zMin) ? 1 : -1; tz = e.inLane(e.z + up * M.dz); }
  const tx = e.x + side * M.dx;
  if (Math.abs(tz - e.z) < .5 || !landOk(e, tx, tz)) return false;
  if (go) leap(e, 'roll', tx, tz, M, { roll: true, spin: sign(tz - e.z) * -e.facing });
  return true;
}
// 순간 돌진으로 채찍 거리까지 파고듦 → then 공격
function tryDash(e, p, go, W) {
  const M = C().move.dash, v = V(e), side = sign(e.x - p.x) || -e.facing, dx = Math.abs(p.x - e.x);
  if (dx < M.min || dx > M.max || Math.abs(p.z - e.z) > M.dz) return false;
  const tx = p.x + side * W.keep[0] * e.scale, tz = e.inLane(p.z);
  if (!landOk(e, tx, tz, true)) return false;
  if (go) dash(e, tx, tz, v.dashThen ?? 'combo');
  return true;
}
const TRY = { back: tryBack, air: tryAir, flip: tryFlip, vault: tryVault, roll: tryRoll };

// ---------------------------------------------------------------- 매 프레임 (nightclub_foes.js updateNcFoes — AI가 안 도는 공격·공중 중에도)
export function acroTick(g, e, dt) {
  const A = C();
  // 공격이 끝난 순간(맞힘·헛침 모두) → open초 동안 피하지 않음 (응징 틈)
  const atk = e.state === 'attack';
  if (e.ncWasAtk && !atk) e.acroOpen = A.open;
  e.ncWasAtk = atk;
  if (e.acroOpen > 0) e.acroOpen -= dt;
  if (e.evadeCd > 0) e.evadeCd -= dt;
  if (e.acroCd > 0) e.acroCd -= dt;
  // 잔상 (지나온 자리를 짧게 기록 — actor.js draw)
  if (e.ghostT > 0) {
    e.ghostT -= dt; e.trailT = (e.trailT ?? 0) - dt;
    const q0 = e.trail?.[0], far = !q0 || Math.hypot(e.x - q0.x, e.y - q0.y, e.z - q0.z) >= A.ghost.step;   // 겹쳐 한 덩어리로 보이지 않게 거리로도 띄움
    if (e.trailT <= 0 && far) {
      e.trailT = A.ghost.gap; e.trailTint = A.ghost.tint; e.trailA = A.ghost.alpha; e.trailFade = A.ghost.fade;
      (e.trail ??= []).unshift({ x: e.x, y: e.y, z: e.z, flip: e.flip, roll: e.roll ?? 0, facing: e.facing });
      if (e.trail.length > A.ghost.n) e.trail.pop();
    }
  } else if (e.trail?.length) e.trail.length = 0;
  const m = e.acro;
  if (m) {
    // 맞음·넘어짐·잡힘·죽음 → 기술 끊김 (몸 회전도 바로 풂)
    if (e.dead || e.remove || ['hurt', 'down', 'getup', 'dying', 'ko', 'headless', 'panic'].includes(e.state) || e.grabbedBy || e.latchOn) { endAcro(e); return; }
    m.t += dt;
    if (m.kind === 'dash') {
      const dx = m.tx - e.x, dz = m.tz - e.z, d = Math.hypot(dx, dz);
      if (!m.landed) {
        if (d < .18 || m.t > m.max || !e.grounded) { e.vx = e.vz = 0; m.landed = true; m.pass = false; }
        else { e.vx = dx / d * m.sp; e.vz = dz / d * m.sp; if (Math.random() < .8) g.debris.puff(e.x - e.facing * .3, e.y + .05, e.z, DUST, 1, 1.4, .1, .3, -0.1); }
      }
      return;
    }
    if (!m.landed) {
      const u = clamp(m.t / m.spinT, 0, 1), ang = m.spin * Math.PI * 2 * (1 - (1 - u) * (1 - u));   // 처음엔 빠르게, 끝에서 똑바로 섬
      if (m.roll) e.roll = ang; else e.flip = ang;
      if (m.key && !m.fired && m.t >= m.atkAt) {   // 공중 채찍 시작 (몸은 똑바로 — 예고 자세가 보이게)
        m.fired = true; e.flip = 0; e.roll = 0;
        e.doAttack(m.key); H.log(g, m.kind === 'air' ? 'airCrack' : 'flipLash');
      }
      // 꼭대기 '딱': 잠깐 공중에 멈춘 듯 (중력을 덜 받고 옆으로 덜 흘러감)
      const at = e.state === 'attack' ? e.attack : null;
      if (at?.def.hang && !e.grounded && e.attackPhase() !== 'recovery') { e.vy += GRAVITY * at.def.hang * dt; e.vx *= Math.pow(.25, dt); }
      if (e.grounded && m.t > .06) land(e, m);
    }
    return;
  }
  // 회피 (닌자처럼): 주인공이 공격을 시작하거나 바짝 다가오면 확률로 재주넘기 · 옆 공중제비 · 머리 위로 넘기 (공격 중·응징 틈·맞음·잡힘·감전 중엔 안 함)
  if (!acroOn(e) || !e.entered || !e.grounded || NO_EVADE.includes(e.state) || e.grabbedBy || e.acroOpen > 0 || e.evadeCd > 0 || e.shockT > 0 || e.ncPunishing || e.ncSkid) return;
  const p = g.player, v = V(e);
  if (!p || p.dead || !v.evadeP) return;
  const dx = Math.abs(p.x - e.x), dz = Math.abs(p.z - e.z), toward = sign(e.x - p.x);
  let go = false;
  if (p.attack && p.attack !== e.seenAtk && p.attack.t < p.attack.def.startup + A.evade.react && dx < A.evade.range * e.scale && dz < A.evade.dz && p.facing === toward) {
    e.seenAtk = p.attack; go = Math.random() < v.evadeP;   // 공격 하나당 한 번만
  } else if (dx < v.near * e.scale && dz < A.evade.dz && p.vx * toward > A.evade.approach && Math.random() < dt * v.nearRate) go = true;
  if (!go) return;
  const k = pickW(v.evade, k => TRY[k](e, p, false));
  if (!k) return;
  e.ncHR = null; e.kickLeft = 0;
  TRY[k](e, p, true);
  e.evadeCd = rand(...v.evadeCd) / (v.spd ?? 1);
  H.log(g, 'evade');
}
function land(e, m) {
  const g = e.game;
  e.flip = 0; e.roll = 0; e.vx = 0; e.vz = 0;
  m.landed = true; m.pass = false;
  if (e.state === 'jump') e.setState('idle');
  g.debris.puff(e.x, e.y + .05, e.z, DUST, 5, 1.5, .1, .3, -0.1);
}
function endAcro(e) { e.acro = null; e.flip = 0; e.roll = 0; }

// ---------------------------------------------------------------- AI (nightclub_foes.js ncwhip 첫머리)
// 진행 중인 기술: true = 이번 프레임은 기술만 / 문자열 = 착지했으니 이 공격을 바로 (then) / false = 없음
export function acroBusy(e, dt, t) {
  const m = e.acro;
  if (!m) return false;
  if (!m.landed) { e.wantMove = m.kind === 'dash'; return true; }
  endAcro(e);
  if (m.kind === 'air' && m.chain > 0 && acroOn(e) && tryAir(e, t, true, m.chain - 1)) { H.log(e.game, 'airChain'); return true; }   // 층 주인: 이어서 또 재주넘으며 '딱'
  if (m.then && acroOn(e)) { e.face(t); return m.then; }
  return false;
}

// 공격 차례에 체술로 들어가기 (가능하면 true): 바짝 붙으면 발차기 · 순간 돌진 · 뒤로 재주넘으며 '딱' · 앞으로 재주넘어 내려치기 · 머리 위로 넘기
export function acroOffense(e, dt, t, W, tok) {
  const v = V(e), g = e.game, s = e.scale, dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z);
  if (!e.grounded || !e.entered || e.comboLeft > 0) return false;
  // 발차기: 이어 차는 중
  if (e.kickLeft > 0) {
    if (dx < 1.7 * s && dz < .5) { e.face(t); e.doAttack('ncKick'); e.kickLeft--; e.cool = .05; if (!e.kickLeft) e.ncHR = 'go'; H.log(g, 'kick'); return true; }
    e.kickLeft = 0;
  }
  // 발차기: 바짝 붙으면 (다음 채찍 차례를 기다리지 않고) 한두 번 차고 재주넘어 빠짐 — 재사용 kick.cd초
  const K = v.kick;
  e.kickCd = (e.kickCd ?? 0) - dt;
  if (K && e.kickCd <= 0 && dx < K.near * s && dz < .45) {
    e.kickCd = rand(...K.cd);
    if (Math.random() < K.p) {
      e.face(t); e.doAttack('ncKick'); e.kickLeft = Math.round(rand(...K.n)) - 1; e.cool = .05;
      if (!(e.kickLeft > 0)) e.ncHR = 'go';
      H.log(g, 'kick'); return true;
    }
  }
  if (e.cool > 0 || e.acroCd > 0 || !(tok || dx > 2.2 * s)) return false;
  if (Math.random() > v.tryP) { e.acroCd = .5; return false; }   // 이번 공격은 그냥 채찍으로
  const ok = { dash: () => tryDash(e, t, false, W), air: () => tryAir(e, t, false), flip: () => tryFlip(e, t, false), vault: () => tryVault(e, t, false) };
  const k = pickW(v.w, k => ok[k]());
  if (!k) { e.acroCd = .35; return false; }
  if (k === 'dash') tryDash(e, t, true, W); else if (k === 'air') tryAir(e, t, true, v.chain ?? 0); else TRY[k](e, t, true);
  e.acroCd = rand(...v.cd) / (v.spd ?? 1);
  return true;
}

// 치고 빠지기를 재주넘기로 (nightclub_foes.js hitRun): 맞힌 직후면 깔깔 웃음. 단발은 빠지면서 꼭대기에서 한 번 더 '딱'
export function acroRetreat(e, t) {
  const v = V(e), g = e.game, A = C();
  if (e.ncLanded != null && g.time - e.ncLanded < A.taunt.within && Math.random() < A.taunt.laughP) { H.laugh(e); H.log(g, 'taunt'); }
  if (v.airRetreatP && Math.random() < v.airRetreatP && tryAir(e, t, true, v.chain ?? 0)) return true;
  return tryBack(e, t, true) || (Math.random() < .5 && tryRoll(e, t, true));
}
// 옆걸음 대신 옆 공중제비 (확률 rollP)
export function acroStrafe(e, t, tz) {
  const v = V(e);
  return Math.random() < (v.rollP ?? 0) && tryRoll(e, t, true, tz);
}

// ---------------------------------------------------------------- 자세 (actor.js pose — 기술 중, 공격이 아닐 때)
export function acroPose(e, T, t) {
  const m = e.acro;
  if (!m || m.landed) return false;
  if (m.kind === 'dash') {   // 순간 돌진: 몸을 낮게 앞으로 숙이고 채찍 손은 뒤로
    T.torso = -.55; T.head = .3; T.armF = -.7; T.handF = .3; T.grip = -.4; T.armB = .9; T.handB = .8;
    T.legF = 1.15; T.shinF = -.5; T.legB = -.85; T.shinB = -1.1; e.poseRate = 40; return true;
  }
  if (m.roll) {   // 옆 공중제비: 두 팔을 위로 벌리고 다리를 크게 벌림
    T.armF = 2.9; T.handF = .1; T.armB = 2.7; T.handB = .1; T.legF = .75; T.shinF = -.1; T.legB = -.75; T.shinB = -.1; T.torso = 0; e.poseRate = 30; return true;
  }
  const u = clamp(m.t / m.spinT, 0, 1);
  if (u < .92) {   // 재주넘기: 무릎을 가슴까지 당겨 웅크림, 채찍 손은 몸 옆에
    T.legF = 1.95; T.shinF = -2.35; T.legB = 1.75; T.shinB = -2.3; T.torso = .5; T.head = .35;
    T.armF = 1.1; T.handF = 1.0; T.grip = -.8; T.armB = .9; T.handB = 1.3; e.poseRate = 34; return true;
  }
  // 펴고 내려옴 (착지 준비)
  T.legF = .7; T.shinF = -.7; T.legB = -.3; T.shinB = -.8; T.torso = -.1; T.armF = 1.4; T.handF = .3; T.armB = 1.6; T.handB = .3; e.poseRate = 24;
  return true;
}
