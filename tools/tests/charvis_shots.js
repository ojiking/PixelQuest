// [charvis] 캐릭터 하나씩 가까이 찍기 (컨셉 원화와 나란히 비교용) — 정면 3/4 · 옆 두 각도
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node charvis_shots.js
//   KEYS=hero,brute,boss  (기본: 아래 ALL)  ROOT=다른 static/game 폴더(전/후 비교)  TAG=new|old  LQ=1 가벼운 화면
// 결과: out/charvis_raw/<TAG>_<key>_<front|side>.png
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.ROOT ? path.resolve(process.env.ROOT) : path.resolve(__dirname, '../../static/game');
const SP = path.join(__dirname, 'out', 'charvis_raw'); fs.mkdirSync(SP, { recursive: true });
const TAG = process.env.TAG || 'new';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const ALL = ['hero', 'bot', 'bot_tank', 'bot_atk', 'brute', 'boss', 'cyborg', 'butcher', 'handler', 'cannibal', 'skinner', 'queen', 'grunt', 'charger', 'thrower', 'shielder', 'biker', 'ninja', 'bomber'];
const KEYS = process.env.KEYS ? process.env.KEYS.split(',') : ALL;
const SCALE = { queen: 1.6, bigpig: 1.5, bigpig_ring: 1.5, bot_tank: 1.08 };
const ANG = process.env.ANG ? process.env.ANG.split(',') : ['front', 'side'];
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); route.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  if (!process.env.LQ) await page.addInitScript(() => { window.__forceHQ = true; });
  page.setDefaultTimeout(240000);
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui,#banner,#hud,#texts,#labtags,#screen,#touch{display:none!important}' });
  for (const key of KEYS) for (const ang of ANG) {
    const info = await page.evaluate(async ({ key, ang, SCALE, ZK }) => {
      const g = window.__game, C = await import('/js/config.js'), M = await import('/js/models.js');
      try { const N = await import('/js/chars_nightclub.js'); Object.assign(C.FLEX, N.NC_FLEX); } catch (e) {}
      g.lab.count = 0;
      for (const it of g.items) it.remove = true;
      for (const a of g.actors) if (a.team === 'enemy') a.remove = true;
      const Enemy = window.__EnemyCls ??= g.spawnEnemy('grunt', 1).constructor;
      g.actors = g.actors.filter(a => a.team === 'hero');
      const p = g.player; p.weapon = null;
      let a;
      if (key === 'hero') a = p;
      else {
        a = new Enemy(g, 'grunt', 36, 0.6); g.actors.push(a);
        a.modelKey = key; a.model = M.getModel(g.r, key);
        const ek = Object.keys(C.ENEMIES).find(k => C.ENEMIES[k].model === key);
        a.scale = SCALE[key] ?? (ek ? C.ENEMIES[ek].scale : 1); a.radius = .32 * a.scale;
        a.weapon = key.startsWith('whip_') ? { type: 'nc_whip', dur: 999 } : null;
      }
      for (const b of g.actors) if (b !== a) { b.x = -80; b.update = function () {}; }
      g.enemies = g.actors.filter(b => b.team === 'enemy');
      a.x = 36; a.z = 0.6; a.y = 0; a.facing = 1; a.hp = 9999; a.mounted = false;
      const tw = ang === 'front' ? -1.0 : ang === 'back' ? 2.0 : 0.42;
      a.update = function (dt) { this.state = 'idle'; this.attack = null; this.vx = this.vz = this.vy = 0; this.invuln = 0; this.flash = 0; this.pose(dt); this.twist = tw; };
      const s = a.scale, h = (a.model.height || 1.2) * s;
      C.CAMERA.zoom = ZK / (key.startsWith("bot") ? .85 : 1) / Math.max(.75, s * (a.model.crawl ? .8 : 1), h / 2.6);
      window.__cam0 ??= { eye: [...C.CAMERA.eye], look: [...C.CAMERA.look] };
      C.CAMERA.eye = [3.2, 15.5]; C.CAMERA.look = [Math.max(.72 * s, h * .36) + .15, -0.6];
      window.__camHold = 36;
      if (!g.__origUpdate) g.__origUpdate = g.update;
      const ou = g.__origUpdate.bind(g);
      g.update = function (dt) { ou(dt); this.camX = window.__camHold; };
      return `${key} s${s} h${h.toFixed(2)}`;
    }, { key, ang, SCALE, ZK: +(process.env.ZK || 2.4) });
    await page.waitForTimeout(process.env.LQ ? 500 : 2200);
    await page.screenshot({ path: `${SP}/${TAG}_${key}_${ang}.png`, clip: { x: 520, y: 20, width: 560, height: 860 } });
    console.log(info, ang);
  }
  console.log('errors', errs.length ? errs : 'none');
  await browser.close();
})();
