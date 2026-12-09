// 육포 공장(챕터 3) 적의 개성 공격 (2026-12-01 사용자: '적들의 공격 패턴에 개성이 없다')
// 수치는 config.js FACTORY_FOES + ATTACKS의 foe 공격(eLatch·eFlurry·eLeap·eHook·eCleaverThrow·eCleave·eSweep·eRoar·eYank)
//  인간돼지(humanpig) — 이성 없는 떼짐승: 무리가 시차를 두고 몰려옴, 덮쳐서 주인공 몸에 '매달려' 물어뜯음
//                      (공격 키 연타로 털어냄 / L 키로 한 마리를 뜯어내 번쩍 들기 / 펄리수가 때려서 떼어냄). 조련사 호루라기에 광분
//  도살꾼(cannibal)   — 광란의 마체테: 치켜들고 부들부들(예고) → 밀고 들어오는 4연속 난도질, 중거리에선 도약 내려찍기. 큰 공격 뒤 숨 고르기(응징할 틈)
//  해체꾼(skinner)    — 거리를 두는 잔꾀꾼: 고기 갈고리를 던져 끌어오고 식칼로 내려찍음, 빙글빙글 식칼 던지기(빗나가면 다른 적도 벰), 다가가면 물러남
//  조련사(handler)    — 느린 대장: 머리 위로 사슬을 돌리다 넓게 휩쓸기, 호루라기로 인간돼지를 광분시킴(먼저 잡아야 함), 사슬 낚아채기
// 다른 파일과의 연결(작게): enemy.js(AI 메서드 붙이기·매달림 갱신·doAttack 예외), actor.js(activeFrame 첫 줄 foeActive·자세·광분 색),
//  player.js(매달림 중 입력), companion.js(매달린 돼지를 먼저 때림), game.js(갈고리·식칼 갱신과 그리기, 밀어내기 예외), main.js(무기방 V 키)
import { FACTORY_FOES as F, LANE } from './config.js';
import { clamp, rand, sign, mat4 } from './math.js';
import { applyHit, tryHits } from './combat.js';
import { getModel } from './models.js';
import { Item } from './props.js';
import { labEntry, showOn } from './foe_show.js';   // [foeshow] 무기방 테마 묶음 = 화면 끝에서 등장 연출

const M = mat4.create();
const log = (g, k) => { g.foeLog ??= {}; g.foeLog[k] = (g.foeLog[k] || 0) + 1; };   // 테스트·확인용 횟수 (tools/tests/factory_enemies.js)
const pigsNear = (g, x, z, r) => g.enemies.filter(e => e.type === 'humanpig' && !e.dead && e.alive && Math.hypot(e.x - x, (e.z - z) * 1.3) < r);
// 손 위치(사슬이 나오는 곳): 손이 남아 있으면 손끝, 없으면 어깨 높이 앞
function handPos(a) {
  if (a.parts.handF.alive) { try { return a.weaponTip(0.05); } catch { /* 모델 없음 */ } }
  return [a.x + a.facing * .4 * a.scale, a.y + 1.3 * a.scale, a.z];
}

