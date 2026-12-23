import { ROLES } from '../modules/moduleClassifier.js';

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Right-panel Visual Module / Particle Library (shown in "仅 Three.js" compose mode).
 * Displays decomposed 00GameDevs modules with real GPU-rendered thumbnails + Chinese names.
 * Supports click-to-add at playhead, drag-to-timeline (any time range), and drag-to-3D-canvas.
 */
export class ModuleLibraryView {
  constructor(container, { onAddModule, onDecomposeCurrent, onSwitchToGodot, onDragStartModule }) {
    this.container = container;
    this.onAddModule = onAddModule;
    this.onDecomposeCurrent = onDecomposeCurrent;
    this.onSwitchToGodot = onSwitchToGodot;
    this.onDragStartModule = onDragStartModule;

    this.modules = [];
    this.searchQuery = '';
    this.activeRole = 'all';
    this.activeSource = 'all';
    this.currentEffectId = null;

    this._renderShell();
  }

  _renderShell() {
    this.container.innerHTML = `
      <div class="ml-header">
        <div class="ml-title-row">
          <div class="ml-title">
            <span>粒子 / 拆分模块库</span>
            <span id="mlCountBadge" class="status-pill ok">0</span>
          </div>
          <div class="ml-header-actions">
            <button id="mlDecomposeBtn" class="btn-secondary" title="将当前特效拆解为独立模块放入时间轴">🧩 拆解当前特效</button>
            <button id="mlToGodotBtn" class="btn-primary" title="编译当前组合并在 Godot 4.8 中预览">⚡ 转 Godot 4</button>
          </div>
        </div>
        <div class="ml-hint">点击卡片在当前时间添加，或拖拽卡片到下方时间轴任意时段 / 3D 场景任意位置</div>
        <div class="ml-filter-row">
          <input id="mlSearchInput" type="text" placeholder="搜索模块（法阵 / 火星 / 旋涡 / 冰 / 火）..." autocomplete="off" />
          <select id="mlSourceSelect" title="按原特效筛选">
            <option value="all">全部来源</option>
          </select>
        </div>
        <div id="mlRoleBar" class="ml-role-bar"></div>
      </div>
      <div id="mlGrid" class="ml-grid"></div>
    `;

    this.countBadge = this.container.querySelector('#mlCountBadge');
    this.decomposeBtn = this.container.querySelector('#mlDecomposeBtn');
    this.toGodotBtn = this.container.querySelector('#mlToGodotBtn');
    this.searchInput = this.container.querySelector('#mlSearchInput');
    this.sourceSelect = this.container.querySelector('#mlSourceSelect');
    this.roleBar = this.container.querySelector('#mlRoleBar');
    this.grid = this.container.querySelector('#mlGrid');

    this.searchInput.addEventListener('input', () => {
      this.searchQuery = this.searchInput.value.trim().toLowerCase();
      this._renderGrid();
    });

    this.sourceSelect.addEventListener('change', () => {
      this.activeSource = this.sourceSelect.value;
      this._renderRoleBar();
      this._renderGrid();
    });

    this.decomposeBtn.addEventListener('click', () => {
      this.onDecomposeCurrent?.();
    });

    this.toGodotBtn.addEventListener('click', () => {
      this.onSwitchToGodot?.();
    });
  }

  setModules(modules) {
    this.modules = Array.isArray(modules) ? modules : [];
    this._renderSourceSelect();
    this._renderRoleBar();
    this._renderGrid();
  }

  addRuntimeModules(newModules) {
    const existingIds = new Set(this.modules.map((m) => m.id));
    let changed = false;
    for (const m of newModules) {
      if (!existingIds.has(m.id)) {
        this.modules.unshift(m);
        existingIds.add(m.id);
        changed = true;
      }
    }
    if (changed) {
      this._renderSourceSelect();
      this._renderRoleBar();
      this._renderGrid();
    }
  }

  setCurrentEffect(effectId) {
    this.currentEffectId = effectId;
  }

