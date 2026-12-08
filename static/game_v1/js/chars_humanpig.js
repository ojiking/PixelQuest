// 인간돼지 (육포 공장 사육 포로) 고밀도 복셀 모델 — 복셀 4.5cm
// 기준: docs/art/meatfactory/c3v2_humanpigs.webp, c4v2_leash_pair.webp
// 가축처럼 길러진 사람: 빡빡 민 대머리, 핏기 없는 분홍빛 마른 몸에 붉은 긁힌 자국(숫자 세는 막대 표시),
// 튀어나온 눈, 비뚤어진 이빨로 으르렁대며 피 섞인 침, 코를 꿴 굵은 쇠 코뚜레(짧은 사슬이 늘어짐),
// 귀에 번호 붙은 놋쇠 귀표, 징 박힌 쇠 목걸이, 더러운 삼베 허리두르개, 손목·발목 붕대.
// 사냥개처럼 네 발(손·발)로 달린다 — 사람 얼굴 (돼지코 아님).
//
// 다른 캐릭터(서 있는 사람 뼈대)와 달리 '기본 자세 = 네 발 자세'인 전용 뼈대:
//  · 몸통은 가로로 누운 모양으로 만들고, 엉덩이 관절에 붙음 (몸통 rz = 앞쪽을 들어 올리는 기울기)
//  · 머리·팔(앞다리)은 몸통에 붙은 자식 부위 (parent: 'torso') → 몸통이 기울면 같이 움직임
//  · 다리(뒷다리)는 엉덩이 높이에서 아래로 매달림. 무릎을 굽힌 자세는 actor.js crawlPose가 잡음
// 부위 이름(head, torso, armF/B, handF/B, legF/B, shinF/B)은 사람과 같아서 판정·절단·조각은 그대로 동작.
import { CRAWL } from './config.js';
import { VoxGrid, meshGrid, hash3 } from './voxel.js';
import { H, shade, desat, pick, ell, mul, recolor, Sub, faceBase } from './chars_hd.js';

const WOUND = [0xc81e24, 0x9e1219, 0xe0382c, 0xb3161d];
// ---------------------------------------------------------------- 색
const SKIN = 0xd8b0a0;                     // 핏기 없는 분홍빛 살 (빨강으로 읽히지 않게 희멀겋게 — 선명한 빨강은 피뿐)
const SKIN_D = desat(shade(SKIN, .86), .3), SKIN_L = shade(SKIN, 1.06);
const DIRT = 0x9a8a72, BRUISE = 0x968080;  // 때·멍 (채도 낮게)
const RAW = 0xa0685c;                      // 까진 손끝·발끝·무릎 (피보다 탁한 살빛)
const SCAR = 0x6e3428;                     // 긁어 새긴 막대 표시 (마른 피 색, 피보다 어둡고 탁하게)
const IRON = 0x56524e, IRON_D = 0x3a3634, IRON_L = 0x8a8682, STUD = 0xa8a69e;
const BRASS = 0xa8843e, BRASS_D = 0x6e5424;
const BURLAP = 0x8a7a58, BURLAP_D = 0x6a5c40, BURLAP_L = 0xa49470;
const WRAP = 0xb8ac92, WRAP_D = 0x8e8270;
const BLOOD = 0xb01a1e;

// 살: 분홍 바탕에 때·멍 얼룩
const skinAt = (x, y, z) => {
  const h = hash3(x * 3 + 1, y * 7 + 2, z * 5 + 3);
  if (h < .04) return DIRT;
  if (h < .06) return BRUISE;
  return pick(x, y, z, SKIN, SKIN_D, SKIN_L, .18, .1);
};
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const wrapAt = (x, y, z) => (y + Math.floor(z / 2)) % 3 === 0 ? WRAP_D : pick(x, y, z, WRAP, shade(WRAP, .9), shade(WRAP, 1.06));

// 바깥 면의 복셀만 칠하기: (x,y)에서 z 방향 끝(옆면) / 위에서 아래로 첫 복셀
function sideZ(g, x, y, sgn, z0, z1, c) {
  if (sgn > 0) { for (let z = z1; z >= z0; z--) if (g.get(x, y, z) >= 0) { g.set(x, y, z, c); return z; } }
  else for (let z = z0; z <= z1; z++) if (g.get(x, y, z) >= 0) { g.set(x, y, z, c); return z; }
  return -1;
}
function topY(g, x, z, y0, y1) { for (let y = y1; y >= y0; y--) if (g.get(x, y, z) >= 0) return y; return -1; }

