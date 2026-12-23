import { Euler, MathUtils, Matrix4, Vector3 } from 'three';
import { normalizeOrbitBend, normalizePalette } from './palettePresets.js';

const rad = MathUtils.degToRad;
const finite = (x, fallback = 0) => Number.isFinite(x) ? x : fallback;
const limit = (x, min, max) => MathUtils.clamp(finite(x), min, max);
const vector = (v, n = 3) => Array.from({ length: n }, (_, i) => finite(v?.[i]));
const count = (n) => Math.round(limit(n, 1, 12));
const hexColor = (value, fallback) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;

function normalizeCurve(curve, fallback, max) {
  const keys = new Map();
  if (Array.isArray(curve)) {
    for (const pair of curve) {
      if (Number.isFinite(pair?.[0]) && Number.isFinite(pair?.[1])) {
        keys.set(limit(pair[0], 0, 1), limit(pair[1], 0, max));
      }
    }
  }
  if (!keys.size) return fallback;
  const sorted = [...keys].sort(([a], [b]) => a - b);
  if (!keys.has(0)) sorted.unshift([0, sorted[0][1]]);
  if (!keys.has(1)) sorted.push([1, sorted.at(-1)[1]]);
  return sorted;
}

export function normalizeEmitter(emitter) {
  const e = emitter ?? {};
  const speedRange = [0.5, 2].map((v, i) => limit(finite(e.speedRange?.[i], v), 0, 20));
  return {
    space: e.space === 'local' ? 'local' : 'world',
    shape: ['ring', 'sphere', 'cone'].includes(e.shape) ? e.shape : 'point',
    shapeRadius: limit(finite(e.shapeRadius, 0.25), 0, 5),
    renderKind: ['glow', 'shard', 'smoke'].includes(e.renderKind) ? e.renderKind : 'spark',
    rate: limit(finite(e.rate, 80), 0, 400),
    burst: Math.round(limit(finite(e.burst, 12), 0, 200)),
    maxParticles: Math.round(limit(finite(e.maxParticles, 256), 16, 512)),
    lifetime: limit(finite(e.lifetime, 0.65), 0.08, 4),
    speedRange: speedRange.sort((a, b) => a - b),
    spreadDeg: limit(finite(e.spreadDeg, 45), 0, 180),
    gravity: [0, -1.2, 0].map((v, i) => finite(e.gravity?.[i], v)),
    drag: limit(finite(e.drag, 1), 0, 10),
    curlAmp: limit(finite(e.curlAmp, 0.45), 0, 5),
    curlFreq: limit(finite(e.curlFreq, 1.8), 0.1, 8),
    sizeCurve: normalizeCurve(e.sizeCurve, [[0, 0.12], [0.3, 0.14], [1, 0]], Infinity),
    alphaCurve: normalizeCurve(e.alphaCurve, [[0, 0], [0.12, 1], [1, 0]], 1),
    colorStart: hexColor(e.colorStart, '#fff2b2'),
    colorEnd: hexColor(e.colorEnd, '#ff4800'),
    seed: Math.trunc(finite(e.seed, 42)),
  };
}

export const TRAIL_PRESETS = Object.freeze({
  toon_flame: '卡通火焰', lightning: '闪电', frost: '冰霜', void: '虚空', ink: '水墨',
});

export function normalizeTrail(trail) {
  const t = trail ?? {};
  return {
    materialPreset: typeof t.materialPreset === 'string' && Object.hasOwn(TRAIL_PRESETS, t.materialPreset)
      ? t.materialPreset : 'toon_flame',
    lifetimeSec: limit(finite(t.lifetimeSec, 0.4), 0.05, 3),
    widthStart: limit(finite(t.widthStart, 0.34), 0.02, 3),
    widthEnd: limit(finite(t.widthEnd), 0, 3),
    sampleHz: [30, 60, 120].includes(t.sampleHz) ? t.sampleHz : 60,
    minDist: limit(finite(t.minDist, 0.015), 0.002, 0.2),
    alignMode: t.alignMode === 'camera' ? 'camera' : 'transport',
  };
}

export function normalizeMotion(m = {}) {
  return {
    mode: ['orbit', 'spiral', 'linear'].includes(m.mode) ? m.mode : 'static',
    cloneCount: count(m.cloneCount),
    radius: limit(m.radius, 0, 10),
    orbitSpeed: limit(m.orbitSpeed, -720, 720),
    startAngle: limit(m.startAngle, 0, 360),
    tilt: vector(m.tilt, 2),
    selfSpin: vector(m.selfSpin),
    bobAmp: limit(m.bobAmp, 0, 3),
    bobFreq: limit(m.bobFreq, 0, 5),
    riseSpeed: limit(m.riseSpeed, -5, 5),
    linearVel: vector(m.linearVel),
    faceTangent: m.faceTangent === true,
  };
}

