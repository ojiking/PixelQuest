// 보너스 스테이지 '캐딜락 돌진' — 챕터 보스를 잡은 뒤 폐허 뉴욕 대로를 캐딜락으로 질주하는 도파민 충전 스테이지
// 길에 서 있는 적·나무 상자는 들이받을수록 좋고(부품), 폭탄 드럼통은 피할수록 좋음(차 체력·감점).
// 결승 직전에 도망치는 폭주족을 따라잡아 들이받으면 큰 보너스. 주인공은 죽지 않음 (차가 대파되면 일찍 끝남)
// 조작: 차는 저절로 오른쪽으로 달림. D/→ 가속, A/← 감속(후진 없음), W/S/↑/↓ 차선 이동. 휴대폰은 조이스틱 그대로
// 수치는 config.js BONUS_ROAD. 마지막 폭주족 장면은 BikerChase 하나에 모아 둠 → 나중에 다른 캐릭터와의 쉬운 보스전으로 바꾸기 쉽게
import { mat4, clamp, rand, randi, weightedPick } from './math.js';
import { BONUS_ROAD as B, LANE, HEAT, TRAPS } from './config.js';
import { Enemy } from './enemy.js';
import { Prop } from './props.js';
import { getModel, WEAPON_MODEL } from './models.js';
import { CAD_WHEELS } from './env_models.js';
import { hexToRgb } from './voxel.js';

const M = mat4.create(), M2 = mat4.create(), MW = mat4.create(), P3 = [0, 0, 0];
const V = 0.045;                                   // 캐딜락 복셀 크기 (env_models.js)
const FLASH = [1, 1, 1, .6], BURNT = [.1, .08, .06, .5];
const BAND = hexToRgb(0xf0441e), BAND_D = hexToRgb(0xc03016);
const BLOOD_C = [[.78, .1, .12], [.62, .06, .09], [.88, .2, .16]];
// 좌석 (캐딜락 로컬 좌표, m): 운전석 = 먼 쪽(-z) 앞자리, 펄리수 = 가까운 쪽(+z) 뒷자리. y = 방석 윗면
const SEATS = { driver: { x: -.2, y: .72, z: -.47 }, rider: { x: -1.1, y: .72, z: .32 } };

// ---------------------------------------------------------------- 코스 배치 (적·상자·드럼통 묶음)
function planCourse(L) {
  const out = [], lanes = B.lanes;
  const zc = z => clamp(z, LANE.zMin + .3, LANE.zMax - .3);
  const en = (x, z, o = {}) => out.push({ kind: 'enemy', type: o.type ?? weightedPick(B.enemyMix), x, z: zc(z), panic: o.panic ?? Math.random() < B.panic.chance, cross: o.cross || 0 });
  const prop = (kind, x, z) => out.push({ kind, x, z: zc(z) });
  const end = L - B.biker.at - 10;
  let x = B.spawn.from, last = null;
  while (x < end) {
    let type = weightedPick(B.patterns);
    if (type === last) type = weightedPick(B.patterns);   // 같은 묶음이 줄줄이 나오지 않게
    last = type;
    const li = randi(0, 2), lz = lanes[li];
    let len = 0;
    switch (type) {
      case 'cluster': { const n = randi(3, 5); for (let i = 0; i < n; i++) en(x + rand(-1.4, 1.4), lz + rand(-.9, .9)); break; }
      case 'crates':
        if (Math.random() < .5) { for (let i = 0; i < 5; i++) prop('crate', x + i * 1.5, lz + rand(-.15, .15)); len = 6; }
        else { for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) prop('crate', x + i * 3 + j * 1.2, lanes[li === 0 ? i : 2 - i] + rand(-.2, .2)); en(x + 9, lanes[randi(0, 2)]); len = 9; }
        break;
      case 'slalom':   // 드럼통 두 개가 한쪽을 막고, 뚫린 차선엔 적 (번갈아 → 이리저리 꺾어 가며 치기)
        for (let i = 0; i < 3; i++) {
          const gap = i % 2 ? (li === 0 ? 2 : 0) : li, bx = x + i * 12;
          for (let k = 0; k < 3; k++) if (k !== gap) prop('barrel', bx + rand(-.3, .3), lanes[k] + rand(-.2, .2));
          en(bx + 1.5, lanes[gap] + rand(-.3, .3), { panic: false });
        }
        len = 26; break;
      case 'wall': {   // 길을 가로막은 적 일렬 + 한 칸은 드럼통
        const n = 6, bi = randi(1, n - 2);
        for (let i = 0; i < n; i++) { const z = LANE.zMin + .4 + i * (LANE.zMax - LANE.zMin - .8) / (n - 1); if (i === bi) prop('barrel', x, z); else en(x + rand(-.3, .3), z, { panic: false }); }
        break;
      }
      case 'crossers':   // 차가 다가오면 길을 건너 뛰어가는 적
        for (let i = 0; i < 3; i++) { const up = Math.random() < .5; en(x + i * 3.5, up ? LANE.zMin + .3 : LANE.zMax - .3, { cross: up ? 1 : -1, panic: false }); }
        len = 7; break;
      case 'brute':
        en(x + 1.5, lz, { type: 'brute', panic: false }); en(x - .8, lz - .7); en(x - .8, lz + .7);
        prop('crate', x + 4, lanes[(li + 1) % 3]);
        break;
      case 'gauntlet': {   // 차선마다 다른 것: 상자 줄 / 드럼통 / 적 무리
        const kinds = ['crate', 'barrel', 'enemy'].sort(() => Math.random() - .5);
        kinds.forEach((k, i) => {
          for (let j = 0; j < (k === 'barrel' ? 2 : 3); j++) {
            const xx = x + j * (k === 'barrel' ? 3.5 : 1.6);
            if (k === 'enemy') en(xx, lanes[i] + rand(-.3, .3), { panic: false }); else prop(k, xx, lanes[i] + rand(-.15, .15));
          }
        });
        len = 5; break;
      }
    }
    x += len + rand(B.spawn.gap[0], B.spawn.gap[1]);
  }
  // 폭주족 추격 구간: 드문드문 (추격을 방해하는 드럼통·치고 갈 적)
  for (let xx = end + 18; xx < L - 24; xx += rand(20, 28)) {
    const r = Math.random(), lz = lanes[randi(0, 2)];
    if (r < .4) { en(xx, lz); en(xx + 1, lz + rand(-.8, .8)); }
    else if (r < .7) prop('barrel', xx, lz);
    else for (let i = 0; i < 3; i++) prop('crate', xx + i * 1.5, lz);
  }
  return out.sort((a, b) => a.x - b.x);
}

