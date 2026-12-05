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

> v4 (2026-12-05) 사용자가 참고 영상(유명 놀이공원 보트 놀이기구의 순진한 동요풍 행진곡 — 인형 오케스트라·글로켄슈필·오르골·아코디언·피치카토)을 주며: "나는 이런 음악이 뒤틀어져서 격투용 음악이 된 느낌을 만들고 싶다". → 순진한 놀이기구 동요풍 **우리만의 새 멜로디**가 인트로에 잠깐 나오다 테이프가 늘어지며 단조로 뒤틀리고, 그 **같은 멜로디가 디스토션 기타·오락실 FM 리드로 격투 후렴이 됨**. 놀이기구 악기(오르골·글로켄슈필·장난감 피아노·아코디언)는 망가진 채 리프 사이사이에.
> 같은 날 덧붙임: "게다가 밀리터리 요소도 있지" → 행진곡 바탕을 군대 행진으로: 군악 스네어 행진 리듬(롤·러프)·군화 발 구르기·나팔 신호·팀파니, 장난감 병정 행진이 전쟁 기계 행진으로 뒤틀림.
> 같은 날 덧붙임: "빅비트 감성도 추가해봐" → 드럼을 쪼갠 펑크 브레이크비트로, 애시드 303 꾸룩 베이스·필터 스윕·스크래치·사이렌·리버스 심벌 빌드업. 육포 공장(빅비트·글리치)과 겹치지 않게 장난감 오케스트라·군대 행진·오락실 FM 리드가 이 챕터의 얼굴.
> 스테이지 곡 완성 (2026-12-05, v5 프롬프트): `static/game/audio/bgm/robotpark.mp3`로 연결. 사용자: "보스전곡은 서론이 필요없이 시작하자 마자 비트가 밀려오는 곡이 필요하다" · "지금 프롬프트로곡을 짜면 앞에 서론이 너무 길어" → 보스 곡 v6은 인트로 없이 첫 마디부터 전부 쏟아짐(장난감 오르골은 드롭 사이 짧은 찌르기로만).
> 주의: 실제 곡 이름·회사 이름은 프롬프트에 넣지 않음(Suno가 막고, 남의 곡 흉내가 됨) — 분위기만 말로 설명하고 멜로디는 새로.

## 1. 스테이지 곡 — 'Toy Parade Riot' (v5)

**[Style]**
```
twisted children's theme park ride tune turned into a 90s arcade fighting stage theme, starts as an innocent sing-song nursery-rhyme style toy soldier march on toy orchestra (glockenspiel, music box, toy piano, accordion, pizzicato strings, tiny toy snare), then the tape warps, slows and detunes into a sinister minor key and slams into heavy action: big beat breakbeat groove: chopped heavy funk breakbeats, squelchy acid 303 bassline, fat distorted bass riff, filter sweeps, vinyl scratches, siren wails, reverse cymbal build-ups, distorted palm-muted guitar riffs, punchy slap FM bass, the same simple childlike melody becomes the fighting hook played by a fierce early-90s arcade FM synth lead and distorted guitar, military march backbone: rattling marching snare cadences with rolls and flams, stomping army boots, bugle call fanfares on distorted FM brass, timpani hits, broken toy instruments and creepy music box fragments popping in between riffs, mechanical clanks on the backbeat, 140 BPM, E minor, toy soldiers turned war machine, creepy-cute gone violent, catchy and relentless, loop-friendly, no fade-out, punchy clean mix, instrumental
Avoid: vocals, lyrics, spoken words, children singing, happy ending, circus march, orchestral film score, ambient, slow sections after the intro, fade-out ending
```

**[Lyrics]**
```
[mood: innocent toy-land ride turned into a war march] [energy: cute intro then relentless fight] [sound: toy orchestra, big beat breaks, acid bass, marching snare, FM synth lead]

[Intro]
[Innocent sing-song toy soldier march, glockenspiel, music box and tiny toy snare, cheerful for four bars]

[Tape Stop]
[Melody warps, slows down and drops into a detuned minor key, music box breaks]

[Verse 1]
[Instrumental - chopped big beat breakbeat, acid 303 bassline, marching snare cadence with rolls, stomping boots, broken toy piano stabs between riffs]

[Chorus]
[The same childlike melody as a fierce FM synth lead and distorted guitar in minor key, full drums]

[Instrumental Break]
[Creepy slowed music box over a lone military snare and marching boots, then a distorted bugle call and a heavy slam]

[Build-Up]
[Filter sweep rising, siren wail, reverse cymbal, glockenspiel and FM arpeggio racing up, snare roll, vinyl scratch]

[Chorus]
[Twisted toy melody hook harder over the full breakbeat and acid bass, pitch-bend FM solo]

[Outro]
[Hard cut back to the verse riff for looping]
```

## 2. 보스전 곡 — 'Broken Toybox Tyrant' (v6 — 인트로 없음, 뮤턴트 두목: 1차 맨몸 → 2차 외골격 로봇)

**[Style]**
```
no intro, the full beat slams in on the very first beat at maximum energy, brutal 90s arcade boss battle theme, crushing big beat breakbeats with double kick bursts, down-tuned chugging guitars, squelchy acid 303 bass, fast slap FM bass, a twisted sing-song nursery-rhyme style melody in a dark minor key as the boss hook on screaming early-90s arcade FM synth lead and distorted FM brass, war march drive (thundering military snare rolls, timpani, marching boots, distorted bugle charge calls), industrial hits (hydraulic stomps, claw clamps, gatling rattle fills), sirens and scratches, short warped music box and toy glockenspiel stabs only as stings between phrases, 165 BPM, D minor, nightmare toy army war machine, relentless from start to end, loop-friendly, no fade-out, punchy clean mix, instrumental
Avoid: intro, slow build, ambient opening, solo music box opening, vocals, lyrics, spoken words, children singing, cheerful, circus march, orchestral film score, calm sections, fade-out ending
```

**[Lyrics]**
```
[mood: nightmare toy army, monstrous war machine] [energy: maximum from the first second] [sound: big beat breaks, chugging guitars, FM lead boss hook, military snare]

[Drop]
[Everything at once from the first beat - breakbeat, double kick, chugging riff, acid bass, FM lead boss hook]

[Verse 1]
[Instrumental - chugging guitar riff and slap FM bass, military snare rolls, toy glockenspiel stabs]

[Chorus]
[Twisted nursery boss hook - FM lead and FM brass in unison, gatling fills, bugle charge]

[Instrumental Break]
[Short broken music box sting, then half-time big beat breakdown with acid squelch and scratches]

[Build-Up]
[Machine power-up whine and siren rising, snare roll, timpani]

[Chorus]
[Boss hook heavier and faster, shredding pitch-bend FM solo]

[Outro]
[Hard cut straight back to the first drop for looping]
```

> 2차전(외골격)에 곡을 따로 바꾸고 싶으면 보스 곡을 두 개(`boss_mutant`·`boss_mutant_exo`)로 만들어 단계가 바뀔 때 갈아 끼울 수 있음 — 원하면 말해 줄 것.


## 결과 (2026-12-05)
- 보스 곡: 사용자 업로드 '뮤턴트-놀이공원-보스전' → "보스전이다 서론은 네가 적당히 생략시켜줘". 서론 14.8초를 자르고 172 BPM 121마디(14.80–183.54초)만 써서 반복 → `static/game/audio/bgm/boss_mutant.mp3`, 원본 `docs/audio_src/music_boss_mutant_suno.mp3`.
