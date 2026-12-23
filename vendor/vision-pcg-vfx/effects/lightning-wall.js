/*!
 * Lightning Wall (雷電之牆) — Vision PCG VFX Module
 * Generated with Vision PCG (https://visionpcg.com) by Vision Party (https://visionparty.io)
 *
 * VISION PCG ASSET LICENSE (https://visionpcg.com/license)
 * Free for personal, commercial, game development, and modified use.
 * Standalone asset / bundle resale is prohibited. Attribution is optional.
 *
 * Dependency: three (Three.js 0.187.0+ / WebGL2)
 * Zero external textures — procedural Canvas 2D sprites + custom GLSL shaders included.
 *
 * Quick Start:
 *   import * as THREE from "three";
 *   import { createLightningWallVfx, defaultOptions, recommendedBloom } from "./vision-pcg-vfx-lightning-wall.js";
 *
 *   const vfx = createLightningWallVfx();
 *   scene.add(vfx.group);
 *
 *   // Optional post-processing Bloom (matches Vision PCG Viewer):
 *   //   const bloomPass = new UnrealBloomPass(
 *   //     new THREE.Vector2(width, height),
 *   //     recommendedBloom.strength,
 *   //     recommendedBloom.radius,
 *   //     recommendedBloom.threshold
 *   //   );
 *
 *   // In your game loop:
 *   //   vfx.setPosition(x, y, z);
 *   //   vfx.update(deltaSeconds);
 *   // On collision:
 *   //   vfx.hit(hitPos, hitNormal);
 *   // Clean up when done:
 *   //   scene.remove(vfx.group);
 *   //   vfx.dispose();
 */

import * as THREE from "three";

const SPEC = {"schemaVersion":"1.0","id":"lightning-wall","name":"Lightning Wall","element":"lightning","recommendedMotion":"projectile","defaultScale":1,"bloom":{"strength":0.21,"radius":0.34,"threshold":0.78},"wall":{"style":"lightning","length":6.8,"height":4.1,"thickness":0.98,"flowSpeed":2.35,"coreColor":[0.97,0.96,1],"midColor":[0.52,0.38,1],"outerColor":[0.38,0.26,1],"lightIntensity":4.6,"lightRange":14},"emitters":[{"name":"LightningWallOzoneVapor","role":"smoke","enabled":true,"duration":5,"looping":true,"simulationSpace":"world","simulationSpeed":1,"maxParticles":90,"startDelay":0,"startLifetime":{"mode":3,"scalar":1.85,"minScalar":1.1},"startSpeed":{"mode":3,"scalar":0.75,"minScalar":0.25},"startSize":{"mode":3,"scalar":2.2,"minScalar":1.15},"startRotation":{"mode":3,"scalar":3.141592653589793,"minScalar":-3.141592653589793},"startColor":{"mode":2,"minColor":[0.15,0.11,0.34,0.28],"maxColor":[0.3,0.22,0.64,0.44]},"gravityModifier":{"mode":0,"scalar":-0.06,"minScalar":-0.06},"position":[0,1.845,0],"rotation":[0,0,0],"emission":{"enabled":true,"rateOverTime":{"mode":0,"scalar":18,"minScalar":18},"rateOverDistance":{"mode":0,"scalar":0,"minScalar":0},"bursts":[]},"shape":{"enabled":true,"type":"box","radius":0.5,"radiusThickness":1,"angle":18,"arc":360,"boxScale":[6.256,2.9519999999999995,0.85],"randomDirectionAmount":0.45},"colorOverLifetime":{"enabled":true,"gradient":{"mode":1,"minColor":[1,1,1,1],"maxColor":[1,1,1,1],"maxGradient":{"colorKeys":[{"time":0,"color":[0.44,0.32,0.88]},{"time":0.5,"color":[0.22,0.16,0.5]},{"time":1,"color":[0.09,0.06,0.24]}],"alphaKeys":[{"time":0,"alpha":0},{"time":0.2,"alpha":0.42},{"time":0.72,"alpha":0.22},{"time":1,"alpha":0}]}}},"sizeOverLifetime":{"enabled":true,"curve":{"mode":1,"scalar":1,"minScalar":1,"maxCurve":[{"time":0,"value":0.35,"inSlope":0,"outSlope":0},{"time":0.2,"value":1,"inSlope":0,"outSlope":0},{"time":0.75,"value":0.9,"inSlope":0,"outSlope":0},{"time":1,"value":0.15,"inSlope":0,"outSlope":0}]}},"velocityOverLifetime":{"enabled":true,"space":"world","x":{"mode":0,"scalar":0,"minScalar":0},"y":{"mode":3,"scalar":0.85,"minScalar":0.25},"z":{"mode":0,"scalar":0,"minScalar":0}},"forceOverLifetime":{"enabled":false,"x":{"mode":0,"scalar":0,"minScalar":0},"y":{"mode":0,"scalar":0,"minScalar":0},"z":{"mode":0,"scalar":0,"minScalar":0}},"limitVelocityOverLifetime":{"enabled":false,"limit":6,"dampen":0},"rotationOverLifetime":{"enabled":true,"angularVelocity":{"mode":3,"scalar":0.9,"minScalar":-0.9}},"noise":{"enabled":true,"strength":{"mode":0,"scalar":0.72,"minScalar":0.72},"frequency":1.4,"scrollSpeed":0.7},"textureSheet":{"enabled":false,"tilesX":1,"tilesY":1,"cycles":1},"renderer":{"renderMode":"billboard","lengthScale":1,"velocityScale":0,"material":{"name":"BlastCleanSmoke_lightning_wall","blendMode":"alpha","spriteKind":"smoke","textureName":"BlastCleanSmoke_lightning_wall","tintColor":[1,1,1,1],"brightness":0.66}}},{"name":"LightningWallSparks","role":"ember","enabled":true,"duration":5,"looping":true,"simulationSpace":"world","simulationSpeed":1,"maxParticles":240,"startDelay":0,"startLifetime":{"mode":3,"scalar":0.72,"minScalar":0.32},"startSpeed":{"mode":3,"scalar":4.4,"minScalar":1.4},"startSize":{"mode":3,"scalar":0.22,"minScalar":0.09},"startRotation":{"mode":3,"scalar":3.141592653589793,"minScalar":-3.141592653589793},"startColor":{"mode":2,"minColor":[0.54,0.4,1,0.88],"maxColor":[0.97,0.96,1,1]},"gravityModifier":{"mode":0,"scalar":1.35,"minScalar":1.35},"position":[0,1.886,0],"rotation":[0,0,0],"emission":{"enabled":true,"rateOverTime":{"mode":0,"scalar":92,"minScalar":92},"rateOverDistance":{"mode":0,"scalar":0,"minScalar":0},"bursts":[]},"shape":{"enabled":true,"type":"box","radius":0.5,"radiusThickness":1,"angle":18,"arc":360,"boxScale":[6.256,3.4439999999999995,0.85],"randomDirectionAmount":0.45},"colorOverLifetime":{"enabled":true,"gradient":{"mode":1,"minColor":[1,1,1,1],"maxColor":[1,1,1,1],"maxGradient":{"colorKeys":[{"time":0,"color":[0.97,0.96,1]},{"time":0.4,"color":[0.55,0.4,1]},{"time":1,"color":[0.42,0.22,1]}],"alphaKeys":[{"time":0,"alpha":0},{"time":0.12,"alpha":1},{"time":0.7,"alpha":0.72},{"time":1,"alpha":0}]}}},"sizeOverLifetime":{"enabled":true,"curve":{"mode":1,"scalar":1,"minScalar":1,"maxCurve":[{"time":0,"value":0.35,"inSlope":0,"outSlope":0},{"time":0.2,"value":1,"inSlope":0,"outSlope":0},{"time":0.75,"value":0.9,"inSlope":0,"outSlope":0},{"time":1,"value":0.15,"inSlope":0,"outSlope":0}]}},"velocityOverLifetime":{"enabled":true,"space":"world","x":{"mode":0,"scalar":0,"minScalar":0},"y":{"mode":3,"scalar":2.45,"minScalar":0.45},"z":{"mode":0,"scalar":0,"minScalar":0}},"forceOverLifetime":{"enabled":false,"x":{"mode":0,"scalar":0,"minScalar":0},"y":{"mode":0,"scalar":0,"minScalar":0},"z":{"mode":0,"scalar":0,"minScalar":0}},"limitVelocityOverLifetime":{"enabled":false,"limit":6,"dampen":0},"rotationOverLifetime":{"enabled":false,"angularVelocity":{"mode":0,"scalar":0,"minScalar":0}},"noise":{"enabled":true,"strength":{"mode":0,"scalar":2.1,"minScalar":2.1},"frequency":2.8,"scrollSpeed":0.7},"textureSheet":{"enabled":false,"tilesX":1,"tilesY":1,"cycles":1},"renderer":{"renderMode":"stretchedBillboard","lengthScale":3.4,"velocityScale":0.18,"material":{"name":"lightning_wall_spark","blendMode":"additive","spriteKind":"lightning","textureName":"lightning_wall_spark","tintColor":[1,1,1,1],"brightness":1.25}}},{"name":"LightningWallIonMotes","role":"trail","enabled":true,"duration":5,"looping":true,"simulationSpace":"world","simulationSpeed":1,"maxParticles":160,"startDelay":0,"startLifetime":{"mode":3,"scalar":0.55,"minScalar":0.22},"startSpeed":{"mode":3,"scalar":1.65,"minScalar":0.45},"startSize":{"mode":3,"scalar":0.32,"minScalar":0.14},"startRotation":{"mode":3,"scalar":3.141592653589793,"minScalar":-3.141592653589793},"startColor":{"mode":2,"minColor":[0.58,0.44,1,0.78],"maxColor":[0.97,0.96,1,0.98]},"gravityModifier":{"mode":0,"scalar":0,"minScalar":0},"position":[0,2.05,0],"rotation":[0,0,0],"emission":{"enabled":true,"rateOverTime":{"mode":0,"scalar":56,"minScalar":56},"rateOverDistance":{"mode":0,"scalar":0,"minScalar":0},"bursts":[]},"shape":{"enabled":true,"type":"box","radius":0.5,"radiusThickness":1,"angle":18,"arc":360,"boxScale":[6.13088,3.484999999999999,0.65],"randomDirectionAmount":0.45},"colorOverLifetime":{"enabled":true,"gradient":{"mode":1,"minColor":[1,1,1,1],"maxColor":[1,1,1,1],"maxGradient":{"colorKeys":[{"time":0,"color":[0.97,0.96,1]},{"time":0.45,"color":[0.55,0.4,1]},{"time":1,"color":[0.42,0.22,1]}],"alphaKeys":[{"time":0,"alpha":0},{"time":0.15,"alpha":0.95},{"time":0.75,"alpha":0.45},{"time":1,"alpha":0}]}}},"sizeOverLifetime":{"enabled":true,"curve":{"mode":1,"scalar":1,"minScalar":1,"maxCurve":[{"time":0,"value":0.35,"inSlope":0,"outSlope":0},{"time":0.2,"value":1,"inSlope":0,"outSlope":0},{"time":0.75,"value":0.9,"inSlope":0,"outSlope":0},{"time":1,"value":0.15,"inSlope":0,"outSlope":0}]}},"velocityOverLifetime":{"enabled":false,"space":"world","x":{"mode":0,"scalar":0,"minScalar":0},"y":{"mode":0,"scalar":0,"minScalar":0},"z":{"mode":0,"scalar":0,"minScalar":0}},"forceOverLifetime":{"enabled":false,"x":{"mode":0,"scalar":0,"minScalar":0},"y":{"mode":0,"scalar":0,"minScalar":0},"z":{"mode":0,"scalar":0,"minScalar":0}},"limitVelocityOverLifetime":{"enabled":false,"limit":6,"dampen":0},"rotationOverLifetime":{"enabled":false,"angularVelocity":{"mode":0,"scalar":0,"minScalar":0}},"noise":{"enabled":true,"strength":{"mode":0,"scalar":1.6,"minScalar":1.6},"frequency":3.1,"scrollSpeed":0.7},"textureSheet":{"enabled":false,"tilesX":1,"tilesY":1,"cycles":1},"renderer":{"renderMode":"billboard","lengthScale":1,"velocityScale":0,"material":{"name":"lightning_wall_ion","blendMode":"additive","spriteKind":"spark","textureName":"lightning_wall_ion","tintColor":[1,1,1,1],"brightness":1.1}}}],"lights":[]};

export const defaultOptions = {
  "scale": 100,
  "speed": 100,
  "flightSpeed": 100,
  "hueShift": 0,
  "saturation": 108,
  "glow": 112,
  "bloom": 40,
  "coreSize": 100,
  "trailDensity": 100,
  "smokeDensity": 100,
  "emberDensity": 100,
  "density": 100,
  "lifetime": 100,
  "turbulence": 28
};

export function getRecommendedBloom(options = defaultOptions) {
  const bloomPct = options && options.bloom != null ? options.bloom : (defaultOptions.bloom ?? 40);
  return {
    strength: SPEC.bloom.strength * (bloomPct / 100),
    radius: SPEC.bloom.radius,
    threshold: SPEC.bloom.threshold,
  };
}

export const recommendedBloom = getRecommendedBloom(defaultOptions);

// ---------------------------------------------------------------------------
// Procedural Canvas 2D Sprite Generator (zero external texture assets)
// ---------------------------------------------------------------------------
const _spriteCache = new Map();

function _hash2d(x, y, seed) {
  const h = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return h - Math.floor(h);
}

