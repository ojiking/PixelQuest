# 벨트스크롤 액션 — 기획·난이도·밸런스·반복 플레이 조사 (참고 문서)

- 작성: 2026-12-08 (Claude 조사, 웹 검색·원문 읽기)
- 쓰임새: 나중에 쓸 **밸런스 기획서**(`docs/plans/`)의 근거. 이 문서는 바로 고칠 것을 정하지 않음 — [planfirst] 순서대로 기획서 → 사용자 검토 → 무기방 시험 → 본 게임.
- 표기 규칙: 숫자 옆 **[원문]** = 강연 자료·개발자 글에서 직접 확인, **[2차]** = 리뷰·위키·기사 요약에서 확인(원문 미확인), **(추정)** = 출처가 약하거나 우리가 해석한 값. 출처 없는 주장은 적지 않았다.
- 한계: GDC Vault 영상 대부분은 유료라 **공개된 슬라이드·기사 요약**으로만 확인했다. 스트리트 오브 레이지 4(SoR4) 전용 GDC 강연은 찾지 못했다(개발자 인터뷰·블로그 글로 대신함).

---

## 0. 요약 (한 화면)

1. **동시에 때리는 적의 수를 시스템으로 묶는다.** 갓 오브 워(2018)는 '공격 토큰' 풀(예시 14개, 적 종류마다 차지하는 수가 다름), 킹덤 오브 아말러는 '격자 용량 12 / 병사 4·트롤 8', 다크 메시아는 '한 무리에서 붙어 싸우는 적 최대 2'. 그리고 **난이도는 적 체력보다 이 풀의 크기로 조절**했다. → 우리 `AGGRO.tokens`(지금 3)를 난이도·챕터·체형별 '무게'로 확장할 여지.
2. **예고(텔레그래프)는 길고 분명하게, 화면 밖 위협도 알려 준다.** TLOU2는 전작보다 예고를 길게, 갓 오브 워는 화면 밖에서 공격해 오는 적을 빨간 화살표로.
3. **플레이어에게 유리하게 '속인다'.** 데드 셀은 판정·입력을 너그럽게 해서 "조작은 어렵지 않게, 어려움은 설계에" 두었고, 슈레더의 복수는 "타격 판정을 더 너그럽게", SoR4는 **위아래로 움직일 때 주인공의 깊이 판정을 줄여** 피하기 쉽게 했다. → 우리 [hitassist]와 같은 방향(사용자: 히트박스가 빡빡하면 안 됨).
4. **강한 수에는 되찾을 수 있는 비용을.** 파이널 파이트는 광역 필살기가 체력을 깎았고, SoR4는 깎인 체력을 **맞지 않고 때리면 되찾게**(맞으면 영영 잃음) 바꿔 공격적인 플레이를 부추겼다.
5. **긴장과 쉼의 박자.** 레프트 4 데드 'AI 디렉터': 쌓기 → 절정 3~5초 유지 → 가라앉기 → 쉼 30~45초. 슈레더의 복수: 한 스테이지 10분 미만(보스 포함).
6. **초심자는 '대가 있는 도움'으로 끝까지.** SoR4: 판을 다 잃으면 목숨·별 필살기를 더 받고 다시(점수 깎임) — "모두가 캠페인을 끝낼 수 있게". 하데스: 갓 모드(받는 피해 20% 감소에서 시작, 죽을 때마다 +2%, 최대 80%). 셀레스트: 세부 어시스트(속도·무적·건너뛰기) + 낙인 없는 문구.
7. **숙련자에겐 '골라서 어렵게' + 보상.** 하데스 '형벌의 계약'(Heat), 데드 셀 '보스 세포'(5단계 — 단계마다 회복 줄이기), SoR4 매니아 난이도(=사실상 NG+) + 난이도·캐릭터별 점수 가산.
8. **반복 플레이 = 점수·랭크·도전 과제·분기·빌드·해금.** SoR4 생존 모드(무작위 웨이브 + 특성 고르기 + '저주받은 특성' + 고무줄 등급 조정), 던전 앤 드래곤 SOM(갈림길·숨은 방·캐릭터별 엔딩), 슈레더의 복수 스토리 모드(스테이지마다 도전 3개 → 레벨업).

---

## 1. 원칙 목록

각 원칙: **내용 / 근거 게임 / 출처 / 우리 게임에 적용할 점**.

### P1. 동시에 공격하는 적 수를 '토큰(차례)'으로 제한한다
- **내용**: 많은 적이 화면에 있어도 '지금 때리러 오는 적'은 몇 명뿐이고, 나머지는 거리를 두고 맴돌며 압박만 준다. 영화 속 '쿵후 원(Kung-Fu Circle)' — 한 명씩 덤비는 장면 — 에서 이름이 왔다.
- **근거**:
  - *킹덤 오브 아말러: 레커닝* — "경험이 적은 플레이어는 동시에 공격하는 적 수에 압도되므로, 이런 게임은 보통 한 번에 한 명만 공격하게 제한한다." 다만 1명 제한은 빠른 전투엔 너무 빡빡해서, 주인공 둘레 8칸 격자 + **격자 용량**(누가 붙을 수 있나)과 **공격 용량**(어떤 공격을 동시에 쓸 수 있나)으로 바꿈. 예시: 주인공 격자 용량 12, 병사 무게 4, 트롤 무게 8 → 트롤 1 + 병사 1이면 꽉 참 **[원문]**.
  - *갓 오브 워(2018)* — 적마다 '공격성 점수'(① 경직 중이 아닌가 ② 종류별 우선순위 ③ 플레이어가 겨누고 있나 ④ 화면 안/밖·각도·거리)를 매겨 정렬, **고정된 토큰 풀**(예시 14개)에서 차례로 나눠 줌. 적 종류마다 차지하는 토큰 수가 달라 큰 적은 많이 차지함. 풀이 바닥나면 나머지는 '비공격 상태'로 뒤에서 대기 **[원문]**.
  - *다크 메시아 오브 마이트 앤 매직*(1인칭 근접) — 해결책은 "토큰 시스템. 한 무리에서 붙어 싸우는 적은 2명 이하" **[원문]**.
- **출처**: Michael Dawe, "Beyond the Kung-Fu Circle", *Game AI Pro* 28장 — http://www.gameaipro.com/GameAIPro/GameAIPro_Chapter28_Beyond_the_Kung-Fu_Circle_A_Flexible_System_for_Managing_NPC_Attacks.pdf · Mihir Sheth, GDC 2019 슬라이드 — https://media.gdcvault.com/gdc2019/presentations/Sheth_Mihir_EvolvingCombat.pdf · Raphael Colantonio, GDC 2007 슬라이드 — https://media.gdcvault.com/gdc07/slides/S3736i1.pdf · 개념 정리: TV Tropes "Mook Chivalry" — https://tvtropes.org/pmwiki/pmwiki.php/Main/MookChivalry
- **적용**: 우리는 이미 `AGGRO.new.tokens = 3`(예전 2), 인간돼지 전용 `tokens: 4`(광분 +2), 돼지 `tokens: 2`를 따로 둠. 개선 여지 — ① 토큰을 **'무게'**로(큰 체형·보스 졸개·리자드맨 수호병은 2칸) ② **원거리·바닥 예고 공격(전류 폭탄·불침·리벳총)도 별도 풀**(아말러의 '공격 용량'처럼) — 지금은 근접만 묶여 있어 챕터 4~6의 원거리가 겹치면 한꺼번에 쏟아질 수 있음(추정, 측정 필요) ③ 난이도·자비 규칙(P10)은 이 풀 크기로 조절.

