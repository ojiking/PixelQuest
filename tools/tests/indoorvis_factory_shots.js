// [indoorvis] 육포 공장 분위기 비교 스크린샷 (무기방 F 키 층 시험장, 고정 배치 v2): 훈연로·김 배관·바닥 손상
//  사용: node indoorvis_factory_shots.js [tag=after] [lite=1] [only=1f,arena,...]   (FAC_ROOT=다른 판 static/game 으로 예전 판 비교)
//  결과 out/indoorvis_fac_{tag}_{hq|lite}_{이름}.jpg
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.FAC_ROOT ?? path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const arg = k => process.argv.find(a => a.startsWith(k + '='))?.slice(k.length + 1);
const TAG = arg('tag') ?? 'after', LITE = arg('lite') === '1', ONLY = arg('only')?.split(',');
const SHOTS = [['1f', 6, .6], ['arena', 20, 0], ['smoker', null, .8], ['2f', 59, 1.5], ['belt', 76, 1.5]];
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(600000);
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(hq => { try { localStorage.clear(); } catch {} if (hq) window.__forceHQ = true; }, !LITE);
  await page.goto('http://game.test/index.html'); await page.waitForSelector('[data-act="lab"]', { state: 'attached' }); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.keyboard.press('KeyF'); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags, #banner { display: none !important; }' });
  const info = await page.evaluate(() => { const g = window.__game; g.lab.count = 0; for (const e of g.enemies) { e.dead = true; e.remove = true; }
    const at = g.stage.floorDecor?.atmos; return { smokers: at?.smokers.map(s => +s.x.toFixed(1)), vents: at?.vents.map(v => +v.x.toFixed(1)), tris: Math.round(g.stage.terrain.count / 3), software: g.r.software }; });
  console.log(JSON.stringify(info));
  for (const [name, x0, z] of SHOTS) {
    if (ONLY && !ONLY.includes(name)) continue;
    const x = x0 ?? ((info.smokers?.[0] ?? 30) + 3.5);
    await page.evaluate(async ([x, z]) => { const g = window.__game, p = g.player; p.x = x; p.z = z; p.y = g.floorAt(x, z); p.vx = p.vz = 0; g.camX = x; g.camY = p.y;
      const t0 = g.time, w0 = performance.now(); while (g.time - t0 < 1.2 && performance.now() - w0 < 60000) await new Promise(r => setTimeout(r, 50)); }, [x, z]);
    const f = `${SP}/indoorvis_fac_${TAG}_${LITE ? 'lite' : 'hq'}_${name}.jpg`;
    await page.screenshot({ path: f, type: 'jpeg', quality: 85 }); console.log('shot', f);
  }
  console.log('errors', errs.length ? errs : 'none');
  await browser.close(); process.exit(errs.length ? 1 : 0);
})();
