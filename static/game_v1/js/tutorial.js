// [tutorial] 첫 스테이지 튜토리얼 (2026-12-06 사용자: "첫 스테이지 시작시 조작과 기본적인 룰에 대한 튜터리얼이 있어야 할거같아")
//  게임을 멈추지 않음 — 화면 위쪽 작은 상자에 ① 지금 해 볼 조작 한 가지(해내면 ✓ 뒤 다음) ② 상황에 맞춘 규칙 한 줄(처음 한 번씩)
//  보이는 때: 본 게임 챕터 1 첫 스테이지, 아직 튜토리얼을 끝내지 않았을 때(meta.tutorial). 첫 스테이지를 깨면 끝(main.js가 저장)
//  (H는 화면 아래 조작법 띠 켜기/끄기 — 튜토리얼은 첫 스테이지를 깨면 끝) · 타이틀 '조작법'의 '튜토리얼 다시 보기'로 다시 켬. 수치·문구 config.js TUTORIAL
import { TUTORIAL as TU } from './config.js';

// 조작 단계: 문구(키보드 / 휴대폰) + 해냈는지 확인
const STEPS = [
  { id: 'move',   pc: '<b>WASD</b> 또는 방향키로 이동 — 위아래로 라인을 바꿈', mo: '왼쪽 아래를 <b>드래그</b>해 이동 — 위아래로 라인을 바꿈',
    done: (t, p) => t.moved >= TU.moveDist },
  { id: 'attack', pc: '<b>J</b> 연타 = 콤보 공격', mo: '<b>공격</b> 연타 = 콤보 공격',
    done: t => t.attacks >= TU.attacks },
  { id: 'jump',   pc: '<b>K</b> 점프 — 낭떠러지·벽을 넘음', mo: '<b>점프</b> — 낭떠러지·벽을 넘음',
    done: t => t.jumped },
  { id: 'dash',   pc: '<b>Shift</b> 또는 좌우 두 번 = 대쉬 (대쉬 중 <b>J</b> = 숄더 태클)', mo: '<b>대쉬</b> (대쉬 중 <b>공격</b> = 숄더 태클)',
    done: t => t.dashed },
  { id: 'grab',   pc: '<b>L</b> = 줍기·들기 — 적에게 붙어 L이면 번쩍 들어 던짐', mo: '<b>줍기</b> — 적에게 붙어 누르면 번쩍 들어 던짐',
    done: t => t.grabbed },
];
// 규칙 한 줄: 처음 그 상황이 되면 한 번 (먼저 생긴 것부터 차례로)
const URGENT = new Set(['lock', 'low']);
const TIPS = {
  lock:   { pc: '화면이 잠김 — <b>적을 모두 쓰러뜨려야</b> 앞으로 갈 수 있음' },
  warn:   { pc: '적이 <b>청록색으로 번쩍이며 !</b> = 강한 공격 예고 — 대쉬·점프로 피하기' },
  gore:   { pc: '팔다리를 자르고 잔인하게 끝내면 <b>골드 보너스</b>' },
  gib:    { pc: '떨어진 팔다리·머리·무기는 <b>L</b>로 줍고 <b>J</b>로 휘두름', mo: '떨어진 팔다리·머리·무기는 <b>줍기</b>로 들고 <b>공격</b>으로 휘두름' },
  crate:  { pc: '상자를 부수면 음식·무기 — <b>드럼통</b>은 L로 들어 J로 던지면 폭발', mo: '상자를 부수면 음식·무기 — <b>드럼통</b>은 들어서 던지면 폭발' },
  food:   { pc: '음식은 <b>닿으면 저절로</b> 먹음 (체력 회복)' },
  low:    { pc: '체력이 낮음 — 상자를 부숴 <b>음식</b>을 찾자' },
  pearl:  { pc: '동료 <b>펄리수</b>는 알아서 싸움 — <b>T</b> = 전술 바꾸기', mo: '동료 <b>펄리수</b>는 알아서 싸움 — <b>전술</b> 버튼 = 전술 바꾸기' },
  zone:   { pc: '쓰러져도 모은 <b>골드</b>는 남음 — 아지트 정비소에서 강해져 다시 출동' },
};

