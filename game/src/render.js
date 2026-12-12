// Drawing: themed maze board, the inked minimap that fills as you go, HUD with timer/steps/
// Inkshift countdown, and every screen (title, level map, help, pause, results). Canvas only,
// original shapes and system fonts — no image assets anywhere.
import { ACHIEVEMENTS, LEGEND, LEVELS, MODES, WORLDS, worldOfLevel } from './data.js';
import { INKSHIFT_EVERY, lanternRadius, mapPercent, runTime, timeLeft } from './engine.js';
import { DIRS, cellX, cellY, wallBetween } from './maze.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;
const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Segoe UI", system-ui, Arial, sans-serif';

export function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', font = SANS, weight = '600') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function button(app, ctx, x, y, w, h, label, id, opts = {}) {
  const hover = app.mouse.x >= x && app.mouse.x <= x + w && app.mouse.y >= y && app.mouse.y <= y + h;
  ctx.fillStyle = opts.primary ? (hover ? '#ffd75e' : '#f0c44c') : hover ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.10)';
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = opts.primary ? '#8a6a1c' : 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 17, opts.primary ? '#2a1f05' : '#f5efe0', 'center');
  app.buttons.push({ x, y, w, h, id });
}

const TILE_STYLE = {
  coin: ['#ffd75e', '●'], star: ['#ffe066', '★'], key: ['#ffcf5e', '⚿'],
  portal: ['#c792ff', '◎'], switch: ['#7be0c3', '⬢'], ice: ['#bfeaff', '❄'],
  trap: ['#ff6b6b', '✸'], torch: ['#ffb347', '♨'], shrine: ['#a7f3d0', '✦'],
  gust: ['#7fe8d8', '≋'],
};

/** Board geometry for a maze: cell size and origin, shared by drawing and mouse clicks. */
export function boardGeom(maze) {
  const cell = Math.min(884 / maze.w, 636 / maze.h);
  return { cell, ox: 24 + (884 - cell * maze.w) / 2, oy: 96 + (636 - cell * maze.h) / 2 };
}

