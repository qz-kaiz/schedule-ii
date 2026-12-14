import '@babylonjs/core/Physics/joinedPhysicsEngineComponent';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import type { Scene } from '@babylonjs/core/scene';
import HavokPhysics from '@babylonjs/havok';
import havokWasmUrl from '@babylonjs/havok/lib/esm/HavokPhysics.wasm?url';
import { PLAYER_CONFIG } from '@schedule-ii/game-data';

/** Havok layer membership. Only WORLD blocks player movement and step probes. */
export const COLLISION_LAYER = {
  WORLD: 1 << 0,
  PLAYER: 1 << 1,
  CAMERA_ONLY: 1 << 2,
} as const;

export const CAMERA_MASK = COLLISION_LAYER.WORLD | COLLISION_LAYER.CAMERA_ONLY;

let havok: Promise<unknown> | undefined;

/**
 * Loads Havok's WebAssembly module once per page. Vite bundles the .wasm file and hands us its
 * hashed URL, so Havok never has to guess where it was served from.
 */
function loadHavok(): Promise<unknown> {
  havok ??= HavokPhysics({ locateFile: () => havokWasmUrl }).catch((error: unknown) => {
    havok = undefined; // let a later attempt retry instead of caching the failure
    throw error;
  });
  return havok;
}

/** Thrown when the scene was disposed (the game unmounted) while Havok was still loading. */
export class SceneDisposedError extends Error {
  constructor() {
    super('The scene was disposed before physics finished loading.');
    this.name = 'SceneDisposedError';
  }
}

/** Turns on Havok physics for `scene` with the game's gravity. */
export async function enablePhysics(scene: Scene): Promise<HavokPlugin> {
  const module = await loadHavok();
  // Don't build a physics world for a scene nobody can dispose any more.
  if (scene.isDisposed) throw new SceneDisposedError();
  const plugin = new HavokPlugin(true, module);
  scene.enablePhysics(new Vector3(0, -PLAYER_CONFIG.gravity, 0), plugin);
  return plugin;
}
