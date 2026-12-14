// 아지트(차고) 장면: 무너져 가는 뉴욕 벽돌 건물 1층 차고를 앞에서 잘라 본 디오라마 (기준: docs/art/ref/hideout_garage.webp)
// 왼쪽 = 녹슨 선반의 전리품·낡은 소파, 가운데 = 반쯤 열린 셔터 너머 폐허 거리·샌드백·역기 드는 골든 드래곤(뱀돌이),
// 뒷벽 오른쪽 = 코르크판 현상수배 포스터, 오른쪽 = 작업대·공구판·충전대 위의 볼트. 버튼은 main.js가 화면 위에 띄움 (anchor 좌표 제공)
import { mat4 } from './math.js';
import { VoxGrid, MeshBuilder } from './voxel.js';
import { grid, box, cyl, line, h3, vnoise, mixC, shadeC, emitGrid } from './env.js';
import { heroModelKey, getModel } from './models.js';
import { ENEMIES, TROPHIES } from './config.js';
import { Actor, PART_ORDER } from './actor.js';

// 아지트(실내): 흐린 환경광 + 천장 전등 세 개의 따뜻한 불빛
// 환경광은 낮게 → 전등 아래만 밝고 구석·윗벽·천장은 어둡게
const HIDEOUT_LIGHT = { sky: [.19, .175, .175], ground: [.13, .105, .085], sun: [.14, .115, .1] };   // [nycvis] 구석이 새까맣게 묻히지 않게 조금 밝고 따뜻하게 (참고 그림 hideout_garage)
// [nycvis] 바닥 물웅덩이: 노이즈 크기·문턱, 젖은 색, 전등 아래 비치는 빛 색·범위(m)
const HIDEOUT_FLOOR = { puddleK: .07, puddle: .7, wet: 0x262a2e, glint: 0xd8a868, glintR: 2.2 };
const LAMP_X = [-5.0, 1.0, 5.2], LAMP_Y = 3.5, LAMP_Z = -1.0;
const LAMP_LIGHT = { r: 4.6, k: 3.4, c: [1, .72, .42] };   // 전등 불빛 (반경 m, 세기, 색): 좁고 강하게
const MID_LAMP = { z: 0.3, k: 2.0, r: 4.0 };                // 가운데 전등만: 빛 중심을 앞으로, 세기 낮춤 (현상수배 게시판이 덜 밝게)
const EXTRA_LIGHTS = [
  { x: 4.95, y: 1.75, z: -2.45, r: 2.6, k: 2.4, c: [1, .7, .4] },     // 작업대 등 (펄리수 쪽)
  { x: 1.3, y: 2.6, z: 1.8, r: 3.6, k: 3.0, c: [1, .84, .64] },        // 주인공 조명: 앞 위쪽에서 골든 드래곤이 잘 보일 만큼만 비춤 (너무 세면 하얗게 날아감)
  { x: -2.4, y: 1.1, z: -2.3, r: 3.8, k: 1.5, c: [.55, .62, .74] },   // 셔터 틈으로 들어오는 바깥 햇빛
  { x: -2.4, y: 3.0, z: -6.0, r: 7.5, k: 1.6, c: [.8, .8, .82] },     // 바깥 거리 (흐린 낮)
];
// 바깥 공기 원근: 안개 색 = 흐린 낮 하늘 (방 안 최대 거리 ≈ 17.6m 보다 먼 곳만 흐려짐)
const HAZE = { color: [0.84, 0.79, 0.71], near: 20.5, far: 38 };   // 지평선 근처 하늘과 같은 먼지 낀 크림색
const SKY = { low: [0.92, 0.86, 0.76], high: [0.76, 0.77, 0.8], y0: -3.4, y1: 2.6, z: -26 };   // 하늘 그라데이션 (지평선 → 위)
const SUN = { x: -7, y: 7, z: -15, r: 22, k: 1.5, c: [1, .9, .74] };          // 바깥 햇빛 (폐허 정면을 비춤)

const M = mat4.create(), PM = mat4.create(), TMP = [0, 0, 0], TMP2 = [0, 0, 0];
const DARK = [0.04, 0.04, 0.05, 0.92];      // 아직 모르는 적·못 얻은 전리품: 검은 실루엣
const GLOW = [1, .85, .3, .25];

// ---------------------------------------------------------------- 배치 (m)
const ROOM = { x0: -7.4, x1: 7.4, back: -3.2, front: 2.8, H: 5.3 };
const DOOR = { x0: -4.0, x1: -0.8, h: 3.2, open: 2.65 };     // 거의 다 올라간 셔터 (아래 2.65m가 뚫림)
const HERO = [1.25, 0.15], BOT = [5.55, -1.0];
// [pearlvanity] 손거울을 보며 화장 고치는 인간형 펄리수: yaw = 바라보는 방향, at = 충전대 자리에서 옮김
//  armF/handF(립스틱)·armB/handB(손거울)·head = [rz(앞으로), rx(옆으로)], hip = 골반 기울기, cycle = 바르기 → 쉼 한 바퀴(초, 앞 dabPart만큼 바름)
//  stick = 립스틱 기울기, glass = 손거울 [rz, ry] (손 끝 기준), light = 펄리수를 비추는 화장대 불빛
const VANITY_LIGHT = { x: 5.2, y: 2.3, z: .6, r: 2.6, k: 2.2, c: [1, .78, .6] };
const VANITY = { yaw: -2.0, at: [.1, .1], armF: [.45, .12], handF: [2.3, .05], armB: [.95, -.1], handB: [1.6, .2], head: [.08, .28], hip: .06, cycle: 3.4, dabPart: .7, dabSpeed: 9, stick: 3.14, glass: [3.14, 0] };
const AI_HUB = { at: [3.55, 2.05, -0.75], yaw: -.35, job: [3.35, .62, -.8], eye: [2.2, 2.2, 2.05, -1],
  lit: [1, .94, .8, .34], lamp: [2.4, 1.7, .6, -1], lampDim: [.9, .6, .25, -1], blink: 1.4 };   // [aibright] 갈색 게시판 앞에서 묻히지 않게: 몸·팔을 밝은 크림빛으로 섞음(lit — 빛 계산 뒤 색에 섞는 비율 a), 머리 위 안테나 등(lamp ↔ lampDim, blink초마다 깜빡) (2026-12-08 사용자 "Ai 캐릭터의 색상을 조금 더 밝게 처리하던가 조명을 줘야 보일거 같아")   // [tutmain] 시스템 AI: 떠 있는 자리·돌림·고치는 부품 자리(벤치 위)·눈 빛(정점색 × 세기, 빛 계산 없음)
const SHELF_X = -6.65, SHELF_DX = 0.72, SHELF_Y = [2.06, 1.26, 0.46], SHELF_Z = -2.62;
const BOARD = { x0: 0.45, x1: 4.45, y0: 1.38, y1: 3.72 };   // 코르크판
const POSTER_S = 0.7;                                          // 포스터 크기 배율

// 색
const BRICK = [0x7e4636, 0x8a4e3a, 0x6e3e30, 0x965a44, 0x744032];
const MORT = 0x6e6258, PLASTER = 0xa89a86, PAINT = 0x5a6650;
const RUST = [0x6e4028, 0x7a4a2e, 0x5e3622, 0x865436];
const STEEL = 0x4a4844, CONC = [0x7a756e, 0x706b64, 0x827c74];
const jit = (c, k, a, b, d) => shadeC(c, 1 - k + h3(a, b, d) * k * 2);

export const POSTERS = ['grunt', 'thrower', 'charger', 'bomber', 'shield', 'brute', 'ninja', 'biker', 'boss', 'cyborg'];

export class Hideout {
  constructor(r) {
    this.r = r; this.t = 0;
    this.vp = mat4.create(); this.proj = mat4.create(); this.view = mat4.create();
    this.eye = [0, 3.7, 12.5];
    this.look = [0, 2.35, -1.2];
    this.parts = [];                 // 땀방울·불꽃 파티클 [x,y,z,vx,vy,vz,life,r,g,b,size]
    this.pbuf = new Float32Array(400 * 7);
    // 가운데 전등은 뒤 게시판에 너무 붙어 있어 빛을 앞(운동 공간) 쪽으로 옮기고 조금 약하게 (게시판이 눈부시지 않게)
    this.lights = [...LAMP_X.map((x, i) => ({ x, y: LAMP_Y - 0.3, z: LAMP_Z, ...LAMP_LIGHT, ...(i === 1 ? MID_LAMP : {}) })), ...EXTRA_LIGHTS, SUN];
    this.motes = Array.from({ length: 90 }, (_, i) => ({ l: i % 3, a: Math.random() * 6.3, r: Math.random(), y: Math.random() * 3.2, v: .03 + Math.random() * .06 }));   // 불빛 속 먼지
    this.mbuf = new Float32Array(90 * 7);
    const t0 = performance.now();
    this.buildStatic();
    this.buildMs = Math.round(performance.now() - t0);
    const stub = { r, time: 0 };     // Actor가 필요로 하는 최소한의 game
    this.hero = new Actor(stub, heroModelKey(), { hp: 1, team: 'hero' });
    this.botKey = null;
  }

