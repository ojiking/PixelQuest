// [rplevels] 뮤턴트 로봇 공장(챕터 5) 높낮이: 지하 정비 터널 · 지하 범퍼카장
//  사용자 2026-12-04 "챕터5에 대한 다른 불만중 하나는 z 축의 변화가 없다는거야." · "몇몇 시설같은 경우 지하에 있어도 문제가 없어보였어"
//   · "지하 범버카 지역이라든지" · "범버카 주변에 뼈무더기들이 무더기로 있다든지"
//  흐름: 정문 광장(지상) → 계단 경사로 ↓ → 지하 정비 터널(컨베이어·압착 프레스·레일 낙하) → 화물 경사로 ↑ → 관람차 광장(지상, 청룡열차)
//        → 경사로 ↓ → 지하 범퍼카장(뼈 무더기) → 경사로 ↑ → 경품 노점·천막 격납고(지상, 보스)
//  높이는 x로만 바뀜: stage.elev(x) (육포 공장 factory.js·나이트클럽과 같은 방식 → 카메라는 각도 그대로 높이만 따라가고, 적 생성·폭발·조각·핏자국 맵이 그 층을 씀)
//  이 파일: 높이 함수 · 바닥 메시(경사로는 0.5 m 디딤판 계단) · 지하 껍데기(뒤 벽·기둥·천장 보·배관·작업등·옹벽·뼈 무더기)
//   · 배경 소품을 그 자리 바닥 높이로 내리는 도구(liftBuild — 정적 청크, liftDraw — 매 프레임 그리는 것) · 지하에선 해·하늘빛을 줄이는 ParkLevelsFx
//  수치 config.js ROBOTPARK_LEVELS. 테스트 tools/tests/robotpark_levels.js
import { ROBOTPARK_LEVELS as LV, ROBOTPARK } from './config.js';
import { MeshBuilder, FACES, hash3 } from './voxel.js';
import { Chunks, grid, box, cyl, rgb, shadeC, mixC, vnoise } from './env.js';

const C = LV.color;
const TOP = FACES[2], PX = FACES[0], NX = FACES[1], PZ = FACES[4];
const hv = (x, y, z, s = 0) => hash3(Math.floor(x * 10) + s * 7, Math.floor(y * 10) + 3, Math.floor(z * 10) + 11);
const pick = (arr, h) => arr[Math.floor(h * arr.length) % arr.length];

// ---------------------------------------------------------------- 배치 (지하 구간 + 양 끝 경사로)
export function parkLevels() {
  const D = LV.depth, under = [], ramps = [];
  for (const u of LV.under) {
    under.push({ ...u, y: -D });
    ramps.push({ a: u.a - LV.ramp, b: u.a, from: 0, to: -D, down: true, kind: u.kind }, { a: u.b, b: u.b + LV.ramp, from: -D, to: 0, down: false, kind: u.kind });
  }
  return { under, ramps, depth: D };
}
// 바닥 높이 (x만): 경사로는 매끈한 비탈 (보이는 계단은 tread칸 가운데 높이 — 발 높이 차 ±0.12 m)
export function makeParkElev(lv) {
  return x => {
    for (const r of lv.ramps) if (x >= r.a && x < r.b) return r.from + (r.to - r.from) * (x - r.a) / (r.b - r.a);
    for (const u of lv.under) if (x >= u.a && x < u.b) return u.y;
    return 0;
  };
}
const inCut = (lv, x) => lv.ramps.some(r => x >= r.a && x < r.b) || lv.under.some(u => x >= u.a && x < u.b);
const rampAt = (lv, x) => lv.ramps.find(r => x >= r.a && x < r.b);
// 보이는 땅 높이: 지하·경사로 x 구간에서 뒤 벽(wallZ)보다 앞은 그 자리 바닥, 뒤는 지상(0)
export const makeVisY = elev => (x, z) => (z > LV.wallZ ? elev(x) : 0);
// 정적 물건 하나(x0~x1, 가운데 z, 바닥 높이 y0)를 내릴 높이: 뒤 벽 뒤 = 0 · 경사로에 걸치면 낮은 끝(바닥 소품은 경사에 묻힘) · 머리 위 것(y0 ≥ 2.5)은 높은 끝
export function liftFor(elev, x0, x1, cz, y0 = 0) {
  if (cz <= LV.wallZ) return 0;
  let lo = Infinity, hi = -Infinity;
  for (let x = x0; ; x = Math.min(x1, x + .5)) { const y = elev(x); if (y < lo) lo = y; if (y > hi) hi = y; if (x >= x1) break; }
  return y0 >= 2.5 ? hi : lo;
}

