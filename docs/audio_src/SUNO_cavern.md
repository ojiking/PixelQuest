# 대공동(챕터 6) 음악 — Suno v5.5 프롬프트 (2026-12-06)

사용자 2026-12-06: "이제 스테이지 6음악을 만들면 되겠다". 지금 대공동은 지역 곡이 없음(`MUSIC.biome`에 cavern 없음), 용 보스는 철거반장 곡(`boss_demolition`, 임시).
연주곡(가사 없음), 게임에서 반복 재생하므로 페이드아웃 없이.

**다른 챕터와 구별되는 소리**: 육포 공장 = 빅비트·글리치, 나이트클럽 = 인더스트리얼 테크노·EBM, 로봇 공장 = 오락실 FM + 군대 행진·장난감 → 대공동은 **마지막 챕터의 크고 어두운 '내려가는' 곡**: 동굴에 울리는 전쟁 북 · 낮게 조율한 무거운 기타 리프 · 끝없이 아래로 떨어지는 80년대 아날로그 신스 아르페지오 · 황금을 뜻하는 금속 종(가믈란풍) · 리자드맨의 원시 타악(쉭쉭 셰이커·뼈 딸깍) · 멀리서 울부짖는 용 같은 낮은 금관 · 인트로와 브레이크에만 비·먼 천둥.

완성되면 `static/game/audio/bgm/cavern.mp3`로 넣고 `config.js` `MUSIC`에 연결:
- `MUSIC.tracks.cavern` + `MUSIC.biome.cavern = 'cavern'`
- 끝의 페이드만 잘라 반복, LUFS 재서 `vol` 맞춤 — 다른 곡과 같은 방식.
- 주의: 실제 곡 이름·회사 이름은 프롬프트에 넣지 않음.

> v2 (2026-12-06) 사용자: "조금 더 레트로 감성이 있었으면 해. 이게 오락실 게임의 오마쥬라는걸 잊지마" → 영화음악·현대 메탈 질감을 빼고 **90년대 초 오락실 벨트스크롤 마지막 스테이지 곡**으로: 오락실 FM 음원이 멜로디를 끌고, 오락실 샘플 드럼·FM 슬랩 베이스·오케스트라 히트·짧고 귀에 박히는 후렴. 동굴·황금·용 색은 FM 종소리·FM 금관 울부짖음·에코로만.

> v3 (2026-12-06) 사용자: "어두운 느낌은 유지해줘" → v2의 레트로 오락실 소리는 그대로, 밝은 말(heroic·bright·nostalgic)을 빼고 어둡고 음산하게: 프리지안 단조·반음 하강, 낮은 음역의 떨리는(디튠) FM 리드, 음침한 FM 오르간 패드, 무거운 하프타임 마디, 불길한 반음 긴장.

> 완성 (2026-12-06, v3 프롬프트): 사용자 곡 'Dragons Lair' → `static/game/audio/bgm/cavern.mp3`(147 BPM, 126마디 205.37초로 잘라 반복, -15.5 LUFS, 음량 .48), 원본 `music_cavern_suno.mp3`, 연결 `MUSIC.biome.cavern`.

## 3. 스테이지 곡 — 'Golden Hollow' (v3, 어두운 레트로 오락실) ← 지금 쓸 것

**[Style]**
```
dark early 90s arcade beat 'em up final stage music, authentic retro arcade FM sound chip timbres, ominous and menacing, a brooding minor-key melody hook in phrygian mode on a low detuned FM synth lead, creeping chromatic descending lines, dread-filled FM organ pads, grim slap FM bass riff, crunchy sampled arcade drum kit with heavy gated snare and rolling tom fills, dark orchestra hit stabs, gritty FM distortion guitar riff like 16-bit era sound chips, sinister low FM brass, a cold falling FM arpeggio like sinking deeper into a black cave, eerie FM bell chimes glinting like hidden gold in the dark, a deep FM brass growl like a dragon waiting below, cavernous echo on the drums, heavy half-time bars before the hook, the last level before the final boss, 140 BPM, C sharp minor, short loop structure with a strong dark hook, loop-friendly, no fade-out, gritty retro mix, instrumental
Avoid: vocals, lyrics, spoken words, choir, happy, heroic major key, bright cheerful lead, modern cinematic orchestra, modern metal production, EDM drops, techno, 8-bit chiptune, fade-out ending
```

