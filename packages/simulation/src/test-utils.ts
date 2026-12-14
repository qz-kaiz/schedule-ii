import type { SimEvent } from './events';
import { createInitialState, type GameState, type InitialStateOptions } from './state';

/** Fresh state plus an emit function that records events, for system-level tests. */
export function setup(options: InitialStateOptions = {}): {
  state: GameState;
  events: SimEvent[];
  emit: (e: SimEvent) => void;
} {
  const events: SimEvent[] = [];
  return { state: createInitialState(options), events, emit: (e) => events.push(e) };
}

export function eventsOfType<T extends SimEvent['type']>(
  events: readonly SimEvent[],
  type: T,
): Extract<SimEvent, { type: T }>[] {
  return events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
}
