// [lizard] 황금 리자드맨 — 트리플 골든 드래곤의 직접 부하 (챕터 6 대공동, 2026-12-05)
//  사용자: "트리플 골드 드래곤의 직접 부하들도 만들어줘." · "황금색 리자드맨이 어울릴거 같아"
//  모델 chars_lizard.js (원화 docs/art/chapter6/lizard/lizard_b.webp)
//  ai 'lizard' (def.lz 종류):
//   · warrior 발톱 전사 — 차례를 받아 다가와 할퀴기(가끔 두 번), 등 뒤나 옆에 적이 붙으면 몸을 한 바퀴 돌려 꼬리로 다리 휩쓸기
//   · spear   창잡이   — 창 길이만큼 거리를 두다 길게 찌르기, 멀면 등에서 투창을 뽑아 던짐, 붙으면 꼬리 휩쓸기
//   · spitter 불침쟁이 — 멀리서 목 주머니를 부풀려 불침을 포물선으로 뱉음 → 떨어질 자리에 주황 점선 고리 예고 → 불바다(적도 탐)
//   · guard   비늘 방패 수호병 — 둥근 방패로 정면을 막음(맨홀 방패병 규칙), 방패 밀치기, 돌아서서 꼬리 철퇴 내려찍기 + 충격파(점프로 피함 — 등을 보이는 틈)
//  붙이는 법: game.js 맨 아래 installLz(Enemy) — Enemy 프로토타입의 foeActive·pose를 감싸고 AI를 더함 (다른 적은 그대로)
//  수치 config.js LIZARD · ATTACKS.lz* · ENEMIES.lz_*, 무기방 PageDown = 소환 순환
//  [lzscale] 황금 비늘 갑옷 (2026-12-06): 맞을 때마다 비늘이 떨어져 골드, 비늘이 있으면 단단(LIZARD.scales.armor), 다 벗기면 붉은 살(flesh배)
//  [lzform] 친위대 진형 (2026-12-06): 수호병 방패 벽 + 그 뒤 창잡이 찌르기. 잡기·벽 앞 점프·벽 뒤로 돌기·가드 브레이크로 깨짐 (LIZARD.formation)
import { LIZARD as Z, LANE, ONSCREEN, LIGHT } from './config.js';
import { clamp, rand, sign } from './math.js';
import { applyHit, tryHits } from './combat.js';

const live = e => e && !e.dead && !e.remove && e.alive;
const log = (g, k) => { const L = (g.lzLog ??= {}); L[k] = (L[k] || 0) + 1; };   // 테스트·확인용 횟수 (tools/tests/lizard_foes.js)
const FIRE = [[1, .92, .45], [1, .7, .15], [1, .5, .08], [.92, .3, .06]];
const SMOKE = [.36, .32, .28];

// 스테이지마다 새로: 날아가는 투창·불침, 불바다
function S(g) {
  if (!g.lz || g.lz.stage !== g.stage) g.lz = { stage: g.stage, shots: [], fires: [] };
  return g.lz;
}
// 적의 상대 (주인공 편) 가운데 살아 있는 것
const foes = g => g.actors.filter(a => a.team === 'hero' && live(a) && !a.hidden);
// 등 뒤(또는 바로 옆)에 붙은 상대가 있나 — 꼬리 휩쓸기 판단
function behind(e, d = 1.6) {
  return foes(e.game).some(a => Math.abs(a.z - e.z) < .5 && Math.abs(a.x - e.x) < d && sign(a.x - e.x) === -e.facing);
}
function meleeMove(e, t, near = 1) {   // 보통 졸개처럼 차례(token)를 받아 다가감 (공격은 따로)
  const keep = e.cool; e.cool = 1; e.brawler(0, t); e.cool = keep;
  const dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z);
  return e.tokenTarget === t && dx < (1.25 * near) * e.scale + .15 && dz < .4 && e.cool <= 0;
}
function keepAway(e, t, B) {   // 거리를 두는 적: 개체마다 선호 거리가 조금씩 다름
  const side = e.x < t.x ? -1 : 1, dx = Math.abs(t.x - e.x);
  const pref = B.keep[0] + (e.slot + 1) / 2 * (B.keep[1] - B.keep[0]);
  let tx = t.x + side * pref, sp = e.def.speed;
  if (dx < B.back) { tx = e.x + side * 3; sp *= 1.2; }
  const tz = e.inLane(t.z + e.slot * .4);
  e.moveToward(e.inScreen(tx, 1.2, tz), tz, sp);
  e.face(t);
}

