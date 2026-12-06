// [backweapon] 시작 무기 둘 이상 장착 → 하나는 손, 하나는 등 (2026-12-06 사용자 "전리품 관련해 위 사항들을 다 승인한다")
// + [fundcosmos] 나이트클럽 발전 기금 우주 최고까지 (20단계·큰 투자 버튼)
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node back_weapon.js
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
  const base = { scrap: 300, up: {}, runs: 3, wins: 1, botClass: 'attack', seen: ['grunt'], stats: { boss_boss: 1, boss_cyborg: 1, ending: 1 }, trophies: { goldaxe: true, saw: true }, equip: ['goldaxe', 'saw'], endingSeen: true, title: null };
  const page = await open(base, true);
  await page.evaluate(() => document.querySelector('[data-act="start"]')?.click());
  for (let i = 0; i < 60 && !(await page.evaluate(() => window.__game?.running && !!window.__game.run && !window.__game.run.lab)); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(300); }
  await page.waitForTimeout(600);
  const r1 = await page.evaluate(() => { const p = window.__game.player; return { w: p.weapon?.type, b: p.backWeapon?.type, hud: document.getElementById('weapon')?.textContent }; });
  console.log('시작:', JSON.stringify(r1));
  if (r1.w !== 'goldaxe' || r1.b !== 'chainsaw') fails.push('손 도끼 · 등 전기톱이 아님');
  if (!/등: /.test(r1.hud || '')) fails.push('HUD에 등 무기가 없음');
  // 등 무기 보이게 뒤돌려 찍기
  await page.evaluate(() => { const p = window.__game.player; p.facing = -1; p.yaw = Math.PI; });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SP}/back_weapon.png` });
  // 손 무기 잃음 → 잠시 뒤 등 무기
  const r2 = await page.evaluate(() => { const g = window.__game, p = g.player; p.weapon = null; g.backWeaponTick(.2); const mid = p.weapon?.type ?? null; for (let k = 0; k < 4; k++) g.backWeaponTick(.1); return { mid, after: p.weapon?.type, back: p.backWeapon?.type ?? null }; });   // 화면이 느려도 같게 직접 진행
  if (r2.mid) fails.push('바로 꺼내면 안 됨');
  console.log('꺼내기:', JSON.stringify(r2));
  if (r2.after !== 'chainsaw' || r2.back) fails.push('등 무기를 꺼내지 않음');
  // 다른 무기를 들고 다음 스테이지 → 도끼는 등
  const r3 = await page.evaluate(() => { const g = window.__game, p = g.player; p.weapon = { type: 'pipe', dur: 5 }; p.backWeapon = null; g.loadStage(1); return { w: p.weapon?.type, b: p.backWeapon?.type }; });
  console.log('스테이지:', JSON.stringify(r3));
  if (r3.w !== 'pipe' || r3.b !== 'goldaxe') fails.push('다른 무기 들고 다음 스테이지 → 도끼가 등에 안 감');
  // 기금
  const r4 = await page.evaluate(async () => { const M = await import('./js/meta.js'); const C = await import('./js/config.js'); const m = M.loadMeta(); m.endings = { pearl: true }; m.scrap = 2e6; m.ncFund = 11000; const lv0 = M.ncFundLevel(m); M.investFund(m, 1000); const a = m.ncFund; M.investFund(m, Infinity); return { lv0, a, fund: m.ncFund, lv: M.ncFundLevel(m), n: C.NC_FUND.levels.length, last: C.NC_FUND.levels.at(-1).name, scrap: m.scrap }; });
  console.log('기금:', JSON.stringify(r4));
  if (r4.lv0 !== 6 || r4.a !== 12000 || r4.fund !== 600000 || r4.lv !== r4.n || r4.scrap !== 2e6 - 589000) fails.push('기금 단계·투자 계산');
  await page.close();
  console.log(errs.length ? '오류: ' + errs.join(' | ') : '페이지 오류 없음');
  console.log(fails.length ? '실패:\n- ' + fails.join('\n- ') : '통과');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
