# CLAUDE.md — 트리플 골든 드래곤 (Triple Golden Dragon)

> 2026-11-29 변경: 게임 제목 '메탈펀치 뱀돌이' → **'트리플 골든 드래곤'**, 주인공 이름 '뱀돌이' → **'골든 드래곤'**. 화면에 보이는 글자는 모두 바꿨고, 코드 주석·예전 문서·파일 이름(`hero_model.js` 등)에는 '뱀돌이'가 남아 있음 (같은 인물). 같은 날 동료 로봇 이름 '볼트' → **'펄리수'** (화면 글자만 바꿈, 코드 주석·변수 이름 `bot` 등에는 '볼트'가 남아 있음). 돈 이름 '부품' → **'골드'** (화면 글자만, 코드·저장 키는 `scrap` 그대로).

이 저장소에서 작업하는 Claude를 위한 안내서. **새 세션은 이 파일과 `docs/HANDOFF.md`, `docs/DESIGN.md`를 먼저 읽을 것.** 소리·그림(녹음 편집, 힉스필드, 컷신·일러스트) 작업 전에는 **`docs/SOUND_AND_ART.md`**(사용자 취향·결정, 파일 출처, 만드는 법, 무기방·저장 키)도.

## 프로젝트 한 줄
픽셀(복셀) 3D 벨트스크롤 액션 로그라이트 웹 프로토타입. "픽셀아트라는 핑계로 잔인한 걸 실컷 넣는 게임".
주인공 **골든 드래곤**(코드: 뱀돌이·player) + 항상 따라다니는 동료 로봇 **펄리수**(코드: 볼트·bot — 사실 뇌만 남은 주인공의 여동생, `docs/DESIGN.md` 세계관). 웹에서 바로 플레이하며 기획을 검증해 나가는 방식.
웹 버전: https://ojiking.github.io/PixelQuest/ (작업 브랜치 `ccr-dfd63318-2julkh`에 푸시하면 GitHub Pages가 1분 안팎에 반영).

## 사용자(기획자)와 일하는 방식
- **설명은 항상 한국어로.** 사용자는 한국어로 요청함. 코드 주석도 한국어.
- 사용자가 직접 플레이해 보고 피드백 → 바로 구현 → 테스트 → 커밋 → (웹 미리보기 갱신) 순환.
- 기능을 추가/변경할 때마다 **`docs/DESIGN.md`(살아 있는 기획서)의 표와 변경 기록을 함께 갱신**.
- 확정된 취향 (되돌리지 말 것):
  - 고어는 줄이지 않는다. 다만 **살아 있는 적에게는 피가 덜 묻게** (누가 누군지 알아봐야 함).
  - **큰 글씨로 타격감을 내는 문구는 쓰지 않는다** (홈런!!, 헤드샷! 등 제거됨). 정보성 작은 글씨만. (예외: 스테이지·보너스 결과 화면의 STAGE CLEAR!! / BOSS DOWN!! / GOOD JOB!! — 사용자 요청)
  - 고어 행동에는 실제 돈(골드) 보너스를 작은 노란 글씨로 지급.
  - 동전은 채도 높은 노란색. 체력 회복 아이템은 닿으면 자동 섭취.
  - 핏자국은 **표면 텍스처(3D 핏자국 맵)에 직접 칠하는 방식** (인스턴스 블록 방식으로 되돌리지 말 것).
  - 엔딩은 콘텐츠가 충분해진 뒤에 결정.
  - **아트: 황폐한 도시, 배경은 더블드래곤처럼 채도 낮은 흙빛 팔레트, 선명한 색은 피뿐.** 네온·알록달록 금지 (상세: `docs/ART_DIRECTION.md`).
  - **배경은 폐허 뉴욕으로 확정. 목표 화면은 `docs/art/target_ingame.webp`** — 분명한 복셀 느낌, 큰 체형(약 1.4배)과 짜리몽땅한 보통 체형(큰 머리·큰 주먹)의 크기 차이.

## 실행
ES 모듈이라 파일을 더블클릭하면 안 되고 **로컬 웹 서버**가 필요함.
- Windows: 루트의 `start-game.bat` 더블클릭 → 브라우저에서 http://localhost:8000
- 직접: `cd static/game && python -m http.server 8000`
- Flask 앱(`app.py`)의 `/game` 경로로도 열림.
- 외부 CDN/라이브러리 없음. three.js 없이 **자체 WebGL2 렌더러** (`js/gl.js`).