// ================================================================ [lzform][lzcrane] 친위대 진형 — 학익진
//  주인공을 가운데 둔 타원 위 자리: 0° = 방패 벽(앞), 180° = 반대편. 수호병 앞 · 발톱 전사 위아래 날개 · 창잡이 날개 끝(간격 유지 + 투창)
const FM = Z.formation, RAD = Math.PI / 180;
const standing = e => live(e) && e.team === 'enemy' && !e.grabbedBy && !['down', 'getup', 'ko', 'dying'].includes(e.state);
const members = f => [...f.guards, ...f.spears, ...f.wars];
function breakForm(g, why) {
  const R = S(g), f = R.fm; if (!f) return;
  R.fm = null; R.fmBroken = FM.broken;
  for (const e of [...f.spears, ...f.wars]) if (live(e)) { e.lzDaze = FM.daze; e.cool = Math.max(e.cool, FM.daze); }
  for (const e of members(f)) { e.lzFm = null; e.lzSlot = null; }
  const lead = f.guards.find(live) ?? f.spears.find(live);
  if (lead) g.texts.add(lead.x, lead.y + 2.4 * lead.scale, lead.z, '진형 붕괴', 'item');   // 정보성 작은 글씨
  log(g, 'fmBreak'); log(g, 'fmBreak_' + why);
}
// 날개 자리 나누기: z 순서로 아래쪽 절반은 −, 위쪽 절반은 + 날개, 안쪽부터 한 칸씩
function wingRoles(list, p) {
  const s = [...list].sort((a, b) => a.z - b.z), lo = [], hi = [];
  s.forEach((e, i) => ((i < s.length / 2 && !(s.length === 1 && e.z > p.z)) ? lo : hi).push(e));
  lo.reverse().forEach((e, k) => { e.lzRole = { side: -1, lv: k }; });
  hi.forEach((e, k) => { e.lzRole = { side: 1, lv: k }; });
}
function slotAt(f, deg, r) {   // 학익진 타원 위 한 점
  const a = deg * RAD;
  return { x: f.cx - f.dir * Math.cos(a) * r, z: f.cz + Math.sin(a) * r * FM.zK };
}
// 날개 자리가 화면 밖이면 각도를 주인공 위아래(90° 쪽)로 접어 화면 안에 둠 (화면 끝에서 한데 몰려 뭉치지 않게)
function fitSlot(g, f, deg, r) {
  const hw = (g.viewHalf ?? 8) - FM.edge;
  for (let d = deg; Math.abs(d) >= 70; d -= sign(deg) * 10) { const s = slotAt(f, d, r); if (Math.abs(s.x - g.camX) < hw) return s; }
  const s = slotAt(f, sign(deg) * 70, r); s.x = clamp(s.x, g.camX - hw, g.camX + hw); return s;
}
function formTick(g, dt) {
  const R = S(g), p = g.player;
  R.fmBroken = Math.max(0, (R.fmBroken ?? 0) - dt);
  const f = R.fm;
  if (f) {
    f.spears = f.spears.filter(e => live(e) && e.hasArms());
    f.wars = f.wars.filter(live);
    if (f.guards.some(e => !live(e) || e.grabbedBy || e.guardBroken > 0 || ['down', 'getup', 'ko', 'dying'].includes(e.state))) return breakForm(g, 'guard');
    if (!f.spears.length || !live(p)) { for (const e of members(f)) { e.lzFm = null; e.lzSlot = null; } R.fm = null; return; }   // 창잡이가 다 죽으면 조용히 풂
    f.x = f.guards.reduce((a, e) => a + e.x, 0) / f.guards.length;
    const fy = g.floorAt(p.x, p.z);
    if (!p.grounded && (p.state === 'jump' || p.state === 'attack') && p.y > (fy > -90 ? fy : p.y) + FM.jumpH && Math.abs(p.x - f.x) < FM.jumpNear) return breakForm(g, 'jump');   // 방패 벽 위로 뛰어듦
    if ((p.x - f.x) * f.dir < -FM.rear) return breakForm(g, 'rear');   // 벽 뒤로 넘어감
    // [lzdeploy] 세 박자: 벌려 서기(deploy) → 멈춰 진을 침(hold) → 발맞춰 조여 옴(advance)
    f.t += dt;
    if (f.ph === 'deploy') {
      const all = members(f).filter(live);
      if (f.t > FM.deploy.t || all.every(e => e.lzSlot && Math.hypot(e.x - e.lzSlot.x, e.z - e.lzSlot.z) < FM.deploy.near)) {
        f.ph = 'hold'; f.t = 0; log(g, 'fmHold');
        for (const e of f.guards) { g.debris.puff(e.x + e.facing * .5, e.y + .1, e.z, [0xbda57a, 0x8f7c5c], 10, 2, .15, .5, .3); }
        g.sfx?.('clang'); g.shake?.(.12);
        const ld = f.guards[0]; g.texts.add(ld.x, ld.y + 2.4 * ld.scale, ld.z, '학익진', 'item');   // 정보성 작은 글씨
      }
    } else if (f.ph === 'hold') {
      if (f.t > FM.hold) { f.ph = 'advance'; f.t = 0; log(g, 'fmAdvance'); }
    } else {
      f.step = (f.t % FM.beat) < FM.beat * FM.duty;   // 움직이는 박자에만 포위망 중심이 주인공을 따라가고 조여 옴
      // 덤벼드는 차례: 한 번에 하나만 자리를 떠나 공격하고, 나머지는 진을 지킴 (모두 한꺼번에 덤비면 다시 우르르 뭉침)
      const tn = f.turn;
      if (tn && (!live(tn) || tn.lzTurnDone || g.time - f.turnAt > FM.turnMax)) { f.turn = null; f.turnNext = g.time + rand(...FM.turnGap); }
      if (!f.turn && g.time >= (f.turnNext ?? 0)) {
        const pool = [...f.guards, ...f.wars].filter(e => live(e) && e.cool <= 0);
        if (pool.length) { f.turn = pool[(f.turnI = ((f.turnI ?? -1) + 1)) % pool.length]; f.turn.lzTurnDone = false; f.turnAt = g.time; log(g, 'fmTurn'); }
      }
      if (f.step) {
        const k = Math.min(1, dt * FM.follow); f.cx += (p.x - f.cx) * k; f.cz += (p.z - f.cz) * k;
        f.k = Math.max(1, f.k - FM.close * dt / FM.duty);
      }
    }
    const n = f.guards.length;
    f.guards.forEach((e, i) => { e.lzSlot = slotAt(f, (i - (n - 1) / 2) * FM.guard.arc, FM.guard.r * e.scale * f.k); });
    const gz = f.guards.reduce((a, e) => a + e.z, 0) / n;
    for (const e of f.spears) {
      if (e === f.back) { const gx = f.guards.reduce((a, v) => a + v.x, 0) / n; e.lzSlot = { x: gx - f.dir * FM.back, z: gz, back: true }; continue; }   // 방패 뒤
      const r = e.lzRole; e.lzSlot = fitSlot(g, f, r.side * Math.min(175, FM.spear.ang[0] + r.lv * FM.spear.ang[1]), Math.min(FM.spear.r * f.k, Math.max(FM.spear.r, FM.spearMax)));
    }
    for (const e of f.wars) { const r = e.lzRole; e.lzSlot = fitSlot(g, f, r.side * Math.min(170, FM.warrior.ang[0] + r.lv * FM.warrior.ang[1]), FM.warrior.r * f.k); }
    return;
  }
  if (R.fmBroken > 0 || !live(p)) return;
  const ok = e => standing(e) && e.onScreen(1) && !(e.lzDaze > 0);
  const guards = g.enemies.filter(e => e.def?.lz === 'guard' && ok(e) && e.guardBroken <= 0);
  const spears = g.enemies.filter(e => e.def?.lz === 'spear' && ok(e) && e.hasArms());
  if (guards.length < FM.need[0] || spears.length < FM.need[1]) return;
  const gx = guards.reduce((a, e) => a + e.x, 0) / guards.length;
  const dir = sign(p.x - gx) || 1;
  const back = spears.length >= 3 ? spears.reduce((a, e) => ((e.x - p.x) * -dir > (a.x - p.x) * -dir ? e : a)) : null;   // 셋 이상이면 벽 쪽에 가장 가까운 하나는 방패 뒤
  const wingSp = spears.filter(e => e !== back).slice(0, FM.wingMax);
  const wars = g.enemies.filter(e => e.def?.lz === 'warrior' && ok(e)).slice(0, Math.max(0, FM.wingMax - wingSp.length));
  wingRoles(wingSp, p); wingRoles(wars, p);
  R.fm = { dir, x: gx, cx: p.x, cz: p.z, guards: guards.sort((a, b) => a.z - b.z), spears, wars, back, nextThrow: 0, ph: 'deploy', t: 0, k: FM.deploy.k, step: false };
  for (const e of members(R.fm)) { e.lzFm = R.fm; e.lzDaze = 0; }
  log(g, 'form');
}
const face = (e, t) => { e.facing = sign(t.x - e.x) || e.facing; };
// 날개가 주인공 반대편 자리로 갈 땐 주인공을 뚫고 가지 않고 위아래로 크게 돌아감 (학익진 날개가 감싸는 모양)
function route(e, s, t) {
  if ((s.x - t.x) * (e.x - t.x) < 0 && Math.abs(e.x - t.x) < 2.6) return [s.x, e.inLane(t.z + (e.lzRole?.side ?? (sign(e.z - t.z) || 1)) * FM.sweep)];
  return [s.x, s.z];
}
// 자리로 이동: 벌려 서는 동안은 뛰고(deploy.run), 진을 친 뒤엔 모두 같은 걸음(march) — 멈추는 박자엔 자리에 서 있음
function goSlot(e, x, z, mul = 1) {
  const f = e.lzFm, far = Math.hypot(e.x - x, e.z - z) > FM.catchUp;   // 자리에서 멀리 벗어난 놈은 뛰어서 따라붙음
  const sp = f.ph === 'deploy' || far ? e.def.speed * FM.deploy.run : FM.march * mul;
  e.moveToward(e.inScreen(x, 1.0, z), e.inLane(z), sp);
}
const set = f => f.ph === 'advance';   // 진을 다 친 뒤에만 공격
const FORM = {
  guard(e, t) {   // 앞쪽 방패 벽: 자리를 지키다 차례가 오면 밀치러 들어옴 (돌아서지 않음 — 뒤가 약점)
    const f = e.lzFm, s = e.lzSlot, B = FM.guard, press = set(f) && f.turn === e && e.cool <= 0;
    if (press) e.moveToward(t.x - f.dir * B.press * e.scale, e.inLane(t.z + (s.z - f.cz) * .4), e.def.speed * B.step);
    else goSlot(e, s.x, s.z);
    e.facing = f.dir; e.turnT = 0;
    const dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z);
    if (press && dx < 1.7 * e.scale && dz < .55) { e.doAttack('lzBash'); e.cool = rand(...Z.guard.cool) * 1.3; e.lzTurnDone = true; log(e.game, 'fmBash'); }
  },
  spear(e, t) {   // 날개 끝: 간격을 지키며 던질 차례가 오면 주인공 줄(z)에 맞춰 투창 · 방패 뒤 창잡이는 방패 너머로 찌름
    const f = e.lzFm, s = e.lzSlot, B = FM.spear, g = e.game;
    const dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z);
    e.lzJavCd ??= rand(.4, 1.6);
    if (e.cool <= 0 && dx < B.near && dz < .45) { face(e, t); e.doAttack(behind(e, 1.3) || Math.random() < .5 ? 'lzTail' : 'lzThrust'); e.cool = rand(...Z.spear.cool); return; }   // 너무 붙으면 찌르기·꼬리
    if (s.back) {
      goSlot(e, s.x, set(f) ? s.z * .5 + t.z * .5 : s.z); e.facing = f.dir;
      if (set(f) && e.cool <= 0 && dx < FM.reach && dz < .5 && Math.abs(e.x - s.x) < .6) { e.doAttack('lzThrust'); e.cool = rand(...FM.thrustCool); log(g, 'fmThrust'); }
      return;
    }
    const [rx, rz] = route(e, s, t), ready = set(f) && e.lzJavCd < B.align && e.hasArms() && rz === s.z;
    goSlot(e, rx, ready ? t.z : rz, ready ? 1.3 : 1);
    face(e, t);
    if (ready && e.cool <= 0 && e.lzJavCd <= 0 && g.time >= f.nextThrow && Math.abs(e.x - s.x) < 1.0 && dx > B.range[0] && dx < B.range[1] && dz < .4 && e.onScreen(ONSCREEN.aiMargin)) {
      e.doAttack('lzJavelin'); e.lzJavCd = rand(...B.javCd); f.nextThrow = g.time + B.volley; e.cool = .8; log(g, 'fmJav');
    }
  },
  warrior(e, t) {   // 위아래 날개: 포위망을 지키다 차례가 오면 옆·뒤에서 덤벼들어 할퀴고 돌아감
    const s = e.lzSlot, B = FM.warrior, f = e.lzFm;
    const dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z);
    if (set(f) && f.turn === e && e.cool <= 0) {
      const sd = sign(e.x - t.x) || 1;
      e.moveToward(t.x + sd * 1.0, t.z, e.def.speed * 1.15); face(e, t);
      if (dx < 1.3 && dz < .4) { e.doAttack(behind(e) ? 'lzTail' : 'lzClaw'); e.cool = rand(...B.cool); e.lzTurnDone = true; log(e.game, 'fmClaw'); }
      return;
    }
    const [rx, rz] = route(e, s, t); goSlot(e, rx, rz); face(e, t);
  },
};

