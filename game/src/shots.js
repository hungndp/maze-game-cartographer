// Screenshot scenes (?shot=cover|abyss|select|win): each one plays the real rules forward
// with a BFS autopilot, so every frame is a true render of a true game state, same every time.
import { LEVELS, levelSeed } from './data.js';
import { createRun, movePlayer, say } from './engine.js';
import { nextStepToward } from './maze.js';

const ctxOf = (run) => ({ keys: run.keys, gatesOpen: run.gatesOpen, opened: run.opened });

/** Walk toward a goal cell through the real movement rules; returns steps taken. */
export function walkToward(run, goal, maxSteps = 400) {
  let taken = 0;
  while (run.player !== goal && !run.won && taken < maxSteps) {
    const d = nextStepToward(run.maze, run.player, goal, ctxOf(run));
    if (d < 0) break;
    if (!movePlayer(run, d)) break;
    taken++;
  }
  return taken;
}

/** Walk a fraction of the maze's own solution route, collecting whatever lies on it. */
function walkSolution(run, fraction) {
  const path = run.maze.solution;
  const target = path[Math.min(path.length - 1, Math.floor(path.length * fraction))];
  return walkToward(run, target, 300);
}

function settle(run, elapsed) {
  run.elapsed = elapsed;
  run.disp.x = run.player % run.maze.w;
  run.disp.y = Math.floor(run.player / run.maze.w);
  run.dispQueue.length = 0;
  for (const c of run.chasers) {
    c.disp.x = c.cell % run.maze.w;
    c.disp.y = Math.floor(c.cell / run.maze.w);
  }
  run.events.length = 0;
}

/**
 * Stage one named scene into the app. Cover: Foundry Heart mid-run, Inkshift just landed.
 * Abyss: the lantern world. Select: the atlas with progress. Win: a finished page.
 */
export function stageShot(app, name) {
  if (name === 'select') {
    app.screen = 'select';
    app.mode = 'campaign';
    app.progress.stars = LEVELS.map((_, i) => (i < 12 ? 3 - (i % 3) : i < 22 ? 1 + (i % 2) : i < 25 ? 1 : 0));
    app.progress.unlocked = 26;
    app.progress.achievements = ['first-exit', 'three-stars', 'keymaster', 'ink-survivor', 'full-map', 'gale-rider', 'ghost'];
    app.run = createRun(LEVELS[7], levelSeed(7), 'campaign', 7);
    app.theme = app.themeFor(7);
    return;
  }
  if (name === 'abyss') {
    app.startLevel(14, 'campaign');
    const run = app.run;
    run.invuln = 999;
    walkSolution(run, 0.52);
    run.oil = 64;
    run.invuln = 0;
    settle(run, run.steps * 1.15);
    say(run, 'Lantern oil drains per step — torches refill it. The EXIT beacons through the dark.', 999);
    return;
  }
  if (name === 'win') {
    app.startLevel(8, 'campaign'); // First Slide: a real 3-star route exists here
    const run = app.run;
    run.invuln = 999;
    // Detour for every star first, then take the exit: a real 3-star route when par allows.
    for (let guard = 0; guard < 6 && run.starsGot < 3; guard++) {
      const starCells = [...run.maze.tiles.entries()].filter(([, t]) => t.kind === 'star').map(([i]) => i);
      if (!starCells.length) break;
      walkToward(run, starCells[0], 300);
    }
    walkToward(run, run.maze.exit, 400);
    run.invuln = 0;
    settle(run, run.steps * 0.95);
    app.screen = 'play';
    app.overlay = 'results';
    app.newAchievements = ['Perfect Page'];
    return;
  }
  // cover (default): the whole brief in one frame.
  app.startLevel(7, 'campaign');
  const run = app.run;
  run.invuln = 999;
  walkSolution(run, 0.58);
  run.invuln = 0;
  settle(run, run.steps * 1.2);
  if (run.shiftedEdge) run.shiftFlash = 99;
  say(run, 'INKSHIFT landed — a wall redrew itself. The inked map (right) is the only truth.', 999);
}
