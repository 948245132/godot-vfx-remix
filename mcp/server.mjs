#!/usr/bin/env node
/**
 * Godot VFX Remix MCP Server (stdio)
 *
 * Exposes the 142-effect library, 119+ atom modules, 7-slot Atom Workshop,
 * shared Web Workbench skill library ("我的技能"), Godot 4 headless verification,
 * studio preview capture, and one-click Godot 4 export to any MCP-compatible AI client.
 */
import { McpStdioServer } from './protocol.mjs';
import {
  decomposeEffectToAtoms,
  exportGodotVfx,
  getRecipeGuideMarkdown,
  getSkillRecipe,
  getWorkbenchStatus,
  listSavedSkills,
  mutateSkillRecipe,
  saveSkillRecipe,
  searchAtomModules,
  searchVfxLibrary,
  shutdownGodotPreviewDaemon,
  verifyAndPreviewSkill,
} from './engine.mjs';

const server = new McpStdioServer({
  name: 'godot-vfx-remix',
  version: '1.0.0',
  instructions:
    'Godot VFX Remix MCP server. Use get_workbench_status, search_atom_modules, and search_vfx_library to discover reusable VFX parts; compose multi-track Godot 4 skills with save_skill_recipe (immediately editable by the user in the Web Workbench under "我的技能"); visually verify with verify_and_preview_skill; and export ready-to-use Godot 4 scenes with export_godot_vfx.',
});

const jsonText = (obj) => ({
  content: [{ type: 'text', text: JSON.stringify(obj, null, 2) }],
});

// 1. get_workbench_status
server.registerTool(
  {
    name: 'get_workbench_status',
    description:
      'Inspect the VFX Remix library status: counts of built-in effects (142), prebuilt atom modules (119), saved skills, Godot 4 availability, 7 Atom Slots, HDR palette presets, trail presets, and emitter render kinds.',
    inputSchema: { type: 'object', properties: {} },
  },
  async () => jsonText(getWorkbenchStatus())
);

// 2. search_vfx_library
server.registerTool(
  {
    name: 'search_vfx_library',
    description:
      'Search all 142 built-in 3D VFX effects (100 from 00GameDevs + 42 from Vision PCG) by keyword (Chinese/English/ID), category folder, source, or element.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keyword matching Chinese/English title, ID, folder, or element' },
        category: { type: 'string', description: 'Folder category (e.g. projectiles, beams, area, explosions, vortices, shields, portals, smoke, vision-pcg, or all)' },
        source: { type: 'string', enum: ['all', '00gamedevs', 'vision-pcg'], description: 'Filter by library source' },
        element: { type: 'string', description: 'Element filter (e.g. fire, ice, lightning, dark, arcane, water, light, wind)' },
        includeOptions: { type: 'boolean', description: 'Include defaultOptions schema for each effect (default false)' },
        limit: { type: 'integer', description: 'Max results to return (default 25, max 100)' },
        offset: { type: 'integer', description: 'Pagination offset (default 0)' },
      },
    },
  },
  async (args) => jsonText(await searchVfxLibrary(args))
);

// 3. search_atom_modules
server.registerTool(
  {
    name: 'search_atom_modules',
    description:
      'Search the 119 prebuilt reusable atom modules by 7-slot Atom Workshop category (core, aura, trail, particles, secondary, impact, decal), role, element, sourceEffectId, or keyword.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keyword matching module title, ID, source effect, role, or element' },
        slot: {
          type: 'string',
          enum: ['all', 'core', 'aura', 'trail', 'particles', 'secondary', 'impact', 'decal'],
          description: '7-slot Atom Workshop category',
        },
        role: { type: 'string', description: 'Fine-grained role (core, slash, vortex, aura, shield, spark, smoke, shockwave, crack, sigil, beam, lightning)' },
        element: { type: 'string', description: 'Element filter (e.g. fire, ice, lightning, dark, arcane, light)' },
        sourceEffectId: { type: 'string', description: 'Filter modules belonging to a specific source effect ID' },
        limit: { type: 'integer', description: 'Max results (default 30, max 120)' },
        offset: { type: 'integer', description: 'Pagination offset (default 0)' },
      },
    },
  },
  async (args) => jsonText(searchAtomModules(args))
);