// ================================================================ AI
const LZ = {
  warrior(e, t) {
    const B = Z.warrior;
    if (e.cool <= 0 && behind(e) && Math.random() < B.behindTail) { e.doAttack('lzTail'); e.cool = rand(...B.cool) + .3; return; }
    if (meleeMove(e, t)) {
      if (e.lzCombo) { e.doAttack('lzClaw2'); e.lzCombo = false; e.cool = rand(...B.cool); }
      else if (Math.random() < B.tailP) { e.doAttack('lzTail'); e.cool = rand(...B.cool) + .3; }
      else { e.doAttack('lzClaw'); if (Math.random() < B.combo && e.hasArms()) { e.lzCombo = true; e.cool = .1; } else e.cool = rand(...B.cool); }
    }
  },
  spear(e, t) {
    const B = Z.spear, dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z);
    e.lzJavCd = (e.lzJavCd ?? rand(...B.first));
    if (e.cool <= 0 && dx < 1.3 && dz < .45) { e.face(t); e.doAttack(behind(e, 1.3) || Math.random() < .5 ? 'lzTail' : 'lzThrust'); e.cool = rand(...B.cool); return; }
    if (e.cool <= 0 && dx >= B.keep[0] - .3 && dx <= B.keep[1] + .2 && dz < .35 && e.hasArms()) { e.face(t); e.doAttack('lzThrust'); e.cool = rand(...B.cool); return; }
    if (e.cool <= 0 && e.lzJavCd <= 0 && dx > B.throwRange[0] && dx < B.throwRange[1] && dz < .5 && e.hasArms() && e.onScreen(ONSCREEN.aiMargin) && Math.random() < B.throwP) {
      e.face(t); e.doAttack('lzJavelin'); e.lzJavCd = rand(...B.javCd); e.cool = rand(...B.cool); return;
    }
    keepAway(e, t, e.lzJavCd <= 0 && e.hasArms() ? B.far : B);   // 투창 차례면 던질 거리까지 물러남
  },
  spitter(e, t) {
    const B = Z.spitter, dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z);
    e.lzSpitCd = (e.lzSpitCd ?? rand(...B.first));
    if (e.cool <= 0 && dx < 1.05 && dz < .4) { e.face(t); e.doAttack('lzBite'); e.cool = rand(.9, 1.4); return; }
    if (e.cool <= 0 && e.lzSpitCd <= 0 && dx > B.range[0] && dx < B.range[1] && e.onScreen(ONSCREEN.aiMargin)) { e.face(t); e.doAttack('lzSpit'); e.lzSpitCd = rand(...B.cool); e.cool = .6; return; }
    keepAway(e, t, B);
  },
  guard(e, t, dt) {   // 맨홀 방패병처럼 천천히 돌아섬 → 방패가 늘 앞을 막음
    const B = Z.guard, g = e.game, side = e.x < t.x ? -1 : 1, want = t.x > e.x ? 1 : -1;
    if (e.cool <= 0 && behind(e, 1.8) && Math.random() < .7) { e.doAttack('lzTail'); e.cool = rand(...B.cool); return; }
    if (want !== e.facing) { e.turnT += dt; if (e.turnT > B.turn) { e.facing = want; e.turnT = 0; } } else e.turnT = 0;
    const tok = g.requestToken(e, t), dist = tok ? 1.05 * e.scale : e.wait;
    e.moveToward(tok ? t.x + side * dist : e.inScreen(t.x + side * dist, .6), tok ? t.z : t.z + e.slot, e.def.speed * (tok ? 1 : .7));
    const dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z);
    if (tok && dx < 1.9 && dz < .45 && e.cool <= 0 && e.facing === want) {
      if (dx > .7 && Math.random() < B.tailP) { e.facing = -want; e.doAttack('lzMace'); log(g, 'maceStart'); }   // 등을 돌려 꼬리 철퇴 (방패가 반대쪽 — 응징 틈)
      else e.doAttack('lzBash');
      e.cool = rand(...B.cool);
    }
  },
};

