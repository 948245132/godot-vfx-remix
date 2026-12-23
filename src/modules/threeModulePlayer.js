import * as THREE from 'three';
import { gunzipSync } from 'fflate';
import { wrapFragmentWithAppearance, wrapVertexWithOrbitBend, patchBuiltinMaterialAppearance, attachLiveRenderUniforms } from './shaderAppearance.js';
import { hexToLinearRgb, normalizePalette } from '../composer/palettePresets.js';

function readF32(bytes, desc) {
  return new Float32Array(bytes.buffer, bytes.byteOffset + desc.offset, desc.count);
}

function readF32Slice(bytes, desc, floatOffset, floatCount) {
  return new Float32Array(bytes.buffer, bytes.byteOffset + desc.offset + floatOffset * 4, floatCount);
}

function readU32(bytes, desc) {
  return new Uint32Array(bytes.buffer, bytes.byteOffset + desc.offset, desc.count);
}

function blendingFromName(name) {
  if (name === 'additive') return THREE.AdditiveBlending;
  if (name === 'subtractive') return THREE.SubtractiveBlending;
  if (name === 'multiply') return THREE.MultiplyBlending;
  return THREE.NormalBlending;
}

function sideFromName(name) {
  if (name === 'double') return THREE.DoubleSide;
  if (name === 'back') return THREE.BackSide;
  return THREE.FrontSide;
}

export async function loadModuleTexture(loader, url, tex) {
  const loaded = await loader.loadAsync(url);
  loaded.wrapS = loaded.wrapT = tex.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  loaded.minFilter = loaded.magFilter = tex.nearest ? THREE.NearestFilter : THREE.LinearFilter;
  loaded.flipY = Boolean(tex.flipY);
  loaded.generateMipmaps = false;
  loaded.colorSpace = tex.isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  loaded.needsUpdate = true;
  return loaded;
}

/**
 * Shared immutable module asset cache (stores decompressed binary buffer + parsed ModuleIR + shared textures).
 */
export class ModuleAssetCache {
  constructor() {
    this.assets = new Map(); // moduleId -> Promise<ModuleAsset>
    this.resolved = new Map(); // moduleId -> ModuleAsset (synchronous lookup after load)
    this.failed = new Set(); // moduleId -> failed load marker
    this.textureCache = new Map(); // texUrl -> THREE.Texture
  }

  getResolved(id) {
    return this.resolved.get(id) || null;
  }

  getLoadState(id) {
    if (this.resolved.has(id)) return 'loaded';
    if (this.failed.has(id)) return 'failed';
    return 'loading';
  }

  markFailed(id) {
    this.assets.delete(id);
    this.resolved.delete(id);
    this.failed.add(id);
  }

  async load(indexEntry) {
    if (this.assets.has(indexEntry.id)) return this.assets.get(indexEntry.id);
    this.failed.delete(indexEntry.id);
    const promise = this._fetchAsset(indexEntry).then((asset) => {
      this.failed.delete(indexEntry.id);
      this.resolved.set(indexEntry.id, asset);
      return asset;
    }).catch((error) => {
      this.assets.delete(indexEntry.id);
      this.failed.add(indexEntry.id);
      throw error;
    });
    this.assets.set(indexEntry.id, promise);
    return promise;
  }

  registerRuntimeAsset(id, asset) {
    this.failed.delete(id);
    this.resolved.set(id, asset);
    this.assets.set(id, Promise.resolve(asset));
  }

