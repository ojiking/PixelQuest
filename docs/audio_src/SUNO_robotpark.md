# 뮤턴트 로봇 공장(챕터 5) 음악 — Suno v5.5 프롬프트 (2026-12-05)

사용자 2026-12-05: "챕터5의 주제가나 보스주제가 를 아직 안정한거 같다". 지금 챕터 5 스테이지는 예전 곡(`stage1`, fallback)이, 보스 뮤턴트 두목은 도살자 곡(`boss_butcher`, 임시)이 나옴.
스테이지 곡 1개 + 보스전 곡 1개. 둘 다 연주곡(가사 없음), 게임에서 반복 재생하므로 페이드아웃 없이.

**다른 챕터와 구별되는 소리**: 육포 공장 = 빅비트·글리치, 나이트클럽 = 인더스트리얼 테크노·EBM → 로봇 공장은 **버려진 놀이공원의 일그러진 칼리오페(증기 오르간)·오르골·서커스 행진 + 쇳소리 공장 리듬**. 놀이공원 멜로디가 녹슬어 음정이 어긋나고, 그 밑을 기계가 두들기는 느낌.

완성되면 `static/game/audio/bgm/robotpark.mp3`, `boss_mutant.mp3`로 넣고 `config.js` `MUSIC`에 연결:
- `MUSIC.biome.robotpark = 'robotpark'` (지금은 없음 → fallback)
- `MUSIC.boss.rp_boss = 'boss_mutant'` (지금은 `'boss_butcher'` 임시)
- 끝의 페이드만 잘라 반복, LUFS 재서 `vol` 맞춤 — 다른 곡과 같은 방식.

## 1. 스테이지 곡 — 'Rust Carnival'

**[Style]**
```
industrial carnival breakbeat, warped detuned calliope steam-organ melody and wobbly music-box arpeggios like a broken amusement park, 128 BPM, E minor, oom-pah circus bass played on distorted sawtooth synth, punchy breakbeat drums with heavy snare, factory machine percussion as rhythm (servo motor whirs, pneumatic piston hiss, riveting gun bursts, roller coaster chain clack, welding sparks crackle), tape warble and pitch wobble on the organ, robotic beeps and vocoder-style synth chops without words, gritty 90s arcade FM synth counter-melody, sinister playful mood, creepy fun-house energy, relentless driving groove, loop-friendly, no fade-out, punchy clean production, wide stereo, good instrument separation, instrumental
Avoid: vocals, lyrics, spoken words, happy clean circus, soft ambient pads only, fade-out ending
```

**[Lyrics]**
```
[mood: creepy fun-house, sinister but playful] [energy: driving, builds in waves] [sound: warped calliope, breakbeats, machine clanks]

[Intro]
[Broken music box melody slowing down, servo whir, roller coaster chain clack]

[Verse 1]
[Instrumental - detuned calliope melody over breakbeat, oom-pah distorted bass, riveting gun bursts on the offbeat]

[Build-Up]
[Organ pitch bends upward, piston hiss rhythm speeds up, snare roll]

[Drop]
[Full groove, FM synth counter-melody, calliope hook doubled]

[Instrumental Break]
[Breakdown - only music box and machine percussion, robotic beep chops]

[Build-Up]
[Circus march snare, rising wobbly organ]

[Drop]
[Main calliope hook returns heavier, double-time hi-hats]

[Outro]
[Hard cut back to the intro groove for looping]
```

## 2. 보스전 곡 — 'Mutant Ringmaster' (뮤턴트 두목: 1차 맨몸 → 2차 외골격 로봇)

**[Style]**
```
heavy circus metal boss battle, menacing detuned calliope organ and twisted ringmaster circus march theme, 150 BPM, C minor, chugging down-tuned metal guitar riffs, booming industrial drums with double kick bursts like gatling gun fire, hydraulic stomp hits and giant claw clamp clangs as percussion, flamethrower whoosh swells, distorted sawtooth bass, glitchy robotic vocoder-style synth stabs without words, brass-like FM synth fanfare, sinister carnival fanfare turned monstrous, relentless boss fight intensity, loop-friendly, no fade-out, punchy clean mix, wide stereo, good instrument separation, instrumental
Avoid: vocals, lyrics, spoken words, slow tempo, calm sections, fade-out ending
```

**[Lyrics]**
```
[mood: monstrous and grotesque, twisted carnival] [energy: maximum, unrelenting] [sound: calliope organ, metal riffs, gatling drums]

[Intro]
[Ringmaster fanfare on warped organ, heavy stomp, distorted bass swell]

[Drop]
[Full assault, chugging guitar riff, circus march boss theme on FM brass]

[Verse 1]
[Instrumental - double kick gatling bursts, claw clamp clangs, organ stabs]

[Build-Up]
[Machine power-up whine rising, snare roll, sirens]

[Drop]
[Boss theme doubled, heavier and faster, flamethrower swells]

[Instrumental Break]
[Glitch breakdown - robotic synth stutters, hydraulic hiss, broken music box]

[Drop]
[Final heaviest drop, everything together]

[Outro]
[Hard cut back to the first drop for looping]
```

> 2차전(외골격)에 따로 곡을 바꾸고 싶으면 보스 곡을 두 개(`boss_mutant`·`boss_mutant_exo`)로 만들어 단계가 바뀔 때 갈아 끼울 수 있음 — 원하면 말해 줄 것.
