// 부술 수 있는 오브젝트, 함정, 바닥 아이템
import { mat4, sign } from './math.js';
import { TRAPS, WEAPONS, FACTORY_PROPS, WEAPON_PICK } from './config.js';
import { getModel, WEAPON_MODEL } from './models.js';
import { applyHit } from './combat.js';
import { fuseOf } from './bal2.js';   // [bal2] 도화선 시간
import { fuseBlink, FUSE_TINT } from './bomber.js';   // [fusewarn]

const M = mat4.create();
const FLASH = [1, 1, 1, .7];
const COIN_GLINT = [1, 1, .8, .6];
const WEAPON_GLINT = [1, 1, .92, .7];   // [weaponpick] 바닥 무기 번쩍임

export class Prop {
  // y: 놓인 바닥 높이 (육포 공장 2층 등 — stage.floorBase(x)). 보통 스테이지는 0
  constructor(kind, x, z, y = 0) {
    this.kind = kind; this.x = x; this.z = z; this.y = y;
    this.radius = kind === 'crate' ? 0.45 : kind === 'moto' ? 0.75 : kind === 'jerkyRack' ? FACTORY_PROPS.rackRadius : 0.4;
    this.hp = kind === 'crate' ? 18 : kind === 'moto' ? TRAPS.moto.hp : kind === 'jerkyRack' ? FACTORY_PROPS.rackHp : 1;
    this.broken = false; this.flash = 0; this.fuse = -1;
    this.model = kind;
  }
  hit(game, dmg, dir) {
    if (this.broken) return;
    this.hp -= dmg; this.flash = 0.1;
    // [propsfx] 맞는 소리 — 나무(상자·육포 건조대)는 부서지면 부서지는 소리만(game.breakProp), 쇠(드럼통·오토바이)는 '텅'·'깡'
    if (this.kind === 'barrel') game.sfx?.('drumHit');
    else if (this.kind === 'moto') game.sfx?.('clang');
    else if (this.hp > 0) game.sfx?.('woodHit');
    if (this.kind === 'barrel') { if (this.fuse < 0) this.fuse = fuseOf('barrel'); }
    else if (this.kind === 'moto') { game.debris.sparks(this.x, .5, this.z, 0xfff3a0, 5, 2); if (this.hp <= 0 && this.fuse < 0) this.fuse = fuseOf('moto'); }
    else if (this.hp <= 0) game.breakProp(this, dir);
  }
  update(dt, game) {
    if (this.flash > 0) this.flash -= dt;
    if (this.fuse >= 0) {
      this.fuse -= dt;
      if (this.fuse < 0 && !this.broken) {
        this.broken = true;
        const T = this.kind === 'moto' ? TRAPS.moto : TRAPS.barrel;
        game.explode(this.x, this.z, T.radius, T.dmg, null);
        if (this.kind === 'moto') { mat4.identity(M); mat4.translate(M, this.x, this.y + .3, this.z); game.debris.burst(getModel(game.r, 'moto').voxels, M, { frac: .6, size: .12, spread: 4 }); }
      }
    }
  }
  draw(r, game) {
    if (this.broken) return;
    mat4.identity(M); mat4.translate(M, this.x, this.y, this.z);
    if (this.kind === 'jerkyRack' && this.flash > 0) mat4.rotateZ(M, Math.sin(game.time * 60) * .04);   // 맞으면 덜컹 흔들림
    if (this.kind === 'moto') { mat4.translate(M, 0, 0.28, 0); mat4.rotateX(M, Math.PI / 2); mat4.rotateY(M, this.tilt ?? 0); } // 옆으로 쓰러진 오토바이
    let tint = this.flash > 0 ? FLASH : null;
    if (this.fuse >= 0 && fuseBlink(game.time, this.fuse, fuseOf(this.kind))) tint = FUSE_TINT;   // [fusewarn] 폭발 예정: 주황 깜빡임 (끝에 갈수록 빨리)
    r.drawMesh(getModel(r, this.model).mesh, M, tint);
  }
}

