> 本文记录的是旧版（55829d4）。当前版本的入口、手势权限、动画和资源说明见 [README](./README.md)。手势仅在主动点按手掌后才请求相机权限。

# Merry Christmas — AI 项目交接文档（完整架构与改码指南）

> 本文档专用于将当前项目交接给其他 AI 助手继续开发、美化、调参或排错。读完本文件即可掌握全部目录结构、脚本依赖、核心 API、交互规则与禁止破坏的设计红线。

---

## 1. 项目概览

- **项目性质**：纯静态零构建的 3D 粒子圣诞树 & 回忆照片墙浪漫礼物网页（电脑端 / 手机端 / iOS Safari / 微信内置浏览器通用）。
- **技术栈**：原生 HTML5 + CSS3 + Vanilla JS（IIFE 模块化）+ 纯 WebGL 自定义 GLSL 着色器（双尺度 HDR Bloom）+ 2D Canvas 粒子/烟花叠加层 + MediaPipe Hands（CDN 按需加载，纯本地前端推理，不上传任何摄像头画面）。
- **线上永久访问链接**：`https://yzt20061018-cyber.github.io/merry-christmas/`
- **GitHub 仓库**：`https://github.com/yzt20061018-cyber/merry-christmas`（`main` 分支，GitHub Pages 静态托管，根目录含 `.nojekyll`）。
- **本地开发预览**：无须安装依赖或打包，直接在项目根目录启动任意静态服务器即可（不能用 `file://` 直接双击打开，否则 WebAudio / MediaPipe / ES Module 可能受限）：
  ```bash
  python -m http.server 8129 --bind 127.0.0.1
  # 浏览器访问 http://127.0.0.1:8129/
  ```

---

## 2. 完整目录与文件职责清单

```text
merry-christmas/
├── index.html               # 页面骨架、字体加载、DOM 图层与带版本号(?v=)的脚本入口（~153 行）
├── style.css                # 全局 100dvh 布局、开屏幕布、代码面板、拍立得照片墙、弹窗、彩蛋信件与移动端适配（~1153 行）
├── config.js                # 【用户自定义配置中心】开屏语录、称呼、祝福诗、BGM 路径、15 张照片{src,date,caption}、尾声彩蛋文案（~58 行）
├── noel-engine.js           # 核心 WebGL 3D 粒子引擎（~85k 桌面 / ~48k 移动粒子）、双 Pass Bloom、noel.js 逐行打字动画、鼠标/触屏交互与 ?to= 解析（~1567 行）
├── photo-wall.js            # 3D 透视同步拍立得照片墙、星光瞄准选图、预加载淡入弹窗、触屏滑动翻页、第 15 张打字机尾声彩蛋与签收触发（~794 行）
├── audio-magic.js           # 圣诞 BGM 播放与 1.5s 音量淡入、WebAudio 频谱律动、#magic-canvas 流星/指尖星尘/双击涟漪/10秒烟花庆典大秀（~505 行）
├── hand-gesture.js          # 后台静默 MediaPipe AI 4 手势控制器（无摄像头小窗）、星光瞄准点、捏合张开/L形悬停精准选图与防误触机制（~490 行）
├── intro-splash.js          # 黑金四芒星尘开屏动画（3800 粒子），点击任意处触发星尘散开 + 解锁音乐 + 静默启动手势 + 启动 noel.js（~177 行）
├── audio/
│   └── christmas-eve.mp3    # 内置原创编配《平安夜》冬日八音盒+钢琴+弦乐立体声循环配乐（67.5s，~1.05 MB）
├── photos/
│   ├── 01.jpg ~ 15.jpg      # 15 张已压缩去 EXIF 的个人回忆照片（长边 ≤ 1024px，单张 37–274 KB，均 < 300 KB）
│   └── 把照片放这里.txt       # 本地放图提示说明
├── .nojekyll                # 禁止 GitHub Pages 使用 Jekyll 构建，保证静态资源原样输出
├── README.md                # 面向用户的简要自定义与交互说明
└── AI_HANDOFF.md            # 本交接文档
```

