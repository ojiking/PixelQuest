// [alpha3] 알파3 — 성장 확장 (docs/plans/progression.md) 확인
// ① 스위치 꺼짐 = 예전 표 그대로 (체력 단련 6단계 · 새 줄 없음)
// ② 켜짐: 챕터 5 전엔 7단계·새 줄 잠김 → 챕터 5 클리어 뒤 열림 · 11단계는 2회차부터
// ③ 판 기록: 무기로 처치·절단 → 숙련 경험치·무기 달성도·도감·엽기 전리품 기록 → 쓰러지면 meta.a3로 합쳐짐, 탭 창 셋이 그려짐
// ④ 숙련 보너스는 2회차부터 (1회차: 공격력 그대로, 창에 '2회차부터 적용')
// ⑤ 진 엔딩 판정 (2회차 · 다른 동료 · 나이트클럽 손님 0) → 동료 둘 해금
// ⑥ 동료 둘: 판 시작 때 펄리수 + 전갈 (둘째 동료가 쓰러져도 판이 안 끝남)
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node alpha3.js  (스크린샷 out/alpha3_*.png)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
(async () => {
  const browser = await chromium.launch(); const errs = [], fails = [];
  const check = (ok, msg, r) => { if (!ok) fails.push(msg); console.log((ok ? '  ok  ' : '  FAIL') + ' ' + msg + '  ' + JSON.stringify(r ?? '')); };
  const open = async (meta, a3 = true) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(120000);
    page.on('pageerror', e => errs.push(e.message));
    await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
    await page.addInitScript(([m, a3]) => { window.__flat = true; window.__alpha3 = a3; window.__chapterCuts = false; localStorage.setItem('pq_tut', '1'); if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', 1); localStorage.setItem(a3 ? 'pixelquest_meta_v1' : 'pixelquest_meta_old', JSON.stringify(m)); localStorage.removeItem('pq_arcade_save_v1'); } }, [meta, a3]);
    await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
    return page;
  };
  const base = { scrap: 9000, up: { p_hp: 6, p_pow: 6 }, runs: 5, wins: 4, bestChapter: 4, botClass: 'attack', seen: ['grunt'], stats: {}, trophies: {}, equip: [], title: null, tutorial: true };

  // ① 꺼짐
  let page = await open(base, false);
  const off = await page.evaluate(async () => { const c = await import('./js/config.js'); return { on: c.ALPHA3_ON, hpMax: c.UPGRADES.find(u => u.id === 'p_hp').max, gore: !!c.UPGRADES.find(u => u.id === 'g_gore'), tro: c.TROPHIES.length }; });
  check(!off.on && off.hpMax === 6 && !off.gore && off.tro === 13, '① 스위치 꺼짐: 예전 표 그대로', off);
  await page.close();

  // ② 켜짐 · 챕터 4까지
  page = await open(base);
  const lock = await page.evaluate(async () => {
    const c = await import('./js/config.js'), m = await import('./js/meta.js');
    const meta = m.loadMeta(), U = id => c.UPGRADES.find(u => u.id === id);
    return { on: c.ALPHA3_ON, hpMax: U('p_hp').max, hp7: m.needMet(meta, U('p_hp')), txt: m.needText(meta, U('p_hp')), gore: m.needMet(meta, U('g_gore')), buy: m.buyUpgrade(meta, 'p_hp'), tro: c.TROPHIES.length };
  });
  check(lock.on && lock.hpMax === 15 && !lock.hp7 && /챕터 5/.test(lock.txt) && !lock.gore && !lock.buy && lock.tro > 40, '② 챕터 5 전: 체력 7단계·고어 장인 잠김', lock);
  await page.close();
  page = await open({ ...base, bestChapter: 5 });
  const open5 = await page.evaluate(async () => {
    const c = await import('./js/config.js'), m = await import('./js/meta.js');
    const meta = m.loadMeta(), U = id => c.UPGRADES.find(u => u.id === id);
    const b = []; for (let i = 0; i < 6; i++) b.push(m.buyUpgrade(meta, 'p_hp'));
    return { buys: b, lv: meta.up.p_hp, txt: m.needText(meta, U('p_hp')), gore: m.buyUpgrade(meta, 'g_gore'), start: m.buyUpgrade(meta, 'g_start') };
  });
  check(open5.lv === 10 && open5.buys.join() === 'true,true,true,true,false,false' && /2회차/.test(open5.txt) && open5.gore && open5.start, '② 챕터 5 클리어 뒤: 7~10단계·새 줄 열림, 11단계는 2회차', open5);
  // 아지트 주인공 창
  await page.keyboard.press('Enter'); await page.waitForTimeout(800);
  await page.evaluate(() => { const g = window.__game; g.running = false; g.hooks.onRunEnd(); }); await page.waitForTimeout(500);
  await page.click('[data-act="hub"]'); await page.waitForTimeout(900);
  await page.click('[data-open="hero"]'); await page.waitForTimeout(500);
  const heroP = await page.evaluate(() => ({ groups: [...document.querySelectorAll('.ugroup h3')].map(h => h.textContent), tag: document.querySelector('.hst')?.textContent }));
  check(heroP.groups.includes('슈퍼 맥스 · 고어') && heroP.groups.includes('슈퍼 맥스 · 보급'), '② 주인공 단련 창에 고어·보급 줄', heroP);
  await page.screenshot({ path: `${SP}/alpha3_hero.png` });
  await page.close();

  // ③ 판 기록
  page = await open({ ...base, bestChapter: 5 });
  await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
  const rec = await page.evaluate(async () => {
    const g = window.__game, p = g.player; p.maxHp = p.hp = 9999;
    let n = 0;
    for (let k = 0; k < 600 && n < 6; k++) {
      for (const e of g.enemies) if (!e.dead && e.team === 'enemy' && n < 6) {
        if (n % 2 === 0) { p.carry = null; p.weapon = { type: 'machete', dur: 99 }; g.severPart(e, 'armF', 1, { attacker: p }); e.hp = 0; g.kill(e, { attacker: p, dir: 1, knock: 3 }); }
        else { p.weapon = null; p.carry = { part: 'head' }; e.hp = 1; g.severPart(e, 'head', 1, { attacker: p }); }
        n++;
      }
      if (!g.enemies.some(e => !e.dead && e.team === 'enemy')) g.spawnEnemy('grunt', 1);
      await new Promise(r => setTimeout(r, 50));
    }
    p.carry = null; p.weapon = null;
    return { n, a3: JSON.parse(JSON.stringify(g.run.a3)), stat: { ...g.run.stat } };
  });
  check(rec.a3.xp.blade >= 2 && rec.a3.wpn.machete?.kill >= 2 && rec.a3.wpn.machete.sever >= 2 && rec.a3.xp.gib >= 2 && Object.keys(rec.a3.dex).length >= 1 && rec.stat.kills >= 4 && rec.stat.headbash >= 2, '③ 판 기록: 날붙이 숙련·마체테 달성도·도감·머리를 쓰세요 기록', { xp: rec.a3.xp, wpn: rec.a3.wpn, dex: Object.keys(rec.a3.dex), stat: rec.stat });
  await page.evaluate(() => { const g = window.__game; g.running = false; g.hooks.onRunEnd(); }); await page.waitForTimeout(500);
  const merged = await page.evaluate(async () => { const m = await import('./js/meta.js'); const meta = m.loadMeta(); return { a3: meta.a3, stats: meta.stats }; });
  check(merged.a3.xp.blade >= 2 && merged.a3.wpn.machete.kill >= 2 && merged.stats.headbash >= 1 && merged.stats.mlv_blade === 0, '③ 쓰러지면 meta.a3에 합쳐짐', { xp: merged.a3.xp, headbash: merged.stats.headbash });
  await page.click('[data-act="hub"]'); await page.waitForTimeout(900);
  const tabs = {};
  for (const k of ['trophy', 'mast', 'wpn', 'dex']) {
    await page.evaluate(k => document.querySelector(`[data-open="${k === 'trophy' ? 'trophy' : 'trophy'}"]`)?.click(), k); await page.waitForTimeout(300);
    if (k !== 'trophy') { await page.click(`.a3tabs [data-open="${k}"]`); await page.waitForTimeout(300); }
    tabs[k] = await page.evaluate(() => ({ h: document.querySelector('.panel h1')?.textContent, cards: document.querySelectorAll('.tcard').length, note: document.querySelector('.tnote')?.textContent }));
    await page.screenshot({ path: `${SP}/alpha3_${k}.png` });
  }
  check(tabs.trophy.cards > 40 && tabs.mast.cards === 6 && /2회차부터/.test(tabs.mast.note) && tabs.wpn.cards > 15 && tabs.dex.cards >= 45, '③ 탭 창: 전리품·숙련도(2회차부터 안내)·무기 달성도·도감', tabs);
  await page.close();

  // ④ 숙련 보너스는 2회차부터
  page = await open({ ...base, bestChapter: 6, a3: { xp: { blade: 2000 } } });
  const mast = await page.evaluate(async () => {
    const m = await import('./js/meta.js'), meta = m.loadMeta();
    const s1 = m.computeStats(meta).player.a3; meta.bestLoop = 2; const s2 = m.computeStats(meta).player.a3;
    return { l1: s1.mastPow.blade, l2: s2.mastPow.blade, ok1: s1.loopOk, ok2: s2.loopOk };
  });
  check(mast.l1 === 1 && mast.l2 > 1.1 && mast.l2 <= 1.15 + 1e-9, '④ 숙련 공격력: 1회차 그대로 → 2회차 적용 (최대 +15%)', mast);
  await page.close();

  // ⑤ 진 엔딩
  page = await open({ ...base, bestChapter: 6, endings: { pearl: true }, endingSeen: true, unlocks: { scorpionMate: true }, a3: { endLoop: { 1: 'pearl' } } });
  const te = await page.evaluate(async () => {
    const m = await import('./js/meta.js');
    const a = m.loadMeta(); m.a3NightclubClear(a, 2, 3); const dirty = m.a3Ending(a, 'scorpion', 2);
    const b = m.loadMeta(); b.a3 = { ...b.a3, endLoop: { 1: 'pearl' }, trueEnd: false }; b.unlocks.dualMate = false; m.a3NightclubClear(b, 2, 0); const same = m.a3Ending(b, 'pearl', 2);
    const c = m.loadMeta(); c.a3 = { ...c.a3, endLoop: { 1: 'pearl' }, trueEnd: false }; c.unlocks.dualMate = false; m.a3NightclubClear(c, 2, 0); const ok = m.a3Ending(c, 'scorpion', 2);
    return { dirty: dirty.isTrue, same: same.isTrue, ok: ok.isTrue, newly: ok.newly, dual: !!c.unlocks.dualMate, ncclean: c.stats.ncclean };
  });
  check(!te.dirty && !te.same && te.ok && te.newly && te.dual && te.ncclean >= 1, '⑤ 진 엔딩: 손님 죽임 ✕ · 같은 동료 ✕ · 다른 동료 + 손님 0 = 진 엔딩 → 동료 둘 해금', te);
  await page.close();

  // ⑥ 동료 둘
  page = await open({ ...base, bestChapter: 6, unlocks: { scorpionMate: true, dualMate: true }, mate: 'both', a3: { trueEnd: true } });
  await page.keyboard.press('Enter'); await page.waitForTimeout(1800);
  const dual = await page.evaluate(async () => {
    const g = window.__game;
    const r0 = { b1: g.bot?.constructor.name, b2: g.bot2?.constructor.name, scorp2: !!g.bot2?.scorpMate, inActors: g.actors.includes(g.bot2), pow1: g.stats.bot.power, dp: g.stats.bot.dualPow };
    for (let i = 0; i < 40; i++) await new Promise(r => setTimeout(r, 50));
    g.bot2.hp = 1; g.kill(g.bot2, { dir: 1, knock: 3 });
    await new Promise(r => setTimeout(r, 400));
    return { ...r0, ko: g.bot2.state, running: g.running, endT: g.endTimer ?? 0, dist: Math.abs(g.bot2.x - g.player.x) };
  });
  check(dual.b2 === 'ScorpMate' && dual.scorp2 && dual.inActors && dual.dp === .75 && dual.ko === 'ko' && dual.running && !(dual.endT > 0), '⑥ 동료 둘: 펄리수 + 전갈, 둘 다 공격력 ×0.75, 둘째가 쓰러져도 판 계속', dual);
  await page.screenshot({ path: `${SP}/alpha3_dual.png` });
  // ⑦ [loopend] 엔딩 표시는 그 챕터에서만 — 다음 챕터로 가면 지워져 2회차 챕터 6에서 엔딩·회차 기록이 다시 돎
  const le = await page.evaluate(() => { const g = window.__game, r = g.run;
    Object.assign(r, { endingPlayed: true, endingBranch: 'pearl', endingFirst: true, a3End: { isTrue: false } });
    g.continueRun(g.stats);
    return { played: r.endingPlayed, branch: r.endingBranch, a3End: r.a3End, ch: r.chapter }; });
  check(!le.played && !le.branch && !le.a3End, '⑦ 다음 챕터로 가면 엔딩 표시가 지워짐', le);
  await page.close();

  await browser.close();
  console.log(errs.length ? 'ERRORS: ' + [...new Set(errs)].join(' | ') : 'ERRORS: none');
  console.log(fails.length ? `FAIL ${fails.length}: ${fails.join(' / ')}` : '모두 통과');
})();
