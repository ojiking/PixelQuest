// [rpfoes] 뮤턴트 로봇 공장(놀이공원 개조, 챕터 5 예정) 적 AI·고어 — 기획 docs/level/robotpark/index.html, 원화 docs/art/robotpark/
//  뮤턴트(ai 'rpmutant'): 주먹꾼(원투·내려찍기) · 용접공(짧은 토치 불꽃 → 불 패닉) · 거구(로봇 팔 몽둥이) · 실험체(빠르고 약함, 떼, 지그재그·덮치기)
//    · 렌치(방어 깨기) · 조종기(근처 로봇에 돌진 명령·강화, 쓰러지면 연결된 로봇이 멈춤) · 리벳총(원거리 3연사)
//  로봇(ai 'rprobot'): 해골(회전 기관총 → 가까우면 톱날) · 드릴 전차(직선 돌진, 벽에 박히면 멈춤) · 집게 드론(떠서 낚아채 들어 올림, J 연타 탈출)
//    · 말머리 거구(화염방사, 등 연료통 = 약점 → 주변 폭발) · 전갈(기수가 몰고 다님, 몸통을 돌려 꼬리 휘두르기 → 하반신 파괴, 빈 전갈은 L로 탐)
//  로봇 고어: 피 대신 검은 기름 웅덩이·나사·불꽃, 떨어진 머리는 붉은 눈이 몇 초 깜빡이다 꺼짐, 부위마다 '부품 +1'
//  하반신 파괴(공용): 사람 몸은 다리가 떨어져 나가 피를 흘리며 상반신만으로 기어다님(다시 맞으면 죽음), 다리 달린 로봇은 주저앉아 상체만 싸움
//  붙이는 법: game.js 맨 아래 installRp(Game, Enemy, Player) — 프로토타입 메서드를 감싸서 로봇·전갈·기어가기만 다르게 처리 (다른 적은 예전 그대로)
//  수치 config.js ROBOTPARK_FOES · ENEMIES.rp_*/rb_* · ATTACKS.rp* · RB_GORE, 무기방 T = 소환 순환 · Shift+T = 빈 전갈 + 하반신 시험
import { ROBOTPARK_FOES as F, RB_GORE, GORE_BONUS, LANE, ONSCREEN, LIGHT, SCORP_MATE, SCORP_UP } from './config.js';   // [scorpmate] SCORP_MATE
import { clamp, rand, sign, mat4 } from './math.js';
import { applyHit, tryHits } from './combat.js';
import { RB_POINTS, SC_TAIL, scTailMats } from './chars_robotpark.js';
import { H } from './chars_hd.js';   // [scorpanim] 꼬리 두 토막

const M = mat4.create(), PM = mat4.create(), V3 = [0, 0, 0], TA = mat4.create(), TB = mat4.create();
const live = e => e && !e.dead && !e.remove && e.alive;
const isRobot = a => !!a?.def?.robot;
const log = (g, k) => { const L = (g.rpLog ??= {}); L[k] = (L[k] || 0) + 1; };   // 테스트·확인용 횟수 (tools/tests/robotpark_foes.js)
let EnemyCls = null;
let mountable = null;   // [scorpmate] L로 올라탈 전갈 (installRp에서 채움)

// 부위 안 지점(RB_POINTS)의 월드 위치
function pt(e, key, out = V3) {
  const P = RB_POINTS[e.def?.model]?.[key];
  if (!P || !e.parts[P[0]]?.alive) { out[0] = e.x + e.facing * .5 * e.scale; out[1] = e.y + 1.1 * e.scale; out[2] = e.z + .1; return out; }
  const root = e.rootMatrix(M); e.partMatrix(P[0], root, PM);
  mat4.point(out, PM, P[1][0], P[1][1], P[1][2]);
  return out;
}
// 스테이지마다 새로: 기름 웅덩이·탄·떨어진 머리 눈·기름 뿜기
function S(g) {
  if (!g.rp || g.rp.stage !== g.stage) g.rp = { stage: g.stage, oil: [], shots: [], eyes: [], spurts: [] };
  return g.rp;
}

// ================================================================ 기름 (피 대신)
const OILC = [[.05, .044, .038], [.08, .068, .055], [.03, .027, .024], [.12, .1, .08]];
function oilDrops(g, x, y, z, dir, n) {
  for (let i = 0; i < n; i++) {
    const c = OILC[i % OILC.length];
    g.debris.spawn(x, y, z, dir * rand(.5, 3.5) + rand(-1, 1), rand(1.2, 4.5), rand(-1.4, 1.4), c[0], c[1], c[2], rand(.05, .11), rand(1.6, 2.6), 1, 0);
  }
}
function oilPool(g, x, z, amt) {
  const R = S(g), fy = g.floorAt(x, z);
  if (fy < -90) return;
  const near = R.oil.find(o => Math.hypot(o.x - x, o.z - z) < o.rt * .8 + .15 && Math.abs(o.y - fy) < .3);
  if (near) { near.rt = Math.min(F.oil.rMax, near.rt + amt * .02); return; }
  R.oil.push({ x: x + rand(-.15, .15), z: z + rand(-.1, .1), y: fy, r: .05, rt: Math.min(F.oil.rMax, .18 + amt * .02), seed: Math.random() * 6 });
  if (R.oil.length > F.oil.max) R.oil.shift();
}
// 나사·너트·쇳조각 (회색 작은 큐브)
function bolts(g, x, y, z, dir, n = F.bolts) {
  for (let i = 0; i < n; i++) { const c = i % 2 ? [.62, .62, .6] : [.42, .4, .38]; g.debris.spawn(x, y, z, dir * rand(.5, 3) + rand(-1.5, 1.5), rand(2.5, 5.5), rand(-1.5, 1.5), c[0], c[1], c[2], rand(.04, .07), rand(1.6, 2.4), 1, 0); }
  g.debris.sparks(x, y, z, 0xffd27a, 8, 4);
}
// 지금 피를 뿜는 자리가 로봇인가: 로봇 고어 처리 중 · 기름 부위 조각 바로 옆 · 가장 가까운 몸이 로봇
function oilAt(g, x, y, z) {
  if (g.rpOilNow) return true;
  for (const gb of g.gibs.list) if (gb.oil && Math.abs(gb.pos[0] - x) < .35 && Math.abs(gb.pos[2] - z) < .35 && Math.abs(gb.pos[1] - y) < .6) return true;
  let best = null, bd = 9;
  for (const a of g.actors) {
    if (a.hidden || a.remove || !a.destructible) continue;
    if (Math.abs(a.x - x) > .65 * a.scale || Math.abs(a.z - z) > .55) continue;
    const top = a.y + (a.model.height ?? 1.8) * a.scale + .3;
    if (y < a.y - .3 || y > top) continue;
    const d = Math.abs(a.x - x) + Math.abs(a.z - z) * .7;
    if (d < bd) { bd = d; best = a; }
  }
  return isRobot(best);
}
// game.bleed 대신 (로봇이면 true)
function rpBleed(g, x, y, z, dir, n) {
  if (!oilAt(g, x, y, z)) return false;
  oilDrops(g, x, y, z, dir, Math.ceil(n * .6));
  if (n >= 6) { g.debris.sparks(x, y, z, 0xffd27a, Math.min(10, n >> 2), 3); oilPool(g, x + dir * rand(.1, .5), z, n); }
  else if (Math.random() < .3) oilPool(g, x, z, n);
  return true;
}
// 로봇 고어 처리를 감쌈: 그 사이의 '피'는 모두 기름 · 새로 생긴 부위 조각은 기름 표시(떨어진 머리 = 눈 깜빡임) · 피 뿜기 → 기름 뿜기
function withOil(e, f) {
  const g = e.game, prev = g.rpOilNow, n0 = g.gibs.list.length, deb = g.debris, burst = deb.burst;
  if (prev) return f();   // 이미 감싼 안쪽 (게임 처치 → 몸 부서짐): 바깥에서 한 번만 정리
  g.rpOilNow = e;
  deb.burst = (v, m, o = {}) => burst.call(deb, v, m, { ...o, bloodFrac: 0 });
  let out;
  try { out = f(); } finally {
    delete deb.burst; if (deb.burst !== burst) deb.burst = burst;
    g.rpOilNow = null;
  }
  const R = S(g);
  for (let i = n0; i < g.gibs.list.length; i++) {
    const gb = g.gibs.list[i]; gb.oil = true;
    if (gb.part === 'head' || gb.part === 'upper') R.eyes.push({ gib: gb, t: 0, model: e.def.model });
    bolts(g, gb.pos[0], gb.pos[1], gb.pos[2], Math.sign(gb.vel?.[0] || 1));
    log(g, 'robotPart');
  }
  const sp = g.gibs.spurts;
  for (let i = sp.length - 1; i >= 0; i--) if (sp[i].actor === e) { R.spurts.push({ e, part: sp[i].part, t: sp[i].t * 1.4 }); sp.splice(i, 1); }
  return out;
}

// ================================================================ 하반신 파괴 (전갈 꼬리 — 공용)
// 사람 몸: 허리 아래(다리 둘)가 통째로 떨어져 나감 → 피를 흘리며 상반신만으로 팔로 기어다님(약한 할퀴기, 다시 맞으면 죽음)
// 다리 달린 로봇: 다리가 부서져 그 자리에 주저앉음(이동 불가, 상체로 공격) · 다리 없는 로봇(드릴·드론): 크게 파손
export function lowerBreak(g, v, dir, byHero) {
  if (!v || v.dead || v.remove || v.isBoss || !v.destructible || v.team === 'hero') return false;
  const L = F.lower;
  if (v.rpSaddle) unseat(v, dir);
  if (v.model.crawl || !v.parts?.legF) { if (v.hp > 0) g.kill(v, { dir, knock: 3, bisect: 1, attacker: byHero ? g.player : null, strong: true, mode: 'cut' }); return true; }   // 네 발 몸(인간돼지)·관객 등: 그냥 두 동강
  const legs = v.legOK('F') || v.legOK('B');
  if (isRobot(v) && (v.def.noLegs || !legs)) {   // 다리 없는 로봇: 크게 파손
    withOil(v, () => { const p = pt(v, 'eye'); oilDrops(g, v.x, v.y + .6 * v.scale, v.z, dir, 16); oilPool(g, v.x, v.z, 20); bolts(g, p[0], p[1] - .3, p[2], dir, 8); });
    v.hp -= L.robotDmg; v.flash = .12;
    if (v.hp <= 0) g.kill(v, { dir, knock: 4, attacker: byHero ? g.player : null, strong: true, mode: 'crush' });
    if (byHero) g.goreBonus(v, 'lower');
    log(g, 'lowerRobotNoLegs');
    return true;
  }
  if (!legs) return false;
  const work = () => {
    const root = v.rootMatrix(M);
    const lower = v.groups(root, ['legF', 'legB']).flatMap(x => x.list);
    v.partMatrix('torso', root, PM);
    const wx = PM[12], wy = PM[13], wz = PM[14];
    for (const k of ['legF', 'shinF', 'legB', 'shinB']) { const p = v.parts[k]; p.alive = false; p.rz = 0; p.rx = 0; }
    if (lower.length) g.gibs.spawnGroup(lower, [dir * 1.6, 2.4, rand(-.4, .4)], 'lower', .3);
    g.bleed(wx, wy, wz, dir, 50);
    g.bleed(wx, wy + .1, wz, -dir, 20);
    g.gibs.spurt(v, 'torso', L.spurt);
  };
  if (isRobot(v)) withOil(v, work); else work();
  v.interrupt?.();
  if (isRobot(v)) { v.rpSat = true; v.liftOff(); v.vy = 2; v.setState('hurt'); v.hitstun = .45; g.sfx?.('crush'); log(g, 'robotSat'); }
  else {
    v.rpCrawl = true; v.hp = Math.min(v.hp, L.hp); v.liftOff(); v.vy = 2.5; v.vx = -dir * .5; v.setState('hurt'); v.hitstun = .5;
    v.weapon && g.dropWeapon(v);
    g.scream?.('sever', v); g.sfx?.('splat'); log(g, 'crawler');
  }
  g.run && (g.run.severs++, g.stat?.('severs'));
  if (byHero) g.goreBonus(v, 'lower');
  return true;
}

