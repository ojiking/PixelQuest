#!/bin/bash
# [chcuts] 느와르 다시 그리기 (2026-12-07 사용자 "그림체가 너무 코믹하다. 블랙코메디는 진지한 얼굴로 병신같은 대사를 해야 어울려. 구도는 유지하면서 조명과 표정을 느와르처럼 바꿔라")
# 2026-12-07 사용자 "그렇다고 다 비오는 이미지로 바꾸는건 좀 아니고;;; 날씨는 원래 스테이지랑 같게 처리하고 연출의 느낌만 느와르처럼 해" → 날씨·시간·색은 첫 그림 그대로, 조명 대비·그림자·표정만 (out_noir2/)
#  generate.sh 결과(out/)를 참고 이미지로 넣고 구도는 그대로, 조명·표정만 느와르로 → out_noir/ → tools/pixelize_intro.py
cd /home/user/pixelquest
I=docs/art/chapters/out; D=${OUT:-docs/art/chapters/out_noir2}; mkdir -p $D
N="Redraw the reference image keeping EXACTLY the same composition, camera angle, framing, characters, costumes, poses, background, location, WEATHER, time of day, sky and overall color palette as the reference. Do NOT add rain if the reference has none, do NOT turn it into night, do NOT make it monochrome or blue. Change only the direction and acting, film-noir style: higher-contrast dramatic lighting from the light sources already in the scene, deep shadows falling across half of each face, crisp rim light, a more ominous cinematic mood. Every face is completely serious, grim, stoic and deadpan like a hard-boiled crime film — absolutely no cartoon gags: remove sweat drops, anger marks, steam from ears, speed lines, sparkles and comic symbols. Keep it the same authentic early-1990s 16-bit console cutscene pixel art: native 320x180 resolution upscaled with nearest-neighbor, big crisp square pixels, hard dark outlines, flat colors with 2-3 shades, limited palette, checkerboard dithering. No text, no letters, no UI, no borders, no speech bubbles."
gen() { name=$1; shift; extra=$1
  [ -f $D/$name.png ] && { echo "$name skip"; return; }
  higgsfield generate create gpt_image_2_6 --prompt "$N $extra" --aspect_ratio 16:9 --resolution 2k --quality high --image $I/$name.png --wait --wait-timeout 20m --json > $D/$name.json 2> $D/$name.err
  url=$(python3 -c "import json;print(json.load(open('$D/$name.json'))[0]['result_url'])" 2>/dev/null)
  [ -n "$url" ] && curl -sfL "$url" -o $D/$name.png
  echo "$name done $?"; }
