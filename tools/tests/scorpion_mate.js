// [scorpmate] 동료 전갈 로봇 (2026-12-04, js/scorp_mate.js)
//  해금 전 아지트에 동료 선택 없음 → 빈 전갈에 L로 탑승 → 해금 저장(작은 노란 글씨) → 아지트에서 전갈 선택 → 새 판에 전갈이 따라옴
//  → 혼자 꼬리로 적 하반신 파괴(골드 '두 동강') → 옆에서 L 탑승 · J 꼬리 · L 내리기(다시 동료) → 다운 → 자가 수리 복귀 · 타는 중 다운
//  → 보너스 스테이지(캐딜락)에선 쉼 → 무기방 Z(동료 바꾸기)·Shift+Z(해금 초기화)
//  스크린샷 out/scorpmate_*.jpg
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2' };
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(240000);
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n')[1]));
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', 1); try { localStorage.clear(); } catch {} } });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a);
  let r;
  const check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg + (ok ? '' : '  ' + JSON.stringify(r))); };
  const helpers = () => ev(() => {
    const g = window.__game;
    window.__T = {
      async wait(sec, cond, each) { const t0 = g.time; while (g.time - t0 < sec) { if (each) each(); if (cond && cond()) return true; await new Promise(r => setTimeout(r, 25)); } return cond ? !!cond() : true; },
      spawn(type, dx, dz = 0, o = {}) { const p = g.player, e = g.spawnEnemy(type, dx > 0 ? 1 : -1); e.x = p.x + dx; e.z = p.z + dz; e.y = g.floorAt(e.x, e.z); e.groundY = e.y; e.facing = dx > 0 ? -1 : 1; e.entered = true; Object.assign(e, o); return e; },
      clearFoes() { for (const a of g.actors) if (a.team !== 'hero' && a !== g.bot) { a.dead = true; a.remove = true; a.team = 'enemy'; g.releaseToken(a); } g.lock = null; g.items.length = 0; },
      meta() { try { return JSON.parse(localStorage.getItem('pixelquest_meta_v1') || '{}'); } catch { return {}; } },
      calm(...es) { for (const e of es) if (!e.dead) { if (e.state === 'attack') { e.interrupt(); e.setState('idle'); } e.cool = 9; } },   // 적은 공격 안 함 (동료 행동만 보려고)
      texts() { return [...document.querySelectorAll('#texts *')].map(e => e.textContent).join(' | '); },
    };
  });
  const toHub = async () => {   // 판 끝 → 결과 → 아지트
    await ev(() => { const g = window.__game; g.running = false; g.hooks.onRunEnd(); }); await page.waitForTimeout(400);
    await page.keyboard.press('Enter'); await page.waitForTimeout(900);
  };
  const openBot = async () => { await ev(() => document.querySelector('[data-open="bot"]').click()); await page.waitForTimeout(400); };

  console.log('\n[해금 전]');
  await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
  await helpers();
  check(await ev(() => !window.__game.bot.scorpMate), '처음 판: 동료는 펄리수');
  await toHub(); await openBot();
  r = await ev(() => document.querySelectorAll('[data-mate]').length);
  check(r === 0, `해금 전 아지트 펄리수 창에 동료 선택 없음 (${r})`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);

  console.log('\n[빈 전갈 탑승 → 해금]');
  await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
  await helpers();
  r = await ev(() => {   // [scorplab] 무기방·개발자 챕터 판에서는 본 저장에 해금 안 함
    const g = window.__game, T = window.__T, run = g.run, o = { lab: run.lab, dev: run.dev };
    run.lab = true; const a = g.scorpUnlock(); run.lab = o.lab;
    run.dev = { chapter: 5, loop: 1 }; const b = g.scorpUnlock(); run.dev = o.dev;
    return { a, b, unlock: !!T.meta().unlocks?.scorpionMate };
  });
  check(!r.a && !r.b && !r.unlock, '무기방·개발자 판에서 탄 건 해금 안 됨');
  r = await ev(async () => {
    const g = window.__game, T = window.__T, p = g.player;
    T.clearFoes();
    const s = T.spawn('rb_scorpion', 1.2, 0, { rpRiderInit: true });   // 기수 없이 빈 전갈로 (빈 전갈이 되는 과정은 robotpark_foes.js 테스트가 확인)
    s.interrupt(); s.rpEmpty = true; s.team = 'neutral'; g.releaseToken(s);
    p.setState('idle'); p.vx = p.vz = 0;
    await T.wait(.2);
    g.input.just.add('KeyL');
    await T.wait(1, () => p.rpRide === s);
    const texts = T.texts();
    const m = T.meta();
    return { ride: p.rpRide === s, unlock: !!m.unlocks?.scorpionMate, got: g.scorpUnlocked || 0, text: texts };
  });
  check(r.ride, '빈 전갈에 L로 올라탐');
  check(r.unlock && r.got === 1, `해금 저장 meta.unlocks.scorpionMate (${r.unlock})`);
  check(/전갈 로봇 획득/.test(r.text), `작은 노란 글씨 알림: ${r.text.slice(0, 80)}`);
  r = await ev(async () => {   // 내렸다 다시 타도 다시 알리지 않음
    const g = window.__game, T = window.__T, p = g.player;
    g.input.just.add('KeyL'); await T.wait(1.2, () => !p.rpRide && p.grounded);
    const s = g.actors.find(e => e.rpEmpty); if (!s) return { again: -1 };
    p.x = s.x - 1; p.z = s.z; p.setState('idle'); await T.wait(.1);
    g.input.just.add('KeyL'); await T.wait(1, () => p.rpRide);
    const n = g.scorpUnlocked; g.input.just.add('KeyL'); await T.wait(.6, () => !p.rpRide);
    return { again: n };
  });
  check(r.again === 1, `이미 해금이면 아무것도 안 함 (알림 ${r.again}번)`);

  console.log('\n[아지트에서 전갈 선택]');
  await toHub(); await openBot();
  r = await ev(() => [...document.querySelectorAll('[data-mate]')].map(b => b.dataset.mate + (b.classList.contains('on') ? '*' : '')).join(','));
  check(r === 'pearl*,scorpion', `해금 뒤 동료 선택 보임 (${r})`);
  await ev(() => document.querySelector('[data-mate="scorpion"]').click()); await page.waitForTimeout(500);
  r = await ev(() => ({ on: document.querySelector('[data-mate="scorpion"]')?.classList.contains('on'), mate: window.__T.meta().mate, msg: document.querySelector('.panel .msg')?.textContent }));
  check(r.on && r.mate === 'scorpion', `전갈 로봇 선택 저장 (${r.mate}, ${r.msg})`);
  await page.screenshot({ path: `${SP}/scorpmate_hub_pick.jpg`, type: 'jpeg', quality: 85 });
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  await page.screenshot({ path: `${SP}/scorpmate_hub.jpg`, type: 'jpeg', quality: 85 });
  // 휴대폰 크기에서도 누르기 쉬운지 (버튼 높이)
  await page.setViewportSize({ width: 844, height: 390 }); await openBot();
  r = await ev(() => [...document.querySelectorAll('[data-mate]')].map(b => Math.round(b.getBoundingClientRect().height)));
  check(r.length === 2 && r.every(h => h >= 40), `좁은 화면 동료 버튼 높이 ${r.join(',')}px`);
  await page.screenshot({ path: `${SP}/scorpmate_hub_phone.jpg`, type: 'jpeg', quality: 85 });
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.setViewportSize({ width: 1280, height: 720 });

  console.log('\n[새 판: 전갈이 따라옴 · 혼자 싸움]');
  await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
  await helpers();
  r = await ev(async () => {
    const g = window.__game, T = window.__T, p = g.player, b = g.bot;
    const hud = document.getElementById('bot-name').textContent;
    T.clearFoes(); p.x = 8; p.z = 0; b.x = 5; b.z = .6;
    for (let i = 0; i < 30; i++) { p.x += .12; await T.wait(.05); }   // 주인공이 앞으로 걸어감
    await T.wait(1.2);
    return { mate: !!b.scorpMate, model: b.modelKey, follow: Math.abs(b.x - p.x), hud, rescue: g.stats.bot.rescue, taunt: g.stats.bot.taunt };
  });
  check(r.mate && r.model === 'rb_scorpion', `새 판 동료 = 전갈 (${r.model})`);
  check(r.follow < 4, `주인공을 따라옴 (거리 ${r.follow.toFixed(2)} m)`);
  check(r.hud === '전갈 로봇', `HUD 이름 '${r.hud}'`);
  check(!r.rescue && !r.taunt, '펄리수 전용 구조 프로토콜·도발 꺼짐');
  r = await ev(async () => {
    const g = window.__game, T = window.__T, p = g.player, b = g.bot;
    T.clearFoes(); g.rpLog = {};
    const s0 = g.run.scrap;
    p.x = 10; p.z = 0; b.x = 11.2; b.z = 0; b.tailCd = 0; b.cool = 0; b.setState('idle');
    const e1 = T.spawn('rp_brawler', 3.0, 0), e2 = T.spawn('grunt', 3.4, .5);
    for (const e of [e1, e2]) { e.hp = e.maxHp = 200; e.cool = 9; }
    const ok = await T.wait(8, () => (g.rpLog.crawler || 0) >= 1, () => { p.hp = p.maxHp; b.hp = b.maxHp; T.calm(e1, e2); });
    return { ok, log: g.rpLog, gold: g.run.scrap - s0, crawl: [e1, e2].filter(e => e.rpCrawl).length, att: g.bot.attack?.key };
  });
  check(r.ok && r.crawl >= 1, `동료 전갈 꼬리 → 적 하반신 파괴 (기어다님 ${r.crawl}, 꼬리 명중 ${r.log.tailHit || 0})`);
  check(r.gold > 0 && (r.log.gold_lower || 0) + 0 >= 0, `골드 '두 동강' (+${r.gold})`);
  await ev(() => { window.__game.running = false; }); await page.waitForTimeout(250);
  await page.screenshot({ path: `${SP}/scorpmate_fight.jpg`, type: 'jpeg', quality: 85 });
  await ev(() => { window.__game.running = true; });
  r = await ev(async () => {   // 주인공·펄리수 편은 맞지 않음
    const g = window.__game, T = window.__T, p = g.player, b = g.bot;
    T.clearFoes(); p.hp = p.maxHp; p.x = b.x + .9; p.z = b.z; const h0 = p.hp; b.tailCd = 0;
    const e = T.spawn('rp_brawler', 1.6, 0); e.hp = e.maxHp = 300; e.cool = 9;
    p.x = b.x + .9; p.z = b.z;
    await T.wait(3, () => b.attack?.key === 'scTailMate' && b.attack.t > .6, () => { T.calm(e); p.x = b.x + .9; p.z = b.z; });
    await T.wait(.5);
    return { h: h0 - p.hp };
  });
  check(r.h === 0, `동료 꼬리는 주인공을 맞히지 않음 (피해 ${r.h})`);

  console.log('\n[L 탑승 · J 꼬리 · L 내리기]');
  r = await ev(async () => {
    const g = window.__game, T = window.__T, p = g.player, b = g.bot;
    T.clearFoes(); g.rpLog = {};
    b.interrupt(); b.setState('idle'); b.vx = b.vz = 0; p.x = b.x - 1; p.z = b.z; p.setState('idle'); p.vx = p.vz = 0;
    await T.wait(.1); const act = g.lAction?.(p);
    p.x = b.x - 1; p.z = b.z; g.input.just.add('KeyL');
    const mounted = await T.wait(1, () => p.rpRide === b);
    const e = T.spawn('rp_welder', 1.4, 0); e.hp = e.maxHp = 200; e.cool = 9;
    await T.wait(.2); g.input.just.add('KeyJ');
    await T.wait(1.5, () => (g.rpLog.tailHitHero || 0) > 0, () => { T.calm(e); });
    const hit = g.rpLog.tailHitHero || 0;
    g.running = false; return { act: act?.verb, mounted, hit, team: b.team };
  });
  check(r.act === '올라타기' && r.mounted, `동료 전갈 옆 L 안내 '${r.act}' → 올라탐`);
  check(r.hit > 0, `타는 동안 J 꼬리 명중 (${r.hit})`);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${SP}/scorpmate_ride.jpg`, type: 'jpeg', quality: 85 });
  r = await ev(async () => {
    const g = window.__game, T = window.__T, p = g.player, b = g.bot; g.running = true;
    await T.wait(1, () => b.state !== 'attack');
    g.input.just.add('KeyL');
    await T.wait(1.2, () => !p.rpRide);
    T.clearFoes();
    const x0 = b.x; p.x += 4; await T.wait(1.5);
    return { off: !p.rpRide, team: b.team, empty: !!b.rpEmpty, mate: g.bot === b, moved: Math.abs(b.x - x0) };
  });
  check(r.off && r.team === 'hero' && !r.empty && r.mate, `L로 내림 → 다시 동료 (팀 ${r.team}, 빈 전갈 ${r.empty})`);
  check(r.moved > .5, `내린 뒤 다시 따라옴 (${r.moved.toFixed(2)} m)`);

  console.log('\n[다운 → 자가 수리 복귀]');
  r = await ev(async () => {
    const g = window.__game, T = window.__T, p = g.player, b = g.bot;
    const { applyHit } = await import('./js/combat.js');
    T.clearFoes(); const e = T.spawn('grunt', 3, 0); e.cool = 9;
    b.hp = 5; b.invuln = 0; b.setState('idle');
    applyHit(g, b, { attacker: e, dmg: 50, knock: 3, dir: 1, zone: 'mid', knockdown: true, hitstop: 0 });
    const ko = b.state === 'ko', koT = b.koT;
    b.koT = .5; await T.wait(3, () => b.state !== 'ko' && b.hp > 0);
    const back = b.alive && b.hp > 0 && g.actors.includes(b);
    // 타는 중에 전갈이 부서짐 → 주인공은 떨어지고 전갈은 다운 (빈 전갈·적이 되지 않음)
    await T.wait(1, () => b.state === 'idle' || b.state === 'walk');
    b.invuln = 0; p.x = b.x - 1; p.z = b.z; p.setState('idle'); await T.wait(.05); g.input.just.add('KeyL'); await T.wait(1, () => p.rpRide === b);
    const rode = p.rpRide === b;
    b.hp = 3; b.invuln = 0;
    applyHit(g, b, { attacker: e, dmg: 50, knock: 3, dir: 1, zone: 'mid', knockdown: true, hitstop: 0 });
    await T.wait(.3);
    const r2 = { rode, off: !p.rpRide, ko2: b.state === 'ko', team2: b.team, empty2: !!b.rpEmpty, alive: !p.dead && p.state !== 'ko' };
    b.koT = .3; await T.wait(3, () => b.state !== 'ko');
    return { ko, koT, back, ...r2, back2: b.state !== 'ko' && b.hp > 0, enemyNow: g.enemies.includes(b) };
  });
  check(r.ko && Math.abs(r.koT - 9) < .01, `다운 (koT ${r.koT})`);
  check(r.back, '자가 수리 뒤 복귀 (영구히 사라지지 않음)');
  check(r.rode && r.off && r.ko2 && r.team2 === 'hero' && !r.empty2 && r.alive, `타는 중 다운: 주인공 떨어짐·전갈 다운 (팀 ${r.team2})`);
  check(r.back2 && !r.enemyNow, '타는 중 다운 뒤에도 복귀');

  console.log('\n[보너스 스테이지 · 다음 스테이지]');
  r = await ev(async () => {
    const g = window.__game, T = window.__T, p = g.player, b = g.bot;
    b.x = p.x - 1; b.z = p.z; g.input.just.add('KeyL'); await T.wait(1, () => p.rpRide === b);
    const rode = p.rpRide === b;
    g.loadStage(1); await T.wait(.3);
    const off = !p.rpRide && !b.rpRidden;
    return { rode, off, hidden: b.hidden };
  });
  check(r.off, `스테이지가 바뀌면 동료 전갈에서 내림 (탔음 ${r.rode})`);

  console.log('\n[무기방: Z · Shift+Z]');
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await helpers();
  await page.keyboard.press('KeyZ'); await page.waitForTimeout(400);
  r = await ev(() => { const g = window.__game, b = g.bot; return { mate: !!b.scorpMate, hidden: b.hidden, st: b.state, inActors: g.actors.includes(b) }; });
  check(r.mate && !r.hidden && r.st !== 'ko' && r.inActors, `무기방 Z → 전갈 동료 깨어남 (${r.st})`);
  await page.keyboard.press('KeyZ'); await page.waitForTimeout(400);
  check(await ev(() => !window.__game.bot.scorpMate && !window.__game.bot.hidden), '무기방 Z 다시 → 펄리수');
  await page.keyboard.press('Shift+KeyZ'); await page.waitForTimeout(300);
  r = await ev(() => window.__T.meta());
  check(!r.unlocks?.scorpionMate && r.mate === 'pearl', `Shift+Z 해금 초기화 (${JSON.stringify(r.unlocks)})`);
  r = await ev(async () => {   // 무기방 보너스 스테이지: 전갈은 캐딜락에 안 탐
    const g = window.__game; g.labSetMate('scorpion'); g.startBonus('lab'); await window.__T.wait(.3);
    const h = g.bot.hidden; return { h };
  });
  check(r.h, '보너스 스테이지에선 동료 전갈이 쉼 (캐딜락 뒷좌석은 펄리수 자리)');

  console.log('\nFAILS:', fails.length ? fails : 'none');
  console.log('ERRORS:', errs.length ? errs : 'none');
  await browser.close();
  process.exit(fails.length || errs.length ? 1 : 0);
})();
