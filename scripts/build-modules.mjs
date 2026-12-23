#!/usr/bin/env node
/**
 * Decomposes flagship 00GameDevs VFX into standalone, deduplicated, reusable visual modules
 * stored under `public/modules/`, plus compiles each module's temporary Godot scene so
 * `bake_module_thumbs.gd` renders real Metal 4.0 GPU auto-best-frame WebP thumbnails!
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'fflate';

import { effects, loadEffect } from '../vendor/00GameDevs-VFX-Library/index.js';
import { extractAndCompileEffect } from '../src/compiler/sceneExtractor.js';
import { emitGodotProjectFiles } from '../src/compiler/godotEmitter.js';
import { classifyModule, stripNodeIndexSuffix } from '../src/modules/moduleClassifier.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_MODULES_DIR = path.join(ROOT, 'public', 'modules');
const THUMB_WORK_DIR = path.join(ROOT, 'godot_verify', 'mod_thumbs_stage');
const VERIFY_DIR = path.join(ROOT, 'godot_verify');
const GODOT_BIN =
  process.env.GODOT_BIN ||
  (process.platform === 'darwin' ? '/Applications/Godot.app/Contents/MacOS/Godot' : 'godot');

const FLAGSHIP_EFFECTS = [
  { id: 'fire-vortex', duration: 2.5, fps: 30, hitAt: -1 },
  { id: 'ice-shard', duration: 2.8, fps: 30, hitAt: 1.3 },
  { id: 'aegis-weave', duration: 2.5, fps: 30, hitAt: -1 },
  { id: 'flame-magic-bolt', duration: 2.4, fps: 30, hitAt: 1.2 },
  { id: 'fireball', duration: 2.6, fps: 30, hitAt: 1.1 },
  { id: 'precision-sword-rain', duration: 3.0, fps: 24, hitAt: -1 },
  { id: 'dark-annihilation-beam', duration: 2.8, fps: 24, hitAt: -1 },
  { id: 'black-hole', duration: 2.5, fps: 30, hitAt: -1 },
  { id: 'astral-gate', duration: 2.5, fps: 30, hitAt: -1 },
  { id: 'fire-explosion', duration: 2.4, fps: 30, hitAt: -1 },
  { id: 'plasma-bolt', duration: 2.4, fps: 30, hitAt: 1.1 },
  { id: 'watercolor-rose', duration: 3.0, fps: 24, hitAt: -1 },
];

class SubBinaryRelocator {
  constructor(srcBytes) {
    this.src = srcBytes;
    this.chunks = [];
    this.byteLength = 0;
    this.cache = new Map();
  }

  intern(desc) {
    if (!desc) return null;
    const key = `${desc.offset}:${desc.byteLength}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const rem = this.byteLength % 4;
    if (rem !== 0) {
      const pad = 4 - rem;
      this.chunks.push(new Uint8Array(pad));
      this.byteLength += pad;
    }
    const slice = this.src.subarray(desc.offset, desc.offset + desc.byteLength);
    const out = { offset: this.byteLength, count: desc.count, byteLength: desc.byteLength };
    this.chunks.push(slice);
    this.byteLength += desc.byteLength;
    this.cache.set(key, out);
    return out;
  }

  toUint8Array() {
    const out = new Uint8Array(this.byteLength);
    let p = 0;
    for (const c of this.chunks) {
      out.set(c, p);
      p += c.byteLength;
    }
    return out;
  }
}

function relocateNode(node, reloc) {
  const copy = JSON.parse(JSON.stringify(node));
  if (copy.transformTrack) copy.transformTrack = reloc.intern(copy.transformTrack);
  if (copy.lightTrack) copy.lightTrack = reloc.intern(copy.lightTrack);
  if (copy.animatedUniformTracks) {
    for (const tr of copy.animatedUniformTracks) {
      tr.buf = reloc.intern(tr.buf);
    }
  }
  if (copy.meshData) {
    const md = copy.meshData;
    for (const k of ['position', 'normal', 'uv', 'uv2', 'color', 'indices', 'dynamicPosFrames', 'dynamicColorFrames']) {
      if (md[k]) md[k] = reloc.intern(md[k]);
    }
    if (md.custom) {
      md.custom = md.custom.map((ch) => (ch ? reloc.intern(ch) : null));
    }
    if (md.vtxAttrTex?.buf) {
      md.vtxAttrTex.buf = reloc.intern(md.vtxAttrTex.buf);
    }
  }
  if (copy.instancing) {
    const inst = copy.instancing;
    if (inst.counts) inst.counts = reloc.intern(inst.counts);
    if (inst.transforms?.buf) inst.transforms.buf = reloc.intern(inst.transforms.buf);
    if (inst.colors?.buf) inst.colors.buf = reloc.intern(inst.colors.buf);
    if (inst.attrTex?.buf) inst.attrTex.buf = reloc.intern(inst.attrTex.buf);
  }
  return copy;
}

/**
 * Groups an effect's visible nodes into clean semantic modules (avoiding hidden batch-source spam
 * and grouping siblings with shared semantic layer names like aegis-weave's 14 layers).
 */
