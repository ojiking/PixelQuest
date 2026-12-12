#!/bin/bash
# [title5] 고른 시안을 겹으로 나눔: 인물만(평평한 초록 바탕 → 오려 냄 = title_hero) · 인물 없는 배경(title_bg). 실행: bash docs/art/title/generate_v5_layers.sh a2 c2
cd /home/user/pixelquest
D=docs/art/title/out
gen() { name=$1; shift; prompt=$1; shift
  [ -f $D/$name.png ] && { echo "$name skip"; return; }
  higgsfield generate create gpt_image_2_6 --prompt "$prompt" --aspect_ratio 16:9 --resolution 2k --quality high "$@" --wait --wait-timeout 20m --json > $D/$name.json 2> $D/$name.err
  url=$(python3 -c "import json;print(json.load(open('$D/$name.json'))[0]['result_url'])" 2>/dev/null)
  [ -n "$url" ] && curl -sfL "$url" -o $D/$name.png
  echo "$name done $?"; }
for v in "$@"; do
gen t5_${v}_hero "Edit the reference image: keep the foreground characters (the muscular hero, the woman behind him, and anything he is holding or gripping, including the gangsters or severed head in his hands) EXACTLY as they are — same pixels, pose, colors, size and position. Replace EVERYTHING else (sky, city, ground, corpses on the ground, streetlight, smoke) with one perfectly flat solid pure green color #00FF00, no gradient, no shadow, no texture. Keep the pixel art style and the hard dark outlines around the characters." --image $D/t5_$v.png &
gen t5_${v}_bg "Edit the reference image: completely remove the muscular hero, the woman behind him and anything he holds (people and severed heads in his hands), and fill the area naturally with the same background behind them — the smoky ember sky, the dim red sun, the burning ruined city and the ground with dead gangsters and blood — continuing the existing scenery seamlessly. Keep everything else EXACTLY the same, same pixel art style, same colors." --image $D/t5_$v.png &
done
wait
