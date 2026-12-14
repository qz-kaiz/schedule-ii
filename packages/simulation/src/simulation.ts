import { SIMULATION_CONFIG } from '@schedule-ii/game-data';
import { applyCommand, type Command, type CommandResult } from './commands';
import type { Emit, SimEvent, SimEventListener } from './events';
import { FixedTickLoop, type AdvanceResult } from './loop';
import {
  STATE_VERSION,
  createInitialState,
  type DeepReadonly,
  type GameState,
  type InitialStateOptions,
  type LoadableState,
} from './state';
import { gameSecondsPerTick, setClock } from './systems/clock';
import { decayHeat, migrateHeatFromV1, normalizeHeatState, updateLockout } from './systems/heat';

export interface SimulationOptions extends InitialStateOptions {
  /** Resume from a saved state instead of starting fresh. */
  state?: LoadableState;
  ticksPerSecond?: number;
  maxTicksPerAdvance?: number;
}

/**
 * The headless game. Owns the state, runs fixed ticks, applies commands and publishes events.
 * Renderers and UI read `state` and subscribe to events; they never mutate state directly.
 */
export class Simulation {
  readonly ticksPerSecond: number;
  private readonly secondsPerTick: number;
  private readonly loop: FixedTickLoop;
  private readonly listeners = new Set<SimEventListener>();
  private current: GameState;
  /**
   * Game time is derived as `clockBase + ticksSinceBase * secondsPerTick` rather than by adding a
   * fractional step every tick, so rates like 7 Hz don't drift past clock boundaries.
   */
  private clockBase = 0;
  private ticksSinceBase = 0;

  constructor(options: SimulationOptions = {}) {
    this.ticksPerSecond = options.ticksPerSecond ?? SIMULATION_CONFIG.ticksPerSecond;
    this.secondsPerTick = gameSecondsPerTick(this.ticksPerSecond);
    this.current = options.state ? cloneState(options.state) : createInitialState(options);
    this.loop = new FixedTickLoop(() => this.step(), {
      ticksPerSecond: this.ticksPerSecond,
      maxTicksPerAdvance: options.maxTicksPerAdvance ?? SIMULATION_CONFIG.maxTicksPerAdvance,
    });
    this.rebaseClock();
  }

  /** Read-only view of the live state. */
  get state(): DeepReadonly<GameState> {
    return this.current;
  }

  /** Feeds real elapsed time; runs as many fixed ticks as it covers. */
  advance(realDeltaMs: number): AdvanceResult {
    return this.loop.advance(realDeltaMs);
  }

  /** Runs exactly one fixed tick. */
  step(): void {
    const state = this.current;
    const emit = this.emitter();
    state.tick += 1;
    // If something else moved the clock (a load, or a future time-skip command), count from there.
    if (state.clock.gameSeconds !== this.expectedClock()) this.rebaseClock();
    this.ticksSinceBase += 1;
    setClock(state, this.expectedClock(), emit);
    decayHeat(state, this.secondsPerTick, emit);
    updateLockout(state, emit);
  }

  /** Applies a command immediately. Failed commands leave the state untouched. */
  dispatch(command: Command): CommandResult {
    // Buffer events so a rejected command announces nothing.
    const buffered: SimEvent[] = [];
    const result = applyCommand(this.current, command, (e) => buffered.push(e));
    if (result.ok) for (const event of buffered) this.publish(event);
    return result;
  }

  /** Subscribes to simulation events. Returns an unsubscribe function. */
  subscribe(listener: SimEventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** A deep copy of the state, safe to serialize or keep. */
  snapshot(): GameState {
    return cloneState(this.current);
  }

  /** Replaces the state, e.g. after loading a save. */
  load(state: LoadableState): void {
    this.current = cloneState(state);
    this.loop.reset();
    this.rebaseClock();
  }

  private rebaseClock(): void {
    this.clockBase = this.current.clock.gameSeconds;
    this.ticksSinceBase = 0;
  }

  private expectedClock(): number {
    return this.clockBase + this.ticksSinceBase * this.secondsPerTick;
  }

  private emitter(): Emit {
    return (event) => this.publish(event);
  }

  private publish(event: SimEvent): void {
    for (const listener of this.listeners) listener(event);
  }
}

/** Deep-copies a snapshot, migrating older versions to the current one. */
function cloneState(state: LoadableState): GameState {
  // State is plain JSON by design, so a JSON round trip is a complete deep copy and also
  // catches anything non-serializable sneaking in.
  const copy = JSON.parse(JSON.stringify(state)) as LoadableState;
  if (copy.version === 1) {
    return { ...copy, version: STATE_VERSION, heat: migrateHeatFromV1(copy.heat) };
  }
  if (copy.version !== STATE_VERSION) {
    throw new Error(
      `Unsupported game state version ${String((copy as { version: unknown }).version)}`,
    );
  }
  normalizeHeatState(copy);
  return copy;
}
