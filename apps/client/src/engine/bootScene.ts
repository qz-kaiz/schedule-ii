import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { Scene } from '@babylonjs/core/scene';
import { PALETTE } from '@schedule-ii/game-data';

/**
 * A placeholder scene that proves the rendering wiring: camera, light, ground and one block.
 * The real world, lighting and player arrive in steps 4–9.
 */
export function bootScene(engine: AbstractEngine, canvas: HTMLCanvasElement): Scene {
  const scene = new Scene(engine);
  scene.clearColor = Color4.FromHexString(`${PALETTE.midnightNavy.hex}FF`);

  const camera = new ArcRotateCamera(
    'camera',
    -Math.PI / 4,
    Math.PI / 3,
    14,
    Vector3.Zero(),
    scene,
  );
  camera.lowerRadiusLimit = 4;
  camera.upperRadiusLimit = 40;
  camera.attachControl(canvas, true);

  const light = new HemisphericLight('sun', new Vector3(0.4, 1, 0.2), scene);
  light.diffuse = Color3.FromHexString(PALETTE.warmIvory.hex);
  light.groundColor = Color3.FromHexString(PALETTE.mutedViolet.hex).scale(0.4);

  const ground = CreateGround('ground', { width: 30, height: 30 }, scene);
  const groundMat = new StandardMaterial('ground-mat', scene);
  groundMat.diffuseColor = Color3.FromHexString(PALETTE.emerald.hex).scale(0.6);
  groundMat.specularColor = Color3.Black();
  ground.material = groundMat;

  const block = CreateBox('block', { size: 2 }, scene);
  block.position.y = 1;
  const blockMat = new StandardMaterial('block-mat', scene);
  blockMat.diffuseColor = Color3.FromHexString(PALETTE.sunsetOrange.hex);
  blockMat.specularColor = Color3.Black();
  block.material = blockMat;

  scene.onBeforeRenderObservable.add(() => {
    block.rotation.y += engine.getDeltaTime() * 0.0005;
  });

  return scene;
}
