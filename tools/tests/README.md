# 자동 테스트 · 자동 플레이

브라우저(Chromium)를 화면 없이 띄워 게임을 실제로 돌려 보는 스크립트들입니다.
결과는 콘솔에 출력되고, 스크린샷은 `tools/tests/out/` 에 저장됩니다.

## 준비 (처음 한 번)
```
cd tools\tests
npm install
npx playwright install chromium
```

## 실행
```
node full_run.js
```
각 스크립트는 `static/game` 폴더를 직접 읽어 가상 주소(http://game.test)로 띄우므로 따로 서버를 켤 필요가 없습니다.
마지막 줄에 `ERRORS: none` / `errors none` 이 나오면 게임 오류 없음.

| 스크립트 | 확인하는 것 |
|---|---|
| `full_run.js` | **전체 진행**: 전투 → 구역 → 스테이지 클리어(STAGE CLEAR!! 결과) → 특성 → 보스(BOSS DOWN!!) → 챕터 클리어 → 아지트 구매 → 챕터 2 시작(보너스 스테이지 → 챕터 2) (항상 통과해야 함) |
| `softlock.js` | 진행 막힘 방지 (갇힌 적, 주울 수 없는 무기, 안 사라지는 시체) |
| `pits.js` | 낭떠러지 추락·펄리수(로봇) 복귀·넉백 추락 |
| `dash_air.js` | 대쉬, 날아차기, 내려찍기 |
| `tackle.js` | 숄더 태클 (실제 키 입력 →→J) |
| `limb_weapons.js` | 잘린 팔·다리·머리 줍고 휘두르기 |
| `grab_hint.js` | 번쩍 들기 → 내동댕이·충격파·점프 내동댕이·던지기·돌아서 던지기·덩치 뿌리치기, L 키 우선순위·라벨, 공격 예고 '!' (checks 줄로 판정) |
| `cars_biker.js` | 차량 폭파·연쇄, 폭주족 돌진·낙차, 오토바이 들고 던지기 (도심) |
| `blood.js` | 핏자국 (바닥·벽·캐릭터). `WALL=1` 이면 벽 테스트 |
| `hero_blood.js` | 실제 공격으로 적을 벨 때 주인공에게 피가 되튀어 묻는지 |
| `gib_bounce.js` | 떨어진 조각이 통통 튀는지 |
| `gore_bonus.js` | 고어 보너스 지급, 동전 표시 |
| `heal_charger_pitwarn.js` | 스테이지 클리어 회복, 첫 스테이지 돌격 헬멧 1명 제한, 낭떠러지 경고 |
| `unlocks_difficulty.js` | 해금·난이도·예전 저장 환불 |
| `hideout.js` | 아지트 화면, 창 4개, 챕터 클리어 → 다음 챕터 |
| `weapon_lab.js` | 무기방(개발자): 진열·집기·버리면 재생성·실험용 적·옵션·나가기 |
| `bonus_road.js` | 보너스 스테이지(캐딜락 돌진): 무기방 = 키 시작·깔아뭉갬·상자·드럼통(하트)·폭주족 들이받기·GOOD JOB!! 결과·무기방 복귀, 보스 → BOSS DOWN!! → 챕터 결과 → 아지트 → 챕터 2 시작 = 보너스 → 차 대파 정리 화면 → 챕터 2, 좌석 자세 풀림 |
| `bonus_shots.js` | 보너스 스테이지 고품질 스크린샷 3장 (출발·들이받기·폭주족, 느림) |
| `title_screen.js` | 타이틀 화면을 GitHub Pages와 같은 주소 구조로 열어 그림 경로 404·시작 버튼 확인 + PC/세로 긴 창/휴대폰 스크린샷 |
| `music_title.js` | 배경 음악(실제 브라우저처럼 자동재생 차단): 첫 클릭에 타이틀 곡, ♪ 버튼으로 끄고 켜기, M 키로 꺼짐, 게임 시작 시 스테이지 1 곡 (Pages 주소 구조) |
| `spike_trap.js` | 가시 함정: 허리 높이로 솟음, 시체 조각 갈아버림, 가시에 죽은 적·주인공 산산조각 (`HQ=1` 스크린샷) |
| `grab_lift.js` | 번쩍 들기 고품질 스크린샷 (든 모습·내동댕이·점프·던지기) |
| `kill_break.js` / `headless.js` | 무기 처치 시 맞은 순간 부서짐 / 머리 없는 몸이 비틀거리다 쓰러짐 |
| `head_pickup.js` | 깡패가 잘린 머리를 주워 휘두름 |
| `boss_death.js` / `boss_idle.js` | 보스 슬로 모션 산산조각 / 오래 싸워도 보스가 사라지지 않음 |
| `car_scale.js` | 주차 차량 크기 고품질 스크린샷 |
| `lab_mobile.js` | 휴대폰에서 무기방 메뉴(접기) |
| `char_lineup.js` / `biome_shots.js` / `nyc_stage.js` / `puddle_shots.js` / `puddle_reflect.js` / `blood_biomes.js` | 고품질 그래픽 확인용 스크린샷 (캐릭터 줄 세우기, 바이옴, 뉴욕 거리, 물웅덩이, 바이옴별 피) |
| `punchy_lab.js` | 강화 합성 타격음: 무기방이 '강화'로 시작, 맨주먹·쇠파이프·마체테로 싸우며 hit/blunt/cut 소리, 처치·내동댕이 소리, 출력이 찢어지지 않음(최대 < 1), [ 키로 예전 소리, 무기방 밖도 강화 타격음(기본값) |
| `perf.js` | 핏자국 1.5만 개일 때 프레임 시간 |
| `play.js` + `bot.js` | **자동 플레이어**: 실제 키 입력만으로 여러 판 플레이하고 피해 원인·사망·막힘·프레임을 기록 (`RUNS=3 MAXMIN=25 node play.js`) |

> 테스트 대부분은 디버그용 `window.__game` 으로 상황을 만든 뒤 결과를 확인합니다.
