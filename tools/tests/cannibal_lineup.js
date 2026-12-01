// 육포 공장 식인종 셋(도살꾼·해체꾼·조련사)을 기존 적들 옆에 세워 고품질 스크린샷 (정면·게임 각도·옆)
// 결과: out/cann_front.png, cann_game.png, cann_side.png
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node cannibal_lineup.js   (KEYS=a,b,c 로 줄 바꾸기, Z=배율)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out');
fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const KEYS = (process.env.KEYS || 'grunt,charger,shield,cannibal,skinner,handler,brute').split(',');
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(path.join(ROOT, rel)) }); });
  await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui,#banner,#hud,#texts,#labtags{display:none!important}' });
  const setup = (o) => page.evaluate(async (o) => {
    const g = window.__game, C = await import('/js/config.js');
    g.lab.count = 0;
    for (const it of g.items) it.remove = true;
    for (const a of g.actors) if (a.team === 'enemy') a.remove = true;
    const Enemy = window.__EnemyCls ??= g.spawnEnemy('grunt', 1).constructor;
    g.actors = g.actors.filter(a => a.team === 'hero');
    const X0 = 30, list = []; let x = X0;
    for (const k of o.keys) {
      const a = new Enemy(g, k, x, 0.6); g.actors.push(a);
      const w = (o.gap ?? 1.6) * Math.max(1, a.scale * .85);
      x += w / 2; a.x = x; a.z = 0.6; a.y = 0; x += w / 2;
      a.weapon = null; a.facing = 1; a.hp = 9999;
      const tw = o.twist ?? 0;
      a.update = function (dt) { this.state = 'idle'; this.attack = null; this.vx = this.vz = this.vy = 0; this.invuln = 0; this.flash = 0; this.pose(dt); this.twist = tw; };
      list.push(a);
    }
    for (const a of g.actors) if (!list.includes(a)) { a.x = -80; a.update = function () {}; }
    g.enemies = g.actors.filter(a => a.team === 'enemy');
    C.CAMERA.zoom = o.zoom ?? 1;
    window.__cam0 ??= { eye: [...C.CAMERA.eye], look: [...C.CAMERA.look] };
    C.CAMERA.eye = o.eye ?? [...window.__cam0.eye]; C.CAMERA.look = o.look ?? [...window.__cam0.look];
    window.__camHold = (X0 + x) / 2;
    if (!g.__origUpdate) g.__origUpdate = g.update;
    const ou = g.__origUpdate.bind(g);
    g.update = function (dt) { ou(dt); this.camX = window.__camHold; };
    return list.map(a => a.modelKey + ' s' + a.scale + ' h' + (a.model.height * a.scale).toFixed(2));
  }, o);
  const shot = async (name, o) => {
    const info = await setup(o); await page.waitForTimeout(2500);
    await page.screenshot({ path: `${SP}/${name}.png` });
    console.log(name, info.join(' | '));
  };
  const Z = +(process.env.Z || 1.35), low = { eye: [3.2, 15.5], look: [1.15, -0.6] };
  await shot('cann_front', { keys: KEYS, zoom: Z, ...low, twist: -1.15 });
  await shot('cann_game', { keys: KEYS, zoom: Z, ...low, twist: 0 });
  await shot('cann_side', { keys: KEYS, zoom: Z, ...low, twist: 0.42 });
  console.log('errors', errs.length ? errs : 'none');
  await browser.close();
})();