export class Tutorial {
  constructor(game, mobile) {
    this.g = game; this.mobile = mobile;
    this.i = 0; this.okT = 0; this.tip = null; this.tipT = 0; this.queue = []; this.seen = new Set();
    this.moved = 0; this.attacks = 0; this.jumped = false; this.dashed = false; this.grabbed = false;
    this.last = null; this.lastAtk = null; this.zone0 = game.zoneIdx; this.t = 0;
    this.log = [];   // 테스트 확인용: 지나간 단계·규칙 id
    // 고어 보너스를 처음 받는 순간 (이 판의 game 객체에만 씌움)
    const gb = game.goreBonus;
    game.goreBonus = (...a) => { this.want('gore'); return gb.apply(game, a); };
    this.undo = () => { delete game.goreBonus; };
  }
  text(o) { return (this.mobile && o.mo) || o.pc; }
  // urgent(화면 잠김·체력 낮음) = 지금 보이는 규칙을 밀어내고 바로 · 나머지는 이동·공격을 배운 뒤 차례로
  want(id, urgent = false) {
    if (this.seen.has(id) || this.cur === id) return;
    if (urgent) { this.queue = this.queue.filter(q => q !== id); this.queue.unshift(id); if (this.tipT > 0 && !URGENT.has(this.cur)) this.tipT = 0; }
    else if (!this.queue.includes(id)) this.queue.push(id);
  }

  // 매 프레임 (main.js — 판이 도는 동안). 화면에 쓸 { step, n, ok, tip } 을 돌려줌
  tick(dt) {
    const g = this.g, p = g.player; this.t += dt;
    if (!p) return null;
    // 조작 확인
    if (this.last) this.moved += Math.hypot(p.x - this.last[0], p.z - this.last[1]);
    this.last = [p.x, p.z];
    if (p.attack && p.attack !== this.lastAtk) this.attacks++;
    this.lastAtk = p.attack;
    if (p.state === 'jump' || (!p.grounded && p.vy > 1)) this.jumped = true;
    if (p.state === 'dash') this.dashed = true;
    if (p.carry || p.grabbing) this.grabbed = true;
    // 단계 넘기기 (✓를 잠깐 보여 주고)
    const s = STEPS[this.i];
    if (s && this.okT <= 0 && s.done(this, p)) { this.okT = TU.okTime; this.log.push(s.id); }
    if (this.okT > 0 && (this.okT -= dt) <= 0) this.i++;
    // 상황 → 규칙 한 줄
    if (g.lock) this.want('lock', true);
    if (g.zoneIdx > this.zone0 && !g.lock) this.want('zone');
    const near = (o, r) => Math.abs(o.x - p.x) < r && Math.abs(o.z - p.z) < r;
    if (g.enemies.some(e => !e.dead && e.attack?.def.telegraph && near(e, 7))) this.want('warn');
    if (g.gibs.list.some(o => o.rest && o.pos && near({ x: o.pos[0], z: o.pos[2] }, 4)) || g.items.some(it => it.kind === 'weapon' && near(it, 4))) this.want('gib');
    if (g.props.some(o => !o.broken && (o.kind === 'crate' || o.kind === 'barrel') && near(o, 6))) this.want('crate');
    if (g.items.some(it => it.kind === 'food' && near(it, 6))) this.want('food');
    if (p.hp < p.maxHp * TU.lowHp) this.want('low', true);
    if (this.i >= 2 && g.bot && !g.bot.scorpMate) this.want('pearl');
    if (this.tipT > 0) this.tipT -= dt;
    const ready = this.queue.findIndex(id => URGENT.has(id) || this.i >= TU.tipsAfter);
    if (this.tipT <= 0 && ready >= 0) {
      const id = this.queue.splice(ready, 1)[0]; this.cur = id; this.seen.add(id); this.log.push('tip:' + id);
      this.tip = this.text(TIPS[id]); this.tipT = TU.tipTime;
    }
    return {
      step: s ? this.text(s) : null, n: this.i, total: STEPS.length, ok: this.okT > 0,
      tip: this.tipT > 0 ? this.tip : null, tipK: Math.min(1, this.tipT / .6),
    };
  }
}
