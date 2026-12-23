import { TextureLoader } from 'three';
import { allEffects, loadEffectModule } from '../catalog.js';
import { extractAndCompileEffect } from '../compiler/sceneExtractor.js';
import { optionsKey } from '../composer/compositionRecipe.js';
import { secToTicks } from '../composer/timelineEvaluator.js';
import { classifyModule, stripNodeIndexSuffix } from './moduleClassifier.js';
import { loadModuleTexture } from './threeModulePlayer.js';

// The suffix travels with the clip, including in older recipes. Canonicalize
// nested settings so two variants can share the same asset only for identical input.
export async function runtimeSourceFor(options, duration, live) {
  const source = { options: structuredClone(options), duration, live };
  const bytes = new TextEncoder().encode(optionsKey(source));
  // Localhost supports Web Crypto. Keep the exact key on plain HTTP hosts without it.
  const key = globalThis.crypto?.subtle
    ? new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)).subarray(0, 16)
    : bytes;
  source.variant = '_' + Array.from(key, (v) => v.toString(16).padStart(2, '0')).join('');
  return source;
}

// A saved recipe only needs the source parameters. Regenerate the transient
// module buffers on first use, including when a skill mixes multiple effects.
export async function buildRuntimeModules(assetCache, effectId, runtimeSource, createPreview) {
  const meta = allEffects.find((effect) => effect.id === effectId);
  const mod = await loadEffectModule(effectId);
  const options = runtimeSource.options || mod.defaultOptions || {};
  const duration = Math.max(1.5, Math.min(4, runtimeSource.duration || 2.5));
  const sampleFps = 30;
  const source = {
    sourceEffectId: effectId,
    sourceTitleZh: meta.name?.zh || effectId,
    runtimeSource,
    duration,
    durationTicks: secToTicks(duration),
    sampleFps,
    elements: meta.elements || [],
    thumbUrl: '',
  };
  // Screen passes and renderer-owned simulations do not expose independently
  // extractable meshes. Keep their original Three.js renderer as a single clip.
  if (runtimeSource.live) {
    const id = `${effectId}.rt_live${runtimeSource.variant}`;
    const entry = {
      ...source, id, titleZh: source.sourceTitleZh, role: 'other', roleZh: '实时',
      baseUrl: `runtime://${id}`,
    };
    assetCache.registerRuntimeAsset(id, {
      entry, ir: { ...entry, nodes: [] }, createLiveEffect: () => createPreview(mod, structuredClone(options)),
    });
    return [entry];
  }
  const compiled = await extractAndCompileEffect({
    effectId, meta, createFn: mod.default, options: structuredClone(options), sampleFps, duration, triggerHitAt: -1,
  });
  const textureBytes = {};
  const textures = {};
  const loader = new TextureLoader();
  for (const tex of compiled.textures) {
    textureBytes[tex.fileName] = tex.pngBytes;
    textures[tex.fileName] = await loadModuleTexture(loader, `data:image/png;base64,${tex.base64}`, tex);
  }

  const entries = [];
  compiled.nodes.forEach((node, idx) => {
    if (node.kind === 'point_light' || node.everVisible === false) return;
    const cls = classifyModule(node.name, [node], meta);
    const id = `${effectId}.rt_${String(idx).padStart(2, '0')}_${stripNodeIndexSuffix(node.name)}${runtimeSource.variant || ''}`;
    const used = new Set(Object.values(node.texBindings || {}));
    const shader = compiled.shaders[node.shaderIndex];
    const entry = {
      ...source,
      id,
      contentHash: `rt_${idx}${runtimeSource.variant || ''}`,
      titleZh: cls.titleZh,
      role: cls.role,
      roleZh: cls.roleZh,
      activeRangeTicks: node.activeRangeTicks || [0, source.durationTicks],
      nodeCount: 1,
      vertexCount: node.meshData?.vertexCount || 0,
      instanceCount: node.instancing?.maxInstances || 0,
      baseUrl: `runtime://${id}`,
    };
    const ir = {
      ...entry,
      schema: 'vfx-module-v1',
      totalFrames: compiled.totalFrames,
      nodes: [shader ? { ...node, shaderIndex: 0 } : node],
      shaders: shader ? [shader] : [],
      textures: compiled.textures.filter((t) => used.has(t.fileName))
        .map(({ pngBytes, base64, ...info }) => info),
    };
    assetCache.registerRuntimeAsset(id, { entry, ir, bundleBytes: compiled.bundleBytes, textures, textureBytes });
    entries.push(entry);
  });
  return entries;
}