// 사슬: 고리를 번갈아 눕혔다 세웠다 하며 점 a → b로 (dir 방향 바깥 면 두께 2)
function chain(g, pts, cz, c = IRON, cl = IRON_L) {
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i], flat = i % 2 === 0;
    if (flat) { g.set(x, y, cz - 1, c); g.set(x, y, cz + 1, c); g.set(x, y + 1, cz, cl); g.set(x, y - 1, cz, c); }
    else { g.set(x, y, cz, cl); g.set(x + 1, y, cz, c); g.set(x - 1, y, cz, c); }
  }
}

// ---------------------------------------------------------------- 팔·다리 틀
// 층(y)마다 타원 단면: prof(y) → [cx, rx, rz] (없으면 비움). 격자 w × h × d, z 가운데 d/2
function limb(w, h, d, prof, paint) {
  const g = new VoxGrid(w, h, d), cz = d / 2;
  for (let y = 0; y < h; y++) {
    const p = prof(y); if (!p) continue;
    const [cx, rx, rz] = p;
    for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
      if (((x + .5 - cx) / rx) ** 2 + ((z + .5 - cz) / rz) ** 2 <= 1) g.set(x, y, z, paint(x, y, z));
    }
  }
  return g;
}

// ---------------------------------------------------------------- 조립 도우미 (chars_hd.js assemble의 mk와 같음 + 상처면 지정 함수)
function mkPart(r, grid, origin, jointFn, farFn = null) {
  const opt = { ao: true };
  const paint = (g, f) => { for (let z = 0; z < grid.d; z++) for (let y = 0; y < grid.h; y++) for (let x = 0; x < grid.w; x++) if (grid.get(x, y, z) >= 0 && f(x, y, z)) g.set(x, y, z, WOUND[(x * 7 + z * 3 + y) % WOUND.length]); };
  const copy = () => { const g = new VoxGrid(grid.w, grid.h, grid.d); g.data.set(grid.data); return g; };
  const cut = copy(); paint(cut, jointFn);
  const stump = new VoxGrid(grid.w, grid.h, grid.d); paint(stump, jointFn);
  const out = { ...meshGrid(r, grid, H, origin, opt), cut: meshGrid(r, cut, H, origin, opt), stump: meshGrid(r, stump, H, origin).mesh };
  if (farFn) {
    const tb = copy(); paint(tb, jointFn); paint(tb, farFn);
    const b = copy(); paint(b, farFn);
    out.cutTB = meshGrid(r, tb, H, origin, opt);
    out.cutB = meshGrid(r, b, H, origin, opt);
  }
  return out;
}
const row = y0 => (x, y) => y === y0;
function slice(g, y0, y1) {
  const o = new VoxGrid(g.w, y1 - y0 + 1, g.d);
  for (let z = 0; z < g.d; z++) for (let y = y0; y <= y1; y++) for (let x = 0; x < g.w; x++) o.set(x, y - y0, z, g.get(x, y, z));
  return o;
}

