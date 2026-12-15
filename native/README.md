# 뉴욕 복셀 시험판

Windows x64에서 ZIP을 전부 풀고 **NewYork.bat**를 실행하세요. 일반판과 저장 공간이 분리된 뉴욕 시험판이 기본 브라우저로 열립니다. 첫 챕터의 두 구간에서 모두 뉴욕을 볼 수 있습니다. 실행 주소는 `http://127.0.0.1:8766/?graphics=pc&scene=nyc`입니다. 콘솔 창을 닫으면 서버가 종료됩니다.

일반 캠페인은 TripleGoldenDragon.exe를 실행하세요. 일반판은 8765 포트를 사용합니다. Python 3용 start-pc.bat도 일반판 실행용입니다. 브라우저에서 하드웨어 가속과 WebGL 2를 사용해야 PC 전용 모델과 고급 조명이 적용됩니다.

## 뉴욕에서 확인할 부분

* 초기 동료인 공격형 펄리수의 머리, 가슴, 어깨, 팔, 다리는 별도 C++ 모델입니다. 뉴욕에서 이 모델이 기존 로봇의 동작을 따릅니다. 방패형과 다른 지역에는 적용하지 않습니다.
* 시작 지점에서 오른쪽으로 이동하면 철제 셔터, 벽돌 상가, BODEGA와 고가철도가 차례로 보입니다. 배경의 전복된 택시는 장식입니다. 도로에 배치되는 실제 장애물은 매번 달라집니다.
* 거리의 복셀은 ny_avenue.js와 ny_blocks.js에서 생성합니다. 뉴욕 키아트는 구도와 디자인의 참고 자료로만 사용합니다.
* docs/art/pc의 뉴욕 스크린샷은 개발용 배치와 줌을 사용했습니다. 실제 플레이에서는 HUD가 표시됩니다.

## 빌드

C++에서 부위별 복셀을 만들고 Rust에서 압축해 브라우저로 전달합니다. 게임 로직은 JavaScript, 화면은 WebGL 2를 사용합니다. Linux x86-64에서 g++, Rust, x86_64-pc-windows-gnu 표준 라이브러리와 MinGW-w64 POSIX 도구를 설치한 뒤 저장소 루트에서 다음 명령을 실행합니다.

```sh
sh native/build.sh
```

생성 파일은 TripleGoldenDragon.exe와 static/game/pc-figures.bin입니다. 모델 형식 TGD3의 부위 순서는 native/main.rs와 static/game/js/pc_cast.js에 정의되어 있습니다.