function normalizePhaseRef(ref) {
  if (!ref || typeof ref !== 'object' || !ref.clipId) return null;
  return {
    clipId: String(ref.clipId),
    marker: String(ref.marker || 'end'),
    offsetTicks: Math.round(finite(Number(ref.offsetTicks), 0)),
  };
}

function normalizeMarkers(markers) {
  if (!markers || typeof markers !== 'object') return undefined;
  const out = {};
  for (const [k, v] of Object.entries(markers)) {
    if (typeof k === 'string' && k && Number.isFinite(Number(v))) {
      out[k] = Math.max(0, Math.round(Number(v)));
    }
  }
  return Object.keys(out).length ? out : undefined;
}

export function normalizeClip(clip) {
  const kind = ['pivot', 'trail', 'emitter'].includes(clip.kind) ? clip.kind : 'module';
  const markers = normalizeMarkers(clip.markers);
  return {
    ...clip,
    kind,
    parentId: clip.parentId ?? null,
    lockOrigin: clip.lockOrigin === true,
    motion: normalizeMotion(clip.motion ?? {}),
    ...(kind === 'trail' ? { trail: normalizeTrail(clip.trail) } : {}),
    ...(kind === 'emitter' ? { emitter: normalizeEmitter(clip.emitter) } : {}),
    palette: normalizePalette(clip.palette),
    orbitBend: normalizeOrbitBend(clip.orbitBend),
    phaseRef: normalizePhaseRef(clip.phaseRef),
    ...(markers ? { markers } : {}),
    offset: vector(clip.offset),
    rotation: vector(clip.rotation),
    scale: [0, 1, 2].map((i) => Math.max(0.0001, finite(clip.scale?.[i], 1))),
  };
}

// Validate the logical forest and count the full expansion before creating anchors.
// Depth-first order keeps each parent's slots and descendants contiguous.
export function buildInstancePlan(clips, { maxInstances = 256 } = {}) {
  const overBudget = () => { throw new RangeError(`组装超过 ${maxInstances} 个实例，请减少副本数量或解除挂载。`); };
  if (clips.length > maxInstances) overBudget();
  const children = new Map([[null, []]]);
  for (const { id } of clips) {
    if (typeof id !== 'string' || !id || /[:/]/.test(id) || children.has(id)) throw new Error('片段 ID 无效或重复');
    children.set(id, []);
  }
  for (const clip of clips) {
    const parent = clip.parentId ?? null;
    if (!children.has(parent)) throw new Error('找不到父节点');
    if (parent === clip.id) throw new Error('不能挂载到自身');
    children.get(parent).push(clip);
  }
  let total = 0;
  let visited = 0;
  function measure(parent, inherited) {
    for (const clip of children.get(parent)) {
      const effective = inherited * count(clip.motion?.cloneCount);
      total += effective;
      if (total > maxInstances) overBudget();
      visited++;
      measure(clip.id, effective);
    }
  }
  measure(null, 1);
  if (visited !== clips.length) throw new Error('无法挂载，父子节点会形成循环');

  const plan = [];
  function expand(parent, parentPath) {
    for (const clip of children.get(parent)) {
      const n = count(clip.motion?.cloneCount);
      for (let slotIndex = 0; slotIndex < n; slotIndex++) {
        const path = (parentPath ? parentPath + '/' : '') + clip.id + ':' + slotIndex;
        plan.push({ clip, slotIndex, path, parentPath });
        expand(clip.id, path);
      }
    }
  }
  expand(null, null);
  return plan;
}

export function instanceChain(plan, path) {
  const slots = new Map(plan.map((slot) => [slot.path, slot]));
  const chain = [];
  for (let slot = slots.get(path); slot; slot = slots.get(slot.parentPath)) chain.push(slot);
  if (!chain.length) throw new Error('找不到实例 ' + path);
  return chain.reverse();
}

// Disabled/muted subtrees can be omitted entirely from an export.
export function buildExportPlan(recipe) {
  const muted = new Set(recipe.tracks?.filter((t) => t.muted).map((t) => t.id));
  const enabled = new Set();
  return buildInstancePlan(recipe.clips.map(normalizeClip)).filter(({ clip, path, parentPath }) => {
    if (clip.enabled === false || muted.has(clip.trackId) || (parentPath && !enabled.has(parentPath))) return false;
    enabled.add(path);
    return true;
  });
}

