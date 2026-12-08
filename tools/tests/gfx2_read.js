// [ps5vis-r] 그래픽 V2 가독성 수치 (같은 멈춘 프레임, 고품질 화면, 난수 고정) — 모든 값이 V1 이상(그림자는 이하)이어야 함
//  char  캐릭터 명암비 — 큰 적(몸 픽셀 = 있을 때와 치웠을 때 달라진 픽셀)의 밝기 상위 20% ÷ 하위 20% · mid 중간 밝기 명암(80% ÷ 40% 지점)
//  shadow 바닥 그림자 — 주인공 해 그림자 자리 바닥 픽셀 밝기(가장 어두운 셋): 주인공이 있을 때 ÷ 치웠을 때 (작을수록 진함) · foot 발 둘레 바닥(반경 0.45~0.7 m) 같은 비율 평균
//  vig   구석 ÷ 가운데 — 화면 오른쪽 위 구석(가로 15%·세로 25%) 평균 밝기 ÷ 주인공 둘레 평균 밝기 (V1과 같아야 — 비네트를 바꾸지 않음)
//  sep   캐릭터 대 배경 밝기 차 — 큰 적 몸 평균 밝기와 둘레(몸 상자를 넓힌 곳의 몸 아닌 픽셀) 평균 밝기의 차 (클수록 떨어져 보임)
//  focus 초점 — 큰 적 몸의 밝기 기울기 평균 ÷ 화면 위쪽 30%(먼 배경) 기울기 평균 (클수록 캐릭터가 또렷하고 배경이 조용함 — 원경 흐림이 올림)
//  V2CFG='{"wet":{"dark":.3}}' = RENDER.v2 값을 바꿔 재기 · MODES=v1,v2,v2-dof (v2-묶음 = 그 묶음만 끈 V2) · GAMEROOT=예전 빌드(그 빌드의 r.v2를 켬) · SHOTS=1이면 out/gfx2_read에 그림
//  실행: NODE_PATH=$(npm root -g) node gfx2_read.js [city,robot,cavern]
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.GAMEROOT || path.resolve(__dirname, '../../static/game'), SP = process.env.OUT || path.join(__dirname, 'out', 'gfx2_read'); fs.mkdirSync(SP, { recursive: true });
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
const MODES = Object.fromEntries((process.env.MODES || 'v1,v2').split(',').map(m => [m, 0]));
(async () => { const b = await chromium.launch(), res = {};
  for (const s of scenes) {
    const p = await SC[s](b); await gwait(p, 1.2); await freeze(p);
    if (process.env.V2CFG) await p.evaluate(v => { const r = window.__game.r, merge = (a, b) => { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) merge(a[k] ??= {}, b[k]); else a[k] = b[k]; } }; merge(r.cfg.v2, v); }, JSON.parse(process.env.V2CFG));   // 값 맞추기: RENDER.v2에 덮어쓰기
    const info = await p.evaluate(() => { const g = window.__game, pl = g.player, e = window.__brute; return { pl: [pl.x, pl.y, pl.z], e: [e.x, e.y, e.z], sun: Array.from(g.r.sunDir) }; });
    // 주인공 몸 상자 · 그림자 지점 (해 반대쪽 바닥, 몸 상자 밖)
    const [px, py, pz] = info.pl, sx = -info.sun[0], sz = -info.sun[2], sl = Math.hypot(sx, sz) || 1, ky = Math.hypot(info.sun[0], info.sun[2]) / Math.max(.2, info.sun[1]);
    const box = await proj(p, [[px - .45, py, pz + .35], [px + .45, py + 1.9, pz + .35], [px - .45, py + 1.9, pz - .35], [px + .45, py, pz - .35]]);
    const bx0 = Math.min(...box.map(q => q[0])), bx1 = Math.max(...box.map(q => q[0])), by0 = Math.min(...box.map(q => q[1])), by1 = Math.max(...box.map(q => q[1]));
    const cand = []; for (let h = .3; h <= 1.7; h += .1) for (const w of [-.15, 0, .15]) { const L = h * ky; cand.push([px + sx / sl * L - sz / sl * w, py + .02, pz + sz / sl * L + sx / sl * w]); }
    const cs = (await proj(p, cand)).filter(q => q[0] < bx0 - 3 || q[0] > bx1 + 3 || q[1] < by0 - 3 || q[1] > by1 + 3);
    const [hc] = await proj(p, [[px, py + .9, pz]]);
    // 발 둘레 바닥 (발밑 그림자 자리): 반경 0.45~0.7 m 고리, 몸 상자 밖만
    const fr = []; for (let a = 0; a < 24; a++) for (const rr of [.45, .58, .7]) { const t = a / 24 * Math.PI * 2; fr.push([px + Math.cos(t) * rr, py + .02, pz + Math.sin(t) * rr * .7]); }
    const fs2 = (await proj(p, fr)).filter(q => q[0] < bx0 - 3 || q[0] > bx1 + 3 || q[1] < by0 - 3 || q[1] > by1 + 3);
    const out = {};
    for (const [m, f] of Object.entries(MODES)) {
      await p.evaluate(m => { const r = window.__game.r, [k, ...off] = m.split('-'); r.v2 = k === 'v2'; r.v2Off = Object.fromEntries(off.map(g => [g, 1])); }, m);
      const A = await grab(p, `${s}_${m}`);
      await p.evaluate(() => { const g = window.__game; g.player.x += 60; window.__brute.x += 60; });
      const B = await grab(p, `${s}_${m}_empty`);
      await p.evaluate(() => { const g = window.__game; g.player.x -= 60; window.__brute.x -= 60; });
      const W = A.w, at = (I, x, y) => { let t = 0, n = 0; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const xx = Math.round(x) + i, yy = Math.round(y) + j; if (xx >= 0 && yy >= 0 && xx < W && yy < A.h) { t += I.L[yy * W + xx]; n++; } } return t / Math.max(1, n); };
      // 바닥 그림자: 가장 어두워진 지점 셋의 평균
      const rs = cs.map(q => at(A, ...q) / Math.max(1, at(B, ...q))).sort((a, b) => a - b), shadow = rs.slice(0, 3).reduce((a, b) => a + b, 0) / Math.max(1, Math.min(3, rs.length));
      const ff = fs2.map(q => at(A, ...q) / Math.max(1, at(B, ...q))), foot = ff.reduce((a, b) => a + b, 0) / Math.max(1, ff.length);   // 발 둘레 평균 (작을수록 진함)
      // 큰 적 몸 픽셀
      const ebox = await proj(p, [[info.e[0] - .7, info.e[1], info.e[2] + .5], [info.e[0] + .7, info.e[1] + 2.6, info.e[2] - .5]]);
      const x0 = Math.max(0, Math.floor(Math.min(ebox[0][0], ebox[1][0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(ebox[0][0], ebox[1][0]))), y0 = Math.max(0, Math.floor(Math.min(ebox[0][1], ebox[1][1]))), y1 = Math.min(A.h - 1, Math.ceil(Math.max(ebox[0][1], ebox[1][1])));
      const body = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * W + x; if (Math.abs(A.L[i] - B.L[i]) > 10 && A.L[i] > 2) body.push(A.L[i]); }
      body.sort((a, b) => a - b); const q = f => { const n = Math.max(1, Math.floor(body.length * .2)); return f ? body.slice(-n) : body.slice(0, n); }, mean = a => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
      const char = mean(q(1)) / Math.max(1, mean(q(0)));
      const pc = f => body[Math.min(body.length - 1, Math.floor(body.length * f))] ?? 0, mid = pc(.8) / Math.max(1, pc(.4));   // 중간 밝기 명암(윤곽선·검은 머리 빼고: 80% ÷ 40% 지점)
      // 캐릭터 대 배경: 몸 평균 ÷ 둘레(상자를 1.6배로 넓힌 곳의 몸 아닌 픽셀) 평균의 차
      const ex = (x1 - x0) * .3, ey = (y1 - y0) * .3, isBody = new Uint8Array(W * A.h);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * W + x; if (Math.abs(A.L[i] - B.L[i]) > 10 && A.L[i] > 2) isBody[i] = 1; }
      let rt = 0, rn = 0; for (let y = Math.max(0, Math.floor(y0 - ey)); y <= Math.min(A.h - 1, y1 + ey); y++) for (let x = Math.max(0, Math.floor(x0 - ex)); x <= Math.min(W - 1, x1 + ex); x++) { const i = y * W + x; if (!isBody[i]) { rt += A.L[i]; rn++; } }
      const sep = Math.abs(mean(body) - rt / Math.max(1, rn));
      // (참고) 몸 안쪽(가장자리 2픽셀 — 윤곽선 자리 — 를 뺀 몸) 평균과 둘레 평균
      let it = 0, iN = 0; for (let y = y0 + 2; y <= y1 - 2; y++) for (let x = x0 + 2; x <= x1 - 2; x++) { let ok = 1; for (let j = -2; j <= 2 && ok; j++) for (let i = -2; i <= 2; i++) if (!isBody[(y + j) * W + x + i]) { ok = 0; break; } if (ok) { it += A.L[y * W + x]; iN++; } }
      const bm = mean(body), im = it / Math.max(1, iN), rm = rt / Math.max(1, rn);
      // 초점: 기울기 평균 (몸 픽셀 ÷ 화면 위쪽 30%)
      const gr = i => Math.abs(A.L[i + 1] - A.L[i]) + Math.abs(A.L[i + W] - A.L[i]);
      let gb = 0, gn = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x; if (isBody[i]) { gb += gr(i); gn++; } }
      let gf = 0, gm = 0; for (let y = 0; y < A.h * .3; y++) for (let x = 0; x < W - 1; x++) { gf += gr(y * W + x); gm++; }
      const focus = (gb / Math.max(1, gn)) / Math.max(.01, gf / gm);
      // 비네트: 오른쪽 위 구석 ÷ 주인공 둘레 (같은 장면이라 모드끼리 비교)
      let ct = 0, cn = 0; for (let y = 0; y < A.h * .25; y++) for (let x = Math.floor(W * .85); x < W; x++) { ct += A.L[y * W + x]; cn++; }
      let mt = 0, mn = 0; for (let y = Math.max(0, Math.round(hc[1]) - 120); y < Math.min(A.h, hc[1] + 120); y++) for (let x = Math.max(0, Math.round(hc[0]) - 160); x < Math.min(W, hc[0] + 160); x++) { mt += A.L[y * W + x]; mn++; }
      out[m] = { char: +char.toFixed(2), mid: +mid.toFixed(2), sep: +sep.toFixed(1), bm: +bm.toFixed(1), im: +im.toFixed(1), rm: +rm.toFixed(1), focus: +focus.toFixed(2), hi: +pc(.9).toFixed(0), shadow: +shadow.toFixed(2), foot: +foot.toFixed(2), vig: +((ct / cn) / Math.max(1, mt / mn)).toFixed(2), bodyPx: body.length, shadowPts: cs.length, mean: +(mt / mn).toFixed(1) };
    }
    res[s] = out; console.log(s, JSON.stringify(out), p.errs.length ? p.errs.slice(0, 2) : '');
    await p.close();
  }
  await b.close();
  fs.writeFileSync(path.join(SP, 'read.json'), JSON.stringify(res, null, 1));
})();