### P2. 난이도는 '적을 약하게'보다 '공격 기회·압박'으로 조절한다
- **내용**: 적 체력·공격력은 그대로 두고, 동시 공격 수·공격 종류의 상한을 바꾸면 적 하나하나의 세심한 밸런스를 해치지 않고 난이도가 바뀐다.
- **근거**: 아말러 — 난이도가 오르면 격자·공격 용량을 키움("개별 적의 무게는 그대로") **[원문]**. 갓 오브 워 — 토큰 값을 "난이도별로 바꿔 전체 공격성을 올리거나 내림" **[원문]**. SoR4 — 4인 플레이에선 적이 덜 아프게 때림, 누가 죽으면 밸런스가 다시 맞춰짐 **[2차]**. 슈레더의 복수 — 사람 수에 따라 난이도가 바뀜 **[2차, 개발자 인터뷰]**.
- **출처**: 위 Game AI Pro·GoW 슬라이드 · GoNintendo(SoR4 모드·어시스트) — https://gonintendo.com/stories/360195-streets-of-rage-4-s-modes-assist-options-and-more-detailed · Megavisions PAX East 2022 Frédéric Gémus 인터뷰 — https://www.megavisions.net/pax-east-2022-interview-with-frederic-gemus-on-designing-tmnt-shredders-revenge/
- **적용**: 우리 챕터 곡선 `CHAPTER = { enemyHp: .25, enemyPow: .12 }`(챕터마다 체력·공격력 가산)만으로 올리면 후반이 '스펀지 + 한 방'이 되기 쉬움. 후반 난이도의 일부를 토큰 수·공격 간격(`AGGRO.cool`)·예고 길이로 옮기는 안을 기획서에서 비교할 것.

### P3. 공격 예고는 충분히 길고, 플레이어가 반응할 시간을 준다
- **내용**: 예고(준비 동작·소리·바닥 표시)가 없거나 짧으면 '억울한 피해'가 된다. 여럿이 덤비는 장르일수록 예고가 더 중요하다.
- **근거**: 다크 메시아 — "사람들이 AI에 반응해 전술을 쓸 시간이 없었다" → 준비 동작 애니메이션을 다시 만듦("1인칭 근접의 핵심 요소") **[원문]**. TLOU2(Allen Chou, GDC 2021) — 전작보다 **더 길고 분명한 예고**를 넣어 들어오는 공격을 알아보게 함 **[2차, 기사 요약]**. 갓 오브 워 — 갓 오브 워 슬라이드의 '쿵후 영화' 비유처럼 공격하는 적은 앞에서, 나머지는 뒤에서 기다림 **[원문]**.
- **출처**: Colantonio 슬라이드(위) · Game Developer 기사 "How Naughty Dog defined melee attacks…" — https://www.gamedeveloper.com/design/how-naughty-dog-defined-melee-attacks-and-behaviors-in-i-the-last-of-us-part-ii-i- · 슬라이드 — https://media.gdcvault.com/GDC+2021/Melee+AI+in+The+Last+of+Us+Part+II.pdf
- **적용**: 프레임 숫자는 공개 자료에서 찾지 못함 → **우리 기준을 우리가 정해야 함**. 기획서에 '적 종류별 예고 시간(startup) 표'를 만들고, 초심자 기준 최소값(예: 근접 0.4초 이상, 바닥 예고 0.8초 이상 — **추정, 측정으로 정할 값**)을 두자. 자동 봇 보고서(`docs/balance/playtest_baseline.md`)에서 '쓰러짐 첫 원인'이 돌격 헬멧·전류 폭탄수·방패병 같은 예고형 적이었음 — 예고가 읽히는지부터 확인.

### P4. 화면 밖 위협을 알려 주되 정보 과잉은 피한다
- **내용**: 카메라 밖에서 맞으면 억울하다. 화면 밖 적이 공격 중이면 표시하고, 그 표시가 정면 위협에서 시선을 뺏지 않게 한다.
- **근거**: 갓 오브 워 — 화면 가장자리 번쩍임은 '피해 표시'로 오해받아 실패, 주인공 둘레를 도는 화살표로 바꿈. **빨강 = 들어오는 공격, 흰색(은은하게) = 근처 대기 중인 적, 보라 = 원거리**. 또 화면 밖으로 나간 적은 마지막에 본 사분면에 머물게 해 '머릿속 지도'를 만들게 함 → 플레이 테스트에서 공격적으로 싸우는 자신감이 늘었음 **[원문]**.
- **출처**: Sheth GDC 2019 슬라이드(위) · GDC Vault 페이지 — https://gdcvault.com/play/1026423/Evolving-Combat-in-God-of
- **적용**: 우리는 고정 옆 카메라라 화면 밖 문제는 작지만, **보스 줌아웃·화면 끝에서 들어오는 적(인간돼지·대공동 낙하·물속 등장)**, 화면 밖 원거리(리자드맨 투창·폭탄)에는 화면 끝 작은 표시가 쓸모 있을 수 있음. 단 [uipulp] 색 규칙(원색 금지)과 '큰 글씨 금지'를 지킬 것.

### P5. 판정·입력은 플레이어 편으로 '속인다'
- **내용**: 어려움은 조작이 아니라 설계(적 구성·결정)에서 와야 한다. 판정을 너그럽게 하면 '내가 잘했다'는 느낌이 커진다.
- **근거**: 데드 셀(Sébastien Bénard, GDC 2019 "What the F*n!?") — 플레이어 편으로 '치트'하고 삶을 쉽게 해 준 것이 오히려 화내며 끄지 않는 하드코어 게임을 만들었다; 낭떠러지·착지에서 몇 픽셀 모자라도 허용, 공격 방향 돌리기·자동 조준, "조작에 도전은 필요 없다" **[2차, 기사 요약]**. 슈레더의 복수 — 옛 TMNT의 정확한 줄맞춤 장벽을 없애려 "타격을 더 너그럽게" **[2차]**. SoR4 — 위아래로 움직일 때 **주인공 판정의 깊이가 줄어** "피하고 싶을 때 정말 피할 수 있다"(Jordi Asensio) **[원문 인터뷰]**. 다크 메시아 — 거리 감각 문제를 못 풀어 적 판정을 키움("충분히 가까우면 맞은 걸로") **[2차]**.
- **출처**: Game Developer 영상 소개 — https://gamedeveloper.com/design/video-how-cheating-and-making-player-life-easier-helped-i-dead-cells-i-shine · 게임워치 정리(일본어) — https://game.watch.impress.co.jp/docs/news/1176126.html · Game Developer "Deep Dive: Shredder's Revenge" — https://www.gamedeveloper.com/design/deep-dive-how-tmnt-s-shredder-s-revenge-was-built-from-nostalgia-and-new-ideas · PlayStation Blog SoR4 인터뷰 — https://blog.playstation.com/2020/04/30/streets-of-rage-4-how-three-studios-revived-a-legendary-series/ · Game Developer (Colantonio) — https://www.gamedeveloper.com/pc/gdc-arkane-s-colantonio-takes-on-first-person-melee
- **적용**: 우리 [hitassist](공격 쪽 너그러움)는 이미 같은 방향. **반대편 — 맞는 쪽 판정**도 볼 것: SoR4처럼 '라인 이동 중엔 주인공 피격 깊이를 줄이는' 안은 [tghint] "용 판정 넓히지 말 것"과 충돌하지 않음(공격 판정이 아니라 회피). 기획서 후보.

### P6. 강한 수에는 비용을, 그 비용은 '되찾을 수 있게'
- **내용**: 둘러싸였을 때 쓰는 광역기(위기 탈출)는 공짜면 남발되고, 비용이 영구적이면 안 쓰게 된다. 되찾을 수 있는 비용이 공격적인 플레이를 부른다.
- **근거**: 파이널 파이트 — 광역 필살기가 맞힐 때 체력을 조금 깎음; 적 체력바·체력 깎는 기술·상자 속 음식은 이 게임에서 장르 표준이 됨 **[2차, 리뷰]**. SoR4 — "체력을 조금 잃지만 적을 때려 되찾을 수 있다. 그 사이 맞으면 영영 잃는다" → 공격적으로 싸우게 함(Asensio) **[원문 인터뷰]**. 슈레더의 복수 — 필살기 게이지를 체력 대신 '여러 번 때려 채우게' **[2차]**.
- **출처**: PlayStation Blog(위) · Wikipedia SoR4 — https://en.wikipedia.org/wiki/Streets_of_Rage_4 · 파이널 파이트 리뷰(Erik Twice) — https://eriktwice.com/?p=2471 · Shredder's Revenge Deep Dive(위)
- **적용**: 우리 '위기 탈출' 수단(대쉬, 번쩍 들기·던지기, 펄리수 기술)에 비용·되찾기 구조가 있는지 표로 정리. 특히 챕터 5~6에서 둘러싸였을 때 빠져나올 수단이 충분한지(봇 보고서: 6장 2구역 방패병·4구역 해체꾼에서 첫 쓰러짐).

