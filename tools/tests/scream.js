// 비명 장치 확인 (무기방): 상황마다 맞는 비명이 실제로 나는지 — 맞음(억!) · 팔다리 잘림 · 머리 날아감(뚝 끊김+꾸르륵) · 죽음 · 불 패닉(반복) · 낭떠러지 · 보스 최후
// 그리고 ; 키 토글·저장, 무기방을 나가면 본 게임 기본값(켬)으로 돌아가는지
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.png': 'image/png', '.webp': 'image/webp' };
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [], fails = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); route.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(rel)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1500);
  const ev = (f, a) => page.evaluate(f, a);
  console.log('본 게임 기본 비명:', await ev(async () => (await import('./js/scream.js')).screamOn()));
  if (!(await ev(async () => (await import('./js/scream.js')).screamOn()))) fails.push('저장값 없이 본 게임에서 비명이 꺼져 있음 (기본 = 켬)');
  await page.mouse.click(640, 360);
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  await page.keyboard.press('KeyX'); await page.waitForTimeout(1200);   // 입력 한 번 → 비명 재료 불러오기
  const label = await ev(() => document.querySelector('[data-lab="scream"]')?.textContent);
  console.log('무기방 버튼:', label);
  if (!/켬/.test(label || '')) fails.push('무기방이 비명 켬으로 시작하지 않음');
  await ev(() => { const g = window.__game; g.lab.count = 0; g.lab.attack = false; for (const e of g.enemies) { e.remove = true; e.dead = true; }
    window.__screamLog = []; window.__log = []; const sc = g.scream; g.scream = (k, a) => { const len = sc(k, a); window.__log.push({ k, len, type: a?.type }); return len; }; });
  const spawn = (type = 'grunt', dx = 2) => ev(([type, dx]) => { const g = window.__game, p = g.player, e = g.spawnEnemy(type, 1); e.x = p.x + dx; e.z = p.z; e.cool = 99; e.weapon = null; window.__e = e; }, [type, dx]);
  const wait = ms => page.waitForTimeout(ms);
  // 맞음: 여러 번 때림 (확률 30%)
  for (let i = 0; i < 12; i++) { await spawn('grunt', 2 + (i % 3)); await ev(async () => { const { applyHit } = await import('./js/combat.js'); const g = window.__game; applyHit(g, window.__e, { attacker: g.player, dmg: 2, knock: .5, dir: 1, zone: 'mid', sever: 0, hitstop: 0, shake: 0 }); }); await wait(120); }
  // 팔다리 잘림 (살아 있음)
  for (let i = 0; i < 2; i++) { await spawn('grunt', 3); await ev(() => { const g = window.__game; g.severPart(window.__e, 'armF', 1, { attacker: g.player }); }); await wait(400); }
  // 머리 날아감 (체력이 적을 때)
  for (let i = 0; i < 2; i++) { await spawn('grunt', 3); await ev(() => { const g = window.__game, e = window.__e; e.hp = 5; g.severPart(e, 'head', 1, { attacker: g.player }); }); await wait(700); }
  // 죽음 (단말마, 확률 90%)
  for (let i = 0; i < 3; i++) { await spawn('thrower', 3); await ev(async () => { const { applyHit } = await import('./js/combat.js'); const g = window.__game; applyHit(g, window.__e, { attacker: g.player, dmg: 999, knock: 3, dir: 1, zone: 'mid', sever: 0, hitstop: 0, shake: 0 }); }); await wait(500); }
  // 보스 최후
  await spawn('boss', 4); await ev(async () => { const { applyHit } = await import('./js/combat.js'); const g = window.__game; applyHit(g, window.__e, { attacker: g.player, dmg: 9999, knock: 3, dir: 1, zone: 'mid', sever: 0, hitstop: 0, shake: 0, knockdown: true }); }); await wait(2500);
  // 낭떠러지 (장치만 직접 부름)
  await spawn('grunt', 3); await ev(() => window.__game.scream('fall', window.__e)); await wait(400);
  // 불 패닉: 무리에 불 → 떨리는 비명이 틈틈이
  await ev(() => { const g = window.__game; for (const e of g.enemies) { e.remove = true; e.dead = true; } });
  await page.keyboard.press('Backslash'); await wait(7000);   // 테스트 브라우저는 게임 시간이 느리게 흐름 → 불이 번질 시간을 넉넉히
  const log = await ev(() => window.__log);
  const ok = k => log.filter(x => x.k === k && x.len > 0);
  const row = k => `${k}: 부름 ${log.filter(x => x.k === k).length} / 실제로 남 ${ok(k).length} (길이 ${ok(k).map(x => x.len.toFixed(2)).slice(0, 4).join(', ')}초)`;
  for (const k of ['pain', 'sever', 'headOff', 'death', 'boss', 'fall', 'burn']) console.log(row(k));
  for (const k of ['pain', 'sever', 'headOff', 'death', 'boss', 'fall']) if (!ok(k).length) fails.push(k + ' 비명이 안 남');
  if (ok('burn').length < 3) fails.push('불 패닉 비명이 반복되지 않음');
  if (ok('headOff').some(x => x.len > .2)) fails.push('머리 날아감 비명이 뚝 끊기지 않음');
  const files = await ev(() => { const m = {}; for (const x of window.__screamLog) (m[x.kind] ||= new Set()).add(x.f.split('/').pop()); return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, [...v].join(',')])); });
  console.log('상황별 쓴 재료:', JSON.stringify(files));
  if (!Object.values(files).join(',').includes('long_')) fails.push('새 긴 비명 재료가 안 쓰임');
  const vo = await ev(() => { const g = window.__game; return [...new Set(g.actors.filter(a => a.screamVoice).map(a => a.type + ':' + a.screamVoice.toFixed(2)))].slice(0, 6); });
  console.log('목소리 높이(예):', vo.join(' '));
  // 토글: ; 키로 끄고 저장, 나가면 저장값
  await page.keyboard.press('Semicolon'); await wait(200);
  const off = await ev(() => ({ label: document.querySelector('[data-lab="scream"]')?.textContent, saved: localStorage.getItem('pq_scream2') }));
  console.log('; 키 →', JSON.stringify(off));
  if (!/끔/.test(off.label || '') || off.saved !== '0') fails.push('; 토글/저장 실패');
  await ev(() => localStorage.removeItem('pq_scream2'));
  await ev(() => document.querySelector('[data-lab="exit"]').click()); await wait(400);
  if (!(await ev(async () => (await import('./js/scream.js')).screamOn()))) fails.push('무기방을 나간 뒤 본 게임 기본값(켬)으로 안 돌아감');
  console.log('errors', errs.length ? errs : 'none');
  console.log(fails.length ? 'FAIL: ' + fails.join(' / ') : 'checks: all ok');
  await browser.close();
  process.exit(fails.length || errs.length ? 1 : 0);
})();