// ================================================================ 공격 진행 (actor.js activeFrame → foeActive)
function handPos(e) { return [e.x + e.facing * .45 * e.scale, e.y + 1.35 * e.scale, e.z + .05]; }
function mouthPos(e) { return [e.x + e.facing * .62 * e.scale, e.y + 1.42 * e.scale, e.z + .05]; }
function lzActive(e, a, dt) {
  const d = a.def, g = e.game;
  if (a.spawned) return true;
  a.spawned = true;
  switch (d.lz) {
    case 'javelin': {
      const B = Z.javelin, p = handPos(e);
      S(g).shots.push({ kind: 'jav', x: p[0], y: p[1], z: e.z, vx: e.facing * B.speed, life: B.life, owner: e, team: e.team, dmg: B.dmg * (e.power ?? 1), knock: B.knock });
      g.sfx?.('swing'); log(g, 'javelin');
      return true;
    }
    case 'spit': {
      const B = Z.spit, p = mouthPos(e), t = e.target ?? g.player;
      const tx = clamp(t.x + (t.vx ?? 0) * B.time * .5, e.x - 9, e.x + 9), tz = clamp(t.z, LANE.zMin + .2, LANE.zMax - .2);
      const fy = g.floorAt(tx, tz);
      S(g).shots.push({ kind: 'spit', x0: p[0], y0: p[1], z0: p[2], x: p[0], y: p[1], z: p[2], tx, tz, ty: fy > -90 ? fy : 0, t: 0, T: B.time, owner: e, team: e.team });
      g.debris.puff(p[0], p[1], p[2], [0xffb024, 0xff7a1a], 8, 1.6, .12, .3, -.3);
      g.sfx?.('flame'); log(g, 'spit');
      return true;
    }
    case 'mace': {   // 꼬리 철퇴가 땅을 찍는 순간: 꼬리 판정 + 둘레 충격파
      const B = Z.slam, x = e.x - e.facing * 1.6 * e.scale, fy = e.floor ?? e.y;
      tryHits(g, e, a);
      for (const v of foes(g)) {
        if (a.hit.has(v) || v.y > fy + .35 || Math.hypot(v.x - x, (v.z - e.z) * 1.4) > B.r) continue;
        a.hit.add(v);
        applyHit(g, v, { attacker: e, dmg: B.dmg * (e.power ?? 1), knock: B.knock, dir: sign(v.x - x) || -e.facing, zone: 'low', knockdown: true, launch: 3, sever: .2, hitstop: .08, shake: .15 });
        log(g, 'shock');
      }
      g.shake?.(.35); g.sfx?.('crush');
      g.debris.puff(x, fy + .1, e.z, [0xbda57a, 0x8f7c5c, 0x6e5f48], 26, 4, .2, .6, .4);
      g.debris.sparks(x, fy + .2, e.z + .1, 0xffd27a, 10, 4);
      g.stains?.add?.(x, fy, e.z, 1, 1, .4);
      log(g, 'mace');
      return true;
    }
  }
  return false;
}

