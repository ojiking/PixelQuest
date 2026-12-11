// [tgdragon] 최종 보스 '트리플 골든 드래곤' AI (2026-12-05 사용자: "보스 트리플 골든 드래곤 만들어줘")
//  레벨 기획서(챕터 6): 하늘 → 폭발물 드럼으로 떨어뜨려 착지 · 아래 머리만 제대로 다침 → 격노 · 녹는 황금 · 천장 폭포
//  단계 (e.tg.ph):
//   intro  위에서 날갯짓하며 내려옴
//   sky    길 뒤 하늘에 떠서 브레스(바닥을 훑는 불길) · 불덩이 · 급강하. 몸은 거의 안 다침 — 천장에서 떨어지는 폭탄 드럼통을 들어 던져 맞혀야 함 (B.sky.wingHits번)
//   fall   추락 → down 멍함 (어디를 때려도 크게 들어감) → rise
//   ground 땅 싸움: 위 머리 물기 · 세 머리 부채꼴 브레스 · 아래 머리 물기 · 꼬리 휩쓸기 · 발 구르기 · 불덩이.
//          몸통·다리는 armor배만, 아래 머리(앞에서 가까이·낮게)는 다 들어가고 '고통'이 쌓이면 크게 휘청(stagger), 몇 번째마다 주저앉음(collapse)
//   격노(체력 rage.at 아래): 포효 + 리자드맨 호출 → sky2 (다시 날아오름 · 천장에서 녹은 황금 폭포) → fall → rage (빨라진 땅 싸움 + 황금 폭포)
//  붙이는 법: game.js 맨 아래 installTgd(Game, Enemy) · 매 프레임 updateTgd · 그리기 fillTgd(예고·불·황금) / drawTgdFx(날개) · 무기방 Delete / Shift+Delete
//  수치 config.js TGD · ATTACKS.tg* · ENEMIES.tg_dragon, 모델 chars_dragon.js
import { TGD as B, LANE, ATTACKS } from './config.js';
import { clamp, rand, sign, mat4 } from './math.js';
import { applyHit } from './combat.js';
import { Prop } from './props.js';
import { TGD_POINTS, dragonWings, TGD_DIM } from './chars_dragon.js';
import { H } from './chars_hd.js';
import { IS_MOBILE } from './touch.js';   // [tghint] 안내 글씨의 버튼 이름

const M = mat4.create(), PM = mat4.create(), WM = mat4.create(), V3 = [0, 0, 0];
const live = e => e && !e.dead && !e.remove && e.alive;
const isTg = e => !!e?.def?.tgd;
const log = (g, k) => { const L = (g.tgLog ??= {}); L[k] = (L[k] || 0) + 1; };   // 테스트·확인용 횟수 (tools/tests/tg_dragon.js)
const FLY = new Set(['intro', 'sky', 'sky2']);
const GROUND = new Set(['ground', 'rage']);
const FIRE = [[1, .78, .22], [1, .52, .1], [.95, .32, .06], [1, .92, .55]];
const GOLDC = [[1, .82, .3], [.96, .66, .16], [1, .93, .5], [.8, .5, .1]];
const ORANGE = [1, .55, .12], RED = [1, .16, .08], SHADOW = [.05, .04, .035], DRUM = [.55, .14, .1], DRUM_D = [.3, .08, .06];

function pt(e, key, out = V3) {   // 부위 안 지점(TGD_POINTS)의 월드 위치 — 부위가 떨어졌으면 몸 가운데
  const P = TGD_POINTS[key];
  if (!P || !e.parts[P[0]]?.alive) { out[0] = e.x + e.facing * .8 * e.scale; out[1] = e.y + 2.2 * e.scale; out[2] = e.z; return out; }
  const root = e.rootMatrix(M); e.partMatrix(P[0], root, PM);
  mat4.point(out, PM, P[1][0], P[1][1], P[1][2]);
  return out;
}
function S(g) {
  if (!g.tgd || g.tgd.stage !== g.stage) g.tgd = { stage: g.stage, balls: [], fires: [], drums: [], falls: [] };
  return g.tgd;
}
const floorY = (g, x, z, d = 0) => { const f = g.floorAt(x, z); return f > -90 ? f : d; };
const victims = (g, e) => g.actors.filter(a => a !== e && live(a) && !a.hidden && !a.seated && !isTg(a));
// 싸움터: 잠긴 화면(보스 구역) 안, 없으면(무기방) 카메라 둘레
function arena(g) {   // [tgdzoom] 보이는 화면(카메라) 안 + 잠긴 구역의 평소 넓이 안 + 무대 끝 안쪽
  const h = g.viewHalf - 1.2, L = g.stage?.L ?? 1e9;
  let lo = g.camX - h, hi = Math.min(g.camX + h, L - 1.5 - B.radius * .6);
  if (g.lock) { const hk = g.viewHalf * (g.zoomK ?? 1); lo = Math.max(lo, g.lock.cx - hk); hi = Math.min(hi, g.lock.cx + hk); }
  return [lo, Math.max(lo + 1, hi)];
}
const laneZ = z => clamp(z, LANE.zMin + .3, LANE.zMax - .6);
function hit(g, e, v, h) { const ok = applyHit(g, v, { attacker: e, ...h }); if (ok) log(g, h.log || 'hit'); return ok; }
// [firelock] 2026-12-11 사용자 "드래곤 브레스에 한번 맞기만 하면 사실상 움직이도 못하고 에너지가 계속 줄어들어",
//  "바닥에 깔리는 브레스에 한번 닿기만 하면 사실상 에너지의 2/3이 날아가버리기 때문이고 운 나쁘면 한방에 죽기 때문":
//  불 피해 간격(.12~.3초)이 움찔 시간(.15~.2초)보다 짧아 불길 안에서 계속 움찔 → 못 빠져나가고 체력이 녹음 (챕터 6 측정: 체력 100 기준 180~230).
//  주인공 편이 용의 불(브레스·땅 브레스·불바다)에 맞을 때만:
//   ① 움찔한 뒤 gap초 안의 불 피해는 움찔 없이 체력만 → 걸어서 빠져나갈 수 있음
//   ② 한 번 데이는 동안(불에서 나와 reset초 · 길어도 window초가 지나면 새로) 깎이는 양 상한 cap(× 용 공격력) — 큰 한 방 정도
//   ③ 몸에 붙는 불은 burn초까지만 (불길 밖으로 나오면 금방 꺼짐). 판정·적이 받는 불은 그대로
function heroFire(g, e, v, h) {
  const L = B.fireLock;
  if (!L.on || v.team !== 'hero') return h;
  if (g.time - (v.tgFireLast ?? -99) > L.reset || g.time - (v.tgFire0 ?? -99) > L.window) { v.tgFireSum = 0; v.tgFire0 = g.time; }
  const left = L.cap * (e?.power ?? 1) - (v.tgFireSum ?? 0);
  v.tgFireLast = g.time;   // 불 속에 있는 동안은 계속 '데이는 중' (불에서 나와 reset초 지나야 다시 셈 · 길어도 window초마다 다시 셈)
  if (left <= 0) return null;   // 이번에 데일 만큼 다 데임: 더 깎지 않고 불도 다시 붙이지 않음
  const dmg = Math.min(h.dmg, left);
  v.tgFireSum = (v.tgFireSum ?? 0) + dmg; v.tgFireLast = g.time;
  const out = { ...h, dmg, ignite: h.ignite ? Math.min(h.ignite, L.burn) : h.ignite };
  if (g.time - (v.tgFireT ?? -99) < L.gap) out.noStun = true; else v.tgFireT = g.time;
  return out;
}

// ================================================================ 단계
function setPh(e, ph) {
  const T = e.tg, g = e.game; T.ph = ph; T.t = 0;
  if (ph === 'sky' || ph === 'sky2') { T.hits = 0; T.need = ph === 'sky2' ? B.rage.wingHits : B.sky.wingHits; T.drumT = B.drums.first; T.hintT = B.hint.first; T.hintN = 0; e.grounded = false; }
  if (ph === 'fall') { e.vy = -1; if (e.attack) e.endAttack(); }
  if (ph === 'down' || ph === 'collapse') { if (e.attack) e.endAttack(); e.vx = e.vz = 0; }
  if (ph === 'stagger') { if (e.attack) e.endAttack(); e.vx = -e.facing * 2.5; }
  log(g, 'ph_' + ph);
}
function init(e) {
  const g = e.game;
  e.tg = { ph: 'intro', t: 0, hits: 0, need: B.sky.wingHits, drumT: B.drums.first, goldT: 1, painAcc: 0, painT0: -99, pains: 0, raged: false, P: {}, flap: 0 };
  e.radius = B.radius; e.entered = true;
  const [a, b] = arena(g); e.x = clamp(e.x, a + 1, b - 1);
  e.z = B.sky.z; e.y = floorY(g, e.x, laneZ(e.z)) + B.intro.h; e.vy = 0; e.grounded = false;
  e.tg.y0 = e.y;
}