### P7. 맞은 뒤·일어날 때의 무적과 '경직 고정(스턴락)' 방지
- **내용**: 여럿에게 둘러싸인 장르에서 한 번의 실수가 연속 피해로 불어나면 억울함이 커진다. 넘어졌다 일어날 때 무적, 같은 상대에게 연속으로 맞는 횟수 제한이 필요하다.
- **근거**: 파이널 파이트 — 리뷰는 화면에 최대 8명까지 몰려 한꺼번에 덤비고, 맞으면 경직 고정에 갇힐 수 있으며, "작은 실수가 설계 의도보다 큰 피해로 불어나는 상황이 많다"고 비판 **[2차, 리뷰]**. 사쿠라이 마사히로 — 히트스톱(멈춤)은 피해와 함께 늘지만 **최대 시간에 상한**을 둠(아무리 센 공격도 그 이상 멈추지 않음) **[2차, 패미통 칼럼 번역]**.
- **출처**: Erik Twice 리뷰(위) · Source Gaming(사쿠라이 패미통 칼럼 490호 번역) — https://sourcegaming.info/2015/11/11/thoughts-on-hitstop-sakurais-famitsu-column-vol-490-1/ · Nintendo Wire(사쿠라이 '히트스톱 8가지' 영상 요약) — https://nintendowire.com/news/2022/12/12/this-week-in-sakurai-12-5-12-11-fine-tuning-hit-stop-and-cheating-the-system/
- **적용**: 우리 `invulnAfterGetup: 0.7`(일어난 뒤 무적), 고철 짐승 [beastnerf]의 '한 난사에 같은 상대 `burstHits`대 뒤 넘어뜨려 빼냄'은 정확히 이 원칙. **모든 연타형 적·함정·전기 바닥에 같은 규칙이 있는지** 점검표로 확인(봇 보고서의 '함정/기타' 피해가 큼).

### P8. 적은 '어떻게 싸우나'보다 '어떻게 등장하나'가 중요 — 빨리 정리되는 군중
- **내용**: 벨트스크롤의 본질은 군중 정리. 적은 화면에 들어오자마자 다룰 수 있어야 하고, 등장 방향·시점이 위치 싸움을 만든다.
- **근거**: 슈레더의 복수(Frédéric Gémus, GDC 2023 요약) — "적이 싸움에 들어오는 방식이 실제로 싸우는 방식보다 중요하다", 적은 화면에 들어오자마자 빨리 처리되게, 가정용 판은 화면 속 적은 적게·더 공격적으로·더 자주 등장, 카메라 끝을 벽으로 삼아 화면 밖으로 날아간 적을 기다리는 지루함 제거, 등장 타이밍은 그라디우스·R-Type처럼 위치를 만든다 **[2차, 강연 기사]**. 게임 초반엔 풋 솔저가 소수로 빨리 나와 쉽게 정리됨, 순간이동·배경 속 대기 등 다른 방향 등장 **[2차]**. 파이널 파이트 — "모든 적을 화면 한쪽에 몰아 이기는 군중 정리 게임" **[2차, 리뷰]**.
- **출처**: Thumbsticks(GDC 2023 Gémus 강연 기사) — https://www.thumbsticks.com/tmnt-shredders-revenge-plays-how-you-remember/ · Shredder's Revenge Deep Dive(위) · Erik Twice 리뷰(위)
- **적용**: 우리 웨이브 등장 방식(대공동 `enter`: left·right·drop·water, 공장 인간돼지 화면 끝 기어 나옴)을 '등장 → 첫 공격까지 시간'(`AGGRO.first`)과 함께 표로. 화면 끝 벽 처리(날아간 적이 돌아오는 시간)도 측정 항목.

### P9. 긴장과 쉼의 박자를 설계한다 (웨이브·구역 길이)
- **내용**: 계속 최고 강도면 지치고, 강약이 있어야 다시 하고 싶어진다.
- **근거**: 레프트 4 데드 'AI 디렉터'(Michael Booth, GDC 2009) — 생존자마다 '감정 강도'를 추정(피해 받으면 비례 증가, 쓰러짐·끌려감에 증가, 근처 적이 죽으면 거리에 반비례 증가, 교전 중엔 줄지 않음). 상태: **쌓기**(강도가 절정 넘을 때까지 위협 가득) → **절정 유지 3~5초** → **가라앉기**(위협 최소, 자연스러운 끊김을 기다림) → **쉼 30~45초** **[원문]**. 카운터 스트라이크의 '뾰족한' 박자에서 영감 **[원문]**. 슈레더의 복수 — **스테이지는 보스 포함 10분 미만** **[2차, 강연 기사]**. 던전 앤 드래곤 SOM 첫 클리어 약 2시간 **[2차, 리뷰]**.
- **출처**: Booth 슬라이드 — https://cdn.fastly.steamstatic.com/apps/valve/2009/ai_systems_of_l4d_mike_booth.pdf · Thumbsticks(위) · Destructoid 리뷰 — https://www.destructoid.com/reviews/review-dungeons-and-dragons-chronicles-of-mystara/
- **적용**: 봇 보고서 기준 챕터 1은 약 5.5~6.3분, 3~5장 6.5~9.4분, **6장은 17~24분(용전만 9분)** — 6장은 다른 장의 2배 이상. 슈레더 기준(스테이지 10분 미만)으로 보면 6장 길이·용전 길이는 기획서 1순위 검토 대상. 구역 사이 '쉼'(보급 `SUPPLY`, 특성 고르기 `PERK_PICK.every: 3`)이 박자 역할을 하는지 측정.

### P10. 초심자 배려는 '대가가 있는 선택'으로 — 낙인 없이
- **내용**: 끝까지 보게 하되, 숙련자의 도전·점수의 의미는 지킨다. 도움은 플레이어가 고르게 하고, 부끄럽지 않게 이름 붙인다.
- **근거**:
  - SoR4 — 스토리 모드에서 목숨을 다 잃으면 그 스테이지 처음부터, 막히면 **목숨·별 필살기 추가(어시스트)를 고르되 점수 감점**(많이 고를수록 크게) → "모두가 캠페인을 끝낼 수 있게", "도전은 지키면서 더 접근하기 쉽게"(Cyrille Lagarigue). 아케이드 모드는 이어하기 없이 한 번에 **[원문 인터뷰]**.
  - 하데스 갓 모드 — 적을 약하게 하지 않고 플레이어를 단단하게: **받는 피해 20% 감소로 시작, 죽을 때마다 +2%, 최대 80%**, 언제든 켜고 끔. "그냥 쉽게 밀어붙이면 이 게임의 재미가 사라진다", 난이도 옵션은 게임마다 고유해야 할 수 있다(Greg Kasavin) **[원문 인터뷰]**.
  - 셀레스트 어시스트 — 게임 속도 늦추기·무적·무한 스태미나·챕터 건너뛰기. 처음 이름은 '치트 모드'였으나 심판하는 느낌이라 바꿈; 안내 문구를 여러 번 고침 **[2차, 기사]**.
  - 데드 셀 어시스트(2022 '장벽 허물기' 업데이트) — 하나의 쉬움 모드가 아니라 독립된 조절 묶음 **[2차]**.
- **출처**: PlayStation Blog SoR4(위) · Inverse(하데스 갓 모드) — https://inverse.com/gaming/hades-god-mode-interview · Vice(셀레스트) — https://www.vice.com/en/article/celeste-difficulty-assist-mode · Destructoid(데드 셀) — https://www.destructoid.com/dead-cells-breaking-barriers-update-accessibility-assist-options-overview/
- **적용**: 우리 '대가 있는 도움' 후보 — ① 아케이드 [continue] 이어하기에 SoR4식 선택 어시스트(목숨·회복 추가, 결과 화면 골드·랭크 감점) ② 하데스식 '쓰러질수록 조금씩 단단해짐'(그 판·그 챕터 한정) ③ 개발자 전용 [godmode]를 테스터용으로 두되 일반용은 '부분 도움'으로. 사용자 확정 취향(고어 줄이지 않음, 큰 글씨 금지)과 충돌 없음.