// ================================================================ AI (Enemy.prototype에 붙음 — enemy.js)
export const FOE_AI = {
  // ---------------- 인간돼지: 알아채면 무리 전체가 시차를 두고 돌진 → 덮치기(물기 또는 매달리기). 구덩이도 안 피함(reckless)
  //  2026-12-02 사용자: '움직임이 훨씬 난폭하게' → 지그재그 질주(갑자기 홱 꺾기) · 수시로 광란 돌진 · 3~5 m에서 박치기 도약(eLunge)
  //   · 앞의 돼지·낮은 턱을 뛰어넘기 · 달리며 경련(crawlPose) · 따로 쓰는 공격 차례(F.pig.tokens — 차례가 없으면 둘레에서 맴돌며 으르렁)
  humanpig(dt, t) {
    const g = this.game, P = F.pig;
    const dx = Math.abs(t.x - this.x), dz = Math.abs(t.z - this.z), dir = t.x >= this.x ? 1 : -1;
    this.face(t);
    if (!this.mad && Math.hypot(dx, dz) > (this.def.sight ?? 12)) { this.vx *= .8; this.vz *= .8; return; }   // 아직 못 봄: 어슬렁
    if (!this.mad) {   // 알아챔: 꽥! + 근처 무리도 함께 (각자 조금씩 늦게 출발)
      this.mad = true; this.madDelay = rand(0, P.pack.delay[0]); this.spasm = P.spasm.spike;
      g.scream?.('squeal', this);
      for (const o of pigsNear(g, this.x, this.z, P.pack.radius)) if (!o.mad) { o.mad = true; o.madDelay = rand(...P.pack.delay); o.spasm = P.spasm.spike; }
    }
    if (this.madDelay > 0) { this.madDelay -= dt; this.vx *= .7; this.vz *= .7; return; }   // 출발 전: 제자리에서 앞발로 땅을 긁으며 노려봄
    if (leashTick(this, dt, t)) return;      // [foevar] 조련사 사슬에 묶여 끌려옴 / 조련사가 죽어 흩어짐
    if (stampTick(this, dt, t)) return;      // [foevar] 호루라기 일렬 돌격
    if (eatTick(this, dt, t)) return;        // [foevar] 시체 뜯어먹기
    // 광란 돌진: 수시로 튀어나감 (꽥 + 몸을 비틂)
    this.burstCd = (this.burstCd ?? rand(...P.burst.cd)) - dt;
    if (this.burstT > 0) this.burstT -= dt;
    if (this.burstCd <= 0) {
      this.burstCd = rand(...P.burst.cd);
      if (dx < 11) { this.burstT = P.burst.time; this.spasm = P.spasm.spike; if (Math.random() < .45) g.scream?.('squeal', this); log(g, 'burst'); }
    }
    this.lungeCd = (this.lungeCd ?? rand(.5, 1.5)) - dt;
    this.hopCd = (this.hopCd ?? 0) - dt;
    const rage = this.enraged > 0, wild = rage || this.burstT > 0;
    const busy = pigAttackers(g, t, this) >= P.tokens + (wild ? P.rageExtra : 0);   // 공격 차례(인간돼지끼리 따로)
    const pitAhead = [.8, 1.6, 2.4, 3.2, 4].some(k => g.floorAt(this.x + dir * k, this.z) < -90);   // 앞이 구덩이면 뛰지 않음 — 건너뛰지 않고 무작정 달려들다 빠지게 (reckless 그대로)
    if (!busy && this.cool <= 0) {
      if (dx < P.attackRange && dz < 0.45) {
        const p = g.player;
        const canLatch = t === p && p.grounded && !p.grabbing && !p.dead && ['idle', 'walk', 'attack', 'hurt', 'latched'].includes(p.state) && latchers(p).length < P.latch.max;
        this.doAttack(canLatch && Math.random() < (rage ? P.latch.chanceRage : P.latch.chance) ? 'eLatch' : 'eBite');
        this.cool = rand(...P.cool) * (rage ? P.rage.cool : 1);
        return;
      }
      const L = P.lunge;   // 박치기 도약: 중거리에서 부들부들 웅크렸다가 낮고 멀리 날아듦
      if (dx > L.min && dx < L.max && dz < L.dz && this.lungeCd <= 0 && this.grounded && !pitAhead && this.onScreen(.6)) {
        this.lungeCd = rand(...L.cd);
        if (Math.random() < L.chance * (wild ? 1.4 : 1)) {
          this.doAttack('eLunge'); this.spasm = P.spasm.spike;
          this.cool = rand(...P.cool) * (rage ? P.rage.cool : 1);
          g.debris.puff(this.x - dir * .3, this.y + .05, this.z, [0xbdb6a6, 0x9c958a], 4, .8, .1, .3, -0.2);
          return;
        }
      }
    }
    if (Math.random() < dt * P.squealRate) g.scream?.('squeal', this);
    // 지그재그 질주: 주인공 라인을 중심으로 앞뒤(z)로 흔들며, 가끔 홱 꺾음
    const Z = P.zig;
    this.zigPh = (this.zigPh ?? rand(0, 6.3)) + dt * Z.freq * (wild ? 1.4 : 1);
    this.jinkT = (this.jinkT ?? rand(...Z.jink)) - dt;
    if (this.jinkT <= 0) { this.jinkT = rand(...Z.jink); this.zigPh += rand(...Z.jump) * (Math.random() < .5 ? -1 : 1); this.jinked = .14; this.spasm = Math.max(this.spasm ?? 0, .7); }
    const near = Math.min(1, dx / Z.near);
    let tx = t.x, tz = t.z + Math.sin(this.zigPh) * Z.amp * near;
    if (busy) tx = t.x - dir * (P.circle[0] + (this.slot + 1) / 2 * (P.circle[1] - P.circle[0]));   // 차례가 없으면 둘레에서 맴돎 (지그재그는 그대로 — 으르렁대며 들썩)
    tz = clamp(tz, LANE.zMin + .2, LANE.zMax - .2);
    const sp = this.def.speed * (rage ? P.rage.speed : 1) * (this.burstT > 0 ? P.burst.speed : 1) * (busy && dx < P.circle[1] + .6 ? .7 : 1);
    this.moveToward(tx, tz, sp);
    if (this.grounded && !busy && dx > 1.2) this.vz = clamp((tz - this.z) * 5, -sp * .9, sp * .9);   // 앞뒤 흔들림을 또렷하게 (moveToward는 x 쪽이 커서 z가 묻힘)
    if (this.jinked > 0) { this.jinked -= dt; if (this.grounded) this.vz += Math.sign(Math.cos(this.zigPh)) * Z.kick; }   // 홱 꺾을 때 옆으로 튐
    // 뛰어넘기: 앞을 막은 다른 인간돼지·낮은 턱, 또는 그냥 신나서 껑충
    if (this.grounded && this.hopCd <= 0 && dx > 1.8 && !pitAhead && this.legCount() === 2) {
      const H = P.hop;
      const ahead = g.enemies.some(o => o !== this && o.type === 'humanpig' && !o.dead && o.grounded && (o.x - this.x) * dir > 0 && Math.abs(o.x - this.x) < H.look && Math.abs(o.z - this.z) < .5);
      const fl = g.floorAt(this.x + dir * .7, this.z), step = fl > -90 && fl - this.y > .35 && fl - this.y < H.step;
      if (ahead || step || Math.random() < dt * H.rand) {
        this.vy = H.vy; this.grounded = false; this.vx = dir * Math.max(Math.abs(this.vx), H.fwd); this.hopCd = H.cd; this.spasm = Math.max(this.spasm ?? 0, .8);
        log(g, ahead ? 'hopOver' : 'hop');
      }
    }
  },

  // ---------------- 도살꾼: 바짝 붙으면 난도질, 중거리면 도약 내려찍기, 큰 공격 뒤엔 숨을 고름
  cannibal(dt, t) {
    const g = this.game, C = F.cannibal;
    const armed = !!this.weapon && this.hasArms();
    if (!armed) return this.brawler(dt, t);           // 마체테를 잃으면 보통 싸움꾼(주먹)
    this.leapCd = (this.leapCd ?? rand(.8, 2)) - dt;
    const side = this.x < t.x ? -1 : 1;
    const dx = Math.abs(t.x - this.x), dz = Math.abs(t.z - this.z);
    this.face(t);
    if (this.comboRush > 0) {   // [foevar] 협공 ①: 갈고리·사슬에 끌려온 주인공에게 차례 없이 달려들어 난도질
      this.comboRush -= dt;
      if (dz < 0.45 && dx < C.flurryRange) { this.comboRush = 0; this.doAttack('eFlurry'); this.cool = rand(...C.rest); log(g, 'comboFlurry'); return; }
      this.moveToward(t.x + side * 1.1, t.z, this.def.speed * C.combo.speed); return;
    }
    const LL = C.latchLeap, p = g.player;
    if (t === p && latchers(p).length && this.cool <= 0 && this.leapCd <= 0 && this.legCount() === 2 && dx > LL.min && dx < LL.max && dz < LL.dz && this.onScreen(.8)) {   // [foevar] 협공 ③: 돼지가 매달린 주인공을 노린 도약
      this.doAttack('eLeap'); this.leapCd = rand(...C.leap.cd); this.cool = rand(...C.rest); log(g, 'latchLeap'); return;
    }
    const tok = g.requestToken(this, t);
    if (this.cool <= 0 && dz < (C.leap.dz ?? .45) && this.onScreen(.8) && this.legCount() === 2 && dx > C.leap.min && dx < C.leap.max && this.leapCd <= 0 && (tok || C.leap.always || Math.random() < .4)) {
      this.doAttack('eLeap'); this.leapCd = rand(...C.leap.cd); this.cool = rand(...C.rest); return;
    }
    if (tok && this.cool <= 0 && dz < 0.4 && dx < C.flurryRange) {
      this.doAttack('eFlurry'); this.cool = rand(...C.rest); return;
    }
    const want = tok ? 1.2 : this.wait;
    const tz = tok ? t.z : clamp(t.z + this.slot * 1.6, LANE.zMin, LANE.zMax);
    this.moveToward(tok ? t.x + side * want : this.inScreen(t.x + side * want, 0.6), tz, this.def.speed * (tok ? 1 : .7));
  },

  // ---------------- 해체꾼: 선호 거리를 지키며 갈고리·식칼을 던짐, 가까이 오면 물러나고 몰리면 식칼로 벰
  skinner(dt, t) {
    const S = F.skinner;
    if (!this.hasArms()) return this.brawler(dt, t);
    this.hookCd = (this.hookCd ?? rand(.5, 1.5)) - dt;
    const side = this.x < t.x ? -1 : 1;
    const dx = Math.abs(t.x - this.x), dz = Math.abs(t.z - this.z);
    this.face(t);
    if (dx < 1.3 && dz < 0.4 && this.cool <= 0) { this.doAttack('eCleave'); this.cool = rand(...S.cool); return; }   // 몰림: 식칼 내려찍기
    if (dz < 0.42 && dx > 2.6 && dx < S.hook.range - .3 && this.cool <= 0 && this.onScreen(1.0)) {
      if (this.hookCd <= 0 && Math.random() < S.hook.chance) { this.doAttack('eHook'); this.hookCd = rand(...S.hook.cd); }
      else this.doAttack('eCleaverThrow');
      this.cool = rand(...S.cool); return;
    }
    const pref = S.keep[0] + (this.slot + 1) / 2 * (S.keep[1] - S.keep[0]);   // 개체마다 선호 거리가 다름
    let tx = t.x + side * pref, sp = this.def.speed;
    if (dx < S.backOff) { tx = this.x + side * 3; sp *= 1.25; }               // 다가오면 뒷걸음질
    this.moveToward(this.inScreen(tx, 1.2), t.z, sp);
  },

  // ---------------- 조련사: 느리게 다가오며 사슬 휩쓸기, 인간돼지가 있으면 호루라기, 조금 멀면 사슬 낚아채기, 바짝 붙으면 내려찍기
  handler(dt, t) {
    const g = this.game, H = F.handler;
    this.roarCd = (this.roarCd ?? rand(...H.roar.first)) - dt;
    this.yankCd = (this.yankCd ?? rand(1, 2.5)) - dt;
    const side = this.x < t.x ? -1 : 1;
    const dx = Math.abs(t.x - this.x), dz = Math.abs(t.z - this.z);
    this.face(t);
    leashClaim(this, dt);   // [foevar] 돼지 사냥: 사슬에 묶음
    const held = leashed(this);
    if (held.length) {   // 묶은 돼지가 있으면: 가까이 오거나 오래 끌었으면 호루라기로 풀어 줌, 아니면 천천히 다가오기만
      this.leashHold = (this.leashHold ?? 0) + dt;
      if (this.cool <= 0 && this.onScreen(.5) && (dx < H.leash.releaseDist || this.leashHold > H.leash.hold)) { this.doAttack('eRoar'); this.roarCd = rand(...H.roar.cd); this.cool = rand(...H.cool) * .6; return; }
      this.moveToward(this.inScreen(t.x + side * 2.2, .8), t.z, this.def.speed); return;
    }
    if (this.cool <= 0 && this.roarCd <= 0 && this.onScreen(.5)) {
      const pigs = pigsNear(g, this.x, this.z, H.roar.radius);
      if (pigs.length && pigs.some(p => !(p.enraged > 0))) { this.doAttack('eRoar'); this.roarCd = rand(...H.roar.cd); this.cool = rand(...H.cool) * .6; return; }
    }
    const arms = this.hasArms();
    if (this.cool <= 0 && arms && dz < 0.45 && dx < 1.5 * this.scale) { this.doAttack('eSlam'); this.cool = rand(...H.cool); return; }
    if (this.cool <= 0 && arms && dz < 0.9 && dx > H.sweepRange[0] && dx < H.sweepRange[1]) { this.doAttack('eSweep'); this.cool = rand(...H.cool); return; }
    if (this.cool <= 0 && arms && dz < 0.4 && dx > H.yank.min && dx < H.yank.range && this.yankCd <= 0 && this.onScreen(.8)) {
      this.doAttack('eYank'); this.yankCd = rand(...H.yank.cd); this.cool = rand(...H.cool); return;
    }
    this.moveToward(this.inScreen(t.x + side * 2.2, .8), t.z, this.def.speed);
  },

  // ---------------- 공격 진행 중 특수 처리 (actor.js activeFrame 첫 줄). true = 일반 판정 건너뜀
  foeActive(a, dt) {
    const d = a.def, g = this.game;
    switch (d.foe) {
      case 'flurry':   // 4연속 베기: 칼을 휘두를 때마다 '휙'
        if ((a.tickT ?? 0) - dt <= 0) { g.sfx?.('swing'); a.swings = (a.swings || 0) + 1; }
        return false;
      case 'leap': {   // 뛰어올라 → 공중 동안 판정 없음 → 착지하는 순간 세로 쪼개기
        const end = d.startup + d.active;
        if (!a.launched) {
          a.launched = true;
          const t = this.target, C = F.cannibal.leap;
          const T = 2 * C.vy / 24;   // 체공 시간 (중력 GRAVITY 24)
          const dist = t ? Math.max(0, Math.abs(t.x - this.x) - C.land) : 2.5;
          this.vy = C.vy; this.grounded = false; this.vx = this.facing * Math.min(dist, C.max) / T;
          this.vz = t ? clamp((t.z - this.z) / T, -1.5, 1.5) : 0;
          g.sfx?.('jump'); log(g, 'leap');
          (g.foeShots ??= []).push({ kind: 'mark', owner: this, atk: a, x: this.x + this.vx * T, z: this.z + this.vz * T });   // [foevar] 착지 자리 주황 고리 예고
          g.debris.puff(this.x, this.y + .1, this.z, [0xbdb6a6, 0x9c958a], 6, 1.2, .12, .35, -0.2);
        }
        if (!this.grounded) { a.t = Math.min(a.t, end - .25); return true; }   // 공중: 착지할 때까지 기다림 (다음 프레임에 판정 구간을 넘지 않게 넉넉히 되돌림)
        if (!a.landed) {
          a.landed = true; this.vx = this.vz = 0;
          tryHits(g, this, a);
          g.shake(.22); g.sfx?.('crush');
          g.debris.puff(this.x + this.facing * .8, this.y + .1, this.z, [0xbdb6a6, 0x9c958a, 0x7a6a5a], 14, 2.2, .14, .45, -0.2);
          a.t = end;   // 바로 숨 고르기(후딜)로
        }
        return true;
      }
      case 'hook': case 'yank': {   // 갈고리를 던지고, 날아가 있는 동안(또는 끌어오는 동안) 팔을 뻗은 채 버팀
        if (!a.shot) {
          const H = d.foe === 'hook' ? F.skinner.hook : F.handler.yank, hp = handPos(this);
          a.shot = { kind: d.foe, owner: this, atk: a, H, dir: this.facing, x: hp[0], y: hp[1], z: this.z, dist: 0, phase: 'out', t: 0 };
          (g.foeShots ??= []).push(a.shot);
          g.sfx?.('swing'); log(g, d.foe);
        }
        if (!a.shot.done) a.t = Math.min(a.t, d.startup + d.active - .01);
        return true;
      }
      case 'cleaver':
        if (!a.spawned) {
          a.spawned = true;
          const S = F.skinner.cleaver, hp = handPos(this);
          (g.foeShots ??= []).push({ kind: 'cleaver', owner: this, x: hp[0], y: this.y + 1.35 * this.scale, z: this.z, vx: this.facing * S.speed, vy: 0, spin: 0, life: S.life, hit: new Set() });
          g.sfx?.('swing'); log(g, 'cleaver');
        }
        return true;
      case 'roar':
        if (!a.spawned) { a.spawned = true; roar(this); }
        return true;
      case 'lunge':   // 인간돼지 박치기 도약: 날아오르는 순간만 처리 (앞으로 쭉 나아가며 판정은 보통 dash 처리)
        if (!a.launched) {
          a.launched = true;
          const t = this.target;
          this.vy = F.pig.lunge.vy; this.grounded = false;
          this.vz = t && !this.stampLunge ? clamp((t.z - this.z) / d.active, -2.2, 2.2) : 0;   // [foevar] 일렬 돌격은 줄 z 그대로 (옆으로 비키면 빗나감)
          this.stampLunge = false;
          g.scream?.('squeal', this); log(g, 'lunge');
          g.debris.puff(this.x, this.y + .1, this.z, [0xbdb6a6, 0x9c958a], 6, 1.4, .12, .35, -0.2);
        }
        return false;
    }
    return false;
  },

  // 매달려 있는 인간돼지 갱신 (Enemy.update 맨 앞). true = 아직 매달려 있음 (일반 갱신 건너뜀)
  latchUpdate(dt) {
    const g = this.game, p = this.latchOn, L = F.pig.latch;
    const off = !p || p.dead || this.dead || this.state !== 'latch' || ['down', 'ko', 'getup', 'grab'].includes(p.state) || p.grabbing || p.hidden || p.seated
      || (this.latchT = (this.latchT || 0) + dt) > L.maxT;
    if (off) { unlatch(this, this.state === 'latch' ? 'tired' : null); return false; }
    this.st += dt;
    const side = this.latchSide;
    this.x = p.x + side * L.off.x; this.y = p.y + L.off.y; this.z = p.z + .06 + (side === p.facing ? -.02 : .04);
    this.vx = this.vy = this.vz = 0; this.grounded = false; this.facing = -side;
    this.biteT = (this.biteT ?? L.bite.every * .6) - dt;
    if (this.biteT <= 0) {   // 물어뜯기: 작은 피해 + 피 (주인공은 움찔)
      this.biteT = L.bite.every;
      const ok = applyHit(g, p, { attacker: this, dmg: L.bite.dmg * this.power, knock: 0, dir: -side, zone: 'mid', hitstun: .1, hitstop: .02, shake: .03 });
      if (ok) { log(g, 'bite'); g.bleed(p.x + side * .2, p.y + 1.25, p.z + .15, side, 4); p.addBlood?.('torso', .25); }
      if (ok && p.state === 'hurt' && p.hp > 0) { p.setState('latched'); p.facing = p.latchFace ?? p.facing; p.wriggle = .2; }   // 물려도 비틀거리기만 (움찔 경직 없이 계속 걷고 연타할 수 있게), 바라보던 쪽 유지
    }
    return true;
  },
};

