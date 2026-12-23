import { resolveClipTimings, secToTicks, ticksToSec } from './timelineEvaluator.js';
import { PALETTE_PRESETS, normalizeOrbitBend, normalizePalette } from './palettePresets.js';
import { TRAIL_PRESETS } from './motionEvaluator.js';
import { ATOM_SLOT_MAP, classifyClipToAtomSlot, inspectMaterialContract } from './atomWorkshop.js';

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Selected Clip Inspector docked below the Visual Module Library in "仅 Three.js" compose mode.
 * Controls clip timing, 3D offset/rotation/scale, tint/opacity/emission, speed, loopMode, and renderOrder.
 */
export class ClipInspector {
  constructor(container, store, { getLoadedAsset = null, getLoadState = null } = {}) {
    this.container = container;
    this.store = store;
    this.getLoadedAsset = getLoadedAsset;
    this.getLoadState = getLoadState;
    this.store.subscribe(() => {
      // Keep the active slider mounted until the native gesture ends.
      if (!this.updatingControl) this.render();
    });
    this.render();
  }

  _buildContractHtml(clip) {
    const slotInfo = ATOM_SLOT_MAP[classifyClipToAtomSlot(clip)] || ATOM_SLOT_MAP.secondary;
    const loadedAsset = clip.kind === 'module' && this.getLoadedAsset ? this.getLoadedAsset(clip.moduleId) : null;
    const loadState = clip.kind === 'module' && this.getLoadState ? this.getLoadState(clip.moduleId) : null;
    const contractInfo = inspectMaterialContract(clip, loadedAsset, { loadState });
    return {
      title: contractInfo.notes.join('；'),
      html: `
        <span class="ci-slot-pill">${slotInfo.icon} ${escapeHtml(slotInfo.zh)}</span>
        <span class="ci-contract-pill ${contractInfo.safeBadge ? 'safe' : 'bespoke'}">${escapeHtml(contractInfo.contractZh || contractInfo.contract)}</span>
        <span class="ci-contract-note">${escapeHtml(contractInfo.notes[0] || '')}</span>
      `,
    };
  }

  // Updates only the contract bar in place so active sliders/focus are never destroyed by async loads (B4).
  refreshContract(moduleId = null) {
    const clip = this.store.getSelectedClip();
    if (!clip || clip.kind !== 'module') return;
    if (moduleId && clip.moduleId !== moduleId) return;
    const bar = this.container.querySelector('.ci-contract-bar');
    if (!bar) return;
    const { title, html } = this._buildContractHtml(clip);
    bar.title = title;
    bar.innerHTML = html;
  }

  setComposing(composing) {
    if (this.composing === composing) return;
    this.composing = composing;
    this.render();
  }

  previewTransform() {
    const clip = this.store.getSelectedClip();
    if (!clip) return;
    for (const [prefix, field] of [['O', 'offset'], ['R', 'rotation'], ['S', 'scale']]) {
      clip[field].forEach((value, i) => {
        const input = this.container.querySelector('#ci' + prefix + 'xyz'[i]);
        if (input) input.value = value.toFixed(2);
      });
    }
  }

  attachmentSlider(config) {
    return (key, label, min, max, step) => `
      <label class="motion-field">
        <span>${label}</span>
        <input type="range" data-attachment-slider="${key}" min="${min}" max="${max}" step="${step}" value="${config[key]}" />
        <input type="number" aria-label="${label}" min="${min}" max="${max}" step="${step}" value="${config[key]}" />
      </label>`;
  }

  bindAttachmentSliders(section, clip, patch) {
    for (const range of section.querySelectorAll('[data-attachment-slider]')) {
      const key = range.dataset.attachmentSlider;
      const number = range.nextElementSibling;
      let editing = false;
      range.oninput = () => {
        this.updatingControl = true;
        try {
          patch({ [key]: range.valueAsNumber }, !editing);
          number.value = clip[clip.kind][key];
          editing = true;
        } finally {
          this.updatingControl = false;
        }
      };
      range.onchange = () => { editing = false; };
      number.onchange = () => Number.isFinite(number.valueAsNumber)
        ? patch({ [key]: number.valueAsNumber }) : this.render();
    }
  }

