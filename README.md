# Skybound Courier — Meridian Air

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/Kiowayyy2109/makefun-skybound-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/Kiowayyy2109/makefun-skybound-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

Entered on [make.fun](https://make.fun/?ref=CHRW-KCFF&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) — see the [bounty page](https://make.fun/bounty/best-flight-game-20261126-0057).

A dawn mail run across an island chain, flown in a desktop browser. One sortie:
take off from the departure strip, thread **seven golden rings**, drop a mail
parcel over each of **three villages**, keep the little red aeroplane out of the
storm cells and the bird flocks, and land — gently — on the home strip.

## Play

Open `game/index.html` from any static server (or run `node serve.ts` and visit
http://localhost:8080). No build step, no network requests: every file the game
loads lives under `game/`.

- **← / →** — throttle down / up (the mouse wheel works it too)
- **↑ / ↓** — pitch (drag with the mouse held, if you prefer)
- **SPACE** — release a mail parcel (a short tap on touch screens)
- **P** — pause · **ENTER** — start, and fly again from the debrief

The panel is a working one: airspeed and altitude tapes, an attitude indicator,
heading, vertical speed and throttle, fuel and hull bars, and a banner that
always names the next ring or the home runway with its distance. Fuel burns
faster at full throttle; a storm cell costs a third of the hull; the wing stalls
and sags if you let the speed die. Landings are judged as they feel: slow,
shallow and on the tarmac greases it on — fast or steep ends the sortie.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the vendored library.
- `game/index.html`, `game/style.css` — the page.
- `game/src/config.js` — the flight model's tuning constants.
- `game/src/random.js` — the seeded course dealer (mulberry32).
- `game/src/world.js` — terrain, weather, flight model and the rules of arrival.
- `game/src/render.js` — sky, islands, aeroplane and instruments.
- `game/src/input.js` — keyboard, mouse and touch.
- `game/src/shots.js` — the deterministic `?shot=start|play|drop|end` scenes an
  autopilot stages for the screenshots.
- `vendor/makefun-game.ts` — the kit's library, unchanged.
- `screenshots/` — four real renders of the game running (title, the rings, the
  mail drop, the debrief), described by `shots.json`.

MIT licensed — see `LICENSE`.