// ---------------------------------------------------------------- 결승 직전 폭주족 추격 (나중에 쉬운 보스전으로 바꿀 자리)
class BikerChase {
  constructor(road) { this.road = road; this.state = 'wait'; this.e = null; }   // wait → flee → caught / escaped
  get result() { return this.state === 'caught' ? 'caught' : this.state === 'escaped' ? 'escaped' : this.state === 'flee' ? 'escaped' : 'none'; }
  update(dt) {
    const road = this.road, g = road.g, c = road.car, K = B.biker;
    if (this.state === 'wait' && c.x >= g.stage.L - K.at && !road.reason) {
      const e = new Enemy(g, 'biker', c.x + K.gap, c.z > 1 ? B.lanes[0] : B.lanes[2]);
      e.facing = 1; e.road = { tz: e.z, t: 0 }; e.weapon = null;
      g.actors.push(e); g.enemies.push(e);
      this.e = e; this.state = 'flee';
      g.banner('도망치는 폭주족 — 가속해서 들이받아라', 1.8);
      g.sfx?.('engine');
    }
    if (this.state !== 'flee') return;
    const e = this.e;
    if (e.dead || e.remove || !e.mounted) {   // 드럼통 폭발 등에 먼저 당함 → 잡은 걸로 침 (보너스는 들이받았을 때만)
      this.state = 'caught';
      if (!road.reason) road.finish('caught', K.endT);
      return;
    }
    const front = c.x + B.car.len / 2;
    if (!c.wreck && e.x - front < .45 && e.x > c.x - B.car.len / 2 && Math.abs(e.z - c.z) < B.car.wid / 2 + .45) this.ram();
    else if (e.x >= g.stage.L - 3) {        // 결승선 너머로 달아남
      this.state = 'escaped';
      e.remove = true; e.dead = true;
      g.texts.add(c.x + 4, 2.4, c.z, '폭주족이 달아났다', 'hurt');
    }
  }
  // 폭주족: 차보다 조금 느리게(가속하면 따라잡힘) 결승선 쪽으로 도망치며 차선을 바꿈. 바로 뒤에 차가 오면 옆 차선으로 피함 (공격 안 함)
  ai(e, dt) {
    const c = this.road.car, K = B.biker, R = e.road;
    R.t -= dt;
    const behind = e.x - c.x;
    if (R.t <= 0 || (behind < 9 && Math.abs(c.z - R.tz) < 1.2 && R.t < 1.2)) {
      R.t = rand(1.2, 2.2);
      const opts = B.lanes.filter(z => Math.abs(z - c.z) > 1.2);
      R.tz = (opts.length ? opts[randi(0, opts.length - 1)] : B.lanes[randi(0, 2)]) + rand(-K.weave, K.weave) * .3;
    }
    e.vx = this.road.reason && this.road.reason !== 'caught' ? K.speed * .7 : K.speed;
    e.vz = clamp((R.tz - e.z) * 2.4, -3.2, 3.2);
    e.state = 'walk'; e.facing = 1; e.revving = false;
    if (Math.random() < dt * 30) this.road.g.debris.puff(e.x - 1.0, .3, e.z, [0x6a6662, 0x8a8682], 1, 1.2, .12, .5, -0.1);
  }
  // 들이받기: 폭주족은 산산조각, 오토바이는 빙글빙글 날아가 떨어지며 폭발 + 슬로우 모션
  ram() {
    const road = this.road, g = road.g, c = road.car, e = this.e, K = B.biker, sp = Math.max(c.v, 12);
    this.state = 'caught';
    e.mounted = false;
    road.flyers.push({ model: 'moto', x: e.x + .3, y: .35, z: e.z, vx: sp * K.bike[0], vy: K.bike[1], vz: rand(-1, 1), a: 0, wa: rand(9, 13), b: 0, wb: rand(-4, 4) });
    road.roadKill(e, { label: '폭주족 들이받기', scrap: B.scrap.biker, mul: 1.5 });
    g.slowmo(K.slow[0], K.slow[1]);
    g.flashLight(e.x, 1.2, e.z, { r: 6, k: 1.2, life: .3 });
    g.shake(.7); g.sfx?.('crush'); g.sfx?.('heavy');
    road.finish('caught', K.endT);
  }
}

