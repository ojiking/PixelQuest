// 폐허 초원 · 모래 공업지대 · 얼어붙은 항구 배경 (기준: docs/art/ref/biome_*.webp)
// 길 뒤(z < -5)를 '구획(lot)'으로 나눠 건물·마당·부두를 늘어놓고, 그 뒤 원경(언덕·굴뚝·크레인·배)을 놓는다.
// 건물은 0.2m, 소품은 0.1m 복셀. 모두 x 구간별 청크로 합쳐 화면 근처만 그림.
import { Chunks, grid, box, cyl, line, h3, vnoise, mixC, shadeC, rgb } from './env.js';
import { FACES } from './voxel.js';
import { rand, randi, pick } from './math.js';
import { BIOME_ENV, HARBOR, BIOMES } from './config.js';

const B = 0.2, F = 0.1;   // 건물 복셀 / 소품 복셀 (m)
const CONC = [0x8e8a84, 0x7e7a74, 0x96928a, 0x86827c];
const RUST = [0x6e4028, 0x7a4a2e, 0x5e3622, 0x865436];
const WOOD = [0x6e5438, 0x7a5e40, 0x5e4830, 0x846646];
const SNOW = [0xc4c9cc, 0xbcc1c4, 0xb4b9bc], SAND = [0xb09a74, 0xa48e6a, 0xb8a27e];   // 눈은 너무 하얗게 날아가지 않게 상한
const DRY = [0x8a8a5a, 0x7a7e4e, 0x96925e, 0x6e7248, 0x9a9468];                              // 마른 풀잎 (카키·올리브)
const VINE = [0x5a5e3a, 0x6a6a40, 0x4a5032, 0x767448];

// ---------------------------------------------------------------- 배치 계획 (지형보다 먼저: 항구는 부두 폭이 구획마다 다름)
export function planBiome(key, L, seed) {
  const lots = [];
  const kinds = {
    plains: [['apt', 9, 13, 3], ['field', 9, 16, 4], ['lowruin', 6, 9, 2]],
    desert: [['warehouse', 12, 18, 4], ['yard', 7, 12, 4]],
    snow: [['warehouse', 12, 16, 3], ['containers', 9, 14, 4], ['quay', 8, 13, 3]],
  }[key];
  // [harbor] 항구: 시작·중반에 탁 트인 만 구획을 먼저 박아 두고, 그 사이를 무작위 구획으로 채움
  const bays = key === 'snow' ? harborBays(L) : [];
  let prev = null;
  const fillLots = (x, xEnd) => {
    while (x < xEnd - .01) {
      let k; do { const tot = kinds.reduce((a, q) => a + q[3], 0); let r = Math.random() * tot; k = kinds.find(q => (r -= q[3]) < 0) ?? kinds[0]; } while (k[0] === prev && kinds.length > 1 && k[0] !== 'field' && k[0] !== 'yard');
      let w = randi(k[1], k[2]);
      if (xEnd - (x + w) < 5) w = xEnd - x;   // 다음 만 앞에 너무 좁은 조각이 남지 않게 마지막 구획을 늘림
      lots.push({ type: k[0], x0: x, x1: x + w, seed: lots.length * 37 + seed });
      prev = k[0]; x += w;
    }
  };
  let x = -14;
  for (const b of bays) { if (b.x0 > x) fillLots(x, b.x0); lots.push({ type: 'bay', x0: b.x0, x1: b.x1, bay: b, seed: lots.length * 37 + seed }); prev = 'bay'; x = b.x1; }
  fillLots(x, L + 16);
  const lotAt = x => lots.find(l => x >= l.x0 && x < l.x1);
  // 원경 언덕이 시작하는 깊이: 만 안쪽은 더 멀리 (바다가 넓게 보이게), 가장자리는 경사로 이음
  const baseHillZ = { plains: -11, desert: -13, snow: -27 }[key];
  const hillZAt = x => {
    let z = baseHillZ;
    for (const b of bays) { const t = Math.min(x - b.x0, b.x1 - x) / HARBOR.hillRamp; if (t > 0) z = Math.min(z, baseHillZ + (HARBOR.hillZ - baseHillZ) * Math.min(1, t)); }
    return z;
  };
  const hillZ = baseHillZ;
  // 원경 언덕 높이 (m, 0.25 단위로 끊음): 0.5m 격자 메시로 그림 (1m 블록 계단이 보이지 않게)
  const hillH = (x, z) => {
    const hz = hillZAt(x);
    if (z >= hz) return 0;
    let h;
    if (key === 'plains') {
      h = (-z + hz) * 0.2 + vnoise(x * .07, z * .09, seed) * 2.4 - 0.5;
      if (z < -22) h += (-z - 22) * 0.3 + vnoise(x * .05, z * .05, seed + 7) * 3;
    } else if (key === 'desert') h = (-z + hz) * 0.22 + vnoise(x * .06, z * .14, seed) * 2.6 + Math.sin(x * .09 + z * .2) * .8 - .6;
    else h = (-z + hz) * 0.55 + vnoise(x * .06, z * .1, seed) * 4 - 1;
    return Math.max(0, Math.round(h * 4) / 4);
  };
  // 1m 블록 지형 높이 (null = 물: 블록 없음). 언덕 자리는 높이 0 바닥만 깔고 그 위에 언덕 메시
  const groundH = (x, z) => {
    if (z >= -5 || key !== 'snow') return 0;
    if (z < hillZAt(x)) return 0;
    const lot = lotAt(x);
    if (z >= -7) return 0;
    if (lot?.type === 'bay') { const b = lot.bay; return x < b.pierA ? (z >= b.depthA ? 0 : null) : x >= b.pierB ? (z >= b.depthB ? 0 : null) : null; }   // [harbor] 양옆 부두만 땅, 가운데는 바다
    if (lot && lot.type !== 'quay' && z >= -17) return 0;
    return null;
  };
  return { key, L, seed, lots, bays, groundH, hillH, hillZ, hillZAt };
}
// [harbor] 스테이지 길이 L에서 탁 트인 만 두 곳 (시작·중반): level.js도 이것으로 시야를 막는 구간을 피함
export function harborBays(L) {
  const S = HARBOR.start, M = HARBOR.mid, c = Math.round(L * M.at), x0 = c - M.w / 2, x1 = c + M.w / 2;
  return [
    { x0: S.x0, x1: S.x1, pierA: S.pierA, pierB: S.pierB, depthA: S.depthA, depthB: S.depthB, ship: S.ship, start: true },
    { x0, x1, pierA: x0 + M.pierA, pierB: x1 - M.pierB, depthA: M.depthA, depthB: M.depthB, ship: M.ship, start: false },
  ];
}

// ================================================================ 건물·구조물 (0.2m)
// 폐허 아파트: 콘크리트 층·깨진 창·부서진 발코니·철근·덩굴, 한쪽 윗부분이 무너짐
function apartment(ch, lot, low) {
  const w = lot.x1 - lot.x0 - randi(0, 2), x0 = lot.x0 + rand(0, 1), s = lot.seed;
  const W = w * 5, H = low ? randi(18, 28) : randi(48, 70), D = 22, FP = 5;   // FP: 앞쪽 발코니 여백
  const g = grid(W, H + 6, D + FP), fz = D - 1;
  const side = h3(s, 1, 1) < .5, cw = W * rand(.3, .55);
  const top = x => {
    if (low) return H - 1 - Math.floor(vnoise(x * .12, 0, s) * 12);
    const t = side ? (W - x) / cw : x / cw;   // 무너진 쪽으로 갈수록 낮아짐
    return t < 1 ? Math.floor(H * (.45 + .55 * t) - vnoise(x * .3, 1, s) * 6) : H - 1 - (vnoise(x * .2, 2, s) > .75 ? 2 : 0);
  };
  const win = (x, y) => { const fy = y % 15, bx = x % 10; return y >= 15 && bx >= 2 && bx <= 7 && fy >= 4 && fy <= 11; };
  box(g, 0, 0, 0, W - 1, H - 1, fz, (x, y, z) => {
    if (y > top(x)) return -1;
    const edge = x === 0 || x === W - 1 || z === 0 || z === fz;
    if (z >= fz - 2 && win(x, y)) return -1;          // 창 구멍
    if (z === fz - 3 && win(x, y)) return h3(x, y, s) < .15 ? 0x3a3632 : 0x1e1c1a;   // 어두운 실내
    if (y < 13 && z >= fz - 2 && x % 25 >= 9 && x % 25 <= 15 && x > 2 && x < W - 3) return -1;   // 1층 입구
    if (y < 13 && z === fz - 3 && x % 25 >= 9 && x % 25 <= 15) return 0x1a1816;
    let c = CONC[(vnoise(x * .2, y * .2, s) * 3.99) | 0];
    if (y % 15 === 0 || y % 15 === 14) c = shadeC(c, .78);                          // 층 띠
    if (h3(x, 0, s) < .25 && (top(x) - y) < 6 + h3(x, 1, s) * 14) c = shadeC(c, .8); // 빗물 자국
    if (y < 4) c = mixC(c, 0x5a5040, .35);
    if (vnoise(x * .15, y * .15, s + 4) > .74) c = mixC(c, 0x5e6040, .45);           // 이끼
    return c;
  });
  // 층 띠 (앞으로 한 칸)
  for (let y = 15; y < H; y += 15) for (let x = 0; x < W; x++) if (y <= top(x)) g.set(x, y, fz + 1, shadeC(CONC[1], .85));
  // 창틀 조각·깨진 유리
  for (let x = 0; x < W; x++) for (let y = 15; y < H; y++) if (win(x, y) && y <= top(x) && (x % 10 === 2 || x % 10 === 7 || y % 15 === 4) && h3(x, y, s + 2) < .55) g.set(x, y, fz - 2, h3(x, y, s) < .3 ? 0x5a6266 : 0x3e3a36);
  // 발코니: 슬래브 + 녹슨 난간 (일부 부서짐)
  for (let fy = 15; fy < H - 4; fy += 15) for (let bx = 0; bx + 10 <= W; bx += 10) {
    if (h3(bx, fy, s + 5) > .55 || fy + 5 > top(bx + 5)) continue;
    const brk = h3(bx, fy, s + 6) < .35;
    for (let x = bx; x < bx + 10; x++) {
      const out = brk ? Math.max(0, 4 - Math.floor((x - bx) * .6)) : 4;
      for (let z = fz + 1; z <= fz + out; z++) g.set(x, fy, z, CONC[2]);
      if (out >= 4) { g.set(x, fy + 4, fz + 4, RUST[x % 4]); if (x % 2 === 0) for (let y = fy + 1; y < fy + 4; y++) g.set(x, y, fz + 4, RUST[(x + y) % 4]); }
      else if (out > 0 && h3(x, fy, s) < .5) line(g, x, fy, fz + out, x, fy - 2, fz + out + 1, RUST[1]);   // 부러진 철근
    }
  }
  // 무너진 윗부분의 철근
  for (let x = 1; x < W - 1; x += 2) { const t = top(x); if (t < H - 4 && h3(x, 3, s) < .6) for (let y = t + 1; y < Math.min(H, t + randi(2, 6)); y++) g.set(x, y, fz - randi(0, 1), RUST[y % 4]); }
  // 덩굴
  for (let x = 0; x < W; x++) {
    if (vnoise(x * .15, 3, s) < .45 || h3(x, 4, s) < .4) continue;
    const t = Math.min(top(x), H - 1), len = randi(4, 22);
    for (let k = 0; k < len && t - k > 0; k++) { g.set(x, t - k, fz + 1, VINE[(x + k) % 4]); if (h3(x, k, s) < .2) g.set(x + 1, t - k, fz + 1, VINE[2]); }
  }
  // 바닥 잔해
  for (let x = 0; x < W; x++) for (let z = fz + 1; z < fz + FP; z++) { const hh = Math.floor(vnoise(x * .25, z * .4, s + 9) * 4 - (z - fz) * .7); for (let y = 0; y < hh; y++) g.set(x, y, z, CONC[(x + y + z) % 4]); }
  ch.add(g, B, x0, 0, -6.4 - D * B, { seed: s });
}

