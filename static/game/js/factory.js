// 육포 공장(챕터 3) 스테이지 조립 + 층 이동 기반 + 구조물 모양 (무기방 '층 시험장' = F 키, '시험 플레이' = G 키)
// 지금 엔진은 x마다 바닥이 하나라서, 층은 'x 구간마다 다른 바닥 높이(elev)'로 표현함:
//   1F(높이 0) → 경사 컨베이어(걸어 올라감) → 2F(높이 FACTORY.floorH) … 카메라는 각도 그대로 높이만 따라감
// 컨베이어 바닥(belt): 위에 선 모두를 한쪽으로 밂 · 꼬챙이 구덩이(spikes): 떨어지면 바닥 꼬챙이에 꿰뚫림
// 스테이지 = 파트(config.js FACTORY_PARTS)를 무작위로 이어 붙임 (assembleFactory). 고정 배치(v2) = factoryFixedLayout()
// 배치 v2 (2026-12-01): 뒤 벽을 없애고 낮은 난간만 → 길 뒤(z < -7)와 2층 앞 아래(z > 6)는 먼 배경(factory_vista.js) 자리로 비워 둠
//   남는 것: 바닥 판 끝, 2층 데크 밑 철골(허공으로 내려감), 경사로, 구덩이, 컨베이어, 드문드문 높은 철골 기둥, 줄에 매달린 작업등
// 피날레: 바닥이 무너져(slab) 수직 갱도를 덜컹대며 수십 m 떨어짐 → 갱도 바닥 착지 → 찢어진 벽 구멍으로 통로(꼬챙이 구덩이·매복 우리) → 부서진 문 너머 시체 방 한가운데에서 보스전
//  (연출은 game.updateCollapse, 수치 FACTORY_FINALE — [finale] 2026-12-02 '보스전이 낙하 구역과 시체 방에 걸쳐 애매함' → 셋으로 나눔)
// 장식 소품(철망·뼈·우리 등)은 factory_props.js 몫. 수치·색은 config.js FACTORY
import { FACTORY_ATMOS } from './config.js';   // [indoorvis] 바닥 손상 수치
import { FACTORY, FACTORY_PARTS, FACTORY_ASSEMBLY, FACTORY_FIXED, FACTORY_FINALE, FACTORY_CAGE, FACTORY_WAVES, FACTORY_LINE, LANE } from './config.js';
import { mat4 } from './math.js';
import { FACES, MeshBuilder, hexToRgb, hash3, VoxGrid } from './voxel.js';
import { Chunks, vnoise, mixC, shadeC } from './env.js';
import { planFactoryTraps } from './factory_traps.js';   // [traps] 육포 공장 함정 (분쇄기 해치·고기 압착기·바닥 원형 톱)

// ---------------- 조립 ----------------
// 시드 있는 난수 (같은 시드 = 같은 배치 → 버그 재현)
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// 파트 순서 하나 뽑기 (규칙: FACTORY_ASSEMBLY 주석). 못 맞추면 null
//  돌려줌: { seq, tiers } — tiers = 전투 파트마다 난이도 단계(0~3, FACTORY_WAVES)
const AR1 = ['pen1F', 'belt1F', 'pit1F', 'penRow1F'], AR2 = ['edgePit2F', 'twoPits2F', 'cross2F'], ARANY = ['revBelt', 'hookLine'];   // 1층 / 2층 / 아무 층 전투 파트
function pickSequence(R) {
  const P = FACTORY_PARTS, A = FACTORY_ASSEMBLY, pick = a => a[Math.floor(R() * a.length)];
  const seq = ['entrance'], arenas = [];
  let y = 0, view = false, rested = true;
  const last = () => P[seq[seq.length - 1]];
  const add = k => { seq.push(k); const p = P[k]; if (p.ramp) y = p.ramp[1]; else if (p.y != null) y = p.y; if (p.gallery) view = true; if (!p.zone) rested = true; };
  const ok = k => { const p = P[k], q = last(); return !(q.pitEnd && p.pitStart) && !(p.needPitBefore && !q.pitEnd) && !(p.pitStart && q.ramp); };
  const goTo = ty => { if (y === ty) return false; add(ty > y ? 'rampUp' : 'rampDown'); if (ty > 0 && !view && R() < A.pGallery) add(pick(['gallery', 'galleryAmb'])); return true; };
  // 쉬어 가는 파트 하나 (같은 층 전투 사이·전투 뒤): 구덩이 뒤면 컨베이어 통로, 2층이면 전망, 아니면 매복 통로 — 바로 앞과 같은 것은 피함
  const rest = () => {
    if (last().pitEnd && ok('beltCorridor') && R() < A.pCorridor) { add('beltCorridor'); return; }
    const c = (y > 0 ? ['gallery', 'galleryAmb', 'ambushHall'] : ['ambushHall']).filter(k => ok(k) && seq[seq.length - 1] !== k && amb(k));
    if (c.length) add(pick(c));
  };
  const amb = k => k !== 'ambushHall' || seq.filter(q => q === k).length < A.maxAmbush;   // 매복 통로는 한 판에 maxAmbush개까지
  // 전투 수 (무게)
  let n = A.arenas[0], u = R();
  for (let i = 0; i < A.arenaW.length; i++) { if (u < A.arenaW[i]) { n = A.arenas[0] + i; break; } u -= A.arenaW[i]; n = A.arenas[0] + i; }
  // 층 계획: 전투마다 1층/2층 — 피날레(2층)까지 경사로 minMoves번 이상, 내리막 1번 이상
  const fl = [];
  let f = R() < A.first2F ? 3 : 0;
  for (let i = 0; i < n; i++) { if (i) f = R() < A.pSwitch ? 3 - f : f; fl.push(f); }
  let mv = 0, dn = 0, pf = 0;
  for (const q of [...fl, 3]) { if (q !== pf) { mv++; if (q < pf) dn++; } pf = q; }
  if (mv < A.minMoves || dn < 1) return null;
  for (let i = 0; i < n; i++) {
    if (!goTo(fl[i]) && !rested) { rest(); if (!rested) return null; }   // 층이 같으면 쉬어 가는 파트를 끼움 (못 끼우면 다시 뽑음)
    if (i && R() < A.pExtra) rest();                      // 가끔 하나 더 (전망·매복)
    const pool = [...(fl[i] ? AR2 : AR1), ...ARANY].filter(ok);
    let c = pool.filter(k => !arenas.includes(k));
    if (!c.length) c = pool.filter(k => !arenas.slice(-2).includes(k));
    if (!c.length) return null;
    const k = pick(c);
    add(k); arenas.push(k); rested = false;
    if (last().pitEnd && R() < A.pCorridor) add('beltCorridor');
    else if (R() < A.pAmbush && ok('ambushHall') && amb('ambushHall')) add('ambushHall');
  }
  if (!goTo(3) && !rested) { rest(); if (!rested) return null; }
  if (!view) add(pick(['gallery', 'galleryAmb']));
  if (!ok('finale')) return null;
  add('finale');
  // 난이도 단계: 전투 순서대로 0 → 3 (전투가 많으면 같은 단계가 두 번)
  const tiers = arenas.map((_, i) => Math.min(FACTORY_WAVES.length - 1, Math.floor(i * FACTORY_WAVES.length / n)));
  return { seq, tiers };
}