### P11. 숨은 동적 난이도(DDA)는 '못하는 사람만 돕고 잘하는 사람 게임은 그대로'
- **내용**: 몰래 조절하면 흐름이 끊기지 않지만, 들키면 '봐주기'로 느껴지거나 잘하는 사람이 벌받는 느낌(잘할수록 어려워짐)을 줄 수 있다.
- **근거**: 크래시 밴디쿳 — "약한 플레이어를 돕되 잘하는 플레이어의 게임은 바꾸지 않는다"(Andy Gavin); 자주 죽는 곳에서 장애물을 늦추고 체력·이어하기 지점을 더 줌 **[2차]**. 바이오하자드 4 — 공개되지 않은 1~10 등급이 받는/주는 피해·판정 크기 등을 바꿈, 잘하면 오르고 못하면 내림; 공식 공략집으로만 알려짐 **[2차, 커뮤니티 분석]**. 레프트 4 데드 — 팀 상태에 따라 다른 구성을 고름(Kim Swift) **[2차]**. SoR4 생존 모드 — 적마다 등급 값, 단계마다 등급 상한, **한 단계에서 450을 내면 다음 단계는 −50에서 시작**하는 고무줄 **[원문, 개발자 글]**.
- **출처**: Wikipedia "Dynamic game difficulty balancing" — https://en.wikipedia.org/wiki/Dynamic_game_difficulty_balancing · SVG — https://svg.com/138490/games-you-didnt-know-featured-dynamic-difficulty · Engadget(RE4) — https://www.engadget.com/2015-06-03-resident-evil-4-difficulty.html · speedrun.com 분석 — https://www.speedrun.com/re4pc07/guides/qorc9 · PlayStation Blog SoR4 생존 — https://blog.playstation.com/2021/07/01/streets-of-rage-4s-new-survival-mode-launches-july-15-find-out-how-it-was-created/
- **적용**: 우리에겐 '돕는 쪽만' 있는 DDA가 안전 — 예: 같은 구역에서 연속으로 쓰러지면 그 구역 토큰 −1·음식 +1(크래시식). '잘하면 어려워짐'은 로그라이트 빌드의 쾌감(강해진 느낌)을 깎으므로 피하는 쪽 권장(우리 해석).

### P12. 숙련자용 난이도는 '골라서 올리는' 조건 + 보상
- **내용**: 같은 콘텐츠를 다시 하게 만드는 가장 싼 방법. 조건을 하나씩 켜고 끄게 하면 자기에게 맞는 어려움을 찾는다.
- **근거**: 하데스 '형벌의 계약' — 첫 탈출 뒤 열림, 15가지 조건(지옥 모드 16), 쉬운 조건 Heat +1·어려운 건 +2, 무기별로 Heat 단계 보상, 모두 켜면 63(보상 없음); 슬레이 더 스파이어 '승천'에서 영감, "모든 판이 의미 있어야"(Kasavin) **[2차]**. 데드 셀 '보스 세포' 5단계 — BC0 모든 통로에 회복 샘 → BC1 두 번에 한 번 → BC2 샘 없음·작은 회복약 → BC3 보스 사이에만 → BC4 회복 없음·적 순간이동 → BC5 + '말레즈'(정예화) **[2차, 2021 패치 노트]**. SoR4 — 다섯 난이도, 매니아는 "그 자체로 NG+", 높은 난이도·다른 캐릭터로 하면 점수 가산 **[원문 인터뷰]**. 캐슬 크래셔 — 클리어 후 '인세인 모드'(전용 상점) **[2차, 위키]**.
- **출처**: TheGamer(Heat) — https://www.thegamer.com/hades-heat-pact-punishment-trivia/ · Tom's Guide(Kasavin 인터뷰) — https://www.tomsguide.com/features/hades-exclusive-interview-supergiant · SteamDB 데드 셀 패치 노트 — https://steamdb.info/patchnotes/6463666 · PlayStation Blog SoR4(위) · Wikipedia Castle Crashers — https://en.wikipedia.org/wiki/Castle_Crashers
- **적용**: 우리 2회차 `LOOP = { chapters: 6, chBonus: 4 }`는 '자동으로 세짐'뿐. 하데스·데드 셀처럼 **회복 줄이기·토큰 늘리기·예고 짧게·엘리트 섞기** 같은 조건을 골라 켜고 골드 배율을 받는 안이 후보. 회복 배치가 난이도 손잡이라는 점(데드 셀)은 우리 `SUPPLY`·`bossHalfFood`·`bossRoomHp`와 직결.

### P13. 실패를 성장으로 — 메타 진행
- **내용**: 로그라이트에서 죽음이 '헛수고'가 아니어야 다시 시작한다. 단, 메타 성장이 너무 크면 실력 대신 '노가다'가 해답이 된다.
- **근거**: 하데스 — 죽음이 이야기 진행의 일부라서 전통적 쉬움 모드 대신 갓 모드를 택함 **[원문 인터뷰]**. 캐슬 크래셔 — 적을 때려 경험치, 최대 99레벨, 레벨마다 네 능력치에 점수 배분, 일부 레벨에서 새 콤보, 캐릭터별 따로 성장 **[2차, 위키]**. 슈레더의 복수 스토리 모드 — 캐릭터별 파워 레벨 0~10, 처치·스테이지마다 도전 3개·카메오 부탁으로 점수, 보상은 최대 체력·필살기 게이지 추가·추가 목숨 등 **[2차, 공략]**. 리버 시티 랜섬 — 적에게서 얻은 돈으로 캐릭터 강화 **[2차, 위키]**. SoR4 생존 — "과한 RPG 요소로 부담 주지 않고" 힘의 성장을 주려고 특성 도입, 기술을 영구 해금 **[원문]**.
- **출처**: Inverse(위) · Wikipedia Castle Crashers(위) · Pro Game Guides(슈레더 파워 레벨) — https://progameguides.com/teenage-mutant-ninja-turtles-shredders-revenge/all-power-level-upgrades-in-tmnt-shredders-revenge/ · Wikipedia Beat 'em up — https://en.wikipedia.org/wiki/Beat_%27em_up · PlayStation Blog SoR4 생존(위)
- **적용**: 우리 영구 업그레이드(골드)·특성(23종)·클리어 특전(황금 대도끼)은 이 구조. 기획서에서 '업그레이드 0 / 중간 / 전부'의 세 기준선으로 챕터별 클리어 확률을 재서 **업그레이드 없이도 엔딩이 가능한지, 다 사면 너무 쉬운지**를 볼 것(봇 기준선은 업그레이드 0).

### P14. 특성(빌드)은 '시너지 + 저주(양면)'로 매 판을 다르게
- **내용**: 무작위로 주어지는 선택지에서 고르는 것이 반복의 핵심. 단순 수치보다 조합이 놀라워야 한다.
- **근거**: SoR4 생존 — 처음엔 기존 시스템 위 특성 → 원소 효과, **양면 '저주받은 특성'**으로 확장, "놀라운 조합"을 노림; 웨이브는 적 범주(잡졸·상급·정예)로 규칙 기반 무작위("무작위가 미친 상황을 만들지만 규칙 위에"), 판은 초반(빌드 모으기)·중반(곡선이 맞물림)·후반(특성 활용 실력) 세 단계 **[원문, Jordi Asensio]**. 단계 뒤 특성 2개 중 1개, 보스 뒤 최대 3개 중 1개 **[2차, 공략]**.
- **출처**: PlayStation Blog SoR4 생존(위) · Kakuchopurei 공략 — https://www.kakuchopurei.com/2021/07/streets-of-rage-4-mr-x-nightmare-survival-mode-guide/2
- **적용**: 우리 [perks2] c/r/l 등급 23종 + 구역 3개마다 고르기([midperk])는 같은 틀. 점검: 특성끼리 시너지가 있는지, 저주형(양면) 특성이 있는지, 판 단계(초·중·후반)마다 고를 이유가 다른지.

