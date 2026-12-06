// [beast] 고철 짐승 — 챕터 6 대공동의 중립 중장갑 병기 (2026-12-05 사용자: "고철 짐승도 만들어줘")
//  기획(DESIGN.md 챕터 6): 두 다리 중장갑, 작은 보스급, 유도 미사일·쌍기관총 난사, **주인공 편과 적을 가리지 않는 중립 적대** — 난전, 등 연료통 약점
//  · 노리는 상대: 주인공·펄리수·다른 적 가리지 않고 가까운 것 (몇 초마다 바꿈, 수치 BEAST.target)
//  · 쌍기관총 난사(총열이 돌며 붉은 점선 예고 → 깊이 방향으로 휩쓸며 연사) · 유도 미사일 넷(미사일 상자가 열림 → 솟았다가 꺾어 날아옴, 노린 자리에 붉은 고리 — 대쉬·점프로 비킴)
//  · 발 구르기 충격파(붙으면, 점프로 피함) · 범퍼 돌진(길 위 모두 들이받음, 벽에 박히면 멍함)
//  · 슈퍼아머: 움찔·넘어짐 없음 (hitGuard). 등 연료통: 뒤에서 때린 만큼 쌓여 넘치면 폭발 → 주변 모두 휘말림 + 짐승 큰 피해·멍함, 주인공 몫이면 '폭발 +3'
//  · 짐승에게 맞은 적은 화가 나서 한동안 짐승을 노리고, 적의 공격도 짐승에게 들어감 (combat.js tryHits · game.pickTarget 예외)
//  · 팔(기관총)·머리(미사일 상자)·다리가 잘리면 그 무기·걸음이 사라짐 — 로봇이라 피 대신 기름·나사 (robotpark_foes.js 로봇 고어 그대로)
//  · 쓰러지면 큰 폭발. 팀은 'enemy' 그대로라 구역 완료·펄리수 목표·골드는 평소처럼
//  붙이는 법: game.js 맨 아래 installBeast(Game, Enemy) · 수치 config.js BEAST · ATTACKS.bs* · ENEMIES.scrap_beast, 모델 chars_beast.js, 무기방 Insert
import { BEAST as B, LANE, LIGHT, ONSCREEN } from './config.js';
import { clamp, rand, sign, mat4 } from './math.js';
import { applyHit } from './combat.js';
import { BS_POINTS } from './chars_beast.js';

const M = mat4.create(), PM = mat4.create(), V3 = [0, 0, 0];
const live = e => e && !e.dead && !e.remove && e.alive;
const isBeast = e => !!e?.def?.beast;
const raged = e => e.hp < e.maxHp * B.rage.at;
const log = (g, k) => { const L = (g.bsLog ??= {}); L[k] = (L[k] || 0) + 1; };   // 테스트·확인용 횟수 (tools/tests/scrap_beast.js)

function pt(e, key, out = V3) {   // 부위 안 지점(BS_POINTS)의 월드 위치 — 부위가 떨어졌으면 몸통 근처
  const P = BS_POINTS[key];
  if (!P || !e.parts[P[0]]?.alive) { out[0] = e.x + e.facing * .5 * e.scale; out[1] = e.y + 1.8 * e.scale; out[2] = e.z + .1; return out; }
  const root = e.rootMatrix(M); e.partMatrix(P[0], root, PM);
  mat4.point(out, PM, P[1][0], P[1][1], P[1][2]);
  return out;
}
function S(g) {
  if (!g.bs || g.bs.stage !== g.stage) g.bs = { stage: g.stage, bullets: [], missiles: [] };
  return g.bs;
}
// 짐승이 맞힐 수 있는 몸: 자기 말고 살아 있는 모든 것 (관객 포함)
const victims = (g, e) => g.actors.filter(a => a !== e && live(a) && !a.hidden && !a.seated);
// 짐승에게 맞은 적은 화가 남
function grudge(g, e, v) { if (v.team === 'enemy' && !isBeast(v)) { v.bsGrudge = e; v.bsGrudgeT = g.time + B.grudge; } }
function hitAll(g, e, v, h) { const ok = applyHit(g, v, { attacker: e, ...h }); if (ok) { grudge(g, e, v); if (v.team !== 'hero') log(g, 'ff'); } return ok; }

// ================================================================ 노릴 상대 고르기
function pickTarget(e) {
  const g = e.game, T = B.target;
  // [무자비] 가까이 쓰러진 몸이 있으면 먼저 짓밟으러 감 (주인공·펄리수·적 가리지 않음)
  const down = victims(g, e).find(a => a.team !== 'neutral' && a.state === 'down' && Math.abs(a.x - e.x) < B.stomp.reach && Math.abs(a.z - e.z) < 1.6);
  if (down) { e.bsTarget = down; e.bsTargetT = g.time + .8; return down; }
  const decoyUp = g.enemies.some(a => a.bsDecoy && live(a) && Math.abs(a.x - e.x) < B.target.range);   // [beastdecoy] 미끼 적이 있으면 주인공 편을 붙잡고 있지 않고 바로 바꿈
  if (live(e.bsTarget) && g.time < e.bsTargetT && !(decoyUp && e.bsTarget.team === 'hero')) return e.bsTarget;
  let best = null, bd = 1e9;
  for (const a of victims(g, e)) {
    if (a.team === 'neutral' || a.state === 'dying') continue;
    const d = Math.abs(a.x - e.x) + Math.abs(a.z - e.z) * 1.5;
    if (d > T.range) continue;
    const s = (d * (a.team === 'hero' ? T.heroBias : 1) + rand(0, 1.5)) * (a.bsDecoy ? B.decoy.bias : 1);   // [beastdecoy] 미끼 적을 먼저
    if (s < bd) { bd = s; best = a; }
  }
  e.bsTarget = best ?? g.player; e.bsTargetT = g.time + rand(...T.stick);
  return e.bsTarget;
}

