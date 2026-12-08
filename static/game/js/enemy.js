// 적 — 외형(타입)마다 고유 AI. 부위가 파괴되면 행동이 바뀜 (팔 없음 → 발차기, 다리 없음 → 돌진 불가)
import { Actor } from './actor.js';
import { ENEMIES, ATTACKS, LANE, WEAPONS, LIMB_WEAPONS, HEAD_PICKUP, LIFT, ONSCREEN, DASH_HIT } from './config.js';
import { clamp, rand } from './math.js';
import { lightFuse } from './bomber.js';   // [bomberfuse] 폭죽 꼬마 불붙이기가 끝나면 불붙음
import { weaponOk } from './game.js';
import { butcherAI, butcherAttackTick, butcherAttackEnd, butcherSnip, butcherActive, butcherGuard } from './boss_butcher.js';   // 강철 가면 도살자 전용 AI
import { FOE_AI, foeTick, foeOnHit } from './factory_foes.js';   // [foes] 육포 공장 적 개성 공격 (인간돼지·도살꾼·해체꾼·조련사)
import { NC_AI } from './nightclub_foes.js';   // [ncfoes] 지옥 나이트클럽 적 AI (채찍 여전사·전류 폭탄수·애완돼지·층 주인)
import { queenAI, queenAttackTick, queenAttackEnd, queenActive, queenGuard } from './boss_queen.js';   // [queen] 지옥 나이트클럽 여왕 전용 AI
import { rpbossInit, rpbossTick, rpbossAI, rpbossAttackTick, rpbossAttackEnd, rpbossActive, rpbossGuard, rpHeldTick } from './boss_mutant.js';   // [rpboss] 챕터 5 뮤턴트 두목 전용 AI

export class Enemy extends Actor {
  constructor(game, type, x, z, hpMul = 1) {
    const def = ENEMIES[type];
    super(game, def.model, { hp: Math.round(def.hp * hpMul), scale: def.scale, team: 'enemy', x, z, destructible: true, poise: def.poise });
    this.def = def;
    this.type = type;
    this.isBoss = !!def.boss;
    const P = game.aggroP?.() ?? { first: [.6, 1.4], wait: [2.3, 3.4] };   // 적 공격성 (config.js AGGRO)
    this.cool = rand(...P.first);
    this.think = 0;
    this.target = null;
    this.slot = rand(-1, 1);
    this.wait = rand(...P.wait);
    this.getupInvuln = 0.3;
    this.phase2 = false;
    this.facing = x > game.player.x ? -1 : 1;
    this.goItem = null;
    this.blocks = !!def.shield;      // 맨홀 방패로 정면을 막음
    this.guardBroken = 0; this.turnT = 0; this.dodgeCd = 1; this.flip = 0; this.flipping = false;
    this.mounted = !!def.bike;       // 폭주족: 오토바이에 탄 채 등장
    if (def.katana) this.weapon = { type: 'katana', dur: 999 };
    if (def.cleaver) this.weapon = { type: 'cleaver', dur: 999 };   // [foes] 해체꾼: 늘 식칼을 듦
    if (def.ncWhip) this.weapon = { type: def.ncWhip, dur: 999 };     // [ncfoes] 채찍 여전사: 늘 채찍을 듦
    if (def.ncWhip2) this.weapon2 = { type: def.ncWhip2, dur: 999 };  // [ncfoes] 쌍채찍: 왼손에도
    if (def.saw) this.weapon = { type: 'chainsaw', dur: 9999 }; // 팔에 달린 전기톱 (팔을 자르면 떨어짐)
    // 처음부터 무기를 들고 나오는 적
    const armedTypes = def.armed?.types.filter(weaponOk) ?? [];   // 아직 해금 안 된 무기는 들고 나오지 않음
    if (armedTypes.length && Math.random() < def.armed.chance) {
      const t = armedTypes[Math.floor(Math.random() * armedTypes.length)];
      this.weapon = { type: t, dur: Math.ceil(WEAPONS[t].dur * 0.6) };
    }
    if (def.ai === 'rpboss') rpbossInit(this);   // [rpboss] 단계별 체력(1차전 → 외골격 → 조종석) · 빈 로봇
  }

