import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';

import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import type { Scene } from '@babylonjs/core/scene';
import { PALETTE, type PaletteKey } from '@schedule-ii/game-data';
import { degToRad } from '@schedule-ii/shared';
import { COLLISION_LAYER } from '../engine/physics';

export interface BoxSpec {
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
  solid?: boolean | 'camera';
}

export interface StaticWorld {
  /** Static meshes that cast shadows. */
  shadowCasters: Mesh[];
  ground: Mesh;
  dispose(): void;
}

function addStatic(mesh: Mesh, scene: Scene, cameraOnly = false): PhysicsAggregate {
  const aggregate = new PhysicsAggregate(mesh, PhysicsShapeType.BOX, { mass: 0 }, scene);
  aggregate.shape.filterMembershipMask = cameraOnly
    ? COLLISION_LAYER.CAMERA_ONLY
    : COLLISION_LAYER.WORLD;
  return aggregate;
}

export function buildWorld(
  scene: Scene,
  boxes: BoxSpec[],
  size: number,
  top: number,
  centerZ: number,
  texture?: DynamicTexture,
): StaticWorld {
  const disposables: { dispose(): void }[] = [];
  const materials = new Map<string, StandardMaterial>();
  const material = (color: PaletteKey, shade = 1): StandardMaterial => {
    const key = `${color}:${shade}`;
    let mat = materials.get(key);
    if (!mat) {
      mat = new StandardMaterial(`world-${key}`, scene);
      mat.diffuseColor = Color3.FromHexString(PALETTE[color].hex).scale(shade);
      mat.specularColor = Color3.Black();
      materials.set(key, mat);
      disposables.push(mat);
    }
    return mat;
  };

  // The ground is a thick box so fast falls can't tunnel through it.
  const ground = CreateBox('ground', { width: size, height: 1, depth: size }, scene);
  ground.position.set(0, top - 0.5, centerZ);
  const groundMat = new StandardMaterial('world-ground', scene);
  if (texture) groundMat.diffuseTexture = texture;
  else groundMat.diffuseColor = Color3.FromHexString(PALETTE.midnightNavy.hex).scale(1.9);
  groundMat.specularColor = Color3.Black();
  ground.material = groundMat;
  ground.receiveShadows = true;
  disposables.push(ground, groundMat, addStatic(ground, scene));

  const shadowCasters: Mesh[] = [];
  for (const spec of boxes) {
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
    if (spec.solid !== false) disposables.push(addStatic(mesh, scene, spec.solid === 'camera'));
  }

  return {
    shadowCasters,
    ground,
    dispose: () => {
      for (const d of disposables.reverse()) d.dispose();
    },
  };
}
