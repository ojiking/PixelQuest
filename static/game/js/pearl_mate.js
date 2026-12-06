// [ending] 엔딩 뒤 인간형 펄리수 (2026-12-06 사용자: '이후 펄리수는 인간형 동료가 되고, 인간형 펄리수는 채찍을 기본 무기로 사용하는 캐릭터')
//  펄리수 엔딩(meta.endings.pearl)을 본 뒤 동료가 펄리수면 makeBot(scorp_mate.js)이 이걸 만듦 — 모델 chars_nightclub.js 'pearl_android'
//  늘 채찍(FLEX 'whip')을 들고 다님 (내구도 줄지 않음, 떨어뜨리지 않음): 채찍 콤보 lash·lash·lashPull (주인공이 채찍을 들었을 때와 같은 동작·판정)
//  전용 업그레이드(config.js UPGRADES group '인간형 펄리수', meta.js computeStats bot.android):
//   긴 채찍(사거리) · 회전 채찍(chainSpin, 적 둘 이상) · 전기 채찍(감전 경직 + 파란 불꽃) · 면도날 채찍(절단) · 쌍채찍(왼손 채찍 — 빠르고 셈) · 나노 수리
//  전술·구조 프로토콜·말풍선은 예전 펄리수 그대로 (Companion). 수치 config.js PEARL_ANDROID, 무기방 X = 인간형 펄리수로 바꾸기
import { Companion } from './companion.js';
import { PEARL_ANDROID as PA, BOT } from './config.js';

export class PearlAndroid extends Companion {
  constructor(game, stats) {
    const A = stats.android;
    super(game, { ...stats, model: PA.model, scale: PA.scale, maxHp: A.maxHp, power: A.power * (A.twin ? PA.twin.pow : 1), speed: PA.speed, speedMul: A.speedMul * (A.twin ? PA.twin.spd : 1), blade: false, dmgTaken: A.dmgTaken, bash: false, spin: false });
    this.android = A;
    this.pearlAndroid = true;              // 확인용 (main.js HUD·테스트)
    this.weapon = { type: PA.weapon, dur: 1e9, keep: true };
    if (A.twin) this.weapon2 = { type: PA.weapon, dur: 1e9, keep: true };
    this.reachMul = A.reach;
    this.koTime = BOT.koTime - 2 * A.regen;
    this.spinCd = 1;
  }

  // 무기 정의: 긴 채찍(q_reach)만큼 사거리를 늘린 채찍 (WEAPONS.whip을 바꾸지 않고 복사본)
  heldDef() {
    const d = super.heldDef();
    if (!d || this.reachMul === 1 && !this.android.blade) return d;
    return (this._wdef ??= { ...d, reach: d.reach * this.reachMul, sever: d.sever * (this.android.blade ? 1.8 : 1), mode: this.android.blade ? 'cut' : d.mode });
  }

  update(dt) {
    // 채찍은 절대 잃지 않음 (동료는 팔이 잘리지 않음)
    if (!this.weapon) this.weapon = { type: PA.weapon, dur: 1e9, keep: true };
    this.weapon.dur = 1e9; this.weapon.empty = false;
    if (this.android.twin && !this.weapon2) this.weapon2 = { type: PA.weapon, dur: 1e9, keep: true };
    this.keepDist = PA.keep * this.reachMul;   // 채찍 끝에 걸리는 거리에 섬 (companion.js)
    // 감전 표시 시간 줄이기 (전기 채찍 — 나이트클럽 밖에선 아무도 안 줄여 줌)
    if (this.shocked?.length) this.shocked = this.shocked.filter(e => { if (e.shockT > 0) e.shockT -= dt; return e.shockT > 0 && !e.dead; });
    const wasKo = this.state === 'ko';
    if (wasKo && this.koT > this.koTime) this.koT = this.koTime;   // 나노 수리: 쓰러진 시간 줄임
    super.update(dt);
    if (wasKo && this.state === 'getup' && this.android.regen) this.hp = Math.min(this.maxHp, Math.round(this.maxHp * (BOT.koReviveRatio + .15 * this.android.regen)));
  }

  // 가까운 목표에 낼 공격 (companion.js가 부름): 회전 채찍 → 채찍 콤보
  pickMelee(t, dx, dz) {
    if (this.android.spin && this.spinCd <= 0 && this.nearbyEnemies(2.2) >= 2) { this.spinCd = PA.spinCd; return 'chainSpin'; }
    if (!(dx < PA.near * this.reachMul && dz < .45 && this.cool <= 0)) return null;
    const k = PA.combo[this.comboIdx];
    this.comboIdx = (this.comboIdx + 1) % PA.combo.length;
    return k;
  }

  onAttackEnd(interrupted) {
    if (interrupted) return;
    this.cool = (PA.cool[(this.comboIdx + PA.combo.length - 1) % PA.combo.length] ?? .3) / this.atkSpeed;
  }

  onHitLanded(v, d) {
    super.onHitLanded(v, d);
    if (this.android.shock && v && !v.dead && v.team === 'enemy') {   // 전기 채찍: 감전 (파란 불꽃·경직 더함 — gunsfx.js가 감전 소리)
      const g = this.game;
      v.shockT = PA.shock.t; v.flash = Math.max(v.flash ?? 0, .12);
      v.hitstun = Math.max(v.hitstun ?? 0, (v.st ?? 0) + PA.shock.stun);
      g.debris?.sparks?.(v.x, (v.y ?? 0) + 1.0, v.z + .1, 0x9fe8ff, 8, 3.2);
      (this.shocked ??= []).includes(v) || this.shocked.push(v);
    }
  }
}
