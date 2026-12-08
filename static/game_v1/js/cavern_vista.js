// [cavern][cvart] 대공동 먼 풍경 (판정 없음) — 2026-12-05 컨셉아트 po_*_r1.webp 대로 길 뒤를 열어 보이는 것
//  사용자 "스샷을 찍어 그 스샷을 기본으로한 컨셉아트 생성 -> 컨셉을 보고 다시 레벨 제작 … 원한다면 반복해도 좋다"
//  카메라는 그대로(아래를 내려다봄)라 길 뒤로 보이는 띠는 화면 위 약 1/3 → 그 띠 안에: 아래로 펼쳐진 폐허 마천루 바다(3겹, 멀수록 안개),
//   천장에 거꾸로 매달린 빌딩의 끝, 끊어진 고가도로, 폭포·녹은 황금 폭포, 바닥의 녹은 황금 강, 낮게 깔린 흰 안개막
//  값싸게: 사각형을 직접 붙인 굵은 복셀(창 칸 1.5~2.6 m) · x 64 m 토막 · 빛 계산 없이(빛나는 정점색 경로) 안개를 정점색에 미리 섞음
//  카메라 높이를 follow(0.8)만큼만 따라감 → 내려가는 동안 풍경이 천천히 올라와 하강이 읽힘 (stage.elev 카메라 높이 camY 기준)
//  수치 config.js CAVERN.vista. 그리기는 CavernScene.draw(cavern.js) 맨 처음
import { CAVERN as C, CAMERA } from './config.js';
import { MeshBuilder, FACES, hash3 } from './voxel.js';
import { rgb, shadeC } from './env.js';
import { mat4 } from './math.js';