  // ---------------------------------------------------------------- 고정 장면 (몇 개의 큰 메시로 합침)
  buildStatic() {
    const r = this.r, m = this.m = {}, mb = new MeshBuilder();
    const add = (g, s, x, y, z) => emitGrid(mb, g, s, x, y, z, { jitter: .1 });
    this.buildRoom(add);
    const mbO = new MeshBuilder();
    this.buildOutside(add, (g, s, x, y, z) => emitGrid(mbO, g, s, x, y, z, { jitter: .08 }));
    this.buildLeft(add);
    this.buildCenter(add);
    this.buildRight(add);
    m.static = mb.build(r);
    m.outside = mbO.build(r);

    // 움직이거나 상태에 따라 색이 바뀌는 것
    const vox = (w, h, d, s, origin, paint) => { const g = new VoxGrid(w, h, d), b = new MeshBuilder(); paint(g); emitGrid(b, g, s, -origin[0] * s, -origin[1] * s, -origin[2] * s, { jitter: .08, cull: false }); return b.build(r); };
    m.band = vox(1, 1, 1, 1, [0, 0, 0], g => g.set(0, 0, 0, 0xffffff));   // 하늘 띠 한 칸 (크기는 행렬로)
    // 셔터 앞 바닥에 비치는 바깥 빛
    m.spill = vox(30, 1, 22, 0.1, [0, 0, 0], g => { for (let x = 0; x < 30; x++) for (let z = 0; z < 22; z++) if (z < 6 + (x > 4 && x < 26 ? 16 - Math.abs(x - 15) * .5 : 0)) g.set(x, 0, z, 0xffffff); });
    // 샌드백 (위 고리 기준으로 흔들림)
    m.bag = vox(6, 22, 6, 0.1, [3, 22, 3], g => {
      cyl(g, 'y', 3, 3, 2.7, 0, 10, (x, y, z) => y === 0 || y === 10 ? 0x4a1e18 : (x + y * 3 + z) % 11 === 0 ? 0x6a2a22 : h3(x, y, z) < .12 ? 0xa89a74 : 0x8a3428);
      for (let y = 11; y < 22; y++) g.set(3, y, 3, y % 2 ? 0x5a5650 : 0x7a7670);   // 사슬
      g.set(2, 11, 3, 0x5a5650); g.set(4, 11, 3, 0x5a5650);
    });
    // [tutmain] 시스템 AI (장식 — 사용자 "아지트는 이전과 똑같이 하고 AI는 그냥 장식적인 요소로 뭔가 일을 하고 잇는 느낌만"): 녹슨 둥근 몸·빛나는 흰 눈 둘·옆 귀 원판·턱 판, 몸 아래 긴 집게팔 (원화 docs/art/system_ai/ai2_hub.webp)
    const AIC = { body: [0x9a8466, 0x8e7a5e, 0xa28c6c], rust: 0x74462e, seam: 0x5e5040, rim: 0x4e463c, arm: 0x7e6c54, joint: 0x5a5044 };
    m.aiBody = vox(16, 16, 16, .04, [8, 8, 8], g => {
      for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) for (let z = 0; z < 16; z++) {
        const d = Math.hypot(x - 7.5, y - 7.5, z - 7.5); if (d > 7.6) continue;
        let c = AIC.body[Math.floor(h3(x, y, z) * 3)];
        if (h3(x >> 1, y >> 1, z + 9) < .16 && y < 11) c = AIC.rust;                  // 녹 얼룩 (아래쪽에 흘러내림)
        if (x === 7 || (y === 11 && d > 6.4)) c = AIC.seam;                            // 판 이음매
        if (y <= 3 && x >= 5 && x <= 10) c = AIC.rim;                                  // 턱 판
        if (z <= 3 && Math.hypot(y - 8, x - 7.5) < 3.2 && d > 6.2) c = AIC.rim;         // 옆 귀 원판 (-z 쪽)
        g.set(x, y, z, c);
      }
      for (const ex of [4.5, 10.5]) for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) { const k = Math.hypot(x - ex, y - 9); if (k < 2.7 && k >= 2) g.set(x, y, 15, AIC.rim), g.set(x, y, 14, AIC.rim); }   // 눈 테
      for (let x = 6; x <= 9; x++) g.set(x, 9, 15, AIC.rim);                            // 눈 사이 다리
    });
    m.aiEyes = vox(16, 16, 2, .04, [8, 8, -7], g => { for (const ex of [4.5, 10.5]) for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) if (Math.hypot(x - ex, y - 9) < 1.9) g.set(x, y, 0, 0xf2eee4); });   // 빛나는 흰 눈 (몸 앞면 바로 앞)
    m.aiAnt = vox(3, 7, 3, .04, [1, 0, 1], g => { box(g, 1, 0, 1, 1, 4, 1, AIC.joint); box(g, 0, 5, 0, 2, 6, 2, 0xfff0c0); });   // [aibright] 안테나 (끝 2칸 = 등, 따로 빛나게 그림)
    m.aiAntTip = vox(3, 2, 3, .04, [1, 0, 1], g => box(g, 0, 0, 0, 2, 1, 2, 0xfff0c0));
    m.aiSeg = vox(3, 12, 3, .04, [1, 12, 1], g => { box(g, 0, 0, 0, 2, 11, 2, AIC.arm); box(g, 0, 0, 0, 2, 1, 2, AIC.joint); box(g, 0, 10, 0, 2, 11, 2, AIC.joint); });   // 팔 마디 (위 끝 기준, 아래로 0.48 m)
    m.aiClaw = vox(2, 6, 2, .04, [1, 6, 1], g => { box(g, 0, 2, 0, 1, 5, 1, AIC.arm); g.set(0, 0, 0, AIC.joint); g.set(0, 1, 0, AIC.joint); g.set(1, 1, 0, AIC.joint); });   // 집게 한쪽
    m.aiJob = vox(9, 6, 9, .05, [4, 0, 4], g => { for (let x = 0; x < 9; x++) for (let y = 0; y < 6; y++) for (let z = 0; z < 9; z++) { const d = Math.hypot(x - 4, y, z - 4); if (d < 4.5 && !(y > 3 && x > 3 && x < 6)) g.set(x, y, z, h3(x, y, z) < .25 ? AIC.rust : AIC.body[1]); } });   // 고치는 중인 쪼개진 둥근 부품 (벤치 위)
    // 역기 (z 방향으로 긴 봉 + 원판)
    m.barbell = vox(3, 3, 34, 0.06, [1.5, 1.5, 17], g => { g.fill(1, 1, 0, 1, 1, 33, 0xb8bcc2); g.fill(1, 1, 4, 1, 1, 6, 0x6a6a66); g.fill(1, 1, 27, 1, 1, 29, 0x6a6a66); });
    m.plate = vox(2, 11, 11, 0.06, [1, 5.5, 5.5], g => { for (let y = 0; y < 11; y++) for (let z = 0; z < 11; z++) { const d = (y - 5) ** 2 + (z - 5) ** 2; if (d <= 26) { g.set(0, y, z, d <= 2 ? 0x8a8f96 : d > 20 ? 0x2e2e30 : 0x1e1e22); g.set(1, y, z, d <= 2 ? 0x8a8f96 : 0x1e1e22); } } });
    // 충전 표시칸, 정비 팔
    m.bar = vox(1, 1, 1, 0.06, [0.5, 0, 0], g => g.set(0, 0, 0, 0x6ab86a));
    m.arm = vox(3, 3, 18, 0.06, [1.5, 1.5, 0], g => { g.fill(0, 0, 0, 2, 2, 17, 0x6a6a66); g.fill(0, 0, 0, 2, 2, 2, 0x3a3836); g.fill(0, 0, 15, 2, 2, 17, 0x8a6a3a); g.set(1, 1, 17, 0xd8c890); });
    // 포스터 종이 (보스는 붉은 테두리)
    const paper = boss => g => { g.fill(0, 0, 0, 19, 25, 0, 0xd0c4a4); for (let i = 0; i < 20; i++) for (let j = 0; j < 26; j++) { if (h3(i, j, 3) < .06) g.set(i, j, 0, 0xb8aa88); if (i === 0 || i === 19 || j === 0 || j === 25 || (boss && (i === 1 || i === 18 || j === 1 || j === 24))) g.set(i, j, 0, boss ? 0x8a2e24 : 0xa89a78); } g.set(9, 25, 0, 0x8a2e24); g.set(10, 25, 0, 0x8a2e24); };
    m.poster = vox(20, 26, 1, 0.05, [10, 0, 0], paper(false));
    m.posterBoss = vox(20, 26, 1, 0.05, [10, 0, 0], paper(true));
    // 전리품 모델 (기존에 없는 것)
    m.medal = vox(7, 11, 1, 0.05, [3.5, 0, 0.5], g => {
      g.fill(1, 6, 0, 2, 10, 0, 0xa83a32); g.fill(4, 6, 0, 5, 10, 0, 0x3a5a8a);
      for (let y = 0; y < 6; y++) for (let x = 0; x < 7; x++) if ((x - 3) ** 2 + (y - 2.5) ** 2 <= 9) g.set(x, y, 0, (x - 3) ** 2 + (y - 2.5) ** 2 <= 2 ? 0xfff3a0 : 0xe8b82a);
    });
    m.goldball = vox(5, 5, 5, 0.05, [2.5, 0, 2.5], g => { for (let z = 0; z < 5; z++) for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if ((x - 2) ** 2 + (y - 2) ** 2 + (z - 2) ** 2 <= 5) g.set(x, y, z, 0xf2c230); });
    m.lighter = vox(4, 7, 2, 0.05, [2, 0, 1], g => { g.fill(0, 0, 0, 3, 4, 1, 0x3a3a3a); g.fill(0, 5, 0, 3, 5, 1, 0xb6bcc4); g.fill(1, 6, 0, 2, 6, 1, 0xff8a1f); });
    m.key = vox(9, 4, 1, 0.05, [4.5, 0, 0.5], g => { g.fill(0, 0, 0, 3, 3, 0, 0xa83a32); g.fill(4, 1, 0, 8, 2, 0, 0xc8ccd2); g.set(7, 0, 0, 0xc8ccd2); });
    m.stand = vox(6, 1, 4, 0.05, [3, 1, 2], g => g.fill(0, 0, 0, 5, 0, 3, 0x2a221c));
    // [pearlvanity] 펄리수 엔딩 뒤: 인간형 펄리수가 화장을 고치는 전신 거울(유리 면이 +x를 봄) + 손에 든 립스틱
    m.mirror = vox(2, 11, 7, 0.035, [1, 0, 3.5], g => {   // 손거울: 아래 손잡이 + 둥근 거울 (유리 면이 +x를 봄)
      g.fill(0, 0, 3, 1, 3, 3, 0x7a5632);
      for (let y = 4; y < 11; y++) for (let z = 0; z < 7; z++) { const d = (y - 7) ** 2 + (z - 3) ** 2; if (d > 11) continue;
        g.set(0, y, z, d > 6 ? 0xb89848 : 0x6a4a2a);
        g.set(1, y, z, d > 6 ? 0xc8a850 : (y - z + 9) % 5 === 0 ? 0xeef4f8 : 0xa4b4c0); }
    });
    m.lipstick = vox(2, 6, 2, 0.03, [1, 0, 1], g => { g.fill(0, 0, 0, 1, 3, 1, 0xc8a040); g.fill(0, 4, 0, 1, 5, 1, 0xd0202e); });
  }

  // 벽돌 벽 칠하기: 3가지 벽돌 + 움푹한 줄눈, 금, 벗겨진 회벽, 아래쪽 바랜 초록 칠 (u = 벽을 따라가는 좌표)
  brickAt(u, y, seed) {
    const row = (y / 3) | 0;
    if (y % 3 === 2 || (u + (row & 1) * 3) % 6 === 5) return -3;                 // 줄눈 (앞칸 비움)
    let c = BRICK[(h3(((u + (row & 1) * 3) / 6) | 0, row, seed) * BRICK.length) | 0];
    const paintTop = 12 + Math.floor(vnoise(u * .15, 0, seed + 4) * 3);
    if (y < paintTop && vnoise(u * .12, y * .12, seed + 2) > .28) c = mixC(PAINT, c, .18 + h3(u, y, seed) * .12);   // 초록 칠 (군데군데 벗겨짐)
    else if (vnoise(u * .08, y * .08, seed + 5) > .66) c = jit(PLASTER, .05, u, y, seed);                         // 남은 회벽
    if (y < 4) c = shadeC(c, .78);
    return c;
  }
  // 벽 한 장: 길이 n칸(0.1m) × 높이 hN, 위가 들쭉날쭉. axis 'x' = 뒷벽, 'z' = 옆벽. 반환 그리드 (두께 2칸: 0 = 바깥, 1 = 안쪽 면)
  wall(n, hN, seed, hole) {
    const g = grid(n, hN + 4, 2);
    for (let u = 0; u < n; u++) {
      const top = hN - 1 - Math.floor(vnoise(u * .06, 1, seed) * 9 + vnoise(u * .3, 2, seed) * 3);
      for (let y = 0; y <= top; y++) {
        if (hole && hole(u, y)) continue;
        const c = this.brickAt(u, y, seed);
        g.set(u, y, 0, c === -3 ? MORT : shadeC(c, .8));
        if (c !== -3) g.set(u, y, 1, c);
      }
      for (let y = top + 1; y < top + 1 + (vnoise(u * .2, 3, seed) > .55 ? 2 : 0); y++) g.set(u, y, 1, CONC[u % 3]);   // 위에 얹힌 콘크리트 조각
    }
    // 금: 위에서 아래로 갈라짐 (어두운 줄)
    for (let k = 0; k < n / 60; k++) { let u = 10 + Math.floor(h3(k, 1, seed) * (n - 20)), y = hN - 8; for (let i = 0; i < 26 && y > 4; i++) { if (g.get(u, y, 1) >= 0) g.set(u, y, 1, 0x2a221e); y--; u += h3(i, k, seed) < .5 ? -1 : 1; } }
    return g;
  }

  buildRoom(add) {
    const R = ROOM, W = Math.round((R.x1 - R.x0) * 10), HN = R.H * 10;
    // 뒷벽 (셔터 구멍)
    const hole = (u, y) => { const x = R.x0 + u / 10; return x >= DOOR.x0 && x < DOOR.x1 && y < DOOR.h * 10; };
    const back = this.wall(W, HN + 4, 11, hole);
    add(back, .1, R.x0, 0, R.back - .2);
    // 옆벽: 앞으로 갈수록 낮게 무너짐 (자른 단면)
    for (const [x, sd] of [[R.x0 - .2, 21], [R.x1, 31]]) {
      const n = 46, g = grid(2, HN + 4, n);
      for (let k = 0; k < n; k++) {
        const top = Math.floor((HN - 2) - (k / n) ** 1.6 * 34 - vnoise(k * .2, 5, sd) * 5);
        for (let y = 0; y <= top; y++) { const c = this.brickAt(k, y, sd); for (const t of [0, 1]) { const inner = sd === 21 ? 1 : 0; if (c === -3 && t === inner) continue; g.set(t, y, k, c === -3 ? MORT : t === inner ? c : shadeC(c, .8)); } }
      }
      add(g, .1, x, 0, R.back - .2);
    }
    // 바닥: 콘크리트 판 (앞쪽 단면이 보이게 0.5m 두께), 기름 얼룩·금
    const FW = W + 4, FD = Math.round((R.front - R.back) * 10) + 2, fl = grid(FW, 5, FD);
    for (let x = 0; x < FW; x++) for (let z = 0; z < FD; z++) {
      const edge = z >= FD - 2 && vnoise(x * .3, 9, 7) > .6;
      for (let y = 0; y < 5; y++) {
        if (edge && y === 4) continue;
        let c = y === 4 ? jit(vnoise(x * .12, z * .12, 3) > .55 ? CONC[0] : CONC[1], .025, x, z, 1) : (y % 2 ? 0x5e5852 : (x >> 2) % 3 === 0 ? 0x6e4a3a : 0x66605a);
        if (y === 4 && vnoise(x * .25, z * .25, 8) > .76) c = mixC(c, 0x2a2622, .45);                                  // 기름 얼룩
        if (y === 4) {                                                                                                 // [nycvis] 물웅덩이: 짙은 젖은 면 + 전등 아래는 따뜻한 빛이 비침 (참고 그림의 반짝이는 웅덩이)
          const p = vnoise(x * HIDEOUT_FLOOR.puddleK, z * HIDEOUT_FLOOR.puddleK * 1.4, 21);
          if (p > HIDEOUT_FLOOR.puddle && z > 6 && z < FD - 4) {
            const wx = R.x0 - .2 + x / 10, lit = Math.max(0, 1 - Math.min(...LAMP_X.map(lx => Math.abs(wx - lx))) / HIDEOUT_FLOOR.glintR);
            c = mixC(c, HIDEOUT_FLOOR.wet, p > HIDEOUT_FLOOR.puddle + .03 ? .62 : .35);
            if (lit > 0 && p > HIDEOUT_FLOOR.puddle + .05 && h3(x, z, 41) < .35 + lit * .4) c = mixC(c, HIDEOUT_FLOOR.glint, lit * .55);
          }
        }
        fl.set(x, y, z, c);
      }
    }
    for (let k = 0; k < 9; k++) { let x = Math.floor(h3(k, 2, 3) * FW), z = Math.floor(h3(k, 3, 3) * FD); for (let i = 0; i < 30; i++) { if (fl.get(x, 4, z) >= 0) fl.set(x, 4, z, 0x3a3632); x += h3(i, k, 4) < .5 ? 1 : 0; z += h3(i, k, 5) < .5 ? 1 : -1; if (z < 0 || z >= FD) break; } }   // 금
    for (let x = 0; x < 9; x++) for (let z = 0; z < 3; z++) fl.set(16 + x + 70, 4, FD - 8 + z, x % 2 ? 0x1a1816 : 0x4a4640);   // 바닥 배수구
    add(fl, .1, R.x0 - .2, -.4, R.back - .2);
    // 천장 보 (녹슨 I빔) + 위에 얹힌 깨진 슬래브, 벽을 따라가는 배관
    for (const z of [-3.0, -2.0]) {
      const n = W + 4, g = grid(n, 4, 2);
      for (let x = 0; x < n; x++) for (let y = 0; y < 4; y++) for (let t = 0; t < 2; t++) if (y === 0 || y === 3 || t === 1) g.set(x, y, t, (x % 14 === 0 && y === 3) ? 0x8a8478 : jit(RUST[(x >> 3) % 4], .06, x, y, t));
      add(g, .1, R.x0 - .2, 4.85, z);
    }
    for (const x of [-7.3, 0.2, 7.2]) { const g = grid(2, 3, 26); for (let z = 0; z < 26; z++) { g.set(0, 0, z, RUST[1]); g.set(1, 0, z, RUST[2]); g.set(0, 2, z, RUST[0]); g.set(1, 2, z, RUST[1]); g.set(0, 1, z, RUST[2]); } add(g, .1, x, 5.15, -3.2); }
    // 배관: 뒷벽 위를 따라 가로 2줄 + 오른쪽으로 내려오는 관
    const pipe = grid(W, 4, 4);
    cyl(pipe, 'x', 1.5, 1.5, 1.2, 0, W - 1, x => (x % 30 < 2 ? 0x3a3836 : 0x6a6a64));
    cyl(pipe, 'x', 2.5, 2.5, .8, 0, W - 1, x => (x % 30 < 2 ? 0x3a3836 : RUST[1]));
    add(pipe, .1, R.x0, 4.45, R.back);
    const vp = grid(3, 44, 3); cyl(vp, 'y', 1.5, 1.5, 1.1, 0, 43, y => (y % 12 === 0 ? 0x3a3836 : 0x6a6a64)); add(vp, .1, 4.45, 0, R.back);
    // 천장 전등 줄
    for (const x of LAMP_X) { const g = grid(1, 10, 1); for (let y = 0; y < 10; y++) g.set(0, y, 0, 0x1a1a1a); add(g, .1, x - .05, LAMP_Y + .35, LAMP_Z); }
  }

  // 셔터 + 셔터 너머 바깥 (먼지 낀 폐허 거리, 안보다 밝은 안개빛)
  buildOutside(add, addO) {
    const D = DOOR, R = ROOM, w = Math.round((D.x1 - D.x0) * 10);
    // 반쯤 올라간 셔터 (가로 골, 녹) + 위 감김 통 + 옆 철제 틀
    const sh = grid(w + 4, 22, 5);
    const SH = Math.round((D.h - D.open) * 10);   // 셔터 판 높이 (칸)
    for (let x = 0; x < w; x++) for (let y = 0; y < SH; y++) {
      const c = y % 2 ? 0x7a6e62 : 0x5e554c, rust = vnoise(x * .15, y * .2, 4);
      sh.set(x + 2, y, 1, rust > .55 ? mixC(c, RUST[(x + y) % 4], .8) : c);
    }
    for (let x = 0; x < w + 4; x++) for (let y = SH; y < SH + 4; y++) for (let z = 0; z < 5; z++) sh.set(x, y, z, y === SH || z === 4 ? 0x3e3a34 : jit(RUST[2], .06, x, y, z));
    for (const x of [0, 1, w + 2, w + 3]) for (let y = 0; y < SH; y++) for (let z = 0; z < 3; z++) sh.set(x, y, z, 0x3e3a34);
    for (let x = 4; x < w; x++) if (h3(x, 1, 2) < .5) sh.set(x, 0, 2, 0x8a8478);   // 손잡이 부분
    add(sh, .1, D.x0 - .2, D.open, R.back - .3);
    for (const x of [D.x0 - .2, D.x1]) { const g = grid(2, D.open * 10, 3); box(g, 0, 0, 0, 1, D.open * 10 - 1, 2, 0x3e3a34); add(g, .1, x, 0, R.back - .3); }
    // 바깥 (셔터 틈으로 보이는 풍경). 카메라가 높아 틈으로는 아래쪽만 보이므로 땅을 지평선 쪽으로 낮춰
    // 먼 폐허 층들이 틈 안에 하늘과 함께 들어오게 함 (디오라마식 원근). 먼 층일수록 안개(HAZE)가 하늘색으로 흐리게 함
    const near = grid(55, 2, 18);
    for (let x = 0; x < 55; x++) for (let z = 0; z < 18; z++) {
      let c = vnoise(x * .15, z * .15, 2) > .55 ? 0x8a8072 : 0x7e766a;
      if (vnoise(x * .4, z * .4, 5) > .8) c = 0x5e5850;
      near.set(x, 0, z, c);
      if (h3(x, z, 9) < .05) near.set(x, 1, z, h3(x, z, 3) < .5 ? 0x7a4a3a : 0x8a847a);
    }
    addO(near, .2, -9, -.2, R.back - 3.6);
    const gY = z => z > -6.8 ? 0 : -Math.min(3.3, (-6.8 - z) * .55);      // 먼 땅 높이 (지평선 쪽으로 내려감)
    this.gY = gY;
    const S = .4, fx0 = -13, fz0 = -26, FW = 36, FD = 49, fg = grid(FW, 11, FD);
    for (let x = 0; x < FW; x++) for (let z = 0; z < FD; z++) {
      const wz = fz0 + z * S, top = Math.max(0, Math.floor((gY(wz) + 4 + (vnoise(x * .3, z * .3, 6) - .5) * .35) / S));
      for (let y = 0; y <= top; y++) fg.set(x, y, z, y === top ? (vnoise(x * .25, z * .25, 7) > .6 ? 0x9a8c78 : 0x8c806e) : 0x6e665a);
    }
    addO(fg, S, fx0, -4, fz0);
    // 폐허 건물: 들쭉날쭉 무너진 지붕선, 뚫린 창(하늘이 비침), 층 띠, 삐져나온 철근, 한쪽이 무너진 부분
    const ruin = (x, z, w, h, seed, col, vs = .25, collapse = 0) => {
      const D = 4, g = grid(w, h + 3, D), dark = shadeC(col, .62);
      for (let u = 0; u < w; u++) {
        let top = h - 1 - Math.floor(vnoise(u * .35, 0, seed) * h * .22 + (h3(u, 1, seed) < .2 ? 2 : 0));
        if (collapse && u > w * .55) top = Math.min(top, Math.floor(h * .35 + (w - u) * (h * .9 / w)) - (h3(u, 2, seed) < .3 ? 2 : 0));   // 무너진 쪽
        for (let y = 0; y <= top; y++) for (let t = 0; t < D; t++) {
          const win = y % 5 >= 2 && y % 5 <= 3 && u % 3 === 1 && y < top - 1 && u > 0 && u < w - 1;
          if (win && h3(u, y, seed) < .65) continue;                               // 뚫린 창
          g.set(u, y, t, win ? dark : y % 5 === 0 ? shadeC(col, .85) : (t === D - 1 && (u + y) % 7 === 0 ? shadeC(col, 1.08) : col));
        }
        if (h3(u, 3, seed) < .18) for (let k = 1; k <= 1 + (u % 3); k++) g.set(u, top + k, D - 2, 0x4a3a30);   // 철근
      }
      addO(g, vs, x, gY(z) - .2, z);
    };
    // 1층(가까움, 짙은 갈색) → 2층 → 고가도로 → 3층(스카이라인) → 4층(거의 하늘색)
    ruin(-8.4, -9.4, 14, 13, 1, 0x4e362c, .25, 1); ruin(-0.6, -9.8, 10, 10, 2, 0x46362e);
    ruin(-7.6, -13.2, 12, 16, 3, 0x6a5444, .25, 1); ruin(-4.4, -13.8, 9, 12, 4, 0x72604e); ruin(-2.0, -12.9, 11, 15, 5, 0x664e40);
    { // 고가도로: 상판 + 난간 + 기둥, 가운데가 끊겨 철근이 늘어짐
      const g = grid(60, 16, 4);
      for (let x = 0; x < 60; x++) {
        if (x >= 26 && x < 33) { if (x === 26 || x === 32) for (let y = 9; y < 13; y++) g.set(x, y, 2, 0x4a3a30); continue; }
        for (let t = 0; t < 4; t++) { g.set(x, 12, t, 0x7a7268); g.set(x, 13, t, 0x8a8278); }
        if (x % 3) g.set(x, 14, 0, 0x6e665e);
        if (x % 14 === 5) for (let y = 0; y < 12; y++) for (let t = 1; t < 3; t++) g.set(x, y, t, 0x7e766c), g.set(x + 1, y, t, 0x726a62);
      }
      addO(g, .25, -12.5, gY(-16.5) - .3, -16.5);
    }
    for (let k = 0; k < 8; k++) ruin(-12 + k * 1.55, -20 - (k % 2) * .8, 5 + (k % 3), 8 + (k * 7) % 9, 20 + k, 0x8a7e70, .25, k % 3 === 0);   // 스카이라인
    for (let k = 0; k < 7; k++) ruin(-13 + k * 2.2, -24, 7 + (k % 2) * 2, 4 + (k * 3) % 5, 40 + k, 0x9a9084, .35);           // 가장 먼 층
    // 첨탑 빌딩 (계단식으로 좁아지는 탑 + 안테나)
    { const g = grid(9, 44, 5); for (let y = 0; y < 44; y++) { const r2 = y < 20 ? 4 : y < 28 ? 3 : y < 34 ? 2 : y < 38 ? 1 : 0; for (let a = 4 - r2; a <= 4 + r2; a++) for (let b = 0; b < 5; b++) if (r2 || b === 2) g.set(a, y, b, (y % 4 === 2 && r2 > 1 && a % 2 === 1 && b === 4) ? 0x5e5850 : 0x8a8276); } addO(g, .1, -4.3, gY(-19.5) - .2 + 1.6, -19.5); }
    // 옥상 물탱크 (다리 4개 + 나무 통 + 원뿔 지붕)
    { const g = grid(11, 14, 11); for (const [a, b] of [[1, 1], [9, 1], [1, 9], [9, 9]]) for (let y = 0; y < 6; y++) g.set(a, y, b, 0x2e2622); for (let a = 1; a <= 9; a++) { g.set(a, 5, 1, 0x2e2622); g.set(a, 5, 9, 0x2e2622); } for (let y = 6; y < 11; y++) cyl(g, 'y', 5.5, 5.5, 4.6, y, y, y === 8 ? 0x3a2e26 : 0x5a4434); for (let y = 11; y < 14; y++) cyl(g, 'y', 5.5, 5.5, 4.6 - (y - 10) * 1.5, y, y, 0x46362a); addO(g, .08, -1.6, gY(-13) - .2 + 15 * .25 - .3, -12.4); }
    this.outsideCar = [D.x0 + 0.6, -8.0, gY(-8.0)];
    this.outsideBarrier = [D.x1 - 0.8, -4.4];
  }

  // 왼쪽: 녹슨 철제 선반(전리품), 낡은 소파, 팔레트 탁자, 깔개, 타이어, 기름통
  buildLeft(add) {
    const x0 = SHELF_X - .45, w = 31, hgt = 30, d = 6;
    const g = grid(w, hgt, d);
    for (const ux of [0, 15, 30]) for (const uz of [0, 5]) for (let y = 0; y < hgt; y++) g.set(ux, y, uz, y % 3 === 0 ? 0x2e2a26 : jit(0x6a5e52, .05, ux, y, uz));   // 구멍 뚫린 기둥
    for (const sy of [...SHELF_Y, 2.86]) { const y = Math.round(sy * 10) - 1; for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) g.set(x, y, z, z === d - 1 ? 0x5a4e44 : jit(vnoise(x * .3, y, 2) > .6 ? RUST[1] : 0x7a6e60, .06, x, y, z)); }
    add(g, .1, x0, 0, SHELF_Z - .35);
    // 맨 위 칸: 탄약 상자·공구함·라디오
    const topY = 2.86;
    const crate = (x, w2, h2, col) => { const c = grid(w2, h2, 4); box(c, 0, 0, 0, w2 - 1, h2 - 1, 3, (xx, yy) => (yy === h2 - 1 ? shadeC(col, 1.1) : xx === 0 || xx === w2 - 1 ? shadeC(col, .75) : col)); add(c, .1, x, topY, SHELF_Z - .3); };
    crate(x0 + .15, 7, 4, 0x5a6248); crate(x0 + .95, 6, 3, 0x7a3a30); crate(x0 + 1.7, 7, 4, 0x55595a); crate(x0 + 2.5, 5, 3, 0x5a6248);
    // 깔개 (붉은 무늬) + 낡은 소파 + 팔레트 탁자
    const rug = grid(30, 1, 22);
    for (let x = 0; x < 30; x++) for (let z = 0; z < 22; z++) { const bd = x < 2 || x > 27 || z < 2 || z > 19, pat = ((x >> 1) + (z >> 1)) % 4 === 0; rug.set(x, 0, z, bd ? 0xa08a6a : pat ? 0x5a2a22 : jit(0x7a3a2e, .05, x, z, 1)); }
    add(rug, .1, -4.95, .005, -2.45);
    const sofa = grid(22, 9, 9), S0 = 0x6a3a2e;
    box(sofa, 0, 0, 0, 21, 4, 8, (x, y) => (y === 4 ? shadeC(S0, 1.08) : S0));             // 앉는 곳
    box(sofa, 0, 5, 0, 21, 8, 2, (x, y) => (y === 8 ? shadeC(S0, 1.1) : S0));              // 등받이
    box(sofa, 0, 5, 0, 1, 6, 8, shadeC(S0, .9)); box(sofa, 20, 5, 0, 21, 6, 8, shadeC(S0, .9));   // 팔걸이
    for (let x = 2; x < 20; x++) for (let z = 3; z < 9; z++) if (h3(x, z, 4) < .12) sofa.set(x, 4, z, 0xa89a74);        // 해진 천
    for (let x = 11; x < 18; x++) for (let y = 2; y < 9; y++) if (sofa.get(x, y, 1) >= 0 || y > 4) sofa.set(x, y, y > 4 ? 0 : 8, 0xa8986e);   // 걸쳐 놓은 담요
    box(sofa, 4, 5, 3, 8, 7, 4, 0x8a7a56);                                                  // 쿠션
    add(sofa, .1, -4.75, 0, -2.4);
    const pal = grid(10, 4, 7);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 10; x++) for (let z = 0; z < 7; z++) if (y % 2 ? z % 3 !== 2 : (x <= 1 || x >= 8 || x === 4 || x === 5)) pal.set(x, y, z, jit(y % 2 ? 0x8a7050 : 0x6e5a40, .06, x, y, z));
    pal.set(2, 4 - 1, 2, 0xb8b4aa); box(pal, 6, 3, 3, 7, 3, 4, 0x4e5a3a);
    add(pal, .1, -4.05, 0, -1.15);
    { const mug = grid(2, 3, 2); box(mug, 0, 0, 0, 1, 1, 1, 0xb8b4aa); add(mug, .06, -3.8, .4, -.95); const th = grid(2, 5, 2); box(th, 0, 0, 0, 1, 4, 1, 0x4e5a3a); add(th, .06, -3.4, .4, -.95); }
    // 타이어 더미 + 기대 놓은 타이어
    const tire = (x, y, z) => { const t = grid(8, 3, 8); for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) { const dd = Math.hypot(a - 3.5, b - 3.5); if (dd < 4 && dd > 1.8) for (let k = 0; k < 3; k++) t.set(a, k, b, (a + b + k) % 4 ? 0x222220 : 0x2e2e2c); } add(t, .1, x, y, z); };
    for (let k = 0; k < 4; k++) tire(-7.1 + (k % 2) * .03, k * .3, 1.0);
    { const t = grid(3, 8, 8); for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) { const dd = Math.hypot(a - 3.5, b - 3.5); if (dd < 4 && dd > 1.8) for (let k = 0; k < 3; k++) t.set(k, a, b, dd < 2.4 ? 0x6a6a64 : 0x222220); } add(t, .1, -6.25, 0, 1.2); }
    // 기름통 (바랜 빨강)
    { const j = grid(4, 6, 3); box(j, 0, 0, 0, 3, 4, 2, (x, y) => (x === 0 && y < 4 ? 0x5a2a22 : 0x7a3a30)); j.set(1, 5, 1, 0x3a3836); add(j, .1, -3.95, 0, -2.85); }
  }

  // 가운데: 샌드백 틀, 고무 매트, 벤치, 케틀벨, 원판, 타이어
  buildCenter(add) {
    // 샌드백 틀: 녹슨 기둥 + 가로 팔 + 받침
    const f = grid(9, 34, 4);
    for (let y = 0; y < 34; y++) for (let x = 0; x < 2; x++) for (let z = 1; z < 3; z++) f.set(x, y, z, y % 8 === 0 ? 0x3a3632 : jit(RUST[(y >> 3) % 4], .05, x, y, z));
    for (let x = 0; x < 9; x++) for (let y = 31; y < 33; y++) for (let z = 1; z < 3; z++) f.set(x, y, z, RUST[1]);
    line(f, 1, 26, 2, 6, 31, 2, RUST[2]); box(f, 0, 0, 0, 4, 0, 3, 0x3a3632);
    add(f, .1, -0.95, 0, -2.35);
    // 고무 매트 (붉은 테두리)
    const mat = grid(32, 1, 24);
    for (let x = 0; x < 32; x++) for (let z = 0; z < 24; z++) { const bd = x < 2 || x > 29 || z < 2 || z > 21; mat.set(x, 0, z, bd ? 0x7a3a30 : (x % 8 === 0 || z % 8 === 0) ? 0x2a2a2a : jit(0x3a3a38, .05, x, z, 2)); }
    add(mat, .1, -0.35, .006, -1.2);
    // 낮은 벤치 (수건 올린 나무 상자) + 케틀벨 + 기대 놓은 원판 + 타이어 2개
    const bench = grid(8, 6, 5); box(bench, 0, 0, 0, 7, 5, 4, (x, y, z) => (y === 5 ? 0x8a7050 : (x + y) % 4 === 0 ? 0x5e4a36 : 0x6e5a42)); box(bench, 1, 5, 1, 5, 5, 3, 0xb8b0a0); add(bench, .1, 2.55, 0, -1.05);
    const kb = grid(6, 7, 6); cyl(kb, 'y', 3, 3, 2.8, 0, 3, 0x2e2e2c); for (let y = 4; y < 7; y++) { kb.set(1, y, 3, 0x2e2e2c); kb.set(5, y, 3, 0x2e2e2c); } kb.set(2, 6, 3, 0x2e2e2c); kb.set(3, 6, 3, 0x2e2e2c); kb.set(4, 6, 3, 0x2e2e2c); kb.set(3, 4, 3, 0x2e2e2c);
    add(kb, .06, 2.7, .006, .35);
    for (const [x, z] of [[3.05, -0.35], [3.15, -0.15]]) { const p = grid(2, 9, 9); for (let y = 0; y < 9; y++) for (let zz = 0; zz < 9; zz++) { const dd = (y - 4) ** 2 + (zz - 4) ** 2; if (dd <= 17) p.set(0, y, zz, dd <= 2 ? 0x6a6a64 : 0x1e1e22), p.set(1, y, zz, 0x1e1e22); } add(p, .06, x, 0, z); }
    for (let k = 0; k < 2; k++) { const t = grid(8, 3, 8); for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) { const dd = Math.hypot(a - 3.5, b - 3.5); if (dd < 4 && dd > 1.8) for (let kk = 0; kk < 3; kk++) t.set(a, kk, b, (a + b) % 4 ? 0x222220 : 0x2e2e2c); } add(t, .1, -0.5, k * .3, -1.0); }
  }

  // 오른쪽: 코르크판(현상수배), 작업대·서랍장·공구판·선반, 충전대, 전원함
  buildRight(add) {
    const B = BOARD, bw = Math.round((B.x1 - B.x0) * 10), bh = Math.round((B.y1 - B.y0) * 10);
    const board = grid(bw, bh, 1);
    for (let x = 0; x < bw; x++) for (let y = 0; y < bh; y++) {
      const fr = x < 2 || x >= bw - 2 || y < 2 || y >= bh - 2;
      board.set(x, y, 0, fr ? jit(0x4e3a28, .05, x, y, 1) : jit(vnoise(x * .3, y * .3, 4) > .5 ? 0x8e7048 : 0x9a7a52, .06, x, y, 2));
    }
    for (let k = 0; k < 7; k++) { const x = 3 + Math.floor(h3(k, 1, 8) * (bw - 8)), y = 3 + Math.floor(h3(k, 2, 8) * (bh - 7)); for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) board.set(x + a, y + b, 0, 0xc8bc9c); board.set(x + 1, y + 2, 0, 0x8a2e24); }   // 쪽지·압정
    add(board, .1, B.x0, B.y0, ROOM.back);
    // 작업대 (나무 상판, 쇠 다리) + 서랍장 + 바이스·공구
    const bx0 = 4.65, bwN = 25, bench = grid(bwN, 10, 7);
    for (let x = 0; x < bwN; x++) for (let z = 0; z < 7; z++) { bench.set(x, 9, z, jit(0x7a5e40, .06, x, z, 3)); bench.set(x, 8, z, 0x4e3c2a); }
    for (const x of [0, 1, bwN - 2, bwN - 1]) for (let y = 0; y < 8; y++) for (const z of [0, 6]) bench.set(x, y, z, STEEL);
    box(bench, 1, 0, 1, 7, 7, 6, (x, y, z) => (z === 6 && (y === 2 || y === 5) ? 0x3a3a36 : z === 6 && x === 4 && (y === 3 || y === 6) ? 0x8a8478 : 0x5a6248));   // 서랍장
    add(bench, .1, bx0, 0, ROOM.back);
    { const v = grid(4, 4, 3); box(v, 0, 0, 0, 3, 2, 2, 0x3a4a5a); box(v, 1, 3, 0, 2, 3, 2, 0x3a4a5a); add(v, .1, bx0 + 1.9, 1.0, ROOM.back + .25); }
    // 공구판 (구멍 뚫린 판 + 공구 실루엣) + 위 선반의 상자들
    const pw = 23, ph = 14, peg = grid(pw, ph, 2);
    for (let x = 0; x < pw; x++) for (let y = 0; y < ph; y++) peg.set(x, y, 0, (x % 2 === 0 && y % 2 === 0) ? 0x5a4a38 : 0x8a6e4c);
    const tool = (x, y0, y1, c, head) => { for (let y = y0; y <= y1; y++) peg.set(x, y, 1, c); if (head) { peg.set(x - 1, y1, 1, c); peg.set(x + 1, y1, 1, c); } };
    [[2, 3, 10, 0x8a8a84, 1], [4, 5, 11, 0x8a8a84, 1], [6, 4, 10, 0x8a8a84, 1], [9, 2, 9, 0x6a3a2e, 0], [9, 10, 11, 0x5a5a56, 1], [12, 4, 11, 0x8a8a84, 1], [14, 3, 9, 0x7a3a30, 1]].forEach(t => tool(...t));
    for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) { const dd = Math.hypot(a - 2.5, b - 2.5); if (dd < 3 && dd > 1.5) peg.set(16 + a, 5 + b, 1, 0x7a3a2e); }   // 감긴 전선
    add(peg, .1, bx0 + .15, 1.25, ROOM.back);
    const sh = grid(pw, 1, 4); box(sh, 0, 0, 0, pw - 1, 0, 3, STEEL); add(sh, .1, bx0 + .15, 2.75, ROOM.back);
    const boxC = (x, w2, h2, col) => { const c = grid(w2, h2, 3); box(c, 0, 0, 0, w2 - 1, h2 - 1, 2, (xx, yy) => (yy === h2 - 1 ? shadeC(col, 1.12) : col)); add(c, .1, x, 2.85, ROOM.back + .05); };
    boxC(bx0 + .2, 6, 4, 0x5a6248); boxC(bx0 + .9, 5, 3, 0x7a3a30); boxC(bx0 + 1.5, 7, 4, 0x55595a);
    // 작업 등 (꺾인 팔 + 갓)
    { const l = grid(8, 12, 3); line(l, 1, 0, 1, 1, 6, 1, 0x3a3836); line(l, 1, 6, 1, 6, 10, 1, 0x3a3836); box(l, 4, 9, 0, 7, 11, 2, 0x4e4a44); box(l, 0, 0, 0, 2, 0, 2, 0x2e2c2a); add(l, .1, bx0 + .2, 1.0, ROOM.back + .3); }
    // 충전대: 둥근 받침 + 바랜 경고 줄무늬 테 + 흐린 청록 표시등, 전원함과 케이블
    const pad = grid(16, 2, 16);
    for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) {
      const dd = Math.hypot(x - 7.5, z - 7.5), a = Math.atan2(z - 7.5, x - 7.5);
      if (dd > 7.8) continue;
      pad.set(x, 0, z, 0x2e2e2c);
      pad.set(x, 1, z, dd > 6.3 ? (Math.floor((a + 3.2) * 3) % 2 ? 0xa89040 : 0x262422) : dd > 5.6 ? (Math.floor((a + 3.2) * 5) % 3 === 0 ? 0x3a7a7a : 0x3a3a38) : 0x46443e);
    }
    add(pad, .1, BOT[0] - .8, 0, BOT[1] - .8);
    const pbox = grid(5, 12, 4); box(pbox, 0, 0, 0, 4, 11, 3, (x, y, z) => (z === 3 && y >= 8 && y <= 10 && x >= 1 && x <= 3 ? 0x1a2a22 : z === 3 && y === 6 ? 0xa89040 : 0x55595a)); add(pbox, .1, 6.75, 0, -1.75);
    const cab = grid(18, 2, 4); for (let x = 0; x < 18; x++) { cab.set(x, 0, (x >> 2) % 2 ? 1 : 2, 0x7a3a2e); cab.set(x, 0, (x >> 2) % 2 ? 2 : 3, 0x222220); } add(cab, .1, 5.2, .005, -1.7);
    // 충전 구역 바닥 표시 (바랜 황토 줄)
    const fl = grid(30, 1, 24); for (let x = 0; x < 30; x++) for (let z = 0; z < 24; z++) if ((x < 1 || x > 28 || z < 1 || z > 22) && h3(x, z, 4) > .12) fl.set(x, 0, z, 0x9a8240); add(fl, .1, 4.45, .004, -2.05);
  }

  // 메타 상태(본 적, 해금, 전리품)와 볼트 모델 반영
  setState(meta, botModel, unlockedBosses) {
    this.meta = meta;
    if (this.botKey !== botModel) { this.botKey = botModel; this.bot = new Actor({ r: this.r, time: 0 }, botModel, { hp: 1, team: 'hero' }); }
    this.vanity = botModel === 'pearl_android';   // [pearlvanity] 펄리수 엔딩 뒤 인간형 펄리수 = 손거울 보며 화장 고치기
    this.baseLights ??= this.lights; this.lights = this.vanity ? [...this.baseLights, VANITY_LIGHT] : this.baseLights;
    this.known = new Set([...(meta.seen || []), ...Object.keys(meta.stats || {}).filter(k => k.startsWith('boss_')).map(k => k.slice(5))]);
    this.bossOk = new Set(unlockedBosses);
  }

  // 버튼을 붙일 월드 좌표 (전리품 선반 위 / 주인공 머리 위 / 현상수배 판 위 / 볼트 머리 위 / 셔터 문 위 = 현상수배)
  anchors() {
    return {
      hero: [HERO[0] + .55, 1.75, HERO[1] + .3],   // [uipulp] 이름표 지시선 끝(점)이 주인공 어깨에 닿게
      bot: [BOT[0] + .1, this.vanity ? 2.8 : 2.45, BOT[1]],   // [pearlvanity] 인간형은 키가 커서 이름표를 위로
      wanted: [BOARD.x1 + .05, BOARD.y1 + .38, ROOM.back + .1],
      trophy: [SHELF_X + 1.05, 3.45, SHELF_Z],
      door: [(DOOR.x0 + DOOR.x1) / 2, DOOR.open + .15, ROOM.back + .1],   // 셔터 문(바깥 풍경) 위
      ai: [AI_HUB.at[0], AI_HUB.at[1] + .45, AI_HUB.at[2]],   // [aichat] 시스템 AI 머리 위 (말풍선 꼬리 끝)
    };
  }

  // 월드 → 화면(px)
  project(p, W, H) {
    const v = this.vp;
    const cx = v[0] * p[0] + v[4] * p[1] + v[8] * p[2] + v[12], cy = v[1] * p[0] + v[5] * p[1] + v[9] * p[2] + v[13], cw = v[3] * p[0] + v[7] * p[1] + v[11] * p[2] + v[15];
    return [(cx / cw * 0.5 + 0.5) * W, (1 - (cy / cw * 0.5 + 0.5)) * H];
  }

  emit(x, y, z, vx, vy, vz, life, c, size) { if (this.parts.length < 400) this.parts.push([x, y, z, vx, vy, vz, life, (c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255, size]); }

  update(dt) {
    this.t += dt; this.dtLast = dt;
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p[6] -= dt; if (p[6] <= 0) { this.parts.splice(i, 1); continue; }
      p[4] -= 9 * dt; p[0] += p[3] * dt; p[1] += p[4] * dt; p[2] += p[5] * dt;
      if (p[1] < 0.02) { p[1] = 0.02; p[3] *= .5; p[5] *= .5; p[4] = 0; }
    }
    // 용접 불꽃 (작업대 정비 팔 끝 → 볼트 어깨)
    if (!this.vanity && Math.random() < dt * 14) for (let k = 0; k < 3; k++) this.emit(BOT[0] + .3, 1.6, BOT[1] - .15, (Math.random() - .5) * 2.5, Math.random() * 2.2, (Math.random() - .3) * 1.5, .35 + Math.random() * .3, Math.random() < .5 ? 0xfff3a0 : 0xffb03a, .04);
  }

  // 역기 들기: 한 번에 2.6초 (가슴 → 머리 위 → 잠깐 버팀 → 내림)
  heroPose() {
    const P = this.hero.parts, cyc = (this.t % 2.6) / 2.6;
    let u;
    if (cyc < 0.12) u = 0;                                   // 무릎 굽혀 준비
    else if (cyc < 0.34) u = (cyc - 0.12) / 0.22;            // 밀어올림
    else if (cyc < 0.55) u = 1;                              // 버팀
    else if (cyc < 0.85) u = 1 - (cyc - 0.55) / 0.3;         // 내림
    else u = 0;
    const e = u * u * (3 - 2 * u);
    const dip = cyc < 0.12 ? Math.sin(cyc / 0.12 * Math.PI) : 0;
    P.armF.rz = P.armB.rz = 0.3 + e * 2.75;
    P.handF.rz = P.handB.rz = 2.3 * (1 - e) + 0.05;
    P.legF.rz = P.legB.rz = 0.1 + dip * 0.45; P.shinF.rz = P.shinB.rz = -dip * 0.8;
    P.torso.rz = -0.06 * e; P.head.rz = 0.12 * e - 0.05;
    // 다 들어올린 순간 땀
    if (cyc > 0.34 && cyc < 0.36 && !this.sweated) {
      this.sweated = true;
      for (let k = 0; k < 6; k++) this.emit(HERO[0] + (Math.random() - .5) * .3, 1.95, HERO[1] + .05, (Math.random() - .5) * 2, 1.5 + Math.random() * 1.5, (Math.random() - .5) * 1.5, .9, 0xbfe6ff, .05);
      this.repPulse = 1;
    }
    if (cyc > 0.5) this.sweated = false;
  }

  // [pearlvanity] 2026-12-06 사용자 "펄리수 엔딩을 보고나면 여기에 인간형 펄리수가 거울을 보면서 화장을 고치고 있는 모습으로": 충전대 위에서
  //  한 손에 든 손거울을 얼굴 앞에 들고 들여다보며, 다른 손으로 립스틱을 바름(톡톡 · 가끔 손을 내리고 입술을 다무는 쉼). 수치는 VANITY
  drawVanity(r, m) {
    const V = VANITY, P = this.bot.parts, t = this.t, cyc = (t % V.cycle) / V.cycle, rest = cyc >= V.dabPart, dab = rest ? 0 : Math.sin(t * V.dabSpeed);
    for (const k in P) { P[k].rz = 0; P[k].rx = 0; }
    P.armF.rz = V.armF[0] + dab * .04; P.armF.rx = V.armF[1]; P.handF.rz = V.handF[0] + dab * .1; P.handF.rx = V.handF[1];   // 립스틱 쥔 손: 입술로
    if (rest) { P.armF.rz -= .5; P.handF.rz -= .9; }                                                                            // 쉼: 손을 내리고 입술을 다묾
    P.armB.rz = V.armB[0]; P.armB.rx = V.armB[1]; P.handB.rz = V.handB[0]; P.handB.rx = V.handB[1];                             // 손거울 든 손: 얼굴 앞
    P.head.rz = V.head[0] + (rest ? .08 : 0); P.head.rx = V.head[1] + (rest ? Math.sin(t * 2.2) * .08 : 0);                     // 쉬는 동안 고개를 갸웃
    P.torso.rx = V.hip; P.legF.rz = .05; P.legB.rz = -.1; P.shinB.rz = .14;                                                      // 짝다리
    const root = this.drawActor(this.bot, BOT[0] + V.at[0], BOT[1] + V.at[1], V.yaw, 1, null, 0.2);
    const hl = this.bot.model.handLen;
    this.bot.partMatrix('handF', root, PM); mat4.translate(PM, 0, -hl * .75, 0); mat4.rotateZ(PM, V.stick); r.drawMesh(m.lipstick, PM);
    this.bot.partMatrix('handB', root, PM); mat4.translate(PM, 0, -hl * .8, 0); mat4.rotateZ(PM, V.glass[0]); mat4.rotateY(PM, V.glass[1]); r.drawMesh(m.mirror, PM);
  }

  botPose() {
    const P = this.bot.parts, s = Math.sin(this.t * 1.6);
    if (this.botKey === 'rb_scorpion') { for (const k in P) P[k].rz = 0; P.armF.rz = .15 + s * .05; P.armB.rz = .15 - s * .05; return; }   // [scorpmate] 동료 전갈: 집게만 까딱
    P.armF.rz = 0.05 + s * 0.02; P.armB.rz = 0.0 - s * 0.02; P.handF.rz = P.handB.rz = 0.25;
    P.torso.rz = -0.12; P.head.rz = -0.32 + s * 0.03;
    P.legF.rz = P.legB.rz = 0; P.shinF.rz = P.shinB.rz = 0;
  }

  drawActor(a, x, z, yaw, scale = 1, tint = null, y = 0) {
    mat4.identity(M); mat4.translate(M, x, y, z); mat4.rotateY(M, yaw); mat4.scale(M, scale, scale, scale);
    for (const k of PART_ORDER) { a.partMatrix(k, M, PM); this.r.drawMesh(a.model.parts[k].mesh, PM, tint); }
    return M;
  }

  // [tutmain] 시스템 AI: 벤치 위에 떠서 몸을 까딱이며 집게팔로 쪼개진 부품을 고침 (가끔 불꽃). 말 걸기·창 없음
  drawAi(r, m) {
    const A = AI_HUB, t = this.t, bob = Math.sin(t * 1.7) * .05;
    const bx = A.at[0], by = A.at[1] + bob, bz = A.at[2];
    mat4.identity(M); mat4.translate(M, A.job[0], A.job[1], A.job[2]); r.drawMesh(m.aiJob, M, A.lit);
    mat4.identity(M); mat4.translate(M, bx, by, bz); mat4.rotateY(M, A.yaw + Math.sin(t * .6) * .12); mat4.rotateX(M, .25 + Math.sin(t * 1.3) * .05);
    r.drawMesh(m.aiBody, M, A.lit); r.drawMesh(m.aiEyes, M, A.eye);
    mat4.copy(PM, M); mat4.translate(PM, .05, .28, 0); mat4.rotateZ(PM, -.15); r.drawMesh(m.aiAnt, PM, A.lit);   // [aibright] 안테나 + 깜빡이는 등
    mat4.translate(PM, 0, .2, 0); r.drawMesh(m.aiAntTip, PM, (t % A.blink) < A.blink * .55 ? A.lamp : A.lampDim);
    // 팔: 몸 아래에서 내려와 두 번 꺾여 부품에 닿음 (작업 박자마다 콕콕)
    const work = Math.max(0, Math.sin(t * 5.5)) * .14;
    mat4.identity(PM); mat4.translate(PM, bx, by - .3, bz); mat4.rotateY(PM, A.yaw); mat4.rotateZ(PM, -.55);
    r.drawMesh(m.aiSeg, PM, A.lit);
    mat4.translate(PM, 0, -.48, 0); mat4.rotateZ(PM, .95 + work);
    r.drawMesh(m.aiSeg, PM, A.lit);
    mat4.translate(PM, 0, -.48, 0); mat4.rotateZ(PM, -.2 - work * .6);
    const g = .22 + Math.max(0, Math.sin(t * 5.5 + 1)) * .25;
    for (const sd of [-1, 1]) { mat4.copy(M, PM); mat4.rotateX(M, sd * g); r.drawMesh(m.aiClaw, M, A.lit); }
    mat4.point(TMP, PM, 0, -.22, 0);
    if (Math.sin(t * 5.5) > .96 && Math.random() < .5) for (let i = 0; i < 5; i++) this.emit(TMP[0], TMP[1], TMP[2], (Math.random() - .5) * 1.4, Math.random() * 1.6, (Math.random() - .5) * 1.2, .35 + Math.random() * .25, 0xffd890, .025);   // 용접 불꽃
  }
  // [goldtrophy] 클리어 특전 황금 대도끼: 전리품 선반 맨 위(상자들 앞)에 가로로 올려 둠 (못 얻었으면 검은 실루엣, 장착하면 깜빡임)
  drawGoldAxeTrophy(r, m, M, got, on) {
    const mesh = getModel(r, 'w_goldaxe').mesh, s = 0.72;
    const tint = got ? (on && Math.floor(this.t * 3) % 2 ? GLOW : null) : DARK;
    mat4.identity(M); mat4.translate(M, SHELF_X + 1.5 * SHELF_DX - 0.8, 2.9, SHELF_Z + 0.22); mat4.rotateZ(M, 0.06);
    mat4.scale(M, s, s, s);
    r.drawMesh(mesh, M, tint);
  }
  put(mesh, x, y, z, yaw = 0, s = 1, tint = null) {
    mat4.identity(M); mat4.translate(M, x, y, z); if (yaw) mat4.rotateY(M, yaw); if (s !== 1) mat4.scale(M, s, s, s);
    this.r.drawMesh(mesh, M, tint);
  }

  render(aspect) {
    const r = this.r, m = this.m;
    mat4.perspective(this.proj, 38 * Math.PI / 180, aspect, 0.5, 80);
    mat4.lookAt(this.view, this.eye, this.look, [0, 1, 0]);
    mat4.multiply(this.vp, this.proj, this.view);
    r.begin(this.vp, this.eye, { sky: [0.03, 0.025, 0.025], fog: HAZE.color, fogNear: HAZE.near, fogFar: HAZE.far, light: HIDEOUT_LIGHT, lights: this.lights, near: 0.5, far: 80, focus: [0, 0, -1], shadowK: 0.55, look: 'hideout' });   // [ps5vis] look: 그래픽 V2 장면 이름
    mat4.identity(M); r.drawMesh(m.static, M);
    // 바깥: 녹슨 폐차·바리케이드
    this.put(getModel(r, 'car2').mesh, this.outsideCar[0], this.outsideCar[2], this.outsideCar[1], 0.35, .75, [.86, .78, .64, .16]);
    // 하늘: 지평선 쪽 밝은 크림 → 위로 갈수록 살짝 차가운 회색 (조명·안개와 무관한 색 띠)
    for (let i = 0; i < 12; i++) { const t = i / 11, y = SKY.y0 + (SKY.y1 - SKY.y0) * i / 12, c = SKY.low.map((v, k) => v + (SKY.high[k] - v) * Math.pow(t, .8));
      mat4.identity(M); mat4.translate(M, -18, y, SKY.z); mat4.scale(M, 22, (SKY.y1 - SKY.y0) / 12 + .01, 1); r.drawMesh(m.band, M, [c[0], c[1], c[2], 1]); }
    // 바깥 풍경: 햇빛 쪽으로 살짝 밝게 (먼 것은 안개가 하늘색으로 흐리게 함)
    mat4.identity(M); r.drawMesh(m.outside, M, [.86, .78, .64, .07]);
    this.put(getModel(r, 'barrier').mesh, this.outsideBarrier[0], 0, this.outsideBarrier[1], 1.4, 1, [.86, .78, .64, .12]);
    // 간판: 셔터 위 페인트 간판, 코르크판 위 '현상수배'
    // 전등 갓 (불빛이 깜빡이지 않게 고정)
    for (const lx of LAMP_X) { if (!m.lamp) m.lamp = getLamp(r); this.put(m.lamp, lx, LAMP_Y, LAMP_Z); }
    // 샌드백 (흔들림)
    mat4.identity(M); mat4.translate(M, -0.2, 3.15, -1.9); mat4.rotateZ(M, Math.sin(this.t * 1.3) * 0.06); mat4.rotateX(M, Math.sin(this.t * .9) * 0.03); r.drawMesh(m.bag, M);
    // 골든 드래곤(뱀돌이) + 역기
    this.heroPose();
    const yaw = -1.05;
    { const hk = heroModelKey(); if (this.hero.modelKey !== hk) this.hero = new Actor(this.hero.game, hk, { hp: 1, team: 'hero' }); }   // [trophy2] 옷장에서 옷을 바꾸면 바로 입음
    const root = this.drawActor(this.hero, HERO[0], HERO[1], yaw);
    const hm = this.hero.model;
    this.hero.partMatrix('handF', root, PM); mat4.point(TMP, PM, 0, -hm.handLen, 0);
    this.hero.partMatrix('handB', root, PM); mat4.point(TMP2, PM, 0, -hm.handLen, 0);
    mat4.identity(M); mat4.translate(M, (TMP[0] + TMP2[0]) / 2, (TMP[1] + TMP2[1]) / 2, (TMP[2] + TMP2[2]) / 2); mat4.rotateY(M, yaw);
    r.drawMesh(m.barbell, M);
    for (const dz of [-0.62, 0.62]) { mat4.copy(PM, M); mat4.translate(PM, 0, 0, dz); r.drawMesh(m.plate, PM); }
    this.drawAi(r, m);   // [tutmain] 시스템 AI (장식)
    // 볼트 충전 + 정비 팔 + 충전 표시
    this.botPose();
    if (this.vanity) this.drawVanity(r, m);
    else {
      if (this.bot) this.drawActor(this.bot, BOT[0], BOT[1], -1.75, 1, null, 0.2);
      mat4.identity(M); mat4.translate(M, 6.3, 1.0, -2.75); mat4.rotateY(M, -0.35); mat4.rotateX(M, -0.55 + Math.sin(this.t * 7) * .06); r.drawMesh(m.arm, M);
    }
    const charge = 0.5 + 0.5 * Math.sin(this.t * 0.8);
    for (let i = 0; i < 6; i++) if (i / 6 < charge) this.put(m.bar, 6.82 + i * 0.06, 0.92, -1.34);
    // 현상수배 포스터 (5×2, 모르는 적은 검은 실루엣, 보스는 붉은 테두리)
    POSTERS.forEach((k, i) => {
      const col = i % 5, row = Math.floor(i / 5);
      const x = BOARD.x0 + .55 + col * .73, y = row ? BOARD.y0 + .12 : BOARD.y0 + 1.18, z = ROOM.back + .11;
      const boss = !!ENEMIES[k].boss;
      this.put(boss ? m.posterBoss : m.poster, x, y, z, 0, POSTER_S);
      const known = this.known?.has(k) && (!boss || this.bossOk?.has(k) || this.known.has(k));
      const head = getModel(r, ENEMIES[k].model).parts.head;
      mat4.identity(M); mat4.translate(M, x, y + 0.2, z + 0.08); mat4.rotateY(M, -Math.PI / 2 + 0.25); const s = boss ? 0.42 : 0.46; mat4.scale(M, s, s, s);
      r.drawMesh(head.mesh, M, known ? null : DARK);
    });
    // 전리품 (녹슨 선반 세 칸)
    const tr = this.meta?.trophies || {}, eq = this.meta?.equip || [];
    let si = 0;
    TROPHIES.forEach((t, i) => {
      if (t.id === 'goldaxe') { this.drawGoldAxeTrophy(r, m, M, !!tr[t.id], eq.includes(t.id)); return; }   // [goldtrophy] 클리어 특전은 선반 맨 위에 따로 올려 둠
      if (t.a3) return;   // [alpha3] 엽기 전리품(칭호)은 선반 모형 없음 — 진열대 창에서만
      i = si++;
      const shelfY = SHELF_Y[Math.floor(i / 4)], x = SHELF_X + (i % 4) * SHELF_DX, z = SHELF_Z;
      const got = tr[t.id];
      this.put(m.stand, x, shelfY, z);
      const tint = got ? (eq.includes(t.id) && Math.floor(this.t * 3) % 2 ? GLOW : null) : DARK;
      let mesh = m[t.model];
      let s = 1, yaw = 0.3;
      if (!mesh) {
        if (t.model === 'hardhat') { mesh = getModel(r, 'boss').parts.head.mesh; s = 0.8; yaw = -1.2; }
        else { mesh = getModel(r, t.model).mesh; s = t.model === 'manhole' ? 0.8 : 0.55; yaw = 0; }
      }
      mat4.identity(M); mat4.translate(M, x, shelfY + 0.03, z); mat4.rotateY(M, yaw + Math.sin(this.t + i) * 0.15);
      if (t.model.startsWith('w_')) { mat4.translate(M, 0, 0.12, 0); mat4.rotateZ(M, 0.9); mat4.translate(M, -0.25, 0, 0); }
      mat4.scale(M, s, s, s);
      r.drawMesh(mesh, M, tint);
    });
    // 파티클
    const n = Math.min(this.parts.length, 400);
    for (let i = 0; i < n; i++) { const p = this.parts[i], o = i * 7; this.pbuf[o] = p[0]; this.pbuf[o + 1] = p[1]; this.pbuf[o + 2] = p[2]; this.pbuf[o + 3] = p[10] * Math.min(1, p[6] * 3); this.pbuf[o + 4] = p[7]; this.pbuf[o + 5] = p[8]; this.pbuf[o + 6] = p[9]; }
    r.drawInstances(this.pbuf, n);
    // 바닥에 비친 바깥 빛·전등 불빛 속 먼지 (반투명, 조명과 무관한 색)
    mat4.identity(M); mat4.translate(M, DOOR.x0 - 0.0, 0.012, ROOM.back); r.drawMesh(m.spill, M, [.62, .66, .74, 1], 0, .1);
    this.motes.forEach((d, i) => {
      d.y += d.v * (this.dtLast || .016); if (d.y > 3.2) d.y = 0;
      const lx = LAMP_X[d.l], rad = (0.12 + (LAMP_Y - d.y) * .5) * d.r * .9, a = d.a + this.t * .05;
      this.mbuf.set([lx + Math.cos(a) * rad, d.y + .1, LAMP_Z + Math.sin(a) * rad, .025, 1, .86, .62], i * 7);
    });
    r.drawInstances(this.mbuf, this.motes.length, .35, true);
    // 전구 빛 번짐 (갓 아래 밝은 점 + 흐린 후광)
    this.gbuf ??= new Float32Array(LAMP_X.length * 7); this.hbuf ??= new Float32Array(LAMP_X.length * 7);
    LAMP_X.forEach((lx, i) => { this.gbuf.set([lx, LAMP_Y - .02, LAMP_Z + .02, .13, 1, .93, .75], i * 7); this.hbuf.set([lx, LAMP_Y - .05, LAMP_Z + .02, .26, 1, .8, .52], i * 7); });
    r.drawInstances(this.hbuf, LAMP_X.length, .22, true);
    r.drawInstances(this.gbuf, LAMP_X.length, 1, true);
  }
}

// 산업용 돔 전등 (어두운 쇠 갓 + 따뜻한 전구)
function getLamp(r) {
  const g = new VoxGrid(11, 6, 11), b = new MeshBuilder();
  for (let y = 0; y < 6; y++) for (let x = 0; x < 11; x++) for (let z = 0; z < 11; z++) {
    const d = Math.hypot(x - 5, z - 5), rad = y < 2 ? 5.3 : 5.3 - (y - 1) * 1.1;
    if (d > rad) continue;
    if (y === 0) g.set(x, y, z, d > 4.3 ? 0x2e2c28 : d < 2.2 ? 0xffe6a8 : -1);
    else if (d > rad - 1.3 || y === 5) g.set(x, y, z, y === 1 ? 0x3e3a34 : 0x4a4640);
  }
  g.set(5, 1, 5, 0xffe6a8); g.set(5, 0, 5, 0xfff0c0);
  emitGrid(b, g, 0.08, -5.5 * 0.08, 0, -5.5 * 0.08, { jitter: .05, cull: false });
  return b.build(r);
}