  _renderSourceSelect() {
    const seen = new Map();
    for (const m of this.modules) {
      if (!seen.has(m.sourceEffectId)) {
        seen.set(m.sourceEffectId, {
          title: m.sourceTitleZh || m.sourceEffectId,
          count: 0,
        });
      }
      seen.get(m.sourceEffectId).count++;
    }
    const prev = this.activeSource;
    this.sourceSelect.innerHTML = `<option value="all">全部来源 (${seen.size})</option>`;
    for (const [eid, info] of seen.entries()) {
      const opt = document.createElement('option');
      opt.value = eid;
      opt.textContent = `${info.title} (${info.count})`;
      this.sourceSelect.appendChild(opt);
    }
    this.sourceSelect.value = seen.has(prev) ? prev : 'all';
    this.activeSource = this.sourceSelect.value;
  }

  _renderRoleBar() {
    const base = this.activeSource === 'all'
      ? this.modules
      : this.modules.filter((m) => m.sourceEffectId === this.activeSource);

    this.roleBar.innerHTML = '';
    for (const role of ROLES) {
      const cnt = role.id === 'all' ? base.length : base.filter((m) => m.role === role.id).length;
      if (role.id !== 'all' && cnt === 0) continue;
      const btn = document.createElement('button');
      btn.className = `cat-chip ${this.activeRole === role.id ? 'active' : ''}`;
      btn.textContent = `${role.zh} (${cnt})`;
      btn.onclick = () => {
        this.activeRole = role.id;
        this._renderRoleBar();
        this._renderGrid();
      };
      this.roleBar.appendChild(btn);
    }
  }

  _renderGrid() {
    const q = this.searchQuery;
    const filtered = this.modules.filter((m) => {
      if (this.activeSource !== 'all' && m.sourceEffectId !== this.activeSource) return false;
      if (this.activeRole !== 'all' && m.role !== this.activeRole) return false;
      if (!q) return true;
      const hay = `${m.titleZh} ${m.roleZh} ${m.role} ${m.sourceTitleZh} ${m.sourceEffectId} ${m.id} ${(m.elements || []).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });

    this.countBadge.textContent = `${filtered.length}/${this.modules.length}`;
    this.grid.innerHTML = '';

    if (filtered.length === 0) {
      this.grid.innerHTML = `<div class="ml-empty">暂无匹配的模块，请清空搜索或点击上方「🧩 拆解当前特效」实时拆分。</div>`;
      return;
    }

    const frag = document.createDocumentFragment();
    for (const mod of filtered) {
      const card = document.createElement('div');
      card.className = 'ml-card';
      card.draggable = true;
      card.dataset.moduleId = mod.id;

      const statStr = mod.instanceCount > 0
        ? `${mod.instanceCount} 实例`
        : `${mod.vertexCount || 0} 顶点`;
      const durStr = `${(mod.duration || (mod.durationTicks || 600) / 240).toFixed(1)}s`;
      const thumbHtml = mod.thumbUrl
        ? `<img src="${escapeHtml(mod.thumbUrl)}" alt="${escapeHtml(mod.titleZh)}" loading="lazy" draggable="false" />`
        : `<div class="ml-thumb-placeholder" aria-hidden="true"><span>✧</span></div>`;

      card.innerHTML = `
        <div class="ml-thumb">${thumbHtml}</div>
        <div class="ml-hover-detail">
          <strong class="ml-card-title">${escapeHtml(mod.titleZh)}</strong>
          <div class="ml-card-sub">
            <span class="ml-role-tag">${escapeHtml(mod.roleZh || '其他')}</span>
            <span class="mono">${durStr}</span>
          </div>
          <div class="ml-card-sub">
            <span>${escapeHtml(mod.sourceTitleZh || mod.sourceEffectId)}</span>
            <span class="mono">${statStr}</span>
          </div>
          <button class="ml-add-btn" aria-label="添加 ${escapeHtml(mod.titleZh)}">+ 添加</button>
          <span class="ml-add-hint">点击添加 / 拖拽到时间轴或场景</span>
        </div>
      `;

      // Click anywhere on card (or + button) -> add at current playhead
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        if (e.detail && e.target.closest('button')) e.target.closest('button').blur();
        this.onAddModule?.(mod);
      });

      // Drag card -> timeline (any track & any time) or 3D canvas (any XZ position)
      card.addEventListener('dragstart', (e) => {
        card.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData('application/x-vfx-module', mod.id);
        e.dataTransfer.setData('text/plain', mod.id);
        this.onDragStartModule?.(mod);
      });
      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
      });

      frag.appendChild(card);
    }
    this.grid.appendChild(frag);
  }
}
