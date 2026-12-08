// [cavern] 챕터 6 '대공동' — 길 연출 장치 시험장 (무기방 End 키, game.labCavern)
//  사용자 2026-12-05 "무조건 아래로 내려가기만 하지말고, 내려가는 방식도 계단만 쓸게 아니라. 엘레베이트 등도 이용하고, 잠깐 올라가는 구간도 있게 하는등 다채롭게 구성해 줘"
//   · "짧은 낭떠러지로 뛰어내리게 하는것도 좋다. 아래쪽에 물이 고여있고"
//  지상(0) → 지하 26 m: ① 고속도로 경사로 ↓ ② 화물 엘리베이터 ↓(위에서 싸움) ③ 멈춘 에스컬레이터 ↑(드럼통) ④ 낭떠러지 → 폭포 웅덩이 ↓
//   ⑤ 기울어진 지붕 ↑ ⑥ 무너지는 지붕 미끄럼 ↓ ⑦ 둥지 리프트 ↓ → 둥지 앞 평지(보스 자리, 아직 비어 있음)
//  높이는 x로만 바뀜: stage.elev(x) (로봇 공장·육포 공장과 같은 방식 → 카메라는 각도 그대로 높이만 따라가고, 적 생성·폭발·조각·핏자국 맵이 그 층을 씀)
//   엘리베이터 자리는 지금 판 높이(Lift.y)를 돌려줌 → 위에 선 몸이 같이 내려감. 판 앞뒤 난간 밖은 승강로 낭떠러지(stage.voidAt), 아래 출구는 도착 전엔 철문(벽)
//  이 파일: 배치·높이 함수 · 바닥 메시(16 m 토막) · 뒤 배경(암벽·쓰러진 마천루·승강로 벽·난간·작업등·황금 더미) · CavernScene(바닥·판·철문·물·폭포 그리기)
//  장치의 움직임·판정은 cavern_devices.js. 수치 config.js CAVERN · CAVERN_BIOME. 테스트 tools/tests/cavern_path.js
import { CAVERN as C, CAVERN_BIOME, CAVERN_ZONES, CAVERN_ZONES_BEAST, LANE } from './config.js';
import { MeshBuilder, FACES, hash3 } from './voxel.js';
import { Chunks, grid, box, rgb, shadeC, mixC, vnoise, emitGrid } from './env.js';
import { Prop, Item } from './props.js';
import { mat4 } from './math.js';
import { rollWeapon } from './game.js';
import { Lift, DrumChute, Pool, SlideFx } from './cavern_devices.js';
import { buildCavernDress, corpseMesh, plankMesh, isOpen, inWalls, edgeZAt, clawAt } from './cavern_dress.js';   // [cvart] 장면별 장식
import { ruinColor, buildCavernRuin } from './cavern_ruin.js';
import { CavernWeather } from './cavern_weather.js';   // [cvrain] 비와 번개   // [cvruin] 폐허 바닥
import { buildCavernPuddles } from './cavern_puddles.js';
import { cavernWreckSolids } from './cavern_wrecks.js';   // [cvwreck] 걷는 길에 걸친 차 판정   // [cvpuddle] 넓은 빗물 웅덩이
import { buildCavernVista, drawCavernVista, disposeCavernVista } from './cavern_vista.js';      // [cvart] 길 뒤 먼 풍경

const K = C.color;
const TOP = FACES[2], PX = FACES[0], NX = FACES[1], PZ = FACES[4];
const pick = (arr, h) => arr[Math.floor(h * arr.length) % arr.length];
const hv = (x, y, z, s = 0) => hash3(Math.floor(x * 4) + s * 13, Math.floor(y * 4) + 5, Math.floor(z * 4) + 17);
const M = mat4.create(), IDENT = mat4.create();

// ---------------------------------------------------------------- 배치 · 높이
export const cavernLayout = () => ({ L: C.L, path: C.path.map(p => ({ ...p })) });
const segOf = (path, x) => { for (const s of path) if (x >= s.a && x < s.b) return s; return x < path[0].a ? path[0] : path[path.length - 1]; };
const segY = (s, x) => (s.from != null ? s.from + (s.to - s.from) * Math.min(1, Math.max(0, (x - s.a) / (s.b - s.a))) : s.y);
// 바닥 메시용 고정 높이: 엘리베이터 자리는 승강로 바닥(도착 높이 0.6 m 아래 — 판이 내려와 앉는 자리)
export const staticY = (path, x) => { const s = segOf(path, x); return s.lift ? C.lift[s.lift].bottom - .6 : segY(s, x); };
// 바닥 높이 (판정): 엘리베이터 자리 = 판 높이, 아래 출구 철문(도착 전) = 판 위 2.5 m 벽
export function makeCavernElev(path, lifts) {
  const byId = Object.fromEntries(lifts.map(L => [L.id, L]));
  return x => {
    for (const L of lifts) if (!L.open && x >= L.b && x < L.b + L.def.gateW) return L.y + 2.5;
    const s = segOf(path, x);
    return s.lift ? byId[s.lift].y : segY(s, x);
  };
}

