// [nightclub] 지옥 나이트클럽 관객 — 검은 라텍스 전신 슈트(남 dancer_m · 여 dancer_f). '광기': 옆에서 사람이 썰려도 멍하게 계속 춤
//  1) 길 가장자리 손님 (Dancer — 진짜 캐릭터): 팀 'neutral'. 공격하지 않지만 모든 공격에 휘말림(주인공·펄리수·적·폭발·던진 몸·전기 바닥).
//     game.enemies에 안 들어감 → 구역 완료를 막지 않음, 펄리수·적의 목표가 아님, 잡기 대상 아님, 공격 차례(토큰) 안 씀.
//     맞으면 경련(쾌감 같은 몸부림)하고 다시 춤, 팔이 잘려도 남은 팔로 춤, 머리가 날아간 몸은 몇 박자 더 추다 쓰러짐. 죽으면 보통 적과 같은 고어.
//     주인공 편(주인공·펄리수·주인공이 던진 것)이 죽이면: 작은 노란 골드 글씨 '관객 +N'(GORE_BONUS.crowd) + 숨은 집계 run.stat.innocents (화면 어디에도 안 나옴 — 결말용)
//     적에게 휘말려 죽은 관객은 골드·집계 없음. 어느 쪽이든 군중 광기(frenzy)는 오름.
//  2) 먼 군중 (그림만): 길 뒤 넓은 바닥의 큐브 실루엣 무리 — 빛줄기를 등지고 출렁. 가벼운 화면에서는 수를 줄임
//  3) 공연자 (그림만): 신랑의 매달린 우리 속 춤꾼, 애완 예배당 우리 속 인간돼지
// 모델: dancer_m·dancer_f가 아직 없으면 config.js NIGHTCLUB_CROWD.models의 임시 모델(닌자 — 검은 옷)로 그림 (모델이 생기면 자동으로 바뀜)
import { NIGHTCLUB as N, NIGHTCLUB_CROWD as CR, ENEMIES } from './config.js';
import { mat4 } from './math.js';
import { Enemy } from './enemy.js';
import { getModel } from './models.js';
import { PART_ORDER } from './actor.js';
import { rng } from './nightclub.js';
import { MOB } from './nightclub_lights.js';   // [mobperf]

// 관객 모델 (진짜 모델이 있으면 그것, 없으면 임시)
export function dancerModel(r, sex) {
  const key = 'dancer_' + sex;
  try { return { key, model: getModel(r, key) }; } catch { const k = CR.models[key] ?? 'ninja'; return { key: k, model: getModel(r, k) }; }
}

