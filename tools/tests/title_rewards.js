// [trophy2] 전리품 개정: 등급 골드 · 이정표 · 옷 색 · 재미 설정 · 진행률 · 예전 저장 소급 · 알파3 끔이면 그대로
// ① 보상표가 모든 전리품을 덮고 등급이 고루 퍼짐 ② 얻으면 골드 한 번만 ③ 예전 저장 소급 한 번 ④ 이정표 → 재미 설정 해금
// ⑤ 옷: 해금된 것만 입힘 · 모델 열쇠 바뀜 · 아지트 주인공이 갈아입음 ⑥ 재미 설정(금빛 발자국·동전 비·머리 로켓) 동작 ⑦ '착한 손님'은 진행률 숫자 없음
// ⑧ 진열대 카드 별·막대·쉬운 것부터, 꾸미기 탭 ⑨ ?a3=0(예전 게임)은 별·탭 없음
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node title_rewards.js   (스크린샷 out/title_rewards_*.png)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
(async () => {
  const browser = await chromium.launch(); const errs = [], fails = [];
  const ok = (c, msg) => { if (!c) fails.push(msg); };
  const open = async (meta, o = {}) => {
    const page = await browser.newPage({ viewport: o.vp || { width: 1280, height: 720 } });
    page.on('pageerror', e => errs.push(e.message));
    await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
    if (meta) await page.addInitScript(([m, key]) => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', 1); localStorage.setItem(key, JSON.stringify(m)); } }, [meta, o.a3off ? 'pixelquest_meta_old' : 'pixelquest_meta_v1']);
    if (o.a3off) await page.addInitScript(() => { window.__alpha3 = false; });
    if (o.hq) await page.addInitScript(() => { window.__forceHQ = true; }); else await page.addInitScript(() => { window.__flat = true; });
    await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
    return page;
  };
  const toHub = async page => {
    await page.keyboard.press('Enter'); await page.waitForTimeout(800);
    await page.evaluate(() => { const g = window.__game; g.running = false; g.hooks.onRunEnd(); }); await page.waitForTimeout(300);
    await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
  };
  const base = { scrap: 0, up: {}, runs: 3, wins: 1, botClass: 'attack', seen: ['grunt'], stats: {}, trophies: { rookie: true }, equip: [], title: null, tutorial: true, a3: {} };

  // ①~④·⑦ 모듈 수준
  const p0 = await open({ ...base, tr: { paid: { rookie: 1 } } });
  const r0 = await p0.evaluate(async () => {
    const C = await import('./js/config.js'), M = await import('./js/meta.js'), T = await import('./js/trophy_rewards.js');
    const out = {};
    out.missing = C.TROPHIES.filter(t => !C.TROPHY_REWARD.list[t.id]).map(t => t.id);
    out.tiers = [1, 2, 3, 4].map(n => C.TROPHIES.filter(t => T.tierOf(t.id) === n).length);
    out.total = C.TROPHIES.length;
    out.badLook = Object.values(C.TROPHY_REWARD.list).filter(i => i.look && !C.OUTFITS[i.look]).length + C.TROPHY_REWARD.milestones.filter(m => m.look && !C.OUTFITS[m.look]).length;
    out.badFun = Object.values(C.TROPHY_REWARD.list).filter(i => i.fun && !C.FUN[i.fun]).length;
    out.funSrc = Object.keys(C.FUN).filter(k => !Object.values(C.TROPHY_REWARD.list).some(i => i.fun === k) && !C.TROPHY_REWARD.milestones.some(m => m.fun === k));   // 모든 재미 설정에 여는 길이 있어야 함
    // ② 골드 한 번
    const m = M.loadMeta(); const s0 = m.scrap;
    m.stats.kills = 100; const got = M.mergeRunStats(m, { stat: {} });
    out.got = got.map(t => t.id || t.name); out.gold1 = m.scrap - s0;
    const s1 = m.scrap; M.mergeRunStats(m, { stat: {} }); out.gold2 = m.scrap - s1;
    out.hasBlack = T.lookOpen(m, 'band_black'); out.hasGold = T.lookOpen(m, 'band_gold');
    T.setOutfit(m, 'band', 'band_gold'); out.badWear = m.tr.outfit.band || null;
    T.setOutfit(m, 'band', 'band_black'); out.colors = T.outfitColors(m);
    // ③ 예전 저장 소급
    localStorage.setItem('pixelquest_meta_v1', JSON.stringify({ scrap: 10, up: {}, stats: { kills: 10000 }, trophies: { rookie: true, butcher: true, tenk: true } }));
    const r = M.loadMeta(); out.retro = r.scrap - 10; out.owed = r.tr.owed; M.saveMeta(r);
    const r2 = M.loadMeta(); out.retro2 = r2.scrap - r.scrap;
    // ④ 이정표 10개 → 동전 비
    const z = M.loadMeta(); const ids = C.TROPHIES.slice(0, 10).map(t => t.id); for (const id of ids) z.trophies[id] = true;
    const before = T.funOpen(z, 'coinRain'); const s2 = z.scrap; const g2 = M.mergeRunStats(z, { stat: {} });
    out.ms = { before, after: T.funOpen(z, 'coinRain'), line: g2.filter(x => x.ms).map(x => x.name), gold: z.scrap - s2 };
    T.toggleFun(z, 'coinRain'); out.funStats = [...M.computeStats(z).fun];
    T.toggleFun(z, 'helium'); out.funLocked = [...M.computeStats(z).fun];   // 잠긴 건 켜지지 않음
    // ⑦ 숨은 규칙
    const gg = C.TROPHIES.find(t => t.id === 'goodguest'); out.ggProg = T.progOf(gg, { ncclean: 0 });
    const w = M.loadMeta(); w.trophies = {}; w.stats = { severs: 120, kills: 40 }; out.soon = T.soonOf(w); out.soon = out.soon && { id: out.soon.t.id, cur: out.soon.cur, n: out.soon.n };
    return out;
  });
  console.log('모듈:', JSON.stringify(r0));
  ok(!r0.missing.length, '보상표에 없는 전리품: ' + r0.missing.join(','));
  ok(r0.tiers.every(n => n >= 6) && r0.tiers[0] >= 12, '등급이 고루 퍼지지 않음 ' + r0.tiers);
  ok(!r0.badLook && !r0.badFun, '보상표의 옷·재미 id가 틀림');
  ok(r0.got.includes('hundred') && r0.gold1 === 30, '백인참 골드 30이 아님');
  ok(r0.gold2 === 0, '같은 전리품 골드를 두 번 줌');
  ok(r0.hasBlack && !r0.hasGold && r0.badWear === null && r0.colors.band === 0x2a2624, '옷 해금·입기 규칙이 틀림');
  ok(r0.retro === 30 + 30 + 300 && r0.owed === r0.retro && r0.retro2 === 0, '예전 저장 소급이 틀림');
  ok(!r0.ms.before && r0.ms.after && r0.ms.line.length === 1 && r0.ms.gold >= 100, '이정표 10개 보상이 틀림');
  ok(r0.funStats.join() === 'coinRain' && r0.funLocked.join() === 'coinRain', '재미 설정 켜기·잠금이 틀림');
  ok(!r0.funSrc.length, '여는 전리품이 없는 재미 설정: ' + r0.funSrc);
  ok(r0.ggProg === null, "'착한 손님' 진행률이 보임");
  ok(r0.soon && r0.soon.id === 'butcher' && r0.soon.cur === 120, "'곧' 후보가 틀림");
  await p0.close();

  // ⑥ 재미 설정 동작 (본 게임 판)
  const p1 = await open(base);
  await p1.evaluate(() => document.querySelector('[data-act="start"]')?.click());
  for (let i = 0; i < 60 && !(await p1.evaluate(() => window.__game?.running && !!window.__game.run && !window.__game.run.lab)); i++) { await p1.keyboard.press('Enter'); await p1.waitForTimeout(300); }
  await p1.evaluate(async () => { window.__goreKey = Object.keys((await import('./js/config.js')).GORE_BONUS)[0]; });
  const r1 = await p1.evaluate(() => {
    const g = window.__game, P = g.player, out = {}; let cnt = 0; const sp = g.debris.spawn.bind(g.debris); g.debris.spawn = (...a) => { cnt++; return sp(...a); };
    const count = f => { cnt = 0; f(); return cnt; };
    P.vx = 8; P.vz = 0; P.grounded = true;
    g.stats.fun = new Set(); out.trailOff = count(() => { if (g.stats.fun.has('goldTrail')) g.funTrail(P, .5); });
    g.stats.fun = new Set(['goldTrail']); out.trailOn = count(() => { if (g.stats.fun.has('goldTrail')) g.funTrail(P, .5); });
    const e = g.actors.find(a => a.team === 'enemy') || P, key = window.__goreKey;
    g.stats.fun = new Set(); out.coinOff = count(() => g.goreBonus(e, key));
    g.stats.fun = new Set(['coinRain']); out.coinOn = count(() => g.goreBonus(e, key));
    return out;
  });
  console.log('재미:', JSON.stringify(r1));
  ok(r1.trailOff === 0 && r1.trailOn > 5, '금빛 발자국이 안 나옴');
  ok(r1.coinOn >= r1.coinOff * 2.5 && r1.coinOff > 0, '동전 비가 안 늘어남');
  // 소두 모드 · 펄리수 대왕 가슴 (그림만 — 판정 그대로)
  const r1b = await p1.evaluate(async () => {
    const g = window.__game, P = g.player, B = g.bot, { headScale } = await import('./js/fun_fx.js');
    g.stats.fun = new Set(); const off = headScale(P);
    g.stats.fun = new Set(['tinyHead', 'bigChest']); const on = headScale(P);
    B.update = () => {}; B.x = P.x + 2; B.z = P.z; B.y = 0;
    const seen = [];
    for (let i = 0; i < 40; i++) { B.y = i < 8 ? i * .15 : Math.max(0, 1.2 - (i - 8) * .3); await new Promise(r => requestAnimationFrame(r)); if (B._chest) seen.push(B._chest.b[0].o[1]); }
    g.stats.fun = new Set();
    return { off, on, frames: seen.length, span: seen.length ? Math.max(...seen) - Math.min(...seen) : 0 };
  });
  console.log('소두·가슴:', JSON.stringify(r1b));
  ok(r1b.off === 1 && r1b.on < .7, '소두 모드 머리 배율이 틀림');
  ok(r1b.frames > 10 && r1b.span > .01, '펄리수 가슴이 안 그려지거나 안 흔들림');
  // [goodguest] 한 회차에서 관객 0명으로 나이트클럽을 깨면 결과 화면에 알려 줌
  await p1.evaluate(() => { const g = window.__game, r = g.run; r.chapter = 4; r.loop = 2; r.stat = { ...(r.stat || {}), innocents: 0 }; g.running = false; g.hooks.onStageClear(true); });
  let gg = '';
  for (let i = 0; i < 8 && !/2회차 나이트클럽을 관객 한 명도/.test(gg); i++) { await p1.keyboard.press('Enter'); await p1.waitForTimeout(500); gg = await p1.evaluate(() => document.getElementById('screen')?.textContent || ''); }
  console.log('착한 손님 알림:', /2회차 나이트클럽을 관객 한 명도/.test(gg));
  ok(/2회차 나이트클럽을 관객 한 명도/.test(gg), '관객 0명으로 깼는데 결과 화면에 알림이 없음');
  await p1.screenshot({ path: `${SP}/title_rewards_goodguest.png` });
  await p1.close();

  // ⑧ 진열대 · 꾸미기 탭 · 아지트 주인공 옷
  const hubMeta = { ...base, stats: { kills: 160, severs: 120, blast: 3, g_homerun: 1 }, trophies: { rookie: true, hundred: true, homer1: true, firstcut: true, demo: true, saw: true, goodguest: true }, a3: { nc: { 1: 0, 2: 3 } }, tr: { paid: { rookie: 1, hundred: 1, homer1: 1, firstcut: 1, demo: 1, saw: 1, goodguest: 1 } } };
  const hp = await open(hubMeta, { hq: true });
  await toHub(hp);
  await hp.evaluate(() => document.querySelector('[data-open="trophy"]')?.click()); await hp.waitForTimeout(400);
  const r2 = await hp.evaluate(() => {
    const cards = [...document.querySelectorAll('.tcard')];
    return { n: cards.length, stars: cards.map(c => (c.querySelector('.tstar')?.textContent || '').length), bars: document.querySelectorAll('.tprog').length,
      reward: cards[0]?.querySelector('.treward')?.textContent, ms: document.querySelectorAll('.tms').length, tab: !!document.querySelector('[data-open="look"]') };
  });
  const ggCard = await hp.evaluate(() => [...document.querySelectorAll('.tcard')].map(c => c.textContent).find(t => t.includes('착한 손님')) || '');
  console.log('착한 손님 카드:', ggCard.replace(/\s+/g, ' ').trim());
  ok(/달성: 1회차/.test(ggCard) && !/2회차/.test(ggCard), '착한 손님 카드에 달성 회차가 틀림 (못 한 회차는 안 보여야 함)');
  console.log('진열대:', JSON.stringify({ ...r2, stars: r2.stars.join('') }));
  ok(r2.n > 60 && r2.bars > 10 && r2.ms === 5 && r2.tab, '진열대 카드·막대·이정표·꾸미기 탭이 없음');
  ok(r2.stars.every((v, i) => i === 0 || v >= r2.stars[i - 1]), '쉬운 것부터 줄 서지 않음');
  await hp.screenshot({ path: `${SP}/title_rewards_shelf.png` });
  await hp.evaluate(() => document.querySelector('[data-open="look"]')?.click()); await hp.waitForTimeout(400);
  await hp.evaluate(() => document.querySelector('[data-outfit="band:band_black"]')?.click()); await hp.waitForTimeout(300);
  await hp.evaluate(() => document.querySelector('[data-fun="headRocket"]')?.click()); await hp.waitForTimeout(300);
  const r3 = await hp.evaluate(() => { const m = JSON.parse(localStorage.getItem('pixelquest_meta_v1')); return { outfit: m.tr.outfit, fun: m.tr.fun, locked: document.querySelectorAll('.ocell.locked').length, cells: document.querySelectorAll('.ocell').length, hero: window.__hideoutObj?.hero?.modelKey }; });
  console.log('꾸미기:', JSON.stringify(r3));
  ok(r3.outfit.band === 'band_black' && r3.fun.headRocket, '옷·재미 설정이 저장되지 않음');
  ok(r3.locked > 15 && r3.cells > 25, '옷장 칸이 모자람');
  await hp.screenshot({ path: `${SP}/title_rewards_look.png` });
  await hp.evaluate(() => document.querySelector('.hub [data-act="hubclose"], .hub .close, [data-act="close"]')?.click()); await hp.keyboard.press('Escape'); await hp.waitForTimeout(900);
  const heroKey = await hp.evaluate(() => window.__hideoutObj?.hero?.modelKey);
  console.log('아지트 주인공:', heroKey);
  ok(/^player#/.test(heroKey || ''), '아지트 주인공이 옷을 안 갈아입음');
  await hp.screenshot({ path: `${SP}/title_rewards_hub.png` });
  // 새 판의 주인공도 같은 옷
  const runKey = await hp.evaluate(async () => (await import('./js/models.js')).heroModelKey());
  ok(runKey === heroKey, '판 주인공 모델 열쇠가 다름');
  await hp.close();

  // 휴대폰 화면 꾸미기 탭
  const mp = await open(hubMeta, { vp: { width: 844, height: 390 } });
  await toHub(mp);
  await mp.evaluate(() => document.querySelector('[data-open="trophy"]')?.click()); await mp.waitForTimeout(400);
  await mp.evaluate(() => document.querySelector('[data-open="look"]')?.click()); await mp.waitForTimeout(400);
  await mp.screenshot({ path: `${SP}/title_rewards_look_mobile.png` });
  await mp.close();

  // ⑨ 알파3 끔
  const op = await open(hubMeta, { a3off: true });
  await toHub(op);
  await op.evaluate(() => document.querySelector('[data-open="trophy"]')?.click()); await op.waitForTimeout(400);
  const r4 = await op.evaluate(() => ({ stars: document.querySelectorAll('.tstar').length, look: !!document.querySelector('[data-open="look"]'), scrap: JSON.parse(localStorage.getItem('pixelquest_meta_old') || '{}').scrap }));
  console.log('알파3 끔:', JSON.stringify(r4));
  ok(!r4.stars && !r4.look, '알파3 끔인데 새 전리품 화면이 보임');
  await op.close();

  console.log(errs.length ? 'errors ' + errs.join(' | ') : 'errors none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(errs.length || fails.length ? 1 : 0);
})();
