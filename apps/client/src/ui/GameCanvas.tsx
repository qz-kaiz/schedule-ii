import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { Simulation } from '@schedule-ii/simulation';
import { useEffect, useRef } from 'react';
import { bootScene } from '../engine/bootScene';
import { createEngine, type RenderBackend } from '../engine/createEngine';

interface GameCanvasProps {
  simulation: Simulation;
  onReady: (engine: AbstractEngine, backend: RenderBackend) => void;
}

/** Owns the canvas and the Babylon engine. React never touches the scene after boot. */
export function GameCanvas({ simulation, onReady }: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let engine: AbstractEngine | undefined;
    const onResize = () => engine?.resize();

    void createEngine(canvas).then(({ engine: created, backend }) => {
      if (disposed) {
        created.dispose();
        return;
      }
      engine = created;
      const scene = bootScene(created, canvas);
      created.runRenderLoop(() => {
        // The simulation runs on fixed ticks no matter the frame rate.
        simulation.advance(created.getDeltaTime());
        scene.render();
      });
      window.addEventListener('resize', onResize);
      onReady(created, backend);
    });

    return () => {
      disposed = true;
      window.removeEventListener('resize', onResize);
      engine?.dispose();
    };
  }, [simulation, onReady]);

  return <canvas ref={canvasRef} className="game-canvas" data-testid="game-canvas" />;
}
