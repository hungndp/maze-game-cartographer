// Content tables: 7 themed worlds, 28 named mazes, 16 achievements, the mechanic legend.
// Level flags name the mechanics a maze is built with; maze.js places them, engine.js runs them.

export const WORLDS = [
  { id: 'verdant', name: 'Verdant Hedge', tag: 'Learn the ink. Trust the map.',
    sky: '#1d3320', floor: '#2e4a2c', floorAlt: '#33522f', wall: '#17301a', wallTop: '#4a7a3d',
    ink: '#e8f3d8', accent: '#ffd75e', exit: '#7dff9a', dark: false },
  { id: 'ember', name: 'Ember Foundry', tag: 'Keys, gates and things that hunt.',
    sky: '#2b140d', floor: '#4a2a1c', floorAlt: '#52301f', wall: '#2a140c', wallTop: '#8a4a28',
    ink: '#ffe9d2', accent: '#ffb347', exit: '#8dff6e', dark: false },
  { id: 'frost', name: 'Frostbound Halls', tag: 'Ice decides where you stop.',
    sky: '#12222e', floor: '#274b5e', floorAlt: '#2c5268', wall: '#10242f', wallTop: '#7fb6c9',
    ink: '#e2f4ff', accent: '#9be7ff', exit: '#ffe066', dark: false },
  { id: 'abyss', name: 'The Lantern Abyss', tag: 'Your light is a budget. Spend it well.',
    sky: '#07070f', floor: '#1c1c30', floorAlt: '#212138', wall: '#0a0a18', wallTop: '#3d3d66',
    ink: '#e6e2ff', accent: '#ffc46b', exit: '#6bffb8', dark: true },
  { id: 'clockwork', name: 'Clockwork Vaults', tag: 'Switches, one-ways and redrawing walls.',
    sky: '#241a10', floor: '#453521', floorAlt: '#4d3c25', wall: '#1d1409', wallTop: '#a07c3f',
    ink: '#f7ead0', accent: '#ffd166', exit: '#7dff9a', dark: false },
  { id: 'starfall', name: 'Starfall Reaches', tag: 'Everything you learned, at once, in the dark.',
    sky: '#0d0a24', floor: '#26204d', floorAlt: '#2c2560', wall: '#100c2a', wallTop: '#6a5acd',
    ink: '#efeaff', accent: '#ff9de2', exit: '#ffe066', dark: true },
  { id: 'gale', name: 'The Gale Spires', tag: 'Dawn again — and the wind has opinions.',
    sky: '#0e2a33', floor: '#2b5a63', floorAlt: '#326670', wall: '#0a1f26', wallTop: '#7fd1c0',
    ink: '#e6fff8', accent: '#ffe29a', exit: '#ff7a59', dark: false },
];

// mech flags: key, portal, switch, ice, oneway, dark(lantern), trap, breakable, torch, shrine,
// gust (vent shoves you one cell in its arrow direction, whatever way you arrived)
// chasers: patroller (waypoint loop) · hunter (BFS chase in range) · ambusher (cuts to the exit road)
const L = (name, w, h, mech, chasers, braid) => ({ name, w, h, mech, chasers, braid });