  async _fetchAsset(entry) {
    const [modResp, binResp] = await Promise.all([
      fetch(entry.moduleUrl),
      fetch(entry.bundleUrl),
    ]);
    if (!modResp.ok) throw new Error(`Failed to load module JSON: ${entry.moduleUrl}`);
    if (!binResp.ok) throw new Error(`Failed to load module bundle: ${entry.bundleUrl}`);
    const ir = await modResp.json();
    const rawBuf = new Uint8Array(await binResp.arrayBuffer());
    // Vite/HTTP servers may serve .gz with Content-Encoding: gzip (browser fetch auto-decompresses).
    // Check gzip magic bytes (0x1f 0x8b) so we never double-gunzip already-decompressed buffers!
    const isGzip = rawBuf.length >= 2 && rawBuf[0] === 0x1f && rawBuf[1] === 0x8b;
    const bundleBytes = isGzip ? gunzipSync(rawBuf) : rawBuf;

    // Load shared textures for this module
    const textures = {};
    const loader = new THREE.TextureLoader();
    for (const tex of ir.textures || []) {
      const texUrl = `${entry.baseUrl}/textures/${tex.fileName}`;
      let t = this.textureCache.get(texUrl);
      if (!t) {
        t = await loadModuleTexture(loader, texUrl, tex);
        this.textureCache.set(texUrl, t);
      }
      textures[tex.fileName] = t;
    }

    return { entry, ir, bundleBytes, textures };
  }
}

/**
 * Plays a single decomposed ModuleIR instance inside Three.js with independent
 * transform, appearance (tint/opacity/emission), time window, and dynamic tracks.
 * Multiple clips of the same module can play simultaneously with ZERO cross-talk!
 */
export class ThreeModulePlayer {
  constructor(asset) {
    this.asset = asset;
    this.ir = asset.ir;
    this.bundle = asset.bundleBytes;
    this.root = new THREE.Group();
    this.root.name = `Clip_${this.ir.id}`;

    this.tintColor = new THREE.Color(1, 1, 1);
    this.opacity = 1.0;
    this.emission = 1.0;
    this.bendContext = {
      active: false,
      strength: 0,
      radius: 1,
      signOmega: 1,
      axisMode: 0,
      orbitWorld: new THREE.Matrix4(),
      orbitInv: new THREE.Matrix4(),
    };

    this.nodeStates = [];
    this.disposables = [];

    try {
      if (asset.createLiveEffect) {
        this.liveEffect = asset.createLiveEffect();
        this.liveTime = 0;
        this.root.add(this.liveEffect.group);
        this.disposables.push(this.liveEffect);
      }
      this._buildNodes();
      this.seekTicks(0);
    } catch (error) {
      this.dispose();
      throw new Error(`模块 ${this.ir.id} 初始化失败: ${error.message}`, { cause: error });
    }
  }

