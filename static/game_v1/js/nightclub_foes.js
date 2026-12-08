// [ncfoes] 지옥 나이트클럽 적 AI (2026-12-03 사용자 '이제 신규 캐릭 적용해봐라') — 수치 config.js NIGHTCLUB_FOES + ATTACKS의 nc… 공격, 모델 chars_nightclub.js
//  채찍 여전사 셋 (ai 'ncwhip') — 긴 채찍(FLEX)을 든 중거리 공격수. 채찍을 뒤로 젖혀 부들부들(예고) → 큰 호를 그리며 '딱'
//     모히칸(nc_mohawk): 마르고 빠름 — 짧은 예고의 가로 채찍 세 번 연타 / 단발(nc_bob): 근육질 — 길게 예고하고 멀리까지 '딱'
//     레게(nc_dreads): 떡대 — 두 팔로 들어 바닥까지 내려치기(넘어뜨림) 또는 채찍을 던져 몸에 감아 끌어와 내동댕이
//     공통: 근처 애완돼지를 채찍질(광분 → 바로 돌진) · 주인공이 감전되면 근처 여전사가 우르르 달려와 마구 내려침(응징)
//  전류 폭탄수 (ai 'ncbomber', nc_shocker) — 거리를 두고 전류 폭탄을 포물선으로 던짐: 떨어질 자리에 파란 점선 고리(예고) → 착지해 깜빡
//     → nightclub_lights.js spawnElectricZone(전기 바닥: 주인공·펄리수 경직, 적·관객도 감전)
//  애완 인간돼지 (ai 'ncpig', nc_pig·nc_pigring) — 큰 덩치·느린 걸음, 몸통 박치기 돌진(넘어뜨림, 길 위 관객도 치어 버림). 채찍을 맞으면 붉게 광분 → 바로 돌진
//  층 주인 여섯 (master: true — 머리 위 작은 이름표): 문지기(쇠사슬 채찍 + 관객을 들어 던짐) · 조련 대장(묶인 돼지 셋을 한꺼번에 풀어 연속 돌진)
//     · 톱모델(런웨이를 거닐며 핀 조명, 아주 긴 채찍) · 챔피언 애완돼지(가시 갑옷, 화면 끝까지 밀어붙여 짓이김) · 쌍채찍 모히칸(두 손 번갈아 연타) · 폭탄수 대장(연발, 넓은 감전)
// 다른 파일과의 연결(작게, 모두 '[ncfoes]' 표시): enemy.js(AI 붙이기·손에 채찍), actor.js(채찍 자세·박치기 자세·왼손 채찍·flex),
//  game.js(갱신·그리기·무기방 E 키), main.js(무기방 E 키·버튼), fx.js(이름표), models.js(떨어진 채찍 모습)
import { NIGHTCLUB_FOES as F, NIGHTCLUB as N, ATTACKS, LANE, FLEX, ONSCREEN } from './config.js';
import { clamp, rand, sign, mat4 } from './math.js';
import { applyHit, tryHits } from './combat.js';
import { getModel } from './models.js';
import { FOE_AI } from './factory_foes.js';
import { spawnElectricZone } from './nightclub_lights.js';
import { fvoiceTick } from './scream.js';   // [fvoice] 여성 기합·비웃음
import { acroOn, acroTick, acroBusy, acroOffense, acroRetreat, acroStrafe, setAcroHooks } from './nightclub_acro.js';   // [acro] 채찍 여전사 체술 (재주넘기·순간 돌진·공중 채찍)

const M = mat4.create();
const log = (g, k) => { g.ncLog ??= {}; g.ncLog[k] = (g.ncLog[k] || 0) + 1; };   // 테스트·확인용 횟수 (tools/tests/nightclub_foes.js)
const isPig = e => e.def?.ai === 'ncpig';
const isWhip = e => e.def?.ai === 'ncwhip';
const live = e => e && !e.dead && !e.remove && e.alive;
// 손 위치 (손이 없으면 어깨 높이 앞)
function handPos(a, len = .05) {
  if (a.parts.handF.alive) { try { return a.weaponTip(len); } catch { /* 모델 없음 */ } }
  return [a.x + a.facing * .4 * a.scale, a.y + 1.3 * a.scale, a.z];
}
// 채찍 끝 (줄 물리의 마지막 점, 없으면 손 앞)
function whipTip(a) {
  const P = a.rope?.p; if (P?.length) { const q = P[P.length - 1]; return [q[0], q[1], q[2]]; }
  const h = handPos(a); return [h[0] + a.facing * 2, h[1], h[2]];
}
// 공격 고르기: [[키, 확률], ...] 앞에서부터 확률로, 마지막은 반드시
function pickAtk(list) { for (const [k, p] of list) if (Math.random() < p) return k; return list[list.length - 1][0]; }
// 채찍 '딱' (불꽃 + 소리)
function crack(g, x, y, z, n = 8) { g.debris.sparks(x, y, z, 0xfff3c0, n, 3); if (!g.whip?.('crack')) g.sfx?.('swing'); }   // [whipsfx] 새 채찍 '딱' (무기방에서 고름, 예전이면 합성 'swing')

