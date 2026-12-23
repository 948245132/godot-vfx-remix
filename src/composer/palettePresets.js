/**
 * Shared Linear-HDR 3-Color Palette (Edge / Mid / Core) & Orbit Bend normalizers
 * used identically by Three.js (`shaderAppearance.js`) and Godot 4.8 (`glslToGdshader.js` / `compositionCompiler.js`).
 */

export const PALETTE_PRESETS = [
  { id: 'original', zh: '原色', enabled: false, edge: '#441108', mid: '#ff6a1a', core: '#fff2cc', strength: 1.0, exposure: 1.0 },
  { id: 'fire', zh: '烈焰', enabled: true, edge: '#991b06', mid: '#ff6a12', core: '#fff1b8', strength: 1.0, exposure: 1.0 },
  { id: 'frost', zh: '寒冰', enabled: true, edge: '#0a2e7a', mid: '#18b8ff', core: '#e6fbff', strength: 1.0, exposure: 1.0 },
  { id: 'poison', zh: '剧毒', enabled: true, edge: '#114d18', mid: '#34e83a', core: '#ebff9e', strength: 1.0, exposure: 1.0 },
  { id: 'void', zh: '暗影', enabled: true, edge: '#24094a', mid: '#9333ea', core: '#f3d1ff', strength: 1.0, exposure: 1.0 },
  { id: 'holy', zh: '圣光', enabled: true, edge: '#7a4b06', mid: '#fbbf24', core: '#fffbe6', strength: 1.0, exposure: 1.0 },
  { id: 'plasma', zh: '电浆', enabled: true, edge: '#7a0949', mid: '#f43f5e', core: '#a5f3fc', strength: 1.0, exposure: 1.0 },
];

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(x) ? x : lo));

export function srgbChannelToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function linearChannelToSrgb(c) {
  const v = Math.max(0, c);
  return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}

export function hexToLinearRgb(hex, fallback = [1, 1, 1]) {
  if (Array.isArray(hex) && hex.length >= 3) {
    return [
      Math.max(0, Number(hex[0]) || 0),
      Math.max(0, Number(hex[1]) || 0),
      Math.max(0, Number(hex[2]) || 0),
    ];
  }
  const h = String(hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return [...fallback];
  return [
    srgbChannelToLinear(parseInt(h.slice(0, 2), 16) / 255),
    srgbChannelToLinear(parseInt(h.slice(2, 4), 16) / 255),
    srgbChannelToLinear(parseInt(h.slice(4, 6), 16) / 255),
  ];
}

export function linearRgbToHex(rgb, fallback = '#ffffff') {
  if (typeof rgb === 'string' && /^#[0-9a-fA-F]{6}$/.test(rgb)) return rgb;
  if (!Array.isArray(rgb) || rgb.length < 3) return fallback;
  const maxC = Math.max(1, rgb[0], rgb[1], rgb[2]);
  const toByte = (c) => Math.max(0, Math.min(255, Math.round(linearChannelToSrgb(c / maxC) * 255)));
  return '#' + [rgb[0], rgb[1], rgb[2]].map((c) => toByte(c).toString(16).padStart(2, '0')).join('');
}

export function normalizePalette(p = null) {
  if (!p || typeof p !== 'object') {
    return {
      enabled: false,
      edge: '#441108',
      mid: '#ff6a1a',
      core: '#fff2cc',
      strength: 1.0,
      exposure: 1.0,
    };
  }
  return {
    enabled: p.enabled === true,
    edge: linearRgbToHex(p.edge, '#441108'),
    mid: linearRgbToHex(p.mid, '#ff6a1a'),
    core: linearRgbToHex(p.core, '#fff2cc'),
    strength: clamp(Number(p.strength ?? 1.0), 0, 1),
    exposure: clamp(Number(p.exposure ?? 1.0), 0.1, 4.0),
  };
}

export function normalizeOrbitBend(b = null) {
  if (!b || typeof b !== 'object') {
    return { enabled: false, strength: 1.0, axis: 'x' };
  }
  return {
    enabled: b.enabled === true,
    strength: clamp(Number(b.strength ?? 1.0), 0, 1),
    axis: b.axis === 'z' ? 'z' : 'x',
  };
}
