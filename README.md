# Kitten's Magical Tree

一个由手势控制的 3D 粒子圣诞树：5 万颗水晶八面体在圆锥与螺旋星系之间平滑变形，星系里悬浮着一条会呼吸的照片画廊。

![intro](./shots/intro.png)

---

## 快速开始

### 正式版（手势 + 上传都能用）

双击 **`start.bat`**：会自动启动本地服务器并打开浏览器（`http://127.0.0.1:5280/`）。
开场页选 **BEGIN WITH GESTURE** 授权摄像头即可用手势，选 **ENTER WITH MOUSE & KEYBOARD** 则用鼠标。

> 手势必须跑在 `localhost` 上（摄像头 API 的安全限制），所以不要直接双击 `dist/index.html`。

### 离线演示版（双击即开，只有鼠标）

双击 **`demo.html`** 或 `open-demo.bat`：单文件、无需服务器、断网可用。因为 `file://` 下浏览器不允许加载 MediaPipe 的 wasm，这个版本只保留鼠标/触屏操作与照片上传。

### 开发

```bash
cd kittens-magical-tree
pnpm install          # 依赖已安装，重装时才需要
pnpm dev              # → http://127.0.0.1:5273
```

生产构建与本地预览：

```bash
pnpm build
node scripts/serve.mjs dist 5280 --open   # 构建产物 + 自动开浏览器
```

---

## 手势 / 操作

| 动作 | 手势 | 效果 |
| --- | --- | --- |
| 拉灯开机 | 握拳 + 向下拉 | 拉绳被拉下，越过阈值后全屏白光冲击波，整棵树点亮 |
| 超新星爆发 | 五指张开（保持 ~0.2s） | 树体炸开成四臂螺旋星系，照片浮现 |
| 重新凝聚 | 握拳 + 旋转手腕 | 星系收回成圣诞树 |
| 旋转 | 食指指向 + 左右移动 | 给树 / 星系施加旋转惯性 |
| 看照片 | 捏合（拇指 + 食指） | 准心指着的照片飞到镜头前，捏合或 ESC 放下 |
| 上传 | 点 ADD PHOTOS | 本地图片替换 / 扩充画廊 |

鼠标 / 键盘兜底：

- 拖拽 = 旋转
- 单击 = 捏合（点亮 / 抓照片 / 张手）
- `P` 开关电源，`E` 爆发，`A` 凝聚，`Esc` 放下照片
- 也可以直接点顶部的**水晶拉手**

---

## 技术栈与依赖

运行时（`dependencies`）：

| 包 | 版本 | 用途 |
| --- | --- | --- |
| `react` / `react-dom` | 19.3 | UI 与状态 |
| `three` | 0.180 | WebGL 渲染 |
| `@react-three/fiber` | 9.8 | React 渲染器 |
| `@react-three/drei` | 10.7 | 辅助组件（Preload 等） |
| `@react-three/postprocessing` | 3.2 | Bloom / Vignette / ToneMapping |
| `postprocessing` | 6.39 | 效果底层 |
| `@mediapipe/tasks-vision` | 0.10.35 | 手部 21 关键点追踪 |

开发（`devDependencies`）：`vite` 6.4、`@vitejs/plugin-react` 4.7、`typescript` 5.9、`tailwindcss` 4.3、`@tailwindcss/vite`、`esbuild`、`rollup`、`@types/*`。

**不需要任何浏览器插件 / 扩展。** 唯一的外部资源是 Google Fonts（Luxurious Script、Inter），已做本地字体回退（`Segoe Script`），断网也能正常显示。

离线资源：

```
public/models/hand_landmarker.task   # 7.8 MB，MediaPipe 手部模型
public/mediapipe/wasm/*              # 由 scripts/copy-assets.mjs 从 node_modules 复制
```

`pnpm dev` / `pnpm build` 都会先跑 `scripts/copy-assets.mjs` 把 wasm 同步到 `public/`。

---

## 性能策略（为什么 5 万粒子也不卡）

- **形态插值全部在 GPU**：每颗粒子的锥体坐标、星系坐标、颜色都是 `InstancedBufferAttribute`，顶点着色器里 `mix()`。`useFrame` 只改几个 uniform，不遍历 5 万次，也不写 React state。
- **零 GC 热路径**：相机、照片、相机光标都在 `useFrame` 里直接改 `ref.current` / `object.position`，复用 `Vector3` / `Quaternion`。
- **HDR 管线**：渲染器关掉内置 tone mapping（`flat`），Bloom 采样真正的线性 HDR 数据，最后由 `ToneMapping(ACES)` 统一压暗。照片亮度 ≤ 1.0，所以 `luminanceThreshold = 1.1` 让照片**不**泛光，只有自发光粒子产生辉光。
- **照片防抖**：抓取时用 `Object3D.attach()` 把照片挂到相机的展示锚点上，父级世界的旋转再也影响不到它。
- **金属反射离线烘焙**：`PMREMGenerator.fromScene()` 现场生成环境贴图，不拉 polyhaven 的 HDR。
- **手部防抖**：关键点做镜像 → 2× 数码变焦 → 指数平滑（帧率无关），再做手势判定。

---

## 目录结构