// ================================================================ 전갈 로봇: 기수·빈 전갈·주인공 탑승
function seatPos(s) {
  const Sc = F.scorpion, k = s.scale;
  return [s.x + s.facing * Sc.seat[0] * k, s.y + (Sc.seat[1] - (s.lowered || 0) + (s.hopLift || 0)) * k, s.z + .02];   // [scorpanim] hopLift: 꼬리 예고 때 웅크린 만큼 같이 내려앉음
}
function seat(a, s) {
  const [x, y, z] = seatPos(s);
  a.x = x; a.y = y; a.z = z; a.vx = a.vy = a.vz = 0; a.facing = s.facing; a.spin = s.spin; a.grounded = false; a.floor = s.floor; a.groundY = s.groundY;
}
function unseat(r, dir = 0) {
  const s = r.rpSaddle;
  r.rpSaddle = null; r.seated = null; r.spin = 0; r.rpKnockOff = null;
  if (s && !s.dead) { s.rpRider = null; emptyScorp(s); }
  r.liftOff(); r.vx = (dir || -r.facing) * 3; r.vy = 4.5; r.grounded = false;
  if (!r.dead && r.state !== 'down') { r.setState('hurt'); r.hitstun = .45; }
}
function emptyScorp(s) {
  if (s.rpEmpty || s.dead || s.rpMate) return;   // [scorpmate] 동료 전갈은 빈 전갈이 되지 않음
  s.rpEmpty = true; s.interrupt(); s.team = 'neutral'; s.neutral = false; s.setState('idle'); s.vx = s.vz = 0;
  s.game.releaseToken(s);
  s.game.texts.add(s.x, s.y + 1.7, s.z, '빈 전갈 — L로 탑승', 'item');
  log(s.game, 'scorpEmpty');
}
export function mountScorp(g, p, s) {
  s.rpEmpty = false; s.rpRidden = p; s.team = 'hero'; s.interrupt(); s.setState('idle'); s.rpHeroAcc = 0; s.rpThrowOff = null; s.rpClaim = null;
  p.rpRide = s; p.seated = 'rp'; p.interrupt?.(); p.state = 'idle';
  if (p.carry) g.dropCarry(p);
  seat(p, s);
  g.debris.sparks(s.x, s.y + .9, s.z + .2, 0xfff3a0, 12, 3); g.sfx?.('clang');
  if (!s.rpStolen) { s.rpStolen = true; g.goreBonus(s, 'steal'); }
  if (!s.rpMate) g.scorpUnlock?.(s);   // [scorpmate] 빈 전갈에 처음 올라탐 → 동료 전갈 영구 해금 (scorp_mate.js)
  log(g, 'mount');
}
export function dismountScorp(g, p, broke = false) {
  const s = p.rpRide;
  p.rpRide = null; p.seated = null; p.spin = 0; p.invuln = Math.max(p.invuln, F.scorpion.ride.invuln); p.rpJumpMountT = p.game?.time + 1.0;   // [scorpride] 막 내린 직후엔 점프 올라타기 안 함 (내릴 때 튀어 오른 몸이 도로 내려앉음)
  p.liftOff(); p.vy = broke ? 6 : 4; p.vx = -p.facing * (broke ? 3 : 1.5); p.grounded = false; p.setState('jump');
  if (s?.rpMate) { s.rpRidden = null; s.team = 'hero'; s.rpEmpty = false; s.spin = 0; if (s.state !== 'ko') { s.interrupt(); s.setState('idle'); } }   // [scorpmate] 동료 전갈: 내리면 다시 동료 (부서져도 펄리수처럼 다운 → 자가 수리)
  else if (s) { s.rpRidden = null; if (!s.dead) { s.rpEmpty = false; s.team = 'neutral'; s.rpEmpty = true; s.setState('idle'); } else s.team = 'enemy'; }
  log(g, broke ? 'scorpBroke' : 'dismount');
}
// [scorpmate] 동료 전갈 내리기 (스테이지 이동·무기방 바꾸기·다운): 튕기지 않고 그 자리에
export function quietDismount(g, p) {
  const s = p.rpRide;
  if (!s) return;
  if (!s.rpMate) return dismountScorp(g, p);
  p.rpRide = null; p.seated = null; p.spin = 0;
  s.rpRidden = null; s.team = 'hero'; s.rpEmpty = false; s.spin = 0;
}
function nearestEmpty(g, p) {
  let best = null, bd = F.scorpion.mount;
  for (const a of g.actors) if ((a.rpEmpty || (a.rpMate && a.alive && !a.hidden && !a.rpRidden && !g.rescuePending)) && !a.dead && !a.remove) {   /* [scorpmate] 동료 전갈도 L로 올라탐 */ const d = Math.hypot(a.x - p.x, (a.z - p.z) * 1.4); if (d < bd) { bd = d; best = a; } }
  return best;
}
// [scorpride] 주인공이 탄 전갈에서 굴러떨어짐 (전갈은 빈 채로 남아 뮤턴트가 되찾을 수 있음 — 동료 전갈은 다시 동료)
function throwOffHero(g, p, dir) {
  const Sc = F.scorpion;
  dismountScorp(g, p);
  p.invuln = 0;
  applyHit(g, p, { attacker: null, dmg: Sc.throwDmg, dir, knock: Sc.throwKnock, launch: Sc.throwLaunch, knockdown: true, zone: 'mid', hitstop: .08, shake: .2 });
  g.texts.add(p.x, p.y + 2, p.z, '낙마', 'item');
  log(g, 'thrownOff');
}
// [scorpride] 빈 전갈 되찾기: 뮤턴트가 빈 전갈을 보면 달려가 올라탐 (true = 이번 생각은 이걸로 끝)
function seekScorp(e, dt) {
  const g = e.game, St = F.scorpion.steal;
  if (e.isBoss || e.rpSaddle || e.rpCrawl || e.dead) return false;
  let s = e.rpSeek;
  if (s && (!s.rpEmpty || s.dead || s.remove || s.rpRidden || s.rpClaim !== e)) { if (s.rpClaim === e) s.rpClaim = null; s = e.rpSeek = null; e.rpSeekCd = rand(...St.cd); }
  if (!s) {
    e.rpSeekCd = (e.rpSeekCd ?? rand(...St.cd)) - dt;
    if (e.rpSeekCd > 0) return false;
    e.rpSeekCd = rand(...St.cd);
    if (Math.random() > St.chance) return false;
    let bd = St.range;
    for (const a of g.actors) if (a.rpEmpty && !a.rpMate && !a.dead && !a.remove && (!a.rpClaim || a.rpClaim.dead || a.rpClaim.remove)) { const d = Math.hypot(a.x - e.x, a.z - e.z); if (d < bd) { bd = d; s = a; } }
    if (!s) return false;
    s.rpClaim = e; e.rpSeek = s;
  }
  const dx = s.x - e.x, dz = s.z - e.z, d = Math.hypot(dx, dz);
  if (d < .7) {   // 올라탐
    e.rpSeek = null; s.rpClaim = null; s.rpEmpty = false; s.team = 'enemy'; s.interrupt?.(); s.setState('idle'); s.cool = 1.2;
    e.interrupt?.(); e.rpSaddle = s; e.seated = 'rp'; e.rpHitAcc = 0; s.rpRider = e; seat(e, s);
    g.debris.sparks(s.x, s.y + .9, s.z + .2, 0xfff3a0, 8, 2.5); g.sfx?.('clang');
    g.texts.add(s.x, s.y + 2, s.z, '전갈을 되찾음', 'item');
    log(g, 'scorpStolen');
    return true;
  }
  const v = (e.def.speed ?? 2.4) * St.speed;
  e.vx = dx / d * v; e.vz = dz / d * v * .8; e.facing = dx > 0 ? 1 : -1; e.state = 'walk'; e.walkPhase += dt * 12;
  return true;
}
// 주인공이 탄 전갈: 이동 = 전갈, J = 꼬리 휘두르기, L = 내리기 (전갈 체력이 다 되면 부서지며 떨어짐)
export function rideUpdate(s, dt) {   // [scorpmate] export
  const g = s.game, inp = g.input, R = F.scorpion.ride, p = s.rpRidden;
  if (!p || p.rpRide !== s) { s.rpRidden = null; emptyScorp(s); return; }
  s.physics(dt);
  if (s.updateCommon(dt)) { s.pose(dt); return; }
  if (s.state === 'attack') { s.updateAttack(dt); const kp = s.attack?.def?.keep ?? .8; s.vx *= kp; s.vz *= .8; s.pose(dt); return; }   // [scorpup] 돌진 집게 Lv3: 들이받는 동안 속도 유지
  const mx = inp.axisX(), mz = inp.axisZ(), can = s.legCount() > 0 ? 1 : 0;
  // [scorpride] 대쉬 · 대쉬 공격 · 점프 (2026-12-04 사용자 "점프 공격은 못하더라도 대쉬 공격은 가능해야해")
  s.rpDashCd = (s.rpDashCd ?? 0) - dt; s.rpDashWin = (s.rpDashWin ?? 0) - dt;
  const tap = p.doubleTap?.(inp) ?? 0, wantDash = inp.pressed('KeyI') || tap !== 0;
  if (s.rpDashT > 0) {   // 질주 중: 방향 고정, 앞뒤(z)만 살짝
    s.rpDashT -= dt; s.vx = s.rpDashDir * R.dashSpeed * can; s.vz = mz * R.zspeed * .4 * can; s.walkPhase += dt * 24;
    if (Math.random() < dt * 30) g.debris.puff(s.x - s.rpDashDir * .6, s.y + .1, s.z, [0xd8d0c0, 0xb8b0a0], 1, .8, .1, .25, -0.3);
    if (s.rpDashT <= 0) s.rpDashWin = R.dashAtkWindow;
    if (inp.pressed('KeyJ')) { s.rpDashT = 0; s.startAttack(s.dashAtk || 'rpScDash'); log(g, 'scDashAtk'); }   // [scorpup] 돌진 집게 단계별 대쉬 공격
    s.state = 'walk'; s.pose(dt); return;
  }
  const air = !s.grounded && s.y - (s.groundY ?? s.floor ?? 0) > .12;   // 실제로 떠 있을 때만 공중 (동료 전갈은 서 있어도 grounded가 잠깐 꺼질 때가 있음)
  if (air) {   // 공중: 이동만 (점프 공격 없음)
    s.vx = mx * R.speed * R.airCtl * can; s.vz = mz * R.zspeed * R.airCtl * can; if (mx) s.facing = mx > 0 ? 1 : -1;
    s.state = 'idle'; s.pose(dt); return;
  }
  s.vx = mx * R.speed * can; s.vz = mz * R.zspeed * can;
  if (mx) s.facing = mx > 0 ? 1 : -1;
  const moving = !!(s.vx || s.vz);
  s.state = moving ? 'walk' : 'idle'; if (moving) s.walkPhase += dt * 12;
  if (wantDash && s.rpDashCd <= 0 && can) {
    s.rpDashDir = tap || (mx ? Math.sign(mx) : s.facing); s.facing = s.rpDashDir; s.rpDashT = R.dashTime; s.rpDashCd = R.dashCd;
    g.sfx?.('dash'); g.debris.puff(s.x - s.rpDashDir * .6, s.y + .15, s.z, [0xd8d0c0, 0xb8b0a0], 8, 1.4, .12, .3, -0.3); log(g, 'scDash');
  } else if (inp.pressed('KeyK') && can) {
    s.vy = R.jump; s.grounded = false; g.sfx?.('jump'); log(g, 'scJump');
  } else if (inp.pressed('KeyJ')) s.startAttack(s.rpDashWin > 0 ? s.dashAtk || 'rpScDash' : 'rpTailP');
  const b = g.screenBounds?.(s); if (b) s.x = clamp(s.x, b[0], Math.min(b[1], g.stage.L - 1));
  s.pose(dt);
}
// 안장 위 기수: 큰 한 방(dropHit)·넘어뜨리기를 맞으면 떨어짐, 작은 건 움찔만
function riderUpdate(e, dt) {
  const s = e.rpSaddle;
  if (!live(s) || s.rpRidden || s.rpEmpty) { unseat(e, -e.facing); return false; }
  if (e.dead || e.rpKnockOff != null || e.state === 'down' || e.state === 'dying') { unseat(e, e.rpKnockOff ?? -e.facing); return false; }
  if (e.state === 'hurt' && e.st > .2) e.setState('idle');
  if (e.state !== 'hurt') e.state = 'idle';
  if (e.flash > 0) e.flash -= dt;
  if (e.invuln > 0) e.invuln -= dt;
  e.updateBurn?.(dt);
  seat(e, s);
  e.pose(dt); riderSwing(e, s);
  return true;
}
function emptyUpdate(s, dt) {
  s.physics(dt);
  if (!s.updateCommon(dt)) { s.vx *= .8; s.vz *= .8; s.state = 'idle'; }
  if (Math.random() < dt * 1.5) { const p = pt(s, 'eye'); s.game.debris.sparks(p[0], p[1], p[2] + .1, 0xff6a50, 1, 1); }
  s.pose(dt);
}

