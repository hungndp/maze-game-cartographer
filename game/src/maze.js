// Maze building: seeded generation (recursive backtracker + braiding), mechanic placement,
// and the BFS machinery everything else trusts — solvability, par, autopilot, chaser brains.
import { makeRng } from './rng.js';

export const DIRS = [
  { dx: 0, dy: -1, name: 'up', arrow: '↑' },
  { dx: 1, dy: 0, name: 'right', arrow: '→' },
  { dx: 0, dy: 1, name: 'down', arrow: '↓' },
  { dx: -1, dy: 0, name: 'left', arrow: '←' },
];
export const idx = (m, x, y) => y * m.w + x;
export const cellX = (m, i) => i % m.w;
export const cellY = (m, i) => Math.floor(i / m.w);
const KEY_COLORS = ['brass', 'teal'];

/** Is there a wall (or unbroken cracked wall) between cell i and its neighbour in direction d? */
export function wallBetween(m, i, d) {
  const x = cellX(m, i), y = cellY(m, i);
  const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
  if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) return true;
  if (d === 1) return m.right[i];
  if (d === 3) return m.right[idx(m, nx, ny)];
  if (d === 2) return m.down[i];
  return m.down[idx(m, nx, ny)];
}

/** Edge key for a cracked (breakable) wall between i and its neighbour in direction d. */
export function edgeKey(m, i, d) {
  const x = cellX(m, i), y = cellY(m, i);
  if (d === 1) return `r${i}`;
  if (d === 3) return `r${idx(m, x - 1, y)}`;
  if (d === 2) return `d${i}`;
  return `d${idx(m, x, y - 1)}`;
}

/**
 * One step from cell i in direction d under context ctx {keys:Set, gatesOpen, opened:Set}.
 * Returns the landing cell after ice-slides and portals, or -1 when the step is refused.
 * `trail` (optional array) collects every cell entered, for pickups along a slide.
 */
export function stepTarget(m, i, d, ctx, trail) {
  const here = m.tiles.get(i);
  if (here && here.kind === 'oneway' && here.dir !== d) return -1;
  if (wallBetween(m, i, d)) return -1;
  let cur = i + DIRS[d].dy * m.w + DIRS[d].dx;
  if (!enterable(m, cur, ctx)) return -1;
  if (trail) trail.push(cur);
  // Ice: keep sliding the same way while standing on ice and the next cell lets us in.
  let guard = 0;
  while (m.tiles.get(cur)?.kind === 'ice' && guard++ < 64) {
    const t = m.tiles.get(cur);
    if (t && t.kind === 'oneway') break;
    if (wallBetween(m, cur, d)) break;
    const nxt = cur + DIRS[d].dy * m.w + DIRS[d].dx;
    if (!enterable(m, nxt, ctx)) break;
    cur = nxt;
    if (trail) trail.push(cur);
  }
  // Gust vents: landing on one shoves you one cell in the vent's own arrow direction,
  // whatever way you arrived — a fixed push, unlike ice's slide. Vents can chain.
  let gustGuard = 0;
  while (m.tiles.get(cur)?.kind === 'gust' && gustGuard++ < 8) {
    const gd = m.tiles.get(cur).dir;
    if (wallBetween(m, cur, gd)) break;
    const nxt = cur + DIRS[gd].dy * m.w + DIRS[gd].dx;
    if (!enterable(m, nxt, ctx)) break;
    cur = nxt;
    if (trail) trail.push(cur);
  }
  const landed = m.tiles.get(cur);
  if (landed && landed.kind === 'portal') {
    cur = landed.to;
    if (trail) trail.push(cur);
  }
  return cur;
}

/** Can the cartographer stand on cell i right now? Doors and closed gates say no. */
export function enterable(m, i, ctx) {
  const t = m.tiles.get(i);
  if (!t) return true;
  if (t.kind === 'door') return ctx.opened.has(i) || ctx.keys.has(t.color);
  if (t.kind === 'gate') return ctx.gatesOpen;
  return true;
}