  renderTrail(clip) {
    const section = this.container.querySelector('.ci-trail-controls');
    const t = clip.trail;
    const slider = this.attachmentSlider(t);
    section.innerHTML = `
      <div class="motion-heading">🌊 世界空间拖尾 · 材质预设</div>
      <div class="ci-trail-presets">
        ${Object.entries(TRAIL_PRESETS).map(([id, label]) => `
          <button class="btn-ghost" data-trail-preset="${id}" aria-pressed="${t.materialPreset === id}">
            <span></span>${label}
          </button>`).join('')}
      </div>
      ${slider('lifetimeSec', '寿命 (s)', 0.05, 3, 0.01)}
      ${slider('widthStart', '起始宽度 (m)', 0.02, 3, 0.01)}
      ${slider('widthEnd', '末端宽度 (m)', 0, 3, 0.01)}
      ${slider('minDist', '最小间距 (m)', 0.002, 0.2, 0.001)}
      <div class="ci-trail-selects">
        <label>采样率
          <select id="ciTrailHz">
            ${[30, 60, 120].map((hz) => `<option value="${hz}" ${t.sampleHz === hz ? 'selected' : ''}>${hz} Hz</option>`).join('')}
          </select>
        </label>
        <label>对齐方式
          <select id="ciTrailAlign">
            <option value="transport" ${t.alignMode === 'transport' ? 'selected' : ''}>平行移动 (transport)</option>
            <option value="camera" ${t.alignMode === 'camera' ? 'selected' : ''}>朝向相机 (camera)</option>
          </select>
        </label>
      </div>
      <span class="ci-trail-hint">跟随挂载点运动。停止发射后，拖尾会留在原处并逐渐消散。</span>
    `;
    const patch = (trail, undo = true) => this.store.updateClip(clip.id, { trail }, undo);
    for (const button of section.querySelectorAll('[data-trail-preset]')) {
      button.onclick = () => patch({ materialPreset: button.dataset.trailPreset });
    }
    section.querySelector('#ciTrailHz').onchange = (e) => patch({ sampleHz: Number(e.target.value) });
    section.querySelector('#ciTrailAlign').onchange = (e) => patch({ alignMode: e.target.value });
    this.bindAttachmentSliders(section, clip, patch);
  }

  renderEmitter(clip) {
    const section = this.container.querySelector('.ci-emitter-controls');
    const cfg = clip.emitter;
    const patch = (emitter, undo = true) => this.store.updateClip(clip.id, { emitter }, undo);
    const slider = this.attachmentSlider(cfg);
    const kinds = { glow: '柔光', spark: '拉伸火星', shard: '3D 碎晶', smoke: '卡通烟团' };
    const select = (key, label, values) => `
      <label>${label}
        <select data-emitter-field="${key}">
          ${Object.entries(values).map(([id, name]) =>
            `<option value="${id}" ${cfg[key] === id ? 'selected' : ''}>${name}</option>`).join('')}
        </select>
      </label>`;
    const number = (key, label, step, min, max, value = cfg[key]) => `
      <label>${label}
        <input type="number" data-emitter-field="${key}" step="${step}" value="${value}"
          ${min == null ? '' : `min="${min}"`} ${max == null ? '' : `max="${max}"`} />
      </label>`;
    section.innerHTML = `
      <div class="motion-heading">✨ 粒子形态</div>
      <div class="ci-particle-kinds">
        ${Object.entries(kinds).map(([id, label]) => `
          <button class="btn-ghost" data-render-kind="${id}" aria-pressed="${cfg.renderKind === id}">
            <span></span>${label}<small>${id}</small>
          </button>`).join('')}
      </div>
      <div class="ci-emitter-grid">
        ${select('space', '模拟空间', { world: 'World 世界空间', local: 'Local 局部空间' })}
        ${select('shape', '发射器形状', { point: '点', ring: '圆环', sphere: '球面', cone: '锥形' })}
      </div>
      <span class="ci-emitter-hint">${cfg.space === 'world'
        ? '粒子离开发射点后独立漂移，停止发射后逐渐消散。'
        : '粒子随挂载点一起移动和旋转，在局部空间内漂移。'}</span>
      ${cfg.shape === 'point' ? '' : slider('shapeRadius', '半径 (m)', 0, 5, 0.01)}
      ${slider('rate', '发射速率 (/s)', 0, 400, 1)}
      ${slider('lifetime', '寿命 (s)', 0.08, 4, 0.01)}
      <div class="ci-emitter-grid">
        ${number('burst', '初始爆发', 1, 0, 200)}
        ${number('maxParticles', '单实例粒子上限', 1, 16, 512)}
        ${number('speedMin', '最小速度 (m/s)', 0.05, 0, 20, cfg.speedRange[0])}
        ${number('speedMax', '最大速度 (m/s)', 0.05, 0, 20, cfg.speedRange[1])}
        ${number('gravityY', '重力 Y (m/s²)', 0.1, null, null, cfg.gravity[1])}
        ${number('seed', '随机种子', 1)}
      </div>
      ${slider('spreadDeg', '扩散角 (°)', 0, 180, 1)}
      ${slider('drag', '阻力', 0, 10, 0.05)}
      ${slider('curlAmp', 'Curl 卷曲强度', 0, 5, 0.05)}
      ${slider('curlFreq', 'Curl 空间频率', 0.1, 8, 0.1)}
      <div class="ci-emitter-grid">
        ${number('sizeStart', '起始尺寸 (m)', 0.01, 0, null, cfg.sizeCurve[0][1])}
        ${number('sizeEnd', '末端尺寸 (m)', 0.01, 0, null, cfg.sizeCurve.at(-1)[1])}
        <label>起始颜色<input type="color" data-emitter-field="colorStart" value="${cfg.colorStart}" /></label>
        <label>末端颜色<input type="color" data-emitter-field="colorEnd" value="${cfg.colorEnd}" /></label>
      </div>`;
    this.bindAttachmentSliders(section, clip, patch);
    for (const button of section.querySelectorAll('[data-render-kind]')) {
      button.onclick = () => patch({ renderKind: button.dataset.renderKind });
    }
    for (const input of section.querySelectorAll('[data-emitter-field]')) {
      const key = input.dataset.emitterField;
      input.onchange = () => {
        if (input.type !== 'number') return patch({ [key]: input.value });
        const v = input.valueAsNumber;
        if (!Number.isFinite(v)) return this.render();
        const { gravity, speedRange, sizeCurve } = clip.emitter;
        if (key === 'gravityY') return patch({ gravity: [gravity[0], v, gravity[2]] });
        if (key === 'speedMin') return patch({ speedRange: [v, speedRange[1]] });
        if (key === 'speedMax') return patch({ speedRange: [speedRange[0], v] });
        if (key === 'sizeStart' || key === 'sizeEnd') {
          const end = key === 'sizeStart' ? 0 : 1;
          return patch({ sizeCurve: sizeCurve.map(([t, size]) => [t, t === end ? v : size]) });
        }
        patch({ [key]: v });
      };
    }
  }