---

## 3. 脚本加载顺序与模块依赖关系

`index.html` 中 6 个脚本按**严格顺序**同步加载，全部挂在全局 `window` 上通信（无打包器）：

```text
1. config.js        -> 定义 window.NOEL_CONFIG
2. noel-engine.js   -> 读取 NOEL_CONFIG，渲染 WebGL，暴露 window.NoelApp & window.__noelSeek
3. photo-wall.js    -> 订阅 NoelApp.onFrame，管理拍立得与尾声彩蛋，暴露 window.NoelPhotoWall
4. audio-magic.js   -> 读取 NOEL_CONFIG.music，向 NoelApp 喂入音乐能量，监听彩蛋事件，暴露 window.NoelAudio
5. hand-gesture.js  -> 协同 NoelApp + NoelPhotoWall + MediaPipe，暴露 window.NoelGesture
6. intro-splash.js  -> 渲染开屏幕布；用户点击后依次触发 NoelAudio.startNow -> NoelGesture.start(true) -> NoelApp.startExperience()
```

---

## 4. 全局接口（`window.*`）与事件总线速查

### 4.1 `window.NOEL_CONFIG`（位于 `config.js`）
- `splash: string[]` — 开屏两行诗句
- `splashHint: string` — 开屏底部提示（`请点击任意位置`）
- `title: string` — 英文主标题（同时渲染于右侧书法标题与左侧 `noel.js` 第 13 行）
- `toName: string` — 默认收件人名称（会被 URL 参数 `?to=名字` 安全覆盖）
- `poem: string[]` — 右侧/底部祝福诗句数组
- `music: string` — 背景音乐路径（默认 `./audio/christmas-eve.mp3`）
- `photos: Array<{ src, date, caption }>` — 15 张回忆相册配置（为空时自动回退 6 张内置冬日插画）
- `finale: { eyebrow, lines, signature, acceptLabel, acceptedLabel }` — 第 15 张后的收尾打字机信件与签收按钮配置

### 4.2 `window.NoelApp`（位于 `noel-engine.js`）
- `onFrame(cb)` — 注册每帧回调，接收相机投影参数 `cam = { time, rotY, pitch, camDist, camY, aspect, offsetX, width, height, scatter, isPortrait }`
- `isGalaxy()` — 是否处于星河照片墙展开态（`targetScatter > 0.5 && scatter > 0.55`）
- `setScatter(0 | 1, immediate?)` — 切换圣诞树（`0`）与星河照片墙（`1`），并派发 `noel:galaxy-toggle`
- `setTargetOrbit(yaw, pitch)` / `nudgeOrbit(deltaYaw)` — 控制 3D 旋转视角（拖拽期间自动礼让，不抢手）
- `setMusicEnergy(val)` — 注入 `0..1` 音乐能量驱动粒子呼吸闪烁
- `setFinaleBoost(val)` — 尾声信件打开时增强背景飘雪与星光氛围
- `triggerWishBurst()` — 触发 10 秒庆典大秀（WebGL 加速飘雪、自下而上金色光浪扫树、树顶爱心爆闪、地面涟漪、底部签收横幅）
- `getRecipient()` — 返回已格式化且防 XSS 的称呼（如 `To：褚佳莱`）
- `startExperience()` / `toggleGalaxy()` / `replay()` / `redraw()`