// ================================================================ 하반신 없이 기어다님 (rpCrawl)
function crawlUpdate(e, dt) {
  const g = e.game, L = F.lower;
  e.physics(dt);
  if (e.updateCommon(dt)) { e.pose(dt); return; }
  if (e.state === 'attack') { e.updateAttack(dt); e.pose(dt); return; }
  e.cool -= dt;
  const t = g.pickTarget(e);
  e.wantMove = false;
  if (t && t.alive) {
    e.face(t);
    const dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z);
    if (dx < .95 && dz < .4 && e.cool <= 0 && e.hasArms()) { e.startAttack('rpCrawlBite'); e.cool = rand(...L.bite); }
    else if (e.hasArms()) e.moveToward(t.x - sign(t.x - e.x) * .75, t.z, L.speed / Math.max(.05, e.legFactor()));
    else { e.vx *= .8; e.vz *= .8; }
  } else { e.vx *= .8; e.vz *= .8; }
  const moving = Math.abs(e.vx) + Math.abs(e.vz) > .05;
  e.state = 'walk'; if (moving) e.walkPhase += dt * 7;
  if (moving && (e.rpTrail = (e.rpTrail ?? 0) - dt) <= 0) { e.rpTrail = L.trail; const fx = e.x - e.facing * .25, fy = e.floor ?? e.y; g.bleed(fx, fy + .06, e.z, -e.facing, 2); g.stains?.add(fx, fy, e.z, 1, 1, L.smear); }   // 끌린 자리에 핏자국
  e.screenLeash?.(dt, false);
  e.pose(dt);
}

// ================================================================ 뮤턴트 AI
function meleeMove(e, t, near = 1) {   // 보통 졸개처럼 차례(token)를 받아 다가감 (공격은 따로)
  const keep = e.cool; e.cool = 1; e.brawler(0, t); e.cool = keep;
  const tok = e.tokenTarget === t;
  const dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z);
  return !!tok && dx < (1.25 * near) * e.scale + .15 && dz < .4 && e.cool <= 0;
}
function keepAway(e, t, B) {   // 거리를 두는 적 (조종기·리벳총): 개체마다 선호 거리가 다름
  const side = e.x < t.x ? -1 : 1, dx = Math.abs(t.x - e.x);
  const pref = B.keep[0] + (e.slot + 1) / 2 * (B.keep[1] - B.keep[0]);
  let tx = t.x + side * pref, sp = e.def.speed;
  if (dx < B.back) { tx = e.x + side * 3; sp *= 1.25; }
  const tz = e.inLane(t.z + e.slot * .5);
  e.moveToward(e.inScreen(tx, 1.2, tz), tz, sp);
  e.face(t);
}
function boosted(e) { return e.rpBoostT > 0 ? F.remote.boostSpeed : 1; }

const MUT = {
  brawler(e, t) {
    const B = F.brawler;
    if (meleeMove(e, t)) {
      if (e.rpCombo) { e.doAttack('rpHook'); e.rpCombo = false; e.cool = rand(...B.cool); }
      else if (Math.random() < B.poundP) { e.doAttack('rpPound'); e.cool = rand(...B.cool) + .4; }
      else { e.doAttack('rpJab'); if (Math.random() < B.combo) { e.rpCombo = true; e.cool = .12; } else e.cool = rand(...B.cool); }
    }
  },
  welder(e, t) {
    const B = F.welder;
    if (meleeMove(e, t, 1.3)) { e.doAttack(Math.random() < B.torchP && e.hasArms() ? 'rpTorch' : 'ePunch'); e.cool = rand(...B.cool); }
  },
  brute(e, t) {
    const B = F.brute;
    if (meleeMove(e, t, 1.5)) { e.doAttack(Math.random() < B.sweepP ? 'rpSweep' : 'rpClub'); e.cool = rand(...B.cool); }
  },
  skinny(e, t) {   // 빠르고 약함: 지그재그로 파고들어 할퀴고 깡충 물러남, 가끔 멀리서 덮침
    const B = F.skinny, g = e.game, dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z);
    if (e.rpBackT > 0) { e.moveToward(e.x + sign(e.x - t.x) * 2, e.z, e.def.speed); e.face(t); return; }
    if (e.cool <= 0 && dx > B.leap[0] && dx < B.leap[1] && dz < .45 && e.legCount() === 2 && Math.random() < B.leapP && e.onScreen(.6)) { e.face(t); e.doAttack('rpLeap'); e.cool = rand(...B.cool) + .4; return; }
    if (dx < 1.05 * e.scale && dz < .4 && e.cool <= 0) { e.face(t); e.doAttack('rpClaw'); e.cool = rand(...B.cool); e.rpBackT = B.back; return; }
    const zig = Math.sin(g.time * 5 + e.slot * 3) * .7;
    e.moveToward(e.inScreen(t.x + sign(e.x - t.x) * .8, .6), e.inLane(t.z + (dx > 1.6 ? zig : 0)), e.def.speed);
    e.face(t);
  },
  wrench(e, t) {
    const B = F.wrench;
    if (meleeMove(e, t, 1.4)) { e.doAttack(Math.random() < B.sideP ? 'rpWrenchH' : 'rpWrench'); e.cool = rand(...B.cool); }
  },
  remote(e, t) {   // 근처 로봇이 있으면 안테나 명령, 몰리면 주먹
    const B = F.remote, g = e.game, dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z);
    e.rpCmdCd = (e.rpCmdCd ?? rand(...B.first));
    if (e.cool <= 0 && dx < 1.25 && dz < .45) { e.face(t); e.doAttack('ePunch'); e.cool = rand(1.1, 1.6); return; }
    if (e.cool <= 0 && e.rpCmdCd <= 0 && g.enemies.some(r => isRobot(r) && live(r) && Math.abs(r.x - e.x) < B.range)) { e.face(t); e.doAttack('rpCommand'); e.rpCmdCd = rand(...B.cd); e.cool = .6; return; }
    keepAway(e, t, B);
  },
  riveter(e, t) {
    const B = F.riveter, dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z);
    e.rpGunCd = (e.rpGunCd ?? rand(...B.first));
    if (e.cool <= 0 && dx < 1.25 && dz < .45) { e.face(t); e.doAttack('ePunch'); e.cool = rand(1.1, 1.6); return; }
    if (e.cool <= 0 && e.rpGunCd <= 0 && dz < .55 && dx < B.range && e.onScreen(ONSCREEN.aiMargin) && e.hasArms()) { e.face(t); e.doAttack('rpRivet'); e.rpGunCd = rand(...B.cd); e.cool = .5; return; }
    keepAway(e, t, B);
  },
};

// ================================================================ 로봇 AI
const BOT = {
  skull(e, t, sat) {
    const B = F.skull, dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z);
    e.face(t);
    if (dx < B.saw * e.scale && dz < .45) { if (e.cool <= 0) { e.doAttack('rpSaw'); e.cool = rand(.8, 1.3); } else { e.vx *= .5; e.vz *= .5; } return; }   // 붙으면 물러나지 않고 톱날
    if (e.cool <= 0 && (e.rpGunCd <= 0 || e.rpOrder) && dz < .6 && dx < 9 && e.onScreen(ONSCREEN.aiMargin) && e.parts.handF.alive) { e.doAttack('rpGatling'); e.rpGunCd = rand(...B.cd); e.rpOrder = false; e.cool = .5; return; }
    if (sat) return;
    const side = e.x < t.x ? -1 : 1, pref = B.keep[0] + (e.slot + 1) / 2 * (B.keep[1] - B.keep[0]);
    const tz = e.inLane(t.z + e.slot * .35);
    e.moveToward(e.inScreen(t.x + side * (e.parts.handF.alive ? pref : 1.1), 1), tz, e.def.speed * boosted(e));
  },
  drill(e, t) {
    const B = F.drill, R = B.ram, dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z);
    e.face(t);
    if (e.cool <= 0 && dx < B.jab * e.scale && dz < .45) { e.doAttack('rpDrillJab'); e.cool = rand(.9, 1.4); return; }
    if (e.cool <= 0 && (e.rpRamCd <= 0 || e.rpOrder) && dx > R.min && dx < R.max && dz < R.dz && e.onScreen(.5)) { e.doAttack('rpDrillRam'); e.rpRamCd = rand(...R.cd); e.rpOrder = false; e.cool = .5; return; }
    const side = e.x < t.x ? -1 : 1;
    e.moveToward(e.inScreen(t.x + side * (e.rpRamCd < 1 ? 4.5 : 1.3), 1), e.inLane(t.z), e.def.speed * boosted(e));   // 돌진 준비가 되면 물러나 라인을 맞춤
  },
  drone(e, t) {
    const B = F.drone, N = B.snatch, dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z), g = e.game;
    e.face(t);
    const grabbable = t === g.player || t === g.bot;
    if (e.cool <= 0 && (e.rpSnCd <= 0 || e.rpOrder) && grabbable && dx < N.range && t.state !== 'down' && !t.rpHeldBy && !t.rpRide && e.onScreen(.6) && e.parts.legF.alive) { e.doAttack('rpSnatch'); e.rpSnCd = rand(...N.cd); e.rpOrder = false; e.cool = .8; return; }
    if (e.cool <= 0 && dx < B.peck + .2 && dz < .45) { e.doAttack('rpPeck'); e.cool = rand(.9, 1.4); return; }
    const side = e.x < t.x ? -1 : 1;
    e.moveToward(e.inScreen(t.x + side * (e.rpSnCd < 1.2 ? 2.6 : 1.1), .8), e.inLane(t.z + Math.sin(g.time * 1.7 + e.slot * 4) * .5), e.def.speed * boosted(e));
  },
  horse(e, t, sat) {
    const B = F.horse, dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z);
    e.face(t);
    if (e.cool <= 0 && dx < B.pinch * e.scale && dz < .45 && Math.random() < .45) { e.doAttack('rpPinch'); e.cool = rand(1.2, 1.8); return; }
    if (e.cool <= 0 && (e.rpFlCd <= 0 || e.rpOrder) && dx < B.flame.range * e.scale && dz < .5 && e.parts.handF.alive) { e.doAttack('rpFlame'); e.rpFlCd = rand(...B.cd); e.rpOrder = false; e.cool = .5; return; }
    if (sat) return;
    const side = e.x < t.x ? -1 : 1, pref = e.parts.handF.alive ? B.keep[0] + (e.slot + 1) / 2 * (B.keep[1] - B.keep[0]) : 1.3;
    e.moveToward(e.inScreen(t.x + side * pref, 1.2), e.inLane(t.z), e.def.speed * boosted(e));
  },
  scorpion(e, t, sat) {
    const B = F.scorpion, dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z), d = Math.hypot(dx, dz * 1.3);
    e.face(t);
    if (e.cool <= 0 && (e.rpTailCd <= 0 || e.rpOrder) && d < B.near * e.scale) { e.doAttack('rpTail'); e.rpTailCd = rand(...B.cd); e.rpOrder = false; e.cool = .6; return; }
    if (e.cool <= 0 && dx < B.pinch * e.scale && dz < .45) { e.doAttack('rpScPinch'); e.cool = rand(...B.pinchCd); return; }
    if (sat) return;
    const side = e.x < t.x ? -1 : 1;
    e.moveToward(e.inScreen(t.x + side * (e.rpTailCd < .8 ? 1.4 : 1.8), 1.2), e.inLane(t.z), e.def.speed * boosted(e));
  },
};
const CDS = { skull: 'rpGunCd', drill: 'rpRamCd', drone: 'rpSnCd', horse: 'rpFlCd', scorpion: 'rpTailCd' };
const FIRST = { skull: F.skull.first, drill: F.drill.ram.first, drone: F.drone.snatch.first, horse: F.horse.first, scorpion: F.scorpion.first };