// ---------------------------------------------------------------- 보너스 스테이지 본체
export class BonusRoad {
  constructor(game, from) {
    this.g = game; this.from = from;                // 'chapter' | 'lab'
    const S = B.speed;
    this.car = { x: B.start, z: B.lanes[1], v: S.base * .5, vz: 0, hp: B.car.hp, yaw: 0, pitch: 0, by: 0, bv: 0, wheel: 0, flash: 0, blood: 0, trackT: 0, wreck: false, fxT: 0, lastV: S.base * .5 };
    this.stat = { kills: 0, crates: 0, barrels: 0, streak: 0, best: 0, types: {} };   // types: 적 종류별 깔아뭉갠 수 (결과 화면)
    this.streakT = 0;
    this.scrap0 = game.run.scrap;                   // 이번 보너스에서 번 부품 = 끝날 때 run.scrap - scrap0
    this.plan = planCourse(game.stage.L); this.pi = 0;
    this.chase = new BikerChase(this);
    this.flyers = [];
    this.reason = null; this.endT = -1; this.done = false;
    this.finishX = game.stage.L - 12;
    this.splat = new Float32Array([0, Math.random() * 50, Math.random() * 50, Math.random() * 50]);
    this.wsplat = new Float32Array([0, Math.random() * 50, Math.random() * 50, Math.random() * 50]);
  }
  get biker() { return this.chase.e; }

  // 차 앞(카메라가 보는 곳): 가속할수록 조금 더 앞을 봄
  camTarget() { const c = this.car; return c.x + B.camLead + Math.max(0, c.v - B.speed.base) * .25; }

  // 차의 월드 행렬 (흔들림·기울기 포함)
  carMatrix(out) {
    const c = this.car;
    mat4.identity(out); mat4.translate(out, c.x, c.by, c.z);
    mat4.rotateY(out, c.yaw); mat4.rotateZ(out, c.pitch);
    return out;
  }

  update(dt) {
    const g = this.g, c = this.car, S = B.speed, inp = g.input;
    // ---- 운전: 속도(가속·감속), 차선 이동
    let target = S.base;
    const ax = this.done ? 0 : inp.axisX();
    if (c.wreck) target = 0;
    else if (ax > .2) target = S.base + (S.boost - S.base) * Math.min(1, ax);
    else if (ax < -.2) target = S.base - (S.base - S.brake) * Math.min(1, -ax);
    const rate = target > c.v ? S.accel : S.decel;
    c.v += clamp(target - c.v, -rate * dt, rate * dt);
    const steer = c.wreck || this.done ? 0 : inp.axisZ();
    c.vz += (steer * S.steer - c.vz) * Math.min(1, dt * S.steerResp);
    c.x += c.v * dt;
    const z0 = c.z;
    c.z = clamp(c.z + c.vz * dt, B.car.z[0], B.car.z[1]);
    if (c.z !== z0 + c.vz * dt) c.vz *= .3;          // 길 가장자리
    c.yaw += (Math.atan2(-c.vz, Math.max(5, c.v)) * .9 - c.yaw) * Math.min(1, dt * 10);
    const acc = (c.v - c.lastV) / Math.max(dt, 1e-4); c.lastV = c.v;
    c.pitch += (clamp(acc * .004, -.035, .03) - c.pitch) * Math.min(1, dt * 6);   // 가속하면 앞이 들리고 감속하면 숙임
    // 차체 출렁임 (스프링) + 노면 잔떨림
    c.bv += (-c.by * 160 - c.bv * 12) * dt; c.by += c.bv * dt;
    c.wheel += c.v * dt / .38;
    if (B.saw.on) { c.saw = (c.saw || 0) + dt * (B.saw.spin + c.v * B.saw.spinPerV); c.sawBlood = Math.max(0, (c.sawBlood || 0) - dt * .02); }   // 톱날 회전 (빠를수록 빠르게), 피는 아주 천천히 마름
    if (B.saw.on && c.v > 4 && Math.random() < dt * 14) {   // 톱날 아래쪽이 땅을 긁으며 불꽃
      this.g.debris.sparks(c.x + B.saw.x, .08, c.z + B.saw.z[0], 0xffd27a, 2, 3);
    }
    if (c.flash > 0) c.flash -= dt;
    if (this.streakT > 0) { this.streakT -= dt; if (this.streakT <= 0) this.stat.streak = 0; }
    this.seat(g.player, 'driver', dt);
    if (!g.bot.scorpMate) this.seat(g.bot, 'rider', dt);   // [scorpmate] 동료 전갈은 캐딜락에 안 탐 (이번 보너스 스테이지만 숨어 쉼)
    this.exhaust(dt);
    // ---- 앞에 나타날 장애물
    const edge = g.camX + g.viewHalf + B.spawn.ahead;
    while (this.pi < this.plan.length && this.plan[this.pi].x < edge) this.spawn(this.plan[this.pi++]);
    // ---- 충돌: 적·상자·드럼통·떨어진 부위·동전
    if (!c.wreck) this.collide();
    this.chase.update(dt);
    this.updateFlyers(dt);
    // 지나간 적 정리 (살아 있어도 화면 밖 뒤쪽이면 사라짐)
    for (const e of g.enemies) if (!e.dead && !e.remove && e.x < g.camX - g.viewHalf - 5) { e.dead = true; e.remove = true; }
    // ---- 결승선 / 끝
    if (!this.reason && c.x >= this.finishX) this.finish(this.chase.state === 'flee' ? 'escaped' : 'finish', B.endDelay);
    if (this.endT >= 0) { this.endT -= dt; if (this.endT < 0) this.end(); }
  }

