// [foeshow] 육포 공장 적 '작전 연기' (2026-12-09, 기획 docs/plans/factory_foes_showcase.md)
//  사용자 "게임의 실제 난이도는 유지하면서 일종의 시각적인 즐거움을 주는 요소로, 적들이 전략적으로 행동하는 척 하는게 좋을거 같다"
//  → "B랑 A부터 무기방에서 시험해보자"
//  A 등장 연출: 웨이브 테마마다 '작전 개시' 장면 (걸어 들어오는 동안 + 무리 전체가 잠깐 멈춰 한 장면) — 맞거나 주인공이 다가오면 바로 싸움
//  B 기다리는 몸짓: 공격 차례가 없어 맴도는 적이 역할 몸짓 (AI·움직임은 그대로, 자세만 덧씌움 → 난이도 그대로)
//  C 협공 신호: 협공 직전 턱짓·팔 휘두르기·'기다려' 손짓 (원래 준비 시간 안, 자세만)
//  D 동료 죽음 반응: 가까운 동료가 죽으면 차례 없는 적이 움찔 → '앞으로' 손짓, 돼지는 시체 쪽으로 침 (2026-12-09 사용자 "둘다 그냥 넣어")
//  판정·피해 없음. 본 게임 챕터 3 + 무기방 (showOn — FOE_SHOW.main), 무기방 Shift+V로 켜고 끔
import { FOE_SHOW as S, FACTORY_FOES as F, LANE } from './config.js';
import { clamp, rand } from './math.js';
import { leashClaim, pigAttackers, latchers } from './factory_foes.js';

const log = (g, k) => { g.foeLog ??= {}; g.foeLog[k] = (g.foeLog[k] || 0) + 1; };
export const showOn = g => g.run?.lab ? g.foeShow !== false : !!(S.main && g.run?.factory && g.foeShow !== false);   // 본 게임: 챕터 3 육포 공장 (무기방 Shift+V로 끄면 본 게임도 끔 — 비교용)
const blend = (P, k, v, f) => { if (P[k]?.alive) P[k].rz += (v - P[k].rz) * f; };
const FOES = ['humanpig', 'cannibal', 'skinner', 'handler'];

