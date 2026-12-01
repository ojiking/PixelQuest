// 육포 공장(챕터 3) 층 이동 기반 — 1단계 회색 상자 시험장 (무기방 '층 시험장' 버튼)
// 지금 엔진은 x마다 바닥이 하나라서, 층은 'x 구간마다 다른 바닥 높이(elev)'로 표현함:
//   1F(높이 0) → 경사 컨베이어(걸어 올라감) → 2F(높이 FACTORY.floorH) … 카메라는 각도 그대로 높이만 따라감
// 컨베이어 바닥(belt): 위에 선 모두를 한쪽으로 밂 · 꼬챙이 구덩이(spikes): 떨어지면 바닥 꼬챙이에 꿰뚫림
// 수치는 config.js FACTORY
import { FACTORY } from './config.js';
import { FACES, MeshBuilder, hexToRgb } from './voxel.js';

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

// 회색 상자 지형 메시: 층 판 · 경사 컨베이어(계단처럼 잘게 쪼갠 판 + 줄무늬) · 꼬챙이 구덩이 · 바닥 컨베이어 띠 · 층 사이 벽
export function buildFactoryMesh(r, lay, elev) {
  const mb = new MeshBuilder();
  const C = k => hexToRgb(FACTORY.color[k]);
  const box = (x0, y0, z0, x1, y1, z1, top, side = top, strip = 0, side2 = side) => {
    for (const f of FACES) {
      if (f.n[1] === -1) continue;
      mb.quad(f, x0, y0, z0, x1 - x0, y1 - y0, z1 - z0, f.n[1] === 1 ? top : side, f.n[1] === 1 ? top : side2, f.n[1] === 1 ? 0 : strip);
    }
  };
  const Z0 = -6, Z1 = 7, bottom = -9;
  const inPit = x => lay.pits.some(p => x >= p.a && x < p.b);
  // 층 판 (1m 단위, 구덩이 칸은 비움)
  for (const f of lay.floors) for (let x = f.a; x < f.b; x++) {
    if (inPit(x + .5)) continue;
    const dark = (Math.floor(x / 2) & 1) ? .92 : 1;
    box(x, bottom, Z0, x + 1, f.y, Z1, C('floor').map(c => c * dark), C('wall'));
  }
  // 경사 컨베이어: 0.25m 조각으로 잘라 계단처럼 (걸을 때는 elev가 매끈하게 이어짐)
  for (const rp of lay.ramps) {
    for (let x = rp.a; x < rp.b; x += .25) {
      const y = elev(x + .125);
      box(x, bottom, -4.2, x + .25, y, Z1, C('belt'), C('wall'));
      // 컨베이어 옆 난간 (뒤쪽)
      box(x, y, -4.6, x + .25, y + .9, -4.25, C('rail'));
    }
    // 경사로 아래 1층 바닥은 그대로 이어서 보이게
    for (let x = rp.a; x < rp.b; x++) box(x, bottom, Z0, x + 1, rp.from, -4.2, C('floor'), C('wall'));
  }
  // 바닥 컨베이어 띠 (어두운 바탕 — 흐르는 줄무늬는 아래 beltMeshes가 따로 그림)
  for (const bt of lay.belts) for (let x = bt.a; x < bt.b; x += .5) {
    const y = elev(x + .25);
    box(x, y, bt.z0, x + .5, y + .04, bt.z1 + 1, C('belt'));
  }
  // 꼬챙이 구덩이: 바닥(꼬챙이 받침) + 촘촘한 꼬챙이 + 가장자리 경고 줄무늬
  for (const p of lay.pits) {
    const y = elev(p.a), sy = y - FACTORY.spikeDepth;
    box(p.a, bottom, Z0, p.b, sy, Z1, C('pit'));
    for (let x = p.a + .15; x < p.b - .1; x += .32) for (let z = Z0 + .2; z < Z1; z += .42) {
      const h = .55 + ((x * 7.3 + z * 3.1) % 1) * .45;
      box(x, sy, z, x + .09, sy + h, z + .09, C('spike'));
      box(x + .02, sy + h, z + .02, x + .07, sy + h + .18, z + .07, C('spikeTip'));
    }
    for (const ex of [p.a - .3, p.b]) for (let z = Z0; z < Z1; z += .5) box(ex, y - .02, z, ex + .3, y + .01, z + .5, (Math.floor(z * 2) & 1) ? C('haz') : C('hazDark'));
  }
  // 2층 아래 벽(1층에서 올려다보이는 층 단면)
  for (const f of lay.floors) if (f.y > 0) box(f.a - .4, 0, Z0, f.a, f.y, -4.2, C('wall'), C('wall'), 1, C('rail'));
  // 뒤쪽 배경 벽 (층마다)
  for (const f of lay.floors) box(f.a, f.y, -9, f.b, f.y + 6, -8, C('back'), C('back'));
  for (const rp of lay.ramps) box(rp.a, rp.from, -9, rp.b, rp.to + 6, -8, C('back'), C('back'));
  // 흐르는 줄무늬: 1m 간격 줄을 따로 만들어 그릴 때마다 (시간 × 속도) 만큼 밀어 그림 → 벨트가 도는 것처럼 보임
  const belts = [];
  const lines = (a, b, z0, z1, y0, slope, h) => {
    const lb = new MeshBuilder();
    for (let x = a; x < b; x += 1) {
      const y = y0 + (x - a) * slope;
      for (const f of FACES) if (f.n[1] !== -1) lb.quad(f, x, y, z0, .32, h + .32 * Math.abs(slope), z1 - z0, C('beltLine'));
    }
    return lb.build(r);
  };
  for (const bt of lay.belts) belts.push({ mesh: lines(bt.a + 1, bt.b - 1, bt.z0, bt.z1 + 1, elev(bt.a + 1) + .04, 0, .012), v: bt.v, slope: 0 });
  for (const rp of lay.ramps) {
    const k = (rp.to - rp.from) / (rp.b - rp.a);
    belts.push({ mesh: lines(rp.a + .5, rp.b - 1.5, -4.2, Z1, elev(rp.a + .5) - .02, k, .05), v: rp.v, slope: k });
  }
  return { mesh: mb.build(r), belts };
}
