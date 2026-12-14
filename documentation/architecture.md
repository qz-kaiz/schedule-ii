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

## Player, camera and physics

```
apps/client/src/
  engine/createGame.ts      builds the scene and runs one frame: simulation, player, camera, render
  engine/physics.ts         loads Havok (WebAssembly) once and defines collision layers
  player/input.ts           keyboard state from KEY_BINDINGS; queued presses for jump
  player/movement.ts        pure movement rules: acceleration, slopes, jump buffer, coyote time
  player/playerController.ts  Havok character controller stepped at a fixed 60 Hz
  player/avatar.ts          placeholder character mesh
  camera/cameraMath.ts      pure orbit, zoom, collision distance and avatar fade rules
  camera/thirdPersonCamera.ts  mouse look, wheel zoom and camera raycast
  world/buildWorld.ts       static mesh batches, ground and independent collision boxes
  world/starterStreet.ts    starter apartment, street and SUNSTOP exterior
  world/testYard.ts         grey-box course for tuning movement
```

- The player moves with Babylon's `PhysicsCharacterController` on **Havok**, stepped at a fixed
  60 Hz with the simulation's `FixedTickLoop`. Rendering interpolates between the last two
  steps, so motion looks smooth and plays the same at any frame rate.
- Movement and camera rules are pure functions (`movement.ts`, `cameraMath.ts`) with unit
  tests. The Babylon classes only feed them input and apply their results.
- Movement is camera-relative. Jump presses are buffered (120 ms) and allowed briefly after
  walking off an edge (coyote time, 100 ms). In the air the player keeps momentum and has
  limited control.
- Steps up to `maxStepHeight` are climbed by our own step assist: a row of short downward rays
  maps the ground ahead, and a riser that rises above the ground's own slope onto a flat top is
  a step. Ramps, crests and walls are left to Havok. During the climb the character glides flat
  over the step's edge. Small drops and slope crests snap back to the ground, and landings ease
  to the same foot clearance. Only a jump leaves the ground on purpose.
- Staircases use an invisible ramp collider through the step edges. A capsule on real step
  geometry rocks on each edge and loses speed.
- The camera pulls in immediately when its ray hits an obstruction and eases back out when
  the view clears. A close hit can bring the camera all the way to the orbit target.
  The avatar fades out and the orbit angles keep mouse look working at zero distance.
- All tuning (speeds, jump height, slope limit, camera distances, FOV, bindings) lives in
  `packages/game-data/src/player.ts`.

## World geometry and collision

By default, `createGame` loads the starter street and spawns the player in the apartment.
Use `?world=yard` for the physics course, or `?world=yard&renderer=webgl` to force WebGL2 there.

Both maps call `buildWorld(scene, boxes, ground)`. Box sizes and center positions are in metres.
The ground options specify the square's size, top height, Z center and optional texture.
The builder merges visible boxes by material and shadow setting. Road paint and small trim
receive shadows without casting them. Each solid box keeps an independent Havok body on a
transform node so merging render meshes preserves the collision shapes.

- `WORLD` blocks the player and the camera. Movement and step probes only query this layer.
- `CAMERA_ONLY` keeps the camera out of large decorations and on the player's side of the
  apartment doorway. Use `solid: 'camera'` for these boxes. Use `visible: false` for a hidden
  collider. SUNSTOP has separate camera boxes for the awning and the window display.
- `PLAYER` contains the character capsule. The camera ray ignores this layer.
- Use `solid: false` for decoration that should never obstruct movement or the view ray.
  The street's `trim` helper also disables shadow casting for these details.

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