// ================================================================ AI (Enemy.prototype에 붙음 — enemy.js)
export const NC_AI = {
  // 공격 진행 중 특수 처리 (actor.js activeFrame 첫 줄 → foeActive). 나이트클럽 공격(def.nc)은 여기서, 나머지는 육포 공장 처리 그대로
  foeActive(a, dt) { return a.def.nc ? ncActive(this, a, dt) : FOE_AI.foeActive.call(this, a, dt); },

  // ---------------- 채찍 여전사 (층 주인 문지기·조련 대장·톱모델·쌍채찍 포함)
  ncwhip(dt, t) {
    const g = this.game, k = this.def.nc, W = F.whip[k] ?? F.whip.bob, s = this.scale;
    if (!this.hasArms()) return this.brawler(dt, t);               // 팔을 잃으면 발차기
    if (!this.ncInit) initWhip(this);
    // [acro] 재주넘기·순간 돌진 중이면 그것만 (몸 방향도 그대로), 착지하며 이어 칠 공격이 있으면 바로
    const ab = acroBusy(this, dt, t);
    if (ab === true) return;
    if (ab) { whipStrike(this, W, k, ab); return; }
    const side = this.x < t.x ? -1 : 1, dx = Math.abs(t.x - this.x), dz = Math.abs(t.z - this.z);
    this.face(t);
    this.pigCd = (this.pigCd ?? rand(...F.pigCrack.first)) - dt;
    this.wrapCd = (this.wrapCd ?? rand(1.5, 3)) - dt;
    const p = g.player;
    // 조련 대장: 주인공이 가까이 오면 묶인 돼지를 한꺼번에 풀며 채찍질 (연속 돌진)
    if (k === 'tamer') {
      const Lh = W.leash; this.leashCd = (this.leashCd ?? Lh.first) - dt;
      const tied = (this.ncLeash ?? []).filter(o => live(o) && o.leash === this);
      if (tied.length && this.leashCd <= 0 && this.cool <= 0 && dx < Lh.range && this.onScreen(.5)) { this.doAttack('ncRelease'); this.leashCd = rand(...Lh.cd); this.cool = rand(...W.cool) * .6; return; }
    }
    // 감전 응징: 주인공이 감전되어 굳어 있으면 근처 여전사가 달려와 마구 내려침 (공격 차례 무시, 치고 빠지기도 끊고)
    if (t === p && (p.ncStunT ?? 0) > 0 && !p.dead && !(this.ncPunishCd > g.time) && !['down', 'getup', 'ko'].includes(p.state) && Math.hypot(dx, dz) < F.punish.radius && (this.ncPunishing || punishers(g) < F.punish.max)) {
      if (!this.ncPunishing) { this.ncPunishing = true; this.ncHR = null; log(g, 'punishGo'); }
      if (dx < F.punish.reach * s + .3 && dz < .45) {
        this.doAttack(k === 'twin' ? 'ncTwin' : 'ncPunish'); this.cool = rand(...W.cool); this.ncPunishing = false; log(g, 'punish'); return;
      }
      this.moveToward(t.x + side * (F.punish.reach * s - .3), t.z, this.def.speed * F.punish.speed);
      return;
    }
    this.ncPunishing = false;
    // 치고 빠지기: 공격 직후 뒤로 깡충 → 채찍 거리 → 옆걸음 → 다시 들어옴 (그동안은 공격 안 함)
    if (this.ncHR && hitRun(this, dt, t, W)) return;
    // 애완돼지 채찍질: 가까운 (광분 안 한) 돼지를 내려쳐 주인공에게 돌진시킴
    if (this.pigCd <= 0 && this.cool <= 0 && k !== 'topmodel' && k !== 'gate' && Math.hypot(dx, dz) < F.pigCrack.sight) {
      const C = F.pigCrack;
      let pig = null, best = C.range * s;
      for (const o of g.enemies) {
        if (!isPig(o) || !live(o) || o.enraged > 0 || o.leash || o.state === 'attack' || o.state === 'down') continue;
        const d = Math.abs(o.x - this.x);
        if (d < best && d > .4 && Math.abs(o.z - this.z) < C.dz) { pig = o; best = d; }
      }
      if (pig) { this.ncPigTarget = pig; this.facing = sign(pig.x - this.x) || this.facing; this.doAttack('ncPigCrack'); this.pigCd = rand(...C.cd); this.cool = rand(...W.cool) * .5; return; }
      this.pigCd = .5;
    }
    // 문지기: 근처 관객을 들어 주인공에게 던짐
    if (k === 'gate') {
      const G = W.grab; this.grabCd = (this.grabCd ?? G.first) - dt;
      if (this.grabCd <= 0 && this.cool <= 0) {
        const d0 = nearestDancer(g, this, G.range * s);
        if (d0 && g.onScreenAt?.(d0.x, d0.z, d0.y + .9, ONSCREEN.aiMargin) !== false) {   // [onscreen] 화면 밖 관객은 잡으러 가지 않음
          const ddx = Math.abs(d0.x - this.x), ddz = Math.abs(d0.z - this.z);
          if (ddx < G.reach * s + .4 && ddz < .5) { this.facing = sign(d0.x - this.x) || this.facing; this.ncGrabTarget = d0; this.doAttack('ncGrab'); this.grabCd = rand(...G.cd); this.cool = rand(...W.cool); return; }
          this.moveToward(d0.x - sign(d0.x - this.x) * G.reach * s * .8, d0.z, this.def.speed * 1.2); this.facing = sign(d0.x - this.x) || this.facing;
          return;
        }
        this.grabCd = 1;
      }
    }
    // 톱모델: 공격 사이엔 런웨이를 천천히 왕복하며 포즈 (핀 조명이 따라옴)
    const lo = W.keep[0] * s, hi = W.keep[1] * s;
    if (k === 'topmodel' && this.cool > .25 && dx > W.back * s) { strut(this, dt, W.strut); return; }
    // 보통 공격: 선호 거리 안 + 라인이 맞으면 (공격 차례가 없어도 멀리서는 침)
    const tok = g.requestToken(this, t);
    // [acro] 체술로 들어가기: 바짝 붙으면 발차기 · 순간 돌진 · 뒤로 재주넘으며 '딱' · 앞으로 재주넘어 내려치기 · 머리 위로 넘기
    if (acroOn(this) && acroOffense(this, dt, t, W, tok)) return;
    if (this.cool <= 0 && dz < .45 && dx < hi + .15 * s && dx > W.back * s * .6 && (tok || dx > 1.8 * s)) {
      let key = null;
      if (this.comboLeft > 0) { key = this.comboKey; this.comboLeft--; }
      else if (W.wrapP && this.wrapCd <= 0 && dx > 2.0 * s && Math.random() < W.wrapP) { key = 'ncWrap'; this.wrapCd = rand(...F.wrap.cd); }
      whipStrike(this, W, k, key);
      return;
    }
    // 움직임: 선호 거리 유지, 너무 가까우면 뒷걸음질, 차례가 없으면 라인을 비켜 섬
    let tx = t.x + side * (lo + hi) / 2, tz = t.z, sp = this.def.speed;
    if (dx < W.back * s) { tx = this.x + side * 2; sp *= 1.2; }
    if (!tok && this.cool > .4) tz = t.z + this.slot * 1.4;
    tz = this.inLane(tz);   // [onscreen] 목표 자리는 화면·걷는 길 안쪽
    this.moveToward(this.inScreen(tx, .8, tz), tz, sp);
  },

  // ---------------- 전류 폭탄수 (폭탄수 대장 포함)
  ncbomber(dt, t) {
    const g = this.game, B = F[this.def.nc] ?? F.bomber, s = this.scale;
    if (!this.hasArms()) return this.brawler(dt, t);
    const side = this.x < t.x ? -1 : 1, dx = Math.abs(t.x - this.x), dz = Math.abs(t.z - this.z);
    this.face(t);
    this.bombCd = (this.bombCd ?? rand(...B.first)) - dt;
    if (B.volley) this.volleyCd = (this.volleyCd ?? rand(2, 3)) - dt;
    if (this.cool <= 0 && dx < 1.25 * s && dz < .45) { this.doAttack('ePunch'); this.cool = rand(1.1, 1.6); return; }   // 몰리면 밀쳐 냄
    if (this.cool <= 0 && this.bombCd <= 0 && Math.hypot(dx, dz) < B.range && this.onScreen(ONSCREEN.aiMargin)) {   // [onscreen] 화면 안에서만 던짐
      const volley = B.volley && this.volleyCd <= 0;
      this.doAttack(volley ? 'ncVolley' : 'ncBomb');
      this.bombCd = rand(...B.cd); if (volley) this.volleyCd = rand(...B.volley.cd);
      this.cool = .6; return;
    }
    const pref = B.keep[0] + (this.slot + 1) / 2 * (B.keep[1] - B.keep[0]);   // 개체마다 선호 거리가 다름
    let tx = t.x + side * pref, sp = this.def.speed;
    if (dx < B.back) { tx = this.x + side * 3; sp *= 1.25; }
    const tz = this.inLane(t.z + this.slot * 1.4);   // [onscreen] 거리 두기 자리도 화면 안 (그 깊이의 화면 폭으로)
    this.moveToward(this.inScreen(tx, 1.2, tz), tz, sp);
  },

  // ---------------- 애완 인간돼지 (챔피언 포함)
  ncpig(dt, t) {
    const g = this.game, champ = this.def.nc === 'champ', P = F.pig, C = champ ? F.champ : F.pig, s = this.scale;
    // 묶여 있음 (조련 대장): 대장 뒤에 줄 서서 으르렁 — 대장이 죽으면 풀려나 광분
    if (this.leash) {
      const m = this.leash;
      if (!live(m)) { this.leash = null; this.mad = true; this.enraged = P.rage.time * .6; }
      else {
        const slot = this.leashSlot ?? 0;
        this.moveToward(m.x - m.facing * (F.leashBack + slot * .55) * m.scale, clamp(m.z + (slot - 1) * .75, LANE.zMin + .2, LANE.zMax - .2), this.def.speed * 1.1);
        this.face(t);
        if (Math.random() < dt * .4) g.scream?.('squeal', this);
        return;
      }
    }
    if (bullAfter(this, dt)) return;   // 돌진 뒤 미끄러짐·헐떡임·벽에 박아 멍함 (이 동안은 공격 안 함 — 틈)
    const side = this.x < t.x ? -1 : 1, dx = Math.abs(t.x - this.x), dz = Math.abs(t.z - this.z);
    this.face(t);
    // 채찍을 맞음 → 잠깐 뒤 그 자리에서 바로 돌진
    if (this.ncChargeAt != null) {
      if (g.time < this.ncChargeAt) { this.vx *= .7; this.vz *= .7; return; }
      this.ncChargeAt = null;
      if (this.grounded && this.legCount() === 2) { this.doAttack(champ && t === g.player ? 'ncPin' : 'ncRam'); this.chargeCd = rand(...C.charge.cd) * (champ ? F.champ.rage.cd : P.rage.cd); log(g, 'whippedCharge'); return; }
    }
    if (!this.mad && Math.hypot(dx, dz) > P.sight) { this.vx *= .8; this.vz *= .8; return; }   // 아직 못 봄: 어슬렁
    this.mad = true;
    const rage = this.enraged > 0;
    this.chargeCd = (this.chargeCd ?? rand(...C.charge.first)) - dt;
    const busy = pigBusy(g, t, this) >= P.tokens + (rage ? 1 : 0);
    if (!busy && this.cool <= 0 && dx < P.bite * s && dz < .5) { this.doAttack('ncChomp'); this.cool = rand(...P.cool) * (rage ? .5 : 1); return; }
    const ready = this.chargeCd <= 0 && this.legCount() === 2;
    if (!busy && ready && this.cool <= 0 && dx > C.charge.min && dx < C.charge.max && dz < C.charge.dz && this.onScreen(.4) && !pitAhead(g, this, sign(t.x - this.x))) {
      this.doAttack(champ && t === g.player ? 'ncPin' : 'ncRam');
      this.chargeCd = rand(...C.charge.cd) * (rage ? (champ ? F.champ.rage.cd : P.rage.cd) : 1);
      this.cool = rand(...P.cool); return;
    }
    // 걸음: 돌진 준비가 되면 물러나 라인을 맞추고(앞발로 땅을 긁듯), 아니면 어슬렁 다가감 (광분하면 빠름)
    const sp = this.def.speed * (rage ? (champ ? F.champ.rage.speed : P.rage.speed) : 1);
    let tx = t.x + side * (ready ? P.backTo : busy ? 3 : 1.1 * s);
    this.moveToward(this.inScreen(tx, .6, t.z), this.inLane(t.z), sp * (ready && dx < P.backTo ? .8 : 1));   // [onscreen]
  },
};

// 채찍 한 번 치기 (보통 공격 · 체술 착지 뒤 이어 치기). key: 정한 공격 / null·'combo' = 종류 목록에서 고름(연타면 연타 시작)
//  [acro] 'quick'·'wrap'·'heavy'·'twin' = 머리 위로 넘은 뒤·순간 돌진 뒤 바로 치는 공격
const THEN = { quick: 'ncQuick', wrap: 'ncWrap', heavy: 'ncHeavy', twin: 'ncTwin' };
function whipStrike(e, W, k, key) {
  const g = e.game;
  key = THEN[key] ?? key;
  if (key === 'ncWrap') e.wrapCd = rand(...F.wrap.cd);
  if (!key || key === 'combo') { key = pickAtk(W.atk); if (W.combo && key !== 'ncTwin') { e.comboLeft = W.combo - 1; e.comboKey = key; if (Math.random() < F.laugh.combo) ncLaugh(e); } }
  e.doAttack(key);
  if (!(e.comboLeft > 0) && !F.whip.hitRun.skip.includes(k)) e.ncHR = 'go';   // 마지막 한 대 뒤 치고 빠지기
  e.cool = e.comboLeft > 0 ? .06 : rand(...W.cool);
  log(g, key);
}

