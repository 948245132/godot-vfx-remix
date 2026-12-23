# smoke. (5)

[all effects](../README.md) · [full catalog](../../docs/CATALOG.md) · [integration](../../docs/INTEGRATION.md) · [live gallery](https://00gamedevs.com/en/)

<table>
  <tr>
    <td width="25%" align="center" valign="top"><a href="https://00gamedevs.com/en/effects/smoke-column/"><img src="../../assets/thumbs/smoke-column.webp" alt="billowing smoke column" width="210"></a><br><strong><a href="https://00gamedevs.com/en/effects/smoke-column/">billowing smoke column</a></strong><br><sub><a href="./smoke-column.js">code</a> · low</sub></td>
    <td width="25%" align="center" valign="top"><a href="https://00gamedevs.com/en/effects/ground-fog/"><img src="../../assets/thumbs/ground-fog.webp" alt="ground-hugging mist" width="210"></a><br><strong><a href="https://00gamedevs.com/en/effects/ground-fog/">ground-hugging mist</a></strong><br><sub><a href="./ground-fog.js">code</a> · low</sub></td>
    <td width="25%" align="center" valign="top"><a href="https://00gamedevs.com/en/effects/steam-jet/"><img src="../../assets/thumbs/steam-jet.webp" alt="rising steam jet" width="210"></a><br><strong><a href="https://00gamedevs.com/en/effects/steam-jet/">rising steam jet</a></strong><br><sub><a href="./steam-jet.js">code</a> · low</sub></td>
    <td width="25%" align="center" valign="top"><a href="https://00gamedevs.com/en/effects/smoke-puff/"><img src="../../assets/thumbs/smoke-puff.webp" alt="dispersing smoke puff" width="210"></a><br><strong><a href="https://00gamedevs.com/en/effects/smoke-puff/">dispersing smoke puff</a></strong><br><sub><a href="./smoke-puff.js">code</a> · low</sub></td>
  </tr>
  <tr>
    <td width="25%" align="center" valign="top"><a href="https://00gamedevs.com/en/effects/interactive-ground-fog/"><img src="../../assets/thumbs/interactive-ground-fog.webp" alt="interactive ground fog" width="210"></a><br><strong><a href="https://00gamedevs.com/en/effects/interactive-ground-fog/">interactive ground fog</a></strong><br><sub><a href="./interactive-ground-fog.js">code</a> · medium · fx.render</sub></td>
    <td width="25%"></td>
    <td width="25%"></td>
    <td width="25%"></td>
  </tr>
</table>

## files and install.

| effect | file | load | hook | copy standalone file |
|---|---|---|---|---|
| [billowing smoke column](https://00gamedevs.com/en/effects/smoke-column/) | [`smoke-column.js`](./smoke-column.js) | low (quick) | `scene.add` | `npx github:00vchannel/00GameDevs-VFX-Library add smoke-column` |
| [ground-hugging mist](https://00gamedevs.com/en/effects/ground-fog/) | [`ground-fog.js`](./ground-fog.js) | low (quick) | `scene.add` | `npx github:00vchannel/00GameDevs-VFX-Library add ground-fog` |
| [rising steam jet](https://00gamedevs.com/en/effects/steam-jet/) | [`steam-jet.js`](./steam-jet.js) | low (quick) | `scene.add` | `npx github:00vchannel/00GameDevs-VFX-Library add steam-jet` |
| [dispersing smoke puff](https://00gamedevs.com/en/effects/smoke-puff/) | [`smoke-puff.js`](./smoke-puff.js) | low (quick) | `scene.add` | `npx github:00vchannel/00GameDevs-VFX-Library add smoke-puff` |
| [interactive ground fog](https://00gamedevs.com/en/effects/interactive-ground-fog/) | [`interactive-ground-fog.js`](./interactive-ground-fog.js) | medium (est.) | `fx.render`* | `npx github:00vchannel/00GameDevs-VFX-Library add interactive-ground-fog` |

import from the installed package:

```js
import createVFX from '00gamedevs-vfx/effects/smoke/smoke-column';
// short alias also works: '00gamedevs-vfx/effects/smoke-column'
```
