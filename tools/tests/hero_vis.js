// [herovis] 주인공 위치 표시 (A 발밑 고리 · B 가려지면 금빛 비침 · E 맞음 흰금 맥박) — 무기방 F7 켬/끔
// 같은 장면을 끔/켬으로 찍어 나란히 (HQ=1이면 고품질 화면). 확인: 무적 동안 몸이 사라지지 않음, 본 게임도 켜져 있음(2026-12-11 '넣자')
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node hero_vis.js   (HQ=1 node hero_vis.js)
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
  const on0 = await page.evaluate(() => window.__game.herovis);
  if (on0 !== 1) fails.push('무기방에서 주인공 표시가 켜져 있지 않음');
  // 장면: 주인공 앞(카메라 쪽)에 큰 적·옆에 졸개 둘, 주인공 뒤에 졸개 — 적은 멈춤
  await page.evaluate(() => { const g = window.__game, p = g.player;
    for (const a of g.actors) if (a.team !== 'hero') { a.dead = true; a.remove = true; }
    for (const it of g.items) it.remove = true;
    p.x = g.camX - 2; p.z = -1.6; p.facing = 1;
    const sp = (t, dx, dz) => { const e = g.spawnEnemy(t, 1); e.x = p.x + dx; e.z = p.z + dz; e.y = g.floorAt(e.x, e.z); e.vy = 0; e.grounded = true; e.entered = true; e.cool = 99; e.freeze = true; return e; };
    window.__hv = [sp('brute', .15, .75), sp('grunt', -.9, .35), sp('grunt', 1.1, -.4)];
    if (g.bot) { g.bot.x = p.x - 4; g.bot.z = -2.5; }
  });
  await page.waitForTimeout(400);
  const shot = async (name, on, inv) => {
    await page.evaluate(([on, inv]) => { const g = window.__game, p = g.player; g.herovis = on; p.invuln = inv ? 2 : 0;
      document.querySelectorAll('#labui, #labtags, #banner, .banner, #help, #hint').forEach(e => e.style.visibility = 'hidden');
      const D = [[.2, .9], [-.85, .3], [1.05, -.5]]; window.__hv.forEach((e, i) => { e.x = p.x + D[i][0]; e.z = p.z + D[i][1]; e.vx = e.vz = 0; e.cool = 99; e.facing = -1; }); p.vx = p.vz = 0; }, [on, inv]);
    await page.waitForTimeout(inv ? 120 : 300);
    const b = await page.evaluate(() => { const g = window.__game, p = g.player, v = [p.x, p.y + .9, p.z, 1], m = g.vp, c = [0, 1, 2, 3].map(i => m[i] * v[0] + m[4 + i] * v[1] + m[8 + i] * v[2] + m[12 + i]); const cv = document.querySelector('canvas').getBoundingClientRect(); return { x: cv.x + (c[0] / c[3] * .5 + .5) * cv.width, y: cv.y + (.5 - c[1] / c[3] * .5) * cv.height }; });
    const file = `${SP}/hero_vis_${name}${HQ ? '_hq' : ''}.png`;
    await page.screenshot({ path: file, clip: { x: Math.max(0, b.x - 200), y: Math.max(0, b.y - 170), width: 400, height: 300 } });
    return file;
  };
  const f0 = await shot('off', 0, 0), f1 = await shot('on', 1, 0), f2 = await shot('on_hit', 1, 1);
  // 무적 동안 숨기지 않는지: 여러 프레임에서 주인공 draw가 늘 메시를 내는지 (그리기 명령 수 비교)
  const hide = await page.evaluate(async () => { const g = window.__game, p = g.player, r = g.r; let miss = 0;
    for (const on of [0, 1]) { g.herovis = on; p.invuln = 3; let m = 0; for (let i = 0; i < 12; i++) { const n0 = r.cmds?.length ?? 0; r.recording = true; const c0 = r.cmds.length; p.draw(r); const d = r.cmds.length - c0; r.cmds.length = c0; r.recording = false; if (!d) m++; await new Promise(q => setTimeout(q, 37)); } if (on) miss = m; else window.__offMiss = m; }
    p.invuln = 0; return { onMiss: miss, offMiss: window.__offMiss }; });
  console.log('무적 중 안 그린 프레임 (끔/켬):', JSON.stringify(hide));
  if (hide.onMiss !== 0) fails.push('켬인데 무적 동안 몸이 사라짐');
  // 본 게임도 켜져 있어야 함 (2026-12-11 사용자 '넣자') — 무기방에서 꺼 놓아도 본 게임은 켬
  await page.evaluate(() => { window.__game.herovis = 0; });
  await page.reload(); await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector('[data-act="start"]')?.click());
  for (let i = 0; i < 60 && !(await page.evaluate(() => window.__game?.running && !!window.__game.run && !window.__game.run.lab)); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(300); }
  await page.waitForTimeout(500);
  const main = await page.evaluate(() => ({ on: window.__game.herovis, xray: !!window.__game.r.xray }));
  console.log('본 게임:', JSON.stringify(main));
  if (main.on !== 1 || !main.xray) fails.push('본 게임에서 주인공 표시가 꺼져 있음');
  console.log('스크린샷:', f0, f1, f2);
  console.log(errs.length ? 'errors ' + errs.join(' | ') : 'errors none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(errs.length || fails.length ? 1 : 0);
})();
