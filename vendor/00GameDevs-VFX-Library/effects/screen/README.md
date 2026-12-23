# screen effects. (2)

[all effects](../README.md) · [full catalog](../../docs/CATALOG.md) · [integration](../../docs/INTEGRATION.md) · [live gallery](https://00gamedevs.com/en/)

<table>
  <tr>
    <td width="25%" align="center" valign="top"><a href="https://00gamedevs.com/en/effects/impact-frame/"><img src="../../assets/thumbs/impact-frame.webp" alt="impact frame" width="210"></a><br><strong><a href="https://00gamedevs.com/en/effects/impact-frame/">impact frame</a></strong><br><sub><a href="./impact-frame.js">code</a> · high · composer</sub></td>
    <td width="25%" align="center" valign="top"><a href="https://00gamedevs.com/en/effects/impact-frame-2/"><img src="../../assets/thumbs/impact-frame-2.webp" alt="impact frame 2" width="210"></a><br><strong><a href="https://00gamedevs.com/en/effects/impact-frame-2/">impact frame 2</a></strong><br><sub><a href="./impact-frame-2.js">code</a> · high · fx.render</sub></td>
    <td width="25%"></td>
    <td width="25%"></td>
  </tr>
</table>

## files and install.

| effect | file | load | hook | copy standalone file |
|---|---|---|---|---|
| [impact frame](https://00gamedevs.com/en/effects/impact-frame/) | [`impact-frame.js`](./impact-frame.js) | high (p95) | `EffectComposer` | `npx github:00vchannel/00GameDevs-VFX-Library add impact-frame` |
| [impact frame 2](https://00gamedevs.com/en/effects/impact-frame-2/) | [`impact-frame-2.js`](./impact-frame-2.js) | high (p95) | `fx.render`* | `npx github:00vchannel/00GameDevs-VFX-Library add impact-frame-2` |

import from the installed package:

```js
import createVFX from '00gamedevs-vfx/effects/screen/impact-frame';
// short alias also works: '00gamedevs-vfx/effects/impact-frame'
```