  _buildNodes() {
    const bundle = this.bundle;

    for (const nd of this.ir.nodes || []) {
      if (nd.kind === 'point_light') {
        const l0 = nd.lightInit || { color: [1, 1, 1], intensity: 1, distance: 8 };
        const light = new THREE.PointLight(
          new THREE.Color(l0.color[0], l0.color[1], l0.color[2]),
          l0.intensity,
          l0.distance
        );
        this._applyFrameTransform(light, nd.initialFrame);
        this.root.add(light);
        this.nodeStates.push({ meta: nd, obj: light, mat: null, geom: null });
        continue;
      }

      const md = nd.meshData;
      if (!md?.position) throw new Error(`${nd.name} 缺少顶点位置`);

      const isPoints = nd.sourceKind === 'points' || md.primitive === 'points';
      const isInstancedBuf = nd.sourceKind === 'instanced_buffer_mesh' || nd.instancing?.identityTransforms;
      const isInstancedMesh = !isInstancedBuf && (nd.sourceKind === 'instanced_mesh' || !!nd.instancing);
      const capacity = nd.instancing?.maxInstances ?? 0;
      const geom = isInstancedBuf ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry();
      if (isInstancedBuf) geom.instanceCount = capacity;
      this.disposables.push(geom);

      // Static or dynamic position buffer (independent copy if dynamic!)
      const basePos = readF32(bundle, md.position);
      const posArr = md.dynamicPosFrames ? new Float32Array(basePos) : basePos;
      const posAttr = new THREE.BufferAttribute(posArr, 3);
      if (md.dynamicPosFrames) posAttr.setUsage(THREE.DynamicDrawUsage);
      geom.setAttribute('position', posAttr);

      if (md.normal) geom.setAttribute('normal', new THREE.BufferAttribute(readF32(bundle, md.normal), 3));
      if (md.uv) geom.setAttribute('uv', new THREE.BufferAttribute(readF32(bundle, md.uv), 2));
      if (md.uv2) geom.setAttribute('uv2', new THREE.BufferAttribute(readF32(bundle, md.uv2), 2));

      let colorAttr = null;
      if (md.color) {
        const baseCol = readF32(bundle, md.color);
        const colArr = md.dynamicColorFrames ? new Float32Array(baseCol) : baseCol;
        colorAttr = new THREE.BufferAttribute(colArr, 4);
        if (md.dynamicColorFrames) colorAttr.setUsage(THREE.DynamicDrawUsage);
        geom.setAttribute('color', colorAttr);
      }

      if (md.indices) {
        geom.setIndex(new THREE.BufferAttribute(readU32(bundle, md.indices), 1));
      }

      // Restore original custom per-vertex attributes from packed CUSTOM0..3 / vtxAttrTex
      if (nd.vertexAttrDefs) {
        const vCount = md.vertexCount;
        for (const [attrName, info] of Object.entries(nd.vertexAttrDefs)) {
          const itemSize = info.itemSize || 1;
          const out = new Float32Array(vCount * itemSize);
          if (info.channel !== undefined && md.custom?.[info.channel]) {
            const chan = readF32(bundle, md.custom[info.channel]);
            for (let v = 0; v < vCount; v++) {
              for (let k = 0; k < itemSize; k++) {
                out[v * itemSize + k] = chan[v * 4 + info.offset + k] ?? 0;
              }
            }
          } else if (info.texRow !== undefined && md.vtxAttrTex?.buf) {
            const tex = readF32(bundle, md.vtxAttrTex.buf);
            for (let v = 0; v < vCount; v++) {
              const s = (info.texRow * vCount + v) * 4;
              for (let k = 0; k < itemSize; k++) out[v * itemSize + k] = tex[s + k] ?? 0;
            }
          }
          geom.setAttribute(attrName, new THREE.BufferAttribute(out, itemSize));
        }
      }

      // Restore InstancedBufferAttributes for InstancedBufferGeometry / InstancedMesh
      const instAttrBuffers = [];
      if (nd.instancing?.attrTex && nd.instAttrDefs) {
        const maxN = nd.instancing.maxInstances;
        const at = nd.instancing.attrTex;
        const frame0 = readF32Slice(bundle, at.buf, 0, at.width * at.height * 4);
        for (const [attrName, info] of Object.entries(nd.instAttrDefs)) {
          const itemSize = info.itemSize || 1;
          const arr = new Float32Array(maxN * itemSize);
          for (let i = 0; i < maxN; i++) {
            const s = (info.row * at.width + i) * 4 + (info.offset || 0);
            for (let k = 0; k < itemSize; k++) arr[i * itemSize + k] = frame0[s + k] ?? 0;
          }
          const attr = new THREE.InstancedBufferAttribute(arr, itemSize);
          if (at.dynamic) attr.setUsage(THREE.DynamicDrawUsage);
          geom.setAttribute(attrName, attr);
          instAttrBuffers.push({ attr, info, itemSize });
        }
      }

      // Build independent Three.js Material (reusing original GLSL + appearance wrapper!)
      const matDef = nd.threeMaterial || {};
      let mat;
      if (matDef.isShaderMaterial && matDef.vertexShader && matDef.fragmentShader) {
        const uniforms = {
          uVfxTint: { value: this.tintColor.clone() },
          uVfxOpacity: { value: this.opacity },
          uVfxEmission: { value: this.emission },
          uVfxPalEnabled: { value: 0.0 },
          uVfxPalEdge: { value: new THREE.Vector3(0.266, 0.066, 0.031) },
          uVfxPalMid: { value: new THREE.Vector3(1.0, 0.415, 0.102) },
          uVfxPalCore: { value: new THREE.Vector3(1.0, 0.949, 0.8) },
          uVfxPalStrength: { value: 1.0 },
          uVfxPalExposure: { value: 1.0 },
          uVfxBendParams: { value: new THREE.Vector4(0, 1, 1, 0) },
          uVfxOrbitWorld: { value: new THREE.Matrix4() },
          uVfxOrbitInv: { value: new THREE.Matrix4() },
          uVfxOrbitToView: { value: new THREE.Matrix4() },
          uVfxViewToOrbit: { value: new THREE.Matrix4() },
          uVfxOrbitToClip: { value: new THREE.Matrix4() },
          uVfxClipToOrbit: { value: new THREE.Matrix4() },
        };
        // Static scalar/vector/color/mat4 uniforms
        for (const [uName, uVal] of Object.entries(nd.staticUniforms || {})) {
          uniforms[uName] = { value: this._deserializeUniform(uVal) };
        }
        // Live camera/root matrix uniform slots
        for (const liveName of matDef.liveUniforms || []) {
          if (!uniforms[liveName]) {
            uniforms[liveName] = { value: liveName === 'uFlashOrthographic' ? 0.0 : new THREE.Matrix4() };
          }
        }
        // Shared texture bindings
        for (const [uName, texFile] of Object.entries(nd.texBindings || {})) {
          uniforms[uName] = { value: this.asset.textures?.[texFile] ?? null };
        }

        mat = new THREE.ShaderMaterial({
          vertexShader: wrapVertexWithOrbitBend(matDef.vertexShader),
          fragmentShader: wrapFragmentWithAppearance(matDef.fragmentShader, Boolean(matDef.premultipliedAlpha)),
          uniforms,
          defines: { ...(matDef.defines || {}) },
          vertexColors: Boolean(matDef.vertexColors),
          transparent: true,
          blending: blendingFromName(matDef.blending),
          side: sideFromName(matDef.side),
          depthWrite: matDef.depthWrite !== false,
          depthTest: matDef.depthTest !== false,
          premultipliedAlpha: Boolean(matDef.premultipliedAlpha),
        });
      } else {
        const col0 = nd.staticUniforms?.u_color?.v || [1, 1, 1];
        const op0 = nd.staticUniforms?.u_opacity?.v ?? 1.0;
        const Material = isPoints ? THREE.PointsMaterial : THREE.MeshBasicMaterial;
        mat = new Material({
          ...(isPoints ? { size: matDef.size ?? 1, sizeAttenuation: matDef.sizeAttenuation ?? true } : {}),
          vertexColors: matDef.vertexColors ?? Boolean(md.color),
          color: new THREE.Color(col0[0], col0[1], col0[2]),
          opacity: op0,
          transparent: true,
          blending: blendingFromName(matDef.blending),
          side: sideFromName(matDef.side),
          depthWrite: matDef.depthWrite !== false,
          depthTest: matDef.depthTest !== false,
          map: this.asset.textures?.[nd.texBindings?.u_map] ?? null,
          alphaMap: this.asset.textures?.[nd.texBindings?.u_alpha_map] ?? null,
        });
        patchBuiltinMaterialAppearance(mat, {
          uVfxTint: { value: this.tintColor.clone() },
          uVfxOpacity: { value: this.opacity },
          uVfxEmission: { value: this.emission },
          uVfxPalEnabled: { value: 0.0 },
          uVfxPalEdge: { value: new THREE.Vector3(0.266, 0.066, 0.031) },
          uVfxPalMid: { value: new THREE.Vector3(1.0, 0.415, 0.102) },
          uVfxPalCore: { value: new THREE.Vector3(1.0, 0.949, 0.8) },
          uVfxPalStrength: { value: 1.0 },
          uVfxPalExposure: { value: 1.0 },
          uVfxBendParams: { value: new THREE.Vector4(0, 1, 1, 0) },
          uVfxOrbitToView: { value: new THREE.Matrix4() },
          uVfxClipToOrbit: { value: new THREE.Matrix4() },
        });
      }

      this.disposables.push(mat);
      let obj;
      if (isInstancedMesh) {
        obj = new THREE.InstancedMesh(geom, mat, capacity);
        this.disposables.push(obj);
        if (nd.instancing?.transforms && !nd.instancing.transforms.dynamic) {
          this._applyInstancedMatrices(obj, nd.instancing.transforms.buf, 0, nd.instancing.maxInstances);
        }
        if (nd.instancing?.colors && !nd.instancing.colors.dynamic) {
          this._applyInstancedColors(obj, nd.instancing.colors.buf, 0, nd.instancing.maxInstances);
        }
      } else if (isPoints) {
        obj = new THREE.Points(geom, mat);
      } else {
        obj = new THREE.Mesh(geom, mat);
      }

      obj.name = nd.name;
      obj.renderOrder = nd.renderOrder || 0;
      obj.frustumCulled = false;
      this._applyFrameTransform(obj, nd.initialFrame);
      attachLiveRenderUniforms(obj, mat, this.root, this.bendContext);

      this.root.add(obj);
      this.nodeStates.push({
        meta: nd,
        obj,
        mat,
        geom,
        posAttr,
        colorAttr,
        instAttrBuffers,
      });
    }
  }