// ---------------------------------------------------------------- 바닥 메시 (x 16 m 토막 — 화면 근처만 그림)
function floorColor(kind, x, z, xi) {
  const h = hash3(xi, 7, z), h2 = hash3(xi >> 2, 3, z >> 1);
  if (z < -4) {   // 걷는 길 뒤: 먼지 덮인 잔해 바닥 (구간 색을 조금 섞음)
    if (kind === 'lift') return K.pit;
    if (kind === 'pool') return pick(K.mud, h);
    if (kind === 'nest') return h < .06 ? pick(K.gold, h2) : shadeC(pick(K.rock, h), .8);
    return h < .1 ? K.gravel : mixC(pick(K.rock, h), pick(K.concrete, h2), .4);
  }
  switch (kind) {
    case 'street': return z === -4 || z === 5 ? pick(K.concrete, h) : z === 1 && (xi & 4) ? K.line : h < .08 ? K.concreteD : pick(K.asphalt, h);
    case 'highway': return z === -4 || z === 5 ? K.concrete[2] : z === 0 && (xi & 4) ? K.line : h < .1 ? K.concreteD : pick(K.asphalt, h);
    case 'ledge': case 'rubble': return h < .14 ? K.gravel : pick(K.concrete, h2);
    case 'hall': return ((xi >> 2) + z) & 1 ? K.tile[0] : h < .2 ? K.tile[2] : K.tile[1];
    case 'mezz': return h < .1 ? K.concreteD : ((xi >> 1) + z) & 1 ? K.concrete[0] : K.concrete[3];
    case 'escalator': return z === -4 || z === 5 ? K.rubber : (xi & 1) ? K.tread[0] : K.stripe[0];
    case 'pool': return pick(K.mud, h);
    case 'bank': return h < .3 ? K.mud[1] : K.gravel;
    case 'roof': return h < .12 ? K.gravel : pick(K.tar, h);
    case 'slide': return h < .25 ? K.concreteD : pick(K.tile, h2);
    case 'lift': return K.pit;
    case 'nest': return h < .08 ? pick(K.gold, h2) : h < .2 ? K.rockD : pick(K.rock, h2);
  }
  return K.concrete[0];
}
function sideColor(kind, x, y, z) {
  const h = hv(x, y, z);
  if (kind === 'pool' || kind === 'nest' || kind === 'bank') return pick(K.rock, h);
  if (kind === 'mezz' || kind === 'hall' || kind === 'ledge') return ((Math.floor(y + 100) % 3) === 0 ? K.concreteD : pick(K.concrete, h));   // 층 슬래브
  if (kind === 'escalator') return K.steel[(Math.floor(z) & 1)];
  return h < .2 ? K.concreteD : pick(K.concrete, h);
}
function buildTerrain(r, path, L) {
  const W = C.col, CH = C.chunk, map = new Map(), Z0 = C.backZ, nz = Math.ceil(C.frontZ - C.backZ), B = C.bottomY;
  const cols = [];
  // [cvart] 열린 구간(CAVERN.vista.open)은 바닥 뒤 끝을 들쭉날쭉 edgeZAt(x)까지만 → 그 뒤로 먼 풍경이 보임 (걷는 길·판정은 그대로)
  for (let x = -14; x < L + 16; x += W) { const xc = x + W / 2, kind = segOf(path, xc).kind; cols.push({ x0: x, x1: x + W, y: staticY(path, xc), kind, xi: Math.floor(x / W), k0: isOpen(kind, xc) ? Math.round(edgeZAt(xc) - Z0) : 0 }); }
  const cargo = C.path.find(p => p.lift && C.lift[p.lift].combat);
  const chunkOf = x => { const k = Math.floor(x / CH); let c = map.get(k); if (!c) map.set(k, c = { mb: new MeshBuilder(), x0: k * CH, x1: k * CH + CH, zMin: Z0 }); return c; };
  cols.forEach((c, i) => {
    const mb = chunkOf(c.x0).mb, n = cols[i + 1];
    const edge = n && n.y < c.y - 1;   // 낭떠러지·승강로 끝: 경고 줄
    for (let k = c.k0; k < nz; k++) {
      const z = Z0 + k, zi = Math.floor(z);
      let col = floorColor(c.kind, c.x0, zi, c.xi);
      if (edge && z > -4.5 && z < 6) col = K.stripe[(c.xi + zi) & 1];
      if (z >= C.ruin.z[0] && z < C.ruin.z[1] && !C.ruin.skip.includes(c.kind)) {   // [cvruin] 걷는 길 둘레는 0.25 m 칸으로 쪼개 금·흙먼지·구멍을 칠함
        const S = C.ruin.s;
        for (let sx = 0; sx < W - 1e-6; sx += S) for (let sz = 0; sz < 1 - 1e-6; sz += S) { const v = rgb(ruinColor(c.kind, col, c.x0 + sx + S / 2, z + sz + S / 2)); mb.quad(TOP, c.x0 + sx, c.y - 1, z + sz, S, 1, S, v, v, 0, null); }
        continue;
      }
      const v = rgb(col);
      mb.quad(TOP, c.x0, c.y - 1, z, W, 1, 1, v, v, 0, null);
    }
    { const v = rgb(sideColor(c.kind, c.x0, c.y, 9)), d = rgb(shadeC(sideColor(c.kind, c.x0, c.y - 3, 9), .7)); mb.quad(PZ, c.x0, B, Z0 + nz - 1, W, c.y - B, 1, d, v, 0, null); }   // 앞면 (깊이 아래까지)
    if (n && Math.abs(n.y - c.y) > 1e-3 && !(Math.abs(c.x1 - cargo.a) < 1e-3)) {   // 옆 기둥과 높이 차 → 계단 면·낭떠러지·승강로 벽 (1 m 칸마다 색) — [cvart] 화물 승강로 왼쪽 벽은 잘린 마천루 층(cavern_dress.js)이 대신
      const hiK = n.y > c.y ? n.kind : c.kind, lo = Math.min(c.y, n.y), hi = Math.max(c.y, n.y), face = n.y < c.y ? PX : NX, fx = n.y < c.y ? c.x1 - 1 : c.x1;
      for (let y = lo; y < hi - 1e-3; y += 1) {
        const dy = Math.min(1, hi - y);
        for (let k = (n.y > c.y ? n : c).k0; k < nz; k += 2) { const v = rgb(sideColor(hiK, c.x1, y, Z0 + k)); mb.quad(face, fx, y, Z0 + k, 1, dy, Math.min(2, nz - k), v, v, 0, null); }
      }
    }
  });
  return [...map.values()].map(c => ({ x0: c.x0, x1: c.x1, zMin: c.zMin, mesh: c.mb.build(r) }));
}