// ================================================================ 날아가는 것 · 불바다 (game.update에서 매 프레임)
export function updateLzFoes(g, dt) {
  const R = S(g), B = Z.spit;
  formTick(g, dt);   // [lzform]
  for (const s of R.shots) {
    if (s.kind === 'jav') {
      s.life -= dt; s.x += s.vx * dt; s.y -= dt * .6;
      if (s.life <= 0 || g.wallAt(s.x, s.z, s.y - .5)) { s.dead = true; g.debris.sparks(s.x, s.y, s.z, 0xd2b27a, 4, 2); continue; }
      for (const v of g.actors) {
        if (v.team === s.team || !live(v) || v.hidden) continue;
        if (Math.abs(v.x - s.x) > (v.radius ?? .3) + .15 || Math.abs(v.z - s.z) > Z.javelin.depth || s.y < v.y || s.y > v.y + (v.model.height ?? 1.8) * v.scale + .1) continue;
        applyHit(g, v, { attacker: s.owner, dmg: s.dmg, knock: s.knock, dir: sign(s.vx), zone: 'mid', mode: 'cut', sever: .6, hitstun: .25, hitstop: .06 });
        s.dead = true; log(g, 'javHit'); break;
      }
    } else if (s.kind === 'spit') {
      s.t += dt; const u = Math.min(1, s.t / s.T);
      s.x = s.x0 + (s.tx - s.x0) * u; s.z = s.z0 + (s.tz - s.z0) * u;
      s.y = s.y0 + (s.ty - s.y0) * u + Math.sin(u * Math.PI) * B.arcH;
      if (Math.random() < .8) g.debris.spawn(s.x, s.y, s.z, rand(-.4, .4), rand(-.2, .6), rand(-.3, .3), ...FIRE[(Math.random() * 4) | 0], .1 + Math.random() * .08, .25, -.2);
      if (u >= 1) {
        s.dead = true;
        R.fires.push({ x: s.tx, y: s.ty, z: s.tz, r: B.r, t: B.burn, T: B.burn, next: new Map(), owner: s.owner, lt: 0 });
        g.debris.puff(s.tx, s.ty + .2, s.tz, [0xffd060, 0xff8a20, 0xe05010], 24, 3.2, .18, .5, -.4);
        g.flashLight?.(s.tx, s.ty + .6, s.tz, LIGHT.blast);
        g.sfx?.('flame'); log(g, 'fire');
      }
    }
  }
  R.shots = R.shots.filter(s => !s.dead);
  // 불바다: 안에 선 몸(적 편 포함, 불침쟁이 자신은 빼고)을 태움
  for (const f of R.fires) {
    f.t -= dt; if (f.t <= 0) { f.dead = true; continue; }
    const k = Math.min(1, f.t / .6);
    const n = Math.ceil(dt * 70 * f.r * k);
    for (let i = 0; i < n; i++) {
      const an = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * f.r, c = FIRE[(Math.random() * 4) | 0];
      g.debris.spawn(f.x + Math.cos(an) * rr, f.y + .05, f.z + Math.sin(an) * rr * .7, rand(-.2, .2), rand(1.2, 2.8), rand(-.2, .2), c[0], c[1], c[2], .09 + Math.random() * .12, .3 + Math.random() * .3, -.45);
    }
    if (Math.random() < dt * 6) g.debris.spawn(f.x + rand(-f.r, f.r) * .6, f.y + .5, f.z, 0, 1.2, 0, ...SMOKE, .2, .9, -.3);
    if ((f.lt -= dt) <= 0) { f.lt = .12; g.flashLight?.(f.x, f.y + .5, f.z, { r: 3.2 * k, k: .9 * k, life: .16 }); }
    for (const v of g.actors) {
      if (!live(v) || v.hidden || v.def?.lz === 'spitter' || v.y > f.y + .5) continue;
      if (Math.hypot(v.x - f.x, (v.z - f.z) / .7) > f.r + (v.radius ?? .3) * .5) continue;
      if ((f.next.get(v) ?? -1) > g.time) continue;
      f.next.set(v, g.time + B.tick);
      if (v.team !== 'hero' && !(v.burnT > 0)) log(g, 'friendly');
      applyHit(g, v, { attacker: f.owner, dmg: B.dmg, knock: .6, dir: sign(v.x - f.x) || 1, zone: 'low', ignite: B.ignite, hitstun: .2, hitstop: .02, shake: .03 });
      log(g, 'burn');
    }
  }
  R.fires = R.fires.filter(f => !f.dead);
}

