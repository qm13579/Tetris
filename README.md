# 流彩方阵（微信小游戏 · PixiJS + Matter.js + Vite）

## 游戏简介

《流彩方阵》是一款竖屏休闲益智小游戏，把经典方块堆叠与限时拖放消除融合在同一个霓虹色块世界里。游戏提供两种玩法：常规模式中，方块不断从顶部落下，你需要移动、旋转并摆放它们，尽量拼出更多整行；挑战模式中，你要在倒计时结束前，把托盘里的不同形状拖进 8 × 8 棋盘，通过填满整行或整列来消除方块、赢得时间。

游戏采用深蓝霓虹与糖果色方块的视觉风格，所有界面、方块和图标都由代码程序化绘制，音效实时合成，不依赖任何外部图片、字体和音频资源，也不需要联网。最高分与音效开关会保存在本地，支持本机网页与微信小游戏两端运行。

**游戏特色**

- **经典 10 × 20 常规模式**：7 种经典方块（7-bag 随机），带幽灵落点、暂存、下一个预览、简化旋转踢墙、连击加分与等级加速。
- **限时 8 × 8 挑战模式**：每批 3 个不同形状，拖放即时预览落点，横竖填满都能消除，连续消除可累积连击并增加时间。
- **双端同源**：一份源码同时构建网页版和微信小游戏版，网页端支持键盘与触屏，微信端针对触摸操作和小游戏环境做了专门适配。
- **零外部素材**：无图片、字体、音频文件请求，安装包体积小，离线也能玩。

项目同时支持两条运行链路：

- **本机网页调试**：Vite 开发服务器 / 静态构建，浏览器里直接玩（手机竖屏页面，桌面浏览器以竖屏画幅居中显示）。
- **微信小游戏**：`npm run build:weapp` 生成单文件 `dist/weapp/game.js`（IIFE）、`game.json` 与工程配置，用微信开发者工具导入即可调试。

---

## 玩法速览

### 常规模式怎么玩

1. 方块从棋盘顶部落下，用方向键或滑动手势移动、旋转，把它摆到合适的位置。
2. 把一整行填满即可消除该行并获得分数；一次消除的行数越多、连击越高，得分越多。
3. 每消除 10 行升 1 级，方块下落速度会逐渐加快；通过暂存可以把当前方块留到后面使用。
4. 当新方块在出生点被挡住、没有空间继续放置时，本局结束并显示结算面板与最高分。

### 挑战模式怎么玩

1. 每批有 3 个不同形状，用手指或鼠标把它们从底部托盘拖到 8 × 8 棋盘的合法位置。
2. 拖动时棋盘会显示绿色或红色的落点幽灵，绿色代表可以放置，红色代表放不下。
3. 某一行或某一列被填满时会立即消除，并获得额外时间；横竖交叉消除和连续消除能拿到更高分数与更多加时。
4. 初始时间为 60 秒，时间按 0.6 倍速消耗，上限 99 秒；时间归零或剩余形状全都无处可放时本局结束。

> 完整规则、计分公式与键鼠 / 触屏操作对照见下方「一、玩法说明」。

---

## 一、玩法说明

### 1. 常规模式（经典闯关）

- 10 × 20 棋盘，7 种经典方块（7-bag 随机），带幽灵落点、暂存、下一个预览。
- 自然下落 + 锁定延迟；软降、硬降、旋转踢墙（简化 10 组踢墙）；连击与消行加分。
- 每消除 10 行升 1 级，下落速度随等级加快。
- 得分规则：单行 100 / 双行 300 / 三行 500 / 四行 800 × 等级；连击额外 `50 × (连击数 - 1) × 等级`；软降每格 +1，硬降每格 +2。
- 新方块在出生点被阻挡即游戏结束，弹出结算面板（本局得分、等级、消行、最高分，破纪录时显示「新纪录」）。

**操作**