// ================================================================ 공격 진행 (actor.js activeFrame → foeActive)
function fireShot(g, e, kind, B, tip) {
  const dir = e.facing;
  S(g).shots.push({ kind, x: tip[0], y: tip[1], z: e.z + .05,   // 판정 깊이는 쏜 몸의 라인 (총구는 화면상 비스듬해서 깊이가 어긋남)
    vx: dir * B.speed, vz: kind === 'bullet' ? rand(-B.spread, B.spread) : 0, life: B.life, owner: e, team: e.team, dmg: B.dmg * (e.power ?? 1), knock: B.knock });
  g.debris.sparks(tip[0] + dir * .1, tip[1], tip[2], kind === 'bullet' ? 0xfff0a0 : 0xffd27a, kind === 'bullet' ? 3 : 5, 2.5);
  if (kind === 'rivet' || Math.random() < .35) g.flashLight?.(tip[0] + dir * .2, tip[1], tip[2], LIGHT.muzzle);
  if (!g.gunSfx?.(kind === 'rivet' ? 'rivet' : 'mg', { x: tip[0], owner: e }) && (kind === 'rivet' || Math.random() < .3)) g.sfx?.('clang');   // [gunsfx] 총소리 (config.js GUN_SFX, 예전 모드면 쇳소리 '쨍')
}
function flameTick(g, e, a, dt, key, B) {
  const tip = pt(e, key), dir = e.facing;
  g.flameSpray(tip, dir, dt * (key === 'nozzle' && e.def.model === 'mt_welder' ? .45 : 1));
  a.tickT = (a.tickT ?? 0) - dt;
  if (a.tickT > 0) return;
  a.tickT = B.tick;
  tryHits(g, e, { def: { range: [.1, B.range / e.scale], depth: B.depth, dmg: B.dmg, knock: .3, zone: 'all', hitstun: .14, ignite: B.ignite, hitstop: 0 }, hit: new Set() });
}
function rpActive(e, a, dt) {
  const d = a.def, g = e.game;
  switch (d.rp) {
    case 'torch': flameTick(g, e, a, dt, 'nozzle', F.welder.torch); return true;
    case 'flame': flameTick(g, e, a, dt, 'nozzle', F.horse.flame); return true;
    case 'command': {   // 안테나: 근처 로봇에게 돌진 명령 + 강화 (연결 — 조종기가 쓰러지면 멈춤)
      if (a.spawned) return true;
      a.spawned = true;
      const B = F.remote, tip = pt(e, 'antenna');
      g.debris.sparks(tip[0], tip[1], tip[2], 0x9fe8ff, 14, 3); g.sfx?.('clang');
      for (const r of g.enemies) {
        if (!isRobot(r) || !live(r) || Math.hypot(r.x - e.x, r.z - e.z) > B.link) continue;
        r.rpLink = e; r.rpBoostT = B.boost; r.rpOrder = true; r.cool = Math.min(r.cool, .15);
        const p = pt(r, 'eye'); g.debris.sparks(p[0], p[1], p[2] + .1, 0x9fe8ff, 8, 2);
        log(g, 'order');
      }
      return true;
    }
    case 'rivet': case 'gatling': {
      const B = d.rp === 'rivet' ? F.riveter : F.skull, n = d.rp === 'rivet' ? B.n : 99;
      a.n ??= 0; a.gapT = (a.gapT ?? 0) - dt;
      if (a.gapT <= 0 && a.n < n) { a.gapT = B.gap; a.n++; fireShot(g, e, d.rp === 'rivet' ? 'rivet' : 'bullet', B, pt(e, 'muzzle')); log(g, d.rp); }
      if (d.rp === 'gatling') e.vx = -e.facing * .25;   // 반동으로 조금씩 밀림
      return true;
    }
    case 'tick': {   // 톱날·드릴: tick마다 판정을 새로
      a.tickT = (a.tickT ?? 0) - dt;
      if (a.tickT > 0) return true;
      a.tickT = d.tick; a.hit.clear();
      tryHits(g, e, a);
      const p = pt(e, e.def.model === 'rb_drill' ? 'tip' : 'eye');
      if (Math.random() < .6) g.debris.sparks(p[0] + e.facing * .2, p[1], p[2] + .1, 0xffd27a, 4, 3);
      return true;
    }
    case 'ram': {   // 드릴 전차 직선 돌진: 가속하며 쓸고 지나감, 벽·장애물·화면 끝에 박히면 멈춤 (반격 틈)
      const R = F.drill.ram, f = e.facing;
      e.vx = f * Math.min(R.speed, Math.abs(e.vx) + R.accel * dt); e.vz = 0;
      tryHits(g, e, a);
      if (Math.random() < .5) g.debris.puff(e.x - f * .6, e.y + .1, e.z, [0xbdb6a6, 0x9c958a], 1, 1.4, .12, .4, -0.1);
      const ax = e.x + f * .95 * e.scale, fh = g.floorAt(ax, e.z), b = g.screenBounds?.(e);
      const wall = g.wallAt(ax, e.z, e.y) || fh > e.y + .4 || (b && (f > 0 ? e.x >= b[1] - .05 : e.x <= b[0] + .05)) || g.props.some(p => !p.broken && Math.abs(p.x - ax) < (p.radius ?? .4) && Math.abs(p.z - e.z) < .5);
      if (wall) {
        e.vx = -f * 1.5; e.rpStunT = F.drill.wall.stun;
        g.shake(.3); g.sfx?.('crush'); g.debris.sparks(ax, e.y + .5, e.z + .1, 0xffd27a, 22, 5); bolts(g, ax, e.y + .6, e.z, -f, 4);
        e.endAttack(); log(g, 'drillWall');
      }
      return true;
    }
    case 'snatch': return snatchActive(e, a, dt);
    case 'tail': return tailActive(e, a, dt);
  }
  return false;
}
// [scorpanim] 꼬리 휘두르기 곡선 (2026-12-04 "전갈로봇을 탔을때 전갈의 공격 모션이 너무 엉망이야" · "전갈 꼬리를 휙 휘둘러서 상대방 허리 아래를 박살내야해")
//  공격 시간 → { spin: 몸통 회전(라디안, 앞을 보는 쪽 기준 +), tail: [뿌리, 끝] 각도, low: 꼬리를 낮게 편 정도 0~1, squat: 웅크림(m) }
//  예고 = 반대로 비틀며 웅크리고 꼬리를 더 치켜 감음 → 꼬리를 허리 높이로 쭉 펴며(drop) 몸통째 한 바퀴 '휙'(빠르게 시작해 끝에서 느려짐) + 관성 → 되돌아오며 꼬리를 다시 감음
//  수치 config.js ROBOTPARK_FOES.scorpion.swing (rpPose 자세·tailActive 판정이 같은 곡선을 씀 → 맞는 순간 = 꼬리가 지나가는 순간)
const sstep = x => x * x * (3 - 2 * x);
const SWING = { spin: 0, tail: [0, 0], low: 0, squat: 0 };
export function tailSwing(a, out = SWING) {
  const W = F.scorpion.swing, d = a.def, t = a.t, [cA, cB] = W.cock, [lA, lB] = W.low;
  if (t < d.startup) {
    const u = 1 - (1 - clamp(t / d.startup, 0, 1)) ** 2;   // 빠르게 감았다가 버팀
    out.spin = -W.coil * u; out.tail[0] = cA * u; out.tail[1] = cB * u; out.low = 0; out.squat = W.squat * u;
  } else if (t < d.startup + d.active) {
    const u = (t - d.startup) / d.active, lu = sstep(clamp(u / W.drop, 0, 1)), s0 = -W.coil * .7;
    if (u < W.drop) out.spin = -W.coil * (1 - .3 * lu);   // 꼬리를 펴는 동안은 아직 감긴 채
    else { const k = 1 - (1 - (u - W.drop) / (1 - W.drop)) ** W.ease; out.spin = s0 + (Math.PI * 2 * (d.turns || 1) + W.over - s0) * k; }   // 채찍처럼 '휙'   // [scorpup] d.turns = 꼬리 회전(여러 바퀴)
    out.tail[0] = cA + (lA - cA) * lu; out.tail[1] = cB + (lB - cB) * lu; out.low = lu; out.squat = W.squat * (1 - .5 * lu);
  } else {
    const k = sstep(clamp((t - d.startup - d.active) / Math.max(.01, d.recovery), 0, 1));
    out.spin = W.over * (1 - k);   // 한 바퀴(2π)를 뺀 값 — 보이는 각도는 이어짐, 끝나면 정확히 0
    out.tail[0] = lA * (1 - k); out.tail[1] = lB * (1 - k); out.low = 1 - k; out.squat = W.squat * .5 * (1 - k);
  }
  return out;
}
// 낮게 편 꼬리가 가리키는 바닥 방향(라디안, atan2(dz, dx)) — rootMatrix의 rotateY(-0.42·facing + spin)·scale(facing)과 같은 계산, 몸 회전에 따라 끊김 없이 이어지는 값
const tailDir = (e, spin) => { const th = -.42 * e.facing + spin; return e.facing > 0 ? Math.PI - th : -th; };
// 꼬리 휘두르기 판정: 꼬리를 허리 높이로 편 동안(low ≥ lowMin) 이번 프레임에 꼬리가 쓸고 지나간 각도 안에 든 상대만 맞음 → 하반신 파괴
export function tailActive(e, a, dt) {   // [scorpmate] export
  const g = e.game, B = F.scorpion.tail, W = F.scorpion.swing, d = a.def, hero = !!e.rpRidden, mate = !hero && !!e.rpMate;   // [scorpmate] mate = 혼자 싸우는 동료 전갈
  const sw = tailSwing(a), sg = e.facing > 0 ? 1 : -1;
  e.spin = sw.spin * sg;
  const phi = tailDir(e, e.spin), phi0 = a.phi ?? phi;
  a.phi = phi;
  if (!a.swoosh && sw.low >= W.lowMin) { a.swoosh = true; g.sfx?.('swing'); if (!mate) g.shake(.12); }   // [bfgquiet] 혼자 싸우는 동료 전갈의 꼬리는 화면을 흔들지 않음
  if (sw.low < W.lowMin) return true;
  if (e.parts.torso.alive) {   // 독침 끝 바람 자국 (꼬리 끝 위치)
    scTailMats(e, e.rootMatrix(M), TA, TB); const p = mat4.point(V3, TB, SC_TAIL.tip[0] * H, SC_TAIL.tip[1] * H, 0);
    g.debris.spawn(p[0], p[1], p[2], 0, 0, 0, 1, .9, .6, .08, .15, 0);
  }
  const lo = Math.min(phi0, phi), hi = Math.max(phi0, phi), R = B.r * e.scale * (e.tailMul ?? 1) * (d.rMul ?? 1);   // [ending] tailMul = 전갈 BFG '꼬리 연장'   // [scorpup] rMul = 꼬리 회전 반경
  if (d.turns > 1 && !a.rehit && a.t > d.startup + d.active * .55) { a.rehit = true; a.hit.clear(); }   // [scorpup] 꼬리 회전: 두 바퀴째에 다시 맞음
  for (const v of g.actors) {
    if (v === e || a.hit.has(v) || v.dead || v.remove || v.hidden || v === e.rpRider || v === e.rpRidden) continue;
    if (v.team === e.team && v.team !== 'neutral') continue;
    if (hero && v.team === 'hero') continue;
    if (mate && v.team !== 'enemy') continue;   // [scorpmate] 동료 전갈: 적만 맞음 (관객·빈 전갈 제외)
    const dd = Math.hypot(v.x - e.x, (v.z - e.z) * 1.25);
    if (dd > R + (v.radius ?? .3) || dd < B.rIn || Math.abs(v.y - e.y) > 1.6) continue;
    const psi = Math.atan2(v.z - e.z, v.x - e.x), n = Math.ceil((lo - psi) / (Math.PI * 2));
    if (psi + n * Math.PI * 2 > hi) continue;   // 꼬리가 아직 이 상대 쪽을 지나가지 않음
    a.hit.add(v);
    const dir = sign(v.x - e.x) || e.facing;
    const hy = (v.y ?? 0) + (v.model?.height ?? 1.6) * (v.scale ?? 1) * .38;   // 허리 아래 (꼬리가 지나가는 높이)
    g.debris.sparks(v.x - dir * .15, hy, v.z + .1, 0xffd27a, 10, 3.5);
    const ok = applyHit(g, v, { attacker: hero ? g.player : e, dmg: (hero ? B.heroDmg : mate ? SCORP_MATE.dmg : B.dmg) * (hero ? 1 : e.power ?? 1) * (e.tailMul ?? 1),   /* [scorpmate] */ knock: B.knock, dir, zone: 'all', knockdown: true, launch: B.launch, sever: 0, hitstop: W.hitstop, shake: .25 });
    if (ok || v.dead) { log(g, hero ? 'tailHitHero' : 'tailHit'); if (v.team !== 'hero') lowerBreak(g, v, dir, hero || (mate && SCORP_MATE.gold)); if (v.team === 'enemy') e.onTailHit?.(v); }   // [scorpup] 독침   // [scorpmate] 동료 꼬리도 골드 '두 동강'
  }
  // [scorpride] 주인공이 탄 전갈·동료 전갈의 꼬리는 상자·드럼통·오토바이·주차된 차도 부숨 (같은 각도 판정)
  if (hero || mate) {
    const swept = (x, z, r) => { const dd = Math.hypot(x - e.x, (z - e.z) * 1.25); if (dd > R + r || dd < B.rIn) return false; const psi = Math.atan2(z - e.z, x - e.x), n = Math.ceil((lo - psi) / (Math.PI * 2)); return psi + n * Math.PI * 2 <= hi; };
    const dmg = hero ? B.heroDmg : SCORP_MATE.dmg;
    for (const p of g.props ?? []) {
      if (p.broken || a.hit.has(p) || !swept(p.x, p.z, p.radius ?? .45)) continue;
      a.hit.add(p); p.hit(g, dmg, sign(p.x - e.x) || e.facing); log(g, 'tailProp');
    }
    if (g.stage?.biome?.city) for (const c of g.cars?.() ?? []) {
      if (a.hit.has(c)) continue;
      const cx = Math.max(c.x, Math.min(e.x, c.x + c.len)), cz = Math.max(c.z, Math.min(e.z, c.z + c.dep));
      if (!swept(cx, cz, .1)) continue;
      a.hit.add(c); g.hitCar(c, dmg, sign(cx - e.x) || e.facing); log(g, 'tailCar');
    }
  }
  return true;
}
// [scorpanim] 안장 위(주인공·뮤턴트 기수): 꼬리 예고 때 몸을 뒤로 젖히고 한 팔을 치켜들었다가, 휘두를 때 몸을 앞으로 실음
function riderSwing(r, s) {
  const a = s.attack;
  if (!a || a.def.rp !== 'tail' || !r.parts?.torso) return;
  const W = F.scorpion.swing.rider, d = a.def, t = a.t, P = r.parts;
  let lean, arm;
  if (t < d.startup) { const u = sstep(clamp(t / d.startup, 0, 1)); lean = W.lean * u; arm = W.arm * u; }
  else if (t < d.startup + d.active) { const u = sstep(clamp((t - d.startup) / (d.active * .4), 0, 1)); lean = W.lean * (1 - 2 * u); arm = W.arm; }
  else { const k = sstep(clamp((t - d.startup - d.active) / Math.max(.01, d.recovery), 0, 1)); lean = -W.lean * (1 - k); arm = W.arm * (1 - k); }
  if (P.torso.alive) P.torso.rz = -.08 + lean;
  if (P.armB?.alive) { P.armB.rz = Math.max(P.armB.rz, arm); if (P.handB?.alive) P.handB.rz = .3 + (1 - arm / W.arm) * .25; }
}
// 집게 드론 낚아채기: 예고(머리 위로 감) → 내리꽂음 → 집어 들어 올림 → 떨어뜨림. J 연타로 빠져나옴
function snatchActive(e, a, dt) {
  const g = e.game, N = F.drone.snatch, t = a.who ?? e.target;
  if (!a.phase) { a.phase = 'dive'; a.who = t; a.t0 = a.t; }
  if (!t || !live(t)) { endSnatch(e, a, false); return true; }
  if (a.phase === 'dive') {
    e.rpFlyY = Math.max(.2, (e.rpFlyY ?? F.drone.hover) - N.dive * dt);
    e.vx = clamp((t.x - e.x) * 6, -6, 6); e.vz = clamp((t.z - e.z) * 6, -4, 4);
    if (Math.abs(t.x - e.x) < .55 && Math.abs(t.z - e.z) < .45 && e.y - t.y < 1.6 && !['down', 'getup', 'ko'].includes(t.state) && !(t.invuln > 0) && !t.rpRide) {
      if (applyHit(g, t, { attacker: e, dmg: 4 * (e.power ?? 1), knock: 0, dir: e.facing, zone: 'high', hitstun: 99, hitstop: .06, shake: .1 })) {
        a.phase = 'carry'; a.ct = 0; a.mash = 0; t.rpHeldBy = e; e.rpHolding = t; g.sfx?.('clang'); log(g, 'snatch');
        g.texts.add(t.x, t.y + 2.3, t.z, 'J 연타!', 'item');
      } else { endSnatch(e, a, false); return true; }
    } else if (a.t - a.t0 > .7) { endSnatch(e, a, false); return true; }
    return true;
  }
  // carry: 들어 올림 (주인공 위치는 updateRpFoes가 집게 밑에 맞춤)
  a.ct += dt;
  e.rpFlyY = Math.min(N.carryY, (e.rpFlyY ?? 0) + 2.4 * dt);
  e.vx = 0; e.vz = 0;
  if (t === g.player && g.input.pressed('KeyJ')) { a.mash++; t.flash = .05; if (a.mash >= N.mash) { log(g, 'mashEscape'); endSnatch(e, a, false, true); return true; } }
  if (t === g.bot && Math.random() < dt * 2) a.mash++;
  if (a.ct >= N.carryT || e.rpDrop) { endSnatch(e, a, true); return true; }
  return true;
}
function endSnatch(e, a, drop, escaped = false) {
  const g = e.game, t = e.rpHolding, N = F.drone.snatch;
  e.rpHolding = null; e.rpDrop = false;
  if (t) {
    t.rpHeldBy = null; t.hitstun = .1;
    if (drop) { t.state = 'jump'; applyHit(g, t, { attacker: e, dmg: N.dropDmg * (e.power ?? 1), knock: 3, dir: e.facing, zone: 'all', knockdown: true, launch: 1, hitstop: .06, shake: .2 }); log(g, 'drop'); }
    else { t.setState('jump'); t.vy = 3; t.grounded = false; }
    if (escaped) { e.rpStunT = 1.2; g.debris.sparks(e.x, e.y, e.z + .1, 0xffd27a, 12, 3); g.sfx?.('clang'); }
  }
  e.rpFlyY = F.drone.hover;
  if (e.attack === a) e.endAttack();
}