function _valueNoise(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = _hash2d(ix, iy, seed);
  const b = _hash2d(ix + 1, iy, seed);
  const c = _hash2d(ix, iy + 1, seed);
  const d = _hash2d(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function _fbm(x, y, seed, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * _valueNoise(x * freq, y * freq, seed + i * 19.3);
    freq *= 2.03;
    amp *= 0.5;
  }
  return sum;
}

function _themeColors(theme) {
  if (theme === "fire") return { core: [255, 250, 226], mid: [255, 178, 38], outer: [212, 48, 6] };
  if (theme === "frost") return { core: [238, 250, 255], mid: [148, 214, 248], outer: [52, 128, 206] };
  if (theme === "lightning") return { core: [248, 252, 255], mid: [152, 176, 255], outer: [96, 62, 244] };
  if (theme === "water") return { core: [236, 254, 255], mid: [72, 224, 234], outer: [18, 152, 178] };
  if (theme === "light") return { core: [255, 253, 242], mid: [255, 220, 132], outer: [234, 152, 44] };
  if (theme === "shadow") return { core: [216, 198, 248], mid: [112, 54, 224], outer: [30, 10, 82] };
  if (theme === "arcane") return { core: [252, 236, 255], mid: [204, 108, 255], outer: [108, 28, 218] };
  if (theme === "life") return { core: [242, 255, 235], mid: [118, 238, 92], outer: [24, 152, 58] };
  return { core: [255, 255, 255], mid: [230, 238, 255], outer: [160, 185, 220] };
}

const _IMPACT_PALETTE = null;
const _DISTORTION_CFG = null;
const _EXPORT_CORE_INTENSITY = 1.05;

function _resolveVariant(kind, hint) {
  const s = String(hint || "").toLowerCase();
  if (/blastcleansmoke|clean[_ ]?smoke/.test(s)) return "cleanSmoke";
  if (/fire_core|firecore/.test(s)) return "fireCore";
  if (/frost_core|frostcore|frosttwinkle|frost_twinkle/.test(s)) return "frostCore";
  if (/snowflake/.test(s)) return "iceCrystals";
  if (/spike/.test(s)) return "spike";
  if (/tentacl/.test(s)) return "tentacle";
  if (/shadow_globule|shadowglobule/.test(s)) return "shadowGlobule";
  if (/shadow_wisp|shadowwisp/.test(s)) return "shadowWisp";
  if (/mothball/.test(s)) return "mothball";
  if (/water[_ ]?stream/.test(s)) return "waterStream";
  if (/water[_ ]?mist|bubble/.test(s)) return "waterMist";
  if (/water[_ ]?globule/.test(s)) return "waterGlobule";
  if (/droplets/.test(s)) return "droplets";
  if (/water[_ ]?bead|water[_ ]?drop/.test(s)) return "waterBead";
  if (/splash/.test(s)) return "splash";
  if (/powder/.test(s)) return "powder";
  if (/lensflare/.test(s)) return "opticalFlare";
  if (/lightning.*arc|arc.*2x2|bolt/.test(s)) return "lightningArc";
  if (/lightning.*ball|lightning.*orb/.test(s) || kind === "lightning") return "lightningBall";
  if (/^glow01\b|\bglow01\b|smallglow01/.test(s)) return "softHalo";
  return kind;
}

function _paintOrb(ctx, size, pal) {
  const half = size / 2;
  const g = ctx.createRadialGradient(half, half, 0, half, half, half);
  g.addColorStop(0.0, `rgba(${pal.core[0]},${pal.core[1]},${pal.core[2]},1)`);
  g.addColorStop(0.22, `rgba(${pal.core[0]},${pal.core[1]},${pal.core[2]},0.96)`);
  g.addColorStop(0.38, `rgba(${pal.mid[0]},${pal.mid[1]},${pal.mid[2]},0.86)`);
  g.addColorStop(0.56, `rgba(${pal.outer[0]},${pal.outer[1]},${pal.outer[2]},0.45)`);
  g.addColorStop(0.8, `rgba(${pal.outer[0]},${pal.outer[1]},${pal.outer[2]},0.1)`);
  g.addColorStop(1.0, `rgba(${pal.outer[0]},${pal.outer[1]},${pal.outer[2]},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
}

function _fractalPath(x0, y0, x1, y1, displace, depth, seed) {
  if (depth <= 0) return [[x0, y0], [x1, y1]];
  const mx = (x0 + x1) * 0.5, my = (y0 + y1) * 0.5;
  const dx = x1 - x0, dy = y1 - y0, len = Math.max(1e-4, Math.hypot(dx, dy));
  const jitter = (_hash2d(mx * 0.13 + depth, my * 0.17 + seed, seed) - 0.5) * 2 * displace;
  const px = mx + (-dy / len) * jitter, py = my + (dx / len) * jitter;
  return _fractalPath(x0, y0, px, py, displace * 0.54, depth - 1, seed + 13.7).concat(
    _fractalPath(px, py, x1, y1, displace * 0.54, depth - 1, seed + 29.3).slice(1),
  );
}

function _getSprite(kind, hint, element) {
  const theme = element || "neutral";
  const variant = _resolveVariant(kind, hint);
  const isOcean = /ocean|turquoise|seafoam/i.test(String(hint || ""));
  const key = variant + ":" + theme + (isOcean ? ":ocean" : "");
  const cached = _spriteCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const half = size / 2;
  const pal = _themeColors(theme);
  const _oceanPal = { core: [236, 254, 255], mid: [52, 232, 214], outer: [10, 158, 152] };

  if (variant === "fireCore") {
    const p = _themeColors("fire");
    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = (x / size) * 2 - 1, ny = (y / size) * 2 - 1, r = Math.hypot(nx, ny);
        const wx = _fbm(nx * 2.4 + 1.3, ny * 2.4 + 4.2, 17, 4) - 0.5;
        const wy = _fbm(nx * 2.4 + 7.1, ny * 2.4 + 2.4, 31, 4) - 0.5;
        const turb = _fbm((nx + wx * 0.32) * 3.6 + 3.0, (ny + wy * 0.32) * 3.6 + 1.8, 59, 4);
        const warpR = Math.max(0, r + (turb - 0.48) * 0.18 * Math.min(1, r * 1.2));
        const falloff = Math.max(0, 1 - warpR / 0.94);
        const coreHot = Math.pow(Math.max(0, 1 - warpR / 0.48), 1.65);
        const intensity = Math.min(1, coreHot * 1.18 + Math.pow(falloff, 2.55) * (0.5 + 0.45 * turb));
        let cr, cg, cb;
        if (intensity > 0.62) {
          const k = (intensity - 0.62) / 0.38;
          cr = p.mid[0] + (p.core[0] - p.mid[0]) * k;
          cg = p.mid[1] + (p.core[1] - p.mid[1]) * k;
          cb = p.mid[2] + (p.core[2] - p.mid[2]) * k;
        } else {
          const k = intensity / 0.62;
          cr = p.outer[0] + (p.mid[0] - p.outer[0]) * k;
          cg = p.outer[1] + (p.mid[1] - p.outer[1]) * k;
          cb = p.outer[2] + (p.mid[2] - p.outer[2]) * k;
        }
        const idx = (y * size + x) * 4;
        data[idx] = Math.round(cr); data[idx + 1] = Math.round(cg); data[idx + 2] = Math.round(cb);
        data[idx + 3] = Math.round(Math.min(1, Math.pow(falloff, 3.0) * (0.76 + 0.28 * turb) + coreHot * 0.45) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  } else if (variant === "frostCore") {
    const p = _themeColors("frost");
    const halo = ctx.createRadialGradient(half, half, 0, half, half, half * 0.94);
    halo.addColorStop(0.0, `rgba(${p.core[0]},${p.core[1]},${p.core[2]},0.95)`);
    halo.addColorStop(0.28, `rgba(${p.mid[0]},${p.mid[1]},${p.mid[2]},0.72)`);
    halo.addColorStop(0.62, `rgba(${p.outer[0]},${p.outer[1]},${p.outer[2]},0.24)`);
    halo.addColorStop(1.0, `rgba(${p.outer[0]},${p.outer[1]},${p.outer[2]},0)`);
    ctx.fillStyle = halo; ctx.fillRect(0, 0, size, size);
    ctx.save(); ctx.translate(half, half);
    for (let i = 0; i < 9; i++) {
      const a0 = (i / 9) * Math.PI * 2 + (_hash2d(i, 1.3, 19) - 0.5) * 0.25;
      const a1 = ((i + 1) / 9) * Math.PI * 2 + (_hash2d(i + 1, 1.3, 19) - 0.5) * 0.25;
      const rOuter = half * (0.38 + _hash2d(i, 4.7, 33) * 0.34);
      const rMid = half * (0.22 + _hash2d(i, 8.2, 51) * 0.16);
      const aMid = (a0 + a1) * 0.5, bright = 0.5 + _hash2d(i, 2.9, 77) * 0.5;
      const g = ctx.createLinearGradient(0, 0, Math.cos(aMid) * rOuter, Math.sin(aMid) * rOuter);
      g.addColorStop(0, `rgba(255,255,255,${0.85 * bright})`);
      g.addColorStop(0.55, `rgba(${p.mid[0]},${p.mid[1]},${p.mid[2]},${0.65 * bright})`);
      g.addColorStop(1, `rgba(${p.outer[0]},${p.outer[1]},${p.outer[2]},0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a0) * rMid, Math.sin(a0) * rMid);
      ctx.lineTo(Math.cos(aMid) * rOuter, Math.sin(aMid) * rOuter); ctx.lineTo(Math.cos(a1) * rMid, Math.sin(a1) * rMid);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  } else if (variant === "flame") {
    const p = _themeColors(theme === "neutral" ? "fire" : theme);
    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = (x / size) * 2 - 1, ny = (y / size) * 2 - 1, r = Math.hypot(nx, ny);
        const wx = (_fbm(nx * 2.1 + 2.1, ny * 2.1 + 5.3, 13, 4) - 0.5) * 0.36;
        const wy = (_fbm(nx * 2.1 + 6.7, ny * 2.1 + 1.9, 27, 4) - 0.5) * 0.36;
        const n = _fbm((nx + wx) * 3.2 + 8.3, (ny + wy) * 3.2 + 5.2, 29, 4);
        const fine = _fbm((nx - wy) * 5.6 + 1.4, (ny + wx) * 5.6 + 3.9, 41, 3);
        const warpR = Math.max(0, r + (n - 0.48) * 0.32 * (0.25 + r * 0.7));
        const mask = Math.max(0, 1 - warpR / 0.94);
        const clamped = Math.min(1, Math.max(0, Math.pow(mask, 2.05) * (0.66 + 0.42 * n + 0.14 * fine)));
        let cr, cg, cb;
        if (clamped > 0.62) {
          const k = (clamped - 0.62) / 0.38;
          cr = p.mid[0] + (p.core[0] - p.mid[0]) * k;
          cg = p.mid[1] + (p.core[1] - p.mid[1]) * k;
          cb = p.mid[2] + (p.core[2] - p.mid[2]) * k;
        } else {
          const k = clamped / 0.62;
          cr = p.outer[0] + (p.mid[0] - p.outer[0]) * k;
          cg = p.outer[1] + (p.mid[1] - p.outer[1]) * k;
          cb = p.outer[2] + (p.mid[2] - p.outer[2]) * k;
        }
        const idx = (y * size + x) * 4;
        data[idx] = Math.round(cr); data[idx + 1] = Math.round(cg); data[idx + 2] = Math.round(cb);
        data[idx + 3] = Math.round(Math.min(1, Math.pow(mask, 2.35) * (0.76 + 0.34 * n)) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  } else if (variant === "splash") {
    const p = _themeColors(theme === "neutral" ? "water" : theme);
    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = (x / size) * 2 - 1, ny = (y / size) * 2 - 1, r = Math.hypot(nx, ny);
        const wx = (_fbm(nx * 2.2 + 1.4, ny * 2.2 + 6.1, 19, 3) - 0.5) * 0.36;
        const wy = (_fbm(nx * 2.2 + 5.2, ny * 2.2 + 2.3, 23, 3) - 0.5) * 0.36;
        const mist = _fbm((nx + wx) * 3.4 + 3.2, (ny + wy) * 3.4 + 1.7, 47, 4);
        const spray = _fbm(nx * 7.8 + 8.1, ny * 7.8 + 4.4, 79, 3);
        const radial = Math.max(0, 1 - r / 0.96);
        const filament = Math.max(0, mist * 1.05 - 0.16) * Math.pow(radial, 2.35);
        const foam = Math.pow(Math.max(0, spray * mist * 1.38 - 0.22), 1.4) * Math.pow(radial, 1.9);
        const density = Math.min(1, filament * 0.85 + foam * 0.72);
        if (density < 0.005) continue;
        const whiteMix = Math.min(1, foam * 1.4 + Math.max(0, mist - 0.55) * 1.2);
        const idx = (y * size + x) * 4;
        data[idx] = Math.round(Math.min(255, p.mid[0] * 0.82 + (p.core[0] - p.mid[0] * 0.82) * whiteMix));
        data[idx + 1] = Math.round(Math.min(255, p.mid[1] * 0.9 + (p.core[1] - p.mid[1] * 0.9) * whiteMix));
        data[idx + 2] = Math.round(Math.min(255, p.mid[2] + (p.core[2] - p.mid[2]) * whiteMix));
        data[idx + 3] = Math.round(Math.min(1, density * 0.85) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  } else if (variant === "cleanSmoke" || variant === "smoke" || variant === "cloud" || variant === "powder" || variant === "mothball") {
    const t = variant === "mothball" ? "shadow" : variant === "powder" ? (theme === "neutral" ? "frost" : theme) : theme;
    const p = _themeColors(t === "neutral" ? "fire" : t);
    const fiery = (variant === "smoke" || variant === "cloud") && (t === "fire" || t === "neutral");
    const isNeutralBase = variant === "cleanSmoke" || t === "shadow" || t === "frost";
    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = (x / size) * 2 - 1, ny = (y / size) * 2 - 1, r = Math.hypot(nx, ny);
        const wx = (_fbm(nx * 1.8 + 2.4, ny * 1.8 + 5.1, 43, 3) - 0.5) * 0.28;
        const wy = (_fbm(nx * 1.8 + 7.2, ny * 1.8 + 1.8, 49, 3) - 0.5) * 0.28;
        const cloud = _fbm((nx + wx) * 2.4 + 4.2, (ny + wy) * 2.4 + 6.7, 53, 4);
        const fine = _fbm(nx * 5.0 + 1.3, ny * 5.0 + 4.7, 57, 3);
        const radial = Math.max(0, 1 - r / 0.96);
        const wisp = Math.pow(radial, 2.4) * (0.34 + cloud * 0.62 + fine * 0.1);
        let cr, cg, cb, alpha;
        if (fiery) {
          const ember = Math.max(0, Math.pow(Math.max(0, 1 - r / 0.68), 1.9) * _fbm(nx * 5.8, ny * 5.8, 77, 3) - 0.18);
          const hot = Math.min(1, ember * 3.6);
          const shade = 135 + cloud * 95 + fine * 20;
          cr = Math.min(255, shade + hot * p.mid[0] * 0.95);
          cg = Math.min(255, shade * 0.96 + hot * p.mid[1] * 0.65);
          cb = Math.min(255, shade * 0.93 + hot * p.outer[2] * 0.4);
          alpha = Math.min(1, wisp * 0.88 + hot * 0.88);
        } else if (isNeutralBase) {
          const nv = 178 + cloud * 65 + fine * 12;
          cr = Math.min(255, nv);
          cg = Math.min(255, nv * (t === "frost" ? 1.02 : 0.98));
          cb = Math.min(255, nv * 1.06);
          alpha = Math.min(1, wisp * (t === "shadow" ? 0.9 : 0.82));
        } else {
          const k = Math.min(1, wisp * 1.3);
          cr = p.outer[0] + (p.core[0] - p.outer[0]) * k;
          cg = p.outer[1] + (p.core[1] - p.outer[1]) * k;
          cb = p.outer[2] + (p.core[2] - p.outer[2]) * k;
          alpha = Math.min(1, wisp * 0.8);
        }
        const idx = (y * size + x) * 4;
        data[idx] = Math.round(Math.min(255, cr));
        data[idx + 1] = Math.round(Math.min(255, cg));
        data[idx + 2] = Math.round(Math.min(255, cb));
        data[idx + 3] = Math.round(alpha * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  } else if (variant === "iceCrystals") {
    const p = _themeColors(theme === "neutral" ? "frost" : theme);
    const bed = ctx.createRadialGradient(half, half, 0, half, half, size * 0.42);
    bed.addColorStop(0, `rgba(${p.mid[0]},${p.mid[1]},${p.mid[2]},0.22)`);
    bed.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = bed; ctx.fillRect(0, 0, size, size);
    const shards = [
      [0.48, 0.48, 0.17, 0.09, 0.42, 1.0],
      [0.3, 0.36, 0.1, 0.055, -0.68, 0.86],
      [0.68, 0.56, 0.11, 0.05, 1.15, 0.9],
      [0.42, 0.72, 0.085, 0.045, 0.18, 0.78],
      [0.66, 0.28, 0.075, 0.04, -1.32, 0.82],
      [0.25, 0.64, 0.06, 0.038, 0.95, 0.72],
    ];
    for (const [sx, sy, srx, sry, rot, br] of shards) {
      ctx.save(); ctx.translate(sx * size, sy * size); ctx.rotate(rot);
      const rx = srx * size, ry = sry * size;
      const pts = [[-rx, -ry * 0.12], [-rx * 0.18, -ry], [rx * 0.88, -ry * 0.35], [rx, ry * 0.24], [-rx * 0.22, ry * 0.92]];
      const g = ctx.createLinearGradient(-rx, -ry, rx, ry);
      g.addColorStop(0, `rgba(${p.core[0]},${p.core[1]},${p.core[2]},${0.94 * br})`);
      g.addColorStop(0.55, `rgba(${p.mid[0]},${p.mid[1]},${p.mid[2]},${0.82 * br})`);
      g.addColorStop(1, `rgba(${p.outer[0]},${p.outer[1]},${p.outer[2]},${0.58 * br})`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${0.55 * br})`;
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[1][0], pts[1][1]); ctx.lineTo(pts[2][0] * 0.45, pts[2][1] * 0.2); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  } else if (variant === "spike") {
    const p = _themeColors(theme === "neutral" ? "frost" : theme);
    ctx.save(); ctx.translate(half, half);
    const g = ctx.createLinearGradient(0, -half * 0.92, 0, half * 0.88);
    g.addColorStop(0, `rgba(${p.core[0]},${p.core[1]},${p.core[2]},0.98)`);
    g.addColorStop(0.32, `rgba(${p.mid[0]},${p.mid[1]},${p.mid[2]},0.92)`);
    g.addColorStop(0.75, `rgba(${p.outer[0]},${p.outer[1]},${p.outer[2]},0.62)`);
    g.addColorStop(1, `rgba(${p.outer[0]},${p.outer[1]},${p.outer[2]},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -half * 0.92); ctx.lineTo(half * 0.14, -half * 0.34); ctx.lineTo(half * 0.19, -half * 0.04);
    ctx.lineTo(half * 0.09, half * 0.48); ctx.lineTo(0, half * 0.86); ctx.lineTo(-half * 0.11, half * 0.42);
    ctx.lineTo(-half * 0.17, -half * 0.12); ctx.lineTo(-half * 0.09, -half * 0.46); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.68)";
    ctx.beginPath(); ctx.moveTo(0, -half * 0.9); ctx.lineTo(half * 0.02, -half * 0.05); ctx.lineTo(-half * 0.02, half * 0.65); ctx.lineTo(-half * 0.15, -half * 0.12); ctx.lineTo(-half * 0.08, -half * 0.45); ctx.closePath(); ctx.fill();
    ctx.restore();
  } else if (variant === "lightningArc") {
    const p = _themeColors(theme === "neutral" ? "lightning" : theme);
    const drawBolt = (pts, w, a, col) => {
      ctx.strokeStyle = col; ctx.globalAlpha = a; ctx.lineWidth = w; ctx.lineCap = "butt"; ctx.lineJoin = "miter";
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
    };
    const m = _fractalPath(half, size * 0.04, half, size * 0.96, size * 0.16, 4, 17);
    const f1 = _fractalPath(m[4][0], m[4][1], m[4][0] + size * 0.24, m[4][1] + size * 0.22, size * 0.065, 3, 41);
    const f2 = _fractalPath(m[9][0], m[9][1], m[9][0] - size * 0.26, m[9][1] + size * 0.19, size * 0.06, 3, 73);
    const f3 = _fractalPath(m[12][0], m[12][1], m[12][0] + size * 0.16, m[12][1] + size * 0.14, size * 0.04, 2, 109);
    const all = [[m, 1], [f1, 0.62], [f2, 0.58], [f3, 0.42]];
    ctx.save();
    for (const [pts, w] of all) drawBolt(pts, size * 0.055 * w, 0.16, `rgb(${p.outer[0]},${p.outer[1]},${p.outer[2]})`);
    for (const [pts, w] of all) drawBolt(pts, size * 0.024 * w, 0.52, `rgb(${p.mid[0]},${p.mid[1]},${p.mid[2]})`);
    for (const [pts, w] of all) drawBolt(pts, size * 0.0095 * w, 1, `rgb(${p.core[0]},${p.core[1]},${p.core[2]})`);
    ctx.restore();
  } else if (variant === "lightningBall") {
    const p = _themeColors(theme === "neutral" ? "lightning" : theme);
    _paintOrb(ctx, size, p);
    ctx.save(); ctx.lineCap = "butt"; ctx.lineJoin = "miter";
    const angles = [0.18, 0.92, 1.85, 2.58, 3.42, 4.35, 5.18, 5.88];
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i], len = half * (0.58 + _hash2d(i, 3.3, 61) * 0.34);
      const pts = _fractalPath(half, half, half + Math.cos(a) * len, half + Math.sin(a) * len, size * 0.06, 3, 23 + i * 19);
      ctx.strokeStyle = `rgba(${p.mid[0]},${p.mid[1]},${p.mid[2]},0.48)`; ctx.lineWidth = size * 0.02;
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
      ctx.stroke();
      ctx.strokeStyle = `rgba(${p.core[0]},${p.core[1]},${p.core[2]},0.96)`; ctx.lineWidth = size * 0.008; ctx.stroke();
    }
    ctx.restore();
  } else if (variant === "waterMist") {
    const p = _themeColors(theme === "neutral" ? "water" : theme);
    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = (x / size) * 2 - 1, ny = (y / size) * 2 - 1, r = Math.hypot(nx, ny);
        const wx = (_fbm(nx * 2.0 + 1.6, ny * 2.0 + 4.8, 31, 3) - 0.5) * 0.34;
        const wy = (_fbm(nx * 2.0 + 6.1, ny * 2.0 + 2.1, 41, 3) - 0.5) * 0.34;
        const vapor = _fbm((nx + wx) * 2.6 + 2.9, (ny + wy) * 2.6 + 5.7, 53, 4);
        const radial = Math.max(0, 1 - r / 0.96);
        const density = Math.pow(radial, 2.55) * (0.32 + vapor * 0.68);
        if (density < 0.004) continue;
        const bright = Math.min(1, 0.45 + vapor * 0.55);
        const idx = (y * size + x) * 4;
        data[idx] = Math.round(Math.min(255, p.mid[0] * 0.78 + (p.core[0] - p.mid[0] * 0.78) * bright));
        data[idx + 1] = Math.round(Math.min(255, p.mid[1] * 0.88 + (p.core[1] - p.mid[1] * 0.88) * bright));
        data[idx + 2] = Math.round(Math.min(255, p.mid[2] + (p.core[2] - p.mid[2]) * bright));
        data[idx + 3] = Math.round(Math.min(1, density * 0.72) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  } else if (variant === "waterStream") {
    const p = isOcean ? _oceanPal : _themeColors(theme === "neutral" ? "water" : theme);
    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = (x / size) * 2 - 1, ny = (y / size) * 2 - 1;
        const wx = (_fbm(nx * 4.2 + 1.3, ny * 1.4 + 3.7, 17, 3) - 0.5) * 0.28;
        const strand = _fbm((nx + wx) * 5.8 + 4.1, ny * 1.7 + 2.2, 29, 4);
        const foamN = _fbm((nx + wx) * 9.5 + 8.3, ny * 2.8 + 6.4, 67, 3);
        const xEnv = Math.exp(-nx * nx * 6.8);
        const ySoft = Math.pow(Math.max(0, 1 - Math.abs(ny) / 0.96), 1.55);
        const ribbon = xEnv * ySoft * Math.max(0, strand * 1.25 - 0.22);
        const foam = xEnv * ySoft * Math.pow(Math.max(0, foamN * strand * 1.55 - 0.28), 1.5);
        const alpha = Math.min(1, ribbon * 0.82 + foam * 0.9);
        if (alpha < 0.005) continue;
        const whiteMix = Math.min(1, foam * 1.65 + Math.max(0, strand - 0.58) * 1.1);
        const idx = (y * size + x) * 4;
        data[idx] = Math.round(Math.min(255, p.outer[0] * 0.7 + (p.core[0] - p.outer[0] * 0.7) * whiteMix));
        data[idx + 1] = Math.round(Math.min(255, p.mid[1] * 0.86 + (p.core[1] - p.mid[1] * 0.86) * whiteMix));
        data[idx + 2] = Math.round(Math.min(255, p.mid[2] * 0.95 + (p.core[2] - p.mid[2] * 0.95) * whiteMix));
        data[idx + 3] = Math.round(alpha * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  } else if (variant === "waterBead") {
    const p = isOcean ? _oceanPal : _themeColors(theme === "neutral" ? "water" : theme);
    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = (x / size) * 2 - 1, ny = (y / size) * 2 - 1;
        const taper = 1 + Math.max(-0.42, Math.min(0.46, -ny * 0.44));
        const ex = (nx * taper) / 0.46, ey = (ny - 0.04) / 0.80;
        const d = Math.hypot(ex, ey);
        if (d >= 1.0) continue;
        const edgeFeather = Math.pow(Math.max(0, 1 - d * d), 1.35);
        const rim = Math.pow(Math.max(0, Math.min(1, d)), 1.9) * Math.max(0, 1 - d) * 3.0;
        const glint = Math.pow(Math.max(0, 1 - Math.hypot((ex + 0.16) * 1.6, (ey + 0.22) * 1.7)), 3.0);
        const deepMix = Math.max(0, 1 - d * 1.08);
        const idx = (y * size + x) * 4;
        data[idx] = Math.round(Math.min(255, p.outer[0] * 0.5 + p.mid[0] * (0.45 + 0.35 * (1 - deepMix)) + (p.core[0] - p.mid[0]) * Math.min(1, rim * 0.55 + glint * 1.25)));
        data[idx + 1] = Math.round(Math.min(255, p.outer[1] * 0.45 + p.mid[1] * (0.58 + 0.28 * (1 - deepMix)) + (p.core[1] - p.mid[1]) * Math.min(1, rim * 0.6 + glint * 1.2)));
        data[idx + 2] = Math.round(Math.min(255, p.outer[2] * 0.45 + p.mid[2] * (0.68 + 0.22 * (1 - deepMix)) + (p.core[2] - p.mid[2]) * Math.min(1, rim * 0.65 + glint * 1.1)));
        data[idx + 3] = Math.round(Math.min(1, edgeFeather * (0.58 + rim * 0.36 + glint * 0.45)) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  } else if (variant === "waterGlobule") {
    const p = isOcean ? _oceanPal : _themeColors(theme === "neutral" ? "water" : theme);
    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = (x / size) * 2 - 1, ny = (y / size) * 2 - 1;
        const w = (_fbm(nx * 2.2 + 3.4, ny * 2.2 + 1.8, 71, 3) - 0.5) * 0.14;
        const r = Math.hypot(nx * 1.06, ny * 0.96) + w;
        if (r >= 0.92) continue;
        const u = r / 0.92;
        const edgeFeather = Math.pow(Math.max(0, 1 - u * u), 1.45);
        const rim = Math.pow(u, 1.8) * Math.max(0, 1 - u) * 3.1;
        const glint = Math.pow(Math.max(0, 1 - Math.hypot((nx + 0.24) * 2.1, (ny + 0.26) * 2.1)), 2.8);
        const depth = Math.max(0, 1 - u * 0.95);
        const idx = (y * size + x) * 4;
        data[idx] = Math.round(Math.min(255, p.outer[0] * 0.35 + p.mid[0] * (0.42 + 0.35 * (1 - depth)) + (p.core[0] - p.mid[0]) * Math.min(1, rim * 0.52 + glint * 1.15)));
        data[idx + 1] = Math.round(Math.min(255, p.outer[1] * 0.35 + p.mid[1] * (0.56 + 0.3 * (1 - depth)) + (p.core[1] - p.mid[1]) * Math.min(1, rim * 0.58 + glint * 1.1)));
        data[idx + 2] = Math.round(Math.min(255, p.outer[2] * 0.4 + p.mid[2] * (0.66 + 0.24 * (1 - depth)) + (p.core[2] - p.mid[2]) * Math.min(1, rim * 0.62 + glint * 1.05)));
        data[idx + 3] = Math.round(Math.min(1, edgeFeather * (0.48 + rim * 0.38 + glint * 0.42)) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  } else if (variant === "droplets") {
    const p = isOcean ? _oceanPal : _themeColors(theme === "neutral" ? "water" : theme);
    for (let i = 0; i < 14; i++) {
      const cx = 0.24 + _hash2d(i, 1.7, 31) * 0.52;
      const cy = 0.14 + _hash2d(i, 4.3, 57) * 0.72;
      const rx = (0.012 + _hash2d(i, 7.1, 83) * 0.018) * size;
      const ry = rx * (2.1 + _hash2d(i, 9.7, 19) * 1.9);
      const a = 0.65 + _hash2d(i, 2.9, 43) * 0.35;
      ctx.save(); ctx.translate(cx * size, cy * size); ctx.scale(rx / ry, 1);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, ry);
      g.addColorStop(0.0, `rgba(255,255,255,${0.95 * a})`);
      g.addColorStop(0.42, `rgba(${p.core[0]},${p.core[1]},${p.core[2]},${0.82 * a})`);
      g.addColorStop(0.78, `rgba(${p.mid[0]},${p.mid[1]},${p.mid[2]},${0.32 * a})`);
      g.addColorStop(1.0, `rgba(${p.outer[0]},${p.outer[1]},${p.outer[2]},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, ry, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  } else if (variant === "tentacle") {
    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = (x / size) * 2 - 1, ny = (y / size) * 2 - 1, r = Math.hypot(nx, ny);
        const w1x = (_fbm(nx * 2.1 + 1.9, ny * 2.1 + 3.7, 37, 4) - 0.5) * 0.58;
        const w1y = (_fbm(nx * 2.1 + 6.4, ny * 2.1 + 1.3, 41, 4) - 0.5) * 0.58;
        const w2 = _fbm((nx + w1x) * 3.2 + 4.1, (ny + w1y) * 3.2 + 2.8, 53, 4);
        const fine = _fbm((nx - w1y) * 5.8 + 1.2, (ny + w1x) * 5.8 + 5.6, 67, 3);
        const core = Math.max(0, 1 - r / 0.44), radial = Math.max(0, 1 - r / 0.96);
        const ridge = 1 - Math.abs(w2 * 2 - 1);
        const tendrils = Math.pow(radial, 2.15) * (Math.pow(Math.max(0, w2 * 1.05 + fine * 0.18 - 0.14), 1.15) + Math.pow(ridge, 3.0) * 0.35);
        const alpha = Math.min(1, Math.pow(core, 1.15) * 0.92 + tendrils * 0.82);
        if (alpha < 0.004) continue;
        const rim = Math.min(1, Math.max(0, (r - 0.28) / 0.58)) * (0.42 + 0.58 * Math.pow(ridge, 1.6));
        const idx = (y * size + x) * 4;
        data[idx] = Math.round(14 + rim * 215);
        data[idx + 1] = Math.round(8 + rim * 120);
        data[idx + 2] = Math.round(28 + rim * 227);
        data[idx + 3] = Math.round(alpha * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  } else if (variant === "shadowWisp") {
    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = (x / size) * 2 - 1, ny = (y / size) * 2 - 1;
        const curl = (_fbm(nx * 2.4 + 3.1, ny * 1.6 + 1.9, 91, 3) - 0.5) * 0.26;
        const sx = nx + curl;
        const halfW = 0.25 + (1 - Math.max(-1, Math.min(1, ny))) * 0.14;
        const ax = Math.abs(sx) / halfW, ay = Math.abs(ny) / 0.94;
        if (ax >= 1.35 || ay >= 1.0) continue;
        const xFall = Math.exp(-ax * ax * 2.3);
        const yFall = Math.pow(Math.max(0, 1 - ay * ay), 1.45);
        const turb = _fbm(sx * 4.4 + 2.7, ny * 2.2 + 6.3, 107, 4);
        const vein = Math.pow(1 - Math.abs(turb * 2 - 1), 2.8);
        const alpha = Math.min(1, xFall * yFall * (0.48 + turb * 0.62) * 1.18);
        if (alpha < 0.004) continue;
        const edgeRim = Math.min(1, Math.max(0, ax - 0.42) * 1.15) * (0.55 + 0.45 * turb);
        const rimMix = Math.min(1, edgeRim * 0.85 + vein * 0.28);
        const idx = (y * size + x) * 4;
        data[idx] = Math.round(14 + rimMix * 172);
        data[idx + 1] = Math.round(5 + rimMix * 74);
        data[idx + 2] = Math.round(22 + rimMix * 218);
        data[idx + 3] = Math.round(alpha * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  } else if (variant === "shadowGlobule") {
    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = (x / size) * 2 - 1, ny = (y / size) * 2 - 1;
        const wx = (_fbm(nx * 2.4 + 2.1, ny * 2.4 + 5.7, 113, 4) - 0.5) * 0.52;
        const wy = (_fbm(nx * 2.4 + 6.8, ny * 2.4 + 1.4, 127, 4) - 0.5) * 0.52;
        const sx = nx + wx, sy = ny + wy;
        const r = Math.hypot(sx * 1.15, sy * 0.88);
        if (r >= 0.96) continue;
        const turb = _fbm(sx * 3.4 + 3.2, sy * 3.4 + 4.8, 139, 4);
        const alpha = Math.min(1, Math.pow(Math.max(0, 1 - r / 0.96), 1.85) * (0.55 + turb * 0.65) * 1.15);
        if (alpha < 0.004) continue;
        const wispGlow = Math.max(0, turb - 0.44) * 1.55 * (0.35 + 0.65 * Math.min(1, r * 1.15));
        const idx = (y * size + x) * 4;
        data[idx] = Math.round(14 + wispGlow * 184);
        data[idx + 1] = Math.round(5 + wispGlow * 80);
        data[idx + 2] = Math.round(22 + wispGlow * 224);
        data[idx + 3] = Math.round(alpha * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  } else if (variant === "softHalo") {
    const g = ctx.createRadialGradient(half, half, 0, half, half, half * 0.66);
    g.addColorStop(0.0, "rgba(175,132,255,0.42)");
    g.addColorStop(0.26, "rgba(122,74,235,0.2)");
    g.addColorStop(0.55, "rgba(68,34,198,0.065)");
    g.addColorStop(0.84, "rgba(40,18,148,0.015)");
    g.addColorStop(1.0, "rgba(25,8,110,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  } else if (variant === "opticalFlare" || variant === "star") {
    const bg = ctx.createRadialGradient(half, half, 0, half, half, half * 0.72);
    bg.addColorStop(0.0, `rgba(${pal.core[0]},${pal.core[1]},${pal.core[2]},0.95)`);
    bg.addColorStop(0.16, `rgba(${pal.mid[0]},${pal.mid[1]},${pal.mid[2]},0.55)`);
    bg.addColorStop(0.45, `rgba(${pal.outer[0]},${pal.outer[1]},${pal.outer[2]},0.14)`);
    bg.addColorStop(1.0, "rgba(0,0,0,0)");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, size, size);
    const ring = ctx.createRadialGradient(half, half, half * 0.24, half, half, half * 0.72);
    ring.addColorStop(0.0, "rgba(0,0,0,0)");
    ring.addColorStop(0.35, "rgba(130,205,255,0.035)");
    ring.addColorStop(0.5, `rgba(${pal.mid[0]},${pal.mid[1]},${pal.mid[2]},0.075)`);
    ring.addColorStop(0.68, "rgba(255,155,120,0.035)");
    ring.addColorStop(1.0, "rgba(0,0,0,0)");
    ctx.fillStyle = ring; ctx.fillRect(0, 0, size, size);
    ctx.save(); ctx.translate(half, half);
    const sLen = half * 0.96;
    const oS = ctx.createLinearGradient(-sLen, 0, sLen, 0);
    oS.addColorStop(0, "rgba(0,0,0,0)"); oS.addColorStop(0.22, "rgba(150,210,255,0.14)");
    oS.addColorStop(0.5, `rgba(${pal.mid[0]},${pal.mid[1]},${pal.mid[2]},0.62)`);
    oS.addColorStop(0.78, "rgba(255,180,120,0.14)"); oS.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = oS; ctx.beginPath(); ctx.ellipse(0, 0, sLen, size * 0.022, 0, 0, Math.PI * 2); ctx.fill();
    const iS = ctx.createLinearGradient(-sLen * 0.72, 0, sLen * 0.72, 0);
    iS.addColorStop(0, "rgba(255,255,255,0)"); iS.addColorStop(0.5, `rgba(${pal.core[0]},${pal.core[1]},${pal.core[2]},0.95)`); iS.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = iS; ctx.beginPath(); ctx.ellipse(0, 0, sLen * 0.72, size * 0.0085, 0, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 3; i++) {
      ctx.save(); ctx.rotate((i * Math.PI) / 3 + 0.22);
      const glLen = half * 0.44;
      const g = ctx.createLinearGradient(-glLen, 0, glLen, 0);
      g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, `rgba(${pal.core[0]},${pal.core[1]},${pal.core[2]},0.22)`); g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, glLen, size * 0.006, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  } else if (variant === "ring") {
    const g = ctx.createRadialGradient(half, half, half * 0.2, half, half, half);
    g.addColorStop(0.0, `rgba(${pal.outer[0]},${pal.outer[1]},${pal.outer[2]},0)`);
    g.addColorStop(0.45, `rgba(${pal.outer[0]},${pal.outer[1]},${pal.outer[2]},0.25)`);
    g.addColorStop(0.68, `rgba(${pal.core[0]},${pal.core[1]},${pal.core[2]},0.95)`);
    g.addColorStop(0.82, `rgba(${pal.mid[0]},${pal.mid[1]},${pal.mid[2]},0.45)`);
    g.addColorStop(1.0, `rgba(${pal.outer[0]},${pal.outer[1]},${pal.outer[2]},0)`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  } else {
    _paintOrb(ctx, size, pal);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _spriteCache.set(key, tex);
  return tex;
}

// ---------------------------------------------------------------------------
// Curve / Gradient Evaluators & Custom Billboard Shader
// ---------------------------------------------------------------------------
function _createRng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function _evalKeyframes(keys, t) {
  if (!keys || keys.length === 0) return 1;
  if (t <= keys[0].time) return keys[0].value;
  const last = keys[keys.length - 1];
  if (t >= last.time) return last.value;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (t >= a.time && t <= b.time) {
      const dt = Math.max(1e-6, b.time - a.time);
      const u = (t - a.time) / dt;
      const u2 = u * u;
      const u3 = u2 * u;
      return (
        (2 * u3 - 3 * u2 + 1) * a.value +
        (u3 - 2 * u2 + u) * a.outSlope * dt +
        (-2 * u3 + 3 * u2) * b.value +
        (u3 - u2) * b.inSlope * dt
      );
    }
  }
  return last.value;
}

function _evalCurve(c, t, r) {
  if (!c) return 0;
  if (c.mode === 0) return c.scalar;
  if (c.mode === 3) return c.minScalar + (c.scalar - c.minScalar) * r;
  if (c.mode === 1) return _evalKeyframes(c.maxCurve, t) * c.scalar;
  const lo = _evalKeyframes(c.minCurve, t) * c.scalar;
  const hi = _evalKeyframes(c.maxCurve, t) * c.scalar;
  return lo + (hi - lo) * r;
}

function _evalGradientKeys(g, t, out) {
  const cKeys = g.colorKeys;
  if (!cKeys || cKeys.length === 0) {
    out[0] = 1; out[1] = 1; out[2] = 1;
  } else if (t <= cKeys[0].time) {
    out[0] = cKeys[0].color[0]; out[1] = cKeys[0].color[1]; out[2] = cKeys[0].color[2];
  } else if (t >= cKeys[cKeys.length - 1].time) {
    const l = cKeys[cKeys.length - 1];
    out[0] = l.color[0]; out[1] = l.color[1]; out[2] = l.color[2];
  } else {
    for (let i = 0; i < cKeys.length - 1; i++) {
      const a = cKeys[i], b = cKeys[i + 1];
      if (t >= a.time && t <= b.time) {
        const u = (t - a.time) / Math.max(1e-6, b.time - a.time);
        out[0] = a.color[0] + (b.color[0] - a.color[0]) * u;
        out[1] = a.color[1] + (b.color[1] - a.color[1]) * u;
        out[2] = a.color[2] + (b.color[2] - a.color[2]) * u;
        break;
      }
    }
  }
  const aKeys = g.alphaKeys;
  if (!aKeys || aKeys.length === 0) {
    out[3] = 1;
  } else if (t <= aKeys[0].time) {
    out[3] = aKeys[0].alpha;
  } else if (t >= aKeys[aKeys.length - 1].time) {
    out[3] = aKeys[aKeys.length - 1].alpha;
  } else {
    for (let i = 0; i < aKeys.length - 1; i++) {
      const a = aKeys[i], b = aKeys[i + 1];
      if (t >= a.time && t <= b.time) {
        const u = (t - a.time) / Math.max(1e-6, b.time - a.time);
        out[3] = a.alpha + (b.alpha - a.alpha) * u;
        break;
      }
    }
  }
}

function _evalMinMaxGradient(g, t, r, out) {
  if (!g) { out[0] = 1; out[1] = 1; out[2] = 1; out[3] = 1; return; }
  if (g.mode === 0) {
    out[0] = g.maxColor[0]; out[1] = g.maxColor[1]; out[2] = g.maxColor[2]; out[3] = g.maxColor[3];
    return;
  }
  if (g.mode === 2) {
    for (let i = 0; i < 4; i++) out[i] = g.minColor[i] + (g.maxColor[i] - g.minColor[i]) * r;
    return;
  }
  if (g.mode === 1 && g.maxGradient) { _evalGradientKeys(g.maxGradient, t, out); return; }
  if (g.mode === 4 && g.maxGradient) { _evalGradientKeys(g.maxGradient, r, out); return; }
  if (g.mode === 3 && g.maxGradient && g.minGradient) {
    const lo = [1, 1, 1, 1];
    const hi = [1, 1, 1, 1];
    _evalGradientKeys(g.minGradient, t, lo);
    _evalGradientKeys(g.maxGradient, t, hi);
    for (let i = 0; i < 4; i++) out[i] = lo[i] + (hi[i] - lo[i]) * r;
    return;
  }
  out[0] = g.maxColor[0]; out[1] = g.maxColor[1]; out[2] = g.maxColor[2]; out[3] = g.maxColor[3];
}

const VERT = `
  attribute vec3 aPos;
  attribute float aSize;
  attribute float aRot;
  attribute vec4 aColor;
  attribute vec3 aVel;
  uniform float uStretched;
  uniform float uLengthScale;
  uniform float uVelocityScale;
  varying vec2 vUv;
  varying vec4 vColor;
  varying vec2 vLocalPos;
  varying vec3 vWorldPos;
  varying float vViewDepth;
  varying float vRot;
  void main() {
    vUv = uv;
    vColor = aColor;
    vLocalPos = position.xy * 2.0;
    vRot = aRot;
    if (aSize <= 0.0001 || aColor.a <= 0.001) {
      vWorldPos = vec3(0.0);
      vViewDepth = 1.0;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 baseWorld = (modelMatrix * vec4(aPos, 1.0)).xyz;
    vec3 corner;
    if (uStretched > 0.5) {
      vec3 velWorld = mat3(modelMatrix) * aVel;
      vec3 velView = (viewMatrix * vec4(velWorld, 0.0)).xyz;
      float speed = length(velWorld);
      vec2 dir2 = length(velView.xy) > 0.0001 ? normalize(velView.xy) : vec2(0.0, 1.0);
      vec2 perp2 = vec2(-dir2.y, dir2.x);
      vec3 axisLen = right * dir2.x + up * dir2.y;
      vec3 axisWid = right * perp2.x + up * perp2.y;
      float stretch = max(1.0, uLengthScale + speed * uVelocityScale);
      corner = axisWid * (position.x * aSize) + axisLen * (position.y * aSize * stretch);
    } else {
      float c = cos(aRot);
      float s = sin(aRot);
      vec2 rPos = vec2(position.x * c - position.y * s, position.x * s + position.y * c);
      corner = (right * rPos.x + up * rPos.y) * aSize;
    }
    vec3 worldPos = baseWorld + corner;
    vWorldPos = worldPos;
    vec4 mvPos = viewMatrix * vec4(worldPos, 1.0);
    vViewDepth = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FRAG = `
  uniform sampler2D uMap;
  uniform sampler2D uDepthTex;
  uniform float uHasDepth;
  uniform float uCameraNear;
  uniform float uCameraFar;
  uniform vec2 uResolution;
  uniform float uSoftness;
  uniform float uFloorY;
  uniform float uHueShift;
  uniform float uGlow;
  uniform float uSaturation;
  uniform float uLit;
  uniform float uSpecular;
  uniform vec3 uKeyDir;
  uniform vec3 uKeyColor;
  uniform vec3 uAmbientColor;
  uniform vec3 uCorePos;
  uniform vec3 uCoreColor;
  uniform float uCoreIntensity;
  varying vec2 vUv;
  varying vec4 vColor;
  varying vec2 vLocalPos;
  varying vec3 vWorldPos;
  varying float vViewDepth;
  varying float vRot;
  vec3 shiftHue(vec3 col, float angle) {
    const vec3 k = vec3(0.57735026919);
    float cosA = cos(angle);
    return col * cosA + cross(k, col) * sin(angle) + k * dot(k, col) * (1.0 - cosA);
  }
  float linearizeDepth(float d) {
    float z = d * 2.0 - 1.0;
    return (2.0 * uCameraNear * uCameraFar) / max(0.0001, (uCameraFar + uCameraNear - z * (uCameraFar - uCameraNear)));
  }
  void main() {
    vec4 tex = texture2D(uMap, vUv);
    vec3 rgb = tex.rgb * vColor.rgb;
    if (abs(uHueShift) > 0.001) rgb = max(vec3(0.0), shiftHue(rgb, uHueShift));
    if (abs(uSaturation - 1.0) > 0.001) {
      float luma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
      rgb = max(vec3(0.0), mix(vec3(luma), rgb, uSaturation));
    }
    float alpha = tex.a * vColor.a;
    if (alpha < 0.003) discard;

    if (uLit > 0.5) {
      float c = cos(vRot);
      float s = sin(vRot);
      vec2 wLocal = vec2(vLocalPos.x * c - vLocalPos.y * s, vLocalPos.x * s + vLocalPos.y * c);
      float r2 = dot(wLocal, wLocal);
      float nz = sqrt(max(0.05, 1.0 - min(0.95, r2)));
      vec3 viewDir = normalize(cameraPosition - vWorldPos);
      vec3 worldUp = vec3(0.0, 1.0, 0.0);
      vec3 camRight = normalize(cross(worldUp, viewDir));
      vec3 camUp = cross(viewDir, camRight);
      vec3 N = normalize(camRight * wLocal.x + camUp * wLocal.y + viewDir * nz);

      float ndl = dot(N, normalize(uKeyDir)) * 0.5 + 0.5;
      float hemi = N.y * 0.5 + 0.5;
      vec3 envLight = mix(uAmbientColor * 0.72, uAmbientColor * 1.24, hemi) + uKeyColor * (ndl * ndl * 0.85);

      vec3 toCore = uCorePos - vWorldPos;
      float coreDist = length(toCore);
      vec3 coreDir = toCore / max(0.001, coreDist);
      float coreAtten = uCoreIntensity / (1.0 + coreDist * coreDist * 0.42);
      float coreWrap = dot(N, coreDir) * 0.35 + 0.65;
      vec3 coreCol = uCoreColor;
      if (abs(uHueShift) > 0.001) coreCol = max(vec3(0.0), shiftHue(coreCol, uHueShift));
      vec3 lit = rgb * (envLight + coreCol * coreAtten * coreWrap);

      if (uSpecular > 0.01) {
        vec3 H = normalize(normalize(uKeyDir) + viewDir);
        float spec = pow(max(0.0, dot(N, H)), 38.0) * uSpecular;
        float fresnel = pow(1.0 - max(0.0, dot(N, viewDir)), 2.8) * uSpecular * 0.55;
        lit += uKeyColor * spec + mix(vec3(0.88, 0.96, 1.0), coreCol, 0.35) * fresnel;
      }
      rgb = lit;
    }

    float softFade = 1.0;
    if (uHasDepth > 0.5) {
      vec2 screenUv = gl_FragCoord.xy / max(vec2(1.0), uResolution);
      float sceneDepth = linearizeDepth(texture2D(uDepthTex, screenUv).r);
      softFade = clamp((sceneDepth - vViewDepth) / max(0.05, uSoftness), 0.0, 1.0);
    }
    if (uFloorY > -900.0) {
      softFade *= smoothstep(0.0, max(0.38, uSoftness * 0.72), vWorldPos.y - uFloorY);
    }
    alpha *= softFade;
    if (alpha < 0.003) discard;
    gl_FragColor = vec4(rgb * uGlow, alpha);
  }
`;

const DISTORTION_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 worldCenter = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float sx = length(vec3(modelMatrix[0][0], modelMatrix[0][1], modelMatrix[0][2]));
    float sy = length(vec3(modelMatrix[1][0], modelMatrix[1][1], modelMatrix[1][2]));
    vec3 worldPos = worldCenter + right * (position.x * sx) + up * (position.y * sy);
    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  }
`;

const DISTORTION_FRAG = `
  uniform float uTime;
  uniform float uStrength;
  uniform float uMode;
  uniform vec3 uColor;
  uniform float uHueShift;
  varying vec2 vUv;
  float h21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x),
      mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }
  vec3 shiftHue(vec3 col, float angle) {
    const vec3 k = vec3(0.57735026919);
    float cosA = cos(angle);
    return col * cosA + cross(k, col) * sin(angle) + k * dot(k, col) * (1.0 - cosA);
  }
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    vec3 tint = uColor;
    if (abs(uHueShift) > 0.001) tint = max(vec3(0.0), shiftHue(tint, uHueShift));
    float a = 0.0;
    vec3 col = tint;
    if (uMode < 0.5) {
      vec2 flow = p * 2.2 - vec2(uTime * 0.45, uTime * 0.85);
      float n1 = vnoise(flow);
      float n2 = vnoise(flow * 1.4 + vec2(n1 * 0.5, -uTime * 0.4));
      float softRadial = exp(-r * r * 4.6) * (1.0 - smoothstep(0.52, 1.0, r));
      float breathe = 0.72 + 0.28 * n2;
      col = mix(tint, vec3(1.0, 0.98, 0.95), softRadial * 0.25);
      a = softRadial * breathe * uStrength;
    } else {
      float n = vnoise(p * 3.4 + vec2(uTime * 1.8, -uTime * 1.4));
      float rDist = r + (n - 0.5) * 0.036;
      float outerRing = exp(-pow((rDist - 0.78) * 10.5, 2.0));
      float innerCaustic = exp(-pow((rDist - 0.68) * 13.5, 2.0)) * 0.42;
      float wave = outerRing + innerCaustic;
      vec3 caust = vec3(
        exp(-pow((rDist - 0.80) * 11.0, 2.0)),
        outerRing,
        exp(-pow((rDist - 0.76) * 11.0, 2.0))
      );
      col = mix(tint, caust * 1.15, 0.5);
      a = wave * uStrength;
    }
    if (a < 0.003) discard;
    gl_FragColor = vec4(col, a);
  }
`;

function _createInstancedLayer(cap, spriteKind, hint, blend, stretched, renderOrder, lengthScale = 1.6, velScale = 0.08, theme = "fire") {
  const plane = new THREE.PlaneGeometry(1, 1);
  const geom = new THREE.InstancedBufferGeometry();
  geom.index = plane.index;
  geom.attributes.position = plane.attributes.position;
  geom.attributes.uv = plane.attributes.uv;
  geom.instanceCount = cap;
  geom.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100);

  const posAttr = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
  const sizeAttr = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
  const rotAttr = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
  const colorAttr = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
  const velAttr = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  sizeAttr.setUsage(THREE.DynamicDrawUsage);
  rotAttr.setUsage(THREE.DynamicDrawUsage);
  colorAttr.setUsage(THREE.DynamicDrawUsage);
  velAttr.setUsage(THREE.DynamicDrawUsage);
  geom.setAttribute("aPos", posAttr);
  geom.setAttribute("aSize", sizeAttr);
  geom.setAttribute("aRot", rotAttr);
  geom.setAttribute("aColor", colorAttr);
  geom.setAttribute("aVel", velAttr);

  const isLitAlpha = blend === "alpha";
  const isGlossy =
    isLitAlpha &&
    spriteKind !== "smoke" &&
    !/blastcleansmoke|clean[_ ]?smoke/i.test(String(hint || "")) &&
    (theme === "water" || theme === "frost");
  const coreRgb = _themeColors(theme).mid;
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: blend === "additive" ? THREE.AdditiveBlending : blend === "multiply" ? THREE.MultiplyBlending : THREE.NormalBlending,
    uniforms: {
      uMap: { value: _getSprite(spriteKind, hint, theme) },
      uDepthTex: { value: null },
      uHasDepth: { value: 0 },
      uCameraNear: { value: 0.1 },
      uCameraFar: { value: 200 },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uSoftness: { value: isLitAlpha ? 0.85 : 0.48 },
      uFloorY: { value: -0.02 },
      uHueShift: { value: 0 },
      uGlow: { value: 1.15 },
      uSaturation: { value: 1 },
      uStretched: { value: stretched ? 1 : 0 },
      uLengthScale: { value: lengthScale },
      uVelocityScale: { value: velScale },
      uLit: { value: isLitAlpha ? 1 : 0 },
      uSpecular: { value: isGlossy ? 0.42 : 0 },
      uKeyDir: { value: new THREE.Vector3(0.48, 0.78, 0.4).normalize() },
      uKeyColor: { value: new THREE.Color(1.0, 0.96, 0.9) },
      uAmbientColor: { value: new THREE.Color(0.38, 0.44, 0.56) },
      uCorePos: { value: new THREE.Vector3(0, 0, 0) },
      uCoreColor: { value: new THREE.Color(coreRgb[0] / 255, coreRgb[1] / 255, coreRgb[2] / 255) },
      uCoreIntensity: { value: _EXPORT_CORE_INTENSITY },
    },
  });

  const mesh = new THREE.Mesh(geom, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = renderOrder;
  return { mesh, geom, material, posAttr, sizeAttr, rotAttr, colorAttr, velAttr };
}

function _createDistortionLayer() {
  const cfg = _DISTORTION_CFG;
  const geom = new THREE.PlaneGeometry(1, 1);
  const makeMat = (mode) => new THREE.ShaderMaterial({
    vertexShader: DISTORTION_VERT,
    fragmentShader: DISTORTION_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uStrength: { value: 0 },
      uMode: { value: mode },
      uColor: { value: new THREE.Color(cfg.color[0], cfg.color[1], cfg.color[2]) },
      uHueShift: { value: 0 },
    },
  });
  const coreMat = makeMat(0);
  const shockMat = makeMat(1);
  const coreMesh = new THREE.Mesh(geom, coreMat);
  coreMesh.frustumCulled = false;
  coreMesh.renderOrder = cfg.renderOrder;
  const shockMesh = new THREE.Mesh(geom, shockMat);
  shockMesh.frustumCulled = false;
  shockMesh.renderOrder = 27;
  shockMesh.visible = false;
  return { cfg, geom, coreMat, shockMat, coreMesh, shockMesh, shockAge: 99, shockScale: 1 };
}

// ---------------------------------------------------------------------------
// 3D Volumetric Elemental Wall Layer (lightning — isolated single-element GLSL)
// ---------------------------------------------------------------------------
function _warpWallPoint(x, y, z, curvature, arcRadius, out) {
  if (curvature <= 0.001) return out.set(x, y, z);
  const r = Math.max(1.2, arcRadius);
  const theta = (x / r) * curvature;
  const rad = r + z;
  return out.set(Math.sin(theta) * rad, y, (Math.cos(theta) - 1) * rad + curvature * 0.95);
}

function _wallSurgeHeightFactor(u, t) {
  const sweep = Math.sin(u * 4.2 - t * 3.9) * 0.34 + Math.sin(u * 7.4 + t * 5.2) * 0.16;
  const breath = Math.sin(t * 2.5) * 0.24;
  const geyser = Math.pow(Math.max(0, 0.5 + 0.5 * Math.sin(u * 5.2 - t * 4.6)), 2.5) * 0.5;
  const pulse = Math.pow(Math.max(0, 0.5 + 0.5 * Math.sin(t * 1.9 - 0.5)), 3.0) * 0.3;
  return Math.max(0.38, Math.min(1.82, 0.72 + sweep + breath + geyser + pulse));
}

function _createMergedWallPlumesGeom(length, height, thickness, outerLayer, radialSegs = 18, heightSegs = 20) {
  const halfL = length * 0.5, plumes = [];
  if (!outerLayer) {
    for (let i = 0; i < 12; i++) {
      const u = -0.92 + (i / 11) * 1.84, seed = ((i * 37 + 11) % 29) / 29, arch = 1.0 - Math.pow(Math.abs(u), 2.15) * 0.44;
      plumes.push({ u, zOff: (seed - 0.5) * thickness * 0.18, heightFrac: arch * (0.64 + seed * 0.42), radius: thickness * (0.44 + seed * 0.16) * (0.72 + 0.28 * arch), seed });
    }
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 8; i++) {
        const u = Math.max(-0.93, Math.min(0.93, -0.86 + (i / 7) * 1.72 + (side > 0 ? 0.035 : -0.035)));
        const idx = i + (side > 0 ? 12 : 20), seed = ((idx * 41 + 7) % 31) / 31, arch = 1.0 - Math.pow(Math.abs(u), 2.1) * 0.48;
        plumes.push({ u, zOff: side * thickness * (0.20 + seed * 0.14), heightFrac: arch * (0.48 + seed * 0.36), radius: thickness * (0.38 + seed * 0.14) * (0.70 + 0.30 * arch), seed });
      }
    }
  } else {
    for (let i = 0; i < 20; i++) {
      const u = -0.94 + (i / 19) * 1.88, seed = ((i * 43 + 19) % 37) / 37, zBand = (i % 3) - 1, arch = 1.0 - Math.pow(Math.abs(u), 2.05) * 0.46;
      plumes.push({ u, zOff: zBand * thickness * 0.20 + (seed - 0.5) * thickness * 0.14, heightFrac: arch * (0.54 + seed * 0.46), radius: thickness * (0.50 + seed * 0.16) * (0.68 + 0.32 * arch), seed });
    }
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 8; i++) {
        const u = Math.max(-0.94, Math.min(0.94, -0.90 + (i / 7) * 1.80 + (side > 0 ? 0.04 : -0.04)));
        const idx = i + (side > 0 ? 31 : 47), seed = ((idx * 29 + 13) % 37) / 37, arch = 1.0 - Math.pow(Math.abs(u), 2.0) * 0.32;
        plumes.push({ u, zOff: side * thickness * (0.34 + seed * 0.24), heightFrac: arch * (0.16 + seed * 0.11), radius: thickness * (0.64 + seed * 0.24) * (0.80 + 0.20 * arch), seed, isGroundBillow: true });
      }
    }
  }
  const totalCount = plumes.length, colsPerTube = radialSegs + 1, rowsPerTube = heightSegs + 1, vertsPerTube = colsPerTube * rowsPerTube, totalVerts = totalCount * vertsPerTube;
  const pos = new Float32Array(totalVerts * 3), nrm = new Float32Array(totalVerts * 3), uvs = new Float32Array(totalVerts * 2), meta = new Float32Array(totalVerts * 3), idx = [];
  for (let c = 0; c < totalCount; c++) {
    const p = plumes[c], colH = height * p.heightFrac, cx = p.u * halfL, baseVert = c * vertsPerTube;
    const yBase = p.isGroundBillow ? -(0.04 + p.seed * 0.035) : -(0.05 + p.seed * 0.05), flareStrength = p.isGroundBillow ? 0.26 : 0.24;
    for (let iy = 0; iy < rowsPerTube; iy++) {
      const v = iy / heightSegs, domeAngle = v * Math.PI * 0.5, sinA = Math.sin(domeAngle), cosA = Math.max(0, Math.cos(domeAngle));
      const y = yBase + Math.pow(sinA, 0.84) * (colH - yBase), rad = p.radius * Math.pow(cosA, 0.90) * (1.0 + flareStrength * Math.pow(1.0 - v, 2.5)), ny = Math.pow(sinA, 0.84), horizScale = Math.sqrt(Math.max(0, 1 - ny * ny));
      for (let ix = 0; ix < colsPerTube; ix++) {
        const frac = ix / radialSegs, ang = frac * Math.PI * 2 + p.seed * 6.28318, nx = Math.cos(ang), nz = Math.sin(ang);
        const flute = 1.0 + (0.17 * Math.sin(ang * 3.0 + v * 3.6 + p.seed * 9.0) + 0.09 * Math.cos(ang * 5.0 - v * 2.8 + p.seed * 5.0) + 0.05 * Math.sin(ang * 7.0 + v * 2.1)) * (1.0 - v * 0.58);
        const i = baseVert + iy * colsPerTube + ix;
        pos[i * 3] = cx + nx * rad * flute * 1.26; pos[i * 3 + 1] = y; pos[i * 3 + 2] = p.zOff + nz * rad * flute * (p.isGroundBillow ? 1.08 : 0.98);
        nrm[i * 3] = nx * horizScale; nrm[i * 3 + 1] = ny; nrm[i * 3 + 2] = nz * horizScale;
        uvs[i * 2] = frac; uvs[i * 2 + 1] = v;
        meta[i * 3] = p.u; meta[i * 3 + 1] = p.seed; meta[i * 3 + 2] = p.isGroundBillow ? -p.heightFrac : p.heightFrac;
      }
    }
    for (let iy = 0; iy < heightSegs; iy++) {
      for (let ix = 0; ix < radialSegs; ix++) {
        const a = baseVert + iy * colsPerTube + ix, b = a + 1, cIdx = a + colsPerTube, d = cIdx + 1;
        idx.push(a, cIdx, b, b, cIdx, d);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  g.setAttribute("aMeta", new THREE.BufferAttribute(meta, 3));
  g.setIndex(idx);
  return g;
}

const _WALL_GROUND_VERT = `
uniform float uTime;
uniform float uCurvature;
uniform float uArcRadius;
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vNormalW;


float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm2(vec2 p) {
  float s = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    s += a * vnoise2(p);
    p = rot * p * 2.04 + vec2(17.3, 9.7);
    a *= 0.5;
  }
  return s;
}

float ridged2(vec2 p) {
  float s = 0.0;
  float a = 0.55;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(vnoise2(p) * 2.0 - 1.0);
    s += a * n * n;
    p = rot * p * 2.11 + vec2(11.1, 23.4);
    a *= 0.5;
  }
  return s;
}


vec3 shiftHue(vec3 col, float angle) {
  const vec3 k = vec3(0.57735026919);
  float cosA = cos(angle);
  return col * cosA + cross(k, col) * sin(angle) + k * dot(k, col) * (1.0 - cosA);
}

vec3 gradeColor(vec3 rgb, float hueShift, float saturation) {
  if (abs(hueShift) > 0.001) {
    rgb = max(vec3(0.0), shiftHue(rgb, hueShift));
  }
  if (abs(saturation - 1.0) > 0.001) {
    float luma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    rgb = max(vec3(0.0), mix(vec3(luma), rgb, saturation));
  }
  return rgb;
}


vec3 bendWallPos(vec3 pos, float curvature, float arcRadius) {
  if (curvature <= 0.001) return pos;
  float r = max(1.2, arcRadius);
  float theta = (pos.x / r) * curvature;
  float rad = r + pos.z;
  return vec3(
    sin(theta) * rad,
    pos.y,
    (cos(theta) - 1.0) * rad + curvature * 0.95
  );
}

vec3 bendWallNormal(vec3 nrm, float localX, float curvature, float arcRadius) {
  if (curvature <= 0.001) return nrm;
  float r = max(1.2, arcRadius);
  float theta = (localX / r) * curvature;
  float c = cos(theta);
  float s = sin(theta);
  return normalize(vec3(nrm.x * c + nrm.z * s, nrm.y, -nrm.x * s + nrm.z * c));
}

// Dynamic traveling eruption & breathing height wave for Pulse Wall (0.38x trough -> 1.82x erupting crest!)
float surgeHeightFactor(float u, float t) {
  float sweep = sin(u * 4.2 - t * 3.9) * 0.34 + sin(u * 7.4 + t * 5.2) * 0.16;
  float breath = sin(t * 2.5) * 0.24;
  float geyser = pow(max(0.0, 0.5 + 0.5 * sin(u * 5.2 - t * 4.6)), 2.5) * 0.50;
  float pulse = pow(max(0.0, 0.5 + 0.5 * sin(t * 1.9 - 0.5)), 3.0) * 0.30;
  return clamp(0.72 + sweep + breath + geyser + pulse, 0.38, 1.82);
}


void main() {
  vUv = uv;
  vec3 pos = position;
  float ux = (uv.x - 0.5) * 2.0;
  float uz = (uv.y - 0.5) * 2.0;
  float endEnv = smoothstep(1.0, 0.48, abs(ux));
  float ridgeZ = exp(-uz * uz * 4.2);
  float ripple = 1.0 + 0.25 * sin(ux * 9.5 + uTime * 0.45) * cos(uz * 3.2);
  float lift = ridgeZ * endEnv * 0.025 * ripple;
  pos.y += lift;

  float dLiftDz = -uz * 7.6 * lift;
  vec3 localN = normalize(vec3(0.0, 1.0, -dLiftDz * 0.55));
  vec3 bent = bendWallPos(pos, uCurvature, uArcRadius);
  vec4 wp = modelMatrix * vec4(bent, 1.0);
  vWorldPos = wp.xyz;
  vNormalW = normalize(mat3(modelMatrix) * bendWallNormal(localN, pos.x, uCurvature, uArcRadius));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const _WALL_GROUND_FRAG = `
uniform float uTime;
uniform float uFlowSpeed;
uniform float uTurbulence;
uniform float uGlow;
uniform float uHueShift;
uniform float uSaturation;
uniform float uSurge;
uniform vec3 uCoreColor;
uniform vec3 uMidColor;
uniform vec3 uOuterColor;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vNormalW;


float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm2(vec2 p) {
  float s = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    s += a * vnoise2(p);
    p = rot * p * 2.04 + vec2(17.3, 9.7);
    a *= 0.5;
  }
  return s;
}

float ridged2(vec2 p) {
  float s = 0.0;
  float a = 0.55;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(vnoise2(p) * 2.0 - 1.0);
    s += a * n * n;
    p = rot * p * 2.11 + vec2(11.1, 23.4);
    a *= 0.5;
  }
  return s;
}


vec3 shiftHue(vec3 col, float angle) {
  const vec3 k = vec3(0.57735026919);
  float cosA = cos(angle);
  return col * cosA + cross(k, col) * sin(angle) + k * dot(k, col) * (1.0 - cosA);
}

vec3 gradeColor(vec3 rgb, float hueShift, float saturation) {
  if (abs(hueShift) > 0.001) {
    rgb = max(vec3(0.0), shiftHue(rgb, hueShift));
  }
  if (abs(saturation - 1.0) > 0.001) {
    float luma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    rgb = max(vec3(0.0), mix(vec3(luma), rgb, saturation));
  }
  return rgb;
}


vec3 bendWallPos(vec3 pos, float curvature, float arcRadius) {
  if (curvature <= 0.001) return pos;
  float r = max(1.2, arcRadius);
  float theta = (pos.x / r) * curvature;
  float rad = r + pos.z;
  return vec3(
    sin(theta) * rad,
    pos.y,
    (cos(theta) - 1.0) * rad + curvature * 0.95
  );
}

vec3 bendWallNormal(vec3 nrm, float localX, float curvature, float arcRadius) {
  if (curvature <= 0.001) return nrm;
  float r = max(1.2, arcRadius);
  float theta = (localX / r) * curvature;
  float c = cos(theta);
  float s = sin(theta);
  return normalize(vec3(nrm.x * c + nrm.z * s, nrm.y, -nrm.x * s + nrm.z * c));
}

// Dynamic traveling eruption & breathing height wave for Pulse Wall (0.38x trough -> 1.82x erupting crest!)
float surgeHeightFactor(float u, float t) {
  float sweep = sin(u * 4.2 - t * 3.9) * 0.34 + sin(u * 7.4 + t * 5.2) * 0.16;
  float breath = sin(t * 2.5) * 0.24;
  float geyser = pow(max(0.0, 0.5 + 0.5 * sin(u * 5.2 - t * 4.6)), 2.5) * 0.50;
  float pulse = pow(max(0.0, 0.5 + 0.5 * sin(t * 1.9 - 0.5)), 3.0) * 0.30;
  return clamp(0.72 + sweep + breath + geyser + pulse, 0.38, 1.82);
}


void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 N = normalize(gl_FrontFacing ? vNormalW : -vNormalW);
  float ndv = abs(dot(N, V));
  float viewFeather = smoothstep(0.06, 0.42, ndv);
  if (viewFeather < 0.008) discard;

  float ux = (vUv.x - 0.5) * 2.0;
  float uz = (vUv.y - 0.5) * 2.0;

  float n1 = fbm2(vec2(ux * 5.2, uz * 3.4) + vec2(0.0, -uTime * uFlowSpeed * 0.35));
  float n2 = ridged2(vec2(ux * 8.4 + n1 * 0.65, uz * 4.8) - vec2(uTime * 0.25, uTime * 0.38));

  float capEnd = max(0.0, abs(ux) - 0.62) * 2.55;
  float sideDist = length(vec2(capEnd, uz * 1.12)) + (n1 - 0.5) * (0.28 + uTurbulence * 0.18);
  float endFade = smoothstep(0.95, 0.50, abs(ux) + (n1 - 0.5) * 0.20);
  float rawMask = smoothstep(0.88, 0.02, sideDist) * endFade;
  float softMask = pow(rawMask, 2.55);
  float coreBed = pow(smoothstep(0.66, 0.0, sideDist), 2.2) * endFade;
  float spine = exp(-sideDist * sideDist * 9.5) * endFade;
  if (softMask < 0.005) discard;

  vec3 col = vec3(0.0);
  float alpha = 0.0;
  float glowScale = uGlow;
  float surgeH = mix(1.0, surgeHeightFactor(ux, uTime), uSurge);
  float surgeMult = 1.0 + uSurge * (0.14 + max(0.0, surgeH - 0.68) * 0.64);

  // Lightning: subtle cathode contact glow & intermittent root arc sparks under bolt feet
  float tStep = floor(uTime * 16.0);
  float flicker = 0.68 + 0.32 * sin(uTime * 27.0 + ux * 11.0);
  float veins = pow(smoothstep(0.58, 0.96, ridged2(vec2(ux * 12.0, uz * 7.0) + vec2(uTime * 2.1, -uTime * 1.6))), 3.1) * coreBed;
  float arcSpots = pow(max(0.0, sin(ux * 11.5 + tStep * 2.3) * cos(ux * 7.2 - tStep * 1.7)), 6.0) * spine;
  col = uOuterColor * spine * 0.24 + uMidColor * veins * 0.62 + uCoreColor * (veins * spine * 0.58 + arcSpots * 1.25);
  col *= flicker;
  alpha = clamp((spine * 0.18 + veins * 0.30 + arcSpots * 0.48) * flicker, 0.0, 0.36) * softMask;

  col = gradeColor(col, uHueShift, uSaturation) * glowScale * surgeMult;
  gl_FragColor = vec4(col, alpha * viewFeather);
}
`;
const _WALL_VOLUME_VERT = `
attribute vec3 aMeta;

uniform float uTime;
uniform float uFlowSpeed;
uniform float uTurbulence;
uniform float uCurvature;
uniform float uArcRadius;
uniform float uVolumeLayer;
uniform float uSurge;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
varying vec3 vLocalPos;
varying vec3 vMeta;


float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm2(vec2 p) {
  float s = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    s += a * vnoise2(p);
    p = rot * p * 2.04 + vec2(17.3, 9.7);
    a *= 0.5;
  }
  return s;
}

float ridged2(vec2 p) {
  float s = 0.0;
  float a = 0.55;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(vnoise2(p) * 2.0 - 1.0);
    s += a * n * n;
    p = rot * p * 2.11 + vec2(11.1, 23.4);
    a *= 0.5;
  }
  return s;
}


vec3 shiftHue(vec3 col, float angle) {
  const vec3 k = vec3(0.57735026919);
  float cosA = cos(angle);
  return col * cosA + cross(k, col) * sin(angle) + k * dot(k, col) * (1.0 - cosA);
}

vec3 gradeColor(vec3 rgb, float hueShift, float saturation) {
  if (abs(hueShift) > 0.001) {
    rgb = max(vec3(0.0), shiftHue(rgb, hueShift));
  }
  if (abs(saturation - 1.0) > 0.001) {
    float luma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    rgb = max(vec3(0.0), mix(vec3(luma), rgb, saturation));
  }
  return rgb;
}


vec3 bendWallPos(vec3 pos, float curvature, float arcRadius) {
  if (curvature <= 0.001) return pos;
  float r = max(1.2, arcRadius);
  float theta = (pos.x / r) * curvature;
  float rad = r + pos.z;
  return vec3(
    sin(theta) * rad,
    pos.y,
    (cos(theta) - 1.0) * rad + curvature * 0.95
  );
}

vec3 bendWallNormal(vec3 nrm, float localX, float curvature, float arcRadius) {
  if (curvature <= 0.001) return nrm;
  float r = max(1.2, arcRadius);
  float theta = (localX / r) * curvature;
  float c = cos(theta);
  float s = sin(theta);
  return normalize(vec3(nrm.x * c + nrm.z * s, nrm.y, -nrm.x * s + nrm.z * c));
}

// Dynamic traveling eruption & breathing height wave for Pulse Wall (0.38x trough -> 1.82x erupting crest!)
float surgeHeightFactor(float u, float t) {
  float sweep = sin(u * 4.2 - t * 3.9) * 0.34 + sin(u * 7.4 + t * 5.2) * 0.16;
  float breath = sin(t * 2.5) * 0.24;
  float geyser = pow(max(0.0, 0.5 + 0.5 * sin(u * 5.2 - t * 4.6)), 2.5) * 0.50;
  float pulse = pow(max(0.0, 0.5 + 0.5 * sin(t * 1.9 - 0.5)), 3.0) * 0.30;
  return clamp(0.72 + sweep + breath + geyser + pulse, 0.38, 1.82);
}


void main() {
  vUv = uv;
  vMeta = aMeta;
  vec3 pos = position;
  vec3 nrm = normalize(normal);

  float hNorm = clamp(uv.y, 0.0, 1.0);
  float flow = uTime * uFlowSpeed;
  float seed = aMeta.y * 6.28318;

  float vDir = -0.62;
  vec2 nCoordA = vec2(pos.x * 0.85 + pos.z * 1.15 + seed * 0.37, pos.y * 0.68 + flow * vDir);
  vec2 nCoordB = vec2(pos.z * 1.35 - pos.x * 0.62 + seed * 0.71, pos.y * 0.95 + flow * vDir * 1.25);
  float n1 = fbm2(nCoordA);
  float n2 = ridged2(nCoordB);

  float surgeY = mix(1.0, surgeHeightFactor(aMeta.x, uTime), uSurge);
  pos.y *= surgeY;
  pos.z *= 1.0 + uSurge * (surgeY - 0.85) * 0.28;

  float dispAmp = (0.18 + uTurbulence * 0.34) * (1.0 + uSurge * 0.48) * (0.32 + 0.68 * smoothstep(0.0, 0.22, hNorm));
  float radialWave = 0.0;

  // Lightning: turbulent vertical volumetric billows
  radialWave = ((n1 - 0.47) * 0.95 + (n2 - 0.46) * 0.48) * dispAmp * 1.20;

  float apexPinch = smoothstep(1.0, 0.78, hNorm);
  vec3 dispDir = normalize(vec3(nrm.x, nrm.y * 0.65, nrm.z) + vec3(0.0, 0.0001, 0.0));
  pos += dispDir * radialWave * (0.34 + 0.66 * apexPinch);
  pos.y += (n1 - 0.44) * dispAmp * 1.12 * smoothstep(0.12, 0.92, hNorm);
  float sway = smoothstep(0.14, 1.0, hNorm) * (0.09 + uTurbulence * 0.13) * (1.0 + uSurge * 0.80);
  pos.x += sin(flow * 1.55 + pos.y * 1.15 + seed) * sway;
  pos.z += cos(flow * 1.30 + pos.x * 0.95 + seed) * sway * 0.85;

  vLocalPos = pos;

  vec3 bent = bendWallPos(pos, uCurvature, uArcRadius);
  vec4 wp = modelMatrix * vec4(bent, 1.0);
  vWorldPos = wp.xyz;

  vec3 bentN = bendWallNormal(nrm, pos.x, uCurvature, uArcRadius);
  vec3 perturbedN = normalize(bentN + vec3((n1 - 0.5) * 0.72, (n2 - 0.5) * 0.48, (n2 - 0.5) * 0.62));
  vNormalW = normalize(mat3(modelMatrix) * perturbedN);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const _WALL_VOLUME_FRAG = `
uniform float uTime;
uniform float uFlowSpeed;
uniform float uTurbulence;
uniform float uGlow;
uniform float uHueShift;
uniform float uSaturation;
uniform float uVolumeLayer;
uniform float uSurge;
uniform vec3 uCoreColor;
uniform vec3 uMidColor;
uniform vec3 uOuterColor;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
varying vec3 vLocalPos;
varying vec3 vMeta;


float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm2(vec2 p) {
  float s = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    s += a * vnoise2(p);
    p = rot * p * 2.04 + vec2(17.3, 9.7);
    a *= 0.5;
  }
  return s;
}

float ridged2(vec2 p) {
  float s = 0.0;
  float a = 0.55;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(vnoise2(p) * 2.0 - 1.0);
    s += a * n * n;
    p = rot * p * 2.11 + vec2(11.1, 23.4);
    a *= 0.5;
  }
  return s;
}


vec3 shiftHue(vec3 col, float angle) {
  const vec3 k = vec3(0.57735026919);
  float cosA = cos(angle);
  return col * cosA + cross(k, col) * sin(angle) + k * dot(k, col) * (1.0 - cosA);
}

vec3 gradeColor(vec3 rgb, float hueShift, float saturation) {
  if (abs(hueShift) > 0.001) {
    rgb = max(vec3(0.0), shiftHue(rgb, hueShift));
  }
  if (abs(saturation - 1.0) > 0.001) {
    float luma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    rgb = max(vec3(0.0), mix(vec3(luma), rgb, saturation));
  }
  return rgb;
}


vec3 bendWallPos(vec3 pos, float curvature, float arcRadius) {
  if (curvature <= 0.001) return pos;
  float r = max(1.2, arcRadius);
  float theta = (pos.x / r) * curvature;
  float rad = r + pos.z;
  return vec3(
    sin(theta) * rad,
    pos.y,
    (cos(theta) - 1.0) * rad + curvature * 0.95
  );
}

vec3 bendWallNormal(vec3 nrm, float localX, float curvature, float arcRadius) {
  if (curvature <= 0.001) return nrm;
  float r = max(1.2, arcRadius);
  float theta = (localX / r) * curvature;
  float c = cos(theta);
  float s = sin(theta);
  return normalize(vec3(nrm.x * c + nrm.z * s, nrm.y, -nrm.x * s + nrm.z * c));
}

// Dynamic traveling eruption & breathing height wave for Pulse Wall (0.38x trough -> 1.82x erupting crest!)
float surgeHeightFactor(float u, float t) {
  float sweep = sin(u * 4.2 - t * 3.9) * 0.34 + sin(u * 7.4 + t * 5.2) * 0.16;
  float breath = sin(t * 2.5) * 0.24;
  float geyser = pow(max(0.0, 0.5 + 0.5 * sin(u * 5.2 - t * 4.6)), 2.5) * 0.50;
  float pulse = pow(max(0.0, 0.5 + 0.5 * sin(t * 1.9 - 0.5)), 3.0) * 0.30;
  return clamp(0.72 + sweep + breath + geyser + pulse, 0.38, 1.82);
}


void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 N = normalize(gl_FrontFacing ? vNormalW : -vNormalW);
  float ndv = abs(dot(N, V));
  float fresnel = pow(1.0 - ndv, 2.4);

  float h = clamp(vUv.y, 0.0, 1.0);
  float xEdge = abs(vMeta.x);
  float seed = vMeta.y * 13.7;
  float flow = uTime * uFlowSpeed;

  float flowSign = -1.0;
  vec2 pXY = vec2(vLocalPos.x * 0.90 + seed * 0.23, vLocalPos.y * 0.74 + flowSign * flow * 0.62);
  vec2 pZY = vec2(vLocalPos.z * 1.18 - vLocalPos.x * 0.25 + seed * 0.41, vLocalPos.y * 0.80 + flowSign * flow * 0.66);
  vec2 pXZ = vec2(vLocalPos.x * 0.95 + seed * 0.31, vLocalPos.z * 1.30 + flowSign * flow * 0.42);
  float sideWeight = smoothstep(0.25, 0.85, abs(N.x));
  float topWeight = smoothstep(0.32, 0.80, abs(N.y));
  vec2 uvMain = mix(mix(pXY, pZY, sideWeight * 0.65), pXZ, topWeight * 0.85);

  float warp = fbm2(uvMain * 0.92 + vec2(0.0, flowSign * flow * 0.26));
  float n1 = fbm2(uvMain + vec2((warp - 0.5) * 1.02, flowSign * flow * 0.18));
  float n2 = ridged2(uvMain * 1.52 + vec2((warp - 0.5) * 0.80, flowSign * flow * 0.38));
  float fine = fbm2(uvMain * 2.55 + vec2(seed * 0.19, flowSign * flow * 0.78));

  float hPhys = clamp(h * abs(vMeta.z), 0.0, 1.0);
  float isFoot = vMeta.z < 0.0 ? 1.0 : 0.0;
  float floorWave = fbm2(vec2(vLocalPos.x * 1.95 + seed * 0.23, vLocalPos.z * 2.25 - flow * 0.32));
  float yStartTall = 0.008 + (1.0 - floorWave) * 0.038;
  float yFullTall = yStartTall + 0.055 + (1.0 - n1) * 0.045;
  float yStartFoot = 0.006 + (1.0 - floorWave) * 0.032;
  float yFullFoot = yStartFoot + 0.050 + (1.0 - n1) * 0.042;
  float groundSoft = pow(smoothstep(mix(yStartTall, yStartFoot, isFoot), mix(yFullTall, yFullFoot, isFoot), vLocalPos.y), 1.25);
  float uvBase = mix(smoothstep(0.0, 0.045 + (1.0 - n1) * 0.045, h), smoothstep(0.0, 0.08 + (1.0 - n1) * 0.10, h), isFoot);
  float baseMask = groundSoft * uvBase;
  float flankTaper = smoothstep(1.04, 0.72, xEdge + (n1 - 0.48) * 0.24);
  float silhouette = baseMask * (0.35 + 0.65 * flankTaper);
  if (silhouette < 0.008) discard;

  float volEdgeSoft = smoothstep(0.10, 0.66, ndv);
  float waterEdgeSoft = smoothstep(0.06, 0.44, ndv);
  float surgeH = mix(1.0, surgeHeightFactor(vMeta.x, uTime), uSurge);
  float surgeMult = 1.0 + uSurge * (0.08 + max(0.0, surgeH - 0.74) * 0.48);

  vec3 col = vec3(0.0);
  float alpha = 0.0;
  float glowFactor = uGlow;

  // LIGHTNING WALL: subtle localized ionized ozone corona flashes + denser ground-hugging plasma mist on skirt
  float burstFlicker = 0.55 + 0.45 * pow(0.5 + 0.5 * sin(uTime * 19.0 + vLocalPos.x * 2.1 + uVolumeLayer * 3.7), 2.0);
  float corona = fbm2(uvMain * 1.15 + vec2(0.0, -uTime * 0.90));
  float sheetArc = pow(smoothstep(0.62, 0.96, ridged2(uvMain * 1.65 + vec2(uTime * 0.95, -uTime * 0.65))), 3.4);
  float plasmaVeil = smoothstep(0.30, 0.86, corona * 0.65 + n1 * 0.35) * (0.42 + 0.58 * (1.0 - hPhys * 0.56));
  vec3 c = uOuterColor * plasmaVeil * (isFoot > 0.5 ? 0.72 : 0.54) + uMidColor * (plasmaVeil * (isFoot > 0.5 ? 0.44 : 0.22) + sheetArc * 0.92) + uCoreColor * pow(sheetArc, 2.2) * 1.08;
  col = c * burstFlicker * (isFoot > 0.5 ? 0.44 : (uVolumeLayer < 0.5 ? 0.24 : 0.30));
  alpha = silhouette * volEdgeSoft * clamp(plasmaVeil * (isFoot > 0.5 ? 0.28 : 0.11) + sheetArc * (isFoot > 0.5 ? 0.32 : 0.24), 0.0, isFoot > 0.5 ? 0.42 : 0.26);

  col = gradeColor(col, uHueShift, uSaturation) * glowFactor * surgeMult;
  gl_FragColor = vec4(col, alpha);
}
`;
const _WALL_CURTAIN_VERT = `
uniform float uTime;
uniform float uFlowSpeed;
uniform float uTurbulence;
uniform float uCurvature;
uniform float uArcRadius;
uniform float uSurge;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;


float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm2(vec2 p) {
  float s = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    s += a * vnoise2(p);
    p = rot * p * 2.04 + vec2(17.3, 9.7);
    a *= 0.5;
  }
  return s;
}

float ridged2(vec2 p) {
  float s = 0.0;
  float a = 0.55;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(vnoise2(p) * 2.0 - 1.0);
    s += a * n * n;
    p = rot * p * 2.11 + vec2(11.1, 23.4);
    a *= 0.5;
  }
  return s;
}