| 动作 | 键盘 | 触屏手势 |
| --- | --- | --- |
| 左移 / 右移 | `←` / `→`（可长按连发） | 在棋盘区域向左 / 向右滑动，每滑约一格移动一格 |
| 软降 | `↓`（可长按） | 在棋盘区域向下滑动，每滑约一格下落一格 |
| 硬降 | `空格` | 向上滑动，或短促地快速向下滑动 |
| 顺时针旋转 | `↑` / `X` | 在棋盘区域点按一下 |
| 逆时针旋转 | `Z` | —（键盘可用） |
| 暂存 | `C` / `Shift` | 点按左下角「暂存」卡片 |
| 暂停 / 继续 | `P` / `Esc` | 点按右上角暂停按钮 |

> 常规模式不再显示虚拟方向键，整个棋盘区域都可以直接滑动 / 点按操作；顶部标题栏只保留返回与暂停按钮。

### 2. 挑战模式（限时拖放消除）

- 8 × 8 棋盘，初始 **60 秒**，时间上限 99 秒；倒计时以 **0.6 倍速**消耗（现实 1 秒只减少 0.6 秒），节奏更宽松。
- 底部托盘每次给出 **3 个不同形状**的方块（三连块、四连块、五连块，包含 L / T / S / Z / I / 方块等变体）。
- 用手指（或鼠标）从托盘拖起形状，棋盘上会实时显示落点幽灵：绿色可放、红色不可放；松手放置，若位置非法则弹回托盘。
- 放下的瞬间，若某一行或某一列被填满，该行 / 列会立即消除（行与列可同时消除，交叉格只算一次），并获得加时；横竖消除的交叉是重要得分手段。
- 三个形状全部放完后自动补充新的一批 3 个形状。
- 计分与加时：
  - 放置得分：每个方块格 +4。
  - 消除得分：`(100 × 消除线数 + 60 × (线数 - 1) × 多线加成) × 连击倍率`，连击倍率最高 `1 + 8 × 0.25`（连续多次放置都能消除时累积连击）。
  - 加时：`2.5 + 1.8 × 消除线数 + 0.4 × (连击 - 1)` 秒（连击加成最多 5 层），总时间不超过 99 秒；未消除时连击清零。
- 结束条件：时间归零，或托盘里所有形状在棋盘上都已无处可放。
- 时间进度条、分数、最高分、连击数实时显示；结算面板同样包含「再来一局」「返回主页」。

> 挑战模式以触摸拖放为主；桌面端也可以用鼠标拖拽。键盘 `P` / `Esc` 暂停，暂停面板内 `Enter` 继续。

### 3. 其它

- 主菜单可切换音效开关，并在两张模式卡片上显示各模式最高分与「新纪录」提示。
- 最高分与音效开关会持久化保存：
  - 网页端：`localStorage`，键名 `tetris:best_classic`、`tetris:best_challenge`、`tetris:sound`。
  - 微信端：`wx.setStorageSync / wx.getStorageSync`，使用相同键名，值为 JSON 字符串。
- 页面失焦、切到后台或锁屏时，进行中的常规模式会自动暂停。

---

## 二、运行与调试

### 环境要求

- Node.js 18+（开发使用 Node 26 验证）
- npm

安装依赖：

```bash
npm install
```

### 1. 本机网页调试

```bash
npm run dev
```

打开终端提示的地址（默认 `http://localhost:5173`）。用浏览器开发者工具切换到手机竖屏尺寸（例如 390 × 844）体验最佳；桌面宽屏下游戏会以 750 × 1624 的竖屏画幅居中显示，同样可以用键盘操作。

> 改成手机的实际局域网 IP 也可以在真机浏览器里打开调试，输入设备是触屏。

生产构建与本地预览：

```bash
npm run build:web     # 输出 dist/web
npm run preview       # 预览 dist/web（默认 http://localhost:4173）
```

### 2. 微信开发者工具调试

先构建微信小游戏产物：

```bash
npm run build:weapp   # 输出 dist/weapp/game.js、game.json、project.config.json
```

然后用**微信开发者工具**导入项目，二选一：

