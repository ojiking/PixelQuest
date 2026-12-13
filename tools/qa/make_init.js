// [trueend-qa] 사용법: OUTF=init.json CH=6 LOOP=2 NODE_PATH=$(npm root -g) node tools/qa/make_init.js → qa_bot.js에 INIT=init.json (MODE=arcade, '이어서 하기'로 시작)
// 2회차 챕터 4(나이트클럽) 시작 저장 만들기: 1회차 펄리수 엔딩 · 기본 업그레이드 다 삼 · 동료 전갈
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = '/home/user/pixelquest/static/game';
const CH = +(process.env.CH || 4), LOOP = +(process.env.LOOP || 2);
(async () => {
  const b = await chromium.launch(); const page = await b.newPage();
  await page.route('http://game.test/**', r => { const rel = new URL(r.request().url()).pathname.replace(/^\/+/, '') || 'index.html'; const f = path.join(ROOT, rel); r.fulfill({ status: fs.existsSync(f) ? 200 : 404, body: fs.existsSync(f) ? fs.readFileSync(f) : '', contentType: rel.endsWith('.js') ? 'text/javascript' : rel.endsWith('.html') ? 'text/html' : undefined }); });
  await page.goto('http://game.test/index.html'); await page.waitForTimeout(2500);
  const d = await page.evaluate(async ({ CH, LOOP }) => {
    const C = await import('./js/config.js');
    const up = {};
    for (const u of C.UPGRADES) { if (u.a3 || u.need?.ending || u.need?.scorpMate) continue; up[u.id] = u.base ?? u.max; }
    const m = JSON.parse(localStorage.getItem('pixelquest_meta_v1') || '{}');
    Object.assign(m, { scrap: 400, up, runs: 15, wins: 6, bestChapter: 6, bestLoop: LOOP, tutorial: true, unlocks: { scorpionMate: true, goldAxe: true }, mate: 'scorpion', endingSeen: true, endings: { pearl: true } });
    m.a3 = { ...(m.a3 || {}), endLoop: { 1: 'pearl' }, nc: LOOP >= 2 && CH > 4 ? { 1: 0, 2: 0 } : { 1: 0 } };
    m.trophies = { ...(m.trophies || {}), goldaxe: true };
    const save = { v: 1, chapter: CH, loop: LOOP, perks: [], hp: 1, boss: null, kills: 600, severs: 100, maxCombo: 20, time: 2400, banked: 0, introduced: [], seen: [], at: Date.now() };
    return { pixelquest_meta_v1: JSON.stringify(m), pq_arcade_save_v1: JSON.stringify(save), pq_a3_official: '1' };
  }, { CH, LOOP });
  fs.writeFileSync(process.env.OUTF, JSON.stringify(d)); console.log(Object.keys(JSON.parse(d.pixelquest_meta_v1).up).length, 'upgrades');
  await b.close();
})();