// 투창·불침·예고 고리·불바다 바닥 (rope 인스턴스 버퍼에 채움)
const JAV = [[.45, .32, .18], [.52, .38, .22]], TIP = [.62, .46, .24], RING = [1, .55, .12], RING_W = [1, .85, .5], SHOCK = [.85, .72, .45];
export function fillLzFoes(g, buf, n, cap) {
  const R = g.lz; if (!R || R.stage !== g.stage) return n;
  const put = (x, y, z, size, c, k = 1) => { if (n >= cap) return; const o = n * 7; buf[o] = x; buf[o + 1] = y; buf[o + 2] = z; buf[o + 3] = size; buf[o + 4] = c[0] * k; buf[o + 5] = c[1] * k; buf[o + 6] = c[2] * k; n++; };
  const ring = (x, y, z, r, c, k, gap = 3) => { const m = Math.ceil(Math.PI * 2 * r / .2); for (let i = 0; i < m; i++) { if ((i + Math.floor(g.time * 10)) % gap === 0) continue; const an = i / m * Math.PI * 2; put(x + Math.cos(an) * r, y + .04, z + Math.sin(an) * r * .7, .07, i % 4 ? c : RING_W, k); } };
  for (const s of R.shots) {
    if (s.kind === 'jav') {
      const f = sign(s.vx);
      for (let i = 0; i < 14; i++) put(s.x - f * i * .09, s.y + i * .006, s.z, .045, JAV[i % 2]);
      put(s.x + f * .06, s.y, s.z, .06, TIP); put(s.x + f * .12, s.y, s.z, .04, TIP);
    } else if (s.kind === 'spit') {
      put(s.x, s.y, s.z, .16, [1, .78, .25], 1.3); put(s.x, s.y, s.z, .24, [1, .45, .08], .9);
      const u = s.t / s.T, k = Math.floor(g.time * 12) % 2 ? 1.25 : .6;
      ring(s.tx, s.ty, s.tz, Z.spit.r * (1.15 - .15 * u), RING, k);   // 떨어질 자리 예고
      put(s.tx, s.ty + .05, s.tz, .12, RING_W, k);
    }
  }
  for (const f of R.fires) {   // 바닥에서 이글거리는 불씨
    const k = Math.min(1, f.t / .6);
    for (let i = 0; i < 14; i++) {
      const an = i * 2.4 + f.x, rr = f.r * (.25 + .7 * ((i * .37) % 1)), fl = .6 + .4 * Math.sin(g.time * 11 + i * 1.7);
      put(f.x + Math.cos(an) * rr, f.y + .03, f.z + Math.sin(an) * rr * .7, .1, FIRE[i % 4], fl * k * 1.2);
    }
  }
  // 꼬리 철퇴 예고: 찍을 자리의 고리 (점프로 피함)
  for (const e of g.enemies) {
    if (e.dead || e.attack?.def.lz !== 'mace' || e.attackPhase() !== 'startup') continue;
    const x = e.x - e.facing * 1.6 * e.scale, k = Math.floor(g.time * 14) % 2 ? 1.2 : .6;
    ring(x, (e.floor ?? e.y), e.z, Z.slam.r * .55, SHOCK, k, 4); ring(x, (e.floor ?? e.y), e.z, Z.slam.r, SHOCK, k * .8, 3);
  }
  return n;
}

