# Rayo handover

Written 22 Dec 2026 for the next Claude session (Opus 5.6) taking over Rayo.
The goal of that session: **improve the workflow and the product, and fix every
problem you can find**, without losing what MG (the owner) has already approved.

Read this whole file, then `docs/MOTION.md`, before changing anything.

---

## 0. Start here

1. Open the session with **this folder (`herohud`, the Rayo repo) as the working
   folder.**
2. Older notes about Rayo live in Claude's memory for the MG project, not this
   one, so they won't load by themselves. Read them first:
   `~/.claude/projects/*Tech-MG/memory/`. The relevant ones are
   `project_rayo_ui_upgrade.md`, `reference_rayo_testing.md`,
   `feedback_hud_detail.md`, `feedback_rayo_keep_primary_colour.md`,
   `feedback_design_not_ai_looking.md`, `feedback_read_docs_before_answering.md`,
   `project_rayo_sentinel.md`, `project_rayo_glasses.md` and `project_rayo_watch.md`.
3. Audit first, then propose, then build. MG approves before anything is built
   (section 6 lists what I already found).
4. Commit and push only when MG says so. This repo is **public**
   (github.com/GbadeboMotunrayo/Rayo).

## 1. What Rayo is

A themeable, animated JARVIS-style HUD that lives on MG's Linux desktop (Ubuntu,
GNOME, Dell XPS 9315, about 6 GB RAM, Intel graphics). It's an instrument panel MG
reads all day: clock, weather, CPU, memory, storage, power, data use, network, fan,
nearby Wi-Fi and Bluetooth, calendar, the MG Office staff feed, and a voice assistant
("Rayo", replies "Ready at your orders").

**Name:** RAYO = "Ray Across Your Orbit". Brand colour: `--ice` `#78d2ee`.

### How it fits together

| Part | Files | What it does |
|---|---|---|
| Launch | `start.sh`, `stop.sh`, `run.sh`, `install.sh`, `overlay/rayo.desktop.example` | Autostart (12 s after login), wallpaper, start/stop the overlay |
| Overlay window | `overlay/rayo-overlay.py` | A GTK window with WebKitGTK 4.1 showing `hud/index.html`; local HTTP server on 127.0.0.1; bridges HUD clicks to whitelisted system actions; idle Bench after 60 s; snapshot mode |
| Live data | `overlay/stats.py` | Writes `hud/stats.json` every second from `/proc` and `/sys`: CPU, memory, battery and charge limit, network, fan, yearly data use, calendar (Evolution cache), nearby Wi-Fi/Bluetooth, Office feed, security check every 15 min |
| Voice | `overlay/voice.py`, `voice.sh`, `speech.py`, `brain.py`, `cloud.py`, `commands.py`, `tools.py`, `persona.py`, `soul.py`, `memory.py`, `learned.py`, `awareness.py`, `glasses.py` | Wake word, Whisper, replies, commands; off until switched on from the HUD |
| HUD page | `hud/index.html` (CSS and markup in one file, about 1,500 lines) | Every panel, theme tokens, motion, startup sequence, depth pass |
| HUD scripts | `hud/core/*.js` | `hud.js` data → screen; `iron.js` radar, alert mode, micro-text, comms; `reactor3d.js` three.js reactor; `calm.js` calm mode; `voice.js`; `control.js` clicks → overlay; `gate.js` startup gate; `boot.js` boot readout; `theme.js` |
| Themes | `hud/themes/{rayo,tron,cyborg,cyberpunk}/theme.json` | Colour tokens per theme; `rayo` is the default and MG's choice |
| Security | `security/security-check.sh`, `security-harden.sh` | Feeds THREAT in the top strip; hardening is run by MG with sudo |
| Docs | `docs/MOTION.md`, `docs/SENTINEL_PLAN.md`, `README.md`, `CHANGELOG.md` | Motion rules, parked Sentinel plan, public docs |

Related work kept in other folders: smart glasses `~/Desktop/Tech/rayo-glasses`,
watch `~/Desktop/Tech/rayo-watch`, MG Office HUD `~/Desktop/Tech/MG/company/hud`.

## 2. How MG works (follow this)

- **"Our HUD" means Rayo**, not the MG Office HUD. Ask if it's unclear.
- **Detail is the point.** MG rejected a minimal redesign (17 Nov). Improve in
  place by adding or refining; never remove or move panels without asking.
- **Keep Rayo blue.** Copy how references behave, never their colours. After
  testing other themes, set it back to `rayo`.
- **No lag, no extra load.** Every visual change gets a CPU measurement
  (section 4), and MG is told the number.
- **No AI-template look.** Pitch-grade, branded, purposeful.
- **Zero dependencies by default.** Vanilla HTML/CSS/JS. three.js is the one
  approved library (for the 3D reactor). Ask before adding any other.