// 지금 목표에게 덤비는(덮치기·박치기 중인) 인간돼지 수 — 인간 적의 공격 차례(game.requestToken)와 따로 셈
export function pigAttackers(g, t, self) {
  let n = 0;
  for (const e of g.enemies) if (e !== self && e.type === 'humanpig' && !e.dead && e.state === 'attack' && e.target === t) n++;
  return n;
}
// ================================================================ [foevar] 2026-12-09 적 패턴 다양화 (기획 docs/plans/factory_foes_variety.md)
// ---- 돼지 사냥: 조련사가 사슬로 묶어 끌고 옴
export const leashed = h => g_pigs(h.game).filter(e => e.leash === h);
const g_pigs = g => g.enemies.filter(e => e.type === 'humanpig' && !e.dead && e.alive);
export function leashClaim(h, dt) {   // 등장 뒤 잠깐 동안 근처 사냥 돼지(e.hunt)를 묶음
  const L = F.handler.leash;
  h.leashClaimT = (h.leashClaimT ?? L.claimT) - dt;
  if (h.leashClaimT <= 0 || !h.hasArms()) return;
  let n = leashed(h).length;
  for (const e of g_pigs(h.game)) {
    if (n >= L.max) break;
    if (!e.hunt || e.leash || e.enraged > 0 || e.latchOn || Math.hypot(e.x - h.x, e.z - h.z) > L.radius) continue;
    e.leash = h; e.leashSlot = n++; e.mad = true; e.madDelay = 0;
    log(h.game, 'leash');
  }
}
function leashTick(e, dt, t) {   // 묶인 돼지: 조련사 앞에서 사슬 끝까지 당기며 버둥 (공격 안 함) / 조련사가 쓰러지면 흩어짐
  const L = F.handler.leash, g = e.game;
  if (e.scatterT > 0) {   // 흩어짐: 주인공 반대쪽으로 우왕좌왕 도망
    e.scatterT -= dt;
    const away = sign(e.x - t.x) || 1;
    e.moveToward(e.inScreen(e.x + away * 3, .6), clamp(e.z + Math.sin(g.time * 7 + e.x) * 1.5, LANE.zMin + .2, LANE.zMax - .2), e.def.speed);
    return true;
  }
  const h = e.leash;
  if (!h) return false;
  if (h.dead || !h.alive || h.remove || !h.hasArms()) {   // 조련사가 쓰러짐 / 팔을 잃음 → 사슬이 풀려 흩어짐
    e.leash = null; e.scatterT = L.scatter; g.scream?.('squeal', e); log(g, 'scatter');
    return true;
  }
  const dir = sign(t.x - h.x) || h.facing, k = e.leashSlot ?? 0;
  const tx = h.x + dir * (L.len * .85 - (k % 2) * .35), tz = clamp(h.z + ((k % 3) - 1) * .7, LANE.zMin + .2, LANE.zMax - .2);
  e.face(t);
  e.moveToward(tx, tz, e.def.speed * .9);
  const d = Math.hypot(e.x - h.x, e.z - h.z);
  if (d > L.len + .3) { const u = (L.len + .3) / d; e.x = h.x + (e.x - h.x) * u; e.z = h.z + (e.z - h.z) * u; }   // 사슬 끝에서 걸림
  e.spasm = Math.max(e.spasm ?? 0, .9);
  if (Math.random() < dt * .8) g.scream?.('squeal', e);
  return true;
}
// ---- 협공 ②: 호루라기 일렬 돌격
function stampede(h) {
  const g = h.game, S = F.pig.stampede, p = g.player;
  if (!p?.alive) return;
  const pigs = pigsNear(g, h.x, h.z, F.handler.roar.radius).filter(e => !e.latchOn && !e.stamp && e.grounded);
  if (pigs.length < S.min || Math.random() > S.chance) return;
  const side = sign(pigs.reduce((m, e) => m + e.x, 0) / pigs.length - p.x) || -p.facing;
  pigs.sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x));
  const line = { side, z: p.z, t: 0, n: 0 };
  pigs.slice(0, S.max).forEach((e, i) => { e.stamp = { line, i }; e.eatOn = null; e.eatT = null; e.eating = false; line.n++; });
  log(g, 'stampede');
}
function stampTick(e, dt, t) {
  const st = e.stamp;
  if (!st) return false;
  const S = F.pig.stampede, g = e.game, ln = st.line, p = g.player;
  if (st.lastT !== g.time) { if (ln.lastT !== g.time) { ln.lastT = g.time; ln.t += dt; } st.lastT = g.time; }
  const go = S.form + S.paw + st.i * S.gap;
  if (!p?.alive || ln.t > go + S.run + .5) { e.stamp = null; return false; }
  if (ln.t < S.form) {   // 줄 서기: 주인공 한쪽에 같은 z로 (줄 z는 주인공을 따라감)
    ln.z = clamp(p.z, LANE.zMin + .3, LANE.zMax - .3);
    e.moveToward(e.inScreen(p.x + ln.side * (S.dist + st.i * S.space), .5), ln.z, e.def.speed * 1.3);
    e.facing = -ln.side; return true;
  }
  if (ln.t < go) {   // 땅 긁기 (줄 z 고정 = 예고): 제자리에서 부들부들
    e.vx *= .7; e.vz = (ln.z - e.z) * 4; e.facing = -ln.side; e.spasm = 1;
    if (Math.random() < dt * 6) g.debris.puff(e.x - e.facing * .3, e.y + .05, e.z, [0xbdb6a6, 0x9c958a], 1, .7, .1, .3, -0.2);
    if (!st.pawLog) { st.pawLog = true; if (st.i === 0) log(g, 'stampPaw'); }
    return true;
  }
  // 질주: 줄 z 그대로 주인공 쪽으로 → 앞에서 박치기 도약
  e.facing = -ln.side; e.vx = -ln.side * S.speed; e.vz = (ln.z - e.z) * 4; e.wantMove = true;
  const dx = (p.x - e.x) * -ln.side;   // 주인공까지 남은 거리 (지나가면 음수)
  if (dx < S.reach && dx > -.2 && e.grounded) {
    e.stamp = null;
    if (Math.abs(p.z - e.z) < .9) { e.stampLunge = true; e.doAttack('eLunge'); e.stampAtk = e.attack; e.cool = rand(...F.pig.cool); }
    log(g, 'stampRun');
    return true;
  }
  if (dx < -1.2 || g.floorAt(e.x - ln.side * 1.2, e.z) < -90) { e.stamp = null; return false; }
  return true;
}
// ---- 협공 ①: 갈고리·사슬에 끌려온 주인공에게 근처 도살꾼이 달려듦
function comboCall(g, v) {
  const C = F.cannibal.combo;
  let best = null, bd = C.radius;
  for (const e of g.enemies) {
    if (e.type !== 'cannibal' || e.dead || !e.alive || !e.weapon || !e.hasArms() || e.comboRush > 0) continue;   // 공격 중이면 그 공격이 끝나고 바로 달려듦
    const d = Math.hypot(e.x - v.x, e.z - v.z); if (d < bd) { bd = d; best = e; }
  }
  if (!best) { log(g, 'comboNone'); return; }
  best.comboRush = C.time; best.cool = 0; best.target = v;
  log(g, 'comboRush');
}
// ---- 시체 뜯어먹기: 죽은 몸은 0.5초쯤 뒤 부위 조각(gibs.js)으로 흩어지므로, 바닥에 놓인 살덩이 조각(머리·팔다리·몸통)을 뜯어먹음
const corpseOk = (g, c) => c.rest && !c.impaled && !c.thrown && g.gibs.list.includes(c);
function stopEat(e) { e.eatOn = null; e.eatT = null; e.eating = false; e.eatApp = 0; }
function eatTick(e, dt, t) {
  const E = F.pig.eat, g = e.game;
  if (e.eatOn) {
    const c = e.eatOn, cx = c.pos[0], cz = c.pos[2];
    if (!corpseOk(g, c) || e.enraged > 0 || e.leash || e.stamp) { stopEat(e); return false; }
    const side = sign(e.x - cx) || 1, tx = cx + side * .7;
    if (e.eatT == null) {   // 조각 옆으로 감
      e.eatApp = (e.eatApp ?? 0) + dt;
      if (Math.abs(tx - e.x) < .3 && Math.abs(cz - e.z) < .35) { e.eatT = rand(...E.time); log(g, 'eat'); g.scream?.('squeal', e); }
      else if (e.eatApp > 2.5) { stopEat(e); return false; }
      else { e.moveToward(tx, cz, e.def.speed * .8); return true; }
    }
    e.eatT -= dt; e.vx = e.vz = 0; e.facing = sign(cx - e.x) || e.facing; e.eating = true;   // 뜯어먹는 중 (자세는 actor.js crawlPose idle)
    if (Math.random() < dt * 4) g.bleed(cx + side * .1, c.pos[1] + .1, cz + .1, side, 2);
    if (Math.random() < dt * 1.5) g.sfx?.('crush', .22);
    if (Math.random() < dt * 3) g.debris.puff(cx, c.pos[1] + .05, cz, [0x7a1010, 0x5a0808], 1, .5, .06, .25, -0.2);
    if (Math.hypot(t.x - e.x, t.z - e.z) < E.wake && Math.random() < dt * E.wakeP) { stopEat(e); e.spasm = F.pig.spasm.spike; g.scream?.('squeal', e); return false; }   // 가까이 오면 먹다 말고 덤빔
    if (e.eatT <= 0) stopEat(e);
    return true;
  }
  e.eatCd = (e.eatCd ?? rand(...E.first)) - dt;
  if (e.eatCd > 0 || e.enraged > 0 || e.burstT > 0 || !e.grounded) return false;
  let best = null, bd = E.look;
  for (const c of g.gibs.list) {
    if (!corpseOk(g, c) || g.enemies.some(o => o.eatOn === c) || Math.abs(c.pos[1] - e.y) > .8) continue;
    const d = Math.hypot(c.pos[0] - e.x, c.pos[2] - e.z); if (d < bd) { bd = d; best = c; }
  }
  if (!best || g_pigs(g).filter(o => o.eatOn).length >= E.maxEaters) { e.eatCd = rand(...E.retry); return false; }   // 먹을 조각이 없거나 자리가 다 참: 잠깐 뒤 다시 봄
  e.eatCd = rand(...E.cd);
  if (Math.random() > E.chance) return false;
  e.eatOn = best; e.eatT = null; e.eatApp = 0;
  return true;
}
// 먹는 돼지가 맞음 (combat.js applyHit) → 주인공 편이면 골드
export function eatHit(g, v, h) {
  if (!v.eatOn) return;
  const ate = v.eating; stopEat(v);
  if (ate && h.attacker?.team === 'hero') { g.goreBonus(v, 'pigFeast'); log(g, 'feastHit'); }
}

