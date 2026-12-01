// 육포 공장(챕터 3) 층 이동 기반 + 구조물 모양 (무기방 '층 시험장' = F 키)
// 지금 엔진은 x마다 바닥이 하나라서, 층은 'x 구간마다 다른 바닥 높이(elev)'로 표현함:
//   1F(높이 0) → 경사 컨베이어(걸어 올라감) → 2F(높이 FACTORY.floorH) … 카메라는 각도 그대로 높이만 따라감
// 컨베이어 바닥(belt): 위에 선 모두를 한쪽으로 밂 · 꼬챙이 구덩이(spikes): 떨어지면 바닥 꼬챙이에 꿰뚫림
// 모양(2단계): 녹슨 철판·때 낀 콘크리트 바닥, 진짜 컨베이어(고무 바탕 + 흐르는 쇠 살 + 틀·롤러·다리), 꼬챙이 빽빽한 구덩이,
//   뒤쪽 타일·골함석 벽 + 철골 기둥·배관·중이층 통로(캣워크)·계단·승강기 통로·노란 철망 작업등.
//   장식 소품(철망 울타리·가시철사·고기 갈고리·뼈 등)은 factory_props.js 몫 — 걷는 길(LANE)과 그 뒤 z -6 까지는 비워 둠
// 수치·색은 config.js FACTORY
import { FACTORY } from './config.js';
import { FACES, MeshBuilder, hexToRgb, hash3, VoxGrid } from './voxel.js';
import { Chunks, vnoise, mixC, shadeC } from './env.js';

// 시험장 배치 (x: m). floors = 평평한 층, ramps = 경사 컨베이어(from → to 높이), pits = 꼬챙이 구덩이, belts = 바닥 컨베이어
export function factoryTestLayout() {
  const H = FACTORY.floorH;
  return {
    L: 66,
    floors: [{ a: -14, b: 18, y: 0 }, { a: 30, b: 82, y: H }],
    ramps: [{ a: 18, b: 30, from: 0, to: H, v: FACTORY.rampBelt }],
    pits: [{ a: 36, b: 38.5 }],
    belts: [{ a: 38.5, b: 56, z0: -1, z1: 3, v: -FACTORY.floorBelt }],   // 왼쪽 끝이 꼬챙이 구덩이: 실려 온 시체 조각이 떨어져 꽂힘
  };
}

// 바닥 높이 함수 (층 + 경사로를 이어 붙임)
export function makeElev(lay) {
  return x => {
    for (const r of lay.ramps) if (x >= r.a && x < r.b) return r.from + (r.to - r.from) * (x - r.a) / (r.b - r.a);
    for (const f of lay.floors) if (x >= f.a && x < f.b) return f.y;
    return x < 0 ? lay.floors[0].y : lay.floors[lay.floors.length - 1].y;
  };
}

// ---------------- 모양 만들기 도구 ----------------
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const hh = (x, y, z) => hash3(Math.floor(x * 10), Math.floor(y * 10), Math.floor(z * 10));   // 0.1 m 칸 해시 (0~1)

// 월드 좌표로 칠하는 복셀 덩어리: x를 tile m씩 잘라 그리드 여러 개로 (청크마다 따로 합쳐 화면 밖은 안 그림)
class VoxWorld {
  constructor(s, x0, x1, y0, y1, z0, z1, tile = 8) {
    this.s = s; this.Y = y0; this.Z = z0; this.tiles = [];
    for (let tx = x0; tx < x1 - 1e-6; tx += tile) {
      const te = Math.min(x1, tx + tile);
      this.tiles.push({ X: tx, x1: te, g: new VoxGrid(Math.round((te - tx) / s), Math.round((y1 - y0) / s), Math.round((z1 - z0) / s)) });
    }
  }
  // [x0,x1)×[y0,y1)×[z0,z1) 안에 중심이 든 복셀을 칠함. col: 정수 색 또는 (x,y,z 월드 중심)→색 (-2 = 건너뜀, -1 = 지움)
  fill(x0, y0, z0, x1, y1, z1, col) {
    const s = this.s, f = typeof col === 'function', ix = (a, o) => Math.ceil((a - o) / s - .5 - 1e-6);
    for (const t of this.tiles) {
      if (x1 <= t.X || x0 >= t.x1) continue;
      const g = t.g, i0 = Math.max(0, ix(x0, t.X)), i1 = Math.min(g.w, ix(x1, t.X)), j0 = Math.max(0, ix(y0, this.Y)), j1 = Math.min(g.h, ix(y1, this.Y)), k0 = Math.max(0, ix(z0, this.Z)), k1 = Math.min(g.d, ix(z1, this.Z));
      for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
        const c = f ? col(t.X + (i + .5) * s, this.Y + (j + .5) * s, this.Z + (k + .5) * s) : col;
        if (c !== -2) g.data[i + g.w * (j + g.h * k)] = c;
      }
    }
  }
  // z축 원기둥 (롤러 뚜껑·바퀴), x축 원기둥 (배관)
  cylZ(cx, cy, r, z0, z1, col) { this.fill(cx - r, cy - r, z0, cx + r, cy + r, z1, (x, y, z) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r ? (typeof col === 'function' ? col(x, y, z) : col) : -2); }
  cylX(x0, x1, cy, cz, r, col) { this.fill(x0, cy - r, cz - r, x1, cy + r, cz + r, (x, y, z) => (y - cy) ** 2 + (z - cz) ** 2 <= r * r ? (typeof col === 'function' ? col(x, y, z) : col) : -2); }
  // xy 평면의 굵은 선 (가새·계단 옆판·손잡이)
  line(x0, y0, x1, y1, z0, z1, th, col) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (this.s * .5)));
    for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; this.fill(x - th, y - th, z0, x + th, y + th, z1, col); }
  }
  emit(ch, opt) { for (const t of this.tiles) if (t.g.data.some(v => v >= 0)) ch.add(t.g, this.s, t.X, this.Y, this.Z, opt); }
}