// 철골 창고 (사막·항구): 골함석 벽, 무너진 지붕과 트러스, 반쯤 무너진 셔터, 깨진 창
function warehouse(ch, lot, key) {
  const snow = key === 'snow', s = lot.seed, w = lot.x1 - lot.x0 - randi(1, 2), x0 = lot.x0 + rand(0, 1);
  const W = w * 5, Hw = randi(22, 26), D = 40, roofRise = .3, H = Hw + Math.ceil(D * roofRise) + 3, FP = 6;
  const g = grid(W, H, D + FP), fz = D - 1;
  const base = snow ? pick([0x6e7074, 0x6a6660, 0x5e6266]) : pick([0x8a8882, 0x7e7c76, 0x86837c]);   // 회색 함석 (녹은 흘러내린 줄·얼룩으로만)
  const roofY = z => Hw + Math.floor((fz - z) * roofRise);
  const door0 = randi(6, Math.max(7, W - 26)), door1 = door0 + 18, doorH = 18;
  const doorHole = x => 2 + Math.floor(vnoise(x * .3, 0, s) * 7) + (x > door0 + 4 && x < door1 - 4 ? 4 : 0);
  const wallC = (x, y, l) => {
    let c = l % 3 === 2 ? shadeC(base, .74) : l % 3 === 0 ? shadeC(base, 1.06) : base;   // 골함석 (밝은 마루·어두운 골)
    if (y % 8 === 0) c = shadeC(base, .7);                                   // 띠장
    const r = vnoise(l * .1, y * .08, s);
    if (r > .76) c = mixC(c, RUST[(l >> 1) % 4], .7);                       // 큰 녹 얼룩
    const st = h3(l >> 1, 0, s);                                              // 위에서 흘러내린 녹물 줄
    if (st < .18 && Hw - y < 4 + st * 50) c = mixC(c, RUST[1], .5);
    if (y < 6 && !snow) c = mixC(c, RUST[2], .35);                            // 아래쪽 녹
    if (!snow && y < 4) c = ((l + y) % 8 < 4) ? 0x9a8a44 : 0x2e2c28;             // 경고 띠
    return c;
  };
  // 벽: 앞·뒤·양옆 (두께 2칸)
  for (let x = 0; x < W; x++) for (let z = 0; z <= fz; z++) for (let y = 0; y < Hw; y++) {
    const front = z >= fz - 1, back = z <= 1, sideW = x <= 1 || x >= W - 2;
    if (!front && !back && !sideW) continue;
    if (front && x >= door0 && x < door1 && y < doorH) {                      // 셔터
      if (y < doorHole(x)) continue;
      if (z === fz) g.set(x, y, z, mixC(y % 2 ? 0x7a7670 : 0x5e5a54, RUST[1], y < 6 || h3(x >> 2, 1, s) < .2 ? .45 : .08));
      continue;
    }
    if (front && y >= Hw - 9 && y < Hw - 3 && x % 16 >= 1 && x % 16 <= 13 && Math.abs(x - (door0 + door1) / 2) > 13) {   // 창: 철제 격자 + 깨진 유리
      if (z === fz) { const fr = x % 16 === 1 || x % 16 === 13 || x % 3 === 1 || y === Hw - 9 || y === Hw - 4 || y === Hw - 7; g.set(x, y, z, fr ? 0x3a342e : h3(x, y, s) < .35 ? 0x5a6064 : -1); }
      else g.set(x, y, z, 0x161514);
      continue;
    }
    if (front && z === fz && x % 3 === 2) { g.set(x, y, fz - 1, wallC(x, y, x)); continue; }   // 골 (한 칸 들어감)
    g.set(x, y, z, wallC(front || back ? x : z, y, front || back ? x : z));
  }
  // 벽면 배관: 세로 홈통 + 가로 관 (받침쇠)
  for (const px of [randi(2, 8), W - randi(4, 10)]) for (let y = 0; y < Hw + 1; y++) { g.set(px, y, fz + 1, y % 9 === 0 ? 0x3a342e : RUST[(y >> 3) % 4]); g.set(px + 1, y, fz + 1, RUST[(y >> 3) % 4]); }
  if (!snow) { const py = randi(11, 14); for (let x = 2; x < Math.min(W - 2, door0 - 2); x++) { g.set(x, py, fz + 2, x % 10 === 0 ? 0x3a342e : RUST[(x >> 3) % 4]); g.set(x, py + 1, fz + 2, RUST[1]); if (x % 10 === 0) g.set(x, py, fz + 1, 0x3a342e); } }
  // 기둥 (앞으로 한 칸)
  for (let x = 0; x < W; x += 20) for (let y = 0; y < Hw; y++) { g.set(x, y, fz + 1, 0x3a342e); g.set(x + 1, y, fz + 1, 0x3a342e); }
  // 셔터 위 상자와 등
  for (let x = door0 - 1; x <= door1; x++) for (let y = doorH; y < doorH + 2; y++) g.set(x, y, fz + 1, 0x4a443e);
  box(g, ((door0 + door1) >> 1) - 1, doorH + 3, fz + 1, ((door0 + door1) >> 1) + 1, doorH + 3, fz + 2, 0x5a5650);
  // 지붕: 뒤로 높아지는 경사, 군데군데 무너져 트러스가 보임
  for (let x = 0; x < W; x++) for (let z = 0; z <= fz + 1; z++) {
    const y = roofY(Math.min(z, fz)), hole = vnoise(x * .09, z * .12, s + 3) > .56 && x > 3 && x < W - 4;
    if (!hole) g.set(x, y, z, snow && vnoise(x * .3, z * .3, s) > .2 ? SNOW[(x + z) % 3] : (x % 3 === 2 ? shadeC(base, .8) : mixC(base, RUST[2], vnoise(x * .1, z * .1, s + 1) > .55 ? .7 : .15)));
    if (x % 15 === 7 && z % 2 === 0) g.set(x, y - 1, z, 0x3a2e26);                               // 트러스 위현
    if (x % 15 === 7 && (z % 8 === 0 || (z + y) % 8 === 0) ) for (let yy = Hw; yy < y; yy++) if ((z + yy) % 4 === 0) g.set(x, yy, z, 0x3a2e26);
    if (z === fz + 1 && snow && h3(x, 9, s) < .45) { const n = randi(1, 4); for (let k = 1; k <= n; k++) g.set(x, Hw - k, fz + 2, k === n ? 0xb8c8d0 : 0xa8bcc6); }   // 고드름
  }
  for (let x = 2; x < W - 2; x += 15) for (let z = 0; z <= fz; z++) g.set(x + 5, Hw, z, 0x3a2e26);   // 가로 보
  // 바닥 (안쪽, 어둡게) + 셔터 아래로 흘러든 모래/눈
  for (let x = 2; x < W - 2; x++) for (let z = 2; z < fz - 1; z++) g.set(x, 0, z, snow ? 0x4a4c4e : 0x6a5a44);
  const drift = snow ? SNOW : SAND;
  for (let x = door0 - 3; x < door1 + 3; x++) for (let z = fz - 8; z < fz + FP; z++) {
    const hgt = Math.floor((1 - Math.abs(z - fz) / 9) * (4 + vnoise(x * .2, z * .2, s) * 5));
    for (let y = 0; y < hgt; y++) if (g.get(x, y, z) < 0) g.set(x, y, z, drift[(x + y) % 3]);
  }
  for (let x = 0; x < W; x++) { const hgt = Math.floor(vnoise(x * .15, 5, s) * (snow ? 3 : 5)); for (let y = 0; y < hgt; y++) for (let z = fz + 1; z < fz + 1 + hgt - y; z++) if (g.get(x, y, z) < 0) g.set(x, y, z, drift[(x + z) % 3]); }
  ch.add(g, B, x0, 0, -6.4 - D * B, { seed: s });
}

// 컨테이너 (0.2m): 길이 6m × 높이 2.6m × 폭 2.4m, 주름 벽·문 잠금 막대
const CONT = { snow: [0x7a3a30, 0x3e5a58, 0x6a4a30, 0x4a4e58, 0x6e6a5a], desert: [0x7a4a32, 0x5a5448, 0x806a3a, 0x6a3a2e, 0x4e5a58] };
function container(ch, x, y, z, key, seed, len = 30) {
  const g = grid(len, 14, 12), base = pick(CONT[key]), dark = shadeC(base, .62), snow = key === 'snow';
  box(g, 0, 0, 0, len - 1, 12, 11, (xx, yy, zz) => {
    const edge = xx < 1 || xx >= len - 1 || yy < 1 || yy >= 12;
    let c = edge ? dark : (xx % 2 ? shadeC(base, .85) : base);
    if (vnoise(xx * .2, yy * .25 + zz * .1, seed) > .63) c = mixC(c, RUST[(xx + yy) % 4], .8);
    if (!edge && (zz === 11 || zz === 0) && xx % 2 === 1 && yy > 0 && yy < 12) return -2;
    return c;
  });
  for (let xx = 1; xx < len - 1; xx += 2) for (let yy = 1; yy < 12; yy++) { g.set(xx, yy, 11, -1); g.set(xx, yy, 10, shadeC(base, .8)); }   // 주름 골
  for (const zz of [2, 4, 7, 9]) for (let yy = 1; yy < 12; yy++) g.set(len - 1, yy, zz, yy % 4 === 0 ? 0x5a564e : 0x8a8478);   // 잠금 막대
  for (let xx = 3; xx < 12; xx++) if (h3(xx, 0, seed) < .55) g.set(xx, 9, 11, mixC(base, 0xc8c0b0, .6));                    // 바랜 글씨
  if (snow) for (let xx = 0; xx < len; xx++) for (let zz = 0; zz < 12; zz++) { if (vnoise(xx * .3, zz * .3, seed) > .2) g.set(xx, 13, zz, SNOW[(xx + zz) % 3]); }
  if (snow) for (let xx = 0; xx < len; xx++) if (h3(xx, 3, seed) < .3) for (let k = 1; k <= randi(1, 3); k++) g.set(xx, 13 - k, 11, 0xb0c2ca);
  if (key === 'desert') for (let xx = 0; xx < len; xx++) for (let zz = 0; zz < 12; zz++) if (vnoise(xx * .25, zz * .25, seed + 2) > .62) g.set(xx, 12, zz, SAND[(xx + zz) % 3]);
  ch.add(g, B, x, y, z, { seed });
}

// ================================================================ 소품 (0.1m)
// 철망 울타리 한 칸 (2.5m): 기둥 + 마름모 철망(얇게) + 사막은 윗단 가시철선. broken: 구멍 / 'gone': 철망 없음
function fencePanel(ch, x, z, key, seed, broken) {
  const W = 25, H = 21, post = grid(2, H + (key === 'desert' ? 6 : 1), 2), RC = key === 'snow' ? 0x5a5650 : 0x6a4a34;
  box(post, 0, 0, 0, 1, post.h - 1, 1, (xx, y) => y % 5 === 0 ? shadeC(RC, .8) : RC);
  if (key === 'desert') { for (let y = H; y < H + 6; y++) post.set(1, y, 0, 0x3a3632); }
  ch.add(post, F, x, 0, z - .1, { seed });
  if (broken === 'gone') return;
  const mesh = grid(W, H + (key === 'desert' ? 6 : 0), 1);
  const hole = (xx, y) => broken && ((xx - 12) ** 2 / 60 + (y - 6) ** 2 / 40) < 1 + vnoise(xx * .3, y * .3, seed) * .8;
  for (let xx = 2; xx < W; xx++) for (let y = 0; y < H; y++) {
    if (y === H - 1) { mesh.set(xx, y, 0, shadeC(RC, .9)); continue; }    // 윗 가로대
    if ((xx + y) % 4 && (xx - y + 400) % 4) continue;
    if (hole(xx, y)) continue;
    mesh.set(xx, y, 0, vnoise(xx * .2, y * .2, seed) > .6 ? RUST[(xx + y) % 4] : (key === 'snow' ? 0x7a7a76 : 0x7e7668));
  }
  if (key === 'desert') for (let xx = 0; xx < W; xx++) for (const y of [H + 1, H + 3, H + 5]) if ((xx + y) % 3 && !(h3(xx, y, seed) < .08)) mesh.set(xx, y, 0, (xx + y) % 5 === 0 ? 0x5a564e : 0x3a3632);
  if (key === 'plains') for (let xx = 2; xx < W; xx++) if (vnoise(xx * .2, 7, seed) > .55) { const t = randi(4, H - 1); for (let y = t; y > t - randi(3, 9) && y >= 0; y--) mesh.set(xx, y, 0, VINE[(xx + y) % 4]); }
  ch.add(mesh, F, x, 0, z, { seed, thin: true });
}
function fenceRun(ch, x0, x1, z, key, seed) {
  for (let x = x0; x + 2.5 <= x1 + .01; x += 2.5) {
    const r = h3(Math.floor(x * 4), 1, seed);
    fencePanel(ch, x, z, key, seed + Math.floor(x * 10), r < .12 ? 'gone' : r < .35);
  }
}

