// [labrack] 무기방 진열대: 모든 무기(적 전용 채찍 포함)가 종류별 묶음으로 놓이고, 하나씩 집어 휘둘러도 오류가 없는지
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node lab_rack.js   (스크린샷 out/lab_rack_*.jpg)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(240000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n')[1]));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(2000);
  const check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg); };
  const info = await page.evaluate(async () => {
    const g = window.__game, C = await import('/js/config.js');
    const slots = g.lab.slots.map(s => ({ type: s.type, x: s.x, group: s.group }));
    const all = Object.keys(C.WEAPONS).filter(t => C.WEAPONS[t].lab !== false);
    return { slots, all };
  });
  check(info.all.every(t => info.slots.some(s => s.type === t)), `모든 무기가 진열대에 (${info.slots.length}/${info.all.length})`);
  for (const t of ['nc_whip', 'nc_whip_long', 'nc_chainwhip']) check(info.slots.some(s => s.type === t), `${t} 진열대에 있음`);
  console.log('  묶음: ' + info.slots.filter(s => s.group).map(s => `${s.group}@${s.x.toFixed(1)}`).join(' · '));
  // 하나씩 들고 J 세 번
  for (const s of info.slots) {
    const ok = await page.evaluate(async (s) => {
      const g = window.__game, { Item } = await import('/js/props.js'), p = g.player;
      g.lab.attack = false; p.weapon = null; p.x = s.x; p.z = .6; p.setState('idle');
      const it = g.items.find(i => i.kind === 'weapon' && i.type === s.type && !i.remove);
      if (it) it.remove = true;
      p.weapon = { type: s.type, dur: 99, ammo: 6, fuel: 45 };
      for (let k = 0; k < 3; k++) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' })); await new Promise(r => setTimeout(r, 60)); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ' })); await new Promise(r => setTimeout(r, 380)); }
      return true;
    }, s);
  }
  check(errs.length === 0, '오류 없음 ' + errs.slice(0, 3).join(' | '));
  // 채찍 묶음 근처 스크린샷 (이름표)
  const wx = info.slots.find(s => s.type === 'nc_whip').x;
  await page.evaluate((x) => { const g = window.__game; g.player.weapon = null; g.player.x = x; }, wx);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SP}/lab_rack_whips.jpg`, type: 'jpeg', quality: 82 });
  console.log(fails.length ? 'FAILS: ' + JSON.stringify(fails) : 'ALL OK');
  await browser.close(); process.exit(fails.length ? 1 : 0);
})();
