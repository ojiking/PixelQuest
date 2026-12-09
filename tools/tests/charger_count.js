// [chargerlim] 돌격 헬멧(charger) 수 세기 — 챕터 1·2 스테이지마다 구역 웨이브를 여러 번 뽑아 평균·최대
// 기대: 챕터 1 = 0, 챕터 2 스테이지 1 = 최대 2, 챕터 2 스테이지 2 = 예전의 약 절반
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node charger_count.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { window.__flat = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.mouse.click(400, 300); await page.click('[data-act="devch1"]'); await page.waitForTimeout(2500);
  const res = await page.evaluate(async () => {
    const { Stage, STAGE_COUNT } = await import('./js/level.js'); const C = await import('./js/config.js'); const g = window.__game;
    const out = {};
    const N = 40;
    for (const ch of [1, 2]) for (let si = 0; si < STAGE_COUNT; si++) {
      let sum = 0, max = 0, wmax = 0;
      for (let k = 0; k < N; k++) {
        g.run.chapter = ch; g.run.loop = 1; g.run.stage = si;
        g.run.introduced = new Set(); if (ch > 1) Object.keys(C.ENEMY_CURVE).forEach(t => g.run.introduced.add(t));   // 챕터 2는 이미 다 소개됨
        if (ch === 1) for (let p = 0; p < si; p++) new Stage(g, p, 'city');   // 앞 스테이지에서 소개된 적
        const st = new Stage(g, si, 'city');
        const n = st.zones.flatMap(z => z.waves.flat()).filter(t => t === 'charger').length;
        sum += n; max = Math.max(max, n); wmax = Math.max(wmax, ...st.zones.filter(z => !z.boss).map(z => z.waves.length));
      }
      out[`ch${ch} stage${si + 1}`] = { avg: +(sum / N).toFixed(2), max, wmax };
    }
    return out;
  });
  console.log(JSON.stringify(res, null, 1));
  const fails = [];
  if (res['ch1 stage1'].max || res['ch1 stage2'].max) fails.push('챕터 1에 돌격 헬멧');
  if (res['ch2 stage1'].max > 2 || res['ch2 stage1'].avg < 1) fails.push('챕터 2 스테이지 1은 1~2마리');
  if (!(res['ch2 stage2'].avg > 2 && res['ch2 stage2'].avg < 6.5)) fails.push('챕터 2 스테이지 2는 예전(약 9)의 절반쯤');
  if (Object.values(res).some(r => r.wmax > 2)) fails.push('[wavecap] 챕터 1·2 구역 웨이브가 2번 넘음');
  console.log('FAILS:', fails.length ? fails : 'none'); console.log('ERRORS:', errs.length ? errs : 'none');
  await browser.close();
})();
