// One small miner with a reversible idea of down. The body is an axis-aligned box;
// horizontal movement is resolved first, then vertical movement with the landing face
// chosen by gravity. That is enough for walking, jumping, ceiling landings and seams.
import { LAVA, PLAYER } from './config.js';

const EPS = 0.0001;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export function createPlayer(world) {
  const body = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    gravityDir: 1,
    onGround: false,
    facing: 1,
    walk: 0,
  };

  function blocked(x, y) {
    const x0 = Math.floor(x + EPS);
    const x1 = Math.floor(x + PLAYER.width - EPS);
    const y0 = Math.floor(y + EPS);
    const y1 = Math.floor(y + PLAYER.height - EPS);
    for (let cy = y0; cy <= y1; cy += 1) {
      for (let cx = x0; cx <= x1; cx += 1) {
        if (world.solid(cx, cy)) return true;
      }
    }
    return false;
  }

  /** Place the miner's feet on the ground (dir 1) or its head under the island (dir -1). */
  function spawnAt(x, dir = 1) {
    body.gravityDir = dir;
    body.x = clamp(x - PLAYER.width / 2, 0.01, world.width - PLAYER.width - 0.01);
    body.vx = 0;
    body.vy = 0;
    body.onGround = true;
    if (dir > 0) {
      const top = world.groundTopAt(body.x + PLAYER.width / 2);
      body.y = top - PLAYER.height - 0.001;
    } else {
      const base = world.ceilingBaseAt(body.x + PLAYER.width / 2);
      body.y = (base >= 0 ? base + 1 : 1) + 0.001;
    }
    // A respawn can land where a falling block has since arrived. Lift out of it in
    // the direction opposite gravity until the box is free.
    let guard = 0;
    while (blocked(body.x, body.y) && guard < 40) {
      body.y -= body.gravityDir * 0.1;
      guard += 1;
    }
  }

  function flip() {
    body.gravityDir *= -1;
    body.vy = 0;
    body.onGround = false;
  }

  function overlapsLava() {
    const x0 = Math.floor(body.x + EPS);
    const x1 = Math.floor(body.x + PLAYER.width - EPS);
    const y0 = Math.floor(body.y + EPS);
    const y1 = Math.floor(body.y + PLAYER.height - EPS);
    for (let cy = y0; cy <= y1; cy += 1) {
      for (let cx = x0; cx <= x1; cx += 1) {
        if (world.get(cx, cy) === LAVA) return true;
      }
    }
    return false;
  }

  function inTopVoid() {
    return body.gravityDir < 0 && body.y + PLAYER.height < -0.35;
  }

  /** Advance one simulation step. Returns a movement report for the game layer. */
  function update(dt, move, jump) {
    const direction = Math.sign(move);
    if (direction !== 0) body.facing = direction;
    body.vx = move * PLAYER.speed;
    body.walk += Math.abs(body.vx) * dt * (body.onGround ? 2.8 : 1.1);

    if (jump && body.onGround) {
      body.vy = -PLAYER.jump * body.gravityDir;
      body.onGround = false;
    }

    body.vy += PLAYER.gravity * body.gravityDir * dt;
    body.vy = clamp(body.vy, -PLAYER.terminal, PLAYER.terminal);

    const nextX = body.x + body.vx * dt;
    if (!blocked(nextX, body.y)) body.x = nextX;
    else body.vx = 0;

    const nextY = body.y + body.vy * dt;
    const landing = body.vy * body.gravityDir > 0;
    body.onGround = false;

    if (!blocked(body.x, nextY)) {
      body.y = nextY;
    } else {
      if (body.vy > 0) {
        const footRow = Math.floor(nextY + PLAYER.height - EPS);
        body.y = footRow - PLAYER.height - 0.001;
      } else {
        const headRow = Math.floor(nextY + EPS);
        body.y = headRow + 1 + 0.001;
      }
      if (landing) body.onGround = true;
      body.vy = 0;
    }

    // A block placed or dropped into the body should not trap it forever.
    if (blocked(body.x, body.y)) {
      body.y -= body.gravityDir * 0.08;
      body.onGround = true;
    }

    body.x = clamp(body.x, 0.01, world.width - PLAYER.width - 0.01);
    return { lava: overlapsLava(), void: inTopVoid() };
  }

  function reaches(cx, cy) {
    if (!world.inside(cx, cy)) return false;
    const mx = body.x + PLAYER.width / 2;
    const my = body.y + PLAYER.height / 2;
    return Math.hypot(cx + 0.5 - mx, cy + 0.5 - my) <= PLAYER.reach;
  }

  function overlaps(cx, cy) {
    return cx + 1 > body.x && cx < body.x + PLAYER.width && cy + 1 > body.y && cy < body.y + PLAYER.height;
  }

  return { body, spawnAt, update, flip, reaches, overlaps, blocked, overlapsLava, inTopVoid };
}
