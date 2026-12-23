import {
  AdditiveBlending, DoubleSide, NormalBlending, OctahedronGeometry, PlaneGeometry, ShaderMaterial,
} from 'three';
import { buildGodotPaletteLines, GODOT_APPEARANCE_UNIFORMS } from '../compiler/glslToGdshader.js';
import { createAppearanceUniforms, wrapFragmentWithAppearance } from '../modules/shaderAppearance.js';

export function createEmitterGeometry(kind) {
  if (kind !== 'shard') return new PlaneGeometry(1, 1);
  // Keep separate vertices for each flat-shaded face in both renderers.
  const crystal = new OctahedronGeometry(0.5, 0);
  crystal.setIndex(Array.from({ length: crystal.attributes.position.count }, (_, i) => i));
  return crystal;
}

// Common GLSL ES / Godot code. The rows of the view matrix give the camera
// basis in world space, including when a local emitter has rotated parents.
const expansion = {
  glow: `
  return center + right * p.x * length(axisX) + up * p.y * length(axisY);`,
  smoke: `
  vec2 spin = vec2(dot(axisX, right), dot(axisX, up));
  spin = dot(spin, spin) > 0.00000001 ? normalize(spin) : vec2(1.0, 0.0);
  vec2 q = spin * (p.x * length(axisX)) + vec2(-spin.y, spin.x) * (p.y * length(axisY));
  return center + right * q.x + up * q.y;`,
  spark: `
  vec3 across = cross(axisY, ortho ? cross(right, up) : eye - center);
  across = dot(across, across) > 0.00000001 ? normalize(across) : right;
  return center + across * p.x * length(axisX) + axisY * p.y;`,
  shard: `
  return (world * vec4(p, 1.0)).xyz;`,
};

function vertexFunctions(kind) {
  return `
vec3 particlePosition(mat4 world, vec3 p, mat4 vm, vec3 eye, bool ortho) {
  vec3 center = world[3].xyz;
  vec3 axisX = world[0].xyz;
  vec3 axisY = world[1].xyz;
  vec3 right = vec3(vm[0][0], vm[1][0], vm[2][0]);
  vec3 up = vec3(vm[0][1], vm[1][1], vm[2][1]);
  ${expansion[kind]}
}
${kind === 'shard' ? `
vec3 facetNormal(mat4 mv, vec3 n) {
  vec3 a = mv[0].xyz, b = mv[1].xyz, c = mv[2].xyz;
  vec3 v = cross(b, c) * n.x + cross(c, a) * n.y + cross(a, b) * n.z;
  return v / max(length(v), 0.00000001);
}` : ''}`;
}

const surfaces = {
  glow: `
  float d = dot(p, p);
  float halo = exp(-3.5 * d) * (1.0 - smoothstep(0.55, 1.0, d));
  float core = exp(-21.0 * d);
  return vec4(rgb * (1.6 + 3.8 * core), alpha * halo);`,
  spark: `
  float r = abs(p.x) + abs(p.y) * (0.83 - p.y * 0.12);
  float hot = 1.0 - smoothstep(0.0, 0.65, r);
  float mask = (1.0 - smoothstep(0.46, 1.0, r)) * (1.0 - smoothstep(0.85, 1.0, abs(p.y)));
  return vec4(rgb * (1.8 + 3.0 * hot), alpha * mask);`,
  shard: `
  float facet = dot(n, normalize(vec3(-0.4, 0.7, 0.6)));
  float lightBand = 0.48 + step(-0.25, facet) * 0.4 + step(0.4, facet) * 0.8;
  float glint = pow(max(0.0, dot(n, normalize(vec3(-0.3, 0.4, 1.0)))), 16.0);
  return vec4(rgb * (lightBand + glint * 3.4) + vec3(0.35 * glint), alpha);`,
  smoke: `
  float d = length(p);
  float a = atan(p.y, p.x + 0.00001);
  float edge = 0.80 + 0.075 * sin(a * 5.0 + d) + 0.06 * sin(a * 3.0);
  float rim = smoothstep(edge - 0.22, edge - 0.06, d);
  float shade = smoothstep(-0.05, 0.04, p.y - 0.28 * p.x + 0.08 * sin(7.0 * p.x));
  float mask = 1.0 - smoothstep(edge - 0.08, edge + 0.06, d);
  return vec4(rgb * (0.54 + 0.42 * shade + 0.45 * rim), alpha * mask);`,
};

function surface(kind) {
  return `
vec4 particleSurface(vec2 st, vec4 colorIn, vec3 n) {
  vec2 p = st * 2.0 - 1.0;
  vec3 rgb = colorIn.rgb;
  float alpha = colorIn.a;
  ${surfaces[kind]}
}`;
}

const additive = (kind) => kind === 'spark' || kind === 'glow';

export function createEmitterMaterial(kind) {
  return new ShaderMaterial({
    name: 'emitter_' + kind,
    transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
    blending: additive(kind) ? AdditiveBlending : NormalBlending,
    uniforms: createAppearanceUniforms(),
    vertexShader: `
attribute float aInstAlpha;
varying vec2 vUV;
varying vec4 vParticle;
varying vec3 vFacet;
${vertexFunctions(kind)}
void main() {
  mat4 world = modelMatrix * instanceMatrix;
  vec3 pos = particlePosition(world, position, viewMatrix, cameraPosition, isOrthographic);
  vUV = uv;
  vParticle = vec4(instanceColor, aInstAlpha);
  vFacet = ${kind === 'shard' ? 'facetNormal(viewMatrix * world, normal)' : 'vec3(0.0)'};
  gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
}`,
    fragmentShader: wrapFragmentWithAppearance(`
varying vec2 vUV;
varying vec4 vParticle;
varying vec3 vFacet;
${surface(kind)}
void main() {
  gl_FragColor = particleSurface(vUV, vParticle, vFacet);
}`),
  });
}

export function buildEmitterGodotShader(kind) {
  const renderModes = ['unshaded', 'cull_disabled', 'depth_draw_never', additive(kind) ? 'blend_add' : 'blend_mix'];
  const code = `shader_type spatial;
render_mode ${renderModes.join(', ')};

${GODOT_APPEARANCE_UNIFORMS.join('\n')}
varying vec3 vFacet;
${vertexFunctions(kind)}
${surface(kind)}
void vertex() {
  vec3 pos = particlePosition(MODEL_MATRIX, VERTEX, VIEW_MATRIX, CAMERA_POSITION_WORLD, PROJECTION_MATRIX[3][3] > 0.5);
  vFacet = ${kind === 'shard' ? 'facetNormal(MODELVIEW_MATRIX, NORMAL)' : 'vec3(0.0)'};
  POSITION = PROJECTION_MATRIX * VIEW_MATRIX * vec4(pos, 1.0);
}
void fragment() {
  vec4 _gl_FragColor = particleSurface(UV, COLOR, vFacet);
${buildGodotPaletteLines(false).join('\n')}
  ALBEDO = _out_rgb;
  ALPHA = clamp(_out_a, 0.0, 1.0);
}
`;
  return { code, renderModes, filePath: `shaders/emitter_${kind}.gdshader` };
}
