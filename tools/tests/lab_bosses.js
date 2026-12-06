// [labboss] 무기방 '보스' 항목: 게임에 나오는 모든 보스전 버튼을 눌러 그 보스가 나오는지 (2026-12-06)
//  챕터 1 철거반장 · 2 사이보그 폭주왕 · 3 강철 가면 도살자(+격노) · 4 여왕(+격노) · 5 뮤턴트 두목(+외골격) · 6 트리플 골든 드래곤(+땅·격노) · 고철 짐승
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(240000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n')[1]));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { try { localStorage.clear(); localStorage.setItem('pq_lab_open', '1'); } catch {} });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  const check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg); };
  const CASES = [
    ['bossDemo', "e.type === 'boss'", '철거반장'], ['bossCyborg', "e.type === 'cyborg'", '사이보그 폭주왕'], ['bossButcher', "e.type === 'butcher'", '강철 가면 도살자'],
    ['btrage', "e.type === 'butcher'", '도살자 격노'], ['queen', "e.type === 'queen'", '여왕'], ['qnrage', "e.type === 'queen'", '여왕 격노'],
    ['rpboss', "e.type === 'rp_boss'", '뮤턴트 두목'], ['rpexo', "e.type === 'rp_boss'", '두목 외골격'],
    ['tgd', "e.type === 'tg_dragon'", '트리플 골든 드래곤'], ['tgdGround', "e.type === 'tg_dragon' && e.tg?.ph === 'ground'", '용 땅 싸움'], ['beast', "e.type === 'scrap_beast'", '고철 짐승'],
  ];
  for (const [k, cond, name] of CASES) {
    // 보스 항목에 버튼이 있나 (PC는 모든 묶음이 제목 아래 펼쳐짐)
    const inGroup = await page.evaluate(k => { const b = document.querySelector(`#labui [data-lab="${k}"]`); if (!b) return false; let n = b.previousElementSibling; while (n && !n.classList.contains('labgrp')) n = n.previousElementSibling; return n?.textContent === '보스'; }, k);
    check(inGroup, `보스 항목에 버튼: ${name} (${k})`);
    await page.evaluate(k => { document.querySelector(`#labui [data-lab="${k}"]`)?.click(); }, k);
    await page.waitForTimeout(400);
    await page.keyboard.press('Enter'); await page.waitForTimeout(200);   // 등장 소개 넘기기
    const ok = await page.evaluate(src => { const f = new Function('e', 'return (' + src + ')'); return window.__game.enemies.some(e => !e.dead && f(e)); }, cond);
    check(ok, `${name} 나옴`);
    if (k === 'btrage' || k === 'qnrage' || k === 'rpexo' || k === 'tgdGround') await page.waitForTimeout(800);
    await page.evaluate(() => { const g = window.__game; for (const a of g.actors) if (a.team !== 'hero') { a.dead = true; a.remove = true; g.releaseToken(a); } g.player.hp = g.player.maxHp; });
    await page.waitForTimeout(300);
  }
  console.log(errs.length ? '\nERRORS:\n' + errs.slice(0, 8).join('\n') : '\n오류 없음');
  console.log(fails.length ? `\nFAIL ${fails.length}: ` + fails.join(' | ') : '\nALL OK');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
