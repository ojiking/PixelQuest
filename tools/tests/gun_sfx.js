// [gunsfx][elecsfx] 총소리·전기 소리 확인: 실제 웹 주소 구조(/PixelQuest/static/game/)로 열어 audio/sfx/gun·elec 파일이 404 없이 다 불러와지고,
// 본 게임 기본(gameDefault)·무기방 시작(labDefault)·Shift+1~0 순환·저장(pq_gunsfx·pq_elecsfx), 리벳 3연사·해골 기관총(총열 위잉 시작·끝)·보스 회전포·탄 맞음,
// 전기 바닥(파직·지지직·사라짐)·전류 폭탄·쇠창살 예고·여왕 과부하·주인공 감전(빠지지직 + 경직 동안 지글 → 끝)·적 감전 때 해당 소리가 불리는지, 미리 듣기 렌더가 무음이 아닌지
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..');
const PART = process.env.GUNSFX_PART || 'all';   // 'elec' = elec_sfx.js (전기만), 'gun' = 총만, 'all' = 모두
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); const bad = [], fails = [], req = {};
  page.on('pageerror', e => bad.push(e.message));
  await page.route('http://game.test/**', route => { let rel = decodeURIComponent(new URL(route.request().url()).pathname);
    if (!rel.startsWith('/PixelQuest/')) { bad.push('outside ' + rel); return route.fulfill({ status: 404, body: '' }); }
    rel = rel.slice(12); if (rel.endsWith('/') || !rel) rel += 'index.html'; const f = path.join(REPO, rel);
    const ok = fs.existsSync(f); const m = rel.match(/audio\/sfx\/((gun|elec)\/.+)$/); if (m) req[m[1]] = ok ? 200 : 404;
    if (!ok) { bad.push('404 ' + rel); return route.fulfill({ status: 404, body: '' }); }
    route.fulfill({ status: 200, contentType: TYPES[path.extname(f)], body: fs.readFileSync(f) }); });
  await page.addInitScript(() => { try { localStorage.removeItem('pq_gunsfx'); localStorage.removeItem('pq_elecsfx'); } catch {} });
  await page.goto('http://game.test/PixelQuest/static/game/?dev=1'); await page.waitForTimeout(1200);
  const ev = (f, a) => page.evaluate(f, a);
  const modes = () => ev(async () => { const m = await import('./js/gunsfx.js'), C = await import('./js/config.js');
    return { gun: Object.fromEntries(Object.keys(C.GUN_SFX.kinds).map(k => [k, m.gunMode(k)])), elec: Object.fromEntries(Object.keys(C.ELEC_SFX.kinds).map(k => [k, m.elecMode(k)])) }; });
  const want = which => ev(async ([w, f]) => { const C = await import('./js/config.js'); return Object.fromEntries(Object.entries((w === 'gun' ? C.GUN_SFX : C.ELEC_SFX).kinds).map(([k, d]) => [k, d[f]])); }, which);
  const m0 = await modes(); console.log('game modes:', JSON.stringify(m0));
  if (JSON.stringify(m0.gun) !== JSON.stringify(await want(['gun', 'gameDefault'])) || JSON.stringify(m0.elec) !== JSON.stringify(await want(['elec', 'gameDefault']))) fails.push('본 게임 기본이 gameDefault가 아님');
  await page.mouse.click(640, 200); await page.waitForTimeout(400);
  // 엔진은 처음 소리를 낼 때 만들어짐 → 무기방 들어가 들어 보기로 깨움
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(2000);
  const m1 = await modes(); console.log('lab modes:', JSON.stringify(m1));
  if (JSON.stringify(m1.gun) !== JSON.stringify(await want(['gun', 'labDefault']))) fails.push('무기방 시작이 labDefault가 아님');
  for (const k of ['gunRivet', 'gunMg', 'gunCannon', 'gunImpact', 'elecFloor', 'elecBomb', 'elecHero', 'elecFlail', 'gunTest', 'elecTest']) if (!(await ev(k => !!document.querySelector(`[data-lab="${k}"]`), k))) fails.push('버튼 없음 ' + k);
  await page.keyboard.press('Shift+Digit5'); await page.waitForTimeout(2500);
  const files = await ev(async () => (await import('./js/gunsfx.js')).allFiles());
  const loaded = await ev(fs => fs.filter(f => { const b = window.__gunElec?.eng.bufs[f]; return b && !b.then && b.duration > .02; }), files);
  console.log(`files ${files.length}, requested ${Object.keys(req).length}, decoded ${loaded.length}`);
  for (const f of files) if (req[f] !== 200) fails.push('요청 안 됨/404 ' + f); else if (!loaded.includes(f)) fails.push('디코딩 실패 ' + f);
  const logOf = async (fn, ms) => { await ev(() => { window.__gunLog = []; }); await ev(fn); await page.waitForTimeout(ms); return ev(() => window.__gunLog.slice()); };
  const count = (l, k) => l.filter(x => x === k).length; let L;
  const clear = () => ev(() => { const g = window.__game; for (const e of g.enemies) { e.dead = true; e.remove = true; g.releaseToken(e); } g.lab.attack = true; });
  if (PART !== 'elec') {
  // ---- 리벳 3연사
  await clear();
  L = await logOf(() => { const g = window.__game, p = g.player, e = g.spawnEnemy('rp_riveter', 1); e.x = p.x + 4; e.z = p.z; e.facing = -1; e.cool = 99; e.rpGunCd = 99; e.doAttack('rpRivet'); }, 1500);
  console.log('rivet:', count(L, 'rivet'), 'impacts', L.filter(x => ['metal', 'ground'].includes(x)).length); if (count(L, 'rivet') !== 3) fails.push('리벳 3연사 소리 ' + count(L, 'rivet') + '번');
  // ---- 해골 로봇 회전 기관총
  await clear();
  L = await logOf(() => { const g = window.__game, p = g.player, e = g.spawnEnemy('rb_skull', 1); e.x = p.x + 6; e.z = p.z; e.facing = -1; e.cool = 99; e.rpGunCd = 99; e.doAttack('rpGatling'); }, 3000);
  console.log('gatling: mg', count(L, 'mg'), 'spinUp', count(L, 'spinUp'), 'spinDown', count(L, 'spinDown'), 'casing', count(L, 'casing'));
  if (count(L, 'mg') < 8) fails.push('기관총 연사 소리 부족 ' + count(L, 'mg')); if (!count(L, 'spinUp') || !count(L, 'spinDown')) fails.push('총열 위잉 시작·끝 없음');
  const loopsLeft = await ev(() => [...window.__gunElec.eng.loops.keys()].filter(k => k.startsWith('spin:') || k.startsWith('fire:')));
  if (loopsLeft.length) fails.push('기관총 고리가 남음 ' + loopsLeft.join(','));
  // ---- 보스 외골격 회전포
  await clear();
  L = await logOf(async () => { const g = window.__game, p = g.player, B = await import('./js/boss_mutant.js'); const e = B.spawnRpBoss(g, p.x + 6, p.z); B.rpbossSkipToExo(e); e.cool = 99; await new Promise(r => setTimeout(r, 1500)); e.cool = 99; window.__gunLog = []; e.cool = 99; e.interrupt?.(); B.rpbossStart(e, 'rpxGun'); }, 4500);
  console.log('boss cannon:', count(L, 'cannon'), 'spinUp', count(L, 'spinUp'), 'ground', count(L, 'ground'));
  if (count(L, 'cannon') < 10) fails.push('보스 회전포 소리 부족 ' + count(L, 'cannon')); if (!count(L, 'spinUp')) fails.push('보스 총열 위잉 없음');
  await clear();
  } if (PART !== 'gun') {
  // ---- 전기 바닥 (예고 → 파직 → 지지직 → 사라짐) — 주인공 멀리
  L = await logOf(async () => { const g = window.__game, p = g.player, N = await import('./js/nightclub_lights.js'); N.spawnElectricZone(g, p.x + 3, p.z + 2.5, { r: 1, warn: .3, dur: 1.2 }); }, 2200);
  console.log('floor:', JSON.stringify(L.filter(x => x.startsWith('e:'))));
  if (!L.includes('e:zap')) fails.push('전기 바닥 생김 파직 없음'); if (!L.includes('e:off')) fails.push('전기 바닥 사라짐 소리 없음');
  // ---- 지지직 고리 동시 최대 (여러 개 깔아도 maxLoops)
  const maxZ = await ev(async () => { const g = window.__game, p = g.player, N = await import('./js/nightclub_lights.js'), C = await import('./js/config.js'); for (let i = 0; i < 5; i++) N.spawnElectricZone(g, p.x + 3 + i * .5, p.z + 2.5, { r: .5, warn: 0, dur: 1 }); await new Promise(r => setTimeout(r, 400)); return [[...window.__gunElec.eng.loops.keys()].filter(k => k.startsWith('zone:')).length, C.ELEC_SFX.maxLoops]; });
  console.log('zone loops / max:', maxZ); const noLoop = await ev(async () => { const C = await import('./js/config.js'); return !C.ELEC_SFX.sets.floor[C.ELEC_SFX.kinds.floor.gameDefault]?.loop; });   // [floorzap] 고리 없는 후보면 '빠지직' 연발 수로 확인
  if (noLoop) { const nt = count(L, 'e:tick'); console.log('floor crackles (no loop):', nt); if (nt < 2) fails.push('빠지직 연발 부족 ' + nt); if (maxZ[0]) fails.push('고리 없는 후보인데 고리 ' + maxZ[0]); }
  else if (maxZ[0] < 1 || maxZ[0] > maxZ[1]) fails.push('지지직 고리 수 ' + maxZ[0]);
  await page.waitForTimeout(1000);
  // ---- 전류 폭탄 (폭탄수가 만든 전기 바닥)
  L = await logOf(async () => { const g = window.__game, p = g.player, N = await import('./js/nightclub_lights.js'); N.spawnElectricZone(g, p.x + 3, p.z + 2.5, { r: 1, warn: .1, dur: .5, owner: { def: { ai: 'ncbomber' }, team: 'enemy' } }); }, 900);
  if (!L.includes('e:bomb')) fails.push('전류 폭탄 빠직 없음');
  // ---- 쇠창살 예고 '틱'
  L = await logOf(async () => { const g = window.__game, p = g.player, N = await import('./js/nightclub_lights.js'); const s = new N.ShockGrate({ x: p.x + 2, z: p.z + 2.5, y: 0, mesh: null }); s.draw = () => {}; s.ph = 'warn'; s.t = 99; g.traps.push(s); window.__grate = s; }, 900);
  await ev(() => { const g = window.__game; g.traps.splice(g.traps.indexOf(window.__grate), 1); });
  if (!L.includes('e:tick')) fails.push('쇠창살 예고 틱 없음');
  // ---- 주인공 감전: 빠지지직 + 지글 고리 → 경직이 끝나면 꺼짐
  L = await logOf(async () => { const g = window.__game, p = g.player, N = await import('./js/nightclub_lights.js'); g.lab.infinite = true; N.spawnElectricZone(g, p.x, p.z, { r: 1.2, warn: 0, dur: .3, stun: 1.0 }); await new Promise(r => setTimeout(r, 300)); window.__heroLoop = window.__gunElec.eng.loops.has('hero'); }, 2600);
  const heroLoop = await ev(() => window.__heroLoop);
  console.log('hero shock:', JSON.stringify(L.filter(x => /hero|e:/.test(x))), 'loop during stun:', heroLoop);
  if (!L.includes('heroShock')) fails.push('주인공 감전 소리 없음'); const heroNoLoop = await ev(async () => { const C = await import('./js/config.js'); return !C.ELEC_SFX.sets.hero[C.ELEC_SFX.kinds.hero.gameDefault]?.loop; });   // [floorzap] 고리 없는 후보는 고리가 없어야 함
  if (heroNoLoop ? heroLoop : !heroLoop) fails.push(heroNoLoop ? '고리 없는 감전 후보인데 고리가 켜짐' : '감전 경직 동안 지글 고리 없음'); if (!L.includes('heroShockEnd')) fails.push('지글 고리가 경직 뒤 꺼지지 않음');
  // ---- 적 감전 '파직'
  L = await logOf(async () => { const g = window.__game, p = g.player, N = await import('./js/nightclub_lights.js'); const e = g.spawnEnemy('grunt', 1); e.x = p.x + 3; e.z = p.z + 1; e.cool = 99; e.hp = 999; N.spawnElectricZone(g, e.x, e.z, { r: 1, warn: 0, dur: .3 }); }, 800);
  if (!L.includes('e:enemyHit')) fails.push('적 감전 소리 없음');
  await clear();
  // ---- 여왕 격노 과부하 + 철구 휘두름
  L = await logOf(async () => { const g = window.__game, p = g.player; const e = g.spawnEnemy('queen', 1); e.x = p.x + 5; e.z = p.z; await new Promise(r => setTimeout(r, 200)); e.qRage = true; await new Promise(r => setTimeout(r, 200)); const B = await import('./js/boss_queen.js'); e.cool = 99; B.queenStart(e, 'qnSwing'); }, 2600);
  console.log('queen:', JSON.stringify(L.filter(x => x.startsWith('e:'))));
  if (!L.includes('e:overload')) fails.push('여왕 과부하 소리 없음'); if (!L.includes('e:swing')) fails.push('여왕 철구 휘두름 소리 없음');
  }
  await clear();
  // ---- 순환·저장
  const seen = [];
  for (let i = 0; i < 6; i++) { await page.keyboard.press('Shift+Digit1'); await page.waitForTimeout(120); seen.push(JSON.parse(await ev(() => localStorage.getItem('pq_gunsfx')) || '{}').rivet); }
  console.log('rivet cycle:', seen.join(' → '));
  if (new Set(seen).size !== 6) fails.push('리벳 순환이 모든 후보를 돌지 않음');
  const hs = [];
  for (let i = 0; i < 5; i++) { await page.keyboard.press('Shift+Digit8'); await page.waitForTimeout(120); hs.push(JSON.parse(await ev(() => localStorage.getItem('pq_elecsfx')) || '{}').hero); }
  console.log('hero cycle:', hs.join(' → ')); if (new Set(hs).size !== 5) fails.push('주인공 감전 순환이 모든 후보를 돌지 않음');
  if (await ev(() => window.__game.lab?.attack) !== true) fails.push('Shift+1이 적 공격(1번)을 건드림');
  await page.keyboard.press('Shift+Digit0'); await page.waitForTimeout(300);
  // 저장값이 본 게임에도: 무기방을 나가면 저장값
  const saved = JSON.parse(await ev(() => localStorage.getItem('pq_gunsfx'))).rivet;
  await ev(() => document.querySelector('[data-lab="exit"]').click()); await page.waitForTimeout(500);
  const m2 = await modes(); if (m2.gun.rivet !== saved) fails.push('본 게임에 저장값이 적용 안 됨');
  // ---- 미리 듣기 렌더 (OfflineAudioContext): 무음이 아니고 최대 크기 적당
  const rr = await ev(async () => { const m = await import('./js/gunsfx.js'), out = {};
    for (const [n, md] of [['rivet', { rivet: 'f1' }], ['mg', { mg: 'synth', impact: 'f1' }], ['hero', { hero: 'f1' }], ['floor', { floor: 'synth' }]]) { const x = await m.renderPreview(n, md, { dur: 4 }); let pk = 0, e = 0; for (const v of x) { pk = Math.max(pk, Math.abs(v)); e += v * v; } out[n] = [+pk.toFixed(2), +(Math.sqrt(e / x.length)).toFixed(3)]; }
    return out; });
  console.log('render peak/rms:', JSON.stringify(rr)); for (const [n, [pk]] of Object.entries(rr)) if (!(pk > .02)) fails.push('렌더 무음 ' + n);
  if (bad.length) fails.push(bad.join(', '));
  console.log('checks:', fails.length ? 'FAIL ' + fails.join(' | ') : 'all ok');
  await browser.close();
})();