vec3 shiftHue(vec3 col, float angle) {
  const vec3 k = vec3(0.57735026919);
  float cosA = cos(angle);
  return col * cosA + cross(k, col) * sin(angle) + k * dot(k, col) * (1.0 - cosA);
}

vec3 gradeColor(vec3 rgb, float hueShift, float saturation) {
  if (abs(hueShift) > 0.001) {
    rgb = max(vec3(0.0), shiftHue(rgb, hueShift));
  }
  if (abs(saturation - 1.0) > 0.001) {
    float luma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    rgb = max(vec3(0.0), mix(vec3(luma), rgb, saturation));
  }
  return rgb;
}


vec3 bendWallPos(vec3 pos, float curvature, float arcRadius) {
  if (curvature <= 0.001) return pos;
  float r = max(1.2, arcRadius);
  float theta = (pos.x / r) * curvature;
  float rad = r + pos.z;
  return vec3(
    sin(theta) * rad,
    pos.y,
    (cos(theta) - 1.0) * rad + curvature * 0.95
  );
}

vec3 bendWallNormal(vec3 nrm, float localX, float curvature, float arcRadius) {
  if (curvature <= 0.001) return nrm;
  float r = max(1.2, arcRadius);
  float theta = (localX / r) * curvature;
  float c = cos(theta);
  float s = sin(theta);
  return normalize(vec3(nrm.x * c + nrm.z * s, nrm.y, -nrm.x * s + nrm.z * c));
}