```
src/
  App.tsx                 状态机、Canvas、鼠标键盘兜底、上传
  motion.ts               全局可变动画状态（60fps 的唯一数据源）
  gestures/
    GestureManager.ts     摄像头 + MediaPipe + 手势判定
  lib/
    procedural.ts         程序化“梦境照片”、雪花贴图、默认画廊
    environment.ts        PMREM 环境贴图 + 统一色板
    audio.ts              WebAudio 合成音效
  scene/
    Scene.tsx             场景装配、惯性旋转、展示锚点
    MagicTree.tsx         50,000 粒子 · 形态插值
    Ribbons.tsx           8,000 金属流光丝带
    PhotoGallery.tsx      螺旋画廊 + 准心拾取 + 捏合抓取
    Ornaments.tsx         水晶苹果 / 金球 / 迷你树
    PullCord.tsx          物理拉绳灯
    Snow.tsx              程序化雪花
    Ground.tsx            15,000 粒子呼吸雪原
    Effects.tsx           Bloom / Vignette / ACES
    CameraRig.tsx         呼吸镜头
    Environment.tsx       三点布光
  ui/
    Overlay.tsx           开场、HUD、提示、上传
    HandCursor.tsx        手势光标
```

---

## 想改的话

| 想改什么 | 去哪改 |
| --- | --- |
| 粒子数量 | `MagicTree.tsx` `<MagicTree count={50000} />`、`Ribbons`、`UndulatingGround`、`Snow` |
| 树的形状 | `MagicTree.tsx` → `buildGeometry()` 里“圆锥圣诞树”一段 |
| 星系形状 | 同上“螺旋星系”一段（4 条悬臂、`theta = rr * 0.62`） |
| 配色 | `lib/environment.ts` → `COLORS`（自动转线性空间） |
| 发光强度 / 阈值 | `Effects.tsx` → `luminanceThreshold` / `intensity` |
| 镜头运动 | `CameraRig.tsx` |
| 相框位置 | `PhotoGallery.tsx` → `layout` 的 `useMemo` |
| 手势灵敏度 | `GestureManager.ts` 顶部 `ZOOM`、`DETECT_FPS`，以及各阈值 |

---

## 常见问题

**没有画面 / 全黑？**
检查浏览器是否支持 WebGL2（Chrome / Edge / Safari 16+ 均可）。如果开了省电模式或硬件加速被禁用，可能只剩软件渲染，帧率会很低。

**摄像头没反应？**
地址必须是 `http://127.0.0.1` 或 `https://`。授权被拒绝时页面会自动切到鼠标模式，状态灯显示 `MOUSE MODE`。

**手势识别不到？**
把手放进画面中央、距离摄像头 40–80cm，光线别太暗。识别频率是 30fps，动作稍微放慢会更稳。

**很卡？**
优先降低 `MagicTree` 的 `count`（5 万 → 3 万），或把 `App.tsx` 里 `<Canvas dpr={[1, 1.75]}>` 的上限降到 `1.25`。无头浏览器用 SwiftShader 软件渲染会非常慢，这是验证截图慢的原因，不是页面本身的问题。

---

## 开发辅助脚本

```bash
node scripts/copy-assets.mjs        # 同步 MediaPipe wasm 到 public/
node scripts/serve.mjs dist 5279    # 零依赖静态服务器（预览生产包）
node scripts/probe.mjs 9223 http://127.0.0.1:5279/?still=galaxy shots/g.png 6000
                                    # 用 CDP 抓控制台错误 + 截图（需先开调试端口的 Edge）
```

调试用 URL 参数：

- `?demo=1`：自动进入、点亮、5.6 秒后炸成星系（做展台循环很方便）
- `?still=tree` / `?still=galaxy`：跳过动画直接定格在某个形态，方便调视觉

---

## 部署到 GitHub Pages（源码自动构建）

仓库里已经配好两件事：

- `vite.config.ts` 的 `base: './'`，`src/gestures/GestureManager.ts` 用 `import.meta.env.BASE_URL` 拼 MediaPipe 的 wasm / 模型路径 → 放在 `/<仓库名>/` 子目录下也能正常加载（任意仓库名都行，不要求叫 `<用户名>.github.io`）。
- `.github/workflows/deploy.yml`：push 到 `main` 后自动 `pnpm install --frozen-lockfile` → `pnpm build` → 把 `dist/` 发布到 GitHub Pages。

步骤：

1. 新建一个 public 的 GitHub 仓库（名字随意），把项目推上去，分支名 `main`。
2. 仓库 Settings → Pages → Build and deployment → Source 选 **GitHub Actions**（不要选 Deploy from a branch）。
3. 等 Actions 里 “Deploy to GitHub Pages” 变绿（约 2 分钟），访问 `https://<用户名>.github.io/<仓库名>/`。
4. 之后每次 push 到 `main` 都会自动重新部署。

要提交的文件：`src/`、`public/`（含 `public/mediapipe/wasm` 32MB 与 `public/models/hand_landmarker.task` 7.8MB，必须一起提交）、`scripts/`、`.github/`、`index.html`、`package.json`、`pnpm-lock.yaml`、`vite.config.ts`、`tsconfig.json`、`.gitignore`、`README.md`、`使用说明.txt`。

不用提交：`node_modules/`、`dist/`、`.tmp/`、`.demo/`、`.edge-*/`、`shots/`（README 引用了 `shots/intro.png`，想保留仓库里的预览图就只留这一张）、`demo.html`、`*.bat`（本地脚本，云端用不到）。

注意：GitHub Pages 只托管静态文件。默认的 8 张示例照片在每个人设备上都能看到（程序生成），但**你上传的照片只存在你当时那台设备的浏览器 IndexedDB 里，不会跟着网址同步到别的设备**。