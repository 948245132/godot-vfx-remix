import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { evaluateLocalMotionTransform, orbitFrame } from './motionEvaluator.js';
import { resolveClipTimings, ticksToSec } from './timelineEvaluator.js';

const shortcuts = { w: 'translate', e: 'rotate', r: 'scale' };
const up = new THREE.Vector3(0, 1, 0);
const radians = THREE.MathUtils.degToRad;

function fixedFrame() {
  const frame = new THREE.Group();
  frame.matrixAutoUpdate = false;
  return frame;
}

// All overlay geometry is allocated once and lives outside the composition.
class MotionGuides {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'Editor motion guides';
    scene.add(this.group);
    const cyan = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.05, 1.5, 2), transparent: true, opacity: 0.88,
      depthTest: false, depthWrite: false, toneMapped: false,
    });
    this.center = fixedFrame();
    this.pivot = new THREE.Mesh(new THREE.OctahedronGeometry(0.15), cyan.clone());
    this.pivot.material.wireframe = true;
    this.axes = new THREE.AxesHelper(0.42);
    this.center.add(this.pivot, this.axes, new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.26), cyan));
    this.plane = fixedFrame();
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.004, 6, 128).rotateX(Math.PI / 2), cyan);
    this.plane.add(this.ring);
    const cone = new THREE.ConeGeometry(0.048, 0.16, 12);
    this.arrows = [new THREE.Mesh(cone, cyan), new THREE.Mesh(cone, cyan)];
    this.plane.add(...this.arrows);
    const dot = new THREE.SphereGeometry(0.055, 12, 8);
    this.dots = Array.from({ length: 12 }, () => new THREE.Mesh(dot, cyan));
    this.trailOrigin = new THREE.Mesh(dot, cyan.clone());
    this.trailOrigin.material.color.set('#6fffc5');
    this.group.add(this.trailOrigin);
    this.link = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineDashedMaterial({ color: 0x93e8ff, dashSize: 0.09, gapSize: 0.05,
        depthTest: false, depthWrite: false, transparent: true }),
    );
    this.link.frustumCulled = false;
    this.group.add(this.center, this.plane, this.link, ...this.dots);
    this.group.traverse((child) => { child.renderOrder = 1000; });
  }

  update(clip, anchor, playback, tick) {
    // Edit the attachment origin. The emitted ribbon stays in world space.
    this.trailOrigin.visible = (clip.kind === 'trail' || clip.kind === 'emitter') && anchor.visible;
    if (this.trailOrigin.visible) this.trailOrigin.position.setFromMatrixPosition(anchor.matrixWorld);
    // When a payload is selected, keep its nearest orbital ancestor visible.
    this.link.visible = !!clip.parentId;
    if (this.link.visible) {
      const positions = this.link.geometry.attributes.position;
      for (const [i, node] of [anchor.parent, anchor].entries()) {
        const pos = new THREE.Vector3().setFromMatrixPosition(node.matrixWorld);
        positions.setXYZ(i, pos.x, pos.y, pos.z);
      }
      positions.needsUpdate = true;
      this.link.computeLineDistances();
    }
    while (clip.parentId && clip.kind !== 'pivot' && clip.motion.mode === 'static' && clip.motion.cloneCount === 1) {
      const parent = playback.plan.find((i) => i.clip.id === clip.parentId);
      if (!parent) break;
      clip = parent.clip;
      anchor = anchor.parent;
    }
    const parentWorld = anchor.parent.matrixWorld;
    let resolvedStart = clip.startTick;
    try {
      const uniqueClips = [...new Set(playback.plan.map((item) => item.clip))];
      resolvedStart = resolveClipTimings(uniqueClips).get(clip.id)?.startTick ?? clip.startTick;
    } catch {}
    const t = ticksToSec(tick - resolvedStart);
    const { frame, radius, omega, m } = orbitFrame(clip, t);
    this.center.visible = clip.kind === 'pivot' || radius > 0;
    this.pivot.visible = this.axes.visible = clip.kind === 'pivot';
    this.center.matrix.makeRotationFromEuler(new THREE.Euler(...clip.rotation.map(radians), 'YXZ'))
      .setPosition(...clip.offset).premultiply(parentWorld);
    this.plane.visible = radius > 1e-4;
    this.plane.matrix.multiplyMatrices(parentWorld, frame);
    this.ring.scale.setScalar(radius);
    this.arrows.forEach((arrow, i) => {
      arrow.visible = omega !== 0;
      const side = i ? -1 : 1;
      arrow.position.set(side * radius, 0, 0);
      arrow.quaternion.setFromUnitVectors(up, new THREE.Vector3(0, 0, -side * Math.sign(omega)));
    });
    this.dots.forEach((dot, i) => {
      dot.visible = this.plane.visible && i < m.cloneCount;
      if (dot.visible) dot.position.setFromMatrixPosition(evaluateLocalMotionTransform(clip, i, t)).applyMatrix4(parentWorld);
    });
  }
}

