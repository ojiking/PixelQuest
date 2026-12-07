// [uipulp] UI 검수: 주요 화면을 PC·큰 PC·휴대폰·작은 휴대폰·태블릿 크기로 찍고 자동 검사
//  검사: 화면 밖으로 나간 요소 · 너무 작은 글씨(10px 미만) · 서로 겹친 버튼 · 글꼴(Galmuri11·PulpTitle)이 실제로 쓰이는지
//  결과: tools/tests/out/ui/<크기>_<화면>.png, 크기별 모음 sheet_<크기>.png, report.json
//  실행: cd tools/tests && NODE_PATH=$(npm root -g) node ui_shots.js [크기 이름들(쉼표)] [화면 이름들(쉼표)]
//   예) node ui_shots.js phone hud,pause   — 휴대폰에서 HUD·일시정지만
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), OUT = path.join(__dirname, 'out/ui'); fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const SIZES = {
  pc: { viewport: { width: 1280, height: 720 } },
  pcbig: { viewport: { width: 1920, height: 1080 } },
  phone: { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true },
  phonesm: { viewport: { width: 667, height: 375 }, isMobile: true, hasTouch: true },
  tablet: { viewport: { width: 1024, height: 768 }, isMobile: true, hasTouch: true },
};
const META = { scrap: 3200, up: {}, runs: 5, wins: 2, bestChapter: 3, botClass: 'attack', seen: ['grunt'], stats: {}, trophies: {}, equip: [], title: null, tutorial: true };
const wantSizes = (process.argv[2] || Object.keys(SIZES).join(',')).split(',');
const wantScreens = process.argv[3] ? process.argv[3].split(',') : null;
const want = n => !wantScreens || wantScreens.includes(n);

// 페이지 안에서 도는 검사
function audit() {
  const W = innerWidth, H = innerHeight, out = { off: [], tiny: [], overlap: [], fonts: {} };
  const vis = el => { const s = getComputedStyle(el); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false; const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && el.offsetParent !== null || s.position === 'fixed'; };
  const name = el => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '')) + (el.textContent ? ` "${el.textContent.trim().slice(0, 18)}"` : '');
  const inScroll = el => { for (let p = el.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll)/.test(s.overflowY + s.overflowX) && p.scrollHeight > p.clientHeight + 2) return true; } return false; };
  const ctrls = [...document.querySelectorAll('button, .btn, .tb, [data-act], [data-open], .panel, #hud > *, #tbtns > *, #stick, #joy')].filter(vis);
  for (const el of ctrls) { const r = el.getBoundingClientRect(); if ((r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) && !inScroll(el)) out.off.push(name(el) + ` [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`); }
  const texts = [...document.querySelectorAll('body *')].filter(el => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && vis(el));
  for (const el of texts) { const fs = parseFloat(getComputedStyle(el).fontSize); if (fs < 10) out.tiny.push(name(el) + ' ' + fs + 'px'); }
  // 스크롤 영역 밖으로 잘려 실제로 안 보이는 버튼은 빼고 셈 (가운데 점을 누르면 그 버튼이 잡혀야 보이는 것)
  const hit = el => { const r = el.getBoundingClientRect(), t = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); return t && (t === el || el.contains(t) || t.contains(el)); };
  const btns = [...document.querySelectorAll('button, .tb, [data-act], [data-open]')].filter(el => vis(el) && hit(el));
  for (let i = 0; i < btns.length; i++) for (let j = i + 1; j < btns.length; j++) {
    const a = btns[i].getBoundingClientRect(), b = btns[j].getBoundingClientRect();
    if (btns[i].contains(btns[j]) || btns[j].contains(btns[i])) continue;
    const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (ox > 4 && oy > 4) out.overlap.push(name(btns[i]) + ' × ' + name(btns[j]));
  }
  out.fonts = { galmuri: document.fonts.check('12px Galmuri11'), title: document.fonts.check('12px PulpTitle'), loaded: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family).join(',') };
  out.tiny = [...new Set(out.tiny)].slice(0, 12); out.off = out.off.slice(0, 12); out.overlap = out.overlap.slice(0, 12);
  return out;
}

