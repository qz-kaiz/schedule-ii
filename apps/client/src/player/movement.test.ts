import { PLAYER_CONFIG } from '@schedule-ii/game-data';
import { describe, expect, it } from 'vitest';
import { actionForCode, moveIntent, type MoveIntent } from './input';
import {
  NO_JUMP_TIMERS,
  alongSurface,
  approach,
  groundVelocity,
  planeRise,
  settleDistance,
  cameraRelativeDirection,
  jumpSpeed,
  snapDownDistance,
  findStepUp,
  nextVelocity,
  stepJump,
  yawOf,
  type MotorInput,
} from './movement';

const UP = { x: 0, y: 1, z: 0 };
const STILL: MoveIntent = { x: 0, z: 0, sprint: false };
const FORWARD: MoveIntent = { x: 0, z: 1, sprint: false };
const DT = 1 / PLAYER_CONFIG.fixedStepHz;

function motor(overrides: Partial<MotorInput> = {}): MotorInput {
  return {
    velocity: { x: 0, y: 0, z: 0 },
    intent: STILL,
    cameraYaw: 0,
    grounded: true,
    surfaceNormal: UP,
    jump: false,
    ...overrides,
  };
}

/** Runs the motor for `seconds` with the same input, feeding velocity back in. */
function run(seconds: number, input: Partial<MotorInput>) {
  let velocity = input.velocity ?? { x: 0, y: 0, z: 0 };
  for (let t = 0; t < Math.round(seconds / DT); t++) {
    velocity = nextVelocity(motor({ ...input, velocity }), DT, PLAYER_CONFIG);
  }
  return velocity;
}

describe('input', () => {
  it('maps physical keys to actions', () => {
    expect(actionForCode('KeyW')).toBe('moveForward');
    expect(actionForCode('ArrowUp')).toBe('moveForward');
    expect(actionForCode('Space')).toBe('jump');
    expect(actionForCode('KeyQ')).toBeUndefined();
  });

  it('cancels opposite keys and normalizes diagonals', () => {
    expect(moveIntent(new Set(['moveForward', 'moveBack']))).toEqual({ x: 0, z: 0, sprint: false });
    const diagonal = moveIntent(new Set(['moveForward', 'moveRight', 'sprint']));
    expect(Math.hypot(diagonal.x, diagonal.z)).toBeCloseTo(1);
    expect(diagonal.sprint).toBe(true);
  });
});

describe('camera-relative movement', () => {
  it('moves along where the camera looks', () => {
    expect(cameraRelativeDirection(FORWARD, 0)).toEqual({ x: 0, z: 1 });
    const turned = cameraRelativeDirection(FORWARD, Math.PI / 2);
    expect(turned.x).toBeCloseTo(1);
    expect(turned.z).toBeCloseTo(0);
    // D strafes to the camera's right: +X when looking along +Z.
    expect(cameraRelativeDirection({ x: 1, z: 0, sprint: false }, 0).x).toBeCloseTo(1);
  });

  it('faces the direction of travel', () => {
    expect(yawOf({ x: 0, z: 1 })).toBeCloseTo(0);
    expect(yawOf({ x: 1, z: 0 })).toBeCloseTo(Math.PI / 2);
  });
});

describe('approach', () => {
  it('changes speed at a fixed rate and lands exactly on the target', () => {
    expect(approach({ x: 0, z: 0 }, { x: 0, z: 10 }, 20, 0.1)).toEqual({ x: 0, z: 2 });
    expect(approach({ x: 0, z: 9.5 }, { x: 0, z: 10 }, 20, 0.1)).toEqual({ x: 0, z: 10 });
  });
});

