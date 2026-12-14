import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import type { Scene } from '@babylonjs/core/scene';
import { CAMERA_CONFIG, PALETTE, type PaletteKey } from '@schedule-ii/game-data';
import { buildWorld, type BoxSpec } from './buildWorld';

export const HOME_SPAWN = new Vector3(0, 0, -3.45);

function streetLayout(): BoxSpec[] {
  const boxes: BoxSpec[] = [];
  // Positions use the bottom of the object so pieces sit flush on their support.
  function place(
    name: string,
    color: PaletteKey,
    size: BoxSpec['size'],
    [x, y, z]: BoxSpec['at'],
    shade = 1,
    options: Pick<BoxSpec, 'solid' | 'castsShadow'> = {},
  ) {
    boxes.push({ name, color, size, at: [x, y + size[1] / 2, z], shade, ...options });
  }
  function trim(
    name: string,
    color: PaletteKey,
    size: BoxSpec['size'],
    at: BoxSpec['at'],
    shade = 1,
  ) {
    place(name, color, size, at, shade, { solid: false, castsShadow: false });
  }

  // Large decorations stop the camera without changing the player's collision course.
  function overhead(name: string, color: PaletteKey, size: BoxSpec['size'], at: BoxSpec['at']) {
    place(name, color, size, at, 1, { solid: 'camera' });
  }

  // Two continuous sidewalk slabs. The asphalt sits 16 cm below both thresholds.
  place('south-walk', 'warmIvory', [44, 1, 15], [0, -1, -4.5], 0.76);
  place('north-walk', 'warmIvory', [44, 1, 15], [0, -1, 18.5], 0.76);
  for (const side of [-1, 1]) {
    trim('curb', 'warmIvory', [44, 0.165, 0.2], [0, -0.16, 7 + side * 4.1]);
    for (let x = -20; x <= 20; x += 2) {
      trim('paving-joint', 'midnightNavy', [0.016, 0.002, 2.8], [x, 0, 7 + side * 5.6], 1.9);
    }
    for (let x = 4; x < 22; x += 4) {
      trim('center-line', 'goldenYellow', [2, 0.008, 0.1], [side * x, -0.16, 7]);
    }
  }
  for (let i = 0; i < 8; i++)
    trim('crossing', 'warmIvory', [2.6, 0.008, 0.55], [0, -0.16, 3.5 + i]);
  // Temporary garden walls close the ends of this playable block.
  for (const side of [-1, 1]) {
    place('end-wall', 'emerald', [0.5, 3, 38], [side * 21.75, -0.16, 7], 0.58);
    place('back-wall', 'emerald', [44, 3, 0.5], [0, -0.16, 7 + side * 18.75], 0.58);
  }

  // 5 x 7 m clear interior, looking north. Keep the center aisle open.
  trim('floor', 'sunsetOrange', [5, 0.012, 7], [0, 0, -3.5], 0.68);
  place('rear', 'warmIvory', [5.4, 3.6, 0.2], [0, 0, -7.1]);
  place('upper-flat', 'sunsetOrange', [5.4, 3.4, 7.4], [0, 3.6, -3.5]);
  place('cornice', 'warmIvory', [5.8, 0.24, 7.8], [0, 7, -3.5]);
  // Keep the follow camera on the same side of the threshold as its target.
  boxes.push({
    name: 'doorway',
    color: 'warmIvory',
    at: [0, 1.4, 0.1],
    size: [2, 2.8, 0.04],
    visible: false,
    solid: 'camera',
  });
  place('lintel', 'warmIvory', [2, 0.8, 0.2], [0, 2.8, 0.1]);
  for (const side of [-1, 1]) {
    place('side', 'warmIvory', [0.2, 3.6, 7], [side * 2.6, 0, -3.5]);
    place('front', 'warmIvory', [1.5, 3.6, 0.2], [side * 1.75, 0, 0.1]);
    trim('door-frame', 'emerald', [0.13, 2.85, 0.28], [side * 1.06, 0, 0.1], 0.75);
    trim('wainscot', 'emerald', [0.03, 1, 7], [side * 2.48, 0, -3.5], 0.65);
    trim('baseboard', 'midnightNavy', [0.06, 0.1, 7], [side * 2.46, 0, -3.5]);
    trim('window', 'midnightNavy', [1.5, 1.65, 0.06], [side * 1.29, 4.35, 0.23]);
    trim('sill', 'warmIvory', [1.75, 0.14, 0.25], [side * 1.29, 4.24, 0.3]);
    trim('mullion', 'warmIvory', [0.07, 1.65, 0.08], [side * 1.29, 4.35, 0.27]);
  }
  trim('transom', 'emerald', [2.25, 0.14, 0.28], [0, 2.8, 0.1], 0.75);
  trim('runner', 'mutedViolet', [1.65, 0.01, 3], [0, 0.012, -2.1]);
  for (const z of [-0.78, -3.42])
    trim('rug-stripe', 'goldenYellow', [1.63, 0.005, 0.085], [0, 0.022, z]);
  place('bed', 'midnightNavy', [1.35, 0.52, 2.3], [-1.78, 0, -1.55]);
  trim('duvet', 'coralRed', [1.36, 0.12, 1.7], [-1.78, 0.52, -1.85]);
  trim('pillow', 'warmIvory', [1, 0.17, 0.44], [-1.78, 0.52, -0.71]);
  place('counter', 'emerald', [0.72, 0.95, 2.55], [2.1, 0, -1.6]);
  trim('worktop', 'warmIvory', [0.8, 0.09, 2.6], [2.1, 0.95, -1.6]);
  for (const z of [-0.8, -1.6, -2.4])
    trim('handle', 'goldenYellow', [0.06, 0.06, 0.35], [1.72, 0.8, z]);
  place('fridge', 'warmIvory', [0.85, 2, 0.85], [2.04, 0, -3.4], 0.85);
  trim('fridge-grip', 'midnightNavy', [0.05, 0.65, 0.055], [1.6, 0.86, -3.1]);
  for (const x of [-1.75, 1.75]) {
    trim('print-frame', 'midnightNavy', [0.88, 1.17, 0.045], [x, 1.28, -0.025]);
    trim('print', x < 0 ? 'sunsetOrange' : 'mutedViolet', [0.76, 1.05, 0.05], [x, 1.34, -0.05]);
    trim('print-sun', 'goldenYellow', [0.4, 0.4, 0.02], [x, 1.83, -0.09]);
    trim('print-sea', 'emerald', [0.76, 0.33, 0.02], [x, 1.34, -0.09]);
  }

  // Corner market shell. The striped canopy marks the far end of the crossing.
  place('market', 'coralRed', [10, 5, 8], [0, 0, 18]);
  // At oblique angles, padding along the view ray alone can't clear the handles,
  // frames and shelves. Stop the camera at the display while players reach the wall.
  boxes.push({
    name: 'market-display',
    color: 'midnightNavy',
    visible: false,
    solid: 'camera',
    size: [9.2, 3, 0.25],
    at: [0, 1.5, 13.875],
  });
  trim('shopfront', 'midnightNavy', [9, 3, 0.08], [0, 0, 13.95], 1.6);
  for (const x of [-4.5, -2.8, -1, 1, 2.8, 4.5])
    trim('frame', 'warmIvory', [0.12, 3, 0.15], [x, 0, 13.9]);
  // One camera box across the stripes avoids gaps and duplicate bodies at their seams.
  const stripeWidth = 0.65;
  const stripes = 15;
  const canopy = { y: 3, z: 13.3, height: 0.42, depth: 1.45 };
  for (let i = 0; i < stripes; i++) {
    const x = (i - (stripes - 1) / 2) * stripeWidth;
    place(
      'stripe',
      i % 2 ? 'goldenYellow' : 'warmIvory',
      [stripeWidth, canopy.height, canopy.depth],
      [x, canopy.y, canopy.z],
      1,
      { solid: false },
    );
  }
  // Allow for the top of the view when the center ray just grazes the underside.
  const clearance = CAMERA_CONFIG.collisionPadding;
  boxes.push({
    name: 'awning',
    color: 'warmIvory',
    visible: false,
    solid: 'camera',
    size: [stripeWidth * stripes, canopy.height + clearance, canopy.depth],
    at: [0, canopy.y + (canopy.height - clearance) / 2, canopy.z],
  });
  overhead('parapet', 'warmIvory', [10.3, 0.25, 8.3], [0, 5, 18]);
  for (const side of [-1, 1]) {
    for (const z of [1.5, 12.5]) {
      for (const offset of [7, 17]) {
        const x = offset * side;
        place('trunk', 'sunsetOrange', [0.46, 3.4, 0.46], [x, 0, z], 0.42);
        place('crown', 'emerald', [3.2, 2.3, 3.2], [x, 3.4, z], 0.78);
        overhead('leaves', 'emerald', [2.45, 1.05, 2.45], [x + 0.2, 5.7, z]);
      }
      place('lamp', 'midnightNavy', [0.16, 4.2, 0.16], [side * 4, 0, z]);
      overhead('lantern', 'goldenYellow', [0.46, 0.68, 0.46], [side * 4, 4.2, z]);
      overhead('cap', 'midnightNavy', [0.58, 0.1, 0.58], [side * 4, 4.88, z]);
    }
    for (const [z, height] of [
      [-4, 8],
      [18, 6],
    ] as const) {
      place(
        'row-house',
        side < 0 ? 'mutedViolet' : 'emerald',
        [12, height, 8],
        [side * 13, 0, z],
        0.8,
      );
      for (let i = -2; i <= 2; i++)
        for (const y of [1, 3.8]) {
          const face = z < 0 ? 0.05 : 13.95;
          trim('pane', 'midnightNavy', [1.45, 1.5, 0.12], [side * 13 + i * 2.35, y, face]);
          trim('ledge', 'warmIvory', [1.65, 0.13, 0.28], [side * 13 + i * 2.35, y - 0.13, face]);
        }
    }
  }
  trim('ceiling', 'warmIvory', [5, 0.02, 7], [0, 3.58, -3.5]);
  for (const side of [-1, 1]) {
    trim('door-pull', 'goldenYellow', [0.07, 0.56, 0.11], [side * 0.14, 1.05, 13.82]);
    for (const y of [0.55, 1.22, 1.89]) {
      trim('shelf', 'warmIvory', [3.3, 0.08, 0.08], [side * 2.75, y, 13.88], 0.73);
      for (let i = 0; i < 6; i++) {
        trim(
          'carton',
          (['coralRed', 'emerald', 'goldenYellow'] as const)[i % 3] ?? 'emerald',
          [0.38, i % 2 ? 0.38 : 0.28, 0.05],
          [side * (1.35 + i * 0.55), y + 0.08, 13.88],
        );
      }
    }
  }
  trim('door-divider', 'warmIvory', [0.05, 3, 0.1], [0, 0, 13.88]);
  return boxes;
}