  // 차 좌석에 앉힘 (매 프레임: 차 행렬로 자리 계산 → 앉은 자세)
  seat(a, key, dt) {
    const s = SEATS[key], c = this.car;
    this.carMatrix(M);
    const hip = a.model.parts.legF.pivot[1] * a.scale;
    mat4.point(P3, M, s.x, s.y - hip + .02, s.z);
    a.x = P3[0]; a.y = P3[1]; a.z = P3[2];
    a.vx = a.vy = a.vz = 0; a.grounded = true; a.floor = 0; a.hidden = false; a.facing = 1;
    a.fall = 0; a.lowered = 0; a.hopLift = 0; a.lean = 0; a.flip = 0; a.heldU = 0; a.invuln = 0;
    a.spin = (key === 'driver' ? .06 : .3) + c.yaw;                            // 진행 방향을 보되 카메라 쪽으로 살짝 돌림 (얼굴이 보이게)
    a.seated = key === 'driver' ? 'driver' : 'rider';
    if (a.state !== 'idle') a.setState('idle');
    a.pose(dt);
  }

  spawn(s) {
    const g = this.g;
    if (s.kind === 'enemy') {
      const e = new Enemy(g, s.type, s.x, s.z);
      e.facing = -1; e.road = { panic: s.panic, cross: s.cross, run: 0 };
      g.actors.push(e); g.enemies.push(e);
    } else g.props.push(new Prop(s.kind, s.x, s.z));
  }

  // 길 위 적: 다가오는 차를 바라보며 서 있음 / 일부는 차가 가까워지면 옆으로 도망 / 길 건너는 적은 반대편으로 뜀 (공격 안 함)
  enemyAI(e, dt) {
    if (e === this.chase.e) return this.chase.ai(e, dt);
    const c = this.car, R = e.road ?? (e.road = {}), ahead = e.x - (c.x + B.car.len / 2);
    e.vx = 0; e.vz = 0;
    if (!R.run && R.cross && ahead < B.cross.dist) R.run = R.cross;
    if (!R.run && R.panic && ahead < B.panic.dist && ahead > -1) R.run = e.z > c.z ? 1 : -1;
    if (R.run) {
      e.vz = R.run * (R.cross ? B.cross.speed : B.panic.speed);
      e.vx = R.cross ? .3 : 1.4;
      if ((R.run > 0 && e.z >= LANE.zMax - .25) || (R.run < 0 && e.z <= LANE.zMin + .25)) { e.vz = 0; e.vx = 2.6; }   // 길 끝까지 왔으면 앞으로 달아남
      e.facing = e.vx > 1 ? 1 : -1;
      e.state = 'walk'; e.walkPhase += dt * 12;
    } else { e.state = 'idle'; e.facing = -1; }
  }

