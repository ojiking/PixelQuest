// 배경 소품 복셀 모델 (고해상도, 0.045m 복셀): 폐허 뉴욕 거리 장식과 주차된 차
// models.js 의 BUILDERS 에 덮어써서 등록됨 (Object.assign). 크기·원점은 예전 모델(0.09m)과 같게 맞춤
//  → 차의 판정 칸(4×2m, 높이 1.3), 쓰레기통 칸(2×1m), 가로등 기울기 등은 그대로
import { VoxGrid, MeshBuilder, hash3 } from './voxel.js';
import { box, cyl, line, vnoise, mixC, shadeC, rgb, emitGrid } from './env.js';

const S = 0.045;
const RUST = [0x6e4028, 0x7a4a2e, 0x5e3622, 0x865436];
// 모델 하나: w,h,d 칸, origin(칸 단위), paint(g). coarse: 파편용 복셀을 2칸씩 묶어 줄임 (차 폭발 파편 수 유지)
function model(r, w, h, d, origin, paint, coarse = 2) {
  const g = new VoxGrid(w, h, d);
  paint(g);
  // 메시: 카메라에서 안 보이는 뒷면·아랫면은 뺌 (env.js emitGrid)
  const mb = new MeshBuilder();
  emitGrid(mb, g, S, -origin[0] * S, -origin[1] * S, -origin[2] * S, { jitter: 0.12 });
  const out = { mesh: mb.build(r) };
  const v = [], k = coarse;
  for (let z = 0; z < d; z += k) for (let y = 0; y < h; y += k) for (let x = 0; x < w; x += k) {
    let c = -1;
    for (let i = 0; i < k * k * k && c < 0; i++) c = g.get(x + (i % k), y + ((i / k | 0) % k), z + (i / (k * k) | 0));
    if (c < 0) continue;
    const exposed = [[k, 0, 0], [-1, 0, 0], [0, k, 0], [0, -1, 0], [0, 0, k], [0, 0, -1]].some(([a, b, e]) => g.get(x + a, y + b, z + e) < 0);
    if (!exposed) continue;
    const [cr, cg, cb] = rgb(c);
    v.push((x + k / 2 - origin[0]) * S, (y + k / 2 - origin[1]) * S, (z + k / 2 - origin[2]) * S, cr, cg, cb);
  }
  out.voxels = new Float32Array(v);   // 파편용 복셀 (coarse칸씩 묶음)
  return out;
}
const n2 = (x, y, s) => vnoise(x, y, s);

