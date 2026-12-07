// [tutmain] 본 게임 튜토리얼 (테스트 룸): 처음 시작 → 튜토리얼 → (끝·건너뛰기) → 챕터 1 · 다음부터 자동 건너뜀 · 아지트 '튜토리얼 다시 하기' → 끝나면 아지트
//  [tutroom] 실내 실험실 무대 · 밝은 곡 · 타이틀엔 튜토리얼 버튼 없음
//  실행: cd tools/tests && NODE_PATH=$(npm root -g) node tut_main.js [--mobile] [--hq]  (스크린샷 out/tut_main_*.png)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game'), OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.webmanifest': 'application/json' };
const MOBILE = process.argv.includes('--mobile'), HQ = process.argv.includes('--hq');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage(MOBILE ? { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 } });
  const errs = [], fails = []; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails.push(m); };
  p.on('pageerror', e => errs.push(e.message));
  await p.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, contentType: TYPES[path.extname(f)], body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
  await p.addInitScript(hq => { window.__tutorial = true; if (hq) window.__forceHQ = true; else window.__flat = true; if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', 1); localStorage.clear(); } }, HQ);
  await p.goto('http://game.test/index.html'); await p.waitForTimeout(1500);
  const ev = (f, a) => p.evaluate(f, a);
  const shot = n => p.screenshot({ path: path.join(OUT, `tut_main_${n}${MOBILE ? '_m' : ''}${HQ ? '_hq' : ''}.png`) });
  const tap = () => MOBILE ? p.tap('#aibox .ai-skip') : p.keyboard.press('Tab');

  ok(await ev(() => !document.querySelector('[data-act="tutorial"]')), '타이틀에 튜토리얼 버튼 없음');
  await ev(() => document.querySelector('[data-act="start"]').click()); await p.waitForTimeout(1500);
  const s0 = await ev(() => { const g = window.__game; return { tut: !!g.run?.tutorial, step: g.tut?.step, room: !!g.stage?.tutRoom, lab: !!g.run?.lab, bot: g.bot.hidden, biome: g.stage.biome.name, music: window.__music?.cur ?? null }; });
  ok(s0.tut && s0.step === 'intro' && s0.room && !s0.lab, `처음 시작 = 튜토리얼 테스트 룸 (${JSON.stringify(s0)})`);
  ok(s0.bot, '펄리수 안 나옴');
  ok(await ev(() => !document.getElementById('aibox').classList.contains('hidden')), 'AI 대사 상자');
  await p.waitForTimeout(HQ ? 2500 : 1200); await shot('1_start');
  // 방 여기저기 (차단기·낭떠러지·골대·출구)
  for (const [x, n] of [[18, '2_gate'], [23, '3_pit'], [52, '4_hoop'], [62, '5_exit']]) {
    await ev(x => { const g = window.__game, q = g.player; g.tut.go(x > 50 ? 'throw' : x > 20 ? 'jump' : 'attack'); q.x = x; q.z = 0.4; q.y = q.groundY = 0; g.camX = x; }, x);
    await p.waitForTimeout(HQ ? 2500 : 900); await shot(n);
  }
  ok(await ev(() => window.__game.stage.heightAt(23, 0) <= -100 && window.__game.stage.heightAt(21, 0) === 0), '낭떠러지 칸 + 바닥');
  // 건너뛰기 → 챕터 1
  await tap(); await p.waitForTimeout(200); await tap(); await p.waitForTimeout(1500);
  const s1 = await ev(() => { const g = window.__game; return { tut: !!g.run?.tutorial, ch: g.run?.chapter, stage: g.run?.stage, room: !!g.stage?.tutRoom, saved: JSON.parse(localStorage.getItem('pixelquest_meta_v1') || '{}').tutorial }; });
  ok(!s1.tut && s1.ch === 1 && s1.stage === 0 && !s1.room && s1.saved === true, `건너뛰면 저장하고 챕터 1로 (${JSON.stringify(s1)})`);
  await shot('6_ch1');
  // 다음 판: 바로 챕터 1
  await p.reload(); await p.waitForTimeout(1500);
  await ev(() => document.querySelector('[data-act="start"]').click()); await p.waitForTimeout(1200);
  ok(await ev(() => !window.__game.run?.tutorial && window.__game.run?.chapter === 1), '두 번째부터는 튜토리얼 없이 챕터 1');
  // 아지트 '튜토리얼 다시 하기' → 끝까지 (끝 단계로 바로) → 아지트로
  await ev(() => { const g = window.__game; g.running = false; g.hooks.onRunEnd(); }); await p.waitForTimeout(600);
  await p.click('[data-act="hub"]'); await p.waitForTimeout(1200);
  ok(await ev(() => !!document.querySelector('[data-act="tutagain"]')), '아지트에 튜토리얼 다시 하기 버튼');
  await shot('7_hub');
  await ev(() => document.querySelector('[data-act="tutagain"]').click()); await p.waitForTimeout(1200);
  ok(await ev(() => !!window.__game.run?.tutorial && window.__game.tut?.step === 'intro'), '아지트에서 다시 시작');
  await ev(() => { const t = window.__game.tut; t.go('done'); t.endT = .2; t.pop = null; }); await p.waitForTimeout(4000);
  ok(await ev(() => !window.__game.tut && !window.__game.running && !!document.querySelector('[data-act="tutagain"]')), '끝나면 아지트로');
  console.log('ERRORS:', errs.length ? errs : 'none'); console.log(fails.length ? 'FAILS ' + fails.length : 'ALL OK');
  await b.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
