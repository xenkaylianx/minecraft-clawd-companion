"""
生成 Clawd 3D 小螃蟹（Minecraft 26.1 资源包物品模型）+ 11 种表情帧 + 走路/挖掘姿势。

比例完全按官方 Claude Code 扩展里的 clawd.svg 等比放大（尺寸已量好写在下面的常量里，不需要原图也能生成）：
  官方身体宽（不含两侧钳子）37.50 → 16 模型单位（= 1 格），缩放系数 k = 16 / 37.50 = 0.4267
  官方身体高 27.14 → 11.58、腿 9.00 → 3.84，总高 15.42（0.96 格）。
  用户要「身高不变、腿长一点、显得眼睛大」：总高保持 15.42，腿改 6，身体变成 9.42；
  眼睛大小不变，眼睛/钳子在身体里的竖直位置按 9.42/11.58 = 0.813 等比例挪。
  钳子 4.15 x 9.14 → 往外伸 1.77；竖直位置随身体缩放：高 3.17，在身体顶下 3.12 ~ 6.30（模型 y 9.12 ~ 12.30）
  眼睛 4.29 x 4.57 → 1.83 x 1.95（不缩），左眼离身体左边 1.77，眼顶离身体顶 3.12
  腿 4 条（官方第 1、3、7、9 列）各 4.29 → 1.83 宽
身体前后深度 = 宽度 = 16（1 格），官方是 2D 图没有深度，钳子/腿的前后深度是我们定的。

每种表情 = 一张脸部贴图（64x64，4 像素 = 1 模型单位）+ 一个继承同一个基础模型的物品模型：
  clawd:crab_<表情>   （物品定义在 assets/clawd/items/crab_<表情>.json）
Clawd 用命令把头上的物品换成对应 item_model 来切换表情。

用法： python3 appearance/tools/make_crab_model.py
可选：设置环境变量 CLAWD_REF_SVG=官方 clawd.svg 的路径，预览图最左边会画出官方原图做对比（本仓库不附带官方素材）。
"""
import json, os, math, re
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
PACK = os.path.join(ROOT, 'resourcepack')
ORANGE = (217, 119, 87, 255)   # #D97757 官方主体色
SHADE = (190, 100, 72, 255)    # 侧面稍暗
DARK = (160, 84, 60, 255)      # 底面 / 腿缝
EYE = (20, 20, 19, 255)        # #141413 实心黑眼睛
MOUTH = (169, 80, 47, 255)     # #A9502F 小嘴：比身体深一点的橙色，平时没有嘴
TEAR = (79, 163, 224, 255)     # #4FA3E0 眼泪（委屈流泪）

# ---------- 从官方 SVG 量出来的尺寸（SVG 单位） ----------
SVG_BODY_X0, SVG_BODY_X1 = 5.08191, 42.5834      # 身体第 1~9 列
SVG_BODY_Y0, SVG_BODY_Y1 = 0.938461, 28.0769     # 身体第 0~2 行
SVG_LEG_H = 37.0769 - 28.0769                    # 腿：身体下沿到最底下
SVG_CLAW_X0 = 0.930769                           # 左钳子左边
SVG_CLAW_Y0, SVG_CLAW_Y1 = 9.93846, 19.0769      # 钳子在第 1 行
SVG_EYE_L = (9.23305, 13.5254)                   # 左眼（第 2 列第 1 行的上半格是空的 = 眼睛）
SVG_EYE_R = (34.1399, 38.4322)                   # 右眼（第 8 列）
SVG_EYE_Y = (9.93846, 14.5077)
SVG_LEG_COLS = [(5.08191, 9.37422), (13.3842, 17.6765), (29.9888, 34.2811), (38.291, 42.5834)]