// 시드로 무작위 조립 (길이 범위를 못 맞추면 다시 뽑고, 끝내 안 되면 고정 배치)
//  웨이브 = 전투 순서대로 난이도 단계(FACTORY_WAVES)에서 변형 하나, 육포 건조대 = 전투 rackEvery개마다 하나
export function assembleFactory(seed = (Math.random() * 1e9) | 0) {
  const R = rng(seed), A = FACTORY_ASSEMBLY;
  for (let t = 0; t < A.tries; t++) {
    const pk = pickSequence(R);
    if (!pk) continue;
    const len = pk.seq.reduce((s, k) => s + FACTORY_PARTS[k].len, 0);
    if (len < A.len[0] || len > A.len[1]) continue;
    const waves = pk.tiers.map(ti => { const v = FACTORY_WAVES[ti]; return v[Math.floor(R() * v.length)]; });
    const lay = buildLayout(pk.seq, seed, { waves, tiers: pk.tiers, rackEvery: A.rackEvery });
    lay.tries = t + 1;
    return lay;
  }
  return buildLayout(FACTORY_FIXED, seed);
}
// 육포 건조대를 둘 수 있는 자리인가 (구덩이 2 m 안·길 앞쪽까지 덮는 컨베이어 위는 안 됨) — factory_props.jerkyRackSpots와 같은 규칙
export function rackOk(lay, x) {
  return !lay.pits.some(p => x > p.a - 2 && x < p.b + 2) && !lay.belts.some(b => x > b.a - 1 && x < b.b + 1 && b.z1 + 1 > LANE.zMax - 1.4);
}
// 승인된 v2 배치 (테스트·층 시험장)
export function factoryFixedLayout() { return buildLayout(FACTORY_FIXED, 0); }
// 예전 이름 (호환)
export const factoryTestLayout = factoryFixedLayout;

// 파트 순서 → 절대 좌표 배치
//  floors 평평한 층 / ramps 경사 컨베이어 / pits 꼬챙이 구덩이 / belts 바닥 컨베이어 / zones 전투 구역 / cages 탈출·매복 우리
//  racks 육포 건조대 / decor 장식 / hooks 갈고리 레일 구간 / galleries 전망 난간 구간 / vista 먼 배경 구간 [{a, b, theme, floorY}]
//  finale 무너지는 바닥 + 시체 구덩이 (st: 지금 바닥 높이·착지 여부 — makeElev가 읽음)
//  lines 도축 레일 [{x0, x1, z, y}]
//  opt (무작위 조립): waves 전투마다 웨이브(파트 waves 대신) · tiers 난이도 단계(기록용) · rackEvery 건조대를 둘 전투 간격 (없으면 파트 racks 전부)
export function buildLayout(seq, seed = 0, opt = {}) {
  const P = FACTORY_PARTS, H = FACTORY.floorH, F = FACTORY_FINALE;
  const lay = { seed, seq: [...seq], parts: [], floors: [], ramps: [], pits: [], belts: [], zones: [], cages: [], racks: [], decor: [], hooks: [], galleries: [], lines: [], vista: [], finale: null };
  const rackWant = [];   // 무작위 조립: 건조대를 둘 전투 파트의 후보 자리 (모든 파트를 놓은 뒤 고름 — 다음 파트의 구덩이도 봐야 하므로)
  let ai = 0;            // 몇 번째 전투 파트인가 (보스 제외)
  let x = 0, y = 0;
  for (const key of seq) {
    const p = P[key], a = x, b = x + p.len;
    let fy = y;
    if (p.ramp) {
      const from = p.ramp[0] * H / 3, to = p.ramp[1] * H / 3;
      lay.ramps.push({ a, b, from, to, v: FACTORY.rampBelt });
      fy = to;
    } else {
      fy = p.y != null ? p.y * H / 3 : y;
      // [finale] 착지 뒤: 갱도 바닥 [a, pass) → 통로 [pass, room) → 시체 방 [room, b)
      if (p.finale) lay.finale = { a, b, slab: F.slab, yUp: fy, floorY: F.floorY, trigger: a + F.trigger, pass: a + F.slab, room: a + F.slab + F.pass, st: { y: fy, landed: false } };
      else {
        const lf = lay.floors[lay.floors.length - 1];
        if (lf && lf.b === a && Math.abs(lf.y - fy) < .01) lf.b = b; else lay.floors.push({ a: lay.floors.length ? a : -14, b, y: fy });
      }
    }
    for (const [pa, pb] of p.pits ?? []) lay.pits.push({ a: a + pa, b: a + pb });
    for (const [ba, bb, z0, z1, d, kind] of p.belts ?? []) {
      const rev = kind === 'rev', v = d * (rev ? FACTORY.revBelt.v : FACTORY.floorBelt);
      lay.belts.push({ a: a + ba, b: a + bb, z0, z1, v, v0: v, rev });   // rev: 방향이 주기적으로 뒤집힘 (BeltReverser가 v를 바꿈)
    }
    if (p.line) lay.lines.push({ x0: a + p.line.x0, x1: a + p.line.x1, z: p.line.z, y: fy });
    let zi = -1, arena = -1;
    if (p.zone) {
      zi = lay.zones.length;
      if (!p.zone.boss) arena = ai++;
      const waves = opt.waves && arena >= 0 ? opt.waves[arena] : p.zone.waves;
      lay.zones.push({ trigger: a + (p.zone.trig ?? p.zone.cx - 2.45), cx: a + p.zone.cx, boss: !!p.zone.boss, after: p.zone.after ?? null, waves: waves.map(w => [...w]), part: key, tier: opt.tiers && arena >= 0 ? opt.tiers[arena] : null });
    }
    for (const [cx, n, rel] of p.cages ?? []) lay.cages.push({ x: a + cx, y: fy, n, release: [...rel], zone: zi, ambush: 0 });
    for (const [cx, n, k] of p.ambush ?? []) lay.cages.push({ x: a + cx, y: p.finale ? F.floorY : fy, n, release: [], zone: -1, ambush: k });   // [finale] 통로 매복 우리는 갱도 바닥 높이
    if (!opt.rackEvery) for (const rx of p.racks ?? []) lay.racks.push({ x: a + rx, y: fy });
    else if (arena >= 0 && arena % opt.rackEvery === opt.rackEvery - 1) rackWant.push({ i: lay.parts.length, xs: (p.racks ?? []).map(rx => a + rx), y: fy });
    for (const [dx, kind, side] of p.decor ?? []) lay.decor.push({ x: a + dx, y: fy, kind, side });
    if (p.hooks) lay.hooks.push({ a, b, y: fy });
    if (p.gallery) lay.galleries.push({ a, b, y: fy });
    lay.vista.push({ a, b, theme: p.vista, floorY: p.finale ? F.floorY : p.ramp ? Math.min(fy, lay.ramps[lay.ramps.length - 1].from) : fy, upperY: p.finale ? fy : undefined, part: key,
      ...(p.finale ? { pass: a + F.slab, room: a + F.slab + F.pass } : {}) });   // [finale] 먼 배경도 갱도·통로·시체 방으로 나눠 그림
    lay.parts.push({ key, a, b, y: fy });
    x = b; y = fy;
  }
  lay.L = x;
  // 건조대 고르기: 그 전투 파트의 후보 중 둘 수 있는 첫 자리 → 없으면 바로 뒤 쉬어 가는 파트들(전망 등)의 후보 → 그래도 없으면 전투 중심 앞쪽
  for (const w of rackWant) {
    let spot = w.xs.find(x => rackOk(lay, x)), y = w.y;
    for (let j = w.i + 1; spot == null && j < lay.parts.length && !P[lay.parts[j].key].zone; j++) {
      const q = lay.parts[j]; spot = (P[q.key].racks ?? []).map(rx => q.a + rx).find(x => rackOk(lay, x)); y = q.y;
    }
    if (spot == null) { const z = lay.zones.find(z => z.part === lay.parts[w.i].key && z.cx >= lay.parts[w.i].a && z.cx < lay.parts[w.i].b); if (z && rackOk(lay, z.cx + 3)) { spot = z.cx + 3; y = w.y; } }
    if (spot != null) lay.racks.push({ x: spot, y });
  }
  planFactoryTraps(lay, seed);   // [traps] 함정 배치 (파트 데이터 + 화면마다 하나 이상 자동 채우기) → lay.traps
  return lay;
}

