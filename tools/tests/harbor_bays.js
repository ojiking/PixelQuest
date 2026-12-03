// [harbor] 얼어붙은 항구: 어떤 배치·씨앗에서도 탁 트인 만 두 곳(시작·중반)이 생기고, 그 앞에 뒤를 막는 '좁은 골목' 벽이 없는지 확인
// 사용: NODE_PATH=$(npm root -g) node harbor_bays.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(path.join(ROOT, rel)) }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  await page.keyboard.press('Enter'); await page.waitForTimeout(150); await page.keyboard.press('Enter'); await page.waitForTimeout(1000);
  let bad = 0;
  for (let i = 0; i < 12; i++) {
    const r = await page.evaluate(i => { const g = window.__game; g.run.biomes = ['snow', 'snow']; g.loadStage(i % 2); const st = g.stage;
      const bays = st.harborBays || [], walls = st.segments.filter(s => s.type === 'walls' && bays.some(b => s.a < b.x1 - 4 && s.b > b.x0 + 4));
      return { L: st.L, bays: bays.map(b => [b.x0, b.x1]), walls: walls.length, water: st.heightAt ? 1 : 0 }; }, i);
    const ok = r.bays.length === 2 && r.walls === 0 && r.bays[1][0] < r.L / 2 && r.bays[1][1] > r.L / 2;
    if (!ok) bad++;
    console.log(ok ? 'ok ' : 'BAD', JSON.stringify(r));
  }
  console.log(bad ? `FAIL ${bad}` : 'PASS', 'errors', errs.length ? errs : 'none');
  await browser.close(); })();