// ---------------------------------------------------------------- 뒤 배경
function V(ch, s, x, y, z, w, h, d, fill, opt = {}) { const g = grid(w / s, h / s, d / s); fill(g); ch.add(g, s, x, y, z, { seed: (x * 7 + z * 3) | 0, ...opt }); return g; }
const lowHigh = (path, x0, x1) => { let lo = Infinity, hi = -Infinity; for (let x = x0; x <= x1 + 1e-6; x += .5) { const y = staticY(path, x); lo = Math.min(lo, y); hi = Math.max(hi, y); } return [lo, hi]; };
// 뒤 암벽 (지층 띠 · 묻힌 건물 외벽 조각 · 울퉁불퉁한 앞면) — 지상 구간은 무너진 벽돌 건물 외벽
function rockWall(c, path, x0, w, H = C.rock.h) {
  const R = C.rock, s = R.s, [lo0, hi] = lowHigh(path, x0, x0 + w), lo = lo0 - 1, top = hi + H, z0 = C.backZ - R.depth, street = x0 < 56, nest = x0 > 250;
  V(c.near, s, x0, lo, z0, w, top - lo, R.depth, g => {
    for (let ix = 0; ix < g.w; ix++) {
      const wx = x0 + (ix + .5) * s, colTop = g.h - 1 - Math.floor(vnoise(wx * .18, 3, 9) * (street ? 9 : 5));
      for (let iy = 0; iy <= colTop; iy++) {
        const wy = lo + iy * s, claw = nest ? clawAt(wx, wy, lo0) : 0, off = claw ? 0 : Math.floor(vnoise(wx * .3, wy * .3, 3) * 3 + vnoise(wx * 1.1, wy * 1.1, 5) * 1.6);   // [cvart] 발톱 자국 자리는 앞면을 평평하게
        for (let iz = 0; iz < g.d - off; iz++) {
          let col;
          if (iz < g.d - off - 1) col = K.rockD;                      // 속 (안 보임)
          else if (street) {                                          // 무너진 벽돌 건물 외벽: 창 칸 + 층 띠
            const u = ((wx % 3) + 3) % 3, v = ((wy % 3.2) + 3.2) % 3.2;
            col = v < .5 ? K.concrete[2] : u > .8 && u < 2.2 && v > 1.1 && v < 2.6 ? K.window : pick(K.brick, hv(wx, wy, 1));
          } else {
            const bld = vnoise(wx * .1, wy * .12, 11) > .7;             // 묻힌 건물 조각 (창 칸이 보이는 콘크리트)
            if (bld) { const u = ((wx % 1.5) + 1.5) % 1.5, v = ((wy % 2) + 2) % 2; col = v < .5 ? K.concreteD : u > .5 && v > .9 && v < 1.7 ? K.window : pick(K.concrete, hv(wx, wy, 2)); }
            else { const band = Math.floor(wy * .9 + vnoise(wx * .15, 0, 4) * 3); col = hv(wx, wy, 3) < .07 ? K.rockD : K.rock[((band % 5) + 5) % 5]; }
            if (wx > 250 && hv(wx, wy, 7) < .04) col = pick(K.gold, hv(wx, wy, 8));   // 둥지 근처: 황금 줄기
            if (claw && iz === g.d - off - 1) col = claw === 2 ? K.gold[1] : K.rockD;      // [cvart] 거대한 발톱 자국: 깊은 홈 + 바닥에 녹은 금
          }
          g.set(ix, iy, iz, col);
        }
      }
    }
  });
  if (nest) for (let wx = x0; wx < x0 + w; wx += .25) for (let wy = lo0; wy < lo0 + 10; wy += .25) if (clawAt(wx + .1, wy + .1, lo0) === 2) V(c.glow, .25, wx, wy, C.backZ, .25, .25, .12, g => g.set(0, 0, 0, 0xd08a34));   // [cvart] 발톱 자국 속 빛나는 금 ([cvart r2] 주황빛 — 노란 비처럼 보이지 않게)
  if (x0 > 248) for (let i = 0; i < 1; i++) {   // 둥지 근처: 빛나는 황금 줄기 (암벽 앞면 — [cvart] 발톱 자국과 겹쳐 비 오듯 보여 10 → 1)
    const gx = x0 + hv(x0, i, 1) * w, gy = lo0 + .5 + hv(x0, i, 2) * 6, len = 1 + hv(x0, i, 3) * 2.5;
    V(c.glow, .25, gx, gy, C.backZ - .2, .25, len, .25, g => box(g, 0, 0, 0, g.w - 1, g.h - 1, 0, (ix, iy) => (hv(gx, iy, 4) < .3 ? -2 : K.gold[2])));
  }
}
// 쓰러진 마천루 실루엣: 땅에 묻힌 밑동에서 deg 기울기로 비스듬히 (층 띠 + 어두운 창 칸, 부러진 꼭대기)
function tower(c, path, [x, w, len, deg]) {
  const s = .5, a = deg * Math.PI / 180, dx = Math.cos(Math.abs(a)) * Math.sign(deg), dy = Math.sin(Math.abs(a)), px = -dy * Math.sign(deg), py = Math.abs(dx);
  const y0 = staticY(path, x) - 1.5, corners = [[0, 0], [dx * len, dy * len], [px * w, py * w], [dx * len + px * w, dy * len + py * w]];
  const bx0 = Math.min(...corners.map(p => p[0])), bx1 = Math.max(...corners.map(p => p[0])), by1 = Math.max(...corners.map(p => p[1]));
  const zB = C.backZ + .2, depth = 3;
  V(c.near, s, x + bx0, y0, zB, bx1 - bx0, by1, depth, g => {
    for (let ix = 0; ix < g.w; ix++) for (let iy = 0; iy < g.h; iy++) {
      const lx = bx0 + (ix + .5) * s, ly = (iy + .5) * s, u = lx * dx + ly * dy, v = lx * px + ly * py;
      if (u < 0 || u > len || v < 0 || v > w) continue;
      if (u > len - 2.5 && hv(x + lx, ly, 3) < (u - len + 2.5) / 3) continue;   // 부러진 꼭대기
      const fu = ((u % 1.5) + 1.5) % 1.5, fv = ((v % 1.25) + 1.25) % 1.25;
      const col = fu < .35 ? shadeC(K.tower[1], .78) : fv > .35 && fv < 1.0 && fu > .6 ? (hv(x + lx, ly, 5) < .15 ? K.rockD : K.window) : pick(K.tower, hv(x + lx, ly, 6));
      for (let iz = 0; iz < g.d; iz++) g.set(ix, iy, iz, iz === g.d - 1 ? col : K.rockD);
    }
  });
}
// 엘리베이터 승강로: 뒤 벽(층 슬래브가 3 m마다 — 내려가면 위로 지나가 하강이 읽힘)·안내 레일·아래 출구 위 벽
function shaft(c, Lf) {
  const D = Lf.def, s = .5, z0 = D.band[0] - 1.5, y0 = D.bottom - 1, y1 = D.top + 7;
  // [cvart] 뒤 벽(층 슬래브)은 없앰 → 철골 틀(cavern_dress.js shaftFrame) 사이로 먼 풍경이 보임 · 화물 승강로의 아래 출구 위 벽은 잘린 마천루 층이 대신
  for (const rx of [Lf.a + .3, Lf.b - .7]) V(c.near, .2, rx, y0, z0 + 1, .4, y1 - y0, .4, g => box(g, 0, 0, 0, g.w - 1, g.h - 1, g.d - 1, (ix, iy) => (ix === 1 ? K.steel[2] : iy % 10 === 0 ? K.rail : K.steel[0])));   // 안내 레일 (I빔)
  if (!D.combat) V(c.near, s, Lf.b, D.bottom + D.door, z0, D.gateW, D.top + 3 - D.bottom - D.door, D.band[1] + 1.2 - z0, g => box(g, 0, 0, 0, g.w - 1, g.h - 1, g.d - 1, (ix, iy, iz) => (iy < 2 ? K.stripe[(iz + iy) & 1] : pick(K.concrete, hv(ix, iy, iz)))));   // 아래 출구 위 벽
  if (D.glow) V(c.glow, .5, Lf.a, D.bottom - .58, D.band[0], Lf.b - Lf.a, .5, D.band[1] - D.band[0], g => box(g, 0, 0, 0, g.w - 1, 0, g.d - 1, (ix, iy, iz) => (hv(ix, 1, iz) < .55 ? pick(K.gold, hv(ix, 2, iz)) : -2)));   // 승강로 바닥의 황금 (빛남)
}
// 비탈을 따라가는 난간·턱 (x0~x1, z0, 두께 d, 높이 h): fillC(wx, iy) → 색 (-1 = 빈칸)
// [cvruin] 무너진 난간: 윗부분이 들쭉날쭉 깨져 나감 (높이 h의 25~100%만 남음, 군데군데 바닥까지)
const crumbled = (wx, rel, h, seed) => rel > h * (.25 + .75 * vnoise(wx * 1.4, seed, 77) ** 1.4);
function slopeRail(c, path, x0, x1, z0, d, h, s, fillC) {
  const [lo, hi] = lowHigh(path, x0, x1);
  V(c.near, s, x0, lo, z0, x1 - x0, hi - lo + h, d, g => {
    for (let ix = 0; ix < g.w; ix++) {
      const wx = x0 + (ix + .5) * s, fy = staticY(path, wx);
      for (let iy = 0; iy < g.h; iy++) { const wy = lo + (iy + .5) * s, rel = wy - fy; if (rel < 0 || rel > h) continue; const col = fillC(wx, rel, ix); if (col >= 0) for (let iz = 0; iz < g.d; iz++) g.set(ix, iy, iz, col); }
    }
  });
}
function rubblePile(c, x, y, z, seed) {
  const s = .25, w = 1.2 + hv(x, 1, seed) * 1.6, h = .5 + hv(x, 2, seed) * .9;
  V(c.near, s, x - w / 2, y, z, w, h, 1.4, g => {
    const cx = g.w / 2, cz = g.d / 2;
    for (let ix = 0; ix < g.w; ix++) for (let iz = 0; iz < g.d; iz++) {
      const rr = ((ix + .5 - cx) / cx) ** 2 + ((iz + .5 - cz) / cz) ** 2; if (rr > 1) continue;
      const top = Math.floor(g.h * Math.sqrt(1 - rr) * (.7 + hv(ix, iz, seed) * .5));
      for (let iy = 0; iy < Math.min(g.h, top); iy++) g.set(ix, iy, iz, hv(ix, iy, iz + seed) < .12 ? K.rail : pick(K.concrete, hv(iz, ix, iy + seed)));
    }
  }, { bottom: false });
}
function buildBackdrop(r, path, lifts, L) {
  const c = { near: new Chunks(8), glow: new Chunks(16) }, lamps = [], fires = [];
  for (let x = -14; x < L + 16; x += 8) if (inWalls(x + 4)) rockWall(c, path, x, 8);   // [cvart] 암벽은 거리·지하 상가·둥지 오른쪽에만 — 나머지는 열어 먼 풍경
  { const Wf = C.waterfall; rockWall(c, path, Wf.x - 4, Wf.w + 8, 30); }                 // [cvart] 폭포가 쏟아지는 암벽 기둥 (화면 위 끝 너머까지)
  for (const t of C.towers) tower(c, path, t);
  for (const Lf of lifts) shaft(c, Lf);
  const seg = k => path.find(s => s.kind === k);
  // ① 고속도로: 뒤·앞 콘크리트 방호벽 (군데군데 부서짐)
  const hw = seg('highway');
  for (const z0 of [-4.1, 5.05]) slopeRail(c, path, hw.a - 6, hw.b + 3, z0, .4, .8, .2, (wx, rel) => (vnoise(wx * .6, z0, 2) < .3 || crumbled(wx, rel, .8, z0) ? -1 : hv(wx, rel, z0) < .1 ? K.rust[0] : rel > .65 ? K.concrete[3] : rel < .15 ? K.concreteD : pick(K.concrete, hv(wx, rel, z0, 1))));   // [cvruin] 군데군데 무너진 방호벽
  // ③ 에스컬레이터: 비스듬한 난간(유리 대신 금속 판 + 검은 손잡이 고무)
  const es = seg('escalator');
  for (const z0 of [-4.0, 4.95]) slopeRail(c, path, es.a - .5, es.b + .5, z0, .25, 1.05, .125, (wx, rel) => crumbled(wx, rel, 1.05, z0 + 9) ? -1 : hv(wx, rel, z0) < .12 ? K.rust[1] : (rel > .92 ? K.rubber : rel < .12 ? K.steel[2] : (Math.floor(wx * 2) & 1) ? K.steel[1] : K.steel[0]));
  // ⑤ 지붕: 뒤 난간 턱 + 실외기
  const rf = path.filter(s => s.kind === 'roof');
  slopeRail(c, path, rf[0].a, rf[rf.length - 1].b, -4.1, .4, .7, .25, (wx, rel) => (crumbled(wx, rel, .7, 5) ? -1 : rel > .5 ? K.concrete[3] : K.tar[1]));
  for (const [x, z] of [[228, -6.5], [234.5, -5.6]]) V(c.near, .25, x, staticY(path, x), z, 1.5, 1.1, 1.2, g => box(g, 0, 0, 0, g.w - 1, g.h - 1, g.d - 1, (ix, iy, iz) => (iz === g.d - 1 && ix > 0 && ix < g.w - 1 && iy > 0 && iy < g.h - 1 ? ((ix + iy) & 1 ? K.steel[2] : K.rubber) : K.steel[1])), { bottom: false });
  // ⑥ 미끄럼: 부서진 지붕 판 조각·철근 (뒤)
  const sl = seg('slide');
  for (let x = sl.a + 1; x < sl.b - 1; x += 3) V(c.near, .25, x, staticY(path, x + 1) - .2, -5.5 - hv(x, 1, 1) * 2, 1.8, 1, 1, g => { box(g, 0, 0, 0, g.w - 1, 1, g.d - 1, (ix, iy, iz) => pick(K.tile, hv(ix, iy, iz + x))); for (let i = 0; i < 3; i++) box(g, 1 + i * 2, 2, 1, 1 + i * 2, 2 + i, 1, K.rail); }, { bottom: false });
  // 잔해 더미 (길 뒤, 평평한 구간)
  for (let x = 6; x < L - 4; x += 7 + hv(x, 3, 3) * 5) {
    const s = segOf(path, x); if (s.lift || s.from != null || s.kind === 'pool') continue;
    rubblePile(c, x, staticY(path, x), -4.6 - hv(x, 4, 4) * 2.4, Math.floor(x));   // [cvart] 열린 뒤 끝(−8.5~) 앞에
  }
  // 작업등 (길 뒤 기둥 + 빛나는 전구, 불빛은 stage.lamps)
  for (let x = 8; x < L - 2; x += C.lampEvery) {
    const s = segOf(path, x); if (s.lift || s.kind === 'slide') continue;
    const y = staticY(path, x), H = C.lampH;
    V(c.near, .1, x - .05, y, -4.6, .2, H + .3, .2, g => { box(g, 0, 0, 0, 1, g.h - 1, 1, K.steel[2]); });
    V(c.near, .1, x - .25, y + H, -4.6, .5, .2, .6, g => box(g, 0, 0, 0, g.w - 1, g.h - 1, g.d - 1, K.steel[2]));
    V(c.glow, .1, x - .15, y + H - .1, -4.2, .3, .1, .2, g => box(g, 0, 0, 0, g.w - 1, 0, g.d - 1, 0xffc070));
    lamps.push({ x, y: y + H, z: -3.0 });
  }
  // ⑦ 둥지 앞: 황금 더미 (빛남 — 보스 자리 예고)
  const ns = seg('nest'), gy = ns.y;
  V(c.near, .25, ns.a + 13, gy, -10.5, 6, 2.2, 3.5, g => {
    const cx = g.w / 2, cz = g.d / 2;
    for (let ix = 0; ix < g.w; ix++) for (let iz = 0; iz < g.d; iz++) { const rr = ((ix + .5 - cx) / cx) ** 2 + ((iz + .5 - cz) / cz) ** 2; if (rr > 1) continue; const top = Math.floor(g.h * Math.sqrt(1 - rr) * (.75 + hv(ix, iz, 9) * .3)); for (let iy = 0; iy < top; iy++) g.set(ix, iy, iz, hv(ix, iy, iz) < .1 ? K.rockD : pick(K.gold, hv(iz, ix, iy))); }
  }, { bottom: false });
  V(c.glow, .25, ns.a + 14, gy + 1.1, -8.3, 4, .25, .5, g => box(g, 0, 0, 0, g.w - 1, 0, 0, (ix) => (hv(ix, 3, 3) < .5 ? K.gold[2] : -2)));
  for (const [x, y] of [[ns.a + 16, gy + 2.6], [ns.a + 6, gy + 3], [260, -22.5]]) lamps.push({ x, y, z: -5, gold: true });
  const bands = new Map();
  buildCavernDress({ c, Y: x => staticY(path, x), path, lifts, lamps, fires, bands });   // [cvart] 장면별 장식 (컨셉아트 po_*_r1)
  buildCavernRuin({ c, Y: x => staticY(path, x), path });   // [cvruin] 폐허 바닥 잔해 (부스러기·들린 판·앞 끝 덩어리)
  const near = c.near.build(r), glow = c.glow.build(r);
  const shaftBands = [...bands.values()].map(b => ({ y0: b.y0, y1: b.y1, chunks: b.c.build(r), faces: b.c.faces }));   // 승강로 장식: 높이 띠별
  return { near, glow, lamps, fires, shaftBands, faces: c.near.faces + c.glow.faces + shaftBands.reduce((a, b) => a + b.faces, 0) };
}