// ================================================================ 프로토타입 감싸기
export function installRp(Game, Enemy, Player) {
  EnemyCls = Enemy;
  const E = Enemy.prototype, eb = {};
  for (const k of ['update', 'pose', 'physics', 'severPart', 'shatter', 'blastApart', 'impactBreak', 'bisect', 'spikeShred', 'addBlood', 'foeActive', 'onKilled']) eb[k] = E[k];
  E.update = function (dt) {
    if (this.rpSaddle && riderUpdate(this, dt)) return;
    if (this.rpRidden) return rideUpdate(this, dt);
    if (this.rpEmpty) return emptyUpdate(this, dt);
    if (this.rpCrawl && !this.dead && !this.grabbedBy) return crawlUpdate(this, dt);
    eb.update.call(this, dt);
    if (this.def.rp === 'scorpion') { this.rpPX = this.x; this.rpPZ = this.z; }   // 기수와 몸 밀어내기(game.separate)로 전갈이 밀려나지 않게 되돌릴 자리
  };
  E.foeActive = function (a, dt) { return a.def.rp ? rpActive(this, a, dt) : eb.foeActive.call(this, a, dt); };
  for (const k of ['severPart', 'shatter', 'blastApart', 'impactBreak', 'bisect', 'spikeShred']) if (eb[k]) E[k] = function (...args) { return isRobot(this) ? withOil(this, () => eb[k].apply(this, args)) : eb[k].apply(this, args); };
  E.addBlood = function (k, amt) { if (!isRobot(this)) return eb.addBlood.call(this, k, amt); };
  E.onKilled = function (h) { eb.onKilled?.call(this, h); onKilledRp(this, h); };
  // 떠 있는 드론: 넘어지지 않은 동안은 중력 없이 맴돎
  E.physics = function (dt) {
    if (!this.def?.fly || this.dead || ['down', 'dying', 'ko', 'getup'].includes(this.state) || this.grabbedBy || this.fellOut) return eb.physics.call(this, dt);
    return flyPhysics(this, dt);
  };
  E.pose = function (dt) { eb.pose.call(this, dt); rpPose(this, dt); };
  Object.assign(E, AI);
  // 주인공: 빈 전갈 앞에서 L = 올라탐, 타는 동안은 전갈이 대신 움직이고 맞음
  const P = Player.prototype, pu = P.update, pd = P.draw;
  P.update = function (dt) {
    const g = this.game, inp = g.input;
    if (this.rpRide) {
      const s = this.rpRide;
      if (s.dead || s.remove || !g.actors.includes(s)) { dismountScorp(g, this, true); return pu.call(this, dt); }
      this.invuln = Math.max(this.invuln, .25);
      if (inp.pressed('KeyL') && s.state !== 'attack') { dismountScorp(g, this); return; }
      if (this.hp <= 0) { dismountScorp(g, this, true); return pu.call(this, dt); }
      if (s.rpThrowOff != null) { const d = s.rpThrowOff; s.rpThrowOff = null; throwOffHero(g, this, d); return; }   // [scorpride] 세게 맞아 굴러떨어짐
      this.state = 'idle'; seat(this, s); this.pose(dt); riderSwing(this, s);   // [scorpanim] 꼬리 휘두를 때 몸을 싣는 자세
      return;
    }
    if (this.rpHeldBy) { if (!live(this.rpHeldBy)) this.rpHeldBy = null; else if (this.state !== 'hurt') this.setState('hurt'); }
    if (!this.grounded && this.vy < 0 && this.state === 'jump' && !this.grabbing && !this.carry && !this.dead) {   // [scorpride] 점프해서 빈 전갈 위에 내려앉으면 올라탐 (동료 전갈은 L로만 — 옆에서 점프하다 실수로 타지 않게)
      const s = nearestEmpty(g, this);
      if (s && !s.rpMate && !(g.time < this.rpJumpMountT) && Math.hypot(s.x - this.x, (s.z - this.z) * 1.4) < F.scorpion.jumpMount && this.y > s.y + .45) { mountScorp(g, this, s); log(g, 'jumpMount'); return; }
    }
    if (inp.pressed('KeyL') && ['idle', 'walk'].includes(this.state) && !this.grabbing && !this.carry && !this.dead) {
      const s = mountable(g, this);   // [scorpmate]
      if (s) { mountScorp(g, this, s); return; }
    }
    return pu.call(this, dt);
  };
  // L 키 안내: 타는 중 = '내리기', 빈 전갈 앞 = '올라타기' (타는 중에 '번쩍 들기' 안내가 뜨지 않게)
  const GP = Game.prototype, la = GP.lAction, gi = GP.interact;
  // [scorpmate] 동료 전갈 옆: 줍기·들기·잡기·던지기(들고 있는 것)가 먼저, 그다음 올라타기 (무기 던지기·조각 줍기보다는 앞)
  const MATE_FIRST = new Set(['item', 'throwCarry', 'barrel', 'moto', 'grab']);
  mountable = (g, p) => { const s = nearestEmpty(g, p); if (s?.rpMate) { const o = la.call(g, p); if (o && MATE_FIRST.has(o.type)) return null; } return s; };
  GP.lAction = function (p) {
    if (p.rpRide) return { type: 'rpRide', x: p.x, y: p.y + 2.3, z: p.z, verb: '내리기', label: '전갈' };
    const s = !p.grabbing && !p.carry ? mountable(this, p) : null;   // [scorpmate]
    if (s) return { type: 'rpRide', x: s.x, y: s.y + 1.9, z: s.z, verb: '올라타기', label: '전갈' };
    return la.call(this, p);
  };
  GP.interact = function (p) { if (p.rpRide || mountable(this, p)) return;   /* [scorpmate] */ return gi.call(this, p); };   // 타기·내리기는 위 P.update가 처리
  P.draw = function (r) {   // 타는 동안의 무적은 깜빡이지 않게
    if (!this.rpRide) return pd.call(this, r);
    const iv = this.invuln; this.invuln = 0; pd.call(this, r); this.invuln = iv;
  };
  // 게임: 피 → 기름, 되튀는 피(로봇은 기름 몇 방울), 로봇 골드 이름표, 맞을 때 처리
  const G = Game.prototype, gb = { bleed: G.bleed, backsplash: G.backsplash, goreBonus: G.goreBonus, onDamage: G.onDamage, kill: G.kill, severPart: G.severPart };
  G.kill = function (v, h) {
    if (v.rpRidden) dismountScorp(this, v.rpRidden, true);   // 주인공이 탄 전갈이 부서짐: 주인공은 떨어지고 전갈은 적 몸으로 부서짐 (heroDown으로 가지 않게)
    if (v.def?.rp === 'scorpion') { v.rpEmpty = false; v.team = 'enemy'; }
    return isRobot(v) ? withOil(v, () => gb.kill.call(this, v, h)) : gb.kill.call(this, v, h); };   // 로봇 처치 중의 '피'도 기름
  G.severPart = function (v, k, dir, h) { return isRobot(v) ? withOil(v, () => gb.severPart.call(this, v, k, dir, h)) : gb.severPart.call(this, v, k, dir, h); };
  G.bleed = function (x, y, z, dir, n) { if (rpBleed(this, x, y, z, dir, n)) return; gb.bleed.call(this, x, y, z, dir, n); };
  G.backsplash = function (v, att, n) { if (isRobot(v)) { oilDrops(this, v.x, v.y + 1.1 * v.scale, v.z, sign(att.x - v.x) || 1, Math.min(6, n)); return; } gb.backsplash.call(this, v, att, n); };
  G.goreBonus = function (v, key) {
    const b = (isRobot(v) && RB_GORE[key]) || (!GORE_BONUS[key] && RB_GORE[key]);
    if (!b) return gb.goreBonus.call(this, v, key);
    const had = Object.prototype.hasOwnProperty.call(GORE_BONUS, key), save = GORE_BONUS[key];
    GORE_BONUS[key] = b;
    try { gb.goreBonus.call(this, v, key); } finally { if (had) GORE_BONUS[key] = save; else delete GORE_BONUS[key]; }
    log(this, 'gold_' + key);
  };
  G.onDamage = function (v, dmg, h, back) { rpOnDamage(this, v, dmg, h, back); return gb.onDamage.call(this, v, dmg, h, back); };
}

