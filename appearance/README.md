# 外观：Clawd 小螃蟹

形象依据：Anthropic 官方 Claude Code VS Code 扩展里的 `clawd.svg`（11×4 像素网格，主体色 #D97757），
眼睛按官方 `ClawdWithGradCap.png` 做成**实心黑色 #141413**。预览图：`crab_preview.png`（正面 + 斜视）、`expressions_preview.png`（全部表情）。

## 两种外观
| 模式 | 你看到的 | 需要 |
|---|---|---|
| `crab`（默认） | 3D 方块螃蟹，比例照官方 clawd.svg 等比放大：总高照官方 15.42 单位（0.96 格），按用户要求腿加长到 6、身体 16×9.42×16（1 格宽 × 1 格深）；有名字牌、11 种表情帧和粒子；走路 4 帧迈腿、挖掘/拿东西会挥钳子、对视时微微抬头 | 开局域网时打开「允许作弊」 + 装资源包 |
| `skin`（兜底） | 橙色人形皮肤，黑眼睛 | 只要装资源包 |

- 原理（crab）：Clawd 进服/复活时自己执行 `/effect give @s invisibility infinite` 隐身，再 `/item replace entity @s armor.head with paper[item_model="clawd:crab_normal"]` 把螃蟹模型戴头上。头饰带消失诅咒，死了不会掉。
- 比例怎么来的：官方 clawd.svg 身体宽（不含钳子）37.50 → 16 单位，系数 k = 0.4267，其余全部乘 k：
  官方身体高 27.14→11.58、腿高 9.00→3.84，总高 15.42。用户要「身高不变、腿长一点」：腿改 6，身体 9.42，
  身体里的竖直位置按 9.42/11.58 = 0.813 挪：钳子往外 1.77、高 3.17、在身体顶下 3.12~6.30；
  眼睛大小不变 1.83×1.95（左眼离左边 1.77、右眼离左边 12.40，眼顶离身体顶 3.12）、腿宽 1.83（x = 0 / 3.54 / 10.63 / 14.17）。
  前后深度官方图里没有，取 16（和宽一样）；钳子深 6、腿深 8 是我们定的。数字也存在 `crab_sizes.json`。
  脸部贴图 64×64（4 像素 = 1 单位，脸用上面 64×38），眼睛 7×8 像素。对比图：`crab_preview.png` 最左边是官方原图。
- 头上怎么放（来自 26.1.2 客户端渲染代码）：头部物品 = 玩家缩放 0.9375 × 头部缩放 0.625，所以 head 显示变换用 scale 1.7067（=1/(0.9375×0.625)）让 16 模型单位 = 1 格，translation y = -31.17 把模型底部挪到脚底。
- 表情：`models/item/crab_base.json` 是共用的身体，`crab_<表情>.json` 只换 `face` 贴图（`textures/item/face_<表情>.png`），`items/crab_<表情>.json` 是物品定义。表情有 normal / blink / hurt / happy / dead / sleepy / surprised / angry / crying（委屈：小黑眼下面蓝色粗像素泪痕）/ eating / eating_chew（吃东西两帧，嘴一张一合），由 `appearance/expressions.js` 根据游戏事件切换表情，同时按走路/挖掘切换身体姿势（`crab_<表情>_<姿势>`）。预览：`expressions_preview.png`、`walk_preview.png`、`dig_preview.png`。
- `items/crab.json` 仍然指向 normal，旧版本代码也能用。
- 模型挂在头上会跟着抬头低头转，所以螃蟹模式下 Clawd 只左右转头，不低头（挖矿打怪照常，服务器只检查距离）。
- 原理（skin）：离线玩家没有皮肤时按 UUID 分配默认皮肤，`Clawd` 固定分到 `wide/kai`，资源包把它换成螃蟹配色。改了 BOT_NAME 用 `node appearance/which-skin.js 新名字` 看要换哪张。
- 没有作弊权限时会自动退回 skin，并在聊天里告诉你。游戏里也可以说「变成螃蟹」「变回人形」切换。
- 已知：手里拿的剑会浮在螃蟹旁边（隐身只藏身体）；名字牌还在原来高度。

## 重新生成
```
python3 appearance/tools/make_crab_model.py   # 螃蟹模型 + 预览
python3 appearance/tools/make_skin.py         # 人形皮肤
```
