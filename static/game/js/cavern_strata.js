// [cvstrata] 화물 승강로 오른쪽 단면 절벽 (판정 없음 — 그림만)
//  사용자 2026-12-05 (승강로 장면 스크린샷) "이런 장면은 세상이 어떻게 파괴되었는지 보여주기 좋은 장소 같다"
//  엘리베이터가 40 m를 내려가는 동안 오른쪽 절벽 단면이 위(최근)에서 아래(처음)로 지나감:
//   ① 지표 잔해 — 아스팔트·짓눌린 차·하수관·전선·뼈 ② 지하철 — 터널 속 탈선한 객차 ③ 납작하게 포개진 빌딩 층(가구·피·철근)
//   ④ 블록 쇼크 — 모든 것이 1 m 블록으로 굳은 층, 달아나다 블록이 된 사람들 ⑤ 용이 파고든 굴 — 녹아 유리가 된 테두리·발톱 자국·금 비늘·흘러내린 금
//   ⑥ 뼈와 금 — 맨 아래, 둥지로 이어지는 금맥
//  높이 띠(band) 청크로 만들어 카메라 근처만 그림. 수치 config.js CAVERN.strata
import { CAVERN as C } from './config.js';
import { hash3 } from './voxel.js';
import { grid, vnoise, shadeC, mixC } from './env.js';

const K = C.color, S = C.strata;
const pick = (arr, h) => arr[Math.floor(h * arr.length) % arr.length];
const H = (a, b, c) => hash3(Math.floor(a), Math.floor(b), Math.floor(c));

// 경계선을 조금 물결치게
const edge = (y0, u, k) => y0 + (vnoise(u * .25, k, 5) - .5) * .9;

// 달아나던 사람 실루엣 (u0 = 발 가운데, dir 방향, sc 크기) → 그 자리의 색 또는 -1 · 0.4 m 칸으로 굳어 있음
function figureAt(u, y, [u0, dir, sc = 1], yb) {
  const q = .4, cu = (Math.floor(u / q) + .5) * q, cy = (Math.floor(y / q) + .5) * q;
  const lx = (cu - u0) * dir / sc, ly = (cy - yb) / sc;
  if (ly < 0 || ly > 1.95) return -1;
  if (ly > 1.45 && Math.hypot(lx - .15, ly - 1.65) < .3) return S.skin[0];                     // 머리 (앞으로 숙임)
  if (ly > .85 && ly <= 1.5 && lx > -.25 && lx < .3) return pick(S.cloth, H(u0 * 7, 1, sc * 9));   // 몸통
  if (ly > 1.05 && ly < 1.35 && ((lx > .25 && lx < .75) || (lx < -.2 && lx > -.6))) return S.skin[1];   // 팔 (앞뒤로 휘두름)
  if (ly <= .85 && ((Math.abs(lx - (.3 - ly * .35)) < .18) || Math.abs(lx - (-.25 + ly * .2)) < .18)) return shadeC(pick(S.cloth, H(u0 * 3, 2, 1)), .8);   // 다리 (달리는 자세)
  return -1;
}

