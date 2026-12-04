// [robotpark] 뮤턴트 로봇 공장 스크린샷: 구역마다 한 장 (가벼운 화면 기본, hq=1 이면 고품질 window.__forceHQ — 느림)
//  사용: node robotpark_shots.js [hq=1] [at=11,31,...] — 결과 out/robotpark_{lite|hq}_{x}.jpg (docs/art/robotpark/bg_*.webp와 비교)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.ROOT || path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const arg = k => process.argv.find(a => a.startsWith(k + '='))?.slice(k.length + 1);
const HQ = arg('hq') === '1';
const AT = (arg('at') ?? (HQ ? '11,31,56,78,97,117,139,156,176' : '11,31,56,78,97,117,139,156,176')).split(',').map(Number);
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(900000);
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  if (HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags, #banner { display: none !important; }' });
  await page.evaluate(() => window.__game.labRobotPark(1)); await page.waitForTimeout(800);
  console.log('build', JSON.stringify(await page.evaluate(() => window.__game.stage.buildMs)));
  for (const x of AT) {
    const r = await page.evaluate(async ({ x, hq }) => { const g = window.__game, pl = g.player; for (const z of g.stage.zones) z.trigger = 1e9; g.lock = null;
      pl.x = x - 2; pl.z = .6; pl.y = pl.groundY = g.floorAt(x - 2, .6); g.camY = pl.y;   // [rplevels] 지하 구간 pl.hp = pl.maxHp; pl.invuln = 1e9; g.camX = x - 2;
      Object.assign(g.bot, { x: x - 3.4, z: 1.4, y: g.floorAt(x - 3.4, 1.4) });
      for (const e of g.enemies) { e.dead = true; e.remove = true; }
      for (const [t, dx, dz] of [['grunt', 2.2, -1.2], ['brute', 3.8, 1.4], ['thrower', 1.0, 2.8]]) { const e = g.spawnEnemy(t, 1); e.x = x + dx; e.z = dz; e.y = e.groundY = g.floorAt(e.x, dz); e.cool = 99; e.think = 99; }
      const t0 = g.time; while (g.time - t0 < (hq ? .5 : 1.5)) await new Promise(r => setTimeout(r, 30));
      for (const e of g.enemies) { e.vx = e.vz = 0; }
      return { x, cam: +g.camX.toFixed(1) }; }, { x, hq: HQ });
    await page.screenshot({ path: `${SP}/robotpark_${HQ ? 'hq' : 'lite'}_${x}.jpg`, quality: 85 });
    console.log(JSON.stringify(r));
  }
  console.log('errors', errs.length ? errs : 'none');
  await browser.close(); process.exit(errs.length ? 1 : 0);
})();