  collide() {
    const g = this.g, c = this.car, hl = B.car.len / 2, hw = B.car.wid / 2;
    const front = c.x + hl + (B.saw.on ? B.saw.reach : 0), back = c.x - hl;   // 톱날이 앞으로 튀어나온 만큼 더 앞에서 닿음
    for (const e of g.enemies) {
      if (e.remove || e === this.chase.e) continue;
      if (e.x < back - e.radius || e.x > front + e.radius || Math.abs(e.z - c.z) > hw + .2) continue;
      if (e.dead) { if (e.y < 1.2) this.roadKill(e, { corpse: true }); continue; }   // 폭발로 쓰러지던 몸도 짓이겨짐
      if (e.bumpT > g.time) continue;
      if (c.v < B.car.flattenMin) { e.z = clamp(e.z + Math.sign(e.z - c.z || 1) * .08, LANE.zMin, LANE.zMax); continue; }   // 너무 느리면 옆으로 밀어냄
      if (e.type === 'brute' && c.v < B.bruteSpeed) { this.bump(e); continue; }
      this.roadKill(e, B.saw.on ? { saw: true } : {});
    }
    for (const p of g.props) {
      if (p.broken) continue;
      if (p.x < back - p.radius || p.x > front + p.radius || Math.abs(p.z - c.z) > hw + p.radius * .6) continue;
      if (p.kind === 'crate') this.smashCrate(p);
      else if (p.kind === 'barrel') this.hitBarrel(p);
      else { p.broken = true; mat4.identity(M); mat4.translate(M, p.x, .3, p.z); g.debris.burst(getModel(g.r, p.model).voxels, M, { frac: .5, size: .12, impulse: [c.v * .8, 3, 0], spread: 3 }); g.sfx?.('clang'); }
    }
    // 바닥의 떨어진 부위는 다시 튕겨 날아감, 동전은 차가 쓸어 담음
    for (const gb of g.gibs.list) {
      if (gb.pos[1] > 1.3 || gb.pos[0] < back - .3 || gb.pos[0] > front + .3 || Math.abs(gb.pos[2] - c.z) > hw + .2) continue;
      if (!gb.rest && gb.vel[0] > c.v * .8) continue;
      gb.rest = false; gb.vel = [c.v * rand(.9, 1.3), rand(3, 6), rand(-2, 2)]; gb.wx = rand(-20, 20); gb.wz = rand(-20, 20); gb.bounces = 0;
      if (Math.random() < .5) g.bleed(gb.pos[0], gb.pos[1] + .1, gb.pos[2], 1, 6);
    }
    for (const it of g.items) {
      if (it.remove || it.kind !== 'scrap' || it.x < back - 1 || it.x > front + 1 || Math.abs(it.z - c.z) > hw + 1) continue;
      it.remove = true; g.collectScrap(it.value);
    }
  }

  // 부품 지급: 작은 노란 글씨 + 반짝이는 동전 (정비소 '고물 수집가'·난이도 배율)
  award(x, y, z, label, v, streak = 0) {
    const g = this.g, n = Math.max(1, Math.round(v * g.stats.player.scrapMul * (1 + HEAT.scrap * g.heat)));
    g.run.scrap += n;
    g.texts.add(x + this.car.v * .3, y, z, `${label} +${n}${streak >= 3 ? ` · ${streak}연속` : ''}`, 'coin');   // 차가 지나가는 쪽에 띄워 뒤로 처지지 않게
    for (let i = 0; i < 3 + n; i++) g.debris.spawn(x, y - .4, z, (Math.random() - .5) * 2.5 + this.car.v * .5, 3 + Math.random() * 2.5, (Math.random() - .5) * 1.2, 1, .84, 0, .09, .7, .8);
    g.sfx?.('coin');
  }