// ================================================================ AI (ai 'tgd') — 공격 중이 아닐 때만 불림
function tgAI(e, dt, t) {
  if (!e.tg) init(e);
  const T = e.tg, g = e.game;
  t = live(t) ? t : g.player;
  if (!FLY.has(T.ph) && !GROUND.has(T.ph)) { e.vx *= .8; e.vz *= .8; return; }
  if (T.ph === 'intro') { e.vx = e.vz = 0; return; }
  const cm = T.raged ? B.rage.cd : 1, dx = t.x - e.x, adx = Math.abs(dx), dz = Math.abs(t.z - e.z);
  const [a, b] = arena(g);
  if (FLY.has(T.ph)) {   // 하늘: 상대 옆 하늘에 떠서 쏨
    e.face(t);
    const side = sign(e.x - t.x) || 1, tx = clamp(t.x + side * B.sky.side, a + 1, b - 1);
    e.vx = clamp((tx - e.x) * 1.6, -B.sky.speed, B.sky.speed); e.vz = 0;
    if (e.cool <= 0) {
      const r = Math.random();
      const k = r < .42 ? 'tgBreath' : r < .75 ? 'tgFireball' : 'tgSwoop';
      e.doAttack(k); if (e.attack) e.attack.aimZ = t.z;
      e.cool = rand(...B.cool) * cm;
    }
    return;
  }
  // 땅: 천천히 돌아섬 (뒤에 붙으면 꼬리)
  const behind = sign(dx) !== e.facing && adx > .4;
  T.turnT = behind ? (T.turnT ?? 0) + dt : 0;
  if (T.turnT > (T.raged ? .45 : .7)) { e.face(t); T.turnT = 0; }
  if (e.cool <= 0) {
    let k;
    if (behind && adx < B.tail.r && dz < 2.4) k = 'tgTail';
    else if (adx < B.snap.reach && dz < 2) { const r = Math.random(); k = r < .42 ? 'tgSnap' : r < .72 ? 'tgStomp' : 'tgBite'; }
    else if (adx < B.bite.reach[1] && !behind) k = Math.random() < .55 ? 'tgBite' : 'tgFan';
    else if (!behind) k = Math.random() < .5 ? 'tgFan' : 'tgFireball';
    if (k) { e.doAttack(k); if (e.attack) e.attack.aimZ = t.z; e.cool = rand(...B.cool) * cm; return; }
  }
  // 걷기: 상대와 거리 유지, 깊이는 천천히 맞춤
  const want = clamp(adx, B.keep[0], B.keep[1]), tx = clamp(t.x - sign(dx || 1) * want, a + 1.5, b - 1.5), sp = B.speed * (T.raged ? B.rage.speed : 1);
  e.vx = clamp((tx - e.x) * 1.5, -sp, sp); e.vz = clamp((laneZ(t.z) - e.z) * 1.2, -sp * .6, sp * .6);
  e.wantMove = Math.abs(e.vx) + Math.abs(e.vz) > .2;
}