/** Plain BFS distances over open corridors (walls only) — placement and farthest-exit math. */
export function corridorDistances(m, from) {
  const dist = new Array(m.w * m.h).fill(-1);
  dist[from] = 0;
  const q = [from];
  for (let head = 0; head < q.length; head++) {
    const i = q[head];
    for (let d = 0; d < 4; d++) {
      if (wallBetween(m, i, d)) continue;
      const n = i + DIRS[d].dy * m.w + DIRS[d].dx;
      if (dist[n] === -1) { dist[n] = dist[i] + 1; q.push(n); }
    }
  }
  return dist;
}

/**
 * Full state-space BFS: position × keys held × gates open, honouring doors, one-ways,
 * ice slides and portals. Returns {steps, path} to the exit, or null when unsolvable.
 * This is the guarantee behind every shipped maze and the par the stars are judged by.
 */
export function solveMaze(m, from = m.start, ctx0 = null) {
  const startCtx = ctx0 || { keys: new Set(), gatesOpen: false, opened: new Set() };
  const keyBit = (c) => 1 << KEY_COLORS.indexOf(c);
  let startMask = 0;
  for (const c of startCtx.keys) startMask |= keyBit(c);
  const seen = new Map();
  const startKey = `${from}|${startMask}|${startCtx.gatesOpen ? 1 : 0}`;
  seen.set(startKey, null);
  const q = [{ i: from, mask: startMask, gates: startCtx.gatesOpen, key: startKey, steps: 0 }];
  for (let head = 0; head < q.length; head++) {
    const s = q[head];
    if (s.i === m.exit) {
      const path = [];
      let k = s.key;
      while (k) { path.push(Number(k.split('|')[0])); k = seen.get(k); }
      return { steps: s.steps, path: path.reverse() };
    }
    const keys = new Set(KEY_COLORS.filter((c) => s.mask & keyBit(c)));
    const ctx = { keys, gatesOpen: s.gates, opened: startCtx.opened };
    for (let d = 0; d < 4; d++) {
      const trail = [];
      const to = stepTarget(m, s.i, d, ctx, trail);
      if (to < 0) continue;
      let mask = s.mask, gates = s.gates;
      for (const c of trail) {
        const t = m.tiles.get(c);
        if (!t) continue;
        if (t.kind === 'key') mask |= keyBit(t.color);
        if (t.kind === 'switch') gates = !gates;
      }
      const key = `${to}|${mask}|${gates ? 1 : 0}`;
      if (seen.has(key)) continue;
      seen.set(key, s.key);
      q.push({ i: to, mask, gates, key, steps: s.steps + 1 });
    }
  }
  return null;
}

/** Next direction on a shortest route to `goal` (mouse-walk, autopilot, hunter brain). */
export function nextStepToward(m, from, goal, ctx) {
  if (from === goal) return -1;
  const prev = new Map([[from, null]]);
  const q = [from];
  for (let head = 0; head < q.length; head++) {
    const i = q[head];
    for (let d = 0; d < 4; d++) {
      const to = stepTarget(m, i, d, ctx);
      if (to < 0 || prev.has(to)) continue;
      prev.set(to, { from: i, dir: d });
      if (to === goal) {
        let cur = to, firstDir = d;
        while (prev.get(cur) && prev.get(cur).from !== from) cur = prev.get(cur).from;
        if (prev.get(cur)) firstDir = prev.get(cur).dir;
        return firstDir;
      }
      q.push(to);
    }
  }
  return -1;
}

function carveMaze(w, h, rng, braid) {
  const right = new Array(w * h).fill(true);
  const down = new Array(w * h).fill(true);
  const visited = new Array(w * h).fill(false);
  const stack = [0];
  visited[0] = true;
  while (stack.length) {
    const i = stack[stack.length - 1];
    const x = i % w, y = Math.floor(i / w);
    const options = [];
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h && !visited[ny * w + nx]) options.push(d);
    }
    if (!options.length) { stack.pop(); continue; }
    const d = rng.pick(options);
    const n = (y + DIRS[d].dy) * w + (x + DIRS[d].dx);
    if (d === 1) right[i] = false;
    if (d === 3) right[n] = false;
    if (d === 2) down[i] = false;
    if (d === 0) down[n] = false;
    visited[n] = true;
    stack.push(n);
  }
  // Braiding knocks out extra walls so there are loops: wrong turns, shortcuts, chases.
  const extra = Math.floor(w * h * braid);
  for (let k = 0; k < extra; k++) {
    const i = rng.int(w * h);
    if (rng.chance(0.5) && i % w < w - 1) right[i] = false;
    else if (Math.floor(i / w) < h - 1) down[i] = false;
  }
  return { right, down };
}