// ================================================================ 자세 (actor.pose 뒤에 덧씌움)
const blend = (P, k, v, f) => { if (P[k]?.alive) P[k].rz += (v - P[k].rz) * f; };
const ease = x => 1 - (1 - x) * (1 - x) * (1 - x);
function lzPose(e, dt) {
  const at = e.attack, d = at?.def;
  if (!d || !d.anim?.startsWith('lz') || e.state !== 'attack') return;
  const P = e.parts, f = Math.min(1, dt * 22), ph = e.attackPhase(), t = e.game.time;
  const u = ph === 'startup' ? clamp(at.t / d.startup, 0, 1) : ph === 'active' ? clamp((at.t - d.startup) / d.active, 0, 1) : 1;
  const S0 = ph === 'startup', A = ph === 'active';
  switch (d.anim) {
    case 'lztail':   // 반대로 비틀며 웅크림 → 몸째 한 바퀴 휙 (꼬리가 다리 높이로 지나감)
      e.spin = S0 ? -.7 * u : A ? -.7 + (Math.PI * 2 + .7) * ease(u) : 0;
      blend(P, 'legF', .55, f); blend(P, 'legB', -.45, f); blend(P, 'shinF', -.5, f); blend(P, 'shinB', -.5, f);
      blend(P, 'torso', -.35, f); blend(P, 'armF', .9, f); blend(P, 'armB', .9, f);
      e.lowered = .1;
      break;
    case 'lzthrust':   // 창을 뒤로 당겼다(예고) 길게 내지름
      blend(P, 'armF', S0 ? .7 : 1.6, f); blend(P, 'handF', S0 ? -.5 : 0, f);
      blend(P, 'armB', S0 ? .4 : 1.2, f); blend(P, 'handB', .6, f);
      blend(P, 'torso', S0 ? .15 : -.3, f); blend(P, 'legF', S0 ? .3 : .75, f); blend(P, 'legB', -.5, f); blend(P, 'shinB', -.2, f);
      break;
    case 'lzthrow':   // 투창을 머리 뒤로 들어 올렸다 내던짐
      blend(P, 'armF', S0 ? 2.9 + Math.sin(t * 30) * .05 : 1.1, f); blend(P, 'handF', S0 ? .9 : 0, f);
      blend(P, 'torso', S0 ? .25 : -.3, f); blend(P, 'legF', .5, f); blend(P, 'legB', -.4, f);
      break;
    case 'lzspit': {   // 고개를 젖히고 목 주머니를 부풀림(떨림) → 앞으로 내밀며 뱉음
      const j = S0 ? Math.sin(t * 40) * .06 : 0;
      blend(P, 'head', S0 ? -.55 + j : .35, f); blend(P, 'torso', S0 ? .2 : -.35, f);
      blend(P, 'armF', .5, f); blend(P, 'armB', .5, f); blend(P, 'handF', 1.2, f); blend(P, 'handB', 1.2, f);
      break;
    }
    case 'lzbite': blend(P, 'head', S0 ? -.3 : .45, f); blend(P, 'torso', S0 ? .1 : -.45, f); break;
    case 'lzmace': {   // 등을 돌린 채 몸을 앞으로 숙여 꼬리 철퇴를 치켜듦 → 상체를 젖히며 꼬리로 땅을 찍음
      const j = S0 ? Math.sin(t * 34) * .04 : 0;
      blend(P, 'torso', S0 ? -.85 * u + j : A ? .35 : .1, f * (A ? 1.6 : 1));
      blend(P, 'head', S0 ? .5 : -.1, f); blend(P, 'legF', .55, f); blend(P, 'legB', -.55, f); blend(P, 'shinF', -.4, f); blend(P, 'shinB', -.3, f);
      blend(P, 'armF', .3, f);
      e.lowered = S0 ? .12 * u : .05;
      break;
    }
  }
}


// ================================================================ [lzscale] 황금 비늘 갑옷
const SC = Z.scales;
const GOLD = [[1, .84, .12], [1, .72, .08], [.95, .9, .4]];
function scInit(e) {
  if (e.lzScMax == null) { e.lzScMax = (SC.hp[e.def.lz] ?? 20) * (e.maxHp / (e.def.hp || e.maxHp)); e.lzSc = e.lzScMax; e.lzGold = 0; }
}
function scaleHit(g, v, dmg, h) {
  scInit(v);
  if (!(v.lzSc > 0) || dmg <= 0) return;
  const raw = dmg / SC.armor * (h.explosion ? SC.blast : 1);
  v.lzSc -= raw; v.lzGold += raw;
  const dir = h.dir || sign(v.x - (h.attacker?.x ?? v.x)) || 1, y = v.y + 1.1 * v.scale;
  if (!h.ignite) for (let i = 0; i < SC.flakes; i++) { const c = GOLD[i % 3]; g.debris.spawn(v.x - dir * .1, y + rand(-.4, .4), v.z + .2, dir * rand(.5, 3) + rand(-1, 1), rand(1.5, 4), rand(-1, 1), c[0], c[1], c[2], rand(.06, .1), rand(.6, 1.1), 1); }
  log(g, 'scale');
  const hero = h.attacker?.team === 'hero';
  if (hero && v.lzGold >= SC.gold && g.time - (v.lzGoldT ?? -9) > SC.gap) { v.lzGold = Math.min(v.lzGold - SC.gold, SC.gold); v.lzGoldT = g.time; g.goreBonus(v, 'lzScale'); log(g, 'scaleGold'); }
  if (v.lzSc <= 0) {   // 다 벗김: 남은 비늘이 한꺼번에 우수수 + 붉은 살
    v.lzSc = 0;
    for (let i = 0; i < 26; i++) { const c = GOLD[i % 3]; g.debris.spawn(v.x, v.y + rand(.4, 1.8) * v.scale, v.z, rand(-3, 3), rand(2, 5), rand(-1.5, 1.5), c[0], c[1], c[2], rand(.07, .12), rand(.8, 1.4), 1); }
    g.debris.sparks(v.x, y, v.z + .2, 0xffe070, 12, 4);
    if (hero) g.goreBonus(v, 'lzStrip');
    log(g, 'strip');
  }
}

