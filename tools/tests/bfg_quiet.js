// [bfgquiet] 전갈 BFG가 마구 쏴도 (꼬리로 직접 때리는 근접 타격의 정지는 원래대로라 빼고 셈) 화면 흔들림·히트스톱(정지)·화면 밀림이 생기지 않는지 (폭발탄·차지 포 포함)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../static/game');
const SP = path.join(__dirname, 'out'); fs.mkdirSync(SP, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('http://game.test/**', route => { const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; route.fulfill({ status: 200, contentType: TYPES[path.extname(rel)], body: fs.readFileSync(path.join(ROOT, rel)) }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector('[data-act="lab"]').click()); await page.waitForTimeout(1500);
  const r = await page.evaluate(async () => {
    const g = window.__game; g.lab.attack = false; const tail = () => /tailActive|onLand/.test(new Error().stack) && /tailActive/.test(new Error().stack);
    const b = g.labSetMate('bfg'); b.bfg = { ...b.bfg, blast: 1, charge: 1, pierce: 1 };   // 폭발탄·차지 포까지 켬
    const log = { shake: 0, stop: 0, kick: 0 };   // land = 꼬리에 맞아 날아간 몸이 떨어질 때(원래대로, 실패로 안 셈)
    const os = g.shake.bind(g), oh = g.hitstop.bind(g), of = g.stopFor.bind(g), ok = g.kick.bind(g);
    g.shake = (a, h) => { if (a > 0 && /onLand/.test(new Error().stack)) log.land = (log.land || 0) + 1; else if (a > 0 && !tail()) { log.shake++; (log.st ??= []).push(new Error().stack.split('\n').slice(2, 4).join(' / ').replace(/http:\/\/game.test\/js\//g, '')); } return os(a, h); };
    g.hitstop = t => { if (t > 0) log.stop++; return oh(t); };
    g.stopFor = (t, c) => { if (t > 0 && !tail()) { log.stop++; (log.sst ??= []).push(new Error().stack.split('\n').slice(2, 5).join(' / ').replace(/http:\/\/game.test\/js\//g, '')); } return of(t, c); };
    g.kick = (d, k, h) => { if (k > 0 && !tail()) log.kick++; return ok(d, k, h); };
    const es = []; for (let i = 0; i < 8; i++) { const e = g.spawnEnemy('grunt', 1); e.x = b.x + 3 + i * .7; e.z = b.z + (i % 2 ? .4 : -.4); es.push(e); }
    const t0 = performance.now();
    while (performance.now() - t0 < 9000) { await new Promise(r => setTimeout(r, 50)); if (es.every(e => e.dead)) break; }
    return { log, bfg: g.bfg?.log, dead: es.filter(e => e.dead).length };
  });
  console.log(JSON.stringify(r), 'errors', errs.length ? errs : 'none');
  const ok = r.bfg.hits > 0 && r.bfg.blast > 0 && r.log.shake === 0 && r.log.stop === 0 && r.log.kick === 0 && !errs.length;
  console.log(ok ? 'ALL OK' : 'FAIL');
  await browser.close();
})();
