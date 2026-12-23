import { Matrix4, Quaternion, Vector3 } from 'three';
import { evaluateLocalMotionTransform, normalizeTrail } from './motionEvaluator.js';
import { attachmentWindow, secToTicks, ticksToSec, TICK_RATE } from './timelineEvaluator.js';

const f32 = Math.fround;
const EPSILON_SQ = 1e-12;

function roundVector(v) {
  return v.set(f32(v.x), f32(v.y), f32(v.z));
}

export function trailChain(plan, path) {
  const slots = new Map(plan.map((slot) => [slot.path, slot]));
  const chain = [];
  for (let slot = slots.get(path); slot; slot = slots.get(slot.parentPath)) chain.push(slot);
  if (chain[0]?.clip.kind !== 'trail') throw new Error('找不到拖尾实例 ' + path);
  return chain.reverse();
}

function transportSide(tangent, previous) {
  // Seed each disconnected strip independently. Rotate by the shortest arc
  // between tangents, then remove accumulated round-off along the tangent.
  const side = previous
    ? previous.axis.clone().applyQuaternion(new Quaternion().setFromUnitVectors(previous.tangent, tangent))
    : Math.abs(tangent.y) < 0.95 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
  return side.addScaledVector(tangent, -side.dot(tangent)).normalize();
}