// 드럼통 하나 (지름 0.6m, 높이 0.9m), 가끔 넘어짐
function drum(ch, x, z, key, seed, tipped = false) {
  const g = tipped ? grid(9, 6, 6) : grid(6, 9, 6), base = pick([0x6e4a32, 0x56605c, 0x6a6252, 0x5a5a52, 0x4e5a58, 0x7a6a4a]);   // 장식 드럼통: 녹·회색·청록 (빨강은 폭발 드럼통 전용)
  const col = (t, a, b) => { let c = base; if (t === 2 || t === 6) c = shadeC(base, .7); if (vnoise(a * .5 + t * .3, b * .5 + t * .2, seed) > .58) c = mixC(c, RUST[(t + a) % 4], .85); if (t === 8 || t === 0) c = shadeC(base, .85); return c; };
  if (!tipped) cyl(g, 'y', 3, 3, 3, 0, 8, (xx, y, zz) => col(y, xx, zz));
  else cyl(g, 'x', 3, 3, 3, 0, 8, (xx, y, zz) => col(xx, y, zz));
  if (!tipped && key === 'snow') for (let xx = 0; xx < 6; xx++) for (let zz = 0; zz < 6; zz++) if (g.get(xx, 8, zz) >= 0) g.set(xx, 8, zz, SNOW[(xx + zz) % 3]);
  ch.add(g, F, x, 0, z, { seed });
}
function drumCluster(ch, x, z, key, seed) {
  const n = randi(3, 7);
  for (let i = 0; i < n; i++) drum(ch, x + (i % 3) * .62 + rand(-.03, .03), z - Math.floor(i / 3) * .64, key, seed + i, i === n - 1 && h3(seed, i, 2) < .5);
}
// 팔레트 더미
function pallets(ch, x, z, key, seed, n = randi(2, 7)) {
  const g = grid(12, n * 2 + 1, 10);
  for (let y = 0; y < n * 2; y++) for (let xx = 0; xx < 12; xx++) for (let zz = 0; zz < 10; zz++) {
    const c = WOOD[((y >> 1) + seed) % 4];
    if (y % 2) { if (zz % 3 !== 2) g.set(xx, y, zz, c); } else if (xx <= 1 || xx >= 10 || xx === 5 || xx === 6) g.set(xx, y, zz, shadeC(c, .8));
  }
  if (key === 'snow') for (let xx = 0; xx < 12; xx++) for (let zz = 0; zz < 10; zz++) if (vnoise(xx * .3, zz * .3, seed) > .25) g.set(xx, n * 2, zz, SNOW[(xx + zz) % 3]);
  ch.add(g, F, x, 0, z, { seed });
}
// 계류 말뚝 (녹, 눈 모자)
function bollard(ch, x, z, seed) {
  const g = grid(6, 8, 6);
  cyl(g, 'y', 3, 3, 2.2, 0, 5, (xx, y) => y === 4 ? shadeC(RUST[1], .8) : RUST[(xx + y) % 4]);
  cyl(g, 'y', 3, 3, 3, 5, 6, RUST[2]);
  cyl(g, 'y', 3, 3, 3, 7, 7, (xx, y, zz) => SNOW[(xx + zz) % 3]);
  ch.add(g, F, x - .3, 0, z - .3, { seed });
}
// 말뚝 사이 늘어진 사슬
function chainBetween(ch, xa, xb, z, y0, seed, col = 0x4a3e36) {
  const n = Math.round((xb - xa) / F), g = grid(n + 1, 8, 1);
  for (let i = 0; i <= n; i++) { const t = i / n, y = Math.round(6 - Math.sin(Math.PI * t) * 4.5); g.set(i, y, 0, i % 2 ? col : shadeC(col, 1.4)); if (i % 2) g.set(i, y + 1, 0, col); }
  ch.add(g, F, xa, y0, z, { seed });
}
// 타이어 (부두 벽에 매달림)
function tire(ch, x, y, z, seed) {
  const g = grid(8, 8, 3);
  for (let xx = 0; xx < 8; xx++) for (let yy = 0; yy < 8; yy++) { const d = Math.hypot(xx + .5 - 4, yy + .5 - 4); if (d < 4 && d > 2) for (let zz = 0; zz < 3; zz++) g.set(xx, yy, zz, (xx + yy) % 3 ? 0x242424 : 0x30302e); }
  for (let xx = 2; xx < 6; xx++) if (h3(xx, 1, seed) < .6) g.set(xx, 7, 1, SNOW[xx % 3]);
  ch.add(g, F, x, y, z, { seed });
}
// 마른 나무 (가지를 선으로)
function deadTree(ch, x, y, z, seed, vs = F) {
  const H = randi(32, 52), g = grid(36, H + 6, 20), C = [0x4e4034, 0x5a4a3c, 0x443830];
  const branch = (x0, y0, z0, len, ang, lvl) => {
    const x1 = x0 + Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len, z1 = z0 + rand(-3, 3);
    line(g, x0, y0, z0, x1, y1, z1, C[lvl % 3], lvl < 1 ? 1 : 0);
    if (lvl < 3) for (let i = 0; i < 2 + (lvl < 2 ? 1 : 0); i++) branch(x1, y1, z1, len * rand(.45, .7), ang + rand(-.9, .9), lvl + 1);
  };
  line(g, 18, 0, 10, 18 + randi(-2, 2), H * .55, 10, C[0], 1);
  for (let i = 0; i < 3; i++) branch(18, H * (.4 + i * .1), 10, H * .35, Math.PI / 2 + rand(-1, 1), 1);
  ch.add(g, vs, x - 18 * vs, y, z - 10 * vs, { seed });
}
// 덤불 (올리브·카키 덩어리)
function bush(ch, x, y, z, seed, rr = rand(4, 8), vs = F) {
  const n = Math.ceil(rr * 2) + 2, g = grid(n, Math.ceil(rr * 1.3) + 1, n), C = [0x5e6040, 0x6a6a46, 0x50543a, 0x767250, 0x847a54];
  for (let xx = 0; xx < n; xx++) for (let yy = 0; yy < g.h; yy++) for (let zz = 0; zz < n; zz++) {
    const d = Math.hypot(xx + .5 - n / 2, (yy + .5) * 1.4, zz + .5 - n / 2) + vnoise(xx * .5, zz * .5 + yy * .3, seed) * 2.4;
    if (d < rr && h3(xx, yy, zz + seed) < .85) g.set(xx, yy, zz, C[(h3(xx, yy, zz) * 5) | 0]);
  }
  ch.add(g, vs, x - n * vs / 2, y, z - n * vs / 2, { seed });
}
// 마른 풀 무더기: 가는 풀잎이 제각각 높이로 기울어짐 (막대 다발처럼 보이지 않게 듬성듬성)
function grassClump(ch, x, y, z, seed, rr = 4, tall = 6, vs = F, pal = DRY) {
  // 촘촘한 덤불: 가운데가 높고 바깥 풀잎일수록 낮고 많이 눕는다 (마른 풀 더미)
  const n = rr * 2 + 7, g = grid(n, tall + 2, n), c0 = n / 2 - .5;
  for (let xx = 3; xx < n - 3; xx++) for (let zz = 3; zz < n - 3; zz++) {
    const d = Math.hypot(xx - c0, zz - c0) / (rr + .3);
    if (d > 1 || h3(xx, zz, seed) < .3) continue;
    const hgt = Math.max(1, Math.round(tall * (1 - d * .55) * (.6 + h3(xx, zz, seed + 1) * .4))), c = pal[(h3(xx, zz, seed + 2) * pal.length) | 0];
    const dx = xx - c0, dz = zz - c0, len = Math.hypot(dx, dz) || 1, lean = 1 + d * 2.2 + h3(xx, zz, seed + 3);   // 바깥으로 눕는 정도
    for (let yy = 0; yy < hgt; yy++) { const t = (yy / hgt) ** 1.6; g.set(Math.round(xx + dx / len * lean * t), yy, Math.round(zz + dz / len * lean * t), yy === hgt - 1 ? shadeC(c, 1.12) : yy < 2 ? shadeC(c, .82) : c); }
  }
  ch.add(g, vs, x - n * vs / 2, y, z - n * vs / 2, { seed });
}
// 녹슨 폐차 (풀숲에 묻힘)
function rustCar(ch, x, z, seed) {
  const g = grid(42, 15, 19), base = pick([0x7a4a34, 0x6a5a48, 0x5e4a3a]);
  const rc = (xx, yy) => vnoise(xx * .25, yy * .3, seed) > .45 ? RUST[(xx + yy) % 4] : base;
  box(g, 0, 2, 1, 41, 7, 17, (xx, yy) => rc(xx, yy));
  box(g, 10, 8, 2, 30, 12, 16, (xx, yy, zz) => (zz === 2 || zz === 16 || xx === 10 || xx === 30) && yy < 12 && xx % 10 > 1 ? 0x1a1816 : rc(xx, yy));
  box(g, 11, 8, 3, 29, 11, 15, -1);
  for (const wx of [7, 34]) for (const zz of [0, 1, 17, 18]) for (let xx = wx - 3; xx <= wx + 3; xx++) for (let yy = 0; yy < 5; yy++) if (Math.hypot(xx - wx, yy - 2.5) < 3.3) g.set(xx, yy, zz, 0x2a2622);
  box(g, 0, 4, 2, 0, 5, 16, 0x3a3430); box(g, 41, 4, 2, 41, 5, 16, 0x3a3430);
  for (let xx = 0; xx < 42; xx++) for (const zz of [0, 18]) if (h3(xx, zz, seed) < .5) { const hh = randi(1, 6); for (let yy = 0; yy < hh; yy++) g.set(xx, yy, zz, pick(DRY)); }
  ch.add(g, F, x, 0, z, { seed });
}
// 넘어진 광고판 철골 (비스듬히 기울어짐)
function billboard(ch, x, z, seed) {
  const W = 50, H = 28, g = grid(W + 4, 48, 14), lean = 10;
  const P = (u, v) => [2 + u, 10 + v, Math.round(12 - v * lean / H)];   // 판의 (u,v) → 그리드 좌표 (뒤로 기울어짐)
  for (let u = 0; u < W; u++) for (let v = 0; v < H; v++) {
    const [a, b, c] = P(u, v);
    const frame = u % 10 === 0 || v % 7 === 0 || u === W - 1 || v === H - 1;
    const torn = vnoise(u * .1, v * .12, seed) > .52;
    if (frame) g.set(a, b, c, RUST[(u + v) % 4]);
    else if (!torn) g.set(a, b, c, vnoise(u * .2, v * .2, seed + 1) > .5 ? 0xb0aa98 : 0x9a8a76);
  }
  for (const u of [12, 38]) { const [a, b, c] = P(u, 0); line(g, a, 0, c, a, b, c, RUST[0], 1); line(g, a, 0, c + 1, a + 4, b - 2, c - 3, RUST[2]); }
  for (let u = 0; u < W; u += 3) if (h3(u, 2, seed) < .4) { const [a, b, c] = P(u, H - 1 - randi(0, 6)); for (let k = 0; k < randi(4, 14); k++) g.set(a, b - k, c + 1, VINE[k % 4]); }
  ch.add(g, F, x, 0, z, { seed });
}
// 저지 방벽 (배경용, z 방향 1m 폭, x로 2m)
function jersey(ch, x, z, seed, stripes = true) {
  const g = grid(20, 8, 7);
  for (let xx = 0; xx < 20; xx++) for (let y = 0; y < 8; y++) for (let zz = 0; zz < 7; zz++) {
    const half = y < 2 ? 3.5 : 3.5 - (y - 1) * .4; if (Math.abs(zz + .5 - 3.5) > half) continue;
    let c = CONC[(vnoise(xx * .3, y * .3, seed) * 3.99) | 0];
    if (stripes && y >= 3 && (xx + y) % 10 < 5) c = mixC(c, 0x9a4a3a, .6);
    g.set(xx, y, zz, y < 2 ? shadeC(c, .8) : c);
  }
  ch.add(g, F, x, 0, z, { seed });
}

