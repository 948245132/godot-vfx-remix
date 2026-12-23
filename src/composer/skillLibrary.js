import { compositionItem, slugifySkillId } from './compositionRecipe.js';
import { ticksToSec } from './timelineEvaluator.js';

const CACHE_KEY = '00gd_saved_skills_v1';
const errors = { SCHEMA_MISMATCH: 'ID 属于另一类技能，请另存为', INVALID_RECIPE: '技能来源或参数无效', EXISTS: 'ID 已存在，请换一个 ID', NOT_FOUND: '找不到该技能，请刷新技能库' };

async function request(action = '', body) {
  if (import.meta.env && !import.meta.env.DEV) return null;
  let response;
  try {
    response = await fetch('/api/compositions' + action, body ? {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    } : { cache: 'no-store' });
  } catch {
    throw new Error('无法连接技能库，请稍后重试');
  }
  // A static preview may return the SPA HTML instead of serving the Vite API.
  if (!response.headers.get('content-type')?.includes('application/json')) {
    if (response.ok || [404, 405].includes(response.status)) return null;
    throw new Error(`服务器错误 (${response.status})`);
  }
  const data = await response.json();
  if (!data.ok) throw new Error(errors[data.error] || data.error || '操作失败');
  return data;
}

function cachedItems() {
  try {
    const items = JSON.parse(localStorage.getItem(CACHE_KEY));
    if (Array.isArray(items)) return items.flatMap(({ recipe, updatedAt, localOnly }) => {
      try { return [{ ...compositionItem(recipe, updatedAt), localOnly }]; } catch { return []; }
    });
  } catch {}
  return [];
}

export class SkillLibrary {
  constructor(store, timeline, { onLoad, onVariantChange, getActiveId }) {
    this.store = store;
    this.timeline = timeline;
    this.onLoad = onLoad;
    this.onVariantChange = onVariantChange;
    this.getActiveId = getActiveId;
    this.activeVariant = null;
    this.variantButton = document.getElementById('saveVariantBtn');
    this.variantStatus = document.getElementById('variantStatus');
    this.items = cachedItems();
    this.list = document.getElementById('savedList');
    this.count = document.getElementById('savedCount');
    this.dialog = document.getElementById('skillDialog');
    this.name = document.getElementById('skillName');
    this.id = document.getElementById('skillId');
    this.submit = document.getElementById('skillSubmit');
    this.error = document.getElementById('skillError');
    document.getElementById('skillCancel').onclick = () => this.dialog.close();
    this.dialog.oncancel = (event) => { if (this.busy) event.preventDefault(); };
    document.getElementById('skillForm').onsubmit = (event) => {
      event.preventDefault();
      if (!this.name.value.trim()) {
        this.error.textContent = '请输入技能名称';
        return;
      }
      this.write({ ...this.dialogAction, titleZh: this.name.value.trim(), requestedId: this.id.value.trim() });
    };
    this.render();
  }

  async refresh() {
    if (this.busy) return;
    const initial = this.items;
    try {
      const data = await request();
      if (this.items !== initial || this.busy) return;
      if (data) {
        // Keep locally created drafts available when the dev server comes back.
        const local = initial.filter((item) => item.localOnly);
        this.commit([...local, ...data.items.filter((item) => !local.some((l) => l.id === item.id))]);
        if (this.store.savedId && this.find(this.store.savedId)?.kind !== 'composition') this.store.detachSaved();
        if (this.activeVariant && this.find(this.activeVariant.id)?.kind !== 'source_variant') this.setVariant(null, true);
      }
      this.render();
    } catch (error) {
      this.timeline.setSaveStatus(error.message, true);
    }
  }

  find(id) {
    return this.items.find((item) => item.id === id);
  }

