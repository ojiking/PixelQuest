// 로봇 공장 곡: Pages 주소 구조로 열어 무기방 → Home 키(로봇 공장 시험 플레이)에서 audio/bgm/robotpark.mp3가 반복 재생되는지 (2026-12-05) + 서커스 천막 보스 구역에서 audio/bgm/boss_mutant.mp3로 바뀜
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
  await page.keyboard.press('Home'); await page.waitForTimeout(3500);
  const s = await st(); console.log('robotpark:', JSON.stringify(s));
  if (!s.some(a => /audio\/bgm\/robotpark\.mp3/.test(a.src) && !a.paused && a.t > 0 && a.loop)) fails.push('robotpark music not playing');
  await page.evaluate(() => { const g = window.__game, z = g.stage.zones.find(z => z.boss); if (!z) return; g.zoneIdx = g.stage.zones.indexOf(z); const p = g.player; p.x = z.trigger + .5; p.z = 0; p.y = g.floorAt(p.x, 0); p.groundY = p.y; p.vx = p.vz = 0; });
  await page.waitForTimeout(3000);
  const b = await page.evaluate(() => [window.__game.run.boss, ...window.__audios.filter(a => !a.paused).map(a => a.src.split('/').pop() + '@' + a.currentTime.toFixed(1))]);
  console.log('boss zone:', JSON.stringify(b));
  if (!b.some(x => /^boss_mutant\.mp3/.test(x))) fails.push('mutant boss music not playing');
  console.log(bad.length ? 'errors ' + bad.join(' | ') : 'errors none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(bad.length || fails.length ? 1 : 0);
})();