// ---------------------------------------------------------------- 바닥 메시 (robotpark.js buildFloor 대신)
// floorColor(x, z): 원래 바닥 색 (정수 칸) — 지하·경사로는 콘크리트·디딤판 색으로 바꿈
// [rpdress 합침] 바닥은 x 16 m 토막(ROBOTPARK.dress.floorChunk)으로 — ParkScene.draw가 화면 근처 토막만 그림, 창고 줄·천막 뒤 벽에 가린 바닥은 만들지 않음
export function buildParkTerrain(r, L, floorColor, lv, elev) {
  const vis = makeVisY(elev), D = ROBOTPARK.dress, gap = D.railGap, CH = D.floorChunk, map = new Map();
  const hidden = (x, z) => (z < D.floorBackZ && !(x > gap[0] - 6 && x < gap[1] + 6)) || (z < -11 && x > D.tentFrom + 3 && x < L - 1);
  // 기둥(x 칸): 보통 1 m, 경사로 안은 tread m
  const cols = [];
  for (let x = -14; x < L + 16;) {
    const rp = rampAt(lv, x + 1e-6), w = rp ? LV.tread : 1, x1 = rp ? Math.min(rp.b, x + w) : (lv.ramps.find(q => q.a > x && q.a < x + 1)?.a ?? x + 1);
    cols.push({ x0: x, x1, rp }); x = x1;
  }
  const Z0 = -34, Z1 = 8, nz = Z1 - Z0;
  const ys = cols.map(c => { const xc = (c.x0 + c.x1) / 2, out = new Float32Array(nz); for (let k = 0; k < nz; k++) out[k] = vis(xc, Z0 + k + .5); return out; });
  const colorOf = (c, xi, z, y) => {
    const xc = (c.x0 + c.x1) / 2, cut = inCut(lv, xc) && z + .5 > LV.wallZ, h = hash3(xi, 9, z);
    if (!cut) return floorColor(xi, z);
    if (c.rp) return z === -4 || z === 4 ? C.nose[(Math.floor(xc / LV.tread) + z) & 1] : pick(C.tread, h);   // 경사로: 디딤판 (양옆 경고 줄)
    const base = floorColor(xi, z);
    if (z === -4 && (xi & 1)) return C.nose[0];                       // 지하 바닥 뒤 가장자리 노란 점선
    if (z < -4) return h < .1 ? C.stain : pick(C.floor, h);          // 걷는 길 뒤: 콘크리트
    return base;
  };
  cols.forEach((c, i) => {
    const xi = Math.floor((c.x0 + c.x1) / 2), w = c.x1 - c.x0, Y = ys[i], N = ys[i + 1], kc = Math.floor(xi / CH);
    let ck = map.get(kc); if (!ck) map.set(kc, ck = { mb: new MeshBuilder(), x0: kc * CH, x1: kc * CH + CH, zMin: 0 });
    const mb = ck.mb;
    for (let k = 0; k < nz; k++) {
      const z = Z0 + k, y = Y[k];
      if (hidden(xi, z)) continue;
      ck.zMin = Math.min(ck.zMin, z);
      const col = rgb(colorOf(c, xi, z, y));
      mb.quad(TOP, c.x0, y - 1, z, w, 1, 1, col, col, 0, null);
      // x 이웃과 높이 차 → 디딤판 앞면(계단)·지하 끝 벽
      if (N) {
        const yn = N[k];
        if (Math.abs(yn - y) > 1e-3) {
          const lo = Math.min(y, yn), dy = Math.abs(yn - y), stair = c.rp || cols[i + 1].rp;
          const fc = rgb(stair ? shadeC(z === -4 || z === 4 ? C.nose[1] : C.nose[(z + i) & 1], .9) : C.concreteD);
          if (yn < y) mb.quad(PX, c.x1 - 1, lo, z, 1, dy, 1, fc, fc, 0, null);   // 오른쪽이 낮음 → +x면
          else mb.quad(NX, c.x1, lo, z, 1, dy, 1, fc, fc, 0, null);              // 오른쪽이 높음 → -x면
        }
      }
      // 앞(z+1)보다 높으면 앞면 (옹벽·뒤 벽 아래 땅) / 맨 앞 줄은 1 m 앞면
      if (k < nz - 1) {
        const yf = Y[k + 1];
        if (y - yf > 1e-3) { const fc = rgb(mixC(C.concreteD, C.concrete[k & 3], .4)); mb.quad(PZ, c.x0, yf, z, w, y - yf, 1, fc, fc, 0, null); }
      } else mb.quad(PZ, c.x0, y - 1, z, w, 1, 1, col, col, 0, null);
    }
  });
  return [...map.values()].map(c => ({ x0: c.x0, x1: c.x1, zMin: c.zMin, mesh: c.mb.build(r) }));
}

