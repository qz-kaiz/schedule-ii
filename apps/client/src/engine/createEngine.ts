import { Engine } from '@babylonjs/core/Engines/engine';
import { WebGPUEngine } from '@babylonjs/core/Engines/webgpuEngine';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';

export type RenderBackend = 'WebGPU' | 'WebGL2';

export interface CreatedEngine {
  engine: AbstractEngine;
  backend: RenderBackend;
}

/**
 * Prefers WebGPU and falls back to WebGL2. Pass `?renderer=webgl` in the URL to force the
 * fallback when debugging.
 */
export async function createEngine(canvas: HTMLCanvasElement): Promise<CreatedEngine> {
  const forceWebGL = new URLSearchParams(window.location.search).get('renderer') === 'webgl';
  if (!forceWebGL && (await WebGPUEngine.IsSupportedAsync)) {
    try {
      const engine = new WebGPUEngine(canvas, { antialias: true, adaptToDeviceRatio: true });
      await engine.initAsync();
      return { engine, backend: 'WebGPU' };
    } catch (error) {
      console.warn('WebGPU init failed, falling back to WebGL2', error);
    }
  }
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: false, stencil: true }, true);
  return { engine, backend: 'WebGL2' };
}
