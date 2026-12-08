// [qa] 정적 분석: 업그레이드 가격 합·챕터별 적 강화 배율·보스 체력 (config.js를 그대로 읽음)
// 실행: node tools/qa/qa_static.mjs  → docs/qa/data/static.json + 표준 출력
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const C = await import(path.resolve(here, '../../static/game/js/config.js'));
const out = { upgrades: [], groups: {}, chapters: [], bosses: {} };
for (const u of C.UPGRADES) {
  const tot = u.cost.slice(0, u.max).reduce((a, b) => a + b, 0);
  const g = u.group + (u.cls ? '/' + u.cls : '');
  out.upgrades.push({ id: u.id, name: u.name, group: g, max: u.max, first: u.cost[0], total: tot, need: u.need || null });
  out.groups[g] = (out.groups[g] || 0) + tot;
}
// 챕터별 적 강화 (game.js spawnEnemy: 체력 × (1 + .15×스테이지) × (1 + enemyHp × chMul) · 공격 × (1 + enemyPow × chMul), 회차마다 chMul + LOOP.chBonus)
const chMul = { 1: 0, 2: 1, 3: C.FACTORY_CHAPTER.chMul, 4: C.NIGHTCLUB_CHAPTER.chMul, 5: C.ROBOTPARK_CHAPTER.chMul, 6: C.CAVERN_CHAPTER.chMul };
for (const loop of [1, 2, 3]) for (let ch = 1; ch <= 6; ch++) {
  const m = chMul[ch] + C.LOOP.chBonus * (loop - 1);
  out.chapters.push({ loop, ch, chMul: m, hp: +(1 + C.CHAPTER.enemyHp * m).toFixed(2), pow: +(1 + C.CHAPTER.enemyPow * m).toFixed(2), stage2hp: ch <= 2 ? +((1 + C.CHAPTER.enemyHp * m) * 1.15).toFixed(2) : null });
}
for (const [k, e] of Object.entries(C.ENEMIES)) if (e.boss) out.bosses[k] = { name: e.name, hp: e.hp, scrap: e.scrap };
out.heat = C.HEAT; out.loop = C.LOOP; out.supply = C.SUPPLY; out.perkPick = C.PERK_PICK; out.perks = C.PERKS.map(p => `${p.id}(${p.tier}) ${p.name}: ${p.desc}`);
out.trophies = C.TROPHIES.map(t => `${t.id} ${t.name}: ${t.cond}${t.fx ? ' → ' + t.fxDesc : ''}`);
fs.mkdirSync(path.resolve(here, '../../docs/qa/data'), { recursive: true });
fs.writeFileSync(path.resolve(here, '../../docs/qa/data/static.json'), JSON.stringify(out, null, 1));
console.log('업그레이드 그룹 합:', out.groups);
for (const u of out.upgrades) console.log(`${u.group}\t${u.id}\t${u.name}\tmax ${u.max}\t첫 ${u.first}\t합 ${u.total}${u.need ? '\t' + JSON.stringify(u.need) : ''}`);
console.log(out.chapters.map(c => `회차${c.loop} 챕터${c.ch} chMul ${c.chMul} 체력×${c.hp}${c.stage2hp ? '(2스테이지 ×' + c.stage2hp + ')' : ''} 공격×${c.pow}`).join('\n'));
console.log(out.bosses, out.heat, out.loop);