// 치고 빠지기 (NIGHTCLUB_FOES.whip.hitRun). true = 이번 프레임 움직임을 했음
//  [acro] 체술을 쓰면: 공격이 끝나고 acro.open초는 멈춰 있음(응징 틈) → 뒤로 재주넘어 빠짐(맞힌 직후면 깔깔) → 옆걸음 또는 옆 공중제비
function hitRun(e, dt, t, W) {
  const H = F.whip.hitRun, g = e.game, s = e.scale, side = e.x < t.x ? -1 : 1;
  if (e.ncHR === 'go' && acroOn(e)) { e.ncHR = { ph: 'open' }; }
  if (e.ncHR?.ph === 'open') {   // [acro] 응징 틈: 그 자리에 멈춰 있음
    e.vx *= .5; e.vz *= .5; e.face(t);
    if (e.acroOpen > 0) return true;
    if (acroRetreat(e, t)) { e.ncHR = { ph: 'back', acro: true }; log(g, 'retreat'); return true; }
    e.ncHR = 'go';   // 뒤가 막힘 → 예전처럼 깡충
  }
  if (e.ncHR?.acro && e.ncHR.ph === 'back') {   // [acro] 재주넘기 착지 → 옆으로 (공중제비 또는 옆걸음)
    const up = (LANE.zMax - e.z) > (e.z - LANE.zMin) ? 1 : -1, tz = e.inLane(t.z + up * H.strafe.dz * (Math.random() < .75 ? 1 : -1));
    log(g, 'strafe');
    if (acroStrafe(e, t, tz)) { e.ncHR = { ph: 'roll' }; return true; }
    e.ncHR = { ph: 'strafe', t: rand(...H.strafe.t), tz, x: e.x };
    return true;
  }
  if (e.ncHR?.ph === 'roll') { e.ncHR = null; e.cool = Math.min(e.cool, .15); return false; }   // [acro] 옆 공중제비 착지 → 다시 들어옴
  if (e.ncHR === 'go') {   // 시작: 뒤로 깡충 (주인공 반대쪽)
    const bt = rand(...H.back.t); e.ncHR = { ph: 'back', t: bt, t0: bt, dir: side };
    e.vx = side * e.def.speed * H.back.speed; e.vz = 0;
    if (e.grounded) { e.vy = H.back.hop; e.grounded = false; }
    g.debris.puff(e.x, e.y + .05, e.z, [0xbdb6a6, 0x9c958a], 5, 1.4, .1, .35, -0.1);
    log(g, 'retreat');
    return true;
  }
  const R = e.ncHR; R.t -= dt;
  e.face(t);
  if (R.ph === 'back') {
    const far = (W.keep[1] + H.back.far) * s;
    const bx = e.inScreen(t.x + R.dir * (far + .5), .8);   // [onscreen] 물러나는 자리도 화면 안 — 화면 끝에 닿으면 바로 옆걸음으로
    if (e.grounded) e.moveToward(bx, e.z, e.def.speed * H.back.speed);
    if (R.t <= 0 || Math.abs(t.x - e.x) >= far || (Math.abs(bx - e.x) < .25 && (R.t0 ?? 0) - R.t > .2)) {   // 채찍 거리 → 옆걸음 (깊이 쪽 넓은 쪽으로, 주인공 라인에서 비켜남)
      const up = (LANE.zMax - e.z) > (e.z - LANE.zMin) ? 1 : -1;
      R.ph = 'strafe'; R.t = rand(...H.strafe.t); R.tz = e.inLane(t.z + up * H.strafe.dz * (Math.random() < .75 ? 1 : -1)); R.x = e.x;
      log(g, 'strafe');
    }
    return true;
  }
  if (R.ph === 'strafe') {
    e.moveToward(e.inScreen(R.x, .8, R.tz), R.tz, e.def.speed * H.strafe.speed);   // [onscreen] 옆걸음 끝 자리의 화면 폭으로
    if (R.t <= 0 || Math.abs(e.z - R.tz) < .12) { e.ncHR = null; e.cool = Math.min(e.cool, .15); }   // 다시 들어옴
    return true;
  }
  e.ncHR = null; return false;
}
// [morelaugh] 근처(F.more.near m) 채찍 여전사 중 가까운 순으로 최대 o.n명이 o.p 확률로 웃음 (o가 숫자면 한 명, 그 확률)
function laughNear(g, at, o) {
  const P = typeof o === 'number' ? o : o.p, n = typeof o === 'number' ? 1 : o.n;
  const ws = g.enemies.filter(e => e.def?.ai === 'ncwhip' && !e.dead && e.state !== 'down' && e.state !== 'ko' && Math.hypot(e.x - at.x, e.z - at.z) < F.more.near)
    .sort((a, b) => Math.abs(a.x - at.x) - Math.abs(b.x - at.x)).slice(0, n);
  ws.forEach((e, i) => { if (Math.random() < P) setTimeout(() => ncLaugh(e), i * 260); });   // 둘째는 살짝 늦게 (돌림노래처럼)
}
// 웃음 '오호호호호!!': 머리 위 작은 분홍 글씨 + 목소리 (scream.js laugh — 꺼져 있으면 글씨만)
function ncLaugh(e) {
  const g = e.game, L = F.laugh;
  if (e.dead || e.remove) return;
  if (e.ncLaughT != null && g.time - e.ncLaughT < L.textGap) return;
  e.ncLaughT = g.time;
  g.texts.add(e.x, e.y + 2.15 * e.scale, e.z, L.text, 'laugh');
  g.laugh?.(e);
  log(g, 'laugh');
}
// 감전 응징 광란 (ATTACKS.ncPunish): 두 팔로 미친 듯 연타 — 채찍 '딱'은 tick마다, 피해는 hitEvery마다(작게),
// 주인공이 감전 경직인 동안 계속(최대 NIGHTCLUB_FOES.punish.maxT), 끝에 한 대 크게 넘어뜨림
function frenzyActive(e, a, dt) {
  const g = e.game, d = a.def, p = g.player, end = d.startup + d.active, el = a.t - d.startup;
  if (!a.frenzy) { a.frenzy = true; a.dmgT = 0; ncLaugh(e); log(g, 'frenzy'); }
  a.tickT = (a.tickT ?? 0) - dt;
  if (a.tickT <= 0) {   // 딱! (양손 번갈아 — 채찍 끝 + 반대쪽 허공에도 불꽃)
    a.tickT = d.tick;
    const tp = whipTip(e); crack(g, tp[0], tp[1] + (Math.random() - .5) * .6, tp[2], 5);
    log(g, 'frenzyCrack');
  }
  const stunned = (p.ncStunT ?? 0) > 0 || (p.shockT ?? 0) > 0;
  const done = el >= F.punish.maxT - .02 || (el > .45 && !stunned);
  a.dmgT -= dt;
  if (a.dmgT <= 0 || done) {
    a.dmgT = d.hitEvery; a.hit.clear();
    const had = a.hit.has(p);
    tryHits(g, e, done ? { def: { ...d, knockdown: true, knock: 4.5, dmg: d.dmg * 2.2, launch: 3.5 }, hit: a.hit } : a);
    if (!had && a.hit.has(p)) log(g, 'flurryHit');
  }
  if (done) { a.t = end; e.ncPunishCd = g.time + F.punish.cd; return true; }
  a.t = Math.min(a.t, end - .1);
  return true;
}

// 처음 한 번: 손에 채찍 (constructor에서 이미 들었으면 그대로), 조련 대장은 묶인 돼지를 데려옴
function initWhip(e) {
  e.ncInit = true;
  const g = e.game;
  if (e.def.nc === 'tamer') {
    const Lh = F.whip.tamer.leash; e.ncLeash = [];
    for (let i = 0; i < Lh.n; i++) {
      const pig = g.spawnEnemy(i % 2 ? 'nc_pigring' : 'nc_pig', e.x > g.camX ? 1 : -1);
      pig.x = e.x - e.facing * (F.leashBack + i * .55) * e.scale; pig.z = clamp(e.z + (i - 1) * .75, LANE.zMin + .2, LANE.zMax - .2);
      const fy = g.floorAt(pig.x, pig.z); if (fy > -90) { pig.y = fy; pig.groundY = fy; }
      pig.leash = e; pig.leashSlot = i; pig.facing = e.facing;
      e.ncLeash.push(pig);
    }
    log(g, 'leashSpawn');
  }
}
// 지금 감전 응징하러 가는 여전사 수
function punishers(g) { let n = 0; for (const e of g.enemies) if (e.ncPunishing && !e.dead) n++; return n; }
// 지금 목표에게 덤비는 돼지 수
function pigBusy(g, t, self) { let n = 0; for (const e of g.enemies) if (e !== self && isPig(e) && !e.dead && e.state === 'attack' && e.target === t) n++; return n; }
function pitAhead(g, e, dir) { return [1, 2, 3].some(k => g.floorAt(e.x + dir * k, e.z) < -90); }
// 가장 가까운 관객 (팀 neutral, 살아 있고 서 있는)
function nearestDancer(g, e, r) {
  let best = null, bd = r;
  for (const a of g.actors) {
    if (a.team !== 'neutral' || !live(a) || a.ncHeldBy || a.state === 'down' || a.state === 'dying' || a.state === 'headless') continue;
    if (Math.abs(a.y - e.y) > .6) continue;
    const d = Math.hypot(a.x - e.x, (a.z - e.z) * 1.3);
    if (d < bd) { best = a; bd = d; }
  }
  return best;
}
// 톱모델 런웨이 걷기: 구역 가운데를 기준으로 왕복, 끝에서 잠깐 멈춰 포즈 (주인공 쪽을 봄)
function strut(e, dt, S) {
  const g = e.game, cx = g.lock?.cx ?? e.ncAnchor ?? (e.ncAnchor = e.x);
  e.strutT = (e.strutT ?? rand(...S.every)) - dt;
  if (e.poseT > 0) { e.poseT -= dt; e.vx *= .7; e.vz *= .7; e.wantMove = false; return; }
  if (e.strutT <= 0) { e.strutT = rand(...S.every); e.poseT = rand(...S.pose); e.strutDir = -(e.strutDir ?? 1); log(g, 'pose'); return; }
  e.strutDir ??= 1;
  const tz = e.inLane(g.player.z), tx = e.inScreen(cx + e.strutDir * S.span, 1.5, tz);   // [onscreen] 깊이마다 다른 화면 폭
  if (Math.abs(tx - e.x) < .3) e.strutDir = -e.strutDir;
  e.moveToward(tx, tz, e.def.speed * S.speed);
  e.facing = sign(tx - e.x) || e.facing;
}

// 돼지에게 채찍질: 붉게 광분 + 꽥 + 잠깐 뒤 돌진
function whipPig(e, pig, delay = F.pigCrack.delay) {
  const g = e.game;
  pig.leash = null; pig.mad = true; pig.enraged = Math.max(pig.enraged ?? 0, (pig.def.nc === 'champ' ? F.champ : F.pig).rage.time);
  pig.ncChargeAt = g.time + delay; pig.ncChain = 0; pig.ncDaze = 0; pig.ncSkid = null; pig.spasm = 1; pig.flash = .12;
  if (pig.state === 'attack') pig.interrupt();
  crack(g, pig.x - pig.facing * .3 * pig.scale, pig.y + .8 * pig.scale, pig.z + .1, 14);
  g.bleed(pig.x - pig.facing * .3 * pig.scale, pig.y + .8 * pig.scale, pig.z + .15, e.facing, 4);
  g.scream?.('squeal', pig, true);
  g.texts.add(pig.x, pig.y + 1.5 * pig.scale, pig.z, '광분', 'back');
  log(g, 'pigCrack');
}

