# Chopper Duel bootstrap brief

Open the repository root in Codex. The starter implements the first local duel. Begin by running it and inspecting the existing files.

## Goal

Two people can finish a first-to-ten match in one browser window on one keyboard. Both helicopters and the whole arena stay visible. Players can accelerate, coast, reverse, fire, hit an opponent and crash. The first human playtest should establish how closely the drift matches the remembered DOS game.

## Architecture

| Layer | Owns | Contract |
|---|---|---|
| packages/game-core | Arena geometry, physics, projectiles, collisions, scores, respawns and victory | Advance one fixed tick from the two players’ commands. Operate in arena coordinates and keep time in ticks. |
| apps/web/keyboard.ts | Physical keys, simultaneous inputs, release and clearing held keys | Produce one movement and fire command per player. Future touch controls can produce the same commands. |
| apps/web/render.ts | Canvas drawing and visual feedback | Read the model state and draw it. All gameplay outcomes come from the core. |
| apps/web/main.ts | Browser lifecycle, timing, wiring and restart | Sample input, step the simulation at 60 Hz, then draw. |

Use TypeScript, Vite and Canvas 2D. Online play, Telegram invitations and mobile clients are later milestones. The first delivery targets a desktop keyboard.

## First Codex task — draw the helicopters

Use the [1993 DOS gameplay screenshot](https://dos.zone/images/containers/assets/backgrounds/zsbpcy.chopper.jpg/cf2af39a06de8040d2f8333a78d04de1.webp) as the visual reference. [Original game page](https://dos.zone/chopper-duel/). The frame is linked for design review. Draw both player sprites in the existing Canvas renderer.

1. Inspect the full frame for apparent helicopter size relative to the arena. Crop each helicopter for inspection and enlarge using nearest-neighbour scaling. If the reference is unavailable, report that before claiming a visual match.
2. Draw one basic helicopter silhouette with two player colour treatments, pink and green. Match the visible rotor span, cabin and tail proportions, and skids. Make the facing direction legible in both orientations.
3. Keep the change in the rendering layer. Preserve current movement, collision radii, controls, scoring and arena. Defer arena artwork and helicopter upgrades.
4. Provide a side-by-side reference and implementation preview for review, first at actual gameplay size, then enlarged without smoothing. Show both colours and facing directions. The test is whether two players can pick out their own helicopter and its heading in a glance.

## Verify the playable starter

1. Run npm ci, npm test and npm run build with Node 24 or later. Start npm run dev.
2. Play a round using both control sets. Check simultaneous movement and fire, coast after release, reversal near the island, scoring after a crash or hit, double knockout, restart and first-to-ten victory.
3. Record observed behaviour and any failures. The current drag, top speed and acceleration are starting values. Tune after the players give feedback on stopping distance and responsiveness.
4. For each change to the game rules, keep a focused headless regression test in tests/. Keep input and rendering changes in their respective browser modules.

The initial arena uses solid edges. Opposite horizontal input reverses the firing direction immediately while velocity changes gradually. Simultaneous losses award neither player a point. These are prototype decisions for playtesting.