  // 치어 죽임: 몸이 차 진행 방향으로 산산조각 (부위·피가 멀리), 바닥에 핏자국, 바퀴는 잠깐 핏자국을 남김
  roadKill(e, o = {}) {
    const g = this.g, c = this.car, G = B.gore, sp = Math.max(c.v, 7) * (o.mul ?? 1);
    if (!o.corpse) {
      e.dead = true; e.interrupt(); g.releaseToken(e);
      g.run.kills++; g.stat('roadkill');
      this.stat.kills++; this.stat.types[e.type] = (this.stat.types[e.type] || 0) + 1;
      this.stat.streak = this.streakT > 0 ? this.stat.streak + 1 : 1; this.streakT = B.streakTime;
      this.stat.best = Math.max(this.stat.best, this.stat.streak);
      const brute = e.type === 'brute';
      if (!g.recHit?.('kill', 1.05)) { g.sample?.('killGore', false, 1.1); g.sfx?.('kill', 1.25, true); }   // 깔아뭉갤 때 뼈·살 터짐 (강화 타격음일 때)
      if (o.saw) g.fileSfx?.('sawBite');   // 톱날에 갈리는 '위잉-콰직'
      const label = o.label ?? (o.saw ? B.saw.label : brute ? '덩치 깔아뭉갬' : '깔아뭉갬');
      this.award(e.x, e.y + 2.2 * e.scale, e.z, label, (o.scrap ?? (brute ? B.scrap.brute : B.scrap.kill)) + (o.saw ? B.saw.scrapBonus : 0), this.stat.streak);
    }
    if (o.saw) {   // 톱날: 피가 위·앞으로 분수처럼 뿜고 쇳불꽃, 톱날이 피범벅
      const sx = c.x + B.saw.x, sy = B.saw.y + .5;
      for (let i = 0; i < B.saw.bloodUp; i++) { const [r, gg, b] = BLOOD_C[i % 3]; g.debris.spawn(sx + rand(-.2, .3), sy + rand(0, .5), e.z + rand(-.3, .3), c.v * rand(.2, .9), rand(5, 10), rand(-1.5, 1.5), r, gg, b, rand(.07, .13), 1.6, 1, 1); }
      g.debris.sparks(sx, sy, e.z, 0xfff3a0, B.saw.sparks, 4);
      c.sawBlood = Math.min(1, (c.sawBlood || 0) + .25);
    }
    if (e.weapon) { mat4.identity(M); mat4.translate(M, e.x, 1, e.z); g.debris.burst(getModel(g.r, WEAPON_MODEL[e.weapon.type]).voxels, M, { frac: .7, size: .1, impulse: [sp * .9, 4, 0], spread: 2 }); e.weapon = null; }
    e.blocks = false; e.carry = null;
    const root = e.rootMatrix(M);
    for (const k of ['head', 'armF', 'handF', 'armB', 'handB', 'legF', 'shinF', 'legB', 'shinB', 'torso']) {
      if (!e.parts[k].alive) continue;
      const m = e.member(k, root, k === 'torso' || e.model.parts[k].cutTB ? 'cutTB' : 'cut');
      if (k === 'torso') g.debris.burst(m.voxels, m.M, { frac: .35, size: .11, impulse: [sp * .7, 2.5, -1], spread: 3, bloodFrac: .7 });
      const low = k.startsWith('leg') || k.startsWith('shin');
      g.gibs.spawnGroup([m], [sp * rand(G.gibSpeed[0], G.gibSpeed[1]) * (low ? .8 : 1), rand(G.up[0], G.up[1]) * (low ? .6 : 1), rand(-G.side, G.side * .35)], k, 2);   // 옆으로는 주로 건물 쪽(뒤)으로 → 카메라 앞으로 큰 조각이 튀어나오지 않게
    }
    e.remove = true;
    // 피: 앞으로 크게 뿌리고, 일부는 제자리에서 솟아 차가 지나가며 앞유리·운전석에 묻음
    const cx = e.x, cy = e.y + 1.0 * e.scale, cz = e.z, dz = (c.z + SEATS.driver.z) - cz;
    for (let i = 0; i < G.bleed; i++) g.bleed(cx, cy + rand(-.3, .4), cz, 1, 50);
    for (let i = 0; i < 30; i++) { const [r, gg, b] = BLOOD_C[i % 3]; g.debris.spawn(cx, cy + rand(-.4, .5), cz + rand(-.3, .3), sp * rand(.25, 1.3), rand(1, 6), rand(-2, 2), r, gg, b, rand(.06, .12), 1.6, 1, 1); }
    for (let i = 0; i < 10; i++) { const [r, gg, b] = BLOOD_C[i % 3]; g.debris.spawn(cx + rand(-.2, .4), cy + rand(0, .6), cz + dz * rand(.2, 1), rand(-1, 1), rand(2.5, 5), rand(-.5, .5), r, gg, b, rand(.06, .1), 1.4, 1, 1); }
    for (let i = 0; i < G.roadSplats; i++) g.stains.add(cx + rand(-.3, 2.8), 0, cz + rand(-.7, .7), 1, 1, rand(.8, 1.9));
    c.trackT = G.trackTime;
    c.blood = Math.min(G.carBlood[1], c.blood + G.carBlood[0]);
    c.bv += o.corpse ? .6 : 1.4;
    g.shake(e.type === 'brute' ? .32 : .16);
    g.hitstop(.03);
    g.sfx?.('splat'); g.sfx?.(e.type === 'brute' ? 'heavy' : 'crush');
    g.onShatter(e);
  }

  // 느린 속도로 덩치를 들이받음: 덩치는 튕겨 날아가고(다치기만) 차는 느려짐
  bump(e) {
    const g = this.g, c = this.car;
    e.bumpT = g.time + .8;
    e.hp -= e.maxHp * .35; e.flash = .1;
    e.interrupt(); e.setState('hurt'); e.hitstun = .7;
    e.vx = c.v + 3; e.vy = 5; e.y = Math.max(e.y, .01); e.grounded = false;
    if (e.hp <= 0) { e.hp = 1; }
    c.v *= B.bruteBump; c.bv += 2.2; c.flash = .08;
    g.texts.add(e.x, e.y + 2.4 * e.scale, e.z, '더 빨리!', 'hurt');
    g.bleed(e.x, e.y + 1.2, e.z, 1, 14);
    g.shake(.3); g.sfx?.('heavy'); g.sfx?.('thud');
  }

  smashCrate(p) {
    const g = this.g, c = this.car;
    p.broken = true; this.stat.crates++;
    mat4.identity(M); mat4.translate(M, p.x, 0, p.z);
    g.debris.burst(getModel(g.r, 'crate').voxels, M, { frac: .4, size: .12, impulse: [c.v * .45, 3, 0], spread: 2.5 });
    g.debris.puff(p.x, .5, p.z, [0xa08a68, 0x7a6a50], 8, 2, .14, .4, -0.2);
    this.award(p.x, 1.4, p.z, '상자', B.scrap.crate);
    c.bv += .7; g.shake(.1); g.sfx?.('crush');
  }

  // 드럼통: 폭발(차에 탄 사람은 무사, 주변 적은 휘말림), 차 체력 -1, 속도 크게 줄고 부품 감점
  hitBarrel(p) {
    const g = this.g, c = this.car;
    p.broken = true; this.stat.barrels++;
    g.explode(p.x, p.z, TRAPS.barrel.radius, TRAPS.barrel.dmg, null, 'hero');
    c.v *= B.barrelSlow; c.hp--; c.flash = .18; c.bv += 3; g.shake(.6);
    const loss = Math.min(-B.scrap.barrel, Math.max(0, Math.floor(g.run.scrap - this.scrap0)));
    if (loss > 0) g.run.scrap -= loss;
    g.texts.add(c.x + 1, 2.6, c.z, `드럼통${loss ? ` -${loss}` : ''} · 차 ${Math.max(0, c.hp)}/${B.car.hp}`, 'hurt');
    if (c.hp <= 0) this.wreck();
  }

