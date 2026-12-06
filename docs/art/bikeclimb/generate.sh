#!/bin/bash
# [bikeclimb] 보너스 스테이지 '대공동으로' 컨셉아트 (2026-12-06 사용자 "전반적으로 이번 미니게임의 비쥬얼이 인상적이지 않아" "만약 컨셉이 필요하다면 힉스필드를 이용해"
#  "하늘위에 구름묘사가 필요해" "복셀아트로 구름을 표현해서 넣어줘")
# 고품질 게임 스크린샷(shots/*.png)을 참고 이미지로 넣어 뒤 시점 카메라·길 배치는 그대로 두고 장면만 풍부하게 다시 그림
cd "$(dirname "$0")/../../.."
D=${OUT:-docs/art/bikeclimb/out}; mkdir -p $D; R=${ROUND:-r1}
S="Paint-over concept art made directly on top of this in-game screenshot of a voxel 3D action game bonus stage. KEEP the exact same low rear chase camera behind the motorcycle rider, the framing, and the long straight uphill road layout with guardrails so it can be rebuilt in the game; keep the chunky visible voxel cube style everywhere, including the sky. Remove all HUD, text and UI. The hero (red headband, big fists) rides a motorcycle holding a shotgun, seen from behind. Redesign and enrich the scene: a collapsed elevated highway in a ruined post-apocalyptic New York climbing steeply toward high ground; toppled skyscrapers and broken bridges on both sides far below, wrecked cars on the road edges, fallen street lamps, red explosive barrels rolling down the road, gang bikers. Dramatic storm sky built from big chunky VOXEL CLOUDS (stacked cube clusters with stepped edges, dark undersides, lighter tops), rain streaks, distant lightning. Desaturated earthy muted palette (ash grey, rust, ochre, dirty brown, slate storm blue); the only vivid colors are blood red, warm fire and a faint golden glow from the summit. No neon. Original designs only, no text or logos."
gen() { name=$1; shot=$2; p=$3
  higgsfield generate create gpt_image_2_6 --prompt "$S Scene: $p" --image docs/art/bikeclimb/shots/$shot --aspect_ratio 16:9 --resolution 2k --quality high --wait --wait-timeout 20m --json > $D/${name}_$R.json 2> $D/${name}_$R.err; echo "$name done $?"; }
gen climb_mid climb_mid.png "halfway up the climb under a heavy overcast sky; voxel storm clouds gathering ahead over the summit; smoke columns from burning wrecks in the ruined city below; a biker gang chasing; barrels bouncing down." &
gen climb_top climb_top.png "near the summit in pouring rain; a massive wall of dark voxel storm clouds over the top with lightning; the road ends at the crest against the clouds; a faint golden glow rising from beyond the crest where the great cavern is." &
gen launch launch.png "the moment the motorcycle launches off the crest into the sky; the camera looks up into towering stepped voxel storm clouds lit from inside by lightning; rain; dramatic." &
wait
