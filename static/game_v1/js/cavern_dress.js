// [cavern][cvart] 대공동 장면별 장식 (판정 없음) — 2026-12-05 컨셉아트 po_*_r1.webp(docs/art/chapter6/concept/)를 보고 다시 만듦
//  사용자 "스샷을 찍어 그 스샷을 기본으로한 컨셉아트 생성 -> 컨셉을 보고 다시 레벨 제작 … 원한다면 반복해도 좋다"
//  열린 바닥 뒤 끝(들쭉날쭉 + 부서진 턱·철근) · ① 경사로: 뒤집힌 버스·차, 휜 가로등, 불타는 드럼통 · ② 화물 승강로: 양옆 벽 = 잘린 마천루 층(책상·모니터·벽시계·형광등·창),
//  뒤는 철골 틀(사이로 먼 풍경) · ④ 낭떠러지: 바닥에 칠한 화살표, 뒤 고가도로 · 웅덩이: 젖은 물가 바위, 반쯤 잠긴 차·빌딩, 폭포 뒤 암벽, 떠다니는 시체
//  ⑤⑥ 지붕: 실외기·물탱크·환기구 · ⑦ 둥지: 황금 더미·녹은 황금 웅덩이·거대 해골·갈비뼈·뼈 손·바닥 황금 금·사람 해골
//  걷는 길(z −3.2~4.7) 안에는 납작한 것(칠·금·해골)만 — 서 있는 물건은 뒤(z < −3.6)나 앞 끝에 낮게. 수치 config.js CAVERN.dress · CAVERN.vista
import { CAVERN as C } from './config.js';
import { MeshBuilder, FACES, hash3 } from './voxel.js';
import { grid, box, line, cyl, rgb, shadeC, vnoise, emitGrid, Chunks } from './env.js';
import { buildStrata } from './cavern_strata.js';
import { buildCavernWrecks } from './cavern_wrecks.js';   // [cvwreck] 부서지고 뒤집힌 자동차   // [cvstrata] 승강로 오른쪽 단면 절벽

const K = C.color, D = C.dress, VS = C.vista;
const TOP = FACES[2], PX = FACES[0], NX = FACES[1], PZ = FACES[4];
const pick = (arr, h) => arr[Math.floor(h * arr.length) % arr.length];
const hv = (x, y, z, s = 0) => hash3(Math.floor(x * 4) + s * 13, Math.floor(y * 4) + 5, Math.floor(z * 4) + 17);
function V(ch, s, x, y, z, w, h, d, fill, opt = {}) { const g = grid(w / s, h / s, d / s); fill(g); ch.add(g, s, x, y, z, { seed: (x * 7 + z * 3) | 0, ...opt }); return g; }

// ---------------------------------------------------------------- 열린 바닥 뒤 끝
export const inWalls = x => VS.walls.some(([a, b]) => x >= a && x < b);
export const isOpen = (kind, x) => VS.open.includes(kind) && !inWalls(x);
// 들쭉날쭉한 뒤 끝 z (1 m 칸 경계 — 바닥 칸이 backZ −12.5에서 1 m씩)
export const edgeZAt = x => VS.edgeZ - Math.floor(vnoise(x * .35, 1, 7) * (VS.jag + .99));

// 부서진 턱: 콘크리트 덩어리 + 삐죽 나온 철근 + 휜 난간 기둥 (열린 구간의 뒤 끝을 따라 1 m마다)
function edgeLip(ctx, x) {
  const y = ctx.Y(x + .5), z = edgeZAt(x + .5), s = .25, h = hv(x, 3, 1);
  V(ctx.c.near, s, x, y - .25, z, 1, 1.75, 1, g => {
    for (let ix = 0; ix < g.w; ix++) for (let iz = 0; iz < g.d; iz++) {
      const top = 1 + Math.floor(hv(x + ix, iz, 2) * (iz < 2 ? 3.4 : 2));
      for (let iy = 0; iy < top; iy++) g.set(ix, iy, iz, hv(ix + x, iy, iz) < .15 ? K.concreteD : pick(K.concrete, hv(iz, ix + x, iy)));
    }
    if (h < .12) line(g, 1, 1, 1, 1 + Math.round(hv(x, 4, 4) * 2), 5, 0, pick(K.rust, h));     // 철근 (드물게)
    if (h > .95) { box(g, 2, 1, 2, 2, 5, 2, K.rust[1]); line(g, 2, 5, 2, 0, 6, 3, K.rust[0]); }   // 휜 난간 기둥
  }, { bottom: false });
}