  // 차 대파: 멈춰 서서 불타며 연기, 일찍 끝남 (주인공은 무사)
  wreck() {
    const g = this.g, c = this.car;
    c.wreck = true; c.hp = 0;
    this.carMatrix(M);
    g.debris.burst(getModel(g.r, 'cadNose').voxels, M, { frac: .25, size: .12, impulse: [c.v * .5, 4, 0], spread: 4 });
    g.explode(c.x + 1.5, c.z, 2.6, 30, null, 'hero');
    g.texts.add(c.x, 2.8, c.z, '캐딜락 대파', 'hurt');
    this.finish('wreck', B.wreckDelay);
  }

  finish(reason, delay) {
    if (this.reason) return;
    this.reason = reason; this.endT = delay;
    if (reason !== 'wreck' && reason !== 'skip') { const c = this.car; this.award(c.x, 2.6, c.z, '완주', B.scrap.finish); }
  }

  // 끝: 결과 기록 → 챕터 결과(또는 무기방)로
  end() {
    if (this.done) return;
    const g = this.g;
    this.done = true; g.running = false;
    for (const h of [g.player, g.bot]) if (h) { h.seated = null; h.spin = 0; }   // 좌석 자세·몸 돌림 풀기 (다음 판·무기방에서 정상 모션)
    const r = { kills: this.stat.kills, crates: this.stat.crates, barrels: this.stat.barrels, best: this.stat.best, types: { ...this.stat.types },
      biker: this.chase.result, wreck: this.reason === 'wreck', scrap: Math.max(0, Math.round(g.run.scrap - this.scrap0)), reason: this.reason };
    g.run.bonusResult = r;
    const next = () => { if (this.from === 'lab') g.hooks.onBonusEnd?.(r); else g.hooks.onBonusDone?.(r); };   // 챕터 시작 보너스 → 챕터 첫 스테이지로
    // 결과 화면: 폭주족을 잡으면 GOOD JOB!! 축하 + 종류별 처치 수가 파바박 / 중간에 끝나면 얌전한 정리 (건너뛰기는 바로 다음으로)
    if (this.reason !== 'skip' && g.hooks.onBonusResult) g.hooks.onBonusResult(r, next); else next();
  }
  // 일시정지 → 포기: 보너스만 건너뜀 (챕터 클리어는 그대로)
  skip() { if (!this.done) { this.reason ??= 'skip'; this.end(); } }

  // 배기 연기·바퀴 흙먼지·손상 연기·바퀴 핏자국
  exhaust(dt) {
    const g = this.g, c = this.car;
    c.fxT -= dt;
    if (c.fxT <= 0) {
      c.fxT = .05;
      const rx = c.x + (CAD_WHEELS[0] - 66) * V;
      if (c.v > 3) for (const zz of [-.8, .8]) g.debris.puff(rx - .3, .12, c.z + zz, [0x8a7c66, 0x6e6452], 1, .8 + c.v * .05, .14, .45, -0.15);
      if (Math.random() < .5) g.debris.puff(c.x - 3, .25, c.z - .55, [0x5a5856, 0x7a7672], 1, .5, .1, .7, -0.3);
      if (c.hp < B.car.hp || c.wreck) g.debris.puff(c.x + 2.2, 1.0, c.z, c.wreck ? [0x2a2826, 0x3a3836, 0xff8a1f] : c.hp === 1 ? [0x3a3836, 0x555350] : [0x8a8682, 0xa8a49e], c.wreck ? 3 : 1, 1, .16, .9, -0.6);
    }
    if (c.trackT > 0) {   // 피 묻은 바퀴 자국
      c.trackT -= dt;
      for (const wx of CAD_WHEELS) for (const zz of [-.78, .78]) g.stains.add(c.x + (wx - 66) * V, 0, c.z + zz, 1, 1, .32);
    }
  }

