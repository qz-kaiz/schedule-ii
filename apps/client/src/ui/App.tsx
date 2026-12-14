import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { Simulation } from '@schedule-ii/simulation';
import { useCallback, useState } from 'react';
import { RendererUnavailableError, type RenderBackend } from '../engine/createEngine';
import type { Game } from '../engine/createGame';
import { ControlsHint } from './ControlsHint';
import { GameCanvas } from './GameCanvas';
import { PerfOverlay } from './PerfOverlay';

type StartupFailure = 'renderer' | 'other';

export function App() {
  const [simulation] = useState(() => new Simulation());
  const [engine, setEngine] = useState<AbstractEngine | null>(null);
  const [backend, setBackend] = useState<RenderBackend | null>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [failure, setFailure] = useState<StartupFailure | null>(null);

  const onReady = useCallback((created: AbstractEngine, kind: RenderBackend, running: Game) => {
    setEngine(created);
    setBackend(kind);
    setGame(running);
  }, []);

  const onError = useCallback((error: unknown) => {
    console.error('Game failed to start', error);
    setFailure(error instanceof RendererUnavailableError ? 'renderer' : 'other');
  }, []);

  return (
    <main className="app">
      <GameCanvas simulation={simulation} onReady={onReady} onError={onError} />
      {failure === 'renderer' && (
        <div className="render-error" role="alert" data-testid="render-error">
          <h1>Can&apos;t start the 3D view</h1>
          <p>
            Your browser couldn&apos;t start WebGPU or WebGL. Turn on hardware acceleration in your
            browser settings, update your graphics drivers, or try another browser.
          </p>
        </div>
      )}
      {failure === 'other' && (
        <div className="render-error" role="alert" data-testid="render-error">
          <h1>The game didn&apos;t load</h1>
          <p>Something went wrong while loading. Reload the page to try again.</p>
        </div>
      )}
      <PerfOverlay
        engine={engine}
        backend={failure ? 'unavailable' : (backend ?? 'starting…')}
        simulation={simulation}
        game={game}
      />
      {game && <ControlsHint />}
    </main>
  );
}
