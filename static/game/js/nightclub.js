// [nightclub] 지옥 나이트클럽 — 스테이지 조립 + 층(런웨이·납골당) 높이 + 성당 구조물 메시
// 거대한 고딕 성당을 개조한 클럽. 파트 = 성당의 방(config.js NIGHTCLUB_PARTS·NIGHTCLUB_ROOMS):
//   나르텍스(입구) → 신랑(유리 댄스 플로어·미러볼) → [측면 예배당 긴 바 · 중앙 통로 런웨이(높은 무대) · 애완 예배당(사육장) · 납골당 라운지(계단 아래)] 무작위 → 회랑(쉬어 감) → 앱스(오르간 DJ 제단 = 보스 방)
//   방 사이엔 아치 통로(뒤 기둥 벽 + 머리 위 아치 띠 + 앞 기둥) — 방을 지나갈 때마다 성당 건축을 통과하는 느낌
// 고정 카메라(z 15.5·높이 8.6, 25° 내려다봄)로 보이는 것: 뒤 z -8에서 높이 약 5.5 m, z -13에서 약 4.8 m까지 → 높은 궁륭은 안 보임, 창·기둥·트러스까지만
// 아트: 건축·바닥은 어둡고 은은, 빛나는 것(창 유리·네온·병·촛불)은 'glow' 메시(빛을 받지 않는 정점색, gl.js tint.a = -1)로 따로 → 분위기마다 밝기를 바꿈
// 조명·분위기·전기 바닥은 nightclub_lights.js, 관객은 nightclub_crowd.js. 수치·색은 config.js NIGHTCLUB*
import { NIGHTCLUB as N, NIGHTCLUB_ROOMS as ROOMS, NIGHTCLUB_PARTS as PARTS, NIGHTCLUB_ASSEMBLY as ASM, NIGHTCLUB_WAVES as WAVES, LANE } from './config.js';
import { FACES, MeshBuilder, hexToRgb, hash3 } from './voxel.js';
import { Chunks, vnoise, mixC, shadeC } from './env.js';

// ---------------- 조립 ----------------
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// 층 순서 뽑기 (규칙: config.js NIGHTCLUB_ASSEMBLY 주석) — '사망유희'식 탑: 1층(나르텍스+신랑) → 계단 → 가운데 층들 → 계단 → 꼭대기 오르간 다락
function pickSequence(R) {
  const A = ASM;
  let n = A.mid[0], u = R();
  for (let i = 0; i < A.midW.length; i++) { n = A.mid[0] + i; if (u < A.midW[i]) break; u -= A.midW[i]; }
  const side = [...A.side];
  for (let i = side.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [side[i], side[j]] = [side[j], side[i]]; }
  const seq = ['narthex', 'nave'];
  for (let i = 0; i < n; i++) seq.push('stair', side[i]);
  seq.push('stair', 'apse');
  return seq;
}

// 시드로 무작위 조립
export function assembleNightclub(seed = (Math.random() * 1e9) | 0) {
  const R = rng(seed);
  return buildLayout(pickSequence(R), seed, R);
}

// 층 순서 → 절대 좌표 배치
//  parts [{key, room, a, b, y(바닥), floor(층 번호 0~)}] · floors/ramps 바닥 높이 · zones 전투 구역(층마다 하나, 마지막 = 보스) · stairs 계단탑 [{a, b, y0, y1, zone(이 계단을 여는 아래 층 구역 번호)}]
//  grates 전기 쇠창살 [{x, z}] · portals 방 사이 아치 x · L 길이
export function buildLayout(seq, seed = 0, R = rng(seed)) {
  const lay = { seed, seq: [...seq], parts: [], floors: [], ramps: [], zones: [], grates: [], portals: [], stairs: [], L: 0 };
  const pick = a => a[Math.floor(R() * a.length)];
  let x = 0, y = 0, fl = 0;
  const addFloor = (a, b, yy) => { const f = lay.floors[lay.floors.length - 1]; if (f && Math.abs(f.y - yy) < 1e-3 && Math.abs(f.b - a) < 1e-3) f.b = b; else lay.floors.push({ a, b, y: yy }); };
  const H = { run: [0, N.runH], down: [N.runH, 0], crypt: [0, N.cryptY], up: [N.cryptY, 0] };
  for (const key of seq) {
    const P = PARTS[key], a = x, b = x + P.len, y0 = y;
    if (lay.parts.length) lay.portals.push(a);
    if (P.rise) {                                        // 계단탑: 양 끝 0.9 m는 평평(철문·도착), 그 사이를 한 층 오름
      addFloor(a, a + .9, y);
      lay.ramps.push({ a: a + .9, b: b - .9, from: y, to: y + N.floorH, kind: 'stair' });
      y += N.floorH; fl++;
      addFloor(b - .9, b, y);
      lay.stairs.push({ a, b, y0, y1: y, zone: lay.zones.length - 1, view: false });
    } else {
      let cur = lay.floors.length ? a : -20, yy = y;
      for (const [s0, s1, kind] of P.steps ?? []) {
        const [f, t] = H[kind];
        addFloor(cur, a + s0, y + f);
        lay.ramps.push({ a: a + s0, b: a + s1, from: y + f, to: y + t, kind });
        cur = a + s1; yy = y + t;
      }
      addFloor(cur, b, yy);
    }
    if (P.zone) {
      const boss = !!P.zone.boss, tier = Math.min(WAVES.floors.length - 1, fl);
      const set = WAVES.rooms?.[P.waves ?? P.room]?.[tier] ?? WAVES.floors[tier];
      const waves = (boss ? WAVES.boss : pick(set)).map(w => [...w]);
      const M = !boss ? WAVES.masters?.[P.room] : null;
      if (M) waves.push([M.type]);                       // 층 주인: 마지막 웨이브에 혼자
      lay.zones.push({ trigger: a + (P.zone.trig ?? P.zone.cx - 3), cx: a + P.zone.cx, boss, after: null, waves, part: key, tier, room: P.room, floor: fl, master: M ? M.type : null, masterWalk: !!M?.walk });
      for (const [gx, gz] of P.grate ?? []) if (lay.grates.length < ASM.maxGrates && R() < ASM.pGrate) lay.grates.push({ x: a + gx, z: gz });
    }
    lay.parts.push({ key, room: P.room, a, b, y: y0, y1: y, floor: P.rise ? fl - 1 : fl, def: ROOMS[P.room] });
    x = b;
  }
  lay.L = x;
  lay.floors[lay.floors.length - 1].b = x + 20;
  // 바깥 풍경 계단 (깨진 큰 창 너머 달밤의 폐허 뉴욕): 꼭대기 층 바로 아래 계단은 늘 + 나머지 중 하나를 pView 확률로 (최대 N.outside.max)
  const ST = lay.stairs;
  if (ST.length) { ST[ST.length - 1].view = true; const rest = ST.slice(0, -1); if (rest.length && R() < N.outside.pExtra) rest[Math.floor(R() * rest.length)].view = true; }
  for (const p of lay.parts) if (p.key === 'stair') p.view = ST.find(t => t.a === p.a)?.view ?? false;
  return lay;
}

// 바닥 높이 함수 (런웨이 무대·납골당 계단). 길 밖(z가 무대 밖)도 같은 높이를 돌려줌 — 걷는 길은 무대 폭 안에만 있음
export function makeElev(lay) {
  return x => {
    for (const r of lay.ramps) if (x >= r.a && x < r.b) return r.from + (r.to - r.from) * (x - r.a) / (r.b - r.a);
    for (const f of lay.floors) if (x >= f.a && x < f.b) return f.y;
    return 0;
  };
}
// [stairs] 계단탑의 걷는 폭: x 자리에서 캐릭터가 설 수 있는 z 범위 [앞뒤 끝] (계단 근처가 아니면 null = 평소 길 LANE)
//  계단 발치 앞 taper m 동안 길 폭이 계단 폭으로 서서히 좁아지고, 위 층에 닿으면 같은 거리에서 다시 넓어짐 → 한 걸음에 확 밀리지 않음
export function makeZRange(lay) {
  const S = N.stairs, f0 = S.z0 + S.pad, f1 = S.z1 - S.pad, out = [0, 0];
  return x => {
    for (const st of lay.stairs) {
      const ea = st.a + .6, eb = st.b - .6;   // 허공(층계참 끝 .9 m 밖)보다 .3 m 앞에서 이미 계단 폭 — 옆으로 밀려 들어와도 허공을 안 밟음
      if (x < ea - S.taper || x > eb + S.taper) continue;
      const t = x < ea ? (x - (ea - S.taper)) / S.taper : x > eb ? 1 - (x - eb) / S.taper : 1;
      out[0] = LANE.zMin + (f0 - LANE.zMin) * t; out[1] = LANE.zMax + (f1 - LANE.zMax) * t;
      return out;
    }
    return null;
  };
}
// [stairs] 계단 옆 허공 (계단 디딤판 밖, 양 끝 층계참 사이): 바닥 없음 → 떨어진 피·조각은 아래로 떨어짐 (캐릭터는 makeZRange로 못 감)
export function makeVoid(lay) {
  const S = N.stairs;
  return (x, z) => { if (z >= S.z0 && z <= S.z1) return false; for (const st of lay.stairs) if (x > st.a + .9 && x < st.b - .9) return true; return false; };
}
export const partAt = (lay, x) => lay.parts.find(p => x >= p.a && x < p.b) ?? (x < 0 ? lay.parts[0] : lay.parts[lay.parts.length - 1]);

// ---------------- 모양 도구 ----------------
const C = N.color, CA = N.cathedral;
const hh = (x, y, z) => hash3(Math.floor(x * 10), Math.floor(y * 10), Math.floor(z * 10));
const RGB = (c, k = 1) => { const v = hexToRgb(c); return [v[0] * k, v[1] * k, v[2] * k]; };
const GL = (name, k = 1) => { const v = N.glow[name] ?? N.glow.white; return [v[0] * k, v[1] * k, v[2] * k]; };
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
// [clublight] 고품질 바닥 재질 번호 (gl.js clubFloor): 1 낡은 판석 · 2 윤나는 검은 대리석 · 3 검게 옻칠한 무대 판 · 4 어두운 유리 판 · 5 지저분한 판석(사육장) · 6 오래된 판석(납골당)
const NOMAT = [0, 0, 0];
const FMAT = { flag: 1, marble: 2, glass: 1, crypt: 6 }, ROOM_MAT = { kennel: 5 };
const MAT = (m, wet = 0, k = 1) => [m / 10, wet, k];
// [clublight-lite] 가벼운 화면 바닥 정점색 배율 (gl.js clubFloorLite가 판 모양에 곱함): 결 · 젖은 얼룩(정점색2.g) · 묵은 핏자국 · 사육장 흙·지푸라기. 수치 config.js NIGHTCLUB.clublight.lite.floor
function liteFloorTint(x, z, mat) {
  const F = N.clublight.lite.floor, tile = mat >= 2 && mat <= 4;
  const g = F.grainSlab != null && !tile ? F.grainSlab : F.grain;   // [torch] 돌 판: 0.25 m 칸 얼룩 없이 부드러운 결만 (판 격자와 싸우지 않게)
  let k = 1 - g / 2 + (tile ? vnoise(x * 1.3, z * 1.3, 5) * .6 + hash3(Math.floor(x * 4), 3, Math.floor(z * 4)) * .4 : vnoise(x * .9, z * .9, 5)) * g;
  const wn = vnoise(x * .32, z * .45, 9), wet = (wn < .48 ? 0 : wn > .74 ? 1 : (wn - .48) / .26) * F.wet;
  let c = [k, k, k];
  if (!tile && vnoise(x * .5, z * .5, 21) > .84) c = c.map((v, i) => v * F.dried[i]);                       // 묵은 핏자국
  if (mat === 5) {                                                                                             // 사육장: 흙 + 지푸라기 점
    const d = vnoise(x * 1.3, z * 1.3, 17) * .45; c = c.map((v, i) => v * (1 - d + d * F.dirt[i]));
    if (hash3(Math.floor(x * 4), 9, Math.floor(z * 4)) > F.strawP && vnoise(x * .7, z * .7, 3) > .45) c = F.straw.slice();
  }
  return { c, wet: mat === 5 ? 0 : wet };
}
// 높이 Y만큼 올려 붙이는 메시 빌더 (층마다 같은 모양 코드를 층 바닥 높이에 — box·topQ·frontQ·sideQ 모두 quad를 씀)
const off = (mb, Y) => Y ? { quad: (f, x, y, z, ...r) => mb.quad(f, x, y + Y, z, ...r) } : mb;
// 상자 (카메라에서 안 보이는 아랫면·뒷면은 뺌)
function box(mb, x0, y0, z0, x1, y1, z1, col, top = col) {
  for (const f of FACES) {
    if (f.n[1] === -1 || f.n[2] === -1) continue;
    mb.quad(f, x0, y0, z0, x1 - x0, y1 - y0, z1 - z0, f.n[1] === 1 ? top : col);
  }
}
const topQ = (mb, x0, z0, x1, z1, y, col, col2) => mb.quad(FACES[2], x0, y, z0, x1 - x0, 0, z1 - z0, col, col2);
const frontQ = (mb, x0, y0, x1, y1, z, col) => mb.quad(FACES[4], x0, y0, z - 1, x1 - x0, y1 - y0, 1, col);
const sideQ = (mb, x, y0, z0, y1, z1, col, dir) => mb.quad(FACES[dir > 0 ? 0 : 1], x - (dir > 0 ? 1 : 0), y0, z0, 1, y1 - y0, z1 - z0, col);
const tone = (c, x, y, z, j = .18) => RGB(c, 1 - j / 2 + hh(x, y, z) * j);

// 뾰족 아치 모양: 폭 w, 어깨 높이 s(기둥 끝), 꼭대기 높이 t → 높이 y에서의 반폭 (y > t 이면 -1)
const lancet = (w, s, t, y) => {
  if (y <= s) return w / 2;
  if (y >= t) return -1;
  const R = w * .9, u = (y - s) / (t - s), k = Math.sqrt(Math.max(0, 1 - u * u * .98));
  return Math.max(0, R * k - (R - w / 2));
};