// ---------------------------------------------------------------- 승용차 (길이 3.96 × 높이 1.35 × 폭 1.8m, 앞 = +x)
const CAR = [0xc8a030, 0xb8902a, 0x6a6660, 0x7a3a2c, 0x3a4652, 0x4a5240, 0x8a7a62];
export function paintCar(g, i, wreck) {
  const W = 88, D = 40, base = wreck ? 0x2a2420 : CAR[i], seed = i * 7 + 3, taxi = !wreck && i <= 1;
  const GL = 0x1e2630, GL2 = 0x3a4a56;
  const wheels = [16, 71];
  const arch = (x, y) => wheels.some(c => Math.hypot(x + .5 - c, y + .5 - 7) < 9.2);
  const col = (x, y, z) => {
    let c = base;
    if (wreck) { if (n2(x * .15, y * .2 + z * .1, seed) > .55) c = 0x1a1614; else if (n2(x * .2, z * .2, seed + 2) > .7) c = 0x5a3a28; return c; }
    if (n2(x * .12, y * .18 + z * .05, seed) > .62) c = mixC(c, RUST[(x + y) % 4], .8);   // 녹
    if (y < 9) c = shadeC(c, .8);
    return c;
  };
  // 아래 몸통 (바퀴집 파냄)
  box(g, 1, 5, 2, 86, 17, 37, (x, y, z) => (z <= 3 || z >= 36) && arch(x, y) ? -2 : col(x, y, z));
  // 둥근 모서리
  for (const x of [1, 86]) for (const z of [2, 37]) for (let y = 5; y < 18; y++) g.set(x, y, z, -1);
  for (let x = 1; x < 87; x++) for (const z of [2, 37]) g.set(x, 17, z, -1);
  // 범퍼
  box(g, 0, 6, 3, 0, 9, 36, 0x3a3836); box(g, 87, 6, 3, 87, 9, 36, 0x3a3836);
  // 실내 (차체 위, 창 안쪽)
  const cabin = (x, y) => { const t = y - 18; return x >= 24 + t * .6 && x <= 60 - t * .75; };
  for (let y = 18; y < 30; y++) for (let x = 20; x < 64; x++) for (let z = 5; z <= 34; z++) {
    if (!cabin(x, y)) continue;
    const shell = z === 5 || z === 34 || y === 29 || !cabin(x - 1, y) || !cabin(x + 1, y);
    if (!shell) { if (y === 18) g.set(x, y, z, 0x1a1816); continue; }
    let c = col(x, y, z);
    const win = y >= 20 && y <= 27 && !(x >= 41 && x <= 42);
    if (win && (z === 5 || z === 34) && cabin(x - 2, y) && cabin(x + 2, y)) c = wreck ? -1 : (hash3(x, y, z + i) < .12 ? GL2 : GL);
    if (win && (z > 6 && z < 33) && y < 28 && (!cabin(x - 1, y) || !cabin(x + 1, y))) c = wreck ? -1 : (hash3(x, y, z) < .1 ? GL2 : GL);   // 앞·뒤 유리
    if (wreck && y === 29 && n2(x * .2, z * .2, seed + 5) > .5) c = -1;   // 내려앉은 지붕
    if (c !== -1) g.set(x, y, z, c); else g.set(x, y, z, -1);
  }
  // 문 이음·손잡이
  for (const x of [41, 61]) for (let y = 7; y < 17; y++) for (const z of [3, 36]) if (g.get(x, y, z) >= 0) g.set(x, y, z, shadeC(base, .6));
  for (const z of [3, 36]) { g.set(36, 14, z, 0x8a8478); g.set(56, 14, z, 0x8a8478); }
  // 등
  if (!wreck) { box(g, 87, 12, 4, 87, 14, 8, 0xd8c890); box(g, 87, 12, 31, 87, 14, 35, 0xd8c890); box(g, 0, 12, 4, 0, 14, 7, 0x8a2420); box(g, 0, 12, 32, 0, 14, 35, 0x8a2420); box(g, 87, 10, 12, 87, 11, 27, 0x2a2826); }
  // 바퀴: 타이어 + 휠
  for (const wx of wheels) for (const [z0, z1] of [[0, 5], [34, 39]]) for (let x = wx - 8; x <= wx + 8; x++) for (let y = 0; y < 15; y++) {
    const d = Math.hypot(x + .5 - wx, y + .5 - 7);
    if (d > 7.2) continue;
    for (let z = z0; z <= z1; z++) {
      const outer = z === z0 && z0 === 0 || z === z1 && z1 === 39;
      g.set(x, y, z, wreck ? (d < 5 ? 0x3a3430 : -1) : d < 3.6 && outer ? 0x8a8a84 : d < 4.2 && outer ? 0x3a3a38 : (x + y) % 5 ? 0x1c1c1c : 0x262626);
    }
  }
  if (taxi) {   // 택시: 체크 띠 + 지붕 표시등
    for (let x = 4; x < 84; x++) for (const z of [2, 37]) for (const y of [12, 13]) if (g.get(x, y, z) >= 0 || g.get(x, y, z === 2 ? 3 : 36) >= 0) g.set(x, y, z === 2 ? 3 : 36, ((x >> 1) + y) % 2 ? 0x1a1a1a : 0xd0c8b0);
    box(g, 38, 30, 16, 48, 32, 23, 0xd8c8a0); box(g, 39, 31, 15, 47, 31, 15, 0x2a2826);
  }
  if (wreck) for (let n = 0; n < 40; n++) { const x = 4 + (hash3(n, 1, 2) * 80 | 0), z = 4 + (hash3(n, 3, 4) * 32 | 0); if (g.get(x, 18, z) >= 0) g.set(x, 18, z, n % 3 ? 0x4a2210 : 0x6a3414); }   // 식은 불씨 자국
}

