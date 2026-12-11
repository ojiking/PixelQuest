import { Actor } from './actor.js';
import { heroModelKey } from './models.js';
import { PLAYER, WEAPONS, LIMB_WEAPONS, BERSERK, FOOTPRINT, LIFT, KIAI, HERO_VIS } from './config.js';   // [herovis] 광폭 연기 흰금
import { heroLatch } from './factory_foes.js';   // [foes]

const FIST_COMBO = ['jab', 'cross', 'kick'];
const FIST_COMBO4 = ['jab', 'cross', 'elbow', 'kick'];

export class Player extends Actor {
  constructor(game, stats) {
    super(game, heroModelKey(), { hp: stats.maxHp, team: 'hero', x: 3, z: 0 });
    this.power = stats.power;
    this.st8 = stats;                        // 정비소 업그레이드
    this.spd = PLAYER.speed * stats.speedMul;
    this.zspd = PLAYER.zSpeed * stats.speedMul;
    this.baseSpd = this.spd; this.baseZspd = this.zspd;
    this.rage = 0; this.berserk = false; this.rageCd = 0;   // 광폭 게이지·광폭 상태·재충전 대기
    this.wpow = stats.wpow; this.wspd = stats.wspd; this.backMul = stats.backMul;
    this.otgAll = stats.otg; this.dashLv = stats.dashLv;
    this.comboIdx = 0;
    this.comboWindow = 0;
    this.buffer = 0;
    this.lastTarget = null;
    this.lastTargetT = 0;
    this.airAttacked = false;
    this.airDashed = false;
    this.dashCd = 0; this.dashDir = 1; this.dashAtkWindow = 0;
    this.lastTap = { code: null, t: 0 };
    this.getupInvuln = PLAYER.invulnAfterGetup;
  }

  // 좌우 키 두 번 연속 = 대쉬
  doubleTap(inp) {
    for (const [code, dir] of [['KeyD', 1], ['ArrowRight', 1], ['KeyA', -1], ['ArrowLeft', -1]]) {
      if (!inp.pressed(code)) continue;
      const now = this.game.time;
      const hit = this.lastTap.dir === dir && now - this.lastTap.t < 0.26;
      this.lastTap = { dir, t: now };
      if (hit) return dir;
    }
    return 0;
  }

  startDash(dir) {
    this.dashDir = dir || this.facing;
    this.facing = this.dashDir;
    this.setState('dash');
    this.dashCd = PLAYER.dashCooldown * (1 - 0.2 * this.dashLv);
    this.invuln = Math.max(this.invuln, 0.14 + 0.05 * this.dashLv);
    if (!this.grounded) { this.airDashed = true; this.vy = Math.max(this.vy, 1.8); }
    this.game.debris.puff(this.x - this.dashDir * .3, this.y + .15, this.z, [0xd8d0c0, 0xb8b0a0], 6, 1.2, .12, .3, -0.3);
    this.game.sfx?.('dash');
  }

  dashAttack() {
    const air = !this.grounded;
    this.startAttack('dashAtk');
    this.attack.air = air;
    this.vx = this.dashDir * 11.5;
    this.game.dashBurst(this);
  }

  perk(id) { return this.game.run.perks.has(id); }
  get combo() { return this.heldDef()?.combo ?? (this.st8.combo4 ? FIST_COMBO4 : FIST_COMBO); }

