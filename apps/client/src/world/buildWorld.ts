import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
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
  /** Small surface details receive shadows but can opt out of the shadow pass. */
  castsShadow?: boolean;
  /** True blocks the player and camera. 'camera' only blocks the view ray. */
  solid?: boolean | 'camera';
}

export interface StaticWorld {
  /** Static meshes that cast shadows. */
  shadowCasters: Mesh[];
  ground: Mesh;
  dispose(): void;
}

interface GroundOptions {
  size: number;
  top: number;
  centerZ: number;
  texture?: DynamicTexture;
}

function addStatic(node: TransformNode, scene: Scene, spec?: BoxSpec): PhysicsAggregate {
  const options = spec ? { mass: 0, extents: new Vector3(...spec.size) } : { mass: 0 };
  const aggregate = new PhysicsAggregate(node, PhysicsShapeType.BOX, options, scene);
  aggregate.shape.filterMembershipMask =
    spec?.solid === 'camera' ? COLLISION_LAYER.CAMERA_ONLY : COLLISION_LAYER.WORLD;
  return aggregate;
}

export function buildWorld(
  scene: Scene,
  boxes: BoxSpec[],
  { size, top, centerZ, texture }: GroundOptions,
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

  // Keep Havok bodies independent of render geometry. Merging disposes the source meshes.
  const casters = new Map<StandardMaterial, Mesh[]>();
  const details = new Map<StandardMaterial, Mesh[]>();
  for (const spec of boxes) {
    const tilt = degToRad(spec.tiltX ?? 0);
    if (spec.solid !== false) {
      const node = new TransformNode(spec.name, scene);
      node.position.set(...spec.at);
      node.rotation.x = tilt;
      disposables.push(node, addStatic(node, scene, spec));
    }
    if (spec.visible === false) continue;
    const [width, height, depth] = spec.size;
    const mesh = CreateBox(spec.name, { width, height, depth }, scene);
    mesh.position.set(...spec.at);
    mesh.rotation.x = tilt;
    const batches = spec.castsShadow === false ? details : casters;
    const mat = material(spec.color, spec.shade);
    const batch = batches.get(mat);
    if (batch) batch.push(mesh);
    else batches.set(mat, [mesh]);
  }

  const shadowCasters: Mesh[] = [];
  for (const batches of [casters, details]) {
    for (const [mat, meshes] of batches) {
      const mesh = meshes.length === 1 ? meshes[0] : Mesh.MergeMeshes(meshes, true, true);
      if (!mesh) throw new Error('Failed to batch ' + mat.name);
      mesh.material = mat;
      mesh.receiveShadows = true;
      disposables.push(mesh);
      if (batches === casters) shadowCasters.push(mesh);
    }
  }

  return {
    shadowCasters,
    ground,
    dispose: () => {
      for (const d of disposables.reverse()) d.dispose();
    },
  };
}
