// 복셀 그리드와 메시 생성기
export const FACES = [
  { n: [1, 0, 0],  c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 1, 0],  c: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]] },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, 1],  c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], c: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] },
];

export function hash3(x, y, z) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export const hexToRgb = c => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];

export class VoxGrid {
  constructor(w, h, d) {
    this.w = w; this.h = h; this.d = d;
    this.data = new Int32Array(w * h * d).fill(-1);
  }
  inside(x, y, z) { return x >= 0 && y >= 0 && z >= 0 && x < this.w && y < this.h && z < this.d; }
  get(x, y, z) { return this.inside(x, y, z) ? this.data[x + this.w * (y + this.h * z)] : -1; }
  set(x, y, z, c) { if (this.inside(x, y, z)) this.data[x + this.w * (y + this.h * z)] = c; }
  fill(x0, y0, z0, x1, y1, z1, c) {
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, z, c);
  }
}

export class MeshBuilder {
  constructor() {
    this.pos = []; this.nrm = []; this.col = []; this.col2 = []; this.strip = []; this.idx = []; this.n = 0;
    this.edge = []; this.hasEdge = false;   // [voxshade] 꼭짓점마다 [면 안 u, v, 드러난 모서리 비트, 0] (바이트) — 복셀 모서리 깎임(베벨) 빛
  }
  // shade: 꼭짓점별 밝기(앰비언트 오클루전, 4개) — 없으면 1
  // edge: [voxshade] 드러난(볼록한) 모서리 비트 1 u=0 · 2 u=1 · 4 v=0 · 8 v=1 (u·v = 면의 두 축, edgeAxes) — 0이면 깎임 없음
  quad(face, x, y, z, sx, sy, sz, rgb, rgb2 = rgb, strip = 0, shade = null, edge = 0) {
    const ax = EDGE_AXES[face.n[0] ? 0 : face.n[1] ? 1 : 2], E = this.edge, eb = this.n * 4;   // 꼭짓점 번호 자리에 씀 (다른 파일이 pos에 직접 넣은 꼭짓점은 0으로 남음)
    for (let i = 0; i < 4; i++) {
      const c = face.c[i], k = shade ? shade[i] : 1;
      this.pos.push(x + c[0] * sx, y + c[1] * sy, z + c[2] * sz);
      this.nrm.push(face.n[0], face.n[1], face.n[2]);
      this.col.push(rgb[0] * k, rgb[1] * k, rgb[2] * k);
      this.col2.push(rgb2[0] * k, rgb2[1] * k, rgb2[2] * k);
      this.strip.push(strip);
      E[eb + i * 4] = c[ax[0]]; E[eb + i * 4 + 1] = c[ax[1]]; E[eb + i * 4 + 2] = edge; E[eb + i * 4 + 3] = 0;
    }
    if (edge) this.hasEdge = true;
    const n = this.n;
    // [voxshade] 틈새 그늘이 대각선 방향으로 번지지 않게: 두 대각선 중 꼭짓점 밝기 합이 큰 쪽으로 삼각형을 나눔 (어두운 꼭짓점 하나가 띠처럼 늘어나는 것 방지)
    if (shade && shade[0] + shade[2] < shade[1] + shade[3]) this.idx.push(n + 1, n + 2, n + 3, n + 1, n + 3, n);
    else this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    this.n += 4;
  }
  build(renderer) {
    return renderer.createMesh({
      positions: new Float32Array(this.pos),
      normals: new Float32Array(this.nrm),
      colors: new Float32Array(this.col),
      colors2: new Float32Array(this.col2),
      strip: new Float32Array(this.strip),
      indices: new Uint32Array(this.idx),
      edge: this.hasEdge ? (this.edge.length = this.n * 4, Uint8Array.from(this.edge, v => v | 0)) : null,   // [voxshade]
    });
  }
}

// [voxshade] 면 법선 축(x·y·z)마다 면 안의 두 축 u·v (faceAO와 같은 규칙: u = (축+1)%3, v = (축+2)%3) — 셰이더(gl.js VS)도 같은 규칙
export const EDGE_AXES = [[1, 2], [2, 0], [0, 1]];
// [voxshade] 복셀 (x, y, z)의 면 f에서 드러난(볼록한) 모서리 비트: 면 안 이웃 칸이 비어 있으면 그 모서리는 바깥으로 꺾임 → 깎인 모서리 빛
//  (이웃이 차 있으면 같은 평면으로 이어지거나 안쪽 모서리 — 안쪽은 틈새 그늘이 맡음)
const EDGE_OFF = [[1, 2], [2, 0], [0, 1]].map(([u, v]) => [u, u, v, v].map((ax, i) => { const o = [0, 0, 0]; o[ax] = i & 1 ? 1 : -1; return o; }));
export function faceEdges(solid, x, y, z, f) {
  const O = EDGE_OFF[f.n[0] ? 0 : f.n[1] ? 1 : 2];
  return (solid(x + O[0][0], y + O[0][1], z + O[0][2]) ? 0 : 1) | (solid(x + O[1][0], y + O[1][1], z + O[1][2]) ? 0 : 2)
       | (solid(x + O[2][0], y + O[2][1], z + O[2][2]) ? 0 : 4) | (solid(x + O[3][0], y + O[3][1], z + O[3][2]) ? 0 : 8);
}