// 웨이브 생성 간격 (game.updateZones — 인간돼지는 우르르)
export const pigSpawnGap = () => F.pig.spawnGap;
// 싸우는 동안 화면 끝에서 인간돼지가 조금씩 더 기어 나옴 (game.updateZones, 살아 있는 적이 있을 때 매 프레임). 웨이브마다 perWave[난이도 단계]마리
export function pigTrickle(g, L, dt, any = false) {   // any: 육포 공장이 아닌 판에서도 (테스트)
  if ((!g.stage.factory && !any) || !L.zone || L.zone.boss || L.wave < 0) return;
  const T = F.pig.trickle;
  if (L.trW !== L.wave) { L.trW = L.wave; L.trLeft = Math.round((T.perWave[L.zone.tier ?? 0] ?? T.perWave[0]) * (T.themeMul?.[L.theme] ?? 1)); L.trT = T.first; }   // [foevar] 테마 웨이브별 배율
  if (L.trLeft <= 0 || (L.trT -= dt) > 0) return;
  L.trT = rand(...T.every);
  if (g.enemies.filter(e => e.type === 'humanpig' && !e.dead).length >= T.maxAlive) return;
  const e = g.spawnEnemy('humanpig', Math.random() < .5 ? -1 : 1);
  e.mad = true; e.madDelay = 0; e.trickle = true; e.spasm = F.pig.spasm.spike;
  L.trLeft--; log(g, 'trickle');
}

