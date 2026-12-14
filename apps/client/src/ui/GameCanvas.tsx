import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { Simulation } from '@schedule-ii/simulation';
import { useEffect, useRef } from 'react';
import { bootScene } from '../engine/bootScene';
import { createEngine, type RenderBackend } from '../engine/createEngine';

interface GameCanvasProps {
  simulation: Simulation;
  onReady: (engine: AbstractEngine, backend: RenderBackend) => void;
  /** Called once if no renderer can start. The game can't run, so this is a terminal state. */
  onError: (error: unknown) => void;
}

/**
 * Owns the Babylon engine and its canvas. React renders only the host element; `createEngine`
 * adds the canvas itself because a failed WebGPU attempt needs a fresh one for WebGL.
 */
export function GameCanvas({ simulation, onReady, onError }: GameCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let engine: AbstractEngine | undefined;
    let canvas: HTMLCanvasElement | undefined;
    const onResize = () => engine?.resize();

    createEngine(host)
      .then((created) => {
        if (disposed) {
          created.engine.dispose();
          created.canvas.remove();
          return;
        }
        ({ engine, canvas } = created);
        const scene = bootScene(created.engine, created.canvas);
        created.engine.runRenderLoop(() => {
          // The simulation runs on fixed ticks no matter the frame rate.
          simulation.advance(created.engine.getDeltaTime());
          scene.render();
        });
        window.addEventListener('resize', onResize);
        onReady(created.engine, created.backend);
      })
      .catch((error: unknown) => {
        // Covers both renderers failing and a scene that throws while booting.
        engine?.dispose();
        engine = undefined;
        canvas?.remove();
        if (!disposed) onError(error);
      });

    return () => {
      disposed = true;
      window.removeEventListener('resize', onResize);
      engine?.dispose();
      canvas?.remove();
    };
  }, [simulation, onReady, onError]);

  return <div ref={hostRef} className="game-canvas-host" />;
}