K = 16 / (SVG_BODY_X1 - SVG_BODY_X0)             # 0.4267
BODY_H_OFFICIAL = (SVG_BODY_Y1 - SVG_BODY_Y0) * K  # 11.58
LEG_H_OFFICIAL = SVG_LEG_H * K                    # 3.84
TOP = BODY_H_OFFICIAL + LEG_H_OFFICIAL            # 总高照官方 = 15.42（0.96 格），不变
LEG_H = 6.0                                       # 用户要「身高不变、腿长一点」：腿 3.84 → 6
BODY_H = TOP - LEG_H                              # 身体相应变矮：11.58 → 9.42（眼睛大小不变，所以显得眼睛更大）
V = BODY_H / BODY_H_OFFICIAL                      # 身体里的竖直位置按这个比例挪（0.813）
CLAW_OUT = (SVG_BODY_X0 - SVG_CLAW_X0) * K        # 1.77
CLAW_Y0 = TOP - (SVG_CLAW_Y1 - SVG_BODY_Y0) * K * V   # 钳子：在身体里的相对位置跟官方一样
CLAW_Y1 = TOP - (SVG_CLAW_Y0 - SVG_BODY_Y0) * K * V
r2 = lambda v: round(v, 3)
SIZES = {
    'k': r2(K), 'body': [16, r2(BODY_H), 16], 'leg_h': r2(LEG_H), 'leg_h_official': r2(LEG_H_OFFICIAL), 'total_h': r2(TOP), 'total_h_blocks': r2(TOP / 16),
    'claw_out': r2(CLAW_OUT), 'claw_y': [r2(CLAW_Y0), r2(CLAW_Y1)],
    'eye_w': r2((SVG_EYE_L[1] - SVG_EYE_L[0]) * K), 'eye_h': r2((SVG_EYE_Y[1] - SVG_EYE_Y[0]) * K),
    'eye_left_x': r2((SVG_EYE_L[0] - SVG_BODY_X0) * K), 'eye_right_x': r2((SVG_EYE_R[0] - SVG_BODY_X0) * K),
    'eye_top_below_body_top': r2((SVG_EYE_Y[0] - SVG_BODY_Y0) * K * V), 'body_h_official': r2(BODY_H_OFFICIAL),
    'legs_x': [[r2((a - SVG_BODY_X0) * K), r2((b - SVG_BODY_X0) * K)] for a, b in SVG_LEG_COLS],
}

# ---------- 脸部贴图：64x64，4 像素 = 1 模型单位；脸只用上面 64 x 46 ----------
PX = 4
TEX = 64
FACE_H_PX = round(BODY_H * PX)                    # 46
def eye_box(lr):
    a, b = SVG_EYE_L if lr == 'L' else SVG_EYE_R
    x0 = (a - SVG_BODY_X0) * K * PX; x1 = (b - SVG_BODY_X0) * K * PX
    # 眼睛大小不变（1.83 x 1.95 单位 = 7 x 8 像素），竖直位置按身体变矮的比例挪
    y0 = (SVG_EYE_Y[0] - SVG_BODY_Y0) * K * V * PX
    return round(x0), round(y0), round(x1), round(y0) + 8   # 左眼 (7,12,14,20)，右眼 (50,12,57,20)
EYES = {'L': eye_box('L'), 'R': eye_box('R')}

def cells(d, lr, pattern, cell=2, color=EYE, anchor='center', dy=0):
    """在眼睛位置画像素图案（每格 cell 像素）。pattern 是字符串列表，'X' 为实心；右眼自动左右镜像。"""
    x0, y0, x1, y1 = EYES[lr]
    rows = pattern if lr == 'L' else [r[::-1] for r in pattern]
    w, h = len(rows[0]) * cell, len(rows) * cell
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2 + dy
    ox, oy = round(cx - w / 2), round(cy - h / 2)
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch == 'X': d.rectangle([ox + i * cell, oy + j * cell, ox + i * cell + cell - 1, oy + j * cell + cell - 1], fill=color)

# 除了平常的小方眼，其它表情都用粗粗的方块笔画画在更大的区域里（跟官方像素图一样的粗颗粒感）：
# 一格 = 4 贴图像素 = 1 模型单位，图案 3~5 格（12~20 像素，平常眼睛是 7x8 像素，约 2~2.5 倍大）。右眼自动左右镜像。
G = 4
PAT = {
    'blink':     ['XXXX'],                                          # ▬  眨眼（闭眼）
    'sleepy':    ['XXXXX'],                                         # ▬▬ 困/没血（更长、更低）
    'hurt':      ['X..', '.X.', '..X', '.X.', 'X..'],               # >  左眼 >  右眼 <
    'happy':     ['..X..', '.X.X.', 'X...X'],                       # ^
    'dead':      ['X...X', '.X.X.', '..X..', '.X.X.', 'X...X'],     # x
    'surprised': ['XXXX', 'X..X', 'X..X', 'XXXX'],                  # O（方方的圈）
    'angry':     ['XX...', '.XXX.', '..XXX', '..XXX'],              # 往里压的粗眉 + 眼
}
DY = {'blink': 1, 'sleepy': 1, 'happy': -1, 'angry': 0}  # 以格为单位的上下微调