// ================================================================ A 등장 연출
// 웨이브(무리) 하나 = grp: { theme, at(멈춘 시각), off(그만둠), members }
export function newShowGroup(g, theme) { return showOn(g) && theme ? { theme, at: null, off: false, members: [] } : null; }
export function startEntry(g, e, grp, lead = false) {
  if (!grp || !e || !FOES.includes(e.type)) return;
  e.show = { grp, t: 0, lead, role: e.type }; e.showHp0 = e.hp;
  grp.members.push(e);
  e.show.dz = SPREAD[(grp.members.length - 1) % SPREAD.length] * S.entry.spread;   // 무리가 한 덩어리로 뭉치지 않게 깊이를 나눠 섬
  if (grp.theme === 'stew' && e.type !== 'handler' && e.type !== 'humanpig') e.slot = grp.members.length % 2 ? 1 : -1;
  if (e.type === 'cannibal' && grp.theme === 'butcher' && !lead) { e.slot = e.z >= (g.player?.z ?? e.z) ? 1 : -1; e.show.dz = e.slot * S.entry.flank; }   // 도살 반: 우두머리는 가운데, 나머지는 서 있던 쪽 옆으로 (서로 가로지르지 않게)
  else if (e.type === 'cannibal' && grp.theme === 'butcher') e.show.dz = 0;
  log(g, 'showEntry');
}
const SPREAD = [0, 1, -1, .5, -.5, 1.5, -1.5, .25, -.25];
function stopGroup(grp, why) {
  if (grp.off) return; grp.off = true;
  for (const m of grp.members) {
    if (m.show) m.show = null;
    if (m.type === 'humanpig' && !m.mad && !m.dead) { m.mad = true; m.madDelay = rand(0, .3); }   // 떼거리: 그만두면 바로 알아챔
  }
  const g = grp.members[0]?.game; if (g) log(g, why);
}
// AI 앞에서 부름. true = 이번 프레임은 연기만 (원래 AI 건너뜀)
function entryTick(e, dt, t) {
  const sh = e.show, grp = sh.grp, g = e.game, E = S.entry;
  if (grp.off) { e.show = null; return false; }
  if (!showOn(g)) { stopGroup(grp, 'showOff'); return false; }
  // 맞음·공격 중·주인공이 가까이 → 무리 전체가 바로 싸움
  if (grp.members.some(m => m.dead || m.hp < m.showHp0) || e.attack || e.latchOn || !['idle', 'walk'].includes(e.state)) { stopGroup(grp, 'showBroken'); return false; }   // 무리 누가 맞으면 (맞은 놈은 경직 중이라 다른 놈이 알아챔)
  if (Math.hypot(t.x - e.x, (t.z - e.z) * 1.3) < E.near) { stopGroup(grp, 'showNear'); return false; }
  sh.t += dt;
  const side = e.x < t.x ? -1 : 1;
  e.face(t);
  if (grp.at == null && (e.onScreen(E.inset) || sh.t > E.maxWalk)) { grp.at = g.time; log(g, 'showPause'); onPause(grp, g); }
  const pause = E.pause[grp.theme] ?? 1;
  if (grp.at != null && g.time - grp.at > pause) { stopGroup(grp, 'showDone'); return false; }
  sh.paused = grp.at != null;
  // 움직임: 멈추기 전엔 화면 안으로 걸어 들어옴, 멈춘 동안은 제자리(도살 반·잡탕은 갈라섬)
  if (e.type === 'humanpig' && e.leash) return false;   // 사슬에 묶인 돼지는 원래 규칙(조련사를 따라감)
  if (e.type === 'handler') leashClaim(e, dt);           // 돼지 사냥: 들어오면서 바로 묶음
  const sp = e.def.speed * E.walkMul;
  if (!sh.paused) e.moveToward(e.inScreen(t.x + side * 3.5, 1.2), e.inLane(t.z + sh.dz), e.type === 'humanpig' ? sp * .45 : sp);
  else if ((grp.theme === 'butcher' && e.type === 'cannibal' && !sh.lead) || (grp.theme === 'stew' && e.type !== 'handler' && e.type !== 'humanpig'))
    e.moveToward(e.inScreen(t.x + side * 3.4, 1.2), e.inLane(t.z + (sh.dz || (e.slot || 1) * E.flank)), sp);   // 갈라서서 포위하는 척
  else { e.vx *= .6; e.vz *= .6; }
  return true;
}
function onPause(grp, g) {   // 멈추는 순간 한 번: 소리·몸짓 신호
  const th = grp.theme;
  for (const m of grp.members) {
    if (m.dead) continue;
    if (th === 'horde' && m.type === 'humanpig') { m.spasm = F.pig.spasm.spike; }   // 일제히 고개를 홱
    if (th === 'butcher' && m.type === 'cannibal') { const tip = tipOf(m); g.debris.sparks(tip[0], tip[1], tip[2], 0xfff3a0, 6, 3); }
  }
  const lead = grp.members.find(m => !m.dead && (th === 'horde' ? m.type === 'humanpig' : th === 'hunt' || th === 'stew' ? m.type === 'handler' : m.type !== 'humanpig'));
  if (lead?.type === 'humanpig' || lead?.type === 'handler') g.scream?.(lead.type === 'humanpig' ? 'squeal' : 'roar', lead);
  if (th === 'butcher') g.sfx?.('clang');   // 칼 부딪는 소리 (있던 소리)
}
function tipOf(e) { try { if (e.parts.handF.alive && e.weapon) return e.weaponTip(1); } catch { /* 모델 없음 */ } return [e.x + e.facing * .5 * e.scale, e.y + 1.4 * e.scale, e.z]; }

