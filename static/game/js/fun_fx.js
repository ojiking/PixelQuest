// [trophy2] 재미 설정 눈요기 — 소두 모드 · 펄리수 대왕 가슴 (수치 config.js FUN, 판정·능력치 없음)
import { FUN } from './config.js';
import { VoxGrid, meshGrid } from './voxel.js';
import { mat4 } from './math.js';

// 소두 모드: actor.js partMatrix가 머리 행렬에 곱할 배율 (1 = 그대로). 머리 행렬을 쓰는 모든 것(머리에 붙은 모자·잘린 머리 조각)이 같이 작아짐
export function headScale(a) {
  const g = a.game;
  if (!g?.stats?.fun?.has('tinyHead') || a.modelKey === 'tg_dragon') return 1;   // 용 머리는 입 위치(브레스)가 머리 행렬 기준이라 뺌
  return FUN.tinyHead.scale;
}

// 펄리수 대왕 가슴: 몸통 복셀에서 앞 위쪽 자리·색을 읽어 공 하나를 만들고, 둘을 스프링으로 흔들며 그림
const cache = new Map();
function chestOf(r, a) {
  const key = a.modelKey;
  if (cache.has(key)) return cache.get(key);
  const v = a.model.parts.torso?.voxels;
  if (!v?.length) { cache.set(key, null); return null; }
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < v.length; i += 6) { x0 = Math.min(x0, v[i]); x1 = Math.max(x1, v[i]); y0 = Math.min(y0, v[i + 1]); y1 = Math.max(y1, v[i + 1]); z0 = Math.min(z0, v[i + 2]); z1 = Math.max(z1, v[i + 2]); }
  const F = FUN.bigChest, tw = z1 - z0, rad = tw * F.size;
  const cy = y0 + (y1 - y0) * F.height, cz = tw * F.apart, cx = x1 + rad * .05;   // 앞으로 툭 튀어나오게 (어색함이 핵심)
  // 색: 그 자리에 가장 가까운 몸통 겉 복셀 색 (옷·쇠 색을 그대로 따름)
  let best = 1e9, rgb = [.6, .2, .2];
  for (let i = 0; i < v.length; i += 6) { const d = (v[i] - x1) ** 2 + (v[i + 1] - cy) ** 2 + (Math.abs(v[i + 2]) - cz) ** 2; if (d < best) { best = d; rgb = [v[i + 3], v[i + 4], v[i + 5]]; } }
  const col = (Math.round(rgb[0] * 255) << 16) | (Math.round(rgb[1] * 255) << 8) | Math.round(rgb[2] * 255);
  const S = .045, n = Math.max(3, Math.round(rad / S)), G = new VoxGrid(n * 2 + 1, n * 2 + 1, n * 2 + 1);
  for (let z = 0; z <= n * 2; z++) for (let y = 0; y <= n * 2; y++) for (let x = 0; x <= n * 2; x++) {
    const d = ((x - n) / n) ** 2 + ((y - n) / (n * .92)) ** 2 + ((z - n) / n) ** 2;
    if (d <= 1) G.set(x, y, z, x === n * 2 - 1 && Math.abs(y - n) <= 0 && Math.abs(z - n) <= 0 ? ((col >> 1) & 0x7f7f7f) : col);   // 앞 가운데 한 칸만 조금 어둡게
  }
  const out = { mesh: meshGrid(r, G, S, [n + .5, n + .5, n + .5]).mesh, cx, cy, cz };
  cache.set(key, out);
  return out;
}
const M = mat4.create();
export function drawChest(a, r, torsoM, tint) {
  const c = chestOf(r, a); if (!c) return;
  const F = FUN.bigChest, t = a.game.time || 0, s = a._chest ||= { t, p: null, v: [0, 0], b: [{ o: [0, 0], w: [0, 0] }, { o: [0, 0], w: [0, 0] }] };
  const dt = Math.min(.05, Math.max(0, t - s.t)); s.t = t;
  const p = [torsoM[12], torsoM[13]];   // 몸통 자리(월드 x·y) → 속도·가속도로 흔듦
  if (s.p && dt > 0) {
    const vel = [(p[0] - s.p[0]) / dt, (p[1] - s.p[1]) / dt], acc = [(vel[0] - s.v[0]) / dt, (vel[1] - s.v[1]) / dt];
    s.v = vel;
    s.b.forEach((b, i) => {
      const k = F.k * (i ? 1.13 : 1);   // 양쪽이 살짝 다르게 (어색하게)
      for (let j = 0; j < 2; j++) {
        const a2 = -k * b.o[j] - F.damp * b.w[j] - Math.max(-400, Math.min(400, acc[j] * (j ? 1 : (a.facing ?? 1)))) * F.push - (j === 1 ? F.sag : 0);
        b.w[j] += a2 * dt; b.o[j] = Math.max(-F.max, Math.min(F.max, b.o[j] + b.w[j] * dt));
      }
    });
  }
  s.p = p;
  s.b.forEach((b, i) => {
    mat4.copy(M, torsoM);
    mat4.translate(M, c.cx + b.o[0] * .5, c.cy + b.o[1], (i ? -1 : 1) * c.cz);
    const sq = 1 - b.o[1] * 2.2;   // 위아래로 늘었다 줄었다
    mat4.scale(M, 1 / Math.sqrt(Math.max(.5, sq)), sq, 1);
    r.drawMesh(c.mesh, M, tint);
  });
}
