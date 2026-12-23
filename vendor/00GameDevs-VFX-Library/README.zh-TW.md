<a href="https://00gamedevs.com/zh-TW/"><img src="./assets/hero-montage.gif" alt="00GameDevs 100+ 款 Three.js 純程式碼 3D 特效" width="100%"></a>

# 00gamedevs vfx.

100+ 款純程式碼 Three.js 3D 特效，每一款都是一小段可獨立執行的程式。不用 PNG 貼圖、不用 GLB 模型、沒有額外執行期相依，直接放進網頁遊戲就能跑，也能在瀏覽器即時調參。

目前共 **100 款特效**，直接按 10 個分類收錄在 [`effects/`](./effects/) 資料夾，點進去就能看縮圖牆。

[線上預覽](https://00gamedevs.com/zh-TW/) · [瀏覽特效資料夾](./effects/) · [視覺總表](./docs/CATALOG.md) · [怎麼用](#怎麼用) · [風格範圍](#風格範圍) · [運作方式](#運作方式) · [負載分級](#負載分級) · [授權](./LICENSE)

[English](./README.md) · 繁體中文 · [简体中文](./README.zh-CN.md) · [日本語](./README.ja.md)

## 收錄內容

點進任一個分類資料夾即可直接看該類的實機縮圖牆與程式檔：

| 分類資料夾 | 數量 | 代表特效 |
|---|---|---|
| [投射物（projectiles/）](./effects/projectiles/) | 10 | [熾焰火球](https://00gamedevs.com/zh-TW/effects/fireball/)、[金刃雷矢](https://00gamedevs.com/zh-TW/effects/electric-magic-arrow-strike/)、[火焰魔法彈](https://00gamedevs.com/zh-TW/effects/flame-magic-bolt/)、[電漿尖矢](https://00gamedevs.com/zh-TW/effects/plasma-bolt/) |
| [鐳射光線（beams/）](./effects/beams/) | 11 | [黑暗死滅光](https://00gamedevs.com/zh-TW/effects/dark-annihilation-beam/)、[繞絲光束](https://00gamedevs.com/zh-TW/effects/continuous-beam/)、[環脈射線](https://00gamedevs.com/zh-TW/effects/pulse-beam/)、[蓄能光炮](https://00gamedevs.com/zh-TW/effects/charged-beam/) |
| [範圍特效（area/）](./effects/area/) | 45 | [精準劍雨](https://00gamedevs.com/zh-TW/effects/precision-sword-rain/)、[金鏈驟雨](https://00gamedevs.com/zh-TW/effects/golden-chain-rain/)、[闇鏈崩陣](https://00gamedevs.com/zh-TW/effects/darkchain-detonation/)、[裂空碎斬](https://00gamedevs.com/zh-TW/effects/dimensional-rend/) |
| [爆炸（explosions/）](./effects/explosions/) | 17 | [星辰爆裂魔法](https://00gamedevs.com/zh-TW/effects/stellar-explosion/)、[煙花綻放](https://00gamedevs.com/zh-TW/effects/fireworks-bloom/)、[烈焰空爆](https://00gamedevs.com/zh-TW/effects/billowing-airburst/)、[白熱炎爆](https://00gamedevs.com/zh-TW/effects/fire-explosion/) |
| [龍卷風（vortices/）](./effects/vortices/) | 4 | [捲葉風旋](https://00gamedevs.com/zh-TW/effects/wind-vortex/)、[飛砂風旋](https://00gamedevs.com/zh-TW/effects/dust-devil/)、[捲焰風旋](https://00gamedevs.com/zh-TW/effects/fire-vortex/)、[符環渦流](https://00gamedevs.com/zh-TW/effects/energy-vortex/) |
| [煙霧（smoke/）](./effects/smoke/) | 5 | [互動貼地霧](https://00gamedevs.com/zh-TW/effects/interactive-ground-fog/)、[湧升煙柱](https://00gamedevs.com/zh-TW/effects/smoke-column/)、[貼地薄霧](https://00gamedevs.com/zh-TW/effects/ground-fog/)、[沖天汽柱](https://00gamedevs.com/zh-TW/effects/steam-jet/) |
| [防禦（shields/）](./effects/shields/) | 4 | [織光護盾](https://00gamedevs.com/zh-TW/effects/aegis-weave/)、[冰晶護盾](https://00gamedevs.com/zh-TW/effects/ice-shield-study/)、[稜晶瞬擋](https://00gamedevs.com/zh-TW/effects/prism-parry/)、[稜晶護壁](https://00gamedevs.com/zh-TW/effects/prism-guard/) |
| [傳送（portals/）](./effects/portals/) | 1 | [星紋之門](https://00gamedevs.com/zh-TW/effects/astral-gate/) |
| [環境（environment/）](./effects/environment/) | 1 | [風拂草地](https://00gamedevs.com/zh-TW/effects/painterly-grass/) |
| [畫面效果（screen/）](./effects/screen/) | 2 | [衝擊幀](https://00gamedevs.com/zh-TW/effects/impact-frame/)、[衝擊幀 2](https://00gamedevs.com/zh-TW/effects/impact-frame-2/) |

全部 100 款的縮圖總表與安裝指令見 [docs/CATALOG.md](./docs/CATALOG.md)。

## 怎麼用

直接從 GitHub 安裝去重複套件（免帳號）：

```bash
npm i github:00vchannel/00GameDevs-VFX-Library
```

引入任一款特效放進場景：

```js
import * as THREE from 'three';
import createBlackHole from '00gamedevs-vfx/effects/black-hole';

const fx = createBlackHole({ size: 1.2, speed: 1.0 });
scene.add(fx.group);

// 在原本的動畫迴圈裡更新：
fx.update(deltaSeconds);
renderer.render(scene, camera);

if (fx.finished) {
  scene.remove(fx.group);
  fx.dispose();
}
```

也可以用免相依 CLI 直接複製單檔 `.js` 與 `.d.ts` 到你的專案裡：

```bash
npx github:00vchannel/00GameDevs-VFX-Library add fireball --dir ./src/vfx
npx github:00vchannel/00GameDevs-VFX-Library list --school fire
npx github:00vchannel/00GameDevs-VFX-Library search lightning
npx github:00vchannel/00GameDevs-VFX-Library info black-hole
```

把倉庫下載到本機後，執行 `npm run preview` 即可開啟精簡的離線測試頁快速切換全部 100 款特效。

## 風格範圍

<img src="./assets/showcase-strip.gif" alt="Three.js 風格化 3D 特效橫幅" width="100%">

從賽璐珞刀光、光學折射扭曲，到厚塗體積火焰與水彩花瓣皆以純程式生成。武器拖影可用 `attachWeapon(mesh, { base, tip })` 綁在角色武器上；互動地霧支援 `setTerrain(heightAt)` 貼合地形；漫畫衝擊幀可直接接進 `EffectComposer`。

各類特殊接法見 [docs/INTEGRATION.md](./docs/INTEGRATION.md)。

## 運作方式

- **共用去重複核心。** 全部 100 款特效共用 `runtime/` 內的 38 組底層模組（總計約 6 MB，不會重複打包到 40+ MB），支援 Vite、Rollup、Webpack 與 esbuild 按需裁剪。
- **零外部素材。** 網格、條帶、程序貼圖與 GLSL 著色器全部在執行期生成，不依賴外部圖片或模型。
- **即時調參。** 透過 `fx.setOptions(...)` 即可調整配色、大小、速度、細節、密度、數量或散布範圍。
- **不搶控制權。** 提供 `update(dt)`、`hit()`、`stop()`、`reset()`、`seek()` 與 `dispose()`，不自建隱藏迴圈，也不介入傷害、碰撞或鏡頭震動。
- **按需渲染掛鉤。** 一般特效走原本的 `renderer.render`；含專屬光暈或折射的款式提供 `fx.render(renderer, scene, camera)`。
- **附完整型別。** 每款特效皆在 `types/` 附對應 `.d.ts` 宣告檔，安裝後自動生效。

## 負載分級

每款特效於 [docs/CATALOG.md](./docs/CATALOG.md) 標註負載等級與量測來源：`28` 款 RTX 3090 1080p 三輪正式 P95 實測、`60` 款快測、`11` 款估算／指派、`1` 款待評測。

- **輕量**（58）— 常用投射物、高頻命中、多單位同時施放
- **標準**（39）— 一般技能、爆炸與戰鬥演出
- **較高負載**（2）— 重點大招與多層光學扭曲

## 授權

本倉庫所有程式碼與特效皆採 [MIT 授權](./LICENSE)，可免費商用、修改與再散布，不強制署名。第三方聲明與排除範圍見 [NOTICE.md](./NOTICE.md)（官網介面與品牌圖片不在此開源範圍內）。

[00gamedevs.com](https://00gamedevs.com/zh-TW/) · [3D 物件](https://00gamedevs.com/zh-TW/objects/) · [Shader](https://00gamedevs.com/zh-TW/shaders/) · [許願新特效](https://github.com/00vchannel/00GameDevs-VFX-Library/issues/new?template=effect-request.yml) · [@00GameDevs](https://x.com/00GameDevs) · [Threads](https://www.threads.com/@00vchannel) · [llms.txt](https://00gamedevs.com/llms.txt)
