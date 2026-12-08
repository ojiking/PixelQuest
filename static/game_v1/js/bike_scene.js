// [bikescene] 보너스 스테이지 '대공동으로' 장면 다시 그리기 (판정 없음 — 그림만)
//  사용자 2026-12-06 "미니게임에서 오토바이가 뛰어내리기 직전의 비쥬얼이 너무 단순해서 하늘위에 구름묘사가 필요해" · "복셀아트로 구름을 표현해서 넣어줘"
//   · "만약 컨셉이 필요하다면 힉스필드를 이용해" · "전반적으로 이번 미니게임의 비쥬얼이 인상적이지 않아"
//  컨셉: docs/art/bikeclimb/climb_mid_r1.webp · climb_top_r1.webp · launch_r1.webp (게임 스크린샷 위에 다시 그린 것, generate.sh)
//  ① 복셀 비구름 천장: 칸마다 두께가 다른 층계 모양 큐브 덩어리 (아래는 어둡고 위는 밝음), 길 위로 낮게 드리움 — 꼭대기일수록 낮고 두껍게
//  ② 발밑 폐허 도시: 불타는 건물(일렁이는 불꽃 + 검은 연기 기둥), 기울어진 마천루, 끊어진 현수교
//  ③ 길 꾸미기: 가드레일에 처박힌 차(택시 포함)·휜 가로등(불빛), 꼭대기 너머 금빛(대공동)
//  수치 config.js BIKE_CLIMB.scene
import { mat4, clamp } from './math.js';
import { BIKE_CLIMB as B } from './config.js';
import { MeshBuilder, FACES, hash3 } from './voxel.js';
import { rgb, shadeC, mixC, vnoise } from './env.js';
import { getModel } from './models.js';

const TOP = FACES[2], BOT = FACES[3], PX = FACES[0], NX = FACES[1], PZ = FACES[4], NZ = FACES[5];
const M = mat4.create(), IDENT = mat4.create();
const S = () => B.scene;
const rnd = (i, s) => hash3(i, s, 977);