  // 근처에 떨어진 무기를 찾아 주우러 감 (전기톱 제외)
  // 기본 졸개(pickHead)는 잘린 머리통을 먼저 노림 → 유저가 '시체 조각도 주워 쓸 수 있다'는 걸 적을 보고 배움 (무기방에서도 동작)
  seekWeapon() {
    if (!this.def.pickup || this.mounted || this.weapon || this.carry || !this.hasArms() || this.goItem) return;
    const g = this.game;
    if (this.def.pickHead) {
      let head = null, hd = HEAD_PICKUP.range;
      for (const gb of g.gibs.list) {
        if (!gb.rest || gb.part !== 'head' || gb.claimed) continue;
        const fl = g.floorAt(gb.pos[0], gb.pos[2]);
        if (fl < -90 || fl > this.y + 0.4) continue;
        const d = Math.hypot(gb.pos[0] - this.x, (gb.pos[2] - this.z) * 1.3);
        if (d < hd) { head = gb; hd = d; }
      }
      if (head) { head.claimed = this; this.goItem = { gib: head }; this.goItemT = 0; return; }
    }
    if (g.run.lab) return;                                       // 무기방: 진열 무기는 줍지 않음
    let best = null, bd = 4.5;
    for (const it of g.items) {
      if (it.kind !== 'weapon' || it.type === 'chainsaw' || WEAPONS[it.type].noPickup || it.claimed || it.remove || it.vy !== 0) continue;
      // 올라갈 수 없는 블록 위·낭떠러지 근처 무기는 무시
      const fl = g.floorAt(it.x, it.z);
      if (fl < -90 || fl > this.y + 0.4) continue;
      const d = Math.hypot(it.x - this.x, (it.z - this.z) * 1.3);
      if (d < bd) { best = it; bd = d; }
    }
    if (best) { best.claimed = this; this.goItem = best; this.goItemT = 0; }
  }

  updatePickup(dt = 1 / 60) {
    const it = this.goItem;
    if (!it) return false;
    if (it.gib) return this.updateHeadPickup(it.gib, dt);
    if (it.remove || this.weapon || !this.hasArms()) { if (it.claimed === this) it.claimed = null; this.goItem = null; return false; }
    // 3초 안에 못 주우면 포기 (그 무기는 다시 노리지 않음)
    this.goItemT = (this.goItemT || 0) + dt;
    if (this.goItemT > 3) { it.claimed = 'blocked'; this.goItem = null; return false; }
    if (Math.hypot(it.x - this.x, it.z - this.z) < 0.6) {
      it.remove = true;
      this.weapon = { type: it.type, dur: it.dur };
      this.goItem = null;
      this.game.texts.add(this.x, this.y + 2.3 * this.scale, this.z, `${WEAPONS[it.type].name} 획득!`, 'hurt');
      this.game.sfx?.('pickup');
      return false;
    }
    this.moveToward(it.x, it.z, this.def.speed * 1.2);
    this.facing = it.x > this.x ? 1 : -1;
    return true;
  }

  // 잘린 머리통을 주우러 감 → 들고 무기처럼 휘두름 (뱀돌이와 같은 신체 무기 규칙)
  updateHeadPickup(gb, dt) {
    const g = this.game;
    const lost = !g.gibs.list.includes(gb) || !gb.rest || this.weapon || this.carry || !this.hasArms();
    this.goItemT = (this.goItemT || 0) + dt;
    if (lost || this.goItemT > 3) { if (gb.claimed === this) gb.claimed = lost ? null : 'blocked'; this.goItem = null; return false; }
    if (Math.hypot(gb.pos[0] - this.x, gb.pos[2] - this.z) < 0.6) {
      gb.claimed = null;
      this.carry = g.gibs.take(gb);
      this.carry.limb = 'head'; this.carry.local = null; this.carry.dur = LIMB_WEAPONS.head.dur;
      this.goItem = null;
      g.texts.add(this.x, this.y + 2.3 * this.scale, this.z, '머리통을 주웠다', 'hurt');
      g.sfx?.('pickup');
      return false;
    }
    this.moveToward(gb.pos[0], gb.pos[2], this.def.speed * 1.2);
    this.facing = gb.pos[0] > this.x ? 1 : -1;
    return true;
  }

  onHitLanded(v, d, hit) {
    if (d.snip && this.def.ai === 'butcher') butcherSnip(this, v, hit);   // 도살자 가위: 낀 작은 졸개는 두 동강
    if (d.foe) foeOnHit(this, v, d);   // [foes] 매달리기 시작·기록
    if (d.weapon && this.weapon) {
      this.weapon.dur -= 1;
      if (this.weapon.dur <= 0) this.game.breakWeapon(this);
    } else if (d.weapon && this.carry?.limb) {
      this.carry.dur -= 1;
      if (this.carry.dur <= 0) this.game.breakCarry(this);
    }
  }

