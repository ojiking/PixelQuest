// [scorpmate] 동료 전갈 로봇 (2026-12-04 사용자: '이 스테이지에서 전갈을 타면 이후 전갈을 획득할수 있다' · '동료 로봇 대신 데리고 다닐수 있음'
//   · '전갈 독자적으로 전투도 하고 타고 조종할수도 있다')
//  ① 해금: 빈 전갈(robotpark_foes.js)에 처음 올라타면 meta.unlocks.scorpionMate 저장 (main.js 훅 onScorpUnlock) + 작은 노란 글씨
//  ② 아지트 '펄리수 업그레이드' 창에서 동료를 펄리수 / 전갈 로봇 중 고름 (meta.mate, 기본 펄리수) → 판 시작 때 g.bot = ScorpMate
//  ③ 혼자 따라다니며 싸움: 꼬리 휘두르기(적만 맞음) → 맞은 적은 lowerBreak(하반신 파괴, 골드 '두 동강')
//     옆에서 L = 올라타 조종 (robotpark_foes.js 탑승 코드 그대로: 이동 = 전갈, J = 꼬리, L = 내리기) → 내리면 다시 동료
//     쓰러지면 펄리수와 같은 규칙: 자가 수리(koTime초) 뒤 체력 koReviveRatio로 복귀 — 영구히 사라지지 않음
//  펄리수 전용(말풍선 대사·구조 프로토콜·방패형 도발·캐딜락 뒷좌석)은 전갈일 때 조용히 건너뜀 (game.say · meta.computeStats · startBonus)
//  수치 config.js SCORP_MATE · ATTACKS.scTailMate, 무기방 Z = 동료 바꾸기 · Shift+Z = 해금 초기화, 테스트 tools/tests/scorpion_mate.js
import { Companion } from './companion.js';
import { SCORP_MATE as SM, LANE, ONSCREEN } from './config.js';
import { clamp, rand } from './math.js';
import { rideUpdate, tailActive, rpPose, quietDismount } from './robotpark_foes.js';

export class ScorpMate extends Companion {
  constructor(game, stats) {
    super(game, { ...stats, model: SM.model, scale: SM.scale, maxHp: SM.hp, power: SM.power, speed: SM.speed, speedMul: 1, blade: false, dmgTaken: SM.dmgTaken, bash: false, spin: false });
    this.scorpMate = true;   // 펄리수 대신 데리고 다니는 전갈 (game.say 등이 확인)
    this.rpMate = true;      // robotpark_foes.js 탑승 코드가 확인 (빈 전갈로 바뀌지 않음 · 탈취 골드 없음)
    this.rpStolen = true;
    this.radius = SM.radius * SM.scale;
    this.koTime = SM.koTime;
    this.tailCd = SM.first;
    this.getupInvuln = 1;
    this.poise = SM.poise;   // 꼬리를 휘두르는 동안 작은 공격엔 안 끊김
  }

  update(dt) {
    const g = this.game;
    if (this.rpRidden) {   // 주인공이 탐: 탑승 코드가 움직임 (J 꼬리 · L 내리기는 Player 쪽)
      if (this.state === 'ko') { quietDismount(g, this.rpRidden); } else { rideUpdate(this, dt); return; }
    }
    this.physics(dt);
    if (this.state === 'ko') {   // 펄리수와 같은 자가 수리 (말풍선은 없음 — 불꽃만)
      this.koT -= dt;
      if (Math.random() < dt * 3) g.debris.sparks(this.x, this.y + .5, this.z + .1, 0xffd27a, 2, 2);
      if (this.koT <= 0) {
        this.hp = Math.round(this.maxHp * SM.koReviveRatio);
        this.setState('getup');
        g.debris.sparks(this.x, this.y + .8, this.z + .1, 0x9fe8ff, 14, 3);
        g.texts.add(this.x, this.y + 1.8, this.z, '전갈 수리 완료', 'item');
      }
      this.pose(dt); return;
    }
    if (this.state === 'repair') { this.setState('idle'); }   // 구조 프로토콜은 펄리수 전용 (전갈은 쓰지 않음)
    if (this.updateCommon(dt)) { this.pose(dt); return; }
    if (this.state === 'attack') { this.updateAttack(dt); this.pose(dt); return; }

    this.tailCd -= dt; this.think -= dt;
    const p = g.player;
    if (!this.grounded) { this.state = 'jump'; this.pose(dt); return; }
    // 너무 멀어지면 (틈 건너편 등) 주인공 곁으로 뛰어 돌아옴 — 펄리수의 부스터 점프와 같음 (말없이)
    if (Math.abs(this.x - p.x) > 11 && p.grounded && !g.rescuePending) {
      const s = g.stage.safeSpot(p.x - p.facing * 1.4, p.z + .6);
      g.debris.puff(this.x, this.y + .5, this.z, [0x888888, 0x5a5650], 10, 2, .15, .4, -0.5);
      this.x = s.x; this.z = s.z; this.y = g.floorAt(s.x, s.z); this.vx = this.vz = 0;
    }
    if (this.think <= 0) { this.think = .25; this.target = this.chooseTarget(); }
    const t = this.target?.alive ? this.target : null;
    let tx, tz;
    if (t) {
      const dx = t.x - this.x, dz = t.z - this.z, d = Math.hypot(dx, dz * 1.3);
      this.facing = dx > 0 ? 1 : -1;
      if (d < SM.near * this.scale && this.tailCd <= 0) {
        this.tailCd = rand(SM.cd[0], SM.cd[1]);
        this.startAttack('scTailMate');
        this.pose(dt); return;
      }
      const side = this.x < t.x ? -1 : 1;
      tx = t.x + side * SM.keep; tz = t.z;
    } else {
      tx = p.x - p.facing * SM.follow;
      tz = clamp(p.z + .8, LANE.zMin, LANE.zMax);
      if (this.tailCd < SM.first) this.tailCd = SM.first;   // 새 적을 만나면 잠깐 뒤 첫 꼬리
    }
    if (g.halfAt && !g.bonus) {   // [onscreen] 화면 밖으로는 쫓아가지 않음 (펄리수와 같음)
      const hw = g.halfAt(tz, this.y + .9) - ONSCREEN.heroMargin - .3, c = g.lock ? g.lock.cx : g.camX;
      tx = clamp(tx, c - hw, c + hw);
    }
    const arrived = this.moveToward(tx, tz, this.speed);
    if (arrived) { this.state = 'idle'; if (!t) this.facing = p.facing; }
    else { this.state = 'walk'; this.walkPhase += dt * 12; if (!t && Math.abs(this.vx) > .3) this.facing = this.vx > 0 ? 1 : -1; }
    this.pose(dt);
  }

