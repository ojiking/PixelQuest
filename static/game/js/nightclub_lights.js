// [nightclub] 지옥 나이트클럽 조명·분위기·전기 바닥
//  ClubLights (stage.nightclub): 무빙 라이트(반투명 빛줄기 + 바닥 빛 웅덩이 + 점광원), 레이저, 미러볼 빛 조각, 유리 댄스 타일 색 돌리기,
//   네온·창·병(빛나는 정점색 'glow' 메시) 밝기, 보스 방 오르간 흰 역광·빛살·쏟아지는 불꽃, 안개막, 광기(frenzy) 섬광
//  분위기(mood): 'party' 평소 파티 조명 / 'alarm' 전투 구역 잠김 → 붉은 회전 경광 / 'boss' 보스 구역 → 오르간 흰 역광
//   자동: game.lock을 보고 정함. 직접 바꾸려면 stage.nightclub.setMood('alarm') (null = 다시 자동)
//  광기(frenzy 0~1): 이 근처에서 적·관객이 죽을수록 오름 → 춤 박자·조명 흔들림이 빨라지고 높으면 흰 섬광 (addFrenzy)
//  전기 바닥: spawnElectricZone(game, x, z, opt) — 전기 쇠창살 함정과 (다음 작업의) 전류 폭탄이 같이 씀. 어느 스테이지에서도 동작(무기방 포함)
// 가벼운 화면(renderer.software): [clublight-lite] 고품질과 같은 더하기 혼합 빛 도형·어두운 환경광을 쓰되 셰이더 스포트라이트·반사 대신 바닥에 눕힌 빛 웅덩이·반사 줄무늬 판
//  (config.js NIGHTCLUB.clublight.lite — on을 끄면 예전 단색 원뿔·원판·안개막 그림, NIGHTCLUB.lite)
import { NIGHTCLUB as N, NIGHTCLUB_TRAPS as NT, LANE, RENDER } from './config.js';
import { mat4, sign } from './math.js';
import { MeshBuilder, FACES } from './voxel.js';
import { chunkVisible } from './env.js';
import { applyHit } from './combat.js';
import { partAt } from './nightclub.js';

const IDM = mat4.create(), M = mat4.create(), OUT_T = [1, 1, 1, -1], FIRE_T = [1, 1, 1, -1];
const GLOW = (k, c = null) => [c ? c[0] * k : k, c ? c[1] * k : k, c ? c[2] * k : k, -1];   // gl.js 빛나는 정점색 모드 (tint.a = -1)
const lerp = (a, b, t) => a + (b - a) * t;
// [clublight-lite] 예전 가벼운 그림(단색 원뿔·원판·안개막)을 쓰는지: 그래픽카드 없는 화면 + NIGHTCLUB.clublight.lite.on 꺼짐일 때만
//  (켜지면 가벼운 화면도 고품질과 같은 더하기 혼합 빛 도형·어두운 환경광·셰이더 조명을 쓰고, 비싼 것만 값싼 것으로 바꿈 — 바닥 빛 웅덩이·반사 줄무늬 판)
const SOFT = r => r.software && !N.clublight.lite.on;
export const MOB = r => !!(r && !r.software && r.mobile && N.clublight.mobile?.on);   // [mobperf] 휴대폰 고품질 경로: 스포트라이트는 바닥 빛 웅덩이 판, 반사·횃불 점광원·관객 수를 줄임
const col = n => N.glow[n] ?? N.glow.white;
// [tame] 무빙 라이트 눈부심 줄이기 (2026-12-03 사용자 "색상 스포트라이트가 너무 강렬해 캐릭 움직임 파악 방해 · 흰색 조명은 눈이 부시다"):
//  빛 색이 흰색에 가까울수록(세 성분 중 가장 작은 값이 클수록) 더 줄임 — config.js NIGHTCLUB.clublight.tame
const tameK = (c, k) => { const T = N.clublight.tame; return k * (1 - T.white * Math.min(c[0], c[1], c[2])); };

// ---------------- 공용 메시 (렌더러마다 한 번) ----------------
const SHAPES = new WeakMap();
function shapes(r) {
  let s = SHAPES.get(r);
  if (s) return s;
  const raw = (mb, pts) => {   // 사각형(또는 삼각형: 마지막 점 반복)
    const base = mb.n;
    for (const p of pts) { mb.pos.push(p[0], p[1], p[2]); mb.nrm.push(0, 1, 0); mb.col.push(1, 1, 1); mb.col2.push(1, 1, 1); mb.strip.push(0); }
    mb.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); mb.n += 4;
  };
  // 원뿔: 꼭짓점 (0,0,0), 축 -y, 길이 1, 바닥 반지름 1
  const cone = new MeshBuilder(), n = 14;
  for (let i = 0; i < n; i++) { const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2; raw(cone, [[0, 0, 0], [Math.cos(a0), -1, Math.sin(a0)], [Math.cos(a1), -1, Math.sin(a1)], [0, 0, 0]]); }
  // 원판 (바닥 빛 웅덩이): xz 평면, 반지름 1, 가운데가 진하게 (두 겹)
  const disc = new MeshBuilder(), disc2 = new MeshBuilder(), m = 20;
  for (let i = 0; i < m; i++) { const a0 = i / m * Math.PI * 2, a1 = (i + 1) / m * Math.PI * 2; raw(disc, [[0, 0, 0], [Math.cos(a0), 0, Math.sin(a0)], [Math.cos(a1), 0, Math.sin(a1)], [0, 0, 0]]); raw(disc2, [[0, 0, 0], [Math.cos(a0) * .55, 0, Math.sin(a0) * .55], [Math.cos(a1) * .55, 0, Math.sin(a1) * .55], [0, 0, 0]]); }
  // 가는 막대 (레이저): 축 -y, 길이 1, 반폭 1
  const rod = new MeshBuilder();
  for (const f of FACES) rod.quad(f, -1, -1, -1, 2, 1, 2, [1, 1, 1]);
  // 빛살 부채 (오르간 흰 역광): 가운데에서 바깥으로 쐐기 16개 (사이사이 빔), xy 평면, 반지름 1
  const fan = new MeshBuilder();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI - .05, w = .045 + (i % 3) * .02; raw(fan, [[0, 0, 0], [Math.cos(a - w), Math.sin(a - w), 0], [Math.cos(a + w), Math.sin(a + w), 0], [0, 0, 0]]); }
  // 안개막: x -1..1, y 0..1, z 0 (+z를 봄)
  const card = new MeshBuilder();
  card.quad(FACES[4], -1, 0, -1, 2, 1, 1, [1, 1, 1]);
  // 미러볼: 작은 거울 조각 구 (빛을 받는 메시, 반지름 1)
  const ball = new MeshBuilder();
  for (let la = -7; la <= 7; la++) for (let lo = 0; lo < 16; lo++) {
    const t = la / 8 * Math.PI / 2, p = lo / 16 * Math.PI * 2, x = Math.cos(t) * Math.cos(p), y = Math.sin(t), z = Math.cos(t) * Math.sin(p);
    const k = .55 + ((la * 7 + lo * 13) % 5) * .11;
    for (const f of FACES) if (f.n[1] !== -1 && f.n[2] !== -1) ball.quad(f, x - .11, y - .11, z - .11, .22, .22, .22, [k, k, k * 1.05]);
  }
  // [clublight] 빛 도형 판 (고품질: 카메라를 향해 세워 그림, 정점색 xy = 판 안 좌표 → gl.js uBeam 셰이더가 부드러운 빛으로)
  //  beam: 사다리꼴 (렌즈 쪽 폭 BEAM_K0, 끝 폭 1) · strip: 직사각형 (레이저·연기) — 둘 다 x 옆 -1~1, 축 -y 0~1, 길이 방향 8칸 · sprite: 정사각형 빛망울
  const strip = (k0) => { const mb = new MeshBuilder(), nt = 8, nu = 4;
    for (let i = 0; i < nt; i++) for (let j = 0; j < nu; j++) {
      const t0 = i / nt, t1 = (i + 1) / nt, u0 = j / nu * 2 - 1, u1 = (j + 1) / nu * 2 - 1, w0 = k0 + (1 - k0) * t0, w1 = k0 + (1 - k0) * t1, b = mb.n;
      for (const [u, t, w] of [[u0, t0, w0], [u1, t0, w0], [u1, t1, w1], [u0, t1, w1]]) { mb.pos.push(u * w, -t, 0); mb.nrm.push(0, 0, 1); mb.col.push(u, t, 0); mb.col2.push(u, t, 0); mb.strip.push(0); }
      mb.idx.push(b, b + 1, b + 2, b, b + 2, b + 3); mb.n += 4;
    }
    return mb; };
  const sprite = new MeshBuilder();
  { const b = 0; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { sprite.pos.push(u, v, 0); sprite.nrm.push(0, 0, 1); sprite.col.push(u, v, 0); sprite.col2.push(u, v, 0); sprite.strip.push(0); } sprite.idx.push(b, b + 1, b + 2, b, b + 2, b + 3); sprite.n = 4; }
  // [keylight] 가운데 주 조명 기구: 이중 트러스 고리 + 매단 쇠줄 (어두운 쇠) / 고리 밑 렌즈 (빛나는 정점색) — 미터 단위 그대로 (복셀이 납작해지지 않게)
  // [indoorvis] 2026-12-03 기획 '비주얼 개선': 회색 도넛처럼 떠 보이던 트러스 고리 → 고딕 쇠 촛대 왕관 샹들리에 (원화 v5_ingame 촛불 샹들리에).
  //  검은 연철 고리 두 겹 + 위로 솟은 가시 왕관 + 고리 위 촛불(불꽃은 rigC — 분위기와 무관한 촛불빛) + 아래로 늘어진 가시 + 굵은 사슬 넷. 렌즈(rigL)는 고리 밑에 그대로(주 조명의 근원)
  const RG = N.clublight.key.rig, CH = RG.crown ?? {}, rig = new MeshBuilder(), rigL = new MeshBuilder(), rigC = new MeshBuilder(), cube = (mb, x, y, z, w, h, d, c) => { for (const f of FACES) mb.quad(f, x - w / 2, y - h / 2, z - d / 2, w, h, d, c); };
  const IRN = CH.iron ?? [.075, .065, .07], IRN2 = CH.iron2 ?? [.11, .09, .085], WAX = CH.wax ?? [.62, .56, .46];
  for (let i = 0, nn = 40; i < nn; i++) {
    const a = i / nn * Math.PI * 2, x = Math.cos(a) * RG.r, z = Math.sin(a) * RG.r * .8;
    cube(rig, x, 0, z, .17, .09, .17, IRN); cube(rig, x, .3, z, .15, .07, .15, IRN2);                                           // 아래·위 고리
    if (i % 2 === 0) cube(rig, x, .15, z, .04, .24, .04, IRN);                                                                     // 고리 사이 살
    if (i % 4 === 0) { cube(rig, x, .42, z, .07, .16, .07, IRN); cube(rig, x, .58, z, .04, .16, .04, IRN2); cube(rig, x, .7, z, .02, .1, .02, IRN2); }   // 가시 왕관
    if (i % 4 === 2) { const h = .14 + (i % 8 === 2 ? .08 : 0); cube(rig, x, .34 + .02, z, .1, .03, .1, IRN2); cube(rig, x, .38 + h / 2, z, .065, h, .065, WAX); cube(rig, x + .035, .38 + h * .3, z, .02, h * .6, .02, WAX);   // 초 + 촛농
      cube(rigC, x, .38 + h + .05, z, .045, .09, .045, [1, .9, .55]); cube(rigC, x, .38 + h + .12, z, .025, .06, .025, [1, .55, .2]); }   // 불꽃 (심 → 끝)
    if (i % 5 === 0) { cube(rig, x, -.12, z, .05, .14, .05, IRN); cube(rig, x, -.24, z, .025, .12, .025, IRN2); }                  // 아래로 늘어진 가시
  }
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + .4; for (let y = .34; y < 3.2; y += .16) { const k = 1 - y * .12, o = (Math.round(y / .16) & 1) ? .06 : .035; cube(rig, Math.cos(a) * RG.r * k, y, Math.sin(a) * RG.r * .8 * k, o, .12, .095 - o + .035, IRN); } }   // 굵은 사슬 (고리가 엇갈림)
  for (let k = 0; k < 4; k++) cube(rig, 0, 3.15 - k * .06, 0, .22 - k * .04, .06, .22 - k * .04, IRN2);                                // 사슬이 모이는 꼭지
  for (let i = 0; i < RG.lamps; i++) { const a = (i + .5) / RG.lamps * Math.PI * 2, x = Math.cos(a) * RG.r * .82, z = Math.sin(a) * RG.r * .8 * .82; cube(rig, x, -.08, z, .17, .12, .17, IRN); cube(rigL, x, -.16, z, .12, .04, .12, [1, 1, 1]); }   // 렌즈 (고리 안쪽 밑)
  s = { rig: rig.build(r), rigL: rigL.build(r), rigC: rigC.build(r), cone: cone.build(r), disc: disc.build(r), disc2: disc2.build(r), rod: rod.build(r), fan: fan.build(r), card: card.build(r), ball: ball.build(r),
        beam: strip(BEAM_K0).build(r), strip: strip(1).build(r), sprite: sprite.build(r) };
  SHAPES.set(r, s);
  return s;
}

