#!/bin/bash
# 챕터 6 확정 방향 키아트 (2026-12-05 사용자 설정: 한때 대도시였던 거대 공동, 빌딩들의 무덤을 내려감 · 머리 셋 황금용 '트리플 골든 드래곤'(둘은 위, 하나는 고간에서 자람 — 약점) · 마개조 중장갑 병기)
#  실존 작품의 괴수·로봇을 흉내 내지 않음 — 이름 없이 글로만 독창적으로 묘사. 인물은 작은 뒷모습 실루엣만(여동생은 그리지 않음)
cd /home/user/pixelquest
D=${OUT:-docs/art/chapter6/out}; mkdir -p $D
S="Epic final-chapter key art for a brutal voxel 3D side-scrolling beat 'em up, chunky visible voxel cubes, cinematic and solemn, a last stand. Desaturated earthy muted palette (ash grey, rust, ochre, dirty brown, bone); the only vivid colors are blood red, molten gold of the dragon and warm fire. No neon rainbow. No text, no letters, no logos, no UI, no borders. Original designs only."
gen() { name=$1; p=$2
  higgsfield generate create gpt_image_2_6 --prompt "$p $S" --aspect_ratio 16:9 --resolution 2k --quality high --wait --wait-timeout 20m --json > $D/$name.json 2> $D/$name.err; echo "$name done $?"; }
[ -n "$1" ] || gen ch6_cavern "A colossal underground cavern that was once a great metropolis swallowed by the earth: a graveyard of toppled and upside-down skyscrapers jutting from the cavern walls and floor as dark silhouettes, broken highways spiraling down, several waterfalls pouring from cracks in the cavern ceiling into the abyss with mist, piles of explosive barrels and fuel tanks wedged among the ruins, faint golden glow far below at the bottom hinting at something huge. In the foreground a small lone brawler seen from behind on a broken ledge road leading downward, a mob of mixed gang enemies (street thugs, butchers, whip women, blue mutants) waiting below, and a hulking original heavily armored bipedal war machine with chicken-walker legs, missile pods and twin machine guns firing wildly at everyone including the gang. Gore: bodies and blood." &
[ -n "$1" ] || gen ch6_boss "Dynamic boss splash, extreme low angle: an original colossal three-headed golden dragon of molten gold scales and ragged wings, two long-necked heads rising from its shoulders roaring, and a third grotesque smaller head growing from its groin snapping its jaws, flying over the ruins of a buried city inside a gigantic cavern, breathing a torrent of golden fire down across toppled skyscrapers, waterfalls and explosions behind, a tiny brawler silhouette below for scale. Strong backlight, deep shadows, glowing gold and blood." &
wait

# 2026-12-05 사용자: "트리플 골든 드래곤은 고간부의 머리가 좀더 튀어 나왔으면 하다" — 아래 머리를 긴 목으로 앞으로 크게 내민 시안 둘
if [ "$1" = groin ]; then
B="an original colossal three-headed golden dragon of molten gold scales and ragged wings: two long-necked heads rising from its shoulders, and a THIRD head growing from its groin on its own thick serpentine neck that thrusts far forward and outward, clearly jutting out well in front of the belly and legs toward the viewer, as large as the other heads, jaws wide open, the most prominent thing in the silhouette"
gen ch6_boss2 "Dynamic boss splash, low three-quarter side angle so the groin neck reads in profile: $B. The dragon hovers over the ruins of a buried city inside a gigantic cavern, the two upper heads breathing golden fire, the groin head lunging down at a tiny brawler silhouette on a broken ledge. Waterfalls and explosions behind, strong backlight, deep shadows." &
gen ch6_boss3 "Dynamic boss splash, the dragon has landed on toppled skyscrapers and rears up: $B, the groin head snaking forward far ahead of the body and snapping at a tiny brawler silhouette in the foreground while the two upper heads roar above. Inside a gigantic cavern of buried city ruins, waterfalls, burning debris, strong rim light." &
wait
fi

# 2026-12-05 사용자: "이번에는 고간의 용의 머리가 너무 길다. 첫번째 시안에서 조금만 길게" — 첫 시안(ch6_boss) 구도 + 아래 머리를 짧고 굵은 목으로 살짝만 내민 시안
if [ "$1" = groin2 ]; then
gen ch6_boss4 "Dynamic boss splash, extreme low angle: an original colossal three-headed golden dragon of molten gold scales and ragged wings, two long-necked heads rising from its shoulders roaring, and a third smaller head growing from its groin on a SHORT thick neck that pokes out just a little in front of the belly, clearly visible in the silhouette but staying close to the body, much shorter than the upper necks, jaws snapping. It flies over the ruins of a buried city inside a gigantic cavern, breathing a torrent of golden fire down across toppled skyscrapers, waterfalls and explosions behind, a tiny brawler silhouette below for scale. Strong backlight, deep shadows, glowing gold and blood."
fi
