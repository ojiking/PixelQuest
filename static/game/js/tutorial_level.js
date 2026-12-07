// [tutlevel] 튜토리얼 레벨 시험판 — 무기방 H 키 (game.labTutorial). 본 게임 흐름엔 아직 없음 ([planfirst] 사용자가 "넣자" 한 뒤에 연결)
//  기획 docs/plans/tutorial_level.md (사용자 구상안·결정), 수치·대사 config.js TUT_LEVEL — 대사는 사용자 글 그대로
//  테스트 룸: ① 인사 → 걷기 ② 잡아온 갱 때리기(칭찬 연발) ②-1 대쉬 공격(숄더 태클 — [tutdash]) ③ 낭떠러지 점프(떨어지면 핀잔 + 제자리) ④ 무기 줍기 → 갱 풀려남 → 무기로 박살(칭찬)
//            ⑤ 갱을 들어 둥근 골대에 던져 넣기 → 끝 대사 → 무기방으로
//  펄리수는 나오지 않음, 주인공은 다치지 않음, 갱은 공격하지 않음(잡혀 온 갱). 안내 = 시스템 AI 얼굴 그림 + 대사 상자(main.js updateAiBox)
import { TUT_LEVEL as T, GRAVITY } from './config.js';
import { Item } from './props.js';
import { applyHit } from './combat.js';
import { VoxGrid, meshGrid } from './voxel.js';
import { mat4 } from './math.js';

const M = mat4.create();

// ---------------------------------------------------------------- 둥근 골대 (stage.traps에 들어감 — 판정 없음, 그림만)
//  녹슨 기둥 + 백보드 + 가로로 누운 둥근 테 + 늘어진 그물. 복셀 0.1 m, 원점 = 테 가운데 바로 아래 바닥
let hoopMesh = null;
function buildHoop(r) {
  const S = 0.1, R = Math.round(T.hoop.r / S), H = Math.round(T.hoop.y / S);
  const W = R * 2 + 5, D = R * 2 + 9, top = H + 14;
  const g = new VoxGrid(W, top + 2, D), cx = R + 2, cz = R + 6;   // z 작은 쪽 = 뒤 (기둥·백보드)
  const RUST = 0x8a4a2a, RUST2 = 0x6e3a22, POST = 0x4e4a44, BOARD = 0x8c8270, BOARD2 = 0x6c6456, NET = 0xcfc4a8;
  // 기둥 (뒤, 바닥 받침 포함)
  g.fill(cx - 1, 0, 0, cx + 1, top, 2, POST);
  g.fill(cx - 3, 0, 0, cx + 3, 1, 3, 0x3a3630);
  // 백보드 (테 뒤에 세움)
  g.fill(cx - R, H - 2, 3, cx + R, H + 11, 3, BOARD);
  for (let x = cx - R; x <= cx + R; x++) for (let y = H - 2; y <= H + 11; y++) if (x === cx - R || x === cx + R || y === H - 2 || y === H + 11) g.set(x, y, 3, BOARD2);
  g.fill(cx - 4, H + 1, 3, cx + 4, H + 1, 3, RUST2); g.fill(cx - 4, H + 6, 3, cx + 4, H + 6, 3, RUST2);   // 가운데 네모 표시
  g.fill(cx - 4, H + 1, 3, cx - 4, H + 6, 3, RUST2); g.fill(cx + 4, H + 1, 3, cx + 4, H + 6, 3, RUST2);
  // 테 받침 (백보드 → 테)
  g.fill(cx - 1, H, 4, cx + 1, H, cz - R, RUST2);
  // 둥근 테
  for (let a = 0; a < 360; a += 2) {
    const x = Math.round(cx + Math.cos(a * Math.PI / 180) * R), z = Math.round(cz + Math.sin(a * Math.PI / 180) * R);
    g.set(x, H, z, a % 30 < 4 ? RUST2 : RUST);
  }
  // 그물: 테에서 아래로 좁아지며 늘어진 줄 (점선)
  for (let a = 0; a < 360; a += 20) for (let k = 1; k <= 7; k++) {
    const rr = R * (1 - k * 0.07), x = Math.round(cx + Math.cos(a * Math.PI / 180) * rr), z = Math.round(cz + Math.sin(a * Math.PI / 180) * rr);
    if ((k + a / 20) % 2 < 1.5) g.set(x, H - k, z, NET);
  }
  return meshGrid(r, g, S, [cx, 0, cz]).mesh;
}
class Hoop {
  constructor() { this.x = T.hoop.x; this.z = T.hoop.z; this.flash = 0; this.shake = 0; }
  update(dt) { this.flash = Math.max(0, this.flash - dt); this.shake = Math.max(0, this.shake - dt); }
  draw(r, g) {
    hoopMesh ??= buildHoop(r);
    const w = this.shake > 0 ? Math.sin(g.time * 70) * 0.04 * this.shake / .6 : 0;
    mat4.identity(M); mat4.translate(M, this.x + w, 0, this.z);
    r.drawMesh(hoopMesh, M, this.flash > 0 ? [1, .9, .55, this.flash * .8] : undefined);
  }
}

