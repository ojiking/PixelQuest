// [voxedit] 복셀 편집기 확인 — 목록·섬네일·불러오기·마우스로 붙이기/지우기·되돌리기·임시 저장·게임 적용(같은 브라우저 게임이 고친 격자로 만드는지)
// 스크린샷: out/voxedit_list.png(목록+섬네일), out/voxedit_edit.png(불러온 화면)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..'), SP = path.join(__dirname, 'out');
fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const fails = [], ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails.push(m); };
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 1440, height: 860 } });
  const errs = [];
  await ctx.route('http://game.test/**', route => {
    let rel = decodeURIComponent(new URL(route.request().url()).pathname).slice(1); if (rel.endsWith('/') || rel === '') rel += 'index.html';
    const f = path.join(REPO, 'static/game', rel);
    if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: '' });
    route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('http://game.test/editor.html');
  await page.waitForFunction(() => window.__vxList, null, { timeout: 120000 });
  const list = await page.evaluate(() => window.__vxList);
  console.log('characters:', list.length, list.join(' '));
  ok(list.length >= 20, `목록에 캐릭터 ${list.length}종`);
  ok(list[0] === 'player', '맨 위 = 슈퍼 맥스');
  for (const k of ['grunt', 'boss', 'cyborg', 'butcher', 'queen', 'pearl_android']) ok(list.includes(k), `목록에 ${k}`);

  // 고르기 → 섬네일
  await page.click('.vx-item[data-key="grunt"]'); await page.waitForTimeout(300);
  const pv = await page.evaluate(() => ({ name: document.getElementById('pname').textContent, info: document.getElementById('pinfo').textContent, dis: document.getElementById('loadBtn').disabled }));
  console.log('preview', JSON.stringify(pv));
  ok(pv.name === '골목 깡패' && !pv.dis, '섬네일·이름·불러오기 버튼');
  const thumbFilled = await page.evaluate(() => { const c = document.getElementById('thumb'), g = c.getContext('webgl2'), px = new Uint8Array(4 * 40 * 40); g.readPixels(100, 100, 40, 40, g.RGBA, g.UNSIGNED_BYTE, px); let lit = 0; for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] > 120) lit++; return lit; });
  ok(thumbFilled > 50, `섬네일에 캐릭터가 그려짐 (${thumbFilled})`);
  await page.screenshot({ path: `${SP}/voxedit_list.png` });

  // 불러오기
  await page.click('#loadBtn'); await page.waitForTimeout(400);
  const st0 = await page.evaluate(() => ({ key: window.__vx.S.key, parts: window.__vx.S.parts.map(p => p.name + (p.pivot2 ? '*2' : '')), n: window.__vx.S.parts.reduce((s, p) => s + p.grid.data.filter(c => c >= 0).length, 0) }));
  console.log('loaded', JSON.stringify(st0));
  ok(st0.key === 'grunt' && st0.parts.includes('head') && st0.parts.includes('torso'), '불러온 부위');

  // 마우스: 화면 가운데를 눌러 붙이기 → 복셀 수 증가, 되돌리기 → 원래대로, 지우기 → 감소
  const box = await page.locator('#view').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const count = () => page.evaluate(() => window.__vx.S.parts.reduce((s, p) => s + p.grid.data.filter(c => c >= 0).length, 0));
  await page.evaluate(() => { document.getElementById('mirror').checked = false; document.getElementById('mirror').dispatchEvent(new Event('change')); });
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(100);
  const n1 = await count(); ok(n1 === st0.n + 1, `붙이기 ${st0.n} → ${n1}`);
  await page.keyboard.press('Control+z'); await page.waitForTimeout(100);
  ok(await count() === st0.n, '되돌리기');
  await page.keyboard.press('Control+y'); ok(await count() === st0.n + 1, '다시');
  await page.keyboard.press('2'); await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.up();
  ok(await count() === st0.n, '지우기');
  await page.keyboard.press('1');
  // 대칭 붙이기 → 2칸 (가운데 줄이 아니면)
  await page.evaluate(() => { document.getElementById('mirror').checked = true; document.getElementById('mirror').dispatchEvent(new Event('change')); });
  await page.mouse.move(cx - 30, cy - 40); await page.mouse.down(); await page.mouse.up();
  const n2 = await count(); ok(n2 === st0.n + 2 || n2 === st0.n + 1, `대칭 붙이기 (+${n2 - st0.n})`);
  await page.waitForTimeout(600);
  ok(await page.evaluate(() => !!localStorage.getItem('pq_vx_draft:grunt')), '자동 임시 저장');
  await page.screenshot({ path: `${SP}/voxedit_edit.png` });

  // 머리에 금색 한 칸 → 게임에 적용 → 게임 페이지에서 고친 격자로 만드는지
  const cell = await page.evaluate(() => { const p = window.__vx.S.parts.find(q => q.name === 'head'), g = p.grid; for (let x = g.w - 1; x >= 0; x--) for (let y = 0; y < g.h; y++) for (let z = 0; z < g.d; z++) if (g.get(x, y, z) < 0) return [x, y, z]; });
  await page.evaluate(c => { window.__vx.stroke('head', ...c, 'attach', 0xffd700); window.__vx.apply(); }, cell);
  const game = await ctx.newPage(); game.on('pageerror', e => errs.push('game: ' + e.message));
  await game.goto('http://game.test/index.html'); await game.waitForTimeout(1500);
  const got = await game.evaluate(async c => {
    const M = await import('./js/models.js');
    const parts = M.vxCapture({ createMesh: d => d }, 'grunt', false), orig = M.vxCapture({ createMesh: d => d }, 'grunt', true);
    const h = parts.find(p => p.name === 'head').grid, o = orig.find(p => p.name === 'head').grid;
    const m = M.getModel({ createMesh: d => d }, 'grunt');
    return { edited: h.get(...c), orig: o.get(...c), model: !!m.parts.head };
  }, cell);
  console.log('game side', JSON.stringify(got));
  ok(got.edited === 0xffd700 && got.orig === -1 && got.model, '게임이 고친 격자로 만듦 (코드 원본은 그대로)');
  // 적용 해제 → 게임은 원본
  await page.evaluate(() => { const a = JSON.parse(localStorage.getItem('pq_vx_test')); delete a.grunt; localStorage.setItem('pq_vx_test', JSON.stringify(a)); localStorage.removeItem('pq_vx_draft:grunt'); });
  await game.reload(); await game.waitForTimeout(1200);
  const back = await game.evaluate(async c => { const M = await import('./js/models.js'); return M.vxCapture({ createMesh: d => d }, 'grunt', false).find(p => p.name === 'head').grid.get(...c); }, cell);
  ok(back === -1, '적용 해제 뒤 원본');
  ok(!errs.length, 'errors: ' + (errs.join(' | ') || 'none'));
  console.log(fails.length ? 'FAIL ' + fails.length : 'ALL OK');
  await browser.close(); process.exit(fails.length ? 1 : 0);
})();