// ---------------- 춤 자세 ----------------
// 동작: 0 헤드뱅잉 · 1 주먹 흔들기 · 2 두 팔 들고 뛰기 · 3 좌우로 흔들기 · 4 보깅(각진 팔) · 5 슬램(어깨 부딪히기)
// T: 관절 목표각(rz) — actor.pose와 같은 이름. 돌려줌 { lift 몸 들썩임(m), twist 허리 비틀기 }
export const MOVES = 6;
export function danceTargets(T, beat, move, ph, writhe = 0) {
  const b = beat + ph, s = Math.sin(b * Math.PI * 2), s2 = Math.sin(b * Math.PI), up = Math.max(0, s), bob = Math.abs(s2);
  let lift = bob * .05, twist = 0;
  T.legF = .12; T.legB = -.12; T.shinF = -.18 - bob * .25; T.shinB = -.18 - bob * .25; T.torso = .05; T.head = 0;
  switch (move) {
    case 0: T.torso = .3 + up * .25; T.head = .2 + up * .75; T.armF = 2.5 + up * .3; T.handF = .4; T.armB = .4; T.handB = 1.2; break;            // 헤드뱅잉 (한 손 뿔)
    case 1: T.armF = 1.7 + up * 1.1; T.handF = .3 + (1 - up) * .9; T.armB = .3; T.handB = 1.4; T.head = -.1 + up * .2; break;                     // 주먹 흔들기
    case 2: T.armF = 2.8 + s * .2; T.armB = 2.8 - s * .2; T.handF = T.handB = .25; lift = up * .22; T.shinF = T.shinB = -.15 - (1 - up) * .5; T.head = -.25; break;   // 두 팔 들고 뛰기
    case 3: twist = s * .45; T.armF = 1.1 + s * .6; T.armB = 1.1 - s * .6; T.handF = T.handB = 1.2; T.torso = s * .12; T.head = -s * .2; break;    // 좌우로 흔들기
    case 4: { const q = Math.floor(b / 2) % 2; T.armF = q ? 2.4 : 1.4; T.handF = q ? 2.2 : -1.6; T.armB = q ? 1.2 : 2.6; T.handB = q ? 2.4 : .3; T.torso = -.12; T.head = q ? .25 : -.25; twist = q ? .3 : -.3; break; }   // 보깅
    default: T.torso = .25 + s * .25; T.armF = .9 + s * .4; T.handF = 1.8; T.armB = .9 - s * .4; T.handB = 1.8; twist = s * .5; T.head = .3 + up * .3; lift = bob * .12; break;   // 슬램
  }
  if (writhe > 0) {   // 맞거나 감전된 뒤 경련 (멍한 얼굴로 몸을 비틂)
    const w = Math.min(1, writhe), j = (k) => (Math.sin(beat * 23 + k * 1.7) + Math.sin(beat * 37 + k * 2.3)) * .5 * w;
    T.torso += j(1) * .35; T.head += j(2) * .7; T.armF += j(3) * 1.1; T.armB += j(4) * 1.1; T.handF += j(5); T.handB += j(6); T.shinF += j(7) * .4; twist += j(8) * .5;
  }
  return { lift, twist };
}

// ---------------- 길 가장자리 손님 (진짜 캐릭터) ----------------
const TT = {};
export class Dancer extends Enemy {
  constructor(game, x, z, y, sex, seed) {
    super(game, 'dancer', x, z, 1);
    const R = rng(seed);
    this.team = 'neutral';                    // 적도 주인공 편도 아님 (combat tryHits: 양쪽 공격 모두 맞음)
    this.neutral = true;
    const m = dancerModel(game.r, sex); this.model = m.model; this.modelKey = m.key; this.sex = sex;
    this.scale = CR.scale[0] + R() * (CR.scale[1] - CR.scale[0]) * (sex === 'f' ? .9 : 1);
    this.radius = .3 * this.scale;
    this.y = y; this.groundY = y; this.floor = y;
    this.move = Math.floor(R() * MOVES); this.ph = R(); this.writheT = 0;
    this.facing = R() < .5 ? 1 : -1;
    this.cool = 1e9; this.think = 1e9;        // 공격하지 않음
    this.setState('dance');
  }
  writhe(k = 1) { this.writheT = Math.max(this.writheT, CR.writhe * k); }
  setState(s) {
    if (s === 'hurt' && !this.dead) this.writhe();
    super.setState(s);
  }
  // game.kill이 부름 (h = 맞은 정보): 골드·숨은 집계·광기 — [nightclub] game.js kill의 한 줄
  onKilled(h) {
    if (this.counted) return;
    this.counted = true;
    const g = this.game, at = h?.attacker, heroSide = !!at && (at.team === 'hero' || at === g.player || at === g.bot);
    if (heroSide) { g.goreBonus(this, 'crowd'); g.stat('innocents'); }   // 숨은 결말 집계 — 화면 어디에도 표시하지 않음 (docs/DESIGN.md '숨은 규칙')
    g.stage?.nightclub?.addFrenzy(N.frenzy.perCrowd);
    g.ncLaughDancer?.(this);   // [morelaugh] 근처 채찍 여전사가 깔깔
    if (h?.headless) this.headlessBeats = CR.headlessBeats;
  }
  update(dt) {
    const g = this.game;
    this.physics(dt);
    if (this.writheT > 0) this.writheT -= dt;
    if (this.state === 'headless') {          // 머리 없는 몸: 그 자리에서 몇 박자 더 춤추다 쓰러짐 (광기)
      this.vx *= .8; this.vz *= .8;
      if ((this.headlessBeats ?? 0) > 0 && this.st < (this.headlessBeats * 60 / N.bpm)) { this.writheT = Math.max(this.writheT, .2); this.pose(dt); return; }
      this.setState('dying'); this.vx = this.facing * 1.2; this.vy = 2; this.grounded = false;
    }
    if (this.updateCommon(dt)) { this.pose(dt); return; }
    if (this.state !== 'dance') this.setState('dance');
    this.vx *= .8; this.vz *= .8;
    this.pose(dt);
  }
  pose(dt) {
    if (this.state !== 'dance' && this.state !== 'headless') return super.pose(dt);
    const nc = this.game.stage?.nightclub, beat = nc ? nc.beat : this.game.time * N.bpm / 60;
    const T = TT, o = danceTargets(T, beat, this.move, this.ph, this.writheT / CR.writhe);
    const P = this.parts, k = Math.min(1, dt * 16);
    for (const n of PART_ORDER) if (P[n].alive && T[n] !== undefined) { P[n].rz += (T[n] - P[n].rz) * k; P[n].rx += (0 - P[n].rx) * k; }
    this.twist += (o.twist - this.twist) * k;
    this.hopLift = o.lift;
    this.fall += (0 - this.fall) * Math.min(1, dt * 12);
    const leanT = this.legCount() === 1 ? (this.legOK('F') ? .14 : -.14) : 0;
    this.lean += (leanT - this.lean) * Math.min(1, dt * 10);
  }
}