// [clublight] 판 a→b를 카메라 쪽으로 세운 행렬 (판의 -y 축 = a→b, x 축 = 화면에서 옆, 반폭 rad)
const BEAM_K0 = .12;   // 빛줄기 판의 렌즈 쪽 폭 비율
function bill(out, ax, ay, az, bx, by, bz, rad, eye) {
  let dx = bx - ax, dy = by - ay, dz = bz - az; const len = Math.hypot(dx, dy, dz) || 1; dx /= len; dy /= len; dz /= len;
  const vx = eye[0] - (ax + bx) / 2, vy = eye[1] - (ay + by) / 2, vz = eye[2] - (az + bz) / 2;
  let ux = dy * vz - dz * vy, uy = dz * vx - dx * vz, uz = dx * vy - dy * vx; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
  out[0] = ux * rad; out[1] = uy * rad; out[2] = uz * rad; out[3] = 0;
  out[4] = -dx * len; out[5] = -dy * len; out[6] = -dz * len; out[7] = 0;
  out[8] = uy * dz - uz * dy; out[9] = uz * dx - ux * dz; out[10] = ux * dy - uy * dx; out[11] = 0;
  out[12] = ax; out[13] = ay; out[14] = az; out[15] = 1;
  return out;
}
// [clublight] 화면을 향한 빛망울 행렬 (game.view의 오른쪽·위 축), 반지름 rad
function spr(out, view, x, y, z, rad) {
  out[0] = view[0] * rad; out[1] = view[4] * rad; out[2] = view[8] * rad; out[3] = 0;
  out[4] = view[1] * rad; out[5] = view[5] * rad; out[6] = view[9] * rad; out[7] = 0;
  out[8] = view[2]; out[9] = view[6]; out[10] = view[10]; out[11] = 0;
  out[12] = x; out[13] = y; out[14] = z; out[15] = 1;
  return out;
}
const BEAM = [1, 0, .2, 1], LASER = [3, 0, 0, 0], GLOWB = [4, 0, .6, 0], SMOKE = [5, 0, 1.5, 0], POOL = [7, 0, 0, 0], HALOB = [4, 0, 0, 0];   // HALOB: [ncread] 흰 심 없는 넓은 빛무리
   // POOL: [clublight-lite] 바닥 빛 웅덩이 (흰 심 없음)   // gl.js uBeam [모드, 바닥 높이, 끝 밝기/흰 심/아래 불빛, 안개 결]
export { bill, spr, BEAM_K0 };

// p에서 방향 d로 len만큼 뻗는 모양 행렬 (모양의 -y 축 = d), 굵기 rad
function aim(out, px, py, pz, dx, dy, dz, len, rad) {
  const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
  let ux = dy * 1 - dz * 0, uy = dz * 0 - dx * 1, uz = 0;   // u = d × (0,0,1)
  let ul = Math.hypot(ux, uy, uz);
  if (ul < 1e-3) { ux = 0; uy = dz; uz = -dy; ul = Math.hypot(ux, uy, uz) || 1; }   // d × (1,0,0)
  ux /= ul; uy /= ul; uz /= ul;
  const wx = uy * dz - uz * dy, wy = uz * dx - ux * dz, wz = ux * dy - uy * dx;
  out[0] = ux * rad; out[1] = uy * rad; out[2] = uz * rad; out[3] = 0;
  out[4] = -dx * len; out[5] = -dy * len; out[6] = -dz * len; out[7] = 0;
  out[8] = wx * rad; out[9] = wy * rad; out[10] = wz * rad; out[11] = 0;
  out[12] = px; out[13] = py; out[14] = pz; out[15] = 1;
  return out;
}

// ---------------- 조명 조종 ----------------
export class ClubLights {
  constructor(game, stage, lay, mesh) {
    this.stage = stage; this.lay = lay; this.mesh = mesh;
    this.fx = mesh.fixtures;
    this.spots = this.fx.filter(f => f.kind === 'spot');
    this.lasers = this.fx.filter(f => f.kind === 'laser');
    this.balls = this.fx.filter(f => f.kind === 'ball');
    this.lamps = this.fx.filter(f => f.kind === 'lamp');
    this.torches = mesh.torches ?? []; this.embers = [];   // [torch] 벽 횃불 불꽃 자리 · 날리는 불티
    this.mood = 'party'; this.forced = null; this.k = { party: 1, alarm: 0, boss: 0 };   // 분위기 섞임 정도 (부드럽게 바뀜)
    this.frenzy = 0; this.kills0 = game.run?.kills ?? 0; this.strobe = 0; this.strobeT = 0;
    this.t = 0; this.beat = 0;
    this.sparks = []; this.sparkAcc = 0;
    this.inst = new Float32Array(6000 * 7);
    this.baseLight = JSON.parse(JSON.stringify(N.env.light));
    this.light = stage.biome.light = JSON.parse(JSON.stringify(N.env.light));
    this.x = undefined; this.z = undefined;   // stage.traps 안에 있음 (safeSpot이 함정 자리로 보지 않게)
    this.cur = [];                            // 이번 프레임 빛 웅덩이 (점광원 후보)
    // 뒤 벽 업라이트 (벽을 물들이는 색 빛 — 먼 군중이 그 앞에서 실루엣으로 보이게) + 젖은 바닥에 비친 줄
    this.gates = mesh.gates.map(g => ({ ...g, open: 0, cueT: 0 }));   // 계단 철문 (open 0~1)
    this.focusT = 0; this.focus = null;                                  // 층 주인 입장: 조명이 모임
    this.washes = [];
    for (const p of lay.parts) {
      const yb = p.room === 'crypt' ? N.cryptY : 0, pal = p.def.pal, W = N.wash;
      let i = 0;
      if (p.room === 'stair') continue;
      for (let x = p.a + 1.8; x < p.b - 1; x += W.every, i++) this.washes.push({ x, y: p.y + yb, z: p.def.backZ + .4, col: pal[i % pal.length], ph: (i * .37) % 1, room: p.room });
    }
    for (const q of mesh.piers ?? []) this.washes.push({ x: q.x, y: q.y, z: q.z, col: q.col, ph: (q.x * .13) % 1, room: q.room, h: q.h, pier: true });   // [cathedral] 아케이드 기둥 업라이트 (기둥 앞을 타고 오르는 빛줄기)
  }
  // 분위기 직접 정하기 ('party'|'alarm'|'boss', null = 자동 — 구역 잠김을 따름)
  setMood(m) { this.forced = m || null; if (m) this.mood = m; }
  // 광기 올리기 (적·관객이 죽을 때): 학살이 곧 파티
  addFrenzy(v) { this.frenzy = Math.min(N.frenzy.max, this.frenzy + v); }
  // 그 자리 바닥 높이 (그림용: 런웨이 무대 밖 바닥은 0)
  yAt(x, z) { const p = partAt(this.lay, x); if (p.room === 'runway' && (z < -4.7 || z >= 5.2) && !this.lay.ramps.some(q => x >= q.a && x < q.b)) return p.y; return this.stage.floorBase(x); }