// 화면 맨 앞(z 5.5~6.5) 잔해: 깨진 콘크리트 덩어리 + 휘어진 철근 (길을 가리지 않게 0.9m 이하)
function frontRubble(ch, x, z, key, seed) {
  const w = randi(6, 12), d = randi(5, 8), hgt = randi(3, 6), g = grid(w + 4, 9, d + 2);
  for (let xx = 0; xx < w; xx++) for (let zz = 0; zz < d; zz++) {
    const top = Math.floor(hgt - Math.abs(xx - w / 2) * .3 - vnoise(xx * .5, zz * .5, seed) * 2.5);
    for (let y = 0; y < top; y++) g.set(xx + 2, y, zz + 1, y === top - 1 ? CONC[(xx + zz) % 4] : shadeC(CONC[(xx + y) % 4], .85));
  }
  if (key !== 'snow') for (let i = 0; i < randi(1, 3); i++) { const a = randi(2, w + 1); line(g, a, 1, randi(1, d), a + randi(-2, 2), 8, randi(0, d + 1), RUST[i % 4]); }
  if (key === 'snow') for (let xx = 0; xx < g.w; xx++) for (let zz = 0; zz < g.d; zz++) { let y = 8; while (y >= 0 && g.get(xx, y, zz) < 0) y--; if (y >= 0) g.set(xx, y, zz, SNOW[(xx + zz) % 3]); }
  if (key === 'desert') for (let xx = 0; xx < g.w; xx++) for (let zz = 0; zz < g.d; zz++) if (g.get(xx, 0, zz) < 0 && h3(xx, zz, seed) < .6) g.set(xx, 0, zz, SAND[(xx + zz) % 3]);
  ch.add(g, F, x, 0, z, { seed });
}
// ---------------------------------------------------------------- [biomevis] 지역 분위기 소품
// 바람에 쌓인 모래·눈 더미 (0.1m): 바람 불어오는 쪽(-x)은 완만, 반대쪽은 가파름. 모래는 물결 띠, 눈은 위가 밝고 옆이 푸르스름
function drift(ch, x, z, w, d, hmax, key, seed) {
  const n = Math.max(3, Math.round(w / F)), m = Math.max(3, Math.round(d / F)), H = Math.max(1, Math.round(hmax / F)), g = grid(n, H + 1, m), V = BIOMES[key].vis.drift;
  const peak = .62 + h3(seed, 1, 2) * .2;   // 꼭대기 위치 (바람 방향으로 치우침)
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const u = (i + .5) / n, v = Math.abs((j + .5) / m * 2 - 1), prof = u < peak ? u / peak : Math.max(0, 1 - (u - peak) / (1 - peak) * 1.6);
    const hh = Math.round(H * prof * (1 - v * v) * (.75 + vnoise(i * .3, j * .3, seed) * .35));
    for (let y = 0; y < hh; y++) {
      let c;
      if (key === 'snow') c = y === hh - 1 ? V.top[(i + j) % V.top.length] : V.side[(i + y) % V.side.length];
      else { c = V.top[(i * 3 + j) % V.top.length]; if (y === hh - 1 && Math.sin(i * V.ripF + j * .5) > .4) c = shadeC(c, 1.07); if (y < hh - 1) c = shadeC(c, .93); }
      g.set(i, y, j, c);
    }
  }
  ch.add(g, F, x - w / 2, 0, z - d / 2, { seed, jitter: .05, bottom: false });
}
// 사막 앞 가장자리: 모래에 반쯤 묻힌 녹슨 굵은 관 (테두리 쇠 + 볼트)
function rustPipe(ch, x, z, seed) {
  const len = randi(18, 30), g = grid(len, 9, 9), V = BIOMES.desert.vis;
  cyl(g, 'x', 4.5, 4.5, 3.6, 0, len - 1, (xx, y, zz) => {
    const fl = xx % 12 < 2;                                                   // 이음 테두리
    let c = fl ? shadeC(RUST[2], .8) : vnoise(xx * .2, y * .4 + zz * .2, seed) > .5 ? RUST[(xx + y) % 4] : V.pipe;
    if (fl && (y + zz) % 3 === 0) c = 0x3a3028;                              // 볼트
    return c;
  });
  cyl(g, 'x', 4.5, 4.5, 2.2, 0, 0, -1);                                       // 끝은 뚫린 관 (안쪽 어둡게)
  cyl(g, 'x', 4.5, 4.5, 2.2, 1, 1, 0x1e1a16);
  for (let xx = 0; xx < len; xx++) for (let zz = 0; zz < 9; zz++) { const hh = Math.floor(2 + vnoise(xx * .25, zz * .3, seed + 1) * 3); for (let y = 0; y < hh; y++) if (g.get(xx, y, zz) < 0 || y < 2) g.set(xx, y, zz, SAND[(xx + zz + y) % 3]); }   // 모래에 묻힘
  ch.add(g, F, x, -.15, z - .45, { seed });
}
// 사막 앞 가장자리: 경고 줄무늬 콘크리트 블록 (바랜 노랑·검정) + 들어 올리는 고리
function hazardBlock(ch, x, z, seed) {
  const w = randi(14, 20), g = grid(w, 9, 7), V = BIOMES.desert.vis;
  box(g, 0, 0, 0, w - 1, 6, 6, (xx, y, zz) => {
    let c = CONC[(vnoise(xx * .3, y * .3, seed) * 3.99) | 0];
    if (y >= 1 && y <= 5 && zz === 6 && xx > 0 && xx < w - 1) c = ((xx + y) % 8 < 4) ? V.hazard[0] : V.hazard[1];
    if (vnoise(xx * .4, y * .4, seed + 2) > .7) c = mixC(c, CONC[1], .6);     // 벗겨진 칠
    if (h3(xx, y, seed) < .06 && (xx === 0 || xx === w - 1 || y === 6)) return -1;   // 깨진 모서리
    return c;
  });
  for (const lx of [3, w - 4]) { g.set(lx, 7, 3, RUST[1]); g.set(lx + 1, 8, 3, RUST[2]); g.set(lx + 2, 7, 3, RUST[1]); }
  for (let xx = 0; xx < w; xx++) if (h3(xx, 9, seed) < .5) g.set(xx, 0, 6, SAND[xx % 3]);
  ch.add(g, F, x, 0, z - .3, { seed });
}
// 길 위 자잘한 잔해 (0.1m, 0.2m 이하): 콘크리트 조각·벽돌·철근 토막 / 녹슨 함석 조각·볼트 / 눈 얹은 조각·부러진 판자
function litter(ch, plan, isPit) {
  const { key, L } = plan, V = BIOMES[key].vis?.litter; if (!V) return;
  for (let k = 0; k < L * V.per10m / 10; k++) {
    const x = rand(-12, L + 14), z = rand(V.z[0], V.z[1]); if (isPit(x, z) || isPit(x + .3, z)) continue;
    let kind = pick(V.kinds); const sd = k * 31 + 7;
    if ((kind === 'rebar' || kind === 'plank' || kind === 'sheet') && z > V.longZ[0] && z < V.longZ[1]) kind = 'concrete';   // 길쭉한 조각은 길 가장자리에만 (주울 수 있는 무기와 헷갈리지 않게)
    if (kind === 'rebar' || kind === 'plank') {                                // 길쭉한 것: 철근 토막·판자
      const n = randi(4, 9), g = grid(n, 1, 2);
      for (let i = 0; i < n; i++) { g.set(i, 0, 0, kind === 'rebar' ? RUST[i % 4] : WOOD[(i >> 1) % 4]); if (kind === 'plank') g.set(i, 0, 1, shadeC(WOOD[(i >> 1) % 4], .9)); }
      if (kind === 'plank' && key === 'snow') for (let i = 1; i < n - 1; i++) if (h3(i, 2, sd) < .6) g.set(i, 0, 1, SNOW[i % 3]);
      ch.add(g, F, x, 0, z, { seed: sd, bottom: false });
      continue;
    }
    if (kind === 'sheet') {                                                     // 녹슨 함석 조각 (납작)
      const g = grid(randi(3, 5), 1, randi(2, 4)); box(g, 0, 0, 0, g.w - 1, 0, g.d - 1, (xx, y, zz) => (xx % 2 ? RUST[(xx + zz) % 4] : shadeC(RUST[1], .85)));
      ch.add(g, F, x, -.05, z, { seed: sd, bottom: false });
      continue;
    }
    const n = randi(1, 3), g = grid(n + 1, 2, n + 1);                           // 덩어리: 콘크리트·벽돌
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) if (h3(i, j, sd) < .7) {
      const c = kind === 'brick' ? V.brick[(i + j) % V.brick.length] : CONC[(i + j) % 4];
      g.set(i, 0, j, shadeC(c, .9)); if (h3(i, j, sd + 1) < .35) g.set(i, 1, j, key === 'snow' ? SNOW[(i + j) % 3] : key === 'desert' && h3(i, j, sd + 2) < .5 ? SAND[i % 3] : c);
    }
    ch.add(g, F, x, 0, z, { seed: sd, bottom: false });
  }
}
// 항구 앞 가장자리: 말뚝과 감긴 밧줄
function frontBollard(ch, x, z, seed) {
  bollard(ch, x, z, seed);
  const g = grid(10, 3, 8);
  for (let xx = 0; xx < 10; xx++) for (let zz = 0; zz < 8; zz++) { const d = Math.hypot(xx + .5 - 5, zz + .5 - 4); if (d < 4.2 && d > 1.6) for (let y = 0; y < (d < 3 ? 3 : 2); y++) g.set(xx, y, zz, (xx + y) % 3 ? 0xa08a62 : 0x8a7652); }
  ch.add(g, F, x + .25, 0, z - .2, { seed });
}

// 언덕 위 먼 폐허 (0.3m): 창 구멍 난 콘크리트 덩어리, 윗부분이 무너짐
// [biomevis] 층 띠(슬래브가 앞으로 삐죽), 뚫린 벽 구멍, 빗물 자국·이끼, 무너진 윗단의 철근, 덩굴 줄기 — 회색 상자처럼 보이지 않게
function farRuin(ch, x, y, z, seed) {
  const W = randi(14, 26), H = randi(10, 22), D = randi(8, 14), g = grid(W, H + 3, D + 1), fz = D - 1;
  const hole = (xx, yy) => vnoise(xx * .22, yy * .22, seed + 3) > .72 && yy > 2;   // 크게 무너져 뚫린 자리
  const tops = [];
  for (let xx = 0; xx < W; xx++) {
    const top = H - 1 - Math.floor(vnoise(xx * .2, 0, seed) * H * .45); tops.push(top);
    for (let yy = 0; yy <= top; yy++) for (let zz = 0; zz < D; zz++) {
      if (zz >= fz - 1 && hole(xx, yy)) { if (zz === fz - 1) g.set(xx, yy, zz - 1, 0x2a2a28); continue; }
      const win = zz === fz && yy % 7 >= 3 && yy % 7 <= 5 && xx % 5 >= 1 && xx % 5 <= 3 && yy > 2;
      let c = win ? 0x2a2a28 : yy % 7 === 0 ? shadeC(CONC[1], .85) : CONC[(xx + zz) % 4];
      if (!win && h3(xx, 0, seed) < .3 && top - yy < 3 + h3(xx, 1, seed) * 8) c = shadeC(c, .82);   // 빗물 자국
      if (!win && vnoise(xx * .3, yy * .3, seed + 4) > .7) c = mixC(c, 0x5e6040, .45);               // 이끼
      g.set(xx, yy, zz, c);
    }
    for (let yy = 7; yy <= top; yy += 7) if (!hole(xx, yy)) g.set(xx, yy, D, shadeC(CONC[2], .9));   // 층 슬래브 끝
    if (top < H - 3 && h3(xx, 5, seed) < .45) for (let yy = top + 1; yy < top + randi(1, 3); yy++) g.set(xx, yy, fz - 1, RUST[yy % 4]);   // 철근
    if (vnoise(xx * .3, 2, seed) > .6 && h3(xx, 6, seed) < .6) for (let yy = top; yy > top - randi(2, 8) && yy > 0; yy--) g.set(xx, yy, D, VINE[(xx + yy) % 4]);   // 덩굴
  }
  ch.add(g, .3, x, y - .2, z, { seed, jitter: .08 });
}

// ================================================================ 원경 (0.25~0.4m, 그림자 안 드리움)
// 철탑 (송전탑): 다리 4개 + 가로 버팀 + 전선
function pylon(ch, x, y, z, seed) {
  const H = 64, g = grid(24, H + 4, 24), C = 0x4a4844;
  for (let k = 0; k < H; k++) {
    const t = k / H, half = 11 * (1 - t) + 2 * t;
    const a = Math.round(12 - half), b = Math.round(12 + half - 1);
    for (const [px, pz] of [[a, a], [b, a], [a, b], [b, b]]) g.set(px, k, pz, C);
    if (k % 8 === 0) for (let i = a; i <= b; i++) { g.set(i, k, a, C); g.set(i, k, b, C); g.set(a, k, i, C); g.set(b, k, i, C); }
    if (k % 8 < 8) { const i = a + Math.round((b - a) * ((k % 8) / 8)); g.set(i, k, a, C); g.set(i, k, b, C); }
  }
  for (const arm of [44, 54]) for (let i = 0; i < 24; i++) g.set(i, arm, 12, C);
  ch.add(g, .25, x - 3, y, z - 3, { seed, jitter: .05 });
}
// 무너진 고가도로: 교각 + 상판 (한 칸은 꺾여 내려앉음)
function overpass(ch, x0, x1, y, z, seed) {
  const s = .4, n = Math.round((x1 - x0) / s), g = grid(n, 26, 14), drop = randi(Math.floor(n * .3), Math.floor(n * .6)), dw = randi(14, 22);
  for (let i = 0; i < n; i++) {
    let deck = 18;
    if (i >= drop && i < drop + dw) deck = Math.round(18 - (i - drop) * 18 / dw);   // 내려앉은 상판
    for (let zz = 1; zz < 13; zz++) for (let k = 0; k < 2; k++) g.set(i, deck + k, zz, k ? CONC[(i + zz) % 4] : shadeC(CONC[1], .7));
    g.set(i, deck + 2, 1, CONC[2]); g.set(i, deck + 2, 12, CONC[2]);
    if (i % 25 === 5 && !(i >= drop && i < drop + dw)) for (let yy = 0; yy < 18; yy++) for (let zz = 4; zz < 10; zz++) g.set(i, yy, zz, CONC[3]), g.set(i + 1, yy, zz, CONC[3]), g.set(i + 2, yy, zz, shadeC(CONC[3], .8));
  }
  ch.add(g, s, x0, y, z, { seed, jitter: .06 });
}
// 굴뚝·저장탑 (사막)
function smokestack(ch, x, y, z, seed, r = 4, H = 60, bands = true) {
  const g = grid(r * 2 + 2, H, r * 2 + 2);
  cyl(g, 'y', r + 1, r + 1, r, 0, H - 1, (xx, yy, zz) => {
    let c = bands && yy > H * .55 && (yy >> 3) % 2 ? 0xa86a52 : 0xb0a490;
    if (vnoise(xx * .3 + yy * .1, zz * .3, seed) > .55) c = mixC(c, RUST[(xx + yy) % 4], .7);
    if (yy % 10 === 0) c = shadeC(c, .75);
    return c;
  });
  ch.add(g, .3, x, y, z, { seed, jitter: .06 });
}
// 격자 크레인 (사막·항구): 탑 + 운전실 + 지브
function crane(ch, x, y, z, seed, key) {
  const g = grid(70, 72, 14), C = key === 'snow' ? 0x6a4030 : 0x7a5032, C2 = shadeC(C, .75);
  for (const [lx, lz] of [[2, 2], [11, 2], [2, 11], [11, 11]]) for (let k = 0; k < 52; k++) g.set(lx, k, lz, C);
  for (let k = 0; k < 52; k += 4) { for (let i = 2; i <= 11; i++) { g.set(i, k, 2, C2); g.set(i, k, 11, C2); g.set(2, k, i, C2); g.set(11, k, i, C2); } for (let i = 0; i < 4; i++) { g.set(2 + Math.round(i * 2.3), k + i, 2, C2); g.set(2 + Math.round(i * 2.3), k + i, 11, C2); } }
  box(g, 0, 52, 0, 13, 59, 13, (xx, yy) => yy === 56 && xx % 3 ? 0x2a2a28 : shadeC(C, 1.05));   // 운전실
  for (let i = 0; i < 56; i++) { const yy = 58 + Math.round(i * .18); g.set(13 + i, yy, 5, C); g.set(13 + i, yy, 8, C); if (i % 4 === 0) for (let zz = 5; zz <= 8; zz++) g.set(13 + i, yy - 1, zz, C2); }
  for (let yy = 30; yy < 66; yy++) g.set(60, yy, 6, 0x2e2a26);   // 늘어진 줄
  box(g, 58, 26, 5, 62, 29, 8, 0x4a3a2e);
  ch.add(g, .3, x, y, z, { seed, jitter: .06 });
}
// 반쯤 가라앉은 배 (항구): 기운 선체·선교·돛대, 녹과 고드름
function sunkenShip(ch, x, z, seed) {
  const s = .3, L = 80, g = grid(L, 40, 24), tilt = .22;
  for (let i = 0; i < L; i++) {
    const deck = Math.round(14 - i * tilt), w = i > L - 14 ? Math.round(10 * (L - i) / 14) + 1 : 10;
    for (let yy = 0; yy <= deck; yy++) for (let zz = 12 - w; zz < 12 + w; zz++) {
      const shell = zz === 12 - w || zz === 11 + w || yy === deck;
      if (!shell) continue;
      let c = yy === deck ? 0x4a4440 : RUST[(i + yy) % 4];
      if (vnoise(i * .2, yy * .3, seed) > .62) c = 0x3a3634;
      if (yy === deck && h3(i, zz, seed) < .5) c = SNOW[(i + zz) % 3];
      g.set(i, yy, zz, c);
    }
    if (h3(i, 7, seed) < .35) for (let k = 1; k <= randi(1, 3); k++) g.set(i, deck - k, 12 + w, 0xb0c2ca);   // 고드름
  }
  box(g, 10, 14 - 3, 6, 24, 14 + 8, 17, (xx, yy, zz) => yy % 4 === 2 && xx % 3 && (zz === 17 || zz === 6) ? 0x1e1e1e : yy >= 14 + 7 ? SNOW[xx % 3] : mixC(0x9a9690, RUST[1], vnoise(xx * .3, yy * .3, seed) > .55 ? .7 : .1));
  line(g, 18, 22, 12, 21, 38, 12, 0x4a3a30);
  line(g, 14, 32, 12, 26, 32, 12, 0x4a3a30);
  ch.add(g, s, x, -2.2, z, { seed, jitter: .06 });
}