// 4. decompose_effect_to_atoms
server.registerTool(
  {
    name: 'decompose_effect_to_atoms',
    description:
      'Decompose ANY of the 142 built-in effects (including all 42 Vision PCG effects or custom options) into reusable atom modules that can be directly referenced in save_skill_recipe.',
    inputSchema: {
      type: 'object',
      required: ['effectId'],
      properties: {
        effectId: { type: 'string', description: 'Effect ID from search_vfx_library (e.g. vpcg-lightning-blast, fireball, stellar-explosion)' },
        options: { type: 'object', description: 'Optional effect parameter overrides (e.g. color, size, speed)' },
        duration: { type: 'number', description: 'Sample duration in seconds (1.5 to 4.0, default 2.5)' },
      },
    },
  },
  async (args) => jsonText(await decomposeEffectToAtoms(args))
);

// 5. list_saved_skills
server.registerTool(
  {
    name: 'list_saved_skills',
    description:
      'List all saved skills in the shared Web Workbench library ("我的技能"), including both human-edited and AI-composed skills.',
    inputSchema: { type: 'object', properties: {} },
  },
  async () => jsonText({ count: listSavedSkills().length, items: listSavedSkills() })
);

// 6. get_skill_recipe
server.registerTool(
  {
    name: 'get_skill_recipe',
    description:
      'Read the full recipe JSON and 7-slot summary of a saved skill (including any manual tweaks the user made in the Web Workbench) so you can inspect or iterate on it.',
    inputSchema: {
      type: 'object',
      required: ['skillId'],
      properties: {
        skillId: { type: 'string', description: 'Saved skill ID from list_saved_skills' },
      },
    },
  },
  async ({ skillId }) => jsonText(getSkillRecipe(skillId))
);

// 7. save_skill_recipe
server.registerTool(
  {
    name: 'save_skill_recipe',
    description:
      'Create or update a multi-track remixed VFX skill (vfx-composition-v1) or parameterized variant (vfx-source-variant-v1). Validates topology & 256-anchor budget, then saves directly to the Web Workbench "我的技能" library for instant visual fine-tuning by the user. Read resource vfx://recipe-guide for exact clip fields.',
    inputSchema: {
      type: 'object',
      required: ['recipe'],
      properties: {
        recipe: {
          type: 'object',
          description:
            'vfx-composition-v1 ({ id, titleZh, durationTicks?, loopMode?, tracks?, clips: [...] }) or vfx-source-variant-v1 ({ schema: "vfx-source-variant-v1", id, titleZh, sourceEffectId, options })',
        },
        overwrite: { type: 'boolean', description: 'Overwrite existing skill with the same id (default true)' },
      },
    },
  },
  async (args) => jsonText(await saveSkillRecipe(args))
);

// 8. mutate_skill_recipe
server.registerTool(
  {
    name: 'mutate_skill_recipe',
    description:
      'Generate a bounded deterministic variation of an existing saved composition using the 7-slot Atom Workshop mutation engine (elemental theme remap, proportional scaling, orbital clearance guards, slot locks) and save it as a new skill.',
    inputSchema: {
      type: 'object',
      required: ['skillId'],
      properties: {
        skillId: { type: 'string', description: 'Base saved skill ID to mutate' },
        seed: { type: 'integer', description: 'Deterministic PRNG seed (1..999999, default 101)' },
        intensity: { type: 'number', description: 'Mutation strength from 0.15 (subtle) to 1.0 (bold), default 0.7' },
        lockedSlots: {
          type: 'array',
          items: { type: 'string', enum: ['core', 'aura', 'trail', 'particles', 'secondary', 'impact', 'decal'] },
          description: 'Atom slots to keep unchanged during mutation',
        },
        saveAsId: { type: 'string', description: 'Target skill ID for the mutated variant (defaults to <skillId>_s<seed>)' },
        saveAsTitleZh: { type: 'string', description: 'Chinese display title for the mutated variant' },
        overwrite: { type: 'boolean', description: 'Overwrite if saveAsId exists (default true)' },
      },
    },
  },
  async (args) => jsonText(await mutateSkillRecipe(args))
);