// ---------------------------------------------------------------- 움직이는 것의 메시 (엘리베이터 판·철문 · 물)
function liftMeshes(r, Lf) {
  const D = Lf.def, s = .25, z0 = D.band[0] - .3, w = Lf.b - Lf.a, d = D.band[1] - D.band[0] + .6;
  const plat = grid(w / s, 1.6 / s, d / s);
  box(plat, 0, 0, 0, plat.w - 1, 1, plat.d - 1, (ix, iy, iz) => (ix < 2 || ix >= plat.w - 2 || iz < 2 || iz >= plat.d - 2 ? K.stripe[((ix + iz) >> 1) & 1] : ((ix >> 1) + (iz >> 1)) & 1 ? K.steel[0] : K.steel[1]));   // 줄무늬 테두리 + 체크 철판
  for (const iz of [0, plat.d - 1]) {   // 앞뒤 난간: 1 m마다 기둥 + 위·가운데 가로대
    box(plat, 0, 5, iz, plat.w - 1, 5, iz, K.stripe[0]); box(plat, 0, 3, iz, plat.w - 1, 3, iz, K.steel[2]);
    for (let ix = 0; ix < plat.w; ix += 4) box(plat, ix, 2, iz, ix, 5, iz, K.steel[2]);
  }
  const mb = new MeshBuilder(); emitGrid(mb, plat, s, 0, 0, 0, { cull: false });
  const door = grid(D.gateW / s, D.door / s, (D.band[1] + 1.2 - (D.band[0] - 1.5)) / s);
  box(door, 0, 0, 0, door.w - 1, door.h - 1, door.d - 1, (ix, iy, iz) => (iy % 4 === 0 ? K.steel[2] : ((iz + iy) >> 1) & 1 ? K.stripe[0] : K.steel[1]));
  const mbD = new MeshBuilder(); emitGrid(mbD, door, s, 0, 0, 0, { cull: false });
  return { plat: mb.build(r), door: mbD.build(r), z0, doorZ: D.band[0] - 1.5 };
}
function waterMesh(r, poolY) {
  const P = C.pool, mb = new MeshBuilder(), y = poolY + P.depth, t = P.tint;
  for (let x = P.a; x < P.b; x++) for (let z = C.backZ; z < C.frontZ; z++) { const k = .9 + hash3(x, 4, z) * .2, v = [t[0] * k, t[1] * k, t[2] * k]; mb.quad(TOP, x, y - 1, z, 1, 1, 1, v, [1, 1, 1], 0, null); }
  const f = [t[0] * .8, t[1] * .8, t[2] * .8]; mb.quad(PZ, P.a, poolY, Math.ceil(C.frontZ - C.backZ) + C.backZ - 1, P.b - P.a, P.depth, 1, f, f, 0, null);   // 앞면 (물 두께)
  const m = mb.build(r);
  if (!r.software) m.water = { ripple: 1, refl: .3 };
  m.noShadow = true;
  return m;
}

