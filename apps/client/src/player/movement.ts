import type { PLAYER_CONFIG } from '@schedule-ii/game-data';
import type { MoveIntent } from './input';

/**
 * Pure movement rules: no Babylon, no physics engine. The character controller glue feeds these
 * the current state each fixed step and hands the resulting velocity to Havok, which resolves
 * collisions. Keeping the rules here makes the feel testable and tunable on its own.
 *
 * World axes follow Babylon: Y is up, and yaw 0 faces +Z with +X to its right.
 */
export interface Vec2 {
  x: number;
  z: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type PlayerTuning = typeof PLAYER_CONFIG;

/** Unit vector the camera faces along the ground for a given yaw. */
export function forwardFromYaw(yaw: number): Vec2 {
  return { x: Math.sin(yaw), z: Math.cos(yaw) };
}

/** Unit vector to the camera's right along the ground. */
export function rightFromYaw(yaw: number): Vec2 {
  return { x: Math.cos(yaw), z: -Math.sin(yaw) };
}

/** Maps WASD intent onto the ground relative to where the camera looks. Length is 0–1. */
export function cameraRelativeDirection(intent: MoveIntent, cameraYaw: number): Vec2 {
  const f = forwardFromYaw(cameraYaw);
  const r = rightFromYaw(cameraYaw);
  return { x: f.x * intent.z + r.x * intent.x, z: f.z * intent.z + r.z * intent.x };
}

/** Yaw that faces along `direction`. */
export function yawOf(direction: Vec2): number {
  return Math.atan2(direction.x, direction.z);
}

/** Moves `current` towards `target` by at most `rate * dt`, so speed changes at a set rate. */
export function approach(current: Vec2, target: Vec2, rate: number, dt: number): Vec2 {
  const dx = target.x - current.x;
  const dz = target.z - current.z;
  const gap = Math.hypot(dx, dz);
  const maxStep = rate * dt;
  if (gap <= maxStep || gap === 0) return { x: target.x, z: target.z };
  const k = maxStep / gap;
  return { x: current.x + dx * k, z: current.z + dz * k };
}

/** Initial upward speed that reaches `height` under `gravity`: v = √(2gh). */
export function jumpSpeed(gravity: number, height: number): number {
  return Math.sqrt(2 * gravity * height);
}

/**
 * Re-aims a horizontal velocity along a surface so walking up or down a slope keeps the same
 * ground speed and stays in contact instead of launching off or bouncing down it.
 */
export function alongSurface(horizontal: Vec2, normal: Vec3): Vec3 {
  const speed = Math.hypot(horizontal.x, horizontal.z);
  const flat = normal.x === 0 && normal.z === 0;
  if (speed === 0 || flat || !(normal.y > 1e-6)) return { x: horizontal.x, y: 0, z: horizontal.z };
  // Solve n · (x, y, z) = 0 for y, then scale back to the original ground speed along the slope.
  const y = -(normal.x * horizontal.x + normal.z * horizontal.z) / normal.y;
  const k = speed / Math.hypot(horizontal.x, y, horizontal.z);
  return { x: horizontal.x * k, y: y * k, z: horizontal.z * k };
}

/** Remaining grace time for jump buffering and coyote time, in ms. */
export interface JumpTimers {
  coyoteMs: number;
  bufferMs: number;
}

export const NO_JUMP_TIMERS: JumpTimers = { coyoteMs: 0, bufferMs: 0 };

/**
 * Decides whether to jump this step. A press is remembered for `jumpBufferMs` so pressing just
 * before landing still jumps, and ground is remembered for `coyoteTimeMs` so stepping off a
 * ledge a moment early still jumps. Both are spent by a jump, so one press is one jump.
 */
export function stepJump(
  timers: JumpTimers,
  input: { grounded: boolean; jumpPressed: boolean },
  dtMs: number,
  tuning: Pick<PlayerTuning, 'coyoteTimeMs' | 'jumpBufferMs'>,
): { timers: JumpTimers; jump: boolean } {
  const coyoteMs = input.grounded ? tuning.coyoteTimeMs : Math.max(0, timers.coyoteMs - dtMs);
  const bufferMs = input.jumpPressed ? tuning.jumpBufferMs : Math.max(0, timers.bufferMs - dtMs);
  if (bufferMs > 0 && coyoteMs > 0) return { timers: NO_JUMP_TIMERS, jump: true };
  return { timers: { coyoteMs, bufferMs }, jump: false };
}

export interface MotorInput {
  /** Current velocity from the character controller. */
  velocity: Vec3;
  intent: MoveIntent;
  cameraYaw: number;
  /** Standing on walkable ground (and not already rising from a jump). */
  grounded: boolean;
  /** Ground normal when grounded. */
  surfaceNormal: Vec3;
  /** Jump this step, as decided by `stepJump`. */
  jump: boolean;
}

/** The velocity the character should have after one fixed step of `dt` seconds. */
export function nextVelocity(input: MotorInput, dt: number, tuning: PlayerTuning): Vec3 {
  const direction = cameraRelativeDirection(input.intent, input.cameraYaw);
  const speed = input.intent.sprint ? tuning.sprintSpeed : tuning.walkSpeed;
  const target = { x: direction.x * speed, z: direction.z * speed };
  const current = { x: input.velocity.x, z: input.velocity.z };
  const hasInput = direction.x !== 0 || direction.z !== 0;

  if (input.grounded && !input.jump) {
    const rate = hasInput ? tuning.groundAcceleration : tuning.groundDeceleration;
    return alongSurface(approach(current, target, rate, dt), input.surfaceNormal);
  }

  // In the air, input steers but letting go keeps momentum: a running jump carries on.
  const horizontal = input.grounded
    ? approach(current, target, tuning.groundAcceleration, dt)
    : hasInput
      ? approach(current, target, tuning.airAcceleration, dt)
      : current;
  const vertical = input.jump
    ? jumpSpeed(tuning.gravity, tuning.jumpHeight)
    : Math.max(-tuning.terminalFallSpeed, input.velocity.y - tuning.gravity * dt);
  return { x: horizontal.x, y: vertical, z: horizontal.z };
}

/**
 * Upward speed above which the character is treated as airborne even while touching ground,
 * so the step right after a jump doesn't count as landing.
 */
export const RISING_SPEED = 0.5;

/** A hit from a downward probe: the surface height and how upright its normal is (normal.y). */
export interface GroundProbe {
  y: number;
  normalY: number;
}

/** Surfaces at least this upright count as a step's flat top; ramps fall below it. */
export const STEP_TOP_MIN_NORMAL_Y = 0.98;
/** Ledges lower than this are left to the capsule, which rolls over them on its own. */
export const MIN_STEP = 0.03;

/**
 * How far to lift the character onto a step just ahead, or null to leave it. `probe` is what a
 * ray cast down in front of the character found. Only flat tops within the step height qualify,
 * so ramps and walls are left to the physics.
 */
export function stepUpHeight(
  footY: number,
  probe: GroundProbe | null,
  tuning: Pick<PlayerTuning, 'maxStepHeight'>,
): number | null {
  if (!probe || probe.normalY < STEP_TOP_MIN_NORMAL_Y) return null;
  const rise = probe.y - footY;
  return rise > MIN_STEP && rise <= tuning.maxStepHeight ? rise : null;
}

/**
 * How far to drop the character to stay on the ground after walking off a small ledge (down
 * stairs, off a curb), or null to let it fall. Only walkable ground within the step height
 * qualifies, so real drops still fall.
 */
export function snapDownDistance(
  footY: number,
  probe: GroundProbe | null,
  tuning: Pick<PlayerTuning, 'maxStepHeight' | 'maxSlopeDegrees'>,
): number | null {
  if (!probe || probe.normalY < Math.cos((tuning.maxSlopeDegrees * Math.PI) / 180)) return null;
  const drop = footY - probe.y;
  return drop >= 0 && drop <= tuning.maxStepHeight ? drop : null;
}
