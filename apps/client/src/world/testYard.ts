import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { PALETTE, PLAYER_CONFIG } from '@schedule-ii/game-data';
import { degToRad } from '@schedule-ii/shared';
import { buildWorld, type BoxSpec } from './buildWorld';

/**
 * Movement test course available at ?world=yard. Each feature
 * exercises one rule: a curb under the step height, a ledge that needs a jump, stairs, a walkable
 * ramp, a ramp too steep to climb, crates, and a tall wall to back the camera into.
 */
export const YARD_SIZE = 60;
export const SPAWN_POINT = new Vector3(0, 0, -4);

/** A walkable ramp rising `rise` meters at `degrees`, starting at `zStart` going +Z. */
function ramp(name: string, x: number, zStart: number, rise: number, degrees: number): BoxSpec {
  const thickness = 0.3;
  const length = rise / Math.sin(degToRad(degrees));
  const run = Math.cos(degToRad(degrees)) * length;
  return {
    name,
    size: [3, thickness, length],
    at: [x, rise / 2 - (thickness / 2) * Math.cos(degToRad(degrees)), zStart + run / 2],
    tiltX: -degrees,
    color: 'goldenYellow',
    shade: 0.85,
  };
}

function layout(): BoxSpec[] {
  const half = YARD_SIZE / 2;
  const wallHeight = 3;
  const stepRise = 0.25;
  const stepDepth = 0.45;
  const stairStartZ = 6 - stepDepth / 2;
  // Steps are decoration: a capsule rocks on their edges and loses speed. Collision is an
  // invisible ramp through the step nosings, as in most games.
  const steps: BoxSpec[] = Array.from({ length: 8 }, (_, i) => ({
    name: `stair-${i}`,
    size: [3, stepRise * (i + 1), stepDepth],
    at: [-10, (stepRise * (i + 1)) / 2, 6 + i * stepDepth],
    color: 'warmIvory',
    shade: 0.8 - i * 0.03,
    // The top step is flush with the platform and fills the gap between ramp and platform.
    solid: i === 7,
  }));
  const stairAngle = Math.atan2(stepRise, stepDepth) * (180 / Math.PI);
  const stairCollider: BoxSpec = {
    ...ramp('stair-collider', -10, stairStartZ - stepDepth, 2, stairAngle),
    visible: false,
  };

  return [
    // Perimeter.
    {
      name: 'wall-n',
      size: [YARD_SIZE, wallHeight, 1],
      at: [0, wallHeight / 2, half],
      color: 'mutedViolet',
    },
    {
      name: 'wall-s',
      size: [YARD_SIZE, wallHeight, 1],
      at: [0, wallHeight / 2, -half],
      color: 'mutedViolet',
    },
    {
      name: 'wall-e',
      size: [1, wallHeight, YARD_SIZE],
      at: [half, wallHeight / 2, 0],
      color: 'mutedViolet',
    },
    {
      name: 'wall-w',
      size: [1, wallHeight, YARD_SIZE],
      at: [-half, wallHeight / 2, 0],
      color: 'mutedViolet',
    },

    // Climbed automatically: below the step height.
    {
      name: 'curb',
      size: [6, PLAYER_CONFIG.maxStepHeight * 0.6, 1],
      at: [0, (PLAYER_CONFIG.maxStepHeight * 0.6) / 2, 3],
      color: 'warmIvory',
      shade: 0.7,
    },
    // Needs a jump: above the step height, below the jump height.
    { name: 'ledge', size: [4, 0.8, 4], at: [6, 0.4, 6], color: 'sunsetOrange' },

    // Stairs up to a platform.
    ...steps,
    stairCollider,
    {
      name: 'stair-top',
      size: [3, 2, 3],
      at: [-10, 1, 6 + 8 * 0.45 + 1.3],
      color: 'warmIvory',
      shade: 0.55,
    },

    // A walkable ramp up to a platform, and one too steep to climb.
    ramp('ramp', -18, 4, 2, 20),
    {
      name: 'ramp-top',
      size: [3, 2, 4],
      at: [-18, 1, 4 + 2 / Math.tan(degToRad(20)) + 2],
      color: 'goldenYellow',
      shade: 0.6,
    },
    { ...ramp('ramp-steep', 14, 4, 2.5, 60), color: 'coralRed', shade: 0.85 },

    // Crates to walk around and jump on.
    { name: 'crate-1', size: [1, 1, 1], at: [-4, 0.5, 12], color: 'sunsetOrange', shade: 0.8 },
    { name: 'crate-2', size: [1, 1, 1], at: [-3, 0.5, 12.2], color: 'sunsetOrange', shade: 0.7 },
    { name: 'crate-3', size: [1, 1, 1], at: [-3.5, 1.5, 12.1], color: 'sunsetOrange', shade: 0.9 },

    // Tall wall to back the camera into.
    { name: 'camera-wall', size: [8, 4, 0.6], at: [0, 2, -14], color: 'mutedViolet', shade: 0.8 },
  ];
}

function checkerTexture(scene: Scene): DynamicTexture {
  const size = 256;
  const texture = new DynamicTexture('yard-checker', { width: size, height: size }, scene, true);
  const ctx = texture.getContext();
  const dark = Color3.FromHexString(PALETTE.emerald.hex).scale(0.45).toHexString();
  const light = Color3.FromHexString(PALETTE.emerald.hex).scale(0.55).toHexString();
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 2; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? dark : light;
      ctx.fillRect((x * size) / 2, (y * size) / 2, size / 2, size / 2);
    }
  }
  texture.update();
  // One checker square per meter.
  texture.uScale = YARD_SIZE / 2;
  texture.vScale = YARD_SIZE / 2;
  return texture;
}

export function createTestYard(scene: Scene) {
  return buildWorld(scene, layout(), {
    size: YARD_SIZE,
    top: 0,
    centerZ: 0,
    texture: checkerTexture(scene),
  });
}