1. 导入**项目根目录**（推荐）：根目录 `project.config.json` 已设置 `"compileType": "game"` 与 `"miniprogramRoot": "dist/weapp/"`，会自动读取 `dist/weapp` 下的产物。
2. 或直接导入 `dist/weapp` 目录：构建脚本同样在 `dist/weapp` 内生成了一份 `project.config.json`。

说明：

- 当前 `appid` 已配置为正式小游戏 AppID `wx9c5c6c63f29e683e`，需要更换时同时修改 `project.config.json` 与 `vite.config.weapp.js` 中的 `appid`，再重新构建即可。
- 每次修改源码后需重新执行 `npm run build:weapp`（或 `npm run build` 同时构建 Web 与微信两端）。
- 微信端没有 DOM / BOM，PixiJS 与 Matter.js 的运行依赖由 `src/platform/weappAdapter.js` 在入口最前面安装的轻量适配层提供（见下文）。

### 3. 一次性构建两端

```bash
npm run build         # = build:web + build:weapp
```

### 4. 可用脚本

| 命令 | 作用 |
| --- | --- |
| `npm run dev` / `npm run dev:web` | 启动 Vite 开发服务器，本机网页调试 |
| `npm run build:web` | 构建网页版到 `dist/web` |
| `npm run build:weapp` | 构建微信小游戏到 `dist/weapp` |
| `npm run build` | 依次构建网页版与微信版 |
| `npm run preview` | 预览 `dist/web` 构建产物 |

---

## 三、技术实现

### 技术栈

- **PixiJS 7**：渲染引擎。只使用渲染能力，不使用其事件系统（输入层自行实现，方便同时适配 Web Pointer / 键盘与微信触摸事件）。
- **Matter.js 0.20**：刚体物理。用于消除时的碎屑层：每消除一格生成 2 个带初速度、角速度和重力的刚体碎屑（总数上限 140，超出时淘汰最旧的），用独立 `Engine` 在固定步长下推进并绘制成彩色方块，飞散、旋转并淡出。它不参与玩法判定，玩法是确定性的纯逻辑。
- **Vite 6**：开发服务器与双端构建。Web 端是普通多文件构建；微信端用 `vite.config.weapp.js` 的 lib 模式打成单文件 IIFE。
- **`@pixi/unsafe-eval`**：替换 PixiJS 7 默认用 `new Function` 生成 uniform 同步函数的逻辑，避免微信小游戏环境对动态代码生成的限制（`src/main.js` 第一行即引入）。
- **WebAudio 合成音效**：`src/audio/Sfx.js` 用振荡器与增益包络合成移动、旋转、锁定、硬降、消行、升级、游戏结束等音效，不加载任何音频文件。

### 双入口与平台抽象

```text
src/main.js   ──▶ App（Web 构建的入口，被 index.html 引用）
src/weapp.js  ──▶ import './platform/weappAdapter.js'（安装适配层）
                   import './main.js'（再启动游戏）
```

- `src/platform/index.js` 通过 Vite `define` 注入的编译期常量 `__WEAPP__` 选择 `createWebPlatform()` 或 `createWeappPlatform()`，打包时会被常量折叠掉另一分支。
- 平台层统一提供：画布、屏幕尺寸与 DPR、安全区/胶囊避让（`topInsetPx / bottomInsetPx`）、本地存储、尺寸变化监听（网页 `resize` / 微信 `wx.onWindowResize`）、音频上下文（`AudioContext` / `wx.createWebAudioContext`）、震动（`navigator.vibrate` / `wx.vibrateShort`）以及输入绑定（网页 Pointer + 键盘 / 微信 `wx.onTouchStart/Move/End/Cancel` + `wx.onHide`）。

### 微信小游戏适配层（`src/platform/weappAdapter.js`）

微信小游戏只有 `wx`、`GameGlobal` 与 `wx.createCanvas()`，没有 `window / document / navigator` 等浏览器对象，而 PixiJS 在模块求值阶段就会访问它们。适配层在**任何 PixiJS 代码执行之前**同步完成以下工作：