// [beastdrop] 짐승이 서도 되는 화면 가운데 폭의 절반 (화면 끝에서 B.center.edge 안쪽)
function edgeHalf(e) {
  const g = e.game, vh = g.halfAt ? g.halfAt(e.z, e.y + .9 * e.scale) : g.viewHalf;
  return Math.max(1.5, vh - B.center.edge);
}

// ================================================================ [beastdrop] 등장: 화면 가운데 천장을 부수고 뛰어내림
//  warn(천장 부스러기·먼지·바닥 붉은 고리 — 몸은 숨김) → fall(콘크리트 덩어리와 함께 떨어짐) → land(충격파: 주변 모두 넘어뜨림·먼지 고리) → 일어남 → 평소 AI
const ROCK = [[.42, .4, .37], [.33, .31, .29], [.52, .49, .44]];
function entryStart(e) {
  const g = e.game, En = B.entry;
  const cx = g.camX, z = e.inLane((LANE.zMin + LANE.zMax) / 2 + .3), fy0 = g.floorAt(cx, z), fy = fy0 > -90 ? fy0 : 0;
  Object.assign(e, { x: cx, z, groundY: fy, y: fy + En.h, vx: 0, vy: 0, vz: 0, hidden: true, invuln: 99, entered: true, grounded: false, _cvDrop: false, _cvZoneDrop: false });
  e.bsEntry = { ph: 'warn', t: 0, fy }; S(g);   // S(g): 예고 고리를 그릴 상자 (fillBeast)
  g.shake?.(.15); g.sfx?.('crush'); log(g, 'entry');
}
function rockRain(g, x, y, z, n, spread = 1.4, vy = -2) {
  for (let i = 0; i < n; i++) { const c = ROCK[(Math.random() * 3) | 0]; g.debris.spawn(x + rand(-spread, spread), y + rand(-.3, .6), z + rand(-.6, .6), rand(-1, 1), vy + rand(-2, 0), rand(-.5, .5), c[0], c[1], c[2], rand(.08, .22), 1.6, 1); }
}
// 매 프레임 (Enemy.update 앞) — 등장 중이면 true (평소 갱신 건너뜀)
function entryTick(e, dt) {
  const g = e.game, En = B.entry, S0 = e.bsEntry; S0.t += dt;
  const top = S0.fy + En.h;
  if (S0.ph === 'warn') {
    e.y = top; e.vx = e.vy = e.vz = 0;
    if (Math.random() < dt * 30) rockRain(g, e.x, top - .5, e.z, 1, 1.6, -1);   // 천장에서 부스러기
    if (Math.random() < dt * 8) g.debris.puff(e.x + rand(-1.5, 1.5), top - 1, e.z + rand(-.5, .5), [0x8a8478, 0x6e675e], 3, 1, .3, 1, .4);
    if (Math.random() < dt * 4) g.shake?.(.06);
    if (S0.t >= En.warn) {   // 천장이 뚫림: 몸이 보이고 큰 덩어리와 같이 떨어짐
      S0.ph = 'fall'; S0.t = 0; e.hidden = false; e.vy = -4;
      rockRain(g, e.x, top, e.z, En.rocks, 1.8, -3); g.debris.puff(e.x, top, e.z, [0x8a8478, 0x6e675e, 0x5a544c], 24, 2.5, .4, 1.2, .2);
      g.shake?.(.3); g.sfx?.('crush');
    }
    e.pose(dt); return true;
  }
  if (S0.ph === 'fall') {
    e.vy -= En.grav * dt; e.y += e.vy * dt; e.vx = e.vz = 0;
    if (Math.random() < dt * 20) rockRain(g, e.x, e.y + 2.5 * e.scale, e.z, 1, 1.4, e.vy * .6);
    if (e.y <= S0.fy) {   // 쾅: 충격파 — 가까운 몸은 모두 넘어짐 (주인공 편·적 가리지 않음)
      e.y = S0.fy; e.vy = 0; e.grounded = true; S0.ph = 'land'; S0.t = 0; e.invuln = 0;
      g.shake?.(.7); g.sfx?.('crush'); g.sfx?.('explosion');
      g.debris.puff(e.x, S0.fy + .2, e.z, [0x8a8478, 0x6e675e, 0x5a544c], 40, 5, .35, 1.1, -.1);
      for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, c = ROCK[i % 3]; g.debris.spawn(e.x + Math.cos(a) * .8, S0.fy + .2, e.z + Math.sin(a) * .5, Math.cos(a) * 5, rand(2, 5), Math.sin(a) * 3, c[0], c[1], c[2], rand(.1, .2), 1.2, 1); }
      for (const v of victims(g, e)) {
        if (v.team === 'neutral' || Math.hypot(v.x - e.x, (v.z - e.z) * 1.6) > En.r || v.y > S0.fy + 1.2) continue;
        hitAll(g, e, v, { dmg: En.dmg * (e.power ?? 1), knock: En.knock, dir: v.x < e.x ? -1 : 1, zone: 'mid', mode: 'crush', knockdown: true, launch: En.launch, hitstop: .08, shake: .2 });
      }
      log(g, 'landing');
    }
    e.pose(dt); return true;
  }
  // land: 웅크렸다 일어남
  e.vx = e.vz = 0;
  if (S0.t >= En.recover) { e.bsEntry = null; e.bsEntryDone = true; e.cool = .3; e.bsGunCd = Math.max(e.bsGunCd ?? 0, 1.2); }
  e.pose(dt); return true;
}