  update(dt) {
    const g = this.game;
    // 번쩍 들림: 잡은 쪽 머리 위에 가로로 누운 채 버둥거림 (들어 올리는 동안은 앞에서 위로 올라감)
    if (this.rpHeld && rpHeldTick(this, dt)) return;
    if (this.pqChoke && this.pqChoke.tick(this, dt)) return;   // [pqchoke] 인간형 펄리수 채찍에 목이 감김 (pearl_mate.js)   // [rpboss] 뮤턴트 두목이 머리 위로 들고 있음 (졸개 던지기)
    if (!this.grabbedBy) this.heldU = 0;
    if (this.grabbedBy) {
      const p = this.grabbedBy;
      if (p.grabbing !== this || p.state === 'ko' || p.state === 'down' || p.state === 'hurt') { this.grabbedBy = null; if (p.grabbing === this) p.grabbing = null; this.setState('idle'); }
      else {
        const u = Math.min(1, (p.grabT ?? 1) / LIFT.lift), e = u * u * (3 - 2 * u), half = this.model.height * this.scale * .5;
        this.facing = -p.facing;
        this.x = p.x + p.facing * (0.5 * (1 - e) - half * e + 0.1 * e); this.z = p.z + .05;
        this.y = p.y + e * (p.model.height * p.scale + 0.12); this.vx = this.vz = this.vy = 0; this.grounded = false;
        if (this.state !== 'hurt') this.setState('hurt'); this.hitstun = 99;
        this.pose(dt);
        this.fall = e * Math.PI / 2; this.heldU = e;                   // 등을 받쳐 든 채 가로로 눕힘: 배·얼굴은 하늘, 머리는 앞쪽
        const t = g.time * 14, P = this.parts;                         // 버둥버둥
        // 버둥: 몸통은 곧게, 다리는 번갈아 하늘로 차고 팔은 허우적
        P.torso.rz = 0; P.head.rz = -.15 + Math.sin(t * .7) * .15;
        P.legF.rz = .15 + Math.max(0, Math.sin(t)) * .7; P.legB.rz = .15 + Math.max(0, -Math.sin(t)) * .7;
        P.shinF.rz = -Math.max(0, Math.sin(t)) * .9; P.shinB.rz = -Math.max(0, -Math.sin(t)) * .9;
        P.armF.rz = 1.3 + Math.sin(t * 1.3) * .8; P.armB.rz = 1.3 - Math.sin(t * 1.3) * .8;
        return;
      }
    }
    foeTick(this, dt);   // [foes] 광분(조련사 호루라기) 시간·콧김
    if (this.latchOn && this.latchUpdate(dt)) { this.pose(dt); return; }   // [foes] 주인공 몸에 매달려 물어뜯는 중
    this.physics(dt);
    if (this.def.ai === 'rpboss') rpbossTick(this, dt);   // [rpboss] 단계 전환·충격파·던진 졸개·외골격 발소리
    if ((this.def.ai === 'queen' || this.def.ai === 'rpboss') && g.lock) this.x = clamp(this.x, g.lock.cx - g.viewHalf + .8, g.lock.cx + g.viewHalf - .8);   // [queen] 큰 몸이 넘어지며 잠긴 화면 밖으로 밀려나지 않게
    if (this.flipping) { this.flip += dt * 13; if (this.grounded) { this.flipping = false; this.flip = 0; } }
    if (this.updateCommon(dt)) { g.releaseToken(this); this.pose(dt); return; }
    if (g.bonus) { g.bonus.enemyAI(this, dt); this.pose(dt); return; }   // 보너스 스테이지: 길에 서 있거나 도망침 (공격 안 함, 화면 따라 끌려오지 않음)
    // 닌자: 근처에서 플레이어가 공격하려 하면 재주넘기로 회피
    if (this.type === 'ninja') {
      this.dodgeCd -= dt;
      const p = g.player;
      // 플레이어의 공격 하나당 한 번만 회피 판정 (약 45%)
      if (this.grounded && this.dodgeCd <= 0 && (this.state !== 'attack' || this.attackPhase() === 'startup') && p.attack && p.attack !== this.seenAtk && p.attack.t < p.attack.def.startup + 0.06
          && Math.abs(p.x - this.x) < 2.4 && Math.abs(p.z - this.z) < 0.7 && p.facing === Math.sign(this.x - p.x)
          && (this.seenAtk = p.attack) && Math.random() < 0.45) {
        this.ninjaFlip(this.x < p.x ? -1 : 1); this.pose(dt); return;
      }
    }
    if (this.state === 'attack' && !this.attack) this.setState('idle');   // [beast] 안전장치: 공격이 지워졌는데 상태만 남으면 아래에서 멈춤
    if (this.state === 'attack') {
      if ((this.attack.def.dash || this.attack.def.rush) && this.attackPhase() === 'startup') this.vx = 0;
      if (this.def.ai === 'butcher') butcherAttackTick(this, dt);   // 도살자: 칼 박힘·끌기 불꽃·시체 집기·이어 쓰기 (boss_butcher.js)
      if (this.def.ai === 'queen') queenAttackTick(this, dt);   // [queen] 여왕: 철구 위치·내려찍기·엉덩이 찍기·사슬 감기 (boss_queen.js)
      if (this.def.ai === 'rpboss') rpbossAttackTick(this, dt);   // [rpboss] 뮤턴트 두목: 모든 공격 판정·예고 (boss_mutant.js)
      if (this.attack?.def.rush && this.attackPhase() === 'active' && Math.random() < .5) { g.debris.sparks(this.x + this.facing * 1.6 * this.scale, this.y + 1.1 * this.scale, this.z + .2, 0xffd27a, 2, 3); }
      this.updateAttack(dt);
      this.screenLeash(dt, false);   // [onscreen]
      this.pose(dt); return;
    }
    this.cool -= dt; this.think -= dt;
    if (this.guardBroken > 0) this.guardBroken -= dt;
    if (this.think <= 0) {
      this.think = rand(0.6, 1.0);
      this.target = g.pickTarget(this);
      if (Math.random() < 0.3) { this.slot = rand(-1, 1); this.wait = rand(...g.aggroP().wait); }
    }
    const t = this.target;
    if (!t || !t.alive) { this.vx = this.vz = 0; this.state = 'idle'; this.pose(dt); return; }

    // 무기 줍기가 우선
    if (this.think > 0.55) this.seekWeapon();
    if (this.updatePickup(dt)) {
      this.state = !this.grounded ? 'jump' : 'walk';
      this.walkPhase += dt * 10 * this.legFactor();
      this.pose(dt); return;
    }
    this.wantMove = false;
    let ai = this.def.ai;
    // 부위 파괴에 따른 행동 변화
    if (ai === 'kiter' && !this.hasArms()) ai = 'brawler';
    if (ai === 'charger' && this.legCount() < 2) ai = 'brawler';
    this[ai](dt, t);

    this.screenLeash(dt, true);   // [onscreen] 화면에 들어온 적은 화면 안에, 아직 밖이면 빨리 걸어 들어옴
    if (this.state !== 'attack') {
      const moving = this.wantMove || Math.abs(this.vx) + Math.abs(this.vz) > 0.2;
      this.state = !this.grounded ? 'jump' : moving ? 'walk' : 'idle';
      if (moving) this.walkPhase += dt * 10 * Math.max(0.7, this.legFactor());
    }
    this.pose(dt);
  }