## 코드 지도 (`static/game/js/`)
| 파일 | 역할 |
|---|---|
| `config.js` | **모든 수치/데이터** (공격, 적, 무기, 함정, 바이옴, 업그레이드, 난이도 곡선, 핏자국, 고어 보너스, 전리품). 밸런스 조정은 여기서 |
| `main.js` | 화면 흐름(타이틀 → 게임 → 결과 → 아지트), HUD, 아지트 UI/창, 메인 루프 |
| `game.js` | 게임 진행: 런/챕터/스테이지, 구역·웨이브, 폭발, 차량, 잡기, 아이템, 투사체, 렌더링 |
| `actor.js` | 캐릭터 공통: 물리, 상태, 공격 타임라인, 절차적 포즈, 부위 행렬, 부위 절단, 핏자국(부위별) |
| `player.js` / `companion.js` / `enemy.js` | 주인공 입력·콤보·번쩍 들기 / 펄리수(볼트) AI / 적 AI(타입별), 보스(철거반장, 사이보그 폭주왕) |
| `combat.js` | 판정(tryHits)과 피해 처리(applyHit): 방패, 백어택, 잡기, 넉백 |
| `level.js` | 스테이지 생성: 지형 높이맵, 구간, 구역 웨이브(난이도 곡선), 도심 소품, 낭떠러지 경고 줄무늬 |
| `models.js` | 모든 복셀 모델(인간형 빌더, 무기, 소품) |
| `chars_hd.js` / `chars_enemies.js` | 고밀도(4.5cm) 캐릭터 공용 빌더 / 적·보스·볼트 모델 (`docs/art/ref/chars_*.webp`, `robots.webp` 기준) |
| `chars_nightclub.js` | 지옥 나이트클럽 캐릭터 모델 (`docs/art/nightclub/`): 채찍 여전사 셋 `whip_mohawk`·`whip_bob`·`whip_dreads`(미친 얼굴, 채찍은 `NC_FLEX.nc_whip` — FLEX에 합칠 자리), 전류 폭탄수 `shocker` + 폭탄 `shock_bomb`, 애완 인간돼지 `bigpig`(입마개)·`bigpig_ring`(코뚜레 — `chars_humanpig.js` 네 발 뼈대에 장식 훅), 보스 여왕 `queen` + 철구 `queen_ball`·사슬 고리 `queen_chain_link`(그리기 `drawQueenFlail`, 쥔 점 `queenGrip`, 수치 `QUEEN_FLAIL`), 라텍스 춤 손님 `dancer_m`·`dancer_f`. 확인 `tools/tests/nightclub_lineup.js` |
| `items_hd.js` | 무기·소품 고밀도 모델 (손잡이 원점·길이는 예전과 같음) |
| `hero_model.js` | 뱀돌이 v2 고밀도 복셀 모델(복셀 4.5cm, 시트 `docs/art/hero_turnaround.webp` 기준). 예전 모델은 `player_v1` |
| `gl.js` | WebGL2 렌더러: 그리기 명령을 모았다가 `end()`에서 해 그림자 맵 → 다중 표본 장면 → 후처리(윤곽선·빛 번짐·색 보정). 정점색 메시 + 인스턴스 큐브 + 3D 핏자국 맵. 그래픽카드 없는 환경은 자동으로 가벼운 경로(`renderer.software`) |
| `fx.js` | 파편/피 입자(Debris), 핏자국 맵(Stains), 떠오르는 글씨(Texts) |
| `bonus.js` | 보너스 스테이지 '캐딜락 돌진'(챕터 2 시작 때·무기방 = 키, 결과 화면 GOOD JOB!!은 main.js `showBonusResult`): 코스 배치, 운전·충돌(깔아뭉갬·상자·드럼통), 길 위 적 행동, 결승 직전 폭주족 추격(`BikerChase` — 나중에 쉬운 보스전으로 교체할 자리), HUD 정보. 캐딜락 모델은 `env_models.js` `cadBody`/`cadNose`/`cadWheel` |
| `boss_butcher.js` | 강철 가면 도살자(챕터 3 보스) 전용 AI: 쌍칼 내려찍기(칼 박힘 응징 틈)·회전 베기·끌며 찌르기·가위 자르기(졸개 두 동강)·시체 던지기, 체력 50% 격노(이어 쓰기·인간돼지 소환). 수치 `config.js` `BUTCHER`·`BUTCHER_ATTACKS`(`bt*`), 무기방 Y 키 = 즉시 격노 |
| `boss_queen.js` | 지옥 나이트클럽 여왕(나이트클럽 꼭대기 앱스 보스) 전용 AI: 전기 철구 휘두르기(바닥 부채꼴 예고)·내려찍기(표시 자리 + 전기 바닥, 박힌 철구 응징 틈)·돌리기(전기 고리 띠, 안쪽은 안전, 끝나고 어지러움)·엉덩이 찍기(공중에서 그림자가 따라옴 → 깔아뭉갬·납작 골드·충격파, 주저앉음 응징)·사슬 감기(J 연타로 풀기), 체력 50% 격노(배터리 과부하·이어 쓰기·두 번 엉덩이·관객 쳐내기·졸개 호출), 죽음(투구 유리 깨짐·철구 유물). 철구·사슬은 `drawQueenFx`(game.render). 수치 `config.js` `QUEEN`·`QUEEN_ATTACKS`(`qn*`), 무기방 Q 키 = 소환, R 키 = 즉시 격노, 테스트 `queen_boss.js`·`queen_fight.js` |
| `boss_mutant.js` | [rpboss] 챕터 5 '뮤턴트 로봇 공장' 보스 뮤턴트 두목 전용 AI: 1차전 맨몸(주먹 내려찍기 + 바닥 충격파 고리(점프로 넘음)·돌진 박치기(벽에 박으면 멍함)·잡아 던지기(J 연타)·졸개 던지기) → 체력바 0이면 무대 가운데 빈 로봇에 올라탐(`rpbBoard`) → 2차전 외골격(회전포 연사 바닥 예고 줄·집게 잡기(J 연타)·화염 분사·발 구르기, 피 대신 기름·나사·불꽃, 체력에 따라 별 간판·집게·회전포가 떨어짐 `breakPart`, 50%↓ 과열) → 무너짐(`rpxWreck`, 잔해) → 조종석에서 튕겨 나온 두목 마무리. 단계 체력은 hp 접근자의 바닥(`rpFloor`)으로 나눔. 빈 로봇·잔해·떨어진 부위·예고는 `drawRpBossFx`(game.render). 진입점 `spawnRpBoss(game, x, z, {exo})`·`rpbossSkipToExo`, 스테이지는 `run.boss = 'rp_boss'`(level.js `RPBOSS.waves`). 수치 `config.js` `RPBOSS`·`RPBOSS_ATTACKS`(`rpb*`·`rpx*`), 무기방 Shift+Q = 소환, Shift+R = 바로 2차전, 테스트 `rpboss_fight.js` |
| `chars_rpboss.js` | [rpboss] 뮤턴트 두목 모델(chars_hd.js `assemble`): `rp_boss`(파란 피부 거구 뮤턴트, 쇠 팬티·흉터·두개골 볼트), `rp_boss_exo`(조종석에 두목이 탄 외골격 — 빨강·크림 줄무늬 차체, 전구 테 조종석, 별 간판 머리, 집게 팔 armF·6연장 회전포 armB, 분사구·경광등, 잘린 자리는 기름 묻은 쇠 단면), `rp_boss_exo_empty`(빈 로봇·잔해). 무기 위치 `RPBOSS_MODEL`(총구·집게 끝·분사구·조종석). 원화 `docs/art/robotpark/boss_a.webp` |
| `gibs.js` | 떨어진 부위 조각(통통 튀기, 들기, 던지기, 골프 샷) |
| `hideout.js` | 아지트(정비소) 3D 장면 |
| `meta.js` | 영구 진행 저장(localStorage `pixelquest_meta_v1`), 업그레이드, 해금, 전리품. **[goldaxe] 엔딩 훅 `markEndingSeen(meta)`** — 엔딩을 보면 부를 것(황금 대도끼 해금 `meta.unlocks.goldAxe`) |
| `props.js` | 상자·드럼통·오토바이, 가시 함정, 바닥 아이템 |
| `city.js` | (예전) 한국식 도심 건물·간판·전봇대. `makeSign`(캔버스 글씨 → 복셀 간판)은 계속 사용 |
| `biomes.js` / `env.js` | 초원·공업지대·항구 배경 (`docs/art/ref/biome_*.webp`) / 환경 메시 공용 도구(덩어리 합치기·화면 밖 제외) |
| `obstacles.js` | 지형 장애물(벽·바리케이드·잔해 더미·낭떠러지 단면)을 바이옴별 개연성 있는 물건으로 그림 (충돌 칸은 그대로) |
| `factory.js` | 육포 공장(챕터 3) 층 이동 기반: 층 높이 함수(`makeElev`), 공장 구조물 모양(바닥·흐르는 컨베이어·꼬챙이 구덩이·뒤 벽 철골·통로·작업등 불빛 `stage.lamps`·`stage.glow`), 경사·바닥 컨베이어, 꼬챙이 구덩이 배치 (무기방 F 키 = 층 시험장, 수치 `config.js` `FACTORY`). 계획·컨셉아트 `docs/level/meatfactory/`, `docs/art/meatfactory/` |
| `factory_props.js` | 육포 공장 소품·장식: 철망 울타리+철조망, 1층 우리(갇힌 인간돼지), 흔들리는 고기 갈고리 레일, 뼈 장식·해골 더미·갈비뼈 아치·도살 도구 벽·돼지 도장 포대, 부술 수 있는 육포 건조대(`Prop` 'jerkyRack' → 회복 인간 육포). 수치 `config.js` `FACTORY_PROPS` |
| `factory_vista.js` | 육포 공장 먼 풍경(판정 없음): 길 뒤 z < -7의 낮은 홀·먼 시설과 피날레 갱도 뒷벽. `lay.vista` 구간마다 테마(breeding·slaughter·conveyors·lowerHall·bosshall·corpsepit) — 인간돼지 무리·사육사, 흐르는 도축 레일·칼질하는 일꾼, 먼 컨베이어 짐, 시체 산. 미리 칠한 빛 웅덩이·빛줄기·안개막. 수치 `config.js` `FACTORY_VISTA`, 그리기 `drawFactoryVista`(game.render) |
| `factory_foes.js` | 육포 공장 적의 개성 공격: 인간돼지(무리 시차·매달리기 — J 연타로 털기, L로 뜯어내 들기, 광분 · 지그재그 질주·박치기 도약·뛰어넘기·경련·전용 공격 차례·싸우는 중 화면 끝에서 더 기어 나옴), 도살꾼(4연속 난도질·도약 내려찍기), 해체꾼(갈고리로 끌어오기·식칼 던지기), 조련사(긴 사슬 휩쓸기·호루라기·낚아채기). `Enemy.prototype`에 AI를 붙이고 갈고리·사슬·식칼을 갱신·그림. 수치 `config.js` `FACTORY_FOES`, 무기방 V 키 = 공장 적 소환 순환, 테스트 `factory_enemies.js` |
| `factory_traps.js` | 육포 공장 함정(2026-12-02 '모든 화면에 함정 기믹'): 분쇄기 해치(바닥 철문이 경광등·덜컹 예고 뒤 열려 톱니 드럼 — 위에 선 적은 다짐육, 주인공은 크게 다쳐 튕김) · 고기 압착기(길을 가로지르는 머리 위 레일의 쇳덩이가 정거장마다 그림자·김 예고 뒤 내리찍음 — 바닥 컨베이어마다 하나, 찍힌 것은 다짐육·눌린 고기 판 조각(`spawnMeat`)이 되어 컨베이어로 흘러감) · 바닥 원형 톱(홈 불꽃 예고 → 톱날이 솟아 홈을 따라 달림). `stage.traps`에 들어감, 적이 죽으면 고어 보너스(다짐육·압착·톱질). 배치 `planFactoryTraps`(`factory.js` buildLayout 끝 — 파트의 `traps` + 위험 요소 없는 구간이 11 m를 넘지 않게 자동 채우기), 수치 `config.js` `FACTORY_TRAPS`, 무기방 U 키 = 함정 세우기 순환, 테스트 `factory_traps.js`·`factory_assembly.js` |
| `factory_floor.js` | 육포 공장 바닥 장식(판정 없음, 어떤 조립 배치에도 맞게 `lay`에서 자리 계산): 핏자국 맵에 미리 칠한 핏자국(묵은 얼룩·끈 자국·배수로 줄기·경사로 흘러내림 — `Stains.setBase`로 층을 옮길 때마다 다시 칠함, 공장 맵은 1층~2층을 한 번에 담게 높게), 피 웅덩이(`puddles.js` `puddleBlob` + 물 재질), 뼈·살점·내장·사슬·족쇄(잘린 발)·난간 사슬, 꼬챙이에 꽂은 인간돼지 머리(머리 모델 여러 번 그림), 무너지는 판 위 장식(판과 같이 떨어짐). 수치 `config.js` `FACTORY_FLOOR`, 그리기 `drawFactoryFloor`(game.render) |
| `factory_atmos.js` | [indoorvis] 육포 공장 분위기(판정 없음): 뒤쪽 띠 빈자리 약 30 m마다 훈연로(일렁이는 주황 문·걸린 인간 육포 실루엣·문 앞 빛 웅덩이·잘린 팔다리 땔감·그을음 연기·불티), 박자마다 김을 뿜는 배관, 바닥 배수구 김. 자리 `atmosSpots()`(바닥 장식이 비켜 감), 그리기 `drawFactoryAtmosFx`(`drawFactoryVista` 끝). 수치 `config.js` `FACTORY_ATMOS` |
| `nightclub.js` | [nightclub] 지옥 나이트클럽(거대한 고딕 성당 클럽, 무기방 O 키 = 시험 플레이): '사망유희'식 탑 조립 `assembleNightclub(seed)`·`buildLayout`(1층 신랑 → 계단탑 → 가운데 층 3~4개 무작위 → 꼭대기 앱스 보스, 층마다 5 m 위), 바닥 높이 `makeElev`(층·계단·런웨이 +0.9), 구조물 메시 `buildNightclubMesh`(돌 블록 벽·스테인드글라스·벽기둥·가고일·트러스·샹들리에·방 사이 아치 통로·계단 철문·앞 가시 난간 + 방 테마 장식 + 바깥 풍경 계단의 달밤 폐허 뉴욕, 빛나는 것은 'glow' 청크). 수치 `config.js` `NIGHTCLUB`·`NIGHTCLUB_ROOMS`·`NIGHTCLUB_PARTS`·`NIGHTCLUB_ASSEMBLY`·`NIGHTCLUB_WAVES`. 결정 `docs/art/nightclub/README.md`, 테스트 `nightclub_trial.js`·`nightclub_assembly.js`·`nightclub_shots.js` |
| `nightclub_lights.js` | [nightclub] 조명 `ClubLights`(stage.nightclub): 계단 철문 열기·핀 조명, 층 주인 입장 조명, 무빙 라이트 빛줄기·바닥 빛 웅덩이·점광원, 레이저, 미러볼, 업라이트, 유리 타일, 네온 밝기, 오르간 흰 역광·빛살·불꽃, 안개막 / 분위기 `setMood('party'|'alarm'|'boss'|null)`(자동 = 구역 잠김) / 광기 `addFrenzy` / **전기 바닥 공용 `spawnElectricZone(game, x, z, opt)`**(전류 폭탄도 이걸로) + 전기 쇠창살 `ShockGrate`. 수치 `NIGHTCLUB`·`NIGHTCLUB_TRAPS` |
| `nightclub_crowd.js` | [nightclub] 춤추는 관객: `Dancer`(팀 `neutral` — 공격 안 함, 모든 공격에 휘말림, 적 목록·구역 완료·펄리수 목표에서 빠짐, 맞으면 경련 뒤 다시 춤, 주인공 편이 죽이면 '관객 +1' 골드 + 숨은 집계 `run.stat.innocents` — 화면 표시 금지), 먼 군중 큐브 실루엣, 매달린 우리 공연자·우리 속 인간돼지, 춤 자세 `danceTargets`. 모델 `dancer_m`·`dancer_f`(없으면 임시 모델). 수치 `NIGHTCLUB_CROWD` |
| `nightclub_foes.js` | [ncfoes] 지옥 나이트클럽 적 AI(`NC_AI` → Enemy.prototype): 채찍 여전사 `ncwhip`(모히칸 연타·단발 멀리 '딱'·레게 내려치기/감아 당기기, 돼지 채찍질 → 광분 돌진, 주인공 감전 → 응징 연타) · 전류 폭탄수 `ncbomber`(포물선 폭탄 → 착지 예고 고리 → `spawnElectricZone`) · 애완돼지 `ncpig`(박치기 돌진) · 층 주인 여섯(`master: true`, 이름표 `Texts.setTags`: 문지기 관객 던지기·조련 대장 묶인 돼지 풀기·톱모델 런웨이 핀 조명·챔피언 밀어붙이기·쌍채찍·폭탄 연발). 자세 `ncPose`, 갱신·그리기 `updateNcFoes`/`drawNcFoes`/`fillNcFoes`. 수치 `config.js` `NIGHTCLUB_FOES`·`ATTACKS.nc*`·`ENEMIES.nc_*`, 무기방 E 키 = 소환 순환, 테스트 `nightclub_foes.js` |
| `nightclub_stage.js` | [nightclub] `level.js` Stage가 `opts.nightclub`이면 부름: 바닥·조명·관객·쇠창살·전투 구역 붙이기, 걷는 길 뒤 끝 넓히기(`LANE.zMin` → -4.4, 떠나면 되돌림) |
| `robotpark.js` | [robotpark] 뮤턴트 로봇 공장(챕터 5, 버려진 놀이공원을 개조한 공장, 무기방 **Home 키** = 시험 플레이 `game.labRobotPark`): 배치 `assembleRobotPark`(순서 고정 4구간 9구역 — 정문 광장 → 롤러코스터 조립 라인 → 관람차 광장 → 서커스 천막 격납고 보스, 웨이브의 아직 없는 적은 `rpEnemy`가 `ROBOTPARK_WAVES.fallback`으로 대체), `level.js` Stage가 `opts.robotpark`이면 `initRobotParkStage`(평평한 바닥 — [rpdress] 16 m 토막 `stage.rparkFloor`, 창고 줄 뒤는 안 만듦 · 배경·함정·소품·무기·전투 구역·바닥 컨베이어 `stage.beltAt`). 수치 `config.js` `ROBOTPARK`·`ROBOTPARK_WAVES`·`ROBOTPARK_CHAPTER`(보스는 잠정 `cyborg`), 테스트 `robotpark_trial.js`·`robotpark_shots.js` |
| `robotpark_levels.js` | [rplevels] 로봇 공장 높낮이: 지상 0 / 지하 −3.2 m (`stage.elev`, x로만) — 지하 정비 터널(48–84)·지하 범퍼카장(128.5–149.5, 뼈 무더기) + 양 끝 계단 경사로. 높이 함수 `makeParkElev`, 바닥 16 m 토막 `buildParkTerrain`(robotpark.js `floorColor` 사용, `stage.rparkFloor` — ParkScene.draw가 그림), 지하 껍데기 `buildParkLevels`(뒤 벽·기둥·천장 보·배관·작업등·옹벽·뼈 무더기), 배경 소품을 그 자리 높이로 `liftBuild`(정적 청크 — Chunks.add 감쌈)·`liftDraw`(매 프레임 그리기 — drawMesh 감쌈), 지하 어둡게·벽 뒤 가린 배경 빼기 `ParkLevelsFx`(`hideBehindWall`, liftBuild가 벽 뒤 그리드를 `underHide` 토막으로 따로 묶음). 함정(레일 낙하·곤돌라·범퍼카)은 `floorBase`를 더함. 수치 `config.js` `ROBOTPARK_LEVELS`, 테스트 `robotpark_levels.js` |
| `robotpark_scene.js` | [robotpark] 로봇 공장 배경(판정 없음, env.js 청크): 아치 정문('FUN PARK' 간판 + 'ROBOTS' 철판)·광대 로봇 마스코트 동상·매표소·회전목마·투광등 / 머리 위 코스터 레일·용접대·로봇 머리 선반 / 관람차 다리·프레스 탑·경품 가판대·천막·범퍼카장·망치 탑 / 천막 격납고(링 무대·반쯤 만든 거대 로봇·옥좌·바닥 서커스 링), 빛나는 것은 'glow' 청크. [rpdress] **고정 카메라 화면 위 끝(길 뒤 약 5~5.7 m, z -15 약 4.4 m) 아래에 모두 들어오게**: 뒤 배경 띠 `c.back`(공장 창고 줄 `sheds` + 가로지르는 롤러코스터 `coasterBack`, 청룡열차 자리 비움) · 부품 컨베이어 `partsBelt` · 로봇 팔 `robotArm` · 부품 통 · 조립 중 로봇 · 전구 간판 `marquee`(5×7 픽셀 글자 `drawText`) · 바닥 페인트·기름 얼룩 `groundDecor` · 구간별 앞 가장자리 `frontEdge`. 수치 `config.js` `ROBOTPARK.dress`. 움직이는 것 `ParkScene`(stage.traps에 들어감: 바닥 토막 `stage.rparkFloor` 그리기 · 도는 회전목마(말·몸통)·관람차(테 전구)·레일 위 흐르는 몸통·컨베이어 위 부품·컨베이어 살·용접 불꽃). 프레임 시간 `tools/tests/robotpark_perf.js` |
| `robotpark_traps.js` | [robotpark] 놀이시설 함정(`stage.traps`): 회전목마 휩쓸기 `SweepArm` · 레일 낙하 `RailDrop` · 청룡열차 `CoasterTrain`(용머리 5칸, 들린 내리막 레일이 내려온 뒤 질주 — 확인 `coaster_shots.js`) · 곤돌라 낙하 `GondolaDrop` · 무인 범퍼카 `BumperCars` (+ 압착 프레스는 `factory_traps.js` `MeatPress`). 모두 예고 뒤 작동, 주인공은 크게 다치고 적이 죽으면 고어 보너스(`GORE_BONUS.rp*`), 맞은 기록 `g.trapLog`. 수치 `config.js` `ROBOTPARK_TRAPS` |
| `chars_robotpark.js` | [rpfoes] 뮤턴트 로봇 공장(챕터 5 예정, `docs/art/robotpark/`) 적 모델: 뮤턴트 `mt_brawler`·`mt_welder`·`mt_brute`(1.4배)·`mt_skinny`·`mt_wrench`·`mt_remote`·`mt_riveter`(멍든 청보랏빛 얼룩 살·혹·종양·짝짝이 눈·송곳니·가죽 팬티·꿰맨 실밥·관자놀이 볼트 하나 — 로봇과 한눈에 구별되는 살덩이 [mutflesh], 연장은 손 격자에 구움), 로봇 `rb_skull`·`rb_drill`·`rb_drone`·`rb_horse`·`rb_scorpion`(자체 뼈대 `rig`, 잘린 면은 기름 색). AI가 쓰는 부위 안 지점 `RB_POINTS`. 확인 `tools/tests/robotpark_lineup.js` |
| `robotpark_foes.js` | [rpfoes] 로봇 공장 적 AI·고어(`game.js` 끝 `installRp`가 Enemy·Player·Game 프로토타입을 감쌈): 뮤턴트 `rpmutant`·로봇 `rprobot`, 리벳·기관총 탄, 드릴 벽 박힘, 드론 낚아채기(J 연타 탈출), 말머리 연료통 폭발, 조종기 명령·쓰러지면 로봇 정지, 로봇은 피 대신 기름 웅덩이·나사·불꽃(떨어진 머리 눈 깜빡임), 전갈 로봇(기수·빈 전갈 L/점프 탑승·J 꼬리·I 대쉬 + J 들이받기·K 점프·세게 맞으면 낙마·뮤턴트가 빈 전갈을 되찾음 — 고전 벨트스크롤 탈것 오마주, 테스트 `scorpion_ride.js`)·**하반신 파괴 공용 `lowerBreak`**(사람 몸은 상반신만 기어다님, 다리 달린 로봇은 주저앉음). 수치 `config.js` `ROBOTPARK_FOES`·`RB_GORE`·`ENEMIES.rp_*/rb_*`·`ATTACKS.rp*`, 무기방 T = 소환 순환, Shift+T = 빈 전갈, 테스트 `robotpark_foes.js` |
| `scorp_mate.js` | [scorpmate] 동료 전갈 로봇(펄리수 대신 데려갈 수 있음): 빈 전갈에 처음 올라타면 해금(`meta.unlocks.scorpionMate`, main.js 훅 `onScorpUnlock`) → 아지트 펄리수 창에서 고름(`meta.mate`, `meta.js` `mateOf`) → `makeBot`이 `ScorpMate`(Companion 상속) 생성. 혼자 꼬리 휘두르기(`ATTACKS.scTailMate`, 적만 맞음 → `lowerBreak`), 옆에서 L 탑승(robotpark_foes.js `mountScorp`·`rideUpdate` 재사용, `rpMate` 표시로 빈 전갈이 되지 않음), 다운·자가 수리는 펄리수 규칙. 펄리수 전용(말풍선·구조·도발·캐딜락 뒷좌석)은 건너뜀. 수치 `SCORP_MATE`, 무기방 Z = 동료 바꾸기 · Shift+Z = 해금 초기화, 테스트 `scorpion_mate.js` |
| `cavern.js` | [cavern] 챕터 6 '대공동' 길 연출 시험장(무기방 **End 키** = '대공동 시험장' 시작, 시험장 안에서 End = 다음 장치로 순간이동, Shift+End = 웅덩이 감전 시험): 지상 0 → 지하 26 m를 일곱 가지로 오르내림 — ① 무너진 고속도로 경사로 ② 화물 엘리베이터 ③ 멈춘 에스컬레이터 오르막 ④ 짧은 낭떠러지 → 폭포 웅덩이 ⑤ 기울어진 지붕 오르막 ⑥ 무너지는 지붕 미끄럼 ⑦ 둥지 리프트. 길 배치 `cavernLayout`(`CAVERN.path`), 높이 `makeCavernElev`(엘리베이터 자리는 판 높이, 도착 전 출구 철문은 벽), 바닥 16 m 토막·암벽·쓰러진 마천루·폭포·황금빛 `CavernScene`, `initCavernStage`(level.js Stage가 `opts.cavern`이면 부름 — `stage.elev`·`voidAt`·`zRange(x, actor)`·`wadeAt`·`beltAt`·`onSpawn`·`deepY`), 장치 자리 `CAVERN_SPOTS`. 본 게임 챕터 흐름에는 아직 안 넣음. 수치 `config.js` `CAVERN`·`CAVERN_BIOME`, 테스트 `cavern_path.js` [cvzones] 전투 구역 10개 `cavernZones`(`config.js` `CAVERN_ZONES` — 웨이브·등장 방식 `enter`: left·right·drop 천장에서·water 물속에서 일어남, `cavernEnter`), 고철 짐승 자리 `@beast`는 임시로 `CAVERN_ZONES_BEAST`, 테스트 `cavern_zones.js` [cvart] 배경은 컨셉아트(`docs/art/chapter6/concept/po_*_r1·r2.webp`) 기준: 열린 구간(`CAVERN.vista.open`)은 바닥 뒤 끝을 `edgeZAt`까지만 깔고 먼 풍경을 보여 줌, 암벽은 `vista.walls` 구간에만 (둥지 암벽엔 발톱 자국). [cvmood] 깊이별 조명 무드 `applyMood`(카메라 x·엘리베이터 진행으로 `CAVERN.mood.keys` 사이를 섞어 stage.biome에 씀, 불빛 종류 `CAVERN.mood.lamps`). |
| `cavern_ruin.js` | [cvruin] 대공동 폐허 바닥(판정 없음): 바닥 윗면 0.25 m 칸 색 `ruinColor`(금·흙먼지·패인 구멍·그을음·피·끊긴 차선·빠진 타일 — `cavern.js` buildTerrain이 부름), 잔해 `buildCavernRuin`(부스러기·들린 판+철근·앞 끝 덩어리). 수치 `config.js` `CAVERN.ruin` |
| `cavern_devices.js` | [cavern] 대공동 움직이는 장치(`stage.traps`): 엘리베이터 `Lift`(올라서면 출발 → 천천히 출발·도착, 판 위 몸·조각을 실어 나름, 화물은 전투 구역 — 내려가는 동안 위에서 적이 뛰어듦, 난간 밖으로 날아간 적은 승강로 추락 골드), 굴러오는 드럼통 `RollingDrum`·`DrumChute`(에스컬레이터 위에서 굴러 내려옴, 맞으면 쓰러짐, 쳐서 부숨, 깔려 죽은 적은 드럼통 볼링 골드), 웅덩이 `Pool`(낭떠러지 낙하는 추락사 아님, 물보라·물살, 물속 이동 느림 `stage.wadeAt`, 전기 바닥이 닿으면 웅덩이 전체 감전 — `spawnElectricZone` 직사각형), 미끄럼 `SlideFx`(잔해 낙하·떨림). 수치 `CAVERN.lift`·`drums`·`pool`·`slide`, 고어 보너스 `GORE_BONUS.cvDrop`·`cvDrum`·`cvShock` |
| `cavern_strata.js` | [cvstrata] 화물 승강로 오른쪽(x 106–130)의 잘린 지층 절벽(판정 없음): 위 = 최근 → 아래 = 시작 — 지표(배관·차) · 탈선한 지하철 · 내려앉은 건물 층 · 충격 덩어리와 굳은 사람들 · 용이 뚫은 굴(금빛 비늘·발톱 홈) · 뼈와 금맥. `paint(u, y, hv)` → [색, 들어간 깊이], `buildStrata(band)`(4 m 띠, 겉껍질만 채움). 수치 `config.js` `CAVERN.strata` |
| `cavern_weather.js` | [cvrain] 대공동 비와 번개(판정 없음): `CavernWeather` — 카메라 둘레 빗줄기·바닥 물방울(세기 `rainAt(x)`), 6~14초마다 먼 하늘 번개 줄기 + 번쩍임 `flash`(cavern.js `applyMood`가 빛·안개에 더함). 가벼운 화면은 빗줄기 줄임. 천둥소리는 아직 없음(승인 필요). 수치 `config.js` `CAVERN.rain` |
| `cavern_puddles.js` | [cvpuddle] 대공동 바닥의 넓은 빗물 웅덩이(판정 없음): 높이가 일정한 구간마다 그 바닥 높이에 `puddles.js` `puddleBlob`으로 칠함, 비 세기(`rainAt`)만큼 많이·크게, 엘리베이터·폭포 웅덩이·비탈·열린 바닥 끝은 피함. 반사는 웅덩이 높이 기준(`gl.js` `mirrorY0`), 그리기 `game.drawPuddles`(CavernScene.draw가 바닥 다음에). 수치 `config.js` `CAVERN.puddles` |
| `cavern_wrecks.js` | [cvwreck] 대공동의 부서지고 뒤집힌 자동차·트럭(터지지 않음): 승용차(`env_models.js` `paintCar`)·트럭(`srcTruck` — box·tanker·trailer·cab)을 돌려 다시 뽑는 `carAt`(뒤집힘 지붕 눌림·휨·기울기·옆으로 누움·처박힘·겹침·트럭 tip). 걷는 길 끝에 걸친 승용차는 `cavernWreckSolids`가 `stage.solid` 칸(올라설 수 있음), 트럭은 길 뒤 멀리 장식만. 수치 `config.js` `CAVERN.wrecks` |
| `cavern_vista.js` | [cvart] 대공동 먼 풍경(판정 없음, 길 뒤 z −34~−112): 폐허 마천루 층(`layers`, 멀수록 안개색·값싼 창 줄)·천장에 거꾸로 매달린 빌딩(`hang`)·끊어진 고가도로(`bridges`)·먼 암벽·폭포(금빛 포함, 물줄기 입자)·녹은 황금 강·먼 바닥·안개막. 안개는 정점색에 미리 섞음(`tone`), 높이는 화면 띠 비율(`atBand` — 고정 카메라의 위 끝·바닥 끝 광선으로 계산)이라 항상 화면 안. 64 m 토막, 빛 계산 없이 그리고 카메라 높이의 `follow`(0.88)배만 따라감. `buildCavernVista`/`drawCavernVista`(CavernScene.draw). 수치 `config.js` `CAVERN.vista` |
| `cavern_dress.js` | [cvart] 대공동 장면 장식(판정 없음, 걷는 길 뒤 z < −3.6 또는 앞 끝 낮게): 열린 바닥 끝 부서진 콘크리트(`edgeZAt`), 경사로 뒤집힌 버스·차·휜 가로등·불타는 드럼통, 화물 승강로 양옆 잘린 사무실 층(사각형 면으로 만든 가구 — 4 m 높이 띠 `bands`, 카메라 근처만 그림)·철골·케이블, 바닥 화살표·뒤 고가도로, 물가 바위·폭포 물줄기 판·반쯤 잠긴 차·빌딩, 떠다니는 시체 `corpseMesh`·널빤지 `plankMesh`, 지붕 실외기·물탱크·환기구, 둥지 황금 더미·웅덩이·금·거대 해골·갈비뼈·뼈 손·사람 해골, 발톱 자국 자리 `clawAt`. 움직이는 것(불꽃·먼지·반짝임·시체·널빤지)은 `cavern.js` `drawDressFx`. 수치 `config.js` `CAVERN.dress` |
| `chars_lizard.js` | [lizard] 트리플 골든 드래곤의 직접 부하 황금 리자드맨 모델(chars_hd.js `assemble`, 원화 `docs/art/chapter6/lizard/lizard_b.webp` 짐승형): 몸통 격자에 긴 꼬리·등 가시를 구움(몸통과 같이 돎), 머리(주둥이·이빨·뿔·볏), 세 발톱 손·새 발. `lz_warrior`·`lz_spear`(손에 창, 등에 투창)·`lz_spitter`(빛나는 목 주머니)·`lz_guard`(큰 체형, 둥근 비늘 방패 = `ownShield` → 맨홀 안 그림, 철퇴 꼬리). 확인 `tools/tests/lizard_lineup.js` |
| `lizard_foes.js` | [lizard] 리자드맨 AI(`installLz(Enemy)` — game.js 끝): ai 'lizard'(`def.lz`) — 발톱 전사(할퀴기·등 뒤면 꼬리 휩쓸기 `spin`), 창잡이(창 길이 유지·찌르기·물러나 투창), 불침쟁이(포물선 불침 → 예고 고리 → 불바다, 적도 탐), 비늘 방패 수호병(방패 막기·밀치기·돌아서서 꼬리 철퇴 + 충격파, 점프로 피함). 날아가는 것·불바다 `updateLzFoes`/`fillLzFoes`, 자세 `lzPose`. 수치 `config.js` `LIZARD`·`ATTACKS.lz*`·`ENEMIES.lz_*`, 무기방 **PageDown** = 소환 순환, 테스트 `tools/tests/lizard_foes.js` |
| `chars_beast.js` | [beast] 중립 중장갑 '고철 짐승' 모델(chars_robotpark.js `rig` 재사용, 원화 `docs/art/chapter6/beast/beast_a.webp`): 앞으로 웅크린 넓은 쇳덩이 혹 몸통(차 앞머리 얼굴·뼈 엄니 범퍼·빨간 눈), 턱 밑 6연장 기관총 둘(handF·handB), 머리 = 미사일 상자, 등 빨간 연료통·굴뚝, 뒤로 꺾인 새다리. 다른 로봇과 실루엣이 겹치지 않게(사용자 요청). 무기 위치 `BS_POINTS`. 확인 `tools/tests/beast_lineup.js` |
| `scrap_beast.js` | [beast] 고철 짐승 AI(`installBeast(Game, Enemy)` — game.js 끝): ai 'beast'(`def.beast`), 누구 편도 아닌 난전(가까운 아무나 노림, 공격이 적도 맞힘 → 맞은 적 `bsGrudge`로 짐승에게 덤빔 — `pickTarget` 감쌈, combat.js `tryHits` 예외 `brawl`), 슈퍼아머(`hitGuard`), 쌍기관총(따라오며 난사)·유도 미사일·발 구르기(쓰러진 몸 짓밟기)·범퍼 돌진, 체력 50% 과열(`BEAST.rage`), 두꺼운 장갑(`dmgTakenMul` = `BEAST.armor`)·연타 떨쳐내기(`BEAST.shrug`), 무기방에서도 챕터 6 체력(`BEAST.lab`), 화면에 있으면 보스 체력바(main.js), 등 연료통 약점(`onDamage` 감쌈 → `tankBoom`), 쓰러지면 폭발. 탄·미사일 `updateBeast`/`fillBeast`. 수치 `config.js` `BEAST`·`ATTACKS.bs*`·`ENEMIES.scrap_beast`, 무기방 **Insert** / Shift+Insert(졸개 무리와 같이), 테스트 `tools/tests/scrap_beast.js` |
| `chars_dragon.js` | [tgdragon] 최종 보스 트리플 골든 드래곤 모델(원화 `docs/art/chapter6/ch6_boss4.webp`): 몸통 격자에 앞발톱·꼬리·등 가시, 목 둘 = armF/armB(−y 방향), 위 머리 둘 = handF/handB(+x = 머리 위), 고간 머리 = head(+x = 앞), 다리 legF/legB·shinF/shinB. 날개는 따로 `dragonWings(r)` → boss_dragon.js `drawTgdFx`가 몸통 행렬에 붙여 퍼덕임. 입·날개 뿌리 지점 `TGD_POINTS`, 치수 `TGD_DIM` |
| `boss_dragon.js` | [tgdragon] 트리플 골든 드래곤 AI(`installTgd(Game, Enemy)` — game.js 끝): 단계 `e.tg.ph` intro → sky(하늘 브레스·불덩이·급강하, 0.1배) → 천장에서 떨어지는 폭탄 드럼통을 던져 날개 `wingHits`번 → fall → down(멍함) → rise → ground(물기·부채꼴 브레스·고간 물기·꼬리·발 구르기, 비늘 `armor`배 · 고간 머리 `crotch` 다 들어감 → 고통 `pain` 휘청·주저앉음) → 체력 50% 격노(포효·리자드맨 호출 → sky2 + 녹은 황금 폭포 → rage). 피해 배수는 `onDamage` 감쌈(`tgDamage` — 깎인 만큼 체력 되돌림), 슈퍼아머 `hitGuard`, 위 머리만 절단 `severPart`. 불덩이·불바다·드럼통·황금 폭포 `updateTgd`/`fillTgd`, 날개 `drawTgdFx`, 확인용 횟수 `g.tgLog`. 수치 `config.js` `TGD`·`ATTACKS.tg*`, 무기방 **Delete** / Shift+Delete(땅부터 · 격노), 테스트 `tools/tests/tgd_boss.js` |
| `puddles.js` | 얕은 물웅덩이 (바이옴별 `BIOMES[*].puddles`, 물 재질은 `gl.js`) |
| `env_models.js` | 도심 소품·차 고밀도 모델 |
| `nyc.js` | 폐허 뉴욕 거리(도심 바이옴): 0.2m 복셀 외벽, 영어 간판, 바랜 도로, 거리 장식, 반투명 안개막 |
| `sfx.js` | WebAudio 합성 효과음. 타격음은 '강화2'(`SOUNDS3`, 기본값, 수치 `config.js` `SFX3`) — 무기방 [ 키로 예전 `SOUNDS`·강화 `SOUNDS2`와 비교. 히트스톱·떨림·화면 밀림은 `config.js` `HITFEEL`(무기방 ] 키로 예전 방식과 비교). 파일 효과음 재생기 `sample()`(+ `config.js` `SFX_SAMPLES`)는 있으나 생성 효과음은 사용자 반려로 꺼져 있음. 사용자가 직접 골라 준 녹음(폭발·타격·화염·샷건)은 `fileSfx()`(+ `config.js` `FILE_SFX`)로 씀 — 타격 계열은 `recHit()`(무기방 / 키, 본 게임 기본 켬). **Claude는 소리를 들을 수 없으니 새 소리는 사용자가 무기방에서 싸우며 승인한 뒤에만 기본값으로** |
| `gunsfx.js` | [gunsfx][elecsfx] 총소리·전기 소리: 종류별 후보(`config.js` `GUN_SFX`·`ELEC_SFX`, 파일 `audio/sfx/gun/`·`elec/`, 'old' = 예전 · 'f1~' 녹음 · 'synth' 합성). 총은 쏘는 쪽이 `game.gunSfx(kind)`(리벳·기관총 `robotpark_foes.js` fireShot, 보스 회전포 `boss_mutant.js` gunTick, 탄 맞음), 총열 '위잉'·전기 바닥 '파직·지지직'·쇠창살·전류 폭탄·여왕 철구·**감전 공용(shockT가 새로 생기면 — 주인공은 큰 빠지지직 + 경직 동안 지글 + 떨리는 신음)**은 매 프레임 `gunElecTick`이 살핌. 동시 재생·화면 밖 감쇠, 미리 듣기 렌더 `renderPreview`. 무기방 Shift+1~4/6~9 순환(저장 `pq_gunsfx`·`pq_elecsfx`), Shift+5/0 들어 보기, 테스트 `gun_sfx.js`·`elec_sfx.js` |
| `scream.js` | 비명 장치: 적이 상황별 비명(맞음·팔다리 잘림·머리 날아감·죽음·불 패닉·낭떠러지·보스 최후). 비명 재료를 재생 속도·자르기·떨림으로 바꿔 여러 목소리로. 수치 `config.js` `SCREAM`, 무기방 ; 키 |
| `music.js` | 배경 음악 재생(`playMusic`/`stopMusic`, M 키 음소거 연동, 사파리용으로 미리 허락받은 재생기 2개를 돌려 씀). 곡 목록·장면별 연결(지역·보스·결과·보너스·아지트)은 `config.js` `MUSIC`, 파일은 `static/game/audio/bgm/` (효과음 파일은 `audio/sfx/`, 규칙은 `audio/README.md`) |
| `touch.js` / `input.js` | 모바일 터치 UI(휴대폰에서만) / 키보드 입력 |