const VS = C.vista, K = C.color;
const TOP = FACES[2], PX = FACES[0], NX = FACES[1], PZ = FACES[4];
const hh = (a, b, c) => hash3(Math.floor(a * 3.1) + 101, Math.floor(b * 2.3) + 7, Math.floor(c * 1.7) + 59);
const clamp01 = v => Math.max(0, Math.min(1, v));
// 안개: 멀수록 + 낮을수록(카메라 바닥 기준 y) 안개 색으로
const hazeK = (y, z) => Math.min(VS.hazeMax, clamp01((-z - VS.hazeNear) / (VS.hazeFar - VS.hazeNear)) * VS.hazeMax + clamp01((VS.mistY - y) / VS.mistH) * VS.mistK);
function tone(c, f, y, z, glow = false) {
  const v = typeof c === 'number' ? rgb(c) : c, k = hazeK(y, z) * (glow ? VS.glowHaze : 1), H = VS.haze;
  return [v[0] * f * (1 - k) + H[0] * k, v[1] * f * (1 - k) + H[1] * k, v[2] * f * (1 - k) + H[2] * k];
}
// 토막별 MeshBuilder
class Parts {
  constructor() { this.map = new Map(); this.quads = 0; this.dy = 0; }   // dy: 붙일 때 더하는 높이 (가까운 층 = 그 자리 바닥)
  mb(x) { const k = Math.floor(x / VS.chunk); let m = this.map.get(k); if (!m) this.map.set(k, m = new MeshBuilder()); return m; }
  q(face, x, y, z, w, h, d, c) { this.mb(x + (face === PZ || face === TOP ? w / 2 : 0)).quad(face, x, y + this.dy, z, w, h, d, c, c, 0, null); this.quads++; }
  build(r) { const out = []; for (const [k, m] of this.map) if (m.n) { const mesh = m.build(r); mesh.noShadow = true; out.push({ x0: k * VS.chunk, x1: k * VS.chunk + VS.chunk, mesh }); } return out; }
}
// 상자 (앞·위·양옆 면만 — 뒤·아래는 카메라에서 안 보임)
function slab(P, x, y, z, w, h, d, cF, cS, cT) {
  P.q(PZ, x, y, z, w, h, d, cF);
  if (cT) P.q(TOP, x, y, z, w, h, d, cT);
  if (cS) { P.q(PX, x, y, z, w, h, d, cS); P.q(NX, x, y, z, w, h, d, cS); }
}
const WALL = [0x5a554e, 0x524d47, 0x625c55, 0x564c43, 0x5c534a], WIN = 0x161412, FIRE = [1.25, .55, .18], GOLD = [1.3, .85, .3];
// 마천루 하나: 층마다 계단처럼 기울어짐(lean = 층당 x 밀림 비율), 층 띠 + 창 칸, 부러진 꼭대기, 불 켜진(불타는) 창 조금
//  inv = 천장에 거꾸로 매달림(y0 = 매달린 끝, 위로 h만큼) — 끝이 뾰족하게 좁아짐
//  dark = 앞쪽 층은 어두운 실루엣(멀수록 밝은 안개 — 대기 원근) · cheap = 먼 층은 층마다 사각형 둘(띠·창 줄)만
function tower(P, o) {
  const { x, z, w, d, y0, h, lean, fh, cw, inv, seed, dark = 1, cheap = false } = o, nF = Math.max(2, Math.round(h / fh)), wc = WALL[Math.floor(hh(x, seed, 1) * WALL.length) % WALL.length];
  const T = (c, f, y) => tone(c, f * dark, y, z);
  for (let k = 0; k < nF; k++) {
    const fy = y0 + k * fh, tipK = inv ? k : nF - 1 - k;   // 끝에서 몇 층째
    let xx = x + lean * (inv ? (nF - k) : k) * fh, ww = w;
    if (inv && tipK < 3) { const sh = (3 - tipK) * w * .15; xx += sh; ww -= sh * 2; }                       // 거꾸로 매달린 끝: 뾰족하게
    if (!inv && tipK < 2) { const cut = hh(x, k, seed) * w * .45; if (hh(k, x, 3) < .5) xx += cut; ww -= cut; }   // 부러진 꼭대기: 들쭉날쭉
    if (ww < 1) continue;
    const band = fh * .26, wy = inv ? fy : fy + band;
    P.q(PZ, xx, fy + (inv ? fh - band : 0), z, ww, band, d, T(wc, 1.05, fy));                                     // 층 띠 (벽)
    if (cheap) {
      const hc = hh(xx, fy, seed);
      P.q(PZ, xx, wy, z, ww, fh - band, d, hc > .96 ? tone(FIRE, 1, wy, z, true) : T(hc < .3 ? WIN : shadeC(wc, .62), 1, wy));   // 창 줄 (가끔 불타는 층)
    } else {
      const n = Math.max(1, Math.round(ww / cw)), c = ww / n;
      for (let i = 0; i < n; i++) {
        const hc = hh(xx + i * 7, fy, seed);
        if (tipK < 2 && hc < .3) continue;                                                                      // 부서져 뚫린 칸
        if (hc > .975) { P.q(PZ, xx + i * c, wy, z, c, fh - band, d, tone(FIRE, 1, wy, z, true)); continue; }   // 드물게 불타는 창
        P.q(PZ, xx + i * c, wy, z, c * .7, fh - band, d, T(WIN, 1, wy));                                        // 창 (어두움)
        P.q(PZ, xx + i * c + c * .7, wy, z, c * .3, fh - band, d, T(wc, .9, wy));                               // 창 사이 기둥
      }
    }
    if (lean || inv || tipK < 2 || k === 0) {                                                                    // 옆면 (어둡게) — 곧은 탑은 아래에서 위까지 한 장
      const hy = lean || inv || tipK < 2 ? fh : Math.max(fh, (nF - 2) * fh);
      const sc = T(wc, .62, fy); P.q(PX, xx, fy, z, ww, hy, d, sc); P.q(NX, xx, fy, z, ww, hy, d, sc);
    }
    if (!inv && k === nF - 1) {
      P.q(TOP, xx, fy, z, ww, fh, d, T(wc, .85, fy + fh));
      if (hh(x, seed, 9) < .25) slab(P, xx + ww * .3, fy + fh, z + d * .4, .7, .6, .7, tone(FIRE, 1.1, fy + fh, z, true), null, tone(FIRE, 1.2, fy + fh, z, true));   // 꼭대기 불
    }
  }
}
// 끊어진 고가도로: 상판(앞면·윗면·난간) + 교각, 끊긴 자리 앞 토막은 아래로 늘어짐(계단처럼), 위에 버려진 차
function bridge(P, [x0, x1, z, y, gaps]) {
  const D = 4.5, T = 1.1, cut = x => gaps.some(g => Math.abs(x - g) < 5);
  for (let x = x0; x < x1; x += 3) {
    if (cut(x + 1.5)) continue;
    const dg = Math.min(...gaps.map(g => Math.abs(x + 1.5 - g))), sag = dg < 11 ? (11 - dg) * .45 : 0, yy = y - sag;   // 끊긴 쪽으로 처짐
    slab(P, x, yy, z, 3, T, D, tone(K.concrete[0], .92, yy, z), tone(K.concrete[2], .7, yy, z), tone(K.asphalt[0], 1.1, yy + T, z));
    P.q(PZ, x, yy + T, z + D - .3, 3, .35, .3, tone(K.concrete[3], 1, yy + T, z));                                 // 앞 방호벽
    if ((x - x0) % 15 === 0 && !sag) slab(P, x + 1, VS.ground, z + 1.5, 1.6, yy - VS.ground, 1.6, tone(K.concrete[1], .8, yy - 8, z), tone(K.concrete[2], .6, yy - 8, z));   // 교각
    const hv = hh(x, z, 5);
    if (hv < .16 && !sag) slab(P, x + .5, yy + T, z + 1.2, hv < .06 ? 4 : 1.8, hv < .06 ? 1.4 : .8, 1.4, tone(hv < .06 ? 0x8a7a62 : 0x6a4434, 1, yy, z), tone(0x4a3e34, .8, yy, z), tone(0x5e5040, 1, yy + 2, z));   // 버려진 버스·차
  }
}
// 먼 암벽 (들쭉날쭉한 기둥) · 폭포(흰 물줄기, 금이면 녹은 황금) · 녹은 황금 강 · 먼 바닥
function cliff(P, [x, w, h]) {
  const z = -110, cwid = 3;
  for (let i = 0; i < w / cwid; i++) {
    const xx = x + i * cwid, e = Math.min(i, w / cwid - 1 - i), top = VS.ground + h * Math.min(1, .35 + e * .18) * (.7 + hh(xx, 1, 2) * .3);
    for (let y = VS.ground; y < top; y += 6) { const hy = Math.min(6, top - y); P.q(PZ, xx, y, z, cwid, hy, 2, tone(K.rock[Math.floor(hh(xx, y, 3) * 5) % 5], .62 + hh(y, xx, 1) * .15, y, z)); }
    P.q(TOP, xx, top - 2, z, cwid, 2, 2, tone(K.rock[2], .8, top, z));
  }
}
function fall(P, [x, z, w, gold]) {
  const top = 26, bot = VS.ground;
  for (let y = bot; y < top; y += 2) for (let i = 0; i < w; i++) {
    const hc = hh(x + i, y, z); if (hc < .1 && y > bot + 4) continue;
    const b = .62 + hc * .3, c = gold ? tone([GOLD[0] * (.8 + hc * .3), GOLD[1] * (.75 + hc * .3), GOLD[2]], 1, y, z, true) : tone([b, b * 1.02, b * 1.0], 1, y, z);
    P.q(PZ, x + i + (hh(y, i, 2) - .5) * .3, y, z + 1, 1, 2, .5, c);
  }
  for (let i = 0; i < 5; i++) { const s = 2 + i * .8; slab(P, x + w / 2 - s / 2 + (hh(i, x, 1) - .5) * 3, bot, z + 1 + i * .6, s, 1.2 + hh(x, i, 4) * 1.6, 1.5, gold ? tone(GOLD, 1, bot, z, true) : tone(VS.haze.map(v => v * 1.5), 1, bot + 8, z), null, gold ? tone(GOLD, 1.1, bot, z, true) : tone(VS.haze.map(v => v * 1.6), 1, bot + 8, z)); }   // 물보라
}
function river(P, [x0, amp]) {
  for (let z = -40; z > -112; z -= 2) {
    const cx = x0 + Math.sin(z * .07 + x0) * amp + Math.sin(z * .19) * 3, wd = VS.riverW + Math.sin(z * .11 + x0) * 1.2;
    for (let x = Math.floor((cx - wd) / 2) * 2; x < cx + wd; x += 2) { const hc = hh(x, z, 9); P.q(TOP, x, VS.ground - .4, z - 2, 2, .4, 2, tone([GOLD[0] * (.85 + hc * .3), GOLD[1] * (.75 + hc * .25), GOLD[2] * (.6 + hc * .4)], VS.riverK, VS.ground, z, true)); }
  }
}
function ground(P) {
  for (let x = VS.x[0]; x < VS.x[1]; x += 6) for (let z = -34; z > -112; z -= 6) { const hc = hh(x, z, 4); P.q(TOP, x, VS.ground - 1, z - 6, 6, .6, 6, tone(hc < .2 ? K.rockD : K.mud[Math.floor(hc * 3) % 3], .8, VS.ground, z)); }
}
// 고정 카메라에서 길 뒤로 보이는 띠 (카메라 바닥 기준 높이): topRay(z) = 화면 위 끝 · edgeRay(z) = 바닥 뒤 끝 바로 위 — 그 사이에 보임
const cA = Math.atan2(CAMERA.eye[0] - CAMERA.look[0], CAMERA.eye[1] - CAMERA.look[1]), hf = CAMERA.fov * Math.PI / 360, EY = CAMERA.eye[0], EZ = CAMERA.eye[1];
export const topRay = z => EY - Math.tan(cA - hf) * (EZ - z), edgeRay = z => EY - EY / (EZ - (VS.edgeZ - .5)) * (EZ - z);
const atBand = (z, f) => edgeRay(z) + f * (topRay(z) - edgeRay(z));
// 안개막(반투명): 띠의 아래쪽에 낮게 깔린 흰 안개 — 알파별로 메시 하나씩
function mistMeshes(r) {
  return VS.mist.map(([z, a]) => {
    const mb = new MeshBuilder(), c = VS.haze.map(v => Math.min(1, v * 1.35)), lo = Math.min(VS.ground - 2, edgeRay(z) - 4), hi = Math.max(VS.ground + 4, atBand(z, VS.mistTop));
    for (let x = VS.x[0]; x < VS.x[1]; x += 40) mb.quad(PZ, x, lo, z - 1, 40, hi - lo, 1, c, c, 0, null);
    const m = mb.build(r); m.noShadow = true; return { mesh: m, a };
  });
}