  _deserializeUniform(uVal) {
    if (!uVal) return 0;
    switch (uVal.kind) {
      case 'float': return uVal.v;
      case 'bool': return Boolean(uVal.v);
      case 'color': return new THREE.Color(uVal.v[0], uVal.v[1], uVal.v[2]);
      case 'vec2': return new THREE.Vector2(uVal.v[0], uVal.v[1]);
      case 'vec3': return new THREE.Vector3(uVal.v[0], uVal.v[1], uVal.v[2]);
      case 'vec4': return new THREE.Vector4(uVal.v[0], uVal.v[1], uVal.v[2], uVal.v[3]);
      case 'mat4': return new THREE.Matrix4().fromArray(uVal.v);
      default: return 0;
    }
  }

  _applyFrameTransform(obj, fr) {
    if (!fr) return;
    obj.visible = Boolean(fr.visible ?? true);
    if (fr.pos) obj.position.fromArray(fr.pos);
    if (fr.quat) {
      obj.quaternion.fromArray(fr.quat);
      if (!Number.isFinite(obj.quaternion.lengthSq())) obj.quaternion.identity();
    }
    if (fr.scale) obj.scale.fromArray(fr.scale);
  }

  _applyInstancedMatrices(mesh, bufDesc, frameIdx, count) {
    const floats = readF32Slice(this.bundle, bufDesc, frameIdx * count * 12, count * 12);
    const m = new THREE.Matrix4();
    const e = m.elements;
    for (let i = 0; i < count; i++) {
      const o = i * 12;
      // Godot row-major 3x4 -> Three.js column-major 4x4
      e[0] = floats[o + 0]; e[4] = floats[o + 1]; e[8]  = floats[o + 2];  e[12] = floats[o + 3];
      e[1] = floats[o + 4]; e[5] = floats[o + 5]; e[9]  = floats[o + 6];  e[13] = floats[o + 7];
      e[2] = floats[o + 8]; e[6] = floats[o + 9]; e[10] = floats[o + 10]; e[14] = floats[o + 11];
      e[3] = 0;             e[7] = 0;             e[11] = 0;              e[15] = 1;
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  _applyInstancedColors(mesh, bufDesc, frameIdx, count) {
    const floats = readF32Slice(this.bundle, bufDesc, frameIdx * count * 4, count * 4);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      c.setRGB(floats[i * 4], floats[i * 4 + 1], floats[i * 4 + 2]);
      mesh.setColorAt(i, c);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  setEnabled(enabled) {
    this.root.visible = Boolean(enabled);
  }

  setTransform({ offset = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1] }) {
    this.root.position.set(offset[0], offset[1], offset[2]);
    this.root.rotation.order = 'YXZ';
    this.root.rotation.set(
      THREE.MathUtils.degToRad(rotation[0]),
      THREE.MathUtils.degToRad(rotation[1]),
      THREE.MathUtils.degToRad(rotation[2])
    );
    const sx = Math.abs(scale[0]) < 1e-4 ? 1e-4 : scale[0];
    const sy = Math.abs(scale[1]) < 1e-4 ? 1e-4 : scale[1];
    const sz = Math.abs(scale[2]) < 1e-4 ? 1e-4 : scale[2];
    this.root.scale.set(sx, sy, sz);
  }

  setOrbitBend(bendState) {
    if (!bendState || !bendState.active) {
      this.bendContext.active = false;
      this.bendContext.strength = 0;
      return;
    }
    this.bendContext.active = true;
    this.bendContext.strength = bendState.strength;
    this.bendContext.radius = bendState.radius;
    this.bendContext.signOmega = bendState.signOmega;
    this.bendContext.axisMode = bendState.axis === 'z' ? 1.0 : 0.0;
    this.bendContext.orbitWorld.copy(bendState.orbitWorld);
    this.bendContext.orbitInv.copy(bendState.orbitInv);
  }

  setAppearance({ tint = '#ffffff', opacity = 1.0, emission = 1.0, palette = null, renderOrder = 0 }) {
    this.tintColor.set(tint); // Three.js Color.set('#rrggbb') converts sRGB -> linear automatically!
    this.opacity = opacity;
    this.emission = emission;
    const clipOrder = Number(renderOrder) || 0;
    const pal = normalizePalette(palette);
    const edgeLin = hexToLinearRgb(pal.edge, [0.266, 0.066, 0.031]);
    const midLin = hexToLinearRgb(pal.mid, [1.0, 0.415, 0.102]);
    const coreLin = hexToLinearRgb(pal.core, [1.0, 0.949, 0.8]);

    for (const st of this.nodeStates) {
      if (st.obj && st.meta.kind !== 'point_light') {
        st.obj.renderOrder = Math.max(-128, Math.min(127, Math.round((st.meta.renderOrder || 0) + clipOrder)));
      }
      const u = st.mat?.uniforms || st.mat?.userData?.vfxUniforms;
      if (u) {
        if (u.uVfxTint) u.uVfxTint.value.copy(this.tintColor);
        if (u.uVfxOpacity) u.uVfxOpacity.value = opacity;
        if (u.uVfxEmission) u.uVfxEmission.value = emission;
        if (u.uVfxPalEnabled) {
          u.uVfxPalEnabled.value = pal.enabled ? 1.0 : 0.0;
          u.uVfxPalEdge.value.set(edgeLin[0], edgeLin[1], edgeLin[2]);
          u.uVfxPalMid.value.set(midLin[0], midLin[1], midLin[2]);
          u.uVfxPalCore.value.set(coreLin[0], coreLin[1], coreLin[2]);
          u.uVfxPalStrength.value = pal.strength;
          u.uVfxPalExposure.value = pal.exposure;
        }
      }
    }
  }

  seekTicks(localTick, lockOrigin = false) {
    if (this.liveEffect) {
      const time = Math.max(0, localTick / 240);
      if (this.liveEffect.seek) {
        this.liveEffect.seek(time);
      } else {
        if (time < this.liveTime) {
          this.liveEffect.reset();
          this.liveTime = 0;
        }
        // Rewindable simulation with a bounded integration step for scrubbing.
        while (this.liveTime < time) {
          const next = Math.min(time, this.liveTime + 1 / 30);
          this.liveEffect.update(next - this.liveTime);
          this.liveTime = next;
        }
      }
      this.root.updateMatrixWorld(true);
      return;
    }
    const fps = this.ir.sampleFps || 30;
    const totalFrames = this.ir.totalFrames || 1;
    const fPos = Math.max(0, Math.min(totalFrames - 1, (localTick * fps) / 240));
    const f0 = Math.floor(fPos);
    const f1 = Math.min(f0 + 1, totalFrames - 1);
    const frac = fPos - f0;

    const q0 = new THREE.Quaternion();
    const q1 = new THREE.Quaternion();

    for (const st of this.nodeStates) {
      const nd = st.meta;
      const obj = st.obj;

      // 1. Animated transform & visibility
      if (nd.transformTrack) {
        const t0 = readF32Slice(this.bundle, nd.transformTrack, f0 * 11, 11);
        const t1 = readF32Slice(this.bundle, nd.transformTrack, f1 * 11, 11);
        obj.visible = t0[0] > 0.5;
        obj.position.set(
          t0[1] + (t1[1] - t0[1]) * frac,
          t0[2] + (t1[2] - t0[2]) * frac,
          t0[3] + (t1[3] - t0[3]) * frac
        );
        q0.set(t0[4], t0[5], t0[6], t0[7]).normalize();
        q1.set(t1[4], t1[5], t1[6], t1[7]).normalize();
        if (!Number.isFinite(q0.lengthSq())) q0.identity();
        if (!Number.isFinite(q1.lengthSq())) q1.copy(q0);
        obj.quaternion.copy(q0).slerp(q1, frac);
        obj.scale.set(
          t0[8] + (t1[8] - t0[8]) * frac,
          t0[9] + (t1[9] - t0[9]) * frac,
          t0[10] + (t1[10] - t0[10]) * frac
        );
      } else {
        obj.visible = Boolean(nd.initialFrame?.visible ?? true);
        obj.position.fromArray(nd.initialFrame?.pos || [0, 0, 0]);
      }

      if (nd.kind === 'point_light' && nd.lightTrack) {
        const lf = readF32Slice(this.bundle, nd.lightTrack, f0 * 5, 5);
        obj.color.setRGB(lf[0] * this.tintColor.r, lf[1] * this.tintColor.g, lf[2] * this.tintColor.b);
        obj.intensity = lf[3] * this.emission * this.opacity;
        obj.distance = Math.max(0.5, lf[4]);
        continue;
      }

      // 2. Animated shader uniforms
      if (st.mat && nd.animatedUniformTracks) {
        for (const tr of nd.animatedUniformTracks) {
          const uObj = st.mat.uniforms?.[tr.name];
          const v0 = readF32Slice(this.bundle, tr.buf, f0 * tr.stride, tr.stride);
          const v1 = readF32Slice(this.bundle, tr.buf, f1 * tr.stride, tr.stride);
          if (!uObj) {
            // Built-in materials store raw animated values; patchBuiltinMaterialAppearance applies
            // clip tint/opacity/emission/palette once in the fragment shader (matches Godot 4.8).
            const sample = (i) => v0[i] + (v1[i] - v0[i]) * frac;
            if (tr.name === 'u_opacity') st.mat.opacity = sample(0);
            if (tr.name === 'u_color' && st.mat.color) {
              st.mat.color.setRGB(sample(0), sample(1), sample(2));
            }
            continue;
          }
          if (tr.kind === 'float') uObj.value = v0[0] + (v1[0] - v0[0]) * frac;
          else if (tr.kind === 'bool') uObj.value = v0[0] > 0.5;
          else if (tr.kind === 'mat4') uObj.value.fromArray(v0);
          else if (tr.kind === 'vec2') uObj.value.set(v0[0] + (v1[0] - v0[0]) * frac, v0[1] + (v1[1] - v0[1]) * frac);
          else if (tr.kind === 'vec3') {
            uObj.value.set(
              v0[0] + (v1[0] - v0[0]) * frac,
              v0[1] + (v1[1] - v0[1]) * frac,
              v0[2] + (v1[2] - v0[2]) * frac
            );
          } else if (tr.kind === 'color') {
            uObj.value.setRGB(
              v0[0] + (v1[0] - v0[0]) * frac,
              v0[1] + (v1[1] - v0[1]) * frac,
              v0[2] + (v1[2] - v0[2]) * frac
            );
          } else if (tr.kind === 'vec4') {
            uObj.value.set(
              v0[0] + (v1[0] - v0[0]) * frac,
              v0[1] + (v1[1] - v0[1]) * frac,
              v0[2] + (v1[2] - v0[2]) * frac,
              v0[3] + (v1[3] - v0[3]) * frac
            );
          }
        }
      }

      // 3. Dynamic vertex positions
      const md = nd.meshData;
      if (md?.dynamicPosFrames && st.posAttr) {
        const cnt = md.vertexCount * 3;
        const p0 = readF32Slice(this.bundle, md.dynamicPosFrames, f0 * cnt, cnt);
        const p1 = readF32Slice(this.bundle, md.dynamicPosFrames, f1 * cnt, cnt);
        const dst = st.posAttr.array;
        for (let i = 0; i < cnt; i++) dst[i] = p0[i] + (p1[i] - p0[i]) * frac;
        st.posAttr.needsUpdate = true;
      }

      // 4. Dynamic vertex colors RGBA
      if (md?.dynamicColorFrames && st.colorAttr) {
        const cnt = md.vertexCount * 4;
        const c0 = readF32Slice(this.bundle, md.dynamicColorFrames, f0 * cnt, cnt);
        const c1 = readF32Slice(this.bundle, md.dynamicColorFrames, f1 * cnt, cnt);
        const dst = st.colorAttr.array;
        for (let i = 0; i < cnt; i++) dst[i] = c0[i] + (c1[i] - c0[i]) * frac;
        st.colorAttr.needsUpdate = true;
      }

      // 5. Dynamic instancing (count, transforms, colors, instAttr)
      if (nd.instancing) {
        const inst = nd.instancing;
        const counts = inst.counts && readU32(this.bundle, inst.counts);
        const curCount = Math.max(0, Math.min(inst.maxInstances, counts?.[f0] ?? inst.maxInstances));
        if (obj.isInstancedMesh) obj.count = curCount;
        else if (st.geom?.isInstancedBufferGeometry) st.geom.instanceCount = curCount;

        if (obj.isInstancedMesh && inst.transforms?.dynamic) {
          this._applyInstancedMatrices(obj, inst.transforms.buf, f0, inst.maxInstances);
        }
        if (obj.isInstancedMesh && inst.colors?.dynamic) {
          this._applyInstancedColors(obj, inst.colors.buf, f0, inst.maxInstances);
        }
        if (inst.attrTex?.dynamic && st.instAttrBuffers?.length) {
          const at = inst.attrTex;
          const frameFloats = readF32Slice(this.bundle, at.buf, f0 * at.width * at.height * 4, at.width * at.height * 4);
          for (const { attr, info, itemSize } of st.instAttrBuffers) {
            const dst = attr.array;
            for (let i = 0; i < inst.maxInstances; i++) {
              const s = (info.row * at.width + i) * 4 + (info.offset || 0);
              for (let k = 0; k < itemSize; k++) dst[i * itemSize + k] = frameFloats[s + k] ?? 0;
            }
            attr.needsUpdate = true;
          }
        }
      }
    }
    if (lockOrigin) {
      const origin = this.nodeStates.find((st) => st.meta.transformTrack)?.obj.position.clone();
      if (origin) for (const { obj } of this.nodeStates) obj.position.sub(origin);
    }
    this.root.updateMatrixWorld(true);
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }
}
