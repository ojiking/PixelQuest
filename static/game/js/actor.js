import { pearlDisplay } from './pc_cast.js';
// 모든 캐릭터(플레이어/동료/적)의 공통 기반: 물리, 상태, 공격 진행, 절차적 애니메이션, 부위 렌더링
import { fuseBlink } from './bomber.js';   // [bomberfuse]
import { settleK } from './gibs.js';
import { mat4, clamp, rand } from './math.js';
import { headScale, drawChest } from './fun_fx.js';   // [trophy2] 재미 설정
import { HERO_VIS, FACTORY_FOES, BLOOD, BERSERK, SETTLE, GRAVITY, LANE, ATTACKS, WEAPONS, LIMB_WEAPONS, FLEX, KILL_BREAK, HEADLESS, TRAPS, LIFT, BURN as FIRE, GOLD_RUSH, FACTORY, CRAWL, NIGHTCLUB, ONSCREEN, DASH_HIT, GOLD_AXE, WALL_BODY, FUN } from './config.js';
const PIT_H = -100;   // level.js PIT (순환 import를 피해 값만)
import { hexToRgb } from './voxel.js';
import { getModel, WEAPON_MODEL } from './models.js';
import { tryHits } from './combat.js';
import { butcherPose } from './boss_butcher.js';   // 강철 가면 도살자 공격 자세 (anim 'bt…')
import { ncPose } from './nightclub_foes.js';   // [ncfoes] 나이트클럽 여전사 채찍 자세 (anim 'nc…') · 애완돼지 박치기 자세
import { queenPose } from './boss_queen.js';   // [queen] 지옥 나이트클럽 여왕 공격 자세 (anim 'qn…')
import { rpbossPose } from './boss_mutant.js';   // [rpboss] 뮤턴트 두목 공격 자세 (anim 'rpb…'·'rpx…')
import { acroPose } from './nightclub_acro.js';   // [acro] 채찍 여전사 체술 자세 (재주넘기 웅크림·옆 공중제비·순간 돌진)

const M = mat4.create(), PM = mat4.create(), WM = mat4.create(), RM = mat4.create(), RP = mat4.create();
// 부모가 자식보다 먼저 (위팔→아래팔, 허벅지→정강이)
export const PART_ORDER = ['legB', 'shinB', 'armB', 'handB', 'torso', 'head', 'legF', 'shinF', 'armF', 'handF'];
const PART_HP = { head: .5, armF: .35, armB: .35, handF: .25, handB: .25, legF: .4, legB: .4, shinF: .3, shinB: .3 };
export const CHILD = { armF: 'handF', armB: 'handB', legF: 'shinF', legB: 'shinB' };
const TOP = ['head', 'torso', 'armF', 'armB', 'legF', 'legB'];
const FLASH = [1, 1, 1, .75];
const CHAR = [.08, .05, .03, .7];
const HEAVY = new Set(['barrel', 'moto', 'bt_corpse']); // 머리 위로 들어 던지는 물건 (bt_corpse: 도살자가 던지는 시체)
const BURN = [1, .45, .08, .35];
const WARN = [.55, 1, 1, .62];   // 공격 예고: 피(빨강)와 겹치지 않는 밝은 청록
const GHOST = [.6, .9, 1, .7];   // 숄더 태클 잔상 색
const RAGE = [1, .15, .1, .38];
const FUSE = [1, .55, .06, .6];   // [bomberfuse] 불붙은 폭죽 꼬마 주황   // [foes] 광분한 인간돼지 색
const GOLD_GHOST = [1, .78, .18, .75];   // 골드러쉬 금빛 잔상 색 (마지막 값 = 물드는 정도, GOLD_RUSH.tint)

export class Actor {
  constructor(game, modelKey, o) {
    this.game = game;
    this.modelKey = modelKey;
    this.model = getModel(game.r, modelKey);
    this.x = o.x ?? 0; this.y = 0; this.z = o.z ?? 0;
    this.grounded = true; this.floor = 0;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.facing = 1;
    this.scale = o.scale ?? 1;
    this.team = o.team;
    this.maxHp = this.hp = o.hp;
    this.radius = (this.model.crawl ? CRAWL.radius : 0.32) * this.scale;   // 네 발 몸(인간돼지)은 몸이 길어서 판정 반경을 키움
    this.state = 'idle'; this.st = 0;
    this.walkPhase = 0; this.flash = 0; this.invuln = 0; this.hitstun = 0; this.downT = 0;
    this.fall = 0; this.spin = 0; this.lowered = 0; this.hopLift = 0; this.lean = 0; this.twist = 0; this.grip = -0.6;
    this.dead = false; this.remove = false;
    this.destructible = !!o.destructible;
    this.poise = o.poise ?? 0; this.armorAcc = 0;
    this.attack = null; this.weapon = null;
    this.atkSpeed = 1; this.power = 1;
    this.parts = {};
    for (const k of PART_ORDER) {
      const max = (PART_HP[k] ?? 0) * this.maxHp;
      this.parts[k] = { alive: true, hp: max, max, rz: 0, rx: 0 };
    }
  }

  setState(s) { this.state = s; this.st = 0; }
  get busy() { return !(this.state === 'idle' || this.state === 'walk'); }
  get alive() { return !this.dead && this.state !== 'ko'; }
  armOK(s) { return this.parts['arm' + s].alive && this.parts['hand' + s].alive; }
  legOK(s) { return this.parts['leg' + s].alive && this.parts['shin' + s].alive; }
  hasArms() { return this.armOK('F') || this.armOK('B'); }
  legCount() { return (this.legOK('F') ? 1 : 0) + (this.legOK('B') ? 1 : 0); }
  // 남은 다리 중 가장 긴 쪽 길이 (몸이 그만큼 내려앉음)
  sideLegLen(s) { const m = this.model; return this.parts['leg' + s].alive ? (this.parts['shin' + s].alive ? m.legLen : m.legULen) : 0; }
  legFactor() { const n = this.legCount(); return n === 2 ? 1 : n === 1 ? 0.75 : 0.3; }
  // 한 다리: 깡충 뛰는 순간에만 앞으로 나감 (절뚝거림)
  hopPulse() { return Math.max(0, Math.sin(this.walkPhase)); }
  perk() { return false; }
  // 지금 휘두르는 무기 정의 (무기 > 집어 든 팔·다리·머리)
  heldDef() {
    if (this.weapon) return WEAPONS[this.weapon.type];
    if (this.carry?.limb) return LIMB_WEAPONS[this.carry.limb];
    return null;
  }

  // AI 이동: 낭떠러지·벽을 피하고, 건너편 목표면 점프해서 넘어감
  moveToward(tx, tz, speed) {
    if (!this.grounded) return false; // 공중에선 관성 유지
    const dx = tx - this.x, dz = tz - this.z;
    const d = Math.hypot(dx, dz * 1.3);
    if (d < 0.1) { this.vx = 0; this.vz = 0; return true; }
    this.wantMove = true; // 절뚝거림 박자는 실제 속도가 아니라 걸으려는 의지로 진행
    let sp = speed * this.legFactor();
    if (this.legCount() === 1) sp *= 0.15 + 1.25 * this.hopPulse();
    let vx = dx / d * sp, vz = dz / d * sp * 0.8;
    const g = this.game, look = 0.5;
    const reckless = !!this.def?.reckless;   // 인간돼지: 구덩이를 피하지 않고 그대로 달려듦 (벽만 막힘)
    const ok = (x, z) => { const h = g.floorAt(x, z); return h > -90 ? h <= this.y + 0.4 : reckless; };
    const ux = Math.abs(dx) > 0.05 ? Math.sign(dx) : 0, uz = Math.abs(dz) > 0.05 ? Math.sign(dz) : 0;
    if (!ok(this.x + ux * look, this.z + uz * look * 0.8)) {
      // 앞이 틈/벽: 건너편에 설 곳이 있으면 점프
      if (ux && Math.abs(dx) > 1.2 && this.legCount() > 0) {
        for (const far of [2.4, 3.0]) {
          const lx = this.x + ux * far, lz = this.z;
          const h = g.floorAt(lx, lz);
          if (h > -90 && h <= this.y + 1.1 && ok(lx, lz)) {
            this.vy = 8.8; this.grounded = false;
            this.vx = ux * Math.max(sp, 3.7); this.vz = 0;
            return false;
          }
        }
      }
      // 미끄러지듯 우회: 한 축만 움직여 봄
      if (uz && ok(this.x, this.z + uz * look * 0.8)) vx = 0;
      else if (ux && ok(this.x + ux * look, this.z)) vz = 0;
      else { vx = 0; vz = 0; }
    }
    this.vx = vx; this.vz = vz;
    return false;
  }

  // ------------------------------------------------ 공격
  startAttack(key) {
    const def = ATTACKS[key];
    if (this.team === 'hero' && def.anim !== 'batswing' && (def.weapon || def.anim === 'kick' || def.anim === 'flykick' || def.anim === 'dashAtk')) this.game.sfx?.('swing');
    this.attack = { key, def, t: 0, hit: new Set(), activated: false, ended: false, spawned: false };
    this.setState('attack');
    // 새 효과음(무기방에서 켬): 주인공은 공격할 때 가끔 기합, 펄리수는 가끔 삐비빅
    if (this === this.game.player) { if (!(def.anim === 'dashAtk' && this.game.kiai?.('dash')) && !this.game.kiai?.(def.finisher || def.big || def.anim === 'flykick' || def.anim === 'dashAtk' ? 'big' : 'short')) this.game.sample?.('heroKiai'); }   // 주인공 기합: 공격마다 '얍!', 마무리·큰 공격은 '하앗!' (무기방 , 키로 목소리 선택)
    else if (this === this.game.bot) this.game.sample?.('robotHappy');
    if (!def.air && this.grounded) { this.vx = 0; this.vz = 0; }
    if (def.lunge && this.grounded) this.vx = this.facing * def.lunge;   // 맨주먹: 한 걸음 내딛으며 침
  }

  attackPhase() {
    const a = this.attack;
    if (!a) return null;
    if (a.t < a.def.startup) return 'startup';
    if (a.t < a.def.startup + a.def.active) return 'active';
    return 'recovery';
  }

  updateAttack(dt) {
    const a = this.attack;
    if (!a) return;
    const d = a.def;
    let spd = this.atkSpeed;
    const hd = d.weapon ? this.heldDef() : null;
    if (hd?.slow) spd /= hd.slow;
    if (hd && this.wspd) spd *= this.wspd;
    if (this.berserk) spd *= BERSERK.atkSpeed;           // 광폭화: 공격 속도↑
    a.t += dt * spd;
    const s = d.startup, e = s + d.active;
    if (a.t >= s && (a.t < e || !a.activated)) {
      if (!a.activated && d.lunge && !d.weapon && this.team === 'hero') this.game.punchStreak?.(this, d);
      a.activated = true;
      this.activeFrame(a, dt);
    } else if (a.t >= e && !a.ended) {
      a.ended = true;
      // [dashhit] 판정 구간이 끝나는 프레임의 마지막 이동도 판정 (예전: 마지막 한 걸음은 판정 없이 움직여서, 닿을 거리인데 바로 앞에서 멈춤)
      if ((d.dash || d.rush) && this.team === 'enemy' && a.activated && !d.custom && DASH_HIT.sweep && this.state === 'attack') tryHits(this.game, this, a);
      if (d.dash || d.rush) this.vx = 0;
    }
    if (this.attack === a && a.t >= e + d.recovery) this.endAttack();
  }

  activeFrame(a, dt = 0) {
    const d = a.def, g = this.game;
    if (d.foe && this.foeActive?.(a, dt)) return;
    if (d.custom && this.customActive?.(a, dt)) return;   // [bossfix] 판정을 직접 하는 공격 (도살자 회전 베기: 칼끝을 따라 여러 번 — boss_butcher.js)   // [foes] 육포 공장 적 특수 공격 (factory_foes.js: 도약·갈고리·식칼 던지기·호루라기)
    // 샷건: 한 번만 발사 (탄약 1 소모, 총구 불꽃·산탄 궤적·반동)
    if (d.shot) {
      if (a.spawned) return;
      a.spawned = true;
      const tip = this.weaponTip(1.15);
      g.muzzleFlash(tip, this.facing);
      this.vx = -this.facing * (d.recoil ?? 3.2);      // 반동으로 뒤로 밀림
      if (this.grounded) this.vy = Math.max(this.vy, 1.6);   // 살짝 들썩
      if (this.weapon) { this.weapon.dur -= 1; if (this.weapon.dur <= 0) this.weapon.empty = true; }
      tryHits(g, this, a);
      return;
    }
    // 화염 분사: 매 프레임 불길 입자, 일정 간격마다 판정과 연료 소모
    if (d.flame) {
      const tip = this.weaponTip(1.05);
      g.flameSpray(tip, this.facing, dt); this.flaming = 0.1;   // 화염 스프레이 불빛
    }
    if (d.tick) {
      // 전기톱: 일정 간격마다 판정을 새로 해서 계속 갈아냄
      if (d.rush) this.vx = this.facing * d.rush * this.legFactor(); // 톱을 내밀고 밀고 들어옴
      a.tickT = (a.tickT ?? 0) - dt;
      if (a.tickT > 0) return;
      a.tickT = d.tick;
      a.hit.clear();
      if (d.flame && this.weapon) {
        this.weapon.dur -= 1;
        if (!(this === g.player && g.flameRec)) g.sfx?.('flame');   // 녹음 반복음이 나고 있으면 예전 합성 불 소리는 생략
        if (this.weapon.dur <= 0) { this.weapon.empty = true; a.t = d.startup + d.active; }
      }
      g.debris.sparks(this.x + this.facing * 1.2 * this.scale, this.y + 1.2 * this.scale, this.z + 0.2, 0xffd27a, 3, 3);
      tryHits(g, this, a);
      return;
    }
    if (d.grab) {
      if (!a.spawned) { a.spawned = true; if (d.grab === 'slam') g.grabSlam(this); else g.grabThrow(this); }
      return;
    }
    if (d.projectile === 'barrel') {
      if (!a.spawned) {
        a.spawned = true;
        if (this.carry?.kind === 'moto' && this.team === 'hero') g.stat('moto');
        if (HEAVY.has(this.carry?.kind)) g.spawnProjectile({ kind: this.carry.kind, x: this.x + this.facing * 0.5, y: this.y + 1.7 * this.scale, z: this.z, dir: this.facing, team: this.team, dmg: 0, owner: this, blast: d.blast, air: !!a.toss });   // [airthrow] 점프 중 던지면 높이·멀리
        this.carry = null;
      }
      return;
    }
    if (d.projectile === 'gib') {
      if (!a.spawned) {
        a.spawned = true;
        if (this.carry) g.gibs.throwGib(this.carry, this.x + this.facing * 0.5, this.y + 1.4 * this.scale, this.z, this.facing, this);
        this.carry = null;
      }
      return;
    }
    if (d.projectile) {
      if (!a.spawned) {
        a.spawned = true;
        const o = { kind: d.projectile, x: this.x + this.facing * 0.5 * this.scale, y: this.y + 1.45 * this.scale, z: this.z, dir: this.facing, team: this.team, dmg: d.dmg, owner: this };
        if (d.projectile === 'weapon') {
          if (!this.weapon) return;
          o.weaponType = this.weapon.type; o.dur = this.weapon.dur; o.dmg = WEAPONS[this.weapon.type].throwDmg;
          this.weapon = null;
        }
        g.spawnProjectile(o);
      }
      return;
    }
    if (d.light) return;   // [bomberfuse] 폭죽 꼬마 불붙이기: 판정 없음 (끝나면 enemy.js onAttackEnd → 불붙음)
    if (d.explode) {
      if (!a.spawned) { a.spawned = true; g.explode(this.x, this.z, d.explode.radius, d.explode.dmg, this); }
      return;
    }
    if (d.stomp) { this.vy = Math.min(this.vy, -15); return; } // 착지할 때 판정
    if (d.dash) this.vx = this.facing * d.dash * this.legFactor();
    tryHits(g, this, a);
    if (d.shock && !a.shocked) { a.shocked = true; g.groundShock(this, a); }
  }