(async () => {
  const b = await chromium.launch(); const report = {}; const errs = [];
  for (const sz of wantSizes) {
    const ctx = await b.newContext({ ...SIZES[sz], deviceScaleFactor: 1 }); const p = await ctx.newPage(); report[sz] = {};
    p.on('pageerror', e => errs.push(sz + ': ' + e.message));
    await p.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
    await p.addInitScript(m => { window.__flat = true; window.__chapterCuts = false; Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); try { localStorage.removeItem('pq_dev'); } catch {} if (!sessionStorage.s) { sessionStorage.s = 1; localStorage.setItem('pixelquest_meta_v1', JSON.stringify(m)); } }, META);
    await p.goto('http://game.test/index.html'); await p.waitForTimeout(1800);
    const ev = (f, a) => p.evaluate(f, a);
    const shot = async n => { if (!want(n)) return; await p.waitForTimeout(450); await p.screenshot({ path: `${OUT}/${sz}_${n}.png` }); report[sz][n] = await ev(audit); };
    const click = async sel => { await ev(s => document.querySelector(s)?.click(), sel); await p.waitForTimeout(500); };
    await shot('title');
    await click('[data-act="stagesel"]'); await shot('stagesel');
    await click('[data-act="pickch1"]'); await p.waitForTimeout(2600);
    await ev(() => { const g = window.__game; for (let i = 0; i < 3; i++) g.spawnEnemy('grunt', 1); g.addScrap?.(0); });
    await p.waitForTimeout(1500); await shot('hud');
    // 보스 체력바 보이기 (모양 확인용)
    // 진짜 보스를 세워 보스 체력바 확인 (소개 화면은 넘김)
    if (want('hud_boss')) {
      await ev(() => { const g = window.__game; const e = g.spawnEnemy('boss', 1); if (e) { e.x = g.player.x + 4; e.hp = e.maxHp * .64; } });
      await p.waitForTimeout(3600); await ev(() => document.querySelector('#screen.bossintro, .bossintro') && window.__game.hooks); await shot('hud_boss');
      await ev(() => { const g = window.__game; for (const e of g.enemies) e.dead = true; });
    }
    await p.keyboard.press('Escape'); await shot('pause'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    await ev(() => window.__game.hooks.onBossSpawn('boss')); await p.waitForTimeout(900); await shot('bossintro'); await p.waitForTimeout(2500);
    await ev(() => window.__game.hooks.onStageClear(false)); await p.waitForTimeout(2600); await shot('stageclear');
    await p.keyboard.press('Enter'); await p.waitForTimeout(400); await p.keyboard.press('Enter'); await p.waitForTimeout(800); await shot('perks');
    await ev(() => document.querySelector('[data-perk]')?.click()); await p.waitForTimeout(1500);
    await ev(() => window.__game.hooks.onRunEnd()); await p.waitForTimeout(2600); await shot('gameover');
    await click('[data-act="hub"]'); await p.waitForTimeout(1500); await shot('hub');
    for (const w of ['hero', 'bot', 'diff', 'trophy']) { await click(`[data-open="${w}"]`); await shot('hub_' + w); await click('[data-act="close"]'); }
    await ctx.close();
  }
  await b.close();
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
  // 요약
  for (const [sz, r] of Object.entries(report)) for (const [n, a] of Object.entries(r)) {
    const bad = [a.off.length && `밖 ${a.off.length}`, a.tiny.length && `작은글씨 ${a.tiny.length}`, a.overlap.length && `겹침 ${a.overlap.length}`, !a.fonts.galmuri && '갈무리 없음'].filter(Boolean);
    console.log(`${sz.padEnd(8)} ${n.padEnd(11)} ${bad.length ? bad.join(' · ') : 'ok'}`);
  }
  console.log('ERRORS:', errs.length ? errs.join('\n') : 'none');
})();