### 4.3 `window.NoelPhotoWall`（位于 `photo-wall.js`）
- `aimAt(normX, normY, lockCurrent?)` — 在照片墙模式下将归一化屏幕坐标 `(0..1, 0..1)` 映射到最近/命中的具体拍立得卡片，加上 `.gesture-targeted` 金粉光晕并放大前移，返回 `{ idx, sx, sy }`
- `clearAim()` / `getTargetedIndex()` — 清除或读取当前手势瞄准的照片索引
- `openTargeted()` — 打开当前瞄准的具体照片（若无则回退至 `frontmostIdx`）；受树模式隔离保护与 `850ms` 关闭冷却保护
- `openFrontmost()` / `openAt(idx)` / `nextPhoto()` / `prevPhoto()` / `openFinale()` / `closeSpotlight()`
- `isSpotlightOpen()` / `isFinaleOpen()`

### 4.4 `window.NoelAudio` & `window.NoelGesture`
- `NoelAudio.startNow(fadeMs = 1500)` — 在用户手势中解锁并渐入播放 BGM
- `NoelGesture.start(silent = false)` / `NoelGesture.stop(silent = false)` / `NoelGesture.isActive()`

### 4.5 自定义 `window` 事件
- `noel:galaxy-toggle` — 圣诞树 ⇄ 照片墙切换时触发（`audio-magic.js` 绘制扩散涟漪）
- `noel:finale-open` / `noel:finale-close` — 第 15 张尾声信件打开 / 关闭时触发（增强/恢复流星与飘星频率）
- `noel:wish-accepted` — 点击「收下这份圣诞祝福」瞬间触发（按钮位置爆出星尘）
- `noel:grand-finale` — 按钮点击 950ms 后自动返回圣诞树并触发（`audio-magic.js` 编排 6–7 发香槟金/樱花粉柳絮烟花 + 7 颗流星雨）

### 4.6 URL 调试与分享参数
- `?to=名字` — 动态替换称呼（已过滤控制字符与 `<>`，严格使用 `textContent` 防 XSS）
- `?title=...` / `?poem=行1%0A行2` — 可选覆盖主标题与祝福诗
- `?skipSplash=1` — 跳过开屏直接进入圣诞树
- `?t=16&pause=1` — 静态定格到指定秒数（便于调试与截图验收）
- `?scatter=1` — 直接进入展开的星河照片墙模式
- 控制台调试方法：`window.__noelSeek(sec, { paused, scatter })`

---

## 5. 视觉图层（`z-index`）与交互状态机

### 图层层级
| 层级 | 元素 | `z-index` | 说明 |
| :--- | :--- | :---: | :--- |
| 顶层开屏 | `#intro-splash` | `60` | 黑金四芒星尘幕布，点击后 1.05s 渐隐上浮退场 |
| 魔法烟花层 | `#magic-canvas` | `38` | `pointer-events: none`，流星、指尖星尘、涟漪与庆典烟花（覆盖全屏但绝不拦截点击） |
| 弹窗与尾声 | `#photo-spotlight` | `35` | 照片放大卡（3:4 竖图 + 日期 + 批注）与 `#finale-card` 可滚动打字机信件 |
| 手势提示条 | `.gesture-toast` | `30` | 顶部居中半透明胶囊提示 |
| 星光瞄准点 | `#gesture-cursor` | `26` | 仅在照片墙手势瞄准时显示，带 `.visible` / `.pinching` / `.spreading` 三态 |
| 右上双圆钮 | `.top-orbs` | `22` | 极简半透明手势按钮 `#gesture-orb`（检测到手时亮暖金光晕 `.hand-seen`）+ 旋转音符按钮 `#music-orb` |
| 照片墙容器 | `#photo-stage` | `6`（树模式）/ `12`（照片墙） | 照片墙模式下 `.code-panel` 与 `.greeting-panel` 自动淡出为 `opacity: 0` |
| 文字与热点 | `.code-panel` / `.greeting-panel` / `#gift-hotspot` | `10`–`11` | 左侧 `noel.js`、右侧祝福、底部礼盒隐形重播热区 |
| 3D 粒子主画布 | `#scene-canvas` | 默认底层 | 纯黑 `#000000` 背景 WebGL 场景 |

