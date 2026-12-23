import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh } from 'three';
import { ThreeModulePlayer } from '../modules/threeModulePlayer.js';
import { updateAppearanceUniforms } from '../modules/shaderAppearance.js';
import { evaluateClip, resolveClipTimings, ticksToSec } from './timelineEvaluator.js';
import { buildInstancePlan, evaluateLocalMotionTransform, evaluateOrbitSlotTangentWorld, instanceChain } from './motionEvaluator.js';
import { createParticleSimulator } from './particleSimulator.js';
import { createEmitterGeometry, createEmitterMaterial } from './emitterMaterials.js';
import { buildTrailGeometry, createTrailSampler, trailChain } from './trailSimulator.js';
import { createTrailMaterial, updateTrailMaterial } from './trailMaterials.js';

function allocateRibbon(maxPoints) {
  const geometry = new BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(2 * maxPoints * size), size).setUsage(DynamicDrawUsage));
  }
  geometry.setIndex(new BufferAttribute(new Uint32Array(6 * (maxPoints - 1)), 1).setUsage(DynamicDrawUsage));
  geometry.setDrawRange(0, 0);
  return geometry;
}

function writeRibbon(geometry, samples, alignMode) {
  const { position, normal, uv } = geometry.attributes;
  const { vertexCount, indexCount } = buildTrailGeometry(samples, alignMode, {
    positions: position.array, normals: normal.array, uvs: uv.array, indices: geometry.index.array,
  });
  for (const attr of [position, normal, uv, geometry.index]) {
    const count = attr === geometry.index ? indexCount : vertexCount;
    if (count < attr.count) attr.array.fill(0, count * attr.itemSize, attr.count * attr.itemSize);
    attr.count = count;
    attr.needsUpdate = true;
  }
  geometry.setDrawRange(0, indexCount);
  if (indexCount) geometry.computeBoundingSphere();
  return indexCount > 0;
}

function attachmentKey(config, chain, timings) {
  // Gizmo drags edit local transforms in-place between store notifications.
  return JSON.stringify([config, ...chain.map(({ clip: c }) => [
    timings?.get(c.id) ?? [c.startTick, c.endTick], c.motion, c.offset, c.rotation, c.scale,
    c.enabled, c.loopMode, c.inTick, c.outTick, c.speed, c.sourceDurationTicks,
  ])]);
}

function allowedAttachment(clip, chain, muted, solo) {
  return (!solo || clip.trackId === solo) && chain.every(({ clip: c }) =>
    c.enabled !== false && (solo || !muted?.has(c.trackId)));
}

function evaluateTrail(instance, clip, tick, clipAgeSec, timings, muted, solo) {
  const { chain, trailMesh: mesh } = instance;
  const key = attachmentKey(clip.trail, chain, timings);
  if (instance.trailKey !== key) {
    instance.trailKey = key;
    const sampler = instance.sampler = createTrailSampler(chain, timings);
    const capacity = Math.ceil(sampler.lifetimeTicks / sampler.stepTicks) + 2;
    if (mesh.geometry.attributes.position?.array.length !== capacity * 6) {
      mesh.geometry.dispose();
      mesh.geometry = allocateRibbon(capacity);
    }
    if (mesh.material.name !== `trail_${sampler.config.materialPreset}_${sampler.config.alignMode}`) {
      mesh.material.dispose();
      mesh.material = createTrailMaterial(sampler.config);
    }
  }
  const { sampler } = instance;
  updateTrailMaterial(mesh.material, clip, clipAgeSec, sampler.config);
  mesh.renderOrder = clip.renderOrder || 0;
  const samples = allowedAttachment(clip, chain, muted, solo) ? sampler.sample(tick) : [];
  mesh.visible = writeRibbon(mesh.geometry, samples, sampler.config.alignMode);
}

function disposeMesh(mesh) {
  if (!mesh) return;
  mesh.removeFromParent();
  mesh.geometry.dispose();
  mesh.material.dispose();
  mesh.dispose?.();
}

