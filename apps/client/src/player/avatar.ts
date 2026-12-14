import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCapsule } from '@babylonjs/core/Meshes/Builders/capsuleBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { PALETTE, PLAYER_CONFIG } from '@schedule-ii/game-data';

/**
 * A placeholder character in the art direction's proportions (doc §2): a slightly oversized
 * head on a rounded torso, with a face so the facing direction reads at a glance. The real
 * animated model replaces it later; nothing else depends on its parts.
 */
export interface Avatar {
  /** Positioned at the collision capsule's center; turn it with `rotation.y`. */
  root: TransformNode;
  meshes: Mesh[];
  /** 0 hides the avatar, 1 shows it fully. Used when the camera gets very close. */
  setOpacity(opacity: number): void;
  dispose(): void;
}

export function createAvatar(scene: Scene): Avatar {
  const root = new TransformNode('player', scene);
  const footY = -PLAYER_CONFIG.capsuleHeight / 2;

  const material = (name: string, hex: string, shade = 1) => {
    const mat = new StandardMaterial(`player-${name}`, scene);
    mat.diffuseColor = Color3.FromHexString(hex).scale(shade);
    mat.specularColor = new Color3(0.08, 0.08, 0.08);
    return mat;
  };
  const shirt = material('shirt', PALETTE.sunsetOrange.hex);
  const skin = material('skin', '#E8B98F');
  const pants = material('pants', PALETTE.midnightNavy.hex, 1.6);
  const eye = material('eye', PALETTE.midnightNavy.hex);

  const legs = CreateCapsule('player-legs', { height: 0.8, radius: 0.24 }, scene);
  legs.material = pants;
  legs.position.y = footY + 0.4;

  const torso = CreateCapsule('player-torso', { height: 0.75, radius: 0.32 }, scene);
  torso.material = shirt;
  torso.position.y = footY + 0.95;

  // Oversized head, per the art direction.
  const head = CreateSphere('player-head', { diameter: 0.56, segments: 16 }, scene);
  head.material = skin;
  head.position.y = footY + 1.52;

  const eyes = [-0.1, 0.1].map((x, i) => {
    const e = CreateBox(`player-eye-${i}`, { width: 0.07, height: 0.1, depth: 0.04 }, scene);
    e.material = eye;
    e.position.set(x, footY + 1.56, 0.26);
    return e;
  });

  const meshes = [legs, torso, head, ...eyes];
  for (const mesh of meshes) {
    mesh.parent = root;
    mesh.isPickable = false;
  }

  let opacity = 1;
  return {
    root,
    meshes,
    setOpacity(next) {
      if (next === opacity) return;
      opacity = next;
      for (const mesh of meshes) {
        mesh.visibility = next;
        mesh.isVisible = next > 0.01;
      }
    },
    dispose() {
      for (const mesh of meshes) mesh.dispose();
      for (const mat of [shirt, skin, pants, eye]) mat.dispose();
      root.dispose();
    },
  };
}
