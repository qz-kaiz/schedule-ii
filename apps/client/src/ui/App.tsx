import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { Simulation } from '@schedule-ii/simulation';
import { useCallback, useState } from 'react';
import type { RenderBackend } from '../engine/createEngine';
import { GameCanvas } from './GameCanvas';
import { PerfOverlay } from './PerfOverlay';

export function App() {
  const [simulation] = useState(() => new Simulation());
  const [engine, setEngine] = useState<AbstractEngine | null>(null);
  const [backend, setBackend] = useState<RenderBackend | null>(null);
  const [renderFailed, setRenderFailed] = useState(false);

  const onReady = useCallback((created: AbstractEngine, kind: RenderBackend) => {
    setEngine(created);
    setBackend(kind);
  }, []);

  const onError = useCallback((error: unknown) => {
    console.error('Renderer failed to start', error);
    setRenderFailed(true);
  }, []);

  return (
    <main className="app">
      <GameCanvas simulation={simulation} onReady={onReady} onError={onError} />
      {renderFailed && (
        <div className="render-error" role="alert" data-testid="render-error">
          <h1>Can&apos;t start the 3D view</h1>
          <p>
            Your browser couldn&apos;t start WebGPU or WebGL. Turn on hardware acceleration in your
            browser settings, update your graphics drivers, or try another browser.
          </p>
        </div>
      )}
      <PerfOverlay
        engine={engine}
        backend={renderFailed ? 'unavailable' : (backend ?? 'starting…')}
        simulation={simulation}
      />
    </main>
  );
}
