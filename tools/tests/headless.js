// 머리 없는 몸: 목이 날아간 적이 피를 뿜으며 몇 걸음 비틀거리다 쓰러짐 (무기방). HQ=1 이면 비틀거리는 순간 스크린샷
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out');
fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => {
  global.window = {};
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(path.join(ROOT, rel)) }); });
  if (process.env.HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a), fails = [];
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await ev(() => { const g = window.__game; g.lab.count = 0; g.lab.attack = false; for (const e of g.enemies) { e.remove = true; e.dead = true; } if (g.bot) { g.bot.koT = 9999; g.bot.setState('ko'); } });
  // 체력 30%인 깡패의 머리를 마체테로 베어 날림 (실제 피해 처리 경로)
  await ev(() => { const g = window.__game, p = g.player; const e = g.spawnEnemy('grunt', 1); e.weapon = null; e.x = p.x + 2.5; e.z = p.z; e.cool = 999; e.hp = e.maxHp * .3;
    e.parts.head.hp = 0; g.severPart(e, 'head', 1, { attacker: p, mode: 'cut', dir: 1, strong: true, weaponHit: true }); window.__e = e; window.__x0 = e.x; });
  const s0 = await ev(() => ({ st: window.__e.state, dead: window.__e.dead, head: window.__e.parts.head.alive }));
  console.log('right after the cut:', JSON.stringify(s0));
  if (s0.st !== 'headless' || !s0.dead || s0.head) fails.push('not headless after decapitation');
  const t0 = await ev(() => window.__game.time); let walked = 0, fell = null, seenSpurt = false;
  for (let i = 0; i < 200; i++) {
    await page.waitForTimeout(80);
    const r = await ev(() => { const g = window.__game, e = window.__e; return { st: e.state, x: e.x, rm: e.remove, t: g.time, spurts: g.gibs.spurts.filter(s => s.actor === e).length }; });
    walked = Math.max(walked, Math.abs(r.x - await ev(() => window.__x0)));
    if (r.spurts) seenSpurt = true;
    if (process.env.HQ && !window.__shot && r.st === 'headless' && r.t - t0 > .5) { window.__shot = 1; await page.screenshot({ path: SP + '/headless.png' }); }
    if (r.st !== 'headless' && fell == null) fell = +(r.t - t0).toFixed(2);
    if (r.rm) break;
  }
  const end = await ev(() => ({ removed: window.__e.remove }));
  console.log('staggered for', fell, 's, walked', walked.toFixed(2), 'm, neck spurt', seenSpurt, '| broke apart after falling:', end.removed);
  if (!(fell >= 1.0 && fell <= 3.0)) fails.push('stagger time ' + fell);
  if (walked < 0.3) fails.push('did not walk');
  if (!seenSpurt) fails.push('no neck spurt');
  if (!end.removed) fails.push('never collapsed');
  if (errs.length) fails.push('errors ' + errs.join(' | '));
  console.log('checks:', fails.length ? 'FAIL ' + fails.join(', ') : 'all ok');
  await browser.close();
})();
