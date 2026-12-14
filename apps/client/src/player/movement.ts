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
/**
 * Speed into or out of the ground above which a velocity isn't "moving along the surface":
 * landing, or leaving a slope. Then only the horizontal part counts as ground speed.
 */
export const SURFACE_CONTACT_SPEED = 0.5;

/**
 * The horizontal velocity that carries the character's speed along the ground. On a slope the
 * velocity is tilted, so its horizontal part alone is slower than the speed actually moving; that
 * part is scaled back up to the in-plane speed. Speed into or out of the surface (landing,
 * launching) is never turned into ground speed.
 */
export function groundVelocity(velocity: Vec3, normal: Vec3): Vec2 {
  const horizontal = { x: velocity.x, z: velocity.z };
  const horizontalSpeed = Math.hypot(velocity.x, velocity.z);
  const length = Math.hypot(normal.x, normal.y, normal.z);
  if (horizontalSpeed === 0 || length === 0 || (normal.x === 0 && normal.z === 0)) {
    return horizontal;
  }
  const n = { x: normal.x / length, y: normal.y / length, z: normal.z / length };
  const into = velocity.x * n.x + velocity.y * n.y + velocity.z * n.z;
  if (Math.abs(into) > SURFACE_CONTACT_SPEED) return horizontal;
  const inPlane = Math.hypot(
    velocity.x - into * n.x,
    velocity.y - into * n.y,
    velocity.z - into * n.z,
  );
  const k = inPlane / horizontalSpeed;
  return { x: velocity.x * k, z: velocity.z * k };
}