describe('nextVelocity', () => {
  it('reaches walking and sprinting speed quickly, then holds it', () => {
    const walk = run(0.5, { intent: FORWARD });
    expect(walk.z).toBeCloseTo(PLAYER_CONFIG.walkSpeed);
    const sprint = run(0.5, { intent: { ...FORWARD, sprint: true } });
    expect(sprint.z).toBeCloseTo(PLAYER_CONFIG.sprintSpeed);
  });

  it('stops within a fraction of a second when keys are released', () => {
    const v = run(0.25, { velocity: { x: 0, y: 0, z: PLAYER_CONFIG.sprintSpeed } });
    expect(Math.hypot(v.x, v.z)).toBe(0);
  });

  it('keeps ground speed when walking up a slope', () => {
    const slope = { x: 0, y: Math.cos(0.4), z: -Math.sin(0.4) }; // rises towards +Z
    const v = run(1, { intent: FORWARD, surfaceNormal: slope });
    expect(Math.hypot(v.x, v.y, v.z)).toBeCloseTo(PLAYER_CONFIG.walkSpeed);
    expect(v.y).toBeGreaterThan(0);
  });

  it('jumps to the configured height', () => {
    const v = nextVelocity(motor({ jump: true }), DT, PLAYER_CONFIG);
    expect(v.y).toBeCloseTo(jumpSpeed(PLAYER_CONFIG.gravity, PLAYER_CONFIG.jumpHeight));
    // Apex of v²/2g equals jumpHeight.
    expect((v.y * v.y) / (2 * PLAYER_CONFIG.gravity)).toBeCloseTo(PLAYER_CONFIG.jumpHeight);
  });

  it('falls under gravity up to terminal speed', () => {
    const v = run(10, { grounded: false });
    expect(v.y).toBe(-PLAYER_CONFIG.terminalFallSpeed);
  });

  it('keeps momentum in the air without input, but can steer', () => {
    const running = { x: 0, y: 3, z: PLAYER_CONFIG.sprintSpeed };
    const coast = nextVelocity(motor({ grounded: false, velocity: running }), DT, PLAYER_CONFIG);
    expect(coast.z).toBe(PLAYER_CONFIG.sprintSpeed);
    const steer = nextVelocity(
      motor({ grounded: false, velocity: running, intent: { x: 1, z: 0, sprint: false } }),
      DT,
      PLAYER_CONFIG,
    );
    expect(steer.x).toBeGreaterThan(0);
    expect(steer.x).toBeLessThan(1); // air control is gentle
  });
});

describe('alongSurface', () => {
  it('is a no-op on flat ground and tilts on slopes', () => {
    expect(alongSurface({ x: 3, z: 4 }, UP)).toEqual({ x: 3, y: 0, z: 4 });
    const downhill = alongSurface({ x: 0, z: 1 }, { x: 0, y: Math.SQRT1_2, z: Math.SQRT1_2 });
    expect(downhill.y).toBeLessThan(0);
    expect(Math.hypot(downhill.x, downhill.y, downhill.z)).toBeCloseTo(1);
  });
});

describe('stepJump', () => {
  const tuning = PLAYER_CONFIG;
  const stepMs = 1000 / PLAYER_CONFIG.fixedStepHz;

  it('jumps once per press', () => {
    let state = stepJump(NO_JUMP_TIMERS, { grounded: true, jumpPressed: true }, stepMs, tuning);
    expect(state.jump).toBe(true);
    state = stepJump(state.timers, { grounded: true, jumpPressed: false }, stepMs, tuning);
    expect(state.jump).toBe(false);
  });

  it('buffers a press made just before landing', () => {
    let state = stepJump(NO_JUMP_TIMERS, { grounded: false, jumpPressed: true }, stepMs, tuning);
    expect(state.jump).toBe(false);
    state = stepJump(state.timers, { grounded: false, jumpPressed: false }, stepMs, tuning);
    state = stepJump(state.timers, { grounded: true, jumpPressed: false }, stepMs, tuning);
    expect(state.jump).toBe(true);
  });

  it('forgets a press made long before landing', () => {
    let state = stepJump(NO_JUMP_TIMERS, { grounded: false, jumpPressed: true }, stepMs, tuning);
    for (let t = 0; t < tuning.jumpBufferMs / stepMs + 1; t++) {
      state = stepJump(state.timers, { grounded: false, jumpPressed: false }, stepMs, tuning);
    }
    state = stepJump(state.timers, { grounded: true, jumpPressed: false }, stepMs, tuning);
    expect(state.jump).toBe(false);
  });

  it('allows a jump just after walking off a ledge, but not long after', () => {
    const grounded = stepJump(
      NO_JUMP_TIMERS,
      { grounded: true, jumpPressed: false },
      stepMs,
      tuning,
    );
    const early = stepJump(grounded.timers, { grounded: false, jumpPressed: true }, stepMs, tuning);
    expect(early.jump).toBe(true);

    let late = grounded;
    for (let t = 0; t < tuning.coyoteTimeMs / stepMs + 1; t++) {
      late = stepJump(late.timers, { grounded: false, jumpPressed: false }, stepMs, tuning);
    }
    expect(stepJump(late.timers, { grounded: false, jumpPressed: true }, stepMs, tuning).jump).toBe(
      false,
    );
  });
});