// ================================================================ 공격 진행 (actor.js activeFrame → foeActive)
function tgActive(e, a, dt) {
  const d = a.def, g = e.game, R = S(g), f = e.facing, u = clamp((a.t - d.startup) / d.active, 0, 1);
  const tg = live(e.target) ? e.target : g.player;
  switch (d.tg) {
    case 'breath': {   // 하늘 브레스: 불길 앞끝이 가까운 쪽에서 먼 쪽으로 바닥을 훑고, 지난 자리에 불바다
      const Bb = B.breath; a.x0 ??= e.x + f * e.radius * .5;
      a.aimZ = laneZ((a.aimZ ?? tg.z) + clamp(tg.z - (a.aimZ ?? tg.z), -Bb.track * dt, Bb.track * dt));
      const front = Bb.len * Math.min(1, u * 1.7);
      a.fireAt ??= 0;
      while (a.fireAt <= front) { const x = a.x0 + f * a.fireAt; if (!g.wallAt(x, a.aimZ, e.y)) addFire(g, e, x, a.aimZ, Bb.burnR, Bb.burn, Bb.burnDmg, Bb.burnTick); a.fireAt += Bb.gap; }
      a.front = front;
      tickArea(g, e, a, Bb.tick, v => { const ax = (v.x - a.x0) * f; return ax > -.3 && ax < front && Math.abs(v.z - a.aimZ) < Bb.w + (v.radius ?? .3) * .5; }, { dmg: Bb.dmg, ignite: Bb.ignite, knock: 1, zone: 'mid', hitstun: .2, log: 'breath' });
      if (g.firefx) { const fy = floorY(g, a.x0 + f * front, a.aimZ) + .1; for (const k of ['mouthF', 'mouthB']) if (e.parts[TGD_POINTS[k][0]]?.alive) { const m = pt(e, k); g.fireFx.stream(m[0], m[1], m[2], a.x0 + f * front, fy, a.aimZ, dt * .5); } }   // [firefx C]
      else if (Math.random() < dt * 30) g.debris.spawn(a.x0 + f * front, floorY(g, a.x0 + f * front, a.aimZ) + .1, a.aimZ, rand(-1, 1), rand(1, 3), rand(-1, 1), ...FIRE[(Math.random() * 4) | 0], .16, .5, -.4);
      if ((a.lt = (a.lt ?? 0) - dt) <= 0) { a.lt = .1; g.flashLight?.(a.x0 + f * front, floorY(g, e.x, a.aimZ) + .6, a.aimZ, { r: 4, k: 1.1, life: .14 }); }
      if (!a.sfx) { a.sfx = true; g.fileSfx?.('flame') || g.sfx?.('swing'); }
      return true;
    }
    case 'fan': {   // 땅 브레스: 세 입에서 앞 부채꼴로
      const F = B.fan;
      if (g.firefx) for (const k of ['mouthF', 'mouthB', 'mouthC']) if (e.parts[TGD_POINTS[k][0]]?.alive) {   // [firefx C] 세 입에서 부채꼴로 흔들리는 불줄기
        const m = pt(e, k), an = Math.sin(g.time * 6 + m[2]) * F.ang, L = F.len * rand(.75, 1), fy = floorY(g, e.x, e.z) + .3;
        g.fireFx.stream(m[0], m[1], m[2], m[0] + f * L * Math.cos(an), fy, m[2] + L * Math.sin(an), dt * .4);
      }
      tickArea(g, e, a, F.tick, v => { const ax = (v.x - e.x) * f; return ax > e.radius * .4 && ax < F.len && Math.abs(v.z - e.z) < ax * Math.tan(F.ang) + .4 && v.y < floorY(g, v.x, v.z) + 1.6; }, { dmg: F.dmg, ignite: B.breath.ignite, knock: 1.4, zone: 'mid', hitstun: .2, log: 'fan' });
      if (!a.burnt && u > .5) { a.burnt = true; for (let i = 0; i < 4; i++) { const x = e.x + f * rand(e.radius, F.len - .5), z = laneZ(e.z + rand(-2.2, 2.2)); addFire(g, e, x, z, B.breath.burnR, B.breath.burn * .7, B.breath.burnDmg, B.breath.burnTick); } }
      if (!a.sfx) { a.sfx = true; g.fileSfx?.('flame') || g.sfx?.('swing'); }
      return true;
    }
    case 'fireball': {   // 불덩이: 입마다 번갈아, 첫 발은 상대에게 · 나머지는 둘레 무작위 (떨어질 자리에 고리)
      const Fb = B.fireball; a.gapT = (a.gapT ?? 0) - dt; a.n ??= 0;
      if (a.gapT <= 0 && a.n < Fb.n) {
        a.gapT = Fb.gap; a.n++;
        const key = ['mouthF', 'mouthB', 'mouthC'][a.n % 3], p = pt(e, key), [lo, hi] = arena(g);
        const tx = clamp(a.n === 1 ? tg.x : tg.x + rand(-4, 4), lo, hi), tz = laneZ(a.n === 1 ? tg.z : tg.z + rand(-2.2, 2.2)), ty = floorY(g, tx, tz);
        const T = Fb.flight;
        R.balls.push({ x: p[0], y: p[1], z: p[2], vx: (tx - p[0]) / T, vz: (tz - p[2]) / T, vy: (ty - p[1]) / T + 7 * T, t: 0, T, tx, ty, tz, owner: e });
        g.sfx?.('swing'); log(g, 'fireball');
      }
      return true;
    }
    case 'swoop': {   // 급강하: 상대를 지나 반대편까지 낮게 날며 쓸어 감
      const Sw = B.swoop;
      if (!a.sw) { a.sw = { dir: f, end: clamp(tg.x + f * 7, ...arena(g)), set: new Set() }; log(g, 'swoop'); g.shake?.(.2); }
      e.vx = a.sw.dir * Sw.speed;
      for (const v of victims(g, e)) {
        if (a.sw.set.has(v) || Math.abs(v.x - e.x) > e.radius + .5 || Math.abs(v.z - e.z) > Sw.w || v.y > e.y + 2) continue;
        a.sw.set.add(v); hit(g, e, v, { dmg: Sw.dmg * (e.power ?? 1), knock: Sw.knock, dir: a.sw.dir, zone: 'high', knockdown: true, launch: 5, sever: .8, mode: 'cut', hitstop: .08, shake: .25, log: 'swoopHit' });
      }
      if ((e.x - a.sw.end) * a.sw.dir >= 0) { e.vx = 0; e.endAttack(); }
      return true;
    }
    case 'bite': {   // 위 머리 물기: 앞쪽 거리 안
      if (a.done) return true; a.done = true;
      const Bt = B.bite;
      for (const v of victims(g, e)) { const ax = (v.x - e.x) * f; if (ax < Bt.reach[0] || ax > Bt.reach[1] || Math.abs(v.z - e.z) > Bt.w + .4) continue; hit(g, e, v, { dmg: Bt.dmg * (e.power ?? 1), knock: Bt.knock, dir: f, zone: 'high', knockdown: true, launch: 3, sever: 1.2, mode: 'cut', hitstop: .1, shake: .25, log: 'bite' }); }
      g.shake?.(.25); g.sfx?.('crush'); return true;
    }
    case 'snap': {   // 아래 머리 물기
      if (a.done) return true; a.done = true; e.vx = f * 3;
      for (const v of victims(g, e)) { const ax = (v.x - e.x) * f; if (ax < 0 || ax > B.snap.reach || Math.abs(v.z - e.z) > B.snap.w || v.y > floorY(g, v.x, v.z) + 1.4) continue; hit(g, e, v, { dmg: B.snap.dmg * (e.power ?? 1), knock: B.snap.knock, dir: f, zone: 'low', knockdown: true, sever: 1, mode: 'cut', hitstop: .08, shake: .15, log: 'snap' }); }
      g.sfx?.('cut'); return true;
    }
    case 'tail': {   // 꼬리 휩쓸기: 몸을 한 바퀴 돌림 · 뒤쪽 반원 (점프로 피함)
      e.spin = u * Math.PI * 2 * -f;
      if (u < .4 || a.done) return true; a.done = true;
      for (const v of victims(g, e)) { const bx = (v.x - e.x) * -f; if (bx < -.5 || Math.hypot(v.x - e.x, (v.z - e.z) * 1.2) > B.tail.r || v.y > floorY(g, v.x, v.z) + .55) continue; hit(g, e, v, { dmg: B.tail.dmg * (e.power ?? 1), knock: B.tail.knock, dir: -f, zone: 'low', knockdown: true, launch: 4, sever: .4, mode: 'crush', hitstop: .08, shake: .25, log: 'tail' }); }
      g.sfx?.('swing'); return true;
    }
    case 'stomp': {   // 발 구르기 충격파 (점프로 피함)
      if (a.done) return true; a.done = true;
      const St = B.stomp, x = e.x + f * e.radius * .4;
      for (const v of victims(g, e)) { if (v.y > floorY(g, v.x, v.z) + .4 || Math.hypot(v.x - x, (v.z - e.z) * 1.3) > St.r) continue; hit(g, e, v, { dmg: St.dmg * (e.power ?? 1), knock: St.knock, dir: sign(v.x - x) || f, zone: 'low', knockdown: true, launch: St.launch, sever: .3, otg: true, hitstop: .08, shake: .2, log: 'stomp' }); }
      g.shake?.(.5); g.sfx?.('crush'); g.debris.puff(x, floorY(g, x, e.z) + .1, e.z, [0x9a8a6a, 0x7a6c54, 0xb89a4a], 40, 6, .24, .8, .5);
      return true;
    }
    case 'roar': {   // 격노 포효: 리자드맨 호출 → 끝나면 다시 날아오름
      if (!a.done) {
        a.done = true; g.shake?.(.6); g.scream?.('boss', e) || g.sfx?.('boom');
        for (const k of B.rage.summon) { if (g.lock) g.lock.queue.push(k); else { const m = g.spawnEnemy(k, Math.random() < .5 ? -1 : 1); if (m) m.entered = true; } }
        e.tg.takeoffAt = g.time + d.active * (1 - u) + d.recovery; log(g, 'roar');
      }
      if (Math.random() < dt * 20) { const p = pt(e, ['mouthF', 'mouthB', 'mouthC'][(Math.random() * 3) | 0]); g.debris.spawn(p[0], p[1], p[2], rand(-1, 1), rand(1, 3), rand(-1, 1), ...FIRE[(Math.random() * 4) | 0], .14, .4, -.3); }
      return true;
    }
  }
  return false;
}
// 넓은 판정을 tick초마다 (같은 몸은 tick 간격으로만)
function tickArea(g, e, a, tick, inside, h) {
  a.next ??= new Map();
  for (const v of victims(g, e)) {
    if ((a.next.get(v) ?? -1) > g.time || !inside(v)) continue;
    a.next.set(v, g.time + tick);
    const hh = { dmg: h.dmg * (e.power ?? 1), knock: h.knock, dir: sign(v.x - e.x) || e.facing, zone: h.zone, ignite: h.ignite, hitstun: h.hitstun, hitstop: .02, shake: .03, log: h.log };
    const hf = h.ignite ? heroFire(g, e, v, hh) : hh; if (!hf) continue;
    hit(g, e, v, hf);   // [firelock] 불 공격은 heroFire를 거침
  }
}
function addFire(g, e, x, z, r, t, dmg, tick, gold = false) { S(g).fires.push({ x, z, y: floorY(g, x, z), r, t, T: t, dmg, tick, next: new Map(), owner: e, gold, lt: 0 }); }