// ================================================================ 바닥 무늬 (걷는 길, 표면 바로 위 얇은 판)
// 핏자국은 표면 바로 아래를 읽으므로 0.02m 이하로 얇게
function groundDecals(ch, plan, isPit) {
  const { key, L, seed } = plan, top = FACES[2];
  const q = (x, z, w, d, c, y = .006) => { if (isPit(x + w / 2, z + d / 2)) return; ch.mb(x, x + w, z).quad(top, x, y - 1, z, w, 1, d, rgb(c)); };
  const E = BIOME_ENV[key];
  // 1) 판 이음 줄 (콘크리트 판)
  if (E.slab) {
    for (let x = -12; x < L + 14; x += E.slab) for (let z = -4; z < 5; z += .25) if (h3(x * 7, z * 9, seed) < .85) q(x, z, .06, .25, E.joint);
    for (let x = -12; x < L + 14; x += .5) if (h3(x * 3, 0, seed) < .8) q(x, .45, .5, .05, E.joint);
  }
  // 2) 바랜 차선
  if (E.lane) for (let x = -12; x < L + 14; x += 4) if (h3(x, 2, seed) < .8) q(x, 1.5, 2, .12, E.lane, .008);
  // 3) 얼룩·모래·눈 패치: 0.25m 격자, 노이즈로 덩어리지게
  const c = .125;   // 얼룩 격자 (작을수록 가장자리가 부드러움). 같은 색이 x로 이어지면 한 장으로 합침
  for (let z = -5; z < 7.5; z += c) {
    let run = null;
    const flush = () => { if (run) q(run.x0, z, run.x1 - run.x0, c, run.col, run.y); run = null; };
    for (let x = -12; x < L + 14; x += c) {
      const n = vnoise(x * E.patchF, z * E.patchF * 1.3, seed + 3) * .82 + vnoise(x * 1.2, z * 1.2, seed + 4) * .18;
      const edge = z < -4 ? E.edgeBoost * Math.min(1, -4 - z + .3) : z > 4.2 ? E.edgeBoost * Math.min(1, (z - 4.2) * .8) : 0;
      let col = null, y = .01;
      if (n + edge > E.patchT) col = E.patch[(vnoise(x * 3, z * 3, 5) * E.patch.length) | 0];
      else if (E.patch2 && vnoise(x * .3, z * .4, seed + 9) * .85 + vnoise(x * 2, z * 2, seed + 2) * .15 > E.patch2T) { col = E.patch2[(vnoise(x * 3, z * 3, 6) * E.patch2.length) | 0]; y = .009; }
      if (run && (col !== run.col || run.x1 - run.x0 >= 2 || isPit(x, z + c / 2))) flush();
      if (col !== null && !isPit(x + c / 2, z + c / 2)) { if (!run) run = { x0: x, x1: x + c, col, y }; else run.x1 = x + c; }
    }
    flush();
  }
  // 4) 균열: 방향이 제멋대로 꺾이고 갈라지는 줄 (초원은 틈에 풀이 남)
  const crack = (x, z, ang, steps, depth) => {
    for (let i = 0; i < steps; i++) {
      ang += rand(-.6, .6);
      const st = rand(.1, .22), nx = x + Math.cos(ang) * st, nz = Math.max(-4.6, Math.min(5, z + Math.sin(ang) * st));
      q(Math.min(x, nx), Math.min(z, nz), Math.abs(nx - x) + .045, Math.abs(nz - z) + .045, E.crack, .012);
      if (E.crackGrass && h3(x * 9, z * 9, seed) < E.crackGrass && !isPit(x, z)) grassClump(ch, x, 0, z, (x * 13) | 0, randi(1, 2), randi(3, 5));
      if (depth < 2 && Math.random() < .12) crack(nx, nz, ang + rand(-1.4, 1.4), (steps - i) >> 1, depth + 1);
      x = nx; z = nz;
    }
  };
  for (let n = 0; n < L * (E.cracks ?? .3); n++) crack(rand(-10, L + 12), rand(-4, 4.6), rand(0, Math.PI * 2), randi(8, 22), 0);
  // 5) [biomevis] 바퀴 자국 (사막: 모래가 눌린 두 줄 / 항구: 진창 두 줄) — 트럭이 지나간 흔적, 무늬 마디가 끊어짐
  const T = BIOMES[key].vis?.tracks;
  if (T) for (let k = 0; k < L * T.per10m / 10; k++) {
    let x = rand(-10, L + 6); const len = rand(T.len[0], T.len[1]), z0 = rand(-3.4, 3.6), amp = rand(.3, 1.1), fr = rand(.08, .2), ph = rand(0, 6.3);
    for (let t = 0; t < len; t += .125) {
      const zc = Math.max(-3.9, Math.min(4.2, z0 + Math.sin((x + t) * fr + ph) * amp));
      if ((t * 8 | 0) % T.tread === T.tread - 1) continue;                       // 바퀴 무늬 마디
      for (const off of [-T.gauge / 2, T.gauge / 2]) if (h3((x + t) * 8, off * 9, seed) < T.keep) q(x + t, zc + off - T.w / 2, .13, T.w, T.col[(h3((x + t) * 3, off, seed) * T.col.length) | 0], .011);
    }
  }
  // 6) [biomevis] 발자국 (항구: 눈 위에 누군가 걸어간 줄) — 왼발·오른발이 번갈아 비켜남
  const P = BIOMES[key].vis?.prints;
  if (P) for (let k = 0; k < L * P.per10m / 10; k++) {
    let x = rand(-10, L + 10), z = rand(-3.6, 4), a = rand(-.5, .5) + (Math.random() < .5 ? 0 : Math.PI);
    for (let i = 0, n = randi(8, 22); i < n; i++) {
      a += rand(-.25, .25); x += Math.cos(a) * P.step; z = Math.max(-4, Math.min(4.4, z + Math.sin(a) * P.step));
      const side = i % 2 ? 1 : -1, px = x - Math.sin(a) * side * .09, pz = z + Math.cos(a) * side * .09;
      q(px - .06, pz - .05, .14, .1, P.col, .0115);
    }
  }
}
// 길 위 작은 풀 포기 (균열 사이) / 모래 둔덕 / 눈 더미: 0.1m 복셀
// [biomevis] 초원은 누런 마른 풀(짚빛)을 섞고, 사막·항구는 바람에 쌓인 더미(drift)를 길 가장자리에 크게
function groundBits(ch, plan, isPit) {
  const { key, L } = plan, V = BIOMES[key].vis;
  for (let n = 0; n < L * (key === 'plains' ? 3.4 : 1.2); n++) {
    const x = rand(-12, L + 14), edge = Math.random() < .55, z = edge ? (Math.random() < .5 ? rand(-5, -4.2) : rand(4.7, 7)) : rand(-4, 4.6);
    if (isPit(x, z)) continue;
    if (key === 'plains') { if (edge) { const pal = Math.random() < V.strawMix ? V.straw : DRY; grassClump(ch, x, 0, z, n, randi(3, 6), randi(5, 10), F, pal); if (Math.random() < .6) grassClump(ch, x + rand(-.6, .6), 0, z + rand(-.3, .3), n + 1, randi(2, 4), randi(4, 8), F, pal); } }
    else {
      if (!edge) continue;
      const front = z > 0, D = V.drift;
      if (isPit(x + D.w[1] / 2, z) || isPit(x - D.w[1] / 2, z)) continue;
      drift(ch, x, front ? Math.max(z, 5) : z, rand(D.w[0], D.w[1]), rand(D.d[0], D.d[1]), front ? D.hFront : rand(D.h[0], D.h[1]), key, n);
      if (key === 'desert' && Math.random() < V.scrubP) grassClump(ch, x + rand(-.4, .4), 0, z + rand(-.2, .2), n + 3, randi(2, 3), randi(3, 6), F, V.scrub);   // 모래에 박힌 마른 덤불
    }
  }
  litter(ch, plan, isPit);
}