// ---------------------------------------------------------------- 지하 껍데기 (뒤 벽·기둥·천장·배관·작업등) + 경사로 옹벽 + 뼈 무더기
function V(ch, s, x, y, z, w, h, d, fill, opt = {}) {
  const g = grid(w / s, h / s, d / s);
  fill(g);
  ch.add(g, s, x, y, z, { seed: (x * 7 + z * 3) | 0, ...opt });
  return g;
}
const concC = (wx, wy, wz) => {   // 얼룩진 콘크리트 (큰 얼룩 + 잔 알갱이)
  const n = vnoise(wx * .9, wy * .9 + wz, 5), h = hv(wx, wy, wz);
  const c = n > .66 ? C.concrete[3] : n > .45 ? C.concrete[0] : n > .3 ? C.concrete[1] : C.concrete[2];
  return h < .06 ? C.concreteD : h > .97 ? C.moss : c;
};
// 3×5 칸 글씨 (벽에 바랜 페인트로 찍는 구역 표시)
const FONT = { B: ['##.', '#.#', '##.', '#.#', '##.'], '2': ['##.', '..#', '.#.', '#..', '###'], '3': ['##.', '..#', '.#.', '..#', '##.'], '-': ['...', '...', '###', '...', '...'] };

// 지하 뒤 벽 한 토막 (x0~x1, 바닥 y): 콘크리트 판(세로 이음 2 m·가로 이음)·물 얼룩·녹물·아래 경고 띠·구역 글씨·입구 쪽 경고 줄
function wallRun(c, x0, x1, y, u, label) {
  const s = LV.wallS, th = 1.2, z0 = LV.wallZ - th, px = Math.max(1, Math.round(.2 / s)), rowA = Math.round(1.2 / s), rowB = Math.round(3 / s);
  for (let x = x0; x < x1 - 1e-6; x += 8) {
    const w = Math.min(8, x1 - x);
    V(c.near, s, x, y, z0, w, LV.wallH, th, g => {
      box(g, 0, 0, 0, g.w - 1, g.h - 1, g.d - 1, (ix, iy, iz) => {
        const wx = x + (ix + .5) * s, wy = iy * s, top = g.h - 1 - iy;
        if (iz < g.d - 1) return C.concreteD;                                          // 속 (안 보임)
        const seamX = Math.abs(((wx - u.a) % 2 + 2) % 2) < s * .9, seamY = iy === rowA || iy === rowB;
        if (wx - u.a < .8 || u.b - wx < .8) return Math.floor((wy + (wx < (u.a + u.b) / 2 ? wx : -wx)) / .4) & 1 ? C.nose[0] : C.nose[1];   // 입구 쪽 경고 줄 (사선)
        if (wy < .4) return Math.floor((wx + wy) / .4) & 1 ? shadeC(C.nose[0], .8) : C.nose[1];   // 아래 경고 띠
        if (seamX || seamY) return C.seam;
        const streak = hv(Math.floor(wx / s), 1, 3) < .18 && top * s < .6 + hv(Math.floor(wx / s), 2, 3) * 2.8;   // 위에서 흘러내린 물·녹 얼룩
        if (streak) return hv(wx, 4, 4) < .5 ? C.stain : shadeC(C.pipe[0], .8);
        return concC(wx, wy, LV.wallZ);
      });
      // 구역 글씨 (바랜 크림 페인트, 판 가운데)
      if (label) for (let lx = Math.ceil((x - u.a - 4) / 16) * 16 + u.a + 4; lx < x + w - 1.6; lx += 16) {
        let ox = Math.round((lx - x) / s);
        for (const ch of label) {
          const F = FONT[ch]; if (!F) { ox += 3 * px; continue; }
          const P = Math.max(1, Math.round(.4 / s)), y0 = Math.round(2.8 / s);   // 글씨 한 칸 0.4 m, 윗줄 높이 2.8 m
          F.forEach((row, ri) => [...row].forEach((p, ci) => { if (p === '#') box(g, ox + ci * P, y0 - ri * P, g.d - 1, ox + ci * P + P - 1, y0 - ri * P + P - 1, g.d - 1, hv(lx, ri, ci) < .2 ? C.concrete[0] : ROBOTPARK.color.cream[1]); }));
          ox += 4 * P;
        }
      }
    });
  }
}
// 뒤 기둥 (벽에 붙은 사각 기둥 + 아래 경고 줄) · 천장 보 · 천장 덮개
function pillarsAndCeiling(c, u, y) {
  const s = .2, z0 = LV.wallZ, cz = LV.ceilZ;
  for (let x = u.a + 2; x < u.b - 1; x += LV.pillarEvery) {
    const ps = LV.wallS;   // 기둥은 벽과 같은 굵은 복셀
    V(c.near, ps, x - .4, y, z0, .8, LV.ceilY, .8, g => box(g, 0, 0, 0, g.w - 1, g.h - 1, g.d - 1, (ix, iy, iz) => (iy * ps < 1 ? ((iy + ix) & 1 ? C.nose[0] : C.nose[1]) : concC(x + ix * ps, iy * ps, z0 + iz * ps))));
    V(c.near, s, x - .3, y + LV.ceilY - .4, z0, .6, .4, cz - z0, g => box(g, 0, 0, 0, g.w - 1, g.h - 1, g.d - 1, (ix, iy, iz) => (iy === 1 && ix > 0 && ix < g.w - 1 ? -1 : pick(C.beam, hv(ix, iy, iz)))));   // I빔
  }
  for (let x = u.a; x < u.b - 1e-6; x += 8) { const w = Math.min(8, u.b - x); V(c.near, LV.ceilS, x, y + LV.ceilY, z0, w, .6, cz - z0 + .2, g => box(g, 0, 0, 0, g.w - 1, g.h - 1, g.d - 1, (ix, iy, iz) => (iz === g.d - 1 && iy === 0 ? C.seam : concC(x + ix * LV.ceilS, 9, iz * LV.ceilS)))); }
}
// 벽 배관 두 줄 + 받침 + 가끔 밸브 손잡이 · 작업등(철망 갓 + 빛나는 전구)
function pipesAndLamps(c, u, y, lamps) {
  const s = .1, z0 = LV.wallZ;
  for (let x = u.a + .4; x < u.b - .4 - 1e-6; x += 8) {
    const w = Math.min(8, u.b - .4 - x);
    V(c.near, s, x, y + 2.9, z0, w, 1.2, .6, g => {
      cyl(g, 'x', 4, 2.5, 1.6, 0, g.w - 1, (ix, iy, iz) => (ix % 20 === 0 ? C.pipeDark : pick(C.pipe, hv(ix >> 2, iy, iz))));
      for (let ix = 6; ix < g.w; ix += 20) box(g, ix, 1, 0, ix + 1, 11, 1, C.pipeDark);
      for (let ix = 14; ix < g.w - 4; ix += 40) if (hv(x, ix, 1) < .5) { box(g, ix, 5, 4, ix, 7, 5, C.pipeDark); for (let a = 0; a < 12; a++) g.set(ix, Math.round(6 + Math.sin(a / 2) * 2.2), Math.round(5 + Math.cos(a / 2) * 1), 0x7e443a); }
    });
  }
  let n = 0;
  for (let x = u.a + 3; x < u.b - 1.5; x += LV.lampEvery) {
    if (Math.abs(((x - u.a - 2) % LV.pillarEvery + LV.pillarEvery) % LV.pillarEvery) < .9) x += 1.2;   // 기둥과 겹치지 않게
    V(c.near, s, x - .25, y + LV.lampY - .1, z0, .5, .4, .45, g => {   // 철망 갓: 윗판 + 네 모서리 살 + 앞 격자
      box(g, 0, 3, 0, 4, 3, 4, C.lampCage);
      for (const [a, b] of [[0, 1], [4, 1], [0, 4], [4, 4]]) box(g, a, 0, b, a, 2, b, C.lampCage);
      box(g, 0, 0, 4, 4, 2, 4, (ix, iy) => ((ix + iy) & 1 ? C.lampCage : -2));
    });
    V(c.glow, s, x - .1, y + LV.lampY - .05, z0 + .1, .2, .2, .3, g => box(g, 0, 0, 0, 1, 1, 2, C.lamp));
    if (n++ % LV.lightEvery === 0) lamps.push({ x, y: y + LV.lampY - .4, z: -3.2 });
  }
}
// 경사로 뒤 옹벽: 경사로 바닥에서 지상(+0.3 m 턱)까지 콘크리트 + 위 난간 (뒤 벽과 같은 z)
function rampWall(c, rp, elev) {
  const s = .25, top = .3, th = .6, z0 = LV.wallZ - th, lo = Math.min(rp.from, rp.to);
  V(c.near, s, rp.a, lo, z0, rp.b - rp.a, top - lo, th, g => box(g, 0, 0, 0, g.w - 1, g.h - 1, g.d - 1, (ix, iy, iz) => {
    const wx = rp.a + (ix + .5) * s, wy = lo + iy * s;
    if (wy < elev(wx) - .3) return -1;
    if (iy === g.h - 1) return C.concrete[2];
    return Math.abs(((wx - rp.a) % 2.5 + 2.5) % 2.5) < s ? C.seam : concC(wx, wy, z0);
  }));
  V(c.near, .1, rp.a, top, LV.wallZ - .35, rp.b - rp.a, .9, .2, g => {   // 난간: 위·가운데 가로대 + 1 m 기둥
    box(g, 0, 8, 0, g.w - 1, 8, 1, C.nose[0]); box(g, 0, 4, 0, g.w - 1, 4, 1, C.pipeDark);
    for (let ix = 0; ix < g.w; ix += 10) box(g, ix, 0, 0, ix, 8, 1, C.pipeDark);
  });
}

