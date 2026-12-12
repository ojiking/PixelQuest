// 판정 / 데미지 / 부위 파괴 규칙
import { WEAPONS, FIST_SEVER, BLOOD, BERSERK, KIAI, SHIELD_GUARD, DASH_HIT, HIT_ASSIST, PERK_PICK, BURN } from './config.js';
import { sign } from './math.js';
import { hitsExplosive } from './bal2.js';   // [bal2] 적을 맞힌 공격·적의 공격은 폭발물을 안 다치게
import { a3HitMul, a3SeverMul } from './alpha3.js';   // [alpha3] 주인공 공격 배율

// 공격 zone별로 맞는 부위 확률 (torso = 부위 피해 없음)
const ZONES = {
  high: { head: .3, armF: .1, handF: .12, armB: .1, handB: .12, torso: .26 },
  mid:  { armF: .12, handF: .14, armB: .12, handB: .14, legF: .08, shinF: .08, legB: .08, shinB: .08, torso: .16 },
  low:  { legF: .2, shinF: .3, legB: .2, shinB: .3 },
  head: { head: .6, handF: .08, handB: .08, torso: .24 },
  arms: { armF: .2, handF: .3, armB: .2, handB: .3 },
  all:  { head: .14, armF: .1, handF: .1, armB: .1, handB: .1, legF: .1, shinF: .1, legB: .1, shinB: .1, torso: .06 },
};

function pickPart(v, zone) {
  const w = ZONES[zone] || ZONES.mid;
  let total = 0;
  for (const k in w) if (k === 'torso' || v.parts[k]?.alive) total += w[k];
  let r = Math.random() * total;
  for (const k in w) {
    if (k !== 'torso' && !v.parts[k]?.alive) continue;
    r -= w[k];
    if (r <= 0) return k === 'torso' ? null : k;
  }
  return null;
}

// depth: 깊이 허용(기본 d.depth) · back: 뒤쪽으로 더 넓히는 길이 — [dashhit] 돌진이 이번 프레임에 쓸고 지나간 거리
// [hitassist] 주인공 편 공격은 너그럽게: 맞는 쪽 몸 두께만큼 깊이를 넓히고, 몸이 겹친 적·띄운 적도 맞음 (config.js HIT_ASSIST)
function inBox(att, v, d, r0, reach, isProp, depth = d.depth, back = 0) {
  const rad = v.radius ?? 0.4, A = att.team === 'hero' && HIT_ASSIST.on ? HIT_ASSIST : null;
  if (A) { depth += A.depthAdd + rad * A.depthBody; reach += A.reachAdd; r0 = Math.min(r0, -A.near); }
  if (Math.abs(v.z - att.z) > depth * (isProp ? 1.3 : 1)) return false;
  if (!isProp && Math.abs(v.y - att.y) > (A ? A.yTol : 1.3)) return false;
  if (isProp && Math.abs((v.y ?? 0) - att.y) > 2) return false;   // 다른 층(육포 공장 1층↔2층) 소품은 안 맞음
  if (d.aoe) return Math.abs(v.x - att.x) <= reach + rad;
  const dx = (v.x - att.x) * att.facing;
  return dx >= r0 - rad - back && dx <= reach + rad;
}

// [dashhit] 적의 돌진(dash·rush) 공격인가 (config.js DASH_HIT)
const enemyDash = (att, d) => att.team === 'enemy' && !!(d.dash || d.rush);
// [dashhit] 돌진 판정 구간 동안 버티는 피해량 (덩치 armorScale배 이상만, 원래 poise가 더 크면 그 값)
function poiseOf(v) {
  const a = v.attack;
  if (v.state === 'attack' && a && v.scale >= DASH_HIT.armorScale && enemyDash(v, a.def) && a.t >= a.def.startup && a.t < a.def.startup + a.def.active) return Math.max(v.poise || 0, DASH_HIT.armor);
  return v.poise;
}

