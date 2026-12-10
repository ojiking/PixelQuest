// [playtest] 자동 플레이 봇 — 밸런스 기준선 측정 (게임 테스터용)
//  개발자 챕터 선택(devch)으로 챕터를 시작해, 키 입력 상태(g.input.down/just)만 바꿔 실제로 싸우며 진행한다.
//  무적·적 즉사 같은 치트는 쓰지 않음. 단 REVIVE=1(기본)이면 '쓰러지는 순간'을 기록한 뒤 체력을 채워 이어서 측정함
//  (뒤쪽 구역의 피해량까지 재려고 — 보고서에는 첫 사망 지점을 따로 적음). REVIVE=0이면 진짜로 쓰러지고 그 판은 끝.
//  구역마다: 잠길 때/풀릴 때 체력, 이동 중·전투 중 받은 피해, 피해 출처, 먹은 음식(+회복), 부순 상자, 쓴 무기, 처치 수, 걸린 시간, 사망.
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) CH=1,3 RUNS=1 MAXMIN=9 TAG=a node playtest_bot.js
//  CH: 챕터 목록 · RUNS: 챕터마다 몇 판 · MAXMIN: 한 판 최대 실제 시간(분) · REVIVE: 1 = 쓰러져도 이어서 측정 · SPEED: 한 화면에 게임을 몇 번 갱신(1 = 보통)
//  결과: out/playtest_<TAG>.json (+ 콘솔 요약)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.json': 'application/json' };
const CHS = (process.env.CH || '1').split(',').map(Number), RUNS = +(process.env.RUNS || 1), MAXMIN = +(process.env.MAXMIN || 9);
const REVIVE = process.env.REVIVE !== '0', SPEED = +(process.env.SPEED || 1), TAG = process.env.TAG || 'run';