// ---------------------------------------------------------------- 뼈 무더기 (지하 범퍼카장) — 흙빛 뼈색, 피는 아래쪽에 조금
const BONE_S = LV.bones.s;   // 무더기 복셀(m) — 해골 5칸 ≈ 0.5 m (멀리서 알아보게 크게)
function skullAt(g, x, y, z, seed) {   // 해골 (5×5×5 칸, +z가 얼굴)
  const B = (a, b, cc) => (hv(a, b, cc, seed) < .2 ? C.bone[3] : pick(C.bone, hv(a, cc, b, seed)));
  box(g, x, y + 1, z, x + 4, y + 4, z + 4, B); box(g, x + 1, y, z + 1, x + 3, y, z + 4, B);
  g.set(x + 1, y + 2, z + 4, C.skullEye); g.set(x + 3, y + 2, z + 4, C.skullEye); g.set(x + 2, y + 1, z + 4, C.boneD); g.set(x + 2, y, z + 4, C.skullEye);
}
function boneRod(g, x0, y0, z0, x1, y1, z1, seed) {   // 긴 뼈 (양 끝 두툼한 마디)
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0, z1 - z0)));
  for (let i = 0; i <= n; i++) { const t = i / n, x = Math.round(x0 + (x1 - x0) * t), y = Math.round(y0 + (y1 - y0) * t), z = Math.round(z0 + (z1 - z0) * t); g.set(x, y, z, pick(C.bone, hv(x, y, z, seed))); }
  for (const [x, y, z] of [[x0, y0, z0], [x1, y1, z1]]) box(g, Math.round(x) - 1, Math.round(y), Math.round(z) - 1, Math.round(x) + 1, Math.round(y) + 1, Math.round(z), C.bone[2]);
}
// w·h·d (m) 무더기: 울퉁불퉁한 반타원 덩어리를 뼈 조각색으로 채우고, 겉에 해골·튀어나온 긴 뼈, 아래쪽 마른 핏자국
function bonePile(w, h, d, seed, flat = false) {
  const s = BONE_S, g = grid(w / s, h / s, d / s), cx = g.w / 2, cz = g.d / 2;
  for (let z = 0; z < g.d; z++) for (let x = 0; x < g.w; x++) {
    const rx = (x + .5 - cx) / cx, rz = (z + .5 - cz) / cz, r2 = rx * rx + rz * rz;
    if (r2 > 1) continue;
    const bump = .82 + vnoise(x * .25, z * .25, seed) * .3, top = Math.floor(g.h * Math.sqrt(Math.max(0, 1 - r2)) * bump * (flat ? 1 : 1 - .25 * Math.abs(rx)));
    for (let y = 0; y < Math.min(g.h, top); y++) {
      const hh = hv(x, y, z, seed);
      if (y < top - 2 && x > 0 && z > 0 && x < g.w - 1 && z < g.d - 1) { g.set(x, y, z, C.boneD); continue; }   // 속은 채움 (안 보임 — 속에 틈을 내면 면 수만 늘어남)
      g.set(x, y, z, y < 3 && hh < .3 ? (hh < .12 ? C.bloodD : C.blood) : hh < .22 ? C.boneD : pick(C.bone, hv(x >> 1, y >> 1, z >> 1, seed)));   // 겉: 짙은 뼈색 점 = 뼈 사이 그늘
    }
  }
  const surf = (x, z) => { let y = g.h - 1; while (y > 0 && g.get(x, y, z) < 0) y--; return y; };
  const nb = flat ? 3 : 7, ns = flat ? 2 : 7;   // 튀어나온 긴 뼈는 면이 많아 조금만
  for (let i = 0; i < nb; i++) {   // 튀어나온 긴 뼈
    const x = 3 + Math.floor(hv(i, 1, seed) * (g.w - 6)), z = 2 + Math.floor(hv(i, 2, seed) * (g.d - 4)), y = surf(x, z), a = hv(i, 3, seed) * Math.PI * 2, L = 5 + hv(i, 4, seed) * 6;
    if (y <= 0) continue;
    boneRod(g, x, y, z, x + Math.cos(a) * L, y + (flat ? 1 : 2 + hv(i, 5, seed) * 4), z + Math.sin(a) * L * .6, seed + i);
  }
  for (let i = 0; i < ns; i++) {   // 해골 (얼굴은 앞)
    const x = 2 + Math.floor(hv(i, 7, seed) * (g.w - 7)), z = Math.floor(g.d * .45 + hv(i, 8, seed) * (g.d * .5 - 5)), y = surf(x + 2, z + 2);
    if (y > 0) skullAt(g, x, Math.max(0, y - 2), z, seed + i * 3);
  }
  return g;
}
function bonesFor(c, u, y, lite = false) {
  const B = lite ? { ...LV.bones, ...LV.bones.lite } : LV.bones, s = BONE_S;
  for (let i = 0; i < B.back; i++) {   // 뒤 벽 아래 큰 무더기 (기둥 사이)
    const t = (i + .5) / B.back, x = u.a + 1 + t * (u.b - u.a - 2) + (hv(i, 1, 9) - .5) * 1.4, w = 2.2 + hv(i, 2, 9) * 1.4, h = B.backH[0] + hv(i, 3, 9) * (B.backH[1] - B.backH[0]), d = 1.8 + hv(i, 4, 9) * .8;
    const g = bonePile(w, h, d, 40 + i * 13);
    c.near.add(g, s, x - w / 2, y, LV.wallZ + .05, { seed: i * 31 });
  }
  for (let i = 0; i < B.front; i++) {  // 앞 끝 낮은 무더기 (발을 가리지 않게)
    const t = (i + .5) / B.front, x = u.a + 1.5 + t * (u.b - u.a - 3) + (hv(i, 5, 9) - .5) * 2, w = 1.3 + hv(i, 6, 9) * 1.0;
    const g = bonePile(w, B.frontH, 1.2, 90 + i * 7, true);
    c.near.add(g, s, x - w / 2, y, 5.75 + hv(i, 7, 9) * .2, { seed: i * 17 });
  }
  for (let i = 0; i < B.scatter; i++) {   // 바닥에 흩어진 뼈·해골 (판정 없음)
    const x = u.a + .8 + hv(i, 8, 3) * (u.b - u.a - 1.6), z = -4 + hv(i, 9, 3) * 10.6;
    const ss = .06, g = grid(.6 / ss, .35 / ss, .6 / ss);
    if (hv(i, 10, 3) < B.skullP) skullAt(g, 2, 0, 2, i);
    else { const a = hv(i, 11, 3) * Math.PI; boneRod(g, 5 - Math.cos(a) * 3.5, 0, 5 - Math.sin(a) * 3.5, 5 + Math.cos(a) * 3.5, 0, 5 + Math.sin(a) * 3.5, i); }
    c.ground.add(g, ss, x - .3, y, z - .3, { seed: i, bottom: false });   // 잔 장식은 바닥 무늬 목록 (가벼운 화면에선 안 그림)
  }
  // 벽에 마른 피 손자국·긁힌 자국 (벽 앞면 바로 앞 얇은 판)
  for (let x = u.a + 1.5; x < u.b - 1.5; x += 2.6 + hv(x, 1, 1) * 2.4) {
    V(c.ground, .1, x, y + .3, LV.wallZ, 1.2, 1.6, .1, g => { for (let k = 0; k < 4; k++) { const ix = 1 + Math.floor(hv(x, k, 2) * 9), len = 3 + Math.floor(hv(x, k, 3) * 10); for (let iy = 0; iy < len; iy++) g.set(ix + (iy >> 3), 14 - iy, 0, iy < 2 ? C.blood : C.bloodD); } }, { bottom: false });
  }
}

