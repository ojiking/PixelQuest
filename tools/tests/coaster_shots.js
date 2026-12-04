// [dragoncoaster] 청룡열차 스크린샷: 열차를 레일 위 여러 자리에 멈춰 세워 찍음 (hq=1 이면 고품질)
//  사용: node coaster_shots.js [hq=1] — 결과 out/coaster_{lite|hq}_{n}.jpg
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const HQ = process.argv.includes('hq=1');
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(900000);
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  if (HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags, #banner { display: none !important; }' });
  await page.evaluate(() => window.__game.labRobotPark(1)); await page.waitForTimeout(800);
  const heads = [[-14, 1], [-14, .5], [-9.5, 0], [-6, 0], [-1, 0], [3, 0]];   // [머리 z, 내리막 들림]
  for (let i = 0; i < heads.length; i++) {
    await page.evaluate(async ([hz, ramp]) => { const g = window.__game, pl = g.player, C = await import('./js/config.js'), Tr = C.ROBOTPARK_TRAPS.train; for (const z of g.stage.zones) z.trigger = 1e9; g.lock = null;
      for (const e of g.enemies) { e.dead = true; e.remove = true; }
      pl.x = Tr.x - 3.5; pl.z = .8; pl.y = 0; pl.invuln = 1e9; g.camX = Tr.x - 1; Object.assign(g.bot, { x: Tr.x - 5, z: 1.5 });
      const t = g.stage.traps.find(k => k.kind === 'train'); t.update = () => {}; t.st = 'run'; t.ramp = ramp;
      let lo = 0, hi = 80; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; t.s = m; if (t.tz < hz) lo = m; else hi = m; }
      const t0 = g.time; while (g.time - t0 < .4) await new Promise(r => setTimeout(r, 30)); }, heads[i]);
    await page.screenshot({ path: `${SP}/coaster_${HQ ? 'hq' : 'lite'}_${i}.jpg`, quality: 85 });
  }
  // 실제 시간 한 바퀴: 들림 → 내려옴(trainRamp) → 질주 → 빠져나감(trainRun)
  const cyc = await page.evaluate(async () => { const g = window.__game, t = g.stage.traps.find(k => k.kind === 'train'); delete t.update; t.st = 'idle'; t.ramp = 1; t.t = .2; g.trapLog = {}; g.player.invuln = 1e9;
    const seen = []; const t0 = g.time; while (g.time - t0 < 14 && !(g.trapLog.trainRun >= 1 && t.ramp >= 1)) { if (seen[seen.length - 1] !== t.st) seen.push(t.st); await new Promise(r => setTimeout(r, 30)); }
    return { log: g.trapLog, seen, ramp: +t.ramp.toFixed(2), sec: +(g.time - t0).toFixed(1) }; });
  console.log('cycle', JSON.stringify(cyc));
  if (!(cyc.log.trainRamp >= 1 && cyc.log.trainRun >= 1 && cyc.ramp >= 1)) errs.push('한 바퀴 실패');
  console.log('errors', errs.length ? errs : 'none');
  await browser.close(); process.exit(errs.length ? 1 : 0);
})();