// ---------------------------------------------------------------- 탈것 (뒤집힘 — 바퀴가 위)
// 비탈 위에서도 바닥을 따라 기울어진 채 놓임: 열마다 그 자리 바닥 높이
function wreck(ctx, x, z, len, kind) {
  const bus = kind === 'bus', s = .25, H = bus ? 2.6 : 1.5, Dz = bus ? 2.4 : 1.7, y0 = Math.min(ctx.Y(x), ctx.Y(x + len)) - .2, y1 = Math.max(ctx.Y(x), ctx.Y(x + len)) + H + .8;
  const body = bus ? K.bus : K.rust, seed = Math.floor(x * 3);
  V(ctx.c.near, s, x, y0, z, len, y1 - y0, Dz, g => {
    for (let ix = 0; ix < g.w; ix++) {
      const wx = x + (ix + .5) * s, base = Math.round((ctx.Y(wx) - .12 - y0) / s), u = ix / g.w;
      for (let iz = 0; iz < g.d; iz++) for (let r = 0; r < Math.round(H / s); r++) {
        const rel = r * s, hc = hv(wx, rel, iz, seed);
        if (!bus && (u < .12 || u > .9) && rel > H * .55) continue;                          // 차: 보닛·트렁크는 낮게
        let c;
        if (bus) c = rel < .3 ? pick(K.bus, hc) : rel < 1.3 ? (ix % 5 === 0 ? K.steel[2] : hc < .2 ? -1 : pick(K.glass, hc)) : rel < 1.55 ? K.busStripe : rel < H - .3 ? pick(K.bus, hc) : K.rubber;   // 지붕(바닥에 닿음)·창 줄·띠·아래 몸통·바닥 판
        else c = rel < .45 ? (hc < .3 ? K.glass[1] : pick(K.rust, hc)) : rel < H - .25 ? pick(K.rust, hc) : K.rubber;
        if (c >= 0 && hc < .07) c = shadeC(c, .7);                                              // 찌그러짐·그을음
        if (c >= 0) g.set(ix, base + r, iz, c);
      }
      // 바퀴 (위로)
      const wheel = bus ? [.12, .26, .78, .9] : [.15, .8];
      if (wheel.some(w => Math.abs(u - w) < (bus ? .05 : .08))) for (const iz of [0, 1, g.d - 2, g.d - 1]) for (let r = 0; r < 3; r++) g.set(ix, base + Math.round(H / s) + r, iz, r === 2 && iz % 2 ? K.steel[2] : K.rubber);
    }
  }, { bottom: false });
}
// 휜 가로등 (꺾여서 머리가 늘어짐) — 전구는 빛남 + 불빛
function streetLamp(ctx, [x, z, dir]) {
  const y = ctx.Y(x), s = .1;
  V(ctx.c.near, s, x - .6, y, z - .6, 2.4, 4, 1.2, g => {
    box(g, 6, 0, 5, 7, 2, 7, K.steel[2]);                            // 받침
    box(g, 6, 0, 6, 7, 26, 6, K.rust[1]);                            // 기둥
    line(g, 6, 26, 6, 13, 33, 6 + dir * 3, K.rust[0], 0);           // 꺾인 윗부분
    line(g, 13, 33, 6 + dir * 3, 18, 28, 6 + dir * 4, K.rust[0], 0);
    box(g, 16, 25, 5 + dir * 4, 20, 27, 7 + dir * 4, K.steel[2]);   // 등갓
  }, { bottom: false });
  V(ctx.c.glow, .1, x + 1.05, y + 2.4, z - .1 + dir * .4, .3, .1, .2, g => box(g, 0, 0, 0, g.w - 1, 0, g.d - 1, 0xffc070));
  ctx.lamps.push({ x: x + 1.2, y: y + 2.4, z: z + .4 });
}
// 불타는 드럼통 (녹슨 통 + 위험 띠) — 불꽃은 CavernScene이 인스턴스로
function fireBarrel(ctx, [x, z], y = ctx.Y(x), ch = ctx.c.near) {
  V(ch, .1, x - .32, y, z - .32, .64, .92, .64, g => cyl(g, 'y', 3.2, 3.2, 3.1, 0, 8, (ix, iy) => (iy === 3 || iy === 4 ? K.stripe[0] : iy === 8 ? K.rubber : pick(K.rust, hv(ix, iy, x)))), { bottom: false });
  ctx.fires.push({ x, y: y + .95, z });
  ctx.lamps.push({ x, y: y + 1.6, z: z + .8, fire: true });
}

