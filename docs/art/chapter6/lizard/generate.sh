#!/bin/bash
# 트리플 골든 드래곤의 직접 부하 — 황금 리자드맨 컨셉 (2026-12-05 사용자: "트리플 골드 드래곤의 직접 부하들도 만들어줘" · "황금색 리자드맨이 어울릴거 같아")
#  키아트(docs/art/chapter6/ch6_boss4.webp)의 황금 비늘 용과 한 핏줄로 보이게. 실존 캐릭터·브랜드 없음
cd /home/user/pixelquest
D=docs/art/chapter6/lizard/out; R=docs/art/ref; mkdir -p $D
C="3D voxel art game character model sheet in exactly the same style as the reference images: chunky clearly visible voxel cubes, stubby beat 'em up proportions with big heads and big hands, rendered like a 3D voxel toy, plain flat medium-grey studio background, soft studio lighting, no text, no labels. B-movie action tone, exaggerated, stylized and menacing."
LZ="golden lizardmen, the elite soldiers and spawn of a three-headed golden dragon: reptilian humanoids with antique gold scales (deep old-gold and bronze, darker brown-gold scale edges, NOT shiny yellow plastic), pale cream-ochre belly plates, long snouts full of jagged teeth, slit amber reptile eyes, bony crests and small horns echoing the dragon, thick tails dragging behind, clawed three-fingered hands and clawed bird-like feet, crude armor of blackened bronze plates and leather straps, some wear necklaces of human skulls and gold teeth, dried blood on claws"
gen() { name=$1; shift; prompt=$1; shift
  higgsfield generate create gpt_image_2_6 --prompt "$prompt" --aspect_ratio 16:9 --resolution 2k --quality high "$@" --wait --wait-timeout 25m --json > $D/$name.json 2> $D/$name.err < /dev/null; echo "$name done $?"; }
gen lizard_a "Character sheet of enemy $LZ Show four different lizardmen: a regular-sized warrior with huge claws and a heavy tail for tail sweeps, a lean spearman with a long barbed golden spear, a fire-spitter with an inflated glowing orange throat sac and burnt lips, and a giant hulking guardian about 1.4 times taller carrying a big shield made of a gold dragon scale; front views and one side view. $C" --image $R/chars_big.webp --image $R/chars_small_a.webp &
gen lizard_b "Character sheet of enemy $LZ Feral and savage variant: hunched forward posture like raptors, tails held out straight behind for balance, more spikes along the spine. Show four: a claw warrior, a spear thrower, a fire-spitter with a glowing throat sac, and a giant brute with a club-like tail and a gold scale shield; front views and side views. $C" --image $R/chars_big.webp --image $R/chars_small_a.webp &
wait