// ---------------------------------------------------------------- 브라우저 안: 측정 + 조작
function pageBot(opt) {
  const PT = window.__pt = { opt, zones: {}, deaths: [], dmgBy: {}, events: [], perks: [], weapons: {}, food: { n: 0, heal: 0, supply: 0, supplyEaten: 0, other: 0 }, crates: 0, otherHeal: 0, healBy: {}, perkFx: { corpsebomb: 0, corpsebombKills: 0, executioner: 0, secondwind: 0 }, offers: [],
    hpIn: null, maxHpIn: null, bossDead: false, stuck: 0, nudges: 0, minHpRatio: 1, t0: null, dodges: 0, throws: 0, grabs: 0 };
  let g = null, p = null;
  const ev = (type, o = {}) => PT.events.push({ t: +(g.time - PT.t0).toFixed(1), type, ...o });
  const zkey = () => `s${g.run.stage}z${g.zoneIdx}`;
  const zrec = () => {
    const k = zkey();
    return PT.zones[k] ??= { stage: g.run.stage, zone: g.zoneIdx, trigger: g.stage.zones[g.zoneIdx]?.trigger ?? null, boss: !!g.stage.zones[g.zoneIdx]?.boss,
      travelDmg: 0, fightDmg: 0, hpLockStart: null, hpLockEnd: null, max: null, minHp: 1e9, tLock: null, fightSec: null, travelSec: 0, food: 0, foodHeal: 0, otherHeal: 0,
      crates: 0, weapons: [], kills: 0, deaths: [], src: {}, foes: {}, waves: g.stage.zones[g.zoneIdx]?.waves?.length ?? 0 };
  };
  let step = { heal: 0, revive: 0, src: null };
  // 출처 없는 피해: 가장 가까운 함정·장치 이름(클래스 이름)으로 적음
  const trapNear = (g, P) => {
    let best = null, bd = 4;
    for (const t of g.stage?.traps || []) { const x = t.x ?? t.cx ?? t.x0; if (x == null) continue; const d = Math.abs(x - P.x); if (d < bd) { bd = d; best = t; } }
    return 'trap:' + (best?.constructor?.name || best?.kind || 'other');
  };
  function install() {
    g = window.__game; p = g.player;
    const inp = g.input;
    // 피해 출처
    const od = g.onDamage;
    g.onDamage = function (v, dmg, h, back) {
      if (v === g.player) {
        const a = h?.attacker;
        step.src = a ? (a.type || a.team) + (a.attack ? '/' + (a.attack.key || a.attack.def?.anim || '?') : '') : h?.explosion ? 'explosion' : (h?.kind || 'trap/other');
      }
      return od.call(this, v, dmg, h, back);
    };
    const ef = g.eatFood;
    g.eatFood = function (pl, it) {
      const before = pl.hp, r = ef.call(this, pl, it);
      if (pl === g.player) { const h = pl.hp - before; step.heal += h; PT.food.n++; PT.food.heal += h; if (it.ptSup) PT.food.supplyEaten++; else PT.food.other++; const z = zrec(); z.food++; z.foodHeal += h; ev('eat', { heal: Math.round(h), model: it.model || 'food' }); }
      return r;
    };
    const bp = g.breakProp;
    g.breakProp = function (pr, dir) { if (pr.kind !== 'jerkyRack') { PT.crates++; zrec().crates++; } else ev('rack'); return bp.call(this, pr, dir); };
    const sd = g.supplyDrop;
    g.supplyDrop = function (...a) { const n0 = this.items.length, r = sd.apply(this, a); const fs = this.items.slice(n0).filter(i => i.kind === 'food'); fs.forEach(i => { i.ptSup = 1; }); PT.food.supply += fs.length; if (a[0]) ev('bossFood', { n: fs.length }); return r; };
    // 회복 출처: 절단(피의 맛·전투 식량), 처치(전투 식량), 보스방 정비(구역 잠길 때)
    const healWrap = (name, key) => { const f = g[name]; g[name] = function (...a) { const P = g.player, h0 = P?.hp; const r = f.apply(this, a); if (P && P.hp > h0 && P === g.player) { const d = P.hp - h0; PT.healBy[key] = (PT.healBy[key] || 0) + d; } return r; }; };
    healWrap('updateZones', 'bossRoom'); healWrap('kill', 'kill(식량)');
    // 처형자: 체력 40~70% 적의 머리를 날려 즉사 / 피의 맛: 절단 회복
    const svp = g.severPart;
    g.severPart = function (v, k, dir, h = {}) {
      const P = g.player, h0 = P.hp, ex = k === 'head' && h.attacker === P && !v.dead && v.hp > v.maxHp * .4 && v.hp <= v.maxHp * .7 && this.run?.perks.has('executioner');
      const r = svp.call(this, v, k, dir, h);
      if (ex && v.dead) PT.perkFx.executioner++;
      if (P.hp > h0) PT.healBy['절단(피의 맛·식량)'] = (PT.healBy['절단(피의 맛·식량)'] || 0) + (P.hp - h0);
      return r;
    };
    // 시체 폭탄: 처치 중 일어난 주인공 편 폭발과 그 폭발로 죽은 적
    const ex0 = g.explode; let inKill = 0;
    g.explode = function (...a) { const k0 = this.run.kills; const r = ex0.apply(this, a); if (inKill && a[5] === 'hero' && this.run.perks.has('corpsebomb')) { PT.perkFx.corpsebomb++; PT.perkFx.corpsebombKills += this.run.kills - k0; } return r; };
    const kl = g.kill; g.kill = function (...a) { inKill++; try { return kl.apply(this, a); } finally { inKill--; } };
    const hd = g.heroDown;
    g.heroDown = function (v, h) {
      if (v === g.player && this.run?.perks.has('secondwind') && !this.run.secondUsed) { PT.perkFx.secondwind++; ev('secondwind'); return hd.call(this, v, h); }   // 오뚝이가 먼저 버팀
      if (v === g.player) {
        const by = h?.attacker ? (h.attacker.type || h.attacker.team) : h?.explosion ? 'explosion' : step.src || 'other';
        const d = { t: +(g.time - PT.t0).toFixed(0), by, stage: g.run.stage, zone: g.zoneIdx, lock: !!g.lock, x: +v.x.toFixed(1) };
        PT.deaths.push(d); zrec().deaths.push(by); ev('death', d);
        if (opt.revive) { step.revive += v.maxHp - Math.max(0, v.hp); v.hp = v.maxHp; v.invuln = 2; return; }
      }
      return hd.call(this, v, h);
    };
    const fo = g.fallOut;
    g.fallOut = function (a) {
      if (a === g.player) {
        const d = { t: +(g.time - PT.t0).toFixed(0), by: 'FALL', stage: g.run.stage, zone: g.zoneIdx, lock: !!g.lock, x: +a.x.toFixed(1) };
        PT.deaths.push(d); zrec().deaths.push('FALL'); ev('fall', d);
        if (opt.revive) { const s = this.lastSafe; a.x = s.x; a.z = s.z; a.y = s.y; a.vy = 0; a.vx = a.vz = 0; a.fellOut = false; step.revive += a.maxHp - a.hp; a.hp = a.maxHp; a.invuln = 2; return; }
      }
      return fo.call(this, a);
    };
    // 게임 갱신을 감싸 매 갱신 전에 봇이 키를 정함 (SPEED배 빠르게도 가능)
    const up = g.update;
    g.update = function (dt) {
      let r;
      for (let k = 0; k < opt.speed; k++) {
        if (!this.running) return up.call(this, dt);
        const P = this.player;
        if (PT.t0 == null) { PT.t0 = this.time; PT.hpIn = P.hp; PT.maxHpIn = P.maxHp; PT.chapter = this.run.chapter; PT.startPerks = [...this.run.perks]; PT.startWeapon = P.weapon?.type ?? null; }
        const lockedBefore = !!this.lock, hp0 = P.hp, kills0 = this.run.kills, w0 = P.weapon?.type;
        step = { heal: 0, revive: 0, src: null };
        try { policy(dt); } catch (e) { PT.policyErr = String(e); }
        r = up.call(this, dt);
        if (k < opt.speed - 1) inp.just.clear();
        if (!this.player) break;
        // 측정
        const z = zrec();
        const dmg = Math.max(0, hp0 + step.heal + step.revive - P.hp), other = Math.max(0, P.hp - step.revive - step.heal - hp0);
        if (dmg > 0) { const src = step.src || (P.burning ? 'fire' : P.shockT > 0 ? 'shock' : trapNear(this, P)); PT.dmgBy[src] = (PT.dmgBy[src] || 0) + dmg; z.src[src] = (z.src[src] || 0) + dmg; if (this.lock) z.fightDmg += dmg; else z.travelDmg += dmg; }
        if (other > 0) { PT.otherHeal += other; z.otherHeal += other; }
        z.max = P.maxHp; z.minHp = Math.min(z.minHp, P.hp); PT.minHpRatio = Math.min(PT.minHpRatio, P.hp / P.maxHp);
        if (!this.lock) z.travelSec += dt;
        if (this.run.kills > kills0) z.kills += this.run.kills - kills0;
        const w1 = P.weapon?.type;
        if (w1 && w1 !== w0) { PT.weapons[w1] = (PT.weapons[w1] || 0) + 1; if (!z.weapons.includes(w1)) z.weapons.push(w1); }
        if (!lockedBefore && this.lock) { z.hpLockStart = Math.round(P.hp); z.tLock = this.time; ev('lock', { z: zkey(), hp: Math.round(P.hp) }); }
        if (this.lock) for (const e of this.enemies) if (!e.dead) z.foes[e.type] = 1;
        if (lockedBefore && !this.lock) {   // 구역 정리 → zoneIdx가 이미 다음으로 넘어감: 직전 구역 기록에 적음
          const k0 = `s${this.run.stage}z${this.zoneIdx - 1}`, zz = PT.zones[k0];
          if (zz) { zz.hpLockEnd = Math.round(P.hp); zz.fightSec = +(this.time - zz.tLock).toFixed(1); }
          ev('clear', { z: k0, hp: Math.round(P.hp) });
        }
        for (const e of this.enemies) if (e.dead && e.type === this.run.boss && !PT.bossDead) { PT.bossDead = true; ev('bossDead', { type: e.type }); }
        if (r === false) break;
      }
      return r;
    };
  }

  // ------------------------------------------------ 조작 정책
  const held = new Set(), M = { atkT: 0, lT: 0, kT: 0, dashT: 0, grabStep: 0, prog: { x: -1, t: 0 }, laneTry: 1, carryT: 0, dodgeUntil: 0, dodgeZ: 0 };
  function policy(dt) {
    const inp = g.input, P = g.player, T = g.time; PT.pol = (PT.pol || 0) + 1;
    // 지난 갱신의 '탭' 키는 뗌
    for (const c of ['KeyJ', 'KeyK', 'KeyL', 'KeyI']) if (!held.has(c)) inp.down.delete(c);
    const tap = c => { inp.just.add(c); inp.down.add(c); };
    const move = (mx, mz) => {
      for (const c of ['KeyD', 'KeyA', 'KeyW', 'KeyS']) inp.down.delete(c);
      if (mx > 0) inp.down.add('KeyD'); else if (mx < 0) inp.down.add('KeyA');
      if (mz > 0) inp.down.add('KeyS'); else if (mz < 0) inp.down.add('KeyW');
    };
    const holdKey = (c, on) => { if (on) { held.add(c); inp.down.add(c); } else { held.delete(c); inp.down.delete(c); } };
    if (!P || P.state === 'ko' || P.state === 'dying') { move(0, 0); holdKey('KeyJ', false); return; }
    // 잡혔거나 매달림·감김: J 연타
    if (P.state === 'latched' || P.state === 'grabbed' || P.state === 'held' || P.latchers?.length || P.wrapped || P.snatched) {
      move(Math.random() < .5 ? 1 : -1, 0); if (T > M.atkT) { M.atkT = T + .07; tap('KeyJ'); } return;
    }
    if (P.state === 'grab') {   // 번쩍 든 적: 두 번 치고 던짐
      move(0, 0); if (T > M.atkT) { M.atkT = T + .3; if (M.grabStep++ < 2) tap('KeyJ'); else { tap('KeyL'); M.grabStep = 0; PT.throws++; } } return;
    }
    const fl = (x, z) => g.floorAt(x, z);   // 낭떠러지 = PIT(−100). 대공동 바닥은 −82까지 내려가므로 기준은 −95 (예전 −50은 대공동 깊은 바닥을 낭떠러지로 봤음)
    const okFloor = (x, z) => { const f = fl(x, z); return f > -95 && f < P.y + 0.6 && f > P.y - 1.5; };
    const vis = a => Math.abs(a.x - g.camX) < g.viewHalf + 1;
    const foes = g.enemies.filter(e => !e.dead && !e.remove && e.state !== 'dying' && e.team === 'enemy' && vis(e));
    const dist = e => Math.abs(e.x - P.x) + 2 * Math.abs(e.z - P.z);
    foes.sort((a, b) => dist(a) - dist(b));
    const w = P.weapon, reach = w ? 1.6 : 1.05;
    let mx = 0, mz = 0;
    const hpR = P.hp / P.maxHp;
    // 0) [tgplan] 트리플 골든 드래곤 공략 — 하늘: 떨어진 폭탄 드럼통을 L로 줍고, 용 쪽을 보고 K 점프 중 L로 던짐(aimBarrel이 조준) → 날개 wingHits번이면 추락·멍함
    //    땅: 용 앞(아래 머리가 맞는 쪽)에 붙어 J 연타 · 브레스/부채꼴 예고면 옆 라인으로 비킴 · 바닥 불은 피함
    const tgd = g.enemies.find(e => e.def?.tgd && e.tg && !e.dead && !e.remove);   // 하늘의 용은 화면 밖(옆)에 떠 있을 때가 많아 foes(화면 안)에서 찾지 않음
    if (tgd) { PT.tgSeen = (PT.tgSeen || 0) + 1; const r = dragonPlan(tgd); if (r) return; }
    function dragonPlan(D) {
      const ph = D.tg.ph, fly = ph === 'sky' || ph === 'sky2' || ph === 'intro';
      const fires = g.tgd?.fires || [];
      const inFire = (x, z) => fires.some(f => Math.hypot(f.x - x, (f.z - z) * 1.2) < f.r + .35);
      const sideZ = (az, w) => { const c = [az - w - 1.1, az + w + 1.1].filter(z => okFloor(P.x, z) && !inFire(P.x, z)); c.sort((a, b) => Math.abs(a - P.z) - Math.abs(b - P.z)); return c[0]; };
      // 브레스·부채꼴: 예고~분사 동안 그 줄(aimZ)에서 벗어남
      const A = D.attack, k = A?.def?.tg || A?.key || '';
      if (A && /breath|fan/i.test(String(k) + (A.key || '')) && A.aimZ != null && Math.abs(P.z - A.aimZ) < 1.6) {
        const z = sideZ(A.aimZ, 1); if (z != null) { PT.tgDodge = (PT.tgDodge || 0) + 1; move(0, Math.sign(z - P.z)); return true; }
      }
      if (!fly && inFire(P.x, P.z) && !(ph === 'down' || ph === 'collapse')) { PT.tgFire = (PT.tgFire || 0) + 1; const z = sideZ(P.z, .6); move(0, z != null ? Math.sign(z - P.z) : 1); return true; }   // 하늘 단계는 드럼통이 우선 (불바다가 넓게 깔림)
      if (fly) {
        if (P.carry && (P.carry.kind === 'barrel' || P.carry.kind === 'moto')) {
          const s = Math.sign(D.x - P.x) || 1, dist = Math.abs(D.x - P.x);
          if (P.facing !== s) { move(s, 0); return true; }
          if (dist < 2.5) { move(-s, 0); return true; }   // 너무 가까우면 조금 물러남
          if (dist > 13) { move(s, 0); return true; }
          if (P.grounded && !M.tgJump && T > M.kT) { M.tgJump = T; M.kT = T + .6; tap('KeyK'); move(s, 0); return true; }
          if (!P.grounded && M.tgJump && T - M.tgJump > .12) { tap('KeyL'); M.tgJump = 0; PT.throws++; PT.tgAirThrows = (PT.tgAirThrows || 0) + 1; move(0, 0); return true; }
          if (P.grounded && M.tgJump && T - M.tgJump > .8) M.tgJump = 0;
          move(0, 0); return true;
        }
        if (P.carry) { tap('KeyL'); return true; }
        const b = g.props.filter(o => o.kind === 'barrel' && !o.broken && !(o.fuse >= 0) && g.floorAt(o.x, o.z) > -95).sort((a, c) => Math.abs(a.x - P.x) + Math.abs(a.z - P.z) - Math.abs(c.x - P.x) - Math.abs(c.z - P.z))[0];
        if (b) {
          const dx = b.x - P.x, dz = b.z - P.z;
          if (Math.abs(dx) < 0.8 && Math.abs(dz) < 0.5) { if (T > M.lT) { M.lT = T + .3; tap('KeyL'); PT.tgPick = (PT.tgPick || 0) + 1; } move(0, 0); return true; }
          PT.tgSeek = (PT.tgSeek || 0) + 1; move(Math.abs(dx) > .3 ? Math.sign(dx) : 0, Math.abs(dz) > .25 ? Math.sign(dz) : 0); return true;
        }
        // 드럼통이 아직 없음: 졸개가 있으면 싸우고(일반 정책), 없으면 용 아래 근처에서 대기
        if (foes.some(e => e !== D && Math.abs(e.x - P.x) < 4)) return false;
        const tx = D.x - D.facing * 3; move(Math.abs(tx - P.x) > 1 ? Math.sign(tx - P.x) : 0, 0); return true;
      }
      if (P.carry && (P.carry.kind === 'barrel' || P.carry.kind === 'moto')) { const s = Math.sign(D.x - P.x) || 1; if (P.facing !== s) { move(s, 0); return true; } tap('KeyL'); PT.throws++; return true; }
      // 땅: 앞쪽(용이 보는 쪽)에서 아래 머리를 침 — 멍함(down)·주저앉음(collapse)·휘청(stagger)이면 더 붙음
      const f = D.facing || 1, open = ph === 'down' || ph === 'collapse' || ph === 'stagger';
      const tx = D.x + f * (open ? 1.6 : 2.2), tz = D.z;
      const dx = tx - P.x, dz = tz - P.z;
      let mx = Math.abs(dx) > .35 ? Math.sign(dx) : 0, mz = Math.abs(dz) > .3 ? Math.sign(dz) : 0;
      if (!mx && !mz || (Math.abs(dx) < 1 && Math.abs(dz) < .5)) {
        if (P.facing !== -f) { move(-f, 0); return true; }
        if (T > M.atkT) { M.atkT = T + .12; tap('KeyJ'); PT.tgHitTries = (PT.tgHitTries || 0) + 1; }
        move(0, 0); return true;
      }
      if (mz && !okFloor(P.x, P.z + mz * .6)) mz = 0;
      move(mx, mz); return true;
    }
    // 1) 피하기: 공격 준비 중인 적(보스·예고 공격·큰 피해)이 가까움 → 라인을 바꾸거나 뒤로 대쉬
    if (T < M.dodgeUntil) { move(M.dodgeX || 0, M.dodgeZ); return; }
    const threat = foes.find(e => {
      if (!e.attack || e.attackPhase?.() !== 'startup') return false;
      const d = e.attack.def, rng = (d.range ? d.range[1] : 1.2) * (e.scale || 1) + (d.dash ? 1.5 : .5) + (e.isBoss ? .8 : 0);
      const big = d.telegraph || e.isBoss || d.knockdown || (d.dmg || 0) >= 14 || (e.scale || 1) > 1.2;
      return big && Math.abs(e.x - P.x) < rng && Math.abs(e.z - P.z) < (d.depth || .6) + .5;
    });
    if (threat && T > M.dashT - 0.5) {
      const away = Math.sign(P.x - threat.x) || -1;
      let dz = P.z > 0.7 ? -1 : 1; if (!okFloor(P.x, P.z + dz * 1.2)) dz = -dz;
      PT.dodges++;
      if (P.dashCd <= 0 && Math.random() < .5 && okFloor(P.x + away * 2, P.z)) { move(away, 0); tap('KeyI'); M.dashT = T + .6; M.dodgeUntil = T + .25; M.dodgeX = away; M.dodgeZ = 0; }
      else { M.dodgeUntil = T + .35; M.dodgeX = 0; M.dodgeZ = dz; move(0, dz); M.dashT = T + .5; }
      return;
    }
    // 2) 들고 있는 것(드럼통 등)은 가까운 적에게 던짐
    if (P.carry && !tgd) {
      const tgt = foes[0];
      if (tgt) { const s = Math.sign(tgt.x - P.x) || 1; if (P.facing !== s) { move(s, 0); return; } if (Math.abs(tgt.x - P.x) < 7 && T > M.lT) { M.lT = T + .5; tap('KeyL'); PT.throws++; move(0, 0); return; } move(s, Math.sign(tgt.z - P.z)); return; }
      if (T > M.lT) { M.lT = T + .5; tap('KeyL'); } return;
    }
    // 3) 음식: 다쳤으면 주우러 감 (닿으면 자동으로 먹음)
    const food = g.items.filter(i => i.kind === 'food' && !i.remove && !i.ptGiveUp && Math.abs(i.x - P.x) < 9 && okFloor(i.x, i.z)).sort((a, b) => Math.abs(a.x - P.x) - Math.abs(b.x - P.x))[0];
    const near = foes.filter(e => Math.abs(e.x - P.x) < 1.6 && Math.abs(e.z - P.z) < .7).length;
    if (food && (P.maxHp - P.hp >= (food.heal ?? 30) * .6 || hpR < .5) && (near === 0 || hpR < .4)) {
      if (food.ptChase == null) food.ptChase = T; else if (T - food.ptChase > 8) { food.ptGiveUp = true; PT.foodGiveUp = (PT.foodGiveUp || 0) + 1; }   // 8초 쫓아도 못 먹으면 포기 (못 닿는 자리)
      const dx = food.x - P.x, dz = food.z - P.z;
      mx = Math.abs(dx) > .2 ? Math.sign(dx) : 0; mz = Math.abs(dz) > .15 ? Math.sign(dz) : 0;
      return terrain(mx, mz);
    }
    // 4) 둘러싸이고 체력이 낮으면 대쉬로 빠져나감
    if (hpR < .3 && near >= 2 && P.dashCd <= 0 && T > M.dashT) {
      const away = Math.sign(P.x - foes[0].x) || -1;
      if (okFloor(P.x + away * 2, P.z)) { move(away, 0); tap('KeyI'); M.dashT = T + 1.2; PT.dodges++; return; }
    }
    // 5) 맨손이면 근처 무기를 주움
    if (!w) {
      const it = g.items.filter(i => i.kind === 'weapon' && !i.remove && Math.abs(i.x - P.x) < 5 && Math.abs(i.z - P.z) < 3 && okFloor(i.x, i.z)).sort((a, b) => Math.abs(a.x - P.x) - Math.abs(b.x - P.x))[0];
      if (it && (!foes[0] || Math.abs(foes[0].x - P.x) > 2)) {
        const dx = it.x - P.x, dz = it.z - P.z;
        if (Math.abs(dx) < .55 && Math.abs(dz) < .35) { if (T > M.lT) { M.lT = T + .35; tap('KeyL'); } move(0, 0); return; }
        return terrain(Math.abs(dx) > .25 ? Math.sign(dx) : 0, Math.abs(dz) > .2 ? Math.sign(dz) : 0);
      }
    }
    // 6) 싸움 / 7) 앞으로
    const t = foes[0];
    if (t && (g.lock || Math.abs(t.x - P.x) < 7)) {
      const dx = t.x - P.x, dz = t.z - P.z, side = Math.sign(dx) || 1, sc = t.scale || 1;
      const ideal = reach * .7 * Math.max(1, sc * .8);
      if (Math.abs(dz) > .22) mz = Math.sign(dz);
      if (Math.abs(dx) > ideal + .35) mx = side; else if (Math.abs(dx) < ideal - .5) mx = -side;
      const air = t.y - fl(t.x, t.z) > 1.2 * sc;   // 날고 있는 적: 점프 공격
      if (Math.abs(dz) < .35 && Math.abs(dx) < reach + .4 * sc) {
        if (P.facing !== side) mx = side;
        else {
          const hold = w && (w.type === 'chainsaw' || w.type === 'flamer');
          if (hold) { holdKey('KeyJ', true); }
          else if (T > M.atkT) {
            M.atkT = T + .12;
            if (!w && !t.isBoss && sc <= 1.1 && Math.abs(dx) < .85 && Math.random() < .04) { tap('KeyL'); PT.grabs++; }
            else if (air && P.grounded && T > M.kT) { M.kT = T + .8; tap('KeyK'); }
            else tap('KeyJ');
          }
        }
      } else holdKey('KeyJ', false);
      return terrain(mx, mz);
    }
    holdKey('KeyJ', false);
    // 길 위의 상자는 부수고 감
    const crate = g.props.find(o => !o.broken && (o.kind === 'crate' || o.kind === 'jerkyRack') && o.x > P.x - .5 && o.x - P.x < 3 && Math.abs(o.z - P.z) < 2.5);
    if (crate) {
      const dx = crate.x - P.x, dz = crate.z - P.z;
      if (Math.abs(dz) > .25) mz = Math.sign(dz);
      if (Math.abs(dx) > 1.1) mx = Math.sign(dx);
      else if (P.facing !== (Math.sign(dx) || 1)) mx = Math.sign(dx) || 1;
      else if (Math.abs(dz) < .35 && T > M.atkT) { M.atkT = T + .2; tap('KeyJ'); }
      return terrain(mx, mz);
    }
    mx = 1;
    if (T - M.prog.t > 4) mz = M.laneTry;
    return terrain(mx, mz);

    function terrain(mx, mz) {
      if (mx && P.grounded) {
        const f1 = fl(P.x + mx * .7, P.z);
        if ((f1 <= -95 || (f1 > P.y + .4 && f1 <= P.y + 1.3)) && T > M.kT) { M.kT = T + .5; tap('KeyK'); }
        else if (f1 > P.y + 1.3) mz = mz || M.laneTry;
      }
      if (mz && !okFloor(P.x, P.z + mz * .6) && fl(P.x, P.z + mz * .6) <= -95) mz = 0;   // 옆이 낭떠러지면 라인을 바꾸지 않음
      move(mx, mz);
      // 진행 막힘
      if (Math.abs(P.x - M.prog.x) > 1.5 || g.lock) M.prog = { x: P.x, t: T };
      else if (T - M.prog.t > 6) { M.laneTry = -M.laneTry; M.prog.t = T - 2; if (T > M.kT) { M.kT = T + 1; tap('KeyK'); } PT.stuck++; }
      if (!g.lock && T - (M.prog.t0 ?? T) > 0) { /* noop */ }
    }
  }
  // 오래 막히면(잠금 없이 45초 진행 없음) 앞으로 2 m 옮김 — 기하 구조 때문에 봇이 못 지나가는 곳 우회 (보고서에 횟수 기록)
  setInterval(() => {
    if (!g || !g.running || g.lock) { if (g) M.far = { x: g.player.x, t: g.time }; return; }
    M.far ??= { x: g.player.x, t: g.time };
    if (Math.abs(g.player.x - M.far.x) > 3) { M.far = { x: g.player.x, t: g.time }; return; }
    if (g.time - M.far.t > 45) {
      const P = g.player, s = g.stage.safeSpot?.(P.x + 2.5, P.z) ?? { x: P.x + 2.5, z: P.z };
      P.x = s.x; P.z = s.z; const f = g.floorAt(s.x, s.z); if (f > -95) { P.y = f; P.vy = 0; }
      PT.nudges++; ev('nudge', { x: +P.x.toFixed(1) }); M.far = { x: P.x, t: g.time };
    }
  }, 1000);
  const wait = setInterval(() => { if (window.__game?.player && window.__game.update) { clearInterval(wait); install(); } }, 50);
}

