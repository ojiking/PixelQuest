#!/usr/bin/env python3
"""[title5] 타이틀 그림 겹 마무리: 힉스필드 큰 그림 → 448x250 도트(96색).
사용: python3 tools/pixelize_title.py bg 배경.png static/game/img/title_bg.png
      python3 tools/pixelize_title.py hero 인물_초록바탕.png static/game/img/title_hero.png   (초록 #00FF00 바탕을 투명으로)
"""
import sys
import numpy as np
from PIL import Image

mode, src, dst = sys.argv[1:4]
W, H, COLORS = 448, 250, 96
im = Image.open(src).convert('RGB')
if mode == 'bg':
    small = im.resize((W, H), Image.BOX)
    small.quantize(colors=COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB').save(dst, optimize=True)
else:
    a = np.asarray(im).astype(int); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    green = (g > 150) & (g > r + 60) & (g > b + 60)            # 초록 바탕 (가장자리 초록 번짐 포함)
    mask = Image.fromarray(np.where(green, 0, 255).astype('uint8'))
    rgb = im.resize((W, H), Image.BOX); al = np.asarray(mask.resize((W, H), Image.BOX))
    keep = al >= 160                                           # 칸의 대부분이 인물이면 남김 (도트 가장자리는 또렷하게)
    q = np.asarray(rgb.quantize(colors=COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')).copy()
    # 가장자리에 남은 초록빛 칸은 어두운 윤곽색으로
    qi = q.astype(int); qg = (qi[..., 1] > qi[..., 0] + 30) & (qi[..., 1] > qi[..., 2] + 30) & keep
    q[qg] = (30, 20, 18)
    out = np.dstack([q, np.where(keep, 255, 0).astype('uint8')])
    Image.fromarray(out.astype('uint8'), 'RGBA').save(dst, optimize=True)
print(f'{dst}: {W}x{H}, {COLORS} colors ({mode})')