### P15. 분기·숨은 요소·짧은 한 판 = 다시 하는 이유
- **근거**: 던전 앤 드래곤 SOM — 거의 모든 스테이지에 갈림길, 난이도가 다른 경로, 숨은 문 뒤 희귀 아이템, **캐릭터마다 엔딩 4개** **[2차, 리뷰]**; 짧은 길이(약 2시간)가 반복을 쉽게 함 **[2차]**. 단, 원작은 동전을 더 넣게 하는 설계라 후반이 늘어지고, 무제한 크레딧 재발매는 어려움을 거의 없앰 **[2차, 리뷰]**. SoR4 — 스테이지·캐릭터별 순위표, 누적 점수로 옛 캐릭터 해금 **[원문]**. 캐슬 크래셔 — 투기장 도전으로 캐릭터 해금 **[2차]**.
- **출처**: Push Square — https://www.pushsquare.com/reviews/psn/dungeons_and_dragons_chronicles_of_mystara_hd · Game Informer — https://gameinformer.com/games/dungeons__dragons_chronicles_of_mystara/b/pc/archive/2013/06/24/classic-brawlers-still-shine · Destructoid(위) · PlayStation Blog SoR4(위)
- **적용**: 우리 엔딩 두 갈래(동료에 따라)는 SOM식 '선택에 따른 엔딩'. 챕터 안 갈림길은 아직 없음 — 레벨 조립(나이트클럽 가운데 층 무작위, 공장 조립)이 그 역할을 일부 함. 무작위 조립이 '다른 판'으로 느껴지는지 테스터 질문에 넣을 것.

### P16. 1인·여럿·동료 AI에서 같은 밸런스가 성립해야 한다
- **근거**: SoR4 — 인원에 따라 적 피해가 바뀜 **[2차]**. 슈레더의 복수 — 혼자든 함께든 공정하게 맞춤 **[2차, 독일어 인터뷰]**. 리버 시티 걸즈 — 1인/2인, 보통/어려움 사이 난이도·AI 균형에 "많은 손질"(Adam Tierney); 2편은 여러 적을 동시에 상대하는 쪽으로 플레이어에게 유리하게 **[원문 인터뷰]**. 캐슬 크래셔 — 쓰러진 동료를 다른 플레이어가 살림 **[2차]**.
- **출처**: Co-Optimus(리버 시티 걸즈) — https://co-optimus.com/interview/2287/river-city-girls-interview.html · https://co-optimus.com/Interview/2453/river-city-girls-2-launch-week-developer-interview.html · PC Games(독일어) — https://www.pcgames.de/Teenage-Mutant-Ninja-Turtles-Shredders-Revenge-Spiel-73238/Specials/Interview-mit-den-Entwicklern-1394825/
- **적용**: 우리는 동료가 AI(펄리수·전갈·인간형 펄리수·BFG). **동료 종류에 따라 체감 난이도가 크게 달라지는지**(예: 전갈 BFG가 보스를 녹이는지) 동료별로 같은 챕터 시간을 재야 함. 동료가 쉴 때(오토바이 보너스)도.

---

## 2. GDC 강연·인터뷰 목록

| 제목 | 발표자·소속 | 연도 | 요점 (확인한 범위) | 링크 |
|---|---|---|---|---|
| Evolving Combat in 'God of War' for a New Perspective | Mihir Sheth (산타모니카 스튜디오, 리드 전투 디자이너) | GDC 2019 | 공격성 점수 + 고정 토큰 풀(예 14), 적 종류별 토큰 비용, 난이도별 토큰 조정, 화면 안/밖 유지·사분면, 화면 밖 공격 화살표(빨강/흰/보라) | https://gdcvault.com/play/1026423/Evolving-Combat-in-God-of · 슬라이드 https://media.gdcvault.com/gdc2019/presentations/Sheth_Mihir_EvolvingCombat.pdf |
| Taking an Axe to 'God of War' Gameplay | Jason McDonald (디자인 디렉터) | GDC 2019 | 옛 시리즈의 손맛을 새 카메라에서 지키기 (내용 상세 미확인) | https://www.gamedeveloper.com/design/video-redesigning-combat-for-the-new-i-god-of-war-i- |
| The Challenges of Designing a First Person Melee Combat Game (Dark Messiah) | Raphael Colantonio (Arkane) | GDC 2007 | 토큰: 한 무리에서 붙는 적 최대 2, 준비 동작(예고) 다시 만듦, 판정 넓힘, 전투 확정이 늦어 레벨과 어긋남 | https://media.gdcvault.com/gdc07/slides/S3736i1.pdf · https://www.gamedeveloper.com/pc/gdc-arkane-s-colantonio-takes-on-first-person-melee |
| Melee AI in 'The Last of Us Part II' | Ming-Lun "Allen" Chou (너티 독) | GDC 2021 | 더 길고 분명한 예고, 회피 추가 | https://media.gdcvault.com/GDC+2021/Melee+AI+in+The+Last+of+Us+Part+II.pdf |
| Dead Cells: What the F*n!? | Sébastien Bénard (Motion Twin) | GDC 2019 | 플레이어 편으로 '속이기'(너그러운 판정·입력), 조작을 먼저 다듬고 도전은 설계로, 얼리 액세스 | https://gamedeveloper.com/design/video-how-cheating-and-making-player-life-easier-helped-i-dead-cells-i-shine · https://game.watch.impress.co.jp/docs/news/1176126.html |
| The AI Systems of Left 4 Dead | Michael Booth (Valve) | 2009 (Valve 공개 발표 자료) | 감정 강도 추정 → 쌓기/절정 3~5초/가라앉기/쉼 30~45초, 절차적 배치로 반복성 | https://cdn.fastly.steamstatic.com/apps/valve/2009/ai_systems_of_l4d_mike_booth.pdf |
| Replayable Cooperative Game Design: Left 4 Dead | Valve | GDC 2009 | '적응형 극적 박자', '구조화된 예측 불가능성' | https://cdn.fastly.steamstatic.com/apps/valve/2009/GDC2009_ReplayableCooperativeGameDesign_Left4Dead.pdf |
| Shredder's Revenge 디자인 강연 | Frédéric Gémus (Tribute Games) | GDC 2023 | 등장 방식 > 싸우는 방식, 스테이지 10분 미만, 카메라 끝 벽, '황금 경로', 2버튼 + 필살기 별도 버튼 + 회피 | https://www.thumbsticks.com/tmnt-shredders-revenge-plays-how-you-remember/ (기사 요약) |
| Beyond the Kung-Fu Circle (Kingdoms of Amalur) | Michael Dawe | 2013 (*Game AI Pro* 28장, 책) | 격자 용량·공격 용량, 무게, 난이도 = 용량 조절, 무대 감독(stage manager)이 슬롯 재배정 | 위 PDF 링크 |
| Embracing Push Forward Combat in 'DOOM' | id Software | GDC (Vault 1024940) | 본 조사에서 내용 미확인 — 제목만 | https://www.gdcvault.com/play/1024940/Embracing-Push-Forward-Combat-in |
| Master of the Katana: Melee Combat in Ghost of Tsushima | Sucker Punch | GDC (Vault 1027194) | 본 조사에서 내용 미확인 — 제목만 | https://gdcvault.com/play/1027194/Master-of-the-Katana-Melee |
| Treachery in Beatdown City (턴제/실시간 혼합 벨트스크롤 애니메이션) | — | GDC 2021 애니메이션 서밋 | 개성 다른 격투가 셋의 기술 세트 (상세 미확인) | https://www.gdcvault.com/play/1027466/Animation-Summit-Animating-a-Complex |
| SoR4 개발자 인터뷰 (Asensio·Lagarigue·Imbert) | Dotemu / Guard Crush / Lizardcube | 2020 | 되찾는 체력 필살기, 깊이 판정 줄이기, 어시스트(점수 감점), 난이도·캐릭터 점수 가산, 매니아=NG+, 순위표 | https://blog.playstation.com/2020/04/30/streets-of-rage-4-how-three-studios-revived-a-legendary-series/ |
| SoR4 생존 모드 제작기 | Jordi Asensio (Dotemu 리드 디자이너, Guard Crush 공동 창업) | 2021 | 특성·저주 특성, 규칙 기반 무작위 웨이브, 등급 상한·고무줄(450 → 다음 −50), 영구 기술 해금 | https://blog.playstation.com/2021/07/01/streets-of-rage-4s-new-survival-mode-launches-july-15-find-out-how-it-was-created/ |
| SoR4 인터뷰 (Siliconera) | Lagarigue·Asensio·Fiquet | 2020 | 캐릭터마다 다른 플레이 스타일, 오래 해도 신선하게 | https://www.siliconera.com/streets-of-rage-4-interview-throwing-hands-with-guard-crush-lizardcube-and-dotemu/ |
| Shredder's Revenge 딥 다이브 | Tribute Games | 2022 | 너그러운 타격, 초반 소수 적, 다양한 등장 방향, 필살기 게이지는 타격으로 | https://www.gamedeveloper.com/design/deep-dive-how-tmnt-s-shredder-s-revenge-was-built-from-nostalgia-and-new-ideas |
| Hades 갓 모드 인터뷰 | Greg Kasavin (Supergiant) | 2020 | 20% → 죽을 때마다 +2% → 80%, 플레이어를 단단하게 | https://inverse.com/gaming/hades-god-mode-interview |
| GDC 팟캐스트 16화 (로그라이크와 서사) | Greg Kasavin | — | 로그라이크 구조와 서사 | https://gdconf.com/news/roguelikes-and-narrative-design-hades-creative-director-greg-kasavin-gdc-podcast-ep-16 |
| River City Girls 인터뷰 | Adam Tierney·Bannon Rudis (WayForward) | 2019·2022 | 1인/2인·난이도별 균형 손질, 상황별 기술(공중·뒤·쓰러진 적) | https://co-optimus.com/interview/2287/river-city-girls-interview.html |
| Masahiro Sakurai on Creating Games — 히트스톱 | 사쿠라이 마사히로 | 2022 (영상) / 2015 (칼럼) | 히트스톱 양 조절·상한, 피격 자세로 보간, 공격자 살짝 움직이기, 카메라 거리별 떨림 | https://nintendowire.com/news/2022/12/12/this-week-in-sakurai-12-5-12-11-fine-tuning-hit-stop-and-cheating-the-system/ |