// 절벽 앞면 한 점: [색, 들어감(복셀 수 — 0 = 가장 앞)] (u = x − 절벽 왼쪽 끝)
function paint(u, y, hv) {
  const L = S.layers, s = S.s;
  const rock = () => { const b = Math.floor(y * 1.1 + vnoise(u * .2, 0, 4) * 2.5); return [hv < .06 ? K.rockD : K.rock[((b % 5) + 5) % 5], 2]; };
  // ① 지표 잔해
  if (y > edge(L[0], u, 1)) {
    if (y > S.y[0] - .35) return [hv < .3 ? K.asphalt[1] : K.asphalt[0], 1];                          // 아스팔트 (윗면)
    if (y > S.y[0] - .7) return [hv < .5 ? K.gravel : K.concrete[2], 1];
    for (const [pu, py, r] of S.pipes) { const d = Math.hypot(u - pu, y - py); if (d < r - .15) return [0x161412, 6]; if (d < r) return [pick(K.rust, hv), 0]; }   // 하수관 단면
    const [ca, cb, cy0, cy1] = S.car;
    for (const [wu] of [[ca + .7], [cb - .7]]) if (Math.hypot(u - wu, y - cy0) < .32) return [K.rubber, 0];   // 짓눌린 차 바퀴
    if (u > ca && u < cb && y > cy0 && y < cy1 - Math.abs(u - (ca + cb) / 2) * .12) {               // 짓눌린 차 (납작)
      if (y > cy1 - .55 && y < cy1 - .35 && u > ca + .6 && u < cb - .6) return [pick(S.glass, hv), 1];
      return [hv < .1 ? K.blood : S.paint[0], 0];
    }
    if (Math.abs(y - (-7.2 + Math.sin(u * .7) * .18)) < .08 || Math.abs(y - (-7.6 + Math.sin(u * .5 + 2) * .14)) < .07) return [K.rubber, 0];   // 끊긴 전선
    if (hv < .05) return [pick(K.bone, hv * 20), 0];
    return [hv < .4 ? K.concrete[1] : hv < .7 ? K.gravel : pick(S.soil, hv), 2];
  }
  // ② 지하철 터널 (옆에서 본 단면: 긴 방 + 탈선한 객차)
  if (y > edge(L[1], u, 2)) {
    const t0 = L[1] + .4, t1 = L[0] - .7;
    if (y < t0 || y > t1 || u < .6 || u > S.x[1] - S.x[0] - .6) return [hv < .3 ? K.concreteD : K.concrete[0], 0];   // 터널 콘크리트 테두리
    const [ta, tb, ty0, ty1] = S.train, tilt = (u - (ta + tb) / 2) * .07, crushed = u > tb - 1.2 && y > ty1 - (u - (tb - 1.2)) * 1.4 + tilt;
    if (u > ta && u < tb && y > ty0 + tilt && y < ty1 + tilt && !crushed) {                       // 객차 (오른쪽 앞머리는 찌그러짐)
      const yy = y - tilt;
      if (yy < ty0 + .35) return [K.rubber, 1];                                                    // 대차
      if (yy > ty0 + 1.3 && yy < ty0 + 1.55) return [S.trainStripe, 0];                            // 띠
      if (yy > ty0 + 1.85 && yy < ty1 - .35) {
        const wu = (u - ta) % 1.5;
        if (wu > .25 && wu < 1.25) {                                                               // 창: 어둡고, 몇은 피 묻음 · 사람 그림자
          if (H(u - wu, 7, 3) < .25 && Math.abs(wu - .75) < .18 && yy < ty1 - .6) return [S.skin[1], 2];
          return [H(u - wu, 5, 1) < .3 && hv < .5 ? K.blood : pick(S.glass, hv), 3];
        }
      }
      if ((u - ta) % 4.5 < .12) return [shadeC(S.train[1], .75), 0];                               // 객차 이음매
      return [pick(S.train, hv), 0];
    }
    if (y < t0 + .3) return [(Math.floor(u * 2) & 1) ? S.soil[0] : K.wood[0], 2];                  // 침목·자갈
    if (y < t0 + .42) return [K.steel[1], 1];                                                      // 레일
    if (y > t1 - .3 && (u % 3) < .5) return [0xa89c78, 5];                                         // 꺼진 천장 등
    if ((u % 6.3) > 1.2 && (u % 6.3) < 2.0 && y > t0 + 1.4 && y < t0 + 2.3) return [(u % 6.3) < 1.6 && y > t0 + 1.8 ? 0x8a3a2c : 0xa89a80, 5];   // 바랜 대피 포스터
    if (hv < .03) return [K.blood, 6];
    return [(Math.floor(u * 4) + Math.floor(y * 4)) & 1 ? S.tileWall[0] : S.tileWall[1], 6];        // 타일 벽 (깊숙이)
  }
  // ③ 납작하게 포개진 빌딩 층
  if (y > edge(L[2], u, 3)) {
    const f = ((y - L[2] + Math.sin(u * .35 + Math.floor((y - L[2]) / .8)) * .12) % .8 + .8) % .8;
    if (f < .26) return [hv < .08 ? pick(K.rust, hv * 12) : hv < .25 ? K.concreteD : K.concrete[2], 0];   // 눌린 슬래브 (철근 점)
    if (hv < .12) return [K.blood, 2];
    if (hv < .2) return [pick(S.skin, hv * 9), 1];
    return [hv < .45 ? K.desk : hv < .6 ? pick(K.wallpaper, hv) : hv < .75 ? pick(S.cloth, hv) : K.steel[0], 2];
  }
  // ④ 블록 쇼크: 모든 것이 1 m 블록으로 굳음 (+ 달아나다 굳은 사람들)
  if (y > edge(L[3], u, 4)) {
    const yb = L[3] + .5;
    for (const fg of S.figures) { const c = figureAt(u, y, fg, yb); if (c >= 0) return [c, 0]; }
    const fu = u - Math.floor(u), fy = y - Math.floor(y), bu = Math.floor(u), by = Math.floor(y), hb = H(bu, by, 11);
    if (fu < .1 || fy < .1) return [H(bu, by, 12) < .12 ? S.seamGold : S.seam, 4];                 // 블록 사이 틈 (군데군데 바랜 금빛)
    const col = hb < .3 ? pick(K.rock, hb * 3) : hb < .5 ? pick(K.concrete, hb) : hb < .65 ? pick(S.paint, hb * 7) : hb < .8 ? pick(S.cloth, hb * 5) : hb < .88 ? K.wood[1] : pick(K.tower, hb);
    return [col, Math.floor(H(bu, by, 13) * 3)];                                                   // 블록마다 조금씩 튀어나옴
  }
  // ⑤ 용이 파고든 굴
  if (y > edge(L[4], u, 5)) {
    const [bu, by, r, rim] = S.bore, d = Math.hypot(u - bu, y - by);
    if (d < r) return [hv < .03 ? K.gold[2] : y < by - r + .5 && hv < .4 ? K.gold[1] : 0x141210, 8];   // 굴 안 (깊고 어둡고 바닥엔 금 찌꺼기)
    if (d < r + rim) return [pick(S.glass, hv), 0];                                                 // 녹아 유리가 된 테두리
    for (const [a0, b0, a1, b1] of S.claws) for (let k = 0; k < 3; k++) {                            // 발톱 자국 셋
      const ax = a0 + k * .9, bx = a1 + k * .9, t = Math.max(0, Math.min(1, ((u - ax) * (bx - ax) + (y - b0) * (b1 - b0)) / ((bx - ax) ** 2 + (b1 - b0) ** 2)));
      const dd = Math.hypot(u - (ax + (bx - ax) * t), y - (b0 + (b1 - b0) * t));
      if (dd < .22) return [dd < .08 ? K.gold[1] : K.rockD, 4];
    }
    if (H(u * 2.5, y * 2.5, 21) < .025) return [K.gold[0], 0];                                       // 박힌 금 비늘 조각
    if (y < by - r && Math.abs(((u * 1.7) % 1.9) - .9) < .1 && y > by - r - 2.5 + H(Math.floor(u * 1.7 / 1.9), 3, 3) * 1.5) return [K.gold[1], 0];   // 흘러내린 금
    const [c] = rock(); return [shadeC(c, .8), 2];
  }
  // ⑥ 뼈와 금
  if (Math.abs(vnoise(u * .5, y * .8, 31) - .5) < .035) return [K.gold[2], 0];                        // 금맥
  if (vnoise(u * 3, y * 3, 33) > .64) return [pick(K.bone, hv), 0];                                  // 뼈 무더기
  if (hv < .05) return [K.gold[0], 1];                                                                // 금화
  if (hv < .08) return [K.boneD, 3];                                                                  // 눈구멍·빈틈
  return [pick(S.soil, hv), 2];
}

