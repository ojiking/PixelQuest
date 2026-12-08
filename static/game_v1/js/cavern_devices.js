// [cavern] 챕터 6 '대공동' 길 연출 장치 (판정·움직임) — 그림 대부분은 cavern.js CavernScene
//  사용자 2026-12-05 "무조건 아래로 내려가기만 하지말고… 엘레베이트 등도 이용하고, 잠깐 올라가는 구간도" · "짧은 낭떠러지로 뛰어내리게 하는것도 좋다. 아래쪽에 물이 고여있고"
//  Lift       화물 엘리베이터·둥지 리프트: 올라서면 출발 → 판 높이(lift.y)가 천천히 내려감 (stage.elev가 그때그때 읽음 — 위에 선 몸·시체·조각이 같이 내려감)
//             화물 엘리베이터는 전투 구역: 내려가는 동안 위에서 적이 뛰어듦, 난간 밖(z)으로 날아간 적은 승강로로 떨어져 죽음(고어 보너스)
//  DrumChute  멈춘 에스컬레이터 꼭대기에서 드럼통이 굴러 내려옴 (RollingDrum — 누구든 넘어뜨림, 치면 부서짐)
//  Pool       폭포 웅덩이: 물속은 느림(stage.wadeAt → actor.js), 떨어지면 물보라, 낭떠러지 낙하는 추락사 아님, 전기 바닥이 닿으면 웅덩이 전체 감전
//  SlideFx    무너지는 지붕 미끄럼: 미는 힘은 stage.beltAt(actor.js·gibs.js 공용) — 여기선 떨어지는 잔해·떨림만
//  수치 config.js CAVERN
import { CAVERN as C } from './config.js';
import { applyHit } from './combat.js';
import { getModel } from './models.js';
import { mat4 } from './math.js';
import { spawnElectricZone, ElectricField } from './nightclub_lights.js';

const M = mat4.create();
const rnd = (a, b) => a + Math.random() * (b - a);
const ease = u => { const k = .08; return u <= 0 ? 0 : u >= 1 ? 1 : u < k ? u * u / (2 * k * (1 - k)) : u > 1 - k ? 1 - (1 - u) * (1 - u) / (2 * k * (1 - k)) : (u - k / 2) / (1 - k); };   // 처음·끝 8%만 천천히

