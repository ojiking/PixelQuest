// [cvruin] 대공동 폐허 바닥 (판정 없음 — 그림만)
//  사용자 2026-12-05 "현재 대공동으로 내려가는 길이 전부 잘 포장된 길같아서 가짜처럼 보이고 폐허로 보이지가 않아"
//  ① ruinColor: 바닥 윗면을 0.25 m 칸으로 쪼개 칠함 — 금(가는 검은 줄)·흙먼지 더미·패인 구멍(검은 속 + 자갈 가장자리)·그을음·말라붙은 피·끊긴 차선·떨어져 나간 타일
//  ② buildCavernRuin: 바닥 위 잔해 — 부스러기, 길 앞뒤 끝의 들린 아스팔트·콘크리트 판(철근), 바닥 앞 끝에 매달린 부서진 덩어리
//  걷는 길(z −3.2~4.7) 안에는 낮은 것(부스러기 0.25 m 이하)만. 수치 config.js CAVERN.ruin
import { CAVERN as C } from './config.js';
import { hash3 } from './voxel.js';
import { grid, mixC, shadeC, vnoise } from './env.js';

const K = C.color, R = C.ruin;
const pick = (arr, h) => arr[Math.floor(h * arr.length) % arr.length];
const hv = (x, y, z, s = 0) => hash3(Math.floor(x * 8) + s * 13, Math.floor(y * 8) + 5, Math.floor(z * 8) + 17);
const skip = kind => R.skip.includes(kind);

// 바닥 칸 한 개의 색: base(원래 바닥 색) 위에 폐허 무늬를 덮음 (wx·wz = 칸 가운데)
export function ruinColor(kind, base, wx, wz) {
  if (skip(kind)) return base;
  const j = 1 + (hash3(Math.floor(wx * 4), 91, Math.floor(wz * 4)) - .5) * 2 * R.jitter;   // 칸마다 조금씩 다른 밝기 (반듯한 판 느낌을 깸)
  let col = base;
  // 끊긴 차선: 선 칸의 일부만 남음
  if (base === K.line && vnoise(wx * .6, wz * 2, 61) > R.line) col = pick(K.asphalt, hv(wx, 1, wz));
  // 떨어져 나간 타일 (지하 상가·미끄럼): 1 m 단위로 빠진 자리 = 밑 콘크리트·자갈
  if ((kind === 'hall' || kind === 'slide') && hash3(Math.floor(wx), 71, Math.floor(wz)) < R.tileGone) col = hv(wx, 2, wz) < .35 ? K.gravel : pick(K.concrete, hv(wx, 3, wz));
  // 그을음
  const sc = vnoise(wx * .18, wz * .35, 51);
  if (sc > R.scorch.at) col = shadeC(col, 1 - R.scorch.k * Math.min(1, (sc - R.scorch.at) / .12));
  // 흙먼지·모래 더미 (길 가장자리 쪽이 더 두꺼움)
  const edge = Math.max(0, Math.abs(wz - .75) - 2.6) * .12;
  const du = vnoise(wx * R.dust.f, wz * R.dust.f * 1.6, 21) + edge + (hv(wx, 4, wz) - .5) * .12;
  if (du > R.dust.at) col = mixC(col, R.dust.col, Math.min(R.dust.k, (du - R.dust.at) * 3));
  // 말라붙은 피 얼룩 (드물게)
  if (vnoise(wx * .45, wz * .6, 81) > R.blood.at && hv(wx, 5, wz) < .8) col = mixC(col, R.blood.col, .6);
  // 패인 구멍: 검은 속 + 자갈 가장자리
  const ho = vnoise(wx * .42, wz * .55, 41);
  if (ho > R.hole.at + R.hole.rim) return shadeC(R.hole.col, j);
  if (ho > R.hole.at) col = hv(wx, 6, wz) < .5 ? K.gravel : K.concreteD;
  // 금 (두 겹 — 굵은 금과 잔금)
  if (Math.abs(vnoise(wx * .55, wz * .8, 33) - .5) < R.crack.w || Math.abs(vnoise(wx * 1.3, wz * 1.1, 37) - .5) < R.crack.w2) return R.crack.col;
  return shadeC(col, j);
}

// 0.5 m 기둥 하나 위 부스러기 (복셀 0.125 m, 높이 1~2칸) — 걷는 길 안
function bits(ch, x0, y, seed) {
  const s = .125, n = R.bits[0] + Math.floor(hash3(seed, 3, 1) * (R.bits[1] - R.bits[0] + 1));
  const z0 = -3.8, g = grid(4, 3, Math.round((4.9 - z0) / s));
  for (let i = 0; i < n; i++) {
    const ix = Math.floor(hash3(seed, i, 2) * 4), iz = Math.floor(hash3(seed, i, 4) * g.d), big = hash3(seed, i, 5) < .3;
    const col = hash3(seed, i, 6) < .2 ? K.rust[0] : hash3(seed, i, 7) < .5 ? pick(K.concrete, hash3(seed, i, 8)) : pick(K.asphalt, hash3(seed, i, 9));
    g.set(ix, 0, iz, col);
    if (big) { if (ix < 3) g.set(ix + 1, 0, iz, shadeC(col, .9)); if (iz + 1 < g.d) g.set(ix, 0, iz + 1, col); if (hash3(seed, i, 10) < .5) g.set(ix, 1, iz, shadeC(col, 1.08)); }
  }
  ch.add(g, s, x0, y, z0, { seed, bottom: false });
}

