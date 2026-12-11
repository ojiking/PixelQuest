# 소리·그림 제작 노트 (사용자 취향 · 결정 · 만드는 법 · 파일 출처)

> 2026-11-30 ~ 12-06 세션들에서 정한 것들을 잊지 않으려고 모아 둔 문서. 날짜별 자세한 변경은 `DESIGN.md` 9장, 현재 상태·다음 할 일은 `HANDOFF.md`.
> **새 소리·그림 작업 전에 이 문서를 먼저 읽을 것.**

## 1. 사용자 취향과 결정 (되돌리지 말 것)

### 소리
- 전체 톤: **과장된 B급 호러.** 비명·웃음·고어 소리는 과하게.
- 타격음: 합성음은 질감이 마음에 안 든다 → **사용자가 Kling으로 만든 녹음**으로 교체(본 게임 기본). "대체로 싱크도 잘 맞고 만족"(PC).
  - 둔기: "찢어지는 소리가 너무 커서 귀가 아프다, 묵직하게" → 고음 깎고 0.86배로 낮춤. **둔기 계열은 날카로운 고음 금지, 묵직하게.**
  - 타이밍: 녹음 앞의 커지는 부분 때문에 밀리는 느낌 → 재생은 '터지는 지점'부터(`punchIn`) + 4ms '탁'(`click`).
- 주인공 목소리: 힉스필드 **ElevenLabs v4 'Barrett'** (4종 중 사용자 선택). 쿵푸식 '얍! 얍! 얍!' 느낌.
  - **'Aaaa-tchah(아아차~)'는 별로** → 뺌. 비슷한 늘어지는 외침 피할 것.
  - 대쉬 공격(숄더 태클) 기술명 = **"Gold Rush!!!"** (원어민 발음). 뜻: 골든 드래곤 + 골드(돈) + 돌진(rush) + 역사 속 골드러시.
