import { Engine } from '@babylonjs/core/Engines/engine';
import { WebGPUEngine } from '@babylonjs/core/Engines/webgpuEngine';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';

export type RenderBackend = 'WebGPU' | 'WebGL2' | 'WebGL1';

export interface CreatedEngine {
  engine: AbstractEngine;
  backend: RenderBackend;
  /** The canvas the engine renders to, already attached to the host element. */
  canvas: HTMLCanvasElement;
}

/** Thrown when neither WebGPU nor WebGL can start, e.g. with graphics acceleration disabled. */
export class RendererUnavailableError extends Error {
  constructor(cause: unknown) {
    super('No supported renderer: WebGPU and WebGL both failed to start', { cause });
    this.name = 'RendererUnavailableError';
  }
}

function addCanvas(host: HTMLElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.className = 'game-canvas';
  canvas.dataset.testid = 'game-canvas';
  host.appendChild(canvas);
  return canvas;
}

/**
 * Prefers WebGPU and falls back to WebGL. Each attempt gets a fresh canvas inside `host`: once a
 * canvas has handed out a WebGPU context it can never give a WebGL one, so reusing it would make
 * the fallback fail too. Pass `?renderer=webgl` in the URL to force the fallback when debugging.
 */
export async function createEngine(host: HTMLElement): Promise<CreatedEngine> {
  const forceWebGL = new URLSearchParams(window.location.search).get('renderer') === 'webgl';
  if (!forceWebGL && (await WebGPUEngine.IsSupportedAsync)) {
    const canvas = addCanvas(host);
    let engine: WebGPUEngine | undefined;
    try {
      engine = new WebGPUEngine(canvas, { antialias: true, adaptToDeviceRatio: true });
      await engine.initAsync();
      return { engine, backend: 'WebGPU', canvas };
    } catch (error) {
      console.warn('WebGPU init failed, falling back to WebGL', error);
      try {
        engine?.dispose();
      } catch {
        // A half-initialized engine may fail to dispose; the canvas is discarded either way.
      }
      canvas.remove();
    }
  }

  const canvas = addCanvas(host);
  try {
    const engine = new Engine(canvas, true, { preserveDrawingBuffer: false, stencil: true }, true);
    // Babylon quietly drops to WebGL 1 when WebGL 2 is unavailable; report what actually runs.
    const backend: RenderBackend = engine.webGLVersion >= 2 ? 'WebGL2' : 'WebGL1';
    return { engine, backend, canvas };
  } catch (error) {
    canvas.remove();
    throw new RendererUnavailableError(error);
  }
}
