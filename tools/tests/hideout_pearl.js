// [pearlvanity] 펄리수 엔딩 뒤 아지트: 충전대 자리에 거울 앞에서 화장을 고치는 인간형 펄리수 (2026-12-06 사용자 "펄리수 엔딩을 보고나면 여기에 인간형 펄리수가 거울을 보면서 화장을 고치고 있는 모습으로")
// ① 엔딩 전(펄리수 로봇): 예전 그대로 (vanity 꺼짐, 정비 팔)  ② 펄리수 엔딩 뒤: 모델 pearl_android + vanity  ③ 전갈을 고르면 전갈
// 스크린샷 out/hideout_pearl.png(전체)·hideout_pearl_zoom.png(펄리수 근처 확대) — 고품질
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node hideout_pearl.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
(async () => {
  const browser = await chromium.launch(); const errs = [], fails = [];
  const hub = async (meta, hq, name) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', e => errs.push(e.message));
    await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
    await page.addInitScript(m => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', 1); localStorage.setItem('pixelquest_meta_v1', JSON.stringify(m)); } }, meta);
    if (hq) await page.addInitScript(() => { window.__forceHQ = true; }); else await page.addInitScript(() => { window.__flat = true; });
    await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
    await page.keyboard.press('Enter'); await page.waitForTimeout(800);
    await page.evaluate(() => { const g = window.__game; g.running = false; g.hooks.onRunEnd(); }); await page.waitForTimeout(300);
    await page.keyboard.press('Enter'); await page.waitForTimeout(hq ? 2500 : 900);
    if (name) await page.screenshot({ path: `${SP}/${name}.png` });
    return page;
  };
  const base = { scrap: 300, up: {}, runs: 3, wins: 1, botClass: 'attack', seen: ['grunt'], stats: { boss_boss: 1 }, trophies: { rookie: true }, equip: [], title: null };
  const probe = p => p.evaluate(() => { const H = window.__hideoutObj; return H ? { key: H.botKey, vanity: !!H.vanity } : null; });
  // ① 엔딩 전
  const p0 = await hub(base, false); const r0 = await probe(p0); console.log('엔딩 전:', JSON.stringify(r0));
  if (!r0 || r0.vanity || r0.key === 'pearl_android') fails.push('엔딩 전인데 인간형 펄리수가 나옴'); await p0.close();
  // ③ 전갈
  const p2 = await hub({ ...base, endings: { pearl: true }, endingSeen: true, unlocks: { scorpionMate: true }, mate: 'scorpion' }, false); const r2 = await probe(p2); console.log('전갈:', JSON.stringify(r2));
  if (!r2 || r2.vanity) fails.push('전갈을 골랐는데 거울 장면이 나옴'); await p2.close();
  // ② 펄리수 엔딩 뒤 (고품질)
  const p1 = await hub({ ...base, endings: { pearl: true }, endingSeen: true }, true, 'hideout_pearl'); const r1 = await probe(p1); console.log('펄리수 엔딩 뒤:', JSON.stringify(r1));
  if (!r1 || !r1.vanity || r1.key !== 'pearl_android') fails.push('펄리수 엔딩 뒤 거울 앞 인간형 펄리수가 아님');
  await p1.screenshot({ path: `${SP}/hideout_pearl_zoom.png`, clip: { x: 900, y: 180, width: 380, height: 380 } });
  await p1.waitForTimeout(1500); await p1.screenshot({ path: `${SP}/hideout_pearl_zoom2.png`, clip: { x: 900, y: 180, width: 380, height: 380 } });
  await p1.close();
  console.log(errs.length ? 'errors ' + errs.join(' | ') : 'errors none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(errs.length || fails.length ? 1 : 0);
})();