**[Lyrics]**
```
[mood: dark and ominous final stage of an old arcade brawler] [energy: menacing and driving] [sound: retro arcade FM chip, sampled drums, slap bass, dark orchestra hits]

[Intro]
[Cold falling FM arpeggio, a deep FM drum boom echoing in a black cave, eerie bell chime, dark orchestra hit]

[Verse 1]
[Instrumental - grim slap FM bass riff, crunchy arcade drums, FM guitar chugs, dread FM organ underneath]

[Pre-Chorus]
[Heavy half-time bars, chromatic descending FM brass, tension]

[Chorus]
[Brooding phrygian FM lead hook, sinister low FM brass answering, dark orchestra hits on the downbeats]

[Instrumental Break]
[Drums thin out, echoing eerie gold bells in the dark and a deep FM dragon growl from below, rolling tom fill]

[Chorus]
[Dark hook again with a wailing pitch-bend FM lead solo on top, full drums]

[Outro]
[Hard cut back to the verse riff for looping]
```

## 2. 스테이지 곡 — 'Golden Hollow' (v2, 레트로 오락실 — 사용자: 어두운 느낌 유지)

**[Style]**
```
early 90s arcade beat 'em up final stage music, authentic retro arcade FM sound chip timbres, catchy heroic minor-key melody hook on a bright buzzy FM synth lead that you remember after one listen, punchy slap FM bass riff, crunchy sampled arcade drum kit with tight gated snare and fast tom fills, orchestra hit stabs, gritty FM distortion guitar riff in the style of 16-bit era sound chips, dark FM brass for drama, a fast falling FM arpeggio like descending deeper into a giant cave, shimmering FM bell chimes as the sound of gold, a low FM brass growl like a distant dragon, short echo on the drums for a huge cavern feel, coin-op cabinet energy, nostalgic but tough, the last level before the final boss, 150 BPM, C sharp minor, short loop structure with a strong hook, loop-friendly, no fade-out, lo-fi retro mix, instrumental
Avoid: vocals, lyrics, spoken words, choir, modern cinematic orchestra, modern metal production, EDM drops, techno, ambient sections, fade-out ending
```

**[Lyrics]**
```
[mood: final stage of an old arcade brawler, heroic and dark] [energy: driving from the start] [sound: retro arcade FM chip, sampled drums, slap bass, orchestra hits]

[Intro]
[Two bars of falling FM arpeggio and a deep FM drum boom echoing in a cave, then orchestra hit]

[Verse 1]
[Instrumental - slap FM bass riff, crunchy arcade drums, FM guitar chugs, gold bell chimes]

[Chorus]
[Catchy heroic FM lead melody hook in minor key, FM brass answering, orchestra hits on the downbeats]

[Instrumental Break]
[Drums thin out, echoing FM bells and a low FM brass dragon growl, tom fill]

[Chorus]
[Hook again with a pitch-bend FM lead solo on top, full drums]

[Outro]
[Hard cut back to the verse riff for looping]
```

## 1. 스테이지 곡 — 'Descent into the Golden Hollow' (v1, 사용자: 레트로 감성 부족)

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

---

# 트리플 골든 드래곤 보스 곡 (2026-12-06)

사용자: "용 보스 곡은 장엄한 느낌이 나면 좋겠는데" → 최종 보스답게 장엄함은 FM 가짜 오케스트라(금관 팡파르·오르간·팀파니)로, 드럼은 계속 달림. 이어서 "아케이드 게임 느낌을 더 강조해줘" → 오케스트라 말을 줄이고 **오락실 사운드 보드가 주인공**: 귀에 박히는 FM 리드 후렴·피치 벤드·빠른 FM 아르페지오 코드·PCM 샘플 드럼·FM 금관 찌르기·오케스트라 히트, 장엄함은 오락실식 팡파르로.
완성되면 `static/game/audio/bgm/boss_dragon.mp3` → `MUSIC.tracks.boss_dragon` + `MUSIC.boss.tg_dragon = 'boss_dragon'` (지금은 철거반장 곡).

