// 폭발 소리 확인: 드럼통이 터지면 사용자가 준 폭발 녹음(FILE_SFX.explode)이 나고, 거의 동시에 여러 개 터져도 하나만 남
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.png': 'image/png', '.webp': 'image/webp' };
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); const page = await browser.newPage();
  const errs = [], fails = [], wanted = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; if (rel.includes('blast/')) wanted.push(rel); const f = path.join(ROOT, rel); route.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.mouse.click(400, 300);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(2000);
  const r = await page.evaluate(async () => {
    const g = window.__game, log = []; const fs0 = g.fileSfx; g.fileSfx = (n, k) => { const ok = fs0(n, k); log.push(n + ':' + ok); return ok; };
    const starts = []; const st = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer && this.buffer.duration > 2) starts.push(+this.buffer.duration.toFixed(2)); return st.apply(this, a); };
    const p = g.player, barrel = g.props.find(o => o.kind === 'barrel');
    if (barrel) { barrel.x = p.x + 3; barrel.z = p.z; barrel.hit(g, 99, 1); } else g.explode(p.x + 3, p.z);
    await new Promise(r => setTimeout(r, 1500));
    g.explode(p.x + 4, p.z); g.explode(p.x + 4.5, p.z); g.explode(p.x + 5, p.z);   // 거의 동시에 셋
    await new Promise(r => setTimeout(r, 300));
    return { log, starts, barrel: !!barrel };
  });
  console.log('파일 요청:', [...new Set(wanted)].join(', '));
  console.log('드럼통 있음:', r.barrel, '| 호출:', r.log.join(' '), '| 실제 재생한 폭발 녹음 길이:', r.starts.join(', '));
  if (!r.log[0]?.endsWith('true')) fails.push('첫 폭발에 녹음이 안 남');
  if (r.starts.length !== 2) fails.push(`연달아 터질 때 하나만 나야 함 (재생 ${r.starts.length}번)`);
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