function mountEmitter(instance, clip, worldGroup) {
  const { renderKind, maxParticles, space } = clip.emitter;
  let mesh = instance.emitterMesh;
  if (!mesh || mesh.instanceMatrix.count !== maxParticles || mesh.material.name !== 'emitter_' + renderKind) {
    disposeMesh(mesh);
    const attr = (n) => new InstancedBufferAttribute(new Float32Array(maxParticles * n), n).setUsage(DynamicDrawUsage);
    const geometry = createEmitterGeometry(renderKind);
    geometry.setAttribute('aInstAlpha', attr(1));
    mesh = instance.emitterMesh = new InstancedMesh(geometry, createEmitterMaterial(renderKind), maxParticles);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.instanceColor = attr(3);
    mesh.name = instance.anchor.name;
    mesh.frustumCulled = mesh.visible = false;
    mesh.count = 0;
  }
  const parent = space === 'world' ? worldGroup : instance.anchor;
  if (mesh.parent !== parent) parent.add(mesh);
}

function evaluateEmitter(instance, clip, tick, timings, muted, solo) {
  const { chain, emitterMesh: mesh } = instance;
  const key = attachmentKey(clip.emitter, chain, timings);
  if (instance.emitterKey !== key) {
    instance.emitterKey = key;
    instance.simulator = createParticleSimulator(chain, timings);
  }
  updateAppearanceUniforms(mesh.material.uniforms, clip);
  mesh.renderOrder = clip.renderOrder || 0;
  const frame = allowedAttachment(clip, chain, muted, solo) ? instance.simulator.sample(tick) : null;
  mesh.count = frame?.count ?? 0;
  mesh.visible = mesh.count > 0;
  if (!mesh.visible) return;
  const { transforms3x4: t, colorsRgba: c } = frame;
  const matrix = new Matrix4(), alpha = mesh.geometry.attributes.aInstAlpha;
  for (let i = 0; i < frame.count; i++) {
    const j = i * 12, k = i * 4;
    matrix.set(
      t[j], t[j + 1], t[j + 2], t[j + 3],
      t[j + 4], t[j + 5], t[j + 6], t[j + 7],
      t[j + 8], t[j + 9], t[j + 10], t[j + 11],
      0, 0, 0, 1,
    );
    mesh.setMatrixAt(i, matrix);
    mesh.instanceColor.setXYZ(i, c[k], c[k + 1], c[k + 2]);
    alpha.setX(i, c[k + 3]);
  }
  mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = alpha.needsUpdate = true;
}

// Anchors exist immediately, even while their independent payloads are loading.
// This keeps a child's transform valid when its parent is soloed out or still loading.
export class InstancePlayback {
  constructor(group, loadAsset, { onAssetFailed = null } = {}) {
    this.group = group;
    this.loadAsset = loadAsset;
    this.onAssetFailed = onAssetFailed;
    this.instances = new Map();
    this.plan = [];
    this.trailGroup = new Group();
    this.trailGroup.name = 'World-space trails';
    this.emitterGroup = new Group();
    this.emitterGroup.name = 'World-space emitters';
  }

  sync(clips) {
    this.plan = buildInstancePlan(clips);
    const wanted = new Map(this.plan.map(({ path, clip }) => [path, clip]));
    for (const [path, instance] of this.instances) {
      const clip = wanted.get(path);
      if (clip && clip.kind === instance.kind && clip.moduleId === instance.moduleId) continue;
      instance.anchor.removeFromParent();
      instance.player?.dispose();
      disposeMesh(instance.trailMesh);
      disposeMesh(instance.emitterMesh);
      this.instances.delete(path);
    }
    const loading = [];
    for (const { path, parentPath, clip } of this.plan) {
      let instance = this.instances.get(path);
      if (!instance) {
        const anchor = new Group();
        anchor.name = path;
        anchor.matrixAutoUpdate = false;
        instance = { anchor, kind: clip.kind, moduleId: clip.moduleId };
        this.instances.set(path, instance);
      }
      const parent = this.instances.get(parentPath)?.anchor || this.group;
      if (instance.anchor.parent !== parent) parent.add(instance.anchor);
      if (clip.kind === 'emitter') {
        instance.chain = instanceChain(this.plan, path);
        mountEmitter(instance, clip, this.emitterGroup);
      }
      if (clip.kind === 'trail') {
        instance.chain = trailChain(this.plan, path);
        if (!instance.trailMesh) {
          const mesh = instance.trailMesh = new Mesh(new BufferGeometry(), createTrailMaterial(clip.trail));
          mesh.name = path;
          mesh.frustumCulled = mesh.visible = false;
          this.trailGroup.add(mesh);
        }
      }
      if (clip.kind !== 'module' || instance.player) continue;
      instance.pending ??= this.loadAsset(clip).then((asset) => {
        if (this.instances.get(path) !== instance) return;
        instance.player = new ThreeModulePlayer(asset);
        instance.player.setEnabled(false);
        instance.anchor.add(instance.player.root);
      }).catch((error) => {
        console.error('模块加载失败', clip.moduleId, error);
        this.onAssetFailed?.(clip.moduleId);
        instance.pending = null;
        return clip.titleZh || clip.moduleId;
      });
      loading.push(instance.pending);
    }
    for (const group of [this.trailGroup, this.emitterGroup]) {
      if (!group.children.length) group.removeFromParent();
      else if (!group.parent) this.group.add(group);
    }
    return loading;
  }