> 완성 (2026-12-06, v4 프롬프트): 사용자 곡 '파이날보스' → `static/game/audio/bgm/boss_dragon.mp3`(150 BPM, 100마디 160.0초로 잘라 반복, -15.5 LUFS, 음량 .48), 원본 `music_boss_dragon_suno.mp3`, 연결 `MUSIC.boss.tg_dragon`.

## 용 보스 곡 — 'Golden Wyrm' (v4, 80년대 후반 그 회사 오락실 소리) ← 지금 쓸 것

사용자: "데이터 이스트 사에서 만든 느낌을 내봐" → 회사 이름은 프롬프트에 넣지 않음(Suno가 막음·남의 곡 흉내가 됨) — 그 시절 그 회사 오락실 기판 소리의 특징만 말로: FM 칩 두 개를 겹친 듯한 두껍고 거칠게 일그러진 FM 금관·리드, 저음이 꽉 찬 펑키한 FM 베이스 오스티나토, 지글거리는 저해상도 ADPCM 드럼(묵직한 킥·짝 소리 스네어·오케스트라 히트), 살짝 어긋난 듯 투박하고 날것인 B급 매력, 미국 액션 영화 같은 허세 섞인 영웅 멜로디, 갑자기 조가 바뀌는 엉뚱한 전개.

**[Style]**
```
late 1980s arcade beat 'em up final boss music with a raw low-budget coin-op charm, two stacked FM sound chips giving a thick, crunchy, slightly harsh and grimy FM tone, fat overdriven FM brass and a brash buzzy FM lead, funky punchy FM bass ostinato that never stops, gritty lo-fi ADPCM drum samples with a heavy thumping kick, a cracking snare and orchestra hit stabs, swaggering macho American action movie bravado in the melody, a bold heroic-tragic minor-key hook that is a little off-kilter and quirky, sudden abrupt key changes up a step, fast FM arpeggio runs, grand FM brass fanfare for majesty, FM timpani hits, FM bell sparkles like gold, a growling low FM brass dragon, mono arcade cabinet speaker sound, noisy and crunchy, 1988 arcade boss battle energy, 150 BPM, C sharp minor, very short loop structure, loop-friendly, no fade-out, instrumental
Avoid: vocals, lyrics, spoken words, choir, real orchestra, cinematic score, electric guitar, modern metal, modern drums, clean polished mix, wide modern stereo, EDM, techno, 8-bit NES chiptune, happy major key, long intro, fade-out ending
```

**[Lyrics]**
```
[mood: swaggering, majestic final boss of a gritty 1980s arcade brawler, a colossal golden dragon] [energy: brash fanfare then relentless] [sound: crunchy stacked FM chips, lo-fi ADPCM drums, funky FM bass, FM brass fanfare]

[Intro]
[Two bars only - brash overdriven FM brass fanfare with timpani hits and an orchestra hit, dragon growl]

[Verse 1]
[Instrumental - funky punchy FM bass ostinato, thumping ADPCM kick and cracking snare, fast FM arpeggio runs]

[Chorus]
[Bold swaggering minor-key FM lead hook, fat FM brass answering, orchestra hits]

[Instrumental Break]
[FM organ chords and timpani, gold bell sparkles, dragon growl, quirky FM fill]

[Key Change]
[Abrupt jump up a step, the hook returns louder]

[Chorus]
[Hook with a brash pitch-bend FM lead variation, full drums]

[Outro]
[Hard cut back to the verse for looping]
```

## 용 보스 곡 — 'Golden Wyrm' (v3, 80년대 오락실)

사용자: "아예 80년대로 해줘" → 90년대 초 사운드 보드 대신 **80년대 후반 오락실 기판**: 목소리 수가 적은 단순한 FM 음원(얇고 쨍한 금관·삑삑한 리드), 가늘고 거친 저해상도 PCM 드럼(작은 샘플 킥·스네어·짝짝이), 80년대 게이트 리버브 스네어, 단순하고 반복적인 짧은 멜로디, 오락실 스피커 하나로 나오는 모노 느낌. 장엄함은 80년대 액션 영화 신스 금관 팡파르로. 기타·현대 드럼 묵직함은 뺌.