gen c2_safe "The hero stares into the empty safe with a cold, tired, expressionless face; a single dusty coin catches the light." &
gen c2_gang "The beaten gang boss lies in the rubble with a bloody nose, smiling a thin, cold, knowing smile, eyes in shadow; no cartoonish grin." &
gen c2_dumb "The hero's face is a flat, dead-serious, unimpressed stare, eyes half-lidded and cold, mouth closed in a thin line, lit by one harsh side light against a black background; no speed lines, no sweat drop." &
gen c2_cadillac "The hero drives with a grim determined face, jaw set, eyes hidden in the shadow of his brow, no grin; same sunset sky as the reference, the chainsaw blade throwing sparks." &
wait
gen c3_head "The hero holds up the severed cyborg head and interrogates it with a quiet cold menacing glare, not yelling; the head answers with a calm sinister half-smile, red eye glowing in the dark bar." &
gen c3_jerky "The hero chews the jerky with a dead-serious, contemplative face, eyes narrowed as if judging fine wine, while his hand squeezes the cyborg head's face; the head looks back grimly." &
gen c4_factory "The hero stands in the red-lit dark factory, looking at the empty cash box with a cold, weary, expressionless face." &
gen c4_queen "The queen sits on the throne with a cold, cruel, calculating expression, lit from below, shadows across her face, gold bars glinting in the darkness." &
wait
gen c5_vault "The hero stands in the empty vault in silent seething fury — head lowered, jaw clenched, fists trembling, eyes burning in deep shadow; no open-mouth screaming, no steam." &
gen c5_thief "The mutant slinks away clutching the gold bars with a tense, nervous, serious look over its shoulder; the hero in the foreground points with grim cold intensity." &
gen c6_head "The severed mutant boss head speaks with a cold, grave, arrogant expression; the crouching hero stares down at it, stone-faced." &
gen c6_dragon "The severed mutant head in the foreground has a solemn, reverent, grave face, eyes half-closed; behind it the colossal golden dragon devours gold bars, lit dramatically from above, imposing and menacing." &
gen c6_bike "The hero rides with a grim, stoic, hard-boiled face, shotgun on his shoulder, under the same stormy rainy sky with lightning as the reference; the golden glow of the sinkhole on the horizon." &
wait
# 2026-12-07 사용자 "이건 회전톱날로 바꿔야 할거 같아. 게임 화면을 참조해" — 캐딜락 앞 전기톱 → 게임 속 캐딜락처럼 앞범퍼 위아래 두 개의 원형 톱날 (ref_cadillac_game.png = 보너스 스테이지 화면)
gen2() { name=$1; extra=$2; shift 2
  [ -f $D/$name.png ] && { echo "$name skip"; return; }
  higgsfield generate create gpt_image_2_6 --prompt "$N $extra" --aspect_ratio 16:9 --resolution 2k --quality high --image $D/c2_cadillac.png "$@" --wait --wait-timeout 20m --json > $D/$name.json 2> $D/$name.err
  url=$(python3 -c "import json;print(json.load(open('$D/$name.json'))[0]['result_url'])" 2>/dev/null)
  [ -n "$url" ] && curl -sfL "$url" -o $D/$name.png
  echo "$name done $?"; }
gen2 c2_cadillac_saw "Keep the first reference image exactly (same sunset, highway, pose, grim hero, composition), but REPLACE the chainsaw on the front bumper with the weapon from the second reference (the in-game car): two large round spinning circular saw blades with jagged teeth and red-orange rims, mounted one above the other on the front of the car, spinning fast and throwing sparks on the asphalt. Repaint the car body like the second reference: a long old faded sea-green 1970s convertible with rust patches and bullet holes. No chainsaw anywhere." --image docs/art/chapters/ref_cadillac_game.png
# 2026-12-07 사용자 "톱날이 차 양쪽에 좌우대칭으로 달려야 할거 같은데. 지금은 비대칭이네" — 앞범퍼 왼쪽 끝·오른쪽 끝에 하나씩
gen3() { name=$1; extra=$2; shift 2
  [ -f $D/$name.png ] && { echo "$name skip"; return; }
  higgsfield generate create gpt_image_2_6 --prompt "$N $extra" --aspect_ratio 16:9 --resolution 2k --quality high --image $D/c2_cadillac_saw.png "$@" --wait --wait-timeout 20m --json > $D/$name.json 2> $D/$name.err
  url=$(python3 -c "import json;print(json.load(open('$D/$name.json'))[0]['result_url'])" 2>/dev/null)
  [ -n "$url" ] && curl -sfL "$url" -o $D/$name.png
  echo "$name done $?"; }
gen3 c2_cadillac_sym "Keep the reference image exactly (same sunset, highway, sea-green convertible, grim hero raising his fist, composition), but fix the saw blades so they are mounted SYMMETRICALLY: exactly two identical large round spinning circular saw blades, one at the LEFT end and one at the RIGHT end of the front bumper, each on a short steel arm sticking straight forward from the bumper corner, both vertical and parallel to the car's direction of travel, mirror images of each other like the two front wheels of the car. In this three-quarter front view the near-side blade is in front of the near headlight and the far-side blade is visible in front of the far headlight. Not stacked, not in the middle. Sparks fly from both blades."
