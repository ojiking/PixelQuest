# 뉴욕 복셀 모델 시험판

Windows x64에서 압축을 모두 풀고 TripleGoldenDragon.exe를 실행하세요. 기본 브라우저가 열리며 서버는 127.0.0.1의 8765 포트만 사용합니다. 콘솔 창을 닫으면 서버가 종료됩니다. Python 3이 설치되어 있다면 start-pc.bat로도 미리 생성된 모델을 볼 수 있습니다.

브라우저에서 하드웨어 가속과 WebGL 2를 사용해야 PC 전용 모델과 고급 조명이 적용됩니다. 주소 끝에 ?graphics=pc가 있어야 합니다. 소프트웨어 렌더링과 모바일에서는 기존 모드가 적용됩니다.

* C++에서 주인공, 후드 적, 빨간 모히칸의 부위별 복셀을 만들고 Rust에서 압축해 게임으로 전달합니다.
* 기존 JavaScript 전투 코드와 WebGL 2 렌더러를 사용합니다. 모든 스테이지와 캐릭터의 리메이크는 아직 진행 중입니다.
* static/game/pc에는 docs/art의 hero_turnaround.webp, ref/chars_small_a.webp, lineup_ref.webp, keyart_ny.webp를 원본 그대로 포함했습니다. 캐릭터 부위의 색과 건물 표면을 읽는 데 사용합니다.
* docs/art/pc의 두 화면은 개발용 뉴욕 장면을 확대해 촬영했습니다. 등장 위치, 배치 시드와 줌은 일반 플레이와 다릅니다.

## 빌드

Linux x86-64에서 g++, Rust, x86_64-pc-windows-gnu 표준 라이브러리와 MinGW-w64 POSIX 도구를 설치한 뒤 저장소 루트에서 다음 명령을 실행합니다.

```sh
sh native/build.sh
```

생성 파일은 TripleGoldenDragon.exe와 static/game/pc-figures.bin입니다. 캐릭터의 격자 크기를 수정할 때는 native/main.rs와 static/game/js/pc_cast.js의 관절 좌표도 함께 확인하세요.