**[Style]**
```
late 1980s coin-op arcade final boss music, vintage 80s arcade FM sound chip with few voices, thin bright buzzy FM brass and square-ish FM lead, lo-fi low-bitrate PCM drum samples with a tiny punchy kick, gated reverb snare and handclaps, simple driving 80s arcade drum pattern, bouncy FM bass ostinato in octaves, short repetitive heroic-tragic minor-key melody hook that loops, fast FM arpeggio chords, grand 80s action movie synth brass fanfare for majesty, FM organ chords, FM timpani hits, FM bell sparkles like gold coins, a growling low FM brass dragon, mono arcade cabinet speaker sound, slightly crunchy and noisy, 1987 arcade boss battle energy, 150 BPM, C sharp minor, very short loop structure, loop-friendly, no fade-out, instrumental
Avoid: vocals, lyrics, spoken words, choir, real orchestra, cinematic score, electric guitar, modern metal, modern drums, wide modern stereo mix, EDM, techno, 8-bit NES chiptune, happy major key, long intro, fade-out ending
```

**[Lyrics]**
```
[mood: majestic final boss of a 1980s arcade brawler, a colossal golden dragon] [energy: fanfare then relentless] [sound: vintage 80s arcade FM chip, lo-fi PCM drums, gated snare, FM brass fanfare]

[Intro]
[Two bars only - 80s synth brass fanfare with FM timpani hits, dragon growl]

[Verse 1]
[Instrumental - lo-fi PCM drums with gated snare and handclaps, bouncy FM bass in octaves, fast FM arpeggio chords]

[Chorus]
[Short repetitive heroic minor-key FM lead hook, FM brass fanfare answering, timpani hits]

[Instrumental Break]
[FM organ chords and timpani, gold bell sparkles, dragon growl, quick tom fill]

[Chorus]
[Hook again with a pitch-bend FM lead variation, full drums]

[Outro]
[Hard cut back to the verse for looping]
```

## 용 보스 곡 — 'Golden Wyrm' (v2, 90년대 초 오락실 강조)

**[Style]**
```
early 90s coin-op arcade final boss music, pure arcade FM sound board with PCM sampled drums, majestic but arcade first, a short catchy heroic-tragic minor-key FM synth lead hook with expressive pitch bends and vibrato, fast arpeggiated FM chords, punchy PCM arcade drum kit with gated snare, rapid tom fills and double kick bursts, grim slap FM bass riff, bright FM brass fanfare stabs for grandeur, FM pipe organ chords, booming FM timpani hits, orchestra hit stabs on big accents, gritty FM guitar chugs, FM bell sparkles like gold coins, a monstrous FM brass growl of a colossal golden dragon, 16-bit arcade boss battle energy, sounds like it is coming out of an arcade cabinet speaker, 152 BPM, C sharp minor, short loop structure with a huge memorable hook, loop-friendly, no fade-out, gritty retro arcade mix, instrumental
Avoid: vocals, lyrics, spoken words, choir, real orchestra, modern cinematic score, modern metal production, EDM drops, techno, 8-bit chiptune, happy major key, slow ambient sections, long intro, fade-out ending
```

**[Lyrics]**
```
[mood: majestic final boss of an old arcade brawler, a colossal golden dragon] [energy: arcade fanfare then relentless] [sound: arcade FM sound board, PCM drums, slap bass, FM brass fanfare]

[Intro]
[Two bars only - arcade FM brass fanfare with timpani hits and an orchestra hit, dragon growl]

[Verse 1]
[Instrumental - punchy PCM arcade drums, slap FM bass riff, fast FM arpeggio chords, FM guitar chugs]

[Chorus]
[Huge catchy FM lead hook with pitch bends, FM brass fanfare stabs answering, orchestra hits]

[Instrumental Break]
[FM pipe organ chords and timpani hits, gold bell sparkles, dragon growl, rapid tom fill]

[Chorus]
[Hook again an octave up with a wailing FM lead solo, full drums]

[Outro]
[Hard cut back to the verse for looping]
```
