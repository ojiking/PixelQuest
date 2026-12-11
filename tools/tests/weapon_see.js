// [wpsee] 바닥 무기가 시체·적에 묻혀도 크림빛 실루엣·고리가 비쳐 보이는지 — 끔/켬 같은 장면 스크린샷
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node weapon_see.js   (HQ=1이면 고품질)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff2': 'font/woff2' };
const HQ = !!process.env.HQ;
(async () => {
  const browser = await chromium.launch(); const errs = [], fails = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(hq => { window.__flat = true; if (hq) window.__forceHQ = true; }, HQ);
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(2500);
  // 장면: 무기 하나 + 그 앞(카메라 쪽)·둘레에 멈춘 적 무리 (시체 더미 대신 — 가리는 방식은 같음)
  const W = await page.evaluate(async () => { const g = window.__game, p = g.player;
    for (const a of g.actors) if (a.team !== 'hero') { a.dead = true; a.remove = true; }
    for (const it of g.items) it.remove = true;
    p.x = g.camX - 3.5; p.z = -2.5;
    const wx = g.camX + .5, wz = -1.2;
    const { Item } = await import('./js/props.js');
    const it = new Item('weapon', 'katana' in (await import('./js/config.js')).WEAPONS ? 'katana' : 'pipe', wx, wz); it.y = g.floorAt(wx, wz); g.items.push(it);
    const D = [['brute', .1, .55], ['grunt', -.45, .3], ['grunt', .5, .25], ['brute', -.2, .9], ['grunt', .35, -.25]];
    window.__ws = D.map(([t, dx, dz]) => { const e = g.spawnEnemy(t, 1); e.entered = true; e.cool = 99; e.freeze = true; return [e, dx, dz]; }); window.__wit = it;
    if (g.bot) { g.bot.x = p.x - 2; g.bot.z = -3; }
    return { x: wx, z: wz, type: it.type };
  });
  await page.waitForTimeout(500);
  const shot = async (name, on) => {
    await page.evaluate(on => { const g = window.__game; window.__WP.see.on = on;
      const it = window.__wit; for (const o of g.items) if (o !== it) o.remove = true; for (const [e, dx, dz] of window.__ws) { e.x = it.x + dx; e.z = it.z + dz; e.y = g.floorAt(e.x, e.z); e.vx = e.vz = 0; e.cool = 99; e.facing = -1; }
      document.querySelectorAll('#labui, #labtags, #banner, .banner, #help, #hint').forEach(e => e.style.visibility = 'hidden'); }, on);
    await page.waitForTimeout(300);
    const b = await page.evaluate(w => { const g = window.__game, v = [w.x, .4, w.z, 1], m = g.vp, c = [0, 1, 2, 3].map(i => m[i] * v[0] + m[4 + i] * v[1] + m[8 + i] * v[2] + m[12 + i]); const cv = document.querySelector('canvas').getBoundingClientRect(); return { x: cv.x + (c[0] / c[3] * .5 + .5) * cv.width, y: cv.y + (.5 - c[1] / c[3] * .5) * cv.height }; }, W);
    const file = `${SP}/weapon_see_${name}${HQ ? '_hq' : ''}.png`;
    await page.screenshot({ path: file, clip: { x: Math.max(0, b.x - 200), y: Math.max(0, b.y - 160), width: 400, height: 280 } });
    return file;
  };
  await page.evaluate(async () => { window.__WP = (await import('./js/config.js')).WEAPON_PICK; });
  const f0 = await shot('off', false), f1 = await shot('on', true);
  const st = await page.evaluate(() => ({ xw: !!window.__game.r.xrayW, see: window.__game.r.cmds?.some?.(c => c.k === 1 && c.see) }));
  console.log('무기:', W.type, '상태:', JSON.stringify(st));
  if (!st.xw) fails.push('무기 비쳐 보이기가 켜져 있지 않음');
  console.log('스크린샷:', f0, f1);
  console.log(errs.length ? 'errors ' + errs.join(' | ') : 'errors none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(errs.length || fails.length ? 1 : 0);
})();