  // 위험 공격 예고: 머리 위 '!' + 청록 불꽃
  warnMark() {
    const g = this.game;
    g.debris.sparks(this.x, this.y + 2.1 * this.scale, this.z, 0x7ff6ff, 6, 1.5);
    g.texts.add(this.x, this.y + 2.35 * this.scale, this.z, '!', 'warn');
  }

  face(t) { this.facing = t.x > this.x ? 1 : -1; }

  // 화면 안에 margin만큼 들어와 있는가 ([onscreen] 깊이마다 다른 화면 폭 — 앞쪽 라인일수록 좁음)
  onScreen(margin = 0.8) {
    const g = this.game;
    return Math.abs(this.x - g.camX) < (g.halfAt ? g.halfAt(this.z, this.y + .9 * this.scale) : g.viewHalf) - margin;
  }

  // 목표 x를 화면 안쪽으로 제한 (화면 밖에서 맴돌며 공격하지 않도록). [onscreen] tz = 그 목표의 깊이(기본 지금 깊이), 큰 몸은 더 안쪽
  inScreen(tx, margin = 1.0, tz = this.z) {
    const g = this.game;
    const hw = Math.max(.5, (g.halfAt ? g.halfAt(tz, this.y + .9 * this.scale) : g.viewHalf) - Math.max(margin, ONSCREEN.aiMargin) - (this.scale - 1) * .6);
    return clamp(tx, g.camX - hw, g.camX + hw);
  }
  // [onscreen] 목표 깊이를 걷는 길 앞뒤 끝 안쪽으로
  inLane(tz) { return clamp(tz, LANE.zMin + ONSCREEN.zMargin, LANE.zMax - ONSCREEN.zMargin); }

  // [onscreen] 화면 안에 머물기 (수치 config.js ONSCREEN). 화면 끝에서 나타난 적은 들어올 때까지 빨리 걸어 들어오고,
  //  한 번 들어오면 보이지 않는 벽(game.screenBounds) 안에서만 움직임. 카메라가 움직여 밖에 남으면 안으로 끌려옴. 보너스·오토바이는 예전 그대로
  screenLeash(dt, walk) {
    const g = this.game, O = ONSCREEN;
    if (g.bonus || this.mounted || !g.halfAt) { this.x = clamp(this.x, g.camX - g.viewHalf - 3, g.camX + g.viewHalf + 3); return; }
    const h = g.halfAt(this.z, this.y + .9 * this.scale), d = Math.abs(this.x - g.camX);
    if (!this.entered) {
      if (d < h - O.enterIn) this.entered = true;
      else {
        if (walk && d < h + O.walkInFrom && this.grounded && !this.grabbedBy && !this.latchOn && !this.leash && ['idle', 'walk'].includes(this.state)) {
          const dir = Math.sign(g.camX - this.x), sp = Math.max(O.walkInMin, this.def.speed * O.walkIn) * this.legFactor();
          if (this.vx * dir < sp) this.vx = dir * sp;
          this.wantMove = true; this.facing = dir;
        }
        this.x = clamp(this.x, g.camX - g.viewHalf - 3, g.camX + g.viewHalf + 3);
        return;
      }
    }
    const b = g.screenBounds(this);
    if (!b) return;
    if (this.x < b[0]) this.x = Math.min(b[0], this.x + O.pullIn * dt);
    else if (this.x > b[1]) this.x = Math.max(b[1], this.x - O.pullIn * dt);
  }