// 들린 판: 아스팔트·콘크리트 판이 한쪽이 들려 비스듬히 (len m, 들린 높이 lift m), 끊긴 철근이 삐죽
function slab(ch, x0, y, z0, len, depth, lift, kind, seed) {
  const s = .125, w = Math.round(len / s), d = Math.round(depth / s), h = Math.ceil((lift + .3) / s) + 1;
  const g = grid(w, h, d), asph = kind === 'street' || kind === 'highway', up = hash3(seed, 1, 1) < .5;
  for (let ix = 0; ix < w; ix++) {
    const u = up ? ix / (w - 1) : 1 - ix / (w - 1), base = Math.round(u * lift / s);
    for (let iz = 0; iz < d; iz++) {
      if (hash3(seed + ix, 2, iz) < .12 && (ix < 2 || ix > w - 3 || iz < 1 || iz > d - 2)) continue;   // 깨진 가장자리
      for (let t = 0; t < 2; t++) {
        const top = t === 1, c = top ? (asph ? pick(K.asphalt, hash3(ix, iz, seed)) : pick(K.concrete, hash3(ix, iz, seed))) : K.concreteD;
        g.set(ix, Math.min(h - 1, base + t), iz, top && Math.abs(vnoise(ix * .4, iz * .4, seed) - .5) < .05 ? R.crack.col : c);
      }
      for (let k = 0; k < base; k++) if (iz === 0 || iz === d - 1 || ix === (up ? 0 : w - 1)) g.set(ix, k, iz, k < base - 1 ? K.gravel : K.concreteD);   // 들린 판 아래 흙·자갈
    }
  }
  if (hash3(seed, 3, 3) < R.rebar) {   // 들린 끝에서 삐죽 나온 철근 2~3개
    const ex = up ? w - 1 : 0, ey = Math.round(lift / s) + 1;
    for (let r = 0; r < 2 + (hash3(seed, 4, 4) < .5 ? 1 : 0); r++) {
      const iz = 1 + Math.floor(hash3(seed, r, 5) * (d - 2)), L = 2 + Math.floor(hash3(seed, r, 6) * 3);
      for (let k = 0; k < L; k++) { const ix = ex, iy = Math.min(h - 1, ey + k); g.set(ix, iy, iz, K.rust[(k + r) % K.rust.length]); }
    }
  }
  ch.add(g, s, x0, y - .06, z0, { seed, bottom: false });
}

// 바닥 앞 끝(z frontZ)에 매달린 부서진 덩어리 + 늘어진 철근
function frontLip(ch, x0, y, seed) {
  const s = .25, w = 2 + Math.floor(hash3(seed, 1, 7) * 5), hgt = 3 + Math.floor(hash3(seed, 2, 7) * 6), g = grid(w, hgt, 3);
  for (let ix = 0; ix < w; ix++) {
    const hh = hgt - Math.floor(hash3(seed + ix, 3, 7) * hgt * .7);
    for (let iy = hgt - hh; iy < hgt; iy++) for (let iz = 0; iz < 3; iz++) {
      if (iz === 2 && hash3(seed + ix, iy, 8) < .5) continue;
      g.set(ix, iy, iz, hash3(ix + seed, iy, iz) < .15 ? K.concreteD : pick(K.concrete, hash3(iz, ix + seed, iy)));
    }
  }
  if (hash3(seed, 4, 7) < R.rebar) for (let iy = 0; iy < hgt - 1; iy++) g.set(Math.floor(w / 2), iy, 2, K.rust[iy % K.rust.length]);
  ch.add(g, s, x0, y - hgt * s + .02, C.frontZ - .45, { seed });
}

// ctx: { c: { near }, Y(x) 정적 바닥 높이, path }
export function buildCavernRuin(ctx) {
  const { path } = ctx, ch = ctx.c.near, col = C.col;
  const segAt = x => path.find(p => x >= p.a && x < p.b) ?? (x < 0 ? path[0] : path[path.length - 1]);
  const flatAt = x => { const s = segAt(x); return s.from == null; };
  // 부스러기 (0.5 m 기둥마다 — 비탈에서도 그 기둥 높이)
  for (let x = -14; x < C.L + 14; x += col) {
    const s = segAt(x + col / 2); if (skip(s.kind) || s.kind === 'escalator') continue;
    const seed = Math.floor(x * 2) * 7 + 3;
    if (hash3(seed, 1, 0) < .55) bits(ch, x, ctx.Y(x + col / 2), seed);
  }
  // 길 뒤 끝(z ≈ −4.3)과 앞 끝(z ≈ 5.1)의 들린 판 — 평평한 구간만 (비탈은 계단 기둥이라 판이 뜸)
  for (const [z0, k] of [[-4.6, 11], [5.05, 23]]) {
    for (let x = -12; x < C.L + 12;) {
      const len = 1 + hash3(Math.floor(x), k, 1) * 1.4, s = segAt(x);
      if (!skip(s.kind) && s.kind !== 'escalator' && flatAt(x) && flatAt(x + len) && segAt(x + len) === s && hash3(Math.floor(x), k, 2) < .7)
        slab(ch, x, ctx.Y(x), z0 + (hash3(Math.floor(x), k, 3) - .5) * .4, len, .6 + hash3(Math.floor(x), k, 4) * .5, .12 + hash3(Math.floor(x), k, 5) * .38, s.kind, Math.floor(x) * 31 + k);
      x += R.slab[0] + hash3(Math.floor(x), k, 6) * (R.slab[1] - R.slab[0]);
    }
  }
  // 바닥 앞 끝 부서진 덩어리
  for (let x = -12; x < C.L + 12;) {
    const s = segAt(x);
    if (!skip(s.kind) && flatAt(x)) frontLip(ch, x, ctx.Y(x), Math.floor(x) * 17 + 5);
    x += R.lip[0] + hash3(Math.floor(x), 41, 1) * (R.lip[1] - R.lip[0]);
  }
}