export class SpikeTrap {
  constructor(cx, cz, offset) {
    this.x = cx; this.z = cz; this.t = offset; this.hitSet = new Set(); this.wasUp = false;
  }
  // 0 = 숨음, peek = 경고(끝만 살짝), 1 = 허리 높이까지 솟음 (솟구치는 순간은 riseTime 동안 빠르게)
  get rise() {
    const T = TRAPS.spike;
    if (this.t < T.warnAt) return 0;
    if (this.t < T.upAt) return T.peek;
    return Math.min(1, T.peek + (1 - T.peek) * (this.t - T.upAt) / T.riseTime);
  }
  on(x, z, pad = 0) { return Math.abs(x - this.x) < 1 + pad && Math.abs(z - this.z) < 1 + pad; }
  update(dt, game) {
    const T = TRAPS.spike;
    this.t = (this.t + dt) % T.cycle;
    const up = this.t >= T.upAt;
    if (up && !this.wasUp) {
      this.hitSet.clear(); game.debris.sparks(this.x, 0.3, this.z, 0xdddddd, 10, 3);
      // 솟구치는 순간 위에 있던 시체·떨어진 조각은 붉게 산산조각 나서 사라짐
      game.spikeShredAt(this);
    }
    this.wasUp = up;
    if (!up) return;
    for (const a of game.actors) {
      if (a.dead || a.y > T.hitY || this.hitSet.has(a)) continue;
      if (!this.on(a.x, a.z)) continue;
      this.hitSet.add(a);
      if (applyHit(game, a, { attacker: null, dmg: T.dmg, knock: 2, dir: sign(a.x - this.x) || 1, zone: 'low', knockdown: false, sever: 1.5, hitstop: .04, shake: .08, spike: this })) {
        if (!a.dead && a.state === 'hurt') { a.vy = 4; a.liftOff(); }
      }
    }
  }
  draw(r, game) {
    const H = TRAPS.spike.height;
    mat4.identity(M); mat4.translate(M, this.x, 0, this.z);
    r.drawMesh(getModel(r, 'spikePlate').mesh, M);
    const rise = this.rise;
    if (rise <= 0) return;
    const jitter = rise < .5 ? Math.sin(game.time * 60) * 0.02 : 0;
    mat4.identity(M); mat4.translate(M, this.x, -H + rise * H + jitter, this.z);
    r.drawMesh(getModel(r, 'spikes').mesh, M);
  }
}

// [weaponpick] 바닥 무기 아래 연한 크림색 고리 (rope 인스턴스 버퍼에 채움 — game.render)
export function fillWeaponRings(g, buf, n, cap) {
  const R = WEAPON_PICK.ring, p = g.player;
  for (const it of g.items) {
    if (it.kind !== 'weapon' || it.remove || (it.life < 3 && Math.floor(g.time * 8) % 2)) continue;
    const y = (g.floorAt?.(it.x, it.z) ?? it.y) + .03, near = p && Math.hypot(p.x - it.x, p.z - it.z) < R.near;
    const k = near ? R.k[1] : R.k[0] + (R.k[1] - R.k[0]) * .5 * (1 + Math.sin(g.time * 3.2 + it.x));
    const m = Math.ceil(Math.PI * 2 * R.r / .2);
    for (let i = 0; i < m; i++) {
      if (n >= cap) return n;
      const an = i / m * Math.PI * 2 + g.time * .8, o = n * 7;
      buf[o] = it.x + Math.cos(an) * R.r; buf[o + 1] = y; buf[o + 2] = it.z + Math.sin(an) * R.r * .7; buf[o + 3] = R.size;
      buf[o + 4] = R.col[0] * k; buf[o + 5] = R.col[1] * k; buf[o + 6] = R.col[2] * k; n++;
    }
  }
  return n;
}

