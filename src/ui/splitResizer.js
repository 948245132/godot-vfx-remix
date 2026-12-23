const STORAGE_KEY = '00gd_layout_sizes_v1';

export function initSplitResizers() {
  const root = document.documentElement;
  const app = document.getElementById('app');
  const split = document.getElementById('viewportSplit');
  const files = document.querySelector('.files-split');
  const panels = [
    // handle, variable, min, max, default, direction (leading or trailing pane)
    ['sidebar', '--sidebar-w', 180, 420, () => Math.min(235, innerWidth * 0.16), 1],
    ['right', '--right-w', 320, 760, () => Math.min(480, innerWidth * 0.32), -1],
    ['viewport', '--split-ratio', 20, 80, () => 50, 1],
    ['timeline', '--timeline-h', 140, 520, () => Math.min(260, innerHeight * 0.32), -1],
    ['inspector', '--inspector-h', 140, 460, () => Math.min(365, innerHeight * 0.42), -1],
    ['filetree', '--filetree-w', 120, 360, () => files.clientWidth * 0.36, 1],
  ];
  const sizes = {};
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    for (const [, key, min, max] of panels) {
      if (Number.isFinite(saved?.[key])) sizes[key] = Math.min(max, Math.max(min, saved[key]));
    }
  } catch {}

  const handles = panels.map(([name, key, min, max, initial, sign]) => {
    const el = document.getElementById(name + 'Resizer');
    const row = el.classList.contains('horizontal');
    const ratio = name === 'viewport';
    const axis = row ? 'clientY' : 'clientX';
    el.tabIndex = 0;
    el.setAttribute('aria-orientation', row ? 'horizontal' : 'vertical');
    el.setAttribute('aria-valuemin', min);
    const handle = { el, key, min, max, initial, ratio };
    let drag;
    function set(value) {
      sizes[key] = Math.max(min, Math.min(handle.limit, Math.round(value)));
      layout();
    }
    function persist() {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(sizes)); } catch {}
    }
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || drag) return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, start: e[axis], size: handle.value };
      el.classList.add('dragging');
      app.style.cursor = row ? 'row-resize' : 'col-resize';
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== drag?.id) return;
      const delta = sign * (e[axis] - drag.start);
      set(drag.size + (ratio ? delta * 100 / split.clientWidth : delta));
    });
    const end = (e) => {
      if (e.pointerId !== drag?.id) return;
      drag = null;
      el.classList.remove('dragging');
      app.style.cursor = '';
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      persist();
    };
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(event, end);
    el.addEventListener('keydown', (e) => {
      const keys = row ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
      if (!keys.includes(e.key)) return;
      e.preventDefault();
      set(handle.value + sign * (e.key === keys[1] ? 1 : -1) * (ratio ? 2 : 10));
      persist();
    });
    el.ondblclick = () => { delete sizes[key]; layout(); persist(); };
    return handle;
  });

  function layout() {
    // Keep the previous preferences when a smaller window temporarily constrains a pane.
    const width = app.clientWidth - 10 - 320;
    for (const h of handles) {
      const { el, key, min, max, initial, ratio } = h;
      const available = {
        '--sidebar-w': width - (handles[1].value ?? 320),
        '--right-w': width - handles[0].value,
        '--timeline-h': innerHeight - 300,
        '--inspector-h': innerHeight - 270,
        '--filetree-w': handles[1].value - 155,
      }[key];
      h.limit = Math.max(min, Math.min(max, available ?? max));
      h.value = Math.round(Math.max(min, Math.min(h.limit, sizes[key] ?? initial())));
      root.style.setProperty(key, h.value + (ratio ? '%' : 'px'));
      el.setAttribute('aria-valuemax', h.limit);
      el.setAttribute('aria-valuenow', h.value);
    }
  }
  layout();
  window.addEventListener('resize', layout);
  new ResizeObserver(layout).observe(files);
}
