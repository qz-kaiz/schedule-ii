import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PhysicsRaycastResult } from '@babylonjs/core/Physics/physicsRaycastResult';
import type { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import type { Scene } from '@babylonjs/core/scene';
import { CAMERA_CONFIG, PLAYER_CONFIG } from '@schedule-ii/game-data';
import { damp, degToRad } from '@schedule-ii/shared';
import { CAMERA_MASK } from '../engine/physics';
import { rightFromYaw } from '../player/movement';
import {
  applyLook,
  applyZoom,
  avatarOpacity,
  orbitOffset,
  resolveDistance,
  type Orbit,
} from './cameraMath';

/** Normalizes wheel deltas across mice (lines) and trackpads (pixels) to notches. */
function wheelNotches(event: WheelEvent): number {
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) return event.deltaY / 3;
  if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) return Math.sign(event.deltaY) * 3;
  return event.deltaY / 100;
}

/**
 * Third-person orbit camera (doc §13): follows the player smoothly, rotates with the mouse
 * (click to capture the pointer, Escape to release; dragging also works), zooms with the wheel,
 * and pulls in when a wall would block the view.
 */
export class ThirdPersonCamera {
  readonly camera: FreeCamera;
  private orbit: Orbit = { yaw: 0, pitch: degToRad(CAMERA_CONFIG.defaultPitchDegrees) };
  private wantedZoom: number = CAMERA_CONFIG.defaultDistance;
  private zoom: number = CAMERA_CONFIG.defaultDistance;
  private distance: number = CAMERA_CONFIG.defaultDistance;
  private readonly target = new Vector3();
  private hasTarget = false;
  private dragging = false;
  private readonly rayResult = new PhysicsRaycastResult();
  private readonly rayEnd = new Vector3();
  private readonly goal = new Vector3();
  private readonly abort = new AbortController();

  constructor(
    scene: Scene,
    private readonly canvas: HTMLCanvasElement,
    private readonly physics: HavokPlugin,
  ) {
    this.camera = new FreeCamera('player-camera', new Vector3(0, 5, -10), scene);
    this.camera.fov = degToRad(CAMERA_CONFIG.fovDegrees);
    this.camera.minZ = 0.05;
    this.camera.maxZ = 1000;
    // No attachControl: this class owns every camera input.
    scene.activeCamera = this.camera;
    this.listen();
  }

  /** Where the camera looks along the ground, for camera-relative movement. */
  get yaw(): number {
    return this.orbit.yaw;
  }

  /** Current camera distance from its target, after zoom and wall collision. */
  get currentDistance(): number {
    return this.distance;
  }

  /** Called every frame after the player moves. `playerCenter` is the capsule center. */
  update(
    frameMs: number,
    playerCenter: Vector3,
    setAvatarOpacity: (opacity: number) => void,
  ): void {
    const dt = frameMs / 1000;
    const right = rightFromYaw(this.orbit.yaw);
    this.goal.set(
      playerCenter.x + right.x * CAMERA_CONFIG.shoulderOffset,
      playerCenter.y - PLAYER_CONFIG.capsuleHeight / 2 + CAMERA_CONFIG.targetHeight,
      playerCenter.z + right.z * CAMERA_CONFIG.shoulderOffset,
    );
    if (!this.hasTarget) {
      this.target.copyFrom(this.goal);
      this.hasTarget = true;
    } else {
      const k = CAMERA_CONFIG.followSharpness;
      this.target.set(
        damp(this.target.x, this.goal.x, k, dt),
        damp(this.target.y, this.goal.y, k, dt),
        damp(this.target.z, this.goal.z, k, dt),
      );
    }

    this.zoom = damp(this.zoom, this.wantedZoom, CAMERA_CONFIG.zoomSharpness, dt);
    this.distance = resolveDistance(this.distance, this.zoom, this.blockedAt(), dt, CAMERA_CONFIG);

    const offset = orbitOffset(this.orbit, this.distance);
    this.camera.position.set(
      this.target.x + offset.x,
      this.target.y + offset.y,
      this.target.z + offset.z,
    );
    // At zero distance there is no target direction for setTarget to infer.
    // The orbit still defines the view, including while turning against a wall.
    this.camera.rotation.set(this.orbit.pitch, this.orbit.yaw, 0);
    setAvatarOpacity(avatarOpacity(this.distance, CAMERA_CONFIG));
  }

  dispose(): void {
    this.abort.abort();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.camera.dispose();
  }

  /** Distance from the target to the first wall towards the camera, or null if the view is clear. */
  private blockedAt(): number | null {
    // Cast a little past the zoom distance so a wall just behind the camera still counts.
    const offset = orbitOffset(this.orbit, this.zoom + CAMERA_CONFIG.collisionPadding);
    this.rayEnd.set(this.target.x + offset.x, this.target.y + offset.y, this.target.z + offset.z);
    this.rayResult.reset();
    this.physics.raycast(this.target, this.rayEnd, this.rayResult, {
      collideWith: CAMERA_MASK,
    });
    return this.rayResult.hasHit
      ? Vector3.Distance(this.target, this.rayResult.hitPointWorld)
      : null;
  }

  private look(dx: number, dy: number): void {
    this.orbit = applyLook(this.orbit, dx, dy, CAMERA_CONFIG);
  }

  private listen(): void {
    const { signal } = this.abort;
    const canvas = this.canvas;
    const locked = () => document.pointerLockElement === canvas;

    canvas.addEventListener(
      'pointerdown',
      (event) => {
        if (locked()) return;
        this.dragging = true;
        canvas.setPointerCapture(event.pointerId);
        // Capture the mouse for free look; ignored where pointer lock isn't available.
        const canLock = typeof canvas.requestPointerLock === 'function';
        if (canLock && event.pointerType === 'mouse' && event.button === 0) {
          const request = canvas.requestPointerLock() as Promise<void> | undefined;
          request?.catch(() => undefined);
        }
      },
      { signal },
    );
    const endDrag = (event: PointerEvent) => {
      this.dragging = false;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    };
    canvas.addEventListener('pointerup', endDrag, { signal });
    canvas.addEventListener('pointercancel', endDrag, { signal });
    window.addEventListener(
      'pointermove',
      (event) => {
        if (locked() || this.dragging) this.look(event.movementX, event.movementY);
      },
      { signal },
    );
    canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        this.wantedZoom = applyZoom(this.wantedZoom, wheelNotches(event), CAMERA_CONFIG);
      },
      { signal, passive: false },
    );
    canvas.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
  }
}
