#!/bin/bash
# 챕터 6 중립 중장갑 병기 '고철 짐승' 컨셉 (2026-12-05 사용자: "고철 짐승도 만들어줘")
#  기획(DESIGN.md 챕터 6): 두 다리 중장갑, 작은 보스급, 유도 미사일·쌍기관총 난사, 주인공 편과 적을 가리지 않는 중립 적대, 등 연료통 약점
#  실존 메카·브랜드 없음. 로봇 공장 로봇(docs/art/ref/robots.webp)과 같은 고물 느낌
cd /home/user/pixelquest
D=docs/art/chapter6/beast/out; R=docs/art/ref; mkdir -p $D
C="3D voxel art game enemy model sheet in exactly the same style as the reference images: chunky clearly visible voxel cubes, chunky toy-like proportions, rendered like a 3D voxel toy, plain flat medium-grey studio background, soft studio lighting, no text, no labels. B-movie action tone, exaggerated, stylized and menacing."
BS="'Scrap Beast', a crazy home-made two-legged heavy walker war machine welded together from junk in a ruined underground city: a hunched armored hull made from a crushed car body and riveted rusty steel plates (muted olive, rust brown, dirty steel, faded hazard stripes), a tiny armored cockpit slit with one glowing red sensor eye, two big reverse-jointed bird legs with hydraulic pistons and huge clawed feet, twin rotary machine guns hanging under the hull like arms with ammo belts, a boxy rocket pod with homing missiles on its back shoulder, a big exposed red fuel tank strapped on its back with leaking pipes (its weak point), dangling chains, a car bumper as a ram, bones and skulls hanging as trophies, exhaust pipes spewing black smoke. About 1.7 times taller than a human."
gen() { name=$1; shift; prompt=$1; shift
  higgsfield generate create gpt_image_2_6 --prompt "$prompt" --aspect_ratio 16:9 --resolution 2k --quality high "$@" --wait --wait-timeout 25m --json > $D/$name.json 2> $D/$name.err < /dev/null; echo "$name done $?"; }
gen beast_a "Enemy model sheet of $BS Show front view, side view and back view (showing the fuel tank weak point), with a small human figure for scale. $C" --image $R/robots.webp --image $R/chars_big.webp &
gen beast_b "Enemy model sheet of $BS Variant: more animal-like, hull leaning forward like a raging bull, a huge scrap-metal jaw made from a bulldozer bucket, missile pod on top. Show front, side and back views, with a small human figure for scale. $C" --image $R/robots.webp --image $R/chars_big.webp &
wait
