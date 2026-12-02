// [nightclub] 지옥 나이트클럽 스크린샷: 방(파트)마다 + 조명 분위기마다, 가벼운 화면(lite)과 고품질(hq=1, window.__forceHQ — 느림)
//  사용: node nightclub_shots.js [hq=1] [seed=2] [parts=nave,bar,...] [moods=party,alarm,boss]
//  기본: 가벼운 화면 = 모든 방 × party + 신랑·앱스 × alarm·boss / 고품질 = 신랑·바·런웨이·앱스(보스) 몇 장만
//  결과 out/club_shot_{lite|hq}_{방}_{분위기}.png — docs/art/nightclub/v5_ingame.webp · v4_bg_bar.webp와 비교
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const arg = k => process.argv.find(a => a.startsWith(k + '='))?.slice(k.length + 1);
const HQ = arg('hq') === '1';
const SEEDS = arg('seed') ? [+arg('seed')] : [2, 5];   // 2: 사육장·납골당·바 / 5: 런웨이·사육장·바
const PARTS = arg('parts')?.split(',');
const MOODS = arg('moods')?.split(',');
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(900000);
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  if (HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags, #banner { display: none !important; }' });
  const done = new Set();
  for (const seed of SEEDS) {
    await page.evaluate(s => window.__game.labClub(s), seed); await page.waitForTimeout(600);
    const parts = await page.evaluate(() => window.__game.stage.club.parts.filter(p => p.key !== 'stair' || p.view).map(p => ({ key: p.key === 'stair' ? 'stairView' : p.key, a: p.a, b: p.b, cx: p.key === 'stair' ? p.a + 6 : window.__game.stage.club.zones.find(z => z.part === p.key)?.cx })));   // 계단은 바깥 풍경 계단만
    console.log(`배치 #${seed}:`, parts.map(p => p.key).join(' → '));
    for (const p of parts) {
      if (done.has(p.key) || (PARTS && !PARTS.includes(p.key))) continue;
      done.add(p.key);
      const moods = MOODS ?? (HQ ? (p.key === 'apse' ? ['boss'] : ['nave', 'bar', 'runway', 'stairView'].includes(p.key) ? ['party'] : []) : (['nave', 'apse'].includes(p.key) ? ['party', 'alarm', 'boss'] : ['party']));
      await page.evaluate(k => { window.__noFoes = k === 'stairView'; }, p.key);
      for (const mood of moods) {
        const x = p.cx ?? (p.a + p.b) / 2;
        const r = await page.evaluate(async ({ x, mood, hq }) => { const g = window.__game, pl = g.player; for (const z of g.stage.zones) z.trigger = 1e9; g.lock = null;
          pl.x = x - 2; pl.z = .6; pl.y = g.floorAt(pl.x, .6); pl.groundY = pl.y; pl.hp = pl.maxHp; g.camX = x - 2; g.camY = pl.y;
          Object.assign(g.bot, { x: x - 3.4, z: 1.4, y: pl.y }); g.bot.groundY = pl.y;
          for (const e of g.enemies) { e.dead = true; e.remove = true; }
          // 적 몇 명 (가만히 서 있게 — 읽기 쉬운지 확인)
          if (!window.__noFoes) for (const [t, dx, dz] of [['grunt', 2.2, -1.2], ['humanpig', 3.6, 1.2], ['thrower', 1.0, 2.6]]) { const e = g.spawnEnemy(t, 1); e.x = x + dx; e.z = dz; e.y = g.floorAt(e.x, dz); e.groundY = e.y; e.cool = 99; e.think = 99; }
          g.stage.nightclub.setMood(mood); g.stage.nightclub.frenzy = mood === 'alarm' ? .5 : .2;
          const t0 = g.time; while (g.time - t0 < (hq ? .25 : 1.2)) await new Promise(r => setTimeout(r, 30));
          for (const e of g.enemies) e.vx = e.vz = 0;
          return { x, room: g.stage.club.parts.find(q => x >= q.a && x < q.b).room, mood: g.stage.nightclub.mood, dancers: g.actors.filter(a => a.neutral).length }; }, { x, mood, hq: HQ });
        await page.screenshot({ path: `${SP}/club_shot_${HQ ? 'hq' : 'lite'}_${p.key}_${mood}.png` });
        console.log(JSON.stringify(r));
      }
    }
  }
  console.log('errors', errs.length ? errs : 'none');
  await browser.close(); process.exit(errs.length ? 1 : 0);
})();
