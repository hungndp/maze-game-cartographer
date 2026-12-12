// Keyboard + mouse: arrows/WASD (held keys keep walking), click a corridor to pathfind-walk
// there, M/P/H/R shortcuts, and button hit-testing against render.js's registry.

export const KEY_DIRS = {
  ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1,
  ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3,
};

/** Wire DOM events into app callbacks: onDir(dir), onKey(code), onClick(x, y), onMove(x, y). */
export function attachInput(canvas, app, handlers) {
  const held = new Set();
  app.heldDirs = held;
  window.addEventListener('keydown', (ev) => {
    if (KEY_DIRS[ev.code] !== undefined) {
      ev.preventDefault();
      if (!held.has(ev.code)) {
        held.add(ev.code);
        handlers.onDir(KEY_DIRS[ev.code]);
      }
      return;
    }
    handlers.onKey(ev.code);
  });
  window.addEventListener('keyup', (ev) => held.delete(ev.code));
  window.addEventListener('blur', () => held.clear());

  const toView = (ev) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - rect.left) / rect.width) * 1280,
      y: ((ev.clientY - rect.top) / rect.height) * 800,
    };
  };
  canvas.addEventListener('pointermove', (ev) => { app.mouse = toView(ev); });
  canvas.addEventListener('pointerdown', (ev) => {
    const p = toView(ev);
    app.mouse = p;
    handlers.onClick(p.x, p.y);
  });
}

/** The direction currently held, most recent key winning, or -1. */
export function heldDirection(app) {
  let dir = -1;
  for (const code of app.heldDirs || []) dir = KEY_DIRS[code];
  return dir;
}

/** Button id at a point, from the registry render.js filled this frame. */
export function buttonAt(app, x, y) {
  for (let i = app.buttons.length - 1; i >= 0; i--) {
    const b = app.buttons[i];
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
  }
  return null;
}

/** Maze cell at a point on the board, or -1 when the click lands off the maze. */
export function cellAt(app, x, y) {
  if (!app.board || !app.run) return -1;
  const { cell, ox, oy } = app.board;
  const cx = Math.floor((x - ox) / cell);
  const cy = Math.floor((y - oy) / cell);
  if (cx < 0 || cy < 0 || cx >= app.run.maze.w || cy >= app.run.maze.h) return -1;
  return cy * app.run.maze.w + cx;
}