// 매달린 인간돼지 목록 (죽었거나 떨어진 것은 뺌)
export function latchers(p) {
  if (!p.latchers?.length) return [];
  p.latchers = p.latchers.filter(e => e.latchOn === p && !e.dead && !e.remove);
  return p.latchers;
}

// eLatch가 주인공에게 닿음 → 매달림 시작
function latchOnto(e, p) {
  const g = e.game, L = F.pig.latch, list = latchers(p);
  if (list.length >= L.max || list.includes(e) || e.dead || e.state === 'hurt' || e.state === 'down') return;
  let side = sign(e.x - p.x) || -p.facing;
  if (list.some(o => o.latchSide === side)) side = -side;   // 같은 쪽에 이미 있으면 반대쪽에
  e.interrupt();
  e.latchOn = p; e.latchSide = side; e.latchT = 0; e.biteT = L.bite.every * .5;
  e.setState('latch');
  p.latchers = [...list, e]; p.latchMash = 0; p.latchFace ??= p.facing;
  g.scream?.('squeal', e, true);
  g.texts.add(p.x, p.y + 2.45, p.z, '매달림! 연타로 털어내기', 'hurt');
  log(g, 'latch');
}

// 매달림 풀림. how: 'shake'(털려 날아감) / 'rip'(뜯어내 잡힘) / 'tired'(스스로 떨어짐) / null(맞아서 떨어짐 등)
function unlatch(e, how) {
  const p = e.latchOn;
  e.latchOn = null;
  if (p) { p.latchers = (p.latchers || []).filter(o => o !== e); if (!p.latchers.length) { p.latchMash = 0; p.latchFace = null; } }
  if (how === 'tired' && !e.dead) { e.setState('idle'); e.vx = e.latchSide * 2.5; e.vy = 3; e.cool = .8; }
}