  update(dt, game) {
    this.t += dt;
    // 분위기: 보스 구역 → boss, 다른 전투 구역 → alarm, 아니면 party
    if (!this.forced) this.mood = game.lock ? (game.lock.zone?.boss ? 'boss' : 'alarm') : 'party';
    const fade = N.mood[this.mood].fade;
    for (const m of ['party', 'alarm', 'boss']) this.k[m] += ((m === this.mood ? 1 : 0) - this.k[m]) * Math.min(1, dt * fade * 2);
    // 광기: 처치 수가 늘면 오름, 천천히 식음
    const kills = game.run?.kills ?? 0;
    if (kills > this.kills0) { this.addFrenzy((kills - this.kills0) * N.frenzy.perKill); this.kills0 = kills; }
    this.frenzy = Math.max(0, this.frenzy - N.frenzy.decay * dt);
    this.beat += dt * N.bpm / 60 * (1 + this.frenzy * .7);
    // 섬광 (광기가 높을 때)
    const S = N.strobe;
    this.strobe = 0;
    if (this.frenzy > S.from) { this.strobeT -= dt; if (this.strobeT <= 0) { this.strobeT = 1 / S.rate * (.6 + Math.random() * .8); this.strobe = S.k * N.clublight.tame.strobe * (this.frenzy - S.from) / (1 - S.from) + .15; } }
    // 환경광 (분위기 섞기 + 경보 점멸 + 섬광)
    const K = this.k, MD = N.mood, flash = K.alarm * (Math.sin(this.t * MD.alarm.flash * Math.PI * 2) > 0 ? 1 : MD.alarm.flashDim ?? .55);   // [fightlit] 점멸해도 덜 어두워지게
    const hq = !SOFT(game.r), CL = N.clublight;   // [clublight] 고품질: 환경광을 확 낮춤 (조명 기구가 빛의 대부분)
    for (const key of ['sky', 'ground', 'sun']) for (let i = 0; i < 3; i++) {
      const amb = MD.party.amb[i] * K.party + MD.alarm.amb[i] * (K.alarm ? flash / Math.max(.01, K.alarm) * K.alarm : 0) + MD.boss.amb[i] * K.boss;
      this.light[key][i] = this.baseLight[key][i] * Math.max(.3, amb) * (1 + this.strobe * 2.5) * (hq ? (key === 'sun' ? CL.sun : CL.amb * (game.r.software ? CL.lite.amb : 1)) : 1);   // [clublight-lite] 가벼운 화면은 감쇠가 달라 조금 밝게
    }
    if (hq) {   // [clublight] 분위기별 바닥 안개 색 (낮고 먼 곳일수록 짙음)
      const b = this.stage.biome, F = CL.fog;
      b.heroLight = CL.heroLight;
      b.fog = b.fog === N.env.fog ? [...N.env.fog] : b.fog; b.hfog = CL.hfog;
      for (let i = 0; i < 3; i++) b.fog[i] = (F.party[i] * K.party + F.alarm[i] * K.alarm * (.6 + .4 * flash) + F.boss[i] * K.boss) * (1 + this.strobe * 3);
    }
    // 보스 방 불꽃: 트러스에서 쏟아짐
    if (K.boss > .3 && this.mesh.apse) {
      const lite = game.r.software, rate = (lite ? N.sparks.rateLite : N.sparks.rate) * K.boss, src = this.spots.filter(s => s.room === 'apse');
      this.sparkAcc += dt * rate;
      while (this.sparkAcc >= 1 && src.length) { this.sparkAcc--; const s = src[Math.floor(Math.random() * src.length)]; this.sparks.push({ x: s.x + (Math.random() - .5) * .3, y: s.y + .1, z: s.z + (Math.random() - .5) * .3, vx: (Math.random() - .5) * 1.2, vy: -Math.random() * .5, vz: (Math.random() - .5) * 1.2 + .3, t: N.sparks.life * (.6 + Math.random() * .5), b: 0 }); }
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i]; p.t -= dt; if (p.t <= 0) { this.sparks.splice(i, 1); continue; }
      p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const fy = this.yAt(p.x, p.z); if (p.y < fy + .02 && p.vy < 0) { p.y = fy + .02; p.vy *= -.3; p.vx *= .5; p.vz *= .5; p.b++; }
    }
    // 계단 철문: 그 층 구역을 깨면 덜컹거리며 올라감 + 계단에 핀 조명·군중 환호 (다음 층으로 가라는 신호 — 글씨 없음)
    for (const g of this.gates) {
      const want = game.zoneIdx > g.zone && !(game.lock && game.lock.zone === game.stage.zones[g.zone]) ? 1 : 0;
      if (want && g.open === 0 && g.cueT <= 0) { g.cueT = 4; this.addFrenzy(N.gate.cheer); game.sfx?.('clang'); game.shake?.(.12); }
      g.open = Math.max(0, Math.min(1, g.open + (want ? 1 : -1) * dt / N.gate.open));
      if (g.cueT > 0) g.cueT -= dt;
      if (want && g.open < 1 && Math.random() < dt * 12) game.debris?.sparks?.(g.x, g.y + .2, (Math.random() - .5) * 8, 0xffc070, 2, 2);   // 철문이 갈리며 튀는 불꽃
    }
    // 층 주인 입장: 마지막 웨이브가 시작되면 그 방 조명이 모두 주인에게 모임 (N.master.focus초)
    const LK = game.lock;
    if (LK?.zone?.master && LK.wave === LK.zone.waves.length - 1 && !LK.masterCue) { LK.masterCue = true; this.focusT = N.master.focus; this.focusType = LK.zone.master; this.addFrenzy(.2); }
    if (this.focusT > 0) { this.focusT -= dt; const m = game.enemies.filter(e => e.type === this.focusType && !e.dead).pop(); this.focus = m ? { x: m.x, z: m.z } : (this.focus ?? { x: LK?.cx ?? game.camX, z: .5 }); } else this.focus = null;   // 주인을 못 찾으면(아직 안 나옴) 화면 가운데
    // 무빙 라이트 목표 (빛 웅덩이) 계산
    this.cur.length = 0;
    const cx = game.camX, vh = (game.viewHalf ?? 9) + 5, sw = N.spot.sweep, fr = 1 + this.frenzy * 1.5;
    for (const s of this.spots) {
      if (Math.abs(s.x - cx) > vh + 4) { s.vis = false; continue; }
      s.vis = true;
      const t = this.t * s.sp * fr + s.ph;
      // party: 8자 흔들기 / alarm: 제자리 둘레를 빙빙 (경광등) / boss: 제단 앞 아레나를 천천히 훑음
      const px = s.bx + Math.sin(t) * sw[0], pz = s.bz + Math.cos(t * .83 + s.ph) * sw[1];
      const ar = this.t * MD.alarm.spin + s.ph, ax = s.x + Math.cos(ar) * 2.6, az = .2 + Math.sin(ar) * 2.8;
      const bc = this.mesh.apse ? this.mesh.apse.cx : s.x, bx = (s.room === 'apse' ? bc : s.x) + Math.sin(this.t * .35 + s.ph) * 4.5, bz = .3 + Math.cos(this.t * .27 + s.ph * 2) * 2.4;
      s.tx = px * K.party + ax * K.alarm + bx * K.boss; s.tz = pz * K.party + az * K.alarm + bz * K.boss;
      if (this.focus) { const f = Math.min(1, this.focusT * 2, (N.master.focus - this.focusT) * 3); s.tx += (this.focus.x + Math.sin(s.ph * 5) * .4 - s.tx) * f; s.tz += (this.focus.z + Math.cos(s.ph * 5) * .3 - s.tz) * f; }   // 층 주인에게 핀 조명
      s.tz = Math.max(LANE.zMin - 2, Math.min(5.4, s.tz));
      s.ty = this.yAt(s.tx, s.tz);
      const pc = col(s.col), rc = col('red'), wc = col('white');
      // 색: party = 방 색 (8박마다 이웃 색과 바뀌기도) / alarm = 빨강 점멸 / boss = 흰색
      const swap = Math.floor(this.beat / 8 + s.ph) % 3 === 0 && s.part.def.pal.length > 1 ? col(s.part.def.pal[(s.part.def.pal.indexOf(s.col) + 1) % s.part.def.pal.length]) : pc;
      const ak = K.alarm * (Math.sin(ar * 2) > -.2 ? 1 : .35);
      s.c = [swap[0] * K.party + rc[0] * ak + wc[0] * K.boss, swap[1] * K.party + rc[1] * ak + wc[1] * K.boss, swap[2] * K.party + rc[2] * ak + wc[2] * K.boss];
      s.int = (K.party + K.alarm * .9 + K.boss * 1.1) * (1 + this.strobe) * (this.focus ? 1.3 : 1);
      if (this.focus) { const w = col('white'), f = Math.min(1, this.focusT); s.c = [s.c[0] + (w[0] - s.c[0]) * f * .6, s.c[1] + (w[1] - s.c[1]) * f * .6, s.c[2] + (w[2] - s.c[2]) * f * .6]; }
      this.cur.push(s);
    }
    this.updateTorches(dt, game);   // [torch]
    this.updateKey(dt, game);   // [keylight]
    this.crowd?.update(dt, game);
  }

  // [keylight] 방 가운데 주 조명: 잠긴 전투 구역 가운데(아니면 지금 방 구역 가운데 — 카메라 쪽으로 follow m까지) 위로 부드럽게 따라감, 방 종류·분위기별 세기·색
  updateKey(dt, game) {
    const KY = N.clublight.key, K = this.k, cx = game.camX, part = partAt(this.lay, cx);
    const z = this.lay.zones.find(q => q.part === part.key) ?? this.lay.zones.reduce((b, q) => !b || Math.abs(q.cx - cx) < Math.abs(b.cx - cx) ? q : b, null);   // [keyfix] 구역 없는 방이면 가장 가까운 구역
    // [keyfix] 기구는 천장에 매단 고정물 — 카메라·주인공을 따라 움직이지 않음 (2026-12-03 사용자 "샹들리에 비슷한 게 나를 따라온다")
    //  잠긴 구역 가운데, 아니면 지금 방 구역 가운데에 고정. 방이 바뀌면 그 자리로 옮겨 다시 서서히 켜짐 (미끄러지듯 날아가지 않게)
    const tx = z ? z.cx : game.lock ? game.lock.cx : (this.key?.x ?? cx);
    const tk = KY.rooms[part.room] ?? 1, f = Math.min(1, dt * KY.speed);
    const ky = this.key ??= { x: tx, y: this.stage.floorBase(tx), k: tk };
    if (Math.abs(tx - ky.x) > .01) { ky.x = tx; ky.y = this.stage.floorBase(tx); ky.k = 0; }
    ky.k += (tk - ky.k) * f;
  }
  // [keylight] 지금 분위기의 주 조명 색 (세기 없이, 기구 렌즈·빛기둥용)
  keyCol() { const C = N.clublight.key.c, K = this.k, o = this.keyC ??= [0, 0, 0]; for (let i = 0; i < 3; i++) o[i] = C.party[i] * K.party + C.alarm[i] * K.alarm + C.boss[i] * K.boss; return o; }

  // [torch] 벽 횃불: 화면 근처 횃불만 불티를 날림 (위로 떠오르며 흔들리다 사라짐) · 일렁임 값(fl)은 불꽃·불빛이 같이 씀
  torchFlick(q) { const t = this.t * N.torch.flick + q.ph; return .5 + .28 * Math.sin(t) + .14 * Math.sin(t * 2.37 + 1.3) + .08 * Math.sin(t * 5.1 + q.ph * 3); }
  updateTorches(dt, game) {
    const T = N.torch, cx = game.camX, vh = (game.viewHalf ?? 9) + 2, E = this.embers;
    for (const q of this.torches) {
      if (Math.abs(q.x - cx) > vh) continue;
      if (Math.random() < dt * T.sparks) E.push({ x: q.x + (Math.random() - .5) * .12, y: q.y + .25, z: q.z + (Math.random() - .5) * .12, vx: (Math.random() - .5) * .3, vy: .6 + Math.random() * .7, vz: (Math.random() - .5) * .3, t: T.sparkLife * (.5 + Math.random() * .5), ph: Math.random() * 6.28 });
    }
    for (let i = E.length - 1; i >= 0; i--) { const e = E[i]; e.t -= dt; if (e.t <= 0) { E.splice(i, 1); continue; } e.x += (e.vx + Math.sin(this.t * 6 + e.ph) * .25) * dt; e.y += e.vy * dt; e.z += e.vz * dt; e.vy *= 1 - dt * .8; }
  }
  // [torch] 횃불 불빛 세기 (분위기 섞기 × 일렁임)
  torchK(q) { const M = N.torch.mood, K = this.k; return N.torch.light[1] * (M.party * K.party + M.alarm * K.alarm + M.boss * K.boss) * (.78 + .44 * this.torchFlick(q)); }
  // 점광원 (game.collectLights가 부름): 화면 안 빛 웅덩이 중 카메라 가까운 것부터 maxLights개 + 보스 역광 + 바 펜던트 등
  pushLights(out, game) {
    const S = N.spot, cx = game.camX;
    const list = this.cur.filter(s => Math.abs(s.tx - cx) < (game.viewHalf ?? 9) + 2).sort((p, q) => Math.abs(p.tx - cx) - Math.abs(q.tx - cx));
    if (SOFT(game.r)) for (const s of list.slice(0, S.maxLights)) out.push({ x: s.tx, y: s.ty + 1.7, z: s.tz, r: S.lightR, k: S.lightK * s.int, c: s.c });
    else if (game.r.software || MOB(game.r)) { const LT = N.clublight.lite; for (const s of list.slice(0, game.r.software ? LT.poolLights : N.clublight.mobile.poolLights)) out.push({ x: s.tx, y: s.ty + LT.poolLightY, z: s.tz, r: LT.poolLightR, k: tameK(s.c, LT.poolLightK * N.clublight.tame.light) * s.int * (game.r.software ? 1 : N.clublight.mobile.poolLightK), c: s.c }); }   // [clublight] 고품질은 셰이더 스포트라이트(shaderEnv)가 대신 · [clublight-lite] 가벼운 화면은 빛 웅덩이 위 색 점광원 (캐릭터가 조명 색을 받음)
    if (this.k.boss > .05 && this.mesh.organ && Math.abs(this.mesh.organ.x - cx) < 16) { const og = this.mesh.organ, OL = game.r.software ? N.organ.light.lite : N.organ.light.hq; out.push({ x: og.x, y: og.y + OL[0], z: OL[1], r: OL[2], k: OL[3] * this.k.boss, c: [1, .97, .92] }); }   // [organ] 보스 오르간 역광 점광원 (예전엔 층 높이 og.y를 빼먹어 바닥 한참 아래에 있었음)
    for (const v of this.mesh.views) if (cx > v.a - 9 && cx < v.b + 9) { const O = N.outside.light, py = game.player?.y ?? v.y; out.push({ x: Math.max(v.a + 1, Math.min(v.b - 1, game.player?.x ?? cx)) - 1.5, y: py + 3.5, z: -6.2, r: O.r, k: O.k, c: O.c }); }   // 깨진 창으로 드는 달빛 (주인공 윤곽에 차가운 빛)
    for (const g of this.gates) if (g.cueT > 0 || (g.open > .5 && Math.abs(g.x - cx) < 14)) out.push({ x: g.x + 1.6, y: g.y + 2.2, z: N.stairs.z0 - .5, r: 6, k: 1.4, c: [1, .9, .7] });   // 열린 계단 입구를 비춤 ([stairs] 좁은 계단 뒤 난간 쪽 — 주인공이 하얗게 날아가지 않게)
    for (const l of this.lamps) if (Math.abs(l.x - cx) < (game.viewHalf ?? 9)) out.push({ x: l.x, y: l.y, z: l.z, r: 4, k: .9 * this.k.party + .3, c: col('amber') });
    { const T = N.torch, L = T.light, n = game.r.software ? T.liteLights : MOB(game.r) ? N.clublight.mobile.torchLights : T.lights, vh = (game.viewHalf ?? 9) + 1;   // [torch] 벽 횃불 따뜻한 불빛 (화면 가까운 것부터 n개 — 벽·바닥에 주황 빛 웅덩이, 일렁임)
      const ts = this.torches.filter(q => Math.abs(q.x - cx) < vh).sort((p, q) => Math.abs(p.x - cx) - Math.abs(q.x - cx));
      for (let i = 0; i < Math.min(n, ts.length); i++) { const q = ts[i]; out.push({ x: q.x, y: q.y + L[3], z: q.z + L[2], r: L[0], k: this.torchK(q), c: T.c }); } }
  }

  // [ncread] 캐릭터마다 셰이더 조명 값 [채움, 키 라이트, 적 윤곽, 받은 빛 배율] — 주인공 편 · 살아 있는 적 · 시체 · 관객(어둡게, 배경처럼)
  actorLight(a, r) {
    if (SOFT(r)) return null;
    const A = r.software ? (this.actL ??= { ...N.clublight.actor, ...N.clublight.lite.actor }) : N.clublight.actor;
    return a.neutral ? A.crowd : a.team === 'hero' ? A.hero : a.dead ? A.corpse : A.foe;
  }

  // [clublight] 고품질 셰이더용 조명 목록 (game.render → renderer.begin env.club): 스포트라이트(무빙 라이트) · 젖은 바닥에 비칠 밝은 것 · 윤곽 빛 색
  shaderEnv(game, eye) {
    this.eye = eye;
    if (SOFT(game.r)) { this.post = null; return null; }
    const CL = N.clublight, cx = game.camX, e = this.senv ??= { spots: [], refl: [], rimC: [1, .94, .84], k: CL.pointK, spec: CL.spec };
    const LT = CL.lite, lite = e.lite = !!game.r.software;   // [clublight-lite] 가벼운 화면: 스포트라이트·반사 수를 줄이고 셰이더 안에서 색 보정
    if (lite) e.grade ??= { ...RENDER.grade, ...CL.post.grade, ...LT.grade };
    e.k = lite ? LT.pointK : CL.pointK;
    // [ncread] 캐릭터 조명 색 · 배경 채움 빛 · 색 안개 (가벼운 화면은 lite 값으로 덮어씀)
    e.act = lite ? { ...CL.actor, ...LT.actor } : CL.actor;
    const HZ = lite ? { ...CL.haze, ...LT.haze } : CL.haze, K0 = this.k;
    e.haze = HZ; e.fill = e.fill ?? [0, 0, 0];
    const fl = lite ? LT.fill : CL.fill;
    for (let i = 0; i < 3; i++) e.fill[i] = fl.party[i] * K0.party + fl.alarm[i] * K0.alarm + fl.boss[i] * K0.boss;
    e.floorY = game.camY ?? 0;
    // [keylight] 방 가운데 주 조명 → gl.js uKey (분위기 섞기: 파티 따뜻한 흰색 · 경보 어둡고 붉게(점멸 조금) · 보스 차가운 흰 역광 — 오르간 쪽으로 물러나 뒤에서)
    const KY = lite ? (this.keyL ??= { ...CL.key, ...LT.key, k: { ...CL.key.k, ...LT.key?.k } }) : CL.key, ky = this.key;
    if (ky && ky.k > .01) {
      const q = e.key ??= { c: [0, 0, 0] }, fl = .85 + .15 * Math.sin(this.t * N.mood.alarm.flash * Math.PI * 2);
      const kk = (KY.k.party * K0.party + KY.k.alarm * K0.alarm * fl + KY.k.boss * K0.boss) * ky.k * (1 + this.strobe);
      for (let i = 0; i < 3; i++) q.c[i] = (KY.c.party[i] * K0.party + KY.c.alarm[i] * K0.alarm + KY.c.boss[i] * K0.boss) * kk;
      q.x = ky.x; q.y = ky.y + KY.y; q.z = KY.z + KY.toCam * (1 - K0.boss) + (KY.bossZ - KY.z) * K0.boss; q.pz = KY.z;
      q.rx = KY.rx; q.rz = KY.rz; q.wrap = KY.wrap; q.actor = KY.actor; q.hostile = KY.hostile;
    } else e.key = null;
    e.carpet ??= [N.carpet.oldBlood, lite ? N.carpet.patternLite : N.carpet.pattern];   // [carpet] 카페트 묵은 핏자국 세기·무늬 대비 (gl.js clubCarpet)
    const BG = CL.beam; e.beamW = [((lite ? LT.wide : null) ?? BG.wide ?? 1) ** 2, BG.skirt ?? 0];
    this.post = CL.post;
    e.spots.length = 0; e.refl.length = 0;
    const list = this.cur.filter(s => Math.abs(s.tx - cx) < (game.viewHalf ?? 9) + 4).sort((p, q) => Math.abs(p.tx - cx) - Math.abs(q.tx - cx)).slice(0, 8), MB = N.clublight.mobile, mob = MOB(game.r), SN = lite ? LT.spots : mob ? MB.spots : 8;
    const rr = 1 + this.k.alarm * .3;
    for (const s of list) {
      const dx = s.tx - s.x, dy = s.ty - s.y, dz = s.tz - s.z, len = Math.hypot(dx, dy, dz) || 1, k = tameK(s.c, CL.spotK * CL.tame.light) * (this.focus ? CL.tame.focus : 1) * s.int * (1 - this.k.boss * .85);   // 보스 흰 빛 6개가 겹쳐 하얗게 날아가지 않게
      if (e.spots.length < SN) e.spots.push({ p: [s.x, s.y, s.z], range: len * CL.spotRange, d: [dx / len, dy / len, dz / len], cosO: Math.cos(Math.atan(CL.spotR[1] * rr / len)), cosI: Math.cos(Math.atan(CL.spotR[0] * rr / len)), c: [s.c[0] * k, s.c[1] * k, s.c[2] * k] });
      const rk = CL.refl.spot * s.int * (1 - this.k.boss * .6); e.refl.push({ x: s.x, y: s.y, z: s.z, w: .04, c: [s.c[0] * rk, s.c[1] * rk, s.c[2] * rk] });
    }
    // 윤곽 빛: 주인공에 가장 가까운 빛 웅덩이 색 쪽으로
    const p = game.player;
    if (p && list.length) {
      let best = list[0], bd = 1e9; for (const s of list) { const d = Math.hypot(s.tx - p.x, s.tz - p.z); if (d < bd) { bd = d; best = s; } }
      const f = CL.rim * Math.max(0, 1 - bd / 6), m = Math.max(best.c[0], best.c[1], best.c[2], .01);
      for (let i = 0; i < 3; i++) e.rimC[i] = [1, .94, .84][i] * (1 - f) + best.c[i] / m * f * 1.3;
    }
    // 고정된 밝은 것 (네온 줄·창·샹들리에·촛불) + 업라이트: 화면 가까운 순
    const K = this.k, neon = N.mood.party.neon * K.party + N.mood.alarm.neon * K.alarm + N.mood.boss.neon * K.boss;
    const fixed = [];
    for (const q of this.mesh.refl ?? []) if (Math.abs(q.x - cx) < 14) fixed.push(q);
    for (const w of this.washes) if (Math.abs(w.x - cx) < 14) fixed.push({ x: w.x, y: w.y + 1.6, z: w.z, w: .25, c: w.cc ?? col(w.col), wash: true });
    fixed.sort((a, b) => Math.abs(a.x - cx) - Math.abs(b.x - cx));
    const RN = lite ? LT.streaks : 16;
    for (const q of fixed) { if (e.refl.length >= RN) break; const k = q.wash ? CL.refl.wash : CL.refl.fixed * (q.mood ? (K.boss * .7 + .05) : neon); e.refl.push({ x: q.x, y: q.y, z: q.z, w: q.w, c: [q.c[0] * k, q.c[1] * k, q.c[2] * k] }); }
    if (lite) { this.reflSrc = e.refl.slice(); e.refl.length = Math.min(e.refl.length, LT.refl); }
    else if (mob) { this.reflSrc = e.refl.slice(MB.refl); e.refl.length = Math.min(e.refl.length, MB.refl); }   // [mobperf] 셰이더 반사는 MB.refl개, 나머지는 눕힌 줄무늬 판   // [clublight-lite] 셰이더 반사는 LT.refl개만, 나머지는 바닥에 눕힌 줄무늬 판(draw)
    return e;
  }

  // 길 밑 그림: 빛나는 메시(네온·창·병) · 유리 타일 · 오르간 역광판 · 미러볼 + 빛 조각 · 바닥 빛 웅덩이 (반투명 — 캐릭터 밑에 깔림)
  draw(r, game) {
    const sh = shapes(r), cx = game.camX, K = this.k, MD = N.mood, lite = SOFT(r), L0 = N.lite;
    const neon = (MD.party.neon * K.party + MD.alarm.neon * K.alarm + MD.boss.neon * K.boss) * (1 + this.strobe) * (this.frenzy > .3 ? .85 + Math.random() * .3 * this.frenzy : 1);
    const ng = GLOW(neon, [1, 1 - K.alarm * .55, 1 - K.alarm * .55]);
    for (const c of this.mesh.chunks) if (chunkVisible(c, cx)) r.drawMesh(c.mesh, IDM, null, 0, 1, null, false);
    // [ncread] 방 사이 아치의 앞 가림막 (앞 기둥 + 아치 띠 앞쪽): 캐릭터가 가까우면 흐려짐 → 흐린 것은 캐릭터 다음(drawPost)에 반투명으로
    const PT = N.portal, fdt = Math.min(.1, game.frameDt || 1 / 60);
    for (const c of this.mesh.portalFront ?? []) {
      if (!chunkVisible(c, cx)) continue;
      const near = game.actors.some(a => !a.remove && !a.hidden && !a.neutral && a.x > c.x0 - PT.fadeR && a.x < c.x1 + PT.fadeR);
      c.fa = Math.max(PT.fadeA, Math.min(1, (c.fa ?? 1) + (near ? -1 : 1) * fdt * 4));
      if (c.fa >= 1) r.drawMesh(c.mesh, IDM, null, 0, 1, null, false);
    }
    for (const c of this.mesh.glow) if (chunkVisible(c, cx)) r.drawMesh(c.mesh, IDM, ng, 0);
    const ky = this.key;   // [keylight] 가운데 주 조명 기구 (트러스 고리 + 렌즈) — 세기를 따라 렌즈가 빛남
    if (ky && ky.k > .05 && !lite && !N.clublight.key.rig.skip.includes(partAt(this.lay, ky.x).room)) {
      const KY = N.clublight.key, kc = this.keyCol(), kz = KY.z + KY.toCam * .5;
      mat4.identity(M); mat4.translate(M, ky.x, ky.y + KY.y + KY.rig.dy, kz); r.drawMesh(sh.rig, M, null, 0);
      r.drawMesh(sh.rigL, M, GLOW(1.1 * ky.k, kc), 0);
      r.drawMesh(sh.rigC, M, GLOW((KY.rig.crown?.flame ?? 1.3) * (.9 + Math.sin(this.t * 11) * .06 + Math.sin(this.t * 17.3) * .04)), 0);   // [indoorvis] 촛불 (분위기와 무관)
    }
    // 바깥 풍경 (계단탑 깨진 창 너머 달밤의 폐허 뉴욕): 분위기와 무관한 차가운 색 그대로 + 불길 깜빡임
    for (const c of this.mesh.outside) if (chunkVisible(c, cx)) r.drawMesh(c.mesh, IDM, OUT_T, 0);
    if (this.mesh.fireMesh.length) { const f = .75 + Math.sin(this.t * 13) * .12 + Math.sin(this.t * 7.3) * .1; FIRE_T[0] = FIRE_T[1] = FIRE_T[2] = f; for (const c of this.mesh.fireMesh) if (chunkVisible(c, cx)) r.drawMesh(c.mesh, IDM, FIRE_T, 0); }
    for (const g of this.gates) {   // 계단 철문 (열린 만큼 위로)
      if (Math.abs(g.x - cx) > (game.viewHalf ?? 9) + 8) continue;
      const shake = g.open > 0 && g.open < 1 ? (Math.random() - .5) * .04 : 0;
      mat4.identity(M); mat4.translate(M, g.x + shake, g.y + g.open * (g.h - .3), 0); r.drawMesh(g.mesh, M, null, 0);
    }
    // 유리 댄스 타일: 묶음마다 방 색이 2박마다 돌아감, 박자마다 맥동 (경보 = 붉게 점멸, 보스 = 희미하게)
    const pal = ['magenta', 'cyan', 'violet'], st = Math.floor(this.beat / 2), pulse = .55 + .45 * Math.pow(1 - (this.beat % 1), 2);
    this.mesh.tiles.forEach((chs, g) => {
      const pc = col(pal[(g + st) % 3]), red = (Math.floor(this.beat) + g) % 3 === 0 ? 1 : .25;
      const k = pulse * (1 + this.strobe) * (SOFT(r) ? .3 : .16);   // [clublight] 더 어둡게 (작은 판만 남김)
      const tint = [(pc[0] * K.party + red * K.alarm + .35 * K.boss) * k, (pc[1] * K.party + .05 * K.alarm + .35 * K.boss) * k, (pc[2] * K.party + .07 * K.alarm + .4 * K.boss) * k, -1];
      for (const c of chs) if (chunkVisible(c, cx)) r.drawMesh(c.mesh, IDM, tint, 0, 1, null, true);
    });
    // [organ] 오르간 빛 (더하기 혼합 — 평평한 판으로 하얗게 뭉치지 않게): 뒤 흰 빛살·파이프 흰 심(organGlow, 보스) + 파이프 밑 붉은·보라 빛(organUp, 파티 — 박자에 맞춰 숨쉼)
    const og = this.mesh.organ;
    if (og && Math.abs(og.x - cx) < 22) {
      const OG = N.organ.glow, lb = lite ? OG.lite.back : 1, lu = lite ? OG.lite.up : 1;
      const bb = (OG.back.party * K.party + OG.back.alarm * K.alarm + OG.back.boss * K.boss) * lb * (1 + this.strobe * .5);
      const uu = (OG.up.party * K.party + OG.up.alarm * K.alarm + OG.up.boss * K.boss) * lu * (.78 + .22 * pulse) * (1 + this.strobe * .5), ua = 1 - K.alarm * .7;
      r.blend = 'add';
      if (bb > .004) r.drawMesh(this.mesh.organGlow, IDM, [bb, bb, bb, -1], 0);
      if (uu > .004) r.drawMesh(this.mesh.organUp, IDM, [uu, uu * ua, uu * ua, -1], 0);
      r.blend = null;
    }
    // 미러볼 + 바닥 빛 조각
    for (const bl of this.balls) {
      if (Math.abs(bl.x - cx) > 18) continue;
      const B = N.mirrorBall, rot = this.t * B.spin * (1 + this.frenzy);
      mat4.identity(M); mat4.translate(M, bl.x, bl.y, bl.z); mat4.rotateY(M, rot); mat4.scale(M, B.r, B.r, B.r);
      r.drawMesh(sh.ball, M, null, 0);
      if (!lite) { r.blend = 'add'; r.beam = GLOWB; const vw = game.view; for (let i = 0; i < 7; i++) { const t = rot * 1.3 + i * 2.4, la = Math.sin(i * 1.7) * .9; if (Math.cos(t) < .1) continue; spr(M, vw, bl.x + Math.sin(t) * Math.cos(la) * B.r, bl.y + Math.sin(la) * B.r, bl.z + Math.cos(t) * Math.cos(la) * B.r, .09 + (i % 3) * .05); r.drawMesh(sh.sprite, M, i % 3 ? [1, .95, 1, 1] : [...col(i % 2 ? 'cyan' : 'magenta'), 1], 0, .9 * (K.party + K.boss * .3)); } r.blend = null; r.beam = null; }   // [clublight] 미러볼 반짝임
      mat4.identity(M); mat4.translate(M, bl.x, bl.y + B.r, bl.z); mat4.scale(M, .02, 3, .02);
      r.drawMesh(sh.rod, M, [.15, .14, .16, 1], 0);
      const n = lite ? B.dotsLite : B.dots, ib = this.inst, s = B.size, a = K.party * .9 + K.boss * .3;
      let m = 0;
      if (a > .05) for (let i = 0; i < n; i++) {
        const rr = 1.5 + ((i * 37) % 97) / 97 * 9, th = i * 2.39996 + rot;
        const x = bl.x + Math.cos(th) * rr, z = bl.z + Math.sin(th) * rr * .65;
        if (z < bl.part.def.backZ + .2 || z > 6) continue;
        const c = i % 7 === 0 ? col('cyan') : i % 5 === 0 ? col('magenta') : [1, .95, 1];
        const o = m * 7, hk = lite ? 1 : .22; ib[o] = x; ib[o + 1] = this.yAt(x, z) + .01; ib[o + 2] = z; ib[o + 3] = s * (1 + (i % 3) * .3) * (lite ? 1 : .55); ib[o + 4] = c[0] * a * hk; ib[o + 5] = c[1] * a * hk; ib[o + 6] = c[2] * a * hk; m++;   // [clublight] 고품질: 작고 은은하게 (더하기 혼합)
      }
      if (m) { if (!lite) r.blend = 'add'; r.drawInstances(ib, m, 1, true); r.blend = null; }   // [clublight] 고품질: 더하기 혼합
    }
    // 바닥 빛 웅덩이 (가운데가 진한 두 겹) — [clublight] 고품질은 셰이더 스포트라이트가 바닥·캐릭터를 직접 비춤 (원판 없음)
    const S = N.spot;
    if (lite) for (const s of this.cur) {
      const a = tameK(s.c, S.poolA * N.clublight.tame.pool) * Math.min(1.4, s.int), rr = S.pool * (1 + K.alarm * .3);
      mat4.identity(M); mat4.translate(M, s.tx, s.ty + .015, s.tz); mat4.scale(M, rr, 1, rr * .9);
      r.drawMesh(sh.disc, M, [s.c[0], s.c[1], s.c[2], 1], 0, a * .55);
      r.drawMesh(sh.disc2, M, [s.c[0], s.c[1], s.c[2], 1], 0, a * .6);
    }
    else if (r.software || MOB(r)) this.drawLitePools(r, game);   // [clublight-lite] [mobperf] 휴대폰도 바닥 빛 웅덩이 판
    // 뒤 벽 업라이트 + 바닥 반사 줄
    const W = N.wash, wc = this.washCol ??= [0, 0, 0];
    for (const w of this.washes) {
      if (Math.abs(w.x - cx) > (15.5 - w.z) * .6 + 2) continue;
      const pc = col(w.col), pul = .7 + .3 * Math.sin((this.beat * .5 + w.ph) * Math.PI * 2), ak = K.alarm * (Math.sin(this.t * N.mood.alarm.flash * Math.PI * 2 + w.x) > 0 ? 1 : .2);
      for (let i = 0; i < 3; i++) wc[i] = pc[i] * K.party + col('red')[i] * ak + .8 * K.boss;
      const a = W.alpha * pul * (1 + this.strobe);
      w.cc = [wc[0] * pul, wc[1] * pul, wc[2] * pul];   // [clublight] 바닥 반사(shaderEnv)용 지금 색
      if (!lite) {   // [clublight] 고품질: 벽을 타고 오르는 부드러운 빛줄기 판 (더하기 혼합)
        const CW = N.clublight.wash, ey = this.eye ?? [cx, 9, 15.5];
        bill(M, w.x, w.y + .05, w.z + .25, w.x, w.y + (w.h ?? CW.h), w.z + .25, W.w * (w.pier ? 1.4 : 1.1), ey);
        r.blend = 'add'; r.beam = [1, w.y - 2, .05, .6]; r.drawMesh(sh.beam, M, [wc[0], wc[1], wc[2], 1], 0, CW.a * pul * (1 + this.strobe)); r.blend = null; r.beam = null;
        continue;
      }
      aim(M, w.x, w.y + .02, w.z, 0, 1, 0, w.h ?? W.h, W.w); M[8] *= .06; M[9] *= .06; M[10] *= .06;
      r.drawMesh(sh.cone, M, [wc[0], wc[1], wc[2], 1], 0, a);
      if (!lite || L0.reflections) { aim(M, w.x, w.y + .012, w.z + .3, 0, 0, 1, W.refl, .22); M[0] *= .03; M[1] *= .03; M[2] *= .03; r.drawMesh(sh.rod, M, [wc[0], wc[1], wc[2], 1], 0, W.reflA * pul); }
    }
    this.drawTorches(r, game);   // [torch]
    this.crowd?.draw(r, game);
  }

  // [torch] 벽 횃불 불꽃: 바구니 위로 쌓은 큐브(아래 흰 노란 심 → 주황 → 붉은 끝, 크기·높이·흔들림이 일렁임) + 둘레 빛망울 + 불티 — 모두 더하기 혼합(빛나는 색, 빛 번짐)
  drawTorches(r, game) {
    const T = N.torch, F = T.flame, cx = game.camX, vh = (game.viewHalf ?? 9) + 1.5, ib = this.inst, CC = T.color, lite = r.software;
    let m = 0;
    const put = (x, y, z, sz, c, k = 1) => { const o = m * 7; ib[o] = x; ib[o + 1] = y; ib[o + 2] = z; ib[o + 3] = sz; ib[o + 4] = c[0] * k; ib[o + 5] = c[1] * k; ib[o + 6] = c[2] * k; m++; };
    const cAt = t => { const u = t * (CC.length - 1), i = Math.min(CC.length - 2, Math.floor(u)), f = u - i, a = CC[i], b = CC[i + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; };
    const vis = [];
    for (const q of this.torches) {
      if (Math.abs(q.x - cx) > vh) continue;
      vis.push(q);
      const fl = this.torchFlick(q), H = F[1] * (.75 + .5 * fl), tt = this.t * T.flick + q.ph;
      for (let i = 0; i < F[2]; i++) {
        const t = i / (F[2] - 1), sw = t * t * .05;
        const x = q.x + Math.sin(tt * .8 + i * .9) * sw, z = q.z + Math.cos(tt * .6 + i * 1.3) * sw * .6, y = q.y + .04 + t * H;
        const sz = F[0] * (1 - t * .72) * (.85 + .3 * Math.sin(tt * 1.7 + i * 2.1) * .5 + .15 * fl);
        put(x, y, z, sz, cAt(t), .5);
        if (i < 2) put(x, y + .03, z + .02, sz * .45, CC[0], .5);   // 노란 심
      }
      if (m > 900) break;
    }
    for (const e of this.embers) { if (m > 990) break; const a = Math.min(1, e.t / (N.torch.sparkLife * .5)); put(e.x, e.y, e.z, .028, CC[1], a); }
    if (m) { r.blend = 'add'; r.drawInstances(ib, m, 1, true); r.blend = null; }
    // 둘레 빛망울 (안개에 번진 불빛)
    const HL = lite ? T.haloLite : T.halo, vw = game.view;
    if (vw && HL[1] > 0 && vis.length) {
      const sh = shapes(r); r.blend = 'add'; r.beam = HALOB;
      for (const q of vis) { const fl = this.torchFlick(q); spr(M, vw, q.x, q.y + .2, q.z + .05, HL[0] * (.9 + .2 * fl)); r.drawMesh(sh.sprite, M, [T.c[0], T.c[1], T.c[2], 1], 0, HL[1] * (.75 + .5 * fl)); }
      r.blend = null; r.beam = null;
    }
  }

  // [clublight-lite] 가벼운 화면: 바닥 빛 웅덩이 = 가운데가 뜨겁고 가장자리로 부드럽게 사라지는 더하기 판 (스티커 원판 대신) + 젖은 바닥에 비친 빛 줄무늬 판
  //  (고품질은 셰이더가 픽셀마다 — 가벼운 화면은 바닥 가까이 눕힌 판 몇 장으로 같은 느낌을 값싸게)
  drawLitePools(r, game) {
    const sh = shapes(r), K = this.k, CL = N.clublight, LT = CL.lite, eye = this.eye ?? [game.camX, 9, 15.5];
    r.blend = 'add'; r.beam = POOL;
    for (const s of this.cur) {
      const rr = LT.pool * (1 + K.alarm * .3), y = s.ty + .02;
      M[0] = rr; M[1] = 0; M[2] = 0; M[3] = 0; M[4] = 0; M[5] = 0; M[6] = rr * .9; M[7] = 0; M[8] = 0; M[9] = 1; M[10] = 0; M[11] = 0; M[12] = s.tx; M[13] = y; M[14] = s.tz; M[15] = 1;
      r.drawMesh(sh.sprite, M, [s.c[0], s.c[1], s.c[2], 1], 0, tameK(s.c, LT.poolA * CL.tame.pool) * Math.min(1.4, s.int) * (1 - K.boss * .5) * (r.software ? 1 : CL.mobile.poolA));   // [mobperf] 휴대폰 고품질은 옅게
    }
    // 반사 줄무늬: 밝은 것의 거울 점(카메라 높이 비율)에서 카메라 쪽으로 길게
    const ST = LT.streak;
    for (const q of this.reflSrc ?? []) {
      const fy0 = this.yAt(q.x, q.z), hC = eye[1] - fy0, hS = q.y - fy0;
      if (hS < .05) continue;
      const f = hC / (hC + hS), mx = eye[0] + (q.x - eye[0]) * f, mz = eye[2] + (q.z - eye[2]) * f;
      if (mz > 6.5) continue;
      let dx = eye[0] - mx, dz = eye[2] - mz; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
      const len = ST.len * (.7 + hS * .2), back = len * ST.back, w = ST.w + (q.w ?? 0) * .6, fy = this.yAt(mx, mz) + .015;
      M[0] = -dz * w; M[1] = 0; M[2] = dx * w; M[3] = 0; M[4] = -dx * len; M[5] = 0; M[6] = -dz * len; M[7] = 0; M[8] = 0; M[9] = 1; M[10] = 0; M[11] = 0;
      M[12] = mx - dx * back; M[13] = fy; M[14] = mz - dz * back; M[15] = 1;
      r.beam = [6, ST.back, 0, 0]; r.drawMesh(sh.strip, M, [q.c[0], q.c[1], q.c[2], 1], 0, ST.a);
    }
    r.blend = null; r.beam = null;
  }

  // 캐릭터 다음에 그림: 반투명 빛줄기 · 레이저 · 불꽃 · 오르간 빛살 · 안개막
  drawPost(r, game) {
    for (const c of this.mesh.portalFront ?? []) if (c.fa < 1 && chunkVisible(c, game.camX)) r.drawMesh(c.mesh, IDM, null, 0, c.fa, null, false);   // [ncread] 흐려진 앞 가림막
    if (!SOFT(r)) return this.drawPostHQ(r, game);   // [clublight] 고품질: 더하기 혼합 빛 도형
    const sh = shapes(r), cx = game.camX, K = this.k, lite = r.software, S = N.spot, L = N.lite;
    // 오르간 빛살 (보스)
    const og = this.mesh.organ;
    if (og && K.boss > .02 && Math.abs(og.x - cx) < 22) {
      const fy = og.y + og.ry, fa = N.organ.fanLite * K.boss;   // [organ] 층 높이(og.y) 기준, 파이프 뒤에서 (파이프가 가림)
      mat4.identity(M); mat4.translate(M, og.x, fy, og.z - .5); mat4.rotateZ(M, Math.sin(this.t * .2) * .05); mat4.scale(M, 13, 9, 1);
      r.drawMesh(sh.fan, M, [1, .98, .94, 1], 0, fa);
      mat4.identity(M); mat4.translate(M, og.x, fy, og.z - .45); mat4.rotateZ(M, -Math.sin(this.t * .15) * .08 + .1); mat4.scale(M, 11, 8, 1);
      r.drawMesh(sh.fan, M, [1, 1, 1, 1], 0, fa * .7);
    }
    // 열린 계단 입구 핀 조명 (아치 띠에서 계단 발치로)
    for (const g of this.gates) {
      if (g.open <= 0 || Math.abs(g.x - cx) > (game.viewHalf ?? 9) + 8) continue;
      const k = Math.min(1, g.open * 1.5) * (g.cueT > 0 ? 1.4 : .8);
      const sz = (N.stairs.z0 + N.stairs.z1) / 2;   // [stairs] 좁은 계단 가운데로
      aim(M, g.x + .6, g.y + N.portal.rib[0] - .1, sz - 1.8, 1.4, -(N.portal.rib[0] - .1), 1.8, Math.hypot(1.4, N.portal.rib[0] - .1, 1.8), 1.1);
      r.drawMesh(sh.cone, M, [1, .92, .75, 1], 0, .22 * k);
      mat4.identity(M); mat4.translate(M, g.x + 2, g.stairB ? g.y + .02 + (g.y1 - g.y) * (2 - .9 + N.stairs.gateX) / (g.stairB - g.stairA - 1.8) : g.y + .02, sz); mat4.scale(M, 1.3, 1, 1.1); r.drawMesh(sh.disc, M, [1, .92, .75, 1], 0, .3 * k);
    }
    // 무빙 라이트 빛줄기
    for (const s of this.cur) {
      const dx = s.tx - s.x, dy = s.ty - s.y, dz = s.tz - s.z, len = Math.hypot(dx, dy, dz);
      aim(M, s.x, s.y, s.z, dx, dy, dz, len, S.cone * (1 + K.alarm * .2));
      r.drawMesh(sh.cone, M, [s.c[0], s.c[1], s.c[2], 1], 0, S.alpha * Math.min(1.3, s.int));
      if (!lite || L.outerCone) { aim(M, s.x, s.y, s.z, dx, dy, dz, len, S.coneOuter); r.drawMesh(sh.cone, M, [s.c[0], s.c[1], s.c[2], 1], 0, S.alphaOuter * Math.min(1.3, s.int)); }
    }
    // 레이저 (뒤 벽에서 바닥을 가로질러 훑음, 끝에 밝은 점)
    const ib = this.inst; let n = 0;
    const la = K.party + K.alarm;
    if (la > .05) for (const l of this.lasers) {
      if (Math.abs(l.x - cx) > (game.viewHalf ?? 9) + 10) continue;
      const fr = 1 + this.frenzy + K.alarm, t = this.t * l.sp * fr + l.ph;
      for (let j = 0; j < 3; j++) {
        const tx = Math.max(l.part.a + .8, Math.min(l.part.b - .8, l.x + Math.sin(t + j * 1.1) * 7)), tz = 1.2 + Math.cos(t * 1.3 + j * .9) * 3.2, ty = this.yAt(tx, tz);
        const c = K.alarm > .5 ? col('red') : col(l.col);
        aim(M, l.x, l.y, l.z, tx - l.x, ty - l.y, tz - l.z, Math.hypot(tx - l.x, ty - l.y, tz - l.z), N.laser.r);
        r.drawMesh(sh.rod, M, [c[0] * 1.6, c[1] * 1.6, c[2] * 1.6, 1], 0, N.laser.alpha * Math.min(1, la));
        const o = n * 7; ib[o] = tx; ib[o + 1] = ty + .02; ib[o + 2] = tz; ib[o + 3] = .09; ib[o + 4] = c[0] * 1.5; ib[o + 5] = c[1] * 1.5; ib[o + 6] = c[2] * 1.5; n++;
      }
    }
    // 불꽃 (보스 방)
    for (const p of this.sparks) {
      if (n >= 5900) break;
      const o = n * 7, k = Math.min(1, p.t * 2);
      ib[o] = p.x; ib[o + 1] = p.y; ib[o + 2] = p.z; ib[o + 3] = N.sparks.size * (p.b ? .8 : 1); ib[o + 4] = 1.6 * k; ib[o + 5] = (1.0 - p.b * .2) * k; ib[o + 6] = .45 * k; n++;
    }
    if (n) r.drawInstances(ib, n, 1, true);
    // 바깥 불길 연기 기둥 (고품질만)
    if (!lite) for (const f of this.mesh.fires) {
      if (Math.abs(f.x - cx) > 40) continue;
      for (let i = 0; i < 3; i++) { mat4.identity(M); mat4.translate(M, f.x + Math.sin(this.t * .3 + i) * .6 + i * .8, f.y + 1 + i * 2.6, f.z + .2); mat4.scale(M, 1.1 + i * .7, 3, 1); r.drawMesh(sh.card, M, [.12, .11, .12, 1], 0, .35 - i * .08); }
    }
    // 안개막 (분위기 색, 고품질만)
    if ((!lite || L.fog) && partAt(this.lay, cx).room !== 'stair') {   // 계단탑(바깥 풍경)에선 안개막 없음
      const hc = K.boss > .5 ? [.6, .58, .6] : K.alarm > .5 ? [.5, .05, .08] : [.32, .08, .4];
      for (const [z, al] of N.fog.cards) {
        mat4.identity(M); mat4.translate(M, cx, this.stage.floorBase(cx) - .1, z); mat4.scale(M, 30, N.fog.h, 1);
        r.drawMesh(sh.card, M, [hc[0], hc[1], hc[2], 1], 0, al * (.8 + K.boss * .6));
      }
    }
  }

  // [clublight] 고품질 빛 도형 (캐릭터 다음, 더하기 혼합 — 뒤를 밝히기만 하고 가리지 않음): 오르간 빛살 · 계단 입구 핀 조명 · 무빙 라이트 빛줄기 + 렌즈 빛망울 + 먼지 ·
  //  레이저(가는 흰 심 + 색 번짐 + 끝 점) · 불꽃 · 바깥 불길 연기. 안개막 대신 셰이더 바닥 안개(gl.js hfog)
  drawPostHQ(r, game) {
    const sh = shapes(r), cx = game.camX, K = this.k, S = N.spot, CL = N.clublight, B = CL.beam, eye = this.eye ?? [cx, 9, 15.5], view = game.view, lite = r.software, LT = CL.lite;
    const ib = this.inst; let n = 0;
    r.blend = 'add';
    // 오르간 흰 역광 빛살 (보스): 파이프 뒤에서 부채꼴로 퍼지는 빛줄기 판
    const og = this.mesh.organ;
    if (og && K.boss > .02 && Math.abs(og.x - cx) < 22) {
      r.beam = [1, -99, .15, .9];
      const BH = N.organ.beamHQ, oy = og.y + og.ry;   // [organ] 층 높이(og.y) 기준 — 예전엔 빠져 있어 바닥 한참 아래에 그려졌음. 파이프 뒤 벽 앞(og.z - .55)에서 퍼짐 → 파이프가 가림
      for (let i = 0; i < BH.n; i++) {
        const t = (i + .5) / BH.n, ang = Math.PI * (.08 + .84 * t) + Math.sin(this.t * .2 + i) * .03, L = 7 + (i % 3) * 2;
        const c0 = Math.cos(ang), s0 = Math.sin(ang);   // 가운데에서 조금 떨어진 곳부터 (빛살이 한 점에 겹쳐 하얗게 뭉치지 않게)
        bill(M, og.x + c0 * 1.6, oy + s0 * 1.4, og.z - .55, og.x + c0 * L, oy + s0 * L * .8, og.z - .55, .5 + (i % 2) * .4, eye);
        r.drawMesh(sh.beam, M, [1, .97, .92, 1], 0, BH.a * K.boss * (.7 + .3 * Math.sin(this.t * 1.3 + i * 2.1)));
      }
      spr(M, view, og.x, oy + .6, og.z - .6, 2.4); r.beam = GLOWB; r.drawMesh(sh.sprite, M, [1, .97, .92, 1], 0, .1 * K.boss);
      // 바닥에 깔린 연기 (제단 양옆 — 역광을 받아 희뿌옇게)
      r.blend = null; r.beam = SMOKE;
      for (let i = 0; i < 6; i++) { const sx = og.x + (i < 3 ? -1 : 1) * (5 + (i % 3) * 3.2) + Math.sin(this.t * .2 + i) * .6, sz = -3.5 + (i % 3) * 1.6; bill(M, sx, this.stage.floorBase(sx) - .3, sz, sx + Math.sin(this.t * .3 + i) * .8, this.stage.floorBase(sx) + 3.2, sz, 2.4, this.eye ?? eye); r.drawMesh(sh.strip, M, [.32, .31, .34, 1], 0, .3 * K.boss); }
      r.blend = 'add';
    }
    // 열린 계단 입구 핀 조명
    for (const g of this.gates) {
      if (g.open <= 0 || Math.abs(g.x - cx) > (game.viewHalf ?? 9) + 8) continue;
      const k = Math.min(1, g.open * 1.5) * (g.cueT > 0 ? 1.4 : .8), ty = g.y + N.portal.rib[0] - .1;
      const sz = (N.stairs.z0 + N.stairs.z1) / 2;   // [stairs] 좁은 계단 가운데로
      bill(M, g.x + .6, ty, sz - 1.8, g.x + 2, g.y + (g.y1 - g.y) * (1.1 + N.stairs.gateX) / (g.stairB - g.stairA - 1.8), sz, 1.2, eye); r.beam = [1, g.y, .3, .7];
      r.drawMesh(sh.beam, M, [1, .92, .75, 1], 0, .3 * k);
    }
    // [keylight] 가운데 주 조명: 안개 속 넓고 부드러운 빛기둥 + 기구 빛무리 (보스 분위기엔 오르간 역광이 주인공이라 옅게)
    const ky = this.key;
    if (ky && ky.k > .05) {
      const KY = CL.key, kc = this.keyCol(), kz = KY.z + KY.toCam * .5, top = ky.y + KY.y + KY.rig.dy - .2, ka = ky.k * (1 - K.boss * .6), KC = lite && 'cone' in LT.key ? LT.key.cone : KY.cone;
      if (KC) { bill(M, ky.x, top, kz, ky.x, ky.y, KY.z, KC.rad, eye); r.beam = [1, ky.y, KC.tail, .9]; r.drawMesh(sh.beam, M, [kc[0], kc[1], kc[2], 1], 0, KC.a * ka); }   // 가벼운 화면은 빛기둥 판 없음 (화소 비용)
      spr(M, view, ky.x, top, kz + .2, KY.halo.r); r.beam = HALOB; r.drawMesh(sh.sprite, M, [kc[0], kc[1], kc[2], 1], 0, KY.halo.a * ka);
    }
    // 무빙 라이트: 빛줄기 판 + 렌즈 빛망울 + 빛 속 먼지
    for (const s of this.cur) {
      const ia = Math.min(1.3, s.int), rad = B.rad * ((lite ? LT.wide : null) ?? B.wide ?? 1) * (1 + K.alarm * .25);   // [ncread] 판을 넓혀 안개에 흩어진 번짐 (심 폭은 셰이더가 그대로 유지)
      bill(M, s.x, s.y, s.z, s.tx, s.ty, s.tz, rad, eye);
      r.beam = [1, s.ty, B.tail, B.haze]; r.drawMesh(sh.beam, M, [s.c[0], s.c[1], s.c[2], 1], 0, tameK(s.c, B.a * CL.tame.beam) * (this.focus ? CL.tame.focus : 1) * ia * (1 - K.boss * .72) * (lite ? LT.beamA ?? 1 : 1));   // [ncread] 가벼운 화면: 넓힌 빛줄기가 겹쳐 하얗게 뭉치지 않게   // 보스 방은 오르간 역광이 주인공 — 무빙 라이트 빛줄기는 옅게
      spr(M, view, s.x, s.y - .05, s.z + .12, B.lens); r.beam = GLOWB; r.drawMesh(sh.sprite, M, [s.c[0], s.c[1], s.c[2], 1], 0, tameK(s.c, B.lensA * CL.tame.lens) * (this.focus ? CL.tame.focus : 1) * ia);
      const hr = lite ? LT.halo ?? B.halo : B.halo; if (hr) { spr(M, view, s.x, s.y - .1, s.z + .15, hr); r.beam = HALOB; r.drawMesh(sh.sprite, M, [s.c[0], s.c[1], s.c[2], 1], 0, tameK(s.c, (lite ? LT.haloA ?? B.haloA : B.haloA) * CL.tame.beam) * ia); }   // [ncread] 기구 둘레 넓은 안개 빛무리 (가벼운 화면엔 빛 번짐이 없어 이것이 대신)
      const dx = s.tx - s.x, dy = s.ty - s.y, dz = s.tz - s.z;
      for (let k = 0; k < B.motes && n < 5800; k++) {   // 먼지: 빛줄기 안에서만 천천히 떠다님 (빛을 받은 것만 보이게)
        const h = (k * 0.618 + s.ph) % 1, t = .15 + ((h + this.t * .015 * (1 + k % 3)) % 1) * .8, sp = t * rad * .7;
        const ox = Math.sin(k * 12.9 + this.t * .3) * sp, oz = Math.cos(k * 7.7 + this.t * .25) * sp, tw = .5 + .5 * Math.sin(this.t * 2 + k * 3.1);
        const o = n * 7; ib[o] = s.x + dx * t + ox; ib[o + 1] = s.y + dy * t + Math.sin(this.t * .4 + k) * .1; ib[o + 2] = s.z + dz * t + oz; ib[o + 3] = .022;
        const b = (1 - t * .6) * tw * .9 * ia; ib[o + 4] = (s.c[0] * .6 + .4) * b; ib[o + 5] = (s.c[1] * .6 + .4) * b; ib[o + 6] = (s.c[2] * .6 + .4) * b; n++;
      }
    }
    // 레이저: 뒤 벽 기구에서 바닥을 훑음 — 아주 가는 흰 심 + 색 번짐 (판) + 끝에 밝은 점
    const la = K.party + K.alarm, LZ = CL.laser;
    if (la > .05) for (const l of this.lasers) {
      if (Math.abs(l.x - cx) > (game.viewHalf ?? 9) + 10) continue;
      const fr = 1 + this.frenzy + K.alarm, t = this.t * l.sp * fr + l.ph, c = K.alarm > .5 ? col('red') : col(l.col);
      spr(M, view, l.x, l.y, l.z + .05, .3); r.beam = GLOWB; r.drawMesh(sh.sprite, M, [c[0], c[1], c[2], 1], 0, .9 * Math.min(1, la));
      for (let j = 0; j < 3; j++) {
        const tx = Math.max(l.part.a + .8, Math.min(l.part.b - .8, l.x + Math.sin(t + j * 1.1) * 7)), tz = 1.2 + Math.cos(t * 1.3 + j * .9) * 3.2, ty = this.yAt(tx, tz);
        bill(M, l.x, l.y, l.z, tx, ty, tz, LZ.w * (lite ? LT.laserW : 1), eye); r.beam = [3, ty - .5, lite ? LT.laserCore : 0, 0];   // [clublight-lite] 가벼운 화면: 화소가 커서 판을 넓히고 흰 심을 덜 날카롭게 (점선처럼 끊기지 않게)
        r.drawMesh(sh.strip, M, [c[0], c[1], c[2], 1], 0, LZ.a * Math.min(1, la));
        spr(M, view, tx, ty + .03, tz, LZ.dot); r.beam = GLOWB; r.drawMesh(sh.sprite, M, [c[0], c[1], c[2], 1], 0, .8 * Math.min(1, la));
      }
    }
    // 바깥 불길 연기 기둥 (아래는 불빛을 받아 밝음)
    for (const f of this.mesh.fires) {
      if (Math.abs(f.x - cx) > 40) continue;
      const fs = f.s ?? 1, sway = Math.sin(this.t * .25 + f.x) * 1.2 * fs;
      bill(M, f.x, f.y - .2 * fs, f.z - .2, f.x + sway + 3 * fs, f.y + 10 * fs, f.z - .2, 1.6 * fs, eye); r.beam = SMOKE;
      r.blend = null; r.drawMesh(sh.strip, M, [.13, .12, .14, 1], 0, .75);
      r.blend = 'add'; spr(M, view, f.x, f.y + .5 * fs, f.z + .3, 1.6 * fs); r.beam = GLOWB; r.drawMesh(sh.sprite, M, [1, .4, .1, 1], 0, .3 + Math.sin(this.t * 11 + f.x) * .06);
    }
    // 창으로 드는 달빛 줄기 (바깥 풍경 계단): 차갑고 옅게, 먼지 속에서만 보이듯
    const SH = N.outside.shafts;
    for (const v of this.mesh.views) {
      if (cx < v.a - 10 || cx > v.b + 10) continue;
      const rise = v.y1 - v.y, ty = v.y + N.outside.sill + rise * .5;
      r.beam = [1, -99, .45, .9];
      for (let i = 0; i < SH.n; i++) { const sx = v.a + 3 + i * (v.b - v.a - 6) / Math.max(1, SH.n - 1), tx = sx - 2.2, fy = this.stage.floorBase(tx); bill(M, sx + .6, ty + 4.5, -6.4, tx, fy + .2, 1.2, 1.3, eye); r.drawMesh(sh.beam, M, SH.c.concat(1), 0, SH.a * (.8 + .2 * Math.sin(this.t * .4 + i))); }
      spr(M, view, v.mx, v.my, v.mz - 1, v.mr * 4); r.beam = [4, 0, 0, 0]; r.drawMesh(sh.sprite, M, [.5, .58, .85, 1], 0, .8);   // 달무리 (빛 번짐과 함께)
    }
    r.beam = null;
    // 불꽃 (보스 방)
    for (const p of this.sparks) {
      if (n >= 5900) break;
      const o = n * 7, k = Math.min(1, p.t * 2);
      ib[o] = p.x; ib[o + 1] = p.y; ib[o + 2] = p.z; ib[o + 3] = N.sparks.size * (p.b ? .8 : 1); ib[o + 4] = 1.6 * k; ib[o + 5] = (1.0 - p.b * .2) * k; ib[o + 6] = .45 * k; n++;
    }
    if (n) r.drawInstances(ib, n, 1, true);
    r.blend = null;
  }
}

