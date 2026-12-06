// [cvmusic] 대공동(챕터 6) 곡: Pages 주소 구조로 열어 무기방 → End 키(대공동 시험장)에서 audio/bgm/cavern.mp3가 반복 재생되는지 (2026-12-06) + 본 게임 챕터 6 판(biomes ['cavern'])이 같은 곡으로 이어지는지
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
  await page.addInitScript(() => { try { localStorage.setItem('pq_dev', '1'); } catch {} });
  await page.addInitScript(() => { const o = HTMLMediaElement.prototype.play; window.__audios = []; HTMLMediaElement.prototype.play = function () { window.__audios.push(this); return o.call(this); }; try { localStorage.removeItem('pixelquest_mute'); localStorage.removeItem('pq_music_off'); } catch {} });
  await page.goto('http://game.test/PixelQuest/static/game/'); await page.waitForTimeout(800);
  await page.mouse.click(640, 200); await page.waitForTimeout(2000);
  const st = () => page.evaluate(() => window.__audios.map(a => ({ src: a.src.split('/').slice(-3).join('/'), paused: a.paused, t: +a.currentTime.toFixed(1), vol: +a.volume.toFixed(2), loop: a.loop })));
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.keyboard.press('End'); await page.waitForTimeout(3500);
  const s = await st(); console.log('cavern:', JSON.stringify(s));
  if (!s.some(a => /audio\/bgm\/cavern\.mp3/.test(a.src) && !a.paused && a.t > 0 && a.loop)) fails.push('cavern music not playing');
  const m = await page.evaluate(async () => { const c = await import('./js/config.js'); return [c.MUSIC.biome.cavern, c.MUSIC.tracks.cavern?.src, c.MUSIC.boss.tg_dragon, c.MUSIC.tracks[c.MUSIC.boss.tg_dragon]?.src]; });
  console.log('main-run map:', JSON.stringify(m));
  if (m[0] !== 'cavern' || m[1] !== 'audio/bgm/cavern.mp3') fails.push('MUSIC.biome.cavern mapping');
  if (m[2] !== 'boss_dragon' || m[3] !== 'audio/bgm/boss_dragon.mp3') fails.push('MUSIC.boss.tg_dragon mapping');   // [dragonmusic]
  console.log(bad.length ? 'errors ' + bad.join(' | ') : 'errors none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(bad.length || fails.length ? 1 : 0);
})();