// 털어내기: 매달린 돼지를 모두 날려 보냄 (넘어뜨림 + 피해)
function shakeOff(p) {
  const g = p.game, S = F.pig.latch.shake;
  for (const e of [...latchers(p)]) {
    const side = e.latchSide;
    unlatch(e, 'shake');
    e.setState('idle');
    applyHit(g, e, { attacker: p, dmg: S.dmg * p.power, knock: S.knock, dir: side, zone: 'mid', knockdown: true, launch: S.up, hitstop: .06, shake: .12 });
  }
  p.latchMash = 0; p.latchFace = null;
  p.invuln = Math.max(p.invuln, .35);
  g.sfx?.('heavy'); g.kiai?.('big');
  g.debris.puff(p.x, p.y + .8, p.z, [0xd8d0c0, 0xb8b0a0], 10, 2, .12, .35, -0.2);
  log(g, 'shake');
}

// 주인공 쪽 매달림 처리 (player.js update에서 updateCommon 앞). 매달린 동안 true = 일반 조작 건너뜀
//  느리게 걸을 수 있음, 점프·대쉬·공격 불가. 공격 키 연타 = 털어내기, L = 한 마리 뜯어내 번쩍 들기
export function heroLatch(p, dt, inp) {
  const list = latchers(p);
  if (!list.length) { if (p.state === 'latched') p.setState('idle'); return false; }
  const g = p.game, L = F.pig.latch;
  p.mashDecayT = (p.mashDecayT ?? L.mashDecay) - dt;
  if (p.mashDecayT <= 0) { p.mashDecayT = L.mashDecay; p.latchMash = Math.max(0, (p.latchMash || 0) - 1); }
  if (inp.pressed('KeyJ')) {   // 연타: 몸을 흔들어 털어냄
    p.latchMash = (p.latchMash || 0) + 1; p.mashDecayT = L.mashDecay; p.buffer = 0;
    p.wriggle = .14;
    if (p.latchMash >= L.mash + L.mashPer * (list.length - 1)) { shakeOff(p); p.setState('idle'); return true; }
  }
  if (!['idle', 'walk', 'latched'].includes(p.state)) return false;   // 움찔(hurt) 중엔 일반 처리 (연타 수는 위에서 셈)
  if (L.ripGrab && inp.pressed('KeyL')) {   // 한 마리를 뜯어내 그대로 머리 위로 번쩍
    const e = list.reduce((b, o) => (o.latchSide === p.facing ? o : b), list[0]);
    unlatch(e, 'rip'); e.setState('idle'); e.y = p.y;
    g.startGrab(p, e); log(g, 'rip');
    for (const o of latchers(p)) { o.latchOn = null; o.setState('idle'); o.vy = 3; o.vx = o.latchSide * 2; }   // 나머지도 놀라 떨어짐
    p.latchers = []; p.latchMash = 0; p.latchFace = null;
    return true;
  }
  const mx = inp.axisX(), mz = inp.axisZ();
  p.vx = mx * p.spd * L.slow; p.vz = mz * p.zspd * L.slow;
  if (mx) { p.facing = mx > 0 ? 1 : -1; p.latchFace = p.facing; }
  if (mx || mz) p.walkPhase += dt * 6;
  p.wriggle = Math.max(0, (p.wriggle || 0) - dt);
  if (p.state !== 'latched') p.setState('latched');
  p.buffer = 0; p.jumpBuf = 0;
  return true;
}

// 조련사 호루라기: 근처 인간돼지가 광분 (빠르고 바로 덮침, 붉게 깜빡이며 콧김)
function roar(h) {
  const g = h.game, R = F.handler.roar;
  g.scream?.('roar', h, true); g.sfx?.('alarm'); g.shake(.12);
  g.texts.add(h.x, h.y + 2.6 * h.scale, h.z, '휘이익—!', 'hurt');
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.debris.puff(h.x + Math.cos(a) * 1.2, h.y + .2, h.z + Math.sin(a) * .8, [0xd8d0c0, 0xb8b0a0], 1, 2, .14, .4, -0.1); }
  let n = 0;
  for (const e of pigsNear(g, h.x, h.z, R.radius)) {
    e.enraged = F.pig.rage.time; e.mad = true; e.madDelay = rand(0, .25); e.cool = Math.min(e.cool, .15); n++;
    if (Math.random() < .6) g.scream?.('squeal', e);
  }
  log(g, 'roar'); g.foeLog.enraged = (g.foeLog.enraged || 0) + n;
  for (const e of leashed(h)) e.leash = null;   // [foevar] 사냥 돼지 풀어 줌
  stampede(h);                                  // [foevar] 협공 ②
}

// Enemy.update 앞에서 매 프레임: 광분 시간 줄이기 + 콧김
export function foeTick(e, dt) {
  if (e.type === 'humanpig') {   // 경련 세기: 미쳐 날뛰는 동안 기본 떨림, 맞으면 확 튐 → 천천히 가라앉음 (actor.js crawlPose)
    const S = F.pig.spasm;
    if (e.state === 'hurt') e.spasm = S.spike;
    e.spasm = Math.max(e.mad ? S.twitch : 0, (e.spasm ?? 0) - dt * S.decay);
  }
  if (e.enraged > 0) {
    e.enraged -= dt;
    if (Math.random() < dt * 9) e.game.debris.puff(e.x + e.facing * .6, e.y + .45, e.z, [0xffffff, 0xe6e6e6], 1, .6, .08, .4, -0.8);
  }
}

// 적이 공격을 맞힘 (Enemy.onHitLanded) — 매달리기 시작, 횟수 기록
export function foeOnHit(e, v, d) {
  const g = e.game;
  if (d.foe === 'latch' && v === g.player) latchOnto(e, v);
  if (d.foe) log(g, d.foe + 'Hit');
  if (e.stampAtk && e.attack === e.stampAtk) log(g, 'stampHit');   // [foevar] 일렬 돌격이 맞힘
}