// ---------------------------------------------------------------- ① 복셀 비구름
// 칸(cell m) 격자의 기둥마다 두께 t = 겹친 값 노이즈 − 문턱. 아래면은 거의 평평(조금 들쭉날쭉), 위는 두께만큼 층계 → 아래 어두움·위 밝음
function cloudCol(k, c0, c1) { return rgb(mixC(c0, c1, clamp(k, 0, 1))); }
export function buildClouds(r, C) {
  const K = S().clouds, V = K.cell, map = new Map();
  const at = x => { const k = Math.floor(x / K.chunk); let c = map.get(k); if (!c) map.set(k, c = { x0: k * K.chunk, mb: new MeshBuilder() }); return c.mb; };
  const x0 = K.x[0], x1 = C.holeX + K.x[1];
  // 그 자리 구름 아래면 높이: 길 높이를 따라 오르되 꼭대기로 갈수록 길에 가까워짐
  const baseY = x => { const u = clamp((x - (C.top0 - K.lowFrom)) / K.lowFrom, 0, 1); return C.at(Math.min(x, C.holeX)) + K.above[0] + (K.above[1] - K.above[0]) * u; };
  const cover = x => { const u = clamp((x - K.coverX[0]) / (K.coverX[1] - K.coverX[0]), 0, 1); return K.cover[0] + (K.cover[1] - K.cover[0]) * u; };
  const thick = (ix, iz) => {
    const x = ix * V, z = iz * V;
    const n = vnoise(x * .018, z * .022, 31) * .55 + vnoise(x * .05, z * .06, 32) * .3 + vnoise(x * .13, z * .14, 33) * .15;
    const t = n - (1 - cover(x));
    if (t <= 0) return 0;
    const lane = Math.abs(z - .75) < K.laneGap ? K.laneThin : 1;   // 길 바로 위는 조금 얇게 (오토바이 앞이 막히지 않게)
    return Math.max(1, Math.round(t * K.depth * lane / V));
  };
  const xs = Math.floor(x0 / V), xe = Math.ceil(x1 / V), zs = Math.floor(K.z[0] / V), ze = Math.ceil(K.z[1] / V);
  const T = new Map(); const key = (a, b) => a * 4096 + b;
  for (let ix = xs - 1; ix <= xe + 1; ix++) for (let iz = zs - 1; iz <= ze + 1; iz++) T.set(key(ix, iz), (ix < xs || ix > xe || iz < zs || iz > ze) ? 0 : thick(ix, iz));
  const tAt = (a, b) => T.get(key(a, b)) ?? 0;
  for (let ix = xs; ix <= xe; ix++) for (let iz = zs; iz <= ze; iz++) {
    const n = tAt(ix, iz); if (!n) continue;
    const x = ix * V, z = iz * V, far = Math.min(1, Math.abs(z) / 80);
    const y0 = baseY(x) + Math.round(vnoise(x * .09, z * .09, 34) * K.bottomSteps) * V * .5 + far * K.farLift;   // 먼 구름은 조금 높게
    const mb = at(x), dark = K.col.under, mid = K.col.mid, lite = K.col.top;
    mb.quad(BOT, x, y0, z, V, 0, V, cloudCol(.0, dark, dark), undefined, 0, null, 0);
    mb.quad(TOP, x, y0 + n * V - 1, z, V, 1, V, cloudCol(.6 + n * .08, mid, lite), undefined, 0, null, 0);
    for (const [dx, dz, face, fx, fz] of [[1, 0, PX, V, 0], [-1, 0, NX, 0, 0], [0, 1, PZ, 0, V], [0, -1, NZ, 0, 0]]) {
      const m = tAt(ix + dx, iz + dz);
      for (let k = m; k < n; k++) {   // 옆 기둥보다 높은 칸만 옆면
        const kk = k / Math.max(1, n - 1);
        mb.quad(face, x + fx, y0 + k * V, z + fz, face === PX || face === NX ? 0 : V, V, face === PZ || face === NZ ? 0 : V, cloudCol(kk * .8, dark, mid), cloudCol(kk * .8 + .15, dark, mid), 0, null, 15);
      }
    }
  }
  const mist = [];
  buildPuffs(at, C, mist);
  // 천장 구름 아래에도 옅은 안개 (아래면의 딱딱한 경계를 흐림)
  for (let x = x0; x < x1; x += 7) for (let z = K.z[0]; z < K.z[1]; z += 9) {
    const h = hash3(Math.floor(x), 5, Math.floor(z)); if (h > S().mist.ceil) continue;
    mist.push({ x: x + h * 6, y: baseY(x) - 1 - h * 3, z: z + h * 5, s: 4 + h * 5 });
  }
  const out = [...map.values()].map(c => ({ x0: c.x0, x1: c.x0 + K.chunk, mesh: c.mb.build(r) }));
  out.mist = mist.sort((a, b) => a.x - b.x);
  return out;
}
// 떠 있는 구름 덩어리: 타원체 여러 개를 합쳐 칸(cell)으로 채우고 드러난 면만 — 위는 밝고 아래는 어두움, 층계진 가장자리
function buildPuffs(at, C, mist) {
  const P = S().puffs, V = P.cell;
  let i = 0;
  for (let x = P.x[0]; x < C.holeX + P.x[1]; x += P.every[0] + rnd(i, 21) * (P.every[1] - P.every[0]), i++) for (const side of [-1, 1, 0]) {
    if (side === 0 && rnd(i, 22) > P.overhead) continue;
    const j = i * 3 + side + 1;
    const cz = side === 0 ? (rnd(j, 23) - .5) * 20 : side * (P.z[0] + rnd(j, 24) * (P.z[1] - P.z[0]));
    const cy = C.at(Math.min(x, C.holeX)) + P.y[0] + rnd(j, 25) * (P.y[1] - P.y[0]) + (side === 0 ? P.overUp : 0);
    const sz = P.size[0] + rnd(j, 26) * (P.size[1] - P.size[0]);
    const blobs = [];
    const nb = 4 + Math.floor(rnd(j, 27) * 5);
    for (let k = 0; k < nb; k++) {
      const a = rnd(j, 30 + k) * Math.PI * 2, d = rnd(j, 40 + k) * sz * .55;
      const rx = sz * (.35 + rnd(j, 50 + k) * .3), ry = rx * (.45 + rnd(j, 60 + k) * .3);
      blobs.push([Math.cos(a) * d * 1.4, ry * .5 + rnd(j, 70 + k) * sz * .25, Math.sin(a) * d, rx * 1.3, ry, rx]);
    }
    const inside = (px, py, pz) => py >= 0 && blobs.some(([bx, by, bz, rx, ry, rz]) => ((px - bx) / rx) ** 2 + ((py - by) / ry) ** 2 + ((pz - bz) / rz) ** 2 < 1);
    const R = Math.ceil(sz * 1.3 / V), H = Math.ceil(sz * .9 / V);
    for (const [bx, by, bz, rx, ry] of blobs) for (let m = 0; m < S().mist.perBlob; m++) {   // [알파 안개] 덩어리 둘레·아래에 옅은 큐브 안개
      const a = rnd(j * 13 + m, 80) * Math.PI * 2, d = rx * (.7 + rnd(j * 13 + m, 81) * .6);
      mist.push({ x: x + bx + Math.cos(a) * d, y: cy + by - ry * (.2 + rnd(j * 13 + m, 82) * .8), z: cz + bz + Math.sin(a) * d * .8, s: rx * (.35 + rnd(j * 13 + m, 83) * .35) });
    }
    const mb = at(x), cu = S().clouds.col;
    for (let ix = -R; ix <= R; ix++) for (let iy = 0; iy <= H; iy++) for (let iz = -R; iz <= R; iz++) {
      const px = ix * V, py = iy * V, pz = iz * V;
      if (!inside(px, py, pz)) continue;
      const k = iy / H, wx = x + px, wy = cy + py, wz = cz + pz, nz = (hash3(ix, iy, iz + j) - .5) * .12;
      const cTop = cloudCol(.55 + k * .6 + nz, cu.mid, cu.top), cSide = cloudCol(k * 1.1 + nz, cu.under, cu.top), cBot = cloudCol(.1 + nz, cu.under, cu.mid);
      if (!inside(px, py + V, pz)) mb.quad(TOP, wx, wy + V - 1, wz, V, 1, V, cTop, undefined, 0, null, 0);
      if (!inside(px, py - V, pz)) mb.quad(BOT, wx, wy, wz, V, 0, V, cBot, undefined, 0, null, 0);
      if (!inside(px + V, py, pz)) mb.quad(PX, wx + V, wy, wz, 0, V, V, cSide, undefined, 0, null, 0);
      if (!inside(px - V, py, pz)) mb.quad(NX, wx, wy, wz, 0, V, V, cSide, undefined, 0, null, 0);
      if (!inside(px, py, pz + V)) mb.quad(PZ, wx, wy, wz + V, V, V, 0, cSide, undefined, 0, null, 0);
      if (!inside(px, py, pz - V)) mb.quad(NZ, wx, wy, wz, V, V, 0, cSide, undefined, 0, null, 0);
    }
  }
}

