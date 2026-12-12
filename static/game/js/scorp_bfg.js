// [ending] 전갈 로봇 BFG (2026-12-06 사용자: '이후 지네로봇은 플라즈마 연발탄을 발사할수 있게 되고 초 강력한 무기가 된다')
//  전갈 엔딩(meta.endings.scorpion)을 본 뒤 동료 전갈(scorp_mate.js ScorpMate)의 stats.bfg가 생김 → 꼬리 끝에서 하늘색 플라즈마 연발탄
//   · 동료일 때: range 안의 가장 가까운 적을 겨눠 burst발씩 (간격 cd)
//   · 주인공이 탔을 때: 바라보는 쪽 앞의 적에게 rideCd마다 자동 사격 (J 꼬리는 그대로)
//  업그레이드(UPGRADES group '전갈 로봇 BFG'): 출력·연사·사거리·관통·폭발탄·BFG 차지 포(큰 플라즈마 구). 수치 config.js BFG
//  탄은 주인공 편 — 주인공·펄리수·관객은 맞지 않음. 적이 죽으면 고어(플라즈마는 잘 끊음 sever)
import { BFG as B, LANE, ONSCREEN } from './config.js';
import { rand, clamp, sign } from './math.js';
import { applyHit } from './combat.js';

const live = e => e && !e.dead && !e.remove && e.alive;
const S = g => (g.bfg && g.bfg.stage === g.stage) ? g.bfg : (g.bfg = { stage: g.stage, bolts: [], log: { shots: 0, hits: 0, charge: 0, blast: 0 } });

// 전갈 몸에서 탄이 나가는 자리 (꼬리 끝 근처 — 머리 위 앞쪽)
function muzzle(m) { return [m.x + m.facing * .35 * m.scale, m.y + 1.45 * m.scale, m.z + .05]; }

// 겨눌 적: 화면 안·사거리 안 가장 가까운 적 (탔을 때는 바라보는 쪽만)
function pick(m, ride) {
  const g = m.game, R = B.range + 2 * (m.bfg.range || 0);
  let best = null, bd = 1e9;
  for (const e of g.enemies) {
    if (!live(e) || e.team !== 'enemy' || e.hidden) continue;
    const dx = e.x - m.x, dz = e.z - m.z;
    if (ride && dx * m.facing < .3) continue;
    if (Math.abs(dz) > 3.2) continue;
    const d = Math.hypot(dx, dz * 1.6);
    if (d > R || d >= bd) continue;
    if (g.onScreenAt && !g.onScreenAt(e.x, e.z, e.y + .9, ONSCREEN.botMargin)) continue;
    best = e; bd = d;
  }
  return best;
}

function fire(m, tgt, big = false) {
  const g = m.game, R = S(g), [x, y, z] = muzzle(m), sp = (big ? B.charge.speed : B.speed) * (1 + .15 * (m.bfg.range || 0));
  const tx = tgt ? tgt.x : m.x + m.facing * 6, tz = tgt ? tgt.z : m.z, ty = tgt ? tgt.y + .9 * (tgt.scale ?? 1) : y;
  const dx = tx - x, dz = tz - z, dy = ty - y, L = Math.hypot(dx, dy, dz) || 1;
  R.bolts.push({ x, y, z, vx: dx / L * sp, vy: dy / L * sp, vz: dz / L * sp, life: big ? 1.6 : B.life, owner: m, big, hit: new Set() });
  if (Math.abs(dx) > .2) m.facing = dx > 0 ? 1 : -1;
  g.debris.sparks(x, y, z, 0x9ff8ff, big ? 16 : 4, big ? 4 : 2);
  g.flashLight?.(x, y, z, { r: big ? 6 : 3, k: big ? 1.8 : .9, life: .12 });
  if (!g.gunSfx?.('plasma', { x, big, owner: m })) g.gunSfx?.('rivet', { x });   // [plasma] 플라즈마 소리 (config.js GUN_SFX.plasma, 무기방 Shift+G) — 'old'면 예전처럼 리벳총 소리
  R.log.shots++; if (big) R.log.charge++;
}

// 매 프레임 (ScorpMate.update 맨 앞): 연발 예약 · 차지 포
export function bfgTick(m, dt) {
  if (!m.bfg || m.state === 'ko' || m.dead || m.hidden) return;
  const g = m.game, ride = !!m.rpRidden;
  if (g.bonus || g.lock?.cutscene) return;
  m.bfgCd = (m.bfgCd ?? .8) - dt; m.bfgChargeCd = (m.bfgChargeCd ?? B.charge.cd * .5) - dt;
  if (m.bfgQueue > 0) {   // 연발 중
    m.bfgGapT -= dt;
    if (m.bfgGapT <= 0) { m.bfgQueue--; m.bfgGapT = B.gap; fire(m, live(m.bfgTgt) ? m.bfgTgt : pick(m, ride)); }
    return;
  }
  if (m.bfgCd > 0) return;
  const t = pick(m, ride);
  if (!t) return;
  if (m.bfg.charge && m.bfgChargeCd <= 0) { m.bfgChargeCd = B.charge.cd; m.bfgCd = 1; fire(m, t, true); return; }
  const rate = m.bfg.rate || 0;
  m.bfgTgt = t;
  m.bfgQueue = ride ? 1 : B.burst + rate; m.bfgGapT = 0;
  m.bfgCd = ride ? B.rideCd : rand(B.cd[0], B.cd[1]) * Math.pow(.9, rate);
}

