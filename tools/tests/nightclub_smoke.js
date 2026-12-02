// [nightclub] 개발용 빠른 확인: 무기방 O 키 → 나이트클럽 시험 플레이 시작, 방마다 스크린샷 (가벼운 화면 또는 hq=1)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const HQ = process.argv.includes('hq=1'), SEED = +(process.argv.find(a => a.startsWith('seed='))?.slice(5) ?? 7);
const XS = (process.argv.find(a => a.startsWith('xs='))?.slice(3) ?? '').split(',').filter(Boolean).map(Number);
const MOOD = process.argv.find(a => a.startsWith('mood='))?.slice(5) ?? null;
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(600000);
  const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' || m.text().includes('나이트클럽')) console.log('console:', m.text()); });
  if (HQ) await page.addInitScript(() => { window.__forceHQ = true; window.__wait = .15; });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
  await page.evaluate(s => window.__game.labClub(s), SEED); await page.waitForTimeout(500);
  const info = await page.evaluate(() => { const g = window.__game, c = g.stage.club; return { views: c.stairs.filter(s => s.view).map(s => s.a), seq: c.seq, L: c.L, parts: c.parts.map(p => [p.key, p.a]), zones: c.zones.map(z => [z.part, z.cx]), grates: c.grates, ms: g.stage.buildMs, faces: g.stage.clubMesh.faces }; });
  console.log(JSON.stringify(info));
  const xs = XS.length ? XS : info.parts.map(([k, a]) => a + 9);
  for (const x of xs) {
    const r = await page.evaluate(async ({ x, mood }) => { const g = window.__game, p = g.player; g.lock = null; for (const z of g.stage.zones) z.trigger = 1e9; p.x = x; p.z = .5; p.y = g.floorAt(x, .5); p.groundY = p.y; p.hp = p.maxHp; g.camX = x; g.camMax = x; g.camY = p.y;
      for (const e of g.enemies) { e.dead = true; e.remove = true; }
      if (mood) g.stage.nightclub.setMood(mood);
      const t0 = g.time, w0 = performance.now(); let fr = 0; while (g.time - t0 < (window.__wait ?? 1.2)) { await new Promise(r => requestAnimationFrame(r)); fr++; }
      return { x, room: g.stage.club.parts.find(q => x >= q.a && x < q.b)?.room, fps: +(fr / ((performance.now() - w0) / 1000)).toFixed(1), dancers: g.actors.filter(a => a.neutral).length, mood: g.stage.nightclub.mood }; }, { x, mood: MOOD });
    console.log(JSON.stringify(r));
    await page.screenshot({ path: `${SP}/club_${HQ ? 'hq' : 'lite'}_${MOOD ?? 'auto'}_${Math.round(x)}.png` });
  }
  console.log('errors', errs.length ? errs : 'none');
  await browser.close();
})();