// grid → 메시 + 파편용 복셀 목록 [x,y,z,r,g,b]
// origin: 복셀 좌표 기준 로컬 원점
// 앰비언트 오클루전: 면의 각 꼭짓점 주변(면 바깥쪽 층)의 이웃 3칸이 막혀 있는 정도로 어둡게 → 틈새·안쪽 모서리에 부드러운 그늘
const AO_LEVEL = [0.52, 0.7, 0.86, 1];
export function faceAO(grid, x, y, z, f, solid = (gx, gy, gz) => grid.get(gx, gy, gz) >= 0) {
  const a = f.n[0] ? 0 : f.n[1] ? 1 : 2, u = (a + 1) % 3, v = (a + 2) % 3;
  const out = [1, 1, 1, 1];
  for (let i = 0; i < 4; i++) {
    const c = f.c[i], p = [x + f.n[0], y + f.n[1], z + f.n[2]];
    const du = [0, 0, 0], dv = [0, 0, 0]; du[u] = c[u] ? 1 : -1; dv[v] = c[v] ? 1 : -1;
    const s1 = solid(p[0] + du[0], p[1] + du[1], p[2] + du[2]) ? 1 : 0;
    const s2 = solid(p[0] + dv[0], p[1] + dv[1], p[2] + dv[2]) ? 1 : 0;
    const cc = solid(p[0] + du[0] + dv[0], p[1] + du[1] + dv[1], p[2] + du[2] + dv[2]) ? 1 : 0;
    out[i] = AO_LEVEL[s1 && s2 ? 0 : 3 - (s1 + s2 + cc)];
  }
  return out;
}

// 앰비언트 오클루전은 기본으로 켬 (opts.ao === false 면 끔)
// One shared offset per lattice point keeps neighbouring quads watertight.
// Round only outside corners, leaving the coarse voxel silhouette intact.
function sculptCorners(mb, grid, origin, size) {
  const offsets = new Map();
  const stride = grid.w + 1, layer = stride * (grid.h + 1);
  for (let i = 0; i < mb.pos.length; i += 3) {
    const x = Math.round(mb.pos[i] / size + origin[0]);
    const y = Math.round(mb.pos[i+1] / size + origin[1]);
    const z = Math.round(mb.pos[i+2] / size + origin[2]);
    const index = x + y * stride + z * layer;
    let delta = offsets.get(index);
    if (!delta) {
      let count = 0, dx = 0, dy = 0, dz = 0;
      for (let a = -1; a <= 0; a++) for (let b = -1; b <= 0; b++) for (let c = -1; c <= 0; c++) {
        if (grid.get(x+a, y+b, z+c) < 0) continue;
        dx += a + .5;
        dy += b + .5;
        dz += c + .5;
        count++;
      }
      const k = count > 0 && count < 4 ? size * .38 / count : 0;
      delta = [dx*k, dy*k, dz*k];
      offsets.set(index, delta);
    }
    for (let axis = 0; axis < 3; axis++) mb.pos[i+axis] += delta[axis];
  }
}

export function meshGrid(renderer, grid, size, origin = [0, 0, 0], opts = null) {
  const mb = new MeshBuilder();
  const voxels = [];
  const solid = (gx, gy, gz) => grid.get(gx, gy, gz) >= 0;   // [voxshade]
  for (let z = 0; z < grid.d; z++) {
    for (let y = 0; y < grid.h; y++) {
      for (let x = 0; x < grid.w; x++) {
        const c = grid.get(x, y, z);
        if (c < 0) continue;
        const v = 0.93 + hash3(x, y, z) * 0.12;
        const rgb = hexToRgb(c).map(k => Math.min(1, k * v));
        const px = (x - origin[0]) * size, py = (y - origin[1]) * size, pz = (z - origin[2]) * size;
        let exposed = false;
        for (const f of FACES) {
          if (grid.get(x + f.n[0], y + f.n[1], z + f.n[2]) >= 0) continue;
          mb.quad(f, px, py, pz, size, size, size, rgb, rgb, 0, opts?.ao === false ? null : faceAO(grid, x, y, z, f), faceEdges(solid, x, y, z, f));   // [voxshade] 모서리 깎임
          exposed = true;
        }
        if (exposed) voxels.push(px + size / 2, py + size / 2, pz + size / 2, rgb[0], rgb[1], rgb[2]);
      }
    }
  }
  if (renderer.pcGraphics && opts?.sculpt) sculptCorners(mb, grid, origin, size);
  return { mesh: mb.build(renderer), voxels: new Float32Array(voxels) };
}