  updateFlyers(dt) {
    const g = this.g;
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const f = this.flyers[i];
      f.vy -= 22 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z = clamp(f.z + f.vz * dt, LANE.zMin, LANE.zMax);
      f.a += f.wa * dt; f.b += f.wb * dt;
      if (Math.random() < dt * 40) g.debris.puff(f.x, f.y, f.z, [0x3a3836, 0x555350, 0xff8a1f], 1, .6, .14, .6, -0.3);
      if (f.y <= .35 && f.vy < 0) {   // 떨어지는 순간 폭발 (차에 탄 사람은 무사)
        mat4.identity(M); mat4.translate(M, f.x, .4, f.z);
        g.debris.burst(getModel(g.r, f.model).voxels, M, { frac: .7, size: .12, spread: 5 });
        g.explode(f.x, f.z, TRAPS.moto.radius, TRAPS.moto.dmg, null, 'hero');
        this.flyers.splice(i, 1);
      }
    }
  }

  // ---------------------------------------------------------------- 그리기
  draw(r) {
    const c = this.car;
    this.carMatrix(M);
    const tint = c.flash > 0 ? FLASH : c.wreck ? BURNT : null;
    r.drawMesh(getModel(r, 'cadBody').mesh, M, tint);
    this.splat[0] = c.blood;
    r.drawMesh(getModel(r, 'cadNose').mesh, M, tint, 0, 1, c.blood > .01 ? this.splat : null);
    // 바퀴 (가까운 쪽 둘): 굴러가는 만큼 회전
    this.wsplat[0] = c.blood * .8;
    for (const wx of CAD_WHEELS) {
      mat4.copy(MW, M); mat4.translate(MW, (wx - 66) * V, .36, .95); mat4.rotateZ(MW, -c.wheel);
      r.drawMesh(getModel(r, 'cadWheel').mesh, MW, tint, 0, 1, c.blood > .01 ? this.wsplat : null);
    }
    if (B.saw.on) {   // 앞 범퍼의 회전 톱날 2개 + 받침대 (피범벅이 될수록 붉게)
      const S = B.saw; this.sawSplat ||= new Float32Array(this.splat.length); this.sawSplat.set(this.splat); this.sawSplat[0] = Math.min(1, (c.sawBlood || 0) * 1.4);
      for (const z of S.z) {
        mat4.copy(MW, M); mat4.translate(MW, S.x - 1.0, S.y, z); r.drawMesh(getModel(r, 'cadSawArm').mesh, MW, tint);
        mat4.copy(MW, M); mat4.translate(MW, S.x, S.y, z); mat4.rotateZ(MW, -c.saw); r.drawMesh(getModel(r, 'cadSaw').mesh, MW, tint, 0, 1, (c.sawBlood || 0) > .01 ? this.sawSplat : null);
      }
    }
    for (const f of this.flyers) {
      mat4.identity(M2); mat4.translate(M2, f.x, f.y, f.z); mat4.rotateZ(M2, -f.a); mat4.rotateX(M2, f.b);
      r.drawMesh(getModel(r, f.model).mesh, M2);
    }
    this.drawBandTails(r);
  }

  // 골든 드래곤 머리띠 꼬리: 달리는 바람에 뒤로 길게 펄럭임 (머리 모델의 꼬리 끝에서 이어서)
  drawBandTails(r) {
    const p = this.g.player;
    if (!p || p.hidden || !p.parts.head?.alive) return;
    if (!this.tailRoot) {   // 머리 모델에서 머리띠 색 복셀 중 가장 뒤쪽(꼬리 끝) 두 곳을 찾아 둠
      const v = p.model.parts.head.voxels, pts = [];
      for (let i = 0; i < v.length; i += 6) if (v[i + 3] > .75 && v[i + 4] < .4 && v[i + 5] < .25) pts.push([v[i], v[i + 1], v[i + 2]]);
      pts.sort((a, b) => a[0] - b[0]);
      const a = pts[0] ?? [-.3, .35, 0], b = pts.find(q => Math.abs(q[2] - a[2]) > .05) ?? [a[0], a[1] - .04, a[2] + .1];
      this.tailRoot = [a, b];
    }
    const root = p.rootMatrix(M), H = p.partMatrix('head', root, M2), t = this.g.time, k = Math.min(1, this.car.v / B.speed.boost);
    this.tailBuf ??= new Float32Array(2 * 10 * 7);
    const buf = this.tailBuf; let n = 0;
    this.tailRoot.forEach((q, j) => {
      mat4.point(P3, H, q[0], q[1], q[2]);
      for (let i = 1; i <= 7; i++) {
        const u = i / 7, wv = Math.sin(t * 24 + i * .9 + j * 2) * .035 * u + Math.sin(t * 13 + j) * .012;
        const C = i % 3 ? BAND : BAND_D;
        buf.set([P3[0] - i * .05 * (.4 + .6 * k), P3[1] - i * .014 * (1.3 - k) + wv, P3[2] + (j - .5) * .04 + Math.sin(t * 17 + i * .7) * .015 * u, .055 - u * .015, C[0], C[1], C[2]], n++ * 7);
      }
    });
    r.drawInstances(buf, n);
  }

  // 발밑 접지 그림자 (가벼운 화면에서도 차가 떠 보이지 않게)
  shadows(add) {
    const c = this.car;
    for (let i = -2; i <= 2; i++) add(c.x + i * 1.15, c.z, 1.25, 0);
    for (const f of this.flyers) add(f.x, f.z, .7, 0);
  }

  // HUD 정보
  hud() {
    const c = this.car, g = this.g, e = this.chase.e;
    return { hp: Math.max(0, c.hp), max: B.car.hp, kills: this.stat.kills, crates: this.stat.crates, barrels: this.stat.barrels, streak: this.stat.streak,
      prog: clamp((c.x - B.start) / (this.finishX - B.start), 0, 1), biker: this.chase.state === 'flee' && e ? Math.max(0, Math.round(e.x - c.x - B.car.len / 2)) : null,
      scrap: Math.max(0, Math.floor(g.run.scrap - this.scrap0)), speed: c.v };
  }
}
