import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import type { Scene } from '@babylonjs/core/scene';
import { PALETTE, PLAYER_CONFIG, type PaletteKey } from '@schedule-ii/game-data';
import { degToRad } from '@schedule-ii/shared';
import { COLLISION_LAYER } from '../engine/physics';

/**
 * A movement test course until the starter neighborhood (phase 3) replaces it. Each feature
 * exercises one rule: a curb under the step height, a ledge that needs a jump, stairs, a walkable
 * ramp, a ramp too steep to climb, crates, and a tall wall to back the camera into.
 */
export const YARD_SIZE = 60;
export const SPAWN_POINT = new Vector3(0, 0, -4);

interface BoxSpec {
  name: string;
  /** Width (x), height (y), depth (z) in meters. */
  size: [number, number, number];
  /** Center position. */
  at: [number, number, number];
  /** Tilt around X in degrees, for ramps. */
  tiltX?: number;
  color: PaletteKey;
  shade?: number;
  /** Rendered. Default true; false makes an invisible collider. */
  visible?: boolean;
  /** Collides. Default true; false makes decoration only. */
  solid?: boolean;
}

export interface TestYard {
  /** Static meshes that cast shadows. */
  shadowCasters: Mesh[];
  ground: Mesh;
  dispose(): void;
}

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

function addStatic(mesh: Mesh, scene: Scene): PhysicsAggregate {
  const aggregate = new PhysicsAggregate(mesh, PhysicsShapeType.BOX, { mass: 0 }, scene);
  aggregate.shape.filterMembershipMask = COLLISION_LAYER.WORLD;
  return aggregate;
}

export function createTestYard(scene: Scene): TestYard {
  const disposables: { dispose(): void }[] = [];
  const materials = new Map<string, StandardMaterial>();
  const material = (color: PaletteKey, shade = 1): StandardMaterial => {
    const key = `${color}:${shade}`;
    let mat = materials.get(key);
    if (!mat) {
      mat = new StandardMaterial(`yard-${key}`, scene);
      mat.diffuseColor = Color3.FromHexString(PALETTE[color].hex).scale(shade);
      mat.specularColor = Color3.Black();
      materials.set(key, mat);
      disposables.push(mat);
    }
    return mat;
  };

  // The ground is a thick box so fast falls can't tunnel through it.
  const ground = CreateBox('ground', { width: YARD_SIZE, height: 1, depth: YARD_SIZE }, scene);
  ground.position.y = -0.5;
  const groundMat = new StandardMaterial('yard-ground', scene);
  groundMat.diffuseTexture = checkerTexture(scene);
  groundMat.specularColor = Color3.Black();
  ground.material = groundMat;
  ground.receiveShadows = true;
  disposables.push(ground, groundMat, addStatic(ground, scene));

  const shadowCasters: Mesh[] = [];
  for (const spec of layout()) {
    const [width, height, depth] = spec.size;
    const mesh = CreateBox(spec.name, { width, height, depth }, scene);
    mesh.position.set(...spec.at);
    if (spec.tiltX) mesh.rotation.x = degToRad(spec.tiltX);
    disposables.push(mesh);
    if (spec.visible === false) {
      mesh.isVisible = false;
    } else {
      mesh.material = material(spec.color, spec.shade);
      mesh.receiveShadows = true;
      shadowCasters.push(mesh);
    }
    if (spec.solid !== false) disposables.push(addStatic(mesh, scene));
  }

  return {
    shadowCasters,
    ground,
    dispose: () => {
      for (const d of disposables.reverse()) d.dispose();
    },
  };
}