// 지하 껍데기 전부 → { near, glow, lamps }
export function buildParkLevels(r, lay, lv, elev) {
  const c = { near: new Chunks(8), ground: new Chunks(8), glow: new Chunks(16) }, lamps = [];
  for (const u of lv.under) {
    wallRun(c, u.a, u.b, u.y, u, u.kind === 'bumper' ? 'B3' : 'B2');
    pillarsAndCeiling(c, u, u.y);
    pipesAndLamps(c, u, u.y, lamps);
    if (u.kind === 'bumper') bonesFor(c, u, u.y, !!r.software);
  }
  for (const rp of lv.ramps) rampWall(c, rp, elev);
  return { near: c.near.build(r), ground: c.ground.build(r), glow: c.glow.build(r), lamps, faces: c.near.faces + c.ground.faces + c.glow.faces };
}

// ---------------------------------------------------------------- 배경 소품을 그 자리 바닥 높이로 (다른 파일은 그대로 두고)
// 정적 청크: fn()이 도는 동안 env.js Chunks.add를 감싸 그리드마다 liftFor 높이만큼 내림 (robotpark_scene.js buildParkScenery를 고치지 않으려고)
export function liftBuild(elev, fn, lv = null) {
  const P = Chunks.prototype, add0 = P.add, mb0 = P.mb, build0 = P.build, m = LV.hideMargin, shadow = new Map();
  // 지하 구간 안쪽(양 끝 hideMargin m 비킴)의 뒤 벽 뒤(z < wallZ) 그리드는 따로 묶음(underHide) → 지하에 있을 때 통째로 안 그림 (ParkLevelsFx)
  const hideable = (x0, x1, zf) => lv && zf < LV.wallZ && lv.under.some(u => x0 >= u.a + m && x1 <= u.b - m);
  P.add = function (g, s, ox, oy, oz, opt) {
    const x1 = ox + g.w * s;
    if (!this.underHide && hideable(ox, x1, oz + g.d * s)) {
      let sh = shadow.get(this); if (!sh) { sh = new Chunks(this.size); sh.underHide = true; shadow.set(this, sh); }
      const f0 = sh.faces; sh.add(g, s, ox, oy, oz, opt); this.faces += sh.faces - f0; return;
    }
    return add0.call(this, g, s, ox, oy + liftFor(elev, ox, x1, oz + g.d * s / 2, oy), oz, opt);
  };
  P.build = function (r) {
    const out = build0.call(this, r);
    if (this.underHide) for (const c of out) c.underHide = true;
    const sh = shadow.get(this); if (sh) out.push(...P.build.call(sh, r));
    return out;
  };
  try { return fn(); } finally { P.add = add0; P.build = build0; }
}
// [rplevels] 지하 깊이 내려가 카메라가 지하 구간 안에 있으면 뒤 벽(z wallZ, 높이 wallH)이 화면 위쪽을 다 덮음 → 벽 뒤(z < wallZ, liftBuild가 underHide로 따로 묶은 토막)의 배경·물건은 안 그려도 됨
//  (카메라에서 화면 맨 위로 가는 선이 벽면을 벽 꼭대기보다 낮게 지나므로, 벽 뒤의 것은 x가 구간 안이면 전부 가려짐 — 구간 양 끝은 hideMargin m 비켜 둠)
export function hideBehindWall(lv, camX, camY) {
  if (camY > -lv.depth + LV.hideCamY) return null;
  const m = LV.hideMargin, u = lv.under.find(q => camX > q.a + m && camX < q.b - m);
  return u ? { a: u.a + m, b: u.b - m } : null;
}
// 매 프레임 그리는 것: obj.draw가 도는 동안 renderer.drawMesh를 감싸 행렬의 자리(x, z)에 yAt(x, y, z)만큼 올리고 내림
const TMP = new Float32Array(16);
export function liftDraw(obj, yAt) {
  const draw0 = obj.draw;
  obj.draw = function (r, g) {
    const d0 = r.drawMesh, hid = g?.stage?.rpHide;
    r.drawMesh = function (mesh, M, ...rest) {
      if (hid && M && M[14] < LV.wallZ - LV.hideObjZ && M[12] > hid.a + LV.hideObjX && M[12] < hid.b - LV.hideObjX) return;   // [rplevels] 지하에서 뒤 벽에 가린 물건
      const dy = M ? yAt(M[12], M[13], M[14]) : 0;
      if (!dy) return d0.call(this, mesh, M, ...rest);
      TMP.set(M); TMP[13] += dy; return d0.call(this, mesh, TMP, ...rest);
    };
    try { return draw0.call(this, r, g); } finally { r.drawMesh = d0; }
  };
  return obj;
}
// ParkScene(robotpark_scene.js) 용: 머리 위 코스터 레일(8 m 토막 — coasterLine과 같은 나눔)의 몸통은 그 토막 높은 끝, 나머지는 그 자리 높이
export function parkSceneLift(elev) {
  const T = ROBOTPARK.trolley;
  return (x, y, z) => {
    if (z <= LV.wallZ) return 0;
    if (y >= 2.5 && x >= T.a && x < T.b) { const s0 = T.a + Math.floor((x - T.a) / 8) * 8; return liftFor(elev, s0, Math.min(T.b, s0 + 8), z, y); }
    return elev(x);
  };
}