describe('step assist', () => {
  const flat = (y: number) => ({ y, normalY: 1 });

  it('snaps down small drops onto walkable ground, but lets real drops fall', () => {
    expect(snapDownDistance(1, flat(0.75), PLAYER_CONFIG)).toBeCloseTo(0.25);
    expect(snapDownDistance(1, { y: 0.8, normalY: Math.cos(0.35) }, PLAYER_CONFIG)).toBeCloseTo(
      0.2,
    );
    expect(snapDownDistance(1, flat(0), PLAYER_CONFIG)).toBeNull();
    expect(snapDownDistance(1, { y: 0.9, normalY: 0.2 }, PLAYER_CONFIG)).toBeNull();
    expect(snapDownDistance(1, null, PLAYER_CONFIG)).toBeNull();
  });
});

describe('ground speed on slopes', () => {
  const slope = (degrees: number) => {
    const a = (degrees * Math.PI) / 180;
    // Rises toward +Z.
    return { x: 0, y: Math.cos(a), z: -Math.sin(a) };
  };

  it('reaches full sprint speed along a steep walkable slope', () => {
    const normal = slope(29);
    let velocity = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < 120; i++) {
      velocity = nextVelocity(
        {
          velocity,
          intent: { x: 0, z: 1, sprint: true },
          cameraYaw: 0,
          grounded: true,
          surfaceNormal: normal,
          jump: false,
        },
        1 / 60,
        PLAYER_CONFIG,
      );
    }
    expect(Math.hypot(velocity.x, velocity.y, velocity.z)).toBeCloseTo(
      PLAYER_CONFIG.sprintSpeed,
      5,
    );
  });

  it('recovers in-plane speed but never turns a landing fall into ground speed', () => {
    const normal = slope(30);
    const along = { x: 0, y: 2 * Math.sin(Math.PI / 6), z: 2 * Math.cos(Math.PI / 6) };
    expect(
      Math.hypot(groundVelocity(along, normal).x, groundVelocity(along, normal).z),
    ).toBeCloseTo(2);
    const landing = { x: 0, y: -8, z: 1 };
    expect(groundVelocity(landing, normal)).toEqual({ x: 0, z: 1 });
    expect(groundVelocity({ x: 1, y: 0, z: 2 }, { x: 0, y: 1, z: 0 })).toEqual({ x: 1, z: 2 });
  });
});

describe('ramp crests and landing settle', () => {
  const flat = (y: number) => ({ y, normalY: 1 });

  it('measures how much higher a slope is ahead', () => {
    const a = (20 * Math.PI) / 180;
    const normal = { x: 0, y: Math.cos(a), z: -Math.sin(a) };
    expect(planeRise(normal, 0, 0.5)).toBeCloseTo(0.5 * Math.tan(a));
    expect(planeRise(normal, 0, -0.5)).toBeCloseTo(-0.5 * Math.tan(a));
    expect(planeRise({ x: 0, y: 1, z: 0 }, 3, 4)).toBeCloseTo(0);
  });

  it('settles a hovering landing down to the clearance on flat ground only', () => {
    expect(settleDistance(0.15, flat(0), 0.05, 0.16)).toBeCloseTo(0.1);
    expect(settleDistance(0.06, flat(0), 0.05, 0.16)).toBeNull();
    expect(settleDistance(0.15, { y: 0, normalY: 0.9 }, 0.05, 0.16)).toBeNull();
    expect(settleDistance(0.15, null, 0.05, 0.16)).toBeNull();
  });

  it('never settles beyond the support range, so a capsule on a curb edge stays up', () => {
    // Resting on a 0.21 m curb's edge while the ray under the center hits the floor.
    expect(settleDistance(0.23, flat(0), 0.05, 0.16)).toBeNull();
  });
});