---

## 3. 숫자 모음 (출처 포함)

| 항목 | 값 | 게임 | 확실도 | 출처 |
|---|---|---|---|---|
| 동시 근접 공격 적 | 한 무리에서 붙는 적 ≤ 2 | 다크 메시아 | [원문] | Colantonio GDC07 슬라이드 |
| 공격 토큰 풀 | 예시 14 (적마다 차지 수 다름, 난이도별 조정) | 갓 오브 워 2018 | [원문, 예시값] | Sheth GDC19 슬라이드 |
| 격자 용량 / 무게 | 용량 12, 병사 4, 트롤 8 (예시) | 킹덤 오브 아말러 | [원문, 예시값] | Game AI Pro 28장 |
| 전통 '쿵후 원' | 한 번에 1명 | 장르 관습 | [원문 서술] | Game AI Pro 28장 |
| 화면 속 적 | 최대 8명이 몰려 덤빔 | 파이널 파이트 | [2차, 리뷰] | Erik Twice 리뷰 |
| 절정 유지 / 쉼 | 3~5초 / 30~45초 | 레프트 4 데드 | [원문] | Booth 슬라이드 |
| 스테이지 길이 목표 | 보스 포함 10분 미만 | 슈레더의 복수 | [2차, 강연 기사] | Thumbsticks |
| 한 판(첫 클리어) | 약 2시간 | D&D SOM (크로니클) | [2차, 리뷰] | Destructoid |
| 난이도 단계 | 5단계 + 이후 '뉴 매니아+' 추가 | SoR4 | [2차] | GoNintendo, Wikipedia |
| 스토리 모드 스테이지 | 12 | SoR4 | [2차] | GoNintendo |
| 갓 모드 | 피해 감소 20% 시작, 죽음당 +2%, 최대 80% | 하데스 | [원문 인터뷰] | Inverse |
| Heat | 조건 15(지옥 모드 16), +1/+2, 최대 63 | 하데스 | [2차] | TheGamer 등 |
| 보스 세포 회복 | BC0 모든 통로 샘 → … → BC4 회복 없음 → BC5 + 말레즈 | 데드 셀 | [2차, 패치 노트] | SteamDB |
| 숨은 등급 | 1~10 | 바이오하자드 4 | [2차, 커뮤니티] | Engadget, speedrun.com |
| 생존 고무줄 | 한 단계 450 → 다음 단계 −50 시작 | SoR4 생존 | [원문] | PS Blog 2021 |
| 특성 선택지 | 단계 뒤 2개 중 1, 보스 뒤 최대 3개 중 1 | SoR4 생존 | [2차, 공략] | Kakuchopurei |
| 성장 | 파워 레벨 0~10, 스테이지마다 도전 3개 | 슈레더의 복수 | [2차, 공략] | Pro Game Guides 등 |
| 성장 | 최대 99레벨, 능력치 4개 | 캐슬 크래셔 | [2차, 위키] | Wikipedia |
| 히트스톱 | 피해에 비례하되 상한 있음; 경직 자세까지 4프레임 보간 | 스매시브라더스 | [2차, 칼럼 번역] | Source Gaming |
| 피격 무적·경직 프레임 | **공개 자료에서 장르 표준값을 찾지 못함** | — | — | 우리 값을 직접 측정해 정할 것 |
| 체력 아이템 빈도 | **SoR4·파이널 파이트의 정량 값 못 찾음** (데드 셀 보스 세포 표가 유일한 정량 사례) | — | — | 위 |

---

## 4. 반복 플레이 장치 표

| 장치 | 대표 사례 | 효과 | 주의점 | 우리 게임 현황 / 후보 |
|---|---|---|---|---|
| 점수·랭크·순위표 | SoR4(스테이지·캐릭터별 순위표, 콤보 점수, 클리어 랭크) | 같은 판을 '더 잘' 하게 | 점수가 보상과 안 이어지면 무시됨 | 결과 화면 STAGE CLEAR!!·골드. 랭크·기록 없음 → 후보: 구역 시간·피해·고어 기록(작은 글씨) |
| 높은 난이도에 점수·보상 가산 | SoR4(높은 난이도·다른 캐릭터 = 가산점) | 도전 동기 | — | 2회차 `LOOP.chBonus` — 골드 배율과 연결되는지 확인 |
| 선택형 난이도 조건 | 하데스 Heat, 슬레이 더 스파이어 승천, 데드 셀 보스 세포 | 자기 맞춤 어려움, 같은 콘텐츠 재사용 | 조건이 단순 수치(체력×2)뿐이면 지루 | 없음 → 후보: '회복 줄이기·토큰 +1·예고 짧게' 등 조건 + 골드 배율 |
| NG+ / 2회차 | SoR4 매니아("그 자체로 NG+"), 캐슬 크래셔 인세인 | 엔딩 뒤 이어서 | 단순 강화만이면 반복 피로 | 'CHAPTER 1 (2회차)' 자동 강화 → 2회차 전용 변주(적 섞기·엘리트) 후보 |
| 로그라이트 빌드 | SoR4 생존 특성(시너지·저주), 하데스 축복 | 판마다 다른 플레이 | 무의미한 선택지 섞이면 김빠짐 | 특성 23종 c/r/l, 구역 3개마다 → 시너지·양면 특성 점검 |
| 영구 해금·성장 | 캐슬 크래셔 레벨, 슈레더 파워 레벨, SoR4 기술 해금, 리버 시티 랜섬 상점 | 실패해도 남는 것 | 성장 과다 = 실력 불필요 | 골드 업그레이드·전리품·동료 해금 |
| 도전 과제(스테이지별) | 슈레더 스토리 모드 도전 3개·카메오 부탁 | 다른 방식으로 플레이 유도 | 귀찮은 체크리스트가 되지 않게 | 없음 → 후보: 고어·함정 처치 도전(고어 보너스와 잘 맞음) |
| 분기 경로·숨은 방 | D&D SOM 갈림길·숨은 문·엔딩 4개 | 탐색·재방문 | 제작량 증가 | 동료별 엔딩 2갈래, 조립형 레벨 |
| 무작위 웨이브(규칙 기반) | SoR4 생존(잡졸·상급·정예 범주), L4D 절차적 배치 | 같은 맵, 다른 판 | 완전 무작위는 불공정 | 레벨 조립 무작위. 웨이브는 고정 → 범주 기반 섞기 후보 |
| 캐릭터·동료 차이 | SoR4 캐릭터별 스타일, 캐슬 크래셔 해금 캐릭터 | 다른 손맛 | — | 새 캐릭터 없음(방침) → 동료(펄리수/전갈/인간형/BFG) 차이로 |
| 별도 모드 | SoR4 보스 러시·생존, 캐슬 크래셔 투기장 | 핵심 손맛만 따로 | — | 스테이지 선택, 보너스 스테이지 → 보스 러시는 저비용 후보 |