- **채찍 여전사 웃음 '오호호호호!!'** (2026-12-03 사용자 요청 "채찍을 마구 휘두를 땐 오호호호호!! 하고 웃어대야"): 후보 녹음 6개(`laugh/laugh_1~6.mp3`) 중 **사용자 승인: 1번을 빠르게 — `laugh_1` 1.3배가 기본**("1번을 좀 빠르게 하면 될거 같아", 2026-12-03). 적마다 고정된 작은 목소리 차이 ±0.06. 수치 `config.js` `NIGHTCLUB_FOES.laugh`(pick·rate·vary), 재생 `scream.js` `laugh()`.
- **여왕(보스) 웃음** (2026-12-03): Seed Audio 1.0 후보 4번이 보스용으로 좋지만 잡음이 많다는 사용자 의견 → 잡음 제거·재생성(1.0)도 잡음 남음 → **Seed Audio 1.5**로 새로 만든 3개 중 **1번 승인**("첫번째것이 좋다") = `laugh/queen_laugh.mp3`. 격노·엉덩이 찍기 뒤 주저앉을 때·주인공이 감전됐을 때 웃음 + 작은 글씨 '오호호호!!'. 수치 `config.js` `QUEEN.laugh`, 코드 `boss_queen.js` `queenLaugh`. 교훈: 웃음·목소리는 Seed Audio 1.0보다 **1.5가 훨씬 깨끗함**(음절 사이 잡음 약 -45 dB vs -12 dB).
- **여성 목소리 '[fvoice]'** (2026-12-03 기획 "여전사들의 목소리, 웃음소리, 함성소리 등이 부족한 느낌인데 네가 알아서 만들어서 넣어라. 비명소리도 여성전용이 없는 느낌이다"): 기획자가 직접 만들어 넣으라고 해서 **기본 = 켬 — 사용자 승인("여성 목소리 들어 보니 나쁘지 않다", 2026-12-03)**(무기방 소리 탭 Shift+,로 끄고 비교). 힉스필드 **Seed Audio 1.5**(목소리는 1.5가 깨끗함 — 항목 사이 바닥 잡음 -85~-105dB)로 한 파일에 짧은 외침 4~7개를 1초 쉼으로 받아 덩어리마다 자름. 여성 적(`female: true`)·여자 관객은 비명 장치 전 상황에 여성 녹음, 공격 시작 기합·재주넘기 '흡!'·회피/맞힌 뒤 비웃음(확률·간격·동시 수 제한), 여왕은 포효·도약 기합·전용 최후 비명. 긴 '오호호호호!!'(laugh_1 ×1.3)는 광란·감전 응징용 그대로, 짧은 비웃음이 잦은 쪽을 맡음. 수치 `config.js` `FVOICE`, 코드 `scream.js` `fvoice`·`fvoiceTick`. **성적인 소리(신음) 금지 — 싸움꾼·악당의 기합·비명만.** 말이 섞인 외침('Take that!'·'Too slow!'·'No!')은 버림.
- **채찍 소리 후보** (2026-12-03 사용자 "채찍 휘두르는 소리가 너무 심심해"): 휘두름 '휙'(예고 끝 0.16초 앞) + '딱'(채찍 끝이 뻗는 순간, 맞든 안 맞든). 힉스필드 **Seed Audio 1.0** 후보 5개 + 합성 채찍(`sfx.js` `whipSynth`). **사용자 승인: 후보1(휙+딱)이 본 게임 기본**("1번 채찍 소리로 정해줘", 2026-12-03 — `WHIP_SFX.gameDefault`). 무기방에서 다른 후보를 고르면 저장값이 우선. 교훈: **Seed Audio 1.5는 말소리 없는 효과음 요청이 전부 실패**(작업 'failed') → 효과음은 1.0 또는 Mirelo. Mirelo '딱'은 1초 내내 쏴아 하는 잡음이라 버림, 휘두름 하나만 후보5로.
- **총소리 '[gunsfx]'** (2026-12-04 사용자 "뮤턴트들이 총을 쏘는 요소는 아주 재밌는데. 총소리를 제대로 만들어서 구현했으면 한다"): 리벳총 3연사 · 해골 로봇 회전 기관총(총열 '위잉' 시작·끝) · 보스 외골격 6연장 회전포 · 탄 맞음(벽·로봇 '핑', 바닥 '퍽', 탄피 '짤랑'). 종류마다 Seed Audio 1.0 후보 + 합성 + 예전. **승인 전** 본 게임 기본: 리벳·기관총 = 새 합성음(예전 '쨍'은 총소리가 아니었음), 보스 회전포·탄 맞음 = 예전. 사용자 검사 파일은 저장소 밖 `sound_review/`(아래 6장). 승인되면 `config.js` `GUN_SFX.kinds.<종류>.gameDefault` 한 줄만 바꿈.
- **[soundpick] 2026-12-04 사용자 선택** ("리벳총 2번. 총소리 3번 주인공감전 3번 elec floor 번 전류폭탄 1번 elec flail-synth 2번"): 본 게임·무기방 기본 = 리벳총 후보2(`f2`) · 해골 기관총 후보3(`f3`) · 주인공 감전 후보3(`f3`) · 전류 폭탄 후보1(`f1`). 2차 선택("전기바닥 2번, 철구 합성음, 보스 회전포도 3번 탄맞음 1번으로 해"): 전기 바닥 후보2(`f2`) · 여왕 철구 합성음(`synth`) · 보스 회전포 후보3(`f3`) · 탄 맞음 후보1(`f1`). **총소리·전기 소리 전 종류 확정.** 이어서 사용자 "바닥에 전기가 빠지직 할때 나는 소리가 elec_bomb_1.mp3 1번과 비슷했으면 하는데. 지금은 그냥 주파수 노이즈음처럼 들려", "빠지직 하는 소리여야 할거 같은데 뿌우우우 하는 소리 같아" → '[floorzap]' 전기 바닥 **후보4**(`f4`, 기본): 웅 고리(테슬라 코일 `buzz_b`)를 빼고 전류 폭탄 1번 burst 파일을 0.32초씩 0.16~0.42초 간격으로 연발 (미리 듣기 `elec_floor_4.mp3`). 이어서 "elec_bomb_1.mp3 1번 그냥 이걸 써", "다른 음과 너무 비슷하면 네가 약간 변조를 줘", "나머지는 전기 빠지직이 아니라 그냥 노이즈 같아" → **후보5(`f5`, 기본)**: 전류 폭탄 1번 '빠직'(burst)만, 음을 1.12배 높여 폭탄과 구별, 0.35~0.7초 간격으로 끊지 않고 연발. 웅·지지직 고리·잘게 자른 '지직'은 뺌 (미리 듣기 `elec_floor_5.mp3`·`elec_bomb_1_floor5.mp3`). 주인공 감전 3번도 "빠지직만 남겨" → 경직 동안의 코일 '웅' 고리를 뺌(감전 순간 '빠직' + 신음만).
- **전기 소리 '[elecsfx]'** (2026-12-04 사용자 "나이트클럽 스테이지에서도 전기가 빠지지직 거리는 효과음도 제대로 구현되어야 한다", "그리고 주인공이 전기에 감전될때의 효과음도 필요하다"): 전기 바닥(파직 → 지지직 고리 + 띄엄띄엄 지직 → 픽, 쇠창살 예고 틱틱) · 전류 폭탄 '빠직' · 여왕 전기 철구 · **감전 공용**(원인 상관없이 `shockT`가 새로 생기면, 주인공 = 큰 빠지지직 + 경직 동안 떨리는 지글 + Barrett '윽!'에 떨림 / 적 = 작은 파직). 예전엔 전기 소리가 없어서 **승인 전 기본 = 최소 합성음**. 승인되면 `ELEC_SFX.kinds.<종류>.gameDefault`.
- **플라즈마 소리 '[plasma]'** (2026-12-06 사용자 "플라즈마 소리 만들어봐"): 전갈 로봇 BFG 탄 — 합성 후보 p1~p4 + p5(p3 '두웅' 위에 리벳총 녹음 + 높은 '띠융' 강조, 사용자 "3번과 old를 섞은 느낌" · "띠융하는 소리가 조금 더 강조") → **사용자 승인: "5번을 본 게임 기본값으로"**. `GUN_SFX.kinds.plasma`, 무기방 Shift+G.
- **타이틀 곡 가사 '[titlelyrics]'** (2026-12-07): `audio/bgm/title.mp3`(사용자 Suno, 2026-11-29) 가사는 파일 정보(ID3 lyrics)에 들어 있음 — 후렴 "Through the fire, through the ruins / I will bring you back again / Golden Dragon, never falling / Iron heart and human pain", 속삭임 "Little sister… wait for me", 외침 "Triple! Golden! Dragon!"·"Golden Dragon!". 'Golden Dragon'은 곡을 만들 때의 주인공 이름(지금 슈퍼 맥스)이지만 **일부러 고치지 않음** — 사용자 "이정도면 구태여 고치지 않아도 되겠네. 중의적인 표현으로 보일수도 있겠네" (주인공을 부르는 말 · 게임 제목 · 최종 보스 복선으로 다 읽힘). 엔딩 곡 `ending_pearl`도 이 곡의 커버라 같음. **두 곡의 전체 가사·한글 번역은 `docs/audio_src/LYRICS.md`** (엔딩 곡은 '구해 낸 노래'로 몇 줄이 바뀜).
- **엔딩 곡 '[endmusic]'** (2026-12-06): 펄리수 엔딩 = 사용자가 Suno Cover로 만든 `ending_pearl`(타이틀 곡을 빅비트 EDM으로) — "이건 여동생을 구했을때의 엔딩곡으로 하고" · **전갈 엔딩은 타이틀 곡**("전갈로봇을 선택했을때는 이곡이 안나오고 타이틀곡이 다시 나오게"). 전갈 전용 곡은 아직 없음. 대공동(챕터 6) 스테이지 곡은 같은 날 '[cvmusic]'으로 들어옴(사용자: "레트로 감성… 오락실 게임의 오마쥬라는걸 잊지마" · "어두운 느낌은 유지") — 용 보스 곡은 아직 없음(철거반장 곡, `MUSIC.boss` 주석).
- **음악 기본 스타일 = 80년대 후반 데이터 이스트풍 오락실 소리 '[deco80s]'** (2026-12-06 사용자: "데이터 이스트 사에서 만든 느낌을 내봐" → "이 스타일 너무 좋은데. 기록해줘"). 앞으로 새 곡(보스·스테이지·엔딩)의 출발점. 흐름: 90년대 초 FM → "아예 80년대로" → 데이터 이스트풍. **회사 이름은 프롬프트에 넣지 않음**(Suno가 막고 흉내가 됨) — 특징을 말로:
  - 소리: FM 칩 두 개를 겹친 듯 두껍고 거칠게 일그러진 FM 금관·리드, 쉬지 않는 펑키한 FM 베이스 오스티나토, 지글거리는 저해상도 ADPCM 드럼(쿵 킥·짝 스네어·오케스트라 히트), 오락실 스피커 하나의 모노·잡음.
  - 멜로디: 미국 액션 영화 같은 허세가 섞인 단조 후렴, 살짝 어긋나고 엉뚱함, 갑자기 한 음 위로 조 바꿈, 빠른 FM 아르페지오. 투박한 B급 매력(깨끗한 믹스 금지).
  - 뺄 것: 보컬·합창·진짜 오케스트라·영화음악·전기 기타·현대 메탈/드럼·넓은 스테레오·EDM·테크노·8비트 칩튠·페이드아웃.
  - Style 핵심 문장(곡마다 이 뒤에 그 곡의 분위기·템포·조·악기 한두 개만 덧붙임):
    ```
    late 1980s arcade beat 'em up music with a raw low-budget coin-op charm, two stacked FM sound chips giving a thick, crunchy, slightly harsh and grimy FM tone, fat overdriven FM brass and a brash buzzy FM lead, funky punchy FM bass ostinato that never stops, gritty lo-fi ADPCM drum samples with a heavy thumping kick, a cracking snare and orchestra hit stabs, swaggering macho American action movie bravado in the melody, a bold minor-key hook that is a little off-kilter and quirky, sudden abrupt key changes up a step, fast FM arpeggio runs, mono arcade cabinet speaker sound, noisy and crunchy
    ```
  - 처음 쓴 곳: 용 보스 곡 v4 (`docs/audio_src/SUNO_cavern.md`) → 사용자 곡 '파이날보스'(`boss_dragon.mp3`, 2026-12-06 "이게 보스곡이다"). 실제로 들어 본 평가가 나오면 여기 덧붙일 것.
- 생성 효과음(힉스필드 Mirelo, 2026-11-30)은 **반려**(싱크 어긋남·잡음·기합이 비명 같음). 지금은 꺼짐.
- 사용자는 **블루투스 이어폰** 사용(0.15~0.25초 지연). 타이밍 판단은 폰 스피커·유선 기준. 당분간 '소리 느낌(질감·무게)' 위주.
- **Claude는 소리를 들을 수 없음** → 숫자로 측정(크기·소리 시작·대역별 비중·잡음)하고, 새 소리는 무기방에서 사용자가 듣고 승인한 뒤에 본 게임 기본값으로.

