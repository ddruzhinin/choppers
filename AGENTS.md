# Choppers

Chopper Duel starts as a shared-keyboard web game. Keep movement, hits, scoring and round transitions in packages/game-core. Use plain TypeScript there. Keep browser APIs, input mapping and Canvas 2D rendering in apps/web. Drive the model with player commands at fixed ticks so the same inputs can be tested headlessly.

Keep physics changes small and cover the behaviour they change. Run npm test and npm run build before handing over changes.
