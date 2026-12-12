#!/bin/bash
# [titlegang] 타이틀 가운데 겹: 주인공 일행을 둘러싼 갱스터 무리. 사용자 배경(title_bg_user_1920) 위에 그려 넣은 시안 → 초록 바탕으로 오려 title_gang.png
cd /home/user/pixelquest
D=docs/art/title/out; R=docs/art/ref; BG=docs/art/title/title_bg_user_1920.png
gen() { name=$1; shift; prompt=$1; shift
  [ -f $D/$name.png ] && { echo "$name skip"; return; }
  higgsfield generate create gpt_image_2_6 --prompt "$prompt" --aspect_ratio 16:9 --resolution 2k --quality high "$@" --wait --wait-timeout 20m --json > $D/$name.json 2> $D/$name.err
  url=$(python3 -c "import json;print(json.load(open('$D/$name.json'))[0]['result_url'])" 2>/dev/null)
  [ -n "$url" ] && curl -sfL "$url" -o $D/$name.png
  echo "$name done $?"; }
P="Edit the FIRST reference image (a pixel-art ruined New York street at dusk): keep the whole background EXACTLY as it is — same buildings, sky, smoke, street, same pixel size, same composition. ADD a menacing crowd of street gangsters standing in the middle distance on the street, closing in from both sides as if surrounding someone standing in the foreground center. Gangsters on the LEFT third and RIGHT third of the image, several more partly visible further back in the middle; leave the lower center (from the horizontal middle down, between 33% and 66% of the width) mostly free because the hero will be placed there later. Their feet stand on the street near the bottom of the image, they are smaller than full height of the frame (roughly 35-50% of image height), arranged in two or three depth rows, the far ones smaller and hazier. They glare toward the center with clenched fists and weapons raised: lead pipes, baseball bats, chains, a sledgehammer, a manhole-cover shield, a chainsaw. The gangsters must look like the game's real enemies in the other reference images: a hooded thug in a grey striped hoodie with a chain, a horned-helmet biker in a studded red leather jacket, a brick-carrying thug in a yellow cap and green vest, a bandana brute holding an NYC manhole cover, huge bald mohawk brutes with skull tattoos and spiked wristbands, a fat construction foreman in a hard hat and orange safety vest, a red-mohawk cyborg punk with a chainsaw arm, short stocky bodies with big heads and big fists, and a few bigger 1.4x brutes. Draw them in the same chunky 16-bit pixel art style as the background with hard dark outlines. COLOR: they are bathed in the same dusky orange-red smoky light as the background and tinted strongly toward its muted rust and brown palette, with only a slight hint of their own clothing colors still visible (a little red, a little yellow, a little grey) — they must sit back in the scene, darker and less saturated than a foreground character. No text, no logos, no UI."
gen tg_a "$P" --image $BG --image $R/chars_small_a.webp --image $R/chars_small_b.webp --image $R/chars_big.webp &
gen tg_b "$P Silhouettes slightly darker and more backlit by the fires, menacing grins." --image $BG --image $R/chars_small_a.webp --image $R/chars_small_b.webp --image $R/chars_big.webp &
wait

# 2026-12-12 사용자 "갱스터들의 시선이 주인공쪽을 바라봐야 하는데 서로를 바라보고 있어" — 주인공은 갱스터보다 앞(카메라 쪽) 가운데에 서므로, 모두 정면~3/4 정면으로 돌려 앞쪽 가운데(보는 사람 쪽)를 노려보게
F="Edit the reference image: keep the background, the colors, the pixel art style, and every gangster's identity, outfit, weapon, size and position EXACTLY the same. Only change where they face and look: right now the left group and the right group face each other across the street. The hero actually stands in the FOREGROUND, closer to the camera than all of them, at the bottom center of the picture. Turn every gangster (front rows and the crowd in the back) to face toward the viewer — a front or three-quarter-front view angled slightly inward toward the bottom center — with their eyes, angry glares and weapons pointed at the viewer's position in front of them, as if a crowd is closing in on someone standing right in front of the camera. Nobody should be in profile looking across at the other group. No text."
for v in ${GANG_FIX:-a b}; do gen tg_${v}2 "$F" --image $D/tg_$v.png & done
wait

