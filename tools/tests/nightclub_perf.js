// [nightclub] 가벼운 경로(그래픽카드 없음) 프레임 시간 비교: 무기방 마당 · 육포 공장 시험(G) · 나이트클럽 시험(O) 방 몇 곳
//  각 장면에서 실제 시간 4초 동안 requestAnimationFrame 간격의 평균·95% 값과 화면 근처 관객 수를 잼
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.CLUB_ROOT ?? path.resolve(__dirname, '../../static/game');   // [organ] CLUB_ROOT: 다른 판(예: 이전 커밋) 비교용
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(300000);
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags { display: none !important; }' });
  const measure = (label, x) => page.evaluate(async ({ label, x }) => {
    const g = window.__game, p = g.player;
    if (x != null) { for (const z of g.stage.zones) z.trigger = 1e9; g.lock = null; p.x = x; p.z = .5; p.y = g.floorAt(x, .5); p.groundY = p.y; g.camX = x; g.camY = p.y; }
    for (const e of g.enemies) { e.dead = true; e.remove = true; }
    await new Promise(r => setTimeout(r, 1500));
    const ts = []; let last = performance.now(); const t0 = last;
    while (performance.now() - t0 < 4000) { await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); ts.push(n - last); last = n; }
    ts.sort((a, b) => a - b);
    const avg = ts.reduce((a, b) => a + b, 0) / ts.length;
    return { label, frames: ts.length, avgMs: +avg.toFixed(1), p95Ms: +ts[Math.floor(ts.length * .95)].toFixed(1), dancers: g.actors.filter(a => a.neutral).length, actors: g.actors.length };
  }, { label, x });
  const out = [];
  out.push(await measure('무기방 마당', null));
  await page.evaluate(() => window.__game.labTrial(4)); await page.waitForTimeout(800);
  out.push(await measure('육포 공장 시험 #4 (x 20)', 20));
  await page.evaluate(() => window.__game.labClub(2)); await page.waitForTimeout(800);
  const spots = await page.evaluate(() => { const c = window.__game.stage.club; return [...c.zones.map(z => ['나이트클럽 ' + z.room + ' 층', z.cx]), ...c.stairs.filter(t => t.view).map(t => ['나이트클럽 바깥 풍경 계단', t.a + 7]), ...c.stairs.filter(t => !t.view).slice(0, 1).map(t => ['나이트클럽 계단 (풍경 없음)', t.a + 7])]; });
  for (const [n, x] of spots) out.push(await measure(n, x));
  await page.evaluate(() => { const nc = window.__game.stage.nightclub; nc.setMood('boss'); });
  out.push(await measure('나이트클럽 앱스 (보스 분위기·불꽃)', spots.find(q => q[0].includes('apse'))[1]));
  for (const o of out) console.log(JSON.stringify(o));
  console.log('errors', errs.length ? errs : 'none');
  await browser.close();
})();