// ================================================================ B 기다리는 몸짓
const GEST = {
  cannibal: ['sharpen', 'tap', 'swap'],
  skinner: ['whirl', 'lick'],
  handler: ['lash', 'kick', 'point'],
  humanpig: ['snarl', 'shove'],
};
function waiting(e, t) {
  if (e.attack || e.state === 'attack' || e.latchOn || e.stamp || e.leash || e.eating || e.scatterT > 0) return false;
  const g = e.game, dx = Math.abs(t.x - e.x);
  switch (e.type) {
    case 'cannibal': return (!e.tokenTarget || e.cool > .4) && !(e.comboRush > 0) && dx > 1.6;   // 차례가 없거나, 큰 공격 뒤 숨 고르는 중
    case 'skinner': return e.cool > .3 && dx > 2.4;
    case 'handler': return e.cool > .3 && dx > 2 && !g.enemies.some(o => o.leash === e);
    case 'humanpig': return e.mad && !(e.madDelay > 0) && (pigAttackers(g, t, e) >= F.pig.tokens || e.cool > .4) && dx > 1.4;
  }
  return false;
}
function gestTick(e, dt, t) {
  const g = e.game, G = S.gest;
  if (!showOn(g) || e.dead || e.show) { e.gest = null; return; }
  const ok = waiting(e, t);
  if (e.gest) {
    e.gest.t += dt;
    if (!ok || e.gest.t > e.gest.T) { e.gest = null; e.gestCd = rand(...G.cd); }
    else gestFx(e, dt, t);
    return;
  }
  e.gestCd = (e.gestCd ?? rand(...G.cd)) - dt;
  if (!ok || e.gestCd > 0) return;
  const list = GEST[e.type];
  let k = list[Math.floor(Math.random() * list.length)];
  if (k === 'kick' && !kickPig(e)) k = 'point';
  if (k === 'shove' && !shoveMate(e)) k = 'snarl';
  e.gest = { k, t: 0, T: rand(...G.time), done: false };
  if (k === 'swap') e.slot = -(e.slot || 1);   // 동료와 자리를 바꿔 반대쪽으로 돌아감 (기다리는 자리만 바뀜)
  log(g, 'gest'); log(g, 'gest_' + k);
}
const kickPig = h => h.game.enemies.find(o => o.type === 'humanpig' && !o.dead && o.alive && !o.latchOn && Math.hypot(o.x - h.x, o.z - h.z) < 1.8);
const shoveMate = e => e.game.enemies.find(o => o !== e && o.type === 'humanpig' && !o.dead && o.alive && o.grounded && !o.latchOn && Math.hypot(o.x - e.x, o.z - e.z) < 1.2);
function gestFx(e, dt, t) {   // 몸짓에 딸린 효과 (한 번 또는 박자마다) — 판정 없음
  const g = e.game, G = e.gest, u = G.t / G.T;
  switch (G.k) {
    case 'sharpen': if (Math.random() < dt * 9) { const p = tipOf(e); g.debris.sparks(p[0], p[1], p[2], 0xfff3a0, 2, 2); } break;
    case 'lash': if (!G.done && u > .45) { G.done = true; g.debris.puff(e.x + e.facing * 1.6 * e.scale, (e.floor ?? e.y) + .05, e.z, [0xbdb6a6, 0x9c958a], 6, 1.2, .1, .3, -0.2); g.sfx?.('clang'); } break;
    case 'kick': if (!G.done && u > .35) {
      G.done = true; const o = kickPig(e);
      if (o) { o.spasm = F.pig.spasm.spike; if (o.grounded) { o.vy = 3.2; o.grounded = false; o.vx += Math.sign(o.x - e.x || 1) * 1.5; } g.scream?.('squeal', o); log(g, 'gestKickPig'); }
    } break;
    case 'point': if (!G.done && u > .3) { G.done = true; for (const o of g.enemies) if (o.type === 'humanpig' && !o.dead && Math.hypot(o.x - e.x, o.z - e.z) < 5) o.spasm = Math.max(o.spasm ?? 0, .8); } break;
    case 'shove': if (!G.done && u > .3) {
      G.done = true; const o = shoveMate(e);
      if (o) { o.vz += Math.sign(o.z - e.z || 1) * 2.2; o.vx += Math.sign(o.x - e.x || 1) * .8; o.spasm = Math.max(o.spasm ?? 0, .9); g.scream?.('squeal', e); }
    } break;
    case 'snarl': if (Math.random() < dt * 6) g.debris.spawn(e.x + e.facing * .55 * e.scale, e.y + .55 * e.scale, e.z + .1, e.facing * rand(.1, .5), -rand(.2, .8), rand(-.2, .2), .92, .9, .8, rand(.03, .05), rand(.4, .7), 1); break;   // 침
  }
}


