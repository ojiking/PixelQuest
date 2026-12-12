#!/bin/bash
# [ending] 엔딩 컷 10장 (2026-12-06 사용자 엔딩 설정): 인트로와 같은 16비트 콘솔 컷신 도트 → tools/pixelize_intro.py 로 384x216 마무리
# 2026-12-06 사용자: "펄리수의 모습은 오프닝 타이틀에 나오는 눈물흘리는 여성으로" — 펄리수 컷은 타이틀 그림(title_hero.png)의 빨간 재킷 여성 그대로 (p2·p3·p4 다시 그림)
#  공통 3컷(용 처치·하이퍼셀 발견·문명 부활) + 펄리수 갈래 4컷 + 전갈 로봇 갈래 3컷. 글자 없음 (HAPPY ENDING은 화면 글씨로 얹음)
cd /home/user/pixelquest
D=${OUT:-docs/art/ending/out}; mkdir -p $D
S="Authentic early-1990s 16-bit console / arcade game ending cutscene screen, true low-resolution pixel art drawn at a native 320x180 resolution and upscaled with nearest-neighbor so every pixel is a big crisp visible square. Flat cel-shaded colors with only 2-3 shades per color, hard dark outlines, limited palette of about 32 colors, simple checkerboard dithering, sprite-like characters, no painterly texture, no blur, no gradients, no film grain. No text, no letters, no logos, no UI, no borders. Original designs only."
TH=static/game/img/title_hero.png; R=docs/art/ref; NC=docs/art/nightclub
HERO="a tall muscular brawler hero with a red headband with long trailing ribbon, wild dark curly hair, sleeveless dark vest, big fists (same character as the reference)"
PEARL_BOT="a compact boxy little worker robot made of rusty white and red voxel plates with one antenna and two glowing visor eyes (like the red-and-white robot in the reference)"
PEARL="a beautiful young woman with long wavy auburn-brown hair past her shoulders, fair skin, blue eyes, wearing a red leather jacket with a high popped collar (exactly the same woman as the red-jacket woman standing behind the hero in the reference image — her face and hair must match), black pants and boots, holding a long black leather whip; she is an android but looks fully human"
SCORP="a huge rusty voxel scorpion war robot built from an amusement-park spinning-teacup shell: low wide red-and-cream body with a leather saddle on its back, two big red pincers, six iron legs, a tall segmented tail curling forward over its back ending in a golden stinger, red glowing eyes"
gen() { name=$1; shift; prompt=$1; shift
  [ -f $D/$name.png ] && { echo "$name skip"; return; }
  higgsfield generate create gpt_image_2_6 --prompt "$prompt $S" --aspect_ratio 16:9 --resolution 2k --quality high "$@" --wait --wait-timeout 20m --json > $D/$name.json 2> $D/$name.err
  url=$(python3 -c "import json;print(json.load(open('$D/$name.json'))[0]['result_url'])" 2>/dev/null)
  [ -n "$url" ] && curl -sfL "$url" -o $D/$name.png
  echo "$name done $?"; }
