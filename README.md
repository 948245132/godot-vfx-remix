# Godot VFX Remix

**Modular VFX-to-Godot 4 Compiler & Particle Remix Workbench**  
将 Three.js / GLSL 3D 特效直接编译为 Godot 4 原生场景与着色器，并支持将粒子与视觉层拆解为独立模块进行时间轴二次创作与重组。

> **在线体验（GitHub Pages）**：https://948245132.github.io/godot-vfx-remix/  
> 纯浏览器即可体验 **142 款**内置特效预览（100 款 00GameDevs + 42 款 Vision PCG 元素特效）、粒子拆解重组、浏览器内编译转译 `.gdshader` 并一键下载 Godot 4 ZIP 包；如需开启「Godot 4 实机分屏渲染」「实机无头校验」与「一键导出到本地项目」，请按下方「快速开始」克隆到本地并配置 Godot 4。

---

## 核心特性 / Features

- **浏览器内一键编译到 Godot 4**：自动提取场景节点、Mesh / MultiMesh 实例数据、程序化贴图，并将 Three.js GLSL 着色器转译为 Godot 4 `.gdshader`，输出开箱即用的 `.tscn`、`vfx_driver.gd`、二进制动画包与贴图资源。
- **粒子与特效拆解重组（Remix 工作台）**：支持将特效拆分为可复用的粒子/法阵/光束/网格模块，在多轨道 240Hz 时间轴上进行二次编排——自由调整起止时间、播放倍速、空间位移/旋转/缩放、运动轨迹与世界空间拖尾、色相/透明度/自发光强度，并一键保存为自定义技能预设。
- **7 槽位原子工坊与自定义粒子发射器**：内置 `Core / Aura / Trail / Particles / Secondary / Impact / Decal` 7 槽位自动归类、材质契约兼容性检测、带槽位锁定的随机种子有界变体生成（支持一键撤销），以及可直接挂载到时间轴并烘焙进 Godot 4 的世界/局部空间自定义粒子发射器（支持 `point / ring / sphere / cone` 发射形状与 `spark / glow / shard / smoke` 粒子外观）。
- **内置 Three.js ↔ Godot 4 实机分屏对比**：支持在网页左侧预览 Three.js（WebGL2），右侧直连本地 Godot 4 实机渲染画面，并支持在网页内直接编辑 `.gdshader` 后热重载预览。
- **一键打包与导出**：支持在浏览器中直接下载 Godot 4 ZIP 资源包，或通过本地桥接 API 直接导出到指定的 Godot 项目目录，以及执行 Godot Headless 着色器/场景自动化校验。

---

## 目录结构 / Project Structure

```text
godot-vfx-remix/
├── index.html                  # 主界面入口
├── vite.config.js              # Vite 配置与本地 Godot 4 实机渲染/校验/导出桥接服务
├── src/
│   ├── main.js                 # 主应用与分屏预览控制
│   ├── catalog.js              # 内置特效目录加载
│   ├── compiler/               # 核心编译器（场景提取、GLSL→GDShader、Godot 场景生成、ZIP 打包）
│   ├── composer/               # 模块化时间轴、7 槽位原子工坊、粒子发射器模拟、轨迹/拖尾评估与属性检查器
│   ├── modules/                # 粒子模块分类、着色器外观覆盖与 Three.js 模块播放器
│   └── ui/                     # 面板分割与交互组件
├── public/modules/             # 预拆解的可复用视觉模块库与缩略图索引
├── godot_verify/               # 本地 Godot 4 实机渲染与无头校验宿主工程
├── scripts/                    # 命令行验证、模块库构建与运动一致性测试脚本
├── saved_compositions/         # 本地保存的自定义二次创作技能配方（默认 gitignored）
├── vendor/
│   ├── 00GameDevs-VFX-Library/ # 内置 100 款基础特效库（MIT License）
│   └── vision-pcg-vfx/         # 内置 42 款 Vision PCG 导出元素特效（Vision PCG Asset License）
```

---

## 快速开始 / Quick Start

### 环境要求
- **Node.js** `>= 18`
- **Godot 4**（可选）：仅在使用「本地 Godot 实机分屏预览」「实机 Godot 校验」或运行 CLI 测试时需要；单纯在浏览器中预览、拆解重组并下载 Godot 4 ZIP 包无需安装 Godot。

### 安装与启动

```bash
git clone https://github.com/948245132/godot-vfx-remix.git
cd godot-vfx-remix
npm install
npm run dev
```

启动后在浏览器访问 `http://localhost:5178`。

### 可选环境变量

