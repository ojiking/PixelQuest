// [ps5vis-2] 2단계 '빛과 공기' 항목별 확인: 같은 프레임을 1단계 → 해 → +환경광 → +공기·하늘 → +GTAO → +접촉 그림자 순으로 찍음
//  실행: NODE_PATH=$(npm root -g) node ps5vis2_steps.js   (OUT=폴더, SCENE=city|lab|robot|cavern, X=주인공 x)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.GAMEROOT || path.resolve(__dirname, '../../static/game'), SP = process.env.OUT || path.join(__dirname, 'out', 'ps5vis2'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.ogg': 'audio/ogg', '.webmanifest': 'application/manifest+json' };
const META = { scrap: 3000, up: {}, runs: 5, wins: 2, botClass: 'attack', seen: ['grunt'], stats: {}, trophies: {}, equip: [], title: null, tutorial: true, bestChapter: 6 };
(async () => {
  const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(600000); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(m => { localStorage.setItem('pixelquest_meta_v1', JSON.stringify(m)); localStorage.setItem('pq_gfx2', '1'); window.__forceHQ = true; }, META);
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(2500);
  const scene = process.env.SCENE || 'city';
  if (scene === 'city') {
    await page.evaluate(() => document.querySelector('[data-act="devch1"]').click()); await page.waitForTimeout(2500);
    await page.evaluate(() => { const g = window.__game; g.run.biomes = ['city', 'city']; g.loadStage(0); }); await page.waitForTimeout(2500);
  } else { await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(2000);
    if (scene === 'robot') { await page.evaluate(() => window.__game.labRobotPark(1)); await page.waitForTimeout(1500); }
    if (scene === 'cavern') { await page.evaluate(x => { const g = window.__game; g.labCavern(); g.cavernGo(x); }, +(process.env.X || 70)); await page.waitForTimeout(2000); } }
  await page.addStyleTag({ content: '#banner,#labui,#labtags,#hud,#texts{display:none!important}' });
  await page.evaluate(x => { const g = window.__game, pl = g.player; pl.maxHp = pl.hp = 99999;
    for (const z of g.stage.zones ?? []) z.trigger = 1e9; g.lock = null; for (const e of g.enemies) { e.dead = true; e.remove = true; }
    if (g.stage.cavern) x = pl.x;   // 대공동은 순간이동한 자리 그대로
    pl.x = x; pl.z = .6; pl.y = pl.groundY = g.floorAt(pl.x, pl.z); g.camX = x; g.camY = pl.y; if (g.camMax != null) g.camMax = x;
    for (const [t, dx, dz] of [['grunt', 1.6, .3], ['brute', 3.4, 1.2], ['charger', 2.6, -.8], ['thrower', 5.2, 2.0], ['shield', -2.5, 1.6]]) { const e = g.spawnEnemy(t, 1); e.x = pl.x + dx; e.z = dz; e.y = e.groundY = g.floorAt(e.x, dz); e.cool = 99; e.think = 99; }
  }, +(process.env.X || 16));
  await page.waitForTimeout(2500);
  await page.evaluate(() => { const g = window.__game; g.update = () => {}; g.shakeMag = 0; });
  const steps = [['0_phase1', true], ['1_sun', { amb: 1, sky: 1, air: 1, gtao: 1, contact: 1 }], ['2_amb', { sky: 1, air: 1, gtao: 1, contact: 1 }], ['3_air', { gtao: 1, contact: 1 }], ['4_gtao', { contact: 1 }], ['5_all', false]];
  for (const [n, v] of steps) { await page.evaluate(v => { window.__game.r.v2Phase1 = v; }, v); await page.waitForTimeout(700); await page.screenshot({ path: `${SP}/${scene}_${n}.png` }); }
  for (const d of [1, 2]) { await page.evaluate(d => { window.__game.r.v2Debug = d; }, d); await page.waitForTimeout(700); await page.screenshot({ path: `${SP}/${scene}_dbg${d}.png` }); }
  await page.evaluate(() => { window.__game.r.v2Debug = 0; });
  console.log('done', errs.length ? errs.slice(0, 5) : 'ERRORS: none'); await b.close();
})();