// ================================================================ 구획별 배경 채우기
function fillPlains(near, far, plan) {
  const { lots, L, hillH } = plan, groundH = hillH, V = BIOMES.plains.vis;
  for (const lot of lots) {
    const s = lot.seed;
    if (lot.type === 'apt') apartment(near, lot, false);
    else if (lot.type === 'lowruin') apartment(near, lot, true);
    else {
      fenceRun(near, lot.x0, lot.x1, -6.6, 'plains', s);
      const r = h3(s, 0, 0);
      if (r < .35) rustCar(near, lot.x0 + rand(1, lot.x1 - lot.x0 - 5), rand(-9.5, -8), s);
      else if (r < .6) billboard(near, lot.x0 + rand(0, lot.x1 - lot.x0 - 6), rand(-11, -9.5), s);
      if (h3(s, 1, 0) < .55) jersey(near, lot.x0 + rand(.5, 3), -6.0 + rand(-.2, .2), s, true);
      for (let i = 0; i < 3; i++) bush(near, rand(lot.x0, lot.x1), 0, rand(-11, -7.5), s + i);
      if (h3(s, 2, 0) < .7) deadTree(near, rand(lot.x0 + 1, lot.x1 - 1), 0, rand(-12, -9), s);
      for (let i = 0; i < 8; i++) grassClump(near, rand(lot.x0, lot.x1), 0, rand(-11, -6.9), s + i, randi(3, 5), randi(5, 9));
      for (let i = 0; i < V.fieldStraw; i++) grassClump(near, rand(lot.x0, lot.x1), 0, rand(-11, -6.9), s + 60 + i, randi(3, 5), randi(8, 12), F, V.straw);   // [biomevis] 키 큰 누런 풀밭
    }
    for (let i = 0; i < 5; i++) grassClump(near, rand(lot.x0, lot.x1), 0, rand(-6.1, -5.1), s + 40 + i, randi(2, 4), randi(4, 8), F, h3(s, i, 3) < V.strawMix ? V.straw : DRY);
  }
  // 언덕: 덤불·마른 나무·작은 폐허
  for (let n = 0; n < L * .7; n++) { const x = rand(-14, L + 16), z = rand(-22, -11.5); grassClump(far, x, groundH(x, z), z, n, randi(2, 4), randi(3, 5), B, Math.random() < V.strawMix ? V.straw : DRY); }
  for (let x = -14; x < L + 16; x += rand(2, 5)) { const z = rand(-24, -12), y = groundH(x, z); if (Math.random() < .2) deadTree(far, x, y, z, x | 0, B * .75); else bush(far, x, y, z, x | 0, rand(3, 6), B); }
  for (let x = rand(-14, 0); x < L + 16; x += rand(9, 18)) { const z = rand(-21, -13); farRuin(far, x, groundH(x + 3, z + 2), z, x | 0); }
  for (let n = 0; n < L * .5; n++) { const x = rand(-14, L + 16), z = rand(-11.5, -9); bush(near, x, 0, z, n + 500, rand(4, 8)); }
  for (let x = rand(-10, 10); x < L + 16; x += rand(24, 36)) { const z = rand(-24, -19); pylon(far, x, groundH(x, z), z, x | 0); }
  for (let x = rand(0, 20); x < L + 10; x += rand(40, 60)) overpass(far, x, x + rand(24, 34), Math.max(0, groundH(x + 12, -26) - 1), -30, x | 0);
}
function fillDesert(near, far, plan) {
  const { lots, L } = plan, V = BIOMES.desert.vis;
  for (const lot of lots) {
    const s = lot.seed;
    if (lot.type === 'warehouse') { warehouse(near, lot, 'desert'); continue; }
    fenceRun(near, lot.x0, lot.x1, -6.7, 'desert', s);
    // 배관 선반: 굵은 관 2줄 + 받침 + 녹슨 통로
    if (h3(s, 3, 0) < .6) {
      const n = Math.round((lot.x1 - lot.x0) / B), g = grid(n, 24, 10);
      cyl(g, 'x', 3, 13, 2.6, 0, n - 1, (xx, y) => xx % 20 < 2 ? shadeC(RUST[2], .8) : vnoise(xx * .1, y * .3, s) > .5 ? RUST[(xx >> 2) % 4] : 0x7a6a52);
      cyl(g, 'x', 7, 15, 1.6, 0, n - 1, (xx) => RUST[(xx >> 3) % 4]);
      for (let xx = 2; xx < n; xx += 20) for (let y = 0; y < 18; y++) { g.set(xx, y, 0, 0x4a3e34); g.set(xx, y, 9, 0x4a3e34); if (y % 6 === 0) for (let zz = 0; zz < 10; zz++) g.set(xx, y, zz, 0x4a3e34); }
      for (let xx = 0; xx < n; xx++) for (let zz = 0; zz < 10; zz++) { g.set(xx, 18, zz, (xx + zz) % 2 ? 0x3a342e : 0x4e463c); if (zz === 0 || zz === 9) { g.set(xx, 22, zz, 0x8a7a44); if (xx % 5 === 0) for (let y = 19; y < 22; y++) g.set(xx, y, zz, 0x8a7a44); } }
      near.add(g, B, lot.x0, 0, -10.5, { seed: s });
    }
    if (h3(s, 4, 0) < .5) container(near, lot.x0 + rand(0, Math.max(0, lot.x1 - lot.x0 - 6)), 0, -12.6, 'desert', s);
    for (let i = 0; i < 2; i++) drumCluster(near, rand(lot.x0, lot.x1 - 2), rand(-8.2, -7.2), 'desert', s + i * 9);
    for (let i = 0; i < 4; i++) grassClump(near, rand(lot.x0, lot.x1), 0, rand(-9, -6), s + i, 2, 4, F, V.scrub);
    for (let i = 0; i < V.fenceDrifts; i++) drift(near, rand(lot.x0 + 1, lot.x1 - 1), rand(-6.5, -5.9), rand(1.6, 3.6), rand(.8, 1.4), rand(.3, .6), 'desert', s + 70 + i);   // [biomevis] 철망 밑에 쌓인 모래
  }
  for (let x = rand(-8, 6); x < L + 16; x += rand(14, 24)) smokestack(far, x, 0, rand(-21, -16), x | 0, randi(3, 5), randi(50, 70), Math.random() < .7);
  for (let x = rand(0, 14); x < L + 16; x += rand(30, 45)) smokestack(far, x, 0, rand(-17, -15), x | 0, 7, 26, false);   // 저장탑
  for (let x = rand(10, 30); x < L + 16; x += rand(45, 65)) crane(far, x, 0, rand(-22, -18), x | 0, 'desert');
  // 컨베이어: 땅에서 비스듬히 올라가는 철골 통로
  for (let x = rand(5, 25); x < L; x += rand(40, 60)) {
    const n = 60, g = grid(n, 34, 6);
    for (let i = 0; i < n; i++) { const y = Math.round(i * .5); for (let zz = 0; zz < 6; zz++) g.set(i, y + 2, zz, (i + zz) % 3 ? 0x5a4a3a : 0x3a3430); g.set(i, y + 4, 0, RUST[i % 4]); g.set(i, y + 4, 5, RUST[i % 4]); if (i % 10 === 0) for (let yy = 0; yy < y + 2; yy++) { g.set(i, yy, 1, 0x4a3e34); g.set(i, yy, 4, 0x4a3e34); } }
    far.add(g, .3, x, 0, -14, { seed: x | 0 });
  }
}
// ================================================================ [harbor] 탁 트인 만 (기준: docs/art/ref_frozen_harbor_start.webp)
// 모두 near 청크에 넣음: 그래픽카드 없는 가벼운 화면(원경 생략)에서도 바다·배·얼음이 보이게
const HV = 0.25;   // 배·부두 건물 복셀 (m)
// 윗면·앞면·옆면만 있는 상자 (물 위 얼음판용 — 뒤·아랫면은 카메라에서 안 보임)
function slab(mb, x, y, z, w, h, d, top, side, sideL = side) {
  mb.quad(FACES[2], x, y, z, w, h, d, top);
  if (h > .001) { mb.quad(FACES[4], x, y, z, w, h, d, side); mb.quad(FACES[1], x, y, z, w, h, d, sideL); mb.quad(FACES[0], x, y, z, w, h, d, sideL); }
}
// 떠다니는 얼음판: 0.25m 칸으로 울퉁불퉁한 덩어리 → 줄마다 이어진 칸을 한 상자로
function floe(ch, cx, cz, w, d, seed, clip) {
  const n = Math.ceil(w / HV), m = Math.ceil(d / HV), x0 = cx - w / 2, z0 = cz - d / 2, wy = BIOME_ENV.snow.waterY;
  const th = rand(.12, .3), mb = ch.mb(x0, x0 + w, z0);
  const side = rgb(HARBOR.floeSide[0]), sideL = rgb(HARBOR.floeSide[1]);
  for (let j = 0; j < m; j++) {
    let run = -1;
    const top = rgb(HARBOR.floeTop[(h3(j, 3, seed) * 3) | 0]);
    for (let i = 0; i <= n; i++) {
      const u = (i + .5) / n * 2 - 1, v = (j + .5) / m * 2 - 1, r = u * u + v * v, nz = vnoise(i * .45, j * .45, seed) * .75;
      const inside = i < n && r < .55 + nz && !(clip && clip(x0 + (i + .5) * HV, z0 + (j + .5) * HV));
      if (inside && run < 0) run = i;
      if (!inside && run >= 0) { slab(mb, x0 + run * HV, wy - .05, z0 + j * HV, (i - run) * HV, th, HV, top, side, sideL); run = -1; }
    }
  }
}
// 물빛 얼룩 (짙은 물길·살얼음) + 살얼음 금: 물 위에 얇게
function bayWater(ch, b, clip) {
  const wy = BIOME_ENV.snow.waterY, c = .5;
  for (let z = -36; z < -7; z += c) {
    let run = null;
    const flush = () => { if (run) ch.mb(run.x0, run.x1, z).quad(FACES[2], run.x0, wy - 1 + .004, z, run.x1 - run.x0, 1, c, rgb(run.col)); run = null; };
    for (let x = b.pierA; x < b.pierB; x += c) {
      const n = vnoise(x * .18, z * .25, b.x0 * 7 + 3);
      const col = n < .3 ? HARBOR.waterDark : n > .66 ? HARBOR.waterLight : null;
      if (run && (col !== run.col || run.x1 - run.x0 >= 4 || clip(x, z))) flush();
      if (col !== null && !clip(x, z)) { if (!run) run = { x0: x, x1: x + c, col }; else run.x1 = x + c; }
    }
    flush();
  }
  // 살얼음 금: 이리저리 꺾이는 가는 흰 줄
  for (let k = 0; k < 14; k++) {
    let x = rand(b.pierA + 1, b.pierB - 1), z = rand(-30, -9), a = rand(0, 6.3);
    for (let i = 0, n = randi(10, 24); i < n; i++) {
      a += rand(-.7, .7); const nx = x + Math.cos(a) * .3, nz = z + Math.sin(a) * .3;
      if (nx < b.pierA || nx > b.pierB || nz > -7.2 || clip(nx, nz)) break;
      ch.mb(x, nx, z).quad(FACES[2], Math.min(x, nx), wy - 1 + .008, Math.min(z, nz), Math.abs(nx - x) + .05, 1, Math.abs(nz - z) + .05, rgb(HARBOR.iceLine));
      x = nx; z = nz;
    }
  }
}
// 쇄빙선: 붉은 물띠·회색 선체·둥근 창·흰 선교 3층·굴뚝·돛대·앞 갑판 해치. 배 좌표(뱃머리 +x)로 칠한 뒤 비스듬히 돌려 놓음
// (cx, cz) = 배 가운데, (ux, uz) = 뱃머리 방향 단위 벡터 (기준 그림처럼 뱃머리가 카메라·만 가운데 쪽을 향해 비스듬히)
const SHIP_LEN = 46 * 0.25, SHIP_BEAM = 18 * 0.25;
function icebreaker(ch, cx, cz, seed, ux, uz) {
  const L = 46, W = 18, Hh = 8, g = grid(L, 44, W), H = HARBOR;
  const S = (k, y, xx, c) => g.set(k, y, xx, c);
  const B = (k0, k1, x0, x1, y0, y1, f) => { for (let k = k0; k <= k1; k++) for (let y = y0; y <= y1; y++) for (let xx = x0; xx <= x1; xx++) { const c = typeof f === 'function' ? f(k, y, xx) : f; if (c !== -2) S(k, y, xx, c); } };
  const hw = k => k < L - 14 ? 9 : 9 * Math.sqrt(Math.max(0, 1 - ((k - (L - 14)) / 14.5) ** 2));   // 뱃머리는 둥글게 좁아짐
  const dk = k => Hh + (k > L - 12 ? Math.round((k - (L - 12)) * .3) : 0);                          // 뱃머리 쪽이 살짝 들림
  for (let k = 0; k < L; k++) {
    const r = Math.max(k === 0 ? 8 : 0, hw(k)), top = dk(k);
    for (let xx = 0; xx < W; xx++) {
      const dx = Math.abs(xx + .5 - 9); if (dx > r) continue;
      for (let y = 0; y <= top; y++) {
        let c = y <= 2 ? H.shipRed : y === top ? 0x56534e : H.shipHull;
        if (y > 2 && y < top - 1 && vnoise(k * .25, y * .6, seed) > .72) c = mixC(c, RUST[(k + y) % 4], .45);   // 녹 줄기
        if (y === top - 1 && y > 2) c = shadeC(H.shipHull, 1.3);                                                // 갑판 테두리 띠
        if (y === 5 && k % 4 === 1 && k > 3 && k < L - 8 && dx > r - 1) c = 0x1e2226;                          // 둥근 창
        if (y === top && vnoise(xx * .3, k * .3, seed + 1) > .42) c = SNOW[(xx + k) % 3];
        S(k, y, xx, c);
      }
      if (dx > r - 1.2 && (k + xx) % 2 === 0) S(k, top + 1, xx, H.shipWhite);   // 난간
    }
  }
  // 선교 3층 (뒤쪽): 창 줄은 앞(+z)·옆으로
  const deck = Hh + 1;
  const tier = (k0, k1, x0, x1, y0, y1, winRow) => B(k0, k1, x0, x1, y0, y1, (k, y, xx) => {
    if (y === y1) return vnoise(xx * .4, k * .4, seed + 2) > .3 ? SNOW[(xx + k) % 3] : 0x8e908e;
    if (winRow && (y - y0) % 3 === 1 && (xx === x0 || xx === x1 || k === k0 || k === k1) && (k + xx) % 3 !== 0) return 0x22282c;
    return y === y0 ? shadeC(H.shipWhite, .8) : H.shipWhite;
  });
  tier(4, 19, 2, 15, deck, deck + 4, true);
  tier(6, 17, 3, 14, deck + 5, deck + 7, true);
  tier(10, 17, 1, 16, deck + 8, deck + 10, false);
  for (let xx = 2; xx <= 15; xx++) if (xx % 2) S(17, deck + 9, xx, 0x22282c);        // 선교 앞 창 (뱃머리 쪽)
  for (let k = 10; k <= 17; k++) if (k % 2) { S(k, deck + 9, 16, 0x22282c); S(k, deck + 9, 1, 0x22282c); }   // 선교 옆 창
  B(6, 9, 7, 10, deck + 8, deck + 14, (k, y) => y >= deck + 12 ? (y === deck + 14 ? 0x2a2a2a : H.shipRed) : 0x3e4044);   // 굴뚝
  for (let y = deck + 11; y < 44; y++) S(15, y, 8, 0x3a3a38);                        // 돛대 + 활대·레이더
  for (let xx = 4; xx <= 12; xx++) S(15, deck + 21, xx, 0x3a3a38);
  B(14, 16, 7, 9, deck + 15, deck + 16, 0x5a5a58);
  // 앞 갑판: 해치 둘 + 짐, 뒤 갑판 짐
  for (const k0 of [24, 31]) B(k0, k0 + 4, 4, 13, deck, deck + 1, (k, y, xx) => y === deck + 1 && vnoise(xx * .5, k * .5, seed + 3) > .35 ? SNOW[(xx + k) % 3] : 0x4e5650);
  B(37, 38, 6, 7, deck, deck + 1, WOOD[1]); B(1, 2, 3, 5, deck, deck + 1, WOOD[0]); B(1, 2, 11, 13, deck, deck + 1, WOOD[2]);
  // 비스듬히 돌리기: 월드 칸 가운데를 배 좌표로 되돌려 가장 가까운 칸을 가져옴
  const vx = -uz, vz = ux, R = Math.ceil(Math.hypot(L, W) / 2) + 1, N = R * 2, out = grid(N, g.h, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const px = i + .5 - R, pz = j + .5 - R, k = Math.floor(px * ux + pz * uz + L / 2), xx = Math.floor(px * vx + pz * vz + W / 2);
    if (k < 0 || k >= L || xx < 0 || xx >= W) continue;
    for (let y = 0; y < g.h; y++) { const c = g.get(k, y, xx); if (c >= 0) out.set(i, y, j, c); }
  }
  emitTurned(ch, out, g, HV, cx - R * HV, BIOME_ENV.snow.waterY - .5, cz - R * HV, R, ux, uz, seed);
}
// 비스듬히 돌린 복셀 그리기: 계단진 옆면을 배 표면 방향(배 좌표에서 비어 있는 이웃 쪽)의 법선으로 칠해
// +x·+z 면이 번갈아 밝고 어두운 줄무늬가 생기지 않게 함 (옆면은 틈새 그늘 없음). 뒷면·아랫면은 emitGrid처럼 뺌
function emitTurned(ch, g, src, s, ox, oy, oz, R, ux, uz, seed) {
  const vx = -uz, vz = ux, L = src.w, W = src.d, mb = ch.at(ox + g.w * s / 2).mb, faceCache = new Map();
  const loc = (i, j) => { const px = i + .5 - R, pz = j + .5 - R; return [Math.floor(px * ux + pz * uz + L / 2), Math.floor(px * vx + pz * vz + W / 2)]; };
  const AX = [[1, 0, ux, uz], [-1, 0, -ux, -uz], [0, 1, vx, vz], [0, -1, -vx, -vz]];   // 배 좌표 이웃 (dk, dxx) → 월드 법선
  let n = 0;
  for (let j = 0; j < g.d; j++) for (let i = 0; i < g.w; i++) {
    const [k, xx] = loc(i, j);
    for (let y = 0; y < g.h; y++) {
      const c = g.get(i, y, j); if (c < 0) continue;
      const kk = 1 - .04 + h3(i + seed, y, j - seed) * .08, b = rgb(c), col = [Math.min(1, b[0] * kk), Math.min(1, b[1] * kk), Math.min(1, b[2] * kk)];
      for (let fi = 0; fi < 5; fi++) {
        const f = FACES[fi];
        if (fi === 3 || g.get(i + f.n[0], y + f.n[1], j + f.n[2]) >= 0) continue;   // 아랫면 생략
        if (f.n[1] !== 0) { mb.quad(f, ox + i * s, oy + y * s, oz + j * s, s, s, s, col); n++; continue; }
        let nx = 0, nz = 0;
        for (const [dk, dx, wx, wz] of AX) if (src.get(k + dk, y, xx + dx) < 0 && wx * f.n[0] + wz * f.n[2] > .01) { nx += wx; nz += wz; }
        if (!nx && !nz) { nx = f.n[0]; nz = f.n[2]; }
        const ln = Math.hypot(nx, nz); nx /= ln; nz /= ln;
        if (nz < -.2) continue;                                                  // 카메라 반대쪽 표면
        const key = fi * 1000 + Math.round(nx * 20) * 41 + Math.round(nz * 20);
        let tf = faceCache.get(key); if (!tf) { tf = { n: [nx, 0, nz], c: f.c }; faceCache.set(key, tf); }
        mb.quad(tf, ox + i * s, oy + y * s, oz + j * s, s, s, s, col); n++;
      }
    }
  }
  const c = ch.at(ox + g.w * s / 2); c.x0 = Math.min(c.x0, ox); c.x1 = Math.max(c.x1, ox + g.w * s); c.zMin = Math.min(c.zMin, oz); ch.faces += n;
}
// 작은 화물선 (옆모습, 뱃머리 dir 쪽): 붉은 잿빛 선체·뒤쪽 흰 조타실·짐칸
function coaster(ch, x, z, seed, dir) {
  const L = 36, W = 12, g = grid(L, 30, W), H = HARBOR;
  for (let i = 0; i < L; i++) {
    const k = dir > 0 ? i : L - 1 - i, taper = k > L - 8 ? Math.round((k - (L - 8)) * .7) : 0, top = 6 + (k > L - 6 ? 1 : 0);
    for (let zz = taper; zz < W - taper; zz++) for (let y = 0; y <= top; y++) g.set(i, y, zz, y <= 1 ? H.shipRed : y === top ? (vnoise(i * .3, zz * .3, seed) > .4 ? SNOW[(i + zz) % 3] : 0x4e4a46) : (y === top - 1 ? 0x6a5a54 : 0x5a4a46));
  }
  const ax = dir > 0 ? 2 : L - 11;                       // 조타실 (뒤쪽)
  box(g, ax, 7, 2, ax + 8, 13, 9, (xx, y, zz) => y === 13 ? SNOW[(xx + zz) % 3] : y === 11 && (xx + zz) % 2 ? 0x22282c : H.shipWhite);
  box(g, ax + 2, 14, 4, ax + 4, 18, 6, 0x3e4044);
  const mx = dir > 0 ? 22 : L - 23; for (let y = 7; y < 30; y++) g.set(mx, y, 6, 0x3a3a38);
  for (let i = 0; i < 2; i++) box(g, (dir > 0 ? 12 : 10) + i * 8, 7, 3, (dir > 0 ? 17 : 15) + i * 8, 8, 8, (xx, y, zz) => y === 8 ? SNOW[(xx + zz) % 3] : 0x4e5650);   // 짐칸 해치
  ch.add(g, HV, x, BIOME_ENV.snow.waterY - .3, z, { seed, jitter: .08 });
}
// 부두 창고·사무실 (눈 덮인 지붕·고드름·어두운 창·문)
function dockHouse(ch, x, z, w, d, h, seed) {
  const W = Math.round(w / HV), D = Math.round(d / HV), Hn = Math.round(h / HV), g = grid(W + 2, Hn + 3, D + 2), base = HARBOR.house[(h3(seed, 1, 1) * HARBOR.house.length) | 0];
  const door = randi(2, Math.max(2, W - 6));
  box(g, 1, 0, 1, W, Hn - 1, D, (xx, y, zz) => {
    if (zz === D && y < 7 && xx >= door && xx < door + 4) return y === 6 ? 0x3a3632 : 0x2e2c2a;                            // 문
    if ((zz === D || xx === 1 || xx === W) && y >= 4 && y < Hn - 2 && (y - 4) % 5 < 2 && (xx + zz) % 5 > 1 && (xx + zz) % 5 < 4) return h3(xx, y, seed) < .2 ? 0x4a5256 : 0x23292c;   // 창
    let c = y === 0 ? shadeC(base, .7) : (xx + y * 3) % 11 === 0 ? shadeC(base, .88) : base;
    if (vnoise(xx * .2, y * .25, seed) > .66) c = mixC(c, RUST[(xx + y) % 4], .45);
    return c;
  });
  box(g, 0, Hn, 0, W + 1, Hn + 1, D + 1, (xx, y, zz) => y === Hn ? 0x55524e : SNOW[(xx + zz) % 3]);                     // 눈 지붕 (처마)
  for (let xx = 0; xx < W + 2; xx++) if (h3(xx, 2, seed) < .45) for (let k = 1, n = randi(1, 3); k <= n; k++) g.set(xx, Hn - k, D + 1, 0xb4c2c8);   // 고드름
  for (let xx = 0; xx < W + 2; xx++) { const hh = Math.floor(vnoise(xx * .3, 1, seed) * 3); for (let y = 0; y < hh; y++) g.set(xx, y, D + 1, SNOW[(xx + y) % 3]); }   // 벽 밑 눈 더미
  ch.add(g, HV, x - HV, 0, z - HV, { seed, jitter: .08 });
}
// 부두 가로등 (어두운 기둥 + 등갓). dir: 등갓이 뻗는 쪽
function dockLamp(ch, x, z, seed, dir) {
  const g = grid(8, 34, 3);
  for (let y = 0; y < 32; y++) g.set(3, y, 1, y < 2 ? 0x2a2a28 : 0x3a3a38);
  for (let i = 0; i < 4; i++) g.set(3 + i * dir, 32, 1, 0x3a3a38);
  box(g, dir > 0 ? 5 : 0, 30, 0, dir > 0 ? 7 : 2, 31, 2, (xx, y) => y === 31 ? SNOW[xx % 3] : 0x8a8676);
  ch.add(g, F, x - .3, 0, z - .1, { seed });
}
// 쌍다리 항만 크레인 (0.3m): 문 모양 다리 둘 + 기계실 + 바다 쪽으로 뻗은 지브. dir: 지브 방향 (+1 오른쪽)
function harborCrane(ch, x, z, seed, dir) {
  const g = grid(44, 48, 12), C = 0x8a8a84, C2 = 0x6a6a66, X = i => dir > 0 ? i : 43 - i;
  for (const lz of [1, 10]) for (let y = 0; y < 24; y++) { const sp = Math.round((24 - y) * .2); g.set(X(2 + sp), y, lz, C); g.set(X(14 - sp), y, lz, C); if (y % 6 === 0) for (let i = 2 + sp; i <= 14 - sp; i++) g.set(X(i), y, lz, C2); }
  for (let zz = 1; zz <= 10; zz++) { g.set(X(8), 24, zz, C2); g.set(X(4), 12, zz, C2); g.set(X(12), 12, zz, C2); }
  box(g, Math.min(X(4), X(13)), 24, 2, Math.max(X(4), X(13)), 30, 9, (xx, y, zz) => y === 30 ? SNOW[(xx + zz) % 3] : y === 27 && (xx + zz) % 3 === 0 ? 0x23292c : 0x9a948a);   // 기계실
  for (let i = 0; i < 30; i++) { const y = 27 + Math.round(i * .62); g.set(X(13 + i), y, 4, C); g.set(X(13 + i), y, 7, C); if (i % 3 === 0) for (let zz = 4; zz <= 7; zz++) g.set(X(13 + i), y - 1, zz, C2); }   // 지브
  for (let y = 14; y < 45; y++) g.set(X(42), y, 5, 0x2e2a26);
  box(g, Math.min(X(41), X(43)), 12, 4, Math.max(X(41), X(43)), 14, 7, 0x4a3a2e);
  ch.add(g, .3, x, 0, z, { seed, jitter: .06 });
}
// 밧줄 사리 (0.1m)
function ropeCoil(ch, x, z, seed) {
  const g = grid(8, 3, 8);
  for (let y = 0; y < 3; y++) for (let xx = 0; xx < 8; xx++) for (let zz = 0; zz < 8; zz++) { const d = Math.hypot(xx + .5 - 4, zz + .5 - 4); if (d < 4 - y * .5 && d > 1.6) g.set(xx, y, zz, (xx + zz + y) % 3 ? 0x8a7a5a : 0x76684c); }
  ch.add(g, F, x - .4, 0, z - .4, { seed });
}
// 만 하나 채우기: 물빛·쇄빙선·작은 화물선·얼음판·물가 말뚝과 사슬·양옆 부두(건물·가로등·말뚝·크레인)
function bayScene(near, plan, lot) {
  const b = lot.bay, s = lot.seed;
  // 쇄빙선: 쇄빙선 쪽 부두 곁에 비스듬히 (고물은 부두 뒤쪽, 뱃머리는 물가 말뚝 앞까지 만 가운데로) — 길이 11.5m, 폭 4.5m
  const ux = -b.ship * HARBOR.shipAngle[0], uz = HARBOR.shipAngle[1];
  const shipCX = (b.ship < 0 ? b.pierA : b.pierB) + ux * SHIP_LEN / 2 - b.ship * HARBOR.shipGap, shipCZ = HARBOR.shipBowZ - uz * SHIP_LEN / 2;
  const tugX = b.ship < 0 ? b.pierB - 10.5 : b.pierA + 1.5, tugZ = -29;
  const inShip = (x, z) => { const px = x - shipCX, pz = z - shipCZ; return Math.abs(px * ux + pz * uz) < SHIP_LEN / 2 + .3 && Math.abs(-px * uz + pz * ux) < SHIP_BEAM / 2 + .3; };
  const inTug = (x, z) => x > tugX - .4 && x < tugX + 9.4 && z > tugZ - .3 && z < tugZ + 3.3;
  const clip = (x, z) => x < b.pierA + .05 || x > b.pierB - .05 || z > -7.05 || inShip(x, z) || inTug(x, z);
  bayWater(near, b, (x, z) => inShip(x, z));
  icebreaker(near, shipCX, shipCZ, s, ux, uz);
  coaster(near, tugX, tugZ, s + 5, b.ship < 0 ? -1 : 1);
  // 얼음판: 큰 판은 가운데·뒤쪽, 부두 벽과 뱃전에는 부서진 얼음 조각이 몰림
  for (let i = 0; i < HARBOR.floes; i++) {
    const w = rand(1.2, 4.2), d = rand(.8, 2.6), cx = rand(b.pierA + 1, b.pierB - 1), cz = rand(-33, -8.5);
    if (inShip(cx, cz) || inTug(cx, cz)) continue;
    floe(near, cx, cz, w, d, s + i * 13, clip);
  }
  for (let i = 0; i < 30; i++) {
    const along = Math.random() < .5, cx = along ? rand(b.pierA + .3, b.pierB - .3) : (Math.random() < .5 ? b.pierA + rand(.3, 1) : b.pierB - rand(.3, 1)), cz = along ? rand(-8.4, -7.3) : rand(-30, -8);
    if (inShip(cx, cz)) continue;
    floe(near, cx, cz, rand(.4, 1.2), rand(.3, .8), s + 300 + i, clip);
  }
  // 물가 말뚝 + 늘어진 사슬 (뒤 가장자리), 부두 끝에 팔레트·드럼통·밧줄
  const xs = []; for (let x = b.pierA + .8; x < b.pierB - .5; x += rand(2.6, 3.2)) { xs.push(x); bollard(near, x, -6.6, s + xs.length); }
  for (let i = 0; i + 1 < xs.length; i++) chainBetween(near, xs[i] + .2, xs[i + 1] - .2, -6.55, 0.05, s + i, 0x3a302a);
  for (const x of xs) drift(near, x + rand(-.3, .2), -6.25, rand(.7, 1.3), rand(.4, .6), rand(.15, .28), 'snow', s + (x * 7 | 0));   // [biomevis] 말뚝 밑동에 쌓인 눈
  pallets(near, b.pierA - rand(1.6, 3), -6.5, 'snow', s + 21, randi(3, 6));
  drumCluster(near, b.pierB + rand(.5, 2), -6.2, 'snow', s + 22);
  ropeCoil(near, b.pierA + rand(1.5, 4), -6.15, s + 23);
  // 양옆 부두: 물 쪽 가장자리 말뚝·가로등, 건물 줄, 쇄빙선 쪽 부두 뒤에 크레인
  const pier = (xa, xb, depth, side, crane) => {   // side: 바다가 있는 쪽 (+1 오른쪽)
    const edgeX = side > 0 ? xb - .5 : xa + .5;
    for (let z = -9; z > depth + .8; z -= rand(2.5, 3.5)) bollard(near, edgeX, z, s + (z * 7 | 0));
    for (let z = -10.5; z > depth + 1; z -= rand(5, 7)) dockLamp(near, edgeX - side * .7, z, s + (z * 3 | 0), side);
    let z = -9.6;
    while (z > depth + 2.5) {
      const d = rand(3, 4.4), w = Math.min(rand(4, 6.5), xb - xa - 1.8), h = rand(2.6, 4.2), hx = side > 0 ? xb - 1.4 - w : xa + 1.4;
      if (w > 2) dockHouse(near, hx, z - d, w, d, h, s + (z * 11 | 0));
      if (Math.random() < .5) pallets(near, hx + rand(0, Math.max(0, w - 1.2)), z + .1, 'snow', s + (z * 5 | 0));
      z -= d + rand(1.2, 2.4);
    }
    if (crane) harborCrane(near, side > 0 ? xb - 1.2 - 13 * .3 : xa + 1.2 - 30 * .3, depth + 1.4, s + 77, side);
  };
  pier(lot.x0, b.pierA, b.depthA, 1, b.ship < 0);
  pier(b.pierB, lot.x1, b.depthB, -1, b.ship > 0);
}
function fillSnow(near, far, plan) {
  const { lots, L } = plan;
  for (const lot of lots) {
    const s = lot.seed;
    if (lot.type === 'bay') { bayScene(near, plan, lot); continue; }   // [harbor] 탁 트인 만
    if (lot.type === 'warehouse') {
      warehouse(near, lot, 'snow');
      for (let i = 0; i < 2; i++) pallets(near, lot.x0 + rand(.5, lot.x1 - lot.x0 - 2), -6.15 - rand(0, .3), 'snow', s + i);
    } else if (lot.type === 'containers') {
      // 컨테이너 더미: 1~3단, 층마다 조금씩 어긋나게
      for (let cx = lot.x0 + rand(0, 1); cx + 6 <= lot.x1; cx += 6.2) {
        const n = randi(1, 3);
        for (let k = 0; k < n; k++) container(near, cx + rand(-.3, .3) * (k > 0), k * 2.8, -6.6 - 2.4 - (k > 0 && h3(cx | 0, k, s) < .4 ? 2.6 : 0), 'snow', s + k + (cx | 0));
        if (h3(cx | 0, 9, s) < .6) container(near, cx + rand(-.5, .5), 0, -11.6, 'snow', s + 50 + (cx | 0));
      }
      pallets(near, lot.x0 + rand(0, 2), -6.2, 'snow', s); drumCluster(near, lot.x1 - rand(2, 3.5), -6.1, 'snow', s + 3);
    } else {
      // 열린 부두: 말뚝 + 사슬, 벽면 타이어
      const xs = []; for (let x = lot.x0 + rand(.5, 1.5); x < lot.x1 - .5; x += rand(2.4, 3.4)) { xs.push(x); bollard(near, x, -6.6, s + xs.length); }
      for (let i = 0; i + 1 < xs.length; i++) if (h3(i, 1, s) < .8) chainBetween(near, xs[i] + .2, xs[i + 1] - .2, -6.55, 0.05, s + i, 0x3a302a);
      for (let x = lot.x0 + 1; x < lot.x1 - 1; x += rand(2.5, 4)) tire(near, x, -.8, -7.25, s + (x | 0));
    }
  }
  // 물 (부두 뒤 전체: 블록이 없는 곳에 보임) + 떠다니는 얼음
  // [harbor] 물은 near에: 가벼운 화면(원경 생략)에서도 검은 구멍 대신 바다가 보이게. 만 안은 bayScene이 큰 얼음판을 띄움
  const top = FACES[2], inBay = (x, m = 0) => plan.bays.some(b => x > b.x0 - m && x < b.x1 + m);
  for (let x = -14; x < L + 16; x += 4) {
    const mb = near.mb(x, x + 4, -48);
    mb.quad(top, x, BIOME_ENV.snow.waterY - 1, -48, 4, 1, 41, rgb(HARBOR.water));
    if (inBay(x + 2)) continue;
    for (let i = 0; i < 6; i++) { const w = rand(.4, 2.2), d = rand(.3, 1.4), px = x + rand(0, 4), pz = rand(-24, -7.6); slab(far.mb(px, px + w, pz), px, BIOME_ENV.snow.waterY - .04, pz, w, .1, d, rgb(pick(HARBOR.floeTop)), rgb(HARBOR.floeSide[0]), rgb(HARBOR.floeSide[1])); }
  }
  const quays = lots.filter(l => l.type === 'quay');
  for (let i = 0; i < quays.length; i += 3) if (!inBay(quays[i].x0 - 4, 8)) sunkenShip(far, quays[i].x0 - 4, -24, quays[i].seed);
  for (let x = rand(5, 20); x < L + 10; x += rand(35, 50)) if (!inBay(x + 10, 12)) crane(far, x, 0, rand(-17, -15), x | 0, 'snow');   // 만 앞은 시야를 막지 않게 건너뜀
}