def face_texture(name):
    img = Image.new('RGBA', (TEX, TEX), ORANGE); d = ImageDraw.Draw(img)
    for lr in 'LR':
        x0, y0, x1, y1 = EYES[lr]
        if name in ('normal', 'crying'):
            d.rectangle([x0, y0, x1 - 1, y1 - 1], fill=EYE)                      # ■ 官方方眼睛（大小不变）
            if name == 'crying':
                # 委屈流泪：小黑眼下面两道粗粗的蓝色泪痕（4 像素宽，跟官方一样的粗颗粒），最下面一滴
                tx = x0 + 1
                d.rectangle([tx, y1 + 1, tx + 3, y1 + 10], fill=TEAR)
                d.rectangle([tx, y1 + 13, tx + 3, y1 + 16], fill=TEAR)
        else:
            key = 'happy' if name in ('eating', 'eating_chew') else name
            cells(d, lr, PAT[key], cell=G, dy=DY.get(key, 0) * G / 2)
    # 嘴：正中间、眼睛下面，同样按 4 像素一格（只有这几个表情有嘴）
    mx = TEX // 2; my = EYES['L'][3] + 6
    if name == 'eating':      d.rectangle([mx - 4, my, mx + 3, my + 7], fill=MOUTH)       # 张嘴 2x2 格
    if name == 'eating_chew': d.rectangle([mx - 4, my + 4, mx + 3, my + 7], fill=MOUTH)   # 合上 2x1 格
    if name == 'surprised':   d.rectangle([mx - 2, my + 2, mx + 1, my + 5], fill=MOUTH)   # 小 o 嘴 1 格
    if name == 'happy':       d.rectangle([mx - 4, my + 2, mx + 3, my + 5], fill=MOUTH)   # 小小的笑 2x1 格
    return img

EXPR = ['normal', 'blink', 'hurt', 'happy', 'dead', 'sleepy', 'surprised', 'angry', 'crying', 'eating', 'eating_chew']
LABEL = {'crying': '委屈流泪', 'normal': '平常 ■ ■', 'blink': '眨眼', 'hurt': '受伤 > <', 'happy': '开心 ^ ^', 'dead': '死了 x x',
         'sleepy': '没血/困 - -', 'surprised': '吃惊 O O', 'angry': '生气', 'eating': '吃东西(张嘴)', 'eating_chew': '吃东西(嚼)'}

# 身体其它面的贴图：16x16，左上 4x4 橙、右上 4x4 侧面色、下面 4x4 暗色
body_tex = Image.new('RGBA', (16, 16), ORANGE)
for x in range(4, 8):
    for y in range(4): body_tex.putpixel((x, y), SHADE)
for x in range(8, 12):
    for y in range(4): body_tex.putpixel((x, y), DARK)
UV = {'o': [0.5, 0.5, 3.5, 3.5], 's': [4.5, 0.5, 7.5, 3.5], 'd': [8.5, 0.5, 11.5, 3.5]}

def cube(name, a, b, front='o', side='s', top='o', bottom='d', front_tex='#body', front_uv=None):
    f = lambda uv, t='#body': {'uv': uv, 'texture': t}
    return {'name': name, 'from': [r2(v) for v in a], 'to': [r2(v) for v in b], 'faces': {
        'north': f(front_uv, front_tex) if front_uv else f(UV[front]),
        'south': f(UV[front]), 'east': f(UV[side]), 'west': f(UV[side]),
        'up': f(UV[top]), 'down': f(UV[bottom])}}

# ---------- 几何（模型单位，0..16 = 1 格；y=0 是脚底） ----------
FACE_UV_H = r2(BODY_H)          # 贴图 uv 用 0..16 坐标：脸占 16 x 9.42

# 姿势：idle 站着；walk0-3 走路抬腿；dig0/1 钳子挥动；hold 拿着东西；look 微微抬头看你
# 物品模型只能转 ±22.5 / ±45 度，所以走路主要靠抬腿 + 前后挪，再加一点旋转。
POSES = ['idle', 'walk0', 'walk1', 'walk2', 'walk3', 'dig0', 'dig1', 'hold', 'look']