// ================================================================ 공격 진행 (true = 일반 판정 건너뜀)
function ncActive(e, a, dt) {
  const d = a.def, g = e.game;
  switch (d.nc) {
    case 'lash': {   // 채찍 한 번: 첫 프레임에 '딱', 판정 구간 동안 맞힘
      if (!a.cracked) { a.cracked = true; const tp = whipTip(e); crack(g, tp[0], tp[1], tp[2], d.knockdown ? 14 : 8); if (d.knockdown) g.shake(.12); }
      const had = a.hit.has(g.player);
      tryHits(g, e, a);
      if (!had && a.hit.has(g.player)) { log(g, 'lashHit'); e.ncLanded = g.time; if (Math.random() < F.more.onHit) ncLaugh(e); if (d.hang != null) log(g, 'airHit'); }   // [acro] 맞힌 시각 (재주넘어 빠지며 깔깔)
      return true;
    }
    case 'flurry': {   // 응징·쌍채찍 연타: tick마다 판정을 새로, 마지막 한 번은 넘어뜨림
      if (d.hitEvery) return frenzyActive(e, a, dt);   // 감전 응징 광란 (ncPunish)
      a.tickT = (a.tickT ?? 0) - dt;
      if (a.tickT > 0) return true;
      a.tickT = d.tick; a.hit.clear(); a.n = (a.n || 0) + 1;
      const last = a.n >= Math.floor(d.active / d.tick);
      const tp = whipTip(e); crack(g, tp[0], tp[1], tp[2], 6);
      const had = a.hit.has(g.player);
      tryHits(g, e, last ? { def: { ...d, knockdown: true, knock: 4.5, dmg: d.dmg * 1.6, launch: 3.5 }, hit: a.hit } : a);
      if (!had && a.hit.has(g.player)) { log(g, 'flurryHit'); e.ncLanded = g.time; if (Math.random() < F.more.onHit) ncLaugh(e); }
      return true;
    }
    case 'kick': {   // [acro] 발차기: 판정은 보통대로, 맞힌 시각만
      const had = a.hit.has(g.player);
      tryHits(g, e, a);
      if (!had && a.hit.has(g.player)) { log(g, 'kickHit'); e.ncLanded = g.time; if (Math.random() < F.more.onHit) ncLaugh(e); }
      return true;
    }
    case 'wrap': return wrapActive(e, a, dt);
    case 'pig': {
      if (a.done) return true;
      a.done = true;
      const pig = e.ncPigTarget;
      if (live(pig) && Math.abs(pig.x - e.x) < d.range[1] * e.scale + .5 && Math.abs(pig.z - e.z) < d.depth + .3) whipPig(e, pig);
      else { const tp = whipTip(e); crack(g, tp[0], tp[1], tp[2]); }
      return true;
    }
    case 'release': {   // 조련 대장: 묶인 돼지를 차례로 풀어 연속 돌진
      if (a.done) return true;
      a.done = true;
      const tied = (e.ncLeash ?? []).filter(o => live(o) && o.leash === e);
      tied.forEach((pig, i) => whipPig(e, pig, F.pigCrack.delay + i * F.whip.tamer.leash.gap));
      g.shake(.1); g.scream?.('roar', e, true);
      log(g, 'release'); g.ncLog.released = (g.ncLog.released || 0) + tied.length;
      return true;
    }
    case 'grab': return grabActive(e, a, dt);
    case 'bomb':
      if (!a.done) { a.done = true; throwBomb(e, 0); }
      return true;
    case 'volley': {   // 대장 연발: active 동안 gap 간격으로 n개
      const V = F.captain.volley;
      a.n ??= 0;
      while (a.n < V.n && a.t - d.startup >= a.n * V.gap) { throwBomb(e, a.n); a.n++; }
      if (a.n === 1) log(g, 'volley');
      return true;
    }
    case 'ram': return bullActive(e, a, dt);   // 황소 돌진
    case 'pin': return pinActive(e, a, dt);
  }
  return false;
}

// 레게 감아 당기기: 채찍이 날아가 몸에 감기면 끌어와 바닥에 내동댕이
function wrapActive(e, a, dt) {
  const g = e.game, d = a.def, W = F.wrap, end = d.startup + d.active;
  const hp = handPos(e);
  if (!a.shot) { a.shot = { phase: 'out', dist: 0, t: 0, x: hp[0], y: hp[1], z: e.z }; e.ropeHide = true; if (!g.whipOn?.()) g.sfx?.('swing'); log(g, 'wrap'); }   // [whipsfx] 새 채찍 소리면 '휙'은 예고 끝에서 이미 냄
  const s = a.shot; s.t += dt;
  if (s.phase === 'out') {
    s.dist += 16 * dt; s.x = hp[0] + e.facing * s.dist; s.y = hp[1]; s.z = e.z;
    for (const v of g.actors) {
      if (v.team !== 'hero' || !live(v) || v.hidden || ['down', 'getup', 'ko'].includes(v.state) || v.invuln > 0) continue;
      if (Math.abs(v.x - s.x) > .3 + v.radius || Math.abs(v.z - s.z) > .45) continue;
      const ok = applyHit(g, v, { attacker: e, dmg: d.dmg * e.power, knock: 0, dir: e.facing, zone: 'mid', sever: 0, hitstun: 9, hitstop: .06, shake: .08 });
      if (!ok || v.state !== 'hurt') continue;
      s.phase = 'pull'; s.victim = v; s.t = 0; crack(g, v.x, v.y + 1.1, v.z + .1, 10);
      g.texts.add(v.x, v.y + 2.3, v.z, '감김', 'back');
      log(g, 'wrapHit'); break;
    }
    if (s.phase === 'out' && s.dist >= d.range[1] * e.scale) s.phase = 'back';
  } else if (s.phase === 'pull') {
    const v = s.victim, tx = e.x + e.facing * 1.0 * e.scale;
    if (!live(v) || v.state !== 'hurt' || s.t > W.maxT) { if (live(v) && v.state === 'hurt') v.hitstun = v.st + .15; s.phase = 'back'; }
    else {
      const step = Math.min(Math.abs(tx - v.x), W.pull * dt) * sign(tx - v.x), nx = v.x + step;
      if (!g.wallAt(nx, v.z, v.y) && g.floorAt(nx, v.z) > -90) v.x = nx;
      v.z += (e.z - v.z) * Math.min(1, dt * 6); v.vx = v.vz = 0;
      s.x = v.x; s.y = v.y + 1.1 * v.scale; s.z = v.z;
      if (Math.abs(tx - v.x) < .15) {   // 다 끌어옴 → 머리 위로 휘둘러 바닥에 내동댕이
        applyHit(g, v, { attacker: e, dmg: 12 * e.power, knock: 4.5, dir: -e.facing, zone: 'high', mode: 'cut', sever: 1, knockdown: true, launch: 5, hitstop: .12, shake: .25 });
        g.shake(.2); crack(g, v.x, v.y + .3, v.z, 16); g.sfx?.('heavy');
        log(g, 'wrapSlam'); s.phase = 'back'; s.dist = Math.abs(s.x - hp[0]);
      }
    }
  } else {   // 감아 들임
    s.dist = Math.max(0, (s.dist ?? Math.abs(s.x - hp[0])) - 20 * dt); s.x = hp[0] + e.facing * s.dist; s.y = hp[1]; s.z += (e.z - s.z) * Math.min(1, dt * 8);
    if (s.dist <= 0) { s.done = true; e.ropeHide = false; }
  }
  if (!s.done) a.t = Math.min(a.t, end - .1);
  return true;
}

// 문지기: 관객을 머리 위로 들었다가(active 동안) 주인공 쪽으로 던짐 → 날아가는 몸에 맞으면 넘어짐
function grabActive(e, a, dt) {
  const g = e.game, d = a.def, s = e.scale;
  if (!a.grabbed) {
    a.grabbed = true;
    const v = e.ncGrabTarget;
    if (live(v) && !v.ncHeldBy && Math.abs(v.x - e.x) < F.whip.gate.grab.reach * s + .6 && Math.abs(v.z - e.z) < .7) { a.body = v; v.ncHeldBy = e; v.interrupt?.(); log(g, 'grab'); g.scream?.('pain', v, true); }
  }
  const v = a.body;
  if (!v) return true;
  if (!live(v)) { v.ncHeldBy = null; a.body = null; return true; }
  const u = (a.t - d.startup) / d.active;
  if (u < .82) {   // 머리 위로 번쩍 (버둥)
    const tg = e.target ?? g.player; if (tg) e.facing = sign(tg.x - e.x) || e.facing;   // 든 채로 주인공 쪽으로 돌아섬
    v.x = e.x + e.facing * .1; v.z = e.z + .05; v.y = e.y + (1.4 + Math.min(1, u * 3) * .9) * s; v.vx = v.vy = v.vz = 0; v.grounded = false;
    if (v.state !== 'hurt') v.setState('hurt'); v.hitstun = 99; v.writhe?.(1);
    return true;
  }
  // 던짐: 주인공 쪽으로 (날아가는 몸 — 맞은 주인공 편은 넘어짐)
  const T = F.throwBody, dir = e.facing;
  v.ncHeldBy = null; a.body = null;
  v.x = e.x + dir * .6 * s; v.hitstun = 0;
  applyHit(g, v, { attacker: e, dmg: 4, knock: T.knock, dir, zone: 'all', knockdown: true, launch: T.launch, sever: .5, hitstop: .05, shake: .15 });
  (g.ncThrown ??= []).push({ body: v, owner: e, dir, t: 0, hit: new Set() });
  g.sfx?.('heavy'); log(g, 'throwBody');
  return true;
}

