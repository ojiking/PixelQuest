// [supply] 후반 챕터 보급 (2026-12-06 사용자 "후반 스테이지로 갈수록 상자와 에너지 보급에 너무 박한거 같아")
//  챕터 3~6(긴 스테이지)은 구역을 정리할 때마다 주인공 앞에 음식이 떨어짐 — 바닥에 놓이고, 다친 주인공이 먹을 수 있어야 함
//  챕터 1은 그대로 (보급 없음). 스크린샷 out/supply_ch*.png
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node supply.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
(async () => {
  const browser = await chromium.launch(); const errs = [], fails = [];
  for (const ch of [1, 3, 4, 5, 6]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', e => errs.push(`ch${ch}: ` + e.message));
    await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
    await page.addInitScript(() => { window.__flat = true; });
    await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
    await page.click(`[data-act="devch${ch}"]`); await page.waitForTimeout(1500);
    const r = await page.evaluate(async () => {
      const g = window.__game, p = g.player;
      const wait = async (sec, cond) => { const t0 = g.time; while (g.time - t0 < sec) { if (cond?.()) return true; await new Promise(r => setTimeout(r, 30)); } return !!cond?.(); };
      // 실제 구역 정리: 첫 구역이 잠기면 적을 계속 없앰
      p.maxHp = p.hp = 9999;
      const z0 = g.zoneIdx;
      for (let k = 0; k < 300 && g.zoneIdx <= z0; k++) {
        for (const e of g.enemies) if (!e.dead && e.team === 'enemy') g.kill(e, { dir: 1, knock: 3 });
        if (g.lock) g.lock.queue.length = 0; else { p.x += 1.2; const fl = g.floorAt(p.x, p.z); if (fl > -90) p.y = fl; }
        await new Promise(r => setTimeout(r, 90));
      }
      const cleared = g.zoneIdx > z0, log = g.supplyLog ?? 0;
      const foods = () => g.items.filter(i => i.kind === 'food' && !i.remove);
      await wait(1.5);
      const landed = foods().filter(i => i.vy === 0 && Math.abs(i.y - g.floorAt(i.x, i.z)) < .05).length;
      // 다친 주인공이 먹음
      p.maxHp = 100; p.hp = 20; const f = foods()[0]; let ate = false;
      if (f) { p.x = f.x; p.z = f.z; ate = await wait(2, () => p.hp > 20); }
      return { kind: g.longKind(), cleared, log, foods: foods().length + (ate ? 1 : 0), landed, ate };
    });
    console.log(`챕터 ${ch}:`, JSON.stringify(r));
    await page.screenshot({ path: `${SP}/supply_ch${ch}.png` });
    if (!r.cleared) fails.push(`챕터 ${ch}: 첫 구역을 못 정리함`);
    else if (ch === 1) { if (r.log || r.kind) fails.push('챕터 1에 보급이 나옴'); }
    else { if (!r.log || !r.foods || !r.ate) fails.push(`챕터 ${ch}: 보급 음식이 없거나 못 먹음 ${JSON.stringify(r)}`); }
    await page.close();
  }
  // [balance1] 보스 체력 절반 → 음식 2개 (챕터 1, 개발자 판)
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', e => errs.push('boss: ' + e.message));
    await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
    await page.addInitScript(() => { window.__flat = true; });
    await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
    await page.click('[data-act="devch1"]'); await page.waitForTimeout(1500);
    const r = await page.evaluate(async () => {
      const g = window.__game, p = g.player; p.maxHp = p.hp = 9999;
      const b = g.spawnEnemy('boss', 1); b.x = p.x + 4; b.z = p.z; b.entered = true;
      const f0 = g.items.filter(i => i.kind === 'food').length;
      await new Promise(r => setTimeout(r, 300)); const before = g.items.filter(i => i.kind === 'food').length - f0;
      b.hp = b.maxHp * .45; await new Promise(r => setTimeout(r, 500));
      const after = g.items.filter(i => i.kind === 'food').length - f0;
      b.hp = b.maxHp * .3; await new Promise(r => setTimeout(r, 400));
      return { before, after, again: g.items.filter(i => i.kind === 'food').length - f0 };
    });
    console.log('보스 절반 보급:', JSON.stringify(r));
    if (r.before !== 0 || r.after !== 2 || r.again !== 2) fails.push('보스 체력 절반 보급 (한 번, 2개): ' + JSON.stringify(r));
    await page.close();
  }
  console.log(errs.length ? '오류: ' + errs.join(' | ') : '페이지 오류 없음');
  console.log(fails.length ? '실패:\n- ' + fails.join('\n- ') : '통과');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