### 그림
- 컷신·일러스트: **1990년대 초 16비트 콘솔·오락실 컷신** 그림체(사용자 레퍼런스: 저해상도 큰 도트, 굵은 외곽선, 평면 채색, 보랏빛 밤하늘 + 불꽃). 매끈한 일러스트·주황 한 색 화면은 반려.
- **보스 일러스트는 매번 새로 생성** (2026-12-03 사용자 "앞으로는 꼭 새로 생성해라"): 복셀 컨셉 시트를 참고 이미지로 넣지 말 것 — 복셀 느낌이 옮아옴. 생김새는 글로만 설명하고 **손으로 찍은 2D 도트(90년대 오락실 격투게임 보스 화면)**, **역동적인 포즈·극단적인 앵글**(정면 서 있기 금지), **대비 센 조명**(강한 역광 테두리·깊은 그림자·색 반사광)으로. 여러 구도를 한 번에 뽑아 고르게 함. 승인 예: 여왕 D안(철구 내리찍기 폭발, `docs/art/boss/generate_queen_v2.sh`). · 뮤턴트 두목 2번(외골격 탑승 회전포 사격, `docs/art/boss/generate_rpboss.sh` rpboss_b, 2026-12-04).
- **이야기 컷신은 느와르 연출 + 진지한 얼굴** (2026-12-07 [chcuts] 승인 — "블랙코메디는 진지한 얼굴로 병신같은 대사를 해야 어울려", "좋아 이번엔 마음에 든다"): 같은 16비트 도트에 조명 대비를 세게·얼굴 반을 그림자로·무표정한 연기, 땀방울·김·만화 기호는 뺌. **날씨·시간·하늘·색은 그 장면(스테이지) 그대로** — 비를 덧씌우거나 전부 어둡게 만들지 말 것("다 비오는 이미지로 바꾸는건 좀 아니고"). 방법: 장면을 먼저 그리고(`docs/art/chapters/generate.sh`) 그 그림을 참고로 넣어 연출만 바꿈(`generate_noir.sh`).
- 레퍼런스(기존 게임 화면)는 **그림체만** 참고, 캐릭터·장면은 우리 게임 것.
- **세계관 복선 보호**: 살아 있는 여동생(빨간 재킷)이 일러스트에 또렷이 나오면 안 됨(펄리수 = 뇌만 남은 여동생). 생성 결과에 여동생이 그려지면 버림.
- 보스 소개: "최대한 거칠고 잔혹하게, 이름은 커다랗게, 글꼴 자체도 강력하게" → Black Han Sans.
- 게임 안 배경 아트 기준은 그대로: 채도 낮은 흙빛, 선명한 색은 피뿐(`ART_DIRECTION.md`). (컷신·일러스트는 위 16비트 팔레트로 따로)

## 2. 소리 파일 지도

모든 효과음은 `static/game/audio/sfx/`, 음악은 `static/game/audio/bgm/`. 원본은 `docs/audio_src/`(세션이 끝나면 업로드 파일이 사라지므로 보관).

