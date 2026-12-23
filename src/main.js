import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { allEffects, allCategories, loadEffectModule } from './catalog.js';
import { extractAndCompileEffect } from './compiler/sceneExtractor.js';
import { emitGodotProjectFiles } from './compiler/godotEmitter.js';
import { compileCompositionToGodot } from './compiler/compositionCompiler.js';
import { CompileHistory } from './compiler/compileHistory.js';
import { createEmission } from './compiler/emittedFiles.js';
import { buildGodotZipBlob, triggerBlobDownload } from './compiler/zipBuilder.js';

import { buildRuntimeModules, runtimeSourceFor } from './modules/runtimeModules.js';
import { ModuleAssetCache } from './modules/threeModulePlayer.js';
import { secToTicks, ticksToSec, evaluateClip, resolveClipTimings } from './composer/timelineEvaluator.js';
import { CompositionStore, ORBIT_PRESET } from './composer/compositionStore.js';
import { SkillLibrary } from './composer/skillLibrary.js';
import { ModuleLibraryView } from './composer/moduleLibraryView.js';
import { TimelineView } from './composer/timelineView.js';
import { ClipInspector } from './composer/clipInspector.js';

import { initSplitResizers } from './ui/splitResizer.js';
import { optionsKey } from './composer/compositionRecipe.js';
import { buildExportPlan } from './composer/motionEvaluator.js';
import { InstancePlayback } from './composer/instancePlayback.js';
import { ViewportGizmos } from './composer/viewportGizmos.js';

initSplitResizers();

// --- DOM refs ---
const searchInput = document.getElementById('searchInput');
const categoryBar = document.getElementById('categoryBar');
const effectList = document.getElementById('effectList');
const originalTab = document.getElementById('originalTab');
const savedTab = document.getElementById('savedTab');
const effectTitle = document.getElementById('effectTitle');
const effectMeta = document.getElementById('effectMeta');
const compClipCount = document.getElementById('compClipCount');
const viewportSplit = document.getElementById('viewportSplit');
const canvasHost = document.getElementById('canvasHost');
const canvasDropBanner = document.getElementById('canvasDropBanner');
const compositionEmpty = document.getElementById('compositionEmpty');
const emptyDecomposeBtn = document.getElementById('emptyDecomposeBtn');
const playerStatus = document.getElementById('playerStatus');
const threeTag = document.getElementById('threeTag');
const godotHost = document.getElementById('godotHost');
const godotTag = document.getElementById('godotTag');
const godotScreen = document.getElementById('godotScreen');
const godotCtx = godotScreen.getContext('2d', { alpha: false });
const godotHud = document.getElementById('godotHud');
const godotSetupNotice = document.getElementById('godotSetupNotice');
const gsnBadge = document.getElementById('gsnBadge');
const gsnTitle = document.getElementById('gsnTitle');
const gsnDesc = document.getElementById('gsnDesc');
const gsnCmd = document.getElementById('gsnCmd');
const gsnComposeBtn = document.getElementById('gsnComposeBtn');
const gsnCopyCmdBtn = document.getElementById('gsnCopyCmdBtn');
const liveHud = document.getElementById('liveHud');
const bloomToggle = document.getElementById('bloomToggle');
const gridToggle = document.getElementById('gridToggle');
const resetCamBtn = document.getElementById('resetCamBtn');
const playPauseBtn = document.getElementById('playPauseBtn');
const hitBtn = document.getElementById('hitBtn');
const stopBtn = document.getElementById('stopBtn');
const resetBtn = document.getElementById('resetBtn');
const timelineSlider = document.getElementById('timelineSlider');
const timeLabel = document.getElementById('timeLabel');
const optionsRow = document.getElementById('optionsRow');
const saveVariantBtn = document.getElementById('saveVariantBtn');
const fireballRigBtn = document.getElementById('fireballRigBtn');
const variantStatus = document.getElementById('variantStatus');
const timelineResizer = document.getElementById('timelineResizer');
const unsavedDialog = document.getElementById('unsavedDialog');

const composerTimelineEl = document.getElementById('composerTimeline');
const compilerPane = document.getElementById('compilerPane');
const compilerTitleText = document.getElementById('compilerTitleText');
const moduleLibraryPane = document.getElementById('moduleLibraryPane');
const moduleLibraryHost = document.getElementById('moduleLibraryHost');
const clipInspectorHost = document.getElementById('clipInspectorHost');

const compileBtn = document.getElementById('compileBtn');
const compileUndoBtn = document.getElementById('compileUndoBtn');
const compileRedoBtn = document.getElementById('compileRedoBtn');
const compileStatus = document.getElementById('compileStatus');
const cfgFps = document.getElementById('cfgFps');
const cfgDuration = document.getElementById('cfgDuration');
const cfgHitAt = document.getElementById('cfgHitAt');
const cfgResBase = document.getElementById('cfgResBase');
const downloadZipBtn = document.getElementById('downloadZipBtn');
const verifyGodotBtn = document.getElementById('verifyGodotBtn');
const exportLocalBtn = document.getElementById('exportLocalBtn');

const fileTree = document.getElementById('fileTree');
const activeFileName = document.getElementById('activeFileName');
const codeContent = document.getElementById('codeContent');
const glslCompareContent = document.getElementById('glslCompareContent');
const compareGlslBtn = document.getElementById('compareGlslBtn');
const applyHotEditBtn = document.getElementById('applyHotEditBtn');
const copyCodeBtn = document.getElementById('copyCodeBtn');
const textureGrid = document.getElementById('textureGrid');
const diagnosticsContent = document.getElementById('diagnosticsContent');

function resolvePublicUrl(url) {
  if (!url || /^https?:|^data:|^blob:/i.test(url)) return url;
  const base = (import.meta.env?.BASE_URL || '/').replace(/\/+$/, '/');
  return base + String(url).replace(/^\/+/, '');
}

const LOCAL_GODOT_SETUP_CMD = [
  'git clone https://github.com/948245132/godot-vfx-remix.git',
  'cd godot-vfx-remix && npm install',
  'GODOT_BIN=/path/to/godot npm run dev',
].join('\n');

const bridgeState = {
  checked: false,
  bridge: false,
  godotAvailable: false,
  godotBin: '',
  exportDir: '',
};

function updateGodotBridgeUi() {
  if (!bridgeState.checked) return;
  const isWebOnly = !bridgeState.bridge;
  document.body.classList.toggle('web-only', isWebOnly);

  const splitBtn = document.querySelector('.vm-btn[data-mode="split"]');
  const threeBtn = document.querySelector('.vm-btn[data-mode="three"]');

  if (isWebOnly) {
    godotSetupNotice.classList.add('hidden');
    if (splitBtn) splitBtn.textContent = '📦 导出 Godot 特效';
    if (threeBtn) threeBtn.textContent = '🧩 拆解拼装 (粒子工坊)';
    downloadZipBtn.textContent = '📦 导出 Godot 4 特效 (ZIP)';
    applyHotEditBtn.textContent = '💾 保存代码修改（导出生效）';
    if (!lastEmitted) {
      codeContent.value =
        '点击右上角「⚡ 编译到 Godot 4」，即可在浏览器内实时拆解 Three.js 场景、转译全部 .gdshader、提取程序化贴图，并一键点击「📦 导出 Godot 4 特效 (ZIP)」导入你的 Godot 4 项目。';
    }
    if (viewMode === 'godot') viewMode = 'split';
    return;
  }

  if (splitBtn) splitBtn.textContent = '分屏对比 (Three | Godot 4)';
  if (threeBtn) threeBtn.textContent = '仅 Three.js (拆解拼装)';
  downloadZipBtn.textContent = '📦 下载 Godot 4 ZIP';

  if (bridgeState.godotAvailable) {
    godotSetupNotice.classList.add('hidden');
    applyHotEditBtn.textContent = '🔥 保存并热重载 Godot 4';
    verifyGodotBtn.title = '使用本机 Godot 4 无头校验编译结果';
    exportLocalBtn.title = '导出到本机目录（可通过 VFX_EXPORT_DIR 指定项目目录）';
    return;
  }

  godotSetupNotice.classList.remove('hidden');
  godotTag.textContent = 'Godot 4 实机显示器（未找到 Godot）';
  godotHud.textContent = '未检测到本地 Godot 4 可执行文件';
  gsnBadge.textContent = '需要配置本地 Godot 4';
  gsnTitle.textContent = '未检测到 Godot 4 可执行文件';
  gsnDesc.textContent =
    `当前未在 ${bridgeState.godotBin || '默认路径'} 找到 Godot 4。你仍可正常预览、拆解重组、编译并导出 ZIP / 本地目录；如需开启右侧实机渲染与校验，请安装 Godot 4 并指定 GODOT_BIN 重启开发服务：`;
  gsnCmd.textContent = 'GODOT_BIN=/path/to/godot npm run dev';
  applyHotEditBtn.textContent = '💾 保存代码修改';
  verifyGodotBtn.title = '需要先配置本地 GODOT_BIN 环境变量';
}

async function detectLocalBridge() {
  if (!import.meta.env?.DEV) {
    Object.assign(bridgeState, { checked: true, bridge: false, godotAvailable: false });
    updateGodotBridgeUi();
    return bridgeState;
  }
  try {
    const resp = await fetch('/api/bridge-info', { cache: 'no-store' });
    if (resp.ok && resp.headers.get('content-type')?.includes('application/json')) {
      const data = await resp.json();
      Object.assign(bridgeState, {
        checked: true,
        bridge: Boolean(data.bridge),
        godotAvailable: Boolean(data.godotAvailable),
        godotBin: data.godotBin || '',
        exportDir: data.exportDir || '',
      });
    } else {
      Object.assign(bridgeState, { checked: true, bridge: false, godotAvailable: false });
    }
  } catch {
    Object.assign(bridgeState, { checked: true, bridge: false, godotAvailable: false });
  }
  updateGodotBridgeUi();
  return bridgeState;
}

let bridgeReady = Promise.resolve(bridgeState);

gsnComposeBtn.addEventListener('click', () => setViewMode('three'));
gsnCopyCmdBtn.addEventListener('click', async () => {
  await navigator.clipboard.writeText(gsnCmd.textContent || LOCAL_GODOT_SETUP_CMD);
  gsnCopyCmdBtn.textContent = '已复制命令';
  setTimeout(() => (gsnCopyCmdBtn.textContent = '复制本地启动命令'), 1400);
});

// --- State ---
let activeCategory = 'all';
let selectedEffectId = 'fire-vortex';
let currentEffectMeta = null;
let currentModule = null;
let currentOptions = {};
let activeFx = null;
let isPlaying = true;
let elapsed = 0;
let previewDuration = 3.0;
let sourceDuration = 3.0;
let documentVersion = 0;
let baseKey = '';

// Orthogonal state: viewMode ('split' | 'three' | 'godot') x documentMode ('source' | 'composition')
let viewMode = 'split';
let documentMode = 'source';

let lastCompiled = null;
let lastEmitted = null;
let lastVerifyResult = null;
let activeFilePath = null;
let comparingGlsl = false;
let compiledCompositionRevision = -1;
let compiledCompositionState = null;
const compileHistory = new CompileHistory();
let compilerOperation = 0;
let compiledSourceKey = '';
let rebuildTimer;

