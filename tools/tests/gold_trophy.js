// [goldtrophy] 클리어 특전 황금 대도끼 (2026-12-06 사용자 "게임을 클리어 하면, 클리어 특전으로 황금도끼를 사용할수 있게 할거고. 아지트의 전리품 진열대에서 선택가능하게 할거야")
// ① 엔딩을 보면(markEndingSeen) 전리품 goldaxe를 얻음, 예전에 엔딩 본 저장(endingSeen)도 얻음
// ② 장착하면 판 시작에 황금 대도끼를 듦, HUD는 ∞, 휘둘러도 내구도가 안 줄어듦
// ③ 버려도 다음 스테이지 시작에 다시 듦, 들고 있던 다른 무기는 그대로
// ④ 아지트 진열대 위 벽에 걸린 황금 대도끼 (스크린샷 out/gold_trophy_hideout.png)
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node gold_trophy.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
(async () => {
  const browser = await chromium.launch(); const errs = [], fails = [];
  const open = async (meta, hq) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', e => errs.push(e.message));
    await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
    await page.addInitScript(m => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', 1); localStorage.setItem('pixelquest_meta_v1', JSON.stringify(m)); } }, meta);
    if (hq) await page.addInitScript(() => { window.__forceHQ = true; }); else await page.addInitScript(() => { window.__flat = true; });
    await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
    return page;
  };
  const base = { scrap: 300, up: {}, runs: 3, wins: 1, botClass: 'attack', seen: ['grunt'], stats: { boss_boss: 1 }, trophies: { rookie: true }, equip: [], title: null };
  // ① markEndingSeen
  const p0 = await open(base);
  const r0 = await p0.evaluate(async () => { const M = await import('./js/meta.js'); const m = M.loadMeta(); const before = !!m.trophies.goldaxe; M.markEndingSeen(m, 'pearl'); const after = !!m.trophies.goldaxe; const eq = M.toggleEquip(m, 'goldaxe'); return { before, after, equip: m.equip, eq }; });
  console.log('엔딩:', JSON.stringify(r0));
  if (r0.before || !r0.after || !r0.equip.includes('goldaxe')) fails.push('엔딩을 봐도 전리품을 못 얻거나 장착이 안 됨');
  await p0.close();
  // ② 예전 저장 (endingSeen) + 장착 → 판 시작
  const page = await open({ ...base, endingSeen: true, equip: ['goldaxe'] });
  await page.evaluate(() => document.querySelector('[data-act="start"]')?.click());
  for (let i = 0; i < 60 && !(await page.evaluate(() => window.__game?.running && !!window.__game.run && !window.__game.run.lab)); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(300); }
  await page.waitForTimeout(600);
  const r1 = await page.evaluate(() => { const p = window.__game.player; return { w: p.weapon?.type, dur0: p.weapon?.dur, hud: document.getElementById('weapon')?.textContent }; });
  console.log('시작:', JSON.stringify(r1));
  if (r1.w !== 'goldaxe') fails.push('장착했는데 황금 대도끼를 안 듦');
  if (!/∞/.test(r1.hud || '')) fails.push('HUD에 ∞가 없음');
  await page.screenshot({ path: `${SP}/gold_trophy_run.png` });
  // 휘두르기: 실제 키로 J 연타
  const d0 = await page.evaluate(() => window.__game.player.weapon?.dur);
  let swings = 0; for (let k = 0; k < 10; k++) { await page.keyboard.press('KeyJ'); await page.waitForTimeout(140); swings += await page.evaluate(() => window.__game.player.attack ? 1 : 0); }
  const sw = await page.evaluate(() => ({ dur: window.__game.player.weapon?.dur, type: window.__game.player.weapon?.type, }));
  console.log('휘두른 뒤:', JSON.stringify({ d0, swings, ...sw }));
  if (!swings) fails.push('J로 휘두르지 못함');
  const hits = await page.evaluate(() => { const p = window.__game.player; for (let k = 0; k < 40; k++) p.onHitLanded({}, { weapon: true, anim: 'x' }); return { dur: p.weapon?.dur, type: p.weapon?.type }; });   // 맞힐 때마다 닳는 자리를 40번 지나감
  console.log('40번 맞힌 뒤:', JSON.stringify(hits));
  if (hits.type !== 'goldaxe' || hits.dur !== d0) fails.push('맞혀도 닳으면 안 되는데 닳거나 부서짐');
  if (sw.type !== 'goldaxe' || sw.dur !== d0) fails.push('휘두르면 내구도가 줄거나 도끼가 사라짐');
  // ③ 버리고 다음 스테이지 → 다시 듦 / 다른 무기를 들고 있으면 그대로
  const r3 = await page.evaluate(() => { const g = window.__game, p = g.player; p.weapon = null; g.loadStage(1); const a = p.weapon?.type; p.weapon = { type: 'pipe', dur: 5 }; g.loadStage(1); return { regive: a, keep: p.weapon?.type }; });
  console.log('스테이지:', JSON.stringify(r3));
  if (r3.regive !== 'goldaxe') fails.push('버린 뒤 다음 스테이지에 다시 안 듦');
  if (r3.keep !== 'pipe') fails.push('다른 무기를 들고 있었는데 바뀜');
  await page.close();
  // ④ 아지트 진열대 (고품질)
  const hp = await open({ ...base, endingSeen: true, equip: ['goldaxe'] }, true);
  await hp.keyboard.press('Enter'); await hp.waitForTimeout(800);
  await hp.evaluate(() => { const g = window.__game; g.running = false; g.hooks.onRunEnd(); }); await hp.waitForTimeout(300);
  await hp.keyboard.press('Enter'); await hp.waitForTimeout(1500);
  await hp.screenshot({ path: `${SP}/gold_trophy_hideout.png` });
  await hp.evaluate(() => document.querySelector('[data-open="trophy"]')?.click()); await hp.waitForTimeout(400);
  const card = await hp.evaluate(() => [...document.querySelectorAll('.ucard')].map(c => c.textContent).find(t => t.includes('황금 대도끼')) || null);
  console.log('전리품 창:', card);
  if (!card) fails.push('전리품 창에 황금 대도끼가 없음');
  await hp.screenshot({ path: `${SP}/gold_trophy_panel.png` });
  await hp.close();
  console.log(errs.length ? 'errors ' + errs.join(' | ') : 'errors none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(errs.length || fails.length ? 1 : 0);
})();
