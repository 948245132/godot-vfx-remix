# AGENTS.md — AI Coding Assistant Guide for `godot-vfx-remix`

This document is written for AI coding agents (Antigravity, Claude Code, Codex, Cursor, Windsurf, Copilot, etc.) helping a user set up, configure, extend, or debug **Godot VFX Remix**.

---

## 1. What This Project Is

**Godot VFX Remix** is a standalone Vite + Three.js web workbench that:
1. Previews **142 built-in 3D VFX** (`100` from `vendor/00GameDevs-VFX-Library` + `42` from `vendor/vision-pcg-vfx`).
2. Decomposes VFX into reusable particle/shader layers (**119 prebuilt modules** under `public/modules/` + runtime decomposition), letting users remix them on a **240Hz multi-track timeline** with:
   - **7-Slot Atom Workshop** (`Core / Aura / Trail / Particles / Secondary / Impact / Decal`) with typed material compatibility contracts and seeded bounded mutation (`src/composer/atomWorkshop.js`).
   - **Zero-script visual motion & clones** (`orbit / helix / linear` pivots in `src/composer/motionEvaluator.js`).
   - **World-space trails** (`src/composer/trailSimulator.js`, `src/composer/trailMaterials.js`).
   - **World/local custom particle emitters** (`src/composer/particleSimulator.js`, `src/composer/emitterMaterials.js`).
3. Compiles either a single VFX or a multi-track remixed composition directly in the browser into native **Godot 4** assets (`.tscn`, `.gdshader`, `vfx_driver.gd`, `data/vfx_manifest.json`, `data/vfx_bundle.bin`, extracted PNG textures, and `preview_scene.tscn`), packaged as a one-click ZIP download or exported to a local Godot project directory.
4. Optionally connects via a local Vite bridge (`vite.config.js` + `godot_verify/live_godot_display.gd`) to a real local **Godot 4** process for **zero-encode lossless RGBA binary WebSocket split-screen live rendering**, shader hot-reload, and headless verification.

---

## 2. First-Time Setup & Environment Detection Checklist (For AI Assistants)

When a user clones this repository and asks you to set it up or run it, follow this exact checklist:

### Step A — Install Node Dependencies
1. Verify `node -v` is `>= 18` (Node 20/22 recommended).
2. Run `npm install` (or `npm ci`).

### Step B — Detect Local Godot 4 Binary (Optional but Recommended)
Check if Godot 4 is installed on the user's machine:
- **macOS**: `/Applications/Godot.app/Contents/MacOS/Godot` (default fallback on `darwin`)
- **Linux**: `which godot` or `which godot4`
- **Windows**: `where godot` or user's downloaded `Godot_v4.x_win64.exe`

**Guide the user clearly based on what you find:**
- **If Godot 4 is NOT installed**:
  - Reassure the user that **pure browser mode works out of the box** (`npm run dev` → `http://localhost:5178`): all 142 VFX previews, particle decomposition, 7-slot Atom Workshop, custom emitters/trails, in-browser GLSL→GDShader compilation, and **📦 Download Godot 4 ZIP** work with zero Godot installation.
  - Explain that only **right-pane live Godot 4 split-screen rendering**, **headless verification (`npm test`)**, and **thumbnail baking (`npm run build:modules`)** require Godot 4, and show them how to set `GODOT_BIN` once installed.
- **If Godot 4 IS installed at a custom path**:
  - Start the dev server with `GODOT_BIN="/path/to/godot" npm run dev` (or on Windows PowerShell: `$env:GODOT_BIN="C:\path\to\Godot.exe"; npm run dev`).
  - Confirm the bridge detected Godot by checking `GET http://127.0.0.1:5178/api/bridge-info` → expect `"godotAvailable": true`.

### Step C — Configure Direct Export to the User's Godot Project (Optional)
Ask the user whether they want the UI's **"导出到本地目录"** button (or CLI `npm test -- --export`) to write directly into their own Godot 4 game project:
- Set `VFX_EXPORT_DIR=/path/to/user-godot-project/vfx` when starting `npm run dev`.
- Remind the user to make sure the UI's **`Godot 资源目录 (res://)`** field (default `res://vfx/<effect_id>`) matches the relative path inside their Godot project so `ExtResource` paths in `.tscn` resolve cleanly.

### Step D — Environment Variables Reference

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `GODOT_BIN` | macOS: `/Applications/Godot.app/Contents/MacOS/Godot`<br>Linux/Win: `godot` | Path to local Godot 4 executable |
| `VFX_EXPORT_DIR` | `./exports` | Target folder for `/api/export-local`, CLI `--export`, and MCP `export_godot_vfx` |
| `VFX_RES_PREFIX` | `res://vfx` | Default Godot `res://` prefix used by MCP `export_godot_vfx` |
| `VFX_SAVED_DIR` | `./saved_compositions` | Shared skill library directory synced between MCP and the Web UI ("我的技能") |
| `LIVE_GODOT_PORT` | `5179` | Local TCP port used by `godot_verify/live_godot_display.gd` |
| `VITE_BASE_PATH` | `/` | Subpath prefix for static hosting (e.g. `/godot-vfx-remix/` for GitHub Pages) |

