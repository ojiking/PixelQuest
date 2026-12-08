// [tutroom] 튜토리얼 테스트 룸 — 실내 실험실 (2026-12-07 사용자 "배경이 그냥 야외인데, 실내 실험실 같은 분위기의 배경으로 해줘")
//  level.js Stage가 opts.tutorial이면 부름 (무기방 시험판·본 게임 튜토리얼 둘 다). 판정 없는 장식 + 낭떠러지 칸(hmap PIT)
//  바닥: 1 m 콘크리트 타일·줄눈·때, 낭떠러지 가장자리 바랜 경고 줄무늬, 앞쪽 철망 바닥 / 뒤 벽: 발판 강판·경고 띠·벽 판·관측창·배관·환풍구·벽 등
//  재생 캡슐(주인공이 깨어난 자리) · 끝 출구 셔터 · 앞 난간 · 단계 차단기(지금 단계의 보이지 않는 벽 자리에 내려와 있고 단계가 넘어가면 올라감)
//  색은 흙빛·채도 낮게, 선명한 색은 피뿐 (ART_DIRECTION). 수치 config.js TUT_LEVEL.room
import { TUT_LEVEL as T, TUT_BIOME } from './config.js';
import { MeshBuilder, hash3 } from './voxel.js';
import { Chunks, grid, box, cyl, emitGrid, rgb } from './env.js';

const R = T.room, K = R.col, S = R.s;
const PIT = -100;
const pick = (a, h) => a[Math.min(a.length - 1, Math.floor(h * a.length))];
const hv = (x, y, z) => hash3(Math.floor(x * 4), Math.floor(y * 4) + 31, Math.floor(z * 4) - 17);
const inPit = x => x >= T.pit[0] && x < T.pit[1];

// 바닥 칸 색 (wx, wz = 칸 왼쪽 앞 모서리 월드 좌표)
function floorColor(wx, wz) {
  const h = hv(wx, 0, wz);
  const P0 = T.pit[0], P1 = T.pit[1];
  // 낭떠러지 가장자리 0.75 m: 비스듬한 경고 줄무늬
  const dEdge = Math.min(Math.abs(wx - P0), Math.abs(wx - P1));
  if (dEdge < .75 && wz < R.rail.z) return (Math.floor((wx + wz) * 2) & 1) ? K.stripeK : (h < .25 ? K.grime : K.stripeY);
  if (wz >= 5.2) return (Math.floor(wx * 4) % 3 === 0 || Math.floor(wz * 4) % 3 === 0) ? K.grate : K.grateH;   // 앞쪽 철망 바닥
  // 걷는 길 경계 페인트 줄 (뒤 z −3.75, 앞 z 5.0)
  if ((wz >= -3.75 && wz < -3.5) || (wz >= 5 && wz < 5.25)) return (Math.floor(wx) & 1) ? K.line : K.joint;
  // 단계 경계: 바닥에 가로 페인트 줄 (차단기 자리)
  for (const g of gateXs()) if (wx >= g - .25 && wx < g) return (Math.floor(wz * 2) & 1) ? K.stripeY : K.stripeK;
  const fx = wx - Math.floor(wx), fz = wz - Math.floor(wz);
  if (fx < .2 || fz < .2) return K.joint;   // 1 m 타일 줄눈
  const tile = pick(K.tile, hash3(Math.floor(wx), 7, Math.floor(wz)));
  return h < .12 ? K.grime : tile;
}
let GATES = null;
export function gateXs() { return GATES ??= [...new Set(Object.values(T.gates))].sort((a, b) => a - b).filter(x => x < T.L - 1); }