// ---------------------------------------------------------------- 진행
// 단계: intro → move → gangs → attack → dash → jump → weapon → play → throw → done
export class TutorialLevel {
  constructor(game, mobile) {
    this.g = game; this.mobile = mobile;
    this.step = null; this.t = 0; this.stepT = 0;
    this.base = null;     // 지금 할 일 대사 { text, hint }
    this.pop = null;      // 잠깐 끼어드는 대사(칭찬·핀잔) { text, t }
    this.shown = ''; this.typed = 0;   // 대사 상자에 찍힌 글자 수 (글자가 하나씩 나옴)
    this.gangs = []; this.normalKills = 0; this.dashHits = 0; this.moved = 0; this.last = null; this.goals = 0; this.falls = 0;
    this.log = [];        // 테스트 확인용: 지나간 단계·사건
    this.hoop = new Hoop(); game.stage.traps.push(this.hoop);
    this.go('intro');
  }
  // 대사 상자에 보일 것 (main.js가 매 프레임 그림)
  view() {
    const cur = this.pop ?? this.base;
    if (!cur) return null;
    return { text: cur.text.slice(0, Math.floor(this.typed)), full: cur.text, hint: this.pop ? null : cur.hint, pop: !!this.pop };
  }
  say(key) {
    const h = T.hint[key], hint = h ? h[this.mobile ? 1 : 0] : null, text = T.lines[key];
    this.base = text ? { text, hint, key } : { text: hint, hint: '(대사 준비 중 — 키 안내만)', key };   // [tutdash] 사용자 대사가 아직 없는 단계는 키 안내를 대사 자리에
    if (!this.pop) this.typed = 0;
    this.log.push('say:' + key);
  }
  interject(text, dur) { this.pop = { text, t: dur }; this.typed = 0; }
  wrong(key) { this.interject(T.wrong[key], T.wrongTime); this.log.push('wrong:' + key); }   // [tutstrict]
  // [tutstrict] 갱이 맞을 때마다 무엇에 맞았는지 적어 둠 (game.onDamage가 부름): normal 일반 공격 · dash 대쉬 공격 · throw 던지기(던진 몸·던져진 몸) · other 그 밖
  onDamage(v, h) {
    if (!v.tutGang) return;
    const p = this.g.player, a = p.attack?.def;
    const kind = h.attacker !== p ? 'other' : h.grab ? 'throw' : !a ? 'other' : a.anim === 'dashAtk' ? 'dash' : 'normal';
    v.tutBy = kind;
    if (kind === 'dash' && !v.tutDashed) { v.tutDashed = true; this.dashHits++; this.log.push('dashHit'); if (this.step === 'dash') this.praise(T.lines.praiseA); }
  }
  praise(list) { this.interject(list[(Math.random() * list.length) | 0], T.praiseTime); this.log.push('praise'); }
  go(step) {
    this.step = step; this.stepT = 0; this.log.push('step:' + step);
    const g = this.g, p = g.player;
    if (step === 'intro') this.say('intro');
    if (step === 'move') this.say('move');
    if (step === 'gangs') { this.say('gangs'); this.spawnGangs(T.gangs.attack, Math.max(T.gangX, p.x + 6)); }
    if (step === 'attack') this.say('attack');
    if (step === 'dash') { this.say('dash'); this.dashHits = 0; this.dashSpawnT = T.dashDelay; }   // 갱은 잠시 뒤 (앞 싸움에서 날아간 몸에 맞아 죽지 않게 + 대사 읽을 틈)   // [tutdash] 대쉬 공격 단계
    if (step === 'jump') this.say('jump');
    if (step === 'weapon') { this.say('weapon'); g.items.push(new Item('weapon', T.weapon, T.weaponX, 0.4, { y: 1.4, vy: 1 })); }
    if (step === 'play') { this.say('play'); this.spawnGangs(T.gangs.play, Math.max(T.playX, p.x + 6)); }
    if (step === 'throw') {
      this.say('throw');
      if (p.weapon) { g.debris.puff(p.x, p.y + 0.9, p.z, [0xd8d0c0, 0xffffff], 8, 1.2, .1, .35, -0.3); p.weapon = null; }   // 맨손이어야 L로 들 수 있음 → 무기는 치움
      this.sweep();   // [tutthrow] 바닥의 팔다리·몸통 조각과 떨어진 무기를 치움 — L이 갱 대신 시체를 집지 않게
      this.spawnGangs(T.gangs.throw, T.throwX, true);
    }
    if (step === 'done') { this.say('done'); this.endT = T.hold.done; }
  }
  spawnGangs(n, x, near = false) {
    const g = this.g;
    for (let i = 0; i < n; i++) {
      const e = g.spawnEnemy('grunt', 1);
      e.x = Math.min(x + (near ? i * 1.6 : 1 + i * 1.1), (T.gates[this.step] ?? 1e9) - 0.4 - i * 0.5); e.z = -1.6 + (i % 3) * 1.5; e.y = e.groundY = g.floorAt(e.x, e.z);
      e.entered = true; e.cool = 1.5;
      e.maxHp = e.hp = Math.max(1, Math.round(e.maxHp * T.gangHp));
      e.tutGang = true; this.gangs.push(e);
    }
  }
  alive() { return this.gangs.filter(e => !e.dead && !e.remove); }

