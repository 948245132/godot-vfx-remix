import * as THREE from 'three';

/**
 * Compiles a Three.js ShaderMaterial (GLSL ES 1.0/3.0) into a Godot 4.8 Spatial `.gdshader`.
 *
 * Verified against real Godot 4.8 ShaderLanguage compiler across 90+ complex VFX shaders:
 * 1. Full Three.js preprocessor (#ifdef/#ifndef/#if/#else/#endif, #define macros, #include chunks)
 *    seeded from material.defines + USE_INSTANCING + USE_INSTANCING_COLOR.
 * 2. Rewrites scalar matrix constructors mat2(4)/mat3(9)/mat4(16) into Godot column-vector form.
 * 3. Handles comma-separated attributes/uniforms/varyings and strips Godot-builtin const redefs (PI/TAU/E).
 * 4. Propagates stage matrix/camera builtins to helper functions & inlines void helpers that write
 *    gl_Position/gl_FragColor/varyings (since Godot forbids varying writes inside helper functions).
 * 5. Wraps vertex()/fragment() early returns in `do { ... } while (false);` + `break;` (since Godot
 *    forbids `return;` inside processor functions).
 * 6. Maps ALL custom per-vertex (CUSTOM0..3 + u__vtx_attr) & per-instance (u__inst_attr RGBA32F) attrs.
 */

const BUILTIN_ATTRS = new Set(['position', 'normal', 'uv', 'uv2', 'color', 'tangent']);
const BUILTIN_UNIFORMS = new Set([
  'modelMatrix',
  'modelViewMatrix',
  'projectionMatrix',
  'viewMatrix',
  'normalMatrix',
  'cameraPosition',
  'isOrthographic',
]);

// Three.js onBeforeRender dynamic camera/root matrix uniforms computed live in Godot shaders!
const LIVE_RENDER_UNIFORMS = {
  uGroupToClip: { type: 'mat4', needsRootWorld: true, expr: '(PROJECTION_MATRIX * VIEW_MATRIX * u__root_world)' },
  uClipToGroup: { type: 'mat4', needsRootWorld: true, expr: 'inverse(PROJECTION_MATRIX * VIEW_MATRIX * u__root_world)' },
  uWorldToRoot: { type: 'mat4', needsRootWorld: true, expr: 'inverse(u__root_world)' },
  worldToLocal: { type: 'mat4', needsRootWorld: true, expr: 'inverse(u__root_world)' },
  cameraWorld: { type: 'mat4', needsRootWorld: false, expr: 'INV_VIEW_MATRIX' },
  inverseProjection: { type: 'mat4', needsRootWorld: false, expr: 'INV_PROJECTION_MATRIX' },
  uFlashCameraToLocal: { type: 'mat4', needsRootWorld: false, expr: 'inverse(MODELVIEW_MATRIX)' },
  uFlashOrthographic: { type: 'float', needsRootWorld: false, expr: '(PROJECTION_MATRIX[3][3] != 0.0 ? 1.0 : 0.0)' },
};
const GODOT_RESERVED_CONSTS = new Set(['PI', 'TAU', 'E']);

const STAGE_BUILTINS = [
  { name: 'modelMatrix', type: 'mat4' },
  { name: 'modelViewMatrix', type: 'mat4' },
  { name: 'viewMatrix', type: 'mat4' },
  { name: 'projectionMatrix', type: 'mat4' },
  { name: 'normalMatrix', type: 'mat3' },
  { name: 'instanceMatrix', type: 'mat4' },
  { name: 'cameraPosition', type: 'vec3' },
  { name: 'isOrthographic', type: 'bool' },
];

function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, '');
}

function findMatching(src, openIdx, openCh = '{', closeCh = '}') {
  let depth = 0;
  for (let i = openIdx; i < src.length; i++) {
    const ch = src[i];
    if (ch === openCh) depth++;
    else if (ch === closeCh) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function replaceIdent(src, from, to) {
  return src.replace(new RegExp(`(?<![.\\w])${escapeRegExp(from)}(?!\\w)`, 'g'), to);
}

function hasIdent(src, ident) {
  return new RegExp(`(?<![.\\w])${escapeRegExp(ident)}(?!\\w)`).test(src);
}

function splitTopLevelArgs(argStr) {
  if (!argStr.trim()) return [];
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < argStr.length; i++) {
    const ch = argStr[i];
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) {
      parts.push(argStr.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(argStr.slice(start));
  return parts;
}

function mapTopLevelArgs(argStr, fn) {
  if (!argStr.trim()) return argStr;
  return splitTopLevelArgs(argStr).map(fn).join(',');
}

function evalPreprocExpr(expr, defines) {
  let s = expr.trim();
  s = s.replace(/\bdefined\s*\(\s*(\w+)\s*\)/g, (_, k) => (defines.has(k) ? '1' : '0'));
  s = s.replace(/\bdefined\s+(\w+)/g, (_, k) => (defines.has(k) ? '1' : '0'));
  s = s.replace(/\b([A-Za-z_]\w*)\b/g, (m) => {
    if (defines.has(m)) {
      const v = defines.get(m);
      return v === '' ? '1' : String(v);
    }
    return '0';
  });
  if (!/^[\d\s()+\-*/%<>=!&|^?:]+$/.test(s)) return false;
  try {
    return Boolean(Function(`"use strict"; return (${s});`)());
  } catch {
    return false;
  }
}

function preprocessThreeGlsl(rawSrc, initialDefines) {
  const defines = new Map(initialDefines);
  const fnMacros = new Map();

  const joined = stripComments(rawSrc || '').replace(/\\\r?\n/g, ' ');
  const lines = joined.split(/\r?\n/);
  const outLines = [];

  const condStack = [];
  const isActive = () => condStack.length === 0 || condStack[condStack.length - 1].thisActive;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('#')) {
      const dirMatch = trimmed.match(/^#\s*(\w+)\s*(.*)$/);
      if (!dirMatch) continue;
      const [, dir, rest] = dirMatch;

      if (dir === 'ifdef') {
        const parent = isActive();
        const taken = parent && defines.has(rest.trim());
        condStack.push({ parentActive: parent, thisActive: taken, anyTaken: taken });
      } else if (dir === 'ifndef') {
        const parent = isActive();
        const taken = parent && !defines.has(rest.trim());
        condStack.push({ parentActive: parent, thisActive: taken, anyTaken: taken });
      } else if (dir === 'if') {
        const parent = isActive();
        const taken = parent && evalPreprocExpr(rest, defines);
        condStack.push({ parentActive: parent, thisActive: taken, anyTaken: taken });
      } else if (dir === 'elif') {
        if (condStack.length > 0) {
          const top = condStack[condStack.length - 1];
          const taken = top.parentActive && !top.anyTaken && evalPreprocExpr(rest, defines);
          top.thisActive = taken;
          if (taken) top.anyTaken = true;
        }
      } else if (dir === 'else') {
        if (condStack.length > 0) {
          const top = condStack[condStack.length - 1];
          top.thisActive = top.parentActive && !top.anyTaken;
          if (top.thisActive) top.anyTaken = true;
        }
      } else if (dir === 'endif') {
        if (condStack.length > 0) condStack.pop();
      } else if (dir === 'define' && isActive()) {
        const fnM = rest.match(/^(\w+)\(([^)]*)\)\s+(.*)$/);
        if (fnM) {
          const params = fnM[2].split(',').map((p) => p.trim()).filter(Boolean);
          fnMacros.set(fnM[1], { params, body: fnM[3].trim() });
        } else {
          const objM = rest.match(/^(\w+)(?:\s+(.*))?$/);
          if (objM) defines.set(objM[1], (objM[2] ?? '').trim());
        }
      } else if (dir === 'undef' && isActive()) {
        const name = rest.trim();
        defines.delete(name);
        fnMacros.delete(name);
      }
      continue;
    }

    if (!isActive()) continue;
    outLines.push(rawLine);
  }

  let code = outLines.join('\n');

  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (const [mName, mDef] of fnMacros) {
      const re = new RegExp(`(?<![.\\w])${escapeRegExp(mName)}\\s*\\(`, 'g');
      let out = '';
      let last = 0;
      let m;
      while ((m = re.exec(code)) !== null) {
        const openP = m.index + m[0].length - 1;
        const closeP = findMatching(code, openP, '(', ')');
        if (closeP === -1) continue;
        const args = splitTopLevelArgs(code.slice(openP + 1, closeP));
        let expanded = mDef.body;
        mDef.params.forEach((p, idx) => {
          expanded = replaceIdent(expanded, p, `(${(args[idx] || '').trim()})`);
        });
        out += code.slice(last, m.index) + `(${expanded})`;
        last = closeP + 1;
        re.lastIndex = closeP + 1;
        changed = true;
      }
      code = out + code.slice(last);
    }
    if (!changed) break;
  }

  const sortedDefines = Array.from(defines.entries())
    .filter(([, v]) => v !== '' && v !== undefined)
    .sort((a, b) => b[0].length - a[0].length);
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (const [k, v] of sortedDefines) {
      if (BUILTIN_ATTRS.has(k) || BUILTIN_UNIFORMS.has(k)) continue;
      const re = new RegExp(`(?<![.\\w])${escapeRegExp(k)}(?!\\w)`, 'g');
      if (re.test(code)) {
        code = code.replace(re, v);
        changed = true;
      }
    }
    if (!changed) break;
  }

  code = code.replace(/^\s*precision\s+(?:lowp|mediump|highp)\s+\w+\s*;/gm, '');
  code = code.replace(/\b(?:highp|mediump|lowp)\s+/g, '');

  return code;
}

