import catalogData from '../vendor/00GameDevs-VFX-Library/catalog.js';
import { loadEffect } from '../vendor/00GameDevs-VFX-Library/index.js';

export const allEffects = catalogData.effects || [];
export const allCategories = ['all', ...new Set(allEffects.map((e) => e.folder))];

export async function loadEffectModule(id) {
  return loadEffect(id);
}
