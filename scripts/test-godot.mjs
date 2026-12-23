#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { allEffects as effects, loadEffectModule as loadEffect } from '../src/catalog.js';
import { extractAndCompileEffect } from '../src/compiler/sceneExtractor.js';
import { emitGodotProjectFiles } from '../src/compiler/godotEmitter.js';

// Minimal Canvas2D polyfill for Node.js headless tests of CanvasTexture-based VFX (e.g. Vision PCG)
if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    createElement(tag) {
      if (tag !== 'canvas') return {};
      const c = { width: 256, height: 256, data: null };
      const noopGrad = () => ({ addColorStop() {} });
      c.getContext = () => ({
        createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: (img) => { c.data = img.data; },
        getImageData: (x, y, w, h) => ({ data: c.data || new Uint8ClampedArray(w * h * 4) }),
        createRadialGradient: noopGrad,
        createLinearGradient: noopGrad,
        fillRect() {}, clearRect() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
        beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, ellipse() {},
        quadraticCurveTo() {}, bezierCurveTo() {}, fill() {}, stroke() {}, drawImage() {},
      });
      return c;
    },
  };
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const VERIFY_DIR = path.join(ROOT, 'godot_verify');
const GODOT_BIN =
  process.env.GODOT_BIN ||
  (process.platform === 'darwin' ? '/Applications/Godot.app/Contents/MacOS/Godot' : 'godot');

const DEFAULT_IDS = [
  'flame-magic-bolt',
  'fireball',
  'dark-annihilation-beam',
  'watercolor-rose',
  'stellar-explosion',
];
const DEFAULT_EXPORT_DIR = process.env.VFX_EXPORT_DIR || path.join(ROOT, 'exports');

function parseArgs(argv) {
  const opts = {
    all: false,
    visionPcg: false,
    open: false,
    exportDir: null,
    resPrefix: 'res://vfx',
    fps: 30,
    duration: 2.0,
    hitAt: -1,
    ids: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--all') opts.all = true;
    else if (a === '--vision-pcg') opts.visionPcg = true;
    else if (a === '--open') opts.open = true;
    else if (a === '--export') opts.exportDir = DEFAULT_EXPORT_DIR;
    else if (a === '--export-dir' && argv[i + 1]) opts.exportDir = path.resolve(argv[++i]);
    else if (a === '--res-prefix' && argv[i + 1]) opts.resPrefix = argv[++i].replace(/\/+$/, '');
    else if (a === '--fps' && argv[i + 1]) opts.fps = parseInt(argv[++i], 10) || 30;
    else if (a === '--duration' && argv[i + 1]) opts.duration = parseFloat(argv[++i]) || 2.0;
    else if (a === '--hit' && argv[i + 1]) opts.hitAt = parseFloat(argv[++i]);
    else if (a === '--help' || a === '-h') {
      console.log(`Usage:
  node scripts/test-godot.mjs [effect_id ...] [options]

Options:
  --all                Test all effects (00GameDevs + Vision PCG)
  --vision-pcg         Test all 42 Vision PCG exported effects
  --open               Launch Godot preview window on the first tested effect
  --export             Export verified effects to VFX_EXPORT_DIR (default: ./exports)
  --export-dir <dir>   Export verified effects to a custom directory
  --res-prefix <res>   Godot res:// prefix for exported files (default: res://vfx)
  --fps <n>            Sampling FPS (default: 30)
  --duration <sec>     Bake duration in seconds (default: 2.0)
  --hit <sec>          Trigger fx.hit() at <sec> during baking (default: -1 disabled)

Examples:
  npm test
  npm test -- fireball vpcg-fire-missile
  npm test -- --vision-pcg --fps 15 --duration 1.0
  npm test -- --open flame-magic-bolt
  npm test -- --export-dir ../my-godot-game/vfx fireball
  npm test -- --all --fps 15 --duration 1.0`);
      process.exit(0);
    } else if (!a.startsWith('-')) {
      opts.ids.push(a);
    }
  }
  if (opts.all) {
    opts.ids = effects.map((e) => e.id);
  } else if (opts.visionPcg) {
    opts.ids = effects.filter((e) => e.source === 'vision-pcg').map((e) => e.id);
  } else if (opts.ids.length === 0) {
    opts.ids = DEFAULT_IDS;
  }
  return opts;
}