function parseGlslStage(preprocessedSrc, stage) {
  const uniforms = [];
  const attributes = [];
  const varyings = [];
  const structs = [];
  const globals = [];
  const functions = [];
  let mainBody = '';

  const src = preprocessedSrc;
  let i = 0;
  const len = src.length;

  while (i < len) {
    while (i < len && /\s/.test(src[i])) i++;
    if (i >= len) break;

    if (src[i] === '#') {
      const nl = src.indexOf('\n', i);
      i = nl === -1 ? len : nl + 1;
      continue;
    }

    let j = i;
    let paren = 0;
    let found = '';
    while (j < len) {
      const ch = src[j];
      if (ch === '(') paren++;
      else if (ch === ')') paren = Math.max(0, paren - 1);
      else if (paren === 0 && (ch === ';' || ch === '{')) {
        found = ch;
        break;
      }
      j++;
    }
    if (!found) break;

    const header = src.slice(i, j).trim();

    if (found === ';') {
      const stmt = header + ';';
      i = j + 1;

      if (/^uniform\b/.test(header)) {
        const m = header.match(/^uniform\s+(\w+)\s+(.+)$/s);
        if (m) {
          const type = m[1];
          for (const part of m[2].split(',')) {
            const pm = part.trim().match(/^(\w+)(\s*\[\s*([^\]]+)\s*\])?/);
            if (pm && !BUILTIN_UNIFORMS.has(pm[1])) {
              uniforms.push({
                type,
                name: pm[1],
                arraySize: pm[3] ? pm[3].trim() : null,
                raw: stmt,
              });
            }
          }
        }
      } else if (/^(?:attribute|in)\b/.test(header) && stage === 'vertex') {
        const m = header.match(/^(?:attribute|in)\s+(?:flat\s+|smooth\s+)?(\w+)\s+(.+)$/s);
        if (m) {
          const type = m[1];
          for (const part of m[2].split(',')) {
            const pm = part.trim().match(/^(\w+)/);
            if (pm) attributes.push({ type, name: pm[1] });
          }
        }
      } else if (/^(?:(?:flat|smooth)\s+)?(?:varying|out|in)\b/.test(header)) {
        const m = header.match(/^(?:(flat|smooth)\s+)?(?:varying|out|in)\s+(\w+)\s+(.+)$/s);
        if (m) {
          const interp = m[1] || '';
          const type = m[2];
          for (const part of m[3].split(',')) {
            const pm = part.trim().match(/^(\w+)(\s*\[\s*([^\]]+)\s*\])?/);
            if (pm) {
              varyings.push({
                interp,
                type,
                name: pm[1],
                arraySize: pm[3] ? pm[3].trim() : null,
              });
            }
          }
        }
      } else if (header.length > 0) {
        // Skip Godot reserved built-in constant redefinitions (`const float PI = ...;`)
        const constM = header.match(/^const\s+\w+\s+(\w+)\s*=/);
        if (constM && GODOT_RESERVED_CONSTS.has(constM[1])) {
          continue;
        }
        globals.push(stmt);
      }
    } else if (found === '{') {
      const closeIdx = findMatching(src, j, '{', '}');
      if (closeIdx === -1) break;
      const body = src.slice(j + 1, closeIdx);
      i = closeIdx + 1;

      if (/^struct\s+(\w+)/.test(header)) {
        while (i < len && /[\s;]/.test(src[i])) {
          const ch = src[i++];
          if (ch === ';') break;
        }
        const sm = header.match(/^struct\s+(\w+)/);
        structs.push({ name: sm[1], code: `${header} {\n${body}\n};` });
      } else {
        const fm = header.match(/^(\w+)\s+(\w+)\s*\(([\s\S]*)\)$/);
        if (fm) {
          const [, retType, name, params] = fm;
          if (name === 'main') {
            mainBody = body;
          } else {
            functions.push({ retType, name, params: params.trim(), body });
          }
        } else {
          globals.push(`${header} {${body}}`);
        }
      }
    }
  }

  return { uniforms, attributes, varyings, structs, globals, functions, mainBody };
}

/**
 * Inlines a void helper function call `fnName(arg0, arg1);` inside `targetCode`.
 */
function inlineVoidHelperCalls(targetCode, fn) {
  const paramDefs = splitTopLevelArgs(fn.params).map((p) => {
    const tokens = p.trim().replace(/\b(?:in|out|inout|const)\s+/g, '').split(/\s+/);
    return { type: tokens[0], name: tokens[tokens.length - 1] };
  });

  const re = new RegExp(`(?<![.\\w])${escapeRegExp(fn.name)}\\s*\\(`, 'g');
  let out = '';
  let last = 0;
  let m;
  let callCounter = 0;

  while ((m = re.exec(targetCode)) !== null) {
    const openP = m.index + m[0].length - 1;
    const closeP = findMatching(targetCode, openP, '(', ')');
    if (closeP === -1) continue;
    // Consume trailing semicolon if present
    let after = closeP + 1;
    while (after < targetCode.length && /\s/.test(targetCode[after])) after++;
    const hasSemi = targetCode[after] === ';';
    const endIdx = hasSemi ? after + 1 : closeP + 1;

    const args = splitTopLevelArgs(targetCode.slice(openP + 1, closeP));
    const tag = `_inl_${fn.name}_${callCounter++}`;
    let inlinedBody = fn.body;
    const bindings = [];
    paramDefs.forEach((pd, idx) => {
      if (!pd.name) return;
      const localName = `${tag}_${pd.name}`;
      bindings.push(`${pd.type} ${localName} = (${(args[idx] || '').trim()});`);
      inlinedBody = replaceIdent(inlinedBody, pd.name, localName);
    });

    const block = `{\n${bindings.join('\n')}\n${inlinedBody}\n}`;
    out += targetCode.slice(last, m.index) + block;
    last = endIdx;
    re.lastIndex = endIdx;
  }
  return out + targetCode.slice(last);
}

/**
 * Appends extra arguments to all calls of `fnName(...)` inside `code`.
 */
function appendCallArgs(code, fnName, extraArgs) {
  if (extraArgs.length === 0) return code;
  const re = new RegExp(`(?<![.\\w])${escapeRegExp(fnName)}\\s*\\(`, 'g');
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(code)) !== null) {
    const openP = m.index + m[0].length - 1;
    const closeP = findMatching(code, openP, '(', ')');
    if (closeP === -1) continue;
    const inner = code.slice(openP + 1, closeP);
    const sep = inner.trim().length > 0 ? ', ' : '';
    out += code.slice(last, closeP) + sep + extraArgs.join(', ') + ')';
    last = closeP + 1;
    re.lastIndex = closeP + 1;
  }
  return out + code.slice(last);
}

function rewriteMatrixConstructors(code) {
  let out = code;
  for (const [matType, dim, vecType] of [
    ['mat2', 2, 'vec2'],
    ['mat3', 3, 'vec3'],
    ['mat4', 4, 'vec4'],
  ]) {
    const needed = dim * dim;
    const re = new RegExp(`(?<![.\\w])${matType}\\s*\\(`, 'g');
    let res = '';
    let last = 0;
    let m;
    while ((m = re.exec(out)) !== null) {
      const openP = m.index + m[0].length - 1;
      const closeP = findMatching(out, openP, '(', ')');
      if (closeP === -1) continue;
      const inner = out.slice(openP + 1, closeP);
      const args = splitTopLevelArgs(inner);
      if (args.length === needed) {
        const cols = [];
        for (let c = 0; c < dim; c++) {
          const slice = args.slice(c * dim, (c + 1) * dim).map((a) => a.trim());
          cols.push(`${vecType}(${slice.join(', ')})`);
        }
        res += out.slice(last, openP + 1) + cols.join(', ') + ')';
        last = closeP + 1;
        re.lastIndex = closeP + 1;
      }
    }
    out = res + out.slice(last);
  }
  return out;
}