def add_rot(el, origin, axis, angle):
    if not angle: return el
    el = dict(el)
    el['rotation'] = {'origin': [r2(v) for v in origin], 'axis': axis, 'angle': angle, 'rescale': False}
    return el

def elements_for(pose):
    body = cube('body', [0, LEG_H, 0], [16, TOP, 16], front_tex='#face', front_uv=[0, 0, 16, FACE_UV_H])
    claw_l = cube('claw_left', [-CLAW_OUT, CLAW_Y0, 5], [0, CLAW_Y1, 11])
    claw_r = cube('claw_right', [16, CLAW_Y0, 5], [16 + CLAW_OUT, CLAW_Y1, 11])
    mid_y = (CLAW_Y0 + CLAW_Y1) / 2
    # look：身体连钳子一起绕脚和身体交界处转，脸抬起来，脚还在地上
    if pose == 'look':
        origin = [8, LEG_H, 8]
        body = add_rot(body, origin, 'x', -22.5)
        claw_l = add_rot(claw_l, origin, 'x', -22.5)
        claw_r = add_rot(claw_r, origin, 'x', -22.5)
    # hold / dig：钳子绕连接处转（物品模型只允许 22.5 的倍数）
    if pose == 'hold':
        claw_l = add_rot(claw_l, [0, mid_y, 8], 'x', -22.5)
        claw_r = add_rot(claw_r, [16, mid_y, 8], 'x', -22.5)
    if pose == 'dig0':
        claw_l = add_rot(claw_l, [0, mid_y, 8], 'x', -45)
        claw_r = add_rot(claw_r, [16, mid_y, 8], 'x', 22.5)
    if pose == 'dig1':
        claw_l = add_rot(claw_l, [0, mid_y, 8], 'x', 22.5)
        claw_r = add_rot(claw_r, [16, mid_y, 8], 'x', -45)
    out = [body, claw_l, claw_r]
    # 走路 4 帧：0/2 腿一组，1/3 腿一组，轮流抬起往前迈（脸朝 -Z）
    # walk0: A 抬起向前；walk1: A 落地向前、B 在后；walk2: B 抬起向前；walk3: B 落地向前
    walk = {
        'walk0': {'A': 'up_fwd', 'B': 'back'},
        'walk1': {'A': 'fwd', 'B': 'back'},
        'walk2': {'A': 'back', 'B': 'up_fwd'},
        'walk3': {'A': 'back', 'B': 'fwd'},
    }
    step = walk.get(pose)
    for i, (a, b) in enumerate(SIZES['legs_x']):
        z0, z1, y0 = 4, 12, 0
        ang = 0
        kind = None
        if step:
            kind = step['A'] if i in (0, 2) else step['B']
            if kind == 'up_fwd':
                y0, z0, z1, ang = 1.6, 2, 10, 22.5
            elif kind == 'fwd':
                z0, z1, ang = 2.5, 10.5, 22.5
            elif kind == 'back':
                z0, z1, ang = 5.5, 13.5, -22.5
        el = cube(f'leg{i}', [a, y0, z0], [b, LEG_H, z1], front='s')
        if ang:
            el = add_rot(el, [(a + b) / 2, LEG_H, 8], 'x', ang)
        out.append(el)
    return out

els = elements_for('idle')

# 戴在头上的变换：16 单位 = 世界里 1 格，模型 y=0 落在脚底（推导见 appearance/README.md）
PLAYER_SCALE, HEAD_ITEM_SCALE = 0.9375, 0.625
S = round(1 / (PLAYER_SCALE * HEAD_ITEM_SCALE), 4)             # ≈ 1.7067
TY = round(((-(1.501 + 0.25)) / HEAD_ITEM_SCALE + 0.5 * S) * 16, 2)  # ≈ -31.17
base = {
    'credit': 'Clawd crab, proportions scaled from Anthropic Claude Code official clawd.svg',
    'textures': {'body': 'clawd:item/crab_body', 'face': 'clawd:item/face_normal', 'particle': 'clawd:item/crab_body'},
    'elements': els,
    'display': {
        'head': {'rotation': [0, 0, 0], 'translation': [0, TY, 0], 'scale': [S, S, S]},
        'gui': {'rotation': [25, 145, 0], 'translation': [0, 0, 0], 'scale': [0.6, 0.6, 0.6]},
        'ground': {'translation': [0, 2, 0], 'scale': [0.4, 0.4, 0.4]},
        'fixed': {'rotation': [0, 180, 0], 'scale': [0.7, 0.7, 0.7]},
        'thirdperson_righthand': {'rotation': [75, 45, 0], 'translation': [0, 2.5, 0], 'scale': [0.375, 0.375, 0.375]},
        'firstperson_righthand': {'rotation': [0, 45, 0], 'scale': [0.4, 0.4, 0.4]}
    }
}