// Live Godot 4 display state (Retina 2x DPR + Zero-Encode Lossless RGBA over Binary WebSocket)
let godotStagedId = null;
let godotDirty = false;
let godotForceReload = false;
let godotRevision = 1;
let godotFrameSeq = 0;
let lastPresentedFrameId = 0;
let godotInspecting = false;
let godotSettleTimer = null;
let godotFpsCount = 0;
let godotFpsAccum = 0;
let godotFps = 0;
let godotLastStamp = performance.now();
let godotWrite = Promise.resolve();
let godotWs = null;
let godotWsReady = false;
let godotWsInflight = false;
let godotWsReqStart = 0;
let godotWsReconnectTimer = null;

// Modular Composition state (M1/M2)
const assetCache = new ModuleAssetCache();
const compositionStore = new CompositionStore();
const moduleIndexMap = new Map(); // moduleId -> indexEntry
const compositionGroup = new THREE.Group();
compositionGroup.name = 'ModularCompositionRoot';
const playback = new InstancePlayback(compositionGroup, loadClipAsset, {
  onAssetFailed: (moduleId) => assetCache.markFailed(moduleId),
});
const runtimeModules = new Map();
let playerSyncVersion = 0;
let liveCompositionEffect = null;

// --- Three.js Viewport Setup ---
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
canvasHost.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x090b10);
scene.add(compositionGroup);

const camera = new THREE.PerspectiveCamera(45, 4 / 3, 0.05, 300);
camera.position.set(3.2, 2.4, 5.4);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 0.6, 0);
controls.update();
controls.addEventListener('change', () => {
  markGodotInteractiveDirty();
});

// Allow orbiting directly on the Godot 4 pane too!
let gDrag = false;
let gPrevX = 0;
let gPrevY = 0;
const sph = new THREE.Spherical();
const offsetVec = new THREE.Vector3();

godotHost.addEventListener('pointerdown', (e) => {
  gDrag = true;
  gPrevX = e.clientX;
  gPrevY = e.clientY;
  godotHost.setPointerCapture(e.pointerId);
});
godotHost.addEventListener('pointerup', (e) => {
  gDrag = false;
  try { godotHost.releasePointerCapture(e.pointerId); } catch {}
  scheduleGodotLosslessSettle();
});
godotHost.addEventListener('pointermove', (e) => {
  if (!gDrag) return;
  const dx = e.clientX - gPrevX;
  const dy = e.clientY - gPrevY;
  gPrevX = e.clientX;
  gPrevY = e.clientY;
  offsetVec.copy(camera.position).sub(controls.target);
  sph.setFromVector3(offsetVec);
  sph.theta -= dx * 0.008;
  sph.phi = Math.max(0.08, Math.min(Math.PI - 0.08, sph.phi - dy * 0.008));
  offsetVec.setFromSpherical(sph);
  camera.position.copy(controls.target).add(offsetVec);
  camera.lookAt(controls.target);
  controls.update();
  markGodotInteractiveDirty();
});
godotHost.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    offsetVec.copy(camera.position).sub(controls.target);
    const scale = e.deltaY > 0 ? 1.1 : 0.9;
    offsetVec.multiplyScalar(scale);
    if (offsetVec.length() > 0.6 && offsetVec.length() < 80) {
      camera.position.copy(controls.target).add(offsetVec);
      controls.update();
      markGodotInteractiveDirty();
    }
  },
  { passive: false }
);

const grid = new THREE.GridHelper(20, 20, 0x263149, 0x141a28);
scene.add(grid);

const ambLight = new THREE.AmbientLight(0x8899bb, 0.6);
scene.add(ambLight);
const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
dirLight.position.set(5, 10, 6);
scene.add(dirLight);

const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
const bloomPass = new UnrealBloomPass(new THREE.Vector2(800, 600), 0.55, 0.45, 0.82);
const outputPass = new OutputPass();
composer.addPass(renderPass);
composer.addPass(bloomPass);
composer.addPass(outputPass);

function resizeViewport() {
  const w = canvasHost.clientWidth;
  const h = canvasHost.clientHeight;
  if (!w || !h) return;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  bloomPass.resolution.set(w, h);
  markGodotInteractiveDirty();
}
new ResizeObserver(resizeViewport).observe(canvasHost);
new ResizeObserver(() => markGodotInteractiveDirty()).observe(godotHost);
resizeViewport();

// --- A1: Retina Resolution + Automatic Lossless WebP Settle ---
function markGodotInteractiveDirty() {
  godotInspecting = false;
  godotDirty = true;
  pumpGodotWs();
  scheduleGodotLosslessSettle();
}

function scheduleGodotLosslessSettle() {
  clearTimeout(godotSettleTimer);
  if (!isPlaying) {
    godotSettleTimer = setTimeout(() => {
      if (!isPlaying && viewMode !== 'three' && godotStagedId) {
        godotInspecting = true;
        godotDirty = true;
      }
    }, 220);
  }
}

function getGodotRenderSize(inspecting = false) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = Math.max(2, godotHost.clientWidth || 640);
  const ch = Math.max(2, godotHost.clientHeight || 480);
  const targetW = Math.round(cw * dpr);
  const targetH = Math.round(ch * dpr);
  const maxDim = inspecting ? 2560 : 1920;
  const maxPixels = inspecting ? 4200000 : 2100000;
  const scale = Math.min(1, maxDim / Math.max(targetW, targetH), Math.sqrt(maxPixels / Math.max(1, targetW * targetH)));
  return {
    w: Math.max(2, Math.round(targetW * scale)),
    h: Math.max(2, Math.round(targetH * scale)),
  };
}

// --- Orthogonal View Mode & Document Mode Management ---
function outputId() {
  return skillLibrary.activeVariant?.id || selectedEffectId;
}

function sourceCacheKey() {
  return optionsKey([selectedEffectId, outputId(), skillLibrary.activeVariant?.titleZh, currentOptions, readCompileConfig()]);
}