  pose(dt) { super.pose(dt); rpPose(this, dt); }                                      // 전갈 다리 걸음·꼬리 비틀기 자세
  foeActive(a, dt) { return a.def.rp === 'tail' ? tailActive(this, a, dt) : false; }   // 꼬리 판정 (적만 맞음 → 하반신 파괴)
  onAttackEnd() { this.cool = 0; }
}

// 판 시작 때 고른 동료 (stats.mate — meta.js computeStats)
export function makeBot(game, stats) {
  return stats.mate === 'scorpion' ? new ScorpMate(game, stats) : new Companion(game, stats);
}

// Game 프로토타입: 해금 · 무기방 동료 바꾸기 · 스테이지가 바뀔 때 내리기
export function installScorpMate(Game) {
  const G = Game.prototype, ls = G.loadStage, sb = G.startBonus;
  // 빈 전갈에 처음 올라탐 (robotpark_foes.js mountScorp) → 영구 해금
  G.scorpUnlock = function () {
    const got = this.hooks.onScorpUnlock?.();
    if (!got) return false;
    const p = this.player;
    this.texts.add(p.x, p.y + 2.9, p.z, '전갈 로봇 획득 — 아지트에서 동료로 고를 수 있음', 'coin');
    this.scorpUnlocked = (this.scorpUnlocked || 0) + 1;   // 테스트 확인용
    return true;
  };
  // 스테이지·보너스로 넘어갈 때 동료 전갈에서 내림 (새 스테이지에서 안장에 붙은 채 시작하지 않게)
  G.loadStage = function (...a) { if (this.player?.rpRide?.rpMate) quietDismount(this, this.player); return ls.apply(this, a); };
  G.startBonus = function (...a) {
    if (this.player?.rpRide?.rpMate) quietDismount(this, this.player);
    const out = sb.apply(this, a);
    if (this.bot?.scorpMate) this.bot.hidden = true;   // 캐딜락 뒷좌석은 펄리수 자리: 전갈은 이번 보너스 스테이지만 쉼 (다음 스테이지에서 다시 나옴)
    return out;
  };
  // 무기방: 동료를 펄리수 / 전갈로 바로 바꿈 (해금과 상관없이, 저장 안 함) — 주인공 옆에 깨어 있는 상태로
  G.labSetMate = function (kind) {
    const old = this.bot, p = this.player;
    if (p.rpRide === old) quietDismount(this, p);
    const b = makeBot(this, { ...this.stats.bot, mate: kind });
    b.x = p.x - 1.5; b.z = clamp(p.z + .6, LANE.zMin, LANE.zMax); const fl = this.floorAt(b.x, b.z); b.y = fl > -50 ? fl : 0; b.groundY = b.y;   // [rplevels] 지하 바닥(음수 높이)에서도 그 자리에
    const i = this.actors.indexOf(old);
    if (i >= 0) this.actors[i] = b; else this.actors.push(b);
    this.bot = b;
    this.banner(`무기방: 동료 = ${kind === 'scorpion' ? '전갈 로봇' : '펄리수'} (Z)`, 1.4);
    return b;
  };
}