| 게임 파일 | 원본 (`docs/audio_src/`) | 편집 | 쓰는 곳 · 설정 |
|---|---|---|---|
| `punch/light_1~5` | `hit1_punch_light_kling` | 본 타격 3ms 앞에서 자름, 3번은 앞 두드림 버림 | 맨손 가벼운 타격 · `FILE_SFX.punchLight` |
| `punch/heavy_1~8` | `hit2_punch_heavy_kling` | 시작에 맞춰 자름, 저음 '쿵' 깔기 | 마무리·넘어뜨림 · `punchHeavy` |
| `blunt/blunt_1~7` | `hit3_blunt_kling` | 앞 바람 소리 버림, **0.86배·2.2kHz 위 -10dB·170Hz +8dB** | 무기 둔기·분쇄 · `blunt` |
| `blade/blade_1~3` | `hit4_blade_kling` | 가장 큰 썰림 0.3초, **1.15배** | 칼날 베기(전기톱 제외) · `blade` |
| `kill/kill_1,3~6` | `hit5_kill_kling` | 뒤따르는 '우두둑'까지, 약한 2번 버림 | 부서지는 처치·보스·캐딜락 · `kill` |
| `slam/slam_1~5` | `hit6_slam_kling` | 시작에 맞춰 | 내동댕이 · `slam` |
| `flame/flame_loop` | `sfx7_flame_loop_kling` | 압축·저음·살짝 일그러뜨림, +14dB, 끝 0.5초를 처음과 겹쳐 7초 반복 | 화염 스프레이 쏘는 동안 · `flameLoop` |
| `shotgun/blast_1·2` | `sfx9_shotgun_blast_kling`(1발만 나옴) | 처음 40ms 뒤 빠르게 줄여 '쾅', 1.0·1.12배 | 샷건 발사 · `shotgun` |
| `shotgun/pump_1~4` | `sfx10_shotgun_pump_kling` | '당기고 미는' 두 번 철컥만 | 샷건 장전 · `pump` |
| `saw/saw_run`·`saw_grind` | `sfx13_chainsaw_kling`(도는 소리)·`sfx12_chainsaw_kling`(갈림) | 고음 -6dB·저음 +6dB, 7초 이음매 없는 반복. '부릉'은 게임에서 재생 속도로(0.62→1.1→1배) | 전기톱 · `sawRun`·`sawGrind`, `sfx.js` `sawRec` |
| `blast/barrel_1·2` | `explode_barrel_kling` | 시작에 맞춰, **1.2배** | 모든 폭발 · `explode` |
| `scream/short_1` | `scream_short_user.wav` | 크기 키움 | 비명 장치 · `SCREAM.pools` |
| `scream/long_1~3` | `scream_long3_kling` | 3개로 자름 | 비명 장치 |
| `taunt/laugh_1~3` | `taunt_laugh_kling` | 3개로 자름 | 갱스터 도발 · `TAUNT` (여전사 웃음 녹음이 없을 때 1.55배로 높여 대신 씀) |
| `laugh/queen_laugh.mp3` | (Seed Audio 1.5 생성, 2026-12-03) | -16 LUFS로 맞춤, 약 2.2초 | 여왕 보스 웃음 · `QUEEN.laugh` (사용자 승인) |
| `laugh/laugh_1~6.mp3` | (생성 후보, 2026-12-03) | -16 LUFS로 맞춤, 1.5~2.6초 | 채찍 여전사 웃음 '오호호호호!!' · `NIGHTCLUB_FOES.laugh` — **기본 1번 × 1.3배**(사용자 승인), 나머지는 무기방에서 비교용 |
| `kiai/barrett_death_1~7.wav` | `vo_death_a_barrett`(1~4: `[screaming in agony] AAAAAAAARRRGGGHHHH! ... NOOOOOAAAAAAHHHHH! ... [agonized death scream] ... GAAAAAAAAHHHHHHHH!`) · `vo_death_b_barrett`(5~7: `[horrified scream] AAAAAAHHHHHH-GGHHHKK! ... [screaming in unbearable agony] ...`) — ElevenLabs v4 Barrett, 2026-12-11 | 무음에서 자름(가운데 작은 신음 하나 버림), 80Hz 아래 깎음, -16 LUFS(최대 -1dB), 1.2~1.9초 | **[herovo] 주인공 죽음 비명** · `HERO_VO.kinds.death` → `FILE_SFX.vo_death`(무작위)·`vo_death_N` — **본 게임 기본 = 5번**(2026-12-11 사용자 "비명 5번") |
| `kiai/barrett_gogo_1~7.wav` | `vo_gogo_a_barrett`(1~4: `[shouting] Go! Go! Go! ... GO! GO! GO! ... [shouting energetically] Go, go, go!`) · `vo_gogo_b_barrett`(5~7: `[yelling like an arcade announcer] GO! GO! GO! ...`) — ElevenLabs v4 Barrett | 같은 방법, 1.3~1.8초 | **[herovo] GO ▶ 표시가 뜰 때 외침** · `HERO_VO.kinds.gogo` — 후보 1~7 (사용자가 4번을 고름) |
| `kiai/barrett_gogo_8·9.wav` | `barrett_gogo_4` | 4번을 더 다급하게: 8 = 음높이·빠르기 ×1.06 + 빠르기 ×1.08, 9 = ×1.1 + ×1.14, 둘 다 가벼운 압축, -15 LUFS | **GO 외침 본 게임 기본 = 9번**(처음 8번 → 2026-12-11 사용자 "gogo는 9번으로 해줘") (2026-12-11 사용자 "4번째 고고고 음성은 조금 더 절박했으면 해") |
| `kiai/barrett_gogo_10~13.wav` | `vo_gogo_c_barrett`(`[desperately shouting, out of breath] Go! Go! Go! ... [urgent panicked yell] GO! GO! GO! ... [desperate shouting] Go, go, go, GO! ... [yelling urgently] GO! GO! GO!`) — ElevenLabs v4 Barrett | 같은 방법, -15 LUFS | GO 외침 다급한 새 후보 |
| `whip/swing_1.mp3` | Seed Audio 1.0: "Single isolated sound effect: one fast whoosh of a leather bullwhip swung through the air, sharp airy swish, under half a second. Dry foley, no crack, no music, no voice, no background noise, no room tone, silence after." | 0.10초부터 0.5초, 끝 0.1초 페이드, 최대 -3dB (바닥 잡음 -56dB) | 채찍 후보1·(휘두름) · `WHIP_SFX.sets.s1` (**본 게임 기본**) |
| `whip/swing_2.mp3` | Seed Audio 1.0: "…a thin leather whip whipping through the air, a fast high whistling swish, very short. Dry foley, no crack, no music, no voice, no background noise, no room tone, silence after." | 0.38초부터 0.5초, 최대 -3dB(+8.7dB 키움) | 후보4 휘두름 · `s4` (시험 중) |
| `whip/swing_3.mp3` | Mirelo(1초): "…one fast whoosh of a long leather bullwhip swung through the air, a sharp airy swish. Dry close studio recording, no crack, no music, no voice, no background noise, no room tone, silence after." | 0.22초부터 0.45초, 최대 -3dB (바닥 잡음 -45dB) | 후보5 휘두름(굵음) · `s5` (시험 중) |
| `whip/crack_1.mp3` | Seed Audio 1.0: "Single isolated sound effect: a bullwhip crack. One instant, very loud, sharp, high-pitched snap like a cap gun, lasting a tenth of a second, then silence. Dry, close mic, no reverb, no music, no voice, no background noise, no room tone." | 소리 시작 5ms 앞부터 0.5초, 끝 0.18초 페이드, 최대 -1dB — 3ms 안에 -95→-10dB로 터짐 | 후보1·4·5의 '딱' (**본 게임 기본**) |
| `whip/crack_2.mp3` | Seed Audio 1.0: "…a lion tamer cracks a long leather bullwhip once. A single hard crack with a clicky bright attack and a very short tail. Dry close studio foley, no music, no voice, no crowd, no background noise, no room tone." (짧은 휘익 + 딱이 함께 나옴) | 0.14초부터 0.45초('딱' = 0.16초 지점), 최대 -1dB | 후보2 '휘익딱' 한 파일 · `s2` (시험 중) |
| `whip/crack_3.mp3` | Seed Audio 1.0: "…a fast leather whip whoosh that ends in one loud, crisp, cracking snap. Short, punchy, dry foley, no echo, no music, no voice, no background noise, no room tone, silence after." | 0.36초부터 0.55초('딱' = 0.23초 지점), 최대 -1dB | 후보3 긴 '휘익딱' · `s3` (시험 중) |
| `voice_f/kiai_1~8.mp3` | (Seed Audio 1.5) A: "A fierce adult woman street fighter shouts short sharp battle cries, one at a time with a one-second silent pause between each: 'Hah!' ... 'Hyah!' ... 'Yah!' ... 'Hup!' ... 'Hiyaa!' ... 'Haa!' Aggressive, energetic, confident villain. Clean dry studio recording, single voice, silent background, no music, no ambience, no reverb. Only these shouts, no other words." · B: "A raspy punk adult woman fighter with a whip shouts short aggressive attack cries … 'Hyah!' ... 'Hah!' ... 'Take that!' ... 'Hup!' ... 'Yaah!' ... 'Hai!' …" | 덩어리마다 30ms 앞~80ms 뒤로 자름, 80Hz 아래 깎음, -16 LUFS(최대 -1.5dB 넘으면 제한기), 96kbps 모노. 0.29~0.80초. A의 'Haa!'(비슷함)·B의 'Take that!'(말) 버림 | 여성 공격 기합 · `FVOICE.cues.kiai`(42%)·`frenzy`(응징 광란), 조련 대장 돼지 풀기 외침(`roar`) |
| `voice_f/hup_1·2.mp3` | 위 A·B의 'Hup!' | 0.27·0.31초 | 공격 재주넘기 '흡!' · `cues.hup`(35%) |
| `voice_f/taunt_1~6.mp3` | A: "An arrogant adult woman villain mocks her opponent with short taunts … 'Hmph!' ... a short sneering chuckle 'heh heh' ... 'Ha-ha!' ... a tongue click 'tsk' then a short giggle ... 'Hehehe!' ... 'Too slow!' Cocky, sneering, playful cruelty. …" · B: "A cocky adult woman villain giggles and sneers … a quick mean giggle 'hihihi!' ... 'Hmph!' ... a short cruel laugh 'Ahaha!' ... 'Heh!' ... a playful 'Ohoho!' …" | 흥!·하하!·킥킥킥·히히히·아하하·짧은 오호호 (0.33~1.44초). 'Too slow!'(말)·혀 차는 소리 혼자(0.1초, 너무 작음)·겹치는 '헤헤' 버림 | 회피 재주넘기·채찍 맞힌 뒤 비웃음 · `cues.evade`(55%)·`landed`(45%), 갱스터식 도발(`taunt`) |
| `voice_f/hurt_1~8.mp3` | A: "An adult woman fighter gets punched in a fight and lets out short pained grunts … 'Ugh!' ... 'Agh!' ... a sharp gasp ... 'Ngh!' ... 'Ah!' ... 'Oof!' ... 'Kyah!' Short, sharp, painful, not sexual. …" · B: "A tough adult woman brawler takes hits in a street fight, short loud pained grunts … 'Agh!' ... 'Ugh!' ... 'Hngh!' ... 'Ahh!' ... 'Gah!' ... 'Ow!' …" | 0.35~0.58초. 너무 작은 숨소리 둘(-30dB — 키우면 잡음까지 커짐)·비슷한 것 둘 버림 | 맞음 · `FVOICE.scream.pain`(45%) |
| `voice_f/shriek_1~3.mp3` | "An adult woman villain screams a piercing high shriek of agony, as in a B-movie horror film, about one and a half seconds …" · "An adult woman screams in sudden shock and agony, a sharp shrill horror-movie shriek, about one second long …" · "An adult woman fighter screams sharply as her arm is cut, a short piercing 'AAAAH!' of agony and shock, under one second …" (뒤에 모두 'Clean dry studio recording, single voice, silent background, no music, no ambience, no reverb. No words.') | 1.48·0.77·0.60초 | 팔다리 잘림·머리 날아감(뚝 끊김) · `scream.sever`·`headOff` |
| `voice_f/death_1~3.mp3` | "An adult woman fighter is struck down: short dying cries … 'Aaagh!' ... 'Nooo!' ... 'Ahhh!' ... 'Kyaaa!' Each under one second, raw and pained. …" | 0.54~0.92초. 'Nooo!'(말) 버림 | 단말마(짧은 것) · `scream.death` |
| `voice_f/death_long_1·2.mp3` | "An adult woman villain lets out a long dying scream that starts loud and piercing then weakens and fades out, B-movie horror, about two and a half seconds …" · "An adult woman villain gets slashed and dies with a long agonized scream 'Aaaaaaaagh!' that cracks and breaks off into a dying gasp, about two seconds …" | 2.28·1.81초 (끝 0.3·0.15초 페이드) | 단말마(긴 것) · `scream.death`, 불 패닉 재료 |
| `voice_f/fall_1·2.mp3` | "An adult woman screams 'Aaaaaaah!' while falling down a deep pit, a long terrified falling scream about two seconds long that trails off …" · "An adult woman screams in terror as she falls off a high ledge, 'Waaaaaaaah!', a long falling scream about two seconds …" | 1.71·1.13초 | 낭떠러지 · `scream.fall`(음이 떨어지며 멀어짐) |
| `voice_f/burn_1.mp3` | "An adult woman villain panics while on fire, frantic high panicked shrieks and screams 'Aah! Aah! Aaaah!', about two and a half seconds …" | 1.48초 | 불 패닉 · `scream.burn`(+ shriek_1·death_long_1, 떨림) |
| `voice_queen/roar_1·2.mp3` | "A giant, deep-voiced, muscular villainess queen lets out a powerful furious battle roar 'RRAAAAH!', low, husky, gravelly, huge chest voice, about two seconds …" · "A giant, muscular villainess queen screams in rage, a deep powerful war cry 'HRAAAAAGH!', huge husky chest voice, furious and terrifying, about one and a half seconds …" | 1.51·1.12초 | 여왕 격노 포효(→ 1.25초 뒤 웃음) · `cues.qRoar` |
| `voice_queen/grunt_1~5.mp3` | "A giant, deep-voiced muscular woman lets out short powerful effort grunts as she leaps and smashes … 'HUAH!' ... 'HNGH!' ... 'HAAH!' ... 'HUP!' ... 'RAH!' Low, husky, gravelly, heavy. …" | 0.29~0.78초 | 여왕 엉덩이 찍기 도약(`qJump`)·철구 공격 시작(`qAtk` 50%)·맞음 |
| `voice_queen/death_1.mp3` | "A giant, deep-voiced villainess queen screams her final death scream, a long, low, agonized howl that cracks and fades, about three seconds … Husky, gravelly, huge chest voice. …" | 2.43초 (끝 0.35초 페이드) | 여왕 최후 · `FVOICE.byType.queen.boss` |
| `gun/rivet_a_1~4.mp3` | Seed Audio 1.0 — `rivet_a`: "Sound effects for a movie prop: four separate single shots of a heavy pneumatic rivet gun, each one a punchy compressed-air bang with a hard metallic clank as a steel rivet slams into iron, with one second of silence between each shot. Dry close foley, no music, no voice, no background noise, no room tone, no reverb." | 덩어리 1·2·4·5, 소리 시작 3ms 앞부터 0.26초, 160Hz +5dB · 3kHz 위 -6dB · 9kHz 낮은 통과, 최대 -2.5dB → 150Hz 아래 18~34% · 2kHz 위 11~16% | 리벳 후보1 `GUN_SFX.sets.rivet.f1` |
| `gun/rivet_b_1~3.mp3` | Seed Audio 1.0 — `rivet_b`: "Four single shots from an industrial nail gun used as a movie prop weapon: a loud hollow pneumatic thunk-bang followed by a short metal ping, each separated by one second of silence. Punchy, chunky, dry close studio foley, no music, no voice, no background noise, no room tone." | 덩어리 1·3·5, 0.26초, 160Hz +5dB · 2.5kHz 위 -9dB · 7.5kHz 낮은 통과 (원본 2kHz 위 58~64% → 25~31%) | 리벳 후보2 |
| `gun/rivet_c_1~4.mp3` | Seed Audio 1.0 — `rivet_c`: "Retro 1980s action movie sound effect: a pneumatic air cannon fires a steel bolt, a fat low pop with a sharp clank, repeated four times with one second of silence between each. Dry, close, no echo, no music, no voice, no background noise, no room tone." | 덩어리 1·3·5·7, 0.34초, 45Hz 아래 깎음 (저음 43~56%) | 리벳 후보3 |
| `gun/bang_1~3.mp3` | Seed Audio 1.0 — `mg_b`: "Sound effects: six separate single gunshots from a movie prop submachine gun, each a short punchy bang with a low thump, one second of silence between each. Dry close foley, no echo, no music, no voice, no background noise, no room tone." | 단발 3개, 0.28초 | 리벳 후보4(1.12배) · 기관총 후보2(1.3배, 0.11초에서 끊음) |
| `gun/mg_shot_1~5.mp3` | Seed Audio 1.0 — `mg_a`: "Movie prop machine gun sound effect: one short burst of very fast rapid fire from a heavy rotary gatling gun, deep chunky brrrrt, about two seconds, then silence. 1980s action movie style, punchy low end, dry, no music, no voice, no background noise, no room tone." | 연사(약 80ms 간격 — 게임 0.075초와 거의 같음) 안의 한 발씩 0.13초, 끝 60% 페이드 | 기관총 후보1 · 보스 후보4(0.68배) |
| `gun/mg_loop_a.wav · mg_loop_d.wav` | Seed Audio 1.0 — `mg_a`: "Movie prop machine gun sound effect: one short burst of very fast rapid fire from a heavy rotary gatling gun, deep chunky brrrrt, about two seconds, then silence. 1980s action movie style, punchy low end, dry, no music, no voice, no background noise, no room tone." · `mg_d`: "Sound effect: a heavy machine gun fires one fast burst, loud punchy rat-tat-tat-tat with deep thumps, about one and a half seconds, then the motor whirs down. 1980s action movie, dry, no music, no voice, no background noise." | 연사 한가운데 1.1초·0.9초, 끝 0.12초를 처음에 겹친 반복(22kHz wav — mp3 앞뒤 여백이 이음매를 깸) | 기관총 후보3·4 (쏘는 동안 고리) |
| `gun/spin.wav` | Seed Audio 1.0 — `mg_c`: "Mechanical motor sound effect: an electric rotary gatling gun barrel spinning up with a rising whine, whirring at full speed for one second, then spinning down and stopping, no shots fired. Dry close foley, no music, no voice, no background noise." | 돌기만 하는 3초, 2.5kHz 위 -9dB, 반복. 게임에서 재생 속도 0.35→1→0.35배로 올리고 내림 | 총열 '위잉' `GUN_SFX.spin` |
| `gun/cannon_a_1·2 · cannon_c_1~3.mp3` | Seed Audio 1.0 — `cannon_a`: "Movie prop heavy cannon sound effects: four separate single shots of a huge heavy autocannon, each a deep booming bang with a big low punch and short tail, one second of silence between each. 1980s action movie, dry, no music, no voice, no background noise, no room tone." · `cannon_c`: "Sound effects: four separate single shots of a giant movie prop cannon, a massive deep thunderous boom with a heavy metallic clank of the breech, one second of silence between each. Dry, no music, no voice, no background noise, no room tone." | 단발 0.3·0.36초 (cannon_c는 앞 0.2초 여백을 소리 시작에 맞춰 버림, 저음 62~74%) | 보스 후보1·2 (두 발마다) |
| `gun/cannon_loop_b.wav` | Seed Audio 1.0 — `cannon_b`: "One long burst of a giant six-barrel rotary cannon firing rapidly, a thick heavy roaring brrrrrrt with deep bass thumps, about two seconds, then silence. Exaggerated 1980s action movie style, dry, no music, no voice, no background noise, no room tone." | 연사 1.6초 반복 (저음 37%) | 보스 후보3 |
| `gun/ping_1~3 · thud_1·2 · casing_1·2.mp3` | Seed Audio 1.0 — `impact_a`: "Sound effects: six separate bullet impacts, small metal bits hitting a steel plate and concrete, short ping, ricochet zing, dull thud, each separated by one second of silence. Dry close foley, no gunshot, no music, no voice, no background noise, no room tone." · `casing_a`: "Sound effects: brass shell casings falling and bouncing on a concrete floor, small tinkling metallic clinks, six separate drops with one second of silence between each. Dry close foley, no music, no voice, no background noise, no room tone." | 핑 0.3초(2.5kHz 위 -9dB), 퍽 0.25초, 탄피 0.35초(2kHz 위 99%인 것 버림) | 탄 맞음 후보1·2 |
| `elec/snap_1~5.mp3` | Seed Audio 1.0 — `zap_a`: "Sound effects: five separate short electric zaps, a high-voltage spark discharge, a sharp crackling snap with buzzing sizzle, each separated by one second of silence. Dry close foley, no music, no voice, no background noise, no room tone." | 0.12초 짧은 파직, 2.5kHz 위 -9dB · 160Hz +5dB (원본 2kHz 위 95% → 15~58%) | 전기 바닥 후보1·3 '파직'·'지직', 폭탄 후보3 |
| `elec/burst_1~4.mp3` | Seed Audio 1.0 — `zap_b`: "Sound effects for a movie: four separate loud electrical short circuit bursts, a violent crackling pop of a blown fuse box with sparks, each followed by one second of silence. Punchy, dry, no music, no voice, no background noise, no room tone." | 퓨즈 터짐 0.3초, 3kHz 위 -6dB · 160Hz +5dB | 전기 바닥 후보2, 폭탄 후보1, 주인공 감전 후보3, 철구 내려찍기 |
| `elec/zap_shock_b.mp3` | Seed Audio 1.0 — `shock_b`: "Sound effects: three separate electrocution sounds, each a loud crackling high-voltage zap that becomes a fast fluttering electric buzz for about one and a half seconds and stops, one second of silence between each. Dry, no music, no voice, no screaming, no background noise." | 첫 덩어리 0.5초 | 폭탄 후보2, 감전 후보2, 철구 후보2 |
| `elec/buzz_a·b·c.wav` | Seed Audio 1.0 — `buzz_a`: "Continuous electric crackling sound: a live high-voltage wire on a wet floor, steady buzzing hum with random sizzling crackles and small spark pops, about eight seconds, constant level. Dry, no music, no voice, no background noise." · `buzz_b`: "Continuous sound of an electric arc: a Tesla coil style low buzzing drone with crackling sparks, steady and even for about eight seconds. Dry close recording, no music, no voice, no background noise, no room tone." · `buzz_c`: "Continuous low electrical hum of a big transformer with irregular crackling sparks and sizzles, deep 60 hertz buzz, steady for about eight seconds. Dry, no music, no voice, no background noise, no room tone." | 3.5초 반복(끝 0.5초 겹침), 22kHz wav | 전기 바닥 '지지직' 고리 후보1·2·3 |
| `elec/shock_a_hit.mp3 · shock_a_loop.wav · shock_b_loop.wav` | Seed Audio 1.0 — `shock_a`: "Cartoonish 1980s B-movie sound effect of a character getting electrocuted: a huge sudden crackling zap followed by a sustained buzzing, sizzling, jittering electric sound for about two seconds, then it cuts off. Dry, no music, no voice, no background noise." · `shock_b`: "Sound effects: three separate electrocution sounds, each a loud crackling high-voltage zap that becomes a fast fluttering electric buzz for about one and a half seconds and stops, one second of silence between each. Dry, no music, no voice, no screaming, no background noise." | 감전 순간 0.6초 / 지글 2.1초·0.27초 반복 (떨림은 게임에서 초당 17번) | 주인공 감전 후보1·2 |
| `elec/flail_1·2.mp3 · flail_loop.wav` | Seed Audio 1.0 — `flail_a`: "Sound effects: four separate fast whooshes of a heavy electrified steel ball swinging through the air, each a deep swoosh with crackling electric buzz, one second of silence between each. Dry, no music, no voice, no background noise." | 전기 휘두름 1.2초(앞뒤 페이드) / 1초 반복 | 여왕 철구 후보1·2 |
| `kiai/<목소리>_*` | `kiai_elevenlabs/*` | 소리 시작 4ms 앞, 최대 -3dB | 주인공 기합 · `KIAI` |