// Dynamic traveling eruption & breathing height wave for Pulse Wall (0.38x trough -> 1.82x erupting crest!)
float surgeHeightFactor(float u, float t) {
  float sweep = sin(u * 4.2 - t * 3.9) * 0.34 + sin(u * 7.4 + t * 5.2) * 0.16;
  float breath = sin(t * 2.5) * 0.24;
  float geyser = pow(max(0.0, 0.5 + 0.5 * sin(u * 5.2 - t * 4.6)), 2.5) * 0.50;
  float pulse = pow(max(0.0, 0.5 + 0.5 * sin(t * 1.9 - 0.5)), 3.0) * 0.30;
  return clamp(0.72 + sweep + breath + geyser + pulse, 0.38, 1.82);
}


void main() {
  vUv = uv;
  vec3 pos = position;

  float hNorm = clamp(uv.y, 0.0, 1.0);
  float xNorm = (uv.x - 0.5) * 2.0;

  float surgeY = mix(1.0, surgeHeightFactor(xNorm, uTime), uSurge);
  pos.y *= surgeY;

  float flow = uTime * uFlowSpeed;
  float n1 = fbm2(vec2(uv.x * 4.8, hNorm * 2.6 - flow * 0.55));
  float n2 = ridged2(vec2(uv.x * 7.6, hNorm * 3.4 - flow * 0.72));

  float dispAmp = (0.18 + uTurbulence * 0.34) * (1.0 + uSurge * 0.52) * smoothstep(0.0, 0.24, hNorm);
  float wave = 0.0;

  wave = ((n1 - 0.48) * 0.92 + (n2 - 0.45) * 0.45) * dispAmp * 1.2;

  float flankTaper = smoothstep(1.0, 0.84, abs(xNorm));
  pos.z += wave * (0.4 + 0.6 * flankTaper);

  vec3 bent = bendWallPos(pos, uCurvature, uArcRadius);
  vec4 wp = modelMatrix * vec4(bent, 1.0);
  vWorldPos = wp.xyz;

  vec3 baseNormal = vec3(0.0, 0.0, 1.0);
  if (uCurvature > 0.001) {
    float theta = (pos.x / max(1.2, uArcRadius)) * uCurvature;
    baseNormal = vec3(sin(theta), 0.0, cos(theta));
  }
  vec3 perturbed = normalize(baseNormal + vec3((n1 - 0.5) * 0.55, (n2 - 0.5) * 0.45, 0.0));
  vNormalW = normalize(mat3(modelMatrix) * perturbed);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const _WALL_CURTAIN_FRAG = `
uniform float uTime;
uniform float uFlowSpeed;
uniform float uTurbulence;
uniform float uGlow;
uniform float uHueShift;
uniform float uSaturation;
uniform float uSurge;
uniform vec3 uCoreColor;
uniform vec3 uMidColor;
uniform vec3 uOuterColor;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;


float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm2(vec2 p) {
  float s = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    s += a * vnoise2(p);
    p = rot * p * 2.04 + vec2(17.3, 9.7);
    a *= 0.5;
  }
  return s;
}

float ridged2(vec2 p) {
  float s = 0.0;
  float a = 0.55;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(vnoise2(p) * 2.0 - 1.0);
    s += a * n * n;
    p = rot * p * 2.11 + vec2(11.1, 23.4);
    a *= 0.5;
  }
  return s;
}


vec3 shiftHue(vec3 col, float angle) {
  const vec3 k = vec3(0.57735026919);
  float cosA = cos(angle);
  return col * cosA + cross(k, col) * sin(angle) + k * dot(k, col) * (1.0 - cosA);
}

vec3 gradeColor(vec3 rgb, float hueShift, float saturation) {
  if (abs(hueShift) > 0.001) {
    rgb = max(vec3(0.0), shiftHue(rgb, hueShift));
  }
  if (abs(saturation - 1.0) > 0.001) {
    float luma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    rgb = max(vec3(0.0), mix(vec3(luma), rgb, saturation));
  }
  return rgb;
}


vec3 bendWallPos(vec3 pos, float curvature, float arcRadius) {
  if (curvature <= 0.001) return pos;
  float r = max(1.2, arcRadius);
  float theta = (pos.x / r) * curvature;
  float rad = r + pos.z;
  return vec3(
    sin(theta) * rad,
    pos.y,
    (cos(theta) - 1.0) * rad + curvature * 0.95
  );
}

vec3 bendWallNormal(vec3 nrm, float localX, float curvature, float arcRadius) {
  if (curvature <= 0.001) return nrm;
  float r = max(1.2, arcRadius);
  float theta = (localX / r) * curvature;
  float c = cos(theta);
  float s = sin(theta);
  return normalize(vec3(nrm.x * c + nrm.z * s, nrm.y, -nrm.x * s + nrm.z * c));
}

// Dynamic traveling eruption & breathing height wave for Pulse Wall (0.38x trough -> 1.82x erupting crest!)
float surgeHeightFactor(float u, float t) {
  float sweep = sin(u * 4.2 - t * 3.9) * 0.34 + sin(u * 7.4 + t * 5.2) * 0.16;
  float breath = sin(t * 2.5) * 0.24;
  float geyser = pow(max(0.0, 0.5 + 0.5 * sin(u * 5.2 - t * 4.6)), 2.5) * 0.50;
  float pulse = pow(max(0.0, 0.5 + 0.5 * sin(t * 1.9 - 0.5)), 3.0) * 0.30;
  return clamp(0.72 + sweep + breath + geyser + pulse, 0.38, 1.82);
}


void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 N = normalize(gl_FrontFacing ? vNormalW : -vNormalW);
  float ndv = abs(dot(N, V));

  float grazingFade = smoothstep(0.24, 0.64, ndv);
  if (grazingFade < 0.01) discard;

  float fresnel = pow(1.0 - ndv, 2.2);
  float h = clamp(vUv.y, 0.0, 1.0);
  float xEdge = abs(vUv.x - 0.5) * 2.0;
  float flow = uTime * uFlowSpeed;

  vec2 uv1 = vec2(vUv.x * 5.6, h * 2.75 - flow * 0.58);
  float warp = fbm2(uv1 * 0.85 + vec2(0.0, -flow * 0.22));
  float n1 = fbm2(uv1 + vec2((warp - 0.5) * 0.95, -flow * 0.18));
  float n2 = ridged2(vec2(vUv.x * 8.2 + (warp - 0.5) * 0.7, h * 3.8 - flow * 0.82));
  float fine = fbm2(vec2(vUv.x * 14.0, h * 6.5 - flow * 1.15));

  float crestJitter = (n1 - 0.46) * 0.36 + (n2 - 0.46) * 0.30;
  float archDrop = pow(xEdge, 2.0) * 0.24;
  float endDrop = pow(smoothstep(0.62, 1.0, xEdge), 1.45) * 0.44;
  float topLimit = 0.76 + crestJitter - archDrop - endDrop;
  float hardCeilingFade = smoothstep(0.99, 0.80, h);
  float topMask = smoothstep(topLimit + 0.14, topLimit - 0.16, h) * hardCeilingFade;
  float baseMask = smoothstep(0.0, 0.025 + (1.0 - n1) * 0.035, h);
  float sideMask = smoothstep(1.0, 0.74, xEdge + (n1 - 0.5) * 0.20);
  float silhouette = topMask * baseMask * sideMask;
  if (silhouette < 0.008) discard;

  float surgeH = mix(1.0, surgeHeightFactor((vUv.x - 0.5) * 2.0, uTime), uSurge);
  float surgeMult = 1.0 + uSurge * (0.08 + max(0.0, surgeH - 0.74) * 0.50);
  vec3 col = vec3(0.0);
  float alpha = 0.0;
  float glowFactor = uGlow;

  float flicker = 0.60 + 0.40 * pow(0.5 + 0.5 * sin(uTime * 21.0 + vUv.x * 11.0), 2.0);
  vec2 pUv = vec2(vUv.x * 4.5 + (warp - 0.5) * 1.15, h * 2.5 - uTime * 1.0);
  float corona = fbm2(pUv);
  float sheetArc = pow(smoothstep(0.62, 0.96, ridged2(pUv * 1.45 + vec2(uTime * 0.95, -uTime * 0.65))), 3.2);
  float plasmaVeil = smoothstep(0.34, 0.88, corona * 0.65 + n1 * 0.35) * (0.38 + 0.62 * (1.0 - h * 0.62));
  vec3 c = uOuterColor * plasmaVeil * 0.52 + uMidColor * (plasmaVeil * 0.24 + sheetArc * 1.05) + uCoreColor * pow(sheetArc, 2.2) * 1.18;
  col = c * flicker * 0.54;
  alpha = silhouette * clamp(plasmaVeil * 0.16 + sheetArc * 0.36, 0.0, 0.42);

  col = gradeColor(col, uHueShift, uSaturation) * glowFactor * surgeMult;
  gl_FragColor = vec4(col, alpha * grazingFade);
}
`;

const _WALL_BOLT_VERT = `
attribute vec3 aTangent;
attribute float aWidth;
attribute float aAlong;
varying vec2 vUv;

void main() {
  vUv = vec2(aAlong, uv.y);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec3 tangentW = normalize(mat3(modelMatrix) * aTangent);
  vec3 viewDir = normalize(cameraPosition - wp.xyz);
  vec3 sideW = cross(tangentW, viewDir);
  float lenS = length(sideW);
  sideW = lenS > 0.001 ? sideW / lenS : vec3(1.0, 0.0, 0.0);
  wp.xyz += sideW * aWidth;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const _WALL_BOLT_FRAG = `
uniform float uGlow;
uniform float uHueShift;
uniform float uSaturation;
uniform float uOpacity;
uniform vec3 uCoreColor;
uniform vec3 uMidColor;

varying vec2 vUv;


float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm2(vec2 p) {
  float s = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    s += a * vnoise2(p);
    p = rot * p * 2.04 + vec2(17.3, 9.7);
    a *= 0.5;
  }
  return s;
}