  // 팔/다리가 없으면 쓸 수 있는 공격으로 대체
  doAttack(key) {
    // 무기를 들고 있으면 무기로 휘두름 (덩치의 내려찍기는 유지)
    if ((this.weapon || this.carry?.limb) && this.hasArms() && !['eSlam', 'eCharge', 'eFuse', 'eShuriken', 'eSlash', 'eBash', 'eSawRush', 'eSawSweep'].includes(key) && !ATTACKS[key].foe) {   // [foes] 공장 적 개성 공격은 그대로
      const horiz = !!this.weapon && ['bat', 'chain', 'machete', 'whip'].includes(this.weapon.type);
      key = horiz ? 'eWeaponH' : 'eWeapon';
    }
    const d = ATTACKS[key];
    if (d.needArms && !this.hasArms()) key = 'eKick';
    if (d.needLegs && this.legCount() < 2) key = this.hasArms() ? 'ePunch' : 'eKick';
    this.startAttack(key);
    if (ATTACKS[key].carry) this.carry = { kind: ATTACKS[key].carry };   // 폭탄 드럼통을 머리 위로 듦 (던질 때 날아감)
    if (ATTACKS[key].telegraph) this.warnMark();
  }

  brawler(dt, t) {
    const g = this.game;
    const side = this.x < t.x ? -1 : 1;
    const tok = g.requestToken(this, t);
    const want = tok ? 0.85 * this.scale + 0.2 : this.wait;
    const tz = tok ? t.z : clamp(t.z + this.slot * 1.6, LANE.zMin, LANE.zMax);
    this.moveToward(tok ? t.x + side * want : this.inScreen(t.x + side * want, 0.6), tz, this.def.speed * (tok ? 1 : 0.65));
    this.face(t);
    const dx = Math.abs(t.x - this.x), dz = Math.abs(t.z - this.z);
    if (tok && dx < 1.25 * this.scale + 0.15 && dz < 0.38 && this.cool <= 0) {
      let key = this.def.attacks[0];
      if (this.type === 'brute') key = Math.random() < 0.55 ? 'eSlam' : 'ePunch';
      this.doAttack(key);
      this.cool = rand(1.0, 1.9);
      if (this.type === 'grunt') {   // 골목 깡패: 더 자주, 가끔 원투 (config.js AGGRO)
        const P = g.aggroP();
        if (!this.comboed && Math.random() < P.combo) { this.cool = P.comboGap; this.comboed = true; }
        else { this.cool = rand(...P.cool); this.comboed = false; }
      }
    }
  }

  kiter(dt, t) {
    const side = this.x < t.x ? -1 : 1;
    const dx = Math.abs(t.x - this.x), dz = Math.abs(t.z - this.z);
    let tx = t.x + side * (4.2 + (this.slot + 1) * 0.9); // 개체마다 선호 거리가 달라 한 줄로 뭉치지 않음
    let sp = this.def.speed;
    if (dx < 2.2) { tx = this.x + side * 3; sp *= 1.3; }
    this.moveToward(this.inScreen(tx, 1.2), t.z, sp);
    this.face(t);
    if (dz < 0.45 && dx > 1.6 && dx < 8 && this.cool <= 0 && this.onScreen(1.0)) {
      this.doAttack('eThrow');
      this.cool = rand(1.8, 2.8);
    }
  }

  charger(dt, t) {
    const side = this.x < t.x ? -1 : 1;
    const dx = Math.abs(t.x - this.x), dz = Math.abs(t.z - this.z);
    this.moveToward(this.inScreen(t.x + side * 5, 1.2), t.z, this.def.speed);
    this.face(t);
    if (dz < 0.4 && dx > 2.2 && dx < 8.5 && this.cool <= 0 && this.onScreen(1.0)) {
      this.doAttack('eCharge');
      this.cool = rand(2.5, 3.5);
    }
  }