// =====================================================================================
// 인간돼지. o.fat = 뚱뚱한 변종 (배가 바닥까지 처진 큰 체구 — 아직 적으로 쓰지 않음, 'humanpig_fat')
// 다른 스테이지 변종용 선택 사항 (기본값이면 예전 모델과 똑같음 — 지옥 나이트클럽 애완 인간돼지 chars_nightclub.js 'bigpig'가 씀):
//  o.ring === false → 쇠 코뚜레·사슬 없음 / o.tag === false → 놋쇠 귀표 없음 / o.loin === false → 삼베 허리두르개 없음
//  o.headDeco(s, ctx) / o.torsoDeco(t, ctx) / o.armDeco(g, front, ctx) / o.legDeco(g, ctx) → 부위 격자에 장식을 덧칠
// =====================================================================================
export function buildHumanpig(r, o = {}) {
  const fat = o.fat ? 1 : 0, C = CRAWL;
  const TK = 1 + fat * .45, LK = 1 + fat * .35;         // 몸통 굵기 / 팔다리 굵기 배율
  // ---- 뼈대 수치 (칸)
  const L = 21 + fat * 2;                                // 몸통 길이 (엉덩이 → 어깨)
  const AU = 7, AL = 9, LU = 8, LL = 10;                 // 위팔·아래팔(손 포함) / 허벅지·정강이(발 포함)

  // ================================================================ 머리 (뱀돌이 얼굴 좌표: 정면 x=17, z 3..14)
  const hg = new VoxGrid(32, 36, 30), s = new Sub(hg, 5, 14, 6);   // 아래로 14칸 여유 (코뚜레 사슬)
  faceBase(s, { skin: SKIN, mouth: 'snarl', brow: 0x5a3a2e, cranium: 4.5, wild: true, eyeH: 3, eyeY: 4, thickBrow: true, top: 9,
    scalp: (x, y, z) => hash3(x, y, z) < .18 ? 0xa88676 : hash3(x + 3, y, z) < .1 ? SKIN_D : SKIN });   // 빡빡 민 머리(거뭇한 그루터기)
  // 둥근 두개골: 상자 모서리를 깎고 뒤통수를 불룩하게 (옆에서 봐도 상자가 아닌 둥근 대머리)
  for (let y = 0; y <= 12; y++) for (let z = 2; z <= 15; z++) for (let x = 6; x <= 9; x++) {
    const dz = Math.max(0, Math.abs(z - 8.5) - 3.5), dx = 9.5 - x, dy = Math.max(0, y - 7);
    if (dz * dz + dx * dx * .8 + dy * dy * .6 > 9 && s.get(x, y, z) >= 0) s.set(x, y, z, -1);
  }
  ell(s, 9.2, 6.5, 8.5, 3.6, 5.2, 5.4, (x, y, z) => hash3(x, y, z) < .15 ? 0xa88676 : SKIN, (x, y, z) => s.get(x, y, z) < 0 && y >= 1);
  for (let y = 0; y <= 9; y++) for (const z of [3, 14]) if (y >= 7) { recolor(s, 17, y, z, -1); }
  // 홀쭉한 볼: 광대 아래를 어둡게 파냄
  for (let y = 1; y <= 3; y++) for (const z of [3, 4, 13, 14]) mul(s, 17, y, z, .8);
  // 튀어나온 눈: 흰자를 한 칸 앞으로 + 핏발
  for (const [z0, pz] of [[4, 6], [11, 11]]) {
    s.fill(18, 4, z0, 18, 6, z0 + 2, 0xeee6d8); s.set(18, 5, pz, 0x16100c); s.set(18, 6, pz, 0x2a1a14);
    s.set(18, 4, z0 + (pz === 6 ? 0 : 2), 0xc87a70);                                    // 핏발
  }
  for (let z = 3; z <= 14; z++) { recolor(s, 19, 7, z, 0x4a2e24); recolor(s, 19, 8, z, 0x4a2e24); }   // 찌푸린 굵은 눈썹 (눈 위로 덮음)
  for (let z = 3; z <= 14; z++) if (z <= 7 || z >= 10) s.set(19, 7, z, 0x4a2e24);
  // 입: 크게 벌려 으르렁 — 비뚤어진 누런 이빨 + 안쪽 붉은 입속 + 피 섞인 침
  const TEETH = [0xd8cca4, 0xc4b688, 0xe6dcbc];
  for (let z = 5; z <= 12; z++) {
    s.set(17, 0, z, 0x5a1a16); s.set(17, 1, z, 0x3a1210); s.set(17, 2, z, 0x6a1c18);
    s.set(17, 3, z, TEETH[(z * 7) % 3]);
    if (z % 2 === 0 || z === 7) s.set(17, 2, z, TEETH[(z * 5) % 3]);                     // 위 이빨이 들쭉날쭉 내려옴
    if (z % 3 === 1) s.set(17, 0, z, TEETH[(z * 3) % 3]);                                 // 아래 이빨
  }
  s.set(18, 3, 6, TEETH[0]); s.set(18, 2, 6, TEETH[1]); s.set(18, 3, 11, TEETH[2]); s.set(18, 2, 11, TEETH[0]); s.set(18, 1, 11, TEETH[1]);   // 삐져나온 송곳니
  s.fill(16, 0, 6, 16, 2, 11, 0x4a1412);                                                   // 입속 그늘
  s.fill(12, -1, 5, 18, -1, 12, SKIN); s.fill(14, -2, 6, 18, -2, 11, SKIN_D);              // 벌린 아래턱 (주걱턱처럼 앞으로 튀어나옴)
  for (let z = 6; z <= 11; z++) { s.set(18, 0, z, z % 2 ? TEETH[1] : 0x3a1210); s.set(17, 0, z, 0x3a1210); }   // 아랫니가 위로 솟음
  for (const [z, n] of [[5, 2], [12, 3]]) for (let i = 1; i <= n; i++) s.set(17, -1 - i, z, i === n ? BLOOD : shade(BLOOD, .85));   // 침 섞인 피가 줄줄
  // 코: 넓적한 사람 코 + 콧구멍
  s.fill(18, 3, 7, 19, 5, 10, SKIN); s.fill(19, 4, 8, 19, 5, 9, SKIN_L); s.set(19, 3, 7, 0x3a1a14); s.set(19, 3, 10, 0x3a1a14);
  // 쇠 코뚜레: 콧구멍 사이를 꿴 굵은 고리 (옆에서 보이도록 x-y 평면, 두께 2칸) — 입 앞에 늘어짐
  const RX = 21.6, RY = .6, RR = 3.7;
  if (o.ring !== false) {
  for (let y = -3; y <= 5; y++) for (let x = 16; x <= 25; x++) {
    const d = Math.hypot(x + .5 - RX, y + .5 - RY);
    if (d >= RR - 1.1 && d <= RR + .35 && x >= 19 && y <= 4) for (let z = 8; z <= 9; z++) s.set(x, y, z, y > 2 ? IRON_L : (x + y) % 3 ? IRON : IRON_D);
  }
  // 코뚜레에 매달린 짧은 사슬 (아래로 늘어지다 살짝 뒤로 휨) — 고개를 들어도 실루엣 밑으로 삐져나옴
  chain(s, [[22, -4], [22, -6], [22, -8], [21, -10], [21, -12]], 8);
  s.set(21, -13, 8, IRON_D); s.set(21, -13, 9, IRON_D);
  }
  // 귀: 크고 바깥으로 벌어진 귀 + 카메라 쪽(+z) 귀에 놋쇠 귀표 (번호 찍힘)
  for (const z of [1, 16]) { s.fill(10, 3, z, 13, 7, z, SKIN); s.fill(11, 4, z, 12, 6, z, SKIN_D); }
  if (o.tag !== false) {
  s.fill(10, -1, 17, 13, 3, 17, BRASS); s.fill(10, -1, 18, 13, 3, 18, BRASS_D);
  for (const [x, y] of [[11, 2], [11, 0], [12, 1], [12, -1]]) s.set(x, y, 17, 0x3a2a14);   // 숫자 자국
  s.set(11, 4, 17, IRON_L); s.set(12, 4, 17, IRON_L);                                       // 귀를 뚫은 핀
  }
  // 머리 흉터: 정수리를 가로지르는 꿰맨 자국 + 긁은 막대 표시
  for (let x = 8; x <= 16; x++) { const y = topY(s, x, 10, 9, 16); if (y >= 0) { s.set(x, y, 10, SCAR); if (x % 2) s.set(x, y, 11, 0xd8ccb8); } }
  for (const x of [10, 12, 14]) for (let z = 4; z <= 6; z++) { const y = topY(s, x, z, 9, 16); if (y >= 0) s.set(x, y, z, SCAR); }
  o.headDeco?.(s, { chain, topY, SKIN, IRON, IRON_D, IRON_L, STUD });
  const head = { g: hg, origin: [9 + 5, 5 + 14, 8.5 + 6] };   // 뒤통수 가운데 높이(목 자리)가 관절 → 머리가 어깨 높이에서 앞으로 쑥 나옴

  // ================================================================ 몸통 (가로로 누운 모양, 앞 = +x)
  const PX = 6, PY = 9, PZ = 4, TW = Math.round(16 * (1 + fat * .5)), Dz = TW, BH = 11 + fat * 4;
  const tg = new VoxGrid(L + PX + 6, BH + PY + 8, Dz + 2 * PZ), t = new Sub(tg, PX, PY, PZ);
  const czT = Dz / 2, cyT = BH / 2;
  // 단면 모양 (x마다): 엉덩이 → 홀쭉한 허리 → 깊은 갈비뼈 가슴 → 둥근 어깨
  const prof = x => {
    const u = x / (L - 1), chest = smooth(.35, .7, u), endR = 1 - .28 * smooth(.85, 1, u) - .22 * (1 - smooth(0, .14, u));
    const tuck = fat ? 0 : smooth(.12, .3, u) * (1 - chest);         // 홀쭉하게 말려 올라간 허리 (사냥개처럼 배 아래가 비어 보이게)
    const sag = fat ? Math.sin(Math.PI * Math.min(1, u * 1.1)) : 0;  // 뚱보: 바닥까지 처진 배
    const ry = (4.0 + 1.4 * chest - 1.0 * tuck) * endR * TK + 3.0 * sag;
    const rz = (6.6 - 1.0 * smooth(.15, .4, u) * (1 - chest) + 1.0 * chest) * endR * (1 + fat * .6);
    const cy = cyT - .7 * chest + 1.0 * tuck - 3.2 * sag;            // 가슴은 아래로 처지고 허리 밑은 올라감
    return { ry, rz, cy };
  };
  for (let x = 0; x < L; x++) {
    const p = prof(x);
    for (let y = -6; y < BH + 6; y++) for (let z = -2; z < Dz + 2; z++) {
      if (((y + .5 - p.cy) / p.ry) ** 2 + ((z + .5 - czT) / p.rz) ** 2 <= 1) t.set(x, y, z, skinAt(x, y, z));
    }
  }
  // 등뼈 마디 (등 위로 도드라짐) + 갈비뼈 줄 (옆구리) + 견갑골
  for (let x = 2; x < L - 2; x += 2) { const y = topY(t, x, Math.floor(czT), -6, BH + 6); if (y >= 0) { t.set(x, y + 1, Math.floor(czT), SKIN_L); t.set(x, y + 1, Math.ceil(czT) - 1, SKIN); } }
  if (!fat) for (let x = Math.round(L * .5); x < L - 2; x += 2) for (let y = 0; y < BH; y++) { mul(t, x, y, 0, .82); mul(t, x, y, Dz - 1, .82); for (const z of [1, Dz - 2]) mul(t, x, y, z, .88); }
  for (const zc of [czT - 3.2, czT + 3.2]) ell(t, L - 4.5, prof(L - 4).cy + prof(L - 4).ry - .6, zc, 2.6, 1.6, 2.2, skinAt, (x, y, z) => t.get(x, y, z) < 0);
  // 배: 아래쪽은 어둡게 (그늘 + 때)
  for (let x = 0; x < L; x++) for (let z = 0; z < Dz; z++) for (let y = -6; y < cyT - 1; y++) if (t.get(x, y, z) >= 0 && t.get(x, y - 1, z) < 0) { t.set(x, y, z, shade(t.get(x, y, z), .82)); break; }
  if (fat) for (let x = 3; x < L - 2; x++) for (let z = 3; z < Dz - 3; z++) { const y = (() => { for (let y = -6; y < BH; y++) if (t.get(x, y, z) >= 0) return y; return -99; })(); if (y > -99 && (x + z) % 4 === 0) t.set(x, y, z, BRUISE); }   // 늘어진 뱃살 주름
  // 긁어 새긴 막대 표시 (옆구리 양쪽): 세로 4줄 + 가로지르는 1줄 → 날짜를 세듯 몸에 새김
  const tally = (x0, y0, sgn, n = 4) => {
    for (let i = 0; i < n; i++) for (let y = y0; y < y0 + 4; y++) sideZ(t, x0 + i * 2, y, sgn, -2, Dz + 1, SCAR);
    for (let i = 0; i <= n * 2; i++) sideZ(t, x0 - 1 + i, y0 + Math.round(i * 3 / (n * 2)), sgn, -2, Dz + 1, SCAR);   // 비스듬히 긋는 다섯 번째 줄
  };
  tally(Math.round(L * .3), Math.round(cyT - 1), 1); tally(Math.round(L * .35), Math.round(cyT - 1), -1);
  for (let i = 0; i < 4; i++) { const y = topY(t, L - 7 + i, Math.round(czT) + 2 - i, 0, BH + 6); if (y >= 0) t.set(L - 7 + i, y, Math.round(czT) + 2 - i, SCAR); }   // 등에 X자 상처
  for (let i = 0; i < 4; i++) { const y = topY(t, L - 7 + i, Math.round(czT) - 2 + i, 0, BH + 6); if (y >= 0) t.set(L - 7 + i, y, Math.round(czT) - 2 + i, SCAR); }
  // 징 박힌 쇠 목걸이: 몸통 앞 끝(목)을 두르는 두꺼운 고리
  {
    const p = prof(L - 2);
    for (let x = L - 2; x <= L; x++) for (let y = -6; y < BH + 6; y++) for (let z = -2; z < Dz + 2; z++) {
      const d = ((y + .5 - p.cy) / (p.ry * .9 + 1.2)) ** 2 + ((z + .5 - czT) / (p.rz * .78 + 1.2)) ** 2;
      if (d <= 1 && d >= .45) t.set(x, y, z, x === L - 1 ? ((y + z) % 4 === 0 ? STUD : IRON) : IRON_D);
    }
    // 목걸이 위 고리 + 등 위로 늘어진 끊어진 목줄 사슬 (네 발 실루엣 위로 한 번 솟음)
    const yt = topY(t, L - 1, Math.floor(czT), -6, BH + 8);
    const zc = Math.floor(czT);
    t.fill(L - 1, yt + 1, zc, L - 1, yt + 3, zc, IRON_L); t.set(L - 2, yt + 3, zc, IRON_L); t.set(L, yt + 3, zc, IRON_L); t.set(L - 1, yt + 4, zc, IRON);
    const pts = []; for (let i = 0; i < 6; i++) pts.push([L - 3 - i * 2, yt + 4 + Math.round(Math.sin(i * .9) * 1.2) - Math.floor(i / 2)]);
    chain(t, pts, zc);
  }
  // 삼베 허리두르개: 엉덩이를 두르는 띠 + 아래·뒤로 늘어진 너덜너덜한 자락 + 위로 삐친 올
  if (o.loin !== false) {
    const burl = (x, y, z) => (x + y * 3 + z) % 4 === 0 ? BURLAP_D : pick(x, y, z, BURLAP, BURLAP_D, BURLAP_L, .25, .15);
    for (let x = -1; x <= 4; x++) {
      const p = prof(Math.max(0, x));
      for (let y = -8; y < BH + 6; y++) for (let z = -3; z < Dz + 3; z++) {
        const d = ((y + .5 - p.cy) / (p.ry + 1)) ** 2 + ((z + .5 - czT) / (p.rz + 1)) ** 2;
        if (d <= 1 && t.get(x, y, z) < 0) t.set(x, y, z, burl(x, y, z));
        if (d <= 1 && d > .55) t.set(x, y, z, burl(x, y, z));
      }
    }
    // 아래로 늘어진 자락 (옆·뒤): 열마다 길이가 다른 너덜한 끝
    for (let x = -2; x <= 5; x++) for (let z = -3; z < Dz + 3; z++) {
      let y0 = -99; for (let y = -8; y < BH; y++) if (t.get(x, y, z) >= 0) { y0 = y; break; }
      if (y0 === -99) continue;
      const edge = z <= 0 || z >= Dz - 1 || x <= -1;
      if (!edge) continue;
      const n = 2 + Math.floor(hash3(x, 3, z) * 4);
      for (let i = 1; i <= n; i++) t.set(x, y0 - i, z, i === n ? BURLAP_D : burl(x, y0 - i, z));
    }
    for (let k = 0; k < 9; k++) {                                                           // 뒤로·위로 삐친 거친 올
      const z = Math.floor(hash3(k, 1, 7) * Dz), x = -2 - Math.floor(hash3(k, 2, 7) * 2), y = Math.round(cyT + (hash3(k, 3, 7) - .3) * 6);
      t.set(x, y, z, BURLAP_L); if (hash3(k, 4, 7) < .5) t.set(x - 1, y + 1, z, BURLAP);
    }
  }
  o.torsoDeco?.(t, { L, Dz, BH, czT, cyT, prof, topY, sideZ, chain, SKIN, IRON, IRON_D, IRON_L, STUD });
  // 몸통 원점 = 엉덩이 관절 (뒤에서 2.5칸, 가운데보다 1칸 아래)
  const hipV = [2.5, cyT - 1, czT];
  const torsoO = [hipV[0] + PX, hipV[1] + PY, hipV[2] + PZ];
  const shV = [L - 4.5, prof(L - 4).cy + .8], neckV = [L + .5, prof(L - 1).cy + 1.5];

  // ================================================================ 앞다리 (팔): 깡마른 위팔 + 굵은 아래팔 + 땅을 짚은 넓적한 손
  const AW = 13, AD = 8, acx = 4.2, AH = AU + AL;
  const armProf = y => {
    if (y >= 13) { const k = Math.sqrt(Math.max(0, 1 - ((y - 12.5) / 4) ** 2)); return [acx, (3.1 * k + .6) * LK, (3.1 * k + .6) * LK]; }   // 둥근 어깨
    if (y >= 10) return [acx + .2, 2.6 * LK, 2.6 * LK];          // 깡마른 위팔
    if (y === 9) return [acx, 2.4 * LK, 2.4 * LK];               // 팔꿈치
    if (y >= 5) return [acx + .3, (2.7 + (y - 5) * .05) * LK, 2.6 * LK];   // 아래팔
    if (y >= 3) return [acx + .2, 2.4 * LK, 2.4 * LK];           // 손목 (붕대)
    return null;
  };
  const mkArm = front => {
    const g = limb(AW, AH, AD, armProf, (x, y, z) => y >= 3 && y <= 4 ? wrapAt(x, y, z) : skinAt(x, y, z));
    // 손: 손바닥(3줄) + 앞으로 뻗은 손가락 네 개 + 엄지 — 끝은 까져서 붉음
    for (let y = 0; y <= 2; y++) for (let z = 1; z <= AD - 2; z++) for (let x = Math.round(acx - 2); x <= Math.round(acx + 2.5); x++) g.set(x, y, z, skinAt(x, y, z));
    for (const z of [1, 3, 5, 6]) for (let x = Math.round(acx + 3); x <= Math.round(acx + 6 - (z === 1 || z === 6 ? 1 : 0)); x++) {
      const tip = x >= Math.round(acx + 5 - (z === 1 || z === 6 ? 1 : 0));
      g.set(x, 0, z, tip ? RAW : SKIN_D); if (!tip) g.set(x, 1, z, skinAt(x, 1, z));
    }
    const tz = front ? 0 : AD - 1;                                // 엄지 (몸 안쪽)
    g.set(Math.round(acx + 2), 0, tz, SKIN_D); g.set(Math.round(acx + 3), 0, tz, RAW);
    for (let z = 1; z <= AD - 2; z++) recolor(g, Math.round(acx + 2.5), 2, z, RAW);   // 까진 손등 마디
    // 붕대 끝자락 + 위팔 긁힌 자국
    g.set(Math.round(acx - 2), 3, front ? AD - 1 : 0, WRAP_D); g.set(Math.round(acx - 3), 2, front ? AD - 1 : 0, WRAP);
    o.armDeco?.(g, front, { acx, AD, AH });
    return g;
  };
  const armGF = mkArm(true), armGB = mkArm(false);
  const armPart = g => ({
    U: mkPart(r, slice(g, AL, AH - 1), [acx, AU, AD / 2], row(AU - 1), row(0)),
    L: mkPart(r, slice(g, 0, AL - 1), [acx, AL, AD / 2], row(AL - 1)),
  });
  const aF = armPart(armGF), aB = armPart(armGB);

  // ================================================================ 뒷다리: 허벅지 + 정강이 + 땅에 평평히 닿게 미리 꺾은 맨발
  const LW = 14, LD = 8, lcx = 5, LHn = LU + LL;
  const shinAbs = C.thigh + C.knee;                               // 기본 자세의 정강이 각 (음수 = 발이 뒤로)
  const slope = Math.tan(-shinAbs);                               // 발바닥이 땅과 평평하도록 정강이 기준으로 들어 올림
  const legProf = y => {
    if (y >= 10) return [lcx, (3.3 + (y - 10) * .08) * LK, 3.2 * LK];    // 허벅지
    if (y >= 8) return [lcx - .1, 2.8 * LK, 2.8 * LK];                    // 무릎
    if (y >= 5) return [lcx - .5, (2.5 + (y - 5) * .12) * LK, 2.5 * LK];  // 종아리 (뒤로 볼록)
    if (y >= 3) return [lcx, 2.2 * LK, 2.2 * LK];                         // 발목 (붕대)
    return null;
  };
  const mkLeg = () => {
    const g = limb(LW, LHn, LD, legProf, (x, y, z) => y >= 3 && y <= 4 ? wrapAt(x, y, z) : skinAt(x, y, z));
    for (let u = -2; u <= 7; u++) {                               // 발: 뒤꿈치(u<0) → 발가락(u=7)
      const x = lcx + u, ys = Math.max(0, Math.round(u * slope * .9)), th = u <= 3 ? 3 : u <= 5 ? 2 : 1;
      for (let y = ys; y < ys + th; y++) for (let z = 1; z <= LD - 2; z++) {
        if (u >= 6 && z % 2 === 0) continue;                      // 발가락 사이 틈
        g.set(x, y, z, u >= 7 ? RAW : y === ys ? SKIN_D : skinAt(x, y, z));
      }
    }
    recolor(g, lcx + 2, 9, LD - 1, RAW); recolor(g, lcx + 2, 9, 0, RAW);   // 까진 무릎
    for (let i = 0; i < 3; i++) sideZ(g, lcx - 1 + i, 12 + i, 1, 0, LD - 1, SCAR);   // 허벅지 긁힌 자국 한 줄
    o.legDeco?.(g, { lcx, LD, LHn });
    return g;
  };
  const legG = mkLeg();
  const legP = {
    U: mkPart(r, slice(legG, LL, LHn - 1), [lcx, LU, LD / 2], row(LU - 1), row(0)),
    L: mkPart(r, slice(legG, 0, LL - 1), [lcx, LL, LD / 2], row(LL - 1)),
  };

  // ================================================================ 기본 네 발 자세 계산 (손·발이 땅에 닿도록 엉덩이 높이와 몸통 기울기를 구함)
  // 다리: 허벅지 각 C.thigh, 정강이 C.thigh+C.knee → 엉덩이 높이
  const hipY = LU * H * Math.cos(C.thigh) + LL * H * Math.cos(shinAbs);
  // 팔: 세계 기준 각 C.arm, 팔꿈치 C.elbow → 어깨 높이
  const shY = AU * H * Math.cos(C.arm) + AL * H * Math.cos(C.arm + C.elbow);
  // 몸통 안에서 어깨의 위치 (엉덩이 관절 기준, m) → 어깨가 shY에 오는 기울기
  const sx = (shV[0] - hipV[0]) * H, sy = (shV[1] - hipV[1]) * H, R = Math.hypot(sx, sy), phi = Math.atan2(sy, sx);
  const pitch = Math.asin(Math.max(-1, Math.min(1, (shY - hipY) / R))) - phi;
  const hipX = -C.hipBack * (1 + fat * .3);                       // 엉덩이를 뿌리(발 밑 원점)보다 뒤로 → 몸 가운데가 원점 근처
  const shZ = (prof(L - 3).rz * .82 + .4) * H, hipZ = (prof(2).rz * .55) * H;
  const headTop = (head.g.h - head.origin[1]) * H;                 // (대략) — 아래에서 실제 높이로 다시 계산
  // 머리 꼭대기의 세계 높이 (기본 자세, 고개 각 C.head)
  let topV = 0; for (let y = hg.h - 1; y >= 0 && !topV; y--) for (let z = 0; z < hg.d && !topV; z++) for (let x = 0; x < hg.w; x++) if (hg.get(x, y, z) >= 0) { topV = y + 1; break; }
  const nkx = (neckV[0] - hipV[0]) * H, nky = (neckV[1] - hipV[1]) * H;
  const neckWorldY = hipY + nkx * Math.sin(pitch) + nky * Math.cos(pitch);
  const height = neckWorldY + (topV - head.origin[1]) * H * Math.cos(pitch + C.head) + .02;
  void headTop;

  // 몸통: 관절(목 쪽 앞면)과 먼 쪽(엉덩이 아래)을 붉게 — 머리가 잘리면 앞면이 붉은 단면
  const torsoM = mkPart(r, tg, torsoO,
    (x, y, z) => x - PX >= L - 1 && Math.abs(y - PY - neckV[1] + 1) <= 3 && Math.abs(z - PZ - czT) <= 3.5,
    (x, y, z) => x - PX <= 1 && y - PY <= hipV[1]);
  const headM = mkPart(r, hg, head.origin, (x, y, z) => x - 5 <= 8 && Math.abs(y - 14 - 5) <= 3 && Math.abs(z - 6 - 8.5) <= 4)   // 뒤통수 목 자리;

  const tor = (v) => [(v[0] - hipV[0]) * H, (v[1] - hipV[1]) * H];
  const [shx, shy] = tor(shV), [nx, ny] = tor(neckV);
  return {
    height,
    armLen: AH * H, armULen: AU * H, handLen: AL * H,
    legLen: hipY, legULen: LU * H * Math.cos(C.thigh),             // 다리가 잘리면 몸이 내려앉는 양 (actor.js lowered) — 엉덩이 높이 기준
    armSpread: 0, legSpread: 0,
    crawl: { pitch, hipY, shY, side: (TW / 2) * H * .9, c: hipY, fat: !!fat },   // 네 발 뼈대 표시 + 기본 자세 값 (actor.js crawlPose)
    parts: {
      legB:  { ...legP.U, pivot: [hipX, hipY, -hipZ] },
      shinB: { ...legP.L, pivot: [0, -LU * H, 0], parent: 'legB' },
      armB:  { ...aB.U, pivot: [shx, shy, -shZ], parent: 'torso' },
      handB: { ...aB.L, pivot: [0, -AU * H, 0], parent: 'armB' },
      torso: { ...torsoM, pivot: [hipX, hipY, 0] },
      head:  { ...headM, pivot: [nx, ny, 0], parent: 'torso' },
      legF:  { ...legP.U, pivot: [hipX, hipY, hipZ] },
      shinF: { ...legP.L, pivot: [0, -LU * H, 0], parent: 'legF' },
      armF:  { ...aF.U, pivot: [shx, shy, shZ], parent: 'torso' },
      handF: { ...aF.L, pivot: [0, -AU * H, 0], parent: 'armF' },
    },
  };
}

export const HUMANPIG_BUILDERS = {
  humanpig: r => buildHumanpig(r),
  humanpig_fat: r => buildHumanpig(r, { fat: true }),   // 뚱뚱한 변종 (나중에 적으로 추가할 자리)
};
