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

# 선 색의 강약 (사용자 "선의 색이 다 똑같아서 어색해. 선의 색에도 강약을"):
#   빛은 가운데 노을(위·가운데 쪽)에서 옴 → 그쪽을 향한 선은 따뜻하고 밝은 테(림),
#   바깥·아래를 향한 선은 거의 검은 고동색. 뒤에 선 캐릭터일수록 선을 옅게(공기 원근).
DARK = np.array([24, 11, 7])
GLOW = np.array([235, 128, 62])                # 노을빛
def line_col(base, w, depth):
    """base = 바로 안쪽 색, w = 0(그늘)~1(빛), depth = 0(뒤)~5(앞)"""
    shade = base * .22 + DARK * .78           # 그늘 쪽: 안쪽 색이 살짝 비치는 어두운 고동
    lit = base * .62 + GLOW * .38             # 빛 쪽: 안쪽 색에 노을빛 섞은 밝은 테
    c = shade * (1 - w) + lit * w
    fog = (5 - depth) / 5 * .25               # 뒤쪽일수록 배경색 쪽으로
    return c * (1 - fog) + np.array([120, 62, 42]) * fog

def normals(mask):
    ny = -nd.sobel(mask.astype(float), 0) / 4  # +면 이 칸은 위쪽 테두리 (바깥이 위)
    nx = -nd.sobel(mask.astype(float), 1) / 4  # +면 바깥이 오른쪽
    return np.clip(nx, -1, 1), np.clip(ny, -1, 1)
def light(x, nx, ny):
    face = nx if x < 240 else -nx              # 가운데를 향하면 +
    w = .55 * max(ny, 0) + .45 * max(face, 0) - .35 * max(-ny, 0)
    return float(np.clip(w, 0, 1))

# 안쪽 경계: 맞닿은 두 캐릭터 중 뒤쪽 칸에 도트 (앞 캐릭터 쪽에서 빛을 봄)
inner = np.zeros_like(a)
for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
    nl = np.roll(np.roll(lab, dy, 0), dx, 1)
    nD = np.roll(np.roll(D, dy, 0), dx, 1)
    inner |= a & (nl != lab) & (nl > 0) & (nD > D)
front = np.zeros_like(a)
for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
    front |= np.roll(np.roll(inner, dy, 0), dx, 1) & (D > np.roll(np.roll(D, dy, 0), dx, 1))
fnx, fny = normals(front | (D >= 3))
for y, x in zip(*np.where(inner)):
    if rng.random() < .12 or L[y, x] < 30:     # 살짝 끊고, 이미 아주 어두운 칸은 그대로
        continue
    w = light(x, fnx[y, x], fny[y, x]) * .55   # 안쪽 선은 겹친 그늘이라 덜 밝게
    out[y, x, :3] = line_col(rgb[y, x], w, D[y, x] + 1.5)

# 바깥 둘레: 주요 캐릭터(F 제외) 옆의 빈칸
p = np.pad(main, 1)
outer = (p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]) & ~a
nx, ny = normals(main)
k3 = np.ones((3, 3))
cnt = np.maximum(nd.convolve(main.astype(float), k3, mode='constant'), 1)
avg = np.stack([nd.convolve(np.where(main, rgb[:, :, c], 0), k3, mode='constant') / cnt for c in range(3)], -1)
dav = nd.convolve(np.where(main, D, 0), k3, mode='constant') / cnt
for y, x in zip(*np.where(outer)):
    w = light(x, nx[y, x], ny[y, x])
    if w > .6 and rng.random() < .3:           # 아주 밝은 쪽은 군데군데 끊김
        continue
    out[y, x, :3] = line_col(avg[y, x], w, dav[y, x])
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