// ================================================================ 매 프레임 (actor 갱신 뒤): 날기·추락·드럼통·불덩이·불바다·황금 폭포
export function updateTgd(g, dt) {
  const R = S(g);
  // [tgdzoom] 살아 있는 용이 카메라 가까이 있으면 카메라가 뒤로 빠짐 (game.updateCamera가 zoomWant로 부드럽게)
  g.zoomWant = g.enemies.some(e => isTg(e) && !e.dead && !e.remove && Math.abs(e.x - g.camX) < B.cam.near) ? B.cam.zoom : 1;
  g.zoomShift = B.cam.back / (1 - B.cam.zoom);
  for (const e of g.enemies) {
    if (!isTg(e) || e.dead) continue;
    if (!e.tg) init(e);
    const T = e.tg; T.t += dt; e.radius = B.radius;
    // [tgdzoom] 몸을 비추는 금빛 조명 하나 (어두운 둥지 뒷벽에 묻히지 않게) — 같은 불빛을 매 프레임 이어 씀
    const Lt = B.light; T.lt ??= { x: 0, y: 0, z: 0, r: Lt.r, k: Lt.k, t: 1, life: 1 };
    Object.assign(T.lt, { x: e.x + e.facing * Lt.front[0], y: e.y + Lt.up * e.scale, z: e.z + Lt.front[1], t: 1, life: 1 });
    if (!(g.flashes ||= []).includes(T.lt)) g.flashes.push(T.lt);
    const fy = floorY(g, e.x, laneZ(e.z), e.groundY ?? 0), [lo, hi] = arena(g);
    e.x = clamp(e.x, lo, hi);
    // 격노로 넘어감
    if (GROUND.has(T.ph) && !T.raged && e.hp <= e.maxHp * B.rage.at) { T.raged = true; if (e.attack) e.endAttack(); e.doAttack('tgRoar'); }
    if (T.takeoffAt && g.time >= T.takeoffAt) { T.takeoffAt = 0; setPh(e, 'sky2'); }
    // 고통 휘청·주저앉음·추락 뒤 일어남
    if (T.ph === 'stagger' && T.t > B.pain.stagger) setPh(e, T.raged ? 'rage' : 'ground');
    if ((T.ph === 'down' && T.t > B.fall.stun) || (T.ph === 'collapse' && T.t > B.pain.collapse)) setPh(e, 'rise');
    if (T.ph === 'rise' && T.t > B.fall.rise) setPh(e, T.raged ? 'rage' : 'ground');
    if (GROUND.has(T.ph)) groundHint(g, e, dt);
    if (T.ph === 'intro') {
      const k = clamp(T.t / B.intro.dur, 0, 1), ty = fy + B.sky.y[1];
      e.y = T.y0 + (ty - T.y0) * (1 - (1 - k) ** 3); e.vy = 0; e.vx = 0; e.z = B.sky.z;
      if (k >= 1) setPh(e, 'sky');
    } else if (FLY.has(T.ph)) {
      const at = e.attack, sw = at?.def.tg === 'swoop', act = at && e.attackPhase() === 'active';
      let ty = fy + B.sky.y[0] + (B.sky.y[1] - B.sky.y[0]) * (.5 + .5 * Math.sin(g.time * .7)) + Math.sin(g.time * B.sky.flapHz * Math.PI * 2) * B.sky.bob, tz = B.sky.z;
      if (at && (at.def.tg === 'breath' || at.def.tg === 'fireball')) ty = fy + B.sky.low;
      if (sw) { if (act) { ty = fy + B.swoop.y; tz = laneZ(at.aimZ ?? e.z); } else { ty = fy + B.sky.y[1] + .6; } }
      const k = Math.min(1, dt * (sw && act ? 9 : 3));
      e.y += (ty - e.y) * k; e.z += (tz - e.z) * k; e.vy = 0; e.grounded = false;
      dropDrums(g, e, dt);
      skyHint(g, e, dt);
    } else if (T.ph === 'fall') {
      e.vy -= 32 * dt; e.y += e.vy * dt; e.z += (laneZ(-1.4) - e.z) * Math.min(1, dt * 4); e.vx = 0;
      if (e.y <= fy) {
        e.y = fy; e.vy = 0; e.grounded = true; g.shake?.(.8); g.fileSfx?.('explode', .9) || g.sfx?.('boom');
        g.debris.puff(e.x, fy + .2, e.z, [0x9a8a6a, 0x7a6c54, 0xb89a4a, 0xd6b45a], 90, 8, .3, 1.1, .5);
        for (const v of victims(g, e)) if (Math.hypot(v.x - e.x, (v.z - e.z) * 1.2) < B.fall.r) hit(g, e, v, { dmg: B.fall.dmg, knock: 7, dir: sign(v.x - e.x) || 1, zone: 'low', knockdown: true, launch: 5, otg: true, mode: 'crush', hitstop: .1, shake: .3, log: 'fallHit' });
        if (T.lastDrum === g.player || T.lastDrum?.team === 'hero') g.goreBonus(e, 'tgDrop');
        g.texts.add(e.x, e.y + 3.6 * e.scale, e.z, '추락 — 지금!', 'item');
        setPh(e, 'down');
      }
    }
    if (T.ph === 'sky2' || T.ph === 'rage') goldFalls(g, e, dt);
    // 땅에 있을 때 깊이: 길 안
    if (!FLY.has(T.ph) && T.ph !== 'fall') e.z = laneZ(e.z);
    // 날개 퍼덕임 (그리기용)
    T.flap += dt * (FLY.has(T.ph) ? B.sky.flapHz : T.ph === 'fall' ? 4 : .4) * Math.PI * 2;
    if (FLY.has(T.ph) && Math.random() < dt * 3) g.debris.puff(e.x, fy + .1, e.z + 1, [0x8a7a5a, 0x6a5c44], 3, 1.5, .18, .5, .2);   // 날갯바람 먼지
  }
  // 불덩이
  for (const b of R.balls) {
    b.t += dt; b.vy -= 14 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (g.firefx) { for (let i = 0; i < 3; i++) g.fireFx.fire(b.x + rand(-.15, .15), b.y + rand(-.15, .15), b.z + rand(-.1, .1), rand(-.4, .4), rand(.3, 1), rand(-.3, .3), rand(.18, .3), rand(.25, .45), 2, 2, rand(0, .2)); if (Math.random() < .3) { const c = rand(.14, .2); g.fireFx.smoke(b.x, b.y, b.z, 0, .6, 0, .22, rand(.8, 1.2), [c, c, c]); } }   // [firefx C] 불덩이 꼬리
    else if (Math.random() < .8) g.debris.spawn(b.x, b.y, b.z, rand(-.3, .3), rand(.2, .8), rand(-.3, .3), ...FIRE[(Math.random() * 4) | 0], .14, .35, -.3);
    if (b.t >= b.T || b.y <= b.ty) {
      b.dead = true;
      g.explode(b.tx, b.tz, B.fireball.r, B.fireball.dmg * (b.owner.power ?? 1), b.owner);
      addFire(g, b.owner, b.tx, b.tz, B.breath.burnR * 1.2, B.breath.burn, B.breath.burnDmg, B.breath.burnTick);
      log(g, 'ballBoom');
    }
  }
  R.balls = R.balls.filter(b => !b.dead);
  // 떨어지는 폭탄 드럼통 → 바닥에 닿으면 소품 드럼통
  for (const d of R.drums) {
    d.t += dt;
    if (d.t >= B.drums.warn) {
      d.dead = true;
      for (const v of g.actors) if (live(v) && !isTg(v) && Math.hypot(v.x - d.x, v.z - d.z) < B.drums.r && v.y < d.fy + 1.5) applyHit(g, v, { attacker: null, dmg: B.drums.dmg, knock: 4, dir: sign(v.x - d.x) || 1, zone: 'high', knockdown: true, hitstop: .06, shake: .15 });
      g.props.push(new Prop('barrel', d.x, d.z, d.fy)); g.shake?.(.15); g.sfx?.('clang') || g.sfx?.('crush');
      g.debris.puff(d.x, d.fy + .1, d.z, [0x8a7a5a, 0x6a5c44], 12, 2, .16, .5, .3);
      log(g, 'drum');
    }
  }
  R.drums = R.drums.filter(d => !d.dead);
  // 녹은 황금 폭포
  for (const f of R.falls) {
    f.t += dt;
    const G = B.goldfall, on = f.t > G.warn && f.t < G.warn + G.dur;
    if (on) {
      for (const v of g.actors) {
        if (!live(v) || isTg(v) || Math.hypot(v.x - f.x, (v.z - f.z) / .8) > G.r + (v.radius ?? .3) * .5) continue;
        if ((f.next.get(v) ?? -1) > g.time) continue; f.next.set(v, g.time + G.tick);
        applyHit(g, v, { attacker: f.owner, dmg: G.dmg, knock: .6, dir: sign(v.x - f.x) || 1, zone: 'high', ignite: G.ignite, hitstun: .2, hitstop: .02, shake: .04 });
        log(g, 'goldHit');
      }
      if (Math.random() < dt * 40) g.debris.spawn(f.x + rand(-.4, .4), f.fy + .1, f.z + rand(-.3, .3), rand(-2, 2), rand(1, 3), rand(-2, 2), ...GOLDC[(Math.random() * 4) | 0], .12, .5, -.5);
      if ((f.lt = (f.lt ?? 0) - dt) <= 0) { f.lt = .12; g.flashLight?.(f.x, f.fy + 1.5, f.z, { r: 4.5, k: 1.2, life: .16 }); }
    }
    if (f.t >= G.warn + G.dur) { f.dead = true; addFire(g, f.owner, f.x, f.z, G.poolR, G.pool, G.poolDmg, .35, true); }
  }
  R.falls = R.falls.filter(f => !f.dead);
  // 불바다 · 녹은 황금 웅덩이: 안에 선 몸을 태움 (용 자신은 빼고)
  for (const f of R.fires) {
    f.t -= dt; if (f.t <= 0) { f.dead = true; continue; }
    const k = Math.min(1, f.t / .6), C = f.gold ? GOLDC : FIRE;
    if (g.firefx) g.fireFx.pool(f.x, f.y, f.z, f.r, k, dt, f.gold);   // [firefx C]
    else if (Math.random() < dt * 30 * f.r * k) { const an = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * f.r, c = C[(Math.random() * 4) | 0]; g.debris.spawn(f.x + Math.cos(an) * rr, f.y + .05, f.z + Math.sin(an) * rr * .7, rand(-.2, .2), rand(1, 2.4), rand(-.2, .2), c[0], c[1], c[2], .09 + Math.random() * .1, .3 + Math.random() * .3, -.45); }
    for (const v of g.actors) {
      if (!live(v) || v.hidden || isTg(v) || v.y > f.y + .5) continue;
      if (Math.hypot(v.x - f.x, (v.z - f.z) / .7) > f.r + (v.radius ?? .3) * .5) continue;
      if ((f.next.get(v) ?? -1) > g.time) continue;
      f.next.set(v, g.time + f.tick);
      const hf = heroFire(g, f.owner, v, { attacker: f.owner, dmg: f.dmg, knock: .5, dir: sign(v.x - f.x) || 1, zone: 'low', ignite: B.breath.ignite, hitstun: .15, hitstop: .01, shake: .02 }); if (!hf) continue;
      applyHit(g, v, hf);   // [firelock]
      log(g, 'burn');
    }
  }
  R.fires = R.fires.filter(f => !f.dead);
}
// 던진 폭탄 드럼통이 하늘의 용 몸(몸통 가운데 둘레 상자)에 닿으면 폭발 + 날개 손상 — 투사체 기본 판정보다 먼저 (game.updateProjectiles 감쌈)
function barrelsVsDragon(g, dt) {
  for (const pr of g.projectiles) if (pr.tgVz && !pr.dead) pr.z += pr.tgVz * dt;   // 용을 겨눈 드럼통은 깊이(z)로도 날아감
  for (const e of g.enemies) {
    if (!isTg(e) || e.dead || !e.tg || !FLY.has(e.tg.ph)) continue;
    const c = pt(e, 'core');
    for (const pr of g.projectiles) {
      if (pr.dead || pr.kind !== 'barrel' || pr.team !== 'hero') continue;
      if (Math.abs(pr.x - c[0]) > B.sky.hitX || Math.abs(pr.z - c[2]) > B.sky.hitZ || pr.y < e.y - .5 || pr.y > c[1] + B.sky.hitY) continue;   // 높이: 발끝 ~ 몸통 위
      g.projectileEnd(pr);   // → 아래 감싼 projectileEnd가 날개 손상을 셈
      if (!FLY.has(e.tg.ph)) break;
    }
  }
}
// 공중에서 터지는 드럼통: 불꽃·연기 (바닥 폭발 판정은 projectileEnd가 그대로)
function airBurst(g, x, y, z) {
  g.debris.puff(x, y, z, [0xffb040, 0xff7020, 0xffe08a, 0x553322], 46, 7, .26, .7, .2);
  g.flashLight?.(x, y, z, { r: 7, k: 1.6, life: .35 });
}
// [tgaim] 하늘의 용을 향해 던진 드럼통은 용 몸통을 향해 위로 포물선을 그림 (2026-12-06 사용자: "용이 하늘에 떠 있고, 드럼통은 하늘위로 던져 지지 않는데 어떻게 맞는다는거지")
//  바라보는 쪽 B.sky.aim(m) 안에 하늘의 용이 있으면 — 없으면 평소처럼 앞으로 낮게
function aimBarrel(g, pr) {
  if (!pr || pr.team !== 'hero' || (pr.kind !== 'barrel' && pr.kind !== 'moto')) return;
  const dir = sign(pr.vx) || 1;
  const e = g.enemies.find(d => isTg(d) && !d.dead && d.tg && FLY.has(d.tg.ph) && (d.x - pr.x) * dir > -1 && Math.abs(d.x - pr.x) < B.sky.aim);
  if (!e) return;
  const c = pt(e, 'core'), dx = c[0] - pr.x, A = B.sky.aimT, T = clamp(Math.abs(dx) / A[2], A[0], A[1]), G = 14;   // 중력은 game.updateProjectiles의 드럼통 값
  pr.vx = dx / T; pr.vy = (c[1] - pr.y) / T + .5 * G * T; pr.tgVz = (c[2] - pr.z) / T; pr.life = Math.max(pr.life, T + .5);
  log(g, 'aimThrow');
}
function wingHit(g, e, by) {
  const T = e.tg; T.hits++; T.lastDrum = by;
  e.hp -= e.maxHp * .025;   // 날개가 찢어지는 피해 (조금)
  const p = pt(e, Math.random() < .5 ? 'wingN' : 'wingF');
  for (let i = 0; i < 3; i++) g.bleed?.(p[0] + rand(-.5, .5), p[1] + rand(0, 1), p[2], i % 2 ? 1 : -1, 40);
  g.texts.add(e.x, e.y + 4 * e.scale, e.z, `날개 ${T.hits}/${T.need}`, 'item');
  g.shake?.(.35); log(g, 'wingHit');
  if (T.hits >= T.need) setPh(e, 'fall');
}
function dropDrums(g, e, dt) {
  const T = e.tg, R = S(g), D = B.drums;
  if ((T.drumT -= dt) > 0) return;
  T.drumT = rand(...D.every);
  const [lo, hi] = arena(g), n = R.drums.length + g.props.filter(p => p.kind === 'barrel' && !p.broken && p.x > lo - 1 && p.x < hi + 1).length + g.projectiles.filter(p => p.kind === 'barrel').length + (g.player.carry?.kind === 'barrel' ? 1 : 0);
  if (n >= D.max) return;
  let x = 0; for (let k = 0; k < 6; k++) { x = rand(lo + .5, hi - .5); if (Math.abs(x - g.player.x) > 1.6 && Math.abs(x - e.x) > 1.5) break; }
  const z = laneZ(rand(-1.5, 2.5)), fy = floorY(g, x, z);
  R.drums.push({ x, z, fy, t: 0 });
}
// [tghint] 하늘 단계 안내: 시작하고 조금 뒤, 아직 못 맞혔으면 every초마다 (최대 max번) · 드럼통을 들면 머리 위 작은 글씨
function skyHint(g, e, dt) {
  const T = e.tg, H = B.hint, p = g.player;
  if (T.hintT == null) { T.hintT = H.first; T.hintN = 0; }
  if (T.hits === 0 && T.hintN < H.max && (T.hintT -= dt) <= 0) {
    T.hintT = H.every; T.hintN++;
    g.banner(IS_MOBILE ? '떨어진 드럼통을 [줍기]로 들고 점프하며 [공격]으로 던져 용을 맞혀라' : '떨어진 드럼통을 L로 들고 점프(K)하며 J로 던져 용을 맞혀라', H.dur);
    log(g, 'hint');
  }
  const c = p.carry?.kind === 'barrel';
  if (c && !T.carryTip) { T.carryTip = true; g.texts.add(p.x, p.y + 2.6, p.z, IS_MOBILE ? '용 쪽을 보고 [공격] = 던지기' : '용 쪽을 보고 J = 던지기', 'item'); }
  if (!c) T.carryTip = false;
}
// [tgghint] 땅 단계 안내: 처음 땅에 내려오면 first초 뒤부터 every초마다 한 줄씩 (한 판에 한 번씩) · 이미 아래 머리를 잘 때리면 첫 줄은 건너뜀
function groundHint(g, e, dt) {
  const T = e.tg, H = B.groundHint;
  if (T.gTip == null) { T.gTip = 0; T.gTipT = H.first; }
  if (T.gTip >= H.tips.length || (T.gTipT -= dt) > 0) return;
  if (T.gTip === 0 && (T.crotchN ?? 0) >= H.crotchSkip) T.gTip++;
  const tip = H.tips[T.gTip++];
  g.banner(tip[IS_MOBILE ? 1 : 0], H.dur);
  T.gTipT = H.every;
  log(g, 'ghint');
}
function goldFalls(g, e, dt) {
  const T = e.tg, G = B.goldfall, R = S(g);
  if ((T.goldT -= dt) > 0) return;
  T.goldT = rand(...G.every);
  const p = g.player, [lo, hi] = arena(g), x = clamp(p.x + rand(-G.near, G.near), lo, hi), z = laneZ(p.z + rand(-1.6, 1.6));
  R.falls.push({ x, z, fy: floorY(g, x, z), t: 0, next: new Map(), owner: e });
  log(g, 'goldfall');
}