총소리·전기 생성 원본(wav 44.1kHz)·자르기 스크립트(`cut.py`, 측정 `ana.py`)는 저장소 밖 작업 폴더에만 있음(세션이 끝나면 사라짐 — 필요하면 위 프롬프트로 다시 생성).

음악(모두 사용자 Suno, 끝의 페이드만 잘라 반복, 크기(LUFS)를 재서 `vol` 맞춤): title · intro(원곡 앞 30초, 전체는 `music_intro_full_suno.mp3`) · city · plains · desert · snow · boss_demolition · boss_cyborg · clear · bonus · hideout · factory(육포 공장 'Jerky Line', 132 BPM 70마디) · boss_butcher(도살자 'Steel Mask Butcher', 145 BPM 91마디) · nightclub(지옥 나이트클럽, 세기말 인더스트리얼 테크노·EBM 비트 위주, 137 BPM 108마디 189.2초 — 원본 `docs/audio_src/music_nightclub_suno.mp3`, 무기방 O 시험 플레이에서 나옴, 클럽 춤·조명 박자 `NIGHTCLUB.bpm`도 137로) · boss_queen(여왕전, 하드 인더스트리얼 테크노, 142.7 BPM 118마디 198.5초 — 원본 `docs/audio_src/music_boss_queen_suno.mp3`, `MUSIC.boss.queen`) — 원본 `docs/audio_src/music_factory_suno.mp3`·`music_boss_butcher_suno.mp3`, 프롬프트 `SUNO_meatfactory.md` · boss_mutant(챕터 5 뮤턴트 두목) · robotpark(챕터 5 '뮤턴트-놀이공원', 190.4초 반복) · ending_pearl(펄리수 엔딩, 2026-12-06) · boss_dragon(트리플 골든 드래곤 '파이날보스', [deco80s], 150 BPM 100마디 160.0초로 잘라 반복 — 원본 `music_boss_dragon_suno.mp3`, 2026-12-06) · cavern(챕터 6 대공동 'Dragons Lair', 어두운 레트로 오락실 FM, 147 BPM 126마디 205.37초로 잘라 반복 — 원본 `docs/audio_src/music_cavern_suno.mp3`, 프롬프트 `SUNO_cavern.md` v3, 2026-12-06) · stage1(예전 곡, fallback). 연결 `config.js` `MUSIC`.

