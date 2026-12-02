#!/bin/bash
# 강철 가면 도살자 등장 소개 일러스트 (2026-12-02): 인트로·다른 보스와 같은 16비트 컷신 그림체 + 잔혹한 B급 호러 클로즈업
# 구도: 보스는 오른쪽, 왼쪽은 어두워 큰 이름 자리. 참고: 컨셉 시트 c5v2_boss(강철 가면·리벳 갑옷·피 앞치마·거대 마체테 둘)
cd /home/user/pixelquest
D=${OUT:-docs/art/boss/out}; mkdir -p $D
S="Authentic early-1990s 16-bit console / arcade game intro cutscene screen, true low-resolution pixel art drawn at a native 320x180 resolution and upscaled with nearest-neighbor so every pixel is a big crisp visible square. Flat cel-shaded colors with only 2-3 shades per color, hard dark outlines, limited palette of about 32 colors, simple checkerboard dithering, no painterly texture, no blur, no gradients, no noise, no film grain. B-movie action horror, extremely gory and brutal. No text, no letters, no logos, no UI, no borders."
P="Boss reveal splash screen: a gigantic obese butcher boss looming over the viewer in a low-angle close-up, placed on the RIGHT two-thirds of the frame; the LEFT third is very dark (deep shadow, almost black maroon) leaving empty space for a big title. He wears a rusty riveted steel cage mask covering his whole head with a barred mouth grille dripping blood, rusty riveted shoulder plates and bracers, bare stitched scarred pink flesh, a huge blood-soaked torn leather apron with meat hooks and chains on his belt. In each hand an ENORMOUS rusty serrated machete as long as his whole body, both blades raised and dripping blood. Behind him a hellish human-jerky slaughterhouse: rows of hanging skinned carcasses on hooks, a mountain of corpses, rusty conveyor belts, chains, dim orange work lamps, red steam. At his feet a pile of mangled bodies and a pool of blood. Warm sickly orange and blood red lighting from below, rust brown and dark crimson palette."
gen() { name=$1; shift
  higgsfield generate create gpt_image_2_6 --prompt "$P $S" --aspect_ratio 16:9 --resolution 2k --quality high --image docs/art/meatfactory/c5v2_boss.webp "$@" --wait --wait-timeout 20m --json > $D/$name.json 2> $D/$name.err; echo "$name done $?"; }
gen butcher_1 &
gen butcher_2 &
wait