function updateDocumentInfo() {
  const composing = documentMode === 'composition';
  const state = compositionStore.state;
  const empty = composing && !state.clips.length;
  compositionEmpty.classList.toggle('hidden', !empty);
  viewportSplit.classList.toggle('empty', empty);
  if (composing) {
    previewDuration = Math.max(0.5, ticksToSec(state.durationTicks));
    effectTitle.textContent = `${state.titleZh || '自定义复合特效'}（组合模式）`;
    effectMeta.textContent = `${state.clips.length} 片段 · ${previewDuration.toFixed(2)}s`;
  } else if (currentEffectMeta) {
    previewDuration = sourceDuration;
    const variant = skillLibrary.activeVariant;
    effectTitle.textContent = variant
      ? `${variant.titleZh} · 原版变体`
      : `${currentEffectMeta.name?.zh || selectedEffectId} · ${currentEffectMeta.name?.en || ''}`;
    effectMeta.textContent = `${currentEffectMeta.folder || ''} · ${currentEffectMeta.loadLevel || 'medium'}`;
  }
  timelineSlider.max = String(previewDuration);
  const id = composing ? state.id : outputId();
  if (baseKey !== `${documentMode}/${id}`) {
    baseKey = `${documentMode}/${id}`;
    cfgResBase.value = `res://vfx/${id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  }
}

function updateLayoutVisibility() {
  // View mode classes on split viewport
  viewportSplit.className = `viewport-split mode-${viewMode}`;
  document.querySelectorAll('.vm-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === viewMode));
  document.querySelectorAll('.dm-btn').forEach((b) => b.classList.toggle('active', b.dataset.doc === documentMode));

  // Right panel: in "仅 Three.js" mode, show the Visual Module/Particle Library + Clip Inspector!
  const showModuleLib = viewMode === 'three';
  moduleLibraryPane.classList.toggle('hidden', !showModuleLib);
  compilerPane.classList.toggle('hidden', showModuleLib);

  const showTimeline = documentMode === 'composition';
  composerTimelineEl.classList.toggle('hidden', !showTimeline);
  timelineResizer.classList.toggle('hidden', !showTimeline);
  optionsRow.classList.toggle('hidden', showTimeline);
  clipInspector.setComposing(showTimeline);
  gizmos.setVisible(showTimeline && viewMode !== 'godot');
  if (!skillLibrary.list.classList.contains('hidden')) skillLibrary.render();

  // Scene visibility between source effect and modular composition
  if (activeFx?.group) activeFx.group.visible = documentMode === 'source';
  compositionGroup.visible = documentMode === 'composition';

  threeTag.textContent = documentMode === 'composition' ? 'Three.js 自由组装预览 (WebGL2)' : 'Three.js 原版 (WebGL2)';
  if (bridgeState.checked && !bridgeState.bridge) {
    compilerTitleText.textContent = documentMode === 'composition' ? 'Godot 4 复合特效导出' : 'Godot 4 特效导出';
  } else {
    compilerTitleText.textContent = documentMode === 'composition' ? 'Godot 4 复合特效编译器' : 'Godot 4 网页编译器';
  }
  hitBtn.disabled = documentMode === 'composition';
  stopBtn.disabled = documentMode === 'composition';

  updateDocumentInfo();
  resizeViewport();
}

async function setDocumentMode(mode) {
  if (documentMode === mode) return;
  if (mode === 'composition') {
    if (compositionStore.state.clips.length) return playComposition();
    // Show the empty editor immediately, even if runtime decomposition takes time.
    playComposition();
    return decomposeCurrentEffectIntoTimeline();
  }
  if (!currentModule) return selectEffect(selectedEffectId);
  documentVersion++;
  documentMode = 'source';
  invalidateBuild();
  setPlayerStatus('');
  elapsed = 0;
  activeFx?.reset?.();
  isPlaying = true;
  playPauseBtn.textContent = '暂停';
  updateLayoutVisibility();
  if (viewMode !== 'three' && currentModule) await runInBrowserCompile();
}

function setViewMode(mode) {
  if (bridgeState.checked && !bridgeState.bridge && mode === 'godot') mode = 'split';
  viewMode = mode;
  updateLayoutVisibility();
  if (viewMode !== 'three') {
    if (documentMode === 'composition') {
      ensureCompositionCompiledAndStaged();
    } else if (!lastEmitted || compiledSourceKey !== sourceCacheKey()) {
      runInBrowserCompile();
    } else if (godotStagedId !== lastEmitted.safeId) {
      stageCompiledForGodotDisplay();
    } else {
      markGodotInteractiveDirty();
    }
  }
}

document.querySelectorAll('.vm-btn').forEach((btn) => {
  btn.addEventListener('click', () => setViewMode(btn.dataset.mode));
});
document.querySelectorAll('.dm-btn').forEach((btn) => {
  btn.addEventListener('click', () => setDocumentMode(btn.dataset.doc));
});

// --- Drag & Drop Modules directly onto 3D Three.js Canvas (raycast onto Y=0 ground plane) ---
const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const dropHitVec = new THREE.Vector3();

canvasHost.addEventListener('dragover', (e) => {
  if (!e.dataTransfer.types.includes('application/x-vfx-module') && !e.dataTransfer.types.includes('text/plain')) {
    return;
  }
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
  canvasHost.classList.add('drop-active');
  canvasDropBanner.classList.remove('hidden');
});
canvasHost.addEventListener('dragleave', () => {
  canvasHost.classList.remove('drop-active');
  canvasDropBanner.classList.add('hidden');
});
canvasHost.addEventListener('drop', (e) => {
  e.preventDefault();
  canvasHost.classList.remove('drop-active');
  canvasDropBanner.classList.add('hidden');
  const modId = e.dataTransfer.getData('application/x-vfx-module') || e.dataTransfer.getData('text/plain');
  const mod = moduleIndexMap.get(modId);
  if (!mod) return;

  // Raycast drop pointer onto Y=0 plane
  const rect = renderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    -((e.clientY - rect.top) / rect.height) * 2 + 1
  );
  raycaster.setFromCamera(ndc, camera);
  let offset = [0, 0, 0];
  if (raycaster.ray.intersectPlane(groundPlane, dropHitVec)) {
    const cx = Math.max(-8, Math.min(8, Number(dropHitVec.x.toFixed(2))));
    const cz = Math.max(-8, Math.min(8, Number(dropHitVec.z.toFixed(2))));
    offset = [cx, 0, cz];
  }

  addModuleToComposition(mod, { offset });
});

// --- Modular Composer UI & Sync ---
let playerStatusOwner = 'notice';
let playerStatusTimer = null;
function setPlayerStatus(message, owner = 'notice', autoClearMs = 0) {
  clearTimeout(playerStatusTimer);
  playerStatusTimer = null;
  playerStatusOwner = owner;
  playerStatus.textContent = message;
  playerStatus.classList.toggle('hidden', !message);
  if (message && autoClearMs > 0) {
    playerStatusTimer = setTimeout(() => {
      if (playerStatusOwner === owner) setPlayerStatus('', owner);
    }, autoClearMs);
  }
}

function canonicalizeCompositionTick() {
  const totalTicks = Math.max(120, compositionStore.state.durationTicks || 720);
  const rawTick = secToTicks(elapsed);
  const once = (compositionStore.state.loopMode || 'loop') === 'once';
  let tick = rawTick;
  if (once) {
    tick = Math.min(rawTick, totalTicks);
  } else if (rawTick >= totalTicks) {
    tick = rawTick % totalTicks;
  }
  elapsed = ticksToSec(tick);
  return tick;
}

async function playComposition(tick = 0) {
  const version = ++documentVersion;
  if (documentMode !== 'composition') invalidateBuild();
  documentMode = 'composition';
  elapsed = ticksToSec(tick);
  isPlaying = true;
  playPauseBtn.textContent = '暂停';
  updateLayoutVisibility();
  await syncCompositionPlayers(true);
  if (version === documentVersion && viewMode !== 'three') await ensureCompositionCompiledAndStaged();
}

function addModuleToComposition(modEntry, options = {}) {
  const startTick = options.startTick ?? (documentMode === 'source' ? 0 : timelineView.currentTick);
  try {
    const clip = compositionStore.addClip(modEntry, { ...options, startTick });
    playComposition(clip.startTick);
  } catch (error) {
    setPlayerStatus(error.message);
  }
}

function addOrbitPivot() {
  try {
    compositionStore.addPivot({ motion: ORBIT_PRESET });
    timelineView.revealSelection();
  } catch (error) {
    setPlayerStatus(error.message);
  }
}

function addTrailTrack() {
  try {
    compositionStore.addTrail();
    timelineView.revealSelection();
  } catch (error) {
    setPlayerStatus(error.message);
  }
}

function addEmitterTrack() {
  try {
    compositionStore.addEmitter();
    timelineView.revealSelection();
  } catch (error) {
    setPlayerStatus(error.message);
  }
}

function getRuntimeModules(effectId, source) {
  const key = optionsKey([effectId, source]);
  if (!runtimeModules.has(key)) {
    const pending = buildRuntimeModules(assetCache, effectId, source, createSourcePreview).then((entries) => {
      for (const entry of entries) moduleIndexMap.set(entry.id, entry);
      moduleLibraryView.addRuntimeModules(entries);
      return entries;
    }).catch((error) => {
      runtimeModules.delete(key);
      throw error;
    });
    runtimeModules.set(key, pending);
  }
  return runtimeModules.get(key);
}

async function loadClipAsset(clip) {
  await moduleIndexReady;
  try {
    if (!moduleIndexMap.has(clip.moduleId) && clip.moduleId.includes('.rt_')) {
      await getRuntimeModules(clip.sourceEffectId, clip.runtimeSource || {
        duration: ticksToSec(clip.sourceDurationTicks),
      });
    }
    const entry = moduleIndexMap.get(clip.moduleId);
    if (!entry) throw new Error(`找不到模块资产 ${clip.moduleId}`);
    return await assetCache.load(entry);
  } catch (err) {
    assetCache.markFailed(clip.moduleId);
    throw err;
  }
}

async function decomposeCurrentEffectIntoTimeline({ fireballOrbit = false } = {}) {
  if (!selectedEffectId || moduleLibraryView.decomposeBtn.disabled) return;
  if (fireballOrbit && !await confirmCompositionSwitch()) return;
  const version = documentVersion;
  const effectId = selectedEffectId;
  const variant = skillLibrary.activeVariant;
  const title = variant?.titleZh || currentEffectMeta?.name?.zh || effectId;
  const state = compositionStore.state;
  const revision = state.revision;
  fireballRigBtn.disabled = moduleLibraryView.decomposeBtn.disabled = emptyDecomposeBtn.disabled = true;
  moduleLibraryView.decomposeBtn.textContent = '拆解中…';
  setPlayerStatus('正在拆解当前特效…');
  try {
    await moduleIndexReady;
    if (version !== documentVersion) return;
    let entries = [...moduleIndexMap.values()].filter((m) => m.sourceEffectId === effectId && !m.runtimeSource);
    if (fireballOrbit || !entries.length || variant || optionsKey(currentOptions) !== optionsKey(currentModule?.defaultOptions || {})) {
      const duration = fireballOrbit ? 4 : Math.min(4, sourceDuration);
      const source = await runtimeSourceFor(currentOptions, duration, requiresLiveRenderer());
      if (version !== documentVersion) return;
      entries = await getRuntimeModules(effectId, source);
    }
    if (version !== documentVersion) return;
    if (!entries.length) {
      setPlayerStatus('该特效没有可拆解的网格。可拖入其他模块开始组装。');
      return;
    }
    if (state !== compositionStore.state || revision !== state.revision) return;
    compositionStore.loadPresetFromEffectModules(variant?.id || effectId, title, entries, { fireballOrbit });
    if (fireballOrbit) viewMode = 'three';
    await playComposition();
  } catch (error) {
    if (version !== documentVersion) return;
    console.error(error);
    setPlayerStatus(`拆解失败 · ${error.message}`);
  } finally {
    fireballRigBtn.disabled = moduleLibraryView.decomposeBtn.disabled = emptyDecomposeBtn.disabled = false;
    moduleLibraryView.decomposeBtn.textContent = '🧩 拆解当前特效';
  }
}

emptyDecomposeBtn.onclick = () => decomposeCurrentEffectIntoTimeline();
fireballRigBtn.onclick = () => decomposeCurrentEffectIntoTimeline({ fireballOrbit: true });

const moduleLibraryView = new ModuleLibraryView(moduleLibraryHost, {
  onAddModule: (mod) => addModuleToComposition(mod),
  onDecomposeCurrent: () => decomposeCurrentEffectIntoTimeline(),
  onSwitchToGodot: async () => {
    await setDocumentMode('composition');
    if (documentMode === 'composition' && compositionStore.state.clips.length) setViewMode('split');
  },
});

const clipInspector = new ClipInspector(clipInspectorHost, compositionStore, {
  getLoadedAsset: (moduleId) => assetCache.getResolved(moduleId),
  getLoadState: (moduleId) => assetCache.getLoadState(moduleId),
});

const timelineView = new TimelineView(composerTimelineEl, compositionStore, {
  onSeekTick: (tick) => {
    isPlaying = false;
    playPauseBtn.textContent = '播放';
    elapsed = ticksToSec(tick);
    if (documentMode === 'composition') {
      evaluateCompositionAtTick(canonicalizeCompositionTick());
    }
    timelineSlider.value = String(Math.min(previewDuration, elapsed));
    timeLabel.textContent = `${elapsed.toFixed(2)}s / ${previewDuration.toFixed(2)}s`;
    markGodotInteractiveDirty();
  },
  onDropModule: (modId, options) => {
    const mod = moduleIndexMap.get(modId);
    if (mod) addModuleToComposition(mod, options);
  },
  onAddPivot: addOrbitPivot,
  onAddTrail: addTrailTrack,
  onAddEmitter: addEmitterTrack,
  onMutate: (res) => {
    if (res?.summaryZh) setPlayerStatus(res.summaryZh, 'mutate', 4500);
  },
  onSave: () => skillLibrary.save(),
  onSaveAs: () => skillLibrary.openDialog(),
  onRename: () => skillLibrary.openDialog(compositionStore.savedId),
});

const skillLibrary = new SkillLibrary(compositionStore, timelineView, {
  getActiveId: (variant) => documentMode === 'composition' ? compositionStore.savedId : variant?.id,
  onLoad: async (item) => {
    if (item.kind === 'source_variant') return requestSourceSwitch(item.sourceEffectId, item.recipe);
    if (!await confirmCompositionSwitch()) return;
    // A save during the switch may have just updated this same library item.
    compositionStore.loadRecipe(skillLibrary.find(item.id)?.recipe || item.recipe, item.id);
    viewMode = 'three';
    await playComposition();
  },
  onVariantChange: () => {
    if (documentMode !== 'source') return;
    updateDocumentInfo();
    renderEffectList();
    if (compiledSourceKey !== sourceCacheKey()) invalidateBuild(true);
  },
});

saveVariantBtn.onclick = () => skillLibrary.saveVariant(selectedEffectId,
  `${currentEffectMeta.name?.zh || selectedEffectId} 变体`, currentOptions);

const gizmos = new ViewportGizmos({
  scene, camera, controls, canvasHost, canvas: renderer.domElement, playback, store: compositionStore,
  onAddPivot: addOrbitPivot,
  onAddTrail: addTrailTrack,
  onAddEmitter: addEmitterTrack,
  onPreview: () => {
    clipInspector.previewTransform();
    evaluateCompositionAtTick(secToTicks(elapsed));
  },
});

let previousState = compositionStore.state;
let previousRevision = previousState.revision;
compositionStore.subscribe((state) => {
  const changed = previousState !== state || previousRevision !== state.revision;
  previousState = state;
  previousRevision = state.revision;
  compClipCount.textContent = String(state.clips.length);
  if (documentMode === 'composition') {
    updateDocumentInfo();
    if (changed) invalidateBuild(true);
    syncCompositionPlayers();
  }
});
compClipCount.textContent = String(compositionStore.state.clips.length);

async function syncCompositionPlayers(startInRange = false) {
  const version = ++playerSyncVersion;
  const { clips } = compositionStore.state;
  const pending = playback.sync(clips);
  const hadPending = pending.length > 0;
  if (hadPending) setPlayerStatus('正在加载模块…', 'loading');
  const failures = hadPending ? (await Promise.all(pending)).filter(Boolean) : [];
  if (version !== playerSyncVersion || documentMode !== 'composition') return;
  if (failures.length) {
    setPlayerStatus(`加载失败 · ${[...new Set(failures)].join('、')}`, 'loading');
  } else if (playerStatusOwner === 'loading') {
    setPlayerStatus('', 'loading');
  }
  // Only refresh the contract badge in place when async assets actually resolved — never destroy active sliders (B4).
  if (hadPending) clipInspector.refreshContract();
  // Keep deliberate scrubbing into gaps intact, but canonicalize playhead if duration shrank (B7).
  canonicalizeCompositionTick();
  if (startInRange) {
    const muted = compositionStore.mutedTrackSet;
    const solo = compositionStore.soloTrackId;
    let timings = null;
    try { timings = resolveClipTimings(clips); } catch {}
    const playable = clips.filter((c) => {
      const t = timings?.get(c.id) || null;
      return evaluateClip(c, t ? t.startTick : c.startTick, muted, solo, t).active;
    });
    if (playable.length && !playable.some((c) => evaluateClip(c, secToTicks(elapsed), muted, solo, timings?.get(c.id) || null).active)) {
      elapsed = ticksToSec(Math.min(...playable.map((c) => timings?.get(c.id)?.startTick ?? c.startTick)));
    }
  }
  if (!clips.length) {
    elapsed = 0;
    godotHud.textContent = '时间轴为空';
    godotCtx.clearRect(0, 0, godotScreen.width, godotScreen.height);
  }
  const canonicalTick = canonicalizeCompositionTick();
  evaluateCompositionAtTick(canonicalTick);
  timelineSlider.value = String(elapsed);
  timeLabel.textContent = `${elapsed.toFixed(2)}s / ${previewDuration.toFixed(2)}s`;
}

function evaluateCompositionAtTick(tick) {
  liveCompositionEffect = playback.evaluate(tick, compositionStore.mutedTrackSet, compositionStore.soloTrackId);
  gizmos.update(tick);
  timelineView.setPlayheadTick(tick);
}

async function loadModuleIndex() {
  try {
    const resp = await fetch(resolvePublicUrl('/modules/modules_index.json'));
    if (!resp.ok) return;
    const data = await resp.json();
    const list = (data.modules || []).map((m) => ({
      ...m,
      baseUrl: resolvePublicUrl(m.baseUrl),
      thumbUrl: resolvePublicUrl(m.thumbUrl),
      moduleUrl: resolvePublicUrl(m.moduleUrl),
      bundleUrl: resolvePublicUrl(m.bundleUrl),
    }));
    moduleIndexMap.clear();
    for (const m of list) moduleIndexMap.set(m.id, m);
    moduleLibraryView.setModules(list);
  } catch (err) {
    console.warn('Could not load modules_index.json:', err);
  }
}

// --- Live Godot 4.8 Display Sync (A1: Retina + Lossless WebP settle + real driver HUD) ---
// Serialize writes so a slow old build cannot replace a newer patch/rollback on disk.
function writeGodotFiles(route, payload) {
  const request = godotWrite.then(async () => {
    const response = await fetch(route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!data.ok) throw new Error(data.error || 'Godot 同步失败');
  });
  godotWrite = request.catch(() => {});
  return request;
}

async function stageCompiledForGodotDisplay() {
  if (!lastEmitted) return;
  await bridgeReady;
  if (!bridgeState.godotAvailable) {
    godotStagedId = null;
    updateGodotBridgeUi();
    godotHud.textContent = `编译就绪 (${lastCompiled?.shaders?.length || 0} Shaders) · 可直接点击右侧「📦 下载 Godot 4 ZIP」`;
    return;
  }
  const emitted = lastEmitted;
  const revision = ++godotRevision;
  godotStagedId = null;
  godotHud.textContent = '正在加载到 Godot 4...';
  try {
    await writeGodotFiles('/api/godot-stage', {
      effectId: emitted.safeId,
      files: emitted.materializeForBase(`res://compiled/${emitted.safeId}`),
    });
    if (revision !== godotRevision || emitted !== lastEmitted) return;
    lastPresentedFrameId = 0;
    godotStagedId = emitted.safeId;
    godotForceReload = true;
    godotInspecting = !isPlaying;
    godotDirty = true;
    scheduleGodotLosslessSettle();
  } catch (error) {
    if (revision === godotRevision) {
      godotHud.textContent = `Godot 加载失败: ${error.message}`;
      setCompileStatus('err', 'Godot 同步失败');
    }
  }
}