// 뒤 벽 칸 색 (wx 월드 x, wy 높이, front = 앞면 칸인지)
function wallColor(wx, wy) {
  const h = hv(wx, wy, 1);
  const win = R.windows.find(([cx, w]) => Math.abs(wx + S / 2 - cx) < w / 2);
  const [dx, dw] = R.door;
  if (Math.abs(wx + S / 2 - dx) < dw / 2 && wy < 3.2) return wy > 2.95 || Math.abs(wx + S / 2 - dx) > dw / 2 - .26 ? K.frame : (Math.floor(wy * 4) % 2 ? K.door[0] : K.door[1]);   // 출구 셔터 (가로 골)
  if (wy < 1) return (Math.floor(wx * 4) % 8 === 0 && Math.floor(wy * 4) === 2) ? K.steel[2] : K.kick;      // 발판 강판 + 볼트
  if (wy < 1.25) return (Math.floor((wx + wy) * 2) & 1) ? K.stripeK : K.stripeY;                            // 경고 띠
  if (win && wy >= 2 && wy < 3.5) {
    const edge = Math.abs(wx + S / 2 - win[0]) > win[1] / 2 - .26 || wy < 2.25 || wy >= 3.25;
    if (edge) return K.frame;
    return Math.floor(wx * 4) % 6 === 0 ? K.frame : (wy > 3 || h < .1 ? K.glass2 : K.glass);                // 어두운 유리 (살)
  }
  if (wy < 3.8) {
    if (Math.floor(wx * 4) % 8 === 0 || Math.floor(wy * 4) === 10) return K.seam;                            // 2 m 벽 판 이음매
    return h < .07 ? K.rust : pick(K.panel, hash3(Math.floor(wx / 2), 3, 5));
  }
  if (wy < 4.1) return K.steel[1];                                                                            // 가로 테
  if (Math.floor(wx) % 6 === 3 && wy > 5 && wy < 5.75) return (Math.floor(wx * 4) + Math.floor(wy * 4)) & 1 ? K.steel[0] : K.grateH;   // 환풍구
  return h < .1 ? K.seam : pick(K.upper, hash3(Math.floor(wx / 3), 9, 2));
}