// 바닥 높이 함수 (층 + 경사로 + 피날레). 피날레: 착지 전엔 무너지는 바닥(slab) 위 = 지금 바닥 높이 st.y, 그 오른쪽 = 막힌 벽,
//  착지 뒤엔 파트 전체가 시체 구덩이 바닥
export function makeElev(lay) {
  const fin = lay.finale;
  return x => {
    if (fin && x >= fin.a) return fin.st.landed ? fin.floorY : x < fin.a + fin.slab ? fin.st.y : fin.yUp + 8;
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
// 돌려줌: mesh(바닥·컨베이어 바탕·꼬챙이 — 핏자국이 묻는 지형), belts(흐르는 쇠 살), near(난간·철골·틀 청크 목록),
//        glow(작업등 전구 — 빛을 받지 않고 빛남), lamps(작업등 불빛 위치), slab(피날레 무너지는 바닥: 그릴 때 통째로 움직임)
export function buildFactoryMesh(r, lay, elev) {
  const P = FACTORY.color, mb = new MeshBuilder(), glow = new MeshBuilder(), lamps = [];
  const Z0 = -6.6;                           // 바닥 판 뒤 끝 (그 뒤 z < -7 은 먼 배경 자리)
  const DF = 6.0, Z1F = 7;                   // 2층 데크·경사로 아래 바닥 앞 끝 / 1층 앞 끝
  const RZ0 = -4.2, RZ1 = 5.6;               // 경사 컨베이어 폭
  const PZ0 = -6.2;                          // 꼬챙이 구덩이가 보이는 뒤쪽 끝 (그 뒤 0.4 m는 바닥 — 뒤 난간이 섬)
  const fin = lay.finale;
  const X0 = -18, XE = fin ? fin.a : lay.L + 4;          // 일반 구조물이 끝나는 x (피날레는 따로)
  const pitAt = x => lay.pits.find(p => x >= p.a && x < p.b);
  const rampAt = x => lay.ramps.find(rp => x >= rp.a && x < rp.b);
  const beltIn = (x, z) => lay.belts.some(b => x >= b.a && x < b.b && z >= b.z0 && z < b.z1 + 1);
  const base = x => { const rp = rampAt(x); return rp ? Math.min(rp.from, rp.to) : elev(x); };   // 그 자리 '층' 바닥 (경사로 밑은 낮은 층)
  const zF = x => (fin && x >= fin.a) || rampAt(x) || base(x) > .01 ? DF : Z1F;    // 그 자리 바닥 앞 끝 z (1층 = 7, 경사로 밑·2층·피날레 = 6)
  const pitTop = x => fin && x >= fin.pass ? fin.floorY : elev(x);   // [finale] 구덩이 윗면 높이 (통로 구덩이는 착지 뒤 바닥 — 만들 때는 아직 착지 전이라 elev가 벽 높이)
  const near = new Chunks(8);
  const steelC = (base, x, y, z) => mixC(base, P.frameRust, clamp01(vnoise(x * 1.5, y * 1.5 + z, 13) * 1.4 - .55));
  const cageGap = x => lay.cages.some(c => Math.abs(c.x - x) < FACTORY_CAGE.w / 2 + .15)    // 우리 자리 (뒤 난간을 비움)
    || (lay.lines ?? []).some(l => Math.abs(l.x0 - x) < .8 || Math.abs(l.x1 - x) < .8);      // 도축 라인이 뒤로 빠져나가는 자리 (매달린 고깃덩이가 지나감)

  // ---- 1) 바닥: 1층 = 때 낀 콘크리트 판 + 피 배수로·배수구 / 2층 = 리벳 박은 녹슨 철판 ----
  const grates = [];
  for (let x = X0 + 3; x < XE - 2; x += 5.5) {
    const gx = Math.round(x * 2) / 2, gz = (Math.round(x) & 1) ? .5 : 2.5;
    if (!pitAt(gx - .5) && !pitAt(gx + 1.5) && !rampAt(gx) && !rampAt(gx + 1) && !beltIn(gx, gz) && !beltIn(gx + 1, gz + .75)) grates.push({ x: gx, z: gz });
  }
  const nearGrate = (x, z) => { let d = 9; for (const g of grates) d = Math.min(d, Math.hypot(x - (g.x + .5), (z - (g.z + .37)) * 1.3)); return d; };
  const floorCol = (x, z, y, gore = 0) => {
    const steel = y > 0.01;
    const n = vnoise(x * .35, z * .35, steel ? 11 : 3), n2 = vnoise(x * 1.4, z * 1.4, 5);
    let c;
    if (steel) {
      const px = Math.floor(x / 1.5), pz = Math.floor((z + 8) / 1.5), tone = hash3(px, 31, pz);
      c = mixC(P.deck, P.deckRust, clamp01(n * 1.3 - .45 + tone * .35));
      if (((Math.floor(x * 4) + Math.floor(z * 4)) & 1)) c = shadeC(c, .93);               // 미끄럼 방지 무늬
    } else {
      c = mixC(P.concrete, P.grime, clamp01(n * 1.2 - .25 + n2 * .25));
      // [indoorvis] 판마다 밝기 차이(욕실 타일처럼 똑같아 보이지 않게) + 판 모서리 닳음 + 검은 기름 얼룩 (원화 s3v2 바닥: 금 간 낡은 콘크리트)
      const FW = FACTORY_ATMOS.floor, sx = Math.floor(x / 1.5), sz = Math.floor((z + 6) / 1.5), lx = x - sx * 1.5, lz = z + 6 - sz * 1.5;
      c = shadeC(c, 1 - FW.slabTone / 2 + hash3(sx, 17, sz) * FW.slabTone);
      if (Math.min(lx, lz, 1.5 - lx, 1.5 - lz) < .26 && hash3(Math.floor(x * 4), 23, Math.floor(z * 4)) < .45) c = shadeC(c, .86);
      const oil = vnoise(x * .45 + 40, z * .6, 77);
      if (oil > FW.oil) c = mixC(c, FW.oilCol, clamp01((oil - FW.oil) * 5));
    }
    if (z < -5.6) c = mixC(c, P.grime, clamp01((-5.6 - z) * .6));                          // 판 뒤 끝은 때가 쌓여 어두움
    if (z >= -4.15 && z < -3.75) c = (Math.floor(x * 4) & 1) ? P.gutter : shadeC(P.frame, .8);   // 피 배수로 (쇠창살 덮개)
    const gd = nearGrate(x, z);                                                            // 배수구 둘레·배수로엔 마른 피
    const bl = vnoise(x * .8, z * .8, 21);
    const stain = clamp01((1.6 - gd) * .45 * bl * 1.6) + (z >= -4.4 && z < -3.5 ? bl * .55 : 0) + clamp01((bl - .8) * 3) * (z > -5 ? .7 : 0) + gore * clamp01(bl * 1.4 - .1);
    if (stain > .05) c = mixC(c, P.dried, clamp01(stain));
    return RGB(c, .95 + hh(x, y, z) * .1);
  };
  const cell = .25;
  const slabs = [...lay.floors.map(f => ({ a: f.a, b: f.b, y: f.y })), ...lay.ramps.map(rp => ({ a: rp.a, b: rp.b, y: Math.min(rp.from, rp.to), under: true }))];
  for (const f of slabs) {
    const fa = f.a === lay.floors[0].a ? X0 : f.a + (f.y > .01 && !f.under ? .2 : 0), fb = Math.min(XE, f === slabs[lay.floors.length - 1] && !fin ? XE : f.b);
    const zEnd = f.y > .01 || f.under ? DF - .2 : Z1F;                                       // 2층 앞 끝 0.2 m는 철골 테두리(복셀)가 덮음
    for (let x = fa; x < fb - 1e-6; x += cell) {
      const pit = pitAt(x + cell / 2);
      for (let z = Z0; z < zEnd - 1e-6; z += cell) {
        if (pit && z + cell / 2 >= PZ0) continue;
        if (!f.under && beltIn(x + cell / 2, z + cell / 2)) continue;                       // 바닥 컨베이어 자리는 아래에서 따로
        topQ(mb, x, z, x + cell, Math.min(zEnd, z + cell), f.y, floorCol(x + cell / 2, z + cell / 2, f.y));
      }
    }
    if (f.y <= .01) frontQ(mb, fa, f.y - 1.2, fb, f.y, zEnd, RGB(P.grime));                  // 1층 앞 단면
    // 판 이음 (1층 1.5 m 콘크리트 판 / 2층 1.5 m 철판) + 2층 리벳
    const seam = RGB(f.y > .01 ? P.seam : P.joint);
    for (let x = Math.ceil(fa / 1.5) * 1.5; x < fb; x += 1.5) for (let z = -6; z < zEnd; z += 1.5) {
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
  // [indoorvis] 금 간 콘크리트 판 (1층만): 판 모서리에서 시작해 구불구불 안으로 들어가는 가는 금 + 가지 하나
  { const FW = FACTORY_ATMOS.floor, crackC = RGB(FW.crackCol);
    for (const f of slabs) {
      if (f.y > .01 || f.under) continue;
      const fa = f.a === lay.floors[0].a ? X0 : f.a, fb = Math.min(XE, f.b);
      for (let x = Math.ceil(fa / 1.5) * 1.5; x < fb - 1.5; x += 1.5) for (let z = -6; z < Z1F - 1.5; z += 1.5) {
        const h = hash3(Math.round(x / 1.5), 61, Math.round(z / 1.5)); if (h > FW.crack) continue;
        let px = x + .2 + hash3(Math.round(x), 3, Math.round(z)) * 1.1, pz = z + (h < FW.crack / 2 ? .05 : 1.45), a = (h < FW.crack / 2 ? 1 : -1) * Math.PI / 2 + (hash3(Math.round(x), 5, Math.round(z)) - .5);
        const walk = (px, pz, a, steps, seed) => { for (let i = 0; i < steps; i++) {
          if (pitAt(px) || beltIn(px, pz) || nearGrate(px, pz) < .6 || px < fa || px > fb || pz < Z0 + .1 || pz > Z1F - .1) return;
          topQ(mb, px - .035, pz - .035, px + .035, pz + .035, f.y + .005, crackC);
          a += (hash3(i, seed, 7) - .5) * .9; px += Math.cos(a) * .07; pz += Math.sin(a) * .07;
        } };
        const seed = Math.round(x * 7 + z * 13), steps = 12 + Math.floor(hash3(seed, 1, 1) * 10);
        walk(px, pz, a, steps, seed);
        walk(px + Math.cos(a) * .5, pz + Math.sin(a) * .5, a + .9, 6, seed + 1);
      }
    }
  }
  // 바닥 판 뒤 끝 앵글 (뒤는 허공)
  for (const f of slabs) {
    const fa = f.a === lay.floors[0].a ? X0 : f.a, fb = Math.min(XE, f.b);
    boxQ(mb, fa, f.y - .02, Z0 - .06, fb, f.y + .03, Z0 + .06, RGB(P.frame, .8));          // 판 끝 앵글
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
    if (!bt.rev) { belts.push({ mesh: lb.build(r), v: bt.v, slope: 0 }); continue; }
    // 역회전 컨베이어: 쇠 살은 BeltReverser가 지금 위치(ph)로 밀어 그림 + 양 끝 경광등 기둥(앞·뒤) — 등 머리는 따로(깜빡임)
    const bc = new MeshBuilder();
    for (const bx of [bt.a - .55, bt.b + .25]) for (const bz of [z0 - .75, z1 + .3]) {
      boxQ(mb, bx, y, bz, bx + .3, y + .08, bz + .3, RGB(P.frame, .8));                                  // 받침
      boxQ(mb, bx + .1, y + .08, bz + .1, bx + .2, y + 1.15, bz + .2, RGB(P.haz, .85));                   // 기둥 (경고 노랑)
      boxQ(mb, bx + .02, y + 1.15, bz + .02, bx + .28, y + 1.2, bz + .28, RGB(P.shade));                  // 등 받침
      boxQ(bc, bx + .05, y + 1.2, bz + .05, bx + .25, y + 1.45, bz + .25, [1, 1, 1]);                     // 등 머리 (깜빡임)
      boxQ(mb, bx + .03, y + 1.45, bz + .03, bx + .27, y + 1.5, bz + .27, RGB(P.shade));                  // 갓
    }
    belts.push({ mesh: lb.build(r), v: bt.v, slope: 0, rev: bt, beacon: bc.build(r) });
  }

  // ---- 4) 꼬챙이 구덩이: 피 고인 바닥 + 녹슬고 끝이 피에 젖은 꼬챙이 숲 + 가장자리 경고 줄무늬 ----
  for (const p of lay.pits) {
    const top = pitTop(p.a), sy = top - FACTORY.spikeDepth;
    for (let x = p.a; x < p.b - 1e-6; x += .25) for (let z = PZ0; z < zF(p.a) - 1e-6; z += .25) {
      const v = vnoise(x * 1.1, z * 1.1, 41);
      topQ(mb, x, z, Math.min(p.b, x + .25), z + .25, sy, RGB(mixC(P.pit, P.spikeBlood, clamp01(v * 1.2 - .3)), .85 + hh(x, 3, z) * .2));
    }
    // 꼬챙이: 끝 높이 ≈ 받침 + 1.0 m (꿰뚫린 몸이 걸리는 높이, game.impale), 몇 개는 더 길게
    const seg = [[0, .3, .1], [.3, .55, .078], [.55, .75, .056], [.75, .9, .034], [.9, 1, .016]];
    for (let x = p.a + .2; x < p.b - .1; x += .33) for (let z = PZ0 + .18; z < zF(p.a) - .05; z += .36) {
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
    for (const [ex0, ex1] of [[p.a - .4, p.a], [p.b, p.b + .4]]) for (let x = ex0; x < ex1 - 1e-6; x += .1) for (let z = PZ0 - .4; z < zF(p.a) - .2 - 1e-6; z += .1) {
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
    const top = pitTop(p.a), sy = top - FACTORY.spikeDepth;
    const W = new VoxWorld(.1, p.a - .2, p.b + .2, sy - .1, top + .1, PZ0 - .2, zF(p.a) + .1, 4);
    const wallC = (x, y, z) => {
      const t = top - y, u = x + z;
      if (t < .12) return P.frame;                                                   // 위 모서리 앵글
      if (Math.abs(((u % 1) + 1) % 1 - .05) < .05) return (Math.round(y * 10) % 3 === 0) ? P.bolt : P.seam;   // 판 이음 + 리벳
      const s = hh(Math.floor(u * 10) / 10, 0, 1), len = s < .4 ? .3 + hh(u, 1, 2) * 1.9 : 0;   // 위에서 흘러내린 피 줄
      if (t < len) return t < len * .5 ? P.spikeBlood : P.dried;
      return mixC(P.pitWall, P.frameRust, clamp01(vnoise(u * 1.3, y * 1.3, 17) * 1.3 - .5));
    };
    W.fill(p.a - .1, sy, PZ0, p.a, top, zF(p.a), wallC);       // 왼쪽 벽 (+x 면)
    W.fill(p.b, sy, PZ0, p.b + .1, top, zF(p.a), wallC);       // 오른쪽 벽 (-x 면)
    W.fill(p.a - .1, sy, PZ0 - .1, p.b + .1, top, PZ0, wallC);   // 뒤 벽
    W.fill(p.a, sy, zF(p.a) - .1, p.b, top - (top > .01 ? .8 : 1.2), zF(p.a), wallC);   // 앞 벽 겉면 (화면 쪽: 구덩이가 상자처럼 보이게)
    W.emit(near, { jitter: .1 });
  }


  // ---- 6) 2층 데크: 앞 테두리(철골 보 + 경고 줄무늬) + 그 밑으로 허공에 내려가는 받침 철골 + 데크 밑 그늘 / 층 끝 단면 ----
  const raised = lay.floors.filter(f => f.y > .01);
  for (const f of raised) {
    const fa = f.a, fb = Math.min(XE, f.b), y = f.y, yb = -10;
    const E = new VoxWorld(.2, fa, fb, yb, y + .2, DF - .8, DF + .2);
    E.fill(fa, y - .2, DF - .2, fb, y, DF + .2, (x, yy, z) => (Math.floor((x + yy + z) / .4) & 1) ? P.haz : P.hazDark);      // 가장자리 경고 줄무늬
    E.fill(fa, y - .8, DF - .2, fb, y - .2, DF + .2, (x, yy, z) => (Math.round(yy * 5) === Math.round((y - .5) * 5) && Math.round(x * 5) % 3 === 0) ? P.bolt : steelC(P.beam, x, yy, z));
    // 받침 철골: 4 m마다 H 기둥이 허공으로 내려감 + X 가새 + 가로 띠 (구덩이 밑은 구덩이 상자가 있어 건너뜀)
    const cols = [];
    for (let x = fa + 1; x < fb - .5; x += 4) if (!pitAt(x - .3) && !pitAt(x + .7)) cols.push(x);
    for (const x of cols) E.fill(x, yb, DF - .6, x + .4, y - .8, DF, (xx, yy, z) => Math.abs(xx - x - .2) < .1 || z > DF - .2 || z < DF - .4 ? steelC(P.beam, xx, yy, z) : -2);
    for (let i = 0; i + 1 < cols.length; i++) {
      const x0 = cols[i] + .2, x1 = cols[i + 1] + .2;
      if (x1 - x0 > 4.5) continue;
      E.line(x0, y - 1, x1, y - 3.6, DF - .5, DF - .3, .1, shadeC(P.frame, .85)); E.line(x0, y - 3.6, x1, y - 1, DF - .5, DF - .3, .1, shadeC(P.frame, .85));
      E.fill(x0, y - 3.8, DF - .5, x1, y - 3.6, DF - .3, P.beamDark);
    }
    E.emit(near, { jitter: .1 });
    // 데크 밑 그늘: 철골 뒤 깊숙한 곳을 어둡게 (데크 밑이 텅 빈 공중처럼 보이지 않게) — 앞쪽(z > 6) 아래 홀은 먼 배경 몫
    for (let x = fa; x < fb - 1e-6; x += 2) if (!pitAt(x + 1)) frontQ(mb, x, yb, Math.min(fb, x + 2), y - .8, 3.6, RGB(P.dark, .7 + hh(x, 2, 3) * .2));
  }
  // 층 끝 단면: 높은 층이 낮은 쪽(경사로 밑·1층)과 만나는 끝 (위 0.6 m 철골 보, 아래 리벳 박은 철판)
  const endFace = (x, y0, y1, dir) => {
    const E = new VoxWorld(.2, x - .2, x + .2, y0, y1, Z0, DF);
    const x0 = dir > 0 ? x : x - .2;
    E.fill(x0, y0, Z0, x0 + .2, y1, DF, (xx, yy, z) => y1 - yy < .6 ? ((Math.round(z * 5) % 4 === 0 && y1 - yy < .4 && y1 - yy > .2) ? P.bolt : steelC(P.beam, xx, yy, z)) : ((Math.round(z * 5) % 6 === 0) ? P.seam : mixC(P.pitWall, P.frameRust, clamp01(vnoise(z, yy, 3) * 1.2 - .4))));
    E.emit(near, { jitter: .1 });
  };
  for (const f of raised) {
    if (f.a > X0 + 1 && base(f.a - .1) < f.y - .01) endFace(f.a, base(f.a - .1), f.y, 1);
    if (f.b < XE - .01 && base(f.b + .1) < f.y - .01) endFace(f.b, base(f.b + .1), f.y, -1);
  }

  // ---- 7) 난간: 뒤 끝(z -6.4) 낮은 녹슨 난간 — 우리 자리는 비움 / 2층 앞 끝 — 전망 구간은 높게(1 m), 나머지는 낮은 파이프 ----
  const railRun = (x0, x1, yAt, z, h, o = {}) => {
    if (x1 - x0 < .3) return;
    const W = new VoxWorld(.1, x0, x1, Math.min(yAt(x0), yAt(x1)) - .1, Math.max(yAt(x0), yAt(x1)) + h + .2, z - .2, z + .2, 8);
    for (let x = x0; x < x1 - 1e-6; x += .1) {
      const y = yAt(x + .05);
      W.fill(x, y + h - .1, z - .1, x + .1, y + h + .02, z + .1, o.haz ? ((Math.floor((x - x0) / .5) & 1) ? P.haz : P.hazDark) : P.rail);        // 위 손잡이
      W.fill(x, y + h * .5, z - .05, x + .1, y + h * .5 + .08, z + .05, shadeC(P.rail, .85));                                                   // 가운데 봉
      if (o.toe) W.fill(x, y, z - .05, x + .1, y + .12, z + .05, shadeC(P.frame, .9));                                                          // 발끝막이
    }
    for (let x = x0 + .1; x < x1 - .05; x += 1.5) { const y = yAt(x); W.fill(x, y, z - .1, x + .1, y + h, z + .1, (xx, yy) => steelC(P.rail, xx, yy, z)); }
    W.emit(near, { jitter: .08 });
  };
  const flatY = y => () => y;
  const backRun = (a, b, y) => {   // 뒤 난간 (구덩이·우리 자리 사이사이 끊음)
    let s = a;
    for (let x = a; x <= b; x += .25) {
      const gap = x >= b || cageGap(x);
      if (gap) { if (x - s > .4) railRun(s, Math.min(x, b), flatY(y), -6.4, 1.0, { toe: true }); s = x + .25; }
    }
  };
  for (const f of slabs) backRun(f.a === lay.floors[0].a ? -6 : f.a, Math.min(XE, f.b), f.y);
  for (const f of raised) {
    // 앞 난간: 전망(gallery) = 높게, 나머지 2층 = 낮은 파이프 (구덩이 앞은 비움)
    let s = f.a + .1;
    const fb = Math.min(XE, f.b);
    for (let x = s; x <= fb; x += .25) {
      if (x >= fb || pitAt(x) || pitAt(x + .3)) {
        if (x - s > .5) for (const g of [{ a: s, b: x }]) {
          const gal = lay.galleries.filter(q => q.b > g.a && q.a < g.b);
          let c = g.a;
          for (const q of gal) { if (q.a > c) railRun(c, q.a, flatY(f.y), DF - .3, .6); railRun(Math.max(c, q.a), Math.min(g.b, q.b), flatY(f.y), DF - .3, 1.0, { haz: true, toe: true }); c = Math.min(g.b, q.b); }
          if (c < g.b) railRun(c, g.b, flatY(f.y), DF - .3, .6);
        }
        s = x + .5;
      }
    }
  }

  // ---- 8) 높은 철골 기둥(드문드문) + 높은 곳 가로 트러스: 하나의 거대한 홀로 읽히게 (뒤 z -7 ~ -6.6) ----
  const T = new VoxWorld(.2, X0, XE, -10, 16.2, -7.0, -6.6, 8);
  const colXs = [];
  for (let x = 6; x < XE - 2; x += 16) if (!pitAt(x) && !rampAt(x) && !cageGap(x)) colXs.push(x);
  for (const cx of colXs) {
    T.fill(cx - .3, -10, -7.0, cx + .3, 16.2, -6.6, (x, y, z) => Math.abs(x - cx) > .2 ? (Math.round(y * 5) % 4 === 0 ? P.bolt : shadeC(steelC(P.beam, x, y, z), .85)) : steelC(P.beam, x, y, z));
    T.fill(cx - .5, base(cx) - .2, -7.0, cx + .5, base(cx), -6.6, P.beamDark);                                    // 바닥 판을 지나는 고리
  }
  T.fill(X0, 11.0, -7.0, XE, 11.6, -6.6, (x, y, z) => steelC(P.beam, x, y, z));                                     // 높은 가로 트러스 (위·아래 현 + 사선)
  T.fill(X0, 13.6, -7.0, XE, 14.2, -6.6, (x, y, z) => steelC(P.beam, x, y, z));
  for (let x = X0; x < XE - 2; x += 2.6) { T.line(x, 11.5, x + 1.3, 13.7, -6.9, -6.7, .1, shadeC(P.frame, .9)); T.line(x + 1.3, 13.7, x + 2.6, 11.5, -6.9, -6.7, .1, shadeC(P.frame, .9)); }
  T.emit(near, { jitter: .12 });

  // ---- 9) 작업등: 높은 트러스에서 줄로 길 위에 매달림 (갓 + 철망 + 전구) ----
  const Lp = FACTORY.lamp;
  const Lw = new VoxWorld(.1, X0, XE, -1, 14.2, Lp.z - .5, Lp.z + .5, 8);
  for (let lx = 3; lx < XE - 1; lx += Lp.every) {
    if (pitAt(lx)) continue;
    const b = elev(lx), ly = b + Lp.h, lz = Lp.z;
    Lw.fill(lx - .05, ly + .2, lz - .05, lx + .05, 11.2, lz + .05, P.beamDark);                                     // 매단 줄
    Lw.fill(lx - .3, ly, lz - .3, lx + .3, ly + .2, lz + .3, P.shade);                                              // 갓
    Lw.fill(lx - .3, ly - .4, lz + .1, lx - .1, ly, lz + .3, P.cage); Lw.fill(lx + .1, ly - .4, lz + .1, lx + .3, ly, lz + .3, P.cage);
    Lw.fill(lx - .3, ly - .6, lz - .3, lx + .3, ly - .4, lz + .3, (x, y, z) => ((Math.round(x * 10) + Math.round(z * 10)) & 1) ? P.cage : -2);
    boxQ(glow, lx - .2, ly - .46, lz - .2, lx + .2, ly - .02, lz + .2, [1, 1, 1]);                                 // 전구 (그릴 때 노란 빛깔로 칠함)
    lamps.push({ x: lx, y: ly, z: lz + Lp.fwd });
  }
  Lw.emit(near, { jitter: .1 });

  // ---- 10) 피날레: 무너지는 바닥(slab) + 수직 갱도(걸리는 철골·사슬·끼인 컨베이어 틀) + 시체 구덩이 홀 ----
  let slab = null;
  if (fin) slab = buildFinale(r, lay, fin, mb, near, glow, lamps, floorCol, steelC);

  return { mesh: mb.build(r), belts, near: near.build(r), glow: glow.n ? glow.build(r) : null, lamps, slab };
}

// 피날레 구조. 돌려줌: slab { mesh(바닥 판 사각형), chunks(판 위 난간·판 밑 철골), x0, x1, y0(처음 높이) } — game이 st.y만큼 내려 그림
function buildFinale(r, lay, fin, mb, near, glow, lamps, floorCol, steelC) {
  const P = FACTORY.color, F = FACTORY_FINALE, Z0 = -6.6, DF = 6.0;
  const a = fin.a, s1 = fin.a + fin.slab, b = fin.b, yU = fin.yUp, yD = fin.floorY;
  // (1) 무너지는 바닥: 철판 + 금 간 자국(어두운 선) + 앞 테두리 + 뒤 난간 + 판 밑 철골 틀
  const smb = new MeshBuilder(), sch = new Chunks(6);
  for (let x = a; x < s1 - 1e-6; x += .25) for (let z = Z0; z < DF - .2 - 1e-6; z += .25) topQ(smb, x, z, x + .25, z + .25, yU, floorCol(x + .125, z + .125, yU));
  // 금 간 자국: 뒤에서 앞으로 지그재그로 갈라진 가는 틈 몇 줄 (무너질 자리 예고)
  for (let k = 0; k < 4; k++) {
    let x = a + 1.6 + k * 2.3 + hh(k, 1, 2) * .6, z = Z0 + .2;
    while (z < DF - .4) {
      const nx = x + (hh(k, z, 3) - .5) * .7, nz = z + .35 + hh(k, z, 4) * .3;
      for (let t = 0; t < 1; t += .12) { const px = x + (nx - x) * t, pz = z + (nz - z) * t; topQ(smb, px - .035, pz - .035, px + .035, pz + .035, yU + .004, RGB(P.dark)); }
      if (hh(k, z, 5) < .18) for (let t = 0; t < 1; t += .2) topQ(smb, nx + t * .5 - .03, nz + t * .2 - .03, nx + t * .5 + .03, nz + t * .2 + .03, yU + .004, RGB(P.dark));   // 갈래
      x = nx; z = nz;
    }
  }
  const S = new VoxWorld(.2, a, s1, yU - 1.6, yU + 1.2, Z0 - .2, DF + .2, 6);
  S.fill(a, yU - .2, DF - .2, s1, yU, DF + .2, (x, y, z) => (Math.floor((x + y + z) / .4) & 1) ? P.haz : P.hazDark);
  S.fill(a, yU - .8, DF - .2, s1, yU - .2, DF + .2, (x, y, z) => steelC(P.beam, x, y, z));
  S.fill(a, yU - .8, Z0, a + .2, yU, DF, (x, y, z) => steelC(P.beam, x, y, z));                     // 판 양옆 (떨어질 때 보임)
  S.fill(s1 - .2, yU - .8, Z0, s1, yU, DF, (x, y, z) => steelC(P.beam, x, y, z));
  for (let x = a + 1; x < s1 - .5; x += 2.2) S.fill(x, yU - 1.5, Z0 + .3, x + .4, yU - .8, DF - .3, (xx, y, z) => (Math.round(z * 5) % 5 === 0) ? P.bolt : steelC(P.frame, xx, y, z));   // 판 밑 가로보
  for (let x = a + .1; x < s1 - .05; x += 1.5) S.fill(x, yU, -6.5, x + .1, yU + 1, -6.3, P.rail);                 // 뒤 난간
  S.fill(a, yU + .9, -6.5, s1, yU + 1.02, -6.3, P.rail); S.fill(a, yU + .45, -6.45, s1, yU + .53, -6.35, shadeC(P.rail, .85));
  S.emit(sch, { jitter: .1 });
  const slab = { mesh: smb.build(r), chunks: sch.build(r), x0: a, x1: s1, y0: yU };

  // (2) 벽 [finale 2026-12-02 갱도 바닥 · 통로 · 시체 방을 따로]
  //  갱도: 왼쪽 = 위층 바닥 끝이 그대로 갱도 벽(x = a, +x 면) / 오른쪽 = 위층 길의 끝 벽(x = s1) — 바닥에서 breachH까지 찢어져 뚫림(통로로 나가는 구멍)
  //  통로 끝 = 시체 방 왼쪽 벽(x = r0): 부서진 문(doorZ ~ 앞 끝, doorH 높이)만 뚫림 / 방 오른쪽 끝 벽(x = b)
  //  x 면은 양쪽(-x: 왼쪽에서 보임, +x: 오른쪽에서 보임)을 다 붙임 — 통로·방 안에서 뒤돌아봐도 갱도 속이 비쳐 보이지 않게
  const r0 = fin.room, rH = yD + F.roomH;
  const wallCol = (y, z, k) => {
    let c = mixC(P.pitWall, P.frameRust, clamp01(vnoise(z * .5, y * .35, 3 + k) * 1.3 - .45));
    if (vnoise(z * 2.1, y * .15, 9 + k) > .72) c = mixC(c, P.dried, .75);                      // 위에서 흘러내린 핏줄
    if (Math.abs(((y % 2.4) + 2.4) % 2.4) < .12) c = P.seam;
    return RGB(c, .85 + hh(z, y, k) * .15);
  };
  const xWall = (x, y0, y1, k, sides, skip) => {   // sides: -1 = -x 면만, 1 = +x 면만, 0 = 둘 다 · skip(y, z): 뚫린 칸
    for (let y = y0; y < y1 - 1e-6; y += .5) for (let z = Z0; z < DF - 1e-6; z += .5) {
      if (skip?.(y, z)) continue;
      const c = wallCol(y, z, k);
      if (sides <= 0) mb.quad(FACES[1], x, y, z, 1, .5, .5, c);
      if (sides >= 0) mb.quad(FACES[0], x - 1, y, z, 1, .5, .5, c.map(v => v * .8));
    }
  };
  const breachTop = z => yD + F.breachH + Math.floor(hh(z, 4, 7) * 3) * .5 - (Math.abs(z - .5) < 3 ? 0 : .5);   // 찢어진 구멍 위 가장자리 (들쭉날쭉, 길 가운데가 조금 더 높음)
  xWall(a, yD, yU, 1, 1);
  xWall(s1, yD, yU + 9, 2, 0, (y, z) => y < breachTop(z));
  xWall(r0, yD, rH, 3, 0, (y, z) => y < yD + F.doorH && z + .25 > F.doorZ);
  xWall(b, yD, rH, 4, -1);
  frontQ(mb, a - 10, yD - 1.4, a, yU - .8, DF, RGB(P.dark, .8));   // 갱도 왼쪽 바깥 앞면 (낙하·착지 때 화면 왼쪽 아래가 허공으로 비지 않게 — z 6 앞의 먼 배경은 가리지 않음)
  const G = new VoxWorld(.2, a - .4, s1 + .4, yD - 1.2, yU + 9.2, Z0 - .4, DF + .2, 6);                  // 갱도 (높음)
  const R = new VoxWorld(.2, s1 - .4, b + .2, yD - 1.2, rH + .2, Z0 - .4, DF + .2, 6);                   // 통로·시체 방 (낮음)
  // 위층 끝 벽 앞면 표시: 경고 줄무늬 띠 + 녹슨 셔터
  G.fill(s1 - .2, yU, Z0, s1, yU + .4, DF, (x, y, z) => (Math.floor((y + z) / .4) & 1) ? P.haz : P.hazDark);
  G.fill(s1 - .2, yU + .4, -3.6, s1, yU + 4.6, 4.2, (x, y, z) => (Math.round(y * 5) % 2) ? shadeC(P.sheet, .8) : P.sheetRust);   // 닫힌 셔터
  // 갱도 바닥 → 통로 구멍: 찢어져 휜 철판 혀(위 가장자리에서 늘어짐) + 무너진 들보 + 뒤 가장자리 잔해
  for (let z = Z0; z < DF - 1e-6; z += .5) {
    const t = breachTop(z), hang = hh(z, 6, 1) < .35 ? .6 + hh(z, 7, 1) * 1.1 : .15;
    R.fill(s1 - .2, t - hang, z, s1 + .2, t, z + .45, (x, y, zz) => hh(zz, y, 3) < .15 ? P.dried : steelC(P.sheetRust, x, y, zz));
    if (hang > .5) R.fill(s1 + .2, t - hang - .3, z + .1, s1 + .6, t - hang, z + .35, steelC(P.sheet, s1, t, z));   // 휜 끝이 통로 쪽으로 말림
  }
  R.line(s1 + .2, yD, s1 + 1.6, yD + 2.6, Z0 + .2, Z0 + .6, .16, P.beamDark);                             // 무너진 들보가 구멍 뒤쪽에 비스듬히
  R.fill(s1 - .6, yD, Z0, s1 + 1.4, yD + .5, Z0 + 1.2, (x, y, z) => hh(x, y, z) < .3 ? P.dried : mixC(P.pitWall, P.concrete, hh(x, z, 2)));   // 잔해 더미 (뒤 가장자리)
  // 시체 방 입구: 부서진 문틀 — 뒤 문설주(doorZ), 경고 줄무늬 상인방, 앞쪽은 부러진 기둥 토막, 문짝 하나는 통로 쪽 뒤에 비스듬히 기대 있음
  R.fill(r0 - .3, yD, F.doorZ - .3, r0 + .3, yD + F.doorH, F.doorZ, (x, y, z) => steelC(P.beam, x, y, z));
  R.fill(r0 - .3, yD + F.doorH - .6, F.doorZ - .3, r0 + .3, yD + F.doorH, DF, (x, y, z) => (Math.floor((x + y + z) / .4) & 1) ? P.haz : P.hazDark);
  R.fill(r0 - .3, yD, DF - .45, r0 + .3, yD + .9, DF - .05, (x, y, z) => steelC(P.beam, x, y, z));
  R.fill(r0 - .2, yD + F.doorH - 1.6, DF - .45, r0 + .2, yD + F.doorH - .6, DF - .05, (x, y, z) => y < yD + F.doorH - 1.2 && hh(x, y, z) < .5 ? -2 : steelC(P.beam, x, y, z));   // 위에 남은 기둥 끝 (찢어짐)
  R.line(r0 - 2.6, yD, r0 - .35, yD + 3.6, Z0 + .1, Z0 + .3, .45, steelC(P.sheetRust, r0, yD, 0));       // 기대 놓인 문짝
  for (let k = 0; k < 4; k++) { const cz = F.doorZ + 1.2 + k * 2.4, len = .6 + hh(k, 2, 9) * .5; for (let y = yD + F.doorH - .6 - len; y < yD + F.doorH - .6; y += .4) R.fill(r0 - .1, y, cz - .1 + ((Math.round(y * 2.5) & 1) ? .1 : 0), r0 + .1, y + .3, cz + .1, P.rail); }   // 상인방에서 늘어진 짧은 사슬
  // (3) 걸리는 곳 (stops): 1번 = 양쪽 벽에서 튀어나온 I빔 / 2번 = 비스듬히 끼인 컨베이어 틀 / 3번 = 팽팽한 사슬 + 휜 철골
  F.stops.forEach((h, i) => {
    const y = h - .8;   // 판 밑 높이
    if (i === 0) for (const [x0, x1] of [[a, a + 1.3], [s1 - 1.3, s1]]) G.fill(x0, y - .5, Z0 + .2, x1, y, DF - .2, (x, yy, z) => (Math.abs(yy - y + .25) < .12 ? P.beamDark : steelC(P.beam, x, yy, z)));
    if (i === 1) {
      G.line(a, y - .2, s1, y - 2.6, -6.2, -5.4, .18, P.frame); G.line(a, y - .6, s1, y - 3.0, -6.2, -5.4, .1, P.hazDark);
      for (let x = a + .6; x < s1; x += 1.2) G.fill(x, y - .3 - (x - a) * .24 - .2, -6.3, x + .3, y - .1 - (x - a) * .24, -5.3, P.slat);
      G.fill(s1 - 1.0, y - .5, Z0 + .2, s1, y, DF - .2, (x, yy, z) => steelC(P.beam, x, yy, z));
    }
    if (i === 2) {
      for (const cx of [a + 2, s1 - 2]) for (let yy = y; yy < yU + 8; yy += .4) G.fill(cx - .1, yy, -4.4 + ((Math.round(yy * 2.5) & 1) ? 0 : .1), cx + .1, yy + .3, -4.2, P.rail);
      G.line(a, y - .2, a + 1.8, y - 1.3, Z0 + .2, DF - .2, .16, steelC(P.beam, a, y, 0));
    }
  });
  // 갱도 지나가는 표시: 양쪽 벽 가로 띠 철골(4 m마다), 뒤 기둥(z -6.9), 세로 배관, 비상등
  for (let y = yD + 2; y < yU; y += 4) {
    G.fill(a, y, Z0, a + .3, y + .4, DF, (x, yy, z) => steelC(P.beam, x, yy, z));
    if (y > yD + F.breachH + 1.6) G.fill(s1 - .3, y, Z0, s1, y + .4, DF, (x, yy, z) => steelC(P.beam, x, yy, z));
  }
  const col = (W, cx, top) => W.fill(cx - .2, yD, -7.0, cx + .2, top, -6.6, (x, y, z) => Math.round(y * 5) % 6 === 0 ? P.bolt : steelC(P.beam, x, y, z));
  for (const cx of [a + .6, s1 - .6]) col(G, cx, yU);
  for (let cx = r0 + .6; cx < b - .3; cx += 7.4) col(R, cx, rH);
  col(R, b - .6, rH);
  G.fill(a + 3.5, yD, -6.6, a + 3.8, yU, -6.3, (x, y, z) => mixC(P.pipe, P.pipeRust, clamp01(vnoise(x, y * .3, 29) * 1.4 - .4)));
  G.fill(a + 6.2, yD, -6.6, a + 6.4, yU, -6.4, P.pipeRust);
  for (let y = yD + 6; y < yU - 2; y += 7.5) {                                                          // 갱도 비상등 (벽 받침에 매단 철망 등)
    const lx = a + 5, lz = -6.0;
    G.fill(lx - .1, y + .2, -6.6, lx + .1, y + .4, lz, P.beamDark);
    G.fill(lx - .3, y, lz - .3, lx + .3, y + .2, lz + .3, P.shade);
    boxQ(glow, lx - .2, y - .44, lz - .2, lx + .2, y, lz + .2, [1, 1, 1]);
    lamps.push({ x: lx, y, z: lz + 2.2 });
  }
  // 통로: 뒤쪽 낮은 배관 두 줄 + 받침 + 벽 받침 등 하나 (어둑하게)
  R.fill(s1 + .2, yD + 2.4, -6.75, r0 - .3, yD + 2.7, -6.45, (x, y, z) => mixC(P.pipe, P.pipeRust, clamp01(vnoise(x * .6, 3, 31) * 1.4 - .4)));
  R.fill(s1 + .2, yD + 3.1, -6.75, r0 - .3, yD + 3.3, -6.55, P.pipeRust);
  for (let x = s1 + 2; x < r0 - 1; x += 3.5) R.fill(x, yD + 2.2, -6.8, x + .12, yD + 3.4, -6.4, P.beamDark);
  { const lx = (s1 + r0) / 2 + 1, ly = yD + 3.9, lz = -5.6;
    R.fill(lx - .1, ly + .2, -6.6, lx + .1, ly + .4, lz, P.beamDark); R.fill(lx - .3, ly, lz - .3, lx + .3, ly + .2, lz + .3, P.shade);
    boxQ(glow, lx - .2, ly - .44, lz - .2, lx + .2, ly, lz + .2, [1, 1, 1]); lamps.push({ x: lx, y: ly, z: lz + 2.4 }); }
  // (4) 갱도 바닥 오른쪽부터 끝까지 바닥 (갱도 바닥은 떨어진 판이 바닥) — 통로 구덩이 칸은 비움. 시체 방은 한가운데로 갈수록 피에 절음 + 앞 단면 + 방 등
  const pitIn = x => lay.pits.some(p => x >= p.a && x < p.b), PZ0 = -6.2, mid = (r0 + b) / 2;
  for (let x = s1; x < b - 1e-6; x += .25) {
    const gore = x < r0 ? .5 : 1.1 + clamp01(1 - Math.abs(x + .125 - mid) / 9) * .9;
    for (let z = Z0; z < DF - 1e-6; z += .25) { if (pitIn(x + .125) && z + .125 >= PZ0) continue; topQ(mb, x, z, x + .25, z + .25, yD, floorCol(x + .125, z + .125, 0, gore)); }
  }
  frontQ(mb, a, yD - 1.4, b, yD, DF, RGB(P.dark));
  for (let lx = r0 + 3.5; lx < b - 1; lx += 7.4) {
    const ly = yD + 4.6, lz = -5.0;
    R.fill(lx - .1, ly + .2, lz - .1, lx + .1, rH - .2, lz + .1, P.beamDark);
    R.fill(lx - .3, ly, lz - .3, lx + .3, ly + .2, lz + .3, P.shade);
    boxQ(glow, lx - .2, ly - .46, lz - .2, lx + .2, ly - .02, lz + .2, [1, 1, 1]);
    lamps.push({ x: lx, y: ly, z: lz + 2.4 });
  }
  G.emit(near, { jitter: .12 });
  R.emit(near, { jitter: .12 });
  return slab;
}

// ---------------- 역회전 컨베이어 (파트 revBelt) ----------------
// 한 방향으로 run초 → 경광등 깜빡(warn초 전부터) → slow초 동안 멈춤 → stop초 정지 → slow초 동안 반대로 빨라짐 → 반대 방향 run초 …
// 컨베이어 속도(lay.belts의 v)를 바꾸면 level.beltAt이 그대로 읽어 위에 선 모두(주인공·적·조각)를 밂. 함정처럼 stage.traps에 들어가 매 프레임 update·draw
const M4 = mat4.create(), I4 = mat4.create();
export class BeltReverser {
  // list: buildFactoryMesh가 돌려준 belts 중 rev 있는 것 ({ mesh 쇠 살, beacon 경광등 머리, rev = lay.belts 항목 })
  constructor(list) { this.list = list.map((e, i) => ({ mesh: e.mesh, beacon: e.beacon, bt: e.rev, t: i * 1.7, dir: 1, ph: 0, flash: 0 })); this.x = 0; this.z = 0; }
  update(dt, game) {
    const C = FACTORY.revBelt, cyc = C.run + C.slow * 2 + C.stop;
    for (const e of this.list) {
      const t0 = e.t;
      e.t += dt;
      if (e.t >= cyc) { e.t -= cyc; e.dir = -e.dir; }
      const t = e.t;
      const k = t < C.run ? 1 : t < C.run + C.slow ? 1 - (t - C.run) / C.slow : t < C.run + C.slow + C.stop ? 0 : -(t - C.run - C.slow - C.stop) / C.slow;
      e.bt.v = e.bt.v0 * e.dir * k;
      e.ph += e.bt.v * dt;
      const warn = t >= C.run - C.warn && t < cyc - C.slow;
      e.flash = warn ? (Math.sin(game.time * 15) > 0 ? 1 : .3) : 0;
      // 경고 시작: 쇳소리 + 작은 정보 글씨 (화면 근처일 때만)
      if (t0 < C.run - C.warn && t >= C.run - C.warn && game.camX > e.bt.a - 8 && game.camX < e.bt.b + 8) {
        const p = game.player;
        game.sfx?.('clang');
        game.texts.add(Math.max(e.bt.a + 1, Math.min(e.bt.b - 1, p.x)), (game.stage.floorBase?.(p.x) ?? 0) + 2.6, 1, '컨베이어 역회전', 'back');
      }
    }
  }
  draw(r, game) {
    const C = FACTORY.revBelt;
    for (const e of this.list) {
      if (e.bt.b < game.camX - game.viewHalf - 6 || e.bt.a > game.camX + game.viewHalf + 6) continue;
      mat4.identity(M4); mat4.translate(M4, ((e.ph % 1) + 1) % 1, 0, 0);
      r.drawMesh(e.mesh, M4, null, 0);
      const f = e.flash;
      r.drawMesh(e.beacon, I4, f ? [C.beacon[0] * f, C.beacon[1] * f, C.beacon[2] * f, 1] : [.3, .15, .06, 1], 0);
    }
  }
}
