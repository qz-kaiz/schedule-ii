import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PhysicsRaycastResult } from '@babylonjs/core/Physics/physicsRaycastResult';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import { Scene } from '@babylonjs/core/scene';
import HavokPhysics from '@babylonjs/havok';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CAMERA_MASK, COLLISION_LAYER } from '../engine/physics';
import type { StaticWorld } from './buildWorld';
import { buildStreetGeometry } from './starterStreet';

describe('starter street collision', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  let physics: HavokPlugin;
  let world: StaticWorld;

  beforeAll(async () => {
    // Load the same physics module as the browser without a network request.
    const url = new URL(import.meta.resolve('@babylonjs/havok/lib/esm/HavokPhysics.wasm'));
    const havok = await HavokPhysics({ wasmBinary: new Uint8Array(readFileSync(url)).buffer });
    physics = new HavokPlugin(true, havok);
    scene.enablePhysics(Vector3.Zero(), physics);
    world = buildStreetGeometry(scene);
  });

  afterAll(() => {
    world?.dispose();
    scene.dispose();
    engine.dispose();
  });

  it('keeps small surface details out of the shadow pass', () => {
    const joint = scene.meshes.find((mesh) => mesh.name.startsWith('paving-joint'));
    expect(joint?.receiveShadows).toBe(true);
    expect(world.shadowCasters).not.toContain(joint);
  });

  it.each([
    ['awning', [0, 1.34, 8.65], [0, 3.26, 14.56]],
    ['awning', [0.78, 1.5, 12], [0.78, 6.15, 16.18]],
    ['parapet', [0, 5.1, 12], [0, 5.1, 15]],
    ['leaves', [7, 6, 9], [7, 6, 13]],
    ['lantern', [4, 4.5, 11], [4, 4.5, 13]],
    ['cap', [4, 4.93, 11], [4, 4.93, 13]],
    ['doorway', [0, 1.5, 1.25], [0, 2.4, -1.5]],
  ] as const)('blocks only the camera at %s from %j', (name, from, to) => {
    const start = new Vector3(...from);
    const end = new Vector3(...to);
    const hit = new PhysicsRaycastResult();
    physics.raycast(start, end, hit, { collideWith: CAMERA_MASK });
    expect(hit.body?.transformNode.name).toBe(name);
    const playerHit = new PhysicsRaycastResult();
    physics.raycast(start, end, playerHit, { collideWith: COLLISION_LAYER.WORLD });
    expect(playerHit.body?.transformNode.name).not.toBe(name);
  });
});