  endAttack() {
    this.attack = null;
    this.armorAcc = 0;
    this.spin = 0;
    this.setState(this.grounded ? 'idle' : 'jump');
    this.onAttackEnd?.();
  }

  interrupt() {
    if (this.team === 'enemy' && HEAVY.has(this.carry?.kind)) this.game.dropCarry(this);   // 들고 있던 드럼통을 떨어뜨림 (주인공이 주워 되던질 수 있음)
    if (this.attack) { this.attack = null; this.spin = 0; if (this.state === 'attack') this.setState(this.grounded ? 'idle' : 'jump'); this.onAttackEnd?.(true); }   // [atkfix] 공격을 끊으면 '공격 중' 상태도 풀어 줌 (예전: 상태만 남아 자세 그리기에서 오류 — 휴대폰 actor.js:767)
    this.armorAcc = 0;
  }

  // 손에 든 무기의 끝(총구/노즐) 월드 위치
  weaponTip(len) {
    const root = this.rootMatrix(RM);
    this.partMatrix('handF', root, RP);
    mat4.translate(RP, 0, -this.model.handLen, 0);
    mat4.rotateZ(RP, this.grip);
    return mat4.point([0, 0, 0], RP, len / this.scale, 0.05, 0);
  }

  // 불붙은 상태: 지속 피해(상한 있음, BURN) + 몸에서 불길. 꺼지면 잠깐 다시 옮아붙지 않음
  updateBurn(dt) {
    if (this.burnCd > 0) this.burnCd -= dt;
    const g = this.game;
    if (this.charred && this.dead && !this.remove && g.firefx && !(this.burnT > 0)) {   // [firefx C] 숯이 된 시체: 몇 초 동안 연기·잉걸
      this.charT = (this.charT ?? g.fireFx.charTime) - dt;
      if (this.charT > 0) g.fireFx.smolder(this, dt, this.charT / g.fireFx.charTime);
    }
    if (!(this.burnT > 0) || this.remove) return;
    this.burnT -= dt;
    if (this.burnT <= 0) { this.burnCd = FIRE.immune; return; }
    if (g.firefx) g.fireFx.body(this, dt, this.state === 'panic');   // [firefx C] 새 불 (무기방 F8)
    else if (Math.random() < dt * (this.state === 'panic' ? 45 : 25)) g.debris.puff(this.x + (Math.random() - .5) * .4, this.y + 0.4 + Math.random() * 1.3 * this.scale, this.z, [0xffe14a, 0xff8a1f, 0xd94a2a], 2, .6, .13, .4, -0.6);
    if (!g.firefx && this.state === 'panic' && Math.random() < dt * 6) g.debris.puff(this.x, this.y + 1.6 * this.scale, this.z, [0x3a3632, 0x55504a], 1, .5, .16, .9, -0.4);   // 검은 연기
    this.burnTick = (this.burnTick ?? FIRE.tick) - dt;
    if (this.burnTick > 0 || this.dead) return;
    this.burnTick = FIRE.tick;
    const cap = this.burnCap ?? Infinity;
    if ((this.burnDealt ?? 0) >= cap) return;   // 이번 불로 깎을 만큼 다 깎음: 불길만 남음
    const d = Math.min(FIRE.dmg * (this.burnDmgK ?? 1), cap - (this.burnDealt ?? 0));
    this.burnDealt = (this.burnDealt ?? 0) + d;
    this.hp -= d;
    if (this.hp <= 0) { this.charred = true; g.kill(this, { dir: this.facing, knock: 2, attacker: this.burnBy, mode: 'burn' }); }
  }
  panicking() { return this.panicT > 0 && this.burnT > 0 && !this.dead; }

  // ------------------------------------------------ 물리 / 공통 상태
  physics(dt) {
    this.st += dt;
    // 골드러쉬(주인공 숄더 태클): 몸 주변에서 금가루가 흩날림
    if (this === this.game.player && this.attack?.def.anim === 'dashAtk' && this.attack.t < this.attack.def.startup + this.attack.def.active && Math.random() < dt * GOLD_RUSH.sparks) {
      const G = GOLD_RUSH.spark;
      this.game.debris.spawn(this.x + (Math.random() - .5) * .6, this.y + .3 + Math.random() * 1.6 * this.scale, this.z + (Math.random() - .5) * .4,
        -this.facing * (1 + Math.random() * 2), 1 + Math.random() * 2, (Math.random() - .5) * 1.2, G.color[0], G.color[1], G.color[2], G.size, G.life, G.grav);
    }
    this.updateBurn(dt);
    if (this.flash > 0) this.flash -= dt;
    if (this.invuln > 0) this.invuln -= dt;
    const g = this.game;
    if (this.impaled) { this.vx = this.vy = this.vz = 0; return; }   // 꼬챙이에 꿰뚫려 걸려 있음 (육포 공장)
    // 컨베이어(육포 공장): 바닥에 붙어 있는 모두를 밂 — 시체도 실려 감
    const belt = this.grounded && this.state !== 'ko' ? (g.stage.beltAt?.(this.x, this.z) ?? 0) : 0;   // [pitwall] 구조를 기다리며 쓰러진(ko) 주인공·펄리수는 안 실려 감
    if (belt && !g.wallAt(this.x + belt * dt, this.z, this.y)) this.x += belt * dt;
    // 좌우 이동 (벽에 막힘. 날아가던 몸은 벽에 튕김)
    const wade = this.grounded ? (g.stage.wadeAt?.(this.x, this.z) ?? 1) : 1;   // [cavern] 물웅덩이 속은 느림
    let nx = this.x + this.vx * dt * wade;
    if (g.screenWall) nx = g.screenWall(this, nx);   // [onscreen] 화면 끝 보이지 않는 벽 (날아가던 살아 있는 몸은 튕겨 돌아옴)
    // [wallbody] 서 있는 몸은 몸 두께만큼 앞을 살핌 (벽 속에 반쯤 파묻히지 않게)
    const live = this.state !== 'down' && this.state !== 'dying', br = live ? (this.radius ?? .3) * WALL_BODY.k : 0;
    if (g.wallAt(nx, this.z, this.y) || (br && nx !== this.x && g.wallAt(nx + Math.sign(nx - this.x) * br, this.z, this.y) && !g.wallAt(this.x, this.z, this.y))) {
      if (this.state === 'down' || this.state === 'dying') {
        if (this.flung && Math.abs(this.vx) > 5) g.wallSlam(this);
        this.vx *= -0.3;
      } else this.vx = 0;
    } else this.x = nx;
    const zr = g.stage.zRange?.(this.x, this);   // [cavern] 몸을 넘김 (엘리베이터 난간: 날아가는 적은 넘어감)   // [stairs] 나이트클럽 계단탑: 좁은 계단 폭 안으로만
    const nz = zr ? clamp(this.z + this.vz * dt * wade, Math.max(LANE.zMin, zr[0]), Math.min(LANE.zMax, zr[1])) : clamp(this.z + this.vz * dt * wade, LANE.zMin, LANE.zMax);
    // [onscreen] 걷는 길 앞뒤 끝도 벽: 날아가던 살아 있는 몸은 깊이 방향으로도 튕김
    if (nz !== this.z + this.vz * dt * wade && !this.dead && (this.state === 'down' || this.state === 'hurt') && Math.abs(this.vz) > ONSCREEN.bounceMin) this.vz = -this.vz * ONSCREEN.bounce;
    if (g.wallAt(this.x, nz, this.y) || (br && nz !== this.z && g.wallAt(this.x, nz + Math.sign(nz - this.z) * br, this.y) && !g.wallAt(this.x, this.z, this.y))) this.vz = 0; else this.z = nz;
    // 바닥 (낭떠러지면 끝없이 떨어짐)
    const fl = g.floorAt(this.x, this.z);
    this.floor = fl;
    // 내리막(경사 컨베이어)을 걸을 때는 바닥에 붙여 줌 (안 그러면 매 걸음 살짝 떠서 점프 자세가 됨)
    if (this.grounded && this.vy <= 0 && fl > -90 && this.y > fl && this.y - fl < 0.3) this.y = fl;
    if (this.y > fl + 0.001 || this.vy > 0) {
      this.vy -= GRAVITY * dt;
      this.y += this.vy * dt;
      this.grounded = false;
      if (this.y <= fl && this.vy <= 0) {
        const impact = this.vy;
        this.y = fl; this.vy = 0; this.grounded = true;
        this.onLand(impact);
      }
    } else { this.y = fl; this.grounded = true; }
    if (this.grounded && fl > -90) this.groundY = fl;   // 마지막으로 딛은 바닥 높이 (층이 있어도 '떨어짐'을 그 높이 기준으로 셈)
    const gy = this.groundY ?? 0;
    // 꼬챙이 구덩이(육포 공장): 꼬챙이 끝에 닿으면 꿰뚫려 걸림
    if (fl === PIT_H && g.stage.spikePit?.(this.x) && this.y < g.stage.floorBase(this.x) - FACTORY.spikeDepth + 1.0) { g.impale(this); return; }
    if (this.y < gy - .8 && !this.fallScream && this.team === 'enemy' && !this.dead) { this.fallScream = true; g.scream?.('fall', this); }   // 비명 장치: 낭떠러지로 떨어짐 → 멀어지는 비명
    if (this.y < gy - 3.5 && !this.fellOut) { this.fellOut = true; g.fallOut(this); }
    const sliding = this.state === 'hurt' || ((this.state === 'down' || this.state === 'dying' || this.state === 'ko') && this.grounded);
    if (sliding) { const f = Math.pow(0.004, dt); this.vx *= f; this.vz *= f; }
    this.lowered = this.fall < 0.2 ? Math.min(this.model.legLen - Math.max(this.sideLegLen('F'), this.sideLegLen('B')), this.def?.satDrop ?? Infinity) : 0;   // [scorpsink] satDrop: 다리가 부서져도 이만큼만 내려앉음 (전갈 로봇은 고정 다리가 남아 땅에 파묻히지 않게)
  }

  // 바닥에서 살짝 띄움 (넘어짐·날아감의 시작). [bossfix] 2026-12-02 예전엔 y를 절대값 0.01로 올려서, 바닥이 0보다 낮은 곳
  //  (육포 공장 시체 방 y -36)에서 맞아 넘어지면 몸이 36 m 위로 순간 이동 → 화면 밖으로 사라졌다가 몇 초 뒤 떨어짐 ('보스·주인공이 갑자기 사라짐'의 원인)
  liftOff() { const f = this.floor > -90 ? this.floor : this.y; this.y = Math.max(this.y, f + 0.01); }

  onLand(impact) {
    const g = this.game;
    if (this.state === 'jump') { this.setState('idle'); if (impact < -6) g.sfx?.('land'); }
    else if (this.state === 'attack' && this.attack?.def.stomp) {
      const a = this.attack;
      tryHits(g, this, a);
      g.stompImpact(this);
      a.t = a.def.startup + a.def.active; a.air = false; this.vx = 0;
    }
    else if (this.state === 'attack' && this.attack?.air) {
      if (this.attack.def.momentum) this.attack.air = false; else this.endAttack();
    }
    else if ((this.state === 'down' || this.state === 'dying' || this.state === 'ko') && impact < -4) {
      g.debris.puff(this.x, this.y + 0.1, this.z, [0xbdb6a6, 0x9c958a], 8, 1.5, .14, .45, -0.2);
      if (!(this.quietT > g.time)) g.shake(0.06);   // [bfgquiet] 전갈 BFG에 날아간 몸이 떨어질 땐 화면 흔들림 없음 (여럿이 겹쳐 떨림)
    }
  }

