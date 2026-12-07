// [bikeclimb] 보너스 스테이지 '대공동으로' (챕터 6 앞) — 2026-12-06 사용자 요청
// ① 무기방 Shift+= → 뒤 시점 · 오르막(높이가 계속 오름) · 주인공 오토바이 + 샷건
// ② J 샷건(무한) → 폭주족 날려 버림 골드 · 드럼통 명중 · K 점프로 드럼통 넘기 · L 도발(폭주족이 몰려옴) · 드럼통에 맞으면 오토바이 체력 −1 (폭주족은 때리지 않음)
// ③ 꼭대기 구멍으로 뛰어듦 → 결과 GOOD JOB!! → 무기방 / ④ 본 게임: 챕터 5 → 6으로 넘어갈 때 나오고 끝나면 대공동 첫 스테이지
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node bike_climb.js  (스크린샷 out/bike_*.png, HQ=1이면 고품질 화면)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.wav': 'audio/wav' };
(async () => {
  const browser = await chromium.launch(); const errs = [], fails = [];
  const check = (ok, msg, r) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg + '  ' + JSON.stringify(r ?? '')); };
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(300000);
  page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  if (process.env.HQ) await page.addInitScript(() => { window.__forceHQ = true; }); else await page.addInitScript(() => { window.__flat = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  const ev = f => page.evaluate(f);
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.keyboard.down('Shift'); await page.keyboard.press('Equal'); await page.keyboard.up('Shift'); await page.waitForTimeout(2500);
  let r2; let r = await ev(() => { const g = window.__game, b = g.bonus; return { kind: b?.kind, mounted: g.player.mounted, gun: g.player.weapon?.type, y: b.car.y, x: b.car.x, view: !!b.view }; });
  check(r.kind === 'bike' && r.mounted && r.gun === 'shotgun' && r.view, '① 오토바이 + 샷건 · 뒤 시점', r);
  await page.screenshot({ path: `${SP}/bike_1.png` });
  // ② 쏘기: 폭주족을 앞에 세우고 J
  r = await ev(async () => {
    const g = window.__game, b = g.bonus, c = b.car, wait = s => new Promise(f => setTimeout(f, s * 1000));
    const e = b.spawnBiker(false); e.x = c.x + 6; e.z = c.z; e.road.slot = 6;
    const k0 = b.log.kills, s0 = g.run.scrap;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' })); await wait(.25); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ' }));
    await wait(.5);
    return { kills: b.log.kills - k0, gold: Math.round(g.run.scrap - s0), shots: b.log.shots, dead: e.dead, hp: c.hp };
  });
  check(r.kills >= 1 && r.gold > 0 && r.dead && r.hp === 8, '② 샷건으로 폭주족 날려 버림 (골드, 오토바이 안 다침)', r);
  await page.screenshot({ path: `${SP}/bike_2.png` });
  r = await ev(async () => {
    const g = window.__game, b = g.bonus, c = b.car, wait = s => new Promise(f => setTimeout(f, s * 1000)), key = async (code, s = .1) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); await wait(s); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
    b.drumT = 99; b.bikerT = 99; b.drums.length = 0;
    // 드럼통 명중
    b.drums.push({ x: c.x + 9, z: c.z, y: b.C.at(c.x + 9) + .42, vx: -5, vy: 0, spin: 0 }); b.gunCd = 0;
    await key('KeyJ', .15); await wait(.3);
    const shot = b.log.drumShot, hp0 = c.hp;
    // 점프로 넘기: 실제로 떠오른 뒤 바로 앞에 드럼통 (브라우저 속도와 상관없게 상태로 기다림)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyK' }));
    for (let k = 0; k < 100 && c.hop < .3; k++) await wait(.02);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyK' }));
    const dj = { x: c.x + 2.2, z: c.z, y: b.C.at(c.x + 2.2) + .42, vx: -6, vy: 0, spin: 0 }; b.drums.push(dj);
    for (let k = 0; k < 150 && !dj.dead && !dj.over; k++) await wait(.02);
    await wait(.8);
    const over = b.log.overDrum, hp1 = c.hp, jumps = b.log.jump, at1 = b.log.hitAt;
    // 그냥 맞음
    for (let k = 0; k < 100 && c.air; k++) await wait(.02);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ' })); b.gunCd = 99;   // 산탄이 이 드럼통을 터뜨리지 않게
    for (const e of g.enemies) if (!e.dead && e.road) { e.dead = true; e.remove = true; }
    const dh = { x: c.x + 6, z: c.z, y: b.C.at(c.x + 6) + .42, vx: -6, vy: 0, spin: 0 }; b.drums.push(dh);
    const tr = []; for (let k = 0; k < 100 && !dh.dead && !dh.over; k++) { tr.push([+(dh.x - c.x).toFixed(2), +(dh.z - c.z).toFixed(2), +(dh.y - .42 - c.y).toFixed(2), +c.hop.toFixed(2), c.air]); await wait(.02); } window.__tr = tr;
    await wait(1.2);
    // 도발
    for (let i = 0; i < 2; i++) b.spawnBiker(false);
    await key('KeyL', .08); await wait(.3);
    const angry = g.enemies.filter(e => !e.dead && e.road?.angry > 0).length;
    return { tr: window.__tr.slice(-6), boom: b.log.lastBoom, dhx: +(dh.x - c.x).toFixed(1), why: dh.dead ? "dead" : dh.over ? "over" : "?", chain: b.log.chain, at1, shot, hp0, jumps, over, hp1, hp2: c.hp, taunt: b.log.taunt, angry, y: c.y };
  });
  check(r.shot >= 1, '② 드럼통을 쏴서 터뜨림', r);
  check(r.over >= 1 && r.hp1 === 8, '② 점프로 드럼통을 넘음 (안 다침)', r);
  r2 = await ev(async () => { const b = window.__game.bonus, c = b.car, wait = s => new Promise(f => setTimeout(f, s * 1000)); let peak = 0, bounced = false;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyK' })); await wait(.1); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyK' }));
    for (let k = 0; k < 100; k++) { peak = Math.max(peak, c.hop); if (c.bounceN > 0) bounced = true; await wait(.02); }
    return { peak: +peak.toFixed(2), bounced, z: c.z }; });
  check(r2.peak > 1.2 && r2.bounced, '② 오토바이 점프가 높고 착지에서 통통 튐', r2);   // 계산상 꼭대기 약 2 m — 느린 테스트 브라우저는 0.02초마다 재서 꼭대기를 놓치기도 해서 1.2로
  // [bikeaim] 총구가 정면 · [bikehop] 통통 높이 튀며 오는 드럼통
  r2 = await ev(async () => { const g = window.__game, b = g.bonus, c = b.car, p = g.player, wait = s => new Promise(f => setTimeout(f, s * 1000));
    const a = p.weaponTip(0), t = p.weaponTip(1.1), side = Math.abs(t[2] - a[2]) / Math.hypot(t[0] - a[0], t[2] - a[2]);
    b.drumT = 99; const D = { x: c.x + 60, z: c.z + 2.5, y: b.C.at(c.x + 60) + .42, vx: -4.5, vy: 10, spin: 0, dead: false, hop: true }; b.drums.push(D);
    let hi = 0, lands = 0, up = true; for (let k = 0; k < 250 && !D.dead; k++) { const h = D.y - .42 - b.C.at(D.x); hi = Math.max(hi, h); if (up && D.vy < 0) up = false; if (!up && D.vy > 0) { lands++; up = true; } await wait(.02); }
    return { side: +side.toFixed(2), hi: +hi.toFixed(2), lands }; });
  check(r2.side < .1, '② [bikeaim] 샷건 총구가 정면을 봄', r2);
  check(r2.hi > 1.8 && r2.lands >= 1, '② [bikehop] 통통 높이 튀며 오는 드럼통', r2);
  // [bikereload] 다 쏘면 재장전 (그동안 못 쏨) → 끝나면 다시 가득
  r2 = await ev(async () => { const b = window.__game.bonus, wait = s => new Promise(f => setTimeout(f, s * 1000)); b.ammo = 1; b.reloadT = 0; b.gunCd = 0; const s0 = b.log.shots;
    b.fire(); const r = { ammo: b.ammo, reload: +b.reloadT.toFixed(2) }; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' })); await wait(.5); r.blocked = b.log.shots - s0 === 1;
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ' })); await wait(1.6); r.after = b.ammo; r.done = b.reloadT === 0; return r; });
  check(r2.ammo === 0 && r2.reload > 1 && r2.blocked && r2.done && r2.after === 5, '② [bikereload] 다 쏘면 재장전 · 그동안 못 쏨 · 끝나면 다시 5발', r2);
  check(r.hp2 === 7, '② 드럼통에 맞으면 오토바이 체력 −1', r);
  check(r.taunt === 1 && r.angry >= 2, '② 도발 → 폭주족이 화나서 몰려옴', r);
  await page.screenshot({ path: `${SP}/bike_3.png` });
  // 오르막: 높이가 계속 오름
  r = await ev(async () => { const g = window.__game, b = g.bonus, ys = []; for (let x = 20; x < b.C.holeX; x += 40) ys.push(+b.C.at(x).toFixed(1)); return { ys, top: b.C.topY }; });
  check(r.ys.every((y, i) => !i || y >= r.ys[i - 1]) && r.top > 30, '① 계속 오르막', r);
  // 중간쯤으로 순간이동해 화면 확인 → ③ 꼭대기
  await ev(() => { const b = window.__game.bonus; b.car.x = 200; b.drumT = .2; b.bikerT = .2; });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${SP}/bike_4.png` });
  await ev(() => { const b = window.__game.bonus; b.car.x = b.C.top0 - 22; b.car.hp = 8; });
  await page.waitForTimeout(2600);
  await page.screenshot({ path: `${SP}/bike_5.png` });
  for (let k = 0; k < 60 && !(await ev(() => window.__game.bonus?.launched)); k++) await page.waitForTimeout(100);
  await page.waitForTimeout(300); await page.screenshot({ path: `${SP}/bike_5b.png` });
  r = await ev(() => ({ fade: window.__game.bonus?.fade, launched: window.__game.bonus?.launched }));
  check(r.launched, '③ 끊어진 도로 끝에서 싱크홀로 뛰어듦 [bikedive]', r);
  r = await ev(() => { const s = window.__game.stage.bikePit?.S, b = window.__game.bonus; return { pit: !!s, edge: s && Math.abs(s.cx - s.rr(Math.PI) - b.C.holeX) < .01, deep: s && s.yTop - s.yBot }; });
  check(r.pit && r.edge && r.deep > 100, '③ 싱크홀 가장자리 = 도로 끝, 깊은 대공동', r);
  r = await ev(() => { const b = window.__game.bonus, d = b.pit?.drops || []; return { n: d.length, slabs: d.filter(x => x.kind === 'slab').length, falling: d.length > 0 && d.every(x => x.vy < 8) }; });
  check(r.n >= 10 && r.slabs >= 3 && r.falling, '③ [bikedrop] 상판 조각·돌이 같이 떨어짐', r);
  for (let k = 0; k < 80 && !(await ev(() => !!document.querySelector('.bonusres'))); k++) await page.waitForTimeout(100);
  r = await ev(() => ({ res: !!document.querySelector('.bonusres'), text: document.querySelector('.bonusres h1')?.textContent, reason: window.__game.run.bonusResult?.reason }));
  check(r.res && r.text === 'GOOD JOB!!' && r.reason === 'finish', '③ 구멍으로 뛰어듦 → GOOD JOB!!', r);
  await page.screenshot({ path: `${SP}/bike_6.png` });
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(500); }
  r = await ev(() => ({ lab: !!window.__game.run.lab, bonus: !!window.__game.bonus, mounted: window.__game.player.mounted }));
  check(r.lab && !r.bonus && !r.mounted, '③ 무기방으로 돌아옴 (내림)', r);
  // ④ 본 게임: 챕터 5 → 6
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
  r = await ev(async () => {
    const g = window.__game; g.run.chapter = 5; g.continueRun(g.stats);
    await new Promise(f => setTimeout(f, 800));
    return { kind: g.bonus?.kind, ch: g.run.chapter };
  });
  check(r.kind === 'bike' && r.ch === 6, '④ 챕터 6 시작 전에 오토바이 보너스', r);
  r = await ev(async () => {
    const g = window.__game; g.bonus.car.x = g.bonus.C.holeX - 2;
    await new Promise(f => setTimeout(f, 3500));
    return { res: !!document.querySelector('.bonusres') };
  });
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(700); }
  await page.waitForTimeout(1500);
  r = await ev(() => ({ cavern: !!window.__game.stage.cavern, bonus: !!window.__game.bonus, mounted: window.__game.player.mounted, botHidden: window.__game.bot.hidden, w: window.__game.player.weapon?.type }));
  check(r.cavern && !r.bonus && !r.mounted && !r.botHidden, '④ 끝나면 대공동 첫 스테이지 (내림, 펄리수 다시 나옴)', r);
  check(!errs.length, '오류 없음', errs);
  await browser.close();
  console.log(fails.length ? `\nFAIL ${fails.length}` : '\nALL OK');
  process.exit(fails.length ? 1 : 0);
})();