// ================================================================ 황소 돌진 (애완돼지·챔피언 — NIGHTCLUB_FOES.bull)
// 예고(앞발로 땅 긁기·몸 흔들기·콧김) 뒤 출발: 가속해 최고 속도로, 처음 0.2초만 라인을 따라 휘고 그 뒤엔 곧은 줄.
// 길 위 몸은 모두 날려 버림(주인공·펄리수 = 크게 떠서 날아가 넘어짐, 적·관객도). 목표를 지나치면 미끄러지며 멈춰 돌아섬(틈), 벽·기둥·구덩이·잠긴 화면 끝에 박으면 오래 멍함.
const DUST = [0xbdb6a6, 0x9c958a, 0x8a8478];
function dust(g, e, n = 1, k = 1) { g.debris.puff(e.x - e.facing * .55 * e.scale, e.y + .06, e.z + (Math.random() - .5) * .4, DUST, n, 1.6 * k, .13 * e.scale, .45, -0.15); }
function bullActive(e, a, dt) { bullStep(e, a, dt, false); return true; }
// 한 프레임 질주. 멈춰야 하면 a.t를 끝으로 보내고 미끄러짐·멍함을 걸어 둠 (pin = 챔피언: 주인공은 따로 받음)
function bullStep(e, a, dt, pin) {
  const g = e.game, d = a.def, B = F.bull, end = d.startup + d.active, p = g.player;
  if (!a.run) {
    const t = e.target ?? p;
    a.run = { v: 2, t: 0, dir: e.facing, tx: t.x, px: e.x };
    e.armorAcc = -B.runArmor;   // [onscreen] 질주 중엔 주먹 한두 대로 안 끊김 (예전: 돼지 앞에서 잽을 치면 돌진이 끊겨 안 날아감)
    g.scream?.('squeal', e, true); g.sfx?.('heavy'); g.shake(B.rumble * 1.5); log(g, 'ram');
    dust(g, e, 10, 1.6);
  }
  const R = a.run; R.t += dt;
  const top = B.top * (e.enraged > 0 ? B.rageTop : 1) * (e.def.nc === 'champ' ? B.champTop : 1) * e.legFactor();
  R.v = Math.min(top, R.v + B.accel * dt);
  e.facing = R.dir; e.vx = R.dir * R.v;
  e.vz = R.t < B.home && e.target ? clamp((e.target.z - e.z) * B.homeRate, -2.4, 2.4) : 0;   // 처음 잠깐만 휨
  // 흙먼지 꼬리 · 가까우면 땅이 울림
  if (Math.random() < .9) dust(g, e, 1 + (R.v > 9 ? 1 : 0));
  if (Math.abs(p.x - e.x) < B.near && Math.random() < .5) g.shake(B.nearShake);
  // 길 위 몸 날리기 (챔피언은 주인공을 따로 받음)
  bullHits(e, a, R.dir, pin);
  // 앞이 막힘: 벽·기둥·구덩이·잠긴 화면 끝 → 박고 멍함
  const ax = e.x + R.dir * 1.0 * e.scale;
  // [onscreen] 화면 끝(보이지 않는 벽, 깊이마다 다른 폭): 잠긴 구역이면 예전처럼 박고 멍함, 자유 스크롤이면 구덩이 앞처럼 급정거
  const sb = g.screenBounds?.(e);
  const scr = sb ? (R.dir > 0 ? e.x >= sb[1] - .05 : e.x <= sb[0] + .05) : false;
  const edge = scr && !!g.lock;
  if (g.wallAt(ax, e.z, e.y) || g.floorAt(ax, e.z) < -90 || scr) {
    e.vx = 0; a.t = end;
    const pit = (g.floorAt(ax, e.z) < -90 && !g.wallAt(ax, e.z, e.y) && !edge) || (scr && !edge);
    if (pit) { bullStop(e, false); e.ncSkid = { v: 0, dir: R.dir }; log(g, 'pitStop'); return R; }   // 미끄러짐 0 → 곧바로 돌아섬·틈(광분이면 한 번 더)   // 구덩이 앞: 앞발로 버티며 급정거
    e.ncDaze = B.wall.daze; e.ncDazeWall = true; e.ncSkid = null; e.ncChain = 0;
    e.hp = Math.max(1, e.hp - B.wall.dmg); e.flash = .15; e.spasm = 1;
    g.debris.puff(ax, e.y + .7 * e.scale, e.z, [0x6a6460, 0x8a847c, 0x4a4440], 16, 2.4, .15, .5, 0.2);
    g.debris.sparks(ax, e.y + .9 * e.scale, e.z, 0xfff3c0, 10, 3);
    g.sfx?.('crush'); g.shake(.3); g.scream?.('pain', e, true);
    log(g, 'wallStun');
    return R;
  }
  // 목표를 지나침 / 너무 오래 → 미끄러지며 멈춤
  if ((e.x - R.tx) * R.dir > B.overshoot || R.t > B.maxT) {
    a.t = end;
    if (!a.hit.has(p)) log(g, 'overshoot');
    bullStop(e, true);
    return R;
  }
  a.t = Math.min(a.t, end - .1);
  return R;
}
// 돌진 끝: 남은 속도로 미끄러짐(skid) → 돌아서서 헐떡이는 틈. 광분한 돼지는 곧바로 한 번 더
function bullStop(e, skid) {
  const R = e.attack?.run, B = F.bull;
  e.ncSkid = skid && R ? { v: R.v, dir: R.dir } : null;
  if (!skid) e.vx = 0;
  e.ncDazeWall = false;
}
function bullHits(e, a, dir, skipHero) {
  const g = e.game, d = a.def, B = F.bull, R = a.run;
  // [onscreen] 쓸고 지나간 구간 전체로 판정 (지난 프레임 자리 → 지금 코끝): 빠른 질주가 프레임 사이로 몸을 건너뛰지 않게
  const x0 = R?.px ?? e.x;
  for (const v of g.actors) {
    if (v === e || !live(v) || v.hidden || a.hit.has(v) || v.ncHeldBy || ['down', 'getup', 'ko', 'dying'].includes(v.state) || v.invuln > 0) continue;
    if (v.leash) continue;                                           // 묶인 돼지는 지나감
    const rx = (v.x - e.x) * dir, rx0 = (v.x - x0) * dir;
    if (rx0 < -.3 || rx > d.range[1] * e.scale + v.radius || Math.abs(v.z - e.z) > d.depth || Math.abs(v.y - e.y) > 1.2) continue;
    const hero = v.team === 'hero';
    if (hero && skipHero && v === g.player) continue;
    const H = hero ? B.hit : B.other;
    const ok = applyHit(g, v, { attacker: e, dmg: H.dmg * e.power, knock: H.knock, dir, zone: 'mid', mode: 'crush', knockdown: true, launch: H.launch, sever: .3, hitstop: H.hitstop, shake: H.shake });
    // [onscreen] 맞힌 몸만 '맞음'으로 기록 (예전: 판정 전에 기록 → 숄더 태클 무적 등으로 한 번 안 맞으면 그 돌진 내내 다시 안 맞고 몸에 밀리기만 했음)
    if (!ok) { if (!hero) a.hit.add(v); continue; }
    a.hit.add(v);
    v.flung?.hit.add(e);   // 날려 보낸 몸이 돌진하는 돼지 자신을 다시 치지 않게 (돌진이 끊기지 않음)
    if (v.state === 'down') { v.vx = dir * H.knock; v.vy = H.launch; v.grounded = false; }   // 위로 크게 떠서 멀리 (applyHit은 높이 뜰 때 수평을 줄여서 다시 넣음)
    g.debris.puff(v.x, v.y + .8, v.z, DUST, 8, 2.2, .14, .4, 0);
    if (hero) { g.sfx?.('thud'); g.texts.add(v.x, v.y + 2.3, v.z, '들이받힘', 'back'); if (v === g.player) { log(g, 'ramHit'); g.ncLog.ramLaunchY = v.vy; } }
    else log(g, 'ramPlough');
  }
  if (R) R.px = e.x;
}
// 미끄러짐·멍함 (ncpig 첫머리 — 공격이 끝난 뒤)
function bullAfter(e, dt) {
  const g = e.game, B = F.bull, sk = e.ncSkid;
  if (sk) {
    sk.v = Math.max(0, sk.v - B.skid.decel * dt);
    e.vx = sk.dir * sk.v; e.vz = 0; e.facing = sk.dir;
    const ax = e.x + sk.dir * 1.0 * e.scale;
    if (g.wallAt(ax, e.z, e.y) || g.floorAt(ax, e.z) < -90) sk.v = 0;
    const sb = g.screenBounds?.(e); if (sb && (sk.dir > 0 ? e.x >= sb[1] - .05 : e.x <= sb[0] + .05)) sk.v = 0;   // [onscreen] 화면 끝(보이지 않는 벽)에서 멈춤
    if (Math.random() < .8) { g.debris.puff(e.x + sk.dir * .5 * e.scale, e.y + .05, e.z, DUST, 2, 2.0, .14, .5, -0.1); }
    if (sk.v <= 0) {   // 다 멈춤: 돌아섬 → 틈 (광분이면 바로 한 번 더)
      e.ncSkid = null; e.vx = 0; e.facing = -sk.dir; log(g, 'skidStop');
      if (e.enraged > 0 && (e.ncChain ?? 0) < B.chain) { e.ncChain = (e.ncChain ?? 0) + 1; e.ncChargeAt = g.time + B.chainGap; log(g, 'chain'); }
      else { e.ncChain = 0; e.ncDaze = B.skid.daze; }
    }
    return true;
  }
  if (e.ncDaze > 0) {   // 헐떡임(틈) / 벽에 박아 멍함(머리 위로 불꽃이 뱅뱅)
    e.ncDaze -= dt; e.vx *= .6; e.vz *= .6;
    if (e.ncDazeWall && Math.random() < dt * 10) { const an = g.time * 9; g.debris.sparks(e.x + Math.cos(an) * .35, e.y + 1.15 * e.scale, e.z + Math.sin(an) * .25, 0xfff3a0, 1, .6); }
    if (Math.random() < dt * 4) g.debris.puff(e.x + e.facing * .7 * e.scale, e.y + .5 * e.scale, e.z, [0xffffff, 0xe6e6e6], 1, .7, .08, .4, -0.6);
    if (e.ncDaze <= 0) e.ncDazeWall = false;
    return true;
  }
  return false;
}

