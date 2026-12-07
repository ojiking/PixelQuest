#!/bin/bash
# 시스템 AI 로봇 컨셉아트 (docs/plans/guide_character.md 5절). 참고 그림은 넣지 않음 (독창적·단순하게)
cd /home/user/pixelquest
D=${OUT:-docs/art/system_ai/out}; mkdir -p $D
P="A very simple original round robot assistant hovering in mid-air: a smooth spherical body of worn cream-colored metal with rust stains and scratches, two round glowing eye-lenses, no mouth, no facial expression, friendly cute proportions, no antennas or weapons, one small simple jointed claw arm hanging beneath the sphere, small and plain, a faint heat shimmer under it, floating in the corner of a grimy repair garage in a ruined New York, muted desaturated earthy palette, late-80s 16-bit arcade cutscene pixel art style, big crisp visible pixels, hard dark outlines, flat 2-3 shade cel colors, character concept sheet with front view and side view of the same robot, no text."
gen() { name=$1; eyes=$2
  higgsfield generate create gpt_image_2_6 --prompt "$P The two eye-lenses glow $eyes; they are the only bright color in the image." --aspect_ratio 16:9 --resolution 2k --quality high --wait --wait-timeout 20m --json > $D/$name.json 2> $D/$name.err; echo "$name done $?"; }
gen white "bright pure white" &
gen green "a dim fluorescent green" &
wait
