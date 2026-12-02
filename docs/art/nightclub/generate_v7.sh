#!/bin/bash
# 지옥 나이트클럽 7차: 춤추는 사람 = 온몸 라텍스(SM 클럽의 마조히스트 차림) 남녀 두 종류만 (2026-12-02 사용자 확정)
cd /home/user/pixelquest
D=docs/art/nightclub/out; N=docs/art/nightclub; R=docs/art/ref
eval "$(sed -n '/^C=/p;/^gen() {/,/; }$/p' $N/generate_v2.sh)"
L="club-goers of a fetish nightclub wearing full-body shiny black latex suits that cover the entire body including a full head hood with a zipper over the mouth and tiny eye holes, latex gloves and boots, a few buckled straps and metal rings, glossy highlights on the latex. Stylized and non-explicit, like toy figures."
gen v7_latex_dancers "Character sheet of two $L 1) MALE: broad stocky build, hood with laces at the back. 2) FEMALE: slimmer build, a long ponytail coming out of the top of the hood, different hood shape. Front view, side view and back view of each, plus a row of dance poses for both (headbanging, arms up, swaying, convulsing). $C" --image $N/v6_dancers_a.webp --image $R/chars_small_a.webp &
gen v7_latex_crowd "In-game mockup of a hell nightclub inside a dark gothic cathedral from the fixed three-quarter high beat 'em up camera: a dense dancing crowd made only of two kinds of voxel $L dancing madly in the background under crossing magenta and cyan spotlight beams; in the foreground lane the hero (red headband, curly hair, denim vest) fights female whip warriors, a few latex dancers at the lane edges keep dancing even while splattered with blood, one dancer missing an arm still dancing. Dark muted architecture, only the light beams and pools are vivid. Stylized B-movie gore." --image $N/v6_crowd_scene.webp --image docs/art/hero_turnaround.webp &
wait