// ================================================================ 원경 언덕 (0.5m 격자, 0.25m 높이 계단)
// [biomevis] 언덕 표면: 칸마다 색 흔들림 + 지역별 무늬 (초원: 마른 풀빛 얼룩·흙 드러난 자리 + 짧은 풀잎 기둥 / 사막: 바람 물결 띠 / 항구: 비탈에 드러난 바위·눈 바람 자국)
function hills(far, plan) {
  const { key, L, seed, hillH, hillZ } = plan, S2 = .5, top = FACES[2], V = BIOMES[key].vis?.hill ?? {};
  const C = { plains: [0x8a8060, 0x7e7656, 0x948a66, 0x7a744e], desert: [0xb09a72, 0xa89268, 0xb8a27a, 0xa08a62], snow: [0xc4c8ca, 0xb4b8ba, 0xd0d4d5, 0x9ea2a4] }[key];
  const SIDE = { plains: 0x6e6648, desert: 0x9a845e, snow: 0x8e9294 }[key];
  const bladeS = [.7, .7, 1.08, 1.08];   // 풀잎 기둥 앞·옆면: 아래 어둡고 위 밝게
  for (let x = -14; x < L + 16; x += S2) for (let z = -44; z < hillZ; z += S2) {
    const h = hillH(x, z); if (h <= 0) continue;
    const mb = far.mb(x, x + S2, z);
    const n = vnoise(x * .4, z * .4, seed + 2), j = h3(x * 2, z * 2, seed);
    const hz = hillH(x, z + S2), hl = hillH(x - S2, z), hr = hillH(x + S2, z), steep = Math.max(h - hz, h - hl, h - hr);
    let c = C[(n * 3.99) | 0];
    if (key === 'plains') {
      const m = vnoise(x * .13, z * .17, seed + 11);
      if (m > V.strawT) c = mixC(c, pick2(V.straw, j), .55);                               // 누렇게 마른 풀밭 얼룩
      else if (m < V.dirtT) c = mixC(c, V.dirt, .5);                                     // 흙이 드러난 자리
    } else if (key === 'desert') {
      const rip = Math.sin((x * V.ripF + z * V.ripF * .45) + vnoise(x * .2, z * .2, seed + 5) * 4);
      if (rip > .55) c = shadeC(c, V.ripLight); else if (rip < -.6) c = shadeC(c, V.ripDark); // 모래 물결 (밝은 마루·어두운 골)
    } else {
      if (steep >= V.rockStep) c = pick2(V.rock, j);                                     // 비탈: 눈이 못 붙은 바위
      else if (vnoise(x * .25, z * .9, seed + 6) > V.streakT) c = shadeC(c, .9);          // 눈 바람 자국
    }
    c = shadeC(c, 1 - (V.jit ?? .06) / 2 + j * (V.jit ?? .06));
    mb.quad(top, x, h - 1, z, S2, 1, S2, rgb(c));
    const sc = rgb(key === 'snow' && steep >= V.rockStep ? shadeC(V.rock[0], .85) : V.sideMix ? mixC(shadeC(c, .86), SIDE, V.sideMix) : shadeC(SIDE, .9 + n * .2));   // 초원: 옆면을 윗면 색에 가깝게 (계단밭 줄무늬 완화)
    if (hz < h) mb.quad(FACES[4], x, hz, z, S2, h - hz, S2, sc);
    if (hl < h) mb.quad(FACES[1], x, hl, z, S2, h - hl, S2, sc);
    if (hr < h) mb.quad(FACES[0], x, hr, z, S2, h - hr, S2, sc);
    // 초원: 가까운 언덕에 짧은 마른 풀잎 기둥 (0.1m 폭) — 평평한 계단밭처럼 보이지 않게
    if (V.blades && z > V.bladeZ && j < V.blades) {
      for (let k = 0, nb = 1 + (h3(x * 2, z * 2, seed + 1) < .5); k < nb; k++) {
        const bx = x + h3(x * 2 + k, z * 2, seed + 2) * .4, bz = z + h3(x * 2, z * 2 + k, seed + 3) * .4, bh = V.bladeH[0] + h3(x * 2 + k, z * 2 + k, seed + 4) * (V.bladeH[1] - V.bladeH[0]);
        const bc = rgb(pick2(V.straw, h3(bx * 10, bz * 10, seed))), side = h3(bx * 10, 1, seed) < .5 ? FACES[0] : FACES[1];
        mb.quad(top, bx, h - 1 + bh, bz, .1, 1, .1, bc);
        mb.quad(FACES[4], bx, h, bz, .1, bh, .1, bc, bc, 0, bladeS);
        mb.quad(side, bx, h, bz, .1, bh, .1, bc, bc, 0, bladeS);
      }
    }
  }
}
const pick2 = (arr, t) => arr[Math.min(arr.length - 1, (t * arr.length) | 0)];   // [biomevis] 0~1 값으로 배열 고르기 (무작위 순서에 안 흔들림)

