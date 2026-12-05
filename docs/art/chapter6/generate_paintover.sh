#!/bin/bash
# 2026-12-05 사용자 "스샷을 찍어 그 스샷을 기본으로한 컨셉아트 생성 -> 컨셉을 보고 다시 레벨 제작 … 원한다면 반복해도 좋다"
# 대공동 시험장 고품질 스크린샷(shots/cavern_<x>.jpg)을 참고 이미지로 넣어, 카메라·길 배치는 그대로 두고 배경만 풍부하게 다시 그린 컨셉아트
# 실존 작품을 흉내 내지 않음 · 인물은 주인공(빨간 머리띠)과 로봇 동료만, 여동생(빨간 재킷)은 그리지 않음
cd "$(dirname "$0")/../../.."   # 저장소 뿌리 (작업 폴더가 어디든)
D=${OUT:-docs/art/chapter6/out}; mkdir -p $D
R=${ROUND:-r1}
SX=${SHOT_SUFFIX:-}   # 2회차부터: 다시 만든 레벨의 스크린샷 shots/cavern_<x>${SX}.jpg (예: SHOT_SUFFIX=_r2)
S="Paint-over environment concept art made directly on top of this in-game screenshot of a voxel 3D side-scrolling beat 'em up. KEEP the exact same high three-quarter camera angle, framing, walkable path layout, floor heights, ramps, ledges and platforms so it can be rebuilt in the game; keep the chunky visible voxel cube style. Remove all HUD, text and UI. Redesign and enrich only the environment art: a colossal underground cavern that swallowed a great city — toppled and upside-down skyscrapers, broken highways, rebar, hanging cables, waterfalls from ceiling cracks, mist, explosive barrels, old blood. Desaturated earthy muted palette (ash grey, rust, ochre, dirty brown, bone); the only vivid colors are blood red, molten gold glow and warm fire. No neon. Original designs only, no text or logos."
gen() { name=$1; shot=$2; p=$3
  higgsfield generate create gpt_image_2_6 --prompt "$S Scene: $p" --image docs/art/chapter6/shots/${shot%.jpg}${SX}.jpg --aspect_ratio 16:9 --resolution 2k --quality high --wait --wait-timeout 20m --json > $D/${name}_$R.json 2> $D/${name}_$R.err; echo "$name done $?"; }
gen po_ramp cavern_46.jpg "the city street edge collapsing into the abyss; the stepped ramp is a broken elevated highway slab tilting down, overturned cars and buses on it, a street lamp bent over, the cavern opening ahead with a sea of ruined towers below." &
gen po_lift cavern_99.jpg "an open cargo elevator platform with yellow-black hazard railings inside a vertical shaft cut through a sideways skyscraper; office floors, desks and broken windows stream past on the shaft walls, sparks from guide rails, enemies leaping down from the floor above." &
gen po_cliff cavern_158.jpg "a mezzanine ledge ending in a short drop with flashing amber warning lamps and painted floor arrows pointing to the edge; below a pool of dark murky blue-green water fed by a tall waterfall, foam and mist." &
gen po_pool cavern_170.jpg "the hero wading shin-deep in a dark murky blue-green pool with ripples, foam at the base of a tall waterfall pouring from the ceiling, floating planks and a bobbing corpse, half-sunken car, wet glistening rocks." &
gen po_slide cavern_246.jpg "a collapsing tilted skyscraper roof sliding down as a steep slope: roof tiles, AC units, water tanks and rubble sliding with the fighters, dust clouds, the building edge crumbling." &
gen po_nest cavern_276.jpg "the bottom of the cavern before the golden dragon's nest: heaps of gold coins, melted gold, skeletons of giants, broken treasure, scorched ground, a faint golden glow and huge claw marks." &
wait
