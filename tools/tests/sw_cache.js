// [webpolish] 서비스 워커 확인: 로컬 서버(localhost, ?sw=1로 강제 등록)에서 → 저장본이 생기는지 · 인터넷을 끊고 다시 열어도 타이틀이 뜨는지 · 음악 조각(Range) 요청에 206을 주는지
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..'), PORT = 8765 + Math.floor(Math.random() * 200);
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1200));
  const fails = [], browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }), page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const URL0 = `http://localhost:${PORT}/static/game/?sw=1`;
  try {
    await page.goto(URL0); await page.waitForTimeout(2500);
    await page.reload(); await page.waitForTimeout(4000);   // 두 번째부터 서비스 워커가 맡음
    const st = await page.evaluate(async () => {
      const ctl = !!navigator.serviceWorker.controller, c = await caches.open('tgd-v1'), keys = (await c.keys()).map(r => new URL(r.url).pathname);
      const rg = await fetch('audio/bgm/title.mp3', { headers: { Range: 'bytes=100-1099' } });
      const rgLen = (await rg.arrayBuffer()).byteLength;
      const au = new Audio('audio/bgm/plains.mp3'); await new Promise(r => { au.onloadedmetadata = r; au.onerror = r; setTimeout(r, 8000); });
      return { dur: Math.round(au.duration || 0), ctl, n: keys.length, music: keys.some(k => k.endsWith('title.mp3')), js: keys.some(k => k.endsWith('main.js')), rg: rg.status, rgLen, cr: rg.headers.get('content-range') };
    });
    console.log('cache:', JSON.stringify(st));
    if (!st.ctl) fails.push('no controller'); if (!(st.dur > 30)) fails.push('audio via sw: ' + st.dur); if (!st.music || !st.js) fails.push('not cached'); if (st.rg !== 206 || st.rgLen !== 1000) fails.push('range ' + st.rg + ' ' + st.rgLen);
    srv.kill(); await ctx.setOffline(true);
    await page.reload(); await page.waitForTimeout(3000);
    const off = await page.evaluate(() => ({ start: !!document.querySelector('[data-act="start"]'), bg: getComputedStyle(document.querySelector('.tbg')).backgroundImage }));
    console.log('offline:', JSON.stringify(off));
    if (!off.start) fails.push('offline title missing');
    await page.screenshot({ path: path.join(__dirname, 'out/sw_offline.png') });
  } catch (e) { fails.push(e.message); }
  if (errs.length) fails.push('errors: ' + errs.join(' | '));
  console.log(fails.length ? 'FAIL ' + fails.join(' | ') : 'ALL OK');
  srv.kill(); await browser.close(); process.exit(fails.length ? 1 : 0);
})();