export function nextVelocity(input: MotorInput, dt: number, tuning: PlayerTuning): Vec3 {
  const direction = cameraRelativeDirection(input.intent, input.cameraYaw);
  const speed = input.intent.sprint ? tuning.sprintSpeed : tuning.walkSpeed;
  const target = { x: direction.x * speed, z: direction.z * speed };
  const current = input.grounded
    ? groundVelocity(input.velocity, input.surfaceNormal)
    : { x: input.velocity.x, z: input.velocity.z };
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

/** A downward probe hit with the surface's full normal, for following a slope. */
export interface GroundHit extends GroundProbe {
  normal: Vec3;
}

/**
 * How much higher the ground `(dx, dz)` away is on the plane with `normal`.
 */
export function planeRise(normal: Vec3, dx: number, dz: number): number {
  if (!(normal.y > 1e-6)) return 0;
  return -(normal.x * dx + normal.z * dz) / normal.y;
}

/** Distance between the downward rays that map the ground ahead for steps. */
export const STEP_PROFILE_SPACING = 0.1;
/** Bisection rounds that locate a step's edge between two rays: 0.1 m / 2^4 ≈ 6 mm. */
const STEP_EDGE_REFINEMENTS = 4;
/**
 * Dips narrower than this (seams, gaps between slabs) are bridged: the capsule's rounded bottom
 * can't drop into them, so steps are measured from the ground before them.
 */
export const STEP_MAX_DIP_WIDTH = 0.3;
/** Physics hits are single precision: a step exactly at the limit can measure a hair over it. */
export const STEP_HEIGHT_TOLERANCE = 1e-3;

/** Ground height at `distance` along the direction of travel, or null where a ray found nothing. */
export type GroundSampler = (distance: number) => GroundHit | null;

/**
 * How far to lift the character onto a step just ahead, or null to leave it to the physics.
 *
 * `sample(d)` casts a ray down `d` ahead of the feet. The ground is walked every
 * `STEP_PROFILE_SPACING` up to `reach`, each sample compared with the slope of the last good
 * one, so ramps up or down to a step don't distort it and a missed ray doesn't hide it. A rise
 * above that slope is located by bisection and measured at its edge. Then:
 * - a riser onto a flat top within the step height is climbed;
 * - one onto a slope, or taller than a step, is left to the physics (ramps, walls, ledges);
 * - one whose top is already under the feet (climbed, or below after a descent) is passed,
 *   and the scan goes on to the next;
 * - ground steeper than the walkable limit ends the scan: the physics decides there.
 */
export function findStepUp(
  footY: number,
  sample: GroundSampler,
  direction: Vec2,
  reach: number,
  tuning: Pick<PlayerTuning, 'maxStepHeight' | 'maxSlopeDegrees'>,
): number | null {
  const minWalkableY = Math.cos((tuning.maxSlopeDegrees * Math.PI) / 180);
  /** How far `hit` at `d` is above the plane of `base` at `baseD`. */
  const above = (base: GroundHit, baseD: number, hit: GroundHit, d: number) =>
    hit.y - (base.y + planeRise(base.normal, direction.x * (d - baseD), direction.z * (d - baseD)));

  let base = sample(0);
  let baseD = 0;
  /** Where the ground last fell away below `base`, while deciding if it's a seam or a drop. */
  let dipD: number | null = null;
  const count = Math.ceil(reach / STEP_PROFILE_SPACING - 1e-9);
  for (let i = 1; i <= count; i++) {
    const d = i * STEP_PROFILE_SPACING;
    const hit = sample(d);
    if (!hit) continue;
    if (!base) {
      base = hit;
      baseD = d;
      continue;
    }
    if (base.normalY < minWalkableY) return null;
    const rise = above(base, baseD, hit, d);
    if (rise < -MIN_STEP) {
      // Lower ground: a seam to bridge, or (once it's wide enough) the new floor.
      dipD ??= d;
      if (d - dipD < STEP_MAX_DIP_WIDTH) continue;
      base = hit;
      baseD = d;
      dipD = null;
      continue;
    }
    const bridgedDip = dipD !== null;
    dipD = null;
    if (rise <= MIN_STEP) {
      base = hit;
      baseD = d;
      continue;
    }
    // Something rises between baseD and d: find where. Ground on the base's plane moves the
    // reference along; samples down in a seam only move the search.
    let ref = base;
    let refD = baseD;
    let lowD = baseD;
    let dipSeen = bridgedDip;
    let high = hit;
    let highD = d;
    for (let k = 0; k < STEP_EDGE_REFINEMENTS; k++) {
      const midD = (lowD + highD) / 2;
      const mid = sample(midD);
      if (!mid) break;
      const midRise = above(ref, refD, mid, midD);
      if (midRise > MIN_STEP) {
        high = mid;
        highD = midD;
      } else {
        lowD = midD;
        if (midRise >= -MIN_STEP) {
          ref = mid;
          refD = midD;
        } else {
          dipSeen = true;
        }
      }
    }
    // Across a dip the slope can't be trusted to carry on (a ramp may end there), so don't let
    // it raise the base: measure from the last ground before the dip.
    const rampRise = planeRise(
      ref.normal,
      direction.x * (highD - refD),
      direction.z * (highD - refD),
    );
    const riser = dipSeen
      ? high.y - (ref.y + Math.min(0, rampRise))
      : above(ref, refD, high, highD);
    if (riser > MIN_STEP) {
      if (high.normalY < STEP_TOP_MIN_NORMAL_Y) return null;
      if (riser > tuning.maxStepHeight + STEP_HEIGHT_TOLERANCE) return null;
      const lift = high.y - footY;
      if (lift > MIN_STEP) return lift;
    }
    // A slope change rather than a riser, or a step already under the feet: keep walking.
    base = hit;
    baseD = d;
  }
  return null;
}

/** Extra gap allowed under the feet on flat ground before the character is settled down. */
export const SETTLE_SLACK = 0.02;
/** Close enough to the clearance to stop settling. */
export const SETTLE_DONE = 0.002;

/**
 * How far to lower a supported character so its feet rest `clearance` above flat ground, or null
 * to leave it. Havok counts ground within its contact tolerance as support, so a landing can stop
 * visibly above the floor. Only flat ground is settled; on slopes the capsule rests off-center.
 */
export function settleDistance(
  footY: number,
  probe: GroundProbe | null,
  clearance: number,
  maxGap: number,
  /** Already settling: finish the last few millimetres rather than stopping at the slack. */
  active = false,
): number | null {
  if (!probe || probe.normalY < STEP_TOP_MIN_NORMAL_Y) return null;
  const gap = footY - probe.y;
  // A gap wider than the physics' support range means the support isn't this floor (the
  // capsule is resting on a curb's edge, say): leave it.
  const start = clearance + (active ? SETTLE_DONE : SETTLE_SLACK);
  return gap > start && gap <= maxGap ? gap - clearance : null;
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
