# 인수인계 · 이어서 개발하는 방법 (트리플 골든 드래곤)

> 현재 버전: **v0.15** (2026-11-30 기준, 마지막 정리 2026-12-06 — 아래 9-10) · 게임 제목: **트리플 골든 드래곤 / TRIPLE GOLDEN DRAGON** (구 메탈펀치 뱀돌이)
> 자세한 기능 표와 날짜별 변경 기록은 `docs/DESIGN.md`, 작업 규칙과 사용자 취향은 `CLAUDE.md`.

## 0. 새 세션이 가장 먼저 할 일 (5분)
1. `CLAUDE.md` → 이 문서(특히 맨 아래 9-10 최근 정리) → `docs/DESIGN.md`('3. 세계관', '4. 현재 내용' 표, '9. 변경 기록'의 최근 항목) 순서로 읽는다.
2. 이름이 바뀐 것을 기억한다 — 코드 주석·변수에는 예전 이름이 남아 있음:
   | 화면 글자 (지금) | 코드·옛 문서 |
   |---|---|
   | 골든 드래곤 (주인공) | 뱀돌이, `player`, `hero_model.js` |
   | 펄리수 (동료 로봇) | 볼트, `bot`, `companion.js` |
   | 골드 (돈) | 부품, `scrap`, ⚙ |
3. 테스트가 통과하는지 확인: `cd tools/tests && NODE_PATH=$(npm root -g) node full_run.js` → 마지막 줄 `ERRORS: none`.
4. 사용자에게는 **한국어로**, 바꾼 것을 짧게 보고하고 스크린샷을 보낸다. 커밋 메시지는 영어.

## 0-0. 먼저 읽을 것
- 소리·그림 작업의 취향·결정·만드는 법·파일 출처·키 목록은 **`docs/SOUND_AND_ART.md`**. 업로드 원본 녹음은 `docs/audio_src/`에 보관.

## 0-1. 타격감 개선 (2026-11-30, 본 게임 적용 완료)
- 사용자 승인으로 본 게임 기본값이 됨. 무기방에서 예전 것과 비교 가능.
  - 타격감 새 방식(`config.js` `HITFEEL`, `]` 키, 저장 키 `pq_hitfeel2` — 없으면 새 방식): 맞은 적 떨림·방향 있는 화면 밀림·콤보 강약. 측정 `tools/tests/hitfeel.js`.
  - 강화2 타격음(`sfx.js` `SOUNDS3`, `config.js` `SFX3`, `[` 키 = 예전 → 강화 → 강화2, 저장 키 `pq_punchy` '0'만 예전): 마무리-잽 +13dB, 휴대폰 대응 배음. 측정 `tools/tests/sfx_measure.js`, 보고 `docs/sfx_v3_report.md`.
- 다음: 사용자 체감 피드백으로 수치 조정(흔들림 세기 `HITFEEL.kick*`, 잽 소리 `SFX3.light` 등). 2차 후보: 마무리 카메라 당김, 세기별 타격 불꽃, 찌그러짐 반응, 휴대폰 진동.