// 9. verify_and_preview_skill
server.registerTool(
  {
    name: 'verify_and_preview_skill',
    description:
      'Compile a saved skill (or built-in effectId) into Godot 4 shaders/scenes, run real Godot 4 headless verification (0 shader/scene errors check), and capture multi-frame studio preview screenshots returned as both saved image paths and native MCP image blocks so you can visually inspect and refine the VFX.',
    inputSchema: {
      type: 'object',
      properties: {
        skillId: { type: 'string', description: 'Saved skill ID to compile, verify, and preview' },
        effectId: { type: 'string', description: 'Alternatively, a built-in effect ID from search_vfx_library' },
        options: { type: 'object', description: 'Optional effect parameter overrides when previewing an effectId' },
        fps: { type: 'integer', description: 'Sampling FPS for built-in effectId (default 30)' },
        duration: { type: 'number', description: 'Bake duration in seconds for built-in effectId (default 2.5)' },
        hitAt: { type: 'number', description: 'Optional fx.hit() trigger timestamp in seconds (-1 disabled)' },
        renderPreview: { type: 'boolean', description: 'Capture studio preview screenshots via Godot 4 (default true)' },
        captureFractions: {
          type: 'array',
          items: { type: 'number' },
          description: 'Normalized timeline positions [0..1] to capture (up to 4 frames, default [0.2, 0.55, 0.85])',
        },
        width: { type: 'integer', description: 'Preview width in pixels (default 768)' },
        height: { type: 'integer', description: 'Preview height in pixels (default 480)' },
        camPos: { type: 'array', items: { type: 'number' }, description: 'Camera position [x, y, z] (default [3.4, 2.4, 5.4])' },
        camTarget: { type: 'array', items: { type: 'number' }, description: 'Camera look-at target [x, y, z] (default [0, 0.7, 0])' },
        bloom: { type: 'boolean', description: 'Enable ACES + HDR Bloom (default true)' },
        grid: { type: 'boolean', description: 'Show reference ground grid (default true)' },
      },
    },
  },
  async (args) => {
    const { summary, images } = await verifyAndPreviewSkill(args);
    const content = [{ type: 'text', text: JSON.stringify(summary, null, 2) }];
    for (const img of images) {
      content.push({ type: 'text', text: img.caption });
      content.push({ type: 'image', data: img.base64, mimeType: img.mimeType });
    }
    return { isError: !summary.ok, content };
  }
);

// 10. export_godot_vfx
server.registerTool(
  {
    name: 'export_godot_vfx',
    description:
      'Compile and export a saved skill (or built-in effectId) as a complete Godot 4 VFX package (.tscn, .gdshader, vfx_driver.gd, vfx_manifest.json, vfx_bundle.bin, textures/*.png, preview_scene.tscn) to a target directory (and optional ZIP).',
    inputSchema: {
      type: 'object',
      properties: {
        skillId: { type: 'string', description: 'Saved skill ID to export' },
        effectId: { type: 'string', description: 'Alternatively, a built-in effect ID to export' },
        options: { type: 'object', description: 'Optional effect parameter overrides when exporting effectId' },
        fps: { type: 'integer', description: 'Sampling FPS for built-in effectId (default 30)' },
        duration: { type: 'number', description: 'Duration in seconds for built-in effectId (default 2.5)' },
        hitAt: { type: 'number', description: 'Optional fx.hit() trigger timestamp (-1 disabled)' },
        targetDir: { type: 'string', description: 'Output directory path (defaults to VFX_EXPORT_DIR/<safeId>)' },
        resBase: { type: 'string', description: 'Godot res:// path prefix inside the target project (defaults to VFX_RES_PREFIX/<safeId>)' },
        createZip: { type: 'boolean', description: 'Also write a portable <safeId>_godot4.zip next to targetDir (default false)' },
      },
    },
  },
  async (args) => jsonText(await exportGodotVfx(args))
);

