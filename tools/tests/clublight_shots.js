// [clublight] 나이트클럽 조명·바닥·바깥 풍경 고품질 비교 스크린샷 (window.__forceHQ — 느림)
//  사용: node clublight_shots.js [tag=after] [only=nave,bar,...] [lite=1]
//  [clublight-lite] lite=1: 가벼운 경로(그래픽카드 없음 — 기본 자동 테스트 화면) 그대로 찍음 → out/clublite_{tag}_*.png
//  결과 out/clublight_{tag}_{nave|bar|runway|kennel|apse|stairView|stairMid|stairTop}.png
//  원화: docs/art/nightclub/v5_ingame.webp · v4_bg_bar.webp · v4_bg_catwalk.webp · v5_floors.webp · boss_room_pick.webp · v8_stair_view_a.webp
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.CLUB_ROOT ?? path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const arg = k => process.argv.find(a => a.startsWith(k + '='))?.slice(k.length + 1);
const TAG = arg('tag') ?? 'after', ONLY = arg('only')?.split(','), LITE = arg('lite') === '1';
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(900000);
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  if (!LITE) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags, #banner { display: none !important; }' });
  await page.evaluate(() => window.__game.labClub(5)); await page.waitForTimeout(600);   // 배치 #5: 나르텍스·신랑 → 사육장 → 성가대석 → 런웨이 → 바 → 바깥 풍경 계단 → 앱스
  const spots = await page.evaluate(() => { const c = window.__game.stage.club, out = [];
    for (const z of c.zones) if (['nave', 'bar', 'runway', 'kennel', 'apse'].includes(z.room)) out.push({ key: z.room, x: z.cx, mood: z.room === 'apse' ? 'boss' : 'party', foes: true });
    const st = c.stairs.find(t => t.view); if (st) { out.push({ key: 'stairView', x: st.a + 6, mood: 'party' }); out.push({ key: 'stairMid', x: (st.a + st.b) / 2 + 1, mood: 'party' }); out.push({ key: 'stairTop', x: st.b - 2.5, mood: 'party' }); }
    const nave = c.zones.find(z => z.room === 'nave'); if (nave) out.push({ key: 'naveAlarm', x: nave.cx, mood: 'alarm', foes: true });
    return out; });
  for (const s of spots) {
    if (ONLY && !ONLY.includes(s.key)) continue;
    const r = await page.evaluate(async ({ x, mood, foes }) => { const g = window.__game, pl = g.player; for (const z of g.stage.zones) z.trigger = 1e9; g.lock = null;
      pl.x = x - 2; pl.z = .6; pl.y = g.floorAt(pl.x, .6); pl.groundY = pl.y; pl.hp = pl.maxHp; g.camX = x - 2; g.camY = pl.y;
      Object.assign(g.bot, { x: x - 3.4, z: 1.4, y: g.floorAt(x - 3.4, 1.4) }); g.bot.groundY = g.bot.y;
      for (const e of g.enemies) { e.dead = true; e.remove = true; }
      if (foes) for (const [t, dx, dz] of [['grunt', 2.2, -1.2], ['humanpig', 3.6, 1.2], ['thrower', 1.0, 2.6]]) { const e = g.spawnEnemy(t, 1); e.x = x + dx; e.z = dz; e.y = g.floorAt(e.x, dz); e.groundY = e.y; e.cool = 99; e.think = 99; }
      g.stage.nightclub.setMood(mood); g.stage.nightclub.frenzy = .2;
      const t0 = g.time; while (g.time - t0 < .35) await new Promise(r => setTimeout(r, 30));
      for (const e of g.enemies) e.vx = e.vz = 0;
      return { x, room: g.stage.club.parts.find(q => x >= q.a && x < q.b)?.room, mood: g.stage.nightclub.mood }; }, s);
    await page.screenshot({ path: `${SP}/${LITE ? 'clublite' : 'clublight'}_${TAG}_${s.key}.png` });
    console.log(s.key, JSON.stringify(r));
  }
  console.log('errors', errs.length ? errs : 'none');
  await browser.close(); process.exit(errs.length ? 1 : 0);
})();