# 2026-12-12 사용자 "갱스터들도 픽셀아트 스타일로 그려야한다" — 갱스터만 배경과 같은 큰 도트로 다시 그림 (그 뒤 tools/pixelize_intro.py로 도트·색 수 맞춤)
X="Edit the reference image: redraw ONLY the gangsters as authentic early-1990s 16-bit arcade beat 'em up pixel art sprites, matching the background's pixel art exactly: the same big chunky square pixels as the buildings (as if drawn at a native 480x270 resolution and upscaled with nearest-neighbor), hard 1-pixel dark brown-black outlines, flat cel shading with only 2-3 shades per color, a limited palette, simple checkerboard dithering, no smooth 3D rendering, no soft gradients, no painterly or voxel-model look. Keep every gangster's identity, outfit, weapon, pose, front-facing glare toward the viewer, size and position EXACTLY the same, keep the muted rust-orange tint with only a slight hint of their own colors. Keep the background EXACTLY the same. No text."
for v in ${GANG_PIX:-a2 b2}; do gen tg_${v}p "$X" --image $D/tg_$v.png & done
wait

# 2026-12-12 사용자가 고른 그림(tg_b 첫 시안, 사용자가 보낸 파일 → docs/art/title/tg_pick_user.png) "이걸로 해서 픽셀아트 느낌으로 만들어줘" — 구도·자세·시선은 그대로, 갱스터만 도트로
if [ -n "$GANG_PICK" ]; then
  P2="Edit the reference image: keep the composition, background, every gangster's identity, outfit, weapon, pose, facing direction, size and position EXACTLY the same. Redraw ONLY the gangsters (front rows and the crowd behind) as authentic early-1990s 16-bit arcade beat 'em up pixel art sprites matching the background's pixel art: the same big chunky square pixels as the buildings (as if drawn at a native 480x270 resolution and upscaled with nearest-neighbor), hard dark brown-black outlines, flat cel shading with only 2-3 shades per color, a limited palette, simple checkerboard dithering, no smooth 3D rendering, no soft gradients, no painterly or voxel-model look. Keep the muted rust-orange tint with only a slight hint of their own colors. Keep the background EXACTLY the same. No text."
  gen tg_pick_p1 "$P2" --image docs/art/title/tg_pick_user.png &
  gen tg_pick_p2 "$P2" --image docs/art/title/tg_pick_user.png &
  wait
fi

# 2026-12-12 사용자 "갱스터들만 따로 png로 줘" — 갱스터만 남기고 나머지를 순수 초록으로 → 초록을 빼서 투명 PNG (docs/art/title/title_gang_*.png)
if [ -n "$GANG_CUT" ]; then
  gen tg_pick_p1_green "Edit the reference image: keep ALL the gangsters (front rows and every small gangster in the crowd behind them along the street) EXACTLY as they are — same pixels, pixel art style, outlines, colors, poses, size and position. Replace EVERYTHING else (sky, smoke, buildings, water tower, bridge, skyline, street, rubble, ground) with one perfectly flat solid pure green color #00FF00, no gradient, no shadow, no texture, no ground shadow under their feet. Keep the hard dark outlines around the gangsters." --image $D/tg_pick_p1.png
fi
# 사용자 "이 이미지의 갱스터들로 줘" — 도트로 다시 그린 판이 아니라 고른 원래 그림(tg_pick_user.png)의 갱스터
if [ -n "$GANG_CUT2" ]; then
  for n in 1 2; do gen tg_pick_user_green$n "Edit the reference image: keep ALL the gangsters (the front rows and every small gangster in the crowd behind them along the street) EXACTLY as they are — identical pixels, identical dark muted rust-orange tinted colors and brightness (do NOT brighten, recolor or saturate them), same outlines, poses, size and position. Replace EVERYTHING else (sky, smoke, buildings, water tower, bridge, skyline, street, rubble, ground, haze) with one perfectly flat solid pure green color #00FF00, no gradient, no shadow, no texture, no ground shadow under their feet." --image docs/art/title/tg_pick_user.png & done; wait
fi