// ---------- Resources ----------
server.registerResource(
  {
    uri: 'vfx://status',
    name: 'Workbench Status & Presets',
    description: 'Library counts, Godot 4 status, 7 Atom Slots, palette/trail/emitter presets',
    mimeType: 'application/json',
  },
  async () => JSON.stringify(getWorkbenchStatus(), null, 2)
);

server.registerResource(
  {
    uri: 'vfx://catalog',
    name: 'Built-in VFX Catalog (142 Effects)',
    description: 'Compact index of all 142 built-in VFX effects',
    mimeType: 'application/json',
  },
  async () => JSON.stringify(await searchVfxLibrary({ limit: 200 }), null, 2)
);

server.registerResource(
  {
    uri: 'vfx://atoms',
    name: 'Prebuilt Atom Modules (119 Modules)',
    description: 'Compact index of all 119 prebuilt atom modules with 7-slot classification',
    mimeType: 'application/json',
  },
  async () => JSON.stringify(searchAtomModules({ limit: 150 }), null, 2)
);

server.registerResource(
  {
    uri: 'vfx://recipe-guide',
    name: 'VFX Composition Recipe Authoring Guide',
    description: 'Schema, clip kinds, 7-slot layering formula, and human-in-the-loop workflow',
    mimeType: 'text/markdown',
  },
  async () => getRecipeGuideMarkdown()
);

// ---------- Prompts ----------
server.registerPrompt(
  {
    name: 'design-godot-vfx',
    description: 'Guided workflow for designing, previewing, and handing off a custom Godot 4 VFX skill for human fine-tuning.',
    arguments: [
      { name: 'brief', description: 'Description of the desired skill VFX (theme, phases, colors, feel)', required: true },
    ],
  },
  async ({ brief = 'Elemental combo skill' } = {}) => ({
    description: 'Design a custom Godot 4 VFX skill using the Godot VFX Remix library and MCP tools.',
    messages: [
      {
        role: 'user',
        content: {
          type: 'text',
          text: `Design a Godot 4 VFX skill for this brief: "${brief}".

Follow this workflow:
1. Call \`get_workbench_status\` and read \`vfx://recipe-guide\` if you haven't yet.
2. Search reusable atoms with \`search_atom_modules\` (and optionally \`search_vfx_library\` + \`decompose_effect_to_atoms\` for additional effects).
3. Layer clips across the 7 Atom Slots (Decal / Core / Aura / Secondary Pivot / Trail / Particles / Impact) with clean timing (\`240 ticks/s\`), cohesive HDR \`palette\`, and clear visual hierarchy.
4. Save the recipe with \`save_skill_recipe\` so it immediately appears in the user's Web Workbench under "我的技能".
5. Call \`verify_and_preview_skill\` to compile, check for 0 Godot shader errors, and inspect the rendered studio frames. If timing, scale, framing, or contrast can be improved, refine with \`save_skill_recipe\` and re-verify once.
6. Present the saved skill ID, track breakdown, and tell the user they can open the Web Workbench ("我的技能") to fine-tune sliders/timeline before calling \`export_godot_vfx\`.`,
        },
      },
    ],
  })
);

server.start({
  onClose: () => shutdownGodotPreviewDaemon(),
});