// ---------------- 전기 바닥 (공용) ----------------
// spawnElectricZone(game, x, z, opt): 바닥 일정 영역에 전기가 흐름 — warn초 동안 파란 불꽃으로 예고 → dur초 동안 그 위에 선 몸을 감전(경직 stun초, 피해)
//  opt: r 반지름(원) 또는 w·d (사각형) · warn · dur · stun(주인공·펄리수 경직 초) · dmg(주인공) · enemyDmg · crowdDmg · owner(이 전기를 만든 캐릭터 — 피해 판정의 공격자,
//       예: 전류 폭탄수 → 같은 편(적)은 안 맞게 하려면 spare: 'enemy') · spare(이 편은 안 다침) · tick(다시 감전 간격)
//  돌려줌: 영역 객체 (zone.t, zone.done) — game.traps에 'ElectricField' 하나가 자동으로 생겨 갱신·그림 (스테이지를 바꾸면 사라짐)
export function spawnElectricZone(game, x, z, opt = {}) {
  let f = game.traps.find(t => t instanceof ElectricField);
  if (!f) { f = new ElectricField(); game.traps.push(f); }
  const Z = NT.zone;
  const zone = { x, z, y: game.floorAt?.(x, z) ?? 0, r: opt.r ?? (opt.w ? 0 : 1.6), w: opt.w ?? 0, d: opt.d ?? 0, warn: opt.warn ?? Z.warn, dur: opt.dur ?? 2.5, stun: opt.stun ?? Z.stun,
    dmg: opt.dmg ?? Z.dmg, enemyDmg: opt.enemyDmg ?? Z.enemyDmg, crowdDmg: opt.crowdDmg ?? Z.crowdDmg, owner: opt.owner ?? null, spare: opt.spare ?? null, tick: opt.tick ?? Z.tick, t: 0, hitT: new Map(), done: false };
  if (zone.y < -50) zone.y = game.stage?.floorBase?.(x) ?? 0;
  f.zones.push(zone);
  return zone;
}
export const inElectric = (zn, x, z) => zn.w ? Math.abs(x - zn.x) < zn.w / 2 && Math.abs(z - zn.z) < zn.d / 2 : Math.hypot(x - zn.x, (z - zn.z) * 1.15) < zn.r;
export class ElectricField {
  constructor() { this.zones = []; this.inst = new Float32Array(1500 * 7); this.x = undefined; this.z = undefined; }
  update(dt, game) {
    const Z = NT.zone;
    for (const a of game.actors) if (a.shockT > 0) {   // 감전된 몸: 잠깐 파란 불꽃이 튐 (a.shockT — 채찍 담당이 '경직된 목표'를 알아볼 때도 씀)
      a.shockT -= dt;
      if (Math.random() < dt * 14) game.debris?.sparks?.(a.x + (Math.random() - .5) * .4, (a.y ?? 0) + .4 + Math.random() * 1.2, a.z + .1, 0x9fe8ff, 2, 2);
    }
    for (const zn of this.zones) {
      zn.t += dt;
      if (zn.t >= zn.warn + zn.dur) { zn.done = true; continue; }
      if (zn.t < zn.warn) continue;
      for (const a of game.actors) {
        if (a.dead || a.remove || a.hidden || a.state === 'ko' || (zn.spare && a.team === zn.spare) || a === zn.owner
          || (zn.owner?.def?.ai === 'ncbomber' && a.def?.ai === 'ncwhip')) continue;   // [bombr] 폭탄수의 전기 바닥은 채찍 여전사를 감전시키지 않음 (폭탄으로 묶고 채찍으로 응징하는 짝 — 범위가 두 배라 근처 여전사가 같이 감전돼 응징이 막혔음)
        if (!inElectric(zn, a.x, a.z) || a.y - (a.floor ?? zn.y) > Z.hitY) continue;
        const last = zn.hitT.get(a); if (last != null && zn.t - last < zn.tick) continue;
        zn.hitT.set(a, zn.t);
        const hero = a.team === 'hero', crowd = a.team === 'neutral';
        const dmg = hero ? zn.dmg : crowd ? zn.crowdDmg : zn.enemyDmg * (a.isBoss ? .4 : 1);
        const ok = applyHit(game, a, { attacker: zn.owner, dmg, knock: Z.knock, dir: sign(a.x - zn.x) || 1, zone: 'mid', knockdown: false, sever: 0, hitstun: hero ? zn.stun : a.isBoss ? .3 : zn.stun * .9, hitstop: .02, shake: hero ? .1 : 0, shock: true });
        if (ok) { a.flash = Math.max(a.flash ?? 0, .12); a.shockT = .6; a.writhe?.(1.4); game.debris?.sparks?.(a.x, (a.y ?? 0) + 1.0, a.z + .1, 0x9fe8ff, 8, 3.2); }
      }
    }
    this.zones = this.zones.filter(z => !z.done);
  }
  draw(r, game) {
    if (!this.zones.length) return;
    const ib = this.inst; let n = 0;
    const put = (x, y, z, s, c, k) => { if (n >= 1490) return; const o = n * 7; ib[o] = x; ib[o + 1] = y; ib[o + 2] = z; ib[o + 3] = s; ib[o + 4] = c[0] * k; ib[o + 5] = c[1] * k; ib[o + 6] = c[2] * k; n++; };
    const CY = [.45, .95, 1.4], WH = [1.3, 1.4, 1.5];
    for (const zn of this.zones) {
      const warn = zn.t < zn.warn, k = warn ? (Math.random() < .5 ? .35 : .8) : 1.2 + Math.random() * .4, y = zn.y + .03;
      // 테두리 점선 (예고 땐 깜빡)
      const per = zn.w ? 2 * (zn.w + zn.d) : Math.PI * 2 * zn.r, m = Math.ceil(per / .22);
      for (let i = 0; i < m; i++) {
        const u = i / m; let x, z;
        if (zn.w) { const p = u * per, W = zn.w, D = zn.d; if (p < W) { x = zn.x - W / 2 + p; z = zn.z - D / 2; } else if (p < W + D) { x = zn.x + W / 2; z = zn.z - D / 2 + p - W; } else if (p < 2 * W + D) { x = zn.x + W / 2 - (p - W - D); z = zn.z + D / 2; } else { x = zn.x - W / 2; z = zn.z + D / 2 - (p - 2 * W - D); } }
        else { x = zn.x + Math.cos(u * Math.PI * 2) * zn.r; z = zn.z + Math.sin(u * Math.PI * 2) * zn.r / 1.15; }
        if (warn && (i + Math.floor(zn.t * 12)) % 2) continue;
        put(x, y, z, .07, CY, k);
      }
      // 지지직 번개: 바닥 위를 지그재그로 (감전 중엔 많고 밝게, 예고 땐 드문드문)
      const arcs = warn ? 2 : Math.round(NT.zone.arcs * (zn.w ? 1 : Math.max(1, zn.r / 1.6)));   // 넓은 전기 바닥은 번개도 많이 (덩그러니 비어 보이지 않게)
      for (let j = 0; j < arcs; j++) {
        if (warn && Math.random() < .5) continue;
        let px = zn.x + (Math.random() - .5) * (zn.w || zn.r * 1.6), pz = zn.z + (Math.random() - .5) * (zn.d || zn.r * 1.4), py = y;
        for (let s = 0; s < 9; s++) {
          const nx = px + (Math.random() - .5) * .45, nz = pz + (Math.random() - .5) * .35, ny = y + Math.random() * (warn ? .1 : .45);
          for (let q = 0; q < 3; q++) put(px + (nx - px) * q / 3, py + (ny - py) * q / 3, pz + (nz - pz) * q / 3, .045, q === 1 ? WH : CY, k);
          px = nx; pz = nz; py = ny;
          if (!inElectric(zn, px, pz)) break;
        }
      }
    }
    if (n) r.drawInstances(ib, n, 1, true);
  }
}

