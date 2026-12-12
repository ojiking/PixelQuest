// [menunav] 콘솔식 메뉴 이동 — 아지트·아지트 창·특성 고르기 (2026-12-12 사용자 "화살표로도 메뉴를 이동할 수 있게(일반적인 콘솔게임처럼)" · "선택 버튼과 취소 버튼도")
// ① 아지트: 처음 고른 버튼 = 출동, 방향키로 옮겨짐, J = 선택(창 열림), K = 뒤로(창 닫힘 → 연 버튼에 그대로), 창 안 방향키
// ② 특성 고르기: 첫 카드 고름, → 로 옮김, 막 뜬 직후 J는 무시(연타 실수 막기), 잠시 뒤 J = 그 카드 선택
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node menu_keys.js  (스크린샷 out/menu_keys_*.png)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
(async () => {
  const browser = await chromium.launch(); const errs = [], fails = [];
  const check = (ok, msg, r) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg + '  ' + JSON.stringify(r ?? '')); };
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(120000);
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, body: fs.existsSync(f) ? fs.readFileSync(f) : '', contentType: TYPES[path.extname(f)] || 'application/octet-stream' }); });
  const meta = { scrap: 5000, up: {}, runs: 5, wins: 3, bestChapter: 3, botClass: 'attack', seen: ['grunt'], stats: {}, trophies: {}, equip: [], title: null, tutorial: true };
  await page.addInitScript(m => { window.__flat = true; window.__chapterCuts = false; if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', 1); localStorage.setItem('pixelquest_meta_v1', JSON.stringify(m)); } }, meta);
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  await page.keyboard.press('Enter'); await page.waitForTimeout(1000);
  await page.evaluate(() => { const g = window.__game; g.running = false; g.hooks.onRunEnd(); }); await page.waitForTimeout(600);
  await page.click('[data-act="hub"]'); await page.waitForTimeout(900);
  const sel = () => page.evaluate(() => { const e = document.querySelector('.kbsel'); return e ? (e.dataset.open || e.dataset.act || e.dataset.perk || e.dataset.up || e.textContent.trim().slice(0, 20)) : null; });
  const s0 = await sel();
  check(s0 === 'start' || s0 === 'cont', '① 아지트 처음 고른 버튼 = 출동', s0);
  await page.screenshot({ path: `${SP}/menu_keys_hub.png` });
  const seen = new Set([s0]);
  for (const k of ['ArrowUp', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'ArrowDown']) { await page.keyboard.press(k); await page.waitForTimeout(80); seen.add(await sel()); }
  check(seen.size >= 3 && [...seen].some(v => ['hero', 'bot', 'diff', 'trophy'].includes(v)), '① 방향키로 정비소 버튼들 사이를 옮김', [...seen]);
  // 주인공 단련 버튼까지 가서 J
  let tries = 0; while ((await sel()) !== 'hero' && tries++ < 12) { await page.keyboard.press(tries % 3 ? 'ArrowLeft' : 'ArrowUp'); await page.waitForTimeout(60); }
  const onHero = (await sel()) === 'hero';
  await page.keyboard.press('KeyJ'); await page.waitForTimeout(400);
  const p1 = await page.evaluate(() => ({ panel: document.querySelector('#screen, .overlay')?.dataset.panel, sel: !!document.querySelector('.overlay .kbsel') }));
  check(onHero && p1.panel === 'hero' && p1.sel, '① J = 선택 → 주인공 단련 창이 열리고 창 안 버튼이 골라짐', { onHero, ...p1 });
  const before = await sel(); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(100); const after = await sel();
  check(before !== after, '① 창 안에서도 방향키로 옮김', { before, after });
  await page.screenshot({ path: `${SP}/menu_keys_panel.png` });
  await page.keyboard.press('KeyK'); await page.waitForTimeout(400);
  const p2 = await page.evaluate(() => ({ panel: document.querySelector('.overlay')?.dataset.panel || '' }));
  check(!p2.panel && (await sel()) === 'hero', '① K = 뒤로 → 창이 닫히고 연 버튼(주인공 단련)에 그대로', { ...p2, sel: await sel() });
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  check((await page.evaluate(() => document.querySelector('#hubui:not(.hidden)') !== null)), '① 창이 없을 때 뒤로는 아무 일 없음(아지트 그대로)');
  // ② 특성 고르기: 아지트에서 출동 → 판 시작 → 중간 특성 화면
  await page.keyboard.press('Escape');
  tries = 0; while ((await sel()) !== 'start' && (await sel()) !== 'cont' && tries++ < 30) { await page.keyboard.press(tries % 2 ? 'ArrowDown' : 'ArrowRight'); await page.waitForTimeout(60); }
  await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
  const running = await page.evaluate(() => !!window.__game.running || !!window.__game.run && !document.querySelector('#hubui:not(.hidden)'));
  check(running, '① 출동에서 Enter → 판 시작', running);
  await page.evaluate(() => window.__game.hooks.onMidPerk()); await page.waitForTimeout(100);
  const k0 = await page.evaluate(() => ({ n: document.querySelectorAll('.perk').length, sel: document.querySelector('.perk.kbsel')?.dataset.perk, perks: window.__game.run.perks.size }));
  await page.keyboard.press('KeyJ'); await page.waitForTimeout(100);   // 막 뜬 직후 — 무시돼야 함
  const k1 = await page.evaluate(() => ({ still: !!document.querySelector('.perk'), perks: window.__game.run.perks.size }));
  check(k0.n === 3 && k0.sel === '0' && k1.still && k1.perks === k0.perks, '② 특성 화면: 첫 카드 고름, 막 뜬 직후 J는 무시(연타 실수 막기)', { k0, k1 });
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(100);
  const s2 = await page.evaluate(() => document.querySelector('.perk.kbsel')?.dataset.perk);
  await page.screenshot({ path: `${SP}/menu_keys_perk.png` });
  const want = await page.evaluate(() => null);
  await page.waitForTimeout(700);
  const pid = await page.evaluate(() => [...document.querySelectorAll('.perk')][1]?.querySelector('.pn')?.textContent);
  await page.keyboard.press('KeyJ'); await page.waitForTimeout(300);
  const k2 = await page.evaluate(() => ({ screen: !!document.querySelector('.perk'), perks: window.__game.run.perks.size, running: window.__game.running }));
  check(s2 === '1' && !k2.screen && k2.perks === k0.perks + 1, '② → 로 둘째 카드, J = 그 카드 선택 → 그 자리에서 이어서', { s2, pid, k2 });
  // ③ 1·2·3은 그대로
  await page.evaluate(() => window.__game.hooks.onMidPerk()); await page.waitForTimeout(800);
  await page.keyboard.press('Digit3'); await page.waitForTimeout(200);
  const k3 = await page.evaluate(() => ({ screen: !!document.querySelector('.perk'), perks: window.__game.run.perks.size }));
  check(!k3.screen && k3.perks === k0.perks + 2, '③ 숫자 1·2·3 고르기도 그대로', k3);
  check(!errs.length, '페이지 오류 없음', errs.slice(0, 3));
  await browser.close();
  console.log(fails.length ? `FAIL ${fails.length}` : 'ALL OK'); process.exit(fails.length ? 1 : 0);
})();
