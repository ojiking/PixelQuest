# 육포 공장(챕터 3) 음악 — Suno v5.5 프롬프트 (2026-12-02)

사용자 요청: 스테이지 곡 1개 + 보스전 곡 1개, **빅비트와 글리치 효과는 꼭**. 둘 다 연주곡(가사 없음), 게임에서 반복 재생하므로 페이드아웃 없이.
완성되면 `static/game/audio/bgm/factory.mp3`, `boss_butcher.mp3`로 넣고 `config.js` `MUSIC`에 연결 (끝의 페이드만 잘라 반복, LUFS 재서 `vol` 맞춤 — 다른 곡과 같은 방식).

## 1. 스테이지 곡 — 'Jerky Line'

**[Style]**
```
big beat industrial breakbeat, chopped funky breakbeat drums with heavy compressed snare, 132 BPM, D minor, distorted acid 303 bassline, metallic factory percussion (anvil hits, clanking chains, hydraulic press hiss, conveyor belt rattle as rhythm), glitch edits: stuttering beat repeats, bit-crushed drum fills, tape-stop drops, granular vocal chops of screams, gritty 90s arcade FM synth lead hook, distorted guitar power-chord stabs, dark B-movie horror mood, relentless driving groove, loop-friendly, no fade-out, punchy clean production, wide stereo, good instrument separation, instrumental
Avoid: vocals, lyrics, happy major key, soft ambient pads only, fade-out ending
```

**[Lyrics]**
```
[mood: grimy and relentless] [energy: driving, builds in waves] [sound: big beat breaks, industrial clanks, glitch stutters]

[Intro]
[Machine hiss, conveyor rattle, filtered breakbeat fades in]

[Verse 1]
[Instrumental - acid bassline and chopped breakbeat, metal clanks on the offbeat]

[Build-Up]
[Glitch stutter roll, bit-crushed snare fill, tape-stop]

[Drop]
[Full big beat groove, FM synth hook, distorted guitar stabs]

[Instrumental Break]
[Breakdown - only drums and hydraulic press hits, granular scream chops]

[Build-Up]
[Rising siren synth, stuttering beat repeats]

[Drop]
[Main hook returns heavier, double-time hi-hats]

[Outro]
[Hard cut back to the intro groove for looping]
```

## 2. 보스전 곡 — 'Steel Mask Butcher'

**[Style]**
```
aggressive big beat boss battle, heavy distorted breakbeat drums with booming kicks, 145 BPM, C minor, menacing detuned sawtooth bass with filthy distortion, sharp cleaver-chop metal stabs and slicing blade swooshes as percussion, industrial hammer hits, glitch chaos: rapid beat stutters, buffer-repeat freezes, bit-crushed and pitch-dropped fills, reversed cymbal swells, glitched choir hits, sinister 90s arcade FM synth riff, chugging down-tuned metal guitar riffs, horror organ stabs, relentless boss fight intensity, loop-friendly, no fade-out, punchy clean mix, wide stereo, good instrument separation, instrumental
Avoid: vocals, lyrics, slow tempo, calm sections, fade-out ending
```

**[Lyrics]**
```
[mood: monstrous and terrifying] [energy: maximum, unrelenting] [sound: big beat breaks, glitch stutters, metal riffs]

[Intro]
[Heavy footsteps, chains dragging, distorted bass swell into glitch stutter]

[Drop]
[Full big beat assault, chugging guitar riff, FM synth boss theme]

[Verse 1]
[Instrumental - breakbeat with cleaver-chop stabs and horror organ]

[Build-Up]
[Buffer-repeat freeze, pitch-dropped snare roll, rising sirens]

[Drop]
[Boss theme doubled with choir hits, double-time breaks]

[Instrumental Break]
[Glitch breakdown - stuttering drums, reversed swells, blade swooshes]

[Drop]
[Final heaviest drop, everything together]

[Outro]
[Hard cut back to the first drop for looping]
```
