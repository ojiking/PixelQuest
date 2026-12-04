// [rpdress] 뮤턴트 로봇 공장 프레임 시간: 구역마다 몇 초씩 평균 프레임(ms)·JS 그리기 시간 + 배경 짓는 시간(stage.buildMs)
//  사용: node robotpark_perf.js [hq=1] — hq=1이면 휴대폰 흉내(844x390, 배율 3) 고품질 · ROOT=다른 폴더(전/후 비교)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.ROOT || path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const arg = k => process.argv.find(a => a.startsWith(k + '='))?.slice(k.length + 1);
const HQ = arg('hq') === '1', AT = (arg('at') ?? '11,31,78,117,156,176').split(',').map(Number), SEC = +(arg('sec') ?? 3);
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(HQ ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage(); page.setDefaultTimeout(600000);
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  if (HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)] || 'application/octet-stream', body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html?dev=1'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.evaluate(() => window.__game.labRobotPark(1)); await page.waitForTimeout(1000);
  console.log('build', JSON.stringify(await page.evaluate(() => window.__game.stage.buildMs)));
  if (process.env.EXP) await page.evaluate(process.env.EXP);   // 실험: 특정 층을 빼고 재기
  await page.evaluate(() => { const g = window.__game; window.__T = { d: 0, n: 0 }; const D = g.render.bind(g); g.render = (...a) => { const t = performance.now(); const v = D(...a); window.__T.d += performance.now() - t; window.__T.n++; return v; }; });
  const rows = [];
  for (const x of AT) {
    rows.push(await page.evaluate(async ({ x, SEC }) => {
      const g = window.__game, pl = g.player; for (const z of g.stage.zones) z.trigger = 1e9; g.lock = null;
      pl.x = x - 2; pl.z = .6; pl.y = 0; pl.hp = pl.maxHp; pl.invuln = 1e9; g.camX = x - 2;
      for (const e of g.enemies) { e.dead = true; e.remove = true; }
      await new Promise(r => setTimeout(r, 600));
      window.__T = { d: 0, n: 0 };
      const ts = []; let last = performance.now(); const t0 = last;
      while (performance.now() - t0 < SEC * 1000) { await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); ts.push(n - last); last = n; }
      const avg = ts.reduce((a, b) => a + b, 0) / ts.length;
      return { x, frames: ts.length, avgMs: +avg.toFixed(1), jsRender: +(window.__T.d / window.__T.n).toFixed(2) };
    }, { x, SEC }));
    console.log(JSON.stringify(rows[rows.length - 1]));
  }
  const m = k => +(rows.reduce((a, r) => a + r[k], 0) / rows.length).toFixed(2);
  console.log('mean', JSON.stringify({ avgMs: m('avgMs'), jsRender: m('jsRender') }), 'errors', errs.length ? errs : 'none');
  await browser.close(); process.exit(errs.length ? 1 : 0);
})();