  // 폭주족: 라인을 맞춘 뒤 부릉부릉(예고) → 직선 돌진으로 들이받음 → 지나쳐서 유턴. 떨어지면 맨몸 싸움꾼
  biker(dt, t) {
    const g = this.game;
    if (!this.mounted) { this.revving = false; return this.brawler(dt, t); }
    if (!this.bikePhase) { this.bikePhase = 'line'; this.bikeT = 0; }
    this.bikeT += dt;
    const ph = this.bikePhase;
    const go = (p) => { this.bikePhase = p; this.bikeT = 0; };
    if (ph === 'line') {
      this.revving = false;
      const side = this.x < t.x ? -1 : 1;
      this.moveToward(this.inScreen(t.x + side * 6.5, 0.6), t.z, 4.5);
      this.face(t);
      const dx = Math.abs(t.x - this.x);
      if (this.cool <= 0 && this.onScreen(0.3) && dx > 2.4 && (Math.abs(this.z - t.z) < 0.35 || this.bikeT > 3.5)) {
        go('rev'); g.sfx?.('engine'); this.warnMark();
      }
    } else if (ph === 'rev') {
      this.vx = this.vz = 0; this.revving = true; this.face(t);
      if (Math.random() < 0.4) g.debris.puff(this.x - this.facing * 1.0, this.y + 0.3, this.z, [0x777777, 0x999999], 1, 1, .1, .5, -0.1);
      if (this.bikeT > (this.isBoss ? 0.85 : 0.65)) { go('charge'); this.chargeHit = new Set(); this.revving = false; }
    } else if (ph === 'charge') {
      this.vx = this.facing * (this.isBoss ? 11 : 9.5); this.vz = 0; this.wantMove = true;
      if (Math.random() < 0.5) g.debris.puff(this.x - this.facing * 1.0, this.y + 0.3, this.z, [0x666666, 0x888888], 1, 1.5, .12, .5, -0.1);
      // 경로 위의 모두를 들이받음 (같은 편도 예외 없음)
      for (const a of g.actors) {
        if (a === this || !a.alive || this.chargeHit.has(a) || a.state === 'down' || a.y > this.y + 1.0) continue;
        // [dashhit] 깊이: 몸 크기만큼 (예전 0.45×√scale — 쇠톱 1.7배는 0.59라 겹쳐 보이는 몸을 뚫고 지나감) — config.js DASH_HIT.bodyK
        if (Math.abs(a.x - this.x) > 0.75 * this.scale + a.radius || Math.abs(a.z - this.z) > Math.max(0.45 * Math.sqrt(this.scale), DASH_HIT.bodyK * (this.radius + a.radius))) continue;
        // [dashhit] 실제로 맞힌 몸만 기록 (예전: 먼저 기록 → 일어나는 중·대쉬 무적으로 한 번 안 맞으면 그 돌진 내내 다시 안 맞고 뚫고 지나감)
        if (g.bikeHit(this, a) || !DASH_HIT.bikeRetry) this.chargeHit.add(a);
      }
      const ax = this.x + this.facing * 1.0;
      const car = g.carAt(ax, this.z, 0, this.y);
      const fl = g.floorAt(ax, this.z);
      if (this.isBoss && car) { g.hitCar(car, 999, this.facing); g.explodeCar(car); }  // 보스는 차를 들이받아 그대로 폭파하며 관통
      else if (this.isBoss && fl > this.y + 0.5) { this.vx = 0; go('turn'); return; }
      else if (car || fl > this.y + 0.5) {          // 차·벽에 정면충돌 → 낙차
        if (car) g.hitCar(car, 35, this.facing);
        g.shake(0.3); g.sfx?.('crush');
        const dir = -this.facing;
        g.dismount(this, dir);
        this.hp -= 12;
        if (this.hp <= 0) { g.kill(this, { dir, knock: 6, attacker: null }); return; }
        this.setState('down'); this.downT = 0; this.vx = dir * 4; this.vy = 5; this.liftOff();
        return;
      }
      if (fl < -90) { this.vx *= 0.3; go('turn'); return; }   // 낭떠러지 앞에서 급정거
      if (this.bikeT > 1.8 || Math.abs(this.x - g.camX) > g.viewHalf + 1.2) go('turn');
    } else if (ph === 'turn') {
      this.vx *= Math.pow(0.02, dt); this.vz = 0;
      if (this.bikeT > 0.45) { this.facing = t.x > this.x ? 1 : -1; this.cool = rand(1.0, 2.0); go('line'); }
    }
  }

