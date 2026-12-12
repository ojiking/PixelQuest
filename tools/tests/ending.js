// [ending] 엔딩 (2026-12-06 사용자 설정) 확인
// ① 펄리수 갈래: 개발자 챕터 6 → 둥지 → 트리플 골든 드래곤 처치 → BOSS DOWN!! → 엔딩 컷신(공통 3 + 펄리수 3컷, 자막 넘기기) → HAPPY ENDING 카드
//    → 스텝롤 → CHAPTER 6 클리어(해금 줄) — 저장: endings.pearl·황금 대도끼. 아지트 펄리수 창: 인간형 펄리수 업그레이드·나이트클럽 발전 기금(투자)
//    → 다음 챕터의 동료 = 인간형 펄리수(채찍) — 적을 실제로 때림
// ② 전갈 갈래: 동료 전갈로 같은 길 → HAPPY ENDING!! → endings.scorpion → 동료 전갈 BFG 플라즈마탄이 적을 맞힘
// ③ 무기방: X = 인간형 펄리수 / BFG 전갈, Shift+X = 엔딩만 보기(끝나면 무기방으로)
// 실행: cd tools/tests && NODE_PATH=$(npm root -g) node ending.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const KEY = 'pixelquest_meta_v1';
(async () => {
  const browser = await chromium.launch();
  const errs = [], fails = [];
  const open = async (preMeta = null, a3 = false) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(300000);
    page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()); });
    await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
    if (a3) await page.addInitScript(() => { window.__alpha3 = true; });
    await page.addInitScript(([k, m]) => { window.__flat = true; if (m && !sessionStorage.getItem('__seeded')) { localStorage.setItem(k, JSON.stringify(m)); sessionStorage.setItem('__seeded', '1'); } }, [KEY, preMeta]);
    await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
    return page;
  };
  const metaOf = page => page.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}'), KEY);

  // 챕터 6 → 둥지 → 용 처치 → BOSS DOWN!! 통과 → 엔딩 시작까지
  async function toEnding(page, tag, before = null) {
    const ev = f => page.evaluate(f);
    await page.click('[data-act="devch6"]'); await page.waitForTimeout(1500);
    if (await ev(() => window.__game.bonus?.kind === 'bike')) { await ev(() => window.__game.bonus.skip()); for (let k = 0; k < 60 && !(await ev(() => !!window.__game.stage?.zones?.length && !window.__game.bonus)); k++) await page.waitForTimeout(100); }   // [bikeclimb] 챕터 6 앞 보너스는 건너뜀
    const d6 = await ev(async () => { const g = window.__game, p = g.player, zs = g.stage.zones, z = zs[zs.length - 1];
      g.cavernGo(z.trigger - 1); p.maxHp = p.hp = 99999; let d = null; const t0 = performance.now();
      while (performance.now() - t0 < 60000) { await new Promise(r => setTimeout(r, 60)); p.hp = p.maxHp; if (g.running && !g.lock && !d) { p.x = Math.min(p.x + .5, z.trigger + 1); p.y = p.groundY = g.floorAt(p.x, p.z); }
        d = g.enemies.find(e => e.def?.tgd && !e.dead); if (d && document.querySelector('.bossintro')) break; }
      return { dragon: !!d, bot: g.bot?.scorpMate ? 'scorp' : g.bot?.pearlAndroid ? 'android' : 'pearl' }; });
    console.log(`[${tag}] 둥지:`, JSON.stringify(d6));
    if (!d6.dragon) fails.push(`[${tag}] 용이 안 나옴`);
    for (let i = 0; i < 10 && await ev(() => !!document.querySelector('.bossintro')); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(400); }
    if (before) await ev(before);   // [trueend] 처치 직전 판 상태 바꾸기 (회차 등)
    await ev(() => { const g = window.__game, d = g.enemies.find(e => e.def?.tgd && !e.dead); if (d) { d.hp = 0; g.kill(d, { dir: 1, knock: 2 }); } });
    const fin = await ev(async () => { const g = window.__game, p = g.player, t0 = performance.now();
      while (performance.now() - t0 < 40000) { await new Promise(r => setTimeout(r, 100)); for (const e of g.enemies) if (!e.dead) { e.hp = 0; g.kill(e, { dir: 1, knock: 2 }); }
        if (g.running && !g.lock && g.zoneIdx >= g.stage.zones.length) { p.x = Math.min(p.x + 1.2, g.stage.L - 2); p.y = p.groundY = g.floorAt(p.x, p.z); p.hp = p.maxHp; }
        if (document.querySelector('.bonusres')) break; }
      return document.querySelector('.bonusres h1')?.textContent; });
    if (fin !== 'BOSS DOWN!!') fails.push(`[${tag}] BOSS DOWN!! 결과 화면이 안 뜸: ${fin}`);
    for (let i = 0; i < 2; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(500); }
    await page.waitForTimeout(1500);
    return d6.bot;
  }
  // 컷신을 자막마다 넘기며 끝까지: 컷 수·자막·카드 글씨를 모음
  async function runEnding(page, tag) {
    const ev = f => page.evaluate(f);
    const seen = new Set(), caps = [];
    let card = null, shots = 0;
    for (let i = 0; i < 80; i++) {
      const s = await ev(() => ({ on: !!document.querySelector('.endscr'), img: document.querySelector('.endscr .icut:last-child')?.style.backgroundImage ?? '', cap: (document.querySelector('.endscr .iwho')?.textContent ?? '') + '|' + (document.querySelector('.endscr .itext')?.textContent ?? ''), card: document.querySelector('.endscr .endcard:not(.hidden) h1')?.textContent ?? null, more: !!document.querySelector('.endscr .endmore:not(.hidden)'), roll: !!document.querySelector('.endscr .staffroll:not(.hidden)') }));
      if (!s.on) break;
      if (s.img) { const k = s.img.match(/ending\/(\w+)/)?.[1]; if (k && !seen.has(k)) { seen.add(k); if (shots < 3 || /happy/.test(k)) { await page.waitForTimeout(1400); await page.screenshot({ path: `${SP}/ending_${tag}_${k}.png` }); shots++; } } }
      if (s.cap.length > 1 && caps[caps.length - 1] !== s.cap) caps.push(s.cap);
      if (s.card) { card = s.card; if (!s.more) { await page.waitForTimeout(600); continue; } await page.screenshot({ path: `${SP}/ending_${tag}_card.png` }); }
      if (s.roll) { await page.waitForTimeout(3000); await page.screenshot({ path: `${SP}/ending_${tag}_roll.png` }); await page.keyboard.press('Space'); await page.waitForTimeout(800); break; }
      await page.keyboard.press('Space'); await page.waitForTimeout(350);
    }
    console.log(`[${tag}] 엔딩 컷:`, [...seen].join(','), '· 카드:', card); console.log(`[${tag}] 자막:`, caps.map(c => c.replace(/\|/, ': ')).join(' / '));
    return { cuts: [...seen], card, caps };
  }

  // ================================================================ ① 펄리수 갈래
  {
    const page = await open();
    const ev = f => page.evaluate(f);
    const bot = await toEnding(page, 'pearl');
    if (bot !== 'pearl') fails.push('① 동료가 펄리수가 아님: ' + bot);
    const r = await runEnding(page, 'pearl');
    if (r.cuts.join(',') !== 'e1_slain,e2_cell,e3_hope,p1_wake,p2_body,p3_dream,p4_happy') fails.push('① 펄리수 엔딩 컷 순서가 다름: ' + r.cuts.join(','));
    if (r.card !== 'HAPPY ENDING') fails.push('① 카드 글씨: ' + r.card);
    if (!r.caps.some(c => /오… 오빠/.test(c)) || !r.caps.some(c => /세계 최고의 나이트클럽/.test(c))) fails.push('① 펄리수 대사가 안 나옴');
    const h = await ev(() => ({ h1: document.querySelector('#screen h1')?.textContent, unlock: document.querySelector('.endunlock')?.textContent }));
    console.log('① 결과:', JSON.stringify(h));
    if (!/CHAPTER 6 클리어/.test(h.h1 || '') || !/인간형 펄리수/.test(h.unlock || '')) fails.push('① 엔딩 뒤 챕터 결과·해금 줄: ' + JSON.stringify(h));
    await page.screenshot({ path: `${SP}/ending_pearl_result.png` });
    let m = await metaOf(page);
    console.log('① 저장:', JSON.stringify({ endings: m.endings, goldAxe: m.unlocks?.goldAxe, endingSeen: m.endingSeen }));
    if (!m.endings?.pearl || !m.unlocks?.goldAxe || m.endings?.scorpion) fails.push('① 저장이 틀림');
    // 아지트 펄리수 창: 인간형 업그레이드·기금
    await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
    await ev(() => { const b = document.querySelector('#hubui [data-open="bot"]'); b?.click(); });
    await page.waitForTimeout(600);
    const hub = await ev(() => ({ groups: [...document.querySelectorAll('.ugroup h3')].map(h => h.textContent), fund: !!document.querySelector('.fund'), cls: !!document.querySelector('[data-cls]') }));
    console.log('① 펄리수 창:', JSON.stringify(hub));
    if (!hub.groups.includes('인간형 펄리수') || !hub.fund || hub.cls) fails.push('① 펄리수 창에 인간형 업그레이드·기금이 없음: ' + JSON.stringify(hub));
    await page.screenshot({ path: `${SP}/ending_pearl_hub.png` });
    await page.close();
  }

  // ================================================================ ② 전갈 갈래 + 인간형 펄리수 기록을 이어받은 저장
  {
    const page = await open({ scrap: 1200, up: {}, mate: 'scorpion', unlocks: { scorpionMate: true }, endings: {}, ncFund: 0 });
    const ev = f => page.evaluate(f);
    const bot = await toEnding(page, 'scorp');
    if (bot !== 'scorp') fails.push('② 동료가 전갈이 아님: ' + bot);
    const r = await runEnding(page, 'scorp');
    if (r.cuts.join(',') !== 'e1_slain,e2_cell,e3_hope,s1_bfg,s2_smirk,s3_happy') fails.push('② 전갈 엔딩 컷 순서가 다름: ' + r.cuts.join(','));
    if (r.card !== 'HAPPY ENDING!!') fails.push('② 카드 글씨: ' + r.card);
    if (!r.caps.some(c => /코드네임 BFG/.test(c)) || !r.caps.some(c => /세계 정복/.test(c))) fails.push('② 전갈 대사가 안 나옴');
    const m = await metaOf(page);
    console.log('② 저장:', JSON.stringify({ endings: m.endings, goldAxe: m.unlocks?.goldAxe }));
    if (!m.endings?.scorpion || m.endings?.pearl) fails.push('② 저장이 틀림');
    // 아지트 동료 창 → BFG 업그레이드 · 하나 사 봄
    await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
    await ev(() => document.querySelector('#hubui [data-open="bot"]')?.click()); await page.waitForTimeout(500);
    const hub = await ev(() => ({ groups: [...document.querySelectorAll('.ugroup h3')].map(h => h.textContent), fund: !!document.querySelector('.fund') }));
    console.log('② 동료 창:', JSON.stringify(hub));
    if (!(hub.groups.includes('전갈 로봇 BFG') || hub.groups.includes('전갈 · 무기')) || hub.fund) fails.push('② 동료 창에 BFG 업그레이드가 없음(또는 기금이 보임): ' + JSON.stringify(hub));
    await ev(() => document.querySelector('[data-buy="z_charge"]')?.click()); await page.waitForTimeout(300);
    await page.screenshot({ path: `${SP}/ending_scorp_hub.png` });
    const m2 = await metaOf(page);
    if (m2.up?.z_charge !== 1) fails.push('② BFG 차지 포를 못 삼: ' + JSON.stringify(m2.up));
    await page.close();
  }

  // ================================================================ ③ 다음 판: 인간형 펄리수 · BFG 전갈이 실제로 싸움 (무기방 X로도)
  {
    const page = await open({ scrap: 2000, up: { q_shock: 1, z_charge: 1 }, mate: 'pearl', unlocks: { scorpionMate: true, goldAxe: true }, endings: { pearl: true, scorpion: true }, endingSeen: true, ncFund: 0 });
    const ev = f => page.evaluate(f);
    // 아지트 → 펄리수 창 → 기금 투자 3번 (300 → 첫 단계)
    await page.click('[data-act="devch1"]'); await page.waitForTimeout(1500);
    const run1 = await ev(() => { const g = window.__game, b = g.bot; return { android: !!b.pearlAndroid, weapon: b.weapon?.type, model: b.modelKey, shock: !!b.android?.shock }; });
    console.log('③ 판 시작 동료:', JSON.stringify(run1));
    if (!run1.android || run1.weapon !== 'whip' || run1.model !== 'pearl_android') fails.push('③ 다음 판 동료가 인간형 펄리수(채찍)가 아님: ' + JSON.stringify(run1));
    const fight = await ev(async () => {
      const g = window.__game, p = g.player, b = g.bot; p.maxHp = p.hp = 99999;
      const es = []; for (let i = 0; i < 3; i++) { const e = g.spawnEnemy('grunt', 1); e.x = b.x + 1.6 + i * .5; e.z = b.z; es.push(e); }
      const hp0 = es.reduce((s, e) => s + e.hp, 0); let atk = 0, shock = 0; const t0 = performance.now();
      while (performance.now() - t0 < 9000) { await new Promise(r => setTimeout(r, 50)); p.hp = p.maxHp; if (b.state === 'attack') atk++; if (es.some(e => e.shockT > 0)) shock++; if (es.every(e => e.dead)) break; }
      return { dmg: Math.round(hp0 - es.reduce((s, e) => s + Math.max(0, e.hp), 0)), dead: es.filter(e => e.dead).length, atk, shock, rope: !!b.rope };
    });
    console.log('③ 인간형 펄리수 싸움:', JSON.stringify(fight));
    await page.screenshot({ path: `${SP}/ending_android_fight.png` });
    if (fight.dmg < 30 || !fight.atk || !fight.rope) fails.push('③ 인간형 펄리수가 채찍으로 적을 못 때림: ' + JSON.stringify(fight));
    if (!fight.shock) fails.push('③ 전기 채찍 감전이 안 보임');
    await page.close();

    // 무기방: X = 인간형 펄리수 ↔ BFG 전갈, Shift+X = 엔딩만
    const lp = await open({ scrap: 0, up: {}, mate: 'pearl', unlocks: {}, endings: {}, ncFund: 0 });
    const lev = f => lp.evaluate(f);
    await lev(() => document.querySelector('[data-act="lab"]').click()); await lp.waitForTimeout(1500);
    await lp.keyboard.press('KeyX'); await lp.waitForTimeout(400);
    const a = await lev(() => ({ android: !!window.__game.bot.pearlAndroid }));
    await lp.keyboard.press('KeyX'); await lp.waitForTimeout(400);
    const bfg = await lev(async () => {
      const g = window.__game, p = g.player, b = g.bot; g.lab.attack = false;
      const es = []; for (let i = 0; i < 4; i++) { const e = g.spawnEnemy('grunt', 1); e.x = b.x + 4 + i; e.z = b.z + (i % 2 ? .3 : -.3); es.push(e); }
      const t0 = performance.now();
      while (performance.now() - t0 < 9000) { await new Promise(r => setTimeout(r, 50)); if (es.every(e => e.dead)) break; }
      return { bfg: !!b.bfg, log: g.bfg?.log, dead: es.filter(e => e.dead).length, px: p.x };
    });
    console.log('③ 무기방 X:', JSON.stringify({ a, bfg }));
    await lp.screenshot({ path: `${SP}/ending_bfg_fight.png` });
    if (!a.android) fails.push('③ 무기방 X로 인간형 펄리수가 안 나옴');
    if (!bfg.bfg || !(bfg.log?.hits > 0)) fails.push('③ 무기방 BFG 전갈 플라즈마탄이 적을 못 맞힘: ' + JSON.stringify(bfg));
    // 탄 쏘는 장면 사진
    await lev(() => { const g = window.__game, b = g.bot; for (let i = 0; i < 3; i++) { const e = g.spawnEnemy('grunt', 1); e.x = b.x + 5 + i; e.z = b.z; } });
    await lp.waitForTimeout(2200); await lp.screenshot({ path: `${SP}/ending_bfg_shot.png` });
    // 엔딩만 보기
    await lp.keyboard.press('Shift+KeyX'); await lp.waitForTimeout(2000);
    const le = await lev(() => ({ on: !!document.querySelector('.endscr') }));
    await lp.keyboard.press('Escape'); await lp.waitForTimeout(3000);
    await lp.keyboard.press('Space'); await lp.waitForTimeout(800);
    await lp.keyboard.press('Space'); await lp.waitForTimeout(800);
    const back = await lev(() => ({ on: !!document.querySelector('.endscr'), lab: !!window.__game.run?.lab, endings: JSON.parse(localStorage.getItem('pixelquest_meta_v1') || '{}').endings }));
    console.log('③ 무기방 엔딩 보기:', JSON.stringify({ le, back }));
    if (!le.on || back.on || !back.lab || back.endings?.scorpion || back.endings?.pearl) fails.push('③ 무기방 Shift+X 엔딩 보기가 이상함: ' + JSON.stringify({ le, back }));
    await lp.close();
  }

  // ================================================================ ④ 나이트클럽 발전 기금: 투자 → 단계 → 골드 획득 배율
  {
    const page = await open({ scrap: 1000, up: {}, mate: 'pearl', unlocks: {}, endings: { pearl: true }, endingSeen: true, ncFund: 0 });
    const ev = f => page.evaluate(f);
    const r = await ev(async () => {
      const M = await import('./js/meta.js');
      const m = M.loadMeta(); const s0 = M.computeStats(m).player.scrapMul;
      for (let i = 0; i < 3; i++) M.investFund(m);
      return { fund: m.ncFund, lv: M.ncFundLevel(m), scrap: m.scrap, s0, s1: M.computeStats(m).player.scrapMul, pow: +M.computeStats(m).bot.android.power.toFixed(3) };
    });
    console.log('④ 기금:', JSON.stringify(r));
    if (r.fund !== 300 || r.lv !== 1 || r.scrap !== 700 || !(r.s1 > r.s0) || !(r.pow > 1)) fails.push('④ 나이트클럽 발전 기금 계산: ' + JSON.stringify(r));
    await page.close();
  }

  // ================================================================ ⑤ [trueend] 진 엔딩 (알파3): 2회차 · 1회차와 다른 동료 · 그 회차 나이트클럽 손님 0
  {
    const page = await open({ scrap: 0, up: {}, mate: 'pearl', unlocks: { scorpionMate: true }, endings: { scorpion: true }, ncFund: 0, bestLoop: 2,
      a3: { endLoop: { 1: 'scorpion' }, nc: { 2: 0 } } }, true);
    const ev = f => page.evaluate(f);
    await toEnding(page, 'true', () => { window.__game.run.loop = 2; });
    const r = await runEnding(page, 'true');
    if (r.cuts.join(',') !== 'e1_slain,e2_cell,e3_hope,t1_ruler') fails.push('⑤ 진 엔딩 컷 순서가 다름: ' + r.cuts.join(','));
    if (r.card !== '슈퍼해피엔딩') fails.push('⑤ 카드 글씨: ' + r.card);
    if (!r.caps.some(c => /하찮은 노예들아/.test(c)) || !r.caps.some(c => /육포가 되고 싶지 않은/.test(c))) fails.push('⑤ 진 엔딩 대사가 안 나옴');
    const h = await ev(() => ({ unlock: document.querySelector('.endunlock')?.textContent, m: JSON.parse(localStorage.getItem('pixelquest_meta_v1') || '{}') }));
    console.log('⑤ 결과:', JSON.stringify({ unlock: h.unlock, dual: h.m.unlocks?.dualMate, endings: h.m.endings }));
    if (!/진 엔딩/.test(h.unlock || '') || !h.m.unlocks?.dualMate || !h.m.endings?.pearl) fails.push('⑤ 진 엔딩 해금·기록: ' + JSON.stringify(h.unlock));
    await page.close();
    // 무기방 Ctrl+Shift+X = 진 엔딩만 보기
    const lp = await open({ scrap: 0, up: {}, mate: 'pearl', unlocks: {}, endings: {}, ncFund: 0 });
    await lp.evaluate(() => document.querySelector('[data-act="lab"]').click()); await lp.waitForTimeout(1500);
    await lp.keyboard.press('Control+Shift+KeyX'); await lp.waitForTimeout(2000);
    const lr = await runEnding(lp, 'true_lab');
    if (!lr.cuts.includes('t1_ruler') || lr.card !== '슈퍼해피엔딩') fails.push('⑤ 무기방 진 엔딩 보기: ' + JSON.stringify(lr));
    await lp.close();
  }

  await browser.close();
  if (errs.length) { console.log('페이지 오류:', [...new Set(errs)].slice(0, 8).join('\n')); fails.push('페이지 오류 ' + errs.length); }
  console.log(fails.length ? '실패:\n- ' + fails.join('\n- ') : '모두 통과');
  process.exit(fails.length ? 1 : 0);
})();
