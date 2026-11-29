[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/tranquilnaturevista-code/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/tranquilnaturevista-code/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

# Topple Yard — a physics sandbox

Build towers, bridges, cars and domino runs from balls, crates, planks, ropes
and wheels — then knock them down with wind, earthquakes and blasts. A small
verlet physics engine (gravity, collisions, breakable plank joints, weldable
builds) runs it all in vanilla JavaScript, no libraries, no network.

**Entry for the [make.fun bounty "Make the best physics sandbox game"](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)** ($100, 50 places, closes 2026-11-30 03:00 UTC).

## How to play

Open `game/index.html` in desktop Chrome (or run `node serve.ts` and open http://localhost:8080). No network, no install, no build step.

- **Build:** pick a tool on the left (or press **1–8**), then click to spawn.
  Drag with the **Plank** or **Rope** tool to build between two points — the
  ends weld to nearby parts, so you can nail beams between crates, hang ropes
  from towers, and brace a bridge.
- **Grab:** pick the Grab tool (or right-drag anywhere) to pick parts up and
  fling them.
- **Pin:** nail a part in place so you can hang things from it; click again to
  unpin.
- **Break it:** **B** blasts at the pointer, **W** blows a wind gust, **Q**
  shakes an earthquake, **G** turns gravity off (build in zero-g, then drop
  it!), **Space** pauses, **C** clears the yard.
- **Score:** golden stars sit on top of tall things — knock a star flying, or
  drop it to the floor, for 100 points. **D** cycles the demo scenes (Tower,
  Bridge, Car, Dominoes); **R** rebuilds the starter yard.

## How it works

- `game/src/engine.js` — the verlet physics core: particles, distance
  constraints, static segments, collisions, wind, blast and quake.
- `game/src/build.js` — shape builders: balls, crates, planks, wheels, ropes,
  cars and stars, with weld-on-contact ends.
- `game/src/scenes.js` — preset demo scenes (tower, bridge, car, dominoes).
- `game/src/input.js` — keyboard and pointer input, tool drags and grabs.
- `game/src/render.js` — canvas drawing: sky, hills, ground, bodies, dust,
  sparks, wind streaks and the pause overlay.
- `game/src/sound.js` — synthesized WebAudio sounds (no audio files).
- `game/src/shots.js` — the deterministic screenshot scenes behind `?shot=`.
- `game/src/config.js`, `game/src/random.js` — tuning and the seeded RNG.

Screenshots in `screenshots/` are real renders of the game's own code, taken
in headless Chromium from the `?shot=` scenes (`shots.json`).
