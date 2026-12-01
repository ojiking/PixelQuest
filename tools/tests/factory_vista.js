// 육포 공장 먼 풍경 확인 (factory_vista.js): 무기방 F 키 = 층 시험장을 게임 카메라로 찍음
// 고정 배치(v2)의 lay.vista 구간 그대로: 사육장·컨베이어·전망 난간·도축 라인·피날레 갱도(카메라 높이만 내려 찍음)와 시체 구덩이
// 고품질(__forceHQ) 스크린샷 out/vista_hq_*.png + 가벼운 화면 프레임 시간. 사용: node factory_vista.js [lq|hqonly]
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const ONLY = process.argv.includes('lq') ? 'lq' : process.argv.includes('hqonly') ? 'hq' : null;
async function run(hq) {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(240000);
  const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  if (hq) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(2000);
  await page.addStyleTag({ content: '#banner { display: none !important; }' });   // 시험장 안내 띠가 먼 풍경을 가리지 않게
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(2000);
  for (let i = 0; ; i++) {   // 고품질은 느려서 키가 씹힐 수 있음 → 공장이 열릴 때까지 F
    if (i > 12) throw new Error('floor test room did not open ' + errs.join(' | '));
    await page.keyboard.press('KeyF');
    if (await page.waitForFunction(() => window.__game?.stage?.vista, null, { timeout: 30000 }).then(() => true, () => false)) break;
  }
  await page.waitForTimeout(500);
  await page.keyboard.press('Backquote'); await page.waitForTimeout(300);
  const ev = (f, a) => page.evaluate(f, a);
  const gwait = s => ev(async s => { const g = window.__game, t0 = g.time; while (g.time - t0 < s) await new Promise(r => setTimeout(r, 50)); }, s);
  const info = await ev(() => {
    const g = window.__game, st = g.stage; g.lab.count = 0; for (const e of g.enemies) { e.dead = true; e.remove = true; }
    const v = st.vista, f = st.factory.finale;
    return { software: g.r.software, buildMs: v.buildMs, chunks: v.chunks.length, tris: Math.round(v.chunks.reduce((s, c) => s + c.mesh.count / 3, 0)), fineTris: Math.round(v.chunks.filter(c => c.fine).reduce((s, c) => s + c.mesh.count / 3, 0)),
      vista: st.factory.vista.map(e => `${e.a}-${e.b} ${e.theme} ${e.floorY}`).join(', '), finale: f && [f.a, f.a + f.slab, f.b, f.floorY],
      anim: Object.fromEntries(Object.entries(v.anim).map(([k, a]) => [k, a.length])) };
  });
  console.log(hq ? 'HQ' : 'LQ', JSON.stringify(info));
  const tag = hq ? 'hq' : 'lq';
  const go = async (x, z, w = 2.5) => { await ev(([x, z]) => { const g = window.__game, p = g.player; p.x = x; p.z = z; p.y = g.floorAt(x, z); p.vx = p.vz = 0; p.hp = p.maxHp ?? p.hp; }, [x, z]); await gwait(w); };
  const shot = async name => { const f = `${SP}/vista_${tag}_${name}.png`; await page.screenshot({ path: f }); console.log('shot', new Date().toISOString().slice(11, 19), f, JSON.stringify(await ev(() => ({ camX: +window.__game.camX.toFixed(1), camY: +(window.__game.camY ?? 0).toFixed(1) })))); };
  const frameMs = async () => ev(async () => { const t0 = performance.now(); let n = 0; await new Promise(res => { const f = () => { n++; if (performance.now() - t0 > 3000) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }); return +((performance.now() - t0) / n).toFixed(1); });
  if (!hq) {
    await go(8, .5);
    const withV = await frameMs();
    const keep = await ev(() => { const g = window.__game; g.__v = g.stage.vista; g.stage.vista = null; return 1; });
    const without = await frameMs();
    await ev(() => { const g = window.__game; g.stage.vista = g.__v; });
    console.log('LQ frame ms (1F breeding view): with vista', withV, 'without', without);
    await shot('1f');
    await go(60, .5); const w2 = await frameMs();
    await ev(() => { const g = window.__game; g.__v = g.stage.vista; g.stage.vista = null; });
    const wo2 = await frameMs(); await ev(() => { const g = window.__game; g.stage.vista = g.__v; });
    console.log('LQ frame ms (2F slaughter view): with vista', w2, 'without', wo2);
    await shot('2f');
  } else {
    // 고품질은 프레임이 아주 느림(이 기계에서 장면당 수십 초) → 카메라를 그 자리에 고정하고 몇 프레임만 그린 뒤 찍음
    await ev(() => { const g = window.__game, up = g.render; g.render = function () { if (this.__cam) { this.camX = this.__cam[0]; this.camY = this.__cam[1]; } return up.call(this); }; });
    await ev(() => { const r = window.__game.r, e = r.end; window.__ends = 0; r.end = function () { const o = e.call(this); window.__ends++; return o; }; });
    const frames = k => ev(async k => { const n0 = window.__ends; while (window.__ends - n0 < k) await new Promise(r => setTimeout(r, 100)); }, k);   // 실제로 다 그린 프레임 수
    const at = async (x, camY, py) => { await ev(([x, camY, py]) => { const g = window.__game, p = g.player; p.x = x; p.z = .5; p.y = py ?? g.floorAt(x, .5); p.vx = p.vz = p.vy = 0; g.__cam = [x, camY ?? g.stage.floorBase(x)]; }, [x, camY, py]); await frames(3); };
    for (const [x, name] of [[6, '1f_breed'], [20, '1f_breed2'], [36, '2f_conveyors'], [47, '2f_gallery'], [60, '2f_slaughter'], [76, '2f_conveyors2'], [96, 'boss']]) { await at(x); await shot(name); }
    // 갱도: 무너져 떨어지는 동안 (카메라 높이만 내림, 주인공은 위층 판 위) → 시체 구덩이 바닥
    const f = info.finale;
    await at(f[0] + 5, -9); await shot('pit_fall1');
    await at(f[0] + 5, -23); await shot('pit_fall2');
    await at(f[1] + 6, f[3], f[3]); await shot('pit_bottom');
  }
  console.log('errors', errs.length ? errs : 'none');
  await browser.close();
  return errs.length;
}
(async () => {
  let bad = 0;
  if (ONLY !== 'hq') bad += await run(false);
  if (ONLY !== 'lq') bad += await run(true);
  process.exit(bad ? 1 : 0);
})();
