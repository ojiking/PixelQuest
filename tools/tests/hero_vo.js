// [herovo] 주인공 죽음 비명 · 'GO GO GO' 외침 (2026-12-11)
// ① 후보 파일 14개(비명 7·GO 7)가 모두 열리고 소리로 풀림 ② GO ▶ 표시가 새로 뜰 때 'gogo' 한 번(켜져 있는 동안 반복 안 함)
// ③ 쓰러지면 'death', 낭떠러지 추락사도 'death' ④ 무기방 소리 탭 버튼: 기본(비명 5번·GO 9번)에서 다음 번호로 … → 끔 → 무작위, 저장 pq_vo3_death
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node hero_vo.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff2': 'font/woff2' };
(async () => {
  const browser = await chromium.launch(); const errs = [], fails = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { window.__flat = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  // ① 파일
  const files = await page.evaluate(async () => { const out = []; const ac = new AudioContext();
    for (const [k, n] of [['death', 7], ['gogo', 13]]) for (let i = 1; i <= n; i++) { const f = `audio/sfx/kiai/barrett_${k}_${i}.wav`;
      try { const r = await fetch(f); const b = await ac.decodeAudioData(await r.arrayBuffer()); out.push([f, r.status, +b.duration.toFixed(2)]); } catch (e) { out.push([f, 'ERR ' + e.message]); } }
    return out; });
  console.log('파일:', files.map(x => `${x[0].split('/').pop()} ${x[2] ?? x[1]}s`).join(', '));
  if (files.some(x => x[1] !== 200 || !(x[2] > .7))) fails.push('후보 파일이 없거나 풀리지 않음');
  // 본 게임 시작
  await page.evaluate(() => document.querySelector('[data-act="start"]')?.click());
  for (let i = 0; i < 60 && !(await page.evaluate(() => window.__game?.running && !!window.__game.run && !window.__game.run.lab)); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(300); }
  await page.waitForTimeout(600);
  const r = await page.evaluate(async () => { const g = window.__game, log = [], wait = ms => new Promise(r => setTimeout(r, ms));
    const orig = g.heroVo; g.heroVo = (k, v) => { log.push(k); return orig?.(k, v); };
    g.goT = 2.5; await wait(400); g.goT = Math.max(g.goT, 1); await wait(400); const go1 = log.filter(k => k === 'gogo').length;
    g.goT = 0; await wait(200); g.goT = 2.5; await wait(300); const go2 = log.filter(k => k === 'gogo').length;
    g.stats.bot.rescue = 0; g.god = false; g.heroDown(g.player, { dir: 1 }); const d1 = log.filter(k => k === 'death').length;
    return { go1, go2, d1, log }; });
  console.log('본 게임:', JSON.stringify(r));
  if (r.go1 !== 1) fails.push('GO 표시가 뜰 때 외침이 한 번이 아님');
  if (r.go2 !== 2) fails.push('GO 표시가 다시 뜰 때 외침이 없음');
  if (r.d1 !== 1) fails.push('쓰러질 때 비명이 없음');
  // 낭떠러지 추락사
  await page.reload(); await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector('[data-act="start"]')?.click());
  for (let i = 0; i < 60 && !(await page.evaluate(() => window.__game?.running && !!window.__game.run && !window.__game.run.lab)); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(300); }
  const f = await page.evaluate(() => { const g = window.__game, log = []; g.heroVo = k => { log.push(k); return true; }; g.stats.bot.rescue = 0; g.god = false; g.stats.player.fx?.delete?.('parachute'); g.fallOut(g.player); return log; });
  console.log('추락:', JSON.stringify(f));
  if (!f.includes('death')) fails.push('낭떠러지 추락사에 비명이 없음');
  // ④ 무기방 버튼
  await page.reload(); await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(2000);
  const lab = [];
  for (let i = 0; i < 3; i++) { lab.push(await page.evaluate(() => { const b = document.querySelector('[data-lab="voDeath"]'); return b ? b.textContent + ' / ' + localStorage.getItem('pq_vo3_death') : null; }));
    await page.evaluate(() => document.querySelector('[data-lab="voDeath"]')?.click()); await page.waitForTimeout(150); }
  await page.evaluate(() => document.querySelector('[data-lab="voGogoTest"]')?.click());
  console.log('무기방:', JSON.stringify(lab));
  if (!lab[0]?.includes('5번') || !lab[1]?.includes('6번') || !lab[2]?.includes('7번')) fails.push('무기방 비명 고르기 버튼이 이상함 (기본 5번에서 시작해야 함)');
  const def = await page.evaluate(() => { localStorage.removeItem('pq_vo3_gogo'); return document.querySelector('[data-lab="voGogo"]')?.textContent; });
  console.log('GO 기본:', def);
  console.log(errs.length ? 'errors ' + errs.join(' | ') : 'errors none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(errs.length || fails.length ? 1 : 0);
})();
