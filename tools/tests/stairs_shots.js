// [stairs] 나이트클럽 계단탑 비교 스크린샷 — 좁은 계단·난간·바깥 풍경 비중 (사용자 2026-12-02 '계단이 너무 넓어 계단처럼 안 보임')
//  사용: node stairs_shots.js [tag=after] [hq=1] [seed=5]
//  결과 out/stairs_{tag}_{hq|lite}_{stairView|stairMid|stairTop|stairPlain}.png
//  원화: docs/art/nightclub/v8_stair_view_a.webp
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.CLUB_ROOT ?? path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const arg = k => process.argv.find(a => a.startsWith(k + '='))?.slice(k.length + 1);
const TAG = arg('tag') ?? 'after', HQ = arg('hq') === '1', SEED = +(arg('seed') ?? 5);
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(900000);
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  if (HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags, #banner { display: none !important; }' });
  await page.evaluate(s => window.__game.labClub(s), SEED); await page.waitForTimeout(600);
  const spots = await page.evaluate(() => { const c = window.__game.stage.club, out = [];
    const st = c.stairs.find(t => t.view); if (st) { out.push({ key: 'stairView', x: st.a + 6 }); out.push({ key: 'stairMid', x: (st.a + st.b) / 2 + 1 }); out.push({ key: 'stairTop', x: st.b - 2.5 }); }
    const pl = c.stairs.find(t => !t.view); if (pl) out.push({ key: 'stairPlain', x: (pl.a + pl.b) / 2 + 1 });
    return out; });
  for (const s of spots) {
    const r = await page.evaluate(async ({ x }) => { const g = window.__game, pl = g.player; for (const z of g.stage.zones) z.trigger = 1e9; g.lock = null;
      g.zoneIdx = g.stage.zones.length - 1;   // 철문 모두 열림 (보스 구역만 남김 — 다 깨면 시험이 끝나 무기방으로 돌아감)
      pl.x = x - 2; pl.z = 1.5; pl.y = g.floorAt(pl.x, 1.5); pl.groundY = pl.y; pl.hp = pl.maxHp; g.camX = x - 2; g.camY = pl.y;
      Object.assign(g.bot, { x: x - 3.4, z: 2.2, y: g.floorAt(x - 3.4, 2.2) }); g.bot.groundY = g.bot.y;
      for (const e of g.enemies) { e.dead = true; e.remove = true; }
      g.stage.nightclub.setMood('party'); g.stage.nightclub.frenzy = .2;
      const t0 = g.time; while (g.time - t0 < .5) await new Promise(r => setTimeout(r, 30));
      return { x, px: +pl.x.toFixed(2), pz: +pl.z.toFixed(2), py: +pl.y.toFixed(2), room: g.stage.club.parts.find(q => x >= q.a && x < q.b)?.room, sw: !!g.r.software }; }, s);
    await page.screenshot({ path: `${SP}/stairs_${TAG}_${HQ ? 'hq' : 'lite'}_${s.key}.png` });
    console.log(s.key, JSON.stringify(r));
  }
  console.log('errors', errs.length ? errs : 'none');
  await browser.close(); process.exit(errs.length ? 1 : 0);
})();