  renderMotion(clip) {
    const clips = this.store.state.clips;
    const byId = new Map(clips.map((c) => [c.id, c]));
    const parents = clips.filter((candidate) => {
      if (candidate.runtimeSource?.live) return false;
      for (let p = candidate; p; p = byId.get(p.parentId)) if (p === clip) return false;
      return true;
    });
    const m = clip.motion;
    const modes = { static: '静止', orbit: '🌀 环绕公转', spiral: '🌪 螺旋上升', linear: '➡ 直线飞行' };
    const expanded = m.mode !== 'static' || m.cloneCount > 1;
    const number = (key, label, min, max, step) => `
      <label class="motion-field">
        <span>${label}</span>
        <input type="range" data-slider="${key}" min="${min}" max="${max}" step="${step}" value="${m[key]}" />
        <input type="number" aria-label="${label}" data-motion="${key}" min="${min}" max="${max}" step="${step}" value="${m[key]}" />
      </label>`;
    const vector = (key, label, axes, step) => `
      <div class="motion-vector">
        <span>${label}</span>
        ${m[key].map((v, i) => `
          <label>${axes[i]}<input type="number" aria-label="${label} ${axes[i]}" data-motion="${key}"
            data-index="${i}" value="${v}" step="${step}" /></label>`).join('')}
      </div>`;
    const section = this.container.querySelector('.ci-motion');
    section.innerHTML = `
      <div class="motion-heading">挂载与视觉运动 (零脚本)</div>
      <div class="motion-parent">
        <label>挂载到父节点
          <select id="ciParent">
            <option value="">无（世界原点）</option>
            ${parents.map((p) => `<option value="${escapeHtml(p.id)}" ${clip.parentId === p.id ? 'selected' : ''}>${p.kind === 'pivot' ? '🎯 ' : ''}${escapeHtml(p.titleZh)} · ${escapeHtml(p.id)}</option>`).join('')}
          </select>
        </label>
        ${clip.kind !== 'module' ? '' : `<label title="挂载公转时消除原特效自身位移">
          <input type="checkbox" id="ciLockOrigin" ${clip.lockOrigin ? 'checked' : ''} />锁定局部原点</label>`}
      </div>
      <div class="motion-modes">
        ${Object.entries(modes).map(([mode, name]) => `
          <button class="btn-ghost" data-mode="${mode}" aria-pressed="${m.mode === mode}">${name}</button>`).join('')}
      </div>
      ${number('cloneCount', '副本数量', 1, 12, 1)}
      ${expanded ? `
        ${number('radius', '环绕半径 (m)', 0, 10, 0.05)}
        ${number('orbitSpeed', '公转转速 (°/s)', -720, 720, 5)}
        ${number('startAngle', '起始角 (°)', 0, 360, 1)}
        ${vector('tilt', '轨道倾角 (°)', 'XZ', 5)}
        ${vector('selfSpin', '自转速度 (°/s)', 'XYZ', 5)}
        ${number('bobAmp', '起伏振幅 (m)', 0, 3, 0.05)}
        ${number('bobFreq', '起伏频率 (Hz)', 0, 5, 0.05)}
        ${m.mode === 'spiral' ? number('riseSpeed', '上升速度 (m/s)', -5, 5, 0.05) : ''}
        ${m.mode === 'linear' ? vector('linearVel', '速度 (m/s)', 'XYZ', 0.1) : ''}
        <label class="motion-facing"><input type="checkbox" id="ciFaceTangent" ${m.faceTangent ? 'checked' : ''} />朝向切线</label>
      ` : ''}
      ${clip.kind === 'module' ? `
        <div class="ci-subbox ci-bend-box">
          <div class="ci-subbox-head">
            <label title="沿最近公转枢纽的圆弧折弯立体网格（如火球/冰矛），保留立体体积与描边">
              <input type="checkbox" id="ciBendEnabled" ${normalizeOrbitBend(clip.orbitBend).enabled ? 'checked' : ''} />
              <span>🌀 沿轨道弯曲 (Orbit Bend)</span>
            </label>
            <select id="ciBendAxis" title="沿模型纵轴折弯">
              <option value="x" ${normalizeOrbitBend(clip.orbitBend).axis === 'x' ? 'selected' : ''}>X 纵轴 (火球/投射物)</option>
              <option value="z" ${normalizeOrbitBend(clip.orbitBend).axis === 'z' ? 'selected' : ''}>Z 纵轴</option>
            </select>
          </div>
          ${normalizeOrbitBend(clip.orbitBend).enabled ? `
            <label class="motion-field">
              <span>弯曲强度</span>
              <input type="range" id="ciBendStrSlider" min="0" max="1" step="0.05" value="${normalizeOrbitBend(clip.orbitBend).strength}" />
              <input type="number" id="ciBendStrNum" min="0" max="1" step="0.05" value="${normalizeOrbitBend(clip.orbitBend).strength}" />
            </label>
          ` : ''}
        </div>
      ` : ''}
    `;
    const patch = (motion, undo = true) => this.store.updateClip(clip.id, { motion }, undo);
    section.querySelector('#ciParent').onchange = (event) =>
      this.tryEdit(() => this.store.setParent(clip.id, event.target.value || null));
    const lock = section.querySelector('#ciLockOrigin');
    if (lock) lock.onchange = () => this.store.updateClip(clip.id, { lockOrigin: lock.checked });
    const face = section.querySelector('#ciFaceTangent');
    if (face) face.onchange = () => patch({ faceTangent: face.checked });
    const bendEn = section.querySelector('#ciBendEnabled');
    if (bendEn) {
      const bendAxis = section.querySelector('#ciBendAxis');
      const curBend = normalizeOrbitBend(clip.orbitBend);
      bendEn.onchange = () => this.store.updateClip(clip.id, { orbitBend: { ...curBend, enabled: bendEn.checked } });
      bendAxis.onchange = () => this.store.updateClip(clip.id, { orbitBend: { ...curBend, axis: bendAxis.value } });
      const bSlider = section.querySelector('#ciBendStrSlider');
      const bNum = section.querySelector('#ciBendStrNum');
      if (bSlider && bNum) {
        let editing = false;
        bSlider.oninput = () => {
          this.updatingControl = true;
          try {
            this.store.updateClip(clip.id, { orbitBend: { ...normalizeOrbitBend(clip.orbitBend), strength: bSlider.valueAsNumber } }, !editing);
            bNum.value = bSlider.valueAsNumber.toFixed(2);
            editing = true;
          } finally {
            this.updatingControl = false;
          }
        };
        bSlider.onchange = () => { editing = false; };
        bNum.onchange = () => {
          const v = Math.max(0, Math.min(1, parseFloat(bNum.value) || 0));
          this.store.updateClip(clip.id, { orbitBend: { ...normalizeOrbitBend(clip.orbitBend), strength: v } });
        };
      }
    }
    for (const button of section.querySelectorAll('[data-mode]')) {
      button.onclick = () => {
        const mode = button.dataset.mode;
        const defaults = {};
        if (mode === 'orbit' || mode === 'spiral') {
          if (!m.radius && !m.orbitSpeed) Object.assign(defaults, { radius: 1.8, orbitSpeed: 180 });
          if (mode === 'spiral' && !m.riseSpeed) defaults.riseSpeed = 0.5;
        }
        if (mode === 'linear' && !m.linearVel.some(Boolean)) defaults.linearVel = [1, 0, 0];
        if (mode !== m.mode) patch({ ...defaults, mode });
      };
    }
    for (const input of section.querySelectorAll('[data-motion]')) {
      const { motion: key, index } = input.dataset;
      input.onchange = () => this.tryEdit(() => {
        const value = input.valueAsNumber;
        if (!Number.isFinite(value)) return this.render();
        patch({ [key]: index === undefined ? value : clip.motion[key].map((v, i) => i === Number(index) ? value : v) });
      });
    }
    for (const slider of section.querySelectorAll('[data-slider]')) {
      const key = slider.dataset.slider;
      const output = slider.nextElementSibling;
      let editing = false;
      slider.oninput = () => this.tryEdit(() => {
        this.updatingControl = true;
        try {
          patch({ [key]: slider.valueAsNumber }, !editing);
          output.value = clip.motion[key];
          editing = true;
        } finally {
          this.updatingControl = false;
        }
      });
      slider.onchange = () => {
        editing = false;
        if (key === 'cloneCount' && m.mode === 'static') this.render();
      };
    }
  }

