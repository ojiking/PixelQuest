// [ps5vis-r] 그래픽 V2 '재질·가독성' 비교 그림: 싸움을 멈춘 같은 프레임을 V1(name_v1) · V2(name_v2)로 찍음 (고품질 화면, 난수 고정)
//  MODES=v1,v2,v2-dof (쉼표 — 'v2-묶음'은 그 묶음만 끈 V2, 예: v2-dof = 원경 흐림만 끔) · GAMEROOT=다른 게임 폴더(예전 빌드와 같은 장면) · OUT=폴더
//  장면(쉼표): city(도심 싸움) · gore(도심 — 잘린 단면·시체·핏자국·쇠 날) · factory · club · clubview(바깥 풍경 계단) · bikepit(싱크홀 앞) · robot · cvtop(대공동 위층 고속도로) · cvshaft(화물 승강로) · cvesc(에스컬레이터·지층 절벽)
//   · cvpool(폭포 웅덩이) · wet(비 오는 대공동 젖은 바닥) · nest(둥지 — 황금 리자드맨·로봇·동전·황금 대도끼) · dragon(용 보스)
//  실행: NODE_PATH=$(npm root -g) node gfx2_shots.js city,gore,nest
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.GAMEROOT || path.resolve(__dirname, '../../static/game'), SP = process.env.OUT || path.join(__dirname, 'out', 'gfx2'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.ogg': 'audio/ogg', '.webmanifest': 'application/manifest+json' };
const META = { scrap: 3000, up: {}, runs: 5, wins: 2, botClass: 'attack', seen: ['grunt'], stats: {}, trophies: {}, equip: [], title: null, tutorial: true, bestChapter: 6 };
const scenes = (process.argv[2] || 'city').split(','), MODES = (process.env.MODES || 'v1,v2').split(',');
async function newPage(b) {
  const page = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(600000); page.errs = [];
  page.on('pageerror', e => page.errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') page.errs.push(m.text().slice(0, 300)); });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(m => { localStorage.setItem('pixelquest_meta_v1', JSON.stringify(m)); localStorage.setItem('pq_gfx2', '1'); window.__forceHQ = true; let sd = 777; Math.random = () => ((sd = (sd * 1103515245 + 12345) >>> 0) / 4294967296); }, META);   // 같은 배치
  await page.goto('http://game.test/index.html?dev=1'); await page.waitForTimeout(2500);
  return page;
}
const gwait = (page, sec) => page.evaluate(async sec => { const g = window.__game, t0 = g.time, T0 = Date.now(); while (g.time - t0 < sec && Date.now() - T0 < 120000) await new Promise(r => setTimeout(r, 30)); }, sec);
// 주인공 자리 + 적 세우기 (움직이지 않게) — foes: [종류, dx, z]
const stage = (page, o) => page.evaluate(o => {
  const g = window.__game, pl = g.player; pl.maxHp = pl.hp = 99999;
  for (const z of g.stage.zones ?? []) z.trigger = 1e9; g.lock = null; for (const e of g.enemies) { e.dead = true; e.remove = true; }
  if (o.x != null) { pl.x = o.x; pl.z = o.z ?? .6; pl.y = pl.groundY = g.floorAt(pl.x, pl.z); g.camX = o.x; g.camY = pl.y; if (g.camMax != null) g.camMax = o.x; }
  if (g.bot) { g.bot.x = pl.x - 1.8; g.bot.z = 1.4; g.bot.y = g.bot.groundY = g.floorAt(g.bot.x, 1.4); }
  const out = [];
  for (const [t, dx, dz] of o.foes ?? []) { const e = g.spawnEnemy(t, 1); e.x = pl.x + dx; e.z = dz; e.y = e.groundY = g.floorAt(e.x, dz); e.cool = 99; e.think = 99; e.facing = -1; e.bsEntryDone = true; e.bsDecoyT = 1e9; out.push(e.type); }
  return out;
}, o);
const hide = page => page.addStyleTag({ content: '#banner,#labui,#labtags,#texts,#aibox{display:none!important}' });
const freeze = page => page.evaluate(() => { const g = window.__game; g.update = () => {}; g.shakeMag = 0; });
async function shots(page, name) {
  await freeze(page);
  for (const m of MODES) {
    await page.evaluate(m => { const r = window.__game.r, [k, ...off] = m.split('-'); r.v2 = k === 'v2'; r.v2Off = Object.fromEntries(off.map(g => [g, 1])); }, m);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${SP}/${name}_${m}.png` });
  }
  await page.evaluate(() => { window.__game.r.v2Off = null; });
  console.log('shot', name, page.errs.length ? page.errs.slice(0, 3) : 'ok');
}
const lab = async page => { await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(2000); await hide(page); };
const cave = async (b, x, foes, name, extra) => { const p = await newPage(b); await lab(p);
  await p.evaluate(x => { const g = window.__game; g.labCavern(); g.cavernGo(x); }, x); await p.waitForTimeout(1500);
  await stage(p, { foes }); if (extra) await extra(p);
  await gwait(p, 1.4); await shots(p, name); await p.close(); };
const S = {
  async city(b) { const p = await newPage(b);
    await p.evaluate(() => document.querySelector('[data-act="devch1"]').click()); await p.waitForTimeout(2500); await hide(p);
    await p.evaluate(() => { const g = window.__game; g.run.biomes = ['city', 'city']; g.loadStage(0); }); await p.waitForTimeout(2000);
    await stage(p, { x: 34, foes: [['grunt', 1.5, .1], ['brute', 3.0, 1.1], ['shield', 2.2, -.8], ['grunt', -2.4, 1.0], ['charger', 4.2, -.2]] });
    await gwait(p, 1.4); await shots(p, 'city'); await p.close(); },
  async gore(b) { const p = await newPage(b);
    await p.evaluate(() => document.querySelector('[data-act="devch1"]').click()); await p.waitForTimeout(2500); await hide(p);
    await p.evaluate(() => { const g = window.__game; g.run.biomes = ['city', 'city']; g.loadStage(0); }); await p.waitForTimeout(2000);
    await stage(p, { x: 20, foes: [['grunt', 1.4, .2], ['brute', 2.8, 1.1], ['grunt', 2.0, -.7], ['charger', 3.6, -.1]] });
    await p.evaluate(() => { const g = window.__game, es = g.enemies, pl = g.player;
      try { es[0].severPart('head', 1, {}); } catch (e) {} try { es[1].severPart('armF', 1, {}); } catch (e) {} try { es[2].severPart('legF', 1, {}); } catch (e) {}
      try { es[2].hp = 0; es[2].die?.({ dir: 1, pow: 20 }); } catch (e) {}
      pl.weapon = { type: 'machete', dur: 99 }; pl.facing = 1;   // 살갗·가죽·천(무광) 대 쇠 날
      for (let i = 0; i < 10; i++) { const x = pl.x + .8 + Math.random() * 2.6, z = .3 + Math.random() * 1.4 - .7; g.stains.add(x, g.floorAt(x, z), z, 1, 1, .4 + Math.random() * .8); } });
    await gwait(p, 1.6); await shots(p, 'gore'); await p.close(); },
  async factory(b) { const p = await newPage(b);
    await p.evaluate(() => document.querySelector('[data-act="devch3"]').click()); await p.waitForTimeout(4000); await hide(p);
    await stage(p, { x: 40, foes: [['cannibal', 1.6, .2], ['humanpig', 2.8, 1.2], ['skinner', 3.8, -.6]] });
    await p.evaluate(() => { const g = window.__game, es = g.enemies; try { es[1].severPart('head', 1, {}); es[1].hp = 0; es[1].die?.({ dir: 1, pow: 20 }); } catch (e) {} });
    await gwait(p, 1.4); await shots(p, 'factory'); await p.close(); },
  async club(b) { const p = await newPage(b); await lab(p);
    await p.evaluate(() => window.__game.labClub(2)); await p.waitForTimeout(800);
    const cx = await p.evaluate(() => { const c = window.__game.stage.club; const z = c.zones.find(z => z.part === 'nave'); return z?.cx ?? c.parts[0].a + 10; });
    await stage(p, { x: cx - 2, foes: [['nc_mohawk', 1.8, .2], ['nc_bob', 3.4, 1.2], ['nc_pig', 2.6, -.9]] });
    await p.evaluate(() => { const n = window.__game.stage.nightclub; n.setMood('party'); });
    await gwait(p, 1.2); await shots(p, 'club'); await p.close(); },
  async clubview(b) { const p = await newPage(b); await lab(p);   // [dofwide] 바깥 풍경 계단 (창 너머 달밤 뉴욕 — 원경 흐림)
    await p.evaluate(() => window.__game.labClub(2)); await p.waitForTimeout(800);
    const cx = await p.evaluate(() => { const c = window.__game.stage.club, q = c.parts.filter(q => q.view).pop(); return q ? (q.a + q.b) / 2 : c.parts[0].a + 10; });
    await stage(p, { x: cx, z: 1.5, foes: [['nc_mohawk', 1.6, 1.5]] });
    await gwait(p, 1.2); await shots(p, 'clubview'); await p.close(); },
  async bikepit(b) { const p = await newPage(b); await lab(p);   // [dofwide] '대공동으로' 끝 싱크홀 앞에서 내려다봄 + 뛰어드는 중
    await p.keyboard.down('Shift'); await p.keyboard.press('Equal'); await p.keyboard.up('Shift'); await p.waitForTimeout(2500);
    await p.evaluate(() => { const b = window.__game.bonus; b.car.x = b.C.holeX - 14; b.car.hp = 99; b.drumT = b.bikerT = 1e9; });
    await gwait(p, 1.5); await shots(p, 'bikepit'); await p.close(); },
  async robot(b) { const p = await newPage(b); await lab(p);
    await p.evaluate(() => window.__game.labRobotPark(1)); await p.waitForTimeout(800);
    await stage(p, { x: 54, foes: [['rp_brawler', 1.8, .2], ['rb_skull', 3.0, 1.2], ['rb_drill', 4.4, -.5], ['rb_scorpion', 6.0, .8]] });
    await gwait(p, 1.2); await shots(p, 'robot'); await p.close(); },
  cvtop: b => cave(b, 22, [['lz_warrior', 2.0, .3], ['lz_spear', 3.6, -.5]], 'cvtop'),
  cvshaft: b => cave(b, 98, [['lz_warrior', 2.0, .3]], 'cvshaft'),
  cvesc: b => cave(b, 120, [['lz_spear', 2.2, .1]], 'cvesc'),
  cvpool: b => cave(b, 166, [['lz_warrior', 2.2, .4], ['lz_guard', 3.8, -.4]], 'cvpool'),
  wet: b => cave(b, 70, [['lz_warrior', 2.2, .4], ['lz_spear', 3.6, -.6]], 'wet'),
  nest: b => cave(b, 276, [['lz_warrior', 1.8, .3], ['lz_guard', 3.4, 1.3], ['lz_spear', 4.6, -.4], ['rb_skull', -2.6, -.3]], 'nest', p => p.evaluate(async () => {
    const g = window.__game, pl = g.player, { Item } = await import('/js/props.js');
    for (let i = 0; i < 6; i++) g.items.push(new Item('scrap', null, pl.x + .6 + i * .35, 1.6 + (i % 2) * .4, { value: 1 }));
    g.items.push(new Item('weapon', 'goldaxe', pl.x - 1, 2.2)); g.items.push(new Item('weapon', 'pipe', pl.x + 2.4, 2.4)); })),
  async dragon(b) { const p = await newPage(b); await lab(p);
    await p.evaluate(() => { const g = window.__game; g.labCavern(); g.cavernGo(270); }); await p.waitForTimeout(1500);
    await stage(p, {});
    await p.evaluate(() => window.__game.labTgd(true)); await gwait(p, 4);
    await p.evaluate(() => { const g = window.__game, d = g.enemies.find(e => e.def?.tgd); if (d) { d.cool = 99; d.think = 99; } });
    await gwait(p, 1); await shots(p, 'dragon'); await p.close(); },
};
(async () => { const b = await chromium.launch();
  for (const s of scenes) { const t = Date.now(); try { await S[s](b); } catch (e) { console.log('ERR', s, e.message); } console.log(s, 'sec', ((Date.now() - t) / 1000).toFixed(0)); }
  await b.close(); })();