function placeMechanics(m, cfg, rng) {
  const dist = corridorDistances(m, m.start);
  const far = [...Array(m.w * m.h).keys()]
    .filter((i) => i !== m.start && i !== m.exit && dist[i] > 3);
  rng.shuffle(far);
  const deadEnds = far.filter((i) => [0, 1, 2, 3].filter((d) => !wallBetween(m, i, d)).length === 1);
  const take = (preferDead) => {
    const pool = preferDead && deadEnds.length ? deadEnds : far;
    for (let k = 0; k < pool.length; k++) {
      const i = pool[k];
      if (!m.tiles.has(i)) { pool.splice(k, 1); return i; }
    }
    return -1;
  };
  const put = (i, tile) => { if (i >= 0) m.tiles.set(i, tile); return i; };
  const mech = new Set(cfg.mech);

  if (mech.has('key')) {
    put(take(false), { kind: 'door', color: 'brass' });
    put(take(true), { kind: 'key', color: 'brass' });
    if (cfg.w >= 19 && rng.chance(0.7)) {
      put(take(false), { kind: 'door', color: 'teal' });
      put(take(true), { kind: 'key', color: 'teal' });
    }
  }
  if (mech.has('switch')) {
    put(take(false), { kind: 'gate' });
    put(take(false), { kind: 'gate' });
    put(take(true), { kind: 'switch' });
  }
  if (mech.has('portal')) {
    const a = take(true), b = take(true);
    if (a >= 0 && b >= 0) {
      m.tiles.set(a, { kind: 'portal', to: b, pair: 0 });
      m.tiles.set(b, { kind: 'portal', to: a, pair: 0 });
    }
  }
  if (mech.has('ice')) {
    // Frozen patches: short runs of ice along corridors, so slides feel aimed, not random.
    for (let patch = 0; patch < 3; patch++) {
      let i = take(false);
      for (let len = 0; len < 4 && i >= 0; len++) {
        if (!m.tiles.has(i) && i !== m.start && i !== m.exit) m.tiles.set(i, { kind: 'ice' });
        const open = [0, 1, 2, 3].filter((d) => !wallBetween(m, i, d));
        if (!open.length) break;
        const d = rng.pick(open);
        i = i + DIRS[d].dy * m.w + DIRS[d].dx;
      }
    }
  }
  if (mech.has('oneway')) {
    for (let k = 0; k < 3; k++) {
      const i = take(false);
      if (i < 0) break;
      const open = [0, 1, 2, 3].filter((d) => !wallBetween(m, i, d));
      if (open.length) m.tiles.set(i, { kind: 'oneway', dir: rng.pick(open) });
    }
  }
  if (mech.has('gust')) {
    // Vents sit on through-roads with a clear shove target, so the push always lands
    // somewhere real — the state BFS prices every shove into par and solvability.
    for (let k = 0; k < 5; k++) {
      const i = take(false);
      if (i < 0) break;
      const open = [0, 1, 2, 3].filter((d) => !wallBetween(m, i, d));
      if (open.length >= 2) m.tiles.set(i, { kind: 'gust', dir: rng.pick(open) });
    }
  }
  if (mech.has('trap')) for (let k = 0; k < 3; k++) put(take(false), { kind: 'trap' });
  if (mech.has('torch')) for (let k = 0; k < 4; k++) put(take(false), { kind: 'torch' });
  if (mech.has('shrine')) put(take(true), { kind: 'shrine' });
  if (mech.has('breakable')) {
    // Cracked walls seal a shortcut: a walled edge whose far side is a long walk around.
    let placed = 0, guard = 0;
    while (placed < 3 && guard++ < 200) {
      const i = rng.int(m.w * m.h);
      const d = rng.pick([1, 2]);
      const x = cellX(m, i), y = cellY(m, i);
      if ((d === 1 && x >= m.w - 1) || (d === 2 && y >= m.h - 1)) continue;
      if (!wallBetween(m, i, d)) continue;
      const n = i + DIRS[d].dy * m.w + DIRS[d].dx;
      if (Math.abs(dist[i] - dist[n]) < 6) continue;
      m.cracked.set(edgeKey(m, i, d), 2);
      placed++;
    }
  }
  // Three stars hide off the road (dead ends first); coins sprinkle the detours.
  for (let k = 0; k < 3; k++) put(take(true), { kind: 'star' });
  const coins = Math.min(14, 6 + Math.floor(cfg.w / 2));
  for (let k = 0; k < coins; k++) put(take(false), { kind: 'coin' });
}

