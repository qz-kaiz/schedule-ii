# Handoff: state of development

Last updated 14 December 2026. Read this first, then `README.md` and
`documentation/architecture.md`.

## The project

**Schedule II** is a browser-based, stylized third-person tycoon game for adults, built with
Babylon.js and TypeScript in a pnpm monorepo. The game's name is Schedule II. The design plan
still says "Green District", which was a working title.

## Where things stand

| Plan phase              | Status                                                            |
| ----------------------- | ----------------------------------------------------------------- |
| 1. Planning             | Design plan, architecture and palette ready. Concept art pending. |
| 2. Engine foundation    | On `main`. See known step assist edge cases below.                |
| 3. Starter neighborhood | Apartment and first street playable on the feature branch.        |
| 4. Interactions         | Inventory logic only. Furniture is static. No inventory UI.       |
| 5. Business simulation  | Cash, sales, XP, levels and clock. No stations or orders yet.     |
| 6. Heat and events      | Heat, tiers, decay and bust penalties. No encounters or pursuit.  |
| 7–9                     | Property management, employees and vehicles pending.              |
| 10. UI and audio        | Debug overlay and controls hint. No gameplay HUD or audio yet.    |
| 11. Optimization        | Static boxes batched by material and shadow settings.             |
| 12. Testing and release | CI checks style, types, coverage, build and browser tests.        |

The client starts on WebGPU with a WebGL2 fallback. Use `?renderer=webgl` to force WebGL2.
Walk with WASD, sprint with Shift and jump with Space. Click to capture the mouse or drag to
look around. Use the wheel to zoom. The overlay shows the clock, cash, level, heat, frame rate,
renderer and player position.

## Phase 3 review

Codex leads design, implementation and testing. Claude reviews the changes before integration.
Compare `feat/phase-3-apartment-street` against `main`. The owner approves merges and pushes.

- Start at home, walk across the street to SUNSTOP and return over both curbs.
- Near the shop, turn to face home and move sideways. Check the awning at several pitches.
  A single camera collider spans all 15 stripes. Back up until the wall stops the player,
  then turn and sidestep past the windows. The camera should stay in front of the display.
- At the doorway, the camera stays on the player's side of the frame. The avatar fades out
  between 2 m and 1.45 m so the view stays clear at the threshold.
- Open `?world=yard` for the stairs, ramps, curb, ledge and crates.
- Verification on the feature branch covered 216 Vitest tests and three Chrome tests on WebGL2.
  The street tests use Havok to distinguish camera and player collisions.
- A fixed-step trace on the street round trip recorded three ticks without ground contact
  on each uphill curb. The same positions and heights occurred on `8b28789`. The overlay
  refreshes every 250 ms and can miss the short gap during step assist.
- Only the first block is playable. The shop is a facade and the boundary walls are temporary.
  The external Word tracker still reflects the phase 2 baseline.

## Phase 2 Git state

- `main` is pushed to `origin/main`. It holds phase 2 plus four rounds of review fixes and this
  file.
- `feat/phase-2-player-camera` holds the same work and is fully merged into `main`.
- `feat/foundation-steps-1-3` is merged into `main`. Its own remote branch is stale; ignore it.
- Workflow so far: commit on a feature branch, then `git merge --no-ff` into `main`. Pushing
  needs the owner's go-ahead.
- Commit messages end with a `Co-Authored-By:` attribution line.

## Known issues: step assist edge cases

Phase 2 went through five rounds of Codex review (model `gpt-6.3-astra`). Rounds 1–4 found real
bugs, all fixed and verified with Havok. The owner chose to push with round 5's findings recorded
here rather than fixed. Every one is invented terrain built to trip the step detector, and none of
these shapes exists in the game yet:

1. A 42° ramp that levels off just before a 0.34 m step: the level ground reads as a dip, so the
   step is measured as 0.376 m and rejected.
2. A missed ray at the end of a steep ramp: the slope is extended across the gap, so a 0.44 m
   ledge measures 0.26 m and gets climbed.
3. An 80° incline 4 cm wide ahead of a riser: during bisection the reference sample isn't
   checked against the slope limit, so a 0.55 m obstacle gets climbed.
4. A 34 cm pit before a platform: the dip-width check only counts samples below the base, so the
   pit is bridged as a seam and a 0.55 m riser gets climbed.
5. A 6 cm patch of slope right before a step: after bisection the scan jumps to the next coarse
   sample and skips the step.

The cause is that `findStepUp` (`apps/client/src/player/movement.ts`) tries to read steps on any
terrain, slopes included, using slope extrapolation, bisection and dip bridging. Each heuristic
has edge cases, and each review finds new ones.

Until this is fixed, follow a level-design rule: **put steps and curbs on flat ground, and build
anything next to a ramp as a ramp**, as the yard's stairs already are (they use an invisible ramp
collider).

The suggested fix, if these cases ever matter: make the step assist flat-ground only. Lift only
when the character stands on flat ground and the step's top is flat. Then the riser height is
exact, and the extrapolation, bisection and dip bridging can be deleted along with these cases.

## Running and checking

There is no global pnpm or corepack on this machine (Node 26). Run pnpm through npx:

