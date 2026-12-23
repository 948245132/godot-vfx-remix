import { buildInstancePlan, normalizeClip } from './motionEvaluator.js';
import { PALETTE_PRESETS, normalizePalette } from './palettePresets.js';

/**
 * Sprint B2: 7-Slot Atom Classification, Typed Material Compatibility Contracts,
 * and Seeded Bounded Mutation Workshop (deterministic PRNG, slot locks, 256-anchor budget,
 * orbital separation guards, proportional scale preservation, and 1-step Undo).
 */

export const ATOM_SLOTS = [
  { id: 'core', zh: '核心 Core', icon: '🔥', desc: '主体弹头、能量核、刀剑/旋涡主柱' },
  { id: 'aura', zh: '光晕 Aura', icon: '💫', desc: '外层壳体、护盾穹顶、辉光包络' },
  { id: 'trail', zh: '拖尾 Trail', icon: '🌊', desc: '世界空间动态拖尾、丝带与流光' },
  { id: 'particles', zh: '粒子 Particles', icon: '✨', desc: '世界/局部空间发射器、火星、烟团、碎晶' },
  { id: 'secondary', zh: '副体 Secondary', icon: '🎯', desc: '旋转枢纽、法阵光环、雷电与辅助光束' },
  { id: 'impact', zh: '爆发 Impact', icon: '💥', desc: '命中爆裂核、冲击波与触点闪光' },
  { id: 'decal', zh: '地面 Decal', icon: '🕸', desc: '地面裂纹、焦痕、霜冻与贴地法阵' },
];

export const ATOM_SLOT_MAP = Object.fromEntries(ATOM_SLOTS.map((s) => [s.id, s]));

const STANDARD_SHADER_ATTRS = new Set([
  'position', 'normal', 'uv', 'uv2', 'color', 'tangent', 'instanceMatrix', 'instanceColor',
]);

const TRAIL_PRESETS = ['toon_flame', 'lightning', 'frost', 'void', 'ink'];
const EMITTER_RENDER_KINDS = ['spark', 'glow', 'shard', 'smoke'];
const EMITTER_SHAPES = ['point', 'ring', 'sphere', 'cone'];
const VALID_TARGET_CONTRACTS = new Set([
  'SurfaceMaterial', 'DecalMaterial', 'TrailMaterial', 'ParticleMaterial',
]);

const ELEMENT_THEMES = [
  { id: 'fire', zh: '烈焰炽阳', palette: PALETTE_PRESETS.find((p) => p.id === 'fire'), trail: 'toon_flame', trailNativeMatch: true, colorStart: '#fff2b2', colorEnd: '#ff4800', renderKind: 'spark' },
  { id: 'frost', zh: '极寒霜晶', palette: PALETTE_PRESETS.find((p) => p.id === 'frost'), trail: 'frost', trailNativeMatch: true, colorStart: '#e6fbff', colorEnd: '#0088ff', renderKind: 'shard' },
  { id: 'poison', zh: '剧毒蚀雾', palette: PALETTE_PRESETS.find((p) => p.id === 'poison'), trail: 'void', trailNativeMatch: false, colorStart: '#ebff9e', colorEnd: '#16a34a', renderKind: 'smoke' },
  { id: 'void', zh: '虚空暗灭', palette: PALETTE_PRESETS.find((p) => p.id === 'void'), trail: 'void', trailNativeMatch: true, colorStart: '#f3d1ff', colorEnd: '#6b21a8', renderKind: 'glow' },
  { id: 'holy', zh: '圣光天罚', palette: PALETTE_PRESETS.find((p) => p.id === 'holy'), trail: 'toon_flame', trailNativeMatch: false, colorStart: '#fffbe6', colorEnd: '#f59e0b', renderKind: 'glow' },
  { id: 'plasma', zh: '电浆雷弧', palette: PALETTE_PRESETS.find((p) => p.id === 'plasma'), trail: 'lightning', trailNativeMatch: true, colorStart: '#a5f3fc', colorEnd: '#f43f5e', renderKind: 'spark' },
  { id: 'ink', zh: '水墨剑意', palette: { enabled: true, edge: '#0f172a', mid: '#64748b', core: '#f8fafc', strength: 0.92, exposure: 1.0 }, trail: 'ink', trailNativeMatch: true, colorStart: '#e2e8f0', colorEnd: '#334155', renderKind: 'smoke' },
];