export const ENV_BUILDERS = {
  carwreck: r => model(r, 88, 33, 40, [0, 0, 0], g => paintCar(g, 0, true)),
  // ---------------- 폐허 뉴욕 거리 장식
  // 기울어진 가로등: 팔각 기둥, 굽은 팔, 꺼진 등 (높이 6.3m)
  streetlamp: r => model(r, 28, 142, 8, [4, 0, 4], g => {
    const C = 0x2e3430, C2 = 0x3a4236;
    box(g, 1, 0, 1, 6, 6, 6, C); box(g, 2, 7, 2, 5, 10, 5, C);
    for (let y = 11; y < 128; y++) box(g, 3, y, 3, 4, y, 4, (x, yy) => (yy % 24 === 0 ? C : n2(x, yy * .1, 3) > .7 ? RUST[1] : C2));
    for (let x = 4; x < 22; x++) { const y = 126 + Math.round(Math.sqrt(Math.max(0, x - 4)) * 2.2); g.set(x, y, 3, C2); g.set(x, y, 4, C2); g.set(x, y - 1, 4, C2); }
    box(g, 18, 132, 1, 27, 134, 6, C); box(g, 19, 130, 2, 26, 131, 5, 0x8a8470); box(g, 20, 129, 3, 25, 129, 4, 0x6a665a);
  }, 1),
  // 검은 쓰레기봉투 더미 (묶은 매듭, 번들거림)
  trashbags: r => model(r, 24, 15, 20, [12, 0, 10], g => {
    const bags = [[8, 8, 6.4, 0x1c1c1e], [16, 12, 6, 0x222224], [12, 4, 5.2, 0x2a2e26], [19, 4, 4.4, 0x1c1c1e]];
    for (const [cx, cz, rr, c] of bags) for (let x = 0; x < 24; x++) for (let y = 0; y < 15; y++) for (let z = 0; z < 20; z++) {
      const d = Math.hypot(x + .5 - cx, (y + .5) * 1.25, z + .5 - cz) + n2(x * .3, z * .3 + y * .2, cx) * 1.6;
      if (d < rr) g.set(x, y, z, hash3(x, y, z) < .08 ? 0x3e3e40 : (y > rr * .6 ? shadeC(c, 1.25) : c));
    }
    for (const [cx, cz, rr] of bags) { const ty = Math.min(14, Math.floor(rr * .8)); g.set(Math.round(cx), ty, Math.round(cz), 0x2e2e30); g.set(Math.round(cx), ty - 1, Math.round(cz), 0x2e2e30); }
  }, 1),
  // 벽돌·콘크리트 잔해 (철근 몇 가닥)
  rubble: r => model(r, 28, 11, 20, [14, 0, 10], g => {
    const C = [0x8a4a38, 0x7a7068, 0x6a3a2c, 0x9a9088, 0x5e5650];
    for (let x = 0; x < 28; x++) for (let z = 0; z < 20; z++) {
      const hgt = Math.floor((1 - Math.hypot((x - 14) / 14, (z - 10) / 10)) * 10 + n2(x * .3, z * .3, 5) * 3 - 1);
      for (let y = 0; y < hgt; y++) g.set(x, y, z, C[(((x >> 2) + (y >> 1) * 3 + (z >> 2) * 7) % 5)]);
    }
    line(g, 6, 3, 4, 2, 9, 2, RUST[1]); line(g, 20, 4, 14, 26, 8, 17, RUST[0]);
  }, 1),
  // 바닥에 날린 신문지
  newspaper: r => model(r, 16, 2, 12, [8, 0, 6], g => {
    box(g, 0, 0, 0, 15, 0, 11, 0xbab29a); box(g, 4, 0, 6, 15, 0, 11, 0xc8c0a8); g.set(15, 1, 11, 0xc8c0a8);
    for (const z of [2, 4, 8, 10]) for (let x = 1; x < 14; x++) if (hash3(x, z, 1) < .7) g.set(x, 0, z, 0x6a6a64);
    box(g, 1, 0, 6, 3, 0, 8, 0x5a5a56);
  }, 1),
  // 붉은·흰 플라스틱 물 바리케이드 (골 진 면)
  barrier: r => model(r, 44, 18, 12, [22, 0, 6], g => {
    for (let x = 0; x < 44; x++) for (let y = 0; y < 18; y++) for (let z = 0; z < 12; z++) {
      const half = y < 4 ? 6 : 6 - (y - 3) * .22; if (Math.abs(z + .5 - 6) > half) continue;
      if (y > 14 && (x < 3 || x > 40)) continue;
      let c = ((x + y) >> 3) % 2 ? 0xa8402e : 0xc8c0b0;
      if (y < 3) c = shadeC(c, .7);
      if (x % 6 === 0) c = shadeC(c, .85);
      if (n2(x * .2, y * .2, 4) > .7) c = mixC(c, 0x5a5048, .5);   // 때
      g.set(x, y, z, c);
    }
    box(g, 4, 17, 5, 6, 17, 6, 0x8a8478); box(g, 37, 17, 5, 39, 17, 6, 0x8a8478);
  }, 1),
  // 녹슨 소화전 (받침·몸통·옆 마개·지붕·윗 볼트)
  hydrant: r => model(r, 14, 21, 14, [7, 0, 7], g => {
    const C = 0x8a3428, D = 0x6a2a20;
    cyl(g, 'y', 7, 7, 6.2, 0, 1, D);
    cyl(g, 'y', 7, 7, 4.6, 2, 14, (x, y) => n2(x * .4, y * .3, 2) > .6 ? RUST[(x + y) % 4] : (y === 12 ? D : C));
    cyl(g, 'y', 7, 7, 5.4, 15, 15, D);
    for (let y = 16; y < 19; y++) cyl(g, 'y', 7, 7, 4.6 - (y - 16) * 1.3, y, y, C);
    box(g, 6, 19, 6, 7, 20, 7, D);
    cyl(g, 'x', 7, 9.5, 2.2, 0, 13, (x) => x === 0 || x === 13 ? D : C);
    cyl(g, 'z', 7, 9.5, 2.6, 11, 13, D);
  }, 1),
  // 옥상 나무 물탱크: 세로 나무판 + 쇠테 + 원뿔 지붕 + 철 다리·사다리
  watertower: r => model(r, 48, 68, 48, [24, 0, 24], g => {
    for (const [x, z] of [[6, 6], [40, 6], [6, 40], [40, 40]]) box(g, x, 0, z, x + 1, 24, z + 1, 0x3a2e26);
    for (let y = 4; y < 24; y += 8) { line(g, 6, y, 6, 41, y + 6, 6, 0x3a2e26); line(g, 6, y, 41, 41, y + 6, 41, 0x3a2e26); }
    box(g, 4, 24, 4, 43, 25, 43, (x, y, z) => (x + z) % 4 ? 0x4a3a2c : 0x3a2e26);
    for (let y = 26; y < 56; y++) for (let x = 0; x < 48; x++) for (let z = 0; z < 48; z++) {
      const d = Math.hypot(x + .5 - 24, z + .5 - 24); if (d > 21 || d < 19) continue;
      const a = Math.atan2(z - 24, x - 24), stave = Math.floor((a + Math.PI) * 18);
      let c = stave % 2 ? 0x6a5038 : 0x5a4430;
      if (y % 9 === 0) c = 0x2a2420;
      if (n2(stave * .7, y * .12, 9) > .65) c = shadeC(c, .75);
      g.set(x, y, z, c);
    }
    for (let y = 56; y < 68; y++) for (let x = 0; x < 48; x++) for (let z = 0; z < 48; z++) { const d = Math.hypot(x + .5 - 24, z + .5 - 24); if (d < 21.5 - (y - 56) * 1.8 && d > 19.5 - (y - 56) * 1.8 - 2) g.set(x, y, z, (x + y) % 3 ? 0x4a3a2c : 0x3e3024); }
    for (let y = 26; y < 58; y += 2) { g.set(24, y, 46, 0x2e2622); g.set(27, y, 46, 0x2e2622); } for (let y = 26; y < 58; y++) { g.set(23, y, 46, 0x2e2622); g.set(28, y, 46, 0x2e2622); }
  }, 1),
  // 녹슨 초록 대형 쓰레기통 (뚜껑이 들림, 봉투가 삐져나옴) — 칸 2×1m, 높이 1.15
  dumpster: r => model(r, 40, 26, 20, [0, 0, 0], g => {
    const C = 0x3e5a3e;
    box(g, 1, 2, 1, 38, 22, 18, (x, y, z) => {
      let c = (x % 6 === 0 && (z === 1 || z === 18)) ? shadeC(C, .75) : C;
      if (y < 6) c = mixC(c, RUST[(x >> 2) % 4], .35);                      // 아래쪽만 녹 (얼룩 대신)
      if (y < 5) c = shadeC(c, .8);
      return c;
    });
    box(g, 3, 6, 18, 36, 21, 18, -2);
    box(g, 3, 22, 2, 36, 22, 17, 0x1a1a18);
    for (let x = 1; x < 39; x++) for (let z = 1; z < 19; z++) { const y = 23 + Math.floor((19 - z) * .12); if (x < 21) g.set(x, y, z, 0x2a3a2a); }
    box(g, 22, 23, 4, 34, 25, 14, (x, y, z) => Math.hypot(x - 28, (y - 22) * 2, z - 9) < 7 ? 0x1c1c1e : -2);
    box(g, 0, 10, 4, 0, 12, 15, 0x2a2a28); box(g, 39, 10, 4, 39, 12, 15, 0x2a2a28);
    for (const [x, z] of [[3, 3], [35, 3], [3, 15], [35, 15]]) box(g, x, 0, z, x + 2, 1, z + 1, 0x1a1a1a);
    for (let x = 8; x < 30; x++) if (hash3(x, 1, 2) < .5) g.set(x, 13 + (x % 3), 19, [0x8a6a7a, 0xb8b0a0, 0x6a7a7a][x % 3]);   // 낙서
  }, 2),
  // 전봇대 (예전 한국 도심용)
  pole: r => model(r, 8, 144, 32, [4, 0, 16], g => {
    box(g, 2, 0, 14, 5, 143, 17, (x, y) => y % 40 === 0 ? 0x6a6a66 : 0x8a8a84);
    box(g, 3, 130, 0, 4, 132, 31, 0x5a5a58);
    box(g, 0, 108, 20, 7, 120, 26, 0x5a5e62);
    for (let y = 40; y < 100; y += 12) box(g, 2, y, 14, 5, y + 1, 17, 0x9a8a3a);
  }, 1),
};
for (let i = 0; i < 7; i++) ENV_BUILDERS['car' + i] = r => model(r, 88, 33, 40, [0, 0, 0], g => paintCar(g, i, false));

