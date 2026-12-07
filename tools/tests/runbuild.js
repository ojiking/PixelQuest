// [midperk][perks2][chselect] C안 1단계 — 판 안의 빌드 (2026-12-06 사용자 "c 안으로 가보자. 밸런스에 주의하고" · "한번 깬 챕터는 재플레이시 자유롭게 고를수 있게 해줘")
// ① 깬 챕터 고르기 (개발자 모드 꺼짐): 최고 챕터 3 → 아지트에 [1 2 3]만, 3을 누르면 육포 공장 + 건너뛴 챕터 특성 2개 + 기록은 보통 판
// ② 긴 챕터 중간 특성: 육포 공장에서 구역 3개를 정리하면 특성 고르기 → 고르면 그 자리에서 이어서 (스테이지 그대로)
// ③ 특성 23종·등급 비율 · 새 특성 효과 (영양 보충·가죽 재킷·오뚝이·처형자·시체 폭탄·상자 털이·불꽃 주먹·피의 맛)
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node runbuild.js  (스크린샷 out/runbuild_*.png)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
(async () => {
  const browser = await chromium.launch(); const errs = [], fails = [];
  const check = (ok, msg, r) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg + '  ' + JSON.stringify(r ?? '')); };
  const open = async (meta, noDev) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(240000);
    page.on('pageerror', e => errs.push(e.message));
    await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
    await page.addInitScript(m => { window.__flat = true; if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', 1); localStorage.setItem('pixelquest_meta_v1', JSON.stringify(m)); } }, meta);
    if (noDev) await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); window.__chapterCuts = false; try { localStorage.removeItem('pq_dev'); } catch {} });
    await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
    return page;
  };
  const base = { scrap: 500, up: {}, runs: 5, wins: 3, bestChapter: 3, botClass: 'attack', seen: ['grunt'], stats: {}, trophies: {}, equip: [], title: null };
  // ① 깬 챕터 고르기
  const page = await open(base, true);
  const sel0 = await page.evaluate(() => !document.querySelector('[data-act="stagesel"]')?.disabled);
  await page.click('[data-act="stagesel"]'); await page.waitForTimeout(400);   // [stagesel] 스테이지 선택 화면
  const ttl = await page.evaluate(() => ({ sel0: true, pick: [...document.querySelectorAll('[data-act^="pickch"]:not([disabled])')].map(b => b.dataset.act), locked: document.querySelectorAll('.sscard.locked').length, dev: document.querySelectorAll('[data-act^="devch"]').length }));
  ttl.sel0 = sel0;
  check(ttl.sel0 && ttl.pick.join(',') === 'pickch1,pickch2,pickch3' && ttl.locked === 3 && !ttl.dev, '① 타이틀 스테이지 선택: 깬 챕터 1~3만 열림, 4~6 잠김 (개발자 버튼 없음)', ttl);
  await page.screenshot({ path: `${SP}/runbuild_title.png` });
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  // 아지트(새 게임)에도: 판을 시작했다가 끝냄 → 아지트
  await page.keyboard.press('Enter'); await page.waitForTimeout(1000);
  await page.evaluate(() => { const g = window.__game; g.running = false; g.hooks.onRunEnd(); }); await page.waitForTimeout(600);
  await page.click('[data-act="hub"]'); await page.waitForTimeout(1200);
  await page.click('[data-act="stagesel"]'); await page.waitForTimeout(400);
  const hub = await page.evaluate(() => ({ pick: [...document.querySelectorAll('[data-act^="pickch"]:not([disabled])')].map(b => b.dataset.act), dev: document.querySelectorAll('[data-act^="devch"]').length, hub: !!document.querySelector('.sslist') }));
  check(hub.hub && hub.pick.join(',') === 'pickch1,pickch2,pickch3' && !hub.dev, '① 아지트에도 깬 챕터 1~3', hub);
  await page.screenshot({ path: `${SP}/runbuild_hub.png` });
  await page.click('[data-act="pickch3"]'); await page.waitForTimeout(1500);
  const r1 = await page.evaluate(() => { const g = window.__game; return { ch: g.run.chapter, factory: !!g.run.factory, perks: g.run.perks.size, dev: g.run.dev, picked: g.run.picked, weapon: g.player.weapon?.type }; });
  check(r1.ch === 3 && r1.factory && r1.perks === 2 && !r1.dev && r1.picked === 3, '① 챕터 3 = 육포 공장, 건너뛴 특성 2개, 개발자 표시 없음', r1);
  // ② 중간 특성: 구역 셋 정리
  const r2 = await page.evaluate(async () => {
    const g = window.__game, p = g.player; p.maxHp = p.hp = 9999;
    const z0 = g.zoneIdx;
    for (let k = 0; k < 900 && g.zoneIdx < z0 + 3; k++) {
      for (const e of g.enemies) if (!e.dead && e.team === 'enemy') g.kill(e, { dir: 1, knock: 3 });
      if (g.lock) g.lock.queue.length = 0; else { p.x += 1.2; const fl = g.floorAt(p.x, p.z); if (fl > -90) p.y = fl; }
      await new Promise(r => setTimeout(r, 60));
    }
    for (let k = 0; k < 60 && !document.querySelector('.perk'); k++) await new Promise(r => setTimeout(r, 100));
    return { zone: g.zoneIdx, cards: [...document.querySelectorAll('.perk')].map(b => b.className), title: document.querySelector('.panel h1')?.textContent, stage: g.run.stage, perks: g.run.perks.size };
  });
  check(r2.zone === 3 && r2.cards.length === 3 && /구역 3/.test(r2.title || ''), '② 구역 셋 정리 → 중간 특성 고르기', r2);
  await page.screenshot({ path: `${SP}/runbuild_midperk.png` });
  await page.keyboard.press('Digit1'); await page.waitForTimeout(500);
  const r3 = await page.evaluate(() => { const g = window.__game; return { perks: g.run.perks.size, stage: g.run.stage, zone: g.zoneIdx, screen: !!document.querySelector('.perk'), running: g.running }; });
  check(r3.perks === r2.perks + 1 && r3.stage === r2.stage && r3.zone === 3 && !r3.screen, '② 고르면 그 자리에서 이어서 (스테이지 그대로)', r3);
  await page.close();
  // ③ 특성 효과 (개발자 모드 판)
  const pg = await open({ ...base, bestChapter: 0 });
  await pg.click('[data-act="devch1"]'); await pg.waitForTimeout(1500);
  const r4 = await pg.evaluate(async () => {
    const g = window.__game, p = g.player, C = await import('./js/config.js'), G = await import('./js/game.js'), K = await import('./js/combat.js');
    const out = { n: C.PERKS.length };
    const cnt = { c: 0, r: 0, l: 0 }; for (let i = 0; i < 3000; i++) cnt[G.pickPerks(C.PERKS, 1)[0].tier]++; out.tiers = cnt;
    const spawn = (dx, o = {}) => { const e = g.spawnEnemy('grunt', 1); e.x = p.x + dx; e.z = p.z; e.y = g.floorAt(e.x, e.z); e.groundY = e.y; e.entered = true; e.cool = 99; Object.assign(e, o); return e; };
    const set = ids => { g.run.perks = new Set(ids); };
    // 영양 보충
    set(['snack']); p.maxHp = 200; p.hp = 50; g.eatFood(p, {}); out.snack = p.hp - 50;
    // 가죽 재킷
    const hit = () => ({ attacker: null, dmg: 20, knock: 0, dir: 1, zone: 'mid', sever: 0, hitstop: 0 });
    set([]); p.hp = 150; p.invuln = 0; p.setState('idle'); K.applyHit(g, p, hit()); const d0 = 150 - p.hp;
    set(['jacket']); p.hp = 150; p.invuln = 0; p.setState('idle'); K.applyHit(g, p, hit()); out.jacket = [d0, 150 - p.hp];
    // 오뚝이
    set(['secondwind']); g.run.secondUsed = false; p.hp = 5; p.invuln = 0; p.setState('idle'); K.applyHit(g, p, { ...hit(), dmg: 50 }); out.secondwind = { hp: p.hp, alive: p.alive, used: g.run.secondUsed };
    p.hp = p.maxHp; p.invuln = 0; p.setState('idle');
    // 처형자: 체력 60%인 적 머리를 자름
    const e1 = spawn(1.5); e1.hp = e1.maxHp * .6; set([]); g.severPart(e1, 'head', 1, { attacker: p, mode: 'cut' }); out.headNo = e1.parts.head.alive;
    const e2 = spawn(1.5); e2.hp = e2.maxHp * .6; set(['executioner']); g.severPart(e2, 'head', 1, { attacker: p, mode: 'cut' }); out.headYes = { alive: e2.parts.head.alive, dead: e2.dead };
    // 피의 맛
    const e3 = spawn(1.5); set(['vampire']); p.hp = 100; g.severPart(e3, 'armF', 1, { attacker: p, mode: 'cut' }); out.vampire = p.hp - 100;
    // 시체 폭탄 (확률 1로)
    const ch0 = C.PERK_PICK.corpsebomb.chance; C.PERK_PICK.corpsebomb.chance = 1; set(['corpsebomb']);
    const e4 = spawn(3), e5 = spawn(3.8); const hp5 = e5.hp, php = p.hp = 100; g.kill(e4, { attacker: p, dir: 1, knock: 3 }); out.corpsebomb = { other: hp5 - Math.max(0, e5.hp), hero: php - p.hp }; C.PERK_PICK.corpsebomb.chance = ch0;
    // 상자 털이
    const { Prop } = await import('./js/props.js');
    set([]); let i0 = g.items.length; g.breakProp(new Prop('crate', p.x + 2, p.z), 1); const a = g.items.length - i0;
    set(['looter']); i0 = g.items.length; g.breakProp(new Prop('crate', p.x + 2, p.z), 1); out.looter = [a, g.items.length - i0];
    // 불꽃 주먹
    set(['pyrofist']); const hf = K.buildHit ? null : null;
    const e6 = spawn(.8); const fin = Object.values(C.ATTACKS).find(d => d.finisher && !d.weapon && d.range);
    set(['pyrofist']); out.pyro = !!(K.buildHit && K.buildHit(p, fin, e6).ignite);
    return out;
  });
  console.log('효과:', JSON.stringify(r4));
  check(r4.n === 23, '③ 특성 23종', r4.n);
  check(r4.tiers.l > 150 && r4.tiers.l < 450 && r4.tiers.c > r4.tiers.r, '③ 등급 비율 (전설이 드묾)', r4.tiers);
  check(r4.snack === 45, '③ 영양 보충 30 → 45', r4.snack);
  check(r4.jacket[1] < r4.jacket[0], '③ 가죽 재킷 피해 줄임', r4.jacket);
  check(r4.secondwind.alive && r4.secondwind.used && r4.secondwind.hp > 1, '③ 오뚝이 한 번 버팀', r4.secondwind);
  check(r4.headNo && !r4.headYes.alive && r4.headYes.dead, '③ 처형자: 체력 60%에도 머리 즉사 (없으면 버팀)', { no: r4.headNo, yes: r4.headYes });
  check(r4.vampire === 2, '③ 피의 맛 +2', r4.vampire);
  check(r4.corpsebomb.other > 0 && r4.corpsebomb.hero === 0, '③ 시체 폭탄: 옆 적만 다침', r4.corpsebomb);
  check(r4.looter[1] > r4.looter[0] || r4.looter[1] >= 2, '③ 상자 털이: 더 나옴', r4.looter);
  check(r4.pyro, '③ 불꽃 주먹: 마무리 타에 불', r4.pyro);
  await pg.close();
  console.log(errs.length ? '오류: ' + errs.join(' | ') : '페이지 오류 없음');
  console.log(fails.length ? '실패:\n- ' + fails.join('\n- ') : '통과');
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
