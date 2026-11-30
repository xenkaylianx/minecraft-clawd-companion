<div align="center">

# 🦀 Clawd —— Minecraft Java 版 AI 陪玩小螃蟹

**一只会进你的世界、跟着你、帮你打怪砍树、会发颜文字的像素小螃蟹 (｀・ω・´)**

![Minecraft](https://img.shields.io/badge/Minecraft%20Java-26.1%20%2F%2026.1.2-62B47A)
![Protocol](https://img.shields.io/badge/protocol-775-blue)
![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A520-339933?logo=nodedotjs&logoColor=white)
![mineflayer](https://img.shields.io/badge/mineflayer-4.39.0-orange)
![License](https://img.shields.io/badge/code%20license-MIT-lightgrey)
![Fan project](https://img.shields.io/badge/%E9%9D%9E%E5%AE%98%E6%96%B9-%E7%B2%89%E4%B8%9D%E4%BD%9C%E5%93%81-D97757)

![Clawd 小螃蟹模型](appearance/crab_preview.png)

</div>

> ⚠️ 这是**非官方的粉丝开源项目**，仅供个人学习和娱乐。与 Anthropic、Mojang、Microsoft 均无关联，也未获得它们的认可。详见文末 [免责声明](#-免责声明)。

## 目录

- [✨ 亮点](#-亮点)
- [🎮 支持的版本与兼容性](#-支持的版本与兼容性)
- [📦 需要准备的环境](#-需要准备的环境)
- [🚀 快速开始](#-快速开始)
- [🕹️ 游戏里怎么玩](#️-游戏里怎么玩)
- [⚙️ 配置说明](#️-配置说明-env)
- [❓ 常见问题](#-常见问题)
- [📁 项目结构](#-项目结构)
- [📜 许可证](#-许可证)
- [⚠️ 免责声明](#-免责声明)

---

## ✨ 亮点

| | |
|---|---|
| 🥰 **可爱性格** | 软萌黏人、有点小傲娇，口头禅「咔嚓咔嚓」，聊天会带游戏里能正常显示的颜文字 `(≧▽≦)` `ヽ(✿ﾟ▽ﾟ)ノ` `(V)(;,,;)(V)` |
| 🦀 **3D 螃蟹模型** | 照官方像素形象等比例做成方块小螃蟹（1 格宽、1 格深、约 0.96 格高），走路会迈腿，挖方块/拿东西会挥钳子，对视时会抬头 |
| 😆 **11 种表情 + 粒子** | 平常、眨眼、受伤 `> <`、开心 `^ ^`、晕倒 `x x`、困、吃惊 `O O`、生气、委屈流泪、吃东西（两帧）；开心冒爱心、死掉冒白气、生气冒怒气 |
| 🐾 **默认跟随 + 好奇心** | 不用下命令就跟着你（隔大约 4 格，不挡路）；你停下看它会抬头看你，闲着会去附近转转，但不会跑远 |
| ⚔️ **自动战斗** | 怪物靠近会自己打，你开打它会来帮忙，血量低或被围攻会先跑回你身边 |
| 🌳 **点一下就干活** | 轻点原木 → 去砍这棵树；它正忙时轻点草地/泥土/岩石 → 打断，回来跟着你 |
| 🗺️ **小螃蟹地图** | 进世界后自动给你一张「小螃蟹地图」，能看到你和它的位置，不怕跟丢 |
| 🤕 **可以被打** | 你能像打生物一样打它，它会疼、会委屈，但**不会还手** |
| 🧠 **可选大模型** | 接 DeepSeek / 通义千问 / Kimi / xAI 等 OpenAI 兼容接口就能自由聊天；**不填 key 也能玩**（关键词模式） |
| 🔁 **省心** | 饿了自己吃、死了自己复活回来找你、掉线自动重连 |

<details>
<summary>📸 表情和动作预览（点开）</summary>

**全部表情**

![表情预览](appearance/expressions_preview.png)

**走路**

![走路预览](appearance/walk_preview.png)

**挖掘 / 拿东西 / 抬头**

![挖掘预览](appearance/dig_preview.png)

> 以上为模型渲染预览图，实际游戏里的光照会略有不同。

</details>

---

## 🎮 支持的版本与兼容性

| 项目 | 说明 |
|---|---|
| 游戏版本 | **Minecraft Java 版 26.1 / 26.1.1 / 26.1.2**（推荐 26.1.2） |
| 网络协议 | 775（使用 [mineflayer](https://github.com/PrismarineJS/mineflayer) 4.39.0，已锁定版本） |
| 资源包 | `pack_format` 84（26.1.x） |
| 连接方式 | ✅ 单人世界「对局域网开放」（**离线账号**） ✅ 本地 / 自建 `online-mode=false` 服务器 |
| 不支持 | ❌ 基岩版 / 手机版 ❌ 其它 Java 版本（例如 1.21.x） ❌ 正版验证的服务器 |
| 系统 | Windows（提供 `start.bat`），macOS / Linux 用 `npm start` |

### 为什么一定要离线账号？

Clawd 是用**离线模式**登录的机器人（它没有正版账号）。

- 如果你用**微软正版账号**进单人世界再「对局域网开放」，游戏会对每个进来的玩家做正版验证，Clawd 验证不过，就会被踢出并提示 `unverified_username`（无法验证用户名）。
- 解决办法（二选一）：
  1. **推荐：** 在启动器（[HMCL](https://hmcl.huangyuhui.net/) / [PCL](https://github.com/Hex-Dragon/PCL2) 等）里新建一个**离线账号**，用它进世界再开局域网。
  2. 开一个 `online-mode=false` 的**本地服务器**，你和 Clawd 都连它（见 [常见问题](#-常见问题)）。

> 只在你自己的世界或明确允许机器人的服务器上使用。

---

## 📦 需要准备的环境

| 需要什么 | 版本 / 说明 | 下载 |
|---|---|---|
| **Node.js** | ≥ 20（推荐 LTS） | <https://nodejs.org/zh-cn> |
| **Minecraft Java 版** | 26.1.2 | 通过启动器下载 |
| **启动器** | 支持离线账号的启动器，例如 HMCL、PCL | [HMCL](https://hmcl.huangyuhui.net/) · [PCL](https://github.com/Hex-Dragon/PCL2) |
| 大模型 API key（可选） | 任意 OpenAI 兼容接口，需要支持工具调用（function calling） | [DeepSeek](https://platform.deepseek.com) · [通义千问 百炼](https://bailian.console.aliyun.com) · [Kimi](https://platform.moonshot.cn) · [xAI](https://console.x.ai) |
| Java 25（可选） | 只有自己开本地服务器时才需要 | HMCL 一般会自带 |

**国内网络小贴士：** `npm install` 很慢的话，先换成国内镜像：

```bash
npm config set registry https://registry.npmmirror.com
```

（`start.bat` 第一次安装依赖时已经自动使用这个镜像。）

---

## 🚀 快速开始

### 1. 下载项目

```bash
git clone https://github.com/xenkaylianx/minecraft-clawd-companion.git
cd minecraft-clawd-companion
```

或者在 GitHub 页面点 **Code → Download ZIP**，解压到一个**路径里没有中文和空格**的地方，例如 `D:\clawd-companion`。

### 2. 安装依赖

```bash
npm install
```

> Windows 用户也可以跳过这一步，第一次双击 `start.bat` 会自动安装。

### 3. 准备配置文件 `.env`

```bash
# Windows（或者直接让 start.bat 自动生成）
copy .env.example .env
# macOS / Linux
cp .env.example .env
```

用记事本打开 `.env`，建议改这几项：

- `OWNER=` 填你的游戏名（区分大小写），Clawd 就只听你的话
- `LLM_API_KEY=` 填大模型 key（不填 = 关键词模式）

### 4. 安装螃蟹资源包

1. 把项目里的 `appearance/resourcepack` 文件夹**整个复制**到游戏的资源包文件夹，可以改名为 `Clawd螃蟹`：
   - 一般是 `.minecraft/resourcepacks/`
   - 如果启动器开了「版本隔离」，则是 `.minecraft/versions/26.1.2/resourcepacks/`
   - 在 HMCL 里可以通过 **版本设置 → 浏览 → 资源包文件夹** 直接打开
2. 进游戏：**选项 → 资源包**，把「Clawd螃蟹」移到右边「已选」，点完成。

### 5. 开局域网世界

1. 用**离线账号**启动 26.1.2，进入你的单人世界。
2. 按 `Esc` → **对局域网开放** → 把 **「允许命令 / 允许作弊」打开**（螃蟹外观需要）→ **创建局域网世界**。
3. 聊天框会提示 **「本地游戏已在端口 xxxxx 上开启」**，记下这个端口号。

### 6. 启动 Clawd

- **Windows：** 双击 `start.bat`，按提示输入刚才的端口号，回车。
- **macOS / Linux：** 把端口写进 `.env` 的 `MC_PORT=`，然后运行：

  ```bash
  npm start
  ```

看到 `✅ 已进入世界！` 就成功了，Clawd 会在聊天框跟你打招呼 ヽ(✿ﾟ▽ﾟ)ノ

> 想先检查配置：运行 `npm run check`，会测试能不能连上游戏、大模型 key 能不能用。
>
> 每次重新「对局域网开放」端口都会变，要用最新的端口号。

---

## 🕹️ 游戏里怎么玩

### 怎么聊天

按键盘上的 **`T`** 打开聊天栏，打字后回车。

- 正在用中文输入法时，先切到英文再按 `T`。
- 按了 `T` 什么都没出现？可能是聊天被隐藏了：`Esc` → **选项 → 聊天设置** → 把「聊天」改成 **「显示」**。

### 不用说话也会做的事

| 行为 | 说明 |
|---|---|
| 默认跟随 | 进世界就跟着你（填了 `OWNER` 就跟你，否则跟最近的玩家），默认隔约 4 格 |
| 对视 & 闲逛 | 你停下来看它，它会转身抬头看你；闲着时会在附近（约 10 格内）转转再回来 |
| 自动战斗 | 敌对生物靠近会自己上去打（近战）；你打某只怪时它会一起打 |
| 打不过就撤 | 血量低于 `RETREAT_HEALTH`（默认 3 颗心）或被围攻时先跑回你身边 |
| 自己吃饭 / 复活 / 重连 | 饿了吃背包里的食物，死了复活回来找你，掉线每隔几秒重连 |

### 轻点方块（不用挖掉，轻轻点一下就行）

| 你轻点 | Clawd 会 |
|---|---|
| 🌳 **原木 / 去皮原木 / 菌柄** | 去砍这棵树（连着的原木），砍完回来跟着你 |
| 🌱 **草地、泥土、普通岩石**（草方块、泥土、灰化土、耕地、土径、苔藓、石头、圆石、花岗岩、安山岩、闪长岩、深板岩、凝灰岩等） | **打断**它正在做的事（砍树、打架、闲逛…），回来跟着你；不会去挖这些方块 |
| 矿石、沙子、木板、石砖等其它方块 | 不做反应（不会开始挖） |
| 箱子、床、熔炉、传送门等功能方块 | 永远不碰，不会拆你的房子 |
| 👊 怪物 | 当作你在打它，Clawd 一起上 |

> 只有砍树能用「点一下」开始。想挖别的东西，请在聊天里说，例如「挖石头」。

### 聊天指令（关键词模式也能用）

| 你说 | Clawd 做 |
|---|---|
| 跟我来 / 跟着我 | 继续跟着你（停过之后用这个恢复） |
| 停 / 别动 / 留下 | 停在原地（正在挖或正在打也会停下） |
| 过来 | 走到你身边 |
| 保护我 | 守护模式：主动打 12 格内的敌对生物 |
| 打怪 / 打僵尸 | 去打最近的怪 / 指定的怪 |
| 挖石头 / 挖10个铁矿 / 砍树 | 去附近 48 格内挖（中文名对照表在 `src/names.js`） |
| 把泥土给我 | 走到你身边把东西扔给你 |
| 看我 | 转头看你 |
| 状态 | 报告血量、饱食度、背包 |
| 变成螃蟹 / 变回人形 | 切换外观（螃蟹需要作弊权限） |
| 笑一个 / 比心 / 吃惊脸 / 委屈脸 / 眨眨眼 / 啊呜 | 做表情，几秒后变回来 |
| 真棒 / 好可爱 / 谢谢 | 开心 `^ ^` + 冒爱心 |
| 笨 / 讨厌 / 坏蟹 | 委屈流泪 (｡•︿•｡) |

接了大模型后可以随便聊，例如「Clawd 我饿了你包里有吃的吗」「帮我弄点木头来盖房子」。短指令（如「停」「跟我来」）会直接执行，不花大模型的钱。

### 小螃蟹地图

Clawd 进世界后会给你一张「小螃蟹地图」（副手空着就放副手，否则放进背包）。拿在手上或副手就能看到你和它的位置。已经有这张地图就不会重复发。

### 打 Clawd

可以像打生物一样打它：会痛、后退、换受伤脸，连续挨打会委屈流泪，但**绝不还手**。

> 外观只有约 1 格高，但它实际上是一个玩家，受击箱仍然是原版玩家的大约 1.8 格高、0.6 格宽，所以瞄准稍高一点也能打中。

---

## ⚙️ 配置说明 (`.env`)

完整说明见 [`.env.example`](.env.example)，常用项：

| 配置 | 默认值 | 说明 |
|---|---|---|
| `MC_HOST` | `127.0.0.1` | 游戏所在电脑的地址（同一台电脑填 `127.0.0.1`） |
| `MC_PORT` | `25565` | 局域网端口（`start.bat` 启动时也可以直接输入） |
| `MC_VERSION` | `26.1` | 26.1.x 都填 `26.1`；不行可以填 `auto` |
| `BOT_NAME` | `Clawd` | 机器人在游戏里的名字 |
| `OWNER` | 空 | 你的游戏名。填了只听你的；不填听所有人 |
| `REPLY_MODE` | `all` | `all` 每句都回；`mention` 只有提到 Clawd/小螃蟹才回 |
| `LLM_ENABLED` | `true` | 是否启用大模型 |
| `LLM_BASE_URL` | `https://api.deepseek.com` | OpenAI 兼容接口地址 |
| `LLM_API_KEY` | 空 | 大模型 key，不填 = 关键词模式 |
| `LLM_MODEL` | `deepseek-chat` | 模型名，需支持工具调用 |
| `LLM_MIN_INTERVAL_MS` / `LLM_MAX_PER_MINUTE` | `2500` / `12` | 调用限速，省钱防刷屏 |
| `LLM_MEMORY_TURNS` | `8` | 记住最近几轮对话 |
| `APPEARANCE` | `crab` | `crab` 螃蟹（需作弊 + 资源包）；`skin` 橙色人形皮肤 |
| `FOLLOW_DISTANCE` | `4` | 跟随时和你保持的距离（格） |
| `WANDER_LEASH` | `10` | 闲逛时离你的最远距离 |
| `GUARD_RADIUS` | `12` | 守护模式的范围 |
| `RETREAT_HEALTH` | `6` | 血量低于这个值就撤退（6 = 3 颗心） |
| `AUTO_EAT` / `EAT_BELOW` | `true` / `14` | 自动吃东西 / 饱食度阈值 |
| `ALLOW_DIG_WHILE_FOLLOWING` | `false` | 跟随时是否允许挖路（可能挖坏房子） |
| `EXPRESSION_BLINK` | `true` | 闲着自动眨眼 |
| `EXPRESSION_PARTICLES` | `true` | 表情粒子（爱心、白气等） |
| `SLEEPY_HEALTH` | `6` | 血量 ≤ 这个值时显示困倦脸 |
| `QUIET_COMMANDS` | `true` | 螃蟹模式下关闭命令反馈，避免聊天框刷屏 |

<details>
<summary>其它大模型的写法</summary>

```ini
# 通义千问（阿里云百炼）
LLM_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
LLM_MODEL=qwen-plus

# Kimi（月之暗面）
LLM_BASE_URL=https://api.moonshot.cn/v1
LLM_MODEL=kimi-latest

# xAI（国内一般需要代理）
LLM_BASE_URL=https://api.x.ai/v1
LLM_MODEL=grok-3-mini
```

模型名以各平台控制台为准。

</details>

### Clawd 的性格

想改性格改 `src/persona.js`，想增删颜文字改 `src/kaomoji.js`。
颜文字都检查过在 Minecraft 默认字体里能显示；**emoji（🦀😀）在游戏里会变成方块**，Clawd 发消息前会自动去掉。

---

## ❓ 常见问题

<details>
<summary><b>被踢出，提示 <code>unverified_username</code> / 无法验证用户名</b></summary>

你是用微软正版账号开的局域网，正版局域网会验证每个玩家，离线机器人进不去。

- **办法 A（推荐）：** 在启动器里新建一个**离线账号**，用它进世界再开局域网。
- **办法 B：** 开本地服务器：
  1. 下载 26.1.2 服务端（链接见 `server/start-server.bat`），改名为 `server.jar` 放进 `server/` 文件夹。
  2. 双击 `server/start-server.bat`（需要 Java 25；第一次运行后把 `eula.txt` 里的 `eula=false` 改成 `eula=true` 再运行一次）。
  3. 游戏里 多人游戏 → 添加服务器 → 地址 `127.0.0.1`；`.env` 里 `MC_PORT=25565`。
  4. 想要螃蟹外观，在服务器控制台输入 `op Clawd`。

</details>

<details>
<summary><b>连不上 / <code>ECONNREFUSED</code></b></summary>

- 端口填错了：每次「对局域网开放」端口都会变。
- `MC_HOST` 应该是 `127.0.0.1`（同一台电脑）。
- 世界退回主菜单后局域网就关了，要重新开。
- 运行 `npm run check` 看具体原因。

</details>

<details>
<summary><b>看不到螃蟹，只有一个人形 / 什么都看不到</b></summary>

- **螃蟹模式需要作弊权限：** 开局域网时要打开「允许命令/允许作弊」。没开时 Clawd 会自动变成橙色人形，并在聊天里提示。
- **资源包没生效：** 确认「Clawd螃蟹」已移到「已选」一侧；文件夹里应直接能看到 `pack.mcmeta`（不要多套一层文件夹）。
- 更新过资源包后，在游戏里按 **`F3 + T`** 重新加载资源。
- 启动器开了版本隔离的话，资源包要放在 `versions/26.1.2/resourcepacks/`。

</details>

<details>
<summary><b>按 T 没有聊天框</b></summary>

`Esc` → 选项 → 聊天设置 → 「聊天」改为「显示」。也可以在 选项 → 控制 里查看「打开聊天」绑定的按键。

</details>

<details>
<summary><b>聊天框里刷屏 [Clawd: 替换了…] / 我自己的命令没反馈了</b></summary>

螃蟹换表情靠命令完成，为了不刷屏，螃蟹模式会把 `send_command_feedback` 关掉（变回人形时自动恢复）。
不想这样就在 `.env` 写 `QUIET_COMMANDS=false`；手动恢复：`/gamerule send_command_feedback true`。

</details>

<details>
<summary><b>版本不对 / 连上就断</b></summary>

`.env` 里 `MC_VERSION=26.1`（26.1.2 也填这个），还不行改成 `auto`。本项目只支持 26.1.x。

</details>

<details>
<summary><b>duplicate_login / 名字冲突</b></summary>

已经有一个 Clawd 在里面了（可能之前的窗口没关）。关掉多余窗口，或在 `.env` 改 `BOT_NAME`。

</details>

<details>
<summary><b>Clawd 不说话 / 不理我</b></summary>

- 运行 `npm run check` 检查大模型：常见是 key 填错、余额不足、`LLM_MODEL` 和平台对不上。没 key 时只听关键词。
- 填了 `OWNER` 的话，名字必须和游戏名**完全一致**（区分大小写）。

</details>

<details>
<summary><b>为什么打它要瞄高一点？</b></summary>

它在游戏里本质是一个隐身的玩家，头上戴着螃蟹模型。原版无法只改受击箱而不缩小外观，所以受击箱仍是玩家大小（约 1.8 格高）。

</details>

<details>
<summary><b><code>npm install</code> 很慢或失败</b></summary>

`npm config set registry https://registry.npmmirror.com` 后重试。需要 Node.js ≥ 20。

</details>

---

## 📁 项目结构

```
clawd-companion/
├─ start.bat              Windows 双击启动（自动生成 .env、安装依赖、输入端口）
├─ .env.example           配置模板 → 复制成 .env
├─ package.json
├─ src/
│  ├─ index.js            入口：连接、聊天、重连
│  ├─ behaviors.js        跟随 / 对视 / 闲逛 / 自动战斗 / 撤退 / 砍树 / 打断 / 给东西 / 吃饭
│  ├─ clickwork.js        轻点原木砍树、点草地/岩石打断
│  ├─ map.js              「小螃蟹地图」
│  ├─ commands.js         关键词指令（不用大模型）
│  ├─ llm.js              大模型对话 + 工具调用
│  ├─ persona.js          人设（想改性格改这里）
│  ├─ kaomoji.js          颜文字库
│  ├─ names.js            中文方块名 / 怪物名对照表
│  ├─ chat.js             聊天发送（截断、分行）
│  ├─ ratelimit.js        全局限速，防刷屏被踢
│  ├─ config.js           读取 .env
│  └─ check.js            自检：npm run check
├─ appearance/            🦀 外观
│  ├─ resourcepack/       资源包（复制到 .minecraft/resourcepacks）
│  ├─ index.js            隐身 + 戴螃蟹模型、作弊权限检测、人形兜底
│  ├─ expressions.js      表情 / 姿势切换
│  ├─ tools/              模型和皮肤生成脚本（Python + Pillow）
│  ├─ *_preview.png       预览图
│  └─ README.md           外观的技术细节
└─ server/                备用：本地服务器（局域网进不去时用）
```

---

## 📜 许可证

- **代码**：以 [MIT License](LICENSE) 开源。
- **Clawd 角色形象**（像素小螃蟹的外形、配色及由此制作的模型、贴图和皮肤）属于 **Anthropic** 的知识产权，**不在 MIT 许可范围内**。本项目仅以非商业的粉丝创作方式使用，请勿用于任何商业用途。
- Minecraft 是 Mojang Studios / Microsoft 的商标。

---

## ⚠️ 免责声明

1. 本项目是**非官方的粉丝开源项目**，仅供**个人学习和娱乐**使用。
2. 本项目与 **Anthropic**、**Mojang Studios**、**Microsoft** 均**没有任何关联**，也**未获得**它们的认可、赞助或授权。
3. 「Clawd」像素小螃蟹形象归 **Anthropic** 所有，本项目中的相关模型和贴图只是粉丝向的再创作，**禁止商业使用**。如权利方提出要求，将配合修改或移除。
4. 使用大模型功能时，API key 由你自己申请和保管，产生的**费用由你自己承担**。请不要把 `.env` 或 key 上传到网上。
5. 请遵守所在服务器的规则。**不要在禁止机器人 / 自动化脚本的公共服务器上使用**，由此导致的封号等后果由使用者自行承担。
6. 本软件按「原样」提供，不提供任何形式的担保。作者不对使用本项目造成的任何损失（包括但不限于存档损坏、方块被挖、账号问题）负责。建议使用前备份存档。