float ridged2(vec2 p) {
  float s = 0.0;
  float a = 0.55;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(vnoise2(p) * 2.0 - 1.0);
    s += a * n * n;
    p = rot * p * 2.11 + vec2(11.1, 23.4);
    a *= 0.5;
  }
  return s;
}


vec3 shiftHue(vec3 col, float angle) {
  const vec3 k = vec3(0.57735026919);
  float cosA = cos(angle);
  return col * cosA + cross(k, col) * sin(angle) + k * dot(k, col) * (1.0 - cosA);
}

vec3 gradeColor(vec3 rgb, float hueShift, float saturation) {
  if (abs(hueShift) > 0.001) {
    rgb = max(vec3(0.0), shiftHue(rgb, hueShift));
  }
  if (abs(saturation - 1.0) > 0.001) {
    float luma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    rgb = max(vec3(0.0), mix(vec3(luma), rgb, saturation));
  }
  return rgb;
}


vec3 bendWallPos(vec3 pos, float curvature, float arcRadius) {
  if (curvature <= 0.001) return pos;
  float r = max(1.2, arcRadius);
  float theta = (pos.x / r) * curvature;
  float rad = r + pos.z;
  return vec3(
    sin(theta) * rad,
    pos.y,
    (cos(theta) - 1.0) * rad + curvature * 0.95
  );
}

vec3 bendWallNormal(vec3 nrm, float localX, float curvature, float arcRadius) {
  if (curvature <= 0.001) return nrm;
  float r = max(1.2, arcRadius);
  float theta = (localX / r) * curvature;
  float c = cos(theta);
  float s = sin(theta);
  return normalize(vec3(nrm.x * c + nrm.z * s, nrm.y, -nrm.x * s + nrm.z * c));
}

// Dynamic traveling eruption & breathing height wave for Pulse Wall (0.38x trough -> 1.82x erupting crest!)
float surgeHeightFactor(float u, float t) {
  float sweep = sin(u * 4.2 - t * 3.9) * 0.34 + sin(u * 7.4 + t * 5.2) * 0.16;
  float breath = sin(t * 2.5) * 0.24;
  float geyser = pow(max(0.0, 0.5 + 0.5 * sin(u * 5.2 - t * 4.6)), 2.5) * 0.50;
  float pulse = pow(max(0.0, 0.5 + 0.5 * sin(t * 1.9 - 0.5)), 3.0) * 0.30;
  return clamp(0.72 + sweep + breath + geyser + pulse, 0.38, 1.82);
}


