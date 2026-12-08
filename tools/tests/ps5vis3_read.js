// [ps5vis-3] 입체감 수치 확인 (사용자 "캐릭터의 입체감은 오히려 옅어진 느낌 · 오른쪽 구석을 어둡게 처리한 필터 느낌이 너무 강하다 · 바닥에 캐릭터의 그림자가 잘 안보여서")
//  같은 멈춘 프레임을 V1 / 2단계 V2(3단계만 끔) / 3단계 V2로 찍어 세 가지를 잼 (고품질 화면):
//   char  캐릭터 명암비 — 큰 적(몸 픽셀 = 있을 때와 치웠을 때 달라진 픽셀)의 밝기 상위 20% ÷ 하위 20%
//   shadow 바닥 그림자 — 주인공 그림자가 지는 바닥 픽셀(해 반대쪽, 몸 밖)의 밝기: 주인공이 있을 때 ÷ 치웠을 때 (작을수록 그림자가 진함)
//   vig   비네트 — 화면 오른쪽 위 구석(가로 15%·세로 25%) 평균 밝기 ÷ 주인공 둘레 평균 밝기
//  실행: NODE_PATH=$(npm root -g) node ps5vis3_read.js [city,robot,cavern]   (SHOTS=1이면 out/ps5vis3_read에 그림)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.GAMEROOT || path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out', 'ps5vis3_read'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.ogg': 'audio/ogg', '.webmanifest': 'application/manifest+json' };
const META = { scrap: 3000, up: {}, runs: 5, wins: 2, botClass: 'attack', seen: ['grunt'], stats: {}, trophies: {}, equip: [], title: null, tutorial: true, bestChapter: 6 };
const scenes = (process.argv[2] || 'city,robot,cavern').split(',');
async function newPage(b) {
  const page = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(600000); page.errs = [];
  page.on('pageerror', e => page.errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') page.errs.push(m.text().slice(0, 300)); });
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(m => { localStorage.setItem('pixelquest_meta_v1', JSON.stringify(m)); localStorage.setItem('pq_gfx2', '1'); window.__forceHQ = true; let sd = 12345; Math.random = () => ((sd = (sd * 1103515245 + 12345) >>> 0) / 4294967296); }, META);   // 같은 배치가 나오게 난수 고정
  await page.goto('http://game.test/index.html?dev=1'); await page.waitForTimeout(2500);
  return page;
}
const hide = page => page.addStyleTag({ content: '#hud,#banner,#labui,#labtags,#texts,#aibox,#help,#helpbar{display:none!important}' });
const gwait = (page, sec) => page.evaluate(async sec => { const g = window.__game, t0 = g.time, T0 = Date.now(); while (g.time - t0 < sec && Date.now() - T0 < 120000) await new Promise(r => setTimeout(r, 30)); }, sec);
// 주인공·큰 적만 남기고 세움 → 멈춤
const setup = (page, x) => page.evaluate(x => {
  const g = window.__game, pl = g.player; pl.maxHp = pl.hp = 99999;
  for (const z of g.stage.zones ?? []) z.trigger = 1e9; g.lock = null; for (const e of g.enemies) { e.dead = true; e.remove = true; }
  if (x != null) { pl.x = x; pl.z = .6; pl.y = pl.groundY = g.floorAt(pl.x, pl.z); g.camX = x; g.camY = pl.y; }
  pl.facing = 1;
  if (g.bot) { g.bot.x = pl.x + 60; }
  const e = g.spawnEnemy('brute', 1); e.x = pl.x + 2.6; e.z = .3; e.y = e.groundY = g.floorAt(e.x, e.z); e.cool = 99; e.think = 99; e.facing = -1;
  window.__brute = e;
}, x);
const freeze = page => page.evaluate(() => { const g = window.__game; g.update = () => {}; g.shakeMag = 0; });
// 화면 좌표 (픽셀)
const proj = (page, pts) => page.evaluate(pts => { const v = window.__game.vp, c = document.querySelector('canvas'), R = c.getBoundingClientRect();
  return pts.map(([x, y, z]) => { const cx = v[0] * x + v[4] * y + v[8] * z + v[12], cy = v[1] * x + v[5] * y + v[9] * z + v[13], cw = v[3] * x + v[7] * y + v[11] * z + v[15];
    return [R.left + (cx / cw * .5 + .5) * R.width, R.top + (1 - (cy / cw * .5 + .5)) * R.height]; }); }, pts);
async function grab(page, name) {
  await page.waitForTimeout(500);
  const buf = await page.screenshot(); if (process.env.SHOTS) fs.writeFileSync(`${SP}/${name}.png`, buf);
  return page.evaluate(async b64 => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data, L = new Float32Array(c.width * c.height);
    for (let i = 0; i < L.length; i++) L[i] = .2126 * d[i * 4] + .7152 * d[i * 4 + 1] + .0722 * d[i * 4 + 2];
    return { w: c.width, h: c.height, L: Array.from(L) }; }, buf.toString('base64'));
}
const SC = {
  async city(b) { const p = await newPage(b);
    await p.evaluate(() => document.querySelector('[data-act="devch1"]').click()); await p.waitForTimeout(2500); await hide(p);
    await p.evaluate(() => { const g = window.__game; g.run.biomes = ['city', 'city']; g.loadStage(0); }); await p.waitForTimeout(2000);
    await setup(p, 20); return p; },
  async robot(b) { const p = await newPage(b);
    await p.evaluate(() => document.querySelector('[data-act="lab"]').click()); await p.waitForTimeout(2000); await hide(p);
    await p.evaluate(() => window.__game.labRobotPark(1)); await p.waitForTimeout(800); await setup(p, 54); return p; },
  async cavern(b) { const p = await newPage(b);
    await p.evaluate(() => document.querySelector('[data-act="lab"]').click()); await p.waitForTimeout(2000); await hide(p);
    await p.evaluate(() => { const g = window.__game; g.labCavern(); g.cavernGo(30); }); await p.waitForTimeout(1500); await setup(p, null); return p; },
};
const MODES = { v1: 0, p2: 0, p3: 0 };
(async () => { const b = await chromium.launch(), res = {};
  for (const s of scenes) {
    const p = await SC[s](b); await gwait(p, 1.2); await freeze(p);
    const info = await p.evaluate(() => { const g = window.__game, pl = g.player, e = window.__brute; return { pl: [pl.x, pl.y, pl.z], e: [e.x, e.y, e.z], sun: Array.from(g.r.sunDir) }; });
    // 주인공 몸 상자 · 그림자 지점 (해 반대쪽 바닥, 몸 상자 밖)
    const [px, py, pz] = info.pl, sx = -info.sun[0], sz = -info.sun[2], sl = Math.hypot(sx, sz) || 1, ky = Math.hypot(info.sun[0], info.sun[2]) / Math.max(.2, info.sun[1]);
    const box = await proj(p, [[px - .45, py, pz + .35], [px + .45, py + 1.9, pz + .35], [px - .45, py + 1.9, pz - .35], [px + .45, py, pz - .35]]);
    const bx0 = Math.min(...box.map(q => q[0])), bx1 = Math.max(...box.map(q => q[0])), by0 = Math.min(...box.map(q => q[1])), by1 = Math.max(...box.map(q => q[1]));
    const cand = []; for (let h = .3; h <= 1.7; h += .1) for (const w of [-.15, 0, .15]) { const L = h * ky; cand.push([px + sx / sl * L - sz / sl * w, py + .02, pz + sz / sl * L + sx / sl * w]); }
    const cs = (await proj(p, cand)).filter(q => q[0] < bx0 - 3 || q[0] > bx1 + 3 || q[1] < by0 - 3 || q[1] > by1 + 3);
    const [hc] = await proj(p, [[px, py + .9, pz]]);
    const out = {};
    for (const [m, f] of Object.entries(MODES)) {
      await p.evaluate(m => { const r = window.__game.r; if (m === 'v1') r.v2 = false; else { r.v2 = true; r.v2Phase1 = m === 'p2' ? { p3: 1 } : false; } }, m);
      const A = await grab(p, `${s}_${m}`);
      await p.evaluate(() => { const g = window.__game; g.player.x += 60; window.__brute.x += 60; });
      const B = await grab(p, `${s}_${m}_empty`);
      await p.evaluate(() => { const g = window.__game; g.player.x -= 60; window.__brute.x -= 60; });
      const W = A.w, at = (I, x, y) => { let t = 0, n = 0; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const xx = Math.round(x) + i, yy = Math.round(y) + j; if (xx >= 0 && yy >= 0 && xx < W && yy < A.h) { t += I.L[yy * W + xx]; n++; } } return t / Math.max(1, n); };
      // 바닥 그림자: 가장 어두워진 지점 셋의 평균
      const rs = cs.map(q => at(A, ...q) / Math.max(1, at(B, ...q))).sort((a, b) => a - b), shadow = rs.slice(0, 3).reduce((a, b) => a + b, 0) / Math.max(1, Math.min(3, rs.length));
      // 큰 적 몸 픽셀
      const ebox = await proj(p, [[info.e[0] - .7, info.e[1], info.e[2] + .5], [info.e[0] + .7, info.e[1] + 2.6, info.e[2] - .5]]);
      const x0 = Math.max(0, Math.floor(Math.min(ebox[0][0], ebox[1][0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(ebox[0][0], ebox[1][0]))), y0 = Math.max(0, Math.floor(Math.min(ebox[0][1], ebox[1][1]))), y1 = Math.min(A.h - 1, Math.ceil(Math.max(ebox[0][1], ebox[1][1])));
      const body = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * W + x; if (Math.abs(A.L[i] - B.L[i]) > 10 && A.L[i] > 2) body.push(A.L[i]); }
      body.sort((a, b) => a - b); const q = f => { const n = Math.max(1, Math.floor(body.length * .2)); return f ? body.slice(-n) : body.slice(0, n); }, mean = a => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
      const char = mean(q(1)) / Math.max(1, mean(q(0)));
      const pc = f => body[Math.min(body.length - 1, Math.floor(body.length * f))] ?? 0, mid = pc(.8) / Math.max(1, pc(.4));   // 중간 밝기 명암(윤곽선·검은 머리 빼고: 80% ÷ 40% 지점)
      // 비네트: 오른쪽 위 구석 ÷ 주인공 둘레 (같은 장면이라 모드끼리 비교)
      let ct = 0, cn = 0; for (let y = 0; y < A.h * .25; y++) for (let x = Math.floor(W * .85); x < W; x++) { ct += A.L[y * W + x]; cn++; }
      let mt = 0, mn = 0; for (let y = Math.max(0, Math.round(hc[1]) - 120); y < Math.min(A.h, hc[1] + 120); y++) for (let x = Math.max(0, Math.round(hc[0]) - 160); x < Math.min(W, hc[0] + 160); x++) { mt += A.L[y * W + x]; mn++; }
      out[m] = { char: +char.toFixed(2), mid: +mid.toFixed(2), hi: +pc(.9).toFixed(0), shadow: +shadow.toFixed(2), vig: +((ct / cn) / Math.max(1, mt / mn)).toFixed(2), bodyPx: body.length, shadowPts: cs.length, mean: +(mt / mn).toFixed(1) };
    }
    res[s] = out; console.log(s, JSON.stringify(out), p.errs.length ? p.errs.slice(0, 2) : '');
    await p.close();
  }
  await b.close();
  fs.writeFileSync(path.join(SP, 'read.json'), JSON.stringify(res, null, 1));
})();