// ================================================================ C 협공 신호 (원래 공격 준비 시간 안에서 자세만)
const startup = e => e.attack && !e.attack.activated && e.attack.t < (e.attack.def.startup ?? 0);
function sigTick(e, dt) {
  const g = e.game, C = S.sig;
  if (e.sig) { e.sig.t += dt; if (e.sig.t > e.sig.T || e.dead || (e.attack && e.sig.k !== 'chin' && e.sig.k !== 'wave')) e.sig = null; }
  // 해체꾼: 갈고리 던지기 준비 → 도살꾼 쪽으로 턱짓, 그 도살꾼은 칼을 치켜듦
  if (e.type === 'skinner' && e.attack?.key === 'eHook' && e.sigAtk !== e.attack) {
    e.sigAtk = e.attack;
    const c = nearFoe(e, 'cannibal', C.radius);
    e.sig = { k: 'chin', t: 0, T: e.attack.def.startup ?? .5, to: c ? Math.sign(c.x - e.x) : 0 };
    if (c && !c.attack) c.sig = { k: 'ready', t: 0, T: C.ready };
    log(g, 'sigChin');
  }
  // 조련사: 호루라기 준비 → 돼지 쪽으로 팔을 휘두름
  if (e.type === 'handler' && e.attack?.key === 'eRoar' && e.sigAtk !== e.attack) {
    e.sigAtk = e.attack; e.sig = { k: 'wave', t: 0, T: e.attack.def.startup ?? .7 }; log(g, 'sigWave');
  }
  // 도살꾼: 돼지가 주인공에게 매달려 있으면 (공격 차례를 기다리는 동안) '기다려' 손짓
  if (e.type === 'cannibal' && !e.attack && !e.sig && e.weapon && g.player && latchers(g.player).length && Math.abs(g.player.x - e.x) < C.hold) {
    e.sig = { k: 'hold', t: 0, T: .5 }; if (!e.sigHoldLog) { e.sigHoldLog = true; log(g, 'sigHold'); }
  }
}
function nearFoe(e, type, r) {
  let best = null, bd = r;
  for (const o of e.game.enemies) { if (o === e || o.type !== type || o.dead || !o.alive) continue; const d = Math.hypot(o.x - e.x, o.z - e.z); if (d < bd) { bd = d; best = o; } }
  return best;
}

// ================================================================ D 동료가 죽었을 때 반응
function onMateDown(g, v) {
  if (!showOn(g) || v.team !== 'enemy') return;
  const R = S.react; let lead = null, ld = 1e9;
  const list = [];
  for (const e of g.enemies) {
    if (e === v || e.dead || !e.alive || !FOES.includes(e.type) || e.attack || e.show || e.latchOn || e.stamp || !['idle', 'walk'].includes(e.state)) continue;
    if (Math.hypot(e.x - v.x, e.z - v.z) > R.radius || (e.reactCd ?? 0) > g.time) continue;
    e.react = { t: 0, T: rand(...R.time), pig: e.type === 'humanpig', dir: Math.sign(e.x - v.x) || 1, to: Math.sign(v.x - e.x) || 1, step: e.type !== 'humanpig' };
    e.reactCd = g.time + R.cd; e.gest = null; list.push(e);
    const pd = g.player ? Math.abs(g.player.x - e.x) : 0;
    if (!e.react.pig && pd < ld) { ld = pd; lead = e; }
  }
  if (lead && list.filter(e => !e.react.pig).length > 1) lead.react.lead = true;   // 둘 이상이면 한 놈이 '앞으로' 손짓
  if (list.length) log(g, 'react');
}
function reactTick(e, dt) {
  const r = e.react; if (!r) return;
  r.t += dt;
  if (r.t > r.T || e.dead || e.attack || e.latchOn) { e.react = null; return; }
  if (r.step && r.t < .18) {   // 반 걸음 움찔 (낭떠러지·턱으로는 안 감)
    const nx = e.x + r.dir * S.react.step * dt, fy = e.game.floorAt(nx, e.z);
    if (fy > -90 && Math.abs(fy - (e.floor ?? e.y)) < .3 && e.onScreen(.3)) e.x = nx;
  }
  if (r.pig && Math.random() < dt * 8) e.game.debris.spawn(e.x + e.facing * .55 * e.scale, e.y + .5 * e.scale, e.z + .1, r.to * rand(.1, .4), -rand(.2, .8), rand(-.2, .2), .92, .9, .8, rand(.03, .05), rand(.4, .7), 1);   // 침
}

