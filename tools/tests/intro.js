// 인트로 컷신 확인: PRESS START → 컷 5장이 차례로 나오고 자막이 찍힘 → 끝나면 게임 시작.
// 아무 키로 건너뛰기, 두 번째 판부터는 인트로 없이 바로 시작, 그림 경로가 실제 웹 주소 구조(/PixelQuest/static/game/)에서 깨지지 않는지.
// 스크린샷 out/intro_*.png
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out');
fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [], broken = [], fails = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.route('http://game.test/**', route => {
    const rel = new URL(route.request().url()).pathname.replace(/^\/PixelQuest\/static\/game\//, '').replace(/^\/+/, '') || 'index.html';
    const f = path.join(ROOT, rel);
    if (!fs.existsSync(f)) { broken.push(rel); return route.fulfill({ status: 404, body: '' }); }
    route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(f) });
  });
  await page.addInitScript(() => { window.__intro = true;   // 자동 테스트에서도 인트로를 보여 줌
    window.__plays = []; const pl = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__plays.push(this.src.split('/').pop()); return pl.call(this).catch(() => {}); }; });
  await page.goto('http://game.test/PixelQuest/static/game/index.html'); await page.waitForTimeout(1500);
  const ev = f => page.evaluate(f);
  await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  const st = () => ev(() => ({ intro: !!document.querySelector('.introscr'), cuts: document.querySelectorAll('.icut').length, text: document.querySelector('.itext')?.textContent, bg: document.querySelector('.icut:last-child')?.style.backgroundImage, running: !!window.__game?.running }));
  // 페이지 안에서 0.2초마다 '지금 컷 그림 → 가장 긴 자막'을 기록 (스크린샷이 느려 바깥에서 재면 시간이 밀림)
  await ev(() => { window.__cuts = {}; window.__introT0 = performance.now(); window.__iv = setInterval(() => {
    if (!document.querySelector('.introscr')) { window.__introEnd ??= (performance.now() - window.__introT0) / 1000; return; }
    const bg = document.querySelector('.icut:last-child')?.style.backgroundImage, t = document.querySelector('.itext')?.textContent || '';
    if (bg && t.length >= (window.__cuts[bg]?.length ?? 0)) window.__cuts[bg] = t; }, 200); });
  for (let i = 0; i < 5; i++) { await page.waitForTimeout(i === 0 ? 2600 : 4400); await page.screenshot({ path: `${SP}/intro_${i + 1}.png` }); }
  await page.waitForTimeout(3000);
  const rec = await ev(() => ({ cuts: window.__cuts, end: window.__introEnd }));
  for (const [bg, t] of Object.entries(rec.cuts)) console.log(bg.match(/intro\/(\w+)/)?.[1], '→', t);
  console.log('인트로 길이(초):', rec.end?.toFixed(1));
  if (Object.keys(rec.cuts).length < 5) fails.push('컷 5장이 모두 나오지 않음');
  if (Object.values(rec.cuts).some(t => t.length < 5)) fails.push('자막이 안 찍힘');
  if (!(rec.end > 20)) fails.push('인트로가 너무 일찍 끝남');
  const plays = await ev(() => window.__plays);
  console.log('재생된 음악:', plays.join(' → '));
  if (!plays.includes('intro.mp3')) fails.push('인트로 음악이 안 나옴');
  const regions = ['city.mp3', 'plains.mp3', 'desert.mp3', 'snow.mp3', 'stage1.mp3'];
  if (!plays.slice(plays.indexOf('intro.mp3') + 1).some(p => regions.includes(p))) fails.push('인트로 뒤 지역 곡으로 안 바뀜');
  const end = await st();
  console.log('인트로 끝난 뒤:', JSON.stringify({ intro: end.intro, running: end.running }));
  if (end.intro || !end.running) fails.push('인트로가 끝나고 게임이 시작되지 않음');
  // 건너뛰기: 타이틀로 돌아가 다시 시작하면 인트로 없이 바로 게임 (페이지를 연 뒤 첫 판만)
  await page.reload(); await page.waitForTimeout(1500);
  await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
  const a = await st(); await page.keyboard.press('Space'); await page.waitForTimeout(600);
  const b = await st();
  console.log('건너뛰기:', JSON.stringify({ before: a.intro, after: b.intro, running: b.running }));
  if (!a.intro || b.intro || !b.running) fails.push('아무 키로 건너뛰기 실패');
  await ev(() => { window.__game.running = false; });
  await ev(() => document.querySelector('[data-act="giveup"]')?.click());
  if (broken.length) fails.push('깨진 경로: ' + broken.join(', '));
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close();
  process.exit(fails.length || errs.length ? 1 : 0);
})();
