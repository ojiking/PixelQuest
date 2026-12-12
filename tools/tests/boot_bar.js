// [bootbar] 로딩 바 확인: 느린 회선(4G 흉내)으로 실제 주소 구조(/PixelQuest/static/game/)를 열어 → 바가 바로 보이고 · 점점 차고 · 타이틀이 뜨면 사라지는지, 스크린샷 out/boot_*.png
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
(async () => {
  const b = await chromium.launch(), fails = [];
  // modulepreload 목록이 지금 import와 맞는지 (새 모듈을 넣고 tools/gen_preload.py를 안 돌렸으면 실패)
  try { console.log(require('child_process').execSync('python3 ' + path.join(REPO, 'tools/gen_preload.py') + ' --check').toString().trim()); } catch (e) { fails.push('modulepreload stale — python3 tools/gen_preload.py'); }
  for (const [name, vp] of [['pc', { width: 1280, height: 720 }], ['phone', { width: 844, height: 390 }]]) {
    const page = await b.newPage({ viewport: vp }); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.route('http://game.test/**', async route => {
      let rel = decodeURIComponent(new URL(route.request().url()).pathname).slice('/PixelQuest/'.length); if (rel.endsWith('/')) rel += 'index.html';
      const f = path.join(REPO, rel); if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: '' });
      if (rel.endsWith('.js')) await new Promise(r => setTimeout(r, 25));   // 느린 회선 흉내
      route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    page.goto('http://game.test/PixelQuest/static/game/').catch(() => {});
    const seen = []; let shot = 0;
    for (let i = 0; i < 120; i++) {
      await page.waitForTimeout(100);
      const st = await page.evaluate(() => { const el = document.getElementById('boot'); return el ? { w: el.querySelector('.bf').style.width, t: el.querySelector('.bs').textContent, done: el.classList.contains('done') } : { gone: true }; }).catch(() => null);
      if (!st) continue; seen.push(st.gone ? 'gone' : st.w);
      if (!st.gone && parseFloat(st.w) > 20 && shot === 0) { await page.screenshot({ path: `${SP}/boot_${name}.png` }); shot = 1; }
      if (st.gone) break;
    }
    const ws = seen.filter(x => x !== 'gone').map(parseFloat).filter(x => !isNaN(x));
    const title = await page.evaluate(() => !!document.querySelector('[data-act="start"]'));
    console.log(name, 'bar steps:', [...new Set(ws)].join(','), '| ended:', seen[seen.length - 1], '| title:', title);
    if (!ws.length) fails.push(name + ': bar never seen'); if (seen[seen.length - 1] !== 'gone') fails.push(name + ': bar stayed'); if (!title) fails.push(name + ': no title');
    if (errs.length) fails.push(name + ' errors: ' + errs.join(' | '));
    await page.close();
  }
  console.log(fails.length ? 'FAIL ' + fails.join(' | ') : 'ALL OK'); await b.close(); process.exit(fails.length ? 1 : 0);
})();