---

## 5. 초심자 배려 장치 표

| 장치 | 사례 | 장점 | 단점·주의 | 우리 게임 현황 / 후보 |
|---|---|---|---|---|
| 동시 공격 제한(토큰) | 갓 오브 워, 아말러, 다크 메시아 | 압도감 없이 '많이 싸우는' 느낌 | 너무 빡빡하면 지루(아말러가 1명 제한을 버린 이유) | `AGGRO.tokens` 3 — 난이도·자비 규칙의 손잡이로 |
| 너그러운 판정·입력 | 데드 셀, 슈레더, SoR4 깊이 판정 줄이기 | 티 안 나게 쉬워짐, 손맛 상승 | 과하면 '자동으로 맞는' 느낌 | [hitassist] 있음, 맞는 쪽(회피) 너그러움 후보 |
| 길고 분명한 예고 | TLOU2, 다크 메시아 | 억울함 감소, 학습 가능 | 너무 길면 긴장 감소 | 적별 예고 시간 표 필요 |
| 일어날 때 무적·연속 피해 상한 | 파이널 파이트 비판(스턴락), 고철 짐승 [beastnerf] | 실수 하나가 눈덩이 되지 않음 | 무적 악용 | `invulnAfterGetup` 0.7 — 모든 피해원에 적용되는지 |
| 선택형 어시스트(대가 있음) | SoR4(목숨·별 추가, 점수 감점) | 끝까지 보게 + 점수 의미 보존 | 대가가 너무 크면 안 씀 | [continue]에 결합 후보 |
| 점점 단단해짐 | 하데스 갓 모드 | 실패가 곧 도움, 낙인 적음 | 다른 게임에 그대로 옮기기 어렵다(Kasavin) | 그 판 한정 '쓰러질수록 피해 감소' 후보 |
| 세부 어시스트 묶음 | 셀레스트(속도·무적·건너뛰기), 데드 셀 어시스트 | 사람마다 맞춤 | 메뉴 복잡, 문구가 중요('치트' → 어시스트) | 개발자 [godmode]만. 테스터용 문구 고민 |
| 숨은 DDA(돕기만) | 크래시(약한 사람만 돕기), RE4(양방향) | 흐름 안 끊김 | 들키면 불신, 양방향은 잘하는 사람 벌줌 | 연속 쓰러짐 시 토큰 −1·음식 +1 후보 |
| 체크포인트·스테이지 재시작 | SoR4 스토리(스테이지 처음부터), 크래시(이어하기 지점 추가) | 잃는 것 줄임 | 너무 관대하면 긴장 없음 | 지금은 '쓰러지면 처음부터(골드 남음)' + 아케이드 이어하기 |
| 쉬운 모드 / 스토리 모드 분리 | 슈레더(스토리: 성장·추가 목숨 / 아케이드: 한 크레딧) | 두 부류 모두 만족 | 두 모드 밸런스 둘 다 손봐야 | 스테이지 선택 vs 아케이드 — 성격 차이를 더 분명히 할 여지 |
| 회복 배치 | 데드 셀 보스 세포(회복이 난이도 손잡이), 파이널 파이트 음식 | 쉬어 갈 자리 | 너무 많으면 긴장 없음 | `SUPPLY`(3~6장), `bossRoomHp .6`, `bossHalfFood 2` |
| 튜토리얼에서 '조작 장벽' 제거 | 데드 셀(조작 먼저 다듬기), 슈레더(2버튼 유지) | 첫 10분 이탈 감소 | — | [tutmain] 튜토리얼 레벨 |

---

## 6. 우리 게임 점검 질문 (QA 측정과 맞대 볼 것)

측정 도구: 자동 봇 `tools/tests/playtest_bot.js` + `playtest_summary.js`(기준선 `docs/balance/playtest_baseline.md` — 봇은 사람보다 피해를 1.5~2배 받는다고 적혀 있음), 사람 플레이 테스트(`docs/DESIGN.md` 5장 체크리스트). 숫자 기준 중 출처가 없는 것은 **(추정)**.

### A. 압박·동시 공격 (P1·P2·P7)
- [ ] 화면 안 적 수의 최대·평균은 챕터별로 몇인가? 그중 '지금 공격 중(토큰 보유)'은 몇인가? — `AGGRO.tokens` 3이 실제로 지켜지는지(인간돼지 4+2, 돼지 2, 원거리·보스 졸개가 따로 더해지는지) 로그로 확인.
- [ ] 원거리·바닥 예고 공격(전류 폭탄·불침·투창·리벳·기관총)이 근접 토큰과 **겹쳐 한꺼번에** 들어오는 순간이 있는가? 그 순간의 피해가 쓰러짐의 몇 %인가?
- [ ] 큰 체형(1.4배)·방패병·고철 짐승이 토큰 1칸만 차지해 작은 적과 같이 덤비는가? 무게(아말러식) 도입이 필요한가?
- [ ] 2초 안에 체력 30% 이상을 잃는 '눈덩이 피해'가 몇 번 일어나나? 원인(연타·함정·전기 바닥·경직 고정)은? (기준 30%/2초는 추정)
- [ ] 일어날 때 무적(0.7초)이 함정·전기 바닥·불바다에도 적용되는가?

### B. 예고와 공정함 (P3·P4·P5)
- [ ] 적 종류별 '준비 동작 → 판정' 시간 표가 있는가? 가장 짧은 것은? 초심자가 반응할 수 있는가? (사람 테스트: "왜 맞았는지 알았나?" 질문)
- [ ] 봇 보고서의 첫 쓰러짐 원인(돌격 헬멧·전류 폭탄수·조련사·말머리 로봇·드릴·방패병·해체꾼)의 예고가 화면에서 보이는가(고품질·가벼운 화면 둘 다)?
- [ ] 화면 끝 밖에서 들어온 공격에 맞는 비율은? 표시가 필요한가?
- [ ] 라인(깊이) 이동으로 피하기가 실제로 되는가? 주인공 피격 깊이를 줄이면(SoR4식) 체감이 나아지는가?

### C. 박자·길이 (P8·P9)
- [ ] 챕터별 클리어 시간: 봇 기준 1장 5.5~6.3분, 3~5장 6.5~9.4분, 6장 17~24분. **6장·용전이 다른 장의 2배 이상인 것이 의도인가?** (슈레더 기준 '스테이지 10분 미만'과 비교)
- [ ] 구역 하나의 전투 시간 분포와, 구역 사이 '쉼'(보급·특성 고르기·이동)의 길이는? 쉼 없이 이어지는 구간은?
- [ ] 적 등장 → 첫 공격까지(`AGGRO.first` .25~.7초)가 등장 방향(위·물속·화면 끝)별로 공정한가?
- [ ] 아케이드 한 판(1→6장) 총 시간은? 초심자 목표(엔딩까지) 시간을 정했는가? (D&D SOM 첫 클리어 약 2시간이 참고점)

### D. 초심자 완주 (P10·P11)
- [ ] 업그레이드 0, 특성 무작위인 처음 하는 사람이 몇 번째 판에 엔딩을 보나? 어디서 가장 많이 멈추나? (봇: 4장 여왕 3~4회, 5장 두목 9~12회, 6장 용 16~61회 쓰러짐 — 봇 과장 3배를 감안해도 5·6장 보스가 벽)
- [ ] 같은 구역·보스에서 연속으로 쓰러질 때 도움(토큰 감소·음식·피해 감소)이 있는가? 있다면 숙련자 판에는 영향이 없는가?
- [ ] 이어하기([continue])에 '대가 있는 도움'(SoR4식 선택 어시스트)을 붙일지 — 대가는 골드? 결과 화면 기록?
- [ ] 회복 배치(음식·보급·보스 앞 채움)가 챕터마다 일정한 규칙인가, 들쭉날쭉한가? (데드 셀처럼 '회복 = 난이도 손잡이'로 표를 만들 것)