export const LEVELS = [
  // Verdant Hedge — the gentle teacher
  L('First Ink',            11, 9,  [],                              [],            0.10),
  L('Coin Garden',          13, 9,  ['trap'],                        [],            0.12),
  L('The Brass Key',        13, 11, ['key'],                         [],            0.10),
  L('Hedge Patrol',         15, 11, ['key', 'shrine'],               ['patroller'], 0.12),
  // Ember Foundry — doors, gates, hunters
  L('Slag Doors',           15, 11, ['key', 'trap'],                 ['patroller'], 0.10),
  L('Twin Portals',         15, 11, ['portal', 'key'],               [],            0.14),
  L('The Gate Switch',      17, 11, ['switch', 'trap'],              ['hunter'],    0.10),
  L('Foundry Heart',        17, 13, ['key', 'switch', 'breakable'],  ['hunter', 'patroller'], 0.12),
  // Frostbound Halls — ice and one-ways
  L('First Slide',          15, 11, ['ice'],                         [],            0.16),
  L('One-Way Winter',       17, 11, ['ice', 'oneway'],               ['patroller'], 0.14),
  L('Cracked Ice',          17, 13, ['ice', 'breakable', 'key'],     ['hunter'],    0.12),
  L('The Long Glide',       19, 13, ['ice', 'oneway', 'portal'],     ['ambusher'],  0.14),
  // The Lantern Abyss — darkness, oil, torches
  L('Carry the Light',      15, 11, ['dark', 'torch'],               [],            0.12),
  L('Oil and Embers',       17, 11, ['dark', 'torch', 'key'],        ['patroller'], 0.10),
  L('What Hunts in Dark',   17, 13, ['dark', 'torch', 'portal'],     ['hunter'],    0.12),
  L('The Drowned Stair',    19, 13, ['dark', 'torch', 'switch', 'trap'], ['hunter', 'ambusher'], 0.10),
  // Clockwork Vaults — the maze fights back
  L('Tick, Tock, Turn',     17, 13, ['switch', 'oneway'],            ['patroller', 'patroller'], 0.12),
  L('Break the Vault',      19, 13, ['breakable', 'key', 'trap'],    ['ambusher'],  0.10),
  L('Portalworks',          19, 13, ['portal', 'switch', 'oneway'],  ['hunter', 'patroller'], 0.14),
  L('The Redrawing Room',   21, 13, ['key', 'switch', 'breakable', 'shrine'], ['hunter', 'ambusher'], 0.12),
  // Starfall Reaches — everything, in the dark
  L('Starlight Ledger',     19, 13, ['dark', 'torch', 'ice'],        ['hunter'],    0.12),
  L('Night of One-Ways',    21, 13, ['dark', 'torch', 'oneway', 'portal'], ['ambusher', 'patroller'], 0.12),
  L('The Cartographer\'s Test', 21, 15, ['dark', 'torch', 'key', 'switch', 'breakable'], ['hunter', 'ambusher'], 0.10),
  L('Where Maps End',       23, 15, ['dark', 'torch', 'key', 'portal', 'ice', 'trap', 'shrine'], ['hunter', 'ambusher', 'patroller'], 0.12),
  // The Gale Spires — gust vents shove you off your chosen road
  L('First Gust',           19, 13, ['gust', 'oneway'],              ['patroller'], 0.14),
  L('Crosswind Vault',      21, 13, ['gust', 'key', 'switch'],        ['hunter', 'patroller'], 0.12),
  L('Vents and Voids',      21, 15, ['gust', 'portal', 'trap', 'breakable'], ['ambusher', 'hunter'], 0.12),
  L('Where the Wind Maps',  23, 15, ['gust', 'key', 'switch', 'portal', 'shrine', 'trap'], ['hunter', 'ambusher', 'patroller'], 0.12),
];

export const worldOfLevel = (i) => WORLDS[Math.floor(i / 4)];
export const levelSeed = (i) => `${worldOfLevel(i).id}-${(i % 4) + 1}-inkshift`;

export const ACHIEVEMENTS = [
  { id: 'first-exit',   name: 'First Ink',        how: 'Finish any maze' },
  { id: 'three-stars',  name: 'Perfect Page',     how: 'Earn 3 stars on a maze' },
  { id: 'untouched',    name: 'Clean Boots',      how: 'Finish with no trap sprung' },
  { id: 'keymaster',    name: 'Keymaster',        how: 'Open 10 locked doors' },
  { id: 'portal-hopper',name: 'Portal Hopper',    how: 'Step through 10 portals' },
  { id: 'ink-survivor', name: 'Still Standing',   how: 'Survive 5 Inkshifts in one run' },
  { id: 'coin-purse',   name: 'Coin Purse',       how: 'Collect 100 coins' },
  { id: 'trial-win',    name: 'Against the Clock',how: 'Beat a Timed Trial' },
  { id: 'deep-endless', name: 'Deep Cartographer',how: 'Reach endless floor 5' },
  { id: 'daily',        name: 'Daily Ink',        how: 'Finish the daily seed' },
  { id: 'full-map',     name: 'No Blank Corners', how: 'Ink 90% of a maze map' },
  { id: 'close-call',   name: 'Close Call',       how: 'Finish with a chaser beside you' },
  { id: 'gale-rider',   name: 'Gale Rider',       how: 'Ride 10 gust vents' },
  { id: 'ghost',        name: 'Ghost Cartographer', how: 'Finish a chased maze never caught' },
  { id: 'seven-worlds', name: 'Seven Worlds Inked', how: 'Finish a maze in every world' },
  { id: 'full-atlas',   name: 'Full Atlas',       how: 'Earn 42 stars across the atlas' },
];

export const LEGEND = [
  ['EXIT', 'the way out — reach it'],
  ['★', 'star: 3 hidden per maze'],
  ['●', 'coin: score, off the road'],
  ['⚿ / door', 'key opens its colour door'],
  ['◎', 'portal pair: step in, step out'],
  ['⬢ / gate', 'switch toggles the gates'],
  ['❄', 'ice: you slide until you stop'],
  ['➜', 'one-way: leave only by the arrow'],
  ['✸', 'trap: +5s and a knock back'],
  ['▦', 'cracked wall: bump twice to break'],
  ['♨', 'torch: refills lantern oil'],
  ['✦', 'shrine: your new respawn point'],
  ['≋➜', 'gust vent: shoves you one cell by its arrow'],
];

export const MODES = [
  { id: 'campaign', name: 'Campaign', blurb: '28 named mazes, 7 worlds, stars saved' },
  { id: 'trial',    name: 'Timed Trial', blurb: 'Same mazes, a countdown on your neck' },
  { id: 'endless',  name: 'Endless / Daily', blurb: 'Seeded floors that grow meaner' },
];