  // 낭떠러지에 떨어짐 (game.fallOut이 부름): 핀잔 + 낭떠러지 앞으로
  onFall(p) {
    this.falls++; this.log.push('fall');
    p.x = T.pit[0] - 2.2; p.z = 0.4; p.y = p.groundY = this.g.floorAt(p.x, p.z); p.vx = p.vz = p.vy = 0; p.fellOut = false;
    p.hp = p.maxHp; p.invuln = 1; p.grounded = true; p.carry = null; p.interrupt?.(); p.setState('idle');   // 떨어지던 '점프' 상태를 풀어야 다시 뜀
    this.g.camX = p.x;
    this.interject(T.lines.fall, T.failTime);
  }
  // 든 갱을 던짐 (game.grabThrow가 부름) — 날아가는 동안 골대 판정
  onThrow(e) {
    if (!e.tutGang) return;
    e.tutFly = 2.2;
    // [tutthrow] 골대 쪽을 보고 던지면 골대 테 위로 포물선 조준 (예전: 똑바로 날아가 테 높이를 맞추기 어려움 — 사용자 "둥근 골대에 집어 넣는것도 대단히 까다로워")
    const A = T.aim, H = T.hoop, p = this.g.player, dx = (H.x - e.x) * p.facing, dz = H.z - e.z;
    if (this.step !== 'throw' || dx < A.min || dx > A.max || Math.abs(dz) > A.dz) return;
    const t = Math.min(A.t[1], Math.max(A.t[0], dx / A.speed)), ty = H.y + A.over;
    e.vx = (H.x - e.x) / t; e.vz = dz / t; e.vy = (ty - e.y + 0.5 * GRAVITY * t * t) / t;
    e.tutAim = true; this.log.push('aim');
  }
  // [tutthrow] 던지기 단계: 바닥 조각·무기를 먼지와 함께 치움
  sweep() {
    const g = this.g;
    for (const o of g.gibs.list) if (o.pos) g.debris.puff(o.pos[0], o.pos[1] + .2, o.pos[2], [0xb8a888, 0x8a7a62], 4, 1, .12, .4, -0.3);
    g.gibs.clear();
    for (const it of g.items) if (it.kind === 'weapon') { it.remove = true; g.debris.puff(it.x, it.y + .2, it.z, [0xd8d0c0, 0xffffff], 4, 1, .1, .35, -0.3); }
  }
  get noLoot() { return this.step === 'throw'; }   // [tutthrow] game.lAction: 던지기 단계엔 L이 줍기 대신 갱 들기만

