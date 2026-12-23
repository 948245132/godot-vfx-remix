<a href="https://00gamedevs.com/en/"><img src="./assets/hero-montage.gif" alt="00gamedevs 100+ procedural 3d vfx for three.js" width="100%"></a>

# 00gamedevs vfx.

100+ procedural 3d visual effects for three.js, every one a small piece of code. no png textures, no glb models, no runtime dependencies — just javascript and shaders you can tweak live or drop straight into a game.

currently **100 effects** across 10 folders in [`effects/`](./effects/), with typescript types and gpu load ratings.

[open the gallery](https://00gamedevs.com/en/) · [browse effects](./effects/) · [visual catalog](./docs/CATALOG.md) · [use one](#use-one) · [range](#range) · [how it works](#how-it-works) · [load](#load) · [license](./LICENSE)

english · [繁體中文](./README.zh-TW.md) · [简体中文](./README.zh-CN.md) · [日本語](./README.ja.md)

## what's in it.

every category lives in its own folder under [`effects/`](./effects/) with a visual thumbnail grid inside:

| folder | count | examples |
|---|---|---|
| [projectiles/](./effects/projectiles/) | 10 | [blazing fireball](https://00gamedevs.com/en/effects/fireball/), [golden-bladed lightning arrow](https://00gamedevs.com/en/effects/electric-magic-arrow-strike/), [flame magic bolt](https://00gamedevs.com/en/effects/flame-magic-bolt/), [plasma dart](https://00gamedevs.com/en/effects/plasma-bolt/) |
| [beams/](./effects/beams/) | 11 | [dark annihilation beam](https://00gamedevs.com/en/effects/dark-annihilation-beam/), [threadwoven beam](https://00gamedevs.com/en/effects/continuous-beam/), [ringpulse ray](https://00gamedevs.com/en/effects/pulse-beam/), [charged light cannon](https://00gamedevs.com/en/effects/charged-beam/) |
| [area/](./effects/area/) | 45 | [precision sword rain](https://00gamedevs.com/en/effects/precision-sword-rain/), [golden chain rain](https://00gamedevs.com/en/effects/golden-chain-rain/), [darkchain sigil rupture](https://00gamedevs.com/en/effects/darkchain-detonation/), [rift-shattering slashes](https://00gamedevs.com/en/effects/dimensional-rend/) |
| [explosions/](./effects/explosions/) | 17 | [stellar explosion magic](https://00gamedevs.com/en/effects/stellar-explosion/), [fireworks bloom](https://00gamedevs.com/en/effects/fireworks-bloom/), [billowing airburst](https://00gamedevs.com/en/effects/billowing-airburst/), [white-hot fireburst](https://00gamedevs.com/en/effects/fire-explosion/) |
| [vortices/](./effects/vortices/) | 4 | [leaf-swept vortex](https://00gamedevs.com/en/effects/wind-vortex/), [sand-swept vortex](https://00gamedevs.com/en/effects/dust-devil/), [flame-swept vortex](https://00gamedevs.com/en/effects/fire-vortex/), [runic ring vortex](https://00gamedevs.com/en/effects/energy-vortex/) |
| [smoke/](./effects/smoke/) | 5 | [interactive ground fog](https://00gamedevs.com/en/effects/interactive-ground-fog/), [billowing smoke column](https://00gamedevs.com/en/effects/smoke-column/), [ground-hugging mist](https://00gamedevs.com/en/effects/ground-fog/), [rising steam jet](https://00gamedevs.com/en/effects/steam-jet/) |
| [shields/](./effects/shields/) | 4 | [aegis weave](https://00gamedevs.com/en/effects/aegis-weave/), [crystal ice shield](https://00gamedevs.com/en/effects/ice-shield-study/), [prismatic crystal block](https://00gamedevs.com/en/effects/prism-parry/), [prismatic crystal bulwark](https://00gamedevs.com/en/effects/prism-guard/) |
| [portals/](./effects/portals/) | 1 | [gate of astral tracery](https://00gamedevs.com/en/effects/astral-gate/) |
| [environment/](./effects/environment/) | 1 | [windswept meadow](https://00gamedevs.com/en/effects/painterly-grass/) |
| [screen/](./effects/screen/) | 2 | [impact frame](https://00gamedevs.com/en/effects/impact-frame/), [impact frame 2](https://00gamedevs.com/en/effects/impact-frame-2/) |

all 100 effects with visual thumbnails and install commands: [docs/CATALOG.md](./docs/CATALOG.md).

## use one.

install the deduplicated package directly from github:

```bash
npm i github:00vchannel/00GameDevs-VFX-Library
```

import any effect by short name or category path and drop it into your scene:

```js
import * as THREE from 'three';
import createBlackHole from '00gamedevs-vfx/effects/black-hole';

const fx = createBlackHole({ size: 1.2, speed: 1.0 });
scene.add(fx.group);

// inside your existing animation loop:
fx.update(deltaSeconds);
renderer.render(scene, camera);

if (fx.finished) {
  scene.remove(fx.group);
  fx.dispose();
}
```

or copy a single self-contained `.js` file plus `.d.ts` types straight into your codebase with the zero-dependency cli:

```bash
npx github:00vchannel/00GameDevs-VFX-Library add fireball --dir ./src/vfx
npx github:00vchannel/00GameDevs-VFX-Library list --school fire
npx github:00vchannel/00GameDevs-VFX-Library search lightning
npx github:00vchannel/00GameDevs-VFX-Library info black-hole
```

cloned the repo? run `npm run preview` to open a minimal offline switcher for all 100 effects.

<details>
<summary>react three fiber</summary>

```jsx
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import createBlackHole from '00gamedevs-vfx/effects/black-hole';

export function BlackHoleEffect({ size = 1.2, speed = 1.0 }) {
  const fx = useMemo(() => createBlackHole({ size, speed }), []);
  useEffect(() => () => fx.dispose(), [fx]);
  useFrame((_, delta) => fx.update(Math.min(delta, 0.05)));
  return <primitive object={fx.group} />;
}
```

</details>

## range.

<img src="./assets/showcase-strip.gif" alt="stylized three.js vfx strip — slashes, tornado, flame shield, watercolor rose" width="100%">

from crisp cel-shaded slashes and optical lensing to thick volume flames and painterly blooms. weapon trails bind directly to a mesh with `attachWeapon(mesh, { base, tip })`, interactive ground fog follows custom terrain via `setTerrain(heightAt)`, and comic impact frames plug into `EffectComposer` before `OutputPass`.

full wiring details for every contract: [docs/INTEGRATION.md](./docs/INTEGRATION.md).

## how it works.

- **deduplicated cores.** all 100 effects share 38 procedural runtime modules in `runtime/` (~6 mb unpacked instead of 40+ mb of duplicated bundles) and tree-shake cleanly in vite, rollup, webpack, and esbuild.
- **zero asset pipeline.** meshes, ribbons, procedural data textures, and glsl shaders are synthesized at runtime. no pngs, no blender exports, no external fetches.
- **live parameters.** tint palettes and adjust size, speed, detail, density, quantity, or spread at runtime via `fx.setOptions(...)`.
- **your loop, your rules.** effects expose `update(dt)`, `hit()`, `stop()`, `reset()`, `seek()`, and `dispose()`. they never spawn hidden animation loops or touch damage, collisions, or camera shake.
- **render hooks where needed.** standard effects draw through plain `renderer.render`; glow and refraction effects expose `fx.render(renderer, scene, camera)`.
- **types included.** every effect ships with matching `.d.ts` declarations in `types/`, auto-resolved via `package.json`.

## load.

every effect carries a gpu load label in [docs/CATALOG.md](./docs/CATALOG.md). provenance is stated per effect: `28` formal 3-run desktop rtx 3090 1080p p95 benchmarks, `60` quick-measured, `11` estimated/assigned, and `1` unassessed.

- **low** (58) — rapid projectiles, frequent hits, multi-unit casts
- **medium** (39) — general skills, bursts, and combat loops
- **high** (2) — centerpiece ultimates and layered optical distortions

## license.

[mit](./LICENSE) for all code and effects in this repository — free for personal and commercial games, modification, and redistribution. attribution is optional. see [NOTICE.md](./NOTICE.md) for three.js notices and scope (website ui and branding on `00gamedevs.com` are not part of this repo).

[00gamedevs.com](https://00gamedevs.com/en/) · [3d objects](https://00gamedevs.com/en/objects/) · [shaders](https://00gamedevs.com/en/shaders/) · [request an effect](https://github.com/00vchannel/00GameDevs-VFX-Library/issues/new?template=effect-request.yml) · [@00GameDevs](https://x.com/00GameDevs) · [threads](https://www.threads.com/@00vchannel) · [llms.txt](https://00gamedevs.com/llms.txt)
