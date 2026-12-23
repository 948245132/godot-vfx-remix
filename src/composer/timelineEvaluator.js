import { normalizeEmitter, normalizeTrail } from './motionEvaluator.js';

/**
 * Shared 240Hz integer-tick Timeline Evaluator (used by both ThreeModulePlayer and Godot vfx_driver.gd).
 * 1 second = 240 ticks; 60 FPS frame = 4 ticks; 30 FPS frame = 8 ticks; 24 FPS frame = 10 ticks.
 * Window semantics: half-open [startTick, endTick).
 * Supports named phase markers (`markers: { "flight.end": 264 }`) and cycle-safe `phaseRef` linking.
 */

export const TICK_RATE = 240;

export function secToTicks(sec) {
  return Math.max(0, Math.round((Number(sec) || 0) * TICK_RATE));
}

export function ticksToSec(ticks) {
  return (Number(ticks) || 0) / TICK_RATE;
}

/**
 * Topologically resolves `phaseRef` ({ clipId, marker, offsetTicks }) into concrete
 * `[startTick, endTick)` for every clip. Rejects circular phase dependencies cleanly.
 */
export function resolveClipTimings(clips = []) {
  const byId = new Map();
  for (const c of clips) {
    if (c?.id) byId.set(c.id, c);
  }
  const resolved = new Map();
  const visiting = new Set();

  function resolveOne(clip) {
    if (resolved.has(clip.id)) return resolved.get(clip.id);
    if (visiting.has(clip.id)) {
      throw new Error('阶段触发链接形成循环依赖，请更换触发目标');
    }
    visiting.add(clip.id);
    const len = Math.max(12, Math.round((clip.endTick || 0) - (clip.startTick || 0)));
    let startTick = Math.max(0, Math.round(clip.startTick || 0));
    let endTick = Math.max(startTick + 12, Math.round(clip.endTick || startTick + len));

    const ref = clip.phaseRef;
    if (ref && ref.clipId && byId.has(ref.clipId)) {
      const target = byId.get(ref.clipId);
      const targetRange = resolveOne(target);
      const marker = String(ref.marker || 'end');
      let anchorTick = targetRange.endTick;
      if (marker === 'start') {
        anchorTick = targetRange.startTick;
      } else if (marker === 'end') {
        anchorTick = targetRange.endTick;
      } else if (target.markers && Number.isFinite(target.markers[marker])) {
        anchorTick = targetRange.startTick + Math.round(target.markers[marker]);
      }
      startTick = Math.max(0, anchorTick + Math.round(Number(ref.offsetTicks) || 0));
      endTick = startTick + len;
    }

    visiting.delete(clip.id);
    const out = { startTick, endTick };
    resolved.set(clip.id, out);
    return out;
  }

  for (const c of clips) {
    if (c?.id) resolveOne(c);
  }
  return resolved;
}

export function evaluateClip(clip, tick, mutedTrackIds = null, soloTrackId = null, timingOverride = null) {
  if (!clip || clip.enabled === false) return { active: false, localTick: 0 };
  if (soloTrackId && clip.trackId !== soloTrackId) return { active: false, localTick: 0 };
  if (!soloTrackId && mutedTrackIds?.has(clip.trackId)) return { active: false, localTick: 0 };

  const startTick = timingOverride ? timingOverride.startTick : clip.startTick;
  const endTick = timingOverride ? timingOverride.endTick : clip.endTick;

  if (tick < startTick || tick >= endTick) {
    return { active: false, localTick: 0 };
  }

  const inTick = Math.max(0, clip.inTick || 0);
  const outTick = Math.max(inTick + 1, clip.outTick || clip.sourceDurationTicks || 600);
  const span = outTick - inTick;
  const speed = Math.max(0.05, Number(clip.speed) || 1.0);
  const elapsed = (tick - startTick) * speed;

  let local = 0;
  const mode = clip.loopMode || 'loop';
  if (mode === 'once') {
    if (elapsed >= span) return { active: false, localTick: 0 };
    local = elapsed;
  } else if (mode === 'hold') {
    local = Math.min(elapsed, span - 1);
  } else {
    local = ((elapsed % span) + span) % span;
  }

  return {
    active: true,
    localTick: inTick + local,
    resolvedStartTick: startTick,
    resolvedEndTick: endTick,
  };
}

// The attachment stops emitting when any anchor in its path stops. Phase links
// still address the authored clip bounds, independently of the trailing fade.
export function attachmentWindow(chain, timings) {
  let startTick = 0, endTick = Infinity;
  for (const clip of chain) {
    const t = timings?.get(clip.id) ?? clip;
    startTick = Math.max(startTick, t.startTick);
    endTick = Math.min(endTick, t.endTick);
    if (clip.loopMode === 'once') {
      const span = Math.max(1, (clip.outTick || clip.sourceDurationTicks || 600) - Math.max(0, clip.inTick || 0));
      endTick = Math.min(endTick, t.startTick + Math.ceil(span / Math.max(0.05, Number(clip.speed) || 1)));
    }
  }
  return { startTick, endTick };
}

export function computeCompositionDurationTicks(clips) {
  if (!clips || clips.length === 0) return 720; // empty canvas defaults to 3.0s
  let timings = null;
  try {
    timings = resolveClipTimings(clips);
  } catch {
    timings = null;
  }
  const byId = new Map(clips.map((clip) => [clip.id, clip]));
  let maxEnd = 120; // minimum 0.5s when clips exist
  for (const c of clips) {
    const endTick = timings?.get(c.id)?.endTick ?? c.endTick;
    if (endTick > maxEnd) maxEnd = endTick;
    if (c.kind === 'trail' || c.kind === 'emitter') {
      const chain = [];
      for (let p = c; p && chain.length < clips.length; p = byId.get(p.parentId)) chain.push(p);
      const window = attachmentWindow(chain, timings);
      if (window.endTick > window.startTick) {
        const life = c.kind === 'trail' ? normalizeTrail(c.trail).lifetimeSec : normalizeEmitter(c.emitter).lifetime;
        maxEnd = Math.max(maxEnd, window.endTick + secToTicks(life));
      }
    }
  }
  return maxEnd;
}
