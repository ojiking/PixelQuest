#!/bin/bash
# [chcuts] 챕터 시작 컷신 13장 (2026-12-07 사용자 줄거리 — 금을 쫓아가는 이야기). 엔딩과 같은 16비트 콘솔 컷신 도트 → tools/pixelize_intro.py 로 384x216 마무리
#  챕터 2: 빈 금고 · 코피 흘리는 철거반장 · 어이없는 표정 · 전기톱 캐딜락 / 챕터 3: 머리만 남은 폭주왕 · 육포 먹고 얼굴 움켜쥠
#  챕터 4: 빈 육포 공장 · 여왕의 금괴 / 챕터 5: 텅 빈 클럽 금고 · 금괴 들고 도망가는 뮤턴트 / 챕터 6: 목만 남은 두목 · 금괴를 초코바처럼 먹는 용 · 샷건 들고 오토바이
cd /home/user/pixelquest
D=${OUT:-docs/art/chapters/out}; mkdir -p $D
S="Authentic early-1990s 16-bit console / arcade game cutscene screen, true low-resolution pixel art drawn at a native 320x180 resolution and upscaled with nearest-neighbor so every pixel is a big crisp visible square. Flat cel-shaded colors with only 2-3 shades per color, hard dark outlines, limited palette of about 32 colors, simple checkerboard dithering, sprite-like characters, no painterly texture, no blur, no gradients, no film grain. No text, no letters, no numbers, no logos, no UI, no borders, no speech bubbles. Original designs only. Gritty B-movie action comedy tone."
TH=docs/art/title/title_hero_v4.png; B=docs/art/boss; RP=docs/art/robotpark
HERO="a tall muscular brawler hero with a red headband with long trailing ribbon, wild dark curly hair, sleeveless dark vest, big fists (same character as the hero in the reference)"
gen() { name=$1; shift; prompt=$1; shift
  [ -f $D/$name.png ] && { echo "$name skip"; return; }
  higgsfield generate create gpt_image_2_6 --prompt "$prompt $S" --aspect_ratio 16:9 --resolution 2k --quality high "$@" --wait --wait-timeout 20m --json > $D/$name.json 2> $D/$name.err
  url=$(python3 -c "import json;print(json.load(open('$D/$name.json'))[0]['result_url'])" 2>/dev/null)
  [ -n "$url" ] && curl -sfL "$url" -o $D/$name.png
  echo "$name done $?"; }
# 챕터 2
gen c2_safe "Cutscene: inside a wrecked gang hideout office in a ruined city, $HERO has just ripped open the heavy steel door of a big old safe and stares into it — the safe is completely EMPTY except for a single dusty coin and a cobweb. Shot from inside the safe looking out at his disappointed face." --image $TH &
gen c2_gang "Cutscene: close-up of the beaten demolition-crew gang boss from the reference (same character), lying knocked down on a rubble floor, face swollen and bruised with a bloody nose dripping, missing teeth, grinning a nasty mocking grin up at the camera. Wrecked construction site at night." --image $B/boss_1_src.webp &
gen c2_dumb "Cutscene: comedic close-up of $HERO with a dumbfounded, exasperated expression — half-lidded eyes, one eyebrow twitching, mouth hanging open in disbelief, a big sweat drop on his temple. Simple dark background with speed lines." --image $TH &
gen c2_cadillac "Cutscene: $HERO drives a battered long black 1970s Cadillac convertible down a ruined highway at sunset, a huge roaring chainsaw blade bolted to the front bumper spraying sparks, he grins with one fist pumped out of the window, debris flying. Dynamic three-quarter front view, motion blur lines." --image $TH &
# 챕터 3
gen c3_head "Cutscene: in a burnt-out biker bar, $HERO angrily yells into the face of the severed cyborg head of the biker boss from the second reference (only the head is left, torn wires and sparks hanging from the neck), lifting the head by its hair or chrome jaw; the cyborg head smirks smugly back. Comedic, gory." --image $TH --image $B/cyborg_1_src.webp &
gen c3_jerky "Cutscene: $HERO chews a strip of dark dried meat jerky with wide surprised delighted eyes, while his other big hand squeezes and grabs the face of the severed cyborg biker head from the second reference, squashing its cheeks. A torn bag of jerky in front. Funny, gross." --image $TH --image $B/cyborg_1_src.webp &
# 챕터 4
gen c4_factory "Cutscene: $HERO stands alone in a huge grim slaughterhouse jerky factory full of meat hooks, conveyor belts and drying racks of dark jerky, the masked butcher boss lies dead at his feet; he looks at an open empty cash box in his hand, frowning. Dim red industrial light." --image $TH --image $B/butcher_1_src.webp &
gen c4_queen "Cutscene: the dominatrix nightclub queen boss from the reference (same character) sits on a gothic throne in a dark cathedral nightclub vault, smiling wickedly, surrounded by stacked shining gold bars piled high like walls, magenta and gold spotlights. Seductive and villainous." --image $B/queen_1_src.webp &
# 챕터 5
gen c5_vault "Cutscene: inside a gothic nightclub's vault room with a huge round vault door torn open, completely empty shelves; $HERO stands in the middle screaming in furious rage with his head thrown back, veins popping, fists clenched, steam blowing out of his ears. Comedic over-the-top anger." --image $TH &
gen c5_thief "Cutscene: in the dark doorway of the empty vault room, a sneaky blue-skinned hunchbacked mutant from the reference (same kind of creature) runs away on tiptoe hugging a few shining gold bars to its chest, glancing back with a nervous guilty grin; in the foreground $HERO, seen from behind, points at it angrily." --image $RP/mutant_a.webp --image $TH &
# 챕터 6
gen c6_head "Cutscene: in a ruined circus-tent robot factory, the severed head of the huge blue-skinned mutant boss from the reference (only the head and a stump of neck left, lying on scrap metal) talks up at $HERO who crouches over it; the head wears a smug arrogant smirk. Gory, comedic." --image $B/rpboss_1_src.webp --image $TH &
gen c6_dragon "Cutscene: dramatic split composition — in the foreground a solemn, grim close-up of the severed blue mutant boss head from the first reference, eyes narrowed with reverence; behind it, looming huge in a golden underground cavern, the colossal three-headed golden dragon from the second reference happily munching on gold bars like chocolate bars, crumbs of gold falling from its jaws. Powerful, epic, bold." --image $B/rpboss_1_src.webp --image docs/art/chapter6/ch6_boss4.webp &
gen c6_bike "Cutscene: $HERO rides a big beat-up chopper motorcycle across a collapsed ruined highway toward a stormy horizon, one hand on the handlebar and a pump shotgun resting on his shoulder in the other hand, red headband ribbon flying, a gigantic dark sinkhole cavern glowing gold far ahead. Heroic, cool." --image $TH --image docs/art/bikeclimb/launch_r1.webp &
wait
