#!/bin/bash
# 시스템 AI 2차: 기준 그림(ai_white_v2)의 생김새를 유지하고 쓰임새별로 깔끔하게 — 설정 시트 · 대화 초상 · 아지트 일러스트
cd /home/user/pixelquest/docs/art/system_ai
D=out; R=out/white2.png
S="Keep exactly the design of the robot in the reference image: a floating sphere of worn cream-colored metal with rust streaks and scratches, riveted plates on top and bottom, a round side plate like an ear, two big round bright pure white glowing eye-lenses with dark metal rims, no mouth, a long thin jointed claw arm with three segments hanging beneath ending in a small two-prong claw. Friendly and cute shape, but cold, emotionless machine. Polished authentic late-1980s / early-1990s 16-bit arcade game art, clean crisp pixel art with big visible square pixels, hard dark outlines, flat cel shading with 3 shades per color, limited muted earthy palette, the white eyes are the only bright highlight. No text, no letters, no watermark."
gen() { n=$1; ar=$2; p=$3
  higgsfield generate create gpt_image_2_6 --prompt "$p $S" --image $R --aspect_ratio $ar --resolution 2k --quality high --wait --wait-timeout 20m --json > $D/$n.json 2> $D/$n.err; echo "$n $?"; }
gen sheet 16:9 "Character model sheet of one robot on a plain flat warm grey background, evenly lit, no scenery: four views in a row at the same size and height - front view, three-quarter view, side view, back view - plus a small detail callout of the claw open and closed. Clean and readable like an official game design document." &
gen portrait 1:1 "Dialogue portrait for an in-game text box: close-up of the robot's sphere face filling the frame, looking straight at the viewer, the two white eyes glowing with a soft bloom, top of the claw arm visible at the bottom edge, dark charcoal background with a thin warm rim light. Simple, iconic, readable at small size." &
gen hub 16:9 "Cutscene illustration: the robot floating in a dim ruined repair garage at night, using its long claw arm to repair a dented robot head clamped in a vise on a workbench, a few sparks flying, a single hanging work lamp, tools and spare parts around, broken window showing a ruined New York skyline. The robot is clearly the subject, medium shot, centered." &
wait