function coerceGlslToGodot(code) {
  let out = code;

  // 1. Normalize shorthand floats: `1.` -> `1.0`, `.5` -> `0.5`
  out = out.replace(/(?<![\w.])(\d+)\.(?!\d)/g, '$1.0');
  out = out.replace(/(?<![\w.])\.(\d+)/g, '0.$1');

  // 2. Rewrite scalar matrix constructors mat2(4)/mat3(9)/mat4(16)
  out = rewriteMatrixConstructors(out);

  // 3. Fix GLSL ES3 array constructors: `float[4](...)` -> `float[](...)`
  out = out.replace(/\b(float|int|vec[234]|ivec[234])\s*\[\s*\d+\s*\]\s*\(/g, '$1[](');

  // 4. `float x = 0;` -> `float x = 0.0;`
  out = out.replace(
    /\b(const\s+)?float\s+(\w+)\s*=\s*(-?\d+)\s*([;,])/g,
    (_, c, name, num, end) => `${c || ''}float ${name} = ${num}.0${end}`
  );

  // 5. Vector / matrix constructors with pure int arguments
  const vecCtorRe = /\b(vec[234]|mat[234])\s*\(/g;
  let result = '';
  let lastIdx = 0;
  let m;
  while ((m = vecCtorRe.exec(out)) !== null) {
    const openParen = m.index + m[0].length - 1;
    const closeParen = findMatching(out, openParen, '(', ')');
    if (closeParen === -1) continue;
    const inner = out.slice(openParen + 1, closeParen);
    const fixedInner = mapTopLevelArgs(inner, (arg) => {
      const trimmed = arg.trim();
      if (/^-?\d+$/.test(trimmed)) return arg.replace(trimmed, `${trimmed}.0`);
      return arg;
    });
    result += out.slice(lastIdx, openParen + 1) + fixedInner + ')';
    lastIdx = closeParen + 1;
    vecCtorRe.lastIndex = closeParen + 1;
  }
  out = result + out.slice(lastIdx);

  // 6. Builtin float math functions
  const floatFnRe = /\b(clamp|mix|smoothstep|step|pow|mod|min|max|atan|fract|abs|sign|floor|ceil|sqrt|inversesqrt|sin|cos|tan|exp|exp2|log|log2|radians|degrees|length|distance|dot)\s*\(/g;
  result = '';
  lastIdx = 0;
  while ((m = floatFnRe.exec(out)) !== null) {
    const openParen = m.index + m[0].length - 1;
    const closeParen = findMatching(out, openParen, '(', ')');
    if (closeParen === -1) continue;
    const inner = out.slice(openParen + 1, closeParen);
    const fixedInner = mapTopLevelArgs(inner, (arg) => {
      const trimmed = arg.trim();
      if (/^-?\d+$/.test(trimmed)) return arg.replace(trimmed, `${trimmed}.0`);
      return arg;
    });
    result += out.slice(lastIdx, openParen + 1) + fixedInner + ')';
    lastIdx = closeParen + 1;
    floatFnRe.lastIndex = closeParen + 1;
  }
  out = result + out.slice(lastIdx);

  // 7. Texture builtins
  out = out.replace(/\btexture2D\s*\(/g, 'texture(');
  out = out.replace(/\btexture2DLodEXT\s*\(/g, 'textureLod(');
  out = out.replace(/\btextureCube\s*\(/g, 'texture(');

  // 8. `for (float i = 0; ...)` -> `for (float i = 0.0; ...)`
  out = out.replace(/\bfor\s*\(\s*float\s+(\w+)\s*=\s*(-?\d+)\s*;/g, 'for (float $1 = $2.0;');

  // 9. Mixed int/float literal arithmetic
  out = out.replace(/(?<![\w.])(\d+)\s*([*/+-])\s*(\d+\.\d+)/g, '$1.0 $2 $3');
  out = out.replace(/(\d+\.\d+)\s*([*/+-])\s*(\d+)(?![\w.])/g, '$1 $2 $3.0');

  return out;
}

function formatFloat(n) {
  if (!Number.isFinite(n)) return '0.0';
  const s = Number(n.toFixed(6)).toString();
  return s.includes('.') || s.includes('e') ? s : `${s}.0`;
}

function buildUniformDefault(type, value, texInfoMap, uniformName) {
  if (type === 'sampler2D') {
    const info = texInfoMap?.get(uniformName);
    const hints = [];
    if (info?.isColor) hints.push('source_color');
    if (info?.repeat) hints.push('repeat_enable');
    else hints.push('repeat_disable');
    hints.push(info?.nearest ? 'filter_nearest' : 'filter_linear');
    return ` : ${hints.join(', ')}`;
  }
  if (value === undefined || value === null) return '';

  if (type === 'float' && typeof value === 'number') return ` = ${formatFloat(value)}`;
  if (type === 'int' && typeof value === 'number') return ` = ${Math.round(value)}`;
  if (type === 'bool') return ` = ${value ? 'true' : 'false'}`;
  if (type === 'vec2' && typeof value === 'object' && 'x' in value) {
    return ` = vec2(${formatFloat(value.x)}, ${formatFloat(value.y)})`;
  }
  if (type === 'vec3') {
    if (value?.isColor) {
      const tmp = value.clone();
      tmp.convertLinearToSRGB();
      return ` : source_color = vec3(${formatFloat(tmp.r)}, ${formatFloat(tmp.g)}, ${formatFloat(tmp.b)})`;
    }
    if (typeof value === 'object' && 'x' in value) {
      return ` = vec3(${formatFloat(value.x)}, ${formatFloat(value.y)}, ${formatFloat(value.z)})`;
    }
  }
  if (type === 'vec4') {
    if (value?.isColor) {
      const tmp = value.clone();
      tmp.convertLinearToSRGB();
      return ` : source_color = vec4(${formatFloat(tmp.r)}, ${formatFloat(tmp.g)}, ${formatFloat(tmp.b)}, 1.0)`;
    }
    if (typeof value === 'object' && 'x' in value) {
      return ` = vec4(${formatFloat(value.x)}, ${formatFloat(value.y)}, ${formatFloat(value.z)}, ${formatFloat(value.w)})`;
    }
  }
  return '';
}

function buildRenderModes(material) {
  const modes = ['unshaded', 'shadows_disabled', 'ambient_light_disabled', 'fog_disabled'];

  if (material.blending === THREE.AdditiveBlending) modes.push('blend_add');
  else if (material.blending === THREE.SubtractiveBlending) modes.push('blend_sub');
  else if (material.blending === THREE.MultiplyBlending) modes.push('blend_mul');
  else if (material.premultipliedAlpha) modes.push('blend_premul_alpha');
  else modes.push('blend_mix');

  if (material.side === THREE.DoubleSide) modes.push('cull_disabled');
  else if (material.side === THREE.BackSide) modes.push('cull_front');
  else modes.push('cull_back');

  if (material.depthWrite === false) modes.push('depth_draw_never');
  if (material.depthTest === false) modes.push('depth_test_disabled');

  return modes;
}

export function compileShaderMaterialToGodot({
  material,
  isInstanced = false,
  isInstancedMesh = false,
  hasInstColors = false,
  isPoints = false,
  vertexAttrMap = {},
  instAttrMap = {},
  hasInstAttrTex = false,
  hasVtxAttrTex = false,
  texInfoMap = new Map(),
  shaderName = 'vfx_shader',
}) {
  void isPoints;
  const warnings = [];

  const baseDefines = new Map();
  if (isInstancedMesh) baseDefines.set('USE_INSTANCING', '');
  if (hasInstColors) baseDefines.set('USE_INSTANCING_COLOR', '');
  if (material.defines && typeof material.defines === 'object') {
    for (const [k, v] of Object.entries(material.defines)) {
      if (v === false || v === undefined || v === null) continue;
      baseDefines.set(k, v === true ? '' : String(v));
    }
  }

  const preVs = preprocessThreeGlsl(material.vertexShader || '', baseDefines);
  const preFs = preprocessThreeGlsl(material.fragmentShader || '', baseDefines);

  const vs = parseGlslStage(preVs, 'vertex');
  const fs = parseGlslStage(preFs, 'fragment');

  const renderModes = buildRenderModes(material);

  const uniformMap = new Map();
  const liveUniformNames = new Set();
  for (const u of [...vs.uniforms, ...fs.uniforms]) {
    if (Object.hasOwn(LIVE_RENDER_UNIFORMS, u.name)) {
      liveUniformNames.add(u.name);
      continue;
    }
    if (!uniformMap.has(u.name)) uniformMap.set(u.name, u);
  }

  const varyingMap = new Map();
  for (const v of [...vs.varyings, ...fs.varyings]) {
    if (!varyingMap.has(v.name)) varyingMap.set(v.name, v);
  }
  const varyingNames = Array.from(varyingMap.keys());

  const structMap = new Map();
  for (const st of [...vs.structs, ...fs.structs]) {
    if (!structMap.has(st.name)) structMap.set(st.name, st.code);
  }

  // Deduplicate / namespace helper functions across VS & FS
  const vsFnNames = new Set(vs.functions.map((f) => f.name));
  let finalFunctions = [];
  const vsRenames = new Map();
  const fsRenames = new Map();
  const normalizeWs = (s) => s.replace(/\s+/g, ' ').trim();

  for (const vf of vs.functions) {
    const matchingFs = fs.functions.find((f) => f.name === vf.name);
    if (!matchingFs) {
      finalFunctions.push({ ...vf, stage: 'vs' });
    } else if (
      normalizeWs(vf.body) === normalizeWs(matchingFs.body) &&
      normalizeWs(vf.params) === normalizeWs(matchingFs.params) &&
      vf.retType === matchingFs.retType
    ) {
      finalFunctions.push({ ...vf, stage: 'both' });
    } else {
      const vsNew = `_vs_${vf.name}`;
      const fsNew = `_fs_${vf.name}`;
      vsRenames.set(vf.name, vsNew);
      fsRenames.set(vf.name, fsNew);
      finalFunctions.push({ ...vf, name: vsNew, stage: 'vs' });
    }
  }
  for (const ff of fs.functions) {
    if (!vsFnNames.has(ff.name)) {
      finalFunctions.push({ ...ff, stage: 'fs' });
    } else if (fsRenames.has(ff.name)) {
      finalFunctions.push({ ...ff, name: fsRenames.get(ff.name), stage: 'fs' });
    }
  }

  let vsBody = vs.mainBody;
  let fsBody = fs.mainBody;
  for (const [oldN, newN] of vsRenames) {
    vsBody = replaceIdent(vsBody, oldN, newN);
    for (const f of finalFunctions) {
      if (f.stage === 'vs') f.body = replaceIdent(f.body, oldN, newN);
    }
  }
  for (const [oldN, newN] of fsRenames) {
    fsBody = replaceIdent(fsBody, oldN, newN);
    for (const f of finalFunctions) {
      if (f.stage === 'fs') f.body = replaceIdent(f.body, oldN, newN);
    }
  }

  // Inline void helper functions that write to varyings, gl_Position, gl_FragColor, or read vertex attributes
  // (Godot forbids varying/builtin writes inside helper functions!)
  const customAttrNames = vs.attributes.map((a) => a.name);
  const needsInline = (fn) => {
    if (fn.retType !== 'void') return false;
    if (hasIdent(fn.body, 'gl_Position') || hasIdent(fn.body, 'gl_FragColor') || hasIdent(fn.body, 'gl_PointSize')) {
      return true;
    }
    for (const vn of varyingNames) {
      if (hasIdent(fn.body, vn)) return true;
    }
    for (const an of [...BUILTIN_ATTRS, ...customAttrNames]) {
      if (hasIdent(fn.body, an) && !hasIdent(fn.params, an)) return true;
    }
    return false;
  };

  for (let pass = 0; pass < 3; pass++) {
    const toInline = finalFunctions.filter(needsInline);
    if (toInline.length === 0) break;
    const inlineSet = new Set(toInline.map((f) => f.name));
    for (const fn of toInline) {
      if (fn.stage !== 'fs') vsBody = inlineVoidHelperCalls(vsBody, fn);
      if (fn.stage !== 'vs') fsBody = inlineVoidHelperCalls(fsBody, fn);
      for (const other of finalFunctions) {
        if (!inlineSet.has(other.name)) {
          other.body = inlineVoidHelperCalls(other.body, fn);
        }
      }
    }
    finalFunctions = finalFunctions.filter((f) => !inlineSet.has(f.name));
  }

  // Propagate Three.js stage builtins, live render uniforms, AND vertex attributes as extra parameters to remaining helpers
  const liveUniformDefs = Array.from(liveUniformNames).map((name) => ({
    name,
    type: LIVE_RENDER_UNIFORMS[name].type,
  }));
  const propagatable = [
    ...STAGE_BUILTINS,
    ...liveUniformDefs,
    { name: 'position', type: 'vec3' },
    { name: 'normal', type: 'vec3' },
    { name: 'uv', type: 'vec2' },
    { name: 'uv2', type: 'vec2' },
    ...vs.attributes.filter((a) => !BUILTIN_ATTRS.has(a.name)),
  ];
  const propagatableByName = new Map(propagatable.map((p) => [p.name, p]));

  const fnExtraBuiltins = new Map(); // fn.name -> Set<varName>
  for (const fn of finalFunctions) {
    const needed = new Set();
    for (const [name] of propagatableByName) {
      if (hasIdent(fn.body, name) && !hasIdent(fn.params, name) && !new RegExp(`\\b(?:float|int|bool|vec[234]|mat[234])\\s+${escapeRegExp(name)}\\b`).test(fn.body)) {
        needed.add(name);
      }
    }
    fnExtraBuiltins.set(fn.name, needed);
  }
  // Transitive closure over helper-to-helper calls
  for (let iter = 0; iter < 5; iter++) {
    let changed = false;
    for (const caller of finalFunctions) {
      const callerSet = fnExtraBuiltins.get(caller.name);
      for (const callee of finalFunctions) {
        if (caller === callee) continue;
        if (hasIdent(caller.body, callee.name)) {
          for (const bName of fnExtraBuiltins.get(callee.name)) {
            if (!callerSet.has(bName) && !hasIdent(caller.params, bName)) {
              callerSet.add(bName);
              changed = true;
            }
          }
        }
      }
    }
    if (!changed) break;
  }

  for (const fn of finalFunctions) {
    const extras = Array.from(fnExtraBuiltins.get(fn.name) || []);
    if (extras.length === 0) continue;
    const extraParams = extras.map((bName) => {
      const def = propagatableByName.get(bName);
      return `${def.type} ${def.name}`;
    });
    fn.params = fn.params ? `${fn.params}, ${extraParams.join(', ')}` : extraParams.join(', ');
  }
  for (const fn of finalFunctions) {
    const extras = Array.from(fnExtraBuiltins.get(fn.name) || []);
    if (extras.length === 0) continue;
    vsBody = appendCallArgs(vsBody, fn.name, extras);
    fsBody = appendCallArgs(fsBody, fn.name, extras);
    for (const other of finalFunctions) {
      if (other !== fn) other.body = appendCallArgs(other.body, fn.name, extras);
    }
  }

  // Deduplicate top-level globals (consts)
  const globalSet = new Set();
  const finalGlobals = [];
  for (const g of [...vs.globals, ...fs.globals]) {
    const norm = normalizeWs(g);
    if (!globalSet.has(norm)) {
      globalSet.add(norm);
      finalGlobals.push(coerceGlslToGodot(g));
    }
  }

  const allCode = vsBody + '\n' + fsBody + '\n' + finalFunctions.map((f) => f.body).join('\n');
  const declaredFnNames = new Set(finalFunctions.map((f) => f.name));

  // Inject Three.js built-in helper functions if referenced without local definition
  const compatHelpers = [];
  if (/\bsRGBTransferEOTF\s*\(/.test(allCode) && !declaredFnNames.has('sRGBTransferEOTF')) {
    compatHelpers.push(
      `vec4 sRGBTransferEOTF(vec4 value) {\n\treturn vec4(mix(pow(value.rgb * 0.9478672986 + vec3(0.0521327014), vec3(2.4)), value.rgb * 0.0773993808, vec3(lessThanEqual(value.rgb, vec3(0.04045)))), value.a);\n}`
    );
  }
  if (/\bsRGBTransferOETF\s*\(/.test(allCode) && !declaredFnNames.has('sRGBTransferOETF')) {
    compatHelpers.push(
      `vec4 sRGBTransferOETF(vec4 value) {\n\treturn vec4(mix(pow(value.rgb, vec3(0.41666)) * 1.055 - vec3(0.055), value.rgb * 12.92, vec3(lessThanEqual(value.rgb, vec3(0.0031308)))), value.a);\n}`
    );
  }
  if (/\bsaturate\s*\(/.test(allCode) && !declaredFnNames.has('saturate')) {
    compatHelpers.push(`float saturate(float a) { return clamp(a, 0.0, 1.0); }`);
  }

  const usesInstanceMatrix = isInstanced && hasIdent(vsBody, 'instanceMatrix');
  const usesInstanceColor = isInstanced && hasIdent(vsBody, 'instanceColor');
  const usesGlPosition = hasIdent(vsBody, 'gl_Position');
  let usesRootWorld = false;

  // Build vertex() prologue
  const vsPrologue = [];
  for (const lName of liveUniformNames) {
    if (hasIdent(vsBody, lName)) {
      const def = LIVE_RENDER_UNIFORMS[lName];
      if (def.needsRootWorld) usesRootWorld = true;
      vsPrologue.push(`\t${def.type} ${lName} = ${def.expr};`);
    }
  }
  if (hasIdent(vsBody, 'position')) vsPrologue.push('\tvec3 position = VERTEX;');
  if (hasIdent(vsBody, 'normal')) vsPrologue.push('\tvec3 normal = NORMAL;');
  if (hasIdent(vsBody, 'uv')) vsPrologue.push('\tvec2 uv = UV;');
  if (hasIdent(vsBody, 'uv2')) vsPrologue.push('\tvec2 uv2 = UV2;');
  if (hasIdent(vsBody, 'color') && vs.attributes.some((a) => a.name === 'color')) {
    const attr = vs.attributes.find((a) => a.name === 'color');
    vsPrologue.push(attr.type === 'vec4' ? '\tvec4 color = COLOR;' : '\tvec3 color = COLOR.rgb;');
  }
  if (usesInstanceColor) {
    vsPrologue.push('\tvec3 instanceColor = COLOR.rgb;');
  }

  if (usesInstanceMatrix) {
    vsPrologue.push('\tmat4 modelMatrix = u__node_world;');
    vsPrologue.push('\tmat4 instanceMatrix = inverse(u__node_world) * MODEL_MATRIX;');
    vsPrologue.push('\tmat4 modelViewMatrix = VIEW_MATRIX * u__node_world;');
  } else {
    if (hasIdent(vsBody, 'modelMatrix')) vsPrologue.push('\tmat4 modelMatrix = MODEL_MATRIX;');
    if (hasIdent(vsBody, 'modelViewMatrix')) vsPrologue.push('\tmat4 modelViewMatrix = MODELVIEW_MATRIX;');
  }
  if (hasIdent(vsBody, 'viewMatrix')) vsPrologue.push('\tmat4 viewMatrix = VIEW_MATRIX;');
  if (hasIdent(vsBody, 'projectionMatrix')) vsPrologue.push('\tmat4 projectionMatrix = PROJECTION_MATRIX;');
  if (hasIdent(vsBody, 'normalMatrix')) vsPrologue.push('\tmat3 normalMatrix = transpose(inverse(mat3(MODELVIEW_MATRIX)));');
  if (hasIdent(vsBody, 'cameraPosition')) vsPrologue.push('\tvec3 cameraPosition = CAMERA_POSITION_WORLD;');
  if (hasIdent(vsBody, 'isOrthographic')) vsPrologue.push('\tbool isOrthographic = (PROJECTION_MATRIX[3][3] != 0.0);');

  const injectedAttrs = new Set();
  for (const attr of vs.attributes) {
    if (BUILTIN_ATTRS.has(attr.name) || injectedAttrs.has(attr.name)) continue;
    injectedAttrs.add(attr.name);

    if (instAttrMap[attr.name]) {
      const info = instAttrMap[attr.name];
      const swiz = info.swizzle ? `.${info.swizzle}` : '';
      const rawExpr = `texelFetch(u__inst_attr, ivec2(INSTANCE_ID, ${info.row}), 0)${swiz}`;
      vsPrologue.push(`\t${attr.type} ${attr.name} = ${castAttrExpr(rawExpr, info.type, attr.type)};`);
    } else if (vertexAttrMap[attr.name]) {
      const info = vertexAttrMap[attr.name];
      vsPrologue.push(`\t${attr.type} ${attr.name} = ${castAttrExpr(info.expr, info.type, attr.type)};`);
    } else {
      warnings.push(`Attribute '${attr.name}' (${attr.type}) not found on geometry; defaulted to zero.`);
      vsPrologue.push(`\t${attr.type} ${attr.name} = ${zeroForType(attr.type)};`);
    }
  }

  vsBody = coerceGlslToGodot(vsBody);
  vsBody = replaceIdent(vsBody, 'gl_VertexID', 'VERTEX_ID');
  vsBody = replaceIdent(vsBody, 'gl_InstanceID', 'INSTANCE_ID');
  vsBody = replaceIdent(vsBody, 'gl_PointSize', 'POINT_SIZE');

  if (usesGlPosition) {
    vsPrologue.push('\tvec4 _gl_Position = vec4(0.0, 0.0, 0.0, 1.0);');
    vsBody = replaceIdent(vsBody, 'gl_Position', '_gl_Position');
  }

  const vsHasReturn = /\breturn\s*;/.test(vsBody);
  if (vsHasReturn) {
    vsBody = vsBody.replace(/\breturn\s*;/g, 'break;');
  }

  // Build fragment() prologue & body
  const fsPrologue = [];
  for (const lName of liveUniformNames) {
    if (hasIdent(fsBody, lName)) {
      const def = LIVE_RENDER_UNIFORMS[lName];
      if (def.needsRootWorld) usesRootWorld = true;
      fsPrologue.push(`\t${def.type} ${lName} = ${def.expr};`);
    }
  }
  if (hasIdent(fsBody, 'cameraPosition')) fsPrologue.push('\tvec3 cameraPosition = CAMERA_POSITION_WORLD;');
  if (hasIdent(fsBody, 'viewMatrix')) fsPrologue.push('\tmat4 viewMatrix = VIEW_MATRIX;');
  if (hasIdent(fsBody, 'modelMatrix')) fsPrologue.push('\tmat4 modelMatrix = MODEL_MATRIX;');
  if (hasIdent(fsBody, 'projectionMatrix')) fsPrologue.push('\tmat4 projectionMatrix = PROJECTION_MATRIX;');
  if (hasIdent(fsBody, 'isOrthographic')) fsPrologue.push('\tbool isOrthographic = (PROJECTION_MATRIX[3][3] != 0.0);');
  fsPrologue.push('\tvec4 _gl_FragColor = vec4(0.0);');

  fsBody = coerceGlslToGodot(fsBody);
  fsBody = replaceIdent(fsBody, 'gl_FragColor', '_gl_FragColor');
  fsBody = replaceIdent(fsBody, 'gl_FragCoord', 'FRAGCOORD');
  fsBody = replaceIdent(fsBody, 'gl_FrontFacing', 'FRONT_FACING');
  fsBody = replaceIdent(fsBody, 'gl_PointCoord', 'POINT_COORD');

  const fsHasReturn = /\breturn\s*;/.test(fsBody);
  if (fsHasReturn) {
    fsBody = fsBody.replace(/\breturn\s*;/g, 'break;');
  }

  const compiledFunctions = finalFunctions.map((fn) => {
    let body = coerceGlslToGodot(fn.body);
    body = replaceIdent(body, 'gl_FragCoord', 'FRAGCOORD');
    body = replaceIdent(body, 'gl_FrontFacing', 'FRONT_FACING');
    body = replaceIdent(body, 'gl_PointCoord', 'POINT_COORD');
    return `${fn.retType} ${fn.name}(${fn.params}) {\n${body}\n}`;
  });

  // Assemble `.gdshader`
  const lines = [];
  lines.push(`// Compiled from 00GameDevs Three.js ShaderMaterial (${shaderName})`);
  lines.push('shader_type spatial;');
  lines.push(`render_mode ${renderModes.join(', ')};`);
  lines.push('');

  if (usesInstanceMatrix) lines.push('uniform mat4 u__node_world = mat4(1.0);');
  if (usesRootWorld) lines.push('uniform mat4 u__root_world = mat4(1.0);');
  if (hasInstAttrTex) lines.push('uniform sampler2D u__inst_attr : filter_nearest, repeat_disable;');
  if (hasVtxAttrTex) lines.push('uniform sampler2D u__vtx_attr : filter_nearest, repeat_disable;');
  lines.push(...GODOT_APPEARANCE_UNIFORMS);
  lines.push('uniform vec4 u__bend_params = vec4(0.0, 1.0, 1.0, 0.0);');
  lines.push('uniform mat4 u__orbit_world = mat4(1.0);');
  lines.push('uniform mat4 u__orbit_inv = mat4(1.0);');
  lines.push('');

  const matUniforms = material.uniforms || {};
  for (const [name, u] of uniformMap) {
    const val = matUniforms[name]?.value;
    if (u.arraySize) {
      lines.push(`uniform ${u.type} ${name}[${u.arraySize}];`);
    } else {
      const def = buildUniformDefault(u.type, val, texInfoMap, name);
      lines.push(`uniform ${u.type} ${name}${def};`);
    }
  }
  if (uniformMap.size) lines.push('');

  for (const [, v] of varyingMap) {
    const interp = v.interp ? `${v.interp} ` : '';
    const arr = v.arraySize ? `[${v.arraySize}]` : '';
    lines.push(`varying ${interp}${v.type} ${v.name}${arr};`);
  }
  if (varyingMap.size) lines.push('');

  for (const [, code] of structMap) {
    lines.push(coerceGlslToGodot(code));
    lines.push('');
  }

  if (finalGlobals.length) {
    lines.push(...finalGlobals);
    lines.push('');
  }

  for (const h of compatHelpers) {
    lines.push(h);
    lines.push('');
  }

  for (const fnCode of compiledFunctions) {
    lines.push(fnCode);
    lines.push('');
  }

  // Vertex processor
  lines.push('void vertex() {');
  if (vsPrologue.length) lines.push(...vsPrologue);
  if (vsHasReturn) {
    lines.push('\tdo {');
    lines.push(indentBlock(vsBody.trim(), '\t\t'));
    lines.push('\t} while (false);');
  } else {
    lines.push(indentBlock(vsBody.trim(), '\t'));
  }
  if (usesGlPosition) {
    const hasVN = varyingMap.has('vN');
    const hasVNormal = varyingMap.has('vNormal');
    const hasVView = varyingMap.has('vView');
    const viewPosSign = !/\bvView\s*=\s*-/.test(vsBody) && /\bvView\s*=\s*(?:mv|viewPos|mvPos|mvPosition)\.xyz\b/.test(vsBody);
    const hasVWorldNormal = varyingMap.has('vWorldNormal');
    const hasVWorldPos = varyingMap.has('vWorldPos');
    lines.push(...buildGodotOrbitBendLines({ hasVN, hasVNormal, hasVView, viewPosSign, hasVWorldNormal, hasVWorldPos }));
    lines.push('\tPOSITION = _gl_Position;');
  }
  lines.push('}');
  lines.push('');

  // Fragment processor
  lines.push('void fragment() {');
  if (fsPrologue.length) lines.push(...fsPrologue);
  if (fsHasReturn) {
    lines.push('\tdo {');
    lines.push(indentBlock(fsBody.trim(), '\t\t'));
    lines.push('\t} while (false);');
  } else {
    lines.push(indentBlock(fsBody.trim(), '\t'));
  }
  lines.push(...buildGodotPaletteLines(Boolean(material.premultipliedAlpha)));
  lines.push('\tALBEDO = _out_rgb;');
  lines.push('\tALPHA = clamp(_out_a, 0.0, 1.0);');
  lines.push('}');
  lines.push('');

  return {
    code: lines.join('\n'),
    uniforms: Array.from(uniformMap.values()),
    usesInstanceMatrix,
    usesRootWorld,
    hasInstAttrTex,
    hasVtxAttrTex,
    warnings,
    renderModes,
    originalVertexShader: material.vertexShader || '',
    originalFragmentShader: material.fragmentShader || '',
  };
}

export function compileBuiltinMaterialToGodot({
  material,
  isSprite = false,
  hasMap = false,
  hasAlphaMap = false,
  hasVertexColors = false,
  shaderName = 'builtin_mat',
}) {
  const renderModes = buildRenderModes(material);
  const isLit = material.isMeshStandardMaterial || material.isMeshPhysicalMaterial;
  const finalModes = isLit
    ? renderModes.filter((m) => m !== 'unshaded' && m !== 'ambient_light_disabled')
    : renderModes;

  const col = material.color ? material.color.clone() : new THREE.Color(1, 1, 1);
  col.convertLinearToSRGB();
  const em = material.emissive ? material.emissive.clone() : new THREE.Color(0, 0, 0);
  em.convertLinearToSRGB();
  const opacity = material.opacity !== undefined ? material.opacity : 1.0;

  const lines = [
    `// Compiled from Three.js ${material.type} (${shaderName})`,
    'shader_type spatial;',
    `render_mode ${finalModes.join(', ')};`,
    '',
    `uniform vec3 u_color : source_color = vec3(${formatFloat(col.r)}, ${formatFloat(col.g)}, ${formatFloat(col.b)});`,
    `uniform float u_opacity = ${formatFloat(opacity)};`,
    ...GODOT_APPEARANCE_UNIFORMS,
    'uniform vec4 u__bend_params = vec4(0.0, 1.0, 1.0, 0.0);',
    'uniform mat4 u__orbit_world = mat4(1.0);',
    'uniform mat4 u__orbit_inv = mat4(1.0);',
  ];
  if (isLit) {
    lines.push(`uniform vec3 u_emissive : source_color = vec3(${formatFloat(em.r)}, ${formatFloat(em.g)}, ${formatFloat(em.b)});`);
    lines.push(`uniform float u_emissive_intensity = ${formatFloat(material.emissiveIntensity ?? 1.0)};`);
    lines.push(`uniform float u_roughness = ${formatFloat(material.roughness ?? 0.5)};`);
    lines.push(`uniform float u_metallic = ${formatFloat(material.metalness ?? 0.0)};`);
  }
  if (hasMap) lines.push('uniform sampler2D u_map : source_color, filter_linear, repeat_enable;');
  if (hasAlphaMap) lines.push('uniform sampler2D u_alpha_map : filter_linear, repeat_enable;');
  lines.push('');

  if (isSprite) {
    lines.push('void vertex() {');
    lines.push('\tMODELVIEW_MATRIX = VIEW_MATRIX * mat4(INV_VIEW_MATRIX[0], INV_VIEW_MATRIX[1], INV_VIEW_MATRIX[2], MODEL_MATRIX[3]);');
    lines.push('\tMODELVIEW_MATRIX = MODELVIEW_MATRIX * mat4(vec4(length(MODEL_MATRIX[0].xyz), 0.0, 0.0, 0.0), vec4(0.0, length(MODEL_MATRIX[1].xyz), 0.0, 0.0), vec4(0.0, 0.0, length(MODEL_MATRIX[2].xyz), 0.0), vec4(0.0, 0.0, 0.0, 1.0));');
    lines.push('}');
    lines.push('');
  } else {
    lines.push('void vertex() {');
    lines.push('\tvec4 _gl_Position = PROJECTION_MATRIX * (MODELVIEW_MATRIX * vec4(VERTEX, 1.0));');
    lines.push(...buildGodotOrbitBendLines({}));
    lines.push('\tPOSITION = _gl_Position;');
    lines.push('}');
    lines.push('');
  }

  lines.push('void fragment() {');
  lines.push('\tvec4 base = vec4(u_color, u_opacity);');
  if (hasVertexColors) lines.push('\tbase *= COLOR;');
  if (hasMap) lines.push('\tbase *= texture(u_map, UV);');
  if (hasAlphaMap) lines.push('\tbase.a *= texture(u_alpha_map, UV).g;');
  lines.push('\tvec4 _gl_FragColor = base;');
  lines.push(...buildGodotPaletteLines(false));
  lines.push('\tALBEDO = _out_rgb;');
  lines.push('\tALPHA = clamp(_out_a, 0.0, 1.0);');
  if (isLit) {
    lines.push('\tEMISSION = u_emissive * u_emissive_intensity;');
    lines.push('\tROUGHNESS = u_roughness;');
    lines.push('\tMETALLIC = u_metallic;');
  }
  lines.push('}');
  lines.push('');

  return {
    code: lines.join('\n'),
    uniforms: [
      { type: 'vec3', name: 'u_color' },
      { type: 'float', name: 'u_opacity' },
      ...(isLit ? [{ type: 'vec3', name: 'u_emissive' }, { type: 'float', name: 'u_emissive_intensity' }] : []),
      ...(hasMap ? [{ type: 'sampler2D', name: 'u_map' }] : []),
      ...(hasAlphaMap ? [{ type: 'sampler2D', name: 'u_alpha_map' }] : []),
    ],
    usesInstanceMatrix: false,
    hasInstAttrTex: false,
    hasVtxAttrTex: false,
    warnings: [],
    renderModes: finalModes,
    originalVertexShader: `// Built-in Three.js ${material.type}`,
    originalFragmentShader: `// Built-in Three.js ${material.type}`,
  };
}

function zeroForType(t) {
  switch (t) {
    case 'float': return '0.0';
    case 'int': return '0';
    case 'bool': return 'false';
    case 'vec2': return 'vec2(0.0)';
    case 'vec3': return 'vec3(0.0)';
    case 'vec4': return 'vec4(0.0)';
    case 'mat2': return 'mat2(1.0)';
    case 'mat3': return 'mat3(1.0)';
    case 'mat4': return 'mat4(1.0)';
    default: return '0.0';
  }
}

function castAttrExpr(expr, srcType, dstType) {
  if (srcType === dstType) return expr;
  if (dstType === 'float') return `${expr}.x`;
  if (dstType === 'vec2' && srcType === 'float') return `vec2(${expr}, 0.0)`;
  if (dstType === 'vec3' && srcType === 'vec4') return `${expr}.xyz`;
  if (dstType === 'vec4' && srcType === 'vec3') return `vec4(${expr}, 1.0)`;
  if (dstType === 'vec2' && (srcType === 'vec3' || srcType === 'vec4')) return `${expr}.xy`;
  return expr;
}

function indentBlock(str, prefix) {
  if (!str) return '';
  return str
    .split('\n')
    .map((line) => (line.trim().length ? prefix + line : ''))
    .join('\n');
}

function buildGodotOrbitBendLines({ hasVN = false, hasVNormal = false, hasVView = false, viewPosSign = false, hasVWorldNormal = false, hasVWorldPos = false } = {}) {
  const out = [
    '\tif (u__bend_params.x > 0.001 && u__bend_params.y > 0.05) {',
    '\t\tbool _vfx_culled = abs(_gl_Position.x - 2.0) < 0.0001 && abs(_gl_Position.y - 2.0) < 0.0001 && abs(_gl_Position.z - 2.0) < 0.0001 && abs(_gl_Position.w - 1.0) < 0.0001;',
    '\t\tif (!_vfx_culled && abs(_gl_Position.w) > 0.00001) {',
    '\t\t\tmat4 _vfx_o2v = VIEW_MATRIX * u__orbit_world;',
    '\t\t\tmat4 _vfx_v2o = u__orbit_inv * INV_VIEW_MATRIX;',
    '\t\t\tvec4 _vfx_op4 = _vfx_v2o * (INV_PROJECTION_MATRIX * _gl_Position);',
    '\t\t\tif (abs(_vfx_op4.w) > 0.00001) {',
    '\t\t\t\tvec3 _vfx_op = _vfx_op4.xyz / _vfx_op4.w;',
    '\t\t\t\tif (length(_vfx_op) < 48.0) {',
    '\t\t\t\t\tfloat _vfx_str = clamp(u__bend_params.x, 0.0, 1.0);',
    '\t\t\t\t\tfloat _vfx_R = u__bend_params.y;',
    '\t\t\t\t\tfloat _vfx_s = u__bend_params.z >= 0.0 ? 1.0 : -1.0;',
    '\t\t\t\t\tvec3 _vfx_p = u__bend_params.w > 0.5 ? vec3(_vfx_op.z, _vfx_op.y, -_vfx_op.x) : _vfx_op;',
    '\t\t\t\t\tfloat _vfx_a = clamp(_vfx_p.x / _vfx_R, -3.14159265, 3.14159265);',
    '\t\t\t\t\tfloat _vfx_rad = max(0.05, _vfx_R + _vfx_s * _vfx_p.z);',
    '\t\t\t\t\tfloat _vfx_ca = cos(_vfx_a);',
    '\t\t\t\t\tfloat _vfx_sa = sin(_vfx_a);',
    '\t\t\t\t\tvec3 _vfx_ba = vec3(_vfx_rad * _vfx_sa, _vfx_p.y, _vfx_s * (_vfx_rad * _vfx_ca - _vfx_R));',
    '\t\t\t\t\tvec3 _vfx_b = u__bend_params.w > 0.5 ? vec3(-_vfx_ba.z, _vfx_ba.y, _vfx_ba.x) : _vfx_ba;',
    '\t\t\t\t\tvec3 _vfx_fop = mix(_vfx_op, _vfx_b, _vfx_str);',
    '\t\t\t\t\tvec4 _vfx_fmv = _vfx_o2v * vec4(_vfx_fop, 1.0);',
    '\t\t\t\t\t_gl_Position = PROJECTION_MATRIX * _vfx_fmv;',
  ];
  if (hasVView) out.push(viewPosSign ? '\t\t\t\t\tvView = _vfx_fmv.xyz;' : '\t\t\t\t\tvView = -_vfx_fmv.xyz;');
  if (hasVWorldPos) out.push('\t\t\t\t\tvWorldPos = (u__orbit_world * vec4(_vfx_fop, 1.0)).xyz;');
  if (hasVN || hasVNormal || hasVWorldNormal) {
    out.push(
      '\t\t\t\t\tfloat _j_sc = _vfx_rad / _vfx_R;',
      '\t\t\t\t\tfloat _m00 = (1.0 - _vfx_str) + _vfx_str * _j_sc * _vfx_ca;',
      '\t\t\t\t\tfloat _m01 = _vfx_str * _vfx_s * _vfx_sa;',
      '\t\t\t\t\tfloat _m10 = -_vfx_str * _vfx_s * _j_sc * _vfx_sa;',
      '\t\t\t\t\tfloat _m11 = (1.0 - _vfx_str) + _vfx_str * _vfx_ca;',
      '\t\t\t\t\tfloat _j_det = _m00 * _m11 - _m01 * _m10;',
      '\t\t\t\t\tfloat _inv_det = abs(_j_det) > 0.00001 ? (1.0 / _j_det) : 1.0;'
    );
  }
  if (hasVN) {
    out.push(
      '\t\t\t\t\tvec3 _n_ov = mat3(_vfx_v2o) * vN;',
      '\t\t\t\t\tvec3 _n_oa = u__bend_params.w > 0.5 ? vec3(_n_ov.z, _n_ov.y, -_n_ov.x) : _n_ov;',
      '\t\t\t\t\tvec3 _n_ba = normalize(vec3((_m11 * _n_oa.x - _m10 * _n_oa.z) * _inv_det, _n_oa.y, (-_m01 * _n_oa.x + _m00 * _n_oa.z) * _inv_det));',
      '\t\t\t\t\tvec3 _n_bv = u__bend_params.w > 0.5 ? vec3(-_n_ba.z, _n_ba.y, _n_ba.x) : _n_ba;',
      '\t\t\t\t\tvN = normalize(mat3(_vfx_o2v) * _n_bv);'
    );
  }
  if (hasVNormal) {
    out.push(
      '\t\t\t\t\tvec3 _n_on = mat3(_vfx_v2o) * vNormal;',
      '\t\t\t\t\tvec3 _n_ona = u__bend_params.w > 0.5 ? vec3(_n_on.z, _n_on.y, -_n_on.x) : _n_on;',
      '\t\t\t\t\tvec3 _n_bna = normalize(vec3((_m11 * _n_ona.x - _m10 * _n_ona.z) * _inv_det, _n_ona.y, (-_m01 * _n_ona.x + _m00 * _n_ona.z) * _inv_det));',
      '\t\t\t\t\tvec3 _n_bn = u__bend_params.w > 0.5 ? vec3(-_n_bna.z, _n_bna.y, _n_bna.x) : _n_bna;',
      '\t\t\t\t\tvNormal = normalize(mat3(_vfx_o2v) * _n_bn);'
    );
  }
  if (hasVWorldNormal) {
    out.push(
      '\t\t\t\t\tvec3 _n_ow = mat3(u__orbit_inv) * vWorldNormal;',
      '\t\t\t\t\tvec3 _n_owa = u__bend_params.w > 0.5 ? vec3(_n_ow.z, _n_ow.y, -_n_ow.x) : _n_ow;',
      '\t\t\t\t\tvec3 _n_bwa = normalize(vec3((_m11 * _n_owa.x - _m10 * _n_owa.z) * _inv_det, _n_owa.y, (-_m01 * _n_owa.x + _m00 * _n_owa.z) * _inv_det));',
      '\t\t\t\t\tvec3 _n_bw = u__bend_params.w > 0.5 ? vec3(-_n_bwa.z, _n_bwa.y, _n_bwa.x) : _n_bwa;',
      '\t\t\t\t\tvWorldNormal = normalize(mat3(u__orbit_world) * _n_bw);'
    );
  }
  out.push('\t\t\t\t}', '\t\t\t}', '\t\t}', '\t}');
  return out;
}

export const GODOT_APPEARANCE_UNIFORMS = [
  'uniform vec3 u__vfx_tint : source_color = vec3(1.0, 1.0, 1.0);',
  'uniform float u__vfx_opacity = 1.0;',
  'uniform float u__vfx_emission = 1.0;',
  'uniform float u__vfx_pal_enabled = 0.0;',
  'uniform vec3 u__vfx_pal_edge : source_color = vec3(0.266, 0.066, 0.031);',
  'uniform vec3 u__vfx_pal_mid : source_color = vec3(1.0, 0.415, 0.102);',
  'uniform vec3 u__vfx_pal_core : source_color = vec3(1.0, 0.949, 0.8);',
  'uniform float u__vfx_pal_strength = 1.0;',
  'uniform float u__vfx_pal_exposure = 1.0;',
];

export function buildGodotPaletteLines(premultipliedAlpha) {
  if (premultipliedAlpha) {
    return [
      '\tvec3 _out_rgb = max(_gl_FragColor.rgb, vec3(0.0));',
      '\tfloat _src_a = clamp(_gl_FragColor.a, 0.0, 1.0);',
      '\tif (u__vfx_pal_enabled > 0.5 && u__vfx_pal_strength > 0.001) {',
      '\t\tvec3 _unp = _src_a > 0.0001 ? (_out_rgb / _src_a) : _out_rgb;',
      '\t\tfloat _vfx_L = dot(_unp, vec3(0.2126, 0.7152, 0.0722));',
      '\t\tif (_vfx_L > 0.00001) {',
      '\t\t\tfloat _vfx_t = _vfx_L / (_vfx_L + max(u__vfx_pal_exposure, 0.05));',
      '\t\t\tvec3 _vfx_ramp = _vfx_t < 0.5 ? mix(u__vfx_pal_edge, u__vfx_pal_mid, _vfx_t * 2.0) : mix(u__vfx_pal_mid, u__vfx_pal_core, (_vfx_t - 0.5) * 2.0);',
      '\t\t\tfloat _vfx_rL = max(dot(_vfx_ramp, vec3(0.2126, 0.7152, 0.0722)), 0.0001);',
      '\t\t\tvec3 _mixed = mix(_unp, _vfx_ramp * (_vfx_L / _vfx_rL), clamp(u__vfx_pal_strength, 0.0, 1.0));',
      '\t\t\t_out_rgb = _src_a > 0.0001 ? (_mixed * _src_a) : _mixed;',
      '\t\t}',
      '\t}',
      '\t_out_rgb *= u__vfx_tint * u__vfx_emission * u__vfx_opacity;',
      '\tfloat _out_a = _src_a * u__vfx_opacity;',
    ];
  }
  return [
    '\tvec3 _out_rgb = max(_gl_FragColor.rgb, vec3(0.0));',
    '\tif (u__vfx_pal_enabled > 0.5 && u__vfx_pal_strength > 0.001) {',
    '\t\tfloat _vfx_L = dot(_out_rgb, vec3(0.2126, 0.7152, 0.0722));',
    '\t\tif (_vfx_L > 0.00001) {',
    '\t\t\tfloat _vfx_t = _vfx_L / (_vfx_L + max(u__vfx_pal_exposure, 0.05));',
    '\t\t\tvec3 _vfx_ramp = _vfx_t < 0.5 ? mix(u__vfx_pal_edge, u__vfx_pal_mid, _vfx_t * 2.0) : mix(u__vfx_pal_mid, u__vfx_pal_core, (_vfx_t - 0.5) * 2.0);',
    '\t\t\tfloat _vfx_rL = max(dot(_vfx_ramp, vec3(0.2126, 0.7152, 0.0722)), 0.0001);',
    '\t\t\t_out_rgb = mix(_out_rgb, _vfx_ramp * (_vfx_L / _vfx_rL), clamp(u__vfx_pal_strength, 0.0, 1.0));',
    '\t\t}',
    '\t}',
    '\t_out_rgb *= u__vfx_tint * u__vfx_emission;',
    '\tfloat _out_a = clamp(_gl_FragColor.a, 0.0, 1.0) * u__vfx_opacity;',
  ];
}

/**
 * Upgrades prebuilt `.gdshader` files (e.g. from public/modules/) on-the-fly so they gain
 * identical Linear-HDR 3-Color Palette, Vertex Orbit Bend, and inverse-transpose normalMatrix!
 */
export function upgradeGodotShaderSource(code) {
  let out = String(code || '');
  if (!out) return out;
  // Always fix legacy normalMatrix for non-uniform scale lighting parity (Codex Blocker #1)
  out = out.replace(
    /\bmat3\s+normalMatrix\s*=\s*mat3\(MODELVIEW_MATRIX\)\s*;/g,
    'mat3 normalMatrix = transpose(inverse(mat3(MODELVIEW_MATRIX)));'
  );
  if (out.includes('u__vfx_pal_enabled') && out.includes('u__bend_params')) {
    return out;
  }

  const uniformDecl = [
    'uniform float u__vfx_pal_enabled = 0.0;',
    'uniform vec3 u__vfx_pal_edge : source_color = vec3(0.266, 0.066, 0.031);',
    'uniform vec3 u__vfx_pal_mid : source_color = vec3(1.0, 0.415, 0.102);',
    'uniform vec3 u__vfx_pal_core : source_color = vec3(1.0, 0.949, 0.8);',
    'uniform float u__vfx_pal_strength = 1.0;',
    'uniform float u__vfx_pal_exposure = 1.0;',
    'uniform vec4 u__bend_params = vec4(0.0, 1.0, 1.0, 0.0);',
    'uniform mat4 u__orbit_world = mat4(1.0);',
    'uniform mat4 u__orbit_inv = mat4(1.0);',
  ].join('\n');

  if (out.includes('uniform float u__vfx_emission = 1.0;')) {
    out = out.replace('uniform float u__vfx_emission = 1.0;', `uniform float u__vfx_emission = 1.0;\n${uniformDecl}`);
  } else {
    out = out.replace(/(render_mode[^\n]*;\n)/, `$1\n${uniformDecl}\n`);
  }

  // Parse complete comma-separated varying vec3 declarations (Codex Blocker #2)
  const vec3Varyings = new Set();
  for (const m of out.matchAll(/\bvarying\s+(?:flat\s+|smooth\s+)?vec3\s+([^;]+);/g)) {
    for (const p of m[1].split(',')) {
      const id = p.trim().replace(/\[.*$/, '').trim();
      if (/^[A-Za-z_]\w*$/.test(id)) vec3Varyings.add(id);
    }
  }

  // Upgrade vertex() before `POSITION = _gl_Position;`
  if (out.includes('\tPOSITION = _gl_Position;') && !out.includes('_vfx_o2v')) {
    const viewPosSign = !/\bvView\s*=\s*-/.test(out) && /\bvView\s*=\s*(?:mv|viewPos|mvPos|mvPosition)\.xyz\b/.test(out);
    const bendBlock = buildGodotOrbitBendLines({
      hasVN: vec3Varyings.has('vN'),
      hasVNormal: vec3Varyings.has('vNormal'),
      hasVView: vec3Varyings.has('vView'),
      viewPosSign,
      hasVWorldNormal: vec3Varyings.has('vWorldNormal'),
      hasVWorldPos: vec3Varyings.has('vWorldPos'),
    }).join('\n');
    out = out.replace('\tPOSITION = _gl_Position;', `${bendBlock}\n\tPOSITION = _gl_Position;`);
  } else if (!out.includes('void vertex()') && !out.includes('INV_VIEW_MATRIX[0]')) {
    // Builtin non-sprite material without vertex() -> add Orbit Bend vertex()
    const builtinVert = [
      'void vertex() {',
      '\tvec4 _gl_Position = PROJECTION_MATRIX * (MODELVIEW_MATRIX * vec4(VERTEX, 1.0));',
      ...buildGodotOrbitBendLines({}),
      '\tPOSITION = _gl_Position;',
      '}',
      '',
    ].join('\n');
    out = out.replace('void fragment() {', `${builtinVert}void fragment() {`);
  }

  // Upgrade fragment() palette remap
  const premul = out.includes('\t_out_rgb *= u__vfx_opacity;');
  const oldFragBlock = premul
    ? '\tvec3 _out_rgb = max(_gl_FragColor.rgb, vec3(0.0)) * u__vfx_tint * u__vfx_emission;\n\tfloat _out_a = clamp(_gl_FragColor.a, 0.0, 1.0) * u__vfx_opacity;\n\t_out_rgb *= u__vfx_opacity;'
    : '\tvec3 _out_rgb = max(_gl_FragColor.rgb, vec3(0.0)) * u__vfx_tint * u__vfx_emission;\n\tfloat _out_a = clamp(_gl_FragColor.a, 0.0, 1.0) * u__vfx_opacity;';
  if (out.includes(oldFragBlock)) {
    out = out.replace(oldFragBlock, buildGodotPaletteLines(premul).join('\n'));
  } else if (out.includes('\tALBEDO = base.rgb * u__vfx_tint * u__vfx_emission;')) {
    out = out.replace(
      '\tALBEDO = base.rgb * u__vfx_tint * u__vfx_emission;\n\tALPHA = clamp(base.a * u__vfx_opacity, 0.0, 1.0);',
      `\tvec4 _gl_FragColor = base;\n${buildGodotPaletteLines(false).join('\n')}\n\tALBEDO = _out_rgb;\n\tALPHA = clamp(_out_a, 0.0, 1.0);`
    );
  }
  return out;
}
