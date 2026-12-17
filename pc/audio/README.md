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
| `bgm/cuts.mp3` | 챕터 시작 컷신 (인트로 곡 전체판) |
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

## 여성 목소리 (`sfx/voice_f/`, `sfx/voice_queen/`, 2026-12-03 '[fvoice]', 기본 켬)
| 파일 | 쓰는 곳 |
|---|---|
| `sfx/voice_f/kiai_1~8.mp3` · `hup_1·2.mp3` | 여성 적 공격 시작 기합 · 재주넘기 '흡!' |
| `sfx/voice_f/taunt_1~6.mp3` | 회피·채찍 맞힌 뒤 짧은 비웃음 (긴 '오호호호호!!'는 `laugh/`) |
| `sfx/voice_f/hurt_1~8.mp3` | 맞음 '윽!' (여자 관객도 작게) |
| `sfx/voice_f/shriek_1~3` · `death_1~3` · `death_long_1·2` · `fall_1·2` · `burn_1.mp3` | 팔다리 잘림·머리 날아감 / 단말마 / 추락 / 불 패닉 |
| `sfx/voice_queen/roar_1·2` · `grunt_1~5` · `death_1.mp3` | 여왕 격노 포효 / 도약·철구 기합·맞음 / 최후 비명 |

- 힉스필드 Seed Audio 1.5로 만들어 잘라(80Hz 아래 깎음) -16 LUFS로 맞춤, 96kbps 모노. 프롬프트는 `docs/SOUND_AND_ART.md`.
- 묶음은 `js/config.js` `FVOICE.pools`, 재생 `js/scream.js`(`scream`·`fvoice`). 변형을 더 넣으려면 파일을 넣고 묶음에 이름을 추가. 무기방 소리 탭 Shift+, = 켬/끔, Shift+. = 들어 보기.

## 총소리 · 전기 소리 (`sfx/gun/`, `sfx/elec/`, 2026-12-04 '[gunsfx]'·'[elecsfx]', 시험 중)
| 파일 | 쓰는 곳 |
|---|---|
| `sfx/gun/rivet_*`·`bang_*` | 리벳총 한 발 (후보 1~4) |
| `sfx/gun/mg_shot_*`·`mg_loop_*.wav`·`spin.wav` | 해골 로봇 회전 기관총 한 발 / 연사 고리 / 총열 '위잉' |
| `sfx/gun/cannon_*` | 보스 외골격 회전포 |
| `sfx/gun/ping_*`·`thud_*`·`casing_*` | 탄 맞음 · 탄피 |
| `sfx/elec/snap_*`·`burst_*`·`zap_shock_b` | 전기 '파직'·'빠직' (전기 바닥 생김·전류 폭탄·감전 순간) |
| `sfx/elec/buzz_*.wav`·`shock_*_loop.wav`·`flail_*` | 전기 바닥 '지지직' 고리 / 감전 지글 고리 / 여왕 전기 철구 |

- 힉스필드 Seed Audio 1.0으로 만들어 소리 시작에 맞춰 자르고 고음을 깎음(프롬프트·편집은 `docs/SOUND_AND_ART.md`). 한 번 소리는 mp3 96k, 반복음은 22kHz wav(이음매).
- 묶음은 `js/config.js` `GUN_SFX`·`ELEC_SFX`, 재생 `js/gunsfx.js`. 무기방 소리 탭 Shift+1~4·6~9 = 종류별 후보, Shift+5·0 = 들어 보기.