function rotationYXZ(v, t = 1) {
  return new Matrix4().makeRotationFromEuler(new Euler(rad(v[0] * t), rad(v[1] * t), rad(v[2] * t), 'YXZ'));
}

// The orbit plane precedes payload scale. The viewport uses this same plane for its ring.
export function orbitFrame(clip, t) {
  const m = normalizeMotion(clip.motion ?? {});
  const orbital = m.mode === 'orbit' || m.mode === 'spiral';
  const omega = orbital ? m.orbitSpeed : 0;
  const radius = orbital || m.cloneCount > 1 ? m.radius : 0;
  const plane = new Matrix4().makeRotationX(rad(m.tilt[0])).multiply(new Matrix4().makeRotationZ(rad(m.tilt[1])));
  const height = m.bobAmp * Math.sin(2 * Math.PI * m.bobFreq * t) + (m.mode === 'spiral' ? m.riseSpeed * t : 0);
  const center = new Vector3(0, height, 0).applyMatrix4(plane);
  if (m.mode === 'linear') center.addScaledVector(new Vector3(...m.linearVel), t);
  const base = rotationYXZ(clip.rotation || [0, 0, 0]).setPosition(...(clip.offset || [0, 0, 0]));
  return { m, omega, radius, frame: base.multiply(plane.setPosition(center)) };
}

export function evaluateLocalMotionTransform(clip, slotIndex, clipAgeSec) {
  const { m, omega, radius, frame } = orbitFrame(clip, clipAgeSec);
  const theta = rad(m.startAngle + 360 * slotIndex / m.cloneCount + omega * clipAgeSec);
  const c = Math.cos(theta), s = Math.sin(theta);
  const pos = new Vector3(radius * c, 0, -radius * s).applyMatrix4(frame);
  let local;
  if (m.faceTangent && radius > 1e-4) {
    const x = new Vector3(-s, 0, -c).multiplyScalar(omega < 0 ? -1 : 1);
    const y = new Vector3(0, 1, 0);
    local = frame.multiply(new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y)));
  } else {
    local = rotationYXZ(clip.rotation || [0, 0, 0]);
  }
  return local.setPosition(pos).multiply(rotationYXZ(m.selfSpin, clipAgeSec))
    .scale(new Vector3(...(clip.scale || [1, 1, 1])));
}

/**
 * Evaluates the unscaled orthonormal Orbit Tangent Frame in world space for a clip slot.
 * Returns null if the clip has no active orbit radius (`radius <= 0.05`).
 * Shared identically with Godot 4.8 `vfx_driver.gd` for Vertex Orbit Bending.
 */
export function evaluateOrbitSlotTangentWorld(clip, slotIndex, clipAgeSec, parentWorld = null) {
  const { m, omega, radius, frame } = orbitFrame(clip, clipAgeSec);
  if (radius <= 0.05) return null;
  const theta = rad(m.startAngle + (360 * slotIndex) / m.cloneCount + omega * clipAgeSec);
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const dir = omega < 0 ? -1 : 1;

  const worldFrame = parentWorld ? new Matrix4().multiplyMatrices(parentWorld, frame) : frame.clone();
  const slotWorldPos = new Vector3(radius * c, 0, -radius * s).applyMatrix4(worldFrame);

  // Transform basis directions without translation (preserving parent rotation & measuring effective radius scale)
  const dirMat = worldFrame.clone().setPosition(0, 0, 0);
  const radialWorldVec = new Vector3(c, 0, -s).applyMatrix4(dirMat);
  const effRadius = radius * Math.max(0.05, radialWorldVec.length());

  const xAxis = new Vector3(-s * dir, 0, -c * dir).applyMatrix4(dirMat).normalize();
  const yRaw = new Vector3(0, 1, 0).applyMatrix4(dirMat).normalize();
  const zAxis = new Vector3().crossVectors(xAxis, yRaw).normalize();
  const yAxis = new Vector3().crossVectors(zAxis, xAxis).normalize();

  const orbitWorld = new Matrix4().makeBasis(xAxis, yAxis, zAxis).setPosition(slotWorldPos);
  const orbitInv = orbitWorld.clone().invert();
  return { orbitWorld, orbitInv, radius: effRadius, signOmega: dir };
}
