# 뉴욕 Vulkan 렌더러 2차 시험판

Windows x64와 Vulkan을 지원하는 그래픽 드라이버가 필요합니다. 전체 ZIP을 풀고 최상위 폴더에서 원하는 장면을 실행합니다.

* **NewYork-Vulkan.bat** — BODEGA 앞 거리와 고가철도
* **NewYork-Garage.bat** — AUTO 차고와 빨간 스포츠카

독립 실행 파일만 사용할 경우 NY-Vulkan.exe와 avenue.pqz, ny.pqz를 같은 폴더에 두세요. 차고는 `NY-Vulkan.exe --garage`로 엽니다.

이 시험판은 뉴욕 거리 두 장면에서 실시간으로 조명, 카메라와 캐릭터 대기 자세를 확인하는 전체 화면 뷰어입니다. 전투, 이동, HUD, 낙하 지형, 파티클과 게임 저장은 연결하지 않았습니다. 기존 게임은 **NewYork.bat**로 실행합니다.

| 키 | 기능 |
|---|---|
| A / D | 좌우 이동 |
| W / S | 접근 및 후퇴 |
| Q / E | 좌우 회전 |
| ↑ / ↓ | 노출 증가 및 감소 |
| Space를 누르는 동안 | 대기 동작 정지 |
| R | 카메라와 노출 초기화 |
| Esc | 종료 |

## 구현

Rust가 zlib 장면을 풀고 길이, 축 번호와 행렬을 검증합니다. C++17이 전용 GPU를 우선 선택하고 Vulkan으로 복셀 면을 인스턴싱합니다. 4096² 방향광 그림자 맵, GGX 반사와 프레넬, RGBA16F 조명 버퍼, 깊이 기반 주변광 차폐 근사와 ACES 근사 곡선을 사용합니다. 1920×1080 이하에서는 가로와 세로를 각각 두 배로 계산해 축소합니다. 더 큰 화면에서는 디스플레이 해상도를 사용합니다. 캐릭터와 쿠페의 재질은 내보낼 때 원본 팔레트와 모델 부위에 맞춰 면마다 구분합니다. 도로와 건물에는 절차적 표면을 사용합니다. 반사는 화면에 보이는 물체만 반영합니다.

장면을 읽을 때 C++가 배경을 12.5cm 복셀로 변환하고 25cm 간격의 지점마다 32방향으로 광선을 추적하여 하늘 차폐와 1회 반사색을 근사합니다. 캐릭터는 정적 간접광을 받고 실시간 그림자를 드리웁니다. 발밑 접촉 그림자는 각 자세의 신발 위치를 따릅니다. 동적 다중 반사, 하드웨어 레이 트레이싱과 DLSS는 포함하지 않습니다.

Rust는 나무 상자, 신문, 맨홀, 도로 파편과 철도 뒤편 건물을 생성합니다. 화면 밖 배경과 가려진 뒷면은 일부 생략된 장면입니다.

## 재빌드

Linux x86-64에서 Rust 및 Cargo, G++, Vulkan SDK 헤더와 로더, GLM, glslangValidator를 설치합니다. 기본 SDK 경로는 /usr입니다. Windows 빌드에는 Rust x86_64-pc-windows-gnu 타깃과 MinGW-w64 POSIX 도구가 추가로 필요합니다.

```sh
bash native/vk/build.sh windows
bash native/vk/build.sh
native/vk/ny-vulkan --capture
```

캡처는 창 없이 같은 파이프라인을 실행해 실행 파일 옆에 1600×900 ny-vulkan.ppm을 저장합니다. Windows에서도 NY-Vulkan.exe --capture를 사용할 수 있습니다. 장면을 다시 추출하려면 저장소 루트에서 Playwright와 Chromium을 설치하고 `node native/vk/export.cjs`를 실행합니다. 고가철도 장면은 추가로 `node native/vk/export.cjs --avenue`를 실행합니다. 브라우저는 장면을 추출하는 개발 과정에서만 사용합니다.