export function initTutRoom(stage, game) {
  const r = game.r, L = T.L;
  stage.biome = { ...TUT_BIOME, light: JSON.parse(JSON.stringify(TUT_BIOME.light)) };
  stage.solid = new Map(); stage.solids = [];
  for (let x = T.pit[0]; x < T.pit[1]; x++) for (let z = -8; z <= 8; z++) stage.hmap.set(x + ',' + z, PIT);   // 앞뒤 끝까지 낭떠러지 (점프로만 건넘)
  stage.zones = []; stage.hazardN = 0;
  const near = new Chunks(8), glow = new MeshBuilder(), lamps = [];
  const x0 = -12, x1 = L + 12, nz = Math.round((R.frontZ - R.backZ) / S);
  // ---- 바닥 (두께 0.5 m — 앞면이 보임), 낭떠러지 칸은 비움
  for (let cx = x0; cx < x1; cx += 8) {
    const g = grid(8 / S, 2, nz);
    box(g, 0, 0, 0, g.w - 1, 1, g.d - 1, (ix, iy, iz) => { const wx = cx + ix * S, wz = R.backZ + iz * S; return inPit(wx) ? -2 : iy === 1 ? floorColor(wx, wz) : K.steel[1]; });
    near.add(g, S, cx, -2 * S, R.backZ, { jitter: .06, seed: cx });
  }
  // ---- 낭떠러지 구덩이: 양쪽 강철 벽 + 칠흑에 가까운 바닥
  for (const [px, face] of [[T.pit[0], 0], [T.pit[1] - S, 1]]) {
    const g = grid(1, R.pitDepth / S, nz);
    box(g, 0, 0, 0, 0, g.h - 1, g.d - 1, (ix, iy, iz) => (iy % 8 === 0 ? K.steel[0] : (iz % 6 === 0 ? K.pitWall[1] : K.pitWall[0])));
    near.add(g, S, px, -R.pitDepth - 2 * S, R.backZ, { jitter: .05, seed: face });
  }
  { const g = grid((T.pit[1] - T.pit[0]) / S, 1, nz); box(g, 0, 0, 0, g.w - 1, 0, g.d - 1, K.pitBot); near.add(g, S, T.pit[0], -R.pitDepth - 2 * S, R.backZ, { jitter: 0 }); }
  // ---- 뒤 벽 (두께 0.75 m)
  const wh = Math.round(R.wallH / S);
  for (let cx = x0; cx < x1; cx += 8) {
    const g = grid(8 / S, wh, 3);
    box(g, 0, 0, 0, g.w - 1, g.h - 1, 2, (ix, iy, iz) => {
      const wx = cx + ix * S, wy = iy * S;
      if (inPit(wx) && wy < 1.25) return -2;   // 구덩이 위로는 벽 밑동이 없음 (구덩이 뒤가 뚫려 보이게)
      const c = wallColor(wx, wy);
      if (iz < 2 && (c === K.glass || c === K.glass2)) return -2;   // 유리는 앞 칸만 (두께 없이 들어가 보이게)
      return c;
    });
    near.add(g, S, cx, 0, R.backZ - 3 * S, { jitter: .07, seed: cx + 3 });
  }
  // 관측창 너머 흐린 불빛 (빛나는 판 — 유리 뒤)
  for (const [wx, ww] of R.windows) {
    const g = grid(ww / S - 2, 4, 1); box(g, 0, 0, 0, g.w - 1, 3, 0, (ix) => (ix % 5 === 2 ? -2 : 0x3c3a34));
    emitGrid(glow, g, S, wx - ww / 2 + S, 2.4, R.backZ - 3 * S, { jitter: .2 });
  }
  // ---- 배관 두 줄 + 받침
  for (let cx = x0; cx < x1; cx += 8) {
    const g = grid(8 / S, 4, 3);
    cyl(g, 'x', .5, 1, .7, 0, g.w - 1, (x) => (x % 16 === 0 ? K.steel[0] : K.pipe[0]));
    cyl(g, 'x', 2.6, 1, .9, 0, g.w - 1, (x) => (x % 24 === 4 ? K.rust : K.pipe[1]));
    for (let bx = 0; bx < g.w; bx += 8) box(g, bx, 0, 0, bx, 3, 0, K.steel[1]);
    near.add(g, S, cx, 4.45, R.backZ, { jitter: .08, seed: cx + 7 });
  }
  // ---- 벽 등 (갓 + 빛나는 전구) + 불빛
  for (let lx = 4; lx < L; lx += R.lampEvery) {
    if (inPit(lx)) continue;
    const g = grid(5, 2, 3); box(g, 0, 1, 0, 4, 1, 2, K.steel[1]); box(g, 0, 0, 2, 4, 0, 2, K.steel[0]);
    near.add(g, S, lx - .6, R.lamp.y, R.backZ, { jitter: .05 });
    const b = grid(3, 1, 2); box(b, 0, 0, 0, 2, 0, 1, K.bulb); emitGrid(glow, b, S, lx - .35, R.lamp.y - .05, R.backZ + S * .5, { jitter: .05 });
    lamps.push({ x: lx, y: R.lamp.y - .3, z: R.lamp.z + 1.2, r: R.lamp.r, k: R.lamp.k, c: R.lamp.c });
  }
  // ---- 재생 캡슐 (주인공이 깨어난 자리): 강철 받침·뚜껑, 깨진 유리, 흘러나온 흐린 액체
  {
    const [cx, cz] = R.capsule, g = grid(9, 13, 9);
    cyl(g, 'y', 4.5, 4.5, 4.4, 0, 1, K.steel[0]);                     // 받침
    cyl(g, 'y', 4.5, 4.5, 4.4, 11, 12, K.steel[1]);                   // 뚜껑
    cyl(g, 'y', 4.5, 4.5, 4.4, 2, 10, (x, y, z) => {                  // 깨진 유리 벽 (가장자리만, 앞쪽은 깨져 뚫림)
      const d = Math.hypot(x + .5 - 4.5, z + .5 - 4.5); if (d < 3.6) return -2;
      if (z > 5 && y < 3 + ((x * 7) % 5)) return -2;
      return hash3(x, y, z) < .2 ? K.frame : K.glass2;
    });
    for (const a of [0, 8]) box(g, a, 2, 4, a, 10, 4, K.steel[2]);   // 기둥
    near.add(g, S, cx - 1.1, 0, cz - 1.1, { jitter: .08 });
    const p = grid(10, 1, 8); box(p, 0, 0, 0, 9, 0, 7, (x, y, z) => (Math.hypot(x - 3, (z - 4) * 1.4) < 3.8 + hash3(x, 0, z) * 1.5 ? K.liquid : -2));   // 흘러나온 액체
    near.add(p, S, cx - .6, -S + .02, cz + .6, { jitter: .05 });
    const cb = grid(2, 12, 2); box(cb, 0, 0, 0, 1, 11, 1, K.kick); near.add(cb, S, cx - .2, 3.2, R.backZ + .05, { jitter: .05 });   // 천장으로 가는 굵은 케이블
  }
  // ---- 끝 출구 셔터 위 호박색 경광등
  { const b = grid(2, 2, 2); box(b, 0, 0, 0, 1, 1, 1, K.amber); emitGrid(glow, b, S, R.door[0] - .25, 3.4, R.backZ + S * .2, { jitter: .05 }); }
  // ---- 양 끝 옆벽 (방이 닫혀 보이게)
  for (const wx of [-1, L + .5]) {
    const g = grid(2, wh, nz); box(g, 0, 0, 0, 1, g.h - 1, g.d - 1, (ix, iy, iz) => (iy * S < 1 ? K.kick : (iz % 8 === 0 ? K.seam : pick(K.panel, hash3(iz >> 3, iy >> 3, wx)))));
    near.add(g, S, wx, 0, R.backZ, { jitter: .07, cull: false });
  }
  // ---- 앞 난간 (기둥 2 m마다 + 가로대)
  for (let cx = x0; cx < x1; cx += 8) {
    const g = grid(8 / S, Math.round(R.rail.h / S) + 1, 1);
    box(g, 0, g.h - 1, 0, g.w - 1, g.h - 1, 0, (ix) => (inPit(cx + ix * S) ? -2 : K.steel[2]));
    for (let ix = 0; ix < g.w; ix += 8) if (!inPit(cx + ix * S)) box(g, ix, 0, 0, ix, g.h - 2, 0, K.steel[0]);
    near.add(g, S, cx, 0, R.rail.z, { jitter: .05 });
  }
  // ---- 차단기 기둥 (뒤) — 팔은 TutRoomFx가 매 프레임 그림
  for (const gx of gateXs()) {
    const g = grid(2, 6, 2); box(g, 0, 0, 0, 1, 5, 1, (x, y) => (y >= 4 ? K.stripeY : K.steel[0]));
    near.add(g, S, gx - .25, 0, R.boom.z0 - .25, { jitter: .05 });
  }
  stage.envNear = near.build(r); stage.envFar = []; stage.envGround = [];
  stage.glow = glow.build(r);
  stage.lamps = lamps;
  stage.terrain = new MeshBuilder().build(r);   // 바닥은 envNear에 (빈 메시 — game.render가 그대로 부름)
  stage.tutRoom = new TutRoomFx();
  stage.traps.push(stage.tutRoom);
  stage.buildMs = { terrain: 0, obstacles: 0, env: near.faces };
}

