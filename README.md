# Schedule II

A browser-based, stylized third-person tycoon game for adults (18+), built with Babylon.js and
TypeScript. You start broke in a tiny apartment and grow an underground empire of fictional,
arcade-style products: cultivate, fill orders, buy property, hire staff, automate, and keep the
heat down.

> **Status:** foundation plus player and camera (roadmap steps 1–3 and plan phase 2). You walk,
> sprint and jump a placeholder character around a physics test yard with a third-person camera.
> Gameplay systems arrive in later steps.

## Requirements

- Node.js 22.13+, 24 or 26+ (see `.nvmrc`). Node 23 and 25 aren't supported by the pinned
  ESLint and Vitest.
- pnpm 10 (`corepack enable` picks up the pinned version from `package.json`)

## Getting started

```bash
pnpm install
pnpm dev            # client at http://localhost:5173
```

You should see a test yard (stairs, ramps, a curb, a ledge, crates) with a placeholder character.
The overlay in the top-left shows FPS, the renderer (WebGPU, or WebGL2 as a fallback), the in-game
clock ticking one game minute per real second, cash, level, heat and the player's position. Add
`?renderer=webgl` to the URL to force WebGL2.

| Control           | Action                                                     |
| ----------------- | ---------------------------------------------------------- |
| W A S D / arrows  | Move, relative to the camera                               |
| Shift             | Sprint                                                     |
| Space             | Jump                                                       |
| Click, then mouse | Look around (pointer lock; Esc releases). Or drag to look. |
| Mouse wheel       | Zoom the camera                                            |

Key bindings, speeds and camera limits live in `packages/game-data/src/player.ts`.

## Scripts

Run from the repo root.

| Command              | What it does                                                         |
| -------------------- | -------------------------------------------------------------------- |
| `pnpm dev`           | Start the client dev server                                          |
| `pnpm dev:server`    | Start the Fastify server stub on `http://127.0.0.1:3000` (`/health`) |
| `pnpm build`         | Production build of the client (`apps/client/dist`)                  |
| `pnpm typecheck`     | `tsc` across every workspace package                                 |
| `pnpm lint`          | ESLint (type-aware), including the "packages stay headless" rule     |
| `pnpm format`        | Prettier write; `pnpm format:check` to verify                        |
| `pnpm test`          | All Vitest unit tests                                                |
| `pnpm test:coverage` | Unit tests with coverage (simulation must stay above 90% lines)      |
| `pnpm test:e2e`      | Playwright: builds, serves, checks boot, walking and jumping         |
| `pnpm check`         | Format check, lint, typecheck and tests in one go                    |

Before the first `pnpm test:e2e`, install a browser once with
`pnpm --filter @schedule-ii/client exec playwright install chromium`, or point at an existing
Chrome with `PLAYWRIGHT_CHROMIUM_PATH=/path/to/chrome pnpm test:e2e`.

## Repository layout

```
apps/
  client/        Vite + React + Babylon.js game (src/ folders follow the design doc)
  server/        Fastify stub for future saves sync and multiplayer
packages/
  shared/        Money in integer cents, math, seeded RNG, Result type
  game-data/     All balance data: products, stations, properties, roles, heat, districts, palette
  simulation/    Headless fixed-tick game state: clock, wallet, inventory, XP/levels, heat
blender/         Source art (.blend), exported to apps/client/public/models
tools/           Build-time scripts
tests/           Cross-package integration tests
documentation/   Architecture notes
```

Read [documentation/architecture.md](documentation/architecture.md) for how the simulation,
renderer and UI fit together.

## Balancing

Every number a designer might tune lives in `packages/game-data/src`. Change values there; no
game code needs to move. `pnpm test` validates the tables (unique ids, heat tiers covering 0–100,
districts tiling the 800 × 800 m map, and so on).

## Using the simulation

```ts
import { Simulation } from '@schedule-ii/simulation';

const sim = new Simulation(); // $250, day 1 08:00, level 1, heat 0
sim.subscribe((event) => console.log(event)); // 'level:up', 'heat:busted', ...

sim.dispatch({ type: 'add-item', itemId: 'backyard-blue', quantity: 4, quality: 60 });
sim.dispatch({ type: 'sell-product', productId: 'backyard-blue', quantity: 4 });
// -> { ok: true, value: { revenue: 11000, xp: 20, heat: 2 } }   (revenue in cents)

sim.advance(16.7); // feed real frame time; runs fixed 10 Hz ticks underneath
const save = sim.snapshot(); // plain JSON
```

## Content note

Products, production and policing are fictional and arcade-like by design: invented product
names, abstract production stats, and a game-specific heat system.