function shouldRenderGodotFrame() {
  return (
    bridgeState.godotAvailable &&
    viewMode !== 'three' &&
    Boolean(godotStagedId) &&
    (documentMode === 'source' || compositionStore.state.clips.length > 0) &&
    (isPlaying || godotDirty || godotForceReload)
  );
}

function buildGodotFrameRequest(useRawRgba = false) {
  const reload = godotForceReload;
  const inspecting = godotInspecting && !isPlaying;
  godotForceReload = false;
  godotDirty = false;

  const dur = lastCompiled?.duration || previewDuration || 2.5;
  let gTick;
  let gTime;
  if (documentMode === 'composition') {
    gTick = canonicalizeCompositionTick();
    gTime = ticksToSec(gTick);
  } else {
    gTime = dur > 0.01 ? elapsed % dur : 0;
    gTick = secToTicks(gTime);
  }
  const { w, h } = getGodotRenderSize(inspecting);
  // Zero-encode 100% lossless RGBA over localhost binary WebSocket up to 2.6M pixels (~1920x1350)!
  const codec = useRawRgba && (w * h <= 2600000)
    ? 'raw_rgba'
    : inspecting ? 'webp_lossless' : 'jpeg93';
  const reqFrameId = ++godotFrameSeq;
  const reqRevision = godotRevision;
  return {
    effectId: godotStagedId,
    time: gTime,
    tick: gTick,
    width: w,
    height: h,
    codec,
    frameId: reqFrameId,
    revision: reqRevision,
    camPos: [camera.position.x, camera.position.y, camera.position.z],
    camTarget: [controls.target.x, controls.target.y, controls.target.z],
    fov: camera.fov,
    bloom: bloomToggle.checked,
    grid: gridToggle.checked,
    reload,
  };
}

function updateGodotStatsHud(meta, latencyMs) {
  const now = performance.now();
  godotFpsCount++;
  godotFpsAccum += now - godotLastStamp;
  godotLastStamp = now;
  if (godotFpsAccum >= 500) {
    godotFps = Math.round((godotFpsCount * 1000) / godotFpsAccum);
    godotFpsCount = 0;
    godotFpsAccum = 0;
  }
  const driver = meta.driver || 'Godot';
  const method = meta.method || '';
  const outCodec = meta.codec || 'raw_rgba';
  const outW = meta.width || godotScreen.width;
  const outH = meta.height || godotScreen.height;
  const gTime = Number(meta.time ?? 0);
  const codecLabel = outCodec === 'raw_rgba' ? '无损RGBA' : outCodec === 'webp_lossless' ? '无损WebP' : 'HQ-JPEG';
  godotTag.textContent = `Godot 4 · ${driver}${method ? ` (${method})` : ''}`;
  godotHud.textContent = `${outW}×${outH} · ${codecLabel} · ${godotFps || Math.round(1000 / Math.max(1, latencyMs))} FPS (${latencyMs}ms) · t=${gTime.toFixed(2)}s`;
}

function presentGodotRawRgba(buf, byteOffset, w, h) {
  if (w <= 0 || h <= 0 || buf.byteLength < byteOffset + w * h * 4) return false;
  if (godotScreen.width !== w || godotScreen.height !== h) {
    godotScreen.width = w;
    godotScreen.height = h;
  }
  const pixels = new Uint8ClampedArray(buf, byteOffset, w * h * 4);
  godotCtx.putImageData(new ImageData(pixels, w, h), 0, 0);
  return true;
}

function pumpGodotWs() {
  if (!bridgeState.godotAvailable) return;
  if (!godotWsReady || !godotWs || godotWs.readyState !== WebSocket.OPEN) return;
  if (godotWsInflight) {
    if (performance.now() - godotWsReqStart < 12000) return;
    godotWsInflight = false;
  }
  if (!shouldRenderGodotFrame()) return;
  const payload = buildGodotFrameRequest(true);
  godotWsInflight = true;
  godotWsReqStart = performance.now();
  try {
    godotWs.send(JSON.stringify(payload));
  } catch {
    godotWsInflight = false;
  }
}

function connectGodotWs() {
  if (!bridgeState.godotAvailable) return;
  if (godotWs && (godotWs.readyState === WebSocket.CONNECTING || godotWs.readyState === WebSocket.OPEN)) return;
  clearTimeout(godotWsReconnectTimer);
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  try {
    const ws = new WebSocket(`${proto}//${location.host}/ws/godot-live`);
    ws.binaryType = 'arraybuffer';
    godotWs = ws;
    ws.onopen = () => {
      if (godotWs !== ws) return;
      godotWsReady = true;
      godotWsInflight = false;
      pumpGodotWs();
    };
    ws.onmessage = async (ev) => {
      if (godotWs !== ws || !(ev.data instanceof ArrayBuffer)) return;
      const latencyMs = Math.round(performance.now() - godotWsReqStart);
      godotWsInflight = false;
      const buf = ev.data;
      if (buf.byteLength < 4) {
        pumpGodotWs();
        return;
      }
      const metaLen = new DataView(buf).getUint32(0, true);
      if (buf.byteLength < 4 + metaLen) {
        pumpGodotWs();
        return;
      }
      const metaJson = new TextDecoder().decode(new Uint8Array(buf, 4, metaLen));
      let meta = {};
      try { meta = JSON.parse(metaJson); } catch {}

      // Overlap: immediately dispatch next frame on Godot GPU BEFORE painting current frame!
      pumpGodotWs();

      if (meta.error) {
        godotHud.textContent = `Godot 渲染异常: ${meta.error}`;
        return;
      }
      const respRev = Number(meta.revision ?? godotRevision);
      const respFid = Number(meta.frameId ?? 0);
      if (respRev !== godotRevision || respFid < lastPresentedFrameId) return;
      lastPresentedFrameId = respFid;

      const bodyOffset = 4 + metaLen;
      if (meta.codec === 'raw_rgba') {
        if (presentGodotRawRgba(buf, bodyOffset, Number(meta.width), Number(meta.height))) {
          updateGodotStatsHud(meta, latencyMs);
        }
      } else {
        const blob = new Blob([new Uint8Array(buf, bodyOffset)], { type: meta.mime || 'image/jpeg' });
        const bmp = await createImageBitmap(blob);
        if (respRev !== godotRevision) {
          bmp.close();
          return;
        }
        if (godotScreen.width !== bmp.width || godotScreen.height !== bmp.height) {
          godotScreen.width = bmp.width;
          godotScreen.height = bmp.height;
        }
        godotCtx.drawImage(bmp, 0, 0);
        bmp.close();
        updateGodotStatsHud(meta, latencyMs);
      }
    };
    ws.onerror = () => {
      godotWsReady = false;
      godotWsInflight = false;
    };
    ws.onclose = () => {
      if (godotWs === ws) {
        godotWs = null;
        godotWsReady = false;
        godotWsInflight = false;
        if (bridgeState.godotAvailable) godotWsReconnectTimer = setTimeout(connectGodotWs, 1000);
      }
    };
  } catch {
    godotWsReady = false;
    godotWsInflight = false;
  }
}

