// [a3official] 알파3 공식 적용 — 저장 자리 옮기기 확인
// ① 시험하던 알파3 저장(_a3)이 예전 저장보다 많이 했으면 → 원래 자리로, 예전은 _pre_a3로 · 판 저장도 더 최근 쪽
// ② 예전 저장이 더 많이 했으면 → 그대로, 알파3 쪽은 _a3_pre_a3로 · ③ 한 번만 (다시 열어도 안 옮김) · ④ 기본 켬
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node a3_migrate.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
(async () => {
  const browser = await chromium.launch(); const fails = [];
  const check = (ok, msg, r) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg + '  ' + JSON.stringify(r ?? '')); };
  const run = async (init) => {
    const ctx = await browser.newContext(); const page = await ctx.newPage();
    await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, body: fs.existsSync(f) ? fs.readFileSync(f) : '', contentType: TYPES[path.extname(f)] || 'application/octet-stream' }); });
    await page.goto('http://game.test/index.html?blank'); await page.evaluate(init); await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
    const read = () => page.evaluate(async () => { const c = await import('./js/config.js'); const g = k => JSON.parse(localStorage.getItem(k) || 'null'); return { on: c.ALPHA3_ON, v1: g('pixelquest_meta_v1')?.runs, pre: g('pixelquest_meta_v1_pre_a3')?.runs, a3pre: g('pixelquest_meta_a3_pre_a3')?.runs, save: g('pq_arcade_save_v1')?.chapter, flag: localStorage.getItem('pq_a3_official'), scrap: window.__game && document.querySelector('#hubui') ? null : null }; });
    return { page, ctx, read };
  };
  const M = (runs) => JSON.stringify({ scrap: runs * 10, up: {}, runs, wins: 1, bestChapter: 2, seen: [], stats: {}, trophies: {}, equip: [], title: null, tutorial: true });
  let t = await run(`localStorage.clear(); localStorage.setItem('pixelquest_meta_v1', '${M(3)}'); localStorage.setItem('pixelquest_meta_a3', '${M(9)}'); localStorage.setItem('pq_arcade_save_v1', '{"chapter":2,"loop":1,"at":100}'); localStorage.setItem('pq_arcade_save_a3', '{"chapter":4,"loop":1,"at":200}');`);
  let r = await t.read();
  check(r.on && r.v1 === 9 && r.pre === 3 && r.save === 4 && r.flag === '1', '① 알파3 쪽을 더 했으면 원래 자리로, 예전은 _pre_a3 · 판 저장 더 최근 쪽 · 기본 켬', r);
  await t.page.evaluate(() => localStorage.setItem('pixelquest_meta_a3', JSON.stringify({ runs: 50 }))); await t.page.reload(); await t.page.waitForTimeout(1200);
  r = await t.read(); check(r.v1 === 9, '③ 한 번만 옮김 (다시 열어도 그대로)', r); await t.ctx.close();
  t = await run(`localStorage.clear(); localStorage.setItem('pixelquest_meta_v1', '${M(12)}'); localStorage.setItem('pixelquest_meta_a3', '${M(4)}');`);
  r = await t.read(); check(r.v1 === 12 && r.a3pre === 4, '② 예전 쪽을 더 했으면 그대로, 알파3 쪽은 _a3_pre_a3로', r); await t.ctx.close();
  t = await run(`localStorage.clear(); localStorage.setItem('pixelquest_meta_v1', '${M(7)}');`);
  r = await t.read(); check(r.on && r.v1 === 7, '④ 알파3 저장이 없던 보통 사람: 기록 그대로 + 알파3 켬', r); await t.ctx.close();
  await browser.close();
  console.log(fails.length ? `FAIL ${fails.length}` : 'ALL OK'); process.exit(fails.length ? 1 : 0);
})();
