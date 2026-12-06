# 대공동(챕터 6) 음악 — Suno v5.5 프롬프트 (2026-12-06)

사용자 2026-12-06: "이제 스테이지 6음악을 만들면 되겠다". 지금 대공동은 지역 곡이 없음(`MUSIC.biome`에 cavern 없음), 용 보스는 철거반장 곡(`boss_demolition`, 임시).
연주곡(가사 없음), 게임에서 반복 재생하므로 페이드아웃 없이.

**다른 챕터와 구별되는 소리**: 육포 공장 = 빅비트·글리치, 나이트클럽 = 인더스트리얼 테크노·EBM, 로봇 공장 = 오락실 FM + 군대 행진·장난감 → 대공동은 **마지막 챕터의 크고 어두운 '내려가는' 곡**: 동굴에 울리는 전쟁 북 · 낮게 조율한 무거운 기타 리프 · 끝없이 아래로 떨어지는 80년대 아날로그 신스 아르페지오 · 황금을 뜻하는 금속 종(가믈란풍) · 리자드맨의 원시 타악(쉭쉭 셰이커·뼈 딸깍) · 멀리서 울부짖는 용 같은 낮은 금관 · 인트로와 브레이크에만 비·먼 천둥.

완성되면 `static/game/audio/bgm/cavern.mp3`로 넣고 `config.js` `MUSIC`에 연결:
- `MUSIC.tracks.cavern` + `MUSIC.biome.cavern = 'cavern'`
- 끝의 페이드만 잘라 반복, LUFS 재서 `vol` 맞춤 — 다른 곡과 같은 방식.
- 주의: 실제 곡 이름·회사 이름은 프롬프트에 넣지 않음.

## 1. 스테이지 곡 — 'Descent into the Golden Hollow' (v1)

**[Style]**
```
epic dark descent theme for the final stage of a gritty 90s beat 'em up, a giant collapsed cavern under a ruined city leading down to a golden dragon's nest, massive cavernous war drums and tribal floor toms echoing in a huge stone cave, down-tuned heavy chugging guitar riffs with a slow grinding groove, deep distorted synth bass, a cold 80s analog synth arpeggio that keeps falling downward like an endless descent, a grim heroic minor-key lead melody on distorted guitar and dark analog synth brass, shimmering metallic gamelan-like bells and glinting chimes as the sound of gold, primal reptilian percussion with hissing shakers and bone clicks, ominous low brass swells like a distant dragon roar, faint rain and far thunder only in the intro and the break, 150 BPM, C sharp minor, ancient and doomed but driving forward, the last battle is near, catchy and relentless, loop-friendly, no fade-out, punchy clean mix, wide stereo, good instrument separation, instrumental
Avoid: vocals, lyrics, spoken words, choir singing, techno, EDM drops, circus or toy sounds, happy major key, ambient-only sections, fade-out ending
```

**[Lyrics]**
```
[mood: descending into an ancient golden abyss, the final battle approaches] [energy: ominous start then relentless driving fight] [sound: cavern war drums, heavy down-tuned riffs, falling analog arpeggio, gold bells]

[Intro]
[Distant thunder and rain over a falling analog synth arpeggio, a single huge war drum echoing in the cave, short]

[Verse 1]
[Instrumental - heavy chugging riff, tribal floor toms, deep synth bass, hissing reptilian shakers]

[Chorus]
[Grim heroic lead melody on distorted guitar and dark synth brass, full war drums, gold bells shimmering]

[Instrumental Break]
[Drums drop out, rain and far thunder, gamelan-like gold bells glinting in the dark, a low brass dragon roar swells from below]

[Build-Up]
[Tribal toms speeding up, arpeggio racing downward, snare roll, rising tension]

[Chorus]
[Lead melody harder with double kick, distorted brass answering, bells ringing]

[Outro]
[Hard cut back to the verse riff for looping]
```

조정 요령: 너무 영화음악처럼 느리면 Style 맨 앞에 `relentless action stage theme,` · 메탈 색이 너무 강하면 `heavy chugging guitar riffs` → `gritty distorted guitar stabs`.