export function buildHit(att, d, v) {
  let dmg = d.dmg, sever = FIST_SEVER, knock = d.knock, zone = d.zone, mode = d.mode, fling = 1, bisect = 0;
  const held = d.weapon ? att.heldDef() : null;
  if (held) {
    const w = held;
    dmg = w.dmg * d.dmg; sever = w.sever; knock *= w.knock;
    zone = w.zone ?? zone; mode = w.mode; fling = w.fling ?? 1;
    if (d.finisher || d.hold) bisect = w.bisect ?? 0;
    if (w.bossMul && v?.isBoss) { dmg *= w.bossMul; sever = w.bossSever ?? sever; }   // [goldaxe] 황금 대도끼: 보스는 한 방에 끝나지 않게, 부위 파괴도 보통 도끼 수준 (config.js WEAPONS.goldaxe.bossMul·bossSever)
  }
  if (!held && att.blade) { mode = 'cut'; sever = 2.2; }
  if (d.sever) sever = d.sever; // 공격형 볼트의 절단 블레이드
  dmg *= att.power;
  if (att.st8?.a3) { dmg *= a3HitMul(att, held); sever *= a3SeverMul(att); }   // [alpha3] 숙련도(2회차부터)·무기 별 5개·부위 무기 장인·정육 감각
  if (att.berserk) {                                           // 피칠갑 광폭화: 피해↑, 맨주먹·발로도 부위를 뜯어냄
    dmg *= BERSERK.power;
    if (!held && !d.weapon && !att.carry) { mode = 'cut'; sever = Math.max(sever, BERSERK.fistSever); }
  }
  if (d.finisher && att.perk('finisher')) dmg *= 1.4;
  if (held && att.wpow) dmg *= att.wpow;                       // 무기 숙련
  if (d.anim === 'dashAtk' && att.dashLv) dmg *= 1 + 0.25 * att.dashLv; // 대쉬 숙련
  if (att.perk('sever')) sever *= 1.6;
  if (!held && !d.weapon && !att.carry && att.perk('brawler')) dmg *= PERK_PICK.brawler;   // [perks2] 맨주먹 대장
  if (held && att.perk('armsman')) dmg *= PERK_PICK.armsman;                              // [perks2] 무기 숙련자
  if (att.st8?.fx?.has('clutch') && att.hp < att.maxHp * 0.25) dmg *= 1.35;   // 전리품: 구사일생
  const dir = d.aoe ? (sign(v.x - att.x) || att.facing) : att.facing;
  // 강한 일격: 무기(신체 무기 포함)로 쓰러뜨리거나, 맨손 마무리 계열(콤보 마무리·숄더 태클·날아차기·내려찍기·광폭) → 맞은 순간 부서짐
  const strong = !!held || !!d.finisher || ['dashAtk', 'flykick', 'stomp'].includes(d.anim) || d.stomp || !!att.berserk || dmg >= 20;
  return {
    attacker: att, dmg, knock, dir, zone, knockdown: !!d.knockdown, sever, mode, fling, bisect, strong, weaponHit: !!held,
    launch: d.launch, hitstun: d.hitstun, ignite: d.ignite || (d.finisher && att.perk('pyrofist') ? BURN.time * PERK_PICK.pyrofist : undefined),   // [perks2] 불꽃 주먹 otg: d.otg || att.otgAll, otgWeak: !d.otg && att.otgAll, hitstop: d.hitstop ?? .05, shake: d.shake ?? (d.knockdown ? .12 : .04),
    finisher: !!d.finisher, big: !!d.big,   // 콤보 마무리·큰 한 방: 타격감 새 방식(HITFEEL)은 길고 강하게, 강화2 타격음은 크고 두껍게
  };
}