// ================================================================ AI (ai 'beast')
function beastAI(e, dt) {
  const g = e.game;
  if (e.bsStunT > 0) { e.vx *= .8; e.vz *= .8; if (Math.random() < dt * 10) { const p = pt(e, 'eye'); g.debris.sparks(p[0], p[1], p[2] + .1, 0xffd27a, 2, 2); } return; }
  for (const k of ['bsGunCd', 'bsMslCd']) if (e[k] != null) e[k] -= dt;
  e.bsGunCd ??= rand(.4, .9); e.bsMslCd ??= rand(...B.missile.first);
  const rg = raged(e), cm = rg ? B.rage.cd : 1;
  if (rg && !e.bsRaged) {   // [무자비] 과열: 한 번만 — 증기·불꽃, 바로 미사일
    e.bsRaged = true; e.bsMslCd = 0; e.cool = 0;
    const p = pt(e, 'eye'); g.debris.sparks(p[0], p[1], p[2], 0xff5a2a, 30, 5); g.shake?.(.3);
    g.texts.add(e.x, e.y + 3.4 * e.scale, e.z, '과열', 'item'); log(g, 'rage');
  }
  const t = pickTarget(e); if (!t) return;
  const dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z), legs = e.legCount() > 0;
  // [beastdrop] 가장자리에 붙어 있으면 쏘지 않고 가운데로 돌아옴 (뒤를 잡을 자리를 남김) — 붙은 상대는 발 구르기로만 떨쳐냄
  const hw = edgeHalf(e), off = e.x - g.camX;
  if (legs && Math.abs(off) > hw + .4) {
    const close = victims(g, e).some(a => a.team !== 'neutral' && Math.abs(a.x - e.x) < B.near * e.scale * .8 && Math.abs(a.z - e.z) < .9);
    if (close && e.cool <= 0) { e.doAttack('bsStomp'); e.cool = .3; return; }
    e.moveToward(g.camX + sign(off) * (hw - 1), e.inLane(t.z), e.def.speed * B.center.speed); e.face(t); log(g, 'center'); return;
  }
  e.face(t);
  // [강화] 떨쳐내기: 짧은 시간에 많이 맞으면 쉬는 틈 없이 바로 발 구르기
  if (e.bsShrug && legs) { e.bsShrug = false; e.bsShrugCd = B.shrug.cd; e.doAttack('bsStomp'); e.cool = .05; e.bsGunCd = Math.min(e.bsGunCd, .1); log(g, 'shrug'); return; }
  if (e.cool <= 0) {
    const close = victims(g, e).some(a => a.team !== 'neutral' && Math.abs(a.x - e.x) < B.near * e.scale * .8 && Math.abs(a.z - e.z) < .9);
    if (close && legs) { e.doAttack('bsStomp'); e.cool = .05; e.bsGunCd = Math.min(e.bsGunCd, .1); return; }   // [무자비] 짓밟고 바로 기관총
    if (e.bsMslCd <= 0 && dx > 2.5 && e.parts.head.alive && e.onScreen(ONSCREEN.aiMargin)) { e.doAttack('bsMissile'); e.bsMslCd = rand(...B.missile.cd) * cm; e.cool = rand(...B.cool); return; }
    if (e.bsGunCd <= 0 && dx < 10 && (e.parts.handF.alive || e.parts.handB.alive) && e.onScreen(ONSCREEN.aiMargin)) { e.doAttack('bsGuns'); e.bsGunCd = rand(...B.guns.cd) * cm; e.cool = rand(...B.cool); return; }
    if (legs && dx > 2.6 && dx < B.ram.dist && dz < .8 && Math.random() < dt * B.ram.chance) { e.doAttack('bsRam'); e.cool = rand(...B.cool); e.bsMslCd = Math.min(e.bsMslCd, .4); return; }   // 돌진 뒤 바로 미사일
  }
  // 상대와 거리 두기: 너무 가까우면 물러나고 멀면 다가감 (느리고 무거운 걸음)
  const side = e.x < t.x ? -1 : 1, want = clamp(dx, B.keep[0], B.keep[1]);
  const tz = e.inLane(t.z);
  e.moveToward(clamp(t.x + side * want, g.camX - edgeHalf(e), g.camX + edgeHalf(e)), tz, e.def.speed * (rg ? B.rage.speed : 1));   // [beastdrop] 화면 끝에서 B.center.edge 안쪽으로만
  e.face(t);
}