/** Static geometry and physics, also used by the headless Havok tests. */
export function buildStreetGeometry(scene: Scene) {
  return buildWorld(scene, streetLayout(), { size: 44, top: -0.16, centerZ: 7 });
}

export function createStarterStreet(scene: Scene) {
  // Give the shop a readable landmark even when the facade is in shade.
  const sign = CreatePlane('market-sign', { width: 4.8, height: 1.2 }, scene);
  sign.position.set(0, 4.18, 13.94);
  const lettering = new DynamicTexture(
    'market-lettering',
    { width: 1024, height: 256 },
    scene,
    true,
  );
  lettering.drawText(
    'SUNSTOP',
    null,
    190,
    '900 172px Arial',
    PALETTE.goldenYellow.hex,
    PALETTE.midnightNavy.hex,
    true,
  );
  const enamel = new StandardMaterial('enamel', scene);
  enamel.disableLighting = true;
  enamel.emissiveTexture = lettering;
  sign.material = enamel;

  const light = new PointLight('apartment-light', new Vector3(0, 3.2, -2.8), scene);
  light.diffuse = Color3.FromHexString(PALETTE.warmIvory.hex);
  light.intensity = 0.86;
  light.range = 6;
  const world = buildStreetGeometry(scene);
  return {
    ...world,
    dispose() {
      light.dispose();
      sign.dispose();
      enamel.dispose();
      lettering.dispose();
      world.dispose();
    },
  };
}