1. 首次调用 `wx.createCanvas()` 取得主屏画布并缓存到 `GameGlobal.__mainCanvas`（小游戏规定第一次创建的画布即主屏画布）。
2. 构造最小可用的 `window / document / navigator / performance / location`，提供 `createElement('canvas')`（返回 `wx.createCanvas()`）、`createElementNS`、`getElementById / querySelector / querySelectorAll` 等桩方法；为画布补齐 `style`、`addEventListener`、`getBoundingClientRect` 等属性。
3. 挂载 `requestAnimationFrame / cancelAnimationFrame / setTimeout / setInterval` 等定时器接口（优先使用主屏画布的 rAF）。
4. 在全局提供 `WebGLRenderingContext` 与 `CanvasRenderingContext2D` 构造器及其常用常量（PixiJS 模块初始化时会读取这些常量）。
5. 适配层对 `window` 已存在的环境（普通浏览器）直接跳过，不影响 Web 端。

真实微信环境下的差异处理：

- **右上角胶囊按钮避让**：优先用 `wx.getMenuButtonBoundingClientRect().bottom + 6` 作为顶部安全距离（无该接口时退回状态栏高度 + 44 + 6），按当前缩放折算到设计坐标后作为 `topInset`，菜单标题、返回/暂停按钮都会下移，避免被胶囊遮挡。
- **底部安全区**：取 `screenHeight - safeArea.bottom` 作为底部安全距离，底部暂存 / 预览卡片与手势提示不会压到 Home 指示条。
- **DPR**：上限限制为 2，兼顾清晰度与性能。
- **音频解锁**：`wx.createWebAudioContext` 在没有用户手势时可能处于 `suspended`，在首次触摸时调用 `resume()`；部分旧基础库不支持的方法均用 `try/catch` 包裹，静默降级，不影响玩法。
- **切后台**：`wx.onHide` 触发输入释放与常规模式自动暂停。

> 说明：本机环境未安装微信开发者工具，因此微信端在交付前通过「静态检查构建产物 + 在无头浏览器中以假 `wx` 对象加载真实 `dist/weapp/game.js` 冒烟测试」的方式验证：触摸点击进入常规模式、旋转/硬降、返回菜单、音效写入 `wx.setStorageSync` 均正常，且全部走 `__WEAPP__ === true` 的微信平台分支。适配层本身在无 `window` 环境下的完整路径尚未在真实微信运行时中跑过，如首次导入开发者工具遇到兼容问题，请优先查看控制台报错。

### 输入与自适应布局

- 所有场景使用 **750 宽设计稿坐标**。`Input` 把屏幕坐标换算为设计坐标后分发给当前场景；场景按钮统一用设计坐标做命中检测。
- 视口规则：
  - 竖屏（或微信端默认）：`scale = 屏宽 / 750`，设计高度 = `屏高 / scale`。
  - 桌面横屏浏览器：固定 750 × 1624 的竖屏画幅并水平居中。
  - 过矮的窗口（宽高比大于 750 : 1280）：采用最小设计高度 1280、按高度适配，左右居中留边，保证按钮和棋盘不会互相重叠。
- 常规模式采用竖屏一屏铺满的布局：顶部标题栏 + 四格数据栏（分数 / 最高分 / 等级 / 消行），中间棋盘按剩余高度尽量放大（最大 62 设计像素一格），底部为暂存 / 下一个卡片与手势提示；挑战模式同样按视口自适应。
- 尺寸变化（窗口缩放、旋转、微信 `onWindowResize`）时，`App` 会重新计算视口、调整渲染尺寸并重建当前场景；**玩法状态保存在纯逻辑层（`ClassicGame` / `ChallengeGame`）里，不会因重建而丢失**。若当时处于暂停/结算状态，重建后会恢复对应弹层。
- 合成式 UI 动画（弹层弹入、浮动得分文字、碎屑、棋盘震动、按钮按压反馈）使用自写的轻量补间 `Tweens`。

### 渲染风格