// ================================================================ 그리기: 예고 · 불덩이 · 불길 · 불바다 · 황금 폭포 · 떨어지는 드럼통 · 하늘에 뜬 몸의 그림자
export function fillTgd(g, buf, n, cap) {
  const R = g.tgd; if (!R || R.stage !== g.stage) return n;
  const put = (x, y, z, size, c, k = 1) => { if (n >= cap) return; const o = n * 7; buf[o] = x; buf[o + 1] = y; buf[o + 2] = z; buf[o + 3] = size; buf[o + 4] = c[0] * k; buf[o + 5] = c[1] * k; buf[o + 6] = c[2] * k; n++; };
  const blink = Math.floor(g.time * 12) % 2 ? 1.2 : .6, tick = Math.floor(g.time * 12);
  const ring = (x, y, z, r, c, k = blink, step = 24) => { for (let i = 0; i < step; i++) { if ((i + tick) % 3 === 0) continue; const an = i / step * Math.PI * 2; put(x + Math.cos(an) * r, y, z + Math.sin(an) * r * .75, .07, c, k); } };
  // [tgwarn] 다른 보스와 같은 예고: wc(진행) = 청록·검정 깜빡(때가 가까울수록 빨리) · wline = 검은 테 두른 줄 · wring = 검은 테 두른 고리(호) — 깊이(z)는 .75배
  const Wn = B.warn, S0 = Wn.size;
  const wc = u => Math.floor(g.time * (Wn.blink[0] + u * Wn.blink[1])) % 2 === 0 ? Wn.warn : Wn.dark;
  const wline = (x0, z0, x1, z1, y, c, n, sz = S0 * 1.3) => { for (let i = 0; i <= n; i++) { const s = i / n, x = x0 + (x1 - x0) * s, z = z0 + (z1 - z0) * s; put(x, y - .01, z, sz * 1.25, Wn.dark); put(x, y, z, sz, c); } };
  const wring = (x, y, z, r, c, a0 = 0, a1 = Math.PI * 2, n = 48, sz = S0 * 1.3) => { for (let i = 0; i <= n; i++) { const an = a0 + (a1 - a0) * i / n, cx = Math.cos(an), sn = Math.sin(an) * .75; put(x + cx * (r + .1), y - .01, z + sn * (r + .1), sz * 1.1, Wn.dark); put(x + cx * r, y, z + sn * r, sz, c); } };
  for (const e of g.enemies) {
    if (!isTg(e) || e.dead || !e.tg) continue;
    const T = e.tg, fy = floorY(g, e.x, laneZ(e.z)), at = e.attack, d = at?.def, ph = at ? e.attackPhase() : null, f = e.facing;
    if (FLY.has(T.ph) || T.ph === 'fall') {   // 하늘에 뜬 몸의 그림자 (높을수록 옅고 넓게)
      const h = Math.max(0, e.y - fy), r = 2.6 + h * .15, k = clamp(1 - h / 9, .25, 1);
      for (let i = 0; i < 26; i++) { const an = i * 2.4, rr = r * Math.sqrt((i + .5) / 26); put(e.x + Math.cos(an) * rr * 1.4, fy + .02, laneZ(e.z) + Math.sin(an) * rr * .6, .22, SHADOW, k); }
    }
    if (!d || d.foe !== 'tg') continue;
    const mouths = ['mouthF', 'mouthB', 'mouthC'].filter(k => e.parts[TGD_POINTS[k][0]]?.alive).map(k => [...pt(e, k)]);
    if (d.tg === 'breath') {
      const x0 = at.x0 ?? e.x + f * e.radius * .5, z = at.aimZ ?? e.z, y = floorY(g, x0, z) + .04;
      if (ph === 'startup') { const u = clamp(at.t / d.startup, 0, 1), c = wc(u), L = B.breath.len, W = B.breath.w;   // [tgwarn] 불길이 훑을 띠 + 먼 끝에서 조여 오는 줄
        for (const sd of [-1, 1]) wline(x0, z + sd * W, x0 + f * L, z + sd * W, y, c, 40); wline(x0 + f * L, z - W, x0 + f * L, z + W, y, c, 6);
        for (let i = 1; i < 20; i++) put(x0 + f * L * i / 20, y, z, S0 * (c === Wn.warn ? 1.1 : .8), c);
        const cx = x0 + f * L * (1 - u); wline(cx, z - W, cx, z + W, y + .005, Wn.warn, 6, S0); }
      else if (ph === 'active' && at.front != null && !g.firefx) {   // 입 → 불길 앞끝까지 불줄기 + 바닥 불길
        const fx = x0 + f * at.front;
        for (const m of mouths.slice(0, 2)) for (let i = 0; i < 18; i++) { const s = i / 18, w = Math.sin(g.time * 30 + i) * .08; put(m[0] + (fx - m[0]) * s, m[1] + (y - m[1]) * s + w, m[2] + (z - m[2]) * s, .1 + s * .18, FIRE[(i + tick) % 4], 1.3); }
        for (let i = 0; i < 26; i++) { const s = i / 26, x = x0 + f * at.front * s; put(x, y + .15 + Math.abs(Math.sin(g.time * 17 + i)) * .5, z + Math.sin(i * 1.7 + g.time * 9) * B.breath.w * .7, .16, FIRE[(i + tick) % 4], 1.2); }
      }
    }
    if (d.tg === 'fan') {
      const L = B.fan.len, A = B.fan.ang, y = fy + .04;
      if (ph === 'startup') { const u = clamp(at.t / d.startup, 0, 1), c = wc(u), tA = Math.tan(A);   // [tgwarn] 부채꼴 테두리 + 바깥에서 조여 오는 호
        for (const sd of [-1, 1]) wline(e.x + f * .8, e.z + sd * .8 * tA, e.x + f * L, e.z + sd * L * tA, y, c, 24);
        wline(e.x + f * L, e.z - L * tA, e.x + f * L, e.z + L * tA, y, c, 14);
        const r = .8 + (L - .8) * (1 - u); wline(e.x + f * r, e.z - r * tA, e.x + f * r, e.z + r * tA, y + .005, Wn.warn, 10, S0); }
      else if (ph === 'active' && !g.firefx) for (const m of mouths) for (let i = 0; i < 16; i++) { const s = i / 16, an = Math.sin(g.time * 6 + i * .9 + m[2]) * A, x = m[0] + f * L * s * Math.cos(an), zz = m[2] + L * s * Math.sin(an); put(x, m[1] + (y + .3 - m[1]) * s, zz, .12 + s * .22, FIRE[(i + tick) % 4], 1.3); }
    }
    if (d.tg === 'swoop' && ph === 'startup') { const u = clamp(at.t / d.startup, 0, 1), c = wc(u), z = laneZ(at.aimZ ?? e.z), y = floorY(g, e.x, z) + .04, W = B.swoop.w * .5;   // [tgwarn] 쓸고 갈 줄(몸 폭)
      for (const sd of [-1, 1]) wline(e.x, z + sd * W, e.x + f * 16, z + sd * W, y, c, 50);
      for (let i = 1; i < 32; i++) put(e.x + f * 16 * i / 32, y, z, S0 * (c === Wn.warn ? 1.1 : .8), c); }
    if (ph === 'startup' && d.tg === 'stomp') { const u = clamp(at.t / d.startup, 0, 1), c = wc(u), cx = e.x + f * e.radius * .4;   // [tgwarn] 충격파가 닿는 끝(점프로 넘음) + 안에서 조여 오는 고리 = 남은 시간 (뮤턴트 두목 발 구르기와 같은 틀)
      wring(cx, fy + .04, e.z, B.stomp.r, c, 0, Math.PI * 2, 72, S0 * 1.5); wring(cx, fy + .045, e.z, B.stomp.r * (1 - u) + .3, Wn.warn, 0, Math.PI * 2, 40, S0); }
    if (ph === 'startup' && d.tg === 'tail') { const u = clamp(at.t / d.startup, 0, 1), c = wc(u), a0 = f > 0 ? Math.PI / 2 : -Math.PI / 2;   // [tgwarn] 뒤쪽 반원 + 조여 오는 호
      wring(e.x, fy + .04, e.z, B.tail.r, c, a0, a0 + Math.PI, 40); wring(e.x, fy + .045, e.z, B.tail.r * (1 - u) + .4, Wn.warn, a0, a0 + Math.PI, 24, S0); }
    if (ph === 'startup' && d.tg === 'bite') { const u = clamp(at.t / d.startup, 0, 1), c = wc(u), [r0, r1] = B.bite.reach, W = B.bite.w + .3, y = fy + .04;   // [tgwarn] 머리가 꽂힐 띠 + 조여 오는 줄
      for (const sd of [-1, 1]) wline(e.x + f * r0, e.z + sd * W, e.x + f * r1, e.z + sd * W, y, c, 18);
      for (const r of [r0, r1]) wline(e.x + f * r, e.z - W, e.x + f * r, e.z + W, y, c, 8);
      const cx = e.x + f * (r1 - (r1 - r0) * u); wline(cx, e.z - W, cx, e.z + W, y + .005, Wn.warn, 8, S0); }
    if (ph === 'startup' && d.tg === 'snap') {   // [snapwarn][tgwarn] 물릴 범위(앞 reach × 깊이 ±w)를 채움 + 먼 끝에서 조여 오는 줄 + 아래 머리 입에 청록 불꽃
      const u = clamp(at.t / d.startup, 0, 1), c = wc(u), L = B.snap.reach, W = B.snap.w, y = fy + .04, x0 = e.x + f * .6, x1 = e.x + f * L;
      for (const sd of [-1, 1]) wline(x0, e.z + sd * W, x1, e.z + sd * W, y, c, 24);
      for (const x of [x0, x1]) wline(x, e.z - W, x, e.z + W, y, c, 12);
      for (let i = 1; i < 12; i++) for (let j = -4; j <= 4; j++) put(x0 + (x1 - x0) * i / 12, y, e.z + j / 5 * W, S0 * (c === Wn.warn ? 1.1 : .8), c);   // 물리는 곳 채움
      const cx = x1 + (x0 - x1) * u; wline(cx, e.z - W, cx, e.z + W, y + .005, Wn.warn, 12, S0);
      if (e.parts.head?.alive) { const m = pt(e, 'mouthC'), on = c === Wn.warn; for (let i = 0; i < 8; i++) { const an = i / 8 * Math.PI * 2 + g.time * 5; put(m[0] + Math.cos(an) * .45, m[1] + Math.sin(an) * .45, m[2] + Math.sin(an * 1.3) * .3, .2, Wn.warn, on ? 1.2 : .7); } }
    }
  }
  for (const b of R.balls) {   // 불덩이 + 떨어질 자리 고리
    for (let i = 0; i < 4; i++) put(b.x - b.vx * i * .02, b.y - b.vy * i * .02, b.z - b.vz * i * .02, .22 - i * .04, FIRE[i], 1.4);
    { const u = clamp(b.t / b.T, 0, 1); wring(b.tx, b.ty + .04, b.tz, B.fireball.r * .8, wc(u), 0, Math.PI * 2, 32); wring(b.tx, b.ty + .045, b.tz, B.fireball.r * .8 * (1 - u) + .15, Wn.warn, 0, Math.PI * 2, 16, S0); }   // [tgwarn] 떨어질 자리 + 조여 오는 고리
  }
  for (const d of R.drums) {   // 떨어지는 드럼통: 바닥 그림자 + 떨어지는 통
    const k = d.t / B.drums.warn, y = d.fy + B.drums.h * (1 - k * k);
    for (let i = 0; i < 12; i++) { const an = i / 12 * Math.PI * 2; put(d.x + Math.cos(an) * .45, d.fy + .03, d.z + Math.sin(an) * .35, .08, SHADOW, .5 + k * .5); }
    ring(d.x, d.fy + .04, d.z, B.drums.r, ORANGE, blink, 18);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { const an = i / 6 * Math.PI * 2; put(d.x + Math.cos(an) * .26, y + j * .2, d.z + Math.sin(an) * .26, .14, j % 3 ? DRUM : DRUM_D); }
  }
  for (const f of R.falls) {   // 황금 폭포: 예고(바닥 고리 + 천장에서 떨어지는 방울) → 쏟아지는 황금 기둥
    const G = B.goldfall, warn = f.t < G.warn, on = !warn && f.t < G.warn + G.dur;
    if (warn) { const u = clamp(f.t / G.warn, 0, 1); wring(f.x, f.fy + .04, f.z, G.r, wc(u), 0, Math.PI * 2, 28); wring(f.x, f.fy + .045, f.z, G.r * (1 - u) + .15, Wn.warn, 0, Math.PI * 2, 16, S0); }   // [tgwarn] 쏟아질 자리 + 조여 오는 고리
    else ring(f.x, f.fy + .04, f.z, G.r, GOLDC[0], .9, 22);
    if (warn) for (let i = 0; i < 6; i++) { const yy = f.fy + 8 - ((g.time * 9 + i * 1.4) % 8); put(f.x + Math.sin(i * 2.1) * .3, yy, f.z + Math.cos(i * 1.7) * .2, .07, GOLDC[i % 4], 1.2); }
    if (on) for (let y = 0; y < 34; y++) for (let j = 0; j < 3; j++) { const an = j * 2.1 + g.time * 6 + y * .4, rr = G.r * .55 * (y < 2 ? 1.5 : 1); put(f.x + Math.cos(an) * rr * .6, f.fy + y * .26, f.z + Math.sin(an) * rr * .45, .2, GOLDC[(y + j + tick) % 4], 1.25); }
  }
  for (const f of R.fires) {   // 바닥 불씨 · 녹은 황금 웅덩이
    const k = Math.min(1, f.t / .6), C = f.gold ? GOLDC : FIRE;
    for (let i = 0; i < (f.gold ? 16 : 10); i++) { const an = i * 2.4 + f.x, rr = f.r * (.2 + .75 * ((i * .37) % 1)), fl = .6 + .4 * Math.sin(g.time * 11 + i * 1.7); put(f.x + Math.cos(an) * rr, f.y + .03, f.z + Math.sin(an) * rr * .7, f.gold ? .16 : .1, C[i % 4], fl * k * 1.2); }
  }
  return n;
}