  // [tutskip] 건너뛰기 (사용자 "처음 하는 사람도 그냥 넘어가기 버튼을 넣어주는게 나을거 같아" — 버그나 기술을 이해 못할 때 대비)
  //  한 번 누르면 확인 안내, T.skip.confirm초 안에 한 번 더 누르면 끝냄 (잘못 눌러 날리지 않게)
  skip() {
    if (this.skipArm > 0) { this.skipped = true; this.log.push('skip'); return true; }
    this.skipArm = T.skip.confirm; this.log.push('skipArm'); return false;
  }
  update(dt) {
    const g = this.g, p = g.player; this.t += dt; this.stepT += dt;
    if (this.skipArm > 0) this.skipArm -= dt;
    if (this.skipped) { for (const e of this.alive()) { e.dead = true; e.remove = true; } return 'end'; }
    // 주인공은 다치지 않음 · 갱은 공격하지 않음 (잡혀 온 갱)
    p.hp = p.maxHp;
    for (const e of this.alive()) { e.cool = Math.max(e.cool, 1); if (e.state === 'attack' && e.attackPhase?.() === 'startup') { e.interrupt(); e.setState('idle'); } }
    // 대사 글자 찍기 · 끼어든 대사 시간
    const cur = this.pop ?? this.base;
    if (cur) this.typed = Math.min(cur.text.length, this.typed + dt * T.typeCps);
    if (this.pop && (this.pop.t -= dt) <= 0) { this.pop = null; this.typed = this.base?.text.length ?? 0; }
    // 보이지 않는 벽 (지금 단계보다 앞으로는 못 감)
    const gate = T.gates[this.step] ?? T.gates.move;
    if (p.x > gate) { p.x = gate; if (p.vx > 0) p.vx = 0; }
    if (p.x < 1) p.x = 1;
    // 걸은 거리
    if (this.last) this.moved += Math.hypot(p.x - this.last[0], p.z - this.last[1]);
    this.last = [p.x, p.z];
    // 죽은 갱 → 칭찬 (무기 단계는 무기 칭찬)
    // [tutstrict] 공격 단계는 일반 공격으로, 대쉬 단계는 대쉬 공격을 맞힌 갱만 쳐 줌 (다른 기술로 쓰러뜨리면 칭찬 대신 안내 + 갱을 새로 데려옴)
    for (const e of this.gangs) if (e.dead && !e.tutCounted) {
      e.tutCounted = true;
      if (this.step === 'attack' || this.step === 'gangs') {
        if (e.tutBy === 'normal') { this.normalKills++; this.praise(T.lines.praiseA); } else this.wrong('attack');
      } else if (this.step === 'dash') { if (!e.tutDashed) this.wrong('dash'); }
      else if (this.step === 'play') this.praise(p.weapon ? T.lines.praiseB : T.lines.praiseA);
    }
    // 던진 갱이 골대에 들어감
    const H = T.hoop, HH = T.hoopHit;
    for (const e of this.gangs) {
      if (!(e.tutFly > 0) || e.remove) continue;
      e.tutFly -= dt;
      if (Math.hypot(e.x - H.x, (e.z - H.z) * 1.2) < HH.r && e.y > HH.y0 && e.y < HH.y1) this.score(e);
      else if (e.grounded && e.tutFly < 1.8) e.tutFly = 0;   // 땅에 닿으면 끝 (못 넣음)
    }
    // 단계 넘기기
    const s = this.step, typedAll = cur && this.typed >= cur.text.length;
    if (s === 'intro' && typedAll && this.stepT > T.hold.intro) this.go('move');
    else if (s === 'move' && this.moved >= T.moveDist) this.go('gangs');
    else if (s === 'gangs' && this.stepT > T.hold.gangs) this.go('attack');
    else if (s === 'attack' && !this.alive().length) {   // [tutstrict] 일반 공격으로 정해진 수만큼 쓰러뜨려야 다음 (모자라면 모자란 만큼 더 데려옴)
      if (this.normalKills >= T.gangs.attack) this.go('dash');
      else if (!this.pop) this.spawnGangs(T.gangs.attack - this.normalKills, Math.max(T.gangX, Math.min(p.x + 6, T.gates.attack - 1)));
    }
    else if (s === 'dash' && this.dashSpawnT > 0) { if ((this.dashSpawnT -= dt) <= 0) this.spawnGangs(T.gangs.dash, p.x > T.gates.dash - 7 ? Math.max(3, p.x - 7.5) : p.x + 6); }   // 달려갈 거리를 두고 (벽 앞이면 뒤쪽에)
    else if (s === 'dash') {   // [tutdash] 대쉬 공격을 한 번 맞히고 다 쓰러뜨리면 다음 (대쉬로 못 맞히고 다 죽였으면 하나 더)
      if (this.dashHits >= T.gangs.dash && !this.alive().length) this.go('jump');   // [tutstrict] 갱 수만큼(서로 다른 갱) 대쉬 공격을 맞혀야
      else if (!this.alive().length && !this.pop) this.spawnGangs(T.gangs.dash - this.dashHits, p.x > T.gates.dash - 7 ? Math.max(3, p.x - 6.5) : p.x + 6);
    }
    else if (s === 'jump' && p.x > T.pit[1] + 0.8 && p.grounded) this.go('weapon');
    else if (s === 'weapon' && p.weapon) this.go('play');
    else if (s === 'play' && !this.alive().length && this.stepT > T.hold.play) this.go('throw');
    else if (s === 'throw') {
      if (this.goals > 0) this.go('done');
      else if (!this.alive().length) this.spawnGangs(1, Math.min(p.x + 5, T.hoop.x - 2), true);   // 다 죽여 버렸으면 하나 더 데려옴
    }
    else if (s === 'done' && (this.endT -= dt) <= 0 && !this.pop) return 'end';
    return null;
  }
  score(e) {
    const g = this.g, p = g.player;
    e.tutFly = 0; this.goals++; this.log.push('goal');
    this.hoop.flash = .6; this.hoop.shake = .6;
    e.x = T.hoop.x; e.z = T.hoop.z;
    applyHit(g, e, { attacker: p, dmg: 999, knock: 1, dir: p.facing, zone: 'all', knockdown: true, sever: 2, mode: 'crush', strong: true, hitstop: .12, shake: .35 });
    g.bleed?.(e.x, T.hoop.y, e.z, p.facing, 24);
    g.goreBonus(e, 'tutHoop');
  }
}

// game.js에서 부름: 무기방 안 시험 시작
export function startTutorialLevel(game, mobile) {
  const L = game.lab;   // 무기방 시험판일 때만 ([tutmain] 본 게임 튜토리얼은 game.lab 없음)
  if (L) { L.floors = false; L.trial = true; L.club = false; L.attack = false; L.count = 0; L.trialEndT = -1; }
  game.run.boss = 'boss'; game.run.seen = new Set(['grunt']);
  game.loadStage(0, { tutorial: true, trial: true });
  Object.assign(game.bot, { hidden: true, x: -40, koT: 1e9 }); game.bot.setState('ko');   // 펄리수는 나오지 않음
  if (L) for (const s of L.slots) s.item = null;
  const p = game.player;
  p.hp = p.maxHp; p.weapon = null; p.carry = null;
  p.x = T.start; p.z = 0.4; p.y = p.groundY = 0; p.vx = p.vz = p.vy = 0; game.camX = p.x;
  game.tut = new TutorialLevel(game, mobile);
  if (typeof window !== 'undefined') window.__tutLevel = game.tut;
  game.banner(L ? '튜토리얼 레벨 — 시험판' : T.title, 1.6);
  return game.tut;
}