// Y(x): 그 자리 길 바닥 높이 — 가까운 층(near)은 카메라를 따라가지 않고 그 자리 바닥(근처에서 가장 낮은 곳) 기준으로 놓임 → 내려가면 아래에서 올라옴
export function buildCavernVista(r, Y) {
  const P = new Parts(), N = new Parts();
  const lowNear = x => { let v = Infinity; for (let u = x - 8; u <= x + 8; u += 1) v = Math.min(v, Y(u)); return v; };
  VS.layers.forEach(([zf, zb, n, wr, fr, fh, cw, near, dark, cheap], li) => {   // 가까운 층부터 (먼저 그려 뒤를 가림)
    const span = VS.x[1] - VS.x[0], Q = near ? N : P;
    for (let i = 0; i < n; i++) {
      const u = (i + .15 + hh(i, li, 1) * .7) / n, x = VS.x[0] + u * span, z = zf + (zb - zf) * hh(i, li, 2);
      if (near && (x < -10 || x > C.L + 10)) continue;
      const w = wr[0] + (wr[1] - wr[0]) * hh(i, li, 3), top = atBand(z + w * .8, fr[0] + (fr[1] - fr[0]) * hh(i, li, 4) ** 1.4), bot = near ? edgeRay(z) - 6 : Math.min(VS.ground - 1, edgeRay(z) - 4);   // 먼 층은 먼 바닥에서 솟음
      const lean = (hh(i, li, 5) - .5) * (hh(i, li, 6) < .5 ? .5 : .14);
      Q.dy = near ? lowNear(x + w / 2) : 0;
      tower(Q, { x, z, w, d: w * .8, y0: bot, h: top - bot, lean: cheap ? 0 : lean, fh, cw, inv: false, seed: i * 13 + li, dark, cheap: !!cheap });
    }
  });
  N.dy = P.dy = 0;
  VS.hang.forEach(([x, z, w, into], i) => tower(P, { x, z, w, d: w * .8, y0: topRay(z + w * .8) - into, h: into + 16, lean: (hh(i, 5, 5) - .5) * .12, fh: 3, cw: 1.6, inv: true, seed: 900 + i, dark: .75 }));
  for (const [x0, x1, z, f, gaps] of VS.bridges) bridge(P, [x0, x1, z, atBand(z + 4.5, f), gaps]);
  for (const f of VS.falls) fall(P, f);
  for (const c of VS.cliffs) cliff(P, c);
  for (const rv of VS.rivers) river(P, rv);
  ground(P);
  return { chunks: P.build(r), near: N.build(r), mist: mistMeshes(r), quads: P.quads + N.quads };
}