## 작업 규칙
- 수치는 `config.js`에 상수로 두고 한국어 주석으로 의미를 적는다.
- 문법 검사: `node --check`는 .js를 CommonJS로 보므로 **.mjs로 복사해서 검사** (`cp x.js /tmp/chk.mjs && node --check /tmp/chk.mjs`).
- 변경 후 Playwright 테스트(`tools/tests/`)로 검증하고 스크린샷을 직접 확인한다. 특히 `full_run.js`(전체 진행)는 항상 통과해야 함.
  - 이 클라우드 환경엔 Playwright가 전역 설치돼 있음: `cd tools/tests && NODE_PATH=$(npm root -g) node full_run.js`.
  - 테스트 브라우저는 그래픽카드가 없어 자동으로 가벼운 화면으로 돈다. 고품질 화면 확인용 스크린샷은 `page.addInitScript(() => { window.__forceHQ = true; })` (예: `char_lineup.js`, `biome_shots.js`, `nyc_stage.js`). 느리니 짧게.
- 그래픽 기준: 목표 화면 `docs/art/target_ingame.webp` + 참고 이미지 `docs/art/ref/` 7장. 캐릭터는 실루엣만으로 구별돼야 하고, 장애물은 그 자리에 있을 이유가 보여야 한다. 카메라는 바꾸지 않는다.
- 커밋 메시지는 영어 한 줄 요약 + 필요하면 본문.
- **그림·소리 경로**: CSS `url()`은 `style.css` 기준(`img/...`), HTML·JS는 `index.html` 기준. 타이틀·음악을 바꾸면 실제 웹 주소 구조로 여는 `title_screen.js`·`music_title.js`를 돌릴 것 (다른 테스트의 가상 주소는 경로 실수를 못 잡음). 반영 뒤 실제 웹(https://ojiking.github.io/PixelQuest/static/game/)을 직접 열어 확인하면 확실함.
- 스테이지 클리어 뒤에는 결과 화면(STAGE CLEAR!!)이 있어 Enter 두 번이 필요 — 새 테스트에서 잊지 말 것 (`full_run.js`의 `passTally`).
- 인수인계·현재 상태·다음 할 일은 `docs/HANDOFF.md`.
- 무기방 버튼·B 키는 개발자 모드(주소 `?dev=1`, 저장 `pq_dev`, 자동 테스트는 늘 켜짐)에서만 보임 — 테스터에게 숨김.
- **개발자 챕터 선택**(`[devch]`, 개발자 모드에서만): 타이틀·아지트의 `챕터 선택 [1~6]`(4 = 지옥 나이트클럽 + 여왕, `run.nightclub` · 5 = 뮤턴트 로봇 공장, `run.robotpark` [robotpark] · 6 = 대공동(만드는 중, `run.cavern` — 개발자 챕터 선택으로만, 보통 판의 챕터 6은 그대로) [cavern])과 쓰러짐 화면 `이 챕터부터 다시`. 건너뛴 챕터 보상(특성·시작 무기·적 강화)은 `config.js` `DEV_CHAPTERS`·`game.startDevChapter`. 일반 모드는 아무 변화 없어야 함 — 바꾸면 `dev_chapters.js`로 확인.
- **전투 시스템을 바꾸거나 새로 넣으면 무기방(개발자 전용 실험실)에서도 똑같이 동작해야 한다.** 사용자가 무기방에서 시스템을 실험함. 필요하면 무기방 옵션(`main.js`의 `renderLabUI`/`labOption`, 숫자키)에 바로 시험할 수 있는 버튼을 추가한다 (예: 4번 = 즉시 광폭).