// ================================================================ 자세 (actor.pose 뒤에 덧씌움)
function showPose(e, dt) {
  const P = e.parts, g = e.game, t = g.time, sh = e.show, G = e.gest;
  const f = Math.min(1, dt * S.gest.fade);
  if (e.react) {   // D: 움찔(뒤로 젖힘·팔로 가림) → 앞장서는 놈은 '앞으로' 손짓 / 돼지는 시체 쪽으로 고개 숙임
    const r = e.react, u = r.t / r.T, w = Math.min(1, dt * 30);
    if (r.pig) { blend(P, 'head', .6 + Math.sin(t * 20) * .08, w); blend(P, 'torso', .15, w); }
    else if (u < .45) { blend(P, 'torso', .35, w); blend(P, 'head', -.25, w); blend(P, 'armF', 1.2, w); blend(P, 'handF', 1.6, w); blend(P, 'armB', 1.0, w); }
    else if (r.lead) { blend(P, 'armF', 1.3 + Math.sin(t * 12) * .45, w); blend(P, 'handF', .2, w); blend(P, 'torso', -.2, w); blend(P, 'head', .05, w); }
    else { blend(P, 'head', .2 + Math.sin(t * 10) * .2, f); }
    return;
  }
  if (e.sig) {   // C: 협공 신호
    const k = e.sig.k, w = Math.min(1, dt * 30);
    if (k === 'chin') { blend(P, 'head', (e.sig.to && e.sig.to !== e.facing ? -.15 : .35) * Math.sin(Math.min(1, e.sig.t / .25) * Math.PI), w); }   // 턱짓 (고개를 까딱)
    else if (k === 'ready') { blend(P, 'armF', 2.4, f); blend(P, 'handF', .9, f); blend(P, 'torso', .1, f); }   // 칼을 치켜들고 대기
    else if (k === 'wave') { blend(P, 'armB', 1.6 + Math.sin(t * 14) * .7, w); blend(P, 'handB', .3, w); }       // 돼지 쪽으로 팔 휘두름 (앞팔은 호루라기)
    else if (k === 'hold') { blend(P, 'armF', 2.3, f); blend(P, 'handF', .9, f); blend(P, 'armB', 1.5, f); blend(P, 'handB', -.2, f); blend(P, 'torso', .08, f); }   // 칼 치켜들고 다른 손바닥 내밀어 '기다려'
    if (!sh && !G) return;
  }
  if (!sh && !G) return;
  if (sh) {
    const th = sh.grp.theme, paused = sh.paused, beat = Math.sin(t * 9 + e.x);
    switch (e.type) {
      case 'handler':
        if (th === 'hunt') {   // 사슬을 움켜쥐고 → 멈추면 호루라기를 입에 묾
          if (paused) { blend(P, 'armF', 2.0, f); blend(P, 'handF', 2.5, f); blend(P, 'head', -.25, f); blend(P, 'torso', .12, f); }
          else { blend(P, 'armF', .9, f); blend(P, 'handF', 1.2, f); blend(P, 'torso', -.15, f); }
        } else if (th === 'stew') {   // 팔을 휘둘러 지휘
          blend(P, 'armF', paused ? 1.6 + Math.sin(t * 6) * .5 : 1.1, f); blend(P, 'handF', .4, f); blend(P, 'torso', -.1, f); blend(P, 'head', -.15, f);
        }
        break;
      case 'cannibal':
        if (th === 'butcher') {
          if (paused && sh.lead) { blend(P, 'armF', 1.55, f); blend(P, 'handF', .1, f); blend(P, 'torso', -.2, f); blend(P, 'head', .1, f); }   // 칼끝으로 주인공을 가리킴
          else if (paused) { blend(P, 'armF', 2.3, f); blend(P, 'handF', .8, f); }   // 칼을 치켜들고 갈라섬
          else { blend(P, 'armF', 1.4 + beat * .7, f); blend(P, 'armB', 1.4 - beat * .7, f); blend(P, 'handF', 1, f); blend(P, 'handB', 1, f); }   // 칼을 부딪치며 걸어옴
        } else if (th === 'stew' && paused) blend(P, 'head', .25 + Math.sin(t * 10) * .25, f);   // 끄덕끄덕
        break;
      case 'skinner':
        if (th === 'ambush' || th === 'stew') {
          if (paused && th === 'stew') blend(P, 'head', .25 + Math.sin(t * 10) * .25, f);
          else if (sh.lick) { blend(P, 'armB', 2.0, f); blend(P, 'handB', 2.3, f); blend(P, 'head', -.3, f); }   // 식칼을 핥음
          else { blend(P, 'armF', 2.7, f); blend(P, 'handF', .4, f); blend(P, 'torso', .08, f); }   // 갈고리를 머리 위로 돌림
        }
        break;
      case 'humanpig':
        if (th === 'horde') {
          if (paused) { blend(P, 'head', -.45 + Math.sin(t * 30) * .05, Math.min(1, dt * 30)); }   // 홱 고개를 듦
          else blend(P, 'head', .55 + Math.sin(t * 7 + e.x) * .12, f);   // 바닥 냄새
        }
        break;
    }
    return;
  }
  const u = G.t / G.T, w = Math.min(1, G.t * 4, (G.T - G.t) * 4) * f;   // 시작·끝은 부드럽게
  switch (G.k) {
    case 'sharpen': { const s = Math.sin(t * 16); blend(P, 'armF', .9, w); blend(P, 'handF', 1.2, w); blend(P, 'armB', .95 + s * .25, w); blend(P, 'handB', 1.5 + s * .4, w); blend(P, 'head', .25, w); break; }   // 칼을 문질러 갊
    case 'tap': { const s = Math.max(0, Math.sin(t * 9)); blend(P, 'armF', 1.0 + s * .5, w); blend(P, 'handF', 1.4, w); blend(P, 'armB', .8, w); blend(P, 'handB', 1.8, w); break; }   // 칼등으로 손바닥 탁탁
    case 'swap': blend(P, 'head', -.1, w); blend(P, 'armF', 1.8, w); blend(P, 'handF', .5, w); break;   // 칼로 반대쪽을 가리키며 돌아감
    case 'whirl': blend(P, 'armF', 2.7, w); blend(P, 'handF', .4, w); break;
    case 'lick': blend(P, 'armB', 2.0, w); blend(P, 'handB', 2.3, w); blend(P, 'head', -.3, w); break;
    case 'lash': { const k = u < .45 ? 2.5 : -.1; blend(P, 'armF', k, u < .45 ? w : Math.min(1, dt * 30)); blend(P, 'torso', u < .45 ? .2 : -.3, w); break; }   // 사슬을 치켜들었다 바닥을 철썩
    case 'kick': blend(P, 'legF', u > .3 && u < .55 ? 1.3 : .2, Math.min(1, dt * 25)); blend(P, 'shinF', u > .3 && u < .55 ? 0 : -.5, Math.min(1, dt * 25)); blend(P, 'armB', .7, w); break;
    case 'point': blend(P, 'armF', 1.55, w); blend(P, 'handF', .1, w); blend(P, 'head', .1, w); blend(P, 'torso', -.15, w); break;
    case 'snarl': blend(P, 'head', -.2 + Math.sin(t * 34) * .12, w); break;   // 으르렁 (고개를 부들부들)
    case 'shove': blend(P, 'head', .3, w); blend(P, 'torso', .2, w); break;
  }
}