export class ViewportGizmos {
  constructor({ scene, camera, controls, canvasHost, canvas, playback, store, onAddPivot, onAddTrail, onAddEmitter, onPreview }) {
    this.store = store;
    this.playback = playback;
    this.onPreview = onPreview;
    this.frame = fixedFrame();
    this.proxy = new THREE.Object3D();
    this.proxy.rotation.order = 'YXZ';
    this.frame.add(this.proxy);
    scene.add(this.frame);
    this.guides = new MotionGuides(scene);
    const transformControls = new TransformControls(camera, canvas);
    this.transform = transformControls;
    transformControls.setSize(0.8);
    scene.add(transformControls.getHelper());
    this.showAxes = this.showGuides = true;
    this.tick = 0;

    this.toolbar = document.createElement('div');
    this.toolbar.className = 'gizmo-bar';
    this.toolbar.setAttribute('role', 'toolbar');
    this.toolbar.setAttribute('aria-label', '3D 变换工具');
    this.toolbar.innerHTML = `
      <button data-tool="translate">移动 (W)</button>
      <button data-tool="rotate">旋转 (E)</button>
      <button data-tool="scale">缩放 (R)</button>
      <button data-toggle="axes">隐藏轴</button>
      <button data-toggle="guides" title="切换轨道辅助线、枢纽与挂载连线">轨道辅助线</button>
      <button data-pivot>🎯 添加旋转枢纽</button>
      <button data-trail>🌊 + 拖尾轨</button>
      <button data-emitter>✨ + 粒子发射器</button>`;
    canvasHost.appendChild(this.toolbar);
    this.axesButton = this.toolbar.querySelector('[data-toggle=axes]');
    this.guidesButton = this.toolbar.querySelector('[data-toggle=guides]');
    this.toolbar.querySelector('[data-pivot]').onclick = onAddPivot;
    this.toolbar.querySelector('[data-trail]').onclick = onAddTrail;
    this.toolbar.querySelector('[data-emitter]').onclick = onAddEmitter;
    for (const button of this.toolbar.querySelectorAll('[data-tool]')) {
      button.onclick = () => this.setMode(button.dataset.tool);
    }
    this.axesButton.onclick = () => {
      this.showAxes = !this.showAxes;
      this.axesButton.textContent = this.showAxes ? '隐藏轴' : '显示轴';
      this.update(this.tick);
    };
    this.guidesButton.setAttribute('aria-pressed', 'true');
    this.guidesButton.onclick = () => {
      this.showGuides = !this.showGuides;
      this.guidesButton.setAttribute('aria-pressed', String(this.showGuides));
      this.update(this.tick);
    };
    window.addEventListener('keydown', (event) => {
      if (!this.visible || this.dragging || event.defaultPrevented || event.isComposing || event.ctrlKey ||
          event.metaKey || event.altKey || event.target.isContentEditable ||
          event.target.closest?.('input,textarea,select,dialog')) return;
      const mode = shortcuts[event.key.toLowerCase()];
      if (mode) this.setMode(mode);
    });
    transformControls.addEventListener('dragging-changed', ({ value }) => {
      controls.enabled = !value;
      this.dragging = value;
      if (value) {
        const clip = store.getSelectedClip();
        this.drag = { clip, original: { offset: clip.offset, rotation: clip.rotation, scale: clip.scale } };
      } else {
        this.finishDrag();
      }
    });
    transformControls.addEventListener('objectChange', () => {
      if (!this.drag) return;
      const { clip } = this.drag;
      // Only change the edited field, avoiding Euler round trips on a translation or scale.
      const mode = transformControls.mode;
      if (mode === 'translate') this.drag.patch = { offset: this.proxy.position.toArray() };
      if (mode === 'rotate') this.drag.patch = { rotation: this.proxy.rotation.toArray().slice(0, 3).map(THREE.MathUtils.radToDeg) };
      if (mode === 'scale') {
        this.proxy.scale.clampScalar(0.0001, Infinity);
        this.drag.patch = { scale: this.proxy.scale.toArray() };
      }
      Object.assign(clip, this.drag.patch);
      onPreview();
    });
    const cancel = () => {
      if (!this.dragging) return;
      this.drag.patch = null;
      transformControls.pointerUp(null);
    };
    canvas.addEventListener('pointercancel', cancel);
    canvas.addEventListener('lostpointercapture', cancel);
    window.addEventListener('blur', cancel);
    this.setVisible(false);
    this.setMode('translate');
  }

  finishDrag() {
    if (!this.drag) return;
    const { clip, original, patch } = this.drag;
    this.drag = null;
    // Restore the base before the single undoable write. Pointer moves only previewed the gesture.
    Object.assign(clip, original);
    const field = patch && Object.keys(patch)[0];
    if (field && clip === this.store.getSelectedClip() && patch[field].some((v, i) => v !== original[field][i])) {
      this.store.updateClip(clip.id, patch);
    } else {
      this.onPreview();
    }
  }

  setMode(mode) {
    this.showAxes = true;
    this.axesButton.textContent = '隐藏轴';
    this.transform.setMode(mode);
    this.transform.setSpace(mode === 'translate' ? 'world' : 'local');
    for (const button of this.toolbar.querySelectorAll('[data-tool]')) {
      button.setAttribute('aria-pressed', String(button.dataset.tool === mode));
    }
    this.update(this.tick);
  }

  setVisible(visible) {
    this.visible = visible;
    this.toolbar.classList.toggle('hidden', !visible);
    this.update(this.tick);
  }

  update(tick) {
    this.tick = tick;
    const clip = this.visible && this.store.getSelectedClip();
    const anchor = clip && !clip.runtimeSource?.live && this.playback.primary(clip.id);
    this.guides.group.visible = !!anchor && this.showGuides;
    if (this.guides.group.visible) this.guides.update(clip, anchor, this.playback, tick);
    if (this.dragging) return;
    const enabled = !!anchor && this.showAxes;
    this.transform.enabled = enabled;
    if (enabled) {
      this.frame.matrix.copy(anchor.parent.matrixWorld);
      this.proxy.position.fromArray(clip.offset);
      this.proxy.rotation.set(...clip.rotation.map(radians), 'YXZ');
      this.proxy.scale.fromArray(clip.scale);
      this.frame.updateMatrixWorld(true);
      if (!this.transform.object) this.transform.attach(this.proxy);
    } else if (this.transform.object) this.transform.detach();
  }
}
