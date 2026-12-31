# Hold Still

A first-person browser horror game. Something down here is blind, and it is listening.

The marketing site is at `/`. The game is at `/play/`. Invite links may be `/play/?room=CODE` or the older `/?room=CODE` (which redirects to `/play/`).

Secondary threats are called **Strays** in the UI (settings, lobby, landing copy). Internal ids and URL params still use `wildcard` / `wildcards` / `wildcardChance` for compatibility; `?stray=` / `?strays=` are accepted as aliases.

The newer threats and items, their models and the kill clips still to be animated are in [docs/new-content-spec.md](docs/new-content-spec.md).

The client is static HTML + ES modules. Online co-op uses a small Node server that also serves the game locally.

## Solo (local)

```bat
play.cmd
```

or:

```powershell
powershell -ExecutionPolicy Bypass -File serve.ps1 -Port 8081
```

Then open http://localhost:8081/ for the site, or http://localhost:8081/play/ for the game.

## Co-op (2–4 players)

Needs Node 20+.

```bat
play-multiplayer.cmd
```

or:

```bash
npm install
npm start
```

Open http://localhost:8081/play/.

1. Pick map / monster / mission on the game title screen (map is fixed once the page loads).
2. **Host co-op** → share the **4-letter code** or invite link.
3. Friends enter the code under **Play co-op**, or open the invite link.
4. Host presses **Start**. Solo **Go in** still works as before.

### Co-op rules (short)

- Shared world: pickups, fuses, generator, lockers (one person each), mission items.
- Each player has their own flashlight, battery, stamina, and 3-slot inventory.
- **Downed + revive:** a caught player goes down; a teammate holds **E** nearby for a few seconds to revive. The team loses when everyone is down; wins once nobody is left inside and at least one player got out.
- The Still One freezes if *any* survivor is watching it.
- In rescue, the NPC follows the nearest living player.
- The host's browser runs the world. Other players' pickups, lockers and revives are requests it confirms.
- A player who drops has 15 seconds to reconnect to the same place.
- If the host stays disconnected mid-game, the session ends. In the lobby, host migrates to another player.

### Source link

`site-config.js` has `showSource: true` (repo is public). Set it to `false` to hide the GitHub link in the credits.

## Tests

```bash
npm test                 # map integrity, monster behaviour, and the rules of the newer threats and items
node tests/new-threats-smoke.mjs   # each newer threat and item in a real browser
npm run test:server      # WebSocket server: bad input, limits, public files, reconnecting
npm run test:coop        # 3 headless clients sync check
npm run test:coop-rules  # co-op rules and lobby in real browsers
npm run test:coop-remote # co-op with the co-op server on another origin than the game
npm run test:ui          # every screen, the HUD, settings and key bindings in real browsers
npm run test:items       # spawns, picks up, holds and uses every carryable item in a real browser
npm run test:all         # all of the above
python3 tests/matrix-smoke.py http://127.0.0.1:8081   # every map x monster x mission; needs a running server and Playwright for Python
```

If a port is taken, choose another: `SYNC_TEST_PORT` for `test:coop`, `COOP_TEST_PORT` for `test:coop-rules`, `REMOTE_TEST_PORT` for `test:coop-remote` (which also uses the port after it), `UI_TEST_PORT` for `test:ui`, `ITEMS_TEST_PORT` for `test:items`.

## Deploy

`npm start` serves HTTP + WebSockets on `PORT` (default 8081) for any Node host that keeps one long-lived process. Rooms live in memory.

Production hosting is on Render via `render.yaml`: a free static site (`hold-still-site`) serves `dist/` (landing + `/play/` game), and the existing Node co-op service handles WebSockets and accounts. `npm run build` copies public files into `dist/`. `HOLD_STILL_COOP_URL` in `site-config.js` points the game at the co-op server. Steps are in [docs/COOP-HOSTING.md](docs/COOP-HOSTING.md), and every setting is in `.env.example`. To try another server without changing the setting, open `/play/?server=https://…`.

An alternate function-based host still exists (`api/server.mjs`, `vercel.json`) but is not the current setup.

Only the files and folders listed in `server/public-files.mjs` are ever served. Add new public ones there.
