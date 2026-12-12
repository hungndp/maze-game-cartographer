// Game rules: movement, the Inkshift signature, lantern oil, three chaser brains, pickups,
// traps, stars, modes. Pure logic, no DOM — Node can verify every maze and rule headlessly.
import { DIRS, buildMaze, cellX, cellY, corridorDistances, edgeKey, nextStepToward, solveMaze, stepTarget, wallBetween } from './maze.js';
import { makeRng } from './rng.js';

export const INKSHIFT_EVERY = 20; // steps between the maze redrawing one of its walls

/** Fresh run state for a level config. mode: campaign | trial | endless. */
export function createRun(cfg, seedText, mode = 'campaign', levelIndex = -1, floor = 1) {
  const maze = buildMaze(cfg, seedText);
  const rng = makeRng(`${seedText}:run`);
  const dark = (cfg.mech || []).includes('dark');
  const state = {
    cfg, maze, mode, levelIndex, floor, seedText, rng, dark,
    player: maze.start, respawn: maze.start,
    disp: { x: cellX(maze, maze.start), y: cellY(maze, maze.start) }, dispQueue: [],
    keys: new Set(), opened: new Set(), gatesOpen: false,
    steps: 0, elapsed: 0, penalty: 0, coins: 0, starsGot: 0, trapsHit: 0, catches: 0,
    doorsOpened: 0, portalsUsed: 0, gustsRidden: 0, shifts: 0, sinceShift: 0, shiftedEdge: null, shiftFlash: 0,
    oil: dark ? 80 : 100, invuln: 0, won: false, failed: false, winStars: 0, score: 0,
    explored: new Set(), events: [], message: '', messageUntil: 0, closeCall: false,
    timeLimit: mode === 'trial' ? Math.max(45, Math.round(maze.par * 2.4)) : 0,
    chasers: (cfg.chasers || []).map((kind, k) => {
      const spawn = maze.chaserSpawns[k % Math.max(1, maze.chaserSpawns.length)] ?? maze.exit;
      return { kind, cell: spawn, disp: { x: cellX(maze, spawn), y: cellY(maze, spawn) },
               waypoint: -1, stun: 0 };
    }),
  };
  revealAround(state);
  say(state, dark ? 'Carry the light. Torches refill your oil.'
    : `Reach the EXIT. Every ${INKSHIFT_EVERY} steps, the maze redraws a wall.`);
  return state;
}

export function say(state, text, seconds = 4) {
  state.message = text;
  state.messageUntil = state.elapsed + seconds;
}

const ctxOf = (s) => ({ keys: s.keys, gatesOpen: s.gatesOpen, opened: s.opened });
const ghostCtx = () => ({ keys: new Set(['brass', 'teal']), gatesOpen: true, opened: new Set() });

/** Lantern radius in cells: full in bright worlds, an oil budget in the dark ones. */
export function lanternRadius(state) {
  if (!state.dark) return 99;
  return 2.0 + (state.oil / 100) * 3.8;
}

/** Ink the minimap around the player — the map that fills as you go. */
export function revealAround(state) {
  const m = state.maze;
  const px = cellX(m, state.player), py = cellY(m, state.player);
  const r = state.dark ? lanternRadius(state) : 2.4;
  const R = Math.ceil(r);
  for (let y = Math.max(0, py - R); y <= Math.min(m.h - 1, py + R); y++) {
    for (let x = Math.max(0, px - R); x <= Math.min(m.w - 1, px + R); x++) {
      if (Math.hypot(x - px, y - py) <= r) state.explored.add(y * m.w + x);
    }
  }
}
export const mapPercent = (s) => Math.round((s.explored.size / (s.maze.w * s.maze.h)) * 100);
export const timeLeft = (s) => Math.max(0, s.timeLimit - s.elapsed - s.penalty);
export const runTime = (s) => s.elapsed + s.penalty;

/**
 * THE SIGNATURE — Inkshift: every 20 steps the maze redraws one wall, opening a sealed
 * corridor or closing one you may have inked. It never soft-locks (the state BFS must
 * still prove a route), so your filled-in map — updated live — is the only truth.
 */
function inkshift(state) {
  const m = state.maze;
  const rng = state.rng;
  for (let tries = 0; tries < 80; tries++) {
    const i = rng.int(m.w * m.h);
    const d = rng.pick([1, 2]);
    const x = cellX(m, i), y = cellY(m, i);
    if ((d === 1 && x >= m.w - 1) || (d === 2 && y >= m.h - 1)) continue;
    const n = i + (d === 1 ? 1 : m.w);
    if (i === state.player || n === state.player || i === m.exit || n === m.exit) continue;
    if (state.chasers.some((c) => c.cell === i || c.cell === n)) continue;
    if (m.cracked.has(edgeKey(m, i, d))) continue;
    const wasWall = d === 1 ? m.right[i] : m.down[i];
    const closeIt = !wasWall && rng.chance(0.65);
    if (wasWall) {
      if (d === 1) m.right[i] = false; else m.down[i] = false;
    } else if (closeIt) {
      if (d === 1) m.right[i] = true; else m.down[i] = true;
      if (!solveMaze(m, state.player, ctxOf(state))) {
        if (d === 1) m.right[i] = false; else m.down[i] = false;
        continue;
      }
    } else continue;
    state.shiftedEdge = { i, d, opened: wasWall };
    state.shiftFlash = 3;
    state.shifts++;
    state.events.push({ type: 'inkshift', opened: wasWall });
    say(state, wasWall ? 'INKSHIFT! A sealed wall opened somewhere — check your inked map.'
      : 'INKSHIFT! A corridor you inked just closed. Trust the map, it redraws live.');
    revealAround(state);
    return;
  }
}

