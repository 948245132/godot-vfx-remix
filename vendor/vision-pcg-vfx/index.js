// Vision PCG exported VFX loader & Three.js runtime adapter
// Assets exported from https://visionpcg.com/vfx under Vision PCG Asset License
import { effects, effectIds } from './catalog.js';
export { effects, effectIds };

const loaders = {
  "vpcg-fire-missile": () => import("./effects/fire-missile.js"),
  "vpcg-frost-missile": () => import("./effects/frost-missile.js"),
  "vpcg-lightning-missile": () => import("./effects/lightning-missile.js"),
  "vpcg-water-missile": () => import("./effects/water-missile.js"),
  "vpcg-light-missile": () => import("./effects/light-missile.js"),
  "vpcg-shadow-missile": () => import("./effects/shadow-missile.js"),
  "vpcg-fire-beam": () => import("./effects/fire-beam.js"),
  "vpcg-frost-beam": () => import("./effects/frost-beam.js"),
  "vpcg-lightning-beam": () => import("./effects/lightning-beam.js"),
  "vpcg-water-beam": () => import("./effects/water-beam.js"),
  "vpcg-light-beam": () => import("./effects/light-beam.js"),
  "vpcg-shadow-beam": () => import("./effects/shadow-beam.js"),
  "vpcg-fire-blast": () => import("./effects/fire-blast.js"),
  "vpcg-frost-blast": () => import("./effects/frost-blast.js"),
  "vpcg-lightning-blast": () => import("./effects/lightning-blast.js"),
  "vpcg-water-blast": () => import("./effects/water-blast.js"),
  "vpcg-light-blast": () => import("./effects/light-blast.js"),
  "vpcg-shadow-blast": () => import("./effects/shadow-blast.js"),
  "vpcg-fire-aura": () => import("./effects/fire-aura.js"),
  "vpcg-frost-aura": () => import("./effects/frost-aura.js"),
  "vpcg-lightning-aura": () => import("./effects/lightning-aura.js"),
  "vpcg-water-aura": () => import("./effects/water-aura.js"),
  "vpcg-light-aura": () => import("./effects/light-aura.js"),
  "vpcg-shadow-aura": () => import("./effects/shadow-aura.js"),
  "vpcg-fire-wall": () => import("./effects/fire-wall.js"),
  "vpcg-frost-wall": () => import("./effects/frost-wall.js"),
  "vpcg-lightning-wall": () => import("./effects/lightning-wall.js"),
  "vpcg-water-wall": () => import("./effects/water-wall.js"),
  "vpcg-light-wall": () => import("./effects/light-wall.js"),
  "vpcg-shadow-wall": () => import("./effects/shadow-wall.js"),
  "vpcg-fire-core": () => import("./effects/fire-core.js"),
  "vpcg-frost-core": () => import("./effects/frost-core.js"),
  "vpcg-lightning-core": () => import("./effects/lightning-core.js"),
  "vpcg-water-core": () => import("./effects/water-core.js"),
  "vpcg-light-core": () => import("./effects/light-core.js"),
  "vpcg-shadow-core": () => import("./effects/shadow-core.js"),
  "vpcg-fire-charge": () => import("./effects/fire-charge.js"),
  "vpcg-frost-charge": () => import("./effects/frost-charge.js"),
  "vpcg-lightning-charge": () => import("./effects/lightning-charge.js"),
  "vpcg-water-charge": () => import("./effects/water-charge.js"),
  "vpcg-light-charge": () => import("./effects/light-charge.js"),
  "vpcg-shadow-charge": () => import("./effects/shadow-charge.js"),
};

const metaById = new Map(effects.map((e) => [e.id, e]));

function configureInstanceForPreview(fx, spellClass) {
  if (spellClass === 'missile') {
    fx.setStationary?.(true);
    fx.setPosition?.(0, 1.0, 0);
    fx.setDirection?.(0, 0, 1);
  } else if (spellClass === 'beam') {
    fx.setEndpoints?.(-2.4, 1.0, 0, 2.4, 1.0, 0, true);
  } else if (spellClass === 'core' || spellClass === 'charge') {
    fx.setPosition?.(0, 1.1, 0);
  } else {
    fx.setPosition?.(0, 0, 0);
  }
}

export async function loadVisionPcgEffect(id) {
  const loader = Object.hasOwn(loaders, id) ? loaders[id] : undefined;
  if (!loader) throw new Error(`Unknown Vision PCG VFX id: "${id}"`);
  const rawMod = await loader();
  const meta = metaById.get(id);
  const spellClass = meta?.spellClass || 'missile';
  const duration = meta?.duration || 3.0;

  function wrappedCreate(options = {}) {
    const fx = rawMod.default(options);
    configureInstanceForPreview(fx, spellClass);
    const origReset = fx.reset;
    const origHit = fx.hit;
    return {
      ...fx,
      duration,
      reset() {
        origReset?.();
        configureInstanceForPreview(fx, spellClass);
      },
      hit(pos, normal) {
        if (spellClass === 'blast') {
          fx.trigger?.(0, 0, 0);
        } else if (spellClass === 'missile') {
          origHit?.(pos || [0, 1.0, 0], normal || [0, 1, 0]);
        } else {
          origHit?.(pos, normal);
        }
      },
      get finished() {
        return fx.finished;
      },
    };
  }

  return {
    ...rawMod,
    default: wrappedCreate,
    preset: { duration },
  };
}
