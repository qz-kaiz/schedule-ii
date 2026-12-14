import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { Simulation } from '@schedule-ii/simulation';
import { useEffect, useRef } from 'react';
import { createEngine, type RenderBackend } from '../engine/createEngine';
import { createGame, type Game } from '../engine/createGame';

interface GameCanvasProps {
  simulation: Simulation;
  onReady: (engine: AbstractEngine, backend: RenderBackend, game: Game) => void;
  /** Called once if the game can't start. The game can't run, so this is a terminal state. */
  onError: (error: unknown) => void;
}

/**
 * Owns the Babylon engine, its canvas and the game. React renders only the host element;
 * `createEngine` adds the canvas itself because a failed WebGPU attempt needs a fresh one.
 */
export function GameCanvas({ simulation, onReady, onError }: GameCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let engine: AbstractEngine | undefined;
    let canvas: HTMLCanvasElement | undefined;
    let game: Game | undefined;
    const onResize = () => engine?.resize();

    const cleanUp = () => {
      window.removeEventListener('resize', onResize);
      game?.dispose();
      game = undefined;
      engine?.dispose();
      engine = undefined;
      canvas?.remove();
      canvas = undefined;
    };

    createEngine(host)
      .then(async (created) => {
        ({ engine, canvas } = created);
        if (disposed) return cleanUp();
        game = await createGame(created.engine, created.canvas, simulation);
        // Unmounted while physics was loading: everything created so far goes.
        if (disposed) return cleanUp();
        const running = game;
        created.engine.runRenderLoop(() => running.frame(created.engine.getDeltaTime()));
        window.addEventListener('resize', onResize);
        onReady(created.engine, created.backend, running);
      })
      .catch((error: unknown) => {
        // Covers no renderer, physics failing to load, and a scene that throws while building.
        cleanUp();
        if (!disposed) onError(error);
      });

    return () => {
      disposed = true;
      cleanUp();
    };
  }, [simulation, onReady, onError]);

  return <div ref={hostRef} className="game-canvas-host" />;
}
