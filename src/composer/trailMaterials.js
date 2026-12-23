import { AdditiveBlending, Color, DoubleSide, NormalBlending, ShaderMaterial, Vector2 } from 'three';
import { buildGodotPaletteLines, GODOT_APPEARANCE_UNIFORMS } from '../compiler/glslToGdshader.js';
import { wrapFragmentWithAppearance } from '../modules/shaderAppearance.js';
import { normalizeTrail } from './motionEvaluator.js';
import { normalizePalette } from './palettePresets.js';

// The surface and camera expansion functions are valid in both shader languages.
// Animation is driven exclusively by the composition clock, including during fade.
const surfaces = {
  toon_flame: `
  vec2 flow = vec2(age * 6.0 - seconds * 4.5, y * 3.2);
  float curl = trailNoise(flow) + 0.38 * trailNoise(flow * 2.7);
  float heat = 1.0 - abs(y + 0.16 * (curl - 0.7)) + (curl - 0.7) * 0.54 - 0.18 * age;
  vec3 rgb = mix(vec3(1.35, 0.035, 0.004), vec3(3.6, 0.55, 0.018), smoothstep(0.32, 0.38, heat));
  rgb = mix(rgb, vec3(5.8, 2.7, 0.32), smoothstep(0.62, 0.7, heat));
  rgb = mix(rgb, vec3(7.0, 5.1, 1.75), smoothstep(0.87, 0.93, heat));
  float coverage = smoothstep(0.02, 0.18, heat);`,
  lightning: `
  float pulse = floor(seconds * 18.0);
  vec2 p = vec2(age * 13.0, pulse);
  float arc = 0.62 * (trailJag(p) - 0.5) + 0.28 * (trailJag(p * 3.7) - 0.5);
  float bolt = abs(y - arc);
  float branch = abs(y + arc - 0.53 * (trailJag(p * 1.6) - 0.5));
  float glow = exp(-bolt * 4.8) + 0.37 * exp(-branch * 8.0);
  float wire = 1.0 - smoothstep(0.016, 0.085, min(bolt, branch * 2.8));
  vec3 rgb = vec3(0.12, 0.75, 4.2) * glow + vec3(3.8, 5.5, 7.0) * wire;
  float coverage = clamp(glow + wire, 0.0, 1.0);`,
  frost: `
  vec2 p = vec2(age * 11.0 - seconds * 1.45, y * 2.4);
  float grain = trailNoise(p * 2.8);
  float a = abs(fract(p.x + p.y * 0.41) - 0.5);
  float b = abs(fract(p.x * 0.73 - p.y * 0.52) - 0.5);
  float facet = max(a, b);
  float glint = (1.0 - smoothstep(0.0, 0.065, abs(a - b))) * (0.2 + grain);
  float ice = 1.0 - abs(y) - facet * 0.45 + grain * 0.2;
  vec3 rgb = mix(vec3(0.025, 0.25, 1.45), vec3(0.5, 2.3, 3.2), smoothstep(0.0, 0.87, ice));
  rgb += vec3(2.2, 3.2, 3.7) * (glint + smoothstep(0.82, 1.0, ice));
  float coverage = smoothstep(0.0, 0.13, ice);`,
  void: `
  float tide = sin(age * 13.0 - seconds * 4.0);
  vec2 p = vec2(age * 7.0 - seconds * 1.8, y * 3.0 + tide);
  float swirl = trailNoise(p + vec2(trailNoise(p * 1.7)));
  float r = abs(y - tide * 0.13) + (swirl - 0.5) * 0.31;
  float rim = exp(-abs(r - 0.63) * 16.0);
  float stars = smoothstep(0.91, 0.99, trailNoise(p * 9.0));
  vec3 rgb = vec3(0.036, 0.003, 0.095) + vec3(0.41, 0.035, 1.05) * swirl * swirl;
  rgb += vec3(1.75, 0.31, 3.8) * rim + vec3(3.0, 2.1, 4.0) * stars;
  float coverage = 1.0 - smoothstep(0.63, 0.96, r);`,
  ink: `
  vec2 p = vec2(age * 3.5 - seconds * 0.74, y * 17.0);
  float wash = trailNoise(p * vec2(1.0, 0.18));
  float fiber = trailNoise(p + vec2(wash * 2.0)) + 0.21 * trailNoise(p * 3.7);
  float stroke = 1.0 - abs(y) + (fiber - 0.58) * 0.64 - age * 0.18;
  float dry = smoothstep(0.37, 0.76, fiber) * smoothstep(0.2, 0.8, abs(y));
  vec3 rgb = mix(vec3(0.006, 0.009, 0.025), vec3(0.16, 0.23, 0.32), wash * wash);
  rgb += vec3(0.33, 0.48, 0.56) * dry;
  float coverage = smoothstep(0.0, 0.12, stroke) * (1.0 - dry * 0.65);`,
};