// 탄 이동·맞힘 (game.update)
export function updateBfg(g, dt) {
  const R = g.bfg; if (!R || R.stage !== g.stage) return;
  for (const b of R.bolts) {
    b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (Math.random() < .6) g.debris.spawn(b.x, b.y, b.z, rand(-.4, .4), rand(-.2, .4), rand(-.3, .3), .55, 1, 1, b.big ? .12 : .05, .18, 0);
    const fy = g.floorAt(b.x, b.z);
    if (b.life <= 0 || g.wallAt(b.x, b.z, b.y - .5) || b.y < (fy > -90 ? fy : 0)) { boom(g, b); b.dead = true; continue; }
    if (b.big) {   // 큰 구: 처음 닿는 적에서 터짐
      for (const v of g.enemies) if (live(v) && v.team === 'enemy' && Math.abs(v.x - b.x) < (v.radius ?? .3) + .35 && Math.abs(v.z - b.z) < .55 && b.y > v.y - .2 && b.y < v.y + 2.4 * (v.scale ?? 1)) { boom(g, b); b.dead = true; break; }
      continue;
    }
    for (const v of g.enemies) {
      if (!live(v) || v.team !== 'enemy' || v.hidden || b.hit.has(v)) continue;
      if (Math.abs(v.x - b.x) > (v.radius ?? .3) + .12 || Math.abs(v.z - b.z) > .4 || b.y < v.y - .1 || b.y > v.y + (v.model?.height ?? 1.8) * (v.scale ?? 1) + .15) continue;
      b.hit.add(v);
      const m = b.owner, pow = (m.power ?? 1) * (m.bfg?.pow ?? 1);
      const ok = applyHit(g, v, { attacker: m, dmg: B.dmg * pow, knock: B.knock, dir: sign(b.vx) || m.facing, zone: b.y - v.y > 1.3 * (v.scale ?? 1) ? 'head' : 'mid', hitstun: .22, hitstop: 0, quiet: true, sever: B.sever, mode: 'cut' });   // [bfgquiet] 정지 없음
      if (ok) { R.log.hits++; g.debris.sparks(b.x, b.y, b.z, 0x9ff8ff, 6, 3); }
      if (m.bfg?.blast) boom(g, b, true);
      if (!m.bfg?.pierce) { b.dead = true; break; }
    }
  }
  R.bolts = R.bolts.filter(b => !b.dead);
}

// 터짐: 큰 구는 큰 폭발, 폭발탄은 작은 폭발 (주인공 편은 다치지 않음)
function boom(g, b, small = false) {
  const m = b.owner;
  if (b.big) { g.explode(b.x, b.z, B.charge.r, B.charge.dmg * (m.power ?? 1) * (m.bfg?.pow ?? 1), m, 'hero', null, 1, true); S(g).log.blast++; return; }
  if (small || m.bfg?.blast) { g.explode(b.x, b.z, B.blast.r, B.blast.dmg * (m.power ?? 1) * (m.bfg?.pow ?? 1), m, 'hero', null, 1, true); S(g).log.blast++; return; }
  g.debris.sparks(b.x, b.y, b.z, 0x9ff8ff, 4, 2);
}

// 그리기 (game.render의 ropeBuf: 인스턴스 큐브 x,y,z,크기,r,g,b)
export function fillBfg(g, buf, n, cap) {
  const R = g.bfg; if (!R || R.stage !== g.stage) return n;
  const put = (x, y, z, size, c) => { if (n >= cap) return; const o = n * 7; buf[o] = x; buf[o + 1] = y; buf[o + 2] = z; buf[o + 3] = size; buf[o + 4] = c[0]; buf[o + 5] = c[1]; buf[o + 6] = c[2]; n++; };
  for (const b of R.bolts) {
    const sp = Math.hypot(b.vx, b.vy, b.vz) || 1, k = b.big ? 2.2 : 1;
    // 탄: 흰 심 + 하늘색 겉 + 길게 끌리는 꼬리 (멀리서도 보이게 굵게)
    put(b.x, b.y, b.z, .17 * k, B.core);
    for (let i = 0; i < (b.big ? 10 : 8); i++) put(b.x - b.vx / sp * i * .1 * k, b.y - b.vy / sp * i * .1 * k, b.z - b.vz / sp * i * .1 * k, (.2 - i * .018) * k, i < 2 ? B.core : B.color);
    if (b.big) for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + g.time * 9; put(b.x + Math.cos(a) * .32, b.y + Math.sin(a) * .32, b.z, .07, B.color); }
  }
  void clamp; void LANE;
  return n;
}
