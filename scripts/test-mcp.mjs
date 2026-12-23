#!/usr/bin/env node
/**
 * End-to-end verification of the Godot VFX Remix MCP Server over real stdio JSON-RPC 2.0.
 * Verifies:
 *  1. initialize + tools/list (10 tools) + resources/list (4) + prompts/list (1)
 *  2. get_workbench_status, search_vfx_library, search_atom_modules, decompose_effect_to_atoms
 *  3. save_skill_recipe (multi-track: Decal + Orbit Pivot + Core + World Trail + Particle Emitter + HDR Palette)
 *  4. list_saved_skills, get_skill_recipe, mutate_skill_recipe
 *  5. verify_and_preview_skill (real Godot 4 headless verify + preview image block when Godot is installed)
 *  6. export_godot_vfx (.tscn + .gdshader + optional .zip)
 *  7. Cleans up temporary test artifacts cleanly.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const TMP_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'godot-vfx-mcp-test-'));
const TMP_SAVED = path.join(TMP_ROOT, 'saved');
const TMP_EXPORT = path.join(TMP_ROOT, 'exports');

const child = spawn(process.execPath, [path.join(ROOT, 'mcp', 'server.mjs')], {
  cwd: ROOT,
  env: {
    ...process.env,
    VFX_SAVED_DIR: TMP_SAVED,
    VFX_EXPORT_DIR: TMP_EXPORT,
    VFX_RES_PREFIX: 'res://vfx',
  },
  stdio: ['pipe', 'pipe', 'pipe'],
});

const stderrLines = [];
child.stderr.on('data', (chunk) => stderrLines.push(chunk.toString('utf8')));

let nextId = 1;
const pending = new Map();
const rl = readline.createInterface({ input: child.stdout });
rl.on('line', (line) => {
  if (!line.trim()) return;
  let msg;
  try {
    msg = JSON.parse(line);
  } catch (err) {
    throw new Error(`Non-JSON line leaked to stdout: ${line}`);
  }
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(`RPC error ${msg.error.code}: ${msg.error.message}`));
    else resolve(msg.result);
  }
});

function rpc(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`RPC timeout on ${method}`));
    }, 60000);
    pending.set(id, {
      resolve: (v) => { clearTimeout(timer); resolve(v); },
      reject: (e) => { clearTimeout(timer); reject(e); },
    });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
}

async function callTool(name, args = {}) {
  const res = await rpc('tools/call', { name, arguments: args });
  if (res.isError) {
    throw new Error(`Tool ${name} returned isError: ${res.content?.map((c) => c.text).join('\n')}`);
  }
  const textBlock = res.content.find((c) => c.type === 'text');
  const data = textBlock ? JSON.parse(textBlock.text) : null;
  const images = res.content.filter((c) => c.type === 'image');
  return { data, images, raw: res };
}

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

try {
  // 1. Handshake & capability discovery
  const init = await rpc('initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'test-mcp', version: '1.0.0' },
  });
  assert(init.serverInfo?.name === 'godot-vfx-remix', 'serverInfo name mismatch');
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

  const { tools } = await rpc('tools/list');
  const { resources } = await rpc('resources/list');
  const { prompts } = await rpc('prompts/list');
  assert(tools.length === 10, `expected 10 tools, got ${tools.length}`);
  assert(resources.length === 4, `expected 4 resources, got ${resources.length}`);
  assert(prompts.length === 1, `expected 1 prompt, got ${prompts.length}`);

  const guide = await rpc('resources/read', { uri: 'vfx://recipe-guide' });
  assert(guide.contents?.[0]?.text?.includes('vfx-composition-v1'), 'recipe guide missing');

  // 2. Status & Library search
  const { data: status } = await callTool('get_workbench_status');
  assert(status.counts.totalEffects === 142, `expected 142 effects, got ${status.counts.totalEffects}`);
  assert(status.counts.prebuiltAtomModules >= 100, `expected >=100 atoms, got ${status.counts.prebuiltAtomModules}`);

  const { data: vpcgSearch } = await callTool('search_vfx_library', { source: 'vision-pcg', query: 'fire' });
  assert(vpcgSearch.count > 0, 'expected Vision PCG fire effects');

  const { data: decalAtoms } = await callTool('search_atom_modules', { slot: 'decal' });
  assert(decalAtoms.count > 0, 'expected decal atoms');

  // 3. On-the-fly decomposition of a Vision PCG effect
  const { data: decomposed } = await callTool('decompose_effect_to_atoms', {
    effectId: 'vpcg-fire-missile',
    duration: 2.0,
  });
  assert(decomposed.atomCount > 0, 'expected decomposed atoms from vpcg-fire-missile');

  // 4. Compose a rich multi-track skill (Decal + Orbit Pivot + Core + World Trail + Custom Emitter)
  const { data: saved } = await callTool('save_skill_recipe', {
    recipe: {
      id: 'mcp_test_void_orbit',
      titleZh: '虚空霜焰环绕（MCP测试）',
      durationTicks: 720,
      clips: [
        {
          id: 'c_sigil',
          kind: 'module',
          moduleId: 'ice-shard.00_castFrostSigil',
          startTick: 0,
          endTick: 720,
          offset: [0, 0.05, 0],
          scale: [1.25, 1.25, 1.25],
          palette: { enabled: true, edge: '#24094a', mid: '#9333ea', core: '#f3d1ff', strength: 0.9, exposure: 1.1 },
        },
        {
          id: 'c_pivot',
          kind: 'pivot',
          titleZh: '三核公转枢纽',
          startTick: 0,
          endTick: 720,
          motion: { mode: 'orbit', cloneCount: 3, radius: 2.0, orbitSpeed: 180, faceTangent: true },
        },
        {
          id: 'c_core',
          kind: 'module',
          parentId: 'c_pivot',
          moduleId: decomposed.atoms[0].id,
          sourceEffectId: 'vpcg-fire-missile',
          runtimeSource: decomposed.runtimeSource,
          startTick: 0,
          endTick: 720,
          scale: [0.65, 0.65, 0.65],
          palette: { enabled: true, edge: '#0a2e7a', mid: '#18b8ff', core: '#e6fbff', strength: 0.85, exposure: 1.15 },
        },
        {
          id: 'c_trail',
          kind: 'trail',
          parentId: 'c_pivot',
          startTick: 0,
          endTick: 720,
          trail: { materialPreset: 'void', lifetimeSec: 0.42, widthStart: 0.36, widthEnd: 0.02 },
        },
        {
          id: 'c_sparks',
          kind: 'emitter',
          parentId: 'c_pivot',
          startTick: 0,
          endTick: 720,
          emitter: { space: 'world', shape: 'point', renderKind: 'spark', rate: 60, lifetime: 0.55, colorStart: '#e6fbff', colorEnd: '#9333ea' },
        },
      ],
    },
  });
  assert(saved.ok && saved.id === 'mcp_test_void_orbit', 'save_skill_recipe failed');
  assert(saved.instanceCount === 13, `expected 1 + 3*(pivot+core+trail+emitter) = 13 instances, got ${saved.instanceCount}`);

  // 5. Read back & Mutate
  const { data: listed } = await callTool('list_saved_skills');
  assert(listed.items.some((i) => i.id === 'mcp_test_void_orbit'), 'saved skill missing from list');

  const { data: readBack } = await callTool('get_skill_recipe', { skillId: 'mcp_test_void_orbit' });
  assert(readBack.recipe.clips.length === 5, 'readBack clips count mismatch');

  const { data: mutated } = await callTool('mutate_skill_recipe', {
    skillId: 'mcp_test_void_orbit',
    seed: 777,
    intensity: 0.65,
    lockedSlots: ['decal'],
    saveAsId: 'mcp_test_void_orbit_m777',
  });
  assert(mutated.ok && mutated.changedCount > 0, 'mutate_skill_recipe produced no change');

  // 6. Verify + Preview in Godot 4
  const { data: preview, images } = await callTool('verify_and_preview_skill', {
    skillId: 'mcp_test_void_orbit',
    captureFractions: [0.35],
    width: 640,
    height: 400,
  });
  assert(preview.ok && preview.shaderCount >= 3, `verify_and_preview_skill failed: ${JSON.stringify(preview)}`);
  if (status.godotAvailable) {
    assert(preview.verify?.passed === true, `Godot verify failed: ${JSON.stringify(preview.verify)}`);
    assert(images.length === 1 && images[0].data.length > 1000, 'Expected 1 rendered Godot preview image block');
  }

  // 7. Export to Godot 4 directory + ZIP
  const { data: exported } = await callTool('export_godot_vfx', {
    skillId: 'mcp_test_void_orbit',
    createZip: true,
  });
  assert(exported.ok && fs.existsSync(path.join(exported.exportDir, 'mcp_test_void_orbit.tscn')), 'Exported .tscn missing');
  assert(exported.zipPath && fs.existsSync(exported.zipPath), 'Exported .zip missing');

  console.log(
    `✅ MCP E2E PASSED: ${tools.length} tools, ${resources.length} resources, ${status.counts.totalEffects} effects, ${status.counts.prebuiltAtomModules} atoms, ` +
    `runtime Vision PCG decompose (${decomposed.atomCount} atoms), compose+mutate, ` +
    `${status.godotAvailable ? `Godot verify OK + ${images.length} preview image (${preview.previews[0]?.bytes}B)` : 'pure-JS compile OK'}, ` +
    `export (${exported.fileCount} files + ZIP).`
  );
} finally {
  child.kill('SIGTERM');
  fs.rmSync(TMP_ROOT, { recursive: true, force: true });
  fs.rmSync(path.join(ROOT, 'godot_verify', 'compiled', 'mcp_test_void_orbit'), { recursive: true, force: true });
  const prevDir = path.join(ROOT, 'mcp', '.previews');
  if (fs.existsSync(prevDir)) {
    for (const f of fs.readdirSync(prevDir)) {
      if (f.startsWith('mcp_test_')) fs.rmSync(path.join(prevDir, f), { force: true });
    }
  }
}