- **Audit before build** on anything big, then show MG the plan.
- **Plain language** in replies; MG is not a developer. Explain what was found
  and why, and say clearly what is not verified.
- MG often sends phone photos of the screen. Treat them as bug reports.
- **Never** change system or security settings (PAM, GDM, fingerprint, firewall,
  power, kernel). Give MG the command and let them run it.
- Never print secrets (the Office key in `~/.config/rayo/config.json`, API keys).
  Nothing personal goes into this public repo: no SSIDs, device names, emails or
  home paths.

## 3. Current state (22 Dec 2026)

**Branches:** `main` matches GitHub up to `a981d1e`. The 2 Dec CPU fix `b127451`
(and this handover) were made on the local branch `hud-idle-cpu`. Check with
`git branch -vv` whether it has since been merged into `main`; if not, ask MG
before merging. There are also about a dozen old feature branches
(`rayo-*`), all already in `main`; they can be deleted once MG agrees.

Recent history, newest first:

| Commit | Date | What |
|---|---|---|
| `b127451` | 2 Dec | (branch `hud-idle-cpu`) 1/s tick writes only changed values, and Bench bars are deferred while the Bench is closed. Calm-mode cost 26% → 9% of a core (WebKit), gnome-shell 15% → 3% |
| `a981d1e` | 27 Nov | The power row stays inside its plate; short labels ("1h 20m to full", "charging slowly", "not charging", "held at 80%") |
| `6e16d1f` | 26 Nov | Depth pass (light from the reactor, plates, pills, lifted numbers) for the HUD and Bench; startup gate plays at about 2.5 s; `RAYO_SNAP` snapshot mode |
| `5a4eb66` | 18 Nov | Startup waits until the PC has settled |
| `8ad10f9` | 18 Nov | JARVIS-style startup sequence and live boot readout |
| `b241c59` | 18 Nov | Radar: Wi-Fi left, Bluetooth right; only the reactor follows the mouse |
| `f217e7a` | 17 Nov | Iron Man layer: radar, alert mode, micro-text, comms waveform |