// ================================================================ 갈고리·사슬·식칼 (game.update에서 매 프레임)
const heroTargets = (g) => g.actors.filter(a => a.team === 'hero' && a.alive && !a.hidden && !['down', 'getup', 'ko'].includes(a.state) && a.invuln <= 0);
export function updateFoeShots(g, dt) {
  if (!g.foeShots?.length) return;
  for (const s of g.foeShots) {
    if (s.kind === 'cleaver') { updateCleaver(g, s, dt); continue; }
    if (s.kind === 'mark') { if (s.owner.dead || s.owner.attack !== s.atk || s.atk.landed) s.dead = true; continue; }   // [foevar] 도약 착지 예고: 착지하면 사라짐
    const o = s.owner, H = s.H, hp = handPos(o);
    s.t += dt;
    const ownerOk = !o.dead && !o.remove && o.state === 'attack' && o.attack === s.atk && g.actors.includes(o);
    if (s.phase === 'out') {
      s.dist += H.speed * dt; s.z = o.z;
      s.x = hp[0] + s.dir * s.dist; s.y = hp[1];
      if (!ownerOk) { s.phase = 'back'; continue; }
      for (const v of heroTargets(g)) {
        if (Math.abs(v.x - s.x) > .3 + v.radius || Math.abs(v.z - s.z) > .45 || s.y < v.y || s.y > v.y + 2.1 * v.scale) continue;
        const ok = applyHit(g, v, { attacker: o, dmg: H.dmg * o.power, knock: 0, dir: s.dir, zone: 'mid', mode: 'cut', sever: 0, hitstun: 9, hitstop: .07, shake: .1 });
        if (!ok || v.state !== 'hurt') continue;
        s.phase = 'pull'; s.victim = v; s.t = 0;
        g.sfx?.('clang'); g.bleed(v.x, v.y + 1.2, v.z + .15, -s.dir, 6);
        g.texts.add(v.x, v.y + 2.4, v.z, '걸림!', 'hurt');
        log(g, s.kind + 'Hit');
        break;
      }
      if (s.phase === 'out' && (s.dist >= H.range || g.wallAt(s.x, s.z, o.y + .5))) s.phase = 'back';
    } else if (s.phase === 'pull') {
      const v = s.victim, tx = o.x + s.dir * (0.95 * o.scale);
      const lost = !ownerOk || v.dead || v.state !== 'hurt' || s.t > 1.3;
      if (!lost) {
        const step = Math.min(Math.abs(tx - v.x), H.pull * dt) * sign(tx - v.x);
        const nx = v.x + step, fl = g.floorAt(nx, v.z);
        const blocked = g.wallAt(nx, v.z, v.y) || fl < -90;
        if (!blocked) v.x = nx;
        v.z += (o.z - v.z) * Math.min(1, dt * 6); v.vx = v.vz = 0;
        s.x = v.x - s.dir * .1; s.y = v.y + 1.2 * v.scale; s.z = v.z;
        if (Math.random() < dt * 20) g.debris.puff(v.x, v.y + .05, v.z, [0xbdb6a6, 0x9c958a], 1, .8, .1, .3, -0.1);
        if (Math.abs(tx - v.x) < .12 || blocked) {   // 다 끌어옴 → 짧은 경직 + 바로 후속타
          v.hitstun = v.st + H.stunAfter;
          s.phase = 'back'; s.dist = Math.abs(s.x - hp[0]);
          log(g, s.kind + 'Pull');
          comboCall(g, v);   // [foevar] 협공 ①
          const follow = s.kind === 'hook' ? 'eCleave' : 'eSlam';
          o.interrupt(); o.facing = sign(v.x - o.x) || o.facing; o.doAttack(follow); o.cool = Math.max(o.cool, .6);
          s.done = true;
          continue;
        }
      } else {
        if (v.state === 'hurt' && !v.dead) v.hitstun = v.st + .15;
        s.phase = 'back'; s.dist = Math.abs(s.x - hp[0]);
      }
    } else if (s.phase === 'back') {   // 감아 들임
      s.dist -= H.back * dt; s.z += (o.z - s.z) * Math.min(1, dt * 8);
      s.x = hp[0] + s.dir * Math.max(0, s.dist); s.y = hp[1];
      if (s.dist <= 0 || o.dead || o.remove) { s.dead = true; s.done = true; if (o.attack === s.atk) o.attack.t = Math.max(o.attack.t, o.attack.def.startup + o.attack.def.active); }
    }
  }
  g.foeShots = g.foeShots.filter(s => !s.dead);
}

function updateCleaver(g, s, dt) {
  const S = F.skinner.cleaver;
  s.life -= dt; s.spin += dt * 22;
  if (s.life < 0) s.vy -= 20 * dt;   // 힘이 빠지면 떨어짐
  s.x += s.vx * dt; s.y += s.vy * dt;
  for (const a of g.actors) {
    if (a === s.owner || s.hit.has(a) || !a.alive || a.hidden || ['down', 'getup', 'ko'].includes(a.state)) continue;
    if (a.latchOn) continue;
    if (Math.abs(a.x - s.x) > .3 + a.radius || Math.abs(a.z - s.z) > .42 || s.y < a.y - .1 || s.y > a.y + 2 * a.scale) continue;
    const hero = a.team === 'hero';
    const ok = applyHit(g, a, { attacker: s.owner, dmg: (hero ? S.dmg : S.enemyDmg) * (s.owner.power ?? 1), knock: 2.2, dir: sign(s.vx), zone: hero ? 'mid' : 'arms', mode: 'cut', sever: S.sever, hitstun: .3, hitstop: .06, shake: .08, weaponHit: true, strong: !hero });
    if (!ok) continue;
    s.hit.add(a);
    g.bleed(a.x, a.y + 1.1 * a.scale, a.z + .2, sign(s.vx), 8);
    log(g, hero ? 'cleaverHit' : 'cleaverFF');
    s.dead = true; break;
  }
  if (!s.dead && (s.y <= g.floorAt(s.x, s.z) + .05 || g.wallAt(s.x, s.z, s.y - .3) || Math.abs(s.x - g.camX) > g.viewHalf + 4)) s.dead = true;
  if (s.dead) {
    const fl = g.floorAt(s.x, s.z);
    if (!g.run?.lab && fl > -90 && Math.random() < S.drop) g.items.push(new Item('weapon', 'cleaver', s.x, s.z, { y: Math.max(fl + .3, s.y), vy: 2, vx: -sign(s.vx) * 1.2, dur: 4 }));
    else { mat4.identity(M); mat4.translate(M, s.x, Math.max(.1, s.y), s.z); g.debris.burst(getModel(g.r, 'w_cleaver').voxels, M, { frac: .5, size: .08, spread: 1.5 }); }
    g.sfx?.('clang');
  }
}

// 사슬 고리·갈고리를 인스턴스 큐브로 (game.render — 채찍·체인 줄과 같은 버퍼)
const LINK = [[.6, .64, .67], [.36, .39, .42]], HOOK = [.55, .57, .6], RED = [.55, .08, .09], MARK = [1, .5, .06], MARK2 = [1, .92, .35];
export function fillFoeShots(g, buf, n, cap) {
  const put = (x, y, z, size, c) => { if (n >= cap) return; const o = n * 7; buf[o] = x; buf[o + 1] = y; buf[o + 2] = z; buf[o + 3] = size; buf[o + 4] = c[0]; buf[o + 5] = c[1]; buf[o + 6] = c[2]; n++; };
  const chain = (x0, y0, z0, x1, y1, z1, sag = 0, size = .07) => {
    const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0), m = Math.max(2, Math.ceil(len / .11));
    for (let i = 1; i <= m; i++) { const u = i / m; put(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u - Math.sin(u * Math.PI) * sag, z0 + (z1 - z0) * u, size, LINK[i % 2]); }
  };
  for (const s of g.foeShots ?? []) {
    if (s.kind === 'cleaver') continue;
    if (s.kind === 'mark') {   // [foevar] 도약 착지 자리: 바닥에 깜빡이는 주황 고리 (폭탄 예고 고리와 같은 말씨 — bomber.js)
      const M2 = F.cannibal.mark, fl = g.floorAt(s.x, s.z), y = (fl > -90 ? fl : s.owner.groundY ?? 0) + .04, on = Math.sin(g.time * 22) > 0, k = M2.glow * (on ? 1 : .5);
      const m = Math.ceil(Math.PI * 2 * M2.r / .2);
      for (let i = 0; i < m; i++) { const an = i / m * Math.PI * 2, c = i % 4 ? MARK : MARK2; put(s.x + Math.cos(an) * M2.r, y, s.z + Math.sin(an) * M2.r * .7, M2.size, [c[0] * k, c[1] * k, c[2] * k]); }
      continue;
    }
    const hp = handPos(s.owner);
    chain(hp[0], hp[1], hp[2], s.x, s.y, s.z, s.phase === 'back' ? .15 : .04);
    // 갈고리 끝: J자 쇠갈고리 (+ 피 한 방울)
    const d = s.dir;
    put(s.x + d * .08, s.y, s.z, .1, HOOK); put(s.x + d * .16, s.y - .08, s.z, .09, HOOK); put(s.x + d * .14, s.y - .17, s.z, .09, HOOK); put(s.x + d * .06, s.y - .2, s.z, .08, HOOK); put(s.x + d * .02, s.y - .14, s.z, .06, RED);
  }
  // [foevar] 돼지 사냥: 조련사 손에서 묶인 돼지 목까지 사슬
  for (const e of g.enemies) {
    if (e.type !== 'humanpig' || !e.leash || e.dead || e.hidden) continue;
    const hp = handPos(e.leash);
    chain(hp[0], hp[1], hp[2], e.x + e.facing * .45, e.y + .55, e.z, .12, .06);
  }
  // 조련사 휩쓸기 사슬: 예고 동안 머리 위로 빙빙 → 휩쓸 때 허리 높이로 넓게 쓸고 지나감 → 바닥에 끌며 감아 들임
  for (const e of g.enemies) {
    const a = e.attack;
    if (!a || a.def.foe !== 'sweep' || e.dead || e.hidden) continue;
    const d = a.def, hp = handPos(e), L = F.handler.sweepLen * e.scale / 1.2, t = g.time;
    if (a.t < d.startup) {
      // 손 위에서 사슬이 크게 원을 그리며 돎 (끝으로 갈수록 바깥으로 벌어지는 꼬리 + 끝의 쇠뭉치)
      const r = Math.min(1.25, .35 + a.t * 1.8) * e.scale, cx = hp[0], cy = hp[1] + .05 * e.scale, cz = e.z, th = t * 14 * e.facing;
      const m = 16; let lx = cx, ly = cy, lz = cz;
      for (let i = 1; i <= m; i++) { const u = i / m, an = th - (1 - u) * 2.4, rr = r * u; lx = cx + Math.cos(an) * rr; ly = cy + Math.sin(u * 3) * .04; lz = cz + Math.sin(an) * rr * .75; put(lx, ly, lz, .11, LINK[i % 2]); }
      put(lx, ly, lz, .2, HOOK);
    } else {
      const u = Math.min(1, (a.t - d.startup) / d.active), rec = a.t > d.startup + d.active;
      const ph = rec ? 1 : u, ang = -1.15 + 2.3 * ph;   // 뒤쪽(-z)에서 앞쪽(+z)으로 쓸어 옴
      const k = rec ? Math.max(0, 1 - (a.t - d.startup - d.active) / d.recovery) : 1, len = L * k;
      const tx = hp[0] + e.facing * Math.cos(ang) * len, tz = e.z + Math.sin(ang) * len * .55, ty = rec ? e.y + .08 : e.y + .65 * e.scale;
      if (len > .2) chain(hp[0], hp[1], hp[2], tx, ty, tz, rec ? .05 : .12, .08);
      if (!rec && Math.random() < .5) g.debris.sparks(tx, ty, tz, 0xfff3c0, 2, 2);
    }
  }
  return n;
}

