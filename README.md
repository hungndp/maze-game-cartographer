# Inkshift Cartographer — 28 mazes · 7 worlds · 12 mechanics · 3 modes · 16 achievements

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/hungndp/maze-game-cartographer/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/hungndp/maze-game-cartographer/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A maze game about a map you draw yourself. Reach the glowing **EXIT**; the run is **timed**,
every step is **counted**, and your **inked map fills in as you go** — blank parchment is
unexplored, inked corridors are truth.

**The signature — INKSHIFT:** every 20 steps, the maze redraws one of its walls, opening a
sealed corridor or closing one you already inked. The countdown is always on screen, the
changed wall flashes, and your map redraws live. It never soft-locks (a state-space BFS
proves a route still exists before any wall closes), so the skill is reading your own map
faster than the maze can lie to you.

## Ledger

- **28 named mazes across 7 themed worlds** — Verdant Hedge, Ember Foundry, Frostbound Halls,
  The Lantern Abyss, Clockwork Vaults, Starfall Reaches, The Gale Spires — each with its own
  palette, mechanic set and par. Every maze is seeded, and generation retries until BFS proves
  it solvable with sane par (no portal hops, no triple-length gate slogs).
- **12 mechanics**, all implemented: coloured keys + doors, portal pairs, switches + gates,
  ice slides, one-way tiles, darkness with a draining lantern-oil budget and torch refills,
  traps (+5s, sprung once), cracked breakable walls, shrine respawns, gust vents that shove
  you one cell along their arrow whatever way you arrived, 3 hidden stars and coins per
  maze — plus the Inkshift itself.
- **3 chaser brains**: patrollers loop waypoints, hunters chase by shortest path when in
  range, ambushers cut ahead to the road you are about to take. Caught = +10s and back to
  your shrine; wrong turns cost something everywhere.
- **3 modes**: Campaign (stars saved, atlas unlocks), Timed Trial (countdown per page),
  Endless / Daily seed (floors grow bigger, darker and meaner; the daily seed is shared).
- Star rating per maze (finish · beat par · all 3 stars), **16 achievements**, a level-select
  atlas, full-map overlay (M), pause/settings (sound, music, walk speed, shake), help with a
  mechanic legend, and progress saved on-device.
- Sound is original WebAudio synthesis (steps, ink-tear Inkshift, fanfare, ambient pad) —
  no audio files, no image assets, no fonts, no network. All art is drawn in canvas.

## Play

Open `game/index.html` via any static server (`node serve.ts`, then http://localhost:8080).
Arrows/WASD move (hold to keep walking), click any corridor to pathfind-walk there,
`M` big map, `P` pause, `H` help, `R` restart.

Source is split by job under `game/src/`: `data.js` (worlds, 28 levels, achievements),
`maze.js` (seeded generation, mechanic placement, solvability/par BFS), `engine.js` (rules,
Inkshift, lantern oil, chaser AI), `render.js` (board, inked minimap, HUD, screens),
`input.js` (keyboard + mouse), `audio.js` (synth sound), `rng.js` (seeded RNG),
`shots.js` (screenshot scenes played by a BFS autopilot), `main.js` (boot, progress, loop).

Credits: original code, art and sound — every glyph drawn by this game.
MIT licensed; see LICENSE.
