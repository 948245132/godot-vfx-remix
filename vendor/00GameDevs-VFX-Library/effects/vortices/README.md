# vortices. (4)

[all effects](../README.md) · [full catalog](../../docs/CATALOG.md) · [integration](../../docs/INTEGRATION.md) · [live gallery](https://00gamedevs.com/en/)

<table>
  <tr>
    <td width="25%" align="center" valign="top"><a href="https://00gamedevs.com/en/effects/wind-vortex/"><img src="../../assets/thumbs/wind-vortex.webp" alt="leaf-swept vortex" width="210"></a><br><strong><a href="https://00gamedevs.com/en/effects/wind-vortex/">leaf-swept vortex</a></strong><br><sub><a href="./wind-vortex.js">code</a> · medium</sub></td>
    <td width="25%" align="center" valign="top"><a href="https://00gamedevs.com/en/effects/dust-devil/"><img src="../../assets/thumbs/dust-devil.webp" alt="sand-swept vortex" width="210"></a><br><strong><a href="https://00gamedevs.com/en/effects/dust-devil/">sand-swept vortex</a></strong><br><sub><a href="./dust-devil.js">code</a> · low</sub></td>
    <td width="25%" align="center" valign="top"><a href="https://00gamedevs.com/en/effects/fire-vortex/"><img src="../../assets/thumbs/fire-vortex.webp" alt="flame-swept vortex" width="210"></a><br><strong><a href="https://00gamedevs.com/en/effects/fire-vortex/">flame-swept vortex</a></strong><br><sub><a href="./fire-vortex.js">code</a> · medium</sub></td>
    <td width="25%" align="center" valign="top"><a href="https://00gamedevs.com/en/effects/energy-vortex/"><img src="../../assets/thumbs/energy-vortex.webp" alt="runic ring vortex" width="210"></a><br><strong><a href="https://00gamedevs.com/en/effects/energy-vortex/">runic ring vortex</a></strong><br><sub><a href="./energy-vortex.js">code</a> · low</sub></td>
  </tr>
</table>

## files and install.

| effect | file | load | hook | copy standalone file |
|---|---|---|---|---|
| [leaf-swept vortex](https://00gamedevs.com/en/effects/wind-vortex/) | [`wind-vortex.js`](./wind-vortex.js) | medium (quick) | `scene.add` | `npx github:00vchannel/00GameDevs-VFX-Library add wind-vortex` |
| [sand-swept vortex](https://00gamedevs.com/en/effects/dust-devil/) | [`dust-devil.js`](./dust-devil.js) | low (quick) | `scene.add` | `npx github:00vchannel/00GameDevs-VFX-Library add dust-devil` |
| [flame-swept vortex](https://00gamedevs.com/en/effects/fire-vortex/) | [`fire-vortex.js`](./fire-vortex.js) | medium (quick) | `scene.add` | `npx github:00vchannel/00GameDevs-VFX-Library add fire-vortex` |
| [runic ring vortex](https://00gamedevs.com/en/effects/energy-vortex/) | [`energy-vortex.js`](./energy-vortex.js) | low (quick) | `scene.add` | `npx github:00vchannel/00GameDevs-VFX-Library add energy-vortex` |

import from the installed package:

```js
import createVFX from '00gamedevs-vfx/effects/vortices/wind-vortex';
// short alias also works: '00gamedevs-vfx/effects/wind-vortex'
```