## 3. 소리 편집 방법 (레시피)
1. **덩어리 찾기**: 10ms 크기 곡선에서 -40dB 위 구간 → 소리 하나하나.
2. **소리 시작 맞추기**: 2ms 곡선에서 최대 -6dB에 처음 닿는 지점의 3ms 앞에서 자름. 앞에 바람 소리·작은 두드림이 있으면 본 타격부터.
3. **크기**: 최대 -1.5 ~ -3dB로 맞춤(타격 -2~-3, 폭발·처치 -1.5). 끝 30~50%는 서서히 줄임.
4. **측정해서 판단**: 150Hz 아래 비중(무게), 2kHz 위 비중(날카로움·귀 아픔), 소리 시작까지 ms(싱크), 바닥 잡음 dB.
   - 저음이 약하면(15% 아래) `thump`(합성 저음 '쿵') 겹치기. 고음이 50% 넘으면 귀가 아플 수 있음 → 깎기.
5. **재생 설정** (`config.js` `FILE_SFX`): `punchIn`(터지는 곳부터) · `click`(4ms '탁') · `thump` · `pitch`(매번 높이 흔들기) · `gap`(거의 동시에 여러 번이면 하나만).
6. **반복음**: 일정한 구간을 고르고 끝 0.5초를 처음 위로 겹쳐(제곱근 곡선) 이음매를 없앰.
7. **연사(총)**: 한 발 소리를 짧게(0.1~0.3초) 잘라 게임에서 탄마다 틂(음 높이 ±6%·크기 ±15%) — 싱크가 정확. 생성한 연사 파일 안의 한 발 간격을 재서(기관총 mg_a = 약 80ms) 게임 연사 간격(0.075초)과 맞는지 확인. 연사 고리는 '쏘는 동안 틀고 탄이 0.2초 끊기면 끔'.
8. **반복음은 wav**: mp3는 앞뒤에 여백(인코더 지연)이 붙어 고리 이음매가 깨짐 → 고리는 22kHz 16비트 wav, 한 번 소리만 mp3(재생은 소리 시작 지점부터).
9. **전기 소리는 원래 고음 덩어리**(생성 원본 2kHz 위 50~97%) → 파일에서 3kHz 위 -6~-9dB, 게임 전기 길에서 4kHz 위 -3dB·9kHz 낮은 통과. 두 번 세게 깎으면 '지지직'이 '웅~'으로 뭉개짐(바닥 고리가 저음 90%가 됨) → 고리 위에 짧은 '지직'을 띄엄띄엄 겹쳐 전기 맛을 냄.
10. **휴대폰 스피커는 150Hz 아래가 거의 안 남** → 합성음은 60Hz 윙 대신 120Hz, 총은 중음(600~1000Hz) 잡음 '탕'을 꼭 넣음.
11. 속도를 바꿀 땐 `asetrate=44100*배율,aresample=44100`(높이도 같이 변함 — 빠르게 = 짧고 날카롭게, 느리게 = 굵고 무겁게).