// ---------------------------------------------------------------- ② 먼 풍경: 기울어진 마천루·끊어진 현수교 (buildChunks의 at(x) MeshBuilder에 더함)
// 방금 넣은 꼭짓점들을 밑동(y=0) 기준으로 x 방향으로 기울임
function lean(mb, n0, x0, k) { for (let i = n0 * 3; i < mb.pos.length; i += 3) mb.pos[i] += mb.pos[i + 1] * k; }
function box(mb, x, y, z, w, h, d, c, ct = c) {
  mb.quad(NX, x, y, z, 0, h, d, c); mb.quad(PX, x + w, y, z, 0, h, d, c);
  mb.quad(NZ, x, y, z, w, h, 0, c); mb.quad(PZ, x, y, z + d, w, h, 0, c);
  mb.quad(TOP, x, y + h - 1, z, w, 1, d, ct);
}
export function addLandmarks(at, C) {
  const L = S().landmarks;
  for (const t of L.leaning) {   // 기울어진 마천루 (꼭대기 첨탑)
    const mb = at(t.x), n0 = mb.n, base = t.col, c = rgb(base), cs = rgb(shadeC(base, .78)), win = rgb(0x221e1a), lit = rgb(0x9a6a30);
    let y = 0, w = t.w, d = t.w;
    for (const [hk, wk] of [[.55, 1], [.25, .78], [.12, .55]]) {   // 세 단 (위로 갈수록 좁게)
      const h = t.h * hk, ox = (t.w - w) / 2;
      box(mb, t.x + ox, y, t.z + ox, w, h, d, cs, c);
      for (let yy = y + 1.5; yy < y + h - 1; yy += 2.4) for (let k = .8; k < w - .8; k += 1.8) {
        const lc = hash3(Math.floor(yy), Math.floor(k * 3), t.x) < .05 ? lit : win;
        mb.quad(NX, t.x + ox - .01, yy, t.z + ox + k, 0, 1.2, .9, lc); mb.quad(t.z < 0 ? PZ : NZ, t.x + ox + k, yy, t.z < 0 ? t.z + ox + d + .01 : t.z + ox - .01, .9, 1.2, 0, lc);
      }
      y += h; w *= .78; d = w;
    }
    box(mb, t.x + t.w / 2 - .4, y, t.z + t.w / 2 - .4, .8, t.h * .12, .8, cs);   // 첨탑
    lean(mb, n0, t.x, t.lean);
  }
  for (const b of L.bridges) {   // 끊어진 현수교: 탑 둘 + 상판(가운데 끊김) + 늘어진 케이블(층계 큐브)
    const mb = at(b.x), c = rgb(b.col), cs = rgb(shadeC(b.col, .72)), cab = rgb(shadeC(b.col, .6));
    const towers = [b.x + b.len * .22, b.x + b.len * .78];
    for (const tx of towers) {   // 아치 탑
      box(mb, tx - 1.6, 0, b.z - 3, 1.2, b.h, 1.2, cs, c); box(mb, tx - 1.6, 0, b.z + 1.8, 1.2, b.h, 1.2, cs, c);
      box(mb, tx - 1.6, b.h - 2, b.z - 3, 1.2, 2, 6, cs, c); box(mb, tx - 1.6, b.deck + 1, b.z - 3, 1.2, 1, 6, cs, c);
    }
    const gap0 = b.x + b.len * b.gap[0], gap1 = b.x + b.len * b.gap[1];
    for (let x = b.x; x < b.x + b.len; x += 2) {
      if (x > gap0 && x < gap1) continue;
      const sag = x < gap0 ? Math.max(0, (x - (gap0 - 8)) / 8) * 1.6 : Math.max(0, ((gap1 + 8) - x) / 8) * 1.6;   // 끊긴 끝은 처짐
      box(mb, x, b.deck - sag, b.z - 3, 2, .8, 6, cs, c);
    }
    for (const side of [-2.9, 2.4]) for (let x = b.x; x < b.x + b.len; x += 1.5) {   // 케이블: 탑 꼭대기를 잇는 늘어진 곡선
      if (x > gap0 - 2 && x < gap1 + 2 && hash3(Math.floor(x), 3, b.x) < .7) continue;
      const u = (x - towers[0]) / (towers[1] - towers[0]);
      const y = u >= 0 && u <= 1 ? b.h - 1 - Math.sin(u * Math.PI) * (b.h - b.deck - 3) : b.h - 1 - Math.min(1, Math.abs(u < 0 ? u : u - 1) * 3.4) * (b.h - b.deck - 1);
      mb.quad(TOP, x, y - .5, b.z + side, 1.5, .5, .5, cab); mb.quad(NX, x, y - .5, b.z + side, 0, .5, .5, cab);
    }
  }
}