function drawMazeBoard(app, ctx, run, theme, now) {
  const m = run.maze;
  const { cell, ox, oy } = boardGeom(m);
  app.board = { cell, ox, oy };
  // Parchment frame under the board.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  rr(ctx, ox - 12, oy - 12, cell * m.w + 24, cell * m.h + 24, 14);
  ctx.fill();
  for (let y = 0; y < m.h; y++) {
    for (let x = 0; x < m.w; x++) {
      const i = y * m.w + x;
      ctx.fillStyle = (x + y) % 2 ? theme.floor : theme.floorAlt;
      ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
      const t = m.tiles.get(i);
      if (t && t.kind === 'ice') {
        ctx.fillStyle = 'rgba(160,225,255,0.35)';
        ctx.fillRect(ox + x * cell + 2, oy + y * cell + 2, cell - 4, cell - 4);
      }
      if (t && t.kind === 'door') {
        ctx.fillStyle = t.color === 'brass' ? '#8a5a1c' : '#14665e';
        rr(ctx, ox + x * cell + 3, oy + y * cell + 3, cell - 6, cell - 6, 5);
        ctx.fill();
        text(ctx, '⚿', ox + (x + 0.5) * cell, oy + (y + 0.55) * cell, cell * 0.5, '#ffe9b0', 'center');
      }
      if (t && t.kind === 'gate') {
        ctx.fillStyle = run.gatesOpen ? 'rgba(123,224,195,0.18)' : '#5e4a8a';
        rr(ctx, ox + x * cell + 3, oy + y * cell + 3, cell - 6, cell - 6, 5);
        ctx.fill();
        text(ctx, run.gatesOpen ? '◇' : '▦', ox + (x + 0.5) * cell, oy + (y + 0.55) * cell, cell * 0.48, '#e6dcff', 'center');
      }
    }
  }
  // Exit: a glowing arch, labelled, findable at a glance in every palette.
  const ex = ox + (cellX(m, m.exit) + 0.5) * cell;
  const ey = oy + (cellY(m, m.exit) + 0.5) * cell;
  const pulse = 0.75 + 0.25 * Math.sin(now / 280);
  const glow = ctx.createRadialGradient(ex, ey, 2, ex, ey, cell * 1.5);
  glow.addColorStop(0, theme.exit);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.55 * pulse;
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(ex, ey, cell * 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#0c2412';
  rr(ctx, ex - cell * 0.36, ey - cell * 0.42, cell * 0.72, cell * 0.84, cell * 0.3);
  ctx.fill();
  ctx.strokeStyle = theme.exit;
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, 'EXIT', ex, ey + 1, Math.max(11, cell * 0.34), theme.exit, 'center', SANS, '800');
  // Start marker.
  const sx = ox + (cellX(m, m.start) + 0.5) * cell;
  const sy = oy + (cellY(m, m.start) + 0.5) * cell;
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(sx, sy, cell * 0.3, 0, Math.PI * 2); ctx.stroke();
  text(ctx, 'S', sx, sy + 1, Math.max(10, cell * 0.3), 'rgba(255,255,255,0.75)', 'center', SANS, '800');
  // Tile glyphs.
  for (const [i, t] of m.tiles) {
    if (t.kind === 'door' || t.kind === 'gate') continue;
    const cx = ox + (cellX(m, i) + 0.5) * cell;
    const cy = oy + (cellY(m, i) + 0.55) * cell;
    if (t.kind === 'oneway') {
      text(ctx, DIRS[t.dir].arrow, cx, cy, cell * 0.62, '#ffd166', 'center', SANS, '800');
    } else if (t.kind === 'gust') {
      // A vent: teal ring, wind mark, and the arrow it will shove you along.
      ctx.strokeStyle = 'rgba(127,232,216,0.75)';
      ctx.lineWidth = Math.max(2, cell * 0.07);
      ctx.beginPath(); ctx.arc(cx, cy - cell * 0.05, cell * 0.4, 0, Math.PI * 2); ctx.stroke();
      text(ctx, '≋', cx, cy - cell * 0.22, cell * 0.44, '#7fe8d8', 'center', SANS, '800');
      text(ctx, DIRS[t.dir].arrow, cx, cy + cell * 0.24, cell * 0.5, '#d8fff6', 'center', SANS, '800');
    } else if (TILE_STYLE[t.kind]) {
      const [color, glyph] = TILE_STYLE[t.kind];
      const bob = t.kind === 'star' || t.kind === 'coin' ? Math.sin(now / 350 + i) * cell * 0.04 : 0;
      text(ctx, glyph, cx, cy + bob, cell * (t.kind === 'coin' ? 0.42 : 0.58), color, 'center', SANS, '800');
    }
  }
  // Walls: thick themed blocks with a lit top edge, so corridors read instantly.
  ctx.lineCap = 'round';
  const drawSeg = (x1, y1, x2, y2, color, width) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  };
  for (let y = 0; y < m.h; y++) {
    for (let x = 0; x < m.w; x++) {
      const i = y * m.w + x;
      if (x < m.w - 1 && m.right[i]) {
        drawSeg(ox + (x + 1) * cell, oy + y * cell, ox + (x + 1) * cell, oy + (y + 1) * cell, theme.wall, cell * 0.24);
        drawSeg(ox + (x + 1) * cell, oy + y * cell + 2, ox + (x + 1) * cell, oy + (y + 1) * cell - 2, theme.wallTop, cell * 0.09);
      }
      if (y < m.h - 1 && m.down[i]) {
        drawSeg(ox + x * cell, oy + (y + 1) * cell, ox + (x + 1) * cell, oy + (y + 1) * cell, theme.wall, cell * 0.24);
        drawSeg(ox + x * cell + 2, oy + (y + 1) * cell, ox + (x + 1) * cell - 2, oy + (y + 1) * cell, theme.wallTop, cell * 0.09);
      }
    }
  }
  ctx.strokeStyle = theme.wallTop;
  ctx.lineWidth = Math.max(5, cell * 0.16);
  ctx.strokeRect(ox, oy, cell * m.w, cell * m.h);
  // Cracked (breakable) walls: hatched amber segments.
  for (const key of m.cracked.keys()) {
    const i = Number(key.slice(1));
    const x = cellX(m, i), y = cellY(m, i);
    ctx.strokeStyle = '#ffb347';
    ctx.lineWidth = cell * 0.2;
    ctx.setLineDash([cell * 0.16, cell * 0.12]);
    ctx.beginPath();
    if (key[0] === 'r') { ctx.moveTo(ox + (x + 1) * cell, oy + y * cell); ctx.lineTo(ox + (x + 1) * cell, oy + (y + 1) * cell); }
    else { ctx.moveTo(ox + x * cell, oy + (y + 1) * cell); ctx.lineTo(ox + (x + 1) * cell, oy + (y + 1) * cell); }
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // The Inkshift flash: the wall that just redrew itself, impossible to miss.
  if (run.shiftedEdge && run.shiftFlash > 0) {
    const { i, d, opened } = run.shiftedEdge;
    const x = cellX(m, i), y = cellY(m, i);
    ctx.strokeStyle = opened ? '#7dff9a' : '#ff5e8a';
    ctx.lineWidth = cell * 0.3;
    ctx.globalAlpha = Math.min(1, run.shiftFlash);
    ctx.beginPath();
    if (d === 1) { ctx.moveTo(ox + (x + 1) * cell, oy + y * cell); ctx.lineTo(ox + (x + 1) * cell, oy + (y + 1) * cell); }
    else { ctx.moveTo(ox + x * cell, oy + (y + 1) * cell); ctx.lineTo(ox + (x + 1) * cell, oy + (y + 1) * cell); }
    ctx.stroke();
    ctx.globalAlpha = 1;
    const label = opened ? 'INKSHIFT: OPENED' : 'INKSHIFT: CLOSED';
    ctx.font = `800 15px ${SANS}`;
    const halfLabel = ctx.measureText(label).width / 2 + 8;
    const labelX = Math.min(Math.max(ox + (x + (d === 1 ? 1 : 0.5)) * cell, ox + halfLabel), ox + cell * m.w - halfLabel);
    const labelY = Math.max(oy + 16, oy + (y + (d === 1 ? 0.5 : 1)) * cell - cell * 0.55);
    ctx.fillStyle = 'rgba(8,10,20,0.78)';
    rr(ctx, labelX - halfLabel, labelY - 13, halfLabel * 2, 24, 6);
    ctx.fill();
    text(ctx, label, labelX, labelY, 15, opened ? '#7dff9a' : '#ff8fab', 'center', SANS, '800');
  }
  drawActors(ctx, run, theme, cell, ox, oy, now);
  // Darkness: a lantern pool of light; the exit still beacons faintly through it.
  if (run.dark) {
    const px = ox + (run.disp.x + 0.5) * cell;
    const py = oy + (run.disp.y + 0.5) * cell;
    const r = lanternRadius(run) * cell;
    const grad = ctx.createRadialGradient(px, py, r * 0.35, px, py, r);
    grad.addColorStop(0, 'rgba(4,4,16,0)');
    grad.addColorStop(0.7, 'rgba(4,4,16,0.38)');
    grad.addColorStop(1, 'rgba(4,4,16,0.84)');
    ctx.fillStyle = grad;
    ctx.fillRect(ox - 12, oy - 12, cell * m.w + 24, cell * m.h + 24);
    ctx.globalAlpha = 0.35 + 0.3 * pulse;
    text(ctx, 'EXIT', ex, ey, Math.max(12, cell * 0.36), theme.exit, 'center', SANS, '800');
    ctx.globalAlpha = 1;
  }
}

