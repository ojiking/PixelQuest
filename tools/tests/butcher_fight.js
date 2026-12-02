// 강철 가면 도살자 보스전 '실전' 시험 (2026-12-02 사용자 버그 보고: '보스가 갑자기 사라짐 · 내 캐릭터도 사라짐 · 회전 베기 판정을 모르겠음 · 보스가 멈칫대며 맞기만 함')
//  피날레 바닥 붕괴 → 착지 → 시체 방 한가운데 → 보스전을 주인공이 '키보드 입력'으로 실제로 싸움(적 공격 켬, 주인공은 죽지만 않게 체력만 채움)
//  매 프레임 주인공·도살자 기록: 위치·바닥 높이·상태·hidden·fellOut·remove, 카메라, 잠긴 화면 → 이상(사라짐·바닥 밖·화면 밖·순간 이동) 검사
//  도살자 공격 빈도(분당 공격 수)·멈춰 있는 시간 비율도 셈
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node butcher_fight.js [run] [sec=60] [seed=15]
//   기본 = 무기방 G 시험 플레이 / run = 본 게임 챕터 3 (타이틀 → continueRun)
// 스크린샷: out/bfight_*.png (이상이 생긴 순간·회전 베기 예고·싸움 중)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.GAME_ROOT || path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const RUN = process.argv.includes('run');
const SEC = +(process.argv.find(a => a.startsWith('sec=')) ?? 'sec=60').slice(4);
const SEED = +(process.argv.find(a => a.startsWith('seed=')) ?? 'seed=15').slice(5);
const PRE = RUN ? 'bfight_run_' : 'bfight_';
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(1200000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1])); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { window.__flat = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a);
  if (RUN) {
    await page.keyboard.press('Enter'); await page.waitForTimeout(200); await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
    for (let i = 0; i < 20 && await ev(() => !!document.querySelector('#screen .panel, .intro')); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(400); }
    await ev(() => { const g = window.__game; g.run.chapter = 2; g.continueRun(g.stats); });
    await page.waitForTimeout(1000);
  } else {
    await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
    await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
    await ev(seed => window.__game.labTrial(seed), SEED); await page.waitForTimeout(1000);
  }
  // 앞 구역 건너뜀 → 바닥 판 위 → 붕괴 → 착지 (같이 떨어진 인간돼지는 정리)
  const info = await ev(async () => { const g = window.__game, p = g.player, fin = g.stage.factory.finale;
    g.zoneIdx = g.stage.zones.length - 1; g.lock = null; for (const e of g.enemies) { e.dead = true; e.remove = true; }
    p.x = fin.a + 1.5; p.z = .5; p.y = fin.yUp; p.groundY = p.y; g.bot.x = fin.a + .8; g.bot.y = fin.yUp; g.bot.groundY = fin.yUp; g.camX = p.x; g.camY = p.y;
    let t0 = g.time; while (g.time - t0 < .4) await new Promise(r => setTimeout(r, 50));
    p.x = fin.trigger + .4;
    t0 = g.time; while (!fin.st.landed && g.time - t0 < 40) { await new Promise(r => setTimeout(r, 40)); p.hp = Math.max(p.hp, 60); }
    for (const e of g.enemies) if (!e.dead) { e.hp = 0; g.kill(e, { dir: 1, knock: 3 }); }
    const z = g.stage.zones[g.stage.zones.length - 1];
    // 통로 구덩이를 건너 방 한가운데로 (걷기 대신 옮김)
    p.x = fin.room + 2; p.z = 0; p.y = fin.floorY; p.groundY = p.y; g.bot.x = p.x - 1.2; g.bot.y = p.y; g.bot.groundY = p.y; g.bot.z = .8;
    t0 = g.time; while (g.time - t0 < .6) { await new Promise(r => setTimeout(r, 40)); }
    for (const c of g.stage.cages) if (c.x > fin.pass) c.fired = true;
    p.x = z.trigger + .4;
    t0 = g.time; let b = null;
    while (g.time - t0 < 20) { await new Promise(r => setTimeout(r, 50)); p.hp = p.maxHp; b = g.enemies.find(e => e.isBoss && !e.dead); if (b && g.lock && Math.abs(b.x - g.lock.cx) < g.viewHalf - 1) break; }
    return { landed: fin.st.landed, a: fin.a, b: fin.b, room: fin.room, floorY: fin.floorY, lock: g.lock && +g.lock.cx.toFixed(1), boss: !!b, viewHalf: g.viewHalf }; });
  console.log('준비:', JSON.stringify(info));
  if (!info.landed || !info.lock || !info.boss) { fails.push('보스전까지 못 감'); }
  // 보스 등장 소개(본 게임)가 떠 있으면 넘김
  for (let i = 0; i < 10 && await ev(() => !!document.querySelector('.bossintro')); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(500); }
  // ---- 키보드로 싸우는 주인공 + 매 프레임 기록 ----
  await ev(({ SEC }) => {
    const g = window.__game, p = g.player, held = new Set(), tapQ = [];
    const send = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
    const hold = (code, on) => { if (on && !held.has(code)) { held.add(code); send('keydown', code); } else if (!on && held.has(code)) { held.delete(code); send('keyup', code); } };
    const tap = code => { if (held.has(code)) hold(code, false); send('keydown', code); tapQ.push([code, 2]); };
    const L = window.__fl = { frames: 0, anomalies: [], atk: {}, atkN: 0, bossT: 0, idleT: 0, idleNearT: 0, hurtT: 0, atkT: 0, walkT: 0, heroDmg: {}, heroHits: 0, gaps: [], lastAtkEnd: null, t0: g.time, done: false, minY: 1e9, maxDx: 0, bossSeen: 0, lastPos: null, lastBPos: null, standT: 0, standHits: 0 };
    const fin = g.stage.factory.finale;
    const od = g.onDamage.bind(g);
    g.onDamage = (v, d, h, b) => { if (v === p) { const k = (h.attacker?.type ?? 'other') + '/' + (h.attacker?.attack?.key ?? h.kind ?? ''); L.heroDmg[k] = (L.heroDmg[k] || 0) + d; L.heroHits++; if (L.standing) L.standHits++; } return od(v, d, h, b); };
    let nextAtk = 0, mode = 'fight', modeT = 0, prevBossAtk = null, prevT = g.time, lastHero = null, lastBoss = null;
    const anomaly = (who, why, a) => { if (L.anomalies.length < 60) L.anomalies.push({ t: +(g.time - L.t0).toFixed(2), who, why, x: +a.x.toFixed(2), y: +a.y.toFixed(2), z: +a.z.toFixed(2), gy: +(a.groundY ?? 0).toFixed(2), fl: g.floorAt(a.x, a.z), st: a.state, hid: !!a.hidden, fo: !!a.fellOut, rm: !!a.remove, dead: !!a.dead, camX: +g.camX.toFixed(2), camY: +(g.camY ?? 0).toFixed(2), lock: g.lock && +g.lock.cx.toFixed(1), atk: a.attack?.key ?? null }); if (!window.__anomShot) window.__anomShot = L.anomalies.length; };
    // 순간 이동 추적: y·x가 한 번에 2 m 넘게 바뀌면 호출 위치(stack)를 남김
    L.jumps = [];
    const trap = (a, who) => { for (const k of ['x', 'y']) { let v = a[k]; Object.defineProperty(a, k, { configurable: true, get: () => v, set: nv => { if (Math.abs(nv - v) > 2 && L.jumps.length < 20 && !/\.draw|applyHitShake/.test(new Error().stack)) L.jumps.push({ who, k, from: +v.toFixed(2), to: +nv.toFixed(2), st: a.state, stack: (new Error().stack || '').split('\n').slice(2, 7).map(s => s.trim()).join(' | ') }); v = nv; } }); } };
    trap(p, 'hero'); window.__trapBoss = b => trap(b, 'boss');
    for (const fn of ['fallOut', 'heroDown', 'loadStage', 'labTrial']) { const o = g[fn].bind(g); g[fn] = (...a) => { if (L.jumps.length < 20) L.jumps.push({ call: fn, who: a[0] === p ? 'hero' : a[0]?.type, stack: (new Error().stack || '').split('\n').slice(2, 7).map(s => s.trim()).join(' | ') }); return o(...a); }; }
    function frame() {
      if (L.done) { for (const c of [...held]) hold(c, false); return; }
      requestAnimationFrame(frame);
      for (let i = tapQ.length - 1; i >= 0; i--) if (--tapQ[i][1] <= 0) { send('keyup', tapQ[i][0]); tapQ.splice(i, 1); }
      const T = g.time, dt = Math.min(.1, T - prevT); prevT = T;
      if (dt <= 0) return;
      L.frames++;
      if (T - L.t0 > SEC) { L.done = true; return; }
      p.hp = p.maxHp;   // 죽지만 않게 (피해는 onDamage로 셈)
      const boss = g.enemies.find(e => e.isBoss);
      if (boss && !boss.__trapped) { boss.__trapped = true; window.__trapBoss(boss); }
      // ---- 검사: 주인공·도살자가 사라지거나 바닥 밖·화면 밖·순간 이동 ----
      const check = (a, who, last) => {
        if (!a) return;
        const fl = g.floorAt(a.x, a.z);
        if (a.hidden) anomaly(who, 'hidden', a);
        if (a.fellOut) anomaly(who, 'fellOut', a);
        if (a.remove && !a.dead) anomaly(who, 'removed alive', a);
        if (a.remove && who === 'boss' && a.hp > 0) anomaly(who, 'removed (hp>0)', a);
        if (fl < -50) anomaly(who, 'over PIT', a);
        else if (a.y < fin.floorY - .6) anomaly(who, 'below floor', a);
        if (Math.abs(fl - fin.floorY) > 1.2 && fl > -50) anomaly(who, 'odd floor ' + fl.toFixed(2), a);
        if (g.lock && Math.abs(a.x - g.lock.cx) > g.viewHalf + .3) anomaly(who, 'outside lock view', a);
        if (a.x < fin.room || a.x > fin.b) anomaly(who, 'outside room', a);
        if (Math.abs(a.y - (g.camY ?? 0)) > 6) anomaly(who, 'far from camY', a);
        if (last && (Math.abs(a.x - last[0]) > 2.5 || Math.abs(a.y - last[1]) > 2.5)) anomaly(who, `teleport from ${last[0].toFixed(1)},${last[1].toFixed(1)}`, a);
        L.minY = Math.min(L.minY, a.y);
      };
      check(p, 'hero', lastHero); lastHero = [p.x, p.y];
      if (boss && !boss.dead) { check(boss, 'boss', lastBoss); lastBoss = [boss.x, boss.y]; }
      if (!boss || boss.dead) { if (!L.bossGone) { L.bossGone = true; L.bossGoneT = +(T - L.t0).toFixed(1); L.bossHp = boss?.hp; } }
      if (boss && !boss.dead) {
        boss.hp = Math.max(boss.hp, boss.maxHp * .08);   // 끝까지 싸우게 (격노까지는 감)
        L.bossT += dt;
        const near = Math.abs(boss.x - p.x) < 7;
        const st = boss.state;
        if (st === 'attack') L.atkT += dt; else if (st === 'hurt' || st === 'down' || st === 'getup') L.hurtT += dt; else if (Math.hypot(boss.vx, boss.vz) > .3) L.walkT += dt; else { L.idleT += dt; if (near) L.idleNearT += dt; }
        const k = boss.attack?.key ?? null;
        if (k && k !== prevBossAtk) { L.atk[k] = (L.atk[k] || 0) + 1; L.atkN++; if (L.lastAtkEnd != null) L.gaps.push(+(T - L.lastAtkEnd).toFixed(2)); }
        if (!k && prevBossAtk) L.lastAtkEnd = T;
        prevBossAtk = k;
      }
      // ---- 주인공 조작 ----
      if (!boss || boss.dead || p.state === 'ko' || p.state === 'dying') { for (const c of [...held]) hold(c, false); return; }
      if (p.state === 'grab') { if (T > nextAtk) { nextAtk = T + .25; tap('KeyJ'); } return; }
      modeT -= dt;
      if (modeT <= 0) { const r = Math.random(); mode = r < .12 ? 'stand' : r < .2 ? 'kite' : 'fight'; modeT = mode === 'stand' ? 1.6 : mode === 'kite' ? 2 : 3; }
      L.standing = mode === 'stand';
      if (mode === 'stand') L.standT += dt;
      const a = boss.attack, ph = a ? boss.attackPhase() : null, dx = boss.x - p.x, dz = boss.z - p.z, side = Math.sign(dx) || 1;
      let mx = 0, mz = 0;
      const danger = a && (ph === 'startup' || ph === 'active') && Math.abs(dx) < 5.5;
      if (mode === 'stand') { /* 가만히 서 있음 (응징 확인) */ }
      else if (danger && Math.random() < .85) {   // 예고를 보고 피함 (가끔 늦음)
        if (a.key === 'btSpin' || a.key === 'btScissor') mx = -side; else mz = p.z > .6 ? -1 : 1;
        if (Math.random() < .03) tap('KeyI');
      } else if (mode === 'kite') { mx = Math.abs(dx) < 6 ? -side : 0; mz = Math.abs(dz) > .3 ? Math.sign(dz) : 0; }
      else {
        const want = 1.5 + .4 * boss.scale * .5;
        if (Math.abs(dz) > .2) mz = Math.sign(dz);
        if (Math.abs(dx) > want) mx = side; else if (Math.abs(dx) < .9) mx = -side;
        if (Math.abs(dx) < want + .6 && Math.abs(dz) < .5 && T > nextAtk) { nextAtk = T + .18; if (p.facing !== side) mx = side; tap('KeyJ'); }
      }
      hold('KeyD', mx > 0); hold('KeyA', mx < 0); hold('KeyS', mz > 0); hold('KeyW', mz < 0);
    }
    requestAnimationFrame(frame);
  }, { SEC });
  // 싸우는 동안 스크린샷 몇 장 + 이상이 처음 생긴 순간
  let shots = 0, anomShot = false, spinShot = false;
  while (true) {
    await page.waitForTimeout(700);
    const s = await ev(() => { const L = window.__fl, g = window.__game, b = g.enemies.find(e => e.isBoss); return { done: L.done, t: +(g.time - L.t0).toFixed(1), an: L.anomalies.length, anomShot: window.__anomShot, spin: b?.attack?.key === 'btSpin' && b.attackPhase() === 'startup' && b.attack.t > .4 }; });
    if (s.an && !anomShot) { anomShot = true; await page.screenshot({ path: `${SP}/${PRE}anomaly.png` }); }
    if (s.spin && !spinShot) { spinShot = true; await page.screenshot({ path: `${SP}/${PRE}spin_tele.png` }); }
    if (s.t > (shots + 1) * SEC / 4 && shots < 3) { shots++; await page.screenshot({ path: `${SP}/${PRE}fight${shots}.png` }); }
    if (s.done) break;
  }
  const L = await ev(() => { const L = window.__fl, g = window.__game, b = g.enemies.find(e => e.isBoss); return { ...L, lastPos: null, bossNow: b && { hp: Math.round(b.hp), rage: !!b.btRage, x: +b.x.toFixed(1), z: +b.z.toFixed(1), state: b.state }, heroNow: { x: +g.player.x.toFixed(1), y: +g.player.y.toFixed(1), state: g.player.state } }; });
  const min = L.bossT / 60;
  const summary = { gameSec: +L.bossT.toFixed(1), frames: L.frames, attacksPerMin: +(L.atkN / min).toFixed(1), attacks: L.atk,
    pct: { attack: Math.round(100 * L.atkT / L.bossT), walk: Math.round(100 * L.walkT / L.bossT), idle: Math.round(100 * L.idleT / L.bossT), idleNear: Math.round(100 * L.idleNearT / L.bossT), hurt: Math.round(100 * L.hurtT / L.bossT) },
    gapAvg: L.gaps.length ? +(L.gaps.reduce((a, b) => a + b, 0) / L.gaps.length).toFixed(2) : null, gapMax: L.gaps.length ? Math.max(...L.gaps) : null,
    heroDmg: L.heroDmg, heroHits: L.heroHits, standSec: +L.standT.toFixed(1), standHits: L.standHits, boss: L.bossNow, hero: L.heroNow, bossGone: L.bossGone ? L.bossGoneT : null };
  console.log('싸움 요약:', JSON.stringify(summary));
  for (const j of L.jumps) console.log(' 점프/호출:', JSON.stringify(j));
  // 같은 종류 이상은 처음 몇 개만
  const seen = {};
  for (const a of L.anomalies) { const k = a.who + a.why.split(' ')[0]; if ((seen[k] = (seen[k] || 0) + 1) <= 3) console.log(' 이상:', JSON.stringify(a)); }
  if (L.anomalies.length) fails.push(`이상 ${L.anomalies.length}건 (${[...new Set(L.anomalies.map(a => a.who + ':' + a.why.split(' ')[0]))].join(', ')})`);
  if (L.bossGone) fails.push('싸우는 중 보스가 사라짐/죽음 (체력은 8% 아래로 안 내려가게 했음)');
  if (summary.attacksPerMin < 14) fails.push('도살자 공격이 너무 드묾: 분당 ' + summary.attacksPerMin);
  if (summary.pct.idleNear > 20) fails.push('도살자가 주인공 앞에서 멈춰 있는 시간이 너무 김: ' + summary.pct.idleNear + '%');
  if (Object.keys(L.atk).length < 4) fails.push('쓰는 공격 종류가 적음: ' + Object.keys(L.atk).join(','));
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
