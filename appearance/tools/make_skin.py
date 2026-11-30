"""
生成 Clawd 的 Minecraft 皮肤（64x64，经典粗手臂 wide 模型）。
配色和五官比例来自 Anthropic 官方素材：
  Claude Code VS Code 扩展里的 resources/clawd.svg（主体色 #D97757）
  resources/ClawdWithGradCap.png（眼睛色 #141413）
（本仓库不附带官方素材，颜色值已写在下面的常量里。）
用法： python3 appearance/tools/make_skin.py   → 输出 skin/clawd_skin.png 和 skin/preview_front.png
"""
from PIL import Image
import os

BODY = (217, 119, 87, 255)   # #D97757 官方主体色
SHADE = (190, 100, 72, 255)  # 侧面/底面稍暗，让方块有立体感
GAP = (150, 78, 56, 255)     # 腿中间的缝，暗示官方形象的 4 条小腿
EYE = (20, 20, 19, 255)      # #141413 官方眼睛色
CLEAR = (0, 0, 0, 0)

img = Image.new('RGBA', (64, 64), CLEAR)
px = img.load()

def rect(x, y, w, h, c):
    for i in range(x, x + w):
        for j in range(y, y + h):
            px[i, j] = c

def box(u, v, w, h, d, front=BODY, side=SHADE, top=BODY, bottom=SHADE, back=BODY):
    """按 Minecraft 皮肤 UV 布局画一个长方体（w 宽, h 高, d 厚）"""
    rect(u + d, v, w, d, top)            # 顶
    rect(u + d + w, v, w, d, bottom)     # 底
    rect(u, v + d, d, h, side)           # 右侧
    rect(u + d, v + d, w, h, front)      # 正面
    rect(u + d + w, v + d, d, h, side)   # 左侧
    rect(u + 2 * d + w, v + d, w, h, back)  # 背面

# 头 8x8x8：正面是 Clawd 的脸
box(0, 0, 8, 8, 8)
fx, fy = 8, 8
for ex in (1, 6):              # 两只眼睛：离边缘一格，和官方像素图一致
    rect(fx + ex, fy + 3, 1, 2, EYE)

# 身体 8x12x4
box(16, 16, 8, 12, 4)
# 右臂 / 左臂 4x12x4（官方形象两侧伸出的小钳子）
box(40, 16, 4, 12, 4)
box(32, 48, 4, 12, 4)
# 右腿 / 左腿 4x12x4，下半截中间画一道缝 → 看起来像 4 条小短腿
for (u, v) in ((0, 16), (16, 48)):
    box(u, v, 4, 12, 4)
    for face_u in (u + 4, u + 12):    # 正面和背面
        rect(face_u + 2, v + 4 + 6, 1, 6, GAP)

here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, '..', 'skin')
os.makedirs(out, exist_ok=True)
img.save(os.path.join(out, 'clawd_skin.png'))

# 正面预览（把各部件正面拼起来，放大 16 倍）
S = 16
prev = Image.new('RGBA', (16 * S, 32 * S), (255, 255, 255, 255))
def paste(u, v, w, h, x, y):
    prev.alpha_composite(img.crop((u, v, u + w, v + h)).resize((w * S, h * S), Image.NEAREST), (x * S, y * S))
paste(8, 8, 8, 8, 4, 0)      # 头
paste(20, 20, 8, 12, 4, 8)   # 身体
paste(44, 20, 4, 12, 0, 8)   # 右臂
paste(36, 52, 4, 12, 12, 8)  # 左臂
paste(4, 20, 4, 12, 4, 20)   # 右腿
paste(20, 52, 4, 12, 8, 20)  # 左腿
prev.save(os.path.join(out, 'preview_front.png'))
print('ok', os.path.join(out, 'clawd_skin.png'))