  // hurt/down/getup/dying 처리. 처리했으면 true
  updateCommon(dt) {
    switch (this.state) {
      case 'hurt':
        if (this.st >= this.hitstun) this.setState(this.panicking() ? 'panic' : 'idle');
        return true;
      case 'down':
        if (this.grounded) this.downT += dt;
        if (this.downT > 0.8) this.setState('getup');
        return true;
      case 'getup':
        if (this.st > 0.35) { this.setState(this.panicking() ? 'panic' : 'idle'); this.invuln = this.getupInvuln ?? 0.4; }
        return true;
      case 'dying':
        if ((this.grounded && this.st > 0.55) || this.st > 2.5) this.shatter();
        return true;
      case 'taunt':   // 도발: 멈춰 서서 고개를 젖히고 비웃음 (공격 안 함 → 응징할 틈)
        this.vx *= .8; this.vz *= .8;
        if (this.st >= (this.tauntT ?? 1)) this.setState('idle');
        return true;
      case 'panic': {   // 불붙어 패닉: 팔을 허우적대며 이리저리 뛰어다님 (공격 안 함, 화면·라인 안에서, 낭떠러지는 피함)
        const g = this.game, P = FIRE.panic;
        this.panicT -= dt; this.walkPhase += dt * 15;
        if ((this.screamT = (this.screamT ?? 0) - dt) <= 0) this.screamT = (g.scream?.('burn', this) || .3) + rand(.12, .4);   // 비명 장치: 떨리는 비명을 틈틈이
        if ((this.panicTurn = (this.panicTurn ?? 0) - dt) <= 0) {
          this.panicTurn = rand(P.turn[0], P.turn[1]);
          const a = Math.random() * Math.PI * 2; this.panicVx = Math.cos(a); this.panicVz = Math.sin(a) * .7;
        }
        const hw = (g.halfAt?.(this.z) ?? g.viewHalf) - .8, lo = g.camX - hw, hi = g.camX + hw;   // [onscreen] 깊이마다 다른 화면 폭
        if (this.x < lo) this.panicVx = Math.abs(this.panicVx) + .3; else if (this.x > hi) this.panicVx = -Math.abs(this.panicVx) - .3;
        if (this.z < LANE.zMin + .15) this.panicVz = Math.abs(this.panicVz); else if (this.z > LANE.zMax - .15) this.panicVz = -Math.abs(this.panicVz);
        const ax = this.x + Math.sign(this.panicVx) * .6, az = this.z + Math.sign(this.panicVz) * .4, fh = g.floorAt(ax, az);
        if (fh < -90 || fh > this.y + .4) { this.panicVx = -this.panicVx; this.panicVz = -this.panicVz; this.panicTurn = .3; }   // 낭떠러지·벽 앞에서 돌아섬
        if (this.grounded) { this.vx = this.panicVx * P.speed * this.legFactor(); this.vz = this.panicVz * P.speed * this.legFactor(); }
        if (Math.abs(this.panicVx) > .15) this.facing = Math.sign(this.panicVx);
        if (!this.panicking()) { this.panicT = 0; this.setState('idle'); }
        return true;
      }
      case 'headless': {   // 머리 없는 몸: 비틀대며 몇 걸음 → 털썩 쓰러짐 (쓰러지면 보통 죽음처럼 토막)
        this.walkPhase += dt * 7;
        const wob = Math.sin(this.st * 3.1 + this.x) * .5 + Math.sin(this.st * 7.3) * .25;
        if (Math.random() < dt * .8) this.facing = -this.facing;                    // 방향을 잃고 휘청
        this.vx = this.facing * HEADLESS.speed * (.45 + .55 * Math.abs(Math.sin(this.walkPhase)));
        this.vz = wob * .6;
        if (this.st > this.headlessT || !this.grounded && this.st > .3) {
          this.setState('dying'); this.vx = this.facing * 1.4; this.vy = 2.2; this.grounded = false;
        }
        return true;
      }
    }
    return false;
  }

  // ------------------------------------------------ 애니메이션
  // 각 관절 목표각(T)을 정하고 부드럽게 따라감. hand*/shin* 은 팔꿈치/무릎 굽힘(부모 기준)
  pose(dt) {
    const P = this.parts, t = this.game.time;
    const T = { legF: 0, shinF: 0, legB: 0, shinB: 0, armF: .12, handF: .3, armB: .12, handB: .3, torso: 0, head: 0, grip: -0.6, twist: 0 };
    let fallT = 0, rate = 18, lift = 0, spread = 0;
    // 네 발 뼈대(인간돼지 — model.crawl): 사람 자세 대신 전용 자세. 다른 캐릭터는 아래 switch 그대로
    if (this.model.crawl) ({ fallT, rate, lift } = this.crawlPose(T, t));
    else if (this.acro && (this.state === 'jump' || this.state === 'walk' || this.state === 'idle') && acroPose(this, T, t)) rate = this.poseRate || 30;   // [acro] 체술 중 (공격·맞음은 보통 자세)
    else switch (this.state) {
      case 'idle':
        if (this.team === 'hero' && this.modelKey.startsWith('player') && !this.weapon && !this.carry) {
          // 맨손: 주먹을 턱 앞에 든 파이팅 자세 (살짝 들썩)
          const b = Math.sin(t * 5) * .04;
          if (this.model.lowGuard) {   // 새 모델: 큰 주먹이 얼굴을 가리지 않게 가슴 앞 낮은 가드, 다리를 넓게 벌린 자세
            T.armF = .62 + b; T.handF = 1.45; T.armB = .5 - b; T.handB = 1.55; T.torso = -.08;
            T.legF = .3; T.shinF = -.18; T.legB = -.28; T.shinB = -.12; lift = Math.abs(b) * .3;
          } else {
            T.armF = 1.0 + b; T.handF = 2.0; T.armB = .85 - b; T.handB = 2.15; T.torso = -.06;
            T.legF = .25; T.shinF = -.1; T.legB = -.2; T.shinB = -.15; lift = Math.abs(b) * .3;
          }
        } else if (this.model.brawl) {
          // 적·볼트 고밀도 모델: 원화의 싸움 자세 — 주먹은 허리 높이(얼굴을 가리지 않게), 팔꿈치는 바깥, 다리는 넓게
          const b = Math.sin(t * 2.2) * .04, B = this.model.brawl;
          T.armF = B.arm + b; T.handF = B.hand; T.armB = B.arm - .1 - b; T.handB = B.hand + .05; T.torso = -.04;
          T.legF = B.leg; T.shinF = -.12; T.legB = -B.leg; T.shinB = -.1;
          if (B.grip !== undefined) T.grip = B.grip;
        } else { T.armF = .15 + Math.sin(t * 2.2) * .05; T.armB = .1 - Math.sin(t * 2.2) * .05; T.shinF = -.05; }
        this.gunHold(T, t);
        break;
      case 'walk': {
        const legs = this.legCount();
        if (legs === 1) {
          // 남은 다리로 깡충, 팔은 벌려서 균형
          const pulse = this.hopPulse();
          const sd = this.legOK('F') ? 'F' : 'B';
          T['leg' + sd] = -0.25 + pulse * 0.55;
          T['shin' + sd] = -0.5 + pulse * 0.45;
          T.armF = -0.2 + pulse * 0.3; T.armB = 0.2 - pulse * 0.3;
          T.torso = -0.12 - pulse * 0.1;
          lift = pulse * 0.13; spread = 0.7;
        } else if (legs === 0) {
          // 다리 없음: 팔로 기어감
          const w = Math.sin(this.walkPhase);
          T.armF = 1.7 + w * 0.6; T.armB = 1.7 - w * 0.6; T.handF = -.4 - w * .3; T.handB = -.4 + w * .3; T.torso = -0.35;
        } else {
          const w = Math.sin(this.walkPhase);
          T.legF = w * .7; T.legB = -w * .7;
          T.shinF = -Math.max(0, -w) * .9 - .1; T.shinB = -Math.max(0, w) * .9 - .1;
          T.armF = -w * .55; T.armB = w * .55; T.handF = .35 + Math.max(0, w) * .4; T.handB = .35 + Math.max(0, -w) * .4;
        }
        this.gunHold(T, t);
        break;
      }
      case 'grab': {   // 적을 머리 위로 번쩍 들고 있음 (들어 올리는 동안 팔이 올라감, 걸으면 다리가 움직임)
        const u = Math.min(1, (this.grabT ?? 1) / LIFT.lift), w = this.vx || this.vz ? Math.sin(this.walkPhase) : 0;
        T.armF = T.armB = 1.0 + u * 1.9; T.handF = T.handB = .2; T.torso = u < 1 ? .25 * (1 - u) : -.05; T.head = -.15;
        T.legF = .25 + w * .45; T.legB = -.25 - w * .45; T.shinF = -.25 - Math.max(0, -w) * .6; T.shinB = -.25 - Math.max(0, w) * .6; break;
      }
      case 'jump': T.legF = .9; T.shinF = -1.2; T.legB = -.3; T.shinB = -.9; T.armF = 2.3; T.armB = -.5; break;
      case 'hurt': {   // 맞은 자세: 타격감 새 방식이면 세기에 따라 크기가 다름 (hurtK — 가벼운 타격은 작게, 센 타격은 크게 꺾임)
        const hk = this.hurtK ?? 1;
        T.torso = .3 * hk; T.head = .3 * hk; T.armF = -.6 * hk; T.armB = -.4 * hk; T.handF = .6; T.handB = .6; T.shinF = -.3 * hk; rate = 30; break;
      }
      case 'taunt': {   // 도발: 상체·고개를 뒤로 젖히고 배를 잡고 들썩이며 웃음
        const k = Math.sin(this.st * 26) * .5 + .5;
        T.torso = -.32 - k * .08; T.head = -.55 - k * .12; T.armF = .55; T.armB = .45; T.handF = T.handB = 1.3;
        T.legF = .12; T.legB = -.12; T.shinF = T.shinB = -.08; rate = 22; break;
      }
      case 'panic': {   // 불붙어 패닉: 두 팔을 머리 위로 마구 휘저으며 전력으로 뜀
        const w = Math.sin(this.walkPhase), f = this.st * 19;
        T.legF = w * .85; T.legB = -w * .85; T.shinF = -Math.max(0, -w) * 1.1 - .2; T.shinB = -Math.max(0, w) * 1.1 - .2;
        T.armF = 2.5 + Math.sin(f) * .7; T.armB = 2.5 - Math.sin(f) * .7; T.handF = T.handB = .3;
        T.torso = .12 + Math.sin(f * .5) * .08; T.head = -.35 + Math.sin(f * .7) * .2; rate = 26; break;
      }
      case 'headless': {   // 머리 없는 몸: 팔을 허우적대며 비틀비틀 걷고 상체는 앞으로 기울어 흔들림
        const w = Math.sin(this.walkPhase);
        T.legF = w * .55; T.legB = -w * .55; T.shinF = -Math.max(0, -w) * .8 - .15; T.shinB = -Math.max(0, w) * .8 - .15;
        T.armF = 1.5 + Math.sin(t * 9 + this.x) * .9; T.armB = 1.1 + Math.cos(t * 7.5) * .9; T.handF = .5 + Math.sin(t * 11) * .4; T.handB = .6;
        T.torso = .28 + Math.sin(t * 5.3) * .14; rate = 10; break;
      }
      case 'down': case 'dying': case 'ko': fallT = Math.PI / 2; T.armF = 2.6; T.armB = 2.4; T.handF = .2; T.handB = .5; T.legF = .2; T.shinF = -.4; break;
      case 'getup': fallT = Math.PI / 2 * (1 - Math.min(1, this.st / .35)); T.legF = .8; T.shinF = -1.4; break;
      case 'dash':
        T.torso = -.5; T.armF = -.9; T.armB = -.7; T.handF = .4; T.handB = .4;
        T.legF = .9; T.shinF = -.3; T.legB = -.6; T.shinB = -1.2; T.head = .2; break;
      case 'latched': {   // [foes] 인간돼지가 매달림: 몸을 비틀며 두 팔로 떼어내려 버둥 (연타하면 더 세게 흔듦)
        const w = this.wriggle > 0 ? 1.8 : 1, f = t * 17;
        T.armF = 1.0 + Math.sin(f) * .5 * w; T.armB = 1.2 - Math.sin(f) * .5 * w; T.handF = 1.6 + Math.sin(f * 1.3) * .4; T.handB = 1.5;
        T.torso = .12 + Math.sin(f * .5) * .12 * w; T.twist = Math.sin(f * .7) * .35 * w; T.head = .25 + Math.sin(f * 1.1) * .12;
        const lw = this.vx || this.vz ? Math.sin(this.walkPhase) : 0;
        T.legF = .3 + lw * .35; T.legB = -.3 - lw * .35; T.shinF = -.35; T.shinB = -.35; rate = 26; break;
      }
      case 'repair': T.armF = 1.3 + Math.sin(t * 20) * .3; T.armB = 1.3 - Math.sin(t * 20) * .3; T.handF = .8; T.handB = .8; T.torso = -.4; break;
      case 'attack': if (!this.attack) break; this.poseRate = 0; this.attackPose(T); rate = this.poseRate || 35; break;   // [atkfix] 공격이 이미 끝났으면 그리지 않음
    }
    // 드럼통을 머리 위로 들고 있음
    if (HEAVY.has(this.carry?.kind) && (this.state === 'idle' || this.state === 'walk' || this.state === 'jump')) {
      T.armF = T.armB = 2.9; T.handF = T.handB = 0.2;
    }
    // 오토바이 탑승 / 보너스 스테이지 캐딜락 좌석(seated): 앉은 자세로 핸들을 잡음
    if ((this.mounted || this.seated) && (this.state === 'idle' || this.state === 'walk' || this.state === 'jump' || this.state === 'attack')) {
      T.legF = T.legB = 1.35; T.shinF = T.shinB = -1.35; T.armF = T.armB = this.model.ride?.arm ?? 1.2; T.handF = T.handB = this.model.ride?.hand ?? .35;   // ride: 모델별 핸들 잡는 팔 각도
      T.torso = this.revving ? -.45 : -.25; T.head = 0;
      if (this.seated) { T.torso = -.08; T.head = -.05; if (this.seated === 'rider') { T.armF = T.armB = .75; T.handF = T.handB = 1.5; } else { T.armF = T.armB = 1.0; T.handF = T.handB = .55; } }   // 차: 등을 펴고 앉음 / 뒷좌석(펄리수)은 팔을 내려놓음
    }
    const k = Math.min(1, dt * rate);
    for (const n of PART_ORDER) if (P[n].alive && T[n] !== undefined) P[n].rz += (T[n] - P[n].rz) * k;
    this.grip += (T.grip - this.grip) * k;
    this.twist += (T.twist - this.twist) * k;
    if (this.legCount() === 1 && this.fall < 0.3 && spread === 0 && this.state !== 'attack') spread = 0.35;
    // 모델 기본 벌림 (새 뱀돌이: 팔·다리를 바깥으로 벌린 A자 실루엣). 공격·쓰러짐 중엔 줄임
    const aS = (this.model.armSpread ?? 0) * (this.state === 'attack' ? .35 : fallT ? 0 : 1);
    const lS = (this.model.legSpread ?? 0) * (fallT ? 0 : 1);
    P.armF.rx += (-spread - aS - P.armF.rx) * k;
    P.armB.rx += (spread + aS - P.armB.rx) * k;
    if (lS || P.legF.rx) { P.legF.rx += (-lS - P.legF.rx) * k; P.legB.rx += (lS - P.legB.rx) * k; }
    this.hopLift = lift;
    // 한 다리면 남은 다리 쪽으로 몸이 기움
    const leanT = this.legCount() === 1 && this.fall < 0.3 ? (this.legOK('F') ? 0.14 : -0.14) : 0;
    this.lean += (leanT - this.lean) * Math.min(1, dt * 10);
    this.fall += (fallT - this.fall) * Math.min(1, dt * 12);
    if (this.weapon && FLEX[this.weapon.type] && this.parts.handF.alive) this.simRope(dt); else this.rope = null;
    if (this.weapon2 && FLEX[this.weapon2.type] && this.parts.handB.alive) this.simRope(dt, 'handB', 'rope2', this.weapon2.type); else this.rope2 = null;   // [ncfoes] 왼손 채찍 (모히칸 쌍채찍)
  }