export class Item {
  constructor(kind, type, x, z, o = {}) {
    this.kind = kind; this.type = type; this.x = x; this.z = z;
    this.y = o.y ?? 0; this.vy = o.vy ?? 0; this.vx = o.vx ?? 0;
    this.dur = o.dur ?? (kind === 'weapon' ? WEAPONS[type].dur : 0);
    this.value = o.value ?? 1;
    this.life = kind === 'scrap' ? 14 : Infinity;
    this.remove = false;
    this.radius = 0.3;
    this.model = o.model ?? null;   // 모양만 다른 아이템 (예: 'jerky' = 인간 육포, kind는 'food')
    this.heal = o.heal ?? null;     // 음식 회복량 (없으면 game.eatFood 기본값)
  }
  get modelKey() { return this.model ?? (this.kind === 'weapon' ? WEAPON_MODEL[this.type] : this.kind); }
  update(dt, game) {
    this.life -= dt;
    if (this.life <= 0) { this.remove = true; return; }
    const fl = game.floorAt(this.x, this.z);
    if (this.y > fl || this.vy > 0) {
      const y0 = this.y;
      this.vy -= 20 * dt; this.y += this.vy * dt; this.x += this.vx * dt;
      // [rplevels] 높은 데서 빨리 떨어져 한 프레임에 바닥을 지나쳐도 (지하 범퍼카장 등) 바닥에 놓임
      if (this.y <= fl && (this.y > fl - 0.5 || y0 >= fl)) { this.y = fl; this.vy = Math.abs(this.vy) > 3 ? -this.vy * 0.3 : 0; this.vx *= 0.5; }
      if (this.y < (fl > -90 ? fl : game.stage.floorBase(this.x)) - 6) { this.remove = true; return; }   // [bossfix] 층 바닥 기준 (예전: 절대 -6 → 시체 방 y -36에선 떨어뜨린 무기·골드가 바로 사라짐)
    }
    // 음식(체력 회복): 가까이 가면 자동으로 먹음. 체력이 가득이면 남겨 둠
    if (this.kind === 'food' && this.vy === 0) {
      const p = game.player;
      if (!p.alive || p.hp >= p.maxHp) return;
      const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz);
      if (d < 1.3 && d > 0.01) { this.x += dx / d * dt * 4; this.z += dz / d * dt * 4; }   // 살짝 끌려옴
      if (d < 0.5 && Math.abs(p.y - this.y) < 1) { this.remove = true; game.eatFood(p, this); }
      return;
    }
    if (this.kind === 'scrap') {
      const p = game.player;
      if (p.state === 'ko') return;
      const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz);
      if (d < 2.4 && this.vy === 0) { this.x += dx / d * dt * 7; this.z += dz / d * dt * 7; }
      if (d < 0.45) { this.remove = true; game.collectScrap(this.value); }
    }
  }
  draw(r, game) {
    if (this.life < 3 && Math.floor(game.time * 8) % 2) return;
    mat4.identity(M);
    const W = WEAPON_PICK, wpn = this.kind === 'weapon';
    // [weaponpick] 무기: 시체 더미 위로 떠서 천천히 돌며 번쩍임 (손에 쥘 수 있는 물건이 한눈에 보이게)
    const bob = wpn ? W.hover + Math.sin(game.time * 3 + this.x) * W.bob : 0.12 + Math.sin(game.time * 4 + this.x) * 0.06;
    mat4.translate(M, this.x, this.y + bob, this.z);
    mat4.rotateY(M, wpn ? game.time * W.spin + this.x : game.time * (this.kind === 'scrap' ? 5 : 2) + this.x);
    // 동전: 주기적으로 번쩍여서 눈에 띄게
    const glint = this.kind === 'scrap' && ((game.time * 1.7 + this.x * .37) % 1) < 0.12 ? COIN_GLINT
      : wpn && ((game.time / W.every + this.x * .29) % 1) < W.glint ? WEAPON_GLINT : null;
    r.drawMesh(getModel(r, this.modelKey).mesh, M, glint);
  }
}