  // 피칠갑 광폭화: 몸에 피가 묻을 때마다 게이지(rage 0~1)가 오르고, 다 차면 광폭. 무기방에서도 똑같이 동작
  addBlood(k, amt) {
    super.addBlood(k, amt);
    if (this.berserk || this.rageCd > 0 || this.dead) return;
    // 한꺼번에 피를 뒤집어써도(무기로 적이 터질 때 수백 방울) 게이지는 일정 속도 이상 오르지 않게: 초당 상한만큼 쌓이는 예산에서 씀
    const add = Math.min(amt * BERSERK.gain, this.rageBudget ?? BERSERK.maxRate);
    this.rageBudget = (this.rageBudget ?? BERSERK.maxRate) - add;
    this.rage = Math.min(1, this.rage + add);
  }
  enterBerserk() {
    const g = this.game;
    this.berserk = true; this.berserkT = BERSERK.duration; this.berserkMax = BERSERK.maxTime; this.steamT = 0; this.rage = 1;
    for (const k in this.parts) if (this.parts[k].alive) super.addBlood(k, 1);   // 진입 순간 온몸이 피로 물듦
    g.sfx?.('rage'); g.kiai?.('rage'); g.shake(.35);   // 광폭화: 합성 굉음 + 포효 (Barrett)
    g.texts.add(this.x, this.y + 2.5, this.z, '광폭화', 'rage');
    g.debris.puff(this.x, this.y + 1.2, this.z, (g.herovis ? HERO_VIS.puff.rage : [0xffffff, 0xd8d8d8, 0xbfbfbf]), 26, 2.4, .14, .8, -0.7);
    g.stat?.('berserk');
  }
  updateBerserk(dt) {
    const g = this.game;
    if (this.berserk) {
      this.berserkT -= dt; this.berserkMax -= dt;
      if (this.berserkT <= 0 || this.berserkMax <= 0 || this.dead) {
        this.berserk = false; this.rage = 0; this.rageCd = BERSERK.cooldown;
        g.debris.puff(this.x, this.y + 1.2, this.z, (g.herovis ? HERO_VIS.puff.rageEnd : [0xbfbfbf, 0x8f8f8f]), 10, 1.2, .12, .6, -0.5);
      }
    } else {
      this.rageCd = Math.max(0, (this.rageCd || 0) - dt);
      this.rageBudget = Math.min(BERSERK.maxRate * BERSERK.burst, (this.rageBudget ?? BERSERK.maxRate) + BERSERK.maxRate * dt);   // 초당 상한 예산 (조금은 모아 둘 수 있음)
      if (this.rage >= 1 && !this.dead) this.enterBerserk();
      else this.rage = Math.max(0, this.rage - BERSERK.decay * dt);
    }
    const m = this.berserk ? BERSERK.moveSpeed : 1;
    this.spd = this.baseSpd * m; this.zspd = this.baseZspd * m;
    if (this.berserk) {
      this.steamT -= dt;
      if (this.steamT <= 0 && !this.hidden) {           // 몸에서 하얀 김이 피어오름
        this.steamT = 0.07;
        g.debris.puff(this.x + (Math.random() - .5) * .5, this.y + 0.9 + Math.random() * 0.9, this.z, (g.herovis ? HERO_VIS.puff.steam : [0xffffff, 0xe6e6e6, 0xcfcfcf]), 2, .5, .1, .7, -1.2);
      }
    }
  }
  // 광폭 중 적을 죽이면 시간이 조금 늘어남 (한 번의 광폭은 최대 maxTime초)
  feedRage() {
    if (!this.berserk) return;
    this.berserkT = Math.min(this.berserkT + BERSERK.feedTime, this.berserkMax);
    for (const k in this.parts) if (this.parts[k].alive) super.addBlood(k, .1);
  }

  // 피 발자국: 걸은 거리마다 왼발·오른발을 번갈아 찍음. 진한 핏자국을 밟으면 발에 피가 다시 묻음
  updateFootprints(dt) {
    const g = this.game, st = g.stains;
    if (!st?.data || !this.grounded || this.hidden || this.dead) return;
    const v = Math.hypot(this.vx, this.vz);
    if (v < 0.3) return;
    this.stepDist = (this.stepDist || 0) + v * dt;
    if (this.stepDist < FOOTPRINT.step) return;
    this.stepDist = 0;
    this.footSide = -(this.footSide || 1);
    const dir = Math.abs(this.vx) > 0.2 ? Math.sign(this.vx) : this.facing;
    const fx = this.x, fz = this.z + this.footSide * FOOTPRINT.gap, fy = this.floor ?? g.floorAt(fx, fz);
    if (st.sample(fx, fy, fz) >= FOOTPRINT.pickup) this.bloodySteps = FOOTPRINT.steps;   // 웅덩이를 밟음
    else if (this.bloodySteps > 0) {
      const k = this.bloodySteps / FOOTPRINT.steps;
      st.footprint(fx, fy, fz, dir, FOOTPRINT.minAmt + (FOOTPRINT.amt - FOOTPRINT.minAmt) * k, 0.3 + 0.7 * k);
      this.bloodySteps--;
    }
  }

