# 뮤턴트 로봇 공장(챕터 5) 음악 — Suno v5.5 프롬프트 (2026-12-05)

사용자 2026-12-05: "챕터5의 주제가나 보스주제가 를 아직 안정한거 같다". 지금 챕터 5 스테이지는 예전 곡(`stage1`, fallback)이, 보스 뮤턴트 두목은 도살자 곡(`boss_butcher`, 임시)이 나옴.
스테이지 곡 1개 + 보스전 곡 1개. 둘 다 연주곡(가사 없음), 게임에서 반복 재생하므로 페이드아웃 없이.

**다른 챕터와 구별되는 소리**: 육포 공장 = 빅비트·글리치, 나이트클럽 = 인더스트리얼 테크노·EBM → 로봇 공장은 **80·90년대 오락실 FM 신스 리드가 주인공 + 버려진 놀이동산(회전목마 오르간 왈츠·롤러코스터·놀이기구 안내 차임·오락실 기계 소리) + 공장 쇳소리 리듬**.

> v2 (2026-12-05) 사용자: "이건 놀이동산 보다는 서커스가 연상되는 느낌인데, 그리고 80년대 90년대 오락실의감성은 많이 죽은거 같아" → 서커스 행진·링마스터 팡파르·움파 베이스를 빼고, 오락실 FM 음원 리드·짧고 귀에 박히는 멜로디·오락실 드럼을 앞에 세움. 놀이동산 색은 회전목마 왈츠 오르간·롤러코스터 체인·놀이기구 차임으로.

완성되면 `static/game/audio/bgm/robotpark.mp3`, `boss_mutant.mp3`로 넣고 `config.js` `MUSIC`에 연결:
- `MUSIC.biome.robotpark = 'robotpark'` (지금은 없음 → fallback)
- `MUSIC.boss.rp_boss = 'boss_mutant'` (지금은 `'boss_butcher'` 임시)
- 끝의 페이드만 잘라 반복, LUFS 재서 `vol` 맞춤 — 다른 곡과 같은 방식.

> v3 (2026-12-05) 사용자: "이번에는 너무 정직한 놀이동산 같은 음악이고 액션물 같지 않아." → **액션이 주인공, 놀이동산은 양념**. 멜로디·리듬은 오락실 벨트스크롤 액션(디스토션 기타 리프 + FM 리드 + 빠른 드럼)이 끌고, 놀이동산 소리는 일그러지고 음침하게 비틀어 인트로·브레이크·필인에만 잠깐(멜로디를 맡기지 않음). 왈츠·밝은 차임·'heroic but eerie' 같은 밝은 말은 뺌.

## 1. 스테이지 곡 — 'Scrap Yard Riot' (v3)

**[Style]**
```
hard-hitting 90s arcade beat 'em up action theme, aggressive driving tempo 150 BPM, E minor, distorted palm-muted guitar riffs locked with a punchy slap FM synth bass, fast energetic drums with heavy snare and double-time hi-hats, fierce early-90s arcade FM synth lead playing a tough memorable street-fighting hook with pitch bends, industrial metal hits on the beat (piston slams, anvil clanks, grinding machinery), dark warped amusement park textures only as background seasoning: a few seconds of detuned slowed-down carousel organ, rusty roller coaster chain grinding, glitched ride announcement chime, tense gritty urban ruin mood, relentless forward momentum, loop-friendly, no fade-out, punchy mix with modern clarity, instrumental
Avoid: vocals, lyrics, spoken words, cheerful theme park music, waltz, circus march, happy chimes, whimsical, orchestral, ambient, slow sections, fade-out ending
```

**[Lyrics]**
```
[mood: gritty, aggressive, dangerous ruined theme park factory] [energy: high, relentless arcade action] [sound: distorted guitar riff, FM synth lead, slap bass, machine hits]

[Intro]
[Slowed detuned carousel organ for two bars, then a heavy machine slam cuts it off]

[Verse 1]
[Instrumental - palm-muted guitar riff and slap FM bass, punchy drums, piston slams on the backbeat]

[Chorus]
[Main hook - fierce FM synth lead with guitar doubling, full drums]

[Verse 2]
[Riff gets heavier, anvil clanks, short FM stabs]

[Instrumental Break]
[Drums and bass only, rusty coaster chain grinding, glitched chime, building tension]

[Build-Up]
[Snare roll, rising FM arpeggio]

[Chorus]
[Main hook returns harder, pitch-bend FM lead solo over the riff]

[Outro]
[Hard cut back to the verse riff for looping]
```

## 2. 보스전 곡 — 'Iron Ringleader' (v3, 뮤턴트 두목: 1차 맨몸 → 2차 외골격 로봇)

**[Style]**
```
brutal 90s arcade boss battle action theme, 165 BPM, D minor, heavy down-tuned chugging guitar riffs with tight double kick bursts, screaming early-90s arcade FM synth lead and distorted FM brass stabs in unison on a menacing boss hook, fast slap FM bass, crashing industrial percussion (hydraulic stomps, giant claw clamps, gatling gun rattle fills), a single warped slowed carousel organ stab as an evil sting before each drop, life-or-death urgency, unrelenting intensity, loop-friendly, no fade-out, punchy mix with modern clarity, instrumental
Avoid: vocals, lyrics, spoken words, cheerful theme park music, waltz, circus march, whimsical, orchestral, slow tempo, calm sections, fade-out ending
```

**[Lyrics]**
```
[mood: menacing, brutal, monstrous machine] [energy: maximum boss fight] [sound: chugging guitars, FM lead and brass, double kick, hydraulic stomps]

[Intro]
[Warped carousel organ stab, warning siren bleeps, giant hydraulic stomp]

[Verse 1]
[Instrumental - chugging guitar riff, double kick bursts, slap FM bass]

[Chorus]
[Boss hook - screaming FM lead and FM brass in unison, gatling rattle fills]

[Instrumental Break]
[Half-time heavy breakdown, hydraulic hiss, claw clamp clangs]

[Build-Up]
[Machine power-up whine rising, snare roll]

[Chorus]
[Boss hook heavier and faster, shredding pitch-bend FM solo]

[Outro]
[Hard cut back to the first verse riff for looping]
```

> 2차전(외골격)에 곡을 따로 바꾸고 싶으면 보스 곡을 두 개(`boss_mutant`·`boss_mutant_exo`)로 만들어 단계가 바뀔 때 갈아 끼울 수 있음 — 원하면 말해 줄 것.
