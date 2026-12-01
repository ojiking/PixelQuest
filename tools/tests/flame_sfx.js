// 화염 스프레이 소리 확인: 누르고 있는 동안 녹음 반복음(flame_loop, 7초, loop)이 나고, 떼면 멈춤. 전기톱 엔진 소리는 안 남. 전기톱은 예전처럼 엔진 소리
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.png': 'image/png', '.webp': 'image/webp' };
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); const page = await browser.newPage();
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); route.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.mouse.click(400, 300); await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(2500);
  await page.evaluate(() => { const g = window.__game; g.lab.count = 0; for (const e of g.enemies) { e.remove = true; e.dead = true; }
    window.__loops = []; window.__osc = 0; const st = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { if (this.loop && this.buffer?.duration > 5) window.__loops.push(+this.buffer.duration.toFixed(1)); return st.apply(this, a); };
    const os = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (...a) { if (this.type === 'sawtooth' && this.frequency.value === 85) window.__osc++; return os.apply(this, a); };
    g.player.weapon = { type: 'flamer', dur: 45 }; });
  await page.keyboard.down('KeyJ'); await page.waitForTimeout(1200);
  const during = await page.evaluate(() => ({ rec: window.__game.flameRec, loops: window.__loops.slice(), saw: window.__osc }));
  await page.keyboard.up('KeyJ'); await page.waitForTimeout(600);
  const after = await page.evaluate(() => window.__game.flameRec);
  console.log('쏘는 중:', JSON.stringify(during), '| 뗀 뒤 반복음:', after);
  if (!during.rec || !during.loops.length) fails.push('쏘는 동안 녹음 반복음이 안 남');
  if (during.saw) fails.push('화염 스프레이에 전기톱 엔진 소리가 남');
  if (after) fails.push('떼도 반복음이 안 멈춤');
  // 전기톱: 녹음 반복음(도는 소리 + 갈리는 소리 7초 loop 2개), 적에 닿으면 갈리는 소리, 합성 엔진음은 안 남
  await page.evaluate(() => { window.__osc = 0; window.__loops.length = 0; const g = window.__game, p = g.player; p.weapon = { type: 'chainsaw', dur: 70 };
    const e = g.spawnEnemy('grunt', 1); e.x = p.x + .9; e.z = p.z; e.cool = 99; e.hp = 9999; e.update = function (dt) { this.vx = this.vz = 0; this.physics(dt); this.pose(dt); }; });
  await page.keyboard.down('KeyJ'); await page.waitForTimeout(1500);
  const saw = await page.evaluate(() => ({ rec: window.__game.sawRecOn, loops: window.__loops.slice(), osc: window.__osc, grind: window.__game.sawGrindT }));
  await page.keyboard.up('KeyJ'); await page.waitForTimeout(500);
  const sawAfter = await page.evaluate(() => window.__game.sawRecOn);
  console.log('전기톱:', JSON.stringify(saw), '| 뗀 뒤:', sawAfter);
  if (!saw.rec || saw.loops.length < 2) fails.push('전기톱 녹음 반복음이 안 남');
  if (saw.osc) fails.push('녹음이 도는데 합성 엔진음도 남');
  if (!(saw.grind > 0)) fails.push('적에 닿아도 갈리는 소리가 안 남');
  if (sawAfter) fails.push('떼도 전기톱 소리가 안 멈춤');
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