Things MG asked for and then removed (don't bring back without asking): spinning
clock and weather dials (laggy), parallax "depth" on all panels (only the reactor
follows the mouse), the minimal "three zones" redesign.

## 4. How to work on it safely (hard-won)

### Running
- Restart: `~/Desktop/Tech/herohud/start.sh --keep-wallpaper`.
- **The pkill trap:** `start.sh` and `stop.sh` run `pkill -f "rayo-overlay.py"`
  and `pkill -f "overlay/stats.py"`. Any shell command whose *own command line*
  contains those strings gets killed (exit 144). Put such commands in a script
  file, and build paths without the literal string. Find the overlay with
  `pgrep -f '^python3 .*herohud/over''lay/rayo-ov'`.
- Logs: `/tmp/rayo-overlay.log`. Each start writes `[rayo] startup played at
  2.5s (calm)` or `(timeout)`.

### Checking a change on the real screen
- Browser previews don't match the overlay: WebKitGTK uses software compositing
  there, and a 2D `<canvas>` only ever shows its first frame. Check on the real window.
- `RAYO_SNAP=1 ~/Desktop/Tech/herohud/start.sh --keep-wallpaper`, then
  `kill -USR1 <pid>` saves `/tmp/rayo-snaps/snap-*.png` (RGBA: composite on black
  before viewing) and `kill -USR2 <pid>` toggles the Bench. Restart normally afterwards.
- The HUD's CSP blocks inline `<script>`: put scripts in files.

`RAYO_SNAP=voice` does the same and plays the scripted voice demo, so the beam and briefing can be checked in the real window.

### The voice brain (22 Dec 2026)
- `senses.py` reads, `agent.py` decides (Groq), `tools.py` acts, `voice.py` `converse()`/`tell()` speak. Only `agent.think` may fall back; actions never run twice.
- MG approved sending laptop figures and app names to Groq **only** when asked about the laptop. Calendar and Office text must never reach a model.
- The free Groq plan allows about six of these requests a minute; bursts wait 7 to 20 s.
- Test with made-up figures and stub `commands.execute`: a real test run would open apps.

### Measuring CPU fairly
- Single readings of the running overlay are unreliable. On battery or in
  power-saver the same code read anywhere from 27% to 56%.
- The fair method: run old (`git archive HEAD hud`) and new **side by side at the
  same time** in two `Gtk.OffscreenWindow` WebViews (`WEBKIT_DISABLE_DMABUF_RENDERER=1`),
  compare the two `WebKitWebProcess` CPU ticks over 50 s, then swap the start
  order and repeat. `perf` is blocked (`perf_event_paranoid` = 4).

### Repaint traps (why some looks cost CPU)
- The 3D reactor and the Bench wireframe redraw constantly. Anything layered
  **under** them is repainted with them. Fold light into the existing body or
  Bench gradient instead of adding a layer.
- `will-change` on a full-screen layer more than doubled CPU. Don't.
- No `backdrop-filter` or animated blur: the software renderer redoes it constantly.
- Values that change every second should be written only when they change
  (`hud.js` does this since `b127451`).
- Motion rules: shared 10 fps beat for loops, calm mode after 60 s idle, nothing
  loops unless it earns it. See `docs/MOTION.md`.

## 5. Things that are true but surprising

- **Click-through is off on purpose.** `python3-gi-cairo` isn't installed, so the
  overlay receives clicks. That is what makes the launchers, MG.OFFICE, the power
  buttons, the reactor double-tap and pointer parallax work. Installing it would
  break all of them. Don't, without asking MG.
- The power ETA comes from the battery's live current. A trickling charger gives
  absurd times; the UI caps anything over a day as "charging slowly".
- The charge limit is set in firmware to start at 75% and stop at 80% (Custom mode).
- Alert mode (red corner brackets and banner) appears on low battery, heat or a
  security problem; gold when the Office needs MG.

## 6. Problems I found and didn't fix (start here)

Checked against the code on 22 Dec. Highest value first:

1. **Pausing behind windows: built 22 Dec, needs the GNOME extension installed.**
   `overlay/gnome-extension/rayo-cover@rayo` tells the overlay which monitors are
   covered (GNOME shares this with nobody else). In an isolated GNOME session the page
   went from about 24% of a core to under 1% when covered. The locked-screen path is
   untested. On the real desktop it measured 0.3% of a core while covered (22 Dec). It needs a new check at each GNOME version (`shell-version`).
2. **Fixed 22 Dec:** the README no longer says the overlay is click-through.
3. **The CHANGELOG stops at 1.0.0 (26 Sep).** Everything since (R1–R8, Iron Man
   layer, startup, depth pass, the tick fix) is missing.
4. **`docs/MOTION.md` is out of date.** §9 describes the removed dials and §10 the
   removed panel depth. There's no section on the startup sequence and gate, the
   depth pass, the repaint traps or the write-only-what-changed tick.
5. **Fixed 22 Dec:** the start log no longer suggests installing the click-through bridge.
6. **The pkill patterns in `start.sh`/`stop.sh` are fragile.** They kill any
   process whose command line mentions those names, editors and shells included.
   A pidfile would be safer.
7. **No automated tests.** Every check is manual snapshots. Cheap wins:
   - a headless check that loads `hud/index.html` in WebKit, asserts no console
     errors and that no panel's text overflows its plate (this bug happened
     on 27 Nov);
   - unit tests for `stats.py` parsers (battery, nmcli, calendar RRULE);
   - the side-by-side CPU script kept in the repo (e.g. `tools/`).
8. **`hud/index.html` is about 1,500 lines of CSS and markup in one file,** with
   rules layered by date (R4…R8, "Command Deck overrides"). Later rules override
   earlier ones (for example `#pwr.cap` positions). A careful split (`hud/css/*.css`
   by area) would make changes safer. Do it as a pure refactor and prove the
   screen is unchanged with snapshots.

## 7. Workflow improvements to consider

- Keep the test helpers in the repo (`tools/snap.sh`, `tools/cpu_ab.py`). The
  scratch folder is wiped on reboot and the helpers were lost several times.
- A single `make check` (or script) that runs the headless HUD check, the stats
  tests and a syntax check of every `.py`/`.js` before any commit.
- Write a short "what changed and what it cost" line to the CHANGELOG with every
  commit, so the history isn't lost again.
- Ask MG to rate visual changes from a phone photo of the real screen. That's
  what they look at, and it's caught real bugs.

## 8. Parked (don't start without MG's go-ahead)

- **Sentinel**, the guard mode: intruder photos, watch mode while locked, local face
  recognition. Plan and open questions in `docs/SENTINEL_PLAN.md`. Nothing built;
  needs MG's "approved". MG runs any root installer.
- **Startup sound / Ubuntu login chime:** MG mentioned the chime overpowering
  the startup and picked "something else" without saying what. Ask.
- **Glasses and watch:** separate folders (section 1). Read their notes first.

## 9. A good first session

1. Read this file, `docs/MOTION.md`, the README and the memory notes listed in §0.
2. Restart Rayo in snapshot mode and look at the real screen (main HUD and Bench).
3. Verify each problem in §6 still holds, and look for more (code review of
   `overlay/` and `hud/core/`, and a security pass on the action bridge in
   `rayo-overlay.py`).
4. Bring MG a short, ranked plan in plain language, with what each fix costs in
   time and CPU. Build only what MG approves. Measure, check the real screen,
   then ask before committing.