function surface(preset) {
  return `
float trailHash(vec2 cell) {
  vec3 p = fract(vec3(cell.xyx) * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float trailJag(vec2 p) {
  vec2 cell = floor(p);
  return mix(trailHash(cell), trailHash(cell + vec2(1.0, 0.0)), fract(p.x));
}
float trailNoise(vec2 p) {
  vec2 f = fract(p);
  vec2 w = f * f * (3.0 - 2.0 * f);
  vec2 cell = floor(p);
  return mix(mix(trailHash(cell), trailHash(cell + vec2(1.0, 0.0)), w.x),
             mix(trailHash(cell + vec2(0.0, 1.0)), trailHash(cell + vec2(1.0)), w.x), w.y);
}
vec4 trailSurface(vec2 st, float seconds) {
  float age = clamp(st.x, 0.0, 1.0);
  float y = st.y * 2.0 - 1.0;
  ${surfaces[preset]}
  float fade = (1.0 - smoothstep(0.08, 1.0, age)) * (1.0 - smoothstep(0.82, 1.0, abs(y)));
  return vec4(rgb, coverage * fade);
}`;
}

const billboardThree = `
uniform vec2 uTrailWidth;
vec3 trailExpand(vec3 center, vec3 along, vec2 st, mat4 vm, vec3 camPos, bool ortho) {
  vec3 toEye = ortho ? vec3(vm[0][2], vm[1][2], vm[2][2]) : (camPos - center);
  vec3 across = cross(along, toEye);
  if (dot(across, across) < 0.00000001) {
    across = cross(along, abs(along.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0));
  }
  return center + normalize(across) * (st.y - 0.5) * mix(uTrailWidth.x, uTrailWidth.y, st.x);
}`;

const billboardGodot = `
uniform vec2 uTrailWidth;
vec3 trailExpand(vec3 center, vec3 along, vec2 st, mat4 mv, bool ortho) {
  vec3 eye = (inverse(mv) * (ortho ? vec4(0.0, 0.0, 1.0, 0.0) : vec4(0.0, 0.0, 0.0, 1.0))).xyz;
  vec3 across = cross(along, ortho ? eye : eye - center);
  if (dot(across, across) < 0.00000001) {
    across = cross(along, abs(along.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0));
  }
  return center + normalize(across) * (st.y - 0.5) * mix(uTrailWidth.x, uTrailWidth.y, st.x);
}`;

const additive = (preset) => preset !== 'ink' && preset !== 'void';

export function createTrailMaterial(trail) {
  const { materialPreset: preset, alignMode, widthStart, widthEnd } = normalizeTrail(trail);
  const camera = alignMode === 'camera';
  return new ShaderMaterial({
    name: `trail_${preset}_${alignMode}`,
    transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
    blending: additive(preset) ? AdditiveBlending : NormalBlending,
    uniforms: {
      uTime: { value: 0 }, uTrailWidth: { value: new Vector2(widthStart, widthEnd) },
      uVfxTint: { value: new Color() }, uVfxOpacity: { value: 1 }, uVfxEmission: { value: 1 },
      uVfxPalEnabled: { value: 0 }, uVfxPalStrength: { value: 1 }, uVfxPalExposure: { value: 1 },
      uVfxPalEdge: { value: new Color() }, uVfxPalMid: { value: new Color() }, uVfxPalCore: { value: new Color() },
    },
    vertexShader: `
varying vec2 vTrailUV;
${camera ? billboardThree : ''}
void main() {
  vTrailUV = uv;
  vec3 pos = ${camera ? 'trailExpand(position, normal, uv, viewMatrix, cameraPosition, isOrthographic)' : 'position'};
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}`,
    fragmentShader: wrapFragmentWithAppearance(`
uniform float uTime;
varying vec2 vTrailUV;
${surface(preset)}
void main() {
  gl_FragColor = trailSurface(vTrailUV, uTime);
}`),
  });
}

export function updateTrailMaterial(material, clip, seconds, config = normalizeTrail(clip.trail)) {
  const u = material.uniforms;
  const pal = normalizePalette(clip.palette);
  u.uTime.value = seconds;
  u.uTrailWidth.value.set(config.widthStart, config.widthEnd);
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

export function buildTrailGodotShader(trail) {
  const { materialPreset: preset, alignMode } = normalizeTrail(trail);
  const camera = alignMode === 'camera';
  const renderModes = ['unshaded', 'cull_disabled', 'depth_draw_never', additive(preset) ? 'blend_add' : 'blend_mix'];
  const code = `shader_type spatial;
render_mode ${renderModes.join(', ')};

uniform float uTime = 0.0;
${GODOT_APPEARANCE_UNIFORMS.join('\n')}
${camera ? billboardGodot : ''}
${surface(preset)}
${camera ? `void vertex() {
  VERTEX = trailExpand(VERTEX, CUSTOM0.xyz, UV, MODELVIEW_MATRIX, PROJECTION_MATRIX[3][3] > 0.5);
}` : ''}
void fragment() {
  vec4 _gl_FragColor = trailSurface(UV, uTime);
${buildGodotPaletteLines(false).join('\n')}
  ALBEDO = _out_rgb;
  ALPHA = clamp(_out_a, 0.0, 1.0);
}
`;
  return { code, renderModes, filePath: `shaders/trail_${preset}_${alignMode}.gdshader` };
}