// ================================================================ 그림 (해체꾼 갈고리 돌리기)
const LINK = [[.6, .64, .67], [.36, .39, .42]], HOOK = [.55, .57, .6];
export function fillShow(g, buf, n, cap) {
  if (!showOn(g)) return n;
  const W = S.whirl;
  const put = (x, y, z, size, c) => { if (n >= cap) return; const o = n * 7; buf[o] = x; buf[o + 1] = y; buf[o + 2] = z; buf[o + 3] = size; buf[o + 4] = c[0]; buf[o + 5] = c[1]; buf[o + 6] = c[2]; n++; };
  for (const e of g.enemies) {
    if (e.type !== 'skinner' || e.dead || !e.parts.handF.alive) continue;
    const ent = e.show && (e.show.grp.theme === 'ambush' || e.show.grp.theme === 'stew') && !e.show.lick && !(e.show.paused && e.show.grp.theme === 'stew');
    if (!ent && e.gest?.k !== 'whirl') continue;
    const hx = e.x + e.facing * .15 * e.scale, hy = e.y + (2.05 + W.h * .5) * e.scale, hz = e.z, a = g.time * W.speed + e.x;
    for (let i = 1; i <= W.links; i++) { const r = W.r * i / W.links, aa = a - (W.links - i) * .06; put(hx + Math.cos(aa) * r, hy + .12, hz + Math.sin(aa) * r * .6, W.link, LINK[i % 2]); }
    put(hx + Math.cos(a) * (W.r + .1), hy + .1, hz + Math.sin(a) * (W.r + .1) * .6, W.hook, HOOK);
    put(hx + Math.cos(a - .25) * (W.r + .05), hy + .1, hz + Math.sin(a - .25) * (W.r + .05) * .6, W.hook * .7, HOOK);   // 갈고리 끝 휨
  }
  return n;
}

