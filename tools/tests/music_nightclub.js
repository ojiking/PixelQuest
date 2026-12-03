// 나이트클럽 곡: Pages 주소 구조로 열어 무기방 → O 키(나이트클럽 시험 플레이)에서 audio/bgm/nightclub.mp3가 반복 재생되는지 확인 + 꼭대기 보스 구역에서 audio/bgm/boss_queen.mp3로 바뀜 (2026-12-03)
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
  await page.keyboard.press('KeyO'); await page.waitForTimeout(3000);
  const s = await st(); console.log('nightclub:', JSON.stringify(s));
  if (!s.some(a => /audio\/bgm\/nightclub\.mp3/.test(a.src) && !a.paused && a.t > 0 && a.loop)) fails.push('nightclub music not playing');
  if (s.some(a => /factory\.mp3/.test(a.src) && !a.paused)) fails.push('factory music playing in nightclub');
  // 꼭대기 앱스 보스 구역으로 옮겨 여왕 곡으로 바뀌는지
  await page.evaluate(() => { const g = window.__game, z = g.stage.zones.find(z => z.boss); if (!z) return; g.zoneIdx = g.stage.zones.indexOf(z); const p = g.player; p.x = z.trigger + .5; p.z = 0; p.y = g.floorAt(p.x, 0); p.groundY = p.y; p.vx = p.vz = 0; });
  await page.waitForTimeout(4000);
  const b = await page.evaluate(() => [window.__game.run.boss, ...window.__audios.filter(a => !a.paused).map(a => a.src.split('/').pop())]);
  console.log('boss zone:', JSON.stringify(b));
  if (!b.includes('boss_queen.mp3')) fails.push('queen boss music not playing');
  console.log(bad.length ? 'errors ' + bad.join(' | ') : 'errors none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(bad.length || fails.length ? 1 : 0);
})();