// 날아가는 식칼 그리기 (game.render)
export function drawFoeShots(g, r) {
  for (const s of g.foeShots ?? []) {
    if (s.kind !== 'cleaver') continue;
    mat4.identity(M); mat4.translate(M, s.x, s.y, s.z); mat4.rotateZ(M, -s.spin * sign(s.vx)); mat4.translate(M, -.3, 0, 0);
    r.drawMesh(getModel(r, 'w_cleaver').mesh, M);
  }
}

// 매달린 돼지는 밀어내기(game.separate)에서 뺌
export const latchedSkip = a => !!a.latchOn;
// 무기방 V 키: 공장 적 소환 순환
export const LAB_FOE_SETS = [
  { name: '인간돼지 무리', list: ['humanpig', 'humanpig', 'humanpig', 'humanpig'] },
  { name: '도살꾼', list: ['cannibal'] },
  { name: '해체꾼', list: ['skinner'] },
  { name: '조련사 + 인간돼지', list: ['handler', 'humanpig', 'humanpig', 'humanpig'] },
  { name: '섞인 무리', list: ['handler', 'cannibal', 'skinner', 'humanpig', 'humanpig'] },
  // [foevar] 2026-12-09 테마 웨이브·협공·시체 먹기
  { name: '돼지 사냥 — 사슬에 묶인 돼지 → 호루라기 일렬 돌격', list: ['handler', 'humanpig', 'humanpig', 'humanpig', 'humanpig', 'humanpig'], hunt: true, theme: 'hunt' },
  { name: '도살 반 — 도약 내려찍기(주황 고리)', list: ['cannibal', 'cannibal', 'cannibal', 'humanpig', 'humanpig'], theme: 'butcher' },
  { name: '갈고리 매복 — 끌려오면 도살꾼이 달려듦', list: ['skinner', 'skinner', 'cannibal', 'humanpig', 'humanpig'], theme: 'ambush' },
  { name: '매달린 돼지 + 도살꾼 도약', list: ['humanpig', 'humanpig', 'humanpig', 'cannibal', 'cannibal'] },
  { name: '떼거리 — 냄새 맡다 일제히 고개를 홱 (작전 연기)', list: ['humanpig', 'humanpig', 'humanpig', 'humanpig', 'humanpig', 'humanpig'], theme: 'horde' },   // [foeshow]
  { name: '잡탕 — 조련사 지휘 (작전 연기)', list: ['handler', 'cannibal', 'skinner', 'humanpig', 'humanpig', 'humanpig'], theme: 'stew' },
  { name: '시체 뜯어먹는 돼지 (때리면 골드)', list: ['humanpig', 'humanpig', 'humanpig'], corpses: ['grunt', 'grunt', 'cannibal'] },
];
export function labSpawnFoes(g) {
  const L = g.lab; if (!L) return null;
  const i = L.foeSet = ((L.foeSet ?? -1) + 1) % LAB_FOE_SETS.length, set = LAB_FOE_SETS[i], p = g.player;
  for (const e of g.enemies) if (!e.dead) { e.dead = true; e.remove = true; g.releaseToken(e); }
  L.attack = true;
  (set.corpses ?? []).forEach((type, k) => {   // [foevar] 시체를 미리 깔아 둠 (돼지가 뜯어먹게)
    const e = g.spawnEnemy(type, 1);
    e.x = p.x + 2.5 + k * 1.6; e.z = clamp(p.z + (k % 2 ? .7 : -.5), LANE.zMin + .3, LANE.zMax - .3);
    const fy = g.floorAt(e.x, e.z); if (fy > -90) { e.y = fy; e.groundY = fy; }
    applyHit(g, e, { attacker: p, dmg: e.hp + 1, knock: .5, dir: 1, zone: 'mid', hitstop: 0, shake: 0 });   // 큰 피해는 몸이 산산조각 나서 시체가 안 남음
  });
  if (set.theme && showOn(g)) { labEntry(g, set.list, set.theme); g.banner(`무기방: ${set.name} (V — 다음 묶음 · Shift+V 작전 연기 끄기)`, 1.6); return set.name; }   // [foeshow] 실제 웨이브처럼 화면 끝에서 등장
  set.list.forEach((type, k) => {
    const side = set.hunt ? 1 : k % 2 ? -1 : 1, e = g.spawnEnemy(type, side);
    e.x = p.x + side * (set.hunt ? 8 + (k ? .8 + (k % 2) * .5 : 0) : set.corpses ? 7 + k * .8 : 5 + k * .7); e.z = clamp(p.z + (k % 3 - 1) * .8, LANE.zMin + .3, LANE.zMax - .3);
    const fy = g.floorAt(e.x, e.z); if (fy > -90) { e.y = fy; e.groundY = fy; }
    e.facing = -side;
    if (set.hunt) e.hunt = true;
    if (set.corpses && type === 'humanpig') e.eatCd = .3 + k * .4;   // 바로 시체 쪽으로
  });
  g.banner(`무기방: ${set.name} (V — 다음 묶음)`, 1.6);
  return set.name;
}