// 챔피언 애완돼지: 주인공을 받아 화면 끝(또는 벽)까지 밀어붙여 짓이김. 못 받으면 보통 박치기처럼 길 위를 침
function pinActive(e, a, dt) {
  const g = e.game, d = a.def, C = F.champ, p = g.player, end = d.startup + d.active;
  if (!a.pinned) {   // 황소 돌진 그대로 (가속·곧은 줄·길 위 몸 날리기·지나치면 미끄러짐) — 주인공을 받으면 밀어붙이기로
    const R = bullStep(e, a, dt, true);
    if (a.t >= end) return true;
    const rx = (p.x - e.x) * R.dir;
    if (live(p) && !['down', 'getup', 'ko'].includes(p.state) && p.invuln <= 0 && rx > -.2 && rx < d.range[1] * e.scale + p.radius && Math.abs(p.z - e.z) < d.depth) {
      const ok = applyHit(g, p, { attacker: e, dmg: d.dmg * e.power, knock: 0, dir: R.dir, zone: 'mid', sever: 0, hitstun: 9, hitstop: .1, shake: .25 });
      if (ok && p.state === 'hurt') { a.pinned = p; a.pinT = 0; a.edgeX = (g.lock?.cx ?? g.camX) + R.dir * ((g.halfAt?.(p.z) ?? g.viewHalf) - C.edge);   // 받은 순간의 화면 끝 (카메라가 따라가도 그 자리)
        g.texts.add(p.x, p.y + 2.3, p.z, '밀려남', 'back'); g.sfx?.('thud'); log(g, 'pinHit'); }
    }
    return true;
  }
  const blocked = g.floorAt(e.x + e.facing * 1.1 * e.scale, e.z) < -90 || g.wallAt(e.x + e.facing * 1.1 * e.scale, e.z, e.y);
  // 밀어붙이는 중: 주인공을 머리 앞에 붙인 채 질주 → 화면 끝·벽에 닿으면 짓이김
  a.pinT += dt;
  e.vx = e.facing * Math.max(6, a.run?.v ?? 8); e.vz = 0;
  if (Math.random() < .7) dust(g, e, 1);
  const px = e.x + e.facing * (1.0 * e.scale + p.radius), edge = a.edgeX;
  const wall = g.wallAt(px + e.facing * .4, p.z, p.y) || g.floorAt(px + e.facing * .4, p.z) < -90 || blocked;
  const atEdge = (px - edge) * e.facing >= 0 || wall;
  if (!live(p) || p.state !== 'hurt') { a.pinned = null; a.t = end; return true; }
  p.x = atEdge ? p.x : px; p.z += (e.z - p.z) * Math.min(1, dt * 6); p.vx = p.vz = 0; p.hitstun = p.st + .3;
  if (Math.random() < .6) g.debris.puff(p.x, p.y + .05, p.z, [0xbdb6a6, 0x9c958a], 1, 1.4, .12, .35, -0.1);
  if (atEdge || a.pinT > C.maxT) {
    e.vx = 0;
    const K = C.crush;
    applyHit(g, p, { attacker: e, dmg: K.dmg * e.power, knock: K.knock, dir: -e.facing, zone: 'mid', mode: 'crush', sever: .5, knockdown: true, launch: K.launch, hitstop: .16, shake: .45 });
    g.bleed(p.x + e.facing * .2, p.y + 1.0, p.z + .15, -e.facing, 14); p.addBlood?.('torso', .4);
    g.debris.puff(p.x + e.facing * .4, p.y + .9, p.z, [0x6a6460, 0x8a847c, 0x4a4440], 18, 2.6, .16, .45, 0.3);
    g.sfx?.('crush'); g.shake(.4);
    log(g, 'pinCrush'); a.pinned = null; a.t = end; e.ncDaze = F.bull.skid.daze;
    return true;
  }
  a.t = Math.min(a.t, end - .1);
  return true;
}

// 전류 폭탄 한 개 던지기 (i: 연발 순서 — 대장은 주인공 둘레로 흩어 던짐)
function throwBomb(e, i) {
  const g = e.game, B = F[e.def.nc] ?? F.bomber, t = e.target ?? g.player;
  const hp = handPos(e);
  const off = B.volley ? B.volley.off[i % B.volley.off.length] : [0, 0];
  let tx = t.x + (t.vx ?? 0) * B.lead + off[0] + rand(-B.spread, B.spread), tz = t.z + (t.vz ?? 0) * B.lead + off[1] + rand(-B.spread, B.spread) * .6;
  tz = clamp(tz, LANE.zMin + .2, LANE.zMax - .2);
  const hw = (g.halfAt?.(tz) ?? g.viewHalf) - .5; tx = clamp(tx, g.camX - hw, g.camX + hw);   // [onscreen] 떨어질 자리도 화면 안 (깊이마다 다른 폭)
  let ty = g.floorAt(tx, tz); if (ty < -90) ty = t.y ?? 0;
  const dist = Math.hypot(tx - hp[0], tz - hp[2]), T = clamp(dist / B.bomb.speed, ...B.bomb.t);
  (g.ncShots ??= []).push({ kind: 'bomb', x0: hp[0], y0: hp[1], z0: hp[2], x: hp[0], y: hp[1], z: hp[2], tx, ty, tz, T, t: 0, arc: B.bomb.arc[0] + dist * B.bomb.arc[1], owner: e, Z: B.zone, spin: 0, phase: 'fly' });
  g.sfx?.('swing'); log(g, 'bomb');
}

// ================================================================ 매 프레임 (game.update — updateFoeShots 다음)
export function updateNcFoes(g, dt) {
  const p = g.player;
  g.ncLaughDancer ??= at => laughNear(g, at, F.more.onDancer);   // [morelaugh] 관객이 죽으면 (nightclub_crowd.js onKilled가 부름)
  // 감전 경직: 전기 바닥에 막 감전되면 응징 창이 열림
  if (p) { if (p.shockT > .5 && !p.dead) { if (!(p.ncStunT > 0)) { log(g, 'heroStun'); laughNear(g, p, F.more.onShock); } p.ncStunT = F.punish.window; } else if (p.ncStunT > 0) p.ncStunT -= dt; }
  // [morelaugh] 주인공이 넘어지면 근처 여전사들이 깔깔
  if (p) { const down = p.state === 'down' && !p.dead; if (down && !p.ncWasDown) laughNear(g, p, F.more.onDown); p.ncWasDown = down; }
  const tags = [];
  for (const e of g.enemies) {
    if (!e.def?.nc) continue;
    if (isPig(e)) {   // 경련 가라앉음 · 돌진 예고 중엔 라인을 맞춤
      e.spasm = Math.max(e.enraged > 0 ? .45 : 0, (e.spasm ?? 0) - dt * 2.2);
      if (e.state === 'attack' && e.attack && (e.attack.def.nc === 'ram' || e.attack.def.nc === 'pin') && e.attackPhase() === 'startup') {   // 황소 예고: 라인 맞추기 · 콧김 · 앞발 흙먼지 · 끝에 땅울림
        const B = F.bull, at = e.attack, s = e.scale;
        if (e.target) e.vz = clamp((e.target.z - e.z) * 4, -2.6, 2.6);
        e.vx = 0;
        if (Math.random() < dt * B.snort) g.debris.puff(e.x + e.facing * .85 * s, e.y + .5 * s, e.z, [0xffffff, 0xe6e6e6, 0xd8d8d8], 3, 1.4, .09, .45, -0.7);
        if (Math.random() < dt * 6) g.debris.puff(e.x + e.facing * .45 * s, e.y + .04, e.z + .15, DUST, 1, 1.4, .1, .35, -0.1);
        if (!at.rumbled && at.t > at.def.startup - .2) { at.rumbled = true; g.shake(B.rumble); g.sfx?.('thud'); }
      }
    }
    if (e.ropeHide && !(e.state === 'attack' && e.attack?.def.nc === 'wrap')) e.ropeHide = false;
    if (e.def.female) fvoiceTick(e);   // [fvoice] 공격 시작 기합 · 재주넘기 '흡!'/회피 비웃음 · 맞힌 뒤 비웃음 (config.js FVOICE.cues)
    if (isWhip(e)) {
      acroTick(g, e, dt);   // [acro] 재주넘기·순간 돌진·회피·잔상
      if (e.state === 'attack' && e.attack?.def.flex && !e.attack.tellFx && e.parts.handF.alive) {   // [acro] 채찍 예고: 손에 작은 불꽃 (빨라진 예고를 눈으로 읽게)
        e.attack.tellFx = true; const hp = handPos(e); g.debris.sparks(hp[0], hp[1] + .1, hp[2] + .05, 0xffd6f2, 4, 1.2);
      }
    }
    if (isWhip(e) && e.state === 'attack' && e.attack && !e.attack.whipSw && ['lash', 'flurry', 'wrap', 'pig', 'release'].includes(e.attack.def.nc) && e.attack.t >= e.attack.def.startup - (g.whipLead ?? .16)) { e.attack.whipSw = true; g.whip?.('swing'); }   // [whipsfx] 채찍 '휙' (예고 끝 직전)
    if (e.def.master && !e.dead && !e.remove && Math.abs(e.x - g.camX) < g.viewHalf + 1) tags.push({ id: e, x: e.x, y: e.y + F.tagY * e.scale, z: e.z, text: e.def.name });
    if (e.def.nc === 'topmodel' && !e.dead && g.stage?.nightclub) { const nc = g.stage.nightclub; nc.focusT = Math.max(nc.focusT ?? 0, N.master.focus - .4); nc.focusType = e.type; }   // 톱모델: 핀 조명이 계속 따라다님
  }
  g.texts.setTags?.(tags);
  // 날아가는 전류 폭탄
  if (g.ncShots?.length) {
    for (const s of g.ncShots) {
      if (s.phase === 'fly') {
        s.t += dt; const u = Math.min(1, s.t / s.T);
        s.x = s.x0 + (s.tx - s.x0) * u; s.z = s.z0 + (s.tz - s.z0) * u; s.y = s.y0 + (s.ty + .2 - s.y0) * u + s.arc * 4 * u * (1 - u); s.spin += dt * 14;
        if (u >= 1) {   // 착지 → 깜빡이다가 전기 바닥
          s.phase = 'land'; s.y = s.ty + .2;
          s.zone = spawnElectricZone(g, s.tx, s.tz, { r: s.Z.r, warn: s.Z.warn, dur: s.Z.dur, stun: s.Z.stun, dmg: s.Z.dmg, owner: s.owner });   // [balance1] dmg
          g.sfx?.('thud'); g.debris.sparks(s.x, s.y, s.z, 0x9fe8ff, 6, 2); log(g, 'bombLand');
        }
      } else if (!s.zone || s.zone.t >= s.zone.warn || s.zone.done) {   // 전기가 흐르기 시작: 폭탄이 터져 사라짐
        g.debris.sparks(s.x, s.y + .2, s.z, 0x9fe8ff, 16, 4.5); g.sfx?.('clang'); g.shake(.06); s.dead = true; log(g, 'zone');
      }
    }
    g.ncShots = g.ncShots.filter(s => !s.dead);
  }
  // 문지기가 던진 관객: 날아가며 주인공 편을 넘어뜨림
  if (g.ncThrown?.length) {
    const T = F.throwBody;
    for (const b of g.ncThrown) {
      const v = b.body; b.t += dt;
      if (v.remove || b.t > 2 || (b.t > .15 && v.grounded)) { b.dead = true; continue; }
      for (const o of g.actors) {
        if (o.team !== 'hero' || b.hit.has(o) || !live(o) || o.hidden || ['down', 'getup', 'ko'].includes(o.state)) continue;
        if (Math.abs(o.x - v.x) > o.radius + .5 || Math.abs(o.z - v.z) > .6 || Math.abs(o.y - v.y) > 1.5) continue;
        b.hit.add(o);
        if (applyHit(g, o, { attacker: b.owner, dmg: T.dmg * (b.owner.power ?? 1), knock: T.hitKnock, dir: b.dir, zone: 'mid', knockdown: true, launch: 3.5, sever: .3, hitstop: .08, shake: .2 })) { log(g, 'bodyHit'); g.sfx?.('thud'); }
      }
    }
    g.ncThrown = g.ncThrown.filter(b => !b.dead);
  }
}

