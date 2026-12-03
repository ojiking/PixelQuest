# 소리 파일 폴더

| 폴더 | 내용 | 이름 규칙 |
|---|---|---|
| `bgm/` | 배경 음악 (반복 재생) | 화면·장면 이름: `title.mp3`, `hideout.mp3`, `stage_city.mp3`, `boss.mp3`, `bonus_road.mp3` … |
| `sfx/` | 녹음·외부 효과음 (지금 효과음은 대부분 `js/sfx.js`에서 WebAudio로 합성) | 동작 이름: `punch_heavy.mp3`, `car_crash.mp3` … |

- 새 곡을 넣으면 `js/config.js`의 `MUSIC`에 이름·경로·음량을 한 줄 추가하고, 원하는 화면에서 `playMusic('이름')`을 부른다 (`js/music.js`).
- 형식은 mp3(모든 브라우저 지원). 용량을 줄이려면 128kbps 이하 권장.
- 원본(무손실·작업 파일)은 여기 두지 말고 따로 보관 — 이 폴더는 게임이 그대로 내려받는 파일만.

## 지금 있는 곡
| 파일 | 쓰는 곳 |
|---|---|
| `bgm/title.mp3` | 타이틀 화면 |
| `bgm/stage1.mp3` | 챕터마다 첫 번째 스테이지 (`MUSIC.stages[0]`) |

## 효과음 (시범, `config.js` `SFX_SAMPLES`)
| 폴더 | 파일 |
|---|---|
| `sfx/hit/` | punch_light(_2,_3) · punch_heavy(_2,_3) · blunt_bone(_2,_3) · blade_flesh(_2,_3) · kill_gore_1~3 · body_slam_1~2 · body_fall_1 · whoosh_light · whoosh_heavy |
| `sfx/voice_hero/` | kiai · roar · hup |
| `sfx/voice_enemy/` | hurt · death · brute_groan |
| `sfx/robot/` | happy · down |

- 힉스필드 Mirelo(효과음 생성)로 만듦. 넣을 때 앞 무음을 자르고 최대 음량을 -1.5dB로 맞춤(ffmpeg, 96kbps 모노). 타격음은 연타 때 뭉개지지 않게 꼬리를 짧게(주먹 0.7초, 휘두름 0.45초, 나머지 약 1.1초).
- 같은 묶음에 변형을 더 넣으려면 파일을 추가하고 `SFX_SAMPLES.sets.<묶음>.files`에 이름을 넣으면 무작위로 골라 재생.

## 채찍 여전사 웃음 (`sfx/laugh/`, 2026-12-03)
| 파일 | 쓰는 곳 |
|---|---|
| `sfx/laugh/laugh_1.mp3` | 기본 웃음 '오호호호호!!' (사용자 승인: 1.3배 빠르게) — `js/scream.js` `laugh()`, 수치 `config.js` `NIGHTCLUB_FOES.laugh` |
| `sfx/laugh/laugh_2~6.mp3` | 비교용 후보 (무기방 소리 탭 Shift+;로 들어 봄) |

- 후보를 더 넣으려면 `laugh_7.mp3`처럼 넣고 `NIGHTCLUB_FOES.laugh.files`에 이름을 추가. 없는 파일은 건너뜀(하나도 없으면 `taunt/laugh_*`를 높여서, 그것도 없으면 합성 '호호호').

## 채찍 소리 후보 (`sfx/whip/`, 2026-12-03, 시험 중)
| 파일 | 쓰는 곳 |
|---|---|
| `sfx/whip/swing_1~3.mp3` | 휘두름 '휙' (1·2 = Seed Audio 1.0, 3 = Mirelo) |
| `sfx/whip/crack_1.mp3` | '딱' (Seed Audio 1.0) |
| `sfx/whip/crack_2·3.mp3` | '휘익-딱'이 한 파일에 (가장 큰 곳을 타격 순간에 맞춰 틂) |

- 묶음·순서는 `js/config.js` `WHIP_SFX.sets`, 재생 `js/sfx.js` `whip()`. 무기방 소리 탭 Shift+/로 고르고 Shift+'로 들어 봄. 본 게임 기본은 사용자 승인 전까지 예전 합성음.
- 0.45~0.6초로 자르고 끝 페이드, 최대 -1dB('딱')·-3dB('휙'), 96kbps 모노.
