// [harbor] 얼어붙은 항구 시작 지점·중반 탁 트인 만 확인 (기준: docs/art/ref_frozen_harbor_start.webp)
// 사용: NODE_PATH=$(npm root -g) node harbor_shots.js   (HQ=0 가벼운 화면, ROOT=다른 static/game 폴더, TAG=파일 이름 꼬리표, SEED=무작위 씨앗)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = process.env.ROOT || path.resolve(__dirname, '../../static/game'), SP = path.join(__dirname, 'out');
fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png' };
const TAG = process.env.TAG || 'after', HQ = process.env.HQ !== '0', SEED = +(process.env.SEED || 12345);
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel);
    if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: '' });
    route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)] || 'application/octet-stream', body: fs.readFileSync(f) }); });
  if (HQ) await page.addInitScript(() => { window.__forceHQ = true; });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  await page.keyboard.press('Enter'); await page.waitForTimeout(150); await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
  const ev = (f, a) => page.evaluate(f, a);
  await page.addStyleTag({ content: '#banner{display:none!important}' });
  const ms = await ev(seed => { const g = window.__game; g.run.biomes = ['snow', 'snow']; const R = Math.random; let s = seed; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const t = performance.now(); g.loadStage(0); Math.random = R; return Math.round(performance.now() - t); }, SEED);
  const info = await ev(() => { const st = window.__game.stage; return { L: st.L, bays: st.harborBays && st.harborBays.map(b => [b.x0, b.x1]), segs: st.segments.map(s => s.type + ':' + s.a + '-' + s.b).join(' ') }; });
  console.log('build ms', ms, JSON.stringify(info));
  await page.waitForTimeout(HQ ? 2500 : 1500);
  await page.screenshot({ path: `${SP}/harbor_${TAG}_${HQ ? 'hq' : 'lite'}_start.png` });
  const goto = async x => {
    await ev(x => { const g = window.__game, p = g.player, st = g.stage; for (const e of g.enemies) { e.remove = true; e.dead = true; } g.zoneIdx = st.zones.length; g.lock = null;
      p.maxHp = p.hp = 99999; const s = st.safeSpot(x, 1); p.x = s.x; p.z = s.z; p.vx = p.vz = 0; g.camX = x; g.camMax = x; g.bot.x = s.x - 1.5; g.bot.z = s.z - 1; }, x);
    await page.waitForTimeout(600); await ev(x => { window.__game.camX = x; }, x); await page.waitForTimeout(250);
  };
  await ev(() => { const g = window.__game, f = g.fallOut.bind(g); g.fallOut = a => a === g.player ? (a.y = 0, a.vy = 0) : f(a); });
  const midX = info.bays ? (info.bays[1][0] + info.bays[1][1]) / 2 : Math.round(info.L / 2);
  await goto(midX); await page.screenshot({ path: `${SP}/harbor_${TAG}_${HQ ? 'hq' : 'lite'}_mid.png` });
  await goto(Math.round(midX * .55)); await page.screenshot({ path: `${SP}/harbor_${TAG}_${HQ ? 'hq' : 'lite'}_between.png` });
  console.log('errors', errs.length ? errs : 'none');
  await browser.close(); })();