/**
 * Build one maze from a level config + seed. Retries with salted seeds until the state-space
 * BFS proves it solvable, so a shipped maze can never be a soft-lock. Deterministic per seed.
 */
export function buildMaze(cfg, seedText) {
  let fallback = null;
  for (let attempt = 0; attempt < 80; attempt++) {
    const rng = makeRng(`${seedText}#${attempt}`);
    const { right, down } = carveMaze(cfg.w, cfg.h, rng, cfg.braid ?? 0.12);
    const m = {
      w: cfg.w, h: cfg.h, right, down, tiles: new Map(), cracked: new Map(),
      start: (cfg.h - 1) * cfg.w, exit: 0, seed: seedText, mech: cfg.mech || [],
    };
    const dist = corridorDistances(m, m.start);
    let best = -1;
    for (let i = 0; i < dist.length; i++) if (dist[i] > best) { best = dist[i]; m.exit = i; }
    placeMechanics(m, cfg, rng);
    const solved = solveMaze(m);
    if (!solved) continue;
    m.par = solved.steps;
    // Par sanity: reject portal shortcuts that skip the maze and gate detours that
    // triple it — a maze should be a journey, not a hop or a slog. Keep the first
    // solvable maze as fallback so generation always terminates with a real maze.
    const span = cfg.w + cfg.h;
    if (solved.steps < span * 0.8 || solved.steps > span * 3.4) {
      if (!fallback) { fallback = m; finishMaze(m, cfg, dist, solved); }
      continue;
    }
    finishMaze(m, cfg, dist, solved);
    return m;
  }
  if (fallback) return fallback;
  throw new Error(`could not build a solvable maze for ${seedText}`);
}

/** Attach the solution route and chaser spawns (far from start, never on the exit, spread out). */
function finishMaze(m, cfg, dist, solved) {
  m.solution = solved.path;
  const spawns = [...Array(m.w * m.h).keys()]
    .filter((i) => dist[i] > (cfg.w + cfg.h) / 2 && i !== m.exit)
    .sort((a, b) => dist[b] - dist[a]);
  m.chaserSpawns = [];
  for (const i of spawns) {
    if (m.chaserSpawns.every((s) => Math.abs(cellX(m, s) - cellX(m, i)) + Math.abs(cellY(m, s) - cellY(m, i)) > 5)) {
      m.chaserSpawns.push(i);
    }
    if (m.chaserSpawns.length >= 4) break;
  }
}

/** Endless/daily floor config: bigger, darker and meaner as the floor number climbs. */
export function endlessConfig(floor) {
  const mech = [];
  if (floor >= 1) mech.push('trap');
  if (floor >= 2) mech.push('key');
  if (floor >= 3) mech.push('portal', 'switch');
  if (floor >= 4) mech.push('ice', 'oneway');
  if (floor >= 5) mech.push('dark', 'torch', 'breakable');
  if (floor >= 6) mech.push('gust');
  if (floor >= 7) mech.push('shrine');
  const chasers = floor >= 6 ? ['hunter', 'ambusher', 'patroller']
    : floor >= 4 ? ['hunter', 'patroller'] : floor >= 2 ? ['patroller'] : [];
  return {
    name: `Endless Floor ${floor}`,
    w: Math.min(25, 13 + floor * 2), h: Math.min(17, 9 + floor),
    mech, chasers, braid: 0.12,
  };
}
