# Architecture

## Simulation is separate from rendering

```
            PLAYER INPUT
                 │
                 ▼  commands (plain data)
         @schedule-ii/simulation   ← headless, fixed tick, deterministic
                 │  state (read-only) + events
         ┌───────┴────────┐
         ▼                ▼
    Babylon.js         React UI
    3D rendering       HUD / menus
```

- **`packages/simulation`** owns all game state. It runs on fixed ticks (10 Hz by default), so
  production, heat and the clock behave the same at 30 FPS, 144 FPS, on a server, or in a test.
- Renderers and UI **read** `simulation.state` (typed as deep-readonly) and **subscribe** to events.
  They change the game only by calling `simulation.dispatch(command)`.
- Commands are plain serializable objects. The same commands can later be sent to an
  authoritative multiplayer server and validated there.
- Rejected commands change nothing and emit nothing.
- State is plain JSON (`snapshot()` / `load()`), which is what the save system (step 18) will
  persist. Rendered objects are rebuilt from state, never saved.

## Packages

| Package               | Purpose                                                                   | May import            |
| --------------------- | ------------------------------------------------------------------------- | --------------------- |
| `packages/shared`     | Money (integer cents), math, seeded RNG, `Result` type                    | nothing               |
| `packages/game-data`  | Balance tables: products, stations, properties, roles, heat, districts, … | nothing               |
| `packages/simulation` | Game state, fixed-tick loop, systems, commands, events                    | `shared`, `game-data` |
| `apps/client`         | Vite + React + Babylon.js browser game                                    | any package           |
| `apps/server`         | Fastify stub for future saves sync and multiplayer                        | any package           |

ESLint enforces the headless rule: anything under `packages/` that imports Babylon.js or React
fails lint.

## Money

All money in the simulation is **integer cents** (`Cents`) to avoid floating-point drift.
Game data is authored in whole dollars for readability and converted with `dollarsToCents`.

## Time

- Fixed simulation tick: `SIMULATION_CONFIG.ticksPerSecond` (10).
- Game clock: 1 real second = 1 game minute, so a full day takes 24 real minutes.
- Catch-up is capped at `maxTicksPerAdvance` ticks per frame so a backgrounded tab can't freeze
  the game when it returns.

## Heat

0–100 meter with six tiers from the design doc. Heat decays passively at a per-tier rate. Hitting
100 busts the player: they lose 15% of cash and ~25% of each inventory stack, business actions
lock for 60 game minutes, and heat resets to 30. Painful, never ruinous.
