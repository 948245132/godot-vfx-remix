# shields. (4)

[all effects](../README.md) · [full catalog](../../docs/CATALOG.md) · [integration](../../docs/INTEGRATION.md) · [live gallery](https://00gamedevs.com/en/)

<table>
  <tr>
    <td width="25%" align="center" valign="top"><a href="https://00gamedevs.com/en/effects/prism-guard/"><img src="../../assets/thumbs/prism-guard.webp" alt="prismatic crystal bulwark" width="210"></a><br><strong><a href="https://00gamedevs.com/en/effects/prism-guard/">prismatic crystal bulwark</a></strong><br><sub><a href="./prism-guard.js">code</a> · low</sub></td>
    <td width="25%" align="center" valign="top"><a href="https://00gamedevs.com/en/effects/prism-parry/"><img src="../../assets/thumbs/prism-parry.webp" alt="prismatic crystal block" width="210"></a><br><strong><a href="https://00gamedevs.com/en/effects/prism-parry/">prismatic crystal block</a></strong><br><sub><a href="./prism-parry.js">code</a> · low</sub></td>
    <td width="25%" align="center" valign="top"><a href="https://00gamedevs.com/en/effects/aegis-weave/"><img src="../../assets/thumbs/aegis-weave.webp" alt="aegis weave" width="210"></a><br><strong><a href="https://00gamedevs.com/en/effects/aegis-weave/">aegis weave</a></strong><br><sub><a href="./aegis-weave.js">code</a> · medium · fx.render</sub></td>
    <td width="25%" align="center" valign="top"><a href="https://00gamedevs.com/en/effects/ice-shield-study/"><img src="../../assets/thumbs/ice-shield-study.webp" alt="crystal ice shield" width="210"></a><br><strong><a href="https://00gamedevs.com/en/effects/ice-shield-study/">crystal ice shield</a></strong><br><sub><a href="./ice-shield-study.js">code</a> · medium · fx.render</sub></td>
  </tr>
</table>

## files and install.

| effect | file | load | hook | copy standalone file |
|---|---|---|---|---|
| [prismatic crystal bulwark](https://00gamedevs.com/en/effects/prism-guard/) | [`prism-guard.js`](./prism-guard.js) | low (quick) | `scene.add` | `npx github:00vchannel/00GameDevs-VFX-Library add prism-guard` |
| [prismatic crystal block](https://00gamedevs.com/en/effects/prism-parry/) | [`prism-parry.js`](./prism-parry.js) | low (quick) | `scene.add` | `npx github:00vchannel/00GameDevs-VFX-Library add prism-parry` |
| [aegis weave](https://00gamedevs.com/en/effects/aegis-weave/) | [`aegis-weave.js`](./aegis-weave.js) | medium (quick) | `fx.render`* | `npx github:00vchannel/00GameDevs-VFX-Library add aegis-weave` |
| [crystal ice shield](https://00gamedevs.com/en/effects/ice-shield-study/) | [`ice-shield-study.js`](./ice-shield-study.js) | medium (p95) | `fx.render`* | `npx github:00vchannel/00GameDevs-VFX-Library add ice-shield-study` |

import from the installed package:

```js
import createVFX from '00gamedevs-vfx/effects/shields/prism-guard';
// short alias also works: '00gamedevs-vfx/effects/prism-guard'
```