// ================================================================ 붙이기
export function installLz(Enemy, Game) {
  const E = Enemy.prototype, fa = E.foeActive, po = E.pose, ti = E.tint;
  E.foeActive = function (a, dt) { return a.def.lz ? lzActive(this, a, dt) : fa?.call(this, a, dt); };
  E.pose = function (dt) { po.call(this, dt); if (this.def?.lz) lzPose(this, dt); };
  E.lizard = function (dt, t) {
    this.lzJavCd != null && (this.lzJavCd -= dt);
    this.lzSpitCd != null && (this.lzSpitCd -= dt);
    if (this.lzDaze > 0) {   // [lzform] 진형이 깨져 어리둥절: 두리번거리며 멈춤
      this.lzDaze -= dt; this.vx *= .8; this.vz *= .8;
      this.facing = Math.floor(this.lzDaze * 2.5) % 2 ? 1 : -1;
      return;
    }
    if (this.lzFm && FORM[this.def.lz]) { if (this.lzSlot) FORM[this.def.lz](this, t, dt); return; }   // 자리는 formTick이 매 프레임 정함 (짠 프레임엔 아직 없음)
    (LZ[this.def.lz] ?? LZ.warrior)(this, t, dt);
  };
  // [lzscale] 받는 피해 배수: 비늘이 있으면 armor, 다 벗기면 flesh (다른 효과가 정한 배수 _dtm에 곱함)
  Object.defineProperty(E, 'dmgTakenMul', {
    configurable: true,
    get() { const b = this._dtm ?? 1; if (!this.def?.lz) return b; scInit(this); return b * (this.lzSc > 0 ? SC.armor : SC.flesh); },
    set(v) { this._dtm = v; },
  });
  // 벗겨질수록 붉은 살이 드러남
  E.tint = function () {
    const t = ti.call(this);
    if (t || !this.def?.lz || this.lzScMax == null) return t;
    const k = 1 - Math.max(0, this.lzSc) / this.lzScMax; if (k < .05) return null;
    const T = (this.lzTint ??= [...SC.red]); T[3] = SC.red[3] * (this.lzSc > 0 ? k * .6 : 1); return T;
  };
  if (!Game) return;
  const G = Game.prototype, od = G.onDamage, ia = G.interact;
  G.onDamage = function (v, dmg, h, back) { if (v.def?.lz && v.team === 'enemy') scaleHit(this, v, dmg, h); return od.call(this, v, dmg, h, back); };
  // [lzform] 진형의 방패를 붙잡으면 방패를 비틀어 젖힘 → 진형 붕괴, 그대로 번쩍 들림
  G.interact = function (p) {
    const e = this.grabbable?.(p);
    if (e?.lzFm && e.def?.lz === 'guard' && !p.weapon && this.lAction?.(p)?.obj === e) { e.guardBroken = Math.max(e.guardBroken, .6); breakForm(this, 'grab'); }
    return ia.call(this, p);
  };
}

// ================================================================ 무기방 PageDown: 리자드맨 소환 순환
export const LAB_LZ_SETS = [
  { name: '황금 발톱 전사 셋', list: ['lz_warrior', 'lz_warrior', 'lz_warrior'] },
  { name: '창잡이 둘', list: ['lz_spear', 'lz_spear'] },
  { name: '불침쟁이 둘 + 졸개', list: ['lz_spitter', 'lz_spitter', 'grunt', 'grunt'] },
  { name: '비늘 방패 수호병', list: ['lz_guard'] },
  { name: '친위대 학익진 (수호병 둘 + 창잡이 셋 + 전사 둘)', list: ['lz_guard', 'lz_guard', 'lz_spear', 'lz_spear', 'lz_spear', 'lz_warrior', 'lz_warrior'], same: true },
  { name: '리자드맨 부대', list: ['lz_guard', 'lz_warrior', 'lz_warrior', 'lz_spear', 'lz_spitter'] },
];
export function labSpawnLzFoes(g, i = null) {
  const L = g.lab; if (!L) return null;
  i = L.lzSet = i ?? ((L.lzSet ?? -1) + 1) % LAB_LZ_SETS.length;
  const set = LAB_LZ_SETS[i], p = g.player;
  for (const a of g.actors) if (a.team !== 'hero') { a.dead = true; a.remove = true; a.team = 'enemy'; g.releaseToken(a); }
  S(g).shots = []; S(g).fires = []; S(g).fm = null; S(g).fmBroken = 0;
  L.attack = true; L.count = 0;
  set.list.forEach((type, k) => {
    const sd = set.same ? 1 : k % 2 ? -1 : 1, e = g.spawnEnemy(type, sd);   // same: 한쪽에서 (진형)
    e.x = p.x + sd * (set.same ? (type === 'lz_guard' ? 4.2 : 5.2 + k * .25) : 4.5 + k * .7); e.z = clamp(p.z + (k % 3 - 1) * .8, LANE.zMin + .3, LANE.zMax - .3);
    const fy = g.floorAt(e.x, e.z); if (fy > -90) { e.y = fy; e.groundY = fy; }
    e.facing = e.x > p.x ? -1 : 1; e.entered = true;
  });
  g.banner(`무기방: ${set.name} (PageDown — 다음)`, 1.6);
  return set.name;
}
export const labLzNext = g => LAB_LZ_SETS[((g.lab?.lzSet ?? -1) + 1) % LAB_LZ_SETS.length].name;