function flyPhysics(e, dt) {
  const g = e.game, B = F.drone;
  e.st += dt;
  e.updateBurn?.(dt);
  if (e.flash > 0) e.flash -= dt;
  if (e.invuln > 0) e.invuln -= dt;
  let nx = e.x + e.vx * dt;
  if (g.screenWall) nx = g.screenWall(e, nx);
  if (!g.wallAt(nx, e.z, e.y)) e.x = nx; else e.vx = 0;
  const nz = clamp(e.z + e.vz * dt, LANE.zMin, LANE.zMax);
  if (!g.wallAt(e.x, nz, e.y)) e.z = nz;
  let fl = g.floorAt(e.x, e.z);
  if (fl < -90) fl = e.groundY ?? 0;   // 낭떠러지 위도 떠서 건넘
  e.floor = fl; e.groundY = fl;
  const ty = fl + (e.rpFlyY ?? B.hover) + Math.sin(g.time * 3 + e.slot * 5) * B.bob;
  e.y += (ty - e.y) * Math.min(1, dt * 8); e.vy = 0; e.grounded = true;
  if (e.state === 'hurt') { const f = Math.pow(0.004, dt); e.vx *= f; e.vz *= f; }
  e.lowered = 0;
}

// 맞을 때: 로봇 불꽃·쇳소리 · 말머리 연료통 · 드론이 크게 맞으면 놓침 · 기수 떨어짐
function rpOnDamage(g, v, dmg, h, back) {
  if (isRobot(v)) {
    const p = pt(v, 'eye');
    g.debris.sparks(v.x - (h.dir || 1) * .1, v.y + .9 * v.scale, v.z + .25, 0xffd27a, 6, 3);
    if (Math.random() < .35) g.sfx?.('clang');
    if (Math.random() < .4) oilDrops(g, v.x, v.y + .8 * v.scale, v.z, h.dir || 1, 3);
    if (v.def.rp === 'horse' && !v.dead && !v.rpTankGone && (back || h.explosion)) {   // 등 연료통: 뒤에서 맞은 만큼 쌓임
      const T = F.horse.tank;
      v.rpTank = (v.rpTank ?? 0) + dmg * (back ? T.back : .5);
      if (v.rpTank >= T.hp) setTimeout(() => tankBoom(g, v, h), 0);
    }
    if (v.rpHolding && dmg >= F.drone.snatch.breakDmg) v.rpDrop = true;
    void p;
  }
  if (v.rpRidden) {   // [scorpride] 탄 전갈이 세게 맞음 → 주인공이 굴러떨어짐 (Player.update 탑승 분기에서 처리)
    v.rpHeroAcc = (v.rpHeroAcc ?? 0) + dmg;
    const sd = v.rpMate ? v.sup?.saddle || 0 : 0;   // [scorpup] 강철 안장 (동료 전갈): Lv1 두 배로 버팀 · Lv2 넘어뜨리기 무시 · Lv3 절대 안 떨어짐
    if (sd < 3 && (v.rpHeroAcc >= F.scorpion.heroDrop * (sd ? SCORP_UP.saddle.mul : 1) || (h.knockdown && sd < 2) || h.explosion)) v.rpThrowOff = h.dir || -v.facing;
    else if (sd && (h.knockdown || h.explosion || v.rpHeroAcc >= F.scorpion.heroDrop)) log(g, 'saddleHold');
  }
  if (v.rpSaddle) {
    v.rpHitAcc = (v.rpHitAcc ?? 0) + dmg;
    if (v.rpHitAcc >= F.scorpion.dropHit || h.knockdown || h.explosion || v.hp <= dmg) v.rpKnockOff = h.dir || -v.facing;
  }
}
// 말머리 거구 연료통 폭발: 주변 모두 휘말림 (적도), 골드 '폭발 +3'
function tankBoom(g, v, h) {
  if (v.rpTankGone || v.remove) return;
  v.rpTankGone = true;
  const T = F.horse.tank, p = pt(v, 'tank');
  log(g, 'tank');
  g.explode(p[0], p[2], T.radius, T.dmg, v, null, null);
  oilDrops(g, p[0], p[1], p[2], 1, 20); oilPool(g, p[0], p[2], 30);
  for (let i = 0; i < 3; i++) g.debris.puff(p[0], p[1], p[2], [0x2a2622, 0x3a3630, 0x55504a], 10, 2.5, .22, 1.4, -0.6);
  if (h?.attacker === g.player || h?.attacker?.team === 'hero') g.goreBonus(v, 'tank');
  if (!v.dead) { v.hp -= T.dmg * .8; if (v.hp <= 0) g.kill(v, { dir: h?.dir || 1, knock: 4, explosion: true, attacker: h?.attacker }); }
}
function onKilledRp(v, h) {
  const g = v.game;
  if (v.rpRidden) dismountScorp(g, v.rpRidden, true);
  if (v.rpEmpty) { v.rpEmpty = false; v.team = 'enemy'; }
  if (v.rpRider) { const r = v.rpRider; v.rpRider = null; if (r.rpSaddle === v) unseat(r, h?.dir || 1); }
  if (v.rpHolding) endSnatch(v, v.attack, false);
  if (v.rpSaddle) unseat(v, h?.dir || 1);
  if (v.def?.rp === 'remote') {   // 조종기가 쓰러짐 → 연결된 로봇이 halt초 멈춤
    for (const r of g.enemies) if (r.rpLink === v && !r.dead) { r.rpHaltT = F.remote.halt; r.rpLink = null; r.rpBoostT = 0; r.interrupt(); r.setState('idle'); g.texts.add(r.x, r.y + 2 * r.scale, r.z, '정지', 'item'); log(g, 'halt'); }
  }
  if (isRobot(v)) {
    const p = pt(v, 'eye');
    bolts(g, p[0], p[1], p[2], h?.dir || 1, 8); oilPool(g, v.x, v.z, 24);
    if (h?.thrown && !isRobot(h.thrown) && (h.attacker === g.player || h.attacker?.team === 'hero')) g.goreBonus(v, 'thrown');
  }
}

// ================================================================ AI (Enemy.prototype)
const AI = {
  rpmutant(dt, t) {
    if (seekScorp(this, dt)) return;   // [scorpride] 빈 전갈이 있으면 먼저 달려가 되찾음
    this.rpBackT = (this.rpBackT ?? 0) - dt;
    if (this.rpGunCd != null) this.rpGunCd -= dt;
    if (this.rpCmdCd != null) this.rpCmdCd -= dt;
    (MUT[this.def.rp] ?? MUT.brawler)(this, t);
  },
  rprobot(dt, t) {
    const g = this.game, k = this.def.rp;
    if (this.rpHaltT > 0 || this.rpStunT > 0) { this.vx *= .7; this.vz *= .7; if (Math.random() < dt * 8) { const p = pt(this, 'eye'); g.debris.sparks(p[0], p[1], p[2] + .1, this.rpHaltT > 0 ? 0x9fe8ff : 0xffd27a, 2, 2); } return; }
    if (k === 'scorpion' && this.def.rider && !this.rpRiderInit) {   // 처음 한 번: 안장에 기수를 태움
      this.rpRiderInit = true;
      const r = new EnemyCls(g, this.def.rider, this.x, this.z, this.maxHp / this.def.hp);
      r.rpSaddle = this; r.seated = 'rp'; this.rpRider = r; seat(r, this); r.entered = true;
      g.actors.push(r); g.enemies.push(r);
    }
    if (CDS[k] && this[CDS[k]] == null) this[CDS[k]] = rand(...FIRST[k]);
    if (CDS[k]) this[CDS[k]] -= dt * (this.rpBoostT > 0 ? 1.6 : 1);
    const broken = !this.def.noLegs && this.legCount() === 0, limp = broken && this.def.satSpeed;   // [scorpsink] 전갈은 고정 다리가 남아 절뚝이며 계속 움직임
    const sat = broken && !limp;   // 다리가 부서져 주저앉음: 제자리에서 상체로만
    if (sat) { this.vx = 0; this.vz = 0; }
    (BOT[k] ?? BOT.skull)(this, t, sat);
    if (sat) { this.vx = 0; this.vz = 0; }
    if (limp && this.state !== 'attack') { const k = this.def.satSpeed / this.legFactor(); this.vx *= k; this.vz *= k; }   // moveToward의 다리 없음 감속(.3) 대신 satSpeed
  },
};