describe('step detection along the ground ahead', () => {
  const FORWARD = { x: 0, z: 1 };
  const REACH = 0.5;
  const UP = { x: 0, y: 1, z: 0 };
  const tan = (degrees: number) => Math.tan((degrees * Math.PI) / 180);
  /** Ground along +Z: a height function, the slope (degrees, rising toward +Z) there, and gaps. */
  const ground =
    (
      height: (d: number) => number,
      slope: (d: number) => number = () => 0,
      gap?: [number, number],
    ) =>
    (d: number) => {
      if (gap && d > gap[0] && d < gap[1]) return null;
      const a = (slope(d) * Math.PI) / 180;
      const normal = slope(d) === 0 ? UP : { x: 0, y: Math.cos(a), z: -Math.sin(a) };
      return { y: height(d), normalY: normal.y, normal };
    };
  const find = (sampler: ReturnType<typeof ground>, foot = 0) =>
    findStepUp(foot, sampler, FORWARD, REACH, PLAYER_CONFIG);
  const step = (at: number, rise: number) => (d: number) => (d >= at ? rise : 0);

  it('climbs a curb or stair on flat ground, up to the step height', () => {
    expect(find(ground(step(0.37, 0.21)))).toBeCloseTo(0.21);
    const max = PLAYER_CONFIG.maxStepHeight;
    expect(find(ground(step(0.37, max)))).toBeCloseTo(max);
    // Physics hits are single precision: a step at the limit can read a hair over it.
    expect(find(ground(step(0.37, max + 2.4e-8)))).toBeCloseTo(max);
  });

  it('leaves flat ground, walls, lips and ramp starts to the physics', () => {
    expect(find(ground(() => 0))).toBeNull();
    expect(find(ground(step(0.37, PLAYER_CONFIG.maxStepHeight + 0.02)))).toBeNull();
    expect(find(ground(step(0.37, 0.02)))).toBeNull();
    const rampStart = 0.25;
    expect(
      find(
        ground(
          (d) => Math.max(0, d - rampStart) * tan(40),
          (d) => (d > rampStart ? 40 : 0),
        ),
      ),
    ).toBeNull();
  });

  it('walks over a ramp crest instead of stepping onto the platform', () => {
    const crest = 0.25;
    expect(
      find(
        ground(
          (d) => Math.min(d, crest) * tan(20),
          (d) => (d < crest ? 20 : 0),
        ),
      ),
    ).toBeNull();
  });

  it('climbs a step at the top of a steep walkable ramp', () => {
    // 42° ramp ending 0.32 m ahead at a 0.20 m step: the slope alone rises past the step height.
    const edge = 0.32;
    const height = (d: number) => Math.min(d, edge) * tan(42) + (d > edge ? 0.2 : 0);
    expect(find(ground(height, (d) => (d <= edge ? 42 : 0)))).toBeCloseTo(edge * tan(42) + 0.2, 2);
  });

  it('measures a riser at its edge, so a ledge atop a ramp still blocks', () => {
    // 42° ramp ending 0.415 m ahead at a 0.42 m ledge, between two rays.
    const edge = 0.415;
    const height = (d: number) => Math.min(d, edge) * tan(42) + (d > edge ? 0.42 : 0);
    expect(find(ground(height, (d) => (d <= edge ? 42 : 0)))).toBeNull();
  });

  it('stops at ground too steep to walk', () => {
    // 60° ramp for 0.3 m, then a 0.23 m step: the slope itself is the obstacle.
    const height = (d: number) => Math.min(d, 0.3) * tan(60) + (d > 0.3 ? 0.23 : 0);
    expect(find(ground(height, (d) => (d < 0.3 ? 60 : 0)))).toBeNull();
  });

  it('measures a step after a downhill ramp by its own riser', () => {
    // 15° descent for 0.2 m, level ground, then a 0.34 m step whose top is 0.29 m above the feet.
    const height = (d: number) => -Math.min(d, 0.2) * tan(15) + (d >= 0.45 ? 0.34 : 0);
    expect(find(ground(height, (d) => (d < 0.2 ? -15 : 0)))).toBeCloseTo(-0.2 * tan(15) + 0.34);
  });

  it('blocks a ledge taller than a step even after an uphill ramp', () => {
    const height = (d: number) => Math.min(d, 0.1) * tan(10) + (d >= 0.45 ? 0.43 : 0);
    expect(find(ground(height, (d) => (d < 0.1 ? 10 : 0)))).toBeNull();
  });

  it('looks past a step already climbed to the next one', () => {
    // Lifted onto a 0.25 m step whose edge is just ahead; the next riser is 0.35 m further on.
    const height = (d: number) => (d >= 0.45 ? 0.5 : d >= 0.1 ? 0.25 : 0);
    const foot = 0.25 + 0.06;
    expect(find(ground(height), foot)).toBeCloseTo(0.5 - foot);
  });

  it('never lifts onto a top that is still below the feet', () => {
    const height = (d: number) => -Math.min(d, 0.3) * tan(30) + (d >= 0.35 ? 0.1 : 0);
    expect(find(ground(height, (d) => (d < 0.3 ? -30 : 0)))).toBeNull();
  });

  it('bridges a missed ray instead of losing the step behind it', () => {
    // A seam swallows the ray just before a 0.28 m curb.
    expect(find(ground(step(0.35, 0.28), () => 0, [0.25, 0.34]))).toBeCloseTo(0.28);
    expect(findStepUp(0, () => null, FORWARD, REACH, PLAYER_CONFIG)).toBeNull();
  });

  it('bridges a seam whose ray hits lower ground instead of nothing', () => {
    // A 0.1 m gap down to 0.2 m below, just before a 0.28 m curb.
    const height = (d: number) => (d >= 0.35 ? 0.28 : d > 0.25 ? -0.2 : 0);
    expect(find(ground(height))).toBeCloseTo(0.28);
  });

  it('does not carry a ramp across a dip to shrink the ledge behind it', () => {
    // 42° ramp to 0.35 m, its box's slanted end face just below the slope, then a 0.42 m ledge.
    const top = 0.35 * tan(42);
    const height = (d: number) =>
      d <= 0.35 ? d * tan(42) : d < 0.48 ? top - (d - 0.35) * 1.1 : top + 0.42;
    const slope = (d: number) => (d <= 0.35 ? 42 : d < 0.48 ? -48 : 0);
    expect(find(ground(height, slope))).toBeNull();
  });

  it('measures from the new floor after a real drop, like the top of a staircase down', () => {
    // A 0.25 m drop 0.05 m ahead, then flat for longer than a seam, then a 0.2 m step.
    const height = (d: number) => (d >= 0.45 ? -0.05 : d > 0.05 ? -0.25 : 0);
    expect(find(ground(height))).toBeNull(); // its top is still below the feet
    const longer = (d: number) => (d >= 0.45 ? 0.1 : d > 0.05 ? -0.25 : 0);
    // 0.35 m riser from the lower floor, at the limit: climbed onto a top 0.1 m up.
    expect(find(ground(longer))).toBeCloseTo(0.1);
  });
});

describe('landing settle', () => {
  const flat = (y: number) => ({ y, normalY: 1 });

  it('starts past the slack, then finishes the last few millimetres', () => {
    expect(settleDistance(0.067, flat(0), 0.05, 0.16)).toBeNull();
    expect(settleDistance(0.067, flat(0), 0.05, 0.16, true)).toBeCloseTo(0.017);
    expect(settleDistance(0.051, flat(0), 0.05, 0.16, true)).toBeNull();
  });
});
