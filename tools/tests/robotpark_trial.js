// [robotpark] 뮤턴트 로봇 공장 시험 플레이 (무기방 Home 키, js/robotpark*.js):
//  ① Home 키로 시작 · 순서 고정 4구간 9구역 · 마지막 구역 = 보스 · 함정 종류가 다 있는지 · 웨이브 적 이름이 모두 ENEMIES에 있는지(없는 적은 대체)
//  ② 함정마다: 주인공이 맞아 크게 다침 / 적이 맞아 죽고 고어 보너스(골드) — 회전목마 휩쓸기·압착 프레스·레일 낙하·코스터 열차·곤돌라 낙하·무인 범퍼카
//  ③ 구역 1~9를 차례로 깨고(적은 바로 처치) 보스 등장 → 시험 클리어 뒤 무기방 마당으로 / 오류 없음
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.ROOT || path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(600000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
  const ev = (f, a) => page.evaluate(f, a);
  const check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg); };

  // ① Home 키 → 시험 플레이
  await page.keyboard.press('Home'); await page.waitForTimeout(1200);
  const st = await ev(async () => { const g = window.__game, C = await import('./js/config.js'); window.__C = C;
    const s = g.stage, rp = s.rpark;
    return { trial: g.lab.trial, rpark: !!rp, L: s.L, seq: rp?.seq, zones: s.zones.map(z => ({ t: z.trigger, boss: !!z.boss, waves: z.waves })),
      traps: s.traps.map(t => t.kind).filter(Boolean), unknown: [...new Set(s.zones.flatMap(z => z.waves.flat()).filter(t => !C.ENEMIES[t]))],
      lamps: s.lamps?.length ?? 0, belt: s.beltAt?.(52, 0), beltOff: s.beltAt?.(30, 0), weapon: g.items.some(i => i.kind === 'weapon') }; });
  console.log('시작:', JSON.stringify({ ...st, zones: st.zones.length }));
  check(st.trial && st.rpark, 'Home 키로 로봇 공장 시험 플레이 시작');
  check(st.L >= 185 && st.L <= 200, `길이 약 190 m (${st.L})`);
  check(JSON.stringify(st.seq) === JSON.stringify(['entrance', 'coaster', 'ferris', 'tent']), `4구간 순서 (${st.seq})`);
  check(st.zones.length === 9, `9구역 (${st.zones.length})`);
  check(st.zones.every((z, i) => z.boss === (i === 8)), '마지막 구역만 보스');
  check(st.zones.every((z, i) => i === 0 || z.t > st.zones[i - 1].t), '구역 순서대로');
  check(st.zones[8].waves.flat().includes('rp_boss'), '보스 구역에 뮤턴트 두목');
  check(st.unknown.length === 0, `웨이브 적이 모두 있는 적 (없는 적: ${st.unknown})`);
  for (const k of ['sweep', 'press', 'drop', 'train', 'gondola', 'bumper']) check(st.traps.includes(k), `함정 ${k} 있음`);
  check(st.traps.filter(k => k === 'drop').length === 3, '레일 낙하 3곳');
  check(st.belt > 0 && !st.beltOff, '바닥 컨베이어는 조립 라인에서만 밂');
  check(st.lamps > 0, '작업등 불빛 있음');
  const fb = await ev(async () => { const M = await import('./js/robotpark.js'); return ['rp_brawler', 'rb_scorpion', 'rb_horse', 'zzz_none', 'grunt', '@boss'].map(M.rpEnemy); });
  console.log('대체:', JSON.stringify(fb));
  check(fb.every(Boolean) && fb[3] === 'grunt' && fb[4] === 'grunt' && fb[5] === 'rp_boss', '없는 적 → 기존 적 대체');

  // ② 함정마다 주인공·적
  await ev(() => { const g = window.__game;
    for (const z of g.stage.zones) z.trigger = 1e9;   // 구역이 끼어들지 않게 (③에서 새로 불러옴)
    window.__T = {
      clear() { for (const e of g.enemies) { e.dead = true; e.remove = true; g.releaseToken?.(e); } g.trapLog = {}; },
      trap(k) { return g.stage.traps.find(t => t.kind === k); },
      put(a, x, z) { a.x = x; a.z = z; a.y = a.groundY = g.floorAt(x, z); a.vx = a.vz = a.vy = 0; },   // [rplevels] 그 자리 바닥 높이 (지하 구간)
      async wait(sec, cond, each) { const t0 = g.time; while (g.time - t0 < sec) { if (each) each(); if (cond && cond()) return true; await new Promise(r => setTimeout(r, 16)); } return cond ? !!cond() : true; },
    };
  });
  // 종류마다: 함정을 '때리기 직전'으로 돌리고 맞을 자리를 돌려 줌 (매 프레임 그 자리에 세움)
  const SETUP = {
    sweep: `(t, C) => { const S = C.ROBOTPARK_TRAPS.sweep; t.t = S.idle + S.warn - .05; return () => t.body(); }`,
    press: `(t, C) => { const P = C.FACTORY_TRAPS.press; t.t = P.move + .2; return () => [t.x, t.cz]; }`,
    drop: `(t, C) => { const D = C.ROBOTPARK_TRAPS.drop; t.st = 'fall'; t.t = D.fall; t.y = D.railY - 1.4; t.gx = t.ax = t.xc; t.tz = t.az = 0; t.hit.clear(); return () => [t.gx, t.tz]; }`,
    train: `(t, C) => { const Tr = C.ROBOTPARK_TRAPS.train; t.go(); return () => [Tr.x, 0]; }`,   // [dragoncoaster] 꼭대기에서 바로 내리꽂힘
    gondola: `(t, C) => { const Gd = C.ROBOTPARK_TRAPS.gondola; t.st = 'fall'; t.t = Gd.fall; t.y = 12; t.ox = 117; t.oz = 0; t.kindObj = 'barrel'; t.hit.clear(); return () => [t.ox, t.oz]; }`,
    bumper: `(t, C) => { const B = C.ROBOTPARK_TRAPS.bumper, c = t.cars[0]; for (const o of t.cars) { o.st = 'park'; o.t = 99; } c.st = 'run'; c.dir = 1; c.x = B.a + .9; c.z = 0; c.hit.clear(); return () => [B.a + 4, 0]; }`,
  };
  for (const kind of Object.keys(SETUP)) {
    const r = await ev(async ([kind, src]) => { const g = window.__game, T = window.__T, C = window.__C, t = T.trap(kind), p = g.player, setup = new Function('return ' + src)();
      const out = {};
      // 주인공: 맞으면 크게 다침 (무기방은 체력을 늘 채우므로 피해량을 셈)
      T.clear(); Object.assign(g.bot, { hidden: true, x: -40, koT: 1e9 }); g.bot.setState('ko'); if (p.state !== 'idle') p.setState('idle'); p.invuln = 0;   // 펄리수는 잠시 빠짐 (대신 싸우거나 맞음 기록이 섞이지 않게 — ③에서 labRobotPark가 되살림)
      await T.wait(.6); p.hp = p.maxHp; if (p.state !== 'idle') p.setState('idle');
      let at = setup(t, C), dmg = 0; const od = g.onDamage.bind(g);
      g.onDamage = (v, d, h, b) => { if (v === p && !h.attacker) dmg += d; return od(v, d, h, b); };
      const [x0] = at(); g.camX = x0;
      out.hero = await T.wait(6, () => dmg > 0, () => { if (!dmg) { const [x, z] = at(); T.put(p, x, z); p.invuln = 0; } });
      out.dmg = dmg; out.heroSt = p.state; g.onDamage = od;
      await T.wait(.3); p.hp = p.maxHp; if (p.state !== 'idle') p.setState('idle'); T.put(p, x0 - 6, 2); p.invuln = 99;
      // 적: 맞아 죽음 + 고어 보너스(골드)
      T.clear(); const e = g.spawnEnemy('grunt', 1); e.cool = e.think = 99;
      const ehits = []; g.onDamage = (v, d, h, b) => { if (v === e) ehits.push([h.mode, h.attacker?.type ?? h.attacker?.team ?? null, d, +e.x.toFixed(1), +e.z.toFixed(1)]); return od(v, d, h, b); };
      if (t.landed !== undefined) t.landed = false; t.hit?.clear();
      at = setup(t, C); const scrap0 = g.run.scrap;
      out.enemy = await T.wait(4, () => e.dead, () => { if (!e.dead) { const [x, z] = at(); T.put(e, x, z); } });
      out.gold = g.run.scrap - scrap0; out.log = { ...g.trapLog }; out.ehits = ehits; g.onDamage = od;
      p.invuln = 0;
      return out; }, [kind, SETUP[kind]]);
    console.log(`[${kind}]`, JSON.stringify(r));
    check(r.hero && r.dmg >= 15, `${kind}: 주인공이 크게 다침 (${r.dmg})`);
    check(r.enemy, `${kind}: 적이 죽음`);
    check(kind === 'press' || (r.log[kind + 'Kill'] > 0 && r.gold > 0), `${kind}: 고어 보너스 골드 (+${r.gold})`);
  }
  await page.screenshot({ path: `${SP}/robotpark_trial_traps.jpg`, quality: 80 });

  // ③ 구역 1~9 차례로 → 보스 → 시험 클리어
  await ev(() => window.__game.labRobotPark(7)); await page.waitForTimeout(800);
  const nz = await ev(() => window.__game.stage.zones.length);
  for (let zi = 0; zi < nz; zi++) {
    const r = await ev(async zi => { const g = window.__game, p = g.player, z = g.stage.zones[zi];
      p.x = z.trigger + .5; p.z = 0; p.y = p.groundY = g.floorAt(p.x, 0); p.vx = p.vz = 0; p.invuln = 1e9;   // [rplevels] 그 자리 바닥 높이
      const t0 = g.time, types = new Set(); let locked = false;
      while (g.time - t0 < 90) { await new Promise(r => setTimeout(r, 70)); p.hp = p.maxHp;
        if (g.lock) locked = true;
        for (const e of g.enemies) if (!e.dead) { types.add(e.type); if (!e.isBoss || g.time - t0 > 2) { e.hp = 0; g.kill(e, { dir: 1, knock: 3 }); } }
        if (g.zoneIdx > zi && !g.lock) break; }
      return { done: g.zoneIdx > zi, locked, boss: !!z.boss, types: [...types], t: +(g.time - t0).toFixed(1) }; }, zi);
    console.log(` 구역 ${zi + 1}:`, JSON.stringify(r));
    check(r.done && r.locked, `구역 ${zi + 1} 잠김 → 끝남`);
    if (r.boss) check(r.types.includes('rp_boss'), '보스 구역에 보스 등장');
    if (zi === 0 || r.boss) await page.screenshot({ path: `${SP}/robotpark_trial_z${zi + 1}.jpg`, quality: 80 });
  }
  const end = await ev(async () => { const g = window.__game, t0 = g.time; while (g.time - t0 < 6 && g.lab.trial) await new Promise(r => setTimeout(r, 100)); return { trial: g.lab.trial, rpark: !!g.stage.rpark, zones: g.stage.zones.length, floors: g.lab.floors }; });
  console.log('끝:', JSON.stringify(end));
  check(!end.trial && !end.rpark && !end.zones && !end.floors, '시험 클리어 뒤 무기방 마당으로');

  // 쓰러지면 처음부터 다시
  await ev(() => window.__game.labRobotPark(7)); await page.waitForTimeout(600);
  const dead = await ev(async () => { const g = window.__game, p = g.player; p.x = 30; p.hp = 1; p.invuln = 0; g.kill(p, { dir: 1, knock: 3, attacker: null }); const t0 = performance.now(); while (performance.now() - t0 < 4000) await new Promise(r => setTimeout(r, 100)); return { trial: g.lab.trial, rpark: !!g.stage.rpark, zone: g.zoneIdx, hp: p.hp }; });
  console.log('쓰러짐 뒤:', JSON.stringify(dead));
  check(dead.trial && dead.rpark && dead.zone === 0 && dead.hp > 50, '쓰러진 뒤 처음부터 다시');

  console.log('\nerrors', errs.length ? errs : 'none');
  if (errs.length) fails.push(...errs.map(e => 'error: ' + e));
  console.log(fails.length ? 'FAIL\n - ' + fails.join('\n - ') : 'ALL OK');
  await browser.close(); process.exit(fails.length ? 1 : 0);
})();
