import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { Simulation } from '@schedule-ii/simulation';
import { useEffect, useState } from 'react';
import type { RenderBackend } from '../engine/createEngine';
import { formatFps, readHud, type HudSnapshot } from '../engine/hud';

interface PerfOverlayProps {
  engine: AbstractEngine | null;
  backend: RenderBackend | null;
  simulation: Simulation;
}

const REFRESH_MS = 250;

/** Debug overlay: FPS and a live read of the simulation, refreshed four times a second. */
export function PerfOverlay({ engine, backend, simulation }: PerfOverlayProps) {
  const [fps, setFps] = useState('–');
  const [hud, setHud] = useState<HudSnapshot>(() => readHud(simulation.state));

  useEffect(() => {
    const id = window.setInterval(() => {
      if (engine) setFps(formatFps(engine.getFps()));
      setHud(readHud(simulation.state));
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [engine, simulation]);

  return (
    <aside className="perf-overlay" data-testid="perf-overlay" aria-label="Performance">
      <div>
        <span className="label">FPS</span> <strong data-testid="fps">{fps}</strong>
      </div>
      <div>
        <span className="label">Renderer</span>{' '}
        <span data-testid="backend">{backend ?? 'starting…'}</span>
      </div>
      <div>
        <span className="label">Day {hud.day}</span> <span data-testid="clock">{hud.clock}</span>
      </div>
      <div>
        <span className="label">Cash</span> <span className="money">{hud.cash}</span>
      </div>
      <div>
        <span className="label">Lvl</span> {hud.level} · <span className="label">Heat</span>{' '}
        {hud.heat} ({hud.heatTier})
      </div>
    </aside>
  );
}
