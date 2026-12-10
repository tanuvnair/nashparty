# nash.party agent notes

Static React + Vite site (GitHub Pages, `base: './'`). No backend, accounts, or API keys.

## Rules

- After making changes, run `npm run lint` and fix all errors. `@shadcn/lint` runs in strict mode: every rule is an error. Do not add `eslint-disable` comments to get around it.
- Also run `npm run build` and `npm test` before finishing a change.
- Routing is React Router v8 **declarative mode** only: `HashRouter`, `Routes`, `Route` from `react-router`. No `react-router-dom`, no data routers.
- UI is shadcn/ui (radix, `nova` preset). Check `npx shadcn@latest info` and `npx shadcn@latest docs <component>` before using a component. Use semantic tokens (`bg-card`, `text-muted-foreground`, `text-crimson`), never raw palette colors or arbitrary values.
- Three.js colors live in `src/stage/palette.ts`, not in Tailwind classes.
- TypeScript follows the Google TypeScript style guide: named exports only, no `any`, no default exports.
- Commit messages follow Conventional Commits.

## Architecture

- `src/network/p2p.ts` owns the single Trystero room. `src/stores/roomStore.ts` exposes an external store (`useSyncExternalStore` for React, `getSnapshot()` for the render loop).
- Only the verified admin (host) writes the shared `match` state. Moves are committed as SHA-256 hashes and revealed afterwards (`src/network/crypto.ts`).
- Game rules are pure functions in `src/games/resolvers/` and are unit tested.
- `src/stage/` is one persistent vanilla Three.js stage; React never drives its frame loop.