// band(y) → 그 높이 띠의 Chunks (cavern_dress.js)
export function buildStrata(band) {
  const s = S.s, D = Math.round(S.depth / s), z0 = S.zF - D * s, CH = S.chunk;
  const yLo = S.lintel[1];
  for (let x0 = S.x[0]; x0 < S.x[1] - 1e-6; x0 += CH)
    for (let y0 = yLo; y0 < S.y[0] - 1e-6; y0 += CH) {
      const w = Math.round(Math.min(CH, S.x[1] - x0) / s), h = Math.round(Math.min(CH, S.y[0] - y0) / s), g = grid(w, h, D);
      // 1) 칸마다 앞면 깊이·색 → 2) 이웃 칸의 가장 깊은 앞면까지만 채움 (절벽 속을 8 m 꽉 채우면 4 m 덩어리 경계마다 안 보이는 윗면이 수천 장 — 가벼운 화면 프레임 45 → 27이던 원인)
      const F = new Int16Array(w * h).fill(-1), Cc = new Array(w * h);
      let any = false;
      for (let ix = 0; ix < w; ix++) for (let iy = 0; iy < h; iy++) {
        const wx = x0 + (ix + .5) * s, wy = y0 + (iy + .5) * s, u = wx - S.x[0], hv = hash3(Math.floor(wx / s), Math.floor(wy / s), 77);
        if (wy < (u < S.lintel[0] ? yLo : S.y[1] - (vnoise(u * .6, 0, 41) - .5) * .8)) continue;   // 아래 끝 (철문 위 상인방은 더 내려옴, 나머지는 울퉁불퉁)
        any = true;
        let [col, rec] = paint(u, wy, hv);
        rec = Math.min(D - 1, rec + (rec ? Math.floor(vnoise(u * .9, wy * .9, 9) * 1.6) : 0));       // 거친 면
        F[ix * h + iy] = D - 1 - rec; Cc[ix * h + iy] = col;
      }
      for (let ix = 0; ix < w; ix++) for (let iy = 0; iy < h; iy++) {
        const front = F[ix * h + iy]; if (front < 0) continue;
        let back = front;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const jx = ix + dx, jy = iy + dy; if (jx >= 0 && jx < w && jy >= 0 && jy < h && F[jx * h + jy] >= 0) back = Math.min(back, F[jx * h + jy]); }
        if (ix === 0 || iy === 0 || ix === w - 1 || iy === h - 1) back -= 8;   // 덩어리 가장자리: 옆 덩어리 이웃을 모르니 넉넉히
        back = Math.max(0, back - 1);
        for (let iz = back; iz <= front; iz++) g.set(ix, iy, iz, iz === front ? Cc[ix * h + iy] : K.rockD);
      }
      if (any) band(y0 + CH / 2).add(g, s, x0, y0, z0, { seed: (x0 * 13 + y0 * 7) | 0, bottom: false });
    }
}
