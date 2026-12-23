import * as THREE from 'three';
import { normalizePalette } from '../composer/palettePresets.js';

export function createAppearanceUniforms() {
  return {
    uVfxTint: { value: new THREE.Color() }, uVfxOpacity: { value: 1 }, uVfxEmission: { value: 1 },
    uVfxPalEnabled: { value: 0 }, uVfxPalStrength: { value: 1 }, uVfxPalExposure: { value: 1 },
    uVfxPalEdge: { value: new THREE.Color() }, uVfxPalMid: { value: new THREE.Color() }, uVfxPalCore: { value: new THREE.Color() },
  };
}

export function updateAppearanceUniforms(u, clip) {
  const pal = normalizePalette(clip.palette);
  u.uVfxTint.value.set(clip.tint ?? '#ffffff');
  u.uVfxOpacity.value = clip.opacity ?? 1;
  u.uVfxEmission.value = clip.emission ?? 1;
  u.uVfxPalEnabled.value = pal.enabled ? 1 : 0;
  u.uVfxPalStrength.value = pal.strength;
  u.uVfxPalExposure.value = pal.exposure;
  u.uVfxPalEdge.value.set(pal.edge);
  u.uVfxPalMid.value.set(pal.mid);
  u.uVfxPalCore.value.set(pal.core);
}

function collectVec3Varyings(src) {
  const names = new Set();
  const re = /\b(?:flat\s+|smooth\s+)?(?:varying|out)\s+vec3\s+([^;]+);/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    for (const part of m[1].split(',')) {
      const ident = part.trim().replace(/\[.*$/, '').trim();
      if (/^[A-Za-z_]\w*$/.test(ident)) names.add(ident);
    }
  }
  return names;
}

function detectViewPositiveSign(src) {
  // Detect whether shader assigns `vView = mv.xyz` (positive) vs `vView = -mv.xyz` (negative, default)
  if (/\bvView\s*=\s*-/.test(src)) return false;
  if (/\bvView\s*=\s*(?:mv|viewPos|mvPos|mvPosition)\.xyz\b/.test(src)) return true;
  return false;
}

/**
 * Wraps an original Three.js fragmentShader with uniform appearance controls:
 * - Linear-HDR 3-Color Palette Remapping (Edge / Mid / Core, luminance & alpha preserving)
 * - Tint / Opacity / Emission multipliers
 * - Preserves zero-alpha premultiplied emissive RGB cleanly!
 */