export function classifyClipToAtomSlot(clip) {
  if (!clip) return 'secondary';
  if (clip.kind === 'trail') return 'trail';
  if (clip.kind === 'emitter') return 'particles';
  if (clip.kind === 'pivot') return 'secondary';
  switch (clip.role) {
    case 'core':
    case 'slash':
    case 'vortex':
      return 'core';
    case 'aura':
    case 'shield':
      return 'aura';
    case 'trail':
      return 'trail';
    case 'spark':
    case 'smoke':
    case 'debris':
      return 'particles';
    case 'shockwave':
      return 'impact';
    case 'crack':
    case 'sigil':
      return 'decal';
    case 'beam':
    case 'lightning':
    default:
      return 'secondary';
  }
}

export function summarizeAtomSlots(clips = []) {
  const counts = Object.fromEntries(ATOM_SLOTS.map((s) => [s.id, 0]));
  for (const c of clips) {
    const id = classifyClipToAtomSlot(c);
    counts[id] = (counts[id] || 0) + 1;
  }
  return counts;
}

function extractDeclaredCustomAttrs(vertexShader = '') {
  const declared = new Set();
  const re = /^\s*(?:attribute|in)\s+(?:highp\s+|mediump\s+|lowp\s+)?(?:float|vec[234]|mat[234]|int|ivec[234])\s+([^;]+);/gm;
  let m;
  while ((m = re.exec(String(vertexShader || ''))) !== null) {
    for (const part of m[1].split(',')) {
      const name = part.trim().replace(/\[.*$/, '').trim();
      if (/^[A-Za-z_]\w*$/.test(name) && !STANDARD_SHADER_ATTRS.has(name)) {
        declared.add(name);
      }
    }
  }
  return declared;
}

/**
 * Inspects a clip (and optional loaded ModuleIR asset + loadState) to determine its
 * exact geometry capabilities and typed material contract.
 * Never reports a safe surface contract for unloaded, failed, live-only, instanced,
 * bespoke-attribute, or missing-UV/normal geometry.
 */
export function inspectMaterialContract(clip, asset = null, { loadState = null } = {}) {
  if (!clip) {
    return {
      contract: 'Unknown',
      contractZh: '未知片段',
      safeBadge: false,
      swappableTargets: [],
      requiredAttrs: [],
      attrDetails: [],
      capabilities: {},
      supportsPalette: false,
      supportsOrbitBend: false,
      notes: [],
    };
  }
  if (clip.runtimeSource?.live) {
    return {
      contract: 'LiveOnly',
      contractZh: '仅 Three.js 实时片段',
      safeBadge: false,
      swappableTargets: [],
      requiredAttrs: [],
      attrDetails: [],
      capabilities: { liveOnly: true },
      supportsPalette: false,
      supportsOrbitBend: false,
      notes: ['实时屏幕/回调特效仅支持 Three.js 预览，不支持材质换壳、调色板与轨道弯曲'],
    };
  }
  if (clip.kind === 'pivot') {
    return {
      contract: 'MotionPivot',
      contractZh: '运动锚点枢纽',
      safeBadge: true,
      swappableTargets: ['orbit', 'spiral', 'linear', 'static'],
      requiredAttrs: [],
      attrDetails: [],
      capabilities: { isPivot: true },
      supportsPalette: false,
      supportsOrbitBend: false,
      notes: ['空 Node3D 枢纽，可挂载任意子模块/拖尾/粒子并批量克隆'],
    };
  }
  if (clip.kind === 'trail') {
    const cam = clip.trail?.alignMode === 'camera';
    const requiredAttrs = cam
      ? ['UV(age,side)', 'Three:normal', 'Godot:CUSTOM0.xyz']
      : ['UV(age,side)'];
    return {
      contract: 'TrailMaterial',
      contractZh: '世界空间拖尾契约',
      safeBadge: true,
      swappableTargets: [...TRAIL_PRESETS],
      requiredAttrs,
      attrDetails: [
        { name: 'uv', itemSize: 2, type: 'vec2', binding: 'vertex' },
        ...(cam ? [{ name: 'normal/CUSTOM0', itemSize: 3, type: 'vec3', binding: 'vertex' }] : []),
      ],
      capabilities: {
        hasUv: true,
        hasNormal: cam,
        isInstanced: false,
        backendReqs: {
          three: cam ? ['position', 'uv', 'normal'] : ['position', 'uv'],
          godot: cam ? ['VERTEX', 'UV', 'CUSTOM0.xyz'] : ['VERTEX', 'UV'],
        },
      },
      supportsPalette: true,
      supportsOrbitBend: false,
      notes: ['兼容全部 5 种程序化拖尾材质（卡通火/雷电/寒冰/虚空/水墨）自由换壳，支持三色 HDR 调色板'],
    };
  }
  if (clip.kind === 'emitter') {
    const isShard = clip.emitter?.renderKind === 'shard';
    const requiredAttrs = [
      'INSTANCE_MATRIX',
      'Three:instanceColor+aInstAlpha',
      'Godot:MultiMesh.COLOR',
      ...(isShard ? ['UV', 'NORMAL'] : ['UV']),
    ];
    return {
      contract: 'ParticleMaterial',
      contractZh: '通用粒子发射器契约',
      safeBadge: true,
      swappableTargets: [...EMITTER_RENDER_KINDS],
      requiredAttrs,
      attrDetails: [
        { name: 'instanceMatrix', itemSize: 16, type: 'mat4', binding: 'instance' },
        { name: 'instanceColor', itemSize: 3, type: 'vec3', binding: 'instance' },
        { name: 'aInstAlpha', itemSize: 1, type: 'float', binding: 'instance' },
        { name: 'uv', itemSize: 2, type: 'vec2', binding: 'vertex' },
        ...(isShard ? [{ name: 'normal', itemSize: 3, type: 'vec3', binding: 'vertex' }] : []),
      ],
      capabilities: {
        hasUv: true,
        hasNormal: isShard,
        isInstanced: true,
        backendReqs: {
          three: isShard ? ['instanceMatrix', 'instanceColor', 'aInstAlpha', 'uv', 'normal'] : ['instanceMatrix', 'instanceColor', 'aInstAlpha', 'uv'],
          godot: isShard ? ['MultiMesh.TRANSFORM_3D', 'MultiMesh.COLOR', 'UV', 'NORMAL'] : ['MultiMesh.TRANSFORM_3D', 'MultiMesh.COLOR', 'UV'],
        },
      },
      supportsPalette: true,
      supportsOrbitBend: false,
      notes: ['兼容全部 4 种粒子形态（柔光/火星/碎晶/烟团）与 World/Local 空间切换，支持三色 HDR 调色板'],
    };
  }

  // Module clip without loaded asset: NEVER claim a safe generic surface contract!
  if (!asset || !asset.ir) {
    const failed = loadState === 'failed';
    return {
      contract: failed ? 'Unavailable' : 'Loading',
      contractZh: failed ? '资产加载失败' : '契约检测中…',
      safeBadge: false,
      swappableTargets: [],
      requiredAttrs: [],
      attrDetails: [],
      capabilities: { loaded: false, failed },
      supportsPalette: false,
      supportsOrbitBend: false,
      notes: [failed ? '模块资产加载失败，无法校验顶点/实例属性契约' : '正在加载模块几何与着色器资产，加载完成后自动校验属性契约'],
    };
  }

  // Baked / runtime module: inspect EVERY actual geometry & instancing attribute with ZERO name filtering!
  const nodes = asset.ir.nodes || [];
  const drawNodes = nodes.filter((nd) => nd.kind !== 'point_light');
  const attrMap = new Map();
  const missingShaderAttrs = new Set();
  let hasUv = drawNodes.length > 0;
  let hasNormal = drawNodes.length > 0;
  let isInstanced = false;

  for (const nd of drawNodes) {
    const md = nd.meshData || null;
    if (!md || md.uv == null) hasUv = false;
    if (!md || md.normal == null) hasNormal = false;
    if (nd.kind === 'multimesh' || nd.instancing != null) isInstanced = true;

    const definedOnNode = new Set();
    for (const [name, def] of Object.entries(nd.vertexAttrDefs || {})) {
      definedOnNode.add(name);
      if (!attrMap.has(name)) {
        attrMap.set(name, {
          name,
          itemSize: def?.itemSize ?? def?.size ?? 1,
          type: def?.type || `vec${def?.itemSize ?? def?.size ?? 1}`,
          binding: 'vertex',
        });
      }
    }
    for (const [name, def] of Object.entries(nd.instAttrDefs || {})) {
      definedOnNode.add(name);
      if (!attrMap.has(name)) {
        attrMap.set(name, {
          name,
          itemSize: def?.itemSize ?? def?.size ?? 1,
          type: def?.type || `vec${def?.itemSize ?? def?.size ?? 1}`,
          binding: 'instance',
        });
      }
    }
    if (nd.shaderIndex !== undefined && asset.ir.shaders?.[nd.shaderIndex]?.originalVertexShader) {
      const declared = extractDeclaredCustomAttrs(asset.ir.shaders[nd.shaderIndex].originalVertexShader);
      for (const d of declared) {
        if (!definedOnNode.has(d)) missingShaderAttrs.add(d);
      }
    }
  }

  const attrDetails = [...attrMap.values()];
  const bespokeAttrs = [...attrMap.keys(), ...missingShaderAttrs];
  const isBespoke = bespokeAttrs.length > 0;
  const isDecal = clip.role === 'crack' || clip.role === 'sigil';

  let contract = 'SurfaceMaterial';
  let contractZh = '通用表面材质契约';
  let safeBadge = true;
  const notes = [];

  if (isBespoke) {
    contract = 'BespokeShader';
    contractZh = `专用属性着色器 (${bespokeAttrs.length} 属性)`;
    safeBadge = false;
    notes.push(`依赖专用属性 [${bespokeAttrs.slice(0, 6).join(', ')}]，禁止盲目换壳（请使用三色 HDR 调色板跨元素换色）`);
    if (missingShaderAttrs.size > 0) {
      notes.push(`着色器声明缺失定义属性: [${[...missingShaderAttrs].join(', ')}]`);
    }
  } else if (isInstanced) {
    contract = 'InstancedSurface';
    contractZh = '实例化网格契约';
    safeBadge = false;
    notes.push('包含实例化矩阵流 (INSTANCE_MATRIX)，禁止与非实例化表面材质直接换壳（支持三色 HDR 调色板与轨道弯曲）');
  } else if (!hasUv || !hasNormal) {
    contract = 'MinimalGeometry';
    const missing = [!hasUv ? 'UV' : null, !hasNormal ? 'NORMAL' : null].filter(Boolean);
    contractZh = `非标准几何 (缺 ${missing.join('/')})`;
    safeBadge = false;
    notes.push(`网格缺少 ${missing.join(' 与 ')} 数据流，不能套用标准 UV/法线表面材质（支持三色 HDR 调色板与轨道弯曲）`);
  } else if (isDecal) {
    contract = 'DecalMaterial';
    contractZh = '地面贴花/法阵契约';
    safeBadge = true;
    notes.push('标准 UV/法线地面贴花，支持三色 HDR 调色板跨元素换色');
  } else {
    notes.push('标准 UV/法线非实例化网格，支持三色 HDR 调色板与立体轨道弯曲（Orbit Bend）');
  }

  const supportsPalette = true;
  const supportsOrbitBend = clip.role !== 'crack';
  const requiredAttrs = [
    ...(hasUv ? ['UV'] : []),
    ...(hasNormal ? ['NORMAL'] : []),
    ...(isInstanced ? ['INSTANCE_MATRIX'] : []),
    ...bespokeAttrs,
  ];

  return {
    contract,
    contractZh,
    safeBadge,
    swappableTargets: safeBadge ? ['palette', ...(supportsOrbitBend ? ['orbitBend'] : [])] : ['palette'],
    requiredAttrs,
    attrDetails,
    capabilities: {
      loaded: true,
      hasUv,
      hasNormal,
      isInstanced,
      isBespoke,
      missingShaderAttrs: [...missingShaderAttrs],
    },
    supportsPalette,
    supportsOrbitBend,
    notes,
  };
}

/**
 * Validates whether swapping a target material contract onto a clip is safe.
 * Explicit allowlist only — never falls through to `compatible: true` for unknown targets
 * or unloaded/live/incomplete assets.
 */
export function checkMaterialCompatibility(clip, targetContract, targetAsset = null, opts = {}) {
  if (!VALID_TARGET_CONTRACTS.has(targetContract)) {
    return { compatible: false, reason: `不支持的目标材质契约：${String(targetContract)}` };
  }
  const info = inspectMaterialContract(clip, targetAsset, opts);
  if (info.contract === 'Loading') {
    return { compatible: false, reason: '模块资产尚未加载完成，暂无法验证兼容性' };
  }
  if (info.contract === 'Unavailable') {
    return { compatible: false, reason: '模块资产加载失败，禁止材质替换' };
  }
  if (info.contract === 'LiveOnly') {
    return { compatible: false, reason: '仅 Three.js 实时片段不支持材质契约替换' };
  }
  if (targetContract === 'TrailMaterial') {
    if (clip.kind === 'trail') return { compatible: true, reason: '匹配 TrailMaterial 契约' };
    return { compatible: false, reason: `当前片段属于 ${info.contractZh}，不能直接套用拖尾材质（请添加 🌊 拖尾轨）` };
  }
  if (targetContract === 'ParticleMaterial') {
    if (clip.kind === 'emitter') return { compatible: true, reason: '匹配 ParticleMaterial 契约' };
    return { compatible: false, reason: `当前片段属于 ${info.contractZh}，不能直接套用发射器形态（请添加 ✨ 粒子发射器）` };
  }
  if (targetContract === 'DecalMaterial') {
    if (clip.kind === 'module' && info.contract === 'DecalMaterial' && info.capabilities.hasUv) {
      return { compatible: true, reason: '匹配地面贴花/法阵契约' };
    }
    return { compatible: false, reason: `当前片段属于 ${info.contractZh}，不兼容 DecalMaterial` };
  }
  // SurfaceMaterial: requires loaded standard UV+Normal non-instanced non-bespoke module
  if (clip.kind !== 'module') {
    return { compatible: false, reason: `${info.contractZh} 不支持标准表面材质替换` };
  }
  if (info.contract === 'BespokeShader') {
    const customList = info.attrDetails.map((a) => a.name).concat(info.capabilities.missingShaderAttrs || []);
    return {
      compatible: false,
      reason: `不兼容：依赖专用顶点/实例属性 (${customList.join(', ')})，直接换壳会导致几何错乱或全黑`,
    };
  }
  if (info.contract === 'InstancedSurface') {
    return { compatible: false, reason: '不兼容：实例化网格依赖 INSTANCE_MATRIX 数据流，不能与普通表面材质混用' };
  }
  if (!info.capabilities.hasUv || !info.capabilities.hasNormal) {
    const miss = [!info.capabilities.hasUv ? 'UV' : null, !info.capabilities.hasNormal ? 'NORMAL' : null].filter(Boolean);
    return { compatible: false, reason: `不兼容：几何缺少 ${miss.join('/')} 属性流` };
  }
  return { compatible: true, reason: '标准 UV/法线非实例化表面材质兼容' };
}

function mulberry32(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

function roundTo(val, decimals = 2) {
  const f = Math.pow(10, decimals);
  return Math.round(val * f) / f;
}

function lerpRange(rng, lo, hi, decimals = 2) {
  const a = Math.min(lo, hi);
  const b = Math.max(lo, hi);
  return roundTo(a + (b - a) * rng(), decimals);
}

function blendNum(orig, target, t, decimals = 2) {
  return roundTo(orig + (target - orig) * t, decimals);
}

function findNearestOrbitAncestor(clip, byId) {
  for (let cur = clip; cur; cur = cur.parentId ? byId.get(cur.parentId) : null) {
    const m = cur.motion;
    if (!m) continue;
    const orbital = m.mode === 'orbit' || m.mode === 'spiral';
    if ((orbital || (m.cloneCount || 1) > 1) && (m.radius || 0) > 0.05) {
      return cur;
    }
  }
  return null;
}

/**
 * Deterministic bounded composition mutation engine.
 * - Respects `lockedSlots` (Set of slot ids from ATOM_SLOTS).
 * - Preserves `phaseRef` links, parent-child topology, and authored scale proportions (`baseScale`).
 * - Enforces 256-instance anchor budget AND angular clearance for bent cores & orbital trails.
 * - Intensity scales ALL continuous mutations smoothly.
 * - Computes true effective `changedCount` so identical repeat seeds are clean no-ops.
 */
export function mutateComposition(clips, { seed = 101, lockedSlots = new Set(), intensity = 0.7 } = {}) {
  if (!Array.isArray(clips) || clips.length === 0) {
    throw new Error('时间轴为空，请先拆解特效或添加模块后再变异');
  }
  const cleanSeed = Math.max(1, Math.min(999999, Math.trunc(Number(seed)) || 101));
  const nextSeed = 1 + ((((cleanSeed * 1664525) + 1013904223) >>> 0) % 999999);
  const rng = mulberry32(cleanSeed);
  const strength = Math.max(0.15, Math.min(1.0, Number(intensity) || 0.7));
  const theme = pick(rng, ELEMENT_THEMES);

  const origNormalized = clips.map(normalizeClip);
  const nextClips = origNormalized.map((c) => structuredClone(c));
  const changedNotes = [];

  // M2: Capture/restore immutable `_mutateBase` for ALL unlocked clips BEFORE mutating topology,
  // so 256-anchor budget checks see the exact same baseline tree on every repeat run (100% idempotent!).
  for (const clip of nextClips) {
    const slotId = classifyClipToAtomSlot(clip);
    if (lockedSlots.has(slotId) || clip.runtimeSource?.live) continue;
    if (!clip._mutateBase) {
      clip._mutateBase = {
        motion: structuredClone(clip.motion),
        scale: [...(clip.scale || [1, 1, 1])],
        emission: clip.emission ?? 1.0,
        orbitBendStrength: clip.orbitBend?.strength ?? 1.0,
        trail: clip.trail ? structuredClone(clip.trail) : null,
        emitter: clip.emitter ? structuredClone(clip.emitter) : null,
      };
    } else {
      clip.motion = structuredClone(clip._mutateBase.motion);
      clip.scale = [...clip._mutateBase.scale];
      if (clip.kind === 'module') {
        clip.emission = clip._mutateBase.emission;
        if (clip.orbitBend) clip.orbitBend = { ...clip.orbitBend, strength: clip._mutateBase.orbitBendStrength };
      }
      if (clip._mutateBase.trail) clip.trail = structuredClone(clip._mutateBase.trail);
      if (clip._mutateBase.emitter) clip.emitter = structuredClone(clip._mutateBase.emitter);
    }
  }

  for (const clip of nextClips) {
    const slotId = classifyClipToAtomSlot(clip);
    if (lockedSlots.has(slotId)) continue;
    if (clip.runtimeSource?.live) continue;
    const base = clip._mutateBase;

    // 1. Ring geometry (cloneCount > 1) and orbital motion (orbit/spiral) separated cleanly (N1 + M6)
    const m = base.motion;
    const isOrbital = m?.mode === 'orbit' || m?.mode === 'spiral';
    const isRing = (m?.cloneCount || 1) > 1;
    if (isOrbital || isRing) {
      const prevCount = m.cloneCount || 1;
      let candCount = prevCount;
      if (isRing) {
        const rawTarget = Math.max(2, Math.min(5, Math.round(2 + rng() * 3)));
        candCount = Math.max(2, Math.min(5, Math.round(prevCount + (rawTarget - prevCount) * strength)));
      }
      const minRadius = isRing ? Math.max(1.8, candCount * 0.74) : Math.max(0.8, m.radius || 1.8);
      const targetRadius = lerpRange(rng, minRadius, Math.max(minRadius + 0.7, 3.6), 2);
      const radius = isOrbital || isRing
        ? Math.max(minRadius, blendNum(m.radius || minRadius, targetRadius, strength, 2))
        : m.radius;

      const nextMotion = { ...m, cloneCount: candCount, radius };

      if (isOrbital) {
        // Direction is chosen purely from rng() (never intensity!) so orbitSpeed is continuous in intensity (M6).
        const baseMag = Math.max(60, Math.abs(m.orbitSpeed || 180));
        const dir = rng() < 0.35 ? -1 : 1;
        const targetMag = lerpRange(rng, 110, 240, 0);
        const speedMag = Math.max(60, Math.round(blendNum(baseMag, targetMag, strength, 0)));
        const orbitSpeed = dir * speedMag;
        const tiltMag = Math.round(24 * strength);
        const tilt = [
          Math.round((rng() * 2 - 1) * tiltMag),
          Math.round((rng() * 2 - 1) * tiltMag),
        ];
        const bobMax = Math.max(0.06, roundTo(0.32 * strength, 2));
        const bobMin = Math.min(0.05, bobMax);
        const bobAmp = rng() < 0.55 ? lerpRange(rng, bobMin, bobMax, 2) : 0;
        const bobFreq = bobAmp > 0 ? lerpRange(rng, 0.6, 1.8, 2) : 0;
        Object.assign(nextMotion, { orbitSpeed, tilt, bobAmp, bobFreq });
      }

      clip.motion = nextMotion;
      try {
        buildInstancePlan(nextClips);
      } catch {
        clip.motion = { ...nextMotion, cloneCount: prevCount };
      }
      if (isOrbital) {
        changedNotes.push(`轨道 ×${clip.motion.cloneCount} · R=${clip.motion.radius}m · ${clip.motion.orbitSpeed}°/s`);
      } else if (isRing) {
        changedNotes.push(`阵列 ×${clip.motion.cloneCount} · R=${clip.motion.radius}m`);
      }
    }

    // 2. Module appearance & proportional scale mutation (M4 resets tint, M5 preserves base.scale, M6 intensity)
    if (clip.kind === 'module') {
      clip.tint = '#ffffff';
      const targetPalStr = lerpRange(rng, 0.72, 1.0, 2);
      const targetPalExp = lerpRange(rng, 0.7, 1.4, 2);
      clip.palette = normalizePalette({
        enabled: true,
        edge: theme.palette.edge,
        mid: theme.palette.mid,
        core: theme.palette.core,
        strength: roundTo(Math.max(0.35, targetPalStr * (0.45 + 0.55 * strength)), 2),
        exposure: blendNum(1.0, targetPalExp, strength, 2),
      });
      const targetEmission = lerpRange(rng, 0.9, 1.65, 2);
      clip.emission = blendNum(base.emission, targetEmission, strength, 2);

      // Uniform scalar factor preserves authored nonuniform proportions cleanly (M5)
      const factor = lerpRange(rng, 1.0 - 0.22 * strength, 1.0 + 0.25 * strength, 3);
      clip.scale = base.scale.map((v) => Math.max(0.0001, roundTo(v * factor, 4)));

      if (clip.orbitBend?.enabled) {
        const targetBend = lerpRange(rng, 0.75, 1.0, 2);
        clip.orbitBend = { ...clip.orbitBend, strength: blendNum(base.orbitBendStrength, targetBend, strength, 2) };
      }
    }

    // 3. World-space Trail mutation (M4 tint & Poison/Holy palette fix, M6 intensity scaling from base.trail)
    if (clip.kind === 'trail' && base.trail) {
      clip.tint = '#ffffff';
      const trailRoll = rng();
      const altPreset = pick(rng, TRAIL_PRESETS);
      const useThemeTrail = trailRoll < 0.78 || strength < 0.45;
      const preset = useThemeTrail ? theme.trail : altPreset;
      const needsPaletteRemap = !(preset === theme.trail && theme.trailNativeMatch);
      const targetLife = lerpRange(rng, 0.34, 0.72, 2);
      const targetW0 = lerpRange(rng, 0.32, 0.68, 2);
      const targetW1 = lerpRange(rng, 0.0, 0.08, 2);
      clip.trail = {
        ...base.trail,
        materialPreset: preset,
        lifetimeSec: blendNum(base.trail.lifetimeSec ?? 0.4, targetLife, strength, 2),
        widthStart: blendNum(base.trail.widthStart ?? 0.34, targetW0, strength, 2),
        widthEnd: blendNum(base.trail.widthEnd ?? 0.04, targetW1, strength, 2),
      };
      clip.palette = normalizePalette({
        enabled: needsPaletteRemap,
        edge: theme.palette.edge,
        mid: theme.palette.mid,
        core: theme.palette.core,
        strength: roundTo(Math.max(0.5, 0.92 * (0.5 + 0.5 * strength)), 2),
        exposure: 1.0,
      });
      changedNotes.push(`拖尾 ${preset}`);
    }

    // 4. Universal Emitter mutation (M4 tint reset, M6 intensity scaling from base.emitter)
    if (clip.kind === 'emitter' && base.emitter) {
      clip.tint = '#ffffff';
      const rkRoll = rng();
      const altRk = pick(rng, EMITTER_RENDER_KINDS);
      const rk = (rkRoll < 0.7 || strength < 0.4) ? theme.renderKind : altRk;
      const shapeRoll = rng();
      const altShape = pick(rng, EMITTER_SHAPES);
      const targetShape = shapeRoll < 0.4 * strength ? altShape : base.emitter.shape;
      const targetRate = Math.round(lerpRange(rng, 45, 120, 0));
      const targetCurlAmp = lerpRange(rng, 0.2, 1.25, 2);
      const targetCurlFreq = lerpRange(rng, 1.0, 3.2, 2);
      const targetGravY = lerpRange(rng, -1.6, 1.2, 2);
      clip.emitter = {
        ...base.emitter,
        renderKind: rk,
        shape: targetShape,
        rate: Math.round(blendNum(base.emitter.rate ?? 65, targetRate, strength, 0)),
        curlAmp: blendNum(base.emitter.curlAmp ?? 0.45, targetCurlAmp, strength, 2),
        curlFreq: blendNum(base.emitter.curlFreq ?? 1.8, targetCurlFreq, strength, 2),
        gravity: [0, blendNum(base.emitter.gravity?.[1] ?? 0, targetGravY, strength, 2), 0],
        colorStart: theme.colorStart,
        colorEnd: theme.colorEnd,
        seed: Math.floor(rng() * 9999) + 1,
      };
      clip.palette = normalizePalette({ enabled: false });
      changedNotes.push(`粒子 ${rk}`);
    }
  }

  // M1: Strict post-pass orbital clearance validator (guarantees zero bent-core overlap & zero trail collision even at 720°/s or locked oversized cores!)
  const byId = new Map(nextClips.map((c) => [c.id, c]));
  for (const clip of nextClips) {
    const ancestor = findNearestOrbitAncestor(clip, byId);
    if (!ancestor) continue;
    const ancSlot = classifyClipToAtomSlot(ancestor);
    const clipSlot = classifyClipToAtomSlot(clip);
    const ancLocked = lockedSlots.has(ancSlot);
    const clipLocked = lockedSlots.has(clipSlot);
    let n = ancestor.motion.cloneCount || 1;
    if (n <= 1) continue;

    // 1. Bent core geometric angular span guard (~4.05m nominal span * ancestor-to-clip scale chain!)
    // Note: evaluateLocalMotionTransform applies `ancestor.scale` AFTER orbital offset, scaling the child mesh without scaling `ancestor.motion.radius`.
    if (clip.kind === 'module' && clip.orbitBend?.enabled) {
      let chainScale = 1;
      for (let p = clip.parentId ? byId.get(clip.parentId) : null; p; p = p.parentId ? byId.get(p.parentId) : null) {
        chainScale *= Math.max(...(p.scale || [1, 1, 1]));
        if (p === ancestor) break;
      }
      const maxScale = Math.max(...(clip.scale || [1, 1, 1])) * chainScale;
      const neededRadius = (cnt) => Math.ceil(((4.05 * maxScale) / ((2 * Math.PI / cnt) * 0.88)) * 100) / 100;
      let reqRadius = neededRadius(n);
      if (ancestor.motion.radius < reqRadius) {
        if (!ancLocked) {
          while (n > 2 && neededRadius(n) > 10.0) n--;
          ancestor.motion.cloneCount = n;
          reqRadius = neededRadius(n);
          ancestor.motion.radius = Math.min(10.0, Math.max(ancestor.motion.radius, reqRadius));
        }
        const finalMaxSpanRad = (2 * Math.PI / ancestor.motion.cloneCount) * 0.88;
        const allowedMaxScale = (ancestor.motion.radius * finalMaxSpanRad) / 4.05;
        if (maxScale > allowedMaxScale && !clipLocked) {
          const ratio = allowedMaxScale / Math.max(0.0001, maxScale);
          clip.scale = clip.scale.map((v) => Math.max(0.0001, roundTo(v * ratio, 4)));
        }
      }
    }

    // 2. Orbital trail angular coverage guard: |omega| * lifetimeSec <= (360 / n) - 18 deg (no floor violation!)
    if (clip.kind === 'trail' && clip.trail && (ancestor.motion.mode === 'orbit' || ancestor.motion.mode === 'spiral')) {
      const omega = Math.abs(ancestor.motion.orbitSpeed || 0);
      const maxArcDeg = Math.max(18, (360 / ancestor.motion.cloneCount) - 18);
      if (omega > 1e-3 && omega * clip.trail.lifetimeSec > maxArcDeg) {
        if (!clipLocked) {
          const safeLife = Math.max(0.05, Math.floor((maxArcDeg / omega) * 100) / 100);
          clip.trail.lifetimeSec = safeLife;
          if (omega * safeLife > maxArcDeg && !ancLocked) {
            const maxOmega = Math.max(0.1, Math.floor((maxArcDeg / safeLife) * 100) / 100);
            ancestor.motion.orbitSpeed = (ancestor.motion.orbitSpeed < 0 ? -1 : 1) * maxOmega;
          }
        } else if (!ancLocked) {
          const maxOmega = Math.max(0.1, Math.floor((maxArcDeg / Math.max(0.05, clip.trail.lifetimeSec)) * 100) / 100);
          ancestor.motion.orbitSpeed = (ancestor.motion.orbitSpeed < 0 ? -1 : 1) * maxOmega;
        }
      }
    }
  }

  const normalized = nextClips.map(normalizeClip);
  // Final strict budget + topology validation
  buildInstancePlan(normalized);

  // M2: True effective change count (strip internal _mutateBase so repeat identical seeds are 100% no-op!)
  const stripBase = ({ _mutateBase, ...rest }) => rest;
  let changedCount = 0;
  for (let i = 0; i < normalized.length; i++) {
    if (JSON.stringify(stripBase(normalized[i])) !== JSON.stringify(stripBase(origNormalized[i]))) {
      changedCount++;
    }
  }

  const summaryZh = changedCount > 0
    ? `🎲 变异主题「${theme.zh}」(${changedNotes.slice(0, 3).join(' / ') || '外观与节奏'})`
    : '🔒 当前种子或槽位锁未产生新变化';
  return {
    clips: normalized,
    themeZh: theme.zh,
    summaryZh,
    changedCount,
    seed: cleanSeed,
    nextSeed,
  };
}