### Step E — Connect the Built-In MCP Server (AI VFX Remix Workflow)
This repository ships a zero-dependency stdio MCP server at `mcp/server.mjs` (`npm run mcp`):
- **Tools (10)**: `get_workbench_status`, `search_vfx_library`, `search_atom_modules`, `decompose_effect_to_atoms`, `list_saved_skills`, `get_skill_recipe`, `save_skill_recipe`, `mutate_skill_recipe`, `verify_and_preview_skill` (returns native MCP image blocks from local Godot 4 when available), `export_godot_vfx`.
- **Resources (4)**: `vfx://status`, `vfx://catalog`, `vfx://atoms`, `vfx://recipe-guide`.
- **Prompt (1)**: `design-godot-vfx`.
- Skills saved via `save_skill_recipe` write atomically to `saved_compositions/<id>.json` and appear immediately in the Web Workbench's **"我的技能"** tab for human fine-tuning.

---

## 3. Architecture & Key Files

- `vite.config.js`: Vite config + local bridge middleware:
  - `GET /api/bridge-info` — reports `{ bridge, godotAvailable, godotBin, exportDir }`.
  - `WS /ws/godot-live` — binary WebSocket streaming zero-encode lossless `raw_rgba` frames from `godot_verify/live_godot_display.gd` (with HTTP `/api/godot-frame` fallback).
  - `POST /api/godot-stage`, `POST /api/godot-patch-file`, `POST /api/verify-godot`, `POST /api/export-local`, `/api/compositions/*`.
- `godot_verify/live_godot_display.gd`: Off-screen Godot 4 SubViewport daemon (on-demand `UPDATE_ONCE`, adaptive `240 FPS` active / `30 FPS` idle, `raw_rgba` / `webp_lossless` / `jpeg93`, ACES + Bloom + 4x MSAA).
- `src/catalog.js`: Unified catalog merging `00GameDevs-VFX-Library` (100) + `vision-pcg-vfx` (42).
- `src/compiler/`:
  - `sceneExtractor.js` — runs a Three.js VFX and bakes geometry, MultiMesh instances, textures, transforms, and uniform tracks.
  - `glslToGdshader.js` — transpiles Three.js GLSL vertex/fragment shaders into Godot 4 spatial `.gdshader`.
  - `godotEmitter.js` & `compositionCompiler.js` — emits `.tscn`, `vfx_driver.gd`, `vfx_manifest.json`, `vfx_bundle.bin`, and PNG textures.
  - `zipBuilder.js` — pure browser ZIP packaging via `fflate`.
- `src/composer/`:
  - `atomWorkshop.js` — 7-slot atom classifier, typed material contracts, and deterministic seeded mutation.
  - `particleSimulator.js` & `emitterMaterials.js` — custom world/local particle emitter runtime + Godot export.
  - `trailSimulator.js` & `trailMaterials.js` — procedural world-space ribbon trails.
  - `motionEvaluator.js`, `instancePlayback.js`, `timelineView.js`, `clipInspector.js`, `compositionStore.js`, `skillLibrary.js` (auto-falls back to `localStorage` in static web mode).
- `mcp/`:
  - `server.mjs` — Executable stdio MCP server exposing 10 VFX remix tools, 4 resources, and 1 guided prompt.
  - `engine.mjs` — Pure-Node VFX library search, runtime decomposition, recipe validation, 7-slot mutation, Godot 4 headless verify + studio preview capture, and export.
  - `protocol.mjs` — Zero-dependency NDJSON MCP JSON-RPC 2.0 transport with stdout guard.
- `src/main.js`: Main UI controller; detects static web mode (`!import.meta.env.DEV`) vs local bridge via `/api/bridge-info` so static builds (GitHub Pages) never emit failed `/api/*` or `/ws/*` calls.

---

## 4. Verification Commands

Run these before committing or after modifying compiler/composer code:

```bash
# 1. Static production build (GitHub Pages compatible)
VITE_BASE_PATH=/godot-vfx-remix/ npm run build

# 2. Pure Node.js composer unit tests (no Godot required)
npm run test:composer

# 3. End-to-end MCP stdio server test (10 tools, Godot verify + preview when Godot is installed, export + ZIP)
npm run test:mcp

# 3. Full Three.js ↔ Godot 4 parity tests (motion, trails, emitters, 7-slot Atom Workshop; requires Godot 4)
npm run test:motion

# 4. Headless Godot 4 shader/scene verification (requires Godot 4)
npm test
npm test -- fireball vpcg-fire-missile --fps 15 --duration 1.0
npm test -- --vision-pcg --fps 15 --duration 1.0
```

---

## 5. Rules & License Boundaries for Contributors and AI Agents

1. **Never hardcode local paths**: Do not commit personal machine paths (`/Users/...`, `/Volumes/...`, `C:\Users\...`) into source files or scripts; always use environment variables (`GODOT_BIN`, `VFX_EXPORT_DIR`, `LIVE_GODOT_PORT`, `VITE_BASE_PATH`).
2. **Preserve static GitHub Pages compatibility**:
   - Any fetch to `public/` assets (such as `/modules/...`) MUST pass through `resolvePublicUrl()` using `import.meta.env.BASE_URL`.
   - Never call `/api/*` or open `/ws/godot-live` without checking `bridgeState` / `import.meta.env.DEV`.
3. **Respect third-party license scopes**:
   - Main compiler & workbench code: **Apache License 2.0** (`LICENSE`).
   - `vendor/00GameDevs-VFX-Library/`: **MIT License** (`vendor/00GameDevs-VFX-Library/LICENSE`).
   - `vendor/vision-pcg-vfx/`: **Vision PCG Asset License** (`vendor/vision-pcg-vfx/LICENSE.txt`) — free for personal/commercial game dev, modification, and free community sharing; standalone or asset-bundle resale is prohibited. Keep license headers and attribution intact.
