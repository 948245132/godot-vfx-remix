import catalogData from '../vendor/00GameDevs-VFX-Library/catalog.js';
import { loadEffect } from '../vendor/00GameDevs-VFX-Library/index.js';
import {
  effects as visionPcgEffects,
  effectIds as visionPcgEffectIds,
  loadVisionPcgEffect,
} from '../vendor/vision-pcg-vfx/index.js';

const gdEffects = (catalogData.effects || []).map((e) => ({ ...e, source: '00gamedevs' }));
const visionPcgIdSet = new Set(visionPcgEffectIds);

export const allEffects = [...gdEffects, ...visionPcgEffects];
export const allEffectIds = allEffects.map((e) => e.id);
export const allCategories = ['all', 'vision-pcg', ...new Set(allEffects.map((e) => e.folder))];

export async function loadEffectModule(id) {
  if (visionPcgIdSet.has(id)) {
    return loadVisionPcgEffect(id);
  }
  return loadEffect(id);
}
