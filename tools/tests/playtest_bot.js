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
  const PT = window.__pt = { opt, zones: {}, deaths: [], dmgBy: {}, events: [], perks: [], weapons: {}, food: { n: 0, heal: 0, supply: 0 }, crates: 0, otherHeal: 0,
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
      if (pl === g.player) { const h = pl.hp - before; step.heal += h; PT.food.n++; PT.food.heal += h; const z = zrec(); z.food++; z.foodHeal += h; ev('eat', { heal: Math.round(h), model: it.model || 'food' }); }
      return r;
    };
    const bp = g.breakProp;
    g.breakProp = function (pr, dir) { if (pr.kind !== 'jerkyRack') { PT.crates++; zrec().crates++; } else ev('rack'); return bp.call(this, pr, dir); };
    const sd = g.supplyDrop;
    g.supplyDrop = function () { const n0 = this.items.length, r = sd.call(this); PT.food.supply += this.items.slice(n0).filter(i => i.kind === 'food').length; return r; };
    const hd = g.heroDown;
    g.heroDown = function (v, h) {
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
    const inp = g.input, P = g.player, T = g.time;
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
    const fl = (x, z) => g.floorAt(x, z);
    const okFloor = (x, z) => { const f = fl(x, z); return f > -50 && f < P.y + 0.6 && f > P.y - 1.5; };
    const vis = a => Math.abs(a.x - g.camX) < g.viewHalf + 1;
    const foes = g.enemies.filter(e => !e.dead && !e.remove && e.state !== 'dying' && e.team === 'enemy' && vis(e));
    const dist = e => Math.abs(e.x - P.x) + 2 * Math.abs(e.z - P.z);
    foes.sort((a, b) => dist(a) - dist(b));
    const w = P.weapon, reach = w ? 1.6 : 1.05;
    let mx = 0, mz = 0;
    const hpR = P.hp / P.maxHp;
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
    // 2) 큰 용이 날고 있으면: 폭탄 드럼통을 주워 던짐
    const dragon = foes.find(e => e.tg && ['intro', 'sky', 'sky2'].includes(e.tg.ph));
    if (P.carry) {
      const tgt = dragon || foes[0];
      if (tgt) { const s = Math.sign(tgt.x - P.x) || 1; if (P.facing !== s) { move(s, 0); return; } if (Math.abs(tgt.x - P.x) < (dragon ? 14 : 7) && T > M.lT) { M.lT = T + .5; tap('KeyL'); PT.throws++; move(0, 0); return; } move(s, Math.sign(tgt.z - P.z)); return; }
      if (T > M.lT) { M.lT = T + .5; tap('KeyL'); } return;
    }
    if (dragon) {
      const b = g.props.filter(o => o.kind === 'barrel' && !o.broken && !(o.fuse >= 0) && okFloor(o.x, o.z)).sort((a, c) => Math.abs(a.x - P.x) - Math.abs(c.x - P.x))[0];
      if (b) {
        const dx = b.x - P.x, dz = b.z - P.z;
        if (Math.abs(dx) < 0.8 && Math.abs(dz) < 0.45) { if (T > M.lT) { M.lT = T + .4; tap('KeyL'); } move(0, 0); return; }
        move(Math.abs(dx) > .3 ? Math.sign(dx) : 0, Math.abs(dz) > .2 ? Math.sign(dz) : 0); return;
      }
    }
    // 3) 음식: 다쳤으면 주우러 감 (닿으면 자동으로 먹음)
    const food = g.items.filter(i => i.kind === 'food' && !i.remove && Math.abs(i.x - P.x) < 9 && okFloor(i.x, i.z)).sort((a, b) => Math.abs(a.x - P.x) - Math.abs(b.x - P.x))[0];
    const near = foes.filter(e => Math.abs(e.x - P.x) < 1.6 && Math.abs(e.z - P.z) < .7).length;
    if (food && (P.maxHp - P.hp >= (food.heal ?? 30) * .6 || hpR < .5) && (near === 0 || hpR < .4)) {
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
        if ((f1 < -50 || (f1 > P.y + .4 && f1 <= P.y + 1.3)) && T > M.kT) { M.kT = T + .5; tap('KeyK'); }
        else if (f1 > P.y + 1.3) mz = mz || M.laneTry;
      }
      if (mz && !okFloor(P.x, P.z + mz * .6) && fl(P.x, P.z + mz * .6) < -50) mz = 0;   // 옆이 낭떠러지면 라인을 바꾸지 않음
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
      P.x = s.x; P.z = s.z; const f = g.floorAt(s.x, s.z); if (f > -50) { P.y = f; P.vy = 0; }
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
    await page.click(`[data-act="devch${ch}"]`); await page.waitForTimeout(800);
    const w0 = Date.now(); let end = 'timeout', lastLog = 0; const tallies = [];
    while (Date.now() - w0 < MAXMIN * 60000) {
      await page.waitForTimeout(400);
      const st = await page.evaluate(() => {
        const g = window.__game, PT = window.__pt;
        return { tally: document.querySelector('.bonusres h1')?.textContent || null, perk: document.querySelectorAll('[data-perk]').length, hub: !!document.querySelector('[data-act="hub"]'),
          h1: document.querySelector('#screen h1')?.textContent || null, running: g?.running, boss: PT?.bossDead, stage: g?.run?.stage, zone: g?.zoneIdx, nz: g?.stage?.zones?.length,
          x: g?.player?.x, L: g?.stage?.L, hp: g?.player?.hp, max: g?.player?.maxHp, deaths: PT?.deaths.length, t: g ? g.time - (PT?.t0 ?? g.time) : 0, chapter: g?.run?.chapter };
      });
      if (Date.now() - lastLog > 30000) { lastLog = Date.now(); console.log(`[ch${ch}#${run}] ${((Date.now() - w0) / 60000).toFixed(1)}분 s${st.stage} z${st.zone}/${st.nz} x${st.x?.toFixed(0)}/${st.L} hp${Math.round(st.hp)}/${st.max} 사망${st.deaths}`); }
      if (st.tally) {
        tallies.push(st.tally);
        const boss = /BOSS/i.test(st.tally);
        await page.waitForTimeout(400); await page.keyboard.press('Enter'); await page.waitForTimeout(200); await page.keyboard.press('Enter');
        if (boss) { end = 'clear'; break; }
        continue;
      }
      if (st.perk) {
        const pick = await page.evaluate(() => { const b = document.querySelectorAll('[data-perk]'); const i = Math.floor(Math.random() * b.length); const id = b[i].querySelector('.pn')?.textContent || b[i].dataset.perk; b[i].click(); window.__pt.perks.push(id); return id; });
        console.log(`[ch${ch}#${run}] 특성 선택: ${pick}`); continue;
      }
      if (st.boss && st.chapter === 6) { await page.waitForTimeout(2500); end = 'clear'; break; }   // 엔딩 컷신으로 넘어감
      if (st.hub) { end = st.boss ? 'clear' : 'dead'; break; }
    }
    const res = await page.evaluate(() => {
      const g = window.__game, PT = window.__pt, P = g.player;
      return { ...PT, events: PT.events.slice(-400), endStage: g.run.stage, endZone: g.zoneIdx, nZones: g.stage.zones.length, endX: +P.x.toFixed(1), L: g.stage.L, hpOut: Math.round(P.hp), maxHpOut: P.maxHp,
        gameSec: +(g.time - PT.t0).toFixed(0), kills: g.run.kills, scrap: Math.round(g.run.scrap), perksEnd: [...g.run.perks], heat: g.heat };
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
