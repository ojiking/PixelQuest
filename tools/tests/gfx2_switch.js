// [ps5vis] 그래픽 V2 스위치 확인: 같은 프레임 상태에서 V1 → V2 → V1로 그려 픽셀 비교
//  고품질(HQ=1): V1 두 번이 똑같아야 함(켰다 꺼도 예전 그대로) + V2는 달라야 함 · 가벼운 화면(기본): V1과 V2가 똑같아야 함(가벼운 화면은 바뀌지 않음)
//  + 무기방 옵션 버튼·F9 키·일시정지 메뉴 줄로 켜고 끄기
// 실행: NODE_PATH=$(npm root -g) node gfx2_switch.js   (HQ=1 고품질)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.ogg': 'audio/ogg', '.webmanifest': 'application/manifest+json' };
const META = { scrap: 3000, up: {}, runs: 5, wins: 2, botClass: 'attack', seen: ['grunt'], stats: {}, trophies: {}, equip: [], title: null, tutorial: true, bestChapter: 6 };
const HQ = !!process.env.HQ;
(async () => {
  const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(600000);
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(m => { localStorage.setItem('pixelquest_meta_v1', JSON.stringify(m)); localStorage.setItem('pq_gfx2', '0'); }, META);
  if (HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html?dev=1'); await page.waitForTimeout(2500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(3000);
  // 같은 상태에서 세 번 그리기 (한 번의 evaluate 안 — 사이에 프레임이 끼지 않음)
  const res = await page.evaluate(() => {
    const g = window.__game, r = g.r, gl = r.gl, W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    // 시간·난수를 고정 (불꽃 깜빡임·비·물결 등이 프레임마다 달라 비교가 안 되므로) — 매 그림마다 같은 값부터
    const pn = performance.now.bind(performance), mr = Math.random; let seed = 1; performance.now = () => 123456; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    g.render();   // 한 번 기록한 그리기 명령을 그대로 다시 그림 (게임 상태가 프레임마다 조금씩 흘러가므로)
    const shot = () => { seed = 1; r.recording = true; r.end(); const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    const diff = (a, b) => { let n = 0, m = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d) n++; if (d > m) m = d; } return { n, max: m }; };
    const mean = a => { let s = 0; for (let i = 0; i < a.length; i += 4) s += a[i] + a[i + 1] + a[i + 2]; return +(s / (a.length / 4) / 3).toFixed(1); };
    r.v2 = false; shot(); const a = shot(); const a0 = shot(); r.v2 = true; shot(); const c = shot(); r.v2 = false; shot(); const a2 = shot();
    performance.now = pn; Math.random = mr;
    return { software: r.software, v2Active: (r.v2 = true, r.v2Active), fail: r.v2Fail, v1v1: diff(a, a2), v1base: diff(a, a0), v1v2: diff(a, c), meanV1: mean(a), meanV2: mean(c) };
  });
  console.log(JSON.stringify(res));
  if (HQ) {   // 프레임 시간 비교 (소프트웨어 렌더러라 상대값만 의미 있음): 같은 상태를 번갈아 N번씩 그림
    const perf = await page.evaluate(() => {
      const g = window.__game, r = g.r, gl = r.gl, px = new Uint8Array(4), N = +(window.__perfN || 6), t = { v1: 0, v2: 0 };
      const one = () => { const t0 = performance.now(); g.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t0; };
      for (let i = 0; i < N; i++) { r.v2 = false; t.v1 += one(); r.v2 = true; t.v2 += one(); }
      r.v2 = false;
      return { v1ms: +(t.v1 / N).toFixed(1), v2ms: +(t.v2 / N).toFixed(1), ratio: +(t.v2 / t.v1).toFixed(3) };
    });
    console.log('perf', JSON.stringify(perf));
  }
  // 무기방 옵션 버튼 · F9 · 일시정지 메뉴
  await page.evaluate(() => { window.__game.r.v2 = false; });
  const lab0 = await page.evaluate(() => { document.querySelector('[data-lab="tab1"]')?.click(); return !!document.querySelector('[data-lab="gfx2"]'); });
  await page.evaluate(() => document.querySelector('[data-lab="gfx2"]')?.click()); await page.waitForTimeout(200);
  const afterLab = await page.evaluate(() => [window.__game.r.v2, localStorage.getItem('pq_gfx2')]);
  await page.keyboard.press('F9'); await page.waitForTimeout(200);
  const afterF9 = await page.evaluate(() => window.__game.r.v2);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const row = await page.evaluate(() => { const r = document.querySelector('.pausemenu [data-act="gfx2"]'); return r ? r.textContent : null; });
  await page.evaluate(() => document.querySelector('.pausemenu [data-act="gfx2"]')?.click()); await page.waitForTimeout(300);
  const afterPause = await page.evaluate(() => [window.__game.r.v2, document.querySelector('.pausemenu [data-act="gfx2"]')?.textContent]);
  console.log('lab button', lab0, 'after lab', afterLab, 'after F9', afterF9, 'pause row', row, 'after pause', afterPause);
  const ok = HQ ? res.v1v1.n === 0 && res.v1base.n === 0 && res.v1v2.n > 0 && !res.fail : res.v1v1.n === 0 && res.v1v2.n === 0;
  const okUI = lab0 && afterLab[0] === true && afterLab[1] === '1' && afterF9 === false && row && afterPause[0] === true;
  console.log(ok && okUI ? 'PASS' : 'FAIL', 'ERRORS:', errs.length ? errs.slice(0, 5) : 'none');
  await b.close();
})();
