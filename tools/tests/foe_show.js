// [foeshow] 육포 공장 적 작전 연기 (2026-12-09, 기획 docs/plans/factory_foes_showcase.md) — 무기방 시험
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(240000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
  const ev = (f, a) => page.evaluate(f, a);
  const check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg); };
  await ev(async () => {
    const g = window.__game, C = await import('./js/config.js'), FF = await import('./js/factory_foes.js');
    window.__C = C; window.__FF = FF;
    window.__T = {
      clear() { for (const e of g.enemies) { e.dead = true; e.remove = true; g.releaseToken(e); } g.foeShots = []; g.foeLog = {}; const p = g.player; p.latchers = []; if (p.state !== 'idle') p.setState('idle'); p.x = 14; p.z = .6; p.vx = p.vz = 0; p.facing = 1; p.weapon = null; p.grabbing = null; g.lab.count = 0; g.lab.attack = true; },
      set(name) { const L = g.lab, S = FF.LAB_FOE_SETS, i = S.findIndex(s => s.name.startsWith(name)); L.foeSet = i - 1; window.__T.clear(); return FF.labSpawnFoes(g); },
      async wait(sec, cond, each) { const t0 = g.time; while (g.time - t0 < sec) { if (each) each(); if (cond && cond()) return true; await new Promise(r => setTimeout(r, 25)); } return cond ? !!cond() : true; },
    };
    g.bot.x = -60; g.bot.hidden = true; g.bot.koT = 1e9; g.bot.setState('ko');
  });
  const snap = async name => { await ev(() => { window.__game.running = false; }); await page.waitForTimeout(200); await page.screenshot({ path: `${SP}/foeshow_${name}.png` }); await ev(() => { window.__game.running = true; }); };
  let r;
  // ============ A 등장 연출 — 테마마다
  const THEMES = [['돼지 사냥', 'hunt'], ['도살 반', 'butcher'], ['갈고리 매복', 'ambush'], ['떼거리', 'horde'], ['잡탕', 'stew']];
  for (const [name, th] of THEMES) {
    console.log(`\n[A ${name}]`);
    await ev(n => { window.__game.player.x = 14; window.__T.set(n); }, name);
    r = await ev(async () => { const g = window.__game, T = window.__T; const ok = await T.wait(6, () => (g.foeLog.showPause || 0) >= 1); return { ok, entry: g.foeLog.showEntry || 0, attacks: g.enemies.filter(e => e.state === 'attack').length, inShow: g.enemies.filter(e => e.show).length }; });
    console.log('  ', JSON.stringify(r));
    check(r.ok && r.entry >= 3 && r.inShow >= 3, `${name}: 화면 끝에서 들어와 무리 전체가 멈춰 한 장면 (연기 ${r.inShow})`);
    check(r.attacks === 0, `${name}: 연기 중엔 공격 안 함`);
    await ev(() => window.__T.wait(.35));
    await snap('entry_' + th);
    r = await ev(async () => { const g = window.__game, T = window.__T; const ok = await T.wait(3, () => ((g.foeLog.showDone || 0) + (g.foeLog.showNear || 0)) >= 1 && !g.enemies.some(e => e.show)); let atk = 0; await T.wait(6, () => atk > 0, () => { atk += g.enemies.filter(e => e.state === 'attack').length; }); return { ok, atk, leash: g.enemies.filter(e => e.leash).length }; });
    console.log('  ', JSON.stringify(r));
    check(r.ok, `${name}: 장면이 끝나면 연기를 그만둠`);
    check(r.atk > 0 || (th === 'hunt' && r.leash > 0), `${name}: 그다음 원래대로 싸움`);
  }
  // ============ 맞으면 무리 전체가 바로 그만둠
  console.log('\n[A 맞으면 그만둠]');
  await ev(() => window.__T.set('도살 반'));
  r = await ev(async () => {
    const g = window.__game, p = g.player, T = window.__T;
    await T.wait(.6);
    const e = g.enemies.find(o => o.show), before = g.enemies.filter(o => o.show).length;
    const { applyHit } = await import('./js/combat.js');
    applyHit(g, e, { attacker: p, dmg: 2, knock: .5, dir: 1, zone: 'mid' });
    await T.wait(.15);
    return { before, after: g.enemies.filter(o => o.show).length, broken: g.foeLog.showBroken || 0 };
  });
  console.log('  ', JSON.stringify(r));
  check(r.before >= 3 && r.after === 0 && r.broken >= 1, '한 놈이 맞으면 무리 모두 연기를 그만두고 싸움');
  // ============ B 기다리는 몸짓
  console.log('\n[B 기다리는 몸짓]');
  await ev(() => { const g = window.__game; window.__T.set('잡탕'); for (let i = 0; i < 4; i++) { const e = g.spawnEnemy(i % 2 ? 'humanpig' : 'cannibal', i % 2 ? 1 : -1); e.x = g.player.x + (i % 2 ? 6 : -6); } });
  r = await ev(async () => {
    const g = window.__game, p = g.player, T = window.__T; const seen = {}; let atkInGest = 0;
    await T.wait(22, null, () => { if (p.hp < p.maxHp * .5) p.hp = p.maxHp; for (const e of g.enemies) if (e.gest) { seen[e.type + ':' + e.gest.k] = 1; if (e.state === 'attack') atkInGest++; } });
    const L = g.foeLog; return { kinds: Object.keys(seen), gest: L.gest || 0, atkInGest };
  });
  console.log('  ', JSON.stringify(r));
  check(r.gest >= 4 && r.kinds.length >= 3, `차례를 기다리는 적이 몸짓 (${r.kinds.join(', ')})`);
  check(r.atkInGest === 0, '몸짓 중 공격하면 몸짓은 바로 끝남');
  await ev(async () => { const g = window.__game; await window.__T.wait(10, () => g.enemies.some(e => e.gest && e.type !== 'humanpig')); });
  await snap('gesture');
  // ============ C 협공 신호 · D 동료 죽음 반응
  console.log('\n[C 협공 신호]');
  await ev(() => { window.__T.set('잡탕'); });
  r = await ev(async () => {
    const g = window.__game, p = g.player, T = window.__T; const L = g.foeLog, b = { c: L.sigChin || 0, w: L.sigWave || 0, h: L.sigHold || 0 };
    await T.wait(30, null, () => { if (p.hp < p.maxHp * .5) p.hp = p.maxHp; });
    return { chin: (L.sigChin || 0) - b.c, wave: (L.sigWave || 0) - b.w, hold: (L.sigHold || 0) - b.h, hooks: L.hook || 0 };
  });
  console.log('  ', JSON.stringify(r));
  check(r.chin + r.wave + r.hold >= 1, `협공 직전 신호 (턱짓 ${r.chin} · 팔 휘두르기 ${r.wave} · 기다려 ${r.hold})`);
  console.log('\n[D 동료 죽음 반응]');
  await ev(() => { const g = window.__game; g.foeShow = false; window.__T.set('도살 반'); g.foeShow = true; });
  r = await ev(async () => {
    const g = window.__game, T = window.__T, L = g.foeLog; const r0 = L.react || 0;
    await T.wait(1.5);
    const cs = g.enemies.filter(e => e.type === 'cannibal' && !e.dead); for (const e of cs) { e.attack = null; e.cool = 3; e.state = 'idle'; e.react = null; e.reactCd = 0; }
    const v = cs[0]; for (const o of cs.slice(1)) { o.x = v.x + .8; o.z = v.z; }
    g.kill(v, { dir: 1, knock: 3 });
    let seen = 0; await T.wait(1.2, null, () => { seen = Math.max(seen, g.enemies.filter(e => e.react).length); });
    return { react: (L.react || 0) - r0, seen };
  });
  console.log('  ', JSON.stringify(r));
  check(r.react >= 1 && r.seen >= 1, `가까운 동료가 죽으면 움찔 반응 (${r.seen}명)`);
  // ============ 끄면 예전 그대로
  console.log('\n[끄기]');
  await ev(() => { const g = window.__game; g.foeShow = false; window.__T.set('도살 반'); });
  r = await ev(async () => { const g = window.__game, T = window.__T; const L0 = g.foeLog.gest || 0; await T.wait(6); const R0 = g.foeLog.react || 0; const v = g.enemies.find(e => !e.dead); if (v) g.kill(v, { dir: 1, knock: 3 }); await T.wait(1); return { show: g.enemies.filter(e => e.show).length, entry: g.foeLog.showEntry || 0, gest: (g.foeLog.gest || 0) - L0, sig: g.enemies.filter(e => e.sig || e.react).length, react: (g.foeLog.react || 0) - R0 }; });
  console.log('  ', JSON.stringify(r));
  check(r.show === 0 && r.entry === 0 && r.gest === 0 && r.sig === 0 && r.react === 0, '끄면 등장 연출·몸짓·신호·반응 없음 (예전 그대로)');
  check(errs.length === 0, 'errors none' + (errs.length ? ': ' + errs.slice(0, 3).join(' / ') : ''));
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'PASS');
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})();
