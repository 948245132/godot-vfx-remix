import * as THREE from 'three';
import { compileShaderMaterialToGodot, compileBuiltinMaterialToGodot } from './glslToGdshader.js';
import { encodeRgbaToPng, extractTextureRgba, uint8ToBase64 } from './pngEncoder.js';

const STD_VERTEX_ATTRS = new Set(['position', 'normal', 'uv', 'uv2', 'color', 'tangent']);
const SWIZZLES = ['x', 'y', 'z', 'w'];

class BinaryPacker {
  constructor() {
    this.chunks = [];
    this.byteLength = 0;
  }

  align4() {
    const rem = this.byteLength % 4;
    if (rem !== 0) {
      const pad = 4 - rem;
      this.chunks.push(new Uint8Array(pad));
      this.byteLength += pad;
    }
  }

  appendFloat32(arr) {
    this.align4();
    const f32 = arr instanceof Float32Array ? arr : new Float32Array(arr);
    const bytes = new Uint8Array(f32.buffer.slice(f32.byteOffset, f32.byteOffset + f32.byteLength));
    const offset = this.byteLength;
    this.chunks.push(bytes);
    this.byteLength += bytes.byteLength;
    return { offset, count: f32.length, byteLength: bytes.byteLength };
  }

  appendUint32(arr) {
    this.align4();
    const u32 = arr instanceof Uint32Array ? arr : new Uint32Array(arr);
    const bytes = new Uint8Array(u32.buffer.slice(u32.byteOffset, u32.byteOffset + u32.byteLength));
    const offset = this.byteLength;
    this.chunks.push(bytes);
    this.byteLength += bytes.byteLength;
    return { offset, count: u32.length, byteLength: bytes.byteLength };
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

function getAttrItemSizeType(itemSize) {
  if (itemSize === 1) return 'float';
  if (itemSize === 2) return 'vec2';
  if (itemSize === 3) return 'vec3';
  return 'vec4';
}

function readAttrAsFloat32(attr) {
  if (!attr || !attr.array) return null;
  if (attr.isInterleavedBufferAttribute) {
    const count = attr.count;
    const itemSize = attr.itemSize;
    const out = new Float32Array(count * itemSize);
    for (let i = 0; i < count; i++) {
      out[i * itemSize] = attr.getX(i);
      if (itemSize > 1) out[i * itemSize + 1] = attr.getY(i);
      if (itemSize > 2) out[i * itemSize + 2] = attr.getZ(i);
      if (itemSize > 3) out[i * itemSize + 3] = attr.getW(i);
    }
    return out;
  }
  const count = attr.count * attr.itemSize;
  const src = attr.array;
  const out = new Float32Array(count);
  if (attr.normalized) {
    let denom = 1;
    if (src instanceof Uint8Array || src instanceof Uint8ClampedArray) denom = 255;
    else if (src instanceof Int8Array) denom = 127;
    else if (src instanceof Uint16Array) denom = 65535;
    else if (src instanceof Int16Array) denom = 32767;
    for (let i = 0; i < count; i++) out[i] = src[i] / denom;
  } else {
    for (let i = 0; i < count; i++) out[i] = src[i];
  }
  return out;
}

function arraysAlmostEqual(a, b, eps = 1e-5) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i] - b[i]) > eps) return false;
  }
  return true;
}

/**
 * Packs custom per-vertex attributes into Godot CUSTOM0..3 (up to 16 floats)
 * and spills overflow into a vertex RGBA32F texture if needed.
 */
function buildVertexAttrLayout(geometry) {
  const customNames = Object.keys(geometry.attributes).filter(
    (name) => !STD_VERTEX_ATTRS.has(name) && !geometry.attributes[name]?.isInstancedBufferAttribute
  );
  const customChannels = [null, null, null, null]; // 4 x vec4
  const slotCursor = [0, 0, 0, 0];
  const vertexAttrMap = {};
  const texRows = [];
  const placements = [];

  for (const name of customNames) {
    const attr = geometry.attributes[name];
    const itemSize = Math.min(4, attr.itemSize || 1);
    const type = getAttrItemSizeType(itemSize);

    // Find a CUSTOM0..3 slot with enough remaining components
    let placed = false;
    for (let c = 0; c < 4; c++) {
      if (4 - slotCursor[c] >= itemSize) {
        const start = slotCursor[c];
        const swiz = itemSize === 4 && start === 0 ? '' : SWIZZLES.slice(start, start + itemSize).join('');
        vertexAttrMap[name] = {
          expr: swiz ? `CUSTOM${c}.${swiz}` : `CUSTOM${c}`,
          type,
          channel: c,
          offset: start,
          itemSize,
        };
        placements.push({ name, target: 'custom', channel: c, offset: start, itemSize });
        slotCursor[c] += itemSize;
        customChannels[c] = true;
        placed = true;
        break;
      }
    }
    if (!placed) {
      const row = texRows.length;
      const swiz = itemSize === 4 ? '' : SWIZZLES.slice(0, itemSize).join('');
      vertexAttrMap[name] = {
        expr: swiz
          ? `texelFetch(u__vtx_attr, ivec2(VERTEX_ID, ${row}), 0).${swiz}`
          : `texelFetch(u__vtx_attr, ivec2(VERTEX_ID, ${row}), 0)`,
        type,
        texRow: row,
        itemSize,
      };
      texRows.push({ name, itemSize });
      placements.push({ name, target: 'vtxTex', row, itemSize });
    }
  }

  return {
    vertexAttrMap,
    placements,
    usedCustomCount: customChannels.filter(Boolean).length,
    vtxTexRows: texRows,
  };
}

/**
 * Packs ALL InstancedBufferAttributes into RGBA32F texture rows indexed by INSTANCE_ID.
 */