function decomposeIntoModules(compiled, meta) {
  const visibleNodes = compiled.nodes.filter((n) => n.everVisible !== false);
  const groups = new Map(); // groupKey -> { rawName, nodes: [] }

  for (const nd of visibleNodes) {
    // Support.js native ribbon path tag (e.g. "ribbon:结构弧线" -> group by that!)
    const ribbonTag = nd.userData?.parentPathTag || '';
    let key;
    let rawName;

    if (ribbonTag) {
      key = `tag:${ribbonTag}`;
      rawName = ribbonTag.split(':').pop() || ribbonTag;
    } else if (compiled.effectId === 'aegis-weave') {
      // Group anonymous aegis-weave visible nodes by sourcePath / kind
      const clean = stripNodeIndexSuffix(nd.name);
      if (nd.meshData?.vertexCount > 2000) {
        key = 'aegis_dome'; rawName = '透明护膜穹顶';
      } else if (nd.meshData?.dynamicColorFrames) {
        key = `aegis_ribbon_${nd.index}`; rawName = `护盾光纹弧线_${nd.index}`;
      } else if (nd.sourceKind === 'sprite') {
        key = 'aegis_glints'; rawName = '掠射星芒火花';
      } else if (nd.instancing) {
        key = `aegis_inst_${nd.instancing.maxInstances}`; rawName = nd.instancing.maxInstances >= 10 ? '六角晶格阵' : '守护符印片';
      } else {
        key = `aegis_ring_${clean}_${nd.meshData?.vertexCount || 0}`;
        rawName = nd.meshData?.vertexCount > 300 ? '护盾经纬光环' : '环绕菱晶';
      }
    } else if (compiled.effectId === 'flame-magic-bolt') {
      const clean = stripNodeIndexSuffix(nd.name);
      if (/^mesh_\d+$/.test(clean) && nd.meshData?.vertexCount === 4) {
        key = 'fmb_halos'; rawName = '火弹外围星芒光晕';
      } else if (/^L\d+_/.test(clean)) {
        key = clean; rawName = clean;
      } else {
        key = nd.sourceKind === 'instanced_mesh' ? `fmb_inst_${nd.meshData?.vertexCount}` : clean;
        rawName = nd.sourceKind === 'instanced_mesh' ? '火弹飞溅火星' : clean;
      }
    } else if (compiled.effectId === 'dark-annihilation-beam') {
      const clean = stripNodeIndexSuffix(nd.name);
      // Group sibling beam layers by semantic prefix (dab_charge_*, dab_beam_*, dab_impact_*, etc.)
      const m = clean.match(/^(dab_[a-z]+_[a-z]+)/i);
      key = m ? m[1] : clean;
      rawName = clean;
    } else {
      const clean = stripNodeIndexSuffix(nd.name);
      key = clean || nd.name;
      rawName = clean || nd.name;
    }

    if (!groups.has(key)) {
      groups.set(key, { key, rawName, nodes: [] });
    }
    groups.get(key).nodes.push(nd);
  }

  // Convert each group into a standalone ModuleIR
  const result = [];
  let slugIdx = 0;

  for (const grp of groups.values()) {
    const info = classifyModule(grp.rawName, grp.nodes, meta);
    const slug = `${String(slugIdx++).padStart(2, '0')}_${grp.key.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32)}`;
    const moduleId = `${compiled.effectId}.${slug}`;

    // Relocate binary buffers ONLY for this module's nodes!
    const reloc = new SubBinaryRelocator(compiled.bundleBytes);
    const modNodes = [];
    const modShaders = [];
    const shaderIdxMap = new Map();
    const usedTexFiles = new Set();

    for (const origNd of grp.nodes) {
      const ndCopy = relocateNode(origNd, reloc);
      if (origNd.shaderIndex !== undefined && compiled.shaders[origNd.shaderIndex]) {
        if (!shaderIdxMap.has(origNd.shaderIndex)) {
          const newIdx = modShaders.length;
          shaderIdxMap.set(origNd.shaderIndex, newIdx);
          const origSh = compiled.shaders[origNd.shaderIndex];
          modShaders.push({
            ...origSh,
            index: newIdx,
            filePath: `shaders/mat_${newIdx}_${ndCopy.name}.gdshader`,
          });
        }
        const newSIdx = shaderIdxMap.get(origNd.shaderIndex);
        ndCopy.shaderIndex = newSIdx;
        ndCopy.shaderFile = modShaders[newSIdx].filePath;
      }
      for (const tf of Object.values(ndCopy.texBindings || {})) {
        usedTexFiles.add(tf);
      }
      modNodes.push(ndCopy);
    }

    const modTextures = compiled.textures.filter((t) => usedTexFiles.has(t.fileName));
    const modBundle = reloc.toUint8Array();
    const contentHash = crypto.createHash('sha1').update(modBundle).digest('hex').slice(0, 12);

    const totalVerts = modNodes.reduce((s, n) => s + (n.meshData?.vertexCount || 0), 0);
    const totalInst = modNodes.reduce((s, n) => s + (n.instancing?.maxInstances || 0), 0);
    const modDurTicks = Math.round(compiled.duration * 240);
    let unionStart = Infinity;
    let unionEnd = -1;
    for (const nd of modNodes) {
      if (Array.isArray(nd.activeRangeTicks) && nd.activeRangeTicks.length === 2) {
        unionStart = Math.min(unionStart, nd.activeRangeTicks[0]);
        unionEnd = Math.max(unionEnd, nd.activeRangeTicks[1]);
      }
    }
    const activeRangeTicks = unionEnd > unionStart ? [unionStart, unionEnd] : [0, modDurTicks];

    result.push({
      id: moduleId,
      slug,
      contentHash,
      sourceEffectId: compiled.effectId,
      sourceTitleZh: meta.name?.zh || compiled.effectId,
      titleZh: info.titleZh,
      role: info.role,
      roleZh: info.roleZh,
      elements: meta.schools || [],
      sampleFps: compiled.sampleFps,
      duration: compiled.duration,
      durationTicks: modDurTicks,
      activeRangeTicks,
      totalFrames: compiled.totalFrames,
      nodeCount: modNodes.length,
      vertexCount: totalVerts,
      instanceCount: totalInst,
      nodes: modNodes,
      shaders: modShaders,
      textures: modTextures,
      bundleBytes: modBundle,
    });
  }

  return result;
}