async function fetchOneGodotFrame() {
  const payload = buildGodotFrameRequest(true);
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), payload.reload ? 12000 : 5000);
  const t0 = performance.now();

  try {
    const resp = await fetch('/api/godot-frame', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ac.signal,
      body: JSON.stringify(payload),
    });
    clearTimeout(timer);

    if (resp.status === 200) {
      const respRev = parseInt(resp.headers.get('X-Godot-Revision') || String(payload.revision), 10);
      const respFid = parseInt(resp.headers.get('X-Godot-Frame-Id') || String(payload.frameId), 10);
      if (respRev !== godotRevision || respFid < lastPresentedFrameId) {
        return; // Drop stale frame
      }
      lastPresentedFrameId = respFid;

      const outCodec = resp.headers.get('X-Godot-Codec') || payload.codec;
      const outW = parseInt(resp.headers.get('X-Godot-Width') || String(payload.width), 10);
      const outH = parseInt(resp.headers.get('X-Godot-Height') || String(payload.height), 10);
      const meta = {
        driver: resp.headers.get('X-Godot-Driver') || 'Godot',
        method: resp.headers.get('X-Godot-Method') || '',
        codec: outCodec,
        width: outW,
        height: outH,
        time: payload.time,
      };
      if (outCodec === 'raw_rgba') {
        const buf = await resp.arrayBuffer();
        if (respRev !== godotRevision) return;
        if (presentGodotRawRgba(buf, 0, outW, outH)) {
          updateGodotStatsHud(meta, Math.round(performance.now() - t0));
        }
      } else {
        const blob = await resp.blob();
        const bmp = await createImageBitmap(blob);
        if (respRev !== godotRevision) {
          bmp.close();
          return;
        }
        if (godotScreen.width !== bmp.width || godotScreen.height !== bmp.height) {
          godotScreen.width = bmp.width;
          godotScreen.height = bmp.height;
        }
        godotCtx.drawImage(bmp, 0, 0);
        bmp.close();
        updateGodotStatsHud(meta, Math.round(performance.now() - t0));
      }
    } else if (resp.status !== 204) {
      const errData = await resp.json().catch(() => ({}));
      godotHud.textContent = `Godot 渲染异常: ${errData.error || resp.status}`;
      await new Promise((r) => setTimeout(r, 300));
    }
  } catch (err) {
    clearTimeout(timer);
    godotHud.textContent = `Godot 重连中... (${err.name === 'AbortError' ? 'timeout' : err.message})`;
    await new Promise((r) => setTimeout(r, 250));
  }
}

async function startGodotPump() {
  await bridgeReady;
  if (!bridgeState.godotAvailable) return;
  connectGodotWs();
  while (true) {
    if (godotWsReady) {
      pumpGodotWs();
      await new Promise((r) => setTimeout(r, 16));
    } else if (shouldRenderGodotFrame()) {
      await fetchOneGodotFrame();
    } else {
      await new Promise((r) => setTimeout(r, 16));
    }
  }
}

// --- Sidebar Rendering ---
function renderCategories() {
  categoryBar.innerHTML = '';
  for (const cat of allCategories) {
    const btn = document.createElement('button');
    btn.className = `cat-chip ${cat === activeCategory ? 'active' : ''}`;
    const count =
      cat === 'all'
        ? allEffects.length
        : cat === 'vision-pcg'
          ? allEffects.filter((e) => e.source === 'vision-pcg').length
          : allEffects.filter((e) => e.folder === cat).length;
    const label = cat === 'vision-pcg' ? 'Vision PCG' : cat;
    btn.textContent = `${label} (${count})`;
    btn.onclick = () => {
      activeCategory = cat;
      renderCategories();
      renderEffectList();
    };
    categoryBar.appendChild(btn);
  }
}

function renderEffectList() {
  const q = searchInput.value.trim().toLowerCase();
  const filtered = allEffects.filter((e) => {
    if (activeCategory === 'vision-pcg') {
      if (e.source !== 'vision-pcg') return false;
    } else if (activeCategory !== 'all' && e.folder !== activeCategory) {
      return false;
    }
    if (!q) return true;
    const hay = `${e.id} ${e.name?.zh || ''} ${e.name?.en || ''} ${e.folder} ${e.source || ''} ${(e.schools || []).join(' ')}`.toLowerCase();
    return hay.includes(q);
  });

  effectList.innerHTML = '';
  for (const e of filtered) {
    const div = document.createElement('div');
    div.className = `effect-item ${e.id === selectedEffectId && !skillLibrary.activeVariant ? 'active' : ''}`;
    const tag = e.source === 'vision-pcg' ? `Vision PCG · ${e.folder}` : e.folder;
    div.innerHTML = `
      <div class="ei-top">
        <span class="ei-name">${e.name?.zh || e.id}</span>
        <span class="load-dot ${e.loadLevel || 'low'}" title="GPU load: ${e.loadLevel || 'low'}"></span>
      </div>
      <div class="ei-sub">
        <span class="mono">${e.id}</span>
        <span>${tag}</span>
      </div>
    `;
    div.onclick = () => requestSourceSwitch(e.id);
    effectList.appendChild(div);
  }
}

function switchLibrary(saved) {
  originalTab.setAttribute('aria-pressed', String(!saved));
  savedTab.setAttribute('aria-pressed', String(saved));
  categoryBar.classList.toggle('hidden', saved);
  effectList.classList.toggle('hidden', saved);
  skillLibrary.list.classList.toggle('hidden', !saved);
  searchInput.value = '';
  searchInput.placeholder = saved ? '搜索技能名称 / ID' : '搜索特效（中文 / 英文 / ID）...';
  if (saved) {
    skillLibrary.render();
    skillLibrary.refresh();
  } else {
    renderEffectList();
  }
}
document.getElementById('originalCount').textContent = allEffects.length;
originalTab.onclick = () => switchLibrary(false);
savedTab.onclick = () => switchLibrary(true);
searchInput.addEventListener('input', () => {
  if (savedTab.getAttribute('aria-pressed') === 'true') skillLibrary.render();
  else renderEffectList();
});

// --- Effect Loading & Live Controls ---
function buildOptionsUi(options) {
  optionsRow.replaceChildren(saveVariantBtn, fireballRigBtn, variantStatus);
  fireballRigBtn.classList.toggle('hidden', selectedEffectId !== 'fireball');
  saveVariantBtn.disabled = false;
  for (const [key, val] of Object.entries(options)) {
    const wrap = document.createElement('label');
    wrap.className = 'opt-control';
    const name = document.createElement('span');
    name.textContent = key;
    const input = document.createElement('input');
    const readout = document.createElement('span');
    readout.className = 'mono';
    wrap.append(name, input);
    if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val)) {
      input.type = 'color';
      input.value = val;
    } else if (typeof val === 'number') {
      const base = currentModule.defaultOptions?.[key] ?? val;
      const spec = currentEffectMeta?.optionSpecs?.[key];
      input.type = 'range';
      input.min = spec ? spec.min : Math.min(val, base, key === 'speed' ? 0.1 : 0.05);
      input.max = spec
        ? spec.max
        : Math.max(val, ['size', 'speed'].includes(key) ? 3 : key === 'density' ? 2 : Math.max(2, base * 3));
      input.step = spec ? spec.step : 'any';
      input.value = val;
      readout.textContent = `${val}${spec?.unit || ''}`;
      wrap.append(readout);
    } else if (typeof val === 'boolean') {
      input.type = 'checkbox';
      input.checked = val;
    } else {
      // Preserve opaque settings (e.g. multi-frame sequences) in the saved options.
      continue;
    }
    input.addEventListener('input', () => {
      const value = input.type === 'range' ? Number(input.valueAsNumber.toFixed(3))
        : input.type === 'checkbox' ? input.checked : input.value;
      const spec = currentEffectMeta?.optionSpecs?.[key];
      currentOptions[key] = value;
      readout.textContent = `${value}${spec?.unit || ''}`;
      variantStatus.textContent = skillLibrary.activeVariant ? '已修改' : '';
      documentVersion++;
      invalidateBuild(true);
      if (activeFx?.setOptions) {
        activeFx.setOptions({ [key]: value });
      } else if (currentModule) {
        const rebuilt = createSourcePreview(currentModule, currentOptions);
        if (activeFx) {
          scene.remove(activeFx.group);
          try { activeFx.dispose?.(); } catch (err) { console.warn(err); }
        }
        activeFx = rebuilt;
        scene.add(activeFx.group);
        activeFx.group.visible = documentMode === 'source';
      }
    });
    optionsRow.appendChild(wrap);
  }
}

function requiresLiveRenderer() {
  return currentEffectMeta?.folder === 'screen' || !!activeFx?.prepare;
}

function createSourcePreview(mod, options) {
  const fx = mod.default(structuredClone(options));
  if (fx.prepare) fx.prepare(renderer);
  if (!fx.isPass) return fx;

  // A screen pass consumes composer buffers, not a scene/camera render call.
  const play = () => { fx.reset(); fx.trigger(); };
  play();
  return {
    isPass: true,
    group: new THREE.Group(),
    duration: fx.duration,
    update: (dt) => fx.update(dt),
    reset: play,
    hit: play,
    stop: () => fx.reset(),
    setOptions: (values) => { fx.setOptions(values); play(); },
    render() {
      composer.insertPass(fx, composer.passes.indexOf(outputPass));
      try { composer.render(); } finally { composer.removePass(fx); }
    },
    dispose: () => fx.dispose(),
  };
}

function mountSource(id, mod, options = mod.defaultOptions || {}, variant = null) {
  const fx = createSourcePreview(mod, options);
  if (activeFx) {
    scene.remove(activeFx.group);
    try { activeFx.dispose?.(); } catch (error) { console.warn(error); }
  }
  selectedEffectId = id;
  currentEffectMeta = allEffects.find((e) => e.id === id) || { id };
  currentModule = mod;
  currentOptions = structuredClone(options);
  skillLibrary.setVariant(variant);
  buildOptionsUi(currentOptions);
  activeFx = fx;
  scene.add(activeFx.group);
  const duration = Number(activeFx.duration || mod.preset?.duration || 3);
  sourceDuration = Number.isFinite(duration) && duration > 0 ? Math.min(12, Math.max(1.5, Number(duration.toFixed(1)))) : 3;
  moduleLibraryView.setCurrentEffect(id);
  renderEffectList();
}

async function confirmCompositionSwitch() {
  if (skillLibrary.busy || unsavedDialog.open || skillLibrary.dialog.open) return null;
  const { state, dirty, savedId } = compositionStore;
  if (!dirty || !state.clips.length) return 'switch';
  const version = documentVersion;
  const revision = state.revision;
  document.getElementById('unsavedHint').textContent =
    `「${state.titleZh}」 · ${state.clips.length} 个片段。直接切换将${savedId ? '还原上次保存的版本' : '清除当前草稿'}。`;
  unsavedDialog.returnValue = 'cancel';
  unsavedDialog.showModal();
  const action = await new Promise((resolve) => {
    unsavedDialog.addEventListener('close', () => resolve(unsavedDialog.returnValue), { once: true });
  });
  if (version !== documentVersion || state !== compositionStore.state || revision !== state.revision) return null;
  if (action === 'discard') return 'discard';
  if (action !== 'save' || !await skillLibrary.save()) return null;
  return !compositionStore.dirty && state === compositionStore.state && version === documentVersion ? 'switch' : null;
}

