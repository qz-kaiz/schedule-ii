/**
 * Feel knobs for the player character and camera. Distances are meters, speeds m/s, times ms.
 * Starting values aim for snappy, forgiving arcade movement; tune them in playtests.
 */
export const PLAYER_CONFIG = {
  /** Player movement runs at a fixed rate (doc §15: "Player movement 60 Hz"). */
  fixedStepHz: 60,
  /** Max fixed steps per frame before dropping time, so a background tab can't stall. */
  maxStepsPerFrame: 8,

  /** Collision capsule. Height is end to end, so the character stands 1.8 m tall. */
  capsuleHeight: 1.8,
  capsuleRadius: 0.35,

  walkSpeed: 4.2,
  sprintSpeed: 7.5,
  /** How fast speed builds towards the target while there is input. */
  groundAcceleration: 35,
  /** How fast the character stops once input is released. Higher feels more responsive. */
  groundDeceleration: 45,
  /** Steering while airborne, kept low so jumps commit but can be corrected. */
  airAcceleration: 10,

  /** Stronger than real gravity (9.81) for a snappier, arcade jump. */
  gravity: 22,
  /** Apex height of a standing jump. */
  jumpHeight: 1.1,
  terminalFallSpeed: 30,
  /** A jump pressed this soon after walking off a ledge still counts. */
  coyoteTimeMs: 100,
  /** A jump pressed this soon before landing fires on landing. */
  jumpBufferMs: 120,

  /** Steepest walkable slope. */
  maxSlopeDegrees: 50,
  /** Curbs and stairs up to this height are climbed without jumping. */
  maxStepHeight: 0.35,

  /** How quickly the body turns to face its movement, in radians per second. */
  turnSpeed: 14,
} as const;

export const CAMERA_CONFIG = {
  /** Doc §13: a 65–75° field of view. Vertical FOV, in degrees. */
  fovDegrees: 70,
  /** Point the camera orbits, above the character's feet: roughly the shoulders. */
  targetHeight: 1.45,
  /** Optional over-the-shoulder offset to the right. 0 keeps the character centered. */
  shoulderOffset: 0,

  defaultDistance: 6,
  minDistance: 2,
  maxDistance: 12,
  /** Meters per mouse-wheel notch. */
  zoomStep: 0.8,

  /** Pitch limits in degrees: negative looks up from below, positive looks down from above. */
  minPitchDegrees: -20,
  maxPitchDegrees: 75,
  defaultPitchDegrees: 18,
  /** Radians of rotation per pixel of mouse movement. */
  mouseSensitivity: 0.0025,

  /** Exponential smoothing rates (higher = snappier). */
  followSharpness: 18,
  zoomSharpness: 12,
  /** How quickly the camera eases back out after a wall stops blocking it. */
  collisionReleaseSharpness: 6,
  /** Gap kept between the camera and any wall it backs into. */
  collisionPadding: 0.25,
  /** Closest the camera may be pushed by a wall. */
  collisionMinDistance: 0.4,

  /** The avatar fades out as the camera comes closer than this, fully hidden at `fadeEnd`. */
  fadeStart: 1.4,
  fadeEnd: 0.6,
} as const;

/** Physical key codes (layout-independent `KeyboardEvent.code`) for each action. Doc §13. */
export const KEY_BINDINGS = {
  moveForward: ['KeyW', 'ArrowUp'],
  moveBack: ['KeyS', 'ArrowDown'],
  moveLeft: ['KeyA', 'ArrowLeft'],
  moveRight: ['KeyD', 'ArrowRight'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  jump: ['Space'],
  interact: ['KeyE'],
  vehicle: ['KeyF'],
  buildMode: ['KeyB'],
  inventory: ['Tab'],
  map: ['KeyM'],
  phone: ['KeyP'],
} as const satisfies Record<string, readonly string[]>;

export type InputAction = keyof typeof KEY_BINDINGS;
