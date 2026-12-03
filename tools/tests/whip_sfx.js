// [whipsfx] 채찍 소리 후보 확인: 실제 웹 주소 구조(/PixelQuest/static/game/)로 열어 audio/sfx/whip/ 파일이 404 없이 불러와지고,
// 본 게임 기본 = 후보1, 무기방 = 시험 후보(WHIP_SFX.labDefault), Shift+/ 순환·저장, Shift+' 들어 보기, 채찍 여전사 공격마다 '휙'·'딱'이 나는지
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); const bad = [], fails = [], whipReq = {};
  page.on('pageerror', e => bad.push(e.message));
  await page.route('http://game.test/**', route => { let rel = decodeURIComponent(new URL(route.request().url()).pathname);
    if (!rel.startsWith('/PixelQuest/')) { bad.push('outside ' + rel); return route.fulfill({ status: 404, body: '' }); }
    rel = rel.slice(12); if (rel.endsWith('/') || !rel) rel += 'index.html'; const f = path.join(REPO, rel);
    const ok = fs.existsSync(f); if (/audio\/sfx\/whip\//.test(rel)) whipReq[rel.split('/').pop()] = ok ? 200 : 404;
    if (!ok) { bad.push('404 ' + rel); return route.fulfill({ status: 404, body: '' }); }
    route.fulfill({ status: 200, contentType: TYPES[path.extname(f)], body: fs.readFileSync(f) }); });
  await page.addInitScript(() => { try { localStorage.removeItem('pq_whip'); } catch {} });
  await page.goto('http://game.test/PixelQuest/static/game/?dev=1'); await page.waitForTimeout(1200);
  const ev = f => page.evaluate(f);
  if (await ev(async () => (await import('./js/sfx.js')).whipMode()) !== 's1') fails.push('본 게임 기본이 후보1이 아님');
  await page.mouse.click(640, 200); await page.waitForTimeout(1500);   // 첫 입력 → 파일 효과음 불러오기
  const files = await ev(async () => (await import('./js/config.js')).FILE_SFX.whipFiles.files);
  console.log('whip files requested:', JSON.stringify(whipReq));
  for (const f of files) if (whipReq[f.split('/').pop()] !== 200) fails.push('불러오지 못함 ' + f);
  await ev(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(2000);
  const labDef = await ev(async () => [(await import('./js/sfx.js')).whipMode(), (await import('./js/config.js')).WHIP_SFX.labDefault]);
  console.log('lab mode / labDefault:', labDef); if (labDef[0] !== labDef[1]) fails.push('무기방 시작 후보가 labDefault가 아님');
  // 소리 탭 버튼이 보이는지
  const btn = await ev(() => document.querySelector('[data-lab="whip"]')?.textContent);
  console.log('button:', btn); if (!btn) fails.push('채찍 소리 버튼 없음');
  // 재생 기록: 버퍼 소스(파일) 길이 + 합성 잡음 수
  await ev(() => { window.__rec = []; const st = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer && this.buffer.duration < .7 && this.buffer.duration > .3) window.__rec.push(+this.buffer.duration.toFixed(2)); return st.apply(this, a); };
    const g = window.__game, w = g.whip; window.__calls = []; g.whip = (k, o) => { window.__calls.push(k); return w(k, o); }; });
  await page.keyboard.press("Shift+Quote"); await page.waitForTimeout(500);
  const t1 = await ev(() => window.__rec.splice(0)); console.log("Shift+' audition files:", t1); if (t1.length < 2) fails.push('들어 보기에서 휘두름+딱 두 소리가 안 남');
  // 순환: s1 → s2 … → synth → old → s1, 고를 때마다 저장
  const seen = [];
  for (let i = 0; i < 7; i++) { await page.keyboard.press('Shift+Slash'); await page.waitForTimeout(250); seen.push(await ev(() => localStorage.getItem('pq_whip'))); }
  console.log('cycle:', seen.join(' → '));
  const modes = await ev(async () => (await import('./js/config.js')).WHIP_SFX.modes);
  if (seen.length !== modes.length || new Set(seen).size !== modes.length) fails.push('순환이 모든 모드를 돌지 않음');
  if (await ev(async () => (await import('./js/sfx.js')).recHitsOn()) !== true) fails.push('Shift+/가 타격음 녹음을 건드림');
  // 채찍 여전사 공격: 모드 s1에서 '휙' + '딱'
  await ev(async () => { const s = await import('./js/sfx.js'); s.setWhipMode('s1'); });
  const res = await ev(async () => {
    const g = window.__game; window.__calls.length = 0; window.__rec.length = 0;
    for (const e of g.enemies) { e.dead = true; e.remove = true; g.releaseToken(e); }
    g.lab.attack = true;
    const out = {};
    for (const [type, key] of [['nc_bob', 'ncCrack'], ['nc_mohawk', 'ncQuick'], ['nc_twin', 'ncTwin']]) {
      const p = g.player, e = g.spawnEnemy(type, 1); e.x = p.x + 2; e.z = p.z; e.facing = -1; e.cool = 99; e.hp = 999;
      window.__calls.length = 0;
      e.doAttack(key);
      await new Promise(r => setTimeout(r, 1400));
      out[type] = window.__calls.slice();
      e.dead = true; e.remove = true; g.releaseToken(e);
    }
    return { out, files: window.__rec.slice() };
  });
  console.log('whip calls per attack:', JSON.stringify(res.out), 'file plays:', res.files.length);
  for (const [t, c] of Object.entries(res.out)) { if (!c.includes('swing')) fails.push(t + ' 휘두름 없음'); if (!c.includes('crack')) fails.push(t + ' 딱 없음'); }
  if (!res.files.length) fails.push('채찍 파일이 재생되지 않음');
  // 합성 채찍도 오류 없이
  await ev(async () => { const s = await import('./js/sfx.js'); s.setWhipMode('synth'); s.whip('swing'); s.whip('crack'); for (let i = 0; i < 8; i++) s.whip('crack'); });
  await page.waitForTimeout(300);
  if (bad.length) fails.push(bad.join(', '));
  console.log('checks:', fails.length ? 'FAIL ' + fails.join(' | ') : 'all ok');
  await browser.close();
})();
