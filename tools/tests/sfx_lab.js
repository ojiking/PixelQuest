// 새 효과음(시범): 무기방 '효과음' 옵션으로 켜고, 하나씩 듣기 버튼(묶음 17개)이 모두 실제로 재생되는지 + 묶음 안 변형 파일이 전부 불러와지는지 + 켠 상태로 싸우면 타격음·목소리가 나는지 (Pages 주소 구조)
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
  await page.addInitScript(() => { try { localStorage.removeItem('pixelquest_mute'); localStorage.removeItem('pq_sfx_samples'); } catch {} });
  await page.goto('http://game.test/PixelQuest/static/game/'); await page.waitForTimeout(800);
  await page.mouse.click(640, 200); await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-lab="sfxnew"]').click()); await page.waitForTimeout(200);
  await page.evaluate(() => document.querySelector('[data-lab="sfxlist"]').click()); await page.waitForTimeout(2500);
  const label = await page.evaluate(() => document.querySelector('[data-lab="sfxnew"]').textContent);
  const btns = await page.evaluate(() => [...document.querySelectorAll('[data-lab^="ps:"]')].map(b => b.dataset.lab.slice(3)));
  console.log('option:', label.trim(), '| listen buttons:', btns.length);
  if (!/새 효과음/.test(label)) fails.push('toggle did not switch on');
  if (btns.length !== 17) fails.push('expected 17 listen buttons, got ' + btns.length);
  await page.waitForTimeout(2500);
  const played = await page.evaluate(names => names.map(n => [n, window.__game.sample(n, true)]), btns);
  const notPlayed = played.filter(p => !p[1]).map(p => p[0]);
  console.log('played', played.length - notPlayed.length, '/', played.length, notPlayed.length ? 'missing ' + notPlayed : '');
  if (notPlayed.length) fails.push('not playable: ' + notPlayed.join(','));
  // 켠 상태로 실제로 때리기: 적 아픈 소리·처치 비명이 나는지 (확률이라 여러 번)
  const hits = await page.evaluate(() => { const g = window.__game, p = g.player; let n = 0; const orig = g.sample; g.sample = (k, f) => { const r = orig(k, f); if (r) n++; return r; };
    for (let i = 0; i < 6; i++) { const e = g.spawnEnemy('grunt', 1); e.x = p.x + 1; e.z = p.z; e.hp = 1; g.kill(e, { dir: 1, knock: 3 }); } g.sample = orig; return n; });
  console.log('samples during 6 kills:', hits);
  // 묶음 안의 변형 파일을 하나도 빠짐없이 실제로 불러오는지 (파일 경로 실수 확인)
  const files = await page.evaluate(async () => { const { SFX_SAMPLES } = await import('./js/config.js'); const all = Object.values(SFX_SAMPLES.sets).flatMap(s => s.files);
    const res = await Promise.all(all.map(f => fetch('audio/sfx/' + f).then(r => r.ok ? null : f).catch(() => f))); return { n: all.length, missing: res.filter(Boolean) }; });
  console.log('variant files:', files.n, files.missing.length ? 'missing ' + files.missing : 'all present');
  if (files.missing.length) fails.push('missing files ' + files.missing.join(','));
  if (hits < 1) fails.push('no voice during kills');
  if (bad.length) fails.push(bad.join(', '));
  console.log('checks:', fails.length ? 'FAIL ' + fails.join(' | ') : 'all ok');
  await page.screenshot({ path: path.join(__dirname, 'out/sfx_lab.png') });
  await browser.close();
})();