  // 네 발로 기는 몸(인간돼지) 자세: 모델의 기본 뼈대가 이미 네 발 모양(chars_humanpig.js — 머리·앞다리는 몸통의 자식 부위).
  // 몸통 rz = 앞쪽을 드는 기울기(pitch), 팔·고개 각은 '세계 기준'으로 정한 뒤 몸통 기울기를 빼서 넣음 (몸통이 기울어도 앞발은 땅을 짚게)
  // 수치 config.js CRAWL. 돌려주는 값: { fallT(쓰러짐 — rootMatrix에서 옆으로 눕힘), rate(따라가는 빠르기), lift(몸 들썩임 m) }
  crawlPose(T, t) {
    const C = CRAWL, cm = this.model.crawl, st = this.state, o = this.x * 1.7;   // o: 개체마다 박자를 어긋나게
    let pitch = cm.pitch, aF = C.arm, aB = C.arm, head = C.head, fallT = 0, rate = 18, lift = 0;
    T.legF = T.legB = C.thigh; T.shinF = T.shinB = C.knee; T.handF = T.handB = C.elbow;
    const run = (ph, k = 1) => {   // 질주: 앞다리 둘과 뒷다리 둘이 번갈아 뻗고 모임 (몸통이 앞뒤로 흔들리며 들썩임)
      const s = Math.sin(ph), s2 = Math.sin(ph - .6), c = Math.cos(ph), c2 = Math.cos(ph - .6);
      aF = C.arm + s * C.swingA * k; aB = C.arm + s2 * C.swingA * k;
      T.handF = C.elbow + Math.max(0, c) * .8 * k; T.handB = C.elbow + Math.max(0, c2) * .8 * k;    // 앞으로 내딛는 동안 팔꿈치를 접음
      T.legF = C.thigh - s * C.swingL * k; T.legB = C.thigh - s2 * C.swingL * k;
      T.shinF = C.knee - Math.max(0, -c) * .55 * k; T.shinB = C.knee - Math.max(0, -c2) * .55 * k;  // 뒷다리를 당길 때 무릎을 더 접음
      pitch += s * C.rock * k; head -= s * C.rock * .7 * k; lift = Math.abs(Math.sin(ph)) * C.bob * k;
    };
    switch (st) {
      case 'idle': {   // 헐떡이며 노려봄: 몸이 들썩이고 고개를 까딱, 앞발 하나로 땅을 긁음
        if (this.eating) {   // [foevar] 시체를 뜯어먹음: 고개를 처박고 마구 흔들며 뜯음, 앞발로 시체를 누름
          const j = Math.sin(t * 17 + o);
          pitch -= .28; head = C.head - .75 + j * .22; aF = C.arm + .35; aB = C.arm + .1; T.handF = T.handB = C.elbow + .5;
          lift = -.03 + Math.abs(j) * .015; rate = 26; break;
        }
        const b = Math.sin(t * 8 + o);
        pitch += b * .02; lift = b * .006; head += Math.sin(t * 3.1 + o) * .07;
        aF = C.arm + Math.max(0, Math.sin(t * 1.6 + o)) * .35; T.handF = C.elbow + Math.max(0, Math.sin(t * 1.6 + o)) * .6;
        break;
      }
      case 'walk': run(this.walkPhase * C.gallop); rate = 24; break;
      case 'panic': run(this.walkPhase * C.gallop * 1.2); head += Math.sin(t * 21) * .35; rate = 28; break;   // 불붙음: 고개를 마구 흔들며 질주
      case 'headless': run(this.walkPhase * C.gallop * .8, .7); pitch -= .22 + Math.sin(t * 5.3) * .1; rate = 12; break;   // 머리 없는 몸: 앞으로 고꾸라질 듯 비틀비틀
      case 'jump': aF = aB = 1.05; T.handF = T.handB = .1; T.legF = T.legB = .15; T.shinF = T.shinB = -.35; pitch += .12; head += .1; break;   // 공중: 앞발을 뻗고 뒷다리는 뒤로 쭉
      case 'attack': {   // 덮쳐 물기 (eBite, anim 'pounce'): 웅크림 → 앞발을 내뻗으며 도약 → 목덜미를 문 채 고개를 마구 흔듦
        const a = this.attack; if (!a) break;
        const d = a.def, ph = this.attackPhase(), P = C.pounce;
        if (d.anim === 'ncram') {   // [ncfoes] 애완돼지 몸통 박치기: 예고 = 머리를 낮추고 앞발로 바닥을 긁으며 부들부들 / 돌진 = 머리를 숙이고 전력 질주 / 끝 = 헐떡이며 고개를 흔듦
          if (ph === 'startup') { const sc = Math.max(0, Math.sin(t * 16)), rk = Math.sin(t * 7.5); aF = C.arm + sc * .55; T.handF = C.elbow + sc * .8; T.legF = T.legB = C.thigh + .3 + rk * .12; T.shinF = T.shinB = C.knee - .35; pitch -= .24 - rk * .09; head -= .36; lift = -.03 + rk * .02; rate = 28; this.spasm = Math.max(this.spasm ?? 0, .5); }   // [ncfoes] 황소 예고: 몸을 앞뒤로 흔들며 땅 긁기
          else if (ph === 'active') { const sp = Math.min(1, Math.abs(this.vx) / 12); run(t * (22 + sp * 14), 1.25 + sp * .35); pitch -= .18; head -= .4; lift += Math.abs(Math.sin(t * (11 + sp * 7))) * .07 * sp; rate = 40; }   // [ncfoes] 황소 질주: 빠를수록 다리가 빨라지고 등이 들썩
          else { const b = Math.sin(t * 9); pitch += b * .03; head = C.head - .35 + Math.sin(t * 13) * .18; rate = 16; }
          break;
        }
        if (ph === 'startup') {
          T.legF = T.legB = C.thigh + .35; T.shinF = T.shinB = C.knee - .5; aF = aB = C.arm - .2; T.handF = T.handB = .7;
          pitch -= .14; head += .25; lift = P.crouch; rate = 20;
          if (d.foe === 'latch') {   // [foevar] 매달리기 예고: 웅크린 채 엉덩이를 좌우로 실룩실룩 (물기와 구별)
            const W = FACTORY_FOES.pig.latchWarn, w = Math.sin(t * W.wag);
            T.legF = C.thigh + .35 + w * W.amp; T.legB = C.thigh + .35 - w * W.amp; pitch -= Math.abs(w) * .1; lift += Math.abs(w) * .03; rate = 40;
          }
        } else if (ph === 'active') {
          const u = Math.min(1, (a.t - d.startup) / d.active);
          aF = P.reach; aB = P.reach - .2; T.handF = T.handB = .15; T.legF = T.legB = -.05; T.shinF = T.shinB = -.35;
          pitch -= .08; head += .2; lift = Math.sin(u * Math.PI) * P.leap; rate = 34;   // 몸은 수평으로 쭉 펴서 날아듦
        } else {
          aF = .55; aB = .35; T.handF = T.handB = .5; head = C.head - .25 + Math.sin(t * 30) * .3; pitch -= .06; rate = 26;
        }
        break;
      }
      case 'latch': {   // [foes] 주인공 몸에 매달림: 몸을 세워 앞발로 끌어안고 뒷다리로 버둥, 고개를 마구 흔들며 물어뜯음
        pitch += .95; aF = aB = 1.55 + Math.sin(t * 13 + o) * .12; T.handF = T.handB = 1.1; head = .05 + Math.sin(t * 31 + o) * .32;
        T.legF = .4 + Math.sin(t * 17 + o) * .45; T.legB = .4 - Math.sin(t * 17 + o) * .45; T.shinF = T.shinB = -1.0; rate = 30; break;
      }
      case 'hurt': {   // 맞음: 앞발이 들리며 몸을 젖히고 고개가 뒤로 꺾임 (세기 hurtK)
        const hk = this.hurtK ?? 1;
        pitch += .32 * hk; head += .35 * hk; aF = C.arm + .6 * hk; aB = C.arm + .4 * hk; T.handF = T.handB = .5;
        T.legF = T.legB = C.thigh + .15; T.shinF = T.shinB = C.knee - .2; rate = 30; break;
      }
      case 'taunt': {   // 도발: 앞발을 들고 고개를 젖혀 울부짖음
        const k = Math.sin(this.st * 22) * .5 + .5;
        pitch += .4; head += .5 + k * .15; aF = 1.0 + k * .3; aB = .8 - k * .2; T.handF = T.handB = .9; rate = 22; break;
      }
      case 'down': case 'dying': case 'ko': {   // 옆으로 픽 쓰러져 팔다리를 웅크림 (죽어 가면 팔다리를 버둥)
        fallT = Math.PI / 2;
        const tw = st === 'dying' ? Math.sin(t * 26 + o) * .3 * Math.max(0, 1 - this.st * 1.5) : 0;
        aF = .9 + tw; aB = .7 - tw; T.handF = T.handB = 1.0; T.legF = 1.2 - tw; T.legB = 1.0 + tw; T.shinF = T.shinB = -1.6; head = -.25; pitch = 0;
        break;
      }
      case 'getup': fallT = Math.PI / 2 * (1 - Math.min(1, this.st / .35)); break;
    }
    // [foes] 경련 (2026-12-02 '움직임이 훨씬 난폭하게'): 미쳐 날뛰는 인간돼지는 달리며 고개·몸통·다리가 제멋대로 떨림 (세기 spasm — factory_foes.js foeTick)
    //  박치기 도약(eLunge) 예고 중엔 웅크린 채 온몸을 부들부들
    const sp = this.spasm ?? 0, lungeTele = st === 'attack' && this.attack?.def.foe === 'lunge' && this.attackPhase() === 'startup';
    if (!fallT && (sp > 0 || lungeTele) && (st === 'walk' || st === 'jump' || st === 'idle' || st === 'attack')) {
      const k = lungeTele ? 1.2 : sp;
      head += (Math.sin(t * 43 + o) * .28 + Math.sin(t * 17.3 + o * 3) * .18) * k;
      pitch += Math.sin(t * 31 + o * 2) * .1 * k;
      aF += Math.sin(t * 37 + o) * .25 * k; aB += Math.sin(t * 29 + o * 1.3) * .22 * k;
      T.legF += Math.sin(t * 27 + o) * .2 * k; T.legB -= Math.sin(t * 23 + o * 2) * .2 * k;
      lift += Math.abs(Math.sin(t * 19 + o)) * .035 * k;
      if (lungeTele) rate = 40;
    }
    // 앞다리(팔)를 둘 다 잃으면 가슴·얼굴을 바닥에 끌며 뒷다리로 밀고 감
    if (!fallT && !this.armOK('F') && !this.armOK('B')) { pitch -= .7; head += .5; }
    T.torso = pitch; T.armF = aF - pitch; T.armB = aB - pitch; T.head = head - pitch;
    return { fallT, rate, lift };
  }

