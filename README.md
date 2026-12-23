<div align="center">

# ✨ Godot VFX Remix

**Modular VFX-to-Godot 4 Compiler & Particle Remix Workbench**  
将 Three.js / GLSL 3D 特效一键编译为 Godot 4 原生场景与着色器，并支持粒子拆解重组、7 槽位原子变体工坊与自定义发射器二次创作。

[![Live Demo](https://img.shields.io/badge/🚀_Live_Demo-在线体验-22d3ee?style=for-the-badge)](https://948245132.github.io/godot-vfx-remix/)
[![Godot 4](https://img.shields.io/badge/Godot-4.x_Forward%2B-478cbf?style=for-the-badge&logo=godotengine&logoColor=white)](https://godotengine.org/)
[![Built-in VFX](https://img.shields.io/badge/Built--in_VFX-142_Effects-f97316?style=for-the-badge)](#随机拼接混合技能实机展示--remixed-vfx-showcase)
[![License](https://img.shields.io/badge/License-Apache_2.0-34d399?style=for-the-badge)](./LICENSE)

<br />

**[🚀 打开 GitHub Pages 在线工作台](https://948245132.github.io/godot-vfx-remix/)** · **[🎲 混合技能展示](#随机拼接混合技能实机展示--remixed-vfx-showcase)** · **[⚡ 快速开始](#快速开始--quick-start)** · **[📦 Godot 4 集成](#在-godot-4-项目中使用导出的特效)** · **[🙏 致谢](#致谢--acknowledgements)**

<br />

![Godot VFX Remix 工作台全景 — Three.js 与 Godot 4 实机分屏对比](./docs/images/workbench-split.png)

> **纯浏览器即可在线体验**：无需安装任何环境，打开 [在线工作台](https://948245132.github.io/godot-vfx-remix/) 即可浏览 **142 款**内置特效、拆解粒子并二次创作、实时编译转译 `.gdshader` 并一键下载 Godot 4 ZIP 资源包；克隆到本地配置 Godot 4 后可解锁右侧 **Godot 4 实机渲染分屏对比**、**代码热重载**与**无头校验**。

</div>

---

## 🎲 随机拼接混合技能实机展示 / Remixed VFX Showcase

以下 4 款技能均使用本工具的 **可视化粒子模块库 + 240Hz 多轨道时间轴 + 3 色 HDR 调色板 + 轨道公转枢轴 + 自定义粒子发射器** 跨特效自由拼接，并经浏览器一键编译后在 **Godot 4.8（Forward+ / ACES + Bloom）** 中实机渲染（全部 **0 Shader 错误**）：

| 🔥 霜焰天剑阵 `Frost-Flame Sword Domain` | 🛡️ 星穹圣盾奇点 `Astral Aegis Singularity` |
| :---: | :---: |
| ![霜焰天剑阵 — Godot 4 实机渲染](./docs/images/showcase_01_frost_flame_swords.webp) | ![星穹圣盾奇点 — Godot 4 实机渲染](./docs/images/showcase_02_astral_aegis_singularity.webp) |
| **拼接配方**：螺旋烈焰风柱 + 空中剑阵法门 + 齐射飞剑群 + 双副本异色旋卷火星（金/青）+ 环形自定义 `spark` 发射器（6 Shaders · 0 Errors） | **拼接配方**：星纹传送门框 + 星穹能量门膜 + 透明护盾穹顶/经纬弧线/六角晶格 + 奇点吸积光晕 + 环形圣光 `glow` 发射器（8 Shaders · 0 Errors） |

| 🌀 虚空紫焰三火球 `Void Vortex Trinity` | 🌹 炽焰水彩玫瑰阵 `Blazing Watercolor Rose` |
| :---: | :---: |
| ![虚空紫焰三火球 — Godot 4 实机渲染](./docs/images/showcase_03_void_blackhole_trinity.webp) | ![炽焰水彩玫瑰阵 — Godot 4 实机渲染](./docs/images/showcase_04_plasma_watercolor_rose.webp) |
| **拼接配方**：烈焰风柱（3 色 HDR 紫焰调色板重映射）+ 三核公转枢轴（`x3` 轨道克隆）+ 炽白火核 + 世界空间拖尾 + 跟随火星发射器（6 Shaders · 0 Errors） | **拼接配方**：水彩玫瑰花瓣/花冠 + 霜晶底座绽放 + 等离子环晕 + 飘散花瓣雨/旋转花雾 + 粉青流光 `glow` 发射器（7 Shaders · 0 Errors） |

---

## 🧩 粒子拆解重组 & 7 槽位原子工坊 / Remix & Atom Workshop

切换到 **「仅 Three.js (拆解拼装)」** 模式，即可将任意特效拆分为独立视觉层，或直接从右侧 **119 个预拆解粒子/法阵/光束/拖尾模块** 中拖入 240Hz 时间轴与 3D 场景：

![拆解重组与 7 槽位原子工坊界面](./docs/images/remix-workshop.png)

- **7 槽位原子自动分类与有界变异**：自动识别 `Core / Aura / Trail / Particles / Secondary / Impact / Decal` 七大语义槽位，支持锁定单个槽位后按随机种子一键生成新配色/新轨迹/新粒子变体（支持一键撤销）。
- **材质契约安全检查**：自动检测模块网格的法线 / UV / 自定义属性并标记兼容契约（如 `通用表面材质契约` / `非标准几何`），支持 3 色 HDR 调色板与立体轨道弯曲（Orbit Bend）。
- **零脚本挂载与世界空间拖尾/粒子**：内置旋转枢轴（`orbit` / `helix` / `linear` + 多副本克隆）、5 种程序化世界空间拖尾（`toon_flame / lightning / frost / void / ink`）以及 4 种自定义粒子发射器（`spark / glow / shard / smoke`），全部可一键烘焙导出为原生 Godot 4 场景。

---

## ✨ 核心特性 / Features

| 模块 | 能力说明 |
| :--- | :--- |
| **⚡ 浏览器内一键编译 Godot 4** | 自动提取 Three.js 场景树、Mesh / MultiMesh 实例数据、程序化纹理，将 GLSL 转译为 Godot 4 `.gdshader`，输出 `.tscn`、`vfx_driver.gd`、二进制动画包与贴图 |
| **📚 142 款内置可调参特效** | 内置 **100 款 00GameDevs** + **42 款 Vision PCG** 元素特效（飞弹 / 光束 / 爆破 / 灵气 / 护墙 / 核心 / 聚能），支持滑块实时调参并另存为自定义变体 |
| **🎨 粒子拆解与二次创作** | 支持实时拆解特效与 119 个预置模块自由混搭，提供 3D Gizmo 拖拽、240Hz 多轨道时间轴、7 槽位原子工坊、自定义发射器与世界空间拖尾 |
| **🖥️ Three.js ↔ Godot 4 实机分屏** | 本地运行支持右侧直连本机 Godot 4 实机画面（ACES + Bloom + 4x MSAA），支持网页内编辑 `.gdshader` 一键热重载与无头自动化校验 |
| **📦 零门槛导出** | 浏览器内一键打包下载 Godot 4 `.zip`，或通过环境变量 `VFX_EXPORT_DIR` 一键写入你的 Godot 工程目录 |

---

## ⚡ 快速开始 / Quick Start

### 方式一：直接在线体验（零安装）

打开 **[https://948245132.github.io/godot-vfx-remix/](https://948245132.github.io/godot-vfx-remix/)** 即可在浏览器中使用预览、拆解重组、原子工坊、编译转译与下载 Godot 4 ZIP 全部功能。

### 方式二：本地运行（解锁 Godot 4 实机分屏与自动校验）

**环境要求**：Node.js `>= 18`；Godot 4（可选，仅实机分屏渲染与无头校验需要）。

```bash
git clone https://github.com/948245132/godot-vfx-remix.git
cd godot-vfx-remix
npm install
npm run dev
```

启动后访问 `http://localhost:5178`。

#### 可选环境变量

| 环境变量 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `GODOT_BIN` | macOS: `/Applications/Godot.app/Contents/MacOS/Godot`<br>其他平台: `godot` | 本地 Godot 4 可执行文件路径 |
| `VFX_EXPORT_DIR` | `./exports` | 界面「导出到本地目录」或 CLI `--export` 的输出目录，可直接指向你的 Godot 工程资源目录 |
| `LIVE_GODOT_PORT` | `5179` | 本地 Godot 实机画面桥接服务的 TCP 端口 |

示例（指定 Godot 路径并将导出直接同步到你的游戏工程）：

```bash
GODOT_BIN=/path/to/godot VFX_EXPORT_DIR=/path/to/my-godot-game/vfx npm run dev
```

---

## 📦 在 Godot 4 项目中使用导出的特效

1. 在网页右侧点击 **「⚡ 编译到 Godot 4」**，然后点击 **「📦 下载 Godot 4 ZIP」**（或本地模式的 **「🚀 导出到本地目录」**）。
2. 将解压后的目录放到你的 Godot 4 工程中（与界面填写的 `res://` 路径一致，默认为 `res://vfx/<effect_id>/`）。
3. 直接拖入场景或通过 GDScript 实例化：

```gdscript
const VFX_SCENE := preload("res://vfx/fire-vortex/fire-vortex.tscn")

func spawn_vfx(pos: Vector3) -> void:
    var vfx := VFX_SCENE.instantiate()
    add_child(vfx)
    vfx.global_position = pos
```

> 导出包内自带 `preview_scene.tscn`，在 Godot 编辑器中打开按 `F6` 即可独立预览。

---

## 🗂️ 目录结构 / Project Structure

```text
godot-vfx-remix/
├── index.html                  # 主界面入口
├── vite.config.js              # Vite 配置与本地 Godot 4 实机渲染/校验/导出桥接服务
├── docs/images/                # README 演示截图与实机渲染展示图
├── src/
│   ├── main.js                 # 主应用、分屏预览与纯前端降级引导
│   ├── catalog.js              # 统一特效目录（00GameDevs + Vision PCG 共 142 款）
│   ├── compiler/               # 核心编译器（场景提取、GLSL→GDShader、Godot 场景生成、ZIP 打包）
│   ├── composer/               # 240Hz 时间轴、7 槽位原子工坊、自定义粒子发射器、拖尾与运动评估
│   ├── modules/                # 粒子模块分类、HDR 调色板覆盖与 Three.js 模块播放器
│   └── ui/                     # 面板拖拽分割组件
├── public/modules/             # 119 个预拆解可复用视觉模块与缩略图索引
├── godot_verify/               # 本地 Godot 4 实机渲染与无头校验宿主工程
├── scripts/                    # CLI 批量校验、模块库烘焙与运动一致性测试脚本
├── saved_compositions/         # 本地保存的自定义二次创作技能配方（默认 gitignored）
└── vendor/
    ├── 00GameDevs-VFX-Library/ # 内置 100 款基础特效库（MIT License）
    └── vision-pcg-vfx/         # 内置 42 款 Vision PCG 导出元素特效（Vision PCG Asset License）
```

---

## 🧪 常用脚本 / Scripts

```bash
# 生产构建静态站点（支持 VITE_BASE_PATH 子路径）
npm run build

# 运行组合编辑器逻辑单元测试（无需 Godot）
npm run test:composer

# 使用本地 Godot 4 批量编译并无头校验默认特效集
npm test

# 校验指定特效并导出到自定义目录
npm test -- fireball vpcg-fire-missile --export-dir ./exports --res-prefix res://vfx

# 校验全部 42 款 Vision PCG 导出特效
npm test -- --vision-pcg --fps 15 --duration 1.0

# 校验全部 142 款内置特效
npm test -- --all --fps 15 --duration 1.0

# 校验 Three.js 与 Godot 4 运动/拖尾/粒子发射器/原子工坊一致性
npm run test:motion

# 重新拆解并烘焙 public/modules/ 模块库与缩略图（需要本地 Godot 4）
npm run build:modules
```

---

## 🤝 参与贡献 / Contributing

欢迎 Fork 本仓库、创建功能分支并提交 Pull Request！详细协作指南请见 [CONTRIBUTING.md](./CONTRIBUTING.md)。

---

## 📄 开源协议与商业使用说明 / License

- **本仓库编译器与工具源码**：采用 **[Apache License 2.0](./LICENSE)** 开源，允许个人与商业项目自由使用、修改与分发。
- **第三方内置特效资产协议范围**：
  - [`vendor/00GameDevs-VFX-Library/`](./vendor/00GameDevs-VFX-Library/LICENSE)：采用 **MIT License**。
  - [`vendor/vision-pcg-vfx/`](./vendor/vision-pcg-vfx/LICENSE.txt)：该目录下 42 款特效通过 Vision PCG 官方导出，适用 **[Vision PCG Asset License](https://visionpcg.com/license)**（免费用于个人/商业游戏开发、修改、二次创作及免费分享，**禁止作为独立素材或付费素材包转售**）。
- **导出产物使用说明**：使用本工具编译或二次创作生成的 Godot 特效文件（`.tscn`、`.gdshader`、贴图及动画数据包等）可用于个人及商业游戏项目；如基于第三方内置特效制作，请同时遵守对应源资产的授权条款。

---

## 🙏 致谢 / Acknowledgements

衷心感谢以下优秀项目与创作团队的开源贡献与资产支持：

- **Vision PCG by Vision Party**（[https://visionpcg.com](https://visionpcg.com) / [https://visionparty.io](https://visionparty.io)）：本仓库内置的 42 款元素特效（火 / 冰 / 雷 / 水 / 光 / 暗 × 飞弹 / 光束 / 爆破 / 灵气 / 护墙 / 核心 / 聚能）均通过 Vision PCG 官方导出生成——*3D VFX generated with Vision PCG by Vision Party (https://visionpcg.com)*。
- **00GameDevs-VFX-Library**（[00vchannel/00GameDevs-VFX-Library](https://github.com/00vchannel/00GameDevs-VFX-Library)，MIT License）：提供 100 款高质量 Three.js 特效与运行时基础。
- **[Three.js](https://threejs.org/)**（MIT License）与 **[fflate](https://github.com/101arrowz/fflate)**（MIT License）。
