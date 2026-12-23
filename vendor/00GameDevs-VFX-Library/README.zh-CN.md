<a href="https://00gamedevs.com/en/"><img src="./assets/hero-montage.gif" alt="00GameDevs 100+ 款 Three.js 纯代码 3D 特效" width="100%"></a>

# 00gamedevs vfx.

100+ 款纯代码 Three.js 3D 特效，每一款都是一小段独立代码。无需 PNG 贴图、无需 GLB 模型、零运行时依赖，直接放进网页游戏即可运行，也支持在线实时调参。

当前共 **100 款特效**，按 10 个分类放在 [`effects/`](./effects/) 目录下，点进去即可查看缩略图墙。

[在线预览](https://00gamedevs.com/en/) · [浏览特效目录](./effects/) · [视觉总表](./docs/CATALOG.md) · [怎么用](#怎么用) · [风格范围](#风格范围) · [运作方式](#运作方式) · [负载分级](#负载分级) · [许可协议](./LICENSE)

[English](./README.md) · [繁體中文](./README.zh-TW.md) · 简体中文 · [日本語](./README.ja.md)

## 收录内容

| 分类目录 | 数量 | 代表特效 |
|---|---|---|
| [投射物 (projectiles/)](./effects/projectiles/) | 10 | [blazing fireball](https://00gamedevs.com/en/effects/fireball/), [golden-bladed lightning arrow](https://00gamedevs.com/en/effects/electric-magic-arrow-strike/), [flame magic bolt](https://00gamedevs.com/en/effects/flame-magic-bolt/), [plasma dart](https://00gamedevs.com/en/effects/plasma-bolt/) |
| [激光光线 (beams/)](./effects/beams/) | 11 | [dark annihilation beam](https://00gamedevs.com/en/effects/dark-annihilation-beam/), [threadwoven beam](https://00gamedevs.com/en/effects/continuous-beam/), [ringpulse ray](https://00gamedevs.com/en/effects/pulse-beam/), [charged light cannon](https://00gamedevs.com/en/effects/charged-beam/) |
| [范围特效 (area/)](./effects/area/) | 45 | [precision sword rain](https://00gamedevs.com/en/effects/precision-sword-rain/), [golden chain rain](https://00gamedevs.com/en/effects/golden-chain-rain/), [darkchain sigil rupture](https://00gamedevs.com/en/effects/darkchain-detonation/), [rift-shattering slashes](https://00gamedevs.com/en/effects/dimensional-rend/) |
| [爆炸 (explosions/)](./effects/explosions/) | 17 | [stellar explosion magic](https://00gamedevs.com/en/effects/stellar-explosion/), [fireworks bloom](https://00gamedevs.com/en/effects/fireworks-bloom/), [billowing airburst](https://00gamedevs.com/en/effects/billowing-airburst/), [white-hot fireburst](https://00gamedevs.com/en/effects/fire-explosion/) |
| [龙卷风 (vortices/)](./effects/vortices/) | 4 | [leaf-swept vortex](https://00gamedevs.com/en/effects/wind-vortex/), [sand-swept vortex](https://00gamedevs.com/en/effects/dust-devil/), [flame-swept vortex](https://00gamedevs.com/en/effects/fire-vortex/), [runic ring vortex](https://00gamedevs.com/en/effects/energy-vortex/) |
| [烟雾 (smoke/)](./effects/smoke/) | 5 | [interactive ground fog](https://00gamedevs.com/en/effects/interactive-ground-fog/), [billowing smoke column](https://00gamedevs.com/en/effects/smoke-column/), [ground-hugging mist](https://00gamedevs.com/en/effects/ground-fog/), [rising steam jet](https://00gamedevs.com/en/effects/steam-jet/) |
| [防御 (shields/)](./effects/shields/) | 4 | [aegis weave](https://00gamedevs.com/en/effects/aegis-weave/), [crystal ice shield](https://00gamedevs.com/en/effects/ice-shield-study/), [prismatic crystal block](https://00gamedevs.com/en/effects/prism-parry/), [prismatic crystal bulwark](https://00gamedevs.com/en/effects/prism-guard/) |
| [传送 (portals/)](./effects/portals/) | 1 | [gate of astral tracery](https://00gamedevs.com/en/effects/astral-gate/) |
| [环境 (environment/)](./effects/environment/) | 1 | [windswept meadow](https://00gamedevs.com/en/effects/painterly-grass/) |
| [画面效果 (screen/)](./effects/screen/) | 2 | [impact frame](https://00gamedevs.com/en/effects/impact-frame/), [impact frame 2](https://00gamedevs.com/en/effects/impact-frame-2/) |

全部 100 款的缩略图总表与安装命令见 [docs/CATALOG.md](./docs/CATALOG.md)。

## 怎么用

直接从 GitHub 安装去重套件：

```bash
npm i github:00vchannel/00GameDevs-VFX-Library
```

引入任意特效放进场景：

```js
import * as THREE from 'three';
import createBlackHole from '00gamedevs-vfx/effects/black-hole';

const fx = createBlackHole({ size: 1.2, speed: 1.0 });
scene.add(fx.group);

// 在已有动画循环内更新：
fx.update(deltaSeconds);
renderer.render(scene, camera);

if (fx.finished) {
  scene.remove(fx.group);
  fx.dispose();
}
```

也可以用零依赖 CLI 复制单文件 `.js` 与 `.d.ts` 到项目里：

```bash
npx github:00vchannel/00GameDevs-VFX-Library add fireball --dir ./src/vfx
npx github:00vchannel/00GameDevs-VFX-Library list --school fire
npx github:00vchannel/00GameDevs-VFX-Library search lightning
npx github:00vchannel/00GameDevs-VFX-Library info black-hole
```

克隆仓库后可运行 `npm run preview` 打开轻量离线测试页切换全部 100 款特效。

## 风格范围

<img src="./assets/showcase-strip.gif" alt="Three.js 风格化 3D 特效横幅" width="100%">

涵盖赛璐珞刀光、光学折射扭曲、体积火焰与水彩花瓣。武器拖影支持 `attachWeapon(mesh, { base, tip })`，互动地雾支持 `setTerrain(heightAt)`，漫画冲击帧支持接入 `EffectComposer`。完整接入说明见 [docs/INTEGRATION.md](./docs/INTEGRATION.md)。

## 运作方式

- **共享去重核心。** 全部 100 款特效共享 `runtime/` 内的 38 组底层模块（约 6 MB），支持现代打包器按需裁剪。
- **零外部素材。** 几何体、程序贴图与 GLSL 着色器全部运行时生成，不拉取外部文件。
- **实时调参。** 通过 `fx.setOptions(...)` 调节配色、尺寸、速度、细节、密度、数量或散布范围。
- **清晰生命周期。** 提供 `update(dt)`、`hit()`、`stop()`、`reset()`、`seek()` 与 `dispose()`，不接管你的主循环、伤害或碰撞。
- **附带类型。** 每款特效均在 `types/` 提供对应的 `.d.ts` 声明文件。

## 负载分级

[docs/CATALOG.md](./docs/CATALOG.md) 逐款注明来源：`28` 款 RTX 3090 1080p 三轮正式 P95 实测、`60` 款快测、`11` 款估算／指派、`1` 款待评测（轻量 58 · 标准 39 · 较高负载 2）。

## 许可协议

本仓库所有公开代码与特效采用 [MIT 协议](./LICENSE)，免费商用、修改与再分发。第三方声明见 [NOTICE.md](./NOTICE.md)。

[00gamedevs.com](https://00gamedevs.com/en/) · [3D 物件](https://00gamedevs.com/en/objects/) · [Shader](https://00gamedevs.com/en/shaders/) · [提需求](https://github.com/00vchannel/00GameDevs-VFX-Library/issues/new?template=effect-request.yml) · [@00GameDevs](https://x.com/00GameDevs) · [Threads](https://www.threads.com/@00vchannel) · [llms.txt](https://00gamedevs.com/llms.txt)
