# 타이틀 갱스터 외곽선 (사용자 요청 2026-12-12):
#  "가운데 인물들에게는 외곽을 넣을 필요가 없고, 캐릭터 각자가 구별되도록 외곽을 넣어.
#   너무 오린 듯이 넣지 말고 강약을 살려서"
# 방법: 캐릭터마다 몸 한가운데 씨앗을 손으로 찍고(아래 SEEDS, 480×270 도트 좌표),
#       그림의 밝기 경계를 따라 영역을 나눔(watershed) → 앞 캐릭터와 뒤 캐릭터가 맞닿은 곳은
#       뒤쪽 캐릭터 쪽에 어두운 도트. 바깥 둘레는 주요 캐릭터만(가운데 흐린 무리 = F는 없음).
#       선 색은 바로 안쪽 색을 어둡게(셀아웃), 위쪽(빛 받는 쪽)은 옅고 군데군데 끊기고 아래·옆은 진하게.
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from skimage.segmentation import watershed

SRC = 'docs/art/title/title_gang_user2_1920.png'
BG = 'docs/art/title/title_bg_user_1920.png'
OUT_LAYER = 'docs/art/title/title_gang_user2_outline_1920.png'
OUT_FULL = 'docs/art/title/title_bg_gang2_1920.png'
OUT_GAME = 'static/game/img/title_bg.png'
DY = 40                      # 사용자 요청으로 40 px 아래로 (1920 기준)

# 이름: (깊이 — 클수록 앞, [도형...]) 도형 = ('r', x0, y0, x1, y1) 또는 ('c', x, y, 반지름)
SEEDS = {
    'F': (0, [('r', 192, 226, 236, 238), ('c', 106, 195, 3), ('r', 240, 226, 272, 238), ('c', 345, 203, 3), ('c', 188, 214, 3)]),
    'E': (1, [('r', 98, 207, 114, 220), ('r', 89, 198, 93, 206)]),                       # 왼쪽 뒤 방망이
    'C': (2, [('r', 128, 194, 162, 212), ('c', 146, 188, 4), ('r', 122, 184, 128, 190)]),  # 안전모 망치
    'I': (2, [('r', 358, 198, 374, 210)]),                                               # 오른쪽 뒤 바이킹
    'J': (2, [('r', 386, 203, 398, 222), ('c', 394, 197, 2)]),                           # 오른쪽 뒤 안전모
    'A': (3, [('r', 45, 206, 86, 244), ('c', 72, 198, 4), ('r', 40, 250, 52, 260), ('r', 76, 250, 88, 260)]),  # 모히칸 거구
    'H': (3, [('r', 316, 204, 338, 244), ('c', 322, 196, 3), ('r', 316, 250, 332, 260), ('r', 304, 202, 310, 210)]),  # 모히칸 몽둥이
    'D': (4, [('r', 158, 226, 184, 248), ('c', 172, 216, 3), ('r', 160, 250, 178, 256)]),  # 바이킹 방망이
    'G': (4, [('r', 280, 224, 302, 248), ('c', 290, 216, 3), ('r', 282, 250, 300, 256)]),  # 오른쪽 두건
    'B': (5, [('r', 106, 226, 140, 248), ('c', 130, 220, 3), ('r', 106, 250, 118, 260), ('r', 136, 250, 146, 260)]),  # 왼쪽 두건 사슬
    'K': (5, [('c', 356, 240, 10), ('c', 360, 214, 3), ('r', 346, 254, 368, 260)]),       # 맨홀 방패
    'L': (5, [('r', 404, 212, 440, 244), ('c', 416, 204, 3), ('r', 410, 246, 444, 250), ('r', 404, 252, 420, 260)]),  # 빨간 모히칸 전기톱
}