// ---------------------------------------------------------------- ③ 불타는 건물 자리 고르기 (buildChunks가 탑마다 부름) → 불꽃·연기는 매 프레임
export function fireSpot(list, x, z, y, w, d) {
  const F = S().fires;
  if (list.length >= F.max || Math.random() > F.chance) return;
  list.push({ x: x + w * (.3 + Math.random() * .4), y, z: z + d * (.3 + Math.random() * .4), s: .7 + Math.random() * .8, ph: Math.random() * 9 });
}

// ---------------------------------------------------------------- ④ 길 꾸미기: 처박힌 차·휜 가로등 (자리만 정하고 그리기는 매 프레임 — 가까운 것만)
export function planRoadside(C) {
  const R = S().road, Z = B.deck.z, cars = [], lamps = [];
  for (let x = R.carFrom, i = 0; x < C.top0 + 12; x += R.carEvery[0] + rnd(i, 1) * (R.carEvery[1] - R.carEvery[0]), i++) {
    const side = rnd(i, 2) < .5 ? -1 : 1, z = side < 0 ? Z[0] - .55 : Z[1] + .55;
    cars.push({ x, z, yaw: (side < 0 ? 18 : -18) + (rnd(i, 3) - .5) * 40, roll: rnd(i, 4) < R.flip ? 180 : (rnd(i, 5) - .5) * 14, ci: Math.floor(rnd(i, 6) * 7), side });
  }
  for (let x = R.lampFrom, i = 0; x < C.top0 + 6; x += R.lampEvery, i++) for (const side of [-1, 1]) {
    if (rnd(i, side + 7) < .25) continue;
    lamps.push({ x: x + (side > 0 ? R.lampEvery / 2 : 0), side, z: side < 0 ? Z[0] - B.deck.rail / 2 : Z[1] + B.deck.rail / 2, bend: rnd(i, side + 9) < .4 ? .25 + rnd(i, side + 11) * .35 : 0, on: rnd(i, side + 13) > .3 });
  }
  return { cars, lamps };
}

