# nashparty

Peer-to-peer game theory party games to ruin friendships. Zero servers, zero sign-ups, 100% browser-based.

The site is a static bundle (Vite, `base: './'`) that works on GitHub Pages. Rooms are formed directly between browsers with [Trystero](https://github.com/dmotz/trystero) over public Nostr relays.

## Games

| Game | Idea |
| --- | --- |
| Pass the Bomb | A hidden fuse. Type a word that fits the topic to pass the bomb on. |
| Dead Man's Switch | Hold to earn points, let go before a hidden timer ends. |
| Overclock | Add 1, 5, or 10 to a shared meter. Cross the hidden limit and you get nothing. |
| Red or Blue | Stag hunt. Red is safe, Blue only pays if half the room joins. |
| Two-Thirds | Level-k reasoning. Closest to two thirds of the average wins. |

Before every game, each player reads the rules and taps ready. The host chooses in the lobby what percent of the room must be ready (100 by default), and no clock runs until that many are.

## How cheating is prevented

1. **Commit.** Each device publishes `SHA-256(move : salt : round : userId)`. Nothing else leaves the device.
2. **Reveal.** Once every commitment is visible, each device publishes its move and salt.
3. **Verify.** Every peer re-hashes every reveal. A mismatch voids that move and shows a tamper warning.
4. **Recompute.** Scores are recalculated locally from verified reveals. If the host's published numbers disagree, you are told.

The invite link is an 8-digit room code, `#/48291736`. The player who opens the room is the host; every peer drops match updates from anyone else.

## Stack

- React 19, Vite 8, Tailwind v4, shadcn/ui (`nova` preset)
- React Router v8 in declarative mode (`HashRouter`)
- One persistent vanilla Three.js stage (`WebGPURenderer` with a WebGL2 fallback), procedural geometry only
- `motion` springs for the HUD, a procedural Web Audio synth, haptics through `navigator.vibrate`
- `@shadcn/lint` with every rule set to `error`

## Develop

```sh
npm install
npm run dev      # http://localhost:5173
npm run lint     # must be clean
npm test         # Vitest: crypto, host planner, and every game resolver
npm run build    # type-check and production bundle in dist/
```

Open the invite link in a second browser tab to play against yourself. Each tab keeps its own identity.

## Deploy

Push to `main`. `.github/workflows/deploy.yml` lints, tests, builds, and publishes `dist/` to GitHub Pages. In the repository settings, set Pages to deploy from GitHub Actions.

## Notes

- Public Nostr relays carry only encrypted WebRTC signaling. Gameplay runs peer to peer.
- `prefers-reduced-motion` disables camera drift, shake, and spring motion. The sound toggle is in the room header.
- Bloom is only enabled on fine pointers without data saver. The stage lowers its resolution, then drops bloom, if the frame rate sags.