// ================================================================ 자세 (actor.pose 뒤에 덧씌움)
const blend = (P, k, v, f) => { if (P[k].alive) P[k].rz += (v - P[k].rz) * f; };
export function rpPose(e, dt) {   // [scorpmate] export
  const P = e.parts, g = e.game, t = g.time, f = Math.min(1, dt * 22), m = e.model;
  // 하반신 없이 기어다님: 몸통을 앞으로 눕혀 배로 바닥을 쓸고 두 팔로 번갈아 끌어당김
  if (e.rpCrawl && !e.dead && ['idle', 'walk', 'attack'].includes(e.state)) {
    const w = Math.sin(e.walkPhase), bite = e.state === 'attack' && e.attack?.def.anim === 'rpcrawl';
    blend(P, 'torso', -1.3, f); blend(P, 'head', .85, f);
    blend(P, 'armF', bite ? 2.9 : 2.3 + w * .55, f); blend(P, 'armB', bite ? 2.7 : 2.3 - w * .55, f);
    blend(P, 'handF', bite ? -.2 : -.5 - Math.max(0, w) * .5, f); blend(P, 'handB', -.5 - Math.max(0, -w) * .5, f);
    e.hopLift = F.lower.lift + Math.abs(w) * .03;
    return;
  }
  if (!m.robot && e.state !== 'attack') return;
  const at = e.attack, d = at?.def, ph = e.attackPhase?.();
  const u = d ? (ph === 'startup' ? clamp(at.t / d.startup, 0, 1) : ph === 'active' ? clamp((at.t - d.startup) / d.active, 0, 1) : 1) : 0;
  // 무한궤도·전갈 다리 끝은 걸을 때 덜 흔듦 / 떠 있는 드론: 집게 팔 흔들림 + 집게 벌림
  if (m.tracks) { blend(P, 'legF', 0, f); blend(P, 'legB', 0, f); blend(P, 'shinF', 0, f); blend(P, 'shinB', 0, f); }
  if (m.fly && !e.dead && e.state !== 'down') {
    const open = e.rpHolding ? 0 : d?.anim === 'rpsnatch' && ph === 'startup' ? .9 : .35, sw = Math.sin(t * 3 + e.slot) * .12;
    blend(P, 'legF', .1 + sw, f); blend(P, 'legB', -.1 - sw, f); blend(P, 'shinF', open, f); blend(P, 'shinB', -open, f);
    blend(P, 'armF', 1.57 + Math.sin(t * 9) * .1, f); blend(P, 'armB', 1.57 - Math.sin(t * 9) * .1, f);
  }
  if (m.scorp && e.state === 'walk') { const w = Math.sin(e.walkPhase * 1.6); blend(P, 'legF', w * .5, f); blend(P, 'legB', -w * .5, f); blend(P, 'shinF', -.2 - Math.max(0, w) * .4, f); blend(P, 'shinB', -.2 - Math.max(0, -w) * .4, f); }
  if (m.scTail && d?.anim !== 'rptail') {   // [scorpanim] 평소 꼬리: 천천히 까딱 (휘두른 뒤엔 부드럽게 제자리로)
    const tg0 = e.dead ? 0 : Math.sin(t * 1.7 + e.slot) * .05, tg1 = e.dead ? 0 : Math.sin(t * 1.7 + e.slot + .9) * .08, st = e.scTail ?? (e.scTail = [0, 0]);
    st[0] += (tg0 - st[0]) * f * .5; st[1] += (tg1 - st[1]) * f * .5;
  }
  if (!d) return;
  const jit = Math.sin(t * 46) * .06;
  switch (d.anim) {
    case 'rptorch': blend(P, 'armF', ph === 'startup' ? 1.1 + jit : 1.45, f); blend(P, 'handF', ph === 'startup' ? .9 : .15, f); blend(P, 'torso', -.15, f); break;
    case 'rpcmd': blend(P, 'armF', ph === 'startup' ? 2.2 + u * .7 + jit : 2.95, f); blend(P, 'handF', .1, f); blend(P, 'torso', .1, f); blend(P, 'head', -.2, f); break;
    case 'rpaim': {   // 겨눔(예고) → 쏨 (기관총은 반동으로 떨림)
      const kick = ph === 'active' ? Math.sin(t * 60) * .05 : 0;
      blend(P, 'armF', 1.45 + kick + (ph === 'startup' ? jit * .5 : 0), f); blend(P, 'handF', .1, f);
      if (!m.robot) { blend(P, 'armB', 1.2, f); blend(P, 'handB', .6, f); }
      blend(P, 'torso', ph === 'active' ? .08 : -.05, f); break;
    }
    case 'rpsaw': blend(P, 'armB', ph === 'startup' ? .6 : 1.45 + Math.sin(t * 30) * .25, f); blend(P, 'handB', .2, f); blend(P, 'torso', -.2, f); break;
    case 'rpdrill': {
      const jab = d.rp === 'ram' ? 1.5 : ph === 'active' ? 1.2 + Math.sin(t * 35) * .25 : .9;
      blend(P, 'armF', jab, f); blend(P, 'armB', jab - .1, f); blend(P, 'handF', 0, f); blend(P, 'handB', 0, f); break;
    }
    case 'rppeck': blend(P, 'legF', ph === 'active' ? .9 : -.3, f); blend(P, 'shinF', ph === 'active' ? 0 : .8, f); break;
    case 'rpflame': blend(P, 'armF', ph === 'startup' ? 1.2 + jit : 1.5, f); blend(P, 'handF', .05, f); blend(P, 'torso', ph === 'startup' ? .1 : -.12, f); break;
    case 'rppinch': blend(P, 'armF', ph === 'active' ? .25 : -.25, f); blend(P, 'handF', ph === 'active' ? -.15 : .25, f); break;
    case 'rpscdash': {   // [scorpride] 대쉬 공격: 집게를 앞으로 벌려 내밀고 다리를 빠르게 놀리며 들이받음, 꼬리는 높이 치켜듦
      const ff = Math.min(1, dt * 30), w = Math.sin(e.walkPhase * 2.4);
      e.walkPhase += dt * 20;
      blend(P, 'armF', ph === 'startup' ? .45 : -.3, ff); blend(P, 'armB', ph === 'startup' ? .45 : -.3, ff);
      blend(P, 'handF', ph === 'active' ? -.35 : .2, ff); blend(P, 'handB', ph === 'active' ? -.35 : .2, ff);
      blend(P, 'legF', w * .6, ff); blend(P, 'legB', -w * .6, ff); blend(P, 'shinF', -.25, ff); blend(P, 'shinB', -.25, ff);
      if (m.scTail) e.scTail = [.35, .5];
      break;
    }
    case 'rptail': {   // [scorpanim] 꼬리 휘두르기: 곡선 tailSwing (예고 = 반대로 비틀며 웅크리고 꼬리를 치켜 감음 → 꼬리를 허리 높이로 펴며 몸통째 '휙' → 관성 → 되감음)
      const sw = tailSwing(at);
      e.spin = sw.spin * (e.facing > 0 ? 1 : -1); e.scTail = [sw.tail[0], sw.tail[1]]; e.hopLift = -sw.squat;
      const ff = Math.min(1, dt * 30);
      if (ph === 'startup') { blend(P, 'legF', .4, ff); blend(P, 'legB', -.4, ff); blend(P, 'shinF', -.35, ff); blend(P, 'shinB', -.35, ff); blend(P, 'armF', .35 + jit * .5, ff); blend(P, 'armB', .35 - jit * .5, ff); blend(P, 'handF', .3, ff); blend(P, 'handB', .3, ff); }   // 다리 버티고 집게를 몸 쪽으로 움츠림
      else if (ph === 'active') { blend(P, 'legF', .15, ff); blend(P, 'legB', -.15, ff); blend(P, 'shinF', -.15, ff); blend(P, 'shinB', -.15, ff); blend(P, 'armF', -.15, ff); blend(P, 'armB', -.15, ff); blend(P, 'handF', -.2, ff); blend(P, 'handB', -.2, ff); }   // 도는 동안 집게를 벌려 뻗음
      break;
    }
  }
}