// 움직이는 것: 단계 차단기 팔 (지금 단계의 보이지 않는 벽 자리만 내려옴 → 단계가 넘어가면 올라감) + 경광등 깜빡임
export class TutRoomFx {
  constructor() { this.x = undefined; this.z = undefined; this.ang = new Map(); this.buf = new Float32Array(7 * 160); this.t = 0; }
  update(dt, g) {
    this.t += dt;
    const tut = g.tut, cur = tut ? (T.gates[tut.step] ?? T.gates.move) : Infinity;
    for (const gx of gateXs()) {
      const want = gx === cur && tut?.step !== 'done' ? 0 : Math.PI / 2;   // 0 = 가로막음, π/2 = 올라감
      const a = this.ang.get(gx) ?? want;
      this.ang.set(gx, a + Math.max(-R.boom.lift * dt, Math.min(R.boom.lift * dt, want - a)));
    }
  }
  draw(r, g) {
    const B = R.boom, ib = this.buf, yk = rgb(K.stripeY), kk = rgb(K.stripeK);
    let n = 0;
    for (const gx of gateXs()) {
      if (Math.abs(gx - g.camX) > g.viewHalf + 4) continue;
      const a = this.ang.get(gx) ?? Math.PI / 2, len = B.z1 - B.z0, cnt = Math.ceil(len / B.cube);
      for (let i = 0; i < cnt && n < 150; i++) {
        const d = (i + .5) * B.cube, c = (Math.floor(d / .6) & 1) ? kk : yk, o = n * 7;
        ib[o] = gx; ib[o + 1] = B.y + Math.sin(a) * d; ib[o + 2] = B.z0 + Math.cos(a) * d; ib[o + 3] = B.cube; ib[o + 4] = c[0]; ib[o + 5] = c[1]; ib[o + 6] = c[2]; n++;
      }
      if (a < .2 && (this.t * 2 % 1) < .5) { const o = n * 7, c = rgb(K.amber); ib[o] = gx; ib[o + 1] = 1.65; ib[o + 2] = B.z0; ib[o + 3] = .2; ib[o + 4] = c[0] * 1.6; ib[o + 5] = c[1] * 1.6; ib[o + 6] = c[2] * 1.6; n++; }   // 내려와 있으면 경광등 깜빡
    }
    if (n) r.drawInstances(ib, n);
  }
}