// 사각형 직접 붙이기 (기울어진 컨베이어 면). 꼭짓점 순서는 voxel.js FACES와 같은 감김
function rquad(mb, a, b, c, d, n, col) {
  const base = mb.n;
  for (const p of [a, b, c, d]) { mb.pos.push(p[0], p[1], p[2]); mb.nrm.push(n[0], n[1], n[2]); mb.col.push(col[0], col[1], col[2]); mb.col2.push(col[0], col[1], col[2]); mb.strip.push(0); }
  mb.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  mb.n += 4;
}
// 상자 (카메라에서 안 보이는 아랫면·뒷면은 뺌)
function boxQ(mb, x0, y0, z0, x1, y1, z1, col, top = col) {
  for (const f of FACES) {
    if (f.n[1] === -1 || f.n[2] === -1) continue;
    mb.quad(f, x0, y0, z0, x1 - x0, y1 - y0, z1 - z0, f.n[1] === 1 ? top : col);
  }
}
const topQ = (mb, x0, z0, x1, z1, y, col) => mb.quad(FACES[2], x0, y, z0, x1 - x0, 0, z1 - z0, col);
const frontQ = (mb, x0, y0, x1, y1, z, col) => mb.quad(FACES[4], x0, y0, z - 1, x1 - x0, y1 - y0, 1, col);   // +z 면 (FACES[4]는 z+sz 위치)
const RGB = (c, k = 1) => { const v = hexToRgb(c); return [v[0] * k, v[1] * k, v[2] * k]; };

