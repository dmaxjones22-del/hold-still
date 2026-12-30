# Hosting Hold Still on Render

The marketing site and the game are a Render **static site**. Online co-op and accounts use a separate Render **web service**, because static hosts do not pass WebSockets through. Both are defined in `render.yaml` in this repo.

Live co-op server: https://hold-still-coop-inf2.onrender.com  
Expected static site (after Blueprint sync): https://hold-still-site.onrender.com

## Blueprint services

| Blueprint name | Type | Purpose |
| --- | --- | --- |
| `hold-still-site` | static (always free; no `plan`/`region` in Blueprint) | Landing page + playable game (`/`, `/play/`) |
| `hold-still-coop` | web / Node (free) | WebSockets, rooms, account API — URL may be `hold-still-coop-inf2.onrender.com` |
| `hold-still-db` | Postgres (free) | Accounts and shared rooms |

Do not rename the existing co-op service or database, and do not change their plans, without Max’s approval.

## Set it up / sync

Do this once `render.yaml` is on `main`, or after changing it:

1. **Account.** Go to https://dashboard.render.com/register and sign up with GitHub (if needed).
2. **Blueprint.** The Blueprint is already connected to `maxthedeveloper123/hold-still`. Open it in the Render dashboard and **approve / apply** the sync when Render offers the new static site and env updates.
3. **Environment variables** on the co-op web service (from `render.yaml`):

   | Name | Value | What it does |
   | --- | --- | --- |
   | `ALLOWED_ORIGINS` | `https://hold-still-site.onrender.com,https://hold-still-58cb.apps.grok.bot` | Sites that may connect, separated by commas |
   | `CLIENT_IP_HEADER` | `cf-connecting-ip` | Where the join limit gets a player's address |
   | `NODE_VERSION` | `22` | Node version |
   | `SESSION_SECRET` | (dashboard secret) | Required for register/login and profile sync |
   | `TRUST_PROXY` | `1` | Trust Render’s forwarded client address |
   | `DATABASE_URL` | from `hold-still-db` | Postgres for accounts and rooms |

   If Render assigns the static site a URL other than `https://hold-still-site.onrender.com` (a suffix is common), update `ALLOWED_ORIGINS` and the Open Graph URLs in `index.html` / `play/index.html` to match, then redeploy.

4. **Check the co-op server.** Open `https://hold-still-coop-inf2.onrender.com/health`. It should show `"ok":true` (and `store: postgres` when the database is connected).
5. **Check the site.** Open the static site URL. `/` is the landing page; `/play/` is the game. Invite links shaped like `/?room=CODE` redirect to `/play/?room=CODE`.

`HOLD_STILL_COOP_URL` in `site-config.js` points the published game at the co-op server. On localhost the game uses the server it came from, unless you add `?server=`.

## What the free plan means

- The co-op server stops after 15 minutes without players, and takes about a minute to start again. The game says so and waits.
- Render may restart it at any time. That ends any round in progress.
- It includes 5 GB of outgoing traffic a month. We measured about 13 KB/s for a two-player round, so that is roughly 100 hours of two-player rounds, and fewer with more players.
- The free Postgres database for this project expires **January 29, 2027** — upgrade or migrate before then.

To keep the co-op server always on, change `plan: free` on that service only after Max approves a paid plan. Prices are at https://render.com/pricing.

## If it doesn't work

- **"Could not reach the co-op server."** Open `/health` on the address. If that works, `ALLOWED_ORIGINS` doesn't match the game's address. It needs `https://` and no slash at the end.
- **The game's address changed.** Update `ALLOWED_ORIGINS` in `render.yaml` (and sync the Blueprint).
- **"Too many attempts" for everyone.** `/health` should show your own public address as `ip`. If it doesn't, `CLIENT_IP_HEADER` is wrong.