  commit(items, localOnly = false) {
    items.sort((a, b) => b.updatedAt - a.updatedAt);
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(items));
    } catch {
      if (localOnly) throw new Error('浏览器存储空间不足，未保存');
    }
    this.items = items;
  }

  setVariant(variant, notify = false) {
    this.activeVariant = variant;
    this.variantButton.textContent = variant ? '💾 保存覆盖变体' : '💾 另存为我的技能';
    this.variantStatus.textContent = '';
    if (notify) this.onVariantChange();
  }

  openDialog(renamingId = null, source = null) {
    if (this.busy || this.dialog.open) return Promise.resolve(false);
    this.dialogAction = { renamingId, source };
    const action = renamingId ? '重命名' : '另存为';
    document.getElementById('skillDialogTitle').textContent = action + (source ? '原版变体' : '技能');
    document.getElementById('skillDialogHint').textContent = renamingId
      ? '只修改名称和 ID，保留当前编辑。留空沿用原 ID。'
      : '创建独立副本，原技能保持不变。ID 留空时根据名称生成。';
    this.name.value = renamingId
      ? (this.store.savedId === renamingId ? this.store.state.titleZh : this.find(renamingId)?.titleZh)
      : source?.titleZh || this.store.state.titleZh + (this.store.savedId ? ' 副本' : '');
    this.id.value = renamingId || '';
    this.id.placeholder = renamingId || '自动生成，如 frost_blade';
    this.submit.textContent = action;
    this.error.textContent = '';
    this.dialog.returnValue = '';
    this.dialog.showModal();
    this.name.select();
    return new Promise((resolve) => {
      this.abortSwitch = () => resolve(false);
      this.dialog.addEventListener('close', () => {
        this.abortSwitch = null;
        resolve(this.dialog.returnValue === 'saved');
      }, { once: true });
    });
  }

  async save() {
    if (!this.store.savedId) return this.openDialog();
    return this.write({ overwriteId: this.store.savedId, titleZh: this.store.state.titleZh });
  }

  saveVariant(sourceEffectId, titleZh, options) {
    const source = { schema: 'vfx-source-variant-v1', titleZh, sourceEffectId, options: structuredClone(options) };
    if (!this.activeVariant) return this.openDialog(null, source);
    return this.write({ source, overwriteId: this.activeVariant.id, titleZh: this.activeVariant.titleZh });
  }

  async write({ titleZh, requestedId, renamingId, overwriteId, source }) {
    if (this.busy) return false;
    const { store, timeline, activeVariant } = this;
    const state = store.state;
    const docToken = store.docToken;
    const revision = state.revision;
    const existingId = renamingId || overwriteId;
    const id = requestedId || existingId || slugifySkillId(titleZh);
    const existing = this.find(existingId);
    const isSource = !!source || (renamingId && existing?.kind === 'source_variant');
    this.busy = true;
    this.variantButton.disabled = this.submit.disabled = document.getElementById('skillCancel').disabled = true;
    timeline.setSaving(true);
    const status = (text, error = false) => {
      if (isSource) this.variantStatus.textContent = text;
      else timeline.setSaveStatus(text, error);
    };
    status('保存中…');
    try {
      if (existingId !== id && this.find(id)) throw new Error(errors.EXISTS);
      if (renamingId && !existing) throw new Error(errors.NOT_FOUND);
      const recipe = { ...structuredClone(renamingId ? existing.recipe : source || state), id, titleZh };
      const local = compositionItem(recipe);
      if (existing && existing.kind !== local.kind) throw new Error(errors.SCHEMA_MISMATCH);
      const data = renamingId
        ? !existing.localOnly && await request('/rename', { oldId: renamingId, newId: id, newTitleZh: titleZh })
        : await request('/save', { recipe, overwrite: !!existingId && !existing?.localOnly });
      if (existing && !existing.localOnly && !data) throw new Error('无法连接磁盘服务，请稍后重试');
      const item = data ? data.item : { ...local, localOnly: true };
      this.commit([item, ...this.items.filter((i) => i.id !== existingId && i.id !== item.id)], !data);
      let clean = true;
      if (isSource) {
        if (activeVariant === this.activeVariant && (!renamingId || activeVariant?.id === renamingId)) {
          this.setVariant(item.recipe, true);
        }
      } else if (!renamingId || store.savedId === renamingId) {
        const sameDoc = store.docToken === docToken;
        const unchanged = sameDoc && state === store.state && revision === state.revision;
        store.markSaved(item.recipe, { preserveTitle: !unchanged, docToken: renamingId ? store.docToken : docToken });
        clean = unchanged && !store.dirty;
      }
      if (this.dialog.open) this.dialog.close(clean ? 'saved' : '');
      status(!clean ? '未保存' : !data ? '已存本机' : renamingId ? '已重命名' : '已保存');
      this.render();
      return clean;
    } catch (error) {
      // A failed Save As can be retried, but must never resume an earlier navigation.
      this.abortSwitch?.();
      this.error.textContent = error.message;
      status(error.message, true);
      return false;
    } finally {
      this.variantButton.disabled = this.submit.disabled = document.getElementById('skillCancel').disabled = false;
      this.busy = false;
      timeline.setSaving(false);
    }
  }

  async remove(item) {
    if (this.busy || !confirm(`确定删除「${item.titleZh}」？此操作无法撤销。`)) return;
    this.busy = true;
    try {
      if (!item.localOnly && !await request('/delete', { id: item.id })) {
        throw new Error('无法连接磁盘服务，请稍后重试');
      }
      this.commit(this.items.filter((i) => i.id !== item.id), item.localOnly);
      if (this.store.savedId === item.id) this.store.detachSaved();
      if (this.activeVariant?.id === item.id) this.setVariant(null, true);
      this.render();
    } catch (error) {
      this.list.querySelector('.library-message').textContent = error.message;
    } finally {
      this.busy = false;
    }
  }

  render() {
    this.count.textContent = this.items.length;
    const q = document.getElementById('searchInput').value.trim().toLowerCase();
    const items = this.items.filter((item) => `${item.titleZh} ${item.id}`.toLowerCase().includes(q));
    this.list.innerHTML = '<div class="library-message" role="status"></div>';
    if (!items.length) {
      this.list.firstChild.textContent = q ? '没有匹配的技能' : '保存组合或原版变体后，即可在这里打开。';
    }
    for (const item of items) {
      const card = document.createElement('div');
      card.className = 'effect-item saved-item';
      const variant = item.kind === 'source_variant';
      card.classList.toggle('active', item.id === this.getActiveId(this.activeVariant));
      card.innerHTML = `
        <button class="skill-load">
          <span class="ei-top"><span class="skill-kind ${variant ? 'variant' : ''}">${variant ? '[原版变体]' : '[组合]'}</span><b class="ei-name"></b></span>
          <span class="mono"></span>
        </button>
        <div class="ei-sub"><span></span>
          <button class="btn-ghost skill-rename">重命名</button>
          <button class="btn-ghost skill-delete">删除</button>
        </div>`;
      card.querySelector('b').textContent = item.titleZh;
      card.querySelector('.mono').textContent = item.id;
      const hint = variant ? item.sourceEffectId : `${item.clipCount} 片段 · ${ticksToSec(item.durationTicks).toFixed(1)}s`;
      card.querySelector('.ei-sub span').textContent = hint + (item.localOnly ? ' · 本机' : '');
      card.onclick = async () => {
        if (this.busy) return;
        try {
          await this.onLoad(item);
          this.render();
        } catch (error) {
          this.list.querySelector('.library-message').textContent = error.message;
        }
      };
      card.querySelector('.skill-rename').onclick = (e) => { e.stopPropagation(); this.openDialog(item.id); };
      card.querySelector('.skill-delete').onclick = (e) => { e.stopPropagation(); this.remove(item); };
      this.list.appendChild(card);
    }
  }
}
