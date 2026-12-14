import { clamp, damp, degToRad, wrapAngle } from '@schedule-ii/shared';
import type { CAMERA_CONFIG } from '@schedule-ii/game-data';
import { forwardFromYaw, type Vec3 } from '../player/movement';

/** Pure third-person camera rules, kept apart from Babylon so they can be unit-tested. */
export type CameraTuning = typeof CAMERA_CONFIG;

export interface Orbit {
  /** Radians. 0 looks along +Z. */
  yaw: number;
  /** Radians. Positive looks down at the character from above. */
  pitch: number;
}

/** Camera position relative to the orbit target, `distance` back along the view direction. */
export function orbitOffset(orbit: Orbit, distance: number): Vec3 {
  const f = forwardFromYaw(orbit.yaw);
  const horizontal = Math.cos(orbit.pitch) * distance;
  return { x: -f.x * horizontal, y: Math.sin(orbit.pitch) * distance, z: -f.z * horizontal };
}

/** Applies a mouse movement in pixels. Moving right turns right; moving up looks up. */
export function applyLook(
  orbit: Orbit,
  dxPixels: number,
  dyPixels: number,
  tuning: Pick<CameraTuning, 'mouseSensitivity' | 'minPitchDegrees' | 'maxPitchDegrees'>,
): Orbit {
  return {
    yaw: wrapAngle(orbit.yaw + dxPixels * tuning.mouseSensitivity),
    pitch: clamp(
      orbit.pitch + dyPixels * tuning.mouseSensitivity,
      degToRad(tuning.minPitchDegrees),
      degToRad(tuning.maxPitchDegrees),
    ),
  };
}

/** Zoom target after `notches` wheel steps (positive zooms out). */
export function applyZoom(
  distance: number,
  notches: number,
  tuning: Pick<CameraTuning, 'zoomStep' | 'minDistance' | 'maxDistance'>,
): number {
  return clamp(distance + notches * tuning.zoomStep, tuning.minDistance, tuning.maxDistance);
}

/**
 * The distance to place the camera this frame. `wanted` is the zoom distance; `blockedAt` is how
 * far from the target a wall cuts the view, or null if nothing does. The camera snaps in at once
 * so it never shows the inside of a wall, then eases back out once the wall is gone so it
 * doesn't pop.
 */
export function resolveDistance(
  current: number,
  wanted: number,
  blockedAt: number | null,
  dt: number,
  tuning: Pick<CameraTuning, 'collisionPadding' | 'collisionReleaseSharpness'>,
): number {
  // Even the closest user zoom must yield to a hit. If there is no room for the
  // padding, the orbit target is the last safe position.
  const allowed =
    blockedAt === null
      ? wanted
      : Math.min(wanted, Math.max(0, blockedAt - tuning.collisionPadding));
  if (allowed <= current) return allowed;
  return damp(current, allowed, tuning.collisionReleaseSharpness, dt);
}

/** Avatar opacity for a camera distance: 1 normally, fading to 0 as the camera closes in. */
export function avatarOpacity(
  distance: number,
  tuning: Pick<CameraTuning, 'fadeStart' | 'fadeEnd'>,
): number {
  return clamp((distance - tuning.fadeEnd) / (tuning.fadeStart - tuning.fadeEnd), 0, 1);
}