async function requestSourceSwitch(id, variant = null) {
  const action = await confirmCompositionSwitch();
  if (action) await selectEffect(id, variant, action === 'discard');
}

// Startup mounts the source without discarding a persisted composition.
async function selectEffect(id, variant = null, discard = false) {
  const version = ++documentVersion;
  const state = compositionStore.state;
  const revision = state.revision;
  try {
    const mod = await loadEffectModule(id);
    if (version !== documentVersion || state !== compositionStore.state || revision !== state.revision) return;
    const saved = skillLibrary.find(compositionStore.savedId);
    const revertTo = discard && compositionStore.discardTarget(saved?.recipe);
    mountSource(id, mod, variant?.options, variant);
    documentMode = 'source';
    invalidateBuild();
    playerSyncVersion++;
    playback.sync([]);
    if (revertTo) {
      compositionStore.loadRecipe(revertTo, compositionStore.savedId);
      timelineView.setPlayheadTick(0);
    }
    setPlayerStatus('');
    cfgDuration.value = String(sourceDuration);
    elapsed = 0;
    isPlaying = true;
    playPauseBtn.textContent = '暂停';
    updateLayoutVisibility();
    if (viewMode !== 'three') await runInBrowserCompile();
  } catch (err) {
    if (version !== documentVersion) return;
    console.error(err);
    setPlayerStatus(err.message);
    setCompileStatus('err', '加载失败');
    diagnosticsContent.innerHTML = `<div class="diag-box"><h4>加载错误</h4><pre class="diag-log err">${escapeHtml(err.stack || err.message)}</pre></div>`;
  }
}

// --- In-Browser Godot 4.8 Compiler (Both Source VFX & Multi-Track Composite VFX) ---
function setCompileStatus(state, text) {
  compileStatus.className = `status-pill ${state}`;
  compileStatus.textContent = text;
}

function updateHistoryButtons() {
  const previous = compileHistory.peekUndoLabel();
  const next = compileHistory.peekRedoLabel();
  compileUndoBtn.disabled = compileBtn.disabled || !compileHistory.canUndo();
  compileRedoBtn.disabled = compileBtn.disabled || !compileHistory.canRedo();
  compileUndoBtn.title = previous ? `返回 · ${previous} (⌘/Ctrl+Z)` : '没有上一步';
  compileRedoBtn.title = next ? `重做 · ${next} (⌘/Ctrl+Shift+Z)` : '没有可重做的步骤';
}

function setCompilerBusy(busy) {
  compileBtn.disabled = applyHotEditBtn.disabled = busy;
  downloadZipBtn.disabled = verifyGodotBtn.disabled = exportLocalBtn.disabled = busy || !lastEmitted;
  updateHistoryButtons();
}

function readCompileConfig() {
  return { fps: cfgFps.value, duration: cfgDuration.value, hitAt: cfgHitAt.value, resBase: cfgResBase.value };
}

function recordBuild(label, context) {
  compileHistory.push({
    ...context,
    label,
    timestamp: Date.now(),
    previewTime: documentMode === 'composition' && compositionStore.state.loopMode === 'once'
      ? Math.min(elapsed, previewDuration) : elapsed % previewDuration,
    compiled: lastCompiled,
    emittedFiles: lastEmitted.files,
    safeId: lastEmitted.safeId,
    defaultResBase: lastEmitted.defaultResBase,
    activeFilePath,
  });
  updateHistoryButtons();
}

function showBuild(compiled, emitted, filePath = null) {
  lastCompiled = compiled;
  lastEmitted = emitted;
  lastVerifyResult = null;
  compiledSourceKey = compiled.isComposite ? '' : sourceCacheKey();
  compiledCompositionState = compiled.isComposite ? compositionStore.state : null;
  compiledCompositionRevision = compiledCompositionState?.revision ?? -1;
  previewDuration = compiled.duration;
  if (!compiled.isComposite) sourceDuration = compiled.duration;
  timelineSlider.max = String(previewDuration);
  const preferred = emitted.files.find((file) => file.path === filePath)
    || emitted.files.find((file) => compiled.isComposite ? file.path.endsWith('.tscn') : file.category === 'shader')
    || emitted.files[0];
  selectCompiledFile(preferred.path);
  renderTexturesTab();
  renderDiagnosticsTab();
}

async function ensureCompositionCompiledAndStaged() {
  if (!compositionStore.state.clips.length) {
    setCompileStatus('idle', '时间轴为空');
    godotHud.textContent = '请先添加模块到时间轴';
    return;
  }
  if (compiledCompositionState === compositionStore.state &&
      compiledCompositionRevision === compositionStore.state.revision && lastEmitted) {
    if (godotStagedId !== lastEmitted.safeId) await stageCompiledForGodotDisplay();
    else markGodotInteractiveDirty();
    return;
  }
  await runCompositionCompile();
}

async function runCompositionCompile() {
  if (!compositionStore.state.clips.length) {
    setCompileStatus('err', '时间轴无片段');
    return;
  }
  const state = structuredClone(compositionStore.state);
  const active = buildExportPlan(state);
  if (active.some(({ clip }) => clip.runtimeSource?.live)) {
    showLiveOnlyStatus('请静音或禁用标记为「实时」的片段后再编译');
    return;
  }
  await compileAndStage(state, async () => {
    const loaded = new Map();
    for (const { clip } of active) {
      if (clip.kind === 'module' && !loaded.has(clip.moduleId)) loaded.set(clip.moduleId, await loadClipAsset(clip));
    }
    return compileCompositionToGodot(state, loaded);
  });
}

function invalidateBuild(rebuild = false) {
  clearTimeout(rebuildTimer);
  compilerOperation++;
  compiledSourceKey = '';
  const message = '待编译';
  setCompileStatus('idle', message);
  godotHud.textContent = message;
  godotStagedId = null;
  godotRevision++;
  godotCtx.clearRect(0, 0, godotScreen.width, godotScreen.height);
  // Neither the live renderer nor the export actions can reuse stale output.
  lastEmitted = lastCompiled = activeFilePath = null;
  fileTree.innerHTML = textureGrid.innerHTML = '';
  activeFileName.textContent = message;
  codeContent.value = diagnosticsContent.textContent = message;
  codeContent.readOnly = copyCodeBtn.disabled = true;
  for (const control of [compareGlslBtn, glslCompareContent, applyHotEditBtn]) control.classList.add('hidden');
  setCompilerBusy(false);
  if (rebuild && viewMode !== 'three') {
    rebuildTimer = setTimeout(() => {
      if (viewMode === 'three') return;
      if (documentMode === 'composition') ensureCompositionCompiledAndStaged();
      else runInBrowserCompile();
    }, 300);
  }
}

for (const input of [cfgFps, cfgDuration, cfgHitAt]) {
  input.addEventListener('change', () => {
    if (documentMode === 'source') invalidateBuild(true);
  });
}

function showLiveOnlyStatus(message) {
  invalidateBuild();
  setCompileStatus('idle', '仅支持 Three.js 实时预览');
  activeFileName.textContent = '实时片段';
  godotHud.textContent = codeContent.value = diagnosticsContent.textContent = message;
}

async function runInBrowserCompile() {
  if (documentMode === 'composition') return runCompositionCompile();
  if (!currentModule) return;
  if (requiresLiveRenderer()) return showLiveOnlyStatus('该特效依赖 Three.js 实时渲染');
  await compileAndStage(null, async ({ effectId, sourceVariant, sourceOptions, compileConfig }) => {
    const triggerHitAt = parseFloat(compileConfig.hitAt);
    const compiled = await extractAndCompileEffect({
      effectId,
      meta: sourceVariant
        ? { ...currentEffectMeta, name: { ...currentEffectMeta.name, zh: sourceVariant.titleZh } }
        : currentEffectMeta,
      createFn: currentModule.default,
      options: sourceOptions,
      sampleFps: parseInt(compileConfig.fps, 10) || 30,
      duration: Math.max(0.5, Math.min(12, parseFloat(compileConfig.duration) || 2.5)),
      triggerHitAt: Number.isFinite(triggerHitAt) ? triggerHitAt : -1,
    });
    return { compiled, emitted: emitGodotProjectFiles(compiled) };
  });
}

async function compileAndStage(compositionState, build) {
  clearTimeout(rebuildTimer);
  const operation = ++compilerOperation;
  const version = documentVersion;
  const context = {
    documentMode,
    effectId: compositionState?.id || outputId(),
    sourceEffectId: selectedEffectId,
    sourceVariant: skillLibrary.activeVariant,
    sourceOptions: structuredClone(currentOptions),
    compileConfig: readCompileConfig(),
    compositionState,
    savedId: compositionState && compositionStore.savedId,
    dirty: compositionState && compositionStore.dirty,
  };
  const label = compositionState ? `复合编译: ${compositionState.titleZh}` : `编译: ${skillLibrary.activeVariant?.titleZh || currentEffectMeta.name?.zh || selectedEffectId}`;
  setCompilerBusy(true);
  setCompileStatus('running', compositionState ? '编译复合特效…' : '正在编译…');
  try {
    await new Promise((resolve) => setTimeout(resolve, 20));
    if (operation !== compilerOperation || version !== documentVersion) return;
    const { compiled, emitted } = await build(context);
    if (operation !== compilerOperation || version !== documentVersion) return;
    if (compositionState && compositionState.revision !== compositionStore.state.revision) {
      setCompileStatus('idle', '组合已修改，请重新编译');
      return;
    }
    showBuild(compiled, emitted);
    recordBuild(label, context);
    setCompileStatus('ok', `${compositionState ? '复合完成' : '完成'} (${compiled.compileMs}ms)`);
    if (viewMode !== 'three') await stageCompiledForGodotDisplay();
  } catch (error) {
    if (operation !== compilerOperation) return;
    console.error(error);
    setCompileStatus('err', '编译失败');
    diagnosticsContent.innerHTML = `<div class="diag-box"><h4>编译异常</h4><pre class="diag-log err">${escapeHtml(error.stack || error.message)}</pre></div>`;
  } finally {
    if (operation === compilerOperation) setCompilerBusy(false);
  }
}

