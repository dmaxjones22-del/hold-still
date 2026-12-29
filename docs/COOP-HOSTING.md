# Hosting the co-op server

The site and the game stay where they are, at https://hold-still-58cb.apps.grok.bot. Only the co-op server moves, because the site's host doesn't pass WebSockets through. It runs on [Render](https://render.com) from `render.yaml` in this repo.

## Set it up

Do this once `render.yaml` is on `main`.

1. **Account.** Go to https://dashboard.render.com/register and sign up with GitHub.
2. **Start a Blueprint.** In the dashboard choose **New > Blueprint**.
3. **Connect the repo.** Give Render access to `dmaxjones22-del/hold-still` when GitHub asks (only that repo is needed), then choose **Connect** next to it.
4. **Deploy.** Enter any Blueprint name, such as `hold-still`. Leave the branch on `main`. Render lists one free web service, `hold-still-coop`. Choose **Deploy Blueprint**.
5. **Environment variables.** There is nothing to type in. `render.yaml` sets them:

   | Name | Value | What it does |
   | --- | --- | --- |
   | `ALLOWED_ORIGINS` | `https://hold-still-58cb.apps.grok.bot` | Sites that may connect, separated by commas |
   | `CLIENT_IP_HEADER` | `cf-connecting-ip` | Where the join limit gets a player's address |
   | `NODE_VERSION` | `22` | Node version |

   Leave `DATABASE_URL` unset. Rooms are then kept in memory, which is right for one server.
6. **Copy the address.** When the service says **Live**, open it and copy the address under its name. It looks like `https://hold-still-coop.onrender.com`, but Render may add letters to it.
7. **Check it.** Open that address with `/health` on the end. It should show `"ok":true`.
8. **Paste the address** into `site-config.js`, on `main`:

   ```js
   window.HOLD_STILL_COOP_URL = 'https://hold-still-coop.onrender.com';
   ```

9. **Republish the site.** The published game uses the new address only after that.

To try the server before step 9, once a version of the game with this setting is published, open `https://hold-still-58cb.apps.grok.bot/play/?server=` with the address on the end.

The setting only affects the published game. On localhost the game uses the server it came from, unless you add `?server=`.

## What the free plan means

- The server stops after 15 minutes without players, and takes about a minute to start again. The game says so and waits.
- Render may restart it at any time. That ends any round in progress.
- It includes 5 GB of outgoing traffic a month. We measured about 13 KB/s for a two-player round, so that is roughly 100 hours of two-player rounds, and fewer with more players.

To keep it always on, change `plan: free` in `render.yaml` to a paid plan. Prices are at https://render.com/pricing.

## If it doesn't work

- **"Could not reach the co-op server."** Open `/health` on the address. If that works, `ALLOWED_ORIGINS` doesn't match the game's address. It needs `https://` and no slash at the end.
- **The game's address changed.** Update `ALLOWED_ORIGINS` in `render.yaml`.
- **"Too many attempts" for everyone.** `/health` should show your own public address as `ip`. If it doesn't, `CLIENT_IP_HEADER` is wrong.
