// Boot and wiring: app state, saved progress, achievements, the frame loop, and every
// button/key/click action. Rules live in engine.js, drawing in render.js, sound in audio.js.
import { ACHIEVEMENTS, LEVELS, WORLDS, levelSeed, worldOfLevel } from './data.js';
import { createRun, mapPercent, movePlayer, say, tickRun } from './engine.js';
import { endlessConfig, nextStepToward } from './maze.js';
import { dailySeedText } from './rng.js';
import {
  VIEW_H, VIEW_W, drawBigMap, drawHelp, drawPause, drawPlay, drawResults, drawSelect, drawTitle,
} from './render.js';
import { attachInput, buttonAt, cellAt, heldDirection } from './input.js';
import { audioSettings, playEvent, pokeAudio, startMusic } from './audio.js';
import { stageShot, walkToward } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const SAVE_KEY = 'inkshift-cartographer-v1';

function loadSave() {
  const fresh = {
    stars: LEVELS.map(() => 0), unlocked: 1, achievements: [], bestFloor: 0,
    totals: { doors: 0, portals: 0, coins: 0, gusts: 0 },
    settings: { sound: true, music: true, speed: 'normal', shake: true },
  };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return fresh;
    const saved = JSON.parse(raw);
    // Pad stars when new worlds ship, so old saves keep their atlas and gain the new pages.
    const stars = LEVELS.map((_, i) => (saved.stars && saved.stars[i]) || 0);
    return { ...fresh, ...saved, stars, totals: { ...fresh.totals, ...saved.totals },
             settings: { ...fresh.settings, ...saved.settings } };
  } catch { return fresh; }
}

const app = {
  screen: 'title', overlay: null, mode: 'campaign',
  run: null, theme: WORLDS[0], buttons: [], mouse: { x: -99, y: -99 }, board: null,
  progress: loadSave(), settings: null, toast: '', toastUntil: 0,
  newAchievements: [], walkTarget: -1, resultsAt: 0, shakeUntil: 0,
  dailyText: dailySeedText(), heldDirs: new Set(),
  themeFor: (levelIndex) => worldOfLevel(levelIndex),
};
app.settings = app.progress.settings;
audioSettings.sound = app.settings.sound;
audioSettings.music = app.settings.music;

function save() {
  app.progress.settings = app.settings;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(app.progress)); } catch { /* private mode */ }
}

function unlock(id) {
  if (app.progress.achievements.includes(id)) return;
  app.progress.achievements.push(id);
  const def = ACHIEVEMENTS.find((a) => a.id === id);
  app.toast = `★ Achievement — ${def ? def.name : id}`;
  app.toastUntil = performance.now() + 3400;
  if (app.run && (app.run.won || app.run.failed)) app.newAchievements.push(def ? def.name : id);
  save();
}

function startRun(cfg, seedText, mode, levelIndex, floor, theme) {
  app.run = createRun(cfg, seedText, mode, levelIndex, floor);
  app.theme = theme;
  app.mode = mode;
  app.screen = 'play';
  app.overlay = null;
  app.walkTarget = -1;
  app.newAchievements = [];
  statusEl.textContent = `${cfg.name}. ${app.run.message}`;
}

app.startLevel = (levelIndex, mode) => {
  startRun(LEVELS[levelIndex], levelSeed(levelIndex), mode, levelIndex, 1, worldOfLevel(levelIndex));
};

function startEndless(floor, seedBase) {
  const cfg = endlessConfig(floor);
  const theme = WORLDS[Math.min(WORLDS.length - 1, Math.floor((floor - 1) / 2))];
  startRun(cfg, `${seedBase}-floor-${floor}`, 'endless', -1, floor, theme);
  app.run.seedBase = seedBase;
  if (floor > app.progress.bestFloor) { app.progress.bestFloor = floor; save(); }
  if (floor >= 5) unlock('deep-endless');
}