// ---------------- 군중 관리 (stage.nightclub.crowd) ----------------
export class ClubCrowd {
  constructor(game, lay, mesh, seed) {
    this.lay = lay; this.mesh = mesh;
    const R = rng((seed ^ 0xc40d) >>> 0), lite = game.r.software;
    // 먼 군중 실루엣
    this.far = [];
    const holes = mesh.crowdHoles ?? [];
    for (const a of mesh.crowd) {
      const n = Math.max(0, Math.round(a.n * (lite ? N.lite.crowdMul * 1.6 : 1)));
      for (let i = 0; i < n; i++) {
        const d = { x: a.x0 + R() * (a.x1 - a.x0), z: a.z0 + R() * (a.z1 - a.z0), y: a.y, ph: R(), move: Math.floor(R() * MOVES), s: .88 + R() * .2, f: R() < .45, room: a.room };
        if (holes.some(h => d.x > h.x0 && d.x < h.x1 && d.z > h.z0 && d.z < h.z1)) continue;   // [cathedral] 아케이드 기둥·신자석 자리엔 서지 않음
        this.far.push(d);
      }
    }
    this.far.sort((p, q) => p.z - q.z);
    // 길 가장자리 손님 무리 (가까이 가면 세움)
    this.edge = mesh.edge.filter((e, i) => !lite || (i % 5) < Math.round(5 * N.lite.edgeMul)).map((e, i) => ({ ...e, spawned: false, seed: (seed + i * 7919) >>> 0 }));
    this.inst = new Float32Array(CR.far.maxDraw * 16 * 7);
    this.models = { m: dancerModel(game.r, 'm').model, f: dancerModel(game.r, 'f').model };
  }
  update(dt, game) {
    this.maxCam = Math.max(this.maxCam ?? -1e9, game.camX);   // 지나온 가장 오른쪽 (무기방은 카메라가 뒤로도 가서 game.camMax를 안 씀)
    const ahead = game.camX + (game.viewHalf ?? 9) + CR.spawnAhead, behind = this.maxCam - (game.viewHalf ?? 9) - 4;
    for (const e of this.edge) {
      if (e.spawned || e.x > ahead || e.x < behind) continue;
      if (e.side === 1 && game.stage.zones.some(z => Math.abs(z.cx - e.x) < CR.frontClear)) { e.spawned = true; continue; }   // 앞쪽 가장자리 무리는 전투 화면 가운데를 가리지 않게
      e.spawned = true;
      const R = rng(e.seed), GR = MOB(game.r) ? N.clublight.mobile.group : CR.group, n = GR[0] + Math.floor(R() * (GR[1] - GR[0] + 1)), zr = CR.edgeZ[e.side];
      for (let i = 0; i < n; i++) {
        const x = e.x + (i - (n - 1) / 2) * (.75 + R() * .35), z = zr[0] + R() * (zr[1] - zr[0]);
        const y = game.stage.floorBase(x);
        const d = new Dancer(game, x, z, y, R() < .5 ? 'f' : 'm', (e.seed + i * 31) >>> 0);
        game.actors.push(d);
      }
    }
    // 지나온 화면 밖 관객 정리 (화면은 뒤로 돌아가지 않음)
    for (const a of game.actors) if (a.neutral && a.x < behind - 2) a.remove = true;
  }
  // 먼 군중 실루엣 + 공연자 (조명 다음, 캐릭터 앞에)
  draw(r, game) {
    const nc = game.stage.nightclub, beat = nc.beat, cx = game.camX, lite = r.software;
    const ib = this.inst, max = lite ? CR.far.maxDrawLite : CR.far.maxDraw;
    let n = 0, cnt = 0;
    const put = (x, y, z, s, c) => { const o = n * 7; ib[o] = x; ib[o + 1] = y; ib[o + 2] = z; ib[o + 3] = s; ib[o + 4] = c[0]; ib[o + 5] = c[1]; ib[o + 6] = c[2]; n++; };
    const LX = [.055, .05, .065], HI = [.11, .1, .13];   // 검은 라텍스 (조명을 받으면 색이 비침)
    // 앞줄(길 가까이) 몇 명은 진짜 관객 모델로 (고품질만) — 나머지는 큐브 실루엣
    const near = lite ? [] : this.far.filter(d => d.z > CR.far.modelZ && Math.abs(d.x - cx) < (game.viewHalf ?? 9) + 2).sort((p, q) => Math.abs(p.x - cx) - Math.abs(q.x - cx)).slice(0, MOB(r) ? N.clublight.mobile.farModels : CR.far.models);
    r.noShadowDraw = MOB(r);   // [clubopt] 휴대폰: 먼 관객 모델은 그림자 맵에 안 그림
    for (const d of near) {
      const T = {}, o = danceTargets(T, beat * (1 + nc.frenzy * .4), d.move, d.ph);
      mat4.identity(PM_R); mat4.translate(PM_R, d.x, d.y + o.lift, d.z); mat4.rotateY(PM_R, (d.ph - .5) * .8 + o.twist); mat4.scale(PM_R, d.s, d.s, d.s);
      drawPosed(r, d.f ? this.models.f : this.models.m, PM_R, T);
    }
    r.noShadowDraw = false;
    for (const d of this.far) {
      const hw = (15.5 - d.z) * .6 + 1.5;
      if (Math.abs(d.x - cx) > hw || near.includes(d)) continue;
      if (++cnt > max) break;
      const b = beat * (1 + nc.frenzy * .4) + d.ph, s = Math.sin(b * Math.PI * 2), up = Math.max(0, s), bob = Math.abs(Math.sin(b * Math.PI)) * .06 * d.s;
      const S = d.s * (d.f ? .93 : 1), y = d.y + bob + (d.move === 2 ? up * .18 : 0), x = d.x, z = d.z;
      // 다리 · 몸통 · 머리 (헤드뱅잉) · 팔 (동작마다 각도)
      for (const lx of [-.1, .1]) { put(x + lx * S, y + .14 * S, z, .17 * S, LX); put(x + lx * S, y + .42 * S, z, .17 * S, LX); }
      put(x, y + .74 * S, z, (d.f ? .3 : .34) * S, LX); put(x, y + 1.04 * S, z, (d.f ? .3 : .36) * S, HI);
      const hb = d.move === 0 ? up * .12 : 0;
      put(x + (d.move === 3 ? s * .05 : 0), y + 1.36 * S - hb, z + hb * .6, .26 * S, HI);
      let aF, aB;
      switch (d.move) { case 0: aF = 2.6; aB = .5; break; case 1: aF = 1.8 + up * 1.1; aB = .4; break; case 2: aF = 2.8 + s * .2; aB = 2.8 - s * .2; break; case 3: aF = 1.2 + s * .6; aB = 1.2 - s * .6; break; case 4: aF = (Math.floor(b / 2) % 2) ? 2.4 : 1.3; aB = 3.6 - aF; break; default: aF = 1 + s * .4; aB = 1 - s * .4; }
      for (const [sd, ang] of [[-1, aF], [1, aB]]) for (let k = 1; k <= 3; k++) { const L = k * .17 * S; put(x + sd * (.22 * S + Math.sin(ang) * L), y + 1.2 * S - Math.cos(ang) * L, z, .11 * S, LX); }
    }
    if (n) r.drawInstances(ib, n);
    // 공연자 (매달린 우리 속) — 관객 모델로 춤
    for (const p of this.mesh.performers) {
      if (Math.abs(p.x - cx) > (game.viewHalf ?? 9) + 6) continue;
      const T = {}, o = danceTargets(T, beat, p.kind === 'cage' ? 2 + (Math.floor(p.ph * 10) % 3) : 1, p.ph);
      mat4.identity(PM_R); mat4.translate(PM_R, p.x, p.y + .12 + o.lift, p.z); mat4.rotateY(PM_R, -.3 + o.twist); mat4.scale(PM_R, .95, .95, .95);
      drawPosed(r, this.models.f, PM_R, T);
    }
    // 애완 예배당 우리 속 인간돼지 (네 발 기본 자세로 숨쉬듯 들썩)
    if (this.mesh.pets.length) {
      let pig = null; try { pig = getModel(r, 'humanpig'); } catch { pig = null; }
      if (pig) for (const p of this.mesh.pets) {
        if (Math.abs(p.x - cx) > (game.viewHalf ?? 9) + 6) continue;
        mat4.identity(PM_R); mat4.translate(PM_R, p.x, p.y + Math.abs(Math.sin(game.time * 2 + p.ph)) * .03, p.z); mat4.rotateY(PM_R, -.42 * p.f); mat4.scale(PM_R, p.f * 1.05, 1.05, 1.05);
        drawPosed(r, pig, PM_R, {});
      }
    }
  }
}
// 모델을 관절각 T(rz)로 그림 (Actor 없이 — 공연자·우리 속 짐승)
const PM_R = mat4.create(), PM_C = new Map();
function drawPosed(r, model, root, T) {
  const mats = {};
  const get = k => {
    if (mats[k]) return mats[k];
    const mp = model.parts[k]; if (!mp) return null;
    const m = PM_C.get(k) ?? mat4.create(); PM_C.set(k, m);
    if (mp.parent) mat4.copy(m, get(mp.parent)); else mat4.copy(m, root);
    mat4.translate(m, mp.pivot[0], mp.pivot[1], mp.pivot[2]);
    mat4.rotateZ(m, T[k] ?? 0);
    mats[k] = m; return m;
  };
  for (const k of PART_ORDER) { const mp = model.parts[k]; if (!mp) continue; r.drawMesh(mp.mesh, get(k), null, 0); }
}