export function tryHits(game, att, a) {
  const d = a.def;
  let reach = d.range[1];
  if (d.weapon && att.heldDef()) reach += att.heldDef().reach;
  reach *= att.scale;
  const r0 = d.range[0] * att.scale;
  // [dashhit] 적 돌진: 지난 판정 자리부터 지금까지 쓸고 지나간 구간 + (덩치는) 몸 크기만큼의 깊이 (config.js DASH_HIT)
  const dash = enemyDash(att, d), big = dash && att.scale >= DASH_HIT.armorScale;
  let back = 0;
  if (dash) {
    if (DASH_HIT.sweep && a.sweepX != null) back = Math.min(3, Math.max(0, (att.x - a.sweepX) * att.facing));
    a.sweepX = att.x;
  }
  for (const v of game.actors) {
    const ff = att.isBoss && d.bossFF && v !== att && v.team === att.team;   // 보스 내려찍기: 졸개도 휘말림 (config.js BOSS_FF)
    const brawl = v !== att && (v.def?.beast || att.def?.beast);   // [beast] 고철 짐승은 중립 적대: 같은 'enemy' 팀이어도 서로 맞음
    if ((v.team === att.team && !ff && !brawl) || a.hit.has(v)) continue;
    if (!inBox(att, v, d, r0, reach, false, big ? Math.max(d.depth, DASH_HIT.bodyK * ((att.radius ?? .32) + (v.radius ?? .32))) : d.depth, back)) continue;
    const hit = buildHit(att, d, v);
    if (ff) hit.ff = att;
    if (d.shot) hit.dmg *= Math.max(0.68, 1 - Math.abs(v.x - att.x) / reach * 0.32); // 산탄: 멀수록 약함
    if (applyHit(game, v, hit)) {
      a.hit.add(v);
      att.onHitLanded?.(v, d, hit);
    }
  }
  if (att.team === 'hero' && d.anim === 'golf') game.gibs.golfShot(att, a, r0, reach, d.depth);
  if (att.team === 'hero' && hitsExplosive(att, a)) {
    for (const p of game.props) {
      if (p.broken || a.hit.has(p)) continue;
      if (!inBox(att, p, d, r0, reach, true)) continue;
      a.hit.add(p);
      p.hit(game, buildHit(att, d, p).dmg, att.facing);
    }
    // 주차된 차: 차체에서 공격자에 가장 가까운 지점을 기준으로 판정
    if (game.stage.biome.city && att.y < 1.6 && hitsExplosive(att, a)) {
      for (const c of game.cars()) {
        if (a.hit.has(c)) continue;
        const t = { x: Math.max(c.x, Math.min(att.x, c.x + c.len)), z: Math.max(c.z, Math.min(att.z, c.z + c.dep)), radius: 0.1 };
        if (!inBox(att, t, d, r0, reach, true)) continue;
        a.hit.add(c);
        game.hitCar(c, buildHit(att, d, t).dmg, att.facing);
      }
    }
  }
}