// ---------------------------------------------------------------- 지하 조명: 카메라가 내려간 만큼 해·하늘빛을 줄임 (stage.traps에 들어감 — 판정 없음)
export class ParkLevelsFx {
  constructor(stage) {
    this.x = undefined; this.z = undefined;   // 함정 자리로 보지 않게 (safeSpot·물웅덩이)
    this.stage = stage;
    this.base = JSON.parse(JSON.stringify(stage.biome.light));
    stage.biome = { ...stage.biome, light: JSON.parse(JSON.stringify(stage.biome.light)) };   // 공유 바이옴 객체는 건드리지 않음
    this.k = -1;
  }
  update(dt, g) {
    // 지하 안쪽에선 뒤 벽에 다 가린 배경 토막을 그리기 목록에서 뺌 (가벼운 화면의 프레임 비용 — 바꿀 때만 목록을 새로 만듦)
    const st = this.stage, hid = st.rpHide = hideBehindWall(st.rplv, g.camX, g.camY ?? 0), key = hid ? hid.a : -1;
    if (key !== this.hideKey) {
      this.hideKey = key;
      this.full ??= { near: st.envNear, far: st.envFar, ground: st.envGround };
      const keep = c => !(hid && c.underHide && c.x0 >= hid.a - .01 && c.x1 <= hid.b + .01);
      st.envNear = hid ? this.full.near.filter(keep) : this.full.near;
      st.envFar = hid ? this.full.far.filter(keep) : this.full.far;
      st.envGround = hid ? this.full.ground.filter(keep) : this.full.ground;
      this.full.lamps ??= st.lamps;   // 벽 뒤 지상 불빛도 뺌 (높이 거름에 걸려 지하 불빛 자리를 차지하지 않게)
      st.lamps = hid ? this.full.lamps.filter(l => !(l.z < LV.wallZ && l.x > hid.a && l.x < hid.b)) : this.full.lamps;
    }
    const k = Math.max(0, Math.min(1, -(g.camY ?? 0) / LV.depth));
    if (Math.abs(k - this.k) < .002) return;
    this.k = k;
    const L = this.stage.biome.light, B = this.base, D = LV.dark;
    for (const key of ['sun', 'sky', 'ground']) { const f = 1 - (1 - D[key]) * k; for (let i = 0; i < 3; i++) L[key][i] = B[key][i] * f; }
  }
  draw() {}
}