// ---------------------------------------------------------------- 보너스 스테이지 캐딜락 (1959년풍 컨버터블)
// 길이 5.9m(132칸) × 폭 2.16m(48칸) × 지느러미 끝 약 1.44m, 앞 = +x, 원점 = 바닥 가운데. 지붕 없음(접힌 캔버스 지붕)
// 바랜 청록 도장 + 녹·찌그러짐, 큰 크롬 범퍼·격자 그릴·총알 범퍼, 꼬리 지느러미와 총알 미등, 흰 띠 타이어(바퀴는 따로 돌림)
// 앞부분(nose, x ≥ CAD_NOSE)은 따로 메시로 만들어 들이받을 때마다 피가 묻게 함 (bonus.js)
const CAD = {
  paint: 0x6a8478, rust: RUST, primer: 0x7a776e, dirt: 0x5e5446,
  chrome: 0xb4b0a6, chromeL: 0xd0ccc0, chromeD: 0x7c786f,
  leather: 0xb4a88e, leatherD: 0x8e8470, carpet: 0x3a2e2a, dash: 0x3a3430, wheel: 0x2a2622,
  glass: 0x4a5a5e, glassL: 0x7a8a8c, tail: 0x8e2a22, tailL: 0xa84434, lens: 0xc8c0a0, canvas: 0x857a64, canvasD: 0x6e6452,
  grille: 0x2a2826, well: 0x1a1816, plate: 0x8e8048,
};
export const CAD_NOSE = 100;                       // 이 칸(x)부터 앞부분 메시
export const CAD_WHEELS = [27, 103];               // 뒤·앞 바퀴 중심 x칸 (y 8칸 = 0.36m)
function paintCadillac(g) {
  const W = 132, D = 48, C = CAD;
  const top = x => x < 4 ? 19 : x < 34 ? 21 : x < 91 ? 22 : Math.round(21 - (x - 91) * 0.07);   // 차체 윗면 (지느러미 제외)
  const zIn = (x, y) => {                          // 옆면 둥글림 (위·아래 모서리, 앞뒤 끝은 평면에서도 좁아짐)
    let k = y <= 5 || y >= top(x) ? 2 : 1;
    if (x < 5) k += Math.round((5 - x) * .6);
    if (x > 123) k += Math.round((x - 123) * .8);
    return k;
  };
  const paint = (x, y, z) => {
    let c = C.paint;
    const n = n2(x * .11, y * .16 + z * .05, 41);
    if (n > .7) c = mixC(c, C.rust[(x + y) % 4], Math.min(1, (n - .7) * 6));          // 녹
    else if (n2(x * .3, y * .3 + z * .2, 7) > .8) c = shadeC(c, .78);                   // 찌그러진 자국
    if (x >= 106 && x <= 117 && y >= 12 && y <= 19 && z > 40 && n2(x * .4, y * .4, 3) > .3) c = C.primer;   // 앞 펜더 땜질(회색 프라이머)
    if (y < 9) c = mixC(c, C.dirt, .35 * (9 - y) / 4);                                  // 아래쪽 흙먼지
    return c;
  };
  // 아래 몸통
  for (let x = 2; x <= 126; x++) { const t = top(x); for (let y = 5; y <= t; y++) { const k = zIn(x, y); for (let z = k; z <= D - 1 - k; z++) g.set(x, y, z, paint(x, y, z)); } }
  // 보닛 가운데 솟은 줄
  for (let x = 92; x <= 123; x++) for (let z = 22; z <= 25; z++) g.set(x, top(x) + 1, z, shadeC(paint(x, 0, z), 1.06));
  // 바퀴집: 둥글게 파냄 (안쪽은 어둡게)
  for (let x = 0; x < W; x++) for (let y = 0; y <= 18; y++) {
    const df = Math.hypot(x + .5 - CAD_WHEELS[1], y + .5 - 8), dr = Math.hypot(x + .5 - CAD_WHEELS[0], y + .5 - 8);
    for (let z = 0; z < D; z++) {
      if (g.get(x, y, z) < 0) continue;
      const dw = Math.min(df, dr);
      if (dw < 9.6 && (z <= 7 || z >= D - 8)) g.set(x, y, z, -1);
      else if (dw < 9.6) g.set(x, y, z, C.well);
      else if (dw < 10.6 && (z <= 2 || z >= D - 3)) g.set(x, y, z, C.chrome);             // 바퀴집 테 크롬
    }
  }
  // 실내: 파내고 바닥 카펫
  for (let x = 36; x <= 85; x++) for (let z = 4; z <= 43; z++) { for (let y = 11; y < 30; y++) g.set(x, y, z, -1); g.set(x, 10, z, C.carpet); }
  // 앞·뒤 벤치 시트 (방석 + 기울어진 등받이, 세로 누빔 줄)
  const seat = (x0, x1, back, bTop) => {
    for (let x = x0; x <= x1; x++) for (let y = 11; y <= 15; y++) for (let z = 5; z <= 42; z++) g.set(x, y, z, y === 15 && z % 5 === 0 ? C.leatherD : C.leather);
    for (let y = 11; y <= bTop; y++) { const bx = Math.round(back - (y - 15) * .25); for (let x = bx; x < bx + 3; x++) for (let z = 5; z <= 42; z++) g.set(x, y, z, (z % 5 === 0 || y === bTop) ? C.leatherD : C.leather); }
  };
  seat(61, 72, 58, 24); seat(40, 51, 37, 23);
  // 계기판 + 핸들 (운전석 = 먼 쪽, z 13)
  for (let x = 82; x <= 86; x++) for (let y = 11; y <= 21; y++) for (let z = 4; z <= 43; z++) g.set(x, y, z, y === 21 ? shadeC(C.dash, .85) : C.dash);
  for (let z = 9; z <= 17; z += 2) g.set(81, 19, z, C.chrome);
  line(g, 81, 17, 13, 77, 20, 13, C.wheel);
  for (let a = 0; a < 6.28; a += .2) g.set(76 + Math.round(Math.sin(a) * 1.2), 21 + Math.round(Math.cos(a) * 3.6), 13 + Math.round(Math.sin(a) * 3.6), C.wheel);
  g.set(76, 21, 13, C.chrome);
  // 앞유리 (뒤로 누운 랩어라운드) + 크롬 테 + 옆으로 감싼 유리
  for (let y = 22; y <= 30; y++) {
    const xw = Math.round(89 - (y - 22) * .55);
    for (let z = 3; z <= 44; z++) {
      const frame = y === 22 || y === 30 || z === 3 || z === 44;
      g.set(xw, y, z, frame ? (y === 30 ? C.chromeL : C.chrome) : ((xw + y + z) % 7 === 0 || (y + z) % 11 === 0 ? C.glassL : C.glass));
    }
    if (y > 22 && y < 29) for (const z of [3, 44]) for (let x = xw - 4; x < xw; x++) if (y <= 28 - (xw - x) * .7) g.set(x, y, z, x === xw - 4 ? C.chrome : C.glassL);
  }
  // 운전석 쪽 사이드미러
  box(g, 84, 22, 1, 85, 24, 2, C.chrome);
  // 꼬리 지느러미 (뒤로 갈수록 솟아오름, 꼭대기는 얇은 날 + 크롬 선) + 총알 미등 두 개
  const finTop = x => 21 + (46 - x) * .29;           // 지느러미 윗선 (뒤로 갈수록 높아져 끝은 약 1.5m)
  for (let x = 1; x <= 46; x++) {
    const ft = Math.round(finTop(x));
    for (let y = top(x) + 1; y <= ft; y++) for (const [za, zb] of [[1, 3], [D - 4, D - 2]]) for (let z = za; z <= zb; z++) {
      if (y >= ft - 1 && (z === za || z === zb) && y > top(x) + 1) continue;          // 꼭대기는 얇은 날
      g.set(x, y, z, paint(x, y, z));
    }
  }
  for (let x = 4; x <= 34; x++) for (const z of [3, D - 4]) if (g.get(x, top(x), z) >= 0) g.set(x, top(x), z, C.chrome);   // 트렁크 가장자리 크롬 (지느러미 안쪽 선)
  for (const zc of [2, D - 3]) for (const yc of [26, 30.5]) for (let x = 0; x <= 4; x++) for (let y = Math.floor(yc - 2); y <= Math.ceil(yc + 2); y++) for (let z = zc - 2; z <= zc + 2; z++) {   // 총알 미등 두 개 (뒤로 튀어나옴)
    const d = Math.hypot(y + .5 - yc, z + .5 - zc - .5);
    if (d > 2 - (x === 0 ? .8 : 0)) continue;
    g.set(x, y, z, x <= 1 && d < 1.2 ? C.tailL : d > 1.5 ? C.chrome : C.tail);
  }
  // 뒤 범퍼 + 배기구 + 번호판
  box(g, 0, 4, 3, 3, 10, D - 4, (x, y) => y === 10 || x === 0 ? C.chromeL : C.chrome);
  for (const z of [12, 35]) box(g, 0, 6, z, 0, 7, z + 1, C.grille);
  box(g, 1, 12, 19, 1, 15, 28, C.plate);
  // 접힌 캔버스 지붕 (뒷좌석 뒤)
  for (let x = 29; x <= 35; x++) for (let y = 22; y <= 25; y++) for (let z = 4; z <= 43; z++) if (y < 25 || (z > 5 && z < 42 && x > 29 && x < 35)) g.set(x, y, z, (x + y) % 3 ? C.canvas : C.canvasD);
  // 앞: 큰 크롬 범퍼(옆으로 감쌈) + 총알 범퍼 + 격자 그릴 + 둥근 전조등 넷 + 보닛 장식
  box(g, 125, 4, 2, 131, 10, D - 3, (x, y) => y === 10 || x === 131 ? C.chromeL : y === 4 ? C.chromeD : C.chrome);
  for (const z of [1, D - 2]) box(g, 118, 5, z, 126, 9, z, C.chrome);
  for (const zc of [11, D - 12]) for (let x = 128; x <= 131; x++) { const rr = 2 - (x - 128) * .45; for (let y = 10; y <= 14; y++) for (let z = zc - 2; z <= zc + 2; z++) if (Math.hypot(y + .5 - 12, z + .5 - zc) < rr + .4) g.set(x, y, z, C.chromeL); }
  for (let y = 11; y <= 16; y++) for (let z = 7; z <= D - 8; z++) for (const x of [126, 127]) g.set(x, y, z, x === 127 && (y + z) % 2 ? C.grille : (y === 11 || y === 16 ? C.chromeL : C.chromeD));
  for (const zc of [4.5, 9, D - 9, D - 4.5]) for (let y = 13; y <= 19; y++) for (let z = Math.floor(zc - 2); z <= Math.ceil(zc + 2); z++) {
    const d = Math.hypot(y + .5 - 16, z + .5 - zc);
    if (d > 2) continue;
    g.set(125, y, z, C.chrome); g.set(126, y, z, d > 1.3 ? C.chrome : C.lens);
  }
  box(g, 120, 19, 23, 123, 20, 24, (x, y) => y === 20 && x < 122 ? -2 : C.chromeL);
  // 옆 크롬 몰딩(긴 창), 문턱 크롬, 실내 테두리 크롬, 문 이음선·손잡이
  for (let x = 10; x <= 122; x++) for (const s of [0, 1]) { const k = zIn(x, 14); const z = s ? D - 1 - k : k; if (g.get(x, 14, z) >= 0 && g.get(x, 14, z) !== C.well) g.set(x, 14, z, (x % 11) ? C.chrome : C.chromeL); }
  for (let x = 33; x <= 95; x++) for (const z of [2, D - 3]) if (g.get(x, 6, z) >= 0) g.set(x, 6, z, C.chrome);
  for (let x = 34; x <= 88; x++) for (const z of [3, D - 4]) if (g.get(x, 22, z) >= 0) g.set(x, 22, z, C.chromeL);
  for (const x of [56, 87]) for (let y = 7; y <= 21; y++) for (const z of [1, D - 2]) if (g.get(x, y, z) >= 0 && g.get(x, y, z) !== C.chrome) g.set(x, y, z, shadeC(paint(x, y, z), .62));
  for (const z of [1, D - 2]) box(g, 81, 19, z, 84, 19, z, C.chromeL);
}
// 흰 띠 타이어 바퀴 (지름 0.76m, 바깥면 z=6). 돌아가는 게 보이게 휠캡에 세 갈래 스피너 + 타이어 옆면 흙 자국
function paintCadWheel(g) {
  for (let x = 0; x < 18; x++) for (let y = 0; y < 18; y++) {
    const dx = x + .5 - 9, dy = y + .5 - 9, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    if (d > 8.4) continue;
    for (let z = 0; z <= 6; z++) {
      let c;
      if (d > 6.3) c = z === 6 && Math.cos(a * 3) > .93 ? 0x4a4236 : ((Math.floor((a + 3.2) * 6) + z) % 2 ? 0x1c1b1a : 0x262422);   // 타이어 + 흙 자국 세 군데
      else if (z < 5) c = 0x222020;
      else if (d > 4.5) c = z === 6 ? (d > 6 ? 0x9e988a : 0xc8c2b0) : 0x1c1b1a;   // 흰 띠
      else if (z === 5) c = CAD.chromeD;
      else if (d < 1.3) c = CAD.chromeD;
      else if (Math.abs(Math.sin(a * 1.5)) < .22 && d < 4) c = 0x3a3832;                // 스피너 날
      else c = Math.floor((a + 3.2) * 4) % 2 ? CAD.chrome : CAD.chromeL;
      g.set(x, y, z, c);
    }
  }
}
ENV_BUILDERS.cadBody = r => model(r, 132, 36, 48, [66, 0, 24], g => { paintCadillac(g); for (let x = CAD_NOSE; x < 132; x++) for (let y = 0; y < 36; y++) for (let z = 0; z < 48; z++) g.set(x, y, z, -1); }, 2);
ENV_BUILDERS.cadNose = r => model(r, 132, 36, 48, [66, 0, 24], g => { paintCadillac(g); for (let x = 0; x < CAD_NOSE; x++) for (let y = 0; y < 36; y++) for (let z = 0; z < 48; z++) g.set(x, y, z, -1); }, 2);
ENV_BUILDERS.cadWheel = r => model(r, 18, 18, 7, [9, 9, 7], paintCadWheel, 1);
// 보너스 스테이지 캐딜락 앞 회전 톱날 (2026-12-01 사용자 요청 '살벌한 회전톱날'): 지름 30칸(1.35m), 날카로운 톱니 24개, 붉은 위험 띠, 볼트 박힌 허브
function paintCadSaw(g) {
  const N = 24;
  for (let x = 0; x < 30; x++) for (let y = 0; y < 30; y++) {
    const dx = x + .5 - 15, dy = y + .5 - 15, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const f = ((a + Math.PI) / (Math.PI * 2) * N) % 1;   // 톱니 하나 안에서의 위치 (0 → 1: 천천히 올라가다 뚝 떨어지는 톱니)
    const rim = 12.2 + f * 2.8;                          // 톱니 끝까지의 반지름
    if (d > rim) continue;
    for (let z = 0; z < 3; z++) {
      let c;
      if (d > 12.2) c = f > .75 ? 0xf2f0ea : 0xb9bcc0;              // 톱니: 끝은 번쩍이는 날
      else if (d > 11.2) c = 0x6f7378;                              // 톱니 뿌리 (어두운 홈)
      else if (d > 9.6) c = (Math.floor((a + 3.2) * 8) % 2) ? 0xa01a14 : 0xd9c21c;   // 붉은·노란 위험 띠
      else if (d > 3.2) c = (Math.abs(Math.sin(a * 3)) < .12) ? 0x55595e : (z === 2 ? 0x9da2a8 : 0x7d8288);   // 강철 원판 + 방사형 홈 3줄
      else if (d > 2.2) c = Math.abs(Math.sin(a * 3)) > .9 ? 0xe8e4d8 : 0x2a2a2c;   // 허브 볼트 6개
      else c = 0x3a3a3c;
      g.set(x, y, z, c);
    }
  }
}
ENV_BUILDERS.cadSaw = r => model(r, 30, 30, 3, [15, 15, 1.5], paintCadSaw, 1);
// 톱날 받침대: 범퍼에서 톱날 축까지 뻗은 강철 각재
ENV_BUILDERS.cadSawArm = r => model(r, 22, 3, 3, [0, 1.5, 1.5], g => { for (let x = 0; x < 22; x++) for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) g.set(x, y, z, y === 2 ? 0x5c5f63 : (x % 6 === 0 ? 0xd9c21c : 0x3c3f43)); }, 1);

