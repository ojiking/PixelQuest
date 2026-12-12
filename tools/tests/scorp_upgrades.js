// [scorpup] 동료 전갈 업그레이드 한 줄 (2026-12-12): 아지트 창 갈래·자물쇠 · 예전 BFG 저장 옮기기 · 강철 안장 · 돌진 집게(혼자 돌진·Lv4 폭발) · 독침 · 꼬리 회전 · 자가 수리
//  실행: cd tools/tests && NODE_PATH=$(npm root -g) node scorp_upgrades.js   — 스크린샷 out/scorpup_hub*.png
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2' };
const fails = [], errs = [];
const check = (ok, msg, r) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg + '  ' + JSON.stringify(r ?? '')); };
(async () => {
  const browser = await chromium.launch();
  const open = async (meta) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(240000);
    page.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n')[1]));
    await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
    await page.addInitScript(m => { window.__flat = true; window.__chapterCuts = false; if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', 1); localStorage.clear(); localStorage.setItem('pixelquest_meta_v1', JSON.stringify(m)); } }, meta);
    await page.goto('http://game.test/index.html'); await page.waitForTimeout(1300);
    return page;
  };
  const base = { scrap: 9000, runs: 6, wins: 2, bestChapter: 5, tutorial: true, seen: ['grunt'], mate: 'scorpion', unlocks: { scorpionMate: true }, endings: {} };
  const toHubBot = async page => {
    await page.keyboard.press('Enter'); await page.waitForTimeout(1000);
    await page.evaluate(() => { const g = window.__game; g.running = false; g.hooks.onRunEnd(); }); await page.waitForTimeout(500);
    await page.click('[data-act="hub"]'); await page.waitForTimeout(800);
    await page.evaluate(() => document.querySelector('#hubui [data-open="bot"]').click()); await page.waitForTimeout(500);
    return page.evaluate(() => {
      const col = document.querySelectorAll('.matecol')[1];
      return { groups: [...col.querySelectorAll('.ugroup h3')].map(h => h.textContent), cards: [...col.querySelectorAll('.ucard')].map(c => c.querySelector('.un').textContent + (c.classList.contains('need') ? '🔒' : '')),
        meta: JSON.parse(localStorage.getItem('pixelquest_meta_v1')) };
    });
  };

  console.log('\n[엔딩 전 창]');
  let page = await open({ ...base, up: { s_hp: 5, s_pow: 2 } });
  let r = await toHubBot(page);
  check(r.groups.join(',') === '전갈 · 몸,전갈 · 꼬리,전갈 · 탑승,전갈 · 무기', '갈래 넷 (몸·꼬리·탑승·무기)', r.groups);
  check(['강철 안장', '돌진 집게', '독침', '꼬리 회전', '자가 수리 회로'].every(n => r.cards.includes(n)), '새 업그레이드 다섯이 엔딩 전에 살 수 있게', r.cards);
  check(r.cards.includes('전갈 장갑🔒') && r.cards.includes('반응 장갑🔒') && r.cards.includes('BFG 차지 포🔒'), '장갑 6단계·반응 장갑·무기는 자물쇠로 보임', r.cards);
  check(!r.cards.some(c => /중장갑|꼬리 연장|점프 내려찍기/.test(c)), '중장갑·꼬리 연장은 합쳐져 없음 · 점프 내려찍기 없음', r.cards);
  await page.screenshot({ path: `${SP}/scorpup_hub.png` });
  await page.evaluate(() => document.querySelector('[data-buy="s_saddle"]').click()); await page.waitForTimeout(200);
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('pixelquest_meta_v1')).up.s_saddle === 1), '강철 안장 1단계 삼');
  await page.close();

  console.log('\n[예전 BFG 저장 옮기기 · 엔딩 뒤 창]');
  page = await open({ ...base, endings: { scorpion: 1 }, up: { s_hp: 3, s_pow: 5, z_hp: 2, z_tail: 3, z_charge: 1 } });
  r = await toHubBot(page);
  check(r.meta.up.s_hp === 7 && r.meta.up.s_pow === 8 && r.meta.up.z_hp == null && r.meta.up.z_tail == null, '중장갑 2 → 장갑 7 · 꼬리 연장 3 → 꼬리 강화 8', r.meta.up);
  check(!r.cards.some(c => c.endsWith('🔒')), '엔딩 뒤엔 자물쇠 없음', r.cards);
  const st = await page.evaluate(() => { const s = window.__game.stats.bot; return { hp: s.sHp, tail: s.sup?.tail }; });
  await page.screenshot({ path: `${SP}/scorpup_hub_end.png` });
  check(st.hp === 30 * 5 + 40 * 2 && Math.abs(st.tail - 1.45) < 1e-6, '능력치: 체력 +230 · 꼬리 ×1.45 (예전 두 칸 합과 같음)', st);
  await page.close();

  console.log('\n[무기방 Ctrl+Z = 모두 최대]');
  page = await open({ ...base, up: {} });
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.keyboard.press('KeyZ'); await page.waitForTimeout(300);
  await page.keyboard.press('Control+KeyZ'); await page.waitForTimeout(300);
  r = await page.evaluate(() => { const b = window.__game.bot; return { mate: !!b.scorpMate, sup: b.sup, ko: b.koTime, atk: b.dashAtk }; });
  check(r.mate && r.sup.saddle === 3 && r.sup.dash === 3 && r.ko === 4 && r.atk === 'scRam3', '무기방 전갈 업그레이드 최대', r);
  await page.evaluate(() => {
    const g = window.__game;
    window.__T = {
      wait: async (sec, cond, each) => { const t0 = g.time; while (g.time - t0 < sec) { each?.(); if (cond?.()) return true; await new Promise(r => setTimeout(r, 25)); } return cond ? !!cond() : true; },
      spawn(type, dx, dz = 0) { const p = g.player, e = g.spawnEnemy(type, dx > 0 ? 1 : -1); e.x = p.x + dx; e.z = p.z + dz; e.y = g.floorAt(e.x, e.z); e.groundY = e.y; e.facing = dx > 0 ? -1 : 1; e.entered = true; return e; },
      clear() { for (const a of g.actors) if (a.team !== 'hero' && a !== g.bot) { a.dead = true; a.remove = true; a.team = 'enemy'; g.releaseToken(a); } g.lock = null; },
      calm(...es) { for (const e of es) if (!e.dead) { if (e.state === 'attack') { e.interrupt(); e.setState('idle'); } e.cool = 9; } },
    };
    g.labEnemyAttack = false;
  });
  // 혼자 돌진
  r = await page.evaluate(async () => {
    const g = window.__game, T = window.__T, b = g.bot, p = g.player; T.clear(); g.scLog = {};
    b.x = p.x; b.z = p.z; b.vx = 0; b.ramCd = 0; b.tailCd = 9; b.setState('idle');
    const e = T.spawn('grunt', 5.5, 0); e.hp = e.maxHp = 400;
    await T.wait(3, () => (g.scLog.ram || 0) > 0 && e.hp < 400, () => T.calm(e));
    return { ram: g.scLog.ram || 0, hit: 400 - e.hp };
  });
  check(r.ram > 0 && r.hit > 0, '돌진 집게: 동료 혼자 멀리 있는 적에게 돌진해 들이받음', r);
  // 독침 + 꼬리 회전
  r = await page.evaluate(async () => {
    const g = window.__game, T = window.__T, b = g.bot, p = g.player; T.clear(); g.scLog = {};
    b.x = p.x + 3; b.z = p.z; b.vx = 0; b.ramCd = 9; b.tailCd = 0; b.spinCd = 0; b.setState('idle');
    const a = T.spawn('rp_welder', 4.2, 0), c = T.spawn('rp_welder', 1.9, .3); for (const e of [a, c]) { e.hp = e.maxHp = 600; }
    await T.wait(4, () => (g.scLog.spin || 0) > 0 && (g.scLog.poison || 0) > 0, () => T.calm(a, c));
    return { spin: g.scLog.spin || 0, poison: Math.round(g.scLog.poison || 0), pT: Math.max(a.scPoisonT || 0, c.scPoisonT || 0) };
  });
  check(r.spin > 0, '꼬리 회전: 둘러싸이면 두 바퀴', r);
  check(r.poison > 0, '독침: 꼬리에 맞은 적이 독 피해', r);
  // 독살 골드
  r = await page.evaluate(async () => {
    const g = window.__game, T = window.__T, b = g.bot; T.clear(); g.scLog = {};
    const e = T.spawn('grunt', 6, 0); e.hp = 2; e.scPoisonT = 3; e.scPoisonBy = b; e.scPoisonTick = 0; b.ramCd = 9;
    await T.wait(2, () => e.dead, () => T.calm(e));
    return { dead: e.dead, kill: g.scLog.poisonKill || 0, txt: [...document.querySelectorAll('#texts *')].map(x => x.textContent).join('|').includes('독살') };
  });
  check(r.dead && r.kill === 1, '독으로 죽음 → 독살', r);
  // 강철 안장 Lv3: 넘어뜨리기·폭발을 맞아도 안 떨어짐
  r = await page.evaluate(async () => {
    const g = window.__game, T = window.__T, b = g.bot, p = g.player; T.clear(); g.rpLog = {};
    b.interrupt(); b.setState('idle'); b.vx = b.vz = 0; p.x = b.x - 1; p.z = b.z; p.setState('idle');
    await T.wait(.1); g.input.just.add('KeyL'); const m = await T.wait(1, () => p.rpRide === b);
    const e = T.spawn('rp_welder', 1.6, 0); e.cool = 0;
    g.explode(b.x + .5, b.z, 1.5, 6, e, 'enemy');
    await T.wait(1.2);
    const { applyHit } = await import('./js/combat.js');
    applyHit(g, b, { attacker: e, dmg: 30, dir: -1, knock: 8, knockdown: true, zone: 'mid' });
    await T.wait(1);
    const r = { mounted: m, still: p.rpRide === b, hold: g.rpLog.saddleHold || 0, thrown: g.rpLog.thrownOff || 0 };
    g.input.just.add('KeyL'); await T.wait(.6, () => !p.rpRide);
    return r;
  });
  check(r.mounted && r.still && r.thrown === 0, '강철 안장 Lv3: 폭발·넘어뜨리기를 맞아도 안 떨어짐', r);
  // 저장대로(0단계)면 떨어짐
  await page.keyboard.press('Control+KeyZ'); await page.waitForTimeout(300);
  r = await page.evaluate(async () => {
    const g = window.__game, T = window.__T, b = g.bot, p = g.player; T.clear(); g.rpLog = {};
    b.interrupt(); b.setState('idle'); b.vx = b.vz = 0; b.x = p.x + 1; b.z = p.z; p.setState('idle');
    await T.wait(.1); g.input.just.add('KeyL'); const m = await T.wait(1, () => p.rpRide === b);
    const { applyHit } = await import('./js/combat.js');
    applyHit(g, b, { attacker: null, dmg: 10, dir: -1, knock: 8, knockdown: true, zone: 'mid' });
    await T.wait(1);
    return { mounted: m, thrown: g.rpLog.thrownOff || 0, sup: b.sup.saddle };
  });
  check(r.mounted && r.thrown === 1, '업그레이드 없으면 예전처럼 넘어뜨리기에 떨어짐', r);
  // Lv4 폭발 (BFG 전갈 + 최대)
  await page.keyboard.press('KeyX'); await page.waitForTimeout(300);
  r = await page.evaluate(async () => {
    const g = window.__game; g.labScorpUp = false; const b = g.labSetMate('bfg'); return { bfg: !!b.bfg };
  });
  await page.keyboard.press('Control+KeyZ'); await page.waitForTimeout(300);
  r = await page.evaluate(async () => {
    const g = window.__game, T = window.__T, b = g.bot, p = g.player; T.clear(); g.scLog = {};
    b.x = p.x; b.z = p.z; b.vx = 0; b.ramCd = 0; b.tailCd = 9; b.setState('idle'); b.bfgCd = 99;
    const e = T.spawn('grunt', 5, 0); e.hp = e.maxHp = 500;
    await T.wait(3, () => (g.scLog.blast || 0) > 0, () => T.calm(e));
    return { atk: b.dashAtk, blast: g.scLog.blast || 0, ram: g.scLog.ram || 0 };
  });
  check(r.atk === 'scRam4' && r.blast > 0, '돌진 집게 Lv4 (엔딩 뒤): 들이받으면 플라즈마 폭발', r);

  console.log('\nFAILS:', fails.length ? fails : 'none');
  console.log('ERRORS:', errs.length ? errs : 'none');
  await browser.close();
  process.exit(fails.length || errs.length ? 1 : 0);
})();