// ================================================================ 그리기
// 폭탄 (날아가는 것·착지한 것·던지려고 손에 든 것) — game.render 메시 단계
const BLINK = [.7, 1.0, 1.15, .7];
export function drawNcFoes(g, r) {
  let mesh = null;
  const bomb = () => (mesh ??= getModel(r, 'shock_bomb').mesh);
  for (const s of g.ncShots ?? []) {
    mat4.identity(M); mat4.translate(M, s.x, s.y - .2, s.z); if (s.phase === 'fly') mat4.rotateZ(M, s.spin);
    r.drawMesh(bomb(), M, s.phase === 'land' && Math.floor(g.time * 14) % 2 ? BLINK : undefined);
  }
  for (const e of g.enemies) {   // 폭탄수: 던지기 예고 동안 손에 폭탄
    if (e.def?.ai !== 'ncbomber' || e.state !== 'attack' || !e.attack?.def.nc || e.attackPhase() !== 'startup' || !e.parts.handF.alive) continue;
    const hp = handPos(e, .08);
    mat4.identity(M); mat4.translate(M, hp[0], hp[1] - .2 * e.scale, hp[2]); mat4.scale(M, e.scale, e.scale, e.scale);
    r.drawMesh(bomb(), M, Math.floor(g.time * 10) % 2 ? BLINK : undefined);
  }
}
// 인스턴스 큐브: 폭탄 착지 예고 고리 · 감아 당기는 채찍 · 묶인 돼지 사슬 · 챔피언 가시 갑옷 — game.render 줄 버퍼(채찍·사슬과 같은 버퍼)
const RING = [.45, .95, 1.4], RING_W = [1.3, 1.4, 1.5], LINK = [[.6, .64, .67], [.36, .39, .42]], SPIKE = [.78, .8, .82], PLATE = [.26, .27, .29], PLATE_L = [.4, .41, .43];
const hexRgb = c => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
export function fillNcFoes(g, buf, n, cap) {
  const put = (x, y, z, size, c, k = 1) => { if (n >= cap) return; const o = n * 7; buf[o] = x; buf[o + 1] = y; buf[o + 2] = z; buf[o + 3] = size; buf[o + 4] = c[0] * k; buf[o + 5] = c[1] * k; buf[o + 6] = c[2] * k; n++; };
  const line = (x0, y0, z0, x1, y1, z1, sag, size, cols) => {
    const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0), m = Math.max(2, Math.ceil(len / .1));
    for (let i = 1; i <= m; i++) { const u = i / m; put(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u - Math.sin(u * Math.PI) * sag, z0 + (z1 - z0) * u, size, cols[i % cols.length]); }
  };
  // 폭탄이 떨어질 자리: 파란 점선 고리 (깜빡이며 좁혀짐)
  for (const s of g.ncShots ?? []) {
    if (s.phase !== 'fly') continue;
    const u = s.t / s.T, R = s.Z.r * (1.15 - .15 * u), m = Math.ceil(Math.PI * 2 * R / .2), k = Math.floor(g.time * 12) % 2 ? 1.25 : .6;
    for (let i = 0; i < m; i++) { if ((i + Math.floor(g.time * 10)) % 3 === 0) continue; const an = i / m * Math.PI * 2; put(s.tx + Math.cos(an) * R, s.ty + .04, s.tz + Math.sin(an) * R / 1.15, .07, i % 4 ? RING : RING_W, k); }
    put(s.tx, s.ty + .05, s.tz, .12, RING_W, k);
  }
  for (const e of g.enemies) {
    if (!e.def?.nc || e.hidden) continue;
    // 감아 당기는 채찍 (손 → 채찍 끝 / 감긴 몸)
    const sh = e.state === 'attack' && e.attack?.def.nc === 'wrap' ? e.attack.shot : null;
    if (sh && !sh.done) {
      const hp = handPos(e), f = FLEX[e.weapon?.type] ?? FLEX.nc_whip, C = f.colors.map(hexRgb);
      line(hp[0], hp[1], hp[2], sh.x, sh.y, sh.z, sh.phase === 'pull' ? 0 : .15, f.size[0] * e.scale * .9, C);
      if (sh.phase === 'pull' && sh.victim) for (let i = 0; i < 10; i++) { const an = i / 10 * Math.PI * 2; put(sh.victim.x + Math.cos(an) * .28, sh.victim.y + 1.05 + (i % 3) * .12, sh.victim.z + Math.sin(an) * .2, .08, C[i % 2]); }   // 몸에 감긴 고리
    }
    // 조련 대장의 사슬 줄: 왼손 → 묶인 돼지 목
    if (e.def.nc === 'tamer' && e.ncLeash && !e.dead) {
      const hx = e.x - e.facing * .25 * e.scale, hy = e.y + 1.0 * e.scale;
      for (const pig of e.ncLeash) if (live(pig) && pig.leash === e) line(hx, hy, e.z + .1, pig.x + pig.facing * .55 * pig.scale, pig.y + .62 * pig.scale, pig.z, .3, .06, LINK);
    }
    // 챔피언 애완돼지: 등을 덮은 가시 철판 + 목 둘레 큰 가시
    if (e.def.nc === 'champ' && e.state !== 'dying' && e.fall < .4) {
      const s = e.scale, f = e.facing, y0 = e.y + (e.hopLift ?? 0);
      for (let i = 0; i < 6; i++) {
        const u = -.42 + i * .17, x = e.x + f * u * s, top = y0 + (.74 + .05 * Math.cos(u * 3)) * s;
        put(x, top, e.z, .2 * s, i % 2 ? PLATE : PLATE_L);
        put(x, top + .14 * s, e.z, .07 * s, SPIKE); put(x, top + .2 * s, e.z, .045 * s, SPIKE, 1.2);
        for (const sd of [-1, 1]) { put(x, top - .1 * s, e.z + sd * .17 * s, .14 * s, PLATE); put(x, top - .1 * s, e.z + sd * .27 * s, .05 * s, SPIKE); }
      }
      const nx = e.x + f * .5 * s, ny = y0 + .62 * s;
      for (let i = 0; i < 8; i++) { const an = i / 8 * Math.PI * 2; put(nx, ny + Math.sin(an) * .2 * s, e.z + Math.cos(an) * .22 * s, .06 * s, SPIKE, 1.1); }
    }
  }
  return n;
}