// [crowdlod] 가벼운 메시: 같은 색으로 이어진 면을 큰 직사각형 하나로 합침 (모양·색은 그대로, 면 수가 크게 줆).
//  복셀마다의 밝기 흔들림·틈새 그늘(AO)·모서리 깎임은 없음 → 멀리 있거나 많이 그리는 것(관객)용
export function meshGridGreedy(renderer, grid, size, origin = [0, 0, 0], quant = 0) {
  const mb = new MeshBuilder(), voxels = [], dims = [grid.w, grid.h, grid.d];
  // quant > 0: 비슷한 색을 한 색으로 묶어 더 크게 합침 (채널마다 quant 단계 — 작을수록 면이 더 줆)
  const Q = c => { if (!quant || c < 0) return c; const k = 255 / quant, f = v => Math.min(255, Math.round(Math.round(v / k) * k)); return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255); };
  const at = p => Q(grid.get(p[0], p[1], p[2]));
  for (const f of FACES) {
    const d = f.n[0] ? 0 : f.n[1] ? 1 : 2, sg = f.n[d], u = (d + 1) % 3, v = (d + 2) % 3, U = dims[u], V = dims[v];
    const mask = new Int32Array(U * V), p = [0, 0, 0], q = [0, 0, 0];
    for (let i = 0; i < dims[d]; i++) {
      for (let b = 0; b < V; b++) for (let a = 0; a < U; a++) {
        p[d] = i; p[u] = a; p[v] = b; const c = at(p);
        q[0] = p[0]; q[1] = p[1]; q[2] = p[2]; q[d] += sg;
        mask[a + b * U] = c >= 0 && at(q) < 0 ? c : -1;
      }
      for (let b = 0; b < V; b++) for (let a = 0; a < U;) {
        const c = mask[a + b * U];
        if (c < 0) { a++; continue; }
        let w = 1; while (a + w < U && mask[a + w + b * U] === c) w++;
        let h = 1;
        grow: while (b + h < V) { for (let k = 0; k < w; k++) if (mask[a + k + (b + h) * U] !== c) break grow; h++; }
        for (let y = 0; y < h; y++) for (let k = 0; k < w; k++) mask[a + k + (b + y) * U] = -1;
        const o = [0, 0, 0], s = [0, 0, 0]; o[d] = i; o[u] = a; o[v] = b; s[d] = 1; s[u] = w; s[v] = h;
        mb.quad(f, (o[0] - origin[0]) * size, (o[1] - origin[1]) * size, (o[2] - origin[2]) * size, s[0] * size, s[1] * size, s[2] * size, hexToRgb(c));
        a += w;
      }
    }
  }
  // 터질 때 흩어질 복셀(겉면만, meshGrid와 같은 형식)
  for (let z = 0; z < grid.d; z++) for (let y = 0; y < grid.h; y++) for (let x = 0; x < grid.w; x++) {
    const c = grid.get(x, y, z); if (c < 0) continue;
    if (FACES.some(f => grid.get(x + f.n[0], y + f.n[1], z + f.n[2]) < 0)) { const rgb = hexToRgb(c); voxels.push((x - origin[0] + .5) * size, (y - origin[1] + .5) * size, (z - origin[2] + .5) * size, rgb[0], rgb[1], rgb[2]); }
  }
  return { mesh: mb.build(renderer), voxels: new Float32Array(voxels) };
}

// [crowdlod] 그리드를 k배 굵은 복셀로 (k×k×k 칸 중 min개 이상 차 있으면 칸을 채우고, 가장 많은 색으로)
export function downsampleGrid(grid, k = 2, min = 3) {
  const W = Math.ceil(grid.w / k), Hh = Math.ceil(grid.h / k), D = Math.ceil(grid.d / k), g = new VoxGrid(W, Hh, D), cnt = new Map();
  for (let z = 0; z < D; z++) for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    cnt.clear(); let n = 0;
    for (let c = 0; c < k; c++) for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) { const v = grid.get(x * k + a, y * k + b, z * k + c); if (v >= 0) { n++; cnt.set(v, (cnt.get(v) || 0) + 1); } }
    if (n < min) continue;
    let best = -1, bn = 0; for (const [v, m] of cnt) if (m > bn) { bn = m; best = v; }
    g.set(x, y, z, best);
  }
  return g;
}