async function restoreBuild(snapshot) {
  if (!snapshot) return;
  clearTimeout(rebuildTimer);
  const operation = ++compilerOperation;
  const version = ++documentVersion;
  setCompilerBusy(true);
  try {
    const sourceId = snapshot.sourceEffectId || snapshot.effectId;
    const mod = await loadEffectModule(sourceId);
    if (operation !== compilerOperation || version !== documentVersion) return;
    mountSource(sourceId, mod, snapshot.sourceOptions, snapshot.sourceVariant);
    documentMode = 'source';
    elapsed = snapshot.previewTime || 0;
    if (snapshot.documentMode === 'source') {
      if (activeFx.seek) activeFx.seek(elapsed);
      else elapsed = 0;
    }
    setPlayerStatus('');
    if (snapshot.compositionState) {
      const saved = skillLibrary.find(snapshot.savedId);
      const savedId = saved?.kind === 'composition' ? saved.id : null;
      compositionStore.loadRecipe(snapshot.compositionState, savedId, snapshot.dirty || !savedId);
      skillLibrary.render();
    }
    documentMode = snapshot.documentMode;
    updateLayoutVisibility();
    const { fps, duration, hitAt, resBase } = snapshot.compileConfig;
    cfgFps.value = fps;
    cfgDuration.value = duration;
    cfgHitAt.value = hitAt;
    cfgResBase.value = resBase;
    const emitted = createEmission(snapshot.safeId, snapshot.defaultResBase, snapshot.emittedFiles);
    showBuild(snapshot.compiled, emitted, snapshot.activeFilePath);
    timelineSlider.value = String(elapsed);
    timeLabel.textContent = `${elapsed.toFixed(2)}s / ${previewDuration.toFixed(2)}s`;
    setCompileStatus('ok', `已恢复 · ${snapshot.label}`);
    // Stage the exact stored bytes, without resampling randomized source effects.
    await Promise.all([
      stageCompiledForGodotDisplay(),
      snapshot.compositionState && syncCompositionPlayers(true),
    ]);
  } catch (error) {
    console.error(error);
    setCompileStatus('err', '恢复失败');
  } finally {
    if (operation === compilerOperation) setCompilerBusy(false);
  }
}

function compileHistoryUndo() {
  if (!compileBtn.disabled) return restoreBuild(compileHistory.undo());
}

function compileHistoryRedo() {
  if (!compileBtn.disabled) return restoreBuild(compileHistory.redo());
}

compileUndoBtn.onclick = compileHistoryUndo;
compileRedoBtn.onclick = compileHistoryRedo;
updateHistoryButtons();

let undoFocusScope = 'composition';
compilerPane.addEventListener('pointerdown', () => { undoFocusScope = 'compiler'; }, true);
for (const el of [composerTimelineEl, clipInspectorHost, moduleLibraryPane, canvasHost]) {
  el.addEventListener('pointerdown', () => { undoFocusScope = 'composition'; }, true);
}

window.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.isComposing || event.altKey || !(event.metaKey || event.ctrlKey)
      || event.key.toLowerCase() !== 'z' || event.target.isContentEditable
      || event.target.closest?.('input, textarea, select, dialog')) return;
  event.preventDefault();
  if (gizmos.dragging) return;
  const inCompiler = undoFocusScope === 'compiler' && !compilerPane.classList.contains('hidden');
  if (documentMode === 'composition' && !inCompiler) {
    if (event.shiftKey) compositionStore.redo();
    else compositionStore.undo();
  } else if (event.shiftKey) compileHistoryRedo();
  else compileHistoryUndo();
});

function getCurrentResBase() {
  return (cfgResBase.value || `res://vfx/${lastEmitted?.safeId || 'vfx'}`).trim().replace(/\/+$/, '');
}

function renderFileTree() {
  if (!lastEmitted) return;
  fileTree.innerHTML = '';
  for (const file of lastEmitted.files) {
    const div = document.createElement('div');
    div.className = `ft-item ${file.path === activeFilePath ? 'active' : ''}`;
    const sizeStr = file.size >= 1024 ? `${(file.size / 1024).toFixed(1)} KB` : `${file.size} B`;
    div.innerHTML = `<span>${file.path}</span><span class="ft-size">${file.category} · ${sizeStr}</span>`;
    div.onclick = () => {
      if (compileHistory.current) compileHistory.current.activeFilePath = file.path;
      selectCompiledFile(file.path);
    };
    fileTree.appendChild(div);
  }
}

function selectCompiledFile(path) {
  if (!lastEmitted) return;
  activeFilePath = path;
  renderFileTree();

  const file = lastEmitted.files.find((f) => f.path === path);
  if (!file) return;

  activeFileName.textContent = path;
  comparingGlsl = false;
  glslCompareContent.classList.add('hidden');
  compareGlslBtn.textContent = '对比原 GLSL';
  applyHotEditBtn.classList.add('hidden');

  if (file.category === 'shader' && file.meta?.originalFragmentShader) {
    compareGlslBtn.classList.remove('hidden');
  } else {
    compareGlslBtn.classList.add('hidden');
  }

  if (file.encoding === 'base64') {
    copyCodeBtn.disabled = true;
    codeContent.readOnly = true;
    if (file.category === 'texture') {
      codeContent.value = `[PNG Binary Texture]\nPath: ${file.path}\nSize: ${file.meta?.width}x${file.meta?.height} (${file.size} bytes)\nRepeat: ${file.meta?.repeat} | Nearest: ${file.meta?.nearest}\n\n请切换到「提取贴图」标签查看像素预览。`;
    } else {
      codeContent.value = `[Binary Geometry & Animation Bundle]\nPath: ${file.path}\nSize: ${(file.size / 1024).toFixed(2)} KB\n\n包含全部顶点/法线/UV/CUSTOM0..3 属性、索引及逐帧变换/Uniform/实例烘焙数据。`;
    }
  } else {
    copyCodeBtn.disabled = false;
    codeContent.readOnly = !(file.category === 'shader' || file.category === 'script');
    const text = typeof file.buildForBase === 'function' ? file.buildForBase(getCurrentResBase()) : file.content;
    codeContent.value = text;
  }
}

codeContent.addEventListener('input', () => {
  if (!lastEmitted || !activeFilePath) return;
  const file = lastEmitted.files.find((f) => f.path === activeFilePath);
  if (file && (file.category === 'shader' || file.category === 'script')) {
    applyHotEditBtn.classList.remove('hidden');
  }
});

applyHotEditBtn.addEventListener('click', async () => {
  const file = lastEmitted?.files.find((f) => f.path === activeFilePath);
  if (!file || !['shader', 'script'].includes(file.category) || compileBtn.disabled) return;
  const newCode = codeContent.value;
  const operation = ++compilerOperation;
  setCompilerBusy(true);
  applyHotEditBtn.textContent = bridgeState.godotAvailable ? '热重载中…' : '保存中…';
  try {
    if (bridgeState.godotAvailable) {
      await writeGodotFiles('/api/godot-patch-file', {
        effectId: lastEmitted.safeId, filePath: file.path, content: newCode,
      });
    }
    if (operation !== compilerOperation) return;
    // Commit the edit into the current emission so downloaded ZIP & local stage both reflect it.
    file.content = newCode;
    file.size = new TextEncoder().encode(newCode).length;
    if (file.category === 'shader') {
      file.meta = { ...file.meta, code: newCode };
      lastCompiled.shaders = lastCompiled.shaders.map((sh) => sh.filePath === file.path ? file.meta : sh);
    }
    lastVerifyResult = null;
    renderDiagnosticsTab();
    renderFileTree();
    if (file.path === activeFilePath && codeContent.value === newCode) applyHotEditBtn.classList.add('hidden');
    recordBuild(`热编辑: ${file.path.split('/').pop()}`, {
      ...compileHistory.current,
      compileConfig: readCompileConfig(),
    });
    setCompileStatus('ok', bridgeState.godotAvailable ? '热编辑已保存' : '代码修改已保存（下载 ZIP 生效）');
    if (bridgeState.godotAvailable) {
      if (godotStagedId !== lastEmitted.safeId) {
        await stageCompiledForGodotDisplay();
      } else {
        godotRevision++;
        godotForceReload = true;
        markGodotInteractiveDirty();
      }
    }
  } catch (error) {
    console.error(error);
    setCompileStatus('err', '热编辑保存失败');
  } finally {
    if (operation === compilerOperation) setCompilerBusy(false);
    updateGodotBridgeUi();
  }
});

compareGlslBtn.addEventListener('click', () => {
  if (!lastEmitted || !activeFilePath) return;
  const file = lastEmitted.files.find((f) => f.path === activeFilePath);
  if (!file?.meta?.originalFragmentShader) return;
  comparingGlsl = !comparingGlsl;
  if (comparingGlsl) {
    glslCompareContent.textContent =
      `// === ORIGINAL THREE.JS VERTEX SHADER ===\n${file.meta.originalVertexShader}\n\n// === ORIGINAL THREE.JS FRAGMENT SHADER ===\n${file.meta.originalFragmentShader}`;
    glslCompareContent.classList.remove('hidden');
    compareGlslBtn.textContent = '隐藏原 GLSL';
  } else {
    glslCompareContent.classList.add('hidden');
    compareGlslBtn.textContent = '对比原 GLSL';
  }
});

copyCodeBtn.addEventListener('click', async () => {
  await navigator.clipboard.writeText(codeContent.value);
  copyCodeBtn.textContent = '已复制';
  setTimeout(() => (copyCodeBtn.textContent = '复制'), 1200);
});

cfgResBase.addEventListener('input', () => {
  if (activeFilePath && activeFilePath.endsWith('.tscn')) {
    selectCompiledFile(activeFilePath);
  }
});

function renderTexturesTab() {
  if (!lastCompiled) return;
  textureGrid.innerHTML = '';
  if (lastCompiled.textures.length === 0) {
    textureGrid.innerHTML = `<div class="diag-box" style="grid-column:1/-1"><h4>无程序化纹理</h4><p style="color:var(--muted);margin:0">该特效完全由纯数学 GLSL Shader 驱动，无需任何贴图文件。</p></div>`;
    return;
  }
  for (const tex of lastCompiled.textures) {
    const card = document.createElement('div');
    card.className = 'tex-card';
    card.innerHTML = `
      <div class="tex-preview"><img src="data:image/png;base64,${tex.base64}" alt="${tex.fileName}" /></div>
      <div class="tex-meta">
        <div>${tex.fileName}</div>
        <div>${tex.width}×${tex.height} · ${(tex.pngBytes.byteLength / 1024).toFixed(1)}KB</div>
        <div>${tex.repeat ? 'Repeat' : 'Clamp'} · ${tex.nearest ? 'Nearest' : 'Linear'}</div>
      </div>
    `;
    textureGrid.appendChild(card);
  }
}