  // 보스: 사이보그 폭주왕 쇠톱
  //  1페이즈(오토바이): 슈퍼아머 돌진 + 전기톱 드라이브바이, 차를 관통 폭파
  //  2페이즈(체력 65%↓): 오토바이를 걷어차 던지고(폭발) 부하 호출 → 전기톱 돌진/가로베기/내려찍기
  //  3페이즈(체력 30%↓): 폭주 모드 — 공격 속도 상승, 몸에서 불꽃
  cyborg(dt, t) {
    const g = this.game;
    if (this.mounted) {
      if (this.hp < this.maxHp * 0.65) return this.bossDismount(t);
      return this.biker(dt, t);
    }
    if (!this.phase2 && this.hp < this.maxHp * 0.3) {
      this.phase2 = true; this.atkSpeed = 1.3;
      g.banner('쇠톱 폭주 모드!', 1.8); g.sfx?.('engine');
      g.spawnEnemy('biker', -1);
    }
    if (this.phase2 && Math.random() < dt * 6) g.debris.sparks(this.x + rand(-.4, .4), rand(1, 2.4) * this.scale * .7, this.z + .2, 0xffa04a, 2, 2);
    const side = this.x < t.x ? -1 : 1;
    const dx = Math.abs(t.x - this.x), dz = Math.abs(t.z - this.z);
    this.face(t);
    const cd = this.phase2 ? 0.7 : 1;
    const saw = this.weapon?.type === 'chainsaw';
    if (this.cool <= 0 && dz < 0.55 && dx < 2.2 * this.scale * 0.75) {
      this.doAttack(saw ? (Math.random() < 0.55 ? 'eSawSweep' : 'eSawRush') : 'eSlam');
      this.cool = rand(1.0, 1.7) * cd;
      if (saw) g.sfx?.('engine');
    } else if (this.cool <= 0 && dz < 0.45 && dx > 3 && dx < 7.5 && this.onScreen(1.0)) {
      this.doAttack(saw && Math.random() < 0.5 ? 'eSawRush' : 'eCharge');
      this.cool = rand(1.3, 2.0) * cd;
      if (saw) g.sfx?.('engine');
    } else {
      this.moveToward(t.x + side * 1.5 * this.scale, t.z, this.def.speed * (this.phase2 ? 1.3 : 1));
    }
  }

  bossDismount(t) {
    const g = this.game;
    this.mounted = false; this.revving = false; this.bikePhase = null;
    this.face(t);
    // 오토바이를 걷어차서 굴려 보냄 → 닿으면 폭발
    g.spawnProjectile({ kind: 'moto', x: this.x + this.facing * 0.8, y: 1.0, z: this.z, dir: this.facing, team: this.team, dmg: 0, owner: this });
    this.vy = 7; this.grounded = false; this.vx = -this.facing * 2;
    this.cool = 1.4;
    g.banner('쇠톱: "내 애마를 받아라!"', 1.8);
    g.sfx?.('engine'); g.shake(0.3);
    g.spawnEnemy('biker', 1); g.spawnEnemy('biker', -1);
  }

  // 인간돼지·도살꾼·해체꾼·조련사 AI는 factory_foes.js (FOE_AI — 파일 끝에서 붙임)

  rusher(dt, t) {
    const dx = Math.abs(t.x - this.x), dz = Math.abs(t.z - this.z);
    this.moveToward(t.x, t.z, this.def.speed);
    this.face(t);
    if (this.fuseT != null) { this.vx = this.vz = 0; return; }   // [bomberfuse] 불이 붙으면 제자리에 서서 깜빡임 (bomber.js)
    if (dx < 1.0 && dz < 0.45) this.doAttack('eFuse');   // 불붙이기 — 맞으면 취소
  }

  boss(dt, t) {
    const g = this.game;
    if (!this.phase2 && this.hp < this.maxHp * 0.5) {
      this.phase2 = true;
      this.atkSpeed = 1.25;
      g.banner('철거반장 분노! 지원 병력 호출');
      g.spawnEnemy('grunt', -1); g.spawnEnemy('grunt', 1); g.spawnEnemy('bomber', 1);
    }
    const side = this.x < t.x ? -1 : 1;
    const dx = Math.abs(t.x - this.x), dz = Math.abs(t.z - this.z);
    this.face(t);
    const cd = this.phase2 ? 0.75 : 1;
    if (dz < 0.5 && dx < 1.9 * this.scale && this.cool <= 0) {
      this.doAttack('eSlam'); this.cool = rand(1.2, 2.0) * cd;
    } else if (dz < 0.45 && dx > 3 && this.cool <= 0 && this.onScreen(1.0)) {
      this.doAttack(Math.random() < 0.6 || this.type !== 'boss' ? 'eCharge' : 'eHurl'); this.cool = rand(1.4, 2.2) * cd;   // 철거반장: 돌진 또는 폭탄 드럼통 던지기
    } else {
      this.moveToward(t.x + side * 1.7 * this.scale, t.z, this.def.speed);
    }
  }