export function applyHit(game, v, h) {
  const SG = () => game.aggro === 0 ? SHIELD_GUARD.old : SHIELD_GUARD.new;   // 방패병 수치 (무기방 . 키로 예전과 비교)
  if (v.team === 'hero' && game.bonus) return false;   // 보너스 스테이지: 차에 탄 골든 드래곤·펄리수는 다치지 않음 (차 체력만 깎임)
  if (v.dead || v.invuln > 0 || v.state === 'ko') return false;
  if (v.attack?.def.armor && v.attack.t < v.attack.def.startup + v.attack.def.active) return false;   // 숄더 태클 돌진 중엔 무적
  if ((v.state === 'down' || v.state === 'getup' || v.state === 'ko') && !h.explosion && !(h.otg && v.state === 'down')) return false;
  let dmg = h.dmg;
  let back = false;
  // 맨홀 방패병: 정면 공격을 막음 (위에서, 뒤에서, 폭발·화염은 통과). 강한 넘어뜨리기 공격은 가드 브레이크
  if (v.shieldUp?.() && h.attacker && !h.explosion && !h.ignite && !h.grab && v.facing === -h.dir && v.guardBroken <= 0
      && h.attacker.y < v.y + 0.7 && v.state !== 'down') {
    if (h.knockdown && Math.abs(h.knock) >= 5) {
      v.guardBroken = 1.2; dmg *= 0.5;
      game.texts.add(v.x, v.y + 2.3 * v.scale, v.z, '가드 브레이크!', 'back');
    } else if ((v.guardHp = (game.time - (v.guardT ?? -99) > SG().regen ? SG().guard : v.guardHp) - dmg, v.guardT = game.time, v.guardHp <= 0)) {
      // 막을 수 있는 양을 넘김 → 가드 브레이크 (config.js SHIELD_GUARD)
      v.guardBroken = 1.2; v.guardHp = SG().guard; dmg *= 0.5;
      game.texts.add(v.x, v.y + 2.3 * v.scale, v.z, '가드 브레이크!', 'back');
      game.debris.sparks(v.x + v.facing * 0.45, v.y + 1.0 * v.scale, v.z + 0.1, 0xe8f0ff, 14, 4);
      game.sfx?.('clang');
    } else {
      game.texts.add(v.x, v.y + 2.2 * v.scale, v.z, '막음!', 'item');
      game.debris.sparks(v.x + v.facing * 0.45, v.y + 1.0 * v.scale, v.z + 0.1, 0xe8f0ff, 8, 3);
      game.sfx?.('clang');
      v.cool = Math.min(v.cool, SG().counter); // 막고 나서 반격
      if (h.attacker.team === 'hero') h.attacker.vx = -h.dir * SG().push;
      return true;
    }
  }
  // 플레이어가 맨홀 뚜껑을 들고 있으면 정면 피해 감소
  const vw = v.weapon && WEAPONS[v.weapon.type];
  if (vw?.guard && !h.explosion && v.facing === -h.dir) { dmg *= vw.guard; game.debris.sparks(v.x + v.facing * .4, v.y + 1, v.z + .1, 0xe8f0ff, 5, 2); }
  if (h.attacker && !h.explosion && v.facing === h.dir && v.state !== 'down') { dmg *= h.attacker.backMul ?? 1.5; back = true; }
  if (v.state === 'down' && h.otgWeak) dmg *= 0.6;          // 쓰러진 적 공격 (업그레이드)
  if (h.explosion && v.perk('blast')) dmg *= 0.4;
  if (v.perk('jacket')) dmg *= PERK_PICK.jacket;   // [perks2] 두꺼운 가죽 재킷
  dmg *= v.dmgTakenMul ?? 1;
  dmg = Math.max(1, Math.round(dmg));
  v.hp -= dmg;
  v.flash = h.ignite ? 0 : 0.09; // 화염은 하얀 번쩍임 대신 불타는 색이 보이게
  game.onDamage(v, dmg, h, back);
  if (v === game.player && v.hp > 0 && Math.random() < KIAI.hurtChance) game.kiai?.('hurt');   // 주인공이 맞으면 '윽!' (Barrett)
  if (h.ignite && !v.dead) game.ignite(v, h.ignite, h.attacker, 0);   // 불붙이기 (패닉·번짐은 game.ignite, 수치 BURN)

  if (v.destructible) {
    const k = pickPart(v, h.zone);
    if (k) {
      const p = v.parts[k];
      p.hp -= dmg * h.sever;
      if (p.hp <= 0) game.severPart(v, k, h.dir, h);
    }
  }
  game.hitFeel(v, h);   // 히트스톱·화면 흔들림 (예전 방식이면 hitstop(h.hitstop) + shake(h.shake) 그대로, 새 방식이면 맞은 적 떨림·방향 흔들림·콤보 강약)
  if (!h.explosion) {
    // 새 효과음(무기방에서 켬): 적이 맞으면 베기 / 둔기·뼈 / 묵직한 주먹 / 가벼운 주먹 녹음으로, 꺼져 있거나 아직 못 불러왔으면 예전 합성음
    const hs = v.team === 'hero' ? null : h.mode === 'cut' || h.mode === 'saw' ? 'hitBlade' : h.mode === 'crush' || (h.weaponHit && h.mode !== 'shoot') ? 'hitBlunt' : (dmg >= 15 || h.knockdown) ? 'hitHeavy' : 'hitLight';
    const vm = Math.max(.8, Math.min(1.3, .8 + dmg / 40));   // 센 공격일수록 크게
    // 타격음: 베기 / 분쇄 / 무기 둔기(뼈 '딱') / 묵직한 주먹 / 맞는 주인공 / 가벼운 주먹 — 세기(vm)는 피해량에 따라 (강화 합성음일 때 크기·낮이·길이에 반영)
    if (h.mode === 'saw' && h.attacker === game.player && game.sawRecOn) { game.sawGrindT = .18; }   // 전기톱 녹음이 돌고 있으면 틱마다 '샥' 대신 갈리는 소리를 겹침 (main.js)
    else if (h.mode !== 'shoot' && h.mode !== 'blast' && ((hs === 'hitLight' && game.recHit?.('punchLight', vm)) || (hs === 'hitHeavy' && game.recHit?.('punchHeavy', vm)) || (hs === 'hitBlunt' && game.recHit?.('blunt', vm)) || (hs === 'hitBlade' && h.mode === 'cut' && game.recHit?.('blade', vm)))) { /* 샷건 산탄은 제외(발사음이 소리를 맡음) — 맨손 가벼운·묵직한 타격, 둔기, 칼날(전기톱 제외): 녹음 (시험 중, 무기방 / 키) */ }
    else if (!(hs && game.sample?.(hs, false, vm))) game.sfx?.(h.mode === 'cut' || h.mode === 'saw' ? 'cut' : h.mode === 'crush' ? 'crush' : v.team === 'hero' ? ((dmg >= 15 || h.knockdown) ? 'heavy' : 'hurt') : (h.weaponHit && h.mode !== 'shoot') ? 'blunt' : (dmg >= 15 || h.knockdown) ? 'heavy' : 'hit', vm, false, { fin: h.finisher, kd: h.knockdown });   // 마지막 인자: 강화2 타격음의 강약 (마무리·넘어뜨림 = 크고 두껍게)
    if (v.team === 'enemy' && v.hp > 0 && !game.scream?.('pain', v)) game.sample?.(v.type === 'brute' || v.isBoss ? 'bruteGroan' : 'enemyHurt');   // 살아 있는 적: 비명 장치 '억!'(확률) — 꺼져 있으면 예전 생성 효과음(그것도 기본은 꺼짐)
    if (v.neutral && v.sex === 'f' && v.hp > 0) game.scream?.('pain', v);   // [fvoice] 여자 관객도 맞으면 '윽!' (작게 — config.js FVOICE.dancerVol)
  }
  game.debris.sparks(v.x - h.dir * 0.1, v.y + 1.1 * v.scale, v.z + 0.3, back ? 0xffb03a : 0xfff3a0, back ? 14 : 8);
  // 날붙이/톱으로 벨 때마다 붉은 블록이 튐
  if (v.destructible && (h.mode === 'cut' || h.mode === 'saw')) game.bleed(v.x - h.dir * 0.1, v.y + 1.1 * v.scale, v.z + 0.2, h.dir, h.mode === 'saw' ? 5 : 8);
  // 되튀는 피: 뱀돌이가 바짝 붙어 베거나 세게 때리면 피가 뱀돌이 쪽으로도 튐 (몸에 묻음)
  if (v.destructible && h.attacker === game.player && (h.mode === 'cut' || h.mode === 'saw' || dmg >= 12) && Math.abs(v.x - h.attacker.x) < 2.4) game.backsplash(v, h.attacker, BLOOD.backsplash);
  if (v.dead) return true;
  if (v.hp <= 0) { game.kill(v, h); return true; }

  let armored = false;
  const poise = poiseOf(v);   // [dashhit] 돌진 중엔 잽 한 대로 안 끊김
  if (poise && v.state === 'attack') {
    v.armorAcc = (v.armorAcc || 0) + dmg;
    armored = v.armorAcc < poise;
  }
  let knockdown = h.knockdown;
  if (v.isBoss && knockdown && dmg < 20 && !h.explosion) knockdown = false;
  if (armored) return true;
  if (h.noStun && !knockdown) return true;   // [firelock] 이어지는 불 피해: 체력만 깎고 움찔하지 않음 (빠져나갈 수 있게)
  if (v.hitGuard?.(dmg, h)) return true;   // [bossfix] 도살자: 움찔 간격·연타 응징 (boss_butcher.js butcherGuard)

  if (v.mounted && v.isBoss) return true;   // 보스 오토바이: 슈퍼아머 (체력이 깎이면 스스로 내림)
  if (v.mounted && (knockdown || dmg >= 14 || h.explosion)) game.dismount(v, h.dir);
  else if (v.mounted) { v.bikePhase = 'line'; v.bikeT = 0; v.revving = false; }
  if (v.eatOn) game.foeEatHit?.(v, h);   // [foevar] 시체 뜯어먹던 인간돼지가 맞음 → 식사 방해 골드 (factory_foes.js eatHit)
  v.interrupt();
  if (v.grabbing) game.releaseGrab(v);                                          // 잡고 있다가 맞으면 놓침
  if (v.grabbedBy && !h.grab && (knockdown || h.explosion)) game.releaseGrab(v.grabbedBy); // 잡힌 적이 다른 공격에 날아감
  if (v.carry?.kind === 'barrel' || v.carry?.kind === 'moto') game.dropCarry(v);
  if (!v.blocks) v.facing = -h.dir; // 방패병은 맞아도 바로 돌아서지 않음 (뒤잡기 유지)
  if (knockdown) {
    if (v === game.player && h.attacker?.team === 'enemy') game.queueTaunt?.('knock', h.attacker);   // 주인공을 넘어뜨린 적이 비웃음 (TAUNT)
    v.setState('down');
    v.downT = 0;
    v.vx = h.dir * h.knock * (h.launch && h.launch > 5 ? 0.4 : 1);
    v.vy = h.launch ?? 5.5;
    // 세게 맞으면 날아가는 몸이 됨 → 다른 적과 충돌
    if (h.knock >= 7.5 && v.team === 'enemy') v.flung = { owner: h.attacker, hit: new Set() };
    v.liftOff();   // [bossfix] 지금 바닥 높이 기준 (예전: 절대 0.01 → 낮은 층에서 하늘로 순간 이동)
  } else {
    v.setState('hurt');
    v.hitstun = h.hitstun ?? (v.isBoss ? 0.18 : v.team === 'hero' ? 0.24 : 0.32);
    v.vx = h.dir * h.knock;
    if (!v.grounded) { v.vy = Math.max(v.vy, 2); }
  }
  return true;
}