g = Image.open(SRC).convert('RGBA')
s = np.array(g.resize((480, 270), Image.NEAREST)).astype(float)   # 4 px 격자 → 1도트 = 1칸
rgb = s[:, :, :3]
a = s[:, :, 3] > 0
H, W = a.shape
L = rgb @ [.3, .59, .11]

yy, xx = np.mgrid[0:H, 0:W]
names = list(SEEDS)
markers = np.zeros((H, W), int)
for i, nm in enumerate(names, 1):
    for sh in SEEDS[nm][1]:
        if sh[0] == 'r':
            m = (xx >= sh[1]) & (xx <= sh[3]) & (yy >= sh[2]) & (yy <= sh[4])
        else:
            m = (xx - sh[1]) ** 2 + (yy - sh[2]) ** 2 <= sh[3] ** 2
        markers[m & a & (markers == 0)] = i
grad = np.hypot(nd.sobel(nd.gaussian_filter(L, .7), 0), nd.sobel(nd.gaussian_filter(L, .7), 1))
lab = watershed(grad, markers, mask=a)
depth = np.zeros(len(names) + 1); depth[1:] = [SEEDS[n][0] for n in names]
D = depth[lab]
fill = lab == names.index('F') + 1
main = a & ~fill

rng = np.random.default_rng(7)
out = s.copy()

# 안쪽 경계: 맞닿은 두 캐릭터 중 뒤쪽 칸에 도트
inner = np.zeros_like(a)
for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
    nl = np.roll(np.roll(lab, dy, 0), dx, 1)
    nD = np.roll(np.roll(D, dy, 0), dx, 1)
    inner |= a & (nl != lab) & (nl > 0) & (nD > D)
for y, x in zip(*np.where(inner)):
    if rng.random() < .12 or L[y, x] < 30:     # 살짝 끊고, 이미 아주 어두운 칸은 그대로
        continue
    k = .42 if D[y, x] == 0 else .50
    out[y, x, :3] = rgb[y, x] * k + np.array([22, 10, 6]) * (1 - k) * .5

# 바깥 둘레: 주요 캐릭터(F 제외) 옆의 빈칸
p = np.pad(main, 1)
outer = (p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]) & ~a
gy = nd.sobel(main.astype(float), 0)
up = np.clip(gy / 4, -1, 1)                    # 1 = 위 테두리(빛), -1 = 아래
k3 = np.ones((3, 3))
cnt = np.maximum(nd.convolve(main.astype(float), k3, mode='constant'), 1)
avg = np.stack([nd.convolve(np.where(main, rgb[:, :, c], 0), k3, mode='constant') / cnt for c in range(3)], -1)
for y, x in zip(*np.where(outer)):
    u = up[y, x]
    if u > .5 and rng.random() < .4:           # 위쪽은 군데군데 끊김
        continue
    k = .28 + .26 * max(u, 0)                  # 아래·옆 진하게, 위 옅게
    out[y, x, :3] = avg[y, x] * k + np.array([20, 9, 6]) * (1 - k) * .5
    out[y, x, 3] = 255

lay = Image.fromarray(out.clip(0, 255).astype(np.uint8)).resize((1920, 1080), Image.NEAREST)
lay.save(OUT_LAYER)
b = Image.open(BG).convert('RGBA'); b.alpha_composite(lay, (0, DY)); b = b.convert('RGB')
b.save(OUT_FULL)
b.resize((960, 540), Image.NEAREST).save(OUT_GAME, optimize=True)
if len(sys.argv) > 1:                          # 확인용: 결과 확대 + 영역 지도
    b.crop((0, 640, 1920, 1080)).save(sys.argv[1])
    pal = rng.integers(60, 255, (len(names) + 1, 3)); pal[0] = 0
    v = pal[lab].astype(np.uint8); v[inner] = 255; v[outer] = [255, 220, 0]
    Image.fromarray(v).resize((1920, 1080), Image.NEAREST).crop((0, 640, 1920, 1080)).save(sys.argv[1].replace('.png', '_map.png'))
