// [propsfx] 상자·드럼통 소리: 주인공이 실제로 때려서(J) 상자 두드림 '똑딱' → 부서짐 '와지끈', 드럼통 '텅', 오토바이 '깡'이 나는지 + 소리 파형(너무 크지 않은지)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); const page = await browser.newPage();
  const errs = [], fails = []; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails.push(m); };
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); route.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { window.__flat = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.mouse.click(400, 300);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(2000);
  // 무기방: 주인공 앞에 상자·드럼통·오토바이를 하나씩 놓고 J로 때림
  const hitProp = async kind => {
    await page.evaluate(async kind => {
      const g = window.__game, { Prop } = await import('./js/props.js');
      g.__log = []; if (!g.__wrapped) { const s0 = g.sfx; g.sfx = (n, ...a) => { g.__log.push(n); return s0(n, ...a); }; g.__wrapped = true; }
      for (const o of g.props) o.broken = true;
      const p = g.player; p.facing = 1; const pr = new Prop(kind, p.x + .9, p.z, g.floorAt?.(p.x + .9, p.z) ?? 0); if (kind === 'barrel') pr.fuse = -1; g.props.push(pr); g.__pr = pr;
    }, kind);
    for (let i = 0; i < 10; i++) { await page.keyboard.press('j'); await page.waitForTimeout(260); if (await page.evaluate(() => window.__game.__pr.broken)) break; }
    return page.evaluate(() => ({ log: window.__game.__log, broken: window.__game.__pr.broken }));
  };
  const c = await hitProp('crate'); console.log('상자:', c.log.filter(n => /wood|thud/.test(n)).join(' '));
  ok(c.log.includes('woodHit'), '상자 때림 = woodHit'); ok(c.broken && c.log.includes('woodBreak'), '상자 부서짐 = woodBreak');
  const b = await hitProp('barrel'); ok(b.log.includes('drumHit'), '드럼통 때림 = drumHit (' + b.log.filter(n => n === 'drumHit').length + '번)');
  await page.waitForTimeout(2500);
  const m = await hitProp('moto'); ok(m.log.includes('clang'), '오토바이 때림 = clang');
  // 파형: 오프라인 렌더해 최대 크기 확인 (다른 타격음 'hit' 강화2와 비교)
  const lv = await page.evaluate(async () => {
    const { renderSfx } = await import('./js/sfx.js'); const peak = a => { let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); return +m.toFixed(2); };
    const out = {};
    for (const n of ['woodHit', 'woodBreak', 'drumHit']) out[n] = peak(await renderSfx([{ name: n, t: .02, k: 1 }], { set: 0, dur: .8 }));
    out.hit_ref = peak(await renderSfx([{ name: 'hit', t: .02, k: 1 }], { set: 2, dur: .8 }));
    return out;
  });
  console.log('최대 크기:', JSON.stringify(lv));
  ok(['woodHit', 'woodBreak', 'drumHit'].every(n => lv[n] > .05 && lv[n] < 1.01), '소리가 나고 찢어지지 않음');
  console.log('errors', errs.length ? errs : 'none'); console.log(fails.length ? 'FAILS ' + fails.length : 'ALL OK');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
