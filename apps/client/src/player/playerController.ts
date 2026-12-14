import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import {
  CharacterSupportedState,
  PhysicsCharacterController,
} from '@babylonjs/core/Physics/v2/characterController';
import { PhysicsRaycastResult } from '@babylonjs/core/Physics/physicsRaycastResult';
import type { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import type { Scene } from '@babylonjs/core/scene';
import { PLAYER_CONFIG } from '@schedule-ii/game-data';
import { degToRad, turnTowards } from '@schedule-ii/shared';
import { FixedTickLoop } from '@schedule-ii/simulation';
import { COLLISION_LAYER } from '../engine/physics';
import { createAvatar, type Avatar } from './avatar';
import type { KeyboardInput } from './input';
import {
  NO_JUMP_TIMERS,
  RISING_SPEED,
  STEP_TOP_MIN_NORMAL_Y,
  cameraRelativeDirection,
  nextVelocity,
  settleDistance,
  snapDownDistance,
  stepJump,
  STEP_PROFILE_SPACING,
  findStepUp,
  yawOf,
  type GroundHit,
  type JumpTimers,
} from './movement';

export interface PlayerDebugState {
  x: number;
  y: number;
  z: number;
  grounded: boolean;
  /** Horizontal speed in m/s. */
  speed: number;
}

const DT = 1 / PLAYER_CONFIG.fixedStepHz;
const DOWN = new Vector3(0, -1, 0);
const GRAVITY = new Vector3(0, -PLAYER_CONFIG.gravity, 0);
/** Below this, a fall is treated as a respawn: the player left the world. */
const KILL_PLANE_Y = -50;
/** How far ahead of the capsule's edge to look for a step. */
const STEP_LOOKAHEAD = 0.08;
/**
 * Extra clearance over the controller's keepDistance after a step-up. Lifting any lower lets
 * the capsule's rounded bottom brush the step's edge, and the solver then pushes it up and
 * slows it while it keeps its distance.
 */
const STEP_CLEARANCE_MARGIN = 0.01;
const MAX_SLOPE_TAN = Math.tan(degToRad(PLAYER_CONFIG.maxSlopeDegrees));
/** Minimum ground speed before steps are climbed, so standing still at a curb doesn't hop. */
const STEP_MIN_SPEED = 0.3;
/**
 * After a step-up the capsule's center is still over the lower floor, so physics reports no
 * support. It glides at the new height for up to this long, until it is over the step.
 */
const STEP_HOVER_STEPS = Math.round(0.25 * PLAYER_CONFIG.fixedStepHz);
const UP_NORMAL = { x: 0, y: 1, z: 0 };
const UP = Vector3.Up();
/** Fastest a supported character settles toward its resting clearance: 1.2 m/s. */
const SETTLE_MAX_PER_STEP = 0.02;

/**
 * The player character: a Havok capsule controller stepped at a fixed rate, with the avatar drawn
 * between the last two steps so motion stays smooth at any frame rate.
 */
export class PlayerController {
  readonly avatar: Avatar;
  private readonly controller: PhysicsCharacterController;
  private readonly loop: FixedTickLoop;
  private readonly previous = new Vector3();
  private readonly current = new Vector3();
  private readonly spawn: Vector3;
  private grounded = false;
  private jumpTimers: JumpTimers = NO_JUMP_TIMERS;
  private wasGrounded = false;
  /** Set by a jump until the character starts falling, so takeoff isn't read as landing. */
  private rising = false;
  /**
   * Fixed steps left in a step-up glide: the character holds its height without gravity and
   * moves at ground speed, and snap-down can't undo the step.
   */
  private stepHover = 0;
  /** Easing a landing down to its resting clearance. */
  private settling = false;
  private readonly ray = new PhysicsRaycastResult();
  private readonly rayFrom = new Vector3();
  private readonly rayTo = new Vector3();
  private facing = 0;
  private cameraYaw = 0;

  constructor(
    scene: Scene,
    private readonly physics: HavokPlugin,
    private readonly input: KeyboardInput,
    spawnFeet: Vector3,
  ) {
    // The controller's position is the capsule center; spawn points are given at the feet.
    this.spawn = spawnFeet.add(new Vector3(0, PLAYER_CONFIG.capsuleHeight / 2 + 0.05, 0));
    this.controller = new PhysicsCharacterController(
      this.spawn.clone(),
      { capsuleHeight: PLAYER_CONFIG.capsuleHeight, capsuleRadius: PLAYER_CONFIG.capsuleRadius },
      scene,
    );
    this.controller.maxSlopeCosine = Math.cos(degToRad(PLAYER_CONFIG.maxSlopeDegrees));
    this.controller.maxStepHeight = PLAYER_CONFIG.maxStepHeight;
    this.controller.shape.filterMembershipMask = COLLISION_LAYER.PLAYER;
    this.controller.shape.filterCollideMask = COLLISION_LAYER.WORLD;

    this.avatar = createAvatar(scene);
    this.previous.copyFrom(this.spawn);
    this.current.copyFrom(this.spawn);
    this.avatar.root.position.copyFrom(this.spawn);

    this.loop = new FixedTickLoop(() => this.step(), {
      ticksPerSecond: PLAYER_CONFIG.fixedStepHz,
      maxTicksPerAdvance: PLAYER_CONFIG.maxStepsPerFrame,
    });
  }

  /** Where the avatar is drawn this frame (interpolated), at the capsule center. */
  get renderPosition(): Vector3 {
    return this.avatar.root.position;
  }

  /** Called every frame with the camera's yaw, so movement is relative to the view. */
  update(frameMs: number, cameraYaw: number): void {
    this.cameraYaw = cameraYaw;
    const { alpha } = this.loop.advance(frameMs);
    Vector3.LerpToRef(this.previous, this.current, alpha, this.avatar.root.position);
    this.avatar.root.rotation.y = this.facing;
  }

  debugState(): PlayerDebugState {
    const v = this.controller.getVelocity();
    const p = this.controller.getPosition();
    return {
      x: p.x,
      y: p.y - PLAYER_CONFIG.capsuleHeight / 2,
      z: p.z,
      grounded: this.grounded,
      speed: Math.hypot(v.x, v.z),
    };
  }

  dispose(): void {
    this.controller.dispose();
    this.avatar.dispose();
  }

  private step(): void {
    const controller = this.controller;
    this.previous.copyFrom(this.current);

    let surface = controller.checkSupport(DT, DOWN);
    const velocity = controller.getVelocity();
    if (this.rising && velocity.y <= RISING_SPEED) this.rising = false;
    // Touching ground while still rising from a jump is not landing. Other upward motion, such
    // as climbing a step, doesn't count: only a jump makes the character airborne on its own.
    const supported = surface.supportedState === CharacterSupportedState.SUPPORTED;
    this.grounded = supported && !this.rising;
    // A step-up glide lasts until the character stands on the step's flat top. Touching the
    // step's edge on the way counts as support to Havok, but it isn't somewhere to stand.
    const onFlat = surface.averageSurfaceNormal.y >= STEP_TOP_MIN_NORMAL_Y;
    if (supported && onFlat) this.stepHover = 0;
    else if (this.stepHover > 0) this.stepHover -= 1;
    const steppingUp = this.stepHover > 0;
    // Walked off a small ledge (down stairs, off a curb) or over a crest with upward speed left
    // from a slope: stay on the ground. Only a jump may leave it.
    const mayFall = !this.grounded && this.wasGrounded && !steppingUp && !this.rising;
    if (mayFall && this.snapDown()) {
      surface = controller.checkSupport(DT, DOWN);
      this.grounded = surface.supportedState === CharacterSupportedState.SUPPORTED;
    }
    // Havok reports support anywhere within its contact tolerance, so a landing can stop above
    // the floor. Rest the feet at the same clearance every time.
    if (this.grounded && !steppingUp && onFlat) this.settle();
    else this.settling = false;

    const jump = stepJump(
      this.jumpTimers,
      { grounded: this.grounded, jumpPressed: this.input.consumePress('jump') },
      DT * 1000,
      PLAYER_CONFIG,
    );
    this.jumpTimers = jump.timers;
    if (jump.jump) {
      this.rising = true;
      // A jump ends any step-up glide, which would otherwise hold the character at its height.
      this.stepHover = 0;
    }

    const intent = this.input.intent;
    const next = nextVelocity(
      {
        velocity,
        intent,
        cameraYaw: this.cameraYaw,
        // Mid step-up the character moves as if on flat ground at its new height.
        grounded: this.grounded || steppingUp,
        surfaceNormal: steppingUp ? UP_NORMAL : surface.averageSurfaceNormal,
        jump: jump.jump,
      },
      DT,
      PLAYER_CONFIG,
    );
    // Moving platforms carry the player along.
    if (this.grounded && !jump.jump) {
      const carried = surface.averageSurfaceVelocity;
      next.x += carried.x;
      next.y += carried.y;
      next.z += carried.z;
    }
    // Step up while walking on the ground, and keep climbing a staircase mid-step.
    const lifted = (this.grounded || steppingUp) && !jump.jump && this.stepUp(next.x, next.z);
    // The lift already raised the character; climbing speed from a ramp would add to it.
    if (lifted) next.y = 0;
    controller.setVelocity(new Vector3(next.x, next.y, next.z));
    // Havok slides a supported character along its support surface. Mid step-up that surface is
    // the step's edge, which would turn walking forward into climbing, so glide over it flat.
    const glide = lifted || (steppingUp && this.stepHover > 0);
    controller.integrate(DT, glide ? { ...surface, averageSurfaceNormal: UP } : surface, GRAVITY);
    this.wasGrounded = this.grounded && !jump.jump;

    const direction = cameraRelativeDirection(intent, this.cameraYaw);
    if (direction.x !== 0 || direction.z !== 0) {
      this.facing = turnTowards(this.facing, yawOf(direction), PLAYER_CONFIG.turnSpeed * DT);
    }

    this.current.copyFrom(controller.getPosition());
    if (this.current.y < KILL_PLANE_Y) this.respawn();
  }

  /** Height of the character's feet. */
  private footY(): number {
    return this.controller.getPosition().y - PLAYER_CONFIG.capsuleHeight / 2;
  }

  /** Casts straight down at (x, z) between two heights against the world. */
  private probeDown(x: number, z: number, fromY: number, toY: number): GroundHit | null {
    this.rayFrom.set(x, fromY, z);
    this.rayTo.set(x, toY, z);
    this.ray.reset();
    this.physics.raycast(this.rayFrom, this.rayTo, this.ray, {
      collideWith: COLLISION_LAYER.WORLD,
    });
    if (!this.ray.hasHit) return null;
    const n = this.ray.hitNormalWorld;
    return { y: this.ray.hitPointWorld.y, normalY: n.y, normal: { x: n.x, y: n.y, z: n.z } };
  }

  /**
   * Lifts the character onto a step just ahead. Havok's own step-up rejects steps at walking
   * speed with a 60 Hz step (its forward sweep is too short for the rounded capsule to land), so
   * this checks the ground in front and raises the capsule onto a flat top within step height.
   */
  private stepUp(vx: number, vz: number): boolean {
    const speed = Math.hypot(vx, vz);
    if (speed < STEP_MIN_SPEED) return false;
    const direction = { x: vx / speed, z: vz / speed };
    const reach = PLAYER_CONFIG.capsuleRadius + STEP_LOOKAHEAD + speed * DT;
    // Walkable slopes can carry the ground this far above or below the feet within reach.
    const slopeRange = (reach + STEP_PROFILE_SPACING) * MAX_SLOPE_TAN;
    const position = this.controller.getPosition();
    const foot = this.footY();
    const sample = (d: number) =>
      this.probeDown(
        position.x + direction.x * d,
        position.z + direction.z * d,
        foot + PLAYER_CONFIG.maxStepHeight + slopeRange + 0.05,
        foot - slopeRange - 0.05,
      );
    const rise = findStepUp(foot, sample, direction, reach, PLAYER_CONFIG);
    if (rise === null) return false;
    // Don't lift into a ceiling.
    const head = position.y + PLAYER_CONFIG.capsuleHeight / 2;
    const lift = rise + this.controller.keepDistance + STEP_CLEARANCE_MARGIN;
    if (this.probeUp(position.x, position.z, head, head + lift)) return false;
    this.controller.setPosition(position.add(new Vector3(0, lift, 0)));
    this.stepHover = STEP_HOVER_STEPS;
    return true;
  }

  /** Drops the character onto ground just below after walking off a small ledge. */
  private snapDown(): boolean {
    const position = this.controller.getPosition();
    const foot = this.footY();
    const probe = this.probeDown(
      position.x,
      position.z,
      foot + 0.05,
      foot - PLAYER_CONFIG.maxStepHeight - 0.05,
    );
    const drop = snapDownDistance(foot, probe, PLAYER_CONFIG);
    // Land at the controller's own clearance, as settle() does.
    const { keepDistance } = this.controller;
    if (drop === null || drop <= keepDistance) return false;
    this.controller.setPosition(position.subtract(new Vector3(0, drop - keepDistance, 0)));
    return true;
  }

  /** Lowers a supported character that stopped above flat ground onto its normal clearance. */
  private settle(): void {
    const position = this.controller.getPosition();
    const foot = this.footY();
    const probe = this.probeDown(position.x, position.z, foot + 0.05, foot - 0.3);
    const { keepDistance, keepContactTolerance } = this.controller;
    // Havok only reports support within keepDistance + keepContactTolerance of a surface.
    const drop = settleDistance(
      foot,
      probe,
      keepDistance,
      keepDistance + keepContactTolerance + 0.01,
      this.settling,
    );
    this.settling = drop !== null;
    // Ease down over a few steps rather than popping: a climb can leave the feet a few
    // centimetres high, at the edge of Havok's support range.
    if (drop !== null) {
      const step = Math.min(drop, SETTLE_MAX_PER_STEP);
      this.controller.setPosition(position.subtract(new Vector3(0, step, 0)));
    }
  }

  private probeUp(x: number, z: number, fromY: number, toY: number): boolean {
    this.rayFrom.set(x, fromY, z);
    this.rayTo.set(x, toY, z);
    this.ray.reset();
    this.physics.raycast(this.rayFrom, this.rayTo, this.ray, {
      collideWith: COLLISION_LAYER.WORLD,
    });
    return this.ray.hasHit;
  }

  private respawn(): void {
    this.controller.setPosition(this.spawn);
    this.controller.setVelocity(Vector3.Zero());
    this.current.copyFrom(this.spawn);
    this.previous.copyFrom(this.spawn);
    this.jumpTimers = NO_JUMP_TIMERS;
    this.wasGrounded = false;
    this.rising = false;
    this.stepHover = 0;
    this.settling = false;
  }
}
