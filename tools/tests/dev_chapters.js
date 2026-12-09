// [devch] 개발자 챕터 선택 (?dev=1 일 때만, 2026-12-03 기획 '일단은 개발자모드로 진행하고, 챕터를 자유롭게 고를지 여부는 좀 있다가 정하자')
// ① 개발자 모드: 타이틀 [챕터 1~6] 버튼마다 맞는 스테이지(챕터 번호·육포 공장/나이트클럽·보스 종류)·곡·건너뛴 챕터 보상(특성 수·시작 무기·적 강화)
// ② 챕터 4: 꼭대기 앱스 보스 구역으로 옮김 → 여왕 등장 + 여왕 곡 → 처치 → BOSS DOWN!! → CHAPTER 4 클리어 → 아지트 (최고 챕터 기록은 안 오름) → 챕터 5 = 뮤턴트 로봇 공장
// [robotpark] ②-5 챕터 5(뮤턴트 로봇 공장): 천막 격납고 보스 구역 → 뮤턴트 두목 처치 → CHAPTER 5 클리어 → [ch6main] 챕터 6 = 대공동
// [ch6main] ②-6 그 판 그대로 챕터 6 대공동: 둥지 → 트리플 골든 드래곤 → BOSS DOWN!! → [ending] 엔딩 컷신 → CHAPTER 6 클리어 → 챕터 7은 평범한 지역
// ③ 쓰러짐 화면 '이 챕터부터 다시' → 같은 챕터·같은 보상으로 다시 / 아지트(새 게임)에도 챕터 선택 줄
// ④ 개발자 모드 꺼짐(일반 브라우저처럼 webdriver 숨김 + pq_dev 없음): 타이틀·쓰러짐 화면·아지트 어디에도 챕터 선택·다시 버튼 없음
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node dev_chapters.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
(async () => {
  const browser = await chromium.launch();
  const errs = [], fails = [];
  const open = async (noDev = false) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(300000);
    page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
    await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
    await page.addInitScript(() => { window.__flat = true; window.__plays = []; const pl = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__plays.push(this.src.split('/').pop()); return pl.call(this); }; });
    if (noDev) await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); window.__chapterCuts = false; try { localStorage.removeItem('pq_dev'); } catch {} });   // 일반 사용자 브라우저처럼
    await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
    return page;
  };
  // 공통 상태 읽기
  const state = page => page.evaluate(async () => {
    const g = window.__game, r = g.run, C = await import('./js/config.js');
    const e = g.spawnEnemy('grunt', 1), mul = e.maxHp / C.ENEMIES.grunt.hp; e.dead = true; e.remove = true;   // 적 강화 배율 (스테이지 0·난이도 0이면 챕터 배율만)
    return { ch: r.chapter, dev: r.dev?.chapter, factory: !!r.factory, nightclub: !!r.nightclub, robotpark: !!r.robotpark, stageRpark: !!g.stage.rpark, cavern: !!r.cavern, stageCavern: !!g.stage.cavern, boss: r.boss, perks: r.perks.size, weapon: g.player.weapon?.type ?? null,
      bonus: !!g.bonus, stageFactory: !!g.stage.factory, stageClub: !!g.stage.club, zones: g.stage.zones.length, heat: g.heat, hpMul: +mul.toFixed(3),
      info: document.getElementById('stage-info')?.textContent, plays: window.__plays.slice() };
  });

  // ================================================================ ① 개발자 모드: 챕터마다
  const want = {
    1: { factory: false, nightclub: false, perks: 0, weapon: null, mul: 1 },
    2: { factory: false, nightclub: false, perks: 1, weapon: 'bat', bonus: true, music: 'bonus.mp3', mul: 1 },   // [ch2ease] 1회차 챕터 2는 챕터 강화 없음
    3: { factory: true, nightclub: false, perks: 2, weapon: 'machete', boss: 'butcher', music: 'factory.mp3', mul: 1.25 },   // 육포 공장 chMul 1
    4: { factory: false, nightclub: true, perks: 4, weapon: 'katana', boss: 'queen', music: 'nightclub.mp3', mul: 1.5 },     // 나이트클럽 chMul 2
    5: { factory: false, nightclub: false, robotpark: true, perks: 5, weapon: 'katana', boss: 'rp_boss', mul: 1.75 },          // [robotpark] 로봇 공장 chMul 3 · 보스 뮤턴트 두목
    6: { factory: false, nightclub: false, cavern: true, perks: 7, weapon: 'katana', boss: 'tg_dragon', mul: 2 },                                // [cavern] 대공동 (만드는 중) chMul 4
  };
  let page4 = null, page5 = null;   // [robotpark]
  for (const ch of [1, 2, 3, 4, 5, 6]) {   // [robotpark] 5
    const page = await open();
    const btns = await page.evaluate(() => [...document.querySelectorAll('[data-act^="devch"]')].map(b => b.dataset.act));
    if (ch === 1) { console.log('타이틀 챕터 버튼:', btns.join(',')); if (btns.join(',') !== 'devch1,devch2,devch3,devch4,devch5,devch6') fails.push('타이틀에 챕터 선택 버튼 1~6이 없음'); await page.screenshot({ path: `${SP}/devch_title.png` }); }
    await page.click(`[data-act="devch${ch}"]`); await page.waitForTimeout(1500);
    if (ch === 6) {   // [bikeclimb] 챕터 6은 보너스 '대공동으로'부터 → 끝까지 보내고 대공동 확인
      const bk = await page.evaluate(() => window.__game.bonus?.kind);
      if (bk !== 'bike') fails.push('챕터 6: 보너스 스테이지 대공동으로가 먼저 나오지 않음: ' + bk);
      else { await page.evaluate(() => { const b = window.__game.bonus; b.car.x = b.C.holeX - 2; }); for (let k = 0; k < 120 && !(await page.evaluate(() => !!document.querySelector('.bonusres'))); k++) await page.waitForTimeout(100); await page.waitForTimeout(400); for (let i = 0; i < 3; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(700); } await page.waitForTimeout(1500); }
    }
    const s = await state(page), w = want[ch];
    console.log(`챕터 ${ch}:`, JSON.stringify({ ...s, plays: s.plays.join('>') }));
    if (s.ch !== ch || s.dev !== ch) fails.push(`챕터 ${ch}: 챕터 번호 ${s.ch}`);
    if (s.factory !== w.factory || s.nightclub !== w.nightclub || s.stageFactory !== (w.factory && !s.bonus) || s.stageClub !== w.nightclub) fails.push(`챕터 ${ch}: 육포 공장/나이트클럽 표시가 틀림`);
    if (!!w.robotpark !== s.robotpark || !!w.robotpark !== s.stageRpark) fails.push(`챕터 ${ch}: 로봇 공장 표시가 틀림`);   // [robotpark]
    if (!!w.cavern !== s.cavern || !!w.cavern !== s.stageCavern) fails.push(`챕터 ${ch}: 대공동 표시가 틀림`);   // [cavern]
    if (ch === 6 && !/대공동/.test(s.info || '')) fails.push('챕터 6: 스테이지 이름이 대공동이 아님: ' + s.info);   // [cavern]
    if (w.boss && s.boss !== w.boss) fails.push(`챕터 ${ch}: 보스가 ${s.boss}`);
    if (s.perks !== w.perks) fails.push(`챕터 ${ch}: 특성 ${s.perks}개 (기대 ${w.perks})`);
    if (!s.bonus && s.weapon !== w.weapon) fails.push(`챕터 ${ch}: 시작 무기 ${s.weapon} (기대 ${w.weapon})`);
    if (!!w.bonus !== s.bonus) fails.push(`챕터 ${ch}: 보너스 스테이지 ${s.bonus}`);
    if (!s.bonus && Math.abs(s.hpMul - w.mul) > .05) fails.push(`챕터 ${ch}: 적 체력 배율 ${s.hpMul} (기대 ${w.mul})`);
    if (w.music && !s.plays.includes(w.music)) fails.push(`챕터 ${ch}: ${w.music}이 안 나옴`);
    if (ch >= 3) { if (!/STAGE 1\/1/.test(s.info || '')) fails.push(`챕터 ${ch}: 스테이지 정보 ${s.info}`); }
    if (ch === 5 && !/뮤턴트 로봇 공장/.test(s.info || '')) fails.push('챕터 5: 스테이지 이름이 뮤턴트 로봇 공장이 아님: ' + s.info);   // [robotpark]
    if (ch === 4 && !/지옥 나이트클럽/.test(s.info || '')) fails.push('챕터 4: 스테이지 이름이 지옥 나이트클럽이 아님: ' + s.info);
    if (ch === 2) {   // 보너스를 건너뛰면 챕터 2 첫 스테이지 (무기 다시 쥐여 줌)
      await page.evaluate(() => window.__game.bonus.skip());
      for (let k = 0; k < 40 && await page.evaluate(() => !(window.__game.running && !window.__game.bonus)); k++) { await page.keyboard.press('Enter'); await page.waitForTimeout(500); }
      const a = await page.evaluate(() => { const g = window.__game; return { bonus: !!g.bonus, running: g.running, ch: g.run.chapter, weapon: g.player.weapon?.type, info: document.getElementById('stage-info')?.textContent }; });
      console.log(' 보너스 뒤:', JSON.stringify(a));
      if (a.bonus || !a.running || a.ch !== 2 || a.weapon !== 'bat') fails.push('챕터 2 보너스 뒤 첫 스테이지(시작 무기)로 안 감');
    }
    if (ch === 3) {   // ③ 쓰러짐 → '이 챕터부터 다시'
      await page.evaluate(() => { const g = window.__game; g.running = false; g.hooks.onRunEnd(); });
      await page.waitForTimeout(500);
      const btn = await page.evaluate(() => document.querySelector('[data-act="devretry"]')?.textContent);
      console.log(' 쓰러짐 화면 버튼:', btn);
      await page.screenshot({ path: `${SP}/devch_retry.png` });
      if (!btn) fails.push('쓰러짐 화면에 이 챕터부터 다시가 없음');
      else {
        await page.click('[data-act="devretry"]'); await page.waitForTimeout(1500);
        const r = await state(page);
        console.log(' 다시:', JSON.stringify({ ...r, plays: undefined }));
        if (r.ch !== 3 || !r.factory || r.perks !== 2 || r.weapon !== 'machete' || r.boss !== 'butcher') fails.push('이 챕터부터 다시가 같은 챕터·보상으로 시작하지 않음');
      }
      // 아지트(새 게임)에도 챕터 선택 줄
      await page.evaluate(() => { const g = window.__game; g.running = false; g.hooks.onRunEnd(); });
      await page.waitForTimeout(400); await page.keyboard.press('Enter'); await page.waitForTimeout(800);
      const hub = await page.evaluate(() => ({ hub: !document.getElementById('hubui').classList.contains('hidden'), row: [...document.querySelectorAll('#hubui [data-act^="devch"]')].length }));
      console.log(' 아지트:', JSON.stringify(hub));
      await page.screenshot({ path: `${SP}/devch_hub.png` });
      if (!hub.hub || hub.row !== 6) fails.push('아지트에 챕터 선택 줄이 없음');
      const best = await page.evaluate(() => JSON.parse(localStorage.getItem('pixelquest_meta_v1') || '{}').bestChapter || 0);
      if (best) fails.push('개발자 챕터 선택 판이 최고 챕터를 올림: ' + best);
    }
    if (ch === 4) page4 = page; else if (ch === 5) page5 = page; else await page.close();
  }

  // ================================================================ ② 챕터 4: 앱스 여왕 → BOSS DOWN!! → 챕터 클리어 → 아지트
  {
    const page = page4, ev = (f, a) => page.evaluate(f, a);
    await page.screenshot({ path: `${SP}/devch_ch4_start.png` });
    const r = await ev(async () => { const g = window.__game, p = g.player, zs = g.stage.zones, zi = zs.length - 1, z = zs[zi];
      g.zoneIdx = zi; g.lock = null; for (const e of g.enemies) { e.dead = true; e.remove = true; }
      const floorY = g.floorAt(z.cx, 0); p.x = z.trigger + .5; p.z = 0; p.y = floorY; p.groundY = floorY; g.camX = p.x; g.bot.x = p.x - 1; g.bot.y = floorY; g.bot.groundY = floorY;
      p.maxHp = p.hp = 99999;
      let q = null, intro = false; const t0 = performance.now();
      while (performance.now() - t0 < 60000) { await new Promise(r => setTimeout(r, 60)); p.hp = p.maxHp; if (document.querySelector('.bossintro')) intro = true;
        for (const e of g.enemies) if (!e.dead && !e.isBoss) { e.hp = 0; g.kill(e, { dir: 1, knock: 2 }); }
        q = g.enemies.find(e => e.type === 'queen' && !e.dead); if (q && intro) break; }
      return { boss: z.boss, queen: !!q, intro, plays: window.__plays.slice() }; });
    console.log('앱스:', JSON.stringify({ ...r, plays: r.plays.join('>') }));
    if (!r.boss) fails.push('마지막 구역이 보스 구역이 아님');
    if (!r.queen) fails.push('챕터 4 보스 구역에 여왕이 안 나옴');
    if (!r.plays.includes('boss_queen.mp3')) fails.push('여왕 곡(boss_queen)이 안 나옴');
    for (let i = 0; i < 10 && await ev(() => !!document.querySelector('.bossintro')); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(400); }
    await page.screenshot({ path: `${SP}/devch_ch4_queen.png` });
    await ev(async () => { const g = window.__game, q = g.enemies.find(e => e.type === 'queen' && !e.dead), p = g.player; if (!q) return; const { applyHit } = await import('./js/combat.js'); q.interrupt(); q.hp = 5; p.x = q.x - 2; p.z = q.z; applyHit(g, q, { attacker: p, dmg: 50, knock: 3, dir: 1, zone: 'mid', sever: 0, hitstop: 0, shake: 0 }); });
    const fin = await ev(async () => { const g = window.__game, p = g.player, t0 = performance.now();
      while (performance.now() - t0 < 40000) { await new Promise(r => setTimeout(r, 100)); for (const e of g.enemies) if (!e.dead) { e.hp = 0; g.kill(e, { dir: 1, knock: 2 }); }
        if (g.running && !g.lock && g.zoneIdx >= g.stage.zones.length) { p.x = Math.min(p.x + 1.2, g.stage.L - 2); const fy = g.floorAt(p.x, 0); if (fy > -50) { p.y = fy; p.groundY = fy; } p.z = 0; p.hp = p.maxHp; }
        if (document.querySelector('.bonusres')) break; }
      return { tally: document.querySelector('.bonusres h1')?.textContent, sub: document.querySelector('.bonusres .dim')?.textContent, px: +p.x.toFixed(1), L: g.stage.L, zi: g.zoneIdx, lock: !!g.lock }; });
    console.log('결과 화면:', JSON.stringify(fin));
    await page.screenshot({ path: `${SP}/devch_ch4_tally.png` });
    if (fin.tally !== 'BOSS DOWN!!') fails.push('여왕 처치 뒤 BOSS DOWN!! 결과 화면이 안 뜸');
    for (let i = 0; i < 2; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(500); }
    const h1 = await ev(() => document.querySelector('#screen h1')?.textContent);
    console.log('챕터 결과:', h1);
    if (!/CHAPTER 4 클리어/.test(h1 || '')) fails.push('CHAPTER 4 클리어 화면이 안 나옴: ' + h1);
    await page.keyboard.press('Enter'); await page.waitForTimeout(800);
    const hub = await ev(() => ({ hub: !document.getElementById('hubui').classList.contains('hidden'), go: document.querySelector('#hubui .hgo')?.textContent, best: JSON.parse(localStorage.getItem('pixelquest_meta_v1') || '{}').bestChapter || 0 }));
    console.log('아지트:', JSON.stringify(hub));
    if (!hub.hub || !/CHAPTER 5/.test(hub.go || '')) fails.push('챕터 4 클리어 뒤 아지트(다음 CHAPTER 5)로 안 감');
    if (hub.best) fails.push('개발자 챕터 선택 판이 최고 챕터를 올림: ' + hub.best);
    // [robotpark] 챕터 5는 뮤턴트 로봇 공장
    await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
    const c5 = await ev(() => { const g = window.__game; return { ch: g.run.chapter, nightclub: !!g.run.nightclub, club: !!g.stage.club, robotpark: !!g.run.robotpark, rpark: !!g.stage.rpark, biome: g.run.biomes[0], weapon: g.run.devWeapon }; });
    console.log('챕터 5:', JSON.stringify(c5));
    if (c5.ch !== 5 || c5.nightclub || c5.club || c5.weapon || !c5.robotpark || !c5.rpark) fails.push('챕터 4 클리어 뒤 챕터 5가 뮤턴트 로봇 공장이 아님');
    await page.close();
  }

  // ================================================================ [robotpark] ②-5 챕터 5: 천막 격납고 보스 → CHAPTER 5 클리어 → 챕터 6은 평범한 지역
  {
    const page = page5, ev = (f, a) => page.evaluate(f, a);
    const r = await ev(async () => { const g = window.__game, p = g.player, zs = g.stage.zones, zi = zs.length - 1, z = zs[zi];
      g.zoneIdx = zi; g.lock = null; for (const e of g.enemies) { e.dead = true; e.remove = true; }
      p.x = z.trigger + .5; p.z = 0; p.y = 0; p.groundY = 0; g.camX = p.x; g.bot.x = p.x - 1; p.maxHp = p.hp = 99999;
      let b = null; const t0 = performance.now();
      while (performance.now() - t0 < 60000) { await new Promise(r => setTimeout(r, 60)); p.hp = p.maxHp;
        for (const e of g.enemies) if (!e.dead && !e.isBoss) { e.hp = 0; g.kill(e, { dir: 1, knock: 2 }); }
        b = g.enemies.find(e => e.isBoss && !e.dead); if (b) break; }
      return { boss: z.boss, type: b?.type ?? null, n: zs.length }; });
    console.log('천막 격납고:', JSON.stringify(r));
    if (!r.boss || r.n !== 9) fails.push('챕터 5 마지막(9번째) 구역이 보스 구역이 아님');
    if (r.type !== 'rp_boss') fails.push('챕터 5 보스 구역에 뮤턴트 두목이 안 나옴: ' + r.type);
    for (let i = 0; i < 10 && await ev(() => !!document.querySelector('.bossintro')); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(400); }
    await page.screenshot({ path: `${SP}/devch_ch5_boss.png` });
    await ev(async () => { const g = window.__game, b = g.enemies.find(e => e.isBoss && !e.dead), p = g.player; if (!b) return; const { applyHit } = await import('./js/combat.js'); b.interrupt?.(); b.hp = 5; p.x = b.x - 2; p.z = b.z; applyHit(g, b, { attacker: p, dmg: 50, knock: 3, dir: 1, zone: 'mid', sever: 0, hitstop: 0, shake: 0 }); });
    const fin = await ev(async () => { const g = window.__game, p = g.player, t0 = performance.now();
      while (performance.now() - t0 < 40000) { await new Promise(r => setTimeout(r, 100)); for (const e of g.enemies) if (!e.dead) { e.hp = 0; g.kill(e, { dir: 1, knock: 2 }); }
        if (g.running && !g.lock && g.zoneIdx >= g.stage.zones.length) { p.x = Math.min(p.x + 1.2, g.stage.L - 2); p.y = 0; p.groundY = 0; p.z = 0; p.hp = p.maxHp; }
        if (document.querySelector('.bonusres')) break; }
      return { tally: document.querySelector('.bonusres h1')?.textContent, px: +p.x.toFixed(1), L: g.stage.L }; });
    console.log('결과 화면:', JSON.stringify(fin));
    if (fin.tally !== 'BOSS DOWN!!') fails.push('챕터 5 보스 처치 뒤 BOSS DOWN!! 결과 화면이 안 뜸');
    for (let i = 0; i < 2; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(500); }
    const h1 = await ev(() => document.querySelector('#screen h1')?.textContent);
    console.log('챕터 결과:', h1);
    if (!/CHAPTER 5 클리어/.test(h1 || '')) fails.push('CHAPTER 5 클리어 화면이 안 나옴: ' + h1);
    await page.keyboard.press('Enter'); await page.waitForTimeout(800);
    await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
    // [bikeclimb] 챕터 6 앞 보너스 '대공동으로' → 끝까지 보냄
    if (await ev(() => window.__game.bonus?.kind === 'bike')) { await ev(() => { const b = window.__game.bonus; b.car.x = b.C.holeX - 2; }); for (let k = 0; k < 120 && !(await page.evaluate(() => !!document.querySelector('.bonusres'))); k++) await page.waitForTimeout(100); await page.waitForTimeout(400); for (let i = 0; i < 3; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(700); } await page.waitForTimeout(1500); }
    else fails.push('[bikeclimb] 챕터 5 → 6 사이에 보너스 대공동으로가 안 나옴');
    const c6 = await ev(() => { const g = window.__game; return { ch: g.run.chapter, robotpark: !!g.run.robotpark, rpark: !!g.stage.rpark, cavern: !!g.run.cavern, stCavern: !!g.stage.cavern, boss: g.run.boss, zones: g.stage.zones.length, biome: g.run.biomes[0], info: document.getElementById('stage-info')?.textContent }; });
    console.log('챕터 6:', JSON.stringify(c6));
    if (c6.ch !== 6 || c6.robotpark || c6.rpark || !c6.cavern || !c6.stCavern || c6.boss !== 'tg_dragon' || c6.zones !== 11) fails.push('[ch6main] 보통 판 챕터 6이 대공동(용)이 아님: ' + JSON.stringify(c6));
    await page.screenshot({ path: `${SP}/devch_ch6_start.png` });
    // [ch6main] ②-6 둥지로 옮겨 용을 부름 → 처치 → BOSS DOWN!! → CHAPTER 6 클리어 → 챕터 7은 평범한 지역
    const d6 = await ev(async () => { const g = window.__game, p = g.player, zs = g.stage.zones, z = zs[zs.length - 1];
      g.cavernGo(z.trigger - 1); p.maxHp = p.hp = 99999; let d = null, intro = false; const t0 = performance.now();
      while (performance.now() - t0 < 60000) { await new Promise(r => setTimeout(r, 60)); p.hp = p.maxHp; if (document.querySelector('.bossintro')) intro = true; if (g.running && !g.lock && !d) { p.x = Math.min(p.x + .5, z.trigger + 1); p.y = p.groundY = g.floorAt(p.x, p.z); }
        d = g.enemies.find(e => e.def?.tgd && !e.dead); if (d && intro) break; }
      return { boss: z.boss, dragon: !!d, intro, plays: window.__plays.slice(-3) }; });
    console.log('용의 둥지:', JSON.stringify(d6));
    if (!d6.boss || !d6.dragon) fails.push('[ch6main] 챕터 6 마지막 구역에 용이 안 나옴');
    if (!d6.intro) fails.push('[ch6main] 용 등장 소개 화면이 안 나옴');
    if (!d6.plays.includes('boss_dragon.mp3')) fails.push('[dragonmusic] 용 보스 구역에서 boss_dragon.mp3가 안 나옴: ' + d6.plays.join('>'));
    for (let i = 0; i < 10 && await ev(() => !!document.querySelector('.bossintro')); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(400); }
    await page.screenshot({ path: `${SP}/devch_ch6_boss.png` });
    await ev(() => { const g = window.__game, d = g.enemies.find(e => e.def?.tgd && !e.dead); if (d) { d.hp = 0; g.kill(d, { dir: 1, knock: 2 }); } });
    const fin6 = await ev(async () => { const g = window.__game, p = g.player, t0 = performance.now();
      while (performance.now() - t0 < 40000) { await new Promise(r => setTimeout(r, 100)); for (const e of g.enemies) if (!e.dead) { e.hp = 0; g.kill(e, { dir: 1, knock: 2 }); }
        if (g.running && !g.lock && g.zoneIdx >= g.stage.zones.length) { p.x = Math.min(p.x + 1.2, g.stage.L - 2); p.y = p.groundY = g.floorAt(p.x, p.z); p.hp = p.maxHp; }
        if (document.querySelector('.bonusres')) break; }
      return { tally: document.querySelector('.bonusres h1')?.textContent, px: +p.x.toFixed(1), L: g.stage.L }; });
    console.log('챕터 6 결과 화면:', JSON.stringify(fin6));
    if (fin6.tally !== 'BOSS DOWN!!') fails.push('[ch6main] 용 처치 뒤 BOSS DOWN!! 결과 화면이 안 뜸: ' + JSON.stringify(fin6));
    for (let i = 0; i < 2; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(500); }
    // [ending] 용을 쓰러뜨린 뒤 엔딩 컷신 → Esc(카드로) → 아무 키(스텝롤) → 아무 키(끝) → 챕터 결과
    await page.waitForTimeout(1500);
    const endOn = await ev(() => !!document.querySelector('.endscr'));
    if (!endOn) fails.push('[ending] 챕터 6 용 처치 뒤 엔딩 컷신이 안 나옴');
    await page.keyboard.press('Escape'); await page.waitForTimeout(3000);
    await page.keyboard.press('Space'); await page.waitForTimeout(800);
    await page.keyboard.press('Space'); await page.waitForTimeout(800);
    const h6 = await ev(() => document.querySelector('#screen h1')?.textContent);
    console.log('챕터 6 결과:', h6);
    if (!/CHAPTER 6 클리어/.test(h6 || '')) fails.push('[ch6main] CHAPTER 6 클리어 화면이 안 나옴: ' + h6);
    await page.keyboard.press('Enter'); await page.waitForTimeout(800);
    await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
    const c7 = await ev(() => { const g = window.__game; return { ch: g.run.chapter, loop: g.run.loop, cavern: !!g.run.cavern, stCavern: !!g.stage.cavern, robotpark: !!g.run.robotpark, nightclub: !!g.run.nightclub, factory: !!g.run.factory, biome: g.run.biomes[0], boss: g.run.boss }; });
    console.log('챕터 6 다음:', JSON.stringify(c7));
    if (c7.ch !== 1 || c7.loop !== 2 || c7.boss !== 'boss' || c7.cavern || c7.stCavern || c7.robotpark || c7.nightclub || c7.factory) fails.push('[loop] 챕터 6 다음이 CHAPTER 1 (2회차)가 아님: ' + JSON.stringify(c7));
    await page.close();
  }

  // ================================================================ ④ 개발자 모드 꺼짐: 아무것도 안 보임
  {
    const page = await open(true), ev = (f, a) => page.evaluate(f, a);
    const t = await ev(() => ({ dev: window.__game.dev, devch: document.querySelectorAll('[data-act^="devch"], .devch').length, lab: !!document.querySelector('[data-act="lab"]') }));
    console.log('일반 타이틀:', JSON.stringify(t));
    if (t.dev || t.devch || t.lab) fails.push('개발자 모드가 아닌데 챕터 선택/무기방이 보임');
    await page.keyboard.press('Enter'); await page.waitForTimeout(400);
    for (let i = 0; i < 40 && await ev(() => !!document.querySelector('.introscr') || !window.__game.running); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(500); }   // 일반 브라우저는 인트로 컷신이 나옴 → 건너뛰기
    await page.waitForTimeout(1500);
    const run = await ev(() => { const g = window.__game; return { ch: g.run?.chapter, dev: g.run?.dev ?? null, perks: g.run?.perks.size }; });
    console.log('일반 시작:', JSON.stringify(run));
    if (run.ch !== 1 || run.dev || run.perks) fails.push('일반 시작이 챕터 1 새 판이 아님');
    await ev(() => { const g = window.__game; g.running = false; g.hooks.onRunEnd(); }); await page.waitForTimeout(500);
    const d = await ev(() => ({ retry: !!document.querySelector('[data-act="devretry"]'), btns: [...document.querySelectorAll('#screen [data-act]')].map(b => b.dataset.act) }));
    console.log('일반 쓰러짐:', JSON.stringify(d));
    if (d.retry || d.btns.join(',') !== 'hub') fails.push('일반 쓰러짐 화면이 달라짐: ' + d.btns.join(','));
    await page.keyboard.press('Enter'); await page.waitForTimeout(800);
    const h = await ev(() => ({ hub: !document.getElementById('hubui').classList.contains('hidden'), devch: document.querySelectorAll('#hubui [data-act^="devch"]').length }));   // [stagesel] 아지트 왼쪽 아래 칸엔 이제 '스테이지 선택' 버튼이 늘 있음 — 개발자 챕터 버튼만 셈
    console.log('일반 아지트:', JSON.stringify(h));
    if (!h.hub || h.devch) fails.push('일반 아지트에 챕터 선택이 보임');
    await page.close();
  }
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