// 전기 쇠창살 함정 (stage.traps): idle → warn(파랗게 깜빡·불꽃) → shock(전기 바닥 — 위에 선 몸 경직). 드물게만 놓임 (NIGHTCLUB_ASSEMBLY.pGrate)
export class ShockGrate {
  constructor(g) { this.x = g.x; this.z = g.z; this.y = g.y; this.mesh = g.mesh; const G = NT.grate; this.ph = 'idle'; this.t = G.idle[0] + Math.random() * (G.idle[1] - G.idle[0]); }
  update(dt, game) {
    const G = NT.grate;
    this.t -= dt;
    if (this.t > 0) return;
    if (this.ph === 'idle') { this.ph = 'warn'; this.t = G.warn; }
    else if (this.ph === 'warn') { this.ph = 'shock'; this.t = G.shock; spawnElectricZone(game, this.x, this.z, { w: G.w, d: G.d, warn: 0, dur: G.shock }); }
    else { this.ph = 'idle'; this.t = G.idle[0] + Math.random() * (G.idle[1] - G.idle[0]); }
  }
  draw(r, game) {
    if (Math.abs(this.x - game.camX) > (game.viewHalf ?? 9) + 3) return;
    const k = this.ph === 'shock' ? 1.3 + Math.random() * .5 : this.ph === 'warn' ? (Math.random() < .5 ? .25 : .9) : .16 + Math.sin(game.time * 2) * .04;
    const c = this.ph === 'idle' ? [.5, .15, .9] : [.35, .85, 1];
    r.drawMesh(this.mesh, IDM, [c[0] * k, c[1] * k, c[2] * k, -1], 0);
  }
}