function onWin() {
  const run = app.run;
  unlock('first-exit');
  if (run.winStars >= 3) unlock('three-stars');
  if (run.trapsHit === 0) unlock('untouched');
  if (run.mode === 'trial') unlock('trial-win');
  if (run.closeCall) unlock('close-call');
  if (run.chasers.length && run.catches === 0) unlock('ghost');
  if (String(run.seedText).startsWith('daily-')) unlock('daily');
  if (run.levelIndex >= 0) {
    if (run.winStars > (app.progress.stars[run.levelIndex] || 0)) {
      app.progress.stars[run.levelIndex] = run.winStars;
    }
    app.progress.unlocked = Math.max(app.progress.unlocked, run.levelIndex + 2);
    const worldsInked = WORLDS.every((_, wi) =>
      [0, 1, 2, 3].some((k) => (app.progress.stars[wi * 4 + k] || 0) > 0));
    if (worldsInked) unlock('seven-worlds');
    if (app.progress.stars.reduce((a, b) => a + b, 0) >= 42) unlock('full-atlas');
  }
  save();
}

function processEvents() {
  const run = app.run;
  for (const ev of run.events) {
    playEvent(ev);
    if (ev.type === 'door' && ++app.progress.totals.doors >= 10) unlock('keymaster');
    if (ev.type === 'portal' && ++app.progress.totals.portals >= 10) unlock('portal-hopper');
    if (ev.type === 'coin' && ++app.progress.totals.coins >= 100) unlock('coin-purse');
    if (ev.type === 'gust' && ++app.progress.totals.gusts >= 10) unlock('gale-rider');
    if (ev.type === 'inkshift' && run.shifts >= 5) unlock('ink-survivor');
    if ((ev.type === 'trap' || ev.type === 'caught' || ev.type === 'inkshift') && app.settings.shake) {
      app.shakeUntil = performance.now() + 260;
    }
    if (ev.type === 'win') { onWin(); app.resultsAt = performance.now() + 850; }
    if (ev.type === 'fail') app.resultsAt = performance.now() + 850;
  }
  run.events.length = 0;
  if (mapPercent(run) >= 90) unlock('full-map');
  statusEl.textContent = run.message;
}

function doMove(dir) {
  if (app.screen !== 'play' || app.overlay || !app.run) return;
  movePlayer(app.run, dir);
  processEvents();
}

function handleAction(id) {
  pokeAudio();
  startMusic();
  playEvent({ type: 'click' });
  const run = app.run;
  if (id === 'mode-campaign' || id === 'mode-trial') {
    app.mode = id.slice(5);
    app.screen = 'select';
  } else if (id === 'mode-endless') { app.mode = 'endless'; app.screen = 'select'; }
  else if (id.startsWith('tab-')) app.mode = id.slice(4);
  else if (id.startsWith('level-')) app.startLevel(Number(id.slice(6)), app.mode === 'trial' ? 'trial' : 'campaign');
  else if (id === 'endless-start') startEndless(1, 'endless');
  else if (id === 'daily-start') startEndless(1, app.dailyText);
  else if (id === 'title') { app.screen = 'title'; app.overlay = null; }
  else if (id === 'menu') { app.screen = 'select'; app.overlay = null; }
  else if (id === 'help') app.overlay = 'help';
  else if (id === 'pause') app.overlay = 'pause';
  else if (id === 'map') app.overlay = 'map';
  else if (id === 'close-overlay') app.overlay = null;
  else if (id === 'restart' && run) {
    if (run.mode === 'endless') startEndless(run.floor, run.seedBase || 'endless');
    else app.startLevel(run.levelIndex, run.mode);
  } else if (id === 'next' && run) {
    if (run.mode === 'endless') startEndless(run.floor + 1, run.seedBase || 'endless');
    else if (run.levelIndex + 1 < LEVELS.length) app.startLevel(run.levelIndex + 1, run.mode);
    else { app.screen = 'select'; app.overlay = null; }
  } else if (id.startsWith('setting-')) {
    const key = id.slice(8);
    if (key === 'speed') {
      app.settings.speed = { slow: 'normal', normal: 'fast', fast: 'slow' }[app.settings.speed];
    } else {
      app.settings[key] = !app.settings[key];
      audioSettings.sound = app.settings.sound;
      audioSettings.music = app.settings.music;
    }
    save();
  }
}