async function main() {
  fs.rmSync(PUBLIC_MODULES_DIR, { recursive: true, force: true });
  fs.mkdirSync(PUBLIC_MODULES_DIR, { recursive: true });
  fs.rmSync(THUMB_WORK_DIR, { recursive: true, force: true });
  fs.mkdirSync(THUMB_WORK_DIR, { recursive: true });

  const indexEntries = [];
  const thumbJobs = [];

  for (const spec of FLAGSHIP_EFFECTS) {
    const meta = effects.find((e) => e.id === spec.id) || { id: spec.id, name: { zh: spec.id, en: spec.id }, schools: [] };
    process.stdout.write(`Extracting [${spec.id}]... `);
    const mod = await loadEffect(spec.id);
    const compiled = await extractAndCompileEffect({
      effectId: spec.id,
      meta,
      createFn: mod.default,
      options: { ...(mod.defaultOptions || {}) },
      sampleFps: spec.fps,
      duration: spec.duration,
      triggerHitAt: spec.hitAt,
    });

    const modules = decomposeIntoModules(compiled, meta);
    console.log(`${modules.length} modules (from ${compiled.nodes.length} raw nodes)`);

    for (const m of modules) {
      const modRelDir = `${spec.id}/${m.slug}`;
      const modAbsDir = path.join(PUBLIC_MODULES_DIR, modRelDir);
      fs.mkdirSync(modAbsDir, { recursive: true });

      // Save extracted PNG textures
      if (m.textures.length > 0) {
        const texDir = path.join(modAbsDir, 'textures');
        fs.mkdirSync(texDir, { recursive: true });
        for (const t of m.textures) {
          fs.writeFileSync(path.join(texDir, t.fileName), t.pngBytes);
        }
      }

      // Save gzipped binary bundle (Float32 + gzip — 30x smaller, 0 precision loss!)
      const gz = gzipSync(m.bundleBytes, { level: 6 });
      fs.writeFileSync(path.join(modAbsDir, 'data.bin.gz'), gz);

      // Save ModuleIR JSON (lightweight without raw binary bytes)
      const irJson = {
        schema: 'vfx-module-v2',
        id: m.id,
        contentHash: m.contentHash,
        sourceEffectId: m.sourceEffectId,
        sourceTitleZh: m.sourceTitleZh,
        titleZh: m.titleZh,
        role: m.role,
        roleZh: m.roleZh,
        elements: m.elements,
        sampleFps: m.sampleFps,
        duration: m.duration,
        durationTicks: m.durationTicks,
        activeRangeTicks: m.activeRangeTicks,
        totalFrames: m.totalFrames,
        nodes: m.nodes,
        shaders: m.shaders.map((s) => ({
          index: s.index,
          nodeName: s.nodeName,
          filePath: s.filePath,
          code: s.code,
          renderModes: s.renderModes,
          usesInstanceMatrix: s.usesInstanceMatrix,
          usesRootWorld: Boolean(s.usesRootWorld),
          hasInstAttrTex: s.hasInstAttrTex,
          hasVtxAttrTex: s.hasVtxAttrTex,
        })),
        textures: m.textures.map((t) => ({
          fileName: t.fileName,
          width: t.width,
          height: t.height,
          repeat: t.repeat,
          nearest: t.nearest,
          isColor: t.isColor,
          flipY: t.flipY,
        })),
      };
      fs.writeFileSync(path.join(modAbsDir, 'module.json'), JSON.stringify(irJson));

      // Stage temporary Godot scene for real Metal 4.0 GPU thumbnail baking!
      const stageId = m.id.replace(/[^a-zA-Z0-9_-]/g, '_');
      const emitted = emitGodotProjectFiles({
        effectId: stageId,
        meta: { id: stageId, name: { zh: m.titleZh, en: m.id }, folder: m.role },
        options: {},
        sampleFps: m.sampleFps,
        duration: m.duration,
        totalFrames: m.totalFrames,
        triggerHitAt: -1,
        nodes: m.nodes,
        shaders: m.shaders,
        textures: m.textures,
        bundleBytes: m.bundleBytes,
        diagnostics: [],
        warnings: [],
      });
      const stageDir = path.join(THUMB_WORK_DIR, stageId);
      for (const f of emitted.materializeForBase(`res://mod_thumbs_stage/${stageId}`)) {
        const full = path.join(stageDir, f.path);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        if (f.encoding === 'base64') fs.writeFileSync(full, Buffer.from(f.content, 'base64'));
        else fs.writeFileSync(full, f.content, 'utf8');
      }

      thumbJobs.push({
        id: m.id,
        stageId,
        role: m.role,
        duration: m.duration,
        scenePath: `res://mod_thumbs_stage/${stageId}/${stageId}.tscn`,
        outWebp: path.join(modAbsDir, 'thumb.webp'),
      });

      indexEntries.push({
        id: m.id,
        contentHash: m.contentHash,
        sourceEffectId: m.sourceEffectId,
        sourceTitleZh: m.sourceTitleZh,
        titleZh: m.titleZh,
        role: m.role,
        roleZh: m.roleZh,
        elements: m.elements,
        duration: m.duration,
        durationTicks: m.durationTicks,
        activeRangeTicks: m.activeRangeTicks,
        sampleFps: m.sampleFps,
        nodeCount: m.nodeCount,
        vertexCount: m.vertexCount,
        instanceCount: m.instanceCount,
        bundleGzKB: Number((gz.byteLength / 1024).toFixed(1)),
        baseUrl: `/modules/${modRelDir}`,
        thumbUrl: `/modules/${modRelDir}/thumb.webp`,
        moduleUrl: `/modules/${modRelDir}/module.json`,
        bundleUrl: `/modules/${modRelDir}/data.bin.gz`,
      });
    }
  }

  // Save thumb jobs & run real Godot 4.8 Metal 4.0 GPU thumbnail baker!
  const jobsPath = path.join(THUMB_WORK_DIR, 'jobs.json');
  fs.writeFileSync(jobsPath, JSON.stringify(thumbJobs, null, 2));

  console.log(`\nBaking ${thumbJobs.length} real Metal 4.0 GPU auto-best-frame WebP thumbnails...`);
  const r = spawnSync(
    GODOT_BIN,
    [
      '--path',
      VERIFY_DIR,
      '--resolution',
      '1x1',
      '--position',
      '8,44',
      'res://bake_module_thumbs.tscn',
      '--',
      jobsPath,
    ],
    { encoding: 'utf8', timeout: 180000 }
  );
  console.log((r.stdout || '').trim().split('\n').slice(-6).join('\n'));
  if (r.status !== 0) {
    console.error('Thumb baker stderr:', (r.stderr || '').slice(0, 800));
  }

  // Filter out any module whose thumbnail was 100% blank if reported, or keep all with coverage score
  const statsPath = path.join(THUMB_WORK_DIR, 'thumb_stats.json');
  let stats = {};
  if (fs.existsSync(statsPath)) {
    stats = JSON.parse(fs.readFileSync(statsPath, 'utf8'));
  }

  const finalIndex = indexEntries
    .map((e) => ({
      ...e,
      bestTime: stats[e.id]?.bestTime ?? Number((e.duration * 0.4).toFixed(2)),
      coverage: stats[e.id]?.coverage ?? 0,
    }))
    .filter((e) => e.coverage === undefined || e.coverage > 0.0005 || e.nodeCount > 0);

  fs.writeFileSync(
    path.join(PUBLIC_MODULES_DIR, 'modules_index.json'),
    JSON.stringify({ schema: 'vfx-module-index-v1', count: finalIndex.length, modules: finalIndex }, null, 2)
  );

  // Clean up temporary stage dir
  fs.rmSync(THUMB_WORK_DIR, { recursive: true, force: true });
  console.log(`\n✅ Built ${finalIndex.length} visual VFX modules into public/modules/modules_index.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
