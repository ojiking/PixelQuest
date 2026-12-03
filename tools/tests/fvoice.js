// [fvoice] 여성 목소리 확인: 실제 웹 주소 구조(/PixelQuest/static/game/)로 열어 audio/sfx/voice_f·voice_queen 파일이 404 없이 불러와지고,
// 기본 = 켬, 여성 적(여전사·폭탄수·층 주인·여왕)은 맞음·죽음·팔다리 잘림·공격 기합에 여성 녹음을, 남자 적은 예전 비명을 쓰는지,
// 무기방 소리 탭 버튼·Shift+, 켬/끔(저장)·Shift+. 들어 보기, 끄면 여성 적도 예전 비명으로 돌아가는지
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); const bad = [], fails = [], req = {};
  page.on('pageerror', e => bad.push(e.stack?.split('\n').slice(0, 3).join(' ') ?? e.message));
  await page.route('http://game.test/**', route => { let rel = decodeURIComponent(new URL(route.request().url()).pathname);
    if (!rel.startsWith('/PixelQuest/')) { bad.push('outside ' + rel); return route.fulfill({ status: 404, body: '' }); }
    rel = rel.slice(12); if (rel.endsWith('/') || !rel) rel += 'index.html'; const f = path.join(REPO, rel);
    const ok = fs.existsSync(f); if (/audio\/sfx\/voice_(f|queen)\//.test(rel)) req[rel.split('audio/sfx/')[1]] = ok ? 200 : 404;
    if (!ok) { bad.push('404 ' + rel); return route.fulfill({ status: 404, body: '' }); }
    route.fulfill({ status: 200, contentType: TYPES[path.extname(f)], body: fs.readFileSync(f) }); });
  await page.addInitScript(() => { try { localStorage.removeItem('pq_fvoice'); localStorage.removeItem('pq_scream2'); } catch {} });
  await page.goto('http://game.test/PixelQuest/static/game/?dev=1'); await page.waitForTimeout(1200);
  const ev = (f, a) => page.evaluate(f, a);
  if (await ev(async () => (await import('./js/scream.js')).fvoiceOn()) !== true) fails.push('기본이 켬이 아님');
  await page.mouse.click(640, 200); await page.waitForTimeout(2500);   // 첫 입력 → 비명·여성 목소리 불러오기
  const files = await ev(async () => Object.values((await import('./js/config.js')).FVOICE.pools).flat());
  const miss = files.filter(f => req[f] !== 200);
  console.log(`voice files: ${files.length}, requested ok: ${files.length - miss.length}`);
  if (miss.length) fails.push('불러오지 못함 ' + miss.join(','));
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(2000);
  const btn = await ev(() => [document.querySelector('[data-lab="fvoice"]')?.textContent, document.querySelector('[data-lab="fvoiceTest"]')?.textContent]);
  console.log('buttons:', btn); if (!btn[0] || !btn[1]) fails.push('소리 탭 버튼 없음');

  // 여성 / 남자 적의 비명 장치 상황별 재료 (확률·간격·동시 수 제한은 잠깐 풀고)
  const runKinds = () => ev(async () => {
    const { SCREAM, FVOICE } = await import('./js/config.js'), S = await import('./js/scream.js');
    const g = window.__game, keep = { max: SCREAM.max, gap: SCREAM.actorGap }; SCREAM.max = 99; SCREAM.actorGap = 0;
    const rnd = Math.random; Math.random = () => .01;
    window.__screamLog = []; const out = {};
    for (const type of ['nc_mohawk', 'nc_bob', 'nc_dreads', 'nc_shocker', 'nc_topmodel', 'nc_twin', 'queen', 'grunt', 'brute', 'nc_pig']) {
      const p = g.player, e = g.spawnEnemy(type, 1); e.x = p.x + 3; e.z = p.z; e.cool = 99;
      out[type] = {};
      for (const k of ['pain', 'death', 'sever', 'fall', 'burn', ...(type === 'queen' ? ['boss'] : [])]) { e.screamAt = null; window.__screamLog.length = 0; S.scream(k, e, true); out[type][k] = window.__screamLog[0]?.f ?? null; }
      out[type].female = S.isFemale(e);
      e.dead = true; e.remove = true; g.releaseToken(e);
    }
    Math.random = rnd; SCREAM.max = keep.max; SCREAM.actorGap = keep.gap;
    return out;
  });
  let r = await runKinds();
  const FEM = ['nc_mohawk', 'nc_bob', 'nc_dreads', 'nc_shocker', 'nc_topmodel', 'nc_twin', 'queen'];
  for (const [t, m] of Object.entries(r)) {
    const fem = FEM.includes(t);
    if (m.female !== fem) fails.push(`${t} 여성 판정 틀림`);
    for (const [k, f] of Object.entries(m)) { if (k === 'female') continue;
      if (!f) { fails.push(`${t} ${k} 소리 없음`); continue; }
      const isF = /^voice_(f|queen)\//.test(f);
      if (fem !== isF) fails.push(`${t} ${k} = ${f}`);
    }
  }
  if (r.queen.boss !== 'voice_queen/death_1.mp3') fails.push('여왕 최후 비명이 전용 녹음이 아님: ' + r.queen.boss);
  console.log('scream by type:', JSON.stringify(Object.fromEntries(Object.entries(r).map(([t, m]) => [t, [m.pain, m.death, m.sever].map(f => f?.split('/').pop()).join(' ')]))));

  // 실제 흐름: 공격 시작 기합 (여성만) · 맞음(applyHit) · 죽음(game.kill)
  const flow = await ev(async () => {
    const { SCREAM, FVOICE } = await import('./js/config.js'); const { applyHit } = await import('./js/combat.js');
    const g = window.__game, keep = [FVOICE.cues.kiai.chance, FVOICE.scream.pain.chance, SCREAM.pain.chance, SCREAM.max, FVOICE.max, FVOICE.globalGap];
    FVOICE.cues.kiai.chance = 1; FVOICE.scream.pain.chance = 1; SCREAM.pain.chance = 1; SCREAM.max = 99; FVOICE.max = 99; FVOICE.globalGap = 0;
    g.lab.attack = true; g.lab.count = 0;
    for (const e of g.enemies) { e.dead = true; e.remove = true; g.releaseToken(e); }
    window.__fvoiceLog = []; window.__screamLog = [];
    const out = {};
    for (const [type, key] of [['nc_mohawk', 'ncQuick'], ['nc_dreads', 'ncHeavy'], ['nc_shocker', 'ncBomb'], ['grunt', 'ePunch'], ['nc_pig', 'ncChomp']]) {
      const p = g.player, e = g.spawnEnemy(type, 1); e.x = p.x + 4; e.z = p.z + 1.5; e.facing = -1; e.cool = 99; e.hp = 999;
      window.__fvoiceLog.length = 0; window.__screamLog.length = 0;
      await new Promise(r => setTimeout(r, 100));
      e.target = p; e.doAttack(key);
      await new Promise(r => setTimeout(r, 300));
      const kiai = window.__fvoiceLog.filter(l => l.type === type).map(l => l.cue + ':' + l.f);
      e.screamAt = null;
      applyHit(g, e, { attacker: p, dmg: 5, knock: 0, dir: 1, zone: 'mid', sever: 0, hitstun: 6 });
      await new Promise(r => setTimeout(r, 60));
      const pain = window.__screamLog.filter(l => l.type === type && l.kind === 'pain').map(l => l.f);
      e.screamAt = null; window.__screamLog.length = 0; e.hp = 1;
      applyHit(g, e, { attacker: p, dmg: 50, knock: 2, dir: 1, zone: 'mid', sever: 0, hitstun: 6 });
      await new Promise(r => setTimeout(r, 60));
      const death = window.__screamLog.filter(l => l.type === type && l.kind === 'death').map(l => l.f);
      out[type] = { kiai, pain, death, dead: e.dead };
      e.dead = true; e.remove = true; g.releaseToken(e);
    }
    [FVOICE.cues.kiai.chance, FVOICE.scream.pain.chance, SCREAM.pain.chance, SCREAM.max, FVOICE.max, FVOICE.globalGap] = keep;
    return out;
  });
  console.log('flow:', JSON.stringify(flow));
  for (const [t, o] of Object.entries(flow)) {
    const fem = FEM.includes(t);
    if (fem && !o.kiai.some(s => /kiai:voice_f\//.test(s))) fails.push(`${t} 공격 기합 없음`);
    if (!fem && o.kiai.length) fails.push(`${t} 남자인데 여성 외침 ${o.kiai}`);
    if (!o.pain.length) fails.push(`${t} 맞음 비명 없음`); else if (fem !== o.pain.every(f => f.startsWith('voice_f/'))) fails.push(`${t} 맞음 = ${o.pain}`);
    if (!o.death.length) fails.push(`${t} 죽음 비명 없음`); else if (fem !== o.death.every(f => f.startsWith('voice_f/'))) fails.push(`${t} 죽음 = ${o.death}`);
  }

  // 들어 보기 (Shift+.) — 종류별로 하나씩 차례로
  await ev(() => { window.__fvoiceLog = []; });
  await page.keyboard.press('Shift+Period'); await page.waitForTimeout(1500);
  const aud = await ev(() => window.__fvoiceLog.filter(l => l.cue.startsWith('audition')).map(l => l.cue.slice(9)));
  console.log('audition:', aud.join(' → ')); if (aud.length < 10) fails.push('들어 보기가 10종류를 다 안 틂');

  // 끄기 (Shift+,) → 저장 · 여성 적도 예전 비명 · 기합 없음
  const kv0 = await ev(() => localStorage.getItem('pq_kiai2'));
  await page.keyboard.press('Shift+Comma'); await page.waitForTimeout(200);
  const off = await ev(async () => [(await import('./js/scream.js')).fvoiceOn(), localStorage.getItem('pq_fvoice'), document.querySelector('[data-lab="fvoice"]')?.textContent]);
  console.log('after Shift+, :', off); if (off[0] !== false || off[1] !== '0') fails.push('Shift+, 로 꺼지지 않음');
  r = await runKinds();
  for (const t of FEM) for (const k of ['pain', 'death', 'sever']) if (/^voice_/.test(r[t][k] ?? '')) fails.push(`끈 뒤에도 ${t} ${k} 여성 녹음`);
  if (await ev(async () => (await import('./js/scream.js')).fvoice('kiai', null)) !== 0) fails.push('끈 뒤에도 기합이 남');
  await page.keyboard.press('Shift+Comma'); await page.waitForTimeout(200);
  if (await ev(async () => (await import('./js/scream.js')).fvoiceOn()) !== true) fails.push('다시 켜지지 않음');
  if (await ev(() => localStorage.getItem('pq_kiai2')) !== kv0) fails.push('Shift+,가 주인공 기합(, 키)을 바꿈');

  // 실전 빈도: 여전사 셋과 12초 싸움 (주인공 무적) — 기합·흡·비웃음이 나되 너무 잦지 않은지
  const fight = await ev(async () => {
    const g = window.__game, p = g.player; g.lab.attack = true; g.lab.count = 0;
    for (const e of g.enemies) { e.dead = true; e.remove = true; g.releaseToken(e); }
    window.__fvoiceLog = []; window.__laughLog = [];
    const es = ['nc_mohawk', 'nc_bob', 'nc_dreads'].map((t, i) => { const e = g.spawnEnemy(t, 1); e.x = p.x + 3 + i; e.z = p.z + (i - 1) * .8; e.hp = 9999; return e; });
    const t0 = performance.now(); let hpKeep = p.hp;
    while (performance.now() - t0 < 12000) { await new Promise(r => setTimeout(r, 100)); p.hp = p.maxHp; p.invuln = Math.max(p.invuln, .2); }
    const n = {}; for (const l of window.__fvoiceLog) n[l.cue] = (n[l.cue] || 0) + 1;
    for (const e of es) { e.dead = true; e.remove = true; g.releaseToken(e); }
    return { n, total: window.__fvoiceLog.length, laughs: window.__laughLog.length, ncLog: { evade: g.ncLog?.evade, flip: g.ncLog?.flip } };
  });
  console.log('12초 싸움 외침:', JSON.stringify(fight));
  if (!fight.n.kiai) fails.push('싸움 중 기합이 한 번도 없음');
  if (fight.total > 12 * 2.5) fails.push('외침이 너무 잦음 ' + fight.total);
  await page.waitForTimeout(3500);   // 앞에서 몰아 낸 비명들이 끝나기를 (동시 목소리 수 제한)
  // 여왕: 엉덩이 찍기 도약 기합 · 격노 포효 → 웃음
  const qn = await ev(async () => {
    const { FVOICE } = await import('./js/config.js'); const Q = await import('./js/boss_queen.js');
    const g = window.__game; FVOICE.globalGap = 0; g.lab.attack = true; g.lab.count = 0;
    for (const e of g.enemies) { e.dead = true; e.remove = true; g.releaseToken(e); }
    window.__fvoiceLog = []; window.__laughLog = [];
    const p = g.player, e = g.spawnEnemy('queen', 1); e.x = p.x + 5; e.z = p.z; e.cool = 99;
    await new Promise(r => setTimeout(r, 200));
    e.target = p; Q.queenStart(e, 'qnButt'); e.cool = 99;
    await new Promise(r => setTimeout(r, 1200));
    const jump = window.__fvoiceLog.map(l => l.cue);
    e.hp = e.maxHp * .4; e.cool = 99;
    await new Promise(r => setTimeout(r, 2600));
    const after = window.__fvoiceLog.map(l => l.cue), laughs = window.__laughLog.map(l => l.f);
    FVOICE.globalGap = .22; e.dead = true; e.remove = true; g.releaseToken(e);
    return { jump, after, laughs, rage: !!e.qRage };
  });
  console.log('queen:', JSON.stringify(qn));
  if (!qn.jump.includes('qJump')) fails.push('여왕 도약 기합 없음');
  if (!qn.rage || !qn.after.includes('qRoar')) fails.push('여왕 격노 포효 없음');
  if (!qn.laughs.some(f => /queen_laugh/.test(f))) fails.push('여왕 포효 뒤 웃음 없음');

  if (bad.length) fails.push(bad.join(', '));
  console.log('checks:', fails.length ? 'FAIL ' + fails.join(' | ') : 'all ok');
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})();