// ---------------- 구조물 메시 ----------------
// 돌려줌: mesh(바닥·컨베이어 바탕·꼬챙이 — 핏자국이 묻는 지형), belts(흐르는 쇠 살), near(뒤 벽·철골·틀 청크 목록),
//        glow(작업등 전구 — 빛을 받지 않고 빛남), lamps(작업등 불빛 위치)
export function buildFactoryMesh(r, lay, elev) {
  const P = FACTORY.color, mb = new MeshBuilder(), glow = new MeshBuilder(), lamps = [];
  const Z0 = -8, Z1 = 7;                     // 바닥이 보이는 깊이 (뒤 벽 앞 z -8 ~ 화면 앞 z 7)
  const RZ0 = -4.2, RZ1 = 7;                 // 경사 컨베이어 폭 (예전 판정 그대로)
  const PZ0 = -6.2;                          // 꼬챙이 구덩이가 보이는 뒤쪽 끝 (그 뒤는 바닥 — 철골 기둥이 섬)
  const X0 = Math.min(...lay.floors.map(f => f.a)) - 4, X1 = Math.max(...lay.floors.map(f => f.b)) + 4;
  const pitAt = x => lay.pits.find(p => x >= p.a && x < p.b);
  const rampAt = x => lay.ramps.find(rp => x >= rp.a && x < rp.b);
  const beltIn = (x, z) => lay.belts.some(b => x >= b.a && x < b.b && z >= b.z0 && z < b.z1 + 1);
  const base = x => { const rp = rampAt(x); return rp ? Math.min(rp.from, rp.to) : elev(x); };   // 그 자리 '층' 바닥 (경사로 밑은 낮은 층)
  const raised = x => base(x) > 0.01;
  const near = new Chunks(8);

  // ---- 1) 바닥: 1층 = 때 낀 콘크리트 판 + 피 배수로·배수구 / 2층 = 리벳 박은 녹슨 철판 ----
  const grates = [];
  for (let x = X0 + 3; x < X1 - 2; x += 5.5) {
    const gx = Math.round(x * 2) / 2, gz = (Math.round(x) & 1) ? .5 : 2.5;
    if (!pitAt(gx - .5) && !pitAt(gx + 1.5) && !rampAt(gx) && !rampAt(gx + 1) && !beltIn(gx, gz) && !beltIn(gx + 1, gz + .75)) grates.push({ x: gx, z: gz });
  }
  const nearGrate = (x, z) => { let d = 9; for (const g of grates) d = Math.min(d, Math.hypot(x - (g.x + .5), (z - (g.z + .37)) * 1.3)); return d; };
  const floorCol = (x, z, y) => {
    const steel = y > 0.01;
    const n = vnoise(x * .35, z * .35, steel ? 11 : 3), n2 = vnoise(x * 1.4, z * 1.4, 5);
    let c;
    if (steel) {
      const px = Math.floor(x / 1.5), pz = Math.floor((z + 8) / 1.5), tone = hash3(px, 31, pz);
      c = mixC(P.deck, P.deckRust, clamp01(n * 1.3 - .45 + tone * .35));
      if (((Math.floor(x * 4) + Math.floor(z * 4)) & 1)) c = shadeC(c, .93);               // 미끄럼 방지 무늬
    } else {
      c = mixC(P.concrete, P.grime, clamp01(n * 1.2 - .25 + n2 * .25));
    }
    if (z < -5) c = mixC(c, P.grime, clamp01((-5 - z) * .25));                            // 벽 밑은 때가 쌓여 어두움
    if (z >= -4.15 && z < -3.75) c = (Math.floor(x * 4) & 1) ? P.gutter : shadeC(P.frame, .8);   // 피 배수로 (쇠창살 덮개)
    const gd = nearGrate(x, z);                                                            // 배수구 둘레·배수로엔 마른 피
    const bl = vnoise(x * .8, z * .8, 21);
    const stain = clamp01((1.6 - gd) * .45 * bl * 1.6) + (z >= -4.4 && z < -3.5 ? bl * .55 : 0) + clamp01((bl - .8) * 3) * (z > -5 ? .7 : 0);
    if (stain > .05) c = mixC(c, P.dried, clamp01(stain));
    return RGB(c, .95 + hh(x, y, z) * .1);
  };
  const cell = .25;
  for (const f of [...lay.floors, ...lay.ramps.map(rp => ({ a: rp.a, b: rp.b, y: Math.min(rp.from, rp.to), under: true }))]) {
    const fa = f === lay.floors[0] ? X0 : f.a + (f.y > .01 && !f.under ? .2 : 0), fb = f === lay.floors[lay.floors.length - 1] ? X1 : f.b;
    const zEnd = f.y > .01 ? 6.8 : Z1;                                                      // 높은 층 앞 끝 0.2 m는 철골 테두리(복셀)가 덮음
    for (let x = fa; x < fb - 1e-6; x += cell) {
      const pit = pitAt(x + cell / 2);
      for (let z = Z0; z < zEnd - 1e-6; z += cell) {
        if (pit && z + cell / 2 >= PZ0) continue;
        if (!f.under && beltIn(x + cell / 2, z + cell / 2)) continue;                       // 바닥 컨베이어 자리는 아래에서 따로
        topQ(mb, x, z, x + cell, Math.min(zEnd, z + cell), f.y, floorCol(x + cell / 2, z + cell / 2, f.y));
      }
    }
    if (f.y <= .01) frontQ(mb, fa, f.y - 1.2, fb, f.y, Z1, RGB(P.grime));                     // 1층 앞 단면
    // 판 이음 (1층 1.5 m 콘크리트 판 / 2층 1.5 m 철판) + 2층 리벳
    const seam = RGB(f.y > .01 ? P.seam : P.joint);
    for (let x = Math.ceil(fa / 1.5) * 1.5; x < fb; x += 1.5) for (let z = Z0; z < zEnd; z += 1.5) {
      if (pitAt(x) || pitAt(x + .1) || (!f.under && (beltIn(x, z) || beltIn(x, z + 1.5)))) continue;
      const z1 = Math.min(zEnd, z + 1.5);
      if (pitAt(x + 1.5) && z + .75 > PZ0) continue;
      topQ(mb, x - .025, z, x + .025, z1, f.y + .004, seam);
      topQ(mb, x, z - .025, Math.min(fb, x + 1.5), z + .025, f.y + .004, seam);
      if (f.y > .01 && !f.under) for (const [dx, dz] of [[.12, .12], [1.38, .12], [.12, 1.38], [1.38, 1.38], [.75, .12], [.12, .75]]) {
        const rx = x + dx, rz = z + dz;
        if (rx >= fb || rz >= zEnd || pitAt(rx) || beltIn(rx, rz)) continue;
        boxQ(mb, rx - .035, f.y, rz - .035, rx + .035, f.y + .025, rz + .035, RGB(P.rivet, .9 + hh(rx, 1, rz) * .2));
      }
    }
  }
  // 배수구 (철창 사이로 시꺼먼 구멍)
  for (const g of grates) {
    const y = elev(g.x) + .006;
    topQ(mb, g.x - .06, g.z - .06, g.x + 1.06, g.z + .81, y, RGB(P.frame, .85));
    topQ(mb, g.x, g.z, g.x + 1, g.z + .75, y + .002, RGB(P.dark));
    for (let x = g.x + .04; x < g.x + .98; x += .14) topQ(mb, x, g.z, x + .06, g.z + .75, y + .004, RGB(P.roller, .7));
  }

  // ---- 2) 경사 컨베이어: 고무 바탕(매끈한 경사면) + 구분 띠 / 흐르는 쇠 살은 belts / 틀·난간·다리·롤러는 복셀 ----
  const belts = [];
  const lanesZ = [[RZ0, -.55], [-.35, 3.25], [3.45, RZ1]];
  for (const rp of lay.ramps) {
    const k = (rp.to - rp.from) / (rp.b - rp.a), y = x => rp.from + k * (x - rp.a), nrm = (() => { const l = Math.hypot(k, 1); return [-k / l, 1 / l, 0]; })();
    const slope = (x0, x1, z0, z1, dy, col) => rquad(mb, [x0, y(x0) + dy, z0], [x0, y(x0) + dy, z1], [x1, y(x1) + dy, z1], [x1, y(x1) + dy, z0], nrm, col);
    for (let x = rp.a; x < rp.b - 1e-6; x += 1) slope(x, Math.min(rp.b, x + 1), RZ0, RZ1, .02, RGB(P.belt, .9 + hh(x, 2, 0) * .2));
    for (const [z0, z1] of [[-.55, -.35], [3.25, 3.45]]) slope(rp.a, rp.b, z0, z1, .06, RGB(P.frame, 1.05));   // 벨트 사이 쇠 띠
    // 흐르는 쇠 살 (0.5 m 간격 → 1 m 주기로 밀어 그려도 이음매 없음)
    const lb = new MeshBuilder();
    for (let x = rp.a + .25; x < rp.b - 1.25; x += .5) {
      const hi = RGB((Math.round(x * 2) & 1) ? P.slatHi : P.slat);
      for (const [z0, z1] of lanesZ) {
        rquad(lb, [x, y(x) + .07, z0], [x, y(x) + .07, z1], [x + .34, y(x + .34) + .07, z1], [x + .34, y(x + .34) + .07, z0], nrm, hi);
        rquad(lb, [x, y(x) + .02, z0], [x, y(x) + .02, z1], [x, y(x) + .07, z1], [x, y(x) + .07, z0], [-1, 0, 0], RGB(P.slat, .6));   // 살 앞턱
      }
    }
    belts.push({ mesh: lb.build(r), v: rp.v, slope: k });
  }

  // ---- 3) 바닥 컨베이어: 고무 바탕 + 낮은 옆 틀(경고 줄무늬·볼트) + 양 끝 롤러 / 흐르는 쇠 살 ----
  for (const bt of lay.belts) {
    const y = elev(bt.a + .5), z0 = bt.z0, z1 = bt.z1 + 1;
    topQ(mb, bt.a, z0, bt.b, z1, y + .03, RGB(P.belt));
    for (const [fz0, fz1] of [[z0 - .25, z0], [z1, z1 + .25]]) {
      for (let x = bt.a; x < bt.b - 1e-6; x += .25) {
        const stripe = (Math.floor((x - bt.a) / .25) & 1) ? P.haz : P.hazDark;
        boxQ(mb, x, y, fz0, Math.min(bt.b, x + .25), y + .09, fz1, RGB(P.frame), RGB(stripe, .95));
      }
      for (let x = bt.a + .4; x < bt.b; x += .8) boxQ(mb, x - .04, y + .09, (fz0 + fz1) / 2 - .04, x + .04, y + .12, (fz0 + fz1) / 2 + .04, RGB(P.bolt));
    }
    // 양 끝 롤러 (구덩이 쪽은 구덩이 위로 살짝 튀어나옴: 실려 온 조각이 떨어지는 자리)
    for (const [x0, x1] of [[bt.a - .18, bt.a + .2], [bt.b - .2, bt.b + .18]]) {
      boxQ(mb, x0, y - .25, z0 - .05, x1, y + .065, z1 + .05, RGB(P.roller), RGB(P.roller, 1.15));
      for (let z = z0 + .3; z < z1; z += .6) topQ(mb, x0, z, x1, z + .05, y + .067, RGB(P.frame, .7));   // 롤러 홈
    }
    const lb = new MeshBuilder();
    for (let x = bt.a + .1; x < bt.b - 1.1; x += .5) {
      const c = RGB((Math.round(x * 2) & 1) ? P.slatHi : P.slat);
      boxQ(lb, x, y + .03, z0 + .02, x + .34, y + .075, z1 - .02, RGB(P.slat, .7), c);
    }
    belts.push({ mesh: lb.build(r), v: bt.v, slope: 0 });
  }

  // ---- 4) 꼬챙이 구덩이: 피 고인 바닥 + 녹슬고 끝이 피에 젖은 꼬챙이 숲 + 가장자리 경고 줄무늬 ----
  for (const p of lay.pits) {
    const top = elev(p.a), sy = top - FACTORY.spikeDepth;
    for (let x = p.a; x < p.b - 1e-6; x += .25) for (let z = PZ0; z < Z1 - 1e-6; z += .25) {
      const v = vnoise(x * 1.1, z * 1.1, 41);
      topQ(mb, x, z, Math.min(p.b, x + .25), z + .25, sy, RGB(mixC(P.pit, P.spikeBlood, clamp01(v * 1.2 - .3)), .85 + hh(x, 3, z) * .2));
    }
    // 꼬챙이: 끝 높이 ≈ 받침 + 1.0 m (꿰뚫린 몸이 걸리는 높이, game.impale), 몇 개는 더 길게
    const seg = [[0, .3, .1], [.3, .55, .078], [.55, .75, .056], [.75, .9, .034], [.9, 1, .016]];
    for (let x = p.a + .2; x < p.b - .1; x += .33) for (let z = PZ0 + .18; z < Z1 - .05; z += .36) {
      const h1 = hh(x, 7, z), h2 = hh(z, 9, x);
      const px = x + (h1 - .5) * .12, pz = z + (h2 - .5) * .12;
      const H = h1 > .88 ? 1.35 + h2 * .35 : .92 + h2 * .22, red = .55 + h1 * .15;   // 피 묻은 높이 비율
      for (const [t0, t1, w] of seg) {
        const c = t1 <= .25 ? P.spikeRust : t0 >= red ? (t0 >= .8 ? P.spikeTip : P.spikeBlood) : P.spike;
        const k = .85 + hh(px, t0, pz) * .25;
        boxQ(mb, px - w, sy + t0 * H, pz - w, px + w, sy + t1 * H, pz + w, RGB(c, k), RGB(c, k * 1.1));
      }
      if (h2 > .7) boxQ(mb, px - .03, sy + (red - .2) * H, pz + .04, px + .03, sy + red * H, pz + .065, RGB(P.spikeBlood));   // 흘러내린 피
    }
    // 가장자리 경고 줄무늬 (사선)
    for (const [ex0, ex1] of [[p.a - .4, p.a], [p.b, p.b + .4]]) for (let x = ex0; x < ex1 - 1e-6; x += .1) for (let z = PZ0 - .4; z < 6.8 - 1e-6; z += .1) {
      if (beltIn(x + .05, z + .05)) continue;
      const s = Math.floor((x + z) * 10 / 2.5) & 1;
      topQ(mb, x, z, x + .1, z + .1, top + .006, RGB(s ? P.haz : P.hazDark, .9 + hh(x, 4, z) * .15));
    }
    for (let x = p.a - .4; x < p.b + .4 - 1e-6; x += .1) {   // 뒤쪽 가장자리도 줄무늬
      const s = Math.floor((x + PZ0) * 10 / 2.5) & 1;
      topQ(mb, x, PZ0 - .4, x + .1, PZ0, top + .006, RGB(s ? P.haz : P.hazDark, .9 + hh(x, 5, 0) * .15));
    }
  }

  // ---- 5) 복셀 구조물 (0.1 m): 경사 컨베이어 틀·난간·다리·롤러, 구덩이 벽 ----
  const steelC = (base, x, y, z) => mixC(base, P.frameRust, clamp01(vnoise(x * 1.5, y * 1.5 + z, 13) * 1.4 - .55));
  for (const rp of lay.ramps) {
    const k = (rp.to - rp.from) / (rp.b - rp.a), y = x => rp.from + k * (x - rp.a);
    const W = new VoxWorld(.1, rp.a - .6, rp.b + .2, -.2, Math.max(rp.from, rp.to) + 1.4, RZ0 - .8, RZ1 + .7, 4);
    // 옆 틀 (C형강): 위 줄 경고 줄무늬, 가운데 볼트 줄
    for (const [z0, z1] of [[RZ0 - .45, RZ0], [RZ1, RZ1 + .4]]) {
      W.fill(rp.a, -.2, z0, rp.b, Math.max(rp.from, rp.to) + .3, z1, (x, yy, z) => {
        const t = yy - y(x);
        if (t > .16 || t < -.55) return -2;
        if (t > .06) return (Math.floor((x + yy) / .3) & 1) ? P.haz : P.hazDark;
        if (t < -.47) return shadeC(P.frame, .75);
        if (Math.abs(t + .2) < .05 && (Math.round(x * 10) % 5 === 0)) return P.bolt;
        return steelC(P.frame, x, yy, z);
      });
      // 난간: 기둥 1.5 m 간격 + 위·가운데 손잡이 (녹슨 쇠, 위 손잡이는 경고 줄무늬)
      const rz0 = z0 + (z1 - z0) / 2 - .1, rz1 = rz0 + .2;
      for (let x = rp.a + .3; x < rp.b; x += 1.5) W.fill(x, y(x) + .15, rz0, x + .1, y(x) + 1.0, rz1, P.rail);
      for (let x = rp.a; x < rp.b - 1e-6; x += .1) {
        W.fill(x, y(x) + .86, rz0, x + .1, y(x) + 1.02, rz1, (Math.floor((x - rp.a) / .5) & 1) ? P.haz : P.hazDark);
        W.fill(x, y(x) + .5, rz0, x + .1, y(x) + .58, rz1, shadeC(P.rail, .9));
      }
      // 옆 롤러 뚜껑 (틀 바깥면에 1 m 간격)
      if (z1 > 0) for (let x = rp.a + .6; x < rp.b - .4; x += 1) { W.cylZ(x, y(x) - .22, .14, z1, z1 + .1, P.roller); W.fill(x - .05, y(x) - .27, z1 + .1, x + .05, y(x) - .17, z1 + .2, P.bolt); }
      // 다리 (2 m 간격) + X 가새
      for (let x = rp.a + 1; x < rp.b - .3; x += 2) {
        W.fill(x - .1, -.1, z0 + .05, x + .1, y(x) - .5, z1 - .05, (xx, yy, z) => Math.abs(xx - x) < .05 ? shadeC(P.frame, .8) : steelC(P.frame, xx, yy, z));
        W.fill(x - .2, -.1, z0, x + .2, .05, z1, shadeC(P.frame, .7));   // 발판
        const x2 = x + 2;
        if (x2 < rp.b - .3) { W.line(x, .3, x2, y(x2) - .6, z0 + .1, z0 + .25, .05, shadeC(P.frame, .85)); W.line(x, y(x) - .6, x2, .3, z0 + .1, z0 + .25, .05, shadeC(P.frame, .85)); }
      }
    }
    // 양 끝 큰 롤러 (앞 틀 바깥에 둥근 뚜껑 + 축)
    for (const [cx, cy] of [[rp.a + .3, y(rp.a) - .15], [rp.b - .3, y(rp.b) - .3]]) {
      W.cylZ(cx, cy, .3, RZ1 + .4, RZ1 + .5, P.roller);
      W.cylZ(cx, cy, .1, RZ1 + .5, RZ1 + .6, P.bolt);
    }
    W.emit(near, { jitter: .1 });
  }
  for (const p of lay.pits) {
    const top = elev(p.a), sy = top - FACTORY.spikeDepth;
    const W = new VoxWorld(.1, p.a - .2, p.b + .2, sy - .1, top + .1, PZ0 - .2, Z1 + .1, 4);
    const wallC = (x, y, z) => {
      const t = top - y, u = x + z;
      if (t < .12) return P.frame;                                                   // 위 모서리 앵글
      if (Math.abs(((u % 1) + 1) % 1 - .05) < .05) return (Math.round(y * 10) % 3 === 0) ? P.bolt : P.seam;   // 판 이음 + 리벳
      const s = hh(Math.floor(u * 10) / 10, 0, 1), len = s < .4 ? .3 + hh(u, 1, 2) * 1.9 : 0;   // 위에서 흘러내린 피 줄
      if (t < len) return t < len * .5 ? P.spikeBlood : P.dried;
      return mixC(P.pitWall, P.frameRust, clamp01(vnoise(u * 1.3, y * 1.3, 17) * 1.3 - .5));
    };
    W.fill(p.a - .1, sy, PZ0, p.a, top, Z1, wallC);       // 왼쪽 벽 (+x 면)
    W.fill(p.b, sy, PZ0, p.b + .1, top, Z1, wallC);       // 오른쪽 벽 (-x 면)
    W.fill(p.a - .1, sy, PZ0 - .1, p.b + .1, top, PZ0, wallC);   // 뒤 벽
    W.emit(near, { jitter: .1 });
  }

  // ---- 6) 높은 층 앞 테두리(철골 보) + 끝 단면 (0.2 m 복셀) ----
  const E = new VoxWorld(.2, X0, X1, -.2, Math.max(...lay.floors.map(f => f.y)) + .2, Z0 - .2, Z1 + .4);
  for (const f of lay.floors) {
    if (f.y <= .01) continue;
    const fb = f === lay.floors[lay.floors.length - 1] ? X1 : f.b;
    E.fill(f.a, f.y - .2, 6.8, fb, f.y, 7.2, (x, y, z) => (Math.floor((x + y + z) / .4) & 1) ? P.haz : P.hazDark);   // 가장자리 경고 줄무늬
    E.fill(f.a, f.y - .8, 6.8, fb, f.y - .2, 7.2, (x, y, z) => (Math.round(y * 5) === Math.round((f.y - .5) * 5) && Math.round(x * 5) % 3 === 0) ? P.bolt : steelC(P.beam, x, y, z));
    E.fill(f.a, 0, 6.0, fb, f.y - .8, 6.2, x => pitAt(x) ? -2 : P.dark);                     // 보 밑 어두운 안쪽
    for (let x = f.a + .2; x < fb; x += 4) if (!pitAt(x) && !pitAt(x + .4)) E.fill(x, 0, 6.6, x + .4, f.y - .8, 7.2, (xx, y, z) => steelC(P.frame, xx, y, z));
    // 층 끝 단면 (낮은 층에서 보이는 쪽): 위는 철골 보, 아래는 리벳 박은 철판
    E.fill(f.a, 0, Z0, f.a + .2, f.y, 7.2, (x, y, z) => f.y - y < .6 ? ((Math.round(z * 5) % 4 === 0 && f.y - y < .4 && f.y - y > .2) ? P.bolt : steelC(P.beam, x, y, z)) : ((Math.round(z * 5) % 6 === 0) ? P.seam : mixC(P.pitWall, P.frameRust, clamp01(vnoise(z, y, 3) * 1.2 - .4))));
  }
  E.emit(near, { jitter: .1 });

  // ---- 7) 뒤쪽 벽과 철골 (0.2 m 복셀): 층마다 타일 허리벽 + 골함석 벽, 철골 기둥·보, 배관, 중이층 통로, 계단, 작업등 ----
  // 층 구간 [x0, x1, 바닥 높이] (경사로 밑은 낮은 층)
  const secs = [];
  for (let x = X0; x < X1; x += .5) { const b = base(x); const s = secs[secs.length - 1]; if (s && Math.abs(s[2] - b) < .01) s[1] = x + .5; else secs.push([x, x + .5, b]); }
  const B = new VoxWorld(.2, X0, X1, -.4, 15.2, -9.6, -5.8);
  const colX = x => Math.round((x + 12) / 6) * 6 - 12;                    // 철골 기둥 자리 (6 m 간격)
  const vents = [];
  for (const [sx0, sx1, b] of secs) for (let x = sx0 + 7; x < sx1 - 2; x += 14) vents.push({ x: Math.round(x) + .5 + (Math.abs(colX(x) - x) < 1 ? 1.5 : 0), y: b + .55 });
  const wallC = (x, y, z) => {
    const b = base(x), ry = y - b;
    let c;
    const sootV = vents.find(v => Math.abs(v.x - x) < 1 && y > v.y && y < v.y + 3.2);
    if (ry < 1.6) {                                                                 // 때 낀 타일 허리벽 (0.6 m 타일)
      const gi = Math.round((x - X0) / .2), gj = Math.round(ry / .2);
      c = (gi % 3 === 0 || gj % 3 === 0) ? P.grout : P.tile;
      c = mixC(c, P.grime, clamp01((1 - ry / 1.6) * .45 + vnoise(x * .5, y * .8, 7) * .5 - .1));
      if (vnoise(x * .7, y * 1.6, 23) > .7) c = mixC(c, P.dried, .7);              // 피 묻은 손자국·튄 자국
    } else if (ry < 1.8) c = P.trim;
    else {                                                                          // 골함석: 세로 녹물 줄 + 2.4 m마다 판 이음
      const rust = vnoise(x * 1.1, y * .18, 9);
      c = mixC(P.sheet, P.sheetRust, clamp01(rust * 1.5 - .5));
      if (Math.abs(((ry - 1.8) % 2.4)) < .19) c = P.trim;
    }
    if (sootV) c = mixC(c, P.soot, clamp01(.8 - Math.abs(sootV.x - x) * .7 - (y - sootV.y) * .2));
    return c;
  };
  B.fill(X0, -.4, -9.0, X1, 15.2, -8.0, wallC);
  B.fill(X0, -.4, -8.0, X1, 15.2, -7.8, (x, y, z) => { const ry = y - base(x); return ry >= 1.8 && Math.round((x - X0) / .2) % 3 === 0 ? wallC(x, y, z) : -2; });   // 골함석 골
  for (const [sx0, sx1, b] of secs) {
    const hole = [];                                                                // 통로 바닥을 뚫는 자리 (계단·컨베이어·승강기)
    const lo = b < .01;
    // 계단 (낮은 층: 통로로 올라가는 철제 계단)
    if (lo) {
      const ax = Math.max(sx0 + 4, Math.min(sx1 - 8, 8.4)); hole.push([ax - .2, ax + 3.8]);
      for (let i = 0; i < 15; i++) B.fill(ax + i * .24, b + i * .2, -7.8, ax + i * .24 + .3, b + (i + 1) * .2, -6.6, (x, y, z) => ((Math.round(z * 5)) & 1) ? P.frame : shadeC(P.frame, .7));
      B.line(ax, b + .1, ax + 3.6, b + 3.0, -6.6, -6.4, .1, P.beam);                // 옆판
      B.line(ax, b + 1.0, ax + 3.6, b + 3.9, -6.6, -6.4, .06, P.rail);              // 손잡이
      for (let x = ax + .3; x < ax + 3.6; x += 1.2) B.fill(x, b + (x - ax) / 3.6 * 3, -6.6, x + .2, b + (x - ax) / 3.6 * 3 + 1, -6.4, P.rail);
    } else {
      // 배경 경사 컨베이어 (층에서 위 통로로) + 메시 승강기 통로
      const cx0 = sx0 + 18, cx1 = cx0 + 8;
      if (cx1 < sx1 - 12) {
        hole.push([cx0, cx1]);
        const yy = x => b + .3 + (x - cx0) / (cx1 - cx0) * 2.7;
        for (let x = cx0; x < cx1; x += .2) {
          B.fill(x, yy(x) - .4, -7.8, x + .2, yy(x), -7.2, (xx, y2, z) => yy(xx) - y2 < .15 ? ((Math.round(xx * 5) & 1) ? P.slatHi : P.slat) : steelC(P.frame, xx, y2, z));
          B.fill(x, yy(x) - .5, -7.2, x + .2, yy(x) + .2, -7.0, (xx, y2) => yy(xx) - y2 < -.05 ? ((Math.floor(xx / .4) & 1) ? P.haz : P.hazDark) : P.frame);
        }
        for (let x = cx0 + 1; x < cx1; x += 2) B.fill(x, b, -7.6, x + .2, yy(x) - .4, -7.2, P.beam);
        B.cylZ(cx0 + .2, yy(cx0) - .2, .3, -7.0, -6.8, P.roller);
      }
      const ex0 = cx1 + 6;
      if (ex0 < sx1 - 8) {
        hole.push([ex0 - .4, ex0 + 4.4]);
        for (const px of [ex0, ex0 + 3.8]) for (const [pz0, pz1] of [[-8, -7.6], [-6.8, -6.4]]) B.fill(px, b, pz0, px + .4, 15.2, pz1, (x, y, z) => (Math.floor((y - b) / 2) % 3 === 0 && Math.floor((x + y) / .4) & 1) ? P.haz : steelC(P.frame, x, y, z));
        B.fill(ex0 + .4, b, -6.6, ex0 + 3.8, 15.2, -6.4, (x, y) => { const i = Math.round(x * 5), j = Math.round(y * 5); return (y - b) % 2.5 < .2 ? P.beam : (i % 3 === 0 || j % 3 === 0) ? P.cage : -2; });   // 철망 (0.4 m 눈)
        B.fill(ex0 + .4, b, -7.8, ex0 + 3.8, b + .2, -6.6, P.dark);
        B.fill(ex0 + 1.9, b + .2, -7.4, ex0 + 2.1, 15.2, -7.2, P.bolt);                // 승강기 줄
        B.fill(ex0 + .6, b + 1.6, -7.6, ex0 + 3.6, b + 1.8, -6.8, P.frame);            // 멈춰 선 승강기 바닥
      }
    }
    const inHole = x => hole.some(([h0, h1]) => x >= h0 && x < h1);
    // 철골 기둥 (6 m) + 위 보 + 기둥 밑판
    for (let cx = colX(sx0); cx < sx1; cx += 6) {
      if (cx < sx0 - .3) continue;
      B.fill(cx - .3, b - .4, -8.0, cx + .3, 15.2, -7.4, (x, y, z) => Math.abs(x - cx) > .2 ? (Math.round(y * 5) % 3 === 0 ? P.bolt : shadeC(steelC(P.beam, x, y, z), .85)) : steelC(P.beam, x, y, z));
      B.fill(cx - .5, b, -8.0, cx + .5, b + .2, -7.2, P.beamDark);
    }
    B.fill(sx0, b + 4.4, -8.0, sx1, b + 5.0, -7.4, (x, y, z) => (y - b < 4.6 || y - b > 4.8) ? shadeC(P.beam, .8) : (Math.round(x * 5) % 3 === 0 ? P.bolt : steelC(P.beam, x, y, z)));
    // 배관 2줄 + 0.3 m 이음 고리(3 m) + 내려오는 관·밸브 손잡이 (14 m)
    B.cylX(sx0, sx1, b + 1.95, -7.6, .22, (x, y, z) => mixC(P.pipe, P.pipeRust, clamp01(vnoise(x * .6, 0, 29) * 1.4 - .4)));
    B.cylX(sx0, sx1, b + 2.5, -7.7, .14, P.pipeRust);
    for (let x = Math.ceil(sx0 / 3) * 3 + 1; x < sx1; x += 3) { B.cylX(x, x + .2, b + 1.95, -7.6, .3, P.frame); B.cylX(x + .4, x + .6, b + 2.5, -7.7, .22, P.frame); }
    for (let x = sx0 + 4; x < sx1 - 1; x += 14) {
      if (inHole(x)) continue;
      B.fill(x - .1, b, -7.5, x + .1, b + 1.95, -7.3, P.pipe);
      B.cylZ(x, b + 1.1, .32, -7.3, -7.1, (xx, y) => { const d = Math.hypot(xx - x, y - b - 1.1); return d > .2 || Math.abs(xx - x) < .1 || Math.abs(y - b - 1.1) < .1 ? P.rail : -2; });
    }
    // 환풍구 (그을음은 벽 색에서)
    for (const v of vents) if (v.x >= sx0 && v.x < sx1) {
      B.fill(v.x - .6, v.y, -8.0, v.x + .6, v.y + .8, -7.8, (x, y) => (Math.round(y * 5) & 1) ? P.dark : P.frame);
      B.fill(v.x - .8, v.y - .2, -8.0, v.x + .8, v.y, -7.8, P.frame); B.fill(v.x - .8, v.y + .8, -8.0, v.x + .8, v.y + 1.0, -7.8, P.frame);
    }
    // 중이층 통로 (층 높이 + 3 m): 격자 바닥 + 경고 줄무늬 발끝막이 + 난간 + 받침 기둥 + 매달린 작업등
    const cy = b + 3.0;
    for (let x = sx0; x < sx1 - 1e-6; x += .2) {
      if (inHole(x + .1)) continue;
      B.fill(x, cy, -8.0, x + .2, cy + .2, -6.4, (xx, y, z) => ((Math.round(xx * 5) + Math.round(z * 5)) & 1) ? P.frame : P.beamDark);
      B.fill(x, cy - .2, -6.6, x + .2, cy + .4, -6.2, (xx, y) => y < cy + .2 ? P.beam : (Math.floor(xx / .4) & 1) ? P.haz : P.hazDark);
      B.fill(x, cy + 1.1, -6.4, x + .2, cy + 1.3, -6.2, P.rail);
      B.fill(x, cy + .7, -6.4, x + .2, cy + .8, -6.2, shadeC(P.rail, .85));
    }
    for (let x = sx0 + .6; x < sx1; x += 1.6) if (!inHole(x + .1)) B.fill(x, cy + .4, -6.4, x + .2, cy + 1.3, -6.2, P.rail);
    for (let cx = colX(sx0) + 0; cx < sx1; cx += 6) {
      if (cx < sx0 + .3 || inHole(cx)) continue;
      B.fill(cx - .2, b, -6.6, cx + .2, cy, -6.2, (x, y, z) => Math.abs(x - cx) < .1 ? shadeC(P.frame, .8) : steelC(P.frame, x, y, z));
      B.line(cx - .9, cy - .1, cx, cy - .9, -6.6, -6.4, .08, P.beam); B.line(cx + .9, cy - .1, cx, cy - .9, -6.6, -6.4, .08, P.beam);
    }
    // 작업등: 기둥 사이 가운데, 통로 밑에 매달림 (갓 + 철망 + 전구)
    for (let lx = colX(sx0) + 3; lx < sx1 - .5; lx += FACTORY.lamp.every) {
      if (lx < sx0 + .5 || inHole(lx) || inHole(lx - .5) || inHole(lx + .5)) continue;
      const ly = cy - .6, lz = -6.8;
      B.fill(lx - .1, ly + .2, lz - .1, lx + .1, cy, lz + .1, P.beamDark);           // 매단 쇠막대
      B.fill(lx - .3, ly, lz - .3, lx + .3, ly + .2, lz + .3, P.shade);              // 갓
      B.fill(lx - .3, ly - .4, lz + .1, lx - .1, ly, lz + .3, P.cage); B.fill(lx + .1, ly - .4, lz + .1, lx + .3, ly, lz + .3, P.cage);   // 철망 앞 기둥
      B.fill(lx - .3, ly - .6, lz - .3, lx + .3, ly - .4, lz + .3, (x, y, z) => ((Math.round(x * 5) + Math.round(z * 5)) & 1) ? P.cage : -2);   // 철망 밑
      boxQ(glow, lx - .2, ly - .46, lz - .2, lx + .2, ly - .02, lz + .2, [1, 1, 1]);   // 전구 (그릴 때 노란 빛깔로 칠함)
      lamps.push({ x: lx, y: ly, z: lz + FACTORY.lamp.fwd });
    }
  }
  B.emit(near, { jitter: .12 });

  return { mesh: mb.build(r), belts, near: near.build(r), glow: glow.n ? glow.build(r) : null, lamps };
}
