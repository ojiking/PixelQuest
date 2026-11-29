// 보너스 스테이지(캐딜락 돌진) 고품질 스크린샷 3장: 출발(운전하는 골든 드래곤) / 들이받는 순간 / 폭주족 들이받기
// out/bonus_hq_*.png. 고품질 화면(window.__forceHQ)이라 느림 — 장면마다 바로 찍음
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out');
fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(path.join(ROOT, rel)) }); });
  if (!process.env.LITE) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForFunction(() => window.__game); await page.waitForTimeout(800);
  const ev = (f, a) => page.evaluate(f, a);
  const gt = async s => { const t = await ev(() => window.__game.time); await page.waitForFunction(x => window.__game.time > x || !window.__game.running, t + s, { timeout: 600000 }); };
  const hide = () => ev(() => document.getElementById('banner').classList.add('hidden'));
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(600);
  await page.keyboard.press('Equal');
  await ev(() => { const b = window.__game.bonus; b.plan = []; b.car.hp = 99; });   // 장면마다 직접 배치
  await gt(1.2); await hide();
  await page.screenshot({ path: SP + '/bonus_hq_1_start.png' });
  await page.screenshot({ path: SP + '/bonus_hq_1_car.png', clip: { x: 180, y: 260, width: 560, height: 260 } });
  // 들이받는 순간: 차 앞에 깡패 둘 + 상자
  await ev(() => { const g = window.__game, b = g.bonus, c = b.car; g.input.down = new Set(['KeyD']); b.spawn({ kind: 'enemy', type: 'grunt', x: c.x + 6, z: c.z - .3, panic: false }); b.spawn({ kind: 'enemy', type: 'thrower', x: c.x + 7.2, z: c.z + .4, panic: false }); b.spawn({ kind: 'crate', x: c.x + 9, z: c.z }); });
  await page.waitForFunction(() => window.__game.bonus.stat.kills >= 1, null, { timeout: 600000 });
  await gt(.1); await hide();
  await page.screenshot({ path: SP + '/bonus_hq_2_ram.png' });
  // 폭주족: 결승 근처로 → 바로 앞에 붙여서 들이받음
  await ev(() => { const g = window.__game, b = g.bonus; b.car.x = g.stage.L - 152; b.car.v = 16; });
  await page.waitForFunction(() => window.__game.bonus.chase.state === 'flee', null, { timeout: 600000 });
  await ev(() => { const g = window.__game, b = g.bonus, e = b.biker; e.x = b.car.x + 4.3; e.z = b.car.z; e.road.tz = e.z; e.road.t = 9; });
  await page.waitForFunction(() => window.__game.bonus.chase.state !== 'flee', null, { timeout: 600000 });
  await gt(.06); await hide();
  await page.screenshot({ path: SP + '/bonus_hq_3_biker.png' });
  await gt(.25); await hide();
  await page.screenshot({ path: SP + '/bonus_hq_3b_biker.png' });
  console.log('errors', errs.length ? errs.join(' | ') : 'none');
  await browser.close();
})();