// ---------------------------------------------------------------- 엘리베이터 (화물 · 둥지)
export class Lift {
  constructor(id, seg) {
    this.id = id; this.def = C.lift[id]; this.a = seg.a; this.b = seg.b; this.name = seg.name;
    this.x = undefined; this.z = undefined;   // 함정 자리로 보지 않게 (safeSpot)
    this.zone = null;                          // 전투 구역 (화물 엘리베이터 — cavern.js가 붙임)
    this.speedMul = 1;                         // 시험용 (테스트가 빨리 돌릴 때)
    this.reset();
  }
  reset() { this.y = this.def.top; this.state = 'wait'; this.t = 0; this.openK = 0; this.dropI = 0; this.dropT = this.def.dropEvery ?? 0; this.joltI = 0; this.holdT = 0; }
  get open() { return this.openK > .5; }
  get moving() { return this.state === 'start' || this.state === 'move'; }
  on(a) { return a.x > this.a + .6 && a.x < this.b - .6 && Math.abs(a.y - this.y) < .35; }
  inBand(z) { return z >= this.def.band[0] && z <= this.def.band[1]; }
  update(dt, g) {
    const D = this.def, P = g.player;
    if (this.state === 'wait' && P.alive && P.grounded && this.on(P)) { this.state = 'start'; this.t = 0; g.sfx?.('thud'); g.shake(D.shake * .5); }
    else if (this.state === 'start' && (this.t += dt) >= D.startDelay) { this.state = 'move'; this.t = 0; g.shake(D.shake); g.sfx?.('heavy'); g.banner?.(D.combat ? '화물 엘리베이터 — 하강' : '둥지 리프트 — 하강', 1.4); }
    else if (this.state === 'move') {
      // 덜컥 멈칫: 정해진 진행률에서 잠깐 멈췄다가 다시 떨어짐 (큰 떨림·불꽃·쿵)
      if (this.holdT > 0) this.holdT -= dt;
      else {
        this.t += dt * this.speedMul;
        const J = D.jolts?.[this.joltI ?? 0];
        if (J && this.t / D.dur >= J.u) {
          this.joltI = (this.joltI ?? 0) + 1; this.holdT = J.stop; g.shake(D.joltShake ?? D.shake); g.sfx?.('heavy');
          for (const x of [this.a + .3, this.b - .3]) g.debris.sparks(x, this.y + .3, D.band[0] - .2, 0xffd27a, 14, 4);
          g.debris.puff((this.a + this.b) / 2, this.y + 3, D.band[0] + 1, [0x8a8478, 0x6e675e], 10, 2.4, .2, .5, .3);
        }
      }
      if (this.holdT <= 0) {
        g.shakeMag = Math.max(g.shakeMag || 0, D.rumble ?? 0);   // 내려가는 동안 덜덜
        if (Math.random() < dt * (D.rush ?? 0)) {   // 빠르게 내려간다는 느낌: 위로 스쳐 올라가는 먼지·돌 부스러기
          const x = this.a + Math.random() * (this.b - this.a), z = D.band[0] - .6 - Math.random() * 1.2, c = .32 + Math.random() * .12;
          g.debris.spawn(x, this.y - .5, z, 0, 9 + Math.random() * 5, 0, c, c * .96, c * .9, .05 + Math.random() * .06, .5, 0);
        }
      }
      const u = Math.min(1, this.t / D.dur), ny = D.top + (D.bottom - D.top) * ease(u), dy = ny - this.y;
      this.y = ny;
      for (const gb of g.gibs.list) if (gb.rest && gb.pos[0] > this.a && gb.pos[0] < this.b && this.inBand(gb.pos[2])) gb.pos[1] += dy;   // 멈춘 조각도 판에 실려 내려감
      if (this.holdT <= 0 && Math.random() < dt * (D.sparks ?? 3)) g.debris.sparks(Math.random() < .5 ? this.a + .3 : this.b - .3, this.y + .2, D.band[0] - .2, 0xffd27a, 3, 2);   // 안내 레일에 긁히는 불꽃
      // 내려가는 동안 주인공 편은 판 좌우 끝을 못 넘게 (맞아 밀리거나 매달린 적에게 끌려가며 철문·위층 턱 '안'으로 들어가면 벽 위로 올라서 승강로 밖으로 빠져나가던 문제)
      for (const a of [g.player, g.bot]) if (a && !a.remove && a.y > this.y - .3 && a.y < this.y + 2.7 && a.x > this.a - .6 && a.x < this.b + D.gateW) a.x = Math.min(this.b - .25, Math.max(this.a + .25, a.x));
      if (u >= 1) { this.state = 'arrived'; g.shake(D.shake); g.sfx?.('thud'); }
    } else if (this.state === 'arrived') this.openK = Math.min(1, this.openK + dt / 1.2);   // 아래 출구 철문이 열림
    if (D.combat) this.combat(dt, g);
    // 난간 밖으로 날아가 승강로로 떨어지는 적 → 고어 보너스 (떨어지는 건 game.fallOut이 처리)
    for (const e of g.enemies) {
      if (e._cvFell || e.remove || e.x < this.a || e.x > this.b || this.inBand(e.z) || e.y > this.y - .4) continue;
      e._cvFell = true; g.goreBonus(e, 'cvDrop'); (g.cavLog ??= {}).liftFall = (g.cavLog.liftFall || 0) + 1;
    }
  }
  // 화물 엘리베이터 전투: 내려가는 동안 구역이 끝나지 않게 웨이브를 이어 붙이고, 적이 위에서 뛰어듦
  combat(dt, g) {
    const D = this.def, L = g.lock;
    if (!L || L.zone !== this.zone) return;
    if (this.state !== 'arrived') {
      if (L.wave >= L.zone.waves.length - 1) L.zone.waves.push([...D.drops[this.dropI++ % D.drops.length]]);   // 도착 전엔 늘 한 웨이브가 더 남음
      if (this.state === 'move' && (this.dropT -= dt) <= 0) {
        this.dropT = D.dropEvery;
        if (g.enemies.filter(e => !e.dead && !e.remove).length < D.maxAlive && !L.queue.length) L.queue.push(...D.drops[this.dropI++ % D.drops.length]);
      }
    }
    // 판 밖(위층 턱·아래층)에 서 버린 적은 판 위로 다시 뛰어들게
    if (this.moving) for (const e of g.enemies) if (!e.dead && !e.remove && e.grounded && !e._cvFell && (e.x < this.a + .3 || e.x > this.b - .3) && Math.abs(e.x - (this.a + this.b) / 2) < 16) this.dropIn(e, g);
  }
  // 적을 판 위 dropH m에서 떨어뜨림 (game.spawnEnemy → stage.onSpawn)
  dropIn(e, g) {
    const D = this.def, P = g.player;
    let x = rnd(this.a + 1.5, this.b - 1.5);
    for (let k = 0; k < 6 && Math.abs(x - P.x) < 2.5; k++) x = rnd(this.a + 1.5, this.b - 1.5);
    e.x = x; e.z = rnd(D.band[0] + .4, D.band[1] - .4); e.y = this.y + (D.dropH ?? 4); e.vx = e.vz = 0; e.vy = 0; e.grounded = false; e.groundY = this.y; e.entered = true; e._cvDrop = true;
  }
  onSpawn(e, g) { if (this.def.combat && (this.moving || (g.lock && g.lock.zone === this.zone)) && this.state !== 'arrived') this.dropIn(e, g); }
  // 뛰어든 적이 판에 닿으면 흙먼지 (update 뒤 — CavernScene이 부름)
  landFx(g) {
    for (const e of g.enemies) if (e._cvDrop && e.grounded) { e._cvDrop = false; g.debris.puff(e.x, e.y + .1, e.z, [0x8a8478, 0x6e675e], 8, 1.6, .14, .4, -.2); g.shake(.05); }
  }
  draw() {}
}