  // 채찍·체인: 손잡이 끝에 매달린 마디들을 간단한 물리(Verlet)로 움직임
  //  [ncfoes] hand·slot·type: 왼손 채찍(쌍채찍)도 같은 방식으로 (this.rope2)
  simRope(dt, hand = 'handF', slot = 'rope', type = this.weapon.type) {
    const f = FLEX[type], g = this.game;
    const root = this.rootMatrix(RM);
    this.partMatrix(hand, root, RP);
    mat4.translate(RP, 0, -this.model.handLen, 0);
    mat4.rotateZ(RP, this.grip);
    mat4.translate(RP, f.handle / this.scale, 0, 0);
    const ax = RP[12], ay = RP[13], az = RP[14];
    let dx = RP[0], dy = RP[1], dz = RP[2];
    const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
    const segL = i => (f.segLens ? f.segLens[i - 1] : f.seg) * this.scale; // i번째 마디 길이
    if (!this.cum || this.cumType !== type) { // 손잡이부터 각 점까지 누적 거리
      this.cum = [0]; this.cumType = type;
      for (let i = 1; i <= f.segs; i++) this.cum.push(this.cum[i - 1] + segL(i));
    }
    const cum = this.cum;
    if (!this[slot] || this[slot].type !== type) {
      this[slot] = { type, p: [] };
      for (let i = 0; i <= f.segs; i++) {
        const x = ax + dx * cum[i], y = ay + dy * cum[i], z = az + dz * cum[i];
        this[slot].p.push([x, y, z, x, y, z]);
      }
    }
    const P = this[slot].p;
    const swinging = (this.attack?.def.weapon || this.attack?.def.flex) && this.attackPhase() !== 'recovery';   // [ncfoes] flex: 여전사 채찍 공격도 휘두를 때 곧게 폄
    const stiff = 1 - Math.pow(1 - (swinging ? f.stiffAtk : f.stiffIdle), dt * 60);
    P[0][0] = P[0][3] = ax; P[0][1] = P[0][4] = ay; P[0][2] = P[0][5] = az;
    const gstep = f.grav * dt * dt;
    for (let i = 1; i < P.length; i++) {
      const q = P[i];
      const vx = (q[0] - q[3]) * f.damp, vy = (q[1] - q[4]) * f.damp, vz = (q[2] - q[5]) * f.damp;
      q[3] = q[0]; q[4] = q[1]; q[5] = q[2];
      q[0] += vx; q[1] += vy - gstep; q[2] += vz;
      // 손잡이 방향으로 곧게 뻗으려는 힘 (휘두를 때 강해짐 → 휘어지며 펴짐)
      q[0] += (ax + dx * cum[i] - q[0]) * stiff;
      q[1] += (ay + dy * cum[i] - q[1]) * stiff;
      q[2] += (az + dz * cum[i] - q[2]) * stiff;
    }
    for (let it = 0; it < 4; it++) {
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i];
        const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2];
        const d = Math.hypot(ex, ey, ez) || 1e-6;
        const k = segL(i) / d;
        b[0] = a[0] + ex * k; b[1] = a[1] + ey * k; b[2] = a[2] + ez * k;
      }
    }
    for (let i = 1; i < P.length; i++) {
      const fl = g.floorAt(P[i][0], P[i][2]);
      if (fl > -90 && P[i][1] < fl + 0.04) P[i][1] = fl + 0.04;
    }
    // 채찍 끝이 빠르게 움직이면 '딱' 불꽃
    if (f.crack && swinging && this.attackPhase() === 'active') {
      const t = P[P.length - 1];
      if (Math.hypot(t[0] - t[3], t[1] - t[4], t[2] - t[5]) / Math.max(dt, 1e-3) > 9 && Math.random() < 0.5) g.debris.sparks(t[0], t[1], t[2], 0xfff3c0, 3, 2);
    }
  }

  // 줄 마디를 인스턴스 큐브로 채움
  fillRope(buf, n, cap) {
    if (this.hidden || this.ropeHide) return n;   // [ncfoes] ropeHide: 채찍을 몸에 감는 동안은 nightclub_foes.js가 따로 그림
    if (this.rope2) n = this.fillRopeOne(this.rope2, buf, n, cap);   // [ncfoes] 왼손 채찍
    return this.rope ? this.fillRopeOne(this.rope, buf, n, cap) : n;
  }
  fillRopeOne(rope, buf, n, cap) {
    const f = FLEX[rope.type], P = rope.p, s = this.scale;
    const C = f.colors.map(hexToRgb), T = hexToRgb(f.tip);
    const put = (x, y, z, size, c) => {
      if (n >= cap) return;
      const o = n * 7;
      buf[o] = x; buf[o + 1] = y; buf[o + 2] = z; buf[o + 3] = size; buf[o + 4] = c[0]; buf[o + 5] = c[1]; buf[o + 6] = c[2];
      n++;
    };
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], u = i / (P.length - 1);
      const size = (f.size[0] + (f.size[1] - f.size[0]) * u) * s;
      const c = i >= P.length - 2 ? T : C[i % C.length];
      if (f.stick && i - 1 >= f.stick.from) {
        // 단단한 막대: 마디를 따라 큐브를 촘촘히 (양 끝은 검은 띠)
        const SC = hexToRgb(f.stick.color), BC = hexToRgb(f.stick.band), m = 7;
        for (let k = 0; k <= m; k++) {
          const u2 = k / m;
          put(a[0] + (b[0] - a[0]) * u2, a[1] + (b[1] - a[1]) * u2, a[2] + (b[2] - a[2]) * u2, f.stick.size * s, k === 0 || k === m ? BC : SC);
        }
        continue;
      }
      if (f.ball) {
        put(b[0], b[1], b[2], size, c);                                                     // 고리
        put((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, size * 0.55, C[1]);    // 연결부
      } else {
        put((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, size, c);
        put(b[0], b[1], b[2], size * 0.95, c);
      }
    }
    if (f.ball) {
      const t = P[P.length - 1], b = f.ball * s;
      put(t[0], t[1], t[2], b, T);
      if (f.spikes) { // 가시: 쇠공 둘레 6방향
        const SC = hexToRgb(f.spikes), o = b * 0.62, ss = b * 0.32;
        for (const [ox, oy, oz] of [[o, 0, 0], [-o, 0, 0], [0, o, 0], [0, -o, 0], [0, 0, o], [0, 0, -o]]) put(t[0] + ox, t[1] + oy, t[2] + oz, ss, SC);
      }
    }
    return n;
  }

  // 양손 총기(샷건·화염 스프레이)는 늘어뜨리지 않고 총구를 앞쪽 아래로 향한 '로우 레디' 자세로 듦
  gunHold(T, t) {
    const w = this.weapon?.type;
    if (w === 'goldaxe' && this.team === 'hero') { this.bigAxeHold(T, t); return; }   // [goldaxe]
    if (w !== 'shotgun' && w !== 'flamer') return;
    const bob = Math.sin(t * 3) * .03;
    // 허리 높이에서 총구를 앞으로 수평: 오른팔은 팔꿈치를 뒤로 접어 개머리판을 옆구리에 끼고, 왼팔은 앞에서 총열을 받침
    T.armF = .15 + bob; T.handF = 1.55; T.grip = -1.72;
    T.armB = .75 + bob; T.handB = .85; T.twist = .42;   // 몸을 옆으로 돌려 총이 화면 가로로 보이게
                          // 왼손: 앞쪽 펌프를 받침
    T.torso = -.05;
  }

  // [goldaxe] 황금 대도끼를 휘두르는 동안 날 끝을 따라 금빛 잔상 (config.js GOLD_AXE.trail)
  goldTrail(a, active) {
    if (!active || this.weapon?.type !== 'goldaxe' || a.t - (a.trailed ?? -1) < GOLD_AXE.trail.every) return;
    a.trailed = a.t; this.game.goldTrail?.(this);
  }
  // [goldaxe] 황금 대도끼: 늘어뜨리면 2.4 m 자루가 바닥을 뚫으므로, 두 손으로 쥐고 어깨에 걸쳐 멤 (날은 머리 뒤 위쪽) — 수치 config.js GOLD_AXE.hold
  bigAxeHold(T, t) {
    const H = GOLD_AXE.hold, bob = Math.sin(t * 3) * .03;
    T.armF = H.arm + bob; T.handF = H.elbow; T.grip = H.th - (T.armF + T.handF);
    T.armB = H.armB + bob; T.handB = H.elbowB; T.twist = H.twist; T.torso = H.torso;
  }

  attackPose(T) {
    const a = this.attack, d = a.def, ph = this.attackPhase(), t = this.game.time;
    const S = ph === 'startup', A = ph === 'active';
    this.spin = 0;
    switch (d.anim) {
      case 'punchF': // 잽: 가드 자세에서 앞손을 곧게 내지름 (어깨를 들며 팔꿈치를 펴는 동작)
        T.armF = S ? 1.05 : A ? 1.62 : 1.2; T.handF = S ? 2.15 : A ? 0.02 : 1.2;
        T.armB = .95; T.handB = 2.1;                         // 뒷손은 턱 앞 가드
        T.torso = A ? -.22 : -.08; T.twist = S ? -.1 : A ? .4 : .2; T.head = A ? .1 : 0;   // 칠 때 몸을 옆으로 돌려 팔이 화면 가로로 뻗어 보이게
        T.legF = .42; T.shinF = -.1; T.legB = -.32; T.shinB = -.28; break;
      case 'punchB': // 스트레이트: 허리를 크게 틀며 뒷손을 끝까지 뻗음
        T.armB = S ? 1.0 : A ? 1.66 : 1.2; T.handB = S ? 2.2 : A ? 0.02 : 1.2;
        T.armF = .9; T.handF = 2.1;
        T.torso = A ? -.3 : -.05; T.twist = S ? -.35 : A ? .5 : .25; T.head = A ? .12 : 0;
        T.legF = .48; T.shinF = -.15; T.legB = -.42; T.shinB = -.15; break;
      case 'elbow': // 팔꿈치 훅: 팔을 접은 채 몸통 회전으로 휘두름
        T.armF = S ? 1.3 : 1.6; T.handF = 2.6; T.armB = .95; T.handB = 2.1;
        T.torso = A ? -.25 : 0; T.twist = S ? -.45 : A ? .55 : .3; T.head = A ? .15 : 0;
        T.legF = .42; T.legB = -.32; T.shinB = -.25; break;
      case 'kick': // 앞차기: 무릎을 당겼다가 발바닥으로 밀어 찬다 (상체를 뒤로 젖혀 균형)
        T.legF = S ? 1.3 : A ? 1.62 : .8; T.shinF = S ? -1.9 : A ? 0.02 : -.9;
        T.legB = -.12; T.shinB = -.08;
        T.torso = S ? .15 : A ? .45 : .2; T.armF = .7; T.handF = 1.9; T.armB = .4; T.handB = 1.9; break;
      case 'knee': // 멱살 잡고 무릎 올려차기
        T.armF = T.armB = A ? 1.0 : 1.3; T.handF = T.handB = .6; T.torso = A ? .25 : 0;
        T.legF = S ? .4 : A ? 1.75 : .9; T.shinF = S ? -.6 : A ? -2.2 : -1.2; T.legB = -.15; break;
      case 'gthrow': // 몸을 비틀어 집어던짐
        T.armF = T.armB = S ? 1.5 : 2.4; T.handF = T.handB = .2; T.twist = S ? .9 : -1.0; T.torso = S ? .15 : -.35;
        T.legF = .45; T.shinF = -.3; T.legB = -.35; T.shinB = -.35; break;
      case 'flykick': T.legF = 1.45; T.shinF = 0; T.legB = -.5; T.shinB = -1.3; T.torso = .25; T.armF = -.8; T.armB = 1.4; break;
      case 'swing': // 내려찍기 (파이프, 도끼, 곡괭이)
        T.armF = S ? 3.0 : A ? .55 : .35; T.handF = S ? .6 : 0;
        T.torso = S ? .2 : -.25; T.armB = .3; T.legF = .35; T.legB = -.25; T.shinB = -.3; break;
      case 'slam': // 두 손 내려찍기 (오함마, 덩치)
        T.armF = T.armB = S ? 3.0 : A ? .7 : .5; T.handF = T.handB = S ? .3 : 0;
        T.torso = S ? .3 : -.45; T.legF = .4; T.shinF = -.4; T.legB = -.3; T.shinB = -.5; break;
      case 'gslam': { // [goldaxe] 황금 대도끼 내려찍기: 두 손으로 머리 뒤까지 젖혔다가, 팔을 앞으로 뻗어 긴 자루 끝 날이 앞쪽 바닥을 때림 (도끼 방향 th — config.js GOLD_AXE.slam)
        const G = GOLD_AXE.slam, P = S ? G.up : A ? G.hit : G.end;
        T.armF = T.armB = P.arm; T.handF = T.handB = P.elbow; T.grip = P.th - (P.arm + P.elbow);
        T.torso = P.torso; T.legF = .45; T.shinF = -.4; T.legB = -.35; T.shinB = -.5;
        if (A) this.poseRate = 45;
        this.goldTrail(a, A); break;
      }
      case 'hslash': case 'hswing': // 몸을 비틀어 가로로 휘두름 (마체테, 배트, 쇠사슬)
        T.armF = S ? 1.2 : 1.45; T.handF = .1; T.grip = -1.57;
        T.armB = .6; T.handB = .8;
        T.twist = S ? 1.1 : A ? -0.9 : -0.4;
        T.legF = .35; T.legB = -.3; T.shinB = -.3;
        if (d.anim === 'hswing') T.torso = S ? .15 : -.2;
        break;
      case 'batswing': { // 야구 배트 풀스윙. 배트 방향 θ = armF + handF + grip (0 = 정면 수평, 1.57 = 위, 3.14 = 뒤)
        const big = d.big ? 1.15 : 1;
        // 세 자세: 장전(배트를 뒷어깨 위로, 앞발 들기) → 임팩트(팔을 뻗고 배트 수평) → 마무리(반대 어깨 위로 감김)
        // 두 손은 항상 손잡이를 함께 잡음 (armB/handB = armF/handF). twist .42 = 완전한 옆모습 → 옆모습 근처에서만 비틀어 배트가 계속 보이게
        const LOAD = { armF: 1.95, handF: 1.65, th: 1.95 * big, twist: .85, torso: .16, head: -.05, legF: .75, shinF: -1.05, legB: -.08, shinB: -.2 };
        const HIT = { armF: 1.5, handF: .08, th: 0, twist: .42, torso: -.28, head: .1, legF: .6, shinF: -.08, legB: -.55, shinB: -.25 };
        const FOL = { armF: 1.35, handF: .4, th: .25, twist: -.6 * big, torso: -.18, head: .05, legF: .5, shinF: -.1, legB: -.6, shinB: -.45 };   // 마무리: 위로 쳐들지 않고 가슴 높이에서 수평으로 계속 돌아 몸 뒤로 감김
        const both = () => { T.armB = T.armF; T.handB = T.handF; };
        const mix = (A0, B0, u) => { for (const k in A0) { const v = A0[k] + (B0[k] - A0[k]) * u; if (k === 'th') T.grip = v - (T.armF + T.handF); else T[k] = v; } both(); };
        const set = P0 => { for (const k in P0) if (k !== 'th') T[k] = P0[k]; T.grip = P0.th - (P0.armF + P0.handF); both(); };
        if (S) { set(LOAD); this.poseRate = 16; }                   // 천천히 감아 올림 (예비 동작이 보이게)
        else if (A) {                                                // 임팩트 구간: 순식간에 휘두름
          const u = Math.min(1, (a.t - d.startup) / d.active);
          if (u < .55) mix(LOAD, HIT, u / .55); else mix(HIT, FOL, (u - .55) / .45);
          this.poseRate = 70;
          if (!a.trailed) { a.trailed = 0; if (this.team === 'hero') this.game.sfx?.('batswing'); }   // 휘두르는 순간 '부웅'
          if (a.t - a.trailed > .012) { a.trailed = a.t; this.game.batTrail?.(this); }   // 배트 끝 잔상
        } else {                                                     // 마무리: 감긴 자세로 잠깐 멈췄다가 풀림
          const r = (a.t - d.startup - d.active) / d.recovery;
          set(FOL); this.poseRate = r < .45 ? 40 : 9;
        }
        break;
      }
      case 'golf': // 아래에서 위로 올려치기
        T.armF = S ? -1.0 : A ? 2.7 : 2.3; T.armB = S ? -.9 : A ? 2.5 : 2.1;
        T.handF = 0; T.handB = .2; T.grip = -1.57;
        T.torso = S ? -.35 : .15; T.twist = S ? .5 : A ? -.6 : -.4;
        T.legF = .3; T.shinF = -.35; T.legB = -.2; T.shinB = -.35; break;
      case 'flame': { // 화염 스프레이: 노즐을 앞으로, 살짝 흔들며 분사
        const j = Math.sin(t * 7) * .12;
        T.armF = 1.3 + j; T.armB = 1.15 + j; T.handF = .1; T.handB = .5; T.grip = -1.5;
        T.torso = -.1; T.legF = .4; T.legB = -.3; T.shinB = -.25; break;
      }
      case 'shoot': { // 샷건: 어깨에 붙여 조준 → 발사 반동 → 펌프 장전
        const ta = a.t - d.startup;                      // 발사 순간부터 지난 시간
        T.legF = .5; T.shinF = -.15; T.legB = -.45; T.shinB = -.3;   // 앞발을 내딛고 버티는 자세
        T.twist = .42;                                   // 옆모습: 총이 화면 가로로 길게 보이게
        if (ta < 0) {                                    // 조준: 개머리판을 어깨에, 총열 수평
          T.armF = 1.78; T.handF = .05; T.grip = -1.83; T.armB = 1.7; T.handB = .2;   // 어깨 높이로 들어 총열 수평
          T.torso = -.12; T.head = .08;
        } else if (ta < .16) {                           // 반동: 상체가 젖혀지고 총구가 위로 튐
          const k = 1 - ta / .16;
          T.armF = 1.78 + .6 * k; T.handF = .05; T.grip = -1.83 + .2 * k; T.armB = 1.65 + .5 * k; T.handB = .3;
          T.torso = .1 + .45 * k; T.head = -.25 * k; T.legF = .7; T.shinF = -.05;
        } else {                                         // 펌프: 왼손을 당겼다 밀며 장전, 탄피 배출
          const u = Math.min(1, (ta - .16) / .26), pull = Math.sin(u * Math.PI);
          T.armF = 1.7; T.handF = .1; T.grip = -1.82; T.armB = 1.6 - pull * .45; T.handB = .2 + pull * .7;
          T.torso = -.05; T.head = .05;
          if (u > .45 && !a.pumped) { a.pumped = true; this.game.shellEject?.(this); }
        }
        break;
      }
      case 'saw': { // 전기톱: 앞으로 내밀고 덜덜 떨림
        const j = Math.sin(t * 90) * .05;
        T.armF = 1.25 + j; T.armB = 1.1 - j; T.handF = .15; T.handB = .45; T.grip = -1.35;
        T.torso = -.15; T.twist = Math.sin(t * 50) * .03;
        T.legF = .4; T.legB = -.35; T.shinB = -.25; break;
      }
      case 'dashAtk': { // 숄더 태클: 상체를 깊게 숙이고 앞 어깨·팔뚝을 방패처럼 내밀어 들이받음
        const run = Math.sin(t * 30);
        T.torso = S ? -.45 : -.95; T.head = .55;
        T.armF = 1.75; T.handF = 2.5;           // 앞팔: 팔꿈치를 앞으로, 팔뚝은 가슴 앞에 접음
        T.armB = -1.0; T.handB = .5;            // 뒷팔: 뒤로 크게 젖힘
        T.legF = .9 + run * .5; T.shinF = -1.0 - Math.max(0, run) * .6; T.legB = -.7 - run * .4; T.shinB = -.6;
        T.twist = -.5; break;
      }
      case 'stomp': // 두 발로 내려찍기
        T.legF = S ? .9 : .15; T.shinF = S ? -1.4 : -.1; T.legB = S ? .7 : -.15; T.shinB = S ? -1.4 : -.1;
        T.armF = 2.4; T.armB = 2.2; T.torso = .15; break;
      case 'hurl':   // 두 팔로 드럼통을 머리 위로 번쩍 → 앞으로 내던짐
        T.armF = T.armB = S ? 3.0 : .9; T.handF = T.handB = S ? .4 : 0; T.torso = S ? .3 : -.35; T.legF = S ? .2 : -.3; T.legB = S ? -.2 : .3; break;
      case 'throw':
        T.armF = S ? 2.9 : 1.2; T.handF = S ? .8 : 0; T.torso = S ? .25 : -.2; T.armB = .4; break;
      case 'pounce':   // 덮쳐 물기 — 네 발 몸(인간돼지)은 crawlPose가 처리, 사람 몸이 쓰면 돌진 자세
      case 'charge':
        if (S) { T.torso = -.5; T.armF = T.armB = -.9; T.legF = .5; T.shinF = -.6; T.legB = -.5; T.shinB = -.4; }
        else if (A) { const w = Math.sin(t * 28); T.legF = w * .9; T.legB = -w * .9; T.shinF = -Math.max(0, -w) * 1.1; T.shinB = -Math.max(0, w) * 1.1; T.torso = -.6; T.armF = T.armB = -1.1; }
        else { T.head = Math.sin(t * 9) * .35; T.armF = .3; T.armB = .3; T.torso = .15; }
        break;
      // [foes] 육포 공장 적 개성 공격 자세
      case 'flurry': {   // 도살꾼 난도질: 예고 = 마체테를 머리 위로 치켜들고 부들부들 / 베기 = 위아래로 번갈아 내려 긋고 올려 그으며 밀고 들어감
        const run = Math.sin(t * 24);
        if (S) { const j = Math.sin(t * 46) * .14; T.armF = 2.95 + j; T.handF = .55; T.grip = -.3; T.armB = 2.0 + j; T.handB = .9; T.torso = .22; T.head = -.2 + j; T.legF = .5; T.shinF = -.5; T.legB = -.45; T.shinB = -.35; this.poseRate = 30; }
        else if (A) {
          const k = (a.t - d.startup) / (d.tick || .25), n = Math.floor(k), u = k - n, dn = n % 2 === 0;
          T.armF = dn ? 2.8 - u * 2.6 : .2 + u * 2.6; T.handF = .15; T.grip = dn ? -.6 : -1.2; T.twist = dn ? .5 - u : -.5 + u;
          T.armB = .5; T.handB = 1.2; T.torso = -.32; T.head = .15;
          T.legF = .55 + run * .35; T.legB = -.45 - run * .35; T.shinF = -.3 - Math.max(0, -run) * .6; T.shinB = -.4 - Math.max(0, run) * .6; this.poseRate = 60;
        } else { T.armF = .35; T.handF = .3; T.armB = .3; T.torso = -.15 + Math.sin(t * 6) * .06; T.head = .35; T.legF = .3; T.legB = -.3; T.shinB = -.3; this.poseRate = 10; }   // 숨 고르기: 칼을 늘어뜨리고 헐떡
        break;
      }
      case 'leap': {   // 도살꾼 도약 내려찍기: 웅크리며 칼을 뒤로 → 공중에서 두 팔로 칼을 머리 위로 → 착지하며 깊게 내리찍은 자세
        if (S) { T.legF = 1.0; T.shinF = -1.6; T.legB = -.1; T.shinB = -1.4; T.torso = -.45; T.armF = 3.0; T.handF = .6; T.armB = 2.6; T.handB = .4; T.head = .3; this.poseRate = 22; }
        else if (A) { T.legF = 1.25; T.shinF = -1.7; T.legB = .2; T.shinB = -1.5; T.torso = .25; T.armF = 3.1; T.handF = .3; T.armB = 2.9; T.handB = .3; T.head = -.15; this.poseRate = 30; }
        else { T.legF = .75; T.shinF = -1.0; T.legB = -.55; T.shinB = -.5; T.torso = -.7; T.armF = .25; T.handF = 0; T.armB = .3; T.handB = .2; T.head = .4; this.poseRate = 50; }
        break;
      }
      case 'hookthrow': case 'yank': {   // 해체꾼 갈고리·조련사 낚아채기: 예고 = 머리 위로 빙빙 돌림 / 던짐 = 팔을 곧게 뻗음 / 끝 = 뒤로 젖히며 감아 당김
        const big = d.anim === 'yank' ? 1.15 : 1;
        if (S) { const c = t * 16; T.armF = 2.75 + Math.sin(c) * .35; T.handF = .4 + Math.cos(c) * .3; T.armB = .5; T.handB = 1.0; T.torso = .12 * big; T.twist = Math.sin(c) * .2; T.legF = .4; T.legB = -.35; T.shinB = -.3; this.poseRate = 30; }
        else if (A) { T.armF = 1.6; T.handF = 0; T.grip = -1.57; T.armB = .9; T.handB = .6; T.torso = -.3; T.head = .1; T.legF = .6; T.shinF = -.2; T.legB = -.5; T.shinB = -.2; this.poseRate = 40; }
        else { T.armF = .8; T.handF = 1.2; T.armB = .7; T.handB = 1.2; T.torso = .3; T.head = -.1; T.legF = .1; T.legB = -.55; T.shinB = -.4; }
        break;
      }
      case 'chainsweep': {   // 조련사 휩쓸기: 예고 = 한 팔을 머리 위로 들고 사슬을 빙빙 / 휩쓸기 = 허리를 크게 돌리며 팔을 수평으로
        if (S) { const c = t * 15; T.armF = 2.9 + Math.sin(c) * .15; T.handF = .3; T.armB = .6; T.handB = 1.0; T.torso = .1; T.twist = .5 + Math.sin(c) * .15; T.legF = .45; T.legB = -.4; T.shinB = -.3; this.poseRate = 28; }
        else { const u = A ? Math.min(1, (a.t - d.startup) / d.active) : 1; T.armF = 1.5; T.handF = 0; T.grip = -1.57; T.armB = .4; T.handB = .9; T.twist = 1.0 - 2.1 * u; T.torso = -.25; T.legF = .55; T.shinF = -.2; T.legB = -.5; T.shinB = -.3; this.poseRate = A ? 45 : 14; }
        break;
      }
      case 'roar': {   // 조련사 호루라기·포효: 고개를 젖히고 두 팔을 벌려 부들부들 (예고) → 앞으로 숙이며 울부짖음
        const j = Math.sin(t * 40) * .1;
        if (S) { T.head = -.6 + j; T.torso = .3; T.armF = 2.3 + j; T.armB = 2.1 - j; T.handF = .5; T.handB = 1.6; T.legF = .4; T.legB = -.4; T.shinF = T.shinB = -.2; }
        else { T.head = .3 + j * 2; T.torso = -.25; T.armF = 1.2 + j; T.armB = 1.1 - j; T.handF = T.handB = .9; T.legF = .5; T.legB = -.5; T.shinF = T.shinB = -.3; }
        break;
      }
      case 'fuse': T.armF = 2.6; T.armB = 2.6; T.head = Math.sin(t * 30) * .15; break;
      case 'spin':
        T.legF = 1.4; T.shinF = 0; T.armF = 1.5; T.armB = 1.5; T.handF = T.handB = 0;
        if (A) this.spin = ((a.t - d.startup) / d.active) * Math.PI * 4;
        break;
      case 'wspin': // 무기를 수평으로 뻗고 제자리 회전 (강철 체인)
        T.armF = 1.45; T.handF = 0; T.grip = -1.57; T.armB = .4; T.handB = .8;
        T.legF = .35; T.legB = -.3; T.shinB = -.3; T.torso = -.1;
        if (S) T.twist = 1.0;
        if (A) this.spin = ((a.t - d.startup) / d.active) * Math.PI * 2;
        this.goldTrail(a, A);   // [goldaxe]
        break;
      default:   // 강철 가면 도살자 전용 공격 자세 (btChop·btSpin·btLunge·btScissor·btHurl — boss_butcher.js)
        if (d.anim?.startsWith('bt')) butcherPose(this, T, a, d, ph);
        else if (d.anim?.startsWith('nc')) ncPose(this, T, a, d, ph);   // [ncfoes] 나이트클럽 여전사 채찍·폭탄·관객 던지기 자세
        else if (d.anim?.startsWith('qn')) queenPose(this, T, a, d, ph);   // [queen]
        else if (/^rp[bx]/.test(d.anim ?? '')) rpbossPose(this, T, a, d, ph);   // [rpboss]
    }
  }

  // ------------------------------------------------ 렌더링
  // 맞은 순간 떨림(타격감 새 방식): 그릴 때만 더하는 x 오프셋(m). 맞은 방향 축으로 빠르게 진동하며 남은 시간에 비례해 줄어듦
  hitShakeOffset() {
    if (!(this.hfT > 0) || !this.hfDur) return 0;
    return this.hfDir * this.hfAmp * (this.hfT / this.hfDur) * Math.cos(this.hfPh || 0);
  }
  rootMatrix(m) {
    mat4.identity(m);
    mat4.translate(m, this.x, this.y, this.z);
    if (this.heldU) mat4.rotateX(m, 0.55 * this.heldU);   // 번쩍 들린 몸: 하늘 본 배·얼굴이 카메라 쪽으로 살짝 보이게 기울임
    mat4.rotateY(m, -0.42 * this.facing * (1 - (this.heldU || 0)) + this.spin);   // 번쩍 들린 동안은 화면과 나란히 수평으로 (배가 하늘을 봄)
    mat4.scale(m, this.facing, 1, 1);
    if (this.hopLift || this.lean) { mat4.translate(m, 0, this.hopLift * this.scale, 0); mat4.rotateX(m, this.lean); }
    if (this.twist) mat4.rotateY(m, this.twist);
    if (this.flip) { const h = 0.9 * this.scale; mat4.translate(m, 0, h, 0); mat4.rotateZ(m, this.flip); mat4.translate(m, 0, -h, 0); }
    if (this.roll) { const h = 0.9 * this.scale; mat4.translate(m, 0, h, 0); mat4.rotateX(m, this.roll); mat4.translate(m, 0, -h, 0); }   // [acro] 옆 공중제비 (깊이 방향으로 돎)
    const ff = this.fall / (Math.PI / 2);
    if (this.model.crawl) {   // 네 발 몸: 앞뒤로 넘기면 엉덩이로 서 버리므로 몸 가운데 높이(c)를 축으로 옆으로 눕힘 (배·웅크린 팔다리가 카메라 쪽)
      const c = this.model.crawl.c, sd = this.model.crawl.side;
      mat4.translate(m, 0, (c + (sd - c) * ff - this.lowered) * this.scale, 0);
      mat4.rotateX(m, -this.fall);
      mat4.translate(m, 0, -c * this.scale, 0);
    } else {
      mat4.translate(m, 0, 0.22 * this.scale * ff - this.lowered * this.scale, 0);
      mat4.rotateZ(m, this.fall);
    }
    mat4.scale(m, this.scale, this.scale, this.scale);
    return m;
  }

  partMatrix(k, root, out, stance = 0, rig = this.model) {
    const p = this.parts[k], mp = rig.parts[k], piv = mp.pivot;
    if (mp.parent) this.partMatrix(mp.parent, root, out, stance, rig); else mat4.copy(out, root);
    if (stance && this.nyLean && !mp.parent && !k.startsWith('leg')) {
      const hip=rig.legLen;
      mat4.translate(out,0,hip,0);
      mat4.rotateZ(out,this.nyLean);
      mat4.translate(out,0,-hip,0);
    }
    mat4.translate(out, piv[0], piv[1], piv[2]);
    let rz = p.rz, rx = p.rx;
    if (stance) {
      const side = k.endsWith('F') ? 1 : -1;
      const spread=rig.pcGuard ?? .39;
      if (k.startsWith('leg')) {
        rz += (.42 - rz) * stance;
        rx += (-side * spread - rx) * stance;
      } else if (k.startsWith('shin')) {
        rz += (-.42 - rz) * stance;
        rx += (side * spread - rx) * stance;
      } else if (rig!==this.model && !rig.pcSculpt && k.startsWith('arm')) {
        rx += (-side*.31-rx)*stance;
        rz += (-.17-rz)*stance;
      } else if (rig!==this.model && !rig.pcSculpt && k.startsWith('hand')) {
        rz += (.40-rz)*stance;
      } else if (this.model.lowGuard && k.startsWith('arm')) {
        if (rig.pcSculpt && rig!==this.model) {
          rz += ((side>0?-.24:-.08)-rz)*stance;
          rx += (-side*.43-rx)*stance;
        } else rz -= (side > 0 ? .74 : .25) * stance;
      } else if (this.model.lowGuard && rig!==this.model && k.startsWith('hand')) {
        rz += ((side>0?1.18:1.23)-rz)*stance;
      } else if (k === 'head') {
        mat4.rotateY(out, .16 * stance);
        mat4.translate(out, .08 * stance, 0, 0);
      }
    }
    // Reverse the hip rotation order at the knee so the sole stays level.
    if (stance && k.startsWith('shin')) {
      mat4.rotateX(out, rx);
      mat4.rotateZ(out, rz);
    } else {
      mat4.rotateZ(out, rz);
      mat4.rotateX(out, rx);
    }
    if (k === 'head') { const hs = headScale(this) * (rig.pcHead ?? 1); if (hs !== 1) mat4.scale(out, hs, hs, hs); }   // [trophy2] 재미 설정 '소두 모드'
    return out;
  }

  // 부위별 핏자국 (0~1). 셰이더에 묻은 양 + 개체별 무늬 시드 전달
  addBlood(k, amt) {
    if (!this.parts[k]?.alive) k = 'torso';
    this.blood ??= {};
    const cap = this.team === 'enemy' && !this.dead ? BLOOD.enemyMax : 1;
    this.blood[k] = Math.max(this.blood[k] || 0, Math.min(cap, (this.blood[k] || 0) + amt));
  }
  splatFor(k) {
    const v = this.blood?.[k];
    if (!v || v < 0.01) return null;
    this.splatBuf ??= {};
    this.splatSeed ??= [Math.random() * 50, Math.random() * 50, Math.random() * 50];
    const b = this.splatBuf[k] ??= new Float32Array([0, ...this.splatSeed]);
    b[0] = this === this.game.player ? Math.min(v, k === 'head' ? BLOOD.heroHeadMax : BLOOD.heroShowMax) : v;   // 주인공은 실루엣이 남게 상한
    return b;
  }
  // 주인공·볼트는 서서히 원래 색으로, 살아 있는 적은 아주 천천히, 시체는 그대로
  updateBlood(dt) {
    if (!this.blood || this.dead) return;
    const rate = this.team === 'hero' ? BLOOD.heroFade : BLOOD.enemyFade;
    if (this === this.game.player && !this.bathed && Object.keys(this.parts).filter(k => this.parts[k].alive).every(k => (this.blood[k] || 0) >= 0.85)) { this.bathed = true; this.game.stat('bath'); }
    for (const k in this.blood) this.blood[k] = Math.max(0, this.blood[k] - rate * dt);
  }

  // 시체: 튀고 미끄러지기를 멈추면 서서히 가라앉는 색, 다시 맞거나 들리면 즉시 원래 색
  updateSettle(dt) {
    const still = this.dead && this.grounded && Math.abs(this.vx) < 0.05 && Math.abs(this.vz) < 0.05 && !this.flung && !this.grabbedBy && !this.remove;
    this.settleT = still ? (this.settleT || 0) + dt : 0;
  }

  tint() {
    if (this.invuln > 0 && this.team === 'hero' && this.game.herovis && !this.dead && this.flash <= 0) {   // [herovis] E. 맞은 뒤 무적: 몸은 그대로, 흰금빛 맥박
      const B = HERO_VIS.blink, w = .5 + .5 * Math.sin(this.game.time * B.hz * Math.PI * 2);
      this.hvTint ??= [...HERO_VIS.col, 0]; this.hvTint[3] = B.k[0] + (B.k[1] - B.k[0]) * w; return this.hvTint;
    }
    if (this.flash > 0) return this.game.stage?.nightclub ? NIGHTCLUB.clublight.actor.flash : FLASH;   // [ncread] 나이트클럽: 반만 하얗게 (자세가 보이게)
    if (this.charred) return CHAR;
    if (this.dead && this.settleT > 0) {
      const k = settleK(this.settleT);
      if (k > 0) { this.settleTint ??= [...SETTLE.rgb, 0]; this.settleTint[3] = k * SETTLE.amount; return this.settleTint; }
    }
    if (this.fuseT != null && !this.dead && fuseBlink(this.game.time, this.fuseT, this.fuseT0 || 1)) return FUSE;   // [bomberfuse] 불붙은 폭죽 꼬마: 주황 깜빡임 (끝에 갈수록 빨리)
    if (this.burnT > 0 && Math.floor(this.game.time * 12) % 2) return BURN;
    const a = this.attack;
    if (a && a.def.telegraph && this.attackPhase() === 'startup' && Math.floor(this.game.time * 14) % 2) return WARN;
    if (this.revving && Math.floor(this.game.time * 14) % 2) return WARN; // 폭주족 돌진 예고
    if (this.enraged > 0 && Math.floor(this.game.time * 8) % 2) return RAGE;   // [foes] 조련사 호루라기에 광분한 인간돼지: 붉게 깜빡
    return this.tintRage ?? null;   // 강철 가면 도살자 격노: 붉게 달아오름 (boss_butcher.js)
  }

  draw(r) {
    if (this.hidden) return;
    const pearl=r.cast && this.game.stage?.biome.nyc && this.modelKey==='bot_atk';
    const nyFighter=this.game.stage?.biome.nyc && this.model.nyDisplay;
    const rig=pearl ? pearlDisplay(r) : nyFighter ? nyFighter() : this.model;
    if (this.invuln > 0 && this.team === 'hero' && !this.game.herovis && Math.floor(this.game.time * 20) % 2) return;   // [herovis] 켜면 숨기지 않고 흰금빛 맥박 (tint)
    // 숄더 태클: 뒤로 늘어지는 잔상 — 주인공은 '골드러쉬'라 금빛, 뒤로 갈수록 반투명하게 사라짐 (수치 config.js GOLD_RUSH) / 다른 캐릭터는 예전 청백색
    if (this.attack?.def.anim === 'dashAtk' && this.attack.t < this.attack.def.startup + this.attack.def.active) {
      const x0 = this.x, gold = this === this.game.player, G = GOLD_RUSH;
      const n = gold ? G.ghosts : 3;
      for (let i = n; i >= 1; i--) {
        this.x = x0 - this.facing * (gold ? G.gap : 0.42) * i;
        const gm = this.rootMatrix(M);
        let tint = GHOST, alpha = 1;
        if (gold) { tint = GOLD_GHOST; GOLD_GHOST[3] = G.tint; alpha = Math.max(.05, G.alpha - (i - 1) * G.fade); }
        else GHOST[3] = 0.85 - i * 0.12;
        for (const k of PART_ORDER) if (this.parts[k].alive) { this.partMatrix(k, gm, PM, 0, rig); r.drawMesh(rig.parts[k].mesh, PM, tint, 0, alpha); }
      }
      this.x = x0;
    }
    // [acro] 채찍 여전사 체술 잔상: 지나온 자리(재주넘기 회전 포함)에 반투명한 몸 (nightclub_acro.js가 기록, 수치 NIGHTCLUB_FOES.whip.acro.ghost)
    if (this.trail?.length && this.ghostT > 0) {
      const s0 = [this.x, this.y, this.z, this.flip, this.roll, this.facing];
      this.trail.forEach((q, i) => {
        if (i === 0) return;   // 맨 앞은 지금 몸과 거의 겹침
        this.x = q.x; this.y = q.y; this.z = q.z; this.flip = q.flip; this.roll = q.roll; this.facing = q.facing;
        const gm = this.rootMatrix(M), alpha = Math.max(.05, (this.trailA ?? .5) - (i - 1) * (this.trailFade ?? .09));
        for (const k of PART_ORDER) if (this.parts[k].alive) { this.partMatrix(k, gm, PM, 0, rig); r.drawMesh(rig.parts[k].mesh, PM, this.trailTint ?? GHOST, 0, alpha); }
      });
      [this.x, this.y, this.z, this.flip, this.roll, this.facing] = s0;
    }
    const root = this.rootMatrix(M);
    this.nyLean=0;
    let stance = 0;
    // Show the torso in three-quarter view only while drawing an unarmed stance.
    const nyBot = pearl;
    if (r.cast && (this.model.pcSculpt || nyBot) && !this.weapon && !this.carry && !this.heldU && !this.mounted) {
      const guard = this.state === 'idle' || this.state === 'walk';
      const weight = guard ? 1 : this.state === 'attack' ? Math.max(0, 1 - this.st * 10) : 0;
      stance = this.state === 'walk' || this.acro ? 0 : weight;
      const drop=nyBot ? rig.legULen*(1-Math.cos(.42)*Math.cos(rig.pcGuard)) : this.model.pcDrop;
      mat4.translate(root, 0, -drop * this.scale * stance, 0);
      mat4.rotateY(root, (nyFighter && rig.lowGuard ? -.81 : -.61) * weight);
      if (this.game.stage?.biome.nyc && stance) {
        // Pivot the rib cage over the supporting foot, without moving hit boxes.
        const breath=Math.sin(this.game.time*3.6+this.x*.37);
        this.nyLean=stance*(this.model.lowGuard ? -.12+.018*breath : -.16+.026*breath);
      }
    }
    const tint = this.tint();
    if (this.mounted) {
      // 타고 있는 오토바이 (몸 아래)
      mat4.copy(WM, root);
      mat4.translate(WM, -0.05, 0, 0);
      r.drawMesh(getModel(r, 'moto').mesh, WM, tint);
    }
    if (this.shieldUp() && !this.model.ownShield) {   // [lizard] 방패를 손에 든 모델(비늘 방패 수호병)은 맨홀을 그리지 않음
      // 맨홀 방패: 몸 앞쪽에
      mat4.copy(WM, root);
      mat4.translate(WM, 0.55, 0.95, 0.32);   // 몸 앞에 똑바로 세우고 카메라 쪽 팔까지 가림 (두 팔은 원판 뒤) — 턱~무릎을 가리는 큰 원판
      mat4.rotateY(WM, -0.5);
      r.drawMesh(getModel(r, 'manhole').mesh, WM, this.guardBroken > 0 ? WARN : tint);
    }
    for (const k of PART_ORDER) {
      const mp = this.model.parts[k];
      if (!this.parts[k].alive) {
        // 몸에 남은 붉은 단면 (부모가 살아 있을 때만)
        if (!mp.parent || this.parts[mp.parent].alive) {
          this.partMatrix(k, root, PM);
          mp.stump.gore = true;   // [ps5vis-r]
          r.drawMesh(mp.stump, PM, tint, 0, 1, this.splatFor(mp.parent ?? 'torso'));
        }
        continue;
      }
      this.partMatrix(k, root, PM, stance, rig);
      if(nyFighter && k==='torso') mat4.scale(PM,1,1.055,1);
      if(nyFighter && k==='head') mat4.translate(PM,0,.038,0);
      r.drawMesh(rig.parts[k].mesh, PM, tint, 0, 1, this.splatFor(k));
      if (k === 'torso' && this.game?.stats?.fun?.has('bigChest') && (this === this.game.bot || this === this.game.bot2) && !this.scorpMate) drawChest(this, r, PM, tint);   // [trophy2] 재미 설정 '펄리수 대왕 가슴'
      if (k === 'handF' && this.weapon) {
        mat4.copy(WM, PM);
        mat4.translate(WM, 0, -this.model.handLen, 0);
        mat4.rotateZ(WM, this.grip);
        const fx = FLEX[this.weapon.type], m0 = r.mat;
        r.mat = m0 | (this.weapon.type === 'goldaxe' ? 3 : 2) | 16;   // [ps5vis-r] 무기: 맨 쇠 날 · 황금 대도끼는 황금도 반사 (그래픽 V2에서만, 나무 자루는 그대로)
        r.drawMesh(getModel(r, fx ? fx.handleModel : WEAPON_MODEL[this.weapon.type]).mesh, WM, tint);
        r.mat = m0;
      }
      if (k === 'handB' && this.weapon2) {   // [ncfoes] 왼손 채찍 손잡이
        mat4.copy(WM, PM); mat4.translate(WM, 0, -this.model.handLen, 0); mat4.rotateZ(WM, this.grip);
        r.drawMesh(getModel(r, FLEX[this.weapon2.type].handleModel).mesh, WM, tint);
      }
      if (k === 'handF' && HEAVY.has(this.carry?.kind)) {
        mat4.copy(WM, root);
        if (this.carry.kind === 'bt_corpse') { mat4.translate(WM, 1.05, this.model.height * .58, .1); mat4.rotateZ(WM, .35); }   // 도살자: 시체를 가슴 앞에 치켜듦 (머리 위는 화면 밖)
        else mat4.translate(WM, 0.05, this.model.height + 0.02, 0);
        r.drawMesh(getModel(r, this.carry.kind).mesh, WM, tint);
      } else if (k === 'handF' && this.carry) {
        const c = this.carry;
        mat4.copy(WM, PM);
        if (c.limb) {
          // 팔·다리·머리: 관절 쪽을 쥐고 무기처럼 뻗음
          if (!c.local) {
            const M0 = c.members[0].M, s = Math.hypot(M0[0], M0[1], M0[2]);
            const inv = mat4.invert(mat4.create(), M0);
            c.local = c.members.map(m => { const L = mat4.multiply(mat4.create(), inv, m.M); return mat4.multiply(L, mat4.scale(mat4.create(), s, s, s), L); });
          }
          mat4.translate(WM, 0, -this.model.handLen, 0);
          mat4.rotateZ(WM, this.grip);
          mat4.rotateZ(WM, c.limb === 'head' ? -Math.PI / 2 : Math.PI / 2);
          c.lastM = c.members.map((mem, i) => { const out = mat4.multiply(mat4.create(), WM, c.local[i]); r.drawMesh(mem.mesh, out, tint); return out; });
        } else {
          mat4.translate(WM, 0.05, -this.model.handLen - 0.1, 0);
          mat4.translate(WM, -c.c0[0], -c.c0[1], -c.c0[2]);
          for (const mem of c.members) {
            mat4.multiply(R2, WM, mem.M);
            r.drawMesh(mem.mesh, R2, tint);
          }
        }
      }
    }
    this.model.drawExtra?.(this, r, root, tint);   // [scorpanim] 모델 덧붙임 (전갈 로봇 꼬리 두 토막 — chars_robotpark.js)
  }

  shieldUp() { return this.blocks && this.parts.armB.alive && this.parts.handB.alive; }

  // 부위(와 그 아래 마디)를 떼어냄. h.mode: cut/knock/saw → 덩어리로 날아감, crush → 그 자리에서 박살
  severPart(k, dir, h = {}) {
    const p = this.parts[k];
    if (!p.alive) return;
    const g = this.game;
    const root = this.rootMatrix(M);
    const child = CHILD[k];
    const withChild = child && this.parts[child].alive;
    const members = [this.member(k, root, withChild ? 'cut' : 'cutTB')];
    if (withChild) members.push(this.member(child, root, 'cut'));
    this.partMatrix(k, root, PM);
    const jx = PM[12], jy = PM[13], jz = PM[14];
    p.alive = false; p.rz = 0; p.rx = 0;
    if (withChild) { const c = this.parts[child]; c.alive = false; c.rz = 0; c.rx = 0; }
    if (h.mode === 'blast') h = { ...h, mode: 'knock', fling: 3 }; // 샷건: 부위가 멀리 날아감
    if (h.mode === 'crush') {
      for (const m of members) g.debris.burst(m.voxels, m.M, { frac: .9, size: .1, impulse: [dir * 2, 1.5, 0], spread: 2.8 });
      g.bleed(jx, jy, jz, dir, 45);
    } else {
      const fl = h.fling ?? 1;
      const v = gibVelocity(k, dir, this.vx);
      v[0] *= fl; v[1] *= 0.6 + 0.4 * fl;
      if (k === 'head' && g.stats?.fun?.has('headRocket')) { v[0] *= FUN.headRocket.side; v[1] *= FUN.headRocket.up; }   // [trophy2] 재미 설정 '머리 로켓'
      g.gibs.spawnGroup(members, v, k);
      g.bleed(jx, jy, jz, dir, h.mode === 'saw' ? 40 : 26);
    }
    g.gibs.spurt(this, k, h.mode === 'saw' ? 0.9 : 0.5);
    if ((k === 'armF' || k === 'handF') && this.weapon) g.dropWeapon(this);
    if ((k === 'armF' || k === 'handF') && this.carry && this.team === 'enemy') g.dropCarry(this);   // 적이 들고 있던 머리통도 떨어뜨림
    if ((k === 'armB' || k === 'handB') && this.blocks) g.dropShield(this);
  }

  // 부위 k의 현재 월드 행렬 + 표시할 메시 변형
  member(k, root, variant) {
    const mp = this.model.parts[k];
    const v = mp[variant] ?? mp.cut;
    v.mesh.gore = true;   // [ps5vis-r] 잘린 단면이 있는 메시 (그래픽 V2: 붉은 살 칸을 피처럼 선명하게 — 그림만)
    const Mk = this.partMatrix(k, root, mat4.create());
    return { mesh: v.mesh, voxels: v.voxels, M: Mk };
  }

  // 남아 있는 부위를 마디째로 묶어 그룹 목록을 만듦
  groups(root, keys, torsoVariant = 'cut') {
    const out = [];
    for (const k of keys) {
      if (!this.parts[k].alive) continue;
      const child = CHILD[k];
      const withChild = child && this.parts[child].alive;
      const list = [this.member(k, root, k === 'torso' ? torsoVariant : withChild ? 'cut' : 'cutTB')];
      if (withChild) list.push(this.member(child, root, 'cut'));
      out.push({ k, list });
    }
    return out;
  }

  // 죽을 때: 남은 부위가 각각 떨어져 나감
  shatter() {
    if (this.remove) return;
    this.remove = true;
    const root = this.rootMatrix(M);
    const g = this.game;
    const dir = this.vx >= 0 ? 1 : -1;
    for (const { k, list } of this.groups(root, TOP)) {
      g.gibs.spawnGroup(list, gibVelocity(k, dir * 0.6, this.vx * 0.3, true), k);
      if (k !== 'torso') g.bleed(list[0].M[12], list[0].M[13], list[0].M[14], dir, 12);
    }
    g.onShatter(this);
  }

  // 샷건 처치: 모든 부위가 사방으로 날아가고 몸통 일부는 터져 흩어짐
  blastApart(dir) {
    if (this.remove) return;
    this.remove = true;
    const root = this.rootMatrix(M);
    const g = this.game;
    const parts = ['head', 'armF', 'handF', 'armB', 'handB', 'legF', 'shinF', 'legB', 'shinB', 'torso'];
    for (const k of parts) {
      if (!this.parts[k].alive) continue;
      const m = this.member(k, root, k === 'torso' ? 'cutTB' : (this.model.parts[k].cutTB ? 'cutTB' : 'cut'));
      if (k === 'torso') g.debris.burst(m.voxels, m.M, { frac: .55, size: .12, impulse: [dir * 5, 3, 0], spread: 3.5, bloodFrac: KILL_BREAK.bloodFrac });   // 가루의 2/3는 피색
      const sp = 6 + Math.random() * 6;
      g.gibs.spawnGroup([m], [dir * sp + (Math.random() - .5) * 3, 3 + Math.random() * 5, (Math.random() - .5) * 4], k, 1.6);
    }
    const c = this.partMatrix('torso', root, PM);
    for (let i = 0; i < 3; i++) g.bleed(c[12], c[13] + .5, c[14], dir, 60);
    g.onShatter(this);
  }

  // 가시 함정: full = 시체가 통째로 붉은 가루가 되어 사라짐 / 아니면 몸통은 터지고 팔다리·머리는 위로 튀어 흩어짐
  spikeShred(full) {
    if (this.remove) return;
    this.remove = true;
    const root = this.rootMatrix(M), g = this.game, S = TRAPS.spike.shred;
    for (const { k, list } of this.groups(root, TOP, 'cutTB')) {
      if (full || k === 'torso') {
        for (const m of list) g.debris.burst(m.voxels, m.M, { frac: full ? S.frac : S.frac * .8, size: S.size, impulse: [0, S.up * (full ? .7 : 1), 0], spread: 2.6, bloodFrac: S.blood });
      } else {
        const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 3;
        g.gibs.spawnGroup(list, [Math.cos(a) * sp, 6 + Math.random() * 4, Math.sin(a) * sp * .5], k, 1.5);
      }
      const m = list[0].M;
      g.bleed(m[12], m[13], m[14], Math.random() < .5 ? 1 : -1, k === 'torso' ? 50 : 15);
    }
    g.onShatter(this);
  }

  // 강한 일격 처치: 맞은 순간·맞은 방향으로 부서짐 (넘어진 뒤 바닥에서 토막 나지 않음)
  // 베기 = 맞은 높이의 부위가 가장 빠르게 잘려 날아가고 나머지도 흩어짐 / 둔기 = 부위들이 맞은 방향으로 튕겨 날아감 / 분쇄 = 그 자리에서 짓이겨지며 낮게 터짐
  impactBreak(h) {
    if (this.remove) return;
    this.remove = true;
    const root = this.rootMatrix(M), g = this.game, K = KILL_BREAK, dir = h.dir || (this.vx >= 0 ? 1 : -1);
    const R = (a) => a[0] + Math.random() * (a[1] - a[0]), mode = h.mode === 'saw' ? 'cut' : (h.mode || 'knock');
    const crush = mode === 'crush';
    // 맞은 높이의 부위 (그 부위가 가장 세게 날아감)
    const hitKeys = h.zone === 'head' || h.zone === 'high' ? ['head', 'armF', 'armB'] : h.zone === 'low' ? ['legF', 'legB'] : ['torso', 'armF', 'armB'];
    for (const { k, list } of this.groups(root, TOP, 'cutTB')) {
      const near = hitKeys.includes(k);
      let v;
      if (crush) v = [dir * R([.4, 2]) + (Math.random() - .5) * 3.5, R([.8, 2.4]), (Math.random() - .5) * 3];
      else {
        const sp = R(K.speed) * (near ? 1.3 : .7) * (mode === 'cut' && near ? 1.15 : 1);
        v = [dir * sp + (Math.random() - .5) * 1.6, R(K.up) * (near ? 1.1 : .75), (Math.random() - .5) * 2.4];
      }
      if (k === 'torso') {
        g.debris.burst(list[0].voxels, list[0].M, { frac: K.dust * (crush ? 2 : 1), size: .11, impulse: [dir * (crush ? 1.5 : 4), crush ? .5 : 2, 0], spread: crush ? 3.8 : 3, bloodFrac: K.bloodFrac });
        v[0] *= .6; v[1] *= crush ? .5 : .75;
      }
      g.gibs.spawnGroup(list, v, k, crush ? .7 : 1.4);
      if (K.hurtOthers && !crush && k !== 'torso' && h.attacker) g.gibs.list[g.gibs.list.length - 1].thrown = { owner: h.attacker, team: h.attacker.team };   // 날아간 부위가 다른 적을 맞힘
      const m = list[0].M;
      g.bleed(m[12], m[13], m[14], dir, k === 'torso' ? 45 : near ? 26 : 12);
    }
    this.partMatrix('torso', root, PM);
    g.debris.sparks(PM[12] - dir * .2, PM[13] + .3, PM[14] + .2, 0xffffff, 10, 5);   // 맞은 자리의 하얀 섬광
    g.onShatter(this);
  }

  // 허리 절단: 상반신(몸통+머리+팔)과 하반신(다리)이 분리돼 날아감
  bisect(dir) {
    if (this.remove) return;
    this.remove = true;
    const root = this.rootMatrix(M);
    const g = this.game;
    const upper = this.groups(root, ['torso', 'head', 'armF', 'armB'], this.parts.head.alive ? 'cutB' : 'cutTB').flatMap(x => x.list);
    const lower = this.groups(root, ['legF', 'legB']).flatMap(x => x.list);
    this.partMatrix('torso', root, PM);
    const wx = PM[12], wy = PM[13], wz = PM[14];
    if (upper.length) g.gibs.spawnGroup(upper, [dir * 2.6 + this.vx * .2, 6.5, (Math.random() - .5)], 'upper', 0.45);
    if (lower.length) g.gibs.spawnGroup(lower, [dir * 0.5, 1.6, 0], 'lower', 0.25);
    g.bleed(wx, wy, wz, dir, 70);
    g.bleed(wx, wy + .2, wz, -dir, 30);
    g.onShatter(this);
  }
}

const R2 = mat4.create();

function gibVelocity(k, dir, base = 0, burst = false) {
  const up = burst ? 1.2 : 1;
  const side = k.endsWith('F') ? 1 : k.endsWith('B') ? -1 : 0;
  const r = Math.random;
  if (k === 'head') return [base + dir * (1.5 + r() * 1.5), (5 + r() * 2) * up, (r() - .5)];
  if (k.startsWith('arm') || k.startsWith('hand')) return [base + dir * (2 + r() * 2), (3 + r() * 2) * up, side * (0.6 + r())];
  if (k.startsWith('leg') || k.startsWith('shin')) return [base + dir * (1 + r() * 1.5), (2 + r() * 1.5) * up, side * (0.4 + r() * 0.6)];
  return [base + dir * 0.8, 2.2 * up, 0];
}