// ---------------------------------------------------------------- 그리기 (stage.traps에 들어감 — 판정 없음)
const GLOW = [1.15, .95, .62, -1];   // 빛나는 황금·전구 (빛을 받지 않고 정점색 × 이 세기)
// [cvmood] 깊이에 따라 바뀌는 조명: 카메라 x(엘리베이터 안에서는 판이 내려간 만큼 a→b)로 CAVERN.mood.keys 사이를 섞어 stage.biome에 씀
function moodX(st, g) {
  const x = g.camX;
  for (const L of st.cvLifts) if (x >= L.a && x < L.b) { const D = L.def; return L.a + (L.b - L.a) * Math.min(1, Math.max(0, (D.top - L.y) / (D.top - D.bottom))); }
  return x;
}
function moodAt(x) {
  const ks = C.mood.keys; let i = 0;
  while (i < ks.length - 2 && x >= ks[i + 1].x) i++;
  const a = ks[i], b = ks[i + 1], u = Math.min(1, Math.max(0, (x - a.x) / (b.x - a.x))), t = u * u * (3 - 2 * u);
  const m = (p, q) => p.map((v, j) => v + (q[j] - v) * t), n = (p, q) => p + (q - p) * t;
  return { sky: m(a.sky, b.sky), fog: m(a.fog, b.fog), near: n(a.near, b.near), far: n(a.far, b.far), hfog: m(a.hfog, b.hfog), light: { sky: m(a.light.sky, b.light.sky), ground: m(a.light.ground, b.light.ground), sun: m(a.light.sun, b.light.sun) } };
}
//  flash: 번개 번쩍임(0~1, cavern_weather.js) — 섞인 무드(st.cvMood) 위에 잠깐 더해서 stage.biome에 씀
export function applyMood(st, g, dt, flash = 0) {
  const B = st.biome, T = moodAt(moodX(st, g)), k = st.cvMoodInit ? Math.min(1, dt * C.mood.rate) : 1;
  const M = st.cvMood ??= JSON.parse(JSON.stringify(T));
  const mv = (dst, src) => { for (let j = 0; j < src.length; j++) dst[j] += (src[j] - dst[j]) * k; };
  mv(M.sky, T.sky); mv(M.fog, T.fog); mv(M.hfog, T.hfog); mv(M.light.sky, T.light.sky); mv(M.light.ground, T.light.ground); mv(M.light.sun, T.light.sun);
  M.near += (T.near - M.near) * k; M.far += (T.far - M.far) * k; st.cvMoodInit = true;
  const L = C.rain.lightning, F = L.flash, put = (dst, src, add, a = 1) => { for (let j = 0; j < src.length; j++) dst[j] = src[j] + (add ? add[j] : a) * flash; };
  put(B.sky, M.sky, null, L.skyAdd); put(B.fog, M.fog, null, L.skyAdd * .6); for (let j = 0; j < 2; j++) B.hfog[j] = M.hfog[j];
  put(B.light.sky, M.light.sky, F.sky); put(B.light.sun, M.light.sun, F.sun); put(B.light.ground, M.light.ground, null, 0);
  B.fogNear = M.near; B.fogFar = M.far + 20 * flash;
}

