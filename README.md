# Hold Still

A first-person browser horror game. Something down here is blind, and it is listening.

The public site lives at `/`. The game is at `/play/`. Invite links use `/play/?room=CODE` (a root `?room=` also redirects there).

No build step for the client: static HTML + ES modules. Online co-op uses a small Node server that also serves the site.

## Solo (local)

```bat
play.cmd
```

or:

```powershell
powershell -ExecutionPolicy Bypass -File serve.ps1 -Port 8081
```

Then open http://localhost:8081/play/

## Co-op + site (2–4 players)

Needs Node 20+.

```bat
play-multiplayer.cmd
```

or:

```bash
npm install
npm start
```

Open http://localhost:8081/ for the landing page, or http://localhost:8081/play/ for the game.

1. Pick map / monster / mission on the game title screen (map is fixed once the page loads).
2. **Host co-op** → share the **4-letter code** or invite link.
3. Friends join via the site (**Join with code**) or open `/play/?room=CODE`.
4. Host presses **Start**. Solo **Go in** still works as before.

### Co-op rules (short)

- Shared world: pickups, fuses, generator, lockers (one person each), mission items.
- Each player has their own flashlight, battery, stamina, and 3-slot inventory.
- **Downed + revive:** a caught player goes down; a teammate holds **E** nearby for a few seconds to revive. The team loses when everyone is down; wins when all living players escape.
- The Still One freezes if *any* survivor is watching it.
- In rescue, the NPC follows the nearest living player.
- If the host disconnects mid-game, the session ends. In the lobby, host migrates to another player.

### Source link on the site

`site-config.js` has `showSource: true` (repo is public). Set it to `false` to hide the GitHub links in the nav, hero, changelog, and footer.

## Tests

```bash
npm test                 # map integrity and monster behaviour
npm run test:coop        # 3 headless clients sync check
npm run capture          # refresh media/screenshots/*.jpg for the gallery
```

## Deploy

`npm start` serves HTTP + WebSockets on `PORT` (default 8081). Suitable for Grok Build Apps / any Node host that keeps a long-lived process.