```bash
npx -y pnpm@10.28.0 install
npx -y pnpm@10.28.0 dev     # http://localhost:5173
npx -y pnpm@10.28.0 check   # format check, lint, typecheck, unit tests
PLAYWRIGHT_CHROMIUM_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe" \
  npx -y pnpm@10.28.0 test:e2e
```

- To run some unit tests directly: `node node_modules/vitest/vitest.mjs run <path>`.
  `npx vitest` printed nothing here.
- `test:e2e` builds, then serves on port 4173, and **reuses a server already running there**.
  Stop any preview server first, or the tests run against a stale build.
- `.gitattributes` forces LF line endings. Prettier fails on CRLF files.
- Run `pnpm format` before `pnpm check`. Prettier also checks Markdown.

## Code map for phase 2

Read the "Player, camera and physics" section of `documentation/architecture.md`. The short
version:

- `apps/client/src/engine/createGame.ts`: builds the scene and runs one frame (simulation, then
  player, then camera, then render). It replaced the old `bootScene.ts`.
- `apps/client/src/engine/physics.ts`: loads Havok WebAssembly once (`?url` import, excluded
  from Vite's dependency pre-bundling). Layers are `WORLD` = 1, `PLAYER` = 2 and `CAMERA_ONLY` = 4.
  If the scene is disposed while Havok loads, it throws `SceneDisposedError`.
- `apps/client/src/player/movement.ts`: pure, unit-tested movement rules.
  - Camera-relative input, acceleration and braking, ground speed preserved on slopes.
  - Jump buffer (120 ms), coyote time (100 ms), air momentum.
  - Step detection (`findStepUp`), snap-down and landing settle.
- `apps/client/src/player/playerController.ts`: Babylon's `PhysicsCharacterController` on Havok,
  stepped at a fixed 60 Hz through the simulation package's `FixedTickLoop`, with render
  interpolation.
- `apps/client/src/camera/cameraMath.ts` and `thirdPersonCamera.ts`: orbit, zoom, collision
  against `WORLD` and `CAMERA_ONLY`, avatar fade when close.
- `apps/client/src/world/testYard.ts`: the grey-box course. Boxes take `visible: false`
  (invisible collider) and `solid: false` (decoration only).
- `packages/game-data/src/player.ts`: every movement and camera setting, plus key bindings.

Facts about Babylon's character controller that the code relies on:

- `keepDistance` is 0.05 m and `keepContactTolerance` is 0.1 m. Any surface within 0.15 m counts
  as support, which is why landings are settled down to `keepDistance`.
- When the character is supported, `integrate()` projects velocity onto the support surface. So
  during a step-up "glide" the code passes a flat normal; otherwise touching a step's edge turns
  walking forward into climbing.
- Havok's built-in step-up rejects curb-sized steps at walking speed with a 60 Hz step. That's
  why there is a custom step assist.
- A capsule on real stair geometry rocks on each edge and slows down. Stairs need an invisible
  ramp collider.

## How the physics was verified

Unit tests cover the pure rules, but behavior with Havok was checked in a real browser:

1. Temporarily add a per-step trace to `PlayerController.step()`: push
   `{z, foot, grounded, gliding, speed}` to `window.__trace`, plus a `window.__tp(x, y, z)`
   teleport.
2. Optionally add temporary boxes and ramps to `testYard.ts` for a given scenario.
3. Build, run `vite preview`, and drive it with a small Playwright script that holds keys and
   reads the trace.
4. **Remove the instrumentation before committing.** Check with `grep -n "__trace" -r apps/client`.

In `?world=yard`, the stairs and the 20° ramp climb to y ≈ 2 with no airborne frames.
The 60° ramp and the 0.8 m ledge block walking. A jump lands on the ledge. The curb is
crossed at walk and sprint speed. Landings rest about 0.05 m above the floor.

## The design plan

The plan lives outside the repo:
`C:\Users\unner\Documents\Codex\2026-12-13\gene\outputs\`

- `Green-District-Plan.docx` is the original. Leave it untouched.
- `Schedule-II-Plan.docx` is the working copy: the game is renamed, and the section 19 tracker
  (phase statuses and resume notes) is filled in. Record progress there.
- Section 22 defines the version 0.1 scope. The repo's older "roadmap steps 1–3" wording uses a
  different numbering from the plan's phases. Don't map them one to one.

## Next steps

1. Continue phase 3, the starter neighborhood (section 22: a 150 × 150 m neighborhood with an
   apartment, one purchasable property, a park and a shop). Next, build the shop interior.
   - Keep steps and curbs on flat ground (see "Known issues").
   - Keep the stair-ramp collider pattern.

## Rules to keep

- `packages/*` stay headless: ESLint fails any Babylon.js or React import there. Game state
  lives in `packages/simulation`; the client only reads state and dispatches commands.
- Money is integer cents (`Cents`). Game data is authored in dollars and converted.
- The simulation's saved state is version 2. Heat is stored as an exact floored value plus a
  carry, with a migration from version 1. See `packages/simulation/src/systems/heat.ts` and its
  regression tests before touching heat or saves.
- All tuning goes in `packages/game-data`, not in client code.