## 0-2. 불 패닉·번짐 (2026-11-30)
- 화염 스프레이 불 → 적 패닉·번짐. 수치 `config.js` `BURN`, 로직 `game.js` `ignite`/`updateFire`, 패닉 동작·자세 `actor.js` 'panic', 무기방 `\` 키, 테스트 `burn_spread.js`. 사용자 체감 피드백 대기(번짐 세기, 패닉 시간, 피해 상한 30%).
- 비명 장치(B급 호러 톤 확정)와 연결 예정: 불붙은 적 비명 자리.

## 0-3. 인트로 컷신 (2026-11-30)
- PRESS START → 5컷 인트로(페이지를 연 뒤 첫 판만, 아무 키로 건너뜀) → 게임. `js/intro.js`, `config.js` `INTRO`, 그림 `img/intro/`, 프롬프트·원본 `docs/art/intro/`. 자동 테스트는 인트로를 건너뜀(`navigator.webdriver`) — 인트로 확인은 `intro.js`.
- 힉스필드 CLI: 클라우드 세션마다 `npm i -g @higgsfield/cli` + `higgsfield auth login`(브라우저 리디렉트 주소를 사용자가 붙여 주면 컨테이너 안에서 curl로 넘김) + `higgsfield workspace set`. 2026-11-30 세션에서 이 방식으로 연결함.

## 0-4. 비명 장치·갱스터 도발·폭발 녹음 (2026-12-01, 사용자 확인: '다 괜찮게 작동')
- 본 게임 기본 켬(저장 키 `pq_scream2`, 무기방 ; 키로 끔·켬). 재료는 사용자 제공 비명 4개(`audio/sfx/scream/`) — 상황별 묶음 `SCREAM.pools`. 더 받으면 묶음에 추가.
- 도발: 비웃음 3개(`audio/sfx/taunt/`), `config.js` `TAUNT`. 폭발: 녹음 2개(`audio/sfx/blast/`, 1.2배 빠르게), `config.js` `FILE_SFX`. 사용자가 녹음을 주면 '잘라서 써먹기' 방식: 소리 시작에 맞춰 자르기 → 크기 맞추기 → 상황별로 연결 → 테스트. 수치 `config.js` `SCREAM`, 테스트 `scream.js`.

## 0-5. 타격음 녹음 교체 (2026-12-01 본 게임 적용 완료)
- 합성 타격음이 마음에 안 든다는 의견 → 사용자가 Kling으로 만든 녹음으로 교체 중. 프롬프트 6종은 이 대화에서 제공(칼날·처치는 필터 때문에 '양배추·수박·생고기를 칼·망치로' 폴리 방식으로).
- 받은 것: 1 가벼운 주먹(`audio/sfx/punch/light_*`) · 2 묵직한 주먹(`punch/heavy_*`) · 3 둔기(`blunt/*`) · 4 칼날(`blade/*`) · 5 처치(`kill/*`) · 6 내동댕이(`slam/*`) — 6종 모두 들어감. 추가: 화염 스프레이 반복음(`flame/flame_loop`) · 샷건 발사(`shotgun/blast_*`)·장전(`shotgun/pump_*`). 모두 / 키 스위치를 따름. 본 게임 기본 = 녹음(저장 키 `pq_rechits2`).
- 편집 방식: 타격마다 '퍽' 터지는 지점을 찾아 바로 앞에서 자르고(앞의 바람 소리·작은 두드림은 버림), 최대 -2~-3dB, 끝 절반 줄임. 재생 때 터지는 지점부터(`punchIn`) + 4ms '탁'(`click`) → 재생 시작 2ms 만에 절반 크기. 저음이 약하면 `thump`.
- 무기방·본 게임 모두 녹음이 기본, / 키로 합성음과 비교(끄면 저장). 확인 `rechits.js`. 주인공 기합: 힉스필드 ElevenLabs v4 'Barrett' 목소리로 확정(본 게임 기본). 공격 '얍'·마무리 '하앗'·점프 '흡'·번쩍 들기 힘쓰는 소리·맞는 소리·광폭 포효·대쉬 공격 'Gold Rush!!!'. 더 뽑을 땐 `higgsfield generate create elevenlabs_v4 --dialogue @파일.json`(text + voice_id d603a8cd-3fe1-55e0-9245-617a2589131e + voice_type preset, '[shouting] ...' 태그), 결과는 `result_url`.
- 사용자는 블루투스 이어폰 사용(0.15~0.25초 지연) — 타이밍 판단은 폰 스피커·유선으로. 당분간 '소리 느낌'(질감·무게) 위주로 진행하기로 함.

## 0-6. 연출 추가 (2026-12-01, 사용자 확인 '좋다')
- 골드러쉬: 주인공 대쉬 공격 = 'Gold Rush!!!' 외침(Barrett) + 금빛 잔상 4개·금가루 (`config.js` `GOLD_RUSH`).
- 승리 결과 화면 바탕 도트 일러스트 `img/clear_bg.png`(시체 더미 위 보물상자 금화, 결과 창은 왼쪽).
- 보스 등장 소개: 보스가 나타나는 순간 멈춤 + 잔혹한 도트 일러스트 `img/boss/*.png` + 큰 이름(Black Han Sans 부분 글꼴 `fonts/`, 보스 추가 시 글자 다시 받기) (`config.js` `BOSS_INTRO`, `main.js` `showBossIntro`, 테스트 `boss_intro.js`).
- 보너스 스테이지 캐딜락 앞 회전 톱날 2개(적을 갈아버림, 피범벅, '위잉-콰직', 달리는 동안 윙윙) — `config.js` `BONUS_ROAD.saw`. 전기톱 녹음(도는·갈리는 반복음 + 재생 속도로 '부릉').
- 사용자 평가(2026-12-01): '현재 상태에 매우 만족'.
- 일러스트 만드는 법: 힉스필드 `gpt_image_2_6`(16:9, 2k, high) + 참고 이미지(게임 속 모습을 고화질로 찍기) + 인트로와 같은 16비트 프롬프트(`docs/art/intro/generate.sh`) → `python3 tools/pixelize_intro.py 원본 결과`(384x216·48색).

## 1. 폴더 구성
| 경로 | 내용 |
|---|---|
| `static/game/` | **게임 본체** — `index.html`, `style.css`, `js/*.js` |
| `static/game/img/` | 타이틀 그림: `title_bg.png`(도트 배경), `title_hero.png`(맨 앞 인물), `title_logo.png`(로고 240×164) — 2026-12-12부터 사용자가 직접 다듬은 도트, 예전 그림은 `docs/art/title/*_v4.png`, `title_logo.webp`(영어 로고) |
| `static/game/audio/` | 소리 파일: `bgm/`(배경 음악 — `title.mp3`, `stage1.mp3`), `sfx/`(힉스필드로 만든 효과음 28개 — **사용자 반려, 게임에서 꺼져 있음**). 규칙은 `audio/README.md` |
| `docs/DESIGN.md` | 살아 있는 기획서 (시스템 표, 세계관, 백로그, 열린 질문, 변경 기록) |
| `docs/ART_DIRECTION.md` | 아트 기준 (흙빛 팔레트, 폐허 뉴욕, 목표 화면) |
| `docs/art/` | 목표 화면 `target_ingame.webp`, 주인공 시트, 참고 이미지 `ref/`, 로고·타이틀 시안 `logo/` |
| `tools/tests/` | Playwright 자동 테스트 40여 개 (`tools/tests/README.md`) |
| `index.html` (저장소 루트) | GitHub Pages 시작 페이지 → `static/game/`으로 이동 |

## 2. 실행
- **웹(가장 쉬움)**: https://ojiking.github.io/PixelQuest/ — 브랜치 `ccr-dfd63318-2julkh`에 푸시하면 1분 안팎에 반영 (캐시 최대 10분, 안 바뀌면 새로고침).
- **내 PC**: `start-game.bat` 더블클릭 → http://localhost:8000 (ES 모듈이라 index.html 더블클릭은 안 됨). 직접: `cd static/game && python -m http.server 8000`.
- 외부 라이브러리 없음. 자체 WebGL2 렌더러(`js/gl.js`). 그래픽카드 없는 환경(테스트 브라우저 포함)은 자동으로 가벼운 화면.

## 3. 이어서 개발하는 방법
### claude.ai/code (클라우드) — 지금까지 쓰던 방식
- 저장소 `ojiking/pixelquest`, 브랜치 **`ccr-dfd63318-2julkh`** 로 새 세션 시작 (모든 작업이 이 브랜치에 있음).
- 이 클라우드 환경에는 Playwright·Chromium이 전역 설치돼 있음 → 테스트는 `NODE_PATH=$(npm root -g) node X.js`.
- 힉스필드(Higgsfield) 연결이 있으면 콘셉트 아트·로고를 만들 수 있음 (지금까지 GPT Image 2.6 사용). 만든 그림은 `docs/art/`에 webp로 저장하고 커밋.

### 내 PC에서 Claude Code
1. Node.js 18+ → `npm install -g @anthropic-ai/claude-code` (또는 Claude 데스크톱 앱)
2. 저장소를 받아 브랜치 체크아웃:
   ```
   git clone https://github.com/ojiking/pixelquest.git
   cd pixelquest
   git checkout ccr-dfd63318-2julkh
   ```
3. `claude` 실행 → 아래 4장의 첫 메시지
4. 테스트: `cd tools\tests && npm install && npx playwright install chromium && node full_run.js`

## 4. 새 세션 첫 메시지 예시
```
CLAUDE.md, docs/HANDOFF.md, docs/DESIGN.md를 읽고 프로젝트를 파악해줘.
웹 프로토타입으로 기획을 검증하며 만들어 왔고, 같은 방식으로 이어서 개발하고 싶어.
설명은 한국어로. 먼저 tools/tests/full_run.js가 통과하는지 확인해줘.
```

## 5. 일하는 순환 (사용자와 합의된 방식)
1. 사용자가 웹 버전을 직접 해 보고 피드백(가끔 스크린샷) → 2. 바로 구현 → 3. 테스트(`full_run.js` + 관련 테스트) → 4. **고품질 스크린샷을 직접 보고 확인** (`window.__forceHQ = true`) → 5. `docs/DESIGN.md` 표·변경 기록 갱신 → 6. 커밋·푸시 → 7. 한국어로 짧게 보고 + 스크린샷.
- 전투 시스템을 바꾸면 **무기방**(타이틀의 🔧 무기방, 개발자 실험실)에서도 똑같이 되게 하고, 필요하면 무기방 옵션 버튼을 추가.
- 큰 작업은 계획을 먼저 말해 달라고 할 때가 있음 (예: 타격감 개편).
- 사용자는 기획자 — 게임 감각·연출 피드백이 구체적임. 그대로 반영하되, 오해하면 바로 되돌림 (예: "차가 작다" → 처음에 반대로 줄였다가 키움).

## 6. 지금 게임 상태 (v0.15)
> 2026-11-30 기준 요약. 그 뒤 챕터 3~6(육포 공장·지옥 나이트클럽·뮤턴트 로봇 공장·대공동 + 트리플 골든 드래곤)과 엔딩이 들어옴 — 9-3 이후 절과 `DESIGN.md` 4장 표를 볼 것.
- **흐름**: 타이틀(픽셀 로고 + 폐허 뉴욕 도트 그림 + 브라운관 효과 + 타이틀 음악) → 챕터(스테이지 2 + 보스) → 스테이지마다 **STAGE CLEAR!! / BOSS DOWN!! 결과 화면**(종류별 처치 수 파바박, 번 골드 강조) → 특성 고르기 / 챕터 결과 → 아지트 → **챕터 2 시작 때 보너스 스테이지 '캐딜락 돌진'** → 다음 챕터. 쓰러지면 처음부터(골드는 남음).
- **아지트**: 무너진 벽돌 정비소(전등 빛 웅덩이, 셔터 밖 폐허 풍경). 버튼 5개 — 주인공 단련 / 펄리수 업그레이드 / 난이도 선택 / 지역 해금(셔터 문) / 전리품 진열대.
- **전투**: 연타 콤보, 대쉬·숄더 태클, 날아차기·내려찍기(해금), **번쩍 들기**(L: 적을 머리 위로 → J 내동댕이 / L 던지기 / 든 채 점프 후 J 점프 내동댕이), 무기 17종, 잘린 부위를 무기로, 드럼통·오토바이 던지기, 폭발하는 차, 허리 높이로 솟는 가시 함정(시체를 갈아버림), 피칠갑 광폭화.
- **적**: 일반 8종(골목 깡패·돌격 헬멧·벽돌 배달부·철거 덩치·폭죽 꼬마·맨홀 방패병·그림자 닌자·폭주족) + 보스 2종(철거반장 굴삭·사이보그 폭주왕 쇠톱). 깡패는 잘린 머리를 주워 휘두름(시체 활용을 유저에게 가르침).
- **고어**: 무기로 처치하면 맞은 순간 부서짐, 머리 없는 몸이 비틀거림, 보스는 슬로 모션으로 산산조각, 표면에 칠해지는 핏자국, 물웅덩이(캐릭터가 비침), 고어 보너스(작은 노란 글씨 + 골드).
- **소리**: 효과음은 WebAudio 합성(`sfx.js`). 타격음은 2026-11-30부터 '강화2'(`SOUNDS3`, 아래 0-1) 기본, 그 전엔 여러 겹 '강화 타격음'(`SOUNDS2`: 고음 '탁' + 몸통 '퍽' + 저음 '쿵' + 뼈 '딱'/칼 '샥', 처치·내동댕이 전용, 살짝 일그러뜨리는 hitBus)이 기본 — 사용자 '전보다 낫다'(2026-11-30). 무기방 [ 키로 예전 소리와 비교. 음악은 타이틀·스테이지 1만 있음(`music.js`, `config.js` `MUSIC`). M 키 = 소리 전체 켜기/끄기, N 키·타이틀 ♪ 버튼 = 음악만.
- **모바일**: 휴대폰에서만 터치 UI. 실기기에서 고품질 그래픽 잘 돌아감(사용자 확인).

## 7. 세계관 메모 (사용자 확정, 2026-11-29)
- **펄리수는 살아생전 골든 드래곤의 여동생**이었고, 뇌만 남아 로봇 몸에 들어갔다.
- **펄리수의 외모를 다시 여성스럽게(사람답게) 되돌려 가는 것이 이 게임의 장기 콘텐츠.** 업그레이드·해금이 쌓일수록 몸이 원래 모습(빨간 재킷의 여동생)에 가까워지는 방향.
- 타이틀 화면에서 주인공 뒤에 몸이 가려진 채 옆모습만 보이는 **빨간 재킷의 여성 = 살아 있던 시절의 펄리수** (복선, 너무 잘 보이지 않게).
- 보너스 스테이지 끝의 폭주족 추격(`bonus.js` `BikerChase`)은 **나중에 다른 캐릭터와의 쉬운 보스전으로 바꿀 자리**.
- 엔딩은 2026-12-06 정함 — 챕터 6 트리플 골든 드래곤 뒤 동료(펄리수 / 전갈 로봇)에 따라 두 갈래, 판은 이어짐 (아래 9-10).

## 8. 다음에 할 일 (후보, 사용자와 정할 것)
0. **[planfirst] 개선안은 기획부터 (2026-12-07)** — `docs/plans/README.md` 순서(기획 → 사용자 검토 → 무기방 시제품 → 본 게임). 첫 기획서 `docs/plans/throw_zones.md`(적을 함정에 던져 넣는 구역) — 사용자 검토 대기.
0. **[fullscreen] 휴대폰 전체 화면 (2026-12-07)** — `js/fullscreen.js` + `manifest.webmanifest`. 안드로이드 첫 터치 = 전체 화면, 아이폰 = 홈 화면에 추가만 가능. 실제 기기 확인은 사용자 몫(헤드리스 크롬으로만 시험).
0. **[uipulp] UI 개편 B '느와르 펄프' (2026-12-07)** — 공용 바탕 `ui.css`(글꼴·색 토큰·부품) + 화면별 `ui_hud.css`·`ui_menus.css`·`ui_hub.css`·`ui_mobile.css`. 새 창·버튼은 `--pp-*` 토큰과 `.pp-plate`/`.pp-row`/`.pp-tag`로. 바꾼 뒤엔 `tools/tests/ui_shots.js`로 5개 크기를 찍어 확인(밖·작은 글씨·겹침 0). 남은 후보: 휴대폰 버튼 위치·크기 사용자 설정(데드 셀 방식), 무기방 옵션 창(`#labui`)은 예전 모양(개발자 전용). 휴대폰 무기방 옵션은 많은 탭에서 창 안 스크롤(예전엔 '나가기'가 화면 밖 — 고침).
1. **타격감 계속 다듬기** — 사용자가 가장 중요하게 여김. 지금 기본은 사용자 녹음 타격음(`recHit()`, 0-5) + 강화2 합성(`SOUNDS3`) + `HITFEEL` 히트스톱·떨림 + 너그러운 판정(`HIT_ASSIST`, 12-06). 소리·히트스톱·화면 흔들림·피 연출을 함께 보며 사용자 피드백으로 다듬음.
2. **효과음** — 생성 효과음(Mirelo)은 반려, 이후 사용자 Kling 녹음·Seed Audio 생성 후보를 무기방에서 비교해 승인받는 방식으로 정착(총·전기·채찍·여성 목소리·플라즈마 — `docs/SOUND_AND_ART.md`). 새 소리도 같은 방식으로.
3. **음악** — 타이틀·인트로·지역 4곡·챕터 1·2 보스 2곡·결과·보너스·아지트·육포 공장·도살자·나이트클럽·여왕·로봇 공장·뮤턴트 두목·펄리수 엔딩(`ending_pearl`)·대공동(`cavern`, 12-06 [cvmusic])이 있음(모두 사용자 Suno). 용 보스(`boss_dragon`, 12-06 [dragonmusic])도 들어옴. **아직 없는 곡: 전갈 엔딩(지금 타이틀 곡) — 사용자 Suno 이달 한도가 다 차 당분간 새 곡 없음(12-06).** 연결은 `config.js` `MUSIC` — 파일을 `audio/bgm/`에 넣고 `MUSIC.tracks` + `MUSIC.biome`/`MUSIC.boss`에 이름만 추가. Suno 프롬프트는 `anthropic-skills:suno-music-prompting` 스킬 — **새 곡은 사용자가 좋아한 80년대 후반 데이터 이스트풍 스타일([deco80s], `docs/SOUND_AND_ART.md`의 Style 핵심 문장)에서 출발**. 용 보스 곡은 v4 프롬프트로 만들어 연결됨([dragonmusic]).
4. **펄리수 외형 되돌리기** — 펄리수 엔딩 뒤 **인간형 펄리수**(타이틀의 눈물 흘리는 여성 모습)로 한 단계 이뤄짐(2026-12-06 [ending][pearllook]). 엔딩 전 업그레이드 단계마다 로봇 몸이 조금씩 사람 모습으로 바뀌는 중간 단계는 아직 없음 — 할지 사용자와 정할 것.
5. **광기 액션 남은 것** (`DESIGN.md` '광기 액션 아이디어', 사용자 승인됨): 처형기, 인간 무기(자이언트 스윙), 환경 처형, 볼링 콤보, 무기 마지막 일격, 마지막 적 슬로 모션.
6. 콘텐츠 확장 — 챕터 1~6과 엔딩은 생김(2026-12-06). 챕터 7 이후는 지금 챕터 1·2 지역 무작위 반복 → 엔딩 뒤 이어지는 판에 무엇을 줄지(새 지역·난이도 단계별 새 요소) 사용자와 정할 것. 나이트클럽 숨은 '관객 죽인 수'(`meta.stats.innocents`)로 무엇을 할지는 **보류**(12-06 사용자 "일단은 보류해두자"). 대신 **엔드 콘텐츠로 진엔딩용 히든 보스** 아이디어(사용자 "있어도 재미있겠네", `DESIGN.md` 7장) — 조건·보스는 사용자와 정할 것.
7. **챕터 1·2 스테이지 리파인 (2026-12-05 사용자 예고)** — "앞서 챕터1,2 가 사실상 4개의 스테이지테마로 구성되어 있는데, 이 스테이들도 나중에 한번 리파인 할거야". 챕터 1·2의 바이옴 네 곳(폐허 뉴욕 도심·초원·공업지대·항구, `nyc.js`·`biomes.js`·`level.js`)이 대상. 같은 날 "z 축 변화의 약함… 전체 스테이지에 대해 한번 리파인을 할수도" 라고도 함 → 챕터 5 지하(`robotpark_levels.js`)·챕터 6 길 연출 장치(엘리베이터·오르막·뛰어내리기·물웅덩이·미끄럼)를 가져다 높낮이와 연출을 다채롭게 하는 방향이 유력. 시기는 사용자가 정함. 계획안: claude.ai 문서 "챕터 1·2 스테이지 리파인 계획안" (https://claude.ai/artifact/RLWhj2YuiLneRZh9NjJGyi) — 테마마다 고정 높낮이 장면 3개(지하철 승강장·건물 관통·꺼진 도로 / 언덕·개울·교각 / 크레인 컨테이너·모래 미끄럼·승강기 / 얼음·배 갑판·컨테이너 산), 챕터 6 장치 재사용. **사용자 결정(12-05): "뉴욕거리는 첫 스테이지로 자주 나오기는 하는데 사실 초보자에게 적합한 스테이지가 아니다. 폭발하는 차량이 잔뜩 나오기때문이다. 뉴욕보다 얼어붙은 항구나, 폐허 초원이 챕터1 용으로 적합하다"** → 챕터 1 바이옴은 항구·초원, 뉴욕 거리·공업지대는 챕터 2 (적용됨 [chbiome]: `config.js` `CHAPTER_BIOMES`). 리파인도 초원·항구부터. **지역 특색 참고(12-05 사용자, 다른 게임 스크린샷): "환경이 얼마나 다르고 지역마다 특색이 강한지 참고해봐"** → `docs/art/ref/regions/README.md` — 바이옴마다 바닥 재질·빛 색·키 실루엣 하나씩을 확실히 다르게, 길 옆을 단·턱·잔해로 채움 (색은 우리 저채도 규칙 유지).
8. **친위대 진형·고철 짐승·용 체감 다듬기** — 사용자 플레이 피드백 대기 (9-10 남은 일).
9. **[chcuts] 챕터 시작 컷신 — 완료 (12-07)**: 사용자 줄거리 그대로 챕터 2~6 시작 컷신(`config.js` `CHAPTER_CUTS`, `ending.js` `playCuts`, main.js `chapterCuts` — 아지트 → 다음 챕터·깬 챕터 고르기, 개발자 챕터 선택은 안 나옴). 그림 `static/game/img/chapters/` (`docs/art/chapters/generate.sh`). 자동 테스트는 `window.__chapterCuts`를 켠 것만 컷신을 봄(`full_run.js`·`chapter_cuts.js`). 줄거리·대사는 사용자가 씀 — 고치거나 늘릴 땐 사용자 글을 받아서.
10. 그때그때 사용자가 플레이하며 주는 피드백 처리가 항상 우선.

## 9. 알려진 문제 · 주의할 점
- **효과음**: 힉스필드 Mirelo로 만든 효과음(`audio/sfx/`)은 사용자가 반려함(싱크가 안 맞음·노이즈 범벅·기합이 비명 같음, 2026-11-30). 원인: 생성 소리는 앞이 서서히 커져 타격 순간과 어긋나고, 작게 나온 소리를 최대 23dB까지 키우며 잡음도 커짐. 게임에서는 꺼져 있고 무기방 버튼도 뺌(코드·파일만 남음, 저장 키 `pq_sfx_samples2`).
- **소리는 Claude가 들을 수 없음**: 크기·길이·재생 여부만 잴 수 있음. 새 소리는 반드시 무기방에서 사용자가 직접 싸우며 비교하게 하고(목록에서 하나씩 듣기는 '감이 안 온다'고 함), 사용자가 승인하기 전에는 본 게임 기본값으로 켜지 말 것.
- **음악 재생**: 브라우저는 첫 입력 전 소리를 막음. `music.js`는 막히면 다음 입력(손을 뗄 때·클릭·키)마다 다시 시도 — `wanted`(다시 틀 곡)를 `stopMusic` 뒤에 기록해야 함(순서가 바뀌어 타이틀 곡이 안 나오던 버그, 2026-11-30 수정). `music_title.js`는 실제 브라우저와 같은 자동재생 차단 조건으로 확인함.
- **그림·소리 경로**: CSS의 `url()`은 `style.css` 기준(`img/...`), JS·HTML은 `index.html` 기준. 예전에 `../img/`로 적어 GitHub 웹에서만 그림이 안 나온 적 있음 → 타이틀·음악은 실제 웹 주소 구조로 여는 `title_screen.js`·`music_title.js`로 확인할 것. 다른 테스트들의 가상 주소(game.test)는 경로 실수를 못 잡음.
- **브라우저 캐시**: GitHub Pages는 최대 10분 캐시. 사용자가 "안 바뀌었다"고 하면 먼저 새로고침 안내 + 실제 웹을 직접 열어 확인(`curl`/Playwright).
- **테스트 타이밍**: 소프트웨어 렌더라 느림 → 기다림은 실제 시간이 아니라 **게임 시간**(`window.__game.time`) 기준으로. 결과 화면 애니메이션은 실제 시간 기준이라 넉넉히 기다릴 것.
- **결과 화면(tally)**: 스테이지 클리어 뒤 Enter 두 번(숫자 다 보이기 → 계속) 필요. 새 테스트를 짤 때 잊지 말 것 (`full_run.js`의 `passTally` 참고).
- 보너스 스테이지가 주인공·펄리수에 붙이는 좌석 자세(`seated`, `spin`)는 `loadStage`와 보너스 종료 때 풀림 — 비슷한 임시 상태를 추가하면 같이 풀어 줄 것.
- 샷건 드는 자세·사격 폼이 아직 어색함(사용자 피드백, `actor.js` `gunHold`, 'shoot').
- 사이보그·폭주족이 오토바이 좌석 위에 살짝 떠 있음 (예전부터).
- 원인 미확정: 적이 없는데 구역이 25초간 안 풀린 적 1회(강제 해제로 진행됨).

## 9-1. 테스트 결과 (2026-11-30, 세션 끝 — 가장 최근 결과는 9-10)
주요 테스트 19개 모두 통과: full_run · bonus_road · title_screen · music_title · punchy_lab · grab_hint · spike_trap · hideout · unlocks_difficulty · weapon_lab · lab_mobile · softlock · pits · cars_biker · kill_break · headless · head_pickup · boss_death · boss_idle.
- `kill_break.js`가 가끔 실패하던 것은 게임 오류가 아니라 테스트 문제였음: 무기에 맞은 순간 머리가 날아가면 '머리 없는 몸'이 먼저 비틀거리는데(정상) 이를 실패로 셌음 → 고침(2번 연속 통과 확인).

## 9-2. QA (2026-12-01)
- 전체 테스트 51개(소리 측정·성능 제외): 44개 바로 통과, boss_intro·taunt·burn_spread·berserk는 동시에 3줄로 돌릴 때만 시간 초과 → 하나씩 돌리면 통과. `bot.js`는 단독 테스트가 아니라 `play.js`가 브라우저에 넣는 보조 스크립트(단독 실행 오류는 정상).
- 봇 플레이(`play.js` 2판, `tools/qa_bot.js` 연타 봇): 게임 오류 0, 구역 막힘 0. 1판 = 챕터1 스테이지2 첫 구역에서 철거 덩치에게 쓰러짐(1:39, 28처치), 2판 = 스테이지1 3구역에서 폭발로 쓰러짐.
- 주인공이 받은 피해 출처: 함정·불 등 90 · 덩치 내려찍기 63 · 폭발 52 · 벽돌 12 · 덩치 주먹 7 · **깡패 0**. 연타만 하는 봇은 스테이지 1에서 피해 0 → 초반 일반 적이 위협이 안 됨, 위험은 환경과 덩치에게 몰림.
- 연타 봇 쓴 기술: 잽·크로스·킥만(대쉬·잡기·무기 0) → 버튼 하나로 진행 가능, 다양한 기술을 쓸 이유가 약함.
- **후속 조치(같은 날)**: 깡패 공격성 올림(`AGGRO`) + 방패병 가드 한도(`SHIELD_GUARD`), 무기방 . 키로 예전과 비교. 사용자 플레이 확인 대기.
- 테스트 환경은 그래픽카드가 없어 게임 시간이 실제의 약 30% 속도 → 긴 봇 플레이는 챕터 1 안에서 끝남.

## 9-3. 육포 공장(챕터 3) 진행 상황 (2026-12-01)
- 무기방 G = 시험 플레이(파트 무작위 조립, 배너·콘솔·`window.__factorySeed`에 시드, 죽으면 같은 시드로 재시작) · F = 고정 배치 층 시험장.
- 레이아웃 v2: 뒤 벽 없이 낮은 난간 → 그 너머 원경(`factory_vista.js`, 테마 breeding·slaughter·conveyors·lowerHall·corpsepit, 수치 `FACTORY_VISTA`). 파트 데이터 `FACTORY_PARTS`/`FACTORY_ASSEMBLY`, 조립 `assembleFactory(seed)`, 고정 배치 `factoryFixedLayout()`.
- **긴 스테이지 (2026-12-02, 사용자 '너무 짧다')**: 무작위 조립(G) 220~280 m(피날레가 52 m로 늘어 지금은 246~306 m)·전투 4~6개 + 보스, 전투 사이 쉬어 가는 파트, 경사로 3번 이상·내리막 1번 이상(1F↔2F 오르내림), 난이도 단계 `FACTORY_WAVES`(뒤로 갈수록 3웨이브·조련사·해체꾼), 건조대는 전투 두 개에 하나. 새 전투 파트: 우리 줄 광장 `penRow1F`(우리 4개가 차례로 터짐) · 역회전 컨베이어 `revBelt`(`factory.js` `BeltReverser`, 길 전체 벨트가 경광등 뒤 방향 반대로) · 도축 라인 `hookLine`(`factory_props.js` `HookLine`, 길을 가로질러 흘러가는 고깃덩이가 밀쳐 넘어뜨림) — 둘 다 `stage.traps`에 들어가 돌아감. 규칙 검사 `tools/tests/factory_assembly.js`(node만, 시드 2000개), 새 파트 `factory_newparts.js`. 고정 배치(F)는 v2 그대로.
- 탈출 우리(`FACTORY_CAGE`): 웨이브 때 인간돼지가 우리 문을 부수고 나옴 + 다가가면 터지는 매복 우리.
- 마지막(2026-12-02 재구성, 파트 52 m): 바닥 붕괴(`FACTORY_FINALE`, `game.updateCollapse`) → -5·-14·-24에서 걸리며 덜컹 → y -36 **갱도 바닥**(0~10 m, 잠금 없음) → 찢어진 벽 구멍 → **통로**(10~22 m, 꼬챙이 구덩이 14~16 + 매복 우리 19) → 부서진 문 → **시체 방**(22~52 m) 한가운데(37 m, 트리거 36)에서 강철 가면 도살자 보스 구역이 잠김(잠긴 화면 = 방 안만). 방: 뒤 깊은 시체 산·매달린 시체 줄(`factory_vista.js` corpsepit → `corpseRoom`, `FACTORY_VISTA.room`), 시체 더미·턱·왕좌·도마(`factory_props.js` ⑤), 한가운데 피범벅(`factory_floor.js`). 격노 인간돼지는 방 뒤 시체 더미에서. 테스트 `factory_finale.js`. 공유 파일 수정은 `// [finale]` 표시.
- 함정 규칙(화면마다 함정 1개 이상)과 맞추려면: 통로엔 꼬챙이 구덩이가 있음, 갱도 바닥 화면은 구덩이 왼쪽 끝이 겨우 보임 — 함정 장치를 더 넣으려면 `FACTORY_PARTS.finale`에 데이터로(pits·ambush처럼 파트 안 x) 넣고 `fin.pass` 뒤는 착지 뒤 바닥 높이(`fin.floorY`)로 만들 것(만들 때는 아직 착지 전이라 `elev`가 벽 높이를 돌려줌 — `factory.js` `pitTop` 참고).
- 알려진 한계: 고정 카메라라 2층 앞쪽 아래 홀(z>6)은 화면 밖, 먼 곳(z<-30)은 안개에 묻힘. 21:9처럼 아주 넓은 화면에서는 잠긴 화면 끝에 방 입구 문틀이 살짝 보일 수 있음(방 30 m 기준 16:9 여유 약 1.5 m).
- 도살자 전용 AI(2026-12-02): `boss_butcher.js` — 쌍칼 내려찍기·회전 베기·끌며 찌르기·가위 자르기·시체 던지기 + 50% 격노(인간돼지 호출). 수치 `config.js` `BUTCHER`, 무기방 0 키(보스 순환)·Y 키(바로 격노), 테스트 `butcher_boss.js`. 도살자는 아직 등장 소개 그림(`BOSS_INTRO`)·전용 보스 곡이 없음(철거반장 곡으로 나옴, 소개 화면 생략).
- 적 개성 공격(2026-12-01, `factory_foes.js`, 수치 `FACTORY_FOES`): 인간돼지 매달리기(J 연타·L 뜯어내기·펄리수)·무리 시차·광분 / 도살꾼 4연속 난도질·도약 내려찍기 / 해체꾼 갈고리 끌어오기·식칼 던지기(새 무기 '식칼') / 조련사 긴 사슬 휩쓸기·호루라기·낚아채기. 무기방 V 키 = 공장 적 소환 순환, 테스트 `factory_enemies.js`. 사용자 체감 피드백 대기(매달림 연타 수, 난도질 피해, 갈고리 빈도).
- **인간돼지 떼 + 화면마다 함정 (2026-12-02, 사용자: '인간돼지 움직임이 훨씬 난폭하게, 수는 훨씬 많이, 모든 화면에 함정 기믹 하나 이상, 조금 더 어렵게')**:
  인간돼지 체력 22 → 13·속도 3.4 → 4.1, 지그재그 질주·홱 꺾기·광란 돌진·박치기 도약(eLunge)·뛰어넘기·경련(`factory_foes.js`, `actor.js` crawlPose 끝 `[foes]`), 전용 공격 차례(동시에 4마리, 광분 +2).
  웨이브마다 돼지 6~10 + 식인종 1~4(`FACTORY_WAVES`), 돼지는 0.14초 간격으로 쏟아짐 + 싸우는 중 화면 끝에서 단계별 2~5마리 더(`pigTrickle`, `game.updateZones`의 `[foes]` 두 줄), 우리마다 3~4마리·2마리씩 터짐.
  새 함정 3종 `factory_traps.js`(분쇄기 해치·고기 압착기·바닥 원형 톱, 수치 `FACTORY_TRAPS`) — 압착기는 사용자 마음에 든 것: 바닥 컨베이어마다 하나씩 올려 찍힌 것이 다짐육·눌린 고기 판(`spawnMeat`, gibs.js 조각 그대로)이 되어 컨베이어로 흘러감: 배치는 `factory.js` buildLayout 끝 한 줄(`[traps]`) + `level.js` initFactory 한 줄. 위험 요소 없는 구간 최대 11 m(시드 2000개 위반 0). 무기방 U 키·육포 공장 탭 버튼.
  테스트 `factory_traps.js`(새)·`factory_enemies.js`(돼지 난폭 항목 추가)·`factory_assembly.js`(화면마다 함정 규칙). 사용자 체감 피드백 대기: 돼지 수·박치기 빈도, 함정 피해(해치 18·압착기 22·톱 12), 압착기 레일이 화면 위를 가리는지.
- **본 게임 연결(2026-12-02)**: 챕터 3 = 육포 공장 (`FACTORY_CHAPTER`, `run.factory`, `stageCount(run)` = 1). 아지트에서 챕터 3으로 넘어가면 매번 무작위 조립 스테이지 하나 → 시체 방 도살자 → BOSS DOWN!! → 챕터 3 클리어 → 챕터 4부터 다시 평범한 지역. 적 강화는 챕터 배율 1(`chMul`, 일반 챕터 3이면 2). 테스트 `chapter3.js`.
- **보스전 버그·공격성·회전 베기·붕괴 임팩트 (2026-12-02, 사용자 보고 5개)**: ① ② 보스·주인공이 사라짐 = 넘어질 때 y를 절대 0.01로 올려 시체 방(y -36)에서 36 m 위로 순간 이동(`actor.liftOff`로 고침, 같은 '바닥 = 0' 가정 — 아이템 y -6 제거·폭발·던지는 물건·예고 불꽃·글씨 — 도 고침) + 진행 막힘 방지가 거리를 두는 보스를 몇 초마다 화면 끝으로 옮김(보스는 화면 밖일 때만). ③ 회전 베기 = 칼끝 반지름 고리 예고 + 칼끝 따라가는 판정(`butcherActive`, `drawButcherFx`). ④ 슈퍼아머·움찔 간격·연타 응징·가만히 서 있으면 공격·라인 따라오기·짧은 쿨타임(`butcherGuard`, `BUTCHER.armor`·`punish`·`track`) — 분당 공격 15 → 21, 움찔 17% → 3~7%. ⑤ `game.slabImpact`·`slabScrape`·`rumble`(수치 `FACTORY_FINALE.impact`). 실전 시험 `tools/tests/butcher_fight.js`(이상 0건 검사, `run` 인자 = 본 게임). 공유 파일 수정은 `// [bossfix]` 표시. **사용자 체감 확인 대기**: 도살자 압박이 너무 센지(봇 주인공이 90초에 약 500 피해 — 주인공 체력 100), 회전 베기 고리 반지름 5.6 m가 넓은지(칼이 몸 길이라 칼끝을 바닥에 내려도 5.5 m), 붕괴 소리 크기·진동.
- 남은 일: 수치 다듬기(사용자 플레이 뒤), 보스전 확인.
- `full_run.js`의 '챕터 2 보너스' 확인은 기계가 바쁠 때(다른 테스트 동시 실행) 가끔 실패 — 합치기 전 버전에서도 똑같이 재현, 단독 재실행하면 통과.

## 9-4. 지옥 나이트클럽 (다음 스테이지) 환경·레벨 구조 (2026-12-02)
- **무기방 O 키 = 시험 플레이** ('나이트클럽' 탭: 시험 플레이 · 조명 분위기 순환(자동/파티/경보/보스) · 전기 바닥 시험). 방 무작위 조립, 시드는 배너·콘솔·`window.__clubSeed`, 쓰러지면 같은 배치로 처음부터, 다 깨면 평범한 무기방 마당으로. 본 게임 챕터에는 아직 연결 안 함. 음악은 전용 곡이 없어 시험 플레이에서 육포 공장 곡이 그대로 나옴(임시 — `main.js` onStageStart).
- **파일**: `nightclub.js`(조립 `assembleNightclub`·`buildLayout`, 바닥 높이 `makeElev`, 구조물 `buildNightclubMesh`) · `nightclub_lights.js`(`ClubLights` = `stage.nightclub`, `spawnElectricZone`, `ShockGrate`) · `nightclub_crowd.js`(`Dancer`, 먼 군중, 공연자) · `nightclub_stage.js`(Stage에 붙이기). 공유 파일 수정은 모두 `// [nightclub]` 표시: `level.js`(Stage 생성·dispose 한 줄씩), `game.js`(labClub·labClubMood·labShock, labTrial/updateTrial 분기, kill의 `v.onKilled?.(h)`·관객은 처치 수 제외, 던진 몸이 관객도 맞힘, render의 `drawPost`, collectLights의 `pushLights`), `main.js`(O 키·탭), `gl.js`(빛나는 정점색 모드 tint.a = -1), `config.js` 맨 끝 블록.
- **레벨 = '사망유희'식 탑** (사용자 2026-12-02): [나르텍스 + 1층 신랑] → (계단탑 → 가운데 층) × 3~4(바·런웨이·사육장·거울 회랑·성가대석 중 무작위, 겹치지 않음) → 계단탑 → 꼭대기 앱스(보스). 층 하나 = 넓은 전투 방 하나(러시 + 층 주인), 다 깨면 계단 철문이 열림(`ClubLights.gates`, 아래 층 구역 번호 `stairs[i].zone`) → 계단탑 14 m를 걸어 한 층(`NIGHTCLUB.floorH` 5 m) 오름(층 높이 elev 방식, 카메라 높이 따라감). 길이 177~212 m. 규칙 검사 `node tools/tests/nightclub_assembly.js`(시드 2000, 위반 0). 걷는 길 뒤 끝을 -4.4로 넓힘(`nightclub_stage.js`가 `LANE.zMin`을 바꾸고 dispose에서 되돌림). 바깥 풍경 계단(깨진 창 너머 달밤의 폐허 뉴욕, `NIGHTCLUB.outside`): 꼭대기 바로 아래 계단은 늘 + 하나 더 45%. 납골당 라운지(-1 m)는 탑에서 빠짐(코드·모양 남음).
- **조명 분위기 API**: `stage.nightclub.setMood('party'|'alarm'|'boss'|null)` — null(기본) = 자동: `game.lock`이 있으면 alarm, 보스 구역이면 boss, 없으면 party. 광기 `stage.nightclub.addFrenzy(v)` / 값 `stage.nightclub.frenzy`(0~1, 처치·관객 죽음으로 오름) / 박자 `stage.nightclub.beat`(128 BPM, 광기에 따라 빨라짐).
- **다음 작업(적·보스)이 꽂을 곳**:
  1. 웨이브: `config.js` `NIGHTCLUB_WAVES` — `floors[층 번호 0~4]`(층이 오를수록 어려움, 변형 중 하나를 고름) / `rooms.kennel[층 번호]`(애완 예배당 전용) / `masters[방] = { type, plan }`(층 주인 — 그 층 마지막 웨이브 `[type]`로 혼자 등장, 등장 때 조명이 모임 `ClubLights.focus`, 지금 type은 임시 적, plan이 만들 정예) / `boss`(꼭대기 보스 구역 웨이브 목록: 지금 `[['grunt','thrower'], ['boss']]` → 예 `[['whip_mohawk','whip_bob'], ['queen']]`). 적 종류 이름만 바꾸면 됨(`ENEMIES`에 등록된 키). 런웨이 층 주인은 `walk: true`(런웨이를 걸어 입장하는 연출 자리 — 아직 동작 없음, 적 AI가 `lock.zone.masterWalk`를 보고 처리).
  2. 보스: `NIGHTCLUB_TRIAL.boss`(run.boss — 보스 곡·소개 화면 키)와 `NIGHTCLUB_WAVES.boss`. 보스 구역은 `NIGHTCLUB_PARTS.apse.zone`(꼭대기 층 방 안 x 16, 들어서면 잠기는 x 11) — 잠긴 화면이 오르간 제단 가운데. 오르간 위치 `stage.clubMesh.organ`(x, z), 제단 `stage.clubMesh.apse.cx`.
  3. 전류 폭탄: `spawnElectricZone(game, x, z, { r, warn, dur, stun, dmg, enemyDmg, crowdDmg, owner, spare: 'enemy' })` (`nightclub_lights.js`) — 예고 테두리·지지직·감전 경직(applyHit hitstun)·관객 경련까지 다 됨. 어느 스테이지에서도 동작(game.traps에 ElectricField가 자동으로 생김). 감전 중인 몸엔 `a.shockT`(0.6초)가 남음 — 채찍 담당이 '경직된 주인공'을 노릴 때 `p.state === 'hurt' && p.shockT > 0`로 알 수 있음.
  4. 관객: `Dancer`는 `team: 'neutral'`, `neutral: true` — `game.enemies`·구역 완료·`pickTarget`·잡기·공격 차례에서 빠짐. 적 공격(채찍 tryHits·돼지 돌진·폭발)은 자동으로 관객도 맞힘(팀이 달라서). 관객을 일부러 겨냥하게 하려면 `game.actors.filter(a => a.neutral && !a.dead)`. 관객 경련은 `d.writhe(k)`. 돼지가 관객을 볼링 핀처럼 날리면 그대로 고어.
  5. 숨은 결말 집계: `game.stat('innocents')`가 `Dancer.onKilled`에서만(주인공 편이 죽였을 때) — 새 공격이 주인공 편 소유면 `attacker`를 주인공으로 넘기면 셈. 화면에 절대 표시 금지.
  6. 모델: 관객은 `dancer_m`·`dancer_f`(chars_nightclub.js)를 자동으로 씀. 먼 군중은 큐브 실루엣 + 고품질에선 앞줄 12명만 진짜 모델.
- **보스 여왕 '[queen]' (2026-12-03)**: `boss_queen.js` 전용 AI(철구 휘두르기·내려찍기+전기 바닥·철구 돌리기·엉덩이 찍기·사슬 감기 + 50% 격노 + 죽음), 수치 `config.js` `QUEEN`·`QUEEN_ATTACKS`. 나이트클럽 보스 웨이브·시험 플레이(O)·본 게임 보스 자리에 연결. 무기방 보스 탭 **Q = 소환, R = 즉시 격노**. 격노 졸개는 지금 인간돼지·돌격 헬멧(`QUEEN.rage.fallback`) — 나이트클럽 적(nc_mohawk·nc_dreads 등)을 합치면 `QUEEN.rage.minions`만 바꾸면 됨(TODO 주석). 등장 소개 그림·전용 곡은 아직 없음(도살자 곡 임시). 테스트 `queen_boss.js`(ONLY=lab|apse|run), `queen_fight.js`(90초 실제 싸움 피해).
- **성능** (그래픽카드 없는 가벼운 경로, 1280×720, `tools/tests/nightclub_perf.js` — 이 기계는 무기방 빈 마당도 평균 86 ms라 느림): 육포 공장 시험 222 ms ↔ 나이트클럽 층 139~194 ms(1층 신랑이 가장 무거움 — 유리 타일·미러볼·관객 13), 바깥 풍경 계단 149 ms, 보스 분위기 불꽃 182 ms — 육포 공장보다 가벼움. 가벼운 경로는 바깥 빛줄기·안개막·바닥 반사 줄·연기 생략, 먼 군중 35%(+앞줄 진짜 모델은 고품질만), 가장자리 관객 60%.
- **테스트**: `nightclub_trial.js`(O 키 시작·여러 시드 끝까지·분위기·런웨이/납골당 높이·관객 규칙·숨은 집계·전기 바닥·쓰러짐 재시작) · `nightclub_assembly.js`(node) · `nightclub_shots.js`(방·분위기 스크린샷, hq=1 고품질) · `nightclub_smoke.js`(개발용 빠른 확인) · `nightclub_perf.js`.
- **스크린샷**: `tools/tests/out/club_shot_{hq|lite}_{방}_{분위기}.png` (`nightclub_shots.js`, 방 = nave·bar·runway·kennel·cloister·vip·stairView·apse, 분위기 = party·alarm·boss), 시험 `club_trial_*.png`.
- **알려진 한계·남은 일**: 아직 본 게임 챕터 연결 없음 / 전용 음악 없음(시험 플레이는 육포 공장 곡) / 관객 비명·전기·철문 전용 소리 없음(철문은 있는 'clang', 소리는 사용자 승인 뒤) / 계단탑(5 m를 14 m에)은 고정 카메라에서 가파른 비탈처럼 보임 — 사용자 확인 필요 / 아래 층은 계단에서만 왼쪽 아래로 보임 / 계단·런웨이 단차를 몸은 경사로 오르내림(그림은 계단) / 먼 군중은 판정 없는 그림 / 미러볼 빛 조각은 바닥에만 / 층 주인은 임시 적(정예 AI·모델은 다음 작업), 런웨이 주인 '걸어 입장'은 자리만.

## 9-5. 지옥 나이트클럽 적 '[ncfoes]' (2026-12-03)
- **파일** `js/nightclub_foes.js` — AI `ncwhip`(채찍 여전사·문지기·조련 대장·톱모델·쌍채찍) · `ncbomber`(폭탄수·대장) · `ncpig`(애완돼지·챔피언)를 `Enemy.prototype`에 붙임(`NC_AI`, enemy.js). 공격 진행은 `foeActive` → `def.nc`면 `ncActive`(채찍 '딱'·연타·감아 당기기·돼지 채찍질·돼지 풀기·관객 들어 던지기·폭탄·박치기·밀어붙이기), 아니면 육포 공장 `FOE_AI.foeActive`. 자세 `ncPose`(actor.js attackPose의 anim 'nc…'), 돼지 박치기 자세는 actor.js crawlPose 'ncram'.
- **연결 '[ncfoes]'**: enemy.js(손에 채찍 `def.ncWhip`/`ncWhip2`) · actor.js(왼손 채찍 `weapon2`·`rope2`, `def.flex` 공격도 채찍을 뻣뻣하게, `ropeHide`) · game.js(`updateNcFoes`·`drawNcFoes`·`fillNcFoes`, `ncShots`·`ncThrown` 비우기, 무기방 `labNcFoes`) · main.js(E 키·나이트클럽 탭 버튼) · fx.js(`Texts.setTags` 이름표) · style.css(`.ftag`) · models.js(떨어진 채찍 모델) · config.js(`NIGHTCLUB_FOES`, `ATTACKS.nc*`, `ENEMIES.nc_*`, FLEX·WEAPONS 적 전용 채찍 `lab: false`, `SCREAM.voice`, `NIGHTCLUB_WAVES` 다시 짬).
- **연계**: 여전사가 3.2 m 안의 돼지를 5~8초마다 채찍질 → 광분 4초 + 0.22초 뒤 바로 돌진 / 주인공 `shockT`가 0.5를 넘으면 `p.ncStunT` 창 1.3초 → 9 m 안 여전사 최대 3명이 1.9배 속도로 달려와 `ncPunish`.
- **무기방 E** = 소환 순환 12묶음(`LAB_NC_SETS`: 여전사 셋·폭탄수·돼지+채찍질·감전 응징·층 주인 여섯, 문지기는 관객 4명과 함께). 
- **테스트** `tools/tests/nightclub_foes.js`(무기방에서 행동마다 확인 + 스크린샷 `out/ncfoes_*.png`, `hq` 인자 = 나이트클럽 시험장 안 고품질 5장 `out/ncfoes_*_hq.png`).
- **남은 일·물어볼 것**: 보스 여왕(다른 작업)·앱스 보스 웨이브(`NIGHTCLUB_WAVES.boss`)는 그대로 / 여전사 전용 비명·채찍 소리 없음(있는 'swing'·높인 비명 — 소리는 사용자 승인 뒤) / 챔피언 가시 갑옷은 인스턴스 큐브라 모델에 넣으면 더 좋음.

## 9-6. 화면 안에서 싸우기 '[onscreen]' (2026-12-03 — 기획 "적들이 화면 바깥에서 노는 느낌 · 돌진에 맞았는데 그냥 밀려남 · 날려지면 보이지 않는 벽에 튕겨 들어오게 · 펄리수도 화면 밖에서 싸우지 않게")
- **화면 폭은 깊이마다 다름**: 원근 카메라라 앞쪽(z 4.7) 반폭 약 7.5 m, 뒤쪽(z -3) 약 11 m. 예전엔 모두 `viewHalf`(z≈2 근처 값) 하나라 앞쪽 라인에선 '화면 안'이라던 자리가 화면 밖이었음. `game.halfAt(z, y)`·`onScreenAt`이 실제 카메라로 계산.
- **보이지 않는 벽** `game.screenBounds(a)`/`screenWall(a, nx)` (`actor.physics`에서 부름): 주인공 = 잠긴 구역 끝(자유 스크롤은 왼쪽만, 무기방 마당은 없음), 펄리수 = 구역/화면 끝, 적 = 한 번 화면에 들어온 뒤(`e.entered`)의 화면 끝. 날아가던 살아 있는 몸(넘어짐·경직·공중)은 수평 속도 거꾸로 ×0.5 + 흙먼지·쿵, 걷던 몸은 멈춤. 걷는 길 앞뒤 끝에서도 깊이 방향으로 튕김. **시체·떨어지는 몸·잡힌 몸·매달린 돼지·오토바이·보너스는 벽 없음**, 낭떠러지·계단 허공 판정은 그대로.
- **적 AI** (`enemy.js` `screenLeash`·`onScreen`·`inScreen(tx, m, tz)`·`inLane`): 예전 '화면 ±3 m' 제한 대신 벽. 화면 끝에서 나온 적은 들어올 때까지 빨리 걸어 들어옴(걸음 ×1.35, 최소 3 m/s). 채찍 여전사 치고 빠지기·옆걸음, 폭탄수 거리 두기·던지는 자리(화면 안에서만 던짐), 돼지 걸음, 톱모델 런웨이, 문지기 관객 잡기, 여왕 엉덩이 찍기 표시·사슬 거리 모두 그 깊이의 화면 폭 안쪽 1 m로.
- **펄리수** (`companion.js`): 화면 끝 0.6 m 안의 적만 노리고, 목표 자리도 화면 안 (끝에서 기다림).
- **돼지 돌진이 '그냥 밀기'만 하던 원인**: ① 주인공이 일어나는 중·무적(대쉬·숄더 태클)이면 판정은 건너뛰는데 몸 밀어내기(`game.separate`)는 그대로라 질주하는 돼지 몸에 끌려감, 게다가 무적으로 한 번 실패한 몸은 판정 전에 '맞음'으로 기록돼 그 돌진 내내 다시 안 맞음 ② 돼지 앞에서 잽을 치면 포이즈 6이 깨져 돌진이 끊김. 고침: 질주하는 돼지는 주인공 편을 밀지 않음(맞히거나 겹쳐 지나감) · 맞힌 몸만 기록 · 지난 프레임 자리부터 쓸고 지나간 구간으로 판정 · 질주 중 피해 30까지 버팀(`NIGHTCLUB_FOES.bull.runArmor`). 챔피언의 밀어붙이기(`ncPin`)는 원래 기획대로 밀기.
- 수치 `config.js` `ONSCREEN`. 테스트 `tools/tests/onscreen.js`(`only=fight|ram|bounce`, `secs=60`; `GAME_ROOT=` 로 다른 폴더의 예전 판과 비교) — 60초 나이트클럽 싸움에서 화면에 들어온 적이 밖에 있던 시간 11.7% → 0%, 펄리수 0.1%(구역 시작 순간이동 때) · 박치기 18번(보통 상태 14번 모두 날아감, 대쉬·일어나기 4번 포함 밀리기만 0번) · 화면 끝 날림 5번 모두 튕겨 화면 안 착지. 스크린샷 `out/onscreen_{fight,ram_launch,bounce}.png`.

## 9-7. 채찍 여전사 체술 '[acro]' (2026-12-03 — 기획 "닌자처럼 체술, 재주를 넘으면서 멀리서 채찍으로 재빨리 치는 캐릭, 얄밉게")
- **파일** `js/nightclub_acro.js` — 매 프레임 `acroTick`(nightclub_foes.js `updateNcFoes`: 회피 판단·재주넘기 회전·공중 채찍 시작·꼭대기 멈춤·착지·잔상 기록·공격 뒤 응징 틈 `acroOpen`), AI `acroBusy`(진행 중이면 그것만, 착지 뒤 이어 칠 공격 then) · `acroOffense`(발차기·순간 돌진·공중 '딱'·앞 재주넘기·넘기) · `acroRetreat`/`acroStrafe`(치고 빠지기를 재주넘기·옆 공중제비로), 자세 `acroPose`.
- **연결 '[acro]'**: nightclub_foes.js(`whipStrike`로 공격 고르기 묶음, hitRun 'open' 단계, `ncLanded` 맞힌 시각, 새 자세 'ncair'·'ncflip', 'kick' 처리, 채찍 예고 손 불꽃, E 순환 13번째 '여전사 셋 함께') · actor.js(체술 자세 훅, `roll` = 옆 공중제비 회전, `trail` 잔상 그리기) · game.js(`separate`가 `acro.pass` 몸은 안 밂) · main.js(Shift+E·버튼 `game.ncAcro`) · config.js(`NIGHTCLUB_FOES.whip.acro`, 새 공격 4개, 채찍 예고 단축, 체력).
- 착지 자리는 `landOk`(화면 안 `inScreen`·걷는 길 `inLane`·계단 `zRange`·같은 높이 바닥·벽 없음, 돌진은 땅 길도) — 막히면 다른 기술 또는 안 함.
- **테스트** `nightclub_foes.js acro`(체술만, 종류별 18초 싸움에서 재주넘기·회피·개성 기술·화면 밖 0 · 끄기 · Shift+E · 응징 틈/맞는 중 회피 없음 · 기술별 스크린샷 · 발차기 · 층 주인 이어 쓰기), 스크린샷 `out/ncfoes_acro_{aircrack_tele,aircrack,backflip,vault,dash,fliplash,roll}.png`, `hq` = `_hq` 3장.
- **물어볼 것**: 잔상 색(분홍 반투명)·빈도가 얄밉게 느껴지는지, 회피가 너무 잦으면 `evadeP`·`evadeCd`만 조정 / 체술 전용 소리 없음(재주넘기는 'swing').

## 9-8. 개발자 챕터 선택 '[devch]' (2026-12-03 — 기획 "일단은 개발자모드로 진행하고, 챕터를 자유롭게 고를지 여부는 좀 있다가 정하자")
- `?dev=1`일 때만 타이틀(무기방 버튼 아래)·아지트(새 게임일 때 왼쪽 아래)에 `챕터 선택 (개발자) [1~4]`, 쓰러짐 화면에 `이 챕터부터 다시`. 개발자 모드가 아니면 화면·흐름이 예전과 똑같음.
- 흐름: main.js `startDevChapter(ch)` → game.js `startDevChapter(stats, ch)` = `startRun` + 건너뛴 챕터 특성 무작위 지급 + `run.chapter = ch - 1` + `continueRun(stats, { factory, nightclub, devWeapon })` (무기방 '챕터 3부터' 버튼과 같은 길). `run.dev.chapter`가 다시 시작·기록 판단에 쓰임.
- **챕터 4 = 지옥 나이트클럽** (2026-12-04부터 보통 판에도 나옴, 해금 조건 없음 — 개발자 챕터 선택도 같은 길): `config.js` `NIGHTCLUB_CHAPTER`(chapter 4, chMul 2)·`NIGHTCLUB_BIOME`(이름) · `run.nightclub` → `loadStage`가 매번 `assembleNightclub(seed)`(시드 `window.__clubSeed`) · `stageCount` = 1 · 보스 `queen` · 곡 `MUSIC.biome.nightclub` → `MUSIC.boss.queen`. 여왕 처치 → 스테이지 끝까지 걸으면 BOSS DOWN!! → CHAPTER 4 클리어 → 아지트 → 챕터 5는 평범한 지역.
- 보상 수치는 `DEV_CHAPTERS`(시작 무기)·특성 수 계산은 `game.startDevChapter`. 개발자 선택 판(챕터 2 이상)은 `meta.bestChapter`를 올리지 않음(골드는 쌓임).
- 공유 파일 수정은 `// [devch]` 표시: game.js · main.js · level.js(`stageCount`, 바이옴 이름) · config.js(FACTORY_BIOME 아래 블록) · style.css 끝. 테스트 `tools/tests/dev_chapters.js`(챕터 1~4·곡·보상·나이트클럽 여왕 → 아지트·다시 시작·개발자 모드 꺼짐 확인).

## 9-9. 황금 대도끼 '[goldaxe]' — 엔딩 훅 (2026-12-05 — 기획 "엔딩을 보고 난뒤에 사용가능하지만 무기방에서는 미리써볼수 있게")
- **엔딩 연결됨 (2026-12-06 [ending])**: main.js `finishChapter`가 용 처치 뒤 `markEndingSeen(meta, 'pearl'|'scorpion')`를 부름 → `meta.unlocks.goldAxe = true` + `meta.endings[갈래]` 기록 + 저장. 자세한 건 아래 9-10.
- 해금 뒤 얻는 길: `unlocked(meta)`가 무기 목록에 `goldaxe`를 넣고 `game.js` `rollWeapon`이 `GOLD_AXE.dropWeight`(0.3)로 아주 드물게 뽑음. 시작 무기·적 무기로는 안 나오고 적이 줍지도 않음(`noPickup`). 더 확실히 주고 싶으면 아지트 시작 무기 고르기 등으로 바꿀 자리.
- 무기방: 진열대 '이스터에그' 묶음에 늘 있음 · **PageUp** = 본 게임 해금 켬/끔(`setGoldAxeOpen`, 저장됨 — 시험 뒤 끌 것). 수치 `config.js` `WEAPONS.goldaxe`·`ATTACKS.gaxe/gaxeF`·`GOLD_AXE`, 테스트 `tools/tests/gold_axe.js`(스크린샷 `out/gold_axe_*.jpg`).

## 9-10. 2026-12-06 작업 정리 (챕터 6 본 게임 연결 · 엔딩 · 친위대)
하루 동안 한 일을 주제별로 묶음. 자세한 인용·수치는 `docs/DESIGN.md` 변경 기록의 같은 표시([…])를 볼 것.

**① 용 보스전·전투 감각**
- 무기방 보스 목록에 모든 보스전(트리플 골든 드래곤 포함)이 보이게 함.
- [tgaim] 날고 있는 용 앞에서 던진 드럼통은 용 몸통으로 포물선 조준(`TGD.sky.aim`, boss_dragon.js `aimBarrel`). [airthrow] 점프 중 J·L로 던지면 더 높이·멀리(`AIR_THROW`, player.js).
- [hitassist] 주인공 편 공격 판정을 너그럽게(combat.js `inBox`, 수치 `HIT_ASSIST`) — 사용자 "스트레스 푸는 게임이라 히트박스가 빡빡하면 안 됨". 무기방 **Shift+]** = 예전 판정과 비교.
- [labmortal] 무기방 **Shift+\\** = 무적 끄기(실제처럼 다침). 사용자: "무기방에서 무적 상태일때 상대한거랑 챕터6에서 구현된 녀석을 상대하는건 전혀 다르네" → 적 세기 조정 땐 무적을 끄고 챕터 공격력도 볼 것.

**② 고철 짐승 다듬기**
- [beastnerf] 기관총은 한 난사에 같은 상대 `BEAST.guns.burstHits`대 맞히면 넘어뜨려 빼냄(예전엔 경직 고정으로 순식간에 죽음). 무기방 짐승도 챕터 6 공격력(`BEAST.lab.powMul`).
- [beastdrop] 등장은 늘 화면 가운데 천장을 부수고 떨어짐, 화면 끝 안쪽에서만 싸움(`BEAST.entry`·`BEAST.center`). [beastdecoy] 살아 있는 동안 미끼 적이 계속 들어와 짐승에게 덤비고 짐승은 이들을 먼저 노림(`BEAST.decoy`).
- [beastonce] 대공동 구역 10에만 한 번 나옴(`CAVERN_ZONES_BEAST`).

**③ 챕터 6 본 게임 연결 · 엔딩**
- [ch6main] 보통 판의 챕터 6 = 대공동 + 트리플 골든 드래곤(game.js continueRun, `run.boss = 'tg_dragon'`). 7 이후는 다시 무작위.
- [ending] 용 처치 뒤 두 갈래 엔딩(`ending.js` `playEnding`) — 그 판의 동료가 펄리수면 'pearl', 전갈 로봇이면 'scorpion'. 마지막 카드는 큰 영어 HAPPY ENDING(사용자 요청 예외). 판은 이어짐. `meta.js` `markEndingSeen(meta, 갈래)`가 황금 대도끼 해금 + `meta.endings[갈래]` 기록.
  - 펄리수 엔딩 뒤 업그레이드 **인간형 펄리수**(`pearl_mate.js` `PearlAndroid`, 늘 채찍, 수치 `PEARL_ANDROID`) + 나이트클럽 발전 기금(`NC_FUND`).
  - 전갈 엔딩 뒤 업그레이드 **전갈 로봇 BFG**(`scorp_bfg.js`, 수치 `BFG`).
  - [pearllook] 인간형 펄리수 모습 = 타이틀 그림의 눈물 흘리는 여성(긴 웨이브 적갈색 머리·파란 눈·빨간 가죽 재킷).
  - 스텝롤에 '오지훈' 표기. 무기방 **Shift+X** = 엔딩 바로 보기(해금 없음). 테스트 `tools/tests/ending.js`.

**④ 소리·음악**
- [plasma] 전갈 BFG 플라즈마탄 소리 후보 p1~p5(무기방 **Shift+G** 순환) → **p5 기본값(사용자 승인)**.
- [endmusic] 펄리수 엔딩 = 사용자 Suno 곡 `ending_pearl`, 전갈 엔딩 = 타이틀 곡(전용 곡은 아직 없음 — 사용자가 일단 타이틀 곡으로 정함).

**⑤ 황금 리자드맨 친위대**
- [lzscale] 황금 비늘 갑옷: 비늘이 남아 있는 동안 받는 피해 `LIZARD.scales.armor`배, 맞으면 비늘 골드가 튐(`GORE_BONUS.lzScale`), 다 벗기면 붉은 살 + '비늘 벗김' 보너스(`lzStrip`)·피해 `flesh`배, 폭발은 비늘을 `blast`배로 깎음.
- [lzform] → [lzcrane] → [lzdeploy] → **[lzcrescent] 최종**: 사용자 "주인공의 한쪽을 애워싸고(원형이 아니라 한쪽면을 둥근 느낌으로…) 앞쪽엔 방패병 뒤쪽엔 창병… 주인공이 움직이면 진형을 유지하려고 애쓰면서 창잡이들이 창을 던짐… 진형이 깨지고 다치면 물러났다 다시 진형을 짜고 접근함", "전략적이거나 적이 강해지는게 문제가 아니라… 그런 느낌을 받게 만들기 위한 연출".
  - 흐름: 펼치기(deploy) → 정렬(hold, 작은 글씨 '친위대 진형') → 전진(advance, 중심이 주인공을 따라감). 공격은 한 번에 한 명씩(`f.turn`), 창잡이는 거리를 지키며 투창.
  - 깨짐: 센 한 방·넘어뜨리기·가드 브레이크·방패 잡기·벽 앞 점프·방패 줄 뒤로 돌아감 → 모두 물러남(작은 글씨 '진형 붕괴') → `reform`초 뒤 다시 짬.
  - [lzjav] 투창 더 자주(`LIZARD.formation.spear.javCd`) — 사용자 "지금 상태 아주 좋고 창병이 창만 조금 더 자주 던지면 될거 같아".
  - 수치 전부 `config.js` `LIZARD.formation`. 무기방 **PageDown** 다섯 번째 묶음 = '친위대 진형 (방패 셋 + 창잡이 셋 + 전사 둘)'. 테스트 `tools/tests/lizard_foes.js`([lzscale]·[lzform] 항목).

**C안 (로그라이트로 되돌리기) 진행 중 — 2026-12-06 사용자 확정**: 줄기(챕터 1→6·보스·엔딩)는 고정, 한 판은 매번 다르게. 순서: ① 긴 챕터 중간 특성 [midperk] ✅ ② 판 안 상인 ③ 갈림길 방(무기고·정비실·금고·피의 방) ④ 특성 30종+·등급·맞물림 [perks2] (23종까지 ✅) ⑤ 로봇 공장·대공동 구역 섞기 ⑥ 엔딩 뒤 순환 판. 사용자: "밸런스에 주의하고, 게임 테스터를하나 고용해서 진행해" — 자동 플레이 봇(`tools/tests/playtest_bot.js`, 테스터 에이전트가 만드는 중)으로 챕터별 피해·회복을 재서 조정. 깬 챕터 고르기 [chselect] ✅ (main.js `pickChapters`·`startPickChapter`).

**[bikeclimb] 보너스 스테이지 '대공동으로'** ✅ (챕터 5→6 — 개발자 챕터 6 선택에서도 나옴, 뒤 시점 오토바이 + 무한 샷건, 통통 튀는 높은 점프, 쉬운 난이도, 꼭대기 비, 끝은 [bikedive] 싱크홀로 뛰어들어 대공동을 내려다보며 암전(`bike_hole.js`, 컨셉 `dive_*_r1` — 사용자 "컨셉아트는 매우좋다", 예전 '하늘로 튀어 오름'은 `hole.dive: false`), `bike_climb.js`, 테스트 `bike_climb.js`) · **[bikescene] '대공동으로' 비구름·불타는 도시 장면** ✅ (컨셉 `docs/art/bikeclimb/`, 사용자가 launch_r1 컨셉을 좋아함 — 더 다듬을 거리: 쓰러진 자유의 여신상 같은 큰 랜드마크, 다리 아치) · **테스터 보고 balance1 재측정** 저장 `docs/balance/playtest_after1.md` · **[helpbar] 아래 조작법 띠 늘 보임** ✅ (H = 켜기/끄기 `pq_help_off`) · **[tutorial] 첫 스테이지 튜토리얼** ✅ (`tutorial.js`, 테스트 `tutorial.js`) · **[tghint] 용 드럼통 힌트** ✅ — 용 난이도 자체는 사용자가 "지금 정도가 적당한 좌절감"이라 해서 건드리지 않음 (맞는 상자·유도 비행을 늘리지 말 것).

**밸런스 [balance1]**: 테스터 기준선 `docs/balance/playtest_baseline.md`, 봇 `tools/tests/playtest_bot.js`(+`playtest_summary.js`). 다시 재기: `cd tools/tests && NODE_PATH=$(npm root -g) SPEED=3 CH=1,3,4,5,6 MAXMIN=12 TAG=after node playtest_bot.js && node playtest_summary.js`. 아직 안 한 테스터 제안: 챕터 1 돌격 헬멧·폭탄 꼬마 완화, 함정 주인공 피해 상한(최대 체력 15%), 불바다 지속 −25%. `cavern_path.js`의 '엘리베이터 판 위에 붙어 있음' 실패는 이번 변경 전부터 있음.

**후반 챕터 보급 [supply]**: 챕터 3~6 구역 정리마다 음식 보급 + 상자 음식 40% (`SUPPLY`, game.js `supplyDrop`, 테스트 `supply.js`). 사용자 체감 피드백 받을 것.

**전리품 결정 넷 [backweapon] (2026-12-06 승인)**: ① 장착 3칸 유지, 전리품 30개 넘으면 4칸 ② 관객 조건은 '???'로 숨기고 결과 화면 작은 글씨로만 ③ 엔딩 뒤 황금 대도끼 드문 드롭 유지 ④ 시작 무기 둘 이상 → 하나는 등 — **만들었다가 사용자 요청으로 취소**("잘못 판단한거 같아"), 다시 넣지 말 것. ①②는 챕터 3~6 전리품을 만들 때 적용할 것.

**나이트클럽 발전 기금 20단계 [fundcosmos]**: 우주 최고의 나이트클럽(누적 600,000)까지, 투자 100·1,000·가진 만큼 (`NC_FUND`, meta.js `investFund(meta, amt)`).

**인간형 펄리수 새 기술 [pearlskills]**: 하이힐 킥·채찍 내동댕이·목 조르기 처형·방전 (업그레이드 `q_heel`·`q_fling`·`q_neck`·`q_nova`, pearl_mate.js, 수치 `PEARL_ANDROID`). 테스트 `pearl_skills.js`. 사용자가 실제로 써 보고 세기·빈도 피드백 받을 것.

**인간형 펄리수 몸매·아지트 화장 장면 [pearlbody][pearlvanity]**: `pearl_android`를 여성스러운 몸매(`PEARL_BODY`)로, 펄리수 엔딩 뒤 아지트 충전대에 손거울 보며 립스틱 바르는 인간형 펄리수(hideout.js `drawVanity`·`VANITY`). 테스트 `hideout_pearl.js`·`pearl_lineup.js`.

**클리어 특전 황금 대도끼 [goldtrophy]**: 엔딩을 보면 전리품 `goldaxe` → 장착하면 스테이지마다 빈손일 때 황금 대도끼(내구도 없음 `WEAPONS.goldaxe.noWear`, HUD ∞). 진열대 맨 위에 따로 그림(hideout.js `drawGoldAxeTrophy`). 테스트 `gold_trophy.js`. 다음: 챕터 3~6 전리품 후보 19개 기획서(Claude Docs, https://claude.ai/artifact/3jAjtgW7mbFsBKWeP9rpXm) — 진열대 12칸이 다 찼으니 칭호를 벽 훈장 판으로 옮기는 것부터. (`tools/tests/hideout.js`는 이번 변경 전부터 실패 — 타이틀 버튼이 바뀐 듯, 고칠 것)

**본 게임 무적 [godmode]**: 개발자 모드면 HUD 왼쪽 아래 `무적 켬/끔` 버튼·Shift+\ (저장 `pq_god`, 테스트 `god_mode.js`).

**무기방 키 (오늘 추가·관련)**: PageDown 리자드맨 · Insert 고철 짐승 · Delete 용(Shift+Delete 땅부터/격노) · Shift+X 엔딩 · Shift+G 플라즈마 소리 · Shift+] 판정 비교 · Shift+\\ 무적 끄기.

**마지막 테스트 (12-06 끝)**: `lizard_foes.js`·`cavern_zones.js`·`full_run.js` 통과. 가끔 다시 돌리면 통과하는 흔들림이 있음(리자드맨 전사 공격 종류·수호병 밀치기 확인, `gun_sfx.js`) — 실패하면 한 번 더 돌려 볼 것.

**남은 일·후보**
- 전갈 엔딩 전용 곡(지금은 타이틀 곡, Suno 한도로 당분간 보류). 대공동 스테이지 곡([cvmusic] `cavern.mp3`)·용 보스 곡([dragonmusic] `boss_dragon.mp3`)은 들어옴.
- 친위대 진형 체감 수치 다듬기(`LIZARD.formation` — 반지름·투창 간격·물러나는 거리·다시 짜는 시간). 사용자 플레이 피드백 대기.
- 고철 짐승·용 세기는 무적을 끈 상태 + 챕터 6 공격력으로 다시 볼 것.

## 10. 세션에서 한 일 (요약)
**2026-12-06**: 챕터 6 대공동 + 트리플 골든 드래곤을 본 게임에 연결, 두 갈래 엔딩(펄리수/전갈)과 엔딩 뒤 업그레이드(인간형 펄리수·전갈 BFG), 플라즈마 소리 p5·펄리수 엔딩 곡, 고철 짐승 다듬기(약화·천장 등장·미끼·구역 10에만), 너그러운 판정, 무기방 무적 끄기, 황금 리자드맨 비늘 갑옷과 한쪽 초승달 친위대 진형. 자세한 건 위 9-10.

**2026-11-30**: 효과음 개편 시도 — 힉스필드 효과음 생성(Mirelo)으로 타격음·기합·비명·로봇 소리 28개를 만들어 무기방에서 시험 → 사용자 반려(싱크·노이즈) → 기존 합성음을 여러 겹으로 강화한 '강화 타격음'을 만들어 무기방에서 시험 → 사용자 '전보다 낫다' → 본 게임 기본값. 타이틀 음악이 첫 입력에 바로 나오게 수정, 음악만 끄는 버튼(타이틀 ♪·일시정지 메뉴·N 키).

**2026-11-29**:
그래픽 전면 개편 뒤 이어서: 이름 변경(트리플 골든 드래곤·골든 드래곤·펄리수·골드) · 아지트를 무너진 벽돌 정비소로 새로 만들고 조명 정리 · 지역 해금을 따로 · 가시 함정 강화 · 주차 차량 크기 · 잡기를 크루드버스터식 번쩍 들기로 교체 · 보너스 스테이지 '캐딜락 돌진'(하트 5개, GOOD JOB!! 결과, 챕터 2 시작 때) · 일반 스테이지 결과 화면 · 타이틀 화면(힉스필드 로고·도트 배경·인물·브라운관 효과, 영어 로고) · 타이틀·스테이지 1 음악과 `audio/` 폴더 · 버그 수정(보너스 뒤 앉은 자세, 타이틀 그림 경로). 날짜별 자세한 내용은 `DESIGN.md` 변경 기록.

## 튜토리얼 레벨 시험판 (2026-12-07)
- [tutmain] **본 게임 연결됨 (2026-12-07, 사용자 "튜토리얼 본 게임에 넣자")**: 처음 PRESS START → (인트로) → 튜토리얼(실내 실험실 '테스트 룸' `tut_room.js`, 곡 `MUSIC.tutorial` = bonus) → 챕터 1. 한 번 끝내거나 건너뛰면 `meta.tutorial` 저장 → 다음부턴 바로 챕터 1. 아지트 '튜토리얼 다시 하기' → 끝나면 아지트. 예전 챕터 1 위쪽 튜토리얼 상자는 은퇴. 자동 테스트는 `window.__tutorial`를 켠 것만 튜토리얼을 봄. 테스트 `tut_main.js`
- (예전 기록) 무기방 H 키 = 튜토리얼 레벨 시험판 (`tutorial_level.js`, `TUT_LEVEL`). 본 게임엔 아직 연결 안 함 — 사용자가 해 보고 "넣자" 하면 `docs/plans/tutorial_level.md` 8장 '아직 안 한 것'대로 연결
- 시스템 AI 그림: `docs/art/system_ai/`(기준 `ai_white_v2.webp`, 2차 `ai2_sheet/portrait/hub.webp`), 게임 속 얼굴 `static/game/img/system_ai.png`
