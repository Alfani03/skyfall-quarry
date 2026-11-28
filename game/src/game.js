// The run: six split gems, three hearts, a two-second flip cooldown, shrine
// checkpoints and a clock. The world owns the blocks; this layer owns the rules and
// the camera, and hands the renderer a complete snapshot each frame.
import {
  AIR, BLOCKS, DIRT, EARTH_GEM, FLIP_COOLDOWN, FLIP_FLASH, GRASS, GEM_TARGETS,
  HOTBAR, HURT_GRACE, LAVA, PLAYER, SKY_GEM, SKYGRASS, SPAWN_X, START_STOCK,
  TILE, TOTAL_GEMS, VIEW,
} from './config.js';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export function createGame(seed, sfx = null) {
  const world = createWorld(seed);
  const player = createPlayer(world);
  const camera = { x: 0, y: 0, shake: 0 };
  const particles = [];

  const run = {
    mode: MODE_TITLE,
    time: 0,
    hearts: 3,
    earth: 0,
    sky: 0,
    dug: 0,
    placed: 0,
    flips: 0,
    slot: 0,
    stock: { ...START_STOCK },
    checkpointId: 'ground',
    checkpoint: { id: 'ground', x: SPAWN_X, dir: 1 },
    invuln: 0,
    flipCooldown: 0,
    digClock: 0,
    placeClock: 0,
    flash: 0,
    flashKind: 'flip',
    message: '',
    messageTime: 0,
    lostReason: '',
    touchHint: true,
  };

  function say(text, seconds = 2) {
    run.message = text;
    run.messageTime = seconds;
  }

  function reset() {
    world.generate();
    player.spawnAt(SPAWN_X, 1);
    particles.length = 0;
    Object.assign(run, {
      time: 0,
      hearts: 3,
      earth: 0,
      sky: 0,
      dug: 0,
      placed: 0,
      flips: 0,
      slot: 0,
      stock: { ...START_STOCK },
      checkpointId: 'ground',
      checkpoint: { id: 'ground', x: SPAWN_X, dir: 1 },
      invuln: 0,
      flipCooldown: 0,
      digClock: 0,
      placeClock: 0,
      flash: 0,
      flashKind: 'flip',
      message: '',
      messageTime: 0,
      lostReason: '',
    });
    camera.shake = 0;
    snapCamera();
  }

  function start() {
    reset();
    run.mode = MODE_PLAY;
    say('Mine down. Flip up. Bring home all six gems.', 3.2);
  }

  function restart() {
    reset();
    run.mode = MODE_PLAY;
    say('New run, same quarry. Shrines keep your return point.', 2.4);
  }

  function togglePause() {
    if (run.mode === MODE_PLAY) run.mode = MODE_PAUSED;
    else if (run.mode === MODE_PAUSED) run.mode = MODE_PLAY;
  }

  function targetCamera() {
    const body = player.body;
    return {
      x: clamp((body.x + PLAYER.width / 2) * TILE - VIEW.width / 2, 0, world.width * TILE - VIEW.width),
      y: clamp((body.y + PLAYER.height / 2) * TILE - VIEW.height / 2, 0, world.height * TILE - VIEW.height),
    };
  }

  function snapCamera() {
    const target = targetCamera();
    camera.x = target.x;
    camera.y = target.y;
  }

  function followCamera(dt) {
    const target = targetCamera();
    const ease = 1 - Math.pow(0.0009, dt);
    camera.x += (target.x - camera.x) * ease;
    camera.y += (target.y - camera.y) * ease;
    camera.shake = Math.max(0, camera.shake - dt * 26);
  }

  function cellAt(px, py) {
    return { x: Math.floor((px + camera.x) / TILE), y: Math.floor((py + camera.y) / TILE) };
  }

  function screenOf(x, y) {
    return { x: x * TILE - camera.x, y: y * TILE - camera.y };
  }

  function burst(x, y, color, count = 9, power = 4.6) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = power * (0.35 + Math.random() * 0.65);
      particles.push({
        x: x + 0.2 + Math.random() * 0.6,
        y: y + 0.2 + Math.random() * 0.6,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1,
        age: 0,
        life: 0.32 + Math.random() * 0.45,
        size: 2 + Math.random() * 3.5,
        color,
      });
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += 15 * player.body.gravityDir * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  function collectGem(kind, x, y) {
    if (kind === 'earth') run.earth += 1;
    else run.sky += 1;
    const label = kind === 'earth' ? 'Earth' : 'Sky';
    const count = kind === 'earth' ? run.earth : run.sky;
    const target = kind === 'earth' ? GEM_TARGETS.earth : GEM_TARGETS.sky;
    const remaining = TOTAL_GEMS - run.earth - run.sky;
    say(remaining === 0 ? 'All six gems. The quarry is yours.' : `${label} gem ${count}/${target} — ${remaining} to go`, 2.6);
    burst(x, y, kind === 'earth' ? BLOCKS[EARTH_GEM].color : BLOCKS[SKY_GEM].color, 18, 7);
    if (sfx) sfx.gem();
    if (run.earth + run.sky === TOTAL_GEMS) win();
  }

  function win() {
    run.mode = MODE_WON;
    camera.shake = 5;
    run.message = '';
    if (sfx) sfx.win();
    for (let i = 0; i < 4; i += 1) {
      burst(SPAWN_X + i, player.body.y, i % 2 ? '#c58bff' : '#4be2d5', 20, 9);
    }
  }

  function digAt(cx, cy) {
    if (run.mode !== MODE_PLAY) return false;
    if (!player.reaches(cx, cy)) return false;
    const before = world.get(cx, cy);
    if (before === AIR || before === LAVA) return false;
    const id = world.dig(cx, cy);
    if (id === AIR) return false;
    run.dug += 1;
    if (id === EARTH_GEM || id === SKY_GEM) {
      collectGem(id === EARTH_GEM ? 'earth' : 'sky', cx, cy);
      return true;
    }
    const carried = id === GRASS ? DIRT : id;
    if (carried in run.stock) run.stock[carried] += 1;
    const color = BLOCKS[id]?.color ?? '#ffffff';
    burst(cx, cy, color, 7, 4);
    if (sfx) sfx.mine();
    return true;
  }

  function placeAt(cx, cy) {
    if (run.mode !== MODE_PLAY) return false;
    const id = HOTBAR[run.slot];
    if ((run.stock[id] ?? 0) <= 0) return false;
    if (!player.reaches(cx, cy) || player.overlaps(cx, cy)) return false;
    if (!world.place(cx, cy, id)) return false;
    run.stock[id] -= 1;
    run.placed += 1;
    burst(cx, cy, BLOCKS[id].color, 5, 2.8);
    if (sfx) sfx.place();
    return true;
  }

  function tapAt(cx, cy) {
    if (world.get(cx, cy) === AIR) return placeAt(cx, cy);
    return digAt(cx, cy);
  }

  function hurt(reason) {
    if (run.invuln > 0 || run.mode !== MODE_PLAY) return;
    run.hearts = Math.max(0, run.hearts - 1);
    run.invuln = HURT_GRACE;
    run.flash = 0.42;
    run.flashKind = 'hurt';
    camera.shake = 10;
    if (sfx) sfx.hurt();
    if (run.hearts <= 0) {
      run.mode = MODE_LOST;
      run.lostReason = reason;
      return;
    }
    say(`${reason} · one heart left — back to the shrine`, 2.4);
    player.spawnAt(run.checkpoint.x, run.checkpoint.dir);
    run.flipCooldown = Math.max(run.flipCooldown, 0.7);
    snapCamera();
  }

  function touchShrine() {
    const body = player.body;
    const cx = body.x + PLAYER.width / 2;
    const cy = body.y + PLAYER.height / 2;
    for (const crystal of world.state.crystals) {
      if (crystal.dir !== body.gravityDir) continue;
      if (Math.abs(crystal.x - cx) > 0.9 || Math.abs(crystal.y - cy) > 1.25) continue;
      if (run.checkpointId === crystal.id) return;
      run.checkpointId = crystal.id;
      run.checkpoint = { id: crystal.id, x: Math.floor(crystal.x), dir: crystal.dir };
      say(crystal.id === 'sky' ? 'Sky shrine lit — your return point is up here now' : 'Ground shrine lit — your return point is down here now', 2.4);
      if (sfx) sfx.shrine();
      burst(crystal.x - 0.5, crystal.y - 0.5, '#e9c6ff', 12, 4);
    }
  }

  function flip() {
    if (run.mode !== MODE_PLAY || run.flipCooldown > 0) return false;
    player.flip();
    run.flips += 1;
    run.flipCooldown = FLIP_COOLDOWN;
    run.flash = FLIP_FLASH;
    run.flashKind = 'flip';
    camera.shake = 6;
    if (sfx) sfx.flip(player.body.gravityDir);
    say(player.body.gravityDir < 0 ? 'GRAVITY REVERSED — rise to the island' : 'GRAVITY RESTORED — the ground pulls again', 2);
    return true;
  }

  function step(dt, controls = {}) {
    if (run.mode !== MODE_PLAY) {
      updateParticles(dt);
      return;
    }
    run.time += dt;
    run.invuln = Math.max(0, run.invuln - dt);
    run.flipCooldown = Math.max(0, run.flipCooldown - dt);
    run.digClock = Math.max(0, run.digClock - dt);
    run.placeClock = Math.max(0, run.placeClock - dt);
    run.flash = Math.max(0, run.flash - dt);
    run.messageTime = Math.max(0, run.messageTime - dt);

    if (controls.slot >= 0 && controls.slot < HOTBAR.length) run.slot = controls.slot;
    if (controls.flip) flip();

    // The world simulates first so newly fallen sand is solid under the miner.
    world.settle(dt, player.body.gravityDir);
    const report = player.update(dt, controls.move ?? 0, Boolean(controls.jump));
    if (run.mode !== MODE_PLAY) return;

    touchShrine();
    if (report.void) hurt('Fell off the sky');
    else if (report.lava) hurt('Lava caught you');
    if (run.mode !== MODE_PLAY) return;

    const mouse = controls.mouse ?? { x: VIEW.width / 2, y: VIEW.height / 2 };
    const aimed = cellAt(mouse.x, mouse.y);
    if (controls.tap === 'toggle') {
      tapAt(aimed.x, aimed.y);
    } else if (controls.tap === 'dig') {
      run.digClock = digAt(aimed.x, aimed.y) ? 0.16 : 0.09;
    } else if (controls.tap === 'place') {
      run.placeClock = placeAt(aimed.x, aimed.y) ? 0.17 : 0.1;
    }
    if (controls.dig && run.digClock <= 0) {
      run.digClock = digAt(aimed.x, aimed.y) ? 0.16 : 0.09;
    }
    if (controls.place && run.placeClock <= 0) {
      run.placeClock = placeAt(aimed.x, aimed.y) ? 0.17 : 0.1;
    }

    updateParticles(dt);
    followCamera(dt);
  }

  reset();
  return {
    seed,
    world,
    player,
    run,
    camera,
    particles,
    reset,
    start,
    restart,
    togglePause,
    snapCamera,
    followCamera,
    cellAt,
    screenOf,
    digAt,
    placeAt,
    tapAt,
    step,
    flip,
    hurt,
    say,
  };
}
