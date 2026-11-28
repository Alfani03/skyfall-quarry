// The quarry is one block grid with two usable surfaces: the rolling ground and the
// underside of a hanging island. Generation is intentionally legible instead of noise
// soup: three earth gems are set in the deep stone, three sky gems sit in the island's
// skygrass, and four lava pools wait at the bottom.
import {
  AIR, BEDROCK, BLOCKS, CRYSTAL_X, DIRT, EARTH_GEM, EARTH_GEM_X, FALL_INTERVAL,
  GRASS, LAVA, SAND, SKY_GEM, SKY_GEM_X, SKY_ISLAND, SKYGRASS, SKYSTONE, SPAWN_X,
  STONE, WORLD,
} from './config.js';
import { createRandom } from './random.js';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export function createWorld(seed) {
  const width = WORLD.width;
  const height = WORLD.height;
  const cells = new Uint8Array(width * height);
  const state = {
    cells,
    surface: new Int16Array(width),
    ceilingBase: new Int16Array(width),
    earthGems: [],
    skyGems: [],
    gems: [],
    crystals: [],
    fallClock: 0,
  };

  const index = (x, y) => y * width + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < width && y < height;

  /** Outside the sides and floor is bedrock; above the board is open sky. */
  function get(x, y) {
    if (y < 0) return AIR;
    if (x < 0 || x >= width || y >= height) return BEDROCK;
    return cells[index(x, y)];
  }

  function set(x, y, id) {
    if (inside(x, y)) cells[index(x, y)] = id;
  }

  function solid(x, y) {
    if (y < 0) return false;
    if (x < 0 || x >= width || y >= height) return true;
    return BLOCKS[cells[index(x, y)]].solid;
  }

  function groundTopAt(x) {
    const column = clamp(Math.floor(x), 0, width - 1);
    // Start below the hanging island: the island is a ceiling, never the ground.
    const from = Math.max(0, state.surface[column] - 3);
    for (let y = from; y < height; y += 1) {
      if (solid(column, y)) return y;
    }
    return height - 1;
  }

  function ceilingBaseAt(x) {
    const column = clamp(Math.floor(x), 0, width - 1);
    return state.ceilingBase[column];
  }

  function carveGemBed(x, y) {
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (get(x + dx, y + dy) !== BEDROCK) set(x + dx, y + dy, STONE);
      }
    }
  }

  function generate() {
    const random = createRandom(seed);
    cells.fill(AIR);
    state.earthGems.length = 0;
    state.skyGems.length = 0;
    state.gems.length = 0;
    state.crystals.length = 0;
    state.ceilingBase.fill(-1);
    state.fallClock = 0;

    // Rolling ground: grass crust, four rows of dirt, stone all the way down.
    let level = WORLD.surface;
    for (let x = 0; x < width; x += 1) {
      if (random() < 0.24) level += random() < 0.5 ? -1 : 1;
      level = clamp(level, WORLD.surface - 2, WORLD.surface + 2);
      state.surface[x] = level;
      for (let y = level; y < height; y += 1) {
        const depth = y - level;
        let id = STONE;
        if (depth === 0) id = GRASS;
        else if (depth < 4) id = DIRT;
        else if (depth < 6 && random() < 0.18) id = SAND;
        set(x, y, id);
      }
      set(x, height - 1, BEDROCK);
      if (random() < 0.35) set(x, height - 2, BEDROCK);
    }

    // A couple of low, wide pockets add open space without exposing a gem directly.
    for (let pocket = 0; pocket < 2; pocket += 1) {
      const cx = 11 + Math.floor(random() * (width - 22));
      const cy = state.surface[cx] + 9 + Math.floor(random() * 7);
      const rx = 1 + Math.floor(random() * 2);
      const ry = 1;
      for (let dy = -ry; dy <= ry; dy += 1) {
        for (let dx = -rx; dx <= rx; dx += 1) {
          if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1 && get(cx + dx, cy + dy) !== BEDROCK) set(cx + dx, cy + dy, AIR);
        }
      }
    }

    // Sand pockets stay held by stone until the player opens a face.
    for (let pocket = 0; pocket < 8; pocket += 1) {
      const cx = 5 + Math.floor(random() * (width - 10));
      const cy = state.surface[cx] + 3 + Math.floor(random() * 8);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          if (get(cx + dx, cy + dy) === STONE) set(cx + dx, cy + dy, SAND);
        }
      }
    }

    // Four lava basins, each with a stone lip and a dark bottom.
    const lavaX = [9, 27, 46, 62];
    for (const cx of lavaX) {
      for (let dx = -3; dx <= 3; dx += 1) {
        for (let dy = 0; dy < 2; dy += 1) {
          const x = cx + dx;
          const y = height - 3 - dy;
          if (x > 0 && x < width - 1 && get(x, y) !== BEDROCK) set(x, y, LAVA);
          if (get(x, y - 2) === AIR) set(x, y - 2, STONE);
        }
      }
    }

    // The three earth gems are set deep and each ringed by stone, so every one is
    // found by cutting a shaft or tunnel rather than by walking into a cave.
    for (let i = 0; i < EARTH_GEM_X.length; i += 1) {
      const x = EARTH_GEM_X[i];
      const depth = [9, 13, 10][i];
      const y = clamp(state.surface[x] + depth, WORLD.surface + 6, height - 7);
      carveGemBed(x, y);
      set(x, y, EARTH_GEM);
      const gem = { kind: 'earth', x, y };
      state.earthGems.push(gem);
      state.gems.push(gem);
    }

    // The island is a low, uneven ceiling slab. Skystone forms its body and a row of
    // Skygrass is its floor when gravity is reversed.
    let islandBase = SKY_ISLAND.base;
    for (let x = SKY_ISLAND.left; x <= SKY_ISLAND.right; x += 1) {
      if (random() < 0.2) islandBase += random() < 0.5 ? -1 : 1;
      islandBase = clamp(islandBase, 4, 7);
      state.ceilingBase[x] = islandBase;
      const top = SKY_ISLAND.top + (x < SKY_ISLAND.left + 3 || x > SKY_ISLAND.right - 3 ? 1 : 0);
      for (let y = top; y <= islandBase; y += 1) {
        set(x, y, y === islandBase ? SKYGRASS : SKYSTONE);
      }
    }

    // Three violet gems are embedded right in the island's underside.
    for (const x of SKY_GEM_X) {
      const y = state.ceilingBase[x];
      set(x, y, SKY_GEM);
      const gem = { kind: 'sky', x, y };
      state.skyGems.push(gem);
      state.gems.push(gem);
    }

    // Floating shards break up the empty sky and make the upper route feel built.
    const shards = [
      [12, 10, 3], [24, 11, 2], [48, 9, 3], [64, 11, 2],
    ];
    for (const [cx, cy, span] of shards) {
      for (let dx = 0; dx < span; dx += 1) {
        set(cx + dx, cy, SKYSTONE);
        if (dx === Math.floor(span / 2)) set(cx + dx, cy - 1, SKYSTONE);
      }
    }

    // One shrine on the ground and one on the island underside. Touching a shrine
    // moves the respawn point, which is also where a lost heart returns the miner.
    const groundX = CRYSTAL_X[0];
    const groundY = state.surface[groundX] - 0.85;
    const skyX = CRYSTAL_X[1];
    const skyY = state.ceilingBase[skyX] + 1.7;
    state.crystals.push(
      { id: 'ground', x: groundX + 0.5, y: groundY, dir: 1 },
      { id: 'sky', x: skyX + 0.5, y: skyY, dir: -1 },
    );
  }

  /** Remove a block; returns AIR when the cell cannot be dug. */
  function dig(x, y) {
    if (!inside(x, y)) return AIR;
    const id = get(x, y);
    if (id === AIR || id === BEDROCK || id === LAVA) return AIR;
    set(x, y, AIR);
    return id;
  }

  /** Put a carried block into empty air; false when the cell is taken. */
  function place(x, y, id) {
    if (!inside(x, y) || get(x, y) !== AIR) return false;
    set(x, y, id);
    return true;
  }

  /**
   * Loose blocks fall one tile per interval toward whichever side gravity points.
   * Sand dropped into lava is consumed with a little hiss rather than replacing it.
   */
  function settle(dt, direction) {
    state.fallClock += dt;
    let fell = 0;
    let passes = 0;
    while (state.fallClock >= FALL_INTERVAL && passes < 3) {
      state.fallClock -= FALL_INTERVAL;
      passes += 1;
      if (direction > 0) {
        for (let y = height - 2; y >= 0; y -= 1) {
          for (let x = 0; x < width; x += 1) {
            if (!BLOCKS[get(x, y)].loose) continue;
            const below = get(x, y + 1);
            if (below === AIR) {
              set(x, y + 1, get(x, y));
              set(x, y, AIR);
              fell += 1;
            } else if (below === LAVA) {
              set(x, y, AIR);
              fell += 1;
            }
          }
        }
      } else {
        for (let y = 1; y < height; y += 1) {
          for (let x = 0; x < width; x += 1) {
            if (!BLOCKS[get(x, y)].loose) continue;
            const above = get(x, y - 1);
            if (above === AIR) {
              set(x, y - 1, get(x, y));
              set(x, y, AIR);
              fell += 1;
            } else if (above === LAVA) {
              set(x, y, AIR);
              fell += 1;
            }
          }
        }
      }
    }
    return fell;
  }

  generate();

  return {
    state,
    width,
    height,
    get,
    set,
    solid,
    dig,
    place,
    settle,
    generate,
    groundTopAt,
    ceilingBaseAt,
    inside,
  };
}
