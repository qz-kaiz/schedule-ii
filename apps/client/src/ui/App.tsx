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

  const onReady = useCallback((created: AbstractEngine, kind: RenderBackend) => {
    setEngine(created);
    setBackend(kind);
  }, []);

  return (
    <main className="app">
      <GameCanvas simulation={simulation} onReady={onReady} />
      <PerfOverlay engine={engine} backend={backend} simulation={simulation} />
    </main>
  );
}