// ================================================================ 공격 진행 (actor.js activeFrame → foeActive)
function bsActive(e, a, dt) {
  const d = a.def, g = e.game, R = S(g);
  switch (d.bs) {
    case 'guns': {   // 쌍기관총: 살아 있는 총으로 번갈아 쏘며 깊이 방향으로 휩쓸기
      const G = B.guns;
      a.gapT = (a.gapT ?? 0) - dt;
      a.u = (a.u ?? 0) + dt;
      const tg = live(e.bsTarget) ? e.bsTarget : null;   // [무자비] 쏘면서 상대 깊이를 따라 조준하고 밀고 들어옴
      a.aimZ ??= tg?.z ?? e.z; if (tg) a.aimZ += (tg.z - a.aimZ) * Math.min(1, G.track * dt);
      e.vx = e.facing * G.advance * (tg && Math.abs(tg.x - e.x) > 2.2 ? 1 : 0); e.vz = tg ? clamp((tg.z - e.z) * 1.2, -.8, .8) : 0;
      while (a.gapT <= 0) {
        a.gapT += G.gap; a.k = (a.k ?? 0) + 1;
        const key = a.k % 2 && e.parts.handF.alive ? 'gunF' : e.parts.handB.alive ? 'gunB' : 'gunF';
        if (!e.parts[key === 'gunF' ? 'handF' : 'handB'].alive) continue;
        const p = pt(e, key), z0 = a.aimZ ?? e.z, zt = z0 + Math.sin(a.u * G.sweepHz * Math.PI * 2) * G.sweep;
        const T = G.life * .55;
        R.bullets.push({ x: p[0], y: p[1], z: p[2], vx: e.facing * G.speed, vz: (zt - p[2]) / T + rand(-G.spread, G.spread), life: G.life, owner: e, dmg: G.dmg * (e.power ?? 1), burst: a });
        g.debris.sparks(p[0] + e.facing * .15, p[1], p[2], 0xfff0a0, 2, 2.5);
        if (Math.random() < .3) g.flashLight?.(p[0] + e.facing * .2, p[1], p[2], LIGHT.muzzle);
        if (!g.gunSfx?.('mg', { x: p[0], owner: e }) && Math.random() < .25) g.sfx?.('clang');
        log(g, 'bullet');
      }
      return true;
    }
    case 'missile': {
      const Mi = B.missile;
      a.gapT = (a.gapT ?? 0) - dt; a.n ??= 0;
      if (a.gapT <= 0 && a.n < (raged(e) ? B.rage.missiles : Mi.n) && e.parts.head.alive) {
        a.gapT = raged(e) ? .08 : Mi.gap; a.n++;   // 과열: 짧은 간격으로 열 발
        const p = pt(e, 'pod'), cand = victims(g, e).filter(v => v.team !== 'neutral' && Math.abs(v.x - e.x) < 12);
        const tgt = a.n === 1 || !cand.length ? (e.bsTarget ?? g.player) : cand[Math.floor(Math.random() * cand.length)];
        R.missiles.push({ x: p[0], y: p[1], z: p[2], vx: e.facing * 2 + rand(-.6, .6), vy: Mi.up, vz: rand(-1.4, 1.4), t: 0, owner: e, tgt });
        g.debris.puff(p[0], p[1], p[2], [0x8a8478, 0x5a554e], 6, 1.2, .16, .5, -.2);
        g.sfx?.('swing'); log(g, 'missile');
      }
      return true;
    }
    case 'stomp': {
      if (a.spawned) return true;
      a.spawned = true;
      const S0 = B.stomp, x = e.x + e.facing * .5 * e.scale, fy = e.floor ?? e.y;
      for (const v of victims(g, e)) {
        if (v.y > (v.floor ?? 0) + .35 || Math.hypot(v.x - x, (v.z - e.z) * 1.3) > S0.r) continue;
        const dn = v.state === 'down';   // [무자비] 쓰러진 몸을 짓밟음
        if (dn && Math.hypot(v.x - x, v.z - e.z) > S0.r * .6) continue;
        hitAll(g, e, v, { dmg: S0.dmg * (dn ? S0.downMul : 1) * (e.power ?? 1), knock: dn ? 1 : S0.knock, dir: sign(v.x - x) || e.facing, zone: 'low', knockdown: true, launch: dn ? 0 : S0.launch, sever: dn ? 1.2 : .3, mode: dn ? 'crush' : undefined, otg: true, hitstop: .08, shake: .2 });
        if (dn) log(g, 'trample');
      }
      g.shake?.(.45); g.sfx?.('crush');
      g.debris.puff(x, fy + .1, e.z, [0x9a8a6a, 0x7a6c54, 0x5a5044], 34, 5, .22, .7, .5);
      log(g, 'stomp');
      return true;
    }
    case 'ram': {   // 범퍼 돌진: 가속하며 길 위 모두 들이받음, 벽·화면 끝·최대 거리에서 멈춤
      const Rm = B.ram, f = e.facing;
      a.x0 ??= e.x; a.hitSet ??= new Set();
      e.vx = f * Math.min(Rm.speed, Math.abs(e.vx) + Rm.accel * dt); e.vz = 0;
      for (const v of victims(g, e)) {
        if (a.hitSet.has(v)) continue;
        const ax = (v.x - e.x) * f;
        if (ax < -.2 || ax > 1.1 * e.scale || Math.abs(v.z - e.z) > .7) continue;
        a.hitSet.add(v);
        log(g, 'ramHit'); hitAll(g, e, v, { dmg: Rm.dmg * (e.power ?? 1), otg: true, knock: 8, dir: f, zone: 'mid', mode: 'crush', knockdown: true, launch: 5, sever: .6, hitstop: .1, shake: .25 });
      }
      if (Math.random() < .6) g.debris.puff(e.x - f * .8, e.y + .1, e.z, [0xbdb6a6, 0x9c958a], 1, 1.4, .14, .4, -.1);
      const ax = e.x + f * 1.1 * e.scale, b = g.screenBounds?.(e);
      const wall = g.wallAt(ax, e.z, e.y) || g.floorAt(ax, e.z) > e.y + .4 || (b && (f > 0 ? e.x >= b[1] - .05 : e.x <= b[0] + .05));
      if (wall || Math.abs(e.x - a.x0) > Rm.dist) {
        if (wall) { e.vx = -f * 1.5; e.bsStunT = Rm.stun; g.shake(.35); g.sfx?.('crush'); g.debris.sparks(ax, e.y + .8, e.z + .1, 0xffd27a, 22, 5); log(g, 'ramWall'); }
        else e.vx = 0;
        e.endAttack();
      }
      return true;
    }
  }
  return false;
}