## 4. 도구 사용법

### Kling (사용자가 직접 만듦)
- 프롬프트: **10초 한 파일에 같은 종류 4~8개 + 사이 1초 무음**, 영어, `dry close recording, no music, no voice, no reverb`.
- 필터에 걸리는 말(사람·몸·피·뼈·살·gore·kill) 대신 **폴리 방식**: 칼날 = "cleaver chopping cabbage and raw meat", 처치 = "sledgehammer smashing a watermelon and celery", 내동댕이 = "sandbag slammed onto concrete", 총 = "movie prop cannon blast".
- 기합(사람 목소리)은 Kling이 잘 못 만듦 → 힉스필드 ElevenLabs로.
- 사용자에게 파일 이름을 번호로 바꿔 올려 달라고 하면 덜 헷갈림. **같은 파일을 두 번 올리는 실수**가 있었음 → 받으면 `md5sum`으로 확인.

### 힉스필드 CLI (클라우드 세션마다 다시 설정)
1. `npm i -g @higgsfield/cli`
2. `higgsfield auth login` → 로그인 주소를 사용자에게 전달 → 사용자가 승인하면 브라우저가 `http://localhost:8765/callback?...`로 가며 실패 → 그 **주소 전체를 사용자가 붙여 주면** 컨테이너 안에서 `curl "그 주소"`로 넘김.
3. `higgsfield workspace list` → `higgsfield workspace set <id>` (작업 공간 하나뿐: Private, ultimate 플랜).
4. 스킬: `npx skills add higgsfield-ai/skills -g -a claude-code -y`.
- **그림**: `higgsfield generate create gpt_image_2_6 --prompt "..." --aspect_ratio 16:9 --resolution 2k --quality high --image 참고.png --wait --json` → 결과 `result_url`. 16비트 프롬프트 원본은 `docs/art/intro/generate.sh`. 게임 속 캐릭터를 고화질로 찍어 참고 이미지로 넣으면 같은 인물로 나옴. → `python3 tools/pixelize_intro.py 원본.png 결과.png`(384x216·48색).
- **목소리**: `higgsfield generate create elevenlabs_v4 --dialogue @파일.json --json < /dev/null` (stdin을 닫지 않으면 멈출 수 있음). 파일 = `[{"text": "[shouting] Hyah! ... [shouting] Hah!", "voice_id": "...", "voice_type": "preset"}]`. 결과는 `higgsfield generate wait <id> --json`의 **`result_url`** (다른 주소는 목소리 미리듣기 샘플이라 틀림).
  - Barrett `d603a8cd-3fe1-55e0-9245-617a2589131e` · Knox `195e386a-cb61-5c1b-a53b-0e2f0669c408` · Grady `e2a2d2e6-9ed2-59cd-82af-feaa27f8a678` · Desmond `563f728c-e249-5a85-97ab-8461e8c09da6` (`higgsfield voices list`)
  - 한 줄에 '...'로 나눠 여러 외침 → 사이 무음으로 잘림. 가끔 한 외침이 둘로 갈라지니 잘린 구간 길이로 확인.

### GitHub Pages 배포
- 작업 브랜치 `ccr-dfd63318-2julkh`에 푸시 → 1분 안팎. 확인: `curl 실제주소?x=$RANDOM | grep 새코드`.
- 드물게 GitHub 서버 오류(500)로 배포 실패·대기열 멈춤 → `gh run rerun` 또는 빈 커밋으로 다시.

## 5. 무기방 키 · 저장 키