// ================================================================ 자세 (actor.js attackPose의 default — anim 'nc…')
export function ncPose(a, T, at, d, ph) {
  const S = ph === 'startup', A = ph === 'active', t = a.game.time;
  const u = A ? clamp((at.t - d.startup) / d.active, 0, 1) : S ? clamp(at.t / d.startup, 0, 1) : 1;
  switch (d.anim) {
    case 'nclash': case 'ncheavy': {   // 채찍 내려치기: 예고 = 팔을 머리 뒤로 젖혀 채찍을 뒤로 늘어뜨리고 부들부들 → 앞으로 크게 내려침
      const big = d.anim === 'ncheavy', j = Math.sin(t * 44) * .08 * u;
      if (S) { T.armF = 2.95 + j; T.handF = .5; T.grip = .25; T.armB = big ? 2.5 + j : .5; T.handB = big ? .5 : 1.1; T.torso = .24 * u; T.head = -.15; T.twist = -.35 * u; T.legF = .45; T.legB = -.4; T.shinB = -.3; a.poseRate = 24; }
      else if (A) { T.armF = 2.7 - u * (big ? 2.2 : 1.7); T.handF = .15; T.grip = -1.2; T.armB = big ? 2.2 - u * 1.7 : .4; T.handB = .5; T.torso = -.32; T.twist = .3; T.head = .1; T.legF = .6; T.shinF = -.25; T.legB = -.45; T.shinB = -.2; a.poseRate = 60; }
      else { T.armF = big ? .55 : .9; T.handF = .3; T.grip = -1.3; T.armB = .35; T.handB = .8; T.torso = big ? -.3 : -.15; T.legF = .4; T.legB = -.35; a.poseRate = 12; }
      break;
    }
    case 'ncair': {   // [acro] 재주넘기 꼭대기 '딱': 예고 = 공중에서 채찍을 머리 뒤로 (무릎은 반쯤 접음) → 앞으로 내려침, 다리를 펴며 내려옴
      const j = Math.sin(t * 46) * .07;
      if (S) { T.armF = 3.05 + j; T.handF = .45; T.grip = .2; T.armB = 1.7; T.handB = .3; T.torso = .28; T.head = -.2; T.legF = 1.35; T.shinF = -1.9; T.legB = 1.0; T.shinB = -1.7; a.poseRate = 30; }
      else if (A) { T.armF = 2.8 - u * 2.0; T.handF = .1; T.grip = -1.25; T.armB = 1.3; T.handB = .4; T.torso = -.3; T.twist = .25; T.head = .1; T.legF = .85; T.shinF = -.9; T.legB = .2; T.shinB = -1.0; a.poseRate = 60; }
      else { T.armF = .8; T.handF = .3; T.grip = -1.3; T.armB = 1.1; T.handB = .5; T.torso = -.2; T.legF = .75; T.shinF = -.9; T.legB = -.45; T.shinB = -.8; a.poseRate = 16; }   // 웅크려 착지 (틈)
      break;
    }
    case 'ncflip':   // [acro] 앞으로 재주넘어 내려치기: 예고 = 두 팔을 머리 위로 (웅크린 다리) → 착지하며 바닥까지 내려침
      if (S) { T.armF = 3.0; T.handF = .4; T.grip = .2; T.armB = 2.6; T.handB = .4; T.torso = .2; T.head = -.15; T.legF = 1.5; T.shinF = -2.0; T.legB = 1.1; T.shinB = -1.8; a.poseRate = 30; }
      else if (A) { T.armF = 2.8 - u * 2.4; T.handF = .15; T.grip = -1.2; T.armB = 2.3 - u * 1.8; T.handB = .4; T.torso = -.42; T.head = .12; T.legF = .9; T.shinF = -.5; T.legB = -.55; T.shinB = -.4; a.poseRate = 60; }
      else { T.armF = .5; T.handF = .3; T.grip = -1.3; T.armB = .4; T.handB = .7; T.torso = -.38; T.legF = .85; T.shinF = -.9; T.legB = -.55; T.shinB = -.6; a.poseRate = 12; }
      break;
    case 'ncside':   // 빠른 가로 채찍: 몸을 비틀어 젖혔다가 휙
      T.armF = S ? 1.25 : 1.45; T.handF = .1; T.grip = -1.57; T.armB = .6; T.handB = .9;
      T.twist = S ? 1.1 + Math.sin(t * 40) * .05 : A ? 1.1 - u * 2.1 : -.5; T.torso = S ? .12 : -.18;
      T.legF = .4; T.legB = -.32; T.shinB = -.3; a.poseRate = A ? 70 : 30; break;
    case 'ncflurry': case 'nctwin': {   // 응징·쌍채찍: 위아래로 번갈아 마구 내려침 (쌍채찍은 두 팔이 엇갈림)
      if (S) { T.armF = 2.9; T.handF = .5; T.grip = .2; T.armB = d.anim === 'nctwin' ? 2.7 : .6; T.handB = .5; T.torso = .2; T.head = -.2; a.poseRate = 30; break; }
      if (!A) { T.armF = .7; T.handF = .3; T.grip = -1.3; T.armB = .5; T.handB = .7; T.torso = -.1; a.poseRate = 12; break; }
      const k = (at.t - d.startup) / (d.tick || .2), n = Math.floor(k), w = k - n, dn = n % 2 === 0, run = Math.sin(t * 26);
      T.armF = dn ? 2.8 - w * 2.0 : .8 + w * 2.0; T.handF = .15; T.grip = -1.2;
      T.armB = dn ? .8 + w * 2.0 : 2.8 - w * 2.0; T.handB = .15;   // 두 팔 번갈아 (응징 광란은 빈 손도 같이 휘두름)
      T.torso = -.28 + Math.sin(t * 19) * .08; T.head = .15 + Math.sin(t * 31) * (d.hitEvery ? .22 : .1); T.twist = (dn ? .3 : -.3) * (1 - w);   // 광란: 고개를 젖히며 깔깔
      T.legF = .5 + run * .2; T.legB = -.4 - run * .2; T.shinF = -.3; T.shinB = -.4; a.poseRate = 60; break;
    }
    case 'ncwrap':   // 감아 당기기: 예고 = 머리 위로 빙빙 / 던짐 = 팔을 곧게 / 끝 = 뒤로 젖혀 당김
      if (S) { const c = t * 16; T.armF = 2.75 + Math.sin(c) * .35; T.handF = .4 + Math.cos(c) * .3; T.armB = .5; T.handB = 1.0; T.torso = .12; T.twist = Math.sin(c) * .2; T.legF = .4; T.legB = -.35; T.shinB = -.3; a.poseRate = 30; }
      else if (A && !(at.shot?.phase === 'pull')) { T.armF = 1.6; T.handF = 0; T.grip = -1.57; T.armB = .9; T.handB = .6; T.torso = -.3; T.legF = .6; T.shinF = -.2; T.legB = -.5; T.shinB = -.2; a.poseRate = 40; }
      else { T.armF = .9; T.handF = 1.3; T.armB = 1.0; T.handB = 1.3; T.torso = .35; T.head = -.1; T.legF = .15; T.legB = -.6; T.shinB = -.45; a.poseRate = 30; }   // 두 손으로 감아 당김
      break;
    case 'ncbomb':   // 폭탄 던지기: 예고 = 폭탄을 머리 뒤로 / 던짐 = 앞으로 크게 (연발은 팔을 계속 휘두름)
      if (S) { T.armF = 2.9; T.handF = .8; T.armB = 1.0; T.handB = 1.2; T.torso = .25; T.head = -.1; T.legF = .4; T.legB = -.4; a.poseRate = 22; }
      else if (A && d.nc === 'volley') { const w = Math.sin((at.t - d.startup) / F.captain.volley.gap * Math.PI); T.armF = 1.6 + w * 1.2; T.handF = .4; T.armB = 1.6 - w * 1.2; T.handB = .4; T.torso = -.2; a.poseRate = 40; }
      else { T.armF = 1.1; T.handF = 0; T.armB = .4; T.handB = 1.0; T.torso = -.25; T.legF = .5; T.legB = -.3; a.poseRate = 40; }
      break;
    case 'ncgrab':   // 관객 들어 던지기: 예고 = 두 손을 앞으로 뻗어 붙잡음 / 들기 = 머리 위로 번쩍 / 던짐 = 앞으로 내던진 자세
      if (S) { T.armF = T.armB = 1.4; T.handF = T.handB = .3; T.torso = -.3; T.legF = .5; T.shinF = -.4; T.legB = -.4; a.poseRate = 20; }
      else if (A && u < .82) { T.armF = T.armB = 2.95; T.handF = T.handB = .3; T.torso = .2; T.head = -.2; T.legF = .3; T.legB = -.3; a.poseRate = 26; }
      else { T.armF = T.armB = 1.0; T.handF = T.handB = 0; T.torso = -.4; T.legF = .6; T.shinF = -.2; T.legB = -.5; a.poseRate = 40; }
      break;
  }
}

// ================================================================ 무기방 E 키: 나이트클럽 적 소환 순환 (적 공격 자동 켬)
export const LAB_NC_SETS = [
  { name: '모히칸 여전사', list: ['nc_mohawk'] },
  { name: '단발 여전사', list: ['nc_bob'] },
  { name: '레게 여전사', list: ['nc_dreads'] },
  { name: '전류 폭탄수', list: ['nc_shocker'] },
  { name: '애완돼지 + 채찍질', list: ['nc_bob', 'nc_pig', 'nc_pigring'] },
  { name: '감전 응징 (폭탄수 + 채찍 둘)', list: ['nc_shocker', 'nc_mohawk', 'nc_dreads'] },
  { name: '층 주인: 문지기 여전사 (+관객)', list: ['nc_gate'], dancers: 4 },
  { name: '층 주인: 레게머리 조련 대장', list: ['nc_tamer'] },
  { name: "층 주인: 흰 단발 '톱모델'", list: ['nc_topmodel'] },
  { name: '층 주인: 챔피언 애완돼지', list: ['nc_champ'] },
  { name: '층 주인: 모히칸 쌍채찍', list: ['nc_twin'] },
  { name: '층 주인: 폭탄수 대장', list: ['nc_captain'] },
  { name: '여전사 셋 함께 (체술)', list: ['nc_mohawk', 'nc_bob', 'nc_dreads'] },   // [acro]
];
export function labSpawnNcFoes(g, i = null) {
  const L = g.lab; if (!L) return null;
  i = L.ncSet = i ?? ((L.ncSet ?? -1) + 1) % LAB_NC_SETS.length;
  const set = LAB_NC_SETS[i], p = g.player;
  for (const e of g.enemies) if (!e.dead) { e.dead = true; e.remove = true; g.releaseToken(e); }
  for (const a of g.actors) if (a.labDancer) a.remove = true;
  g.ncShots = []; g.ncThrown = [];
  L.attack = true; L.count = 0;
  set.list.forEach((type, k) => {
    const sd = k % 2 ? -1 : 1, e = g.spawnEnemy(type, sd);
    e.x = p.x + sd * (5 + k * .8); e.z = clamp(p.z + (k % 3 - 1) * .8, LANE.zMin + .3, LANE.zMax - .3);
    const fy = g.floorAt(e.x, e.z); if (fy > -90) { e.y = fy; e.groundY = fy; }
    e.facing = -sd;
  });
  if (set.dancers) {   // 문지기 시험: 문지기 옆에 관객 (nightclub_crowd.js Dancer — 순환 참조를 피해 나중에 불러옴)
    import('./nightclub_crowd.js').then(({ Dancer }) => {
      for (let k = 0; k < set.dancers; k++) {
        const x = p.x + 3 + k * .9, z = clamp(p.z + (k % 2 ? -1.2 : 1.2), LANE.zMin + .3, LANE.zMax - .3), fy = g.floorAt(x, z);
        const d = new Dancer(g, x, z, fy > -90 ? fy : 0, k % 2 ? 'f' : 'm', 1000 + k); d.labDancer = true; g.actors.push(d);
      }
    });
  }
  g.banner(`무기방: ${set.name} (E — 다음)`, 1.6);
  return set.name;
}

setAcroHooks({ log, laugh: ncLaugh });   // [acro] 체술 모듈에 횟수 기록·웃음을 넘김