// 가로등 메시 (기둥·팔·등갓, 원점 = 밑동, 팔은 +z쪽)
let lampMeshCache = null;
function lampMesh(r) {
  if (lampMeshCache) return lampMeshCache;
  const mb = new MeshBuilder(), c = rgb(0x6a5a4a), cd = rgb(0x4e4238), h = 4.6;
  box(mb, -.12, 0, -.12, .24, h, .24, cd, c);
  box(mb, -.08, h - .2, -.08, .16, .16, 1.7, cd, c);
  box(mb, -.2, h - .38, 1.4, .4, .24, .55, cd, c);
  return (lampMeshCache = mb.build(r));
}

// ---------------------------------------------------------------- 매 프레임
export class BikeScene {
  constructor(g, C, stage) {
    this.g = g; this.C = C; this.t = 0;
    this.clouds = stage.bikeClouds; this.fires = stage.bikeFires; this.road = stage.bikeRoad;
    this.buf = new Float32Array(6000 * 7);
  }
  update(dt) { this.t += dt; }
  draw(r, c, flash) {
    const K = S(), x0 = c.x - 30, x1 = c.x + K.clouds.view;
    r.noShadowDraw = true;   // 구름이 길에 그림자를 드리우지 않게
    const k = 1 + flash * 1.4, ft = [k, k, k * 1.08, -1];   // 빛 계산 없이 정점색 그대로(폭풍 빛에 새까매지지 않게) · 번개 때 구름 속이 번쩍
    for (const ch of this.clouds) if (ch.x1 > x0 && ch.x0 < x1) r.drawMesh(ch.mesh, IDENT, ft, 0, K.clouds.alpha);
    r.noShadowDraw = false;
    // 길가 차·가로등 (가까운 것만)
    for (const w of this.road.cars) {
      if (w.x < c.x - 12 || w.x > c.x + 90) continue;
      mat4.identity(M); mat4.translate(M, w.x, this.C.at(w.x) + (w.roll > 90 ? 1.4 : 0), w.z); mat4.rotateY(M, w.yaw * Math.PI / 180); mat4.rotateX(M, w.roll * Math.PI / 180);
      mat4.translate(M, -1.98, 0, -.9);
      r.drawMesh(getModel(r, 'car' + w.ci).mesh, M, [.36, .34, .32, .3]);   // 비에 젖어 칙칙하게
    }
    const lm = lampMesh(r);
    for (const l of this.road.lamps) {
      if (l.x < c.x - 10 || l.x > c.x + 100) continue;
      mat4.identity(M); mat4.translate(M, l.x, this.C.at(l.x) + B.deck.railH, l.z); if (l.side > 0) mat4.rotateY(M, Math.PI);   // 팔(+z)이 길 쪽
      if (l.bend) mat4.rotateX(M, -l.bend);   // 휜 것은 길 밖으로 기움
      r.drawMesh(lm, M, [.42, .3, .22, .25]);
    }
    // 불꽃·연기·가로등 불빛·꼭대기 금빛 (빛 계산 없는 큐브)
    const b = this.buf; let n = 0, na = 0;
    const put = (x, y, z, s, c0, c1, c2) => { if (n >= 6000) return; const o = n * 7; b[o] = x; b[o + 1] = y; b[o + 2] = z; b[o + 3] = s; b[o + 4] = c0; b[o + 5] = c1; b[o + 6] = c2; n++; };
    const F = K.fires, t = this.t;
    for (const f of this.fires) {
      if (f.x < c.x - 20 || f.x > c.x + 150) continue;
      for (let i = 0; i < F.flames; i++) {   // 일렁이는 불꽃
        const u = ((t * F.rise + i / F.flames + f.ph) % 1), a = i * 2.4 + f.ph;
        put(f.x + Math.cos(a) * f.s * (1 - u), f.y + u * F.h * f.s, f.z + Math.sin(a) * f.s * (1 - u), F.size * f.s * (1 - u * .7), 1.7 - u * .5, .62 - u * .4, .14);
      }
    }
    const lampOn = K.road.lampCol;
    for (const l of this.road.lamps) {
      if (!l.on || l.x < c.x - 10 || l.x > c.x + 100) continue;
      const flick = .85 + .15 * Math.sin(t * 13 + l.x);
      const s = l.side < 0 ? 1 : -1, hh = 4.3, arm = 1.65;   // 팔 끝 등갓 아래 (휜 것은 길 밖으로 기운 만큼)
      const y = this.C.at(l.x) + B.deck.railH + hh * Math.cos(l.bend) - arm * Math.sin(l.bend), z = l.z + s * (arm * Math.cos(l.bend) - hh * Math.sin(l.bend));
      put(l.x, y, z, .22, lampOn[0] * flick, lampOn[1] * flick, lampOn[2] * flick);
    }
    na = n;
    r.drawInstances(b, n, 1, true);
    // 연기 기둥 (반투명, 바람에 기울어 올라감) + 꼭대기 금빛 안개
    n = 0;
    for (const f of this.fires) {
      if (f.x < c.x - 20 || f.x > c.x + 150) continue;
      for (let i = 0; i < F.smoke; i++) {
        const u = ((t * F.smokeRise + i / F.smoke + f.ph * .3) % 1), w = F.wind * u * F.smokeH;
        const s = (.8 + u * 2.6) * f.s, k = .16 + (1 - u) * .1;
        put(f.x + w + Math.sin(i * 1.7 + f.ph) * u * 1.5, f.y + 1 + u * F.smokeH * f.s, f.z + Math.cos(i * 2.3) * u, s, k, k * .95, k * .92);
      }
    }
    r.drawInstances(b, n, K.fires.smokeAlpha, true);
    // 구름 알파 안개 (옅은 큐브를 겹쳐 구름 가장자리·아래를 흐림)
    n = 0; const MI = K.mist, mc = MI.col, fk = 1 + flash * 1.2;
    for (const m of this.clouds.mist) { if (m.x < x0) continue; if (m.x > x1) break; put(m.x, m.y, m.z, m.s, mc[0] * fk, mc[1] * fk, mc[2] * fk); }
    r.drawInstances(b, n, MI.alpha, true);
    return na;
  }
}
