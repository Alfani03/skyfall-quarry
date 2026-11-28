// Deterministic screenshot staging for ?shot=start|play|flip|end&seed=N. These are real
// game states: blocks are dug through the same world API, the draw call is the same one
// the loop uses, and window.__shotReady is set only after two complete frames.
import { AIR, PLAYER, SPAWN_X, TILE, VIEW, WORLD } from './config.js';
import { MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function removeGem(world, gem) {
  if (!gem) return;
  world.set(gem.x, gem.y, AIR);
}

function aimAt(game, x, y) {
  return game.screenOf(x + 0.5, y + 0.5);
}

function stageStart(game) {
  game.run.mode = MODE_TITLE;
  game.run.time = 0;
  game.player.spawnAt(SPAWN_X, 1);
  const center = (game.player.body.x + PLAYER.width / 2) * TILE;
  game.camera.x = clamp(center - VIEW.width * 0.7, 0, game.world.width * TILE - VIEW.width);
  game.camera.y = 0;
  game.camera.shake = 0;
  return { best: 137, mouse: null };
}

function stagePlay(game) {
  const run = game.run;
  const world = game.world;
  run.mode = MODE_PLAY;
  run.time = 84.6;
  run.hearts = 3;
  run.slot = 2;
  run.flips = 0;

  const gems = world.state.earthGems.slice().sort((a, b) => Math.abs(a.x - SPAWN_X) - Math.abs(b.x - SPAWN_X));
  const target = gems[0] ?? world.state.earthGems[0];
  const other = world.state.earthGems.find((gem) => gem !== target);

  // Cut a short tunnel whose floor is one row below the gem. The player stands at
  // arm's length, and the target stays in the wall for the screenshot.
  if (target) {
    for (let x = target.x - 5; x <= target.x - 1; x += 1) {
      for (let y = target.y - 2; y <= target.y; y += 1) world.set(x, y, AIR);
    }
    world.set(target.x - 1, target.y, AIR);
    const x = target.x - 3.4;
    game.player.body.x = x - PLAYER.width / 2;
    game.player.body.y = target.y + 1 - PLAYER.height;
    game.player.body.vx = 0;
    game.player.body.vy = 0;
    game.player.body.gravityDir = 1;
    game.player.body.onGround = true;
    game.player.body.facing = 1;
    game.camera.x = clamp((target.x + 0.5) * TILE - VIEW.width / 2 + 42, 0, world.width * TILE - VIEW.width);
    game.camera.y = clamp((target.y + 0.5) * TILE - VIEW.height / 2, 0, world.height * TILE - VIEW.height);
  }

  removeGem(world, other);
  run.earth = 1;
  run.sky = 0;
  run.dug = 26;
  run.placed = 9;
  run.message = 'Earth gem spotted — cut it out of the stone';
  run.messageTime = 9;
  game.camera.shake = 0;
  return { best: 137, mouse: target ? aimAt(game, target.x, target.y) : null };
}

function stageFlip(game) {
  const run = game.run;
  const world = game.world;
  run.mode = MODE_PLAY;
  run.time = 112.3;
  run.hearts = 2;
  run.earth = 1;
  run.sky = 1;
  run.flips = 3;
  run.dug = 34;
  run.placed = 11;
  run.slot = 3;
  run.flipCooldown = 0.7;
  run.flash = 0.2;
  run.flashKind = 'flip';

  const sky = world.state.skyGems.slice().sort((a, b) => Math.abs(a.x - SPAWN_X) - Math.abs(b.x - SPAWN_X));
  const target = sky[0] ?? world.state.skyGems[0];
  const otherSky = world.state.skyGems.find((gem) => gem !== target);
  removeGem(world, otherSky);
  const earth = world.state.earthGems.find((gem) => gem.x !== 36) ?? world.state.earthGems[0];
  removeGem(world, earth);

  if (target) {
    // Plant the miner on a flat pair of underside columns, a few tiles left of the gem.
    let x = target.x - 3.1;
    let base = world.ceilingBaseAt(x);
    for (let attempt = 0; attempt < 9; attempt += 1) {
      const left = Math.floor(x - PLAYER.width / 2);
      const right = Math.floor(x + PLAYER.width / 2);
      const b1 = world.ceilingBaseAt(left);
      const b2 = world.ceilingBaseAt(right);
      if (b1 === b2 && b1 >= 0) {
        base = b1;
        break;
      }
      x -= 1;
      base = world.ceilingBaseAt(x);
    }
    game.player.body.gravityDir = -1;
    game.player.body.x = x - PLAYER.width / 2;
    game.player.body.y = base + 1 + 0.001;
    game.player.body.vx = 0;
    game.player.body.vy = 0;
    game.player.body.onGround = true;
    game.player.body.facing = 1;
    run.checkpointId = 'sky';
    run.checkpoint = { id: 'sky', x: SPAWN_X + 8, dir: -1 };
    game.camera.x = clamp((target.x + 0.5) * TILE - VIEW.width / 2 + 34, 0, world.width * TILE - VIEW.width);
    game.camera.y = 0;
  }
  run.message = 'GRAVITY REVERSED — the sky is the floor now';
  run.messageTime = 9;
  game.camera.shake = 0;
  return { best: 137, mouse: target ? aimAt(game, target.x, target.y) : null };
}

function stageEnd(game) {
  const run = game.run;
  const world = game.world;
  for (const gem of world.state.gems) removeGem(world, gem);
  run.mode = MODE_WON;
  run.time = 158;
  run.hearts = 2;
  run.earth = 3;
  run.sky = 3;
  run.dug = 47;
  run.placed = 12;
  run.flips = 5;
  run.slot = 0;
  run.message = '';
  run.checkpointId = 'ground';
  run.checkpoint = { id: 'ground', x: SPAWN_X, dir: 1 };
  game.player.spawnAt(SPAWN_X, 1);
  game.camera.x = clamp((SPAWN_X + 0.5) * TILE - VIEW.width / 2, 0, world.width * TILE - VIEW.width);
  game.camera.y = 0;
  game.camera.shake = 0;
  return { best: 137, mouse: null };
}

export function stageShot(name, game) {
  game.reset();
  if (name === 'play') return stagePlay(game);
  if (name === 'flip') return stageFlip(game);
  if (name === 'end') return stageEnd(game);
  return stageStart(game);
}