// ================================================================ 탄·미사일 (game.update에서 매 프레임)
// [beastdecoy] 짐승의 시선을 끄는 적: 짐승이 살아 있는 동안 화면 양 끝에서 계속 들어와 짐승에게 덤빔 (무기방에서도 같음)
function decoyTick(g, dt) {
  if (g.bonus) return;
  const bz = g.enemies.find(e => isBeast(e) && live(e) && e.bsEntryDone); if (!bz) return;
  const D = B.decoy;
  bz.bsDecoyT = (bz.bsDecoyT ?? D.first) - dt; if (bz.bsDecoyT > 0) return;
  bz.bsDecoyT = rand(...D.every);
  const alive = g.enemies.filter(e => e.bsDecoy && live(e)).length; if (alive >= D.max) return;
  const n = alive < D.max - 1 && Math.random() < D.pair ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const side = i ? -(bz.bsDecoySide ?? 1) : (Math.random() < .5 ? -1 : 1); bz.bsDecoySide = side;
    const e = g.spawnEnemy(D.types[Math.floor(Math.random() * D.types.length)], side); if (!e) continue;
    e.bsDecoy = true; e.bsGrudge = bz; e.bsGrudgeT = g.time + 999;   // 처음부터 짐승에게 화가 나 있음 (game.pickTarget 감쌈)
    log(g, 'decoy');
  }
}
export function updateBeast(g, dt) {
  const R = S(g);
  decoyTick(g, dt);
  for (const b of R.bullets) {
    b.life -= dt; b.x += b.vx * dt; b.z += b.vz * dt;
    if (b.life <= 0 || g.wallAt(b.x, b.z, b.y - .5)) { b.dead = true; g.debris.sparks(b.x, b.y, b.z, 0xffd27a, 2, 2); continue; }
    for (const v of g.actors) {
      if (v === b.owner || !live(v) || v.hidden) continue;
      if (Math.abs(v.x - b.x) > (v.radius ?? .3) + .1 || Math.abs(v.z - b.z) > .35 || b.y < v.y || b.y > v.y + (v.model.height ?? 1.8) * v.scale + .1) continue;
      // [beastnerf] 한 번 난사에 같은 상대는 burstHits대까지만 경직 — 그다음 한 대는 넘어뜨려 탄막에서 빼냄 (예전: 경직이 이어져 난사 전체를 맞고 순식간에 죽음)
      const bm = b.burst ? (b.burst.hitN ??= new Map()) : null, n = (bm?.get(v) ?? 0) + 1; bm?.set(v, n);
      const down = n >= B.guns.burstHits;
      hitAll(g, b.owner, v, { dmg: b.dmg, knock: down ? 4 : B.guns.knock, dir: sign(b.vx), zone: 'high', hitstun: .16, hitstop: .01, sever: .25, knockdown: down, launch: down ? 2.5 : 0 });
      b.dead = true; log(g, 'bulletHit'); break;
    }
  }
  R.bullets = R.bullets.filter(b => !b.dead);
  const Mi = B.missile;
  for (const m of R.missiles) {
    m.t += dt;
    const tg = live(m.tgt) ? m.tgt : null;
    if (m.t > Mi.arm && tg) {   // 목표 쪽으로 꺾음 (꺾는 빠르기 제한 → 비켜서면 빗나감)
      if (m.t > Mi.arm + .6 && m.lock == null) m.lock = [tg.x, tg.y + .9, tg.z];   // 마지막 0.6초 전에 자리를 정함 → 그 뒤 비키면 빗나감
      const L = m.lock ?? [tg.x, tg.y + .9, tg.z];
      const sp = Math.hypot(m.vx, m.vy, m.vz) || 1, want = [L[0] - m.x, L[1] - m.y, L[2] - m.z], wl = Math.hypot(...want) || 1;
      const k = Math.min(1, Mi.turn * dt);
      m.vx += (want[0] / wl * Mi.speed - m.vx) * k; m.vy += (want[1] / wl * Mi.speed - m.vy) * k; m.vz += (want[2] / wl * Mi.speed - m.vz) * k;
      const s2 = Math.hypot(m.vx, m.vy, m.vz) || 1, ts = Math.min(Mi.speed, sp + 8 * dt); m.vx *= ts / s2; m.vy *= ts / s2; m.vz *= ts / s2;
    } else if (m.t <= Mi.arm) m.vy -= 6 * dt;
    m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
    m.z = clamp(m.z, LANE.zMin - 1, LANE.zMax + 1);
    if (Math.random() < .9) g.debris.spawn(m.x - m.vx * .03, m.y, m.z, rand(-.3, .3), rand(.2, .8), rand(-.3, .3), .42, .4, .37, .14 + Math.random() * .08, .6, -.25);
    if (Math.random() < .7) g.debris.spawn(m.x, m.y, m.z, -m.vx * .1, 0, 0, 1, .7, .2, .09, .12, 0);
    const fy = g.floorAt(m.x, m.z), hit = tg && Math.hypot(tg.x - m.x, tg.y + .9 - m.y, tg.z - m.z) < .55;
    if (hit || m.t > Mi.life || (m.t > Mi.arm && m.y <= (fy > -90 ? fy : 0) + .1) || g.wallAt(m.x, m.z, m.y - .3)) {
      m.dead = true;
      const ex = m.x, ez = m.z;
      for (const v of victims(g, m.owner)) if (Math.hypot(v.x - ex, v.z - ez) < Mi.radius + .4) grudge(g, m.owner, v);
      g.explode(ex, ez, Mi.radius, Mi.dmg * (m.owner.power ?? 1), m.owner);
      log(g, 'boom');
    }
  }
  R.missiles = R.missiles.filter(m => !m.dead);
  // 짐승 몸: 멍함 시간 · 배기관 검은 연기 · 연료통 터진 자리의 불 · 무거운 발소리
  for (const e of g.enemies) {
    if (!isBeast(e) || e.dead) continue;
    if (e.bsStunT > 0) e.bsStunT -= dt;
    e.dmgTakenMul = e.bsStunT > 0 ? B.armor.stun : B.armor.mul;   // [강화] 두꺼운 장갑 — 멍할 때만 제대로 들어감
    if (e.bsShrugCd > 0) e.bsShrugCd -= dt;
    if (Math.random() < dt * (e.state === 'attack' ? 9 : 4)) { const p = pt(e, 'pipe'); g.debris.spawn(p[0], p[1], p[2], rand(-.2, .2), rand(.8, 1.5), rand(-.2, .2), .16, .15, .14, .2 + Math.random() * .1, 1.1, -.25); }
    if (e.bsTankGone && Math.random() < dt * 30) { const p = pt(e, 'tank'); const c = [[1, .7, .15], [1, .5, .08], [.92, .3, .06]][(Math.random() * 3) | 0]; g.debris.spawn(p[0] + rand(-.3, .3), p[1] + rand(-.2, .3), p[2] + rand(-.4, .4), 0, rand(1, 2.2), 0, c[0], c[1], c[2], .12 + Math.random() * .1, .4, -.4); }
    const ph = Math.floor(e.walkPhase / Math.PI);
    if (e.state === 'walk' && ph !== e.bsStep) { e.bsStep = ph; if (e.onScreen?.(0)) { g.shake?.(.06); g.debris.puff(e.x, (e.floor ?? e.y) + .05, e.z, [0x9a8a6a, 0x7a6c54], 4, 1, .14, .4, .3); } }
  }
}