### AI 手势规范（`hand-gesture.js`）
- **🖐 五指张开（`OPEN`，5 帧投 4 票）**：树模式 → 展开照片墙；照片墙模式重新张开 → 打开当前选中/最前照片。
- **🤏→👆👍 食指拇指张开（仅照片墙模式）**：
  - 方式 A（推荐）：食指拇指轻捏（`PINCH`）对准目标照片锁定 → 张开食指拇指（间距增量 `>= 0.25` 且达到 `>= 0.72`，连续 2 帧确认）→ 打开该具体照片。
  - 方式 B：其余三指收拢，食指拇指张开成 L 形（`THUMB_INDEX_OPEN`）对准某张照片静止停留 `>= 360ms` → 打开该具体照片。
- **☝️ 单指左右划（`ONE_FINGER` / 移动中的 `THUMB_INDEX_OPEN`）**：`480ms` 内横向移动 `>= 10.5%` 画面宽度（容忍 2 帧模糊）→ 弹窗内切上一张/下一张，照片墙内左右拨转。
- **✊ 握拳合拢（`CLOSED`，5 帧投 4 票，且与 `PINCH` 严格互斥）**：弹窗打开时 → 收回照片；照片墙模式 → 聚拢回圣诞树。

---

## 6. 绝对不可破坏的设计红线（给后续 AI 的硬约束）

1. **纯净无杂乱 UI**：禁止添加底部模式切换栏、工具条或照片上传按钮；顶部仅保留右上角两个极简半透明圆形图标（手势 + 音乐）。
2. **零自拍小窗**：严禁把摄像头画面 `<video id="gesture-video">` 显示在页面上，必须保持 `.sr-video` 离屏隐藏与纯前端本地推理。
3. **圣诞树模式防误触隔离**：在圣诞树模式下（`cam.scatter < 0.65`），所有拍立得卡片必须保持 `pointer-events: none`，且禁止通过点击或手势直接弹出照片放大框；只有切换到星河照片墙模式才允许打开照片。
4. **移动端与微信兼容**：全屏容器必须同时保留 `height: 100vh; height: 100dvh;`；竖屏（`aspect < 1`）相机距离自适应逻辑不可删改；音频必须保留 `WeixinJSBridgeReady` 与首次点击解锁机制。
5. **XSS 防护**：任何来自 URL 参数的文字（`?to=`、`?title=`、`?poem=`）必须经过 `sanitizeParamText` 并仅用 `textContent` 写入 DOM，严禁 `innerHTML`。
6. **缓存版本同步**：GitHub Pages 与微信浏览器缓存较强；每次修改 `style.css` 或任意 `.js` 文件后，**必须**同步更新 `index.html` 中对应的 `?v=YYYYMMDDx` 查询参数（当前最新：`config.js?v=20261211a`，其余为 `?v=20261210a`）。
7. **真实浏览器验收**：每次改动视觉、交互或手势逻辑后，必须在本地启服务并用真实浏览器验证桌面端与手机竖屏（无控制台报错、无遮挡、无闪烁），再提交推送至 `origin main`。

---

## 7. 可直接复制给其他 AI 的交接提示词

```text
请先完整阅读项目根目录下的 AI_HANDOFF.md 和 config.js，再开始修改代码。
这是一个托管在 GitHub Pages 的纯静态 3D 粒子圣诞树 & 回忆照片墙项目（无打包工具）。
改动前请务必遵守 AI_HANDOFF.md 第 6 节的所有设计红线：
1) 保持极简纯净黑金/粉白美学，不加底部工具栏、不显示摄像头自拍框；
2) 仅在照片墙模式允许点击/手势打开照片，圣诞树模式严格防误触；
3) 保持 100dvh、微信/iOS 移动端适配及 ?to= 防 XSS；
4) 改完任何 CSS/JS 后必须同步更新 index.html 中的 ?v= 缓存版本号，并用真实浏览器验证后再提交。

我这次想让你帮我做的是：【在这里写你的新需求】
```
