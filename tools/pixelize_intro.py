#!/usr/bin/env python3
"""인트로 컷 그림을 진짜 16비트 도트로 마무리: 큰 그림(힉스필드 결과)을 저해상도(기본 384x216)로 줄이고 색 수를 제한해 저장.
게임에서는 CSS image-rendering: pixelated 로 크게 키워 보여 주므로 도트가 또렷하게 보임.

사용: python3 tools/pixelize_intro.py 원본.png static/game/img/intro/1_city.png [가로=384] [색 수=48]
"""
import sys
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
w = int(sys.argv[3]) if len(sys.argv) > 3 else 384
colors = int(sys.argv[4]) if len(sys.argv) > 4 else 48

im = Image.open(src).convert('RGB')
h = round(w * im.height / im.width)
small = im.resize((w, h), Image.BOX)                     # 평균으로 줄임 (뭉개진 경계가 생기지 않게 BOX)
pal = small.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)   # 색 수 제한, 디더링 없이 평면 채색
pal.convert('RGB').save(dst, optimize=True)
print(f'{dst}: {w}x{h}, {colors} colors')
