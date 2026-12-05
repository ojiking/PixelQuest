# 뮤턴트 로봇 공장(챕터 5) 음악 — Suno v5.5 프롬프트 (2026-12-05)

사용자 2026-12-05: "챕터5의 주제가나 보스주제가 를 아직 안정한거 같다". 지금 챕터 5 스테이지는 예전 곡(`stage1`, fallback)이, 보스 뮤턴트 두목은 도살자 곡(`boss_butcher`, 임시)이 나옴.
스테이지 곡 1개 + 보스전 곡 1개. 둘 다 연주곡(가사 없음), 게임에서 반복 재생하므로 페이드아웃 없이.

**다른 챕터와 구별되는 소리**: 육포 공장 = 빅비트·글리치, 나이트클럽 = 인더스트리얼 테크노·EBM → 로봇 공장은 **80·90년대 오락실 FM 신스 리드가 주인공 + 버려진 놀이동산(회전목마 오르간 왈츠·롤러코스터·놀이기구 안내 차임·오락실 기계 소리) + 공장 쇳소리 리듬**.

> v2 (2026-12-05) 사용자: "이건 놀이동산 보다는 서커스가 연상되는 느낌인데, 그리고 80년대 90년대 오락실의감성은 많이 죽은거 같아" → 서커스 행진·링마스터 팡파르·움파 베이스를 빼고, 오락실 FM 음원 리드·짧고 귀에 박히는 멜로디·오락실 드럼을 앞에 세움. 놀이동산 색은 회전목마 왈츠 오르간·롤러코스터 체인·놀이기구 차임으로.

완성되면 `static/game/audio/bgm/robotpark.mp3`, `boss_mutant.mp3`로 넣고 `config.js` `MUSIC`에 연결:
- `MUSIC.biome.robotpark = 'robotpark'` (지금은 없음 → fallback)
- `MUSIC.boss.rp_boss = 'boss_mutant'` (지금은 `'boss_butcher'` 임시)
- 끝의 페이드만 잘라 반복, LUFS 재서 `vol` 맞춤 — 다른 곡과 같은 방식.

## 1. 스테이지 곡 — 'Rust Coaster' (v2)

**[Style]**
```
80s 90s arcade beat 'em up stage theme, bright catchy FM synth lead melody with fast arpeggios and pitch bends, early-90s arcade FM sound chip timbre, punchy gated arcade drums with snappy snare, slap FM bass driving eighth notes, 140 BPM, A minor, haunted abandoned amusement park flavor: detuned merry-go-round band organ playing a broken waltz counter-melody, roller coaster lift-chain clack and drop whoosh, ride bell chimes, coin-op game cabinet bleeps, rusty factory machine hits on the backbeat (piston hiss, metal clank), heroic but eerie mood, memorable hook repeated, loop-friendly, no fade-out, punchy retro production with modern clarity, instrumental
Avoid: vocals, lyrics, spoken words, circus march, ringmaster fanfare, oom-pah bass, clown music, orchestral, ambient, fade-out ending
```

**[Lyrics]**
```
[mood: eerie but heroic, abandoned amusement park at night] [energy: driving arcade stage] [sound: FM synth lead, arcade drums, broken carousel organ]

[Intro]
[Coin insert bleep, roller coaster lift chain clacking up, broken carousel organ waltz fades in]

[Verse 1]
[Instrumental - catchy FM synth lead melody over gated arcade drums and slap FM bass]

[Pre-Chorus]
[Carousel organ answers the lead, rising arpeggios, piston hiss on the beat]

[Chorus]
[Main hook - FM lead doubled an octave up, coaster drop whoosh, full drums]

[Instrumental Break]
[Detuned carousel waltz alone, ride bell chimes, metal clanks, game cabinet bleeps]

[Build-Up]
[Fast FM arpeggio climb, snare roll]

[Chorus]
[Main hook returns brighter, pitch-bend lead solo]

[Outro]
[Hard cut back to the verse groove for looping]
```

## 2. 보스전 곡 — 'Mutant Machine' (v2, 뮤턴트 두목: 1차 맨몸 → 2차 외골격 로봇)

**[Style]**
```
80s 90s arcade boss battle theme, aggressive FM synth lead with fast minor-key riffs and screaming pitch bends, early-90s arcade FM sound chip timbre, distorted FM brass stabs, hard rock arcade drums with double kick bursts, fast slap FM bass, 160 BPM, D minor, menacing broken amusement park undertone: warped carousel organ stabs, roller coaster chain grinding, giant machine stomp hits, hydraulic hiss, gatling gun rattle on fills, urgent life-or-death tension, memorable boss riff hook, loop-friendly, no fade-out, punchy retro production with modern clarity, instrumental
Avoid: vocals, lyrics, spoken words, circus march, ringmaster fanfare, oom-pah, clown music, orchestral, slow tempo, fade-out ending
```

**[Lyrics]**
```
[mood: menacing, urgent, monstrous machine] [energy: maximum arcade boss] [sound: FM lead riffs, FM brass, double kick drums]

[Intro]
[Warning siren bleeps, heavy machine stomp, warped carousel organ stab]

[Verse 1]
[Instrumental - aggressive FM lead boss riff over double kick drums and slap FM bass]

[Chorus]
[Boss hook - FM brass stabs and lead in unison, gatling rattle fills]

[Instrumental Break]
[Hydraulic hiss, grinding coaster chain, short organ stabs, bass riff alone]

[Build-Up]
[Machine power-up whine rising, fast FM arpeggios, snare roll]

[Chorus]
[Boss hook heavier, screaming pitch-bend lead solo]

[Outro]
[Hard cut back to the first verse riff for looping]
```

> 2차전(외골격)에 곡을 따로 바꾸고 싶으면 보스 곡을 두 개(`boss_mutant`·`boss_mutant_exo`)로 만들어 단계가 바뀔 때 갈아 끼울 수 있음 — 원하면 말해 줄 것.