function renderDiagnosticsTab() {
  if (!lastCompiled) return;
  const parts = [];

  parts.push(`
    <div class="diag-box">
      <h4>网页编译摘要</h4>
      <pre class="diag-log ok">${escapeHtml(lastCompiled.diagnostics.join('\n'))}</pre>
    </div>
  `);

  if (lastVerifyResult) {
    const cls = lastVerifyResult.info ? 'warn' : lastVerifyResult.ok ? 'ok' : 'err';
    const title = lastVerifyResult.title || (lastVerifyResult.ok
      ? '✅ 本地 Godot 4 实机校验通过 (0 Shader/Scene 错误)'
      : '❌ 本地 Godot 4 校验发现问题');
    parts.push(`
      <div class="diag-box">
        <h4>${escapeHtml(title)}</h4>
        <pre class="diag-log ${cls}">${escapeHtml(
          `${lastVerifyResult.outDir ? `目录: ${lastVerifyResult.outDir}\n` : ''}${lastVerifyResult.stdout || ''}\n${lastVerifyResult.stderr || ''}`.trim()
        )}</pre>
      </div>
    `);
  }

  if (lastCompiled.warnings?.length > 0) {
    parts.push(`
      <div class="diag-box">
        <h4>编译器提示 (${lastCompiled.warnings.length})</h4>
        <pre class="diag-log warn">${escapeHtml(lastCompiled.warnings.join('\n'))}</pre>
      </div>
    `);
  }

  const nodeCards = lastCompiled.nodes
    .map((n) => {
      const md = n.meshData;
      const flags = [];
      if (n.kind === 'trail') flags.push(`世界空间拖尾 · ${n.baked.sampleFps} FPS`);
      if (n.sourceKind === 'emitter') flags.push(`${n.worldSpace ? '世界' : '局部'}空间粒子 · ${n.baked.sampleFps} FPS`);
      if (n.transformTrack) flags.push('TransformAnim');
      if (n.animatedUniformTracks?.length) flags.push(`${n.animatedUniformTracks.length} UniformTracks`);
      if (md?.dynamicPosFrames) flags.push('DynamicVertices');
      if (md?.dynamicColorFrames) flags.push('DynamicColors');
      if (n.instancing) flags.push(`MultiMesh(${n.instancing.maxInstances})`);
      if (n.instancing?.attrTex) flags.push(`RGBA32F InstAttr(${n.instancing.attrTex.width}×${n.instancing.attrTex.height})`);
      return `
        <div class="node-card">
          <div><b>${escapeHtml(n.name)}</b> [${n.kind} ← ${n.sourceKind || n.kind}]</div>
          <div style="color:var(--muted)">Verts: ${md?.vertexCount ?? 0} | Order: ${n.renderOrder ?? 0} | ${flags.join(' · ') || 'Static'}</div>
        </div>
      `;
    })
    .join('');

  parts.push(`
    <div class="diag-box">
      <h4>已编译 Godot 场景节点 (${lastCompiled.nodes.length})</h4>
      ${nodeCards || '<div style="color:var(--muted)">无节点</div>'}
    </div>
  `);

  diagnosticsContent.innerHTML = parts.join('');
}

// --- Export & Real Godot 4.8 Verification Actions ---
compileBtn.addEventListener('click', runInBrowserCompile);

downloadZipBtn.addEventListener('click', () => {
  if (!lastEmitted) return;
  const materialized = lastEmitted.materializeForBase(getCurrentResBase());
  const blob = buildGodotZipBlob(lastEmitted.safeId, materialized);
  triggerBlobDownload(blob, `${lastEmitted.safeId}_godot4.zip`);
});

exportLocalBtn.addEventListener('click', async () => {
  if (!lastEmitted) return;
  await bridgeReady;
  if (!bridgeState.bridge) {
    lastVerifyResult = {
      ok: false,
      info: true,
      title: 'ℹ️ 在线模式无法直接写入本地磁盘',
      stdout:
        `请直接点击左侧「📦 下载 Godot 4 ZIP」，解压后放到你的 Godot 项目目录（${getCurrentResBase()}）即可使用。\n\n` +
        `如需一键同步写入本地 Godot 项目目录，请在本地运行：\n` +
        `git clone https://github.com/948245132/godot-vfx-remix.git\n` +
        `cd godot-vfx-remix && npm install\n` +
        `VFX_EXPORT_DIR=/path/to/your-godot-project/vfx npm run dev`,
      stderr: '',
    };
    renderDiagnosticsTab();
    switchTab('diagnostics');
    return;
  }
  exportLocalBtn.disabled = true;
  exportLocalBtn.textContent = '导出中...';
  try {
    const projectBase = getCurrentResBase();
    const materialized = lastEmitted.materializeForBase(projectBase);
    const resp = await fetch('/api/export-local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ effectId: lastEmitted.safeId, files: materialized }),
    });
    const data = await resp.json();
    if (data.ok) {
      lastVerifyResult = {
        ok: true,
        outDir: data.outDir,
        stdout: `已导出 ${data.fileCount} 个 Godot 4 文件到本地目录：\n${data.outDir}\n\n将该目录复制到你的 Godot 项目对应路径（${projectBase}），或通过环境变量 VFX_EXPORT_DIR 直接指向你的 Godot 项目资源目录，实例化 ${lastEmitted.safeId}.tscn 即可使用。`,
        stderr: '',
      };
      renderDiagnosticsTab();
      switchTab('diagnostics');
    } else {
      throw new Error(data.error || 'export failed');
    }
  } catch (err) {
    lastVerifyResult = { ok: false, stderr: err.message };
    renderDiagnosticsTab();
    switchTab('diagnostics');
  } finally {
    exportLocalBtn.disabled = false;
    exportLocalBtn.textContent = '🚀 导出到本地目录';
  }
});

verifyGodotBtn.addEventListener('click', async () => {
  if (!lastEmitted) return;
  await bridgeReady;
  if (!bridgeState.godotAvailable) {
    lastVerifyResult = {
      ok: false,
      info: true,
      title: 'ℹ️ 实机 Godot 校验需要配置本地 Godot 4',
      stdout: bridgeState.bridge
        ? `未在 ${bridgeState.godotBin || '默认路径'} 检测到 Godot 4 可执行文件。\n\n` +
          `请安装 Godot 4 并指定 GODOT_BIN 环境变量后重启开发服务：\n` +
          `GODOT_BIN=/path/to/godot npm run dev`
        : `当前为 GitHub Pages 在线体验版，浏览器无法调用本机 Godot 4 进程。\n\n` +
          `你可以直接点击「📦 下载 Godot 4 ZIP」导入自己的 Godot 4 工程测试；如需实机无头校验和右侧实机预览，请在本地运行：\n` +
          `${LOCAL_GODOT_SETUP_CMD}`,
      stderr: '',
    };
    renderDiagnosticsTab();
    switchTab('diagnostics');
    return;
  }
  verifyGodotBtn.disabled = true;
  verifyGodotBtn.textContent = 'Godot 校验中...';
  try {
    const verifyBase = `res://compiled/${lastEmitted.safeId}`;
    const materialized = lastEmitted.materializeForBase(verifyBase);
    const resp = await fetch('/api/verify-godot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ effectId: lastEmitted.safeId, files: materialized }),
    });
    lastVerifyResult = await resp.json();
    setCompileStatus(lastVerifyResult.ok ? 'ok' : 'err', lastVerifyResult.ok ? 'Godot 4 校验通过' : 'Godot 校验有错误');
    renderDiagnosticsTab();
    switchTab('diagnostics');
  } catch (err) {
    lastVerifyResult = { ok: false, stderr: err.message };
    renderDiagnosticsTab();
    switchTab('diagnostics');
  } finally {
    verifyGodotBtn.disabled = false;
    verifyGodotBtn.textContent = '🧪 实机 Godot 校验';
  }
});

// --- Tabs & Playback Controls ---
function switchTab(tabId) {
  document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabId));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabId}`));
}

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

gridToggle.addEventListener('change', () => {
  grid.visible = gridToggle.checked;
  markGodotInteractiveDirty();
});
bloomToggle.addEventListener('change', () => {
  markGodotInteractiveDirty();
});
resetCamBtn.addEventListener('click', () => {
  camera.position.set(3.2, 2.4, 5.4);
  controls.target.set(0, 0.6, 0);
  controls.update();
  markGodotInteractiveDirty();
});

playPauseBtn.addEventListener('click', () => {
  isPlaying = !isPlaying;
  playPauseBtn.textContent = isPlaying ? '暂停' : '播放';
  markGodotInteractiveDirty();
});

hitBtn.addEventListener('click', () => {
  try {
    activeFx?.hit?.(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0));
  } catch {
    activeFx?.hit?.();
  }
});

stopBtn.addEventListener('click', () => activeFx?.stop?.());

resetBtn.addEventListener('click', () => {
  elapsed = 0;
  if (documentMode === 'source') activeFx?.reset?.();
  else evaluateCompositionAtTick(0);
  isPlaying = true;
  playPauseBtn.textContent = '暂停';
  markGodotInteractiveDirty();
});

timelineSlider.addEventListener('input', () => {
  isPlaying = false;
  playPauseBtn.textContent = '播放';
  elapsed = parseFloat(timelineSlider.value) || 0;
  if (documentMode === 'composition') {
    const tick = canonicalizeCompositionTick();
    evaluateCompositionAtTick(tick);
    timelineSlider.value = String(elapsed);
  } else if (activeFx?.seek) {
    activeFx.seek(elapsed);
  }
  timeLabel.textContent = `${elapsed.toFixed(2)}s / ${previewDuration.toFixed(2)}s`;
  markGodotInteractiveDirty();
});

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// --- Render Loop ---
let lastTime = performance.now();
let fpsFrames = 0;
let fpsAccum = 0;
let currentFps = 60;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  fpsFrames++;
  fpsAccum += dt;
  if (fpsAccum >= 0.5) {
    currentFps = Math.round(fpsFrames / fpsAccum);
    fpsFrames = 0;
    fpsAccum = 0;
  }

  if (isPlaying && !gizmos.dragging && (documentMode === 'source' || compositionStore.state.clips.length)) {
    if (documentMode === 'composition') {
      elapsed += dt;
      const totalTicks = Math.max(120, compositionStore.state.durationTicks || 720);
      const totalSec = ticksToSec(totalTicks);
      if ((compositionStore.state.loopMode || 'loop') === 'once' && secToTicks(elapsed) >= totalTicks) {
        elapsed = totalSec;
        isPlaying = false;
        playPauseBtn.textContent = '播放';
        scheduleGodotLosslessSettle();
      }
      const tick = canonicalizeCompositionTick();
      evaluateCompositionAtTick(tick);
      timelineSlider.value = String(Math.min(totalSec, elapsed));
      timeLabel.textContent = `${elapsed.toFixed(2)}s / ${totalSec.toFixed(2)}s`;
      godotDirty = true;
    } else if (activeFx) {
      activeFx.update?.(dt);
      elapsed += dt;
      if (activeFx.finished || elapsed > previewDuration) {
        elapsed = 0;
        activeFx.reset?.();
      }
      timelineSlider.value = String(Math.min(previewDuration, elapsed));
      timeLabel.textContent = `${elapsed.toFixed(2)}s / ${previewDuration.toFixed(2)}s`;
      godotDirty = true;
    }
  }
  if (godotWsReady && !godotWsInflight) pumpGodotWs();

  if (!gizmos.dragging) controls.update();

  if (viewMode !== 'godot') {
    const renderEffect = documentMode === 'source' ? activeFx : liveCompositionEffect;
    if (renderEffect?.render) {
      try {
        renderEffect.render(renderer, scene, camera);
      } catch {
        if (bloomToggle.checked) composer.render();
        else renderer.render(scene, camera);
      }
    } else if (bloomToggle.checked) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  if (documentMode === 'composition') {
    liveHud.textContent = `${currentFps} FPS · ${compositionStore.state.clips.length} 组合片段 · 240Hz`;
  } else if (lastCompiled) {
    liveHud.textContent = `${currentFps} FPS · ${lastCompiled.nodes.length} Nodes · ${lastCompiled.shaders.length} Shaders`;
  } else {
    liveHud.textContent = `${currentFps} FPS`;
  }
}

bridgeReady = detectLocalBridge();
startGodotPump();
renderCategories();
renderEffectList();
const moduleIndexReady = loadModuleIndex();
skillLibrary.refresh();
selectEffect(selectedEffectId);
requestAnimationFrame(animate);
