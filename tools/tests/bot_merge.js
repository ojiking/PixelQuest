// [botmerge] 펄리수 공격형·방패형 통합 (2026-12-12 사용자 "펄리수는 공격형 방어형을 따로 나눌 필요가 없어" · "동료 업그레이드가 맞는 표현")
// ① 동료 업그레이드 창: 형태 고르기 없음, 예전 두 형태 업그레이드 8개가 한 목록, 제목 '동료 업그레이드'
// ② 능력치: 바탕 = 예전 공격형, 예전 방패형 업그레이드(t_hp·t_guard·t_bash·t_taunt)도 붙음 — 예전에 방패형이던 저장도 그대로 씀
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node bot_merge.js  (스크린샷 out/bot_merge.png)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
(async () => {
  const browser = await chromium.launch(); const errs = [], fails = [];
  const check = (ok, msg, r) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg + '  ' + JSON.stringify(r ?? '')); };
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, body: fs.existsSync(f) ? fs.readFileSync(f) : '', contentType: TYPES[path.extname(f)] || 'application/octet-stream' }); });
  const meta = { scrap: 1354, up: { b_ai: 2, b_rescue: 1, a_pow: 5, a_speed: 3, a_spin: 1, a_blade: 1, t_hp: 2, t_guard: 1, t_bash: 1 }, runs: 9, wins: 5, bestChapter: 5, botClass: 'tank', seen: ['grunt'], stats: {}, trophies: {}, equip: [], title: null, tutorial: true, unlocks: { scorpionMate: true }, mate: 'pearl' };
  await page.addInitScript(m => { window.__flat = true; window.__chapterCuts = false; if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', 1); localStorage.setItem('pixelquest_meta_v1', JSON.stringify(m)); } }, meta);
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  await page.keyboard.press('Enter'); await page.waitForTimeout(1000);
  const st = await page.evaluate(() => { const b = window.__game.bot.stats; return { hp: b.maxHp, pow: +b.power.toFixed(3), spd: +b.speedMul.toFixed(2), model: b.model, spin: b.spin, blade: b.blade, bash: b.bash, dmg: +b.dmgTaken.toFixed(2), name: document.getElementById('bot-name')?.textContent }; });
  check(st.hp === 130 && st.pow === 2.275 && st.spd === 1.3 && st.model === 'bot_atk' && st.spin && st.blade && st.bash && st.dmg === .88 && !/공격형|방패형/.test(st.name), '② 바탕 공격형 + 두 형태 업그레이드 모두 (예전 방패형 저장도)', st);
  await page.evaluate(() => { const g = window.__game; g.running = false; g.hooks.onRunEnd(); }); await page.waitForTimeout(600);
  await page.click('[data-act="hub"]'); await page.waitForTimeout(900);
  const btn = await page.evaluate(() => document.querySelector('[data-open="bot"]').textContent.trim());
  await page.click('[data-open="bot"]'); await page.waitForTimeout(500);
  const p = await page.evaluate(() => ({ cols: document.querySelectorAll('.matecols > .matecol').length, left: document.querySelector('.matecol .matehead b')?.textContent, title: document.querySelector('.hub-bot h1')?.textContent, cls: document.querySelectorAll('[data-cls]').length, mate: document.querySelectorAll('[data-mate]').length, ups: [...document.querySelectorAll('.hub-bot [data-buy], .hub-bot .ucard')].length, ids: ['a_pow', 'a_speed', 'a_spin', 'a_blade', 't_hp', 't_taunt', 't_bash', 't_guard'].filter(id => document.querySelector(`.hub-bot [data-buy="${id}"]`) || [...document.querySelectorAll('.hub-bot .ucard')].some(c => c.outerHTML.includes(id))) }));
  check(btn === '동료 업그레이드' && /^동료 업그레이드/.test(p.title) && p.cls === 0 && p.mate === 2 && p.ids.length === 8 && p.cols === 2, '① 버튼·제목 = 동료 업그레이드, 형태 고르기 없음, 동료 고르기는 그대로', { btn, ...p });
  await page.screenshot({ path: `${SP}/bot_merge.png` });
  // ③ 전갈을 아직 못 얻었으면: 오른쪽 단 = '조건 만족 시 해금' (고를 수 없음)
  await page.evaluate(() => { const m = JSON.parse(localStorage.getItem('pixelquest_meta_v1')); delete m.unlocks.scorpionMate; localStorage.setItem('pixelquest_meta_v1', JSON.stringify(m)); });
  await page.reload(); await page.waitForTimeout(1200);
  await page.keyboard.press('Enter'); await page.waitForTimeout(1000);
  await page.evaluate(() => { const g = window.__game; g.running = false; g.hooks.onRunEnd(); }); await page.waitForTimeout(600);
  await page.click('[data-act="hub"]'); await page.waitForTimeout(900);
  await page.click('[data-open="bot"]'); await page.waitForTimeout(500);
  const q = await page.evaluate(() => ({ lock: document.querySelector('.matecol.off .locked')?.textContent, mate: document.querySelectorAll('[data-mate]').length }));
  check(/조건 만족 시 해금/.test(q.lock || '') && q.mate === 0, '③ 전갈 전: 오른쪽 단 = 조건 만족 시 해금, 고르기 버튼 없음', q);
  await page.screenshot({ path: `${SP}/bot_merge_locked.png` });
  check(!errs.length, '페이지 오류 없음', errs.slice(0, 3));
  await browser.close();
  console.log(fails.length ? `FAIL ${fails.length}` : 'ALL OK'); process.exit(fails.length ? 1 : 0);
})();