export class CavernScene {
  constructor(game, stage, sc) {
    this.x = undefined; this.z = undefined; this.stage = stage; this.sc = sc;
    this.lifts = stage.cvLifts.map(L => ({ L, m: liftMeshes(game.r, L) }));
    this.pool = stage.cvPool; this.water = waterMesh(game.r, this.pool.y);
    this.inst = new Float32Array(900 * 7); this.wave = new Float32Array(600 * 7); this.mist = new Float32Array(60 * 7);
    this.fall = Array.from({ length: C.waterfall.n }, (_, i) => ({ u: Math.random(), ph: Math.random(), k: .8 + Math.random() * .45, z: Math.random() }));
    this.weather = new CavernWeather();   // [cvrain]
    this.vista = stage.cvVista; this.corpse = corpseMesh(game.r); this.plank = plankMesh(game.r); this.flat = new Float32Array(500 * 7);   // [cvart] 먼 풍경 · 떠다니는 시체 · 빛 계산 없는 입자(불꽃·먼지·금 반짝임)
  }
  update(dt, g) { for (const { L } of this.lifts) L.landFx(g); this.weather.update(dt, g); applyMood(this.stage, g, dt, this.weather.flash); }
  draw(r, g) {
    const cam = g.camX, st = this.stage, vis = c => { const hw = (15.5 - c.zMin) * .58 + 1.5; return c.x1 > cam - hw && c.x0 < cam + hw; };
    for (const c of st.cvFloor) if (vis(c)) r.drawMesh(c.mesh, IDENT, null, 8, 1, null, true);
    if (!r.software) g.drawPuddles(r);   // [cvpuddle] 넓은 빗물 웅덩이 (반투명 — 바닥 다음에)
    for (const c of this.sc.glow) if (c.x1 > cam - 22 && c.x0 < cam + 22) r.drawMesh(c.mesh, IDENT, GLOW, 0, 1, null, false);
    const cy = g.camY ?? 0;   // [cvart] 승강로 장식(잘린 마천루 층·철골 틀): 카메라 높이 근처 띠만
    for (const b of this.sc.shaftBands) if (b.y1 > cy + C.dress.office.see[0] && b.y0 < cy + C.dress.office.see[1]) for (const c of b.chunks) if (vis(c)) r.drawMesh(c.mesh, IDENT, null, 0, 1, null, true);
    drawCavernVista(r, g, this.vista);   // [cvart] 길 뒤 먼 풍경 (바닥·배경 다음 — 가려진 곳은 깊이 검사로 빨리 버림, 안개막 반투명이 그 위에)
    this.drawDressFx(r, g);
    let n = 0; const ib = this.inst, put = (x, y, z, s, cr, cg, cb) => { if (n >= 898) return; const o = n * 7; ib[o] = x; ib[o + 1] = y; ib[o + 2] = z; ib[o + 3] = s; ib[o + 4] = cr; ib[o + 5] = cg; ib[o + 6] = cb; n++; };
    for (const { L, m } of this.lifts) {
      if (L.b < cam - 24 || L.a > cam + 24) continue;
      mat4.identity(M); mat4.translate(M, L.a, L.y - .5, m.z0); r.drawMesh(m.plat, M, null, 0, 1, null, true);
      if (L.openK < 1) { mat4.identity(M); mat4.translate(M, L.b, L.def.bottom - L.def.door * L.openK, m.doorZ); r.drawMesh(m.door, M); }
      for (const cx of [L.a + .5, L.b - .5]) for (let y = L.y + 1.4; y < L.def.top + 7; y += .3) put(cx, y, L.def.band[0] - .3, .07, .16, .15, .14);   // 매단 강철 줄
    }
    // 폭포: 암벽 위에서 웅덩이로 떨어지는 물줄기 + 물안개
    const Wf = C.waterfall, P = this.pool;
    if (Math.abs(cam - Wf.x) < 26) {
      const y0 = P.y + C.pool.depth, H = Wf.top, t = g.time;
      for (const f of this.fall) {
        const u = (f.ph + t * Wf.speed * f.k / H) % 1, y = y0 + H * (1 - u), x = Wf.x + f.u * Wf.w + Math.sin(t * 3 + f.ph * 9) * .05;
        const b = .62 + f.k * .18; put(x, y, Wf.z + f.z * .7, .28 + u * .14, b, b * 1.02, b * .98);
        put(x + .14, y + .35, Wf.z + f.z * .7 + .05, .2, b * .9, b * .92, b * .88);
      }
      let mn = 0; const mb = this.mist;
      for (let i = 0; i < 40; i++) { const a = i * 2.4 + t * .7, rr = .4 + (i % 5) * .35, o = mn * 7; mb[o] = Wf.x + Wf.w / 2 + Math.cos(a) * rr * 1.2; mb[o + 1] = y0 + .15 + ((i * .37 + t * .6) % 1) * 1.2; mb[o + 2] = Wf.z + 1 + Math.sin(a) * rr * .6; mb[o + 3] = .35; mb[o + 4] = .8; mb[o + 5] = .82; mb[o + 6] = .8; mn++; }
      r.drawInstances(mb, mn, .35);
    }
    // 낭떠러지 끝 경고등: 가장자리를 따라 깜빡이는 주황 등 + 바닥 화살표(▶) 줄 — '여기서 뛰어내려라'
    const Pd = C.pool;
    if (Math.abs(cam - Pd.drop.x) < 24) {
      const t = g.time, on = (Math.sin(t * 7) > 0), ex = Pd.drop.x - .25, ty = g.floorAt(ex - .5, 0);
      for (let z = -4; z <= 5.5; z += 1.9) { const L = on ? Pd.lamp : [.35, .22, .08]; put(ex, ty + .12, z, .16, L[0], L[1], L[2]); put(ex, ty + .04, z, .26, .2, .19, .17); }
      for (let k = 0; k < 3; k++) {   // 바닥 화살표 셋이 차례로 켜짐 (앞으로 흐르는 느낌)
        const lit = Math.floor(t * 4) % 3 === k, c = lit ? Pd.lamp : [.42, .3, .12], ax = ex - 4.2 + k * 1.3;
        for (let i = 0; i < 4; i++) { put(ax + i * .14, ty + .03, .5 + i * .16, .1, c[0], c[1], c[2]); put(ax + i * .14, ty + .03, .5 - i * .16 + .96, .1, c[0], c[1], c[2]); }
      }
    }
    r.drawInstances(ib, n);
    // 물결: 수면 반짝임(흘러감) · 폭포 아래 거품 · 물가 거품 줄 · 물속에서 움직이는 몸 둘레 물결 고리 · 떠다니는 잔해
    if (cam > Pd.a - 22 && cam < Pd.b + 22) {
      const t = g.time, wy = P.y + Pd.depth + .02, fm = Pd.foam, wb = this.wave; let m = 0;
      const put2 = (x, y, z, sz, cr, cg, cb) => { if (m >= 598) return; const o = m * 7; wb[o] = x; wb[o + 1] = y; wb[o + 2] = z; wb[o + 3] = sz; wb[o + 4] = cr; wb[o + 5] = cg; wb[o + 6] = cb; m++; };
      for (let i = 0; i < Pd.glint; i++) {   // 반짝임: 천천히 앞으로 흘러가며 깜빡
        const u = (i * .618 + t * .03) % 1, x = Pd.a + .5 + u * (Pd.b - Pd.a - 1), z = C.backZ + 1 + ((i * .37 + t * .05) % 1) * (C.frontZ - C.backZ - 1.5);
        const k = .5 + .5 * Math.sin(t * 2.2 + i * 1.7); if (k < .35) continue;
        put2(x, wy, z, .07 + .05 * k, .5 + .3 * k, .62 + .3 * k, .62 + .28 * k);
      }
      for (let i = 0; i < 46; i++) {   // 폭포 아래 거품: 들끓음
        const a = i * 2.39 + t * 1.3, rr = .3 + (i % 7) * .32, bob = Math.abs(Math.sin(t * 5 + i)) * .12;
        put2(Wf.x + Wf.w / 2 + Math.cos(a) * rr * 1.4, wy + bob, Wf.z + 1.2 + Math.sin(a) * rr * .8, .14 + (i % 3) * .05, fm[0], fm[1], fm[2]);
      }
      for (let x = Pd.a + .2; x < Pd.b; x += .7) { const k = .5 + .5 * Math.sin(t * 1.6 + x); put2(x, wy, C.backZ + .3 + k * .15, .1, fm[0] * .85, fm[1] * .85, fm[2] * .85); }   // 뒤 암벽 물가 거품 줄
      for (let z = C.backZ + .5; z < C.frontZ; z += .8) for (const ex of [Pd.a + .15, Pd.b - .15]) put2(ex + Math.sin(t * 1.8 + z) * .08, wy, z, .1, fm[0] * .8, fm[1] * .8, fm[2] * .8);   // 양쪽 물가
      for (const a of g.actors) {   // 몸 둘레 물결 고리 (다리가 물에 잠겨 보이게)
        if (a.remove || a.hidden || !P.inPool(a.x) || a.y > P.y + 1) continue;
        const mv = Math.min(1, Math.abs(a.vx) + Math.abs(a.vz));
        for (let ring = 0; ring < 2; ring++) {
          const ph = ((t * (.8 + mv) + ring * .5) % 1), rr = .35 + ph * (.6 + mv * .5), fade = 1 - ph;
          for (let i = 0; i < 12; i++) { const an = i / 12 * Math.PI * 2; put2(a.x + Math.cos(an) * rr, wy, a.z + Math.sin(an) * rr * .75, .06, fm[0] * (.5 + .5 * fade), fm[1] * (.5 + .5 * fade), fm[2] * (.5 + .5 * fade)); }
        }
      }
      for (let i = 0; i < 7; i++) {   // 떠다니는 판자·드럼 조각
        const x = Pd.a + 3 + ((i * 4.3 + t * .25) % (Pd.b - Pd.a - 6)), z = -2.5 + (i * 1.7) % 7, bob = Math.sin(t * 1.4 + i) * .04;
        for (let k = 0; k < 4; k++) put2(x + k * .18, wy + .03 + bob, z + (i % 2) * k * .05, .16, .3, .24, .18);
      }
      r.drawInstances(wb, m, .85);
    }
    // 웅덩이 수면 (반투명) — 감전되면 파랗게 번쩍
    if (cam > C.pool.a - 22 && cam < C.pool.b + 22) {
      r.drawMesh(this.water, IDENT, null, 0, C.pool.alpha, null, true);
      if (P.elecT > 0 && Math.random() < .6) { const k = .12 + Math.random() * .25; r.drawMesh(this.water, IDENT, [.6, .85, 1, k], 0, .35); }   // 번쩍번쩍 (늘 덮지 않게)
    }    this.weather.draw(r, g);   // [cvrain] 비·번개 (반투명이라 맨 끝)
  }
}