function collectTrail(state, trail, fromCell) {
  const m = state.maze;
  for (const cell of trail) {
    const t = m.tiles.get(cell);
    if (!t) continue;
    if (t.kind === 'coin') { state.coins++; m.tiles.delete(cell); state.events.push({ type: 'coin' }); }
    else if (t.kind === 'star') { state.starsGot++; m.tiles.delete(cell); state.events.push({ type: 'star' }); say(state, `Star ${state.starsGot} of 3 — off the road, as promised.`); }
    else if (t.kind === 'key') { state.keys.add(t.color); m.tiles.delete(cell); state.events.push({ type: 'key' }); say(state, `Got the ${t.color} key.`); }
    else if (t.kind === 'door' && !state.opened.has(cell)) {
      state.opened.add(cell); state.doorsOpened++; state.events.push({ type: 'door' }); say(state, `The ${t.color} door swings open.`);
    } else if (t.kind === 'switch') {
      state.gatesOpen = !state.gatesOpen; state.events.push({ type: 'switch' });
      say(state, state.gatesOpen ? 'Switch pressed — the gates grind OPEN.' : 'Switch pressed — the gates slam SHUT.');
    } else if (t.kind === 'torch') {
      state.oil = Math.min(100, state.oil + 45); m.tiles.delete(cell); state.events.push({ type: 'torch' });
      say(state, 'Torch taken. Lantern oil refilled.');
    } else if (t.kind === 'shrine' && state.respawn !== cell) {
      state.respawn = cell; state.events.push({ type: 'shrine' }); say(state, 'Shrine lit — you will wake here if caught.');
    } else if (t.kind === 'portal' && cell !== trail[trail.length - 1]) {
      state.portalsUsed++; state.events.push({ type: 'portal' });
    } else if (t.kind === 'gust') {
      state.gustsRidden++; state.events.push({ type: 'gust' });
      if (state.gustsRidden === 1) say(state, 'Gust vent! It shoves you one cell by its arrow — plan the landing.');
    }
  }
  const landed = m.tiles.get(state.player);
  if (landed && landed.kind === 'trap') {
    state.trapsHit++;
    state.penalty += 5;
    m.tiles.delete(state.player); // a sprung trap is spent — costly, never a locked corridor
    state.events.push({ type: 'trap' });
    say(state, 'Trap sprung! +5s, knocked back. It will not bite twice.');
    state.player = fromCell;
    state.dispQueue.push(fromCell);
  }
}

function caught(state, by) {
  state.catches++;
  state.penalty += 10;
  state.invuln = 4;
  state.player = state.respawn;
  state.dispQueue.length = 0;
  state.dispQueue.push(state.respawn);
  state.events.push({ type: 'caught', by });
  say(state, `Caught by the ${by}! +10s — back to ${state.respawn === state.maze.start ? 'the start' : 'your shrine'}.`);
  revealAround(state);
}

/** Three chaser brains: patroller loops waypoints, hunter BFS-chases in range, ambusher cuts to your road. */
function moveChasers(state) {
  const m = state.maze;
  const dist = corridorDistances(m, state.player);
  for (const c of state.chasers) {
    if (c.stun > 0) { c.stun--; continue; }
    let goal = -1;
    if (c.kind === 'hunter' && dist[c.cell] >= 0 && dist[c.cell] <= 7) goal = state.player;
    else if (c.kind === 'ambusher') {
      const route = solveMaze(m, state.player, ctxOf(state));
      goal = route && route.path.length > 4 ? route.path[Math.min(4, route.path.length - 1)] : state.player;
      if (dist[c.cell] <= 3) goal = state.player;
    }
    if (goal < 0 || goal === c.cell) {
      if (c.waypoint < 0 || c.cell === c.waypoint) {
        const far = [...Array(m.w * m.h).keys()].filter((i) => dist[i] > 6 && i !== m.exit);
        c.waypoint = far.length ? state.rng.pick(far) : state.player;
      }
      goal = c.waypoint;
    }
    const d = nextStepToward(m, c.cell, goal, ghostCtx());
    if (d >= 0) {
      const trail = [];
      const to = stepTarget(m, c.cell, d, ghostCtx(), trail);
      if (to >= 0) c.cell = to;
    }
    if (c.cell === state.player && state.invuln === 0 && !state.won) caught(state, c.kind);
  }
}

