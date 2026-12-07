# 글꼴

- `BlackHanSans-boss.woff2` — **Black Han Sans** (Zess Type, SIL Open Font License 1.1). 보스 등장 화면의 보스 이름용.
  - 용량을 줄이려고 **보스 이름에 쓰이는 글자만** 담은 부분 글꼴: `철거반장굴삭사이보그폭주왕쇠톱강철가면도살자지옥나이트클럽여` + 공백 (2026-12-02 도살자, 2026-12-03 지옥 나이트클럽 여왕 추가).
  - 보스를 추가하거나 이름을 바꾸면 새 글자가 빠지니 다시 받을 것:
    `https://fonts.googleapis.com/css2?family=Black+Han+Sans&text=<필요한 글자들>` 의 CSS 안 woff2 주소를 내려받아 이 파일을 바꿈.

- `BlackHanSans-ui.woff2` — **Black Han Sans** 전체 UI 제목용 [uipulp] (2026-12-07). 게임 js·html에 나오는 한글 전부 + KS X 1001 한글 + 영문·기호만 담은 부분 글꼴(fonttools `pyftsubset`, 약 180KB).
- `Galmuri11-ui.woff2` / `Galmuri11-Bold-ui.woff2` — **Galmuri11** (quiple, SIL OFL 1.1, npm `galmuri` 2.40.3) 본문 한글 픽셀 글꼴. 예전엔 CSS에 이름만 있고 파일이 없어 시스템 고정폭 글꼴로 나왔음. 같은 방식의 부분 글꼴.
  - 새 한글 글자가 화면에 안 나오면(네모·다른 글꼴) 다시 만들 것: 원본을 받아 `pyftsubset <원본> --text-file=<글자 목록> --flavor=woff2` (글자 목록 = js·html 속 한글 + KS X 1001 2350자 + ASCII).