| 环境变量 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `GODOT_BIN` | macOS: `/Applications/Godot.app/Contents/MacOS/Godot`<br>其他平台: `godot` | 本地 Godot 4 可执行文件路径 |
| `VFX_EXPORT_DIR` | `./exports` | 点击界面「导出到本地目录」或执行 CLI `--export` 时的目标输出目录，可直接指向你的 Godot 项目资源目录 |
| `LIVE_GODOT_PORT` | `5179` | 本地 Godot 实机画面桥接服务的 TCP 端口 |

示例（导出直接写入自己的 Godot 游戏项目）：

```bash
GODOT_BIN=/path/to/godot VFX_EXPORT_DIR=/path/to/my-godot-game/vfx npm run dev
```

---

## 在 Godot 4 项目中使用导出的特效

1. 在网页中点击 **「编译到 Godot 4」**，然后点击 **「下载 Godot 4 ZIP」**（或「导出到本地目录」）。
2. 将解压后的目录放到你的 Godot 4 工程中（与编译配置中填写的 `res://` 路径一致，默认为 `res://vfx/<effect_id>/`）。
3. 在场景中直接实例化 `<effect_id>.tscn`，或在脚本中加载控制：

```gdscript
var vfx_scene := preload("res://vfx/fire-vortex/fire-vortex.tscn")
var vfx := vfx_scene.instantiate()
add_child(vfx)
```

导出目录内自带 `preview_scene.tscn`，可直接在 Godot 编辑器中按 `F6` 预览效果。

---

## 常用脚本 / Scripts

```bash
# 生产构建前端资源
npm run build

# 运行组合编辑器逻辑单元测试（无需 Godot）
npm run test:composer

# 使用本地 Godot 4 批量编译并无头校验默认特效集
npm test

# 校验指定特效并导出到自定义目录
npm test -- fireball black-hole --export-dir ./exports --res-prefix res://vfx

# 校验全部 42 款 Vision PCG 导出特效
npm test -- --vision-pcg --fps 15 --duration 1.0

# 校验全部内置特效（00GameDevs + Vision PCG）
npm test -- --all --fps 15 --duration 1.0

# 校验 Three.js 与 Godot 4 运动轨迹一致性
npm run test:motion

# 重新拆解并烘焙 public/modules/ 可视化模块库与缩略图（需要本地 Godot 4）
npm run build:modules
```

---

## 参与贡献 / Contributing

欢迎 Fork 本仓库、创建新分支并提交 Pull Request！具体流程请查看 [CONTRIBUTING.md](./CONTRIBUTING.md)。

---

## 开源协议与商业使用说明 / License

- **本仓库编译器与工具源码**：采用 **[Apache License 2.0](./LICENSE)** 开源，允许个人与商业项目自由使用、修改与分发。
- **第三方内置特效资产协议范围**：
  - [`vendor/00GameDevs-VFX-Library/`](./vendor/00GameDevs-VFX-Library/LICENSE)：采用 **MIT License**。
  - [`vendor/vision-pcg-vfx/`](./vendor/vision-pcg-vfx/LICENSE.txt)：该目录下的 42 款特效文件由 Vision PCG 官方导出，适用 **[Vision PCG Asset License](https://visionpcg.com/license)**（免费用于个人/商业游戏开发、修改、二次创作及免费分享，**禁止将导出特效作为独立素材或素材包收费转售**）。
- **导出产物使用说明**：使用本工具编译或二次创作生成的 Godot 特效文件（`.tscn`、`.gdshader`、贴图及动画数据包等）可用于个人及商业游戏项目；如源自第三方内置特效，请同时遵守对应源特效资产的授权条款。

---

## 致谢 / Acknowledgements

衷心感谢以下优秀项目与创作团队的开源贡献与资产支持：

- **Vision PCG by Vision Party**（[https://visionpcg.com](https://visionpcg.com) / [https://visionparty.io](https://visionparty.io)）：本仓库内置的 42 款元素特效（涵盖火、冰、雷、水、光、暗六大元素 × 飞弹、光束、爆破、灵气、护墙、核心、聚能七大形态）均通过 Vision PCG 官方导出功能生成——*3D VFX generated with Vision PCG by Vision Party (https://visionpcg.com)*。
- **00GameDevs-VFX-Library**（[00vchannel/00GameDevs-VFX-Library](https://github.com/00vchannel/00GameDevs-VFX-Library)，MIT License）：提供 100 款高质量 Three.js 特效与运行时基础。
- **[Three.js](https://threejs.org/)**（MIT License）与 **[fflate](https://github.com/101arrowz/fflate)**（MIT License）。