export function wrapFragmentWithAppearance(rawFragmentShader, premultipliedAlpha = false) {
  const src = String(rawFragmentShader || '');
  if (!src.trim()) return src;

  const mainRe = /\bvoid\s+main\s*\(\s*(?:void)?\s*\)\s*\{/;
  if (!mainRe.test(src)) return src;

  const body = src
    .replace(mainRe, `uniform vec3 uVfxTint;
uniform float uVfxOpacity;
uniform float uVfxEmission;
uniform float uVfxPalEnabled;
uniform vec3 uVfxPalEdge;
uniform vec3 uVfxPalMid;
uniform vec3 uVfxPalCore;
uniform float uVfxPalStrength;
uniform float uVfxPalExposure;
void vfxSourceMain() {`)
    .replace(/^\s*#\s*include\s*<\s*tonemapping_fragment\s*>\s*$/gm, '')
    .replace(/^\s*#\s*include\s*<\s*colorspace_fragment\s*>\s*$/gm, '');

  const palBody = premultipliedAlpha
    ? `  vec3 _vfxRgb = max(gl_FragColor.rgb, vec3(0.0));
  float _vfxSrcA = clamp(gl_FragColor.a, 0.0, 1.0);
  if (uVfxPalEnabled > 0.5 && uVfxPalStrength > 0.001) {
    vec3 _vfxUnp = _vfxSrcA > 1e-4 ? (_vfxRgb / _vfxSrcA) : _vfxRgb;
    float _vfxL = dot(_vfxUnp, vec3(0.2126, 0.7152, 0.0722));
    if (_vfxL > 1e-5) {
      float _vfxT = _vfxL / (_vfxL + max(uVfxPalExposure, 0.05));
      vec3 _vfxRamp = _vfxT < 0.5
        ? mix(uVfxPalEdge, uVfxPalMid, _vfxT * 2.0)
        : mix(uVfxPalMid, uVfxPalCore, (_vfxT - 0.5) * 2.0);
      float _vfxRL = max(dot(_vfxRamp, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
      vec3 _vfxMapped = _vfxRamp * (_vfxL / _vfxRL);
      vec3 _vfxMixed = mix(_vfxUnp, _vfxMapped, clamp(uVfxPalStrength, 0.0, 1.0));
      _vfxRgb = _vfxSrcA > 1e-4 ? (_vfxMixed * _vfxSrcA) : _vfxMixed;
    }
  }
  gl_FragColor.rgb = _vfxRgb * uVfxTint * uVfxEmission * uVfxOpacity;
  gl_FragColor.a = _vfxSrcA * uVfxOpacity;`
    : `  vec3 _vfxRgb = max(gl_FragColor.rgb, vec3(0.0));
  if (uVfxPalEnabled > 0.5 && uVfxPalStrength > 0.001) {
    float _vfxL = dot(_vfxRgb, vec3(0.2126, 0.7152, 0.0722));
    if (_vfxL > 1e-5) {
      float _vfxT = _vfxL / (_vfxL + max(uVfxPalExposure, 0.05));
      vec3 _vfxRamp = _vfxT < 0.5
        ? mix(uVfxPalEdge, uVfxPalMid, _vfxT * 2.0)
        : mix(uVfxPalMid, uVfxPalCore, (_vfxT - 0.5) * 2.0);
      float _vfxRL = max(dot(_vfxRamp, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
      vec3 _vfxMapped = _vfxRamp * (_vfxL / _vfxRL);
      _vfxRgb = mix(_vfxRgb, _vfxMapped, clamp(uVfxPalStrength, 0.0, 1.0));
    }
  }
  gl_FragColor.rgb = _vfxRgb * uVfxTint * uVfxEmission;
  gl_FragColor.a = clamp(gl_FragColor.a, 0.0, 1.0) * uVfxOpacity;`;

  return `${body}
void main() {
  gl_FragColor = vec4(0.0);
  vfxSourceMain();
${palBody}
}
`;
}

/**
 * Wraps any Three.js vertexShader with exact post-deformation Orbit Bending in the nearest
 * orbiting ancestor's unscaled tangent frame (X = tangent, Y = orbit up, Z = X x Y radial).
 * Uses exact closed-form 2x2 blended inverse-transpose Jacobian for normals at ANY strength in [0, 1],
 * parses comma-separated varying declarations, and preserves `vView` sign convention.
 */
export function wrapVertexWithOrbitBend(rawVertexShader) {
  const src = String(rawVertexShader || '');
  if (!src.trim()) return src;

  const mainRe = /\bvoid\s+main\s*\(\s*(?:void)?\s*\)\s*\{/;
  if (!mainRe.test(src)) return src;

  const vec3Varyings = collectVec3Varyings(src);
  const hasVN = vec3Varyings.has('vN');
  const hasVNormal = vec3Varyings.has('vNormal');
  const hasVView = vec3Varyings.has('vView');
  const viewPosSign = detectViewPositiveSign(src);
  const hasVWorldNormal = vec3Varyings.has('vWorldNormal');
  const hasVWorldPos = vec3Varyings.has('vWorldPos');

  const body = src.replace(mainRe, `uniform vec4 uVfxBendParams; // (strength, radius, signOmega, axisMode)
uniform mat4 uVfxOrbitWorld;
uniform mat4 uVfxOrbitInv;
uniform mat4 uVfxOrbitToView;
uniform mat4 uVfxViewToOrbit;
uniform mat4 uVfxOrbitToClip;
uniform mat4 uVfxClipToOrbit;
void vfxSourceVertMain() {`);

  // Exact 2x2 blended inverse-transpose Jacobian helper lines (valid for all str in [0, 1]):
  // M = [[1-str + str*(rad/R)*ca, str*s*sa], [-str*s*(rad/R)*sa, 1-str + str*ca]]
  // (M^-1)^T * (nx, nz) = (M11*nx - M10*nz, -M01*nx + M00*nz) / det(M)
  const needsNormalJac = hasVN || hasVNormal || hasVWorldNormal;
  const normalUpdates = [];
  if (hasVView) {
    normalUpdates.push(viewPosSign ? '          vView = _vfxFinalMv.xyz;' : '          vView = -_vfxFinalMv.xyz;');
  }
  if (hasVWorldPos) {
    normalUpdates.push('          vWorldPos = (uVfxOrbitWorld * vec4(_vfxFinalOp, 1.0)).xyz;');
  }
  if (needsNormalJac) {
    normalUpdates.push(`          float _jScale = _vfxRad / _vfxR;
          float _m00 = (1.0 - _vfxStr) + _vfxStr * _jScale * _vfxCa;
          float _m01 = _vfxStr * _vfxS * _vfxSa;
          float _m10 = -_vfxStr * _vfxS * _jScale * _vfxSa;
          float _m11 = (1.0 - _vfxStr) + _vfxStr * _vfxCa;
          float _jDet = _m00 * _m11 - _m01 * _m10;
          float _invDet = abs(_jDet) > 1e-5 ? (1.0 / _jDet) : 1.0;`);
  }
  if (hasVN) {
    normalUpdates.push(`          vec3 _nOrbV = mat3(uVfxViewToOrbit) * vN;
          vec3 _nOA = uVfxBendParams.w > 0.5 ? vec3(_nOrbV.z, _nOrbV.y, -_nOrbV.x) : _nOrbV;
          vec3 _nBA = normalize(vec3((_m11 * _nOA.x - _m10 * _nOA.z) * _invDet, _nOA.y, (-_m01 * _nOA.x + _m00 * _nOA.z) * _invDet));
          vec3 _nBV = uVfxBendParams.w > 0.5 ? vec3(-_nBA.z, _nBA.y, _nBA.x) : _nBA;
          vN = normalize(mat3(uVfxOrbitToView) * _nBV);`);
  }
  if (hasVNormal) {
    normalUpdates.push(`          vec3 _nOrbN = mat3(uVfxViewToOrbit) * vNormal;
          vec3 _nONA = uVfxBendParams.w > 0.5 ? vec3(_nOrbN.z, _nOrbN.y, -_nOrbN.x) : _nOrbN;
          vec3 _nBNA = normalize(vec3((_m11 * _nONA.x - _m10 * _nONA.z) * _invDet, _nONA.y, (-_m01 * _nONA.x + _m00 * _nONA.z) * _invDet));
          vec3 _nBN = uVfxBendParams.w > 0.5 ? vec3(-_nBNA.z, _nBNA.y, _nBNA.x) : _nBNA;
          vNormal = normalize(mat3(uVfxOrbitToView) * _nBN);`);
  }
  if (hasVWorldNormal) {
    normalUpdates.push(`          vec3 _nOrbW = mat3(uVfxOrbitInv) * vWorldNormal;
          vec3 _nOWA = uVfxBendParams.w > 0.5 ? vec3(_nOrbW.z, _nOrbW.y, -_nOrbW.x) : _nOrbW;
          vec3 _nBWA = normalize(vec3((_m11 * _nOWA.x - _m10 * _nOWA.z) * _invDet, _nOWA.y, (-_m01 * _nOWA.x + _m00 * _nOWA.z) * _invDet));
          vec3 _nBW = uVfxBendParams.w > 0.5 ? vec3(-_nBWA.z, _nBWA.y, _nBWA.x) : _nBWA;
          vWorldNormal = normalize(mat3(uVfxOrbitWorld) * _nBW);`);
  }

  return `${body}
void main() {
  vfxSourceVertMain();
  if (uVfxBendParams.x > 0.001 && uVfxBendParams.y > 0.05) {
    bool _vfxCulled = abs(gl_Position.x - 2.0) < 1e-4 && abs(gl_Position.y - 2.0) < 1e-4 && abs(gl_Position.z - 2.0) < 1e-4 && abs(gl_Position.w - 1.0) < 1e-4;
    if (!_vfxCulled && abs(gl_Position.w) > 1e-5) {
      vec4 _vfxOp4 = uVfxClipToOrbit * gl_Position;
      if (abs(_vfxOp4.w) > 1e-5) {
        vec3 _vfxOp = _vfxOp4.xyz / _vfxOp4.w;
        if (length(_vfxOp) < 48.0) {
          float _vfxStr = clamp(uVfxBendParams.x, 0.0, 1.0);
          float _vfxR = uVfxBendParams.y;
          float _vfxS = uVfxBendParams.z >= 0.0 ? 1.0 : -1.0;
          vec3 _vfxP = uVfxBendParams.w > 0.5 ? vec3(_vfxOp.z, _vfxOp.y, -_vfxOp.x) : _vfxOp;
          float _vfxA = clamp(_vfxP.x / _vfxR, -3.14159265, 3.14159265);
          float _vfxRad = max(0.05, _vfxR + _vfxS * _vfxP.z);
          float _vfxCa = cos(_vfxA);
          float _vfxSa = sin(_vfxA);
          vec3 _vfxBentA = vec3(_vfxRad * _vfxSa, _vfxP.y, _vfxS * (_vfxRad * _vfxCa - _vfxR));
          vec3 _vfxBent = uVfxBendParams.w > 0.5 ? vec3(-_vfxBentA.z, _vfxBentA.y, _vfxBentA.x) : _vfxBentA;
          vec3 _vfxFinalOp = mix(_vfxOp, _vfxBent, _vfxStr);
          vec4 _vfxFinalMv = uVfxOrbitToView * vec4(_vfxFinalOp, 1.0);
          gl_Position = projectionMatrix * _vfxFinalMv;
${normalUpdates.join('\n')}
        }
      }
    }
  }
}
`;
}

/**
 * Patches built-in Three.js materials (MeshBasicMaterial / PointsMaterial) via onBeforeCompile
 * so they apply the EXACT same post-texture/vertex-color Linear-HDR 3-Color Palette remap and
 * Orbit Bend as ShaderMaterial and Godot 4.8!
 */
export function patchBuiltinMaterialAppearance(material, uniforms) {
  material.userData.vfxUniforms = uniforms;
  material.customProgramCacheKey = () => 'vfx_builtin_pal_bend_v1';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `uniform vec4 uVfxBendParams;
uniform mat4 uVfxOrbitToView;
uniform mat4 uVfxClipToOrbit;
` + shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
  if (uVfxBendParams.x > 0.001 && uVfxBendParams.y > 0.05 && abs(gl_Position.w) > 1e-5) {
    vec4 _vfxOp4 = uVfxClipToOrbit * gl_Position;
    if (abs(_vfxOp4.w) > 1e-5) {
      vec3 _vfxOp = _vfxOp4.xyz / _vfxOp4.w;
      if (length(_vfxOp) < 48.0) {
        float _vfxStr = clamp(uVfxBendParams.x, 0.0, 1.0);
        float _vfxR = uVfxBendParams.y;
        float _vfxS = uVfxBendParams.z >= 0.0 ? 1.0 : -1.0;
        vec3 _vfxP = uVfxBendParams.w > 0.5 ? vec3(_vfxOp.z, _vfxOp.y, -_vfxOp.x) : _vfxOp;
        float _vfxA = clamp(_vfxP.x / _vfxR, -3.14159265, 3.14159265);
        float _vfxRad = max(0.05, _vfxR + _vfxS * _vfxP.z);
        vec3 _vfxBentA = vec3(_vfxRad * sin(_vfxA), _vfxP.y, _vfxS * (_vfxRad * cos(_vfxA) - _vfxR));
        vec3 _vfxBent = uVfxBendParams.w > 0.5 ? vec3(-_vfxBentA.z, _vfxBentA.y, _vfxBentA.x) : _vfxBentA;
        gl_Position = projectionMatrix * (uVfxOrbitToView * vec4(mix(_vfxOp, _vfxBent, _vfxStr), 1.0));
      }
    }
  }`
    );
    shader.fragmentShader = `uniform vec3 uVfxTint;
uniform float uVfxOpacity;
uniform float uVfxEmission;
uniform float uVfxPalEnabled;
uniform vec3 uVfxPalEdge;
uniform vec3 uVfxPalMid;
uniform vec3 uVfxPalCore;
uniform float uVfxPalStrength;
uniform float uVfxPalExposure;
` + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `vec3 _vfxRgb = max(outgoingLight, vec3(0.0));
  if (uVfxPalEnabled > 0.5 && uVfxPalStrength > 0.001) {
    float _vfxL = dot(_vfxRgb, vec3(0.2126, 0.7152, 0.0722));
    if (_vfxL > 1e-5) {
      float _vfxT = _vfxL / (_vfxL + max(uVfxPalExposure, 0.05));
      vec3 _vfxRamp = _vfxT < 0.5
        ? mix(uVfxPalEdge, uVfxPalMid, _vfxT * 2.0)
        : mix(uVfxPalMid, uVfxPalCore, (_vfxT - 0.5) * 2.0);
      float _vfxRL = max(dot(_vfxRamp, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
      _vfxRgb = mix(_vfxRgb, _vfxRamp * (_vfxL / _vfxRL), clamp(uVfxPalStrength, 0.0, 1.0));
    }
  }
  outgoingLight = _vfxRgb * uVfxTint * uVfxEmission;
  diffuseColor.a = clamp(diffuseColor.a, 0.0, 1.0) * uVfxOpacity;
  #include <opaque_fragment>`
    );
  };
}

const _vpMat = new THREE.Matrix4();
const _groupToClip = new THREE.Matrix4();
const _clipToGroup = new THREE.Matrix4();
const _worldToRoot = new THREE.Matrix4();
const _mvMat = new THREE.Matrix4();
const _orbitToView = new THREE.Matrix4();
const _viewToOrbit = new THREE.Matrix4();
const _orbitToClip = new THREE.Matrix4();
const _clipToOrbit = new THREE.Matrix4();

export function attachLiveRenderUniforms(mesh, material, clipRoot, bendContext = null) {
  const u = material?.uniforms || material?.userData?.vfxUniforms;
  if (!u) return;
  const hasAny =
    u.uGroupToClip ||
    u.uClipToGroup ||
    u.uWorldToRoot ||
    u.worldToLocal ||
    u.cameraWorld ||
    u.inverseProjection ||
    u.uFlashCameraToLocal ||
    u.uFlashOrthographic ||
    u.uVfxBendParams;
  if (!hasAny) return;

  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    if (!camera) return;
    clipRoot.updateWorldMatrix(true, false);
    const rootWorld = clipRoot.matrixWorld;

    if (u.uGroupToClip || u.uClipToGroup) {
      _vpMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      _groupToClip.multiplyMatrices(_vpMat, rootWorld);
      if (u.uGroupToClip?.value?.copy) u.uGroupToClip.value.copy(_groupToClip);
      if (u.uClipToGroup?.value?.copy) {
        _clipToGroup.copy(_groupToClip).invert();
        u.uClipToGroup.value.copy(_clipToGroup);
      }
    }
    if (u.uWorldToRoot?.value?.copy || u.worldToLocal?.value?.copy) {
      _worldToRoot.copy(rootWorld).invert();
      if (u.uWorldToRoot?.value?.copy) u.uWorldToRoot.value.copy(_worldToRoot);
      if (u.worldToLocal?.value?.copy) u.worldToLocal.value.copy(_worldToRoot);
    }
    if (u.cameraWorld?.value?.copy) u.cameraWorld.value.copy(camera.matrixWorld);
    if (u.inverseProjection?.value?.copy) u.inverseProjection.value.copy(camera.projectionMatrixInverse);
    if (u.uFlashCameraToLocal?.value?.copy) {
      _mvMat.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld).invert();
      u.uFlashCameraToLocal.value.copy(_mvMat);
    }
    if (u.uFlashOrthographic) u.uFlashOrthographic.value = camera.isOrthographicCamera ? 1.0 : 0.0;

    if (u.uVfxBendParams && bendContext && bendContext.active) {
      const ow = bendContext.orbitWorld;
      const oInv = bendContext.orbitInv;
      u.uVfxBendParams.value.set(bendContext.strength, bendContext.radius, bendContext.signOmega, bendContext.axisMode);
      if (u.uVfxOrbitWorld) u.uVfxOrbitWorld.value.copy(ow);
      if (u.uVfxOrbitInv) u.uVfxOrbitInv.value.copy(oInv);
      _orbitToView.multiplyMatrices(camera.matrixWorldInverse, ow);
      _viewToOrbit.copy(_orbitToView).invert();
      _orbitToClip.multiplyMatrices(camera.projectionMatrix, _orbitToView);
      _clipToOrbit.copy(_orbitToClip).invert();
      if (u.uVfxOrbitToView) u.uVfxOrbitToView.value.copy(_orbitToView);
      if (u.uVfxViewToOrbit) u.uVfxViewToOrbit.value.copy(_viewToOrbit);
      if (u.uVfxOrbitToClip) u.uVfxOrbitToClip.value.copy(_orbitToClip);
      if (u.uVfxClipToOrbit) u.uVfxClipToOrbit.value.copy(_clipToOrbit);
    } else if (u.uVfxBendParams) {
      u.uVfxBendParams.value.set(0, 1, 1, 0);
    }
  };
}