// ---------------------------------------------------------------- [nycvis] 2026-12-03 폐허 뉴욕 거리 이야기 소품 (판정 없음, 인도 위 장식)
// 마른 잡초 덤불: 보도 틈·벽 밑에서 자란 바랜 풀 (폭 0.7m)
ENV_BUILDERS.weeds = r => model(r, 16, 12, 16, [8, 0, 8], g => {
  const G = [0x6a6646, 0x5a5a3c, 0x7a7050, 0x8a7c58, 0x4e5236];
  for (let n = 0; n < 22; n++) {
    const a = hash3(n, 1, 9) * 6.28, rr = hash3(n, 2, 9) * 5.5, x = 8 + Math.cos(a) * rr, z = 8 + Math.sin(a) * rr;
    const h = 3 + (hash3(n, 3, 9) * 8 | 0), lean = (hash3(n, 4, 9) - .5) * .5, c = G[n % G.length];
    for (let y = 0; y < h; y++) g.set(Math.round(x + lean * y), y, Math.round(z + lean * y * .5), y > h - 3 && n % 3 === 0 ? 0x9a8a62 : c);
  }
}, 1);
// 젖어 찌그러진 종이 상자 더미 (테이프 줄, 꺼진 뚜껑, 쏟아진 쓰레기)
ENV_BUILDERS.cardboard = r => model(r, 30, 16, 22, [15, 0, 11], g => {
  const B = [0x8a7050, 0x7a6244, 0x947a58];
  const crate = (x0, y0, z0, w, h, d, c, sag) => box(g, x0, y0, z0, x0 + w - 1, y0 + h - 1, z0 + d - 1, (x, y, z) => {
    if (y === y0 + h - 1 && sag && Math.abs(x - x0 - w / 2) < w / 3 && Math.abs(z - z0 - d / 2) < d / 3) return -2;   // 꺼진 뚜껑
    let k = c;
    if (Math.abs(x - x0 - (w >> 1)) < 1 && y === y0 + h - 1) k = 0xa89a7a;   // 테이프
    if (y < y0 + 3) k = mixC(k, 0x3a3026, .4);                           // 바닥에서 스민 물
    if (n2(x * .4, y * .4 + z * .3, 6) > .72) k = shadeC(k, .8);
    return k;
  });
  crate(2, 0, 3, 12, 9, 11, B[0], true); crate(14, 0, 8, 13, 7, 12, B[1], false); crate(6, 9, 5, 9, 6, 8, B[2], false);
  for (let n = 0; n < 14; n++) g.set(20 + (hash3(n, 5, 1) * 9 | 0), 0, 2 + (hash3(n, 6, 1) * 6 | 0), [0xb8b09a, 0x3a3a3c, 0x6a5a4a][n % 3]);   // 쏟아진 쓰레기
}, 1);
// 폐타이어 더미: 셋을 쌓고 하나는 기대어 섬
ENV_BUILDERS.tires = r => model(r, 32, 22, 20, [16, 0, 10], g => {
  const T = (x, y, z) => (x + y + z) % 4 ? 0x1e1d1c : 0x2a2826;
  for (let i = 0; i < 3; i++) { const cx = 10 + (i % 2), cz = 10 - (i % 2), y0 = i * 4; cyl(g, 'y', cx, cz, 7.5, y0, y0 + 3, (x, y, z) => Math.hypot(x + .5 - cx, z + .5 - cz) < 3.6 ? -2 : T(x, y, z)); }
  cyl(g, 'z', 24, 8, 7.5, 6, 9, (x, y, z) => Math.hypot(x + .5 - 24, y + .5 - 8) < 3.6 ? (z === 8 ? 0x5a5650 : -2) : T(x, y, z));   // 기댄 타이어 (녹슨 휠)
}, 1);
// 길가에 버린 매트리스: 누렇게 바래고 얼룩진 천, 누빔 점, 한쪽이 접혀 올라감 (2 × 1m)
ENV_BUILDERS.mattress = r => model(r, 44, 9, 22, [22, 0, 11], g => {
  box(g, 0, 0, 0, 43, 3, 21, (x, y, z) => {
    let c = (y === 1) ? 0x8a8070 : 0xa89a84;                            // 옆 띠
    if (y === 3 && x % 4 === 2 && z % 4 === 2) c = 0x8a7e6a;            // 누빔
    const s = n2(x * .18, z * .18, 12);
    if (s > .62) c = mixC(c, 0x6a5638, Math.min(1, (s - .62) * 2.6));    // 누런 얼룩
    if (n2(x * .3, z * .3, 31) > .8) c = mixC(c, 0x3a3228, .5);          // 더러운 자국
    return c;
  });
  for (let x = 34; x < 44; x++) for (let z = 0; z < 22; z++) { const y = 4 + Math.round((x - 34) * .5); g.set(x, y, z, 0xa09280); g.set(x, y - 1, z, 0x8a8070); }   // 접혀 올라간 끝
  for (const [x, z] of [[12, 21], [26, 21], [33, 21]]) for (let y = 0; y < 3; y++) g.set(x, y, z, 0x6a6a64);   // 튀어나온 스프링
}, 1);