// ================================================================ 날개 (몸통 행렬에 붙여 퍼덕임)
let WINGS = null;
export function drawTgdFx(r, g) {
  for (const e of g.enemies) {
    if (!isTg(e) || e.dead || e.remove || !e.tg) continue;
    if (Math.abs(e.x - g.camX) > g.viewHalf + 10) continue;
    WINGS ??= dragonWings(r);
    const T = e.tg, root = e.rootMatrix(M); e.partMatrix('torso', root, PM);
    const fly = FLY.has(T.ph), down = T.ph === 'down' || T.ph === 'collapse';
    const base = fly ? .25 : T.ph === 'fall' ? -.2 : down ? 1.2 : .85, amp = fly ? .55 : T.ph === 'fall' ? .5 : .06;
    const fl = Math.sin(T.flap) * amp;
    for (const [mesh, sd] of [[WINGS.near, 1], [WINGS.far, -1]]) {
      mat4.copy(WM, PM); mat4.translate(WM, -3 * H, 26 * H, sd * 9 * H);
      mat4.rotateX(WM, -sd * (base + fl) * (down ? -1 : 1));
      mat4.rotateZ(WM, fly ? .15 : .35);
      r.drawMesh(mesh, WM, e.tint() ?? undefined);   // 몸과 같은 색조(맞으면 하얗게 번쩍)
    }
  }
}