  primary(clipId) {
    const slot = this.plan.find(({ clip }) => clip.id === clipId);
    return slot && this.instances.get(slot.path).anchor;
  }

  evaluate(tick, muted, solo) {
    let liveEffect = null;
    this.group.updateWorldMatrix(true, false);

    const uniqueClips = [...new Set(this.plan.map((item) => item.clip))];
    let timings = null;
    try {
      timings = resolveClipTimings(uniqueClips);
    } catch {
      timings = null;
    }

    // Track nearest orbiting ancestor's unscaled world tangent frame per instance path!
    const orbitCtxByPath = new Map();
    const samples = new Map();
    const fadingLocal = [];
    for (const { path, parentPath, clip, slotIndex } of this.plan) {
      const instance = this.instances.get(path);
      const { anchor, player } = instance;
      const timing = timings?.get(clip.id) || null;
      const startTick = timing ? timing.startTick : clip.startTick;
      if (!samples.has(clip)) {
        samples.set(clip, { ...evaluateClip(clip, tick, solo ? null : muted, null, timing), poses: [] });
      }
      const { active, localTick, poses } = samples.get(clip);
      anchor.visible = active && (!parentPath || anchor.parent.visible);
      const clipAgeSec = ticksToSec(tick - startTick);
      poses[slotIndex] ??= evaluateLocalMotionTransform(clip, slotIndex, clipAgeSec);
      anchor.matrix.copy(poses[slotIndex]);
      anchor.updateWorldMatrix(false, false);
      if (instance.trailMesh) evaluateTrail(instance, clip, tick, clipAgeSec, timings, muted, solo);
      if (instance.emitterMesh) {
        evaluateEmitter(instance, clip, tick, timings, muted, solo);
        if (clip.emitter.space === 'local' && instance.emitterMesh.visible && !anchor.visible) fadingLocal.push(anchor);
      }

      // Compute own orbit tangent frame if orbiting; otherwise inherit nearest orbiting ancestor's frame
      const parentAnchor = parentPath ? this.instances.get(parentPath)?.anchor : this.group;
      const ownOrbit = evaluateOrbitSlotTangentWorld(clip, slotIndex, clipAgeSec, parentAnchor?.matrixWorld || null);
      const inheritedOrbit = ownOrbit || (parentPath ? orbitCtxByPath.get(parentPath) : null) || null;
      if (inheritedOrbit) orbitCtxByPath.set(path, inheritedOrbit);

      if (!player) continue;
      player.setEnabled(anchor.visible && (!solo || clip.trackId === solo));
      if (!player.root.visible) continue;
      player.setAppearance(clip);
      if (clip.orbitBend?.enabled && inheritedOrbit && clip.orbitBend.strength > 0.001) {
        player.setOrbitBend({
          active: true,
          strength: clip.orbitBend.strength,
          axis: clip.orbitBend.axis,
          radius: inheritedOrbit.radius,
          signOmega: inheritedOrbit.signOmega,
          orbitWorld: inheritedOrbit.orbitWorld,
          orbitInv: inheritedOrbit.orbitInv,
        });
      } else {
        player.setOrbitBend(null);
      }
      player.seekTicks(localTick, clip.lockOrigin);
      if (player.liveEffect) liveEffect = player.liveEffect;
    }
    // Reopen only the transform path after all payloads have been gated. This
    // lets local particles fade without restarting an expired parent module.
    for (const anchor of fadingLocal) {
      for (let a = anchor; a !== this.group && !a.visible; a = a.parent) a.visible = true;
    }
    return liveEffect;
  }
}
