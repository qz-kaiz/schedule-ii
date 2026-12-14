import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { PALETTE } from '@schedule-ii/game-data';
import type { Simulation } from '@schedule-ii/simulation';
import { ThirdPersonCamera } from '../camera/thirdPersonCamera';
import { KeyboardInput } from '../player/input';
import { PlayerController, type PlayerDebugState } from '../player/playerController';
import { HOME_SPAWN, createStarterStreet } from '../world/starterStreet';
import { SPAWN_POINT, createTestYard } from '../world/testYard';
import { enablePhysics } from './physics';

/** The running game: one scene, the player and the camera, advanced once per rendered frame. */
export interface Game {
  scene: Scene;
  /** Advances everything by one frame of `frameMs` real milliseconds and renders. */
  frame(frameMs: number): void;
  playerDebug(): PlayerDebugState;
  dispose(): void;
}

function addLights(scene: Scene): ShadowGenerator {
  const sky = new HemisphericLight('sky', new Vector3(0, 1, 0), scene);
  sky.intensity = 0.55;
  sky.diffuse = Color3.FromHexString(PALETTE.warmIvory.hex);
  sky.groundColor = Color3.FromHexString(PALETTE.mutedViolet.hex).scale(0.5);

  // Warm afternoon sun (doc §2) with soft shadows, so jumps and heights read clearly.
  const sun = new DirectionalLight('sun', new Vector3(-0.45, -1, 0.35), scene);
  sun.position = new Vector3(20, 40, -15);
  sun.intensity = 0.85;
  sun.diffuse = Color3.FromHexString(PALETTE.sunsetOrange.hex)
    .scale(0.35)
    .add(Color3.White().scale(0.65));
  const shadows = new ShadowGenerator(2048, sun);
  shadows.usePercentageCloserFiltering = true;
  shadows.bias = 0.0005;
  return shadows;
}

/**
 * Builds the scene: physics, the selected world, the player and the third-person camera.
 * Async because Havok's WebAssembly has to load first.
 */
export async function createGame(
  engine: AbstractEngine,
  canvas: HTMLCanvasElement,
  simulation: Simulation,
): Promise<Game> {
  const scene = new Scene(engine);
  const yard = new URLSearchParams(window.location.search).get('world') === 'yard';
  const sky = yard ? PALETTE.midnightNavy : PALETTE.skyBlue;
  scene.clearColor = Color4.FromHexString(sky.hex + 'FF');
  const physics = await enablePhysics(scene);

  const shadows = addLights(scene);
  const world = yard ? createTestYard(scene) : createStarterStreet(scene);
  for (const mesh of world.shadowCasters) shadows.addShadowCaster(mesh);

  const input = new KeyboardInput(window);
  const player = new PlayerController(scene, physics, input, yard ? SPAWN_POINT : HOME_SPAWN);
  for (const mesh of player.avatar.meshes) shadows.addShadowCaster(mesh);
  const camera = new ThirdPersonCamera(scene, canvas, physics);

  return {
    scene,
    frame(frameMs) {
      // The business simulation and the player each run on their own fixed ticks.
      simulation.advance(frameMs);
      player.update(frameMs, camera.yaw);
      camera.update(frameMs, player.renderPosition, (opacity) => player.avatar.setOpacity(opacity));
      scene.render();
    },
    playerDebug: () => player.debugState(),
    dispose() {
      camera.dispose();
      player.dispose();
      input.dispose();
      world.dispose();
      scene.dispose();
    },
  };
}