  tryEdit(edit) {
    try { edit(); } catch (error) {
      this.render();
      this.container.querySelector('.ci-error').textContent = error.message;
      this.container.scrollTop = 0;
    }
  }

  render() {
    if (this.composing === false) {
      this.container.innerHTML = '<div class="ci-empty">点击或拖入上方模块即可开始组装。进入「自由组装」后，选中片段可设置挂载、运动与外观。</div>';
      return;
    }
    const clip = this.store.getSelectedClip();
    if (clip?.id !== this.lastId) this.container.scrollTop = 0;
    this.lastId = clip?.id;
    this.container.classList.toggle('ci-pivot', clip?.kind === 'pivot');
    this.container.classList.toggle('ci-trail', clip?.kind === 'trail');
    this.container.classList.toggle('ci-emitter', clip?.kind === 'emitter');
    if (!clip) {
      this.container.innerHTML = `
        <div class="ci-empty">
          选中下方时间轴中的任意模块片段，即可调节时段、3D 位置/旋转/缩放、染色与发光强度。
        </div>
      `;
      return;
    }

    let resolvedRange = null;
    try {
      resolvedRange = resolveClipTimings(this.store.state.clips).get(clip.id) || null;
    } catch {
      resolvedRange = null;
    }
    const effStart = resolvedRange ? resolvedRange.startTick : clip.startTick;
    const effEnd = resolvedRange ? resolvedRange.endTick : clip.endTick;
    const startSec = ticksToSec(effStart).toFixed(2);
    const endSec = ticksToSec(effEnd).toFixed(2);
    const [ox, oy, oz] = clip.offset || [0, 0, 0];
    const [rx, ry, rz] = clip.rotation || [0, 0, 0];
    const [sx, sy, sz] = clip.scale || [1, 1, 1];
    const contractUi = this._buildContractHtml(clip);

    this.container.innerHTML = `
      <div class="ci-head">
        <div class="ci-title">
          <span class="ci-dot"></span>
          <b title="${escapeHtml(clip.titleZh)}">${escapeHtml(clip.titleZh)}</b>
          <span class="badge">${escapeHtml(clip.roleZh || '模块')}</span>
        </div>
        <div class="ci-actions">
          <button id="ciToggleBtn" class="btn-ghost">${clip.enabled === false ? '已禁用' : '启用中'}</button>
          <button id="ciDupBtn" class="btn-ghost" title="复制片段">复制</button>
          <button id="ciDelBtn" class="btn-ghost ci-del" title="删除片段">删除</button>
        </div>
      </div>
      <div class="ci-contract-bar" title="${escapeHtml(contractUi.title)}">${contractUi.html}</div>

      <div class="ci-error" role="alert"></div>
      ${clip.kind === 'trail' ? '<section class="ci-trail-controls"></section>' : ''}
      ${clip.kind === 'emitter' ? '<section class="ci-emitter-controls"></section>' : ''}
      <section class="ci-motion"></section>
      <section class="ci-phase"></section>
      <section class="ci-palette"></section>
      <div class="ci-grid">
        <label>
          <span>开始 (s)</span>
          <input id="ciStart" type="number" min="0" max="20" step="0.05" value="${startSec}" />
        </label>
        <label>
          <span>${clip.kind === 'trail' || clip.kind === 'emitter' ? '停止发射' : '结束'} (s)</span>
          <input id="ciEnd" type="number" min="0.05" max="25" step="0.05" value="${endSec}" />
        </label>
        <label>
          <span>倍速</span>
          <input id="ciSpeed" type="number" min="0.1" max="4" step="0.1" value="${(clip.speed ?? 1).toFixed(2)}" />
        </label>
        <label>
          <span>播放模式</span>
          <select id="ciLoop">
            <option value="once" ${clip.loopMode === 'once' ? 'selected' : ''}>单次 once</option>
            <option value="loop" ${clip.loopMode === 'loop' ? 'selected' : ''}>循环 loop</option>
            <option value="hold" ${clip.loopMode === 'hold' ? 'selected' : ''}>定格 hold</option>
          </select>
        </label>

        <label class="ci-vec">
          <span>位置偏移 XYZ</span>
          <div class="ci-xyz">
            <input id="ciOx" type="number" step="0.1" value="${Number(ox).toFixed(2)}" />
            <input id="ciOy" type="number" step="0.1" value="${Number(oy).toFixed(2)}" />
            <input id="ciOz" type="number" step="0.1" value="${Number(oz).toFixed(2)}" />
          </div>
        </label>
        <label class="ci-vec">
          <span>旋转 XYZ (°) · YXZ 顺序</span>
          <div class="ci-xyz">
            <input id="ciRx" type="number" step="5" value="${Number(rx).toFixed(2)}" />
            <input id="ciRy" type="number" step="5" value="${Number(ry).toFixed(2)}" />
            <input id="ciRz" type="number" step="5" value="${Number(rz).toFixed(2)}" />
          </div>
        </label>
        <label class="ci-vec">
          <span>缩放 XYZ</span>
          <div class="ci-xyz">
            <input id="ciSx" type="number" step="0.1" min="0.05" max="10" value="${Number(sx).toFixed(2)}" />
            <input id="ciSy" type="number" step="0.1" min="0.05" max="10" value="${Number(sy).toFixed(2)}" />
            <input id="ciSz" type="number" step="0.1" min="0.05" max="10" value="${Number(sz).toFixed(2)}" />
          </div>
        </label>

        <label>
          <span>染色 Tint</span>
          <div class="ci-color-row">
            <input id="ciTint" type="color" value="${escapeHtml(clip.tint || '#ffffff')}" />
            <button id="ciResetTint" class="btn-ghost" title="重置原色">原色</button>
          </div>
        </label>
        <label>
          <span>不透明度 (${Math.round((clip.opacity ?? 1) * 100)}%)</span>
          <input id="ciOpacity" type="range" min="0" max="1" step="0.05" value="${clip.opacity ?? 1}" />
        </label>
        <label>
          <span>发光倍率 (${(clip.emission ?? 1).toFixed(2)}×)</span>
          <input id="ciEmission" type="range" min="0.1" max="4" step="0.05" value="${clip.emission ?? 1}" />
        </label>
        <label>
          <span>排序优先级</span>
          <input id="ciOrder" type="number" min="-64" max="64" step="1" value="${clip.renderOrder || 0}" />
        </label>
      </div>
    `;

    const patch = (obj, pushUndo = true) => this.store.updateClip(clip.id, obj, pushUndo);

    this.container.querySelector('#ciToggleBtn').onclick = () => patch({ enabled: clip.enabled === false });
    this.container.querySelector('#ciDupBtn').onclick = () => this.tryEdit(() => this.store.duplicateClip(clip.id));
    this.container.querySelector('#ciDelBtn').onclick = () => this.store.removeClip(clip.id);

    this.container.querySelector('#ciStart').onchange = (e) => {
      const s = secToTicks(parseFloat(e.target.value) || 0);
      const dur = Math.max(24, effEnd - effStart);
      if (clip.phaseRef) {
        const delta = s - effStart;
        patch({
          startTick: s,
          endTick: s + dur,
          phaseRef: { ...clip.phaseRef, offsetTicks: (clip.phaseRef.offsetTicks || 0) + delta },
        });
      } else {
        patch({ startTick: s, endTick: Math.max(s + 24, s + dur) });
      }
    };
    this.container.querySelector('#ciEnd').onchange = (e) => {
      const end = secToTicks(parseFloat(e.target.value) || 0.2);
      const nextLen = Math.max(24, end - effStart);
      const p = { endTick: clip.startTick + nextLen };
      if ((clip.loopMode || 'once') === 'once' && clip.kind === 'module') {
        const srcDur = clip.sourceDurationTicks || clip.outTick || 600;
        const speed = Math.max(0.05, Number(clip.speed) || 1.0);
        const clampedLen = Math.min(nextLen, Math.max(24, Math.floor((srcDur - (clip.inTick || 0)) / speed)));
        p.endTick = clip.startTick + clampedLen;
        p.outTick = Math.max((clip.inTick || 0) + 12, Math.min(srcDur, Math.round((clip.inTick || 0) + clampedLen * speed)));
      }
      patch(p);
    };
    this.container.querySelector('#ciSpeed').onchange = (e) => {
      patch({ speed: Math.max(0.05, parseFloat(e.target.value) || 1.0) });
    };
    this.container.querySelector('#ciLoop').onchange = (e) => {
      patch({ loopMode: e.target.value });
    };

    if (clip.runtimeSource?.live) {
      // Screen-space effects cannot be transformed like mesh layers.
      const grid = this.container.querySelector('.ci-grid');
      grid.querySelectorAll('label:nth-child(n+5)').forEach((field) => field.remove());
      const hint = document.createElement('div');
      hint.className = 'ci-empty';
      hint.textContent = '实时片段仅供 Three.js 预览。编译到 Godot 前请静音此轨道或禁用片段。';
      this.container.appendChild(hint);
      return;
    }

    if (clip.kind === 'trail') this.renderTrail(clip);
    if (clip.kind === 'emitter') this.renderEmitter(clip);
    this.renderMotion(clip);
    this.renderPhaseLink(clip);
    if (clip.kind !== 'pivot') this.renderPalette(clip);
    const bindVec = (ids, field) => {
      ids.forEach((id, index) => {
        this.container.querySelector(id).onchange = ({ target }) => {
          const next = [...clip[field]];
          if (Number.isFinite(target.valueAsNumber)) next[index] = target.valueAsNumber;
          patch({ [field]: next });
        };
      });
    };
    bindVec(['#ciOx', '#ciOy', '#ciOz'], 'offset');
    bindVec(['#ciRx', '#ciRy', '#ciRz'], 'rotation');
    bindVec(['#ciSx', '#ciSy', '#ciSz'], 'scale');

    if (clip.kind === 'pivot') return;
    const bindAppearance = (selector, key, caption) => {
      const input = this.container.querySelector(selector);
      let editing = false;
      input.addEventListener('input', () => {
        const value = input.type === 'color' ? input.value : input.valueAsNumber;
        this.updatingControl = true;
        try {
          patch({ [key]: value }, !editing);
          editing = true;
          if (caption) input.previousElementSibling.textContent = caption(value);
        } finally {
          this.updatingControl = false;
        }
      });
      input.addEventListener('change', () => { editing = false; });
    };
    bindAppearance('#ciTint', 'tint');
    bindAppearance('#ciOpacity', 'opacity', (v) => `不透明度 (${Math.round(v * 100)}%)`);
    bindAppearance('#ciEmission', 'emission', (v) => `发光倍率 (${v.toFixed(2)}×)`);
    this.container.querySelector('#ciResetTint').onclick = () => patch({ tint: '#ffffff' });
    this.container.querySelector('#ciOrder').onchange = (e) => {
      patch({ renderOrder: parseInt(e.target.value, 10) || 0 });
    };
  }

