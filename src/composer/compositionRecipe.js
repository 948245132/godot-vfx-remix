import { effectIds as gdEffectIds } from '../../vendor/00GameDevs-VFX-Library/catalog.js';
import { effectIds as vpcgEffectIds } from '../../vendor/vision-pcg-vfx/catalog.js';

// Shared by the Vite disk API and the offline library.
export function safeSkillId(value) {
  return String(value ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
}

export function slugifySkillId(titleZh) {
  const title = String(titleZh || '').trim();
  const slug = title.toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^[_-]+|[_-]+$/g, '');
  if (slug) return slug.slice(0, 100);

  let hash = 0;
  for (const ch of title) hash = (Math.imul(hash, 31) + ch.codePointAt(0)) >>> 0;
  return `custom_${hash.toString(36)}`;
}

const sourceIds = new Set([...gdEffectIds, ...vpcgEffectIds]);
const isRecord = (value) => !!value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;

function isOptionValue(value, depth = 0) {
  if (depth > 16) return false;
  if (typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value)) return true;
  if (Array.isArray(value)) return value.every((v) => isOptionValue(v, depth + 1));
  return isRecord(value) && Object.entries(value).every(([key, v]) =>
    !['__proto__', 'constructor', 'prototype'].includes(key) && isOptionValue(v, depth + 1));
}

// Stable across option insertion orders, including nested settings and sequences.
export function optionsKey(options) {
  return JSON.stringify(options, (_, v) => isRecord(v)
    ? Object.fromEntries(Object.keys(v).sort().map((key) => [key, v[key]])) : v);
}

export function compositionItem(recipe, updatedAt = Date.now()) {
  if (!recipe?.id || safeSkillId(recipe.id) !== recipe.id ||
      (recipe.titleZh != null && typeof recipe.titleZh !== 'string')) throw new Error('INVALID_RECIPE');
  const common = { id: recipe.id, titleZh: recipe.titleZh || recipe.id, updatedAt, recipe };
  if (recipe.schema === 'vfx-source-variant-v1') {
    if (!sourceIds.has(recipe.sourceEffectId) || !isRecord(recipe.options) || !isOptionValue(recipe.options)
        || 'clips' in recipe || 'tracks' in recipe) throw new Error('INVALID_RECIPE');
    return { ...common, kind: 'source_variant', sourceEffectId: recipe.sourceEffectId };
  }
  if (recipe.schema !== 'vfx-composition-v1' || !Array.isArray(recipe.clips) || !Array.isArray(recipe.tracks)) {
    throw new Error('INVALID_RECIPE');
  }
  return {
    ...common, kind: 'composition',
    clipCount: recipe.clips.length,
    durationTicks: recipe.durationTicks || 720,
  };
}
