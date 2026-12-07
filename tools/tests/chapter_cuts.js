// [chcuts] 챕터 시작 컷신 (2026-12-07 사용자 줄거리) 확인
// ① 무기방 Shift+C를 다섯 번: 챕터 2→6 컷신을 자막마다 넘기며 끝까지 — 그림이 다 뜨는지, 자막이 config CHAPTER_CUTS와 같은지, 끝나면 무기방으로
// ①-2 컷신 동안 인트로 곡 전체판(MUSIC.tracks.cuts)이 나옴
// ② Esc = 건너뛰기 (바로 무기방으로)
// 아지트 → 다음 챕터 흐름(챕터 2 컷신 → 캐딜락 보너스)은 full_run.js가 확인
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node chapter_cuts.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
(async () => {
  const browser = await chromium.launch();
  const errs = [], fails = [], missing = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); const ok = fs.existsSync(f); if (!ok) missing.push(rel); r.fulfill({ status: ok ? 200 : 404, contentType: TYPES[path.extname(rel)], body: ok ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { window.__flat = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  const ev = f => page.evaluate(f);
  const want = await ev(async () => { const C = (await import('./js/config.js')).CHAPTER_CUTS; const o = {}; for (let ch = 2; ch <= 6; ch++) o[ch] = C[ch].flatMap(c => c.lines.map(([w, t]) => w + '|' + (w ? `“${t}”` : t))); return o; });
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  for (let ch = 2; ch <= 6; ch++) {
    await page.keyboard.press('Shift+KeyC');
    const seen = [], caps = [], musics = [];
    for (let i = 0; i < 200; i++) {
      const s = await ev(() => ({ on: !!document.querySelector('.endscr'), img: document.querySelector('.endscr .icut:last-child')?.style.backgroundImage ?? '', who: document.querySelector('.endscr .iwho')?.textContent ?? '', text: document.querySelector('.endscr .itext')?.textContent ?? '', mode: window.__game.run?.lab, music: window.__musicLast }));
      if (!s.on && i > 3) break;
      if (s.music && !musics.includes(s.music)) musics.push(s.music);
      const k = s.img.match(/chapters\/(\w+)/)?.[1];
      if (k && !seen.includes(k)) { seen.push(k); await page.waitForTimeout(1300); await page.screenshot({ path: `${SP}/chcut_${k}.png` }); continue; }
      const cap = s.who + '|' + s.text;
      if (s.text.length > 1 && caps[caps.length - 1] !== cap) caps.push(cap);
      await page.keyboard.press('Space'); await page.waitForTimeout(250);   // 찍는 중 → 다 보이기 → 다음 자막
    }
    if (!musics.includes('cuts')) fails.push(`챕터 ${ch} 컷신 음악이 안 나옴: ${musics}`);
    const full = caps.filter(c => want[ch].includes(c));
    console.log(`챕터 ${ch}: 그림 ${seen.join(',')} · 자막 ${full.length}/${want[ch].length}`);
    if (full.length !== want[ch].length) fails.push(`챕터 ${ch} 자막이 다 안 나옴: ${JSON.stringify(caps)}`);
    if (!seen.length) fails.push(`챕터 ${ch} 그림이 안 뜸`);
    const back = await ev(() => ({ on: !!document.querySelector('.endscr'), lab: !!window.__game.run?.lab }));
    if (back.on || !back.lab) fails.push(`챕터 ${ch} 컷신 뒤 무기방으로 안 돌아옴`);
    await page.waitForTimeout(400);
  }
  // Esc 건너뛰기
  await page.keyboard.press('Shift+KeyC'); await page.waitForTimeout(1500);
  const on = await ev(() => !!document.querySelector('.endscr'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  const off = await ev(() => !document.querySelector('.endscr') && !!window.__game.run?.lab);
  console.log('Esc 건너뛰기:', on, off);
  if (!on || !off) fails.push('Esc 건너뛰기가 안 됨');
  const miss = missing.filter(m => /chapters\//.test(m));
  if (miss.length) fails.push('없는 그림: ' + miss.join(', '));
  console.log('ERRORS:', errs.length ? errs.join('\n') : 'none');
  console.log(fails.length ? 'FAIL ' + fails.length + '\n' + fails.join('\n') : 'PASS');
  await browser.close();
})();
