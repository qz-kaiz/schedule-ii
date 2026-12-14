import { CAMERA_CONFIG } from '@schedule-ii/game-data';
import { degToRad } from '@schedule-ii/shared';
import { describe, expect, it } from 'vitest';
import { applyLook, applyZoom, avatarOpacity, orbitOffset, resolveDistance } from './cameraMath';

describe('orbitOffset', () => {
  it('sits behind and above the target', () => {
    const offset = orbitOffset({ yaw: 0, pitch: degToRad(30) }, 10);
    expect(offset.x).toBeCloseTo(0);
    expect(offset.y).toBeCloseTo(5);
    expect(offset.z).toBeCloseTo(-10 * Math.cos(degToRad(30)));
    expect(Math.hypot(offset.x, offset.y, offset.z)).toBeCloseTo(10);
  });
});

describe('applyLook', () => {
  it('turns right with the mouse and clamps pitch', () => {
    const turned = applyLook({ yaw: 0, pitch: 0 }, 100, 0, CAMERA_CONFIG);
    expect(turned.yaw).toBeCloseTo(100 * CAMERA_CONFIG.mouseSensitivity);
    const down = applyLook({ yaw: 0, pitch: 0 }, 0, 1e6, CAMERA_CONFIG);
    expect(down.pitch).toBeCloseTo(degToRad(CAMERA_CONFIG.maxPitchDegrees));
    const up = applyLook({ yaw: 0, pitch: 0 }, 0, -1e6, CAMERA_CONFIG);
    expect(up.pitch).toBeCloseTo(degToRad(CAMERA_CONFIG.minPitchDegrees));
  });

  it('keeps yaw wrapped after many turns', () => {
    const spun = applyLook({ yaw: 0, pitch: 0 }, 1e7, 0, CAMERA_CONFIG);
    expect(Math.abs(spun.yaw)).toBeLessThanOrEqual(Math.PI);
  });
});

describe('applyZoom', () => {
  it('zooms in steps within limits', () => {
    expect(applyZoom(6, 1, CAMERA_CONFIG)).toBeCloseTo(6 + CAMERA_CONFIG.zoomStep);
    expect(applyZoom(6, -100, CAMERA_CONFIG)).toBe(CAMERA_CONFIG.minDistance);
    expect(applyZoom(6, 100, CAMERA_CONFIG)).toBe(CAMERA_CONFIG.maxDistance);
  });
});

describe('resolveDistance', () => {
  it('snaps in front of a wall immediately', () => {
    expect(resolveDistance(6, 6, 3, 1 / 60, CAMERA_CONFIG)).toBeCloseTo(
      3 - CAMERA_CONFIG.collisionPadding,
    );
  });

  it.each([0, 0.1, 0.25, 0.38, 0.4])('keeps the eye on the near side of a hit at %s m', (hit) => {
    const distance = resolveDistance(6, 6, hit, 1 / 60, CAMERA_CONFIG);
    expect(distance).toBeGreaterThanOrEqual(0);
    expect(distance).toBeLessThanOrEqual(hit);
    expect(hit - distance).toBeCloseTo(Math.min(hit, CAMERA_CONFIG.collisionPadding));
    expect(avatarOpacity(distance, CAMERA_CONFIG)).toBe(0);
  });

  it('eases back out once the wall is gone', () => {
    const next = resolveDistance(0, 6, null, 1 / 60, CAMERA_CONFIG);
    expect(next).toBeGreaterThan(0);
    expect(next).toBeLessThan(6);
    let d = next;
    for (let i = 0; i < 300; i++) d = resolveDistance(d, 6, null, 1 / 60, CAMERA_CONFIG);
    expect(d).toBeCloseTo(6, 2);
  });

  it('follows zoom-in at once and ignores walls beyond the zoom distance', () => {
    expect(resolveDistance(6, 3, null, 1 / 60, CAMERA_CONFIG)).toBe(3);
    expect(resolveDistance(3, 3, 10, 1 / 60, CAMERA_CONFIG)).toBe(3);
  });
});

describe('avatarOpacity', () => {
  it('keeps the view clear when the doorway holds the camera just behind the player', () => {
    expect(avatarOpacity(1.2, CAMERA_CONFIG)).toBe(0);
  });

  it('fades the avatar as the camera closes in', () => {
    expect(avatarOpacity(CAMERA_CONFIG.minDistance, CAMERA_CONFIG)).toBe(1);
    expect(avatarOpacity(CAMERA_CONFIG.fadeEnd, CAMERA_CONFIG)).toBe(0);
    const mid = (CAMERA_CONFIG.fadeStart + CAMERA_CONFIG.fadeEnd) / 2;
    expect(avatarOpacity(mid, CAMERA_CONFIG)).toBeCloseTo(0.5);
  });
});