// ================================================================ 안개막·입자
function fogCards(r, L, layers) {
  const out = [];
  for (const [z, ls] of layers) for (const [y0, h, a] of ls) {
    const mb = (new Chunks()).mb(0, 1, 0);
    mb.quad(FACES[4], -14, 0, z, L + 30, h, 0.001, [1, 1, 1]);
    out.push({ mesh: mb.build(r), y: y0, a });
  }
  return out;
}

// 진입점: 지형을 만든 뒤 호출. 반환: { near, far, ground (청크 목록), fogCards }
export function buildBiome(r, plan, isPit) {
  const near = new Chunks(10), far = new Chunks(16), ground = new Chunks(12);
  hills(far, plan);
  if (plan.key === 'plains') fillPlains(near, far, plan);
  else if (plan.key === 'desert') fillDesert(near, far, plan);
  else fillSnow(near, far, plan);
  for (let x = -12 + rand(0, 4); x < plan.L + 14; x += rand(3.5, 7)) {   // 화면 맨 앞 테두리
    const z = rand(5.5, 6.2);
    if (isPit(x, z) || isPit(x + 1, z)) continue;
    const fr = Math.random();
    if (plan.key === 'snow' && fr < .6) frontBollard(near, x, z + .3, x | 0);
    else if (plan.key === 'desert' && fr < BIOMES.desert.vis.frontPipe) { if (!isPit(x + 3, z)) rustPipe(near, x, z + .2, x | 0); }   // [biomevis] 모래에 묻힌 관
    else if (plan.key === 'desert' && fr < BIOMES.desert.vis.frontBlock) { if (!isPit(x + 2, z)) hazardBlock(near, x, z + .1, x | 0); }   // [biomevis] 경고 줄무늬 블록
    else frontRubble(near, x, z, plan.key, x | 0);
  }
  groundDecals(ground, plan, isPit);
  groundBits(ground, plan, isPit);
  const farList = far.build(r); for (const c of farList) c.mesh.noShadow = true;
  return { near: near.build(r), far: farList, ground: ground.build(r), fogCards: fogCards(r, plan.L, BIOME_ENV[plan.key].fog) };
}
