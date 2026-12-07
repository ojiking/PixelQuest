#!/bin/bash
# [chcuts] 느와르 다시 그리기 (2026-12-07 사용자 "그림체가 너무 코믹하다. 블랙코메디는 진지한 얼굴로 병신같은 대사를 해야 어울려. 구도는 유지하면서 조명과 표정을 느와르처럼 바꿔라")
#  generate.sh 결과(out/)를 참고 이미지로 넣고 구도는 그대로, 조명·표정만 느와르로 → out_noir/ → tools/pixelize_intro.py
cd /home/user/pixelquest
I=docs/art/chapters/out; D=${OUT:-docs/art/chapters/out_noir}; mkdir -p $D
N="Redraw the reference image keeping EXACTLY the same composition, camera angle, framing, characters, costumes, poses and background layout. Change only the lighting and the facial expressions: hard-boiled film noir mood — low-key dramatic lighting from a single hard light source, deep pitch-black shadows covering half of each face, strong rim light, venetian-blind light stripes where indoors, cold rain where outdoors, smoke and haze, desaturated dark blue-grey palette where the only vivid colors are blood red and gold. Every face is completely serious, grim, stoic and deadpan like a hard-boiled crime film — absolutely no cartoon gags: remove sweat drops, anger marks, steam from ears, speed lines, sparkles and comic symbols. Keep it the same authentic early-1990s 16-bit console cutscene pixel art: native 320x180 resolution upscaled with nearest-neighbor, big crisp square pixels, hard dark outlines, flat colors with 2-3 shades, limited palette, checkerboard dithering. No text, no letters, no UI, no borders, no speech bubbles."
gen() { name=$1; shift; extra=$1
  [ -f $D/$name.png ] && { echo "$name skip"; return; }
  higgsfield generate create gpt_image_2_6 --prompt "$N $extra" --aspect_ratio 16:9 --resolution 2k --quality high --image $I/$name.png --wait --wait-timeout 20m --json > $D/$name.json 2> $D/$name.err
  url=$(python3 -c "import json;print(json.load(open('$D/$name.json'))[0]['result_url'])" 2>/dev/null)
  [ -n "$url" ] && curl -sfL "$url" -o $D/$name.png
  echo "$name done $?"; }
gen c2_safe "The hero stares into the empty safe with a cold, tired, expressionless face; a single dusty coin catches the light." &
gen c2_gang "The beaten gang boss lies in the rubble with a bloody nose, smiling a thin, cold, knowing smile, eyes in shadow; no cartoonish grin." &
gen c2_dumb "The hero's face is a flat, dead-serious, unimpressed stare, eyes half-lidded and cold, mouth closed in a thin line, lit by one harsh side light against a black background; no speed lines, no sweat drop." &
gen c2_cadillac "The hero drives with a grim determined face, jaw set, eyes hidden in the shadow of his brow, no grin; night rain on the ruined highway, the chainsaw blade throwing sparks." &
wait
gen c3_head "The hero holds up the severed cyborg head and interrogates it with a quiet cold menacing glare, not yelling; the head answers with a calm sinister half-smile, red eye glowing in the dark bar." &
gen c3_jerky "The hero chews the jerky with a dead-serious, contemplative face, eyes narrowed as if judging fine wine, while his hand squeezes the cyborg head's face; the head looks back grimly." &
gen c4_factory "The hero stands in the red-lit dark factory, looking at the empty cash box with a cold, weary, expressionless face." &
gen c4_queen "The queen sits on the throne with a cold, cruel, calculating expression, lit from below, shadows across her face, gold bars glinting in the darkness." &
wait
gen c5_vault "The hero stands in the empty vault in silent seething fury — head lowered, jaw clenched, fists trembling, eyes burning in deep shadow; no open-mouth screaming, no steam." &
gen c5_thief "The mutant slinks away clutching the gold bars with a tense, nervous, serious look over its shoulder; the hero in the foreground points with grim cold intensity." &
gen c6_head "The severed mutant boss head speaks with a cold, grave, arrogant expression; the crouching hero stares down at it, stone-faced." &
gen c6_dragon "The severed mutant head in the foreground has a solemn, reverent, grave face, eyes half-closed; behind it the colossal golden dragon devours gold bars, lit dramatically from above in a dark cavern, imposing and menacing." &
gen c6_bike "The hero rides with a grim, stoic, hard-boiled face, shotgun on his shoulder, under a dark stormy night sky with rain and lightning; the golden glow of the sinkhole on the horizon." &
wait