// ---------------------------------------------------------------- 에스컬레이터 굴러오는 드럼통
export class RollingDrum {
  constructor(x, z, y) {
    this.kind = 'cvdrum'; this.x = x; this.z = z; this.y = y; this.vx = -C.drums.speed; this.roll = 0;
    this.radius = C.drums.r; this.hp = C.drums.hp; this.broken = false; this.flash = 0; this.hitSet = new Set(); this.rolled = 0;
  }
  hit(g, dmg, dir) { if (this.broken) return; (g.cavLog ??= {}).drumStruck = (g.cavLog.drumStruck || 0) + 1; this.hp -= dmg; this.flash = .1; if (this.hp <= 0) this.smash(g, dir); }
  smash(g, dir = 1) {
    this.broken = true;
    mat4.identity(M); mat4.translate(M, this.x, this.y, this.z);
    g.debris.burst(getModel(g.r, 'barrel').voxels, M, { frac: .5, size: .13, impulse: [dir * 2, 2, 0] });
    g.debris.sparks(this.x, this.y + .5, this.z, 0xffd27a, 6, 3); g.sfx?.('crush');
    (g.cavLog ??= {}).drumSmash = (g.cavLog.drumSmash || 0) + 1;
  }
  update(dt, g) {
    if (this.broken) return;
    if (this.flash > 0) this.flash -= dt;
    const D = C.drums, slope = this.x > 125 && this.x < 135;
    if (slope) this.vx -= D.accel * dt;                       // 비탈: 점점 빨라짐
    else if ((this.rolled += -this.vx * dt) > D.roll) { this.smash(g, -1); return; }   // 평지에서 조금 더 구르다 벽·기둥에 부딪혀 터짐
    this.x += this.vx * dt; this.roll += this.vx * dt / D.r;
    const fl = g.floorAt(this.x, this.z); if (fl > -99) this.y = fl;
    for (const a of g.actors) {
      if (a.dead || a.remove || a.hidden || this.hitSet.has(a) || a.state === 'ko') continue;
      if (Math.abs(a.x - this.x) > .6 || Math.abs(a.z - this.z) > .6 || a.y - this.y > .9) continue;   // 뛰어넘으면 안 맞음
      this.hitSet.add(a);
      const hero = a.team === 'hero', wasAlive = !a.dead;
      if (applyHit(g, a, { attacker: null, dmg: hero ? D.dmg : D.enemyDmg, knock: D.knock, dir: -1, zone: 'low', knockdown: true, launch: D.launch, sever: 0, hitstop: .05, shake: hero ? .12 : .05 })) {
        g.sfx?.('thud'); (g.cavLog ??= {}).drumHit = (g.cavLog.drumHit || 0) + 1;
        if (hero) (g.cavLog.drumHitHero = (g.cavLog.drumHitHero || 0) + 1);
        if (!hero && wasAlive && a.dead) g.goreBonus(a, 'cvDrum');
      }
    }
  }
  draw(r, g) {
    if (this.broken) return;
    mat4.identity(M); mat4.translate(M, this.x, this.y + this.radius, this.z); mat4.rotateZ(M, -this.roll); mat4.rotateX(M, Math.PI / 2); mat4.translate(M, 0, -.45, 0);   // 옆으로 누워 구름
    r.drawMesh(getModel(r, 'barrel').mesh, M, this.flash > 0 ? [1, 1, 1, .7] : null);
  }
}
export class DrumChute {
  constructor() { this.x = undefined; this.z = undefined; this.t = 1; this.on = true; }
  update(dt, g) {
    const D = C.drums, P = g.player;
    if (!this.on || !P.alive || P.x < D.from[0] || P.x > D.from[1]) return;
    if ((this.t -= dt) > 0) return;
    this.t = D.every * rnd(.85, 1.15);
    const x = 134.6, z = rnd(-2.6, 4.2);
    g.props.push(new RollingDrum(x, z, g.floorAt(x, z)));
    g.sfx?.('land');
  }
  draw() {}
}