  update(dt) {
    const g = this.game, inp = g.input;
    if (inp.pressed('KeyJ')) this.buffer = 0.3;
    else this.buffer = Math.max(0, this.buffer - dt);
    if (inp.pressed('KeyK')) this.jumpBuf = 0.2;
    else this.jumpBuf = Math.max(0, (this.jumpBuf || 0) - dt);
    this.comboWindow = Math.max(0, this.comboWindow - dt);
    this.lastTargetT -= dt;
    this.dashCd -= dt; this.dashAtkWindow -= dt;
    const tap = this.doubleTap(inp);
    const wantDash = inp.pressed('KeyI') || tap !== 0;

    this.updateBerserk(dt);
    this.physics(dt);
    this.updateFootprints(dt);
    if (this.state === 'ko') { this.pose(dt); return; }
    if ((this.latchers?.length || this.state === 'latched') && heroLatch(this, dt, inp)) { this.pose(dt); return; }   // [foes] 인간돼지가 매달림: 느리게 걷기만, J 연타 = 털어내기, L = 뜯어내 번쩍 들기
    if (this.updateCommon(dt)) { this.pose(dt); return; }

    const mx = inp.axisX(), mz = inp.axisZ();
    if (this.grabbing && this.state === 'idle') this.state = 'grab'; // 무릎 차기 후 다시 잡은 자세로
    switch (this.state) {
      case 'grab': {
        const e = this.grabbing;
        if (!e || e.dead || e.grabbedBy !== this) { g.releaseGrab(this); break; }
        // 머리 위로 든 채 천천히 걸을 수 있음 (방향을 바꾸면 그쪽으로 던짐)
        this.grabT += dt;
        const lifted = this.grabT >= LIFT.lift;
        this.vx = lifted ? mx * this.spd * LIFT.speed : 0; this.vz = lifted ? mz * this.zspd * LIFT.speed : 0;
        if (lifted && mx) this.facing = mx > 0 ? 1 : -1;
        if (this.vx || this.vz) this.walkPhase += dt * 9;
        if (this.grabT > e.grabEscape) { g.releaseGrab(this, true); break; }
        if (!lifted) break;
        if (inp.pressed('KeyK') && this.grounded) { this.vy = PLAYER.jump * LIFT.jump; this.grounded = false; g.sfx?.('jump'); }   // 든 채로 점프 → 공중에서 J = 점프 내동댕이
        if (inp.pressed('KeyL')) this.startAttack('grabThrow');                                  // L: 앞으로 던지기
        else if (this.buffer > 0) { this.buffer = 0; this.startAttack('grabSlam'); }           // J: 바닥에 내동댕이
        break;
      }
      case 'idle':
      case 'walk': {
        let slow = this.carry?.kind === 'barrel' ? 0.78 : this.carry?.kind === 'moto' ? 0.68 : 1;
        if (this.st8.fx?.has('bloodrush') && this.blood) { const v = Object.values(this.blood); slow *= 1 + 0.15 * v.reduce((a, b) => a + b, 0) / 10; }   // 전리품: 피범벅
        this.vx = mx * this.spd * slow;
        this.vz = mz * this.zspd * slow;
        if (mx) this.facing = mx > 0 ? 1 : -1;
        if (mx || mz) { this.state = 'walk'; this.walkPhase += dt * 11; } else this.state = 'idle';
        if (wantDash && this.dashCd <= 0) {
          this.startDash(tap || (mx ? Math.sign(mx) : this.facing));
        } else if (this.jumpBuf > 0) {
          this.jumpBuf = 0;
          this.setState('jump'); this.vy = PLAYER.jump; this.grounded = false; this.airAttacked = false; this.airDashed = false; this.doubleJumped = false;
          this.game.sfx?.('jump'); if (Math.random() < KIAI.hupChance) this.game.kiai?.('hup');
        } else if (inp.pressed('KeyL')) {
          g.interact(this);
        } else if (this.buffer > 0) {
          this.buffer = 0;
          if (this.dashAtkWindow > 0) { this.dashAttack(); break; }
          if (this.carry?.kind === 'barrel' || this.carry?.kind === 'moto') { this.startAttack('pThrowBarrel'); break; }
          if (this.carry && !this.carry.limb) { this.startAttack('pThrowGib'); break; }
          const idx = this.comboWindow > 0 ? (this.comboIdx + 1) % this.combo.length : 0;
          this.doCombo(idx);
        }
        break;
      }
      case 'jump': {
        // 대쉬 점프 관성은 유지, 그 외엔 공중 조작
        if (Math.abs(this.vx) <= this.spd + 0.1 || (mx && Math.sign(mx) !== Math.sign(this.vx))) this.vx = mx * this.spd;
        this.vz = mz * this.zspd * 0.6;
        if (mx) this.facing = mx > 0 ? 1 : -1;
        if (wantDash && !this.airDashed) { this.startDash(tap || (mx ? Math.sign(mx) : this.facing)); break; }
        if (this.jumpBuf > 0 && this.st8.djump && !this.doubleJumped && this.st > 0.08) {
          this.jumpBuf = 0; this.doubleJumped = true; this.vy = PLAYER.jump * 0.9;
          this.game.debris.puff(this.x, this.y, this.z, [0xffffff, 0xd8e8ff], 8, 1.5, .12, .3, -0.2);
          this.game.sfx?.('jump'); if (Math.random() < KIAI.hupChance) this.game.kiai?.('hup');
        }
        // [airthrow] 점프 중엔 공격(J)·잡기(L) 둘 다 들고 있는 걸 던짐 (2026-12-06 사용자: "잡기 버튼과 공격 버튼 둘다 던지기로")
        const lToss = !this.airAttacked && this.carry && !this.carry.limb && inp.pressed('KeyL');
        if ((this.buffer > 0 || lToss) && !this.airAttacked) {
          this.buffer = 0; this.airAttacked = true;
          const vx = this.vx, vz = this.vz;
          if (this.carry?.kind === 'barrel' || this.carry?.kind === 'moto') {
            // [airthrow] 점프 중 던지기: 드럼통·오토바이를 위로 높이·멀리 (하늘의 용은 이걸로 맞힘 — boss_dragon.js aimBarrel)
            this.startAttack('pThrowBarrel');
            this.attack.air = true; this.attack.toss = true; this.vx = vx; this.vz = vz;
          } else if (this.carry && !this.carry.limb) {
            this.startAttack('pThrowGib');   // [airthrow] 들고 있던 조각도 공중에서 던짐
            this.attack.air = true; this.vx = vx; this.vz = vz;
          } else if (mz > 0.5 && this.st8.stomp) {
            // 아래 + 공격: 내려찍기
            this.startAttack('stomp');
            this.attack.air = true; this.vx = vx * 0.3; this.vz = 0; this.vy = -15;
          } else if (this.heldDef() && !this.heldDef().combo.includes('saw')) {
            this.startAttack('airSlash');
            this.attack.air = true; this.vx = vx; this.vz = vz;
          } else if (this.st8.flykick) {
            // 날아차기: 앞으로 쭉 뻗어나감
            this.startAttack('flykick');
            this.attack.air = true; this.vx = this.facing * Math.max(Math.abs(vx), 6.5); this.vz = vz;
          } else {
            this.startAttack('airPunch'); // 해금 전: 약한 공중 펀치
            this.attack.air = true; this.vx = vx; this.vz = vz;
          }
        }
        break;
      }
      case 'dash': {
        this.vx = this.dashDir * (PLAYER.dashSpeed * this.st8.speedMul) * (1 - this.st / PLAYER.dashTime * 0.35);
        this.vz = mz * 2.5;
        if (this.buffer > 0) { this.buffer = 0; this.dashAttack(); break; }
        if (inp.pressed('KeyK') && this.grounded) {
          // 대쉬 점프: 멀리 뛰기
          this.setState('jump'); this.vy = PLAYER.jump; this.grounded = false; this.airAttacked = false;
          this.vx = this.dashDir * (PLAYER.dashSpeed * this.st8.speedMul) * 0.75;
          this.game.sfx?.('jump'); if (Math.random() < KIAI.hupChance) this.game.kiai?.('hup');
          break;
        }
        if (this.st > PLAYER.dashTime) { this.setState(this.grounded ? 'idle' : 'jump'); this.dashAtkWindow = 0.15; }
        break;
      }
      case 'attack': {
        const a = this.attack;
        if (a.def.hold) {
          // 전기톱: J를 누르는 동안 계속, 천천히 이동 가능
          const endT = a.def.startup + a.def.active;
          if ((!inp.held('KeyJ') || !this.weapon) && a.t < endT) a.t = Math.max(a.t, endT);
          this.vx = mx * this.spd * 0.35; this.vz = mz * this.zspd * 0.35;
          this.updateAttack(dt);
          break;
        }
        // 후딜레이(판정이 끝난 뒤)는 대쉬/점프로 취소 가능, 살짝 움직일 수 있음
        const recovering = a.activated && a.t >= a.def.startup + a.def.active;
        if (recovering && !a.air && this.grounded) {
          if (wantDash && this.dashCd <= 0) { this.interrupt(); this.startDash(tap || (mx ? Math.sign(mx) : this.facing)); break; }
          if (this.jumpBuf > 0) {
            this.interrupt(); this.jumpBuf = 0;
            this.setState('jump'); this.vy = PLAYER.jump; this.grounded = false; this.airAttacked = false; this.airDashed = false; this.doubleJumped = false;
            this.vx = mx * this.spd; this.game.sfx?.('jump');
            break;
          }
        }
        if (a.def.shot) {
          this.vx *= Math.pow(0.02, dt); this.vz = 0;     // 샷건 반동: 1m 정도 뒤로 미끄러짐
        } else if (a.def.momentum) {
          this.vx *= Math.pow(0.12, dt);
          this.vz = 0;
        } else if (recovering && !a.air) {
          this.vx = mx * this.spd * 0.4; this.vz = mz * this.zspd * 0.4;
          if (mx && this.buffer > 0) this.facing = mx > 0 ? 1 : -1; // 다음 타 방향 전환
        } else if (!a.air) {
          this.vx *= Math.pow(0.001, dt);
          this.vz = 0;
          // 첫 프레임 방향 전환 허용 (선딜 동안)
          if (a.t < a.def.startup && mx) this.facing = mx > 0 ? 1 : -1;
        }
        this.updateAttack(dt);
        if (this.attack === a && !a.air && this.buffer > 0 && a.activated && a.t >= a.def.startup + a.def.active) {
          const next = this.comboIdx + 1;
          if (next < this.combo.length) { this.buffer = 0; this.doCombo(next); }
        }
        break;
      }
    }
    this.pose(dt);
  }

  doCombo(idx) {
    this.comboIdx = idx;
    this.startAttack(this.combo[idx]);
  }

  onAttackEnd(interrupted) {
    if (this.weapon?.empty) this.game.discardWeapon(this);
    this.comboWindow = interrupted ? 0 : 0.35;
  }

  onHitLanded(v, d) {
    if (d.anim === 'dashAtk' && this.attack && this.attack.hit.size === 1) this.game.dashImpact(this, v);
    this.lastTarget = v;
    this.lastTargetT = 3;
    this.game.addCombo();
    if (d.weapon && this.weapon && !d.shot && !d.flame) {
      if (!WEAPONS[this.weapon.type]?.noWear) this.weapon.dur -= 1;   // [goldtrophy] 황금 대도끼는 닳지 않음
      if (this.weapon.dur <= 0) this.game.breakWeapon(this);
    } else if (d.weapon && this.carry?.limb) {
      this.carry.dur -= 1;
      if (this.carry.dur <= 0) this.game.breakCarry(this);
    }
  }
}
