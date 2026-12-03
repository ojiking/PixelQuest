// [organ] 보스방(앱스) 오르간·DJ 제단 비교 스크린샷: 고품질·가벼운 경로 × 파티·보스 분위기
//  사용: node organ_shots.js [tag=after] [hq=both|1|0]
//  결과 out/organ_{tag}_{hq|lite}_{party|boss}.png — 원화: docs/art/nightclub/v4_bg_organ.webp · v5_organ_moods.webp · boss_room_pick.webp
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.CLUB_ROOT ?? path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const arg = k => process.argv.find(a => a.startsWith(k + '='))?.slice(k.length + 1);
const TAG = arg('tag') ?? 'after', HQ = arg('hq') ?? 'both';
async function run(browser, hq) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(900000);
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  if (hq) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags, #banner { display: none !important; }' });
  await page.evaluate(() => window.__game.labClub(5)); await page.waitForTimeout(600);
  const x = await page.evaluate(() => window.__game.stage.club.zones.find(z => z.room === 'apse').cx);
  for (const mood of ['party', 'boss']) {
    const r = await page.evaluate(async ({ x, mood }) => { const g = window.__game, pl = g.player; for (const z of g.stage.zones) z.trigger = 1e9; g.lock = null;
      pl.x = x - 1; pl.z = 1.2; pl.y = g.floorAt(pl.x, 1.2); pl.groundY = pl.y; pl.hp = pl.maxHp; g.camX = x; g.camY = pl.y;
      Object.assign(g.bot, { x: x + 3, z: 1.6, y: g.floorAt(x + 3, 1.6) }); g.bot.groundY = g.bot.y;
      for (const e of g.enemies) { e.dead = true; e.remove = true; }
      g.stage.nightclub.setMood(mood); g.stage.nightclub.frenzy = .2;
      const t0 = g.time; while (g.time - t0 < (mood === 'boss' ? 1.2 : .5)) await new Promise(r => setTimeout(r, 30));
      return { cam: g.camX, px: pl.x, mood: g.stage.nightclub.mood, sw: !!g.r.software }; }, { x, mood });
    const f = `${SP}/organ_${TAG}_${hq ? 'hq' : 'lite'}_${mood}.png`;
    await page.screenshot({ path: f }); console.log(f, JSON.stringify(r));
  }
  await page.close(); return errs;
}
(async () => {
  const browser = await chromium.launch(); let errs = [];
  if (HQ !== '1') errs = errs.concat(await run(browser, false));
  if (HQ !== '0') errs = errs.concat(await run(browser, true));
  console.log('errors', errs.length ? errs : 'none');
  await browser.close(); process.exit(errs.length ? 1 : 0);
})();
