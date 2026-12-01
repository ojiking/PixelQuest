// 육포 공장 소품·장식 확인 (factory_props.js): 무기방 F 키 = 층 시험장
// 고정 배치 v2. ① 1층 탈출 우리·장식 ② 2층 전망·갈고리 레일(컨베이어 통로) ③ 꼬챙이 구덩이 가장자리 난간 ④ 육포 건조대 부수기 전/후 + 인간 육포를 먹어 체력 회복
// ⑤ 2층(높이 3) 건조대: 주먹으로 부서지고 육포가 2층 바닥에 떨어짐
// 스크린샷 out/fprops_*.png ('hq' 인자 = 고품질 __forceHQ, 느림)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const HQ = process.argv.includes('hq');   // 고품질 스크린샷 (느림, 4분 넘게)
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(240000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  if (HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.keyboard.press('KeyF'); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#labui, #labtags, #banner { display: none !important; }' });   // 스크린샷에서 무기방 창·안내 띠 가림
  const ev = (f, a) => page.evaluate(f, a);
  const gwait = s => ev(async s => { const g = window.__game, t0 = g.time; while (g.time - t0 < s) await new Promise(r => setTimeout(r, 50)); }, s);
  // 적 없이, 주인공을 (x, z)로 옮기고 카메라가 따라올 때까지
  const go = async (x, z, wait = 1.2) => { await ev(([x, z]) => { const g = window.__game, p = g.player; p.x = x; p.z = z; p.y = g.floorAt(x, z); p.vx = p.vz = 0; p.groundY = p.y; g.camX = x; g.camY = p.y; }, [x, z]); await gwait(HQ ? .08 : wait); };   // 고품질은 한 장 그리는 데 오래 걸려 카메라만 바로 옮기고 몇 장면만
  const info = await ev(() => { const g = window.__game; g.lab.count = 0; for (const e of g.enemies) { e.dead = true; e.remove = true; }
    const fp = g.stage.factoryProps; return { factory: !!g.stage.factory, chunks: fp?.chunks.length, faces: fp?.faces, swing: fp?.swing.length, racks: g.props.filter(p => p.kind === 'jerkyRack').map(p => [+p.x.toFixed(1), +p.z.toFixed(1), p.y]), software: g.r.software }; });
  console.log('소품:', JSON.stringify(info));
  if (!info.factory) fails.push('층 시험장이 안 열림');
  if (!(info.chunks > 5 && info.swing > 10)) fails.push('소품 청크·매달린 것이 부족함');
  if (!(info.racks.length >= 2 && info.racks.some(r => r[2] > 2.9))) fails.push('육포 건조대가 1층·2층에 놓이지 않음');
  // ① 1층 탈출 우리 · 건조대
  await go(5, 1); await page.screenshot({ path: `${SP}/fprops_1f_entry.png` });
  await go(20, 1); await page.screenshot({ path: `${SP}/fprops_1f_cages.png` });
  // ② 경사로 · 2층 전망
  await go(36, 0); await page.screenshot({ path: `${SP}/fprops_ramp.png` });
  // ③ 꼬챙이 구덩이 가장자리
  await go(63, 2); await ev(() => { window.__game.camX = 67.5; }); await gwait(.3); await page.screenshot({ path: `${SP}/fprops_pit.png` });
  // ④ 2층 전망 · 컨베이어 통로 갈고리 레일
  await go(47, -1); await page.screenshot({ path: `${SP}/fprops_2f_gallery.png` });
  await go(76, 0); await page.screenshot({ path: `${SP}/fprops_2f_hooks.png` });
  // ⑤ 1층 건조대 부수기 (주먹) → 육포 → 체력 회복 (무기방은 매 프레임 체력을 채우므로 이 시험 동안 끔)
  const rack1 = info.racks.find(r => r[2] === 0 && r[0] > 4) ?? info.racks[0];
  await go(rack1[0] - 1.6, rack1[1], .6);
  await ev(() => { const g = window.__game; g.__labUpd = g.updateLab; g.updateLab = function () {}; g.player.hp = g.player.maxHp - 60; g.player.facing = 1; });
  await page.screenshot({ path: `${SP}/fprops_rack_before.png` });
  await ev(([x, z]) => { const p = window.__game.player; p.x = x - .95; p.z = z; p.facing = 1; }, rack1);
  let broke = false;
  for (let i = 0; i < 24 && !broke; i++) {
    if (HQ) await ev(([x]) => { const g = window.__game; g.props.find(p => p.kind === 'jerkyRack' && Math.abs(p.x - x) < .1)?.hit(g, 99, 1); }, rack1);   // 고품질: 주먹 대신 바로 부숨 (느려서)
    else { await page.keyboard.press('KeyJ'); await gwait(.18); }
    broke = await ev(([x]) => !window.__game.props.some(p => p.kind === 'jerkyRack' && Math.abs(p.x - x) < .1), rack1);
  }
  await ev(() => { const p = window.__game.player; p.x -= 1.6; });   // 육포가 떨어지는 동안 바로 먹지 않게 물러섬
  await gwait(.15);
  await page.screenshot({ path: `${SP}/fprops_rack_break.png` });
  await gwait(1.2);
  const drop = await ev(() => { const g = window.__game; return { jerky: g.items.filter(i => i.model === 'jerky').map(i => ({ x: +i.x.toFixed(2), z: +i.z.toFixed(2), y: +i.y.toFixed(2), vy: i.vy })), hp: g.player.hp, max: g.player.maxHp }; });
  console.log('1층 건조대 주먹으로 부숨:', broke, JSON.stringify(drop));
  if (!broke) fails.push('주먹으로 육포 건조대가 안 부서짐');
  if (!(drop.jerky.length >= 1 && drop.jerky.length <= 2)) fails.push('인간 육포가 1~2개 떨어지지 않음');
  await page.screenshot({ path: `${SP}/fprops_rack_after.png` });
  // 육포 쪽으로 걸어감 (닿으면 자동으로 먹음)
  const eat = await ev(async () => { const g = window.__game, p = g.player, hp0 = p.hp; g.lastEat = null;
    const it = g.items.find(i => i.model === 'jerky'); if (!it) return { none: true };
    const t0 = g.time; while (!g.lastEat && g.time - t0 < 3) { p.x += (it.x - p.x) * .25; p.z += (it.z - p.z) * .25; await new Promise(r => setTimeout(r, 40)); }
    return { hp0, hp: p.hp, eat: g.lastEat, left: g.items.filter(i => i.model === 'jerky' && !i.remove).length }; });
  console.log('인간 육포 먹기:', JSON.stringify(eat));
  if (!(eat.eat && eat.eat.model === 'jerky' && eat.hp > eat.hp0)) fails.push('인간 육포를 먹어도 체력이 오르지 않음');
  await gwait(.25);
  await page.screenshot({ path: `${SP}/fprops_jerky_eat.png` });
  // ⑥ 2층 건조대: 주먹으로 부서지고 육포가 2층 바닥(높이 3)에 떨어짐
  const rack2 = info.racks.find(r => r[2] > 2.9);
  await go(rack2[0] - .95, rack2[1], .6);
  await ev(() => { window.__game.player.facing = 1; });
  console.log('2층 주인공:', JSON.stringify(await ev(() => { const p = window.__game.player; return { x: p.x, y: p.y, z: p.z, st: p.state }; })));
  let broke2 = false;
  for (let i = 0; i < 24 && !broke2; i++) { if (HQ) await ev(([x]) => { const g = window.__game; g.props.find(p => p.kind === 'jerkyRack' && Math.abs(p.x - x) < .1)?.hit(g, 99, 1); }, rack2); else { await page.keyboard.press('KeyJ'); await gwait(.18); } broke2 = await ev(([x]) => !window.__game.props.some(p => p.kind === 'jerkyRack' && Math.abs(p.x - x) < .1), rack2); }
  await ev(() => { const p = window.__game.player; p.x -= 2; });   // 먹지 않게 물러섬 (육포가 어디에 놓이는지 확인)
  await gwait(1.5);
  const d2 = await ev(() => window.__game.items.filter(i => i.model === 'jerky' && !i.remove).map(i => +i.y.toFixed(2)));
  console.log('2층 건조대:', broke2, JSON.stringify(await ev(() => window.__game.props.filter(p => p.kind === 'jerkyRack').map(p => [p.x, p.y, p.hp]))), '육포 높이', JSON.stringify(d2));
  if (!broke2) fails.push('2층 건조대가 안 부서짐');
  if (!(d2.length && d2.every(y => Math.abs(y - 3) < .05))) fails.push('2층 육포가 2층 바닥에 놓이지 않음');
  await ev(() => { const g = window.__game; g.updateLab = g.__labUpd; delete g.updateLab; });
  await page.screenshot({ path: `${SP}/fprops_2f_rack_after.png` });
  // ⑦ F 키로 원래 무기방 (소품 정리)
  await page.keyboard.press('KeyF'); await page.waitForTimeout(800);
  const back = await ev(() => ({ fp: !!window.__game.stage.factoryProps, racks: window.__game.props.filter(p => p.kind === 'jerkyRack').length }));
  if (back.fp || back.racks) fails.push('무기방 복귀 후에도 공장 소품이 남음');
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
