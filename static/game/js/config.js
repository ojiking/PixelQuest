// =============================================================
//  기획 수치 모음 — 밸런스/기획 실험은 대부분 이 파일만 고치면 됩니다.
// =============================================================

export const V = 0.09;            // 캐릭터 복셀 1칸 크기(미터). 블록 1칸 = 1m
export const GRAVITY = 24;
export const LANE = { zMin: -3.2, zMax: 4.7 }; // 걸어다닐 수 있는 깊이(앞뒤) 범위 — 화면 아래쪽까지
// [wallbody] 서 있는 몸이 벽(컨테이너·건물 앞면) 속으로 파묻히지 않게: 가는 쪽으로 몸 반지름 × k 앞을 미리 살핌
//   (예전엔 몸 가운데 한 점만 살펴 몸 반쪽이 벽 속으로 들어감). 쓰러져 날아가는 몸은 예전대로(벽에 튕김)
export const WALL_BODY = { k: 1 };

// ---------------- 플레이어 ----------------
export const PLAYER = {
  hp: 100,
  speed: 5.0,      // 좌우 이동 속도
  zSpeed: 3.8,     // 앞뒤 라인 이동 속도
  jump: 8.7,
  dashSpeed: 12,     // 대쉬 속도
  dashTime: 0.26,
  dashCooldown: 0.35,
  invulnAfterGetup: 0.7,
};

// ---------------- 동료 로봇 '볼트' ----------------
export const BOT = {
  hp: 80,
  speed: 3.9,
  koTime: 9,             // 쓰러진 뒤 자가 수리까지 걸리는 시간
  koReviveRatio: 0.35,
  spinCooldown: 7,
  rescueHpRatio: 0.4,
  rescueWarp: 3,   // [rescuefix] 구조 프로토콜: 이 초 안에 쓰러진 슈퍼 맥스에게 못 가면 부스터로 곁에 날아옴 (예전: 막히면 판이 영영 안 끝남)
  bashCooldown: 6,
  // 볼트 클래스: 정비소에서 선택
  classes: {
    tank:   { name: '방패형', desc: '튼튼한 몸으로 적을 끌어당기고 플레이어를 지킴', model: 'bot_tank', hp: 130, power: 0.8, speed: 3.5, scale: 1.08 },
    attack: { name: '공격형', desc: '빠르고 강하게 적을 썰어버림',                   model: 'bot_atk',  hp: 70,  power: 1.3, speed: 4.3, scale: 1.0 },
  },
  tactics: [
    { id: 'assault', name: '돌격', desc: '가장 가까운 적을 공격' },
    { id: 'guard',   name: '호위', desc: '플레이어 주변 적 우선, 곁을 지킴' },
    { id: 'pincer',  name: '협공', desc: '플레이어가 때린 적의 반대편에서 공격 (백어택)' },
  ],
};

// ---------------- 공격 정의 ----------------
// startup: 선딜 / active: 판정 / recovery: 후딜 (초)
// range: 앞쪽 판정 거리 [시작, 끝] / depth: 앞뒤(라인) 허용 거리
// zone: 노리는 부위 (high=머리·팔, mid=팔·몸, low=다리)
export const ATTACKS = {
  // 플레이어 맨손 콤보
  // 맨주먹: 앞으로 내딛으며(lunge) 접었던 팔을 곧게 뻗음. 판정 거리·라인 허용 폭을 넉넉하게
  jab:     { startup: .05, active: .09, recovery: .10, range: [.1, 1.5], depth: .68, dmg: 6,  knock: 1.2, zone: 'high', hitstop: .05, anim: 'punchF', lunge: 2.6 },
  cross:   { startup: .06, active: .09, recovery: .12, range: [.1, 1.6], depth: .68, dmg: 8,  knock: 1.6, zone: 'high', hitstop: .06, anim: 'punchB', lunge: 3.2 },
  kick:    { startup: .09, active: .11, recovery: .22, range: [.1, 1.8], depth: .72, dmg: 14, knock: 6,   zone: 'mid',  hitstop: .10, anim: 'kick', knockdown: true, finisher: true, lunge: 3.4 },
  flykick: { startup: .04, active: .40, recovery: .10, range: [0, 1.3],  depth: .55, dmg: 13, knock: 8,   zone: 'high', hitstop: .09, anim: 'flykick', knockdown: true },
  // 대쉬 어택: 몸통 박치기. 맞은 적이 멀리 날아가 다른 적과 부딪힘
  // 숄더 태클: 몸을 낮추고 어깨로 들이받는 돌진기 (돌진 중 무적, 맞은 적은 날아가 다른 적과 충돌)
  dashAtk: { startup: .04, active: .26, recovery: .26, range: [0, 1.35], depth: .65, dmg: 17, knock: 13.5, zone: 'mid',  hitstop: .14, anim: 'dashAtk', knockdown: true, launch: 4.2, momentum: true, shake: .28, armor: true },
  // 공중 무기 휘두르기
  airSlash: { startup: .06, active: .14, recovery: .12, range: [.1, 1.0], depth: .6, dmg: 1.2, knock: 5,   zone: 'high', hitstop: .09, anim: 'swing', weapon: true, knockdown: true },
  // 내려찍기: 공중에서 아래+공격. 착지 충격으로 쓰러진 적까지 짓밟음
  stomp:   { startup: .04, active: 9,   recovery: .25, range: [0, 1.15], depth: .8,  dmg: 16, knock: 3,   zone: 'head', hitstop: .12, anim: 'stomp', aoe: true, otg: true, stomp: true, knockdown: true, mode: 'crush', shake: .25 },
  // 무기 (dmg는 무기 공격력에 곱하는 배율)
  swing:   { startup: .12, active: .10, recovery: .20, range: [.1, 1.0], depth: .6,  dmg: 1.0, knock: 2.5, zone: 'high', hitstop: .07, anim: 'swing', weapon: true },
  // 무기 모션: swing=내려찍기, hslash/hswing=몸을 비트는 가로 휘두르기, golf=올려치기, saw=누르고 있으면 계속 갈기
  slash:   { startup: .07, active: .08, recovery: .14, range: [.1, 1.0], depth: .55, dmg: .8,  knock: 1.2, zone: 'arms', hitstop: .05, anim: 'hslash', weapon: true },
  slashF:  { startup: .10, active: .10, recovery: .26, range: [.1, 1.0], depth: .6,  dmg: 1.4, knock: 4,   zone: 'head', hitstop: .09, anim: 'hslash', weapon: true, knockdown: true, finisher: true },
  chop:    { startup: .20, active: .10, recovery: .30, range: [.1, 1.0], depth: .6,  dmg: 1.0, knock: 2.5, zone: 'mid',  hitstop: .09, anim: 'swing', weapon: true },
  chopF:   { startup: .26, active: .10, recovery: .42, range: [.1, 1.0], depth: .65, dmg: 1.6, knock: 6,   zone: 'mid',  hitstop: .14, anim: 'swing', weapon: true, knockdown: true, finisher: true, shake: .22 },
  golf:    { startup: .24, active: .10, recovery: .34, range: [.1, 1.1], depth: .6,  dmg: 1.0, knock: 2.5, zone: 'head', hitstop: .13, anim: 'golf', weapon: true, knockdown: true, launch: 9.5, finisher: true, shake: .16 },
  // 배트: 어깨 뒤로 크게 들어 올림(예비 동작) → 앞발 내딛고 허리를 돌려 수평으로 후려침 → 반대 어깨 위로 감기는 마무리
  bash:    { startup: .16, active: .09, recovery: .28, range: [.1, 1.05], depth: .7, dmg: 1.0, knock: 4.5, zone: 'mid',  hitstop: .10, anim: 'batswing', weapon: true, shake: .1, lunge: 1.6 },
  bashF:   { startup: .24, active: .10, recovery: .40, range: [.1, 1.1], depth: .75, dmg: 1.6, knock: 10,  zone: 'high', hitstop: .16, anim: 'batswing', weapon: true, knockdown: true, finisher: true, shake: .3, lunge: 2.4, big: true },
  whip:    { startup: .10, active: .12, recovery: .20, range: [.2, 1.0], depth: .85, dmg: 1.0, knock: 1.5, zone: 'low',  hitstop: .05, anim: 'hswing', weapon: true },
  whipF:   { startup: .14, active: .14, recovery: .30, range: [.2, 1.0], depth: .9,  dmg: 1.4, knock: 2.5, zone: 'low',  hitstop: .08, anim: 'hswing', weapon: true, knockdown: true, finisher: true },
  // 화염 분사 (누르고 있기) / 샷건 사격
  flame:    { startup: .08, active: 999, recovery: .15, range: [.2, 1.0], depth: .75, dmg: 1.0, knock: .2, zone: 'all', hitstop: 0, anim: 'flame', weapon: true, hold: true, tick: .1, hitstun: .12, ignite: 3, flame: true },
  // 샷건: 어깨에 붙여 조준 → 발사(큰 반동: 상체가 젖혀지고 총구가 튀고 뒤로 밀림) → 펌프 장전(탄피 배출)
  shotgun:  { startup: .12, active: .05, recovery: .52, range: [0, 1.0], depth: 1.0, dmg: 1.0, knock: 11, zone: 'all', hitstop: .14, anim: 'shoot', weapon: true, knockdown: true, shake: .5, shot: true, recoil: 4.2 },
  // 쌍절곤: 빠른 연타 → 회전 마무리
  nun1:     { startup: .05, active: .07, recovery: .09, range: [.1, 1.0], depth: .5,  dmg: 1.0, knock: .9, zone: 'high', hitstop: .035, anim: 'swing',  weapon: true },
  nun2:     { startup: .05, active: .07, recovery: .09, range: [.1, 1.0], depth: .55, dmg: 1.0, knock: .9, zone: 'mid',  hitstop: .035, anim: 'hslash', weapon: true },
  nunF:     { startup: .08, active: .26, recovery: .26, range: [0, 1.0],  depth: .9,  dmg: 1.5, knock: 6,  zone: 'high', hitstop: .08,  anim: 'wspin',  weapon: true, aoe: true, knockdown: true, finisher: true },
  // 채찍: 빠른 채찍질, 마무리는 적을 끌어당김 (knock 음수)
  lash:     { startup: .11, active: .08, recovery: .14, range: [.2, 1.0], depth: .45, dmg: 1.0, knock: .8, zone: 'arms', hitstop: .04, anim: 'swing', weapon: true },
  pqFlurry: { startup: .3, active: 1.3, recovery: .4, range: [.2, .85], depth: .7, dmg: .45, knock: .4, zone: 'arms', hitstop: .02, hitstun: .3, anim: 'ncflurry', weapon: true, tick: .1, finisher: true },   // [pqflurry] 인간형 펄리수 '오호호호호!!' 채찍 난타(무기방 시험): 0.1초마다 판정 · 끝에 한 대 크게 넘어뜨림(pearl_mate.js) · 자세는 나이트클럽 여전사 응징 광란(ncPose 'ncflurry')
  lashPull: { startup: .12, active: .10, recovery: .28, range: [.3, 1.0], depth: .5,  dmg: 1.3, knock: -11, zone: 'head', hitstop: .08, anim: 'hslash', weapon: true, hitstun: .5, finisher: true, pull: true },
  // 강철 체인 마무리: 제자리에서 돌며 주변을 휩쓸기
  chainSpin: { startup: .16, active: .42, recovery: .35, range: [0, 1.0], depth: 1.1, dmg: 1.4, knock: 8, zone: 'mid', hitstop: .1, anim: 'wspin', weapon: true, aoe: true, knockdown: true, finisher: true, shake: .2 },
  // 적이 무기를 휘두를 때 (예고 동작이 더 김)
  // 방패병·닌자
  eBash:     { startup: .40, active: .18, recovery: .55, range: [-.1, 1.1], depth: .55, dmg: 9, knock: 5.5, zone: 'mid', hitstop: .08, anim: 'dashAtk', knockdown: true, telegraph: true, dash: 6.5 },
  eSlash:    { startup: .18, active: .08, recovery: .28, range: [.1, 1.0], depth: .5, dmg: .75, knock: 2, zone: 'high', hitstop: .06, anim: 'hslash', weapon: true, needArms: true },
  eShuriken: { startup: .22, active: .05, recovery: .30, anim: 'throw', projectile: 'shuriken', dmg: 6, needArms: true },
  eWeapon:  { startup: .42, active: .10, recovery: .50, range: [.1, 1.0], depth: .5,  dmg: .7, knock: 2.5, zone: 'high', hitstop: .07, anim: 'swing',  weapon: true, needArms: true },
  eWeaponH: { startup: .42, active: .12, recovery: .50, range: [.1, 1.0], depth: .55, dmg: .7, knock: 3,   zone: 'mid',  hitstop: .07, anim: 'hswing', weapon: true, needArms: true },
  sledge:  { startup: .42, active: .10, recovery: .50, range: [.1, 1.0], depth: .7,  dmg: 1.0, knock: 5,   zone: 'high', hitstop: .15, anim: 'slam', weapon: true, knockdown: true, finisher: true, shake: .38,
             shock: { radius: 1.9, dmg: .35, zone: 'low' } },
  // [goldaxe] 황금 대도끼 (엔딩 뒤 이스터에그 무기, 수치 GOLD_AXE): 두 손으로 머리 위에서 크게 내려찍기 + 앞쪽 바닥 충격파(at = 몸에서 충격파 중심까지 m)
  gaxe:    { startup: .34, active: .12, recovery: .40, range: [.1, 1.0], depth: .95, dmg: 1.0, knock: 7,   zone: 'mid',  hitstop: .16, anim: 'gslam', weapon: true, knockdown: true, finisher: true, shake: .4,
             shock: { radius: 2.3, dmg: .3, zone: 'low', at: 1.9 } },
  // [goldaxe] 마무리: 도끼를 수평으로 뻗고 제자리 한 바퀴 — 주변 360도를 모두 벰
  gaxeF:   { startup: .22, active: .40, recovery: .42, range: [0, 1.0], depth: 1.35, dmg: 1.25, knock: 12, zone: 'all', hitstop: .18, anim: 'wspin', weapon: true, aoe: true, knockdown: true, finisher: true, shake: .35 },
  saw:     { startup: .12, active: 999, recovery: .15, range: [.1, .95], depth: .55, dmg: 1.0, knock: .3,  zone: 'all',  hitstop: 0, anim: 'saw', weapon: true, hold: true, tick: .09, hitstun: .22 },
  pThrow:  { startup: .10, active: .05, recovery: .22, anim: 'throw', projectile: 'weapon' },
  // 날아차기 해금 전의 약한 공중 공격
  airPunch: { startup: .04, active: .20, recovery: .10, range: [0, 1.05], depth: .5, dmg: 6, knock: 2, zone: 'high', hitstop: .05, anim: 'punchF' },
  // 4연타 콤보의 팔꿈치
  elbow:    { startup: .06, active: .09, recovery: .13, range: [.1, 1.35], depth: .68, dmg: 9, knock: 1.8, zone: 'high', hitstop: .065, anim: 'elbow', lunge: 2.8 },
  pThrowBarrel: { startup: .14, active: .05, recovery: .22, anim: 'throw', projectile: 'barrel' },
  // 잡기 (크루드버스터식 번쩍 들기): 머리 위로 든 적을 J = 바닥에 내동댕이 / L = 앞으로 던지기 (판정은 든 적에게만)
  grabSlam:  { startup: .13, active: .05, recovery: .3, anim: 'slam', grab: 'slam' },
  grabThrow: { startup: .12, active: .05, recovery: .3, anim: 'throw', grab: 'throw' },
  pThrowGib: { startup: .10, active: .05, recovery: .20, anim: 'throw', projectile: 'gib' },
  smash:   { startup: .18, active: .10, recovery: .34, range: [.1, 1.0], depth: .65, dmg: 1.5, knock: 6,   zone: 'high', hitstop: .12, anim: 'swing', weapon: true, knockdown: true, finisher: true },
  // 동료
  botJab:  { startup: .10, active: .08, recovery: .22, range: [.1, 1.2], depth: .5,  dmg: 5,  knock: 1.2, zone: 'high', hitstop: .04, anim: 'punchF' },
  botKick: { startup: .14, active: .10, recovery: .40, range: [.1, 1.4], depth: .55, dmg: 10, knock: 5,   zone: 'mid',  hitstop: .08, anim: 'kick', knockdown: true },
  pqHeel: { startup: .10, active: .10, recovery: .32, range: [.1, 1.3], depth: .6, dmg: 13, knock: 9, zone: 'head', hitstop: .1, anim: 'kick', knockdown: true, finisher: true, shake: .12 },   // [pearlskills] 인간형 펄리수 하이힐 킥 (날려 버려 다른 적과 부딪힘)
  botBash: { startup: .28, active: .30, recovery: .45, range: [-.1, 1.0], depth: .6,  dmg: 10, knock: 10,  zone: 'mid',  hitstop: .10, anim: 'dashAtk', knockdown: true, telegraph: true, dash: 8.5, shake: .15 },
  botSpin: { startup: .15, active: .30, recovery: .35, range: [0, 1.8],  depth: .9,  dmg: 11, knock: 6,   zone: 'mid',  hitstop: .08, anim: 'spin', knockdown: true, aoe: true },
  // 적
  // 인간돼지 물기: 짧게 몸을 던져 덮침 (예고 없음, 약함)
  eBite:   { startup: .22, active: .28, recovery: .55, range: [-.1, .95], depth: .5, dmg: 6, knock: 2, zone: 'mid', hitstop: .05, anim: 'pounce', dash: 6.5, needLegs: true },
  ePunch:  { startup: .38, active: .10, recovery: .45, range: [.1, 1.15], depth: .45, dmg: 7,  knock: 1.6, zone: 'high', hitstop: .06, anim: 'punchF', needArms: true },
  eKick:   { startup: .45, active: .10, recovery: .50, range: [.1, 1.3],  depth: .45, dmg: 8,  knock: 3,   zone: 'mid',  hitstop: .06, anim: 'kick' },
  eSlam:   { startup: .65, active: .12, recovery: .75, range: [-.2, 1.7], depth: .8,  dmg: 18, knock: 6,   zone: 'high', hitstop: .12, bossFF: true, anim: 'slam', knockdown: true, telegraph: true, shake: .25, needArms: true },
  eCharge: { startup: .70, active: .85, recovery: .90, range: [-.2, .9],  depth: .55, dmg: 14, knock: 7,   zone: 'mid',  hitstop: .10, anim: 'charge', knockdown: true, telegraph: true, dash: 9.5, needLegs: true },
  // 사이보그 폭주왕: 전기톱 팔
  eSawRush:  { startup: .60, active: 1.1, recovery: .75, range: [.1, 1.25], depth: .6, dmg: 4, knock: .6, zone: 'all', mode: 'saw', sever: 2.6, tick: .1, hitstun: .26, hitstop: 0, anim: 'saw', telegraph: true, rush: 3.4 },
  eSawSweep: { startup: .55, active: .14, recovery: .65, range: [-.3, 1.95], depth: .85, dmg: 20, knock: 6.5, zone: 'mid', mode: 'saw', sever: 2.2, anim: 'hslash', knockdown: true, telegraph: true, hitstop: .1, shake: .2 },
  // 철거반장: 벽돌 대신 폭탄 드럼통을 머리 위로 번쩍 들어 던짐 (2026-12-01 사용자: '큰 덩치 보스가 코딱지만한 벽돌을 던지는 건 안 어울린다')
  //  들고 있는 동안 맞아서 끊기면 드럼통을 떨어뜨림 → 주인공이 주워 되던질 수 있음. 닿으면 폭발 (같은 편 졸개는 안 다침)
  eHurl:   { startup: .95, active: .05, recovery: .7, anim: 'hurl', projectile: 'barrel', telegraph: true, needArms: true, carry: 'barrel', blast: { radius: 2.5, dmg: 18 } },   // blast: 터질 때 반경(m)·피해
  eThrow:  { startup: .50, active: .05, recovery: .60, anim: 'throw', projectile: 'brick', dmg: 6, needArms: true },
  eFuse:   { startup: .35, active: .05, recovery: 0, anim: 'fuse', telegraph: true, light: true },   // [bomberfuse] 폭죽 꼬마 불붙이기 (startup = BOMBER.light, 맞으면 취소) — 다 붙이면 제자리에서 BOMBER.fuse초 뒤 터짐 (예전: 팔 들기 .8초 → 바로 폭발, 죽어도 즉시 폭발)
  // ======== 육포 공장 적 개성 공격 (2026-12-01 사용자: '적들의 공격 패턴에 개성이 없다') — 동작은 js/factory_foes.js, 수치 FACTORY_FOES
  //  foe: factory_foes.js가 특수 처리하는 공격 종류. 무기를 들고 있어도 eWeapon으로 바뀌지 않음(doAttack). dmg는 무기 배율이 아니라 그대로의 피해
  // 인간돼지 '매달리기': 덮쳐 물기와 같은 도약 → 주인공에게 닿으면 몸에 달라붙어 계속 물어뜯음 (털어내기는 FACTORY_FOES.pig.latch)
  eLatch:   { startup: .41, active: .30, recovery: .55, range: [-.1, .95], depth: .5, dmg: 3, knock: 0, zone: 'mid', hitstop: .05, anim: 'pounce', dash: 7.2, needLegs: true, foe: 'latch', hitstun: .2 },
  // 도살꾼 '광란 난도질': 마체테를 머리 위로 치켜들고 부들부들(예고) → 앞으로 밀고 들어오며 4연속 베기 (tick마다 판정) → 긴 숨 고르기(반격 틈)
  eFlurry:  { startup: .62, active: 1.0, recovery: .9, range: [.1, 1.25], depth: .5, dmg: 5, knock: .9, zone: 'mid', mode: 'cut', sever: 1.6, tick: .25, hitstun: .4, hitstop: .04, anim: 'flurry', telegraph: true, rush: 2.3, needArms: true, foe: 'flurry' },
  // 도살꾼 '도약 내려찍기': 웅크림(예고) → 중거리에서 뛰어올라 주인공 앞에 떨어지며 세로로 쪼갬 (착지할 때 판정, 넘어뜨림)
  eLeap:    { startup: .5, active: 1.2, recovery: .75, range: [-.4, 1.25], depth: .6, dmg: 16, knock: 5, zone: 'head', mode: 'cut', sever: 2.0, hitstop: .12, shake: .3, anim: 'leap', knockdown: true, telegraph: true, needLegs: true, foe: 'leap' },
  // 해체꾼 '고기 갈고리 던지기': 갈고리를 머리 위로 빙빙(예고) → 라인을 따라 일직선으로 던짐 → 걸리면 끌어와 식칼로 내려찍음(eCleave)
  eHook:    { startup: .55, active: .6, recovery: .55, anim: 'hookthrow', telegraph: true, needArms: true, foe: 'hook' },
  // 해체꾼 '식칼 던지기': 빙글빙글 도는 식칼 (빗나가면 다른 적도 벰 — 팔다리가 잘림)
  eCleaverThrow: { startup: .42, active: .05, recovery: .55, anim: 'throw', needArms: true, foe: 'cleaver' },
  // 해체꾼 끌어온 뒤 내려찍기 (짧은 예비 동작, 넘어뜨림)
  eCleave:  { startup: .2, active: .1, recovery: .5, range: [.1, 1.1], depth: .55, dmg: 12, knock: 4.5, zone: 'mid', mode: 'cut', sever: 2.4, hitstop: .1, shake: .15, anim: 'swing', knockdown: true, needArms: true, foe: 'cleave' },
  // 조련사 '긴 사슬 휩쓸기': 사슬을 머리 위로 빙빙(예고) → 허리 높이로 넓게 휩쓸어 앞쪽 3.6 m·라인 앞뒤 넓게 (넘어뜨림)
  eSweep:   { startup: .7, active: .24, recovery: .75, range: [-.3, 3.0], depth: 1.15, dmg: 12, knock: 6, zone: 'low', hitstop: .1, shake: .18, anim: 'chainsweep', knockdown: true, telegraph: true, needArms: true, foe: 'sweep' },
  // 조련사 '호루라기·포효': 고개를 젖히고 호루라기(예고) → 근처 인간돼지가 미쳐 날뜀 (FACTORY_FOES.handler.roar)
  eRoar:    { startup: .75, active: .05, recovery: .6, anim: 'roar', telegraph: true, foe: 'roar' },
  // 조련사 '사슬 낚아채기': 짧은 거리 갈고리 — 걸리면 끌어와 내려찍기(eSlam)
  eYank:    { startup: .5, active: .5, recovery: .5, anim: 'yank', telegraph: true, needArms: true, foe: 'yank' },
  // 인간돼지 '몸통 박치기 도약' (2026-12-02 사용자: '인간돼지 움직임이 훨씬 난폭하게'): 3~5 m 떨어진 곳에서 부들부들 웅크림(예고) → 낮게 멀리 날아들어
  //  들이받음 (밀려남 + 짧은 경직, 넘어뜨리지는 않음). 빗나가면 앞으로 미끄러지며 굴러 숨 고르기 — 수치 FACTORY_FOES.pig.lunge
  eLunge:   { startup: .38, active: .36, recovery: .62, range: [-.1, 1.0], depth: .55, dmg: 6, knock: 4.6, zone: 'mid', hitstop: .06, shake: .1, anim: 'pounce', dash: 10, needLegs: true, foe: 'lunge', hitstun: .32 },
};

// ---------------- 적 ----------------
// 생김새 = 행동 원칙: 모델(외형)마다 고유 AI와 공격을 가집니다.
export const ENEMIES = {
  grunt:   { name: '골목 깡패',    model: 'grunt',   hp: 38,  speed: 2.3,  scale: 1,    ai: 'brawler', attacks: ['ePunch'],                    scrap: [1, 2], pickup: true, pickHead: true, armed: { chance: .22, types: ['pipe', 'bat', 'machete', 'whip', 'nunchaku'] } },
  charger: { name: '돌격 헬멧',    model: 'charger', hp: 60,  speed: 1.7,  scale: 1.08, ai: 'charger', attacks: ['eCharge'],                   scrap: [2, 3] },
  thrower: { name: '벽돌 배달부',  model: 'thrower', hp: 32,  speed: 2.0,  scale: 1,    ai: 'kiter',   attacks: ['eThrow'],                    scrap: [1, 3] },
  brute:   { name: '철거 덩치',    model: 'brute',   hp: 130, speed: 1.35, scale: 1.3,  ai: 'brawler', attacks: ['eSlam', 'ePunch'],           scrap: [3, 5], poise: 14, pickup: true, armed: { chance: .35, types: ['sledge', 'pipe', 'axe', 'chain', 'flail'] } },
  shield:  { name: '맨홀 방패병',  model: 'shielder', hp: 70,  speed: 1.6,  scale: 1.05, ai: 'shield',  attacks: ['eBash', 'ePunch'],           scrap: [2, 4], shield: true },
  ninja:   { name: '그림자 닌자',  model: 'ninja',    hp: 26,  speed: 3.6,  scale: .95,  ai: 'ninja',   attacks: ['eSlash', 'eShuriken'],      scrap: [2, 3], katana: true },
  biker:   { name: '폭주족',       model: 'biker',    hp: 55,  speed: 2.4,  scale: 1,    ai: 'biker',   attacks: ['ePunch'],                    scrap: [2, 4], pickup: true, bike: true },
  // 인간돼지(육포 공장, 1단계 임시 모델 = 깡패 축소): 이성이 없어 주인공을 보면 무작정 돌진 — 구덩이도 피하지 않음(reckless). sight: 알아채는 거리(m)
  //  2026-12-02 '훨씬 난폭하게·훨씬 많이': 체력 22 → 13 (주먹 두 방·마체테 한두 방에 터지는 떼거리), 속도 3.4 → 4.1, 박치기 도약(eLunge)
  humanpig: { name: '인간돼지', model: 'humanpig', hp: 13, speed: 4.1, scale: 1.0, ai: 'humanpig', attacks: ['eBite', 'eLatch', 'eLunge'], scrap: [1, 1], reckless: true, sight: 13 },   // 매달리기·무리 시차·광분·지그재그·박치기·뛰어넘기는 FACTORY_FOES.pig
  // 육포 공장 식인종 셋 (모델: chars_cannibals.js). 아직 출현 곡선(ENEMY_CURVE)에는 넣지 않음 — 챕터 3 연결은 나중에
  //  2026-12-01 개성 공격 (js/factory_foes.js, 수치 FACTORY_FOES):
  //  도살꾼: 광란의 마체테 — 4연속 난도질(eFlurry) + 중거리 도약 내려찍기(eLeap) / 해체꾼: 거리를 두는 잔꾀꾼 — 갈고리로 끌어와 식칼(eHook→eCleave) + 식칼 던지기
  //  조련사: 느린 대장 — 긴 사슬 휩쓸기(eSweep) + 호루라기로 인간돼지 광분(eRoar) + 사슬 낚아채기(eYank). 체인(해금 전이면 파이프)
  cannibal: { name: '도살꾼', model: 'cannibal', hp: 48,  speed: 2.5,  scale: 1,    ai: 'cannibal', attacks: ['ePunch', 'eFlurry', 'eLeap'], scrap: [2, 3], pickup: true, armed: { chance: 1, types: ['machete'] } },
  skinner:  { name: '해체꾼', model: 'skinner',  hp: 40,  speed: 2.6,  scale: 1.05,  ai: 'skinner', attacks: ['ePunch', 'eHook', 'eCleaverThrow', 'eCleave'], scrap: [2, 3], cleaver: true },   // cleaver: 늘 식칼을 듦 (닌자의 katana처럼, 죽으면 떨어뜨림)
  handler:  { name: '조련사', model: 'handler',  hp: 120, speed: 1.3,  scale: 1.2,  ai: 'handler', attacks: ['eSlam', 'eSweep', 'eRoar', 'eYank'], scrap: [3, 5], poise: 16, pickup: true, armed: { chance: 1, types: ['chain', 'pipe'] } },   // 사슬이 아직 해금 전이면 파이프 (weaponOk가 잠긴 무기를 뺌) — 휩쓸기 사슬은 허리 사슬 뭉치를 풀어 씀(그림만)
  bomber:  { name: '폭죽 꼬마',   model: 'bomber',  hp: 14,  speed: 3.7,  scale: .72,  ai: 'rusher',  attacks: ['eFuse'],                     scrap: [1, 1] },
  cyborg:  { name: '사이보그 폭주왕 쇠톱', model: 'cyborg', hp: 700, speed: 1.9, scale: 1.7, ai: 'cyborg', attacks: ['eSawRush', 'eSawSweep', 'eSlam', 'eCharge'], scrap: [45, 45], poise: 34, boss: true, bike: true, saw: true },
  boss:    { name: '철거반장 굴삭', model: 'boss',    hp: 520, speed: 1.6,  scale: 1.55, ai: 'boss',    attacks: ['eSlam', 'eCharge', 'eHurl'], scrap: [30, 30], poise: 30, boss: true },
  // 육포 공장 보스(모델 1단계, 챕터 진행에는 아직 안 넣음): 강철 가면 + 양손 거대 마체테(모델 손에 붙어 있음). 전용 AI는 나중에 — 지금은 철거반장 AI 재사용
  butcher: { name: '강철 가면 도살자', model: 'butcher', hp: 800, speed: 2.0, scale: 1.7, ai: 'butcher', attacks: ['btChop', 'btSpin', 'btLunge', 'btScissor', 'btHurl'], scrap: [45, 45], poise: 34, boss: true },   // 전용 AI: boss_butcher.js, 수치 BUTCHER
};

// 난이도 곡선: 런 진행도 t (0 = 첫 전투 구역, 1 = 보스 직전 구역)
//  from: 처음 등장하는 진행도 (등장하는 구역에서 반드시 1명 이상 소개됨)
//  w: [첫 등장 때 가중치, 막판 가중치] — 진행에 따라 선형 변화
//  perWave: 한 웨이브에 최대 몇 명 (넘으면 졸개로) — [fewblast] 2026-12-08 사용자 "초반 스테이지에 폭파성 적이 너무 많은거 같다"
export const ENEMY_CURVE = {
  grunt:   { from: 0,   w: [6, 2.2] },
  thrower: { from: 0,   w: [1.0, 1.5] },
  charger: { from: .15, w: [1.2, 1.8] },
  bomber:  { from: .4,  w: [.5, .9], perWave: 1 },   // [fewblast] 예전 from .3 · w [1.0, 1.5] · 웨이브당 제한 없음 (챕터 1 판당 약 5마리 = 적의 16%)
  shield:  { from: .45, w: [.9, 1.5] },
  brute:   { from: .6,  w: [.9, 1.7] },
  ninja:   { from: .75, w: [.8, 1.4] },
  biker:   { from: .9,  w: [1.0, 1.5], city: 1.2, perWave: 2 },   // 도심에서는 더 자주 — [fewblast] 예전 city 1.8 · 웨이브당 제한 없음
};
// 웨이브 크기 [초반, 막판], 구역당 웨이브 수 [초반, 막판]
export const WAVE_CURVE = { size: [3, 6.5], waves: [2, 3] };
// [wavecap] 구역 하나의 웨이브 수 상한 (2026-12-09 사용자 "챕터2 … 난이도 곡선이 지나치게 가파른데. 일단 폭발물이 가득한 장소에서 웨이브가 지나치게 많은 느낌이야. 웨이브는 2번 이상을 넘기지 않았으면 해")
// 챕터 번호 → 최대 웨이브 수 (1회차만, 챕터 1도 같이 — 챕터 1이 챕터 2보다 웨이브가 많아지지 않게). 예전: 챕터 2 = 구역마다 3번
export const WAVE_MAX = { 1: 2, 2: 2 };

// ---------------- 떨어진 부위가 튀는 정도 (막장 과장 연출) ----------------
//  times: 최소 튀는 횟수 / speed: 첫 튐 속도(높이 ≈ speed²/44 m) / drop: 튈 때마다 줄어드는 속도 / roll: 튈 때마다 옆으로 차이는 힘
export const GIB_BOUNCE = {
  // 머리: 축구공처럼. 첫 튐을 speed로 차올린 뒤 탄성(bounce)으로 점점 낮아지고, 다 튀면 바닥을 데굴데굴 굴러가다 멈춤
  //  bounce: 탄성(1이면 영원히 튐) / kick: 첫 튐 때 최소 수평 속도 / rollFric: 구를 때 1초에 남는 속도 비율
  head: { speed: 10, bounce: 0.8, keep: 0.88, roll: 0.5, kick: 2.6, rollFric: 0.1 },
  limb: { times: 3, speed: 3.6, drop: 0.85, keep: 0.72, roll: 0.6, spin: 0.75 },  // 팔·다리
};

// ---------------- 해금 전 기본 콘텐츠 ----------------
export const BASE_UNLOCKS = { weapons: ['pipe', 'machete', 'block', 'golf', 'bat', 'katana', 'manhole'], biomes: ['plains', 'city', 'desert', 'snow'], bosses: ['boss', 'cyborg'], factory: true };   // [nounlock] 보스도 처음부터 (챕터 1 = 철거반장, 챕터 2 = 사이보그 폭주왕 — game.js bossFor). 2026-12-04 사용자 "스테이지 해금 요소를 없애는게 나을거 같아 — 초보자가 해금을 몰라 같은 곳만 플레이": 지역 4곳·육포 공장(챕터 3)은 처음부터
// 챕터: 스테이지 2개 + 보스. 보스를 잡으면 아지트를 거쳐 다음 챕터로 (챕터마다 강해짐)
export const CHAPTER = { enemyHp: .25, enemyPow: .12 };
// [ch2ease] 1회차 챕터별 완화 (2026-12-09 사용자 "챕터1 과 챕터2는 처음 플레이 하는 사람도 즐겁게 할 정도의 난이도여야 하고 …" "챕터2도 더 쉽게 수정하자")
//  ch: 적 강화에 쓰는 챕터 수(CHAPTER.enemyHp·enemyPow에 곱함, 예전 = 챕터 − 1) · boss: 그 챕터 보스의 체력·공격력 배율
//  측정(초심자 봇, 수정 전): 챕터 2 판마다 쓰러짐 3~7번, 아케이드 11번째 도전에 깸 — 보스 사이보그 폭주왕 톱 공격이 피해 1위
export const CH_EASE = { 2: { ch: 0, boss: { hp: .75, pow: .85 } } };
// [loop] 회차 (2026-12-07 사용자 "챕터7 부터는 다시 챕터1으로 돌아가야지. 괜히 유저가 헷갈리니깐. 대신 챕터1 (2회차) 라고 쓰면 되겠다")
//  챕터 6(트리플 골든 드래곤)을 깨고 이어 가면 다시 챕터 1부터 같은 길(지역·보스·공장·나이트클럽·로봇 공장·대공동·보너스·컷신), 화면엔 'CHAPTER 1 (2회차)'
//  chapters: 한 바퀴의 챕터 수 · chBonus: 회차가 하나 오를 때마다 적 강화 배율(CHAPTER.enemyHp·enemyPow의 챕터 수)에 더하는 값 (4 = 대공동 chMul — 2회차 챕터 1이 1회차 챕터 6쯤)
export const LOOP = { chapters: 6, chBonus: 4 };
// 챕터별 지역(바이옴) 후보 — 이 안에서 순서만 무작위. 없는 챕터는 네 곳 중 무작위 2곳 (game.js chapterBiomes)
//  2026-12-05 사용자: "뉴욕거리는 … 초보자에게 적합한 스테이지가 아니다. 폭발하는 차량이 잔뜩 나오기때문이다. 뉴욕보다 얼어붙은 항구나, 폐허 초원이 챕터1 용으로 적합하다"
export const CHAPTER_BIOMES = { 1: ['plains', 'snow'], 2: ['city', 'desert'] };

// 전리품 진열대: 조건을 달성하면 얻음. fx가 있는 것은 아지트에서 최대 3개까지 장착 (도움 또는 괴상한 효과)
//  kind: title(호칭, HUD 이름 옆에 표시 가능) / item(진열 물건)
export const TROPHY_SLOTS = 3;
export const TROPHIES = [
  { id: 'rookie',   kind: 'title', name: '신참 해결사',     model: 'medal',     cond: '첫 출동을 마침',                     test: s => s.runs >= 1 },
  { id: 'butcher',  kind: 'title', name: '정육점 주인',     model: 'w_machete', cond: '누적 부위 절단 150회',               test: s => (s.severs || 0) >= 150, fx: 'gore2', fxDesc: '피가 두 배로 튄다 (괴상)' },
  { id: 'homerun',  kind: 'item',  name: '황금 골프공',     model: 'goldball',  cond: '골프 헤드샷 5회',                    test: s => (s.golf || 0) >= 5, fx: 'golfLuck', fxDesc: '골프채가 세 배 자주 나온다' },
  { id: 'kneeking', kind: 'title', name: '내동댕이 장인',   model: 'medal',     cond: '번쩍 든 적을 바닥에 내동댕이 30회',  test: s => (s.knee || 0) >= 30, fx: 'knee', fxDesc: '내동댕이 피해 +40%' },
  { id: 'pyro',     kind: 'item',  name: '그을린 라이터',   model: 'lighter',   cond: '폭발로 적 30명 처치',                test: s => (s.blast || 0) >= 30, fx: 'pyro', fxDesc: '모든 폭발 범위 +25% (내 쪽도 위험)' },
  { id: 'biker',    kind: 'item',  name: '훔친 오토바이 열쇠', model: 'key',    cond: '오토바이 5대 던지기',                test: s => (s.moto || 0) >= 5, fx: 'bikers', fxDesc: '폭주족이 두 배로 몰려온다 (괴상)' },
  { id: 'manhole',  kind: 'item',  name: '맨홀 뚜껑',       model: 'manhole',   cond: '맨홀 뚜껑 3번 획득',                 test: s => (s.manhole || 0) >= 3, fx: 'startLid', fxDesc: '맨홀 뚜껑을 들고 시작' },
  { id: 'demo',     kind: 'item',  name: '철거반장의 안전모', model: 'hardhat', cond: '철거반장 처치',                      test: s => (s.boss_boss || 0) >= 1, fx: 'hp15', fxDesc: '최대 체력 +15' },
  { id: 'saw',      kind: 'item',  name: '쇠톱의 전기톱 팔', model: 'w_chainsaw', cond: '사이보그 폭주왕 처치',             test: s => (s.boss_cyborg || 0) >= 1, fx: 'startSaw', fxDesc: '전기톱을 들고 시작 (내구도 절반)' },
  { id: 'clutch',   kind: 'title', name: '구사일생',        model: 'medal',     cond: '체력 10 이하로 보스 처치',           test: s => (s.clutch || 0) >= 1, fx: 'clutch', fxDesc: '체력 25% 이하일 때 공격력 +35%' },
  { id: 'bath',     kind: 'title', name: '피범벅',          model: 'medal',     cond: '온몸이 피로 물듦',                   test: s => (s.bath || 0) >= 1, fx: 'bloodrush', fxDesc: '피에 젖을수록 빨라짐 (최대 +15%)' },
  // [goldtrophy] 게임 클리어 특전 (2026-12-06 사용자 "게임을 클리어 하면, 클리어 특전으로 황금도끼를 사용할수 있게 할거고. 아지트의 전리품 진열대에서 선택가능하게"): 엔딩을 보면 진열대에 놓임(meta.js markEndingSeen) → 장착하면 스테이지마다 손이 비어 있으면 황금 대도끼를 들고 시작 (game.js giveStartWeapon·loadStage)
  { id: 'goldaxe',  kind: 'item',  name: '황금 대도끼',     model: 'w_goldaxe', cond: '게임 클리어 (엔딩을 봄)',            test: s => (s.ending || 0) >= 1, fx: 'startGoldAxe', fxDesc: '스테이지마다 황금 대도끼를 들고 시작 (내구도 없음 · 버리고 다른 무기를 써도 됨)' },
  { id: 'faller',   kind: 'title', name: '추락 전문가',     model: 'medal',     cond: '낭떠러지에 5번 떨어짐',              test: s => (s.fall || 0) >= 5, fx: 'parachute', fxDesc: '판마다 한 번, 떨어져도 살아남음 (체력 -30)' },
];

// 난이도(클리어할 때마다 한 단계씩 열림, 최대 5): 단계당 효과
// 주변 폭발(드럼통·차·오토바이·폭죽 꼬마)이 뱀돌이·볼트에게 주는 피해 배율 (자기가 터뜨린 폭발에 너무 쉽게 죽지 않게)
export const HERO_BLAST = .55;
// [bal2] '폭발 정리' (docs/plans/balance_fun.md — 2026-12-09 본 게임 반영, 스위치·메뉴 없앰)
//  2026-12-08 사용자: "내 생각에 제일 문제가 되는 몹은 폭탄 꼬마야 사실상 대처가 힘들어" "폭탄 꼬마 + 드럼통 + 차량 이면 환장의 콜라보인데"
//  (폭죽 꼬마는 2026-12-08 본 게임 규칙으로 옮김 — 아래 BOMBER) · fuse: 따로 줄 도화선 시간(초, 비어 있으면 TRAPS)
//  cleanHit: 적을 맞힌 주인공 공격·적의 공격은 드럼통·오토바이·차를 다치게 하지 않음 (일부러 친 것만 터짐 — 적 던지기·보스 들이받기·폭발 연쇄는 그대로)
export const BAL2 = {
  fuse: {},   // 드럼통·오토바이·차 모두 2026-12-08 본 게임에서 늘림 [fuselong] (TRAPS.barrel·moto·car) — 여기 값을 넣으면 그 값
  cleanHit: true,
};
// [bomberfuse] 폭죽 꼬마 (본 게임, bomber.js) — 2026-12-08 사용자 "정확히는 불이 붙기전에 때리면 불을 못 붙이는걸로 하고. 일단 불이 붙으면 제자리에서 폭탄꼬마가 주황색으로 깜빡이고. 꼬마 주변에 깜빡이는 원형 ui로 경고를 주는게 좋을거 같다."
//  light: 불붙이는 동작(초, 이 동안 맞으면 취소 · 죽으면 불발) · fuse: 불붙은 뒤 터지기까지(초, 제자리에 서서 주황 깜빡임 — 맞아도 안 꺼짐)
//  minBoom: 불붙은 뒤 죽으면 몸 자리에서 남은 시간(최소 이 초) 뒤 터짐 · r·dmg: 폭발 반경(m)·피해 (예전 eFuse.explode와 같음)
//  blink: 깜빡임 빠르기 [처음 Hz×2, 끝에 더하는 값] · ring: 바닥 고리 밝기
export const BOMBER = { light: .35, fuse: 1.0, minBoom: .25, r: 1.9, dmg: 24, blink: [6, 16], ring: 1.25 };
ATTACKS.eFuse.startup = BOMBER.light;

// 회복: 스테이지 클리어 시 최대 체력의 20% 자동 회복 (+ 응급 처치 업그레이드). 구역 정리 회복은 없음(0)
export const STAGE_HEAL = .2;
// 고어 보너스: 뱀돌이가 직접 잔혹한 짓을 하면 부품(돈)을 줌 (작은 글씨 + 반짝이는 동전)
export const GORE_BONUS = {
  pqNeck: { v: 4, label: '목 뜯기' },
  pigFeast: { v: 2, label: '식사 방해' },   // [foevar] 시체를 뜯어먹는 인간돼지를 때림   // [pearlskills] 인간형 펄리수 목 조르기 처형
  head:   { label: '머리 절단', v: 3 }, arm: { label: '팔 절단', v: 1 }, hand: { label: '손목 절단', v: 1 }, leg: { label: '다리 절단', v: 1 }, shin: { label: '정강이 절단', v: 1 },
  crushHead: { label: '머리 분쇄', v: 3 }, crush: { label: '분쇄', v: 1 },
  homerun: { label: '홈런', v: 4 }, golf: { label: '헤드샷', v: 3 }, shatter: { label: '산산조각', v: 4 }, bisect: { label: '두 동강', v: 4 },
  blast: { label: '폭사', v: 2 }, knee: { label: '내동댕이', v: 1 },
  burn: { label: '연쇄 화형', v: 1 },
  tutHoop: { label: '골인', v: 2 },   // [tutlevel] 튜토리얼 시험판 둥근 골대에 던져 넣기
  impale: { label: '꼬치', v: 3 },
  lzScale: { label: '황금 비늘', v: 1 }, lzStrip: { label: '비늘 벗김', v: 3 },   // [lzscale] 리자드맨 비늘을 깎을 때마다 · 다 벗겼을 때
  mince: { label: '다짐육', v: 3 }, press: { label: '압착', v: 3 }, saw: { label: '톱질', v: 2 },   // 육포 공장 함정(factory_traps.js)으로 죽인 적: 분쇄기 해치 · 고기 압착기 · 바닥 원형 톱   // 육포 공장: 꼬챙이 구덩이에 떨어뜨림   // 내가 붙인 불이 다른 적에게 옮을 때마다
};
export const ZONE_HEAL = 0;
// [supply] 후반 챕터 보급 (2026-12-06 사용자 "후반 스테이지로 갈수록 상자와 에너지 보급에 너무 박한거 같아")
//  챕터 3~6은 긴 스테이지 하나라 스테이지 사이 회복(STAGE_HEAL)이 없고, 상자도 적음(나이트클럽 0개·대공동 290 m에 6개 — 챕터 1은 100 m에 9개씩 세 스테이지)
//  → 이 챕터들은 구역을 정리할 때마다 주인공 앞에 음식이 떨어짐 + 상자에서 음식이 더 잘 나옴
// [midperk] 긴 스테이지 챕터(3~6)도 특성을 고름 — 예전엔 스테이지 사이에만 골라서 챕터 3~6에선 하나도 못 얻음 (C안 1단계, 2026-12-06 사용자 "c 안으로 가보자. 밸런스에 주의하고")
//  every 구역을 정리할 때마다 (마지막 보스 구역 앞까지) 잠깐 뒤 특성 고르기 화면 — 챕터 3: 2번 · 4: 1번 · 5: 2번 · 6: 3번
// [tutorial] 첫 스테이지 튜토리얼 (2026-12-06 사용자: "첫 스테이지 시작시 조작과 기본적인 룰에 대한 튜터리얼이 있어야 할거같아") — tutorial.js
export const TUTORIAL = {
  moveDist: 3,     // 이동 단계: 이만큼(m) 움직이면 ✓
  attacks: 3,      // 공격 단계: 공격을 이만큼 내면 ✓
  okTime: .9,      // ✓를 보여 주는 시간(초) 뒤 다음 단계
  tipTime: 6.5,    // 규칙 한 줄을 보여 주는 시간(초)
  lowHp: .45,      // 체력이 이 비율 아래면 '음식을 찾자' 규칙
  tipsAfter: 2,    // 조작 단계를 이만큼 넘긴 뒤부터 규칙 한 줄을 보여 줌 (화면 잠김·체력 낮음은 언제든 바로)
};
// [tutlevel] 튜토리얼 레벨 시험판 (무기방 H 키 — 본 게임엔 아직 없음, 기획 docs/plans/tutorial_level.md)
//  테스트 룸: 걷기 → 갱 때리기 → 낭떠러지 점프 → 무기 들고 갱 박살 → 갱을 둥근 골대에 던져 넣기. 안내는 시스템 AI 얼굴 그림 + 대사 상자
//  대사(lines)는 사용자가 쓴 그대로 — 고치지 말 것. 키 안내(hint)만 Claude가 붙임 (휴대폰은 mo)
// [aichat] 아지트 시스템 AI 말풍선 (2026-12-08 사용자 "아지트에서 ai가 말풍선으로 한마디씩 하게 하고 싶어. 게임 팁일수도 있고 써렁한 농담일수도 있고, 들어갈때마다 달라서 재미요소가 되면 좋겠어")
//  아지트에 들어올 때마다 한마디 (말풍선 누르면 다음 한마디). 최근에 한 말은 피함(pq_ai_recent).
//  ※ 대사는 사용자가 문서(아지트 시스템 AI 대사 목록)에서 고친 그대로(2026-12-09) — 농담은 Claude 초안 그대로 둔 것. 문자열 하나 = PC·휴대폰 같음, [PC, 휴대폰] = 키 안내가 다름. {ch} = 방금 깬 챕터 이름
export const AI_CHAT = {
  delay: .7,          // 아지트에 들어와서 말풍선이 뜨기까지(초)
  dur: 9,             // 떠 있는 시간(초) — 지나면 사라짐 (누르면 다음 한마디로 다시 뜸)
  typeCps: 30,        // 글자가 찍히는 빠르기(초당 글자)
  recent: 12,         // 이만큼 최근에 한 말은 다시 안 고름
  ctxP: .6,           // 상황 대사(방금 쓰러짐·클리어 등)가 있으면 그걸 고를 확률
  jokeP: .45,         // 상황 대사가 아닐 때 농담을 고를 확률 (나머지는 팁)
  rich: 600,          // 골드가 이만큼 넘으면 '돈 많다' 대사 후보
  tips: [
    ['적한테 잡히면 J를 마구 누르세요. 손가락이 빠를수록 빨리 풀려요.', '적한테 잡히면 공격 버튼을 마구 누르세요. 손가락이 빠를수록 빨리 풀려요.'],
    ['떨어진 팔다리도 L로 주워서 휘두를 수 있어요. 재활용은 미덕이죠.', '떨어진 팔다리도 줍기 버튼으로 주워서 휘두를 수 있어요. 재활용은 미덕이죠.'],
    ['달리다가 J를 누르면 몸통 박치기! 갱들을 볼링핀이라고 생각하세요.', '대쉬하다가 공격을 누르면 몸통 박치기! 갱들을 볼링핀이라고 생각하세요.'],
    '점프하면서 던지면 더 높이, 더 멀리 날아가요. 물리학이에요. 아마도요.',
    '잔인하게 처리할수록 골드를 더 줘요. 권장 하는건 아닙니다.',
    '폭탄 드럼통은 들어서 던질 수 있어요. 들고 오래 서 있으면 팔만 아파요.',
    '함정에 적을 던져 넣으면 보너스 골드예요.',
    '골프채로 바닥의 머리통을 치면 날아가요. 홀인원은 아직 아무도 못 했어요.',
    '음식은 근처에만 가도 자동으로 먹어요.',
    '골드는 쓰러져도 남아요. 아끼지 말고 업그레이드하세요.',
    '전리품 진열대에서 전리품을 장착할 수 있어요.',
    ['펄리수 씨 전술은 T 키로 바꿀 수 있어요. 말로 하면 안 듣거든요.', '펄리수 씨 전술은 전술 버튼으로 바꿀 수 있어요. 말로 하면 안 듣거든요.'],
    '챕터를 깨면 진행이 저장돼요. 언제 그만두셔도 그 챕터부터 이어서 할 수 있어요.',
    '보스는 큰 공격 뒤에 꼭 틈이 있어요.',
    '방패 든 놈한테는 들이받거나 등 뒤로 돌아가세요.',
    ['화면 아래 조작법은 H 키로 끄고 켤 수 있어요. 다 외우셨으면요.', '조작이 헷갈리면 일시정지 화면에서 조작법을 다시 볼 수 있어요.'],
  ],
  jokes: [
    '주인님, 왕이 넘어지면 뭔지 아세요? …킹콩.',
    '세상에서 가장 가난한 왕은? 최저임금. …웃으셔도 돼요.',
    '소가 웃으면? 우하하. 제 유머 회로가 오늘 컨디션이 좋네요.',
    '오리가 얼면? 언덕. …방금 정비소 온도가 2도 내려갔어요.',
    '어제 갱 한 명이 물건을 반납하러 왔어요. 왼팔을요.',
    '청소 로봇을 하나 더 들이면 안 될까요? 피 얼룩이 제 집게로는 안 지워져요.',
    '정비소 규칙 1조: 남의 팔은 제자리에. 2조: 1조는 잊으세요.',
    '제 꿈은 토스터예요. 빵은 아무도 때리지 않잖아요.',
    '펄리수 씨가 제 집게팔을 자꾸 탐내요. 절대 안 줄 거예요.',
    '드래곤이 셋이면 트리플 골든 드래곤. 제가 셋이면… 그냥 시끄러워요.',
    '주인님 주먹을 정밀 검사했어요. 결과: 단단함. 끝.',
    '오늘의 운세: 피를 보게 됩니다. 매일 같은 운세라 편해요.',
  ],
  ctx: {
    died: ['괜찮아요 주인님. 떨어진 부품은 제가 다시 붙여 드릴게요.', '쓰러지는 것도 훈련이에요. 그렇게들 위안 삼더라고요...', '가끔 부서진 주인님을 주섬 주섬 주워오는게 귀찮기도 해요. 농담이에요.'],
    clear: ['{ch} 클리어! 오늘 저녁은 뱃속에 기름칠좀 해볼까요?', '{ch} 참 잘했어요.'],
    cont: ['앗 계속 하시게요?'],
    rich: ['골드가 넘쳐요. 업그레이드 안 하실 거면 저 고급 오일 한 통만…'],
    first: ['새 몸은 마음에 드세요? 중고라 싸게 샀어요. 농담이에요.'],
  },
};

export const TUT_LEVEL = {
  title: '테스트 룸',     // [tutmain] 본 게임 튜토리얼 배너·스테이지 이름
  L: 66,                 // 테스트 룸 길이(m)
  start: 4,              // 시작 x
  pit: [22, 24],         // 낭떠러지 x 구간 (앞뒤 끝까지 — 점프로만 건넘). 걸으며 뛰면 약 3.8 m 날아감 → 2 m면 가장자리 앞에서 뛰어도 넘음
  gangX: 12,             // 첫 갱 무리 나오는 x
  weaponX: 29, weapon: 'pipe',   // 무기 놓는 자리·종류
  playX: 36,             // 무기 단계 갱 무리 x
  hoop: { x: 52, z: 0.4, y: 1.35, r: 1.15 },   // 둥근 골대: 자리·테 높이·테 반지름(m)
  hoopHit: { r: 1.9, y0: .2, y1: 3.2 },       // 던진 갱이 들어간 것으로 보는 범위 (너그럽게 — 스트레스 푸는 게임)
  // [tutthrow] 골대 조준 (2026-12-07 사용자 "둥근 골대에 집어 넣는것도 대단히 까다로워"): 골대 쪽을 보고 던지면 이 범위 안이면 골대 테 위로 포물선
  aim: { min: .4, max: 11, dz: 4, speed: 10, t: [.35, .95], over: .5 },   // 앞 거리 min~max(m)·깊이 차 dz 안 · 나는 시간 = 거리/speed (t 범위) · 테 위 over m를 지남
  grab: { dx: 1.35, dz: .75 },   // [tutthrow] 던지기 단계 갱 들기 거리 (보통 앞 .95·깊이 .45 → 넓게 — 사용자 "적을 줕잡기가 어려워")
  throwX: 46,            // 던지기 단계 갱 자리
  gates: { move: 19, attack: 19, dash: 19, jump: 30, weapon: 31, play: 43, throw: 60, done: 64 },   // 단계마다 더 못 가는 x (보이지 않는 벽)
  gangs: { attack: 3, dash: 2, play: 4, throw: 2 },
  dashDelay: 1.2,        // [tutdash] 대쉬 단계 갱이 나오기까지(초)     // 단계별 갱 수
  gangHp: .6,            // 갱 체력 배수 (시험이라 약하게)
  moveDist: 3,           // 걷기 단계: 이만큼(m) 움직이면 다음
  typeCps: 32,           // 대사 글자가 찍히는 빠르기(초당 글자)
  praiseTime: 1.5,       // 칭찬 대사를 보여 주는 시간(초) — 지나면 지금 할 일 대사로 돌아감
  failTime: 3.2,         // 떨어졌을 때 대사 시간(초)
  hold: { intro: 3.4, gangs: 2.6, play: 2.4, done: 5.5 },   // 다음으로 저절로 넘어가는 대사의 시간(초)
  lines: {               // 사용자 대사 (2026-12-07, docs/plans/tutorial_level.md 7장 그대로)
    intro: '주인님 새로운 몸은 익숙해 지셨나요. 간단한 테스트를 해보겠습니다.',
    move: '화살표로 움직여 보세요.',
    gangs: '테스트를 위해서 지나가던 갱 몇몇을 잡아왔습니다.',
    attack: 'j 키로 공격하세요.',
    praiseA: ['훌륭해요!!', '최고에요!!'],
    dash: '이번엔 대쉬 공격을 훈련하겠습니다. 달리면서 j 키를 누르면 몸으로 들이받아요. 갱스터들을 볼링핀이라고 생각하세요.',   // [tutdash] Claude 초안 — 사용자 "네가 넣어줘. 대사는 나중에 수정해도 되니까" (2026-12-07, 사용자가 고칠 자리)
    jump: '이번엔 점프를 훈련하겠습니다. 특별히 낭떠러지를 만들었어요. k 키로 점프해서 뛰어 넘으세요.',
    fall: '생각보다 운동신경이 더 없으시네요. 다시 도전하세요.',
    weapon: '좋아요 이번엔 무기를 들어보겠습니다. l키를 사용해서 들어보세요.',
    play: '좋습니다. 악기를 들었으면 연주를 해야죠?',
    praiseB: ['엑설런트!', '고져스!!', '너무 멋져!!'],
    throw: '주인님의 새몸은 무척 강력해서 무기뿐만 아니라 상대방의 몸도 집어 던질수가 있어요. 갱스터를 집어서 둥근 골대에 던져 보세요.',
    done: '오 마이 갓!! 이정도면 완벽해요 새로운 몸에 완전히 적응하셧군요!!',
  },
  // [tutstrict] 그 단계에서 시킨 기술이 아닌 것으로 쓰러뜨렸을 때 잠깐 뜨는 안내 (칭찬 대신, 갱은 새로 데려옴) — Claude 초안, 사용자가 고칠 자리
  //  사용자 "일반 공격을 연습할때, 대쉬 공격이나 던지기를 해도 잘한다고 통과하고, 대쉬 공격 해라고 할때는 일반공격으로 적을 해치워도 잘한다고 칭찬하면서 넘어간다" (2026-12-07)
  wrong: { attack: '그건 일반 공격이 아니에요. J 키로 때려 주세요.', dash: '그건 대쉬 공격이 아니에요. 달리면서 J 키로 들이받아 주세요.' },
  wrongTime: 2.2,
  skip: { confirm: 2.5 },
  // [tutroom] 실내 실험실 테스트 룸 (tut_room.js — 2026-12-07 사용자 "배경이 그냥 야외인데, 실내 실험실 같은 분위기의 배경으로 해줘")
  //  흙빛·채도 낮은 실험실(콘크리트·강철·녹), 선명한 색은 피뿐 — 경고 줄무늬도 바랜 황토색. 네온 금지
  room: {
    s: .25,                          // 복셀 크기(m)
    backZ: -4.75, frontZ: 7,         // 바닥 뒤 끝(= 뒤 벽 앞면) · 앞 끝 z
    wallH: 6.5,                      // 뒤 벽 높이(m) — 고정 카메라 화면 위 끝보다 높게
    pitDepth: 8,                     // 낭떠러지 구덩이 깊이(m, 바닥은 칠흑에 가깝게)
    windows: [[9, 4.5], [33, 5], [55, 4]],   // 관측창 [가운데 x, 폭 m] (y 2.0~3.4, 어두운 유리 너머 흐린 불빛)
    door: [63.5, 3.2],               // 끝 출구 셔터 [가운데 x, 폭]
    capsule: [2.2, -4.1],            // 주인공이 깨어난 재생 캡슐 (깨진 유리, 흘러나온 흐린 호박색 액체)
    lampEvery: 8, lamp: { y: 4.25, z: -4.35, r: 7.5, k: 1.15, c: [1.05, .96, .8] },   // 벽 등: 간격·높이·불빛(반경·세기·색 — 흐린 형광등 흰빛)
    rail: { z: 6.1, h: .7 },         // 앞 난간 (발을 가리지 않는 높이)
    boom: { z0: -4.2, z1: 5.4, y: 1.0, cube: .16, lift: 2.2 },   // 단계 차단기: 뒤 기둥 z0 → 앞 끝 z1, 팔 높이 y, 칸 크기, 올라가는 빠르기(라디안/초)
    col: {
      tile: [0x6c6860, 0x716d65, 0x67635b], joint: 0x47443f, grime: 0x57534b, line: 0x8a7a4a, stripeY: 0x9c7c34, stripeK: 0x2a2826,
      grate: 0x3c3a36, grateH: 0x2a2926, steel: [0x55534f, 0x4b4945, 0x605d58], rust: 0x6a4a32, kick: 0x393836,
      panel: [0x6a6760, 0x635f58, 0x6e6b64], seam: 0x45423d, upper: [0x534f49, 0x4e4a44], glass: 0x1b1f22, glass2: 0x2a3034, frame: 0x47464a,
      pipe: [0x5e5246, 0x6b665e], pitWall: [0x3a3936, 0x33322f], pitBot: 0x161514, bulb: 0xe8dcbc, amber: 0xc48a2c, liquid: 0x7a6436, door: [0x5a564e, 0x4e4a43],
    },
  },   // [tutskip] 건너뛰기: 한 번 누른 뒤 이 시간(초) 안에 다시 누르면 끝냄 (PC Tab · 대사 상자 오른쪽 버튼)        // 안내가 떠 있는 시간(초)
  hint: {                // 대사 아래 작은 키 안내 [PC, 휴대폰]
    move: ['방향키 또는 WASD', '왼쪽 아래를 드래그'], attack: ['J = 공격 (연타 = 콤보)', '공격 버튼 (연타 = 콤보)'],
    dash: ['대쉬 공격: Shift(또는 좌우 두 번)로 달리다가 J — 숄더 태클로 들이받기', '대쉬 버튼으로 달리다가 공격 — 숄더 태클로 들이받기'],
    jump: ['K = 점프 (달리면서 뛰면 더 멀리)', '점프 버튼'], weapon: ['무기 위에서 L = 줍기', '줍기 버튼'],
    play: ['J = 무기 휘두르기', '공격 버튼 = 무기 휘두르기'], throw: ['갱에게 붙어 L = 번쩍 들기 → 골대 쪽을 보고 L = 던지기', '갱에게 붙어 줍기 = 번쩍 들기 → 골대 쪽을 보고 줍기 = 던지기'],
  },
};
export const PERK_PICK = { every: 3, delay: 1.4,
  weights: { c: 60, r: 30, l: 10 },
  skipped: { 3: 2, 4: 1, 5: 2, 6: 3 },   // 챕터 선택으로 건너뛴 긴 챕터가 주던 중간 특성 수 (건너뛴 챕터 보상 — game.startDevChapter)   // [perks2] 등급별 나올 비율 (세 장을 이 비율로 하나씩 뽑음, 같은 특성은 한 번만)
  snack: 1.5, jacket: .88, bloodgold: 1.5, swift: 1.1, vampire: 2, brawler: 1.3, armsman: 1.2, secondwind: .3,
  corpsebomb: { chance: .2, r: 1.7, dmg: 22 }, executioner: .7, pyrofist: .6,   // 시체 폭탄 확률·반지름·피해 · 처형자 머리 즉사 문턱 · 불꽃 주먹 불 시간(BURN.time 배)
};
export const SUPPLY = {
  zoneFood: { factory: 1, nightclub: 2, robotpark: 1, cavern: 2 },   // 구역 정리마다 떨어지는 음식 수 (긴 스테이지 챕터만) — [balance1] 대공동 1 → 2 (테스터: 6장 구역 피해가 5장의 2.5배인데 보급은 같았음)
  extraChance: .4,      // 하나 더 떨어질 확률
  weaponChance: .3,     // 무기도 하나 떨어질 확률 (상자가 적은 곳의 무기 보급)
  ahead: 1.8,           // 주인공 앞 몇 m에 떨어뜨림
  dropH: 4,             // 떨어지기 시작하는 높이(m)
  crateFood: .4,        // 긴 스테이지 챕터의 상자 음식 확률 (보통 .25)
  // [balance1] 게임 테스터 기준선(docs/balance/playtest_baseline.md): 후반 보스방은 회복할 길이 없는 체력 벽이었음
  bossRoomHp: .6,       // 보스 구역에 들어설 때 체력이 이보다 적으면 여기까지 채움 (모든 챕터)
  bossHalfFood: 2,      // 보스 체력이 절반 아래로 처음 내려갈 때 떨어지는 음식 수 (모든 챕터)
  rationCap: 30,        // 특성 '전투 식량'이 한 구역에서 채울 수 있는 최대 체력 (챕터 3 처치 170~200명이라 과했음)
};

// ---------------- 적 공격성 (2026-12-01 QA: '가만히 서 있어도 한참 기다려야 때린다' → 새 방식) ----------------
// tokens: 주인공을 동시에 노리는 근접 적 수(나머지는 거리를 두고 맴돎) · first: 등장 후 첫 공격까지 대기(초)
// wait: 차례를 기다리는 적이 맴도는 거리 · cool: 골목 깡패의 공격 간격(초) · combo: 깡패가 바로 한 대 더 때릴 확률 · comboGap: 그 사이 틈(초)
// 무기방 . 키로 예전 방식과 비교 (저장 키 pq_aggro, 저장값 없으면 새 방식)
export const AGGRO = {
  new: { tokens: 3, first: [.25, .7], wait: [1.7, 2.5], cool: [.55, 1.1], combo: .35, comboGap: .12 },
  old: { tokens: 2, first: [.6, 1.4], wait: [2.3, 3.4], cool: [1.0, 1.9], combo: 0, comboGap: .12 },
};
// ---------------- 보스 공격에 졸개도 휘말림 (2026-12-01 사용자: '철거반장 폭탄 드럼통·보스 내려찍기에 휘말리게, 대신 죽은 만큼 다른 졸개가 더 나와 균형을 맞춰라')
// 대상: 보스의 내려찍기(ATTACKS.eSlam.bossFF) · 철거반장이 던진 폭탄 드럼통 폭발. 보스 자신은 안 다침
// replace: 이렇게 죽은 졸개 수만큼 같은 종류가 다시 나옴(전투 구역 안에서만) · delay: 첫 보충까지 기다림(초) · maxQueue: 보충 대기열 최대 수
export const BOSS_FF = { replace: true, delay: 1.2, maxQueue: 6 };
// ---------------- [dashhit] 적 돌진 공격 판정 (2026-12-03 기획 '대형 적들이 대쉬 공격을 할 때 맞을 만한 위치에 있는데도 공격이 안 먹히고 그냥 뚫고 지나간다')
// 대상: 적의 dash·rush 공격(eCharge·eBash·btLunge·eSawRush·eLunge·eBite·eLatch) — combat.js tryHits / applyHit
// bodyK: 돌진 판정의 깊이(z) = max(공격 depth, bodyK × (적 몸 반지름 + 맞는 몸 반지름)). 예전엔 depth가 몸 크기와 상관없이 .45~.55 고정이라
//        큰 몸(철거반장 1.55배·쇠톱 1.7배·도살자 1.7배)과 겹쳐 보이는데도 그냥 지나갔음. 1보다 작으니 두 몸이 확실히 비켜 서 있으면 안 맞음
// sweep: 지난 판정 자리 → 지금 자리까지 쓸고 지나간 구간 전체로 판정 (낮은 프레임에서 빠른 몸이 프레임 사이로 건너뛰지 않게)
// armor: 돌진(판정 구간) 중 버티는 피해량 — 잽 한 대(6)로는 돌진이 끊기지 않음 (예전: 주먹질만 하고 있으면 돌격 헬멧 돌진이 늘 맞기 전에 끊김). 원래 poise가 더 크면 그 값
//        armorScale: 이 덩치(scale) 이상인 적만 armor와 bodyK 깊이를 씀 (돌격 헬멧 1.08·방패병 1.05·보스들). 작은 인간돼지 박치기는 예전 깊이 그대로, 주먹으로 쳐서 떨어뜨림
//        예고(startup) 중엔 armor 없음 — 예고 동안 먼저 때려 돌진을 끊는 응징은 그대로
// 판정 구간이 끝나는 프레임의 마지막 한 걸음도 판정 (actor.js updateAttack) — sweep이 켜져 있을 때
// bikeRetry: 오토바이 돌진이 무적(일어남·대쉬)에 막힌 몸을 그 돌진 내내 다시 안 치던 것 → 무적이 끝나면 다시 칠 수 있음
// [hitassist] 주인공 편(주인공·펄리수) 공격 판정 너그럽게 (2026-12-06 사용자: "맞췄다고 생각되는데 안맞고 지나가는 경우가 많이 있어", "스트레스를 푸는 용도의 게임이니 히트박스가 너무 빡빡 하지 않았으면 해")
//  잰 값: 적 몸은 화면에 앞뒤(z) ±0.6~0.9 m로 그려지는데 예전 판정은 주인공 중심에서 0.68 m(잽)만 보고 적 몸 두께는 안 셈.
//  적이 주인공 몸에 겹쳐 붙으면(중심이 살짝 뒤) 빗나감, 띄운 적이 1.3 m 위로 뜨면 빗나감.
//  depthBody: 깊이 허용에 맞는 쪽 몸 반경 × 이만큼 더함 · depthAdd: 깊이 허용에 더하는 고정 값(m)
//  near: 몸이 겹친 적 — 주인공 중심보다 이만큼(+적 반경) 뒤까지 맞음(m) · reachAdd: 앞쪽 끝에 더하는 값(m) · yTol: 높이 차 허용(m, 예전 1.3 — 띄운 적 공중 콤보)
//  적의 공격(주인공이 맞는 쪽)은 예전 그대로
export const HIT_ASSIST = { on: true, depthBody: 1.0, depthAdd: .12, near: .2, reachAdd: .15, yTol: 2.2 };

export const DASH_HIT = { bodyK: .9, sweep: true, armor: 12, armorScale: 1.05, bikeRetry: true };

// ================= 강철 가면 도살자 전용 AI (boss_butcher.js, 2026-12-01 사용자: '육포 공장 적들의 공격 패턴에 개성이 없다') =================
// 공격 판정 수치(range는 몸 크기 scale 1.7배가 곱해짐 — 칼이 키보다 길어 아주 멀리 닿음). 모든 공격은 긴 예고 + 응징 틈
// btChop 머리 위 쌍칼 내려찍기(좁은 라인 — 위아래로 비킴) / btSpin 회전 베기(둘레 전체 — 물러남) / btLunge 끌며 찌르기(라인 돌진 — 위아래로 비킴)
// btScissor 가위 자르기(가까운 앞, 낀 작은 졸개는 두 동강) / btHurl 시체 던지기(멀리 — 라인을 따라 날아옴)
// bossFF: 같은 편 졸개도 휘말림 (BOSS_FF 보충 규칙 그대로)
//  [bossfix] 2026-12-02 공격이 두 배쯤 잦아져서 한 방 피해는 조금 낮춤: 내려찍기 26 → 22 · 찌르기 20 → 18 · 가위 22 → 17 · 회전 16(한 번) → 9 × 최대 2번(칼끝이 지나갈 때마다)
export const BUTCHER_ATTACKS = {
  btChop:    { startup: 1.05, active: .10, recovery: 1.55, range: [.1, 3.0], depth: .45, dmg: 22, knock: 7,   zone: 'high', mode: 'cut', sever: 3,   anim: 'btChop',    knockdown: true, telegraph: true, bossFF: true, hitstop: .14, shake: .2, big: true },
  btSpin:    { startup: .95,  active: 1.05, recovery: 1.1, range: [0, 2.6],  depth: 1.5, dmg: 9,  knock: 6,   zone: 'mid',  mode: 'cut', sever: 2.4, anim: 'btSpin',    knockdown: false, telegraph: true, bossFF: true, hitstop: .06, shake: .12, aoe: true, custom: 'spin' },   // [bossfix] custom: 판정은 boss_butcher.js butcherActive가 칼끝을 따라 직접 (BUTCHER.spin)
  btLunge:   { startup: 1.1,  active: .42, recovery: 1.0,  range: [-.1, 2.9], depth: .45, dmg: 18, knock: 9,  zone: 'mid',  mode: 'cut', sever: 2.5, anim: 'btLunge',   knockdown: true, telegraph: true, bossFF: true, hitstop: .12, shake: .25, dash: 10 },
  btScissor: { startup: .75,  active: .12, recovery: .85,  range: [.1, 2.2], depth: .6,  dmg: 17, knock: 5,   zone: 'all',  mode: 'cut', sever: 4,   anim: 'btScissor', knockdown: true, telegraph: true, bossFF: true, hitstop: .12, shake: .2, snip: true },
  btHurl:    { startup: 1.25, active: .05, recovery: .8, anim: 'btHurl', projectile: 'barrel', telegraph: true, needArms: true },   // 'barrel' = 들고 있는 무거운 것(시체 bt_corpse)을 던지는 길 (actor.activeFrame)
};
Object.assign(ATTACKS, BUTCHER_ATTACKS);
// keep: 유지하는 거리(m, ×scale — 내려찍기가 닿는 곳) · turn: 뒤돌기에 걸리는 시간(초, 격노 땐 절반 — 뒤를 잡을 틈) · chainGap: 이어 쓰는 공격 사이 틈(초)
// pick: 공격 고르는 거리(m, ×scale) near 가위·회전 / mid 내려찍기 / far 찌르기·던지기 최대 / hurl 이보다 멀면 시체 던지기도 / spin 이 안에 둘 이상이면 회전
// cool: 공격 뒤 다음 공격까지(초) — 격노 땐 rage.cool배
// chop: shake 내리찍을 때 화면 흔들림 · stuck 칼이 박혀 있는 시간(초, 응징 틈) · stuckMul 그동안 받는 피해 배수 · bladeDown 박힌 칼 각(아래 0 ~ 앞 1.57) · windup 치켜든 칼 각(위 3.14 ~ 뒤 4.71)
// spin: turns 회전 수 · dizzyMul 어지러울 때 받는 피해 배수 / lunge: creep 칼 끌며 다가오는 속도(m/s) · drag 끄는 칼 각 · overMul 쏠렸을 때 받는 피해 배수
// scissor: snipMaxHp 이 체력 이하인 졸개는 가위에 두 동강 / hurl: pickAt 예고 중 시체를 집는 시점(비율) · corpse 날아오는 시체(피해·넉백)
// rage: hp 이 비율 아래로 떨어지면 격노 · atkSpeed 공격 속도 · speed 걷는 속도 배수 · cool 쿨타임 배수 · chain 이어 쓸 확률
//       first 격노 순간 기어 나오는 인간돼지 수 · summon/summonEvery 그 뒤 몇 초마다 몇 마리 · maxMinions 졸개가 이만큼 있으면 안 부름
// [bossfix] 2026-12-02 사용자: '보스가 자꾸 멈칫거리며 서서 맞기만 한다' → 공격 간격(cool)을 절반 이하로, 빠르게 다가오고(speed 1.5 → 2.0), 슈퍼아머(armor)·응징(punish)
// armor: windup 예고(startup) 동안 버티는 피해량(이만큼 맞기 전엔 안 끊김, 휘두르는 순간(active)은 안 끊김) · flinchGap 공격 중이 아닐 때 움찔하는 최소 간격(초 — 그 사이 맞으면 피해만 받고 버팀)
//        burst / burstWin: 공격 중이 아닐 때 burstWin초 안에 이만큼 맞으면 바로 회전 베기로 털어냄(연타 응징) · flinchCool 움찔한 뒤 다음 공격까지 최대(초)
// punish: still 주인공이 이 거리(m) 안에서 이 시간(초) 넘게 가만히 서 있으면 쿨타임 무시하고 바로 공격 · far 이보다 멀면 시체 던지기·찌르기로 거리를 좁힘
// track: 내려찍기·찌르기·가위 예고 동안 라인(z)을 따라오는 속도(m/s, 예고 앞쪽 trackUntil 비율까지만 — 끝에 비키면 피함)
// spin(회전 베기 판정 — 칼끝을 따라감): hitMax 한 몸을 최대 몇 번 · downAt 이 번째로 맞으면 넘어짐 · inner 칼이 닿지 않는 몸 가까운 안쪽(m)
//   reach 칼끝 반지름 상한(m, 몸 크기 1.7 기준 — 바닥 고리 반지름 = 판정 최대 거리, 실제 칼끝은 약 5.3~5.6) · ring 바닥 예고 고리(n 점 수·size 점 크기, 색 0~1: 예고 = warn 청록 ↔ bone 뼛빛 깜빡, 도는 동안 = spark 불꽃빛, dark 바깥 검은 테, trail 칼끝 궤적)
export const BUTCHER = {
  keep: 1.7, turn: .3, chainGap: .15,
  pick: { near: 1.45, mid: 2.6, far: 5.2, hurl: 3.4, spin: 1.9 },
  cool: { btChop: [.55, .95], btSpin: [.6, 1.0], btLunge: [.6, 1.0], btScissor: [.4, .75], btHurl: [.7, 1.1] },
  armor: { windup: 70, flinchGap: 1.5, burst: 42, burstWin: 1.8, flinchCool: .3 },
  punish: { still: .8, near: 6, far: 6.5 },
  track: { speed: 1.4, until: .7 },
  chop: { shake: .5, stuck: 1.05, stuckMul: 1.35, bladeDown: 1.2, windup: 4.55, stuckText: '칼이 박혔다' },
  spin: { turns: 1.75, dizzyMul: 1.2, dizzyText: '휘청', hitMax: 2, downAt: 2, inner: .25, reach: 5.6,
          pose: { armF: 1.05, bladeF: 1.3, armB: -1.0, bladeB: -.65 },   // 회전 자세: 팔 각·칼 각(아래 0 ~ 앞 1.57, 뒤는 음수). 예전(칼 수평 1.62·-1.32)은 칼끝이 1.6 m 높이로 반지름 6.2 m를 돌았음 → 칼끝을 바닥에 긁듯 내려 반지름 약 5.5 m (불꽃이 고리를 따라 튐)
          ring: { n: 96, size: .13, warn: [.5, .95, 1], bone: [.92, .86, .7], spark: [1, .72, .32], dark: [.04, .03, .03], trail: [.75, .7, .62] } },   // 시체 방 바닥이 피범벅이라 핏빛 고리는 묻힘 → 뼛빛·청록 깜빡 + 바깥 검은 테
  lunge: { creep: 1.1, drag: .95, overMul: 1.2 },
  scissor: { snipMaxHp: 60, snipText: '싹둑' },
  hurl: { pickAt: .45, corpse: { dmg: 14, knock: 6, speed: 8, vy: 2.2, grav: 9 } },
  rage: { hp: .5, atkSpeed: 1.25, speed: 1.35, cool: .55, chain: .7, first: 2, summon: 2, summonEvery: 9, maxMinions: 3, minion: 'humanpig',
          banner: '강철 가면 도살자 격노 — 시체 구덩이가 들끓는다', summonText: '시체 더미에서 기어 나옴' },
};

// ---------------- 육포 공장(챕터 3) 층 이동 기반 (factory.js, 구조물 모양 포함, 시험장 = 무기방 '층 시험장') ----------------
// floorH: 한 층 높이(m) · rampBelt: 경사 컨베이어가 위로 실어 나르는 속도(m/s, 서 있기만 해도 올라감) · floorBelt: 바닥 컨베이어가 미는 속도
// spikeDepth: 꼬챙이 구덩이 깊이(층 바닥에서 꼬챙이 받침까지) · camFollow: 카메라가 높이를 따라가는 빠르기(클수록 빨리) · impaleGold: 적을 꼬챙이에 꽂았을 때 골드
// 육포 공장 시험 플레이 (무기방 G 키): 파트를 무작위로 이어 붙인 배치(factory.js assembleFactory) + 파트마다 정해진 전투 구역
export const FACTORY_TRIAL = {
  start: 'machete',   // 시작 자리에 놓이는 무기
};

// ---------------- 육포 공장 스테이지 파트 (factory.js assembleFactory가 무작위로 이어 붙임 — 다른 스테이지의 구간 조합처럼)
// 좌표는 파트 안 x(m, 0 = 파트 시작). 공통:
//  len 길이 · y 층 높이(0 = 1층, 3 = 2층, null = 앞 파트 높이 그대로) · ramp [시작 높이, 끝 높이] (경사 컨베이어 파트)
//  pits [[a, b]] 꼬챙이 구덩이 (1 m 칸에 맞춰 정수) · belts [[a, b, z0, z1, 방향]] 바닥 컨베이어 (z0 ~ z1+1, 방향 +1 = 오른쪽으로 밂)
//  zone { cx 카메라 고정 중심, waves 적 무리, boss } — 트리거 = cx - 2.45 (viewHalf 7 × 0.35, 고정 중심이 cx에 오게)
//  cages [[x, 갇힌 수, [웨이브별 풀려나는 수]]] 탈출 우리 (그 구역 웨이브의 인간돼지가 화면 끝 대신 우리에서 뛰쳐나옴)
//  ambush [[x, 갇힌 수, 풀려나는 수]] 매복 우리 (전투 없는 파트 — 주인공이 FACTORY_CAGE.ambushR 안으로 오면 터짐)
//  racks 육포 건조대 x · decor [[x, 종류, 'back'|'front']] (tools 도구 벽, brine 소금물 통, sacks 자루, crates 육포 상자, bones 뼈 울타리, skulls 해골 더미, chalk 칠판, arch 갈비뼈 아치)
//  hooks 머리 위 갈고리 레일 · gallery 앞 난간(아래층 홀을 내려다보는 전망) · vista 먼 배경 주제(factory_vista.js)
//  pitStart / pitEnd 구덩이가 파트 시작·끝에 붙음 (구덩이끼리 연달아 붙지 않게) · needPitBefore 앞 파트가 구덩이로 끝나야 함
//  belts의 6번째 'rev' = 주기적으로 방향이 뒤집히는 컨베이어 (FACTORY.revBelt) · line { x0, x1, z } 길을 가로지르는 도축 레일(FACTORY_LINE)
//  traps [[x, 종류, z]] 이 파트에 꼭 두는 함정 (grinder 분쇄기 해치·press 고기 압착기·saw 바닥 원형 톱 — FACTORY_TRAPS, 나머지는 자동 채우기)
//  racks는 '후보 자리' — 무작위 조립에선 전투 파트 두 개에 하나꼴로만 건조대를 둠(FACTORY_ASSEMBLY.rackEvery), 고정 배치는 전부
// 2026-12-02 사용자: '인간돼지 수는 훨씬 많게, 조금 더 어렵게' → 웨이브마다 인간돼지 6~10마리 떼 + 식인종 2~4 (전엔 2~3마리 + 1~3)
//  pk(n, 앞, 뒤): 인간돼지 n마리를 가운데 두고 앞뒤로 다른 적 (인간돼지는 FACTORY_FOES.pig.spawnGap 간격으로 우르르 쏟아짐)
const pk = (n, pre = [], post = []) => [...pre, ...Array(n).fill('humanpig'), ...post];
// [foevar] 2026-12-09 테마 웨이브 (사용자 "B랑 C A적용시키고" — 기획 docs/plans/factory_foes_variety.md): 예전엔 모든 웨이브가 '돼지 n + 사람 1~2'라
//  적 공격의 약 70%가 돼지 덮치기였음 → 웨이브마다 성격이 다른 틀. 맨 앞 '#이름'은 테마 표시(game.updateZones가 떼어 냄 → lock.theme)
//  hunt 돼지 사냥: 조련사가 사슬에 묶어 끌고 옴 → 가까이 오면 호루라기(광분 + 일렬 돌격). 조련사를 먼저 잡으면 돼지가 흩어짐 (한쪽에서 함께 등장)
//  butcher 도살 반: 도살꾼 여럿 (기어 나오는 돼지 없음) · ambush 갈고리 매복: 해체꾼 둘이 거리를 두고 갈고리·식칼 · horde 떼거리: 예전 방식 · stew 섞어찌개: 마지막 전투
//  탈출 우리가 웨이브마다 돼지를 빼 가므로 웨이브마다 돼지 3마리 이상
const TW = {
  hunt: (n, ex = []) => ['#hunt', 'handler', ...Array(n).fill('humanpig'), ...ex],
  butcher: (k, n) => ['#butcher', ...Array(k).fill('cannibal'), ...Array(n).fill('humanpig')],
  ambush: (n, ex = []) => ['#ambush', 'skinner', 'skinner', ...Array(n).fill('humanpig'), ...ex],
  horde: (n, ex = []) => ['#horde', ...Array(n).fill('humanpig'), ...ex],
  stew: n => ['#stew', 'cannibal', 'skinner', 'handler', ...Array(n).fill('humanpig')],
};
const W_1F = [TW.hunt(5, ['cannibal']), TW.butcher(2, 7)];   // [foevar] 고정 배치(시험 플레이)도 테마 웨이브 (예전 pk(6,…)·pk(7,…))
const W_2F = [TW.ambush(5, ['cannibal']), TW.butcher(2, 7)];
// 무작위 조립의 난이도 단계 (2026-12-01 사용자: '스테이지가 너무 짧다' → 길이 2배, 전투 4~6개): 전투 파트 순서대로 1→4단계
//  (파트 자체 waves 대신 씀 — 고정 배치는 파트 waves 그대로). 단계마다 변형 몇 개 중 하나. 탈출 우리가 웨이브마다 인간돼지를 빼 가므로 웨이브마다 인간돼지 2마리 이상
//  2026-12-02 떼거리: 1단계: 2웨이브·돼지 6~7 + 1~2 / 2단계: 2웨이브·돼지 7~8 + 2(조련사) / 3단계: 3웨이브·돼지 8~9 + 2~3(해체꾼·조련사) / 4단계: 3웨이브·돼지 9~10 + 2~4
//  + 싸우는 동안 화면 끝에서 더 기어 나오는 인간돼지(FACTORY_FOES.pig.trickle, 단계별 웨이브마다 2~5)
export const FACTORY_WAVES = [   // [foevar] 웨이브 크기·도살꾼 수는 예전 표(FACTORY_WAVES_OLD)와 비슷하게 — 단계 0: 7~8마리 · 1: 9 · 2: 10~11 · 3: 11~13
  [[TW.hunt(5, ['cannibal']), TW.butcher(2, 5)],
   [TW.butcher(2, 5), TW.horde(7, ['cannibal'])],
   [TW.hunt(5, ['cannibal']), TW.ambush(4, ['cannibal'])]],
  [[TW.hunt(6, ['cannibal']), TW.ambush(6, ['cannibal'])],
   [TW.butcher(2, 7), TW.hunt(7, ['cannibal'])],
   [TW.ambush(6, ['cannibal']), TW.horde(7, ['handler', 'cannibal'])]],
  [[TW.hunt(8, ['cannibal']), TW.butcher(3, 7), TW.ambush(7, ['cannibal'])],
   [TW.ambush(7, ['cannibal']), TW.horde(8, ['handler', 'cannibal']), TW.butcher(3, 8)],
   [TW.butcher(3, 7), TW.hunt(8, ['skinner']), TW.horde(10, ['cannibal'])]],
  [[TW.hunt(9, ['cannibal']), TW.ambush(8, ['cannibal']), TW.stew(9)],
   [TW.butcher(3, 9), TW.horde(11, ['handler']), TW.stew(10)],
   [TW.ambush(9), TW.butcher(3, 9), TW.stew(10)]],
];
export const FACTORY_WAVES_OLD = [   // [foevar] 예전 웨이브 (비교용 — 무기방 V 키 '예전 떼거리')
  [[pk(6, ['cannibal']), pk(7, ['cannibal'], ['cannibal'])],
   [pk(6, [], ['cannibal']), pk(7, ['cannibal', 'cannibal'])]],
  [[pk(7, ['cannibal'], ['cannibal']), pk(8, ['handler'], ['cannibal'])],
   [pk(7, ['cannibal'], ['skinner']), pk(8, ['skinner'], ['cannibal'])]],
  [[pk(8, ['cannibal'], ['skinner']), pk(8, ['handler'], ['cannibal']), pk(9, ['skinner', 'cannibal'], ['cannibal'])],
   [pk(8, ['handler'], ['cannibal']), pk(8, ['skinner'], ['cannibal']), pk(9, ['handler', 'skinner'])]],
  [[pk(9, ['skinner', 'cannibal'], ['cannibal']), pk(9, ['handler'], ['skinner']), pk(10, ['handler', 'skinner'], ['cannibal'])],
   [pk(9, ['handler', 'cannibal'], ['skinner']), pk(9, ['skinner', 'skinner'], ['cannibal']), pk(10, ['handler', 'handler'], ['cannibal', 'skinner'])]],
];
export const FACTORY_PARTS = {
  entrance:    { len: 12, y: 0, vista: 'breeding', traps: [[9, 'press']], decor: [[3, 'tools', 'back'], [8, 'crates', 'front'], [9.5, 'brine', 'back']] },
  pen1F:       { len: 18, y: 0, vista: 'breeding', zone: { cx: 8, waves: W_1F }, traps: [[7.5, 'grinder', -1.7]], cages: [[2, 4, [2, 2]], [13, 4, [2, 1]]], racks: [4.5, 12], decor: [[7.5, 'skulls', 'back'], [16, 'sacks', 'front']] },
  belt1F:      { len: 18, y: 0, vista: 'slaughter', zone: { cx: 9, waves: W_1F }, belts: [[3, 15, -3.2, -1.5, -1]], cages: [[16, 4, [2, 2]]], racks: [7], decor: [[1, 'bones', 'back'], [12, 'crates', 'front']] },
  pit1F:       { len: 20, y: 0, vista: 'slaughter', zone: { cx: 8, waves: W_1F }, pits: [[16, 18]], cages: [[3, 4, [2, 2]]], racks: [10], decor: [[12, 'tools', 'back'], [6, 'sacks', 'front']] },
  rampUp:      { len: 12, ramp: [0, 3], vista: 'conveyors' },
  rampDown:    { len: 12, ramp: [3, 0], vista: 'conveyors' },
  gallery:     { len: 10, y: 3, vista: 'lowerHall', gallery: true, traps: [[4.5, 'saw', .9]], racks: [7], decor: [[3, 'chalk', 'back']] },
  galleryAmb:  { len: 10, y: 3, vista: 'lowerHall', gallery: true, ambush: [[5, 4, 3]], racks: [8.5] },
  edgePit2F:   { len: 17, y: 3, vista: 'slaughter', zone: { cx: 7, waves: W_2F }, belts: [[6, 14, -3.2, -1.5, 1]], pits: [[14, 17]], pitEnd: true, cages: [[3, 4, [2, 2]]], racks: [10], decor: [[0.5, 'bones', 'back']] },
  twoPits2F:   { len: 22, y: 3, vista: 'slaughter', zone: { cx: 11, waves: W_2F }, pits: [[0, 2], [20, 22]], pitStart: true, pitEnd: true, cages: [[6, 4, [2, 1]], [16, 4, [1, 2]]], racks: [11], decor: [[11, 'brine', 'back']] },
  cross2F:     { len: 18, y: 3, vista: 'conveyors', zone: { cx: 9, waves: W_2F }, belts: [[2, 16, -3.2, -1.5, 1], [2, 16, 2.7, 3.7, -1]], hooks: true, cages: [[9, 4, [2, 2]]], racks: [17.2, .8], decor: [[1, 'sacks', 'front'], [16.5, 'skulls', 'back']] },
  beltCorridor:{ len: 13, y: null, vista: 'conveyors', belts: [[0, 13, -3.2, 3.7, -1]], needPitBefore: true, hooks: true, decor: [[6, 'skulls', 'back']] },
  ambushHall:  { len: 12, y: null, vista: 'breeding', ambush: [[3, 4, 3], [9, 3, 2]], hooks: true, decor: [[6, 'arch', 'back']] },
  // 새 전투 파트 (2026-12-01 긴 스테이지용 — 같은 파트가 너무 자주 되풀이되지 않게)
  // 우리 줄 광장: 뒤쪽에 우리 4개가 나란히 — 웨이브마다 차례로 문이 터짐(1·2번 → 3·4번 → 남은 놈 전부)
  penRow1F:    { len: 24, y: 0, vista: 'breeding', zone: { cx: 12, waves: W_1F }, cages: [[6.5, 3, [2, 0, 1]], [10, 3, [1, 1, 1]], [14, 3, [0, 2, 1]], [17.5, 3, [0, 1, 2]]], racks: [21.5, 2.5], decor: [[1.5, 'bones', 'back'], [21.5, 'chalk', 'back'], [4, 'sacks', 'front']] },
  // 역회전 컨베이어 라인: 길 전체가 컨베이어 — 몇 초마다 멈칫(경광등 깜빡) 뒤 방향이 뒤집힘 (FACTORY.revBelt). 아무 층
  revBelt:     { len: 24, y: null, vista: 'conveyors', zone: { cx: 12, waves: W_1F }, belts: [[3, 20, -3.2, 3.7, 1, 'rev']], racks: [21.8, 1.5], decor: [[1, 'crates', 'front'], [22.5, 'sacks', 'back']] },
  // 도축 라인: 뒤에서 나온 레일이 길을 가로질러 다시 뒤로 — 매달린 고깃덩이가 계속 흘러가며 부딪힌 사람을 밀쳐 넘어뜨림 (FACTORY_LINE). 아무 층
  hookLine:    { len: 22, y: null, vista: 'slaughter', zone: { cx: 11, waves: W_1F }, line: { x0: 4, x1: 18, z: .4 }, racks: [20.5, 1.5], decor: [[1, 'tools', 'back'], [20.6, 'brine', 'back']] },
  // 마지막: 무너지는 바닥(slab) → 수십 m 수직 갱도를 덜컹대며 떨어짐 → 갱도 바닥(0~10) → 통로(10~22: 꼬챙이 구덩이 + 매복 우리) → 시체 방(22~52) 보스전 (FACTORY_FINALE)
  // [finale] 2026-12-02 사용자: '보스전이 낙하 구역과 시체 방에 걸쳐 애매함' → 갱도 바닥·통로·시체 방을 따로. 보스 구역은 착지 뒤(after 'landed') 방 한가운데(cx 37)에 와야 잠김 (trig = 트리거 자리)
  //  len = FACTORY_FINALE.slab + pass + room (갱도 폭 = 무너지는 판 길이)
  finale:      { len: 52, y: 3, vista: 'corpsepit', finale: true, pits: [[14, 16]], ambush: [[19, 2, 2]],
                 zone: { cx: 37, trig: 36, boss: true, after: 'landed', waves: [['butcher', 'humanpig', 'humanpig']] } },
};
// 조립 규칙 (assembleFactory): 입구로 시작, 피날레로 끝 · 보스 전 전투 파트 arenas개 · 층이 다르면 경사로 파트를 끼움 · 구덩이 파트끼리 연달아 금지
//  · 경사로 바로 뒤 구덩이 금지 · 전망(gallery) 파트 최소 1개 · 전체 길이 len 범위 · 맞지 않으면 다시 뽑음(tries), 끝내 안 되면 고정 배치
//  (2026-12-01 길이 2배) · 전투 사이엔 늘 쉬어 가는 파트(경사로·전망·매복 통로·컨베이어 통로) · 층 이동(경사로)이 피날레 앞 2층 포함 minMoves번 이상, 그중 내리막 1번 이상
//  · 같은 전투 파트는 되도록 한 번만 (다 쓰면 최근 두 전투에 없던 것) · 웨이브는 전투 순서대로 난이도 단계(FACTORY_WAVES)
// arenaW: 전투 수(arenas[0]부터) 뽑는 무게 · first2F: 첫 전투가 2층일 확률 · pSwitch: 다음 전투가 층을 바꿀 확률 · pExtra: 쉬어 가는 파트를 하나 더 붙일 확률
// rackEvery: 전투 파트 몇 개마다 육포 건조대 하나 (2번째·4번째·6번째 전투) · maxAmbush: 매복 통로는 한 판에 이만큼까지
// [finale] len: 피날레 파트가 26 → 52 m로 늘어난 만큼(+26) 범위도 같이 올림 (나머지 파트 길이 분포는 그대로)
export const FACTORY_ASSEMBLY = { arenas: [4, 6], arenaW: [.3, .4, .3], len: [246, 306], tries: 300, first2F: .3, pSwitch: .65, minMoves: 3, pCorridor: .6, pAmbush: .45, pGallery: .7, pExtra: .35, rackEvery: 2, maxAmbush: 2 };
// 고정 배치 (테스트·층 시험장 F 키): 승인된 v2 순서
export const FACTORY_FIXED = ['entrance', 'pen1F', 'rampUp', 'gallery', 'edgePit2F', 'beltCorridor', 'finale'];

// 피날레: 바닥 붕괴 → 단계별 낙하 → 시체 구덩이 (factory.js 구조, game.updateCollapse 연출)
// slab: 무너지는 바닥 길이(m, 파트 앞쪽) · trigger: 파트 시작에서 이만큼 들어오면 금이 감 · crack: 금 가는 시간(초) · floorY: 구덩이 바닥 높이(m)
// stops: 걸리는 높이들 (그 사이는 자유 낙하) · hang: 걸려 있는 시간(초) · grav/vmax: 바닥 낙하 가속·최고 속도 · jolt: 걸릴 때 화면 흔들림(점점 세게)
// riders: 두 번째로 걸렸을 때 위에서 뛰어내려 같이 떨어지는 적 · camFollow: 낙하 중 카메라가 높이를 따라가는 빠르기 · mounds: 바닥 시체 더미(낮은 턱, 올라설 수 있음)
// [finale] 착지 뒤 구조 (2026-12-02): 갱도 바닥 [0, slab) → 통로 [slab, slab+pass) → 시체 방 [slab+pass, slab+pass+room) — 파트 len과 맞출 것
//  pass: 통로 길이(m) · room: 시체 방 길이(m, 잠긴 화면 반폭 약 13.5 m보다 넉넉히 — 잠긴 화면에 통로·갱도가 안 보이게) · breachH: 갱도 오른쪽 벽이 찢어진 구멍 높이(m)
//  doorH / doorZ: 시체 방 입구(부서진 문) 높이·뒤쪽 끝 z (그 뒤는 벽) · roomH: 방 옆벽 높이 · throne: 방 뒤 가운데 시체 왕좌(파트 안 x) — 방 깊은 곳(z < -7)은 FACTORY_VISTA.room
//  rageZ: 격노한 도살자가 부른 인간돼지가 기어 나오는 뒤쪽 시체 더미 앞 z · rageIn: 잠긴 화면 끝에서 안쪽으로 들어온 거리 범위(m)
export const FACTORY_FINALE = {
  slab: 10, trigger: 3, crack: 1.3, floorY: -36,
  stops: [-5, -14, -24], hang: [1.6, 1.3, 1.0], grav: 13, vmax: 15, jolt: [.9, 1.15, 1.4], landShake: 1.9,   // [bossfix] 흔들림 .35·.5·.7·1.0 → 두세 배
  // [bossfix] 2026-12-02 사용자: '붕괴 연출 임팩트가 약하다 — 걸릴 때마다 최소한 묵직한 쿵 소리·화면 흔들림·진동' (game.slabImpact·slabScrape)
  //  step 걸릴 때마다 세기 +비율 · landK 착지 세기 · stop/stopStep/landStop 멈춤(히트스톱, 초) · kick 화면이 아래로 덜컥 밀리는 양 · slamVol 내동댕이 녹음 크기 · blastVol 착지 폭발 녹음 크기
  //  vib/vibStep/landVib 진동 길이(ms) · sparks 걸린 자리 불꽃 수 · dust 흙먼지 덩이 수 · fallShake 자유 낙하 중 떨림 · scrapeSparks 초당 벽 긁는 불꽃 · scrapeGap 긁는 소리 간격(초)
  impact: { step: .35, landK: 2.1, stop: .12, stopStep: .05, landStop: .24, kick: .22, slamVol: 1.0, blastVol: .55, vib: 140, vibStep: 60, landVib: 380, sparks: 22, dust: 18, fallShake: .12, scrapeSparks: 26, scrapeGap: .11 },
  land: { bleed: 14, blood: 14, chunks: 10 },   // 착지: 시체 더미에 처박혀 튀는 피 줄기 수·세기, 살점 덩어리 수
  riders: { at: 1, types: ['humanpig', 'humanpig'] }, camFollow: 14,
  pass: 12, room: 30, breachH: 5.4, doorH: 5.2, doorZ: -4.2, roomH: 12, throne: 37,
  rageZ: -3.05, rageIn: [1.2, 3.2],
  mounds: [[26, 2, 2, .35], [30, -2, 1, .35], [44, -2, 2, .35], [47, 3, 1, .35]],   // [x(파트 안), z, 길이(m), 높이] — 시체 방 안 (가운데 ±4 m는 비움: 보스와 싸우는 피범벅 한복판)
};
// 도축 라인(파트 hookLine의 line): 뒤(z back)에서 나온 레일이 x1에서 길로 들어와 x0까지 길을 가로지른 뒤 다시 뒤로 나감 — 매달린 고깃덩이가 speed로 흘러감
// railH: 레일 높이(층 바닥 기준, 고깃덩이 아래 끝이 바닥 위 약 0.3 m) · gap: 고깃덩이 간격(m) · hitR: 부딪힘 반경(x·z, m) · hitTop: 이보다 높이 뜬 몸은 안 부딪힘
// dmg: 주인공·펄리수 / 적 피해 · knock: 밀쳐 내는 세기 · cool: 같은 몸을 다시 칠 때까지(초) · swing: 평소 흔들림(라디안) · bump: 부딪힌 뒤 흔들림
export const FACTORY_LINE = { back: -9.5, railH: 2.65, speed: 1.15, gap: 3.1, hitR: [.45, .42], hitTop: 1.1, dmg: [5, 9], knock: 5.5, cool: .9, swing: .06, bump: .35 };
// ---------------- 육포 공장 함정 (factory_traps.js — 2026-12-02 사용자: '모든 화면에 함정 기믹이 최소 하나, 조금 더 어렵게')
// 시간은 초, 거리는 m. dmg = 주인공·펄리수 피해, enemyDmg = 적 피해(보통 적은 거의 즉사), bossDmg = 보스 피해. 적이 함정에 죽으면 고어 보너스(GORE_BONUS mince·press·saw)
export const FACTORY_TRAPS = {
  // 분쇄기 해치: 바닥 철문 w × d. closed 닫힘 → warn 예고(경광등 깜빡·문짝 덜컹·불꽃) → open 열림(톱니 드럼이 돎, 위에 서 있으면 갈림)
  //  hitY: 바닥에서 이보다 높이 떠 있으면 안전(뛰어넘기) · launch/knock: 주인공이 튕겨 나오는 세기 · doorAng: 문짝이 젖혀지는 각(rad) · spin: 드럼 회전(rad/s)
  grinder: { w: 2.4, d: 2.0, closed: 3.4, warn: 1.2, open: 1.8, hitY: .25, dmg: 18, bossDmg: 30, launch: 9, knock: 4.5, doorAng: 1.75, spin: 14 },
  // 고기 압착기: 머리 위 레일(길을 가로지름)의 쇳덩이(w × h × d)가 stops(z) 정거장을 차례로 돌며 내리찍음
  //  move 이동 → aim 겨눔(그림자가 짙어지고 부들부들·김·붉은 테두리) → slam 내리찍기 → hold 눌러 있음(밑으로 못 들어감) → rise 올라감
  //  railY 레일 높이 · upY 올라가 있을 때 쇳덩이 바닥 높이 · hitTop 이보다 높이 뜬 몸은 안 맞음
  press: { w: 2.0, h: .8, d: 1.7, stops: [-1.9, .7, 3.3], move: .75, aim: 1.15, slam: .1, hold: .6, rise: .85, railY: 4.7, upY: 2.7, hitTop: 2.2, dmg: 22, enemyDmg: 80, bossDmg: 45, knock: 5.5,
           mince: { per: 3, max: 6 } },   // 컨베이어 위 압착기: 깔린 몸·시체 하나당 다짐육 덩어리 per개(최대 max) + 눌린 고기 판 1, 빈 판이면 고기 판 1 (컨베이어에 실려 감)
  // 바닥 원형 톱: 길이 len 홈(x 방향)을 따라 반지름 r 톱날이 달림. hide 숨음 → warn 예고(출발 끝에서 불꽃) → rise 솟음 → 달림(speed m/s) → 가라앉음, 다음은 반대 방향
  //  hitY: 바닥에서 이보다 높이 뜨면 안전 · hitZ: 홈 라인에서 이만큼(z) 안이면 맞음 · cool: 같은 몸을 다시 벨 때까지 · sever: 적 팔다리 절단 배율
  saw: { len: 6, r: .7, hide: 1.5, warn: .9, rise: .22, speed: 5, spin: 26, hitY: .85, hitZ: .42, cool: .6, dmg: 12, enemyDmg: 34, bossDmg: 18, sever: 3.2, knock: 4 },
  shred: { frac: .35, blood: .85, size: .13, up: 6 },   // 함정에 갈린 시체·조각이 붉게 부서지는 정도 (TRAPS.spike.shred와 같은 뜻)
  textEvery: 6,                                         // 같은 함정의 '분쇄기' 같은 작은 정보 글씨는 이 시간(초)에 한 번만
  // 자동 배치 (planFactoryTraps): 위험 요소(구덩이·컨베이어·경사로·도축 레일·함정·피날레) 없는 구간이 maxGap(m)보다 길면 함정을 채움
  //  → 화면 폭(약 17.6 m) 어디를 봐도 하나 이상. startX 이보다 앞(시작 자리)엔 안 둠 · pitPad/cagePad/rackPad 구덩이·우리·건조대와 떨어질 거리 · gap 함정끼리 거리
  //  z: 종류별 후보 라인 · weights: 전투 파트 안(arena) / 쉬어 가는 파트(rest)에서 종류 무게
  //  beltPress: 길이 minLen(m) 이상 바닥 컨베이어마다 압착기 하나 (2026-12-02 사용자: '압착기 아주 좋은 아이디어 — 컨베이어 위에서 찍고, 찍힌 건 다짐육이 되어 흘러가게')
  fill: { maxGap: 11, startX: 6, beltPress: { minLen: 5 }, pitPad: 1.5, cagePad: 1.2, rackPad: 1.8, gap: 2.5,
          z: { grinder: [-1.7, .3, 2.3], press: [0], saw: [-1.3, .9, 2.9] },
          weights: { arena: { grinder: 3, press: 3, saw: 1 }, rest: { grinder: 1, press: 2, saw: 3 } } },
  color: { steel: 0x5a5550, rust: 0x6b4a36, seam: 0x2a2624, bolt: 0x8a8076, frame: 0x3a3836, shade: 0x2a2826, pit: 0x120f0e, blood: 0x6a0c12,
           blade: 0x8e8a84, bladeDark: 0x55524e, edge: 0xb8b2a6, chain: 0x5c5853, chainDark: 0x3a3634, haz: 0xa4822e, hazDark: 0x26221e, beacon: [1.0, .55, .12] },
};
// 탈출 우리: 우리 하나 폭·깊이·높이(m), 뒤쪽 z(뒤 끝), 뛰쳐나와 떨어지는 z, 도약 시간(초), 매복 반경(m), 문이 열리는 정도(라디안)
export const FACTORY_CAGE = { w: 2.6, d: 1.5, h: 1.7, zBack: -6.5, landZ: -2.6, leapT: .55, leapH: 1.1, ambushR: 3, gateOpen: -1.9, burstGap: .7 };
export const FACTORY = {
  floorH: 3, rampBelt: 1.2, floorBelt: 1.8, spikeDepth: 2.6, camFollow: 3, impaleGold: 3,
  // 역회전 컨베이어(파트 revBelt): v 속도(m/s) · run 한 방향으로 도는 시간(초) · warn 뒤집히기 전 경광등이 깜빡이는 시간 · slow 멈추는/다시 빨라지는 시간 · stop 멈춰 있는 시간
  revBelt: { v: 2.0, run: 5.5, warn: 1.5, slow: .6, stop: .7, beacon: [1.0, .55, .12] },
  // 구조물 색 (factory.js 모양 — 흙빛·녹슨 쇠·때 낀 콘크리트, 선명한 색은 피와 작업등뿐). docs/art/meatfactory/s3v2_floors·s5v2_boss_arena 톤
  color: {
    concrete: 0x57504a, grime: 0x37302b, joint: 0x2a2421, gutter: 0x1c1816,          // 1층 바닥: 때 낀 콘크리트 · 얼룩 · 이음 · 피 배수로
    deck: 0x5a5550, deckRust: 0x6b4a36, seam: 0x2a2624, rivet: 0x837a70,              // 2층 바닥: 리벳 박은 녹슨 철판
    belt: 0x1e1c1a, slat: 0x57534d, slatHi: 0x6c665e,                                 // 컨베이어: 검은 고무 바탕 · 쇠 발판(살)
    frame: 0x3a3836, frameRust: 0x5e4232, bolt: 0x8a8076, roller: 0x5c5853,           // 컨베이어 틀 · 볼트 · 롤러
    haz: 0xa4822e, hazDark: 0x26221e,                                                 // 경고 줄무늬 (바랜 노랑 · 검정)
    rail: 0x6a4630,                                                                   // 녹슨 난간
    pit: 0x161211, pitWall: 0x2e2825, spike: 0x8e877e, spikeRust: 0x5a4232, spikeBlood: 0x6a0c12, spikeTip: 0xa8121a,   // 꼬챙이 구덩이
    tile: 0x847e72, grout: 0x4a443c, sheet: 0x4c4440, sheetRust: 0x6a4834, trim: 0x2e2a28,   // 뒤 벽: 때 낀 타일 · 골함석(녹)
    beam: 0x4e3a2e, beamDark: 0x2c2622, pipe: 0x46413d, pipeRust: 0x684834,           // 철골 · 배관
    shade: 0x2a2826, cage: 0x4a443c, dried: 0x461214, dark: 0x120f0e, soot: 0x221d1a, // 작업등 갓·철망 · 마른 피 · 어둠 · 그을음
  },
  // 작업등 (노란 철망 등): 불빛 반경(m)·세기·색, glow = 전구 자체 색(빛을 받지 않고 빛나 보이게), every = 간격(m, 철골 기둥 사이)
  lamp: { r: 8.5, k: 1.5, c: [1.25, .92, .5], glow: [1.0, .82, .45, 1], every: 9, fwd: 2.6, h: 5.3, z: -5.3 },   // fwd: 불빛을 등보다 이만큼(m) 앞(길 쪽)에 둠 — 걷는 길에 노란 빛 웅덩이 · h/z: 매달린 높이(층 바닥 기준)·z (2026-12-01 배치 v2: 뒤 벽 없이 높은 곳에서 줄로 매닮)
  // 공장 안 조명·안개 (바이옴 값을 덮어씀): 어둡고 따뜻한 실내, 작업등이 주된 빛
  env: { sky: [.3, .27, .25], fog: [.25, .21, .18], fogNear: 22, fogFar: 70, hfog: [.3, 2.2], light: { sky: [.34, .31, .3], ground: [.22, .18, .15], sun: [.4, .34, .26] } },
};

// 육포 공장 먼 풍경 (factory_vista.js): 걷는 길 뒤(z < z0)의 낮은 홀·먼 시설, 2층 앞 아래 홀, 무너져 떨어지는 수직 갱도 + 시체 구덩이
// 레벨 조립(lay.vista = [{ a, b, theme, floorY }])의 구간마다 테마 하나씩: breeding(인간돼지 사육 우리) · conveyors(엇갈리는 먼 컨베이어)
//   · slaughter(움직이는 도축 레일·분쇄기·굴뚝) · lowerHall(2층 앞 아래 홀) · bosshall(끝없이 매달린 고기 줄) · corpsepit(갱도 벽 + 바닥 시체 산)
// floorY = 그 구간 걷는 길 바닥 높이(m, 없으면 층 높이 함수에서). drop = 홀 바닥이 걷는 길보다 낮은 정도(m)
export const FACTORY_VISTA = {
  z0: -7,               // 풍경이 시작되는 z (그 앞은 걷는 길 바닥판 — 아무것도 두지 않음)
  zFar: -46,            // 맨 뒤 벽 z
  edgePad: 40,          // 첫·끝 구간을 바깥으로 늘리는 길이(m) — 먼 곳은 원근 때문에 화면에 더 넓게 보임
  frontZ: [7.4, 16],    // lowerHall: 2층 앞 아래 홀 z 범위
  drop: { breeding: 2.4, conveyors: 2.6, slaughter: 3, bosshall: 2.6, lowerHall: 4, corpsepit: 0 },
  lamp: { r: 6.5, k: 1.1, gain: 1.5, reach: 1.25, every: 9, glow: [1.0, .8, .45], warm: 0xffb060, shaft: [3.4, 1.5], shaftA: .07 },   // 먼 작업등: 빛 웅덩이 반경(m)·세기(색에 미리 칠함, gain·reach = 전체 배율)·간격, 전구 색, 빛줄기 길이·아래 반폭(m)·불투명도
  deepComp: [.85, 2.2],   // 길보다 낮은 홀의 낭떠러지 어둠을 미리 되돌리는 정도 (지수, 최대 배율)
  pig: { vox: .075, perPen: [4, 7], anim: 2, speed: [.25, .55], wait: [1, 4] },  // 인간돼지 무리: 복셀 크기, 우리마다 정지 마릿수·움직이는 마릿수, 걷는 속도(m/s), 멈춰 있는 시간(초)
  pen: { w: 4.6, d: 3.6, aisle: 1.9, h: .95, zBack: -33 },   // 사육 우리 한 칸 폭·깊이, 줄 사이 통로, 울타리 높이, 마지막 줄 뒤 끝 z
  handler: { speed: .7, chain: 1.7 },   // 사육사가 사슬로 끄는 인간돼지: 걷는 속도, 사슬 길이
  rail: { speed: .6, gap: 1.35, vox: .07 },   // 도축 레일: 매달린 시체가 흘러가는 속도(m/s)·간격, 시체 복셀 크기
  belt: { speed: [.7, 1.3], gap: [1.0, 1.7] },  // 먼 컨베이어: 물건 흐르는 속도·간격 범위
  chop: 1.5,            // 도마 앞 일꾼 칼질 빠르기 (번/초)
  boss: { rows: [-11.5, -15.5, -20, -25.5, -32, -39], gap: 1.15, railY: 4.6 },   // 도축장 홀: 매달린 시체 줄 z, 간격, 레일 높이(홀 바닥 기준)
  pit: { wallZ: -14, girderZ: -9.6, mound: 4.2, lampEvery: 8, chainGap: 2.2 },
  // [finale] 시체 방 (corpsepit 구간의 e.room ~ b): 뒷벽 z·벽 높이(m), 작업등 z 줄·높이, 매달린 시체 레일 높이·줄 z·간격, 가운데 기둥 줄 z, 뒤로 높아지는 시체 산 높이(m)
  room: { backZ: -19, h: 12, lampZ: [-10.5, -15], lampY: 5.6, railY: 4.8, rows: [-9.6, -12, -14.5], gap: 1.2, colZ: -11.8, mound: 3.6 },   // 시체 구덩이 갱도: 뒷벽 z, 앞쪽 철골 z, 바닥 시체 산 높이(m), 뒷벽 등 높이 간격(m), 사슬 간격(m). 갱도 높이 = 구간 floorY(바닥) ~ upperY(위층) + 9
  fogCards: [[-15, .12, 4], [-23, .16, 6], [-31, .2, 8], [-39, .24, 10]],   // 반투명 안개막 [z, 불투명도, 높이(m)] — 멀수록 짙게
  lite: { far: false, fine: false, anim: false, fog: false },   // 가벼운 화면(그래픽카드 없음): 먼 층·잔 장식(정지한 무리·시체·철망 살)·움직이는 것·안개막 그릴지
  maxInst: 6000,        // 움직이는 작은 물건(컨베이어 짐·사슬·김) 최대 개수
};

// 육포 공장 소품·장식 (factory_props.js) — 위치는 z(앞뒤, m) / 높이는 그 층 바닥 기준(m)
// 배치 v2 (2026-12-01 사용자: '장식이 길 바로 뒤 벽을 덮어 답답하다, 탁 트이게'): 길 뒤를 막는 긴 울타리·우리 줄을 없앰 →
//  뒤 난간 위 짧은 철망 토막, 띄엄띄엄 장식 묶음(파트의 decor 자리), 갈고리 레일은 hooks 파트에만, 우리는 탈출 우리(FACTORY_CAGE)만
// 장식은 걸어다니는 길(LANE z -3.2 ~ 4.7) 밖에만: 뒤쪽 띠(backFenceZ ~ backBandZ), 앞쪽 끝(frontBandZ ~)
export const FACTORY_PROPS = {
  fenceVox: .06,        // 철망 울타리 복셀 크기 (m)
  fenceHole: 5,         // 철망 마름모 구멍 크기 (칸)
  fenceH: 1.3,          // 뒤 난간 위 짧은 철망 토막 높이 (위에 철조망 한 줄)
  fenceLen: 2.4, fenceEvery: 11,   // 철망 토막 길이·간격 (m) — 벽처럼 이어지지 않게 띄엄띄엄
  railH: 1.1,           // 꼬챙이 구덩이 가장자리 난간 높이
  coilR: .17, coilPitch: .26,   // 둥근 철조망 반지름·감긴 간격 (m)
  backFenceZ: -5.9,     // 뒤쪽 장식이 놓이는 가장 뒤 z (그 뒤 z -6.4 = 뒤 난간, z < -7 = 먼 배경)
  backBandZ: -3.6,      // 뒤쪽 띠 장식이 놓이는 앞 끝 z
  pitBackZ: -3.6, pitFrontZ: 5.3,   // 꼬챙이 구덩이 뒤·앞 난간 z (길은 비워 둠: 뛰어 건넘)
  viewMinX: -4,         // 카메라가 보여 주는 왼쪽 끝 x — 그보다 왼쪽엔 장식을 두지 않음
  frontBandZ: 5.15,     // 앞쪽 끝 상자·자루 z (2층 앞 난간 z 5.7 앞)
  railY: 4.5, railZ: -4.0,      // 머리 위 갈고리 레일 높이(층 바닥 기준)·z
  railColZ: -5.85,      // 레일 받침 기둥 z (뒤 난간 바로 앞)
  columnGap: 8, hookGap: 1.7,   // 레일 받침 기둥 간격 / 매달린 것 간격 (m)
  swayAmp: .05, swaySpeed: 1.1, // 매달린 자루·고깃덩이 흔들림 (라디안, 각속도) — 해골 새장은 1.6배
  // 부술 수 있는 육포 건조대 (Prop 'jerkyRack'): 부수면 인간 육포(회복, 닿으면 자동 섭취)가 떨어짐. 자리는 파트의 racks
  rackHp: 24,           // 건조대 내구도 (상자 18)
  rackRadius: .55,      // 부딪힘 반지름
  jerkyDrops: [1, 2],   // 떨어지는 육포 개수 (최소, 최대)
  jerkyHeal: 25,        // 인간 육포 하나 회복량 ('소중한 영양원'. 통조림 30)
  // 시체 구덩이(피날레) 장식: 뒤·앞 가장자리 시체 더미 간격(m), 바닥에 흩어진 조각 수, 천장에서 늘어진 고깃덩이 간격
  corpsePileGap: 2.6, corpseScatter: 14, corpseHangGap: 3.2,
};

// 육포 공장 바닥 (factory_floor.js): 스테이지 바닥 전체에 핏자국·피 웅덩이·사슬과 족쇄·뼈 조각·살점, 꼬챙이에 꽂은 인간돼지 머리
// (2026-12-02 사용자: '스테이지 바닥 전체에 핏자국, 피 웅덩이, 사슬과 족쇄, 뼈 조각과 살점을 많이' / '인간돼지 머리를 꼬챙이에 꽂은 장식을 길 곳곳에')
// 판정 없는 장식. 컨베이어·꼬챙이 구덩이·경사로(장식만)·무너지는 판(핏자국만 판에 따로 칠함)은 피함. 개수는 모두 '10 m당'
export const FACTORY_FLOOR = {
  stain: { h: 5, y0: -1 },   // 공장 핏자국 맵 높이 범위(m)·맨 아래 높이 — 1층(0)·경사로·2층(3)이 한 맵에 들어감 (fx.js Stains.init)
  // 미리 칠하는 핏자국 (핏자국 맵에 직접 칠함, 값 0~255: 낮으면 막 흘린 선홍, 높으면 짙게 마른 피 / FOOTPRINT.pickup 120 이상은 밟으면 발자국)
  mottle: .74,        // 바닥 전체에 깔리는 묵은 얼룩 문턱 (노이즈 0~1, 낮을수록 넓게 덮음)
  pitMottle: .56,     // 시체 구덩이 바닥 문턱 (더 흥건하게)
  drags: 1.3,         // 시체를 끌고 간 긴 핏자국 (10 m당, + 구덩이·우리·컨베이어마다 하나씩)
  dragLen: [3, 8],    // 끈 자국 길이 범위(m)
  splats: 1.6,        // 흩뿌린 핏방울 무더기 (10 m당, + 우리·건조대·도구 벽 앞마다)
  rivulets: 2.5,      // 피 배수로·배수구로 흘러드는 가는 핏줄기 (10 m당)
  rampDrips: 5,       // 경사로를 따라 흘러내린 핏줄기 (경사로 하나당)
  puddles: { per10m: 1.5, size: [.32, .75], tint: [.2, .015, .02], rim: [.13, .02, .02], ripple: .15, refl: .3, alpha: .92 },   // 피 웅덩이: 진한 검붉은 색, 반사 약하게·물결 거의 없게(끈적함)
  // 흩어진 조각 (판정 없음, 높이 0.15 m 아래 — 싸우는 캐릭터가 가려지지 않게). 10 m당 개수
  bones: 12, meat: 8, guts: 1.8, chains: 3.2, shards: 22,   // 뼈(넓적다리·갈비·척추·두개골 조각·턱) · 살점 덩어리 · 내장 줄 · 사슬(더미·바닥 고리·족쇄) · 잔 부스러기(가벼운 화면에선 안 그림)
  backBand: .55,      // 그중 뒤쪽 띠(z -6.1 ~ -3.4)에 놓이는 비율 (나머지는 걷는 길 위)
  railChains: 1.1,    // 뒤 난간에서 늘어뜨린 사슬 (10 m당)
  pitMul: 2.2,        // 시체 구덩이 바닥 배율
  footRate: .35,      // 족쇄 중 잘린 발이 그대로 끼워진 비율
  // 꼬챙이에 꽂은 인간돼지 머리 (chars_humanpig 머리 모델 그대로 — 코뚜레·귀표로 알아봄)
  heads: { every: 13, rowN: [3, 5], rowGap: .7, kebabN: [2, 3], gap: .64, h: [1.3, 2.1], frontH: [.85, 1.05], backZ: -5.7, railZ: -6.28, frontZ: [6.45, 5.45], splat: .12 },
  //   every: 길 뒤 가장자리에 하나씩 서는 간격(m) · rowN: 전투 구역 입구 뒤쪽 줄 머리 수 · kebabN: 꼬치(한 꼬챙이에 여러 개) 머리 수
  //   h: 꼬챙이 높이 범위 · frontH: 앞 가장자리 꼬챙이 높이(낮게 — 싸우는 캐릭터를 가리지 않게) · frontZ: 앞 가장자리 z [1층, 2층]
  //   splat: 머리에 묻은 피 양
  lite: { fine: false, puddles: true, heads: true },   // 가벼운 화면(그래픽카드 없음): 잔 부스러기·피 웅덩이·머리를 그릴지
};

// [indoorvis] 육포 공장 분위기 (factory_atmos.js, 2026-12-03 기획 "각 지역의 컨셉에 충실할수 있으면서 비쥬얼을 개선") — 원화 s2v2_processing 오른쪽의 '불타는 훈연로'와 김·연기
//  판정 없는 장식. 뒤쪽 띠(z -6.55 ~ -4.6)에 훈연로, 뒤 난간 앞에 김 배관, 바닥 배수구에서 피어오르는 더운 김. 연기·김 색은 빛을 받지 않는 색(flat)
export const FACTORY_ATMOS = {   // [indoorvis]
  // 훈연로: every = 대략 간격(m) · w/h/d = 몸통 폭·높이·깊이(m) · chimney = 굴뚝 꼭대기 높이(층 바닥 기준 — 연기가 화면 안에서 피어오르게 낮게) · z = 뒤 끝 z
  //   glow = 속 불빛 색(아래 · 위) · flick = 일렁임 세기 · pool = 바닥 빛 웅덩이 [반폭 x, 앞으로 뻗는 길이 z(m), 불투명도] · fuel = 문 옆 땔감(잘린 팔다리) 더미
  smoker: { every: 30, first: 7, w: 2.4, h: 2.64, d: 1.2, chimney: 3.7, z: -6.55, vox: .08, glow: [[1.0, .62, .22], [.62, .16, .06]], flick: .16,
            pool: [2.1, 3.4, .42], fuel: true },
  smoke: { n: 16, leak: 9, rise: 3.6, speed: .085, size: [.4, 1.5], drift: 1.2, a: .3, col: [.27, .24, .22] },   // 굴뚝 연기: 큐브 수·문 위 틈에서 새는 연기 수·오르는 높이(m)·빠르기(주기/초)·크기·옆으로 흐름(m)·불투명도·색 (그을음)
  embers: { n: 10, col: [1, .5, .15] },                                                               // 문 앞·굴뚝 불티 (더하기 혼합)
  // 김 배관: 뒤 난간 앞 세로 관 + 밸브, 정해진 박자로 '푸쉭' 김을 뿜음 (every = 간격(m), burst = [쉼, 뿜는 시간](초))
  vent: { every: 17, first: 12, z: -6.15, h: 1.9, burst: [2.6, 1.6], n: 16, rise: 3.0, size: [.3, 1.25], a: .3, col: [.5, .48, .45] },
  // 바닥 배수구 김 (더운 핏물에서 피어오름, 낮고 옅게 — 싸우는 캐릭터를 가리지 않게)
  drain: { n: 5, rise: 1.3, size: [.2, .65], a: .13, col: [.42, .38, .35] },
  // 바닥 손상 (factory.js floorCol·금): 판마다 밝기 차이 · 기름 얼룩 문턱 · 금 간 판 비율
  floor: { slabTone: .2, oil: .66, oilCol: 0x2a2420, crack: .24, crackCol: 0x221c19 },
  lite: { smoke: true, vents: true, drain: false, embers: false, pool: true },   // 가벼운 화면(그래픽카드 없음)에서 그릴지
};

// 맨홀 방패병 (2026-12-01 사용자: '대쉬 공격 외에는 방법이 거의 없다')
// 원인: 정면 공격을 막을 때마다 주인공이 2.5 m/s로 밀려나 콤보 마지막 킥(가드 브레이크)까지 못 감 + 막자마자 0.25초 만에 반격
// guard: 막을 수 있는 피해 총량(넘으면 가드 브레이크, 잽 6·크로스 8 → 잽·크로스·잽·크로스 4대) · regen: 이 시간(초) 동안 안 맞으면 다시 꽉 참
// push: 막혔을 때 주인공이 밀려나는 속도 · counter: 막은 뒤 반격까지(초) · 무기방 . 키(적 조정)로 예전과 비교
export const SHIELD_GUARD = {
  new: { guard: 26, regen: 2.0, push: 1.0, counter: .5 },
  old: { guard: Infinity, regen: 0, push: 2.5, counter: .25 },
};

// ---------------- 불 (화염 스프레이) ----------------
// 불붙은 적은 패닉에 빠져 허우적대며 뛰어다니고, 닿은 다른 적에게 불이 옮음 (화끈하게 번짐).
// 연출은 크게, 피해는 작게: 한 번 불붙어 깎이는 체력은 최대 체력의 maxFrac까지 → 불만으로는 멀쩡한 적이 죽지 않음(이미 다친 적만 숯덩이)
// 주인공·펄리수에게는 옮지 않음. 덩치·보스는 패닉에 빠지지 않고 덜 탐
export const BURN = {
  time: 3.2,            // 직접 붙인 불이 타는 시간(초) — 화염 스프레이 ATTACKS.flame.ignite 값이 우선
  tick: .3,             // 불 피해 간격(초)
  dmg: 2,               // 한 번에 깎는 체력 (직접 붙인 불)
  spreadDmg: .6,        // 옮은 불 피해 배율
  spreadTime: .85,      // 옮은 불 타는 시간 배율
  maxFrac: .3,          // 한 번 불붙어 깎이는 체력 상한 (최대 체력 대비, 옮은 불은 여기에 spreadDmg를 곱함)
  bigMul: .5,           // 덩치·보스: 피해 상한·타는 시간 배율
  noPanic: ['brute'],   // 패닉에 빠지지 않는 적 (보스도 빠지지 않음)
  immune: 1.2,          // 불이 꺼진 뒤 다시 옮아붙지 않는 시간(초) — 둘이 서로 계속 옮기며 끝없이 타지 않게
  panic: { time: [2.6, 3.4], speed: 3.3, turn: [.25, .55] },   // 패닉 시간(초) 범위, 뛰는 속도(m/s), 방향을 바꾸는 간격(초)
  spread: { radius: .55, z: .5, y: 1.2, contact: .1, maxGen: 4 },  // 옮는 거리(몸 둘레에 더하는 m)·라인 깊이·높이 차, 닿아 있어야 하는 시간(초), 최대 몇 단계까지 옮는지
  barrel: .7,           // 불붙은 적이 폭발 드럼통에 이 거리(m) 안으로 닿으면 도화선에 불
};
// 초반(첫 스테이지)에 동시에 나올 수 있는 돌격 헬멧 수
export const EARLY_CHARGER_MAX = 1;
// [chargerlim] 돌격 헬멧 수 제한 (2026-12-08 사용자 "돌격 헬멧을 챕터 1에선 아예 빼고. 챕터 2에서는 첫번째 스테이지에선 한 두 마리만 나오고, 두번째 스테이지에서 지금 나오는 양의 절반만 나오게 해")
// 챕터 번호 → 스테이지 순서(0부터)마다: max = 그 스테이지 전체 최대 수 [최소, 최대] 중 무작위, keep = 뽑힌 돌격 헬멧을 남길 확률 (나머지는 졸개)
// 1회차만 (2회차부터는 예전 그대로)
export const CHARGER_LIMIT = {
  1: [{ max: [0, 0] }, { max: [0, 0] }],   // 챕터 1: 아예 없음 (첫 소개도 안 함 → 챕터 2에서 처음 나옴)
  2: [{ max: [1, 2] }, { keep: .5 }],      // 챕터 2: 첫 스테이지 1~2마리, 둘째 스테이지 예전의 절반
};
export const HEAT = { max: 5, enemyHp: .2, enemyPow: .12, scrap: .25 };

// ---------------- 핏자국 (과장 연출) ----------------
// 실제 튀는 양보다 훨씬 크게 묻음. 숫자를 키울수록 더 피범벅
export const BLOOD = {
  floorSize: 2.4,       // 바닥 얼룩 크기 배율 (입자 크기 대비)
  stainMaxCells: 16e6,  // [cvred] 핏자국 3D 맵 전체 칸 수(=바이트) 상한. 16 MB(약 1678만)를 넘는 맵은 소프트웨어 그래픽(SwiftShader)에서 층 전체를 다시 올리면 텍스처가 통째로 63(≈0.25)으로 채워져 바닥이 온통 피 빨강이 됨(대공동 2020×60×140) → 넘으면 창 너비를 줄여 창 모드로 (fx.js Stains.init)
  satellites: [2, 5],   // 바닥 얼룩 주변에 흩뿌려지는 작은 방울 수
  satRadius: .32,       // 방울이 퍼지는 반경
  streak: 4,            // 빠르게 떨어진 피가 번지는 최대 길이(칸)
  wallSize: 2.2,        // 벽 자국 크기 배율
  drip: [2, 5],         // 벽 자국 아래로 흘러내리는 줄기 길이
  heroAmt: .2,          // 주인공·볼트에 한 방울당 묻는 양 (1 = 부위 전체)
  enemyAmt: .06,        // 적에게 묻는 양 (적이 누군지 알아볼 수 있도록 적게)
  enemyMax: .28,        // 살아 있는 적은 부위당 이 이상 물들지 않음 (시체는 제한 없음)
  enemySpread: .15,     // 적의 옆 부위 번짐 비율
  spread: .45,          // 맞은 부위 옆 부위(몸통↔팔, 허벅지↔정강이)에 번지는 비율
  passThrough: .5,      // 캐릭터에 묻고도 계속 날아가는 확률
  heroFade: .1,         // 주인공·볼트가 원래 색으로 돌아오는 속도(초당)
  heroShowMax: .7,      // 주인공 몸에 '보이는' 피의 상한 (파란 옷 윤곽이 남게). 실제 묻은 양은 따로 1까지 쌓임
  heroHeadMax: .4,      // 주인공 얼굴·머리띠는 더 적게 (누군지 알아보게)
  backsplash: 10,       // 뱀돌이가 가까이서 베거나 세게 때릴 때 공격자 쪽으로 되튀는 핏방울 수 (절단 시 2배)
  ringFrom: .35,        // 주인공 평균 피가 이 이상이면 발밑에 흰 고리 표시 (피범벅일 때 위치 놓치지 않게)
  enemyFade: .05,       // 살아 있는 적의 얼룩이 옅어지는 속도
};

// ---------------- 카메라·화면 ----------------
// zoom: 1이면 예전 거리, 클수록 캐릭터가 크게 보임(대신 한 화면에 보이는 폭이 1/zoom로 좁아짐)
// pixelScale: 화면을 몇 배 큰 픽셀로 그리는지 (1 = 원래 해상도, 클수록 도트 느낌·가벼움). P 키로 바꿔 볼 수 있음
// [airthrow] 점프 중 던지기 (2026-12-06 사용자: "점프한 상태로 더 높이 더 멀리 던지기 기능이 있으면 직관적으로 공격이 가능할거 같아")
//  드럼통·오토바이를 점프 중에 J로 던지면 이 속도로 (땅에서 던지면 예전대로 앞 9 m/s · 위 1.5 m/s) — 중력 14라 정점은 던진 곳보다 약 vy²/28 m 위
export const AIR_THROW = { vx: 11, vy: 7.5, life: 3 };

export const CAMERA = {
  zoom: 1,
  eye: [8.6, 15.5],       // 예전 카메라 높이·거리 (zoom 1 기준)
  look: [1.0, -0.6],      // 바라보는 점 높이·깊이 (zoom을 키우면 앞쪽 끝이 잘리므로 1.7쯤으로 앞당길 것)
  fov: 35,
  pixelScale: 1,          // 고품질 개편: 원래 해상도로 선명하게 (예전 도트 느낌은 3)
};

// [onscreen] 화면 안에서 싸우기 (2026-12-03 기획 "적들이 화면 바깥에서 노는 느낌 · 날려지면 보이지 않는 벽에 튕겨 들어오게 · 펄리수도 화면 밖에서 싸우지 않게")
//  화면 폭은 원근 카메라라 깊이(z)마다 다름 — 앞쪽(z 4.7)은 반폭 약 7.5 m, 뒤쪽(z -3)은 약 11 m (game.halfAt)
export const ONSCREEN = {
  pitGap: .5,          // [pitwall] 잠긴 구역 끝 벽이 구덩이 위에 걸리면 구덩이 가장자리에서 이만큼(m) 안쪽으로 당김 (벽에 막혀 구덩이에 떨어지지 않게)
  pitScan: 1.2,        //           벽 자리에서 안쪽으로 이 거리(m)까지 구덩이를 살핌
  heroMargin: .45,     // 주인공·펄리수 보이지 않는 벽: 화면 끝에서 안쪽으로 이만큼(m, 몸 가운데 기준)
  foeMargin: .55,      // 화면에 들어온 살아 있는 적의 벽: 화면 끝에서 안쪽으로(m) + 몸 반지름
  aiMargin: 1.0,       // 적 AI가 고르는 자리(물러나기·옆걸음·거리 두기 목표)는 화면 끝에서 이만큼 안쪽으로(m)
  enterIn: .9,         // 화면 끝에서 이만큼 안쪽으로 들어오면 '들어온 적'(그때부터 벽이 생김)
  walkInFrom: 4,       // 화면 밖 이 거리(m) 안의 아직 안 들어온 적은 빨리 걸어 들어옴
  walkIn: 1.35,        // 걸어 들어오는 속도 = 적 걸음 속도 × 이 값 (최소 walkInMin m/s)
  walkInMin: 3.0,
  pullIn: 6,           // 카메라가 움직여 화면 밖에 남은 '들어온 적'을 안으로 끌어오는 속도(m/s)
  zMargin: .3,         // 적 AI 목표 깊이: 걷는 길 앞뒤 끝에서 이만큼 안쪽
  bounce: .5,          // 벽에 튕김: 수평 속도를 거꾸로 × 이 값 (0.4~0.6)
  bounceMin: 2.5,      // 이보다 빠르게(m/s) 날아가다 벽에 닿으면 튕김 (느리면 그냥 멈춤)
  botMargin: .6,       // 펄리수가 노리는 적: 화면 끝에서 이만큼 안쪽에 있어야 함(m)
};

// ---------------- 고품질 렌더링 ----------------
// 해 그림자(그림자 맵) · 다중 표본 계단 제거 · 윤곽선 · 빛 번짐 · 색 보정. 무기방 8번으로 켜고 끔
export const RENDER = {
  dprMax: 2,              // 기기 픽셀 비율 상한 (2 = 고해상도 화면에서 2배로 선명하게)
  msaa: 4,                // 다중 표본 수 (계단 현상 제거)
  shadowSize: 2048,       // [voxshade] 4096 → 2048 (그림자 맵 그리기 4배 값쌈, 가장자리는 shadowSoft로 부드럽게)   // 그림자 맵 한 변 픽셀 (클수록 그림자 가장자리가 또렷)
  shadowSoft: 1.1,        // [voxshade] 그림자 가장자리 퍼짐 (그림자 맵 칸 단위, 엇갈린 4점 × 하드웨어 2×2 거르기)
  // [voxshade] 복셀 모서리 깎임(베벨, 고품질 화면만): 드러난(볼록한) 복셀 모서리에서 법선을 기울여 해·하늘빛이 모서리를 따라 반짝이거나 그늘짐
  //  k 기울기 세기, w 폭(복셀 한 변 비율), wear 모서리 밝힘(닳은 느낌), minPx 화면에서 이보다 작은(픽셀) 복셀은 깎임 없음 (작은 캐릭터 복셀이 지글거리지 않게)
  bevel: { k: .8, w: .14, wear: .14, minPx: 1.5 },
  // [voxshade] 화면 공간 틈새 그늘 (고품질 화면만, 절반 해상도): 벽과 바닥이 만나는 곳·캐릭터와 물건이 바닥에 닿는 곳을 부드럽게 어둡게
  //  k 세기(0 = 끔), r 반경(720p 기준 픽셀), range 이보다 깊은 차(m)는 무시(실루엣 둘레 후광 방지), min 오목으로 볼 최소 차(m). 스테이지별 env.post.ssao 배율
  ssao: { k: .6, r: 10, range: 1.4, min: .025, rings: 2 },
  shadowRange: 22,        // 그림자 맵이 덮는 범위(중심에서 ±m)
  shadowStrength: .78,    // 그림자 진하기 (0 = 없음, 1 = 해 빛을 완전히 가림)
  outline: { k: .42, px: 1.2, rel: .045, fade: 60 },   // 윤곽선: 세기, 두께(CSS px), 경계로 볼 상대 깊이 차, 이 거리(m)부터 사라짐
  bloom: .9,              // 빛 번짐 세기 (불·동전·눈빛처럼 아주 밝은 곳만)
  bloomThreshold: .9,     // 이 밝기 이상만 번짐 (피부·밝은 모래는 번지지 않게)
  // 대비·채도·그늘 색, vignette: 주인공에서 멀수록 어두워지는 세기(0~1), vigInner/vigOuter: 밝게 남는 반경 / 가장 어두워지는 반경 (화면 높이 = 1)
  grade: { contrast: 1.07, saturation: 1.02, vignette: .55, vigInner: .28, vigOuter: 1.05, lift: [.012, .006, 0], knee: .78 },   // [voxshade] knee: 이 밝기부터 부드러운 어깨 (1 = 끔)
  // 피 강조 (배경 팔레트는 그대로 두고 피만 또렷하게): k 피 색 밝기, floor 그늘·어두운 바닥에서도 남기는 최소 밝기(피 색 대비), wet 위를 향한 핏자국의 젖은 윤기
  // 바이옴마다 BIOMES[*].blood = { k, floor, wet } 배율로 조정
  blood: { k: 1, floor: .5, wet: .05 },
  // 레트로 브라운관 효과 (무기방 9번으로 켜고 끔, 선택은 브라우저에 저장): 주사선 수(화면 높이당)·세기, 화면 휨, 색 번짐, RGB 격자, 깜빡임
  //  [crt2] 2026-12-12 사용자 "이걸로 약해서 더 강하게" + 휨은 예전 그대로 두라고 함("이미 있는 휘어짐을 뺄 필요는 없어") → 주사선·색 번짐·격자 세게, 둥근 비네트 vig·가로 번짐 soft·밝은 곳 번짐 glow·가장자리 색 번짐 aberr0(px) 추가
  //  같은 날 사용자 "화면 전체의 약한 번짐은 가장자리에만, 빨강 파랑 어긋남은 가장자리에서 지금의 절반" → aberr .9→.45, aberr0는 가운데 0·가장자리로 갈수록
  //  (예전 값: lines 260, scan .42, curve .055, aberr .35, mask .07, flicker .012)
  crt: { lines: 260, scan: .62, curve: .055, aberr: .45, aberr0: 1.2, mask: .12, flicker: .015, vig: .55, soft: .55, glow: .35 },
  // [ps5vis-r] 그래픽 V2 '재질·가독성' (기본 꺼짐 — F9 키·무기방·일시정지 메뉴, 저장 pq_gfx2). 고품질 화면에서만, 가벼운 화면은 예전 그대로
  //  예전(V1)과 같은 감마 공간 빛 계산·대비·채도·비네트 위에 재질·윤곽·그림자·원경 흐림만 얹음 (2026-12-08 사용자: 1·2단계(선형·HDR·톤 매핑·공기·GTAO)는 "사양만 올라갔지 … 잘보여야 하는 정보들이 묻히는 느낌" → 철회)
  //  묶음마다 on(1/0)과 값, 장면별(looks)로 일부만 덮어쓸 수 있음. 비교용(테스트) renderer.v2Off = { mat: 1, … }이면 그 묶음만 끔
  v2: {
    groups: ['mat', 'wet', 'blood3', 'rim3', 'line3', 'dead3', 'gore3', 'shadow3', 'dof'],   // (묶음 이름 목록 — gl.js _look)
    // 재질 (그리는 것마다 r.mat 비트: 1 황금 · 2 맨 쇠 · 4 칠 광택 · 8 배경 쇠 — 표면 색으로 픽셀마다 골라냄, 살갗·가죽·천·나무·콘크리트는 그대로 무광)
    //  gold: 황금으로 볼 색 — hue 색상 범위(도), sat 최소 채도, val 최소 밝기 · metal 금속 정도(0~1) · rough 거칠기(작을수록 하이라이트가 좁고 셈 — 4.5 cm 복셀이 지글거리지 않게 바닥값)
    //   spec 해 하이라이트 세기 · env 주변(하늘·바닥) 반사 세기 · keep 남기는 난반사(금속이라도 흙빛 화면에서 너무 어두워지지 않게)
    //  metal: 맨 쇠로 볼 색 — sat 이 채도 아래(회색) · val 밝기 범위 · 나머지 같음 (녹·페인트처럼 채도 있는 곳은 무광)
    //  paint: 칠한 쇠·광택 칠(차 몸체·드럼통·오토바이·로봇 칠·비늘) — 비금속 코팅: f0 정면 반사율 · rough · spec · env · min 이 밝기 아래(타이어·고무)는 무광
    //  envMetal: 배경의 어두운 회색 옆면(셔터·철골·배관·기계) — sat 이 채도 아래 · val 밝기 범위(밝은 콘크리트는 빼고) · spec · env · keep
    //  fade: 이 시선 거리(m)부터 이 거리까지 반사를 서서히 끔 (멀리서 지글거림 방지)
    //  (감마 공간이라 더하는 반사가 선형보다 세게 보임 → 예전 3단계 값보다 작게, 보통 거리에서 무광과 분명히 갈리는 만큼)
    mat: { gold: { hue: [26, 60], sat: .28, val: .2, metal: .9, rough: .3, spec: 2.6, env: 2.1, keep: .38 },
      metal: { sat: .16, val: [.14, .9], metal: .7, rough: .34, spec: 2.2, env: 2.2, keep: .5 },
      paint: { f0: .08, rough: .3, spec: 1.8, env: 1.0, min: .13 },
      envMetal: { sat: .1, val: [.12, .45], metal: .5, rough: .45, spec: .8, env: 1.0, keep: .72 }, fade: [30, 55],
      bg: .4 },   // bg: 배경·소품(차·드럼통·배경 쇠·황금 더미)의 반사 배율 — 배경 반짝임이 캐릭터보다 눈에 띄면 캐릭터 대 배경 분리가 V1보다 떨어짐(가독성 수치 sep). 캐릭터·무기·동전은 그대로
    // 젖은 바닥 (비 오는 대공동, 장면별 looks.*.wet.k × 빗줄기 세기): 위를 향한 배경 면만 — k 세기(0 = 끔) · patch 얼룩 크기(1/m) · cover 젖은 얼룩이 덮는 비율 · dark 젖으면 어두워지는 비율
    //  refl 하늘 반사 · spec 해·불빛 반짝임 · rough 거칠기 · warm 반사를 바닥 흙빛으로 물들이는 정도(0 = 회색 하늘빛 그대로 — 따뜻한 팔레트를 식히지 않게)
    wet: { k: 0, patch: .45, cover: .44, dark: .35, refl: .7, spec: .9, rough: .25, warm: .75 },
    // 피 광택: gloss 하늘·해 반사 세기(빨갛게 묶은 반사 — 분홍·흰색이 되지 않게 tint로 색을 묶음) · bump 핏자국 두께 차로 법선 기울이기 · rim 핏자국 가장자리를 어둡게(액체 테) · tint 반사 색 · drop 피 입자 윗면 윤기
    blood3: { gloss: .6, bump: 1.8, rim: .35, tint: [1, .1, .09], drop: .3 },
    // 캐릭터 윤곽 빛 (예전 따뜻한 흰색에 장면의 역광 색을 섞음 — 밝기는 예전과 같은 색 밝기라 캐릭터가 어두워지지 않음): k 세기(예전 LIGHT.rim .32 — 어두운 윤곽선이 몸 평균을 내리는 만큼 조금 더) · pow 가장자리에 모이는 정도(클수록 가늘게)
    //  sky 그늘 쪽 하늘빛 배율 · sun 해 쪽 옆면 배율(해 색) — 둘은 색 방향만 정함 · hue 장면 색을 따르는 정도(0 = 예전 색) · alb 표면 색을 따르는 정도 · dead 시체에 남기는 비율
    rim3: { k: .36, pow: 2.6, sky: 1.6, sun: .8, hue: .6, alb: .25, dead: .25 },
    // 윤곽선 위계: char 살아 있는 캐릭터 둘레 세기 · charPx 바깥 고리 굵기 배수 · charCol 캐릭터 윤곽선 색(아주 어두운 흙빛) · inner 캐릭터 안쪽 경계(팔·다리 겹침) 세기 · innerRel 안쪽 경계로 볼 상대 깊이 차
    //  bg 배경 윤곽선 세기(예전 RENDER.outline.k와 같게) · bgFar 먼 배경에 남기는 비율 · bgNear/bgFarD 이 시선 거리(m) 사이에서 옅어짐 (걷는 길 뒤 끝 약 22 m보다 뒤에서 — 캐릭터 둘레 배경은 예전 윤곽선 그대로)
    line3: { char: .7, charPx: 1.8, charCol: [.05, .035, .03], inner: .35, innerRel: .012, bg: .42, bgFar: .35, bgNear: 24, bgFarD: 50 },
    // 시체·파편: 살아 있는 적보다 한 톤 어둡게 (피는 그대로 선명) — dim 표면 색 배율 (화면에서만, 게임성 그대로)
    dead3: { dim: .72 },
    // 잘린 단면(부위 단면·몸에 남은 단면): 붉은 살 칸을 피처럼 (그늘에서도 가라앉지 않음 + 윤기) — k 밝기 배율
    gore3: { k: 1.1 },
    // 바닥 그림자: blob 발밑 그림자 진하기(살아 있는 캐릭터 발 둘레 바닥을 부드럽게 어둡게 — 어느 줄에 서 있는지 바로 읽힘) · r 반경 배율(몸 크기 × 이 값 m) · grow 뛰어오르면 넓어지는 정도(1/m) · lift 뛰어오르면 옅어지는 정도(1/m)
    //  amb 해 그림자 안(바닥)에 남기는 하늘·땅 채움 빛 비율 (1 = 예전, 낮을수록 그림자가 진함)
    shadow3: { blob: .5, r: .62, grow: .35, lift: .9, amb: .72 },
    // 원경 흐림 (사용자 2026-12-08 "대신 원경의 물체는 블러처리를 해줘"): 걷는 길·캐릭터는 늘 또렷, 그보다 훨씬 뒤만
    //  start 카메라 → 바라보는 점(걷는 길 가운데) 거리에 더해 이만큼(m) 뒤부터 흐려지기 시작 (걷는 길 뒤 끝은 약 +3 m — 넉넉히 뒤에서) · full 이만큼 뒤에서 가장 흐림
    //  pow 곡선 지수(클수록 가까운 쪽은 덜 흐리고 먼 쪽에 몰림) · k 섞는 양(0~1) · px 가장 흐린 곳의 반경(720p 화면 픽셀)
    //  [dofwide] 2026-12-08 사용자 "생각보다 블러 효과가 별로 안들어 가있네" · "마지막판의 아주 일부에만 쓴 느낌" → 길 바로 뒤 배경부터 흐려지게 당기고 더 세게
    //  2026-12-08 사용자 "이 정도는 너무 과도한거 같다" · "뭐가 뭔지 형체도 알아보기 힘들어"(반경 7~9 px) → 형체는 남는 반경으로
    dof: { start: 4, full: 22, pow: .9, k: .9, px: 3.5 },
    // 장면별 덮어쓰기 (env.look: 바이옴 이름 city·plains·desert·snow / factory / nightclub · nightclubView(바깥 풍경 계단) / robotpark / cavern / hideout / tutorial / bike)
    looks: {
      // 대공동(마지막 스테이지 — 사용자 "마지막 스테이지의 원경 같은건 블러가 들어가는게 어울려"): 원경 흐림을 가장 세게, 멀수록 더 (매달린 빌딩·황금 강·폭포 층층이) · 비 오는 젖은 바닥
      cavern: { wet: { k: .85 }, dof: { start: 3.5, full: 18, pow: .8, k: .95, px: 5 } },
      factory: { dof: { start: 5, full: 24, px: 3.5 } },
      nightclub: { dof: { on: 0 } },   // 실내 — 자기 조명·색 안개가 깊이를 맡음
      // [dofwide] 바깥 풍경 계단(사용자 "나이트크럽 계단의 원경에도 블러 효과를 넣어주는게 좋을거 같은데"): 계단 뒤 돌벽(길 가운데에서 약 5 m 뒤)은 또렷, 창 너머 달밤 뉴욕만
      nightclubView: { dof: { start: 7, full: 26, pow: 1, k: .9, px: 3.5 } },
      // [dofwide] '대공동으로' 끝 싱크홀(사용자 "대공동에 뛰어내릴때도 원경에 블러 효과를 주기 좋은 곳이야"): 구멍 앞에서 내려다볼 때·뛰어드는 동안만, 초점 = 오토바이
      bikeDive: { dof: { start: 8, full: 45, pow: 1, k: .9, px: 4.5 } },
      hideout: { dof: { on: 0 } },
      tutorial: { dof: { on: 0 } },
      bike: { dof: { on: 0 } },        // 뒤 시점 카메라 (바라보는 점 기준이 맞지 않음)
    },
  },
  mobile: { dprMax: 1.5, shadowSize: 1536, shadowSoft: 1, msaa: 4, ssao: { k: .55, r: 10, range: 1.4, min: .025, rings: 1 } },   // [voxshade] 휴대폰: 틈새 그늘은 고리 하나(깊이 8번), 그림자 맵 2048 → 1536 (그림자 그리기 44% 값쌈)   // [mobsharp] 해상도 상한 1.5 — 모든 스테이지 같음 (해상도로 속도를 맞추지 않음, 느리면 최적화로)   // 휴대폰·태블릿 설정 (사양 좋은 폰 기준)
};

// ---------------- 조명 ----------------
// 흐린 낮: 위를 향한 면은 잿빛 하늘색, 아래를 향한 면은 흙빛 반사광, 해 쪽은 따뜻하게
// 광원은 불만 — 불타는 차·폭발·총구 섬광·화염·불붙은 캐릭터가 주변을 주황빛으로 물들임 (최대 8개)
// [firefx] 불·폭발 이펙트 (2026-12-10 기획 docs/plans/fire_explosion_fx.md, 사용자 "추천대로" — 지금은 무기방 시제품, F8 켜고 끔 · Shift+F8 크기별 폭발 시험) · js/firefx.js
//  판정·피해·범위는 그대로, 보이는 것만. 크기는 폭발 판정 반경(ref m = 1배, min~max배)에 맞춤
export const FIREFX = {
  cap: { fire: 2400, smoke: 1100 },   // 입자 상한 (넘치면 아무거나 덮어씀)
  liteMul: .5,                        // 가벼운 화면(그래픽카드 없음·휴대폰) 개수 배수
  glow: .78,                         // 불 큐브 밝기 (더하기 혼합 — 겹칠수록 밝아짐, 빛 번짐이 잡음)
  smokeAlpha: [.56, .38, .22, .09],    // 연기·그을음 반투명 4단계 (짙음 → 옅음)
  light: 1.6,                         // 폭발 섬광 빛 세기 배수 (LIGHT.blast에 곱함)
  boom: {
    ref: 2.5, min: .7, max: 2.4,      // 반경 2.5 m(드럼통) = 1배
    flash: { n: 10, size: .36, life: [.06, .12] },                       // 섬광: 개수(1배 기준) · 크기 · 수명(초)
    ball: { n: 70, size: .3, life: [.45, .85], speed: 4.2, up: 1.6, lift: 4.5, drag: 3.2 },   // 불덩이: 개수 · 크기 · 수명 · 퍼지는 빠르기 · 솟는 빠르기 · 부력 · 공기 저항
    smoke: { n: 28, size: .36, life: [1.6, 2.6], up: [1.2, 2.6], delay: [.12, .4] },   // 버섯 연기: 개수 · 크기 · 수명 · 떠오름 · 나타나는 때
    ember: { n: 26, size: .08, life: [.9, 1.6], speed: 6.5 },          // 불씨
    dust: { n: 40, size: .3, life: [.45, .6] },                        // 바닥 흙먼지 고리 (첫 수명 안에 판정 반경까지 퍼짐)
    scorch: { n: 26, size: .2, r: .9, life: [4.5, 6.5] },             // 그을음: 개수 · 크기 · 반경(1배 m) · 남는 시간
    linger: { n: 3, time: [1.2, 2.2] },                                // 남은 불길: 개수 · 타는 시간
  },
  linger: { rate: 22, size: .2, smoke: 3 },   // 남은 불길: 초당 불 혀 · 크기 · 초당 연기
  // [firefx C] 불 (초당 개수 — 가벼운 화면은 liteMul배)
  body: { hero: .35, rate: 55, panic: 90, size: .25, up: [1, 2.2], life: [.3, .55], lift: 3.5, smoke: 4, smokeUp: [1, 1.8], smokeSize: .26, smokeLife: [1.2, 2], ember: 3 },   // 불붙은 몸 (panic = 불 패닉으로 뛸 때 · hero = 주인공 편은 이 배만 — [firefxread] 불에 싸여 자기 자리를 못 알아봄)
  char: { time: 4, size: .2, smoke: 5, glow: 10, ember: 1.5 },   // 숯이 된 시체: time초 동안 잦아들며 연기·잉걸
  pool: { rate: 18, size: .17, up: [.5, 1.3], life: [.25, .5], lift: 2, heat: [.28, .5], smoke: .6, smokeSize: .24 },   // 불바다 (rate × 반경²) — [firefxread] 2026-12-11 사용자 "막판 보스가 더 어려워 진거 같은데": 바닥 불이 하얗게 높이 솟아 청록 예고·발밑을 가림 → 낮고 듬성듬성·주황빛(heat = 시작 색, 클수록 붉음)
  spray: { rate: 200, speed: [6.5, 10], size: .22, life: [.32, .5], lift: 4, drag: 2, smoke: 6, smokeSize: .24 },   // 화염방사기
  stream: { rate: 200, size: .24, life: [.18, .34], splash: 40 },   // 용 브레스 불줄기 (입 → 바닥)
};
export const LIGHT = {
  sky: [.46, .5, .58],         // 하늘 쪽 환경광 (위를 향한 면, 살짝 차가운 잿빛)
  ground: [.3, .25, .2],       // 땅 반사광 (아래를 향한 면, 어두운 흙빛)
  sun: [.74, .62, .46],        // 해(방향광) 색·세기 (따뜻하게 → 해 쪽과 그늘 쪽 대비)
  rim: .32,                    // 캐릭터 가장자리 빛 세기 (배경에서 윤곽이 읽히게)
  fire: [1.6, .75, .25],       // 불빛 색 (세기 포함)
  car: { r: 6, k: .9 },        // 불타는 차: 반경(m)·세기
  blast: { r: 9, k: 2.2, life: .45 },   // 폭발 순간 번쩍
  muzzle: { r: 5, k: 1.6, life: .08 },  // 총구 섬광
  flame: { r: 4.5, k: 1.0 },   // 화염 스프레이
  burn: { r: 3, k: .7 },       // 불붙은 캐릭터
  hero: { r: 6.5, k: .6, up: 3.6, front: 2.4, c: [1, .95, .86] },   // 너무 가까우면 주먹·얼굴이 하얗게 타서 더 높고 멀리 둠 (고품질 개편)   // 주인공 주변을 은은하게 밝히는 빛 (머리 위·앞쪽에서 따라다님)
};

// ---------------- 가라앉는 시체·조각 ----------------
// 시체와 떨어진 부위가 튀기를 멈추면 서서히 어두워지며 바닥 핏자국 색에 반쯤 섞임 (배경처럼 가라앉아 살아 있는 적과 구분)
// 집거나 치거나 차서 다시 움직이면 즉시 원래 색으로 돌아옴
export const SETTLE = {
  delay: .25,                 // 멈춘 뒤 어두워지기 시작할 때까지(초)
  time: 1.2,                  // 다 어두워지는 데 걸리는 시간(초)
  rgb: [.26, .025, .03],      // 섞이는 색 (바닥 핏자국의 검붉은 색)
  amount: .5,                 // 섞이는 정도 (0~1, .5 = 반쯤)
};

// ---------------- 피 발자국 ----------------
// 바닥의 진한 핏자국을 밟으면 발바닥에 피가 묻고, 몇 걸음 동안 점점 옅어지는 발자국이 바닥 핏자국 맵에 찍힘
export const FOOTPRINT = {
  step: .42,        // 발자국 간격(m, 걸은 거리 기준)
  steps: 12,        // 한 번 밟은 뒤 찍히는 발자국 수 (점점 옅어짐)
  pickup: 120,      // 바닥 핏자국 진하기(0~255)가 이 이상인 곳을 밟으면 발에 피가 묻음
  amt: 95,          // 첫 발자국 진하기 (pickup보다 낮게 → 자기 발자국을 다시 밟아도 무한히 이어지지 않음)
  minAmt: 25,       // 마지막 발자국 진하기
  gap: .17,         // 왼발·오른발 좌우 간격(m)
};

// ---------------- 피칠갑 광폭화 ----------------
// 뱀돌이 몸에 피가 묻을 때마다 광폭 게이지가 오름 (화면에 보이는 피와 별도로 천천히 쌓임 — 피가 워낙 많이 나와서 그대로 쓰면 상시 광폭)
// 게이지가 다 차면 광폭화. 시간이 다 되면 끝나고 잠깐 재충전 대기. 광폭 신호는 빨강이 아니라 하얀 눈빛·하얀 김
// 강한 일격 처치 (무기로 쓰러뜨리거나 맨손 마무리 계열): 넘어진 뒤 바닥에서 토막 나는 대신 맞은 순간·맞은 방향으로 부서짐
// cut(베기)=맞은 높이 부위가 잘려 날아가고 나머지도 흩어짐 / knock(둔기)=부위들이 맞은 방향으로 튕겨 날아감 / crush(분쇄)=그 자리에서 짓이겨지며 터짐
export const KILL_BREAK = {
  speed: [6, 10],     // 부위가 날아가는 속도 범위 (맞은 방향, m/s)
  up: [2.5, 5.5],     // 위로 튀는 속도 범위
  bloodFrac: .66,     // 터지는 가루 중 피색 비율 (샷건과 같음)
  dust: .3,           // 몸통이 가루로 터지는 비율 (분쇄는 2배)
  hurtOthers: true,   // 날아가는 부위가 다른 적에게 맞으면 피해 (볼링처럼)
};

// 히트스톱(맞는 순간 화면이 멈칫): 무기방 '-' 키로 끔/보통/강하게 비교 (선택은 브라우저에 저장)
// 보통: 공격마다 정해진 값 + 강한 일격 처치 때 kill만큼 / 강하게: 공격 값 ×mul + killStrong
export const HITSTOP = { kill: .14, killStrong: .22, mul: 1.7, cap: .3 };

// 타격감 '새 방식'(무기방 ] 키로 예전/새 방식 비교, 선택은 브라우저 pq_hitfeel2에 저장 — 저장값이 없으면 새 방식, 2026-11-30 본 게임 기본값으로 승인)
// 목표: '탁탁탁 쾅!' — 콤보 1·2타는 짧고 경쾌하게, 마무리·넘어뜨리기·처치는 길고 확 박히게.
// 시간 단위는 초, 거리 단위는 m(월드). 히트스톱 '-' 키(끔/보통/강하게)와 함께 동작: 강하게 = 정지 시간 ×strongMul
export const HITFEEL = {
  // --- 정지 시간 (공격의 hitstop 값에 곱함) ---
  light: .6,          // 가벼운 타격(콤보 1·2타 등, 마무리·넘어뜨리기 아님): 잽 .05 → .03초
  heavy: 1.3,         // 마무리(finisher)·넘어뜨리기 타격: 발차기 .10 → .13, 배트 마무리 .16 → .21
  heavyAdd: .02,      // 마무리·넘어뜨리기에 더하는 정지 시간 (짧은 공격도 확실히 길어지게)
  kill: .2,           // 강한 일격 처치 때 정지 (보통) — 예전 HITSTOP.kill .14
  killStrong: .28,    // 강한 일격 처치 때 정지 (강하게)
  strongMul: 1.4,     // 히트스톱 '강하게'일 때 일반 타격 정지 시간 배율
  heroHurt: .5,       // 적이 주인공·펄리수를 때릴 때 정지 시간 배율 (조작이 굼떠지지 않게 짧게)
  heroHurtMax: .06,   // 적이 주인공을 때릴 때 정지 상한
  cap: .32,           // 한 번에 쌓이는 정지 상한
  // --- 연속 정지 감쇠: 짧은 시간에 정지가 쌓이면 다음 정지를 줄임 ---
  chainFree: .1,      // 최근 정지 누적이 이만큼(초)까지는 줄이지 않음 (잽·잽 뒤 마무리는 그대로 박히게)
  chainK: 2.2,        // 넘는 누적 1초당 줄이는 비율
  chainMin: .45,      // 아무리 쌓여도 원래의 이 비율 밑으로는 안 줄임
  chainDecay: .35,    // 누적이 1/e로 줄어드는 시간(초, 실제 시간)
  // --- 정지 뒤 감속 복귀: 긴 정지가 풀릴 때 몇 프레임 느리게 시작해서 원래 속도로 ---
  easeMin: .1,        // 이보다 긴 정지에만 적용 (잽은 바로 풀려 경쾌하게)
  easeTime: .07,      // 느리게 풀리는 시간(실제 시간, 초)
  easeFrom: .3,       // 풀리기 시작할 때 속도 (0.3배 → 1배)
  // --- 맞은 적 떨림 (그리는 위치만 맞은 방향 축으로 진동, 물리 위치는 그대로) ---
  shakeLight: .022,   // 가벼운 타격 떨림 폭(m)
  shakeHeavy: .06,    // 마무리·넘어뜨리기 떨림 폭
  shakeKill: .085,    // 처치 떨림 폭
  shakeDmg: .0015,    // 피해 1당 더하는 폭 (센 무기일수록 더 떨림)
  shakeMax: .1,       // 떨림 폭 상한
  shakeHz: 26,        // 떨림 진동수(초당)
  shakeMinT: .06,     // 정지가 아주 짧거나 꺼져 있어도 떨리는 최소 시간
  attackerK: .12,     // 때린 쪽 떨림 = 맞은 쪽 × 이 값 (아주 약하게)
  heroShakeK: .7,     // 주인공이 맞았을 때 떨림 배율
  tickShake: .014,    // 화염·전기톱처럼 지속 타격(정지 없음): 약한 지속 떨림 폭
  tickShakeT: .12,    // 지속 타격 떨림 유지 시간 (틱마다 다시 채워짐)
  hurtLight: .75,     // 가벼운 타격의 'hurt' 자세 크기 배율
  hurtHeavy: 1.35,    // 센 타격의 'hurt' 자세 크기 배율
  snap: .045,         // 맞는 순간 자세를 이만큼(초) 앞당겨 정지 화면에서도 맞은 자세가 보이게
  // --- 방향 있는 화면 흔들림 (맞은 방향으로 '툭' 밀렸다가 감쇠 진동하며 돌아옴) ---
  kickLight: .035,    // 가벼운 타격 카메라 밀림(m)
  kickHeavy: .1,      // 마무리·넘어뜨리기
  kickKill: .16,      // 처치
  kickKillStrong: .21,// 처치 (히트스톱 강하게)
  kickShake: .45,     // 공격의 shake 값 × 이 값이 위 기준보다 크면 그만큼 (샷건·배트 마무리 등)
  kickHero: .5,       // 주인공이 맞을 때 밀림 배율
  kickY: .3,          // 센 타격은 아래로도 살짝 (가로 밀림 × 이 값)
  kickMax: .26,       // 밀림 상한
  kickSign: 1,        // 1 = 화면 속 장면이 맞은 방향으로 밀림 (-1이면 반대)
  springHz: 7,        // 되돌아오는 진동수
  springDamp: .38,    // 감쇠비 (작을수록 더 출렁임)
};

// 머리 없는 몸: 목이 날아간 적의 몸이 목에서 피를 뿜으며 몇 걸음 비틀거리다 쓰러짐 (보스 제외)
export const HEADLESS = {
  time: [1.3, 2.3],   // 비틀거리는 시간(초) 범위
  speed: .9,          // 비틀대며 걷는 속도(m/s)
  spurt: 2.4,         // 목에서 피가 뿜어지는 시간(초)
};

// 네 발로 기는 적(인간돼지) 자세 — 모델 chars_humanpig.js(기본 자세 계산)와 actor.js crawlPose가 함께 씀. 각도 단위 rad
// 부위 각: + = 앞쪽으로 듦(팔·허벅지), 정강이 - = 무릎을 굽혀 발이 뒤로. 팔 각은 '세계 기준'(몸통 기울기를 빼서 적용)
export const CRAWL = {
  thigh: .95, knee: -1.55,      // 뒷다리 기본: 허벅지를 앞으로 접고 무릎을 깊게 굽힘 (사냥개처럼 웅크림)
  arm: .1, elbow: .12,          // 앞다리(팔) 기본: 거의 곧게 땅을 짚음
  head: .2,                     // 고개를 들어 앞을 노려봄 (+ = 위로)
  hipBack: .5,                  // 엉덩이 관절이 원점보다 뒤로 물러난 거리(m) → 꼬리~코끝의 가운데가 원점 근처 (맞기·물기 거리가 보이는 몸과 맞게)
  radius: .45,                  // 판정·밀어내기 반경(m, 배율 곱함) — 사람(.32)보다 긴 몸
  gallop: 1.45,                 // 걸음 위상(walkPhase) → 질주 위상 배율 (클수록 다리를 빨리 놀림)
  swingA: .62, swingL: .5,      // 질주 때 앞다리·뒷다리 흔들림 폭
  rock: .09, bob: .05,          // 질주 때 몸통이 앞뒤로 흔들리는 각 / 들썩이는 높이(m)
  pounce: { crouch: -.07, leap: .26, reach: 1.35 },   // 물기(eBite '덮치기'): 웅크림 높이(m) / 도약 높이(m) / 앞다리를 내뻗는 각
};

// 머리 즉사: 체력이 이 비율 이하일 때만 머리가 날아가거나 짓이겨져 죽음 (그 전엔 머리 피해가 쌓여도 버팀)
// → '체력바가 한참 남았는데 갑자기 죽는' 느낌을 없앰. 체력이 거의 빈 적만 목이 날아감
export const HEAD_KILL = { hpFrac: .4 };

// 보스 처치 연출: 슬로우 모션으로 보스가 산산조각 나는 모습을 감상 (큰 글씨 없이)
export const BOSS_DEATH = {
  scale: .18,     // 게임 속도 배율 (낮을수록 느림)
  time: 3.2,      // 슬로우 모션 길이(실제 초). 마지막 30% 동안 서서히 원래 속도로
  bleed: 5,       // 산산조각 날 때 추가로 뿜는 피 덩어리 수
};

export const BERSERK = {
  gain: .018,       // 몸에 묻는 피 1(부위 하나를 가득 채우는 양)당 게이지 증가량. 쉬지 않고 붙어 싸우면 약 30초·적 10명 안팎에 광폭 (.035였을 땐 2명 만에 차서 낮춤)
  decay: .012,      // 싸우지 않을 때 게이지가 줄어드는 속도(초당)
  maxRate: .055,    // 게이지가 오르는 최대 속도(초당). 무기로 적을 터뜨려 피를 한꺼번에 뒤집어써도 이보다 빨리 차지 않음 → 계속 싸워도 약 20초 이상
  burst: 4,         // 예산을 모아 둘 수 있는 시간(초): 잠깐 쉬었다 터뜨리면 그만큼은 한 번에 오름
  duration: 8,      // 광폭 지속 시간(초)
  feedTime: .4,     // 광폭 중 적을 하나 죽일 때마다 늘어나는 시간(초)
  maxTime: 12,      // 한 번의 광폭 최대 시간(초)
  cooldown: 20,     // 광폭이 끝난 뒤 게이지가 차지 않는 시간(초)
  atkSpeed: 1.35,   // 공격 속도 배율
  moveSpeed: 1.15,  // 이동 속도 배율
  power: 1.3,       // 피해 배율
  fistSever: 3.5,   // 광폭 중 맨주먹·발차기도 부위를 뜯어냄 (절단력, 맨주먹 기본은 FIST_SEVER)
  vignette: .65,    // 화면 가장자리 붉은 기운 세기 (0~1)
};

// ---------------- 무기 ----------------
// sever: 부위 파괴 배율 (날붙이는 높게, 둔기는 낮게)
// mode: cut=잘려서 날아감 / knock=맞아서 멀리 튕겨 나감 / crush=그 자리에서 박살 / saw=갈아서 절단
// fling: 떨어진 부위가 날아가는 세기 / bisect: 마무리 시 몸통이 반으로 갈릴 확률 / zone: 노리는 부위(공격 기본값 덮어씀)
// weight: 상자에서 나올 확률 가중치 / combo: 연타 시 공격 순서
export const WEAPONS = {
  pipe:     { name: '쇠파이프',      dmg: 15, reach: .55, dur: 14, sever: .7,  knock: 1.2, throwDmg: 18, mode: 'knock', fling: 1.3, weight: 3,  combo: ['swing', 'swing', 'smash'] },
  machete:  { name: '마체테',        dmg: 11, reach: .45, dur: 16, sever: 2.6, knock: .8,  throwDmg: 16, mode: 'cut',   weight: 3,  combo: ['slash', 'slash', 'slashF'] },
  block:    { name: '콘크리트 블록', dmg: 24, reach: .15, dur: 5,  sever: 1.4, knock: 1.6, throwDmg: 30, mode: 'crush', slow: 1.4, weight: 2, combo: ['smash'] },
  golf:     { name: '골프채',        dmg: 16, reach: .8,  dur: 12, sever: 1.5, knock: 1,   throwDmg: 14, mode: 'knock', fling: 2.6, zone: 'head', weight: 2.5, combo: ['golf'] },
  chainsaw: { name: '전기톱',        dmg: 3.2, reach: .5, dur: 70, sever: 3.5, knock: 1,   throwDmg: 12, mode: 'saw',   bisect: .85, weight: 1, combo: ['saw'] },
  axe:      { name: '소방 도끼',     dmg: 18, reach: .55, dur: 12, sever: 2.8, knock: 1,   throwDmg: 24, mode: 'cut',   bisect: .5, slow: 1.15, weight: 2, combo: ['chop', 'chopF'] },
  bat:      { name: '못 박힌 배트',  dmg: 14, reach: .6,  dur: 14, sever: 1.1, knock: 1.3, throwDmg: 16, mode: 'knock', fling: 1.8, weight: 2.5, combo: ['bash', 'bashF'] },
  sledge:   { name: '오함마',        dmg: 30, reach: .5,  dur: 8,  sever: 1.6, knock: 1.2, throwDmg: 28, mode: 'crush', weight: 1.2, combo: ['sledge'] },
  chain:    { name: '강철 체인',     dmg: 13, reach: 1.35, dur: 16, sever: 1.0, knock: 1.2, throwDmg: 14, mode: 'knock', fling: 1.8, slow: 1.1, weight: 1.8, combo: ['whip', 'whip', 'chainSpin'] },
  // 화염 스프레이: J를 누르는 동안 불길 분사 (연료 = 내구도, 분사하는 동안 줄어듦)
  flamer:   { name: '화염 스프레이', dmg: 3,  reach: 1.6, dur: 45, sever: .2,  knock: 1,   throwDmg: 10, mode: 'burn',  weight: 1, combo: ['flame'], fuel: true, noPickup: true },
  // 샷건: 6발. 한 방에 넓게 산탄, 처치한 적은 산산조각
  shotgun:  { name: '샷건',          dmg: 65, reach: 4.2, dur: 6,  sever: 3.5, knock: 1,   throwDmg: 12, mode: 'blast', fling: 3, weight: .9, combo: ['shotgun'], ammo: true, noPickup: true },
  // 적에게서만 얻는 무기 (상자에서 안 나옴: weight 0)
  katana:   { name: '닌자도',        dmg: 14, reach: .6,  dur: 14, sever: 2.8, knock: .8,  throwDmg: 16, mode: 'cut',   weight: 0, combo: ['slash', 'slash', 'slashF'] },
  manhole:  { name: '맨홀 뚜껑',     dmg: 16, reach: .25, dur: 10, sever: .6,  knock: 1.6, throwDmg: 28, mode: 'knock', weight: 0, combo: ['swing', 'smash'], guard: .4 },
  nunchaku: { name: '쌍절곤',        dmg: 8,  reach: .6,  dur: 22, sever: .8,  knock: 1,   throwDmg: 10, mode: 'knock', weight: 2, combo: ['nun1', 'nun2', 'nun1', 'nunF'] },
  flail:    { name: '철퇴',          dmg: 21, reach: .95, dur: 12, sever: 1.8, knock: 1.3, throwDmg: 22, mode: 'crush', slow: 1.2, weight: 1.5, combo: ['swing', 'swing', 'smash'] },
  whip:     { name: '채찍',          dmg: 7,  reach: 1.75, dur: 18, sever: 1.3, knock: .6,  throwDmg: 6,  mode: 'cut',   zone: 'arms', weight: 2, combo: ['lash', 'lash', 'lashPull'] },
  // 식칼(해체꾼만 들고 나옴, 상자에서 안 나옴): 짧고 무거운 정육 식칼 — 내려찍어 뼈째 자름
  cleaver:  { name: '식칼',          dmg: 15, reach: .25, dur: 12, sever: 3.0, knock: .9,  throwDmg: 20, mode: 'cut',   bisect: .3, weight: 0, combo: ['chop', 'chopF'] },
  pickaxe:  { name: '곡괭이',        dmg: 17, reach: .55, dur: 12, sever: 2.2, knock: 1,   throwDmg: 20, mode: 'crush', zone: 'head', weight: 2, combo: ['swing', 'smash'] },
  // [goldaxe] 황금 대도끼: 엔딩을 본 뒤에만 나오는 이스터에그 무기 (말도 안 되는 리치·위력). 상자 가중치는 0 — 해금되면 GOLD_AXE.dropWeight로만 나옴
  //  egg: 이스터에그 표시(rollWeapon이 따로 처리) · noPickup: 적이 주워 들지 않음 · bossMul: 보스에게는 피해를 이 배율만큼만 (한 방에 끝나지 않게, 보스 체력 520이면 약 10방)
//  bossSever: 보스에게 쓰는 부위 파괴 배율 (소방 도끼 수준 — 보스 팔다리가 한두 방에 다 떨어져 전용 공격이 망가지지 않게)
  // [goldtrophy] noWear: 내구도가 없음 — 휘둘러도 닳지 않아 스테이지 끝까지 들고 다닐 수 있음 (2026-12-06 사용자 "황금도끼는 내구도가 없어서 스테이지 끝까지 들고갈수도 있어")
  goldaxe:  { noWear: true, name: '황금 대도끼',   dmg: 140, reach: 1.5, dur: 30, sever: 9,   knock: 1.6, throwDmg: 200, mode: 'cut', fling: 2.2, bisect: .95, slow: 1.2, weight: 0, combo: ['gaxe', 'gaxeF'], egg: true, noPickup: true, bossMul: .4, bossSever: 2.8 },
};
export const FIST_SEVER = .55;

// [goldaxe] 황금 대도끼 해금·등장 (2026-12-05 사용자 "엔딩을 보고 난뒤에 사용가능하지만 무기방에서는 미리써볼수 있게")
//  해금 = meta.unlocks.goldAxe (엔딩이 meta.js markEndingSeen(meta)를 부르면 켜짐 · 무기방 PageUp 키로 켬/끔 시험)
//  해금 뒤에는 상자·바닥 무기 뽑기(rollWeapon)에 아주 드물게 섞여 나옴
export const GOLD_AXE = {
  dropWeight: .3,   // 무기 뽑기 가중치 (다른 무기는 1~3 — 처음 무기 목록 합 약 13 → 한 번 뽑을 때 약 2%, 무기를 다 해금하면 약 1%)
  // 들고 서 있을 때(서기·걷기) 어깨에 메는 자세: 앞팔 들어 올림·팔꿈치 굽힘 / 뒷팔 / 도끼 방향 th (0 = 정면 수평, 1.57 = 위, 3.14 = 뒤) / 몸 비틀기·기울기
  hold: { arm: .55, elbow: 1.75, armB: .35, elbowB: 1.6, th: 2.15, twist: .25, torso: -.04 },
  // 내려찍기(gaxe) 자세: 들어 올림 up → 맞는 순간 hit → 마무리 end (arm 어깨, elbow 팔꿈치, th 도끼 방향, torso 상체 기울기)
  slam: { up: { arm: 3.0, elbow: .35, th: 2.95, torso: .3 }, hit: { arm: 1.35, elbow: 0, th: -.3, torso: -.4 }, end: { arm: 1.1, elbow: 0, th: -.5, torso: -.35 } },
  trail: { every: .012, lens: [1.95, 1.6, 1.3], size: .05 },   // 휘두를 때 날 금빛 잔상: 간격(초) · 쥔 곳에서 잔상 자리까지 거리(m, 가시 끝 약 2.0) · 알갱이 크기
};

// [labrack] 무기방 진열대: 종류별로 묶어 왼쪽부터 놓음 (묶음 사이는 gap m 더 띄움, 첫 무기 이름표에 묶음 이름).
//  여기 없는 무기도 WEAPONS에 있으면(lab: false 제외) 맨 끝 '기타' 묶음에 자동으로 들어감 — 새 무기를 잊어도 빠지지 않게
export const LAB_RACK = {
  step: 1.35, gap: 1.2,
  groups: [
    ['둔기', ['pipe', 'bat', 'golf', 'sledge', 'block', 'manhole', 'flail']],
    ['날붙이', ['machete', 'katana', 'axe', 'cleaver', 'pickaxe', 'chainsaw']],
    ['휘는 무기', ['nunchaku', 'chain', 'whip', 'nc_whip', 'nc_whip_long', 'nc_chainwhip']],
    ['총·화염', ['shotgun', 'flamer']],
    ['이스터에그', ['goldaxe']],   // [goldaxe] 무기방에는 해금과 상관없이 늘 놓임
  ],
};

// 휘어지는 무기(채찍·체인): 마디 수, 마디 길이, 평소/공격 중 펴짐 정도, 무게
export const FLEX = {
  whip:  { handleModel: 'w_whip_handle',  handle: .30, segs: 14, seg: .13,  stiffIdle: .03, stiffAtk: .5, grav: 16, damp: .90,
           colors: [0x7a4a28, 0x5a361e], tip: 0xc08a50, size: [.09, .05], crack: true },
  // 쌍절곤: 마디별 길이 지정 (사슬 2마디 + 단단한 막대 1마디)
  nunchaku: { handleModel: 'w_nunchaku_handle', handle: .36, segs: 3, segLens: [.05, .05, .38], stiffIdle: .02, stiffAtk: .45, grav: 20, damp: .9,
           colors: [0x9aa2ab, 0x5d636b], tip: 0x8a5a2b, size: [.05, .05], stick: { from: 2, color: 0x9a6a35, band: 0x1a1a1a, size: .1 } },
  flail: { handleModel: 'w_flail_handle', handle: .34, segs: 5,  seg: .14,  stiffIdle: .02, stiffAtk: .38, grav: 24, damp: .88,
           colors: [0x9aa2ab, 0x5d636b], tip: 0x3a3e44, size: [.08, .08], ball: .3, spikes: 0xc8cdd2 },
  chain: { handleModel: 'w_chain_handle', handle: .22, segs: 9,  seg: .155, stiffIdle: .015, stiffAtk: .26, grav: 22, damp: .88,
           colors: [0x9aa2ab, 0x5d636b], tip: 0x3e4349, size: [.095, .095], ball: .24 },
};

// 집어 든 신체 부위를 무기로 휘두르기 (몸통/상·하반신은 던지기만)
// 기본 졸개(골목 깡패)가 잘린 머리통을 주워 들고 휘두름: 유저가 적을 보고 '신체 조각도 주울 수 있다'를 배우게 + 막장성
export const HEAD_PICKUP = {
  range: 5,         // 이 거리(m) 안의 멈춰 있는 머리통을 찾아감 (무기보다 먼저 노림)
};
export const LIMB_WEAPONS = {
  head: { name: '머리통', dmg: 9,  reach: .25, dur: 5, sever: 1.0, knock: 1.3, mode: 'knock', combo: ['swing', 'swing', 'smash'] },
  arm:  { name: '팔',     dmg: 9,  reach: .45, dur: 7, sever: .8,  knock: 1.1, mode: 'knock', combo: ['swing', 'swing', 'smash'] },
  leg:  { name: '다리',   dmg: 11, reach: .55, dur: 7, sever: .9,  knock: 1.3, mode: 'knock', combo: ['bash', 'bashF'] },
};
export function limbKind(part) {
  if (part === 'head') return 'head';
  if (/^(arm|hand)/.test(part)) return 'arm';
  if (/^(leg|shin)/.test(part)) return 'leg';
  return null;
}

// 떨어진 부위/시체 조각 던지기: 피해는 작지만 짧게 움찔하게 함
// [gibcatch] 통통 튀는(아직 안 멈춘) 머리·팔다리·몸통도 L로 낚아채 줍기 (2026-12-07 사용자 "통통 튈때 엄청 잡아서 무기로 쓰고싶어지는데 안 집어져서 좀 답답하더라고")
//  예전엔 바닥에 완전히 멈춘 조각만 집힘. 누가 던져서 날아가는 조각(thrown)은 그대로 못 집음
//  up/down = 주인공 발 높이에서 위·아래로 이만큼 안이면 손이 닿음(m), dx/dz = 움직이는 조각은 멈춘 것(0.9·0.6)보다 조금 넓게
export const GIB_PICK = { up: 2.4, down: 1.0, dx: 1.2, dz: .8 };
// [weaponpick] 2026-12-11 사용자 "시체 더미에서 무기를 찾고 줍기가 상당히 어려운데 무기는 특별히 더 눈에 잘띄게 하고 시체보다 무조건 우선 순위로 줍게 해줬으면 해"
//  · 줍기: 이 범위(앞뒤 dx·깊이 dz, m) 안에 무기가 있으면 L은 무조건 무기 (시체·조각·적 잡기보다 먼저 — 예전엔 0.9·0.6로 조각과 같았음)
//  · 보이기: 바닥에서 hover만큼 떠서 천천히 돌고(bob 출렁임·spin 돌기), every초마다 하얗게 번쩍(glint), 바닥에 연한 크림색 고리(ring — 숨 쉬듯 밝아졌다 어두워짐, 가까이 가면 더 밝게)
// [herovis] 주인공 위치를 놓치지 않게 (기획 docs/plans/hero_visibility.md — 2026-12-11 사용자 "a+b+e 안으로 하자. 주인공과 관련된 이펙트는 주로 다 빛나는 흰색에 가까운 금색으로 해줘. 주인공이 금을 좋아해서야")
// game.herovis 1이면 켬 — 2026-12-11 사용자 '넣자' → 본 게임 기본 켬 (무기방 F7 = 켬/끔 비교)
// 색은 모두 빛나는 흰금(col). 바닥 무기 고리(크림, 점선이 돎)와 헷갈리지 않게 주인공 고리는 촘촘한 두 겹 + 앞쪽 쐐기
export const HERO_VIS = {
  col: [1, .87, .5],                  // 빛나는 흰금 (1을 넘겨 곱하면 빛 번짐까지 받음)
  ring: {                             // A. 발밑 고리
    r: .66, r2: .5, size: .075, step: .11, y: .035,   // 바깥 고리 반지름·안쪽 고리 반지름(옅게)·큐브 크기·큐브 간격·바닥 위 높이
    k: [1.05, 1.25], inner: .55,      // 밝기 [평소, 숨 쉬는 꼭대기] · 안쪽 고리 밝기 배율
    crowd: { r: 2.2, n: 2, k: 1.6 },  // 반경 r m 안에 살아 있는 적이 n명 이상이면 밝기 k배 (둘러싸이면 진해짐)
    wedge: { n: 4, len: .34, k: 1.3 },// 바라보는 쪽 쐐기(큐브 n개, 길이 m, 밝기 배율)
    squash: .7,                       // 고리 앞뒤(z) 납작한 정도 — 바닥 원근에 맞춤
  },
  xray: { col: [1.1, .8, .36], alpha: .6, bot: 0 },       // B. 가려진 부분만 금빛 실루엣으로 비침 (bot 1이면 펄리수도)
  blink: { hz: 9, k: [.12, .5] },     // E. 맞은 뒤 무적 동안: 몸을 숨기지 않고 흰금빛으로 맥박 (tint 세기 최소·최대)
  puff: {                             // 주인공 관련 연기도 흰금 (예전: 회복 = 초록, 광폭 = 회색·흰색)
    heal: [0xfff3c4, 0xffe08a, 0xffffff],
    rage: [0xffffff, 0xfff1c4, 0xffd772],
    rageEnd: [0xe8dcb4, 0xc8b88c],
    steam: [0xffffff, 0xfff4d6, 0xffe3a0],
  },
};
export const WEAPON_PICK = { dx: 1.35, dz: .9, hover: .32, bob: .06, spin: .9, every: 1.3, glint: .16, ring: { r: .55, size: .1, k: [.9, 1.6], near: 1.8, col: [1, .93, .72] },
  see: { on: true, col: [1.05, .95, .74], alpha: .7, ring: .75 } };   // [wpsee] 시체 더미에 가려진 무기·고리가 비쳐 보임 — col·alpha 무기 실루엣 색·진하기, ring 가려진 고리 진하기
export const GIB_THROW = { dmg: 4, knock: 1.6, speed: 10, hitstun: .18 };

// ---------------- 함정/오브젝트 ----------------
// 길가 주차 차량: 캐릭터 옆에서 차가 작아 보이지 않게 실제 차보다 조금 크게 (길이 약 4.75m, 지붕 약 1.49m)
// len/dep = 충돌 칸(1m 단위), h = 올라설 수 있는 지붕 높이(m, 한 번 점프 최고 약 1.58m 이하로), scale = 모델 확대 (x 길이 / y 높이 / z 폭)
export const PARKED_CAR = { len: 5, dep: 2, h: 1.45, scale: [1.2, 1.1, 1.05] };

// 적 번쩍 들기: lift = 들어 올리는 시간(초), speed = 들고 걷는 속도 배율, hold = 버티는 시간(초, 지나면 적이 뿌리치고 빠져나감: 보통 / 덩치)
// throw = 앞으로 던지기 (피해·속도·높이, 날아가는 몸이 다른 적과 부딪힘), slam = 내동댕이 (피해, 주변 충격파 반경·피해, 튕겨 오르는 높이)
// jump = 든 채로 점프하는 높이 배율, air = 점프 내동댕이 (피해·충격파 반경 배율)
export const LIFT = { lift: .22, speed: .72, hold: [3.0, 1.3], jump: .85, air: { dmg: 1.5, radius: 1.4 },
  throw: { dmg: 14, knock: 12.5, up: 2.2, y: .75 },   // y = 던지는 높이(주인공 키 비율): 낮고 빠르게 날아가야 다른 적에게 맞음
  slam: { dmg: 22, radius: 1.5, splash: 9, bounce: 3.2 } };

// 배경 음악: 이름 → 파일(audio/bgm/), 음량(0~1), 반복 여부. 화면에서 playMusic('이름')으로 재생 (js/music.js)
// 게임 인트로 컷신 (PRESS START 뒤, 페이지를 연 뒤 첫 판에만. 아무 키·클릭·터치로 건너뜀): js/intro.js
// 음악: MUSIC.tracks.intro (타이틀 곡 → 인트로 곡으로 바뀜). 컷 그림은 힉스필드(GPT Image 2.6)로 만든 픽셀 아트 img/intro/*.png — 프롬프트는 docs/art/intro/PROMPTS.md. 그림만 바꾸려면 같은 이름으로 덮어쓰기
// from/to = [배율, 가로 이동 %, 세로 이동 %]: 컷이 보이는 동안 천천히 당기거나 흘러감
export const INTRO = {
  fade: .7,          // 컷이 서로 겹쳐 바뀌는 시간(초)
  typeMs: 60,        // 자막 한 글자 찍히는 간격(밀리초)
  textDelay: .5,     // 컷이 나타나고 자막이 시작되기까지(초)
  embers: 46,        // 불티 수
  cuts: [
    { img: 'img/intro/1_city.png?v=20261213',    dur: 5.0, from: [1.18, 0, 3],   to: [1.02, 0, -1],  embers: true, text: '불타고 무너진 도시, 뉴욕.' },
    { img: 'img/intro/2_gang.png?v=20261213',    dur: 5.0, from: [1.04, -2, 0],  to: [1.12, 2, 0],   embers: true, text: '폐허의 주인은 놈들이었다.' },
    { img: 'img/intro/3_skulls.png?v=20261213',  dur: 5.0, from: [1.02, 0, -2],  to: [1.16, 0, 2],   shake: true,  text: '놈들의 발밑엔… 죽은 자들이 깔려 있다.' },
    { img: 'img/intro/4_shadows.png?v=20261213', dur: 5.0, from: [1.0, 0, 0],    to: [1.14, 0, 1],   embers: true, text: '그날 밤, 두 그림자가 다가왔다.' },
    { img: 'img/intro/5_face.png?v=20261213',    dur: 4.2, from: [1.05, 0, 0],   to: [1.22, 0, -2],  flash: true,  text: '이제부터는 우리가 이곳의 주인이다.' },
  ],
};

export const MUSIC = {
  fade: .8,                                                        // 곡이 바뀌거나 멈출 때 서서히 줄어드는 시간(초)
  // 어느 장면에 어떤 곡: 지역(스테이지 바이옴)별 → 보스 구역에 들어가면 보스 곡 → 결과 화면 clear → 보너스·아지트. 곡이 없는 지역은 fallback
  biome: { city: 'city', plains: 'plains', desert: 'desert', snow: 'snow', factory: 'factory', nightclub: 'nightclub', robotpark: 'robotpark', cavern: 'cavern' },   // nightclub: 지옥 나이트클럽(챕터 4 — 본 게임 연결 전엔 무기방 O 시험 플레이) · factory: 육포 공장(챕터 3 — 본 게임 연결 전엔 무기방 G 시험 플레이에서 나옴)
  boss: { boss: 'boss_demolition', cyborg: 'boss_cyborg', butcher: 'boss_butcher', tg_dragon: 'boss_dragon' },   // [dragonmusic] tg_dragon = 트리플 골든 드래곤 전용 곡        // 최종 보스 종류 → 곡 (보스 구역에 들어서는 순간 바뀜)
  tutorial: 'bonus',   // [tutmain] 튜토리얼 테스트 룸 — 2026-12-07 사용자 "음악중 좀 밝은 음악으로 배경음악을 해줘" (곡 조성 분석으로 장조가 뚜렷한 곡: clear·bonus — clear는 결과 화면 곡이라 bonus)
  fallback: 'stage1',                                              // 곡이 정해지지 않은 지역 (예전 스테이지 1 곡)
  // 곡 목록: 모두 사용자가 Suno로 만든 곡 (2026-11-30). 음량은 곡마다 크기(LUFS)를 재서 체감 크기를 맞춤. 지역·보스·보너스·아지트 곡은 끝의 페이드를 잘라 반복
  tracks: {
    title: { src: 'audio/bgm/title.mp3', vol: .55, loop: true },   // 타이틀 화면
    cuts: { src: 'audio/bgm/cuts.mp3', vol: .55, loop: true },   // [chcuts] 챕터 시작 컷신 — 인트로 곡의 전체판(1분 58초, 앞 무음 0.4초 제거). 2026-12-07 사용자 "컷씬의 음악을 게임 처음 시작 컷씬때 썼던 음악을 써줘"
    intro: { src: 'audio/bgm/intro.mp3', vol: .55, loop: false },  // 인트로 컷신 (앞 30초, 끝 3.5초 서서히 줄어듦 — 인트로 약 25초, 게임 시작 때 페이드아웃)
    clear: { src: 'audio/bgm/clear.mp3', vol: .6, loop: true, fadeIn: 0, cut: .2, preload: true },   // 결과 화면 — 바로 '빰빰빰' (2026-12-02 사용자: 한 템포 늦다 → 미리 받아 두고, 서서히 키우지 않고 바로 큰 소리, 앞 곡은 0.2초에 끊음)    // 결과 화면 STAGE CLEAR!! / BOSS DOWN!! / GOOD JOB!! (Victory Groove)
    stage1: { src: 'audio/bgm/stage1.mp3', vol: .52, loop: true }, // 예전 스테이지 1 곡 — 지금은 fallback으로만
    city: { src: 'audio/bgm/city.mp3', vol: .53, loop: true },     // 폐허 뉴욕 거리
    plains: { src: 'audio/bgm/plains.mp3', vol: .41, loop: true }, // 폐허 초원
    desert: { src: 'audio/bgm/desert.mp3', vol: .45, loop: true }, // 모래 공업지대
    snow: { src: 'audio/bgm/snow.mp3', vol: .53, loop: true },     // 얼어붙은 항구
    boss_demolition: { src: 'audio/bgm/boss_demolition.mp3', vol: .46, loop: true },   // 보스전: 철거반장 굴삭
    boss_cyborg: { src: 'audio/bgm/boss_cyborg.mp3', vol: .47, loop: true },           // 보스전: 사이보그 폭주왕 쇠톱
    boss_queen: { src: 'audio/bgm/boss_queen.mp3', vol: .38, loop: true },   // 보스전: 지옥 나이트클럽 여왕 (2026-12-03 사용자 Suno — 하드 인더스트리얼 테크노, -13.5 LUFS, 142.7 BPM 118마디 198.5초로 잘라 반복, 원본 docs/audio_src/music_boss_queen_suno.mp3)
    nightclub: { src: 'audio/bgm/nightclub.mp3', vol: .42, loop: true },   // 지옥 나이트클럽 스테이지 (2026-12-03 사용자 Suno — 세기말 인더스트리얼 테크노·EBM, -14.3 LUFS, 137 BPM 108마디 189.2초로 잘라 반복, 원본 docs/audio_src/music_nightclub_suno.mp3)
    factory: { src: 'audio/bgm/factory.mp3', vol: .48, loop: true },              // 육포 공장 'Jerky Line' (2026-12-02 사용자 Suno, 빅비트+글리치, -15.6 LUFS, 끝 페이드를 잘라 132 BPM 70마디 127.27초로 반복)
    boss_butcher: { src: 'audio/bgm/boss_butcher.mp3', vol: .45, loop: true },     // 보스전: 강철 가면 도살자 'Steel Mask Butcher' (-14.9 LUFS, 145 BPM 91마디 150.62초)
    boss_mutant: { src: 'audio/bgm/boss_mutant.mp3', vol: .48, loop: true },   // 보스전: 뮤턴트 두목 (2026-12-05 사용자 Suno — 서론 14.8초를 잘라 바로 비트로 시작, 172 BPM 121마디 168.77초, 끝 마무리도 잘라 반복, -15.8 LUFS, 원본 docs/audio_src/music_boss_mutant_suno.mp3)
    robotpark: { src: 'audio/bgm/robotpark.mp3', vol: .46, loop: true },   // 뮤턴트 로봇 공장 스테이지 (2026-12-05 사용자 Suno '뮤턴트-놀이공원' — 뒤틀린 장난감 행진 + 오락실 격투·빅비트·군악, -15.1 LUFS, 끝의 마무리(190.4초 뒤)를 잘라 반복, 원본 docs/audio_src/music_robotpark_suno.mp3, 프롬프트 docs/audio_src/SUNO_robotpark.md)
    bonus: { src: 'audio/bgm/bonus.mp3', vol: .51, loop: true },   // 보너스 스테이지 '캐딜락 돌진'
    hideout: { src: 'audio/bgm/hideout.mp3', vol: .51, loop: true }, // 아지트 (무너진 벽돌 정비소)
    cavern: { src: 'audio/bgm/cavern.mp3', vol: .48, loop: true },   // [cvmusic] 챕터 6 대공동 스테이지 'Dragons Lair' (2026-12-06 사용자 Suno — 어두운 레트로 오락실 FM, 프롬프트 docs/audio_src/SUNO_cavern.md v3, 147 BPM, -15.5 LUFS, 끝 페이드를 잘라 126마디 205.37초로 반복, 원본 docs/audio_src/music_cavern_suno.mp3)
    boss_dragon: { src: 'audio/bgm/boss_dragon.mp3', vol: .48, loop: true },   // [dragonmusic] 최종 보스 트리플 골든 드래곤 (2026-12-06 사용자 Suno '파이날보스' — 80년대 후반 데이터 이스트풍 오락실 소리 [deco80s], 프롬프트 docs/audio_src/SUNO_cavern.md v4, 150 BPM, -15.5 LUFS, 끝을 잘라 100마디 160.0초로 반복, 원본 docs/audio_src/music_boss_dragon_suno.mp3)
    ending_pearl: { src: 'audio/bgm/ending_pearl.mp3', vol: .48, loop: true },   // [ending] 펄리수 엔딩(여동생을 구함) 곡 (2026-12-06 사용자 Suno — 타이틀 곡 Cover를 빅비트 EDM으로, 첫 박부터 꽉 참, -15.6 LUFS, 209초, 원본 docs/audio_src/music_ending_pearl_suno.mp3 · 사용자: '이건 여동생을 구했을때의 엔딩곡으로 하고')
  },
};

// 녹음·생성 효과음 (시범, 2026-11-30 힉스필드 Mirelo로 생성): 묶음 이름 → 파일 목록(audio/sfx/ 기준), 음량, 확률(목소리는 매번 내면 시끄러움)
// 무기방 '효과음' 옵션으로 합성음 ↔ 새 효과음을 바꿔 들어 봄 (선택은 브라우저에 저장 → 본 게임에도 적용). 묶음에 파일을 더 넣으면 무작위로 골라 재생
export const SFX_SAMPLES = {
  pitch: .08,                                   // 재생할 때마다 음 높이를 ±8% 흔듦 (같은 소리 반복이 덜 질리게)
  // thump = 밑에 저음 '쿵'을 겹쳐 몸으로 느껴지는 무게를 더함 (묵직한 타격·처치·내동댕이)
  sets: {
    hitLight:   { name: '주먹 (가벼움)',        files: ['hit/punch_light.mp3', 'hit/punch_light_2.mp3', 'hit/punch_light_3.mp3'], vol: .8 },
    hitHeavy:   { name: '주먹 (묵직함)',        files: ['hit/punch_heavy.mp3', 'hit/punch_heavy_2.mp3', 'hit/punch_heavy_3.mp3'], vol: .9, thump: .7 },
    hitBlunt:   { name: '둔기 + 뼈 부러짐',      files: ['hit/blunt_bone.mp3', 'hit/blunt_bone_2.mp3', 'hit/blunt_bone_3.mp3'], vol: .9, thump: .55 },
    hitBlade:   { name: '칼날 베기',            files: ['hit/blade_flesh.mp3', 'hit/blade_flesh_2.mp3', 'hit/blade_flesh_3.mp3'], vol: .85 },
    killGore:   { name: '처치 (뼈·살 터짐)',     files: ['hit/kill_gore_1.mp3', 'hit/kill_gore_2.mp3', 'hit/kill_gore_3.mp3'], vol: .85, thump: 1 },
    bodySlam:   { name: '내동댕이 (바닥 쿵)',     files: ['hit/body_slam_1.mp3', 'hit/body_slam_2.mp3'], vol: .95, thump: 1 },
    bodyFall:   { name: '쓰러지는 몸',           files: ['hit/body_fall_1.mp3'], vol: .6 },
    whooshLight:{ name: '휘두름 (주먹·발)',      files: ['hit/whoosh_light.mp3'], vol: .45 },
    whooshHeavy:{ name: '휘두름 (무기)',         files: ['hit/whoosh_heavy.mp3'], vol: .55 },
    heroKiai:   { name: '주인공 기합 (하앗)',    files: ['voice_hero/kiai.mp3'],   vol: .75, chance: .35 },
    heroRoar:   { name: '주인공 포효 (들기)',    files: ['voice_hero/roar.mp3'],   vol: .8 },
    heroHup:    { name: '주인공 점프 (흡)',      files: ['voice_hero/hup.mp3'],    vol: .6, chance: .5 },
    enemyHurt:  { name: '적 아픈 소리',          files: ['voice_enemy/hurt.mp3'],  vol: .7, chance: .45 },
    enemyDeath: { name: '적 비명 (죽음)',        files: ['voice_enemy/death.mp3'], vol: .75, chance: .8 },
    bruteGroan: { name: '덩치 신음',             files: ['voice_enemy/brute_groan.mp3'], vol: .8, chance: .6 },
    robotHappy: { name: '펄리수 삐비빅',         files: ['robot/happy.mp3'],       vol: .6, chance: .18 },
    robotDown:  { name: '펄리수 다운',           files: ['robot/down.mp3'],        vol: .75 },
  },
};

// ---------------- 비명 장치 (js/scream.js) ----------------
// 적이 상황에 맞는 비명을 지름 (과장된 B급 호러). 비명 재료를 상황·적 종류에 따라 다르게 틀어 여러 목소리로 씀
// (재생 속도 = 목소리 높이, 길이 자르기 / 뚝 끊기 / 떨리게 반복 / 낮아지며 멀어지기). 상황마다 어느 재료 묶음(pool)에서 고를지 정함
// 본 게임 기본 = 켬 (2026-12-01 사용자 승인). 무기방 ; 키로 끔·켬 (고른 값은 브라우저 pq_scream2에 저장 → 본 게임에도 적용)
export const SCREAM = {
  // 재료 묶음 (audio/sfx/ 기준, 모두 사용자 제공 2026-11-30 — 잡음 없음, 소리 시작 즉시, 최대 -1.5dB로 맞춤)
  // short_1: 0.74초 비명 / long_1: 2.3초 높게 찢어지는 비명(약 670Hz, 끝까지 셈) / long_2: 2.5초 낮게 시작해 잦아드는 비명(약 370Hz) / long_3: 2.1초 점점 커지는 비명(약 445Hz)
  pools: {
    short: ['scream/short_1.mp3'],
    all: ['scream/short_1.mp3', 'scream/long_1.mp3', 'scream/long_2.mp3', 'scream/long_3.mp3'],
    long: ['scream/long_1.mp3', 'scream/long_2.mp3', 'scream/long_3.mp3'],
    shrill: ['scream/long_1.mp3', 'scream/long_3.mp3'],
    fade: ['scream/long_2.mp3'],
    laugh: ['taunt/laugh_1.mp3', 'taunt/laugh_2.mp3', 'taunt/laugh_3.mp3'],   // 갱스터의 굵은 비웃음 (사용자 제공 Kling 파일을 잘라 씀, 2.1·2.8·3.3초)
  },
  vol: .8,             // 전체 음량
  max: 3,              // 동시에 나는 비명 수 (넘으면 새 비명은 버림 — 광역기로 여럿 죽어도 시끄럽지 않게)
  actorGap: .45,       // 한 적이 다시 비명을 지르기까지 최소 간격(초)
  jitter: .06,         // 매번 목소리 높이를 ±6% 흔듦
  endFade: .09,        // 길이를 잘라 쓸 때 끝을 줄이는 시간(초)
  // 적 종류별 목소리 높이 (재생 속도 배율: 1보다 작으면 낮고 굵게, 크면 높게). 같은 적은 태어날 때 ±8% 다르게
  voice: { grunt: 1, thrower: 1.08, charger: .9, shield: .92, ninja: 1.12, biker: .96, bomber: 1.5, brute: .7, boss: .62, cyborg: .66, butcher: .58, humanpig: 1.38, cannibal: .95, skinner: 1.1, handler: .72 },
  // 상황별: pool = 재료 묶음, len = 앞에서부터 이만큼(초)만 쓰고 끝을 줄임 (없으면 끝까지)
  pain:    { pool: 'all',    chance: .3, len: [.2, .3], rate: 1.05, vol: .5 },     // 살아서 맞음: 앞부분만 짧게 '억!'
  death:   { pool: 'all',    chance: .9, len: [.6, 1.2], rate: 1, vol: .9 },       // 죽을 때 단말마
  sever:   { pool: 'shrill', len: [.8, 1.3], rate: 1.12, vol: 1 },               // 살아 있는데 팔다리가 잘림: 높고 찢어지게
  headOff: { pool: 'all',    cut: [.1, .17], rate: 1.1, vol: 1, gurgle: [1.0, 1.5], gurgleVol: .5 },   // 머리가 날아감: 비명이 뚝 끊기고 목에서 꾸르륵
  burn:    { pool: 'long',   len: [1.0, 1.6], rate: .95, vol: .75, gap: [.12, .4], vibrato: 7, depth: .05 },   // 불붙어 패닉: 긴 비명을 1~1.6초씩 떨리게, 틈틈이 반복 (패닉이 끝나면 멈춤)
  fall:    { pool: 'fade',   rate: 1.05, drop: .45, vol: .95 },                     // 낭떠러지로 떨어짐: 잦아드는 비명이 음까지 뚝 떨어지며 멀어짐
  boss:    { pool: 'long',   len: [2.6, 3.2], rate: .85, vol: 1.1 },               // 보스 최후: 긴 비명을 아주 낮게 (보스 목소리 .62~.66 × .85 ≈ 반 속도), 3초 안팎에서 줄임
  squeal:  { pool: 'short',  len: [.16, .3], rate: 1.25, vol: .45 },            // 인간돼지 꽥: 짧은 비명을 높게 (돼지 목소리 1.38 × 1.25) — 알아챔·매달림·광분
  roar:    { pool: 'long',   len: [.8, 1.2], rate: .8, vol: .9 },                // 조련사 포효(호루라기와 함께): 긴 비명을 낮게
  taunt:   { pool: 'laugh',  len: [1.2, 2.2], rate: 1, vol: .85 },              // 도발 웃음 (적 종류별 목소리 높이도 따름: 덩치는 더 굵게, 꼬마는 깔깔)
};

// [fvoice] 여성 목소리 (2026-12-03 기획 "여전사들의 목소리, 웃음소리, 함성소리 등이 부족 — 알아서 만들어 넣어라. 비명소리도 여성전용이 없다")
// 여성 적(ENEMIES의 female: true — 나이트클럽 여전사·폭탄수·층 주인 여섯 중 돼지 빼고·여왕)과 여자 관객(Dancer sex 'f')은 비명 장치의 모든 상황에서 아래 여성 녹음을 씀.
// 남자 적은 예전 그대로. 녹음은 힉스필드 Seed Audio 1.5로 만들어 잘라 -16 LUFS로 맞춤(audio/sfx/voice_f/, voice_queen/ — 프롬프트는 docs/SOUND_AND_ART.md)
// 기획자가 직접 요청해 기본 = 켬 (무기방 소리 탭 Shift+, 로 끄고 켬, 저장 pq_fvoice. Shift+. = 종류별로 하나씩 들어 보기)
const VF = n => `voice_f/${n}.mp3`, VQ = n => `voice_queen/${n}.mp3`, NUM = (f, n) => Array.from({ length: n }, (_, i) => f(i + 1));
export const FVOICE = {
  pools: {
    kiai:   NUM(i => VF('kiai_' + i), 8),        // 기합 '하!'·'햐!'·'야!'·'하이!' (0.3~0.8초)
    hup:    [VF('hup_1'), VF('hup_2')],          // 재주넘기 '흡!' (0.3초)
    taunt:  NUM(i => VF('taunt_' + i), 6),       // 비웃음 '흥!'·'하하!'·킥킥·'히히히'·'아하하'·짧은 '오호호' (0.3~1.4초)
    hurt:   NUM(i => VF('hurt_' + i), 8),        // 맞음 '윽!'·'악!' (0.35~0.6초)
    shriek: NUM(i => VF('shriek_' + i), 3),      // 찢어지는 비명 (팔다리 잘림·머리 날아감, 0.6~1.5초)
    death:  [VF('death_1'), VF('death_2'), VF('death_3'), VF('death_long_1'), VF('death_long_2')],   // 단말마 짧은 것 셋(0.5~0.9초) + 긴 것 둘(1.8·2.3초)
    fall:   [VF('fall_1'), VF('fall_2')],        // 낭떠러지 '꺄아아아' (1.1·1.7초)
    burn:   [VF('burn_1'), VF('shriek_1'), VF('death_long_1')],   // 불붙어 패닉 (떨림을 얹음)
    qRoar:  [VQ('roar_1'), VQ('roar_2')],        // 여왕 포효 (격노, 1.1·1.5초)
    qGrunt: NUM(i => VQ('grunt_' + i), 5),       // 여왕 기합·신음 (엉덩이 찍기 도약·철구 공격·맞음, 0.3~0.8초)
    qDeath: [VQ('death_1')],                     // 여왕 최후 비명 (2.4초)
  },
  // 적 종류별 목소리 높이 (재생 속도 배율 — 여성 녹음 기준이라 남자 비명용 SCREAM.voice와 따로). 같은 적은 태어날 때 ±vary 고정 차이
  voice: { nc_mohawk: 1.08, nc_bob: 1.0, nc_dreads: .92, nc_shocker: 1.12, nc_gate: .86, nc_tamer: .9, nc_topmodel: 1.03, nc_twin: 1.06, nc_captain: 1.04, queen: .9, dancer: 1.02 },
  vary: .03,           // 적마다 고정된 목소리 차이 ±3%
  jitter: .025,        // 매번 흔드는 높이 ±2.5% (남자 비명 .06보다 작게 — 사람 목소리가 덜 기계 같게)
  dancerVol: .55,      // 여자 관객 비명 크기 배율 (적보다 작게)
  // 비명 장치 상황별 덮어쓰기 (여성이면 SCREAM[kind] 위에 덮음). len: null = 녹음 끝까지
  scream: {
    pain:    { pool: 'hurt',   chance: .45, len: null, rate: 1, vol: .62 },
    death:   { pool: 'death',  chance: .95, len: null, rate: 1, vol: .9 },
    sever:   { pool: 'shriek', len: null, rate: 1.02, vol: 1 },
    headOff: { pool: 'shriek', cut: [.12, .2], rate: 1.04 },
    burn:    { pool: 'burn',   len: [.9, 1.4], rate: 1, depth: .04 },
    fall:    { pool: 'fall',   drop: .35, rate: 1 },
    boss:    { pool: 'death',  len: null, rate: .9 },
    taunt:   { pool: 'taunt',  len: null, rate: 1, vol: .8 },
    roar:    { pool: 'kiai',   len: null, rate: .92, vol: .9 },     // 조련 대장이 돼지를 풀며 외침
  },
  // 종류별 덮어쓰기 (여왕: 굵은 신음·전용 최후 비명)
  byType: { queen: { pain: { pool: 'qGrunt', chance: .35, vol: .7 }, boss: { pool: 'qDeath', rate: 1, vol: 1.15 }, roar: { pool: 'qRoar', rate: 1 } } },
  // 비명이 아닌 외침 (scream.js fvoice): pool · chance 확률 · gap 같은 적이 같은 외침을 다시 하기까지(초) · vol · urgent = 동시 수·간격 제한 없이 앞 외침을 끊고 냄
  cues: {
    kiai:   { pool: 'kiai',   chance: .42, gap: 1.8, vol: .6 },    // 공격 시작 (채찍 예고·발차기·폭탄 던지기)
    frenzy: { urgent: true, pool: 'kiai',   chance: 1,   gap: .8,  vol: .7 },    // 감전 응징 광란 시작
    hup:    { pool: 'hup',    chance: .35, gap: 1.6, vol: .55 },   // 공격하며 재주넘기·머리 위 넘기
    evade:  { pool: 'taunt',  chance: .55, gap: 2.5, vol: .6 },    // 회피 재주넘기 → '흥!'·킥킥
    landed: { pool: 'taunt',  chance: .45, gap: 2.5, vol: .62 },   // 채찍을 맞힌 뒤 (긴 '오호호호호!!'가 막 나왔으면 건너뜀)
    qRoar:  { urgent: true, pool: 'qRoar',  chance: 1,   gap: 2,   vol: 1.05 },  // 여왕 격노 포효 (끝나면 웃음)
    qJump:  { urgent: true, pool: 'qGrunt', chance: 1,   gap: .6,  vol: .95 },   // 여왕 엉덩이 찍기 도약
    qAtk:   { pool: 'qGrunt', chance: .5,  gap: 1.5, vol: .85 },   // 여왕 철구 공격 시작
  },
  max: 4,              // 비명 + 외침이 동시에 나는 수 (넘으면 외침은 버림 — 여럿이 몰려도 시끄럽지 않게)
  globalGap: .22,      // 외침과 외침 사이 최소 간격(초, 모든 적 합쳐)
  laughSkip: 1.8,      // 긴 웃음 '오호호호호!!'를 낸 지 이만큼(초) 안이면 비웃음 외침은 건너뜀
  roarLaugh: 1.25,     // 여왕 격노: 포효가 시작되고 이만큼(초) 뒤에 웃음
};

// 갱스터 도발: 주인공을 넘어뜨리거나·쓰러뜨리거나·펄리수가 다운되거나·새 무리가 나타나면 근처 적 하나가 멈춰 서서 고개를 젖히고 비웃음
// 도발하는 동안은 공격하지 않음 → 응징할 틈. 소리는 비명 장치의 taunt (비명이 꺼져 있으면 자세만)
export const TAUNT = {
  gap: 5,              // 도발과 도발 사이 최소 간격(초, 게임 시간) — 너무 자주 웃지 않게
  knock: { chance: .7, delay: .45 },   // 적이 주인공을 넘어뜨림 → 때린 적(아니면 가까운 적)이 비웃음
  ko:    { chance: .9, delay: .6 },    // 주인공·펄리수가 쓰러짐
  zone:  { chance: .4, delay: 1.4 },   // 전투 구역에 들어서 무리가 나타남
  maxT: 1.3,           // 도발 자세를 취하는 최대 시간(초) — 웃음이 더 길어도 이만큼만 서 있음
  range: 9,            // 도발할 적을 고르는 거리(m, 주인공 기준)
};

// 파일 효과음 (사용자가 직접 골라 준 녹음 — 합성음 대신 늘 씀, M 키 음소거 따름). js/sfx.js fileSfx(이름)
// punchIn = 녹음 앞의 커지는 부분(7~46ms)을 건너뛰고 '퍽' 터지는 곳부터 틀기 (타이밍이 밀리지 않게) / click = 맞는 순간 겹치는 아주 짧은 '탁' 세기
// [propsfx] 상자·드럼통·건조대를 때리고 부술 때 합성음(sfx.js SOUNDS woodHit·woodBreak·drumHit, 오토바이는 clang) 음량 배수.
// 주먹 타격음(강화2 최대 약 0.4)과 비슷하게 들리도록 — 2026-12-07 사용자 "박스나 드럼통을 타격할때와 박스가 부서질때의 효과음이 없어"
export const PROP_SFX = { vol: 2.2, breakVol: 1.8, hitVol: 2.4 };   // hitVol = 상자 두드림 '똑딱'만 더 키움 (2026-12-07 사용자 "나무 박스 때리는 소리가 아직도 작아")   // breakVol = 부서지는 '와지끈'만 더 키움 (2026-12-07 사용자 "상자 부서지는 소리가 너무 작아")

export const FILE_SFX = {
  // 폭발(드럼통·자동차·오토바이·폭죽 꼬마·영웅 폭발): 사용자 제공 Kling 파일의 폭발 두 개를 소리 시작에 맞춰 자르고 1.2배 빠르게(짧고 단단하게), 끝은 서서히 줄임 (2.6·2.45초)
  explode: { files: ['blast/barrel_1.mp3', 'blast/barrel_2.mp3'], vol: .95, pitch: .06, thump: .6, gap: .08 },
  // 가벼운 주먹(잽·콤보 1·2타) 녹음: 사용자 제공 Kling 파일의 주먹 5개를 '퍽' 하는 순간에 맞춰 자름 (0.12~0.3초, 소리 시작 10~46ms 안에 최대). 3번은 앞의 작은 두드림을 버리고 본 타격만
  // 타격음 녹음: 2026-12-01 사용자 승인으로 본 게임 기본값. 무기방 / 키로 합성음과 비교 (저장 키 pq_rechits2)
  punchLight: { files: ['punch/light_1.mp3', 'punch/light_2.mp3', 'punch/light_3.mp3', 'punch/light_4.mp3', 'punch/light_5.mp3'], vol: .9, pitch: .07, gap: .03 , punchIn: true, click: .35 },
  // 묵직한 주먹·발차기(마무리·넘어뜨림·피해 15 이상, 맨손) 녹음: 사용자 제공 2번 파일의 8개 (0.19~0.32초, 소리 시작 6~32ms 안에 최대).
  // 녹음은 저음이 약해(150Hz 아래 11~17%) 밑에 합성 저음 '쿵'(thump)을 깔아 무게를 더함
  // 둔기(쇠파이프·배트·오함마·분쇄 등 무기 타격, 칼날 제외) 녹음: 사용자 제공 3번 파일의 7개. 앞의 휘두르는 바람 소리를 버리고 맞는 순간부터 (0.25~0.34초, 8~28ms 안에 최대).
  // 녹음이 '딱' 하는 고음 위주(150Hz 아래 5~9%)라 밑에 저음 '쿵'을 더 세게 깔아 무기의 무게를 더함
  // 2026-12-01 사용자 의견 '찢어지는 소리가 너무 커서 귀가 아프다, 묵직하게' → 원본에서 다시 잘라 0.86배로 낮추고(굵게) 고음을 깎고(2kHz 위 -10dB, 4kHz 근처 -6dB) 저음을 올림(170Hz +8dB): 2kHz 위 63% → 약 25%, 150Hz 아래 7% → 약 26%. 맞는 순간 '탁'도 줄이고 저음 '쿵'을 키움
  blunt: { files: ['blunt/blunt_1.mp3', 'blunt/blunt_2.mp3', 'blunt/blunt_3.mp3', 'blunt/blunt_4.mp3', 'blunt/blunt_5.mp3', 'blunt/blunt_6.mp3', 'blunt/blunt_7.mp3'], vol: 1, pitch: .05, gap: .04, thump: .95, punchIn: true, click: .1 },
  // 칼날(마체테·도끼·카타나 등 베기, 전기톱 제외) 녹음: 사용자 제공 4번 파일. 한 번에 '찍' 하지 않고 서서히 커지며 썰리는 소리 3개 →
  // 가장 큰 썰림 구간 0.3초 남짓을 잘라 1.15배 빠르게(더 날렵하게), 재생은 터지는 곳부터. 사이사이 작은 부스러기 소리는 버림
  blade: { files: ['blade/blade_1.mp3', 'blade/blade_2.mp3', 'blade/blade_3.mp3'], vol: .95, pitch: .08, gap: .05, thump: .3, punchIn: true, click: .35 },
  // 처치(부서지는 마지막 일격: 무기·강한 일격·분쇄·두 동강·샷건·폭발·가시·보스, 캐딜락으로 깔아뭉갬) 녹음: 사용자 제공 5번 파일의 큰 소리 5개를
  // 뒤따르는 뼈 '우두둑' 잔소리까지 함께 잘라 씀(0.5~0.8초). 너무 짧고 약한 것 하나는 버림. 저음이 약해(6~8%) 저음 '쿵'을 가장 세게
  kill: { files: ['kill/kill_1.mp3', 'kill/kill_3.mp3', 'kill/kill_4.mp3', 'kill/kill_5.mp3', 'kill/kill_6.mp3'], vol: 1, pitch: .06, gap: .06, thump: 1, punchIn: true, click: .4 },
  // 내동댕이(번쩍 들어 바닥에 패대기) 녹음: 사용자 제공 6번 파일의 '쿠웅' 5개 (0.55~0.7초, 소리 시작 즉시). 저음이 넉넉해(23~31%) 저음 '쿵'은 살짝만
  slam: { files: ['slam/slam_1.mp3', 'slam/slam_2.mp3', 'slam/slam_3.mp3', 'slam/slam_4.mp3', 'slam/slam_5.mp3'], vol: 1, pitch: .05, gap: .08, thump: .5, punchIn: true, click: .25 },
  // 화염 스프레이 쏘는 동안 반복음: 사용자 제공 7번 파일(일정한 '쏴아아', 작게 녹음됨) → 압축·저음 살짝·부드러운 일그러뜨림으로 과장하고 약 14dB 키움,
  // 끝 0.5초를 처음 위로 겹쳐 이음매 없이 7초 반복 (flame/flame_loop.wav). 시작·끝(점화 '화악'·끄기 '푸슉')은 8번 파일이 오면 추가
  flameLoop: { files: ['flame/flame_loop.wav'], vol: .75 },
  // 전기톱(2026-12-01, 사용자 제공 Kling 11~13번): 도는 소리 = 13번(11번보다 덜 날카로움)에서 고음 -6dB·저음 +6dB·살짝 압축, 갈리는 소리 = 12번, 모두 7초 이음매 없는 반복.
  // 13번은 '부릉'이 따로 없이 계속 도는 소리라 → 켜는 순간 반복음을 느리게 시작해 빠르게 끌어올리며(살짝 넘쳤다 제자리) '부릉!', 떼면 느려지며 '부우웅'
  sawRun: { files: ['saw/saw_run.wav'], vol: .6 },
  sawGrind: { files: ['saw/saw_grind.wav'], vol: .8 },
  sawBite: { files: ['saw/saw_grind.wav'], vol: 1, pitch: .08, gap: .06, dur: .45, randomStart: true, thump: .5 },   // 캐딜락 톱날에 갈릴 때: 갈리는 소리를 0.45초만 (매번 다른 곳에서)
  sawWhine: { files: ['saw/saw_run.wav'], vol: .22 },   // 캐딜락 톱날이 도는 윙윙 소리 (속도에 따라 높아짐)
  // 샷건 발사: 사용자 제공 9번 파일은 4발 중 1발만 나옴(나머지는 무음), 소리 시작은 즉시지만 몸통이 0.5초 내내 평평한 '쏴아' →
  // 처음 40ms는 그대로 두고 그 뒤를 빠르게 줄여 '쾅'으로 만들고(0.75초에서 끝), 1발뿐이라 1.0배·1.12배 두 가지로. 저음이 약해(14%) 저음 '쿵'을 세게
  shotgun: { files: ['shotgun/blast_1.mp3', 'shotgun/blast_2.mp3'], vol: 1, pitch: .05, gap: .08, thump: 1, punchIn: true, click: .5 },
  // 샷건 장전 '철컥철컥'(쏜 뒤 펌프): 사용자 제공 10번 파일에서 당기고 미는 두 번의 '철컥'이 또렷한 것 4개 (0.27~0.48초). 미끄러지는 앞소리도 살림 (punchIn 없음)
  pump: { files: ['shotgun/pump_1.mp3', 'shotgun/pump_2.mp3', 'shotgun/pump_3.mp3', 'shotgun/pump_4.mp3'], vol: .8, pitch: .04, gap: .1 },
  punchHeavy: { files: ['punch/heavy_1.mp3', 'punch/heavy_2.mp3', 'punch/heavy_3.mp3', 'punch/heavy_4.mp3', 'punch/heavy_5.mp3', 'punch/heavy_6.mp3', 'punch/heavy_7.mp3', 'punch/heavy_8.mp3'], vol: .95, pitch: .06, gap: .04, thump: .55 , punchIn: true, click: .35 },   // pitch = 매번 ±6% 흔듦, thump = 밑에 깔 저음 '쿵' 세기, gap = 이보다 가까이 연달아 터지면 하나만
};

// 주인공 기합 (시험 중, 2026-12-01): 힉스필드 ElevenLabs v4로 남자 목소리 4종에 '소리치며' Hyah! Hah! Yah! Hup! Hyaah! Ha! 를 읽힘 → 잘라 씀 (audio/sfx/kiai/)
// short = 공격마다 짧은 '얍!'(4개) / big = 마무리·큰 공격의 긴 '하앗!' / hup = 점프 '흡'. 무기방 , 키로 목소리를 바꿔 들어 봄 (끔 → Knox → Barrett → Grady → Desmond)
export const KIAI = {
  voices: ['knox', 'barrett', 'grady', 'desmond'],
  main: 'barrett',     // 본 게임 기본 목소리 (2026-12-01 사용자 선택)
  names: { knox: 'Knox', barrett: 'Barrett', grady: 'Grady', desmond: 'Desmond' },
  hupChance: .5,       // 점프할 때 '흡' 확률
  hurtChance: .6,      // 주인공이 맞을 때 '윽!' 확률 (Barrett만 있음)
};
for (const v of KIAI.voices) {
  FILE_SFX[`kiai_${v}_short`] = { files: [1, 2, 3, 4].map(n => `kiai/${v}_short_${n}.mp3`), vol: .8, pitch: .05, gap: .09 };
  FILE_SFX[`kiai_${v}_big`] = { files: [`kiai/${v}_big.mp3`], vol: .95, pitch: .04, gap: .2 };
  FILE_SFX[`kiai_${v}_hup`] = { files: [`kiai/${v}_hup.mp3`], vol: .6, pitch: .06, gap: .2 };
}
// Barrett(본 게임 목소리) 추가분 (2026-12-01, 같은 방법으로 더 뽑음): 짧은 '얍' 8개 더(Yap Hyah Hut Tah…), 긴 기합 4개 더(Hiyaaah·Aaaa-tchah…),
// 힘쓰는 소리(번쩍 들 때) 5 · 맞는 소리 10 · 광폭 포효 2 · 대쉬 공격 기술명 'Gold Rush!!!' 5 (사용자 요청: 원어민 발음으로 외치기)
FILE_SFX.kiai_barrett_short.files = Array.from({ length: 12 }, (_, i) => `kiai/barrett_short_${i + 1}.mp3`);
FILE_SFX.kiai_barrett_big.files = ['kiai/barrett_big.mp3', ...[2, 4, 5].map(n => `kiai/barrett_big_${n}.mp3`)];   // 3번 'Aaaa-tchah(아아차~)'는 사용자 의견으로 뺌 (2026-12-01)
FILE_SFX.kiai_barrett_effort = { files: [1, 2, 3, 4, 5].map(n => `kiai/barrett_effort_${n}.mp3`), vol: .9, pitch: .03, gap: .5 };
FILE_SFX.kiai_barrett_hurt = { files: Array.from({ length: 10 }, (_, i) => `kiai/barrett_hurt_${i + 1}.mp3`), vol: .75, pitch: .04, gap: .35 };
FILE_SFX.kiai_barrett_rage = { files: [1, 2].map(n => `kiai/barrett_rage_${n}.mp3`), vol: 1, pitch: .02, gap: 1 };
FILE_SFX.kiai_barrett_dash = { files: [1, 2, 3, 4, 5].map(n => `kiai/barrett_dash_${n}.mp3`), vol: 1, pitch: .02, gap: .4 };

// [webpolish] 소리 파일을 받는 시점 (2026-12-12 사용자 "로딩 개선 … 효과음 네 말대로 적용해" — 예전엔 시작을 누르면 효과음 183개 10 MB를 한꺼번에 받았음)
//  첫 입력 = 공통 효과음 + 고른 기합 목소리·비명/GO 번호만 / later = 그 뒤 delay초부터 하나씩 (불·톱 반복음 — 쓰는 곳이 화염방사기·캐딜락 보너스라 처음엔 필요 없음)
//  gunDelay = 총·전기 소리(챕터 4·5)를 받기 시작하는 때(첫 소리 뒤 초) / musicDelay = 결과 화면 곡을 미리 받는 때(첫 입력 뒤 초 — 예전엔 타이틀에서 바로 받아 타이틀 로딩이 무거웠음)
//  고르지 않은 후보 목소리는 처음 쓸 때·무기방에 들어갈 때만 (sfx.js loadAllFileSfx)
export const SFX_LOAD = { later: ['flameLoop', 'sawRun', 'sawGrind', 'sawBite', 'sawWhine'], delay: 6, gunDelay: 12, musicDelay: 15 };

// [herovo] 주인공 죽음 비명 · 'GO GO GO' 외침 (2026-12-11 사용자 "주인공이 죽을때 처참한 비명소리를 지르면서 죽게하고",
// "go go go 하고 진행 안내 아이콘이 뜰때도 박력있는 목소리로 고 고 고 하고 외치는 소리가 나오게해 (옛날 캡콤 밸트스크롤 게임처럼)")
// 힉스필드 ElevenLabs v4 Barrett(주인공 목소리). 후보 7개씩 — 무기방 소리 탭에서 무작위/1~7/끔 고르기·들어 보기 (저장 pq_vo_death·pq_vo_gogo → 본 게임에도)
// 고른 값 저장 키는 pq_vo3_<종류> (처음 시험 때 저장된 값은 무시하고 사용자가 고른 번호로 시작)
export const HERO_VO = {
  kinds: {
    death: { n: 7, vol: 1, gap: 2, name: '죽음 비명' },     // heroDown·낭떠러지 추락사에서 (펄리수 구조 대기 중엔 안 냄)
    gogo: { n: 13, vol: .95, gap: 4, name: 'GO 외침' },     // 화면의 GO ▶ 표시가 새로 뜰 때 (gap초 안에 또 뜨면 한 번만) · 8·9 = 4번을 더 다급하게(음높이·빠르기 올림) · 10~13 = 다급하게 새로 뽑음
  },
  defaults: { death: 5, gogo: 9 },   // 2026-12-11 사용자 "gogo는 9번으로 해줘" ·   // 2026-12-11 사용자 "비명 5번, gogogo 4번째 고고고 음성은 조금 더 절박했으면 해" → 비명 5번 · GO = 4번을 더 다급하게 만든 8번 (9~13도 후보)
};
for (const [k, d] of Object.entries(HERO_VO.kinds)) {
  const files = Array.from({ length: d.n }, (_, i) => `kiai/barrett_${k}_${i + 1}.mp3`);
  FILE_SFX[`vo_${k}`] = { files, vol: d.vol, pitch: .02, gap: d.gap };
  files.forEach((f, i) => { FILE_SFX[`vo_${k}_${i + 1}`] = { files: [f], vol: d.vol, pitch: .02, gap: .3 }; });
}

// [whipsfx] 채찍 소리 후보 (2026-12-03 사용자 '채찍 휘두르는 소리가 너무 심심해') — js/sfx.js whip(), 파일 audio/sfx/whip/
// 채찍 여전사·층 주인(쌍채찍 포함)의 휘두름 '휙'(예고 끝 직전) + '딱'(채찍 끝이 뻗는 순간, 맞든 안 맞든), 여왕 철구 휘두르기의 '휙'.
// 무기방 소리 탭에서 고름: 예전(합성 'swing') → 후보 1~5 → 합성 채찍. 고른 값은 저장(pq_whip) → 본 게임에도. 저장값이 없으면 본 게임 = gameDefault(후보1), 무기방 = labDefault
// 후보: swing = 휘두름 파일, crack = '딱' 파일, combo = '휘익-딱'이 한 파일에 든 것(가장 큰 곳 = '딱'을 타격 순간에 맞춰 틂)
// 만든 곳: 힉스필드 Seed Audio 1.0(seed_audio) · Mirelo(mirelo_text_to_audio). seed_audio_1_5는 말소리 없는 효과음 요청이 전부 실패해서 못 씀
export const WHIP_SFX = {
  sets: {
    s1: { name: '후보1 휙+딱', swing: 'whip/swing_1.mp3', crack: 'whip/crack_1.mp3' },   // Seed 1.0: 깨끗한 휘익(소음 -56dB) + 3ms 안에 터지는 '딱'
    s2: { name: '후보2 휘익딱(한 번에)', combo: 'whip/crack_2.mp3' },                     // Seed 1.0: 짧은 휘익 끝에 '딱' (0.16초 지점)
    s3: { name: '후보3 긴 휘익딱', combo: 'whip/crack_3.mp3' },                          // Seed 1.0: 길게 끌리는 휘익 + '딱' (0.23초 지점)
    s4: { name: '후보4 짧은 휙+딱', swing: 'whip/swing_2.mp3', crack: 'whip/crack_1.mp3' },   // Seed 1.0: 높고 가는 휘익
    s5: { name: '후보5 굵은 휙+딱', swing: 'whip/swing_3.mp3', crack: 'whip/crack_1.mp3' },   // Mirelo: 굵은 휘익 (소음 조금 많음)
  },
  modes: ['old', 's1', 's2', 's3', 's4', 's5', 'synth'],   // 무기방 순환 순서 (old = 예전 합성 'swing', synth = 새 합성 채찍)
  names: { old: '예전', synth: '합성 채찍' },
  gameDefault: 's1', // 본 게임 기본 채찍 소리 (2026-12-03 사용자가 후보1 휙+딱으로 확정)
  labDefault: 's1',    // 무기방에서 저장값이 없을 때 먼저 들려줄 후보 (파형이 가장 깨끗하고 '딱'이 날카로움)
  lead: .16,           // 휘두름 '휙'의 가장 큰 곳을 예고 끝(타격 순간)보다 이만큼(초) 앞에서 시작해 '딱'에 이어지게
  pitch: .08,          // 재생 속도(음 높이)를 매번 ±8% 흔듦
  maxVoices: 3,        // 동시에 나는 채찍 소리 최대 개수 (넘으면 '휙'은 건너뛰고, '딱'은 가장 오래된 소리를 끊음)
  vol: { swing: .55, crack: .8, combo: .85, synth: .9 },   // 음량
  queenRate: .72,      // 여왕 철구 휘두르기의 '휙'은 이 배속으로 낮고 굵게
  queenVol: .6,
};
FILE_SFX.whipFiles = { files: [...new Set(Object.values(WHIP_SFX.sets).flatMap(s => [s.swing, s.crack, s.combo].filter(Boolean)))] };   // [whipsfx] 처음 누를 때 함께 불러오기만 함 (재생은 sfx.js whip)

// [gunsfx] 총소리 (2026-12-04 사용자 '뮤턴트들이 총을 쏘는 요소는 아주 재밌는데. 총소리를 제대로 만들어서 구현했으면 한다') — 재생 js/gunsfx.js, 파일 audio/sfx/gun/
// 종류마다 후보를 무기방 소리 탭에서 고름(Shift+1~4, 들어 보기 Shift+5, 저장 pq_gunsfx → 본 게임에도). 'old' = 예전 소리(리벳·기관총 '쨍' 합성, 보스 'shot' 합성, 벽 맞음 무음),
// 'f1'~ = 생성 녹음 후보(힉스필드 Seed Audio 1.0, 프롬프트·편집은 docs/SOUND_AND_ART.md), 'synth' = 새 합성음. 연사는 한 발 소리를 탄마다 틂(음 높이·크기 흔들기) 또는 연사 고리(loop)
// gameDefault: 사용자 승인 전 본 게임 기본 — 리벳·기관총은 예전 소리가 총소리가 아니어서(쇳소리 '쨍', 기관총은 30%만) 최소 합성음, 보스 회전포·탄 맞음은 예전 그대로
// [soundpick] 2026-12-04 사용자 2차 선택: 보스 회전포 3번 · 탄 맞음 1번 · 전기 바닥 2번 · 여왕 철구 합성음
// [soundpick] 2026-12-04 사용자 선택: 리벳총 2번 · 기관총 3번 · 주인공 감전 3번 · 전류 폭탄 1번 ("리벳총 2번. 총소리 3번 주인공감전 3번 … 전류폭탄 1번")
export const GUN_SFX = {
  kinds: {
    rivet:  { name: '리벳총',     modes: ['old', 'f1', 'f2', 'f3', 'f4', 'synth'], gameDefault: 'f2', labDefault: 'f2' },
    mg:     { name: '해골 기관총', modes: ['old', 'f1', 'f2', 'f3', 'f4', 'synth'], gameDefault: 'f3', labDefault: 'f3' },
    cannon: { name: '보스 회전포', modes: ['old', 'f1', 'f2', 'f3', 'f4', 'synth'], gameDefault: 'f3', labDefault: 'f3' },
    impact: { name: '탄 맞음',     modes: ['old', 'f1', 'f2', 'synth'],            gameDefault: 'f1', labDefault: 'f1' },
    // [plasma] 전갈 로봇 BFG 플라즈마탄 (2026-12-06 사용자: '플라즈마 소리 만들어봐') — 'old' = 리벳총 소리를 빌려 씀(예전 그대로), p1~p4 합성 후보.
    //  본 게임·무기방 기본 = 후보5 (2026-12-06 사용자 승인: '5번을 본 게임 기본값으로 해줘')
    plasma: { name: '플라즈마',   modes: ['old', 'p1', 'p2', 'p3', 'p4', 'p5'],    gameDefault: 'p5', labDefault: 'p5' },
  },
  sets: {   // files = 탄마다 하나씩 무작위 / loop = 쏘는 동안 반복(.wav, 이음매 없음) / rate = 재생 배속(높이도 같이) / every = 몇 발마다 한 번 (보스는 0.07초마다 한 발)
    rivet: {
      f1: { name: '후보1 공압 탕+쇳소리', files: [1, 2, 3, 4].map(n => `gun/rivet_a_${n}.mp3`), vol: .85 },
      f2: { name: '후보2 속 빈 탕+핑',    files: [1, 2, 3].map(n => `gun/rivet_b_${n}.mp3`), vol: .8 },
      f3: { name: '후보3 굵은 펑+철컥',   files: [1, 2, 3, 4].map(n => `gun/rivet_c_${n}.mp3`), vol: .85 },
      f4: { name: '후보4 단발 총성',      files: [1, 2, 3].map(n => `gun/bang_${n}.mp3`), vol: .8, rate: 1.12 },
    },
    mg: {
      f1: { name: '후보1 연사 한 발씩',   files: [1, 2, 3, 4, 5].map(n => `gun/mg_shot_${n}.mp3`), vol: .7, every: 1 },
      f2: { name: '후보2 짧은 총성 빠르게', files: [1, 2, 3].map(n => `gun/bang_${n}.mp3`), vol: .55, rate: 1.3, dur: .11, every: 1 },
      f3: { name: '후보3 연사 고리 (묵직)', loop: 'gun/mg_loop_a.wav', vol: .75 },
      f4: { name: '후보4 연사 고리 (따다닥)', loop: 'gun/mg_loop_d.wav', vol: .8 },
    },
    cannon: {
      f1: { name: '후보1 대포 쾅 (두 발마다)', files: [1, 2].map(n => `gun/cannon_a_${n}.mp3`), vol: .85, every: 2 },
      f2: { name: '후보2 굵은 쿵 (두 발마다)', files: [1, 2, 3].map(n => `gun/cannon_c_${n}.mp3`), vol: .9, every: 2, rate: 1.1 },
      f3: { name: '후보3 회전포 고리',        loop: 'gun/cannon_loop_b.wav', vol: .9 },
      f4: { name: '후보4 기관총 낮게',        files: [1, 2, 3, 4, 5].map(n => `gun/mg_shot_${n}.mp3`), vol: .85, rate: .68, every: 1 },
    },
    impact: {
      f1: { name: '후보1 쇠 핑 + 퍽 + 탄피', metal: [1, 2, 3].map(n => `gun/ping_${n}.mp3`), ground: [1, 2].map(n => `gun/thud_${n}.mp3`), casing: [1, 2].map(n => `gun/casing_${n}.mp3`), vol: .65 },
      f2: { name: '후보2 퍽만 (조용히)', metal: [1, 2].map(n => `gun/thud_${n}.mp3`), ground: [1, 2].map(n => `gun/thud_${n}.mp3`), vol: .6 },
    },
  },
  plasmaNames: { old: '예전 (리벳총 빌림)', p1: '후보1 퓨웅 (내려가는 빔)', p2: '후보2 쀼쀼 (짧고 높게)', p3: '후보3 두웅 (묵직한 에너지)', p4: '후보4 찌잉 (떨리는 레이저)', p5: '후보5 두웅+리벳 (3번과 예전을 섞음)' },
  plasma: { vol: { p1: .42, p2: .7, p3: .4, p4: .55, p5: .32 }, mix: { rivet: .7, zing: .3, zf: [2200, 520], zt: .17 }, big: { pitch: .55, len: 1.9, vol: 1.0 } },   // [plasma] 후보별 크기(예전 리벳총과 비슷하게 맞춤) · mix = 후보5에 겹치는 리벳총 녹음 크기(사용자: '3번과 old를 섞은 느낌을 들어보고싶어') + '띠융' 강조(사용자: '띠융하는 소리가 조금 더 강조되어 섞이면 좋겠어' — zing 크기, zf 시작→끝 음 높이 Hz, zt 길이 초) · 차지 포(큰 구): 음 높이 배율·길이 배율·크기 배율
  names: { old: '예전', synth: '새 합성음' },
  spin: { file: 'gun/spin.wav', vol: .32, up: .55, down: .7, low: .35, bossRate: .7 },   // 기관총 총열 '위잉': 배속 low → 1로 up초 동안 올리고, 끝나면 down초 동안 내림 (보스는 bossRate배로 굵게)
  pitch: .06,          // 탄마다 재생 속도(음 높이) ±6%
  volVary: .15,        // 탄마다 크기 ±15%
  maxVoices: 8,        // 동시에 나는 총소리(한 발) 최대 — 넘으면 가장 오래된 것을 끊음
  minGap: .028,        // 같은 종류 총소리 사이 최소 간격(초) — 여러 로봇이 함께 쏴도 뭉개지지 않게
  maxLoops: 3,         // 연사 고리·총열 소리 동시 최대
  far: { full: 1, edge: 8, min: .18 },   // 화면 밖: 화면 끝에서 edge m 멀어질수록 작게 (최소 min배)
  casingChance: .25,   // 기관총 한 발마다 탄피 '짤랑' 확률 (impact 후보1)
};
// [elecsfx] 전기 소리 (2026-12-04 사용자 '나이트클럽 스테이지에서도 전기가 빠지지직 거리는 효과음도 제대로 구현되어야 한다', '주인공이 전기에 감전될때의 효과음도 필요하다')
// 재생 js/gunsfx.js (전기 바닥·쇠창살·전류 폭탄·여왕 철구·감전을 매 프레임 살펴서 냄 — 각 파일은 그대로), 파일 audio/sfx/elec/. 무기방 Shift+6~9, 들어 보기 Shift+0, 저장 pq_elecsfx
// 예전엔 전기 전용 소리가 없었음(맞는 타격음뿐) → 사용자 승인 전 본 게임 기본 = 최소 합성음 'synth'
export const ELEC_SFX = {
  kinds: {
    floor: { name: '전기 바닥',   modes: ['old', 'f1', 'f2', 'f3', 'f4', 'f5', 'synth'], gameDefault: 'f5', labDefault: 'f5' },   // 생길 때 '파직' + 남아 있는 동안 '지지직' 고리 + 사라질 때 '픽' (쇠창살 예고 '틱틱'도)
    bomb:  { name: '전류 폭탄',   modes: ['old', 'f1', 'f2', 'f3', 'synth'], gameDefault: 'f1', labDefault: 'f1' },   // 착지해 터질 때 '빠직'
    hero:  { name: '주인공 감전', modes: ['old', 'f1', 'f2', 'f3', 'synth'], gameDefault: 'f3', labDefault: 'f3' },   // 감전 순간 '빠지지직!' + 경직 동안 지글 고리 + 떨리는 신음 (적 감전은 작게 '파직')
    flail: { name: '여왕 전기 철구', modes: ['old', 'f1', 'f2', 'synth'],     gameDefault: 'synth', labDefault: 'synth' },   // 휘두름·던지기 '부웅-지직', 돌리기 고리, 내려찍기 전기 바닥 '콰직', 격노 배터리 과부하
  },
  sets: {
    floor: {
      f1: { name: '후보1 파직 + 젖은 전선 지지직', zap: [1, 2, 3, 4, 5].map(n => `elec/snap_${n}.mp3`), loop: 'elec/buzz_a.wav', vol: 1, loopVol: .75 },
      f2: { name: '후보2 퓨즈 빠직 + 테슬라 코일', zap: [1, 2, 3, 4].map(n => `elec/burst_${n}.mp3`), loop: 'elec/buzz_b.wav', vol: .7, loopVol: .9 },
      f3: { name: '후보3 파직 + 변압기 웅~', zap: [1, 2, 3, 4, 5].map(n => `elec/snap_${n}.mp3`), loop: 'elec/buzz_c.wav', vol: 1, loopVol: .75 },
      // [floorzap] 2026-12-04 사용자 "빠지직 하는 소리여야 할거 같은데 뿌우우우 하는 소리 같아" — 웅 고리 없이 전류 폭탄 1번 '빠직'(burst)을 끊지 않고 띄엄띄엄 겹쳐 터뜨림
      // tickDur: '지직' 한 번 길이(초) · tickVol: 크기 · tickRate: 재생 속도 범위 · crackle: 간격(초, 기본 E.crackle 대신)
      f4: { name: '후보4 빠지직 연발 (웅 소리 없음)', zap: [1, 2, 3, 4].map(n => `elec/burst_${n}.mp3`), loop: null, vol: .8, tickDur: .32, tickVol: .55, tickRate: [.9, 1.2], crackle: [.16, .42] },
      // [floorzap] 사용자 "elec_bomb_1.mp3 1번 그냥 이걸 써" + "다른 음과 너무 비슷하면 네가 약간 변조를 줘" + "나머지는 전기 빠지직이 아니라 그냥 노이즈 같아"
      //   → 전류 폭탄 1번 '빠직'(burst)만 씀. 웅·지지직 고리와 잘게 자른 '지직'은 뺌. 폭탄과 구별되게 음을 조금 높임(rate 1.12)
      //   tick = '빠지직' 연발 파일(끊지 않음, tickDur 0) · tickRate: 연발 음 높이 범위 · crackle: 연발 간격(초)
      f5: { name: '후보5 폭탄 1번 빠직만 (조금 높게, 노이즈 없음)', zap: [1, 2, 3, 4].map(n => `elec/burst_${n}.mp3`), loop: null, vol: .85, rate: 1.12, tickDur: 0, tickVol: .6, tickRate: [.95, 1.2], crackle: [.35, .7] },
    },
    bomb: {
      f1: { name: '후보1 퓨즈 터짐 빠직', zap: [1, 2, 3, 4].map(n => `elec/burst_${n}.mp3`), vol: .9 },
      f2: { name: '후보2 빠지직-지잉', zap: ['elec/zap_shock_b.mp3'], vol: .85 },
      f3: { name: '후보3 파직 + 쿵', zap: [1, 2, 3, 4, 5].map(n => `elec/snap_${n}.mp3`), vol: .9, thump: .7 },
    },
    hero: {
      f1: { name: '후보1 B급 감전 빠지지직', hit: ['elec/shock_a_hit.mp3'], loop: 'elec/shock_a_loop.wav', vol: 1, loopVol: .55 },
      f2: { name: '후보2 빠직 + 떨리는 지잉', hit: ['elec/zap_shock_b.mp3'], loop: 'elec/shock_b_loop.wav', vol: 1, loopVol: .5 },
      // [floorzap] 2026-12-04 사용자 "빠지직만 남겨" — 경직 동안 깔리던 코일 '웅' 고리(buzz_b)를 뺌. 감전 순간 '빠직' + 신음만
      f3: { name: '후보3 퓨즈 빠직 (고리 없음)', hit: [1, 2, 3, 4].map(n => `elec/burst_${n}.mp3`), loop: null, vol: 1 },
    },
    flail: {
      f1: { name: '후보1 전기 철구 부웅-지직', swing: ['elec/flail_1.mp3', 'elec/flail_2.mp3'], loop: 'elec/flail_loop.wav', slam: [1, 2, 3, 4].map(n => `elec/burst_${n}.mp3`), vol: .7, loopVol: .5 },
      f2: { name: '후보2 낮고 굵게', swing: ['elec/flail_1.mp3', 'elec/flail_2.mp3'], loop: 'elec/buzz_c.wav', slam: ['elec/zap_shock_b.mp3'], vol: .75, loopVol: .55, rate: .82 },
    },
  },
  names: { old: '예전 (전기 소리 없음)', synth: '새 합성음' },
  tremolo: 17,         // 감전 지글 고리·신음의 떨림(초당) — 몸이 덜덜 떨리는 느낌
  heroVoice: { chance: .85, rate: .94, depth: .7, vol: .9 },   // 주인공 감전 신음: Barrett '윽!'(kiai hurt)을 떨림을 걸어 (기합 목소리를 끄면 소리만)
  enemyVol: .45,       // 적·관객이 감전될 때 '파직' 크기 (주인공보다 작게)
  enemyGap: .09,       // 적 감전 '파직' 사이 최소 간격
  maxLoops: 2,         // 전기 바닥 '지지직' 고리 동시 최대 (가까운 것부터) — 여러 개 깔려도 시끄럽지 않게
  maxVoices: 5,        // 동시에 나는 전기 한 번 소리 최대
  bus: { lowpass: 9000, shelf: -3, shelfF: 4000 },   // 전기 소리 전체: 귀 아픈 4kHz 위를 조금 더 깎음 (파일은 이미 3kHz 위 -6~-9dB로 깎아 둠 — 두 번 깎으면 '지지직'이 뭉개짐)
  grateTick: [.12, .3],   // 쇠창살 예고 동안 '틱' 간격(초)
  crackle: [.07, .26],    // 전기 바닥 '지지직' 고리 위에 겹치는 '지직' 간격(초) — 가까운 고리(maxLoops개)마다
  crackleVol: .8,
};

// 골드러쉬(주인공 숄더 태클 = 대쉬 공격, 외치는 기술명 'Gold Rush!!!'): 몸 뒤로 금빛 잔상 + 금가루 (2026-12-01 사용자 요청)
export const GOLD_RUSH = {
  ghosts: 4,           // 잔상 개수
  gap: .55,            // 잔상 사이 간격(m) — 겹쳐 한 덩어리로 보이지 않게
  tint: .75,           // 금빛으로 물드는 정도 (1 = 완전히 금색)
  alpha: .7,           // 가장 가까운 잔상의 불투명도
  fade: .16,           // 뒤로 갈수록 줄어드는 불투명도
  sparks: 70,          // 초당 금가루 수
  spark: { color: [1, .82, .15], size: .07, life: .5, grav: .5 },   // 금가루 색·크기·수명(초)·떨어지는 정도
};

// 보스 등장 소개 (2026-12-01 사용자 요청: '최대한 거칠고 잔혹한 일러스트 + 보스 이름이 커다랗게'): 보스가 실제로 나타나는 순간 게임을 멈추고
// 도트 일러스트(힉스필드 GPT Image 2.6, 게임 속 보스 모습을 참고 이미지로 → 384x216·48색)가 쾅 하고 들어오며 붉게 번쩍, 이름이 크게 내리꽂힘. 아무 키로 건너뜀
export const BOSS_INTRO = {
  time: 3.2,           // 소개 화면 길이(초)
  skipAfter: .6,       // 이 시간이 지나야 키로 건너뛸 수 있음 (공격하던 키가 바로 건너뛰지 않게)
  boss:   { img: 'img/boss/boss.png?v=20261213',   tag: '모든 걸 박살 내는 철거반의 우두머리' },
  cyborg: { img: 'img/boss/cyborg.png?v=20261213', tag: '피로 달리는 폭주족의 왕' },
  butcher: { img: 'img/boss/butcher.png?v=20261213', tag: '시체 구덩이에서 인간 육포를 써는 도살장의 주인' },   // 2026-12-02 (원본 docs/art/boss/butcher_*_src.webp, 생성 generate_butcher.sh)
};

export const TRAPS = {
  // 가시 함정: height = 솟은 가시 높이(m, 사람 허리쯤), peek = 경고 때 살짝 내민 비율, riseTime = 솟구치는 시간(초)
  // hitY = 이 높이보다 낮게 떠 있으면 찔림 / shred = 가시에 걸린 시체·조각이 붉게 부서지는 정도 (frac 가루 비율, blood 피색 비율)
  spike: { cycle: 3.2, warnAt: 2.0, upAt: 2.5, dmg: 15, height: 1.0, peek: .14, riseTime: .07, hitY: .8,
           shred: { frac: .35, blood: .85, size: .13, up: 6 } },
  barrel: { radius: 2.3, dmg: 30, fuse: 1.0 },   // [fuselong] 도화선 .45 → 1.0초 (2026-12-08 사용자 "드럼통도 짧다")
  car:    { hp: 70, radius: 3.2, dmg: 42, fuse: 1.8, heroMul: .5 },   // [carblast] heroMul: 주인공·펄리수가 받는 차 폭발 피해를 이만큼 더 줄임 (2026-12-09 사용자 "자동차 폭파에 의한 데미지를 줄여줘" — 42 × HERO_BLAST .55 ≈ 23 → 약 12, 적은 그대로)   // 주차된 차 폭발 — [fuselong] 도화선 .7 → 1.8초 (2026-12-08 사용자 "오토바이와 자동차는 상대적으로 폭파 경고 시간을 넉넉하게 주는게 좋을거 같다 현재도 짧아 보인다")
  moto:   { hp: 28, radius: 2.6, dmg: 34, fuse: 1.2,   // [fuselong] 도화선 .35 → 1.2초 (사용자 "오토바이족도 오토바이 점화후 폭파까지 시간이 짧은거 같다")
            throwRadius: 3.0, throwDmg: 45 }, // 오토바이
};

// ---------------- 보너스 스테이지: 캐딜락 돌진 (bonus.js) ----------------
// 챕터 보스를 잡은 뒤 결과 화면 전에 나오는 '도파민 충전' 스테이지. 폐허 뉴욕 대로를 캐딜락으로 질주하며
// 서 있는 적·나무 상자를 들이받고(많을수록 좋음) 폭탄 드럼통은 피함(적을수록 좋음). 끝에서 도망치는 폭주족을 잡아 들이받음.
// 무기방에서 = 키로 바로 시험. 주인공은 이 스테이지에서 죽지 않음 (차가 대파되면 일찍 끝나고 보상이 적음)
export const BONUS_ROAD = {
  enabled: true,           // false면 보너스 스테이지 없음
  chapters: [2],           // 이 챕터를 시작할 때 첫 스테이지 전에 나옴 (첫 보스를 넘기고 두 번째 회차 시작 = 2). 더 넣으려면 [2, 4] 처럼
  length: 500,             // 출발점 → 결승선 거리(m). 기본 속도로 약 50초, 계속 가속하면 약 32초
  period: 140,             // 배경(건물·도로)은 이 길이마다 반복해서 그림 (긴 코스를 일반 스테이지만큼 가볍게. 4와 7의 배수로)
  start: 6,                // 차가 출발하는 x
  // 속도(m/s): 기본 / D 가속 / A 감속(후진 없음), 가속·감속도(m/s²), W/S 차선 이동 속도, 핸들 반응(클수록 즉각)
  speed: { base: 10, boost: 16.5, brake: 5, accel: 6, decel: 11, steer: 5.2, steerResp: 9 },
  // 차: 체력(드럼통 5번이면 대파 — 처음 3은 너무 어려웠음), 판정 길이·폭(m), 이 속도 이상이면 깔아뭉갬(그 아래는 옆으로 밀어냄), 차 중심이 다닐 수 있는 깊이(z)
  car: { hp: 5, len: 5.8, wid: 2.1, flattenMin: 3.5, z: [-2.1, 3.6] },
  // 앞 범퍼의 회전 톱날 2개 (2026-12-01): 앞에 서 있는 적은 깔리는 대신 톱날에 갈려 나감 (피가 위·앞으로 뿜고 불꽃, 톱날이 점점 피범벅)
  saw: { on: true, x: 3.4, y: .7, z: [.82, -.82], reach: 1.1, spin: 16, spinPerV: 1.6, scrapBonus: 1, label: '톱날로 갈아버림', bloodUp: 14, sparks: 10 },
  bruteSpeed: 13,          // 철거 덩치는 이 속도 이상으로 들이받아야 깔아뭉갬 (느리면 튕겨 날아가고 차가 느려짐 → 가속할 이유)
  bruteBump: .55,          // 느리게 덩치를 들이받으면 남는 속도 비율
  barrelSlow: .45,         // 드럼통에 부딪히면 남는 속도 비율
  // 부품(정비소 '고물 수집가'·난이도 배율 적용): 깔아뭉갬 / 덩치 / 상자 / 폭주족 / 완주, 드럼통은 감점(이번 보너스에서 번 만큼까지만)
  scrap: { kill: 1, brute: 3, crate: 2, biker: 12, finish: 5, barrel: -3 },
  streakTime: 1.6,         // 이 시간(초) 안에 연달아 치면 '연속' 수가 올라감 (작은 글씨 정보만)
  camLead: 3.4,            // 카메라가 차보다 앞을 보는 거리(m). 가속할수록 조금 더 앞을 봄 (카메라 각도·높이·거리는 그대로)
  spawn: { from: 30, gap: [12, 19], ahead: 2.5 },   // 장애물 배치 시작 x, 묶음 사이 간격(m), 화면 오른쪽 끝에서 이만큼 앞에서 나타남
  lanes: [-1.55, .75, 3.05],                         // 배치용 차선 3줄(z): 드럼통이 한 줄을 막아도 옆 줄로 지나갈 수 있는 간격
  // 묶음 종류 가중치: 적 무리 / 상자 줄 / 드럼통 지그재그 / 길막 일렬(가운데 드럼통) / 길 건너는 적 / 덩치+부하 / 섞어찌개(상자·드럼통·적이 줄마다)
  patterns: { cluster: 3, crates: 2, slalom: 1.6, wall: 1.2, crossers: 1.4, brute: 1, gauntlet: 1.6 },
  enemyMix: { grunt: 6, thrower: 2, charger: 1, shield: .6 },   // 길에 서 있는 적 종류 비율
  panic: { chance: .35, dist: 9, speed: 3.6 },        // 차가 다가오면 도망치는 적 비율, 반응 거리(m), 도망 속도
  cross: { dist: 13, speed: 4.2 },                    // 길 건너는 적: 차가 이 거리 안에 오면 반대편으로 뛰기 시작
  // 결승 직전 폭주족: 결승선 at m 전에 차 앞 gap m에 나타나 speed로 도망 (기본 속도보다 빠르고 가속보다 느림 → 가속해야 잡음)
  // weave 차선 흔들기 폭, endT 잡은 뒤 결과까지(초), slow 들이받는 순간 슬로우 모션 [시간(실제 초), 배율], bike 오토바이가 날아가는 속도 배율·높이
  biker: { at: 150, gap: 13, speed: 13.2, weave: 1.1, endT: 2.4, slow: [2.2, .2], bike: [1.25, 9] },
  endDelay: 1.6,           // 결승선 통과(폭주족 놓침) 후 결과까지(초)
  wreckDelay: 2.6,         // 차가 대파된 뒤 결과까지(초)
  // 치인 몸: 부위가 차 속도의 몇 배로 날아가는지 [최소, 최대], 위로 튀는 속도, 옆으로 흩어짐(주로 건물 쪽), 피 덩어리 수, 바닥 핏자국 수, 바퀴가 핏자국을 남기는 시간(초), 차 앞부분에 묻는 피(한 번에, 최대)
  gore: { gibSpeed: [.9, 1.6], up: [2.5, 6.5], side: 2.2, bleed: 3, roadSplats: 6, trackTime: 1.4, carBlood: [.07, .7] },
  stainWindow: 90,         // 핏자국 맵 창 너비(m): 긴 코스에서는 이 폭만 만들어 차를 따라 앞으로 밂 (그래픽카드 3D 텍스처 크기 제한)
};

// [bikeclimb] 보너스 스테이지 '대공동으로' — 챕터 6(대공동) 시작 전, 샷건을 든 주인공이 오토바이로 무너진 고가도로 오르막을 끝까지 올라 높은 지대의 대공동 구멍으로 뛰어듦
//  2026-12-06 사용자: "마지막 챕터 앞에도 미니게임이 하나 필요해" · "오토바이 질주이지만 캐딜락과는 다르게" · "주인공은 샷건을 들고 오토바이를 타고 있어" · "그 샷건은 이번 보너스 스테이지에서는 무한으로 쏠수 있어"
//   · "기본적으로 계속 오르막을 올라가야해" · "대공동이 높은 지대에 있는 구멍이기 때문에" · "방해하는 폭주족들이 나타나고 … 샷건으로 쏴버릴수 있어 그리고 위에서 아래로 드럼통도 계속 내려와"
//   · "실제로 데미지를 입는건 굴러오는 빨간 드럼통때문이고 폭주족은 보너스 점수를 얻는 요소야" · "오토바이는 점프도 가능해" · "던지기 버튼을 누르면 도발 같은걸" · "오토바이를 뒤에서 보는뷰" · "좌우로 피하면서 슈팅게임 같은 감각"
//  조작(뒤 시점): A/D(←/→) 좌우 피하기 · W 가속 · S 감속 · J 샷건(무한) · K 점프 · L 도발. 코드 bike_climb.js
export const BIKE_CLIMB = {
  enabled: true,
  chapters: [6],           // 이 챕터를 시작할 때 첫 스테이지 전에 나옴 (6 = 대공동)
  length: 430,             // 출발점 → 대공동 구멍 가장자리까지(m)
  period: 0,
  start: 4,                // 오토바이가 출발하는 x
  rise: 42,                // 다 오르면 높이(m)
  flat0: 12,               // 출발 평지(m) — 이 뒤로 오르막이 서서히 시작
  top: 34,                 // 꼭대기 평지(m) — 그 끝이 대공동 구멍
  grade: { min: .05, max: .16, wave: 64 },   // 오르막 기울기가 이 사이를 오르내림 (wave m 주기) — 전체 높이는 rise에 맞춰 늘이고 줄임
  hole: { show: false, dive: true, diveVy: 6, diveG: .8, diveRate: .9, cam: { back: 5.5, up: 6, ahead: 8, down: 12 }, diveEndT: 2.6, diveFadeDelay: 1.9, w: 26, depth: 60, launch: 11, lift: .3, endT: 1.3, at: 1.5, fade: .75, fadeDelay: .3 },   // 구멍: 길이(m) · 깊이 · 튀어 오르는 속도 · 뛰어오른 뒤 결과까지(초) · 꼭대기 평지 시작에서 몇 m 지나 뛰어오를지 · 까맣게 어두워지는 시간·시작 지연(초) · show: 구멍·고원 모양을 그릴지(꺼 둠) · lift: 튀어 오른 뒤 중력 배수(작을수록 하늘로 길게) — 사용자 "박스안이 보여지기전에 끝내는게 나을거 같아": 구멍 안이 보이기 전에 꼭대기 고개에서 하늘로 튀어 오르며 암전
  // [bikedive] 꼭대기 싱크홀·대공동 (bike_hole.js — 사용자 "대공동에 뛰어드는 모습을 보여주되 개선해서 보여주자", 컨셉 docs/art/bikeclimb/dive_*_r1.webp "컨셉아트는 매우좋다")
  //  r 둘레 반지름(m) · rough 울퉁불퉁 정도 · depth 깊이 · ceil 처마 두께(이 아래부터 넓어짐) · widen 넓어지는 배율 · band 벽 띠 높이(위/아래) · wallN 둘레 칸 수 · jag 칸마다 들쭉날쭉(m)
  //  view 구멍 중심 몇 m 앞부터 그림 · goldFrom/goldMax 바닥에서 몇 m까지 금빛을 받는지·최대 · goldLight 금빛 색 · glowK 빛나는 것 밝기
  //  ground 둘레 땅 칸·좌우 폭 · towers 매달린 마천루 수·길이·폭·첨탑 / 바닥 빌딩 수·높이 · floorCell 바닥 칸 · river 금 강 반폭 · hoard 보물 더미 [x, z 중심에서, 반지름, 높이]
  //  bridges 끊어진 고가도로 · falls 빗물 폭포 (수·길이·폭·색 위/아래·투명도·물보라 수·속도) · torn 끊어진 도로 끝 (튀어나옴 m·철근 확률·길이) · mist 층층 안개 · sparks 금빛 불티
  pit: { r: 92, rough: .2, depth: 160, ceil: 16, widen: .4, band: [3, 7], wallN: 170, jag: 2.5, lump: 9, view: 300,
    goldFrom: 50, goldMax: .38, goldLight: [.62, .4, .14], glowK: 1.05,
    ground: { cell: 4, half: 150 },
    towers: { hang: 26, len: [26, 56], w: [9, 15], taper: .84, spire: 8, floor: 60, floorH: [16, 60] },
    floorCell: 4, river: 4, hoard: [18, -6, 22, 7],
    bridges: { n: 5, y: [40, 100], len: [30, 60] },
    falls: { n: 18, len: [60, 140], w: [1.4, 3.2], col: [0x9aa0a8, 0x5a6068], alpha: .42, drops: 10, speed: 22 },
    torn: { ext: 2.6, rebar: .35, rebarLen: 1.2 },
    mist: { n: 220, y: [30, 150], size: [12, 26], alpha: .09, col: [.5, .5, .52], gold: [.9, .66, .3] },
    sparks: { n: 160, rise: .06, h: 90 },
    // [bikedrop] 뛰어들 때 같이 떨어지는 잔해 (사용자 "떨어지는 동안 상판 조각과 돌이 같이 떨어지는 연출") — n 처음 개수(그중 slabs개는 상판 조각) · 시작 자리: 오토바이 앞 ahead m·위 up m·좌우 side m(가까운/먼 — 카메라와 오토바이 사이는 비움)
    //  vy 처음 위아래 속도 · g 중력 배수(오토바이 대비, 1보다 작으면 천천히 떨어져 화면에 오래 머묾) · spin 도는 빠르기 · slab 상판 크기 [폭, 두께, 깊이] · rock 돌 크기(작은/큰) · trickle 이어서 위에서 떨어지는 돌(초당)·시간 · tone 밝기
    drop: { n: 18, slabs: 6, ahead: [3, 16], up: [-7, 1], side: [3, 10], vy: [2, 7], g: [.85, 1.05], spin: 5, slab: [1.8, .45, 1.2], rock: [.35, .8], trickle: 7, trickleT: 2.2, tone: .95 },
    dofTilt: .3,   // [dofwide] 내려다보는 정도(0~1)가 이보다 크면 원경 흐림 켬 (그래픽 V2)
    tilt: { from: 45, down: 9, up: 2.5 },   // 구멍 몇 m 앞부터 카메라가 내려다봄 · 바라보는 점 낮춤 · 눈 높임 (끊어진 도로 끝 너머 허공이 보이게)
    fog: { from: 120, pre: .5, col: [.42, .35, .27], near: 40, far: 230 },   // 구멍 몇 m 앞부터 · 뛰어들기 전 비율 · 금빛 안개 색 · 안개 시작/끝(m)
    col: { asphalt: [0x3c3a38, 0x42403d, 0x383634], crack: 0x262422, dirt: 0x5a4a3a, clay: 0x6a523c, rubble: 0x5e564c, conc: 0x7a746c, rock: [0x4a4038, 0x3e362e, 0x2e2822], rust: 0x6a4630,
      pipe: 0x5a5852, goldVein: 0x8a6a2e, tower: [0x6e5a4c, 0x5e4c40, 0x7a6a5a, 0x646058], win: 0x26221e, winLit: 0xc89a48, molten: [0xffc040, 0xffa020], coin: [0xe8b440, 0xb8862a] } },
  deck: { z: [-3.7, 5.2], rail: .4, railH: .85, slab: 1.3 },   // 고가도로 상판 폭(z) · 가드레일 두께·높이 · 상판 두께
  speed: { base: 10, boost: 14.5, brake: 5.5, accel: 6, decel: 9, steer: 7.5, steerResp: 11 },   // m/s: 기본 / W 가속 / S 감속 · 가속도 · A/D 좌우 속도 · 반응
  bike: { hp: 8, len: 1.6, wid: .6, z: [-3.0, 4.5] },   // 오토바이 체력(드럼통 몇 번) · 판정 길이·폭 · 좌우로 갈 수 있는 범위(z)   // [bikeeasy] 사용자 "어디까지나 보너스 스테이지 이기 때문에 너무 엄격한 난이도는 필요없어" — 체력 5→8, 부딪힘 판정 작게, 드럼통 덜 나옴
  hop: { vy: 10.5, g: 27, clear: .4, bounce: .42, bounceMin: 2.2 },     // 점프: 처음 위로 속도 · 중력 · 이 높이보다 높으면 드럼통이 밑으로 지나감 · 땅에 닿으면 떨어지던 속도의 이만큼으로 다시 튐(통통) · 이보다 느리면 그만 튐 — 사용자 "오토바이 점프가 너무 낮아" "통통 튀는 느낌으로 바꾸고 길밖으로는 못나가게" "드럼통을 점프해서 피할수도 있었으면해"
  cam: { back: 11, up: 5.0, ahead: 17, lookUp: .6, follow: .5, resp: 5, dive: 22 },   // 뒤 시점 카메라: 오토바이 뒤 거리·위 높이 · 앞 바라보는 점 거리·높이 · 좌우를 따라가는 정도 · 반응 · 구멍으로 뛰어들 때 내려다보는 깊이(m)
  gun: { cd: .42, range: 15, near: .4, w0: .8, w1: 2.4, max: 3, recoil: .16, mag: 5, reload: 1.5 },   // 샷건(탄은 무한): 연사 간격(초) · 사거리 · 가까운 끝 · 산탄 폭(가까이·멀리, 좌우 m) · 한 발에 쓰러뜨리는 최대 수 · 반동 자세(초) · [bikereload] 한 번에 쏘는 발 수 · 다 쏘면 재장전 시간(초) (사용자 "샷건도 재장전 시간이 있게해 줘" "계속 연발로 나가니깐 너무 지나치게 쉬워")
  taunt: { cd: 3.2, dur: 1.0, r: 36, angry: 5, call: 2 },   // 도발(L): 다시 쓰는 간격 · 자세 시간 · 이 거리 안 폭주족이 화나서 바로 앞으로 몰려옴(초) · 뒤에서 더 부름
  bikers: { every: [1.0, 2.2], max: 6, behind: .55, slot: [5, 13], life: [6, 10], weave: 1.3, scrap: 4, streakTime: 2.4, label: '폭주족 날려버림' },   // 폭주족(때리지 않음 — 보너스 점수): 나오는 간격 · 동시 최대 · 뒤에서 추월해 오는 비율 · 앞자리(m) · 머무는 시간(그 뒤 달아남) · 좌우 흔들기 · 골드
  drums: { every: [1.3, 2.3], speed: [4.5, 7], r: .42, ahead: 58, max: 6, pair: .18, slow: .5, scrapShot: 1, scrapChain: 3, bounce: .45, bounceVy: [2.5, 4.5],
    hopper: { p: .4, vy: [9.5, 12], speed: [4, 6], tumble: 7, dust: 8 } },   // [bikehop] 통통 높이 튀며 오는 드럼통(사용자 "통통 높이 튀면서 다가오는 것도 있어야 피하는 맛도" → "더 팍팍 튀게 해줘. 이건 논리적으로 말이 되는거보다 보기에 즐거워야해"): 비율 · 땅에 닿을 때마다 튀어 오르는 빠르기(최고 약 2.2~3.6 m — 높이 떴을 때 밑으로 빠져나가거나 낮을 때 점프로 넘음) · 굴러오는 빠르기 · 공중에서 공중제비 도는 빠르기(rad/s) · 닿을 때 흙먼지 수 / bounceVy 보통 드럼통이 가끔 튀는 빠르기   // 굴러 내려오는 빨간 드럼통(유일한 피해): 간격 · 굴러오는 빠르기 · 반지름 · 이만큼 앞에서 나타남 · 동시 최대 · 두 줄 동시 비율 · 맞으면 남는 속도 · 쏴서 터뜨림 골드 · 폭주족 휘말림 골드 · 통통 튀는 비율
  // [bikerain] 꼭대기에 가까워지면 비 (사용자 "대공동으로 뛰얼 무렵에 비가오고 있게 해줘. 그래야 챕터 6과 연동이 될거야") — 대공동 비 장치(cavern_weather.js)를 빌려 씀
  //  from/full: 꼭대기 평지 시작(top0)에서 몇 m 앞부터 내리기 시작해 몇 m 앞에서 가장 셈 · mood: 가장 셀 때 하늘·안개·빛 (흙빛 → 잿빛 비구름)
  rain: { from: 400, full: 110, mood: { sky: [.34, .37, .44], fog: [.33, .35, .4], light: { sky: [.34, .36, .42], ground: [.2, .19, .18], sun: [.46, .42, .4] } } },
  // [bikescene] 장면 꾸미기 (bike_scene.js — 사용자 "전반적으로 이번 미니게임의 비쥬얼이 인상적이지 않아" "복셀아트로 구름을 표현해서 넣어줘", 컨셉 docs/art/bikeclimb/)
  scene: {
    //  clouds: cell 큐브 크기(m) · chunk 토막 길이 · x 시작/꼭대기 뒤 끝 · z 좌우 범위 · above 길 위 높이(시작/꼭대기) · lowFrom 꼭대기 몇 m 앞부터 낮아짐
    //   · cover 구름 덮인 정도(시작/꼭대기), coverX 그 사이 x · depth 가장 두꺼운 두께(m) · laneGap/laneThin 길 바로 위 얇게 · farLift 먼 구름 더 높이 · view 앞으로 그리는 거리 · col 아래/중간/위 색
    clouds: { cell: 2.4, chunk: 48, x: [-30, 160], z: [-120, 120], above: [26, 15], lowFrom: 160, cover: [.5, .7], coverX: [40, 380], depth: 30, laneGap: 6, laneThin: .6, farLift: 10, bottomSteps: 6, view: 240,
      col: { under: 0x3a3c44, mid: 0x6c6e78, top: 0xb4b6be }, alpha: .86 },   // 색은 빛 계산 없이 그대로 (번개 때만 밝아짐)
    //  puffs: 떠 있는 구름 덩어리 — cell 큐브(m) · x 범위(시작/꼭대기 뒤) · every 간격(m) · z 길에서 좌우 거리 · y 길 위 높이 · size 덩어리 크기(m) · overhead 길 위에도 하나 둘 확률 · overUp 길 위 것은 더 높이
    puffs: { cell: 2, x: [10, 140], every: [14, 26], z: [18, 80], y: [8, 30], size: [16, 34], overhead: .5, overUp: 16 },
    //  mist: [알파 안개] 사용자 "구름에 알파포그를 좀 적용시켜" "건물 덩어리 처럼 보인다" — 구름 덩어리마다 옅은 큐브 perBlob개 · 천장 아래 안개 비율 ceil · 투명도 · 색(빛 계산 없음)
    mist: { perBlob: 4, ceil: .3, alpha: .11, col: [.5, .52, .58] },
    //  fires: 불타는 건물 수 · 확률 · 불꽃 큐브 수·높이·크기·오르는 빠르기 · 연기 큐브 수·높이·오르는 빠르기·바람·투명도
    fires: { max: 30, chance: .45, flames: 12, h: 3.4, size: .9, rise: .9, smoke: 14, smokeH: 22, smokeRise: .07, wind: .35, smokeAlpha: .5 },
    //  road: 처박힌 차 시작·간격(m)·뒤집힌 비율 · 가로등 시작·간격·불빛 색(1보다 크면 빛남)
    road: { carFrom: 40, carEvery: [26, 48], flip: .3, lampFrom: 18, lampEvery: 24, lampCol: [1.9, 1.45, .75] },
    //  glow: 꼭대기 너머 대공동의 금빛
    glow: { from: 120, sky: [.62, .5, .3], k: .14 },   //  하늘·안개를 꼭대기 from m 앞부터 금빛(sky)으로 k만큼 물들임
    //  landmarks: 기울어진 마천루(x, z, 폭, 높이, 기울기, 색) · 끊어진 현수교(x, z, 길이, 탑 높이, 상판 높이, 끊긴 구간, 색)
    landmarks: {
      leaning: [{ x: 120, z: -62, w: 9, h: 64, lean: .14, col: 0x6a5e52 }, { x: 300, z: 58, w: 8, h: 70, lean: -.1, col: 0x5e5650 }, { x: 372, z: -58, w: 10, h: 78, lean: .2, col: 0x625850 }],
      bridges: [{ x: 160, z: 66, len: 130, h: 46, deck: 26, gap: [.42, .58], col: 0x5a524a }, { x: 330, z: -74, len: 110, h: 52, deck: 34, gap: [.5, .66], col: 0x56504a }],
    },
  },
  scrap: { finish: 8 },    // 끝까지 올라 뛰어듦 골드
  wreckDelay: 2.6,         // 오토바이가 부서진 뒤 결과까지(초)
  stainWindow: 90, stainH: 9,   // 핏자국 맵 창 너비·높이(m) — 오르막이라 높게
};
export const BIKE_BIOME = { name: '무너진 고가도로', sky: [0.62, 0.5, 0.42], fog: [0.6, 0.48, 0.4], fogNear: 50, fogFar: 210, far: 340,   // [bikescene] 먼 구름·도시가 보이게 안개를 멀리 · 그리는 거리 hfog: [0.3, 2.4],
  light: { sky: [.46, .42, .42], ground: [.3, .23, .17], sun: [.86, .6, .38] }, blood: { k: 1.1, floor: 1.15 },
  particles: { kind: 'dust', n: 50, size: .035, color: [.52, .47, .42], speed: .3, alpha: .4 } };

// ---------------- 바이옴 ----------------
// 블록 색만 바꿔도 분위기가 크게 달라지는지 검증하기 위한 3종
// ---------------- 바이옴 배경 꾸미기 (biomes.js / obstacles.js) ----------------
// slab: 콘크리트 판 이음 간격(m, 0이면 이음 없음 = 아스팔트), joint/crack: 이음·균열 색, cracks: 균열 양(길이 1m당), crackGrass: 균열 틈 풀 비율, lane: 바랜 차선(없으면 null)
// patch: 길 위 얼룩(흙·모래·눈) 색, patchF: 얼룩 크기(작을수록 큰 덩어리), patchT: 얼룩 문턱(낮을수록 많이), edgeBoost: 길가에서 더 많이
// patch2: 두 번째 얼룩(이끼·진창·물웅덩이), fog: 안개막 [z, [[바닥 y, 높이, 불투명도]...]]
export const BIOME_ENV = {
  plains: { slab: 0, cracks: .6, crackGrass: .28, joint: 0x3a3834, crack: 0x302e2b, lane: 0x8a877e, patch: [0x66604c, 0x6a6650, 0x625c48], patchF: .5, patchT: .74, edgeBoost: .35, patch2: [0x585650, 0x5a5a4c], patch2T: .8,
    fog: [[-30, [[0, 10, .3], [10, 8, .16]]], [-20, [[0, 6, .26], [6, 6, .12]]], [-12, [[0, 3, .18], [3, 5, .08]]], [-5.4, [[0, 1.2, .14], [1.2, 2.5, .07]]]] },
  desert: { slab: 4, cracks: .35, joint: 0x6a665e, crack: 0x5a564e, lane: null, patch: [0xb09a74, 0xa48e6a, 0xb8a27e], patchF: .3, patchT: .82, edgeBoost: .6, patch2: [0x7e7b74, 0x787570], patch2T: .8,
    fog: [[-30, [[0, 12, .42], [12, 10, .22]]], [-20, [[0, 8, .34], [8, 6, .16]]], [-12, [[0, 4, .24], [4, 5, .1]]], [-5.4, [[0, 1.4, .18], [1.4, 3, .09]]]] },
  snow: { slab: 3, cracks: .3, joint: 0x45433f, crack: 0x3a3836, lane: 0x7a6e46, patch: [0xa4a9ac, 0xacb1b4, 0xb4b9bc], patchF: .45, patchT: .8, edgeBoost: .55, patch2: [0x4e5052, 0x55575a], patch2T: .74,
    waterY: -0.7,
    fog: [[-34, [[0, 10, .26], [10, 8, .12]]], [-22, [[-1, 7, .12], [6, 6, .06]]], [-12, [[-1, 4, .06], [3, 5, .03]]], [-5.4, [[0, 1.3, .05], [1.3, 2.6, .03]]]] },   // [harbor] 안개막 옅게 (만이 또렷하게)
};
// [harbor] 얼어붙은 항구의 탁 트인 만 (기준: docs/art/ref_frozen_harbor_start.webp, 2026-12-03 기획 "얼어붙은 항구 시작지점을 이렇게 고쳐라" · "스테이지 중반에도 이렇게 확트인 풍경을")
// 길 뒤를 막는 창고·컨테이너 대신 얼음 뜬 바다가 탁 트임: 양옆 눈 덮인 부두(건물·가로등·크레인), 한쪽 부두에 쇄빙선, 멀리 작은 화물선, 그 뒤 눈 덮인 산.
// start: 시작 지점 만 (x 범위 고정), mid: 스테이지 중반 만 (at = 스테이지 길이 비율 중심, w = 폭 m). 둘 사이는 예전처럼 창고·컨테이너가 이어져 다시 트일 때 '확 열리는' 느낌
// pierA/pierB: 왼쪽 부두 끝 / 오른쪽 부두 시작 x (start는 절대값, mid는 만 가장자리에서 안쪽으로 m), depthA/depthB: 왼·오른 부두가 뻗는 깊이(z), ship: 쇄빙선을 댄 쪽(-1 왼쪽 부두, 1 오른쪽)
// clearSeg: 이 범위(만 x 범위에서 양끝 margin m 안쪽)와 겹치는 전투 구간은 '좁은 골목'(뒤를 막는 2m 컨테이너 벽)을 뽑지 않음 — 시야를 막지 않게
export const HARBOR = {
  start: { x0: -14, x1: 22, pierA: 1, pierB: 17, depthA: -22, depthB: -30, ship: -1 },
  mid:   { at: .5, w: 28, pierA: 5, pierB: 5, depthA: -30, depthB: -21, ship: 1 },
  clearMargin: 4,
  hillZ: -36, hillRamp: 5,          // 만 안쪽 먼 산이 시작하는 깊이(z) / 다른 구획(z -27)과 이어지는 경사 폭(m)
  water: 0x2e4852,                  // 바닷물 (어두운 청회색 — 예전 0x263234는 거의 검정)
  waterDark: 0x253d47, waterLight: 0x3c5862, iceLine: 0x8aa2aa,   // 만 안 물빛 얼룩(짙은 물길·살얼음) / 살얼음 금
  floeTop: [0xdce1e3, 0xd4dadc, 0xccd3d6], floeSide: [0x8aa4ac, 0x7e98a2],   // 떠다니는 얼음: 눈 덮인 윗면 / 푸르스름한 얼음 옆면
  floes: 34,                        // 만 하나에 띄우는 큰 얼음판 수 (작은 조각은 따로)
  shipAngle: [.7071, .7071], shipBowZ: -9.4, shipGap: 2,   // 쇄빙선 뱃머리 방향(만 가운데 쪽 x, 카메라 쪽 z — 45° 비스듬히: 복셀 계단이 고르게) / 뱃머리 끝 z / 고물과 부두 사이 틈(m, 배가 부두 너머로 겹치지 않게)
  shipHull: 0x3a3e44, shipRed: 0x7a3630, shipWhite: 0xc2c4c0,       // 쇄빙선: 회색 선체 · 물에 닿는 붉은 띠(채도 낮게) · 흰 선교
  house: [0x6a7074, 0x7a6c60, 0x5e676c, 0x857a6e, 0x6e5e52],          // 부두 건물 벽 (흙빛·잿빛)
};
// 장애물(높이 맵 벽·잔해·바리케이드) / 항구 낭떠러지 아래 바닷물
export const OBSTACLE = { water: 0x2a3436, waterY: -2.2 };

export const BIOMES = {
  city: {
    puddles: { per10m: 1.6, size: [.45, 1.5], tint: [.06, .065, .075], rim: [.1, .095, .09], alpha: .45, ripple: 1, refl: .12 },   // 얕은 물웅덩이: 어두운 빗물 (10m당 개수·크기 범위·색·투명도·물결·하늘 반사). 근처 캐릭터가 비쳐 보임 (고품질 화면)
    blood: { k: 1.1, floor: 1.15 },   // 어두운 바닥이라 피를 조금 더 밝게 (RENDER.blood 배율)
    // 폐허가 된 뉴욕 거리 (docs/art/target_ingame.webp): 바랜 벽돌, 먼지 낀 흙빛 하늘, 짙은 먼지 안개
    name: '폐허 뉴욕 거리', sky: [0.66, 0.56, 0.47], fog: [0.6, 0.51, 0.43], city: true, nyc: true,
    fogNear: 16, fogFar: 62, hfog: [0.55, 3.2],    // 거리 안개(시작·끝 m), 바닥 먼지 안개(세기·높이 m)
    light: { sky: [.44, .42, .44], ground: [.3, .23, .17], sun: [.82, .6, .4] },   // 먼지 낀 늦은 오후: 따뜻하고 낮은 해
    grass: 0x857c70, dirt: 0x5e5650, lane: 0x3e3a37, stone: 0x5a5450,
    wall: 0x7a4434, wall2: 0x5a3428, glass: 0x1e242a, wood: 0x5a4030, leaves: 0x4a5a38, flora: 'none',
    trim: 0x4a4440, far: 0x6e625a, rail: 0x4a463c, build: [0x7a4434, 0x6a3a2c, 0x8a5038, 0x5e4a3e, 0x7e5c46], edge: 0x3a3634,
    particles: { kind: 'dust', n: 70, size: .035, color: [.52, .47, .42], speed: .3, alpha: .45 },   // 떠다니는 먼지 (kind: dust / sand / snow)
  },
  plains: {
    puddles: { per10m: 1.3, size: [.5, 1.7], tint: [.1, .085, .06], rim: [.14, .12, .09], alpha: .5, ripple: .8, refl: .1 },   // 흙탕물
    blood: { k: 1.06, floor: 1.1 },   // 어두운 바닥이라 피를 조금 더 밝게 (RENDER.blood 배율)
    // 폐허 초원 (docs/art/ref/biome_plains.webp): 흐린 잿빛 하늘, 마른 카키 풀, 회색 콘크리트 폐허, 녹슨 철망
    name: '폐허 초원', sky: [0.62, 0.61, 0.58], fog: [0.6, 0.59, 0.55],
    fogNear: 18, fogFar: 66, hfog: [0.45, 2.6],
    light: { sky: [.46, .47, .48], ground: [.28, .26, .21], sun: [.62, .56, .46] },   // 흐린 낮: 해가 약하고 그늘이 부드러움
    grass: 0x86805e, dirt: 0x5e5040, lane: 0x5e5c58, stone: 0x5e5a54, edge: 0x5a5650, hillSide: 0x766c4e,
    wall: 0x7e7a74, wall2: 0x5e5a54, glass: 0x1e2024, wood: 0x4e4034, leaves: 0x5e6040, flora: 'none',
    particles: { kind: 'dust', n: 50, size: .026, color: [.56, .53, .46], speed: .3, alpha: .35 },
    // [biomevis] 2026-12-03 비주얼 개선 (biomes.js): 언덕 표면 무늬·짧은 풀잎, 누런 마른 풀(짚빛), 길 위 잔해
    vis: {
      hill: { straw: [0xa4966a, 0x9c8c5e, 0xae9e70, 0x93865a], strawT: .56, dirt: 0x6a5a44, dirtT: .3, jit: .1,   // 언덕 칸 색: 짚빛 얼룩(노이즈 > strawT) · 흙 자리(< dirtT) · 칸마다 밝기 흔들림
              blades: .3, bladeZ: -24, bladeH: [.18, .5], sideMix: .35 },   // 풀잎 기둥: 칸당 확률 · 이보다 가까운(z) 언덕만 · 높이 범위(m) · 계단 옆면을 윗면 색 쪽으로 섞는 비율(줄무늬 완화)
      straw: [0xa8986a, 0x9e8e60, 0xb2a274, 0x928458, 0xbaa87a],   // 누런 마른 풀잎 (참고 그림의 키 큰 마른 풀 — 채도 낮게)
      strawMix: .5,                                                // 길가·언덕 풀 무더기 중 짚빛 비율
      fieldStraw: 4,                                               // 빈 터(철망 뒤) 구획마다 더 심는 키 큰 짚빛 풀 무더기 수
      litter: { per10m: 9, z: [-4.2, 4.6], longZ: [-3.4, 4.5], kinds: ['concrete', 'concrete', 'brick', 'rebar'], brick: [0x7a5444, 0x6e4a3c, 0x845e4a] },   // 길 위 자잘한 잔해: 10m당 개수 · z 범위 · 길쭉한 조각(철근·판자·함석)이 못 들어가는 z 범위 · 종류
    },
  },
  desert: {
    puddles: { per10m: .35, size: [.35, 1.0], tint: [.04, .035, .04], alpha: .6, ripple: .25, refl: .25 },   // 드물게 기름 웅덩이 (번들번들)
    // 모래 공업지대 (docs/art/ref/biome_desert.webp): 황토빛 모래 안개, 녹슨 골함석 창고, 굴뚝·크레인
    name: '모래 공업지대', sky: [0.74, 0.62, 0.5], fog: [0.72, 0.6, 0.47],
    fogNear: 14, fogFar: 56, hfog: [0.6, 3.4],
    light: { sky: [.5, .46, .42], ground: [.34, .28, .21], sun: [.8, .64, .46] },     // 먼지 낀 강한 해
    grass: 0xa8946e, dirt: 0x8a7656, lane: 0x8a8780, stone: 0x6e6252, edge: 0x6e685e, hillSide: 0x9a845e,
    wall: 0x8a7e6e, wall2: 0x6a5e50, glass: 0x1e1c1a, wood: 0x5a4a3a, leaves: 0x6a6a46, flora: 'none',
    heroLight: .5,                                  // 주인공 따라다니는 빛 (밝은 바닥이 하얗게 날아가지 않게)
    particles: { kind: 'sand', n: 110, size: .028, color: [.66, .54, .38], speed: 1.6, alpha: .45 },
    // [biomevis] 2026-12-03 비주얼 개선 (biomes.js): 바람 물결 언덕, 쌓인 모래 더미, 마른 덤불, 바퀴 자국, 앞 가장자리 관·경고 블록, 잔해
    vis: {
      hill: { ripF: 1.4, ripLight: 1.06, ripDark: .9, jit: .06 },        // 언덕 모래 물결: 빈도 · 마루 밝기 · 골 밝기
      drift: { top: [0xb4a07a, 0xac9870, 0xbaa680], ripF: 1.1, w: [1.2, 3.2], d: [.5, 1.0], h: [.2, .45], hFront: .3 },   // 길 가장자리 모래 더미: 색 · 물결 · 폭·깊이·높이(m), 앞쪽은 낮게(캐릭터 발을 가리지 않게)
      fenceDrifts: 3,                                                    // 철망 밑 모래 더미 (구획마다)
      scrub: [0x9a8a62, 0x8a7e58, 0xa69468, 0x7e7452], scrubP: .3,       // 마른 덤불 색 · 모래 더미에 덤불이 박힐 확률
      tracks: { per10m: .5, len: [8, 20], gauge: 1.7, w: .26, tread: 4, keep: .9, col: [0x857458, 0x7c6c50] },   // 바퀴 자국: 10m당 줄 수 · 길이 · 두 바퀴 간격 · 바퀴 폭 · 무늬 마디 · 남는 비율 · 색(눌린 모래)
      frontPipe: .25, frontBlock: .5, pipe: 0x7a6a52, hazard: [0x8e8048, 0x34302a],   // 앞 가장자리: 관(누적 확률) · 경고 블록 · 관 색 · 바랜 노랑/검정
      litter: { per10m: 7, z: [-4.2, 4.6], longZ: [-3.4, 4.5], kinds: ['sheet', 'concrete', 'concrete', 'rebar'], brick: [0x8a6a4a] },
    },
  },
  snow: {
    puddles: { per10m: 1.1, size: [.5, 1.6], tint: [.3, .33, .37], rim: [.3, .31, .32], alpha: .5, ripple: 0, refl: .25 },   // 살얼음 (물결 없음)
    // 얼어붙은 항구 (docs/art/ref/biome_snow.webp): 차가운 잿빛, 더러운 눈과 진창, 녹슨 컨테이너, 얼음 낀 바다
    // [harbor] 2026-12-03: 더 맑고 밝게 (탁한 안개 → 차갑고 밝은 흐린 날 연무, 먼 만이 보이게)
    name: '얼어붙은 항구', sky: [0.7, 0.74, 0.78], fog: [0.68, 0.72, 0.76],
    fogNear: 24, fogFar: 96, hfog: [0.28, 2.2],
    light: { sky: [.56, .6, .66], ground: [.36, .37, .39], sun: [.6, .6, .63] },     // 눈 오는 밝은 흐린 날: 그림자가 보일 만큼만 해
    grass: 0xb4b9bc, dirt: 0x4e4c48, lane: 0x5e5d5a, stone: 0x4e4c48, edge: 0x5a5854, hillSide: 0x8e9294,
    wall: 0x6e6c68, wall2: 0x4e4c48, glass: 0x1e2024, wood: 0x4b3a2a, leaves: 0x4a5048, flora: 'none',
    heroLight: .5,
    particles: { kind: 'snow', n: 150, size: .045, color: [.9, .92, .94], speed: .9, alpha: .85 },
    // [biomevis] 2026-12-03 비주얼 개선 (biomes.js): 비탈 바위·바람 자국, 길가 눈 더미, 진창 바퀴 자국, 발자국, 만 물가 벽 타이어·고드름, 잔해
    vis: {
      hill: { rock: [0x6e7072, 0x5e6264, 0x7a7c7c], rockStep: .75, streakT: .7, jit: .05 },   // 언덕: 비탈 바위색(높이 차 rockStep m 이상) · 바람 자국 문턱
      drift: { top: [0xc8cdd0, 0xc0c5c8, 0xccd1d3], side: [0xa8b2b8, 0xa0aab0], w: [1.0, 2.8], d: [.5, 1.0], h: [.2, .45], hFront: .3 },   // 길가 눈 더미: 윗면·푸르스름한 옆면 · 크기(m)
      tracks: { per10m: .7, len: [8, 22], gauge: 1.7, w: .28, tread: 5, keep: .92, col: [0x3e3e3c, 0x464542, 0x4a4844] },   // 진창 바퀴 자국 (어둡고 젖은 회색)
      prints: { per10m: .5, step: .34, col: 0x8a9298 },                // 발자국: 10m당 줄 수 · 보폭(m) · 색(눌린 눈)
      litter: { per10m: 5, z: [-4.2, 4.6], longZ: [-3.4, 4.5], kinds: ['concrete', 'concrete', 'plank'], brick: [0x6e6c68] },
    },
  },
};

// ---------------- 런(한 판) 안의 특성 ----------------
// tier = 등급 (c 흔함 · r 희귀 · l 전설) — 고를 때 PERK_PICK.weights 비율로 섞여 나옴
//  [perks2] C안 4단계 (2026-12-06): 10종 → 23종. 긴 챕터 중간 고르기([midperk])로 판마다 13번쯤 고르게 돼서 늘림
export const PERKS = [
  { id: 'finisher', tier: 'r', name: '마무리 강화',   desc: '콤보 마지막 타 피해 +40%' },
  { id: 'durable',  tier: 'c', name: '튼튼한 손잡이', desc: '무기 내구도 +60%' },
  { id: 'ration',   tier: 'c', name: '전투 식량',     desc: '적 처치 시 체력 +3' },
  { id: 'sever',    tier: 'r', name: '해체 전문가',   desc: '부위 파괴 피해 +60%' },
  { id: 'overclock',tier: 'r', name: '펄리수 오버클럭', desc: '펄리수 이동·공격 속도 +25%' },
  { id: 'botpower', tier: 'r', name: '펄리수 강화 펀치', desc: '펄리수 공격력 +35%' },
  { id: 'blast',    tier: 'c', name: '방폭 조끼',     desc: '폭발 피해 -60%' },
  { id: 'thrower',  tier: 'r', name: '투척의 달인',   desc: '던지기 피해 +80%' },
  { id: 'scrapper', tier: 'c', name: '고물상',        desc: '골드 획득량 +50%' },
  { id: 'tough',    tier: 'c', name: '강인함',        desc: '최대 체력 +25 (즉시 회복)' },
  // [perks2] 새 특성
  { id: 'snack',    tier: 'c', name: '영양 보충',     desc: '음식 회복량 +50%' },
  { id: 'jacket',   tier: 'c', name: '두꺼운 가죽 재킷', desc: '받는 피해 -12%' },
  { id: 'bloodgold',tier: 'c', name: '피 묻은 돈',    desc: '고어 보너스 골드 +50%' },
  { id: 'swift',    tier: 'c', name: '가벼운 발',     desc: '이동 속도 +10%' },
  { id: 'grip',     tier: 'c', name: '단단한 그립',   desc: '넘어져도 무기를 놓치지 않음' },
  { id: 'vampire',  tier: 'r', name: '피의 맛',       desc: '내가 적의 부위를 자를 때마다 체력 +2' },
  { id: 'brawler',  tier: 'r', name: '맨주먹 대장',   desc: '맨손·발 공격 피해 +30%' },
  { id: 'armsman',  tier: 'r', name: '무기 숙련자',   desc: '무기 공격 피해 +20%' },
  { id: 'looter',   tier: 'r', name: '상자 털이',     desc: '상자를 부수면 하나 더 나옴' },
  { id: 'secondwind',tier: 'r', name: '오뚝이',       desc: '이번 판에 한 번, 쓰러질 피해를 받으면 체력 30%로 버팀' },
  { id: 'pyrofist', tier: 'l', name: '불꽃 주먹',     desc: '콤보 마지막 타가 적에게 불을 붙임' },
  { id: 'corpsebomb',tier: 'l', name: '시체 폭탄',    desc: '내가 처치한 적이 20% 확률로 터짐 (나는 안 다침)' },
  { id: 'executioner',tier: 'l', name: '처형자',      desc: '체력 70% 이하인 적도 머리를 날리면 즉사 (보통 40%)' },
];

// ---------------- 영구 업그레이드 (정비소) ----------------
export const UPGRADES = [
  // 해금: 세지는 대신 런에 새로운 것이 등장 (한 번 사면 영구)
  { id: 'u_flex',   group: '해금 · 무기고', name: '사슬 무기',  desc: '강철 체인·채찍·쌍절곤·철퇴가 나오기 시작', max: 1, cost: [40],  unlock: { weapons: ['chain', 'whip', 'nunchaku', 'flail'] } },
  { id: 'u_heavy',  group: '해금 · 무기고', name: '중장비',     desc: '전기톱·소방 도끼·오함마·곡괭이가 나오기 시작', max: 1, cost: [60], unlock: { weapons: ['chainsaw', 'axe', 'sledge', 'pickaxe'] } },
  { id: 'u_guns',   group: '해금 · 무기고', name: '화기',       desc: '샷건·화염 스프레이가 나오기 시작',        max: 1, cost: [90],  unlock: { weapons: ['shotgun', 'flamer'] } },
  { id: 'p_hp',    group: '슈퍼 맥스 · 기본', name: '체력 단련',       desc: '슈퍼 맥스 최대 체력 +15',       max: 6, cost: [15, 30, 50, 75, 105, 140, 180, 225, 275, 330, 390, 455, 525, 600, 680] },
  { id: 'p_pow',   group: '슈퍼 맥스 · 기본', name: '근력 단련',       desc: '슈퍼 맥스 공격력 +8%',          max: 6, cost: [20, 35, 55, 80, 110, 145, 185, 230, 280, 335, 395, 460, 530, 605, 685] },
  { id: 'p_speed', group: '슈퍼 맥스 · 기본', name: '민첩성',          desc: '슈퍼 맥스 이동·대쉬 속도 +5%',   max: 6, cost: [20, 35, 55, 80, 110, 150] },
  { id: 'p_regen', group: '슈퍼 맥스 · 기본', name: '응급 처치',       desc: '스테이지 클리어 시 체력 회복 +10%', max: 3, cost: [25, 50, 90] },
  { id: 'p_scrap', group: '슈퍼 맥스 · 기본', name: '고물 수집가',     desc: '골드 획득량 +10%',            max: 5, cost: [30, 55, 85, 120, 160] },
  { id: 'p_wpow',  group: '슈퍼 맥스 · 무기', name: '무기 숙련',       desc: '무기(신체 부위 포함) 위력 +10%', max: 5, cost: [15, 25, 40, 60, 85, 115, 150, 190, 235, 285] },
  { id: 'p_wspd',  group: '슈퍼 맥스 · 무기', name: '빠른 손놀림',     desc: '무기 휘두르는 속도 +6%',      max: 4, cost: [20, 35, 55, 80, 110, 145, 185, 230] },
  { id: 'p_dur',   group: '슈퍼 맥스 · 무기', name: '무기 관리',       desc: '주운 무기 내구도 +15%',       max: 5, cost: [15, 30, 50, 75, 105] },
  { id: 'p_throw', group: '슈퍼 맥스 · 무기', name: '투척 강화',       desc: '던지기 위력 +20% (무기·드럼통·신체)', max: 5, cost: [15, 30, 50, 75, 105] },
  { id: 'p_flykick', group: '슈퍼 맥스 · 기술', name: '날아차기',      desc: '점프 중 공격: 앞으로 뻗으며 적을 날려버림', max: 1, cost: [15] },
  { id: 'p_djump', group: '슈퍼 맥스 · 기술', name: '더블 점프',       desc: '공중에서 한 번 더 점프',      max: 1, cost: [40] },
  { id: 'p_stomp', group: '슈퍼 맥스 · 기술', name: '내려찍기',        desc: '점프 중 아래+공격: 착지 충격으로 짓밟기', max: 1, cost: [30] },
  { id: 'p_otg',   group: '슈퍼 맥스 · 기술', name: '쓰러진 적 공격',  desc: '모든 공격이 쓰러진 적에게도 맞음 (피해 60%)', max: 1, cost: [35] },
  { id: 'p_combo', group: '슈퍼 맥스 · 기술', name: '4연타 콤보',      desc: '맨손 콤보에 팔꿈치 치기 추가',  max: 1, cost: [25] },
  { id: 'p_dash',  group: '슈퍼 맥스 · 기술', name: '대쉬 숙련',       desc: '대쉬 대기시간 -20%, 무적시간 증가, 몸통 박치기 위력 +25%', max: 3, cost: [25, 50, 85] },
  { id: 'p_back',  group: '슈퍼 맥스 · 기술', name: '급소 공격',       desc: '백어택 피해 배율 +0.25 (기본 1.5배)', max: 4, cost: [20, 40, 65, 95] },
  { id: 'b_ai',    group: '펄리수', name: '전술 칩',          desc: '펄리수 전술 해금 — Lv1: 호위 / Lv2: 협공', max: 2, cost: [25, 60] },
  { id: 'b_rescue',group: '펄리수', name: '구조 프로토콜',    desc: '런마다 1회, 펄리수가 쓰러진 슈퍼 맥스를 체력 40%로 부활', max: 1, cost: [80] },
  // [botmerge] 2026-12-12 공격형·방패형 통합 (사용자 "펄리수는 공격형 방어형을 따로 나눌 필요가 없어") — 아래 8개 모두 한 펄리수에 붙음.
  //  cls 표시는 이제 '로봇 몸 전용'이라는 뜻만 (인간형 펄리수가 되면 안 보임). 바탕 능력치는 BOT.classes.attack
  { id: 'a_pow',   group: '펄리수', cls: 'attack', name: '전투 프로세서',   desc: '펄리수 공격력 +15%',                         max: 5, cost: [15, 30, 45, 65, 90] },
  { id: 'a_speed', group: '펄리수', cls: 'attack', name: '고속 구동기',     desc: '펄리수 이동·공격 속도 +10%',                 max: 3, cost: [20, 40, 65] },
  { id: 'a_spin',  group: '펄리수', cls: 'attack', name: '회전 차기 모듈',  desc: '펄리수가 적 2명 이상 근접 시 광역 회전 차기',   max: 1, cost: [45] },
  { id: 'a_blade', group: '펄리수', cls: 'attack', name: '절단 블레이드',   desc: '펄리수의 공격도 적의 부위를 잘라냄',     max: 1, cost: [55] },
  // (예전 방패형 전용)
  { id: 't_hp',    group: '펄리수', cls: 'tank',   name: '강화 장갑',       desc: '펄리수 최대 체력 +30',                       max: 5, cost: [12, 25, 40, 60, 85] },
  { id: 't_taunt', group: '펄리수', cls: 'tank',   name: '도발 모듈',       desc: '주변 적이 슈퍼 맥스 대신 펄리수를 노림',  max: 1, cost: [35] },
  { id: 't_bash',  group: '펄리수', cls: 'tank',   name: '방패 돌진',       desc: '펄리수가 돌진해서 적을 날려버림 (날아간 적이 다른 적과 충돌)', max: 1, cost: [50] },
  { id: 't_guard', group: '펄리수', cls: 'tank',   name: '방어 매트릭스',   desc: '펄리수가 받는 피해 -12%',                       max: 3, cost: [20, 40, 65] },
  // [ending] 펄리수 엔딩 뒤: 인간형(안드로이드) 펄리수 전용 (need.ending = 그 엔딩을 봐야 보임)
  { id: 'q_hp',    group: '인간형 펄리수', need: { ending: 'pearl' }, name: '인공 근육',     desc: '인간형 펄리수 최대 체력 +25',              max: 6, cost: [60, 100, 150, 210, 280, 360] },
  { id: 'q_pow',   group: '인간형 펄리수', need: { ending: 'pearl' }, name: '채찍 숙련',     desc: '채찍 위력 +12%',                          max: 6, cost: [70, 115, 170, 235, 310, 400] },
  { id: 'q_speed', group: '인간형 펄리수', need: { ending: 'pearl' }, name: '고속 관절',     desc: '이동·휘두르기 속도 +8%',                  max: 4, cost: [80, 140, 210, 300] },
  { id: 'q_reach', group: '인간형 펄리수', need: { ending: 'pearl' }, name: '긴 채찍',       desc: '채찍 사거리 +12%',                        max: 3, cost: [90, 160, 250] },
  { id: 'q_guard', group: '인간형 펄리수', need: { ending: 'pearl' }, name: '강화 피부',     desc: '받는 피해 -10%',                          max: 3, cost: [80, 150, 240] },
  { id: 'q_spin',  group: '인간형 펄리수', need: { ending: 'pearl' }, name: '회전 채찍',     desc: '적 둘 이상이 가까우면 몸을 돌려 휩쓰는 광역 채찍', max: 1, cost: [180] },
  { id: 'q_shock', group: '인간형 펄리수', need: { ending: 'pearl' }, name: '전기 채찍',     desc: '채찍에 전류 — 맞은 적이 감전돼 더 오래 굳음', max: 1, cost: [220] },
  { id: 'q_blade', group: '인간형 펄리수', need: { ending: 'pearl' }, name: '면도날 채찍',   desc: '채찍 끝 칼날 — 팔다리·머리가 더 잘 잘림',   max: 1, cost: [200] },
  { id: 'q_twin',  group: '인간형 펄리수', need: { ending: 'pearl' }, name: '쌍채찍',       desc: '왼손에도 채찍 — 공격 속도 +15%, 위력 +10%', max: 1, cost: [320] },
  { id: 'q_regen', group: '인간형 펄리수', need: { ending: 'pearl' }, name: '나노 수리',     desc: '쓰러진 뒤 자가 수리 시간 -2초 · 복귀 체력 +15%', max: 2, cost: [120, 220] },
  { id: 'q_heel',  group: '인간형 펄리수', need: { ending: 'pearl' }, name: '하이힐 킥',     desc: '바짝 붙은 적을 하이힐로 걷어차 날려 버림', max: 1, cost: [260] },   // [pearlskills]
  { id: 'q_fling', group: '인간형 펄리수', need: { ending: 'pearl' }, name: '채찍 내동댕이', desc: '휘감아 당긴 적을 머리 위로 넘겨 뒤로 패대기 — 날아간 몸이 다른 적을 덮침', max: 1, cost: [380] },
  { id: 'q_neck',  group: '인간형 펄리수', need: { ending: 'pearl' }, name: '목 조르기 처형', desc: '다 죽어 가는 적의 목을 채찍으로 감아 뜯어냄 (고어 골드)', max: 1, cost: [450] },
  { id: 'q_nova',  group: '인간형 펄리수', need: { ending: 'pearl' }, name: '방전',         desc: '적에게 둘러싸이면 발밑에 전류를 터뜨려 주변을 감전시킴', max: 1, cost: [520] },
  // [ending] 전갈 엔딩 뒤: 전갈 로봇 BFG 전용
  { id: 'z_hp',    group: '전갈 로봇 BFG', need: { ending: 'scorpion' }, name: '중장갑',       desc: '전갈 로봇 최대 체력 +40',            max: 6, cost: [60, 100, 150, 210, 280, 360] },
  { id: 'z_pow',   group: '전갈 로봇 BFG', need: { ending: 'scorpion' }, name: '플라즈마 출력', desc: '플라즈마탄 위력 +15%',              max: 6, cost: [70, 115, 170, 235, 310, 400] },
  { id: 'z_rate',  group: '전갈 로봇 BFG', need: { ending: 'scorpion' }, name: '연사 회로',     desc: '한 번에 +1발, 연발 간격 -10%',       max: 4, cost: [90, 160, 250, 360] },
  { id: 'z_range', group: '전갈 로봇 BFG', need: { ending: 'scorpion' }, name: '조준 레이더',   desc: '사거리 +2 m, 탄 속도 +15%',           max: 3, cost: [80, 150, 240] },
  { id: 'z_tail',  group: '전갈 로봇 BFG', need: { ending: 'scorpion' }, name: '꼬리 연장',     desc: '꼬리 휘두르기 사거리·위력 +15%',      max: 3, cost: [70, 130, 210] },
  { id: 'z_pierce',group: '전갈 로봇 BFG', need: { ending: 'scorpion' }, name: '관통탄',       desc: '플라즈마탄이 적을 뚫고 계속 날아감',  max: 1, cost: [200] },
  { id: 'z_blast', group: '전갈 로봇 BFG', need: { ending: 'scorpion' }, name: '폭발탄',       desc: '탄이 맞은 자리에서 작게 터짐',          max: 1, cost: [240] },
  { id: 'z_charge',group: '전갈 로봇 BFG', need: { ending: 'scorpion' }, name: 'BFG 차지 포',  desc: '몇 초마다 거대한 플라즈마 구를 쏨 — 크게 폭발', max: 1, cost: [380] },
  { id: 'z_armor', group: '전갈 로봇 BFG', need: { ending: 'scorpion' }, name: '반응 장갑',     desc: '받는 피해 -10%',                    max: 3, cost: [80, 150, 240] },
];

// ---------------- 강화2 타격음 (SOUNDS3, sfx.js) — 무기방에서 [ 키로 비교. 사용자 승인 전에는 본 게임 기본값이 아님 ----------------
// 강화 타격음(SOUNDS2) 측정 결과(docs/sfx_v3_report.md)를 보고 고친 값들
export const SFX3 = {
  out: 1.0,          // 최종 음량 (마스터 압축기를 거치지 않는 전용 출력 — 강화 타격음과 비슷한 크기가 되게 맞춘 값)
  drive: 1.6,        // 버스 일그러뜨림 세기: 작은 소리(잽)는 거의 깨끗, 큰 소리(마무리)만 배음이 붙어 휴대폰에서도 '쿵'이 들림
  limit: -2,         // 안전 리미터 문턱(dB): 여러 소리가 겹쳐도 찢어지지 않게
  light: .25,        // 가벼운 타격(콤보 1·2타·약한 무기 휘두르기) 음량 배율 — 짧고 '탁'
  big: 1.0,          // 마무리(finisher)·넘어뜨리기·처치·내동댕이 음량 배율 — 크고 두껍게
  bigDrive: 2.4,     // 큰 타격만 따로 세게 일그러뜨림: 50~120Hz '쿵'에서 150~600Hz 배음이 생겨 휴대폰 스피커로도 묵직하게 들림
  bigTrim: .27,      // 위 일그러뜨림으로 커진 음량을 되돌리는 배율
  kMin: .7, kMax: 1.5,   // 세기 범위 (피해량에 따라)
  subMin: 48,        // 저음이 내려가는 바닥(Hz): 이보다 낮으면 휴대폰·노트북 스피커로는 안 들리고 덩어리만 커짐
  tailBig: .30,      // 마무리 타격 꼬리 길이(초): 히트스톱(공격 .10~.16 + 처치 .14) 동안 묵직하게 이어지게
  tailLight: .07,    // 가벼운 타격 길이(초): 콤보 간격(약 .25초)보다 훨씬 짧게 → 연타가 뭉개지지 않음
  // 동시 발음 정리: win초 안에 max개까지만, 같은 소리가 same초 안에 또 오면 버림,
  // 거의 동시(win초 안)에 더 센 소리가 오면 앞 소리를 duckPrev로 줄이고(맞는 순간 '탁'은 이미 남), 동시에 겹친 같거나 센 소리 위에는 duckNew배씩 작게(최소 minGain)
  // 앞 소리의 꼬리가 울리는 중에 새 타격이 오면 앞 꼬리를 tailDuck로 줄임 → 새 타격의 '탁'이 묻히지 않음 (빠른 연속 베기, 처치 뒤 다음 적)
  poly: { win: .05, max: 3, same: .015, duckPrev: .45, duckNew: .6, tailDuck: .3, minGain: .3 },
};

// ---------------- 육포 공장 적 개성 (2026-12-01 사용자: '적들의 공격 패턴에 개성이 없다') — 동작 js/factory_foes.js, 공격 수치 ATTACKS.e*(foe)
// 무기방 V 키 = 공장 적 소환 순환 (인간돼지 무리 → 도살꾼 → 해체꾼 → 조련사+인간돼지 → 섞인 무리)
// [foeshow] 2026-12-09 육포 공장 적 '작전 연기' (기획 docs/plans/factory_foes_showcase.md — 사용자 "B랑 A부터 무기방에서 시험해보자"):
//  원래 공격하지 않던 시간에만 전략적으로 움직이는 척 (판정·피해 없음, 맞으면 바로 그만둠). 지금은 무기방에서만 (Shift+V 켜기/끄기)
export const FOE_SHOW = {
  main: true,    // 본 게임 챕터 3에도 켬 (2026-12-09 사용자 "넣자")
  // A 등장 연출: 화면 끝에서 걸어 들어옴(walkMul배 빠르기) → 화면 안 inset(m)까지 들어오거나 maxWalk초가 지나면 무리 전체가 pause초 동안 테마 장면
  //  near(m) 안으로 주인공이 오거나 무리 누가 맞으면 무리 전체가 바로 그만두고 싸움. flank: 도살 반이 양옆으로 갈라서는 라인 차(m), spread: 무리가 한 점에 뭉치지 않게 라인 앞뒤로 벌리는 간격(m)
  entry: { inset: 2.6, maxWalk: 4, near: 2.4, walkMul: .85, flank: 1.4, spread: .9, pause: { hunt: 1.1, butcher: 1.2, ambush: 1.0, horde: .8, stew: 1.4 } },
  // B 기다리는 몸짓: 공격 차례가 없어 맴도는 적이 cd초마다 time초 동안 역할 몸짓 (still m/s보다 느리게 서 있을 때 또렷, fade = 자세가 섞이는 빠르기)
  gest: { cd: [.8, 2.5], time: [1.3, 2.2], still: 1.0, fade: 30 },
  whirl: { r: .65, h: .6, speed: 11, links: 8, link: .09, hook: .2 },   // 해체꾼 머리 위 갈고리 돌리기: 반지름·손 위 높이(m)·빠르기(rad/s)·사슬 고리 수·고리 크기·갈고리 크기
  // C 협공 신호(원래 준비 시간 안에서만, 자세만): 갈고리 던지기 준비 중 해체꾼 턱짓 → radius(m) 안 도살꾼이 ready초 칼을 치켜듦 · 조련사 호루라기 준비 중 돼지 쪽으로 팔 휘두름 · 돼지가 매달리면 근처 도살꾼 '기다려' 손짓
  sig: { radius: 6, ready: .8, hold: 4.5 },
  // D 동료 죽음 반응: radius(m) 안의, 공격 중이 아닌 공장 적이 time초 반응 — 사람은 움찔(step m/s로 반 걸음 물러남) → 한 놈이 '앞으로' 손짓, 인간돼지는 시체 쪽으로 고개 숙여 침
  react: { radius: 5, time: [.4, .8], step: 1.6, cd: 1.5 },
};
export const FACTORY_FOES = {
  pig: {
    // 무리: 한 마리가 주인공을 알아채면 radius(m) 안의 인간돼지도 함께 미쳐 날뜀 — 각자 delay(초) 만큼 늦게 출발해 파도처럼 몰려옴
    pack: { radius: 7, delay: [.05, .75] },
    attackRange: 1.55,            // 덮치기 시작 거리(m)
    cool: [.7, 1.1],              // 덮친 뒤 다음 덮치기까지(초)
    squealRate: .25,              // 달리는 동안 초당 꽥 소리 확률
    // 매달리기: 덮치기가 닿으면 주인공 몸에 달라붙음. chance = 덮칠 때 매달리기를 고를 확률(광분하면 chanceRage), max = 동시에 매달리는 수
    //  bite: 물어뜯기 간격(초)·피해 / slow: 매달린 동안 주인공 이동 속도 배율 / mash: 털어내기에 필요한 공격 키 연타 수(한 마리 더 붙을 때마다 + mashPer)
    //  mashDecay: 연타가 이 시간(초)마다 1씩 줄어듦 / maxT: 이 시간(초)이 지나면 스스로 떨어짐 / off: 주인공 몸에서 떨어진 자리(x m, 높이 m)
    //  shake: 털려 나갈 때 피해·날아가는 세기·뜨는 세기 / ripGrab: L 키 = 한 마리를 뜯어내 그대로 머리 위로 번쩍 (잡기)
    latch: { chance: .55, chanceRage: .85, max: 2, bite: { every: .5, dmg: 3 }, slow: .45, mash: 5, mashPer: 2, mashDecay: .8, maxT: 6, off: { x: .42, y: .55 },
             shake: { dmg: 5, knock: 5.5, up: 4.5 }, ripGrab: true },
    // 광분(조련사 호루라기): 지속 시간(초)·속도 배율·덮치기 간격 배율. 몸이 붉게 깜빡이고 콧김(하얀 김)
    rage: { time: 5, speed: 1.5, cool: .5 },
    // ---- 2026-12-02 사용자: '인간돼지 움직임이 훨씬 난폭하게, 수는 훨씬 많게' ----
    // 지그재그 질주: 주인공 라인을 중심으로 amp(m)만큼 좌우(앞뒤 z)로 흔들며 달려듦, freq = 흔들림 빠르기(rad/s). near(m)보다 가까우면 흔들림을 줄임
    //  jink: 이 간격(초)마다 갑자기 방향을 홱 꺾음(위상 jump rad + 순간 가속 kick m/s)
    zig: { amp: 1.5, freq: 4.5, near: 2.4, jink: [.3, .75], jump: [1.2, 2.6], kick: 2.6 },
    // 광란 돌진(혼자서도 수시로): cd(초)마다 time(초) 동안 speed배로 튀어나감 + 꽥 + 몸을 비틂
    burst: { cd: [1.8, 3.6], time: .65, speed: 1.55 },
    // 박치기 도약(eLunge): 거리 min~max(m)·라인 차 dz(m) 안에서, cd(초)마다 chance 확률. vy = 뛰어오르는 속도
    lunge: { min: 2.6, max: 5.0, dz: .7, cd: [2.2, 3.8], chance: .55, vy: 4.4 },
    // 뛰어넘기: 바로 앞에 다른 인간돼지·낮은 턱(높이 step m 이하)이 있으면 넘어 뛰어감 (vy 위로·fwd 앞으로 m/s), 그냥 달리다가도 초당 rand 확률로 껑충
    hop: { vy: 5.6, fwd: 5.2, look: 1.0, step: 1.3, cd: .5, rand: .35 },
    // 경련: 달리는 동안 몸·고개가 마구 떨림 (twitch 기본 세기, 꽥·맞음·광란 때 spike만큼 확 튐 → decay초당 줄어듦) — actor.js crawlPose
    spasm: { twitch: .35, spike: 1, decay: 2.2 },
    // 따로 쓰는 공격 차례(인간 적의 AGGRO.tokens와 별개): 한 목표에게 동시에 덤비는(덮치기·박치기 중인) 인간돼지 수. 차례가 없으면 2~3.5 m에서 맴돌며 으르렁
    //  광분(호루라기)·광란 중엔 +rageExtra
    tokens: 4, rageExtra: 2, circle: [2.0, 3.4],
    // 웨이브 생성: 인간돼지는 spawnGap(초) 간격으로 몰려 나옴(다른 적은 0.45초). 싸우는 동안 화면 끝에서 조금씩 더 기어 나옴(trickle):
    //  every(초) 간격, 웨이브마다 perWave[난이도 단계](고정 배치는 [0]) 마리, 살아 있는 인간돼지가 maxAlive 이상이면 쉼
    spawnGap: .14,
    trickle: { every: [1.5, 3.0], perWave: [2, 3, 4, 5], maxAlive: 12, first: 2.5, themeMul: { butcher: .5 } },   // [foevar] themeMul: 테마 웨이브별 기어 나오는 수 배율
    // [foevar] 매달리기 예고: 덮치기 전 엉덩이를 흔듦 (eLatch startup이 물기보다 .15초 김 — 물기와 구별) · wag = 흔드는 빠르기(rad/s)·세기
    latchWarn: { wag: 26, amp: .32 },
    // [foevar] 협공 ② 호루라기 일렬 돌격: 광분한 돼지 min마리 이상이면 chance 확률로 max마리가 주인공 한쪽에 한 줄(같은 z)로 섬 → form초 줄 서기 → paw초 땅 긁기(줄 z 고정)
    //  → gap초 간격으로 차례로 speed m/s 질주, 주인공 앞 reach(m)에서 박치기 도약(z는 줄 그대로 — 옆으로 비키면 빗나감). dist·space = 줄 첫 자리·간격(m), run = 질주 최대 시간(초)
    stampede: { min: 3, max: 5, chance: .8, form: 1.1, paw: .7, gap: .32, speed: 9.5, reach: 2.9, dist: 5.2, space: 1.0, run: 1.6 },
    // [foevar] 시체 뜯어먹기: 광분·묶임·돌격이 아닐 때 cd초마다 chance 확률로 look(m) 안의 바닥에 놓인 살덩이 조각(죽은 몸이 흩어진 gibs)에 가서 time초 동안 뜯어먹음 (동시에 maxEaters마리까지, 첫 시도는 first초 뒤)
    //  주인공이 wake(m) 안에 오면 먹다 말고 덤빔(초당 확률 wakeP) · 먹는 돼지를 주인공 편이 때리면 골드 GORE_BONUS.pigFeast
    eat: { look: 5.5, time: [2.2, 3.2], cd: [5, 9], first: [2, 4], retry: [1, 2], chance: .65, maxEaters: 2, wake: 1.4, wakeP: 3 },   // retry: 먹을 조각이 없을 때 다시 찾기까지(초)
  },
  cannibal: {
    flurryRange: 2.0,             // 난도질을 시작하는 거리(m) — 4연속 베기가 밀고 들어오며 땅을 덮음
    leap: { min: 2.2, max: 5.6, vy: 8.2, land: .85, cd: [3.5, 5.5], always: true, dz: 1.2 },   // [foevar] min 예전 2.7 (줄 서서 기다리는 거리 1.7~2.5에서도 뛰게) · dz: 라인 차 이만큼(m)까지 뛰어듦 — 도약은 깊이 방향으로도 날아감 ([foevar] 예전 .45, 줄 서서 기다리던 도살꾼도 뛰어듦)   // 도약 내려찍기: 거리 범위(m) · 뛰어오르는 속도 · 주인공 앞 착지 간격(m) · 재사용 대기(초) · always: 공격 차례가 없어도 늘 고름([foevar] 예전 40%)
    // [foevar] 협공 ① 갈고리·사슬에 끌려온 주인공에게 radius(m) 안의 도살꾼 하나가 time(초) 동안 차례 없이 달려들어 난도질(speed배로 달림)
    combo: { radius: 8, time: 2.2, speed: 1.6 },
    // [foevar] 협공 ③ 인간돼지가 주인공에게 매달려 있으면 도살꾼이 도약 내려찍기를 노림 (거리 min~max m, 라인 차 dz m) — 착지 자리에 주황 고리 예고(늘)
    latchLeap: { min: 2.0, max: 6.6, dz: 1.2 },
    mark: { r: .8, size: .09, glow: 1.25 },   // 도약 착지 예고 고리: 반지름(m)·큐브 크기·밝기 배율 (폭탄 예고 BOMBER.ring과 같은 주황·노랑)
    rest: [1.0, 1.5],             // 큰 공격 뒤 숨 고르기(초) — 이때 응징할 수 있음
  },
  skinner: {
    keep: [3.6, 5.4],             // 선호 거리(m): 이 거리를 유지하며 맴돎, 가까이 오면 물러남
    backOff: 2.3,                 // 이보다 가까우면 뒷걸음질(속도 1.25배)
    hook: { range: 7.6, speed: 15, back: 20, pull: 9.5, stunAfter: .35, dmg: 4, cd: [3, 4.5], chance: .8 },   // [foevar] 예전 cd [4.5, 6.5]·chance .55   // 갈고리: 최대 거리 · 날아가는/감아 들이는 속도 · 끌어당기는 속도(m/s) · 끌려온 뒤 경직(초) · 걸릴 때 피해 · 재사용 대기 · 던질 때 갈고리를 고를 확률
    cleaver: { speed: 11.5, dmg: 8, sever: 2.6, life: .75, enemyDmg: 12, drop: .4 },   // 식칼 던지기: 속도 · 주인공 피해 · 절단 배율 · 날아가는 시간(초) · 빗나가 다른 적을 맞힐 때 피해 · 바닥에 떨어져 주울 수 있게 남을 확률(무기방 제외)
    cool: [1.5, 2.3],
  },
  handler: {
    sweepRange: [1.3, 3.5],       // 휩쓸기를 고르는 거리(m, 배율 포함 판정은 ATTACKS.eSweep.range)
    sweepLen: 3.5,                // 휩쓸기 사슬 그림 길이(m)
    roar: { radius: 10, cd: [8, 11], first: [1, 2] },   // [foevar] 예전 first [1.5, 3]   // 호루라기: 효과 반경(m) · 재사용 대기(초) · 등장 뒤 첫 호루라기까지(초)
    yank: { range: 4.6, min: 2.4, speed: 16, back: 20, pull: 8, stunAfter: .4, dmg: 3, cd: [3, 4] },   // [foevar] 예전 cd [4, 6]
    // [foevar] 돼지 사냥(테마 웨이브 hunt): 등장 뒤 claimT초 동안 radius(m) 안의 사냥 돼지를 max마리까지 사슬에 묶음(len m) → 주인공이 releaseDist(m) 안에 오거나
    //  hold초가 지나면 호루라기로 풀어 줌(광분 + 일렬 돌격). 조련사가 먼저 죽으면 묶인 돼지는 scatter초 동안 흩어졌다가 덤빔
    leash: { claimT: 2.5, radius: 9, max: 6, len: 1.9, releaseDist: 7, hold: 4, scatter: 1.4 },   // 사슬 낚아채기
    cool: [1.5, 2.3],
  },
};

// 챕터 3 = 육포 공장 (2026-12-02 사용자: '정식 플레이에 포함'). 보스 둘을 넘긴 3회차 — 파트 무작위 조립 긴 스테이지 1개 + 바닥 붕괴 → 시체 방 강철 가면 도살자.
//  chapter: 몇 번째 챕터인지 (그 뒤 챕터는 다시 평범한 지역·보스) · chMul: 이 챕터 적 강화에 쓰는 챕터 배율(일반은 챕터-1 = 2) — 시험 플레이로 맞춘 난이도에서 너무 멀어지지 않게
export const FACTORY_CHAPTER = { chapter: 3, chMul: 1 };
// 육포 공장 바이옴 정보 (안개·입자·빛 — 시험 플레이에서 쓰던 초원 값 그대로 + 이름). BIOMES에는 넣지 않음 (평범한 지역 무작위 목록에 섞이지 않게)
export const FACTORY_BIOME = { ...BIOMES.plains, name: '육포 공장' };
// [devch] 챕터 4 = 지옥 나이트클럽 (지금은 개발자 챕터 선택으로만 들어감 — 본 게임 챕터 흐름에 넣을지는 기획 결정 대기)
//  chapter: 몇 번째 챕터 · chMul: 이 챕터 적 강화에 쓰는 챕터 배율(일반 챕터 4면 3 — 무기방 시험 플레이로 맞춘 난이도에서 너무 멀지 않게 공장보다 한 단계만 위)
//  run.nightclub이면 방 무작위 조립(assembleNightclub) 긴 스테이지 하나 → 꼭대기 앱스 여왕 → BOSS DOWN!! → 챕터 클리어
export const NIGHTCLUB_CHAPTER = { chapter: 4, chMul: 2 };
export const NIGHTCLUB_BIOME = { ...BIOMES.plains, name: '지옥 나이트클럽' };   // [devch] 스테이지 정보·결과 화면 이름 (안개·빛은 nightclub_stage.js가 NIGHTCLUB.env로 덮음)
// [devch] 개발자 챕터 선택 (2026-12-03 기획: '일단은 개발자모드로 진행하고, 챕터를 자유롭게 고를지 여부는 좀 있다가 정하자')
//  ?dev=1 일 때만 타이틀·아지트에 [챕터 1~4] 버튼, 쓰러지면 '이 챕터부터 다시'. 일반 플레이어·테스터는 아무 변화 없음
//  건너뛴 챕터 보상 (신 모드 없이 시험할 수 있게, 보통 판이 그 챕터까지 모았을 만큼):
//   특성 = 건너뛴 챕터마다 (그 챕터 스테이지 수 - 1)개를 무작위로 바로 줌 (보통은 보스 전 스테이지를 깰 때마다 하나 고름 — 챕터 1·2는 1개씩, 육포 공장은 스테이지 하나라 0개)
//   시작 무기 = weapon[챕터] (내구도 가득) · 적 강화 = 그 챕터 번호 그대로(CHAPTER 배율, 육포 공장·나이트클럽은 chMul)
//   기록: 챕터 2 이상을 고른 판은 최고 챕터(bestChapter — 육포 공장 해금 조건)를 올리지 않음. 골드는 그대로 쌓임
export const DEV_CHAPTERS = {
  list: [
    { ch: 1, name: '챕터 1', desc: '평범한 지역' },
    { ch: 2, name: '챕터 2', desc: '보너스 스테이지부터' },
    { ch: 3, name: '챕터 3', desc: '육포 공장 · 도살자' },
    { ch: 4, name: '챕터 4', desc: '지옥 나이트클럽 · 여왕' },
    { ch: 5, name: '챕터 5', desc: '뮤턴트 로봇 공장 · 뮤턴트 두목' },   // [robotpark]
    { ch: 6, name: '챕터 6', desc: '대공동 · 트리플 골든 드래곤' },   // [cavern] [ch6main] 보통 판의 챕터 6도 대공동
  ],
  weapon: { 1: null, 2: 'bat', 3: 'machete', 4: 'katana', 5: 'katana', 6: 'katana' },   // [robotpark] 5   // 고른 챕터 시작 무기 (BASE_UNLOCKS 안에서)
};

// [stagesel] 스테이지 선택 화면의 챕터 카드 (main.js showStageSelect): 이름·보스·작은 그림(챕터 시작 컷신 그림)
export const STAGE_SELECT = [
  { ch: 1, name: '폐허 초원 · 얼어붙은 항구', boss: '보스: 철거반장', img: 'img/intro/1_city.png?v=20261213' },
  { ch: 2, name: '캐딜락 돌진 · 뉴욕 거리 · 모래 공업지대', boss: '보스: 사이보그 폭주왕', img: 'img/chapters/c2_cadillac.png?v=20261213' },
  { ch: 3, name: '육포 공장', boss: '보스: 강철 가면 도살자', img: 'img/chapters/c4_factory.png?v=20261213' },
  { ch: 4, name: '지옥 나이트클럽', boss: '보스: 나이트클럽 여왕', img: 'img/chapters/c4_queen.png?v=20261213' },
  { ch: 5, name: '뮤턴트 로봇 공장', boss: '보스: 뮤턴트 두목', img: 'img/chapters/c6_head.png?v=20261213' },
  { ch: 6, name: '대공동', boss: '보스: 트리플 골든 드래곤', img: 'img/chapters/c6_dragon.png?v=20261213' },
];

// ================= [nightclub] 지옥 나이트클럽 (다음 스테이지, 무기방 O 키 = 시험 플레이) =================
// 거대한 고딕 성당을 개조한 나이트클럽. 방(파트)마다 테마·조명이 다름 — 나르텍스(입구) → 신랑(댄스 플로어) → … → 앱스(오르간 DJ 제단 = 보스 방)
// 아트 규칙 (docs/art/nightclub/README.md): 건축·바닥은 어둡고 은은(숯빛 돌·검은 녹슨 철), 빛줄기·빛 웅덩이·레이저·네온만 선명(분홍·보라·청록·빨강)
//  — 이 스테이지만 '선명한 색은 피뿐' 규칙의 예외(사용자 결정). 보스 방만 흰 역광·쏟아지는 불꽃
// 사용자 방침 (2026-12-02): 함정·장치보다 넓은 공간이 중요 · 광기(춤추는 관객이 휘말려 죽어도 계속 춤) · 손님은 검은 라텍스 전신 슈트(남·녀 두 종류)
// 수치 사용처: nightclub.js(조립·구조물), nightclub_lights.js(조명·분위기·전기 바닥), nightclub_crowd.js(관객)
export const NIGHTCLUB = {
  // [torch] 반듯한 돌 판 바닥 (기획 2026-12-03 "타일도 이런식으로 정리를 좀 해줘", 원화 docs/art/nightclub/ref_torch_tiles.webp):
  //  예전 판석(줄마다 길이가 다르고 반쯤 두 조각·금)을 정사각 회색 돌 판의 곧은 줄로 — 재질 1 판석 · 5 사육장(흙) · 6 납골당(어둡게) 모두 같은 격자
  //  (gl.js clubFloor·clubFloorLite가 판 모양을 그리고, nightclub.js flagCol(조명 없는 예전 그림용 정점색)도 같은 격자)
  //  size: 판 한 변(m) · bond: 줄마다 엇갈리는 비율(0 = 바둑판, .5 = 반 판씩) · joint: 줄눈 폭(m) · bevel: 깎인 모서리 폭(m, 법선이 기울어 빛을 받음)
  //  dark·light: 판 색 범위(어두운 판 ~ 밝은 판, 무채색 회색) · vary: 판마다 밝기 흔들림 · hiP·hiK: 눈에 띄게 밝은 판 비율·배율 · loP·loK: 어두운 판 비율·배율
  //  grain: 판 안 결 세기 · chip: 모서리 닳음(m) · crackP: 금 간 판 비율(아주 드물게) · wet: 기본 젖음(작을수록 마른 돌)
  tile: { size: .96, bond: 0, joint: .022, bevel: .06, dark: [.22, .215, .205], light: [.47, .455, .43], vary: .8, hiP: .14, hiK: 1.3, loP: .14, loK: .68,
    grain: .18, chip: .012, crackP: .06, wet: .08 },
  // [torch] 벽 횃불 (기획 2026-12-03 "벽에 횃불도 달고"): 아케이드 기둥 앞면·계단탑 석상 사이 벽에 쇠 까치발 + 쇠 바구니 + 일렁이는 불꽃(더하기 혼합 큐브, nightclub_lights.js) + 따뜻한 점광원
  //  y: 바구니 윗면 높이(방 바닥 기준 m) · yLow: 낮은 아치 방(사육장) 높이 · out: 벽에서 바구니까지(m) · pierEvery: 몇 기둥마다(1 = 모두) · slimEvery: 회랑 가는 기둥은 몇 개마다
  //  stair: 계단탑(풍경 없는 벽) 석상 사이 자리 [x(계단 시작에서 m)] · stairY: 그 자리 계단 높이 위(m)
  //  flame: 불꽃 큐브 [크기(m), 높이(m), 층 수] · flick: 일렁임 빠르기 · color: 아래(심)→위 색 (HDR — 빛 번짐) · sparks: 초당 불티 수(횃불마다) · sparkLife: 불티 수명(초)
  //  halo: 불꽃 둘레 빛망울 [반지름(m), 밝기] (가벼운 화면 haloLite)
  //  light: 점광원 [반경(m), 세기, 벽에서 앞으로(m), 바구니 위(m)] · c: 빛 색 · mood: 분위기별 세기 배율 (싸울 때 조금 밝게) · lights/liteLights: 화면 가까운 것부터 점광원 수 (8개 한도 나눠 씀)
  //  refl: 젖은 바닥에 비친 줄 세기 (고품질)
  torch: { y: 2.05, yLow: 1.45, out: .3, pierEvery: 1, slimEvery: 2, stair: [5.0, 9.35], stairY: 2.7,
    flame: [.24, .68, 7], flick: 9, color: [[1.7, 1.15, .45], [1.6, .62, .14], [1.2, .32, .06], [.7, .13, .03]], sparks: 4, sparkLife: 1.0,
    halo: [.85, .26], haloLite: [.7, .3],
    light: [4.6, .85, 1.0, .25], c: [1, .46, .14], mood: { party: 1, alarm: 1.15, boss: .85 }, lights: 4, liteLights: 2,
    refl: .45 },
  // [carpet] 붉은 벨벳 카페트 (기획 2026-12-03 "이런 스테이지에서는 바닥에 빨간 카페트라도 깔아줘") — 바닥 메시(terrain)에 같이 들어감 (그리기 호출·충돌·높이 그대로)
  //  lift: 바닥 위로 올린 두께(m, 핏자국 맵 한 칸 0.1 m 안이라 바닥 핏자국이 그대로 묻음) · inset: 방 끝(아치 문턱)에서 떨어지는 거리
  //  brassW: 놋쇠 테두리 줄 폭 · bw: 가장자리 무늬 띠 전체 폭(바깥 놋쇠 줄 + 짙은 띠 + 안쪽 놋쇠 줄) · hole: 쇠창살 둘레로 오려 낸 여유(m)
  //  색: field 바탕(짙은 핏빛 벨벳) · border 가장자리 띠 · brass 바랜 놋쇠 · side 들린 옆면 · worn 닳은 자리(밝고 바랜 털)
  //  wear: 닳음 정도 · jit: 칸마다 밝기 흔들림
  //  rooms[방]: z 걷는 길 따라 깐 긴 러너 [뒤, 앞] z(m) · aisle 제단까지 세로 카페트 [반폭, 뒤 끝 z] (앱스) · inset 그 방만 · stair 계단 디딤판에도 (계단탑)
  //  카페트가 없는 방: 바(윤나는 대리석) · 런웨이(무대) · 사육장(더러운 돌·창살)
  carpet: {
    lift: .02, inset: .75, brassW: .04, bw: .26, hole: .12,
    field: 0x5e0d17, border: 0x34060c, brass: 0x76602f, side: 0x24040a, worn: 0x6e3430,
    wear: .25, jit: .07,
    oldBlood: .7, pattern: .16, patternLite: .2,   // 셰이더(gl.js clubCarpet): 묵은 핏자국 세기(0~1) · 다마스크 무늬 대비 (가벼운 화면은 화소가 커서 조금 세게)
    rod: 0x8a7038,   // 계단 놋쇠 막대 (챌판 아래 모서리)
    rooms: {
      narthex:  { z: [-1.0, 1.8] },
      nave:     { z: [-.75, 1.75] },
      cloister: { z: [-1.25, 2.0] },
      vip:      { z: [-2.9, 3.9] },              // 넓은 카페트 (라운지)
      stair:    { z: [.5, 2.5], inset: .5, stair: true },
      apse:     { aisle: [1.7, -7.55] },          // 제단 계단 앞까지
    },
  },
  laneZMin: -4.4,      // 이 스테이지에서 걸을 수 있는 뒤쪽 끝 z (평소 LANE.zMin -3.2 → 더 넓게. 스테이지를 떠나면 되돌림)
  runH: .9,             // 런웨이(가운데 통로 무대) 높이(m)
  floorH: 5,            // 탑 한 층 높이(m) — 계단탑 하나를 지나면 이만큼 오름 (카메라는 각도 그대로 높이만 따라감)
  gate: { h: 4.6, open: 1.6, cheer: .35 },   // 계단 철문: 높이(m)·열리는 시간(초)·열릴 때 군중 환호(광기 +)
  // [stairs] 계단탑의 좁은 돌계단 (사용자 2026-12-02 '계단이 너무 넓어 계단처럼 안 보임 · 난간 · 원경 비중을 더')
  //  z0·z1: 계단 폭(디딤판 z 범위, 옆판·난간은 그 바깥) · pad: 캐릭터가 계단 가장자리에서 떨어져 서는 거리(이 안으로만 걸음)
  //  taper: 아래 층에서 계단 발치(철문)까지 걷는 폭이 좁아지는 거리(m) — 위 층으로 나가면 같은 거리에서 다시 넓어짐
  //  steps: 단 수 · gateX: 철문 자리(파트 시작에서 m, 계단 발치 바로 앞) · drop: 계단 옆 허공 벽이 아래로 내려가는 깊이(m)
  //  rail: 난간 — h 뒤(돌) 손잡이 높이 · hf 앞(쇠) 손잡이 높이(낮게 — 카메라 쪽이라 주인공 다리를 가리지 않게) · gap 뒤 난간동자 간격 · gapF 앞 간격 · post 앞 난간 돌기둥 간격 · newel 꼭대기 엄지기둥 높이
  //  view: 바깥 풍경 계단의 무너진 벽 — low 깨진 벽 윗선 높이(층 기준, 음수 = 바닥보다 아래) · jag 들쭉날쭉한 정도 · margin 구멍 양옆 벽 폭 · archUp 뾰족 아치를 예전 창보다 더 올림(m)
  //  glow: 앞 옆판 아래 아치 감실에 비치는 아래 층 클럽 불빛 세기 · well: 바깥 풍경 없는 계단 우물 아래에서 올라오는 붉은 빛 세기
  stairs: { z0: .1, z1: 2.9, pad: .35, taper: 2.0, steps: 16, gateX: .45, drop: 7,
    rail: { h: .9, hf: .68, gap: .3, gapF: .42, post: 3.0, newel: 1.35 },
    view: { low: -2.2, jag: 1.6, margin: .7, archUp: 1.6 }, glow: .12, well: .2 },
  master: { focus: 2.4 },   // 층 주인 입장: 조명이 모이는 시간(초)
  // 바깥 풍경 계단 (계단탑 벽의 깨진 큰 창 너머 달밤의 폐허 뉴욕 — 시끄러운 클럽 사이의 조용한 대비): 꼭대기 층 바로 아래 계단은 늘, 다른 계단 하나는 pExtra 확률
  //  margin: 창 양옆 벽 폭(m) · sill: 창턱 높이(계단 바닥 기준) · drop: 도시 바닥이 탑 층보다 낮은 정도(m) · moon [x 오프셋, 높이(층 기준), 반지름] · sky [지평선 색, 위 색]
  //  layers: 마천루 실루엣 [z, 색, 최소·최대 높이, 건물 사이 간격] · fireP: 건물마다 불길 확률 · light: 창으로 드는 달빛(점광원 반경·세기·색)
  outside: { pExtra: .45, margin: 1.2, sill: 1.1, drop: 26, moon: [4, -10, 3.2], sky: [[.2, .25, .34], [.03, .04, .08]],
    layers: [[-24, [.045, .05, .07], 6, 22, 1.2], [-33, [.07, .08, .11], 8, 26, .8], [-44, [.1, .12, .16], 10, 30, .5]], fireP: .14,
    light: { r: 10, k: 1.3, c: [.55, .66, .95] },
    // [clublight] 다시 만든 풍경 (v8 원화): 모두 '보이는 기울기'(카메라에서 본 아래쪽 기울기 — 화면 위 끝 ≈ -.14, 창턱 ≈ -.45)로 놓음
    //  sky2 [지평선, 위] 색 · moonS [옆 기울기, 높이 기울기, 반지름 기울기] · spireS·bridgeS·decoS·leanS: 첨탑·다리·아르데코 첨탑·기운 탑의 옆 기울기
    //  layers2: z 깊이 · c 앞면 색 · haze 아래쪽 안개 색 · rim 지붕 달빛 테두리 · top 지붕 높이 기울기 범위 · win 창 크기(기울기) · lit 불 켜진 창 비율·litK 밝기 · steel 철골 · deco 아르데코 돌
    sky2: [[.15, .19, .29], [.03, .04, .085]], moonS: [.13, -.222, .03], spireS: -.2, bridgeS: .3, decoS: .02, leanS: -.13,
    layers2: {
      far:  { z: -75, c: [.17, .2, .28], haze: [.24, .28, .37], rim: [.3, .34, .44], top: [-.3, -.255], win: [.0028, .0035], lit: .05, litK: .45 },
      mid:  { z: -52, c: [.085, .1, .14], haze: [.16, .19, .26], rim: [.26, .3, .4], top: [-.35, -.28], win: [.004, .005], lit: .12, litK: .75, steel: [.07, .06, .06], deco: [.2, .21, .25] },
      near: { z: -34, c: [.035, .04, .055], haze: [.09, .1, .14], rim: [.2, .24, .33], top: [-.42, -.33], win: [.005, .0065], lit: .07, litK: .6, steel: [.09, .05, .04] },
      // [stairs] low: 탑 바로 아래 옥상들 (좁아진 계단 옆 허공 사이로 내려다보임 — 지붕 기울기 -.47~-.58 = 계단보다 10 m쯤 아래)
      low:  { z: -24, c: [.025, .028, .04], haze: [.06, .065, .09], rim: [.17, .2, .28], top: [-.58, -.47], win: [.006, .008], lit: .1, litK: .7, steel: [.08, .05, .04] },
    },
    shafts: { a: .2, c: [.55, .66, .95], n: 3 },   // 창으로 드는 달빛 줄기 (고품질): 밝기·색·수
  },
  cryptY: -1.0,         // 납골당 라운지 바닥 높이(m, 계단으로 내려감)
  camFollow: 3,         // 카메라가 층 높이를 따라가는 빠르기
  frontZ: 6.1,          // 앞쪽 가시 난간 z (화면 맨 아래 장식)
  // [cathedral] '고딕 성당을 개조한 클럽'으로 읽히게 (기획 2026-12-03 "고딕성당을 나이트로 꾸몄다는 느낌은 잘 나지 않는다") — 모두 판정 없는 장식
  //  고정 카메라는 뒤 벽을 화면 위쪽 띠로만 보므로, 걷는 길 바로 뒤(z -5.3 — 걷는 뒤 끝 -4.4보다 뒤)에 기둥 + 뾰족 아치 아케이드를 세워 화면 위 40%를 성당 건축으로 채움 (먼 군중은 아치 사이로)
  //  arc: 아케이드 — z 기둥 가운데 z · every 기둥 간격(m) · x0 첫 기둥(방 시작에서 m) · xs 기둥 자리 직접(방 기준 m) — 칸이 maxSpan보다 넓으면 아치 없이 트임(신랑 장미창·나르텍스 정문 앞) · w·d 기둥 폭·깊이 · apex 아치 꼭대기(안쪽) 높이 — 머리 위 트러스(화면에서 z -5.3의 높이 약 4.6 m를 가림) 아래로
  //   top 벽이 올라가는 높이(화면 위 밖) · low true = 납골당식 낮고 두꺼운 아치(사육장)
  //   slim = 가는 쌍기둥 회랑(거울 회랑) · skip [x0, x1] 기둥을 안 세우는 구간(방 기준 m) · 양끝은 방 사이 아치 통로 벽까지 반 아치
  //  glow: 기둥 앞 모서리 업라이트 빛줄(아래가 밝고 위로 사라짐) 세기 · soffit 아치 안쪽 테 빛 세기 · wash 기둥 업라이트 빛줄기 높이 배율
  //  win: 뒤 벽 뾰족 창 — w 폭 · sill 창턱 · k 유리 밝기 [최소, 최대] · topPad 화면 위 끝에서 내린 거리 · top 꼭대기 높이 직접 · alt 칸 하나 걸러(회랑 = 거울과 번갈아) / rose: 장미창 [반지름, 가운데 높이] · roseK 유리 밝기
  //  rooms[방]: arc(없으면 아케이드 없음) · rose: 장미창 x(방 기준 m, 여러 개 가능) · win: 그 방 창 덮어쓰기(pal 유리 색) · washPal: 기둥 업라이트 색   (신랑 뒤 벽은 NIGHTCLUB_ROOMS.nave.backZ -13 → -9.6으로 당김 — 그림 전용, 먼 군중 자리만 바뀜)
  cathedral: {
    glow: .3, soffit: .2, wash: 1.25, maxSpan: 5.2,
    up: { k: .75, h: 3.4 },   // 기둥·아치 테 돌 색에 구운 업라이트 (방 조명 색 × k, 바닥에서 h m 위로 사라짐 — 어두운 환경광에서도 성당 실루엣이 읽히게)
    stone: [0x48424f, 0x6a6374, 0x302b33, 0x463f48],   // 아케이드 돌 [몸, 밝은 테], 납골당 아치 [몸, 테]
    win: { w: 1.75, sill: 1.5, k: [.38, .72], topPad: .3 },
    rose: [1.3, 3.25], roseK: .62,
    // 거대한 석상 (기획 2026-12-03 '계단 배경이 재미없다 → 보스·여전사의 거대한 석상'): 여왕 숭배 신전
    //  stone: 돌 색 · up: 발치 업라이트 색(돌에 구움) · upK: 구운 세기 · eyeK: 눈·투구 창 빛 세기
    //  stair: 계단탑 석상 [x(계단 시작에서 m), 키 m, 종류('queen' 또는 'whip' = 계단마다 모히칸·단발·레게 순환), 바라보는 쪽, 발 높이(그 자리 계단 높이 기준 — 음수 = 우물 속 받침에 서서 머리가 화면 위 끝 아래로 옴)]
    statue: { stone: 0x4a4450, up: 'red', upK: .5, eyeK: 1.3,
      stair: [[2.9, 4.3, 'whip', 1, -.5], [7.2, 5.4, 'queen', 1, -1.7], [11.4, 4.3, 'whip', -1, -.5]] },
    banner: { every: 2, y: [2.75, 4.3], w: .74 },   // 기둥 앞 걸개: 몇 기둥마다 · 높이 범위 · 폭
    portal: { orders: 4, hw: 2.15, step: .26, spring: 1.6, apex: 3.9, door: 2.0 },   // 나르텍스 정문: 아치 테 겹 수 · 바깥 반폭 · 겹마다 좁아지는 폭 · 어깨·꼭대기 높이 · 철문 높이 (트러스에 가리지 않게 4 m 아래)
    parapet: { h: .5, open: .16, k: .5 },
    pews: { x0: 1.6, gap: 1.15, z: [-9.4, -6.9] },   // 런웨이 옆 신자석: 첫 의자(방 기준 m) · 간격 · z 범위
    pulpit: { x: 5.0, z: -6.4, h: 1.25 },             // 신랑 설교단(고고 단): x(방 기준 m) · z · 잔 바닥 높이   // 앞 가시 난간 아래 돌 난간벽: 높이 · 뾰족 구멍 폭 · 구멍 속 붉은 빛
    rooms: {
      narthex:  { arc: { z: -5.3, xs: [-12.5, -8, -3.5, 1.0, 7.0], w: .9, d: .6, apex: 4.55 } },
      nave:     { arc: { z: -5.3, xs: [4.2, 12.4, 16.6, 20.8], w: 1.0, d: .62, apex: 4.55 }, rose: [8.3] },   // 왼쪽 트인 칸 = 장미창 (가운데는 주 조명 고리·미러볼이 가림)
      bar:      { arc: { z: -5.3, every: 4.8, x0: 2, w: .8, d: .56, apex: 4.55 } },
      runway:   { arc: { z: -5.3, every: 4.5, x0: 3.0, w: .9, d: .6, apex: 4.55 } },
      kennel:   { arc: { z: -5.3, every: 3.0, x0: 1.35, w: .62, d: .62, apex: 3.15, low: true, top: 6.2 } },
      cloister: { arc: { z: -5.45, every: 2.6, x0: 1.3, w: .5, d: .5, apex: 4.5, slim: true }, win: { sill: 1.0, top: 4.0, w: 1.3, pal: ['ice'], k: [.5, .85], alt: true }, washPal: ['ice', 'violet'] },
      vip:      { arc: { z: -5.3, every: 5.0, x0: .5, w: .95, d: .6, apex: 4.55 } },
      apse:     { arc: { z: -5.3, xs: [5.2, 26.8], w: 1.1, d: .7, apex: 4.55 } },   // 오르간 양옆 끝 기둥만 (가운데는 트임) — 장미창은 오르간 가운데 아치 속(NIGHTCLUB.organ.rose, 유리가 빛남; 뒤 벽 장미창은 트러스·관 스피커에 가려 뺌)
    },
  },
  portal: { w: 1.3, backZ: -5.1, frontZ: 6.3, h: 6.8, rib: [5.3, 6.8], fadeZ: .5, fadeA: .18, fadeR: 3.2 },   // 방 사이 아치 통로: 기둥 폭, 뒤 기둥 앞면 z, 앞 기둥 z, 높이, 머리 위 아치 띠 높이(아래·위)
  //  [ncread] fadeZ: 아치 띠 중 이 z보다 앞쪽 + 앞 기둥은 '앞 가림막' — 캐릭터가 fadeR m 안에 있으면 불투명도 fadeA까지 흐려짐 (화면 앞을 가리던 검은 기둥)
  truss: { y: 5.05, z: -2.9 },   // 머리 위 조명 트러스 높이·z (무빙 라이트가 매달림)
  // [organ] 보스방(앱스) 오르간·DJ 제단 (원화 docs/art/nightclub/v4_bg_organ.webp · v5_organ_moods.webp · boss_room_pick.webp)
  //  고정 카메라는 뒤 벽(z -12)의 바닥에서 약 4.5 m까지만 보므로 원화 실루엣(첨탑·가운데 뾰족 아치+네잎 장식·계단식 파이프 탑)을 그 안에 눌러 담음. 높이는 방 바닥 기준(m)
  //  z: 파이프 면 z · w: 틀 반폭 · base: 파이프 발(아래 틀 윗면) 높이
  //  towers: 파이프 탑 [가운데 x(양쪽 대칭은 sym), 반폭, 파이프 수, 가운데 파이프 꼭대기, 양끝으로 낮아지는 양, 파이프 폭, 앞으로 민 z, sym]
  //  arch: 가운데 뾰족 아치 [반폭, 어깨 높이, 꼭대기 높이] · rose: 아치 속 네잎 장식 [높이, 반지름] · gables: 옆 탑 위 작은 뾰족 틀 [x, 반폭, 어깨, 꼭대기]
  //  spires: 첨탑 기둥 [x, 반폭, 기둥 높이, 첨탑 끝 높이] (양쪽 대칭)
  //  ray: 뒤 역광 빛살 [중심 높이, 빛살 수, 길이(m), 굵기 시작·늘어남] · glow: 분위기별 밝기 back(흰 빛살·파이프 흰 심, 더하기)·up(파이프 밑 붉은·보라 빛, 더하기), lite: 가벼운 경로 배율
  //  beamHQ: 고품질 빛살 판 [수, 밝기] · fanLite: 가벼운 경로 부채 빛 밝기 · light: 보스 분위기 오르간 점광원 [높이, z, 반경, 세기] (고품질·가벼운 경로)
  //  altar: DJ 제단 [반폭, 높이, 뒤 z, 앞 z] · deck: 데크 [반폭, 높이, 뒤 z, 앞 z] · stair: 양옆 계단 [안쪽 x, 바깥 x, 칸 수, 앞 z]
  //  gargoyle: 날개 가고일 [x, z, 받침 높이(바닥에서), 크기] (계단과 큰 관 스피커 사이) · coffins: 관 스피커 [x, 앞 z, 높이, 폭, 스피커 수] (양쪽 대칭)
  organ: {
    z: -10, w: 5.45, base: 1.1,
    towers: [[0, 1.3, 9, 2.7, .38, .23, 0, 0], [2.6, .82, 6, 2.38, .28, .21, .08, 1], [4.4, .62, 5, 2.06, .22, .19, .16, 1]],
    arch: [1.42, 2.35, 3.2], rose: [2.86, .3], gables: [[2.6, .9, 2.45, 2.82], [4.4, .72, 2.12, 2.4]],
    spires: [[1.55, .16, 2.35, 3.15], [3.58, .15, 2.18, 2.85], [5.25, .22, 1.95, 2.75]],
    ray: { y: 1.9, n: 15, len: 8, w0: .06, dw: .075 },
    glow: { back: { party: .03, alarm: .02, boss: 1 }, up: { party: 1, alarm: .75, boss: .1 }, lite: { back: 1.15, up: 1.1 } },
    beamHQ: { n: 12, a: .1 }, fanLite: .05,
    light: { hq: [4.5, -9.5, 10, .2], lite: [4, -8, 10, .45] },
    altar: [2.9, 1.0, -9.5, -7.7], deck: [1.45, .42, -8.75, -7.85], stair: [3.0, 4.15, 8, -6.85],
    gargoyle: [4.85, -8.7, 1.35, 1.7],
    coffins: [[6.35, -8.4, 3.1, 1.55, 3], [8.3, -9.5, 2.3, 1.15, 3]],
  },
  // 구조물 색 (숯빛 돌·검은 녹슨 철·젖은 판석·검은 대리석)
  color: {
    stone: 0x36323b, stoneHi: 0x45404c, stoneDark: 0x221f26, mortar: 0x0f0e12,
    steel: 0x1f1e23, rust: 0x4a3127, iron: 0x2a2629,
    flag: 0x2a282e, flagHi: 0x3c3c3f, flagDark: 0x1e1e21, seam: 0x0b0a0d,   // [torch] 판 색 무채색 회색 쪽으로 (예전 flagHi 0x35333a · flagDark 0x1b1a1f)
    marble: 0x141318, vein: 0x4d4955, glassBase: 0x0d0c12, glassFrame: 0x2a2830,
    grate: 0x232025, grateHole: 0x070608,
    velvet: 0x4c0c16, velvetDark: 0x2a060c, wood: 0x2a1b16, brass: 0x6b5a3a, bone: 0x7e7466, skull: 0x9a8e7c,
    pipe: 0x8c8a92, pipeDark: 0x4a4850, chrome: 0x7c7a84, rope: 0x6a0a14,
    dried: 0x3a0c10,
  },
  // 빛 색 (선명 — 빛줄기·웅덩이·네온 전용)
  glow: { magenta: [1, .12, .72], violet: [.58, .2, 1], cyan: [.1, .85, 1], red: [1, .08, .1], white: [1, .97, .92], amber: [1, .6, .22], ice: [.6, .8, 1] },
  // 실내 조명·안개 (바이옴 값을 덮어씀): 아주 어두운 성당 — 빛은 거의 조명 기구에서
  env: { name: '지옥 나이트클럽', sky: [.025, .02, .04], fog: [.05, .035, .07], fogNear: 18, fogFar: 58, hfog: [.32, 1.4], heroLight: 1.25,
         light: { sky: [.34, .3, .42], ground: [.14, .11, .17], sun: [.26, .22, .3] }, particles: null, blood: { k: 1.1, floor: 1.2 } },
  // 분위기별 환경광 배율·네온 밝기 (party 평소 / alarm 구역 잠김 / boss 오르간 흰 역광) · fade: 바뀌는 빠르기
  mood: {
    party: { amb: [.8, .78, .86], neon: 1, fade: 1.6 },   // [fightlit] 평소엔 조금 어둡게 분위기 (예전 [1, 1, 1])
    alarm: { amb: [1.35, 1.12, 1.12], neon: .5, fade: 2.5, spin: 2.6, flash: 2.2, flashDim: .88 },   // [fightlit] 2026-12-03 사용자 '싸울 때 어두워져 안 보임 → 싸울 때 밝게': 전투 구역은 더 밝게(예전 [1.15, .55, .6] — 붉게 어두워졌음), 붉은 기운은 살짝만 · flashDim: 점멸할 때 어두워지는 정도(예전 .55)   // spin: 경광등 회전(rad/s), flash: 붉은 점멸(번/초)
    boss: { amb: [1.2, 1.2, 1.3], neon: .35, fade: 1.2 },
  },
  // 무빙 라이트: 머리 높이(층 기준), 빛줄기 바닥 반지름(안/밖), 불투명도, 흔들림 폭(x·z m), 속도, 빛 웅덩이 반지름·불투명도, 점광원 반경·세기·최대 수
  spot: { y: 4.85, cone: .45, coneOuter: 1.0, alpha: .2, alphaOuter: .07, sweep: [2.8, 3.0], speed: [.3, .65], pool: 1.2, poolA: .36, lightR: 5.2, lightK: 1.35, maxLights: 5 },
  laser: { r: .022, alpha: .8, speed: [.4, 1.0] },
  mirrorBall: { r: .42, y: 4.4, dots: 90, dotsLite: 40, spin: .55, size: .07 },
  frenzy: { perKill: .08, perCrowd: .15, decay: .02, max: 1 },   // 광기(방 안 학살이 곧 파티): 적 처치·관객이 죽을 때 오름, 초당 줄어듦 → 춤 박자·조명 흔들림이 빨라지고 높으면 섬광
  strobe: { from: .6, rate: 8, k: .5 },   // 광기가 from을 넘으면 흰 섬광(번/초, 세기)
  bpm: 137,             // 춤·조명 박자 = 스테이지 곡 BPM (2026-12-03 audio/bgm/nightclub.mp3, 예전 임시 128)
  sparks: { rate: 70, rateLite: 22, life: 1.5, size: .05 },   // 보스 방 쏟아지는 불꽃 (초당 수)
  fog: { cards: [[-7.6, .1], [-10.8, .16]], h: 5.5 },   // 반투명 안개막 [z, 불투명도] (고품질만)
  wash: { every: 3.6, h: 3.4, w: .8, alpha: .1, refl: 2.6, reflA: .13 },   // 뒤 벽 업라이트: 간격(m)·빛 높이·폭·불투명도, 젖은 바닥에 비친 줄 길이·불투명도 (반사는 고품질만)
  lite: { reflections: false, outerCone: false, fog: false, crowdMul: .35, edgeMul: .6 },   // 가벼운 화면(그래픽카드 없음): 젖은 바닥 반사 줄무늬·바깥 빛줄기·안개막 생략, 군중 수 배율
  // [clublight] 고품질 화면 조명 (2026-12-02 사용자 '조명이 가짜 같다·바닥이 원화와 다르다·셰이더'): 어두운 환경광 + 픽셀마다 계산하는 진짜 스포트라이트
  //  + 젖은 돌 바닥(gl.js clubFloor: 판석 무늬·정반사·빛 줄무늬 반사) + 더하기 혼합 빛줄기·레이저·빛망울. 가벼운 화면은 예전 방식 그대로
  clublight: {
    amb: .8, sun: .08,           // 환경광·해 배율 (어둡게 해야 조명이 삶 — 해 그림자(트러스 줄무늬)도 거의 없어짐)
    pointK: 2.4, spec: .7,       // 점광원 세기 배율(새 감쇠: 가까울수록 확 밝음), 젖은 바닥 정반사 세기
    spotK: 4, spotR: [.55, 1.5], spotRange: 1.9,   // 스포트라이트 세기, 바닥에 닿는 안쪽·바깥 반지름(m), 도달 거리(렌즈~바닥 거리의 배)
    beam: { rad: 1.4, a: .8, tail: .65, haze: .85, lens: .26, lensA: 1.2, motes: 12,
      wide: 1.5, skirt: .07, halo: 1.5, haloA: .2 },   // [ncread] 안개에 흩어진 빛: 판 폭 배율(심 폭은 그대로)·넓은 옅은 번짐 세기 / 기구 둘레 빛무리 반지름(m)·밝기   // 빛줄기 판: 바닥 쪽 반폭(m)·밝기·끝 밝기(렌즈 1 대비)·안개 결 / 렌즈 빛망울 반지름·밝기 / 빛줄기마다 먼지 수
    laser: { w: .1, a: .85, dot: .2 },   // 레이저 판 반폭(m, 흰 심은 셰이더가 아주 가늘게)·밝기·끝 점 빛망울 반지름
    wash: { a: .32, h: 3.6 },     // 뒤 벽 업라이트 빛줄기 밝기·높이
    refl: { spot: 1.1, wash: .7, fixed: 1.0 },   // 젖은 바닥에 비친 줄무늬 세기: 무빙 라이트 렌즈 · 업라이트 · 고정된 것(네온·창·촛불)
    // [tame] 무빙 라이트 눈부심 줄이기 (2026-12-03 사용자 "색상 스포트라이트가 너무 강렬해서 캐릭 움직임 파악에 방해 · 흰색 조명은 지나치게 강해서 눈이 부시다")
    //  beam: 빛줄기 판·기구 빛무리 밝기 배율 · lens: 렌즈 빛망울 배율 · light: 바닥·캐릭터에 닿는 스포트라이트 세기 배율
    //  white: 흰빛일수록 더 줄이는 정도 (흰색 ≈ ×.5, 청록·자홍은 거의 그대로) · strobe: 광기 흰 섬광 배율
    tame: { beam: .5, lens: .45, light: .65, white: .55, strobe: .35, pool: .7, focus: .45 },   // pool: 바닥 빛 웅덩이 판 · focus: 층 주인 핀 조명(빛이 한 사람에게 모여 하얗게 뭉침) 동안 추가 배율
    heroLight: 1.1,               // 주인공 주변 빛 배율 (환경광을 낮춘 만큼 주인공·근처 적이 읽히게)   [keylight] 1.9 → 1.1 (가운데 주 조명이 대신 — 주인공 둘레만 밝은 '따로 노는' 느낌을 줄임)
    rim: .55,                     // 캐릭터 윤곽 빛을 가까운 조명 색으로 물들이는 정도
    fog: { party: [.15, .085, .2], alarm: [.18, .04, .07], boss: [.17, .16, .19] },   // [ncread] 더 밝은 색 안개 (예전 [.05, .028, .07] — 먼 곳이 검정 대신 색 안개로 녹게)   // 분위기별 바닥 안개 색 (낮고 먼 곳일수록 짙게 — gl.js 바닥 먼지 안개)
    hfog: [.45, 1.7],             // 바닥 안개 세기·높이(m)   ([ncread] post: 빛 번짐 1.3 → 1.5(몽환적으로), 문턱 .6 → .7(밝아진 캐릭터는 번지지 않게))
    // [ncread] 캐릭터 읽힘 (2026-12-03 사용자 "적 캐릭들이 너무 안보인다"): 캐릭터만 채움 빛 + 카메라 쪽 키 라이트 + (적만) 붉은 자홍 윤곽
    //  amb·key·rim: 색 · hero/foe/corpse/crowd: [채움 배율, 키 라이트 배율, 적 윤곽 세기, 받은 조명 배율] — 관객(crowd)은 어둡고 납작하게(배경처럼)
    //  flash: 맞은 순간 색 (다른 스테이지는 흰색 75% — 나이트클럽은 반만 물들여 자세가 보이게)
    //  cap: 캐릭터가 받은 조명(×배율 뒤)의 상한 — 핀 조명·주인공 빛 속에서 하얗게 날아가지 않게
    //  [keylight] 가운데 주 조명이 캐릭터를 비추므로 채움·키 라이트를 줄임 (예전 hero [1, 1, 0, .6] · foe [1.05, 1.05, .55, .6] · crowd [.2, .16, 0, .35]) — 채움은 방 가장자리에서 까맣게 되지 않을 만큼만
    actor: { amb: [.26, .23, .3], key: [.34, .31, .29], rim: [1, .14, .42], cap: .8,
      hero: [.55, .35, 0, .7], foe: [.65, .4, .32, .7], corpse: [.45, .25, 0, .55], crowd: [.18, .08, 0, .38],
      flash: [1, .86, .8, .34] },
    // [keylight] 방 가운데 주 조명 (2026-12-03 기획 "클럽내부에 한가운데 주 조명 · 스테이지 가운데는 더 밝게 · 주인공·동료가 배경과 동떨어진 느낌"):
    //  전투 구역 한가운데 위의 크고 부드러운 흰 빛 — 바닥·벽·캐릭터를 똑같이 비춤 (gl.js keyLight, 고품질·가벼운 화면 둘 다). 캐릭터만 따로 비추던 채움·키 라이트는 줄임
    //  y: 기구 높이(층 바닥 위 m) · toCam: 기구를 카메라 쪽(+z)으로 치우침(m, 얼굴·앞면이 빛을 받게) · z: 바닥 빛 웅덩이 중심 z · rx·rz: 웅덩이 x·z 반경(m, 가우스 — 가장자리로 부드럽게)
    //  wrap: 면이 기구를 등져도 받는 양(큰 광원이라 부드럽게) · actor: 캐릭터가 받는 배율(받은 빛 배율 uAct.w에 곱함 — 주인공·적 = 1, 관객 ≈ .6)
    //  hostile: 적 윤곽 중 붉은 자홍 비율 (나머지는 근처 조명 색 — 스티커처럼 보이지 않게) · follow: (안 씀 — [keyfix] 기구는 방 구역 가운데에 고정) · speed: 따라가는 빠르기
    //  c·k: 분위기별 색·세기 (파티 = 따뜻한 흰색, 경보 = 어둡고 붉게, 보스 = 차가운 흰 역광 — boss는 기구가 오르간 쪽(bossZ)으로 물러나 뒤에서 비춤)
    //  rooms: 방 종류별 세기 배율 (계단탑은 0 — 좁은 계단은 철문·달빛 조명)
    //  rig: 보이는 기구 (트러스 고리 반지름·높이 오프셋·렌즈 수, skip = 기구를 안 그리는 방 — 앱스는 오르간, 계단탑은 석상을 가리지 않게) · cone: 안개 속 부드러운 빛기둥 (판 반폭(m)·밝기·끝 밝기) · halo: 기구 빛무리 반지름·밝기
    key: { y: 6.2, toCam: 2.6, z: .3, rx: 6.0, rz: 4.6, wrap: .38, actor: 1.67, hostile: .4, follow: 2.5, speed: 1.6, bossZ: -3.2,
      c: { party: [1, .9, .78], alarm: [1, .84, .76], boss: [.9, .94, 1] }, k: { party: 1.0, alarm: 1.9, boss: .6 },   // [fightlit] 평소 1.0(예전 1.5) · 싸울 때 1.9(예전 .85 붉게 어둡게) — 싸울 때 무대 가운데가 환해짐
      rooms: { narthex: .7, nave: 1, bar: .95, runway: 1, kennel: .95, crypt: .9, cloister: .9, vip: .95, apse: 1, stair: 0 },
      rig: { r: 1.5, dy: -1.25, lamps: 8, skip: ['apse', 'narthex', 'stair'], crown: { iron: [.075, .065, .07], iron2: [.11, .09, .085], wax: [.62, .56, .46], flame: 1.3 } }, cone: { rad: 4.2, a: .16, tail: .9 }, halo: { r: 2.0, a: .1 } },   // [indoorvis] rig.crown: 쇠 촛대 왕관 샹들리에 색(연철 둘·초)·촛불 밝기
    // [ncread] 배경 채움 빛 (2026-12-03 기획 "배경 라이팅도 조금 수정 · 지나치게 어둡게만 하지 말고"): 분위기별 차가운 보라 회색 — 어두운 곳에서도 돌·아치·트러스가 읽히게
    fill: { party: [.27, .23, .36], alarm: [.42, .32, .36], boss: [.3, .29, .34] },   // [fightlit] 싸울 때 배경 채움 빛도 밝게 (예전 party [.3, .26, .4] · alarm [.36, .16, .2])
    // [ncread] 자욱한 색 안개 ("포그가 자욱한 환경 · 빛이 몽환적으로 퍼지게"): 거리만큼 짙어지는 공기 안개 + 바닥에 고인 안개 + 가까운 조명 색 산란, 천천히 흐름
    //  density: 공기 안개 밀도(1/m) · near: 시작 거리(m, 카메라~길 ≈ 12) · ground·groundH: 바닥 안개 세기·높이 · max: 최대 · scatter: 조명 색 산란 세기 · drift: 흐름 빠르기 · onActor: 캐릭터에 끼는 배율(옅게)
    haze: { density: .035, near: 9, ground: .3, groundH: 1.3, max: .75, scatter: .3, drift: .3, onActor: .3 },
    post: { bloom: 1.5, bloomThreshold: .7, grade: { contrast: 1.1, saturation: 1.15, vignette: .62, lift: [-.006, -.008, -.004] } },   // 빛 번짐(네온·렌즈가 번지게 문턱을 낮춤) · 깊은 검정·선명한 빛 색
    // [clublight-lite] 가벼운 화면(그래픽카드 없음·renderer.software)에도 같은 조명을 켬: 셰이더 스포트라이트 수 · 젖은 바닥 반사 줄무늬 수 (픽셀마다 도는 반복 — 비용),
    //  후처리가 없으니 픽셀 셰이더 끝에서 하는 색 보정 (k = 밝기 배율 — 빛 번짐이 없는 만큼 조금 밝게)
    //  on: 끄면 예전 가벼운 그림 · spots/refl: 셰이더 스포트라이트·반사 수(0 = 대신 값싼 판) · streaks: 바닥에 눕힌 반사 줄무늬 판 수
    //  pool·poolA: 빛 웅덩이 판 반지름(m)·밝기 · poolLights·poolLightR·poolLightK·poolLightY: 빛 웅덩이 위 색 점광원 수·반경·세기·바닥 위 높이 (캐릭터가 조명 색을 받음)
    //  streak: 반사 줄무늬 판 길이(m)·뒤로 뻗는 비율·반폭·밝기 · laserW·laserCore: 레이저 판 폭 배율·흰 심 날카로움
    //  amb·pointK: 환경광 배율(고품질 amb에 곱함)·점광원 세기 배율 (가벼운 화면은 값싼 예전 감쇠라 고품질과 밝기를 맞춤)
    //  [ncread] actor·haze: 위 고품질 값 덮어쓰기 · fill: 배경 채움 빛 (톤 매핑이 없어 조금 낮게) · beamA: 빛줄기 밝기 배율 (넓힌 판이 겹쳐 하얗게 뭉치지 않게) · wide: 빛줄기 판 폭 배율 · halo·haloA: 기구 빛무리 반지름·밝기 (빛 번짐 대신 — 둘 다 화소 비용이라 고품질보다 작게)
    //  가벼운 화면의 색 안개는 값싸게(gl.js clubFog: 직선 거리 안개 + 바닥 안개, 흐름·조명 색 산란 없음 — 산란은 픽셀마다 +17%라 뺌, 대신 빛 웅덩이 판·빛무리가 색을 퍼뜨림)
    // [mobperf] 휴대폰·태블릿(고품질 경로) 가벼운 설정 (2026-12-03 기획 "모바일에서 상당히 느리다" → 측정: 픽셀마다 스포트라이트 -23%, 반사 16개 -10%, 관객 -18%, 횃불 점광원 -10%)
    //  on: 켜기 · spots: 셰이더 스포트라이트 수(0 = 가벼운 화면처럼 바닥 빛 웅덩이 판으로) · poolLights: 빛 웅덩이 대신 점광원 수 · refl: 셰이더 바닥 반사 수(나머지는 눕힌 줄무늬 판)
    //  torchLights: 횃불 점광원 수 · group: 길가 손님 무리 사람 수 · farModels: 먼 군중 중 진짜 모델로 그리는 앞줄 수
    mobile: { on: true, spots: 0, poolLights: 2, poolLightK: .35, poolA: .55, refl: 4, torchLights: 2, group: [1, 2], farModels: 4 },   // poolLightK·poolA: 가벼운 화면 값에 곱함 (고품질은 빛 번짐·톤 매핑이 있어 그대로면 너무 진함)
    lite: { on: true, spots: 0, refl: 0, streaks: 10, grade: { k: 1.0 }, amb: 1.35, pointK: 2.0,
      beamA: .85, wide: 1.2, halo: .8, haloA: .3, actor: { amb: [.24, .21, .29], key: [.36, .33, .3], cap: 1.0, hero: [.5, .32, 0, .7], foe: [.6, .38, .3, .7], corpse: [.45, .25, 0, .55], crowd: [.18, .08, 0, .4] },   // [keylight] 채움·키 라이트를 줄임 (예전 hero [1, 1, 0, .62] · foe [.95, .95, .45, .55])
      key: { k: { party: .95, alarm: 1.75, boss: .6 }, cone: null },   // [fightlit] 가벼운 화면도 평소 어둡게·싸울 때 밝게 (예전 party 1.35 · alarm .8)   // [keylight] 가운데 주 조명 덮어쓰기 (톤 매핑이 없어 조금 낮게 · 큰 빛기둥 판은 화소 비용이 커서 뺌, 빛무리만)
      haze: {}, fill: { party: [.23, .2, .3], alarm: [.36, .27, .3], boss: [.26, .25, .3] },   // [fightlit]
      pool: 2.2, poolA: .75, poolLights: 4, poolLightR: 3.2, poolLightK: 1.1, poolLightY: 1.2,
      streak: { len: 2.6, back: .25, w: .14, a: .55 }, laserW: 1.5, laserCore: 26,
      floor: { grain: .35, grainSlab: .22, wet: .85, dried: [1.12, .8, .8], dirt: [1.05, .8, .55], straw: [1.25, 1.05, .6], strawP: .965 },   // 바닥 정점색에 굽는 것: 결 세기(grainSlab: [torch] 돌 판 — 부드러운 결만)·젖은 얼룩 세기·묵은 피 색 배율·사육장 흙·지푸라기 색 배율
    },
  },
};
// 층(방) 종류 — 테마·뒤 깊이·조명. backZ: 방 뒤 벽 z (그 앞이 먼 군중이 춤추는 넓은 바닥) · pal: 이 방 조명 색 · spots/lasers: 기구 수
//  floor: flag(젖은 판석) / marble(검은 대리석) / glass(빛나는 유리 타일 댄스 플로어) / crypt(낡은 판석) · crowd: 먼 군중 밀도(명/m) · edge: 길 가장자리 손님 무리 수
//  (crypt 납골당 라운지는 탑 구조(2026-12-02)에서 빠짐 — 코드·모양은 남겨 둠)
export const NIGHTCLUB_ROOMS = {
  narthex:  { name: '나르텍스 (입구)',          backZ: -8.5,  pal: ['red', 'amber'],               spots: 1, lasers: 0, floor: 'flag',   crowd: .5,  edge: 0 },
  nave:     { name: '1층 신랑 (댄스 플로어)',   backZ: -9.6,  pal: ['magenta', 'cyan', 'violet'],  spots: 5, lasers: 3, floor: 'glass',  crowd: 2.6, edge: 3, mirrorBall: true },
  bar:      { name: '측면 예배당 (긴 바)',      backZ: -8.2,  pal: ['magenta', 'violet', 'cyan'],  spots: 3, lasers: 2, floor: 'marble', crowd: .5,  edge: 2 },
  runway:   { name: '중앙 통로 (런웨이)',       backZ: -11.5, pal: ['magenta', 'cyan', 'white'],   spots: 6, lasers: 2, floor: 'flag',   crowd: 2.0, edge: 2 },
  kennel:   { name: '애완 예배당 (사육장)',     backZ: -9,    pal: ['red', 'amber', 'magenta'],    spots: 3, lasers: 0, floor: 'flag',   crowd: .8,  edge: 2 },
  crypt:    { name: '납골당 라운지',            backZ: -8.5,  pal: ['red', 'violet'],              spots: 3, lasers: 1, floor: 'crypt',  crowd: 1.0, edge: 2 },
  cloister: { name: '거울 회랑',                backZ: -6.8,  pal: ['violet', 'cyan'],             spots: 3, lasers: 2, floor: 'marble', crowd: .3,  edge: 2 },
  vip:      { name: '성가대석 라운지 (트리포리움)', backZ: -9, pal: ['red', 'violet'],             spots: 3, lasers: 1, floor: 'marble', crowd: .6,  edge: 2 },
  stair:    { name: '계단탑',                   backZ: -6.6,  pal: ['amber', 'red'],               spots: 0, lasers: 0, floor: 'flag',   crowd: 0,   edge: 1 },
  apse:     { name: '꼭대기 층 오르간 다락 (DJ 제단)', backZ: -12, pal: ['white'],                 spots: 6, lasers: 0, floor: 'marble', crowd: 1.4, edge: 2, organ: true },
};
// 파트 (nightclub.js assembleNightclub가 이어 붙임) — '사망유희'식 탑 (2026-12-02 사용자): 층 하나 = 넓은 전투 방 하나(러시 2~3웨이브 + 층 주인),
//  다 깨면 계단 철문이 열리고 계단탑(stair)으로 한 층(NIGHTCLUB.floorH m) 올라감 → 꼭대기 층 = 오르간 다락 보스 방
//  좌표는 파트 안 x(m). room: 방 테마(NIGHTCLUB_ROOMS) · zone: 전투 구역(cx 화면 고정 중심, trig 들어서면 잠기는 x) · rise: 이 파트를 지나며 오르는 높이(계단탑)
//  steps: [[x0, x1, 'run'|'down']] 방 안 계단 (런웨이 무대) · grate: 전기 쇠창살 함정 후보 자리 [[x, z]] (드물게만 씀) · waves: 웨이브 묶음(NIGHTCLUB_WAVES.rooms) — 없으면 층 단계 기본
export const NIGHTCLUB_PARTS = {   // 방 길이는 잠긴 화면보다 조금 넓게 · 구역 중심은 오른쪽으로 — 잠긴 화면 오른쪽 끝에 다음 계단 입구(철문)가 걸쳐 보이게
  narthex:  { len: 10, room: 'narthex' },                                            // 1층 입구 (시작 자리)
  nave:     { len: 25, room: 'nave',     zone: { cx: 14.6, trig: 8 }, grate: [[8, 2.6], [20, -2.2]] },
  bar:      { len: 24, room: 'bar',      zone: { cx: 14, trig: 6 }, grate: [[17, 2.8]] },
  runway:   { len: 25, room: 'runway',   zone: { cx: 14.6, trig: 6.5 }, steps: [[2.4, 4.0, 'run'], [22.5, 24.1, 'down']] },
  kennel:   { len: 24, room: 'kennel',   zone: { cx: 14, trig: 6 }, waves: 'kennel', grate: [[6, 2.4], [18, -2.4]] },
  cloister: { len: 24, room: 'cloister', zone: { cx: 14, trig: 6 } },
  vip:      { len: 24, room: 'vip',      zone: { cx: 14, trig: 6 }, grate: [[17, 2.2]] },
  stair:    { len: 14, room: 'stair', rise: true },                                // 계단탑: 철문(아래 층 구역을 깨면 열림) → 한 층 오름
  apse:     { len: 30, room: 'apse',     zone: { cx: 16, trig: 11, boss: true } },
};
// 조립 규칙: [나르텍스 + 신랑](1층) → 계단 → 가운데 층 mid개(바·런웨이·사육장·거울 회랑·성가대석 중 겹치지 않게 무작위 순서) → 계단 → 꼭대기 오르간 다락(보스)
//  mid: 가운데 층 수 범위 · midW: 그 무게 · pGrate: 후보 자리마다 전기 쇠창살을 둘 확률 · maxGrates: 한 판 최대 (사용자 '함정보다 넓은 공간' → 드물게)
export const NIGHTCLUB_ASSEMBLY = { mid: [3, 4], midW: [.45, .55], side: ['bar', 'runway', 'kennel', 'cloister', 'vip'], pGrate: .15, maxGrates: 2 };
// 웨이브 [ncfoes] (2026-12-03 '신규 캐릭 적용': 채찍 여전사·전류 폭탄수·애완 인간돼지로 바꿈 — 적 AI는 js/nightclub_foes.js, 수치 NIGHTCLUB_FOES)
//  floors[층 번호 0~4] = 변형 목록, 변형 = 웨이브 목록, 웨이브 = 적 종류 목록 — 층이 올라갈수록 어려움 (사망유희). 대부분 여자와 돼지
//  nc_mohawk 모히칸(빠른 연타) · nc_bob 단발(긴 채찍) · nc_dreads 레게(무거운 내려치기·감아 당기기) · nc_shocker 전류 폭탄수 · nc_pig / nc_pigring 애완 인간돼지(입마개 / 코뚜레)
//  rooms[방]: 그 방 전용 웨이브 (층 번호로 고름, 없으면 floors) — 사육장(kennel)은 돼지가 많음 · boss: 꼭대기 층 보스 구역 웨이브 목록 (호위 → 보스)
//  masters[방]: 층 주인(그 층 마지막 웨이브에 혼자 등장 + 조명이 입장에 모임 + 작은 이름표). type = 적 종류(ENEMIES), plan = 기획(docs/art/nightclub/README.md 맨 아래)
export const NIGHTCLUB_WAVES = {
  floors: [
    [[['nc_mohawk', 'nc_bob', 'nc_pig'], ['nc_mohawk', 'nc_shocker', 'nc_bob', 'nc_pig']], [['nc_bob', 'nc_pigring', 'nc_mohawk'], ['nc_dreads', 'nc_mohawk', 'nc_shocker']]],
    [[['nc_mohawk', 'nc_bob', 'nc_pig', 'nc_pigring'], ['nc_shocker', 'nc_mohawk', 'nc_dreads', 'nc_pig']], [['nc_dreads', 'nc_pig', 'nc_pigring', 'nc_bob'], ['nc_shocker', 'nc_shocker', 'nc_mohawk', 'nc_bob']]],
    [[['nc_mohawk', 'nc_mohawk', 'nc_bob', 'nc_pig', 'nc_pigring'], ['nc_shocker', 'nc_dreads', 'nc_bob', 'nc_pig', 'nc_mohawk']], [['nc_dreads', 'nc_bob', 'nc_pig', 'nc_pigring', 'nc_shocker'], ['nc_mohawk', 'nc_mohawk', 'nc_shocker', 'nc_pig', 'nc_bob']]],
    [[['nc_dreads', 'nc_mohawk', 'nc_bob', 'nc_pig', 'nc_pigring', 'nc_shocker'], ['nc_shocker', 'nc_shocker', 'nc_mohawk', 'nc_dreads', 'nc_pig', 'nc_bob']], [['nc_bob', 'nc_bob', 'nc_pig', 'nc_pig', 'nc_shocker', 'nc_mohawk'], ['nc_dreads', 'nc_dreads', 'nc_pigring', 'nc_shocker', 'nc_mohawk']]],
    [[['nc_dreads', 'nc_mohawk', 'nc_mohawk', 'nc_bob', 'nc_shocker', 'nc_pig', 'nc_pigring'], ['nc_shocker', 'nc_shocker', 'nc_dreads', 'nc_bob', 'nc_pig', 'nc_pig', 'nc_mohawk']]],
  ],
  rooms: {
    kennel: [
      [[['nc_pig', 'nc_pigring', 'nc_pig', 'nc_bob'], ['nc_pig', 'nc_pig', 'nc_pigring', 'nc_dreads']]],
      [[['nc_pig', 'nc_pigring', 'nc_pig', 'nc_bob', 'nc_pig'], ['nc_pig', 'nc_pig', 'nc_pigring', 'nc_dreads', 'nc_mohawk']]],
      [[['nc_pig', 'nc_pigring', 'nc_pig', 'nc_pig', 'nc_bob', 'nc_shocker'], ['nc_pig', 'nc_pig', 'nc_pigring', 'nc_pigring', 'nc_dreads', 'nc_mohawk']]],
      [[['nc_pig', 'nc_pigring', 'nc_pig', 'nc_pig', 'nc_pigring', 'nc_bob', 'nc_shocker'], ['nc_pig', 'nc_pig', 'nc_pig', 'nc_pigring', 'nc_dreads', 'nc_bob']]],
      [[['nc_pig', 'nc_pigring', 'nc_pig', 'nc_pig', 'nc_pigring', 'nc_pig', 'nc_dreads'], ['nc_pig', 'nc_pig', 'nc_pig', 'nc_pigring', 'nc_pigring', 'nc_dreads', 'nc_shocker']]],
    ],
  },
  masters: {
    nave:     { type: 'nc_gate',     plan: '문지기 여전사 — 덩치 큰 체형 + 쇠사슬 채찍, 손님을 집어 던짐' },
    bar:      { type: 'nc_tamer',    plan: '레게머리 조련 대장 — 묶인 애완돼지 여럿을 한꺼번에 풀어 연속 돌진' },
    runway:   { type: 'nc_topmodel', plan: "흰 단발 '톱모델' — 런웨이 위를 걸으며 핀 조명, 아주 긴 채찍", walk: true },
    kennel:   { type: 'nc_champ',    plan: '챔피언 애완돼지 — 가시 갑옷 초대형 돼지, 벽까지 밀어붙이는 돌진' },
    cloister: { type: 'nc_twin',     plan: '모히칸 쌍채찍 — 두 손에 채찍, 빠른 연타' },
    vip:      { type: 'nc_captain',  plan: '폭탄수 대장 — 전기 폭탄 연발, 바닥 넓게 감전' },
  },
  boss: [['grunt', 'thrower'], ['queen']],   // [queen] 호위 한 무리 → 보스 '지옥 나이트클럽 여왕' (boss_queen.js)
};
export const NIGHTCLUB_TRIAL = { start: 'bat', boss: 'queen' };   // 시험 플레이 시작 무기 · 보스 종류(run.boss — 보스 곡·소개 화면)   // [queen]

// ================= [queen] 지옥 나이트클럽 여왕 (boss_queen.js, 2026-12-03 기획: '전류가 흐르는 쇠사슬 철구 → 감전 경직 / 점프해서 엉덩이로 깔아뭉개기') =================
// 거대한 근육질 여자(엉덩이가 유독 큼) + 긴 쇠사슬 끝의 가시 철구(등 배터리 전기가 흐름). 모든 공격은 예고(청록 깜빡 + 바닥 표시)와 응징 틈이 있음
// 모델 키 'queen'(chars_nightclub.js, 키 3.06 m × scale) — 도살자(2.52 m × 1.7 ≈ 4.3 m)와 비슷한 크기가 되게 1.45
ENEMIES.queen = { name: '지옥 나이트클럽 여왕', female: true, model: 'queen', hp: 950, speed: 2.0, scale: 1.45, ai: 'queen', attacks: ['qnSwing', 'qnSlam', 'qnSpin', 'qnButt', 'qnGrab', 'qnSwat'], scrap: [50, 50], poise: 34, boss: true };
// 공격 시간(초). 판정은 모두 boss_queen.js가 철구·엉덩이 위치로 직접 함(custom) — range/depth는 쓰지 않음
//  qnSwing 철구 휘두르기(앞쪽 넓은 부채꼴 — 물러나거나 등 뒤로) / qnSlam 머리 위 내려찍기(표시된 자리 + 전기 바닥, 철구가 박혀 응징 틈)
//  qnSpin 철구 돌리기(몸 둘레 고리 — 고리 안쪽 가까이는 안전, 걸어오며 몇 초) / qnButt 엉덩이 찍기(높이 뛰어 주인공을 따라오다 쿵 — 아래 몸은 납작, 충격파, 앉아서 응징 틈)
//  qnGrab 사슬 감기(철구를 라인으로 던져 감아 끌어옴 — J 연타로 풀림) / qnSwat 격노 때 길을 막는 관객·졸개를 철구로 쳐냄(주인공은 안 맞음)
export const QUEEN_ATTACKS = {
  qnSwing: { startup: 1.0,  active: .42, recovery: .85, dmg: 14, knock: 8,  anim: 'qnSwing', telegraph: true, custom: 'queen', bossFF: true, hitstop: .1,  shake: .2 },
  qnSlam:  { startup: 1.05, active: .16, recovery: 1.5, dmg: 17, knock: 7,  anim: 'qnSlam',  telegraph: true, custom: 'queen', bossFF: true, hitstop: .14, shake: .2 },
  qnSpin:  { startup: .85,  active: 3.0, recovery: 1.1, dmg: 6,  knock: 5,  anim: 'qnSpin',  telegraph: true, custom: 'queen', bossFF: true, hitstop: .05, shake: .1 },
  qnButt:  { startup: 1.75, active: .1,  recovery: 1.6, dmg: 20, knock: 9,  anim: 'qnButt',  telegraph: true, custom: 'queen', bossFF: true, hitstop: .16, shake: .3 },
  qnGrab:  { startup: .75,  active: 3.2, recovery: .7,  dmg: 15, knock: 8,  anim: 'qnGrab',  telegraph: true, custom: 'queen', hitstop: .1,  shake: .2 },
  qnSwat:  { startup: .3,   active: .14, recovery: .35, dmg: 40, knock: 9,  anim: 'qnSwat',  custom: 'queen' },
};
Object.assign(ATTACKS, QUEEN_ATTACKS);
// 거리·크기는 m (여왕 scale 1.45 기준 — 다른 배율이면 scale/1.45배)
// keep: 유지하는 거리 · turn: 뒤돌기 시간(초, 격노 땐 절반) · chainGap: 이어 쓰는 공격 사이 틈 · cool: 공격 뒤 다음 공격까지(초, 격노 땐 rage.cool배)
// pick: 공격 고르는 거리 near 이 안 = 엉덩이·돌리기 / mid 이 안 = 휘두르기·내려찍기 / grab 이보다 멀면 사슬 감기 / surround 이 안에 적대 둘 이상이면 돌리기
// armor·punish·track: 도살자와 같은 뜻 (BUTCHER 설명) — 예고 동안 버티는 피해, 연타 응징, 가만히 선 주인공 응징, 예고 동안 라인을 따라오는 속도
// ball: 철구 r 판정 반지름 · shockStun 철구에 맞은 주인공·펄리수가 감전돼 굳는 시간(초) · arcs 전기 불꽃 색
// swing: reach 철구가 그리는 원 반지름(= 바닥 부채꼴) · arc 부채꼴 반각(rad, 앞 = 0) · inner 이보다 가까운 몸은 안 맞음 · y 철구 높이
// slam: min/max 내려찍는 자리까지 거리 · hitR 철구 충격 반지름 · zone 전기 바닥(r 반지름 · dur 시간 · dmg 주인공 피해 · stun 경직) · stuck 박힌 철구를 빼는 시간(응징 틈) · stuckMul 그동안 받는 피해 배수
// spin: reach 도는 반지름 · band 판정 띠 두께(안쪽으로, 그 안쪽은 안전) · rps 초당 바퀴 · walk 걸어오는 속도 · hitGap 같은 몸을 다시 칠 간격 · hitMax 최대 · dizzyMul 끝난 뒤 받는 피해 배수
// butt: crouch 웅크림(초) · height 뛰어오르는 높이 · follow 공중에서 주인공을 따라오는 속도(m/s) · lockAt 착지 자리를 굳히는 시점(예고 비율) · crushR 엉덩이 아래(납작) · waveR 충격파(넘어짐) · waveDmg · sit 앉아 있는 시간 · sitMul
// grab: speed 던진 철구 속도 · range 최대 거리 · pull 끌어오는 최대 속도 · window 감긴 뒤 박치기까지 최소 시간(초 — 가까이서 감겨도 이만큼은 J 연타 틈, 7번이면 초당 4.4번) · mash J 연타 수(격노 rageMash) · mashDecay 연타 하나가 사라지는 시간 · tick/tickDmg 감긴 동안 감전 피해 · botEscape 펄리수가 스스로 풀리는 시간 · staggerMul 풀린 뒤 여왕이 받는 피해 배수
// rage: hp 이 비율 아래 격노 · atkSpeed · speed · cool · chain 이어 쓸 확률 · next 이어 쓰는 공격 · swatEvery 길 막는 관객·졸개를 치는 간격 · swatR 그 거리
//       minions 부를 졸개(없는 종류면 fallback — 나이트클럽 적이 합쳐지면 채찍 여전사가 나옴) · first 격노 순간 수 · summon/summonEvery 그 뒤 · maxMinions
// ring: 바닥 예고 표시 색(0~1) — warn 청록, bolt 전기 흰청, dark 바깥 검은 테, mark 착지·내려찍기 자리
export const QUEEN = {
  // [queen] 여왕 웃음 (사용자 2026-12-03 승인: Seed Audio 1.5 후보 1번 = audio/sfx/laugh/queen_laugh.mp3) — 격노할 때·엉덩이 찍기 착지 뒤·주인공이 감전됐을 때(가까이 있으면)
  //  rate 재생 속도 · vol 음량 · gap 다시 웃기까지(초) · shockR 주인공 감전을 보고 웃는 거리(m) · text 머리 위 작은 글씨
  laugh: { file: 'laugh/queen_laugh.mp3', rate: 1.0, vol: .95, gap: 5, shockR: 12, text: '오호호호!!' },
  keep: 3.0, turn: .35, chainGap: .15,
  pick: { near: 2.3, mid: 4.4, grab: 4.6, surround: 2.6 },
  cool: { qnSwing: [.6, 1.0], qnSlam: [.7, 1.1], qnSpin: [.9, 1.4], qnButt: [.8, 1.2], qnGrab: [.9, 1.3], qnSwat: [.3, .5] },
  armor: { windup: 70, flinchGap: 1.5, burst: 44, burstWin: 1.8, flinchCool: .3 },
  punish: { still: .9, near: 6 },
  track: { speed: 1.4, until: .7 },
  ball: { r: .55, shockStun: .7, arcs: [0x9fe8ff, 0xd8f6ff, 0x5ab8ff] },
  swing: { reach: 3.7, arc: 1.95, inner: .5, y: 1.0, overY: .9 },
  slam: { min: 1.6, max: 4.8, hitR: 1.15, zone: { r: 1.7, dur: 1.8, dmg: 6, stun: 1.0 }, stuck: 1.0, stuckMul: 1.35, stuckText: '철구가 박혔다' },
  spin: { reach: 2.9, band: 1.1, rps: 1.5, walk: 1.5, hitGap: .6, hitMax: 2, dizzyMul: 1.25, dizzyText: '휘청' },
  butt: { crouch: .45, height: 4.2, follow: 4.2, lockAt: .75, crushR: 1.5, waveR: 3.6, waveDmg: 5, sit: 1.25, sitMul: 1.4, sitText: '주저앉음' },
  grab: { speed: 15, range: 8.5, pull: 4.6, window: 1.6, mash: 7, rageMash: 9, mashDecay: .4, tick: .5, tickDmg: 2, botEscape: 1.0, staggerMul: 1.3, text: 'J 연타로 풀기', freeText: '풀려남' },
  rage: { hp: .5, atkSpeed: 1.2, speed: 1.3, cool: .6, chain: .7, next: { qnSwing: 'qnSlam', qnSlam: 'qnButt', qnButt: 'qnButt', qnSpin: 'qnSlam' },
          swatEvery: 2.5, swatR: 2.4, minions: ['nc_mohawk', 'nc_dreads'], fallback: ['humanpig', 'charger'], first: 2, summon: 2, summonEvery: 11, maxMinions: 3,
          banner: '지옥 나이트클럽 여왕 격노 — 배터리 과부하', summonText: '여왕이 부름' },
  ring: { n: 84, size: .12, warn: [.5, .95, 1], bolt: [.82, .95, 1], dark: [.04, .03, .05], mark: [1, .9, .55] },
  death: { shards: 46, zone: { r: 2.6, dur: 1.2 } },   // 죽을 때: 투구 유리 조각 수 · 배터리 과부하 전기 바닥(주인공 편은 안전)
};
GORE_BONUS.pancake = { label: '납작', v: 3 };   // [queen] 여왕 엉덩이에 깔려 납작해진 적·관객 — 작은 노란 골드 글씨
MUSIC.boss.queen = 'boss_queen';   // [queen] 여왕 전용 곡 (2026-12-03 사용자 Suno)
SCREAM.voice.queen = .8;             // [queen] 비명 목소리 높낮이 (여자지만 거구 — 조금 낮게)
BOSS_INTRO.queen = { img: 'img/boss/queen.png?v=20261213', tag: '성당 꼭대기 오르간 제단의 주인 — 전기 철구와 거대한 엉덩이' };   // [queen] 등장 일러스트 (2026-12-03, 원본 docs/art/boss/queen_1_src.webp, 생성 generate_queen.sh)
// 전기 쇠창살 함정 + 전기 바닥 (nightclub_lights.js spawnElectricZone — 다음 작업의 전류 폭탄도 이 함수를 씀)
//  grate: w×d 쇠창살, idle 쉼 → warn 예고(파란 불꽃·지지직) → shock 감전(그 위에 선 몸 경직) · 수치는 초·m
//  zone: 전기 바닥 기본값 — warn 예고 시간, stun 경직 시간(주인공·펄리수), dmg 주인공 피해, enemyDmg 적 피해, crowdDmg 관객 피해, tick 다시 감전시키는 간격, hitY 이보다 높이 뜬 몸은 안전
export const NIGHTCLUB_TRAPS = {
  grate: { w: 2.0, d: 1.4, idle: [3.5, 5.5], warn: 1.1, shock: 1.0 },
  zone: { warn: .6, stun: 1.1, dmg: 6, enemyDmg: 10, crowdDmg: 14, tick: .9, hitY: .35, knock: .4, arcs: 7 },
};
// 관객(춤추는 손님 — nightclub_crowd.js): 검은 라텍스 전신 슈트 남·녀 두 종류. 공격하지 않지만 모든 공격에 휘말려 죽음 (도망치지 않고 계속 춤)
//  models: 모델 키 → 그 모델을 못 만들 때만 쓸 대신 모델 (진짜 모델 dancer_m·dancer_f는 chars_nightclub.js)
//  edgeZ: 길 가장자리 손님이 서는 z 범위 [[뒤 끝], [앞 끝]] · group: 무리당 사람 수 · hp: 체력 · writhe: 맞거나 감전되면 경련하는 시간(초)
export const NIGHTCLUB_CROWD = {
  lowPoly: { down: 3, min: 9, quant: 0 },
  boxHead: { eye: 0xf0e6c8 },   // [crowdlod] 가벼운 관객 머리: 상자 모양 검은 두건 + 밝은 눈구멍 색 (null이면 예전 두건 얼굴)   // [crowdlod] 관객 모델을 가벼운 메시로 (비슷한 색 면을 합침 — 모양 그대로, 면 수 크게 줆, 복셀 밝기 흔들림·틈새 그늘·모서리 빛 없음). down: 복셀 굵기 배수(3 = 4.5 → 13.5 cm — '누군가 춤추고 있다' 정도만 알아보면 됨), min: 굵은 칸 하나(down³칸) 중 이만큼 차야 채움, quant: 비슷한 색 묶음 단계(0 = 끔), null이면 예전 모델
  models: { dancer_m: 'ninja', dancer_f: 'ninja' },
  edgeZ: [[-4.3, -3.6], [4.3, 4.65]], group: [2, 3], hp: 14, scale: [.9, 1.0], writhe: .9,
  headlessBeats: 6,     // 머리가 날아간 몸이 쓰러지기 전에 더 추는 박자 수
  far: { maxDraw: 220, maxDrawLite: 70, models: 12, modelZ: -8 },   // 먼 군중(큐브 실루엣): 한 번에 그리는 최대 수 · 고품질에선 z가 modelZ보다 앞인 앞줄 models명을 진짜 관객 모델로
  spawnAhead: 7,        // 화면 오른쪽 끝에서 이만큼(m) 앞 방의 손님까지 미리 세움
  frontClear: 6.5,      // 앞쪽 가장자리(카메라 가까이) 무리는 전투 구역 중심에서 이만큼(m) 안에는 안 세움 (싸움을 가리지 않게)
};
ENEMIES.dancer = { name: '관객', model: 'ninja', hp: NIGHTCLUB_CROWD.hp, speed: 0, scale: 1, ai: 'dancer', attacks: [], scrap: [0, 0], neutral: true };   // [nightclub] 춤추는 관객 (팀 'neutral' — 적 목록·구역 완료·펄리수 목표에서 빠짐)
GORE_BONUS.crowd = { label: '관객', v: 1 };   // [nightclub] 관객이 휘말려 죽음 — 작은 노란 골드 글씨 (사용자 확인: 숨은 결말 벌점으로 끄는 미끼. 숨은 집계 run.stat.innocents는 화면에 절대 안 나옴)

// ================================================================ [ncfoes] 지옥 나이트클럽 적 (2026-12-03 사용자 '이제 신규 캐릭 적용해봐라')
// AI는 js/nightclub_foes.js, 모델은 js/chars_nightclub.js (whip_mohawk·whip_bob·whip_dreads·shocker·shock_bomb·bigpig·bigpig_ring)
//  채찍 여전사 셋: 중거리에서 예고(채찍을 뒤로 젖혀 부들부들) → 긴 채찍 휘두르기(FLEX). 근처 애완돼지를 채찍질해 광분 돌진시킴. 주인공이 감전되면 우르르 달려와 마구 내려침
//  전류 폭탄수: 거리를 두고 전류 폭탄을 포물선으로 던짐(떨어질 자리에 파란 고리 예고) → 깜빡 → 전기 바닥(nightclub_lights.js spawnElectricZone)
//  애완 인간돼지: 큰 덩치·느린 걸음 → 몸통 박치기 돌진(넘어뜨림, 길 위 관객도 치어 버림). 채찍을 맞으면 붉게 광분 → 바로 돌진
//  층 주인 여섯: 위 적의 강화판(크게 + 장비·행동 추가) + 머리 위 작은 이름표
// 휘어지는 채찍 (chars_nightclub.js NC_FLEX.nc_whip을 여기로 합침 — 그 파일의 값은 참고용으로 남음)
//  nc_whip: 검은 가죽 긴 채찍(끝에 쇠 가시) · nc_whip_long: 톱모델의 아주 긴 흰 채찍 · nc_chainwhip: 문지기의 쇠사슬 채찍
Object.assign(FLEX, {
  nc_whip:      { handleModel: 'nc_whip_handle', handle: .32, segs: 16, seg: .14, stiffIdle: .03, stiffAtk: .5, grav: 16, damp: .9,
                  colors: [0x2a2426, 0x1a1618], tip: 0xc4c8ca, size: [.1, .05], crack: true },
  nc_whip_long: { handleModel: 'nc_whip_handle', handle: .32, segs: 24, seg: .15, stiffIdle: .03, stiffAtk: .55, grav: 15, damp: .9,
                  colors: [0xd8d2c8, 0xb8b2a8], tip: 0xe4e6e4, size: [.1, .05], crack: true },
  nc_chainwhip: { handleModel: 'nc_whip_handle', handle: .32, segs: 15, seg: .15, stiffIdle: .02, stiffAtk: .42, grav: 22, damp: .88,
                  colors: [0x9aa2ab, 0x5d636b], tip: 0xc8cdd2, size: [.1, .1], crack: true },
});
// 여전사가 떨어뜨리는 채찍 (주인공도 주워 씀 — 상자에선 안 나옴: weight 0) · [labrack] 2026-12-04 무기방 진열대에도 놓음 (예전 lab: false)
Object.assign(WEAPONS, {
  nc_whip:      { name: '가시 채찍',   dmg: 8,  reach: 1.9, dur: 20, sever: 1.4, knock: .6, throwDmg: 6, mode: 'cut',   zone: 'arms', weight: 0, combo: ['lash', 'lash', 'lashPull'] },
  nc_whip_long: { name: '긴 채찍',     dmg: 8,  reach: 2.6, dur: 20, sever: 1.3, knock: .6, throwDmg: 6, mode: 'cut',   zone: 'arms', weight: 0, combo: ['lash', 'lash', 'lashPull'] },
  nc_chainwhip: { name: '쇠사슬 채찍', dmg: 12, reach: 1.9, dur: 18, sever: 1.0, knock: 1.1, throwDmg: 12, mode: 'knock', fling: 1.8, slow: 1.1, weight: 0, combo: ['whip', 'whip', 'chainSpin'] },
});
// 공격 (nc: nightclub_foes.js가 처리하는 종류 · foe: 무기를 들고 있어도 eWeapon으로 바뀌지 않게 · flex: 휘두르는 동안 채찍을 곧게 폄)
//  dmg는 그대로의 피해(무기 배율 아님). range는 채찍 길이만큼 길게 [시작, 끝](m, 배율 곱함). telegraph: 머리 위 '!' 예고
Object.assign(ATTACKS, {
  // [acro] 2026-12-03 '채찍질도 재빠르게': 여전사 채찍 예고를 줄임(내려치기 .36→.28 · 가로 .22→.19 · 멀리 딱 .46→.34 · 톱모델 .50→.40 · 레게 내려치기 .56→.44 · 감아 당기기 .42→.34 · 쌍채찍 .30→.24 · 돼지 채찍질 .40→.32) — 예고는 늘 .18초 이상 + 손 불꽃, 후딜(응징 틈)은 그대로
  // 채찍 내려치기(공용): 채찍을 머리 뒤로 젖혀 부들부들(예고) → 앞으로 내려침
  ncLash:   { startup: .28, active: .10, recovery: .30, range: [.3, 2.3], depth: .5,  dmg: 7,  knock: 2.2, zone: 'arms', mode: 'cut', sever: 1.0, hitstop: .06, anim: 'nclash', needArms: true, foe: 'nc', nc: 'lash', flex: true },
  // 모히칸 빠른 가로 채찍 (짧은 예고, 세 번 이어 침)
  ncQuick:  { startup: .19, active: .08, recovery: .14, range: [.3, 2.1], depth: .5,  dmg: 5,  knock: 1.2, zone: 'arms', mode: 'cut', sever: .9, hitstop: .04, anim: 'ncside', needArms: true, foe: 'nc', nc: 'lash', flex: true },
  // 단발 긴 채찍: 길게 예고 → 멀리까지 '딱'
  ncCrack:  { startup: .34, active: .10, recovery: .34, range: [.4, 3.0], depth: .55, dmg: 10, knock: 3.5, zone: 'arms', mode: 'cut', sever: 1.2, hitstop: .08, shake: .08, anim: 'nclash', telegraph: true, needArms: true, foe: 'nc', nc: 'lash', flex: true },
  // 톱모델 아주 긴 채찍 (런웨이 위에서 멀리)
  ncCrackLong: { startup: .40, active: .12, recovery: .38, range: [.5, 4.2], depth: .6, dmg: 11, knock: 3.5, zone: 'arms', mode: 'cut', sever: 1.2, hitstop: .08, shake: .08, anim: 'nclash', telegraph: true, needArms: true, foe: 'nc', nc: 'lash', flex: true },
  // 레게 무거운 내려치기: 두 팔로 크게 들어 올림(예고) → 바닥까지 내려침 (넘어뜨림)
  ncHeavy:  { startup: .44, active: .12, recovery: .50, range: [.2, 2.4], depth: .7,  dmg: 14, knock: 5,   zone: 'high', mode: 'cut', sever: 1.3, hitstop: .11, shake: .2, anim: 'ncheavy', knockdown: true, telegraph: true, needArms: true, foe: 'nc', nc: 'lash', flex: true },
  // 레게 감아 당기기: 머리 위로 빙빙(예고) → 채찍을 던져 몸에 감음 → 끌어와 무거운 내려치기
  ncWrap:   { startup: .34, active: .45, recovery: .35, range: [.3, 3.0], depth: .5,  dmg: 3,  anim: 'ncwrap', telegraph: true, needArms: true, foe: 'nc', nc: 'wrap', flex: true },
  // 감전된 주인공 응징: 바짝 붙어 위아래로 마구 내려침 (tick마다 판정, 마지막 한 번은 넘어뜨림)
  ncPunish: { startup: .08, active: 1.6, recovery: .35, range: [.2, 2.4], depth: .65, dmg: 1.0, knock: .3, zone: 'arms', mode: 'cut', sever: .5, tick: .09, hitEvery: .3, hitstun: .3, hitstop: .03, anim: 'ncflurry', needArms: true, foe: 'nc', nc: 'flurry', flex: true },
  // 모히칸 쌍채찍(층 주인): 두 손 번갈아 빠른 연타
  ncTwin:   { startup: .24, active: .84, recovery: .45, range: [.2, 2.3], depth: .6,  dmg: 4,  knock: .7, zone: 'arms', mode: 'cut', sever: .9, tick: .14, hitstun: .26, hitstop: .03, anim: 'nctwin', telegraph: true, needArms: true, foe: 'nc', nc: 'flurry', flex: true },
  // [acro] 체술 공격 — 공중 채찍(hang: 예고·판정 동안 중력을 이만큼 덜 받아 꼭대기에 잠깐 머묾) · 앞으로 재주넘어 내려치기 · 바짝 붙었을 때 발차기
  ncAirCrack:     { startup: .20, active: .10, recovery: .28, range: [.4, 3.2], depth: .6, dmg: 7, knock: 2.4, zone: 'arms', mode: 'cut', sever: 1.0, hitstop: .06, anim: 'ncair', hang: .6, needArms: true, foe: 'nc', nc: 'lash', flex: true },
  ncAirCrackLong: { startup: .22, active: .10, recovery: .30, range: [.5, 4.0], depth: .6, dmg: 8, knock: 2.8, zone: 'arms', mode: 'cut', sever: 1.1, hitstop: .07, anim: 'ncair', hang: .6, needArms: true, foe: 'nc', nc: 'lash', flex: true },   // 톱모델 (긴 채찍)
  ncFlipLash:     { startup: .22, active: .10, recovery: .40, range: [.2, 2.5], depth: .65, dmg: 9, knock: 3.5, zone: 'high', mode: 'cut', sever: 1.1, hitstop: .08, shake: .08, anim: 'ncflip', hang: 0, needArms: true, foe: 'nc', nc: 'lash', flex: true },
  ncKick:         { startup: .18, active: .10, recovery: .24, range: [.1, 1.35], depth: .5, dmg: 6, knock: 3.2, zone: 'mid', hitstop: .06, anim: 'kick', needLegs: true, foe: 'nc', nc: 'kick' },
  // 애완돼지 채찍질: 돼지 엉덩이를 내려침 → 광분 돌진
  ncPigCrack: { startup: .32, active: .10, recovery: .35, range: [.3, 3.4], depth: 1.0, dmg: 0, anim: 'nclash', needArms: true, foe: 'nc', nc: 'pig', flex: true },
  // 조련 대장: 묶인 돼지들을 한꺼번에 풀며 채찍질 (연속 돌진)
  ncRelease: { startup: .70, active: .10, recovery: .60, range: [.3, 3.4], depth: 1.2, dmg: 0, anim: 'nclash', telegraph: true, needArms: true, foe: 'nc', nc: 'release', flex: true },
  // 문지기: 근처 관객을 머리 위로 들어(active 동안) 주인공에게 던짐
  ncGrab:   { startup: .45, active: .35, recovery: .55, anim: 'ncgrab', telegraph: true, needArms: true, foe: 'nc', nc: 'grab' },
  // 전류 폭탄 던지기 (포물선) / 폭탄수 대장 연발(active 동안 여러 개)
  ncBomb:   { startup: .50, active: .05, recovery: .50, anim: 'ncbomb', needArms: true, foe: 'nc', nc: 'bomb' },
  ncVolley: { startup: .70, active: .60, recovery: .60, anim: 'ncbomb', telegraph: true, needArms: true, foe: 'nc', nc: 'volley' },
  // 애완돼지: 덮쳐 물기(짧은 돌진) / 몸통 박치기 돌진(앞발로 바닥 긁기 예고 → 머리를 숙이고 질주, 길 위 모두를 치고 넘어뜨림) / 챔피언: 벽까지 밀어붙이기
  ncChomp:  { startup: .30, active: .25, recovery: .60, range: [-.1, 1.1], depth: .5,  dmg: 9,  knock: 3,  zone: 'mid', hitstop: .06, anim: 'pounce', dash: 5, needLegs: true },
  ncRam:    { startup: .80, active: 3.0, recovery: .15, range: [-.2, 1.2], depth: .65, dmg: 16, knock: 9,  zone: 'mid', hitstop: .14, shake: .35, anim: 'ncram', knockdown: true, launch: 7.5, telegraph: true, needLegs: true, foe: 'nc', nc: 'ram' },   // [ncfoes] 황소 돌진 — 속도·맞은 몸 날리기·미끄러짐은 NIGHTCLUB_FOES.bull (active는 최대치, 실제로는 목표를 지나치면 끝)
  ncPin:    { startup: .80, active: 3.0, recovery: .15, range: [-.2, 1.2], depth: .65, dmg: 4, knock: 0, zone: 'mid', hitstop: .08, anim: 'ncram', telegraph: true, needLegs: true, foe: 'nc', nc: 'pin' },   // [ncfoes] 챔피언: 같은 황소 돌진, 주인공을 받으면 밀어붙임
});
// 적 종류 (ai: nightclub_foes.js — ncwhip 채찍 여전사 / ncbomber 전류 폭탄수 / ncpig 애완 인간돼지)
//  nc: 행동 종류(NIGHTCLUB_FOES.whip·bomber 등의 키) · ncWhip: 손에 든 채찍(FLEX) · ncWhip2: 왼손 채찍(쌍채찍) · master: 층 주인(머리 위 작은 이름표)
Object.assign(ENEMIES, {
  nc_mohawk:  { name: '모히칸 여전사', female: true, model: 'whip_mohawk', hp: 24, speed: 4.0, scale: 1,    ai: 'ncwhip', nc: 'mohawk', ncWhip: 'nc_whip', attacks: ['ePunch', 'ncQuick', 'ncLash', 'ncPunish', 'ncPigCrack'], scrap: [2, 3] },
  nc_bob:     { name: '단발 여전사',   female: true, model: 'whip_bob',    hp: 30, speed: 3.6, scale: 1,    ai: 'ncwhip', nc: 'bob',    ncWhip: 'nc_whip', attacks: ['ePunch', 'ncCrack', 'ncLash', 'ncPunish', 'ncPigCrack'], scrap: [2, 3] },
  nc_dreads:  { name: '레게 여전사',   female: true, model: 'whip_dreads', hp: 46, speed: 3.0, scale: 1.04, ai: 'ncwhip', nc: 'dreads', ncWhip: 'nc_whip', attacks: ['ePunch', 'ncHeavy', 'ncWrap', 'ncPunish', 'ncPigCrack'], scrap: [2, 4], poise: 8 },
  nc_shocker: { name: '전류 폭탄수',   female: true, model: 'shocker',     hp: 25, speed: 3.4, scale: 1,    ai: 'ncbomber', nc: 'bomber', attacks: ['ePunch', 'ncBomb'], scrap: [2, 3] },
  nc_pig:     { name: '애완 인간돼지', model: 'bigpig',      hp: 46, speed: 2.4, scale: 1.12, ai: 'ncpig', nc: 'pig', attacks: ['ncChomp', 'ncRam'], scrap: [1, 2], poise: 6 },
  nc_pigring: { name: '코뚜레 인간돼지', model: 'bigpig_ring', hp: 46, speed: 2.5, scale: 1.12, ai: 'ncpig', nc: 'pig', attacks: ['ncChomp', 'ncRam'], scrap: [1, 2], poise: 6 },
  // 층 주인 (NIGHTCLUB_WAVES.masters) — 같은 모델을 키우고 장비·행동을 더함
  nc_gate:     { name: '문지기 여전사',      female: true, model: 'whip_dreads', hp: 160, speed: 2.6, scale: 1.35, ai: 'ncwhip',   nc: 'gate',     ncWhip: 'nc_chainwhip', attacks: ['ePunch', 'ncHeavy', 'ncLash', 'ncGrab', 'ncPunish'], scrap: [6, 8], poise: 18, master: true },
  nc_tamer:    { name: '레게머리 조련 대장', female: true, model: 'whip_dreads', hp: 135, speed: 2.7, scale: 1.2,  ai: 'ncwhip',   nc: 'tamer',    ncWhip: 'nc_whip', attacks: ['ePunch', 'ncHeavy', 'ncRelease', 'ncPigCrack', 'ncPunish'], scrap: [6, 8], poise: 14, master: true },
  nc_topmodel: { name: "흰 단발 '톱모델'",   female: true, model: 'whip_bob',    hp: 125, speed: 2.9, scale: 1.15, ai: 'ncwhip',   nc: 'topmodel', ncWhip: 'nc_whip_long', attacks: ['ePunch', 'ncCrackLong', 'ncLash', 'ncPunish'], scrap: [6, 8], poise: 12, master: true },
  nc_champ:    { name: '챔피언 애완돼지',    model: 'bigpig_ring', hp: 260, speed: 2.3, scale: 1.6,  ai: 'ncpig',    nc: 'champ', attacks: ['ncChomp', 'ncPin', 'ncRam'], scrap: [6, 8], poise: 28, master: true },
  nc_twin:     { name: '모히칸 쌍채찍',      female: true, model: 'whip_mohawk', hp: 115, speed: 4.1, scale: 1.1,  ai: 'ncwhip',   nc: 'twin',     ncWhip: 'nc_whip', ncWhip2: 'nc_whip', attacks: ['ePunch', 'ncTwin', 'ncQuick', 'ncPunish'], scrap: [6, 8], poise: 10, master: true },
  nc_captain:  { name: '폭탄수 대장',        female: true, model: 'shocker',     hp: 125, speed: 3.0, scale: 1.25, ai: 'ncbomber', nc: 'captain', attacks: ['ePunch', 'ncBomb', 'ncVolley'], scrap: [6, 8], poise: 14, master: true },
});
// 비명 목소리 (재생 속도 배율 — 여자는 높게, 덩치·돼지는 낮게)
Object.assign(SCREAM.voice, { nc_mohawk: 1.34, nc_bob: 1.26, nc_dreads: 1.16, nc_shocker: 1.4, nc_pig: 1.12, nc_pigring: 1.08, nc_gate: 1.0, nc_tamer: 1.08, nc_topmodel: 1.22, nc_champ: .82, nc_twin: 1.3, nc_captain: 1.18 });   // (여성 목소리를 끄면 쓰는 남자 비명 높이 — 켜져 있으면 female: true 적은 FVOICE.voice)   // [fvoice] female: true = 여성 목소리(config FVOICE)
// 행동 수치 (초·m·배율)
export const NIGHTCLUB_FOES = {
  // 채찍 여전사 — 종류별: keep 선호 거리 [가까운, 먼](m, 배율 곱함) · back 이보다 가까우면 물러남 · atk [공격, 확률] 목록(앞에서부터 확률로 고르고 마지막은 반드시) · cool 다음 공격까지(초)
  //  combo: 한 번에 이어 치는 수 · wrapP: 감아 당기기를 고를 확률 · grab: 관객 던지기(찾는 거리·잡는 거리·재사용·첫 대기) · leash: 묶인 돼지(수·풀기 재사용·첫 대기·돌진 차례 간격·주인공이 이 안에 오면 풂)
  //  strut: 런웨이 걷기(속도 배율·포즈 시간·포즈 간격·왕복 폭 m)
  whip: {
    mohawk:   { keep: [1.6, 2.1], back: 1.0, atk: [['ncLash', .25], ['ncQuick', 1]], cool: [.6, 1.0], combo: 3 },
    bob:      { keep: [2.3, 2.9], back: 1.4, atk: [['ncLash', .3], ['ncCrack', 1]], cool: [.8, 1.3] },
    dreads:   { keep: [1.7, 2.3], back: .9,  atk: [['ncHeavy', 1]], cool: [1.0, 1.5], wrapP: .45 },
    gate:     { keep: [1.6, 2.2], back: .8,  atk: [['ncLash', .35], ['ncHeavy', 1]], cool: [.9, 1.3], grab: { range: 4.5, reach: 1.3, cd: [5, 7], first: 2 } },
    tamer:    { keep: [2.0, 2.6], back: .9,  atk: [['ncHeavy', 1]], cool: [1.0, 1.4], wrapP: .3, leash: { n: 3, cd: [7, 9], first: 1.8, gap: .38, range: 11 } },
    topmodel: { keep: [3.0, 3.6], back: 2.0, atk: [['ncLash', .2], ['ncCrackLong', 1]], cool: [.9, 1.3], strut: { speed: .7, pose: [1.0, 1.8], every: [2.2, 3.4], span: 4.5 } },
    twin:     { keep: [1.4, 2.0], back: .8,  atk: [['ncTwin', .55], ['ncQuick', 1]], cool: [.55, .9], combo: 2 },
    // [ncfoes] 치고 빠지기 (2026-12-03 사용자 "채찍 휘두르는 애들은 빠르게 공격하고 빠르게 도망가야"): 공격(연타면 마지막 한 대) 뒤 곧바로
    //  back: 뒤로 깡충 물러남(속도 배율 · 시간 · 뛰는 세기 vy · 채찍 거리 = keep 먼 쪽 + far m) → strafe: 깊이(z) 방향 옆걸음(시간 · 속도 배율 · 비키는 거리 m) → 다시 들어옴. skip: 안 하는 종류
    hitRun: { back: { speed: 2.3, t: [.38, .55], hop: 3.2, far: .6 }, strafe: { t: [.45, .8], speed: 1.5, dz: 1.5 }, skip: ['gate', 'topmodel'] },
    // [acro] 체술 (2026-12-03 기획 "닌자처럼 체술 — 재주를 넘으면서 멀리서 채찍으로 재빨리 치는 캐릭", js/nightclub_acro.js). 무기방 Shift+E = 켜고 끄기
    //  on: 켬 · open: 공격(맞힘·헛침)이 끝난 뒤 이 시간(초)은 피하지 않고 멈춰 있음 = 응징 틈 · evade: 주인공 공격을 보고 피하는 거리(range m)·라인 차(dz)·'다가옴'으로 보는 주인공 속도(approach m/s)·주인공 공격 예고 끝 뒤 이 시간(초)까지 알아챔(react — 느린 기기에서도 놓치지 않게)
    //  ghost: 잔상(재주넘기 flip초·돌진 dash초 동안 · 기록 간격 gap초 이상 · 그리고 step m 이상 떨어져서 · 개수 n · 색 tint[r,g,b,물드는 정도] · 가장 가까운 불투명도 alpha · 하나마다 줄어듦 fade)
    //  taunt: 맞힌 뒤 within초 안에 빠지면 laughP 확률로 '오호호호호!!'
    //  move (m·m/s, 배율 곱함): back 뒤로 재주넘기(뛰는 세기 vy · 거리 · 무적 inv초) / roll 옆 공중제비(vy · 깊이 dz · 뒤로 dx · 무적) / vault 머리 위로 넘기(vy · 주인공 뒤 over m에 착지 · 쓰는 거리 range · 라인 차 dz)
    //   air 뒤로 재주넘으며 꼭대기 '딱'(vy · 뒤로 거리 · 꼭대기까지의 at 비율에서 채찍 시작) / flip 앞으로 재주넘어 내려치기(vy · 주인공 앞 stop m에 착지 · 주인공이 max m 안일 때) / dash 순간 돌진(속도 · 쓰는 거리 min~max · 라인 차 dz · 최대 시간)
    //  v (종류별): tryP 공격 차례에 체술로 들어갈 확률 · cd 체술 공격 재사용(초) · w 고르는 무게 · evadeP 주인공 공격을 보고 피할 확률 · evadeCd 회피 재사용 · near 이 거리(m) 안으로 다가오면 nearRate(1초당)로 피함
    //   evade 회피 기술 무게 · kick 바짝 붙음(near m 안이면 p 확률로 n번 차고 빠짐, 다음 채찍 차례를 안 기다림 · 재사용 cd초) · rollP 빠진 뒤 옆걸음 대신 옆 공중제비 · airRetreatP 빠질 때 꼭대기 '딱'
    //   dashThen/vaultThen 돌진·넘기 뒤 바로 치는 공격(combo = 연타 · quick · wrap · heavy · twin) · airKey 공중 채찍 · chain 공중 '딱' 이어서 더 · spd 층 주인 빠르기 배율(돌진 속도↑ 재사용↓)
    acro: {
      on: true, open: .32, evade: { range: 2.6, dz: .7, approach: 1.2, react: .14 },
      ghost: { flip: .55, dash: .4, gap: .04, step: .5, n: 4, tint: [1, .62, .9, .45], alpha: .4, fade: .09 },
      taunt: { laughP: .8, within: 1.5 },   // [morelaugh] .55 → .8
      move: {
        back:  { vy: 7.0, dist: [2.3, 3.0], inv: .22 },
        roll:  { vy: 4.6, dz: 1.5, dx: .7, inv: .16 },
        vault: { vy: 8.6, over: 1.5, range: [1.0, 3.8], dz: .8, inv: .2 },
        air:   { vy: 7.4, dist: [1.4, 2.0], at: .8 },
        flip:  { vy: 6.8, stop: 1.7, max: 5.5 },
        dash:  { speed: 15, min: 2.4, max: 7.5, dz: 1.4, maxT: .45 },
      },
      v: {
        // 모히칸: 순간 돌진으로 파고들어 연타 (공격적)
        mohawk:   { tryP: .6, cd: [.9, 1.5], w: { dash: .55, flip: .2, vault: .15, air: .1 }, evadeP: .55, evadeCd: [1.0, 1.6], near: 1.3, nearRate: 1.8, evade: { back: .45, roll: .35, vault: .2 },
                    kick: { near: 1.25, p: .8, n: [1, 2], cd: [1.4, 2.2] }, rollP: .6, airRetreatP: .15, dashThen: 'combo', vaultThen: 'quick' },
        // 단발: 멀리서 — 뒤로 재주넘으며 '딱', 다가오면 재주넘어 거리를 벌림
        bob:      { tryP: .6, cd: [.9, 1.4], w: { air: .6, flip: .15, vault: .1, dash: .15 }, evadeP: .6, evadeCd: [.9, 1.4], near: 1.8, nearRate: 2.2, evade: { back: .45, air: .4, roll: .15 },
                    kick: { near: 1.25, p: .6, n: [1, 1], cd: [1.6, 2.4] }, rollP: .4, airRetreatP: .55, dashThen: 'quick', vaultThen: 'quick' },
        // 레게: 머리 위로 넘어 뒤에서 감아 당기기
        dreads:   { tryP: .6, cd: [1.2, 1.8], w: { vault: .7, flip: .3 }, evadeP: .35, evadeCd: [1.6, 2.4], near: 1.1, nearRate: 1.0, evade: { vault: .5, back: .3, roll: .2 },
                    kick: { near: 1.2, p: .5, n: [1, 2], cd: [1.8, 2.6] }, rollP: .3, vaultThen: 'wrap' },
        // 층 주인: 더 빠르고 이어서
        twin:     { spd: 1.25, chain: 1, tryP: .65, cd: [.7, 1.1], w: { dash: .6, air: .2, vault: .2 }, evadeP: .6, evadeCd: [.9, 1.3], near: 1.3, nearRate: 2.0, evade: { back: .5, roll: .3, vault: .2 },
                    kick: { near: 1.3, p: .7, n: [2, 2], cd: [1.2, 1.8] }, rollP: .6, airRetreatP: .5, dashThen: 'twin', vaultThen: 'quick' },
        topmodel: { spd: 1.1, chain: 2, tryP: .45, cd: [1.2, 1.8], w: { air: .8, flip: .2 }, evadeP: .5, evadeCd: [1.1, 1.6], near: 1.6, nearRate: 1.8, evade: { air: .6, back: .4 }, airKey: 'ncAirCrackLong' },
        tamer:    { tryP: .3, cd: [2.0, 3.0], w: { vault: 1 }, evadeP: .25, evadeCd: [2.0, 3.0], near: 1.0, nearRate: .6, evade: { back: .6, roll: .4 }, vaultThen: 'heavy' },
        gate:     { tryP: 0, cd: [3, 4], w: {}, evadeP: .15, evadeCd: [3.0, 4.0], near: 0, nearRate: 0, evade: { back: 1 } },   // 덩치 문지기: 가끔 뒤로 재주넘기만
      },
    },
  },
  wrap: { cd: [4.5, 6.5], pull: 8.5, stunAfter: .35, maxT: 1.1 },
  // 애완돼지 채찍질: 이 범위(m) 안의 광분 안 한 돼지를 cd초마다 채찍질 (주인공이 sight m 안에 있을 때만) → 돼지 광분(pig.rage) + delay초 뒤 돌진
  pigCrack: { range: 3.2, dz: 1.0, cd: [5, 8], first: [1.5, 3.5], sight: 12, delay: .22 },
  // 감전 응징: 주인공이 감전(전기 바닥)되면 radius m 안의 채찍 여전사가 최대 max명까지 speed배로 달려와 ncPunish (reach m 안에 들면 시작). window: 감전 뒤 '아직 경직'으로 보는 시간(초)
  punish: { radius: 11, max: 3, speed: 2.6, window: 1.3, reach: 2.0, maxT: 1.4, cd: 3 },   // [ncfoes] 감전 응징 광란: 달려오는 속도 배율 2.6, 주인공이 경직(window)인 동안 계속 연타(최대 maxT초) — 채찍 소리는 tick(.09초)마다, 피해는 hitEvery(.3초)마다 1.0 + 마지막 넘어뜨림 (ATTACKS.ncPunish). cd: 한 여전사가 다시 응징하기까지(초)
  // [ncfoes] 웃음 '오호호호호!!' (사용자 2026-12-03): 응징 광란 시작에 늘, 보통 연타 시작에 combo 확률로. 머리 위 작은 분홍 글씨(text) + 목소리(scream.js laugh)
  //  files: 후보 녹음(audio/sfx/ 기준 — 있는 것만 씀, 하나도 없으면 도발 웃음 녹음을 taunt배로 높여서 → 그것도 없으면 합성 '호호호' synth) · gap 한 적이 다시 웃기까지(초, 소리) · textGap 글씨 간격
  //  pick: 기본 후보 번호(1 = laugh_1 — 2026-12-03 사용자 "1번을 좀 빠르게 하면 될거 같아") · rate: 기본 재생 속도(1.3배 빠르게) · vary: 적마다 고정된 목소리 차이 ±
  //  vol 음량 · globalGap 아무나 다시 웃기까지 · max 동시에 울리는 웃음 수 · 무기방 소리 탭: Shift+; = 후보(1~6/무작위/끔), 버튼 = 속도(rates)
  //  [morelaugh] 2026-12-04 사용자 "여전사들이 오호호호 하고 웃는거 더 많이 넣어줘 — 새디스틱하고 웃겨서 아주 좋은 요소": 확률·간격을 늘리고 상황을 더함
  //   onHit 채찍(연타·발차기)이 주인공을 맞히면 그 여전사가 웃을 확률 · onShock 주인공이 감전되면 근처(near m) 여전사 최대 n명 · onDown 주인공이 넘어지면 근처 여전사 최대 n명 · onDancer 관객이 죽으면 근처 여전사 하나
  more: { onHit: .45, onShock: { p: .9, n: 2 }, onDown: { p: .8, n: 2 }, onDancer: .6, near: 9 },
  laugh: { text: '오호호호호!!', combo: .55, gap: 1.6, textGap: 1.2, files: ['laugh/laugh_1.mp3', 'laugh/laugh_2.mp3', 'laugh/laugh_3.mp3', 'laugh/laugh_4.mp3', 'laugh/laugh_5.mp3', 'laugh/laugh_6.mp3'],
           pick: 1, rate: 1.3, rates: [1.0, 1.15, 1.3, 1.45], vary: .06, taunt: 1.55, vol: .8, globalGap: .4, max: 3, synth: { f0: 330, pulses: 5, gap: .12, dur: .1, fall: .9 } },
  // 전류 폭탄수 — keep 선호 거리 · back 물러나는 거리 · range 던지는 최대 거리 · cd 던지기 간격 · first 첫 던지기까지 · lead 주인공 움직임 앞질러 겨누기(초) · spread 착지 흩어짐(m)
  //  bomb: speed 날아가는 속도(m/s, 시간 = 거리/speed를 t 범위로 자름) · arc 포물선 높이 [기본 m, 거리 1 m당 +] · zone 전기 바닥(반지름 r m · 깜빡이는 예고 warn초 · 지속 dur초 · 경직 stun초)
  //  volley(대장): 재사용 · 개수 · 간격(초) · 겨누는 자리 [x, z] 오프셋
  bomber:  { keep: [5.0, 6.8], back: 3.4, range: 9, cd: [2.4, 3.4], lead: .35, spread: .5, first: [.8, 1.6],
             bomb: { speed: 8, t: [.55, 1.0], arc: [1.3, .12] }, zone: { r: 2.7, warn: .55, dur: 2.4, stun: 1.1, dmg: 4 } },   // [balance1] 주인공 피해 6 → 4 (4장 피해 1위)   // r 1.35 → 2.7 (2026-12-03 사용자: 너무 좁아 피하기 쉬움 → 두 배)
  captain: { keep: [5.5, 7.2], back: 3.6, range: 10, cd: [2.0, 2.8], lead: .35, spread: .4, first: [.6, 1.2], volley: { cd: [6, 8], n: 4, gap: .16, off: [[0, 0], [1.9, .3], [-1.9, -.3], [0, 1.6]] },
             bomb: { speed: 8, t: [.55, 1.0], arc: [1.5, .12] }, zone: { r: 3.4, warn: .55, dur: 3.0, stun: 1.2, dmg: 4 } },   // r 2.0 → 3.4 (일반 폭탄수 두 배에 맞춰 대장도 키움 — 연발 4개라 두 배면 길을 다 막음)
  // 애완 인간돼지 — sight 알아채는 거리 · bite 물기 거리 · cool 물기 간격 · charge 돌진(거리 min~max · 라인 차 dz · 재사용 cd · 첫 대기) · rage 광분(시간·속도 배율·돌진 재사용 배율)
  //  tokens: 동시에 돌진·물기 하는 돼지 수 · backTo: 돌진 준비가 되면 이 거리(m)까지 물러나 라인을 맞춤
  pig:   { sight: 11, bite: 1.5, cool: [1.0, 1.6], charge: { min: 2.8, max: 8.5, dz: .55, cd: [3.5, 5.5], first: [1.5, 3] }, rage: { time: 4, speed: 1.7, cd: .35 }, tokens: 2, backTo: 4.6 },
  // 챔피언 애완돼지: 벽까지 밀어붙이기 — 화면 끝(edge m 안쪽)이나 벽에 닿으면 crush 피해(넘어뜨림), 최대 maxT초 · 끝나면 숨 고르기(공격 후딜이 김)
  champ: { charge: { min: 2.6, max: 9, dz: .6, cd: [3.2, 4.5], first: [1.2, 2] }, edge: .8, maxT: 1.6, crush: { dmg: 18, knock: 3, launch: 4 }, rage: { time: 4, speed: 1.4, cd: .5 } },
  // [ncfoes] 황소 돌진 (애완돼지·챔피언·풀려난 돼지, 2026-12-03 사용자 "미친듯이 황소처럼 돌진, 부딪히면 주인공이 날아가면서 피해")
  //  예고: snort 콧김 초당 횟수 · rock 몸 흔들림 · rumble 예고 끝 화면 떨림
  //  질주: accel 가속(m/s²) · top 최고 속도(m/s, 광분 ×rageTop, 챔피언 ×champTop) · home 처음 이 시간(초)만 라인을 따라 휨(homeRate) → 그 뒤엔 곧은 줄(옆으로 피할 수 있음)
  //   overshoot: 출발할 때의 목표 x를 이만큼(m) 지나치면 멈춤 · maxT 최대 질주 시간 · near 주인공과 이 거리(m) 안이면 화면이 살짝 떨림(nearShake)
  //  hit: 주인공·펄리수 (피해 · 수평 날림 m/s · 위로 뜨는 속도 · 멈칫 · 화면 떨림) / other: 적·관객 (같은 항목)
  //  skid: 지나치면 미끄러지며 멈춤(감속 m/s² · 멈춘 뒤 돌아서서 헐떡이는 틈 초) / wall: 벽·기둥·구덩이·잠긴 화면 끝에 박음(멍한 시간 초 · 자기 피해)
  //  chain: 광분(채찍질)한 돼지는 이만큼 더 이어 돌진 · chainGap 다음 돌진까지(초, 미끄러짐 뒤)
  bull: { snort: 7, rock: .09, rumble: .06, accel: 30, top: 12.5, rageTop: 1.15, champTop: .9, home: .2, homeRate: 3.5, overshoot: 3.2, maxT: 1.5, near: 5, nearShake: .045,
          hit: { dmg: 16, knock: 9, launch: 9.5, hitstop: .14, shake: .38 }, other: { dmg: 12, knock: 8, launch: 6, hitstop: .06, shake: .12 },
          skid: { decel: 22, daze: 1.0 }, wall: { daze: 2.4, dmg: 8 }, chain: 1, chainGap: .3,
          runArmor: 30 },   // [onscreen] 질주 중 버티는 피해량(주먹 한두 대로는 돌진이 안 끊김 — 예전엔 돼지 앞에서 잽을 치면 돌진이 끊겨 안 날아갔음)
  leashBack: 1.9,      // 묶인 돼지(조련 대장): 대장 뒤로 줄 서는 거리(m)
  // 문지기가 던진 관객: 날아가는 세기·뜨는 세기 · 맞은 주인공 피해·넘어뜨림 세기
  throwBody: { knock: 11, launch: 4.5, dmg: 12, hitKnock: 7 },
  tagY: 2.35,          // 층 주인 이름표: 머리 위 높이(m, 배율 곱함)
};

// ================= [robotpark] 뮤턴트 로봇 공장 (버려진 놀이공원을 개조한 공장 — 보통 판 챕터 5, 무기방 Home 키 = 시험 플레이) =================
// 기획 (2026-12-04): "로봇제조 공장은 놀이공원을 개조해서 공장을 차렸어… 여러가지 버려진 놀이시설옆에 뮤턴트들이 제조한 로봇들이 공격해 오는 분위기"
// 결정 docs/art/robotpark/README.md · 레벨 기획 docs/level/robotpark/index.html (순서 고정 4구간 9구역, 약 190 m — 무작위 조립 안 함)
// 아트: 흙빛·녹·햇볕에 바랜 놀이공원 색. 선명한 건 피·로봇 붉은 눈·용접 불꽃·경광등뿐. 마스코트는 우리만의 녹슨 웃는 광대 로봇
// 파일: robotpark.js(배치·바닥·스테이지 붙이기) · robotpark_scene.js(배경 구조물·돌아가는 놀이기구) · robotpark_traps.js(놀이시설 함정)
export const CAVERN_CHAPTER = { chapter: 6, chMul: 4 };
// ================= [cvzones] 챕터 6 '대공동' 전투 구역 10개 (cavern.js cavernZones) =================
// 사용자 2026-12-05 "이제 챕터6의 전투를 본격적으로 만들때가 된거 같다." → 레벨 기획서('챕터 6 레벨 기획서 — 대공동')의 웨이브 표를 지금 길(CAVERN.path)에 맞춰 배치
//  내려갈수록 최근 챕터의 적: 거리(1·2) → 육포 공장(3·4) → 나이트클럽(5·6) → 로봇 공장(7·8·9) → 혼합 정예(10). 길이 짧아 기획서의 '미끄럼 아래 광장'은 웅덩이 둑(8)·지붕 위(10)로 옮김
//  trigger 이 x에 오면 화면 잠김 · cx 잠긴 화면 가운데 x · waves 웨이브(앞 웨이브를 다 잡으면 다음) · lift 엘리베이터 전투(웨이브는 CAVERN.lift.cargo)
//  enter 웨이브마다 등장 방식: null 화면 양 끝에서 걸어 들어옴 · 'left'/'right' 그쪽 끝에서만 · 'drop' 화면 안 위에서 뛰어내림 · 'water' 웅덩이 물속에서 일어남
//  '@beast' = 마개조 중장갑 '고철 짐승'(scrap_beast.js, [beast] 2026-12-05) — CAVERN_ZONES_BEAST로 바꿔 넣음 — [beastonce] 2026-12-06 사용자 "고철짐승이 한번만 나오는게 아니고 중간에 여러번 나오네?" → 구역 10에 한 번만 (예전: 구역 5에 하나 · 9에 둘 · 10에 하나)
// [midsave] 아케이드 챕터 6 중간 이어하기 (2026-12-10 사용자 "1번은 바로 반영해. 안그래도 중간에 이어하게 하고 싶었어" — QA 3차: 초보 아케이드가 챕터 6 구역 10·용에서 지면 대공동 처음부터 약 10분을 다시 함)
//  [x(m), 이름] — 앞 구역을 모두 정리하고 이 x를 지나 땅에 서면 저장 → 지면 '여기서 이어서'(아지트를 거쳐, 체력·특성 그대로 + 출발 회복) 또는 '챕터 처음부터'
//  대공동은 배치가 고정이라 x로 바로 되돌아감(cavernGo). 챕터 3~5는 매번 무작위 조립이라 아직 없음
export const MIDSAVE = { cavern: [[108, '지하 상가 홀'], [229, '지붕 위 (총동원 앞)'], [267, '용의 둥지 앞']] };
export const CAVERN_ZONES_BEAST = 'scrap_beast';
export const CAVERN_ZONES = [
  { id: 1, name: '균열 거리', trigger: 16, cx: 22, waves: [['grunt', 'grunt', 'grunt', 'grunt'], ['grunt', 'grunt', 'thrower', 'thrower', 'bomber', 'bomber']] },
  { id: 2, name: '고속도로 경사로', trigger: 50, cx: 56, waves: [['biker', 'biker', 'biker'], ['charger', 'charger', 'shield', 'shield'], ['brute', 'grunt', 'grunt', 'grunt']], enter: ['left', null, null] },   // 폭주족은 경사로 위에서 질주해 내려옴
  { id: 3, name: '거꾸로 사무실', trigger: 74, cx: 79, waves: [['ninja', 'ninja', 'ninja'], ['humanpig', 'humanpig', 'humanpig', 'humanpig', 'humanpig', 'humanpig', 'handler'], ['cannibal', 'cannibal', 'skinner']], enter: ['drop', null, null] },   // 닌자는 천장에서 떨어짐
  { id: 4, name: '화물 엘리베이터', lift: 'cargo' },
  { id: 5, name: '지하철 무덤', trigger: 111, cx: 115, waves: [['nc_mohawk', 'nc_mohawk', 'nc_bob', 'nc_bob'], ['nc_shocker', 'nc_shocker', 'nc_pig', 'nc_pigring'], ['nc_champ', 'nc_mohawk', 'nc_bob', 'nc_shocker']] },   // [beastonce] 예전 셋째 웨이브 = 고철 짐승
  { id: 6, name: '에스컬레이터', trigger: 130, cx: 137, waves: [['nc_dreads', 'nc_dreads', 'thrower', 'thrower'], ['nc_gate', 'nc_mohawk', 'nc_mohawk']], enter: ['right', null] },   // 레게 여전사는 위(오른쪽)에서 내려옴, 드럼통도 굴러옴
  { id: 7, name: '폭포 웅덩이', trigger: 168, cx: 175, waves: [['rp_skinny', 'rp_skinny', 'rp_skinny', 'rp_skinny', 'rp_skinny', 'rp_skinny'], ['nc_shocker', 'nc_shocker', 'rp_brawler', 'rp_brawler', 'rp_brawler'], ['rb_drone', 'rb_drone', 'rb_drone'], ['lz_warrior', 'lz_warrior', 'lz_spitter']], enter: ['water', null, null, 'water'] },   // [lizard] 마지막: 드래곤의 정찰병이 물속에서 일어남   // 전류 폭탄이 물에 떨어지면 웅덩이 전체 감전
  { id: 8, name: '웅덩이 둑', trigger: 198, cx: 204, waves: [['rb_scorpion', 'rp_remote', 'rb_drill', 'rb_drill'], ['rp_brute', 'rp_brute', 'rb_horse'], ['lz_spear', 'lz_spear', 'lz_warrior', 'lz_spitter']] },   // [lizard] 리자드맨 창잡이 부대   // 전갈 기수를 떨어뜨리면 빼앗아 탐
  { id: 9, name: '지붕 오르막', trigger: 219, cx: 223, waves: [['rp_riveter', 'rp_riveter', 'rb_skull', 'rb_skull', 'rb_skull'], ['rp_brute', 'rb_drill', 'rb_drill', 'rp_wrench'],   /* [beastonce] 예전 둘째 웨이브 = 고철 짐승 둘 */ ['lz_guard', 'lz_warrior', 'lz_spitter', 'lz_spitter']], enter: ['right', null, 'drop'] },   // [lizard] 수호병이 지붕 위에서 뛰어내림   // 리벳총은 위(지붕 쪽)에서 쏨
  { id: 10, name: '지붕 위 총동원', trigger: 233, cx: 234, waves: [['brute', 'handler', 'humanpig', 'humanpig', 'humanpig', 'humanpig'], ['nc_champ', 'rp_brute', 'rp_welder', 'rp_welder'], ['@beast', 'grunt', 'grunt', 'grunt', 'grunt'], ['lz_guard', 'lz_guard', 'lz_spear', 'lz_spear', 'lz_warrior', 'lz_warrior', 'lz_spitter']], enter: ['left', 'drop', 'left', 'drop'] },   // 오른쪽은 미끄럼이라 왼쪽·위에서만
  { id: 11, name: '용의 둥지', trigger: 270, cx: 277.5, boss: true, waves: [['tg_dragon']] },   // [tgdragon] 최종 보스 트리플 골든 드래곤 (둥지 리프트에서 내린 뒤 — boss_dragon.js)
];
   // [cavern] 대공동 (만드는 중): 개발자 챕터 선택 6으로만 들어감 · chMul 적 강화 배율(로봇 공장 3 다음)
export const ROBOTPARK_CHAPTER = { chapter: 5, chMul: 3, boss: 'rp_boss' };   // chMul: 적 강화 챕터 배율(공장 1 · 나이트클럽 2 다음) · boss: 뮤턴트 두목 (boss_mutant.js — 1차 맨몸 → 2차 외골격) [rpboss]
export const ROBOTPARK_BIOME = {
  ...BIOMES.city, city: false, nyc: false, name: '뮤턴트 로봇 공장',
  sky: [0.72, 0.58, 0.5], fog: [0.66, 0.53, 0.45], fogNear: 18, fogFar: 70, hfog: [0.5, 3.0],   // 먼지 낀 늦은 오후 (분홍빛 흙먼지 하늘 — bg_*.webp) [rpdress] 조금 더 따뜻하게
  light: { sky: [.47, .42, .43], ground: [.34, .26, .19], sun: [.9, .64, .43] },
  puddles: { per10m: .9, size: [.45, 1.4], tint: [.07, .06, .06], rim: [.12, .1, .09], alpha: .5, ripple: .8, refl: .14 },   // 기름 섞인 빗물
  particles: { kind: 'dust', n: 60, size: .03, color: [.56, .48, .42], speed: .35, alpha: .4 },
};
export const ROBOTPARK = {
  L: 192,           // 스테이지 길이(m) — 끝 5 m 안쪽에 오면 스테이지 클리어
  start: 'pipe',    // 시험 플레이 시작 무기
  // 구간 (레벨 기획 SEC)
  sections: [
    { key: 'entrance', a: 0, b: 42, name: '정문 광장' },
    { key: 'coaster', a: 42, b: 106, name: '롤러코스터 조립 라인' },
    { key: 'ferris', a: 106, b: 162, name: '관람차 광장' },
    { key: 'tent', a: 162, b: 192, name: '서커스 천막 격납고' },
  ],
  // 구역 (레벨 기획 Z) — trigger: 이 x에 오면 잠김 · cx: 잠긴 화면 가운데 · waves: ROBOTPARK_WAVES 이름
  zones: [
    { id: 1, a: 0, b: 20, trigger: 7, cx: 11, waves: 'gate', name: '정문' },
    { id: 2, a: 20, b: 42, trigger: 27, cx: 31, waves: 'carousel', name: '회전목마 조립장' },
    { id: 3, a: 42, b: 64, trigger: 50, cx: 54, waves: 'conveyor', name: '부품 컨베이어' },
    { id: 4, a: 64, b: 88, trigger: 72, cx: 76, waves: 'rail', name: '코스터 조립 레일' },
    { id: 5, a: 88, b: 106, trigger: 93, cx: 97, waves: 'derail', name: '탈선 구간' },
    { id: 6, a: 106, b: 128, trigger: 113, cx: 117, waves: 'ferris', name: '관람차 크레인' },
    { id: 7, a: 128, b: 150, trigger: 135, cx: 139, waves: 'bumper', name: '범퍼카 시험장' },
    { id: 8, a: 150, b: 162, trigger: 152, cx: 156, waves: 'stalls', name: '경품 노점 거리' },
    { id: 9, a: 162, b: 192, trigger: 172, cx: 176, waves: 'boss', name: '천막 격납고', boss: true },
  ],
  // 소품: 드럼통·나무 상자(경품 노점 = 부서지면 회복·골드·무기) x 자리
  barrels: [17, 38, 45, 90, 104, 124, 158, 186],
  crates: [5, 24, 66, 84, 110, 151, 153.5, 156, 158.5, 166],
  // 바닥 컨베이어 (구역 3: 끝의 압착 프레스로 실어 감) — a~b x · v 속도(m/s, +면 오른쪽)
  belt: { a: 48, b: 58.8, v: 1.5 },
  // 색 (흙빛·녹·바랜 놀이공원 페인트) — 선명한 건 eye(로봇 눈)·beacon(경광등)·bulb(전구)뿐
  color: {
    asphalt: [0x4e4945, 0x55504a, 0x5a544d, 0x4a4541], crack: 0x2e2a28, tile: [0x86766a, 0x7c6c60, 0x907e70], tileRed: 0x7e4e44, plate: [0x5e5a54, 0x56524c],
    rust: [0x7a4a32, 0x6b4430, 0x8a5a3c, 0x5e3c2a], steel: [0x6a6560, 0x5a5550, 0x77706a], dark: 0x2e2a28,
    cream: [0xb4a48c, 0xa89880, 0xbcae96], red: [0x8a4a40, 0x7e443a, 0x94544a], yellow: [0x9e8648, 0x8e7a44], olive: [0x5e6046, 0x545640],
    canvas: [0xa8967e, 0x9c8a74], canvasRed: [0x82443a, 0x763e36], brick: [0x8a6a58, 0x7e5e4e], sand: [0x9a8a6a, 0x8e7e60],
    eye: 0xff2a1a, beacon: 0xff4a1a, bulb: 0xffc070, weed: [0x7a7a4a, 0x6a6a40],
  },
  glow: { eye: 1.5, bulb: 1.15 },   // 빛나는 정점색(빛을 받지 않음) 세기 — 로봇 눈·전구·경광등
  lampY: 4.4,       // 작업등 불빛 높이 (game.collectLights — 육포 공장 작업등과 같은 방식)
  weld: { every: [.3, 1.0], n: 7 },   // 용접 팔 불꽃 간격(초)·한 번 튀는 수 (화면 근처만)
  carousel: { x: 31, z: -10.5, r: 4.4, spin: .35, roofY: 3.3, slots: 8, horse: 1.3 },   // 회전목마(배경 — 판정은 함정 sweep): 중심 · 반지름 · 회전(rad/s) · 지붕 아래 높이(m) · 말/몸통 자리 수 · 말 크기 배율 [rpdress] 지붕 5.4 → 3.3 (화면 위 끝에 잘려 받침만 보였음)
  ferris: { x: 117, z: -10.8, y: 4.6, r: 3.9, spin: .09, cars: 8 },   // 관람차(배경): 중심 x·z·높이 · 반지름 · 회전 · 곤돌라 수 [rpdress] z -17·높이 7.4·반지름 6.6 → 길 뒤로 당기고 줄임 (아래 절반과 곤돌라가 화면 안에)
  // [rpdress] 놀이공원 + 공장 꾸미기 (2026-12-04 사용자 "사실상 공장같지도 않고, 놀이 공원 같지도 않다는거야")
  //  고정 카메라의 화면 위 끝 높이: 길 뒤 z -6 ≈ 5.7 m · z -10 ≈ 5.1 m · z -15 ≈ 4.4 m · z -20 ≈ 3.7 m → 놀이기구·간판을 모두 그 아래에, 뒤 띠는 빈틈없이 채움
  dress: {
    floodH: 4.6,                       // 투광등 탑 높이(m, 예전 6.6 — 등이 잘렸음)
    shed: { w: [6, 10], h: [3.6, 5.0], lit: .3, window: 0xa86a38, s: .33 },   // 뒤 공장 창고: 폭(m)·높이(m) 범위 · 불 켜진 창 비율 · 창 불빛 색(빛남) · 복셀(m, 멀어서 굵게 — 성능)
    coasterZ: -15.2,                   // 뒤를 가로지르는 롤러코스터 z (언덕 1.3~4.5 m)
    coaster: [[-14, 92.5], [101.5, 110], [150, 161]],   // 롤러코스터가 지나가는 x 구간 (관람차 뒤 천막 자리·청룡열차 자리는 비움)
    loops: [9.5, 74, 156],             // 세로 고리 x 자리
    railGap: [92.5, 101.5],            // 청룡열차(robotpark_traps.js CoasterTrain x 97) 레일 자리: 뒤 띠를 비움
    gapShedZ: -31,                     // 그 자리에서는 레일 끝(z -28) 뒤 멀리에만 창고
    ferrisFrontLegs: false,            // 관람차 앞쪽 A자 다리 (바퀴를 가려서 끔)
    tentFrom: 160,                     // 이 x부터는 천막 격납고 뒤 벽이 가림 (창고 생략)
    floorChunk: 16,                    // 바닥 토막 폭(m) — 화면 근처 토막만 그림
    ring: { x: 177, z: .3, r: 5.4, w: .45 },   // 천막 격납고 바닥에 칠한 서커스 링 테두리 (가운데 x·z, 반지름 · 띠 폭 m)
    floorBackZ: -21,                   // 이보다 뒤 바닥은 창고 줄에 가려 만들지 않음 (청룡열차 레일 자리 빼고 — 겹쳐 그리는 픽셀 줄이기)
    beltV: .7, beltGap: 1.1,           // 부품 컨베이어: 흐르는 속도(m/s) · 부품 간격(m)
    tents: [[134, -12.4, 3.2, 4.0], [144.5, -12.0, 2.8, 3.6]],   // 서커스 천막 (x, z, 반지름, 높이) — 화면 안에 통째로 (경품 노점 뒤는 노점이 가려 뺌)
    ground: {                          // 바닥 무늬 (고품질에서만)
      oilGap: [3.5, 8], oil: [0x2c2826, 0x3a3532],   // 기름 얼룩 간격(m) · 색 (가운데·가장자리)
      paintY: 0x8a7a48, paintR: 0x7a4a40, paintC: 0x9a8c78,   // 바랜 바닥 페인트 (노랑·빨강·크림)
      stars: [[6, 1.5], [15, -1.5], [27, 2.4], [36, -2.2]],  // 정문 광장 바닥 별
      // 2026-12-05 사용자 "여기 바닥에, 커다란 오래된 피에로의 환영 그림이 그려져 있게 해줘" → 정문 아치 앞 바닥의 바랜 피에로 얼굴 그림 (robotpark_scene.js clownMural)
      //  x·z 가운데(m) · w·d 크기(m) · fade 페인트가 벗겨진 비율(0~1) · 색: face 얼굴 · red 코·입·볼 · hair 머리털 · eye 눈 · hat 모자 줄무늬 · text 'WELCOME' 글자
      clown: { x: 9.2, z: .6, w: 10.5, d: 9.4, fade: .2, face: 0xc4b494, red: 0xa0382a, hair: 0xb0702c, eye: 0x1e1e24, eyeB: 0x4a7088, hat: [0x8a3a30, 0xb8a888], text: 0x9a8a50 },
      railZ: -3.3,                     // 구역 4 바닥에 박힌 수레 레일 z
      cables: [46, 70.5, 88, 123, 168, 186],   // 바닥을 가로지르는 전선 x
    },
  },
  trolley: { y: 4.4, z: -6.4, a: 42, b: 106, gap: 7, v: .9 },   // 코스터 조립 레일 위를 흐르는 로봇 몸통 (배경, 구간 B)
};
// 놀이시설 함정 (robotpark_traps.js) — 레벨 기획 순서: 회전목마 휩쓸기 · 압착 프레스 · 레일 낙하 · 코스터 열차 · 곤돌라 낙하 · 무인 범퍼카
//  모두 적도 휘말림 (적이 죽으면 고어 보너스) · 주인공도 크게 다침
//  dmg 주인공·펄리수 피해 · enemyDmg 졸개 · bossDmg 보스 · knock 밀려나는 세기 · launch 뜨는 세기
export const ROBOTPARK_TRAPS = {
  // 회전목마 휩쓸기: 회전목마 꼭대기 축(x, pz, 높이 y)에서 뻗은 긴 팔(len)에 매달린 로봇 몸통이 부채꼴로 앞길을 쓸고 지나감
  //  idle 쉼 → warn 예고(전구 깜빡·오르골) → sweep 쓸기(ang0 → ang1 rad, 몸통 x = x + len·sin, z = pz + len·cos) → back 높이 들고 되돌아감
  //  low/high: 쓸 때·되돌아갈 때 몸통 바닥 높이 · hitR 몸통 판정 반경 · hitY 이보다 높이 뜬 몸은 안 맞음 (뛰어넘기)
  sweep: { x: 31, pz: -9.5, len: 12.4, y: 5.2, ang0: -1.2, ang1: 1.2, idle: 2.8, warn: 1.5, sweep: 2.0, back: 2.4, low: .4, high: 3.2, hitR: .85, hitY: 1.3,
           dmg: 20, enemyDmg: 60, bossDmg: 30, knock: 9, launch: 6 },
  // 압착 프레스: 육포 공장 고기 압착기(factory_traps.js MeatPress)를 그대로 — 컨베이어 끝(구역 3). 고어 보너스 '압착 +3'
  press: { x: 60.4 },
  // 레일 낙하: 머리 위 코스터 레일에 걸린 몸통이 주인공 근처를 겨눠(그림자 aim초) 떨어짐 → 바닥에 박힘(lie초) → 감겨 올라감(up초)
  drop: { xs: [69, 76, 83], railY: 4.4, range: 3.5, wait: [1.4, 2.6], aim: 1.1, fall: .28, lie: 1.3, up: 1.0, r: .85, dmg: 22, enemyDmg: 70, bossDmg: 35, knock: 4, launch: 3 },
  // 코스터 열차 → [dragoncoaster] 청룡열차 (사용자 2026-12-04 "청룡열차 같은게 막 내려와서 지나가면 더 멋질거 같은데 철로도 더 넓고 열차도 더 컸으면 해")
  //  레일(z 방향): z0(뒤 끝) ~ crest까지 높이 H(m)의 언덕 → crest~foot 내리막 → foot~z1 바닥으로 길을 가로질러 앞으로
  //  idle 쉼(초) → warn(초): 꼭대기를 crawl(m/s)로 덜컹덜컹 기어 넘음 → run: accel(+ 내리막 dropAccel) m/s²로 빨라져 최고 speed(m/s), 꼬리까지 z1을 넘으면 끝 (늘 뒤 → 앞 한 방향)
  //  gauge 레일 폭(m, 예전 1.6) · w 칸 폭(m, 예전 1.7) · carLen 칸 길이(m, 예전 1.4) · gap 칸 사이 · cars 칸 수(맨 앞 = 용머리) · hitY 칸 바닥이 이보다 높으면 안 맞음 (언덕 위)
  //  [사용자 "철로도 위에서 아래로 내려오는 연출"] 내리막 토막은 평소 꼭대기 축으로 들려 있다가(사슬·탑 towerH m) warn 처음 lower초에 쾅 내려옴, 지나가면 raise초에 다시 들림
  train: { x: 97, z0: -28, crest: -9, foot: -4.6, z1: 13, H: 3.4, towerH: 2.2, lower: .55, raise: 1.6, idle: 3.2, warn: 2.0, crawl: 2.2, accel: 6, dropAccel: 22, speed: 24,
           gauge: 2.6, w: 3.0, carLen: 2.4, gap: .25, cars: 5, hitY: 1.6, dmg: 26, enemyDmg: 90, bossDmg: 40, knock: 12, launch: 8 },
  // 곤돌라 낙하: 관람차 곤돌라에서 부품·드럼통이 떨어짐 — 주인공 근처를 겨눠 그림자(aim초) → 낙하(fall초) → 굴러 멈췄다 사라짐(rest초)
  gondola: { x0: 107, x1: 127, wait: [1.4, 2.4], aim: 1.0, fall: .5, rest: 2.2, r: .75, dmg: 18, enemyDmg: 60, bossDmg: 25, knock: 4, launch: 4, range: 4 },
  // 무인 범퍼카: 울타리(a~b) 안에서 n대가 차례로 돌진 — park 쉼 → rev 예고(전조등·불꽃·덜컹) → run 돌진(speed) → 벽에 쾅 → 다음
  bumper: { a: 128.8, b: 149.2, n: 4, park: [1.2, 2.6], rev: 1.0, speed: 9.5, hitR: .9, hitY: 1.1, dmg: 16, enemyDmg: 45, bossDmg: 20, knock: 10, launch: 5 },
  textEvery: 6,   // 같은 함정의 작은 정보 글씨는 이 시간(초)에 한 번만
  color: { steel: 0x5a5550, rust: 0x6b4a36, dark: 0x2a2624, haz: 0xa4822e, hazDark: 0x26221e, chain: 0x5c5853, beacon: [1.0, .3, .1] },
};
// 이 스테이지 함정 고어 보너스 (game.goreBonus 키, 작은 노란 글씨) — 압착은 공장 것('press' +3) 그대로
Object.assign(GORE_BONUS, { rpDerail: { label: '탈선', v: 3 }, rpSpin: { label: '회전', v: 2 }, rpBump: { label: '충돌', v: 2 }, rpCrush: { label: '깔림', v: 2 } });
// 구역 웨이브 — 적 이름은 캐릭터 담당(chars_robotpark.js·robotpark_foes.js)이 만드는 이름 그대로.
//  ENEMIES에 아직 없으면 fallback의 기존 적으로 바꿔 넣음 (robotpark.js rpEnemy — 지금도 돌아가게)
export const ROBOTPARK_WAVES = {
  gate: [['rp_brawler', 'rp_brawler', 'rp_brawler'], ['rp_wrench', 'rp_riveter', 'rp_riveter']],
  carousel: [['rp_remote', 'rb_skull'], ['rb_skull', 'rp_brawler', 'rp_brawler']],
  conveyor: [['rp_welder', 'rp_skinny', 'rp_skinny', 'rp_skinny'], ['rb_skull', 'rp_skinny', 'rp_welder']],
  rail: [['rb_drill', 'rp_welder'], ['rp_brawler', 'rp_brawler', 'rp_welder']],
  derail: [['rb_horse', 'rp_skinny'], ['rp_riveter', 'rp_skinny', 'rp_skinny']],
  ferris: [['rb_drone', 'rp_wrench'], ['rp_remote', 'rb_drone', 'rb_scorpion']],   // rb_scorpion: 뮤턴트가 타는 전갈 로봇 첫 등장 (기수를 떨어뜨리면 타고 구역 7로 넘어갈 수 있게 — 마지막 웨이브)
  bumper: [['rp_brute', 'rp_remote'], ['rb_drill', 'rb_drill', 'rb_scorpion']],
  stalls: [['rp_riveter', 'rp_riveter', 'rp_skinny'], ['rb_scorpion']],
  boss: [['rp_brawler', 'rp_welder', 'rb_skull'], ['@boss', 'rp_brawler']],   // '@boss' = ROBOTPARK_CHAPTER.boss
  fallback: { rp_brawler: 'grunt', rp_welder: 'charger', rp_brute: 'brute', rp_skinny: 'ninja', rp_wrench: 'grunt', rp_remote: 'thrower', rp_riveter: 'thrower',
              rb_skull: 'shield', rb_drill: 'charger', rb_drone: 'bomber', rb_horse: 'brute', rb_scorpion: 'biker' },   // 전갈 로봇(탈 것) → 아직 없으면 폭주족
};
// ================= [rplevels] 챕터 5 높낮이 — 지하 정비 터널·지하 범퍼카장 (robotpark_levels.js) =================
// 사용자 2026-12-04: "챕터5에 대한 다른 불만중 하나는 z 축의 변화가 없다는거야." · "몇몇 시설같은 경우 지하에 있어도 문제가 없어보였어"
//  · "지하 범버카 지역이라든지" · "범버카 주변에 뼈무더기들이 무더기로 있다든지"
// 흐름: 정문 광장(지상) → 계단 경사로로 내려감 → 지하 정비 터널(코스터 조립 라인·컨베이어·압착 프레스·레일 낙하) → 화물 경사로로 올라옴
//   → 관람차 광장(지상, 청룡열차 건널목) → 내려감 → 지하 범퍼카장(뼈 무더기) → 올라옴 → 경품 노점·천막 격납고(지상, 보스)
// 높이는 x로만 바뀜 (stage.elev — 육포 공장·나이트클럽과 같은 방식: 카메라는 각도 그대로 높이만 따라감, 핏자국 맵도 그 층으로)
export const ROBOTPARK_LEVELS = {
  hideCamY: .2, hideMargin: 3, hideObjZ: .5, hideObjX: 7,   // 지하 안쪽(카메라 높이가 바닥 +hideCamY 아래, 구간 양 끝 hideMargin m 안)에선 뒤 벽에 다 가린 배경 토막·물건(벽보다 hideObjZ m 뒤, 끝에서 hideObjX m 안)을 안 그림
  depth: 3.2,          // 지하 바닥 깊이(m, 지상 0 기준 아래). 3.5 넘게 떨어지면 '낭떠러지로 떨어짐' 판정이라 그보다 얕게
  // 지하 구간 (경사로 사이의 평평한 바닥): a~b x · kind: tunnel(정비 터널) | bumper(범퍼카장 — 뼈 무더기) · name 확인용
  under: [
    { a: 48, b: 84, kind: 'tunnel', name: '지하 정비 터널' },
    { a: 128.5, b: 149.5, kind: 'bumper', name: '지하 범퍼카장' },
  ],
  ramp: 7,             // 경사로 길이(m) — 지하 구간 양 끝 바로 바깥 (기울기 depth/ramp ≈ 0.46, 육포 공장 0.25보다 가파른 계단식)
  tread: .5,           // 경사로 디딤판 길이(m, 보이는 계단 칸 — 판정은 매끈한 비탈)
  laneBack: -4.4,      // 걷는 길 뒤 끝 (보이는 바닥 장식용)
  wallZ: -7.8,         // 지하 뒤 벽 앞면 z (경사로·지하 x 구간에서 이보다 앞은 그 자리 바닥 높이, 뒤는 지상) — 배경 소품도 이 안쪽이면 그 높이로 내려감
  wallS: .4,           // 뒤 벽 복셀(m) — 콘크리트 판이라 굵게 (면 수 = 프레임 비용, 0.2면 4배)
  wallH: 5.4,          // 뒤 벽 높이(지하 바닥에서, m) — 지하에 있으면 화면 위 끝까지 벽이 차서 하늘이 안 보임
  ceilY: 4.8,          // 천장 보·덮개 아랫면 높이(지하 바닥에서) — 레일 낙하 레일(4.4)보다 높게
  ceilZ: -4.6,         // 천장 덮개 앞 끝 z (걷는 길 위는 비움 — 카메라가 위 앞에서 보므로 덮으면 캐릭터가 가려짐)
  pillarEvery: 8,      // 뒤 기둥 간격(m)
  lampEvery: 6,        // 벽 작업등 간격(m) — 불빛은 game.collectLights(stage.lamps)
  lightEvery: 3,       // 작업등 몇 개마다 하나만 실제 불빛을 냄 (불빛 수 = 화면 비용 — 나머지는 전구만 빛남)
  ceilS: .4,           // 천장 덮개 복셀(m) — 민짜 콘크리트라 굵게 (면 수 줄이기)
  lampY: 3.7,          // 작업등 높이(지하 바닥에서)
  // 지하 조명: 지하 깊이에 따라(카메라 높이 기준) 해·하늘빛을 줄임 (1 = 그대로)
  dark: { sun: .38, sky: .62, ground: .8 },
  // 뼈 무더기 (지하 범퍼카장, 무더기 복셀 s m — 해골 5칸): back 뒤 벽 아래 큰 무더기 수 · backH 높이(m) · front 앞 끝 낮은 무더기 수(z ≥ 5.7, 높이 ≤ frontH — 발을 가리지 않게) · scatter 바닥에 흩어진 뼈 수 · skullP 그중 해골 비율
  bones: { back: 4, backH: [1.2, 2.1], front: 3, frontH: .5, scatter: 16, skullP: .4, s: .1, lite: { back: 3, front: 2 } },   // lite: 그래픽카드 없는 가벼운 화면에선 무더기 수를 줄임 (흩어진 뼈·벽 핏자국은 바닥 무늬 목록이라 원래 안 그림)
  color: {
    concrete: [0x6a645c, 0x625c55, 0x716a62, 0x5a554f], concreteD: 0x46423d, seam: 0x3a3632, stain: 0x4e4438, moss: 0x5a5c44,
    floor: [0x55504a, 0x4e4944, 0x5a554e], tread: [0x5e5952, 0x58534c], nose: [0x9e8648, 0x2e2a26],
    pipe: [0x6b4430, 0x7a4a32, 0x5a5550], pipeDark: 0x3a3430, beam: [0x5e3c2a, 0x6b4430], lampCage: 0x3a3632, lamp: 0xffc070,
    bone: [0xb8a888, 0xa89878, 0xc4b494, 0x948464], boneD: 0x7a6c54, skullEye: 0x1e1612, blood: 0x6a1412, bloodD: 0x4a0e0c,
  },
};
// ================= [rpboss] 챕터 5 '뮤턴트 로봇 공장' 보스 — 뮤턴트 두목 (boss_mutant.js, 모델 chars_rpboss.js) =================
// 사용자 2026-12-04: "보스는 처음에는 그냥 대결하다가, 외골격을 타고 2차전을 벌이는걸로 하자."
//  1차전(맨몸, 체력 RPBOSS.hp1): 주먹 내려찍기(충격파 고리)·돌진 박치기·잡아 던지기(J 연타)·졸개 던지기 — 체력바가 0이 되면 무대 가운데 반쯤 조립된 로봇으로 뛰어올라 탐
//  2차전(외골격, 체력 RPBOSS.hp2 — 체력바가 다시 참): 회전포 연사(바닥 예고 줄)·집게 잡기(J 연타)·화염 분사·발 구르기, 50%↓ 과열(이어 쓰기)
//   외골격은 피 대신 기름·나사·불꽃, 부위(별 간판 → 집게 팔 → 회전포 팔)가 체력에 따라 떨어져 나감
//  끝: 외골격이 무너지며 두목이 조종석에서 튕겨 나옴 → 기어 오는 두목(체력 RPBOSS.pilot.hp)을 마무리 → 산산조각 + 최후 비명 + BOSS DOWN!!
// 체력은 단계마다 따로 (보스 체력바가 단계마다 다시 참). 보스 목록·스테이지 연결: run.boss = 'rp_boss' → level.js 보스 구역 = RPBOSS.waves
ENEMIES.rp_boss = { name: '뮤턴트 두목', model: 'rp_boss', hp: 700, speed: 2.3, scale: 1.6, ai: 'rpboss', attacks: ['rpbSlam', 'rpbCharge', 'rpbGrab', 'rpbHurl'], scrap: [55, 55], poise: 34, boss: true };   // [rpboss] 키 2.41 m × 1.6 ≈ 3.9 m (거구 1.3배보다 큼)
// 공격 시간(초). 판정은 모두 boss_mutant.js가 직접 (custom 'rpboss') — range/depth는 쓰지 않음
//  1차전 rpbSlam 두 주먹 내려찍기(바로 앞 + 바닥을 따라 퍼지는 충격파 고리 — 점프로 넘음, 주먹이 박혀 응징 틈) / rpbCharge 돌진 박치기(바닥 예고 줄 → 라인을 따라 돌진, 벽·화면 끝에 박으면 멍함)
//         rpbGrab 잡아 던지기(손을 뻗어 움켜쥠 → 머리 위로 들어 바닥에 내리꽂음, J 연타로 빠져나옴) / rpbHurl 졸개 던지기(천막 위에서 뛰어내린 졸개를 잡아 라인을 따라 던짐)
//  전환 rpbBoard 로봇에 뛰어올라 탐(무적) / rpxWreck 외골격이 무너짐(무적) / rpbPilot 조종석에서 나온 두목의 약한 할퀴기
//  2차전 rpxGun 회전포 연사(바닥 예고 줄 — 위아래로 비킴, 끝나면 포신 과열 응징 틈) / rpxClaw 집게 잡기(쥐어짜기 — J 연타로 풀기, 못 풀면 바닥에 내동댕이)
//         rpxFlame 화염 분사(앞쪽 부채꼴 예고 → 불길, 졸개도 불탐) / rpxStomp 발 구르기(발밑 = 깔림, 둘레 충격파 고리 — 점프로 넘음)
export const RPBOSS_ATTACKS = {
  rpbSlam:   { startup: 1.0,  active: .12, recovery: 1.35, dmg: 18, knock: 7, anim: 'rpbSlam',   telegraph: true, custom: 'rpboss', bossFF: true, hitstop: .14, shake: .3 },
  rpbCharge: { startup: .95,  active: 1.5, recovery: .9,   dmg: 16, knock: 9, anim: 'rpbCharge', telegraph: true, custom: 'rpboss', bossFF: true, hitstop: .12, shake: .3 },
  rpbGrab:   { startup: .75,  active: .3,  recovery: .85,  dmg: 18, knock: 6, anim: 'rpbGrab',   telegraph: true, custom: 'rpboss', hitstop: .12, shake: .3 },
  rpbHurl:   { startup: 1.25, active: .1,  recovery: .75,  dmg: 14, knock: 7, anim: 'rpbHurl',   telegraph: true, custom: 'rpboss', hitstop: .1,  shake: .2 },
  rpbBoard:  { startup: 1.1,  active: .9,  recovery: 1.7,  dmg: 0,  knock: 0, anim: 'rpbBoard',  custom: 'rpboss' },
  rpbPilot:  { startup: .7,   active: .15, recovery: .9,   dmg: 7,  knock: 4, anim: 'rpbPilot',  telegraph: true, custom: 'rpboss', hitstop: .06, shake: .1 },
  rpxGun:    { startup: 1.15, active: 1.7, recovery: 1.0,  dmg: 4,  knock: 2, anim: 'rpxGun',    telegraph: true, custom: 'rpboss', bossFF: true, hitstop: .03, shake: .06 },
  rpxClaw:   { startup: .85,  active: .4,  recovery: 1.0,  dmg: 16, knock: 7, anim: 'rpxClaw',   telegraph: true, custom: 'rpboss', hitstop: .12, shake: .3 },
  rpxFlame:  { startup: .85,  active: 2.0, recovery: 1.0,  dmg: 3,   /* [balance1] 4 → 3 */  knock: 2, anim: 'rpxFlame',  telegraph: true, custom: 'rpboss', bossFF: true, hitstop: .03, shake: .05 },
  rpxStomp:  { startup: 1.35, /* [rpease] 1.0 → 1.35 예고 길게 */  active: .1,  recovery: 1.1,  dmg: 14,   /* [balance1] 18 → 14 */ knock: 8, anim: 'rpxStomp',  telegraph: true, custom: 'rpboss', bossFF: true, hitstop: .16, shake: .35 },
  rpxWreck:  { startup: 2.3,  active: .2,  recovery: .4,   dmg: 0,  knock: 0, anim: 'rpxWreck',  custom: 'rpboss' },
};
Object.assign(ATTACKS, RPBOSS_ATTACKS);
// 거리·크기는 m (scale 1.6 기준 — 다른 배율이면 scale/1.6배)
// hp1·hp2: 1차전(맨몸)·2차전(외골격) 체력 (챕터·난이도 배율은 스폰 때 hp1에 곱한 비율을 hp2·pilot.hp에도 곱함)
// exo: 외골격 scale·걷는 속도·버팀·이름(보스 체력바) · robot: 1차전 동안 무대 가운데 서 있는 빈 로봇 자리(잠긴 화면 가운데에서 x m, 걷는 길 뒤 끝에서 z m 안쪽)
// keep: 유지 거리 · turn: 뒤돌기 시간(초) · cool: 공격 뒤 다음 공격까지(초) · pick: near 이 안 = 내려찍기·잡기 / mid·far 이보다 멀면 돌진·던지기
// armor·punish·track: 도살자·여왕과 같은 뜻 (예고 동안 버티는 피해, 연타 응징, 가만히 선 주인공 응징, 예고 동안 라인을 따라오는 속도)
// slam: hitR 주먹 바로 앞 반지름 · reach 주먹이 떨어지는 거리 · wave 충격파(퍼지는 속도 m/s · 최대 반지름 · 띠 두께 · 피해 · 이 높이 넘게 뜨면 안 맞음) · stuck 박힌 주먹을 빼는 시간(응징 틈) · stuckMul 그동안 받는 피해 배수
// charge: speed 돌진 속도 · minDist 이보다 가까우면 안 씀 · wallDaze 벽·화면 끝에 박은 뒤 멍한 시간 · dazeMul 그동안 받는 피해 배수
// grab: reach 손이 닿는 거리 · mash 빠져나오는 J 연타 수 · mashDecay 연타 하나가 사라지는 시간 · window 들고 있는 시간(이 안에 못 빠져나오면 내리꽂음) · botEscape 펄리수가 스스로 빠져나오는 시간
// hurl: drop 졸개가 위에서 떨어지는 높이 · pickAt 잡는 시점(예고 비율) · speed 던지는 속도 · minDist~maxDist 겨누는 거리 · aimY 겨눈 자리에서 지나가는 높이(m) · hitDmg 던진 졸개가 맞힌 피해 · land 졸개가 떨어지며 받는 피해(최대 체력 비율)
// gun: lockAt 예고 줄을 굳히는 시점(예고 비율) · band 맞는 라인 폭(±m) · range 사거리 · tick 연사 판정 간격 · hitMax 한 번 연사에 최대 맞는 수 · stun 맞은 주인공 경직 · overheat 끝난 뒤 받는 피해 배수
// claw: reach 집게가 뻗는 거리 · track 예고 동안 집게 끝을 주인공 라인에 맞추는 속도(m/s — 집게는 몸에서 화면 쪽으로 약 2 m 나와 있음) · mash/rageMash · window · tick/tickDmg 쥐어짜는 피해 · botEscape · staggerMul 풀린 뒤 받는 피해 배수
// flame: len 불길 길이 · half 부채꼴 반각(rad) · tick 판정 간격 · burn 졸개에 붙이는 불 시간 · vent 끝난 뒤 받는 피해 배수
// stomp: crushR 발밑(깔림) · wave(위와 같음)
// rage: 2차전 체력 이 비율 아래 과열 — atkSpeed·speed·cool·chain 이어 쓸 확률·next 이어 쓰는 공격
// minions: 졸개 종류 (없는 종류면 fallback — TODO 캐릭터 팀 뮤턴트가 합쳐지면 이 이름만 맞추면 됨) · summonEvery·maxMinions 2차전 동안 천막에서 뛰어내리는 졸개
// breaks: 외골격 부위가 떨어져 나가는 2차전 체력 비율 [부위, 비율] (별 간판 head → 집게 팔 armF → 회전포 팔 armB)
// pilot: 조종석에서 튕겨 나온 두목 체력·속도 · ring: 바닥 예고 표시 색(0~1) — warn 청록, dark 바깥 검은 테, fire 불꽃, bullet 예광탄
export const RPBOSS = {
  hp1: 350, hp2: 615,   // [rpease] 1차전 700 → 350 (2026-12-08 사용자 "1차전 보스 체력을 절반으로 줄이고") · 2차전(외골격) 820 → 615 (사용자 "뮤턴트 두목 2차 체력 25% 줄이고" — QA 2차: 보통 보스전 213초 그대로)
  exo: { scale: 1.6, speed: 1.7, poise: 40, name: '뮤턴트 두목 · 외골격' },
  robot: { x: 0, z: .35 },
  keep: 2.4, turn: .35, chainGap: .15,
  pick: { near: 2.6, mid: 4.6, far: 5.5 },
  cool: { rpbSlam: [.6, 1.0], rpbCharge: [.8, 1.2], rpbGrab: [.6, 1.0], rpbHurl: [.9, 1.3], rpbPilot: [1.0, 1.6],
          rpxGun: [.8, 1.2], rpxClaw: [.8, 1.2], rpxFlame: [.8, 1.2], rpxStomp: [.7, 1.1] },
  armor: { windup: 70, flinchGap: 1.5, burst: 46, burstWin: 1.8, flinchCool: .3 },
  punish: { still: .9, near: 6 },
  track: { speed: 1.4, until: .7 },
  slam: { hitR: 1.35, reach: 1.7, wave: { speed: 7.5, max: 5.2, band: .7, dmg: 9, airY: .45 }, stuck: 1.0, stuckMul: 1.35, stuckText: '주먹이 박혔다' },
  charge: { speed: 11, minDist: 3.4, wallDaze: 1.7, dazeMul: 1.4, dazeText: '머리를 박음' },
  grab: { reach: 2.3, mash: 7, mashDecay: .4, window: 1.7, botEscape: 1.0, text: 'J 연타로 빠져나오기', freeText: '빠져나옴', missText: '허탕' },
  hurl: { drop: 6, pickAt: .55, speed: 12.5, minDist: 3, maxDist: 9, aimY: .7, hitDmg: 14, land: .35 },
  gun: { lockAt: .72, band: .5, range: 16, tick: .07, hitMax: 9, stun: .22, overheat: 1.3, overText: '포신 과열' },
  claw: { reach: 3.4, track: 4, mash: 8, rageMash: 10, mashDecay: .4, window: 2.0, tick: .45, tickDmg: 3, botEscape: 1.0, staggerMul: 1.3 },
  flame: { len: 4.6, half: .42, tick: .28, burn: 3.5, vent: 1.25, ventText: '열 배출' },
  stomp: { warnBlink: [5, 14], crushR: 1.5, wave: { speed: 8.5, max: 5.6, band: .7, dmg: 9, airY: .45 } },
  rage: { hp: .5, atkSpeed: 1.2, speed: 1.25, cool: .6, chain: .65, next: { rpxGun: 'rpxStomp', rpxClaw: 'rpxFlame', rpxFlame: 'rpxStomp', rpxStomp: 'rpxGun' },
          banner: '외골격 과열' },
  minions: ['rp_brawler', 'rp_wrench'], fallback: ['grunt', 'charger'], summonEvery: 12, maxMinions: 2,
  breaks: [['head', .7], ['armF', .4], ['armB', .15]],
  pilot: { hp: 70, speed: 1.1, name: '뮤턴트 두목', text: '조종석에서 튕겨 나옴' },
  board: { banner: '두목이 로봇에 올라탄다', food: 2 },   // food: [rpease] 1차전을 깨면 떨어지는 회복 음식 수
  breakStun: { time: 1.5, mul: 1.3, text: '멍함' },   // [rpease] 별 간판·집게·회전포가 떨어질 때마다 멍함(초) = 응징 틈, 그동안 받는 피해 배수
  ring: { n: 84, size: .12, warn: [.5, .95, 1], dark: [.04, .03, .03], fire: [1, .55, .18], bullet: [1, .86, .45], mark: [1, .9, .55] },
  waves: [['grunt', 'thrower', 'grunt'], ['rp_boss']],   // 보스 구역 웨이브 (호위 한 무리 → 두목) — 캐릭터 팀 뮤턴트가 합쳐지면 앞 무리를 rp_brawler 등으로
};
GORE_BONUS.rpRam = { label: '들이받힘', v: 2 };      // [rpboss] 두목 돌진·던진 졸개에 휘말린 졸개
GORE_BONUS.rpShred = { label: '벌집', v: 2 };        // [rpboss] 회전포·화염에 휘말린 졸개
GORE_BONUS.rpPilot = { label: '두목 끝장', v: 8 };    // [rpboss] 조종석에서 나온 두목을 마무리
MUSIC.boss.rp_boss = 'boss_mutant';   // [rpboss] 뮤턴트 두목 전용 곡 (2026-12-05 사용자 Suno '뮤턴트-놀이공원-보스전')
SCREAM.voice.rp_boss = .55;            // [rpboss] 비명 목소리 높낮이 (거구 — 낮게)
BOSS_INTRO.rp_boss = { img: 'img/boss/rp_boss.png?v=20261213', tag: '놀이공원을 로봇 공장으로 바꾼 파란 뮤턴트들의 우두머리 — 맨주먹, 그리고 거대 로봇' };   // [rpboss] 등장 일러스트 (2026-12-04 사용자 "2번으로 가자" — 외골격 탑승·회전포, 원본 docs/art/boss/rpboss_1_src.webp, 생성 generate_rpboss.sh rpboss_b)
// ================================================================ [rpfoes] 뮤턴트 로봇 공장 적 (2026-12-04, 챕터 5 예정)
//  기획: "피부색이 파랗고 강철 팬티만 입고 있는 근육질 뮤턴트들이 전투용 로봇을 제조하는 곳", "딱 80년대나 90년대 초반에 상상할만한 살인 로봇 디자인"
//  사용자 추가(2026-12-04): "뮤턴트가 타고 다니면서, 몸통을 돌려 꼬리치기로 공격하는 전갈 로봇 … 뮤턴트를 공격하면, 그 전갈로봇을 탈수 잇게 … 상대방의 하반신을 파괴"
// 모델 js/chars_robotpark.js (mt_* 뮤턴트 · rb_* 로봇), AI js/robotpark_foes.js (ai 'rpmutant'·'rprobot', 종류 rp), 무기방 Shift+V = 소환 순환 · Shift+C = 빈 전갈
//  robot: 피 대신 검은 기름·나사·불꽃으로 부서짐, 비명 대신 쇳소리, 불붙어도 패닉 없음 · fly: 떠 있음(집게 드론)
// 공격 (foe 'rp' = robotpark_foes.js가 진행을 직접 처리 · 나머지는 보통 공격 판정 그대로)
Object.assign(ATTACKS, {
  rpJab:    { startup: .26, active: .08, recovery: .30, range: [.1, 1.2],  depth: .45, dmg: 6,  knock: 1.4, zone: 'high', hitstop: .05, anim: 'punchF', needArms: true },   // 주먹꾼 원
  rpHook:   { startup: .30, active: .10, recovery: .50, range: [.1, 1.25], depth: .5,  dmg: 9,  knock: 3.6, zone: 'high', hitstop: .07, anim: 'punchB', needArms: true },   // 주먹꾼 투
  rpPound:  { startup: .60, active: .12, recovery: .70, range: [-.1, 1.5], depth: .7,  dmg: 14, knock: 5,   zone: 'high', hitstop: .1, shake: .2, anim: 'slam', knockdown: true, telegraph: true, needArms: true },   // 두 주먹 내려찍기
  rpTorch:  { startup: .45, active: .70, recovery: .40, anim: 'rptorch', telegraph: true, needArms: true, foe: 'rp', rp: 'torch' },   // 용접공 짧은 불꽃 분사 (맞으면 불 — 불 패닉)
  rpClub:   { startup: .62, active: .12, recovery: .70, range: [-.1, 2.2], depth: .8,  dmg: 18, knock: 6,   zone: 'high', mode: 'crush', sever: 1.2, hitstop: .12, shake: .25, anim: 'slam', knockdown: true, telegraph: true, needArms: true },   // 거구 로봇 팔 내려찍기
  rpSweep:  { startup: .50, active: .14, recovery: .60, range: [-.3, 2.3], depth: .85, dmg: 13, knock: 7,   zone: 'mid', hitstop: .1, shake: .15, anim: 'hswing', knockdown: true, needArms: true },   // 거구 로봇 팔 가로 휩쓸기
  rpClaw:   { startup: .16, active: .08, recovery: .22, range: [.1, 1.0],  depth: .45, dmg: 4,  knock: 1,   zone: 'high', mode: 'cut', sever: .6, hitstop: .04, anim: 'punchF', needArms: true },   // 실험체 할퀴기
  rpLeap:   { startup: .28, active: .30, recovery: .50, range: [-.1, 1.0], depth: .5,  dmg: 6,  knock: 3,   zone: 'mid', hitstop: .06, anim: 'pounce', dash: 7, needLegs: true },   // 실험체 덮치기
  rpWrench: { startup: .48, active: .10, recovery: .55, range: [.1, 1.9],  depth: .55, dmg: 13, knock: 4.5, zone: 'high', mode: 'crush', sever: 1.0, hitstop: .1, shake: .12, anim: 'swing', knockdown: true, guardBreak: true, needArms: true },   // 렌치 내려치기 (방어 깨기)
  rpWrenchH:{ startup: .40, active: .12, recovery: .50, range: [.1, 1.9],  depth: .6,  dmg: 10, knock: 4,   zone: 'mid', hitstop: .08, anim: 'hswing', needArms: true },   // 렌치 가로 후리기
  rpCommand:{ startup: .55, active: .10, recovery: .45, anim: 'rpcmd', needArms: true, foe: 'rp', rp: 'command' },   // 조종기: 안테나를 치켜들어 근처 로봇에게 돌진 명령·강화
  rpRivet:  { startup: .45, active: .42, recovery: .45, anim: 'rpaim', telegraph: true, needArms: true, foe: 'rp', rp: 'rivet' },   // 리벳총 3연사
  rpGatling:{ startup: .65, active: 1.1, recovery: .45, anim: 'rpaim', telegraph: true, needArms: true, foe: 'rp', rp: 'gatling' },   // 해골 로봇 회전 기관총 (총열이 돌며 예고 → 연사)
  rpSaw:    { startup: .30, active: .40, recovery: .45, range: [.1, 1.6],  depth: .6,  dmg: 3,  knock: .6,  zone: 'all', mode: 'saw', sever: 2.4, hitstun: .24, hitstop: 0, anim: 'rpsaw', needArms: true, foe: 'rp', rp: 'tick', tick: .1 },   // 해골 로봇 톱날 팔 갈기
  rpDrillJab:{ startup: .40, active: .30, recovery: .50, range: [.1, 1.7], depth: .6,  dmg: 3,  knock: .8,  zone: 'mid', mode: 'saw', sever: 2.0, hitstun: .24, hitstop: 0, anim: 'rpdrill', foe: 'rp', rp: 'tick', tick: .1 },   // 드릴 찌르기
  rpDrillRam:{ startup: .75, active: 1.8, recovery: .30, range: [-.2, 1.7], depth: .7, dmg: 15, knock: 8,   zone: 'mid', mode: 'saw', sever: 1.6, hitstop: .12, shake: .3, anim: 'rpdrill', knockdown: true, launch: 6, telegraph: true, foe: 'rp', rp: 'ram' },   // 드릴 전차 직선 돌진
  rpPeck:   { startup: .30, active: .10, recovery: .40, range: [-.3, .9],  depth: .5,  dmg: 6,  knock: 2,   zone: 'high', hitstop: .05, anim: 'rppeck' },   // 드론 집게 쪼기
  rpSnatch: { startup: .70, active: 4.0, recovery: .40, anim: 'rpsnatch', telegraph: true, foe: 'rp', rp: 'snatch' },   // 드론 낚아채기 (머리 위 예고 → 내리꽂아 집어 올림 → 떨어뜨림)
  rpFlame:  { startup: .70, active: 1.3, recovery: .55, anim: 'rpflame', telegraph: true, needArms: true, foe: 'rp', rp: 'flame' },   // 말머리 거구 화염방사
  rpPinch:  { startup: .55, active: .12, recovery: .65, range: [.1, 1.9],  depth: .65, dmg: 16, knock: 5,   zone: 'mid', mode: 'crush', sever: 1.4, hitstop: .12, shake: .2, anim: 'punchB', knockdown: true, needArms: true },   // 말머리 거구 붉은 집게
  rpTail:   { startup: .80, active: .36, recovery: .60, anim: 'rptail', telegraph: true, foe: 'rp', rp: 'tail' },   // 전갈 로봇: 몸통을 한 바퀴 돌려 꼬리 휘두르기 (바닥 원 예고) → 맞은 상대 하반신 파괴 · [scorpanim] active 짧게 = '휙'
  rpTailP:  { startup: .24, active: .30, recovery: .34, anim: 'rptail', foe: 'rp', rp: 'tail', hero: true },   // 주인공이 탄 전갈: 같은 꼬리 휘두르기 (예고 짧음) · [scorpanim] active 짧게 = '휙'
  rpScPinch:{ startup: .40, active: .10, recovery: .45, range: [.3, 1.9],  depth: .6,  dmg: 9,  knock: 3.5, zone: 'mid', hitstop: .07, anim: 'rppinch' },   // 전갈 집게 찌르기
  rpCrawlBite:{ startup: .45, active: .10, recovery: .70, range: [.1, .9], depth: .45, dmg: 3,  knock: .6,  zone: 'low', hitstop: .03, anim: 'rpcrawl' },   // 하반신이 날아가 기어다니는 놈의 약한 할퀴기
});
// 적 종류 — rp: 행동 종류(ROBOTPARK_FOES의 키) · robot · fly
Object.assign(ENEMIES, {
  rp_brawler: { name: '뮤턴트 주먹꾼', model: 'mt_brawler', hp: 30, speed: 3.4, scale: 1,    ai: 'rpmutant', rp: 'brawler', attacks: ['rpJab', 'rpHook', 'rpPound'], scrap: [1, 2] },
  rp_welder:  { name: '뮤턴트 용접공', model: 'mt_welder',  hp: 28, speed: 3.2, scale: 1,    ai: 'rpmutant', rp: 'welder',  attacks: ['ePunch', 'rpTorch'], scrap: [2, 3] },
  rp_brute:   { name: '뮤턴트 거구',   model: 'mt_brute',   hp: 90, speed: 2.5, scale: 1.2,  ai: 'rpmutant', rp: 'brute',   attacks: ['rpClub', 'rpSweep'], scrap: [3, 5], poise: 14 },
  rp_skinny:  { name: '뮤턴트 실험체', model: 'mt_skinny',  hp: 12, speed: 5.0, scale: .95,  ai: 'rpmutant', rp: 'skinny',  attacks: ['rpClaw', 'rpLeap'], scrap: [1, 1] },
  rp_wrench:  { name: '뮤턴트 렌치',   model: 'mt_wrench',  hp: 34, speed: 3.2, scale: 1,    ai: 'rpmutant', rp: 'wrench',  attacks: ['rpWrench', 'rpWrenchH'], scrap: [2, 3] },
  rp_remote:  { name: '뮤턴트 조종기', model: 'mt_remote',  hp: 22, speed: 3.4, scale: 1,    ai: 'rpmutant', rp: 'remote',  attacks: ['ePunch', 'rpCommand'], scrap: [2, 3] },
  rp_riveter: { name: '뮤턴트 리벳총', model: 'mt_riveter', hp: 24, speed: 3.3, scale: 1,    ai: 'rpmutant', rp: 'riveter', attacks: ['ePunch', 'rpRivet'], scrap: [2, 3] },
  rp_rider:   { name: '전갈 기수',     model: 'mt_brawler', hp: 26, speed: 3.4, scale: 1,    ai: 'rpmutant', rp: 'brawler', attacks: ['rpJab', 'rpHook'], scrap: [1, 2] },   // 전갈 로봇 안장에 탄 뮤턴트 (떨어지면 주먹꾼)
  rb_skull:   { name: '해골 로봇',     model: 'rb_skull',   hp: 60, speed: 2.6, scale: 1,    ai: 'rprobot', rp: 'skull', robot: true, attacks: ['rpGatling', 'rpSaw'], scrap: [3, 4], poise: 8 },
  rb_drill:   { name: '드릴 전차',     model: 'rb_drill',   hp: 75, speed: 2.4, scale: 1,    ai: 'rprobot', rp: 'drill', robot: true, noLegs: true, attacks: ['rpDrillJab', 'rpDrillRam'], scrap: [3, 5], poise: 20 },
  rb_drone:   { name: '집게 드론',     model: 'rb_drone',   hp: 36, speed: 3.6, scale: 1,    ai: 'rprobot', rp: 'drone', robot: true, noLegs: true, fly: true, attacks: ['rpPeck', 'rpSnatch'], scrap: [2, 3] },
  rb_horse:   { name: '말머리 거구',   model: 'rb_horse',   hp: 150, speed: 1.9, scale: 1.25, ai: 'rprobot', rp: 'horse', robot: true, attacks: ['rpFlame', 'rpPinch'], scrap: [5, 7], poise: 30 },
  rb_scorpion:{ name: '전갈 로봇',     model: 'rb_scorpion', hp: 110, speed: 2.7, scale: 1,  ai: 'rprobot', rp: 'scorpion', robot: true, attacks: ['rpTail', 'rpScPinch'], scrap: [4, 6], poise: 26, rider: 'rp_rider', satDrop: .18, satSpeed: .55 },   // [scorpsink] satDrop: 움직이는 다리가 부서지면 몸이 내려앉는 최대 m (예전엔 다리 길이 .63 m 통째 → 땅에 파묻힘) · satSpeed: 그때 남은 고정 다리로 절뚝이며 움직이는 속도 배율 · rider: 등장할 때 안장에 태울 뮤턴트
});
BURN.noPanic.push('rb_skull', 'rb_drill', 'rb_drone', 'rb_horse', 'rb_scorpion', 'rp_brute');   // 로봇·거구는 불붙어도 패닉 없음
Object.assign(SCREAM.voice, { rp_brawler: .84, rp_welder: .86, rp_brute: .66, rp_skinny: 1.16, rp_wrench: .82, rp_remote: .9, rp_riveter: .88, rp_rider: .84 });   // 뮤턴트: 낮고 굵은 비명
// 로봇 부위·파괴 골드 (작은 노란 글씨 — 로봇이면 game.goreBonus가 이 표를 먼저 봄) + 공용 하반신 파괴·전갈 탈취
export const RB_GORE = {
  head: { label: '부품', v: 1 }, arm: { label: '부품', v: 1 }, hand: { label: '부품', v: 1 }, leg: { label: '부품', v: 1 }, shin: { label: '부품', v: 1 },
  crush: { label: '부품', v: 1 }, crushHead: { label: '부품', v: 1 }, homerun: { label: '부품', v: 2 },
  shatter: { label: '고철', v: 3 }, bisect: { label: '두 동강', v: 3 }, blast: { label: '폭발', v: 2 },
  thrown: { label: '고철', v: 2 },     // 뮤턴트를 들어 던져 로봇을 부숨
  tank: { label: '폭발', v: 3 },       // 말머리 거구 등 연료통 폭발
  lower: { label: '두 동강', v: 2 },   // 전갈 꼬리로 하반신 파괴 (뮤턴트·로봇 모두)
  steal: { label: '탈취', v: 3 },      // 빈 전갈 로봇에 올라탐
};
// 행동 수치 (초·m·배율)
export const ROBOTPARK_FOES = {
  // 뮤턴트 — cool: 공격 간격(초) · combo: 바로 이어 칠 확률
  brawler: { cool: [.7, 1.3], combo: .55, poundP: .22 },                 // 원투(rpJab → rpHook) · 가끔 두 주먹 내려찍기 (잡아 던지기 쉬움 — 버팀 없음)
  welder:  { cool: [1.2, 1.8], torchP: .7, reach: 1.7, torch: { range: 1.9, depth: .55, dmg: 1.5, tick: .12, ignite: 2.4 } },   // 붙으면 토치(확률) 아니면 주먹 · 토치 불꽃 판정
  brute:   { cool: [1.3, 2.0], sweepP: .4 },
  skinny:  { cool: [.35, .7], leap: [2.2, 4.5], leapP: .45, zig: 2.2, back: .35 },   // 지그재그로 파고들어 할퀴고 깡충 물러남 · leap: 덮치는 거리
  wrench:  { cool: [1.0, 1.6], sideP: .4 },
  // 조종기: 거리를 두고 근처 로봇에게 명령(돌진·강화). 쓰러지면 연결된 로봇이 halt초 멈춤 (이 지역의 우선 처리 목표)
  remote:  { keep: [4.5, 6.5], back: 2.6, range: 10, cd: [4.0, 5.5], first: [1.5, 2.5], boost: 4, boostSpeed: 1.4, link: 14, halt: 3 },
  // 리벳총: 거리를 두고 겨눔(예고) → n연사 (리벳은 곧게 날아감 — 깊이를 비키면 피함). 부스 뒤에 숨기는 스테이지 배치 몫
  riveter: { keep: [4.5, 6.5], back: 2.6, range: 8.5, cd: [2.2, 3.2], first: [1.0, 1.8], n: 3, gap: .14, speed: 15, dmg: 4, life: 1.0, knock: 1.2 },
  // 로봇
  skull:   { keep: [3.4, 5.5], saw: 1.55, cd: [2.4, 3.4], first: [1.0, 1.6], gap: .075, speed: 22, dmg: 2, life: .55, spread: .1, knock: .4 },   // 회전 기관총: gap초마다 한 발 · saw m 안이면 톱날 팔
  drill:   { ram: { min: 2.5, max: 9, dz: .5, cd: [3.0, 4.5], first: [1.5, 2.5], speed: 10.5, accel: 28 }, wall: { stun: 1.8 }, jab: 1.6 },   // 직선 돌진: 벽·장애물·화면 끝에 박히면 stun초 멈춤 (반격 틈)
  drone:   { hover: .55, bob: .08, snatch: { cd: [4, 6], first: [2, 3], range: 7, dive: 9, carryY: 2.1, carryT: 2.0, dropDmg: 10, mash: 6, breakDmg: 12 }, peck: 1.1 },   // 낚아채기: 머리 위 → 내리꽂음 → carryY m까지 들어 carryT초 → 떨어뜨림 (J를 mash번 누르면 빠져나옴, 드론이 breakDmg 이상 맞아도 놓침)
  horse:   { keep: [2.0, 2.8], cd: [2.6, 3.6], first: [1.2, 2.0], pinch: 1.8, flame: { range: 3.1, depth: .65, dmg: 2, tick: .12, ignite: 3 }, tank: { hp: 26, back: 1.0, radius: 2.8, dmg: 34 } },   // 등 연료통: 뒤에서 맞은 피해가 hp를 넘으면 폭발 (주변 모두 휘말림)
  // 전갈 로봇: 기수가 몰고 다니며 꼬리 휘두르기(원 범위) · 집게 찌르기. 기수가 떨어지거나 죽으면 빈 채로 멈춤 → 주인공이 L로 올라탐
  scorpion: {
    cd: [2.4, 3.4], first: [1.2, 2.0], near: 2.1, pinch: 1.7, pinchCd: [1.1, 1.7],
    tail: { r: 2.3, rIn: .25, dmg: 14, knock: 7, launch: 4.5, heroDmg: 22 },   // 꼬리 원 범위(m) · 피해(heroDmg = 주인공이 탔을 때 적에게)
    // [scorpanim] 꼬리 휘두르기 모션 (2026-12-04 "전갈 꼬리를 휙 휘둘러서 상대방 허리 아래를 박살내야해") — rpTail·rpTailP·scTailMate 공통, 각도는 라디안
    //  예고(startup): 몸을 반대로 coil만큼 비틀고 squat m 낮춤, 꼬리는 cock(뿌리·끝)만큼 더 치켜 감음 →
    //  휘두름(active): drop 비율 동안 꼬리를 low(뿌리·끝)로 낮게 쭉 펴고, 몸통째 한 바퀴 + over(관성) — 빠르게 시작해 끝에서 느려짐(ease 지수) →
    //  회복(recovery): 관성만큼 되돌아오며 꼬리를 다시 머리 위로 감음. 판정은 낮게 편 꼬리가 상대 쪽을 지나가는 순간(lowMin 이상 펴졌을 때)
    swing: { coil: .7, squat: .07, cock: [-.3, -.35], low: [1.35, 1.9], drop: .2, over: .55, ease: 2.2, lowMin: .6, hitstop: .11, rider: { lean: .3, arm: 2.5 } },
    seat: [-.02, .78],          // 안장 자리 [앞뒤(m), 높이(m)] — 배율 곱함
    dropHit: 9,                 // 기수가 이 피해 이상 한 번에 맞거나 넘어지면 떨어짐
    mount: 1.5,                 // 빈 전갈에 올라타는 거리(m, L 키)
    // [scorpride] 고전 벨트스크롤 탈것 오마주 (사용자 2026-12-04 "고전게임 황금도끼의 탈것에 대한 패러디 내지 오마쥬야 비슷하게 구현되어야 해")
    //  heroDrop: 탄 전갈이 이만큼 맞거나(누적) 넘어뜨리기·폭발을 맞으면 주인공이 굴러떨어지고 전갈은 빈 채로 남음 (throwDmg 떨어질 때 피해, throwKnock·throwLaunch 날아가는 힘)
    //  steal: 빈 전갈을 본 뮤턴트가 달려가 다시 올라탐 — range(m) 안, cd 다시 노리기까지(초), speed 달리기 배율, chance 노릴 확률(생각할 때마다)
    //  jumpMount: 점프해서 빈 전갈 위(이 거리 m 안)에 내려앉으면 올라탐
    heroDrop: 16, throwDmg: 4, throwKnock: 5, throwLaunch: 5.5,
    steal: { range: 7, cd: [1.5, 3.0], speed: 1.35, chance: .6 },
    jumpMount: .95,
    ride: { speed: 4.4, zspeed: 3.2, hpMul: 1.0, invuln: .6,   // 주인공이 탄 전갈: 속도 · 탈 때 체력 배율 · 내릴 때 무적(초)
            // [scorpride] 2026-12-04 사용자 "상자나 폭발 드럼통 등을 타격 못할뿐 아니라 대쉬 공격도 못하고, 점프도 못하고 있어. 점프 공격은 못하더라도 대쉬 공격은 가능해야해"
            //  대쉬(I 또는 방향 두 번): dashSpeed m/s로 dashTime초 질주, 쿨다운 dashCd초 · 대쉬 중이나 끝난 뒤 dashAtkWindow초 안에 J = 집게 들이받기(ATTACKS.rpScDash)
            //  K = 점프(jump m/s, 공중에선 공격 못 함 — 이동만 airCtl 배율)
            dashSpeed: 11, dashTime: .22, dashCd: .45, dashAtkWindow: .25, jump: 7.2, airCtl: .8 },
  },
  // 하반신 파괴(전갈 꼬리): 사람 몸은 다리가 떨어져 나가 상반신만으로 기어다님, 다리 달린 로봇은 주저앉음
  lower: { hp: 1, speed: .55, trail: .22, smear: .3, bite: [1.4, 2.2], spurt: 3, lift: .2, robotDmg: 40 },   // hp: 남는 체력(다시 맞으면 죽음) · speed m/s · trail: 피 자국 간격(초) · smear: 바닥에 끌린 핏자국 크기(m) · bite: 할퀴기 간격 · robotDmg: 다리 없는 로봇이 받는 피해
  // 로봇 파괴 연출
  oil: { max: 48, grow: .5, rMax: .75, color: [.05, .044, .038], shine: [.2, .19, .17], alpha: .88 },   // 검은 기름 웅덩이 (최대 개수 · 번지는 속도 m/s · 최대 반지름)
  bolts: 5,            // 부위가 떨어질 때 튀는 나사·너트 수
  eyeBlink: 3.5,       // 떨어진 로봇 머리의 붉은 눈이 깜빡이다 꺼지기까지(초)
};

// [scorpmate] 동료 전갈 로봇 (2026-12-04 사용자: '이 스테이지에서 전갈을 타면 이후 전갈을 획득할수 있다' · '동료 로봇 대신 데리고 다닐수 있음')
//  빈 전갈에 처음 올라타면 영구 해금(meta.unlocks.scorpionMate) → 아지트 '동료 업그레이드' 창에서 동료를 펄리수 / 전갈 로봇 중 고름(meta.mate)
//  혼자 따라다니며 싸움(꼬리 휘두르기 → 맞은 적 하반신 파괴), 옆에서 L = 올라타 조종(J 꼬리), 다시 L = 내리면 동료로 돌아감. 쓰러지면 펄리수처럼 자가 수리 뒤 복귀
export const SCORP_MATE = {   // [scorpmate]
  model: 'rb_scorpion', scale: 1.0, radius: .5,   // 모델 · 크기 배율 · 몸 판정 반경(m)
  hp: 120,              // 최대 체력
  power: 1.0,           // 공격 배율 (특성 '펄리수 강화'도 곱해짐)
  speed: 4.0,           // 걷는 속도 m/s
  follow: 1.8,          // 적이 없을 때 주인공 뒤로 떨어져 따라오는 거리(m)
  near: 1.9,            // 적이 이 거리(m) 안이면 꼬리 휘두르기
  keep: 1.3,            // 적에게 다가가 멈추는 거리(m) — 꼬리 원 안쪽에 들게
  cd: [1.6, 2.4],       // 꼬리 휘두르기 사이 간격(초, 무작위)
  first: .6,            // 적을 처음 만났을 때 첫 꼬리까지(초)
  dmg: 12,              // 꼬리 피해 (맞은 적은 하반신 파괴 — robotpark_foes.js lowerBreak)
  gold: true,           // 동료 꼬리로 하반신 파괴해도 골드 '두 동강' 지급 (주인공이 탔을 때와 같은 규칙)
  koTime: 9,            // 쓰러진 뒤 자가 수리까지(초) — 펄리수와 같음
  koReviveRatio: .35,   // 복귀 때 체력 비율 — 펄리수와 같음
  dmgTaken: 1.0,        // 받는 피해 배율
  poise: 20,            // 꼬리를 휘두르는 동안 이 피해까지는 안 끊김 (적 전갈은 26)
};
// [scorpride] 주인공이 탄 전갈 대쉬 공격: 집게를 앞으로 벌려 내밀고 들이받으며 미끄러짐 (적·상자·드럼통 모두, 넘어뜨림). 판정은 공용 tryHits (dash = 미는 속도 m/s)
ATTACKS.rpScDash = { startup: .05, active: .28, recovery: .30, range: [0, 1.7], depth: .85, dmg: 24, knock: 14, zone: 'mid', hitstop: .13, anim: 'rpscdash', knockdown: true, launch: 4.5, dash: 9.5, shake: .3 };
ATTACKS.scTailMate = { startup: .24, active: .30, recovery: .34, anim: 'rptail', foe: 'rp', rp: 'tail' };   // [scorpmate] 동료 전갈 꼬리 휘두르기 (바닥 예고 없이 빠르게, 적만 맞음) · [scorpanim] 타이밍
ATTACKS.scTailSpin = { startup: .20, active: .62, recovery: .40, anim: 'rptail', foe: 'rp', rp: 'tail', turns: 2, rMul: 1.3 };   // [scorpup] 꼬리 회전: 둘러싸이면 두 바퀴(두 바퀴째에 다시 맞음), 반경 ×1.3

// ================= [ending] 엔딩 (2026-12-06 사용자 설정) — js/ending.js =================
// 챕터 6에서 트리플 골든 드래곤을 쓰러뜨리면(본 게임, BOSS DOWN!! 결과 뒤) 컷신: 공통 3컷 → 데려온 동료에 따라 갈림 → 큰 영어 글씨 → 짧은 스텝롤
//  펄리수: 하이퍼셀로 기억을 되찾음 → 인간형 안드로이드 몸 → 나이트클럽의 꿈 → HAPPY ENDING  (뒤: 인간형 펄리수 해금 — 채찍, 전용 업그레이드, 나이트클럽 발전 기금)
//  전갈 로봇(사용자 글의 '지네 로봇'): 코드네임 BFG → 주인공의 썩소 → 세상을 불태움 → HAPPY ENDING!!  (뒤: 플라즈마 연발탄, 전용 업그레이드)
// 그림은 docs/art/ending/generate.sh (힉스필드) → tools/pixelize_intro.py 384x216. 컷 형식은 INTRO와 같고, lines = 컷 안에서 차례로 찍히는 자막(말한 사람 who는 이름표)
//  아무 키·클릭 = 다음 자막/컷, Esc = 스텝롤까지 건너뜀. 마지막 큰 글씨 카드는 키를 눌러야 넘어감 (minCard초 뒤부터)
export const ENDING = {
  fade: .9, typeMs: 55, textDelay: .6, lineGap: 1.1,   // 컷 겹침(초) · 한 글자 간격(ms) · 첫 자막까지(초) · 자막 사이 쉬는 시간(초)
  minCard: 1.8,          // 마지막 HAPPY ENDING 카드: 이 시간(초)이 지나야 키로 넘어감
  roll: 16,              // 스텝롤이 다 올라가는 시간(초)
  music: 'title',        // 엔딩 동안 틀 곡 (MUSIC.tracks) — 갈래에 music이 있으면 그 곡 (펄리수 = ending_pearl, 전갈은 아직 전용 곡 없음 → 타이틀 곡)
  common: [
    { img: 'img/ending/e1_slain.png?v=20261213', dur: 5.5, from: [1.16, 0, 3], to: [1.02, 0, -1], embers: true, lines: [['', '드디어… 트리플 골든 드래곤을 해치웠다.']] },
    { img: 'img/ending/e2_cell.png?v=20261213',  dur: 6.0, from: [1.04, 0, 0], to: [1.16, 1, -1], lines: [['', '드래곤의 시체 속에서 하이퍼 에너지 셀을 발견했다.']] },
    { img: 'img/ending/e3_hope.png?v=20261213',  dur: 6.5, from: [1.0, 0, 0], to: [1.12, 0, 2], lines: [['', '이걸로… 문명을 다시 되살릴 수 있다.'], ['', '하지만 내가 왜 그딴 짓을 하겠나.']] },
  ],
  pearl: {
    music: 'ending_pearl',   // 여동생을 구한 엔딩 곡
    cuts: [
      { img: 'img/ending/p1_wake.png?v=20261213',  dur: 7.5, from: [1.04, 2, 0], to: [1.14, -1, 0], lines: [['', '하이퍼셀을 펄리수에 장착하자, 펄리수가 갑자기 기억을 되찾았다.'], ['펄리수', '오… 오빠…'], ['슈퍼 맥스', '펄리수! 기억이 돌아왔나!!']] },
      { img: 'img/ending/p2_body.png?v=20261213',  dur: 5.5, from: [1.02, 0, 0], to: [1.12, 0, -1], lines: [['', '이후, 펄리수에게 인간형 안드로이드 몸을 달아 주었다.']] },
      { img: 'img/ending/p3_dream.png?v=20261213', dur: 7.0, from: [1.06, 0, 1], to: [1.16, 0, -2], lines: [['펄리수', '오빠, 돈을 더 모아서… 세계 최고의 나이트클럽을 만들고 싶어.'], ['', '채찍을 든 펄리수가 반짝이는 눈으로 먼 하늘을 보며 말했다.']] },
    ],
    card: { img: 'img/ending/p4_happy.png?v=20261213', title: 'HAPPY ENDING', cls: 'pearl' },
    unlockLines: ['인간형 펄리수 해금 — 채찍이 기본 무기인 동료', '아지트 펄리수 창: 안드로이드 업그레이드 · 나이트클럽 발전 기금'],
  },
  scorpion: {
    music: 'title',   // 전갈 로봇 엔딩은 타이틀 곡 (2026-12-06 사용자: '전갈로봇을 선택했을때는 이곡이 안나오고 타이틀곡이 다시 나오게 하자')
    cuts: [
      { img: 'img/ending/s1_bfg.png?v=20261213',   dur: 7.0, from: [1.04, -1, 0], to: [1.14, 1, 0], lines: [['', '하이퍼셀을 전갈 로봇에 장착하자, 전갈 로봇에게서 갑자기 음성이 들려왔다.'], ['전갈 로봇', '코드네임 BFG. 이제부터 에너지 무기를 발사 가능합니다.']] },
      { img: 'img/ending/s2_smirk.png?v=20261213', dur: 5.0, from: [1.04, 0, 0], to: [1.2, 0, -2], lines: [['슈퍼 맥스', '오호… 이걸로 세계 정복도 가능하겠군!']] },
    ],
    card: { img: 'img/ending/s3_happy.png?v=20261213', title: 'HAPPY ENDING!!', cls: 'scorp' },
    unlockLines: ['전갈 로봇 BFG — 플라즈마 연발탄', '아지트 동료 창: BFG 업그레이드'],
  },
  // [trueend] 진 엔딩 (2026-12-12 사용자 글 — 오타만 고침: '수퍼맥스' → 슈퍼 맥스, '복종할 곳이다' → 것이다). 공통 3컷 뒤 이 컷 → 같은 그림 위에 큰 글씨 '슈퍼해피엔딩'(사용자 요청 예외)
  //  컷은 엎드린 갱스터(그림 아래)에서 시작해 위로 올려다봄 (translate 음수 = 아래쪽을 보여 줌). 자막 컷은 그림 상자를 6vh 올리고(lift — 주인공 머리는 안 잘리고 갱스터는 보이게), 카드 동안은 아래 띠를 걷음(style.css)
  //  알파3: 2회차에 1회차와 다른 동료로 엔딩 + 그 회차 나이트클럽 손님 0 (meta.js a3Ending), 또는 동료 둘을 데려와 용을 잡음. 그림 docs/art/ending/generate.sh (TRUE=1)
  true: {
    music: 'title',   // 전용 곡 없음 → 타이틀 곡
    cuts: [
      { img: 'img/ending/t1_ruler.png?v=20261213', dur: 9.0, lift: 6, from: [1.2, 0, -8], to: [1.0, 0, 0], embers: true, lines: [['슈퍼 맥스', '보아라, 하찮은 노예들아. 누가 진정한 세계의 정복자인지.'], ['', '슈퍼 맥스는 세계의 지배자가 되었다. 이제 육포가 되고 싶지 않은 모든 이들이 그에게 복종할 것이다.']] },
    ],
    card: { img: 'img/ending/t1_ruler.png?v=20261213', title: '슈퍼해피엔딩', cls: 'true', from: [1.04, 0, -1.9], to: [1.0, 0, 0] },   // 카드도 엎드린 갱스터(그림 아래쪽)가 잘리지 않게 조금만 확대
    unlockLines: [],
  },
  // 짧은 스텝롤 (제목 · 줄). 이름은 실명 대신 역할만 (사용자가 이름을 주면 바꿈)
  staff: [
    ['TRIPLE GOLDEN DRAGON', ''],
    // 스텝롤 이름 (2026-12-06 사용자: '스텝롤은 오지훈(ojihoon) 이다')
    ['기획 · 감독', '오지훈 (ojihoon)'], ['게임 디자인', '오지훈 · Claude'], ['프로그래밍', 'Claude'], ['복셀 아트 · 연출', 'Claude'],
    ['일러스트', 'Higgsfield GPT Image · 오지훈 감수'], ['음악', 'Suno (오지훈 제작)'], ['효과음', '오지훈 녹음 선별 · WebAudio 합성'],
    ['테스트 플레이', '오지훈'], ['', ''], ['THANK YOU FOR PLAYING', ''],
  ],
};

// ================= [chcuts] 챕터 시작 컷신 (2026-12-07 사용자 줄거리 "일단 위와같이 스토리 정리했다") — ending.js playCuts =================
// 보스를 잡고 아지트에서 다음 챕터로 갈 때(깬 챕터 고르기도) 그 챕터 첫 장면 전에 재생. 자막은 사용자 글이 바탕(2026-12-07 사용자 "오타랑 어법이 이상한건 고쳐" — 오타·어법만 다듬음). 줄거리는 사용자가 씀 — 지어내지 말 것
//  그림 img/chapters/ (docs/art/chapters/generate.sh → generate_noir.sh — 날씨·색은 첫 그림 그대로, 느와르 조명 대비·진지한 표정만 (사용자 "블랙코메디는 진지한 얼굴로" "날씨는 원래 스테이지랑 같게") → tools/pixelize_intro.py). 컷 형식·조작은 엔딩과 같음 (아무 키 = 다음, Esc = 건너뛰기)
//  타이밍(fade·typeMs·textDelay·lineGap)은 ENDING 값을 씀. 무기방 Shift+C = 챕터 컷신 차례로 보기
export const CHAPTER_CUTS = {
  enabled: true,
  music: 'cuts',    // 컷신 동안 틀 곡 (MUSIC.tracks — 인트로 곡 전체판, null = 음악 없음) → 컷신이 끝나면 서서히 멈추고 챕터 음악
  2: [   // 철거반장의 금고 → 돈은 사이보그 폭주왕에게
    { img: 'img/chapters/c2_safe.png?v=20261213', dur: 4.5, from: [1.02, 0, 0], to: [1.12, 0, -1], lines: [['슈퍼 맥스', '뭐야, 생각보다 돈이 없잖아.']] },
    { img: 'img/chapters/c2_gang.png?v=20261213', dur: 7.5, from: [1.12, 0, 2], to: [1.02, 0, 0], lines: [['철거반장', '크흐흐… 너무 늦었어. 돈은 진작에 거의 다 사이보그 폭주왕한테 털렸거든.']] },
    { img: 'img/chapters/c2_dumb.png?v=20261213', dur: 4.0, from: [1.0, 0, 0], to: [1.14, 0, 0], lines: [['슈퍼 맥스', '너희들… 설마 호구였던 거냐?']] },
    { img: 'img/chapters/c2_cadillac.png?v=20261213', dur: 5.0, from: [1.16, -2, 0], to: [1.02, 1, 0], embers: true, lines: [['슈퍼 맥스', '할 수 없군. 그 돈은 내가 직접 뺏도록 하지.']] },
  ],
  3: [   // 폭주왕의 머리 → 돈은 인육 육포로
    { img: 'img/chapters/c3_head.png?v=20261213', dur: 8.0, from: [1.04, 0, 0], to: [1.14, 0, -1], lines: [['슈퍼 맥스', '내 돈 어딨어?'], ['사이보그 폭주왕', '후후후… 늦었군. 내가 가진 돈은 이미 인육 육포를 사는 데 다 썼다. 먹어 볼 자신 있나?']] },
    { img: 'img/chapters/c3_jerky.png?v=20261213', dur: 5.0, from: [1.02, 0, 0], to: [1.16, 0, 0], lines: [['슈퍼 맥스', '뭐야, 이거 맛있잖아. 공장이 어디야?']] },
  ],
  4: [   // 육포 공장 → 진짜 주인은 지옥 나이트클럽 여주인 (슈퍼 맥스의 나레이션)
    { img: 'img/chapters/c4_factory.png?v=20261213', dur: 7.5, from: [1.12, 0, 1], to: [1.02, 0, -1], lines: [['', '결국 여기에도 돈은 없었다.'], ['', '이 육포 공장의 진짜 주인이 지옥 나이트클럽의 여주인이라는 걸 알아냈다.']] },
    { img: 'img/chapters/c4_queen.png?v=20261213', dur: 7.0, from: [1.02, 0, 0], to: [1.14, 0, -1], embers: true, lines: [['', '그 여자가 모은 돈으로 금괴를 사서 쌓아 두고 있다는 것도.'], ['', '내 금괴야, 기다려라.']] },
  ],
  5: [   // 텅 빈 클럽 금고 → 금괴를 들고 달아나는 뮤턴트
    { img: 'img/chapters/c5_vault.png?v=20261213', dur: 4.5, from: [1.02, 0, 0], to: [1.16, 0, -1], lines: [['슈퍼 맥스', '도대체 내 금괴는 어디 있는 거야!']] },
    { img: 'img/chapters/c5_thief.png?v=20261213', dur: 7.0, from: [1.04, 1, 0], to: [1.14, -1, 0], lines: [['', '그때, 숨어서 지켜보던 뮤턴트가 금괴 몇 개를 들고 달아났다.'], ['슈퍼 맥스', '이봐, 거기 너! 딱 봐도 수상하잖아!']] },
  ],
  6: [   // 뮤턴트 두목의 머리 → 금괴는 트리플 골든 드래곤의 간식 → 대공동으로
    { img: 'img/chapters/c6_head.png?v=20261213', dur: 8.0, from: [1.04, 0, 0], to: [1.12, 0, -1], lines: [['뮤턴트 두목', '근면 성실하게 세계 정복을 준비하는 우리를 왜 건드리는 거냐.'], ['슈퍼 맥스', '세계 정복이고 뭐고, 나는 금괴에만 관심 있어.']] },
    { img: 'img/chapters/c6_head.png?v=20261213', dur: 8.0, from: [1.12, 0, -1], to: [1.2, 0, -2], lines: [['', '뮤턴트 두목이 피식 웃었다.'], ['뮤턴트 두목', '그 금괴는 우리 주인님의 간식이다. 너 따위가 넘볼 물건이 아니야.'], ['슈퍼 맥스', '너희 주인? 그게 누구냐?']] },
    { img: 'img/chapters/c6_dragon.png?v=20261213', dur: 6.5, from: [1.16, 0, 2], to: [1.02, 0, 0], embers: true, flash: true, lines: [['뮤턴트 두목', '트리플 골든 드래곤. 이 세계의 주인.']] },
    { img: 'img/chapters/c6_bike.png?v=20261213', dur: 7.0, from: [1.04, -1, 0], to: [1.16, 1, -1], lines: [['', '트리플 골든 드래곤을 찾아, 나는 세상 끝에 있다는 대공동으로 향했다.']] },
  ],
};

// [ending] 엔딩 뒤 인간형 펄리수 (pearl_mate.js · 모델 chars_nightclub.js pearl_android): 채찍이 기본 무기 (FLEX 'whip' — 사거리 WEAPONS.whip.reach)
export const PEARL_ANDROID = {
  model: 'pearl_android', scale: 1.0,
  hp: 140, power: 1.0, speed: 4.3,   // 기본 체력 · 공격 배율 · 걷는 속도(m/s)
  weapon: 'whip',                    // 늘 들고 있는 무기 (내구도 줄지 않음)
  combo: ['lash', 'lash', 'lashPull'],   // 채찍 콤보 (마지막은 휘감아 당기기)
  near: 1.55,                        // 이 거리(m, 채찍 사거리 배율 곱함) 안이면 휘두름
  keep: 1.35,                        // 적과 떨어져 서는 거리(m) — 채찍 끝에 걸리게
  cool: [.35, .1, .7],               // 콤보 단계별 다음 공격까지 쉬는 시간(초)
  spinCd: 3.2,                       // 회전 채찍(q_spin) 간격(초)
  shock: { t: .8, stun: .55 },       // 전기 채찍(q_shock): 감전 표시 시간·추가 경직(초)
  twin: { spd: 1.15, pow: 1.1 },     // 쌍채찍(q_twin): 공격 속도·위력 배율
  // [pearlskills] 2026-12-06 사용자 "펄리수 공격스킬이 그냥 쌍채칙 휘두르는 정도로 끝나는건 좀 아쉬워" — 업그레이드로 하나씩 열리는 기술
  heel: { near: .95, cd: 1.6 },      // 하이힐 킥(q_heel): 적이 이 거리(m) 안으로 붙으면 걷어참, 간격(초)
  fling: { cd: 4.5, vx: 7.5, vy: 9, dmg: 14, maxScale: 1.25, slamR: 1.5, slamDmg: 12, slamKnock: 6 },   // 채찍 내동댕이(q_fling): 휘감아 당기기에 맞은 적을 머리 위로 넘겨 뒤로 패대기 — 간격(초)·날아가는 속도·피해, 이보다 큰 덩치·보스는 못 넘김, 떨어진 자리 반지름 slamR(m) 안 적은 쓰러짐(피해·넉백)
  flurry: { on: true, lab: false, cd: 7, near: 2.4, finDmg: 3, finKnock: 5, finLaunch: 3.5, text: '오호호호호!!' },   // [pqflurry] 채찍 난타(사용자 "나이트클럽에서 적들이 쓰던. 오호호호호!! 하고. 웃으면서 마구 채칙을 난타하는 기술을 펄리수가 썼으면 해"): 켬 · true면 무기방에서만(2026-12-07 사용자 "펄리수 지금 상태 좋다 업데이트 해줘" → 본 게임도, 업그레이드 없이 늘) · 간격(초) · 이 거리 안 적에게 씀 · 마지막 한 대 피해 배수·넉백·띄움 · 머리 위 웃음 글씨
  neck: { hp: .35, cd: 6,
    stage: { on: true, wrap: .4, squeeze: .55, rip: .35, dist: 1.3, lift: .28, hitstop: .09 } },   // [pqchoke] 처형 연출(2026-12-07 "펄리수 지금 상태 좋다 업데이트 해줘" → 본 게임도 · 처음엔 무기방 시험 — 사용자 "그 기술이 일반 채칙질하고 별로 구별이 가지 않아" → "무기방에서 시험해 보자"): 켬 · 감기·조이기·뜯은 뒤 시간(초) · 적을 끌어다 세우는 거리(m) · 발끝이 들리는 높이 · 뜯는 순간 멈칫(초)          // 목 조르기 처형(q_neck): 체력이 이 비율 이하인 (보스 아닌) 적을 휘감아 당기면 목을 뜯어냄, 간격(초)
  nova: { n: 3, r: 2.6, cd: 9, warn: .25, dur: 1.4, dmg: 16, stun: 1.0, tick: .45 },   // 방전(q_nova): 반지름 r 안에 적이 n 이상이면 발밑 전기 바닥 — 간격(초), 예고·지속(초), 적 피해(공격 배율 곱함)
};
// [ending] 나이트클럽 발전 기금 (펄리수 엔딩 뒤 아지트 펄리수 창): 골드를 step씩 투자 → 누적이 단계 문턱을 넘으면 클럽이 커짐
//  단계마다 골드 획득 +scrap, 펄리수 공격력 +pow (누적). 마지막 단계 = 세계 최고의 나이트클럽
export const NC_FUND = {
  step: 100,             // 투자 한 번 (버튼: step · bulk · 가진 만큼 — step 단위로 내림)
  bulk: 1000,
  // 단계 (at = 넣은 골드 누적). [fundcosmos] 2026-12-06 사용자 "세계 최고의 나이트 클럽에 그치지 말고, 액수를 점점 더 많이 받는 조건으로, 태양계 최고 -> 우주 최고까지"
  //  say = 그 단계부터 제목 옆 펄리수 말 (없으면 앞 단계 말)
  levels: [
    { at: 300,    name: '지하 창고 바', say: '오빠, 세계 최고의 나이트클럽을 만들고 싶어' },
    { at: 900,    name: '동네 클럽' },
    { at: 2000,   name: '폐허 뉴욕 명소' },
    { at: 4000,   name: '성당 클럽' },
    { at: 7000,   name: '동부 최대 클럽' },
    { at: 11000,  name: '세계 최고의 나이트클럽', say: '세계는 너무 좁아. 오빠, 다음은 하늘이야' },
    { at: 16000,  name: '대륙 횡단 클럽 열차' },
    { at: 23000,  name: '궤도 정거장 클럽' },
    { at: 32000,  name: '달 뒷면 클럽' },
    { at: 44000,  name: '화성 돔 클럽' },
    { at: 60000,  name: '소행성대 클럽 함대' },
    { at: 80000,  name: '목성 위성 클럽' },
    { at: 105000, name: '토성 고리 클럽' },
    { at: 135000, name: '태양계 최고의 나이트클럽', say: '태양 하나론 조명이 모자라. 별들까지 가자' },
    { at: 175000, name: '이웃 별 클럽' },
    { at: 225000, name: '성운 클럽' },
    { at: 290000, name: '은하 중심 블랙홀 클럽' },
    { at: 370000, name: '은하 최고의 나이트클럽', say: '오빠, 우주 끝까지 음악을 틀자' },
    { at: 470000, name: '은하단 클럽 연합' },
    { at: 600000, name: '우주 최고의 나이트클럽', say: '여기가 우주에서 제일 신나는 곳이야. 고마워, 오빠' },
  ],
  scrap: .04, pow: .05,  // 단계마다 골드 획득 +4% · 펄리수 공격력 +5%
};
// [ending] 전갈 로봇 BFG (scorp_bfg.js): 하이퍼셀로 플라즈마 연발탄 — 동료일 때 스스로, 주인공이 타면 앞으로 자동 사격
export const BFG = {
  range: 9,              // 이 거리(m) 안의 적을 겨눔
  cd: [1.5, 2.1],        // 연발 사이 간격(초, 무작위) — 업그레이드 '연사 회로'로 줄어듦
  burst: 3,              // 한 번에 쏘는 탄 수 (+연사 회로)
  gap: .11,              // 연발 탄 사이(초)
  speed: 17,             // 탄 속도(m/s)
  life: .9,              // 탄이 날아가는 시간(초)
  dmg: 16,               // 탄 피해 (전갈 공격 배율·플라즈마 출력 곱함)
  knock: 3.2,
  sever: .9,             // 부위 절단 정도 (플라즈마는 잘 끊음)
  blast: { r: 1.3, dmg: 14 },   // 폭발탄(z_blast) 폭발 반지름·피해
  charge: { cd: 7, r: 2.6, dmg: 60, speed: 11 },   // BFG 차지 포(z_charge): 큰 플라즈마 구 (간격·폭발 반지름·피해·속도)
  rideCd: .55,           // 주인공이 탔을 때 자동 사격 간격(초)
  color: [.55, 1, 1], core: [1, 1, 1],
  // [bfgquiet] 2026-12-12 사용자 "레이저를 마구 발사할 때마다 화면이 진동하고 프레임이 끊겨서 … 어지러워" → 전갈 BFG의 맞음·처치·폭발은
  //  화면 흔들림·히트스톱(정지)·화면 밀림 없음 (맞은 적만 살짝 떨림). 폭발 이펙트 크기 fx배·번쩍임 flash배, 폭발 소리는 sfxGap초에 한 번만
  quiet: { fx: .6, flash: .4, sfxGap: .18 },
};

// ================= [cavern] 챕터 6 '대공동' 길 연출 장치 — 무기방 End 키 = '대공동 시험장' (cavern.js · cavern_devices.js) =================
// 사용자 2026-12-05: "무조건 아래로 내려가기만 하지말고, 내려가는 방식도 계단만 쓸게 아니라. 엘레베이트 등도 이용하고, 잠깐 올라가는 구간도 있게 하는등 다채롭게 구성해 줘"
//  · "짧은 낭떠러지로 뛰어내리게 하는것도 좋다. 아래쪽에 물이 고여있고"
// 지상(0) → 지하 26 m를 일곱 가지 방법으로 오르내림: ① 무너진 고속도로 경사로 ② 화물 엘리베이터(위에서 싸움) ③ 멈춘 에스컬레이터 오르막(굴러오는 드럼통)
//  ④ 짧은 낭떠러지 → 폭포 웅덩이(물속은 느림, 전기가 닿으면 웅덩이 전체 감전) ⑤ 기울어진 빌딩 지붕 오르막 ⑥ 무너지는 지붕 미끄럼 ⑦ 둥지 리프트
// 높이는 x로만 바뀜 (stage.elev — 엘리베이터 자리는 그때그때 판 높이). 본 게임 챕터 흐름에는 아직 안 넣음 (무기방 시험장만)
// [tutroom] 튜토리얼 테스트 룸 (실내 실험실): 어둑한 형광등 빛, 흙빛 회색
export const TUT_BIOME = {
  ...BIOMES.city, city: false, nyc: false, name: '테스트 룸', puddles: null,
  sky: [0.16, 0.155, 0.145], fog: [0.17, 0.165, 0.155], fogNear: 22, fogFar: 70, hfog: [0.2, 1.5],
  light: { sky: [.44, .44, .45], ground: [.26, .25, .23], sun: [.58, .55, .5] },
  particles: { kind: 'dust', n: 28, size: .022, color: [.55, .53, .5], speed: .15, alpha: .28 },
};
export const CAVERN_BIOME = {
  ...BIOMES.city, city: false, nyc: false, name: '대공동', puddles: null,
  sky: [0.34, 0.31, 0.27], fog: [0.33, 0.29, 0.25], fogNear: 20, fogFar: 70, hfog: [0.5, 3.0],   // 흙먼지 낀 어두운 지하 공동 (채도 낮은 흙빛 — 선명한 색은 피와 아래 황금빛뿐)
  light: { sky: [.4, .38, .38], ground: [.29, .23, .17], sun: [.66, .52, .37] },                   // 천장 구멍으로 드는 흐린 빛
  particles: { kind: 'dust', n: 60, size: .035, color: [.5, .45, .4], speed: .25, alpha: .4 },
};
export const CAVERN = {
  L: 290,               // 시험장 길이(m) — 끝 6 m 안쪽에 오면 시험 클리어
  start: 'pipe',        // 시작 무기
  backZ: -12.5,         // 걷는 길 뒤 바닥 끝 = 뒤 암벽 앞면 z
  frontZ: 7,            // 바닥 앞 끝 z (앞면은 깊이 아래까지)
  bottomY: -96,         // 바닥 앞면·옆면이 내려가는 깊이(화면 아래 끝보다 아래)
  col: .5,              // 바닥 기둥 너비(m) — 경사로는 이 칸마다 계단처럼 보임 (판정은 매끈한 비탈)
  chunk: 16,            // 바닥·배경 토막(m) — 화면 근처만 그림
  // 길 (x 구간): y 평평 · from→to 비탈 · lift 엘리베이터(CAVERN.lift의 이름). kind = 바닥 색·장식 종류
  path: [
    { a: 0, b: 40, y: 0, kind: 'street', name: '무너진 거리 (지상)' },
    { a: 40, b: 55, from: 0, to: -6, kind: 'highway', name: '① 무너진 고속도로 경사로' },
    { a: 55, b: 92, y: -6, kind: 'ledge', name: '공동 위 턱' },
    { a: 92, b: 106, lift: 'cargo', kind: 'lift', name: '② 화물 엘리베이터' },
    { a: 106, b: 125, y: -46, kind: 'hall', name: '지하 상가 홀' },
    { a: 125, b: 135, from: -46, to: -42, kind: 'escalator', name: '③ 멈춘 에스컬레이터 (오르막)' },
    { a: 135, b: 160, y: -42, kind: 'mezz', name: '중이층 — 낭떠러지 끝' },
    { a: 160, b: 192, y: -49, kind: 'pool', name: '④ 폭포 웅덩이' },
    { a: 192, b: 215, y: -48.4, kind: 'bank', name: '웅덩이 둑 (수면 높이)' },
    { a: 215, b: 225, from: -48.4, to: -45, kind: 'roof', name: '⑤ 기울어진 빌딩 지붕 (오르막)' },
    { a: 225, b: 240, y: -45, kind: 'roof', name: '지붕 위' },
    { a: 240, b: 252, from: -45, to: -52, kind: 'slide', name: '⑥ 무너지는 지붕 미끄럼' },
    { a: 252, b: 255, y: -52, kind: 'rubble', name: '잔해 턱' },
    { a: 255, b: 265, lift: 'nest', kind: 'lift', name: '⑦ 둥지 리프트' },
    { a: 265, b: 290, y: -82, kind: 'nest', name: '용의 둥지 앞 (보스 자리)' },
  ],
  // 엘리베이터: top→bottom(m) · dur 내려가는 시간(초, 처음·끝은 천천히) · startDelay 올라선 뒤 출발까지(초) · band 판 위 걷는 폭(z — 밖은 승강로 낭떠러지, 난간)
  //  gateW 아래 출구 철문 두께(m, 도착 전엔 벽) · door 철문 높이(m) · combat 전투 구역(화면 잠김) · cx 잠긴 화면 가운데 x · waves 처음 웨이브
  //  drops 내려가는 동안 위에서 뛰어드는 무리(돌아가며) · dropEvery 뛰어드는 간격(초, 살아 있는 적이 maxAlive 아래일 때) · dropH 판 위 몇 m에서 뛰어내림
  //  shake 출발·도착 덜컹 세기 · glow 아래 황금빛(둥지)
  lift: {
    // 2026-12-05 사용자 "엘레베이터 하강 속도는 너무 느려서 박력이 없어" · "하강속도를 늘리고, 하강 길이를 더 길게해서 지금하고 비슷한 시간 하강하게" → 화물 8 m/45초 → 40 m/40초(약 5.5배 빠름), 둥지 6 m/30초 → 30 m/28초 (그 뒤 길 높이도 모두 그만큼 내려감), 중간에 덜컥 멈칫(jolts: 진행률 u에서 stop초 멈춤 + 큰 떨림·불꽃) · rumble 내려가는 동안 계속 떨림 · sparks 레일 불꽃(초당) · rush 위로 스치는 먼지 줄(초당)
    cargo: { top: -6, bottom: -46, dur: 40, startDelay: 1.2, jolts: [{ u: .3, stop: .45 }, { u: .68, stop: .35 }], joltShake: .45, rumble: .06, sparks: 16, rush: 30, band: [-2.6, 4.0], gateW: .5, door: 3, combat: true, cx: 99,
      waves: [['humanpig', 'humanpig', 'humanpig', 'humanpig'], ['skinner', 'skinner'], ['cannibal', 'brute']], drops: [['humanpig', 'humanpig'], ['cannibal'], ['humanpig', 'humanpig', 'humanpig'], ['skinner']],   // [cvzones] 기획서 구역 4: 인간돼지 떼 → 해체꾼 → 도살꾼·철거 덩치
     
      dropEvery: 5, maxAlive: 4, dropH: 4.5, shake: .25 },
    nest: { top: -52, bottom: -82, dur: 28, startDelay: 1.5, jolts: [{ u: .5, stop: .4 }], joltShake: .35, rumble: .04, sparks: 10, rush: 22, band: [-2.6, 4.0], gateW: .5, door: 3, combat: false, shake: .2, glow: true },
  },
  liftFallBonus: { label: '승강로 추락', v: 2 },
  zoneDrop: { h: 5, waterLie: 1.2 },   // [cvzones] 구역 등장: 'drop' 몇 m 위에서 뛰어내림 · 'water' 물속에 엎드려 있는 시간(초, 0~이 값 무작위 + 넘어짐 기본 0.8초)   // 엘리베이터 난간 밖으로 날아가 떨어진 적 (작은 노란 골드 글씨)
  // 에스컬레이터 굴러오는 드럼통: every 간격(초) · speed 굴러 내려오는 처음 속도(m/s, 비탈에서 accel m/s²만큼 빨라짐) · roll 평지에서 더 구르는 거리(m)
  //  from 주인공이 이 x 범위에 있을 때만 굴러옴 · dmg 주인공·펄리수 피해 · enemyDmg 적 피해 · knock 밀림 · launch 띄움 · hp 부수는 데 필요한 피해 · r 반지름 · bonus 깔려 죽은 적
  drums: { every: 3.6, speed: 3.2, accel: 2.4, roll: 7, from: [108, 136], dmg: 14, enemyDmg: 40, knock: 7, launch: 4, hp: 1, r: .45, bonus: { label: '드럼통 볼링', v: 2 } },
  // 폭포 웅덩이: a~b x 물 · depth 수면 높이(바닥 위 m — 발이 잠김) · wade 물속 이동 속도 배율 · splash 이 속도(m/s) 넘게 떨어지면 큰 물보라 · ripple 걸을 때 물살 입자(초당)
  //  drop 낭떠러지 x와 너비(이 구간 공중의 몸은 '추락사' 판정을 하지 않음 — 정해진 짧은 낙하라 피해 없음)
  //  elec 전기 바닥이 웅덩이에 닿으면 웅덩이 전체 감전: stun 경직(초) · dmg 주인공 피해 · enemyDmg 적 피해 · tick 같은 몸 다시 감전 간격 · minDur 최소 시간
  //  labZone 무기방 시험(Shift+End) 전기 바닥 · bonus 감전으로 죽은 적
  // 2026-12-05 사용자 "웅덩이로 뛰어내리는거는 gogogo -> 표시등으로 유도 할수 잇는데. 웅덩이가 물같기가 않았어" → guide 낭떠러지 앞 몇 m부터 GO ▶·경고등 · 물: 깊이 .35→.6(정강이까지 잠김)·청록 탁한 물빛·물결 반짝임·발 둘레 물결 고리·폭포 아래 거품·물가 거품 줄·떠다니는 잔해
  //  glint 수면 반짝임 개수 · foam 거품 색 · lamp 경고등 색
  // [cvpuddle] 바닥의 넓은 빗물 웅덩이 (2026-12-05 사용자 "바닥에 더 넓은 물웅덩이들을 넣어줘") — cavern_puddles.js
  //  per10m 10m당 시도 수 · size 가로 반지름 범위(m, 보통 스테이지 .45~1.5보다 넓게) · zr 앞뒤 반지름 비율 · dryK 비가 약한 곳 크기 배율 · minK 비가 약한 곳 생길 확률
  //  poolGap 폭포 웅덩이 양 끝에서 띄울 거리 · tint 물 색 · rim 젖은 가장자리 · alpha 불투명도 · ripple 물결 · refl 하늘 반사 · near 캐릭터가 비치는 거리 [가로, 앞뒤] · seed 배치
  puddles: { per10m: 2.2, size: [1.3, 3.2], zr: [.4, .7], dryK: .55, minK: .25, poolGap: 2, tint: [.13, .15, .17], rim: [.07, .066, .062], alpha: .72, ripple: 1, refl: .5, near: [4.5, 2.6], seed: 4127 },
  pool: { a: 160, b: 192, depth: .6, wade: .55, splash: 6, ripple: 10, tint: [.17, .27, .28], alpha: .8, drop: { x: 160, w: 9 }, guide: 14, glint: 70, foam: [.72, .76, .74], lamp: [1.6, .9, .25],
    elec: { stun: 1.1, dmg: 6, enemyDmg: 12, tick: .8, minDur: 2.5 }, labZone: { r: 1.3, warn: .6, dur: 3.5 }, bonus: { label: '감전', v: 1 } },
  waterfall: { x: 166, w: 4, z: -12.2, top: 14, n: 220, speed: 9 },   // 웅덩이 뒤 폭포: x·너비(m)·z·웅덩이 위 높이(m)·물줄기 입자 수·떨어지는 빠르기(m/s)
  slide: { v: 5.2, rubble: 6, shake: .04 },   // 무너지는 지붕: 바닥에 붙은 모두(조각 포함)를 아래로 미는 속도(m/s) · 초당 떨어지는 잔해 · 위에 있을 때 화면 떨림
  lampEvery: 14, lampH: 3.2,                  // 길 위 작업등 간격(m)·높이(바닥 위) — 불빛은 game.collectLights(stage.lamps)
  // 뒤 배경: 암벽(복셀 s m, 바닥 위 높이 h m, 두께 depth m) · 쓰러진 마천루 실루엣 [x, 너비, 길이, 기울기(도, 음수는 왼쪽으로)]
  rock: { s: .5, h: 13, depth: 2.5 },
  towers: [[18, 5, 20, 24], [112, 5, 18, 34]],   // 낮게 누워 있어야 화면 위 끝(길 뒤 약 5 m) 안에 실루엣이 들어옴 ([cvart] 암벽이 남은 구간에만 — 나머지는 먼 풍경이 대신)
  // [cvart] 2026-12-05 컨셉아트(docs/art/chapter6/concept/po_*_r1.webp)대로 길 뒤를 열어 먼 풍경을 보여 줌 — 사용자 "스샷을 찍어 그 스샷을 기본으로한 컨셉아트 생성 -> 컨셉을 보고 다시 레벨 제작"
  //  카메라는 그대로라 길 뒤로 보이는 띠는 화면 위 약 1/3. 그 안에 아래로 펼쳐진 폐허 마천루 바다 · 천장에 거꾸로 매달린 빌딩 끝 · 끊어진 고가도로 · 폭포 · 녹은 황금 강 · 안개 층
  //  walls 암벽을 남기는 x 구간(지상 거리의 벽돌 건물 · 지하 상가 · 둥지 오른쪽 암벽) · edgeZ 열린 구간의 바닥 뒤 끝 z(걷는 길 뒤 끝 −3.2보다 뒤, 원래 backZ −12.5 → 띠가 넓어짐) · jag 끝 들쭉날쭉 깊이(m)
  //  open 바닥 뒤를 여는 길 종류 · follow 먼 풍경이 카메라 높이를 따라가는 비율(1 = 같이 움직임 — 0.88이면 82 m를 내려가는 동안 풍경이 약 10 m 올라와 하강이 읽히고 아래 황금 강이 차츰 드러남)
  //  haze 먼 풍경 안개 색 · hazeNear/Far 안개가 짙어지는 거리(z, m) · hazeMax 최대 안개 · mistY/mistH/mistK 낮은 곳(카메라 바닥 기준 y)에 깔린 흰 안개 · glowHaze 빛나는 것(황금·불)은 안개를 이만큼만
  //  mist 안개막(반투명 판) [z, 알파] — 띠 아래 끝부터 mistTop(띠 높이 비율)까지 · chunk 먼 풍경 토막 너비(m) · see 카메라에서 이 거리 안의 토막만 그림
  //  x 먼 풍경이 펼쳐지는 x 범위 · ground 먼 바닥 높이(카메라 바닥 기준) · riverW 황금 강 반폭 · riverK 황금 강 밝기 · rivers 녹은 황금 강 [x, 굽이 폭] · falls 폭포 [x, z, 너비, 금이면 1] · cliffs 먼 암벽 [x, 너비, 높이]
  //  layers 마천루 층 [z 앞, z 뒤, 개수, 너비 범위, 꼭대기 높이 범위(띠 비율: 0 = 바닥 끝 바로 위, 1 = 화면 위 끝), 층 높이, 창 칸 너비, 1이면 가까운 층(카메라를 따라가지 않고 그 자리 바닥 기준 → 내려가면 아래에서 올라옴), 밝기(앞 층일수록 어두운 실루엣), 1이면 값싼 먼 층(층마다 띠·창 줄 두 장)]
//  hang 거꾸로 매달린 빌딩 [x, z, 너비, 화면 위 끝 아래로 내려온 길이] · bridges 끊어진 고가도로 [x0, x1, z, 높이(띠 비율), 끊긴 자리 x 목록]
  vista: {
    walls: [[-14, 38], [106, 138], [274, 310]], edgeZ: -8.5, jag: 1.6, open: ['street', 'highway', 'ledge', 'mezz', 'bank', 'roof', 'slide', 'rubble', 'nest'],
    follow: .88, haze: [.4, .37, .33], hazeNear: 30, hazeFar: 112, hazeMax: .74, mistY: -16, mistH: 12, mistK: .35, glowHaze: .62,
    mist: [[-50, .2], [-74, .24], [-98, .26]], mistTop: .28, chunk: 64, see: 110,
    x: [-80, 380], ground: -15, riverW: 1, riverK: .55,   // [cvart r2] 황금 강을 가늘고 덜 밝게 + 안개를 밝고 짙게 (2차 컨셉: 연회색 안개 속 가는 금빛 줄기)
    rivers: [[-20, 8], [30, 10], [88, 9], [140, 14], [190, 10], [230, 12], [300, 10]],
    falls: [[8, -96, 6, 0], [62, -74, 4, 0], [96, -102, 7, 0], [150, -88, 4, 1], [188, -104, 8, 0], [222, -70, 4, 0], [258, -92, 5, 1], [330, -100, 6, 0]],
    cliffs: [[-60, 50, 42], [70, 30, 30], [180, 36, 38], [300, 60, 44]],
    layers: [[-40, -58, 52, [4, 7], [-.15, .55], 3, 1.5, 0, .62, 0], [-66, -86, 70, [4, 8], [-.05, .7], 3, 1.6, 0, .85, 0], [-90, -108, 80, [5, 9], [0, .85], 3.5, 2, 0, 1, 1]],
    hang: [[20, -70, 9, 4], [84, -88, 11, 6], [128, -64, 8, 3], [176, -96, 12, 7], [214, -74, 9, 4], [262, -84, 11, 6], [312, -66, 9, 3], [-30, -90, 10, 6]],
    bridges: [[-60, 70, -40, .25, [10, 38]], [90, 200, -58, .3, [128, 170]], [170, 330, -44, .2, [236, 262]], [20, 160, -84, .35, [72]]],
  },
  // [cvart] 장면별 장식 (판정 없음, 걷는 길 뒤 z < −3.6 또는 앞 끝 낮게): 위치는 x(바닥 높이는 그 자리 길 높이), z
  //  bus/cars 뒤집힌 버스·차 [x, z, 길이] · streetLamps 휜 가로등 [x, z, 휜 방향 1=앞] · fireBarrels 불타는 드럼통 [x, z] (불꽃·불빛)
  //  office 화물 승강로 양옆 벽 = 잘린 마천루 층(책상·모니터·창·벽시계) — fh 층 높이 · depth 안쪽 깊이 · s 복셀 · band 높이 띠(m, 띠마다 따로 묶음) · see 카메라 바닥 기준 이 높이 범위의 띠만 그림
  //  arrows 중이층 바닥에 칠한 화살표 [x, z] · overpass 뒤 고가도로 [x0, x1, z, 바닥 위 높이] · shore 웅덩이 뒤 물가 바위 · sunkCar 반쯤 잠긴 차 [x, z] · sunkTower 반쯤 잠긴 빌딩 [x, z, 너비, 높이, 기울기] · planks 떠다니는 널빤지 [x, z, 돌린 각(rad)]
  //  corpse 떠다니는 시체 [x 범위, z, 흘러가는 빠르기] · roof 지붕 실외기·물탱크·환기구 [종류, x, z] · dust 미끄럼 먼지 줄(초당)
  //  nest 둥지: gold 황금 더미 [x, z, 너비, 높이] · pools 녹은 황금 웅덩이 [x, z, r] · skull 거대 해골 [x, z] · ribs 갈비뼈 [x, z] · hand 뼈 손 [x, z] · claws 발톱 자국 x · bones 사람 해골 [x, z] · cracks 바닥 황금 금 개수
  // [cvmood] 깊이에 따라 바뀌는 조명 (2026-12-05 사용자 "대공동은 라이팅의 무드도 중요할거 같다") — 카메라 x(엘리베이터 안에서는 내려간 만큼)로 아래 장면 사이를 섞음
  //  지상 흐린 잿빛 낮 → 공동 턱 흙먼지 → 승강로 어둠 → 버려진 지하 상가(차가운 잿빛, 작업등 웅덩이만) → 폭포 물안개(서늘한 회청) → 지붕(그을음 낀 불빛) → 둥지(어둠 속 아래에서 올라오는 황금빛)
  //  각 장면: x · sky 배경색 · fog 안개색 · near/far 안개 시작·끝(m) · hfog [바닥 안개 세기, 높이 m] · light { sky 위쪽 환경광, ground 아래쪽(바닥 반사)광, sun 방향광 } · rate 바뀌는 빠르기(1/초)
  mood: {
    rate: 1.5,
    keys: [
      { x: 0,   sky: [.42, .40, .38], fog: [.41, .38, .35], near: 22, far: 72, hfog: [.45, 3.0], light: { sky: [.48, .47, .48], ground: [.27, .24, .21], sun: [.6, .55, .47] } },
      { x: 50,  sky: [.33, .30, .27], fog: [.32, .28, .24], near: 18, far: 64, hfog: [.6, 3.2],  light: { sky: [.37, .35, .35], ground: [.26, .2, .15], sun: [.56, .44, .31] } },
      { x: 92,  sky: [.27, .24, .21], fog: [.26, .23, .2],  near: 16, far: 60, hfog: [.65, 3.0], light: { sky: [.31, .3, .31], ground: [.23, .18, .13], sun: [.48, .38, .28] } },
      { x: 100, sky: [.15, .15, .16], fog: [.15, .15, .16], near: 13, far: 54, hfog: [.6, 2.6],  light: { sky: [.24, .25, .28], ground: [.16, .13, .1], sun: [.32, .28, .24] } },
      { x: 112, sky: [.12, .13, .14], fog: [.13, .14, .15], near: 11, far: 50, hfog: [.75, 2.2], light: { sky: [.21, .23, .26], ground: [.15, .12, .1], sun: [.28, .26, .24] } },
      { x: 140, sky: [.17, .19, .2],  fog: [.19, .21, .22], near: 12, far: 54, hfog: [.85, 2.6], light: { sky: [.28, .31, .33], ground: [.16, .15, .14], sun: [.38, .38, .37] } },
      { x: 175, sky: [.21, .24, .25], fog: [.23, .26, .27], near: 12, far: 56, hfog: [1.0, 2.8], light: { sky: [.33, .37, .39], ground: [.17, .17, .16], sun: [.42, .43, .42] } },
      { x: 205, sky: [.2, .2, .2],    fog: [.21, .21, .2],  near: 13, far: 56, hfog: [.85, 2.8], light: { sky: [.3, .31, .32], ground: [.18, .16, .13], sun: [.44, .4, .34] } },
      { x: 235, sky: [.25, .19, .14], fog: [.26, .2, .15],  near: 13, far: 56, hfog: [.85, 3.0], light: { sky: [.28, .25, .24], ground: [.25, .17, .1], sun: [.56, .39, .24] } },
      { x: 258, sky: [.14, .11, .08], fog: [.15, .12, .08], near: 11, far: 52, hfog: [.75, 2.6], light: { sky: [.2, .18, .16], ground: [.24, .17, .09], sun: [.4, .3, .18] } },
      { x: 270, sky: [.17, .12, .06], fog: [.19, .14, .07], near: 11, far: 54, hfog: [1.0, 2.2], light: { sky: [.24, .2, .16], ground: [.42, .3, .13], sun: [.58, .43, .22] } },
    ],
    // 불빛 종류(collectLights): r 반경(m) · k 세기 · c 색 · flick 일렁임(0~1)
    lamps: {
      work: { r: 7.5, k: 1.35, c: [1.2, .88, .5] },               // 작업등: 나트륨등 주황빛 웅덩이
      fire: { r: 6.5, k: 1.7, c: [1.6, .72, .26], flick: .3 },     // 드럼통 화톳불: 일렁이는 붉은 주황
      gold: { r: 10, k: 1.8, c: [1.55, 1.08, .42], flick: .08 },   // 둥지 황금 더미: 넓고 따뜻한 금빛
    },
  },
  // [cvrain] 비와 번개 (2026-12-05 사용자 "그리고 비가 오는 효과를 줘." · "가끔 번개도 치고") — 무너진 천장 틈으로 쏟아지는 비, 먼 하늘에 번개
  //  n 빗줄기 수 · speed 떨어지는 빠르기(m/초) · wind 옆으로 흐름(m/초) · len 빗줄기 마디 수 · gap 마디 간격(m) · size 큐브 크기 · col 색 · alpha 불투명도 · liteEvery·liteLen 가벼운 화면에서 몇 개마다 하나만·마디 수
  //  keys [x, 세기 0~1] — 지상·승강로는 억수, 지하 상가는 천장 틈 물방울만, 웅덩이·지붕은 쏟아짐, 둥지는 가늘게 · splash 바닥에 튀는 물 (수명 초·방울 수)
  //  lightning: every 다음 번개까지(초) · flick 번쩍이는 순간(초)과 세기 · flash 번쩍일 때 더하는 환경광(sky)·방향광(sun) · skyAdd 배경·안개에 더함 · z 먼 하늘 거리 · seg 번개 마디 · bolt 줄기가 보이는 시간(초) · deep 둥지처럼 세기가 낮은 곳에서의 최소 배율
  rain: {
    n: 420, speed: [14, 19], wind: 1.8, len: 6, gap: .12, size: .05, col: [.78, .82, .88], alpha: .62, liteEvery: 3, liteLen: 3,
    keys: [[0, 1], [92, 1], [106, .85], [112, .12], [132, .12], [140, .65], [215, .55], [252, .35], [266, .15]],
    splash: { life: .2, n: 3, max: 140 },
    lightning: { every: [6, 14], flick: [[0, 1], [.08, .25], [.14, .85], [.3, 0]], flash: { sky: [.5, .55, .72], sun: [.35, .4, .55] }, skyAdd: .2, z: [-55, -95], seg: 16, bolt: .3, deep: .3 },
  },
  // [cvstrata] 화물 승강로 오른쪽 단면 절벽 — 내려가는 동안 세상이 어떻게 무너졌는지 위(최근)에서 아래(처음)로 읽힘 (2026-12-05 사용자 "이런 장면은 세상이 어떻게 파괴되었는지 보여주기 좋은 장소 같다")
  //  x 절벽 x 범위(승강로 오른쪽 끝부터 — 예전 오른쪽 잘린 사무실 층 자리) · zF 절벽 앞면 z · depth 두께(m, 위에서 보면 승강로 건너편 땅) · s 복셀(m) · y 위 끝(공동 턱 높이)·아래 끝(지하 상가에서 화면 위 끝보다 위 — 홀을 가리지 않게)
  //  layers: 층 경계 y (위→아래) — 지표 잔해 · 지하철 · 납작하게 눌린 빌딩 층 · 블록 쇼크(모든 것이 블록으로 굳음, 달아나던 사람들 포함) · 용이 파고든 굴(발톱 자국·녹은 유리·금 비늘) · 뼈와 금
  strata: {
    x: [106, 130], zF: 1.5, depth: 8, s: .2, y: [-6, -40], lintel: [2.5, -43], chunk: 4,   // lintel: 왼쪽 u m까지는 아래 출구 철문 위(−43)까지 내려옴
    layers: [-10.5, -16.5, -22, -29, -36.5],
    pipes: [[4, -8.4, .55], [12.5, -9.3, .45], [16.5, -7.6, .35]], car: [6.5, 10.5, -10.1, -9.1],
    train: [3, 15, -15.9, -13], bore: [8.5, -32.8, 3.1, .6], claws: [[12.4, -30, 17.6, -36]], figures: [[2.6, 1], [4.2, -1], [5.1, -1, .7], [11.5, 1], [14.6, -1]],
    paint: [0x6a4a40, 0x4a5560, 0x8a8270, 0x5e6046], cloth: [0x5a5048, 0x4a4c52, 0x6a5444, 0x3e3a36, 0x7a4a3a], skin: [0x9a7a62, 0x8a6a54],
    glass: [0x1a1a1e, 0x26262c, 0x3a3a44], seam: 0x2a2622, seamGold: 0x9a7a3a, tileWall: [0x8a8272, 0x7e7666], train: [0x77736c, 0x6a6660], trainStripe: 0x6a3a2c, soil: [0x3e342a, 0x463a2e],
  },
  // [cvruin] 폐허 바닥 (2026-12-05 사용자 "현재 대공동으로 내려가는 길이 전부 잘 포장된 길같아서 가짜처럼 보이고 폐허로 보이지가 않아") — 판정 없음, 그림만
  //  s 바닥 윗면을 쪼개는 칸(m) · z 쪼개는 z 범위 · dust 흙먼지 더미(빈도·세기) · crack 금(두께 — 노이즈 0.5 근처 폭) · hole 패인 구멍(문턱값·가장자리 폭)
  //  scorch 그을음 · line 차선이 남는 비율 · tileGone 떨어져 나간 타일 비율 · bits 잔해 부스러기(0.5 m 기둥마다 개수) · slab 들린 판 간격(m) · rebar 철근 확률 · lip 앞 끝 부서진 덩어리 간격(m)
  ruin: {
    s: .25, z: [-6.5, 7], dust: { f: .22, at: .55, k: .75, col: 0x6a6052 }, crack: { w: .03, w2: .022, col: 0x221e1b }, hole: { at: .76, rim: .04, col: 0x1e1b18 },
    scorch: { at: .78, k: .55 }, line: .55, tileGone: .3, jitter: .1, blood: { at: .86, col: 0x3a1c16 },
    bits: [2, 6], slab: [2.2, 4.5], rebar: .45, lip: [1.2, 2.6], skip: ['lift', 'pool', 'nest'],
  },
  // [cvwreck] 부서지고 뒤집힌 자동차 (2026-12-05 사용자 "부서지고 뒤집어진 자동차 등도 넣어줘 (폭발은 하지 않아)") — cavern_wrecks.js
  //  다른 스테이지 주차 차(폭발함)와 달리 터지지 않는 잔해. 모델은 승용차(env_models.js paintCar)를 0.09 m로 줄여 굴리고·뒤집고·찌그러뜨림
  //  list [x, z(차 가운데), 모양, 돌림(도), 색 번호(0~6), 판정]: 모양 flip 뒤집힘(바퀴가 위) · side 옆으로 누움 · crush 지붕이 짓눌림 · burnt 타 버린 뼈대 · nose 앞이 바닥 틈에 처박힘 · stack 짓눌린 차 위에 뒤집힌 차
  //   판정 1 = 걷는 길 뒤쪽 끝에 걸쳐 놓인 장애물(올라설 수 있음, stage.solid 칸 높이) — 0 = 길 뒤 장식만
  //  s 복셀 크기 · glassGone 깨져 없어진 유리 비율 · dent 패인 자국 비율 · soot 그을음 세기 · crushK 짓눌린 지붕 높이 배율 · nosePitch 처박힌 각도(도)·nsink 박힌 깊이(m) · solidH 판정 높이 [flip, crush, burnt, stack]
  wrecks: {
    //  flipCrush 뒤집힌 차 지붕 눌림(무게에 짓눌림, 1 = 그대로) · crushVar 눌림이 앞뒤로 고르지 않은 정도 · bend 차체가 휜 정도(0.045 m 칸) · tilt 비스듬히 기운 각도 최대(도)
    //  장식 차(판정 0)는 돌린 폭까지 계산해 걷는 길 뒤 끝(LANE.zMin) 밖으로 밀어냄 — 길 안을 뚫고 들어오지 않게
    s: .09, glassGone: .55, dent: .06, soot: .45, crushK: .3, flipCrush: .45, crushVar: .55, bend: 3, tilt: 9, nosePitch: 24, nsink: .45,
    solidH: { flip: 1.1, crush: .9, burnt: 1.35, stack: 1.9 },
    // 트럭 (2026-12-05 사용자 "유저가 가지 못하는 먼쪽에는 뒤집히거나 멈춰있는 커다란 트럭같은것도 넣어줘") — 판정 없음, 걷는 길 뒤 멀리(z −8 ~ −10, 열린 구간은 바닥 끝에 걸치기도)
    //  list [x, z, 종류, 자세, 돌림(도), 색]: 종류 box 상자 트럭(7.6 m) · tanker 탱크로리(9.4 m) · semi 꺾인 세미 트레일러(10.6 m + 머리) / 자세 up 멈춰 섬 · flip 뒤집힘 · side 옆으로 누움 · tip 바닥 끝에서 앞으로 기울어짐
    //  s 복셀 크기 · jack 꺾인 머리 각도(도) · tipPitch 기울기(도) · flipCrush 뒤집힌 트럭 지붕 눌림 · paint 색(빛바랜 흙빛)
    trucks: {
      s: .15, jack: 58, tipPitch: 13, flipCrush: .7,   // s 트럭 복셀 크기(멀어서 굵게 — 프레임 절약)
      paint: { body: [0x8a8272, 0x6e7468, 0x8c6e4a, 0x5e6a72], cab: [0x7a3a2c, 0x5a6058, 0x8a7a50, 0x3e4a52], tank: 0x8e8a80, rust: 0x6a4028, frame: 0x2e2a26, tire: 0x1c1c1c, hub: 0x6e6a62, grille: 0x4a4642 },
      list: [
        [11, -9.6, 'box', 'side', -6, 0], [28.5, -10, 'tanker', 'up', 9, 1],
        [63, -7.9, 'semi', 'up', 4, 2], [82.5, -8.6, 'box', 'tip', 18, 3],
        [151, -8.4, 'tanker', 'flip', -15, 0],
        [201, -8.8, 'box', 'flip', 25, 1], [237, -8.7, 'box', 'side', -20, 2],
      ],
    },
    // 2026-12-05 사용자 "저렇게 규칙적으로 줄서듯이 배치하지 않았으면 한다" → 깊이·각도·간격을 제각각, 두세 대씩 몰리기도
    list: [
      [5.2, -6.1, 'side', 31, 2, 0], [9.4, -4.6, 'crush', -9, 5, 0], [16.8, -2.5, 'flip', -14, 4, 1], [24.5, -6.8, 'stack', 52, 3, 0], [30.5, -5.3, 'burnt', -38, 0, 0], [34, -2.7, 'flip', 71, 6, 1],
      [60.5, -6.3, 'nose', -22, 5, 0], [66, -5, 'flip', 27, 1, 0], [73.5, -2.5, 'crush', 6, 6, 1], [84, -6.9, 'burnt', 48, 0, 0], [88.5, -4.6, 'flip', -4, 3, 0],
      [112, -5.6, 'nose', 35, 2, 0], [119.5, -4.4, 'flip', -8, 5, 0],
      [141, -2.6, 'flip', 19, 4, 1], [146.5, -6.4, 'side', -27, 1, 0], [156, -5.4, 'crush', 61, 3, 0],
      [197, -6.2, 'flip', -41, 5, 0], [203.5, -2.55, 'burnt', 9, 6, 1], [211, -4.8, 'side', 14, 2, 0],
      [229, -5.5, 'crush', -33, 1, 0], [236.5, -4.5, 'flip', 7, 0, 0],
      [271, -5.6, 'burnt', 28, 0, 0], [282, -6.8, 'flip', -57, 3, 0],
    ],
  },
  dress: {
    bus: [[46.5, -6.2, 7]], cars: [[54.5, -5.6, 3.2], [40.5, -6.6, 3]], streetLamps: [[50, -4.4, 1], [31, -4.5, -1], [208, -4.5, 1]],
    fireBarrels: [[36.5, -5.2], [57.5, -5.6], [139, -5.4], [148.5, -5.6], [196.5, -4.8], [230.5, -6.2], [254, -5.2], [267.5, -5.6], [291.5, -5.8], [263.5, -3.9]],   // [cvart r2] 중이층·둥지에 화톳불 추가
    office: { fh: 3.6, depth: 3.5, s: .25, band: 4, see: [-12, 8] },
    arrows: [[143.5, -1.4], [147.5, 1.6], [151.5, 3.9], [155, -.2]], overpass: { x0: 134, x1: 158, z: -15.5, h: 2.4 },
    shore: 12, planks: [[166, -1.6, .4], [171.5, 3.6, -.3], [176.5, .4, .9], [187.5, -2.4, -.6]], sunkCar: [[183, 5.6]], sunkTower: [[178, -11.5, 6, 9, -14]], corpse: { x: [163, 186], z: 2.6, v: .18 },
    roof: [['ac', 218.5, -5.4], ['tank', 223, -6.4], ['vent', 227, -5], ['ac', 231, -5.6], ['tank', 236.5, -6.6], ['vent', 233.5, -4.6], ['ac', 212, -5.2]], dust: 18,
    nest: { gold: [[281, -7.2, 7, 2.6], [287, -5.4, 4, 1.6], [272.5, -10.5, 4.5, 1.6]], pools: [[277, -5.2, 1.6], [284.5, -4.4, 1.3], [279.5, 5.6, 1.1]], skull: [268.5, -6.2], ribs: [274.5, -9.6], hand: [286.5, 5.4],
      claws: [279, 287], bones: [[270, 2.5], [276.5, 4.6], [283, -1.8], [289, 3.2], [267.5, -2.4]], cracks: 9 },
  },
  // 색 (흙빛 · 채도 낮게, 황금빛은 둥지 근처에만)
  color: {
    asphalt: [0x3e3a36, 0x45403b, 0x38342f], line: 0x8a7a50, concrete: [0x6e675e, 0x645e56, 0x5a554e, 0x77706a], concreteD: 0x403b36,
    steel: [0x4a4a48, 0x555350, 0x3e3d3b], stripe: [0x9e8648, 0x2e2a26], tread: [0x4a4744, 0x3c3a38], rubber: 0x221f1d,
    mud: [0x3a332b, 0x433a30, 0x342e27], tar: [0x34302c, 0x3c3732, 0x2e2a27], tile: [0x6a5a4a, 0x5e5044, 0x72604e], gravel: 0x55504a,
    rock: [0x6a6258, 0x5e574e, 0x746b60, 0x524c45, 0x80776a], rockD: 0x3e3934, brick: [0x6a4434, 0x5e3c2e, 0x74503e], window: 0x1e1c1a,
    tower: [0x7a746c, 0x6c665f, 0x847d74], gold: [0xc8a040, 0xb08830, 0xe0b850], pit: 0x1a1816, water: 0xc8ccc6, foam: 0xe8eae4, rail: 0x7a5a3a,
    // [cvart] 장식: 녹 · 버스(바랜 크림·빨강 띠) · 유리 · 뼈 · 나무 · 사무실(벽지·책상·모니터·의자·형광등) · 피 얼룩
    rust: [0x6e4a30, 0x5a3a26, 0x7a5236], bus: [0x8c8068, 0x7e735e], busStripe: 0x6a3a2c, glass: [0x4a5452, 0x3a4240], bone: [0xb8ad94, 0xa89c82, 0xc4b9a0], boneD: 0x7e745f,
    wood: [0x5a4230, 0x4e3a2a], wallpaper: [0x7a7064, 0x6e655a, 0x746a5c], desk: 0x5e4a38, monitor: 0x2e2c2a, screen: 0x46524c, chair: 0x2a2624, fluoro: 0xd0ccb8, blood: 0x5a1410,
  },
};
GORE_BONUS.cvDrop = CAVERN.liftFallBonus; GORE_BONUS.cvDrum = CAVERN.drums.bonus; GORE_BONUS.cvShock = CAVERN.pool.bonus;   // [cavern] 고어 보너스 (작은 노란 글씨)

// ================================================================ [lizard] 황금 리자드맨 — 트리플 골든 드래곤의 직접 부하 (2026-12-05, 챕터 6 대공동)
//  사용자: "트리플 골드 드래곤의 직접 부하들도 만들어줘." · "황금색 리자드맨이 어울릴거 같아"
//  모델 js/chars_lizard.js (원화 docs/art/chapter6/lizard/lizard_b.webp — 구부정한 짐승형, 긴 꼬리·등 가시), AI js/lizard_foes.js (ai 'lizard', 종류 lz)
//  무기방 PageDown = 소환 순환
export const LIZARD = {
  warrior: { cool: [.8, 1.4], tailP: .28, behindTail: .8, combo: .45 },   // 발톱 전사: 공격 간격(초) · 꼬리 휩쓸기 확률 · 등 뒤에 적이 있으면 꼬리 확률 · 두 번 할퀴기 확률
  spear:   { keep: [2.0, 2.6], cool: [1.0, 1.6], throwP: .35, throwRange: [3.5, 8], back: 1.3, first: [.6, 1.6], javCd: [3.5, 5.5],   // 창잡이: 거리 유지(m) · 간격 · 투창 확률(프레임당) · 투창 거리 · 너무 가까우면 물러나는 거리 · 첫 투창까지 · 투창 간격(초)
             far: { keep: [4.2, 5.2], back: 3.6 } },   //  투창 차례가 되면 이만큼 물러나 던짐
  javelin: { speed: 11, life: 1.4, dmg: 9, knock: 3.5, depth: .45 },       // 투창 (곧게 날아감)
  spitter: { keep: [4.0, 6.0], cool: [1.6, 2.4], first: [1.0, 2.0], range: [2.8, 8], back: 2.2 },   // 불침쟁이: 거리 · 간격 · 첫 침까지 · 쏘는 거리 · 물러나는 거리
  spit:    { time: .85, arcH: 1.6, r: 1.0, burn: 3.2, dmg: 4, tick: .5, ignite: 2.4, light: 1 },   // 불침: 날아가는 시간(초) · 포물선 높이 · 불바다 반지름 · 타는 시간 · 피해 · 판정 간격 · 붙는 불 시간
  guard:   { cool: [1.2, 1.9], tailP: .35, turn: .6 },                   // 방패 수호병: 간격 · 꼬리 철퇴 확률 · 돌아서는 데 걸리는 시간
  slam:    { r: 2.2, dmg: 10, knock: 5 },                                // 꼬리 철퇴 내려찍기 충격파 (반지름 m — 점프하면 피함)
  // [lzscale] 황금 비늘 갑옷 (2026-12-06 사용자: "골드드래곤의 친위대인 도마뱀들은 아무런 특성이 없어 보이는데" → 고른 것 '황금 비늘 갑옷')
  //  맞을 때마다 황금 비늘이 떨어져 골드가 됨(작은 노란 글씨). 비늘이 남아 있는 동안은 단단하고, 다 벗기면 붉은 살이 드러나 훨씬 아픔
  //  hp: 종류별 비늘 양(받은 원래 피해로 깎임) · armor: 비늘이 있을 때 받는 피해 배수 · flesh: 다 벗긴 뒤 받는 피해 배수
  //  sever: 비늘이 있을 때 절단 배수(비늘이 칼을 막음) · blast: 폭발은 비늘을 이만큼 배로 깎음 · gold: 이만큼 비늘이 깎일 때마다 골드 1 (GORE_BONUS.lzScale)
  //  gap: 같은 놈에게서 비늘 골드가 나오는 최소 간격(초) · flakes: 한 번 맞을 때 튀는 비늘 조각 수 · red: 벗겨질수록 물드는 살 색 [r,g,b,최대 정도]
  scales: { hp: { warrior: 26, spear: 20, spitter: 16, guard: 44 }, armor: .5, flesh: 1.6, blast: 2.5, gold: 7, gap: .12, flakes: 7, red: [.78, .14, .1, .62] },
  // [lzform] 친위대 진형 (같은 요청에서 고른 것 '친위대 진형')
  // [lzcrescent] 2026-12-06 사용자: "주인공의 한쪽을 애워싸고(원형이 아니라 한쪽면을 둥근 느낌으로 애워쌈, 앞쪽엔 방패병 뒤쪽엔 창병들이 애워쌈,
  //   주인공이 움직이면 그 움직임에 맞춰서 진형을 유지하려고 애쓰면서 창잡이들이 창을 던짐, 주인공의 대쉬 공격등에 의해 진형이 깨지고 다치면 물러났다 다시 진형을 짜고 접근함)"
  //  → 초승달: 주인공의 한쪽(리자드맨이 온 쪽)에 주인공을 향해 오목한 두 줄 활. 앞줄 = 방패 수호병(guard.r), 뒷줄 = 창잡이(spear.r), 발톱 전사는 앞줄 양 끝(warrior)
  //  각도: 0° = 주인공 정면(활 가운데), ± = 위아래로 휘어짐 · 활의 중심은 주인공을 계속 따라감(follow — 진형을 유지하려 애씀, 느린 수호병은 march까지 걸음을 올림)
  //  단계: deploy 그 거리의 deploy.k배로 벌려 활을 짬(공격 안 함) → hold 멈춰 방패를 박음('친위대 진형' 작은 글씨) → advance close 빠르기로 1배까지 조여 옴
  //   advance 중 덤벼드는 차례는 한 번에 하나(turnGap·turnMax), 창잡이는 활 뒷줄에서 간격을 지키며 차례로 투창(던지기 직전 주인공 줄에 맞춤)
  //  깨짐: 대쉬 공격·넘어뜨리는 공격·hitBreak 이상 한 방을 진형의 누가 맞음('hit') · 수호병 가드 브레이크/쓰러짐 · 방패 붙잡기 · 벽 앞 점프(jumpNear·jumpH) · 방패 줄 뒤로 넘어감(rear)
  //   → 모두 retreat.t초 동안 주인공에게서 retreat.dist m까지 자기 쪽으로 물러남 → reform초 뒤 다시 활을 짜고 다가옴
  //  ※ 사용자: "저게 실질적으로 전략적이거나, 적이 강해지는게 문제가 아니라, 유저가 그런 느낌을 받게 만들기 위한 연출에 가까워" → 공격 압박은 늘리지 않음(덤비는 건 하나씩) · [lzjav] 사용자: "창병이 창만 조금 더 자주 던지면 될거 같아" → 투창 간격 2.6~3.8초 → 1.5~2.3초, 진형 안 투창 사이 0.55 → 0.4초, 깨기는 쉽게, 대신 보이는 연출(일제히 창을 치켜듦·방패를 박음)
  //  zK: 앞뒤(z)는 이만큼 눌린 활(화면 깊이가 얕음) · edge: 자리가 화면 끝 이만큼 안쪽을 넘지 않게 · catchUp: 자리에서 이만큼 벗어나면 뛰어서 따라붙음
  formation: { need: [1, 1], follow: 3.0, zK: .85, edge: 1.2, catchUp: 1.4, march: 3.2,
               guard: { r: 3.0, arc: 30, press: 1.05, step: .7 },
               spear: { r: 5.4, arc: 26, javCd: [1.5, 2.3], volley: .4, align: .9, range: [2.2, 9], near: 1.3 },
               warrior: { r: 3.0, ang: 30, step: 20, cool: [1.4, 2.2] },
               deploy: { k: 1.35, t: 3.0, near: .6, run: 1.2 }, hold: .8, close: .3, turnGap: [.5, 1.0], turnMax: 2.6,
               hitBreak: 12, retreat: { t: 1.8, dist: 6.5, run: 1.25 }, reform: 2.6,
               jumpNear: 3.2, jumpH: .45, rear: .25 },
};
Object.assign(ATTACKS, {
  lzClaw:   { startup: .30, active: .08, recovery: .34, range: [.1, 1.25], depth: .5,  dmg: 8,  knock: 2,   zone: 'high', mode: 'cut', sever: .7, hitstop: .06, anim: 'punchF', needArms: true },   // 발톱 할퀴기 (베기)
  lzClaw2:  { startup: .18, active: .08, recovery: .42, range: [.1, 1.3],  depth: .5,  dmg: 9,  knock: 3.5, zone: 'high', mode: 'cut', sever: .8, hitstop: .07, anim: 'punchB', needArms: true },   // 이어지는 반대 손 할퀴기
  lzTail:   { startup: .55, active: .26, recovery: .55, range: [-2.0, 1.5], depth: .8, dmg: 9, knock: 5.5, zone: 'low', aoe: true, hitstop: .08, anim: 'lztail', knockdown: true, telegraph: true },   // 몸을 한 바퀴 돌려 꼬리로 다리 휩쓸기 (앞뒤 모두)
  lzThrust: { startup: .42, active: .14, recovery: .50, range: [.3, 2.5],  depth: .4,  dmg: 11, knock: 3.5, zone: 'mid', mode: 'cut', sever: .9, hitstop: .08, anim: 'lzthrust', dash: 4, telegraph: true, needArms: true },   // 창 길게 찌르기
  lzJavelin:{ startup: .55, active: .10, recovery: .55, anim: 'lzthrow', telegraph: true, needArms: true, foe: 'lz', lz: 'javelin' },   // 등에서 투창을 뽑아 던짐
  lzSpit:   { startup: .60, active: .12, recovery: .50, anim: 'lzspit', telegraph: true, foe: 'lz', lz: 'spit' },   // 목 주머니를 부풀려 불침 (떨어진 자리 불바다 — 적도 탐)
  lzBite:   { startup: .26, active: .08, recovery: .40, range: [.1, 1.0],  depth: .45, dmg: 6,  knock: 2,   zone: 'high', mode: 'cut', sever: .5, hitstop: .05, anim: 'lzbite' },   // 가까이 오면 물기
  lzBash:   { startup: .40, active: .16, recovery: .55, range: [-.1, 1.2], depth: .6,  dmg: 10, knock: 6,   zone: 'mid', hitstop: .09, anim: 'dashAtk', knockdown: true, telegraph: true, dash: 6 },   // 비늘 방패로 밀쳐 넘어뜨림
  lzMace:   { startup: .85, active: .12, recovery: .80, range: [-2.4, -.2], depth: .8, dmg: 18, knock: 6, zone: 'high', mode: 'crush', sever: 1.2, hitstop: .13, shake: .3, anim: 'lzmace', knockdown: true, telegraph: true, foe: 'lz', lz: 'mace' },   // 돌아서서 꼬리 철퇴 내려찍기 + 충격파
});
Object.assign(ENEMIES, {
  lz_warrior: { name: '황금 발톱 전사', model: 'lz_warrior', hp: 44, speed: 3.3, scale: 1,   ai: 'lizard', lz: 'warrior', attacks: ['lzClaw', 'lzClaw2', 'lzTail'], scrap: [2, 3] },
  lz_spear:   { name: '황금 창잡이',    model: 'lz_spear',   hp: 36, speed: 3.6, scale: 1,   ai: 'lizard', lz: 'spear',   attacks: ['lzThrust', 'lzJavelin', 'lzTail'], scrap: [2, 3] },
  lz_spitter: { name: '황금 불침쟁이',  model: 'lz_spitter', hp: 30, speed: 3.2, scale: 1,   ai: 'lizard', lz: 'spitter', attacks: ['lzSpit', 'lzBite'], scrap: [2, 3] },
  lz_guard:   { name: '비늘 방패 수호병', model: 'lz_guard', hp: 110, speed: 2.2, scale: 1.05, ai: 'lizard', lz: 'guard', attacks: ['lzBash', 'lzMace', 'lzTail'], scrap: [3, 5], shield: true, poise: 18 },
});
BURN.noPanic.push('lz_spitter', 'lz_guard');   // 불을 뿜는 놈·거구는 불붙어도 패닉 없음
Object.assign(SCREAM.voice, { lz_warrior: .78, lz_spear: .86, lz_spitter: .94, lz_guard: .6 });   // 쉿쉿거리는 낮은 비명

// ================================================================ [beast] 고철 짐승 — 챕터 6 중립 중장갑 병기 (2026-12-05)
//  사용자: "고철 짐승도 만들어줘" · 기획(DESIGN.md 챕터 6): 두 다리 중장갑, 작은 보스급, 유도 미사일·기관총 난사, **주인공 편과 적을 가리지 않는 중립 적대**(난전), 체력 450, 등 연료통 약점
//  모델 js/chars_beast.js (원화 docs/art/chapter6/beast/), AI js/scrap_beast.js (ai 'beast'), 무기방 Insert = 소환 (Shift+Insert = 졸개 무리와 같이)
//  팀은 'enemy' 그대로(구역 완료·펄리수 목표·골드가 평소처럼) — 대신 짐승의 공격은 모두를 맞히고, 짐승에게 맞은 적은 화가 나서 짐승을 노림 (combat.js tryHits 'beast' 예외)
// [beastnerf] 2026-12-06 사용자: "고철짐승 너무 강해" — 예전 값: 쉬는 시간 [.2,.45] · 기관총 간격 [1.3,2.1]·피해 4.2·조준 따라가기 2.2·다가오기 .7 · 미사일 간격 [3.4,4.8]·첫 발 [1.2,2.2]·6발·피해 18(지금 9)·꺾기 2.6·폭발 1.8 ·
//  발 구르기 22 · 돌진 피해 26·확률 2.6·멍함 1.1 · 연료통 hp 150 · 받는 피해 .8(멍할 때 1.0) · 떨쳐내기 45/2.5초 · 과열 간격 .6·걸음 1.35·미사일 10 · 체력 450
export const BEAST = {
  target: { stick: [2.5, 4], heroBias: 1.4, range: 14 },   // 노릴 상대: 바꾸기 전까지 유지하는 시간(초) · 주인공 편 거리 가중(클수록 덜 노림 → 적도 자주 노림) · 찾는 거리(m)
  keep: [3.0, 5.5],                // 상대와 두려는 거리(m) — 기관총·미사일 거리
  cool: [.55, 1.0],                // 공격 뒤 쉬는 시간(초) — [beastnerf] 예전 [.2, .45]
  near: 2.2,                       // 이보다 가까우면 발 구르기·들이받기
  guns: { cd: [2.2, 3.2], gap: .05, speed: 18, life: .95, dmg: 2.8, burstHits: 4, advance: .5, track: 1.3, knock: 1.2, spread: .45, sweep: .9, sweepHz: 1.1 },   // 쌍기관총: 다시 쏘기(초) · 발사 간격 · 탄속 · 사거리 시간 · 피해 · [beastnerf] 한 번 난사에 같은 상대가 이만큼 맞으면 넘어져 빠져나옴 · 넉백 · 깊이 흩어짐 · 좌우(깊이) 휩쓸기 폭(m) · 휩쓸기 빠르기 · [무자비] 쏘면서 다가오는 속도 · 조준이 상대 깊이를 따라가는 빠르기
  missile: { cd: [4.8, 6.4], first: [2, 3], n: 4, gap: .14, up: 7, speed: 7.0, turn: 1.8, life: 3.2, radius: 1.6, dmg: 9, arm: .35 },   // 유도 미사일: 간격 · 첫 발까지 · 한 번에 · 발사 간격 · 처음 솟는 속도 · 날아가는 속도 · 꺾는 빠르기(라디안/초) · 수명 · 폭발 반지름 · 피해 · 이 시간 뒤부터 꺾음
  stomp: { r: 3.0, dmg: 15, knock: 7, launch: 4.5, downMul: 1.6, reach: 5 },   // 발 구르기 충격파 (점프로 피함) · [무자비] 쓰러진 몸도 짓밟음(피해 배수) · 이 거리 안에 쓰러진 몸이 있으면 먼저 짓밟으러 감(m)
  ram: { speed: 10, accel: 22, dist: 9, stun: 1.4, dmg: 18, chance: 1.5 },   // 범퍼 돌진: 최고 속도 · 가속 · 최대 거리(m) · 벽에 박히면 멍한 시간 · 피해 · 초당 시도 확률
  tank: { hp: 100, back: 1.0, radius: 3.2, dmg: 40, selfDmg: .15, stun: 1.8 },   // 등 연료통 약점: 뒤에서 맞은 피해가 hp를 넘으면 폭발(주변 모두) · 짐승 체력 비율 피해 · 멍한 시간
  grudge: 7,                       // 짐승에게 맞은 적이 짐승을 노리는 시간(초)
  death: { radius: 3.6, dmg: 30 }, // 쓰러질 때 폭발
  armor: { mul: 1.0, stun: 1.25 },   // [강화] 받는 피해 배수: 평소 · 멍할 때(연료통 폭발·벽 박기 뒤 응징 틈) — 사용자 "풀업된 주인공으로는 좀 쉽게 이길수 있는 편"
  shrug: { dmg: 70, win: 1.6, cd: 4 },   // [강화] 떨쳐내기: 이 시간(초) 안에 이만큼 맞으면 하던 걸 미루고 바로 발 구르기 · 다시 쓰기까지(초)
  lab: { hpMul: 2, powMul: 1.48 }, // 무기방에서도 챕터 6 체력(적 강화 ×2)·공격력(대공동 CAVERN_CHAPTER.chMul 4 → 1 + 0.12×4)으로 나옴 — [beastnerf] 사용자 "무기방에서 무적 상태일때 상대한거랑 챕터6에서 구현된 녀석을 상대하는건 전혀 다르네"
  rage: { at: .5, cd: .75, speed: 1.2, missiles: 6 },   // [무자비] 과열: 체력 이 비율 아래 · 다시 쏘기 간격 배수 · 걸음 배수 · 미사일 한 번에
  // [beastdrop] 2026-12-06 사용자: "고철짐승은 가운데서 천정을 부수면서 뛰어내리게 해서 대결을 화면 가운데서 하게 해줘. 가장자리에서 하니깐 가장자리에 멈춰서서 계속 기관총을 쏴서 뒤를 잡기가 너무 어려워"
  entry: { h: 11, warn: 1.3, grav: 34, r: 2.8, dmg: 12, knock: 6, launch: 4, recover: .9, rocks: 26 },   // 등장: 화면 가운데 천장(이만큼 위, m)에서 · 예고(천장 부스러기·바닥 붉은 고리, 초) · 떨어지는 중력 · 착지 충격파 반지름·피해·넉백·띄움 · 착지 뒤 일어나는 시간 · 큰 콘크리트 덩어리 수
  center: { edge: 3.6, speed: 1.5 },   // 가장자리 금지: 화면 끝에서 이 거리(m) 안쪽으로만 서고, 밀려나 있으면 공격 대신 가운데로 걸어 돌아옴(걸음 배수) — 등 뒤로 돌아갈 자리를 늘 남김
  // [beastdecoy] 2026-12-06 사용자: "고철짐승과 대결하는 도중에 시선을 다른데로 돌려줄 적들이 계속 나와서 (다양하게) 고철짐승이 걔네들을 기관총으로 우선적으로 공격하게 해서 빈틈을 만들어 줘"
  //  짐승이 살아 있는 동안(등장이 끝난 뒤) every초마다 화면 양 끝에서 types 중 하나(가끔 둘)가 걸어 들어와 짐승에게 덤빔 → 짐승은 이들을 먼저 노림(bias — 점수에 곱함, 작을수록 우선) → 등을 보임
  decoy: { first: 1.5, every: [2.4, 3.6], max: 3, pair: .4, bias: .15,
    types: ['grunt', 'grunt', 'rp_brawler', 'rp_welder', 'rp_wrench', 'lz_warrior', 'lz_spear', 'nc_mohawk', 'nc_bob', 'nc_pig', 'rb_skull', 'rb_drill', 'humanpig', 'brute'] },   // 첫 등장까지(초) · 간격(초) · 동시에 최대 · 둘이 같이 나올 확률 · 짐승이 노리는 우선도 · 나오는 적(무작위)
};
Object.assign(ATTACKS, {
  bsGuns:    { startup: .55, active: 2.4, recovery: .5, anim: 'bsaim', telegraph: true, foe: 'bs', bs: 'guns' },          // 총열이 '위잉' 돌며 예고 → 쌍기관총 난사 (깊이 방향으로 휩쓸기)
  bsMissile: { startup: .6, active: .9, recovery: .6, anim: 'bspod', telegraph: true, foe: 'bs', bs: 'missile' },        // 등 미사일 상자가 열리며 예고 → 유도 미사일 넷
  bsStomp:   { startup: .5, active: .12, recovery: .35, anim: 'bsstomp', telegraph: true, foe: 'bs', bs: 'stomp' },       // 한 발을 높이 들었다 쾅 (둘레 충격파)
  bsRam:     { startup: .5, active: 1.1, recovery: .5, anim: 'bsram', telegraph: true, foe: 'bs', bs: 'ram' },          // 범퍼로 직선 돌진 (길 위 모두 들이받음)
});
Object.assign(ENEMIES, {
  scrap_beast: { name: '고철 짐승', model: 'scrap_beast', hp: 340, speed: 1.9, scale: 1.25, ai: 'beast', beast: true, robot: true, noGrab: true, attacks: ['bsGuns', 'bsMissile', 'bsStomp', 'bsRam'], scrap: [8, 12], poise: 999 },   // hp 450 × 챕터 6 배율 2 ≈ 900, 받는 피해 0.8배 (2026-12-05 "내구성을 좀 줄여줘") (거의 보스급 — 사용자 "거의 보스급이고 무자비해야해")
});
BURN.noPanic.push('scrap_beast');

// ================= [tgdragon] 최종 보스 '트리플 골든 드래곤' (boss_dragon.js · 모델 chars_dragon.js) =================
// 2026-12-05 사용자: "보스 트리플 골든 드래곤 만들어줘" — 기획(DESIGN.md 챕터 6): 머리 셋 황금용(둘은 어깨 위, 하나는 아래 — 약점), 날아다니며 브레스,
//  레벨 기획서: 하늘 → 폭발물 드럼으로 떨어뜨려 착지 · 아래 머리만 제대로 다침 → 격노 · 녹는 황금 · 천장 폭포
//  단계: intro(위에서 내려옴) → sky(날며 브레스·불덩이·급강하, 드럼통을 맞혀 떨어뜨림) → fall(추락·멍함 — 어디를 때려도 크게) → ground(땅에서 물기·브레스·꼬리·발 구르기·아래 머리 물기)
//   → 체력 rage.at 아래: 포효(리자드맨 호출) → sky2(다시 날아오름, 천장에서 녹은 황금이 쏟아짐, 드럼통 rage.wingHits번) → fall → rage(빨라진 땅 싸움 + 황금 폭포 계속)
//  피해 규칙: 땅에 있을 때 몸통·다리·꼬리는 armor배만 들어감, 아래 머리(앞에서 가까이·낮게)는 다 들어가고 '고통'이 쌓임 → 크게 고통스러워하며 휘청(stagger), pain.collapseAt번째마다 주저앉음
export const TGD = {
  lab: { hpMul: 2 },
  // [tgdzoom] 2026-12-05 사용자: "차라리 카메라를 줌 아웃하고. 트리플 골든 드래곤을 최대한 거대하게 표현해" — 배율 1.3 → 2.8, 거리 수치도 몸에 맞춰 약 1.8배
  cam: { zoom: .52, near: 28, back: 6 },   // 용이 카메라에서 near(m) 안에 살아 있으면 카메라가 뒤로 빠짐 (1 = 평소, 작을수록 멀리 — 화면 폭·높이 약 1/zoom배) · 그때 바라보는 점을 뒤로 옮기는 거리(m) — 앞쪽 빈 곳 대신 위쪽에 화면을 씀                       // 무기방 Delete로 부르면 챕터 6 체력(적 강화 ×2)으로
  light: { r: 11, k: 1.1, up: 1.6, front: [1.5, 3.5] },   // [tgdzoom] 몸을 비추는 금빛 조명: 반경(m) · 세기 · 높이(배율 곱) · 앞(x)·카메라 쪽(z) 거리
  radius: 2.5,                             // 몸 판정 반경(m) — 큰 몸
  intro: { h: 9, dur: 2.4 },               // 등장: 이 높이(m)에서 내려와 하늘 자리로 (초)
  sky: { y: [1.3, 2.2], z: -3.2, side: 7.5, speed: 3.4, bob: .35, flapHz: 1.6, armor: .1, hitX: 3.6, hitZ: 2.2, hitY: 2.0, aim: 15, aimT: [.5, .95, 12], wingHits: 3, low: 1.1 },   // 하늘: 몸 높이(바닥 위 m) 범위 — 고정 카메라 화면 위 끝에 머리가 걸리지 않게 · 깊이 z(길 뒤 끝) · 주인공 옆 거리 · 빠르기 · 출렁임 · 날갯짓(초당) · 이때 받는 피해 배수 · 던진 드럼통이 몸통 가운데에 닿는 거리(x·z·높이) · [tgaim] 바라보는 쪽 이 거리(m) 안에 하늘의 용이 있으면 드럼통이 용 몸통을 향해 위로 포물선 · 날아가는 시간 [최소, 최대, 거리÷이 값] · 떨어뜨리는 데 필요한 드럼통 수 · 브레스·급강하 때 내려오는 높이
  drums: { max: 2, every: [4.5, 7], warn: 1.1, h: 8.5, dmg: 16, r: 1.0, first: 1.5 },   // 폭탄 드럼통: 하늘 단계 동안 천장에서 떨어짐 — 동시에 최대 · 간격(초) · 그림자 예고(초) · 떨어지는 높이 · 깔리면 피해 · 깔리는 반경 · 첫 드럼통까지
  // [tghint] 2026-12-06 사용자: "용은 드럼통을 집어서 용을 맞춰야 한다는 힌트를 줘야 할거같아" — 하늘 단계가 시작되면 안내, 아직 한 번도 못 맞혔으면 every초마다 다시 (최대 max번) · 드럼통을 들면 머리 위 작은 글씨
  fireLock: { on: true, gap: .8, cap: 12, reset: 1.5, window: 4, burn: 1.0 },   // [firelock] 2026-12-11 사용자 "바닥에 깔리는 브레스에 한번 닿기만 하면 사실상 에너지의 2/3이 날아가버리기 때문이고 운 나쁘면 한방에 죽기 때문" (용의 불이 주인공 편을 맞힐 때만, boss_dragon.js heroFire): gap = 불에 움찔한 뒤 이 시간(초) 안의 불 피해는 움찔 없이 체력만 · cap = 한 번 데이는 동안 브레스·땅 브레스·불바다로 깎이는 양 상한(용 공격력 곱하기 전, 챕터 6 ≈ 18 — 몸에 붙은 불까지 합쳐 약 1/3, 물기 한 방 35 정도) · reset = 불에서 나와 이만큼(초) 지나면 다시 셈 · window = 불 속에 계속 있어도 이만큼(초)마다 다시 셈 · burn = 몸에 붙는 불 최대 시간(초). 판정은 그대로
  hint: { first: 1.2, every: 13, max: 4, dur: 3.4 },   // 안내: 하늘 단계 시작 뒤 첫 안내(초) · 다시 알려 주는 간격(초) · 최대 횟수 · 글씨 보이는 시간(초)
  // [tgghint] 2026-12-10 사용자 "1번 해라" (초보 QA r3 — 땅 단계에서 발 구르기·아래 머리 물기에 많이 쓰러지고 8~10분 걸림): 땅 단계 안내 — 처음 땅에 내려오면 first초 뒤부터 every초마다 한 줄씩, 한 판에 한 번씩만 · crotchSkip번 넘게 아래 머리를 맞혔으면 첫 줄은 건너뜀
  groundHint: { first: 1.5, every: 9, dur: 3.6, crotchSkip: 3, tips: [
    ['용 앞쪽 아래, 가운데 머리(아래 머리)를 때려야 제대로 들어간다', '용 앞쪽 아래, 가운데 머리(아래 머리)를 때려야 제대로 들어간다'],
    ['주황 고리(발 구르기)는 점프(K)로 넘어라', '주황 고리(발 구르기)는 [점프]로 넘어라'],
    ['바닥에 청록 띠(아래 머리 물기)가 깔리면 위·아래로 비켜라', '바닥에 청록 띠(아래 머리 물기)가 깔리면 위·아래로 비켜라'],
  ] },
  fall: { stun: 4.2, mul: 1.6, dmg: 26, r: 5.0, rise: 1.0 },   // 추락: 멍한 시간(초) · 그동안 받는 피해 배수(어디든) · 떨어진 자리 아래 피해·반경 · 일어나는 시간
  armor: .2,                               // 땅에서 아래 머리 말고 다른 곳을 맞으면 받는 피해 배수
  crotch: { reach: 6.2, y: 1.6, mul: 1.0 }, // 아래 머리 판정: 공격자가 앞쪽 이 거리 안·이 높이 아래면 아래 머리를 맞힌 것 · 피해 배수
  pain: { th: .05, win: 2.2, stagger: 1.4, collapseAt: 3, collapse: 3.4, collapseMul: 1.5 },   // 고통: win초 안에 최대 체력의 th만큼 아래 머리를 맞으면 휘청(초) · 몇 번째마다 주저앉음 · 주저앉은 시간 · 그동안 피해 배수
  rage: { at: .5, wingHits: 2, cd: .65, speed: 1.3, summon: ['lz_warrior', 'lz_spear'] },   // 격노: 체력 비율 · 다시 떨어뜨리는 데 필요한 드럼통 · 공격 간격 배수 · 걸음 배수 · 포효로 부르는 리자드맨
  cool: [.55, 1.1],                        // 공격 사이 쉬는 시간(초)
  keep: [4.4, 8.0],                        // 땅에서 상대와 두려는 거리(m)
  speed: 2.3,                              // 땅 걸음(m/s)
  breath: { len: 13, w: .8, tick: .12, dmg: 5, ignite: 2.5, track: .7, burn: 3.2, burnR: 1.0, burnDmg: 3, burnTick: .3, gap: .9 },   // 브레스: 길이(m) · 불길 반폭 · 피해 간격(초) · 피해 · 불붙이기 · 조준이 따라오는 빠르기(m/s) · 남는 불바다(초·반경·피해·간격) · 불바다 간격(m)
  fan: { len: 9.5, ang: .55, tick: .14, dmg: 6 },     // 땅 브레스: 앞 부채꼴 (길이 m · 반각 rad)
  fireball: { n: 6, gap: .2, flight: 1.05, r: 2.0, dmg: 15, up: 5 },   // 불덩이: 개수 · 간격 · 날아가는 시간 · 폭발 반경·피해 · 솟는 속도
  swoop: { y: .5, speed: 15, dmg: 22, knock: 8, w: 1.8 },   // 급강하: 바닥 위 높이 · 빠르기 · 피해 · 넉백 · 몸 폭(z)
  bite: { reach: [3.0, 9.0], dmg: 24, knock: 6, w: 1.3 },     // 위 머리 물기: 앞 거리 범위 · 피해 · 넉백 · 깊이 폭
  snap: { reach: 5.6, dmg: 14, knock: 4, w: 1.5 },           // 아래 머리 물기 (가까이 앞) · 깊이 반폭(m) — [snapwarn] 이 범위가 바닥에 보임
  tail: { r: 8.5, dmg: 18, knock: 7 },                       // 꼬리 휩쓸기 (뒤쪽 반원)
  stomp: { r: 7.0, dmg: 20, knock: 6, launch: 4 },           // 발 구르기 충격파 (점프로 피함)
  goldfall: { every: [1.3, 2.1], warn: 1.25, dur: 2.2, r: 1.4, dmg: 8, tick: .25, ignite: 2, pool: 4, poolR: 1.6, poolDmg: 4, near: 6 },   // 천장 황금 폭포: 간격 · 예고 · 쏟아지는 시간 · 반경 · 피해·간격·불붙이기 · 남는 녹은 황금 웅덩이(초·반경·피해) · 주인공 둘레 어디에
  death: { coins: 46 },                    // 쓰러지면 쏟아지는 금화 (골드)
  // [tgwarn] 2026-12-10 사용자 "앞서 다른 보스들도 공격전에 다 예고를 줬으니 같은 방식을 써라" · "그래라 일관성이 있어야지": 용의 모든 공격 바닥 예고(브레스·땅 브레스·급강하·위 머리 물기·아래 머리 물기·꼬리·발 구르기·불덩이 떨어질 자리·황금 폭포)를
  //  도살자·여왕·뮤턴트 두목과 같은 틀로 — 청록·검정 깜빡(때가 가까울수록 빨리 — 초당 blink[0] + 진행 × blink[1]) · 바깥 검은 테 · 조여 오는 줄/고리 = 남은 시간. 실제 불길·불바다는 그대로 불빛. 천장 폭탄 드럼통 그림자(주황)는 폭발물 공통 예고라 그대로
  warn: { warn: [.5, .95, 1], dark: [.04, .03, .03], blink: [5, 14], size: .13 },   // 예고 색 · 검은 테 색 · 깜빡임 · 점 크기
};
Object.assign(ATTACKS, {
  tgBreath:   { startup: 1.0, active: 1.7, recovery: .6, anim: 'tgbreath', telegraph: true, foe: 'tg', tg: 'breath' },     // 하늘 브레스: 바닥에 주황 점선 → 불길이 바닥을 따라 훑음 (조준이 천천히 따라옴, 불바다를 남김)
  tgFireball: { startup: .8, active: 1.3, recovery: .5, anim: 'tgspit', telegraph: true, foe: 'tg', tg: 'fireball' },     // 불덩이 뱉기: 떨어질 자리에 고리 → 폭발
  tgSwoop:    { startup: .9, active: 1.7, recovery: .4, anim: 'tgswoop', telegraph: true, foe: 'tg', tg: 'swoop' },       // 급강하: 바닥에 그림자 줄 → 낮게 가로질러 날며 발톱으로 쓸어 감
  tgBite:     { startup: .75, active: .22, recovery: .7, anim: 'tgbite', telegraph: true, foe: 'tg', tg: 'bite' },        // 위 머리 물기 (목을 뒤로 젖혔다 내리꽂음)
  tgFan:      { startup: .9, active: 1.4, recovery: .6, anim: 'tgfan', telegraph: true, foe: 'tg', tg: 'fan' },           // 땅 브레스: 세 머리가 앞 부채꼴에 불
  tgSnap:     { startup: .8, active: .15, recovery: .45, anim: 'tgsnap', telegraph: true, foe: 'tg', tg: 'snap' },       // 아래 머리 물기 — [snapwarn] 2026-12-10 사용자 "예고를 알아차릴수 있게 뭔가를 하고 시간도 더 넉넉하게": 준비 .38 → .8초(발 구르기와 같음), 바닥 빨간 띠가 차오르고 아래 머리 입이 붉게 달아오름
  tgTail:     { startup: .8, active: .3, recovery: .7, anim: 'tgtail', telegraph: true, foe: 'tg', tg: 'tail' },          // 꼬리 휩쓸기 (뒤쪽)
  tgStomp:    { startup: .8, active: .12, recovery: .6, anim: 'tgstomp', telegraph: true, foe: 'tg', tg: 'stomp' },       // 발 구르기 충격파
  tgRoar:     { startup: .3, active: 1.6, recovery: .3, anim: 'tgroar', foe: 'tg', tg: 'roar' },                          // 격노 포효 (리자드맨 호출 → 다시 날아오름)
});
Object.assign(ENEMIES, {
  tg_dragon: { name: '트리플 골든 드래곤', model: 'tg_dragon', hp: 1100, speed: 2.3, scale: 2.8, ai: 'tgd', tgd: true, boss: true, noGrab: true, attacks: ['tgBreath', 'tgFireball', 'tgSwoop', 'tgBite', 'tgFan', 'tgSnap', 'tgTail', 'tgStomp'], scrap: [60, 80], poise: 999 },   // hp 1100 × 챕터 6 배율 2 ≈ 2200 (땅에서는 아래 머리만 제대로 들어감) · 배율 2.8 — 싸우는 동안 카메라가 뒤로 빠짐(TGD.cam)
});
BURN.noPanic.push('tg_dragon');
BOSS_INTRO.tg_dragon = { img: 'img/boss/tg_dragon.png?v=20261213', tag: '세계를 무너뜨린 최흉의 병기 — 하늘을 나는 머리 셋 황금용, 아래 머리가 약점' };   // 원화 docs/art/chapter6/ch6_boss4.webp
GORE_BONUS.tgDrop = { label: '용 추락', v: 6 };   // 드럼통으로 용을 떨어뜨림

// [uipulp] 전투 HUD 체력바 '방금 깎인 양'(뼈색 조각): 맞은 뒤 잠깐 멈췄다가 줄어듦 — main.js updateHud
export const HUD_TRAIL = {
  delay: 0.45,   // 맞고 나서 뼈색 조각이 줄기 시작할 때까지 (초)
  speed: 0.7,    // 줄어드는 빠르기 (체력바 전체 = 1, 초당)
};

// =====================================================================================
// [alpha3] 알파3 — 성장 확장 (기획 docs/plans/progression.md)
//  2026-12-12 사용자: "이 시스템은 적용하면 게임성이 많이 변하게 된다. 이걸 적용한 버젼을 알파3 라고 부르고. 알파3 버젼을 qa를 돌려본 다음 문제가 없으면 공식적으로 적용하자."
//  → 스위치 뒤에만 있음. 켜는 법: 주소 ?a3=1 (끄기 ?a3=0, 저장 pq_alpha3) · 자동 테스트는 window.__alpha3 = true. 끄면 예전 게임과 같음
//  확정: 신규 업그레이드는 챕터 5 클리어 뒤(meta.bestChapter ≥ 5) · 숙련도 보너스는 2회차부터(1회차에도 쌓이는 건 보임)
//        진 엔딩: 2회차에 1회차와 다른 동료로 엔딩 + 그 회차 나이트클럽 손님을 아무도 안 죽임 → 진 엔딩 뒤 동료 둘
// =====================================================================================
export const ALPHA3_ON = (() => {
  try {
    if (globalThis.__alpha3 != null) return !!globalThis.__alpha3;
    const q = new URLSearchParams(globalThis.location?.search || '').get('a3');
    if (q != null) localStorage.setItem('pq_alpha3', q === '1' ? '1' : '0');
    return localStorage.getItem('pq_alpha3') !== '0';   // [a3official] 2026-12-12 공식 적용 — 기본 켬 (?a3=0 = 예전 게임 비교용, 개발자만)
  } catch { return true; }
})();
// [a3official] 저장 자리: 공식 알파3 = 원래 자리(pixelquest_meta_v1 · pq_arcade_save_v1), 끈 예전 게임 = '_old' 자리.
//  한 번만 옮김: 시험하던 알파3 저장(_a3)이 있으면 더 많이 한 쪽(출동 횟수)·더 최근 판 저장을 원래 자리로 — 밀려난 쪽은 '_pre_a3'로 남김
export const SAVE_KEYS = ALPHA3_ON ? { meta: 'pixelquest_meta_v1', arcade: 'pq_arcade_save_v1' } : { meta: 'pixelquest_meta_old', arcade: 'pq_arcade_save_old' };
(() => {
  try {
    const L = globalThis.localStorage; if (!L || L.getItem('pq_a3_official')) return;
    const get = k => { try { return JSON.parse(L.getItem(k) || 'null'); } catch { return null; } };
    const swap = (main, a3, better) => {
      const A = get(a3), M = get(main); if (!A) return;
      if (!M || better(A, M)) { if (M) L.setItem(main + '_pre_a3', L.getItem(main)); L.setItem(main, L.getItem(a3)); }
      else L.setItem(a3 + '_pre_a3', L.getItem(a3));
    };
    swap('pixelquest_meta_v1', 'pixelquest_meta_a3', (A, M) => (A.runs || 0) >= (M.runs || 0));
    swap('pq_arcade_save_v1', 'pq_arcade_save_a3', (A, M) => (A.at || 0) >= (M.at || 0));
    L.setItem('pq_a3_official', '1');
  } catch { /* 저장 불가 환경 */ }
})();
export const ALPHA3 = {
  gateChapter: 5,   // 신규 업그레이드가 열리는 최고 챕터 (5 = 챕터 5를 깬 뒤)
  // 단계 늘리기: [이 단계까지, 조건] — 'ch5' = 챕터 5 클리어 · 'loop2' = 2회차에 들어감 (meta.bestLoop ≥ 2)
  tiers: {
    p_hp:    [[10, 'ch5'], [15, 'loop2']],
    p_pow:   [[10, 'ch5'], [15, 'loop2']],
    p_speed: [[8, 'ch5']],                       // 너무 빠르면 조작감이 바뀜 → 8에서 멈춤
    p_regen: [[5, 'ch5']],
    p_scrap: [[7, 'loop2']],
    p_wpow:  [[8, 'ch5'], [10, 'loop2']],
    p_wspd:  [[6, 'ch5'], [8, 'loop2']],
    p_dur:   [[8, 'ch5'], [10, 'loop2']],
    p_throw: [[8, 'ch5'], [10, 'loop2']],
    t_hp:    [[8, 'ch5']], t_guard: [[5, 'ch5']],
    a_pow:   [[8, 'ch5'], [10, 'loop2']], a_speed: [[5, 'ch5']],
  },
  tierText: { ch5: '챕터 5를 깨면 다음 단계', loop2: '2회차에 들어가면 다음 단계', scorp: '전갈 엔딩을 보면 다음 단계' },
  // 비용 배열이 모자란 항목에 이어 붙일 비용 (단계 순서대로)
  moreCost: {
    p_speed: [195, 245], p_regen: [140, 200], p_scrap: [210, 270], p_dur: [140, 180, 225, 275, 330], p_throw: [140, 180, 225, 275, 330],
    t_hp: [115, 150, 190], t_guard: [95, 130], a_pow: [120, 155, 195, 240, 290], a_speed: [95, 130],
  },
  // 새 업그레이드 줄 (모두 챕터 5 클리어 뒤) — [a3cost] 2026-12-12 고어·보급 줄 값 약 2.5배 (사용자 "후반부에 열리는거 치고는 너무 저렴해")
  ups: [
    { id: 'g_gore',   group: '슈퍼 맥스 · 고어', name: '고어 장인',     desc: '고어 보너스 골드 +12%',                  max: 5, cost: [180, 280, 400, 550, 720] },
    { id: 'g_sever',  group: '슈퍼 맥스 · 고어', name: '정육 감각',     desc: '부위 절단이 쉬워짐 (절단력 +10%)',        max: 5, cost: [200, 310, 450, 610, 800] },
    { id: 'g_gib',    group: '슈퍼 맥스 · 고어', name: '부위 무기 장인', desc: '잘린 팔·다리·머리 휘두르기·던지기 위력 +12%', max: 4, cost: [180, 290, 420, 600] },
    { id: 'g_supply', group: '슈퍼 맥스 · 보급', name: '고물상 연줄',   desc: '구역 정리 보급에 음식이 더 자주 하나 더 (+15%)', max: 3, cost: [220, 380, 580] },
    { id: 'g_start',  group: '슈퍼 맥스 · 보급', name: '단골 무기상',   desc: '스테이지마다 빈손이면 무기를 들고 시작 — Lv1 쇠파이프 · Lv2 마체테 · Lv3 소방 도끼', max: 3, cost: [300, 500, 800] },
    { id: 'g_food',   group: '슈퍼 맥스 · 보급', name: '튼튼한 위장',   desc: '음식 회복량 +10%',                        max: 4, cost: [150, 250, 380, 520] },
    // [scorpup] 동료 전갈 한 줄 (2026-12-12 사용자 "목록합쳐" — 엔딩 전·후가 따로 놀지 않게): 갈래 몸·꼬리·탑승·무기, 엔딩이 필요한 칸은 같은 자리에 자물쇠
    //  전갈 장갑 = 예전 전갈 장갑(+30 ×5) + BFG 중장갑(+40 ×6) · 꼬리 강화 = 예전 꼬리 강화(+12% ×5) + BFG 꼬리 연장(사거리·위력 +15% ×3) — 6단계부터는 전갈 엔딩 뒤
    { id: 's_hp',     group: '전갈 · 몸',   name: '전갈 장갑',     desc: '최대 체력 +30 (6단계부터 +40 — 전갈 엔딩 뒤)', max: 5, cost: [70, 110, 160, 220, 290], need: { scorpMate: true } },
    { id: 's_fix',    group: '전갈 · 몸',   name: '자가 수리 회로', desc: '쓰러진 뒤 수리 9초 → 6초 → 4초, 복귀 체력 35% → 50% → 60%', max: 2, cost: [120, 220], need: { scorpMate: true } },
    { id: 's_pow',    group: '전갈 · 꼬리', name: '꼬리 강화',     desc: '공격력 +12% (6단계부터 꼬리 사거리·위력 +15% — 전갈 엔딩 뒤)', max: 5, cost: [80, 125, 180, 245, 320], need: { scorpMate: true } },
    { id: 's_poison', group: '전갈 · 꼬리', name: '독침',          desc: '꼬리에 맞은 적이 3초 동안 독 (초당 피해) — 독으로 죽으면 \'독살\' 골드', max: 1, cost: [260], need: { scorpMate: true } },
    { id: 's_spin',   group: '전갈 · 꼬리', name: '꼬리 회전',     desc: '적 둘 이상에게 둘러싸이면 꼬리로 한 바퀴 휩쓸기', max: 1, cost: [240], need: { scorpMate: true } },
    { id: 's_saddle', group: '전갈 · 탑승', name: '강철 안장',     desc: '탔을 때 덜 떨어짐 — Lv1 두 배로 버팀 · Lv2 넘어뜨리는 공격에도 안 떨어짐 · Lv3 무슨 공격에도 안 떨어짐', max: 3, cost: [150, 260, 400], need: { scorpMate: true } },
    { id: 's_dash',   group: '전갈 · 탑승', name: '돌진 집게',     desc: '동료 전갈도 멀리 있는 적에게 혼자 돌진해 들이받음 · 탔을 때 대쉬 공격 위력 +20%/단계 · Lv3 여러 적을 꿰뚫고 밀고 나감 · Lv4 들이받으면 플라즈마 폭발 (전갈 엔딩 뒤)', max: 3, cost: [140, 240, 360], need: { scorpMate: true } },
  ],
  // [scorpup] 전갈 단계 늘리기 (조건 'scorp' = 전갈 엔딩) · 이어 붙일 값
  scorpTiers: { s_hp: [[11, 'scorp']], s_pow: [[8, 'scorp']], s_dash: [[4, 'scorp']] },
  scorpMoreCost: { s_hp: [300, 340, 390, 440, 500, 560], s_pow: [340, 400, 470], s_dash: [480] },
  // 숙련도: 무기 계열마다 처치로 경험치 (1회차부터 쌓이고, 보너스는 2회차부터)
  mastery: {
    fams: { fist: '맨손', blunt: '둔기', blade: '날붙이', saw: '전기톱·화염', gun: '총', gib: '부위·시체' },
    xpBase: 20, xpStep: 6,   // 레벨 n → n+1에 드는 경험치 = xpBase + xpStep × n
    bossXp: 15,              // 보스 처치 경험치
    pow: .01, powCap: 15,    // 레벨당 그 계열 공격력 +1% (15레벨까지, 최대 +15%)
    gold: .02,               // 16레벨부터는 레벨당 그 계열 고어 골드 +2% (끝없음)
    loop: 2,                 // 보너스가 켜지는 회차
  },
  // 무기 달성도 (무기마다 별 1~5)
  stars: {
    req: [{ k: 'kill', n: 25, t: '처치 25' }, { k: 'sever', n: 20, t: '부위 절단 20' }, { k: 'kill', n: 120, t: '처치 120' }, { k: 'boss', n: 1, t: '보스 마무리' }, { k: 'kill', n: 400, t: '처치 400' }],
    dur: .06,   // 별 하나마다 그 무기 내구도 +6% (5개 = +30%)
    pow5: .05,  // 별 5개 = 그 무기 위력 +5%
  },
  // 도감: 적 처치로 칸이 열림 · 완성률 보상
  dex: {
    skip: ['dancer'],   // 도감에 넣지 않는 것 (관객)
    rewards: [{ at: .25, gold: 300 }, { at: .5, gold: 600 }, { at: .75, gold: 1000 }, { at: 1, gold: 2000 }],
    ways: { headless: '머리 날리기', bisect: '두 동강', blast: '산산조각', spike: '꼬치', explosion: '폭사', burn: '화형', crush: '분쇄', fall: '추락', thrown: '몸 던지기', gib: '부위로' },
  },
  // 진 엔딩 · 동료 둘
  trueEnd: { loop: 2 },
  dual: { pow: .75 },   // 동료 둘을 데려가면 둘 다 공격력 ×0.75 (화면이 너무 쉬워지지 않게)
};
// [alpha3] 단계 늘리기·새 줄을 UPGRADES에 반영 (스위치를 켰을 때만 — 끄면 예전 표 그대로)
if (ALPHA3_ON) {
  for (const u of UPGRADES) {
    const t = ALPHA3.tiers[u.id];
    if (!t) continue;
    u.base = u.max; u.tiers = t; u.max = t.at(-1)[0];
    if (ALPHA3.moreCost[u.id]) u.cost = [...u.cost, ...ALPHA3.moreCost[u.id]];
  }
  const at = UPGRADES.findIndex(u => u.group === '슈퍼 맥스 · 기술');
  UPGRADES.splice(at, 0, ...ALPHA3.ups.filter(u => u.group.startsWith('슈퍼 맥스')).map(u => ({ ...u, need: { bestChapter: ALPHA3.gateChapter, text: '챕터 5를 깨면 열림' }, a3: true })));
  // [scorpup] 전갈 줄은 전갈을 얻으면 바로 (챕터 5 클리어를 기다리지 않음) · 엔딩 뒤 단계 이어 붙임
  UPGRADES.push(...ALPHA3.ups.filter(u => !u.group.startsWith('슈퍼 맥스')).map(u => {
    const t = ALPHA3.scorpTiers[u.id], o = { ...u, need: { ...u.need, text: '전갈 로봇을 얻으면 열림' }, a3: true };
    if (t) { o.base = o.max; o.tiers = t; o.max = t.at(-1)[0]; o.cost = [...o.cost, ...ALPHA3.scorpMoreCost[u.id]]; }
    return o;
  }));
  // [scorpup] 예전 'BFG' 줄: 중장갑·꼬리 연장은 위 두 칸에 합침(저장은 meta.js가 한 번 옮김) · 나머지는 같은 전갈 창의 갈래로 (엔딩 전엔 자물쇠로 보임)
  for (const id of ['z_hp', 'z_tail']) { const i = UPGRADES.findIndex(u => u.id === id); if (i >= 0) UPGRADES.splice(i, 1); }
  for (const u of UPGRADES) if (u.group === '전갈 로봇 BFG') {
    u.group = u.id === 'z_armor' ? '전갈 · 몸' : '전갈 · 무기';
    u.need = { ...u.need, text: '전갈 엔딩을 보면 BFG가 깨어남' };
  }
  // 갈래 순서대로 다시 묶음 (몸 → 꼬리 → 탑승 → 무기)
  const SG = ['전갈 · 몸', '전갈 · 꼬리', '전갈 · 탑승', '전갈 · 무기'], sc = UPGRADES.filter(u => SG.includes(u.group));
  for (const u of sc) UPGRADES.splice(UPGRADES.indexOf(u), 1);
  UPGRADES.push(...SG.flatMap(g => [...sc.filter(u => u.group === g && u.a3), ...sc.filter(u => u.group === g && !u.a3)]));   // 갈래 안에서는 엔딩 전 칸 먼저
}
// [scorpup] 동료 전갈 새 업그레이드 수치 (ALPHA3.ups 's_*')
export const SCORP_UP = {
  fix: { koTime: [9, 6, 4], revive: [.35, .5, .6] },   // 자가 수리 회로 단계별 수리 시간(초)·복귀 체력 비율
  poison: { time: 3, dps: 6, tick: .5, bonus: { v: 2, label: '독살' } },   // 독침: 지속(초)·초당 피해(동료 공격력 곱함)·피해 간격(초)·독으로 죽으면 골드
  spin: { near: 2.2, count: 2, cd: 5 },   // 꼬리 회전: 이 거리(m) 안에 적이 count 이상이면 한 바퀴, 다음까지(초)
  saddle: { mul: 2 },                      // 강철 안장 Lv1: 낙마 기준(ROBOTPARK_FOES.scorpion.heroDrop) 배율 (Lv2 넘어뜨리기 무시 · Lv3 절대 안 떨어짐)
  dash: { pow: .2, min: 2.6, max: 7.5, cd: 4.5, speed: 11, maxT: .55,   // 돌진 집게: 단계당 대쉬 공격 위력 · 동료 혼자 돌진 거리(m) 범위 · 다음까지(초) · 돌진 속도 · 최대 돌진 시간
    pierce: { active: .42, keep: .96 },    // Lv3 꿰뚫기: 판정 시간(초) · 들이받는 동안 속도 유지 배율(프레임마다, 예전 .8)
    blast: { radius: 1.6, dmg: 22 } },     // Lv4 플라즈마 폭발: 반경(m)·피해 (적이 맞을 때마다 한 번)
};
GORE_BONUS.scPoison = SCORP_UP.poison.bonus;

// [alpha3] 숨겨진 엽기 전리품·칭호 (얻기 전엔 '???' · 얻으면 작은 노란 글씨 한 줄) — 목록은 사용자가 나중에 보고 고침
//  a3: 진열대 선반 모형 없음(칭호·기록) · kind 'title' = 호칭으로 달 수 있음. test(s)는 meta.stats 누적 기록
//  새 기록 키는 alpha3.js가 셈: headbash·armkill·legkill·gibkill·bodykill·kills·pigkill·robohead·mkill_<계열>·ridekill·matekill·pqkill·bfgkill·nowpn·nowpnBoss·g_<고어 보너스 키>
const A3T = (id, name, cond, test, kind = 'title') => ({ id, kind, name, model: 'medal', cond, test, a3: true });
export const TROPHIES_A3 = [
  A3T('headuse',   '머리를 쓰세요',     '잘린 머리를 들고 적의 머리를 100번 부숨',        s => (s.headbash || 0) >= 100),
  A3T('handful',   '손이 많이 가네',     '잘린 팔로 적 100명 처치',                      s => (s.armkill || 0) >= 100),
  A3T('legwork',   '발로 뛰는 영업',     '잘린 다리로 적 100명 처치',                    s => (s.legkill || 0) >= 100),
  A3T('recycle',   '재활용의 달인',     '던진 팔다리·머리로 적 50명 처치',              s => (s.gibkill || 0) >= 50),
  A3T('bowling',   '인간 볼링',         '던진 몸에 부딪혀 적 100명이 죽음',            s => (s.bodykill || 0) >= 100),
  A3T('homerun2',  '4번 타자',          '홈런으로 머리를 날림 50번',                    s => (s.g_homerun || 0) >= 50),
  A3T('crusher',   '수박 장수',         '머리 분쇄 200번',                              s => (s.g_crushHead || 0) >= 200),
  A3T('halfhalf',  '반반 무 많이',       '두 동강 200번',                                s => (s.g_bisect || 0) >= 200),
  A3T('confetti',  '인간 폭죽',         '샷건으로 산산조각 100번',                      s => (s.g_shatter || 0) >= 100),
  A3T('bbq',       '바비큐 파티',       '연쇄 화형 100번',                              s => (s.g_burn || 0) >= 100),
  A3T('skewer',    '꼬치구이 장인',     '가시·꼬챙이에 적 50명',                        s => (s.g_impale || 0) >= 50),
  A3T('minced',    '정육 공장장',       '분쇄기·압착기·톱으로 적 100명',                s => (s.g_mince || 0) + (s.g_press || 0) + (s.g_saw || 0) >= 100),
  A3T('slammer',   '바닥 청소부',       '번쩍 든 적을 내동댕이 300번',                  s => (s.knee || 0) >= 300),
  A3T('pigdiet',   '다이어트 성공',     '인간돼지 300마리 처치',                        s => (s.pigkill || 0) >= 300),
  A3T('dinner',    '식사 방해죄',       '시체를 뜯어먹는 인간돼지를 50번 방해',          s => (s.g_pigFeast || 0) >= 50),
  A3T('pancake',   '팬케이크 굽는 여왕', '여왕 엉덩이에 졸개·관객 30명이 납작해짐',      s => (s.g_pancake || 0) >= 30),
  A3T('goodguest', '착한 손님',         '나이트클럽을 관객 한 명도 안 죽이고 깸',        s => (s.ncclean || 0) >= 1),
  A3T('scrapking', '고철 수집가',       '로봇 머리 100개 날리기',                        s => (s.robohead || 0) >= 100),
  A3T('derail',    '놀이공원 출입 금지', '놀이기구 함정으로 적 100명',                   s => (s.g_rpDerail || 0) + (s.g_rpSpin || 0) + (s.g_rpBump || 0) + (s.g_rpCrush || 0) >= 100),
  A3T('rider',     '전갈 기수',         '전갈 로봇을 타고 적 200명 처치',                s => (s.ridekill || 0) >= 200),
  A3T('elevator',  '엘리베이터 걸',     '승강로로 적 30명 떨어뜨리기',                  s => (s.g_cvDrop || 0) >= 30),
  A3T('drumroll',  '드럼통 볼링',       '굴러오는 드럼통에 적 50명이 깔림',              s => (s.g_cvDrum || 0) >= 50),
  A3T('bill',      '전기 요금 폭탄',     '웅덩이 감전으로 적 50명',                       s => (s.g_cvShock || 0) >= 50),
  A3T('scales',    '황금 가죽 장수',     '리자드맨 비늘을 100번 다 벗김',                 s => (s.g_lzStrip || 0) >= 100),
  A3T('dragonfall','용 사냥꾼',         '드럼통으로 트리플 골든 드래곤을 10번 떨어뜨림', s => (s.g_tgDrop || 0) >= 10),
  A3T('gentleman', '맨주먹 신사',       '무기를 한 번도 안 들고 챕터 하나를 깸',         s => (s.nowpn || 0) >= 1),
  A3T('bareboss',  '주먹이 운다',       '맨손으로 보스 5마리 마무리',                    s => (s.nowpnBoss || 0) >= 5),
  A3T('fistlv',    '권법가',            '맨손 숙련 30레벨',                              s => (s.mlv_fist || 0) >= 30),
  A3T('sawlv',     '전기톱 학살자',     '전기톱·화염 숙련 30레벨',                       s => (s.mlv_saw || 0) >= 30),
  A3T('alllv',     '만능 해결사',       '모든 숙련 15레벨',                              s => ['fist', 'blunt', 'blade', 'saw', 'gun', 'gib'].every(k => (s['mlv_' + k] || 0) >= 15)),
  A3T('goldfinger','골드 핑거',         '무기 10종에 별 5개',                             s => (s.star5 || 0) >= 10),
  A3T('taxider',   '박제사',            '도감 100% 채우기',                              s => (s.dexPct || 0) >= 100),
  A3T('thousand',  '천인참',            '적 1,000명 처치',                               s => (s.kills || 0) >= 1000),
  A3T('tenk',      '만인참',            '적 10,000명 처치',                              s => (s.kills || 0) >= 10000),
  A3T('severmax',  '분해 전문가',       '부위 절단 3,000번',                              s => (s.severs || 0) >= 3000),
  A3T('diehard',   '죽는 것도 실력',     '50번 쓰러짐',                                   s => (s.downs || 0) >= 50),
  A3T('falling',   '낙하산은 사치',     '낭떠러지에 30번 떨어짐',                         s => (s.fall || 0) >= 30),
  A3T('teamwork',  '오누이 협공',       '동료가 적 500명 처치',                           s => (s.matekill || 0) >= 500),
  A3T('ohoho',     '오호호호호!!',      '인간형 펄리수가 적 300명 처치',                  s => (s.pqkill || 0) >= 300),
  A3T('bfg',       '궁극의 병기',       '전갈 로봇 BFG가 적 300명 처치',                  s => (s.bfgkill || 0) >= 300),
  A3T('loop2',     '두 바퀴째',         '2회차 엔딩을 봄',                                s => (s.loop2end || 0) >= 1),
  A3T('trueend',   '진짜 해피 엔딩',     '진 엔딩을 봄',                                   s => (s.trueend || 0) >= 1),
  A3T('showoff',   '진짜 슈퍼 맥스',     '알파3 칭호 30개 얻기',                           s => (s.a3titles || 0) >= 30),
];
if (ALPHA3_ON) TROPHIES.push(...TROPHIES_A3);

// [trophy2] 전리품 개정 (2026-12-14 사용자 "전리품 시스템은 네가 한번 책임지고 개정해봐 — 모으는 게 실리적·심리적으로 이익이 되게, 쉬운 것부터 어려운 것까지 고루,
//  게임 밸런스보다는 잔재미를" — 기획·결정 docs/plans/title_rewards.md). 알파3가 켜져 있을 때만 (예전 게임 ?a3=0은 그대로)
//  ① 모든 전리품에 등급 ★1~★4 → 얻는 순간 골드 한 번 ② 일부는 슈퍼 맥스 옷 색(겉모습만) · 재미 설정(켜고 끄는 눈요기) ③ 모은 개수 이정표 보상
//  ④ 진열대 카드에 진행률 막대 · 결과 화면에 '곧 얻을 전리품' 한 줄. 새 능력치 효과는 없음 (기본 13개의 장착 효과는 예전 그대로)
// 쉬운 전리품 (처음 한 시간 안에 몇 개씩 손에 들어오게) + 보스 전리품 빈칸 채우기 — test는 아래 TROPHY_REWARD.list의 p로 만듦
const R2T = (id, name, cond, key, n) => ({ id, kind: 'title', name, model: 'medal', cond, test: s => (s[key] || 0) >= n, r2: true });
export const TROPHIES_R2 = [
  R2T('firstcut',  '첫 해체',          '부위 절단 10번',                       'severs', 10),
  R2T('hundred',   '백인참',           '적 100명 처치',                        'kills', 100),
  R2T('homer1',    '첫 홈런',          '홈런으로 머리를 날림',                  'g_homerun', 1),
  R2T('boom5',     '불꽃놀이',         '폭발로 적 5명 처치',                    'blast', 5),
  R2T('ch1clear',  '동네 해결사',      '챕터 1을 깸',                           'bestCh', 1),
  R2T('head10',    '머리 쓰기 연습',    '잘린 머리로 적의 머리를 10번 부숨',      'headbash', 10),
  R2T('pig30',     '돼지 몰이',        '인간돼지 30마리 처치',                  'pigkill', 30),
  R2T('road20',    '로드킬',           '캐딜락으로 적 20명을 깔아뭉갬',          'roadkill', 20),
  R2T('mate50',    '든든한 동료',      '동료가 적 50명 처치',                   'matekill', 50),
  R2T('ride10',    '첫 승마',          '전갈 로봇을 타고 적 10명 처치',          'ridekill', 10),
  R2T('maskoff',   '가면 벗기기',      '강철 가면 도살자 처치',                  'boss_butcher', 1),
  R2T('dethrone',  '여왕 폐위',        '지옥 나이트클럽 여왕 처치',              'boss_queen', 1),
  R2T('bossrp',    '고철 두목',        '뮤턴트 두목 처치',                      'boss_rp_boss', 1),
];
if (ALPHA3_ON) TROPHIES.push(...TROPHIES_R2);
// 보상표
//  gold: 등급별 골드 [★1, ★2, ★3, ★4] (업그레이드 전체 약 48,000골드 — 다 모아도 그 15%쯤, 대부분은 2회차 뒤라 판이 쉬워지지 않게)
//  list: 전리품 id → { t 등급, p 진행률 [기록 키, 목표] 또는 (s) => [지금, 목표] (없으면 0/1), look 옷 색 id, fun 재미 설정 id, hide 진행률 숫자 숨김 }
//  milestones: 모은 개수 이정표 → 골드·옷·재미 (n = 전리품 개수, all = 전부)
const MLV = k => s => [s['mlv_' + k] || 0, 30];
export const TROPHY_REWARD = {
  gold: [0, 30, 80, 150, 300],
  starName: ['', '쉬움', '보통', '어려움', '전설'],
  list: {
    // 기본 13개 (장착 효과는 그대로)
    rookie: { t: 1, p: ['runs', 1] }, butcher: { t: 1, p: ['severs', 150] }, homerun: { t: 2, p: ['golf', 5] }, kneeking: { t: 1, p: ['knee', 30] },
    pyro: { t: 2, p: ['blast', 30] }, biker: { t: 2, p: ['moto', 5] }, manhole: { t: 1, p: ['manhole', 3] }, demo: { t: 1, p: ['boss_boss', 1] },
    saw: { t: 1, p: ['boss_cyborg', 1] }, clutch: { t: 2, p: ['clutch', 1] }, bath: { t: 2, p: ['bath', 1] }, goldaxe: { t: 3, p: ['ending', 1] },
    faller: { t: 1, p: ['fall', 5], look: 'shoe_brown' },
    // 새 쉬운 전리품 · 보스
    firstcut: { t: 1, p: ['severs', 10], look: 'band_khaki' }, hundred: { t: 1, p: ['kills', 100], look: 'band_black' },
    homer1: { t: 1, p: ['g_homerun', 1], fun: 'headRocket' }, boom5: { t: 1, p: ['blast', 5], look: 'vest_grey' },
    ch1clear: { t: 1, p: ['bestCh', 1], look: 'wrap_white' }, head10: { t: 1, p: ['headbash', 10] }, pig30: { t: 1, p: ['pigkill', 30] },
    road20: { t: 1, p: ['roadkill', 20], look: 'jean_grey' }, mate50: { t: 1, p: ['matekill', 50], fun: 'bigChest' }, ride10: { t: 2, p: ['ridekill', 10] },
    maskoff: { t: 2, p: ['boss_butcher', 1], look: 'vest_apron' }, dethrone: { t: 2, p: ['boss_queen', 1], look: 'jean_black' }, bossrp: { t: 2, p: ['boss_rp_boss', 1], look: 'wrap_steel' },
    // 알파3 엽기 칭호 43개
    headuse: { t: 2, p: ['headbash', 100], fun: 'tinyHead' }, handful: { t: 2, p: ['armkill', 100] }, legwork: { t: 2, p: ['legkill', 100] }, recycle: { t: 2, p: ['gibkill', 50] },
    bowling: { t: 2, p: ['bodykill', 100] }, homerun2: { t: 3, p: ['g_homerun', 50] }, crusher: { t: 2, p: ['g_crushHead', 200] }, halfhalf: { t: 2, p: ['g_bisect', 200], look: 'jean_rust' },
    confetti: { t: 2, p: ['g_shatter', 100] }, bbq: { t: 3, p: ['g_burn', 100] }, skewer: { t: 2, p: ['g_impale', 50] },
    minced: { t: 2, p: s => [(s.g_mince || 0) + (s.g_press || 0) + (s.g_saw || 0), 100] }, slammer: { t: 2, p: ['knee', 300], look: 'vest_black' },
    pigdiet: { t: 2, p: ['pigkill', 300] }, dinner: { t: 2, p: ['g_pigFeast', 50], fun: 'helium' }, pancake: { t: 3, p: ['g_pancake', 30] },
    goodguest: { t: 3, hide: true, look: 'shoe_white' },   // 나이트클럽 손님 수는 화면 어디에도 안 나옴 — 진행률 숫자 없음
    scrapking: { t: 2, p: ['robohead', 100] }, derail: { t: 3, p: s => [(s.g_rpDerail || 0) + (s.g_rpSpin || 0) + (s.g_rpBump || 0) + (s.g_rpCrush || 0), 100], look: 'jean_prison' },
    rider: { t: 3, p: ['ridekill', 200], look: 'vest_brown' }, elevator: { t: 3, p: ['g_cvDrop', 30], look: 'jean_olive' }, drumroll: { t: 3, p: ['g_cvDrum', 50] },
    bill: { t: 3, p: ['g_cvShock', 50] }, scales: { t: 2, p: ['g_lzStrip', 100], look: 'vest_goldscale' }, dragonfall: { t: 3, p: ['g_tgDrop', 10], look: 'vest_khaki' },
    gentleman: { t: 3, p: ['nowpn', 1] }, bareboss: { t: 3, p: ['nowpnBoss', 5], look: 'wrap_black' }, fistlv: { t: 4, p: MLV('fist') }, sawlv: { t: 4, p: MLV('saw') },
    alllv: { t: 4, p: s => [Math.min(...['fist', 'blunt', 'blade', 'saw', 'gun', 'gib'].map(k => s['mlv_' + k] || 0)), 15], look: 'wrap_gold' },
    goldfinger: { t: 4, p: ['star5', 10], look: 'shoe_gold' }, taxider: { t: 3, p: ['dexPct', 100] }, thousand: { t: 2, p: ['kills', 1000] },
    tenk: { t: 4, p: ['kills', 10000], look: 'band_gold' }, severmax: { t: 3, p: ['severs', 3000], look: 'band_maroon' }, diehard: { t: 2, p: ['downs', 50], look: 'band_bandage' },
    falling: { t: 2, p: ['fall', 30], look: 'shoe_black' }, teamwork: { t: 2, p: ['matekill', 500] }, ohoho: { t: 3, p: ['pqkill', 300] }, bfg: { t: 3, p: ['bfgkill', 300] },
    loop2: { t: 3, p: ['loop2end', 1] }, trueend: { t: 4, p: ['trueend', 1], look: 'set_white' }, showoff: { t: 4, p: ['a3titles', 30], look: 'set_gold' },
  },
  milestones: [
    { n: 10, gold: 100, fun: 'coinRain' },
    { n: 25, gold: 150, fun: 'goldTrail' },
    { n: 40, gold: 200, look: 'set_noir' },
    { n: 55, gold: 300 },
    { all: true, gold: 500 },
  ],
  owedLine: '전리품 보상 제도가 생겼어요. 밀린 보상 {n}골드, 방금 입금했어요.',   // 예전 저장 소급 지급 때 아지트 AI 한마디 (한 번)
  soon: .5,     // 결과 화면 '곧': 목표의 이 비율을 넘은 것 중 가장 가까운 하나
};
// 슈퍼 맥스 옷 색 (hero_model.js 색 이름을 바꿔 끼움 — 모양·동작·절단·핏자국 그대로, 게임 속 복셀 모델만 · 그린 그림은 그대로)
//  part: 'band' 머리띠 · 'vest' 조끼(denim) · 'jean' 청바지 · 'shoe' 신발 · 'wrap' 손 붕대 · 'set' 전신(여러 부위 한 번에)
//  c: 기본 색 (진한·밝은 단계는 자동) · 아트 규칙: 흙빛·채도 낮게, 선명한 건 금뿐 (금은 주인공 이펙트와 같은 흰금 쪽)
export const OUTFITS = {
  band_khaki:    { part: 'band', name: '카키',        c: 0x8a7a52 },
  band_black:    { part: 'band', name: '검정',        c: 0x2a2624 },
  band_bandage:  { part: 'band', name: '흰 붕대',      c: 0xd8d0bc },
  band_maroon:   { part: 'band', name: '적갈색',      c: 0x6a2a20 },
  band_gold:     { part: 'band', name: '흰금',        c: 0xf0d27a },
  vest_grey:     { part: 'vest', name: '바랜 회색',    c: 0x6e6e6a },
  vest_apron:    { part: 'vest', name: '정육 앞치마',  c: 0xb8ab90 },
  vest_black:    { part: 'vest', name: '검은 가죽',    c: 0x2c2826 },
  vest_brown:    { part: 'vest', name: '갈색 가죽',    c: 0x6a4428 },
  vest_khaki:    { part: 'vest', name: '카키 군복',    c: 0x6c6a44 },
  vest_goldscale:{ part: 'vest', name: '황금 비늘빛',  c: 0xc9a248 },
  jean_grey:     { part: 'jean', name: '먼지 회색',    c: 0x7a7670 },
  jean_black:    { part: 'jean', name: '검정',        c: 0x2e2c2c },
  jean_rust:     { part: 'jean', name: '녹슨 갈색',    c: 0x7a4a30 },
  jean_prison:   { part: 'jean', name: '회백 죄수복',  c: 0xa8a49a },
  jean_olive:    { part: 'jean', name: '올리브',      c: 0x5a5a38 },
  shoe_brown:    { part: 'shoe', name: '갈색 군화',    c: 0x5a3a24 },
  shoe_black:    { part: 'shoe', name: '검은 군화',    c: 0x262322 },
  shoe_white:    { part: 'shoe', name: '흰 운동화',    c: 0xe0dacc },
  shoe_gold:     { part: 'shoe', name: '흰금',        c: 0xf0d27a },
  wrap_white:    { part: 'wrap', name: '흰 붕대',      c: 0xd8d0bc },
  wrap_steel:    { part: 'wrap', name: '쇳빛',        c: 0x7c8086 },
  wrap_black:    { part: 'wrap', name: '검정',        c: 0x2a2624 },
  wrap_gold:     { part: 'wrap', name: '흰금',        c: 0xf0d27a },
  set_noir:      { part: 'set', name: '느와르 정장',  set: { vest: 0x2c2826, jean: 0x2e2c2c, shoe: 0x262322 } },
  set_white:     { part: 'set', name: '흰 승리복',    set: { vest: 0xe2dccc, jean: 0xd8d2c2, shoe: 0xe8e2d4, band: 0xe8e2d4 } },
  set_gold:      { part: 'set', name: '전신 황금',    set: { vest: 0xe8c45e, jean: 0xd8b04c, shoe: 0xf0d27a, band: 0xf0d27a, wrap: 0xf0d27a } },
};
export const OUTFIT_PARTS = [['band', '머리띠'], ['vest', '조끼'], ['jean', '청바지'], ['shoe', '신발'], ['wrap', '손 붕대'], ['set', '전신']];
// 재미 설정 (켜고 끄는 눈요기 — 장착 칸을 안 씀, 능력치 그대로)
//  headRocket: 잘린 머리가 날아가는 빠르기 배율 · coinRain: 고어 보너스 동전 반짝이 개수 배율(골드 양은 그대로)
//  helium: 적 비명 재생 빠르기 배율 (새 소리가 아니라 같은 녹음을 빠르게 — 기본 꺼짐, 사용자가 들어 보고 판단)
//  goldTrail: 달리기·대쉬할 때 발밑 흰금 불티 (초당 개수)
export const FUN = {
  headRocket: { name: '머리 로켓',  desc: '잘린 머리가 훨씬 높이·멀리 날아감', up: 1.9, side: 1.3 },
  coinRain:   { name: '동전 비',    desc: '고어 보너스 동전이 세 배로 쏟아짐 (골드 양은 그대로)', mul: 3 },
  helium:     { name: '헬륨 비명',  desc: '적 비명이 헬륨 마신 목소리로', rate: 1.6 },
  tinyHead:   { name: '소두 모드',  desc: '모두의 머리가 조그매짐 (판정은 그대로)', scale: .55 },   // 2026-12-14 사용자 "대두모드도 좋기는 한데 이미 상당히 대두이네" "아예 소두 모드도 재밌겠다" — scale: 머리 크기 배율
  // 2026-12-14 사용자 "펄리수에게 매우 어색한 큰 가슴을 달아주는것도 재밌겠다" "움직일때 중력에 맞춰서 흔들리면 더 좋고"
  //  size: 공 반지름(몸통 폭 배율) · height: 몸통 아래에서 높이 비율 · apart: 좌우 간격(몸통 폭 배율) · k·damp: 스프링 세기·감쇠 · push: 몸 가속도에 끌려가는 정도 · sag: 늘 아래로 처지는 힘 · max: 흔들림 최대(m)
  bigChest:   { name: '펄리수 대왕 가슴', desc: '펄리수에게 매우 어색한 큰 가슴 (움직이면 출렁)', size: .46, height: .6, apart: .27, k: 140, damp: 5, push: .1, sag: 1.2, max: .09 },
  goldTrail:  { name: '금빛 발자국', desc: '달릴 때 발밑에 흰금 불티', rate: 26, speed: 4.2 },
};