function drawActors(ctx, run, theme, cell, ox, oy, now) {
  for (const c of run.chasers) {
    const cx = ox + (c.disp.x + 0.5) * cell;
    const cy = oy + (c.disp.y + 0.5) * cell;
    const s = cell * 0.36;
    ctx.fillStyle = c.kind === 'hunter' ? '#e63946' : c.kind === 'ambusher' ? '#9b5de5' : '#f15bb5';
    ctx.beginPath();
    if (c.kind === 'hunter') { ctx.moveTo(cx, cy - s); ctx.lineTo(cx + s, cy + s); ctx.lineTo(cx - s, cy + s); }
    else if (c.kind === 'ambusher') { ctx.moveTo(cx, cy - s); ctx.lineTo(cx + s, cy); ctx.lineTo(cx, cy + s); ctx.lineTo(cx - s, cy); }
    else rr(ctx, cx - s * 0.85, cy - s * 0.85, s * 1.7, s * 1.7, 5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Eyes that track the cartographer.
    const look = Math.atan2(run.disp.y - c.disp.y, run.disp.x - c.disp.x);
    for (const off of [-0.32, 0.32]) {
      const exx = cx + off * s + Math.cos(look) * s * 0.16;
      const eyy = cy - s * 0.1 + Math.sin(look) * s * 0.16;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(exx, eyy, s * 0.24, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#14100c';
      ctx.beginPath(); ctx.arc(exx + Math.cos(look) * s * 0.1, eyy + Math.sin(look) * s * 0.1, s * 0.12, 0, Math.PI * 2); ctx.fill();
    }
    text(ctx, c.kind.toUpperCase(), cx, cy + s + 9, 10, 'rgba(255,255,255,0.85)', 'center', SANS, '800');
  }
  // The cartographer: teal cloak, wide hat, a lantern that is also the light budget.
  const px = ox + (run.disp.x + 0.5) * cell;
  const py = oy + (run.disp.y + 0.5) * cell;
  const bob = Math.sin(now / 220) * cell * 0.03;
  const lanternGlow = ctx.createRadialGradient(px, py, 2, px, py, cell * 1.15);
  lanternGlow.addColorStop(0, 'rgba(255,196,107,0.5)');
  lanternGlow.addColorStop(1, 'rgba(255,196,107,0)');
  ctx.fillStyle = lanternGlow;
  ctx.beginPath(); ctx.arc(px, py, cell * 1.15, 0, Math.PI * 2); ctx.fill();
  // Unmistakable player ring + tag, matching the chasers' name tags.
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(px, py + bob, cell * 0.46, 0, Math.PI * 2); ctx.stroke();
  text(ctx, 'YOU', px, py + cell * 0.46 + 12, 10, '#ffd166', 'center', SANS, '800');
  ctx.fillStyle = run.invuln > 0 && Math.floor(now / 120) % 2 ? '#9be7ff' : '#12808a';
  ctx.beginPath(); ctx.arc(px, py + bob, cell * 0.34, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#083a40';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#f2c894';
  ctx.beginPath(); ctx.arc(px, py - cell * 0.08 + bob, cell * 0.19, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a5a1c';
  ctx.beginPath(); ctx.ellipse(px, py - cell * 0.2 + bob, cell * 0.34, cell * 0.11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(px - cell * 0.17, py - cell * 0.42 + bob, cell * 0.34, cell * 0.24);
  text(ctx, '♨', px + cell * 0.42, py + cell * 0.3 + bob, cell * 0.4, '#ffc46b', 'center', SANS, '800');
}

/** The inked map: explored corridors are drawn in, the rest is blank parchment. */
export function drawMinimap(ctx, run, theme, x, y, w, h) {
  const m = run.maze;
  ctx.fillStyle = '#e9dcbc';
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = '#8a6a1c';
  ctx.lineWidth = 2;
  ctx.stroke();
  const cell = Math.min((w - 16) / m.w, (h - 16) / m.h);
  const ox = x + (w - cell * m.w) / 2;
  const oy = y + (h - cell * m.h) / 2;
  for (const i of run.explored) {
    const cx = ox + cellX(m, i) * cell;
    const cy = oy + cellY(m, i) * cell;
    ctx.fillStyle = i === m.exit ? '#57b96e' : '#c9b183';
    ctx.fillRect(cx, cy, cell, cell);
    ctx.strokeStyle = '#4a3418';
    ctx.lineWidth = Math.max(1, cell * 0.14);
    ctx.beginPath();
    for (let d = 0; d < 4; d++) {
      if (!wallBetween(m, i, d)) continue;
      const x1 = cx + (d === 1 ? cell : 0), y1 = cy + (d === 2 ? cell : 0);
      const x2 = cx + (d === 3 ? 0 : cell), y2 = cy + (d === 0 ? 0 : cell);
      ctx.moveTo(d === 0 || d === 2 ? cx : x1, d === 1 || d === 3 ? cy : y1);
      ctx.lineTo(d === 0 || d === 2 ? cx + cell : x2, d === 1 || d === 3 ? cy + cell : y2);
    }
    ctx.stroke();
    const t = m.tiles.get(i);
    if (t && (t.kind === 'star' || t.kind === 'key' || t.kind === 'portal')) {
      text(ctx, TILE_STYLE[t.kind][1], cx + cell / 2, cy + cell / 2, Math.max(8, cell * 0.8), '#7a2d12', 'center', SANS, '800');
    }
  }
  if (!run.explored.has(m.exit)) {
    text(ctx, '?', ox + (cellX(m, m.exit) + 0.5) * cell, oy + (cellY(m, m.exit) + 0.5) * cell,
      Math.max(11, cell), '#57b96e', 'center', SANS, '800');
  } else {
    text(ctx, 'EXIT', ox + (cellX(m, m.exit) + 0.5) * cell, oy + (cellY(m, m.exit) + 0.5) * cell,
      Math.max(8, cell * 0.62), '#0c3a18', 'center', SANS, '800');
  }
  const px = ox + (run.disp.x + 0.5) * cell;
  const py = oy + (run.disp.y + 0.5) * cell;
  ctx.fillStyle = '#12808a';
  ctx.beginPath(); ctx.arc(px, py, Math.max(3.5, cell * 0.34), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawSidePanel(app, ctx, run, theme) {
  const x = 928, w = 328;
  ctx.fillStyle = 'rgba(10,8,6,0.62)';
  rr(ctx, x, 84, w, 692, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.stroke();
  const cx = x + w / 2;
  text(ctx, run.mode === 'trial' ? 'TIME LEFT' : 'TIME', x + 24, 112, 14, theme.accent, 'left', SANS, '800');
  const shown = run.mode === 'trial' ? timeLeft(run) : runTime(run);
  text(ctx, fmtTime(shown), x + 24, 146, 44, run.mode === 'trial' && shown < 15 ? '#ff6b6b' : '#fff8e7', 'left', SANS, '800');
  text(ctx, 'STEPS', x + 196, 112, 14, theme.accent, 'left', SANS, '800');
  text(ctx, String(run.steps), x + 196, 146, 44, '#fff8e7', 'left', SANS, '800');
  text(ctx, `par ${run.maze.par} steps · map ${mapPercent(run)}% inked`, cx, 182, 15, 'rgba(255,248,231,0.8)', 'center');
  // Stars, coins, keys.
  for (let k = 0; k < 3; k++) {
    text(ctx, '★', x + 52 + k * 40, 214, 30, k < run.starsGot ? '#ffe066' : 'rgba(255,255,255,0.25)', 'center', SANS, '800');
  }
  text(ctx, `● ${run.coins}`, x + 182, 214, 22, '#ffd75e', 'left', SANS, '800');
  const keyText = [...run.keys].map((c) => `⚿${c}`).join(' ') || 'no key';
  text(ctx, keyText, x + w - 20, 214, 15, '#ffcf5e', 'right', SANS, '700');
  // Inkshift countdown — the signature, always on screen.
  const left = INKSHIFT_EVERY - run.sinceShift;
  ctx.fillStyle = 'rgba(255,94,138,0.16)';
  rr(ctx, x + 18, 238, w - 36, 52, 10);
  ctx.fill();
  ctx.strokeStyle = '#ff5e8a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, `INKSHIFT in ${left} step${left === 1 ? '' : 's'}`, cx, 256, 19, '#ff8fab', 'center', SANS, '800');
  text(ctx, 'the maze redraws one wall — trust your map', cx, 278, 12.5, 'rgba(255,248,231,0.75)', 'center');
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  rr(ctx, x + 30, 284, w - 60, 5, 3);
  ctx.fill();
  ctx.fillStyle = '#ff5e8a';
  rr(ctx, x + 30, 284, (w - 60) * (run.sinceShift / INKSHIFT_EVERY), 5, 3);
  ctx.fill();
  // Lantern oil in the dark worlds.
  let panelY = 302;
  if (run.dark) {
    text(ctx, 'LANTERN OIL', x + 24, panelY + 8, 13, '#ffc46b', 'left', SANS, '800');
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    rr(ctx, x + 130, panelY, w - 154, 16, 8);
    ctx.fill();
    ctx.fillStyle = run.oil > 25 ? '#ffc46b' : '#ff6b6b';
    rr(ctx, x + 130, panelY, (w - 154) * (run.oil / 100), 16, 8);
    ctx.fill();
    text(ctx, `${Math.round(run.oil)}`, x + w - 24, panelY + 8, 13, '#ffc46b', 'right', SANS, '800');
    panelY += 30;
  }
  // Gust vents in the Gale Spires (and deep endless): state + rides, always readable.
  if ((run.cfg.mech || []).includes('gust')) {
    text(ctx, `≋ GUST VENTS shove you one cell · ridden ${run.gustsRidden}`, cx, panelY + 8, 13.5, '#7fe8d8', 'center', SANS, '800');
    panelY += 26;
  }
  text(ctx, `INKED MAP — fills as you go (${mapPercent(run)}%)`, cx, panelY + 10, 14, theme.accent, 'center', SANS, '800');
  drawMinimap(ctx, run, theme, x + 18, panelY + 24, w - 36, 196);
  const legendY = panelY + 236;
  text(ctx, 'Arrows/WASD move · click a corridor to walk', cx, legendY, 13.5, 'rgba(255,248,231,0.85)', 'center');
  text(ctx, 'M map · P pause · H help · R restart', cx, legendY + 20, 13.5, 'rgba(255,248,231,0.65)', 'center');
  const by = 776 - 44;
  button(app, ctx, x + 18, by, 92, 40, '❚❚ Pause', 'pause', { size: 15 });
  button(app, ctx, x + 118, by, 92, 40, 'Map (M)', 'map', { size: 15 });
  button(app, ctx, x + 218, by, 92, 40, 'Menu', 'menu', { size: 15 });
}

function drawHeader(ctx, run, theme) {
  const title = run.mode === 'endless' ? run.cfg.name
    : `${theme.name} ${run.levelIndex % 4 + 1}/4 — ${run.cfg.name}`;
  text(ctx, title, 24, 34, 27, '#fff8e7', 'left', SERIF, '700');
  const modeName = MODES.find((m) => m.id === run.mode)?.name || run.mode;
  text(ctx, `${modeName} · ${theme.tag}`, 24, 64, 15, theme.accent, 'left', SANS, '600');
  text(ctx, 'INKSHIFT CARTOGRAPHER', 1256, 34, 15, 'rgba(255,248,231,0.55)', 'right', SANS, '800');
}

export function drawPlay(app, ctx, now) {
  const run = app.run;
  const theme = app.theme;
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, theme.sky);
  grad.addColorStop(1, '#0d0a07');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawHeader(ctx, run, theme);
  drawMazeBoard(app, ctx, run, theme, now);
  drawSidePanel(app, ctx, run, theme);
  if (run.message && run.elapsed < run.messageUntil) {
    ctx.fillStyle = 'rgba(8,6,4,0.82)';
    const w = Math.min(860, 40 + run.message.length * 8.4);
    rr(ctx, 24 + (884 - w) / 2, 742, w, 40, 10);
    ctx.fill();
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, run.message, 24 + 884 / 2, 763, 17, '#fff8e7', 'center');
  }
  if (app.toast && now < app.toastUntil) {
    ctx.fillStyle = 'rgba(58,42,8,0.94)';
    rr(ctx, 390, 88, 500, 52, 12);
    ctx.fill();
    ctx.strokeStyle = '#ffd75e';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, app.toast, 640, 115, 18, '#ffe9b0', 'center', SANS, '800');
  }
}

function overlay(ctx, title) {
  ctx.fillStyle = 'rgba(6,4,3,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#221a10';
  rr(ctx, 290, 90, 700, 620, 18);
  ctx.fill();
  ctx.strokeStyle = '#a07c3f';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  text(ctx, title, 640, 140, 36, '#ffe9b0', 'center', SERIF, '700');
}

export function drawHelp(app, ctx) {
  overlay(ctx, 'How to cartograph');
  const lines = [
    'Reach the glowing EXIT. The run is timed and every step is counted.',
    'Your INKED MAP (right) fills in as you explore — press M for the big map.',
    'SIGNATURE: every 20 steps an INKSHIFT redraws one wall, opening a sealed',
    'corridor or closing one you inked. It never traps you; your live map is truth.',
    'Arrows / WASD move (hold to keep walking). Click any corridor to walk there.',
    'Keys open their colour door · portals pair up · switches toggle gates.',
    'Ice slides you · one-ways only let you leave by the arrow · gust vents shove you.',
    'Traps cost +5s · cracked walls break after two bumps · shrines are respawns.',
    'In dark worlds your lantern oil drains per step; torches refill it.',
    'Patrollers loop, hunters chase by shortest path, ambushers cut to your road.',
    'Caught = +10s and back to your shrine. Stars: finish, beat par, find all 3 ★.',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 196 + i * 30, 17.5, '#f5efe0', 'center', SANS, i === 2 || i === 3 ? '800' : '500'));
  LEGEND.forEach(([glyph, what], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    text(ctx, `${glyph}  ${what}`, 360 + col * 330, 530 + row * 19, 13.5, 'rgba(245,239,224,0.85)', 'left');
  });
  button(app, ctx, 540, 716 - 64, 200, 46, 'Back to the maze', 'close-overlay', { primary: true });
}

export function drawPause(app, ctx) {
  overlay(ctx, 'Paused — the ink dries');
  const s = app.settings;
  const rows = [
    ['sound', `Sound effects: ${s.sound ? 'ON' : 'OFF'}`],
    ['music', `Ambient music: ${s.music ? 'ON' : 'OFF'}`],
    ['speed', `Walk speed: ${s.speed}`],
    ['shake', `Screen shake: ${s.shake ? 'ON' : 'OFF'}`],
  ];
  rows.forEach(([id, label], i) => {
    button(app, ctx, 440, 210 + i * 64, 400, 50, label, `setting-${id}`, { size: 18 });
  });
  button(app, ctx, 440, 486, 400, 54, '▶ Resume', 'close-overlay', { primary: true, size: 20 });
  button(app, ctx, 440, 554, 190, 48, '↻ Restart', 'restart', { size: 17 });
  button(app, ctx, 650, 554, 190, 48, 'Level map', 'menu', { size: 17 });
}

export function drawBigMap(app, ctx) {
  overlay(ctx, `Your inked map — ${mapPercent(app.run)}% charted`);
  drawMinimap(ctx, app.run, app.theme, 390, 190, 500, 420);
  text(ctx, 'Blank parchment is unexplored. The map redraws live when an Inkshift lands.', 640, 642, 16, 'rgba(245,239,224,0.85)', 'center');
  button(app, ctx, 540, 652, 200, 46, 'Back (M)', 'close-overlay', { primary: true });
}

export function drawResults(app, ctx) {
  const run = app.run;
  ctx.fillStyle = 'rgba(6,4,3,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#221a10';
  rr(ctx, 340, 110, 600, 580, 18);
  ctx.fill();
  ctx.strokeStyle = '#ffd75e';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  text(ctx, run.won ? 'You found the way out!' : 'The clock wins this page', 640, 168, 36, '#ffe9b0', 'center', SERIF, '700');
  text(ctx, run.cfg.name, 640, 206, 18, app.theme.accent, 'center');
  if (run.won) {
    for (let k = 0; k < 3; k++) {
      text(ctx, '★', 560 + k * 80, 262, 64, k < run.winStars ? '#ffe066' : 'rgba(255,255,255,0.2)', 'center', SANS, '800');
    }
    text(ctx, 'finish · beat par · all 3 stars', 640, 306, 14, 'rgba(245,239,224,0.7)', 'center');
  }
  const rows = [
    ['Time', fmtTime(runTime(run))], ['Steps', `${run.steps} (par ${run.maze.par})`],
    ['Stars found', `${run.starsGot} / 3`], ['Coins', String(run.coins)],
    ['Map inked', `${mapPercent(run)}%`], ['Inkshifts survived', String(run.shifts)],
    ['Traps / caught', `${run.trapsHit} / ${run.catches}`], ['Score', String(run.score)],
  ];
  rows.forEach(([label, value], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    text(ctx, label, 420 + col * 280, 352 + row * 40, 16, 'rgba(245,239,224,0.7)', 'left');
    text(ctx, value, 640 + col * 280 - 40, 352 + row * 40, 19, '#fff8e7', 'right', SANS, '800');
  });
  if (app.newAchievements.length) {
    text(ctx, `Achievement: ${app.newAchievements.join(' · ')}`, 640, 522, 16, '#ffd75e', 'center', SANS, '800');
  }
  const nextLabel = run.mode === 'endless' ? 'Next floor ↓' : 'Next maze ▶';
  button(app, ctx, 400, 556, 220, 54, nextLabel, 'next', { primary: true, size: 19 });
  button(app, ctx, 640, 556, 160, 54, '↻ Replay', 'restart', { size: 17 });
  button(app, ctx, 820, 556, 120, 54, 'Map', 'menu', { size: 17 });
}

export function drawTitle(app, ctx, now) {
  // A live maze behind the title: the game shows itself before it explains itself.
  drawPlay(app, ctx, now);
  ctx.fillStyle = 'rgba(8,6,4,0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'INKSHIFT', 640, 150, 84, '#ffe9b0', 'center', SERIF, '700');
  text(ctx, 'C A R T O G R A P H E R', 640, 222, 40, '#ffd75e', 'center', SERIF, '700');
  text(ctx, 'Every 20 steps, the maze redraws one wall. Your inked map is the only truth.', 640, 272, 21, '#fff8e7', 'center', SANS, '700');
  text(ctx, '28 named mazes · 7 worlds · 12 mechanics · 3 modes · 16 achievements', 640, 308, 17, app.theme.accent, 'center', SANS, '800');
  const totalStars = app.progress.stars.reduce((a, b) => a + b, 0);
  button(app, ctx, 440, 348, 400, 58, `▶ Campaign — ${totalStars}/${LEVELS.length * 3} stars`, 'mode-campaign', { primary: true, size: 21 });
  button(app, ctx, 440, 420, 400, 54, '⏱ Timed Trial', 'mode-trial', { size: 19 });
  button(app, ctx, 440, 488, 400, 54, '∞ Endless / Daily seed', 'mode-endless', { size: 19 });
  button(app, ctx, 440, 556, 400, 48, 'How to play (H)', 'help', { size: 17 });
  text(ctx, 'Keyboard + mouse · original art & synth sound · no network, ever', 640, 648, 15, 'rgba(255,248,231,0.75)', 'center');
  text(ctx, `Achievements ${app.progress.achievements.length}/${ACHIEVEMENTS.length} · best endless floor ${app.progress.bestFloor}`, 640, 678, 15, 'rgba(255,248,231,0.75)', 'center');
}

const MECH_ICON = { key: '⚿', portal: '◎', switch: '⬢', ice: '❄', oneway: '➜', dark: '♨', trap: '✸', breakable: '▦', torch: '♨', shrine: '✦', gust: '≋' };

export function drawSelect(app, ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#1c150d');
  grad.addColorStop(1, '#0d0a07');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'The Cartographer\'s Atlas', 40, 44, 34, '#ffe9b0', 'left', SERIF, '700');
  text(ctx, '28 mazes across 7 worlds — pick a page. Stars: finish · beat par · find all 3 ★.', 40, 80, 16, 'rgba(255,248,231,0.8)', 'left');
  MODES.forEach((mode, i) => {
    const active = app.mode === mode.id;
    button(app, ctx, 760 + i * 164, 24, 156, 44, mode.name, `tab-${mode.id}`,
      { primary: active, size: 15 });
  });
  if (app.mode === 'endless') {
    text(ctx, 'Endless floors grow bigger, darker and meaner. The daily seed is the same for everyone today.', 640, 150, 19, '#fff8e7', 'center');
    button(app, ctx, 390, 210, 500, 64, '∞ Start endless floor 1', 'endless-start', { primary: true, size: 21 });
    button(app, ctx, 390, 292, 500, 64, `☀ Daily seed — ${app.dailyText}`, 'daily-start', { size: 19 });
    text(ctx, `Best endless floor reached: ${app.progress.bestFloor}`, 640, 404, 17, app.theme.accent, 'center', SANS, '800');
  } else {
    WORLDS.forEach((world, wi) => {
      const y = 106 + wi * 82;
      ctx.fillStyle = world.sky;
      rr(ctx, 32, y, 1216, 74, 12);
      ctx.fill();
      ctx.strokeStyle = world.wallTop;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      text(ctx, `${wi + 1}. ${world.name}`, 52, y + 25, 19, world.ink, 'left', SERIF, '700');
      text(ctx, world.tag, 52, y + 50, 13, world.accent, 'left');
      for (let k = 0; k < 4; k++) {
        const li = wi * 4 + k;
        const level = LEVELS[li];
        const unlocked = li === 0 || app.progress.stars[li - 1] > 0 || app.progress.unlocked > li;
        const x = 430 + k * 204;
        const hover = app.mouse.x >= x && app.mouse.x <= x + 192 && app.mouse.y >= y + 8 && app.mouse.y <= y + 66;
        ctx.fillStyle = hover && unlocked ? 'rgba(255,255,255,0.20)' : 'rgba(0,0,0,0.35)';
        rr(ctx, x, y + 8, 192, 58, 10);
        ctx.fill();
        ctx.strokeStyle = unlocked ? world.accent : 'rgba(255,255,255,0.2)';
        ctx.stroke();
        text(ctx, unlocked ? level.name : '🔒 sealed page', x + 96, y + 27, 15.5, unlocked ? '#fff8e7' : 'rgba(255,255,255,0.45)', 'center', SANS, '700');
        const stars = app.progress.stars[li] || 0;
        const icons = [...new Set(level.mech.map((m) => MECH_ICON[m]))].join(' ');
        const chasers = level.chasers.length ? ` · ${level.chasers.length} chaser${level.chasers.length > 1 ? 's' : ''}` : '';
        text(ctx, unlocked ? `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}  ${icons}${chasers}` : 'finish the page before',
          x + 96, y + 49, icons.split(' ').length >= 5 ? 11.5 : 13.5, stars ? '#ffe066' : 'rgba(255,248,231,0.65)', 'center');
        if (unlocked) app.buttons.push({ x, y: y + 8, w: 192, h: 58, id: `level-${li}` });
      }
    });
  }
  const got = ACHIEVEMENTS.filter((a) => app.progress.achievements.includes(a.id));
  text(ctx, `Achievements ${got.length}/${ACHIEVEMENTS.length}${got.length ? ': ' + got.map((a) => a.name).join(' · ') : ' — finish a maze to ink the first'}`,
    640, 706, 14.5, '#ffd75e', 'center', SANS, '700');
  button(app, ctx, 40, 726, 160, 46, '← Title', 'title', { size: 16 });
  button(app, ctx, 1080, 726, 160, 46, 'How to play', 'help', { size: 16 });
  text(ctx, app.mode === 'trial' ? 'Timed Trial: same atlas, countdown on every page.' : 'Progress, stars and achievements save on this device.',
    640, 750, 14, 'rgba(255,248,231,0.6)', 'center');
}
