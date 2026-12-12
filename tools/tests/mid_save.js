// [midsave] 아케이드 챕터 6 중간 이어하기 (2026-12-10 사용자 "1번은 바로 반영해")
// ① 아케이드 판 챕터 6: 앞 구역을 정리하고 저장 자리를 지나면 저장(cpX) + '중간 저장' 안내
// ② 쓰러지면 'CHAPTER 6 · 이름부터 이어서' + 'CHAPTER 6 처음부터' + '처음부터 하기'
// ③ 이어서 → 아지트 → Enter = 보너스 스테이지·컷신 없이 그 자리(앞 구역 끝, 특성·기록 유지)
// ④ 'CHAPTER 6 처음부터' = 보너스 스테이지 '대공동으로'부터 · 챕터를 깨면 다음 챕터 저장(cpX 없음)
// ⑤ 개발자 챕터 선택 판은 저장 안 함
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node mid_save.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
(async () => {
  const browser = await chromium.launch(); const errs = [], fails = [];
  const check = (ok, msg, r) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg + '  ' + JSON.stringify(r ?? '')); };
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  page.setDefaultTimeout(240000);
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { window.__flat = true; });
  const ev = (f, a) => page.evaluate(f, a);
  const SAVE = () => ev(() => JSON.parse(localStorage.getItem('pq_arcade_save_v1') || 'null'));
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  // 챕터 5 클리어 저장을 만들어 둠 → 이어서 = 챕터 6 (보너스 '대공동으로'부터)
  await ev(() => localStorage.setItem('pq_arcade_save_v1', JSON.stringify({ v: 1, chapter: 6, loop: 1, perks: ['tough'], hp: 1, boss: 'rp_boss', kills: 55, severs: 0, maxCombo: 0, time: 0, banked: 0, introduced: [], seen: [], at: Date.now() })));
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  await page.keyboard.press('Enter'); await page.waitForTimeout(900);   // 타이틀 Enter = 이어서 → 아지트
  await page.keyboard.press('Enter'); await page.waitForTimeout(2500);  // 출발
  let s = await ev(() => { const g = window.__game; return { ch: g.run.chapter, bonus: g.bonus?.kind ?? null }; });
  check(s.ch === 6 && s.bonus === 'bike', '시작: 챕터 6 = 보너스 대공동으로부터', s);
  // 보너스를 건너뛰고 대공동으로
  await ev(() => { const g = window.__game; g.bonus = null; g.afterBonus(); window.__ms = []; const h = g.hooks.onMidSave; g.hooks.onMidSave = (x, n) => { window.__ms.push(x); h(x, n); }; });
  await page.waitForTimeout(500);
  // ① 앞 구역 정리 안 했으면 저장 안 함: 순간이동만 하고 zoneIdx를 되돌림
  await ev(() => { const g = window.__game; g.cavernGo(110); g.zoneIdx = 1; });
  await page.waitForTimeout(800);
  check((await ev(() => window.__ms.length)) === 0, '① 앞 구역이 남아 있으면 저장 안 함', await ev(() => window.__ms));
  await ev(() => { const g = window.__game; g.cavernGo(231); g.run.perks.add('snack'); g.run.kills = 99; });
  for (let i = 0; i < 20 && !(await ev(() => window.__ms.length)); i++) await page.waitForTimeout(200);
  const sv = await SAVE(), bn = await ev(() => document.getElementById('banner')?.textContent || '');
  check(sv?.chapter === 6 && sv.cpX === 229 && sv.perks.includes('snack') && sv.kills === 99, '① 지붕 위 저장 (cpX 229, 특성·기록)', { sv: sv && { ch: sv.chapter, cpX: sv.cpX, name: sv.cpName }, ms: await ev(() => window.__ms) });
  check(/중간 저장/.test(bn), '① 중간 저장 안내', bn);
  // ② 쓰러짐
  await ev(() => { const g = window.__game; g.player.hp = 0; g.heroDown(g.player, {}); });
  for (let i = 0; i < 30 && !(await ev(() => !!document.querySelector('.runend .rbtns'))); i++) await page.waitForTimeout(300);
  const go = await ev(() => [...document.querySelectorAll('.runend .rbtns button, .runend .rfresh button')].map(b => b.dataset.act + ':' + b.textContent.trim()));
  check(/^cont:CHAPTER 6 · 지붕 위.*부터 이어서/.test(go[0] || '') && go.some(b => /^cont0:CHAPTER 6 처음부터/.test(b)) && !go.some(b => b.startsWith('fresh:')), '② 쓰러짐 화면 버튼', go);
  await page.screenshot({ path: `${SP}/midsave_gameover.png` });
  // ③ 이어서
  await page.keyboard.press('Enter'); await page.waitForTimeout(900);
  const h = await ev(() => document.querySelector('.hcont')?.textContent || '');
  check(/CHAPTER 6 · 지붕 위/.test(h), '③ 아지트 안내에 자리 이름', h);
  await page.keyboard.press('Enter'); await page.waitForTimeout(2500);
  s = await ev(() => { const g = window.__game; return { ch: g.run.chapter, bonus: !!g.bonus, x: +g.player.x.toFixed(1), zi: g.zoneIdx, nz: g.stage.zones.length, cav: !!g.stage.cavern, snack: g.run.perks.has('snack'), kills: g.run.kills, alive: g.player.alive, mode: document.body.dataset.mode }; });
  check(s.ch === 6 && !s.bonus && s.cav && s.x >= 228 && s.zi === 9 && s.snack && s.kills === 99 && s.alive, '③ 보너스 없이 지붕 위로, 앞 구역 끝·특성 유지', s);
  await page.waitForTimeout(1500); await page.screenshot({ path: `${SP}/midsave_resume.png` });
  // 용 앞 저장 자리까지 → 덮어씀
  await ev(() => { const g = window.__game; for (const a of g.actors) if (a.team !== 'hero') { a.dead = true; a.remove = true; } g.lock = null; g.cavernGo(268); });
  for (let i = 0; i < 20 && (await SAVE())?.cpX !== 267; i++) await page.waitForTimeout(200);
  check((await SAVE())?.cpX === 267, '③ 용의 둥지 앞 저장으로 덮어씀', (await SAVE())?.cpName);
  // ④ CHAPTER 6 처음부터
  await ev(() => { const g = window.__game; g.player.hp = 0; g.heroDown(g.player, {}); });
  for (let i = 0; i < 30 && !(await ev(() => !!document.querySelector('.runend [data-act="cont0"]'))); i++) await page.waitForTimeout(300);
  await page.click('.runend [data-act="cont0"]'); await page.waitForTimeout(900);
  await page.keyboard.press('Enter'); await page.waitForTimeout(2500);
  s = await ev(() => { const g = window.__game; return { ch: g.run.chapter, bonus: g.bonus?.kind ?? null }; });
  check(s.ch === 6 && s.bonus === 'bike', '④ CHAPTER 6 처음부터 = 보너스부터', s);
  check((await SAVE())?.cpX === 267, '④ 처음부터 골라도 중간 저장은 남음 (다시 지나가면 덮어씀)', (await SAVE())?.cpX);
  // 챕터 클리어 → 다음 챕터 저장 (cpX 없음)
  await ev(() => { const g = window.__game; g.bonus = null; g.afterBonus(); g.run.endingPlayed = true; g.hooks.onStageClear(true); });   // 엔딩 컷신은 건너뜀
  for (let i = 0; i < 12 && (await SAVE())?.cpX; i++) { await page.waitForTimeout(600); await page.keyboard.press('Enter'); }
  const sv2 = await SAVE();
  check(sv2 && !sv2.cpX && (sv2.chapter === 1 && sv2.loop === 2), '④ 챕터 6을 깨면 다음 챕터 저장 (중간 저장 지움)', sv2 && { ch: sv2.chapter, loop: sv2.loop, cpX: sv2.cpX });
  // ⑤ 개발자 챕터 선택 판(run.dev)은 저장 안 함 — 같은 판에 표시만 붙여 시험
  await ev(() => localStorage.removeItem('pq_arcade_save_v1'));
  await ev(() => { const g = window.__game; g.run.dev = { chapter: 6 }; g.hooks.onMidSave(229, '지붕 위'); });   // main.js의 아케이드 판 확인(isArcade)
  await page.waitForTimeout(300);
  check(!(await SAVE()), '⑤ 개발자 챕터 선택 판은 저장 안 함', await SAVE());
  check(!errs.length, '페이지 오류 없음', errs.slice(0, 5));
  console.log(fails.length ? `FAIL ${fails.length}` : 'ALL OK');
  await browser.close(); process.exit(fails.length ? 1 : 0);
})();
