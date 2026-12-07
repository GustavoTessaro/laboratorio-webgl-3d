import { GraphicValidationError } from '../i18n/validation.js';

export const GRAVITY_PRESETS = Object.freeze({ moon: 1.62, mars: 3.73, earth: 9.81, neptune: 11.27, jupiter: 25.92 });
export const DEFAULT_PHYSICS = Object.freeze({
  enabled: false, gravity: GRAVITY_PRESETS.earth, restitution: 0.3, floor: true,
});
export const PHYSICS_LIMITS = Object.freeze({
  step: 1 / 120, substeps: 8, suspension: 0.25, speed: 30, minY: -20, maxY: 20, duration: 120, restSpeed: 0.25,
});

export function normalizePhysics(input) {
  if (input == null) return DEFAULT_PHYSICS;
  const invalid = () => new GraphicValidationError('physics.invalid', 'Invalid gravity configuration.');
  if (typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(key => !Object.hasOwn(DEFAULT_PHYSICS, key))) throw invalid();
  const settings = { ...DEFAULT_PHYSICS, ...input };
  if (typeof settings.enabled !== 'boolean' || typeof settings.floor !== 'boolean' ||
      !Number.isFinite(settings.gravity) || settings.gravity < 0 || settings.gravity > 30 ||
      !Number.isFinite(settings.restitution) || settings.restitution < 0 || settings.restitution > 1) throw invalid();
  return Object.keys(settings).every(key => settings[key] === DEFAULT_PHYSICS[key])
    ? DEFAULT_PHYSICS : Object.freeze(settings);
}

export function createPhysicsState() {
  return { offset: 0, velocity: 0, elapsed: 0, accumulator: 0, status: 'ready' };
}

export function resetPhysicsState(state, status = 'ready') {
  state.offset = state.velocity = state.elapsed = state.accumulator = 0;
  state.status = status;
}

export function advanceGravity(settings, state, delta, baseY, lowerBound) {
  const { step, substeps, suspension, speed, minY, maxY, duration, restSpeed } = PHYSICS_LIMITS;
  if (!settings.enabled || (state.status !== 'running' && state.status !== 'resting')) return 0;
  if (!Number.isFinite(baseY) || !Number.isFinite(lowerBound) ||
      !Number.isFinite(state.offset) || !Number.isFinite(state.velocity) ||
      !Number.isFinite(state.elapsed) || !Number.isFinite(state.accumulator)) {
    resetPhysicsState(state, 'limited');
    return 0;
  }
  if (!Number.isFinite(delta) || delta < 0 || delta >= suspension) {
    state.accumulator = 0;
    return 0;
  }
  // The root is in world space. The sole collision plane is world Y = 0.
  const floor = settings.floor ? -lowerBound : -Infinity;
  if (floor > maxY) {
    resetPhysicsState(state, 'limited');
    return 0;
  }
  if (state.status === 'resting') {
    if (Math.abs(baseY + state.offset - floor) <= 1e-9) return 0;
    if (baseY + state.offset < floor) {
      state.offset = floor - baseY;
      return 0;
    }
    state.status = 'running';
  }
  state.accumulator = Math.min(step * substeps, state.accumulator + delta);
  const count = Math.min(substeps, Math.floor((state.accumulator + 1e-10) / step));
  state.accumulator = Math.max(0, state.accumulator - count * step);
  for (let index = 0; index < count; index++) {
    const start = Math.max(floor, baseY + state.offset);
    state.elapsed += step;
    state.velocity = Math.min(speed, Math.max(-speed, state.velocity - settings.gravity * step));
    let y = start + state.velocity * step;
    if (y <= floor && state.velocity <= 0) {
      const fraction = state.velocity ? (start - floor) / (-state.velocity * step) : 0;
      const rebound = -state.velocity * settings.restitution;
      const resting = rebound < restSpeed && (settings.restitution < 1 || rebound === 0);
      state.velocity = resting ? 0 : rebound;
      y = floor + state.velocity * step * (1 - fraction);
      if (resting) state.status = 'resting';
    }
    if (y <= minY || y >= maxY || state.elapsed + 1e-9 >= duration) {
      y = Math.min(maxY, Math.max(minY, y));
      state.status = 'limited';
      state.velocity = 0;
    }
    state.offset = y - baseY;
    if (state.status !== 'running') {
      state.accumulator = 0;
      return index + 1;
    }
  }
  return count;
}