// [cvart] 장식 움직임: 불타는 드럼통 불꽃 · 미끄럼 먼지 줄 · 둥지 금 반짝임 (빛 계산 없는 인스턴스) · 웅덩이에 떠다니는 시체
CavernScene.prototype.drawDressFx = function (r, g) {
  const cam = g.camX, t = g.time, fb = this.flat; let n = 0;
  const put = (x, y, z, sz, cr, cg, cb) => { if (n >= 498) return; const o = n * 7; fb[o] = x; fb[o + 1] = y; fb[o + 2] = z; fb[o + 3] = sz; fb[o + 4] = cr; fb[o + 5] = cg; fb[o + 6] = cb; n++; };
  for (const f of this.sc.fires) {
    if (Math.abs(f.x - cam) > 16 || Math.abs(f.y - (g.camY ?? 0)) > 14) continue;
    for (let i = 0; i < 12; i++) {
      const ph = (t * 1.6 + i * .37 + f.x) % 1, a = i * 2.4 + f.x, rr = .18 * (1 - ph);
      const k = 1 - ph; put(f.x + Math.cos(a) * rr + Math.sin(t * 7 + i) * .03, f.y + ph * .8, f.z + Math.sin(a) * rr, .17 * k + .04, 1.35, .22 + .55 * k * k, .06 + .06 * k);   // 아래는 노랑 → 위는 붉은 주황
    }
  }
  const sl = this.stage.cavern.path.find(s => s.kind === 'slide');
  if (cam > sl.a - 20 && cam < sl.b + 20) for (let i = 0; i < C.dress.dust; i++) {   // 미끄럼: 아래로 흘러내리는 먼지 줄
    const u = (t * .35 + i * .618) % 1, x = sl.a + u * (sl.b - sl.a), z = -3.8 + ((i * 3.7) % 9.5), y = g.floorAt(x, 0) + .15 + (i % 3) * .1;
    for (let k = 0; k < 4; k++) put(x - k * .22, y + k * .04, z + (k & 1) * .06, .09 - k * .015, .52, .47, .4);
  }
  const ns = this.stage.cavern.path.find(s => s.kind === 'nest');
  if (cam > ns.a - 20) for (let i = 0; i < 40; i++) {   // 둥지: 황금 더미 위 반짝임
    const hp = C.dress.nest.gold[i % C.dress.nest.gold.length], k = Math.sin(t * 3 + i * 1.7); if (k < .6) continue;
    const yy = g.floorAt(hp[0], 0); put(hp[0] + ((i * .37) % 1 - .5) * hp[2] * .8, yy + .4 + ((i * .61) % 1) * hp[3] * .55, hp[1] + ((i * .23) % 1 - .3) * 1.5, .06 + .05 * k, 1.5, 1.2, .5);
  }
  if (n) r.drawInstances(fb, n, 1, true);
  // 떠다니는 시체: 웅덩이에서 천천히 오가며 둥둥 (주변 물이 붉게)
  const P = this.pool, Cp = C.dress.corpse;
  if (cam > Cp.x[0] - 22 && cam < Cp.x[1] + 22) {
    const x = (Cp.x[0] + Cp.x[1]) / 2 + Math.sin(t * Cp.v) * (Cp.x[1] - Cp.x[0]) / 2, y = P.y + C.pool.depth - .2 + Math.sin(t * 1.3) * .03;
    mat4.identity(M); mat4.translate(M, x, y, Cp.z); mat4.rotateY(M, Math.sin(t * .2) * .5); r.drawMesh(this.corpse, M);
    let m = 0; const ib = this.wave;
    for (let i = 0; i < 18; i++) { const a = i * 2.4 + t * .3, rr = .5 + (i % 4) * .35, o = m * 7; ib[o] = x + Math.cos(a) * rr * 1.3; ib[o + 1] = P.y + C.pool.depth + .015; ib[o + 2] = Cp.z + Math.sin(a) * rr * .7; ib[o + 3] = .28; ib[o + 4] = .32; ib[o + 5] = .05; ib[o + 6] = .05; m++; }
    r.drawInstances(ib, m, .45);
    for (const [px, pz, pa] of C.dress.planks) { mat4.identity(M); mat4.translate(M, px + Math.sin(t * .4 + px) * .3, P.y + C.pool.depth - .06 + Math.sin(t * 1.1 + pz) * .03, pz); mat4.rotateY(M, pa + Math.sin(t * .3 + px) * .15); r.drawMesh(this.plank, M); }   // [cvart r2] 떠다니는 널빤지
  }
};