  renderPhaseLink(clip) {
    const section = this.container.querySelector('.ci-phase');
    if (!section) return;
    const others = this.store.state.clips.filter((c) => c.id !== clip.id);
    const ref = clip.phaseRef || null;
    const offsetSec = ref ? ticksToSec(ref.offsetTicks || 0).toFixed(2) : '0.00';
    section.innerHTML = `
      <div class="ci-subbox ci-phase-box">
        <div class="ci-subbox-head">
          <span>⛓ 阶段触发链接</span>
          <select id="ciPhaseTarget">
            <option value="">独立绝对时间</option>
            ${others.map((c) => `<option value="${escapeHtml(c.id)}" ${ref?.clipId === c.id ? 'selected' : ''}>${escapeHtml(c.titleZh)} (${escapeHtml(c.id)})</option>`).join('')}
          </select>
        </div>
        ${ref ? `
          <div class="ci-phase-row">
            <select id="ciPhaseMarker">
              <option value="end" ${ref.marker === 'end' ? 'selected' : ''}>目标结束时 (end)</option>
              <option value="start" ${ref.marker === 'start' ? 'selected' : ''}>目标开始时 (start)</option>
            </select>
            <label>偏移(s) <input id="ciPhaseOffset" type="number" step="0.05" min="-5" max="10" value="${offsetSec}" /></label>
          </div>
        ` : ''}
      </div>
    `;
    const targetSel = section.querySelector('#ciPhaseTarget');
    targetSel.onchange = () => this.tryEdit(() => {
      const cid = targetSel.value;
      if (!cid) {
        // Freeze resolved bounds onto raw startTick/endTick when unlinking so clip stays in place
        let range = null;
        try { range = resolveClipTimings(this.store.state.clips).get(clip.id); } catch {}
        const freeze = range ? { startTick: range.startTick, endTick: range.endTick } : {};
        return this.store.updateClip(clip.id, { ...freeze, phaseRef: null });
      }
      this.store.updateClip(clip.id, { phaseRef: { clipId: cid, marker: ref?.marker || 'end', offsetTicks: ref?.offsetTicks || 0 } });
    });
    const markerSel = section.querySelector('#ciPhaseMarker');
    const offsetInp = section.querySelector('#ciPhaseOffset');
    if (markerSel && offsetInp) {
      markerSel.onchange = () => this.tryEdit(() =>
        this.store.updateClip(clip.id, { phaseRef: { ...clip.phaseRef, marker: markerSel.value } }));
      offsetInp.onchange = () => this.tryEdit(() =>
        this.store.updateClip(clip.id, { phaseRef: { ...clip.phaseRef, offsetTicks: Math.round((parseFloat(offsetInp.value) || 0) * 240) } }));
    }
  }