// ================================================================ 붙이기 (game.js 끝)
export function installShow(Enemy, Game) {
  const E = Enemy.prototype;
  for (const k of FOES) {
    const ai = E[k];
    E[k] = function (dt, t) {
      if (this.show && entryTick(this, dt, t)) return;
      ai.call(this, dt, t);
      if (showOn(this.game)) { sigTick(this, dt); reactTick(this, dt); } else { this.sig = null; this.react = null; }
      if (!this.react) gestTick(this, dt, t);
    };
  }
  const po = E.pose;
  E.pose = function (dt) { po.call(this, dt); if (this.show || this.gest || this.sig || this.react) showPose(this, dt); };
  if (Game) { const kill = Game.prototype.kill; Game.prototype.kill = function (v, h) { const r = kill.call(this, v, h); onMateDown(this, v); return r; }; }   // D
}
// 무기방: 테마 묶음을 실제 웨이브처럼 화면 끝에서 등장시킴 (labSpawnFoes가 부름)
export function labEntry(g, list, theme) {
  const grp = newShowGroup(g, theme); if (!grp) return null;
  const p = g.player, side = theme === 'hunt' ? 1 : null, out = [];   // 화면 끝 바로 밖 (카메라가 따라오는 중일 수 있어 주인공 기준)
  list.forEach((type, k) => {
    const sd = side ?? (theme === 'horde' || theme === 'butcher' ? 1 : k % 2 ? -1 : 1);
    const e = g.spawnEnemy(type, sd);
    e.x = p.x + sd * (g.viewHalf + 1.2 + Math.floor(k / (side || theme === 'horde' || theme === 'butcher' ? 1 : 2)) * 1.0); e.z = clamp(p.z + SPREAD[k % SPREAD.length] * S.entry.spread, LANE.zMin + .3, LANE.zMax - .3);
    const fy = g.floorAt(e.x, e.z); if (fy > -90) { e.y = fy; e.groundY = fy; }
    e.facing = -sd;
    if (theme === 'hunt') e.hunt = true;
    startEntry(g, e, grp, k === 0);
    out.push(e);
  });
  // 갈고리 매복: 둘째 해체꾼은 식칼을 핥으며 들어옴
  const sk = grp.members.filter(m => m.type === 'skinner'); if (sk[1]) sk[1].show.lick = true;
  return out;
}