def w(rel, data):
    p = os.path.join(PACK, rel); os.makedirs(os.path.dirname(p), exist_ok=True)
    if isinstance(data, Image.Image): data.save(p)
    else: open(p, 'w', encoding='utf-8').write(json.dumps(data, indent=2, ensure_ascii=False) + '\n')

def model_doc(elements, face='clawd:item/face_normal'):
    doc = json.loads(json.dumps(base))  # deep copy display / credit
    doc['textures'] = {'body': 'clawd:item/crab_body', 'face': face, 'particle': 'clawd:item/crab_body'}
    doc['elements'] = elements
    return doc

w('assets/clawd/textures/item/crab_body.png', body_tex)
# idle 姿势作为 crab_base + crab_<表情>（旧名字兼容）
w('assets/clawd/models/item/crab_base.json', model_doc(elements_for('idle')))
for name in EXPR:
    w(f'assets/clawd/textures/item/face_{name}.png', face_texture(name))
    for pose in POSES:
        els_p = elements_for(pose)
        if pose == 'idle':
            model_name = f'crab_{name}'
        else:
            model_name = f'crab_{name}_{pose}'
            # 每种姿势一份完整模型（元素不同，不能只靠 parent 换贴图）
        w(f'assets/clawd/models/item/{model_name}.json', model_doc(els_p, f'clawd:item/face_{name}'))
        w(f'assets/clawd/items/{model_name}.json', {'model': {'type': 'minecraft:model', 'model': f'clawd:item/{model_name}'}})
w('assets/clawd/items/crab.json', {'model': {'type': 'minecraft:model', 'model': 'clawd:item/crab_normal'}})
json.dump(EXPR, open(os.path.join(ROOT, 'expressions.json'), 'w'))
json.dump({'expressions': EXPR, 'poses': POSES}, open(os.path.join(ROOT, 'poses.json'), 'w'), indent=1)
json.dump(SIZES, open(os.path.join(ROOT, 'crab_sizes.json'), 'w'), indent=1)

# ---------- 预览（简易软件渲染） ----------
CY = TOP / 2
def rotate_point(pt, origin, axis, angle_deg):
    # 与 Minecraft 物品模型一致：从轴的正方向往原点看，顺时针为正
    ax, ay, az = origin
    x, y, z = pt[0] - ax, pt[1] - ay, pt[2] - az
    a = math.radians(angle_deg)
    c, s = math.cos(a), math.sin(a)
    if axis == 'x':
        y, z = y * c + z * s, -y * s + z * c
    elif axis == 'y':
        x, z = x * c - z * s, x * s + z * c
    elif axis == 'z':
        x, y = x * c + y * s, -x * s + y * c
    return (x + ax, y + ay, z + az)