// 붉은 점선 예고(기관총 줄) · 미사일이 노린 자리 고리 · 탄
const RED = [1, .2, .1], RED_D = [.55, .1, .06], TRACER = [1, .85, .45], MSL = [.5, .48, .42], WAR = [.8, .18, .12];
export function fillBeast(g, buf, n, cap) {
  const R = g.bs; if (!R || R.stage !== g.stage) return n;
  const put = (x, y, z, size, c, k = 1) => { if (n >= cap) return; const o = n * 7; buf[o] = x; buf[o + 1] = y; buf[o + 2] = z; buf[o + 3] = size; buf[o + 4] = c[0] * k; buf[o + 5] = c[1] * k; buf[o + 6] = c[2] * k; n++; };
  const blink = Math.floor(g.time * 14) % 2 ? 1.25 : .6;
  for (const b of R.bullets) for (let i = 0; i < 3; i++) put(b.x - sign(b.vx) * i * .1, b.y, b.z - b.vz / b.vx * sign(b.vx) * i * .1 * sign(b.vx), .05 - i * .012, TRACER);
  for (const m of R.missiles) {
    const sp = Math.hypot(m.vx, m.vy, m.vz) || 1;
    for (let i = 0; i < 5; i++) put(m.x - m.vx / sp * i * .08, m.y - m.vy / sp * i * .08, m.z - m.vz / sp * i * .08, .07, i === 0 ? WAR : MSL);
    const tg = m.lock ? { x: m.lock[0], z: m.lock[2] } : live(m.tgt) ? m.tgt : null;
    if (tg) { const fy = g.floorAt(tg.x, tg.z), y = (fy > -90 ? fy : 0) + .04, r = B.missile.radius * .7; for (let i = 0; i < 18; i++) { if ((i + Math.floor(g.time * 10)) % 3 === 0) continue; const an = i / 18 * Math.PI * 2; put(tg.x + Math.cos(an) * r, y, tg.z + Math.sin(an) * r * .7, .07, RED, blink); } put(tg.x, y + .01, tg.z, .12, RED, blink); }
  }
  for (const e of g.enemies) {   // [beastdrop] 등장 예고: 떨어질 자리에 붉은 고리 + 커지는 그림자
    const S0 = e.bsEntry; if (!S0 || S0.ph === 'land') continue;
    const u = S0.ph === 'warn' ? Math.min(1, S0.t / B.entry.warn) : 1, r = B.entry.r, y = S0.fy + .04;
    for (let i = 0; i < 28; i++) { if ((i + Math.floor(g.time * 12)) % 4 === 0) continue; const an = i / 28 * Math.PI * 2; put(e.x + Math.cos(an) * r, y, e.z + Math.sin(an) * r * .62, .08, RED, blink); }
    for (let k = 1; k <= 3; k++) { const rr = r * .3 * k * u; for (let i = 0; i < 10 * k; i++) { const an = i / (10 * k) * Math.PI * 2; put(e.x + Math.cos(an) * rr, y, e.z + Math.sin(an) * rr * .62, .1, [.05, .04, .04]); } }
  }
  for (const e of g.enemies) {   // 기관총 예고: 총구에서 앞으로 붉은 점선
    if (!isBeast(e) || e.dead || e.attack?.def.bs !== 'guns' || e.attackPhase() !== 'startup') continue;
    const fy = (e.floor ?? e.y) + .04, z = e.attack.aimZ ?? e.z;
    for (let i = 2; i < 40; i++) { if ((i + Math.floor(g.time * 16)) % 3 === 0) continue; const x = e.x + e.facing * i * .25; put(x, fy, z + Math.sin(i * .35) * B.guns.sweep * .6, .06, i % 4 ? RED : RED_D, blink); }
  }
  for (const e of g.enemies) {   // 발 구르기 예고: 둘레 고리
    if (!isBeast(e) || e.dead || e.attack?.def.bs !== 'stomp' || e.attackPhase() !== 'startup') continue;
    const fy = (e.floor ?? e.y) + .04, x = e.x + e.facing * .5 * e.scale, r = B.stomp.r;
    for (let i = 0; i < 40; i++) { if ((i + Math.floor(g.time * 10)) % 4 === 0) continue; const an = i / 40 * Math.PI * 2; put(x + Math.cos(an) * r, fy, e.z + Math.sin(an) * r / 1.3, .07, [.85, .72, .45], blink); }
  }
  return n;
}

