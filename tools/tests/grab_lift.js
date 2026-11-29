// 번쩍 들기 화면 확인 (무기방, 고품질): 머리 위로 든 순간 / 내동댕이 / 든 채 점프 / 점프 내동댕이 / 던진 순간 스크린샷 (out/lift_*.png)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out');
fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(path.join(ROOT, rel)) }); });
  if (!process.env.LITE) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a);
  const key = async k => { await page.keyboard.down(k); await page.waitForTimeout(40); await page.keyboard.up(k); };
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  const setup = () => ev(() => { const g = window.__game, p = g.player; g.lab.count = 0; g.lab.attack = false; for (const e of g.enemies) { e.remove = true; e.dead = true; } if (g.bot) { g.bot.koT = 9999; g.bot.setState('ko'); }
    p.weapon = null; p.carry = null; p.facing = 1; p.setState('idle'); const e = g.spawnEnemy('grunt', 1); e.weapon = null; e.x = p.x + .6; e.z = p.z; e.cool = 999; e.think = 999;
    const o = g.spawnEnemy('thrower', 1); o.x = p.x + 2.4; o.z = p.z; o.cool = 999; o.think = 999; });
  await setup(); await page.waitForTimeout(200);
  await key('KeyL'); await page.waitForTimeout(900);
  await page.screenshot({ path: SP + '/lift_hold.png' });
  await key('KeyJ'); await page.waitForTimeout(200);
  await page.screenshot({ path: SP + '/lift_slam.png' });
  await page.waitForTimeout(1500); await setup(); await page.waitForTimeout(200);
  await key('KeyL'); await page.waitForTimeout(900); await key('KeyK'); await page.waitForTimeout(220);
  await page.screenshot({ path: SP + '/lift_jump.png' });
  await key('KeyJ'); await page.waitForTimeout(450);
  await page.screenshot({ path: SP + '/lift_jumpslam.png' });
  await page.waitForTimeout(1500); await setup(); await page.waitForTimeout(200);
  await key('KeyL'); await page.waitForTimeout(700); await key('KeyL'); await page.waitForTimeout(260);
  await page.screenshot({ path: SP + '/lift_throw.png' });
  console.log('errors', errs.length ? errs.join(' | ') : 'none');
  await browser.close();
})();