function ensureVerifyProject() {
  fs.mkdirSync(VERIFY_DIR, { recursive: true });
  const projPath = path.join(VERIFY_DIR, 'project.godot');
  if (!fs.existsSync(projPath)) {
    fs.writeFileSync(
      projPath,
      `config_version=5\n\n[application]\nconfig/name="VFXCompilerVerify"\nconfig/features=PackedStringArray("4.8")\n`,
      'utf8'
    );
  }
  fs.writeFileSync(
    path.join(VERIFY_DIR, 'verify_runner.gd'),
    `extends SceneTree

func _init():
\tvar args := OS.get_cmdline_user_args()
\tif args.size() < 1:
\t\tprinterr("VERIFY_FAIL: missing effect id")
\t\tquit(2)
\t\treturn
\tvar effect_id: String = args[0]
\tvar base_dir := "res://compiled/" + effect_id
\tvar shader_dir := DirAccess.open(base_dir + "/shaders")
\tvar shader_count := 0
\tvar shader_errors := 0
\tif shader_dir:
\t\tshader_dir.list_dir_begin()
\t\tvar fname := shader_dir.get_next()
\t\twhile fname != "":
\t\t\tif fname.ends_with(".gdshader"):
\t\t\t\tvar sh = load(base_dir + "/shaders/" + fname)
\t\t\t\tif sh == null or not (sh is Shader):
\t\t\t\t\tprinterr("SHADER_LOAD_FAIL: " + fname)
\t\t\t\t\tshader_errors += 1
\t\t\t\telse:
\t\t\t\t\tvar _u: Array = (sh as Shader).get_shader_uniform_list()
\t\t\t\t\tshader_count += 1
\t\t\tfname = shader_dir.get_next()
\t\tshader_dir.list_dir_end()
\tvar scene_path := base_dir + "/" + effect_id + ".tscn"
\tvar packed = load(scene_path)
\tif packed == null or not (packed is PackedScene):
\t\tprinterr("SCENE_LOAD_FAIL: " + scene_path)
\t\tquit(3)
\t\treturn
\tvar inst: Node = (packed as PackedScene).instantiate()
\tif inst == null:
\t\tprinterr("SCENE_INSTANTIATE_FAIL")
\t\tquit(4)
\t\treturn
\troot.add_child(inst)
\tif inst.has_method("_load_and_build") and not bool(inst.get("_initialized")):
\t\tinst.call("_load_and_build")
\tif inst.has_method("seek"):
\t\tinst.call("seek", 0.0)
\t\tinst.call("seek", 0.5)
\tvar mesh_nodes := 0
\tvar multi_nodes := 0
\tfor child in inst.find_children("*", "", true, false):
\t\tif child is MeshInstance3D and (child as MeshInstance3D).mesh != null:
\t\t\tmesh_nodes += 1
\t\telif child is MultiMeshInstance3D and (child as MultiMeshInstance3D).multimesh != null:
\t\t\tmulti_nodes += 1
\tprint("GODOT_VERIFY_OK effect=%s shaders=%d shader_errors=%d meshes=%d multimeshes=%d" % [effect_id, shader_count, shader_errors, mesh_nodes, multi_nodes])
\tquit(0 if shader_errors == 0 else 5)
`,
    'utf8'
  );
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  ensureVerifyProject();

  if ((path.isAbsolute(GODOT_BIN) || GODOT_BIN.includes(path.sep)) && !fs.existsSync(GODOT_BIN)) {
    console.error(`Godot binary not found at: ${GODOT_BIN} (set GODOT_BIN env var to configure)`);
    process.exit(1);
  }

  let passed = 0;
  let failed = 0;
  let totalShaders = 0;
  const failures = [];
  let firstSafeId = null;

  console.log(`Testing ${opts.ids.length} effect(s) with Godot (${GODOT_BIN}) @ ${opts.fps}fps / ${opts.duration}s...\n`);

  for (let i = 0; i < opts.ids.length; i++) {
    const id = opts.ids[i];
    const meta = effects.find((e) => e.id === id) || { id };
    const prefix = `[${String(i + 1).padStart(String(opts.ids.length).length)}/${opts.ids.length}] ${id}`;

    try {
      const mod = await loadEffect(id);
      const compiled = await extractAndCompileEffect({
        effectId: id,
        meta,
        createFn: mod.default,
        options: { ...(mod.defaultOptions || {}) },
        sampleFps: opts.fps,
        duration: opts.duration,
        triggerHitAt: opts.hitAt,
      });

      const emitted = emitGodotProjectFiles(compiled);
      if (!firstSafeId) firstSafeId = emitted.safeId;

      const outDir = path.join(VERIFY_DIR, 'compiled', emitted.safeId);
      fs.rmSync(outDir, { recursive: true, force: true });
      for (const f of emitted.materializeForBase(`res://compiled/${emitted.safeId}`)) {
        const full = path.join(outDir, f.path);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        if (f.encoding === 'base64') fs.writeFileSync(full, Buffer.from(f.content, 'base64'));
        else fs.writeFileSync(full, f.content, 'utf8');
      }

      const r = spawnSync(
        GODOT_BIN,
        ['--headless', '--path', VERIFY_DIR, '-s', 'res://verify_runner.gd', '--', emitted.safeId],
        { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, timeout: 30000 }
      );

      const combined = `${r.stdout || ''}\n${r.stderr || ''}`;
      const errLines = combined
        .split('\n')
        .filter((l) => /SHADER ERROR:|SCRIPT ERROR:|ERROR:|Parse Error:|SCENE_LOAD_FAIL|SHADER_LOAD_FAIL/.test(l));
      const okLine = combined.split('\n').find((l) => l.includes('GODOT_VERIFY_OK')) || '';
      totalShaders += compiled.shaders.length;

      if (r.status === 0 && okLine && errLines.length === 0) {
        passed++;
        if (opts.exportDir) {
          const projOut = path.join(opts.exportDir, emitted.safeId);
          fs.rmSync(projOut, { recursive: true, force: true });
          for (const f of emitted.materializeForBase(`${opts.resPrefix}/${emitted.safeId}`)) {
            const full = path.join(projOut, f.path);
            fs.mkdirSync(path.dirname(full), { recursive: true });
            if (f.encoding === 'base64') fs.writeFileSync(full, Buffer.from(f.content, 'base64'));
            else fs.writeFileSync(full, f.content, 'utf8');
          }
        }
        console.log(`✅ ${prefix} (${compiled.compileMs}ms) -> ${okLine.replace('GODOT_VERIFY_OK ', '')}${opts.exportDir ? ' [EXPORTED]' : ''}`);
      } else {
        failed++;
        console.log(`❌ ${prefix} -> ${errLines[0] || `exit=${r.status}`}`);
        failures.push({ id, errors: errLines.slice(0, 6) });
      }
    } catch (err) {
      failed++;
      console.log(`❌ ${prefix} -> JS error: ${err.message}`);
      failures.push({ id, errors: [err.message] });
    }
  }

  console.log(`\n========================================`);
  console.log(`PASS: ${passed}/${opts.ids.length} | FAIL: ${failed} | Shaders verified: ${totalShaders}`);
  if (failures.length) {
    console.log('\nFailures detail:');
    for (const f of failures) {
      console.log(`  - ${f.id}:`);
      for (const e of f.errors) console.log(`      ${e}`);
    }
  }

  if (opts.open && firstSafeId) {
    const previewScene = `res://compiled/${firstSafeId}/preview_scene.tscn`;
    console.log(`\nLaunching Godot 4.8 preview window for ${previewScene}...`);
    const child = spawn(GODOT_BIN, ['--path', VERIFY_DIR, previewScene], {
      detached: true,
      stdio: 'ignore',
    });
    child.unref();
  }

  process.exit(failed === 0 ? 0 : 1);
}

main();