function buildInstanceAttrLayout(geometry) {
  const instNames = Object.keys(geometry.attributes).filter(
    (name) => geometry.attributes[name]?.isInstancedBufferAttribute
  );
  const instAttrMap = {};
  const rows = []; // each row holds up to 4 floats
  let curRow = null;

  for (const name of instNames) {
    const attr = geometry.attributes[name];
    const itemSize = Math.min(4, attr.itemSize || 1);
    const type = getAttrItemSizeType(itemSize);

    if (!curRow || 4 - curRow.used < itemSize) {
      curRow = { rowIndex: rows.length, used: 0, entries: [] };
      rows.push(curRow);
    }
    const start = curRow.used;
    const swizzle = itemSize === 4 && start === 0 ? '' : SWIZZLES.slice(start, start + itemSize).join('');
    curRow.entries.push({ name, offset: start, itemSize });
    instAttrMap[name] = { row: curRow.rowIndex, swizzle, type, offset: start, itemSize };
    curRow.used += itemSize;
  }

  return { instAttrMap, rows, hasInstAttrTex: rows.length > 0 };
}

function packInstAttrFrame(geometry, instLayout, instanceCount) {
  const rowCount = instLayout.rows.length;
  if (rowCount === 0 || instanceCount <= 0) return null;
  const out = new Float32Array(instanceCount * rowCount * 4);

  for (const row of instLayout.rows) {
    for (const entry of row.entries) {
      const attr = geometry.attributes[entry.name];
      if (!attr) continue;
      const data = readAttrAsFloat32(attr);
      if (!data) continue;
      const attrCount = attr.count;
      const srcStride = attr.itemSize;
      for (let i = 0; i < instanceCount; i++) {
        const si = Math.min(i, attrCount - 1) * srcStride;
        const di = (row.rowIndex * instanceCount + i) * 4 + entry.offset;
        for (let k = 0; k < entry.itemSize; k++) {
          out[di + k] = data[si + k] ?? 0;
        }
      }
    }
  }
  return out;
}

/**
 * Extracts Godot MultiMesh 3D transform buffer (12 floats/instance, row-major 3x4 Basis+Origin)
 * from Three.js InstancedMesh (column-major 4x4 Matrix4).
 */
function extractGodotMultiMeshTransforms(instancedMesh, count) {
  const out = new Float32Array(count * 12);
  const src = instancedMesh.instanceMatrix?.array;
  if (!src) {
    // Identity fallback
    for (let i = 0; i < count; i++) {
      const o = i * 12;
      out[o] = 1; out[o + 5] = 1; out[o + 10] = 1;
    }
    return out;
  }
  for (let i = 0; i < count; i++) {
    const s = i * 16;
    const d = i * 12;
    // Three.js column-major:
    // col0 = (s+0, s+1, s+2), col1 = (s+4, s+5, s+6), col2 = (s+8, s+9, s+10), pos = (s+12, s+13, s+14)
    // Godot MultiMesh 3D transform row-major 3x4:
    // row0 = (m00, m01, m02, tx) = (s+0, s+4, s+8,  s+12)
    // row1 = (m10, m11, m12, ty) = (s+1, s+5, s+9,  s+13)
    // row2 = (m20, m21, m22, tz) = (s+2, s+6, s+10, s+14)
    out[d + 0] = src[s + 0];  out[d + 1] = src[s + 4];  out[d + 2] = src[s + 8];   out[d + 3] = src[s + 12];
    out[d + 4] = src[s + 1];  out[d + 5] = src[s + 5];  out[d + 6] = src[s + 9];   out[d + 7] = src[s + 13];
    out[d + 8] = src[s + 2];  out[d + 9] = src[s + 6];  out[d + 10] = src[s + 10]; out[d + 11] = src[s + 14];
  }
  return out;
}

function extractGodotMultiMeshColors(instancedMesh, count) {
  if (!instancedMesh.instanceColor) return null;
  const src = instancedMesh.instanceColor.array;
  const out = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    out[i * 4 + 0] = src[i * 3 + 0];
    out[i * 4 + 1] = src[i * 3 + 1];
    out[i * 4 + 2] = src[i * 3 + 2];
    out[i * 4 + 3] = 1.0;
  }
  return out;
}

function serializeUniformValue(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') return { kind: 'float', v: val };
  if (typeof val === 'boolean') return { kind: 'bool', v: val };
  if (val.isColor) return { kind: 'color', v: [val.r, val.g, val.b] }; // linear RGB
  if (val.isVector2) return { kind: 'vec2', v: [val.x, val.y] };
  if (val.isVector3) return { kind: 'vec3', v: [val.x, val.y, val.z] };
  if (val.isVector4) return { kind: 'vec4', v: [val.x, val.y, val.z, val.w] };
  if (val.isMatrix4) return { kind: 'mat4', v: Array.from(val.elements) };
  return null;
}

function uniformValuesEqual(a, b) {
  if (!a || !b || a.kind !== b.kind) return false;
  if (a.kind === 'float') return Math.abs(a.v - b.v) < 1e-5;
  if (a.kind === 'bool') return a.v === b.v;
  if (Array.isArray(a.v) && Array.isArray(b.v)) {
    if (a.v.length !== b.v.length) return false;
    for (let i = 0; i < a.v.length; i++) {
      if (Math.abs(a.v[i] - b.v[i]) > 1e-5) return false;
    }
    return true;
  }
  return false;
}

/**
 * Runs a live isolated instance of a 00GameDevs VFX, intercepts its entire Three.js scene graph
 * across the full timeline, compiles all GLSL shaders to Godot 4.8 .gdshader, extracts all
 * procedural DataTextures to PNG, and packs exact geometry & per-frame animation data.
 */