- 深蓝霓虹 + 糖果色方块主题（`src/ui/theme.js`）。
- 方块、面板、按钮、图标（返回、暂停、播放、旋转、硬降、音效、星星等）全部由 `src/ui/draw.js`、`src/ui/icons.js`、`src/ui/widgets.js` 用 `Graphics` 绘制；文字使用系统字体。
- 背景由分段色带渐变、霓虹光晕、细网格与柔和的装饰光点组成，随窗口尺寸重绘。

---

## 四、目录结构

```text
流彩方阵/
├── index.html                  # Web 入口页面（引入 src/main.js）
├── readme.txt                  # 原始需求说明（未改动）
├── project.config.json         # 微信开发者工具工程配置（根目录导入用，指向 dist/weapp）
├── vite.config.js              # Web 开发/构建配置（__WEAPP__ = false，输出 dist/web）
├── vite.config.weapp.js        # 微信端构建配置（__WEAPP__ = true，输出 dist/weapp + 生成配置）
├── package.json
├── dist/                       # 构建产物（已 gitignore）
│   ├── web/                    #   index.html + assets/*.js
│   └── weapp/                  #   game.js、game.json、project.config.json
└── src/
    ├── main.js                 # 引入 @pixi/unsafe-eval 并启动 App
    ├── weapp.js                # 微信入口：先装适配层，再引 main.js
    ├── App.js                  # Pixi 初始化、视口计算、场景切换、背景、主循环
    ├── platform/
    │   ├── index.js            # 根据 __WEAPP__ 选择平台
    │   ├── web.js              # 浏览器平台实现
    │   ├── weapp.js            # 微信小游戏平台实现（wx.*）
    │   └── weappAdapter.js     # 微信小游戏环境适配层（PixiJS 运行前安装）
    ├── input/Input.js          # 统一输入层（设计坐标换算、指针/键盘分发）
    ├── game/
    │   ├── tetromino.js        # 7 种经典方块、颜色、矩阵旋转
    │   ├── ClassicGame.js      # 常规模式纯逻辑（10×20、计分、等级、暂存、事件）
    │   ├── puzzleShapes.js     # 挑战模式形状库与随机形状生成
    │   └── ChallengeGame.js    # 挑战模式纯逻辑（8×8、倒计时、横竖消除、加时、事件）
    ├── physics/PhysicsWorld.js # Matter.js 刚体碎屑层
    ├── audio/Sfx.js            # WebAudio 合成音效
    ├── core/
    │   ├── utils.js            # 随机、洗牌、缓动、格式化等工具
    │   └── tween.js            # 轻量补间系统
    ├── scenes/
    │   ├── BaseScene.js        # 场景基类：按钮分发、补间、弹层、重建
    │   ├── MenuScene.js        # 主菜单（两张模式卡片、音效开关、纪录展示）
    │   ├── ClassicScene.js     # 常规模式画面、输入、暂停与结算
    │   └── ChallengeScene.js   # 挑战模式画面、拖放交互、幽灵预览、结算
    └── ui/
        ├── theme.js            # 颜色与字体常量
        ├── draw.js             # 方块/面板/光晕等绘制函数
        ├── icons.js            # 矢量图标
        └── widgets.js          # 圆形按钮、胶囊按钮等控件
```

---

## 五、常见问题

- **微信开发者工具打开后提示找不到 `game.js`？** 先执行 `npm run build:weapp` 生成 `dist/weapp`，再导入根目录或 `dist/weapp`。
- **改了代码微信端没变化？** 微信端读取的是构建产物，需要重新 `npm run build:weapp`（开发者工具里可开启「不校验合法域名」等选项不影响本项目，因为没有网络请求）。
- **想清空最高分/音效设置？** 网页端清除站点 `localStorage` 中 `tetris:` 开头的键；微信端清除「存储」中的 `tetris:` 开头的键（或删除小程序后重新进入）。
- **桌面浏览器为什么是竖条？** 这是按手机竖屏设计的布局；在桌面浏览器中以 750 × 1624 画幅居中显示，键盘照常可玩。
- **需要联网吗？** 不需要。运行时没有任何外部资源请求，图片、字体、音效全部在本地代码中生成。
