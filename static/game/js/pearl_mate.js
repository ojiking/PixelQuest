// [ending] 엔딩 뒤 인간형 펄리수 (2026-12-06 사용자: '이후 펄리수는 인간형 동료가 되고, 인간형 펄리수는 채찍을 기본 무기로 사용하는 캐릭터')
//  펄리수 엔딩(meta.endings.pearl)을 본 뒤 동료가 펄리수면 makeBot(scorp_mate.js)이 이걸 만듦 — 모델 chars_nightclub.js 'pearl_android'
//  늘 채찍(FLEX 'whip')을 들고 다님 (내구도 줄지 않음, 떨어뜨리지 않음): 채찍 콤보 lash·lash·lashPull (주인공이 채찍을 들었을 때와 같은 동작·판정)
//  전용 업그레이드(config.js UPGRADES group '인간형 펄리수', meta.js computeStats bot.android):
//   긴 채찍(사거리) · 회전 채찍(chainSpin, 적 둘 이상) · 전기 채찍(감전 경직 + 파란 불꽃) · 면도날 채찍(절단) · 쌍채찍(왼손 채찍 — 빠르고 셈) · 나노 수리
//   [pearlskills] 하이힐 킥(붙은 적 걷어참) · 채찍 내동댕이(당긴 적을 머리 위로 넘겨 패대기) · 목 조르기 처형(다 죽어 가는 적 목 뜯기) · 방전(둘러싸이면 발밑 전기 바닥)
//  전술·구조 프로토콜·말풍선은 예전 펄리수 그대로 (Companion). 수치 config.js PEARL_ANDROID, 무기방 X = 인간형 펄리수로 바꾸기
import { Companion } from './companion.js';
import { PEARL_ANDROID as PA, BOT, HEAD_KILL } from './config.js';
import { spawnElectricZone } from './nightclub_lights.js';
import { applyHit } from './combat.js';   // [pearlskills] 방전 — 전기 바닥 공용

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
    this.heelCd = 0; this.flingCd = 0; this.neckCd = 0; this.novaCd = 2;   // [pearlskills]
    this.skillLog = { heel: 0, fling: 0, neck: 0, nova: 0 };            // 확인용 (테스트)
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
    this.heelCd -= dt; this.flingCd -= dt; this.neckCd -= dt; this.novaCd -= dt;   // [pearlskills]
    if (this.slamming) this.slamTick(dt);
    if (this.android.nova && this.novaCd <= 0 && !this.dead && this.state !== 'ko' && this.nearbyEnemies(PA.nova.r) >= PA.nova.n) this.discharge();
    const wasKo = this.state === 'ko';
    if (wasKo && this.koT > this.koTime) this.koT = this.koTime;   // 나노 수리: 쓰러진 시간 줄임
    super.update(dt);
    if (wasKo && this.state === 'getup' && this.android.regen) this.hp = Math.min(this.maxHp, Math.round(this.maxHp * (BOT.koReviveRatio + .15 * this.android.regen)));
  }

  // 가까운 목표에 낼 공격 (companion.js가 부름): 회전 채찍 → 채찍 콤보
  pickMelee(t, dx, dz) {
    if (this.android.heel && this.heelCd <= 0 && dx < PA.heel.near && dz < .45) { this.heelCd = PA.heel.cd; this.skillLog.heel++; return 'pqHeel'; }   // [pearlskills] 붙은 적은 걷어참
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
    if (d?.pull && v && !v.dead && v.team === 'enemy' && !v.isBoss) this.pullSkill(v);   // [pearlskills] 휘감아 당기기 뒤: 목 뜯기 / 내동댕이
    if (this.android.shock && v && !v.dead && v.team === 'enemy') {   // 전기 채찍: 감전 (파란 불꽃·경직 더함 — gunsfx.js가 감전 소리)
      const g = this.game;
      v.shockT = PA.shock.t; v.flash = Math.max(v.flash ?? 0, .12);
      v.hitstun = Math.max(v.hitstun ?? 0, (v.st ?? 0) + PA.shock.stun);
      g.debris?.sparks?.(v.x, (v.y ?? 0) + 1.0, v.z + .1, 0x9fe8ff, 8, 3.2);
      (this.shocked ??= []).includes(v) || this.shocked.push(v);
    }
  }

  // [pearlskills] 방전: 발밑에 전기 바닥 (주인공 편은 안 맞음 — spare 'hero')
  discharge() {
    const g = this.game, N = PA.nova;
    this.novaCd = N.cd; this.skillLog.nova++;
    spawnElectricZone(g, this.x, this.z, { r: N.r, warn: N.warn, dur: N.dur, dmg: 0, enemyDmg: N.dmg * this.power, stun: N.stun, tick: N.tick, spare: 'hero', owner: this });
    g.debris?.sparks?.(this.x, (this.y ?? 0) + 1.1, this.z + .1, 0x9fe8ff, 18, 4.5);
    this.flash = Math.max(this.flash ?? 0, .15);
    g.say?.(this, '방전!');
  }
  // [pearlskills] 휘감아 당긴 적: 다 죽어 가면 목을 뜯고, 아니면 머리 위로 넘겨 뒤로 패대기
  pullSkill(v) {
    const g = this.game, A = this.android;
    if (A.neck && this.neckCd <= 0 && v.parts?.head?.alive && v.hp <= v.maxHp * PA.neck.hp) {
      this.neckCd = PA.neck.cd; this.skillLog.neck++;
      v.hp = Math.min(v.hp, v.maxHp * HEAD_KILL.hpFrac);   // 머리 즉사 조건을 채움
      g.severPart(v, 'head', -this.facing, { mode: 'cut', attacker: this, dir: -this.facing });   // 머리는 펄리수 쪽으로 날아옴
      g.goreBonus?.(v, 'pqNeck');
      return;
    }
    if (A.fling && this.flingCd <= 0 && (v.scale ?? 1) <= PA.fling.maxScale && !v.grabbedBy && !v.mounted) {
      const F = PA.fling;
      this.flingCd = F.cd; this.skillLog.fling++;
      v.hp = Math.max(1, v.hp - F.dmg * this.power);
      v.interrupt?.(); v.setState('down'); v.downT = 0;
      v.vx = -this.facing * F.vx; v.vy = F.vy;   // 펄리수 머리 위를 넘어 뒤로
      v.flung = { owner: this, hit: new Set() };  // 날아간 몸이 다른 적과 부딪힘
      v.liftOff?.();
      g.sfx?.('batswing');
      this.slamming = { v, t: 0, up: false };
    }
  }
  // 패대기친 몸이 바닥에 떨어지면: 그 자리 둘레 적이 쓰러짐 (떨어지는 몸 자신도 한 번 더 다침)
  slamTick(dt) {
    const s = this.slamming, v = s.v, g = this.game, F = PA.fling;
    s.t += dt;
    if (!v.grounded) s.up = true;
    if (v.remove || s.t > 2.5) { this.slamming = null; return; }
    if (!s.up || !v.grounded) return;
    this.slamming = null;
    g.sfx?.('thud'); g.sfx?.('crush'); g.shake?.(.18);
    for (let i = 0; i < 10; i++) g.debris?.spawn?.(v.x, (v.y ?? 0) + .1, v.z, (Math.random() - .5) * 4, 1.5 + Math.random() * 2, (Math.random() - .5) * 1.5, .45, .4, .34, .07, .5, .6);   // 흙먼지
    const dir = Math.sign(v.x - this.x) || -this.facing;
    if (!v.dead) { v.hp -= F.slamDmg * this.power; if (v.hp <= 0) g.kill(v, { dir, knock: 2 }); }
    for (const o of g.actors) {
      if (o === v || o.team !== 'enemy' || o.dead || o.remove || o.state === 'down' || Math.hypot(o.x - v.x, (o.z - v.z) * 1.4) > F.slamR) continue;
      applyHit(g, o, { attacker: this, dmg: F.slamDmg * this.power, knock: F.slamKnock, dir: Math.sign(o.x - v.x) || dir, zone: 'mid', knockdown: true, sever: .6, hitstop: .06, shake: .12 });
    }
  }
}