def render(expr, yaw_deg, pitch_deg, px, size, bg=(236, 236, 236, 255), pose='idle'):
    img = Image.new('RGBA', size, bg); d = ImageDraw.Draw(img)
    yaw, pitch = math.radians(yaw_deg), math.radians(pitch_deg)
    face = face_texture(expr)
    def proj(p):
        x, y, z = p[0] - 8, p[1] - CY, p[2] - 8
        x, z = x * math.cos(yaw) - z * math.sin(yaw), x * math.sin(yaw) + z * math.cos(yaw)
        y, z = y * math.cos(pitch) - z * math.sin(pitch), y * math.sin(pitch) + z * math.cos(pitch)
        return (size[0] / 2 + x * px, size[1] / 2 - y * px, z)
    polys = []
    def quad(pts3, color, bias=0.0, depth=None):
        pp = [proj(p) for p in pts3]
        z = depth if depth is not None else sum(p[2] for p in pp) / 4
        polys.append((z + bias, [(p[0], p[1]) for p in pp], color))
        return z
    LIGHT = {'up': 1.0, 'north': 0.95, 'south': 0.72, 'east': 0.82, 'west': 0.82, 'down': 0.6}
    COL = {'o': ORANGE, 's': SHADE, 'd': DARK}
    def key(uv): return [k for k, v in UV.items() if v == uv][0]
    use_els = elements_for(pose)
    for e in use_els:
        (x1, y1, z1), (x2, y2, z2) = e['from'], e['to']
        rot = e.get('rotation')
        def rp(pt):
            if not rot: return pt
            return rotate_point(pt, rot['origin'], rot['axis'], rot['angle'])
        fs = {'north': [rp(p) for p in [(x1, y1, z1), (x2, y1, z1), (x2, y2, z1), (x1, y2, z1)]],
              'south': [rp(p) for p in [(x1, y1, z2), (x2, y1, z2), (x2, y2, z2), (x1, y2, z2)]],
              'west': [rp(p) for p in [(x1, y1, z1), (x1, y1, z2), (x1, y2, z2), (x1, y2, z1)]],
              'east': [rp(p) for p in [(x2, y1, z1), (x2, y1, z2), (x2, y2, z2), (x2, y2, z1)]],
              'up': [rp(p) for p in [(x1, y2, z1), (x2, y2, z1), (x2, y2, z2), (x1, y2, z2)]],
              'down': [rp(p) for p in [(x1, y1, z1), (x2, y1, z1), (x2, y1, z2), (x1, y1, z2)]]}
        for f, p4 in fs.items():
            fc = e['faces'][f]
            if fc['texture'] == '#face':
                lf = LIGHT[f]
                fz = quad(p4, tuple(int(v * lf) for v in ORANGE[:3]) + (255,))
                # 只把和底色不同的贴图像素画上去（眼睛、嘴）
                for ty in range(FACE_H_PX):
                    for tx in range(TEX):
                        c = face.getpixel((tx, ty))
                        if c == ORANGE: continue
                        c = tuple(int(v * lf) for v in c[:3]) + (255,)
                        xa, xb = x1 + tx / PX, x1 + (tx + 1) / PX
                        ya, yb = y2 - ty / PX, y2 - (ty + 1) / PX
                        quad([rp((xa, ya, z1)), rp((xb, ya, z1)), rp((xb, yb, z1)), rp((xa, yb, z1))], c, -0.001, depth=fz)
                continue
            c = COL[key(fc['uv'])]; c = tuple(int(v * LIGHT[f]) for v in c[:3]) + (255,)
            quad(p4, c)
    for _, p2, c in sorted(polys, key=lambda t: -t[0]):
        d.polygon(p2, fill=c)
    return img

def official_sprite(px_per_svg, size, bg=(236, 236, 236, 255)):
    """直接按官方 SVG 的矩形画出来（同样的身体宽度，方便并排对比）"""
    img = Image.new('RGBA', size, bg); d = ImageDraw.Draw(img)
    ref = os.environ.get('CLAWD_REF_SVG', '')
    if not ref or not os.path.exists(ref):
        return img  # 没有官方参考图就留空白（尺寸常量已经量好）
    svg = open(ref, encoding='utf-8').read()
    path = re.search(r'd="([^"]+)"', svg).group(1)
    rects = re.findall(r'M([\d.]+) ([\d.]+)V([\d.]+)H([\d.]+)V([\d.]+)H([\d.]+)Z', path)
    W = 47 * px_per_svg; ox = (size[0] - W) / 2; oy = (size[1] - 38 * px_per_svg) / 2
    for x, y, y2, x2, _, _ in rects:
        x, y, y2, x2 = map(float, (x, y, y2, x2))
        d.rectangle([ox + min(x, x2) * px_per_svg, oy + min(y, y2) * px_per_svg, ox + max(x, x2) * px_per_svg, oy + max(y, y2) * px_per_svg], fill=ORANGE)
    return img

