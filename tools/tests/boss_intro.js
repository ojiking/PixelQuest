// 보스 등장 소개 확인: 보스가 나타나면 게임이 멈추고 일러스트 + 큰 이름, 3.2초 뒤(또는 키) 이어서. 다섯 보스 모두(철거반장·사이보그·도살자·여왕·뮤턴트 두목). 스크린샷 out/boss_intro_*.png
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.png': 'image/png', '.webp': 'image/webp' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [], fails = [], broken = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); if (!fs.existsSync(f)) broken.push(rel); route.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { try { localStorage.setItem('pq_lab_open', '0'); } catch {} });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  for (const [i, name] of [[1, '철거반장'], [2, '사이보그'], [3, '도살자'], [4, '여왕'], [5, '뮤턴트 두목']]) {
    await page.evaluate(() => { const g = window.__game; g.lab.count = 0; for (const e of g.enemies) { e.remove = true; e.dead = true; } });
    await page.keyboard.press(i === 5 ? 'Shift+KeyQ' : i === 4 ? 'KeyQ' : 'Digit0'); await page.waitForTimeout(1100);   // 4 = 여왕 (무기방 Q 키 소환) · 5 = 뮤턴트 두목 (Shift+Q)
    const s = await page.evaluate(() => ({ img: (getComputedStyle(document.querySelector('.bossintro, #screen')).backgroundImage || '') + '|' + [...document.querySelectorAll('#screen img')].map(x => x.src.split('/').pop() + ':' + x.naturalWidth).join(','), cls: document.getElementById('screen').className, name: document.querySelector('.bname')?.textContent, t: window.__game.time }));
    await page.screenshot({ path: `${SP}/boss_intro_${i}.png` });
    await page.waitForTimeout(500);
    const frozen = await page.evaluate(t => window.__game.time === t, s.t);
    console.log(`보스 ${i}:`, JSON.stringify(s), '| 멈춤:', frozen);
    if (!/bossintro/.test(s.cls) || !(s.name || '').includes(name)) fails.push(`보스 ${i} 소개 화면이 안 나옴`);
    if (!frozen) fails.push(`보스 ${i} 소개 중 게임이 안 멈춤`);
    await page.waitForTimeout(2600);
    const after = await page.evaluate(() => document.getElementById('screen').className);
    if (/bossintro/.test(after)) fails.push(`보스 ${i} 소개가 안 끝남`);
  }
  // 키로 건너뛰기
  await page.evaluate(() => { const g = window.__game; for (const e of g.enemies) { e.remove = true; e.dead = true; } });
  await page.keyboard.press('Digit0'); await page.waitForTimeout(900); await page.keyboard.press('Space'); await page.waitForTimeout(200);
  if (/bossintro/.test(await page.evaluate(() => document.getElementById('screen').className))) fails.push('키로 건너뛰기 안 됨');
  if (broken.length) fails.push('깨진 경로: ' + broken.join(','));
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