// ================================================================ 자세 (actor.pose 뒤에 덧씌움): 기관총은 늘 앞으로, 공격마다 몸짓
const blend = (P, k, v, f) => { if (P[k]?.alive) P[k].rz += (v - P[k].rz) * f; };
function beastPose(e, dt) {
  const P = e.parts, g = e.game, f = Math.min(1, dt * 14), t = g.time, at = e.attack, d = at?.def, ph = e.attackPhase?.();
  if (e.dead || e.state === 'dying') return;
  const u = d ? (ph === 'startup' ? clamp(at.t / d.startup, 0, 1) : 1) : 0;
  const jit = Math.sin(t * 50) * .03;
  blend(P, 'armF', 1.45, f); blend(P, 'armB', 1.45, f); blend(P, 'handF', 0, f); blend(P, 'handB', 0, f);   // 총은 늘 앞으로
  blend(P, 'torso', -.12, f);   // 앞으로 숙인 몸
  if (e.bsStunT > 0) { blend(P, 'torso', .25 + jit, f); blend(P, 'head', .3, f); blend(P, 'armF', .4, f); blend(P, 'armB', .4, f); return; }
  if (!d?.bs || e.state !== 'attack') { blend(P, 'head', 0, f); return; }
  switch (d.bs) {
    case 'guns': if (ph === 'active') { blend(P, 'armF', 1.45 + Math.sin(t * 60) * .04, f); blend(P, 'armB', 1.45 + Math.cos(t * 60) * .04, f); blend(P, 'torso', -.05, f); } else blend(P, 'torso', -.2 + jit, f); break;
    case 'missile': blend(P, 'head', ph === 'startup' ? -.5 * u + jit : -.55, f); blend(P, 'torso', .05, f); break;   // 미사일 상자를 위로 젖힘
    case 'stomp':   // 앞발을 높이 들었다 쾅
      if (ph === 'startup') { blend(P, 'legF', 1.1 * u, f); blend(P, 'shinF', -1.2 * u, f); blend(P, 'torso', .15 * u, f); e.lowered = 0; }
      else { blend(P, 'legF', .1, f * 2); blend(P, 'shinF', 0, f * 2); blend(P, 'torso', -.25, f); }
      break;
    case 'ram': blend(P, 'torso', ph === 'startup' ? -.1 - .25 * u + jit : -.45, f); blend(P, 'head', .2, f);
      if (ph === 'active') { const w = Math.sin(t * 16); blend(P, 'legF', w * .7, f); blend(P, 'legB', -w * .7, f); blend(P, 'shinF', -.3 - Math.max(0, w) * .5, f); blend(P, 'shinB', -.3 - Math.max(0, -w) * .5, f); }
      break;
  }
}

// ================================================================ 등 연료통 폭발
function tankBoom(g, e, h) {
  if (e.bsTankGone || e.dead || e.remove) return;
  e.bsTankGone = true;
  const T = B.tank, p = pt(e, 'tank'), ex = p[0], ez = p[2];
  for (const v of victims(g, e)) if (Math.hypot(v.x - ex, v.z - ez) < T.radius + .4) grudge(g, e, v);
  g.explode(ex, ez, T.radius, T.dmg, e);
  for (let i = 0; i < 3; i++) g.debris.puff(p[0], p[1], p[2], [0x2a2622, 0x3a3630, 0x55504a], 12, 2.8, .24, 1.5, -.6);
  if (h?.attacker === g.player || h?.attacker?.team === 'hero') g.goreBonus(e, 'tank');
  e.bsStunT = T.stun; if (e.attack) e.endAttack(); else if (e.state === 'attack') e.setState('idle');   // interrupt()는 상태를 'attack'으로 남겨 enemy.js가 멈춤 → endAttack으로 상태까지 정리
  e.hp -= e.maxHp * T.selfDmg;
  g.texts.add(e.x, e.y + 3.4 * e.scale, e.z, '연료통 폭발', 'item');
  log(g, 'tank');
  if (e.hp <= 0) g.kill(e, { dir: h?.dir || 1, knock: 4, explosion: true, attacker: h?.attacker });
}