// ---------------------------------------------------------------- ② 화물 승강로: 잘린 마천루 층 (open = 열린 면 쪽: 1 = +x로 열림(왼쪽 벽), −1 = −x로 열림(오른쪽 벽))
// 승강로 장식은 높이 띠(D.office.band m)마다 따로 묶음 → 카메라 높이 근처 띠만 그림 (40 m 승강로 전체를 매 프레임 그리지 않게)
function band(ctx, y) { const B = D.office.band, k = Math.floor(y / B); let b = ctx.bands.get(k); if (!b) ctx.bands.set(k, b = { y0: k * B, y1: k * B + B, c: new Chunks(64) }); return b.c; }
function officeWall(ctx, x0, y0, y1, open, z0) {
  const O = D.office, s = O.s, w = O.depth, z1 = C.frontZ, fh = O.fh, nF = Math.floor((y1 - y0) / fh + .01);
  const EDGE = open > 0 ? PX : NX, BACK = open > 0 ? PX : NX;
  for (let fi = 0; fi <= nF; fi++) {
    const fy = y0 + fi * fh, top = Math.min(fh, y1 - fy), ch = band(ctx, fy + 1), mb = ch.mb(x0, x0 + w, z0);
    const Q = (f, x, y, z, sx, sy, sz, c) => { const v = rgb(c); mb.quad(f, x, y, z, sx, sy, sz, v, v, 0, null); };
    // 큰 면은 사각형으로 (복셀보다 훨씬 가벼움): 층 슬래브(열린 면은 들쭉날쭉) · 뒤 벽(벽지·얼룩·핏자국) · 오른쪽 벽은 앞 바깥 창
    for (let zc = z0; zc < z1 - 1e-3; zc += 1) {
      const dz = Math.min(1, z1 - zc), jag = Math.max(0, hv(fi, Math.floor(zc * 1.3), 1) * .9 - .2), len = w - jag, sx = open > 0 ? x0 : x0 + jag;
      Q(TOP, sx, fy, zc, len, .45, dz, hv(zc, fi, 2) < .12 ? K.concreteD : hv(zc, fi, 3) < .5 ? 0x5a554e : 0x625c54);
      Q(EDGE, sx, fy, zc, len, .45, dz, (fi + Math.floor(zc)) & 1 ? K.concreteD : K.concrete[2]);
      if (fi === nF || top < .6) continue;
      const bx = open > 0 ? x0 : x0 + w - .3;
      Q(BACK, bx, fy + .45, zc, .3, top - .45, dz, hv(zc, fi, 5) < .07 ? K.blood : hv(zc, fi, 6) < .15 ? shadeC(pick(K.wallpaper, hv(zc, fi, 7)), .75) : pick(K.wallpaper, hv(zc, fi, 8)));
    }
    if (fi === nF || top < .6) continue;
    if (open < 0) for (let u = 0; u < w - 1e-3; u += 1.5) {   // 앞 바깥 창 (창틀 + 유리, 깨진 칸은 비어 안이 보임)
      const uw = Math.min(1.5, w - u);
      Q(PZ, x0 + u, fy + .45, z1 - .25, uw, .45, .25, K.concreteD); Q(PZ, x0 + u, fy + fh - .5, z1 - .25, uw, .5, .25, K.concreteD); Q(PZ, x0 + u, fy + .9, z1 - .25, .2, fh - 1.4, .25, K.steel[2]);
      if (hv(u, fi, 9) > .4) Q(PZ, x0 + u + .2, fy + .9, z1 - .3, uw - .2, fh - 1.4, .25, pick(K.glass, hv(fi, u, 4)));
    }
    // 가구는 상자 사각형(보이는 면만: 위·앞·승강로 쪽 옆): 기둥·책상·모니터(화면)·서류·의자·서류장·형광등 · 무너진 층은 잔해 · 벽시계
    //  u = 열린 면에서 안쪽 깊이, lz = 칸(2.6 m) 안 z, r = 슬래브 위 높이
    const SIDE = open > 0 ? PX : NX, fb = fy + .45, broken = hv(fi, 9, open) < .22;
    const B = (u0, u1, z0b, z1b, r0, r1, c, cs = null) => {
      const x = open > 0 ? x0 + w - u1 : x0 + u0, sx = u1 - u0, sy = r1 - r0, sz = z1b - z0b, y = fb + r0;
      Q(TOP, x, y, z0b, sx, sy, sz, shadeC(c, 1.08)); Q(PZ, x, y, z0b, sx, sy, sz, c); Q(SIDE, x, y, z0b, sx, sy, sz, cs ?? shadeC(c, .85));
    };
    for (let zc = z0 + .5; zc < z1 - .5; zc += 4) B(0, .5, zc, zc + .5, 0, top - .45, K.concrete[1]);                   // 기둥
    for (let slot = 0; z0 + slot * 2.6 + 1.9 < z1 - .3; slot++) {
      const zs = z0 + slot * 2.6, hs = hv(fi, slot, open + 3);
      if (broken) { for (let k = 0; k < 3; k++) { const uu = hv(fi, slot, k) * 2.5, zz = zs + hv(slot, fi, k) * 2, hh2 = .15 + hv(k, slot, fi) * .4; B(uu, uu + .4 + hh2, zz, zz + .5, 0, hh2, pick(K.concrete, hv(k, fi, slot))); } continue; }   // 무너진 층: 잔해
      B(1, 2.3, zs + .3, zs + 1.9, .7, .82, K.desk);                                                                  // 책상 상판
      B(1.05, 2.25, zs + .32, zs + .45, 0, .7, shadeC(K.desk, .8)); B(1.05, 2.25, zs + 1.75, zs + 1.88, 0, .7, shadeC(K.desk, .8));   // 책상 옆판
      if (hs > .25) B(1.6, 2, zs + .8, zs + 1.4, .82, 1.3, K.monitor, hs > .8 ? K.rubber : K.screen);                  // 모니터 (화면은 승강로 쪽)
      if (hs < .6) B(1.1, 1.45, zs + .85, zs + 1.55, .82, .86, 0x9a9284);                                             // 서류
      if (hs > .3) { B(.3, .9, zs + .8, zs + 1.3, .32, .45, K.chair); B(.3, .42, zs + .8, zs + 1.3, .45, 1.0, K.chair); }   // 의자
      if (hs > .5) B(2.6, 3.15, zs + 2, zs + 2.5, 0, 1.3, K.steel[1]);                                                 // 서류장
      if (top > 3.2) B(1, 2.5, zs + .9, zs + 1.7, 2.9, 3.0, K.fluoro);                                                // 형광등
    }
    if (fi % 3 === 1 && top > 3) {   // 벽시계 (뒤 벽)
      const cz = z0 + 3.9 + (fi % 2) * 2.6, ux = w - .32;
      B(ux - .05, ux, cz - .35, cz + .35, 1.6, 2.3, K.steel[2], 0xc8c2b0); B(ux - .07, ux - .05, cz - .03, cz + .03, 1.95, 2.2, K.rubber, K.rubber); B(ux - .07, ux - .05, cz, cz + .2, 1.92, 1.98, K.rubber, K.rubber);
    }
    if (hv(fi, 5, open + 7) < .3) { const bx = open > 0 ? x0 + w - 1.2 : x0 + 1.2, bz = z0 + .8 + hv(fi, 6, open) * 2.5; fireBarrel(ctx, [bx, bz], fy + .45, ch); }   // 불타는 드럼통 (열린 면 가까이)
  }
}
// 승강로 뒤 철골 틀 (3 m마다 가로 I빔 · 기둥 · X자 가새 · 늘어진 전선) — 사이로 먼 풍경이 보임 (3 m 칸마다 높이 띠로)
function shaftFrame(ctx, Lf) {
  const Dd = Lf.def, y0 = Dd.bottom - 1, y1 = Dd.top + 7, z = Dd.band[0] - 1.8, W = Lf.b - Lf.a;
  for (let by = y0, bay = 0; by < y1 - 1e-3; by += 3, bay++) {
    const bh = Math.min(3, y1 - by), mb = band(ctx, by + 1.5).mb(Lf.a, Lf.b, z);
    const Bx = (x, y, zz, sx, sy, sz, c) => { const v = rgb(c), t = rgb(shadeC(c, 1.1)), sd = rgb(shadeC(c, .8)); mb.quad(PZ, x, y, zz, sx, sy, sz, v, v, 0, null); mb.quad(TOP, x, y, zz, sx, sy, sz, t, t, 0, null); mb.quad(PX, x, y, zz, sx, sy, sz, sd, sd, 0, null); mb.quad(NX, x, y, zz, sx, sy, sz, sd, sd, 0, null); };
    if (bay % 2 === 0) for (let x = Lf.a; x < Lf.b - 1e-3; x += 1) Bx(x, by, z, Math.min(1, Lf.b - x), .5, .5, (Math.floor(x) & 1) ? K.stripe[0] : K.stripe[1]);   // 가로 I빔 (번갈아 경고 띠)
    else Bx(Lf.a, by, z, W, .5, .5, K.steel[1]);
    for (const cx of [Lf.a, Lf.a + W / 2 - .25, Lf.b - .5]) Bx(cx, by + .5, z, .5, bh - .5, .5, K.steel[2]);              // 기둥
    for (const side of [0, 1]) {                                                                                           // X자 가새 (계단처럼, 군데군데 끊김)
      if (hv(bay, side, 3) < .25 || bh < 3) continue;
      const xa = Lf.a + .5 + side * W / 2, span = W / 2 - .75;
      for (let k = 0; k < 5; k++) { const t = k / 5, xx = xa + (bay % 2 ? t : 1 - t - .2) * span; Bx(xx, by + .5 + k * .5, z + .15, span / 5 + .1, .5, .25, K.steel[0]); }
    }
    for (let i = 0; i < 3; i++) {   // 늘어진 전선 셋
      const cx = Lf.a + 2 + i * 4.6 + hv(i, Lf.a, 1) * 1.5 + Math.sin(by * .25 + i * 2) * .5;
      Bx(cx, by, z + .7, .15, bh, .15, K.rubber);
    }
  }
}
// ---------------------------------------------------------------- ④ 낭떠러지 · 웅덩이
// 바닥에 칠한 화살표 (▶, 닳아서 군데군데 벗겨짐) — 납작한 사각형(걷는 길 안)
function arrow(ctx, [x, zc]) {
  const y = ctx.Y(x) + .012, mb = ctx.c.near.mb(x - .1, x + 2.2, -1), col = rgb(shadeC(K.stripe[0], .92));
  for (let i = 0; i < 18; i++) for (let j = -6; j <= 6; j++) {
    const u = i * .125, v = j * .125, inShaft = u < 1.25 && Math.abs(v) < .26, inHead = u >= 1.25 && Math.abs(v) <= (2.25 - u) * .8;
    if (!(inShaft || inHead) || hv(x + u, v, zc) < .18) continue;
    mb.quad(TOP, x + u, y - .01, zc + v, .125, .01, .125, col, col, 0, null);
  }
}
// 뒤 고가도로 (부서진 상판 + 교각 + 방호벽 + 버려진 차)
function overpass(ctx) {
  const O = D.overpass, y = ctx.Y(O.x0) + O.h, s = .25;
  V(ctx.c.near, s, O.x0, y - 12, O.z - 4, O.x1 - O.x0, 13.6, 4, g => {
    const top = g.h - 7;
    for (let ix = 0; ix < g.w; ix++) {
      const wx = O.x0 + ix * s, endCut = wx > O.x1 - 4 ? (wx - (O.x1 - 4)) * 1.3 : 0;       // 오른쪽 끝은 부서져 처짐
      for (let iz = 0; iz < g.d; iz++) {
        const sag = Math.round(endCut + (hv(wx, iz, 1) < .2 && endCut ? 1 : 0));
        for (let iy = top - 3 - sag; iy <= top - sag; iy++) g.set(ix, iy, iz, iy === top - sag ? pick(K.asphalt, hv(wx, iz, 2)) : pick(K.concrete, hv(iy, wx, iz)));
        if (iz >= g.d - 2 && !(hv(wx, 3, 3) < .25)) for (let iy = top - sag + 1; iy <= top - sag + 3; iy++) g.set(ix, iy, iz, K.concrete[3]);   // 앞 방호벽 (군데군데 깨짐)
        if (iz === 0 && hv(wx, 7, 1) < .08) for (let iy = top - sag - 6; iy < top - 3 - sag; iy++) g.set(ix, iy, iz, K.rust[1]);                  // 늘어진 철근
      }
      if ((wx - O.x0) % 8 < 1.2 && wx < O.x1 - 5) for (let iz = 4; iz < 12; iz++) for (let iy = 0; iy < top - 3; iy++) g.set(ix, iy, iz, iy % 8 === 0 ? K.concreteD : pick(K.concrete, hv(ix, iy, iz)));   // 교각
    }
    // 버려진 차 (상판 위)
    const cx = Math.round(g.w * .45);
    for (let ix = cx; ix < cx + 12; ix++) for (let iz = 3; iz < 10; iz++) for (let iy = top + 1; iy < top + (ix > cx + 3 && ix < cx + 9 ? 6 : 4); iy++) g.set(ix, iy, iz, iy > top + 3 && iz > 4 && iz < 9 ? K.glass[1] : pick(K.rust, hv(ix, iy, iz)));
  }, { bottom: false });
}
// 젖은 물가 바위 (웅덩이 뒤 끝)
function shore(ctx) {
  const P = C.pool, y = ctx.Y(P.a + 1) + P.depth - .3;
  for (let i = 0; i < D.shore; i++) {
    const x = P.a + 1 + i * (P.b - P.a - 2) / D.shore + hv(i, 1, 1) * 1.2, w = 1.2 + hv(i, 2, 2) * 1.8, h = .4 + hv(i, 3, 3) * 1.1;
    V(ctx.c.near, .25, x, y, C.backZ, w, h, 1.6, g => {
      for (let ix = 0; ix < g.w; ix++) for (let iz = 0; iz < g.d; iz++) { const top = Math.floor(g.h * (.5 + hv(ix + x, iz, 4) * .5) * (1 - Math.abs(ix / g.w - .5))); for (let iy = 0; iy <= top; iy++) g.set(ix, iy, iz, iy < 2 ? shadeC(pick(K.rock, hv(ix, iy, iz + x)), .55) : shadeC(pick(K.rock, hv(iz, ix, iy + x)), .78)); }
    }, { bottom: false });
  }
}
// 폭포 물줄기 판 (암벽 기둥 앞, 세로 줄무늬 · 군데군데 끊김) — 떨어지는 입자는 CavernScene
function fallSheet(ctx) {
  const Wf = C.waterfall, y = ctx.Y(Wf.x) + C.pool.depth, H = Wf.top + 2;
  V(ctx.c.glow, .25, Wf.x - .2, y, Wf.z - .55, Wf.w + .4, H, .5, g => {   // [cvart r2] 빛 계산 없는 청크 → 어두운 동굴에서도 흰 물줄기가 또렷 (2차 컨셉)
    for (let ix = 0; ix < g.w; ix++) { const edge = ix < 2 || ix >= g.w - 2; for (let iy = 0; iy < g.h; iy++) { const h = hv(ix, Math.floor(iy / 3), 3); if (edge && h < .5) continue; const b = h < .35 ? 0x76848c : h < .7 ? 0x909ea6 : 0xaebcc2; g.set(ix, iy, 1, edge ? 0x66727a : b); if (h < .2) g.set(ix, iy, 0, 0x7a8890); } }   // 차가운 물빛 (화면 색 보정이 따뜻해서)
  }, { bottom: false });
}
// 반쯤 잠긴 차 (앞 끝, 낮게) · 반쯤 잠긴 기울어진 빌딩 (뒤)
function sunkCar(ctx, [x, z]) {
  const y = ctx.Y(x);
  V(ctx.c.near, .25, x, y - .1, z, 2.8, 1.25, 1.5, g => {
    for (let ix = 0; ix < g.w; ix++) for (let iz = 0; iz < g.d; iz++) { const cab = ix > 2 && ix < 8; for (let iy = 0; iy < (cab ? 5 : 3); iy++) g.set(ix, iy, iz, iy >= 3 ? (iz > 0 && iz < g.d - 1 && ix > 3 && ix < 7 ? K.glass[1] : K.rust[1]) : hv(ix, iy, iz) < .2 ? 0x4e5a3a : pick(K.rust, hv(iz, ix, iy))); }   // 녹 + 물이끼
  }, { bottom: false });
}
function sunkTower(ctx, [x, z, w, h, deg]) {
  const y = ctx.Y(x) - .5, a = deg * Math.PI / 180, s = .5, sx = Math.sin(a);
  V(ctx.c.near, s, x - h * .3, y, z - 2, w + h * .6, h, 2.5, g => {
    for (let iy = 0; iy < g.h; iy++) {
      const off = Math.round((iy * s * -sx) / s) + Math.round(h * .3 / s);
      for (let ix = 0; ix < w / s; ix++) {
        const top = iy > g.h - 3 && hv(ix, iy, x) < .5; if (top) continue;
        const fu = (iy * s) % 1.8, col = fu < .4 ? K.concreteD : ix % 3 === 1 ? (hv(ix, iy, 2) < .2 ? K.rockD : K.window) : pick(K.tower, hv(ix, iy, 6));
        for (let iz = 0; iz < g.d; iz++) g.set(ix + off, iy, iz, iz === g.d - 1 ? col : K.rockD);
      }
    }
  }, { bottom: false });
}
// 떠다니는 시체 (엎드려 둥둥 — 웅덩이에서 CavernScene이 흔들며 그림)
export function corpseMesh(r) {
  const s = .1, g = grid(18, 4, 9), mb = new MeshBuilder();
  box(g, 4, 0, 2, 11, 2, 6, (ix, iy, iz) => (hv(ix, iy, iz) < .25 ? K.blood : 0x4a4a52));   // 몸통 (젖은 셔츠, 피)
  box(g, 12, 0, 3, 15, 2, 5, 0x6a4a3a); box(g, 12, 3, 3, 15, 3, 5, 0x2a2420);               // 머리 (뒤통수 머리카락)
  box(g, 0, 0, 3, 3, 1, 4, 0x3a3a44); box(g, 0, 0, 5, 3, 1, 6, 0x3a3a44);                   // 다리
  box(g, 9, 0, 0, 11, 1, 1, 0x8a6a56); box(g, 9, 0, 7, 12, 1, 8, 0x8a6a56);                 // 팔 (벌어짐)
  emitGrid(mb, g, s, -.9, 0, -.45, { cull: false });
  return mb.build(r);
}