void main() {
  float across = abs(vUv.y - 0.5) * 2.0;
  float core = exp(-across * across * 22.0);
  float halo = exp(-across * across * 3.4);
  float endFade = smoothstep(0.0, 0.10, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
  vec3 col = uMidColor * halo * 1.25 + uCoreColor * core * 2.45;
  col = gradeColor(col, uHueShift, uSaturation) * uGlow;
  float alpha = clamp((halo * 0.78 + core * 0.55) * endFade * uOpacity, 0.0, 1.0);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

function _createWallBoltRibbon(cfg, coreColor, midColor) {
  const segs = cfg.kind === "fork" ? 10 : 16;
  const pts = Array.from({ length: segs + 1 }, () => new THREE.Vector3());
  const vertCount = (segs + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const tangents = new Float32Array(vertCount * 3);
  const widths = new Float32Array(vertCount);
  const alongs = new Float32Array(vertCount);
  const uvs = new Float32Array(vertCount * 2);
  const indices = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    alongs[i * 2] = u; alongs[i * 2 + 1] = u;
    uvs[i * 4] = u; uvs[i * 4 + 1] = 0; uvs[i * 4 + 2] = u; uvs[i * 4 + 3] = 1;
    if (i < segs) { const a = i * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const geometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  const tangentAttr = new THREE.BufferAttribute(tangents, 3);
  const widthAttr = new THREE.BufferAttribute(widths, 1);
  geometry.setAttribute("position", posAttr);
  geometry.setAttribute("aTangent", tangentAttr);
  geometry.setAttribute("aWidth", widthAttr);
  geometry.setAttribute("aAlong", new THREE.BufferAttribute(alongs, 1));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  const material = new THREE.ShaderMaterial({
    vertexShader: _WALL_BOLT_VERT, fragmentShader: _WALL_BOLT_FRAG,
    uniforms: {
      uGlow: { value: 1.2 }, uHueShift: { value: 0 }, uSaturation: { value: 1.05 }, uOpacity: { value: 0.9 },
      uCoreColor: { value: new THREE.Color(...coreColor) }, uMidColor: { value: new THREE.Color(...midColor) },
    },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false; mesh.renderOrder = 23;
  const start = new THREE.Vector3(), end = new THREE.Vector3(), dir = new THREE.Vector3();
  const perpA = new THREE.Vector3(), perpB = new THREE.Vector3(), tan = new THREE.Vector3();
  const api = {
    cfg, mesh, pts, lastFlash: 1,
    update(time, length, height, curvature, arcRadius, scale, turb, opacity, hueRad, sat, glow, surgeMode, parentBolt) {
      let flash = 1.0;
      if (cfg.kind === "fork" && parentBolt) {
        flash = parentBolt.lastFlash * 0.88;
      } else {
        const rate = surgeMode ? 5.2 : 3.6;
        const cycle = time * rate + cfg.seed * 1.73;
        const slot = Math.floor(cycle), frac = cycle - slot;
        const sr = Math.sin(slot * 91.7 + cfg.seed * 47.3) * 43758.5453;
        const r = sr - Math.floor(sr);
        const duty = cfg.kind === "vertical" ? (surgeMode ? 0.90 : 0.80) : (surgeMode ? 0.74 : 0.62);
        flash = r < duty ? (frac < 0.16 ? 1.0 : Math.exp(-(frac - 0.16) * 3.8)) : 0.0;
      }
      api.lastFlash = flash;
      const effOp = opacity * flash;
      material.uniforms.uOpacity.value = effOp;
      material.uniforms.uHueShift.value = hueRad;
      material.uniforms.uSaturation.value = sat;
      material.uniforms.uGlow.value = glow * (1.15 + 0.35 * flash);
      mesh.visible = effOp > 0.035;
      if (!mesh.visible) return;
      const tick = Math.floor(time * 20 + cfg.seed * 7);
      const hash = (k) => { const s = Math.sin(k * 127.1 + tick * 311.7 + cfg.seed * 53.3) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
      if (cfg.kind === "fork" && parentBolt) {
        const pSegs = parentBolt.pts.length - 1;
        const idxF = Math.max(1, Math.min(pSegs - 1, Math.round((cfg.parentT ?? 0.5) * pSegs)));
        start.copy(parentBolt.pts[idxF]);
        const fLen = (cfg.forkLen ?? 1.1) * scale;
        end.set(
          start.x + ((cfg.forkDirX ?? 0.5) + hash(2) * 0.35) * fLen,
          Math.max(0.06, start.y + ((cfg.forkDirY ?? 0.35) + hash(3) * 0.30) * fLen),
          start.z + ((cfg.forkDirZ ?? 0.2) + hash(4) * 0.35) * fLen,
        );
        dir.subVectors(end, start);
        dir.divideScalar(Math.max(0.08, dir.length()));
        const up = Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
        perpA.crossVectors(dir, up).normalize();
        perpB.crossVectors(dir, perpA).normalize();
        const jAmp = (0.10 + turb * 0.16) * scale;
        for (let i = 0; i <= segs; i++) {
          const u = i / segs, env = Math.sin(u * Math.PI * 0.85);
          pts[i].lerpVectors(start, end, u)
            .addScaledVector(perpA, hash(i * 3 + 5) * jAmp * env)
            .addScaledVector(perpB, hash(i * 3 + 11) * jAmp * 0.8 * env);
        }
      } else {
        const halfL = length * 0.5;
        const swayX = Math.sin(time * 2.8 + cfg.seed * 4.2) * 0.12 * length * 0.08;
        const x0 = cfg.u0 * halfL + (cfg.kind === "vertical" ? swayX * 0.25 : swayX);
        const x1 = cfg.u1 * halfL + (cfg.kind === "vertical" ? hash(1) * 0.42 * scale : swayX);
        const surge0 = surgeMode ? _wallSurgeHeightFactor(cfg.u0, time) : 1.0;
        const surge1 = surgeMode ? _wallSurgeHeightFactor(cfg.u1, time) : 1.0;
        const y0 = cfg.h0 * height * surge0;
        const y1 = cfg.h1 * height * surge1 * (0.9 + 0.12 * Math.sin(time * 5.2 + cfg.seed));
        const z0 = cfg.z0 * scale, z1 = cfg.z1 * scale;
        _warpWallPoint(x0, y0, z0, curvature, arcRadius, start);
        _warpWallPoint(x1, y1, z1, curvature, arcRadius, end);
        dir.subVectors(end, start);
        dir.divideScalar(Math.max(0.1, dir.length()));
        const up = Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
        perpA.crossVectors(dir, up).normalize();
        perpB.crossVectors(dir, perpA).normalize();
        const jAmp = (0.14 + turb * 0.24) * scale * (cfg.kind === "cross" ? 1.2 : 1.0);
        for (let i = 0; i <= segs; i++) {
          const u = i / segs, env = Math.sin(u * Math.PI);
          _warpWallPoint(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, z0 + (z1 - z0) * u, curvature, arcRadius, pts[i]);
          pts[i].addScaledVector(perpA, hash(i * 3 + 5) * jAmp * env).addScaledVector(perpB, hash(i * 3 + 11) * jAmp * 0.85 * env);
        }
      }
      for (let i = 0; i <= segs; i++) {
        const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(segs, i + 1)];
        tan.subVectors(next, prev);
        if (tan.lengthSq() < 1e-6) tan.copy(dir); else tan.normalize();
        const u = i / segs;
        const taper = cfg.kind === "fork" ? Math.pow(Math.max(0.05, 1.0 - u), 1.15) : 0.42 + 0.58 * Math.sin(u * Math.PI);
        const w = cfg.width * scale * taper * (0.75 + 0.35 * flash);
        const idx = i * 2;
        posAttr.setXYZ(idx, pts[i].x, pts[i].y, pts[i].z);
        posAttr.setXYZ(idx + 1, pts[i].x, pts[i].y, pts[i].z);
        tangentAttr.setXYZ(idx, tan.x, tan.y, tan.z);
        tangentAttr.setXYZ(idx + 1, tan.x, tan.y, tan.z);
        widthAttr.setX(idx, w); widthAttr.setX(idx + 1, -w);
      }
      posAttr.needsUpdate = true; tangentAttr.needsUpdate = true; widthAttr.needsUpdate = true;
    },
    dispose() { geometry.dispose(); material.dispose(); },
  };
  return api;
}

function _createVolumetricWall(wSpec) {
  const group = new THREE.Group();
  const tmpPos = new THREE.Vector3();

  const groundGeom = new THREE.PlaneGeometry(wSpec.length + 0.65, Math.max(1.25, wSpec.thickness * 1.38), 48, 12);
  groundGeom.rotateX(-Math.PI / 2);
  const groundMat = new THREE.ShaderMaterial({
    vertexShader: _WALL_GROUND_VERT, fragmentShader: _WALL_GROUND_FRAG,
    uniforms: {
      uTime: { value: 0 }, uFlowSpeed: { value: wSpec.flowSpeed }, uTurbulence: { value: 0.25 },
      uGlow: { value: 1.15 }, uHueShift: { value: 0 }, uSaturation: { value: 1.05 },
      uCurvature: { value: 0 }, uArcRadius: { value: 3.1 }, uSurge: { value: 0 },
      uCoreColor: { value: new THREE.Color(...wSpec.coreColor) },
      uMidColor: { value: new THREE.Color(...wSpec.midColor) },
      uOuterColor: { value: new THREE.Color(...wSpec.outerColor) },
    },
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const groundMesh = new THREE.Mesh(groundGeom, groundMat);
  groundMesh.position.y = 0.012; groundMesh.frustumCulled = false; groundMesh.renderOrder = 16;
  group.add(groundMesh);

  const columnsGeom = _createMergedWallPlumesGeom(wSpec.length, wSpec.height, wSpec.thickness, false);
  const columnsMat = new THREE.ShaderMaterial({
    vertexShader: _WALL_VOLUME_VERT, fragmentShader: _WALL_VOLUME_FRAG,
    uniforms: {
      uTime: { value: 0 }, uFlowSpeed: { value: wSpec.flowSpeed }, uTurbulence: { value: 0.25 },
      uGlow: { value: 1.15 }, uHueShift: { value: 0 }, uSaturation: { value: 1.05 },
      uCurvature: { value: 0 }, uArcRadius: { value: 3.1 }, uVolumeLayer: { value: 0 }, uSurge: { value: 0 },
      uCoreColor: { value: new THREE.Color(...wSpec.coreColor) },
      uMidColor: { value: new THREE.Color(...wSpec.midColor) },
      uOuterColor: { value: new THREE.Color(...wSpec.outerColor) },
    },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
  });
  const columnsMesh = new THREE.Mesh(columnsGeom, columnsMat);
  columnsMesh.frustumCulled = false; columnsMesh.renderOrder = 18;
  group.add(columnsMesh);

  const shellGeom = _createMergedWallPlumesGeom(wSpec.length, wSpec.height, wSpec.thickness * 0.56 * 1.85, true);
  const shellMat = new THREE.ShaderMaterial({
    vertexShader: _WALL_VOLUME_VERT, fragmentShader: _WALL_VOLUME_FRAG,
    uniforms: {
      uTime: { value: 0 }, uFlowSpeed: { value: wSpec.flowSpeed }, uTurbulence: { value: 0.25 },
      uGlow: { value: 1.15 }, uHueShift: { value: 0 }, uSaturation: { value: 1.05 },
      uCurvature: { value: 0 }, uArcRadius: { value: 3.1 }, uVolumeLayer: { value: 1 }, uSurge: { value: 0 },
      uCoreColor: { value: new THREE.Color(...wSpec.coreColor) },
      uMidColor: { value: new THREE.Color(...wSpec.midColor) },
      uOuterColor: { value: new THREE.Color(...wSpec.outerColor) },
    },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
  });
  const shellMesh = new THREE.Mesh(shellGeom, shellMat);
  shellMesh.frustumCulled = false; shellMesh.renderOrder = 20;
  group.add(shellMesh);

  const curtainGeom = new THREE.PlaneGeometry(wSpec.length, wSpec.height, 72, 36);
  curtainGeom.translate(0, wSpec.height * 0.5, 0);
  const curtainMat = new THREE.ShaderMaterial({
    vertexShader: _WALL_CURTAIN_VERT, fragmentShader: _WALL_CURTAIN_FRAG,
    uniforms: {
      uTime: { value: 0 }, uFlowSpeed: { value: wSpec.flowSpeed }, uTurbulence: { value: 0.25 },
      uGlow: { value: 1.15 }, uHueShift: { value: 0 }, uSaturation: { value: 1.05 },
      uCurvature: { value: 0 }, uArcRadius: { value: 3.1 }, uSurge: { value: 0 },
      uCoreColor: { value: new THREE.Color(...wSpec.coreColor) },
      uMidColor: { value: new THREE.Color(...wSpec.midColor) },
      uOuterColor: { value: new THREE.Color(...wSpec.outerColor) },
    },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const curtainMesh = new THREE.Mesh(curtainGeom, curtainMat);
  curtainMesh.frustumCulled = false; curtainMesh.renderOrder = 19;
  group.add(curtainMesh);
  const spireGeoms = [], spireMat = null, spires = [];

  const bolts = [];
  const vCount = 14, cCount = 12;
  for (let i = 0; i < vCount; i++) {
    const u = -0.88 + (i / (vCount - 1)) * 1.76, arch = 1.0 - Math.pow(Math.abs(u), 2.1) * 0.34;
    const z = ((i % 3) - 1) * 0.36 + (i % 2 === 0 ? 0.08 : -0.08);
    const b = _createWallBoltRibbon({ kind: "vertical", u0: u, u1: u + (i % 2 === 0 ? 1 : -1) * 0.10, h0: 0.01 + ((i * 7) % 5) * 0.018, h1: arch * (0.76 + ((i * 29) % 7) * 0.044), z0: z, z1: -z * 0.68, width: 0.068, seed: i * 1.9 + 0.4 }, wSpec.coreColor, wSpec.midColor);
    bolts.push(b); group.add(b.mesh);
  }
  for (let i = 0; i < cCount; i++) {
    const span = 0.48, uStart = -0.86 + (i / Math.max(1, cCount - 1)) * (1.72 - span), hBase = 0.16 + (i % 4) * 0.19, z = (i % 2 === 0 ? 1 : -1) * 0.28;
    const b = _createWallBoltRibbon({ kind: "cross", u0: uStart, u1: uStart + span, h0: hBase, h1: Math.min(0.86, hBase + (i % 2 === 0 ? 1 : -1) * 0.15), z0: z, z1: -z, width: 0.048, seed: 10 + i * 2.7 }, wSpec.coreColor, wSpec.midColor);
    bolts.push(b); group.add(b.mesh);
  }
  for (let i = 0; i < 8; i++) {
    const u = -0.78 + (i / 7) * 1.56, hBase = 0.20 + ((i * 2) % 4) * 0.17;
    const b = _createWallBoltRibbon({ kind: "depth", u0: u, u1: u + (i % 2 === 0 ? 0.06 : -0.06), h0: hBase, h1: Math.min(0.82, hBase + 0.16), z0: -0.46, z1: 0.46, width: 0.044, seed: 30 + i * 3.3 }, wSpec.coreColor, wSpec.midColor);
    bolts.push(b); group.add(b.mesh);
  }
  for (let f = 0; f < 22; f++) {
    const b = _createWallBoltRibbon({ kind: "fork", u0: 0, u1: 0, h0: 0, h1: 0, z0: 0, z1: 0, width: 0.026 + (f % 3) * 0.005, seed: 50 + f * 3.7, parentIdx: f % (vCount + cCount), parentT: 0.28 + (f % 5) * 0.13, forkDirX: (f % 2 === 0 ? 1 : -1) * (0.42 + (f % 3) * 0.18), forkDirY: 0.24 + ((f + 1) % 3) * 0.22, forkDirZ: ((f % 3) - 1) * 0.40, forkLen: 0.80 + (f % 4) * 0.22 }, wSpec.coreColor, wSpec.midColor);
    bolts.push(b); group.add(b.mesh);
  }
  const pillarGeom = null, pillarMat = null, pillars = [];

  const baseLightColor = new THREE.Color(...wSpec.midColor);
  const lights = [];
  for (const u of [-0.62, 0, 0.62]) {
    const light = new THREE.PointLight(baseLightColor, wSpec.lightIntensity * 0.5, wSpec.lightRange, 1.5);
    group.add(light);
    lights.push({ light, u });
  }

  return {
    group,
    getActiveLightColor() {
      return lights[1] ? lights[1].light.color : baseLightColor;
    },
    update(centerPos, time, curvature, surgeMode, o) {
      group.position.copy(centerPos);
      const scale = Math.max(0.35, o.scale), heightScale = Math.max(0.45, o.coreScale);
      const length = wSpec.length * scale, height = wSpec.height * scale * heightScale;
      const arcRadius = Math.max(1.9, wSpec.length * 0.43), surgeVal = surgeMode ? 1 : 0;
      const flowSpeed = wSpec.flowSpeed * Math.max(0.35, o.flowMult) * (surgeMode ? 1.65 : 1.0);

      groundMesh.scale.set(scale, 1, scale);
      groundMat.uniforms.uTime.value = time; groundMat.uniforms.uFlowSpeed.value = flowSpeed;
      groundMat.uniforms.uTurbulence.value = o.turbulence; groundMat.uniforms.uGlow.value = o.glow;
      groundMat.uniforms.uHueShift.value = o.hueRad; groundMat.uniforms.uSaturation.value = o.sat;
      groundMat.uniforms.uCurvature.value = curvature; groundMat.uniforms.uArcRadius.value = arcRadius;
      groundMat.uniforms.uSurge.value = surgeVal;

      for (const [m, mat] of [[columnsMesh, columnsMat], [shellMesh, shellMat], [curtainMesh, curtainMat]]) {
        m.scale.set(scale, scale * heightScale, scale);
        mat.uniforms.uTime.value = time; mat.uniforms.uFlowSpeed.value = flowSpeed;
        mat.uniforms.uTurbulence.value = o.turbulence; mat.uniforms.uGlow.value = o.glow;
        mat.uniforms.uHueShift.value = o.hueRad; mat.uniforms.uSaturation.value = o.sat;
        mat.uniforms.uCurvature.value = curvature; mat.uniforms.uArcRadius.value = arcRadius;
        mat.uniforms.uSurge.value = surgeVal;
      }

      if (spireMat) {
        spireMat.uniforms.uTime.value = time;
        spireMat.uniforms.uGlow.value = o.glow * (surgeMode ? 1.18 + 0.14 * Math.sin(time * 3.5) : 1.0);
        spireMat.uniforms.uHueShift.value = o.hueRad; spireMat.uniforms.uSaturation.value = o.sat;
        for (const s of spires) {
          const localX = s.u * wSpec.length * 0.5;
          _warpWallPoint(localX, 0, s.zOff, curvature, arcRadius, tmpPos);
          const yEmbed = (s.isBaseChunk ? -0.10 : s.heightFrac < 0.5 ? -0.14 : -0.18) * scale;
          s.mesh.position.set(tmpPos.x * scale, yEmbed, tmpPos.z * scale);
          let surgeY = 1.0;
          if (surgeMode && !s.isBaseChunk) {
            const raw = (_wallSurgeHeightFactor(s.u, time) - 0.38) / (1.82 - 0.38);
            const stepped = raw < 0.35 ? raw * 0.35 : raw > 0.7 ? 0.82 + (raw - 0.7) * 0.6 : 0.12 + (raw - 0.35) * 2.0;
            surgeY = 0.84 + Math.max(0, Math.min(1, stepped)) * 0.44;
          }
          const r = s.radiusScale * scale * (surgeMode && !s.isBaseChunk ? 0.96 + (surgeY - 0.84) * 0.14 : 1.0);
          s.mesh.scale.set(r, wSpec.height * s.heightFrac * scale * heightScale * surgeY, r * 0.88);
          s.mesh.rotation.set(s.tiltX, s.rotY + (curvature > 0.001 ? (localX / arcRadius) * curvature : 0), s.tiltZ);
        }
      }

      if (bolts.length > 0) {
        const bAlpha = surgeMode ? 1.0 : 0.92;
        for (let i = 0; i < bolts.length; i++) {
          const b = bolts[i];
          const parent = b.cfg.kind === "fork" && b.cfg.parentIdx !== undefined ? bolts[b.cfg.parentIdx] : undefined;
          b.update(time, length, height, curvature, arcRadius * scale, scale, surgeMode ? o.turbulence * 1.55 : o.turbulence, bAlpha, o.hueRad, o.sat, o.glow * (surgeMode ? 1.22 : 1.05), surgeMode, parent);
        }
      }

      if (pillarMat) {
        pillarMat.uniforms.uTime.value = time;
        pillarMat.uniforms.uGlow.value = o.glow * (surgeMode ? 1.18 : 1.0);
        pillarMat.uniforms.uHueShift.value = o.hueRad; pillarMat.uniforms.uSaturation.value = o.sat;
        pillarMat.uniforms.uOpacity.value = surgeMode ? 0.32 + 0.07 * Math.sin(time * 3.8) : 0.26;
        for (const p of pillars) {
          const localX = p.u * wSpec.length * 0.5;
          _warpWallPoint(localX, 0, p.zOff, curvature, arcRadius, tmpPos);
          p.mesh.position.set(tmpPos.x * scale, -0.02 * scale, tmpPos.z * scale);
          const surgeY = surgeMode ? _wallSurgeHeightFactor(p.u, time) : 1.0;
          const r = p.widthScale * scale * (surgeMode ? 0.92 + surgeY * 0.14 : 1.0);
          p.mesh.scale.set(r, height * p.heightFrac * surgeY, r);
          p.mesh.rotation.set(0, curvature > 0.001 ? (localX / arcRadius) * curvature : 0, p.tiltZ);
        }
      }

      const hsl = { h: 0, s: 0, l: 0 };
      baseLightColor.getHSL(hsl);
      const shiftedH = (hsl.h + o.hueDeg / 360 + 10) % 1, shiftedS = Math.min(1, hsl.s * o.sat);
      for (let i = 0; i < lights.length; i++) {
        const entry = lights[i], localX = entry.u * wSpec.length * 0.5;
        const surgeY = surgeMode ? _wallSurgeHeightFactor(entry.u, time) : 1.0;
        _warpWallPoint(localX, 1.55 * heightScale * surgeY, 0.45, curvature, arcRadius, tmpPos);
        entry.light.position.set(tmpPos.x * scale, tmpPos.y * scale, tmpPos.z * scale);
        const flicker = 1 + Math.sin(time * 18 + i * 2.1) * 0.14;
        entry.light.intensity = wSpec.lightIntensity * (i === 1 ? 0.56 : 0.36) * (surgeMode ? 0.85 + surgeY * 0.55 : 1.0) * o.glow * scale * flicker;
        entry.light.color.setHSL(shiftedH, shiftedS, hsl.l);
      }
    },
    dispose() {
      groundGeom.dispose(); groundMat.dispose();
      columnsGeom.dispose(); columnsMat.dispose();
      shellGeom.dispose(); shellMat.dispose();
      curtainGeom.dispose(); curtainMat.dispose();
      for (const g of spireGeoms) g.dispose();
      if (spireMat) spireMat.dispose();
      if (pillarGeom) pillarGeom.dispose();
      if (pillarMat) pillarMat.dispose();
      for (const b of bolts) b.dispose();
    },
  };
}

export function createVfx(userOptions = {}) {
  const opts = { ...defaultOptions, ...userOptions };
  const group = new THREE.Group();
  const rng = _createRng(42801);

  const pos = new THREE.Vector3(0, 0, 0);
  const prevPos = new THREE.Vector3(0, 0, 0);
  const dir = new THREE.Vector3(1, 0, 0);
  const backDir = new THREE.Vector3(-1, 0, 0);
  const beamStartPos = new THREE.Vector3(-5.6, 1.65, 0);
  const beamEndPos = new THREE.Vector3(3.18, 1.65, 0);
  const beamDir = new THREE.Vector3(1, 0, 0);
  const beamBackDir = new THREE.Vector3(-1, 0, 0);
  const beamSamplePos = new THREE.Vector3();
  let beamHasImpact = true;
  let isStationary = Boolean(userOptions && userOptions.stationary);
  let hasPrev = false;
  let elapsed = 0;
  let phase = "active"; // "active" | "impact" | "stopping" | "finished"
  let impactAge = 99;

  // Build emitters from template spec
  const theme = SPEC.element;
  const impactPal = _IMPACT_PALETTE;
  const makeEmitterEntry = (em) => {
    const cap = Math.max(32, em.maxParticles || 250);
    const renderOrder =
      em.role === "smoke" ? 1 : em.role === "trail" ? 2 : em.role === "ember" ? 3 : em.role === "accent" ? 4 : 5;
    const layer = _createInstancedLayer(
      cap,
      em.renderer.material.spriteKind,
      em.renderer.material.name + " " + (em.renderer.material.textureName || ""),
      em.renderer.material.blendMode,
      em.renderer.renderMode === "stretchedBillboard",
      renderOrder,
      em.renderer.lengthScale || 1,
      em.renderer.velocityScale || 0,
      theme,
    );
    group.add(layer.mesh);
    const slots = Array.from({ length: cap }, () => ({
      alive: false, age: 0, life: 1, px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0,
      fx: 0, fy: 0, fz: 0, velAddX: 0, velAddY: 0, velAddZ: 0,
      baseSize: 1, rot: 0, rotRand: 0.5, sizeRand: 0.5, colorRand: 0.5, startColor: [1, 1, 1, 1],
    }));
    return { em, cap, layer, slots, timeAcc: 0, distAcc: 0, elapsed: 0, burstFired: new Set(), active: 0 };
  };
  const emitters = SPEC.emitters.map(makeEmitterEntry);

  // Volumetric beam runtime (populated only for beam templates)
  const beamLayer = SPEC.beam ? _createVolumetricBeam(SPEC.beam) : null;
  if (beamLayer) group.add(beamLayer.group);

  // Volumetric blast runtime pool (3 concurrent slots so overlapping detonations never cut off previous blasts)
  const blastSlots = SPEC.blast
    ? [0, 1, 2].map(() => {
        const layer = _createVolumetricBlast(SPEC.blast);
        group.add(layer.group);
        return { layer, pos: new THREE.Vector3(0, 1.38, 0), age: -1 };
      })
    : [];
  const blastPos = new THREE.Vector3(0, 1.38, 0);
  const blastUp = new THREE.Vector3(0, 1, 0);
  let blastNextSlot = 0;
  let blastHasTriggered = false;
  let blastPendingBurst = false;
  let blastNovaAccum = 0;

  // Volumetric aura runtime (populated only for aura templates)
  const auraLayer = SPEC.aura ? _createVolumetricAura(SPEC.aura) : null;
  if (auraLayer) group.add(auraLayer.group);
  const auraUp = new THREE.Vector3(0, 1, 0);

  // Volumetric wall runtime (populated only for wall templates)
  const wallLayer = SPEC.wall ? _createVolumetricWall(SPEC.wall) : null;
  if (wallLayer) group.add(wallLayer.group);
  let wallCurvature = Number(userOptions && userOptions.curvature) || 0;
  function setCurvature(c) { wallCurvature = Math.max(0, Math.min(1, Number(c) || 0)); }

  // Volumetric core / charge runtime (populated only for core or charge templates)
  const coreLayer = SPEC.core ? _createVolumetricCore(SPEC.core) : null;
  if (coreLayer) group.add(coreLayer.group);
  const chargeLayer = SPEC.charge ? _createVolumetricCharge(SPEC.charge) : null;
  if (chargeLayer) group.add(chargeLayer.group);
  let chargeIntensity = 1.0;
  function setChargeLevel(lvl) { chargeIntensity = Math.max(0.35, Math.min(1.5, Number(lvl) || 1.0)); }
  const beamStartEmitters = SPEC.beam ? (SPEC.beam.startEmitters || []).map(makeEmitterEntry) : [];
  const beamImpactEmitters = SPEC.beam ? (SPEC.beam.impactEmitters || []).map(makeEmitterEntry) : [];
  const makeLightEntry = (l, mult = 1.4) => {
    const baseColor = new THREE.Color(l.color[0], l.color[1], l.color[2]);
    const light = new THREE.PointLight(baseColor, l.intensity * mult, l.range * 1.4, 1.5);
    group.add(light);
    return { light, baseIntensity: l.intensity * mult, flickerSpeed: l.flickerSpeed || 12, flickerAmount: l.flickerAmount || 0.16, baseColor };
  };
  const beamStartLights = SPEC.beam ? (SPEC.beam.startLights || []).map((l) => makeLightEntry(l, 1.2)) : [];
  const beamImpactLights = SPEC.beam ? (SPEC.beam.impactLights || []).map((l) => makeLightEntry(l, 1.4)) : [];
  const beamMidLight = SPEC.beam
    ? (() => {
        const bc = new THREE.Color(...SPEC.beam.midColor);
        const light = new THREE.PointLight(bc, 2.2, 11, 1.5);
        group.add(light);
        return { light, baseIntensity: 2.2, flickerSpeed: 11, flickerAmount: 0.16, baseColor: bc };
      })()
    : null;

  // Dynamic projectile lights
  const lights = (SPEC.lights || []).map((l) => makeLightEntry(l, 1.4));

  // Impact burst layers triggered by hit(worldPos?, worldNormal?) — Missile only
  const isWater = Boolean(impactPal && impactPal.waterSplash);
  const burstSprite = isWater ? "splash" : "flame";
  const burstBlend = isWater ? "alpha" : "additive";
  const sparkBlend = isWater ? "alpha" : "additive";
  const impactSmoke = impactPal ? { layer: _createInstancedLayer(36, "smoke", isWater ? "water_mist impact" : impactPal.hint, "alpha", false, 8, 1.6, 0.08, theme), glowScale: 1.0, slots: [] } : null;
  const impactFlame = impactPal ? { layer: _createInstancedLayer(64, burstSprite, isWater ? "water splash impact" : impactPal.hint, burstBlend, false, 18, 1.6, 0.08, theme), glowScale: 1.1, slots: [] } : null;
  const impactSpark = impactPal ? { layer: _createInstancedLayer(isWater ? 144 : 96, impactPal.sparkSprite, isWater ? "water_bead impact" : impactPal.hint, sparkBlend, true, 21, 1.6, 0.08, theme), glowScale: 1.25, slots: [] } : null;
  const impactDroplet = impactPal && isWater
    ? { layer: _createInstancedLayer(128, "ember", "water_globule impact", "alpha", false, 22, 1.6, 0.08, theme), glowScale: 1.15, slots: [] }
    : null;
  const impactFlash = impactPal ? { layer: _createInstancedLayer(16, "glow", impactPal.hint, "additive", false, 24, 1.6, 0.08, theme), glowScale: 1.15, slots: [] } : null;
  const impactLayers = impactPal
    ? (impactDroplet
        ? [impactSmoke, impactFlame, impactSpark, impactDroplet, impactFlash]
        : [impactSmoke, impactFlame, impactSpark, impactFlash])
    : [];
  for (const il of impactLayers) {
    group.add(il.layer.mesh);
    const cap = il.layer.geom.instanceCount;
    il.slots = Array.from({ length: cap }, () => ({
      alive: false, age: 0, life: 1, px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0,
      s0: 1, s1: 0, rot: 0, rotSpd: 0, grav: 0, drag: 0, bounce: false, r: 1, g: 1, b: 1, a: 1,
    }));
    il.active = 0;
  }
  const impactLight = impactPal ? new THREE.PointLight(0xff8a2b, 0, 16, 1.5) : null;
  if (impactLight) group.add(impactLight);

  // Heat-haze / refraction shimmer + impact shockwave distortion ring — Missile only
  const distortion = _DISTORTION_CFG ? _createDistortionLayer() : null;
  if (distortion) {
    group.add(distortion.coreMesh);
    group.add(distortion.shockMesh);
  }

  // Optional 3D animated sphere core defined by missile/styles/<element>.ts
  const missileCore = typeof _createMissileCoreLayer === "function" ? _createMissileCoreLayer() : null;
  if (missileCore) group.add(missileCore.mesh);

  function spawnImpactSlot(il, init) {
    for (const s of il.slots) {
      if (!s.alive) { Object.assign(s, init, { alive: true, age: 0 }); return; }
    }
  }

  function sampleShapeOffsetAndDir(sh, scale) {
    if (!sh || !sh.enabled) return [0, 0, 0, 0, 1, 0];
    const r = (sh.radius || 0.05) * scale;
    const u = rng();
    const v = rng();
    const theta = 2 * Math.PI * u;
    const phi = Math.acos(2 * v - 1);
    const dx = Math.sin(phi) * Math.cos(theta);
    const dy = Math.sin(phi) * Math.sin(theta);
    const dz = Math.cos(phi);

    if (sh.type === "sphere" || sh.type === "hemisphere") {
      const dist = r * Math.cbrt(rng());
      const yDir = sh.type === "hemisphere" ? Math.abs(dy) : dy;
      return [dx * dist, yDir * dist, dz * dist, dx, yDir, dz];
    }
    if (sh.type === "circle") {
      const thick = Math.max(0.04, Math.min(1, sh.radiusThickness ?? 1));
      const inner = 1 - thick;
      const rad = r * Math.sqrt(inner * inner + rng() * (1 - inner * inner));
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const dirX = -sinT * 0.36 + cosT * (0.06 + (rng() - 0.5) * 0.18);
      const dirY = 0.92 + (rng() - 0.5) * 0.12;
      const dirZ = cosT * 0.36 + sinT * (0.06 + (rng() - 0.5) * 0.18);
      const dLen = Math.hypot(dirX, dirY, dirZ) || 1;
      return [cosT * rad, 0.04 + rng() * 0.14, sinT * rad, dirX / dLen, dirY / dLen, dirZ / dLen];
    }
    if (sh.type === "box" && sh.boxScale) {
      const emPos = (sh._emPos) || [0, 0, 0];
      const bx = (emPos[0] + (rng() - 0.5) * sh.boxScale[0]) * scale;
      const by = (emPos[1] + (rng() - 0.5) * sh.boxScale[1]) * scale;
      const bz = (emPos[2] + (rng() - 0.5) * sh.boxScale[2]) * scale;
      const rda = Math.max(0, Math.min(1, sh.randomDirectionAmount ?? 0.5));
      const mx = dx * rda, my = (1 - rda) + dy * rda, mz = dz * rda;
      const mLen = Math.hypot(mx, my, mz) || 1;
      return [bx, by, bz, mx / mLen, my / mLen, mz / mLen];
    }
    const coneRad = r * Math.sqrt(rng());
    const spread = Math.tan(((sh.angle || 25) * Math.PI) / 180);
    const cx = Math.cos(theta) * coneRad;
    const cy = Math.sin(theta) * coneRad;
    const cLen = Math.hypot(Math.cos(theta) * spread, Math.sin(theta) * spread, -1) || 1;
    return [cx, cy, 0, (Math.cos(theta) * spread) / cLen, (Math.sin(theta) * spread) / cLen, -1 / cLen];
  }

  function spawnEmitterParticle(e, spawnPos, driftDir, driftSpeed, scale, roleScale, lifeMult, speedMult, reboundNormal, lineSegment, wallCurve) {
    const slot = e.slots.find((s) => !s.alive);
    if (!slot) return;
    const em = e.em;
    const normT = em.duration > 0 ? (e.elapsed % em.duration) / em.duration : 0;
    if (em.shape && em.position) em.shape._emPos = em.position;
    let [ox, oy, oz, dx, dy, dz] = sampleShapeOffsetAndDir(em.shape, scale);
    if (reboundNormal) {
      const nDotO = ox * reboundNormal.x + oy * reboundNormal.y + oz * reboundNormal.z;
      if (nDotO < 0) { ox -= 2 * nDotO * reboundNormal.x; oy -= 2 * nDotO * reboundNormal.y; oz -= 2 * nDotO * reboundNormal.z; }
      const nDotD = dx * reboundNormal.x + dy * reboundNormal.y + dz * reboundNormal.z;
      if (nDotD < 0.08) { dx -= 1.85 * nDotD * reboundNormal.x; dy -= 1.85 * nDotD * reboundNormal.y; dz -= 1.85 * nDotD * reboundNormal.z; }
      dx += reboundNormal.x * 0.42; dy += reboundNormal.y * 0.42 + 0.14; dz += reboundNormal.z * 0.42;
      const dLen = Math.hypot(dx, dy, dz) || 1;
      dx /= dLen; dy /= dLen; dz /= dLen;
    }
    const spd = _evalCurve(em.startSpeed, normT, rng()) * scale * speedMult;

    slot.alive = true;
    slot.age = 0;
    slot.life = Math.max(0.05, _evalCurve(em.startLifetime, normT, rng()) * lifeMult);
    slot.baseSize = Math.max(0.02, _evalCurve(em.startSize, normT, rng()) * scale * roleScale);
    slot.rot = _evalCurve(em.startRotation, normT, rng());
    slot.rotRand = rng();
    slot.sizeRand = rng();
    slot.colorRand = rng();
    _evalMinMaxGradient(em.startColor, normT, rng(), slot.startColor);

    if (em.simulationSpace === "world") {
      if (lineSegment) {
        const segT = 0.05 + rng() * 0.90;
        slot.px = lineSegment.start.x + (lineSegment.end.x - lineSegment.start.x) * segT + ox;
        slot.py = lineSegment.start.y + (lineSegment.end.y - lineSegment.start.y) * segT + oy;
        slot.pz = lineSegment.start.z + (lineSegment.end.z - lineSegment.start.z) * segT + oz;
      } else if (wallCurve && wallCurve.curvature > 0.001) {
        const tmpW = _warpWallPoint(ox, oy, oz, wallCurve.curvature, wallCurve.arcRadius, new THREE.Vector3());
        slot.px = spawnPos.x + tmpW.x;
        slot.py = spawnPos.y + tmpW.y;
        slot.pz = spawnPos.z + tmpW.z;
      } else {
        slot.px = spawnPos.x + ox;
        slot.py = spawnPos.y + oy;
        slot.pz = spawnPos.z + oz;
      }
    } else {
      slot.px = ox;
      slot.py = oy;
      slot.pz = oz;
    }
    slot.vx = dx * spd + (driftSpeed > 0 ? driftDir.x * driftSpeed : 0);
    slot.vy = dy * spd + (driftSpeed > 0 ? driftDir.y * driftSpeed : 0);
    slot.vz = dz * spd + (driftSpeed > 0 ? driftDir.z * driftSpeed : 0);

    if (em.forceOverLifetime && em.forceOverLifetime.enabled) {
      slot.fx = _evalCurve(em.forceOverLifetime.x, 0, rng()) * scale;
      slot.fy = _evalCurve(em.forceOverLifetime.y, 0, rng()) * scale;
      slot.fz = _evalCurve(em.forceOverLifetime.z, 0, rng()) * scale;
    } else {
      slot.fx = 0;
      slot.fy = 0;
      slot.fz = 0;
    }

    if (em.velocityOverLifetime && em.velocityOverLifetime.enabled) {
      slot.velAddX = _evalCurve(em.velocityOverLifetime.x, 0, rng()) * scale;
      slot.velAddY = _evalCurve(em.velocityOverLifetime.y, 0, rng()) * scale;
      slot.velAddZ = _evalCurve(em.velocityOverLifetime.z, 0, rng()) * scale;
    } else {
      slot.velAddX = 0;
      slot.velAddY = 0;
      slot.velAddZ = 0;
    }
  }

  function setPosition(x, y, z) {
    pos.set(x, y, z);
    if (!hasPrev) { prevPos.copy(pos); hasPrev = true; }
  }

  function setDirection(x, y, z) {
    dir.set(x, y, z);
    if (dir.lengthSq() > 1e-6) {
      dir.normalize();
      backDir.copy(dir).negate();
    }
  }

  function setStationary(enabled) {
    isStationary = Boolean(enabled);
  }

  function trigger(a, b, c) {
    if (a && typeof a === "object") {
      blastPos.copy(a);
    } else if (a !== undefined) {
      blastPos.set(a || 0, b || 0, c || 0);
    }
    pos.copy(blastPos);
    if (blastSlots.length > 0) {
      const slot = blastSlots[blastNextSlot];
      blastNextSlot = (blastNextSlot + 1) % blastSlots.length;
      slot.pos.copy(blastPos);
      slot.age = 0;
    }
    blastHasTriggered = true;
    blastPendingBurst = true;
    phase = "active";
  }

  function setEndpoints(a, b, c, d, e, f, g) {
    if (a && typeof a === "object" && b && typeof b === "object") {
      beamStartPos.copy(a);
      beamEndPos.copy(b);
      beamHasImpact = c !== undefined ? Boolean(c) : true;
    } else {
      beamStartPos.set(a || 0, b || 0, c || 0);
      beamEndPos.set(d || 0, e || 0, f || 0);
      beamHasImpact = g !== undefined ? Boolean(g) : true;
    }
    beamDir.subVectors(beamEndPos, beamStartPos);
    if (beamDir.lengthSq() > 1e-6) beamDir.normalize();
    else beamDir.set(1, 0, 0);
    beamBackDir.copy(beamDir).negate();
  }

  function hit(worldPosition, worldNormal) {
    if (phase === "impact" || phase === "finished") return;
    if (!impactPal || !impactLight || !distortion) {
      phase = "stopping";
      return;
    }
    if (worldPosition) pos.copy(worldPosition);
    const normal = worldNormal ? worldNormal.clone().normalize() : dir.clone().negate().normalize();
    const scale = (opts.scale ?? 100) / 100;
    const densityMult = (opts.density ?? 100) / 100;
    const lifeMult = (opts.lifetime ?? 100) / 100;

    phase = "impact";
    impactAge = 0;
    impactLight.position.copy(pos).addScaledVector(normal, 0.35);
    distortion.shockMesh.position.copy(pos);
    distortion.shockAge = 0;
    distortion.shockScale = scale;
    distortion.shockMesh.visible = true;

    spawnImpactSlot(impactFlash, {
      life: (isWater ? 0.16 : 0.22) * lifeMult, px: pos.x, py: pos.y, pz: pos.z,
      vx: normal.x * 0.4, vy: normal.y * 0.4, vz: normal.z * 0.4,
      s0: (isWater ? 0.9 : 1.5) * scale, s1: (isWater ? 2.4 : 4.2) * scale, rot: rng() * Math.PI * 2, rotSpd: 1.2,
      grav: 0, drag: 2, bounce: false, r: impactPal.flash[0], g: impactPal.flash[1], b: impactPal.flash[2], a: isWater ? 0.42 : 0.92,
    });

    const up = Math.abs(normal.y) < 0.95 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const t1 = new THREE.Vector3().crossVectors(normal, up).normalize();
    const t2 = new THREE.Vector3().crossVectors(normal, t1).normalize();

    const flameCount = Math.min(36, Math.max(10, Math.round((isWater ? 18 : 20) * densityMult)));
    for (let i = 0; i < flameCount; i++) {
      const ang = rng() * Math.PI * 2;
      const rSpd = (1.6 + rng() * 4.2) * scale;
      const nSpd = (0.8 + rng() * 3.6) * scale;
      const vx = normal.x * nSpd + (t1.x * Math.cos(ang) + t2.x * Math.sin(ang)) * rSpd;
      const vy = normal.y * nSpd + (t1.y * Math.cos(ang) + t2.y * Math.sin(ang)) * rSpd + (isWater ? 0.9 : 0.6) * scale;
      const vz = normal.z * nSpd + (t1.z * Math.cos(ang) + t2.z * Math.sin(ang)) * rSpd;
      const v = 0.85 + rng() * 0.25;
      spawnImpactSlot(impactFlame, {
        life: (isWater ? 0.34 + rng() * 0.28 : 0.32 + rng() * 0.28) * lifeMult, px: pos.x, py: pos.y, pz: pos.z,
        vx, vy, vz, s0: (isWater ? 0.42 + rng() * 0.48 : 0.55 + rng() * 0.75) * scale, s1: (isWater ? 1.3 + rng() * 0.85 : 1.55 + rng() * 1.1) * scale,
        rot: rng() * Math.PI * 2, rotSpd: (rng() - 0.5) * (isWater ? 2.8 : 5.5), grav: (isWater ? -4.2 : 1.4) * scale, drag: isWater ? 2.8 : 3.2,
        bounce: false, r: Math.min(1, (isWater ? 0.78 : impactPal.burst[0]) * v), g: Math.min(1, (isWater ? 0.94 : impactPal.burst[1]) * v), b: Math.min(1, (isWater ? 1.0 : impactPal.burst[2]) * v), a: isWater ? 0.56 : 0.85,
      });
    }

    const sparkCount = Math.min(isWater ? 128 : 64, Math.max(isWater ? 36 : 18, Math.round((isWater ? 96 : 42) * densityMult)));
    for (let i = 0; i < sparkCount; i++) {
      const ang = rng() * Math.PI * 2;
      const rSpd = (isWater ? 2.0 + rng() * 6.8 : 2.4 + rng() * 6.4) * scale;
      const nSpd = (isWater ? 1.2 + rng() * 6.6 : 2.0 + rng() * 7.2) * scale;
      const vx = normal.x * nSpd + (t1.x * Math.cos(ang) + t2.x * Math.sin(ang)) * rSpd;
      const vy = normal.y * nSpd + (t1.y * Math.cos(ang) + t2.y * Math.sin(ang)) * rSpd + (isWater ? 1.6 + rng() * 3.4 : 1.2 + rng() * 2.8) * scale;
      const vz = normal.z * nSpd + (t1.z * Math.cos(ang) + t2.z * Math.sin(ang)) * rSpd;
      const v = 0.9 + rng() * 0.14;
      spawnImpactSlot(impactSpark, {
        life: (isWater ? 0.48 + rng() * 0.55 : 0.45 + rng() * 0.55) * lifeMult, px: pos.x, py: pos.y, pz: pos.z,
        vx, vy, vz, s0: (isWater ? 0.11 + rng() * 0.12 : 0.12 + rng() * 0.16) * scale, s1: (isWater ? 0.035 : 0.02) * scale,
        rot: 0, rotSpd: 0, grav: (isWater ? -15.5 : -14.5) * scale, drag: isWater ? 0.72 : 0.85, bounce: true,
        r: Math.min(1, (isWater ? 0.92 : impactPal.spark[0]) * v), g: Math.min(1, (isWater ? 0.98 : impactPal.spark[1]) * v), b: Math.min(1, (isWater ? 1.0 : impactPal.spark[2]) * v), a: isWater ? 0.96 : 1,
      });
    }

    if (impactDroplet) {
      const dropletCount = Math.min(112, Math.max(32, Math.round(74 * densityMult)));
      for (let i = 0; i < dropletCount; i++) {
        const ang = rng() * Math.PI * 2;
        const isHero = i < Math.round(dropletCount * 0.34);
        const rSpd = (isHero ? 1.6 + rng() * 4.4 : 2.2 + rng() * 6.0) * scale;
        const nSpd = (isHero ? 0.9 + rng() * 4.6 : 1.4 + rng() * 5.8) * scale;
        const vx = normal.x * nSpd + (t1.x * Math.cos(ang) + t2.x * Math.sin(ang)) * rSpd;
        const vy = normal.y * nSpd + (t1.y * Math.cos(ang) + t2.y * Math.sin(ang)) * rSpd + (1.5 + rng() * 3.4) * scale;
        const vz = normal.z * nSpd + (t1.z * Math.cos(ang) + t2.z * Math.sin(ang)) * rSpd;
        const s0 = (isHero ? 0.24 + rng() * 0.16 : 0.12 + rng() * 0.13) * scale;
        const v = 0.92 + rng() * 0.1;
        spawnImpactSlot(impactDroplet, {
          life: (isHero ? 0.62 + rng() * 0.56 : 0.5 + rng() * 0.52) * lifeMult, px: pos.x, py: pos.y, pz: pos.z,
          vx, vy, vz, s0, s1: s0 * 0.34,
          rot: rng() * Math.PI * 2, rotSpd: (rng() - 0.5) * 3.4, grav: -13.5 * scale, drag: 0.62, bounce: true,
          r: Math.min(1, 0.94 * v), g: Math.min(1, 0.99 * v), b: 1, a: 0.97,
        });
      }
    }

    const smokeCount = Math.min(20, Math.max(6, Math.round(12 * densityMult)));
    for (let i = 0; i < smokeCount; i++) {
      const ang = rng() * Math.PI * 2;
      const rSpd = (0.7 + rng() * 2.2) * scale;
      const nSpd = (0.5 + rng() * 1.8) * scale;
      const vx = normal.x * nSpd + (t1.x * Math.cos(ang) + t2.x * Math.sin(ang)) * rSpd;
      const vy = normal.y * nSpd + (t1.y * Math.cos(ang) + t2.y * Math.sin(ang)) * rSpd + (1.2 + rng() * 1.6) * scale;
      const vz = normal.z * nSpd + (t1.z * Math.cos(ang) + t2.z * Math.sin(ang)) * rSpd;
      spawnImpactSlot(impactSmoke, {
        life: (0.55 + rng() * 0.45) * lifeMult, px: pos.x, py: pos.y, pz: pos.z,
        vx, vy, vz, s0: (0.65 + rng() * 0.55) * scale, s1: (1.9 + rng() * 1.1) * scale,
        rot: rng() * Math.PI * 2, rotSpd: (rng() - 0.5) * 2.4, grav: 0.8, drag: 2.2,
        bounce: false, r: impactPal.smoke[0], g: impactPal.smoke[1], b: impactPal.smoke[2], a: impactPal.smokeAlpha,
      });
    }
  }

  function stop() {
    if (phase === "active") phase = "stopping";
  }

  function reset() {
    elapsed = 0;
    phase = "active";
    impactAge = 99;
    hasPrev = false;
    if (impactLight) impactLight.intensity = 0;
    blastNextSlot = 0;
    blastHasTriggered = false;
    blastPendingBurst = false;
    blastNovaAccum = 0;
    for (const s of blastSlots) s.age = -1;
    if (distortion) {
      distortion.shockAge = 99;
      distortion.shockMesh.visible = false;
    }
    const allEmitters = emitters.concat(beamStartEmitters, beamImpactEmitters);
    for (const e of allEmitters) {
      e.timeAcc = 0; e.distAcc = 0; e.elapsed = 0; e.burstFired.clear(); e.active = 0;
      for (let i = 0; i < e.cap; i++) {
        e.slots[i].alive = false;
        e.layer.sizeAttr.setX(i, 0);
        e.layer.colorAttr.setXYZW(i, 0, 0, 0, 0);
      }
      e.layer.sizeAttr.needsUpdate = true;
      e.layer.colorAttr.needsUpdate = true;
    }
    for (const il of impactLayers) {
      il.active = 0;
      for (let i = 0; i < il.slots.length; i++) {
        il.slots[i].alive = false;
        il.layer.sizeAttr.setX(i, 0);
        il.layer.colorAttr.setXYZW(i, 0, 0, 0, 0);
      }
      il.layer.sizeAttr.needsUpdate = true;
      il.layer.colorAttr.needsUpdate = true;
    }
  }

  function update(deltaSeconds) {
    const dt = Math.min(0.05, Math.max(0.001, deltaSeconds));
    const scale = (opts.scale ?? 100) / 100;
    const speedMult = (opts.speed ?? 100) / 100;
    const densityMult = (opts.density ?? 100) / 100;
    const lifeMult = (opts.lifetime ?? 100) / 100;
    const hueDeg = opts.hueShift ?? 0;
    const hueRad = (hueDeg * Math.PI) / 180;
    const glow = (opts.glow ?? 115) / 100;
    const sat = (opts.saturation ?? 100) / 100;
    const turb = (opts.turbulence ?? 20) / 100;
    const coreScale = (opts.coreSize ?? 100) / 100;
    const trailD = (opts.trailDensity ?? 100) / 100;
    const smokeD = (opts.smokeDensity ?? 100) / 100;
    const emberD = (opts.emberDensity ?? 100) / 100;

    const simDt = dt * speedMult;
    elapsed += simDt;
    const moved = hasPrev ? pos.distanceTo(prevPos) : 0;
    const spawning = phase === "active";
    const colTmp = [1, 1, 1, 1];
    let totalAlive = 0;

    function stepEmitterList(list, spawnPos, driftDir, allowSpawn, densityOverride, reboundNormal, lineSegment, orbitalSwirl, wallCurve, chargeAttract) {
      for (const e of list) {
        const em = e.em;
        const emSimDt = dt * (em.simulationSpeed ?? 1) * speedMult;
        e.elapsed += emSimDt;

        const role = em.role;
        const u = e.layer.material.uniforms;
        u.uHueShift.value = hueRad;
        u.uGlow.value = glow * (role === "smoke" ? 0.95 : role === "core" ? 1.35 : 1.15);
        u.uSaturation.value = sat;
        u.uCorePos.value.copy(spawnPos);
        u.uCoreIntensity.value = allowSpawn ? _EXPORT_CORE_INTENSITY * glow : 0;

        const roleScale = role === "core" ? coreScale : 1;
        const roleD =
          (role === "smoke" ? smokeD : role === "ember" || role === "accent" ? emberD : role === "trail" ? trailD : 1) *
          densityOverride;
        const rateMult = densityMult * roleD;
        const normT = em.duration > 0 ? (e.elapsed % em.duration) / em.duration : 0;

        if (allowSpawn && em.enabled && em.emission.enabled && roleD > 0.01 && rateMult > 0) {
          const rTime = Math.max(0, _evalCurve(em.emission.rateOverTime, normT, rng())) * rateMult;
          if (rTime > 0) {
            e.timeAcc += rTime * emSimDt;
            const n = Math.min(24, Math.floor(e.timeAcc));
            e.timeAcc -= n;
            for (let k = 0; k < n; k++) {
              spawnEmitterParticle(e, spawnPos, driftDir, 0, scale, roleScale, lifeMult, speedMult, reboundNormal, lineSegment, wallCurve);
            }
          }
          if (!beamLayer) {
            const rDist = Math.max(0, _evalCurve(em.emission.rateOverDistance, normT, rng())) * rateMult;
            if (rDist > 0) {
              const effectiveDist = isStationary ? emSimDt * 18.0 * scale : moved * 1.6;
              const syntheticDrift = isStationary ? 13.5 * scale : 0;
              const safeDist = effectiveDist > 12 * scale ? 0 : effectiveDist;
              if (safeDist > 0) {
                e.distAcc += rDist * safeDist;
                const n = Math.min(28, Math.floor(e.distAcc));
                e.distAcc -= n;
                for (let k = 0; k < n; k++) {
                  const frac = n > 1 ? k / n : 1;
                  const p =
                    isStationary || effectiveDist > 8 * scale
                      ? spawnPos
                      : new THREE.Vector3().lerpVectors(prevPos, spawnPos, frac);
                  spawnEmitterParticle(e, p, driftDir, syntheticDrift, scale, roleScale, lifeMult, speedMult);
                }
              }
            }
          }
          if (em.emission.bursts && em.emission.bursts.length > 0) {
            const dur = Math.max(0.1, em.duration);
            const cycleIdx = Math.floor(e.elapsed / dur);
            const localT = e.elapsed - cycleIdx * dur;
            for (let bi = 0; bi < em.emission.bursts.length; bi++) {
              const b = em.emission.bursts[bi];
              const key = bi + ":" + cycleIdx;
              if (!e.burstFired.has(key) && localT >= b.time && rng() <= b.probability) {
                e.burstFired.add(key);
                const n = Math.min(64, Math.round(_evalCurve(b.count, normT, rng()) * rateMult));
                for (let k = 0; k < n; k++) {
                  spawnEmitterParticle(e, spawnPos, driftDir, 0, scale, roleScale, lifeMult, speedMult, reboundNormal, lineSegment, wallCurve);
                }
              }
            }
          }
        }

        const gravity = _evalCurve(em.gravityModifier, normT, 0.5) * -9.81 * scale;
        const tint = em.renderer.material.tintColor || [1, 1, 1, 1];
        const alphaScale = role === "core" && em.renderer.material.blendMode === "additive" ? 0.34 : 1;
        const turbStrength = turb * 2.2 * scale;
        let alive = 0;

        for (let i = 0; i < e.cap; i++) {
          const s = e.slots[i];
          if (!s.alive) {
            e.layer.sizeAttr.setX(i, 0);
            e.layer.colorAttr.setXYZW(i, 0, 0, 0, 0);
            continue;
          }
          s.age += emSimDt;
          if (s.age >= s.life) {
            s.alive = false;
            e.layer.sizeAttr.setX(i, 0);
            e.layer.colorAttr.setXYZW(i, 0, 0, 0, 0);
            continue;
          }
          alive++;
          const t = s.age / s.life;
          s.vy += gravity * emSimDt;
          s.vx += s.fx * emSimDt;
          s.vy += s.fy * emSimDt;
          s.vz += s.fz * emSimDt;
          if (turbStrength > 0.01 || (em.noise && em.noise.enabled)) {
            const freq = em.noise && em.noise.enabled ? em.noise.frequency : 1.6;
            const nAmp =
              turbStrength +
              (em.noise && em.noise.enabled ? _evalCurve(em.noise.strength, t, 0.5) * scale : 0);
            const nPhase = e.elapsed * 2.4 + i * 0.73;
            s.vx += Math.sin(s.py * freq + nPhase) * nAmp * emSimDt;
            s.vy += Math.cos(s.px * freq + nPhase * 1.1) * nAmp * emSimDt;
            s.vz += Math.sin(s.pz * freq - nPhase * 0.9) * nAmp * emSimDt;
          }
          if (orbitalSwirl) {
            const rx = s.px - orbitalSwirl.center.x;
            const rz = s.pz - orbitalSwirl.center.z;
            const rHoriz = Math.hypot(rx, rz);
            if (rHoriz > 0.08) {
              const tangX = -rz / rHoriz;
              const tangZ = rx / rHoriz;
              const sw = orbitalSwirl.speed;
              const pull = (orbitalSwirl.radius - rHoriz) * 0.9;
              s.vx += (tangX * sw * 2.3 + (rx / rHoriz) * pull) * emSimDt;
              s.vz += (tangZ * sw * 2.3 + (rz / rHoriz) * pull) * emSimDt;
              const dampXZ = Math.max(0.84, 1 - 1.55 * emSimDt);
              s.vx *= dampXZ;
              s.vz *= dampXZ;
            }
          }
          if (chargeAttract) {
            const rx = chargeAttract.center.x - s.px;
            const ry = chargeAttract.center.y - s.py;
            const rz = chargeAttract.center.z - s.pz;
            const dist = Math.hypot(rx, ry, rz);
            if (dist > chargeAttract.minRadius) {
              const invD = 1 / dist;
              const nx = rx * invD, ny = ry * invD, nz = rz * invD;
              const rH = Math.hypot(rx, rz);
              const tX = rH > 0.05 ? -rz / rH : 0;
              const tZ = rH > 0.05 ? rx / rH : 0;
              const pull = chargeAttract.pull * (0.75 + 0.55 / Math.max(0.35, dist));
              s.vx += (nx * pull + tX * chargeAttract.swirl) * emSimDt;
              s.vy += ny * pull * emSimDt;
              s.vz += (nz * pull + tZ * chargeAttract.swirl) * emSimDt;
              const damp = Math.max(0.86, 1 - 1.45 * emSimDt);
              s.vx *= damp; s.vy *= damp; s.vz *= damp;
            } else {
              s.age = Math.max(s.age, s.life * 0.94);
              s.vx *= 0.4; s.vy *= 0.4; s.vz *= 0.4;
            }
          }
          if (em.limitVelocityOverLifetime && em.limitVelocityOverLifetime.enabled) {
            const maxSpd = _evalCurve(em.limitVelocityOverLifetime.limit, t, 0.5) * scale;
            const curSpd = Math.hypot(s.vx, s.vy, s.vz);
            if (curSpd > maxSpd && curSpd > 1e-5) {
              const damp = Math.min(1, em.limitVelocityOverLifetime.dampen * 6 * emSimDt);
              const k = (curSpd + (maxSpd - curSpd) * damp) / curSpd;
              s.vx *= k; s.vy *= k; s.vz *= k;
            }
          }
          s.px += (s.vx + s.velAddX) * emSimDt;
          s.py += (s.vy + s.velAddY) * emSimDt;
          s.pz += (s.vz + s.velAddZ) * emSimDt;
          if (blastSlots.length > 0 && em.simulationSpace === "world" && (role === "ember" || role === "trail" || role === "accent") && s.py < 0.05 && s.vy < 0) {
            s.py = 0.05;
            s.vy = Math.abs(s.vy) * 0.42;
            s.vx *= 0.76;
            s.vz *= 0.76;
          }
          if (em.rotationOverLifetime && em.rotationOverLifetime.enabled) {
            s.rot += _evalCurve(em.rotationOverLifetime.angularVelocity, t, s.rotRand) * emSimDt;
          }
          let sz = s.baseSize;
          if (em.sizeOverLifetime && em.sizeOverLifetime.enabled) {
            sz *= Math.max(0, _evalCurve(em.sizeOverLifetime.curve, t, s.sizeRand));
          }
          if (em.colorOverLifetime && em.colorOverLifetime.enabled) {
            _evalMinMaxGradient(em.colorOverLifetime.gradient, t, s.colorRand, colTmp);
          } else {
            colTmp[0] = 1; colTmp[1] = 1; colTmp[2] = 1; colTmp[3] = 1;
          }
          const wx = em.simulationSpace === "world" ? s.px : spawnPos.x + s.px;
          const wy = em.simulationSpace === "world" ? s.py : spawnPos.y + s.py;
          const wz = em.simulationSpace === "world" ? s.pz : spawnPos.z + s.pz;
          e.layer.posAttr.setXYZ(i, wx, wy, wz);
          e.layer.sizeAttr.setX(i, sz);
          e.layer.rotAttr.setX(i, s.rot);
          e.layer.velAttr.setXYZ(i, s.vx, s.vy, s.vz);
          e.layer.colorAttr.setXYZW(
            i,
            s.startColor[0] * colTmp[0] * tint[0],
            s.startColor[1] * colTmp[1] * tint[1],
            s.startColor[2] * colTmp[2] * tint[2],
            Math.min(1, s.startColor[3] * colTmp[3] * tint[3] * alphaScale),
          );
        }
        e.active = alive;
        totalAlive += alive;
        e.layer.posAttr.needsUpdate = true;
        e.layer.sizeAttr.needsUpdate = true;
        e.layer.rotAttr.needsUpdate = true;
        e.layer.colorAttr.needsUpdate = true;
        e.layer.velAttr.needsUpdate = true;
      }
    }

    if (beamLayer) {
      beamLayer.group.visible = spawning;
      if (spawning) {
        beamLayer.update(beamStartPos, beamEndPos, beamHasImpact, elapsed, {
          scale, coreScale, speedMult, turbulence: turb, hueRad, sat, glow,
        });
      }
      stepEmitterList(beamStartEmitters, beamStartPos, beamBackDir, spawning, Math.max(0.15, trailD));
      beamSamplePos.copy(beamEndPos).addScaledVector(beamBackDir, 0.14 * scale);
      stepEmitterList(
        beamImpactEmitters,
        beamSamplePos,
        beamBackDir,
        spawning && beamHasImpact,
        Math.max(0.25, smokeD * 0.5 + emberD * 0.5),
        beamBackDir,
      );
      beamSamplePos.copy(beamStartPos).lerp(beamEndPos, 0.5);
      stepEmitterList(emitters, beamSamplePos, beamBackDir, spawning, trailD, undefined, { start: beamStartPos, end: beamEndPos });

      const hsl = { h: 0, s: 0, l: 0 };
      const updateBeamLights = (list, p, on) => {
        for (let i = 0; i < list.length; i++) {
          const l = list[i];
          l.light.position.copy(p);
          const fl = 1 + Math.sin(elapsed * l.flickerSpeed + i * 2.1) * l.flickerAmount * 0.6 + Math.sin(elapsed * l.flickerSpeed * 2.3) * l.flickerAmount * 0.4;
          l.light.intensity = on ? l.baseIntensity * glow * scale * fl : 0;
          l.baseColor.getHSL(hsl);
          l.light.color.setHSL((hsl.h + hueDeg / 360 + 10) % 1, Math.min(1, hsl.s * sat), hsl.l);
        }
      };
      updateBeamLights(beamStartLights, beamStartPos, spawning);
      beamSamplePos.copy(beamEndPos).addScaledVector(beamBackDir, 0.35);
      updateBeamLights(beamImpactLights, beamSamplePos, spawning && beamHasImpact);
      if (beamMidLight) {
        beamSamplePos.copy(beamStartPos).lerp(beamEndPos, 0.5);
        updateBeamLights([beamMidLight], beamSamplePos, spawning);
      }
      prevPos.copy(pos);
      hasPrev = true;
      if (phase === "stopping" && totalAlive === 0) phase = "finished";
      return;
    }

    if (blastSlots.length > 0) {
      const blastOpts = { scale, coreScale, turbulence: turb, hueDeg, hueRad, sat, glow };
      const maxLayerLife = Math.max(SPEC.blast.shellDuration || 1.1, SPEC.blast.ringDuration || 1.2) + 0.25;
      const blastTempo = (opts.flightSpeed ?? 100) / 100;
      const blastStepDt = simDt * blastTempo;
      let latestAge = 999;
      let latestSlot = blastSlots[0];

      if (isStationary) {
        blastNovaAccum += simDt;
        if (blastNovaAccum >= 0.42) {
          blastNovaAccum = 0;
          blastPendingBurst = true;
        }
        blastSlots[0].pos.copy(blastPos);
        blastSlots[0].layer.update(blastPos, 0, true, elapsed, blastOpts);
        for (let i = 1; i < blastSlots.length; i++) {
          blastSlots[i].age = -1;
          blastSlots[i].layer.update(blastSlots[i].pos, -1, false, elapsed, blastOpts);
        }
        latestAge = 0;
      } else {
        if (!blastHasTriggered) {
          blastSlots[0].pos.copy(blastPos);
          blastSlots[0].age = 0;
          blastNextSlot = 1 % blastSlots.length;
          blastHasTriggered = true;
          blastPendingBurst = true;
        }
        for (const s of blastSlots) {
          if (s.age >= 0) {
            if (s.age > maxLayerLife) {
              s.age = -1;
              s.layer.update(s.pos, -1, false, elapsed, blastOpts);
            } else {
              s.layer.update(s.pos, s.age, false, elapsed, blastOpts);
              if (s.age < latestAge) {
                latestAge = s.age;
                latestSlot = s;
              }
              s.age += blastStepDt;
            }
          } else {
            s.layer.update(s.pos, -1, false, elapsed, blastOpts);
          }
        }
      }
      if (blastPendingBurst && spawning) {
        blastPendingBurst = false;
        const bMult = isStationary ? 0.34 : 1.0;
        for (const e of emitters) {
          const em = e.em;
          if (!em.enabled || !em.emission.enabled) continue;
          const role = em.role;
          const roleScale = role === "core" ? coreScale : 1;
          const roleDens = role === "smoke" ? smokeD : (role === "ember" || role === "accent") ? emberD : role === "trail" ? trailD : 1;
          if (roleDens <= 0.01) continue;
          const rateMult = densityMult * roleDens * bMult;
          for (const b of em.emission.bursts || []) {
            if (rng() > b.probability) continue;
            const n = Math.min(84, Math.round(_evalCurve(b.count, 0, rng()) * rateMult));
            for (let k = 0; k < n; k++) {
              spawnEmitterParticle(e, blastPos, blastUp, 0, scale, roleScale, lifeMult, speedMult);
            }
          }
        }
      }
      stepEmitterList(emitters, blastPos, blastUp, isStationary && spawning, 1);
      const bPow = isStationary
        ? (SPEC.blast.style === "shadow" ? 0.95 : 2.1) * glow
        : Math.max(0.15, (SPEC.blast.style === "shadow" ? 1.05 : 2.65) * Math.exp(-latestAge * 2.2) * glow);
      for (const e of emitters) {
        const u = e.layer.material.uniforms;
        if (!u.uCorePos) continue;
        u.uCorePos.value.copy(latestSlot.pos);
        u.uCoreColor.value.copy(latestSlot.layer.flashLight.color);
        u.uCoreIntensity.value = bPow;
      }
      prevPos.copy(blastPos);
      hasPrev = true;
      if (phase === "stopping" && totalAlive === 0) phase = "finished";
      return;
    }

    if (auraLayer) {
      const swirlMult = (opts.flightSpeed ?? 100) / 100;
      const aSpec = SPEC.aura;
      auraLayer.update(pos, elapsed, isStationary, {
        scale, coreScale, turbulence: turb, hueDeg, hueRad, sat, glow, swirlMult,
      });
      const orbitalSwirl = {
        center: pos,
        speed: aSpec.swirlSpeed * swirlMult,
        radius: aSpec.radius * scale * coreScale,
      };
      stepEmitterList(emitters, pos, auraUp, spawning, 1, null, null, orbitalSwirl);
      const aPow = (aSpec.style === "shadow" ? 0.22 : aSpec.style === "fire" ? 0.48 : 0.55) * glow;
      for (const e of emitters) {
        const u = e.layer.material.uniforms;
        if (!u.uCorePos) continue;
        u.uCorePos.value.set(pos.x, pos.y + 0.65, pos.z);
        u.uCoreColor.value.copy(auraLayer.auraLight.color);
        u.uCoreIntensity.value = aPow;
      }
      prevPos.copy(pos);
      hasPrev = true;
      if (phase === "stopping" && totalAlive === 0) phase = "finished";
      return;
    }

    if (wallLayer) {
      const flowMult = (opts.flightSpeed ?? 100) / 100;
      const wSpec = SPEC.wall;
      wallLayer.update(pos, elapsed, wallCurvature, isStationary, {
        scale, coreScale, turbulence: turb, hueDeg, hueRad, sat, glow, flowMult,
      });
      const arcRadius = Math.max(1.9, wSpec.length * 0.43) * scale;
      const wallCurve = wallCurvature > 0.001 ? { curvature: wallCurvature, arcRadius } : null;
      stepEmitterList(emitters, pos, auraUp, spawning, isStationary ? 1.58 : 1, null, null, null, wallCurve);
      const wPow = (wSpec.style === "shadow" ? 0.28 : wSpec.style === "fire" ? 0.62 : 0.58) * glow;
      for (const e of emitters) {
        const u = e.layer.material.uniforms;
        if (!u.uCorePos) continue;
        u.uCorePos.value.set(pos.x, pos.y + wSpec.height * 0.42 * scale, pos.z);
        u.uCoreColor.value.copy(wallLayer.getActiveLightColor());
        u.uCoreIntensity.value = wPow;
      }
      prevPos.copy(pos);
      hasPrev = true;
      if (phase === "stopping" && totalAlive === 0) phase = "finished";
      return;
    }

    if (coreLayer) {
      const rateMult = (opts.flightSpeed ?? 100) / 100;
      const lvl = isStationary ? 1.18 + 0.22 * Math.sin(elapsed * 6.0) : chargeIntensity;
      coreLayer.update(pos, elapsed, lvl, {
        scale, coreScale, turbulence: turb, hueDeg, hueRad, sat, glow, speedMult: rateMult,
      });
      prevPos.copy(pos);
      hasPrev = true;
      if (phase === "stopping") phase = "finished";
      return;
    }

    if (chargeLayer) {
      const rateMult = (opts.flightSpeed ?? 100) / 100;
      const cSpec = SPEC.charge;
      const lvl = isStationary ? 1.18 + 0.22 * Math.sin(elapsed * 6.0) : chargeIntensity;
      chargeLayer.update(pos, elapsed, lvl, {
        scale, coreScale, turbulence: turb, hueDeg, hueRad, sat, glow, speedMult: rateMult,
      });
      const chargeAttract = {
        center: pos,
        swirl: 3.8 * cSpec.chargeSpeed * rateMult,
        pull: (10.2 + lvl * 4.0) * scale,
        minRadius: Math.max(0.24, cSpec.coreRadius * 0.52 * scale * coreScale),
      };
      stepEmitterList(emitters, pos, auraUp, spawning, isStationary ? 1.45 : 0.72 + lvl * 0.4, null, null, null, null, chargeAttract);
      const cPow = _EXPORT_CORE_INTENSITY * glow;
      for (const e of emitters) {
        const u = e.layer.material.uniforms;
        if (!u.uCorePos) continue;
        u.uCorePos.value.copy(pos);
        u.uCoreColor.value.copy(chargeLayer.chargeLight.color);
        u.uCoreIntensity.value = cPow;
      }
      prevPos.copy(pos);
      hasPrev = true;
      if (phase === "stopping" && totalAlive === 0) phase = "finished";
      return;
    }

    stepEmitterList(emitters, pos, backDir, spawning, 1);

    // Step impact burst layers
    impactAge += simDt;
    const impactCoreBoost = phase === "impact" ? Math.exp(-impactAge * 7.5) * 1.65 * glow : 0;
    for (const il of impactLayers) {
      const u = il.layer.material.uniforms;
      u.uHueShift.value = hueRad;
      u.uGlow.value = glow * il.glowScale;
      u.uSaturation.value = sat;
      u.uCorePos.value.copy(pos);
      u.uCoreIntensity.value = impactCoreBoost;
      let alive = 0;
      for (let i = 0; i < il.slots.length; i++) {
        const s = il.slots[i];
        if (!s.alive) {
          il.layer.sizeAttr.setX(i, 0);
          il.layer.colorAttr.setXYZW(i, 0, 0, 0, 0);
          continue;
        }
        s.age += simDt;
        if (s.age >= s.life) {
          s.alive = false;
          il.layer.sizeAttr.setX(i, 0);
          il.layer.colorAttr.setXYZW(i, 0, 0, 0, 0);
          continue;
        }
        alive++;
        const t = s.age / s.life;
        s.vy += s.grav * simDt;
        if (s.drag > 0) { const d = Math.exp(-s.drag * simDt); s.vx *= d; s.vy *= d; s.vz *= d; }
        s.px += s.vx * simDt; s.py += s.vy * simDt; s.pz += s.vz * simDt;
        if (s.bounce && s.py < 0.04) { s.py = 0.04; s.vy = Math.abs(s.vy) * 0.48; s.vx *= 0.78; s.vz *= 0.78; }
        s.rot += s.rotSpd * simDt;
        const sz = s.s0 + (s.s1 - s.s0) * t;
        const fade = Math.min(1, t / 0.08) * Math.pow(Math.max(0, 1 - t), 1.35);
        il.layer.posAttr.setXYZ(i, s.px, s.py, s.pz);
        il.layer.sizeAttr.setX(i, Math.max(0.001, sz));
        il.layer.rotAttr.setX(i, s.rot);
        il.layer.velAttr.setXYZ(i, s.vx, s.vy, s.vz);
        il.layer.colorAttr.setXYZW(i, s.r, s.g, s.b, Math.min(1, s.a * fade));
      }
      il.active = alive;
      totalAlive += alive;
      il.layer.posAttr.needsUpdate = true;
      il.layer.sizeAttr.needsUpdate = true;
      il.layer.rotAttr.needsUpdate = true;
      il.layer.colorAttr.needsUpdate = true;
      il.layer.velAttr.needsUpdate = true;
    }

    // Dynamic lights
    const hsl = { h: 0, s: 0, l: 0 };
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i];
      l.light.position.copy(pos);
      const fl =
        1 +
        Math.sin(elapsed * l.flickerSpeed + i * 2.1) * l.flickerAmount * 0.6 +
        Math.sin(elapsed * l.flickerSpeed * 2.3) * l.flickerAmount * 0.4;
      l.light.intensity = spawning ? l.baseIntensity * glow * scale * fl : 0;
      l.baseColor.getHSL(hsl);
      l.light.color.setHSL((hsl.h + hueDeg / 360 + 10) % 1, Math.min(1, hsl.s * sat), hsl.l);
    }
    const accentCol = new THREE.Color().setHSL(((impactPal.lightHue + hueDeg) % 360) / 360, Math.min(1, 0.92 * sat), 0.58);
    impactLight.color.copy(accentCol);
    impactLight.intensity = phase === "impact" ? Math.exp(-impactAge * 9.5) * 22 * glow * scale : 0;

    // Distortion shimmer & impact shockwave ring
    distortion.coreMat.uniforms.uTime.value = elapsed;
    distortion.coreMat.uniforms.uHueShift.value = hueRad;
    distortion.coreMesh.position.copy(pos);
    const coreDistSz = distortion.cfg.coreScale * scale * coreScale;
    distortion.coreMesh.scale.set(coreDistSz, coreDistSz, 1);
    distortion.coreMat.uniforms.uStrength.value = spawning ? distortion.cfg.coreStrength * Math.min(1.4, glow) : 0;
    distortion.coreMesh.visible = spawning && distortion.coreMat.uniforms.uStrength.value > 0.005;

    if (distortion.shockAge < 0.42) {
      distortion.shockAge += simDt;
      const t = Math.min(1, distortion.shockAge / 0.42);
      const ease = 1 - Math.pow(1 - t, 3);
      const sz = (0.55 + ease * distortion.cfg.shockMax) * distortion.shockScale;
      distortion.shockMesh.scale.set(sz, sz, 1);
      distortion.shockMat.uniforms.uTime.value = elapsed;
      distortion.shockMat.uniforms.uHueShift.value = hueRad;
      distortion.shockMat.uniforms.uStrength.value = Math.pow(1 - t, 1.45) * distortion.cfg.shockStrength * Math.min(1.35, glow);
      distortion.shockMesh.visible = t < 0.99;
    } else {
      distortion.shockMesh.visible = false;
    }

    if (missileCore) {
      missileCore.mesh.visible = spawning;
      if (spawning) {
        missileCore.mesh.position.copy(pos);
        const ms = Math.max(0.15, scale * coreScale);
        missileCore.mesh.scale.set(ms, ms, ms);
        missileCore.fwd.copy(dir);
        if (missileCore.fwd.lengthSq() > 0.0001) {
          missileCore.fwd.normalize();
          missileCore.mesh.quaternion.setFromUnitVectors(missileCore.baseAxis, missileCore.fwd);
        }
        missileCore.mat.uniforms.uTime.value = elapsed;
        missileCore.mat.uniforms.uTurbulence.value = turb;
        missileCore.mat.uniforms.uHueShift.value = hueRad;
        missileCore.mat.uniforms.uSaturation.value = sat;
        missileCore.mat.uniforms.uGlow.value = glow;
      }
    }

    prevPos.copy(pos);
    hasPrev = true;

    if ((phase === "impact" || phase === "stopping") && totalAlive === 0 && impactLight.intensity < 0.05) {
      phase = "finished";
    }
  }

  function setDepthTexture(depthTex, camera, width, height) {
    const allLayers = emitters
      .concat(beamStartEmitters, beamImpactEmitters)
      .map((e) => e.layer)
      .concat(impactLayers.map((il) => il.layer));
    for (const layer of allLayers) {
      const u = layer.material.uniforms;
      u.uDepthTex.value = depthTex || null;
      u.uHasDepth.value = depthTex ? 1 : 0;
      if (camera) {
        u.uCameraNear.value = camera.near;
        u.uCameraFar.value = camera.far;
      }
      if (width && height) {
        u.uResolution.value.set(width, height);
      }
    }
  }

  function dispose() {
    for (const e of emitters.concat(beamStartEmitters, beamImpactEmitters)) { e.layer.geom.dispose(); e.layer.material.dispose(); }
    for (const il of impactLayers) { il.layer.geom.dispose(); il.layer.material.dispose(); }
    if (beamLayer) beamLayer.dispose();
    for (const s of blastSlots) s.layer.dispose();
    if (auraLayer) auraLayer.dispose();
    if (wallLayer) wallLayer.dispose();
    if (coreLayer) coreLayer.dispose();
    if (chargeLayer) chargeLayer.dispose();
    if (distortion) {
      distortion.geom.dispose();
      distortion.coreMat.dispose();
      distortion.shockMat.dispose();
    }
    if (missileCore) { missileCore.geom.dispose(); missileCore.mat.dispose(); }
  }

  return {
    group,
    update,
    setPosition,
    setDirection,
    setEndpoints,
    setStationary,
    setCurvature,
    setChargeLevel,
    setDepthTexture,
    trigger,
    hit,
    stop,
    reset,
    dispose,
    get recommendedBloom() { return getRecommendedBloom(opts); },
    get phase() { return phase; },
    get finished() { return phase === "finished"; },
    get activeParticleCount() {
      let n = 0;
      for (const e of emitters.concat(beamStartEmitters, beamImpactEmitters)) n += e.active;
      for (const il of impactLayers) n += il.active;
      return n;
    },
  };
}

export const createLightningWallVfx = createVfx;
export default createVfx;