// ================================================================ 붙이기
export function installBeast(Game, Enemy) {
  const E = Enemy.prototype, fa = E.foeActive, po = E.pose, ok = E.onKilled;
  E.foeActive = function (a, dt) { return a.def.bs ? bsActive(this, a, dt) : fa?.call(this, a, dt); };
  E.pose = function (dt) { po.call(this, dt); if (isBeast(this)) beastPose(this, dt); };
  E.beast = function (dt) { beastAI(this, dt); };
  const up = E.update;
  E.update = function (dt) {   // [beastdrop] 처음 갱신 때 화면 가운데 천장 등장 시작 → 끝날 때까지 등장만
    if (isBeast(this) && !this.dead) {
      if (!this.bsEntryDone && !this.bsEntry) entryStart(this);
      if (this.bsEntry && entryTick(this, dt)) return;
    }
    const r = up.call(this, dt);
    if (isBeast(this) && !this.dead && this.bsEntryDone && this.grounded) {   // [beastdrop] 돌진·난사 전진·폭발에 밀려도 화면 끝 B.center.edge 안쪽에서 멈춤
      const lim = edgeHalf(this) + .6, g = this.game, x = clamp(this.x, g.camX - lim, g.camX + lim);
      if (x !== this.x) { this.x = x; this.vx = 0; }
    }
    return r;
  };
  const hg = E.hitGuard;
  E.hitGuard = function (dmg, h) { return isBeast(this) || hg.call(this, dmg, h); };   // 슈퍼아머 (움찔·넘어짐 없음)
  E.onKilled = function (h) {
    ok?.call(this, h);
    if (!isBeast(this) || this.bsBoomed) return;
    this.bsBoomed = true;
    const g = this.game, D = B.death;
    setTimeout(() => { g.explode(this.x, this.z, D.radius, D.dmg, this); g.shake?.(.6); log(g, 'death'); }, 0);
  };
  const G = Game.prototype, od = G.onDamage, pk = G.pickTarget;
  G.onDamage = function (v, dmg, h, back) {
    if (isBeast(v) && !v.dead && h.attacker !== v) {   // [강화] 떨쳐내기용 피해 누적 (B.shrug)
      if (this.time - (v.bsHurtT ?? -99) > B.shrug.win) { v.bsHurt = 0; v.bsHurtT = this.time; }   // 창이 지나면 새로 셈
      v.bsHurt += dmg;
      if (v.bsHurt >= B.shrug.dmg && !(v.bsShrugCd > 0) && !v.bsStunT) { v.bsShrug = true; v.bsHurt = 0; v.bsHurtT = this.time; }
    }
    if (isBeast(v) && !v.dead && !v.bsTankGone && (back || h.explosion) && h.attacker !== v) {   // 등 연료통: 뒤에서 맞은 만큼 쌓임
      v.bsTank = (v.bsTank ?? 0) + dmg * (back ? B.tank.back : .4);
      if (v.bsTank >= B.tank.hp) setTimeout(() => tankBoom(this, v, h), 0);
    }
    return od.call(this, v, dmg, h, back);
  };
  G.pickTarget = function (e) {   // 짐승에게 화난 적은 짐승을 노림
    if (live(e.bsGrudge) && this.time < e.bsGrudgeT && Math.abs(e.bsGrudge.x - e.x) < 12) return e.bsGrudge;
    return pk.call(this, e);
  };
}

// ================================================================ 무기방 Insert: 고철 짐승 소환 (Shift = 졸개 무리와 같이 → 난전)
export function labSpawnBeast(g, crowd = false) {
  const L = g.lab; if (!L) return null;
  const p = g.player;
  for (const a of g.actors) if (a.team !== 'hero') { a.dead = true; a.remove = true; a.team = 'enemy'; g.releaseToken(a); }
  S(g).bullets = []; S(g).missiles = [];
  L.attack = true; L.count = 0;
  const put = (type, dx, dz = 0) => {
    const e = g.spawnEnemy(type, dx > 0 ? 1 : -1);
    e.x = p.x + dx; e.z = clamp(p.z + dz, LANE.zMin + .3, LANE.zMax - .3);
    const fy = g.floorAt(e.x, e.z); if (fy > -90) { e.y = fy; e.groundY = fy; }
    e.facing = dx > 0 ? -1 : 1; e.entered = true; return e;
  };
  const bz = put('scrap_beast', 6); bz.maxHp *= B.lab.hpMul; bz.hp = bz.maxHp; bz.power *= B.lab.powMul;   // [beastnerf] 무기방에서도 챕터 6 공격력
  if (crowd) { put('grunt', 3, -.6); put('grunt', 3.5, .6); put('lz_warrior', -3.5, 0); put('rp_brawler', -4, .7); }
  g.banner(crowd ? '무기방: 고철 짐승 + 졸개 무리 — 난전 (Shift+Insert)' : '무기방: 고철 짐승 (Insert)', 1.8);
  return 'scrap_beast';
}