### E. 반복 플레이 (P12~P15)
- [ ] 엔딩을 본 사람에게 다음 목표가 보이는가(2회차·다른 동료 엔딩·황금 대도끼·나이트클럽 기금·업그레이드)?
- [ ] 2회차(`LOOP`)가 '숫자만 센' 것 말고 달라지는 게 있는가?
- [ ] 선택형 난이도 조건(Heat식)을 넣는다면, 첫 후보 5개는? (예: 음식 반, 토큰 +1, 예고 −20%, 엘리트 섞기, 보스 격노 일찍 — 모두 후보, 미검증)
- [ ] 특성 23종 중 한 번도 안 골리는 것·늘 골리는 것은? 시너지 조합 사례가 있는가? 양면(저주) 특성이 있는가?
- [ ] 레벨 조립 무작위가 테스터에게 '다른 판'으로 느껴지는가? (질문: "두 번째 판이 첫 판과 달랐나?")
- [ ] 판 기록(시간·최대 콤보·고어 수)을 결과 화면에 작은 글씨로 보여 주면 다시 할 동기가 되는가?

### F. 영구 성장 균형 (P13)
- [ ] 업그레이드 0 / 절반 / 전부 세 상태에서 챕터별 클리어 시간·쓰러짐을 재었는가?
- [ ] 다 사면 6장 용도 쉬운가(너무 쉬우면 Heat식 조건으로 받쳐야 함)? 0이면 엔딩이 가능은 한가?
- [ ] 엔딩까지 필요한 골드와 실제로 버는 골드(판당)의 비율은? 몇 판이면 '필요한 것'을 다 사는가?

### G. 동료·모드별 일관성 (P16)
- [ ] 동료(펄리수 / 전갈 / 인간형 펄리수 / 전갈 BFG)별로 같은 챕터의 시간·피해가 얼마나 다른가? 특정 동료가 보스를 녹이는가?
- [ ] 무기방에서 시험한 수치가 본 게임(챕터 공격력 `CHAPTER.enemyPow` 포함)과 같은 결과를 내는가? (CLAUDE.md: 무기방 무적 상태와 실제는 다름 — Shift+\로 끄고 확인)
- [ ] 아케이드와 스테이지 선택의 성격 차이(한 번에 vs 연습)가 분명한가?

---

## 7. 출처 목록 (이 문서에서 실제로 읽거나 요약을 확인한 것)

**1차(강연 자료·개발자 글)**
- Mihir Sheth, *Evolving Combat in 'God of War' for a New Perspective*, GDC 2019 — https://media.gdcvault.com/gdc2019/presentations/Sheth_Mihir_EvolvingCombat.pdf
- Raphael Colantonio, *The Challenges of Designing a First Person Melee Combat Game*, GDC 2007 — https://media.gdcvault.com/gdc07/slides/S3736i1.pdf
- Michael Booth, *The AI Systems of Left 4 Dead*, Valve 2009 — https://cdn.fastly.steamstatic.com/apps/valve/2009/ai_systems_of_l4d_mike_booth.pdf
- Michael Dawe, *Beyond the Kung-Fu Circle*, Game AI Pro 28장 — http://www.gameaipro.com/GameAIPro/GameAIPro_Chapter28_Beyond_the_Kung-Fu_Circle_A_Flexible_System_for_Managing_NPC_Attacks.pdf
- PlayStation Blog, SoR4 세 스튜디오 인터뷰(2020) — https://blog.playstation.com/2020/04/30/streets-of-rage-4-how-three-studios-revived-a-legendary-series/
- Jordi Asensio, SoR4 생존 모드 제작기(2021) — https://blog.playstation.com/2021/07/01/streets-of-rage-4s-new-survival-mode-launches-july-15-find-out-how-it-was-created/
- Inverse, Greg Kasavin 갓 모드 인터뷰 — https://inverse.com/gaming/hades-god-mode-interview
- Co-Optimus, River City Girls 인터뷰 — https://co-optimus.com/interview/2287/river-city-girls-interview.html

**2차(기사·리뷰·위키·공략)**
- Thumbsticks, GDC 2023 Gémus 강연 기사 — https://www.thumbsticks.com/tmnt-shredders-revenge-plays-how-you-remember/
- Game Developer, Shredder's Revenge 딥 다이브 — https://www.gamedeveloper.com/design/deep-dive-how-tmnt-s-shredder-s-revenge-was-built-from-nostalgia-and-new-ideas
- Game Developer, Dead Cells GDC 영상 소개 — https://gamedeveloper.com/design/video-how-cheating-and-making-player-life-easier-helped-i-dead-cells-i-shine / 게임워치 — https://game.watch.impress.co.jp/docs/news/1176126.html
- Game Developer, TLOU2 근접 AI — https://www.gamedeveloper.com/design/how-naughty-dog-defined-melee-attacks-and-behaviors-in-i-the-last-of-us-part-ii-i-
- Game Developer, Colantonio GDC 2007 — https://www.gamedeveloper.com/pc/gdc-arkane-s-colantonio-takes-on-first-person-melee
- GoNintendo, SoR4 모드·어시스트 — https://gonintendo.com/stories/360195-streets-of-rage-4-s-modes-assist-options-and-more-detailed
- Wikipedia, Streets of Rage 4 — https://en.wikipedia.org/wiki/Streets_of_Rage_4 · Castle Crashers — https://en.wikipedia.org/wiki/Castle_Crashers · Beat 'em up — https://en.wikipedia.org/wiki/Beat_%27em_up · Dynamic game difficulty balancing — https://en.wikipedia.org/wiki/Dynamic_game_difficulty_balancing
- SteamDB, 데드 셀 보스 세포 패치 노트 — https://steamdb.info/patchnotes/6463666
- TheGamer, 하데스 Heat — https://www.thegamer.com/hades-heat-pact-punishment-trivia/ · Tom's Guide, Kasavin 인터뷰 — https://www.tomsguide.com/features/hades-exclusive-interview-supergiant
- Vice, 셀레스트 어시스트 — https://www.vice.com/en/article/celeste-difficulty-assist-mode
- Engadget, RE4 숨은 난이도 — https://www.engadget.com/2015-06-03-resident-evil-4-difficulty.html · speedrun.com 분석 — https://www.speedrun.com/re4pc07/guides/qorc9
- SVG, 숨은 동적 난이도 사례(크래시 Gavin 인용) — https://svg.com/138490/games-you-didnt-know-featured-dynamic-difficulty
- Erik Twice, 파이널 파이트 리뷰 — https://eriktwice.com/?p=2471
- Push Square / Destructoid / Game Informer, D&D 크로니클 오브 미스타라 리뷰 — 위 4·P15 링크
- Pro Game Guides, 슈레더 파워 레벨 — https://progameguides.com/teenage-mutant-ninja-turtles-shredders-revenge/all-power-level-upgrades-in-tmnt-shredders-revenge/
- Kakuchopurei, SoR4 생존 공략 — https://www.kakuchopurei.com/2021/07/streets-of-rage-4-mr-x-nightmare-survival-mode-guide/2
- Megavisions, Gémus PAX East 2022 인터뷰 — https://www.megavisions.net/pax-east-2022-interview-with-frederic-gemus-on-designing-tmnt-shredders-revenge/
- Source Gaming, 사쿠라이 히트스톱 칼럼 — https://sourcegaming.info/2015/11/11/thoughts-on-hitstop-sakurais-famitsu-column-vol-490-1/ · Nintendo Wire 요약 — https://nintendowire.com/news/2022/12/12/this-week-in-sakurai-12-5-12-11-fine-tuning-hit-stop-and-cheating-the-system/
- TV Tropes, Mook Chivalry — https://tvtropes.org/pmwiki/pmwiki.php/Main/MookChivalry

**찾지 못한 것(다음 조사 때)**: SoR4 전용 GDC 강연, SoR4·파이널 파이트의 피격 무적·경직 프레임 공식 값, 체력 아이템 배치 간격의 정량 자료, 캐슬 크래셔·스콧 필그림 개발 강연, For Honor·Absolver 전투 강연 내용.