attachInput(canvas, app, {
  onDir(dir) {
    app.walkTarget = -1;
    doMove(dir);
  },
  onKey(code) {
    pokeAudio();
    if (code === 'KeyM') app.overlay = app.overlay === 'map' ? null : (app.screen === 'play' ? 'map' : app.overlay);
    else if (code === 'KeyP' || code === 'Escape') {
      if (app.overlay) app.overlay = null;
      else if (app.screen === 'play') app.overlay = 'pause';
    } else if (code === 'KeyH') app.overlay = app.overlay === 'help' ? null : 'help';
    else if (code === 'KeyR' && app.screen === 'play') handleAction('restart');
    else if (code === 'Enter' && app.screen === 'title') handleAction('mode-campaign');
  },
  onClick(x, y) {
    pokeAudio();
    startMusic();
    const id = buttonAt(app, x, y);
    if (id) { handleAction(id); return; }
    if (app.screen === 'play' && !app.overlay && app.run && !app.run.won) {
      const cell = cellAt(app, x, y);
      if (cell >= 0 && cell !== app.run.player) {
        app.walkTarget = cell;
        say(app.run, 'Walking there — any arrow key takes back control.', 2.5);
      }
    }
  },
  onMove() {},
});

// Title backdrop: a real Foundry Heart run, walked halfway in, behind the title card.
app.startLevel(7, 'campaign');
app.run.invuln = 999;
walkToward(app.run, app.run.maze.solution[Math.floor(app.run.maze.solution.length * 0.55)], 300);
app.run.invuln = 0;
app.run.elapsed = app.run.steps * 1.2;
app.run.events.length = 0;
app.screen = 'title';

const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(app, shot);

const REPEAT_MS = { slow: 215, normal: 150, fast: 105 };
let lastFrame = performance.now();
let lastStepAt = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  const playing = app.screen === 'play' && !app.overlay && app.run;
  if (playing && !shot) {
    tickRun(app.run, dt);
    processEvents();
    if ((app.run.won || app.run.failed) && app.resultsAt && now >= app.resultsAt) {
      app.overlay = 'results';
      app.resultsAt = 0;
    }
    // Held keys and click-to-walk share one step clock, so movement answers at once
    // on the first press and then flows at the chosen speed.
    if (now - lastStepAt >= REPEAT_MS[app.settings.speed] && app.run.dispQueue.length < 3) {
      const held = heldDirection(app);
      if (held >= 0) { doMove(held); lastStepAt = now; }
      else if (app.walkTarget >= 0) {
        if (app.run.player === app.walkTarget || app.run.won) app.walkTarget = -1;
        else {
          const d = nextStepToward(app.run.maze, app.run.player, app.walkTarget,
            { keys: app.run.keys, gatesOpen: app.run.gatesOpen, opened: app.run.opened });
          if (d < 0) {
            say(app.run, 'No open route there yet — a key, switch or Inkshift may change that.', 3.5);
            app.walkTarget = -1;
          } else { doMove(d); lastStepAt = now; }
        }
      }
    }
  }
  app.buttons = [];
  ctx.save();
  if (now < app.shakeUntil) {
    const s = 5 * (app.shakeUntil - now) / 260;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  if (app.screen === 'title') drawTitle(app, ctx, now);
  else if (app.screen === 'select') drawSelect(app, ctx);
  else drawPlay(app, ctx, now);
  if (app.overlay === 'help') drawHelp(app, ctx);
  else if (app.overlay === 'pause') drawPause(app, ctx);
  else if (app.overlay === 'map') drawBigMap(app, ctx);
  else if (app.overlay === 'results') drawResults(app, ctx);
  ctx.restore();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