// [cvart r2] 떠다니는 널빤지 (웅덩이 위 둥둥 — CavernScene이 흔들며 그림)
export function plankMesh(r) {
  const g = grid(16, 1, 4), mb = new MeshBuilder();
  box(g, 0, 0, 0, 15, 0, 3, (ix, iy, iz) => (iz === 3 && ix % 5 === 2 ? K.rubber : pick(K.wood, hv(ix, iz, 3))));   // 나뭇결 + 못 자국
  emitGrid(mb, g, .125, -1, 0, -.25, { cull: false });
  return mb.build(r);
}

// ---------------------------------------------------------------- ⑤⑥ 지붕 잡동사니
function roofThing(ctx, [kind, x, z]) {
  const y = ctx.Y(x);
  if (kind === 'ac') V(ctx.c.near, .125, x, y, z, 1.5, 1.1, 1.1, g => {
    box(g, 0, 0, 0, g.w - 1, g.h - 1, g.d - 1, (ix, iy, iz) => (iz === g.d - 1 && iy > 1 && iy < g.h - 2 && ix > 1 && ix < g.w - 2 ? (iy % 2 ? K.steel[2] : K.rubber) : pick(K.steel, hv(ix, iy, iz + x))));
    cyl(g, 'y', g.w / 2, g.d / 2, 3.2, g.h - 1, g.h - 1, (ix, iy, iz) => ((ix + iz) % 2 ? K.rubber : K.steel[2]));   // 위 환풍기 망
  }, { bottom: false });
  else if (kind === 'tank') V(ctx.c.near, .125, x, y, z, 2, 3.6, 2, g => {
    for (const [lx, lz] of [[2, 2], [13, 2], [2, 13], [13, 13]]) box(g, lx, 0, lz, lx + 1, 11, lz + 1, K.rust[1]);   // 다리
    box(g, 1, 11, 1, 14, 12, 14, K.steel[2]);
    cyl(g, 'y', 8, 8, 7.2, 13, 24, (ix, iy) => (iy % 4 === 0 ? K.rust[1] : pick(K.wood, hv(ix, iy, x))));           // 나무 물탱크 + 쇠띠
    for (let k = 0; k < 4; k++) cyl(g, 'y', 8, 8, 6.5 - k * 1.7, 25 + k, 25 + k, K.rust[0]);                       // 원뿔 뚜껑
  }, { bottom: false });
  else V(ctx.c.near, .125, x, y, z, 1.2, 1.6, .8, g => {
    box(g, 1, 0, 2, 3, 9, 4, K.rust[0]); box(g, 1, 9, 2, 8, 11, 4, K.rust[0]); box(g, 0, 11, 1, 4, 12, 5, K.steel[2]);   // ㄱ자 배관 + 버섯 뚜껑
    box(g, 6, 0, 2, 8, 9, 4, K.rust[2]); box(g, 5, 12, 1, 9, 12, 5, K.steel[1]);
  }, { bottom: false });
}

