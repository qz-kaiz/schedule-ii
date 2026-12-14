import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { Simulation } from '@schedule-ii/simulation';
import { useEffect, useState } from 'react';
import type { Game } from '../engine/createGame';
import { formatFps, readHud, type HudSnapshot } from '../engine/hud';
import type { PlayerDebugState } from '../player/playerController';

interface PerfOverlayProps {
  engine: AbstractEngine | null;
  /** Renderer name, or a status such as 'starting…' while it boots. */
  backend: string;
  simulation: Simulation;
  game: Game | null;
}

const REFRESH_MS = 250;

/** Debug overlay: FPS and a live read of the simulation, refreshed four times a second. */
export function PerfOverlay({ engine, backend, simulation, game }: PerfOverlayProps) {
  const [fps, setFps] = useState('–');
  const [hud, setHud] = useState<HudSnapshot>(() => readHud(simulation.state));
  const [player, setPlayer] = useState<PlayerDebugState | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (engine) setFps(formatFps(engine.getFps()));
      setHud(readHud(simulation.state));
      if (game) setPlayer(game.playerDebug());
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [engine, simulation, game]);

  return (
    <aside className="perf-overlay" data-testid="perf-overlay" aria-label="Performance">
      <div>
        <span className="label">FPS</span> <strong data-testid="fps">{fps}</strong>
      </div>
      <div>
        <span className="label">Renderer</span> <span data-testid="backend">{backend}</span>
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
      {player && (
        <div>
          <span className="label">Pos</span>{' '}
          <span data-testid="player-pos">
            {player.x.toFixed(1)}, {player.y.toFixed(1)}, {player.z.toFixed(1)}
          </span>{' '}
          <span data-testid="player-grounded">{player.grounded ? 'ground' : 'air'}</span>{' '}
          {player.speed.toFixed(1)} m/s
        </div>
      )}
    </aside>
  );
}
