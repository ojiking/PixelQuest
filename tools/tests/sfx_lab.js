// 생성 효과음(사용자 반려 — 기본은 합성음): 무기방은 '끔'으로 시작, [ 키로 켜면 실제로 때리면서(J 연타) 녹음 효과음이 나는지,
// 다시 [ 키로 끄면 합성음으로 돌아가는지 + 묶음의 변형 파일이 모두 있는지 (GitHub Pages와 같은 주소 구조)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.mp3': 'audio/mpeg' };
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); const bad = [], fails = [];
  page.on('pageerror', e => bad.push(e.message));
  await page.route('http://game.test/**', route => { let rel = decodeURIComponent(new URL(route.request().url()).pathname);
    if (!rel.startsWith('/PixelQuest/')) { bad.push('outside ' + rel); return route.fulfill({ status: 404, body: '' }); }
    rel = rel.slice(12); if (rel.endsWith('/') || !rel) rel += 'index.html'; const f = path.join(REPO, rel);
    if (!fs.existsSync(f)) { bad.push('404 ' + rel); return route.fulfill({ status: 404, body: '' }); }
    route.fulfill({ status: 200, contentType: TYPES[path.extname(f)], body: fs.readFileSync(f) }); });
  await page.addInitScript(() => { try { localStorage.removeItem('pixelquest_mute'); localStorage.removeItem('pq_sfx_samples2'); } catch {} });   // 일부러 꺼 둔 상태에서 무기방 진입 → 켜져야 함
  await page.goto('http://game.test/PixelQuest/static/game/'); await page.waitForTimeout(800);
  await page.mouse.click(640, 200); await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(3000);
  const label = () => page.evaluate(() => document.querySelector('[data-lab="sfxnew"]').textContent.trim());
  const l1 = await label(); console.log('on entering lab:', l1);
  if (!/끔/.test(l1)) fails.push('lab should start with generated sfx off');
  await page.keyboard.press('BracketLeft'); await page.waitForTimeout(2500);
  if (!/켬/.test(await label())) fails.push('[ did not switch on');
  // 실제로 싸우기: 깡패를 앞에 세우고 J 연타 → 녹음 효과음이 몇 번 났는지 셈
  const gt = async s => { const t = await page.evaluate(() => window.__game.time); await page.waitForFunction(x => window.__game.time > x, t + s, { timeout: 120000 }); };
  await page.evaluate(() => { const g = window.__game, p = g.player; window.__sn = {}; const orig = g.sample; g.sample = (k, f, v) => { const r = orig(k, f, v); if (r) window.__sn[k] = (window.__sn[k] || 0) + 1; return r; };
    for (const e of g.enemies) { e.remove = true; e.dead = true; } p.weapon = null; p.facing = 1; });
  for (let round = 0; round < 3; round++) {
    await page.evaluate(() => { const g = window.__game, p = g.player; const e = g.spawnEnemy('grunt', 1); e.x = p.x + 1.0; e.z = p.z; e.cool = 99; e.think = 99; e.weapon = null; e.hp = 60; });
    for (let i = 0; i < 12; i++) { await page.keyboard.down('KeyJ'); await page.waitForTimeout(40); await page.keyboard.up('KeyJ'); await gt(.12); }
  }
  const sn = await page.evaluate(() => window.__sn); console.log('recorded sfx while fighting:', JSON.stringify(sn));
  const hitN = (sn.hitLight || 0) + (sn.hitHeavy || 0) + (sn.hitBlunt || 0) + (sn.hitBlade || 0);
  if (hitN < 3) fails.push('few recorded hit sounds while fighting (' + hitN + ')');
  await page.keyboard.press('BracketLeft'); await page.waitForTimeout(200);
  const l2 = await label(); console.log('after [ :', l2);
  if (!/끔/.test(l2)) fails.push('[ did not switch off');
  const files = await page.evaluate(async () => { const { SFX_SAMPLES } = await import('./js/config.js'); const all = Object.values(SFX_SAMPLES.sets).flatMap(s => s.files);
    const res = await Promise.all(all.map(f => fetch('audio/sfx/' + f).then(r => r.ok ? null : f).catch(() => f))); return { n: all.length, missing: res.filter(Boolean) }; });
  console.log('variant files:', files.n, files.missing.length ? 'missing ' + files.missing : 'all present');
  if (files.missing.length) fails.push('missing files');
  if (bad.length) fails.push(bad.join(', '));
  await page.screenshot({ path: path.join(__dirname, 'out/sfx_lab.png') });
  console.log('checks:', fails.length ? 'FAIL ' + fails.join(' | ') : 'all ok');
  await browser.close();
})();