/**
 * Attempt one step in direction d (0 up, 1 right, 2 down, 3 left).
 * Handles cracked-wall bumps, refusals with reasons, pickups, Inkshift, chasers, winning.
 * Returns true when the player actually moved.
 */
export function movePlayer(state, d) {
  if (state.won || state.failed) return false;
  const m = state.maze;
  const from = state.player;
  if (wallBetween(m, from, d)) {
    const key = edgeKey(m, from, d);
    if (m.cracked.has(key)) {
      const hp = m.cracked.get(key) - 1;
      state.events.push({ type: 'crack', hp });
      if (hp <= 0) {
        m.cracked.delete(key);
        const x = cellX(m, from), y = cellY(m, from);
        if (d === 1) m.right[from] = false;
        else if (d === 3) m.right[y * m.w + x - 1] = false;
        else if (d === 2) m.down[from] = false;
        else m.down[(y - 1) * m.w + x] = false;
        say(state, 'The cracked wall breaks through!');
      } else say(state, 'Cracked wall — bump it once more to break through.');
    } else {
      state.events.push({ type: 'bump' });
    }
    return false;
  }
  const here = m.tiles.get(from);
  if (here && here.kind === 'oneway' && here.dir !== d) {
    state.events.push({ type: 'bump' });
    say(state, `One-way tile: you may only leave ${DIRS[here.dir].name} ${DIRS[here.dir].arrow}.`);
    return false;
  }
  const trail = [];
  const to = stepTarget(m, from, d, ctxOf(state), trail);
  if (to < 0) {
    const nx = cellX(m, from) + DIRS[d].dx, ny = cellY(m, from) + DIRS[d].dy;
    const t = m.tiles.get(ny * m.w + nx);
    state.events.push({ type: 'bump' });
    if (t?.kind === 'door') say(state, `Locked ${t.color} door — find the ${t.color} key first.`);
    else if (t?.kind === 'gate') say(state, 'Closed gate — a switch somewhere toggles it.');
    return false;
  }
  state.player = to;
  state.steps++;
  if (state.invuln > 0) state.invuln--;
  if (state.dark) state.oil = Math.max(0, state.oil - 1);
  for (const cell of trail) state.dispQueue.push(cell);
  collectTrail(state, trail, from);
  revealAround(state);
  state.events.push({ type: 'step', slid: trail.length > 1 });
  if (state.player === m.exit) return finishRun(state), true;
  if (state.chasers.some((c) => c.cell === state.player) && state.invuln === 0) caught(state, 'hunter');
  state.sinceShift++;
  if (state.sinceShift >= INKSHIFT_EVERY) { state.sinceShift = 0; inkshift(state); }
  moveChasers(state);
  return true;
}

function finishRun(state) {
  state.won = true;
  const dist = corridorDistances(state.maze, state.player);
  state.closeCall = state.chasers.some((c) => dist[c.cell] === 1);
  state.winStars = 1 + (state.steps <= state.maze.par ? 1 : 0) + (state.starsGot >= 3 ? 1 : 0);
  state.score = state.coins * 10 + state.starsGot * 50
    + Math.max(0, Math.round((state.maze.par * 2 - runTime(state)) * 2));
  state.events.push({ type: 'win', stars: state.winStars });
  say(state, 'Out! The map you inked was the truth all along.', 99);
}

/** Advance clocks and display positions. dt in seconds. */
export function tickRun(state, dt) {
  if (!state.won && !state.failed) {
    state.elapsed += dt;
    if (state.mode === 'trial' && timeLeft(state) <= 0) {
      state.failed = true;
      state.events.push({ type: 'fail' });
      say(state, 'Time! The trial clock beat you — the map remembers, retry faster.', 99);
    }
  }
  if (state.shiftFlash > 0) state.shiftFlash -= dt;
  // Display position glides through the queued trail cells (slides and portals read as motion).
  const speed = 10 * dt;
  while (state.dispQueue.length) {
    const target = state.dispQueue[0];
    const tx = cellX(state.maze, target), ty = cellY(state.maze, target);
    const dx = tx - state.disp.x, dy = ty - state.disp.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 2.5) { state.disp.x = tx; state.disp.y = ty; state.dispQueue.shift(); continue; }
    if (dist <= speed) { state.disp.x = tx; state.disp.y = ty; state.dispQueue.shift(); }
    else { state.disp.x += (dx / dist) * speed; state.disp.y += (dy / dist) * speed; break; }
  }
  for (const c of state.chasers) {
    const tx = cellX(state.maze, c.cell), ty = cellY(state.maze, c.cell);
    c.disp.x += (tx - c.disp.x) * Math.min(1, dt * 7);
    c.disp.y += (ty - c.disp.y) * Math.min(1, dt * 7);
  }
}