  // 보스: 강철 가면 도살자 — 쌍칼 내려찍기·회전 베기·끌며 찌르기·가위 자르기·시체 던지기, 50%↓ 격노 (boss_butcher.js, 수치 config.js BUTCHER)
  butcher(dt, t) { butcherAI(this, dt, t); }
  // [queen] 보스: 지옥 나이트클럽 여왕 — 철구 휘두르기·내려찍기(전기 바닥)·돌리기·엉덩이 찍기·사슬 감기, 50%↓ 격노 (boss_queen.js, 수치 config.js QUEEN)
  queen(dt, t) { queenAI(this, dt, t); }
  rpboss(dt, t) { rpbossAI(this, dt, t); }   // [rpboss] 보스: 챕터 5 뮤턴트 두목 — 맨몸 1차전 → 외골격 2차전 → 조종석 마무리 (boss_mutant.js, 수치 config.js RPBOSS)
  customActive(a, dt) { return this.def.ai === 'butcher' ? butcherActive(this, a, dt) : this.def.ai === 'queen' ? queenActive(this, a, dt) : this.def.ai === 'rpboss' && rpbossActive(this, a, dt); }   // [rpboss]   // [bossfix] 회전 베기 판정   // [queen] 여왕 철구 판정
  hitGuard(dmg, h) { return this.def.ai === 'butcher' ? butcherGuard(this, dmg, h) : this.def.ai === 'queen' ? queenGuard(this, dmg, h) : this.def.ai === 'rpboss' && rpbossGuard(this, dmg, h); }   // [rpboss]   // [bossfix] 공격 중이 아닐 때 버팀·연타 응징 (combat.js applyHit)

  onAttackEnd(interrupted) {
    this.game.releaseToken(this);
    if (this.type === 'bomber' && !interrupted) lightFuse(this);   // [bomberfuse] 불붙이기를 끝까지 하면 불이 붙음
    if (this.def.ai === 'butcher') butcherAttackEnd(this, interrupted);
    if (this.def.ai === 'queen') queenAttackEnd(this, interrupted);   // [queen]
    if (this.def.ai === 'rpboss') rpbossAttackEnd(this, interrupted);   // [rpboss]
    // 닌자는 베고 나서 자주 뒤로 재주넘기
    if (!interrupted && this.type === 'ninja' && this.grounded && Math.random() < 0.55 && this.target) this.ninjaFlip(this.x < this.target.x ? -1 : 1);
  }

  // 뒤로 재주넘기 (잠깐 무적)
  ninjaFlip(away) {
    if (!this.grounded || this.legCount() < 2) return;
    this.interrupt();
    this.vy = 8.8; this.vx = away * 5.5; this.vz = 0; this.grounded = false;
    this.flipping = true; this.flip = 0; this.invuln = 0.3; this.dodgeCd = 1.6;
    this.state = 'jump';
    this.game.sfx?.('swing');
  }

  // 맨홀 방패병: 천천히 다가와 방패로 막고, 가까우면 방패 밀치기. 뒤돌기가 느려서 뒤를 잡을 수 있음
  shield(dt, t) {
    const g = this.game;
    const side = this.x < t.x ? -1 : 1;
    const want = t.x > this.x ? 1 : -1;
    if (want !== this.facing) { this.turnT += dt; if (this.turnT > 0.75) { this.facing = want; this.turnT = 0; } } else this.turnT = 0;
    const tok = g.requestToken(this, t);
    const dist = tok ? 1.0 * this.scale : this.wait;
    this.moveToward(tok ? t.x + side * dist : this.inScreen(t.x + side * dist, 0.6), tok ? t.z : t.z + this.slot, this.def.speed * (tok ? 1 : .7));
    const dx = Math.abs(t.x - this.x), dz = Math.abs(t.z - this.z);
    if (tok && dx < 1.35 && dz < 0.4 && this.cool <= 0 && this.facing === want) {
      this.doAttack(Math.random() < 0.6 ? 'eBash' : 'ePunch');
      this.cool = rand(1.1, 1.8);
    }
  }

  // 닌자: 중거리에선 표창, 가까우면 베기, 수시로 재주넘기
  ninja(dt, t) {
    const side = this.x < t.x ? -1 : 1;
    const dx = Math.abs(t.x - this.x), dz = Math.abs(t.z - this.z);
    this.face(t);
    if (dx < 1.5 && dz < 0.45 && this.cool <= 0) { this.doAttack('eSlash'); this.cool = rand(0.9, 1.4); return; }
    if (dx < 1.6 && this.dodgeCd <= 0 && Math.random() < dt * 1.2) { this.ninjaFlip(side); return; }
    if (dx > 3 && dx < 8.5 && dz < 0.5 && this.cool <= 0 && this.onScreen(1)) { this.doAttack('eShuriken'); this.cool = rand(1.3, 2.0); return; }
    const want = this.cool < 0.35 ? 1.1 : 4.6; // 벨 준비가 되면 순식간에 파고듦
    this.moveToward(this.inScreen(t.x + side * want, 1.0), t.z, this.def.speed * (this.cool < 0.35 ? 1.3 : 1));
  }
}

// [foes] 육포 공장 적 AI·특수 공격 처리 (factory_foes.js)
Object.assign(Enemy.prototype, FOE_AI);
Object.assign(Enemy.prototype, NC_AI);   // [ncfoes] foeActive는 나이트클럽 공격만 가로채고 나머지는 FOE_AI로 넘김
