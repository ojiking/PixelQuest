// 강한 일격 처치: 무기로 쓰러뜨리면 맞은 순간 부서짐 (넘어진 뒤 바닥에서 토막 X), 맨손 잽은 예전처럼 넘어진 뒤 토막
// HQ=1 이면 무기별로 부서지는 순간 스크린샷 (out/kill_<무기>.png)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out');
fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const CASES = (process.env.WEAPONS || 'machete,bat,sledge,axe,shotgun,golf,fist').split(',');
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(path.join(ROOT, rel)) }); });
  if (process.env.HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a), fails = [];
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await ev(() => { const g = window.__game; g.lab.count = 0; g.lab.attack = false; for (const e of g.enemies) { e.remove = true; e.dead = true; } if (g.bot) { g.bot.koT = 9999; g.bot.setState('ko'); }
    for (const s of g.lab.slots) if (s.item) s.item.remove = true; g.items.length = 0; });
  for (const w of CASES) {
    // 무기를 쥐여 주고 체력 1짜리 깡패를 바로 앞에 세움 → 실제 공격 (J)
    const r = await ev(w => { const g = window.__game, p = g.player;
      p.weapon = w === 'fist' ? null : { type: w, dur: 99 }; p.carry = null; p.setState('idle'); p.attack = null; p.facing = 1; p.comboIdx = 0;
      const e = g.spawnEnemy('grunt', 1); e.weapon = null; e.x = p.x + (w === 'shotgun' ? 2.2 : w === 'fist' ? 1.0 : 1.25); e.z = p.z; e.cool = 999; e.hp = 1; window.__e = e;
      window.__g0 = g.gibs.list.length; window.__t0 = g.time;
      g.input.just.add('KeyJ'); return true; }, w);
    // 처치 순간을 기다림: 죽은 시점(dead)과 부서진 시점(remove)의 게임 시간 차
    let res = null;
    for (let i = 0; i < 80; i++) {
      await page.waitForTimeout(50);
      res = await ev(() => { const g = window.__game, e = window.__e; if (e.state === 'headless') e.__headless = true; if (e.dead && e.__deadT == null) e.__deadT = g.time; if (e.remove && e.__rmT == null) e.__rmT = g.time;
        return { headless: !!e.__headless, dead: e.dead, removed: e.remove, deadT: e.__deadT, rmT: e.__rmT, gibs: g.gibs.list.length - window.__g0 }; });
      if (res.removed) break;
      if (!res.dead && i % 10 === 9) await ev(() => window.__game.input.just.add('KeyJ'));   // 아직 안 맞았으면 다시 공격
    }
    if (process.env.HQ) { await page.waitForTimeout(120); await page.screenshot({ path: `${SP}/kill_${w}.png` }); }
    const gap = res.removed && res.deadT != null ? +(res.rmT - res.deadT).toFixed(2) : null;
    console.log(w.padEnd(8), res.headless ? '(head cut → headless stagger)' : '', 'dead', res.dead, 'broke', res.removed, 'dead→break(s)', gap, 'pieces', res.gibs);
    if (w === 'fist') { if (!(gap === null || gap > 0.2)) fails.push('fist jab broke instantly'); }
    else if (!res.removed || (gap > 0.05 && !res.headless)) fails.push(w + ' did not break on impact');   // 머리가 날아가면 '머리 없는 몸' 비틀거림이 먼저 (정상, v0.12)
    await ev(() => { const g = window.__game; g.gibs.list.length = 0; for (const e of g.enemies) { e.remove = true; e.dead = true; } });
    await page.waitForTimeout(400);
  }
  if (errs.length) fails.push('errors ' + errs.join(' | '));
  console.log('checks:', fails.length ? 'FAIL ' + fails.join(', ') : 'all ok');
  await browser.close();
})();