무기방 버튼은 **개발자 모드**에서만 보임: 게임 주소 끝에 `?dev=1`(예: https://ojiking.github.io/PixelQuest/static/game/?dev=1)로 한 번 열면 그 브라우저에 기억(`pq_dev`), `?dev=0`이면 숨김.

무기방 옵션 창은 종류별로 묶음: 전투 · 조정(히트스톱·타격감·적 공격성) · 육포 공장 · 나이트클럽 · 보스 · 그래픽 · 소리. **휴대폰은 탭**(고른 탭만 2열, 마지막 탭은 `pq_lab_tab`에 기억, 바로 실행 버튼은 누르면 창이 접힘), PC는 모든 옵션을 종류별 제목 아래에 (단축키 그대로).

| 키 | 기능 | 저장 키 |
|---|---|---|
| 1~9 | 적 공격·적 수·내구도·광폭·피 웅덩이·모델·조명·그림자·브라운관 | `pq_hero_model`, `pq_crt` |
| 0 | 보스 소환(등장 소개 포함) | |
| - | 히트스톱 끔/보통/강하게 | `pq_hitstop` |
| [ | 타격음 합성 세트 예전/강화/강화2 | `pq_punchy` |
| ] | 타격감 예전/새 방식 | `pq_hitfeel2` |
| / | **타격음 녹음** 켬/끔 | `pq_rechits2` |
| F7 | **[herovis] 주인공 표시** 켬/끔 (발밑 고리·비쳐 보이기·흰금 맥박, 본 게임·무기방 기본 켬) | 저장 안 함 |
| (소리 탭 버튼) | **[herovo] 죽음 비명 · GO 외침** 번호(비명 1~7·GO 1~13)/끔/무작위 + 들어 보기, 기본 비명 5·GO 9 | `pq_vo3_death`·`pq_vo3_gogo` |
| , | **주인공 기합 목소리** 끔/Knox/Barrett/Grady/Desmond | `pq_kiai2` |
| ; | 비명 장치 켬/끔 | `pq_scream2` |
| Shift+; | 여전사 웃음 목소리 순환: 후보 1~6번 → 무작위 → 끔 (고르면 바로 한 번 들려줌). 기본 = 1번 | `pq_laugh2` |
| Shift+/ | **채찍 소리 순환** ('[whipsfx]', 소리 탭 '채찍 소리' 버튼): 예전 → 후보1 휙+딱 → 후보2 휘익딱(한 번에) → 후보3 긴 휘익딱 → 후보4 짧은 휙+딱 → 후보5 굵은 휙+딱 → 합성 채찍 (고르면 바로 한 번 들려줌). 무기방 시작 = 저장값, 없으면 후보1. 본 게임 기본 = 후보1(승인) | `pq_whip` |
| Shift+' | **채찍 소리 들어 보기** (소리 탭 버튼): 휘두름 + 0.16초 뒤 '딱' 한 번 | |
| (소리 탭 버튼) | 여전사 웃음 속도 순환: 1.0 → 1.15 → 1.3(기본) → 1.45배 | `pq_laugh_rate` |
| Shift+, | **여성 목소리** 켬/끔 ('[fvoice]', 소리 탭 버튼, 켜면 기합 한 번). 기본 = 켬(사용자 승인). 끄면 여성 적도 예전 비명(남자 녹음을 높여서) | `pq_fvoice` |
| Shift+. | **여성 목소리 들어 보기** (소리 탭 버튼): 기합 → 흡 → 비웃음 → 맞음 → 비명 → 단말마 → 추락 → 여왕 포효 → 여왕 기합 → 여왕 최후, 하나씩 차례로 | |
| Shift+1 · 2 · 3 · 4 | **총소리 후보 순환** ('[gunsfx]', 소리 탭 버튼): 리벳총 / 해골 기관총 / 보스 회전포 / 탄 맞음 — 예전 → 후보1~4 → 새 합성음 (고르면 그 종류를 바로 한 번 들려줌). 무기방 시작 = 저장값, 없으면 후보1 | `pq_gunsfx` (JSON, 종류별) |
| Shift+5 | **총소리 들어 보기**: 리벳 3연사 → 기관총(위잉 + 1.1초 연사 + 위잉 끝) → 보스 회전포 → 탄 맞음 | |
| Shift+6 · 7 · 8 · 9 | **전기 소리 후보 순환** ('[elecsfx]'): 전기 바닥(+쇠창살 예고) / 전류 폭탄 / **주인공 감전** / 여왕 철구 — 예전(소리 없음) → 후보1~3 → 새 합성음 | `pq_elecsfx` (JSON, 종류별) |
| Shift+G | **플라즈마 소리 순환** ('[plasma]', 전갈 BFG 탄): 예전(리벳총 빌림) → p1~p5, 고르면 바로 한 번. 기본 = **p5**(사용자 승인) | `pq_gunsfx` |
| Shift+0 | **전기 소리 들어 보기**: 쇠창살 틱틱 → 전기 바닥 파직·지지직·픽 → 전류 폭탄 → 주인공 감전(1.1초 경직) → 여왕 철구 휘두름·돌리기·내려찍기 | |
| . | 적 조정(깡패 공격성·방패병 가드 한도) 새 방식/예전 | `pq_aggro` |
| Shift+E | **채찍 여전사 체술** 켬/끔 ('[acro]', 나이트클럽 탭 버튼): 재주넘기·순간 돌진·공중 채찍 ↔ 예전 치고 빠지기 비교. E = 나이트클럽 적 소환 순환(마지막 = 여전사 셋 함께) | (저장 안 함) |
| G | 육포 공장 시험 플레이(구역 3개 + 보스 도살자, 쓰러지면 다시) | |
| O | **지옥 나이트클럽 시험 플레이**('사망유희'식 탑: 1층부터 층마다 러시 → 계단 철문이 열리면 한 층씩 올라감 → 꼭대기 오르간 제단 보스, 시드는 배너·`window.__clubSeed`, 쓰러지면 같은 배치로 다시, 다 깨면 무기방으로). '나이트클럽' 탭: 조명 분위기 순환(자동/파티/경보/보스) · 전기 바닥 시험(주인공 앞). 아직 전용 음악 없음(무음 — 곡이 생기면 `MUSIC`에 연결) | |
| E | **지옥 나이트클럽 적 소환 순환** ('[ncfoes]', 적 공격 자동 켬, '나이트클럽' 탭 버튼): 모히칸 → 단발 → 레게 여전사 → 전류 폭탄수 → 단발+애완돼지 둘(채찍질 → 광분 돌진) → 감전 응징(폭탄수+모히칸+레게) → 층 주인: 문지기(+관객 4) → 조련 대장 → 톱모델 → 챔피언 애완돼지 → 모히칸 쌍채찍 → 폭탄수 대장 | |
| Q | **지옥 나이트클럽 여왕 소환**(보스 탭, 등장 소개 포함 — 주인공 앞 5 m) | |
| R | **여왕 바로 격노**(체력 50% 아래로 — 없으면 앞에 세움. 적 공격은 1번으로 켬) | |
| V | 육포 공장 적 소환 순환: 인간돼지 무리 → 도살꾼 → 해체꾼 → 조련사+인간돼지 → 섞인 무리 (적 공격 자동 켬) | |
| U | 육포 공장 함정 세우기 순환: 분쇄기 해치 → 고기 압착기 → 바닥 원형 톱 (주인공 앞, 같은 종류는 하나만 — 평범한 마당·층 시험장 어디서나. 층 시험장 F엔 셋 다 이미 있음) | |
| (버튼) | 육포 공장 탭 「본 게임 챕터 3(육포 공장)부터 시작」: 챕터 1·2를 건너뛰고 본 게임 챕터 3으로 (기록은 남음) | |
| F | 층 시험장(육포 공장 회색 상자: 경사 컨베이어·바닥 컨베이어·꼬챙이 구덩이) ↔ 무기방 | |
| ' | 갱스터 도발 바로 시험 | |
| \ | 적 무리에 불붙이기 | |
| = | 보너스 스테이지 | |
| ` | 옵션 창 접기/펼치기(PC) | `pq_lab_open` |
| Shift+] | 주인공 편 너그러운 판정 켬/끔 ('[hitassist]', 예전과 비교) | |
| Shift+\ | 무적 끄기 ('[labmortal]', 실제처럼 다침, 쓰러지면 체력만 다시 채움). 본 게임에선 개발자 모드 무적 켬/끔('[godmode]', 왼쪽 아래 버튼과 같음) | `pq_god`(본 게임) |
| Y | 강철 가면 도살자 바로 격노 | |
| Shift+Q / Shift+R | 뮤턴트 두목 소환 / 바로 2차전(외골격) | |
| Home | 뮤턴트 로봇 공장(챕터 5) 시험 플레이 | |
| T / Shift+T | 로봇 공장 적 소환 순환 / 빈 전갈 로봇 | |
| Z / Shift+Z | 동료 바꾸기(펄리수 ↔ 전갈) / 전갈 해금 초기화 | |
| X / Shift+X | 인간형 펄리수 ↔ BFG 전갈 / 지금 동료 갈래의 엔딩 보기 | |
| End / Shift+End | 대공동(챕터 6) 시험장 · 안에서는 다음 장치로 / 웅덩이 감전 시험 | |
| PageDown | 황금 리자드맨 소환 순환 (다섯째 = 친위대 진형) | |
| Insert / Shift+Insert | 고철 짐승 / 졸개 무리와 같이 | |
| Delete / Shift+Delete | 트리플 골든 드래곤 / 땅부터 · 격노 | |
| PageUp | 황금 대도끼 본 게임 해금 켬/끔 (시험 뒤 끌 것) | 메타 저장 |
| M / N | 소리 전체 / 음악만 | `pixelquest_mute` / `pq_music_off` |

저장 키 이름 끝의 숫자(`2`)는 "사용자 승인으로 기본값이 바뀌어 예전 시험 값을 무시하려고 이름을 바꾼 것".

## 6. 확인 테스트 (소리·연출)
`gun_sfx.js`(총소리·전기 소리 전부, 실제 웹 주소 구조) · `elec_sfx.js`(전기만) · `rechits.js`(타격 녹음 전부) · `kiai.js` · `hero_vo.js`(죽음 비명·GO 외침) · `scream.js` · `fvoice.js`(여성 목소리) · `taunt.js` · `explode_sfx.js` · `flame_sfx.js` · `punchy_lab.js`(합성음) · `music_title.js` · `intro.js` · `boss_intro.js` · `burn_spread.js` — 그리고 늘 `full_run.js`.

### 사용자 검사용 파일 (2026-12-04 사용자 "소리는 이곳에서 검사받아라")
대화창에서 직접 들어 보고 고르게, 후보마다 게임 속 장면을 그대로 미리 렌더한 mp3(160kbps, 최대 -1dB, 앞뒤 무음 0.2초)를 저장소 밖 작업 폴더 `sound_review/`에 둠: `gun_rivet_N`·`gun_minigun_N`·`gun_cannon_N`·`gun_impact_N`·`elec_floor_N`·`elec_bomb_N`·`hero_shock_N`·`elec_flail_N` (+ `_synth` 합성, `_current` 지금 게임 소리). 렌더는 `gunsfx.js` `renderPreview(장면, 후보)`(OfflineAudioContext — 게임과 같은 코드·간격), 지금 소리는 `sfx.js` `renderSfx`.