// ---------------------------------------------------------------- 폭포 웅덩이
export class Pool {
  constructor(stage) {
    this.x = undefined; this.z = undefined; this.stage = stage; this.P = C.pool; this.elecT = 0; this.zone = null; this.rippleT = 0;
    this.y = -17;   // 웅덩이 바닥 (cavern.js가 길에서 읽어 바꿈)
  }
  inPool(x) { return x >= this.P.a && x < this.P.b; }
  update(dt, g) {
    const P = this.P;
    // 낭떠러지 유도: 웅덩이 앞 턱에 오면 GO ▶ 깜빡임 (구역이 잠기지 않았을 때) — 가장자리 경고등은 cavern.js가 그림
    { const h = g.player; if (h?.alive && !g.lock && h.x > P.drop.x - P.guide && h.x < P.drop.x && h.y > this.y + 2) g.goT = Math.max(g.goT, .3); }
    // 낭떠러지 낙하: 정해진 짧은 낙하라 '추락사'(actor.js — 마지막 딛은 바닥 3.5 m 아래)가 아님 → 공중의 몸은 아래 바닥을 딛은 높이로 봄
    for (const a of g.actors) {
      if (a.grounded || a.remove) continue;
      if (a.x >= P.drop.x - .6 && a.x < P.drop.x + P.drop.w) { const fl = g.floorAt(a.x, a.z); if (fl > -99 && a.y >= fl - .2) a.groundY = Math.min(a.groundY ?? fl, fl); }
    }
    // 물보라: 떨어져 물에 닿음 · 물속을 걸으면 물살
    for (const a of g.actors) {
      if (a.remove || a.hidden) continue;
      const wet = this.inPool(a.x);
      if (!a.grounded) { a._cvVy = a.vy; a._cvAir = true; continue; }
      if (a._cvAir && wet && (a._cvVy ?? 0) < -P.splash) this.splash(g, a.x, a.z, Math.min(1.6, -a._cvVy / 12), a);
      a._cvAir = false;
      if (wet && (Math.abs(a.vx) + Math.abs(a.vz) > .6) && Math.random() < dt * P.ripple) this.splash(g, a.x, a.z, .15);
    }
    // 전기: 전기 바닥(전류 폭탄·쇠창살·무기방 시험)이 웅덩이에 닿으면 웅덩이 전체가 그 시간 동안 감전
    const f = g.traps.find(t => t instanceof ElectricField);
    if (f) for (const zn of f.zones) {
      if (zn.cvPool || zn.cvSeen || zn.t < zn.warn) continue;
      const r = zn.w ? zn.w / 2 : zn.r;
      if (zn.x + r < P.a || zn.x - r > P.b || Math.abs(zn.y - this.y) > 1) continue;
      zn.cvSeen = true;
      const dur = Math.max(P.elec.minDur, zn.warn + zn.dur - zn.t), E = P.elec;
      const pz = spawnElectricZone(g, (P.a + P.b) / 2, (C.backZ + C.frontZ) / 2, { w: P.b - P.a, d: C.frontZ - C.backZ, warn: 0, dur, stun: E.stun, dmg: E.dmg, enemyDmg: E.enemyDmg, tick: E.tick, owner: null });
      pz.cvPool = true; pz.y = this.y; this.zone = pz; this.elecT = dur;
      g.shake(.12); g.gunSfx?.('impact');
      (g.cavLog ??= {}).poolShock = (g.cavLog.poolShock || 0) + 1;
    }
    if (this.elecT > 0) {
      this.elecT -= dt;
      for (const a of g.actors) if (a.shockT > 0 && this.inPool(a.x) && !a._cvShockSeen) { a._cvShockSeen = true; (g.cavLog ??= {}).poolShocked = (g.cavLog.poolShocked || 0) + 1; if (a.team === 'enemy') g.cavLog.poolShockedFoe = (g.cavLog.poolShockedFoe || 0) + 1; }
      for (const e of g.enemies) if (e.dead && !e._cvShockKill && e._cvShockSeen && this.inPool(e.x)) { e._cvShockKill = true; g.goreBonus(e, 'cvShock'); }
      if (Math.random() < dt * 30) g.debris.sparks(rnd(P.a, P.b), this.y + P.depth + .05, rnd(-4, 5.5), 0x9fe8ff, 3, 2.4);
      if (this.elecT <= 0) for (const a of g.actors) a._cvShockSeen = false;
    }
  }
  // 물보라 (k: 크기)
  splash(g, x, z, k = 1, a = null) {
    const y = this.y + this.P.depth, n = Math.round(6 + 30 * k);
    for (let i = 0; i < n; i++) { const ang = Math.random() * Math.PI * 2, s = rnd(.5, 2.6) * k + .3; g.debris.spawn(x + Math.cos(ang) * .2, y + .05, z + Math.sin(ang) * .15, Math.cos(ang) * s, rnd(2, 6) * (.4 + k * .6), Math.sin(ang) * s * .6, .78, .8, .76, rnd(.05, .11), rnd(.4, .8), 1); }
    if (k > .5) { g.sfx?.('land'); g.shake(.05 * k); (g.cavLog ??= {}).splash = (g.cavLog.splash || 0) + 1; if (a === g.player) g.cavLog.heroSplash = (g.cavLog.heroSplash || 0) + 1; }
  }
  draw() {}
}

// ---------------------------------------------------------------- 무너지는 지붕 미끄럼 (떨어지는 잔해·떨림)
export class SlideFx {
  constructor(seg) { this.x = undefined; this.z = undefined; this.a = seg.a; this.b = seg.b; }
  update(dt, g) {
    const P = g.player, S = C.slide;
    if (Math.abs(g.camX - (this.a + this.b) / 2) > 14) return;
    if (Math.random() < dt * S.rubble) {   // 위에서 잔해가 떨어져 비탈을 따라 미끄러짐
      const x = rnd(this.a, this.b), z = rnd(-3.5, 4.5), fy = g.floorAt(x, z), c = Math.random() < .5 ? [.43, .4, .36] : [.36, .33, .3];
      g.debris.spawn(x, fy + rnd(4, 7), z, rnd(.5, 2), -1, 0, c[0], c[1], c[2], rnd(.1, .22), 2.2, 1);
    }
    if (P.grounded && P.x >= this.a && P.x < this.b) { g.shakeMag = Math.max(g.shakeMag, S.shake); if (Math.random() < dt * 8) g.debris.puff(P.x - .3, P.y + .05, P.z, [0x8a8478, 0x6e675e], 3, 1, .12, .35, -.1); }
  }
  draw() {}
}
