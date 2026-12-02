// 육포 공장 함정 (2026-12-02, js/factory_traps.js): 무기방 F(층 시험장, 고정 배치)에 분쇄기 해치·고기 압착기·바닥 원형 톱이 다 있는지,
//  종류마다 ① 예고(경광등·그림자·불꽃 — 로그 + 스크린샷) ② 주인공이 맞음(다치고 쓰러지거나 밀림) ③ 적이 맞아 죽음 + 고어 보너스(골드·작은 노란 글씨)
//  ④ 무기방 U 키 = 주인공 앞에 함정 세우기 순환. 스크린샷 out/traps_*.png ('hq' 인자 = 고품질, 느림)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const HQ = process.argv.includes('hq');
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(240000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript((hq) => { try { localStorage.clear(); } catch {} if (hq) window.__forceHQ = true; }, HQ);
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.keyboard.press('KeyF'); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags, #banner { display: none !important; }' });
  const ev = (f, a) => page.evaluate(f, a);
  const check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg); };
  await ev(async () => {
    const g = window.__game, C = await import('./js/config.js');
    window.__C = C;
    window.__T = {
      clear() { for (const e of g.enemies) { e.dead = true; e.remove = true; g.releaseToken(e); } g.lab.count = 0; g.lab.attack = false; g.trapLog = {}; },
      trap(kind) { return g.traps.find(t => t.kind === kind && !t.lab && !t.belt); },
      put(a, x, z) { a.x = x; a.z = z; const fy = g.floorAt(x, z); a.y = fy; a.groundY = fy; a.vx = a.vz = a.vy = 0; },
      async wait(sec, cond, each) { const t0 = g.time; while (g.time - t0 < sec) { if (each) each(); if (cond && cond()) return true; await new Promise(r => setTimeout(r, 20)); } return cond ? !!cond() : true; },
    };
  });
  const info = await ev(() => { const g = window.__game; return { factory: !!g.stage.factory, traps: g.traps.filter(t => t.kind && ['grinder', 'press', 'saw'].includes(t.kind)).map(t => `${t.kind}@${t.x},${t.z},${t.y}`), software: g.r.software }; });
  console.log('층 시험장 함정:', JSON.stringify(info));
  for (const k of ['grinder', 'press', 'saw']) check(info.traps.some(s => s.startsWith(k)), `층 시험장(F)에 ${k} 있음`);
  const shot = async name => { await ev(() => { window.__game.running = false; }); await page.waitForTimeout(200); await page.screenshot({ path: `${SP}/traps_${name}.png` }); await ev(() => { window.__game.running = true; }); };

  // 종류마다: 주인공을 함정 옆에 세우고 카메라 맞춤 → 예고 → 주인공을 함정 위에 고정 → 맞음 → 적(인간돼지·도살꾼)을 위에 고정 → 죽음·고어 보너스
  const spot = { grinder: t => [t.x, t.z], press: t => [t.x, t.stops[(t.si) % t.stops.length]], saw: t => [t.x, t.z] };
  for (const kind of ['grinder', 'press', 'saw']) {
    console.log(`\n[${kind}]`);
    // ① 예고: 사이클을 예고 직전으로 돌리고 주인공은 옆에서 구경
    let r = await ev(async kind => { const g = window.__game, T = window.__T, t = T.trap(kind), F = window.__C.FACTORY_TRAPS, p = g.player;
      T.clear(); T.put(p, t.x - (kind === 'saw' ? 4.5 : 3), 0); g.camX = t.x; g.camY = t.y;
      if (kind === 'grinder') t.t = F.grinder.closed - .15; else if (kind === 'press') { t.t = F.press.move - .1; } else t.t = F.saw.hide - .15;
      const ok = await T.wait(1.2, () => (g.trapLog[kind + 'Warn'] || 0) > 0 && (kind !== 'press' ? true : t.aimK > .55) && (kind !== 'grinder' || t.flash > .9));
      return { ok, log: { ...g.trapLog }, ph: t.phase, flash: t.flash ?? 0, aim: t.aimK ?? 0 }; }, kind);
    console.log('  ', JSON.stringify(r));
    check(r.ok, `${kind}: 예고 (${r.ph})`);
    await shot(`${kind}_warn`);
    // ② 주인공이 맞음 (무기방은 체력을 늘 채우므로 맞은 횟수·상태로 봄)
    r = await ev(async ([kind, sp]) => { const g = window.__game, T = window.__T, t = T.trap(kind), p = g.player, F = window.__C.FACTORY_TRAPS;
      const fn = new Function('t', 'return (' + sp + ')(t)');
      T.clear(); if (p.state !== 'idle') p.setState('idle'); p.invuln = 0;
      if (kind === 'grinder') t.t = F.grinder.closed + F.grinder.warn - .3; else if (kind === 'press') { t.t = F.press.move + .2; } else t.t = F.saw.hide + .2;
      let dmg = 0; const od = g.onDamage.bind(g); g.onDamage = (v, d, h, b) => { if (v === p && !h.attacker) dmg += d; return od(v, d, h, b); };
      const [x, z] = fn(t), x0 = kind === 'saw' ? t.x - t.dir * (F.saw.len / 2 - .6) : x;   // 톱은 출발 끝 가까이에 세움 (달려오는 톱날에 맞게)
      const ok = await T.wait(4, () => dmg > 0, () => { if (!dmg && p.state !== 'down') T.put(p, x0, kind === 'press' ? t.z : z); });
      const st = p.state; g.onDamage = od;
      await T.wait(.05);
      return { ok, dmg, st, log: { ...g.trapLog } }; }, [kind, spot[kind].toString()]);
    console.log('  ', JSON.stringify(r));
    check(r.ok && r.dmg >= 10, `${kind}: 주인공이 맞음 (피해 ${r.dmg}, ${r.st})`);
    await shot(`${kind}_hit_hero`);
    await ev(async () => { const g = window.__game, p = g.player; await window.__T.wait(1.6, () => p.state === 'idle' || p.state === 'walk'); p.invuln = 0; window.__T.put(p, p.x - 6, 0); });
    // ③ 적이 맞아 죽음 + 고어 보너스
    for (const type of ['humanpig', 'cannibal']) {
      r = await ev(async ([kind, type, sp]) => { const g = window.__game, T = window.__T, t = T.trap(kind), p = g.player, F = window.__C.FACTORY_TRAPS;
        const fn = new Function('t', 'return (' + sp + ')(t)');
        T.clear(); T.put(p, t.x - 6, 3.5);
        if (kind === 'grinder') t.t = F.grinder.closed + F.grinder.warn - .3; else if (kind === 'press') t.t = F.press.move + .2; else t.t = F.saw.hide + .2;
        const [x, z] = fn(t), x0 = kind === 'saw' ? t.x - t.dir * (F.saw.len / 2 - .6) : x;
        const e = g.spawnEnemy(type, 1); e.cool = 99; e.weapon = null; T.put(e, x0, kind === 'press' ? t.z : z);
        const scrap0 = g.run.scrap, texts = [];
        const ta = g.texts.add.bind(g.texts); g.texts.add = (x, y, z, s, c) => { texts.push(s); return ta(x, y, z, s, c); };
        let shotT = null;
        const ok = await T.wait(6, () => e.dead, () => { if (!e.dead && e.state !== 'down') T.put(e, x0, kind === 'press' ? t.z : z); });
        g.texts.add = ta;
        return { ok, hp: e.hp, scrap: +(g.run.scrap - scrap0).toFixed(1), gore: texts.filter(s => /다짐육|압착|톱질/.test(s)), log: { ...g.trapLog } }; }, [kind, type, spot[kind].toString()]);
      console.log('  ', type, JSON.stringify(r));
      check(r.ok, `${kind}: ${type} 이(가) 함정에 죽음`);
      check(r.gore.length >= 1 && r.scrap >= 2, `${kind}: ${type} 고어 보너스 (${r.gore.join(',')} 골드 +${r.scrap})`);
      if (type === 'cannibal') await shot(`${kind}_kill`);
      await ev(async () => { await window.__T.wait(.6); });
    }
  }

  // ③-2 컨베이어 위 압착기 (2026-12-02 사용자: '압착기를 컨베이어 위에 — 찍힌 건 다짐육이 되어 흘러가게'): 빈 판 = 눌린 고기 판, 적을 찍으면 다짐육 덩어리 → 컨베이어에 실려 감
  console.log('\n[컨베이어 위 압착기]');
  let r = await ev(async () => { const g = window.__game, T = window.__T, F = window.__C.FACTORY_TRAPS, p = g.player;
    const t = g.traps.find(t => t.kind === 'press' && t.belt), bt = t && g.stage.factory.belts.find(b => t.x >= b.a && t.x < b.b && t.z >= b.z0 && t.z < b.z1 + 1);
    if (!t) return { none: true };
    T.clear(); T.put(p, t.x - 5, t.z > 1 ? -2 : 3.5); g.camX = t.x; g.camY = t.y;
    const n0 = g.gibs.list.filter(q => q.mince).length;
    t.t = F.press.move + .2; t.landed = false;
    await T.wait(3, () => (g.trapLog.patty || 0) > 0);
    const empty = { patty: g.trapLog.patty || 0, mince: g.gibs.list.filter(q => q.mince).length - n0 };
    // 적을 찍음
    const e = g.spawnEnemy('cannibal', 1); e.cool = 99; e.weapon = null; T.put(e, t.x, t.z);
    while (t.phase !== 'move') await T.wait(.05);
    const ok = await T.wait(5, () => e.dead, () => { if (!e.dead && e.state !== 'down') T.put(e, t.x, t.z); });
    await T.wait(.6);
    const pcs = g.gibs.list.filter(q => q.mince === 'mince'), x0 = pcs.map(q => q.pos[0]);
    await T.wait(1.5);
    const moved = pcs.filter((q, i) => g.gibs.list.includes(q) && Math.abs(q.pos[0] - x0[i]) > .5).length;
    return { at: [t.x, t.z, t.stops], beltV: bt?.v, empty, killed: ok && e.dead, mince: pcs.length, moved, log: { ...g.trapLog } }; });
  console.log('  ', JSON.stringify(r));
  check(!r.none && r.beltV, '층 시험장 컨베이어 위에 압착기가 있음');
  check(r.empty?.patty >= 1, '빈 판을 찍으면 눌린 고기 판이 나옴');
  check(r.killed && r.mince >= 2, `찍힌 적이 다짐육 덩어리가 됨 (${r.mince}개)`);
  check(r.moved >= 1, `다짐육이 컨베이어에 실려 감 (${r.moved}개 이동)`);
  await shot('belt_press_mince');

  // ④ 무기방 U 키: 주인공 앞에 함정 세우기 순환 (평범한 무기방 마당에서도)
  console.log('\n[무기방 U]');
  await page.keyboard.press('KeyF'); await page.waitForTimeout(1200);
  const kinds = [];
  for (let i = 0; i < 3; i++) { await page.keyboard.press('KeyU'); await page.waitForTimeout(200); kinds.push(await ev(() => window.__game.traps.filter(t => t.lab).map(t => t.kind).join('+'))); }
  console.log('  ', kinds.join(' | '));
  check(kinds[0] === 'grinder' && kinds[1] === 'grinder+press' && kinds[2] === 'grinder+press+saw', 'U 키가 해치 → 압착기 → 톱을 주인공 앞에 세움');
  const lab = await ev(async () => { const g = window.__game, T = window.__T; g.trapLog = {}; await T.wait(6, () => ['grinderOpen', 'pressSlam', 'sawWarn'].every(k => g.trapLog[k])); return { ...g.trapLog }; });
  console.log('  ', JSON.stringify(lab));
  check(lab.grinderOpen && lab.pressSlam && lab.sawWarn, '무기방 마당에서도 세 함정이 돌아감');
  await page.screenshot({ path: `${SP}/traps_lab_yard.png` });

  console.log('\nerrors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