// ---------------------------------------------------------------- ⑦ 둥지
function goldHeap(ctx, [x, z, w, h]) {
  const y = ctx.Y(x), s = .25;
  V(ctx.c.near, s, x - w / 2, y, z - w * .3, w, h, w * .6, g => {
    const cx = g.w / 2, cz = g.d / 2;
    for (let ix = 0; ix < g.w; ix++) for (let iz = 0; iz < g.d; iz++) {
      const rr = ((ix + .5 - cx) / cx) ** 2 + ((iz + .5 - cz) / cz) ** 2; if (rr > 1) continue;
      const top = Math.floor(g.h * Math.sqrt(1 - rr) * (.72 + hv(ix, iz, x) * .3));
      for (let iy = 0; iy < top; iy++) g.set(ix, iy, iz, hv(ix, iy, iz + x) < .06 ? (hv(iz, iy, ix) < .5 ? pick(K.bone, hv(ix, 1, iz)) : K.rockD) : pick(K.gold, hv(iz, ix, iy + x)));   // 금화 속 뼈 조각
    }
  }, { bottom: false });
  // 반짝이는 금화 (빛남)
  V(ctx.c.glow, .125, x - w / 2, y + .1, z - w * .3, w, h, w * .6, g => {
    const cx = g.w / 2, cz = g.d / 2;
    for (let i = 0; i < w * 5; i++) {
      const ix = Math.floor(hv(i, x, 1) * g.w), iz = Math.floor(hv(x, i, 2) * g.d), rr = ((ix + .5 - cx) / cx) ** 2 + ((iz + .5 - cz) / cz) ** 2; if (rr > .95) continue;
      g.set(ix, Math.max(0, Math.floor(g.h * Math.sqrt(1 - rr) * .72) - 1), iz, K.gold[2]);
    }
  });
}
// 녹은 황금 웅덩이 (빛나는 납작한 원 — 가장자리는 식어 어두운 금)
function goldPool(ctx, [x, z, r]) {
  const y = ctx.Y(x) + .015, mbG = ctx.c.glow.mb(x - r, x + r, z - r), mbN = ctx.c.near.mb(x - r, x + r, z - r);
  for (let i = -r; i < r; i += .125) for (let j = -r; j < r; j += .125) {
    const d = Math.hypot(i, j * 1.2) / r + (vnoise((x + i) * 2, (z + j) * 2, 3) - .5) * .35; if (d > 1) continue;
    if (d > .78) { const c = rgb(K.gold[1]); mbN.quad(TOP, x + i, y - .01, z + j, .125, .01, .125, c, c, 0, null); }
    else { const c = rgb(d < .4 ? 0xf0d070 : K.gold[2]); mbG.quad(TOP, x + i, y - .01, z + j, .125, .01, .125, c, c, 0, null); }
  }
}
// 바닥의 황금 금 (빛나는 갈라진 줄 — 납작)
function goldCracks(ctx, ns) {
  for (let k = 0; k < D.nest.cracks; k++) {
    let x = ns.a + 2 + hv(k, 1, 1) * (ns.b - ns.a - 4), z = -3 + hv(k, 2, 2) * 8, ang = hv(k, 3, 3) * 6.28;
    const y = ctx.Y(x) + .012, mb = ctx.c.glow.mb(x - 3, x + 3, z - 3), c = rgb(K.gold[2]);
    for (let i = 0; i < 44; i++) {
      ang += (hv(k, i, 4) - .5) * .8; x += Math.cos(ang) * .09; z += Math.sin(ang) * .09;
      if (z < -3.6 || z > 6.5) break;
      mb.quad(TOP, x, y - .01, z, .1, .01, .1, c, c, 0, null);
    }
  }
}
// 거대 해골 (눈구멍·콧구멍·이빨·아래턱, 반쯤 묻힘)
function giantSkull(ctx, [x, z]) {
  const y = ctx.Y(x) - .4, s = .25;
  V(ctx.c.near, s, x - 1.8, y, z - 1.6, 3.6, 3.4, 3.2, g => {
    const cx = g.w / 2, cy = g.h * .58, cz = g.d / 2;
    for (let ix = 0; ix < g.w; ix++) for (let iy = 0; iy < g.h; iy++) for (let iz = 0; iz < g.d; iz++) {
      const dx = (ix + .5 - cx) / cx, dy = (iy + .5 - cy) / (g.h * .42), dz = (iz + .5 - cz) / cz;
      const cran = dx * dx + dy * dy + dz * dz < 1 && iy > g.h * .3;
      const jaw = iy <= g.h * .32 && Math.abs(dx) < .7 && dz > -.2 && dz < 1;
      if (!cran && !jaw) continue;
      const front = iz >= g.d - 3;
      if (front && Math.abs(Math.abs(dx) - .38) < .2 && iy > g.h * .5 && iy < g.h * .72) continue;          // 눈구멍
      if (front && Math.abs(dx) < .1 && iy > g.h * .38 && iy < g.h * .5) continue;                         // 콧구멍
      let c = pick(K.bone, hv(ix, iy, iz)); if (hv(iz, ix, iy) < .08) c = K.boneD;
      if (front && iy > g.h * .26 && iy < g.h * .38) c = ix % 2 ? K.bone[2] : K.boneD;                       // 이빨
      if (iy > g.h * .26 && iy < g.h * .33 && !front) continue;                                             // 입 벌어짐
      g.set(ix, iy, iz, c);
    }
  }, { bottom: false });
}
// 갈비뼈 (뒤에서 활처럼 솟음) · 등뼈
function ribcage(ctx, [x, z]) {
  const y = ctx.Y(x), s = .25;
  V(ctx.c.near, s, x - 3, y, z - 1.5, 6.5, 4, 3, g => {
    for (let ix = 0; ix < g.w; ix++) for (let iy = 0; iy < 2; iy++) for (let iz = 5; iz < 7; iz++) g.set(ix, iy, iz, (ix % 3 === 0) ? K.boneD : pick(K.bone, hv(ix, iy, iz)));   // 등뼈
    for (let k = 0; k < 5; k++) {   // 갈비뼈: 앞에서 보이게 x-y 평면의 활 (등뼈에서 솟아 휘어 내려옴), 앞뒤로 조금씩 엇갈림
      const cx = 4 + k * 4.4, H = (g.h - 2) * (1 - Math.abs(k - 2) * .1), R = 2.6, pz = 3 + (k % 2) * 4;
      for (let t = 0; t <= 50; t++) { const a = t / 50 * Math.PI, px = Math.round(cx + Math.cos(a) * R), py = Math.round(Math.sin(a) * H); if (hv(k, t, 5) < .04) continue; g.set(px, py, pz, pick(K.bone, hv(k, t, 1))); g.set(px, py, pz + 1, K.boneD); }
    }
  }, { bottom: false });
}
// 거대한 뼈 손 (앞 끝에 낮게 누움, 손가락은 −x로)
function boneHand(ctx, [x, z]) {
  const y = ctx.Y(x), s = .125;
  V(ctx.c.near, s, x - 2.6, y, z - .6, 3.6, .6, 1.8, g => {
    box(g, 20, 0, 2, 28, 2, 12, (ix, iy, iz) => pick(K.bone, hv(ix, iy, iz)));     // 손바닥뼈
    box(g, 26, 0, 4, 28, 3, 10, (ix, iy, iz) => (hv(ix, iy, iz) < .3 ? K.boneD : pick(K.bone, hv(iz, iy, ix))));
    for (let f = 0; f < 4; f++) { const fz = 2 + f * 3, L = 18 - Math.abs(f - 1.5) * 3; for (let i = 0; i < L; i++) { const ix = 20 - i, iy = i > L - 4 ? 0 : 1; g.set(ix, iy, fz, (i % 6 === 5) ? K.boneD : pick(K.bone, hv(i, f, 3))); g.set(ix, 0, fz, K.boneD); g.set(ix, iy, fz + 1, pick(K.bone, hv(f, i, 4))); } }   // 손가락 넷 (마디)
    for (let i = 0; i < 9; i++) { g.set(22 - i, 1, 13 + Math.floor(i / 3), K.bone[0]); g.set(22 - i, 0, 13 + Math.floor(i / 3), K.boneD); }   // 엄지
  }, { bottom: false });
}
// 사람 해골 (바닥에 납작하게 흩어짐)
function skeleton(ctx, [x, z], k) {
  const y = ctx.Y(x), s = .08, rot = hv(k, 1, 1) < .5;
  V(ctx.c.near, s, x - .8, y, z - .5, 1.6, .16, 1, g => {
    const P = (ix, iz, c) => (rot ? g.set(g.w - 1 - ix, 0, iz, c) : g.set(ix, 0, iz, c));
    for (let ix = 2; ix < 5; ix++) for (let iz = 4; iz < 7; iz++) { P(ix, iz, K.bone[2]); if (ix === 3 && iz !== 5) g.set(rot ? g.w - 1 - ix : ix, 1, iz, K.boneD); }   // 두개골
    for (let ix = 5; ix < 12; ix++) P(ix, 5, K.bone[1]);                                                  // 등뼈
    for (let ix = 6; ix < 10; ix += 1) { P(ix, 3, K.bone[0]); P(ix, 7, K.bone[0]); }                      // 갈비
    for (let i = 0; i < 6; i++) { P(12 + i, 4 - (i >> 1), K.bone[0]); P(12 + i, 6 + (i >> 1), K.bone[0]); P(6 + (i >> 1), 2 - (i >> 2), K.bone[1]); P(7 + i, 9 - (i >> 2), K.bone[1]); }   // 다리·팔
    if (hv(k, 2, 2) < .6) for (let i = 0; i < 5; i++) P(9 + i, 1 + (i & 1), K.blood);                   // 피
  }, { bottom: false });
}

