# Hold Still

A first-person browser horror game. Something down here is blind, and it is listening.

No build step for the client: open `index.html` over HTTP (ES modules). Online co-op uses a small Node server that also serves the static files.

## Solo (local)

```bat
play.cmd
```

or:

```powershell
powershell -ExecutionPolicy Bypass -File serve.ps1 -Port 8081
```

Then open http://localhost:8081/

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

Open http://localhost:8081/

1. Pick map / monster / mission on the title screen (map is fixed once the page loads).
2. **Host co-op** → create a room → share the **4-letter code** or the **invite link** (`?room=CODE`).
3. Friends **Join co-op** (or open the link) and enter a name.
4. Host presses **Start**. Everyone sees the same monster, items, and mission progress.
5. Optional text pings: use the chat box (bottom-left) during lobby/play.

### Co-op rules (short)

- Shared world: pickups, fuses, generator, lockers (one person each), mission items.
- Each player has their own flashlight, battery, stamina, and 3-slot inventory.
- **Downed + revive:** a caught player goes down; a teammate holds **E** nearby for a few seconds to revive. The team loses when everyone is down; wins when all living players escape.
- The Still One freezes if *any* survivor is watching it.
- In rescue, the NPC follows the nearest living player.
- If the host disconnects mid-game, the session ends. In the lobby, host migrates to another player.

## Tests

```bash
npm test                 # map integrity (node)
npm run test:coop        # starts server + 3 headless Chromium clients
```

The Python matrix smoke suite still lives at `tests/matrix-smoke.py` (needs Playwright + a static/coop server).

## Deploy

`npm start` serves HTTP + WebSockets on `PORT` (default 8081). Suitable for Grok Build Apps / any Node host that keeps a long-lived process.