// ================================================================ 매 프레임 (game.update — 액터 갱신 뒤)
export function updateRpFoes(g, dt) {
  const R = S(g);
  // 기수·주인공: 안장 위에 (game.separate 뒤라 여기서 맞춤) · 전갈이 기수에게 밀리지 않게
  for (const a of g.actors) {
    if (a.rpRider && a.rpPX != null && !a.dead) { a.x = a.rpPX; a.z = a.rpPZ; }
    if (a.rpSaddle && live(a.rpSaddle)) seat(a, a.rpSaddle);
    if (a.rpRidden && a.rpRidden.rpRide === a) seat(a.rpRidden, a);
    if (a.rpHaltT > 0) a.rpHaltT -= dt;
    if (a.rpStunT > 0) a.rpStunT -= dt;
    if (a.rpBoostT > 0) a.rpBoostT -= dt;
    // 낚아챈 상대: 집게 밑에 매달림
    if (a.rpHolding) {
      const v = a.rpHolding;
      if (!live(a) || v.dead) { endSnatch(a, a.attack, false); continue; }
      const c = pt(a, 'claw');
      v.x = c[0]; v.z = a.z; v.y = Math.max(v.floor ?? 0, c[1] - (v.model.height * v.scale) * .95); v.vx = v.vy = v.vz = 0; v.grounded = false;
      if (v.state !== 'hurt') v.setState('hurt'); v.hitstun = 99;
    }
    // 드론 낚아채기 예고: 목표 머리 위로 올라감 · 목표 발밑 그림자 고리
    if (a.def?.fly && a.state === 'attack' && a.attack?.def.rp === 'snatch' && a.attackPhase() === 'startup' && a.target) {
      a.rpFlyY = Math.min(F.drone.snatch.carryY + .3, (a.rpFlyY ?? F.drone.hover) + 3 * dt);
      a.vx = clamp((a.target.x - a.x) * 4, -5, 5); a.vz = clamp((a.target.z - a.z) * 4, -3, 3);
      a.x += a.vx * dt; a.z = clamp(a.z + a.vz * dt, LANE.zMin, LANE.zMax);
    }
    // 드릴 돌진 예고: 라인 맞추기 · 바퀴 헛돔
    if (a.def?.rp === 'drill' && a.state === 'attack' && a.attack?.def.rp === 'ram' && a.attackPhase() === 'startup') {
      if (a.target) a.vz = clamp((a.target.z - a.z) * 4, -2.4, 2.4), a.z = clamp(a.z + a.vz * dt, LANE.zMin, LANE.zMax);
      if (Math.random() < dt * 14) g.debris.puff(a.x - a.facing * .6, a.y + .1, a.z, [0xbdb6a6, 0x9c958a], 1, 1.6, .12, .4, -0.1);
    }
    // 말머리 연료통: 많이 맞으면 새는 기름·불티
    if (a.def?.rp === 'horse' && !a.dead && a.rpTank > F.horse.tank.hp * .5 && !a.rpTankGone && Math.random() < dt * 6) { const p = pt(a, 'tank'); g.debris.sparks(p[0], p[1], p[2], 0xffa040, 1, 1.5); oilDrops(g, p[0], p[1] - .2, p[2], -a.facing, 1); }
  }
  // 기름 뿜기 (피 뿜기 대신)
  for (let i = R.spurts.length - 1; i >= 0; i--) {
    const s = R.spurts[i]; s.t -= dt;
    const a = s.e;
    if (s.t <= 0 || a.remove) { R.spurts.splice(i, 1); continue; }
    const root = a.rootMatrix(M); a.partMatrix(s.part, root, PM);
    oilDrops(g, PM[12], PM[13], PM[14], -a.facing, 1);
    if (Math.random() < dt * 10) g.debris.sparks(PM[12], PM[13], PM[14], 0xffd27a, 2, 2.5);
  }
  // 기름 웅덩이 번짐
  for (const o of R.oil) if (o.r < o.rt) o.r = Math.min(o.rt, o.r + F.oil.grow * dt);
  // 떨어진 로봇 머리 눈: 몇 초 깜빡이다 꺼짐
  for (const e of R.eyes) e.t += dt;
  R.eyes = R.eyes.filter(e => e.t < F.eyeBlink + .5 && g.gibs.list.includes(e.gib));
  // 리벳·총알
  for (const s of R.shots) {
    s.life -= dt; s.x += s.vx * dt; s.z += s.vz * dt;
    if (s.life <= 0 || g.wallAt(s.x, s.z, s.y - .5)) { s.dead = true; g.debris.sparks(s.x, s.y, s.z, 0xffd27a, 3, 2); g.gunSfx?.(s.life <= 0 ? 'ground' : 'metal', { x: s.x }); continue; }   // [gunsfx] 벽 '핑' · 떨어짐 '퍽'
    for (const v of g.actors) {
      if (v.team === s.team || v.dead || v.remove || v.hidden || !v.alive) continue;
      if (Math.abs(v.x - s.x) > (v.radius ?? .3) + .1 || Math.abs(v.z - s.z) > .4 || s.y < v.y || s.y > v.y + (v.model.height ?? 1.8) * v.scale + .1) continue;
      applyHit(g, v, { attacker: s.owner, dmg: s.dmg, knock: s.knock, dir: sign(s.vx), zone: 'high', hitstun: .18, hitstop: .02, sever: s.kind === 'rivet' ? .5 : .2 });
      s.dead = true; log(g, 'shotHit'); if (isRobot(v)) g.gunSfx?.('metal', { x: s.x }); break;   // [gunsfx] 로봇 몸에 맞으면 쇠 '핑'
    }
  }
  R.shots = R.shots.filter(s => !s.dead);
  // 로봇 비명 대신: 불꽃·쇳소리 (main.js의 game.scream을 한 번 감쌈)
  if (g.scream && !g.scream.rp) {
    const sc = g.scream;
    g.scream = (kind, a) => {
      if (!isRobot(a)) return sc(kind, a);
      const p = pt(a, 'eye'); g.debris.sparks(p[0], p[1], p[2] + .1, 0xffd27a, 6, 3);
      if (kind !== 'pain') g.sfx?.('clang');
      return .3;
    };
    g.scream.rp = true;
  }
}

// ================================================================ 그리기 (game.render 입자 단계)
const CAP = 1600, BUF = new Float32Array(CAP * 7), RING = new Float32Array(CAP * 7);
export function drawRpFoes(g, r) {
  const R = g.rp; if (!R || R.stage !== g.stage) return;
  const O = F.oil, cx = g.camX, vh = g.viewHalf + 3;
  let n = 0, m = 0;
  const put = (x, y, z, s, c) => { if (n >= CAP) return; const o = n * 7; BUF[o] = x; BUF[o + 1] = y; BUF[o + 2] = z; BUF[o + 3] = s; BUF[o + 4] = c[0]; BUF[o + 5] = c[1]; BUF[o + 6] = c[2]; n++; };
  const ring = (x, y, z, s, c) => { if (m >= CAP) return; const o = m * 7; RING[o] = x; RING[o + 1] = y; RING[o + 2] = z; RING[o + 3] = s; RING[o + 4] = c[0]; RING[o + 5] = c[1]; RING[o + 6] = c[2]; m++; };
  // 기름 웅덩이: 납작하게 바닥에 반쯤 묻은 큐브로 둥글게 (가운데 + 둘레 6개) + 윤기 한 점
  for (const o of R.oil) {
    if (Math.abs(o.x - cx) > vh) continue;
    const rr = o.r, s = rr * 1.15;
    put(o.x, o.y - s / 2 + .012, o.z, s, O.color);
    for (let i = 0; i < 6; i++) { const a = o.seed + i * 1.047, q = rr * (.62 + .18 * Math.sin(o.seed * 3 + i)), ss = s * .6; put(o.x + Math.cos(a) * q, o.y - ss / 2 + .011, o.z + Math.sin(a) * q * .8, ss, O.color); }
    put(o.x - rr * .25, o.y + .004 - Math.min(.08, rr * .3) / 2 + .01, o.z - rr * .15, Math.min(.08, rr * .3), O.shine);
  }
  if (n) r.drawInstances(BUF, n, O.alpha, true);
  n = 0;
  // 리벳·총알
  for (const s of R.shots) {
    if (s.kind === 'rivet') { put(s.x, s.y, s.z, .07, [.7, .7, .68]); put(s.x - sign(s.vx) * .08, s.y, s.z, .05, [.5, .48, .45]); }
    else for (let i = 0; i < 3; i++) put(s.x - sign(s.vx) * i * .09, s.y, s.z, .045 - i * .01, [1, .85 - i * .15, .4]);
  }
  // 떨어진 로봇 머리: 붉은 눈이 깜빡이다 꺼짐
  for (const e of R.eyes) {
    const gb = e.gib, on = e.t < F.eyeBlink && (e.t < 1 || Math.floor(e.t * (6 + e.t * 3)) % 2 === 0);
    if (!on) continue;
    put(gb.pos[0], gb.pos[1] + .05, gb.pos[2] + .08, .06 + .03 * (1 - e.t / F.eyeBlink), [1, .16, .08]);
  }
  // 예고: 전갈 꼬리 원 · 드론 낚아채기 그림자 고리 · 총구·노즐 불씨
  for (const e of g.actors) {
    if (e.dead || !e.attack || Math.abs(e.x - cx) > vh) continue;
    const d = e.attack.def, ph = e.attackPhase();
    if (d.rp === 'tail' && ph === 'startup' && !e.rpRidden && !e.rpMate) {   // [scorpmate] 동료 전갈은 예고 원 없음
      const RR = F.scorpion.tail.r * e.scale, c = Math.floor(g.time * 14) % 2 ? [1, .45, .12] : [.85, .8, .7], fy = (e.floor ?? e.y) + .02;
      for (let i = 0; i < 44; i++) { const a = i / 44 * Math.PI * 2; ring(e.x + Math.cos(a) * RR, fy, e.z + Math.sin(a) * RR / 1.25, .09, c); }
    }
    if (d.rp === 'snatch' && ph === 'startup' && e.target) {
      const t = e.target, fy = (t.floor ?? t.y) + .02, c = Math.floor(g.time * 12) % 2 ? [1, .3, .1] : [.2, .18, .16];
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; ring(t.x + Math.cos(a) * .5, fy, t.z + Math.sin(a) * .4, .07, c); }
    }
    if (['gatling', 'rivet', 'flame', 'torch'].includes(d.rp) && ph === 'startup') {
      const p = pt(e, d.rp === 'flame' || d.rp === 'torch' ? 'nozzle' : 'muzzle');
      put(p[0] + e.facing * .05, p[1], p[2] + .05, .05 + .04 * Math.abs(Math.sin(g.time * 30)), d.rp === 'gatling' || d.rp === 'rivet' ? [1, .9, .5] : [1, .55, .15]);
    }
  }
  if (n) r.drawInstances(BUF, n, 1, true);
  if (m) r.drawInstances(RING, m, .85, true);
}

// ================================================================ 무기방 T 키: 로봇 공장 적 소환 순환 · Shift+T: 빈 전갈 + 하반신 시험
export const LAB_RP_SETS = [
  { name: '뮤턴트 주먹꾼 셋', list: ['rp_brawler', 'rp_brawler', 'rp_brawler'] },
  { name: '용접공 + 렌치', list: ['rp_welder', 'rp_wrench'] },
  { name: '뮤턴트 거구', list: ['rp_brute'] },
  { name: '실험체 떼', list: ['rp_skinny', 'rp_skinny', 'rp_skinny', 'rp_skinny', 'rp_skinny'] },
  { name: '리벳총 둘', list: ['rp_riveter', 'rp_riveter'] },
  { name: '조종기 + 해골 로봇 둘', list: ['rp_remote', 'rb_skull', 'rb_skull'] },
  { name: '해골 로봇', list: ['rb_skull'] },
  { name: '드릴 전차', list: ['rb_drill'] },
  { name: '집게 드론 둘', list: ['rb_drone', 'rb_drone'] },
  { name: '말머리 거구', list: ['rb_horse'] },
  { name: '전갈 로봇 (기수)', list: ['rb_scorpion'] },
  { name: '로봇 떼', list: ['rb_skull', 'rb_skull', 'rb_drill', 'rb_drone', 'rb_drone', 'rb_horse', 'rp_remote'] },
];
function clearLab(g) {
  for (const a of g.actors) if (a.team !== 'hero' || a.rpRidden) { if (a.rpRidden) dismountScorp(g, a.rpRidden); a.dead = true; a.remove = true; a.team = 'enemy'; g.releaseToken(a); }
  const R = S(g); R.shots = [];
}
function place(g, type, x, z, sd) {
  const e = g.spawnEnemy(type, sd), p = g.player;
  e.x = x; e.z = clamp(z, LANE.zMin + .3, LANE.zMax - .3);
  const fy = g.floorAt(e.x, e.z); if (fy > -90) { e.y = fy; e.groundY = fy; }
  e.facing = e.x > p.x ? -1 : 1; e.entered = true;
  return e;
}
export function labSpawnRpFoes(g, i = null) {
  const L = g.lab; if (!L) return null;
  i = L.rpSet = i ?? ((L.rpSet ?? -1) + 1) % LAB_RP_SETS.length;
  const set = LAB_RP_SETS[i], p = g.player;
  clearLab(g);
  L.attack = true; L.count = 0;
  set.list.forEach((type, k) => { const sd = k % 2 ? -1 : 1; place(g, type, p.x + sd * (4.5 + k * .7), p.z + (k % 3 - 1) * .8, sd); });
  g.banner(`무기방: ${set.name} (T — 다음)`, 1.6);
  return set.name;
}
// 빈 전갈(바로 탈 수 있음) + 하반신 시험용 뮤턴트 둘·해골 로봇 하나
export function labEmptyScorpion(g) {
  const L = g.lab; if (!L) return null;
  const p = g.player;
  clearLab(g);
  L.attack = false; L.count = 0;
  const s = place(g, 'rb_scorpion', p.x + 1.4, p.z, 1);
  s.rpRiderInit = true; emptyScorp(s);
  place(g, 'rp_brawler', p.x + 4.2, p.z - .4, 1); place(g, 'rp_welder', p.x + 4.8, p.z + .5, 1); place(g, 'rb_skull', p.x - 3.8, p.z, -1);
  g.banner('무기방: 빈 전갈 — L로 타고 J로 꼬리 (Shift+T)', 1.8);
  return '빈 전갈';
}
export const labRpNext = g => LAB_RP_SETS[((g.lab?.rpSet ?? -1) + 1) % LAB_RP_SETS.length].name;