const MV = mat4.create(), IDV = mat4.create(), GLOWV = [1, 1, 1, -1];
// 그리기: 카메라 높이를 follow만큼 따라감 (빛나는 정점색 경로 — 빛·안개·낭떠러지 어둠을 받지 않음, 안개는 미리 섞음)
const FB = new Float32Array(120 * 7);
export function drawCavernVista(r, g, vista) {
  const oy = (g.camY ?? 0) * VS.follow, cam = g.camX;
  mat4.identity(MV); mat4.translate(MV, 0, oy, 0);
  for (const c of vista.near) if (c.x1 > cam - 40 && c.x0 < cam + 40) r.drawMesh(c.mesh, IDV, GLOWV, 0, 1, null, false);   // 가까운 층: 제자리
  for (const c of vista.chunks) if (c.x1 > cam - VS.see && c.x0 < cam + VS.see) r.drawMesh(c.mesh, MV, GLOWV, 0, 1, null, false);
  // 폭포 물줄기가 흘러내림 · 녹은 황금 폭포 반짝임 (빛 계산 없는 인스턴스)
  const t = g.time; let n = 0;
  const put = (x, y, z, sz, cr, cg, cb) => { if (n >= 119) return; const o = n * 7; FB[o] = x; FB[o + 1] = y; FB[o + 2] = z; FB[o + 3] = sz; FB[o + 4] = cr; FB[o + 5] = cg; FB[o + 6] = cb; n++; };
  for (const [x, z, w, gold] of VS.falls) {
    if (Math.abs(x - cam) > 80) continue;
    for (let i = 0; i < 14; i++) {
      const u = (i * .137 + t * .22) % 1, y = 26 - u * (26 - VS.ground), xx = x + ((i * 3.7) % w);
      const c = gold ? GOLD : [.92, .94, .92]; put(xx, y + oy, z + 1.6, .55, c[0], c[1], c[2]);
    }
  }
  r.drawInstances(FB, n, 1, true);
  if (!r.software) for (const m of vista.mist) r.drawMesh(m.mesh, MV, GLOWV, 0, m.a, null, false);
  else if (vista.mist[1]) r.drawMesh(vista.mist[1].mesh, MV, GLOWV, 0, vista.mist[1].a, null, false);   // 가벼운 화면: 안개막 하나만
}
export function disposeCavernVista(r, vista) { if (!vista) return; for (const c of [...vista.chunks, ...vista.near]) r.deleteMesh(c.mesh); for (const m of vista.mist) r.deleteMesh(m.mesh); }