# 공통
gen e1_slain "Ending cut 1: inside a gigantic underground cavern full of toppled skyscrapers and golden waterfalls, the colossal corpse of an original three-headed golden dragon (two heads on long necks from the shoulders, a third smaller head from its groin) lies sprawled dead across the ruins, molten gold blood pooling, smoke rising. $HERO stands victorious on top of the corpse, seen small from a low angle, fist raised, silhouetted against the golden glow. Gore." --image $TH --image docs/art/chapter6/ch6_boss4.webp &
gen e2_cell "Ending cut 2: close-up inside the torn-open chest of the dead golden dragon, dripping red-gold flesh and ribs; $HERO reaches in with both bloody hands and pulls out a glowing cylindrical hyper energy cell, a heavy metal canister with bright white-cyan energy core, its light flooding his amazed face. Gore." --image $TH &
gen e3_hope "Ending cut 3: on a ruined New York rooftop at dawn, $HERO stands completely alone (no other people) and holds the glowing white-cyan energy cell high above his head, its light spreading over the destroyed city skyline below; for the first time warm sunrise light breaks through the clouds and a few distant windows light up again. Hopeful, triumphant." --image $TH &
# 펄리수 갈래
gen p1_wake "Ending cut: in a cluttered garage workshop at night, $HERO kneels and slots the glowing energy cell into the open chest hatch of $PEARL_BOT; the robot's eyes flare from red to warm soft cyan and tiny tears of light seem to form, the hero looks shocked and moved. Sparks, cables, warm lamp light." --image $TH --image $R/robots.webp &
gen p2_body "Ending cut: a workshop operating table under a bright surgical lamp, $PEARL lies sitting up for the first time, flexing her new synthetic hand in wonder; robot parts, cables and the old boxy robot shell lie discarded beside the table, $HERO in the background wiping sweat with a wrench in hand." --image $TH --image $R/robots.webp &
gen p3_dream "Ending cut: on a ruined rooftop at dusk, $PEARL holds her whip and looks up into the distant sky with sparkling hopeful eyes, wind in her hair, the night city behind her, dreamy and determined. Medium close-up." --image $TH &
gen p4_happy "Ending final illustration: in front of a gigantic glowing gothic cathedral nightclub with stained glass, spotlights and a dancing crowd, $PEARL stands in the foreground cracking her whip and smiling brightly with a wink, while $HERO stands clearly BEHIND her (further back, partly hidden behind her shoulder) with crossed arms, looking at her with a warm proud smile. Festive, vivid magenta and gold lights, confetti. Leave empty space at the top of the image." --image $TH --image $NC/c1_whip_women.webp &
# 전갈 갈래
gen s1_bfg "Ending cut: in a dark garage workshop, $HERO slots the glowing energy cell into an armored socket on the back of $SCORP; the robot's tail tip splits open revealing a glowing energy cannon muzzle charging with blinding cyan plasma, all its eyes blaze, sparks fly, the hero steps back." --image $TH &
gen s2_smirk "Ending cut: close-up portrait of $HERO with an evil crooked smirk, one eyebrow raised, scheming, his face lit from below by cyan plasma glow, the scorpion robot's charging tail cannon visible over his shoulder. Villainous, comedic." --image $TH &
gen s3_happy "Ending final illustration: $HERO rides on the saddle of $SCORP, laughing maniacally with one fist raised, the tail cannon blasting huge cyan plasma bolts, rampaging across a burning ruined city; buildings explode, fire everywhere, tiny enemies flee in panic. Epic, over-the-top villain victory. Leave empty space at the top of the image." --image $TH &
wait
# [trueend] 진 엔딩 (2026-12-12 사용자 글): 전갈 로봇을 탄 슈퍼 맥스(육포를 입에 물고 황금 도끼) + 양손 채찍 펄리수 + 엎드려 절하는 모히칸 갱스터들. 위에 '슈퍼해피엔딩' 글씨 자리를 비움
#  두 장(v1·v2) 뽑아 고름 → t1_ruler.png. 실행: TRUE=1 bash docs/art/ending/generate.sh
if [ -n "$TRUE" ]; then
GOLDAXE="a huge two-handed golden battle axe with a wide shining gold blade"
for v in v1 v2; do
gen t1_ruler_$v "True ending final illustration: on top of a mountain of gold bars and treasure in a ruined city at sunset, $HERO sits proudly on the saddle of $SCORP, a strip of dried meat jerky clenched between his teeth like a cigar, holding $GOLDAXE raised high on his shoulder, with a smug arrogant conqueror's grin. Standing right beside the scorpion robot, $PEARL holds a black leather whip in EACH hand and laughs happily. In the foreground, a crowd of ugly punk gangsters with tall spiky mohawk haircuts (dull dusty colors, no neon), studded leather vests and torn jeans kneel and bow down with their foreheads pressed to the ground, worshipping them. Triumphant, absurdly over-the-top villain-king victory, black comedy. Leave clear empty space at the top of the image for a title." --image $TH --image $D/s3_happy.png --image $D/p4_happy.png &
done
wait
fi
