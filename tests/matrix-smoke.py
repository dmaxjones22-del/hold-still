#!/usr/bin/env python3
"""
Merged Hold Still test suite:
1. Title screen layout check at 1366x768 and 1920x1080 + screenshots.
2. Full maps x monsters x missions matrix (10 simulated seconds each, 0 console errors).
3. Scripted mission completion on new maps (fuses/flooded, keycard/school, radio/mine, rescue/school) + rescue lose check,
   and the six newer missions on every map, with screenshots of their results.
4. Sampled wildcard loads + monster x inventory noise checks (music box & bottle vs Hollow, Crawler, Still One).
5. Gameplay & survivor screenshots to test-results/ (or $SCREENS_DIR), as merged-*.png.
"""
import json, math, os, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8821"
PART = sys.argv[2] if len(sys.argv) > 2 else "all"
SCREENS = Path(os.environ.get("SCREENS_DIR", Path(__file__).resolve().parent.parent / "test-results"))
SCREENS.mkdir(parents=True, exist_ok=True)

MAPS = ["original", "flooded", "school", "mine", "forest", "warehouse", "hospital", "farm", "subway", "lodge"]
MONSTERS = ["watcher", "still", "hollow", "crawler", "mimic", "tally", "moth", "lullaby", "taxidermist", "grinner",
            "wraith", "mourner", "cold", "inquisitor", "sleeper", "rot"]
WILDCARDS = ["hunger", "faceless", "tenant", "collector", "hostess", "echo", "hush", "shadow", "puppeteer", "swarm"]
MISSIONS = ["fuses", "keycard", "radio", "rescue", "dawn", "getaway", "evidence", "beacons", "supply", "lockdown"]

failures = []

def record(name, ok, detail=""):
    tag = "PASS" if ok else "FAIL"
    print(f"{tag} {name}" + (f" :: {detail}" if detail else ""), flush=True)
    if not ok:
        failures.append((name, detail))

def goto_game(page, map_id="original", monster_id="watcher", mode_id="fuses", wildcard=None):
    params = ["debug"]
    if map_id != "original":
        params.append(f"map={map_id}")
    params.append(f"monster={monster_id}")
    if mode_id != "fuses":
        params.append(f"mode={mode_id}")
    if wildcard is None:
        params.append("wildcard=off")
    elif wildcard:
        params.append(f"wildcard={wildcard}")
    url = f"{BASE}/?" + "&".join(params)
    page.goto(url, wait_until="domcontentloaded")
    page.wait_for_function("window.holdStill !== undefined", timeout=15000)

