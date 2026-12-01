// 육포 공장 구조물 모양 확인 (factory.js): 무기방 F 키 = 층 시험장을 게임 카메라로 찍음
// 고정 배치 v2. 고품질(__forceHQ): 1층 시작 · 1층 전투장(우리) · 경사 컨베이어 · 2층 전망(앞 난간) · 2층 전투장 · 컨베이어 통로 · 꼬챙이 구덩이(꽂힌 적) / 가벼운 화면: 1층·구덩이
// 스크린샷 out/factory_*.png, 스테이지 생성 시간(buildMs) 출력. 고품질은 느림 (이 기계에서 몇 분)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const ONLY_LQ = process.argv.includes('lq');
async function run(hq) {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(240000);
  const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  if (hq) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(2000);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(2000);
  await page.keyboard.press('KeyF'); await page.waitForTimeout(1500);
  await page.keyboard.press('Backquote'); await page.waitForTimeout(300);   // 무기방 옵션 창 접기 (화면 가림)
  const ev = (f, a) => page.evaluate(f, a);
  const gwait = s => ev(async s => { const g = window.__game, t0 = g.time; while (g.time - t0 < s) await new Promise(r => setTimeout(r, 50)); }, s);
  const info = await ev(() => { const g = window.__game; g.lab.count = 0; for (const e of g.enemies) { e.dead = true; e.remove = true; }
    const tri = l => (l || []).reduce((s, c) => s + c.mesh.count / 3, 0);
    return { factory: !!g.stage.factory, buildMs: g.stage.buildMs, software: g.r.software, terrainTris: Math.round(g.stage.terrain.count / 3), nearTris: Math.round(tri(g.stage.envNear)), chunks: g.stage.envNear?.length, lamps: g.stage.lamps?.length }; });
  console.log(hq ? 'HQ' : 'LQ', JSON.stringify(info));
  const tag = hq ? 'hq' : 'lq';
  // 주인공을 옮기고 카메라가 따라올 때까지 기다림
  const go = async (x, z) => { await ev(([x, z]) => { const g = window.__game, p = g.player; p.x = x; p.z = z; p.y = g.floorAt(x, z); p.vx = p.vz = 0; }, [x, z]); await gwait(2.5); };
  const shot = async name => { await page.screenshot({ path: `${SP}/factory_${tag}_${name}.png` }); console.log('shot', `${SP}/factory_${tag}_${name}.png`); };
  // 프레임 속도 (대략)
  const fps = await ev(async () => { const g = window.__game, t0 = performance.now(), g0 = g.time; let n = 0; await new Promise(res => { const f = () => { n++; if (performance.now() - t0 > 2000) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }); return +(n / ((performance.now() - t0) / 1000)).toFixed(1); });
  console.log('fps ~', fps);
  await go(6, .6); await shot('1f');
  if (hq || ONLY_LQ) { await go(20, 0); await shot('1f_arena'); }
  if (hq) { await go(36, 0.5); await shot('ramp'); }
  if (hq || ONLY_LQ) { await go(47, 1.5); await shot('2f_gallery'); }
  if (hq) { await go(59, 1.5); await shot('2f_arena'); }
  if (hq) { await go(76, 1.5); await shot('2f_belt'); }
  // 꼬챙이 구덩이: 적을 구덩이 위로 떨어뜨려 꽂음 + 컨베이어 오른쪽
  await go(62, 0);
  const pit = await ev(async () => { const g = window.__game; const out = [];
    for (const [x, z] of [[67.5, .5], [66.8, -2], [68.2, 2.8]]) { const e = g.spawnEnemy('grunt', 1); e.x = x; e.z = z; e.y = 3.4; e.cool = 99; e.vy = 0; out.push(e); }
    const t0 = g.time; while (!out.every(e => e.impaled) && g.time - t0 < 4) await new Promise(r => setTimeout(r, 50));
    return out.map(e => !!e.impaled); });
  console.log('impaled', JSON.stringify(pit));
  await gwait(1); await shot('pit');
  if (hq) { await go(84, 0); await shot('2f_end'); }
  console.log('errors', errs.length ? errs : 'none');
  await browser.close();
  return errs.length;
}
(async () => {
  let bad = 0;
  if (!process.argv.includes('hqonly')) bad += await run(false);
  if (!ONLY_LQ) bad += await run(true);
  process.exit(bad ? 1 : 0);
})();