function lowerBound(points, tick) {
  let lo = 0, hi = points.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (points[mid].tick < tick) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// One immutable motion path per sampler. Only the fixed sample grid advances
// the transport frame. A seek between grid ticks can never change a later pose.
export function createTrailSampler(chain, timings) {
  const config = normalizeTrail(chain.at(-1).clip.trail);
  const { startTick, endTick } = attachmentWindow(chain.map((slot) => slot.clip), timings);
  const lifetimeTicks = secToTicks(config.lifetimeSec);
  const stepTicks = Math.round(TICK_RATE / config.sampleHz);
  const breakDist = Math.max(2, config.widthStart * 6);
  const span = Math.max(0, endTick - startTick);
  const camera = config.alignMode === 'camera';
  const slots = chain.map(({ clip, slotIndex }) => ({
    clip, slotIndex, start: timings?.get(clip.id)?.startTick ?? clip.startTick,
  }));
  const grid = [];
  let nextGridTick = 0;

  function worldPosition(t) {
    const world = new Matrix4();
    for (const { clip, slotIndex, start } of slots) {
      world.multiply(evaluateLocalMotionTransform(clip, slotIndex, ticksToSec(startTick + t - start)));
    }
    return roundVector(new Vector3().setFromMatrixPosition(world));
  }

  function point(t, previous, position = worldPosition(t)) {
    const delta = previous && position.clone().sub(previous.position);
    const broken = !previous || delta.length() > breakDist;
    const tangent = broken ? new Vector3() : delta.normalize();
    if (t < span) {
      const ahead = worldPosition(Math.min(span, t + stepTicks)).sub(position);
      if (ahead.length() <= breakDist) tangent.add(ahead.normalize());
    }
    if (tangent.lengthSq() < EPSILON_SQ) {
      if (!broken) tangent.copy(previous.tangent);
      else tangent.set(1, 0, 0);
    }
    tangent.normalize();
    const axis = camera ? tangent.clone() : transportSide(tangent, broken ? null : previous);
    return { tick: t, position, tangent, axis: roundVector(axis) };
  }

  function extendGrid(until) {
    for (; nextGridTick <= until; nextGridTick += stepTicks) {
      const previous = grid.at(-1);
      const position = worldPosition(nextGridTick);
      if (previous && previous.position.distanceTo(position) < config.minDist) continue;
      grid.push(point(nextGridTick, previous, position));
    }
  }

  function endpoint(t) {
    const i = lowerBound(grid, t);
    return grid[i]?.tick === t ? grid[i] : point(t, grid[i - 1]);
  }

  function sample(tick) {
    const age = Math.round(tick) - startTick;
    if (!span || age < 0 || age >= span + lifetimeTicks) return [];
    const lo = Math.max(0, age - lifetimeTicks), hi = Math.min(age, span);
    extendGrid(hi);
    const points = [endpoint(lo)];
    for (let i = lowerBound(grid, lo + 1); i < grid.length && grid[i].tick < hi; i++) points.push(grid[i]);
    if (hi > lo) points.push(endpoint(hi));
    return points.map(({ tick: t, position, axis }, i) => {
      const age01 = (age - t) / lifetimeTicks;
      const distance = i ? position.distanceTo(points[i - 1].position) : 0;
      return {
        tick: t + startTick, position, axis, age01,
        width: config.widthStart + (config.widthEnd - config.widthStart) * age01,
        breakBefore: distance <= 1e-6 || distance > breakDist,
      };
    });
  }

  // Each 30/60 FPS frame references a slice of the same centerline, including
  // any grid points that can enter it on a sub-tick. Only the two clipped ends
  // need sub-frame poses. Store each possible pose once, including the stop.
  function bake(durationTicks) {
    const sampleFps = Math.min(config.sampleHz, 60);
    const frameStep = TICK_RATE / sampleFps;
    const last = span ? Math.min(span + lifetimeTicks, durationTicks - startTick) : -1;
    const totalFrames = Math.max(0, Math.floor(last / frameStep) + 1);
    const frames = new Uint32Array(totalFrames * 2);
    const points = new Float32Array(span ? (span + 1) * 6 : 0);
    if (span) extendGrid(span);
    for (let t = 0; span > 0 && t <= span; t++) {
      const { position, axis } = endpoint(t);
      position.toArray(points, t * 6);
      axis.toArray(points, t * 6 + 3);
    }
    for (let frame = 0; frame < totalFrames; frame++) {
      const age = frame * frameStep;
      frames[frame * 2] = lowerBound(grid, Math.max(0, age - lifetimeTicks) + 1);
      frames[frame * 2 + 1] = lowerBound(grid, Math.min(span, age + frameStep - 1));
    }
    return {
      startTick, endTick, lifetimeTicks, breakDist, sampleFps, totalFrames, frameStep,
      points, frames, grid: Uint32Array.from(grid, (p) => p.tick),
    };
  }
  return { config, startTick, endTick, lifetimeTicks, stepTicks, sample, bake };
}

// Playback can write directly into its fixed-capacity dynamic attributes.
// Standalone simulations return independently owned, tightly sized arrays.
export function buildTrailGeometry(samples, alignMode = 'transport', buffers = null) {
  const vertexCount = samples.length * 2;
  const positions = buffers?.positions.subarray(0, vertexCount * 3) ?? new Float32Array(vertexCount * 3);
  const normals = buffers?.normals.subarray(0, vertexCount * 3) ?? new Float32Array(vertexCount * 3);
  const uvs = buffers?.uvs.subarray(0, vertexCount * 2) ?? new Float32Array(vertexCount * 2);
  const indices = buffers?.indices ?? new Uint32Array(Math.max(0, samples.length - 1) * 6);
  let indexCount = 0;
  for (let i = 0; i < samples.length; i++) {
    const { position, axis, width, age01, breakBefore } = samples[i];
    const v = 2 * i;
    const half = alignMode === 'camera' ? 0 : f32(width * 0.5);
    for (let side = 0; side < 2; side++) {
      const offset = (side ? 1 : -1) * half;
      const p = (v + side) * 3;
      positions[p] = position.x + f32(axis.x * offset);
      positions[p + 1] = position.y + f32(axis.y * offset);
      positions[p + 2] = position.z + f32(axis.z * offset);
      axis.toArray(normals, p);
      uvs[(v + side) * 2] = age01;
      uvs[(v + side) * 2 + 1] = side;
    }
    if (i && !breakBefore) {
      indices[indexCount++] = v - 2;
      indices[indexCount++] = v - 1;
      indices[indexCount++] = v;
      indices[indexCount++] = v;
      indices[indexCount++] = v - 1;
      indices[indexCount++] = v + 1;
    }
  }
  return { positions, normals, uvs, indices: indices.subarray(0, indexCount), vertexCount, indexCount };
}

export function simulateTrail(plan, timings, path, tick) {
  const sampler = createTrailSampler(trailChain(plan, path), timings);
  return buildTrailGeometry(sampler.sample(tick), sampler.config.alignMode);
}