def start_solo(page):
    page.click('[data-action="play"]')
    page.click('[data-action="freeplay"]')
    page.click('[data-action="start-solo"]')
    page.wait_for_function("window.holdStill?.game?.mode === 'playing'", timeout=90000)

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, executable_path="/usr/bin/google-chrome", args=[
        "--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"
    ])

    if PART in ("all", "completions"):
      # ---- 1. Start screen checks at 1366x768 and 1920x1080 ----
      for w, h, fname in [(1366, 768, "merged-start-1366.png"), (1920, 1080, "merged-start.png")]:
          ctx = browser.new_context(viewport={"width": w, "height": h})
          page = ctx.new_page()
          errs = []
          page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
          page.on("pageerror", lambda e: errs.append(str(e)))
          goto_game(page, "original", "watcher", "fuses")
          page.wait_for_timeout(400)
          def outside(selectors):
              return page.evaluate("""(selectors) => selectors.filter((selector) => {
                const found = [...window.holdStill.ui.root.querySelectorAll(selector)];
                return !found.length || found.some((el) => {
                  const r = el.getBoundingClientRect();
                  return r.top < 0 || r.left < 0 || r.bottom > innerHeight + 2 || r.right > innerWidth + 2;
                });
              })""", selectors)
          menu_out = outside([".menu-btn", ".menu-run", ".warning"])
          page.screenshot(path=str(SCREENS / fname))
          page.click('[data-action="play"]')
          page.click('[data-action="freeplay"]')
          page.wait_for_timeout(250)
          # Solo setup scrolls inside .content — require map pick + Go in reachable, not every card at once.
          setup_ok = page.evaluate("""() => {
            const root = window.holdStill.ui.root;
            const content = root.querySelector('.page-mode > .content');
            const fits = (el) => {
              if (!el) return false;
              const r = el.getBoundingClientRect();
              return r.bottom <= innerHeight + 2 && r.top >= -2 && r.right <= innerWidth + 2 && r.left >= -2;
            };
            if (content) content.scrollTop = 0;
            const mapOk = fits(root.querySelector('[data-pick="map"]'));
            if (content) content.scrollTop = content.scrollHeight;
            root.querySelector('[data-action="start-solo"]')?.scrollIntoView({ block: 'end', inline: 'nearest' });
            const startOk = fits(root.querySelector('[data-action="start-solo"]'));
            return mapOk && startOk;
          }""")
          mission_count = page.locator('[data-pick="mission"]').count()
          page.evaluate("window.holdStill.ui.show('howto')")
          controls = page.inner_text(".control-list")
          has_inv_ctrl = all(text in controls for text in ("1", "2", "3", "Wheel", "Use the selected item"))
          record(f"start-screen-{w}x{h}", not menu_out and setup_ok and has_inv_ctrl and mission_count >= 10 and not errs, json.dumps({
              "menuOut": menu_out, "setupOk": setup_ok, "hasInvCtrl": has_inv_ctrl,
              "missionCount": mission_count, "errors": errs
          }))
          ctx.close()

    if PART == "all" or PART.startswith("map:"):
      run_maps = [PART.split(":", 1)[1]] if PART.startswith("map:") else MAPS
      # ---- 2. Full maps × monsters × missions matrix (wildcards off) ----
      # One context per map (since changing map reloads, while monster & mission can switch via URL)
      ctx = browser.new_context(viewport={"width": 1280, "height": 720})
      page = ctx.new_page()
      matrix_passed = 0
      matrix_failed = []
      combos = len(run_maps) * len(MONSTERS) * len(MISSIONS)
      t0 = time.time()
      for map_id in run_maps:
          for monster_id in MONSTERS:
              for mode_id in MISSIONS:
                  errs = []
                  on_con = lambda m: errs.append(m.text) if m.type == "error" else None
                  on_err = lambda e: errs.append(str(e))
                  page.on("console", on_con)
                  page.on("pageerror", on_err)
                  try:
                      goto_game(page, map_id, monster_id, mode_id)
                      res = page.evaluate("""async () => {
                        const { game, renderer, post, menuModelsReady } = window.holdStill;
                        renderer.setAnimationLoop(null);
                        await menuModelsReady;
                        await game.start();
                        const keys = new Set();
                        const dt = 1 / 30;
                        for (let i = 0; i < 300; i++) {
                          // Gentle movement forward for 1s then stop so we exercise movement & stillness
                          if (i === 15) keys.add('KeyW');
                          if (i === 45) keys.delete('KeyW');
                          game.update(dt, keys);
                        }
                        post.render(game.scene, game.camera, game.time, game.look);
                        const invItems = game.world.items.filter(i => ['bottle','battery','musicbox','adrenaline','salts'].includes(i.kind) && !i.taken).length;
                        const visibleFuses = game.world.items.filter(i => i.kind === 'fuse' && !i.taken).length;
                        const objThings = game.objectives.active ? game.objectives.things.length : 0;
                        return {
                          map: game.level.map ? game.level.map.id : 'original',
                          monster: game.monster.kind,
                          mission: game.objectives.mission,
                          mode: game.mode,
                          invItems,
                          visibleFuses,
                          objThings,
                          seconds: +game.seconds.toFixed(1),
                        };
                      }""")
                      ok = (
                          not errs
                          and res["map"] == map_id
                          and res["monster"] == monster_id
                          and res["mission"] == mode_id
                          and res["invItems"] >= 10
                          and (res["visibleFuses"] == 0 if mode_id != "fuses" else res["visibleFuses"] >= 3)
                          and (res["objThings"] > 0 if mode_id not in ("fuses", "dawn") else True)
                          and res["seconds"] >= 9.5
                      )
                      if ok:
                          matrix_passed += 1
                      else:
                          matrix_failed.append((f"{map_id}/{monster_id}/{mode_id}", res, errs))
                  except Exception as exc:
                      matrix_failed.append((f"{map_id}/{monster_id}/{mode_id}", None, [str(exc)]))
                  finally:
                      page.remove_listener("console", on_con)
                      page.remove_listener("pageerror", on_err)

      record(f"matrix-{PART} ({time.time()-t0:.1f}s)", len(matrix_failed) == 0, f"{matrix_passed}/{combos} passed; failed={matrix_failed[:3]}")
      ctx.close()

      # ---- 2b. Sampled main + wildcard smoke (wildcards forced via URL) ----
      ctx = browser.new_context(viewport={"width": 1280, "height": 720})
      page = ctx.new_page()
      wild_failed = []
      samples = [
          ("watcher", "hunger", "fuses"),
          ("hollow", "faceless", "keycard"),
          ("still", "tenant", "radio"),
          ("crawler", "collector", "rescue"),
          ("mimic", "hostess", "fuses"),  # faceless/echo blocked with mimic
          ("tally", "echo", "fuses"),
          ("moth", "hush", "fuses"),
          ("lullaby", "shadow", "fuses"),
          ("watcher", "puppeteer", "rescue"),
          ("still", "swarm", "fuses"),
          ("taxidermist", "hunger", "fuses"),
          ("grinner", "echo", "fuses"),
      ]
      for monster_id, wild_id, mode_id in samples:
          errs = []
          on_con = lambda m: errs.append(m.text) if m.type == "error" else None
          on_err = lambda e: errs.append(str(e))
          page.on("console", on_con)
          page.on("pageerror", on_err)
          try:
              goto_game(page, "original", monster_id, mode_id, wildcard=wild_id)
              res = page.evaluate("""async () => {
                const { game, renderer, menuModelsReady } = window.holdStill;
                renderer.setAnimationLoop(null);
                await menuModelsReady;
                await game.start();
                const keys = new Set();
                const dt = 1 / 30;
                for (let i = 0; i < 300; i++) game.update(dt, keys);
                const wild = game.wildcard;
                return {
                  monster: game.monster.kind,
                  wildcard: game.wildcardId || wild?.kind || null,
                  wildFinite: !wild || Number.isFinite(wild.x + wild.z),
                  finite: Number.isFinite(game.monster.x + game.monster.z),
                };
              }""")
              ok = (
                  not errs
                  and res["monster"] == monster_id
                  and res["finite"]
                  and res["wildFinite"]
                  and res["wildcard"] == wild_id
              )
              if not ok:
                  wild_failed.append((f"{monster_id}+{wild_id}/{mode_id}", res, errs))
          except Exception as exc:
              wild_failed.append((f"{monster_id}+{wild_id}", None, [str(exc)]))
          finally:
              page.remove_listener("console", on_con)
              page.remove_listener("pageerror", on_err)
      record("wildcard-samples", len(wild_failed) == 0, str(wild_failed[:3]))
      ctx.close()

    if PART in ("all", "completions"):
      # ---- 3. Scripted Mission Completions on New Maps (monster parked) ----
      ctx = browser.new_context(viewport={"width": 1366, "height": 768})
      page = ctx.new_page()
      errs = []
      page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
      page.on("pageerror", lambda e: errs.append(str(e)))

      def park_monster():
          page.evaluate("""() => {
            const g = window.holdStill.game;
            window.holdStill.renderer.setAnimationLoop(null);
            const spot = g.level.find('M')[0];
            g.monster.update = function(dt) { this.x = spot.x; this.z = spot.z; this.animate(dt); };
            g.monster.hear = function() {};
          }""")

      def approach_and_use(target_expr):
          return page.evaluate(f"""() => {{
            const g = window.holdStill.game;
            const p = g.player;
            const t = {target_expr};
            if (!t) return {{ ok: false, reason: 'no target' }};
            const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];
            let placed = false;
            for (const [dx, dz] of dirs) {{
              for (const dist of [1.1, 0.85, 1.4]) {{
                const x = t.x + dx * dist, z = t.z + dz * dist;
                const cell = g.level.cellAt(x, z);
                if (cell && !g.level.blocksMovement(cell)) {{
                  p.x = x; p.z = z; p.yaw = Math.atan2(-(t.x - x), -(t.z - z)); p.pitch = 0;
                  g.update(0.05, new Set());
                  if (g.target && (g.target === t || g.target.kind === t.kind)) {{ placed = true; break; }}
                }}
              }}
              if (placed) break;
            }}
            if (!placed) {{
              p.x = t.x; p.z = t.z; g.update(0.05, new Set());
            }}
            g.act('interact');
            g.update(0.05, new Set());
            return {{ ok: true, kind: t.kind, mode: g.mode, unlocked: g.objectives.exitUnlocked, exitOpen: g.level.exitOpen }};
          }}""")

      def walk_out_exit():
          return page.evaluate("""() => {
            const g = window.holdStill.game;
            const [exit] = g.level.find('X');
            g.player.x = exit.x;
            g.player.z = exit.z;
            for (let i = 0; i < 120; i++) {
              g.update(0.033, new Set());
              if (g.mode === 'over') break;
            }
            return {
              mode: g.mode,
              escaped: window.holdStill.ui.screen === 'results' && window.holdStill.ui.result.escaped,
              title: window.holdStill.ui.result.title,
              note: window.holdStill.ui.result.note,
            };
          }""")

      # 3a. Fuses on flooded
      errs.clear()
      goto_game(page, "flooded", "hollow", "fuses")
      start_solo(page)
      park_monster()
      for _ in range(3):
          approach_and_use("g.world.items.find(i => i.kind === 'fuse' && !i.taken)")
      approach_and_use("g.interactables.find(i => i.kind === 'generator')")
      end_fuses = walk_out_exit()
      record("complete-fuses-on-flooded", end_fuses["escaped"] and not errs, json.dumps(end_fuses))

      # 3b. Keycard on school
      errs.clear()
      goto_game(page, "school", "still", "keycard")
      start_solo(page)
      park_monster()
      approach_and_use("g.objectives.things.find(t => t.kind === 'keycard')")
      for idx in range(3):
          approach_and_use(f"g.objectives.notes[{idx}]")
      approach_and_use("{ kind: 'lockedExit', x: g.world.exit.x, z: g.world.exit.z - 0.1 }")
      end_keycard = walk_out_exit()
      record("complete-keycard-on-school", end_keycard["escaped"] and not errs, json.dumps(end_keycard))

      # 3c. Radio on mine
      errs.clear()
      goto_game(page, "mine", "crawler", "radio")
      start_solo(page)
      park_monster()
      approach_and_use("g.objectives.radioThing")
      approach_and_use("g.objectives.cradleThing")
      end_radio = walk_out_exit()
      record("complete-radio-on-mine", end_radio["escaped"] and not errs, json.dumps(end_radio))

      # 3d. Rescue on school (plus survivor curled & following screenshots!)
      errs.clear()
      goto_game(page, "school", "watcher", "rescue")
      start_solo(page)
      park_monster()
      # Position player facing curled survivor with flashlight on for merged-survivor-curled.png
      page.evaluate("""() => {
        const { game: g, post } = window.holdStill;
        const s = g.objectives.survivor;
        const p = g.player;
        p.flashlightOn = true;
        p.battery = 1;
        g.look.fade = 0;
        const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]];
        for (const [dx, dz] of dirs) {
          const x = s.x + dx * 1.9, z = s.z + dz * 1.9;
          if (!g.level.blocksMovement(g.level.cellAt(x, z))) {
            p.x = x; p.z = z;
            p.yaw = Math.atan2(-(s.x - x), -(s.z - z));
            p.pitch = -0.22;
            // Turn survivor slightly toward player so face/bandage/jacket show nicely
            g.objectives.survivorModel.group.rotation.y = Math.atan2(x - s.x, z - s.z) + 0.35;
            break;
          }
        }
        for (let i = 0; i < 15; i++) g.update(0.033, new Set());
        g.look.fade = 0;
        post.render(g.scene, g.camera, g.time, g.look);
      }""")
      page.screenshot(path=str(SCREENS / "merged-survivor-curled.png"))

      # Help survivor up, walk a few steps so they stand & limp-follow, take merged-survivor-following.png
      approach_and_use("g.objectives.survivorThing")
      page.evaluate("""() => {
        const { game: g, post } = window.holdStill;
        const s = g.objectives.survivor;
        const p = g.player;
        // Let stand-up animation complete and let survivor walk toward player
        for (let i = 0; i < 45; i++) g.update(0.033, new Set());
        const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]];
        for (const [dx, dz] of dirs) {
          const x = s.x + dx * 2.2, z = s.z + dz * 2.2;
          if (!g.level.blocksMovement(g.level.cellAt(x, z))) {
            p.x = x; p.z = z;
            p.yaw = Math.atan2(-(s.x - x), -(s.z - z));
            p.pitch = -0.08;
            break;
          }
        }
        for (let i = 0; i < 10; i++) g.update(0.033, new Set());
        g.look.fade = 0;
        post.render(g.scene, g.camera, g.time, g.look);
      }""")
      page.screenshot(path=str(SCREENS / "merged-survivor-following.png"))

      # Bring survivor to exit and complete rescue
      page.evaluate("""() => {
        const g = window.holdStill.game;
        const e = g.objectives.exitThing;
        g.objectives.survivor.x = e.x;
        g.objectives.survivor.z = e.z;
      }""")
      approach_and_use("g.objectives.exitThing")
      end_rescue = walk_out_exit()
      record("complete-rescue-on-school", end_rescue["escaped"] and not errs, json.dumps(end_rescue))

      # 3e. Rescue lose check (and Crawler in vent must NOT kill survivor, while active monster DOES!)
      errs.clear()
      goto_game(page, "flooded", "crawler", "rescue")
      lose_res = page.evaluate("""async () => {
        const { game: g, renderer, menuModelsReady } = window.holdStill;
        renderer.setAnimationLoop(null);
        await menuModelsReady;
        await g.start();
        const s = g.objectives.survivor;
        s.following = true;
        g.objectives.survivorThing.taken = true;
        // Place Crawler in vent right on survivor: must NOT kill
        g.monster.state = 'vent';
        g.monster.x = s.x; g.monster.z = s.z;
        g.update(0.033, new Set());
        const safeInVent = g.mode === 'playing';
        // Now emerge Crawler on survivor: MUST catch survivor
        g.monster.state = 'chase';
        g.monster.x = s.x; g.monster.z = s.z;
        g.update(0.033, new Set());
        const caughtOut = g.mode === 'caught' && g.reason === 'survivor';
        return { safeInVent, caughtOut, mode: g.mode, reason: g.reason };
      }""")
      record("rescue-crawler-vent-and-lose", lose_res["safeInVent"] and lose_res["caughtOut"] and not errs, json.dumps(lose_res))

      # 3f. The six newer missions on every map: walk up to each thing, look at it, and use the real keys
      page.add_init_script("""
        window.playMission = (mission) => {
          const g = window.holdStill.game, o = g.objectives, p = g.player, E = new Set(['KeyE']);
          const { level } = g;
          const step = (seconds, keys = new Set()) => { for (let t = 0; t < seconds && g.mode === 'playing'; t += 0.03) g.update(0.03, keys); };
          const standAt = (thing) => {
            for (const dist of [1.1, 0.8, 1.4, 0.5]) for (let a = 0; a < 16; a++) {
              const x = thing.x + Math.sin(a * Math.PI / 8) * dist, z = thing.z + Math.cos(a * Math.PI / 8) * dist;
              if (level.blocksMovement(level.cellAt(x, z))) continue;
              const spot = { x, z };
              level.collide(spot, 0.3);
              Object.assign(p, spot, { yaw: Math.atan2(spot.x - thing.x, spot.z - thing.z), velocity: { x: 0, z: 0 } });
              step(0.03);
              if (g.target === thing || (g.target && g.target.kind === thing.kind && thing.kind === 'lockedExit')) return;
            }
            throw new Error(`cannot aim at ${thing.kind} ${thing.index ?? ''}`);
          };
          const press = (thing) => { standAt(thing); g.act('interact'); step(0.06); };
          const hold = (thing, seconds) => { standAt(thing); g.act('interact'); step(seconds, E); };
          const lockedExit = () => o.interactables().find((t) => t.kind === 'lockedExit');
          if (mission === 'dawn') step(o.dawnDuration + 1);
          if (mission === 'getaway') {
            for (const t of [...o.fuelThings, o.keysThing]) press(t);
            for (let i = 0; i < 3; i++) press(o.vehicleThing);
            hold(o.vehicleThing, 5);
          }
          if (mission === 'evidence') {
            press(o.cameraThing);
            for (const t of o.anomalies) { standAt(t); g.act('use'); step(1.2); }
            press(lockedExit());
          }
          if (mission === 'beacons') {
            for (const t of o.beaconThings) hold(t, 3.2);
            if (level.map) step(61); else { Object.assign(p, { x: o.extractThing.x, z: o.extractThing.z }); step(0.1); }
          }
          if (mission === 'supply') {
            for (const t of o.medicineThings) { press(t); press(o.dropThing); }
            press(lockedExit());
          }
          if (mission === 'lockdown') {
            o.breakers.forEach((b, n) => {
              const switches = o.things.filter((t) => t.breaker === n);
              press(switches[1]);
              for (const i of b.order) press(switches[i]);
            });
            hold(o.blastThing, 7);
          }
          const progress = JSON.stringify(o.hudState());
          if (g.mode === 'playing') {
            const [exit] = level.find('X');
            Object.assign(p, { x: exit.x, z: exit.z });
          }
          for (let i = 0; i < 120 && g.mode !== 'over'; i++) g.update(0.033, new Set());
          const { ui } = window.holdStill;
          return { mode: g.mode, screen: ui.screen, escaped: ui.result.escaped, title: ui.result.title, progress };
        };
      """)
      for map_id in MAPS:
          for n, mode_id in enumerate(MISSIONS[4:]):
              errs.clear()
              goto_game(page, map_id, MONSTERS[n % 4], mode_id)
              start_solo(page)
              park_monster()
              try:
                  end = page.evaluate("(mode) => window.playMission(mode)", mode_id)
              except Exception as exc:
                  end = {"escaped": False, "error": str(exc)[:300]}
              record(f"complete-{mode_id}-on-{map_id}", bool(end["escaped"]) and end["screen"] == "results" and not errs, json.dumps(end) + str(errs[:2]))
              if map_id == "original":
                  page.screenshot(path=str(SCREENS / f"merged-result-{mode_id}.png"))

      # ---- 4. Monster x Inventory Noise Checks (Music Box & Bottle) ----
      for monster_id, should_react in [("hollow", True), ("crawler", True), ("still", False)]:
          errs.clear()
          goto_game(page, "flooded", monster_id, "keycard")
          nres = page.evaluate("""async () => {
            const { game: g, renderer, menuModelsReady } = window.holdStill;
            renderer.setAnimationLoop(null);
            await menuModelsReady;
            await g.start();
            g.player.inventory.add('musicbox');
            g.player.inventory.select(0);
            const beforeState = g.monster.state;
            g.act('use');
            for (let i = 0; i < 90; i++) g.update(0.033, new Set());
            return {
              kind: g.monster.kind,
              beforeState,
              afterState: g.monster.state,
              lureSet: Boolean(g.monster.lureSpot || g.monster.goal || g.monster.state === 'entranced'),
              activeMusicBoxes: g.activeItems.active.length,
            };
          }""")
          ok = not errs and (nres["lureSet"] if should_react else not nres["lureSet"])
          record(f"musicbox-vs-{monster_id}", ok, json.dumps(nres))

      # ---- 5. Gameplay Screenshots of 3 different combinations ----
      combos = [
          ("flooded", "hollow", "keycard", "merged-play-flooded-hollow-keycard.png"),
          ("school", "still", "rescue", "merged-play-school-still-rescue.png"),
          ("mine", "crawler", "radio", "merged-play-mine-crawler-radio.png"),
      ]
      for map_id, monster_id, mode_id, fname in combos:
          goto_game(page, map_id, monster_id, mode_id)
          start_solo(page)
          page.evaluate("""() => {
            const { game: g, renderer, post } = window.holdStill;
            renderer.setAnimationLoop(null);
            g.player.inventory.add('bottle');
            g.player.inventory.add('salts');
            g.player.inventory.add('adrenaline');
            g.player.inventory.select(1);
            g.player.flashlightOn = true;
            for (let i = 0; i < 20; i++) g.update(0.033, new Set());
            g.look.fade = 0;
            post.render(g.scene, g.camera, g.time, g.look);
          }""")
          page.screenshot(path=str(SCREENS / fname))

      ctx.close()
    browser.close()

print(f"\nSUMMARY: {len(failures)} failures")
if failures:
    for name, detail in failures:
        print(f"  FAILED: {name} -> {detail}")
    sys.exit(1)
