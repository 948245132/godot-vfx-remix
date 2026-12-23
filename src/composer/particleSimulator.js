import { Matrix4, Vector3 } from 'three';
import { evaluateLocalMotionTransform, instanceChain, normalizeEmitter } from './motionEvaluator.js';
import { hexToLinearRgb } from './palettePresets.js';
import { attachmentWindow, secToTicks, ticksToSec, TICK_RATE } from './timelineEvaluator.js';

const STEP = 4;
const DT = STEP / TICK_RATE;
const TAU = 2 * Math.PI;
const f32 = Math.fround;

// Each expanded slot owns its stream. Restarting a seek never consumes another
// slot's randomness, even if the editor has reordered or muted sibling tracks.
function randomStream(seed, path) {
  let state = 2166136261 ^ seed;
  for (let i = 0; i < path.length; i++) state = Math.imul(state ^ path.charCodeAt(i), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ (state >>> 15), state | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function curveAt(keys, t) {
  for (let i = 1; i < keys.length; i++) {
    const [b, y] = keys[i];
    if (t > b) continue;
    const [a, x] = keys[i - 1];
    return x + (y - x) * ((t - a) / (b - a));
  }
  return keys.at(-1)[1];
}

// RGBA and size at every possible integer age. Shared across particles and
// clones, including exact alpha peaks that fall between two 30 Hz frames.
function appearanceTable(config, lifetimeTicks) {
  const a = hexToLinearRgb(config.colorStart), b = hexToLinearRgb(config.colorEnd);
  const table = new Float32Array(lifetimeTicks * 5);
  for (let age = 0; age < lifetimeTicks; age++) {
    const t = age / lifetimeTicks, k = age * 5;
    for (let c = 0; c < 3; c++) table[k + c] = a[c] + (b[c] - a[c]) * t;
    table[k + 3] = curveAt(config.alphaCurve, t);
    table[k + 4] = curveAt(config.sizeCurve, t);
  }
  return table;
}

function spawn(config, random, birth, world) {
  const { shape, shapeRadius, spreadDeg, speedRange } = config;
  const pos = new Vector3();
  if (shape !== 'point') {
    const theta = TAU * random();
    let r = shapeRadius, y = 0;
    if (shape === 'sphere') {
      y = (2 * random() - 1) * r;
      r = Math.sqrt(Math.max(0, r * r - y * y));
    } else if (shape === 'cone') {
      // Uniform volume in a +Y cone of equal height and base radius.
      y = r * Math.cbrt(random());
      r = y * Math.sqrt(random());
    }
    pos.set(r * Math.cos(theta), y, r * Math.sin(theta));
  }
  const angle = TAU * random();
  const y = 1 - random() * (1 - Math.cos(spreadDeg * Math.PI / 180));
  const radial = Math.sqrt(Math.max(0, 1 - y * y));
  const velocity = new Vector3(radial * Math.cos(angle), y, radial * Math.sin(angle));
  if (world) {
    pos.applyMatrix4(world);
    velocity.transformDirection(world);
  }
  velocity.multiplyScalar(speedRange[0] + (speedRange[1] - speedRange[0]) * random());
  return { birth, pos, velocity, phase: TAU * random(), spin: (random() < 0.5 ? -1 : 1) * (2 + 5 * random()) };
}

function integrate(p, config, damping, seconds) {
  const { gravity, curlAmp, curlFreq } = config;
  const v = p.velocity;
  let [ax, ay, az] = gravity;
  if (curlAmp) {
    // Analytic curl of A = (sin(y)sin(z), sin(z)sin(x), sin(x)sin(y)).
    // Phase-shift the field in time, and normalize out the frequency multiplier.
    const x = p.pos.x * curlFreq + seconds * 0.83 + p.phase;
    const y = p.pos.y * curlFreq - seconds * 1.13;
    const z = p.pos.z * curlFreq + seconds * 0.57 - p.phase;
    const cx = Math.cos(x), cy = Math.cos(y), cz = Math.cos(z);
    ax += curlAmp * Math.sin(x) * (cy - cz);
    ay += curlAmp * Math.sin(y) * (cz - cx);
    az += curlAmp * Math.sin(z) * (cx - cy);
  }
  // Advance along the same velocity used by the three intervening ticks.
  p.pos.addScaledVector(v, DT);
  v.set((v.x + ax * DT) * damping, (v.y + ay * DT) * damping, (v.z + az * DT) * damping);
}

function particleBasis(kind, p, seconds, basis, x, y, z) {
  if (kind === 'spark') {
    const speed = p.velocity.length();
    if (speed > 1e-8) y.copy(p.velocity).divideScalar(speed);
    else y.set(0, 1, 0);
    if (Math.abs(y.z) < 0.99) z.set(0, 0, 1);
    else z.set(1, 0, 0);
    x.crossVectors(y, z).normalize();
    z.crossVectors(x, y);
    basis.makeBasis(x.multiplyScalar(0.28), y.multiplyScalar(1 + speed * 0.95), z);
  } else if (kind === 'shard') {
    x.set(Math.sin(p.phase), 0.7, Math.cos(p.phase)).normalize();
    basis.makeRotationAxis(x, p.phase + p.spin * seconds).scale(y.set(0.74, 1.5, 0.74));
  } else if (kind === 'smoke') {
    basis.makeRotationZ(p.phase + p.spin * seconds * 0.21);
  } else {
    basis.identity();
  }
}

export function createParticleSimulator(chain, timings) {
  const { clip, path } = chain.at(-1);
  if (clip.kind !== 'emitter') throw new Error('找不到粒子发射器 ' + path);
  const config = normalizeEmitter(clip.emitter);
  const window = attachmentWindow(chain.map((slot) => slot.clip), timings);
  const startTick = window.startTick;
  const endTick = chain.some((slot) => slot.clip.enabled === false) ? startTick : window.endTick;
  const lifetimeTicks = secToTicks(config.lifetime);
  const appearance = appearanceTable(config, lifetimeTicks);
  const slots = chain.map(({ clip, slotIndex }) => ({
    clip, slotIndex, start: timings?.get(clip.id)?.startTick ?? clip.startTick,
  }));
  const damping = Math.exp(-config.drag * DT);
  const lifetimeSteps = Math.ceil(lifetimeTicks / STEP);
  const births = new Uint16Array(Math.max(0, Math.ceil((endTick - startTick) / STEP)));
  let live = 0;
  for (let i = 0; i < births.length; i++) {
    if (i >= lifetimeSteps) live -= births[i - lifetimeSteps];
    // Difference of cumulative counts avoids drift at fractional rates.
    const count = i === 0 ? config.burst
      : Math.floor(i * STEP * config.rate / TICK_RATE) - Math.floor((i - 1) * STEP * config.rate / TICK_RATE);
    births[i] = Math.min(count, config.maxParticles - live);
    live += births[i];
  }
  const particles = [];
  let random, cursor;
  function reset() {
    particles.length = 0;
    random = randomStream(config.seed, path);
    cursor = startTick - STEP;
  }
  reset();

  function advance(tick) {
    if (tick < cursor) reset();
    while (cursor + STEP <= tick) {
      cursor += STEP;
      const elapsed = cursor - startTick;
      while (particles.length && cursor - particles[0].birth >= lifetimeTicks) particles.shift();
      for (const p of particles) integrate(p, config, damping, ticksToSec(elapsed - STEP));
      if (cursor >= endTick) continue;
      const emit = births[elapsed / STEP];
      if (!emit) continue;
      let world = null;
      if (config.space === 'world') {
        world = new Matrix4();
        for (const slot of slots) {
          world.multiply(evaluateLocalMotionTransform(slot.clip, slot.slotIndex, ticksToSec(cursor - slot.start)));
        }
      }
      for (let i = 0; i < emit; i++) particles.push(spawn(config, random, cursor, world));
    }
  }

  const basis = new Matrix4(), x = new Vector3(), y = new Vector3(), z = new Vector3();
  // Only complete 60 Hz steps mutate the simulator. The residual 0..3 ticks
  // use that step's velocity and exact age curve without advancing the stream.
  function sample(tick) {
    tick = Math.round(tick);
    const valid = startTick < endTick && tick >= startTick && tick < endTick + lifetimeTicks;
    if (!valid) {
      if (tick < cursor) reset();
      return { count: 0, transforms3x4: new Float32Array(), colorsRgba: new Float32Array() };
    }
    advance(tick);
    let first = 0;
    while (first < particles.length && tick - particles[first].birth >= lifetimeTicks) first++;
    const count = particles.length - first;
    const transforms3x4 = new Float32Array(count * 12), colorsRgba = new Float32Array(count * 4);
    write(tick, first, transforms3x4, colorsRgba);
    return { count, transforms3x4, colorsRgba };
  }

  function write(tick, first, transforms3x4, colorsRgba, motion = null) {
    const sub = tick - cursor;
    for (let i = 0; i < particles.length - first; i++) {
      const p = particles[first + i], age = tick - p.birth;
      const k = age * 5, size = appearance[k + 4];
      particleBasis(config.renderKind, p, ticksToSec(cursor - p.birth), basis, x, y, z);
      const e = basis.elements;
      for (let row = 0; row < 3; row++) {
        const o = i * 12 + row * 4;
        const pos = f32(p.pos.getComponent(row)), delta = f32(p.velocity.getComponent(row) / TICK_RATE);
        for (let col = 0; col < 3; col++) {
          const axis = f32(e[col * 4 + row]);
          if (transforms3x4) transforms3x4[o + col] = axis * size;
          if (motion) motion[i * 16 + row * 5 + col] = axis;
        }
        if (transforms3x4) transforms3x4[o + 3] = pos + delta * sub;
        if (motion) {
          motion[i * 16 + row * 5 + 3] = pos;
          motion[i * 16 + row * 5 + 4] = delta;
        }
      }
      if (motion) motion[i * 16 + 15] = age;
      if (colorsRgba) {
        for (let c = 0; c < 4; c++) colorsRgba[i * 4 + c] = appearance[k + c];
      }
    }
  }

  // Pack only live instances. Two 60 Hz motion records per 30 Hz frame
  // preserve births, deaths, rotation and drift at arbitrary 240 Hz seeks.
  function bake(durationTicks) {
    const sampleFps = 30, frameStep = TICK_RATE / sampleFps;
    const last = endTick > startTick ? Math.min(endTick + lifetimeTicks, durationTicks) - startTick : -1;
    const totalFrames = Math.max(0, Math.floor(last / frameStep) + 1);
    const counts = new Uint32Array(totalFrames), offsets = new Uint32Array(totalFrames);
    const stepsPerFrame = frameStep / STEP;
    const totalSteps = Math.max(0, Math.floor(last / STEP) + 1);
    const steps = new Uint32Array(totalSteps + 1);
    // Lifetimes are uniform, so the emission schedule determines exact buffer
    // sizes before integration. No maxParticles padding or growing JS arrays.
    let alive = 0, instances = 0;
    for (let i = 0; i < totalSteps; i++) {
      alive += (births[i] ?? 0) - (births[i - lifetimeSteps] ?? 0);
      steps[i + 1] = steps[i] + alive;
      if (i % stepsPerFrame === 0) {
        offsets[i / stepsPerFrame] = instances;
        counts[i / stepsPerFrame] = alive;
        instances += alive;
      }
    }
    const transforms = new Float32Array(instances * 12), colors = new Float32Array(instances * 4);
    const motion = new Float32Array(steps[totalSteps] * 16);
    reset();
    for (let i = 0; i < totalSteps; i++) {
      const tick = startTick + i * STEP;
      advance(tick);
      const pose = motion.subarray(steps[i] * 16, steps[i + 1] * 16);
      if (i % stepsPerFrame === 0) {
        const offset = offsets[i / stepsPerFrame];
        write(tick, 0, transforms.subarray(offset * 12), colors.subarray(offset * 4), pose);
      } else {
        write(tick, 0, null, null, pose);
      }
    }
    return {
      startTick, endTick, lifetimeTicks, sampleFps, frameStep, stepTicks: STEP, totalFrames,
      counts, offsets, transforms, colors, steps, motion, appearance,
    };
  }

  return { config, startTick, endTick, lifetimeTicks, stepTicks: STEP, sample, bake };
}

export function simulateEmitter(plan, timings, path, tick) {
  return createParticleSimulator(instanceChain(plan, path), timings).sample(tick);
}