export async function extractAndCompileEffect({
  effectId,
  meta,
  createFn,
  options = {},
  sampleFps = 30,
  duration = 3.0,
  triggerHitAt = -1,
}) {
  const tStart = performance.now();
  const diagnostics = [];
  const warnings = [];

  // Spawn clean isolated VFX instance
  const fx = createFn({ ...options });
  if (!fx || !fx.group) {
    throw new Error(`Effect "${effectId}" did not return a valid { group } object.`);
  }

  const rootGroup = fx.group;
  const tempScene = new THREE.Scene();
  tempScene.add(rootGroup);

  try {
  const totalFrames = Math.max(2, Math.round(duration * sampleFps) + 1);
  const dt = 1.0 / sampleFps;

  // Registries
  const nodeMap = new Map(); // uuid -> nodeRecord
  const textureMap = new Map(); // tex.uuid -> texRecord
  const texList = [];

  function registerTexture(tex, isColor = false) {
    if (!tex || !tex.isTexture) return null;
    if (textureMap.has(tex.uuid)) return textureMap.get(tex.uuid);
    const extracted = extractTextureRgba(tex);
    if (!extracted) return null;

    const index = texList.length;
    const fileName = `tex_${index}.png`;
    const pngBytes = encodeRgbaToPng(extracted.rgba, extracted.width, extracted.height, extracted.flipY);
    const repeat =
      tex.wrapS === THREE.RepeatWrapping ||
      tex.wrapT === THREE.RepeatWrapping ||
      tex.wrapS === THREE.MirroredRepeatWrapping;
    const nearest = tex.magFilter === THREE.NearestFilter || tex.minFilter === THREE.NearestFilter;

    const rec = {
      index,
      uuid: tex.uuid,
      fileName,
      width: extracted.width,
      height: extracted.height,
      pngBytes,
      base64: uint8ToBase64(pngBytes),
      repeat,
      nearest,
      isColor,
      flipY: extracted.flipY,
    };
    textureMap.set(tex.uuid, rec);
    texList.push(rec);
    return rec;
  }

  const rootInvMat = new THREE.Matrix4();
  const relMat = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();

  let hitTriggered = false;

  // Sample every frame across the full lifecycle
  for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
    const t = frameIdx * dt;
    if (frameIdx > 0) {
      if (triggerHitAt >= 0 && !hitTriggered && t >= triggerHitAt && typeof fx.hit === 'function') {
        try {
          fx.hit(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0));
          hitTriggered = true;
          diagnostics.push(`Triggered fx.hit() at t=${t.toFixed(2)}s (frame ${frameIdx})`);
        } catch {
          try {
            fx.hit();
            hitTriggered = true;
          } catch {
            // ignore
          }
        }
      }
      if (typeof fx.update === 'function') {
        fx.update(dt);
      } else if (typeof fx.seek === 'function') {
        fx.seek(t);
      }
    } else {
      // Frame 0: advance tiny epsilon so lazily initialized elements appear
      if (typeof fx.update === 'function') {
        fx.update(0.0001);
      }
    }

    tempScene.updateMatrixWorld(true);
    rootInvMat.copy(rootGroup.matrixWorld).invert();

    // Traverse scene graph and capture all renderables
    rootGroup.traverse((obj) => {
      if (obj === rootGroup) return;
      const isMesh = obj.isMesh;
      const isInstancedMesh = obj.isInstancedMesh;
      const isInstBufGeom = isMesh && obj.geometry?.isInstancedBufferGeometry;
      const isPoints = obj.isPoints;
      const isSprite = obj.isSprite;
      const isLight = obj.isPointLight;

      if (!isMesh && !isPoints && !isSprite && !isLight) return;

      // Compute visibility up the parent chain
      let worldVisible = true;
      let p = obj;
      while (p) {
        if (!p.visible) {
          worldVisible = false;
          break;
        }
        if (p === rootGroup) break;
        p = p.parent;
      }

      // Compute transform relative to rootGroup
      relMat.multiplyMatrices(rootInvMat, obj.matrixWorld);
      relMat.decompose(tmpPos, tmpQuat, tmpScale);
      // Hidden source nodes can start at zero scale. The rotation is undefined
      // there, and a NaN would also invalidate the adjacent interpolated frame.
      if (!Number.isFinite(tmpQuat.lengthSq())) tmpQuat.identity();

      let rec = nodeMap.get(obj.uuid);
      if (!rec) {
        const index = nodeMap.size;
        const kind = isInstancedMesh
          ? 'instanced_mesh'
          : isInstBufGeom
            ? 'instanced_buffer_mesh'
            : isPoints
              ? 'points'
              : isSprite
                ? 'sprite'
                : isLight
                  ? 'point_light'
                  : 'mesh';

        const safeName = (obj.name || `${kind}_${index}`).replace(/[^a-zA-Z0-9_]/g, '_');
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;

        rec = {
          index,
          uuid: obj.uuid,
          name: `${safeName}_${index}`,
          kind,
          obj,
          material: mat || null,
          geometry: obj.geometry || null,
          renderOrder: obj.renderOrder || 0,
          frames: new Array(totalFrames).fill(null),
          // Static geometry capture
          vertexAttrLayout: null,
          instAttrLayout: null,
          basePos: null,
          baseNormal: null,
          baseUv: null,
          baseUv2: null,
          baseColor: null,
          baseColorRgba: null,
          baseIndices: null,
          dynamicPosFrames: null,
          hasDynamicVertices: false,
          dynamicColorFrames: null,
          hasDynamicColors: false,
          sourcePath: (() => {
            const parts = [];
            let cur = obj;
            while (cur && cur !== rootGroup) {
              parts.unshift(cur.name || cur.type);
              cur = cur.parent;
            }
            return parts.join('/');
          })(),
          userData: { ...(obj.userData || {}), parentPathTag: obj.parent?.userData?.supportRibbonPath || '' },
          // Instancing capture
          maxInstances: 0,
          baseInstTransforms: null,
          baseInstColors: null,
          baseInstAttr: null,
          dynamicInstTransforms: false,
          dynamicInstColors: false,
          dynamicInstAttr: false,
          instTransformFrames: [],
          instColorFrames: [],
          instAttrFrames: [],
          instCountFrames: [],
          // Uniforms capture
          uniformFrames: [],
          // Light capture
          lightFrames: [],
        };

        // Capture geometry structure on first sighting
        if (rec.geometry) {
          rec.vertexAttrLayout = buildVertexAttrLayout(rec.geometry);
          rec.instAttrLayout = buildInstanceAttrLayout(rec.geometry);
          rec.basePos = readAttrAsFloat32(rec.geometry.attributes.position);
          rec.baseNormal = readAttrAsFloat32(rec.geometry.attributes.normal);
          rec.baseUv = readAttrAsFloat32(rec.geometry.attributes.uv);
          rec.baseUv2 = readAttrAsFloat32(rec.geometry.attributes.uv2);
          rec.baseColor = readAttrAsFloat32(rec.geometry.attributes.color);
          if (rec.baseColor && rec.basePos) {
            const vcnt = Math.floor(rec.basePos.length / 3);
            const stride = Math.max(1, Math.round(rec.baseColor.length / Math.max(1, vcnt)));
            const rgba0 = new Float32Array(vcnt * 4);
            for (let v = 0; v < vcnt; v++) {
              rgba0[v * 4 + 0] = rec.baseColor[v * stride + 0] ?? 1;
              rgba0[v * 4 + 1] = rec.baseColor[v * stride + 1] ?? 1;
              rgba0[v * 4 + 2] = rec.baseColor[v * stride + 2] ?? 1;
              rgba0[v * 4 + 3] = stride >= 4 ? (rec.baseColor[v * stride + 3] ?? 1) : 1;
            }
            rec.baseColorRgba = rgba0;
          }
          if (rec.geometry.index) {
            rec.baseIndices = Uint32Array.from(rec.geometry.index.array);
          }
        } else if (isSprite) {
          // Synthesize centered 1x1 quad for Sprite
          rec.basePos = new Float32Array([
            -0.5, -0.5, 0,
             0.5, -0.5, 0,
             0.5,  0.5, 0,
            -0.5,  0.5, 0,
          ]);
          rec.baseNormal = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]);
          rec.baseUv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
          rec.baseIndices = new Uint32Array([0, 1, 2, 0, 2, 3]);
          rec.vertexAttrLayout = { vertexAttrMap: {}, placements: [], usedCustomCount: 0, vtxTexRows: [] };
          rec.instAttrLayout = { instAttrMap: {}, rows: [], hasInstAttrTex: false };
        }

        nodeMap.set(obj.uuid, rec);
      }

      // Record per-frame node transform & visibility
      rec.frames[frameIdx] = {
        visible: worldVisible,
        pos: [tmpPos.x, tmpPos.y, tmpPos.z],
        quat: [tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w],
        scale: [tmpScale.x, tmpScale.y, tmpScale.z],
      };

      // Check dynamic vertices (for regular Mesh / Points)
      if ((rec.kind === 'mesh' || rec.kind === 'points') && rec.geometry?.attributes?.position) {
        const curPos = readAttrAsFloat32(rec.geometry.attributes.position);
        if (curPos && rec.basePos && curPos.length === rec.basePos.length) {
          if (!rec.hasDynamicVertices && !arraysAlmostEqual(curPos, rec.basePos, 1e-4)) {
            rec.hasDynamicVertices = true;
            rec.dynamicPosFrames = new Array(totalFrames).fill(null);
            for (let pf = 0; pf < frameIdx; pf++) rec.dynamicPosFrames[pf] = rec.basePos;
          }
          if (rec.hasDynamicVertices) {
            rec.dynamicPosFrames[frameIdx] = curPos;
          }
        }
      }

      // Check dynamic vertex colors (RGBA) — critical for support.js batched ribbons like aegis-weave!
      if ((rec.kind === 'mesh' || rec.kind === 'points') && rec.geometry?.attributes?.color && rec.basePos) {
        const curCol = readAttrAsFloat32(rec.geometry.attributes.color);
        const vcnt = Math.floor(rec.basePos.length / 3);
        if (curCol && vcnt > 0) {
          const stride = Math.max(1, Math.round(curCol.length / vcnt));
          const curRgba = new Float32Array(vcnt * 4);
          for (let v = 0; v < vcnt; v++) {
            curRgba[v * 4 + 0] = curCol[v * stride + 0] ?? 1;
            curRgba[v * 4 + 1] = curCol[v * stride + 1] ?? 1;
            curRgba[v * 4 + 2] = curCol[v * stride + 2] ?? 1;
            curRgba[v * 4 + 3] = stride >= 4 ? (curCol[v * stride + 3] ?? 1) : 1;
          }
          if (!rec.baseColorRgba) rec.baseColorRgba = curRgba;
          if (!rec.hasDynamicColors && !arraysAlmostEqual(curRgba, rec.baseColorRgba, 1e-4)) {
            rec.hasDynamicColors = true;
            rec.dynamicColorFrames = new Array(totalFrames).fill(null);
            for (let pf = 0; pf < frameIdx; pf++) rec.dynamicColorFrames[pf] = rec.baseColorRgba;
          }
          if (rec.hasDynamicColors) {
            rec.dynamicColorFrames[frameIdx] = curRgba;
          }
        }
      }

      // Capture InstancedMesh / InstancedBufferGeometry per-frame state
      if (rec.kind === 'instanced_mesh' || rec.kind === 'instanced_buffer_mesh') {
        const count =
          rec.kind === 'instanced_mesh'
            ? Math.max(0, obj.count || 0)
            : Math.max(
                0,
                Math.min(
                  obj.geometry.instanceCount === Infinity ? 1 : obj.geometry.instanceCount || 0,
                  rec.instAttrLayout.rows.length > 0
                    ? obj.geometry.attributes[rec.instAttrLayout.rows[0].entries[0].name]?.count || 0
                    : 1
                )
              );
        rec.maxInstances = Math.max(rec.maxInstances, count);
        rec.instCountFrames[frameIdx] = count;

        if (rec.kind === 'instanced_mesh' && count > 0) {
          const xforms = extractGodotMultiMeshTransforms(obj, count);
          if (!rec.baseInstTransforms) rec.baseInstTransforms = xforms;
          else if (!rec.dynamicInstTransforms && !arraysAlmostEqual(xforms, rec.baseInstTransforms, 1e-4)) {
            rec.dynamicInstTransforms = true;
          }
          rec.instTransformFrames[frameIdx] = xforms;

          const cols = extractGodotMultiMeshColors(obj, count);
          if (cols) {
            if (!rec.baseInstColors) rec.baseInstColors = cols;
            else if (!rec.dynamicInstColors && !arraysAlmostEqual(cols, rec.baseInstColors, 1e-4)) {
              rec.dynamicInstColors = true;
            }
            rec.instColorFrames[frameIdx] = cols;
          }
        }

        if (rec.instAttrLayout.hasInstAttrTex && count > 0) {
          const packed = packInstAttrFrame(obj.geometry, rec.instAttrLayout, count);
          if (packed) {
            if (!rec.baseInstAttr) rec.baseInstAttr = packed;
            else if (!rec.dynamicInstAttr && !arraysAlmostEqual(packed, rec.baseInstAttr, 1e-4)) {
              rec.dynamicInstAttr = true;
            }
            rec.instAttrFrames[frameIdx] = packed;
          }
        }
      }

      // Capture material uniforms per frame
      if (rec.material) {
        const snap = {};
        if (rec.material.isShaderMaterial && rec.material.uniforms) {
          for (const [uName, uObj] of Object.entries(rec.material.uniforms)) {
            if (!uObj) continue;
            const val = uObj.value;
            if (val?.isTexture) {
              registerTexture(val, /color|albedo|map|diffuse|ramp|grad/i.test(uName));
            } else {
              const ser = serializeUniformValue(val);
              if (ser) snap[uName] = ser;
            }
          }
        } else {
          // Built-in Three.js materials
          if (rec.material.color) snap.u_color = serializeUniformValue(rec.material.color);
          if (rec.material.opacity !== undefined) snap.u_opacity = { kind: 'float', v: rec.material.opacity };
          if (rec.material.emissive) snap.u_emissive = serializeUniformValue(rec.material.emissive);
          if (rec.material.emissiveIntensity !== undefined) {
            snap.u_emissive_intensity = { kind: 'float', v: rec.material.emissiveIntensity };
          }
          if (rec.material.map) registerTexture(rec.material.map, true);
          if (rec.material.alphaMap) registerTexture(rec.material.alphaMap, false);
        }
        rec.uniformFrames[frameIdx] = snap;
      }

      // Capture PointLight per frame
      if (isLight) {
        rec.lightFrames[frameIdx] = {
          color: [obj.color.r, obj.color.g, obj.color.b],
          intensity: obj.intensity,
          distance: obj.distance || 8.0,
        };
      }
    });
  }

  // Note: DO NOT call fx.dispose() before packing CUSTOM0..3 / attributes!
  // fx.dispose() runs in the finally block at the very end so live geometry buffers remain intact.

  // If all nodes share a huge distant world offset (e.g. stellar-explosion castPoint = [-124, 4.8, 198]),
  // recenter around origin so Godot & CombatStudio preview cameras see it right at (0,0,0).
  const allRecs = Array.from(nodeMap.values());
  const validF0 = allRecs.map((r) => r.frames.find(Boolean)).filter(Boolean);
  if (validF0.length > 0) {
    let cx = 0, cy = 0, cz = 0;
    for (const f of validF0) { cx += f.pos[0]; cy += f.pos[1]; cz += f.pos[2]; }
    cx /= validF0.length; cy /= validF0.length; cz /= validF0.length;
    const distFromOrigin = Math.hypot(cx, cy, cz);
    const maxSpread = validF0.reduce((m, f) => Math.max(m, Math.hypot(f.pos[0] - cx, f.pos[1] - cy, f.pos[2] - cz)), 0);
    if (distFromOrigin > 15.0 && maxSpread < 10.0) {
      diagnostics.push(`Recentered distant world anchor (${cx.toFixed(1)}, ${cy.toFixed(1)}, ${cz.toFixed(1)}) -> (0, 0, 0)`);
      for (const rec of allRecs) {
        for (const fr of rec.frames) {
          if (fr) {
            fr.pos = [fr.pos[0] - cx, fr.pos[1] - cy, fr.pos[2] - cz];
          }
        }
      }
    }
  }

  // Pack geometry + animation data into BinaryPacker & compile every shader to Godot 4.8 `.gdshader`
  const packer = new BinaryPacker();
  const compiledNodes = [];
  const compiledShaders = [];

  for (const rec of nodeMap.values()) {
    // Fill any missing early/late frame entries (for nodes spawned mid-animation)
    for (let f = 0; f < totalFrames; f++) {
      if (!rec.frames[f]) {
        rec.frames[f] = { visible: false, pos: [0, 0, 0], quat: [0, 0, 0, 1], scale: [1, 1, 1] };
      }
    }

    // Check if transform or visibility animates across frames & measure active visibility window
    const f0 = rec.frames[0];
    let transformAnimated = false;
    let everVisible = Boolean(f0.visible);
    let firstVisFrame = f0.visible ? 0 : -1;
    let lastVisFrame = f0.visible ? 0 : -1;
    for (let f = 1; f < totalFrames; f++) {
      const fi = rec.frames[f];
      if (fi.visible) {
        everVisible = true;
        if (firstVisFrame === -1) firstVisFrame = f;
        lastVisFrame = f;
      }
      if (
        fi.visible !== f0.visible ||
        !arraysAlmostEqual(fi.pos, f0.pos, 1e-4) ||
        !arraysAlmostEqual(fi.quat, f0.quat, 1e-4) ||
        !arraysAlmostEqual(fi.scale, f0.scale, 1e-4)
      ) {
        transformAnimated = true;
      }
    }
    const durationTicks = Math.max(24, Math.round(duration * 240));
    const activeRangeTicks = firstVisFrame >= 0
      ? [
          Math.max(0, Math.ceil((firstVisFrame * 240) / sampleFps)),
          Math.min(durationTicks, Math.max(24, Math.ceil(((lastVisFrame + 1) * 240) / sampleFps))),
        ]
      : [0, durationTicks];

    // Pack transform track (11 floats per frame: visible, px,py,pz, qx,qy,qz,qw, sx,sy,sz)
    let transformTrack = null;
    if (transformAnimated) {
      const buf = new Float32Array(totalFrames * 11);
      for (let f = 0; f < totalFrames; f++) {
        const fi = rec.frames[f];
        const o = f * 11;
        buf[o + 0] = fi.visible ? 1.0 : 0.0;
        buf[o + 1] = fi.pos[0]; buf[o + 2] = fi.pos[1]; buf[o + 3] = fi.pos[2];
        buf[o + 4] = fi.quat[0]; buf[o + 5] = fi.quat[1]; buf[o + 6] = fi.quat[2]; buf[o + 7] = fi.quat[3];
        buf[o + 8] = fi.scale[0]; buf[o + 9] = fi.scale[1]; buf[o + 10] = fi.scale[2];
      }
      transformTrack = packer.appendFloat32(buf);
    }

    // PointLight node
    if (rec.kind === 'point_light') {
      const l0 = rec.lightFrames.find(Boolean) || { color: [1, 1, 1], intensity: 1, distance: 8 };
      const lightBuf = new Float32Array(totalFrames * 5);
      for (let f = 0; f < totalFrames; f++) {
        const lf = rec.lightFrames[f] || l0;
        const o = f * 5;
        lightBuf[o + 0] = lf.color[0];
        lightBuf[o + 1] = lf.color[1];
        lightBuf[o + 2] = lf.color[2];
        lightBuf[o + 3] = lf.intensity;
        lightBuf[o + 4] = lf.distance;
      }
      compiledNodes.push({
        index: rec.index,
        name: rec.name,
        kind: 'point_light',
        initialFrame: f0,
        transformTrack,
        lightInit: l0,
        lightTrack: packer.appendFloat32(lightBuf),
      });
      continue;
    }

    // Skip degenerate empty geometry
    if (!rec.basePos || rec.basePos.length === 0) continue;

    // Compile shader for this node's material
    const shaderIdx = compiledShaders.length;
    const shaderFile = `shaders/mat_${shaderIdx}_${rec.name}.gdshader`;
    const texBindings = {}; // uniformName -> texFileName
    const texInfoMap = new Map();

    if (rec.material?.isShaderMaterial && rec.material.uniforms) {
      for (const [uName, uObj] of Object.entries(rec.material.uniforms)) {
        if (uObj?.value?.isTexture && textureMap.has(uObj.value.uuid)) {
          const trec = textureMap.get(uObj.value.uuid);
          texBindings[uName] = trec.fileName;
          texInfoMap.set(uName, trec);
        }
      }
    } else if (rec.material) {
      if (rec.material.map && textureMap.has(rec.material.map.uuid)) {
        const trec = textureMap.get(rec.material.map.uuid);
        texBindings.u_map = trec.fileName;
        texInfoMap.set('u_map', trec);
      }
      if (rec.material.alphaMap && textureMap.has(rec.material.alphaMap.uuid)) {
        const trec = textureMap.get(rec.material.alphaMap.uuid);
        texBindings.u_alpha_map = trec.fileName;
        texInfoMap.set('u_alpha_map', trec);
      }
    }

    const isInstanced = rec.kind === 'instanced_mesh' || rec.kind === 'instanced_buffer_mesh';
    const shaderResult = rec.material?.isShaderMaterial
      ? compileShaderMaterialToGodot({
          material: rec.material,
          isInstanced,
          isInstancedMesh: rec.kind === 'instanced_mesh',
          hasInstColors: Boolean(rec.baseInstColors),
          isPoints: rec.kind === 'points',
          vertexAttrMap: rec.vertexAttrLayout?.vertexAttrMap || {},
          instAttrMap: rec.instAttrLayout?.instAttrMap || {},
          hasInstAttrTex: rec.instAttrLayout?.hasInstAttrTex || false,
          hasVtxAttrTex: (rec.vertexAttrLayout?.vtxTexRows?.length || 0) > 0,
          texInfoMap,
          shaderName: rec.name,
        })
      : compileBuiltinMaterialToGodot({
          material: rec.material || new THREE.MeshBasicMaterial(),
          isSprite: rec.kind === 'sprite',
          hasMap: Boolean(texBindings.u_map),
          hasAlphaMap: Boolean(texBindings.u_alpha_map),
          hasVertexColors: Boolean(rec.baseColor),
          shaderName: rec.name,
        });

    for (const w of shaderResult.warnings) {
      warnings.push(`[${rec.name}] ${w}`);
    }

    compiledShaders.push({
      index: shaderIdx,
      nodeName: rec.name,
      filePath: shaderFile,
      code: shaderResult.code,
      renderModes: shaderResult.renderModes,
      usesInstanceMatrix: shaderResult.usesInstanceMatrix,
      usesRootWorld: Boolean(shaderResult.usesRootWorld),
      hasInstAttrTex: shaderResult.hasInstAttrTex,
      hasVtxAttrTex: shaderResult.hasVtxAttrTex,
      warnings: shaderResult.warnings,
      originalVertexShader: shaderResult.originalVertexShader,
      originalFragmentShader: shaderResult.originalFragmentShader,
    });

    // Pack static vertex buffers
    const vertexCount = Math.floor(rec.basePos.length / 3);
    const meshData = {
      vertexCount,
      primitive: rec.kind === 'points' ? 'points' : 'triangles',
      position: packer.appendFloat32(rec.basePos),
      normal: rec.baseNormal && rec.baseNormal.length === vertexCount * 3 ? packer.appendFloat32(rec.baseNormal) : null,
      uv: rec.baseUv && rec.baseUv.length === vertexCount * 2 ? packer.appendFloat32(rec.baseUv) : null,
      uv2: rec.baseUv2 && rec.baseUv2.length === vertexCount * 2 ? packer.appendFloat32(rec.baseUv2) : null,
      color: null,
      indices: rec.baseIndices ? packer.appendUint32(rec.baseIndices) : null,
      custom: [null, null, null, null],
      vtxAttrTex: null,
      dynamicPosFrames: null,
      dynamicColorFrames: null,
    };

    // Pack vertex color as RGBA float4
    if (rec.baseColorRgba) {
      meshData.color = packer.appendFloat32(rec.baseColorRgba);
    }

    // Pack CUSTOM0..3 float4 channels
    if (rec.vertexAttrLayout && rec.geometry) {
      for (let c = 0; c < 4; c++) {
        const entries = rec.vertexAttrLayout.placements.filter((p) => p.target === 'custom' && p.channel === c);
        if (entries.length === 0) continue;
        const chanBuf = new Float32Array(vertexCount * 4);
        for (const e of entries) {
          const src = readAttrAsFloat32(rec.geometry.attributes[e.name]);
          if (!src) continue;
          const stride = rec.geometry.attributes[e.name].itemSize;
          for (let v = 0; v < vertexCount; v++) {
            for (let k = 0; k < e.itemSize; k++) {
              chanBuf[v * 4 + e.offset + k] = src[v * stride + k] ?? 0;
            }
          }
        }
        meshData.custom[c] = packer.appendFloat32(chanBuf);
      }

      // Overflow vertex attributes into RGBA32F texture
      if (rec.vertexAttrLayout.vtxTexRows.length > 0) {
        const rows = rec.vertexAttrLayout.vtxTexRows;
        const texBuf = new Float32Array(vertexCount * rows.length * 4);
        rows.forEach((r, rowIdx) => {
          const src = readAttrAsFloat32(rec.geometry.attributes[r.name]);
          if (!src) return;
          const stride = rec.geometry.attributes[r.name].itemSize;
          for (let v = 0; v < vertexCount; v++) {
            const d = (rowIdx * vertexCount + v) * 4;
            for (let k = 0; k < r.itemSize; k++) texBuf[d + k] = src[v * stride + k] ?? 0;
          }
        });
        meshData.vtxAttrTex = {
          width: vertexCount,
          height: rows.length,
          buf: packer.appendFloat32(texBuf),
        };
      }
    }

    // Pack dynamic vertex position frames
    if (rec.hasDynamicVertices && rec.dynamicPosFrames) {
      const flat = new Float32Array(totalFrames * vertexCount * 3);
      for (let f = 0; f < totalFrames; f++) {
        const fp = rec.dynamicPosFrames[f] || rec.basePos;
        flat.set(fp, f * vertexCount * 3);
      }
      meshData.dynamicPosFrames = packer.appendFloat32(flat);
    }

    // Pack dynamic vertex color RGBA frames
    if (rec.hasDynamicColors && rec.dynamicColorFrames) {
      const flat = new Float32Array(totalFrames * vertexCount * 4);
      for (let f = 0; f < totalFrames; f++) {
        const fc = rec.dynamicColorFrames[f] || rec.baseColorRgba;
        flat.set(fc, f * vertexCount * 4);
      }
      meshData.dynamicColorFrames = packer.appendFloat32(flat);
    }

    // Pack MultiMesh / Instancing data
    let instancing = null;
    if (isInstanced && rec.maxInstances > 0) {
      const maxN = rec.maxInstances;
      const countsArr = new Uint32Array(totalFrames);
      for (let f = 0; f < totalFrames; f++) countsArr[f] = rec.instCountFrames[f] ?? maxN;

      // Pad transforms to maxN per frame
      const padTransform = (src, count) => {
        const out = new Float32Array(maxN * 12);
        if (src) out.set(src.subarray(0, Math.min(src.length, maxN * 12)));
        else {
          for (let i = 0; i < count; i++) {
            out[i * 12 + 0] = 1; out[i * 12 + 5] = 1; out[i * 12 + 10] = 1;
          }
        }
        return out;
      };

      let transformData = null;
      if (rec.kind === 'instanced_mesh') {
        if (rec.dynamicInstTransforms) {
          const all = new Float32Array(totalFrames * maxN * 12);
          for (let f = 0; f < totalFrames; f++) {
            all.set(padTransform(rec.instTransformFrames[f], countsArr[f]), f * maxN * 12);
          }
          transformData = { dynamic: true, buf: packer.appendFloat32(all) };
        } else {
          transformData = { dynamic: false, buf: packer.appendFloat32(padTransform(rec.baseInstTransforms, maxN)) };
        }
      }

      let colorData = null;
      if (rec.baseInstColors) {
        const padColor = (src) => {
          const out = new Float32Array(maxN * 4);
          out.fill(1.0);
          if (src) out.set(src.subarray(0, Math.min(src.length, maxN * 4)));
          return out;
        };
        if (rec.dynamicInstColors) {
          const all = new Float32Array(totalFrames * maxN * 4);
          for (let f = 0; f < totalFrames; f++) all.set(padColor(rec.instColorFrames[f]), f * maxN * 4);
          colorData = { dynamic: true, buf: packer.appendFloat32(all) };
        } else {
          colorData = { dynamic: false, buf: packer.appendFloat32(padColor(rec.baseInstColors)) };
        }
      }

      let attrTexData = null;
      if (rec.instAttrLayout.hasInstAttrTex) {
        const rowCount = rec.instAttrLayout.rows.length;
        const padAttr = (src, count) => {
          const out = new Float32Array(rowCount * maxN * 4);
          if (!src || count <= 0) return out;
          for (let r = 0; r < rowCount; r++) {
            const srcStart = r * count * 4;
            const dstStart = r * maxN * 4;
            const copyLen = Math.min(count, maxN) * 4;
            out.set(src.subarray(srcStart, srcStart + copyLen), dstStart);
          }
          return out;
        };
        if (rec.dynamicInstAttr) {
          const all = new Float32Array(totalFrames * rowCount * maxN * 4);
          for (let f = 0; f < totalFrames; f++) {
            all.set(padAttr(rec.instAttrFrames[f], countsArr[f]), f * rowCount * maxN * 4);
          }
          attrTexData = { dynamic: true, width: maxN, height: rowCount, buf: packer.appendFloat32(all) };
        } else {
          attrTexData = {
            dynamic: false,
            width: maxN,
            height: rowCount,
            buf: packer.appendFloat32(padAttr(rec.baseInstAttr, countsArr[0] || maxN)),
          };
        }
      }

      instancing = {
        maxInstances: maxN,
        identityTransforms: rec.kind === 'instanced_buffer_mesh',
        counts: packer.appendUint32(countsArr),
        transforms: transformData,
        colors: colorData,
        attrTex: attrTexData,
      };
    }

    // Extract static & animated uniforms
    const declaredUniformNames = new Set(shaderResult.uniforms.map((u) => u.name));
    const staticUniforms = {};
    const animatedUniformTracks = [];

    const firstSnap = rec.uniformFrames.find(Boolean) || {};
    for (const [uName, val0] of Object.entries(firstSnap)) {
      if (!declaredUniformNames.has(uName)) continue;
      staticUniforms[uName] = val0;

      let changes = false;
      for (let f = 1; f < totalFrames; f++) {
        const cur = rec.uniformFrames[f]?.[uName];
        if (cur && !uniformValuesEqual(cur, val0)) {
          changes = true;
          break;
        }
      }

      if (changes) {
        const stride =
          val0.kind === 'float' || val0.kind === 'bool'
            ? 1
            : val0.kind === 'vec2'
              ? 2
              : val0.kind === 'vec3' || val0.kind === 'color'
                ? 3
                : val0.kind === 'vec4'
                  ? 4
                  : val0.kind === 'mat4'
                    ? 16
                    : 0;
        if (stride > 0) {
          const buf = new Float32Array(totalFrames * stride);
          for (let f = 0; f < totalFrames; f++) {
            const cur = rec.uniformFrames[f]?.[uName] || val0;
            if (stride === 1) {
              buf[f] = cur.kind === 'bool' ? (cur.v ? 1.0 : 0.0) : cur.v;
            } else {
              for (let k = 0; k < stride; k++) buf[f * stride + k] = cur.v[k] ?? 0;
            }
          }
          animatedUniformTracks.push({
            name: uName,
            kind: val0.kind,
            stride,
            buf: packer.appendFloat32(buf),
          });
        }
      }
    }

    // Extract Three.js raw material snapshot so ThreeModulePlayer can replay 1:1 without second transpiler
    const matObj = rec.material;
    const blendName =
      matObj?.blending === THREE.AdditiveBlending
        ? 'additive'
        : matObj?.blending === THREE.SubtractiveBlending
          ? 'subtractive'
          : matObj?.blending === THREE.MultiplyBlending
            ? 'multiply'
            : 'normal';
    const sideName =
      matObj?.side === THREE.DoubleSide ? 'double' : matObj?.side === THREE.BackSide ? 'back' : 'front';
    const liveUniforms = [];
    if (matObj?.isShaderMaterial && matObj.uniforms) {
      for (const k of [
        'uGroupToClip',
        'uClipToGroup',
        'uWorldToRoot',
        'worldToLocal',
        'cameraWorld',
        'inverseProjection',
        'uFlashCameraToLocal',
        'uFlashOrthographic',
      ]) {
        if (matObj.uniforms[k]) liveUniforms.push(k);
      }
    }
    const threeMaterial = matObj
      ? {
          type: matObj.type,
          isShaderMaterial: Boolean(matObj.isShaderMaterial),
          vertexColors: Boolean(matObj.vertexColors),
          ...(matObj.isPointsMaterial ? { size: matObj.size, sizeAttenuation: matObj.sizeAttenuation } : {}),
          vertexShader: matObj.isShaderMaterial ? matObj.vertexShader || '' : '',
          fragmentShader: matObj.isShaderMaterial ? matObj.fragmentShader || '' : '',
          defines: matObj.defines ? { ...matObj.defines } : {},
          blending: blendName,
          side: sideName,
          depthWrite: matObj.depthWrite !== false,
          depthTest: matObj.depthTest !== false,
          premultipliedAlpha: Boolean(matObj.premultipliedAlpha),
          liveUniforms,
        }
      : null;

    compiledNodes.push({
      index: rec.index,
      name: rec.name,
      sourcePath: rec.sourcePath,
      userData: rec.userData,
      everVisible,
      activeRangeTicks,
      kind: isInstanced ? 'multimesh' : 'mesh',
      sourceKind: rec.kind,
      renderOrder: rec.renderOrder,
      initialFrame: f0,
      transformTrack,
      shaderIndex: shaderIdx,
      shaderFile,
      usesInstanceMatrix: shaderResult.usesInstanceMatrix,
      usesRootWorld: Boolean(shaderResult.usesRootWorld),
      texBindings,
      staticUniforms,
      animatedUniformTracks,
      vertexAttrDefs: rec.vertexAttrLayout?.vertexAttrMap || {},
      instAttrDefs: rec.instAttrLayout?.instAttrMap || {},
      threeMaterial,
      meshData,
      instancing,
    });
  }

  const bundleBytes = packer.toUint8Array();
  const compileMs = Math.round(performance.now() - tStart);

  diagnostics.unshift(
    `Compiled "${effectId}" in ${compileMs}ms`,
    `Captured ${totalFrames} frames @ ${sampleFps}fps (${duration.toFixed(2)}s)`,
    `Nodes: ${compiledNodes.length} | Shaders: ${compiledShaders.length} | Textures: ${texList.length} | Bundle: ${(bundleBytes.byteLength / 1024).toFixed(1)} KB`
  );

  return {
    effectId,
    meta,
    options,
    sampleFps,
    duration,
    totalFrames,
    triggerHitAt,
    nodes: compiledNodes,
    shaders: compiledShaders,
    textures: texList,
    bundleBytes,
    diagnostics,
    warnings,
    compileMs,
  };
  } finally {
    try {
      fx.dispose?.();
    } catch {
      // ignore dispose errors
    }
  }
}