  renderPalette(clip) {
    const section = this.container.querySelector('.ci-palette');
    if (!section) return;
    const pal = normalizePalette(clip.palette);
    section.innerHTML = `
      <div class="ci-subbox ci-pal-box">
        <div class="ci-subbox-head">
          <label><input type="checkbox" id="ciPalEnabled" ${pal.enabled ? 'checked' : ''} /><span>🎨 三色 HDR 调色板 (跨元素换色)</span></label>
        </div>
        <div class="ci-pal-presets">
          ${PALETTE_PRESETS.map((p) => `
            <button class="btn-ghost ci-pal-chip" data-pal-preset="${p.id}" title="${escapeHtml(p.zh)}">
              <span class="ci-pal-swatch" style="background:linear-gradient(90deg,${p.edge},${p.mid},${p.core})"></span>
              <span>${escapeHtml(p.zh)}</span>
            </button>`).join('')}
        </div>
        ${pal.enabled ? `
          <div class="ci-pal-colors">
            <label>边缘 Edge <input type="color" id="ciPalEdge" value="${escapeHtml(pal.edge)}" /></label>
            <label>主体 Mid <input type="color" id="ciPalMid" value="${escapeHtml(pal.mid)}" /></label>
            <label>核心 Core <input type="color" id="ciPalCore" value="${escapeHtml(pal.core)}" /></label>
          </div>
          <label class="motion-field">
            <span>强度</span>
            <input type="range" id="ciPalStrength" min="0" max="1" step="0.05" value="${pal.strength}" />
            <span class="mono">${Math.round(pal.strength * 100)}%</span>
          </label>
          <label class="motion-field">
            <span>曝光映射</span>
            <input type="range" id="ciPalExposure" min="0.2" max="3" step="0.1" value="${pal.exposure}" />
            <span class="mono">${pal.exposure.toFixed(1)}</span>
          </label>
        ` : ''}
      </div>
    `;
    const updatePal = (patchPal, undo = true) =>
      this.store.updateClip(clip.id, { palette: { ...normalizePalette(clip.palette), ...patchPal } }, undo);

    section.querySelector('#ciPalEnabled').onchange = (e) => updatePal({ enabled: e.target.checked });
    for (const btn of section.querySelectorAll('[data-pal-preset]')) {
      btn.onclick = () => {
        const preset = PALETTE_PRESETS.find((p) => p.id === btn.dataset.palPreset);
        if (!preset) return;
        updatePal({
          enabled: preset.enabled,
          edge: preset.edge,
          mid: preset.mid,
          core: preset.core,
          strength: preset.strength,
          exposure: preset.exposure,
        });
      };
    }
    if (!pal.enabled) return;
    const bindPalInput = (id, key, fmt) => {
      const el = section.querySelector(id);
      if (!el) return;
      let editing = false;
      el.oninput = () => {
        this.updatingControl = true;
        try {
          const val = el.type === 'color' ? el.value : el.valueAsNumber;
          updatePal({ [key]: val }, !editing);
          if (fmt && el.nextElementSibling) el.nextElementSibling.textContent = fmt(val);
          editing = true;
        } finally {
          this.updatingControl = false;
        }
      };
      el.onchange = () => { editing = false; };
    };
    bindPalInput('#ciPalEdge', 'edge');
    bindPalInput('#ciPalMid', 'mid');
    bindPalInput('#ciPalCore', 'core');
    bindPalInput('#ciPalStrength', 'strength', (v) => `${Math.round(v * 100)}%`);
    bindPalInput('#ciPalExposure', 'exposure', (v) => v.toFixed(1));
  }
}
