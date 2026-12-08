// [ps5vis] 비주얼 비교용 고품질 스크린샷 (장면 이름을 쉼표로): NODE_PATH=$(npm root -g) node visual_shots.js title,hub,city,... (OUT=폴더, LQ=1 가벼운 화면, GFX2=1 그래픽 V2) — 아트 감사에서 만든 것 (GAMEROOT=다른 게임 폴더 — 예전 빌드와 비교할 때)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.GAMEROOT || path.resolve(__dirname, '../../static/game'), SP = process.env.OUT || path.join(__dirname, 'out', 'visual'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.ogg': 'audio/ogg', '.webmanifest': 'application/manifest+json' };
const META = { scrap: 3000, up: {}, runs: 5, wins: 2, botClass: 'attack', seen: ['grunt'], stats: {}, trophies: {}, equip: [], title: null, tutorial: true, bestChapter: 6 };
const scenes = (process.argv[2] || 'title').split(',');
const HQ = process.env.LQ ? false : true;
async function newPage(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(900000);
  page.errs = []; page.on('pageerror', e => page.errs.push(e.message + ' @ ' + (e.stack || '').split('\n')[1]));
  page.on('console', m => { if (m.type() === 'error') page.errs.push('console: ' + m.text().slice(0, 300)); });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(m => { localStorage.setItem('pixelquest_meta_v1', JSON.stringify(m)); }, META);
  if (HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  if (process.env.GFX2) await page.addInitScript(v => { localStorage.setItem('pq_gfx2', v); }, process.env.GFX2 === '0' ? '0' : '1');   // [ps5vis] GFX2=1 → 그래픽 V2로 찍기
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(2500);
  return page;
}
const gwait = (page, sec) => page.evaluate(async sec => { const g = window.__game, t0 = g.time; const T0 = Date.now(); while (g.time - t0 < sec && Date.now() - T0 < 240000) await new Promise(r => setTimeout(r, 30)); }, sec);
const snap = async (page, name) => {
  if (process.env.PAIR) {   // [ps5vis-2] PAIR=1: 게임을 멈추고 같은 프레임을 1단계(name_p1) · 2단계(name)로 찍음 ([ps5vis-3] PAIR=3: 2단계(name_p2) · 3단계(name))
    await page.evaluate(() => { const g = window.__game || window.__hub; if (window.__game) { window.__game.update = () => {}; } window.__game && (window.__game.shakeMag = 0); });
    const P3 = process.env.PAIR === '3';   // [ps5vis-3] PAIR=3: 왼쪽 = 2단계(3단계만 끔, name_p2) · 오른쪽 = 3단계
    await page.evaluate(v => { for (const r of [window.__game?.r, window.__hubR]) if (r) r.v2Phase1 = v; }, P3 ? { p3: 1 } : true); await page.waitForTimeout(700);
    await page.screenshot({ path: `${SP}/${name}${P3 ? '_p2' : '_p1'}.png` });
    await page.evaluate(() => { for (const r of [window.__game?.r, window.__hubR]) if (r) r.v2Phase1 = false; }); await page.waitForTimeout(700);
  }
  await page.screenshot({ path: `${SP}/${name}.png` }); console.log('shot', name, 'errs', page.errs.slice(0, 3)); };
// 공통: 주인공 무적, 적 몇 명 세우고 싸우게
const setupFight = (page, o) => page.evaluate(async o => {
  const g = window.__game, pl = g.player;
  pl.maxHp = pl.hp = 99999; pl.invuln = 0;
  if (o.x != null) { for (const z of g.stage.zones) z.trigger = 1e9; g.lock = null;
    for (const e of g.enemies) { e.dead = true; e.remove = true; }
    pl.x = o.x; pl.z = o.z ?? .6; pl.y = pl.groundY = g.floorAt(pl.x, pl.z); g.camX = o.x; g.camY = pl.y; if (g.camMax != null) g.camMax = o.x;
    Object.assign(g.bot, { x: o.x - 1.6, z: 1.3 }); g.bot.y = g.bot.groundY = g.floorAt(g.bot.x, 1.3); }
  for (const [t, dx, dz, frozen] of (o.foes || [])) { const e = g.spawnEnemy(t, 1); e.x = pl.x + dx; e.z = dz; e.y = e.groundY = g.floorAt(e.x, dz); if (frozen) { e.cool = 99; e.think = 99; } }
  return g.enemies.map(e => e.type);
}, o);
const godLoop = page => page.evaluate(() => { const g = window.__game; clearInterval(window.__gl); window.__gl = setInterval(() => { if (g.player) g.player.hp = g.player.maxHp; }, 50); });
const press = async (page, keys, n, gap = 180) => { for (let i = 0; i < n; i++) for (const k of keys) { await page.keyboard.press(k); await page.waitForTimeout(gap); } };
const hideLab = page => page.addStyleTag({ content: '#labui, #labtags, #banner { display: none !important; }' });

const S = {
  async title(b) { const p = await newPage(b); await page_wait(p, 1500); await snap(p, '01_title'); await p.close(); },
  async hub(b) { const p = await newPage(b);
    await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
    await p.evaluate(() => { const g = window.__game; g.running = false; g.hooks.onRunEnd(); }); await p.waitForTimeout(500);
    await p.click('.runend [data-act="hub"]'); await p.waitForTimeout(6000); await snap(p, '02_hub'); await p.close(); },
  async ch1(b) { const p = await newPage(b);
    await p.evaluate(() => document.querySelector('[data-act="devch1"]').click()); await p.waitForTimeout(3000);
    await p.addStyleTag({ content: '#banner{display:none!important}' });
    await godLoop(p);
    console.log(await setupFight(p, { x: 30, foes: [['grunt', 1.6, .3], ['brute', 3.2, 1.4], ['charger', 2.4, -.6], ['thrower', 5, 2.2], ['shield', 4.2, -1.2]] }));
    await gwait(p, 1.5); await press(p, ['KeyJ'], 4, 140); await gwait(p, .3);
    await snap(p, '03_ch1_street'); await p.close(); },

  async city(b) { const p = await newPage(b);
    await p.evaluate(() => document.querySelector('[data-act="devch1"]').click()); await p.waitForTimeout(2500);
    await p.addStyleTag({ content: '#banner{display:none!important}' });
    await p.evaluate(() => { const g = window.__game; g.run.biomes = ['city', 'city']; g.loadStage(0); }); await p.waitForTimeout(2500);
    await godLoop(p);
    console.log(await setupFight(p, { x: 14, foes: [['grunt', 1.5, .3], ['brute', 3.4, 1.4], ['charger', 2.6, -.8], ['thrower', 5.4, 2.0], ['shield', 4.6, -1.4]] }));
    await gwait(p, 1.2); await press(p, ['KeyJ'], 5, 130); await gwait(p, .2);
    await snap(p, '03_ch1_city'); await p.close(); },
  async harbor(b) { const p = await newPage(b);
    await p.evaluate(() => document.querySelector('[data-act="devch1"]').click()); await p.waitForTimeout(3000);
    await p.addStyleTag({ content: '#banner{display:none!important}' });
    await godLoop(p);
    console.log(await setupFight(p, { x: 12, foes: [['grunt', 1.5, .3], ['brute', 3.4, 1.4], ['charger', 2.6, -.8], ['thrower', 5.4, 2.0]] }));
    await gwait(p, 1.2); await press(p, ['KeyJ'], 4, 130); await gwait(p, .2);
    await snap(p, '03b_ch1_harbor'); await p.close(); },
  async factory(b) { const p = await newPage(b);
    await p.evaluate(() => document.querySelector('[data-act="devch3"]').click()); await p.waitForTimeout(4000);
    await p.addStyleTag({ content: '#banner{display:none!important}' });
    await godLoop(p);
    console.log(await setupFight(p, { x: +(process.env.FX || 40), foes: [['cannibal', 1.6, .2], ['humanpig', 2.8, 1.4], ['skinner', 3.8, -.8], ['handler', 5.2, 1.8], ['humanpig', 4.4, .4]] }));
    await gwait(p, 1.2); await press(p, ['KeyJ'], 4, 130); await gwait(p, .2);
    await snap(p, '04_ch3_factory'); await p.close(); },
  async club(b) { const p = await newPage(b);
    await p.evaluate(() => document.querySelector('[data-act="lab"]').click()); await p.waitForTimeout(1500); await hideLab(p);
    await p.evaluate(() => window.__game.labClub(2)); await p.waitForTimeout(800);
    const cx = await p.evaluate(() => { const c = window.__game.stage.club; const z = c.zones.find(z => z.part === 'nave'); return z?.cx ?? c.parts[0].a + 10; });
    await godLoop(p);
    console.log(await setupFight(p, { x: cx - 2, foes: [['nc_mohawk', 1.8, .2], ['nc_bob', 3.4, 1.4], ['nc_pig', 2.6, -1.0], ['nc_shocker', 5.0, 2.2]] }));
    await p.evaluate(() => { const n = window.__game.stage.nightclub; n.setMood('party'); n.frenzy = .3; });
    await gwait(p, 1.0); await press(p, ['KeyJ'], 4, 130); await gwait(p, .2);
    await snap(p, '05_ch4_nightclub'); await p.close(); },
  async queen(b) { const p = await newPage(b);
    await p.evaluate(() => document.querySelector('[data-act="lab"]').click()); await p.waitForTimeout(1500); await hideLab(p);
    await p.evaluate(() => window.__game.labClub(2)); await p.waitForTimeout(800);
    const cx = await p.evaluate(() => { const c = window.__game.stage.club; const z = c.zones.find(z => z.part === 'apse'); return z?.cx ?? c.parts.at(-1).a + 10; });
    await godLoop(p);
    console.log(await setupFight(p, { x: cx - 3, foes: [['queen', 4.5, .4]] }));
    await p.evaluate(() => { const n = window.__game.stage.nightclub; n.setMood('boss'); });
    await gwait(p, 3.5);
    await snap(p, '09_queen_boss'); await p.close(); },
  async robot(b) { const p = await newPage(b);
    await p.evaluate(() => document.querySelector('[data-act="lab"]').click()); await p.waitForTimeout(1500); await hideLab(p);
    await p.evaluate(() => window.__game.labRobotPark(1)); await p.waitForTimeout(800);
    await godLoop(p);
    console.log(await setupFight(p, { x: +(process.env.RX || 54), foes: [['rp_brawler', 1.8, .2], ['rb_skull', 3.2, 1.4], ['rp_brute', 4.2, -.8], ['rb_drill', 5.4, 2.0], ['rb_scorpion', 6.5, .6]] }));
    await gwait(p, 1.2); await press(p, ['KeyJ'], 4, 130); await gwait(p, .2);
    await snap(p, '06_ch5_robotpark_' + (process.env.RX || 54)); await p.close(); },
  async cavern(b) { const p = await newPage(b);
    await p.evaluate(() => document.querySelector('[data-act="lab"]').click()); await p.waitForTimeout(1500); await hideLab(p);
    await p.evaluate(x => { const g = window.__game; g.labCavern(); g.cavernGo(x); }, +(process.env.CX || 70)); await p.waitForTimeout(1500);
    await godLoop(p);
    console.log(await setupFight(p, { foes: [['lz_warrior', 2.4, .2], ['lz_guard', 4.0, 1.2], ['lz_spear', 5.4, -.6]] }));
    await gwait(p, 2.0);
    await snap(p, '07_ch6_cavern_' + (process.env.CX || 70) + (process.env.LQ ? '_lite' : '')); await p.close(); },
  async dragon(b) { const p = await newPage(b);
    await p.evaluate(() => document.querySelector('[data-act="lab"]').click()); await p.waitForTimeout(1500); await hideLab(p);
    await p.evaluate(() => { const g = window.__game; g.labCavern(); g.cavernGo(270); }); await p.waitForTimeout(1500);
    await godLoop(p);
    await p.evaluate(() => window.__game.labTgd(true)); 
    const ok = await p.evaluate(async () => { const g = window.__game, t0 = g.time; while (g.time - t0 < 30) { const d = g.enemies.find(e => e.def?.tgd && !e.dead); if (d && d.attack?.key === 'tgBreath' && d.attackPhase() === 'active') return 'breath'; await new Promise(r => setTimeout(r, 25)); } return 'timeout'; });
    console.log('dragon', ok); await gwait(p, .4);
    await snap(p, '08_dragon_boss'); await p.close(); },
  async gore(b) { const p = await newPage(b);
    await p.evaluate(() => document.querySelector('[data-act="devch1"]').click()); await p.waitForTimeout(2500);
    await p.addStyleTag({ content: '#banner{display:none!important}' });
    await p.evaluate(() => { const g = window.__game; g.run.biomes = ['city', 'city']; g.loadStage(0); }); await p.waitForTimeout(2000);
    await godLoop(p);
    await setupFight(p, { x: 20, foes: [['grunt', 1.6, .3, 1], ['brute', 3.0, 1.2, 1], ['grunt', 2.4, -.8, 1]] });
    const r = await p.evaluate(async () => { const g = window.__game, out = []; const es = g.enemies;
      try { es[0].severPart('head', 1, {}); out.push('head'); } catch (e) { out.push(e.message); }
      try { es[1].severPart('armF', 1, {}); out.push('armF'); } catch (e) { out.push(e.message); }
      try { es[2].severPart('legF', 1, {}); out.push('legF'); } catch (e) { out.push(e.message); }
      for (const e of es) { try { e.hp = 0; e.die?.({ dir: 1, pow: 30 }); } catch (x) {} }
      return out; });
    console.log('gore', r);
    await press(p, ['KeyJ'], 3, 120); await gwait(p, .9);
    await snap(p, '10_gore'); await p.close(); },
  async lineup(b) { const p = await newPage(b);
    await p.evaluate(() => document.querySelector('[data-act="lab"]').click()); await p.waitForTimeout(1500);
    await p.addStyleTag({ content: '#labui,#banner,#hud,#texts,#labtags{display:none!important}' });
    await p.evaluate(async () => { const g = window.__game, C = await import('/js/config.js');
      const Enemy = g.spawnEnemy('grunt', 1).constructor;
      for (const a of g.actors) if (a.team === 'enemy') a.remove = true;
      g.actors = g.actors.filter(a => a.team === 'hero');
      const keys = ['hero', 'grunt', 'brute', 'cannibal', 'nc_mohawk', 'rp_brute', 'rb_skull', 'lz_guard', 'lz_spear'];
      let x = 30; const list = [];
      for (const k of keys) { const a = k === 'hero' ? g.player : new Enemy(g, k, x, .6); if (k !== 'hero') g.actors.push(a);
        const w = 1.6 * Math.max(1, a.scale * .85); x += w / 2; a.x = x; a.z = .6; a.y = 0; x += w / 2; a.facing = 1; a.hp = 9999;
        a.update = function (dt) { this.state = 'idle'; this.attack = null; this.vx = this.vz = this.vy = 0; this.invuln = 0; this.flash = 0; this.pose(dt); this.twist = -.25; }; list.push(a); }
      g.bot.x = -80; g.bot.update = function () {};
      g.enemies = g.actors.filter(a => a.team === 'enemy');
      C.CAMERA.zoom = 1.15; C.CAMERA.eye = [4.5, 15.5]; C.CAMERA.look = [1.15, -0.6];
      window.__camHold = (30 + x) / 2; const ou = g.update.bind(g); g.update = function (dt) { ou(dt); this.camX = window.__camHold; }; });
    await p.waitForTimeout(4000);
    await snap(p, '11_lineup'); await p.close(); },
};
async function page_wait(p, ms) { await p.waitForTimeout(ms); }
(async () => { const b = await chromium.launch();
  for (const s of scenes) { const t = Date.now(); try { await S[s](b); } catch (e) { console.log('ERR', s, e.message); } console.log(s, 'sec', ((Date.now() - t) / 1000).toFixed(0)); }
  await b.close(); })();
