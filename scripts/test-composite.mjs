/**
 * End-to-end verification of:
 * 1. Multi-clip composite VFX compilation (with duplicate module + distinct tints & time windows)
 * 2. Real Godot 4.8 headless validation (0 shader/scene errors)
 * 3. Live Retina 1600x1000 Lossless WebP capture via Vite + live_godot_display.gd bridge
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { gunzipSync } from 'fflate';
import { compileCompositionToGodot } from '../src/compiler/compositionCompiler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const modulesDir = path.join(rootDir, 'public', 'modules');
const indexData = JSON.parse(fs.readFileSync(path.join(modulesDir, 'modules_index.json'), 'utf8'));
const byId = new Map(indexData.modules.map((m) => [m.id, m]));

function loadAssetFromDisk(modId) {
  const entry = byId.get(modId);
  if (!entry) throw new Error(`Missing module ${modId}`);
  const rel = entry.baseUrl.replace(/^\/modules\//, '');
  const dir = path.join(modulesDir, rel);
  const ir = JSON.parse(fs.readFileSync(path.join(dir, 'module.json'), 'utf8'));
  const bundleBytes = gunzipSync(new Uint8Array(fs.readFileSync(path.join(dir, 'data.bin.gz'))));
  const textureBytes = {};
  for (const t of ir.textures || []) {
    const tp = path.join(dir, 'textures', t.fileName);
    if (fs.existsSync(tp)) textureBytes[t.fileName] = new Uint8Array(fs.readFileSync(tp));
  }
  return { entry, ir, bundleBytes, textureBytes };
}

const mSigil = 'ice-shard.00_castFrostSigil';
const mVortex = 'fire-vortex.01_vortex_column';
const mSparks = 'fire-vortex.00_instanced_buffer_mesh_0';
const mSwords = 'precision-sword-rain.00_swordBlades3D';

const loadedAssetsMap = new Map([
  [mSigil, loadAssetFromDisk(mSigil)],
  [mVortex, loadAssetFromDisk(mVortex)],
  [mSparks, loadAssetFromDisk(mSparks)],
  [mSwords, loadAssetFromDisk(mSwords)],
]);

const recipe = {
  schema: 'vfx-composition-v1',
  id: 'e2e_frost_fire_mix',
  titleZh: '冰霜烈焰剑阵（E2E测试）',
  tickRate: 240,
  durationTicks: 720, // 3.0s
  loopMode: 'loop',
  tracks: [
    { id: 't1', name: '法阵', muted: false },
    { id: 't2', name: '火焰柱', muted: false },
    { id: 't3', name: '火星A', muted: false },
    { id: 't4', name: '火星B(副本异色)', muted: false },
    { id: 't5', name: '飞剑', muted: false },
  ],
  clips: [
    {
      id: 'clip_1',
      moduleId: mSigil,
      titleZh: '霜雪召唤法阵',
      trackId: 't1',
      startTick: 0,
      endTick: 720,
      inTick: 0,
      outTick: 600,
      speed: 1.0,
      loopMode: 'loop',
      offset: [0, 0.05, 0],
      rotation: [0, 0, 0],
      scale: [1.3, 1.3, 1.3],
      tint: '#67e8f9',
      opacity: 1.0,
      emission: 1.2,
      renderOrder: 0,
      enabled: true,
    },
    {
      id: 'clip_2',
      moduleId: mVortex,
      titleZh: '螺旋火焰风柱',
      trackId: 't2',
      startTick: 24, // 0.1s
      endTick: 720,
      inTick: 0,
      outTick: 600,
      speed: 1.0,
      loopMode: 'loop',
      offset: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [0.9, 0.9, 0.9],
      tint: '#ff8a3d',
      opacity: 1.0,
      emission: 1.1,
      renderOrder: 2,
      enabled: true,
    },
    {
      id: 'clip_3',
      moduleId: mSparks,
      titleZh: '旋卷火星粒子群A',
      trackId: 't3',
      startTick: 0,
      endTick: 720,
      inTick: 0,
      outTick: 600,
      speed: 1.0,
      loopMode: 'loop',
      offset: [-1.1, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      tint: '#fbbf24',
      opacity: 1.0,
      emission: 1.3,
      renderOrder: 4,
      enabled: true,
    },
    {
      id: 'clip_4',
      moduleId: mSparks, // SAME MODULE REUSED -> must deduplicate binary/shader AND render independent cyan tint!
      titleZh: '旋卷火星粒子群B',
      trackId: 't4',
      startTick: 48, // 0.2s
      endTick: 720,
      inTick: 0,
      outTick: 600,
      speed: 1.2,
      loopMode: 'loop',
      offset: [1.1, 0, 0],
      rotation: [0, 45, 0],
      scale: [1, 1, 1],
      tint: '#38bdf8',
      opacity: 1.0,
      emission: 1.4,
      renderOrder: 6,
      enabled: true,
    },
    {
      id: 'clip_5',
      moduleId: mSwords,
      titleZh: '齐射飞剑群',
      trackId: 't5',
      startTick: 0,
      endTick: 720,
      inTick: 0,
      outTick: 600,
      speed: 1.0,
      loopMode: 'loop',
      offset: [0, 0.2, 0],
      rotation: [0, 0, 0],
      scale: [0.85, 0.85, 0.85],
      tint: '#c084fc',
      opacity: 1.0,
      emission: 1.1,
      renderOrder: 8,
      enabled: true,
    },
  ],
};

console.log('1) Compiling 5-clip composite VFX (with reused module + dedup)...');
const { compiled, emitted } = await compileCompositionToGodot(recipe, loadedAssetsMap);
console.log(compiled.diagnostics.join('\n'));
if (compiled.shaders.length !== 4) {
  throw new Error(`Expected 4 deduplicated shaders for 5 clips (2 share mSparks), got ${compiled.shaders.length}`);
}

// 2) Write to godot_verify/compiled/e2e_frost_fire_mix and run real Godot 4.8 headless check
const outDir = path.join(rootDir, 'godot_verify', 'compiled', emitted.safeId);
fs.rmSync(outDir, { recursive: true, force: true });
const materialized = emitted.materializeForBase(`res://compiled/${emitted.safeId}`);
for (const file of materialized) {
  const full = path.join(outDir, file.path);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, file.encoding === 'base64' ? Buffer.from(file.content, 'base64') : file.content);
}

console.log('2) Running Godot 4.8 headless verification...');
const godotBin =
  process.env.GODOT_BIN ||
  (process.platform === 'darwin' ? '/Applications/Godot.app/Contents/MacOS/Godot' : 'godot');
const out = execFileSync(
  godotBin,
  ['--headless', '--path', path.join(rootDir, 'godot_verify'), '--script', 'res://verify_runner.gd', '--', emitted.safeId],
  { encoding: 'utf8', timeout: 30000 }
);
console.log(out.trim());
if (!out.includes('VERIFY_OK')) {
  throw new Error('Godot headless verification did not report VERIFY_OK');
}

// 3) Test Live Retina 1600x1000 Lossless WebP frame via Vite bridge!
console.log('3) Testing Retina 1600x1000 Lossless WebP live display capture via http://127.0.0.1:5178 ...');
const stageResp = await fetch('http://127.0.0.1:5178/api/godot-stage', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ effectId: emitted.safeId, files: materialized }),
});
const stageJson = await stageResp.json();
if (!stageJson.ok) throw new Error(`Stage failed: ${JSON.stringify(stageJson)}`);

const frameResp = await fetch('http://127.0.0.1:5178/api/godot-frame', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    effectId: emitted.safeId,
    time: 0.75,
    tick: 180,
    width: 1600,
    height: 1000,
    codec: 'webp_lossless',
    frameId: 1,
    revision: 1,
    camPos: [3.4, 2.6, 5.6],
    camTarget: [0, 0.7, 0],
    fov: 45,
    bloom: true,
    grid: true,
    reload: true,
  }),
});
if (frameResp.status !== 200) {
  throw new Error(`Frame failed: HTTP ${frameResp.status} ${await frameResp.text()}`);
}
const headers = {
  contentType: frameResp.headers.get('content-type'),
  driver: frameResp.headers.get('x-godot-driver'),
  method: frameResp.headers.get('x-godot-method'),
  adapter: frameResp.headers.get('x-godot-adapter'),
  width: frameResp.headers.get('x-godot-width'),
  height: frameResp.headers.get('x-godot-height'),
  codec: frameResp.headers.get('x-godot-codec'),
};
console.log('Live Frame Headers:', JSON.stringify(headers));
const imgBuf = Buffer.from(await frameResp.arrayBuffer());
const outImg = path.join(rootDir, 'godot_verify', 'composite_verify.webp');
fs.mkdirSync(path.dirname(outImg), { recursive: true });
fs.writeFileSync(outImg, imgBuf);
console.log(`Saved Retina Lossless WebP (${imgBuf.length} bytes) -> ${outImg}`);
console.log('ALL E2E CHECKS PASSED!');