// ---------------------------------------------------------------- 바깥: 판 진행
(async () => {
  const browser = await chromium.launch();
  const all = [];
  for (const ch of CHS) for (let run = 0; run < RUNS; run++) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
    await page.addInitScript(() => { window.__flat = true; });
    await page.addInitScript(pageBot, { revive: REVIVE, speed: SPEED });
    await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
    if (process.env.LAB === 'tgd') {   // 무기방에서 용만 시험 (전략 확인용 — 무기방 주인공은 무적)
      await page.click('[data-act="lab"]'); await page.waitForTimeout(1500);
      await page.evaluate(() => { const g = window.__game; g.lab.count = 0; g.lab.attack = false; for (const e of g.enemies) { e.remove = true; e.dead = true; } });
      await page.keyboard.press('Delete'); await page.waitForTimeout(500);
    } else { await page.click(`[data-act="devch${ch}"]`); await page.waitForTimeout(800); }
    if (process.env.SHOW) await page.evaluate(v => { window.__game.foeShow = v; }, process.env.SHOW !== '0');   // [foeshow] SHOW=0이면 '작전 연기' 끈 채 비교
    const w0 = Date.now(); let end = 'timeout', lastLog = 0; const tallies = [];
    while (Date.now() - w0 < MAXMIN * 60000) {
      await page.waitForTimeout(400);
      const st = await page.evaluate(() => {
        const g = window.__game, PT = window.__pt;
        return { tally: document.querySelector('.bonusres h1')?.textContent || null, perk: document.querySelectorAll('[data-perk]').length, hub: !!document.querySelector('[data-act="hub"]'),
          h1: document.querySelector('#screen h1')?.textContent || null, running: g?.running, boss: PT?.bossDead, stage: g?.run?.stage, zone: g?.zoneIdx, nz: g?.stage?.zones?.length,
          x: g?.player?.x, L: g?.stage?.L, hp: g?.player?.hp, max: g?.player?.maxHp, deaths: PT?.deaths.length, t: g ? g.time - (PT?.t0 ?? g.time) : 0, chapter: g?.run?.chapter };
      });
      if (Date.now() - lastLog > 30000) { lastLog = Date.now(); if (process.env.LAB) console.log(await page.evaluate(() => JSON.stringify({ log: window.__game.tgLog, ph: window.__game.enemies.find(e => e.tg)?.tg.ph, hp: window.__game.enemies.find(e => e.tg)?.hp, pick: window.__pt.tgPick, air: window.__pt.tgAirThrows }))); console.log(`[ch${ch}#${run}] ${((Date.now() - w0) / 60000).toFixed(1)}분 s${st.stage} z${st.zone}/${st.nz} x${st.x?.toFixed(0)}/${st.L} hp${Math.round(st.hp)}/${st.max} 사망${st.deaths}`); }
      if (st.tally) {
        tallies.push(st.tally);
        const boss = /BOSS/i.test(st.tally);
        await page.waitForTimeout(400); await page.keyboard.press('Enter'); await page.waitForTimeout(200); await page.keyboard.press('Enter');
        if (boss) { end = 'clear'; break; }
        continue;
      }
      if (st.perk) {
        const pick = await page.evaluate(() => { const b = [...document.querySelectorAll('[data-perk]')]; const T = x => x.classList.contains('t-l') ? 'l' : x.classList.contains('t-r') ? 'r' : 'c';
          const offer = b.map(x => ({ name: x.querySelector('.pn')?.textContent, tier: T(x) })); const i = Math.floor(Math.random() * b.length);
          const id = offer[i].name + '(' + offer[i].tier + ')'; window.__pt.offers.push({ zone: window.__game.zoneIdx, offer, pick: id }); b[i].click(); window.__pt.perks.push(id); return id; });
        console.log(`[ch${ch}#${run}] 특성 선택: ${pick}`); continue;
      }
      if (st.boss && st.chapter === 6) { await page.waitForTimeout(2500); end = 'clear'; break; }   // 엔딩 컷신으로 넘어감
      if (st.hub) { end = st.boss ? 'clear' : 'dead'; break; }
    }
    const res = await page.evaluate(() => {
      const g = window.__game, PT = window.__pt, P = g.player;
      return { ...PT, events: PT.events.slice(-400), endStage: g.run.stage, endZone: g.zoneIdx, nZones: g.stage.zones.length, endX: +P.x.toFixed(1), L: g.stage.L, hpOut: Math.round(P.hp), maxHpOut: P.maxHp,
        gameSec: +(g.time - PT.t0).toFixed(0), kills: g.run.kills, scrap: Math.round(g.run.scrap), perksEnd: [...g.run.perks], heat: g.heat, tgLog: g.tgLog ? { ...g.tgLog } : null, foeLog: g.foeLog ? { ...g.foeLog } : null, tgPh: g.enemies.find(e => e.tg)?.tg?.ph ?? null, tgHp: (() => { const d = g.enemies.find(e => e.tg); return d ? +(d.hp / d.maxHp).toFixed(2) : null; })() };
    });
    res.end = end; res.wallMin = +((Date.now() - w0) / 60000).toFixed(1); res.tallies = tallies; res.errs = errs.slice(0, 5); res.ch = ch; res.run = run;
    await page.screenshot({ path: `${SP}/playtest_${TAG}_ch${ch}_${run}.png` }).catch(() => {});
    all.push(res);
    const dm = Object.entries(res.dmgBy).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k}:${Math.round(v)}`).join(' ');
    console.log(`== ch${ch}#${run} ${end} | ${res.wallMin}분 게임 ${res.gameSec}초 | 진행 s${res.endStage} z${res.endZone}/${res.nZones} x${res.endX}/${res.L} | 체력 ${Math.round(res.hpIn)}/${res.maxHpIn} → ${res.hpOut}/${res.maxHpOut} | 사망 ${res.deaths.length} | 음식 ${res.food.n}(+${Math.round(res.food.heal)}) 보급 ${res.food.supply} | 상자 ${res.crates} | 처치 ${res.kills} | 막힘보정 ${res.nudges} | ${dm}`);
    fs.writeFileSync(`${SP}/playtest_${TAG}.json`, JSON.stringify(all, null, 1));
    await page.close();
  }
  await browser.close();
})();
