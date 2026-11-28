// Skyfall Quarry tuning. Tiles are the unit of distance and seconds the unit of time.
// The world uses the bounty's 72 x 44 board with its ground around row 14; the extra
// room above that board is the hanging island reached only by reversing gravity.

export const STEP = 1 / 60;
export const VIEW = { width: 1280, height: 720 };
export const TILE = 32;
export const WORLD = { width: 72, height: 44, surface: 14 };

export const AIR = 0;
export const GRASS = 1;
export const DIRT = 2;
export const STONE = 3;
export const SAND = 4;
export const SKYGRASS = 5;
export const SKYSTONE = 6;
export const EARTH_GEM = 7;
export const SKY_GEM = 8;
export const LAVA = 9;
export const BEDROCK = 10;

/** Indexed by block id. `loose` blocks obey whichever way gravity points. */
export const BLOCKS = [
  { name: 'Air', color: null, solid: false, loose: false },
  { name: 'Grass', color: '#6aab4b', solid: true, loose: false },
  { name: 'Dirt', color: '#8b5c3b', solid: true, loose: false },
  { name: 'Stone', color: '#68727e', solid: true, loose: false },
  { name: 'Sand', color: '#dcc578', solid: true, loose: true },
  { name: 'Skygrass', color: '#5dd0ad', solid: true, loose: false },
  { name: 'Skystone', color: '#5b5879', solid: true, loose: false },
  { name: 'Earth gem', color: '#43e0d1', solid: true, loose: false },
  { name: 'Sky gem', color: '#c58bff', solid: true, loose: false },
  { name: 'Lava', color: '#ef5c32', solid: false, loose: false },
  { name: 'Bedrock', color: '#242735', solid: true, loose: false },
];

/** Keys 1 to 4 choose these placeable blocks, in this order. */
export const HOTBAR = [DIRT, SAND, STONE, SKYGRASS];

export const START_STOCK = {
  [DIRT]: 16,
  [SAND]: 8,
  [STONE]: 6,
  [SKYGRASS]: 2,
};

export const GEM_TARGETS = { earth: 3, sky: 3 };
export const TOTAL_GEMS = GEM_TARGETS.earth + GEM_TARGETS.sky;

export const PLAYER = {
  width: 0.74,
  height: 1.7,
  speed: 5.9,
  jump: 10.6,
  gravity: 28,
  terminal: 23,
  reach: 5.2,
};

export const FLIP_COOLDOWN = 2;
export const FLIP_FLASH = 0.34;
export const HURT_GRACE = 1.7;
export const FALL_INTERVAL = 0.11;
export const MAX_FRAME = 0.25;

export const SPAWN_X = 36;
export const SAVE_KEY = 'skyfall-quarry-best';
export const MUTE_KEY = 'skyfall-quarry-muted';

export const SKY_ISLAND = { left: 8, right: 63, top: 2, base: 6 };
export const EARTH_GEM_X = [14, 36, 58];
export const SKY_GEM_X = [18, 36, 54];
export const CRYSTAL_X = [SPAWN_X, 44];

export const COLORS = {
  ink: '#080b17',
  paper: '#f5f0dd',
  cyan: '#4be2d5',
  violet: '#c08bff',
  amber: '#ffc45c',
  rose: '#ff6b79',
  sky: '#78c9ea',
};