if __name__ == '__main__':
    try:
        from PIL import ImageFont
        font = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', 22)
    except Exception:
        font = None
    PXU = 20  # 预览里 1 模型单位 = 20 像素
    # 方块预览：官方原图（同样身体宽） / 正面 / 斜 45 度 / 侧面；细框 = 一个方块（16x16）
    sheet = Image.new('RGBA', (1800, 470), (255, 255, 255, 255)); sd0 = ImageDraw.Draw(sheet)
    sheet.paste(official_sprite(PXU * K, (440, 420)), (0, 0))
    front = render('normal', 0, 0, PXU, (440, 420)); fd = ImageDraw.Draw(front)
    ground = 210 + CY * PXU
    fd.rectangle([220 - 160, ground - 320, 220 + 160, ground], outline=(120, 120, 120, 255), width=1)
    sheet.paste(front, (450, 0))
    sheet.paste(render('normal', 35, -25, 15, (440, 420)), (900, 0))
    side = render('normal', 90, 0, PXU, (440, 420)); sdd = ImageDraw.Draw(side)
    sdd.rectangle([220 - 160, ground - 320, 220 + 160, ground], outline=(120, 120, 120, 255), width=1)
    sheet.paste(side, (1350, 0))
    for x, t in [(10, '官方 clawd.svg（同样身体宽）'), (460, '我们的模型 正面（细框=1格）'), (910, '斜 45 度'), (1360, '侧面（细框=1格）')]:
        sd0.text((x, 428), t, fill=(30, 30, 30, 255), font=font)
    sheet.save(os.path.join(ROOT, 'crab_preview.png'))
    # 表情网格
    names = EXPR
    cw, ch, cols = 300, 300, 6
    rows = (len(names) + cols - 1) // cols
    grid = Image.new('RGBA', (cw * cols, ch * rows), (255, 255, 255, 255)); gd = ImageDraw.Draw(grid)
    HEART = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...']
    for i, n in enumerate(names):
        cell = render(n, 18, -10, 10, (cw, ch - 40)); cd = ImageDraw.Draw(cell)
        def sprite(rows_, ox, oy, col, k=3):
            for yy, row in enumerate(rows_):
                for xx, ch_ in enumerate(row):
                    if ch_ == 'X': cd.rectangle([ox + xx * k, oy + yy * k, ox + xx * k + k - 1, oy + yy * k + k - 1], fill=col)
        # 粒子示意（游戏里用 /particle 命令冒出来）：开心/吃完 → 爱心，死掉 → 白气，生气 → 怒气
        if n in ('happy', 'eating_chew'):
            for (ox, oy) in [(105, 6), (170, 0), (210, 18)]: sprite(HEART, ox, oy, (230, 40, 60, 255))
        if n == 'dead':
            for (ox, oy, r_) in [(100, 20, 14), (130, 6, 18), (175, 14, 15), (205, 28, 11)]:
                cd.ellipse([ox - r_, oy - r_ // 2 + 10, ox + r_, oy + r_ // 2 + 10], fill=(250, 250, 250, 255), outline=(200, 200, 200, 255))
        if n == 'angry':
            sprite(['X.X', '.X.', 'X.X'], 205, 8, (120, 30, 30, 255), 5)
        grid.paste(cell, ((i % cols) * cw, (i // cols) * ch))
        gd.text(((i % cols) * cw + 12, (i // cols) * ch + ch - 36), f'{n}  {LABEL[n]}', fill=(30, 30, 30, 255), font=font)
    grid.save(os.path.join(ROOT, 'expressions_preview.png'))
    # 走路 / 挖掘姿势预览
    def strip(poses, title, labels, outfile, w=280, h=320):
        img = Image.new('RGBA', (w * len(poses), h), (255, 255, 255, 255)); dd = ImageDraw.Draw(img)
        for i, (pose, lab) in enumerate(zip(poses, labels)):
            cell = render('normal', 25, -12, 11, (w, h - 36), pose=pose)
            img.paste(cell, (i * w, 0))
            dd.text((i * w + 10, h - 28), lab, fill=(30, 30, 30, 255), font=font)
        img.save(outfile)
        return outfile
    walk_path = os.path.join(ROOT, 'walk_preview.png')
    dig_path = os.path.join(ROOT, 'dig_preview.png')
    strip(['idle', 'walk0', 'walk1', 'walk2', 'walk3'], 'walk',
          ['站着', '走 1 抬左', '走 2', '走 3 抬右', '走 4'], walk_path)
    strip(['idle', 'hold', 'dig0', 'dig1', 'look'], 'dig',
          ['站着', '拿着东西', '挥钳 1', '挥钳 2', '抬头看你'], dig_path)
    print('head scale', S, 'translation y', TY)
    print(json.dumps(SIZES, ensure_ascii=False))
    print('eyes px', EYES, 'face px h', FACE_H_PX)
    print('poses', POSES)
    print('wrote', walk_path, dig_path)
