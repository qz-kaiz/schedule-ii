import { describe, expect, it } from 'vitest';
import { CAMERA_CONFIG, KEY_BINDINGS, PLAYER_CONFIG } from './player';

describe('player config', () => {
  it('has positive, ordered movement numbers', () => {
    const p = PLAYER_CONFIG;
    for (const value of Object.values(p)) expect(value).toBeGreaterThan(0);
    expect(p.sprintSpeed).toBeGreaterThan(p.walkSpeed);
    expect(p.groundAcceleration).toBeGreaterThan(p.airAcceleration);
    expect(p.capsuleHeight).toBeGreaterThan(2 * p.capsuleRadius);
    expect(Number.isInteger(p.maxStepsPerFrame)).toBe(true);
  });

  it('keeps steps climbable but not taller than half the character', () => {
    expect(PLAYER_CONFIG.maxStepHeight).toBeLessThan(PLAYER_CONFIG.capsuleHeight / 2);
    expect(PLAYER_CONFIG.maxSlopeDegrees).toBeGreaterThan(0);
    expect(PLAYER_CONFIG.maxSlopeDegrees).toBeLessThan(90);
  });

  it('can jump onto something higher than a step', () => {
    expect(PLAYER_CONFIG.jumpHeight).toBeGreaterThan(PLAYER_CONFIG.maxStepHeight);
  });
});

describe('camera config', () => {
  it('uses the field of view from the design doc', () => {
    expect(CAMERA_CONFIG.fovDegrees).toBeGreaterThanOrEqual(65);
    expect(CAMERA_CONFIG.fovDegrees).toBeLessThanOrEqual(75);
  });

  it('has ordered distance and pitch limits', () => {
    const c = CAMERA_CONFIG;
    expect(c.minDistance).toBeLessThan(c.defaultDistance);
    expect(c.defaultDistance).toBeLessThan(c.maxDistance);
    expect(c.collisionPadding).toBeGreaterThan(0);
    expect(c.collisionPadding).toBeLessThan(c.minDistance);
    expect(c.minPitchDegrees).toBeLessThan(c.defaultPitchDegrees);
    expect(c.defaultPitchDegrees).toBeLessThan(c.maxPitchDegrees);
    expect(c.maxPitchDegrees).toBeLessThan(90);
    expect(c.minPitchDegrees).toBeGreaterThan(-90);
  });

  it('fades the avatar only when the camera is closer than the zoom allows', () => {
    expect(CAMERA_CONFIG.fadeEnd).toBeLessThan(CAMERA_CONFIG.fadeStart);
    expect(CAMERA_CONFIG.fadeStart).toBeLessThanOrEqual(CAMERA_CONFIG.minDistance);
  });
});

describe('key bindings', () => {
  it('cover the doc controls without binding one key twice', () => {
    const codes = Object.values(KEY_BINDINGS).flat();
    expect(new Set(codes).size).toBe(codes.length);
    expect(KEY_BINDINGS.moveForward).toContain('KeyW');
    expect(KEY_BINDINGS.jump).toContain('Space');
    expect(KEY_BINDINGS.interact).toContain('KeyE');
  });
});