// ---------------------------------------------------------------- 모두 붙이기 (cavern.js buildBackdrop이 부름)
//  ctx: { c: { near, glow } 청크, Y(x) 고정 바닥 높이, path, lifts, lamps(불빛), fires(불꽃 자리), bands(승강로 높이 띠 → 청크) }
export function buildCavernDress(ctx) {
  const { path, lifts } = ctx, seg = k => path.find(s => s.kind === k);
  // 열린 뒤 끝 턱
  for (let x = -14; x < C.L + 14; x += 1) { const s = path.find(p => x + .5 >= p.a && x + .5 < p.b) ?? (x < 0 ? path[0] : path[path.length - 1]); if (isOpen(s.kind, x + .5)) edgeLip(ctx, x); }
  // ① 경사로: 뒤집힌 버스·차, 휜 가로등, 불타는 드럼통
  for (const [x, z, len] of D.bus) wreck(ctx, x, z, len, 'bus');
  for (const [x, z, len] of D.cars) wreck(ctx, x, z, len, 'car');
  buildCavernWrecks(ctx);   // [cvwreck] 거리·턱·상가·중이층·둑·지붕·둥지의 부서진 차 (터지지 않음)
  for (const l of D.streetLamps) streetLamp(ctx, l);
  for (const f of D.fireBarrels) fireBarrel(ctx, f);
  // ② 화물 승강로: 양옆 잘린 마천루 층 + 뒤 철골 틀 (둥지 리프트는 철골 틀만)
  for (const Lf of lifts) {
    shaftFrame(ctx, Lf);
    if (!Lf.def.combat) continue;
    const Dd = Lf.def, z0 = Dd.band[0] - 1.8;
    officeWall(ctx, Lf.a - D.office.depth, Dd.bottom - .6, Dd.top - .02, 1, z0);
    buildStrata(y => band(ctx, y));   // [cvstrata] 오른쪽 = 세상이 무너진 단면 절벽 (위 = 최근 → 아래 = 처음, 예전 오른쪽 잘린 사무실 층 자리)
    { const S = C.strata, x0 = S.x[0], zl = S.zF + .6;   // 단면 절벽 불빛: 지하철 객차 안 불씨 · 용의 굴 속 금빛
      ctx.lamps.push({ x: x0 + 9, y: S.layers[1] + 2.4, z: zl, fire: true }, { x: x0 + S.bore[0], y: S.bore[1] - 1.5, z: zl, gold: true }); }
  }
  // ④ 낭떠러지 화살표 · 뒤 고가도로 · 물가 · 잠긴 차·빌딩
  for (const a of D.arrows) arrow(ctx, a);
  overpass(ctx); shore(ctx); fallSheet(ctx);
  for (const c of D.sunkCar) sunkCar(ctx, c);
  for (const t of D.sunkTower) sunkTower(ctx, t);
  // ⑤⑥ 지붕
  for (const r of D.roof) roofThing(ctx, r);
  // ⑦ 둥지
  const N = D.nest, ns = seg('nest');
  for (const h of N.gold) goldHeap(ctx, h);
  for (const p of N.pools) goldPool(ctx, p);
  goldCracks(ctx, ns); giantSkull(ctx, N.skull); ribcage(ctx, N.ribs); boneHand(ctx, N.hand);
  N.bones.forEach((b, k) => skeleton(ctx, b, k));
}
// 발톱 자국 (둥지 오른쪽 암벽 — cavern.js rockWall이 색을 칠할 때 물어봄): 비스듬한 홈 넷 [x 중심]
export function clawAt(wx, wy, y0) {
  for (const cx of D.nest.claws) {
    const u = wx - cx, v = wy - y0 - 3;
    if (Math.abs(u) > 3 || v < -1 || v > 7) continue;
    for (let k = 0; k < 3; k++) { const d = Math.abs((u - k * 1.3 + 1.3) - v * .5); if (d < .5 && v > k * .5 - 1 && v < 7 - k * .6) return d < .16 ? 2 : 1; }   // 굵은 홈 셋
  }
  return 0;
}
