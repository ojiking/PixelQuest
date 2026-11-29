// 가시 함정: 가시가 허리 높이까지 솟음 / 솟을 때 위의 시체 조각은 붉게 갈려 사라짐 / 가시에 죽은 적은 산산조각 (무기방)
// HQ=1 이면 가시가 솟은 순간 스크린샷 (out/spike_up.png)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out');
fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(path.join(ROOT, rel)) }); });
  if (process.env.HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a), fails = [];
  const runGame = async sec => { const t0 = await ev(() => window.__game.time); for (let i = 0; i < 400; i++) { await page.waitForTimeout(50); if ((await ev(() => window.__game.time)) - t0 >= sec) break; } };
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await ev(async () => { const g = window.__game, p = g.player; g.lab.count = 0; g.lab.attack = false; for (const e of g.enemies) { e.remove = true; e.dead = true; } if (g.bot) { g.bot.koT = 9999; g.bot.setState('ko'); }
    const { SpikeTrap } = await import('/js/props.js'); const { TRAPS } = await import('/js/config.js');
    const t = new SpikeTrap(p.x + 3.5, p.z, 0); g.traps.push(t); window.__t = t; window.__T = TRAPS.spike; });
  // 1) 시체 조각: 가시가 숨어 있을 때 깡패를 함정 위에서 토막 냄 → 가시가 솟으면 조각이 사라져야 함
  await ev(() => { const g = window.__game, t = window.__t; t.t = 0; const e = g.spawnEnemy('grunt', 1); e.x = t.x; e.z = t.z; e.cool = 999; e.dead = true; e.shatter(); window.__g0 = g.gibs.list.length; });
  await runGame(1.2);
  const before = await ev(() => { const g = window.__game, t = window.__t; return g.gibs.list.filter(x => t.on(x.pos[0], x.pos[2])).length; });
  await ev(() => { window.__d0 = window.__game.debris.n; window.__t.t = window.__T.upAt - .05; });
  await runGame(0.3);
  const after = await ev(() => { const g = window.__game, t = window.__t; return { left: g.gibs.list.filter(x => t.on(x.pos[0], x.pos[2]) && !x.thrown).length, debris: g.debris.n - window.__d0, rise: t.rise }; });
  console.log('gibs on trap before rise', before, '→ after', after.left, '| new particles', after.debris, '| rise', after.rise);
  if (!before) fails.push('no gibs placed on trap');
  if (after.left) fails.push('gibs not shredded');
  if (after.rise !== 1) fails.push('spikes not fully up');
  if (process.env.HQ) { await ev(() => { const g = window.__game, p = g.player; p.x = window.__t.x - 1.6; p.z = window.__t.z; window.__t.t = window.__T.upAt + .2; }); await page.waitForTimeout(150); await page.screenshot({ path: SP + '/spike_up.png' }); }
  // 2) 살아 있는 적이 가시에 죽음 → 그 자리에서 산산조각 (몸이 남아 쓰러지지 않음)
  await ev(() => { const g = window.__game, t = window.__t; t.t = t.t < 1 ? t.t : 0; t.t = window.__T.upAt - .05; t.wasUp = false; const e = g.spawnEnemy('grunt', 1); e.x = t.x; e.z = t.z; e.cool = 999; e.hp = 1; e.weapon = null; window.__e = e; window.__gl = g.gibs.list.length; });
  await runGame(0.3);
  const k = await ev(() => ({ dead: window.__e.dead, removed: window.__e.remove, newGibs: window.__game.gibs.list.length - window.__gl }));
  console.log('enemy killed by spikes:', JSON.stringify(k));
  if (!k.dead || !k.removed) fails.push('spike kill did not shatter');
  if (k.newGibs < 2) fails.push('no scattered pieces');
  // 3) 주인공(무기방 무적 아님)이 가시에 죽음 → 터져 흩어짐
  await ev(() => { const g = window.__game, t = window.__t, p = g.player; g.stats.bot.rescue = false; p.hp = 1; p.invuln = 0; p.x = t.x; p.z = t.z; p.y = 0; p.setState('idle'); t.t = window.__T.upAt - .05; t.wasUp = false; });
  await runGame(0.3);
  const hero = await ev(() => ({ hidden: window.__game.player.hidden, hp: window.__game.player.hp }));
  console.log('hero on spikes with 1 hp:', JSON.stringify(hero));
  if (!hero.hidden) fails.push('hero not shattered');
  if (errs.length) fails.push('errors ' + errs.join(' | '));
  console.log('checks:', fails.length ? 'FAIL ' + fails.join(', ') : 'all ok');
  await browser.close();
})();