// ================================================================ 자세 (actor.pose 뒤 덧씌움 — 부위마다 자체 부드럽게 따라감)
function tgPose(e, dt) {
  const P = e.parts, g = e.game, T = e.tg; if (!T || e.dead) return;
  const t = g.time, at = e.attack, d = at?.def, ph = e.attackPhase?.(), su = d ? clamp(at.t / d.startup, 0, 1) : 0;
  const fly = FLY.has(T.ph) || T.ph === 'fall';
  const sway = Math.sin(t * 1.3), sway2 = Math.sin(t * 1.1 + 1.7);
  // 기본: 목 둘을 위·앞으로 세우고 머리는 앞을 봄, 아래 머리는 살짝 끄덕
  const W = { armF: 2.1 + sway * .08, armB: 1.6 + sway2 * .08, handF: -.85 + sway2 * .1, handB: -.5 + sway * .1, head: .05 + Math.sin(t * 2.2) * .06, torso: 0 };
  if (fly) Object.assign(W, { legF: -.7, legB: -.55, shinF: 1.1, shinB: 1.2, torso: -.08 });
  if (d?.foe === 'tg') {
    switch (d.tg) {
      case 'breath': case 'fan': if (ph === 'startup') Object.assign(W, { armF: 2.75, armB: 2.65, handF: -.4, handB: -.35, head: -.35 * su }); else Object.assign(W, { armF: d.tg === 'fan' ? 1.75 : 1.55, armB: d.tg === 'fan' ? 1.65 : 1.5, handF: -.55 + Math.sin(t * 30) * .04, handB: -.5, head: d.tg === 'fan' ? .1 : 0 }); break;
      case 'fireball': { const k = Math.floor((at.n ?? 0)) % 3; Object.assign(W, { armF: k === 1 ? 1.7 : 2.5, armB: k === 2 ? 1.7 : 2.5, handF: -.6, handB: -.6 }); break; }
      case 'swoop': Object.assign(W, { torso: -.3, armF: 1.7, armB: 1.6, handF: -.25, handB: -.2, legF: ph === 'active' ? .9 : -.6, legB: ph === 'active' ? .7 : -.5, shinF: ph === 'active' ? -.3 : 1.1, shinB: ph === 'active' ? -.2 : 1.1 }); break;
      case 'bite': if (ph === 'startup') Object.assign(W, { armF: 2.85 + Math.sin(t * 40) * .03, handF: -.3 }); else Object.assign(W, { armF: 1.25, handF: -.15 }); break;
      case 'snap': Object.assign(W, { head: ph === 'startup' ? .55 * su + Math.sin(t * 34) * .05 * su : -.25, torso: ph === 'startup' ? .1 * su : -.08 }); break;   // [snapwarn] 아래 머리를 뒤로 크게 젖히며 부르르 떪
      case 'tail': Object.assign(W, { torso: -.08, armF: 2.5, armB: 2.5 }); break;
      case 'stomp': if (ph === 'startup') Object.assign(W, { legF: 1.0 * su, shinF: -1.2 * su, torso: .14 * su, armF: 2.6, armB: 2.6 }); else Object.assign(W, { legF: .1, shinF: 0, torso: -.12 }); break;
      case 'roar': Object.assign(W, { armF: 2.95 + Math.sin(t * 25) * .05, armB: 2.9 + Math.cos(t * 23) * .05, handF: .15, handB: .1, head: .5, torso: .1 }); break;
    }
  }
  if (T.ph === 'stagger') { const j = Math.sin(t * 38) * .12; Object.assign(W, { armF: 3.0 + j, armB: 2.95 - j, handF: .4 + j, handB: .35 - j, head: -.65 + j * 2, torso: .12 }); }
  if (T.ph === 'down' || T.ph === 'collapse') Object.assign(W, { torso: -.18, armF: 1.05, armB: 1.0, handF: .55, handB: .5, head: .25, legF: .7, legB: .55, shinF: -1.1, shinB: -1.0 });
  if (T.ph === 'rise') Object.assign(W, { armF: 1.8, armB: 1.7, handF: -.4, handB: -.3 });
  // 목 둘을 깊이 방향으로 벌림 (카메라에서 위 머리 둘이 한 덩어리로 겹쳐 보이지 않게) — 앞(가까운) 목은 카메라 쪽, 뒤 목은 안쪽으로
  if (P.armF?.alive) P.armF.rx = -.38; if (P.armB?.alive) P.armB.rx = .38;
  const k = Math.min(1, dt * (d?.tg === 'bite' && ph === 'active' ? 30 : 9));
  for (const [key, v] of Object.entries(W)) {
    if (!P[key]?.alive) continue;
    const cur = T.P[key] ?? v; T.P[key] = cur + (v - cur) * k; P[key].rz = T.P[key];
  }
  if (T.ph === 'down' || T.ph === 'collapse') e.lowered = Math.min(.9, (e.lowered ?? 0) + dt * 3); else e.lowered = Math.max(0, (e.lowered ?? 0) - dt * 2);
}

