// 배경 음악: Pages 주소 구조로 열어 첫 입력 뒤 타이틀 곡이 재생되고, M 키로 꺼지고, 게임을 시작하면 타이틀 곡이 멈추고 스테이지 1 곡이 나오는지 확인
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.mp3': 'audio/mpeg' };
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });   // 실제 브라우저처럼 첫 입력 전엔 소리를 막음
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); const bad = [], fails = [];
  page.on('pageerror', e => bad.push(e.message));
  await page.route('http://game.test/**', route => { let rel = decodeURIComponent(new URL(route.request().url()).pathname);
    if (!rel.startsWith('/PixelQuest/')) { bad.push('outside ' + rel); return route.fulfill({ status: 404, body: '' }); }
    rel = rel.slice(12); if (rel.endsWith('/') || !rel) rel += 'index.html'; const f = path.join(REPO, rel);
    if (!fs.existsSync(f)) { bad.push('404 ' + rel); return route.fulfill({ status: 404, body: '' }); }
    route.fulfill({ status: 200, contentType: TYPES[path.extname(f)], body: fs.readFileSync(f) }); });
  await page.addInitScript(() => { const o = HTMLMediaElement.prototype.play; window.__audios = []; HTMLMediaElement.prototype.play = function () { window.__audios.push(this); return o.call(this); }; try { localStorage.removeItem('pixelquest_mute'); localStorage.removeItem('pq_music_off'); } catch {} });
  await page.goto('http://game.test/PixelQuest/static/game/'); await page.waitForSelector('[data-act="start"]', { timeout: 30000 }); await page.waitForTimeout(300);   // [bootbar] 로딩 바가 끝나 타이틀이 뜬 뒤
  await page.mouse.click(640, 200); await page.waitForTimeout(2000);
  const st = () => page.evaluate(() => window.__audios.map(a => ({ src: a.src.split('/').slice(-3).join('/'), paused: a.paused, t: +a.currentTime.toFixed(1), vol: +a.volume.toFixed(2), loop: a.loop })));
  const s1 = await st(); console.log('title:', JSON.stringify(s1));
  if (!s1.some(a => /audio\/bgm\/title\.mp3/.test(a.src) && !a.paused && a.t > 0 && a.loop)) fails.push('title music not playing');
  // ♪ 음악 버튼: 끄면 멈추고 다시 켜면 나옴
  await page.evaluate(() => document.querySelector('[data-act="music"]').click()); await page.waitForTimeout(300);
  const off = await st(); console.log('after ♪ off:', JSON.stringify(off), await page.evaluate(() => document.querySelector('[data-act="music"]').textContent));
  if (off.some(a => /title/.test(a.src) && !a.paused)) fails.push('♪ button did not stop music');
  await page.evaluate(() => document.querySelector('[data-act="music"]').click()); await page.waitForTimeout(500);
  const on = await st(); if (!on.some(a => /title/.test(a.src) && !a.paused)) fails.push('♪ button did not resume music');
  await page.keyboard.press('KeyM'); await page.waitForTimeout(300);
  const s2 = await st(); console.log('after M:', JSON.stringify(s2));
  if (s2.some(a => /title/.test(a.src) && !a.paused)) fails.push('M did not mute music');
  await page.keyboard.press('KeyM'); await page.waitForTimeout(500);
  await page.keyboard.press('Enter'); await page.waitForTimeout(2000);
  const s3 = await st(); console.log('in game:', JSON.stringify(s3));
  if (s3.some(a => /title/.test(a.src) && !a.paused)) fails.push('title music still playing in game');
  const want = await page.evaluate(async () => { const { MUSIC } = await import('./js/config.js'); const g = window.__game; return MUSIC.tracks[MUSIC.biome[g.run.biomes[g.run.stage]] ?? MUSIC.fallback].src; });   // 첫 스테이지 지역의 곡
  console.log('first stage music should be:', want);
  if (!s3.some(a => a.src.endsWith(want) && !a.paused && a.t > 0)) fails.push('stage music (region theme) not playing');
  if (bad.length) fails.push(bad.join(', '));
  console.log('checks:', fails.length ? 'FAIL ' + fails.join(' | ') : 'all ok');
  await browser.close();
})();