// ---------------------------------------------------------------- 스테이지 붙이기 (level.js Stage가 opts.cavern이면 부름)
function floorStub(r) { const m = new MeshBuilder(), k0 = rgb(0); m.quad(TOP, -20, -3, 0, 1, 1, 1, k0, k0, 0, null); return m.build(r); }
export function initCavernStage(stage, game, lay) {
  const t0 = performance.now(), path = lay.path;
  stage.cavern = lay; stage.L = lay.L;
  stage.biome = { ...CAVERN_BIOME, light: JSON.parse(JSON.stringify(CAVERN_BIOME.light)) };
  stage.solid = new Map(); stage.solids = [];
  const lifts = stage.cvLifts = path.filter(s => s.lift).map(s => new Lift(s.lift, s));
  const liftAt = x => { for (const L of lifts) if (x >= L.a && x < L.b) return L; return null; };
  stage.elev = makeCavernElev(path, lifts);
  stage.voidAt = (x, z) => { const L = liftAt(x); return !!L && !L.inBand(z); };   // 판 앞뒤 난간 밖 = 승강로 낭떠러지
  // 난간: 주인공 편과 서 있는 적은 판 위 폭 안으로만 (actor.js가 z를 이 안으로) — 맞아 날아가는 적(경직·넘어짐·죽어 감)은 난간을 넘어 떨어짐
  stage.zRange = (x, a) => {
    const L = a && liftAt(x); if (!L || a.y < L.y - .3) return null;
    return a.team === 'hero' || (a.team === 'enemy' && !a.dead && a.state !== 'hurt' && a.state !== 'down' && a.state !== 'dying') ? L.def.band : null;
  };
  const pool = stage.cvPool = new Pool(stage); pool.y = segOf(path, C.pool.a + .5).y;
  stage.wadeAt = x => (pool.inPool(x) ? C.pool.wade : 1);   // 물속 이동 속도 (actor.js)
  const slide = path.find(s => s.kind === 'slide');
  stage.beltAt = x => (x >= slide.a && x < slide.b ? C.slide.v : 0);   // 미끄럼: 바닥에 붙은 몸·조각을 아래로 (actor.js·gibs.js)
  cavernWreckSolids(stage);   // [cvwreck] (웅덩이보다 먼저 — 웅덩이가 차 밑을 피함)
  stage.puddles = buildCavernPuddles(game.r, stage, path, liftAt, pool);   // [cvpuddle] 넓은 빗물 웅덩이 (가벼운 화면은 game.render가 건너뜀)
  stage.onSpawn = (e, g) => { for (const L of lifts) L.onSpawn(e, g); cavernEnter(e, g, path, pool); };   // 엘리베이터 전투: 새 적은 위에서 뛰어듦 · [cvzones] 구역별 등장 방식 (game.spawnEnemy)
  // 낭떠러지 어둠(gl.js uDeepY)의 기준: 화면 근처 가장 낮은 바닥 — 짧은 낭떠러지 아래 웅덩이·승강로 바닥이 칠흑으로 안 보이게 (끝없는 낭떠러지로 읽히지 않게)
  const lowAt = new Map();
  stage.deepY = (cy, camX) => { const k = Math.round(camX); let v = lowAt.get(k); if (v === undefined) { v = Infinity; for (let x = k - 12; x <= k + 12; x += .5) v = Math.min(v, staticY(path, x)); lowAt.set(k, v); } return Math.min(0, cy, v); };
  stage.terrain = floorStub(game.r); stage.cvFloor = buildTerrain(game.r, path, lay.L);
  stage.cvVista = buildCavernVista(game.r, x => staticY(path, x));   // [cvart] 먼 풍경
  const sc = buildBackdrop(game.r, path, lifts, lay.L);
  stage.envNear = sc.near; stage.envFar = []; stage.envGround = []; stage.cvGlow = sc.glow; stage.cvShaft = sc.shaftBands;
  stage.lamps = sc.lamps;
  for (const l of stage.lamps) Object.assign(l, C.mood.lamps[l.fire ? 'fire' : l.gold ? 'gold' : 'work']);   // [cvmood] 불빛 종류별 색·세기
  { const B = stage.biome; B.sky = [...B.sky]; B.fog = [...B.fog]; B.hfog = [...B.hfog]; stage.cvMoodInit = false; }   // 공유 바이옴 배열은 건드리지 않음
  stage.floorDecor = { chunks: [], puddles: [], slabChunks: [], heads: [], stainH: 6, stainY0: -.5 }; stage.floorDecorOff = true;   // 핏자국 맵: 높이 6 m 창 (층을 옮기면 따라감)
  stage.hazardN = 0;
  const cargo = lifts.find(L => L.def.combat);
  stage.zones = cavernZones(cargo);   // [cvzones] 전투 구역 10개 (CAVERN_ZONES — 화물 엘리베이터가 구역 4)
  stage.traps.push(new CavernScene(game, stage, sc), ...lifts, new DrumChute(), pool, new SlideFx(slide));
  // 소품: 폭발 드럼통·상자 (그 자리 바닥 높이), 무기
  for (const [x, z] of [[30, -2.4], [68, 3.2], [114, -2.2], [146, 3.4], [205, -1.8], [233, 2.6], [272, -2.2]]) stage.props.push(new Prop('barrel', x, z, staticY(path, x)));
  for (const [x, z] of [[20, 3], [80, -2], [118, 3.6], [152, -2.6], [210, 3.5], [270, 3]]) stage.props.push(new Prop('crate', x, z, staticY(path, x)));
  if (!game.run?.lab) stage.items.push(new Item('weapon', C.start, 6.5, -1));
  const got = [C.start];
  for (const x of [60, 112, 150, 200, 230]) { const w = rollWeapon(got); got.push(w); stage.items.push(new Item('weapon', w, x, 1.5, { y: staticY(path, x) })); }
  stage.buildMs = { terrain: Math.round(performance.now() - t0), obstacles: 0, env: sc.faces, vista: stage.cvVista.quads };
}
// [cvzones] 전투 구역: CAVERN_ZONES → stage.zones ('@beast'는 고철 짐승 자리 — 아직 없어 대신할 적, lift는 화물 엘리베이터 웨이브)
function cavernZones(cargo) {
  const zs = CAVERN_ZONES.map((d, idx) => {
    if (d.lift) { const z = { trigger: cargo.a + 3, cx: cargo.def.cx, boss: false, after: null, idx, name: d.name, cvId: d.id, waves: cargo.def.waves.map(w => [...w]) }; cargo.zone = z; return z; }
    return { trigger: d.trigger, cx: d.cx, boss: !!d.boss, after: null, idx, name: d.name, cvId: d.id, enter: d.enter ?? null, waves: d.waves.map(w => w.map(t => (t === '@beast' ? CAVERN_ZONES_BEAST : t))) };
  });
  return zs.sort((a, b) => a.trigger - b.trigger).map((z, i) => ((z.idx = i), z));
}
// [cvzones] 등장 방식 (구역 웨이브의 enter): 'left'/'right' 그쪽 화면 끝 · 'drop' 화면 안 위에서 뛰어내림 · 'water' 웅덩이 물속에서 일어남
function cavernEnter(e, g, path, pool) {
  const L = g.lock, how = L?.zone?.enter?.[L.wave]; if (!how || e._cvDrop) return;
  const P = g.player, cx = L.cx, vh = g.viewHalf;
  const put = (x, z) => { e.x = x; e.z = z; const fy = g.floorAt(x, z); e.y = e.groundY = fy; };
  if (how === 'left' || how === 'right') { const sd = how === 'left' ? -1 : 1; put(cx + sd * (vh + 1.2), e.z); return; }
  let x = 0;
  for (let k = 0; k < 8; k++) { x = cx + (Math.random() * 2 - 1) * (vh - 1.5); if (how === 'water') x = Math.max(pool.P.a + 1, Math.min(pool.P.b - 1, x)); if (Math.abs(x - P.x) > 2.4) break; }
  const z = LANE.zMin + .4 + Math.random() * (LANE.zMax - LANE.zMin - .8);
  if (how === 'drop') { put(x, z); e.y += C.zoneDrop.h; e.vx = e.vz = e.vy = 0; e.grounded = false; e.entered = true; e._cvDrop = true; e._cvZoneDrop = true; return; }
  if (how === 'water' && pool.inPool(x)) {   // 물속에 엎드려 있다가 일어남 (물보라)
    put(x, z); e.entered = true; e.setState('down'); e.downT = -C.zoneDrop.waterLie * Math.random(); pool.splash(g, x, z, .9);
  }
}
export function disposeCavernStage(r, stage) {
  if (!stage.cavern) return;
  for (const c of stage.cvFloor ?? []) r.deleteMesh(c.mesh);
  for (const c of stage.cvGlow ?? []) r.deleteMesh(c.mesh);
  for (const b of stage.cvShaft ?? []) for (const c of b.chunks) r.deleteMesh(c.mesh);
  for (const t of stage.traps) if (t instanceof CavernScene) { r.deleteMesh(t.water); r.deleteMesh(t.corpse); r.deleteMesh(t.plank); for (const { m } of t.lifts) { r.deleteMesh(m.plat); r.deleteMesh(m.door); } }
  disposeCavernVista(r, stage.cvVista);
}
// 무기방 '다음 장치로' 자리 (End 키를 시험장 안에서 누르면 순환): [x, 이름]
export const CAVERN_SPOTS = [[36, '① 고속도로 경사로'], [88, '② 화물 엘리베이터'], [112, '③ 에스컬레이터 (드럼통)'], [154, '④ 낭떠러지 → 웅덩이'], [208, '⑤ 지붕 오르막'], [236, '⑥ 무너지는 지붕 미끄럼'], [253, '⑦ 둥지 리프트']];