// ---------------- 구조물 메시 ----------------
// 돌려줌: terrain(바닥 — 핏자국이 묻음), chunks(불투명 구조물, x 청크), glow(빛나는 정점색 청크), tiles(유리 댄스 타일 3묶음 — 색이 바뀜),
//  grateGlow(쇠창살 아래 빛: 함정 단계별로 밝기), fixtures(조명 기구 자리 — nightclub_lights.js), crowd(먼 군중 자리), edge(길 가장자리 손님 자리),
//  performers(매달린 우리 속 공연자), pets(사육장 우리 속 애완 인간돼지), organ(앱스 오르간 중심)
export function buildNightclubMesh(r, lay, elev) {
  const t0 = performance.now(), LITE = !!r?.software;   // [clublight] 가벼운 경로: 바깥 풍경의 꺼진 창은 생략 (정점 수 절약)
  const S = new Chunks(8), PF = new Chunks(8), G = new Chunks(8), TL = [new Chunks(10), new Chunks(10), new Chunks(10)], OUT = new Chunks(30), FIRE = new Chunks(30);   // OUT·FIRE: 바깥 풍경 (빛나는 정점색, 분위기와 무관)
  const floor = new MeshBuilder();
  // [clublight] 바닥 메시의 정점색2 = 고품질 바닥 재질 셰이더 정보 [재질 번호/10, 젖음 덧붙임, 밝기] (gl.js clubFloor). 재질 없는 면(단면·문턱·쇠창살)은 0
  //  [clublight-lite] 가벼운 화면: 재질 있는 면(카페트 재질 7은 빼고)의 정점색 = 느린 노이즈(결·젖은 얼룩·묵은 피·흙)를 구운 색 배율, 정점색2.g에 젖음을 더함 (gl.js clubFloorLite)
  { const q = floor.quad.bind(floor); floor.quad = (f, x, y, z, sx, sy, sz, rgb, rgb2 = NOMAT, ...rest) => {
    if (LITE && rgb2[0] > 0 && rgb2[0] < .65) { const t = liteFloorTint(x + sx / 2, z + sz / 2, Math.round(rgb2[0] * 10)); rgb = t.c; rgb2 = [rgb2[0], Math.min(1, rgb2[1] + t.wet), rgb2[2]]; }
    return q(f, x, y, z, sx, sy, sz, rgb, rgb2, ...rest); }; }
  const out = { fixtures: [], crowd: [], edge: [], performers: [], pets: [], organ: null, grates: [], chains: [], gates: [], fires: [], views: [], refl: [], piers: [], crowdHoles: [], torches: [] };   // [torch] torches: 벽 횃불 불꽃 자리 {x, y, z, ph} (nightclub_lights.js가 불꽃·불빛)   // [cathedral] piers: 아케이드 기둥 업라이트 자리 · crowdHoles: 먼 군중이 서지 않는 자리(기둥·신자석) / refl: [clublight] 젖은 바닥에 비칠 고정된 밝은 것 {x,y,z,w,c,mood}
  const R = rng((lay.seed ^ 0x5eed) >>> 0);
  const PZ0 = -4.7, PZ1 = 5.2;                         // 런웨이 무대 z 범위 (걷는 길보다 조금 넓게)
  const FZ = 7.2;                                      // 바닥 앞 끝 (화면 아래 밖)
  const onPlat = z => z >= PZ0 && z < PZ1;
  const rampAt = x => lay.ramps.find(q => x >= q.a && x < q.b);
  // 그 자리 바닥 높이 (그림용): 런웨이는 무대 폭 안만 높고, 납골당은 방 전체가 낮음
  const yAt = (x, z) => { const p = partAt(lay, x); if (p.room === 'runway' && !onPlat(z) && !rampAt(x)) return p.y; return elev(x); };
  const partBack = p => p.def.backZ;

  // [clublight] 젖은 바닥에 비칠 고정된 밝은 것 (nightclub_lights.js shaderEnv가 화면 가까운 것을 셰이더로): 위치·옆 폭(줄이면 길이의 반)·색·세기, mood = 보스 분위기에서만 밝음
  let curY = 0;
  const RF = (x, y, z, w, c, k = 1, mood = false) => out.refl.push({ x, y, z, w, c: [c[0] * k, c[1] * k, c[2] * k], mood });
  // ---- 1) 바닥 ----
  // [torch] 돌 판 정점색 (조명 없는 예전 그림용 — 고품질·가벼운 화면 셰이더 gl.js clubSlab와 같은 격자: NIGHTCLUB.tile 정사각 판 곧은 줄)
  const TLc = N.tile;
  const flagCol = (x, z, y, dark = 0) => {
    const S = TLc.size, row = Math.floor(z / S), sx = x + row * TLc.bond * S, col = Math.floor(sx / S), fz = z / S - row, fx = sx / S - col;
    const jw = TLc.joint / S * 1.5;
    if (fz < jw || fz > 1 - jw || fx < jw || fx > 1 - jw) return RGB(C.seam);
    const h = hash3(row, col, 11), h2 = hash3(col + 17, row - 5, 13);
    let c = mixC(C.flagDark, C.flagHi, clamp01(.5 + (h - .5) * TLc.vary));
    if (h2 > 1 - TLc.hiP) c = shadeC(c, TLc.hiK); else if (h2 < TLc.loP) c = shadeC(c, TLc.loK);
    if (dark) c = shadeC(c, 1 - dark);
    const wet = vnoise(x * .35, z * .45, 9);                                 // 젖은 얼룩 (더 어둡고 매끈)
    if (wet > .62) c = shadeC(c, .82);
    if (vnoise(x * .5, z * .5, 21) > .82) c = mixC(c, C.dried, .55);        // 묵은 핏자국
    return RGB(c, .96 + hh(x, y, z) * .08);
  };
  const marbleCol = (x, z, y) => {
    const tx = Math.floor(x / 1.2), tz = Math.floor((z + 20) / 1.2), fx = x / 1.2 - tx, fz = (z + 20) / 1.2 - tz;
    if (fx < .025 || fz < .025) return RGB(C.seam);
    const v = Math.abs(Math.sin(x * 1.7 + z * .6 + vnoise(x * .9, z * .9, 4) * 5 + hash3(tx, tz, 2) * 6));   // 흰 결
    let c = mixC(C.marble, shadeC(C.marble, 1.25), hash3(tx, tz, 8) * .6);
    if (v < .06) c = mixC(c, C.vein, .75); else if (v < .14) c = mixC(c, C.vein, .3);
    if (vnoise(x * .5, z * .5, 21) > .84) c = mixC(c, C.dried, .5);
    return RGB(c, .95 + hh(x, y, z) * .1);
  };
  const glassBaseCol = (x, z) => { const fx = x - Math.floor(x), fz = (z + 20) - Math.floor(z + 20); return (fx < .08 || fz < .08) ? RGB(C.glassFrame, .9 + hh(x, 1, z) * .2) : RGB(C.glassBase); };
  const catwalkCol = (x, z) => {
    const fx = (x / 1.5) % 1, fz = ((z + 20) / 1.25) % 1;
    if (fx < .03 || fz < .04) return RGB(C.chrome, .45);
    if ((fx < .09 || fx > .94) && (fz < .12 || fz > .9)) return RGB(C.chrome, .7);   // 리벳
    return RGB(0x16151a, .92 + hh(x, 2, z) * .1 + (vnoise(x * .4, z * .4, 6) > .7 ? .15 : 0));
  };
  // ---- [carpet] 붉은 벨벳 카페트 (config.js NIGHTCLUB.carpet): 방마다 사각형(러너·제단 통로) − 쇠창살 구멍 ----
  //  바닥 칸을 카페트 경계(+ 테두리 줄 경계)에서 잘라 칸마다 하나로: 바깥 놋쇠 줄 · 짙은 무늬 띠 · 안쪽 놋쇠 줄 · 바탕 (gl.js clubCarpet — 재질 7, 정점색2.g = 무늬 종류)
  //  lift만큼 들려 앞·옆 단면이 보임. 젖은 반사·정반사 없음(벨벳). 핏자국 맵은 바닥과 같은 칸을 읽어 그대로 묻음
  const CP = N.carpet, CPB = CP.bw - CP.brassW;
  const carpetOf = p => {
    const c = CP.rooms[p.room]; if (!c) return null;
    const ins = c.inset ?? CP.inset, first = p === lay.parts[0], last = p === lay.parts[lay.parts.length - 1];
    const rects = [], holes = [];
    if (c.z) rects.push({ x0: first ? -16 : p.a + ins, x1: last ? p.b + 16 : p.b - ins, z0: c.z[0], z1: c.z[1] });
    if (c.aisle) { const cx = p.a + (PARTS[p.key].zone?.cx ?? (p.b - p.a) / 2); rects.push({ x0: cx - c.aisle[0], x1: cx + c.aisle[0], z0: c.aisle[1], z1: FZ + 2 }); }
    for (const g of lay.grates) if (g.x > p.a - 2 && g.x < p.b + 2) holes.push({ x0: g.x - 1.08 - CP.hole, x1: g.x + 1.08 + CP.hole, z0: g.z - .78 - CP.hole, z1: g.z + .78 + CP.hole });
    // 칸을 자를 자리: 사각형 안쪽으로 0 · 놋쇠 · 띠 · 띠 끝, 구멍은 바깥쪽으로
    const xs = [], zs = [];
    for (const r of rects) for (const d of [0, CP.brassW, CPB, CP.bw]) { xs.push(r.x0 + d, r.x1 - d); zs.push(r.z0 + d, r.z1 - d); }
    for (const r of holes) for (const d of [0, CP.brassW, CPB, CP.bw]) { xs.push(r.x0 - d, r.x1 + d); zs.push(r.z0 - d, r.z1 + d); }
    // 가장자리까지 거리 (카페트 밖이면 음수): 겹친 사각형은 가장 깊은 쪽, 구멍은 바깥 체비쇼프 거리
    const dist = (x, z) => {
      let d = -1;
      for (const r of rects) if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) d = Math.max(d, Math.min(x - r.x0, r.x1 - x, z - r.z0, r.z1 - z));
      if (d < 0) return d;
      for (const h of holes) d = Math.min(d, Math.max(h.x0 - x, x - h.x1, h.z0 - z, z - h.z1));
      return d;
    };
    return { rects, holes, xs, zs, dist, hit: (x0, z0, x1, z1) => rects.some(r => x1 > r.x0 && x0 < r.x1 && z1 > r.z0 && z0 < r.z1) };
  };
  const NOCP = { dist: () => -1, hit: () => false };
  // 바탕 정점색: 칸마다 흔들림 + 닳은 자리(밝고 바랜 털) — 묵은 핏자국은 셰이더가 픽셀마다 (gl.js clubCarpet)
  const carpetField = (x, z) => {
    let c = shadeC(CP.field, 1 - CP.jit / 2 + hh(x, 7, z) * CP.jit);
    const w = vnoise(x * .45, z * .9, 13); if (w > .55) c = mixC(c, CP.worn, Math.min(1, (w - .55) / .3) * CP.wear);
    return c;
  };
  const CMAT = k => [.7, k, 1];   // 재질 7 = 카페트 · g: 1 바탕(다마스크) · .5 가장자리 띠 · 0 놋쇠
  // 카페트 조각 하나 (d = 가장자리까지 거리 → 줄 종류) + 들린 앞·옆 단면 (옆 칸이 카페트가 아니면)
  const carpetPiece = (cp, x0, z0, x1, z1, y, d) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, Y = y + CP.lift;
    let col, k;
    if (d < CP.brassW || (d >= CPB && d < CP.bw)) { col = RGB(CP.brass, .9 + hh(cx, 3, cz) * .2); k = 0; }
    else if (d < CPB) { col = RGB(CP.border, .94 + hh(cx, 4, cz) * .12); k = .5; }
    else { col = RGB(carpetField(cx, cz)); k = 1; }
    topQ(floor, x0, z0, x1, z1, Y, col, CMAT(k));
    const e = .004, sc = RGB(CP.side);
    if (cp.dist(cx, z1 + e) < 0) frontQ(floor, x0, y, x1, Y, z1, k === 0 ? RGB(CP.brass, .7) : sc);
    if (cp.dist(x0 - e, cz) < 0) sideQ(floor, x0, y, z0, Y, z1, sc, -1);
    if (cp.dist(x1 + e, cz) < 0) sideQ(floor, x1, y, z0, Y, z1, sc, 1);
  };
  const cell = .25, GLASS_Z = [-4, -1];   // 유리 판 z 범위 (작게)
  for (const p of lay.parts) {
    const cp = carpetOf(p) ?? NOCP;
    const zb = partBack(p), mat = p.def.floor, gm0 = (p.a + p.b) / 2, ga = gm0 - 3, gb = gm0 + 3;   // 유리 타일 구역 (신랑: 걷는 길 뒤쪽 가운데 작은 판 — [clublight] 바닥 전체 체크무늬는 원화와 달라 줄임)
    const fm = ROOM_MAT[p.room] ?? FMAT[mat] ?? 1;
    const x0 = p === lay.parts[0] ? -16 : p.a, x1 = p === lay.parts[lay.parts.length - 1] ? p.b + 16 : p.b;
    for (let x = x0; x < x1 - 1e-6; x += cell) {
      const cxm = x + cell / 2, rp = rampAt(cxm);
      for (let z = zb; z < FZ - 1e-6; z += (z < -5 ? .5 : cell)) {
        const dz = z < -5 ? .5 : cell, czm = z + dz / 2;
        if (rp && (p.room === 'crypt' || p.room === 'stair' || onPlat(czm))) continue;   // 계단 자리는 따로 ([stairs] 계단탑은 좁은 계단만 — 옆은 허공)
        if (cp.hit(x, z, x + cell, z + dz)) {   // [carpet] 카페트가 걸친 칸: 경계마다 잘라 조각마다 카페트 / 바닥
          const sx = [x, ...cp.xs.filter(v => v > x + 1e-4 && v < x + cell - 1e-4).sort((a, b) => a - b), x + cell];
          const sz = [z, ...cp.zs.filter(v => v > z + 1e-4 && v < z + dz - 1e-4).sort((a, b) => a - b), z + dz];
          for (let i = 0; i < sx.length - 1; i++) for (let j = 0; j < sz.length - 1; j++) {
            const ax = sx[i], bx = sx[i + 1], az = sz[j], bz = sz[j + 1];
            if (bx - ax < 1e-4 || bz - az < 1e-4) continue;
            const mx = (ax + bx) / 2, mz = (az + bz) / 2, y = yAt(mx, mz), d = cp.dist(mx, mz);
            if (d >= 0) { carpetPiece(cp, ax, az, bx, bz, y, d); continue; }
            topQ(floor, ax, az, bx, bz, y, mat === 'marble' ? marbleCol(mx, mz, y) : flagCol(mx, mz, y, mat === 'crypt' ? .18 : 0), mat === 'marble' ? MAT(2) : MAT(fm));
          }
          continue;
        }
        const y = yAt(cxm, czm);
        let col, m2;
        if (p.room === 'runway' && onPlat(czm) && y > .5) { col = catwalkCol(cxm, czm); m2 = MAT(3); }   // 런웨이 무대 위: 검게 옻칠한 철판 (아래 바닥 판석과 달라 높은 무대로 읽힘)
        else if (mat === 'glass' && x >= ga && x < gb && czm > GLASS_Z[0] && czm < GLASS_Z[1]) { col = glassBaseCol(cxm, czm); m2 = MAT(4); }
        else if (mat === 'marble') { col = marbleCol(cxm, czm, y); m2 = MAT(2); }
        else { col = flagCol(cxm, czm, y, mat === 'crypt' ? .18 : 0); m2 = MAT(fm, p.room === 'runway' ? .15 : 0); }
        topQ(floor, x, z, x + cell, z + dz, y, col, m2);
      }
    }
    // 유리 댄스 타일: 1 m 칸마다 안쪽 빛나는 판 (3묶음 → 색이 돌아가며 바뀜)
    if (mat === 'glass') for (let x = Math.ceil(ga); x < gb; x++) for (let z = GLASS_Z[0]; z < GLASS_Z[1]; z++) {
      const g = ((x + z) % 3 + 3) % 3, tb = TL[g].mb(x, x + 1, z);
      topQ(tb, x + .09, z + .09, x + .91, z + .91, .012, [1, 1, 1]);
    }
  }
  // 런웨이 무대 앞면·뒷면 끝 + 계단 (계단 턱마다 네온)
  for (const p of lay.parts) {
    if (p.room !== 'runway') continue;
    const sm = off(S.mb(p.a, p.b, PZ1), p.y), fl = off(floor, p.y);
    const r0 = lay.ramps.find(q => q.kind === 'run' && q.a >= p.a && q.a < p.b), r1 = lay.ramps.find(q => q.kind === 'down' && q.a >= p.a && q.a < p.b);
    const xa = r0.a, xb = r1.b;
    frontQ(fl, xa, 0, xb, N.runH, PZ1, RGB(C.steel, 1.2));                            // 무대 앞면
    for (let x = xa; x < xb - .1; x += 2) box(sm, x + .9, .1, PZ1, x + 1.1, N.runH - .1, PZ1 + .06, RGB(C.rust, .9));   // 앞면 X 가새 자리 기둥
    const gmA = G.mb(xa, xb, PZ1), gm = off(gmA, p.y);
    frontQ(gm, xa, N.runH - .14, xb, N.runH - .07, PZ1 + .07, GL('magenta', .9));           // 무대 앞 네온 줄
    for (let x = xa + 1.5; x < xb; x += 3) RF(x, p.y + N.runH - .1, PZ1 + .07, 1.4, GL('magenta'), .6);   // [clublight]
    frontQ(gm, xa, .08, xb, .12, PZ1 + .07, GL('violet', .5));
    topQ(gm, xa, PZ0, xb, PZ0 + .07, N.runH + .004, GL('cyan', .7));                          // 무대 뒤 끝 네온 (높이 차이가 읽히게)
    // 계단: 4칸, 턱(세로면)은 오르는 쪽을 향함
    for (const q of [r0, r1]) {
      const n = 4, up = q.to > q.from;
      for (let i = 0; i < n; i++) {
        const sx0 = q.a + (q.b - q.a) * i / n, sx1 = q.a + (q.b - q.a) * (i + 1) / n, h = q.from + (q.to - q.from) * (i + (up ? 1 : 0)) / n;
        for (let z = PZ0; z < PZ1 - 1e-6; z += .5) topQ(floor, sx0, z, sx1, z + .5, h, flagCol(sx0 + .1, z + .25, h), MAT(3));
        frontQ(floor, sx0, p.y, sx1, h, PZ1, RGB(C.steel, 1.1));
        const ex = up ? sx0 : sx1, lo = q.from + (q.to - q.from) * (i + (up ? 0 : 1)) / n;
        sideQ(floor, ex, Math.min(lo, h), PZ0, Math.max(lo, h), PZ1, RGB(C.stoneDark), up ? -1 : 1);
        sideQ(gmA, ex + (up ? -.005 : .005), Math.max(lo, h) - .05, PZ0, Math.max(lo, h) - .01, PZ1, GL('magenta', .85), up ? -1 : 1);
      }
    }
  }
  // 납골당 계단: 방 깊이 전체 (내려가는 턱 = 오른쪽을 향함)
  for (const q of lay.ramps) {
    if (q.kind === 'stair') { stairFlight(q); continue; }   // [stairs] 계단탑은 좁은 돌계단 (아래 stairFlight)
    if (q.kind !== 'crypt' && q.kind !== 'up') continue;
    const p = partAt(lay, q.a + .1), stair = false, n = 5;
    for (let i = 0; i < n; i++) {
      const sx0 = q.a + (q.b - q.a) * i / n, sx1 = q.a + (q.b - q.a) * (i + 1) / n, down = q.to < q.from;
      const h = q.from + (q.to - q.from) * (i + (down ? 1 : 0)) / n, lo = q.from + (q.to - q.from) * (i + (down ? 0 : 1)) / n;
      for (let z = partBack(p); z < FZ - 1e-6; z += .5) topQ(floor, sx0, z, sx1, z + .5, h, flagCol(sx0 + .1, z + .25, h, .1), MAT(1, 0, .9));
      const ex = down ? sx1 : sx0;
      sideQ(floor, ex, Math.min(lo, h), partBack(p), Math.max(lo, h), FZ, RGB(C.stoneDark, 1.2), down ? 1 : -1);
      const gm = G.mb(sx0, sx1, 0);
      sideQ(gm, ex + (down ? .005 : -.005), Math.max(lo, h) - .04, partBack(p), Math.max(lo, h) - .01, FZ, stair ? GL(i % 4 ? 'amber' : 'red', i % 4 ? .35 : .8) : GL('red', .7), down ? 1 : -1);
      if (stair) frontQ(floor, sx0, q.from - 40, sx1, h, FZ, RGB(C.stoneDark, 1.1));   // 계단 앞 단면 (오르는 동안 화면 아래에 보임)
    }
  }
  // [stairs] 계단탑의 좁은 돌계단 한 줄 (z N.stairs.z0~z1, 사용자 2026-12-02 '계단이 너무 넓어 계단처럼 안 보임 · 난간이 있어야'):
  //  디딤판(앞 끝 코 = 밝은 돌) · 챌판(턱 빛 띠) · 양옆 경사 돌 옆판 · 앞 옆판 아래 받침 벽(버팀 기둥 + 뾰족 아치 감실, 아래로 어둠 속까지)
  //  · 앞 난간 = 가는 쇠 난간동자(주인공을 가리지 않게 비침)와 돌기둥 · 뒤 난간 = 돌 난간동자·돌 손잡이 · 발치 = 뾰족 아치 돌 문틀(철문이 그 안에서 오르내림)
  //  · 꼭대기 엄지기둥(첨탑 + 쇠 가시, 뒤쪽엔 촛불) · 층계참 끝(허공 쪽) 단면·연석·낮은 쇠 난간
  function stairFlight(q) {
    const SS = N.stairs, RL = SS.rail, p = partAt(lay, q.a + .1), n = SS.steps, run = (q.b - q.a) / n, dh = (q.to - q.from) / n;
    const z0 = SS.z0, z1 = SS.z1, zb = partBack(p), Yb = q.from - SS.drop, iron = RGB(C.iron, 1.3), ironHi = RGB(C.iron, 1.6);
    const nose = x => q.from + dh * (1 + (x - q.a) / run);            // 단 코를 잇는 경사선 (옆판·난간 기준)
    const cz = (z1 - z0) / 4;
    // [carpet] 계단 카페트 러너 (NIGHTCLUB.carpet.rooms.stair): 디딤판·단 코·챌판을 덮고, 챌판 아래 모서리에 놋쇠 막대 — 양옆은 돌 디딤판이 보임
    const RC = CP.rooms.stair?.stair ? CP.rooms.stair.z : null;
    const RKIND = [0, .5, 0, 1, 0, .5, 0];
    const rzs = RC ? [RC[0], ...[CP.brassW, CPB, CP.bw].map(d => RC[0] + d), ...[CP.bw, CPB, CP.brassW].map(d => RC[1] - d), RC[1]] : null;
    for (let i = 0; i < n; i++) {
      const sx0 = q.a + run * i, sx1 = sx0 + run, h = q.from + dh * (i + 1), lo = q.from + dh * i;
      if (RC) {
        for (const [za, zz] of [[z0, RC[0]], [RC[1], z1]]) { topQ(floor, sx0 + .07, za, sx1, zz, h, flagCol(sx0 + .1, (za + zz) / 2, h, .05), MAT(1, 0, .95)); topQ(floor, sx0, za, sx0 + .07, zz, h, tone(C.stoneHi, sx0, h, 1, .15), MAT(1, 0, 1.1)); sideQ(floor, sx0, lo, za, h, zz, RGB(C.stoneDark, 1.25), -1); }
        for (let j = 0; j < rzs.length - 1; j++) {   // 가로 줄: 놋쇠 · 띠 · 놋쇠 · 바탕 · 놋쇠 · 띠 · 놋쇠
          const za = rzs[j], zz = rzs[j + 1], k = RKIND[j], Y = h + CP.lift;
          const col = k === 0 ? RGB(CP.brass) : k === 1 ? RGB(carpetField(sx0 + .3, (za + zz) / 2)) : RGB(CP.border);
          topQ(floor, sx0 - .02, za, sx1, zz, Y, col, CMAT(k));
          sideQ(floor, sx0 - .02, lo + CP.lift, za, Y, zz, k === 0 ? RGB(CP.brass, .75) : [col[0] * .8, col[1] * .8, col[2] * .8], -1);
        }
        box(S.mb(sx0, sx0 + .1, RC[1]), sx0 - .065, lo + CP.lift, RC[0] - .07, sx0 - .02, lo + CP.lift + .045, RC[1] + .07, RGB(CP.rod, 1.15));   // 놋쇠 막대
      } else {
        for (let k = 0; k < 4; k++) { const z = z0 + k * cz; topQ(floor, sx0 + .07, z, sx1, z + cz, h, flagCol(sx0 + .1, z + cz / 2, h, .05), MAT(1, 0, .95)); }   // 디딤판
        topQ(floor, sx0, z0, sx0 + .07, z1, h, tone(C.stoneHi, sx0, h, 1, .15), MAT(1, 0, 1.1));   // 단 코
        sideQ(floor, sx0, lo, z0, h, z1, RGB(C.stoneDark, 1.25), -1);   // 챌판
      }
      sideQ(G.mb(sx0, sx1, 0), sx0 - .005, h - .045, z0 + .15, h - .015, z1 - .15, GL(i % 4 ? 'amber' : 'red', i % 4 ? .3 : .7), -1);   // 턱 빛 띠
    }
    // 옆판 (반 단씩 경사를 따라 계단식으로) + 앞 옆판 아래 받침 벽
    for (let j = 0; j < n * 2; j++) {
      const x0 = q.a + j * run / 2, x1 = x0 + run / 2, y = nose(x0 + run / 4), s = S.mb(x0, x1, z1);
      box(s, x0, y - .6, z1, x1, y + .1, z1 + .24, tone(C.stoneHi, x0, 2, z1, .12));   // 앞 옆판
      box(s, x0, y - .3, z0 - .24, x1, y + .1, z0, tone(C.stone, x0, 3, z0, .12));     // 뒤 옆판
      frontQ(floor, x0, Yb, x1, y - .6, z1 + .02, tone(C.stoneDark, x0, 4, z1, .1));   // 받침 벽
    }
    for (let x = q.a + .6; x < q.b - .3; x += 2.4) {   // 받침 벽: 버팀 기둥 + 사이 뾰족 아치 감실 (어두움)
      const s = S.mb(x, x + .4, z1), top = nose(x) - .6;
      box(s, x, Yb, z1, x + .34, top, z1 + .2, tone(C.stone, x, 5, z1, .15));
      const m = x + 1.37, ap = nose(m) - .85;
      const ag = G.mb(m - 1, m + 1, z1), cg = GL(hash3(Math.round(m), 3, 5) < .5 ? 'magenta' : 'violet');   // 감실 안: 아래 층 클럽 불빛이 아래에서 비침 (위로 갈수록 어둡게)
      for (let y = ap - 3.2; y < ap; y += .16) { const hw = lancet(1.6, ap - .7, ap, y + .08); if (hw <= 0) continue; const t = SS.glow * Math.pow(Math.max(0, (ap - y) / 3.2), 2); frontQ(ag, m - hw, y, m + hw, y + .16, z1 + .03, [cg[0] * t + .012, cg[1] * t + .01, cg[2] * t + .016]); }
    }
    // 앞 난간 (쇠): 가는 난간동자 + 손잡이 + 돌기둥
    const zf = z1 + .12;
    for (let x = q.a + .2; x < q.b - .05; x += RL.gapF) { const y = nose(x) + .1; box(S.mb(x, x + .1, zf), x - .02, y, zf - .02, x + .02, y + RL.hf - .05, zf + .02, iron); }
    for (let x = q.a; x < q.b - 1e-6; x += .2) { const y = nose(x + .1) + .1 + RL.hf - .06; box(S.mb(x, x + .2, zf), x, y, zf - .04, x + .21, y + .06, zf + .04, ironHi); }
    for (let x = q.a + RL.post; x < q.b - 1; x += RL.post) { const y = nose(x) + .1, s = S.mb(x, x + .2, zf); box(s, x - .09, y, zf - .09, x + .09, y + RL.hf + .08, zf + .09, tone(C.stoneHi, x, 6, zf, .12)); box(s, x - .03, y + RL.hf + .08, zf - .03, x + .03, y + RL.hf + .28, zf + .03, iron); }
    // 뒤 난간 (돌): 난간동자 + 돌 손잡이
    const zr = z0 - .12;
    for (let x = q.a + .25; x < q.b - .1; x += RL.gap) { const y = nose(x) + .1, s = S.mb(x, x + .1, zr); box(s, x - .05, y, zr - .05, x + .05, y + RL.h - .1, zr + .05, tone(C.stone, x, 7, zr, .15)); }
    for (let x = q.a; x < q.b - 1e-6; x += .2) { const y = nose(x + .1) + .1 + RL.h - .1; box(S.mb(x, x + .2, zr), x, y, zr - .1, x + .21, y + .12, zr + .1, tone(C.stoneHi, x, 8, zr, .1)); }
    // 엄지기둥 (꼭대기 양쪽, 첨탑 + 쇠 가시) — 발치는 철문 돌 문틀이 대신
    const newel = (x, z, y, glow) => {
      const s = S.mb(x, x + .4, z), H = RL.newel;
      box(s, x - .18, y, z - .18, x + .18, y + H, z + .18, tone(C.stone, x, 9, z, .12));
      box(s, x - .23, y + H, z - .23, x + .23, y + H + .1, z + .23, RGB(C.stoneHi));
      for (let k = 0; k < 3; k++) { const w = .14 - k * .04; box(s, x - w, y + H + .1 + k * .13, z - w, x + w, y + H + .23 + k * .13, z + w, RGB(C.stoneHi, 1 - k * .08)); }
      box(s, x - .025, y + H + .49, z - .025, x + .025, y + H + .8, z + .025, iron);
      if (glow) candles(s, G.mb(x, x + .4, z), x, z, y + H + .1, 2);
    };
    newel(q.b + .18, zf, q.to, false); newel(q.b + .18, zr, q.to, true);
    // 발치 돌 문틀: 양쪽 기둥 + 뾰족 아치 상인방 (철문이 이 안에서 오르내림 — 아래 '계단 철문')
    { const gx = q.a - .9 + SS.gateX, s = S.mb(gx - .2, gx + .2, z1), H = N.gate.h + .3, zc = (z0 + z1) / 2, w = z1 - z0 + .1;
      for (const [za, zz] of [[z0 - .42, z0 - .05], [z1 + .05, z1 + .42]]) {
        for (let y = q.from; y < q.from + H; y += .45) box(s, gx - .2, y, za, gx + .2, Math.min(q.from + H, y + .43), zz, tone(C.stone, gx, y, za, .18));
        box(s, gx - .26, q.from + H, za - .06, gx + .26, q.from + H + .14, zz + .06, RGB(C.stoneHi));
      }
      for (let y = q.from + H - 1.1; y < q.from + H + .4; y += .12) { const hw = y < q.from + H - .02 ? lancet(w, q.from + H - 1.1, q.from + H, y + .06) : -1;
        if (hw < 0) { box(s, gx - .15, y, z0 - .05, gx + .15, y + .12, z1 + .05, tone(C.stoneHi, gx, y, 1, .1)); continue; }
        box(s, gx - .15, y, z0 - .05, gx + .15, y + .12, zc - hw, tone(C.stoneHi, gx, y, 2, .1)); box(s, gx - .15, y, zc + hw, gx + .15, y + .12, z1 + .05, tone(C.stoneHi, gx, y, 3, .1)); }
      const g = G.mb(gx - .2, gx + .2, z0); for (const z of [z0 - .24, z1 + .24]) candles(s, g, gx, z, q.from + H + .14, 2);
    }
    // 층계참 끝 (허공 쪽): 단면이 아래 어둠까지 + 연석 + 낮은 쇠 난간 (아래 층계참 = +x를 향함, 위 = -x)
    for (const [ex, ey, dir] of [[q.a, q.from, 1], [q.b, q.to, -1]]) for (const [za, zz] of [[zb, z0 - .24], [z1 + .24, FZ]]) {
      sideQ(floor, ex, Yb, za, ey, zz, RGB(C.stoneDark, .9), dir);
      const s = S.mb(ex - .2, ex + .2, zz), x0 = dir > 0 ? ex - .16 : ex, x1 = x0 + .16;
      box(s, x0, ey, za, x1, ey + .16, zz, tone(C.stoneHi, ex, 1, za, .1));
      const xm = (x0 + x1) / 2;
      box(s, xm - .03, ey + .76, za, xm + .03, ey + .82, zz, iron);
      for (let z = za + .15; z < zz - .05; z += .45) box(s, xm - .02, ey + .16, z - .02, xm + .02, ey + .8, z + .02, iron);
    }
  }
  // 전기 쇠창살 (함정 자리): 쇠틀 + 시꺼먼 구멍 + 창살 / 아래 빛은 grateGlow (함정이 밝기를 바꿈)
  for (const g of lay.grates) {
    const y = elev(g.x) + .008, w = 1.0, d = .7, gm = new MeshBuilder();
    topQ(floor, g.x - w - .08, g.z - d - .08, g.x + w + .08, g.z + d + .08, y, RGB(C.iron, 1.1));
    topQ(floor, g.x - w, g.z - d, g.x + w, g.z + d, y + .002, RGB(C.grateHole));
    for (let x = g.x - w + .06; x < g.x + w - .05; x += .16) topQ(floor, x, g.z - d, x + .07, g.z + d, y + .006, RGB(C.grate, 1.2));
    for (let x = g.x - w + .14; x < g.x + w - .05; x += .16) topQ(gm, x, g.z - d + .02, x + .08, g.z + d - .02, y + .003, [1, 1, 1]);
    out.grates.push({ x: g.x, z: g.z, y, mesh: gm.build(r) });
  }

  // ---- 2) 방마다: 뒤 벽(돌 블록·뾰족 창)·벽기둥·가고일·트러스·샹들리에 + 테마 장식 ----
  // (방마다 만들기는 아래 THEME 정의 뒤에서)
  // 탑 앞면 (층이 높아지면 앞 끝 아래가 허공으로 비쳐 보이므로 막음)
  for (const p of lay.parts) if (p.key !== 'stair') frontQ(floor, p === lay.parts[0] ? p.a - 16 : p.a, p.y - 40, p === lay.parts[lay.parts.length - 1] ? p.b + 16 : p.b, p.y, FZ, RGB(C.stoneDark, .8));
  // ---- 3) 방 사이 아치 통로 ----
  const PT = N.portal;
  for (const x of lay.portals) {
    const L = partAt(lay, x - .1), Rr = partAt(lay, x + .1), zb = Math.min(partBack(L), partBack(Rr)) - .4, hw = PT.w / 2;
    const Yp = Math.min(elev(x - .05), elev(x + .05));   // 아치 바닥 높이 (그 층)
    const sm = off(S.mb(x - hw, x + hw, zb), Yp), GM = (x0, x1, z) => off(G.mb(x0, x1, z), Yp);
    // 뒤 기둥 벽 (방과 방을 나눔): 블록 줄눈 + 앞면 장식 (뾰족 막힌 아치·작은 감실)
    for (let y = 0; y < PT.h; y += .45) for (let z = zb; z < PT.backZ; z += .9) box(sm, x - hw, y, z, x + hw, Math.min(PT.h, y + .43), Math.min(PT.backZ, z + .88), tone(C.stone, x, y, z));
    box(sm, x - hw - .15, 0, PT.backZ - .3, x + hw + .15, .5, PT.backZ + .15, RGB(C.stoneDark, 1.1));                 // 받침
    for (let y = .5; y < 4.6; y += .2) { const hw2 = lancet(.9, 3.2, 4.4, y); if (hw2 > 0) { box(sm, x - hw2 - .08, y, PT.backZ, x - hw2, y + .2, PT.backZ + .07, RGB(C.stoneHi)); box(sm, x + hw2, y, PT.backZ, x + hw2 + .08, y + .2, PT.backZ + .07, RGB(C.stoneHi)); } }
    box(sm, x - .25, 2.0, PT.backZ, x + .25, 2.6, PT.backZ + .15, RGB(C.skull, .7));                                    // 감실 속 해골
    box(GM(x - .1, x + .1, PT.backZ), x - .17, 2.3, PT.backZ + .151, x - .06, 2.38, PT.backZ + .16, GL('red', .9));
    box(GM(x - .1, x + .1, PT.backZ), x + .06, 2.3, PT.backZ + .151, x + .17, 2.38, PT.backZ + .16, GL('red', .9));
    // 머리 위 아치 띠 (길을 가로지름) + 뒤쪽 어깨 (비스듬한 받침)
    const pf = off(PF.mb(x - hw, x + hw, PT.frontZ), Yp);   // [ncread] 길 앞쪽을 가리는 부분(아치 띠 앞쪽 + 앞 기둥)은 따로 — 캐릭터가 뒤에 있으면 흐려짐 (nightclub_lights.js drawPortalFront)
    for (let z = PT.backZ; z < PT.frontZ; z += .6) box(z + .3 > PT.fadeZ ? pf : sm, x - .45, PT.rib[0], z, x + .45, PT.rib[1], Math.min(PT.frontZ, z + .58), tone(C.stone, x, 9, z));
    for (let i = 0; i < 6; i++) box(sm, x - .45, PT.rib[0] - .3 - i * .3, PT.backZ, x + .45, PT.rib[0] - i * .3, PT.backZ + 1.1 - i * .18, tone(C.stoneHi, x, i, 3));
    // 앞 기둥 (화면 맨 아래 앞을 지나감 — 얇게)
    for (let y = 0; y < PT.h; y += .5) box(pf, x - .4, y, PT.frontZ, x + .4, y + .48, PT.frontZ + .7, tone(C.stoneDark, x, y, 2, .25));   // [ncread] 흐려지는 쪽
    // 문턱 띠 (돌)
    for (let z = PT.backZ; z < FZ; z += .5) topQ(floor, x - .5, z, x + .5, z + .5, yAt(x, z) + .005, tone(C.stoneHi, x, 1, z, .25));
  }
  // ---- 4) 앞쪽 가시 난간 (화면 맨 아래): 돌 기둥 + 뾰족 머리 + 사슬 / 가끔 붉은 등 ----
  for (let x = -14; x < lay.L + 14; x += 2.6) {
    if (lay.portals.some(px => Math.abs(px - x) < 1.4)) continue;
    if (lay.stairs.some(st => x > st.a - .4 && x < st.b + .2)) continue;   // [stairs] 계단탑 앞은 허공 (층계참에도 쇠 난간이 따로 있음)
    const y = yAt(x, N.frontZ) , z = N.frontZ, sm = S.mb(x, x + .5, z);
    box(sm, x - .2, y, z - .2, x + .2, y + .62, z + .2, tone(C.stone, x, 1, z));
    box(sm, x - .25, y + .62, z - .25, x + .25, y + .7, z + .25, RGB(C.stoneHi));
    box(sm, x - .13, y + .7, z - .13, x + .13, y + .82, z + .13, RGB(C.stoneHi, .9));
    box(sm, x - .05, y + .82, z - .05, x + .05, y + 1.0, z + .05, RGB(C.iron, 1.3));
    if (hash3(Math.round(x * 3), 5, 9) < .3) box(G.mb(x, x + .1, z), x - .07, y + .5, z + .2, x + .07, y + .6, z + .23, GL('red', .9));
    // [indoorvis] 기둥 머리 촛불 무더기 + 기둥을 타고 흘러내린 촛농 (원화 v5_ingame 앞 난간) — 두 기둥에 하나꼴
    if (CA.railCandles !== false && hash3(Math.round(x * 3), 7, 13) < .55) {
      const gm = G.mb(x, x + .1, z), n = 2 + (hash3(Math.round(x * 3), 8, 1) < .5 ? 1 : 0);
      candles(sm, gm, x - .02, z + .15, y + .7, n);
      for (let k = 0; k < 3; k++) { const wx = x - .16 + k * .13, len = .08 + hash3(Math.round(x * 5), k, 6) * .22; box(sm, wx - .02, y + .7 - len, z + .2, wx + .02, y + .7, z + .225, RGB(C.bone, .95)); }
      box(sm, x - .2, y + .7, z + .02, x + .2, y + .72, z + .24, RGB(C.bone, .9));   // 굳은 촛농 바닥
    }
    // [cathedral] 기둥 사이 낮은 돌 난간벽: 뾰족 구멍 줄(속은 붉은 빛) — 원화 s1 앞 난간
    { const PP = CA.parapet, nx = x + 2.6;
      if (PP.on && !lay.portals.some(px => Math.abs(px - nx) < 1.4) && !lay.stairs.some(st => nx > st.a - .4 && nx < st.b + .2) && yAt(nx, z) === y) {
        const pg = G.mb(x, nx, z), sm = S.mb(x, nx, z);
        box(sm, x + .2, y, z - .1, nx - .2, y + .1, z + .12, RGB(C.stoneHi, .95));
        box(sm, x + .2, y + PP.h, z - .1, nx - .2, y + PP.h + .07, z + .14, RGB(C.stoneHi, 1.1));
        const n = Math.floor((2.2 - .1) / (PP.open + .1)), st = (2.2 - .1) / n;
        for (let j = 0; j <= n; j++) box(sm, x + .25 + j * st - .05, y + .1, z - .08, x + .25 + j * st + .05, y + PP.h, z + .1, tone(C.stone, x + j, 2, z, .2));   // 작은 기둥
        for (let j = 0; j < n; j++) { const ox = x + .25 + (j + .5) * st; for (let yy = y + PP.h * .6; yy < y + PP.h - .01; yy += .07) { const h = lancet(st - .1, y + PP.h * .6, y + PP.h - .02, yy + .035); const ww = (st - .1) / 2 - Math.max(0, h); if (ww > .005) { frontQ(sm, ox - (st - .1) / 2, yy, ox - (st - .1) / 2 + ww, yy + .07, z + .1, RGB(C.stone)); frontQ(sm, ox + (st - .1) / 2 - ww, yy, ox + (st - .1) / 2, yy + .07, z + .1, RGB(C.stone)); } } }   // 뾰족 머리 (앞면만)
        frontQ(pg, x + .2, y + .1, nx - .2, y + PP.h, z - .06, GL('red', PP.k * .35));   // 구멍 속 붉은 빛
      } }
    for (let i = 1; i < 12; i++) { const t = i / 12, cx = x + .25 + 2.1 * t, cy = y + .55 - Math.sin(t * Math.PI) * .25; box(sm, cx - .05, cy - .04, z - .04, cx + .05, cy + .04, z + .04, RGB(C.iron, 1.2)); }
  }

  // 방 하나
  function buildRoom(p) {
    const D = p.def, zb = D.backZ, a = p.a, b = p.b, len = b - a, yb = p.room === 'crypt' ? N.cryptY : 0, Y = p.y, rise = p.y1 - p.y, stair = p.room === 'stair';
    curY = Y;
    const sm = (x0, x1, z = zb) => off(S.mb(x0, x1, z), Y), gm = (x0, x1, z = zb) => off(G.mb(x0, x1, z), Y);   // 이 방 장식은 방 바닥 높이(Y) 기준 좌표로
    const xa = p === lay.parts[0] ? a - 16 : a, xb = p === lay.parts[lay.parts.length - 1] ? b + 16 : b;
    // 창 자리 (벽기둥 사이 가운데)
    const bays = stair ? 0 : Math.max(2, Math.round(len / 7)), bw = len / Math.max(1, bays);
    const wins = [];
    for (let i = 0; i < bays; i++) wins.push(a + bw * (i + .5));
    if (p.room === 'apse') { const ocx = a + PARTS.apse.zone.cx; for (let i = wins.length - 1; i >= 0; i--) if (Math.abs(wins[i] - ocx) < N.organ.w + 1) wins.splice(i, 1); }   // [organ] 오르간 뒤 창은 뺌
    // [cathedral] 아케이드가 있는 방: 창은 아치 칸 가운데(아치 사이로 보이게), 벽기둥은 아케이드 기둥 뒤 · 창은 더 크고 꼭대기가 화면 안에 · 장미창 자리는 비움
    const CR = CA.rooms[p.room], arc = CR && !stair ? planArc(p, CR.arc) : null, roses = (CR?.rose ?? []).map(o => a + o), RW = { ...CA.win, ...(CR?.win ?? {}) };
    if (arc) { wins.length = 0; for (const [x0, x1] of arc.bays) { const cx = (x0 + x1) / 2; if (x1 - x0 > 1.6 && cx > a + 1 && cx < b - 1) wins.push(cx); } }
    if (CR) { for (let i = wins.length - 1; i >= 0; i--) if (roses.some(rx => Math.abs(rx - wins[i]) < CA.rose[0] + 1.3) || (p.room === 'bar' && Math.abs(wins[i] - (a + len / 2)) < 2.3)) wins.splice(i, 1); }
    const vTop = 8.6 - (15.5 - zb) * .137;   // 고정 카메라 화면 위 끝이 뒤 벽에 닿는 높이 (층 바닥 기준)
    if (RW.alt) for (let i = wins.length - 1; i >= 0; i--) if (i % 2 === 0) wins.splice(i, 1);
    const winW = CR ? RW.w : 1.4, wt = CR ? yb + (RW.top ?? Math.min(5.6, vTop - RW.topPad)) : yb + 4.7, ws = CR ? wt - winW * 1.0 : yb + 3.0, wsill = CR ? yb + RW.sill : yb + 1.4;
    const RR = CA.rose[0], RY = yb + CA.rose[1];
    const inWin = (x, y) => wins.some(cx => { const h = lancet(winW, ws, wt, y); return y >= wsill && h > 0 && Math.abs(x - cx) < h; }) || roses.some(rx => Math.hypot(x - rx, y - RY) < RR + .05);
    // 바깥 풍경 계단: 벽에 크게 깨진 뾰족 창 (가장자리는 들쭉날쭉 부서짐)
    // [stairs] 계단탑: 계단 옆이 허공이라 뒤 벽이 층 아래 N.stairs.drop m까지 보임 (층 아래는 큰 블록 — 정점 절약)
    //  바깥 풍경 계단은 벽이 바닥 아래까지 무너져 큰 구멍 (아래 윗선 = stairLow, 들쭉날쭉) → 폐허 뉴욕이 화면 위쪽 대부분을 채움
    const wy0 = stair ? -N.stairs.drop : yb - .2, low = stair && p.view ? stairLow(p) : null;
    const OW = N.outside, ocx = (a + b) / 2, opW = len - 2 * (low ? N.stairs.view.margin : OW.margin), opS = OW.sill + rise * .5 + 2.6 + (low ? N.stairs.view.archUp : 0), opT = opS + 3.8;   // [stairs] 구멍 더 넓고 높게
    const inOpen = (x, y) => { if (!p.view) return false; const h = lancet(opW, opS, opT, y); const j = (hash3(Math.round(x * 3), Math.round(y * 3), 77) - .5) * .5; return y >= (low ? low(x) : OW.sill + j) && h > 0 && Math.abs(x - ocx) < h + j; };
    // 뒤 벽: 돌 블록 (줄마다 엇갈림), 창 자리는 비움
    // [cathedral] 뒤 벽 높이 자르기: 화면 위 끝(또는 아케이드 아치 위 벽)에 가려 안 보이는 위쪽 돌 블록은 만들지 않음 (계단탑 제외 — 카메라 높이가 바뀜)
    const wTop = stair ? yb + 7.2 + rise : yb + Math.min(7.2, (arc && !arc.xs ? 8.6 - (8.6 - (arc.apex + .55)) * (15.5 - zb) / (15.5 - arc.z) : vTop) + .45);
    for (let y = wy0, row = 0; y < wTop; row++) {
      const big = y < yb - .3, rh = big ? .9 : .45, cw = big ? 1.4 : .7, off = (row & 1) * cw / 2;   // [stairs] big: 층 아래 큰 블록
      for (let x = xa - off; x < xb; x += cw) {
        const x0 = Math.max(xa, x), x1 = Math.min(xb, x + cw - .02), cx = (x0 + x1) / 2;
        if (x1 - x0 < .05 || inWin(cx, y + rh / 2) || inOpen(cx, y + rh / 2)) continue;
        const k = .86 + hash3(Math.round(x * 7), row, 3) * .22, moss = vnoise(x * .3, y * .5, 17);
        const c = moss > .7 ? mixC(C.stone, C.rust, .25) : y > yb + 5 ? C.stoneDark : y < yb - .3 ? shadeC(C.stone, .8 + (y - wy0) / (yb - wy0) * .2) : C.stone;   // [stairs] 아래로 갈수록 어둡게
        box(sm(x0, x1), x0, y, zb - .3, x1, y + rh - .02, zb, RGB(c, k));
      }
      y += rh;
    }
    if (!p.view) frontQ(sm(xa, xb), xa, wy0, xb, wTop, zb - .32, RGB(C.mortar));   // 줄눈 (블록 사이)
    else for (let y = wy0; y < yb + 7.2 + rise;) { const rh = y < yb - .3 ? .9 : .45, cw = rh * .78; for (let x = xa; x < xb; x += cw) if (!inOpen(x + cw / 2, y + rh / 2)) frontQ(sm(x, x + cw), x, y, x + cw, y + rh, zb - .32, RGB(C.mortar)); y += rh; }   // 깨진 창 자리는 비움
    if (p.view) { outside(p, sm, gm, low); tracery(p, sm, gm, ocx, opW, opS, opT, zb, low); }
    // 뾰족 창: 돌 테두리 + 스테인드글라스 (어둡게 빛남, 방 색) + 납 선
    const pal = RW.pal ?? (D.pal.length ? D.pal : ['violet']), wk = CR ? RW.k : [.28, .53];
    for (const cx of wins) {
      const g = gm(cx - 1, cx + 1), s = sm(cx - 1, cx + 1);
      for (let y = wsill; y < wt; y += .15) {
        const h = lancet(winW, ws, wt, y + .075); if (h <= 0) continue;
        box(s, cx - h - .14, y, zb - .05, cx - h, y + .15, zb + .08, RGB(C.stoneHi, .95));
        box(s, cx + h, y, zb - .05, cx + h + .14, y + .15, zb + .08, RGB(C.stoneHi, .95));
        for (let x = cx - h; x < cx + h - .02; x += .15) {
          const i = Math.floor((x - cx + 2) / .15), j = Math.floor((y - wsill) / .15);
          const sym = Math.abs(i - Math.floor(2 / .15)), q = hash3(sym, j >> 1, 31);
          const lead = (j % 4 === 3) || (sym % 3 === 2 && j > 2);
          const cname = pal[Math.floor(q * pal.length)], kk = lead ? .06 : wk[0] + hash3(sym, j, 5) * (wk[1] - wk[0]);
          frontQ(g, x + .01, y + .01, Math.min(cx + h, x + .15) - .01, y + .14, zb - .1, lead ? [.03, .03, .04] : GL(cname === 'white' ? 'ice' : cname, kk));
        }
      }
      box(s, cx - winW / 2 - .25, wsill - .18, zb - .05, cx + winW / 2 + .25, wsill, zb + .2, RGB(C.stoneHi));   // 창턱
      RF(cx, Y + (ws + wt) / 2, zb, .45, GL(pal[0] === 'white' ? 'ice' : pal[0]), .3);   // [clublight]
      for (let y = wsill; y < ws; y += .5) box(s, cx - .03, y, zb - .08, cx + .03, y + .5, zb - .04, RGB(C.iron));   // 가운데 창살
    }
    // 벽기둥 (창 사이) + 가고일 + 기둥머리
    for (let i = 0; i <= bays; i++) {
      if (i === 0 || i === bays || arc) continue;
      const px = a + bw * i;
      const s = sm(px - .6, px + .6);
      for (let y = yb; y < wTop; y += .45) box(s, px - .45, y, zb, px + .45, y + .43, zb + .5, tone(C.stone, px, y, 1));   // [cathedral] 보이는 높이까지
      box(s, px - .6, yb, zb, px + .6, yb + .55, zb + .7, RGB(C.stoneDark, 1.2));
      box(s, px - .58, yb + 2.7, zb, px + .58, yb + 2.95, zb + .7, RGB(C.stoneHi));
      gargoyle(s, gm(px - .4, px + .4), px, yb + 2.95, zb + .45, hash3(i, 3, 7) < .5 ? 1 : -1);
      // 위로 갈라지는 궁륭 갈빗대 (화면 위 끝에 살짝)
      for (let k = 0; k < 8; k++) { const y = yb + 4.4 + k * .3; box(s, px - .2 - k * .18, y, zb, px + .2 - k * .18, y + .3, zb + .35, RGB(C.stoneHi, .9)); box(s, px - .2 + k * .18, y, zb, px + .2 + k * .18, y + .3, zb + .35, RGB(C.stoneHi, .9)); }
    }
    // 머리 위 조명 트러스 + 무빙 라이트 자리
    const T = N.truss;
    if (D.spots) {
      const ty = T.y + (p.room === 'crypt' ? N.cryptY : 0) + (p.room === 'runway' ? N.runH * .5 : 0), s = sm(a, b, T.z);
      for (const dz of [-.22, .22]) box(s, a + .8, ty, T.z + dz - .05, b - .8, ty + .1, T.z + dz + .05, RGB(C.iron, 1.3));
      for (const dz of [-.22, .22]) box(s, a + .8, ty + .45, T.z + dz - .05, b - .8, ty + .55, T.z + dz + .05, RGB(C.iron, 1.3));
      for (let x = a + .8; x < b - 1; x += .5) { const up = Math.round((x - a) * 2) & 1; for (let k = 0; k < 5; k++) { const yy = ty + .1 + (up ? k : 4 - k) * .07; box(s, x + k * .1, yy, T.z - .03, x + k * .1 + .1, yy + .1, T.z + .03, RGB(C.rust, .9)); } }
      for (let x = a + 2; x < b - 1; x += 6) box(s, x, ty + .55, T.z - .04, x + .08, ty + 3.5, T.z + .04, RGB(C.iron));   // 매다는 사슬
      const n = D.spots, cols = D.pal;
      for (let i = 0; i < n; i++) {
        const fx = a + 2 + (len - 4) * (i + .5) / n;
        box(s, fx - .14, ty - .28, T.z - .14, fx + .14, ty, T.z + .14, RGB(C.steel, 1.4));   // 무빙 헤드 몸통
        box(s, fx - .05, ty - .05, T.z - .05, fx + .05, ty + .1, T.z + .05, RGB(C.iron));
        out.fixtures.push({ kind: 'spot', room: p.room, part: p, x: fx, y: Y + ty - .3, z: T.z, col: cols[i % cols.length], ph: R() * 6.28, sp: N.spot.speed[0] + R() * (N.spot.speed[1] - N.spot.speed[0]), bx: fx + (R() - .5) * 2, bz: (R() - .5) * 3.2, yb: Y + yb });
      }
    }
    for (let i = 0; i < (D.lasers ?? 0); i++) {
      const lx = a + len * (i + .5) / D.lasers + (R() - .5) * 3, ly = yb + 2.6 + R() * 1.2;
      box(sm(lx - .2, lx + .2), lx - .16, ly - .12, zb + .05, lx + .16, ly + .12, zb + .4, RGB(C.steel, 1.4));
      out.fixtures.push({ kind: 'laser', room: p.room, part: p, x: lx, y: Y + ly, z: zb + .45, col: ['red', 'magenta', 'cyan'][i % 3], ph: R() * 6.28, sp: N.laser.speed[0] + R() * (N.laser.speed[1] - N.laser.speed[0]), yb: Y + yb });
    }
    if (D.mirrorBall) out.fixtures.push({ kind: 'ball', room: p.room, part: p, x: a + len / 2, y: Y + yb + N.mirrorBall.y, z: -1.2, yb: Y + yb });
    // 먼 군중 자리 (기본: 뒤 바닥 전체) · 길 가장자리 손님 무리
    const crowd = (x0, x1, z0, z1, dens, y = yb) => { if (dens > 0 && x1 > x0 && z1 > z0) out.crowd.push({ x0, x1, z0, z1, y: y + Y, n: Math.round((x1 - x0) * dens), room: p.room }); };
    for (let i = 0; i < (D.edge ?? 0) * 2; i++) {
      const ex = a + 2.5 + (len - 5) * (i + .5) / (D.edge * 2) + (R() - .5) * 2;
      if (lay.grates.some(g => Math.abs(g.x - ex) < 2)) continue;
      if (lay.ramps.some(q => q.kind !== 'stair' && ex > q.a - 1.2 && ex < q.b + 1.2)) continue;   // 계단탑 계단 위엔 손님이 서도 됨
      if (stair) continue;   // [stairs] 계단탑: 계단 옆이 허공 → 길 가장자리 손님 없음 (좁은 계단을 막지 않게)
      out.edge.push({ x: ex, side: i & 1, room: p.room, part: p });
    }
    for (const rx of roses) roseWindow(sm(rx - RR, rx + RR), gm(rx - RR, rx + RR), rx, RY, zb, RR, pal);   // [cathedral] 장미창
    if (arc) for (const px of arc.piers) if (px > a + 1 && px < b - 1) {   // [cathedral] 아케이드 기둥 뒤 벽기둥 (가고일은 몇 개만)
      const s = sm(px - .6, px + .6);
      for (let y = yb; y < wTop; y += .9) box(s, px - .45, y, zb, px + .45, Math.min(wTop, y + .88), zb + .4, tone(C.stone, px, y, 1));
      if (zb < arc.z - 2.2) gargoyle(s, gm(px - .4, px + .4), px, yb + 2.95, zb + .4, hash3(Math.round(px), 3, 7) < .5 ? 1 : -1);
    }
    THEME[p.room]?.(p, { sm, gm, crowd, a, b, len, zb, yb, wins, arc });
    if (arc) arcade(p, { sm, gm, a, b, zb, yb }, arc);   // [cathedral]
    if (p.room === 'apse') {   // [cathedral] 제단 양옆: 큰 쇠 촛대 + 봉헌 촛불 단
      const cx = a + PARTS.apse.zone.cx;
      for (const sd of [-1, 1]) {
        const x1 = cx + sd * 4.75, x2 = cx + sd * 7.4;
        candelabra(sm(x1 - .3, x1 + .3, -6.5), gm(x1 - .3, x1 + .3, -6.5), x1, -6.5, 0, 2.0, 5);
        votive(sm(x2 - .7, x2 + .7, -6.4), gm(x2 - .7, x2 + .7, -6.4), x2, -6.4, 0, 1.3);
      }
    }
    if (!THEME_OWN_CROWD.has(p.room)) crowd(a + .8, b - .8, zb + 1.1, -5.15, D.crowd ?? 0);
  }

  // 가고일 (기둥머리 위 웅크린 돌짐승): 몸·머리·뿔·날개, 눈은 붉게 (glow)
  function gargoyle(s, g, x, y, z, f) {
    const c = RGB(C.stoneHi, 1.05), d = RGB(C.stone, .9);
    box(s, x - .25, y, z - .15, x + .25, y + .35, z + .25, c);            // 몸
    box(s, x - .3, y, z + .15, x - .12, y + .15, z + .38, d); box(s, x + .12, y, z + .15, x + .3, y + .15, z + .38, d);   // 앞발
    box(s, x - .16, y + .3, z + .2, x + .16, y + .55, z + .5, c);         // 머리
    box(s, x - .2, y + .52, z + .25, x - .12, y + .72, z + .32, d); box(s, x + .12, y + .52, z + .25, x + .2, y + .72, z + .32, d);   // 뿔
    box(s, x - .55, y + .2, z - .1, x - .25, y + .65, z + .05, d); box(s, x + .25, y + .2, z - .1, x + .55, y + .65, z + .05, d);     // 날개
    box(s, x - .1, y + .33, z + .5, x + .1, y + .4, z + .58, RGB(C.stoneDark));   // 벌린 입
    box(g, x - .11, y + .44, z + .5, x - .04, y + .49, z + .505, GL('red', 1)); box(g, x + .04, y + .44, z + .5, x + .11, y + .49, z + .505, GL('red', 1));
  }
  // [organ] 큰 날개 가고일 (보스방 제단 받침 위, 원화 v4_bg_organ): 웅크린 몸·앞발 발톱·벌린 입(속은 붉게 빛남)·붉은 눈·뿔·위로 펼친 박쥐 날개·꼬리. f = 머리를 돌릴 쪽(가운데), sc = 크기
  function bigGargoyle(s, g, x, y, z, f, sc) {
    const c = RGB(C.stoneHi, 1.4), d = RGB(C.stone, 1.25), e = RGB(C.stoneDark, 1.5);
    const B = (m, x0, y0, z0, x1, y1, z1, col) => box(m, x + Math.min(x0, x1) * sc, y + y0 * sc, z + z0 * sc, x + Math.max(x0, x1) * sc, y + y1 * sc, z + z1 * sc, col);
    const hx = f * .04;
    B(s, -.22, 0, -.28, .22, .36, .12, c);                         // 엉덩이·몸
    B(s, -.19, .22, -.08, .19, .52, .24, c);                       // 가슴 (앞으로 숙임)
    for (const e2 of [-1, 1]) {
      B(s, e2 * .08, 0, .08, e2 * .21, .3, .3, d);                  // 앞발
      for (let i = 0; i < 3; i++) B(s, e2 * (.09 + i * .042), 0, .3, e2 * (.12 + i * .042), .05, .37, e);   // 발톱
      B(s, e2 * .2, 0, -.22, e2 * .27, .18, .02, d);                // 뒷다리
    }
    B(s, hx - .15, .44, .14, hx + .15, .66, .4, c);                // 머리
    B(s, hx - .11, .52, .38, hx + .11, .63, .56, c);               // 윗주둥이
    B(s, hx - .1, .36, .34, hx + .1, .43, .54, d);                 // 아래턱 (벌림)
    B(g, hx - .08, .43, .4, hx + .08, .52, .545, GL('red', 1));    // 입 속
    for (const e2 of [-1, 1]) {
      B(s, hx + e2 * .085 - .015, .45, .53, hx + e2 * .085 + .015, .52, .56, RGB(C.bone, 1.2));   // 송곳니
      B(g, hx + e2 * .1 - .045, .57, .4, hx + e2 * .1 + .045, .63, .415, GL('red', 1.4));       // 눈
      B(s, hx + e2 * .1, .64, .2, hx + e2 * .15, .8, .28, d); B(s, hx + e2 * .13, .78, .14, hx + e2 * .19, .88, .2, d);   // 뿔
      // 날개: 어깨에서 위·바깥으로 뻗은 뼈 + 계단식 막 + 아래로 처진 손가락 끝
      for (let i = 0; i < 6; i++) B(s, e2 * (.16 + i * .085), .5 + i * .085, -.16, e2 * (.24 + i * .085), .58 + i * .085, -.08, c);
      for (let yy = .3; yy < .98; yy += .07) { const xe = .2 + (yy - .3) / .68 * .56, xs = .17 + Math.max(0, yy - .8) * 1.4; if (xe > xs) B(s, e2 * xs, yy, -.2, e2 * xe, yy + .07, -.13, (Math.round(yy * 14) & 1) ? d : e); }
      for (const [fx, fy] of [[.42, .22], [.58, .38], [.72, .55]]) B(s, e2 * (fx - .03), fy, -.19, e2 * (fx + .03), fy + .12, -.14, d);
      B(s, e2 * .66, 1.0, -.15, e2 * .7, 1.1, -.11, c);              // 날개 끝 가시
    }
    for (let i = 0; i < 4; i++) B(s, .14 + i * .05, .02 + i * .03, -.3 - i * .07, .2 + i * .05, .08 + i * .03, -.24 - i * .07, d);   // 꼬리
  }
  // [organ] 관 스피커 (원화 v4_bg_organ): 서 있는 육각 관(어깨가 넓고 아래·위가 좁음) + 녹슨 쇠 테두리 + 어두운 그릴 판 + 둥근 우퍼(테·콘·캡) + 징 + 가운데 쪽 옆면 붉은 줄
  function coffinSpeaker(k, x, zf, h, w, nW, sd, ring) {
    const cs = k.sm(x - w, x + w, zf), cg = k.gm(x - w, x + w, zf), rows = Math.round(h / .14), rh = h / rows, y0 = .22, d = .75;
    box(cs, x - w * .5, 0, zf - d - .05, x + w * .5, y0, zf + .08, RGB(C.stone, 1.05), RGB(C.stoneHi));   // 받침
    const half = u => w / 2 * (u < .7 ? .64 + u * .52 : 1 - (u - .7) * 1.4);
    for (let i = 0; i < rows; i++) {
      const u = (i + .5) / rows, ww = half(u), yy = y0 + i * rh, ex = x - sd * ww;
      box(cs, x - ww, yy, zf - d, x + ww, yy + rh, zf, RGB(0x2d2527, 1 + (i & 1) * .07), RGB(0x2d2527, 1.25));
      if (i > 0 && i < rows - 1) frontQ(cs, x - ww + .1, yy, x + ww - .1, yy + rh, zf + .015, RGB(0x0d0c0f, 1 + (i & 1) * .08));
      box(cg, sd > 0 ? ex - .025 : ex, yy + .01, zf - d * .75, sd > 0 ? ex : ex + .025, yy + rh - .01, zf - d * .2, GL('red', .9));   // 붉은 옆 줄
      if (i % 3 === 1) for (const e of [-1, 1]) box(cs, x + e * (ww - .05) - .028, yy + rh / 2 - .028, zf, x + e * (ww - .05) + .028, yy + rh / 2 + .028, zf + .035, RGB(C.chrome, .95));   // 징
    }
    for (let j = 0; j < nW; j++) {
      const wy = y0 + h * (.2 + j * (.56 / Math.max(1, nW - 1))), ww = half((wy - y0) / h), R = Math.min(ww - .16, h * .12);
      ring(cs, x, wy, zf + .015, R, .055, RGB(C.chrome, .5), 16);
      ring(cs, x, wy, zf + .02, R * .6, .04, RGB(0x29262b), 12);
      box(cs, x - R * .2, wy - R * .2, zf + .015, x + R * .2, wy + R * .2, zf + .07, RGB(C.chrome, .45));
    }
  }
  // 바깥 풍경 (계단탑의 깨진 창 너머): 달밤의 폐허 뉴욕 — [clublight] 2026-12-02 다시 만듦 (사용자 '원경 도시가 엉터리 같다', 원화 docs/art/nightclub/v8_*)
  //  고정 카메라 기준으로 '보이는 각도'(화면 높이)에 맞춰 놓음: 깊이 z의 높이 = 계단 중간 눈높이 + 기울기 × 카메라까지 거리 (기울기 = N.outside 의 *S 값)
  //  하늘 띠 + 별 → 큰 달(+ 고품질은 달무리 빛망울) + 구름 띠 → 먼 마천루(옅은 청회색 안개 속, 첨탑·다리) → 가운데(짙은 청회색, 아르데코 첨탑·기운 탑·불 켜진 창)
  //  → 가까운 폐허(거의 검정, 부서진 층·철근·물탱크·비상계단·희미한 창) · 지붕 위 모서리는 달빛 테두리 · 불길(FIRE, 고품질은 연기 기둥·불빛)
  //  모두 빛나는 정점색 → 클럽 조명·분위기와 무관하게 차가운 색 그대로 (멀수록 밝고 푸르고 대비가 약함 = 대기 원근)
  function outside(p, sm, gm, low = null) {
    const OW = N.outside, base = p.y, rise = p.y1 - p.y, mid = (p.a + p.b) / 2, Rr = rng((lay.seed + p.a * 13) >>> 0);
    const E = base + rise * .5 + 8.6;                                   // 계단 중간에서의 카메라 눈높이
    const dist = z => 15.5 - z, Y = (z, s) => E + s * dist(z), X = (z, o) => mid + o * dist(z);
    const om = z => OUT.mb(mid - 60, mid + 60, z);
    const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const sk = OW.sky2;
    // 하늘: 지평선 쪽 옅은 청회색 → 위로 검푸름 (기울기로 띠를 나눔)
    { const z = -95, bm = om(z);
      for (let i = 0; i < 24; i++) { const s0 = -.62 + i * .025, t = Math.min(1, Math.max(0, (s0 + .4) / .27)); frontQ(bm, X(z, -.9), Y(z, s0), X(z, .9), Y(z, s0 + .0255), z, lerp3(sk[0], sk[1], t)); }
      for (let i = 0; i < 90; i++) { const o = (Rr() - .5) * 1.6, s = -.26 + Rr() * .14, k = .35 + Rr() * .55, r = .1 + Rr() * .12; frontQ(bm, X(z, o), Y(z, s), X(z, o) + r, Y(z, s) + r, z + .05, [k * .9, k * .92, k]); }   // 별
    }
    // 달 (복셀 원: 바다 얼룩·가장자리 어둡게) + 구름 띠 (달 앞을 가로지름, 달빛 받은 윗가장자리)
    const mz = -88, md = dist(mz), mx = X(mz, OW.moonS[0]), my = Y(mz, OW.moonS[1]), mr = OW.moonS[2] * md;
    { const bm = om(mz), st = mr / 15;
      for (let yy = -mr; yy < mr; yy += st) for (let xx = -mr; xx < mr; xx += st) {
        const d = Math.hypot(xx + st / 2, yy + st / 2) / mr; if (d > 1) continue;
        const cr = vnoise((xx / mr + 3) * 2.2, (yy / mr + 3) * 2.2, 5), k = 1.08 - (cr > .6 ? .2 : cr > .5 ? .08 : 0) - d * d * .18;
        frontQ(bm, mx + xx, my + yy, mx + xx + st, my + yy + st, mz, [.98 * k, .96 * k, .88 * k]);
      }
      const cz = mz + 4, cm = om(cz);
      for (let c = 0; c < 12; c++) {   // 구름: 둥근 덩이가 이어진 납작한 띠 (아래는 어둡고 달 쪽 윗가장자리는 달빛)
        const s = -.215 - Rr() * .05 + (c < 2 ? .008 : 0), o = c < 2 ? OW.moonS[0] + (c ? .05 : -.06) : (Rr() - .5) * 1.5, w = (.1 + Rr() * .16) * dist(cz), h = .0035 * dist(cz), x0 = X(cz, o) - w / 2, y0 = Y(cz, s);
        for (let k = 0; k < 4; k++) for (let q = 0; q < 3; q++) { const ww = w * (.45 - k * .08) * (.6 + Rr() * .5), xo = x0 + w * (q * .3 + Rr() * .15) ; frontQ(cm, xo, y0 + k * h, xo + ww, y0 + (k + 1) * h, cz + k * .01, k === 3 ? [.2, .23, .32] : k === 2 ? [.13, .15, .22] : [.08, .095, .15]); }
      }
    }
    // 건물 하나: 앞면(아래로 갈수록 안개색), 윗면 = 달빛 테두리, 부서진 꼭대기, 창
    const bld = (z, x, w, top, L, opt = {}) => {
      const bm = om(z), dep = Math.min(6, w * .8), bot = opt.bot ?? Y(z, -.7), n = opt.bot != null ? 1 : 6;
      for (let i = 0; i < n; i++) {   // 앞면을 높이 띠로 (아래쪽이 안개에 묻힘)
        const y0 = bot + (top - bot) * i / n, y1 = bot + (top - bot) * (i + 1) / n, t = Math.pow(1 - (i + .5) / n, 2.2);
        frontQ(bm, x, y0, x + w, y1, z, lerp3(L.c, L.haze, t * .85));
      }
      topQ(bm, x, z - dep, x + w, z, top, L.rim);
      if (opt.bot == null && !opt.plain) {   // 위로 좁아지는 층 (셋백) · 안테나
        let t = top, ww = w;
        for (let k = 0; k < 2 && Rr() < .45; k++) { const nw = ww * (.55 + Rr() * .25), nx = x + (w - nw) * (.2 + Rr() * .6), nt = t + (.006 + Rr() * .012) * dist(z); frontQ(bm, nx, t, nx + nw, nt, z - .4, L.c); topQ(bm, nx, z - dep * .7, nx + nw, z - .4, nt, L.rim); t = nt; ww = nw; }
        if (Rr() < .3) box(bm, x + w * (.3 + Rr() * .4), t, z - .8, x + w * .5 + .0012 * dist(z), t + (.01 + Rr() * .02) * dist(z), z - .6, L.rim);
      }
      if (opt.side) sideQ(bm, x + w, bot, z - dep, top, z, lerp3(L.c, [0, 0, 0], .3), 1);
      // 부서진 꼭대기: 들쭉날쭉한 잔해 + 철근
      if (opt.broken) for (let k = 0; k < 3 + w; k++) {
        const bx = x + Rr() * w * .9, bw = w * (.08 + Rr() * .2), bh = (Rr() * .025) * dist(z);
        box(bm, bx, top, z - dep * .6, Math.min(x + w, bx + bw), top + bh, z - .01, L.c, L.rim);
        if (Rr() < .4) box(bm, bx, top, z - .3, bx + .02 * dist(z) * .1, top + bh + .012 * dist(z), z - .1, L.steel ?? L.c);
      }
      // 창: 줄마다 어두운 칸, 드문드문 불 켜짐 (가까운 층은 깨진 구멍)
      if (opt.win) { const cw = L.win[0] * dist(z), ch = L.win[1] * dist(z);
        for (let wy = top - ch * 2.2; wy > Math.max(bot, Y(z, -.62)); wy -= ch * 2) for (let wx = x + cw * .8; wx < x + w - cw * 1.2; wx += cw * 2) {
          const q = Rr(); if (q < .45 || (LITE && q <= 1 - L.lit)) continue;
          frontQ(bm, wx, wy, wx + cw, wy + ch, z + .02, q > 1 - L.lit ? [.9 * L.litK, .58 * L.litK, .24 * L.litK] : lerp3(L.c, [0, 0, 0], .45));
        } }
      if (opt.fire) { const fx = x + w * (.2 + Rr() * .6), fs = dist(z) / 50, fm = FIRE.mb(fx - 2, fx + 2, z);
        for (let f = 0; f < 7; f++) { const fw = (.15 + Rr() * .4) * fs, fh = (.2 + Rr() * .8) * fs, ox = (Rr() - .5) * 1.2 * fs; frontQ(fm, fx + ox - fw / 2, top, fx + ox + fw / 2, top + fh, z + .06, f < 3 ? [1.3, .62, .16] : [1.1, .3 + Rr() * .15, .06]); }
        out.fires.push({ x: fx, y: top, z: z + .1, s: fs }); }
    };
    const L3 = OW.layers2;
    // 먼 층: 옅은 청회색 마천루 + 엠파이어 스테이트형 첨탑 + 무너진 다리
    { const L = L3.far, z = L.z;
      for (let o = -.8; o < .8;) { const w = (.025 + Rr() * .05) * dist(z), top = Y(z, L.top[0] + Rr() * (L.top[1] - L.top[0])); bld(z, X(z, o), w, top, L, { fire: Rr() < .1, win: true }); o += w / dist(z) + Rr() * .012; }
      const ex = X(z, OW.spireS), ez = z + 1, d = dist(ez);   // 첨탑: 층층이 좁아지는 몸통 + 돛대
      const w = .05 * d; let y = Y(ez, -.7);
      for (const [hs, k] of [[.43, 1], [.025, .78], [.018, .58], [.012, .4], [.01, .22], [.03, .05]]) { const top = y + hs * d; bld(ez, ex - w * k / 2, w * k, top, L, { bot: k === 1 ? undefined : y, plain: true, win: k === 1 }); y = top; }
      const bx = X(z + 2, OW.bridgeS), bz = z + 2, bd = dist(bz), deckY = Y(bz, -.45);   // 다리: 탑 둘 (뾰족 아치 구멍) + 상판 + 늘어진 줄 (가운데 끊김)
      for (const tx of [bx - .09 * bd, bx + .09 * bd]) { box(om(bz), tx - .006 * bd, Y(bz, -.7), bz - .5, tx + .006 * bd, Y(bz, -.355), bz, L.c, L.rim); }
      box(om(bz), bx - .2 * bd, deckY - .004 * bd, bz - .3, bx - .015 * bd, deckY, bz + .05, L.c, L.rim); box(om(bz), bx + .03 * bd, deckY - .004 * bd, bz - .3, bx + .2 * bd, deckY, bz + .05, L.c, L.rim);
      for (const [x0, x1, sg] of [[bx - .2 * bd, bx - .09 * bd, 1], [bx - .09 * bd, bx - .01 * bd, -1], [bx + .09 * bd, bx + .2 * bd, -1]]) for (let i = 0; i < 16; i++) { const t = i / 16, xx = x0 + (x1 - x0) * t, top = Y(bz, -.355), sag = sg > 0 ? top + (deckY - top) * (1 - t) * (.3 + .7 * (1 - t)) : top + (deckY - top) * t * (.3 + .7 * t); frontQ(om(bz), xx, sag, xx + (x1 - x0) / 16, sag + .0025 * bd, bz + .1, L.rim); }
    }
    // 가운데 층: 짙은 청회색, 아르데코 첨탑(크라이슬러형), 기운 탑, 불 켜진 창, 물탱크
    { const L = L3.mid, z = L.z;
      for (let o = -.75; o < .75;) { const w = (.035 + Rr() * .06) * dist(z), top = Y(z, L.top[0] + Rr() * (L.top[1] - L.top[0])); bld(z, X(z, o), w, top, L, { broken: Rr() < .55, win: true, fire: Rr() < .12 }); if (Rr() < .25) waterTower(om(z), X(z, o) + w * .3, top, z - 1, dist(z) * .012, L); o += w / dist(z) + Rr() * .01; }
      const cx = X(z + 1.5, OW.decoS), cz = z + 1.5, d = dist(cz), w = .045 * d;   // 아르데코 첨탑: 몸통 + 겹겹 아치 왕관 + 바늘
      let y = Y(cz, -.31); bld(cz, cx - w / 2, w, y, L, { win: true, plain: true });
      for (let k = 0; k < 5; k++) { const ww = w * (1 - k * .17), hh = .011 * d; for (let a = 0; a < 7; a++) { const u = a / 6 * Math.PI, ax = cx + Math.cos(u) * ww / 2, ay = y + Math.sin(u) * hh; box(om(cz), ax - .004 * d, y, cz - 1, ax + .004 * d, ay + .003 * d, cz + .01, L.deco, L.rim); } if (k % 2 === 0) for (let a = 1; a < 6; a++) { const u = a / 6 * Math.PI; frontQ(om(cz), cx + Math.cos(u) * ww * .35 - .0015 * d, y + Math.sin(u) * hh * .5, cx + Math.cos(u) * ww * .35 + .0015 * d, y + Math.sin(u) * hh * .5 + .004 * d, cz + .03, [.75, .7, .55]); } y += hh; }
      box(om(cz), cx - .0025 * d, y, cz - .6, cx + .0025 * d, y + .05 * d, cz, L.deco, L.rim);
      const lx = X(z + 3, OW.leanS), lz = z + 3, ld = dist(lz), lw = .05 * ld;   // 기운 탑 (위로 갈수록 옆으로 밀림 + 꼭대기 부서짐)
      for (let k = 0; k < 14; k++) { const y0 = Y(lz, -.6) + k * .016 * ld, lean = k * k * .0009 * ld; bld(lz, lx + lean, lw * (k > 11 ? .7 : 1), y0 + .016 * ld, L, { broken: k === 13, win: k > 4, bot: k ? y0 : undefined, plain: true }); }
    }
    // 가까운 층: 거의 검정, 부서진 층(뚫린 구멍)·철근·물탱크·비상계단·희미한 창
    { const L = L3.near, z = L.z;
      for (let o = -.7; o < .7;) { const w = (.05 + Rr() * .07) * dist(z), x = X(z, o), top = Y(z, L.top[0] + Rr() * (L.top[1] - L.top[0]));
        bld(z, x, w, top, L, { broken: true, win: true, side: true, fire: Rr() < .1 });
        const bm = om(z), d = dist(z);
        if (Rr() < .5) { const hy = top - .03 * d; box(bm, x + w * .2, hy, z - .3, x + w * .65, hy + .012 * d, z + .05, [.01, .01, .015]); for (let k = 0; k < 4; k++) box(bm, x + w * (.25 + k * .12), hy, z + .05, x + w * (.25 + k * .12) + .02, hy + .015 * d, z + .1, L.steel); }   // 무너진 층 (검은 구멍 + 드러난 철근)
        if (Rr() < .55) { const fx = x + w * (Rr() < .5 ? .1 : .62), fw = w * .28; for (let fy = top - .02 * d; fy > Y(z, -.6); fy -= .018 * d) { box(bm, fx, fy, z, fx + fw, fy + .0012 * d, z + .3, L.steel); for (let k = 0; k < 5; k++) { const t = k / 5; box(bm, fx + fw * t, fy - .018 * d * t, z + .25, fx + fw * t + .002 * d, fy - .018 * d * t + .002 * d, z + .3, L.steel); } } }   // 비상계단
        if (Rr() < .35) waterTower(bm, x + w * .55, top, z - 1, d * .011, L);
        o += w / dist(z) + Rr() * .008; }
    }
    // [stairs] 발아래 층: 탑 바로 아래 가까운 옥상들 (계단 옆 허공 사이로 내려다보임 — 높이감) · 물탱크·불길·희미한 창
    if (low && L3.low) { const L = L3.low, z = L.z;
      for (let o = -.65; o < .65;) { const w = (.06 + Rr() * .08) * dist(z), x = X(z, o), top = Y(z, L.top[0] + Rr() * (L.top[1] - L.top[0]));
        bld(z, x, w, top, L, { broken: Rr() < .6, win: true, side: true, fire: Rr() < .14 });
        if (Rr() < .4) waterTower(om(z), x + w * .5, top, z - 1, dist(z) * .012, L);
        o += w / dist(z) + Rr() * .006; }
    }
    // 대성당 버팀벽 (창 너머 바로 바깥, 비스듬히) + 창턱 가고일 + 부서진 돌 조각
    const s = sm(p.a, p.b, -8), g = gm(p.a, p.b, -7);
    for (const [bx, dir] of [[p.a + 1.4, 1], [p.b - 1.4, -1]]) for (let i = 0; i < 14; i++) { const u = i / 14; box(s, bx + dir * u * 3 - .35, OW.sill + rise * .5 + 1 + u * 5.5, -9.6, bx + dir * u * 3 + .35, OW.sill + rise * .5 + 1.6 + u * 5.5, -8.6, tone(C.stone, bx, i, 7)); }
    const sy = x => low ? low(x) : OW.sill + (x - p.a) / (p.b - p.a) * rise * .2;   // [stairs] 무너진 벽 윗선 위에 얹힘
    for (let x = p.a + 1; x < p.b - 1; x += 1.7) box(s, x, sy(x) - .15, p.def.backZ - .5, x + .5 + hash3(Math.round(x * 7), 1, 1) * .6, sy(x) + .15, p.def.backZ + .2, RGB(C.stoneHi, .9));
    if (low) {   // [stairs] 탑 바깥 벽기둥이 아래 어둠까지 (높이감) + 무너진 벽 위 가고일 하나
      for (const bx of [p.a + 1.4, p.b - 1.4]) for (let y = OW.sill + rise * .5 + 1, k = 0; y > -34; y -= 1.2, k++) box(s, bx - .45 - k * .01, y - 1.2, -9.8, bx + .45 + k * .01, y, -8.6, tone(C.stone, bx, k, 9, .2));
      const gx = p.a + (p.b - p.a) * .62; gargoyle(s, g, gx, Math.max(low(gx - .4), low(gx), low(gx + .4)), p.def.backZ - .1, -1);
    } else {
      gargoyle(s, g, p.a + 1.6, OW.sill + rise * .25, p.def.backZ - .1, 1);
      gargoyle(s, g, p.b - 1.6, OW.sill + rise * .75, p.def.backZ - .1, -1);
    }
    out.views.push({ a: p.a, b: p.b, y: base, y1: p.y1, mx, my, mz, mr });
  }
  // [clublight] 깨진 큰 창의 돌 창살·트레이서리(뾰족 아치 칸·장미 고리, 일부는 부서져 끊김) + 창틀에 남은 유리 조각(옅은 얼음빛)
  // [stairs] 바깥 풍경 계단의 무너진 벽 윗선 (층 바닥 기준 높이): 계단을 따라 오르고 들쭉날쭉 + 군데군데 덜 무너진 덩어리 (N.stairs.view)
  function stairLow(p) {
    const V = N.stairs.view, rise = p.y1 - p.y, len = p.b - p.a;
    return x => { const t = Math.max(0, Math.min(1, (x - p.a - .9) / (len - 1.8)));
      return V.low + rise * t + (vnoise(x * .45, 2.5, 61) - .5) * V.jag + (hash3(Math.round(x * 2.5), 7, 63) - .5) * .5 + (vnoise(x * .22, 9.5, 67) > .66 ? 1.3 : 0); };
  }
  // [stairs] 바깥 풍경이 없는 계단탑: 계단 옆 허공 = 어두운 계단 우물 — 뒤 벽을 따라 아래 층에서 꺾여 올라오는 다른 계단(쇠 난간) + 아래쪽 벽 촛대 + 허공에 늘어진 사슬과 갈고리
  function stairwell(p, k) {
    const { a, b, zb } = k, rise = p.y1 - p.y, n = N.stairs.steps, x0 = a + .9, x1 = b - .9, run = (x1 - x0) / n, dh = rise / n, zf = zb + 1.5, Yb = -N.stairs.drop, iron = RGB(C.iron, 1.25);
    { const g = k.gm(a, b), c = GL('red');   // 우물 아래에서 올라오는 붉은 빛 (뒤 벽 아래쪽, 아래로 갈수록 밝게)
      for (let i = 0; i < 8; i++) { const y = -3.5 + i * .5, t = N.stairs.well * Math.pow(1 - i / 8, 1.5); frontQ(g, a + .9, y, b - .9, y + .5, zb + .01, [c[0] * t, c[1] * t, c[2] * t]); } }
    for (let i = 0; i < n; i++) {   // 오른쪽으로 내려가는 계단 (단 i의 높이 -dh·(i+1))
      const sx0 = x0 + run * i, sx1 = sx0 + run, h = -dh * (i + 1), s = k.sm(sx0, sx1, zf);
      topQ(s, sx0, zb, sx1, zf, h, tone(C.stone, sx0, h, 2, .15));
      sideQ(s, sx1, h - dh, zb, h, zf, RGB(C.stoneDark, 1.1), 1);   // 챌판 (+x를 향함)
      frontQ(s, sx0, Yb, sx1, h, zf, tone(C.stoneDark, sx0, 1, zf, .1));
    }
    const yl = x => -dh * (x - x0) / run - .05, rz = zf - .06;
    for (let x = x0 + .2; x < x1; x += .4) { const y = yl(x); box(k.sm(x, x + .1, rz), x - .02, y, rz - .02, x + .02, y + .85, rz + .02, iron); }
    for (let x = x0; x < x1 - 1e-6; x += .25) { const y = yl(x + .125) + .82; box(k.sm(x, x + .25, rz), x, y, rz - .04, x + .26, y + .06, rz + .04, iron); }
    for (let x = a + 2.6; x < b - 1; x += 3.2) { const y = yl(x) + 1.9, s = k.sm(x - .3, x + .3), g = k.gm(x - .3, x + .3); box(s, x - .12, y - .3, zb, x + .12, y, zb + .3, iron); candles(s, g, x, zb + .18, y, 2); }   // 아래쪽 벽 촛대
    for (const [cx, cz, bot] of [[a + 4.3, -2.2, -2.4], [a + 9.6, -1.4, -.8]]) {   // 늘어진 사슬 + 갈고리
      const s = k.sm(cx - .2, cx + .2, cz);
      for (let y = bot, i = 0; y < 7.5; y += .17, i++) box(s, cx - (i & 1 ? .025 : .05), y, cz - (i & 1 ? .05 : .025), cx + (i & 1 ? .025 : .05), y + .15, cz + (i & 1 ? .05 : .025), iron);
      box(s, cx - .03, bot - .35, cz - .03, cx + .03, bot, cz + .03, iron); box(s, cx, bot - .4, cz - .03, cx + .18, bot - .34, cz + .03, iron); box(s, cx + .14, bot - .34, cz - .03, cx + .19, bot - .2, cz + .03, iron);
    }
  }
  //  [stairs] low(x) 주면(무너진 벽): 창살 밑동이 무너진 벽 윗선에서 시작, 가운데 창살은 늘 부러짐 + 부러진 창살은 위에서 매달린 토막도 남음 (가운데가 트여 풍경이 크게 보임)
  function tracery(p, sm, gm, cx, w, S, T, zb, low = null) {
    const s = sm(cx - w / 2, cx + w / 2, zb), g = gm(cx - w / 2, cx + w / 2, zb), z0 = zb - .32, z1 = zb - .05, st = RGB(C.stoneHi, .95), sd = RGB(C.stone, .85), sill = N.outside.sill;
    const topAt = dx => { for (let y = T; y > sill; y -= .05) if (lancet(w, S, T, y) >= Math.abs(dx)) return y; return sill; };
    const mull = [-2.3, 0, 2.3].map(o => cx + o), br = mull.map((x, i) => low ? (i === 1 || hash3(Math.round(x * 3), p.a, 41) < .5) : hash3(Math.round(x * 3), p.a, 41) < .4 && i !== 1);
    const seg = (x, y0, y1) => { for (let y = y0; y < y1; y += .3) { box(s, x - .16, y, z0, x + .16, Math.min(y1, y + .29), z1, tone(C.stoneHi, x, y, 3, .2)); box(s, x - .07, y, z1, x + .07, Math.min(y1, y + .29), z1 + .06, RGB(C.stone, 1.05)); } };
    mull.forEach((x, i) => { const base = low ? low(x) : sill, top = topAt(x - cx) - .1, end = br[i] ? base + (low ? .5 + hash3(i, p.a, 9) * 1.2 : 1 + hash3(i, p.a, 9) * 2.2) : top;
      seg(x, base, end);
      if (br[i]) for (let k = 0; k < 3; k++) box(s, x - .09 + k * .05, end, z0, x - .04 + k * .05, end + .1 + hash3(k, i, 3) * .2, z1, sd);   // 부서진 끝
      if (br[i] && low) { const hb = top - 1 - hash3(i, p.a, 13) * 1.6; seg(x, hb, top); for (let k = 0; k < 3; k++) box(s, x - .09 + k * .05, hb - .1 - hash3(k, i, 5) * .25, z0, x - .04 + k * .05, hb, z1, sd); } });   // [stairs] 위에서 매달린 토막
    // 창살 사이 뾰족 아치 (칸마다) + 가운데 위 장미 고리
    const bays = [cx - w / 2, ...mull, cx + w / 2];
    for (let i = 0; i < bays.length - 1; i++) { const a = bays[i], b = bays[i + 1], bw = b - a, m = (a + b) / 2, ys = Math.min(topAt(a - cx), topAt(b - cx)) - 1.4;
      if (hash3(i, p.a, 17) < .3) continue;   // 이 칸의 아치는 무너짐
      for (let y = ys; y < ys + 1.2; y += .1) { const h = lancet(bw - .2, ys + .5, ys + 1.2, y + .05); if (h <= 0) break; box(s, m - h - .07, y, z0, m - h + .03, y + .1, z1, st); box(s, m + h - .03, y, z0, m + h + .07, y + .1, z1, st); } }
    const rc = topAt(0) - 1.3, rr = .75;
    for (let k = 0; k < 20; k++) { if (k > 13 && k < 17) continue; const t = k / 20 * Math.PI * 2; box(s, cx + Math.cos(t) * rr - .07, rc + Math.sin(t) * rr - .07, z0, cx + Math.cos(t) * rr + .07, rc + Math.sin(t) * rr + .07, z1, st); }
    for (let k = 0; k < 4; k++) { const t = k / 4 * Math.PI * 2 + .78; for (let u = .15; u < rr; u += .14) box(s, cx + Math.cos(t) * u - .04, rc + Math.sin(t) * u - .04, z0, cx + Math.cos(t) * u + .04, rc + Math.sin(t) * u + .04, z1, sd); }
    // 남은 유리 조각: 창살·창틀 가장자리에 들쭉날쭉 (바깥 달빛을 머금은 옅은 빛)
    for (let i = 0; i < 26; i++) { const side = i % (mull.length + 2), x = side < mull.length ? mull[side] + (i & 1 ? .1 : -.1 - .25) : cx + (side === mull.length ? -1 : 1) * (lancet(w, S, T, sill + 1) - .3), y = sill + .3 + hash3(i, p.a, 5) * (S - sill + 1.5), hh = .12 + hash3(i, 2, p.a) * .35;
      if (side < mull.length && br[side] && y > sill + 1) continue;
      frontQ(g, x, y, x + .22 + hash3(i, 7, 7) * .15, y + hh, zb - .2, GL('ice', .12 + hash3(i, 3, 3) * .1)); }
  }
  // 물탱크 (지붕 위): 다리 넷 + 나무통 + 원뿔 지붕 (s = 크기 m)
  function waterTower(bm, x, y, z, s, L) {
    for (const lx of [-.4, .4]) box(bm, x + lx * s - .05 * s, y, z - .1 * s, x + lx * s + .05 * s, y + .9 * s, z, L.steel);
    box(bm, x - .45 * s, y + .9 * s, z - .7 * s, x + .45 * s, y + 1.9 * s, z, L.c, L.rim);
    for (let k = 0; k < 3; k++) box(bm, x - (.4 - k * .14) * s, y + (1.9 + k * .15) * s, z - .6 * s, x + (.4 - k * .14) * s, y + (2.05 + k * .15) * s, z, L.c, L.rim);
  }
  // 샹들리에: 쇠 고리 + 촛불 (불꽃은 glow) + 위로 사슬
  function chandelier(s, g, x, y, z, rr = .7) {
    RF(x, y + curY + .2, z, rr, GL('amber'), .55);   // [clublight] 젖은 바닥에 비침
    for (let i = 0; i < 12; i++) { const t = i / 12 * Math.PI * 2, cx = x + Math.cos(t) * rr, cz = z + Math.sin(t) * rr * .6; box(s, cx - .09, y, cz - .06, cx + .09, y + .1, cz + .06, RGB(C.iron, 1.2)); if (i % 2 === 0) { box(s, cx - .03, y + .1, cz - .03, cx + .03, y + .26, cz + .03, RGB(C.bone, 1.1)); box(g, cx - .025, y + .27, cz - .025, cx + .025, y + .34, cz + .025, GL('amber', 1.2)); } }
    for (let i = 0; i < 4; i++) { const t = i / 4 * Math.PI * 2 + .4; for (let k = 0; k < 6; k++) { const u = k / 6; box(s, x + Math.cos(t) * rr * (1 - u) - .02, y + .1 + u * .9, z + Math.sin(t) * rr * .6 * (1 - u) - .02, x + Math.cos(t) * rr * (1 - u) + .02, y + .1 + u * .9 + .15, z + Math.sin(t) * rr * .6 * (1 - u) + .02, RGB(C.iron)); } }
    box(s, x - .03, y + 1, z - .03, x + .03, y + 4, z + .03, RGB(C.iron));
    for (let i = 0; i < 4; i++) box(s, x - .12, y - .3 - i * .08, z - .12, x + .12, y - .22 - i * .08, z + .12, RGB(C.iron, .9 + i * .1));   // 아래 가시
  }
  // 붉은 벨벳 끈 칸막이 (놋쇠 기둥 + 늘어진 끈)
  function ropeLine(s, x0, x1, z, y) {
    for (let x = x0; x <= x1 + 1e-6; x += 1.6) {
      box(s, x - .09, y, z - .09, x + .09, y + .05, z + .09, RGB(C.brass)); box(s, x - .03, y, z - .03, x + .03, y + .85, z + .03, RGB(C.brass, 1.2)); box(s, x - .06, y + .85, z - .06, x + .06, y + .95, z + .06, RGB(C.brass, 1.3));
      if (x + 1.6 <= x1 + 1e-6) for (let i = 1; i < 10; i++) { const t = i / 10, cx = x + 1.6 * t, cy = y + .78 - Math.sin(t * Math.PI) * .22; box(s, cx - .09, cy - .03, z - .03, cx + .09, cy + .03, z + .03, RGB(C.rope)); }
    }
  }
  // 관 모양 스피커 (육각 관 + 둥근 스피커 + 붉은 네온 테두리)
  function coffin(s, g, x, z, y, h, w) {
    for (let i = 0; i < 12; i++) {
      const u = i / 12, yy = y + u * h, ww = (u < .75 ? w * (.62 + u * .5) : w * (1 - (u - .75) * 1.6)) / 2;
      box(s, x - ww, yy, z - .35, x + ww, yy + h / 12, z + .2, RGB(0x121114, 1 + (i & 1) * .08));
      box(g, x - ww - .03, yy, z + .2, x - ww, yy + h / 12, z + .23, GL('red', .8)); box(g, x + ww, yy, z + .2, x + ww + .03, yy + h / 12, z + .23, GL('red', .8));
    }
    for (const k of [.25, .55]) for (let i = 0; i < 8; i++) { const t = i / 8 * Math.PI * 2, rr = w * .22; box(s, x + Math.cos(t) * rr - .06, y + h * k + Math.sin(t) * rr - .06, z + .2, x + Math.cos(t) * rr + .06, y + h * k + Math.sin(t) * rr + .06, z + .26, RGB(C.chrome, .6)); }
  }
  // [torch] 벽 횃불 (config.js NIGHTCLUB.torch): 벽에 박은 쇠 판 + 앞·위로 비스듬히 뻗은 쇠 팔 + 받침 막대 + 쇠 바구니(가시 테·속 숯)
  //  x = 가운데, y = 바구니 윗면 높이(방 기준), z = 벽 앞면 z → 불꽃 자리를 out.torches에 (불꽃·불빛·불티는 nightclub_lights.js)
  function torch(s, x, y, z) {
    const T = N.torch, iron = RGB(C.iron, 1.45), dark = RGB(C.iron, 1.15), cz = z + T.out;
    box(s, x - .075, y - .62, z, x + .075, y - .18, z + .04, dark);                                  // 벽 판
    for (const yy of [y - .58, y - .26]) box(s, x - .095, yy, z, x + .095, yy + .05, z + .06, iron);  // 판 띠 (못 박은 쇠띠)
    for (let i = 0; i < 4; i++) { const t = i / 3; box(s, x - .028, y - .48 + t * .26, z + .04 + t * (T.out - .08), x + .028, y - .41 + t * .26, z + .1 + t * (T.out - .08), iron); }   // 팔
    box(s, x - .03, y - .22, cz - .03, x + .03, y - .07, cz + .03, iron);                             // 받침 막대
    box(s, x - .1, y - .09, cz - .1, x + .1, y - .03, cz + .1, iron);                                 // 바구니 바닥
    box(s, x - .115, y - .04, cz - .115, x + .115, y, cz + .115, dark);                              // 바구니 테
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(s, x + dx * .1 - .015, y, cz + dz * .1 - .015, x + dx * .1 + .015, y + .09, cz + dz * .1 + .015, iron);   // 가시
    out.torches.push({ x, y: curY + y, z: cz, ph: hash3(Math.round(x * 7), Math.round(y * 5), 41) * 6.28 });
    RF(x, curY + y + .2, cz, .2, T.c, T.refl);   // 젖은 바닥에 비친 불빛 (고품질)
  }
  // 고딕 탁자 + 촛불
  function candles(s, g, x, z, y, n = 3) { for (let i = 0; i < n; i++) { const cx = x + (i - (n - 1) / 2) * .13, h = .12 + hash3(Math.round(x * 9), i, 4) * .2; box(s, cx - .035, y, z - .035, cx + .035, y + h, z + .035, RGB(C.bone, 1.15)); box(g, cx - .025, y + h, z - .025, cx + .025, y + h + .07, z + .025, GL('amber', 1.2)); } }

  // ---------------- [cathedral] 성당 건축 (config.js NIGHTCLUB.cathedral) ----------------
  // 뾰족 아치 안쪽 반폭: 반폭 s, 어깨(기둥머리) 높이 sp, 꼭대기 ap → 높이 y에서의 반폭 (ap 위면 -1). 양쪽 원호가 꼭대기에서 만남 (높이 ≥ 반폭이면 뾰족)
  function archHW(s, sp, ap, y) {
    if (y <= sp) return s;
    if (y >= ap) return -1;
    const h = ap - sp, R = (s * s + h * h) / (2 * s), c = s - R;
    return Math.max(0, c + Math.sqrt(Math.max(0, R * R - (y - sp) * (y - sp))));
  }
  // 아케이드 계획: 기둥 x 목록 + 아치 칸 [왼쪽 기둥 오른 면, 오른쪽 기둥 왼 면, 어깨 높이, 꼭대기 높이] (양끝은 방 사이 아치 통로 벽까지 반 아치, maxSpan보다 넓은 칸은 트임)
  function planArc(p, A) {
    if (!A) return null;
    const first = p === lay.parts[0], last = p === lay.parts[lay.parts.length - 1];
    const lo = first ? p.a - 15 : p.a + 1.2, hi = last ? p.b + 15 : p.b - 1.2, piers = [];
    let xs = A.xs;
    if (!xs) { xs = []; for (let x = A.x0; p.a + x < hi + .01; x += A.every) xs.push(x); }
    for (const ox of xs) { const x = p.a + ox; if (x < lo || x > hi) continue; if (A.skip && ox > A.skip[0] && ox < A.skip[1]) continue; piers.push(x); }
    const hw = A.w / 2, bays = [], PW = N.portal.w / 2, yb = 0, ap = yb + A.apex;
    const supp = [first ? null : p.a + PW, ...piers, last ? null : p.b - PW].filter(v => v != null);
    for (let i = 0; i + 1 < supp.length; i++) {
      const l = supp[i] + (i === 0 && !first ? 0 : hw), r = supp[i + 1] - (i + 2 === supp.length && !last ? 0 : hw), s = (r - l) / 2;
      if (r - l > .8 && r - l < CA.maxSpan) bays.push([l, r, Math.min(ap - s * (A.low ? .95 : 1.08), yb + (A.low ? 2.2 : 3.4)), ap]);
    }
    // 기둥머리 높이 = 붙은 칸 중 낮은 어깨 (기본 2.6)
    const caps = piers.map(x => { const sp = bays.filter(q => Math.abs(q[0] - hw - x) < .05 || Math.abs(q[1] + hw - x) < .05).map(q => q[2]); return sp.length ? Math.min(...sp) : (A.low ? 1.95 : 2.6); });
    return { ...A, piers, caps, bays, zf: A.z + A.d / 2 };
  }
  // 아케이드 세우기: 다발 기둥(받침 두 단·몸·앞/옆 원기둥·기둥머리) + 칸마다 뾰족 아치 테(밝은 돌) + 아치 위 벽 + 돌림띠
  //  돌 색에 업라이트를 구워 넣음(아래에서 방 조명 색으로 물듦 — CA.up) + 기둥 앞 모서리 빛줄·아치 안쪽 테 빛줄(glow, 분위기 밝기를 따름)
  //  기둥 발치 업라이트 기구 → out.piers (nightclub_lights.js가 기둥을 타고 오르는 빛줄기로 그림)
  function arcade(p, k, A) {
    const RC = CA.rooms[p.room] ?? {}, pal = RC.washPal ?? (p.def.pal.length ? p.def.pal : ['violet']);
    const yb = k.yb, top = yb + Math.min(A.top ?? 6.6, 8.6 - (15.5 - A.z) * .137 + .2), hw = A.w / 2, zf = A.zf, zb0 = A.z - A.d / 2, ring = A.low ? .42 : A.slim ? .2 : .3, rowH = .15;
    const [stone, hiC] = A.low ? CA.stone.slice(2) : CA.stone, U = CA.up;
    const GLK = CA.glow, SOF = CA.soffit;
    // 업라이트를 구운 돌 색: 바닥 가까울수록 방 조명 색이 더해짐
    const lit = (c, x, y, cn, j = .14, kk = 1) => { const b = tone(c, x, y, 7, j), g = GL(cn), f = U.k * kk * Math.max(0, 1 - (y - yb) / U.h) ** 1.5; return [b[0] + g[0] * f * .35, b[1] + g[1] * f * .35, b[2] + g[2] * f * .35]; };
    A.bays.forEach(([l, r, sp0, ap0], bi) => {
      const cx = (l + r) / 2, s = (r - l) / 2, sp = sp0 + yb, ap = ap0 + yb;
      const sM = k.sm(l, r, zb0), gM = k.gm(l, r, zf), cn = pal[bi % pal.length];
      const wall = (x0, x1, y, y1 = y + rowH) => { if (x1 - x0 > .01) frontQ(sM, x0, y, x1, y1, zf - .1, tone(stone, x0, y, 3, .14)); };   // 아치 위 벽은 앞면 한 장 (정점 절약)
      const rg = (x0, x1, y) => { if (x1 - x0 > .01) box(sM, x0, y, zb0 + .05, x1, y + rowH, zf, lit(hiC, x0 * 3, y, cn, .12, 1.3)); };
      for (let y = sp; y < top; y += rowH) {
        const yy = y + rowH / 2, hI = archHW(s, sp, ap, yy), hO = archHW(s + ring, sp, ap + ring * 1.15, yy);
        if (hO < 0) { for (let y2 = y; y2 < top; y2 += .45) wall(l, r, y2, Math.min(top, y2 + .45)); break; }   // 아치 위는 큰 줄 몇 장
        wall(l, Math.max(l, cx - hO), y); wall(Math.min(r, cx + hO), r, y);
        if (hI < 0) rg(cx - hO, cx + hO, y);
        else {
          rg(Math.max(l, cx - hO), cx - hI, y); rg(cx + hI, Math.min(r, cx + hO), y);
          if (SOF > 0 && !A.slim && Math.round((y - sp) / rowH) % 2 === 0) { const kk = SOF * (1 - (yy - sp) / (ap - sp) * .6), y1 = Math.min(ap, y + rowH * 2); frontQ(gM, cx - hI - .035, y, cx - hI + .01, y1, zf + .005, GL(cn, kk)); frontQ(gM, cx + hI - .01, y, cx + hI + .035, y1, zf + .005, GL(cn, kk)); }
        }
      }
      const sc = ap + ring * 1.15 + .1;   // 돌림띠 (아치 꼭대기 위)
      if (sc < top) box(sM, l, sc, zb0, r, sc + .14, zf + .1, RGB(hiC, 1.05));
      if (A.low) {   // 납골당: 아치 위 벽에 해골 줄 + 아치 꼭대기 쐐기돌
        for (let x = l + .25; x < r - .2; x += .34) { box(sM, x - .11, sc + .2, zf - .05, x + .11, sc + .44, zf + .12, RGB(C.skull, .62 + hash3(Math.round(x * 9), 4, 1) * .3)); box(sM, x - .07, sc + .29, zf + .12, x - .02, sc + .35, zf + .125, RGB(C.mortar)); box(sM, x + .02, sc + .29, zf + .12, x + .07, sc + .35, zf + .125, RGB(C.mortar)); }
        box(sM, cx - .13, ap - .05, zf - .1, cx + .13, ap + ring * 1.15 + .05, zf + .08, RGB(C.skull, .8));
      } else if (!A.slim && s > 1.4) {   // 아치 위 벽: 막힌 네잎 장식 (돌 고리)
        const qy = Math.min(top - .5, sc + .45);
        for (let i = 0; i < 12; i++) { const q = i / 12 * Math.PI * 2, rr = .22 + .07 * Math.cos(q * 4); box(sM, cx + Math.cos(q) * rr - .05, qy + Math.sin(q) * rr - .05, zf - .12, cx + Math.cos(q) * rr + .05, qy + Math.sin(q) * rr + .05, zf - .02, RGB(hiC, 1.1)); }
      }
      if (A.slim) {   // 회랑: 아치 속 트레이서리 — 가운데 가는 기둥 + 작은 두 아치
        const sp2 = sp + .25, s2 = s / 2 - .04;
        for (const sd of [-1, 1]) for (let y = sp2; y < ap - .1; y += .1) { const h2 = archHW(s2, sp2, sp2 + s2 * 1.4, y + .05); if (h2 < 0) break; const c2 = cx + sd * s2; box(sM, c2 - h2 - .04, y, zf - .14, c2 - h2, y + .1, zf - .06, RGB(hiC)); box(sM, c2 + h2, y, zf - .14, c2 + h2 + .04, y + .1, zf - .06, RGB(hiC)); }
        box(sM, cx - .04, yb + .3, zf - .14, cx + .04, sp2, zf - .06, RGB(hiC, .9));
      }
    });
    // 기둥
    A.piers.forEach((x, i) => {
      const sP = k.sm(x - hw - .3, x + hw + .3, zb0), gP = k.gm(x - hw, x + hw, zf), cname = pal[i % pal.length];
      const capY = yb + A.caps[i], sh = A.slim ? .12 : Math.min(.26, A.w * .28);
      if (A.slim) {   // 가는 쌍기둥 (회랑)
        box(sP, x - hw - .05, yb, zb0 - .05, x + hw + .05, yb + .28, zf + .05, RGB(stone, 1.1), RGB(hiC));
        for (const sd of [-1, 1]) for (let y = yb + .28; y < capY; y += .5) box(sP, x + sd * hw * .5 - sh, y, A.z - sh, x + sd * hw * .5 + sh, Math.min(capY, y + .49), A.z + sh, lit(hiC, x + sd, y, cname, .1));
        box(sP, x - hw - .06, capY, zb0 - .06, x + hw + .06, capY + .22, zf + .06, RGB(hiC, 1.15));
        box(sP, x - hw * .6, capY + .22, zb0, x + hw * .6, top, zf, tone(stone, x, capY, 4));
      } else {
        box(sP, x - hw - .2, yb, zb0 - .14, x + hw + .2, yb + .28, zf + .2, lit(stone, x, yb, cname, .1, .8), RGB(hiC));        // 받침 아래 단
        box(sP, x - hw - .1, yb + .28, zb0 - .07, x + hw + .1, yb + .6, zf + .12, lit(stone, x, yb + .3, cname, .1, .9), RGB(hiC)); // 받침 위 단
        for (let y = yb + .6, row = 0; y < top; y += .9, row++) box(sP, x - hw, y, zb0, x + hw, Math.min(top, y + .88), zf, lit(stone, x + row, y, cname, .16, .8));   // 몸 (블록 줄)
        for (let y = yb + .6; y < top; y += .9) box(sP, x - sh, y, zf, x + sh, Math.min(top, y + .88), zf + .14, lit(hiC, x, y, cname, .08, 1.2));   // 앞 원기둥 (위까지 — 궁륭 갈빗대로)
        for (const sd of [-1, 1]) for (let y = yb + .6; y < capY; y += .9) { const xa2 = x + sd * hw, xb2 = x + sd * (hw + .12); box(sP, Math.min(xa2, xb2), y, A.z - sh * .7, Math.max(xa2, xb2), Math.min(capY, y + .88), A.z + sh * .7, lit(hiC, x + sd, y, cname, .08)); }   // 옆 원기둥 (아치 테를 받침)
        box(sP, x - hw - .18, capY, zb0 - .06, x + hw + .18, capY + .24, zf + .22, RGB(hiC, 1.2));   // 기둥머리
        box(sP, x - hw - .06, capY - .1, zb0, x + hw + .06, capY, zf + .18, RGB(stone, 1.25));
        for (let j = 0; j < 3; j++) box(sP, x - hw - .12 + j * (hw + .06), capY + .05, zf + .18, x - hw + .02 + j * (hw + .06), capY + .19, zf + .28, RGB(hiC, 1.05));   // 기둥머리 잎 장식
        // 앞 모서리 업라이트 빛줄 (아래가 밝고 위로 사라짐)
        if (GLK > 0) for (let y = yb + .6; y < yb + 3.9; y += .55) { const f = GLK * Math.pow(1 - (y - yb - .6) / 3.6, 1.6); for (const sd of [-1, 1]) frontQ(gP, x + sd * sh - .025, y, x + sd * sh + .025, y + .55, zf + .155, GL(cname, f)); }
      }
      // 업라이트 기구 (발치) + 빛줄기 자리
      box(sP, x - .16, yb, zf + .2, x + .16, yb + .13, zf + .36, RGB(C.iron, 1.3));
      box(gP, x - .1, yb + .13, zf + .23, x + .1, yb + .14, zf + .33, GL(cname, 1));
      out.piers.push({ x, y: curY + yb, z: zf + .3, col: cname, h: (capY - yb + 1.6) * CA.wash, room: p.room });
      out.crowdHoles.push({ x0: x - hw - .45, x1: x + hw + .45, z0: zb0 - .45, z1: zf + .5 });
      if (!A.low && !A.slim && i % CA.banner.every === 1) banner(sP, gP, x, zf + .16, yb);   // 걸개 (몇 기둥 걸러)
      { const T = N.torch, ev = A.slim ? T.slimEvery : T.pierEvery;   // [torch] 기둥 앞면 횃불 (걸개 아래 — 걸개 밑단보다 낮게)
        if (i % ev === 0) torch(sP, x, A.low ? Math.min(T.yLow, A.caps[i] - .4) : Math.min(T.y, A.caps[i] - .45, CA.banner.y[0] - .6), A.slim ? A.z + .12 : zf + .14); }
    });
  }
  // 걸개: 짙은 벨벳 천 + 뼈빛 염소 해골(뿔·눈구멍) + 아래 제비꼬리 + 위 쇠 막대 · 눈은 붉게 빛남
  const GOAT = ['W.......W', 'WW.....WW', '.WW...WW.', '..WWWWW..', '..W.W.W..', '..WWWWW..', '...WWW...', '...W.W...'];
  function banner(s, g, x, z, yb) {
    const B = CA.banner, y0 = yb + B.y[0], y1 = yb + B.y[1], w = B.w / 2, px = .07;
    box(s, x - w - .08, y1, z - .04, x + w + .08, y1 + .06, z + .06, RGB(C.iron, 1.4));
    for (let y = y0; y < y1; y += .15) {
      const notch = y < y0 + .3 ? (y0 + .3 - y) / .3 * w * .7 : 0;   // 아래 제비꼬리 (가운데가 파임)
      box(s, x - w, y, z, x - notch, y + .15, z + .03, RGB(C.velvet, .95)); box(s, x + notch, y, z, x + w, y + .15, z + .03, RGB(C.velvet, .95));
    }
    box(s, x - w, y1 - .1, z + .03, x + w, y1 - .05, z + .04, RGB(C.brass, .9));
    const cy = (y0 + y1) / 2 + .2;
    GOAT.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === 'W') box(s, x + (i - 4) * px - px / 2, cy - j * px, z + .03, x + (i - 4) * px + px / 2, cy - j * px + px, z + .05, RGB(C.bone, 1.15)); });
    box(g, x - 2.5 * px, cy - 4 * px, z + .05, x - 1.5 * px, cy - 3 * px, z + .055, GL('red', .9)); box(g, x - .5 * px, cy - 4 * px, z + .05, x + .5 * px, cy - 3 * px, z + .055, GL('red', .9));
  }
  // 장미창: 돌 바깥 고리 + 바퀴살 12개 + 안쪽 고리 + 꽃잎(방 색 유리) + 가운데 붉은 원 — 유리는 glow, 돌은 구조물
  function roseWindow(s, g, cx, cy, zb, R, pal) {
    const st = .1, K = CA.roseK;
    for (let y = cy - R; y < cy + R; y += st) for (let x = cx - R; x < cx + R; x += st) {
      const dx = x + st / 2 - cx, dy = y + st / 2 - cy, rr = Math.hypot(dx, dy) / R; if (rr > 1) continue;
      const q = (Math.atan2(dy, dx) / (Math.PI * 2) + 1) % 1, sec = q * 12, fs = sec - Math.floor(sec);
      const stoneP = rr > .9 || (rr > .44 && rr < .5) || (rr > .5 && (fs < .1 || fs > .9)) || (rr > .2 && rr < .24);
      if (stoneP) { box(s, x, y, zb - .05, x + st, y + st, zb + .1, RGB(C.stoneHi, rr > .9 ? 1.25 : 1.05)); continue; }
      let c, kk;
      if (rr < .2) { c = 'red'; kk = K * (rr < .09 ? 1.1 : .75); }
      else if (rr < .44) { c = pal[(Math.floor(sec) + 1) % pal.length]; kk = K * (.6 + .3 * Math.cos(fs * Math.PI * 2)); }
      else { const petal = Math.abs(fs - .5) < .32 - (rr - .5) * .3; c = petal ? pal[Math.floor(sec) % pal.length] : 'red'; kk = K * (petal ? .8 + (1 - rr) * .4 : .45); }
      frontQ(g, x + .008, y + .008, x + st - .008, y + st - .008, zb - .1, GL(c === 'white' ? 'ice' : c, kk));
    }
    for (let i = 0; i < 24; i++) { const q = i / 24 * Math.PI * 2, ox = cx + Math.cos(q) * (R + .06), oy = cy + Math.sin(q) * (R + .06); box(s, ox - .08, oy - .08, zb - .05, ox + .08, oy + .08, zb + .22, RGB(C.stoneHi, 1.2)); }   // 굵은 바깥 테
    RF(cx, curY + cy, zb, R * .7, GL(pal[0] === 'white' ? 'ice' : pal[0]), .45);
  }
  // 큰 쇠 촛대 (바닥에 서는 것): 세 발 + 기둥 + 가지 + 촛불 n개 (불꽃 glow)
  function candelabra(s, g, x, z, y, h = 1.7, n = 5) {
    for (const [dx, dz] of [[-.18, -.1], [.18, -.1], [0, .18]]) box(s, x + dx - .04, y, z + dz - .04, x + dx + .04, y + .12, z + dz + .04, RGB(C.iron, 1.3));
    box(s, x - .05, y, z - .05, x + .05, y + h, z + .05, RGB(C.iron, 1.35));
    box(s, x - .12, y + h * .45, z - .12, x + .12, y + h * .45 + .08, z + .12, RGB(C.iron, 1.3));
    const w = .14 * (n - 1);
    box(s, x - w / 2 - .04, y + h, z - .04, x + w / 2 + .04, y + h + .05, z + .04, RGB(C.iron, 1.35));
    for (let i = 0; i < n; i++) { const cx = x - w / 2 + i * .14, ch = .1 + hash3(Math.round(x * 7), i, 9) * .12; box(s, cx - .03, y + h + .05, z - .03, cx + .03, y + h + .05 + ch, z + .03, RGB(C.bone, 1.2)); box(g, cx - .022, y + h + .05 + ch, z - .022, cx + .022, y + h + .12 + ch, z + .022, GL('amber', 1.25)); }
    RF(x, curY + y + h + .1, z, .3, GL('amber'), .5);
  }
  // [cathedral] 거대한 석상 (기획 2026-12-03 "계단 배경이 너무 재미없어, 보스나 여전사의 거대한 석상"): 여왕 숭배 신전처럼
  //  kind 'queen' = 용접 마스크 투구(붉게 빛나는 눈 창) + 투구 뒤로 뻗친 머리칼 + 쇠사슬 철구를 든 근육질 거구 · 'mohawk'/'bob'/'dreads' = 채찍을 치켜든 여전사
  //  돌 색은 아래가 붉은 업라이트로 물듦(구움) · 뒤 벽엔 뾰족 아치 감실(어두운 판 + 돌 테) · 발밑은 벽에서 내민 까치발 받침 + 촛불 · 업라이트 빛줄기(out.piers)
  //  x = 가운데, y = 발 높이(방 기준), zc = 몸 가운데 z, H = 키(m), f = 바라보는 쪽(+1 = 오른쪽으로 몸을 틂 — 팔 방향만 뒤집음)
  function statue(sm, gm, x, y, zc, H, kind, f = 1, wallZ = null) {
    const ST = CA.statue, u = H / 13, Q = kind === 'queen', W = Q ? 1.25 : 1;
    const s = sm(x - 4 * u, x + 4 * u, zc - u), g = gm(x - 3 * u, x + 3 * u, zc + u), up = GL(ST.up);
    const col = (yy, k = 1) => { const t = Math.max(0, 1 - (yy - y) / (H * .7)) ** 1.4, b = tone(ST.stone, x, yy, 13, .12); return [b[0] * k + up[0] * t * ST.upK, b[1] * k + up[1] * t * ST.upK, b[2] * k + up[2] * t * ST.upK]; };
    const B = (x0, y0, z0, x1, y1, z1, k = 1) => box(s, x + Math.min(x0, x1) * f * u, y + y0 * u, zc + z0 * u, x + Math.max(x0, x1) * f * u, y + y1 * u, zc + z1 * u, col(y + y0 * u, k));
    const BX = (x0, y0, z0, x1, y1, z1, k = 1) => box(s, x + Math.min(x0 * f, x1 * f) * u, y + y0 * u, zc + z0 * u, x + Math.max(x0 * f, x1 * f) * u, y + y1 * u, zc + z1 * u, col(y + y0 * u, k));
    const seg = (x0, y0, x1, y1, r, z = 0, k = 1) => { const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (r * 1.1))); for (let i = 0; i <= n; i++) { const t = i / n, cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t; BX(cx - r, cy - r, z - r, cx + r, cy + r, z + r, k); } };
    // 감실 (뒤 벽) + 까치발 받침
    if (wallZ != null) {
      const nh = H + .6, nw = 4.6 * u * W, sp = y + nh - nw * 1.1, top = y + nh + .2;
      for (let yy = y - .2; yy < top; yy += .2) { const h = archHW(nw, sp, top, yy + .1); if (h < 0) break; frontQ(s, x - h, yy, x + h, yy + .2, wallZ + .02, RGB(C.stoneDark, .55)); const h2 = archHW(nw + .22, sp, top + .25, yy + .1); box(s, x - h2, yy, wallZ, x - h, yy + .2, wallZ + .2, RGB(C.stoneHi, 1.15)); box(s, x + h, yy, wallZ, x + h2, yy + .2, wallZ + .2, RGB(C.stoneHi, 1.15)); }
      for (let t = 0; t < 4; t++) { const w = (2.6 - t * .45) * u * W, d = (zc - wallZ) + (1.6 - t * .3) * u; box(s, x - w, y - (t + 1) * .22, wallZ, x + w, y - t * .22, wallZ + d, RGB(C.stoneHi, 1.2 - t * .1)); }
      candles(s, g, x - 1.6 * u * W, zc + 1.1 * u, y, 3); candles(s, g, x + 1.6 * u * W, zc + 1.1 * u, y, 2);
    }
    // 다리 (벌려 선 자세) · 부츠(가시)
    for (const sd of [-1, 1]) { BX(sd * .55 * W, 0, -.7, sd * 1.75 * W, 1.4, .9, .9); BX(sd * .6 * W, 1.4, -.6, sd * 1.6 * W, 3.4, .6); BX(sd * .5 * W, 3.4, -.75, sd * 1.75 * W, 5.4, .75); BX(sd * 1.75 * W, .5, -.1, sd * 2.0 * W, .75, .15, 1.1); }
    BX(-1.85 * W, 5.2, -.9, 1.85 * W, 6.4, .9, 1.05);                 // 엉덩이 (비키니 띠)
    BX(-1.9 * W, 6.0, .85, 1.9 * W, 6.3, .95, .75);
    BX(-1.25 * W, 6.4, -.75, 1.25 * W, 7.6, .75);                    // 허리
    BX(-1.7 * W, 7.6, -.85, 1.7 * W, 9.5, .85);                       // 가슴
    for (const sd of [-1, 1]) BX(sd * .2, 7.9, .6, sd * 1.4 * W, 9.0, 1.3, 1.1);   // 가슴 (가시 비키니)
    for (const sd of [-1, 1]) { BX(sd * 1.5 * W, 9.0, -.8, sd * 2.4 * W, 9.9, .8, 1.1); BX(sd * 1.9 * W, 9.9, -.15, sd * 2.1 * W, 10.4, .15, 1.15); }   // 어깨 가시 견갑
    BX(-.45, 9.5, -.45, .45, 10.1, .45);                              // 목
    // 팔: 한 팔은 높이 치켜듦(무기), 다른 팔은 허리에
    seg(-2.0 * W, 9.3, -2.9 * W, 11.4, .5); seg(-2.9 * W, 11.4, -2.5 * W, 13.2, .45);
    seg(2.0 * W, 9.2, 2.7 * W, 7.6, .48); seg(2.7 * W, 7.6, 1.9 * W, 6.6, .42);
    BX(-2.85 * W, 13.0, -.4, -2.15 * W, 13.8, .4, 1.1);                // 든 손
    if (Q) {
      // 용접 마스크 투구 + 붉게 빛나는 눈 창 + 뻗친 머리칼 + 케이블
      BX(-1.0, 10.0, -.95, 1.0, 12.1, .95, 1.05); BX(-1.1, 10.6, .9, 1.1, 11.6, 1.15, .85);
      box(g, x - .75 * u, y + 11.0 * u, zc + 1.15 * u, x + .75 * u, y + 11.3 * u, zc + 1.2 * u, GL('red', ST.eyeK * 1.3));
      for (let i = 0; i < 9; i++) { const a = -1.2 + i * .3, L = 1.6 + (i % 3) * .5; seg(Math.sin(a) * .9, 11.6 + Math.cos(a) * .6, Math.sin(a) * (.9 + L), 11.6 + Math.cos(a) * (.6 + L * .8), .28, -.5, .95); }
      for (let i = 0; i < 3; i++) seg(1.0, 10.5 - i * .3, 1.9 + i * .2, 9.6 - i * .4, .14, -.6, .8);   // 케이블
      // 쇠사슬 철구: 든 손에서 아래로 늘어진 사슬 + 가시 철구 (발 옆)
      const hx = -2.5 * W, by = 2.2, bx = -4.4;
      for (let i = 0; i <= 12; i++) { const t = i / 12, cx = hx + (bx - hx) * t, cy = 13.2 + (by - 13.2) * t - Math.sin(t * Math.PI) * 1.4; BX(cx - .18, cy - .18, -.18, cx + .18, cy + .18, .18, .85); }
      BX(bx - 1.0, by - 1.0, -1.0, bx + 1.0, by + 1.0, 1.0, .95);
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1]]) BX(bx + dx * 1.0 - .22, by + dy * 1.0 - .22, dz * 1.0 - .22, bx + dx * 1.45 + .22 * (dx ? 0 : 1), by + dy * 1.45 + .22 * (dy ? 0 : 1), dz * 1.45 + .22, 1.15);
      box(g, x + (bx * f - .3) * u, y + (by - .2) * u, zc + 1.0 * u, x + (bx * f + .3) * u, y + (by + .2) * u, zc + 1.05 * u, GL('cyan', ST.eyeK * .6));   // 철구 속 전기
    } else {
      BX(-.75, 10.1, -.75, .75, 11.6, .75, 1.05);                      // 머리
      for (const sd of [-.32, .32]) box(g, x + (sd * f - .12) * u, y + 10.9 * u, zc + .75 * u, x + (sd * f + .12) * u, y + 11.1 * u, zc + .8 * u, GL('red', ST.eyeK));   // 붉은 눈
      if (kind === 'mohawk') for (let i = 0; i < 6; i++) BX(-.2, 11.6, -.8 + i * .26, .2, 12.3 + Math.sin(i / 5 * Math.PI) * .9, -.55 + i * .26, 1.1);
      else if (kind === 'bob') { BX(-.95, 10.4, -.95, .95, 11.9, .65, 1.1); BX(-.95, 11.35, .6, .95, 11.75, .85, 1.1); }
      else for (let i = 0; i < 9; i++) { const a = -1.3 + i * .33; seg(Math.sin(a) * .85, 11.5, Math.sin(a) * 1.25, 8.4 + (i % 2) * .6, .17, -.55 + Math.cos(a) * .3, .9); }   // 레게 머리
      // 채찍: 든 손에서 머리 위로 크게 휘어 반대쪽으로 늘어짐
      for (let i = 0; i <= 22; i++) { const t = i / 22, a = Math.PI * (.95 - t * 1.25), R = 3.2 + t * .6; const cx = -.4 + Math.cos(a) * R, cy = 12.3 + Math.sin(a) * R * .85 - t * t * 4.5; BX(cx - .13, cy - .13, .3, cx + .13, cy + .13, .56, .85); }
    }
    out.piers.push({ x, y: curY + y, z: zc + 1.4 * u, col: ST.up, h: H * .9, room: 'statue' });   // 업라이트 빛줄기
    RF(x, curY + y + .2, zc + u, .5, GL('amber'), .3);
  }
  // 봉헌 촛불 단 (계단식 쇠 선반 3단 + 작은 초 줄)
  function votive(s, g, x, z, y, w = 1.2) {
    for (let t = 0; t < 3; t++) {
      const yy = y + .35 + t * .22, zz = z - t * .16;
      box(s, x - w / 2, y, zz - .08, x + w / 2, yy, zz + .08, RGB(C.iron, 1.1 + t * .05));
      for (let cx = x - w / 2 + .07; cx < x + w / 2 - .03; cx += .11) if (hash3(Math.round(cx * 30), t, 3) > .18) { box(s, cx - .03, yy, zz - .03, cx + .03, yy + .06, zz + .03, RGB(0x5a1016)); box(g, cx - .015, yy + .06, zz - .015, cx + .015, yy + .1, zz + .015, GL('amber', 1.1)); }
    }
    RF(x, curY + y + .7, z, w * .5, GL('amber'), .4);
  }
  // ---- 방 테마 ----
  const THEME_OWN_CROWD = new Set(['bar', 'kennel', 'cloister', 'vip', 'apse', 'crypt']);
  const THEME = {
    // 나르텍스: 거대한 철문 (방 뒤 벽), 줄 서는 벨벳 칸막이, 문지기 단상, 붉은 등
    narthex(p, k) {
      const { a, b, zb, yb } = k, dx = a + 4, s = k.sm(dx - 3, dx + 3), g = k.gm(dx - 3, dx + 3);
      // [cathedral] 성당 정문: 안으로 들어갈수록 좁아지는 뾰족 아치 테 4겹(밝고 어두운 돌 번갈아) + 박공 + 양옆 버팀벽 첨탑 → 안쪽에 쇠 징 박은 두 짝 철문 + 위 반원 벽(염소 해골 부조, 붉은 눈)
      const PO = CA.portal;
      for (let o = 0; o < PO.orders; o++) {
        const hwO = PO.hw - o * PO.step, sp = yb + PO.spring, ap = yb + PO.apex - o * PO.step, zf = zb + .55 - o * .13, col = o & 1 ? C.stone : C.stoneHi;
        for (let y = yb; y < ap + PO.step; y += .15) {
          const hO = archHW(hwO, sp, ap, y + .075), hI = archHW(hwO - PO.step, sp, ap - PO.step, y + .075);
          if (hO < 0) continue;
          if (hI < 0) box(s, dx - hO, y, zb, dx + hO, y + .15, zf, tone(col, dx, y, o, .1));
          else { box(s, dx - hO, y, zb, dx - hI, y + .15, zf, tone(col, dx - 1, y, o, .1)); box(s, dx + hI, y, zb, dx + hO, y + .15, zf, tone(col, dx + 1, y, o, .1)); }
        }
      }
      const dw = PO.hw - PO.orders * PO.step, dsp = yb + PO.spring, dap = yb + PO.apex - PO.orders * PO.step, dh = yb + PO.door;
      for (let y = yb; y < dap; y += .15) { const h = archHW(dw, dsp, dap, y + .075); if (h < 0) break; if (y < dh) { for (let x = dx - h; x < dx + h - .01; x += .3) box(s, x, y, zb - .02, Math.min(dx + h, x + .29), y + .15, zb + .05, tone(C.rust, x, y, 2, .3)); } else frontQ(s, dx - h, y, dx + h, y + .15, zb + .04, tone(C.stoneDark, dx, y, 4, .1)); }
      for (let y = yb + .35; y < dh - .1; y += .45) for (let x = dx - dw + .2; x < dx + dw - .1; x += .38) box(s, x - .04, y - .04, zb + .05, x + .04, y + .04, zb + .1, RGB(C.chrome, .7));   // 징
      box(s, dx - .04, yb, zb + .05, dx + .04, dh, zb + .12, RGB(C.iron)); box(s, dx - dw, dh - .06, zb + .04, dx + dw, dh + .06, zb + .14, RGB(C.iron, 1.3));
      { const px = .085, cy = dh + .62; GOAT.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === 'W') box(s, dx + (i - 4) * px - px / 2, cy - j * px, zb + .05, dx + (i - 4) * px + px / 2, cy - j * px + px, zb + .14, RGB(C.bone, 1.1)); });
        box(g, dx - 2.5 * px, cy - 4 * px, zb + .141, dx - 1.5 * px, cy - 3 * px, zb + .15, GL('red', 1.2)); box(g, dx - .5 * px, cy - 4 * px, zb + .141, dx + .5 * px, cy - 3 * px, zb + .15, GL('red', 1.2)); }
      for (const sd of [-1, 1]) {   // 버팀벽 첨탑
        const bx = dx + sd * (PO.hw + .35);
        for (let y = yb; y < yb + PO.apex; y += .45) box(s, bx - .28, y, zb, bx + .28, y + .43, zb + .75 - (y > yb + 2.4 ? .2 : 0), tone(C.stoneHi, bx, y, 6, .12));
        for (let t = 0; t < 5; t++) { const w = .26 - t * .05; box(s, bx - w, yb + PO.apex + t * .16, zb + .1, bx + w, yb + PO.apex + (t + 1) * .16, zb + .1 + w * 2, RGB(C.stoneHi, 1.1)); }
        box(s, bx - .12, yb + 2.2, zb + .75, bx + .12, yb + 2.6, zb + .95, RGB(C.iron, 1.2)); box(g, bx - .08, yb + 2.25, zb + .95, bx + .08, yb + 2.55, zb + .96, GL('red', 1));   // 붉은 등
        out.piers.push({ x: bx, y: curY + yb, z: zb + 1.0, col: 'red', h: PO.apex + .6, room: p.room });   // 정문 업라이트 빛줄기
      }
      RF(dx, yb + 2.4 + curY, zb + .9, 2.2, GL('red'), .5);
      // 세례반 = 붉은 펀치 그릇 (팔각 돌 받침 + 넓은 그릇 + 빛나는 붉은 펀치 + 국자)
      { const fx = a - 1.2, fz = -6.1, fs = k.sm(fx - .6, fx + .6, fz), fg = k.gm(fx - .5, fx + .5, fz);
        box(fs, fx - .42, yb, fz - .42, fx + .42, yb + .18, fz + .42, RGB(C.stoneHi, 1.1)); box(fs, fx - .16, yb + .18, fz - .16, fx + .16, yb + .7, fz + .16, RGB(C.stone, 1.2));
        box(fs, fx - .48, yb + .7, fz - .36, fx + .48, yb + .98, fz + .36, RGB(C.stoneHi, 1.2)); box(fs, fx - .36, yb + .7, fz - .48, fx + .36, yb + .98, fz + .48, RGB(C.stoneHi, 1.2));
        box(fg, fx - .4, yb + .96, fz - .3, fx + .4, yb + .985, fz + .3, GL('red', .8)); box(fg, fx - .3, yb + .96, fz - .4, fx + .3, yb + .985, fz + .4, GL('red', .8));
        box(fs, fx + .2, yb + .95, fz - .03, fx + .26, yb + 1.35, fz + .03, RGB(C.chrome, .9));
        RF(fx, yb + 1 + curY, fz, .4, GL('red'), .5); }
      k.crowd(a + 7, b - 1, zb + 1, -6.3, .7);                                   // 줄 선 손님
      ropeLine(k.sm(a + 6, b - 2, -5.6), a + 6.5, b - 2, -5.6, yb);
      const px = b - 4, ps = k.sm(px - 1, px + 1, -5.2); box(ps, px - .5, yb, -6.0, px + .5, yb + 1.05, -5.3, RGB(C.wood, 1.2), RGB(C.velvetDark)); candles(ps, k.gm(px - 1, px + 1, -5.2), px, -5.6, yb + 1.05, 3);
      chandelier(k.sm(a + 12, a + 14, -1.5), k.gm(a + 12, a + 14, -1.5), a + 13, yb + 4.2, -2.2, .8);   // [cathedral] 정문 앞을 비켜 (다음 방 쪽으로)
    },
    // 계단탑: 오르는 벽을 따라 촛대(빛) + 위를 가리키는 붉은 네온 꺾쇠, 계단 옆 쇠 난간
    stair(p, k) {
      const { a, b, zb, len } = k, rise = p.y1 - p.y, ys = x => Math.max(0, Math.min(rise, (x - a - .9) / (len - 1.8) * rise));
      // [cathedral] 계단탑 뒤 벽: 여왕과 채찍 여전사의 거대한 석상 (감실·까치발·촛불·업라이트) — 석상 자리 근처 벽 촛대·꺾쇠는 뺌
      const SS = !p.view ? CA.statue.stair : [], WK = ['mohawk', 'bob', 'dreads'], si = lay.parts.filter(q => q.key === 'stair').indexOf(p);
      SS.forEach(([ox, H, kind, f, dy], i) => statue(k.sm, k.gm, a + ox, ys(a + ox) + dy, zb + .55, H, kind === 'queen' ? 'queen' : WK[(si + i) % 3], f, zb));
      if (!p.view) for (let x = a + 1.5; x < b - 1; x += 2.2) {
        if (SS.some(([ox]) => Math.abs(a + ox - x) < 1.9 || Math.abs(a + ox - x - 1.1) < 1.9)) continue;   // [clublight] 바깥 풍경 계단은 벽 자리가 깨진 창 → 촛대·꺾쇠가 하늘에 떠 보여서 뺌
        const y = ys(x) + 2.2, s = k.sm(x - .3, x + .3), g = k.gm(x - .3, x + .3);
        box(s, x - .12, y - .3, zb, x + .12, y, zb + .3, RGB(C.iron, 1.2)); candles(s, g, x, zb + .18, y, 3);
        const cy = ys(x + 1.1) + 3.4;
        for (let i = 0; i < 4; i++) { box(g, x + .9 + i * .06, cy + i * .06, zb + .02, x + 1.0 + i * .06, cy + i * .06 + .06, zb + .05, GL('red', .9)); box(g, x + .9 + i * .06, cy + .42 - i * .06, zb + .02, x + 1.0 + i * .06, cy + .48 - i * .06, zb + .05, GL('red', .9)); }
      }
      if (!p.view) for (const ox of N.torch.stair) torch(k.sm(a + ox - .3, a + ox + .3), a + ox, ys(a + ox) + N.torch.stairY, zb);   // [torch] 석상 사이 벽 횃불 (풍경 계단은 벽이 무너진 창이라 뺌)
      if (!p.view) stairwell(p, k);   // [stairs] (예전 벽 옆 쇠 난간은 좁은 계단의 난간으로 — stairFlight)
    },
    // 신랑: 유리 댄스 플로어(바닥에서) + 미러볼(조명) + 매달린 우리 속 공연자 + 샹들리에 두 개
    nave(p, k) {
      const { a, b, len } = k;
      for (const cx of [a + 14.5, a + 18.7]) {   // [cathedral] 아케이드 아치 칸 가운데 (왼쪽 트인 칸은 장미창)
        const s = k.sm(cx - 1, cx + 1, -6.5), z = -6.6, y0 = 2.2, y1 = 3.9;
        for (let i = 0; i < 14; i++) { const t = i / 14 * Math.PI * 2, x = cx + Math.cos(t) * .62, zz = z + Math.sin(t) * .45; if (Math.sin(t) < -.3) continue; box(s, x - .03, y0, zz - .03, x + .03, y1, zz + .03, RGB(C.iron, 1.3)); }
        box(s, cx - .7, y0 - .12, z - .5, cx + .7, y0, z + .5, RGB(C.iron, 1.2)); box(s, cx - .7, y1, z - .5, cx + .7, y1 + .1, z + .5, RGB(C.iron, 1.2));
        for (let i = 0; i < 5; i++) box(s, cx - .1 + i * .05, y0 - .4 - i * .1, z - .05, cx + .1 - i * .05, y0 - .3 - i * .1, z + .05, RGB(C.iron));   // 아래 가시
        box(s, cx - .03, y1 + .1, z - .03, cx + .03, y1 + 3, z + .03, RGB(C.iron));
        out.performers.push({ x: cx, y: p.y + y0, z, kind: 'cage', ph: R() * 6 });
      }
      // [cathedral] 장미창 아래: 큰 쇠 촛대 둘 + 설교단 = 고고 단 (돌 잔 + 붉은 테 + 위에서 춤추는 공연자)
      { const rx = a + (CA.rooms.nave.rose?.[0] ?? 8.3);
        for (const sd of [-1, 1]) candelabra(k.sm(rx + sd * 1.9 - .3, rx + sd * 1.9 + .3, -6.2), k.gm(rx + sd * 1.9 - .3, rx + sd * 1.9 + .3, -6.2), rx + sd * 1.9, -6.2, 0, 1.9, 5);
        const PU = CA.pulpit, ux = a + PU.x, uz = PU.z, us = k.sm(ux - .7, ux + .7, uz), ug = k.gm(ux - .6, ux + .6, uz);
        box(us, ux - .18, 0, uz - .18, ux + .18, PU.h - .3, uz + .18, RGB(C.stoneHi, 1.1));                   // 기둥
        for (let t = 0; t < 3; t++) { const w = .2 + t * .14; box(us, ux - w, PU.h - .3 + t * .1, uz - w * .8, ux + w, PU.h - .2 + t * .1, uz + w * .8, RGB(C.stoneHi, 1.15)); }   // 까치발
        box(us, ux - .58, PU.h, uz - .48, ux + .58, PU.h + .62, uz + .48, RGB(C.stone, 1.3), RGB(C.stoneHi, 1.3));   // 잔
        for (let x = ux - .45; x < ux + .44; x += .3) for (let y = PU.h + .1; y < PU.h + .5; y += .05) { const h = lancet(.16, PU.h + .32, PU.h + .5, y); if (h > 0) frontQ(us, x + .15 - h, y, x + .15 + h, y + .05, uz + .485, RGB(C.mortar)); }
        box(ug, ux - .6, PU.h + .62, uz + .48, ux + .6, PU.h + .66, uz + .5, GL('red', .9));                 // 붉은 테
        for (let i = 0; i < 6; i++) box(us, ux - .45 + i * .18, PU.h - .62 - (i & 1) * .1, uz + .3, ux - .41 + i * .18, PU.h - .3, uz + .34, RGB(C.iron));   // 아래 사슬
        out.performers.push({ x: ux, y: p.y + PU.h + .62, z: uz, kind: 'pulpit', ph: hash3(Math.round(ux), 5, 3) * 6 });   // (R()을 쓰지 않음 — 뒤 방들의 무작위 배치가 예전과 같게)
        out.crowdHoles.push({ x0: ux - .8, x1: ux + .8, z0: uz - .8, z1: uz + .8 });
        RF(ux, p.y + PU.h + .66, uz, .6, GL('red'), .4); }
      chandelier(k.sm(a + len * .12 - 1, a + len * .12 + 1, -1), k.gm(a + len * .12 - 1, a + len * .12 + 1, -1), a + len * .12, 4.3, -1.8, .9);   // [cathedral] 장미창 앞을 비켜
      chandelier(k.sm(a + len * .7 - 1, a + len * .7 + 1, -1), k.gm(a + len * .7 - 1, a + len * .7 + 1, -1), a + len * .7, 4.3, -1.8, .9);
    },
    // 측면 예배당 긴 바: 카운터(앞면 고딕 패널·청록 밑빛), 의자, 뒤 술병 선반(빛나는 병), 해골 꼭지, 뿔 해골 간판, 펜던트 등
    bar(p, k) {
      const { a, b, zb, len } = k, x0 = a + 2, x1 = b - 2, cz0 = -6.7, cz1 = -5.55, ch = 1.1;
      const s = k.sm(x0, x1, cz1), g = k.gm(x0, x1, cz1);
      for (let x = x0; x < x1 - 1e-6; x += 1.2) {
        const xe = Math.min(x1, x + 1.2);
        box(s, x, 0, cz0, xe, ch, cz1, tone(C.wood, x, 1, 1, .2), RGB(C.marble, 1.6));
        for (let y = .25; y < .95; y += .05) { const h = lancet(.7, .65, .95, y); if (h > 0) { box(s, x + .6 - h - .05, y, cz1, x + .6 - h, y + .05, cz1 + .04, RGB(C.brass, .7)); box(s, x + .6 + h, y, cz1, x + .6 + h + .05, y + .05, cz1 + .04, RGB(C.brass, .7)); } }
        box(s, x + .55, .55, cz1, x + .65, .65, cz1 + .12, RGB(C.iron, 1.4));   // 쇠고리
      }
      box(s, x0 - .05, ch, cz1 - .05, x1 + .05, ch + .06, cz1 + .12, RGB(C.brass, .9));   // 놋쇠 테두리
      frontQ(g, x0, .1, x1, .17, cz1 + .14, GL('cyan', 1));                                // 밑빛 네온 (바닥에 청록 웅덩이 — 조명이 점광원으로 더함)
      for (let x = x0 + 1.5; x < x1; x += 3) RF(x, p.y + .14, cz1 + .14, 1.4, GL('cyan'), .7);   // [clublight] 네온 줄이 젖은 바닥에 비침
      for (let x = x0 + 1.2; x < x1; x += 4.8) RF(x, p.y + 2.1, zb + .3, 1.1, GL(['magenta', 'violet', 'cyan'][Math.round(x) % 3]), .35);
      for (let x = x0 + 1.5; x < x1; x += 4.2) RF(x, p.y + 2.95, -6.1, .25, GL('amber'), .6);
      for (let x = x0 + .8; x < x1; x += 2.1) { if (k.arc?.piers.some(px => Math.abs(px - x) < .85)) continue; const ss = k.sm(x - .3, x + .3, -5); box(ss, x - .05, 0, -5.05, x + .05, .7, -4.95, RGB(C.iron, 1.3)); box(ss, x - .28, .7, -5.28, x + .28, .82, -4.72, RGB(C.velvet, 1.1)); box(ss, x - .22, 0, -5.22, x + .22, .04, -4.78, RGB(C.iron)); }
      // 뒤 선반 (뒤 벽 앞): 아치 칸 + 빛나는 병
      const sz = zb + .05, bs = k.sm(x0, x1, sz), bg = k.gm(x0, x1, sz), bcol = ['magenta', 'violet', 'cyan', 'red', 'magenta', 'amber'];
      for (let x = x0; x < x1 - 1e-6; x += 2.4) {
        box(bs, x, 0, sz, x + .2, 3.4, sz + .5, tone(C.wood, x, 2, 1));
        for (const sy of [1.45, 2.05, 2.65]) {
          box(bs, x + .2, sy - .06, sz, x + 2.4, sy, sz + .45, RGB(C.wood, 1.1));
          for (let bx = x + .35; bx < x + 2.3; bx += .17 + hash3(Math.round(bx * 20), sy * 10, 1) * .08) {
            const hb = .2 + hash3(Math.round(bx * 30), sy * 10, 2) * .14, cn = bcol[Math.floor(hash3(Math.round(bx * 13), sy * 7, 3) * bcol.length)];
            box(bg, bx - .04, sy, sz + .2, bx + .04, sy + hb, sz + .3, GL(cn, .55 + hash3(Math.round(bx * 9), 4, 4) * .45));
            box(bs, bx - .015, sy + hb, sz + .23, bx + .015, sy + hb + .07, sz + .27, RGB(C.iron));
          }
        }
      }
      // 해골 꼭지 (카운터 위 가운데)
      // [cathedral] 고해실 바: 아치 칸마다 선반 위에 나무 고해실 지붕(박공 셋 + 뾰족탑 + 벨벳 커튼 끝)
      if (k.arc) for (const [l, r] of k.arc.bays) {
        const cx = (l + r) / 2, w = Math.min(1.9, (r - l) / 2 - .1), cs = k.sm(cx - w, cx + w, sz), wd = RGB(C.wood, 1.3);
        if (Math.abs(cx - (x0 + x1) / 2) < 2) continue;   // 가운데는 뿔 해골 간판
        box(cs, cx - w, 3.4, sz, cx + w, 3.56, sz + .7, wd, RGB(C.wood, 1.5));
        for (let g2 = -1; g2 <= 1; g2++) { const gx = cx + g2 * w * .66, gw = w * .3; for (let t = 0; t < 5; t++) { const hw2 = gw * (1 - t / 5); box(cs, gx - hw2, 3.56 + t * .1, sz + .55, gx + hw2, 3.66 + t * .1, sz + .66, wd); } box(cs, gx - .025, 4.06, sz + .58, gx + .025, 4.2, sz + .63, RGB(C.brass)); }
        for (const sd of [-1, 1]) { box(cs, cx + sd * w - .06, 2.9, sz + .45, cx + sd * w + .06, 4.25, sz + .62, wd); box(cs, cx + sd * w - .04, 4.25, sz + .5, cx + sd * w + .04, 4.4, sz + .58, RGB(C.brass)); box(cs, cx + sd * (w - .22), .1, sz + .5, cx + sd * (w - .06), 3.4, sz + .6, RGB(C.velvet, .95)); }
      }
      const tx = (x0 + x1) / 2;
      box(s, tx - 2.2, ch + .06, cz0 + .35, tx + 2.2, ch + .14, cz0 + .5, RGB(C.brass, .8));
      for (let i = 0; i < 5; i++) { const sx = tx - 1.6 + i * .8; box(s, sx - .1, ch + .14, cz0 + .3, sx + .1, ch + .35, cz0 + .52, RGB(C.skull)); box(s, sx - .02, ch + .02, cz0 + .52, sx + .02, ch + .14, cz0 + .56, RGB(C.brass, 1.2)); box(g, sx - .07, ch + .25, cz0 + .52, sx - .02, ch + .29, cz0 + .525, GL('red', 1)); box(g, sx + .02, ch + .25, cz0 + .52, sx + .07, ch + .29, cz0 + .525, GL('red', 1)); }
      // 뿔 해골 간판 (선반 위 벽)
      const hy = 3.5, hs = k.sm(tx - 1.5, tx + 1.5, sz), hz = sz + .1;
      for (let y = 0; y < 1.1; y += .12) { const w = y < .35 ? .3 : y < .8 ? .45 : .38; box(hs, tx - w, hy + y, hz, tx + w, hy + y + .12, hz + .2, RGB(C.skull, .85)); }
      box(k.gm(tx, tx, hz), tx - .3, hy + .55, hz + .2, tx - .1, hy + .7, hz + .21, GL('red', 1.2)); box(k.gm(tx, tx, hz), tx + .1, hy + .55, hz + .2, tx + .3, hy + .7, hz + .21, GL('red', 1.2));
      for (const sd of [-1, 1]) for (let i = 0; i < 8; i++) { const u = i / 8; box(hs, tx + sd * (.45 + u * .8) - .08, hy + .9 + Math.sin(u * 2.4) * .55, hz, tx + sd * (.45 + u * .8) + .08, hy + 1.05 + Math.sin(u * 2.4) * .55, hz + .18, RGB(C.bone, 1 - u * .3)); }
      // 펜던트 등 (카운터 위)
      for (let x = x0 + 1.5; x < x1; x += 4.2) { const ps = k.sm(x - .4, x + .4, -6); box(ps, x - .02, 3.1, -6.15, x + .02, 5.5, -6.1, RGB(C.iron)); box(ps, x - .32, 2.95, -6.45, x + .32, 3.12, -5.8, RGB(C.iron, 1.2)); box(k.gm(x - .3, x + .3, -6), x - .26, 2.93, -6.4, x + .26, 2.95, -5.85, GL('amber', 1.1)); out.fixtures.push({ kind: 'lamp', room: p.room, part: p, x, y: p.y + 2.6, z: -5.6, col: 'amber' }); }
    },
    // 중앙 통로 런웨이: 무대는 바닥에서 / 양옆 낮은 바닥에 군중, 붉은 벨벳 부스, 끝 제단 문의 붉은 네온 기둥
    runway(p, k) {
      const { a, b, zb, len } = k;
      k.crowd(a + 1, b - 1, zb + 1.2, -5.25, p.def.crowd, 0);
      // [cathedral] 런웨이 양옆 = 신자석: 짙은 나무 긴 의자(z 방향으로 길게, 통로를 향해 줄지어) + 붉은 벨벳 방석 + 끝판 꽃장식(뾰족 머리) — 관객은 의자 사이에 섬
      { const PW = CA.pews; for (let x = a + PW.x0; x < b - 2; x += PW.gap) {
        if (k.arc?.piers.some(px => Math.abs(px - x) < .9)) continue;
        const z0 = PW.z[0], z1 = PW.z[1], s = k.sm(x - .3, x + .3, z1), wd = tone(C.wood, x, 1, 2, .2);
        box(s, x - .22, .4, z0, x + .22, .48, z1, wd, RGB(C.velvet, 1.15));                                   // 앉는 판 (벨벳 방석)
        box(s, x + .16, 0, z0 + .1, x + .22, .4, z1 - .1, RGB(C.wood, .8));                                   // 앞 막음판
        box(s, x - .27, .48, z0, x - .19, 1.0, z1, wd, RGB(C.wood, 1.3));                                     // 등받이
        box(s, x - .2, .5, z0 + .05, x - .17, .9, z1 - .05, RGB(C.velvet, .9));                               // 등받이 벨벳
        for (const ez of [z0 - .06, z1]) {                                                                     // 끝판 + 뾰족 꽃장식
          box(s, x - .3, 0, ez, x + .26, .95, ez + .06, RGB(C.wood, 1.15));
          box(s, x - .12, .95, ez, x + .08, 1.12, ez + .06, RGB(C.wood, 1.3)); box(s, x - .07, 1.12, ez, x + .03, 1.22, ez + .06, RGB(C.brass, .9));
          for (let y = .25; y < .8; y += .1) { const h = lancet(.3, .6, .8, y); if (h > 0) frontQ(s, x - .02 - h, y, x - .02 + h, y + .1, ez + .065, RGB(0x140c0a)); }
        }
        out.crowdHoles.push({ x0: x - .32, x1: x + .3, z0: z0 - .1, z1: z1 + .1 });
      } }
      const gx = b - 6, s = k.sm(gx - 2, gx + 2), g = k.gm(gx - 2, gx + 2);
      for (let y = 0; y < 4.6; y += .2) { const h = lancet(2.4, 3.3, 4.6, y + .1); if (h <= 0) continue; box(s, gx - h - .35, y, zb, gx - h, y + .2, zb + .4, RGB(C.stoneHi)); box(s, gx + h, y, zb, gx + h + .35, y + .2, zb + .4, RGB(C.stoneHi)); }
      for (let x = gx - 1.0; x <= gx + 1.01; x += .33) box(g, x - .04, .2, zb + .05, x + .04, 3.4, zb + .1, GL('red', .95));
      RF(gx, p.y + 1.8, zb + .1, 1.0, GL('red'), .7);   // [clublight]
      for (const lx of [a + 3.3, b - 3.6]) for (const lz of [-4.4, 4.9]) { const ls = k.sm(lx - .3, lx + .3, lz); box(ls, lx - .15, N.runH, lz - .15, lx + .15, N.runH + .55, lz + .15, RGB(C.iron, 1.3)); box(k.gm(lx, lx, lz), lx - .1, N.runH + .2, lz + .151, lx + .1, N.runH + .45, lz + .16, GL('red', 1)); }
    },
    // 애완 예배당: 뒤에 쇠창살 우리 줄 (안에 애완 인간돼지), 여물통, 벽 사슬, 붉은 등
    kennel(p, k) {
      const { a, b, zb } = k, cz0 = -7.8, cz1 = -5.6, h = 1.6;
      for (let x = a + 1.5; x < b - 2.5; x += 3.0) {
        const s = k.sm(x, x + 2.8, cz1);
        box(s, x, 0, cz0, x + 2.7, .12, cz1, RGB(C.iron, 1.1));
        box(s, x, h, cz0, x + 2.7, h + .1, cz1, RGB(C.iron, 1.2));
        for (let bx = x; bx <= x + 2.71; bx += .18) box(s, bx - .025, .12, cz1 - .05, bx + .025, h, cz1, RGB(C.iron, 1.35));
        for (const ex of [x, x + 2.7]) for (let bz = cz0; bz < cz1; bz += .3) box(s, ex - .025, .12, bz, ex + .025, h, bz + .05, RGB(C.iron, 1.2));
        box(s, x + .2, 0, cz1 - .7, x + .9, .25, cz1 - .4, RGB(C.rust, .9));   // 여물통
        box(k.gm(x + 1.35, x + 1.35, cz0), x + 1.25, h + .2, cz0 + .1, x + 1.45, h + .4, cz0 + .25, GL('red', 1));
        out.pets.push({ x: x + 1.35 + (R() - .5) * .6, z: (cz0 + cz1) / 2, y: p.y, f: R() < .5 ? 1 : -1, ph: R() * 6 });
      }
      for (let x = a + 2; x < b - 1; x += 3.4) { const s = k.sm(x, x + .2, zb); for (let i = 0; i < 14; i++) box(s, x - .05, 2.2 + i * .12, zb + .02, x + .05, 2.3 + i * .12, zb + .1, RGB(C.iron, 1.2)); }
      if (k.arc) for (const [l, r, sp0, ap0] of k.arc.bays) { const cx = (l + r) / 2, s = k.sm(cx - .1, cx + .1, -5.1); for (let i = 0; i < 6; i++) box(s, cx - .04 + (i & 1) * .02, ap0 - .25 - i * .13, -5.18, cx + .04 - (i & 1) * .02, ap0 - .13 - i * .13, -5.1, RGB(C.iron, 1.3)); box(s, cx - .06, ap0 - 1.1, -5.17, cx + .06, ap0 - .93, -5.11, RGB(C.chrome, .8)); }   // [cathedral] 아치 꼭대기에서 늘어진 사슬 + 갈고리
      k.crowd(a + 1, b - 1, zb + .6, cz0 - .1, .5);
    },
    // 납골당 라운지 (낮은 바닥): 벽 감실에 쌓인 해골, 석관 소파, 촛불 무더기, 벽 밑 붉은 빛
    crypt(p, k) {
      const { a, b, zb, yb } = k, s0 = k.sm(a, b, zb);
      for (let x = a + 1; x < b - 1; x += 2.2) for (const ny of [yb + .5, yb + 1.5]) {
        const s = k.sm(x, x + 2, zb);
        box(s, x, ny - .1, zb + .02, x + 1.8, ny, zb + .4, RGB(C.stoneHi));
        for (let i = 0; i < 6; i++) { const sx = x + .2 + i * .27, sy = ny + (i & 1) * .02; box(s, sx - .1, sy, zb + .1, sx + .1, sy + .22, zb + .32, RGB(C.skull, .7 + hash3(i, Math.round(x), 2) * .3)); box(s, sx - .06, sy + .08, zb + .32, sx - .02, sy + .13, zb + .33, RGB(C.mortar)); box(s, sx + .02, sy + .08, zb + .32, sx + .06, sy + .13, zb + .33, RGB(C.mortar)); }
      }
      frontQ(k.gm(a, b, zb), a + 2.5, yb + .02, b - 2.5, yb + .08, zb + .45, GL('red', .9));
      for (let x = a + 6; x < b - 6; x += 6.5) {
        const s = k.sm(x - 1.3, x + 1.3, -6), z0 = -7.2, z1 = -6.1;
        box(s, x - 1.2, yb, z0, x + 1.2, yb + .55, z1, RGB(C.stone, 1.1), RGB(C.stoneHi));
        box(s, x - 1.1, yb + .55, z0 + .1, x + 1.1, yb + .75, z1 - .1, RGB(C.velvet), RGB(C.velvet, 1.15));
        box(s, x - 1.2, yb + .55, z0 - .1, x + 1.2, yb + 1.1, z0 + .15, RGB(C.stone, 1.05));
        candles(s, k.gm(x, x, -6), x + 1.5, -5.7, yb, 5);
      }
      chandelier(k.sm(a + 14, a + 16, -1.5), k.gm(a + 14, a + 16, -1.5), (a + b) / 2, yb + 4.1, -2.2, .7);
      k.crowd(a + 4, b - 4, zb + .7, -7.5, .8);
      k.crowd(a + 4, b - 4, -5.9, -5.2, .5);
    },
    // 거울 회랑: 기둥 줄(아케이드) + 뒤 벽 거울 판 (보라·청록 네온 테두리)
    cloister(p, k) {
      const { a, b, zb } = k;
      for (let x = a + 1.3; x < b - .5; x += 2.6) {   // [cathedral] 기둥·아치는 아케이드(쌍기둥 회랑)가 그림 — 여기선 뒤 벽 거울만
        // 거울 (어두운 광택 + 위로 갈수록 보라빛) + 네온 테두리
        const mx = x + 1.3, g = k.gm(mx - 1, mx + 1, zb);
        if (mx < b - 1 && !k.wins.some(w => Math.abs(w - mx) < .4)) {   // [cathedral] 달빛 창 자리엔 거울 없음 (거울·달빛 창 번갈아)
          for (let y = .4; y < 3.6; y += .2) { const h = lancet(1.6, 2.6, 3.6, y + .1); if (h <= 0) continue; frontQ(g, mx - h, y, mx + h, y + .2, zb + .08, [.05 + y * .02, .04, .09 + y * .03]); box(g, mx - h - .06, y, zb + .05, mx - h, y + .2, zb + .12, GL('violet', .9)); box(g, mx + h, y, zb + .05, mx + h + .06, y + .2, zb + .12, GL('cyan', .8)); }
          box(g, mx - .8, .34, zb + .05, mx + .8, .4, zb + .12, GL('violet', .9));
        }
      }
      k.crowd(a + 1, b - 1, -6.4, -5.8, .35);
    },
    // VIP 회랑: 낮은 단(벨벳 깔개) + 벨벳 부스·탁자·촛불 + 벨벳 끈 칸막이 + 샹들리에
    vip(p, k) {
      const { a, b, zb } = k, dz0 = zb + .2, dz1 = -5.7, dh = .32;
      const s = k.sm(a, b, dz1);
      box(s, a + .8, 0, dz0, b - .8, dh, dz1, RGB(C.stoneDark, 1.2), RGB(C.velvetDark, 1.1));
      for (let x = a + 3; x < b - 2.5; x += 5) {
        const bs = k.sm(x - 1.3, x + 1.3, -7.5);
        box(bs, x - 1.3, dh, -8.6, x + 1.3, dh + 1.1, -8.1, RGB(C.velvet), RGB(C.velvet, 1.2));
        box(bs, x - 1.3, dh, -8.1, x - .95, dh + .55, -6.6, RGB(C.velvet)); box(bs, x + .95, dh, -8.1, x + 1.3, dh + .55, -6.6, RGB(C.velvet));
        box(bs, x - .45, dh, -7.6, x + .45, dh + .6, -6.9, RGB(C.stoneDark), RGB(C.marble, 1.8));
        candles(bs, k.gm(x, x, -7), x, -7.25, dh + .6, 3);
        // [cathedral] 성가대석: 부스 뒤로 높이 솟은 나무 등판(막힌 뾰족 아치 칸) + 앞으로 내민 지붕 + 박공·뾰족탑 줄
        const wd = RGB(C.wood, 1.25), z0 = -8.85, sTop = dh + 2.5;
        box(bs, x - 1.35, dh + 1.1, z0, x + 1.35, sTop, z0 + .22, RGB(C.wood, 1.05));
        for (let i = 0; i < 4; i++) { const ax = x - 1.0 + i * .67; { frontQ(bs, ax - .21, dh + 1.25, ax - .16, dh + 1.9, z0 + .25, RGB(C.brass, .7)); frontQ(bs, ax + .16, dh + 1.25, ax + .21, dh + 1.9, z0 + .25, RGB(C.brass, .7)); for (let y = dh + 1.9; y < sTop - .15; y += .12) { const h = lancet(.42, dh + 1.9, sTop - .2, y); if (h > 0) { frontQ(bs, ax - h, y, ax - h + .05, y + .12, z0 + .25, RGB(C.brass, .7)); frontQ(bs, ax + h - .05, y, ax + h, y + .12, z0 + .25, RGB(C.brass, .7)); } } } }
        box(bs, x - 1.45, sTop, z0, x + 1.45, sTop + .14, z0 + .75, wd, RGB(C.wood, 1.5));
        for (let i = 0; i < 4; i++) { const gx = x - 1.05 + i * .7; for (let t = 0; t < 4; t++) { const w = .28 * (1 - t / 4); box(bs, gx - w, sTop + .14 + t * .1, z0 + .6, gx + w, sTop + .24 + t * .1, z0 + .72, wd); } }
        for (let i = 0; i < 5; i++) { const px = x - 1.4 + i * .7; box(bs, px - .05, sTop - .1, z0 + .62, px + .05, sTop + .6, z0 + .72, wd); box(bs, px - .025, sTop + .6, z0 + .64, px + .025, sTop + .75, z0 + .7, RGB(C.brass)); }
      }
      ropeLine(k.sm(a + 1, b - 1, -4.72), a + 1.5, b - 1.5, -4.72, 0);   // [cathedral] 아케이드(z -5.3) 앞으로
      chandelier(k.sm(a + 7, a + 9, -1.5), k.gm(a + 7, a + 9, -1.5), (a + b) / 2, 4.2, -2.4, .8);
      k.crowd(a + 1.5, b - 1.5, -8.0, -7.0, .45, dh);
    },
    // [organ] 앱스 — 2026-12-02 다시 만듦 (사용자 '보스방 오르간 디자인이 원화와 많이 다르다'): 원화 v4_bg_organ·v5_organ_moods·boss_room_pick의 실루엣을
    //  고정 카메라가 보는 뒤 벽 아래 약 4.5 m에 눌러 담음 (수치 N.organ)
    //  오르간: 돌·검은 쇠 고딕 틀 + 첨탑 기둥 + 가운데 뾰족 아치(네잎 장식·십자 꼭지) + 옆 탑 위 작은 뾰족 틀 + 계단식 은빛 파이프 탑 두 줄(입·뾰족한 발)
    //   뒤 역광 빛살 organGlow(더하기 — 보스 = 흰 빛살이 파이프 뒤에서 부채꼴로 퍼지고 파이프는 실루엣 + 흰 심) · 파이프 밑빛 organUp(더하기 — 파티 = 붉은·보라 빛이 아래에서)
    //  DJ 제단: 돌 단 + 고딕 난간 + 가운데 아치 문 + 붉은 창살 + 데크(청록 턴테이블 둘·믹서·자홍 네온) + 양옆 계단(붉은 턱·난간) + 레이저 발사기 둘
    //  날개 가고일(제단 뒤 모서리 받침 위, 붉은 눈·벌린 입) · 관 스피커(육각 관 + 둥근 우퍼 + 징 + 붉은 옆 줄) 큰 것·작은 것. 모두 걷는 길 뒤(z < -6.8) 장식
    apse(p, k) {
      const { a, b, zb } = k, O = N.organ, cx = a + PARTS.apse.zone.cx, oz = O.z, Y = p.y, base = O.base, RY = O.ray;
      out.organ = { x: cx, z: oz, y: Y, w: O.w * 2, ry: RY.y };
      const s = k.sm(cx - O.w, cx + O.w, oz), g = k.gm(cx - O.w, cx + O.w, oz);
      const BK = new MeshBuilder(), UP = new MeshBuilder(), bk = off(BK, Y), up = off(UP, Y);
      const WH = [1, .97, .92];
      const ring = (m, x, y, z, R, t, col, n) => { for (let i = 0; i < n; i++) { const q = i / n * Math.PI * 2, rx = x + Math.cos(q) * R, ry = y + Math.sin(q) * R; box(m, rx - t, ry - t, z, rx + t, ry + t, z + .03, col); } };
      // ---- 오르간 몸: 뒤 판(어두운 쇠 — 창을 가림) · 아래 틀(붉은 틈) · 돌림띠 ----
      frontQ(s, cx - O.w, 0, cx + O.w, O.arch[1], oz - .6, RGB(0x121015));
      for (let y = O.arch[1]; y < O.arch[2]; y += .25) { const h = lancet(O.arch[0] * 2, O.arch[1], O.arch[2], y + .125); if (h > 0) frontQ(s, cx - h, y, cx + h, y + .25, oz - .6, RGB(0x121015)); }
      box(s, cx - O.w, 0, oz - .55, cx + O.w, base - .15, oz + .45, RGB(C.stoneDark, 1.2), RGB(C.stone));
      for (let x = -O.w + .35; x < O.w - .3; x += .7) {   // 아래 틀 앞면: 뾰족 벽감 + 붉은 틈
        for (let y = .25; y < base - .35; y += .1) { const h = lancet(.36, base - .65, base - .35, y + .05); if (h > 0) frontQ(s, cx + x - h, y, cx + x + h, y + .1, oz + .455, RGB(C.mortar)); }
        box(g, cx + x - .03, .35, oz + .456, cx + x + .03, base - .55, oz + .46, GL('red', .55));
      }
      box(s, cx - O.w - .1, base - .15, oz - .55, cx + O.w + .1, base, oz + .55, RGB(C.stone, 1.15), RGB(C.stoneHi, 1.1));
      box(g, cx - O.w, base - .12, oz + .55, cx + O.w, base - .07, oz + .565, GL('red', .7));   // 파이프 발 아래 붉은 줄
      // ---- 파이프 탑: 뒤 줄(가늘고 높음, 어두움) + 앞 줄(입·뾰족한 발). 가운데가 높고 옆 탑으로 갈수록 계단식으로 낮아짐 ----
      O.towers.forEach(([tx, hw, n, top, drop, pw, zp, sym], ti) => {
        for (const sd of sym ? [-1, 1] : [1]) {
          const sp = hw * 2 / n, tc = cx + sd * tx;
          for (let i = 0; i <= n; i++) {   // 뒤 줄: 앞 파이프 사이 자리
            const u = Math.abs(i - n / 2) / (n / 2), px = tc + (i - n / 2) * sp, t = top + .28 - drop * Math.pow(u, 1.3), q = pw * .34, z0 = oz - .36 + zp;
            box(s, px - q, base, z0, px + q, t, z0 + .18, RGB(C.pipe, .5 + (i & 1) * .06), RGB(C.pipeDark, .5));
            frontQ(bk, px - q * .5, base + .5, px - q * .1, t - .1, z0 + .186, [.35, .34, .32]);   // 흰 심 (보스)
            for (let j = 0; j < 4; j++) frontQ(up, px - q, base + j * .22, px + q, base + (j + 1) * .22, z0 + .186, GL((ti + i) % 3 === 1 ? 'violet' : 'red', .5 * Math.pow(1 - j / 4, 1.6)));
          }
          for (let i = 0; i < n; i++) {    // 앞 줄
            const u = n > 1 ? Math.abs(i - (n - 1) / 2) / ((n - 1) / 2) : 0, px = tc + (i - (n - 1) / 2) * sp, t = top - drop * Math.pow(u, 1.3), z0 = oz - .13 + zp + (i & 1) * .05, h2 = pw / 2;
            const kk = .82 + hash3(i, ti, sd + 3) * .16, zf = z0 + .26;
            box(s, px - .05, base, z0 + .08, px + .05, base + .1, z0 + .18, RGB(C.pipeDark));                       // 뾰족한 발 끝
            box(s, px - h2 * .55, base + .1, z0 + .04, px + h2 * .55, base + .2, z0 + .22, RGB(C.pipe, .7));        // 발
            box(s, px - h2, base + .2, z0, px + h2, t - .06, zf, RGB(C.pipe, kk), RGB(C.pipeDark, .55));             // 몸
            box(s, px - h2 - .025, t - .06, z0 - .02, px + h2 + .025, t, zf + .02, RGB(C.pipe, kk * 1.12), RGB(0x16151a));   // 위 테 (속이 빈 입구)
            frontQ(s, px - h2 * .62, base + .3, px + h2 * .62, base + .46, zf + .004, RGB(C.mortar));               // 입 (어두운 틈)
            frontQ(s, px - h2 * .32, base + .46, px + h2 * .32, base + .54, zf + .004, RGB(C.mortar));              // 입 위 뾰족 입술
            frontQ(s, px - h2 * .62, base + .27, px + h2 * .62, base + .3, zf + .004, RGB(C.pipe, 1.3));             // 아랫입술
            frontQ(bk, px - h2 * .6, base + .6, px - h2 * .25, t - .12, zf + .006, [.6, .59, .57]);                // 흰 심 (보스)
            frontQ(bk, px + h2 * .55, base + .6, px + h2 * .75, t - .12, zf + .006, [.18, .18, .17]);
            const hue = (ti + i) % 3 === 1 ? 'violet' : 'red';
            for (let j = 0; j < 6; j++) frontQ(up, px - h2 + .02, base + .2 + j * .24, px + h2 - .02, base + .2 + (j + 1) * .24, zf + .006, GL(hue, .95 * Math.pow(1 - j / 6, 1.5)));   // 밑빛 (파티)
          }
        }
      });
      // ---- 첨탑 기둥 (양옆 대칭): 기둥 + 홈 + 머리띠 + 계단식으로 가늘어지는 첨탑 + 가시 장식 + 꼭지 ----
      for (const sd of [-1, 1]) for (const [sx, hw, h, tip] of O.spires) {
        const x = cx + sd * sx, z0 = oz - .5, z1 = oz + .42;
        box(s, x - hw, base, z0, x + hw, h, z1, tone(C.stone, x, h, 1, .12), RGB(C.stoneHi));
        frontQ(s, x - hw * .3, base + .2, x + hw * .3, h - .25, z1 + .004, RGB(C.stoneDark, .9));                   // 세로 홈
        box(s, x - hw - .05, h - .14, z0 - .03, x + hw + .05, h, z1 + .05, RGB(C.stoneHi, 1.1));                     // 머리띠
        const nL = Math.max(3, Math.round((tip - h) / .12));
        for (let j = 0; j < nL; j++) {
          const u = j / nL, w = Math.max(.03, hw * (1 - u) * .9), y = h + j * (tip - h) / nL, d = (z1 - z0) * .5 * (1 - u * .7), zm = (z0 + z1) / 2;
          box(s, x - w, y, zm - d, x + w, y + (tip - h) / nL, zm + d, tone(C.stone, x, y, 2, .14), RGB(C.stoneHi, 1.05));
          if (j % 2 === 1 && u < .8) for (const e of [-1, 1]) box(s, x + e * (w + .02) - .03, y, zm - .03, x + e * (w + .02) + .03, y + .07, zm + .05, RGB(C.stoneHi, 1.1));   // 가시 장식
        }
        box(s, x - .045, tip, oz - .1, x + .045, tip + .1, oz, RGB(C.iron, 1.4));
      }
      // 파티 분위기에 틀 윤곽이 보이게: 기둥 앞면 아래쪽 붉은 밑빛 (organUp)
      for (const sd of [-1, 1]) for (const [sx, hw, h] of O.spires) for (let j = 0; j < 4; j++) frontQ(up, cx + sd * sx - hw, base + j * .25, cx + sd * sx + hw, base + (j + 1) * .25, oz + .426, GL('red', .4 * Math.pow(1 - j / 4, 1.5)));
      // ---- 가운데 뾰족 아치 (굵은 돌 갈비 + 바깥 가시 장식 + 안쪽 가는 테 + 네잎 장식 + 십자 꼭지) ----
      const [aw, ash, aT] = O.arch;
      for (let y = ash, j = 0; y < aT; y += .1, j++) {
        const h = lancet(aw * 2, ash, aT, y + .05); if (h < 0) continue;
        for (const e of [-1, 1]) {
          box(s, cx + e * h - .1, y, oz - .45, cx + e * h + .1, y + .1, oz + .38, tone(C.stone, e, y, 3, .1), RGB(C.stoneHi));
          frontQ(up, cx + e * h - .1, y, cx + e * h + .1, y + .1, oz + .385, GL('violet', .22));   // 아치 윤곽 보랏빛 (파티)
          if (j % 3 === 1) box(s, cx + e * (h + .1), y, oz - .1, cx + e * (h + .18), y + .07, oz + .3, RGB(C.stoneHi, 1.1));
          const hi = lancet(aw * 2 - .5, ash + .15, aT - .28, y + .05); if (hi > .05 && y > ash + .15) box(s, cx + e * hi - .03, y, oz - .3, cx + e * hi + .03, y + .1, oz + .1, RGB(C.iron, 1.3));
        }
      }
      box(s, cx - .05, aT - .05, oz - .2, cx + .05, aT + .3, oz + .2, RGB(C.iron, 1.4)); box(s, cx - .14, aT + .14, oz - .1, cx + .14, aT + .21, oz + .15, RGB(C.iron, 1.4));   // 십자 꼭지
      { const [ry, rr] = O.rose;
        for (let y = ry - rr; y < ry + rr; y += .06) for (let x = cx - rr; x < cx + rr; x += .06) { const d = Math.hypot(x + .03 - cx, y + .03 - ry) / rr; if (d > 1) continue; const q = (Math.atan2(y + .03 - ry, x + .03 - cx) / Math.PI * 4 + 8) % 2; frontQ(g, x, y, x + .06, y + .06, oz - .13, GL(d < .3 ? 'red' : q < 1 ? 'magenta' : 'violet', CA.roseK * (d < .3 ? 1.1 : .8))); }   // [cathedral] 장미창 유리 (빛남)
        ring(s, cx, ry, oz - .1, rr, .045, RGB(C.iron, 1.35), 14);
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) ring(s, cx + dx * rr * .45, ry + dy * rr * .45, oz - .08, rr * .38, .03, RGB(C.iron, 1.25), 8);   // 네잎
        box(s, cx - .025, ry - rr, oz - .1, cx + .025, ry + rr, oz - .05, RGB(C.iron, 1.2)); box(s, cx - rr, ry - .025, oz - .1, cx + rr, ry + .025, oz - .05, RGB(C.iron, 1.2)); }
      // 옆 탑 위 작은 뾰족 틀
      for (const sd of [-1, 1]) for (const [gx, gw, gs, gt] of O.gables) for (let y = gs; y < gt; y += .08) {
        const h = lancet(gw * 2, gs, gt, y + .04); if (h < 0) continue;
        for (const e of [-1, 1]) { box(s, cx + sd * gx + e * h - .06, y, oz - .2, cx + sd * gx + e * h + .06, y + .08, oz + .3, RGB(C.stone, 1.12), RGB(C.stoneHi)); frontQ(up, cx + sd * gx + e * h - .06, y, cx + sd * gx + e * h + .06, y + .08, oz + .305, GL('violet', .16)); }
      }
      // ---- 뒤 역광 빛살 (organGlow, 더하기): 가운데 탑 뒤 한 점에서 부채꼴로 퍼지는 계단식 빛줄기 + 겹친 둥근 빛 ----
      const rz = oz - .52;
      for (let i = 0; i < RY.n; i++) {
        const ang = Math.PI * (.05 + .9 * (i + .5) / RY.n), c = Math.cos(ang), sn = Math.sin(ang), kr = (i % 2 ? .6 : 1) * (.8 + hash3(i, 3, 9) * .4), d0 = 1.1;
        const f = d => Math.min(1, (d - d0) / 1.2) * Math.pow(Math.max(0, 1 - d / RY.len), 1.2) * kr;
        if (sn > .6) for (let y = RY.y + d0 * sn; y < Math.min(6.6, RY.y + RY.len * sn); y += .2) { const d = (y - RY.y) / sn, xc = c * d, w = (RY.w0 + d * RY.dw) / sn; frontQ(bk, cx + xc - w, y, cx + xc + w, y + .2, rz, WH.map(v => v * f(d))); }
        else { const ac = Math.abs(c), sg = Math.sign(c); for (let xx = d0 * ac; xx < RY.len * ac; xx += .2) { const d = xx / ac, yc = RY.y + sn * d, w = (RY.w0 + d * RY.dw) / ac; if (yc > 6.6) break; const xa = cx + sg * xx, xb = cx + sg * (xx + .2); frontQ(bk, Math.min(xa, xb), yc - w, Math.max(xa, xb), yc + w, rz, WH.map(v => v * f(d))); } }
      }
      for (const [hx, hy] of [[1.1, .9], [1.8, 1.4], [2.6, 1.9], [3.5, 2.3]]) frontQ(bk, cx - hx, RY.y + .5 - hy, cx + hx, RY.y + .5 + hy, rz - .01, WH.map(v => v * .1));
      out.organGlow = BK.build(r); out.organUp = UP.build(r);
      // ---- DJ 제단: 돌 단 + 돌림띠·굽 + 기둥 + 가운데 아치 문 + 붉은 창살 넷 + 양옆 고딕 난간 ----
      const [ahw, ah, az0, az1] = O.altar, as = k.sm(cx - ahw, cx + ahw, az1), ag = k.gm(cx - ahw, cx + ahw, az1);
      box(as, cx - ahw, 0, az0, cx + ahw, ah - .12, az1, RGB(C.stoneDark, 1.3), RGB(C.marble, 1.5));
      box(as, cx - ahw - .08, ah - .12, az0, cx + ahw + .08, ah, az1 + .1, RGB(C.stone, 1.2), RGB(C.marble, 1.7));
      box(as, cx - ahw - .05, 0, az1, cx + ahw + .05, .14, az1 + .08, RGB(C.stone, 1.1), RGB(C.stoneHi));
      for (const px of [-2.6, -1.55, -.6, .6, 1.55, 2.6]) box(as, cx + px - .08, .14, az1, cx + px + .08, ah - .12, az1 + .07, RGB(C.stone, 1.15), RGB(C.stoneHi));
      for (let y = .14; y < .86; y += .06) {   // 가운데 아치 문 (어두운 안 + 돌 테 + 십자)
        const h = lancet(.84, .58, .86, y + .03); if (h < 0) continue;
        frontQ(as, cx - h, y, cx + h, y + .06, az1 + .004, RGB(0x0b0a0d));
        for (const e of [-1, 1]) box(as, cx + e * h - .045, y, az1, cx + e * h + .045, y + .06, az1 + .06, RGB(C.stoneHi, 1.05));
      }
      box(as, cx - .025, .42, az1, cx + .025, .74, az1 + .03, RGB(C.stone, 1.2)); box(as, cx - .12, .6, az1, cx + .12, .65, az1 + .03, RGB(C.stone, 1.2));
      for (const sd of [-1, 1]) for (const [g0, g1] of [[.72, 1.43], [1.67, 2.48]]) {   // 붉은 창살 (뾰족 위)
        const x0 = cx + sd * g0, x1 = cx + sd * g1, xa = Math.min(x0, x1), xb = Math.max(x0, x1), xm = (xa + xb) / 2, gw = xb - xa, y0 = .24, y1 = ah - .22;
        for (let y = y0; y < y1; y += .06) { const h = lancet(gw, y1 - .2, y1, y + .03); if (h > 0) frontQ(ag, xm - h, y, xm + h, y + .06, az1 + .003, GL('red', .45 + .35 * (1 - (y - y0) / (y1 - y0)))); }
        for (let x = xa + .1; x < xb - .05; x += .14) box(as, x - .022, y0, az1, x + .022, y1 - .12, az1 + .045, RGB(C.iron, 1.3));
        box(as, xa, y0 - .03, az1, xb, y0, az1 + .05, RGB(C.iron, 1.2));
      }
      RF(cx - 1.6, Y + .5, az1, 1, GL('red'), .35); RF(cx + 1.6, Y + .5, az1, 1, GL('red'), .35);
      const [dhw, dh, dz0, dz1] = O.deck;
      for (const sd of [-1, 1]) {   // 난간 (데크 양옆, 제단 앞 끝)
        const xa = sd < 0 ? cx - ahw : cx + dhw + .12, xb = sd < 0 ? cx - dhw - .12 : cx + ahw;
        box(as, xa, ah + .3, az1 - .04, xb, ah + .37, az1 + .1, RGB(C.stoneHi, 1.05));
        for (let x = xa + .08; x < xb - .04; x += .2) box(as, x - .035, ah, az1 - .02, x + .035, ah + .3, az1 + .07, RGB(C.stone, 1.1));
        for (const x of [xa, xb]) box(as, x - .07, ah, az1 - .07, x + .07, ah + .46, az1 + .12, RGB(C.stone, 1.2), RGB(C.stoneHi));
      }
      // 데크: 검은 상자 + 앞 자홍 네온 세 칸 + 청록 턴테이블 둘 + 믹서
      box(as, cx - dhw, ah, dz0, cx + dhw, ah + dh, dz1, RGB(0x141317), RGB(C.steel, 1.4));
      box(as, cx - dhw - .04, ah + dh - .05, dz0 - .04, cx + dhw + .04, ah + dh, dz1 + .04, RGB(C.chrome, .55), RGB(0x1c1b20));
      for (const [x0, x1] of [[-1.3, -.5], [-.38, .38], [.5, 1.3]]) box(ag, cx + x0, ah + .17, dz1, cx + x1, ah + .24, dz1 + .02, GL('magenta', 1));
      RF(cx, Y + ah + .2, dz1, 1.3, GL('magenta'), .55);
      const tz = (dz0 + dz1) / 2;
      for (const sd of [-1, 1]) {
        const tx = cx + sd * .82;
        box(as, tx - .3, ah + dh, tz - .3, tx + .3, ah + dh + .04, tz + .3, RGB(0x0d0c0f), RGB(0x1a191d));
        for (let i = 0; i < 14; i++) { const q = i / 14 * Math.PI * 2, rx = tx + Math.cos(q) * .25, rz2 = tz + Math.sin(q) * .25; box(ag, rx - .04, ah + dh + .04, rz2 - .04, rx + .04, ah + dh + .06, rz2 + .04, GL('cyan', 1)); }
        box(as, tx - .03, ah + dh + .04, tz - .03, tx + .03, ah + dh + .09, tz + .03, RGB(C.chrome, 1.3));
        box(as, tx + sd * .2 - .02, ah + dh + .04, tz - .28, tx + sd * .2 + .02, ah + dh + .08, tz + .05, RGB(C.chrome));   // 바늘 팔
        RF(tx, Y + ah + dh + .05, tz, .3, GL('cyan'), .3);
      }
      box(as, cx - .32, ah + dh, tz - .28, cx + .32, ah + dh + .07, tz + .28, RGB(0x1a191e), RGB(0x222127));
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) box(as, cx - .22 + i * .145 - .025, ah + dh + .07, tz - .15 + j * .2 - .025, cx - .22 + i * .145 + .025, ah + dh + .11, tz - .15 + j * .2 + .025, RGB(C.chrome, 1.1));
      for (let i = 0; i < 4; i++) box(ag, cx - .22 + i * .145 - .015, ah + dh + .07, tz + .2, cx - .22 + i * .145 + .015, ah + dh + .09, tz + .24, GL(i % 2 ? 'magenta' : 'cyan', 1));
      // 레이저 발사기 (데크 양옆 받침 위, 렌즈는 자홍)
      for (const sd of [-1, 1]) {
        const lx = cx + sd * (dhw + .45), lz = az1 - .35;
        box(as, lx - .06, ah, lz - .06, lx + .06, ah + .3, lz + .06, RGB(C.iron, 1.2));
        box(as, lx - .14, ah + .3, lz - .16, lx + .14, ah + .52, lz + .14, RGB(0x151418), RGB(C.steel, 1.3));
        box(ag, lx - .06, ah + .36, lz + .14, lx + .06, ah + .46, lz + .16, GL('magenta', 1.1));
      }
      // ---- 양옆 계단 (뒤로 오름, 턱마다 붉은 빛) + 바깥 난간 + 꼭대기 단 ----
      const [sx0, sx1, sn, szf] = O.stair, dep = .25, ztop = szf - sn * dep;
      for (const sd of [-1, 1]) {
        const xa = Math.min(cx + sd * sx0, cx + sd * sx1), xb = Math.max(cx + sd * sx0, cx + sd * sx1), xo = sd < 0 ? xa : xb;
        const ss = k.sm(xa, xb, szf), sg = k.gm(xa, xb, szf);
        box(ss, xa, 0, az0, xb, ah, ztop, RGB(C.stone, 1.05), RGB(C.marble, 1.5));
        for (let i = 0; i < sn; i++) {
          const h = (i + 1) * ah / sn, zf = szf - i * dep;
          box(ss, xa, 0, zf - dep, xb, h, zf, tone(C.stone, xa, h, zf, .12), RGB(C.stoneHi, .95));
          box(sg, xa + .05, h - .035, zf, xb - .05, h, zf + .015, GL('red', .9));
          box(ss, xo - .05, h, zf - dep * .6, xo + .05, h + .42, zf - dep * .4, RGB(C.stone, 1.15));   // 난간 기둥
          box(ss, xo - .07, h + .42, zf - dep, xo + .07, h + .42 + ah / sn + .02, zf, RGB(C.stoneHi));   // 난간 (계단식)
        }
        box(ss, xo - .13, 0, szf - .2, xo + .13, .62, szf + .06, RGB(C.stone, 1.2), RGB(C.stoneHi));   // 아래 기둥
        box(ss, xo - .16, .62, szf - .23, xo + .16, .7, szf + .09, RGB(C.stoneHi, 1.1));
        RF(cx + sd * (sx0 + sx1) / 2, Y + .4, szf, .5, GL('red'), .35);
        // 날개 가고일 (받침 위)
        const [gx, gz, ph, gsc] = O.gargoyle, x = cx + sd * gx, ps = k.sm(x - .6, x + .6, gz), pg = k.gm(x - .6, x + .6, gz);   // 받침: 굽 + 몸(벽감) + 머리띠
        box(ps, x - .46, 0, gz - .44, x + .46, .16, gz + .44, RGB(C.stone, 1.15), RGB(C.stoneHi));
        box(ps, x - .38, .16, gz - .36, x + .38, ph - .1, gz + .36, RGB(C.stone, 1.1), RGB(C.stoneHi));
        for (let y = .35; y < ph - .3; y += .08) { const h = lancet(.34, ph - .55, ph - .3, y + .04); if (h > 0) frontQ(ps, x - h, y, x + h, y + .08, gz + .365, RGB(C.mortar)); }
        box(ps, x - .45, ph - .1, gz - .43, x + .45, ph, gz + .43, RGB(C.stoneHi, 1.1));
        bigGargoyle(ps, pg, x, ph, gz, -sd, gsc);
      }
      // ---- 관 스피커 (양옆: 큰 것 + 바깥 작은 것) ----
      for (const sd of [-1, 1]) for (const [sx, zf, h, w, nw] of O.coffins) coffinSpeaker(k, cx + sd * sx, zf, h, w, nw, sd, ring);
      RF(cx, Y + RY.y + .8, oz, 2.2, WH, .4, true); RF(cx - 3.2, Y + 2.4, oz, 1, WH, .45, true); RF(cx + 3.2, Y + 2.4, oz, 1, WH, .45, true);   // [clublight] 오르간 흰 역광 (보스)
      k.crowd(a + 1, cx - 9.2, zb + 1, -5.3, p.def.crowd); k.crowd(cx + 9.2, b - 1, zb + 1, -5.3, p.def.crowd);
      out.apse = { a, b, cx, y: p.y };
    },
  };

  for (const p of lay.parts) buildRoom(p);
  // ---- 계단 철문 (계단탑 아래 끝, 아래 층 구역을 깨면 위로 올라감 — nightclub_lights.js가 열림 정도만큼 올려 그림) ----
  for (const st of lay.stairs) {
    const gm = new MeshBuilder(), H = N.gate.h, z0 = N.stairs.z0 - .05, z1 = N.stairs.z1 + .05;   // [stairs] 좁은 계단 폭만 (발치 돌 문틀 안)
    for (let z = z0 + .1; z < z1; z += .32) { box(gm, -.05, 0, z, .05, H, z + .07, RGB(C.iron, 1.25 + hh(z, 1, 2) * .2)); box(gm, -.04, -.0, z + .01, .04, .12, z + .06, RGB(C.chrome, .8)); }
    for (let y = .5; y < H; y += .9) box(gm, -.07, y, z0, .07, y + .1, z1, RGB(C.rust, 1.1));
    out.gates.push({ x: st.a + N.stairs.gateX, y: st.y0, h: H, zone: st.zone, mesh: gm.build(r), stairA: st.a, stairB: st.b, y1: st.y1 });
  }
  // ---- 메시로 ----
  const res = {
    terrain: Object.assign(floor.build(r), { clubFloor: true }), chunks: S.build(r), portalFront: PF.build(r), glow: G.build(r), tiles: TL.map(t => t.build(r)), outside: OUT.build(r), fireMesh: FIRE.build(r),
    ...out, buildMs: Math.round(performance.now() - t0), faces: floor.n / 4,
  };
  return res;
}

// 정리 (스테이지를 떠날 때)
export function disposeNightclubMesh(r, m) {
  if (!m) return;
  // m.terrain은 Stage.dispose가 지움
  for (const k of ['chunks', 'glow', 'outside', 'fireMesh']) for (const c of m[k] ?? []) r.deleteMesh(c.mesh);
  for (const t of m.tiles ?? []) for (const c of t) r.deleteMesh(c.mesh);
  for (const g of m.grates ?? []) r.deleteMesh(g.mesh);
  if (m.organGlow) r.deleteMesh(m.organGlow);
  if (m.organUp) r.deleteMesh(m.organUp);   // [organ]
}
