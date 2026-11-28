# Chopper Duel

A two-player arcade helicopter duel for one keyboard. Open this folder in Codex to work on the project.

## Run locally

With Node.js 24 or later, run these commands from this folder.

    npm install
    npm run dev

Open the local address printed by Vite. Pink uses WASD and F. Green uses the arrow keys and slash. Keys accelerate the helicopter. Release to drift. The last horizontal input sets the firing direction.

Hit your opponent or survive their crash to score. The island, side walls, and floor cause crashes. Helicopters can slide safely along the ceiling. A simultaneous knockout is a draw. First to ten wins. Select New match to reset.

## Develop

Run `npm test` for headless simulation tests and `npm run build` for type checking and a static production build in apps/web/dist.

The 60 Hz model lives in packages/game-core/duel.ts. Tuning values are provisional. During the first playtest, try releasing and reversing both axes near the island and compare braking distance with your memory of the DOS game.
