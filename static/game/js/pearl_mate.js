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
import { applyHit, tryHits } from './combat.js';   // [pearlskills] 방전 — 전기 바닥 공용
import { mat4 } from './math.js';
const CM = mat4.create(), CP = mat4.create(), CQ = [0, 0, 0];   // [pqchoke] 손·목 위치 계산용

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
    this.heelCd = 0; this.flingCd = 0; this.neckCd = 0; this.novaCd = 2; this.flurryCd = 1.5;   // [pearlskills] [pqflurry]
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
    this.heelCd -= dt; this.flingCd -= dt; this.neckCd -= dt; this.novaCd -= dt; this.flurryCd -= dt;   // [pearlskills] [pqflurry]
    if (this.choke) { this.chokeTick(dt); return; }   // [pqchoke] 목 조르기 처형 연출 중: AI·이동 멈춤
    if (this.slamming) this.slamTick(dt);
    if (this.android.nova && this.novaCd <= 0 && !this.dead && this.state !== 'ko' && this.nearbyEnemies(PA.nova.r) >= PA.nova.n) this.discharge();
    const wasKo = this.state === 'ko';
    if (wasKo && this.koT > this.koTime) this.koT = this.koTime;   // 나노 수리: 쓰러진 시간 줄임
    super.update(dt);
    if (this.attack?.key === 'pqFlurry') this.flurryTick(dt);   // [pqflurry]
    if (wasKo && this.state === 'getup' && this.android.regen) this.hp = Math.min(this.maxHp, Math.round(this.maxHp * (BOT.koReviveRatio + .15 * this.android.regen)));
  }

  // 가까운 목표에 낼 공격 (companion.js가 부름): 회전 채찍 → 채찍 콤보
  pickMelee(t, dx, dz) {
    if (this.android.heel && this.heelCd <= 0 && dx < PA.heel.near && dz < .45) { this.heelCd = PA.heel.cd; this.skillLog.heel++; return 'pqHeel'; }   // [pearlskills] 붙은 적은 걷어참
    const FL = PA.flurry;   // [pqflurry] 오호호호호!! 채찍 난타 (무기방 시험)
    if (FL.on && (!FL.lab || this.game.lab) && this.flurryCd <= 0 && dx < FL.near && dz < .5) { this.flurryCd = FL.cd; this.skillLog.flurry = (this.skillLog.flurry || 0) + 1; return 'pqFlurry'; }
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
      if (PA.neck.stage.on && !v.grabbedBy && !v.mounted && !v.pqChoke) { this.startChoke(v); return; }   // [pqchoke] 감기 → 조이기 → 뜯기 연출 (2026-12-07 본 게임 반영)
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
  // ---------------- [pqflurry] 채찍 난타: 시작에 '오호호호호!!'(머리 위 분홍 글씨 + 여전사 웃음 목소리), 0.1초마다 '딱'(채찍 끝 불꽃·소리), 끝에 한 대 크게 넘어뜨림
  flurryTick(dt) {
    const a = this.attack, d = a.def, g = this.game, FL = PA.flurry, el = a.t - d.startup;
    if (!a.laughed) { a.laughed = true; g.texts.add(this.x, this.y + 2.15 * this.scale, this.z, FL.text, 'laugh'); g.laugh?.(this); }
    if (el < 0 || el > d.active) return;
    a.crackT = (a.crackT ?? 0) - dt;
    if (a.crackT <= 0) {
      a.crackT = d.tick;
      for (const R of [this.rope, this.rope2]) if (R?.p?.length) { const t = R.p[R.p.length - 1]; g.debris.sparks(t[0], t[1] + (Math.random() - .5) * .4, t[2], 0xfff3c0, 5, 3); }
      if (!g.whip?.('crack')) g.sfx?.('swing');
    }
    if (!a.fin && el >= d.active - .06) {   // 마지막 한 대: 크게 넘어뜨림
      a.fin = true;
      tryHits(g, this, { def: { ...d, knockdown: true, knock: FL.finKnock, dmg: d.dmg * FL.finDmg, launch: FL.finLaunch, hitstop: .08 }, hit: new Set() });
      g.shake?.(.15);
    }
  }
  // ---------------- [pqchoke] 목 조르기 처형 연출 (무기방 시험 — 사용자 "그 기술이 일반 채칙질하고 별로 구별이 가지 않아")
  //  ① 감기: 채찍이 목에 감겨 팽팽히 이어짐, 적은 발끝이 들려 목을 움켜쥐고 버둥 · 펄리수는 몸을 젖혀 두 손으로 당김
  //  ② 조이기: 적이 경련하며 피가 떨어짐, 채찍이 더 팽팽 · ③ 뜯기: 확 잡아채 머리를 뽑음(짧은 멈칫) → 머리 없는 몸은 원래 규칙대로 선 채 피를 뿜다 쓰러짐
  startChoke(v) {
    const S = PA.neck.stage;
    v.interrupt?.(); v.setState('hurt'); v.hitstun = 99; v.vx = v.vy = v.vz = 0; v.flung = null;
    v.pqChoke = { by: this, tick: chokeVictim };
    this.choke = { v, t: 0, rip: false, x0: v.x, y0: v.y };
    this.stageLog = (this.stageLog || 0) + 1;   // 확인용 (테스트)
    this.game.sfx?.('batswing');
    void S;
  }
  chokeTick(dt) {
    const C = this.choke, v = C.v, S = PA.neck.stage, g = this.game, P = this.parts;
    const T1 = S.wrap, T2 = T1 + S.squeeze, T3 = T2 + S.rip;
    C.t += dt;
    if (this.attack) this.interrupt?.();
    if (!C.rip && (v.remove || v.dead || !v.parts?.head?.alive)) { this.endChoke(); return; }
    this.invuln = Math.max(this.invuln ?? 0, .25); this.vx = this.vz = 0; this.hitstun = 0;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt);   // 평소 갱신을 건너뛰므로 번쩍임은 여기서 줄임
    if (this.state !== 'idle') this.setState('idle');
    if (!C.rip) this.facing = Math.sign(v.x - this.x) || this.facing;
    this.pose(dt);
    // 펄리수 자세: 두 손으로 당기며 몸을 젖힘 → 뜯을 때 크게 뒤로 휘두름
    const u = C.t < T1 ? C.t / T1 * .5 : C.t < T2 ? .5 + (C.t - T1) / S.squeeze * .5 : 1;
    const tr = C.t > T1 && C.t < T2 ? Math.sin(C.t * 70) * .05 : 0;   // 힘주어 부들부들
    const yank = C.rip ? Math.min(1, (C.t - T2) / .12) : 0;
    P.armF.rz = 1.5 - .7 * u - 1.6 * yank + tr; P.handF.rz = .35; P.armF.rx = 0;
    P.armB.rz = 1.3 - .6 * u - 1.4 * yank - tr; P.handB.rz = .4;
    P.torso.rz = -.28 * u - .2 * yank; P.head.rz = .12 * u;
    P.legF.rz = .4 * u; P.shinF.rz = -.2 * u; P.legB.rz = -.35 * u; P.shinB.rz = -.15 * u;
    this.grip = -1.2;
    if (!C.rip) this.tautRope(v, u);
    if (!C.rip && C.t >= T2) this.ripHead(v);
    if (C.t >= T3) this.endChoke();
  }
  // 채찍을 손잡이 끝 → 적의 목까지 팽팽히 펴고, 남는 마디는 목에 감음 (actor.js simRope 다음에 덮어씀)
  tautRope(v, u) {
    const R = this.rope; if (!R?.p?.length) return;
    this.partMatrix('handF', this.rootMatrix(CM), CP);
    mat4.translate(CP, 0, -this.model.handLen, 0); mat4.rotateZ(CP, this.grip);
    const a = mat4.point([0, 0, 0], CP, .12 / this.scale, 0, 0);
    v.partMatrix('head', v.rootMatrix(CM), CP);
    const n = mat4.point(CQ, CP, 0, .02, 0);
    const pts = R.p, N = pts.length - 1, coil = Math.min(5, N - 2), line = N - coil;
    const sag = (1 - u) * .25;   // 감기 초반엔 살짝 처졌다가 조일수록 곧게
    for (let i = 0; i <= N; i++) {
      let x, y, z;
      if (i <= line) { const k = i / line; x = a[0] + (n[0] - a[0]) * k; y = a[1] + (n[1] - a[1]) * k - Math.sin(k * Math.PI) * sag; z = a[2] + (n[2] - a[2]) * k; }
      else { const q = (i - line) / coil * Math.PI * 2, rr = .13 * (v.scale ?? 1); x = n[0] + Math.cos(q) * rr * .6; y = n[1] + Math.sin(q * 2) * .03; z = n[2] + Math.sin(q) * rr; }
      const p = pts[i]; p[0] = p[3] = x; p[1] = p[4] = y; p[2] = p[5] = z;
    }
  }
  ripHead(v) {
    const g = this.game, C = this.choke;
    C.rip = true; v.pqChoke = null;
    v.hp = Math.min(v.hp, v.maxHp * HEAD_KILL.hpFrac);   // 머리 즉사 조건을 채움
    v.partMatrix('head', v.rootMatrix(CM), CP); const n = mat4.point([0, 0, 0], CP, 0, 0, 0);
    g.severPart(v, 'head', -this.facing, { mode: 'cut', attacker: this, dir: -this.facing });   // 머리는 펄리수 쪽으로 뽑혀 날아옴
    for (let i = 0; i < 26; i++) g.debris.spawn(n[0], n[1], n[2], -this.facing * Math.random() * 3 + (Math.random() - .5) * 2, 2 + Math.random() * 4, (Math.random() - .5) * 2, .55, .03, .03, .06 + Math.random() * .05, .8, 1, 1);
    g.hitstop?.(PA.neck.stage.hitstop); g.shake?.(.35);
    g.goreBonus?.(v, 'pqNeck');
  }
  endChoke() {
    const C = this.choke; if (!C) return;
    if (C.v.pqChoke) { C.v.pqChoke = null; if (!C.v.dead) { C.v.hitstun = .3; C.v.setState('hurt'); } }
    this.choke = null;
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

// [pqchoke] 목이 감긴 적 (enemy.js update 맨 앞에서 부름 — true면 그 프레임 다른 처리 없음): 펄리수 앞으로 끌려와 발끝이 들린 채 목을 움켜쥐고 버둥
function chokeVictim(e, dt) {
  const by = e.pqChoke.by, C = by.choke;
  if (!C || C.v !== e || by.dead) { e.pqChoke = null; return false; }
  const S = PA.neck.stage, g = e.game, P = e.parts, T1 = S.wrap;
  const u = Math.min(1, C.t / T1), sm = u * u * (3 - 2 * u);
  const tx = by.x + by.facing * S.dist * (by.scale ?? 1);
  e.x += (tx - e.x) * Math.min(1, dt * 14); e.z += (by.z - e.z) * Math.min(1, dt * 10);
  const fl = g.stage.floorBase ? g.stage.floorBase(e.x) : (e.groundY ?? 0);
  e.y = Math.max(fl, C.y0 ?? fl) * (1 - sm) + (fl + S.lift) * sm; e.vx = e.vy = e.vz = 0; e.grounded = false;
  e.facing = -by.facing; e.hitstun = 99; if (e.flash > 0) e.flash = Math.max(0, e.flash - dt); if (e.state !== 'hurt') e.setState('hurt');
  e.pose(dt);
  const t = g.time, sq = C.t > T1;
  P.armF.rz = 2.55 + Math.sin(t * 23) * .12; P.handF.rz = 1.5; P.armB.rz = 2.45 - Math.sin(t * 19) * .12; P.handB.rz = 1.6;   // 두 손으로 목을 움켜쥠
  P.head.rz = -.35 + (sq ? Math.sin(t * 55) * .08 : 0); P.torso.rz = -.15 + (sq ? Math.sin(t * 61) * .06 : 0);
  const k = sq ? 22 : 14;   // 버둥 (조일 땐 경련처럼 빠르게)
  P.legF.rz = .15 + Math.max(0, Math.sin(t * k)) * .6; P.legB.rz = .15 + Math.max(0, -Math.sin(t * k)) * .6;
  P.shinF.rz = -Math.max(0, Math.sin(t * k)) * .8; P.shinB.rz = -Math.max(0, -Math.sin(t * k)) * .8;
  if (sq && Math.random() < dt * 14) {   // 조이는 동안 목에서 피가 떨어짐
    e.partMatrix('head', e.rootMatrix(CM), CP); const n = mat4.point([0, 0, 0], CP, 0, 0, 0);
    g.debris.spawn(n[0], n[1], n[2], (Math.random() - .5) * .8, Math.random() * .6, (Math.random() - .5) * .8, .5, .03, .03, .05, .7, 1, 1);
  }
  return true;
}