// ================================================================ 피해 규칙 (game.onDamage 감쌈): 단계·맞은 자리마다 배수 + 고통
function crotchHit(v, h) {
  const a = h.attacker; if (!a || !v.parts.head.alive) return false;
  const fy = floorY(v.game, v.x, v.z, v.y);
  return sign(a.x - v.x) === v.facing && Math.abs(a.x - v.x) < B.crotch.reach && a.y < fy + B.crotch.y;
}
function tgDamage(g, v, dmg, h) {
  const T = v.tg; if (!T) return dmg;
  let mul;
  const crotch = GROUND.has(T.ph) || T.ph === 'stagger' || T.ph === 'rise' ? crotchHit(v, h) : false;
  if (FLY.has(T.ph) || T.ph === 'fall') mul = B.sky.armor;
  else if (T.ph === 'down') mul = B.fall.mul;
  else if (T.ph === 'collapse') mul = B.pain.collapseMul;
  else if (crotch) mul = B.crotch.mul;
  else mul = h.explosion ? .6 : B.armor;
  const out = dmg * mul;
  v.hp += dmg - out;
  if (crotch) {
    log(g, 'crotch'); T.crotchN = (T.crotchN ?? 0) + 1;
    const p = pt(v, 'mouthC'); g.bleed?.(p[0], p[1], p[2], sign(p[0] - h.attacker.x) || 1, 25);
    if (g.time - T.painT0 > B.pain.win) { T.painAcc = 0; T.painT0 = g.time; }
    T.painAcc += out;
    if (T.painAcc >= v.maxHp * B.pain.th && GROUND.has(T.ph)) {
      T.painAcc = 0; T.pains++;
      const col = T.pains % B.pain.collapseAt === 0;
      setPh(v, col ? 'collapse' : 'stagger');
      g.scream?.('boss', v) || g.sample?.('bruteGroan');
      g.shake?.(col ? .5 : .3);
      for (let i = 0; i < 5; i++) g.bleed?.(p[0] + rand(-.3, .3), p[1] + rand(-.2, .3), p[2], i % 2 ? 1 : -1, 50);
      g.texts.add(v.x, v.y + 3.4 * v.scale, v.z, col ? '주저앉음 — 지금!' : '고통', 'item');
      log(g, col ? 'collapse' : 'pain');
    }
  } else if (mul < .5 && !h.explosion) {   // 단단한 비늘에 튕김
    g.debris.sparks(v.x - (h.dir || 1) * .5, v.y + 1.6 * v.scale, v.z + .3, 0xffe08a, 6, 3);
    log(g, 'armored');
  }
  return out;
}

// ================================================================ 붙이기
export function installTgd(Game, Enemy) {
  const E = Enemy.prototype, fa = E.foeActive, po = E.pose, hg = E.hitGuard;
  E.foeActive = function (a, dt) { return a.def.foe === 'tg' ? tgActive(this, a, dt) : fa?.call(this, a, dt); };
  E.pose = function (dt) { po.call(this, dt); if (isTg(this)) tgPose(this, dt); };
  E.tgd = function (dt, t) { tgAI(this, dt, t); };
  E.hitGuard = function (dmg, h) { return isTg(this) || hg.call(this, dmg, h); };   // 슈퍼아머 (움찔·넘어짐 없음 — 휘청은 고통으로만)
  const G = Game.prototype, od = G.onDamage, sv = G.severPart, up = G.updateProjectiles;
  G.updateProjectiles = function (dt) { if (this.tgd) barrelsVsDragon(this, dt); return up.call(this, dt); };
  // 드럼통이 어느 판정으로 터지든(용 몸에 직접 닿아 기본 판정이 먼저 터뜨려도) 하늘의 용 몸통 둘레면 날개 손상으로 셈
  const pe = G.projectileEnd;
  G.projectileEnd = function (pr) {
    if (!pr.dead && pr.kind === 'barrel' && pr.team === 'hero' && this.tgd) {
      const e = this.enemies.find(d => isTg(d) && !d.dead && d.tg && FLY.has(d.tg.ph));
      if (e) { const c = pt(e, 'core'); if (Math.abs(pr.x - c[0]) < B.sky.hitX + .6 && Math.abs(pr.z - c[2]) < B.sky.hitZ + .6 && pr.y > e.y - 1 && pr.y < c[1] + B.sky.hitY + .6) { airBurst(this, pr.x, pr.y, pr.z); pe.call(this, pr); wingHit(this, e, pr.owner); return; } }
    }
    return pe.call(this, pr);
  };
  const sp = G.spawnProjectile;
  G.spawnProjectile = function (o) { const r = sp.call(this, o); if (this.tgd) aimBarrel(this, this.projectiles[this.projectiles.length - 1]); return r; };
  G.onDamage = function (v, dmg, h, back) { if (isTg(v) && h.attacker !== v) dmg = tgDamage(this, v, dmg, h); return od.call(this, v, dmg, h, back); };
  // 부위 절단: 위 머리 둘(handF·handB)만 잘림 — 목·다리·아래 머리는 버팀 (아래 머리는 끝까지 약점으로 남음)
  G.severPart = function (v, k, dir, h) {
    if (isTg(v) && !(k === 'handF' || k === 'handB')) { const p = v.parts[k]; if (p) p.hp = p.max; return; }
    const r = sv.call(this, v, k, dir, h);
    if (isTg(v)) { this.texts.add(v.x, v.y + 3.8 * v.scale, v.z, '머리 하나 떨어짐', 'item'); log(this, 'headOff'); }
    return r;
  };
}

// ================================================================ 무기방: Delete = 소환(하늘부터) · Shift+Delete = 땅 싸움부터 (용이 있으면 격노로)
export function labSpawnTgd(g, ground = false) {
  const L = g.lab; if (!L) return null;
  const cur = g.enemies.find(e => isTg(e) && !e.dead);
  if (ground && cur?.tg) {   // 이미 있으면: 땅 → 격노 시험
    if (!cur.tg.raged) { cur.hp = Math.min(cur.hp, cur.maxHp * B.rage.at); if (!GROUND.has(cur.tg.ph)) { cur.y = floorY(g, cur.x, laneZ(-1.4)); cur.z = laneZ(-1.4); setPh(cur, 'ground'); } }
    g.banner('무기방: 용 격노 (Shift+Delete)', 1.6); return cur;
  }
  for (const a of g.actors) if (a.team !== 'hero') { a.dead = true; a.remove = true; a.team = 'enemy'; g.releaseToken(a); }
  const R = S(g); R.balls = []; R.fires = []; R.drums = []; R.falls = [];
  L.attack = true; L.count = 0;
  const p = g.player, e = g.spawnEnemy('tg_dragon', 1);
  e.maxHp *= B.lab.hpMul; e.hp = e.maxHp; for (const k in e.parts) { e.parts[k].max *= B.lab.hpMul; e.parts[k].hp = e.parts[k].max; }
  e.x = p.x + 5; e.facing = -1; init(e);
  if (ground) { e.y = floorY(g, e.x, laneZ(-1.4)); e.z = laneZ(-1.4); e.grounded = true; setPh(e, 'ground'); }
  g.banner(ground ? '무기방: 트리플 골든 드래곤 — 땅 싸움부터 (Shift+Delete)' : '무기방: 트리플 골든 드래곤 (Delete) — 떨어지는 드럼통을 던져 맞혀라', 2.2);
  return e;
}
export { TGD_DIM };
