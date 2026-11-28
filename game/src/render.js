// All drawing lives here: layered sky and rock, code-drawn block detail, the hanging
// island, the miner (upside-down when gravity is), the HUD and the full-screen cards.
// There are no image files; every mark is a rectangle, line, curve or gradient.
import {
  AIR, BEDROCK, BLOCKS, COLORS, DIRT, EARTH_GEM, FLIP_COOLDOWN, GEM_TARGETS,
  GRASS, HOTBAR, LAVA, PLAYER, SAND, SKY_GEM, SKYGRASS, SKYSTONE, STONE, TILE,
  TOTAL_GEMS, VIEW, WORLD,
} from './config.js';
import { MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { tileHash } from './random.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const MONO = '"SFMono-Regular", Consolas, "Liberation Mono", monospace';
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const TAU = Math.PI * 2;

export function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
}

function roundRect(g, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + width, y, x + width, y + height, r);
  g.arcTo(x + width, y + height, x, y + height, r);
  g.arcTo(x, y + height, x, y, r);
  g.arcTo(x, y, x + width, y, r);
  g.closePath();
}

function panel(g, x, y, width, height, radius = 14, fill = 'rgba(8, 13, 24, 0.82)', stroke = 'rgba(255, 255, 255, 0.13)') {
  roundRect(g, x, y, width, height, radius);
  g.fillStyle = fill;
  g.fill();
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = 1;
    g.stroke();
  }
}

function diamond(g, cx, cy, radius) {
  g.beginPath();
  g.moveTo(cx, cy - radius);
  g.lineTo(cx + radius, cy);
  g.lineTo(cx, cy + radius);
  g.lineTo(cx - radius, cy);
  g.closePath();
}

function gemIcon(g, cx, cy, radius, color, bright = '#ffffff') {
  g.save();
  g.shadowColor = color;
  g.shadowBlur = radius * 1.4;
  g.fillStyle = color;
  diamond(g, cx, cy, radius);
  g.fill();
  g.shadowBlur = 0;
  g.fillStyle = bright;
  g.beginPath();
  g.moveTo(cx, cy - radius * 0.66);
  g.lineTo(cx + radius * 0.34, cy - radius * 0.1);
  g.lineTo(cx, cy + radius * 0.18);
  g.lineTo(cx - radius * 0.2, cy - radius * 0.15);
  g.closePath();
  g.globalAlpha = 0.82;
  g.fill();
  g.restore();
}

function heart(g, x, y, size, color) {
  g.save();
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x + size / 2, y + size * 0.92);
  g.bezierCurveTo(x - size * 0.12, y + size * 0.55, x + size * 0.02, y + size * 0.04, x + size * 0.28, y + size * 0.08);
  g.bezierCurveTo(x + size * 0.42, y + size * 0.1, x + size * 0.5, y + size * 0.22, x + size * 0.5, y + size * 0.32);
  g.bezierCurveTo(x + size * 0.5, y + size * 0.22, x + size * 0.58, y + size * 0.1, x + size * 0.72, y + size * 0.08);
  g.bezierCurveTo(x + size * 0.98, y + size * 0.04, x + size * 1.12, y + size * 0.55, x + size / 2, y + size * 0.92);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(255, 255, 255, 0.35)';
  g.fillRect(x + size * 0.27, y + size * 0.28, size * 0.16, size * 0.12);
  g.restore();
}

function trackedText(g, text, x, y, spacing = 3) {
  let cursor = x;
  for (const char of text) {
    g.fillText(char, cursor, y);
    cursor += g.measureText(char).width + spacing;
  }
  return cursor;
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const g = canvas.getContext('2d');

  // ---------------------------------------------------------------- backdrop

  /** The area above the rolling local ground, cut column by column so hollows show sky. */
  function skyClip(game) {
    const camera = game.camera;
    const world = game.world;
    const path = new Path2D();
    const first = clamp(Math.floor(camera.x / TILE) - 1, 0, world.width - 1);
    const last = clamp(Math.ceil((camera.x + VIEW.width) / TILE) + 1, 0, world.width - 1);
    path.moveTo(0, 0);
    path.lineTo(VIEW.width, 0);
    for (let x = last; x >= first; x -= 1) {
      const sx = Math.round(x * TILE - camera.x);
      const sy = Math.round(world.state.surface[x] * TILE - camera.y);
      path.lineTo(sx + TILE, sy);
      path.lineTo(sx, sy);
    }
    path.lineTo(0, 0);
    path.closePath();
    return path;
  }

  function drawBackdrop(game) {
    const camera = game.camera;
    const horizonBottom = (WORLD.surface + 2) * TILE - camera.y;

    const rock = g.createLinearGradient(0, 0, 0, VIEW.height);
    rock.addColorStop(0, '#3b3542');
    rock.addColorStop(0.42, '#292732');
    rock.addColorStop(1, '#161720');
    g.fillStyle = rock;
    g.fillRect(0, 0, VIEW.width, VIEW.height);

    // A faint, world-aligned cave lattice keeps air pockets from reading as holes.
    g.save();
    g.strokeStyle = 'rgba(209, 190, 160, 0.1)';
    g.lineWidth = 1;
    const left = Math.floor(camera.x / TILE) * TILE - camera.x;
    for (let x = left; x < VIEW.width; x += TILE) {
      g.beginPath();
      g.moveTo(Math.round(x) + 0.5, 0);
      g.lineTo(Math.round(x) + 0.5, VIEW.height);
      g.stroke();
    }
    const top = Math.floor(camera.y / TILE) * TILE - camera.y;
    for (let y = top; y < VIEW.height; y += TILE) {
      g.beginPath();
      g.moveTo(0, Math.round(y) + 0.5);
      g.lineTo(VIEW.width, Math.round(y) + 0.5);
      g.stroke();
    }
    g.fillStyle = 'rgba(219, 193, 151, 0.09)';
    for (let i = 0; i < 84; i += 1) {
      const x = (tileHash(i, 2, 11) * VIEW.width + 11) % VIEW.width;
      const y = (tileHash(i, 5, 11) * VIEW.height + 7) % VIEW.height;
      g.fillRect(Math.round(x), Math.round(y), 2, 2);
    }
    g.fillStyle = 'rgba(255, 225, 180, 0.035)';
    for (let i = 0; i < 36; i += 1) {
      const x = (tileHash(i, 7, 13) * VIEW.width) % VIEW.width;
      const y = (tileHash(i, 9, 13) * VIEW.height) % VIEW.height;
      g.fillRect(Math.round(x), Math.round(y), 8, 3);
    }
    g.restore();

    const sky = g.createLinearGradient(0, -camera.y, 0, horizonBottom);
    sky.addColorStop(0, '#101d3d');
    sky.addColorStop(0.42, '#2e699b');
    sky.addColorStop(0.78, '#8cc9da');
    sky.addColorStop(1, '#f1c995');
    const clip = skyClip(game);
    g.save();
    g.clip(clip);
    g.fillStyle = sky;
    g.fillRect(0, 0, VIEW.width, VIEW.height);

    const sunX = 1020 - camera.x * 0.07;
    const sunY = 126 - camera.y * 0.2;
    const halo = g.createRadialGradient(sunX, sunY, 8, sunX, sunY, 118);
    halo.addColorStop(0, 'rgba(255, 248, 206, 0.98)');
    halo.addColorStop(0.18, 'rgba(255, 224, 151, 0.9)');
    halo.addColorStop(0.5, 'rgba(255, 199, 118, 0.22)');
    halo.addColorStop(1, 'rgba(255, 190, 110, 0)');
    g.fillStyle = halo;
    g.fillRect(sunX - 120, sunY - 120, 240, 240);
    g.fillStyle = '#fff7d4';
    g.beginPath();
    g.arc(sunX, sunY, 25, 0, TAU);
    g.fill();

    for (let i = 0; i < 5; i += 1) {
      const seed = tileHash(i, 3, 9);
      const cloudX = ((i * 325 - camera.x * 0.13 + seed * 70) % 1620 + 1620) % 1620 - 170;
      const cloudY = 78 + tileHash(i, 8, 2) * 118 - camera.y * 0.16;
      const width = 120 + seed * 150;
      g.globalAlpha = 0.16 + seed * 0.1;
      g.fillStyle = '#f7fbfb';
      g.beginPath();
      g.ellipse(cloudX, cloudY, width * 0.5, 15 + seed * 8, 0, 0, TAU);
      g.ellipse(cloudX + width * 0.16, cloudY - 9, width * 0.3, 13, 0, 0, TAU);
      g.ellipse(cloudX - width * 0.18, cloudY + 2, width * 0.28, 10, 0, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;

    // Faint distant spires make the sky feel like a place, not a flat fill.
    g.fillStyle = 'rgba(42, 86, 109, 0.22)';
    g.beginPath();
    g.moveTo(0, horizonBottom - 14);
    for (let x = 0; x <= VIEW.width; x += 90) {
      const h = 24 + tileHash(x, 12, 4) * 92;
      g.lineTo(x + 24, horizonBottom - 14 - h);
      g.lineTo(x + 44, horizonBottom - 14 - h * 0.58);
      g.lineTo(x + 68, horizonBottom - 14 - h);
      g.lineTo(x + 90, horizonBottom - 14);
    }
    g.lineTo(VIEW.width, horizonBottom);
    g.lineTo(0, horizonBottom);
    g.closePath();
    g.fill();
    g.restore();
  }

  function drawMotes(game) {
    if (game.player.body.gravityDir > 0) return;
    g.save();
    for (let i = 0; i < 40; i += 1) {
      const x = ((tileHash(i, 1, 6) * VIEW.width + game.run.time * (4 + tileHash(i, 2, 6) * 8)) % VIEW.width);
      const y = (tileHash(i, 3, 6) * VIEW.height + Math.sin(game.run.time * 0.9 + i) * 8 + VIEW.height) % VIEW.height;
      const size = i % 7 === 0 ? 3 : 1.5;
      g.globalAlpha = 0.16 + tileHash(i, 4, 6) * 0.3;
      g.fillStyle = '#d8c6ff';
      g.fillRect(Math.round(x), Math.round(y), size, size);
    }
    g.restore();
  }

  // ---------------------------------------------------------------- blocks

  function drawEarthGem(cx, cy, time, seed) {
    g.save();
    g.fillStyle = '#2c393a';
    g.fillRect(cx - 14, cy - 14, 28, 28);
    const pulse = 0.72 + Math.sin(time * 3.4 + seed) * 0.24;
    const halo = g.createRadialGradient(cx, cy, 2, cx, cy, 25);
    halo.addColorStop(0, `rgba(68, 235, 218, ${0.4 * pulse})`);
    halo.addColorStop(1, 'rgba(68, 235, 218, 0)');
    g.fillStyle = halo;
    g.fillRect(cx - 25, cy - 25, 50, 50);
    g.shadowColor = '#43e0d1';
    g.shadowBlur = 15;
    g.fillStyle = '#3bd6c8';
    g.beginPath();
    g.moveTo(cx, cy - 11);
    g.lineTo(cx + 8, cy - 2);
    g.lineTo(cx + 4, cy + 10);
    g.lineTo(cx - 6, cy + 8);
    g.lineTo(cx - 9, cy - 3);
    g.closePath();
    g.fill();
    g.shadowBlur = 0;
    g.fillStyle = '#a8fff5';
    g.beginPath();
    g.moveTo(cx - 2, cy - 8);
    g.lineTo(cx + 4, cy - 2);
    g.lineTo(cx - 1, cy + 3);
    g.lineTo(cx - 5, cy - 2);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.fillRect(cx + 5, cy - 8, 3, 3);
    g.fillRect(cx - 9, cy + 1, 2, 2);
    g.restore();
  }

  function drawSkyGem(cx, cy, time, seed) {
    g.save();
    g.fillStyle = '#37324d';
    g.fillRect(cx - 14, cy - 14, 28, 28);
    const pulse = 0.72 + Math.sin(time * 3.1 + seed + 1) * 0.24;
    const halo = g.createRadialGradient(cx, cy, 2, cx, cy, 27);
    halo.addColorStop(0, `rgba(197, 139, 255, ${0.46 * pulse})`);
    halo.addColorStop(1, 'rgba(197, 139, 255, 0)');
    g.fillStyle = halo;
    g.fillRect(cx - 27, cy - 27, 54, 54);
    g.shadowColor = '#c58bff';
    g.shadowBlur = 18;
    g.fillStyle = '#b77cf7';
    g.beginPath();
    g.moveTo(cx + 1, cy - 12);
    g.lineTo(cx + 10, cy + 1);
    g.lineTo(cx + 1, cy + 11);
    g.lineTo(cx - 9, cy + 1);
    g.closePath();
    g.fill();
    g.shadowBlur = 0;
    g.fillStyle = '#f0d9ff';
    g.beginPath();
    g.moveTo(cx + 1, cy - 8);
    g.lineTo(cx + 5, cy - 1);
    g.lineTo(cx + 1, cy + 4);
    g.lineTo(cx - 4, cy - 1);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.fillRect(cx + 6, cy - 9, 2, 2);
    g.fillRect(cx - 9, cy + 4, 2, 2);
    g.restore();
  }

  function drawBlock(id, x, y, sx, sy, time) {
    const seed = tileHash(x, y, 1);
    const seed2 = tileHash(x, y, 4);
    const cx = sx + TILE / 2;
    const cy = sy + TILE / 2;

    if (id === GRASS) {
      g.fillStyle = '#8b5c3b';
      g.fillRect(sx, sy, TILE, TILE);
      g.fillStyle = '#6aab4b';
      g.fillRect(sx, sy, TILE, 10);
      g.fillStyle = '#8bcc64';
      g.fillRect(sx, sy, TILE, 3);
      g.fillStyle = 'rgba(57, 99, 45, 0.75)';
      for (let i = 0; i < 4; i += 1) g.fillRect(sx + 3 + i * 7, sy + 8 + (i % 2) * 2, 3, 4 + (i % 3) * 2);
      g.fillStyle = 'rgba(89, 58, 36, 0.8)';
      g.fillRect(sx + 4 + seed * 12, sy + 16 + seed2 * 9, 5, 3);
      g.fillRect(sx + 18 - seed2 * 8, sy + 23, 4, 3);
    } else if (id === DIRT) {
      g.fillStyle = '#8b5c3b';
      g.fillRect(sx, sy, TILE, TILE);
      g.fillStyle = 'rgba(113, 73, 46, 0.8)';
      for (let i = 0; i < 5; i += 1) {
        g.fillRect(sx + 2 + ((i * 9 + seed * 11) % 26), sy + 3 + ((i * 13 + seed2 * 15) % 25), 3 + (i % 2) * 2, 3);
      }
      g.fillStyle = 'rgba(173, 119, 79, 0.45)';
      g.fillRect(sx + 5, sy + 7, 4, 2);
      g.fillRect(sx + 21, sy + 17, 3, 2);
    } else if (id === STONE) {
      g.fillStyle = '#68727e';
      g.fillRect(sx, sy, TILE, TILE);
      g.fillStyle = '#75818e';
      g.fillRect(sx + 1, sy + 1, TILE - 2, 3);
      g.fillStyle = 'rgba(47, 54, 64, 0.7)';
      g.fillRect(sx + 4 + seed * 18, sy + 8 + seed2 * 4, 9, 2);
      g.fillRect(sx + 15 - seed * 8, sy + 20, 6, 2);
      g.fillStyle = 'rgba(151, 164, 176, 0.38)';
      g.fillRect(sx + 5, sy + 14, 3, 3);
      g.fillRect(sx + 22, sy + 7, 2, 2);
      g.fillStyle = 'rgba(25, 30, 37, 0.35)';
      g.fillRect(sx + 12, sy + 25, 8, 2);
    } else if (id === SAND) {
      g.fillStyle = '#ddc77b';
      g.fillRect(sx, sy, TILE, TILE);
      g.fillStyle = '#f0de9d';
      g.fillRect(sx, sy, TILE, 3);
      g.fillStyle = 'rgba(172, 146, 76, 0.8)';
      for (let i = 0; i < 6; i += 1) {
        g.fillRect(sx + 2 + ((i * 7 + seed * 17) % 27), sy + 5 + ((i * 11 + seed2 * 13) % 24), 2, 2);
      }
      g.fillStyle = 'rgba(255, 247, 203, 0.55)';
      g.fillRect(sx + 4, sy + 12 + seed * 6, 5, 2);
    } else if (id === SKYGRASS) {
      g.fillStyle = '#304b54';
      g.fillRect(sx, sy, TILE, TILE);
      g.fillStyle = '#5dd0ad';
      g.fillRect(sx, sy + TILE - 12, TILE, 12);
      g.fillStyle = '#98f2cf';
      g.fillRect(sx, sy + TILE - 4, TILE, 4);
      g.fillStyle = 'rgba(33, 74, 68, 0.65)';
      g.fillRect(sx + 4 + seed * 8, sy + 4, 5, 3);
      g.fillRect(sx + 21, sy + 11 + seed2 * 4, 4, 3);
      g.fillStyle = '#74e5bb';
      for (let i = 0; i < 4; i += 1) {
        const bx = sx + 2 + i * 8 + seed * 4;
        const length = 4 + ((i * 5 + Math.floor(seed * 10)) % 9);
        g.fillRect(bx, sy + TILE, 2, length);
        if (i % 2 === 0) g.fillRect(bx - 2, sy + TILE + length - 3, 3, 2);
      }
    } else if (id === SKYSTONE) {
      g.fillStyle = '#5b5879';
      g.fillRect(sx, sy, TILE, TILE);
      g.fillStyle = '#6c688c';
      g.fillRect(sx + 1, sy + 1, TILE - 2, 3);
      g.fillStyle = 'rgba(48, 44, 72, 0.75)';
      g.fillRect(sx + 3 + seed * 16, sy + 10, 10, 2);
      g.fillRect(sx + 17 - seed2 * 7, sy + 22, 8, 2);
      g.fillStyle = 'rgba(151, 137, 190, 0.38)';
      g.fillRect(sx + 7, sy + 17, 3, 2);
      g.fillRect(sx + 23, sy + 8, 2, 3);
    } else if (id === EARTH_GEM) {
      drawEarthGem(cx, cy, time, seed);
    } else if (id === SKY_GEM) {
      drawSkyGem(cx, cy, time, seed);
    } else if (id === LAVA) {
      const pulse = Math.sin(time * 3.4 + x * 0.8 + y * 1.7);
      g.fillStyle = '#561b18';
      g.fillRect(sx, sy, TILE, TILE);
      const lava = g.createLinearGradient(0, sy, 0, sy + TILE);
      lava.addColorStop(0, '#ffc047');
      lava.addColorStop(0.35, '#f06a2f');
      lava.addColorStop(1, '#9f281a');
      g.fillStyle = lava;
      g.fillRect(sx, sy + 4 + pulse * 2, TILE, TILE - 4 - pulse * 2);
      g.fillStyle = 'rgba(255, 225, 129, 0.9)';
      g.fillRect(sx + 4, sy + 9 + pulse * 2, 11, 3);
      g.fillRect(sx + 20, sy + 17 - pulse * 2, 7, 3);
      g.fillStyle = 'rgba(84, 18, 15, 0.5)';
      g.fillRect(sx + 8, sy + 24 - pulse, 5, 3);
    } else if (id === BEDROCK) {
      g.fillStyle = '#242735';
      g.fillRect(sx, sy, TILE, TILE);
      g.fillStyle = '#303443';
      g.fillRect(sx + 1, sy + 1, TILE - 2, 2);
      g.fillStyle = '#171a24';
      g.beginPath();
      g.moveTo(sx + 2, sy + 27);
      g.lineTo(sx + 14, sy + 19);
      g.lineTo(sx + 30, sy + 26);
      g.lineTo(sx + 30, sy + 31);
      g.lineTo(sx + 2, sy + 31);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(94, 101, 121, 0.35)';
      g.fillRect(sx + 5, sy + 8, 4, 2);
      g.fillRect(sx + 21, sy + 5, 2, 2);
    }

    g.fillStyle = 'rgba(5, 8, 14, 0.14)';
    g.fillRect(sx, sy + TILE - 1, TILE, 1);
    g.fillRect(sx + TILE - 1, sy, 1, TILE);
  }

  function drawTiles(game) {
    const { world, camera } = game;
    const x0 = Math.floor(camera.x / TILE) - 1;
    const y0 = Math.floor(camera.y / TILE) - 1;
    const x1 = x0 + Math.ceil(VIEW.width / TILE) + 2;
    const y1 = y0 + Math.ceil(VIEW.height / TILE) + 2;
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const id = world.get(x, y);
        if (id === AIR) continue;
        const sx = Math.round(x * TILE - camera.x);
        const sy = Math.round(y * TILE - camera.y);
        drawBlock(id, x, y, sx, sy, game.run.time);
      }
    }
  }

  function drawIslandDetail(game) {
    const { world, camera } = game;
    const left = Math.floor(camera.x / TILE) - 2;
    const right = left + Math.ceil(VIEW.width / TILE) + 4;
    for (let x = Math.max(0, left); x <= Math.min(world.width - 1, right); x += 1) {
      const base = world.ceilingBaseAt(x);
      if (base < 0) continue;
      const sx = Math.round(x * TILE - camera.x);
      const underside = Math.round((base + 1) * TILE - camera.y);
      const seed = tileHash(x, 2, 8);
      if (seed < 0.3 && world.get(x, base) !== SKY_GEM) {
        g.save();
        g.strokeStyle = 'rgba(43, 78, 69, 0.9)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(sx + TILE * 0.5, underside);
        g.quadraticCurveTo(sx + TILE * 0.38 + seed * 25, underside + 16, sx + TILE * 0.55 - seed * 17, underside + 21 + seed * 27);
        g.stroke();
        g.strokeStyle = 'rgba(106, 180, 139, 0.45)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(sx + TILE * 0.5, underside);
        g.quadraticCurveTo(sx + TILE * 0.54, underside + 12, sx + TILE * 0.5, underside + 17 + seed * 17);
        g.stroke();
        g.fillStyle = 'rgba(102, 183, 143, 0.55)';
        g.fillRect(sx + 9 + seed * 16, underside + 10 + seed * 15, 4, 2);
        g.restore();
      }
      if (seed > 0.84) {
        const length = 8 + tileHash(x, 3, 8) * 11;
        g.fillStyle = '#474363';
        g.beginPath();
        g.moveTo(sx + 10, underside);
        g.lineTo(sx + 22, underside);
        g.lineTo(sx + 16, underside + length);
        g.closePath();
        g.fill();
        g.fillStyle = 'rgba(154, 141, 189, 0.28)';
        g.fillRect(sx + 14, underside + 1, 2, length * 0.6);
      }
    }
  }

  // ---------------------------------------------------------------- shrines and miner

  function drawCrystals(game) {
    const { camera, run } = game;
    for (const crystal of game.world.state.crystals) {
      const cx = Math.round(crystal.x * TILE - camera.x);
      const cy = Math.round(crystal.y * TILE - camera.y);
      if (cx < -60 || cx > VIEW.width + 60 || cy < -100 || cy > VIEW.height + 100) continue;
      const active = run.checkpointId === crystal.id;
      const hue = crystal.dir > 0 ? '#5cebd8' : '#d1a4ff';
      const pulse = 0.5 + Math.sin(run.time * 2.2 + crystal.dir) * 0.5;
      g.save();
      g.globalAlpha = active ? 1 : 0.62;
      const aura = g.createRadialGradient(cx, cy, 2, cx, cy, 34 + pulse * 7);
      aura.addColorStop(0, crystal.dir > 0 ? 'rgba(76, 237, 214, 0.26)' : 'rgba(196, 139, 255, 0.3)');
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = aura;
      g.fillRect(cx - 48, cy - 48, 96, 96);
      g.strokeStyle = crystal.dir > 0 ? 'rgba(79, 177, 158, 0.65)' : 'rgba(150, 111, 199, 0.65)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(cx, cy + crystal.dir * 14);
      g.lineTo(cx, cy + crystal.dir * 26);
      g.stroke();
      g.shadowColor = hue;
      g.shadowBlur = active ? 18 : 8;
      g.fillStyle = hue;
      g.beginPath();
      g.moveTo(cx, cy - 15);
      g.lineTo(cx + 10, cy - 1);
      g.lineTo(cx, cy + 16);
      g.lineTo(cx - 10, cy - 1);
      g.closePath();
      g.fill();
      g.shadowBlur = 0;
      g.fillStyle = 'rgba(255, 255, 255, 0.82)';
      g.beginPath();
      g.moveTo(cx, cy - 10);
      g.lineTo(cx + 3, cy - 2);
      g.lineTo(cx, cy + 5);
      g.lineTo(cx - 3, cy - 2);
      g.closePath();
      g.fill();
      g.strokeStyle = active ? 'rgba(255, 248, 213, 0.85)' : 'rgba(255,255,255,0.24)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.ellipse(cx, cy, 19, 7, 0, 0, TAU);
      g.stroke();
      g.restore();
    }
  }

  function drawPlayer(game) {
    const body = game.player.body;
    const run = game.run;
    const x = Math.round(body.x * TILE - game.camera.x);
    const y = Math.round(body.y * TILE - game.camera.y);
    const width = PLAYER.width * TILE;
    const height = PLAYER.height * TILE;
    if (x < -80 || x > VIEW.width + 80 || y < -120 || y > VIEW.height + 120) return;

    g.save();
    const shadowY = body.gravityDir > 0 ? y + height + 2 : y - 2;
    g.fillStyle = 'rgba(0, 0, 0, 0.27)';
    g.beginPath();
    g.ellipse(x + width / 2, shadowY, width * 0.62, 4.5, 0, 0, TAU);
    g.fill();
    g.restore();

    if (run.invuln > 0 && Math.floor(run.invuln * 13) % 2 === 0) g.globalAlpha = 0.46;
    const bob = body.onGround ? Math.sin(body.walk) * 1.2 : 0;
    g.save();
    g.translate(x + width / 2, y + height / 2 + bob);
    g.scale(body.facing < 0 ? -1 : 1, body.gravityDir < 0 ? -1 : 1);

    // Backpack, then limbs, then the body. Everything is sized against a 24 x 54 body.
    g.fillStyle = '#12131c';
    g.fillRect(-15, -9, 8, 21);
    g.fillStyle = '#a84f35';
    g.fillRect(-14, -8, 6, 18);
    g.fillStyle = '#d27650';
    g.fillRect(-13, -5, 3, 5);

    const step = body.onGround ? Math.sin(body.walk) * 4 : 2;
    g.fillStyle = '#12131c';
    g.fillRect(-10, 8, 9, 20);
    g.fillRect(1, 8, 9, 20);
    g.fillStyle = '#285967';
    g.fillRect(-9 + step, 9, 7, 16);
    g.fillRect(2 - step, 9, 7, 16);
    g.fillStyle = '#1b2433';
    g.fillRect(-10 + step, 23, 9, 5);
    g.fillRect(1 - step, 23, 9, 5);

    g.fillStyle = '#12131c';
    g.fillRect(-13, -11, 26, 23);
    g.fillStyle = '#e0a03e';
    g.fillRect(-11, -9, 22, 18);
    g.fillStyle = '#2a6975';
    g.fillRect(-11, -9, 9, 18);
    g.fillStyle = '#f0bb5a';
    g.fillRect(-3, -5, 11, 12);
    g.fillStyle = 'rgba(255,255,255,0.28)';
    g.fillRect(-8, -7, 3, 10);

    g.fillStyle = '#12131c';
    g.fillRect(-16, -9, 5, 19);
    g.fillRect(11, -9, 5, 19);
    g.fillStyle = '#2a6975';
    g.fillRect(-15, -8, 3, 15);
    g.fillRect(12, -8, 3, 15);
    g.fillStyle = '#f2c79d';
    g.fillRect(-15, 5, 3, 5);
    g.fillRect(12, 5, 3, 5);

    g.fillStyle = '#12131c';
    g.fillRect(-9, -27, 19, 17);
    g.fillStyle = '#f2c79d';
    g.fillRect(-7, -25, 15, 13);
    g.fillStyle = '#c98d68';
    g.fillRect(6, -23, 2, 4);
    g.fillStyle = '#23212d';
    g.fillRect(3, -21, 3, 3);
    g.fillStyle = '#ffffff';
    g.fillRect(4, -21, 1, 1);

    g.fillStyle = '#12131c';
    g.fillRect(-10, -31, 22, 9);
    g.fillStyle = '#ffd24d';
    g.fillRect(-9, -30, 20, 7);
    g.fillStyle = '#ffe586';
    g.fillRect(-6, -29, 8, 2);
    g.fillStyle = '#c7932b';
    g.fillRect(9, -26, 7, 3);
    g.fillStyle = '#fffbd5';
    g.fillRect(8, -25, 4, 3);
    g.fillStyle = 'rgba(255, 248, 196, 0.32)';
    g.beginPath();
    g.arc(10, -23, 8, 0, TAU);
    g.fill();

    g.restore();
    g.globalAlpha = 1;
  }

  function drawParticles(game) {
    for (const p of game.particles) {
      const alpha = clamp(1 - p.age / p.life, 0, 1);
      g.globalAlpha = alpha * 0.9;
      g.fillStyle = p.color;
      g.fillRect(Math.round(p.x * TILE - game.camera.x), Math.round(p.y * TILE - game.camera.y), Math.round(p.size), Math.round(p.size));
    }
    g.globalAlpha = 1;
  }

  function drawAim(game, mouse) {
    if (!mouse) return;
    const cell = game.cellAt(mouse.x, mouse.y);
    if (!game.player.reaches(cell.x, cell.y)) return;
    const sx = Math.round(cell.x * TILE - game.camera.x);
    const sy = Math.round(cell.y * TILE - game.camera.y);
    const valid = game.world.get(cell.x, cell.y) !== AIR || (game.run.stock[HOTBAR[game.run.slot]] ?? 0) > 0;
    g.save();
    g.fillStyle = valid ? 'rgba(104, 245, 220, 0.1)' : 'rgba(255, 107, 121, 0.08)';
    g.fillRect(sx + 1, sy + 1, TILE - 2, TILE - 2);
    g.strokeStyle = valid ? 'rgba(230, 255, 249, 0.94)' : 'rgba(255, 122, 137, 0.9)';
    g.lineWidth = 2;
    const corner = 8;
    g.beginPath();
    g.moveTo(sx + 1, sy + 1 + corner);
    g.lineTo(sx + 1, sy + 1);
    g.lineTo(sx + 1 + corner, sy + 1);
    g.moveTo(sx + TILE - 1 - corner, sy + 1);
    g.lineTo(sx + TILE - 1, sy + 1);
    g.lineTo(sx + TILE - 1, sy + 1 + corner);
    g.moveTo(sx + TILE - 1, sy + TILE - 1 - corner);
    g.lineTo(sx + TILE - 1, sy + TILE - 1);
    g.lineTo(sx + TILE - 1 - corner, sy + TILE - 1);
    g.moveTo(sx + 1 + corner, sy + TILE - 1);
    g.lineTo(sx + 1, sy + TILE - 1);
    g.lineTo(sx + 1, sy + TILE - 1 - corner);
    g.stroke();
    g.restore();
  }

  // ---------------------------------------------------------------- atmosphere

  function drawGravityTint(game) {
    const flipped = game.player.body.gravityDir < 0;
    const centerX = VIEW.width / 2;
    const centerY = VIEW.height / 2;
    const tint = g.createRadialGradient(centerX, centerY, 190, centerX, centerY, 760);
    if (flipped) {
      tint.addColorStop(0, 'rgba(111, 71, 199, 0)');
      tint.addColorStop(0.62, 'rgba(111, 71, 199, 0.08)');
      tint.addColorStop(1, 'rgba(101, 53, 192, 0.42)');
    } else {
      tint.addColorStop(0, 'rgba(52, 125, 198, 0)');
      tint.addColorStop(0.68, 'rgba(52, 125, 198, 0.035)');
      tint.addColorStop(1, 'rgba(32, 96, 178, 0.22)');
    }
    g.fillStyle = tint;
    g.fillRect(0, 0, VIEW.width, VIEW.height);

    if (game.run.flash > 0) {
      const strength = clamp(game.run.flash / 0.42, 0, 1);
      if (game.run.flashKind === 'hurt') {
        const hurt = g.createRadialGradient(centerX, centerY, 220, centerX, centerY, 720);
        hurt.addColorStop(0, 'rgba(255, 62, 77, 0)');
        hurt.addColorStop(1, `rgba(255, 48, 63, ${0.32 * strength})`);
        g.fillStyle = hurt;
      } else {
        const flash = g.createLinearGradient(0, 0, 0, VIEW.height);
        flash.addColorStop(0, `rgba(222, 197, 255, ${0.16 * strength})`);
        flash.addColorStop(0.5, `rgba(158, 111, 255, ${0.08 * strength})`);
        flash.addColorStop(1, `rgba(255, 255, 255, ${0.16 * strength})`);
        g.fillStyle = flash;
      }
      g.fillRect(0, 0, VIEW.width, VIEW.height);
    }

    const vignette = g.createRadialGradient(centerX, centerY, 260, centerX, centerY, 820);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(2, 4, 10, 0.34)');
    g.fillStyle = vignette;
    g.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  function drawHeadlamp(game) {
    if (game.player.body.y < WORLD.surface - 1) return;
    const cx = Math.round((game.player.body.x + PLAYER.width / 2) * TILE - game.camera.x);
    const cy = Math.round((game.player.body.y + PLAYER.height * 0.18) * TILE - game.camera.y);
    g.save();
    g.globalCompositeOperation = 'lighter';
    const light = g.createRadialGradient(cx, cy, 4, cx, cy, 215);
    light.addColorStop(0, 'rgba(255, 226, 165, 0.2)');
    light.addColorStop(0.38, 'rgba(255, 190, 108, 0.08)');
    light.addColorStop(1, 'rgba(255, 178, 80, 0)');
    g.fillStyle = light;
    g.fillRect(cx - 220, cy - 220, 440, 440);
    g.restore();
  }

  // ---------------------------------------------------------------- HUD

  function drawHotbar(game) {
    const run = game.run;
    const size = 64;
    const gap = 10;
    const total = HOTBAR.length * size + (HOTBAR.length - 1) * gap;
    const startX = Math.round((VIEW.width - total) / 2);
    const y = VIEW.height - 86;
    for (let i = 0; i < HOTBAR.length; i += 1) {
      const id = HOTBAR[i];
      const x = startX + i * (size + gap);
      const selected = i === run.slot;
      panel(g, x, y, size, size, 12, selected ? 'rgba(19, 40, 48, 0.94)' : 'rgba(7, 11, 20, 0.82)', selected ? '#7ff2dc' : 'rgba(255,255,255,0.14)');
      const iconX = x + 12;
      const iconY = y + 8;
      g.save();
      roundRect(g, iconX, iconY, 40, 38, 4);
      g.clip();
      g.translate(iconX, iconY);
      g.scale(40 / TILE, 38 / TILE);
      drawBlock(id, i, 0, 0, 0, run.time);
      g.restore();
      g.fillStyle = selected ? '#eafffb' : 'rgba(255,255,255,0.72)';
      g.font = `bold 11px ${MONO}`;
      g.textAlign = 'left';
      g.textBaseline = 'top';
      g.fillText(String(i + 1), x + 6, y + 5);
      g.textAlign = 'right';
      g.textBaseline = 'alphabetic';
      g.font = `bold 13px ${MONO}`;
      g.fillText(String(run.stock[id] ?? 0), x + size - 7, y + size - 7);
    }
  }

  function drawHud(game, muted) {
    const run = game.run;
    const flipped = game.player.body.gravityDir < 0;

    panel(g, 22, 20, 300, 128, 15, 'rgba(7, 12, 23, 0.86)', 'rgba(255,255,255,0.12)');
    gemIcon(g, 47, 49, 9, '#43e0d1');
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = '#a7f7ed';
    g.font = `bold 11px ${MONO}`;
    g.fillText('EARTH', 66, 42);
    g.fillStyle = COLORS.paper;
    g.font = `bold 21px ${FONT}`;
    g.fillText(`${run.earth}`, 66, 61);
    g.fillStyle = 'rgba(255,255,255,0.42)';
    g.font = `bold 14px ${MONO}`;
    g.fillText(`/ ${GEM_TARGETS.earth}`, 83, 63);

    gemIcon(g, 47, 80, 9, '#c58bff');
    g.fillStyle = '#e2c3ff';
    g.font = `bold 11px ${MONO}`;
    g.fillText('SKY', 66, 73);
    g.fillStyle = COLORS.paper;
    g.font = `bold 21px ${FONT}`;
    g.fillText(`${run.sky}`, 66, 92);
    g.fillStyle = 'rgba(255,255,255,0.42)';
    g.font = `bold 14px ${MONO}`;
    g.fillText(`/ ${GEM_TARGETS.sky}`, 83, 94);

    g.fillStyle = 'rgba(255,255,255,0.1)';
    g.fillRect(40, 108, 264, 1);
    const heartBlink = run.invuln > 0 && Math.floor(run.invuln * 12) % 2 === 0;
    for (let i = 0; i < 3; i += 1) {
      const active = i < run.hearts;
      g.globalAlpha = active ? (heartBlink ? 0.5 : 1) : 0.18;
      heart(g, 42 + i * 28, 112, 20, active ? '#ff697a' : '#7d8390');
    }
    g.globalAlpha = 1;
    g.fillStyle = 'rgba(255,255,255,0.58)';
    g.font = `bold 10px ${MONO}`;
    g.fillText('LIFE', 133, 125);

    panel(g, 1084, 20, 174, 62, 14, 'rgba(7, 12, 23, 0.86)', 'rgba(255,255,255,0.12)');
    g.textAlign = 'right';
    g.fillStyle = 'rgba(255,255,255,0.48)';
    g.font = `bold 10px ${MONO}`;
    g.fillText('RUN TIME', 1240, 38);
    g.fillStyle = COLORS.paper;
    g.font = `bold 24px ${MONO}`;
    g.fillText(formatTime(run.time), 1240, 62);

    const pillX = VIEW.width / 2 - 160;
    panel(g, pillX, 20, 320, 64, 16, flipped ? 'rgba(31, 18, 58, 0.9)' : 'rgba(8, 19, 32, 0.88)', flipped ? 'rgba(210, 170, 255, 0.55)' : 'rgba(134, 220, 249, 0.38)');
    g.save();
    g.translate(pillX + 35, 52);
    if (!flipped) g.rotate(Math.PI);
    g.strokeStyle = flipped ? '#d9b4ff' : '#8ee7ff';
    g.fillStyle = flipped ? '#d9b4ff' : '#8ee7ff';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, 14);
    g.lineTo(0, -12);
    g.stroke();
    g.beginPath();
    g.moveTo(-8, -3);
    g.lineTo(0, -14);
    g.lineTo(8, -3);
    g.closePath();
    g.fill();
    g.restore();
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = flipped ? '#e5ccff' : '#c9f3ff';
    g.font = `bold 16px ${FONT}`;
    g.fillText(flipped ? 'FLIPPED' : 'NORMAL', pillX + 60, 42);
    g.fillStyle = 'rgba(255,255,255,0.34)';
    g.font = `bold 9px ${MONO}`;
    g.fillText('GRAVITY', pillX + 60, 58);
    const ready = run.flipCooldown <= 0;
    g.textAlign = 'right';
    g.fillStyle = ready ? (flipped ? '#e4c8ff' : '#bceeff') : 'rgba(255,255,255,0.4)';
    g.font = `bold 12px ${MONO}`;
    g.fillText(ready ? 'F · READY' : `F · ${run.flipCooldown.toFixed(1)}s`, pillX + 300, 47);
    g.fillStyle = 'rgba(255,255,255,0.1)';
    g.fillRect(pillX + 60, 70, 240, 4);
    g.fillStyle = flipped ? '#d2a8ff' : '#85e4ff';
    g.fillRect(pillX + 60, 70, 240 * (1 - run.flipCooldown / FLIP_COOLDOWN), 4);
    g.textBaseline = 'alphabetic';

    if (run.messageTime > 0 && run.message) {
      const alpha = clamp(run.messageTime / 0.45, 0, 1);
      g.save();
      g.globalAlpha = alpha;
      g.font = `600 16px ${FONT}`;
      const width = g.measureText(run.message).width + 38;
      const x = (VIEW.width - width) / 2;
      panel(g, x, 98, width, 38, 19, 'rgba(7, 12, 22, 0.9)', 'rgba(255,255,255,0.14)');
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#f7f2df';
      g.fillText(run.message, VIEW.width / 2, 118);
      g.restore();
    }

    drawHotbar(game);
    panel(g, 18, VIEW.height - 112, 354, 92, 14, 'rgba(7, 11, 20, 0.78)', 'rgba(255,255,255,0.08)');
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.fillStyle = 'rgba(255, 255, 255, 0.7)';
    g.font = `bold 11px ${MONO}`;
    g.fillText('A/D MOVE   W JUMP   F FLIP', 36, VIEW.height - 82);
    g.fillText('LMB MINE   RMB BUILD   R RETRY', 36, VIEW.height - 61);
    g.fillStyle = 'rgba(255,255,255,0.4)';
    g.fillText('1-4 SELECT   P PAUSE   M MUTE', 36, VIEW.height - 40);
    if (muted) {
      g.textAlign = 'right';
      g.fillStyle = 'rgba(255,255,255,0.46)';
      g.font = `bold 10px ${MONO}`;
      g.fillText('SOUND OFF', VIEW.width - 26, VIEW.height - 38);
    }
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
  }

  // ---------------------------------------------------------------- cards

  function drawTitle(game, best) {
    const wash = g.createLinearGradient(0, 0, VIEW.width, 0);
    wash.addColorStop(0, 'rgba(3, 7, 17, 0.94)');
    wash.addColorStop(0.4, 'rgba(3, 7, 17, 0.82)');
    wash.addColorStop(0.68, 'rgba(3, 7, 17, 0.28)');
    wash.addColorStop(1, 'rgba(3, 7, 17, 0)');
    g.fillStyle = wash;
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    const bottom = g.createLinearGradient(0, VIEW.height - 210, 0, VIEW.height);
    bottom.addColorStop(0, 'rgba(3, 7, 17, 0)');
    bottom.addColorStop(1, 'rgba(3, 7, 17, 0.86)');
    g.fillStyle = bottom;
    g.fillRect(0, VIEW.height - 210, VIEW.width, 210);

    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#90e8df';
    g.font = `bold 12px ${MONO}`;
    trackedText(g, 'A TWO-SIDED VOXEL EXPEDITION', 86, 151, 2.5);

    g.save();
    g.shadowColor = 'rgba(83, 235, 214, 0.3)';
    g.shadowBlur = 26;
    g.fillStyle = '#f7f2df';
    g.font = `900 102px ${FONT}`;
    g.fillText('SKYFALL', 82, 258);
    g.restore();
    g.fillStyle = '#ffd06a';
    g.font = `900 102px ${FONT}`;
    g.fillText('QUARRY', 82, 354);

    g.fillStyle = '#5ce3d3';
    g.fillRect(86, 382, 98, 5);
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.fillRect(190, 382, 340, 1);

    g.fillStyle = '#f4eedb';
    g.font = `600 23px ${FONT}`;
    g.fillText('Mine down. Flip up. Bring home six sky-gems.', 86, 421);

    panel(g, 82, 448, 566, 108, 16, 'rgba(17, 22, 41, 0.82)', 'rgba(198, 147, 255, 0.34)');
    g.fillStyle = '#c58bff';
    g.fillRect(82, 448, 5, 108);
    g.fillStyle = '#d8b5ff';
    g.font = `bold 11px ${MONO}`;
    g.fillText('THE TWIST', 106, 475);
    g.fillStyle = '#eee8f8';
    g.font = `500 18px ${FONT}`;
    g.fillText('F reverses gravity. The ceiling becomes a floor,', 106, 504);
    g.fillText('and the sky-gems can only be mined upside down.', 106, 530);

    panel(g, 82, 578, 304, 56, 28, '#f6f1dd', null);
    g.fillStyle = '#10151f';
    g.font = `bold 16px ${FONT}`;
    g.fillText('CLICK TO START', 110, 612);
    g.fillStyle = '#10151f';
    g.beginPath();
    g.moveTo(344, 599);
    g.lineTo(356, 606);
    g.lineTo(344, 613);
    g.closePath();
    g.fill();

    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.font = `500 13px ${FONT}`;
    g.fillText('A/D walk   W jump   F flip   LMB mine   RMB build   1-4 select', 86, 666);
    if (best > 0) {
      g.fillStyle = 'rgba(255,255,255,0.55)';
      g.font = `bold 11px ${MONO}`;
      g.fillText(`BEST RUN ${formatTime(best)}`, 406, 611);
    }

    g.textAlign = 'right';
    g.fillStyle = 'rgba(255,255,255,0.48)';
    g.font = `bold 10px ${MONO}`;
    g.fillText('3 EARTH  ·  3 SKY  ·  3 HEARTS', VIEW.width - 32, VIEW.height - 30);
    g.textAlign = 'left';
  }

  function statCard(x, y, width, label, value, accent) {
    panel(g, x, y, width, 92, 14, 'rgba(255,255,255,0.045)', 'rgba(255,255,255,0.1)');
    g.fillStyle = accent;
    g.fillRect(x + 18, y + 17, 5, 5);
    g.fillStyle = 'rgba(255,255,255,0.46)';
    g.font = `bold 10px ${MONO}`;
    g.fillText(label, x + 32, y + 23);
    g.fillStyle = '#f6f1de';
    g.font = `bold 31px ${MONO}`;
    g.fillText(value, x + 18, y + 64);
  }

  function drawWin(game, best) {
    const run = game.run;
    const shade = g.createRadialGradient(VIEW.width / 2, VIEW.height / 2, 140, VIEW.width / 2, VIEW.height / 2, 780);
    shade.addColorStop(0, 'rgba(16, 21, 42, 0.7)');
    shade.addColorStop(0.5, 'rgba(5, 8, 18, 0.9)');
    shade.addColorStop(1, 'rgba(3, 5, 12, 0.98)');
    g.fillStyle = shade;
    g.fillRect(0, 0, VIEW.width, VIEW.height);

    const cardX = 198;
    const cardY = 92;
    const cardW = 884;
    const cardH = 536;
    panel(g, cardX, cardY, cardW, cardH, 24, 'rgba(10, 16, 31, 0.97)', 'rgba(124, 239, 221, 0.32)');
    const glow = g.createLinearGradient(cardX, cardY, cardX + cardW, cardY);
    glow.addColorStop(0, 'rgba(79, 234, 211, 0)');
    glow.addColorStop(0.25, 'rgba(79, 234, 211, 0.75)');
    glow.addColorStop(0.75, 'rgba(193, 135, 255, 0.75)');
    glow.addColorStop(1, 'rgba(193, 135, 255, 0)');
    g.fillStyle = glow;
    g.fillRect(cardX + 40, cardY, cardW - 80, 2);

    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#8feadd';
    g.font = `bold 11px ${MONO}`;
    trackedText(g, 'RUN COMPLETE  ·  THE QUARRY IS YOURS', 420, cardY + 59, 1.8);

    g.save();
    g.shadowColor = 'rgba(92, 236, 211, 0.24)';
    g.shadowBlur = 24;
    g.fillStyle = '#f8f3df';
    g.font = `900 56px ${FONT}`;
    g.fillText('QUARRY CLEARED', VIEW.width / 2, cardY + 123);
    g.restore();

    for (let i = 0; i < 6; i += 1) {
      const color = i < 3 ? '#45e1d2' : '#c58bff';
      gemIcon(g, VIEW.width / 2 - 90 + i * 36, cardY + 166, 12, color);
    }
    g.fillStyle = 'rgba(255,255,255,0.48)';
    g.font = `500 14px ${FONT}`;
    g.fillText('Six gems. Two ceilings. One very confused miner.', VIEW.width / 2, cardY + 206);

    statCard(cardX + 54, cardY + 236, 232, 'TIME', formatTime(run.time), '#77e7d9');
    statCard(cardX + 326, cardY + 236, 232, 'BLOCKS MINED', String(run.dug), '#ffd06a');
    statCard(cardX + 598, cardY + 236, 232, 'GRAVITY FLIPS', String(run.flips), '#c58bff');

    if (best > 0) {
      g.fillStyle = 'rgba(255,255,255,0.42)';
      g.font = `bold 11px ${MONO}`;
      g.fillText(`BEST TIME  ${formatTime(best)}`, VIEW.width / 2, cardY + 373);
    }

    panel(g, VIEW.width / 2 - 170, cardY + 397, 340, 54, 27, 'rgba(93, 236, 213, 0.12)', 'rgba(121, 238, 222, 0.6)');
    g.fillStyle = '#dffcf4';
    g.font = `bold 14px ${FONT}`;
    g.fillText('PRESS R TO DIG IT AGAIN', VIEW.width / 2, cardY + 430);
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.font = `500 12px ${FONT}`;
    g.fillText('or click anywhere', VIEW.width / 2, cardY + 482);
    g.fillStyle = 'rgba(255,255,255,0.22)';
    g.font = `bold 9px ${MONO}`;
    g.fillText('SKYFALL QUARRY', VIEW.width / 2, cardY + 511);
    g.textAlign = 'left';
  }

  function drawLost(game) {
    const run = game.run;
    g.fillStyle = 'rgba(5, 6, 12, 0.84)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    const cardX = 300;
    const cardY = 152;
    const cardW = 680;
    const cardH = 396;
    panel(g, cardX, cardY, cardW, cardH, 24, 'rgba(18, 11, 19, 0.97)', 'rgba(255, 108, 123, 0.35)');
    g.fillStyle = '#ff7686';
    g.fillRect(cardX + 90, cardY, cardW - 180, 2);
    g.textAlign = 'center';
    g.fillStyle = '#ff9aa5';
    g.font = `bold 11px ${MONO}`;
    trackedText(g, 'THE QUARRY WON THIS ONE', VIEW.width / 2 - 118, cardY + 62, 1.7);
    g.fillStyle = '#f8f3df';
    g.font = `900 52px ${FONT}`;
    g.fillText('OUT OF HEARTS', VIEW.width / 2, cardY + 126);
    g.fillStyle = 'rgba(255,255,255,0.62)';
    g.font = `500 16px ${FONT}`;
    g.fillText(run.lostReason || 'The mine got the better of you.', VIEW.width / 2, cardY + 164);
    g.fillStyle = 'rgba(255,255,255,0.44)';
    g.font = `bold 12px ${MONO}`;
    g.fillText(`${run.earth} / 3 EARTH   ·   ${run.sky} / 3 SKY   ·   ${formatTime(run.time)}`, VIEW.width / 2, cardY + 214);
    for (let i = 0; i < 3; i += 1) heart(g, VIEW.width / 2 - 44 + i * 28, cardY + 242, 20, i < run.hearts ? '#ff697a' : '#5b4b56');
    panel(g, VIEW.width / 2 - 160, cardY + 295, 320, 52, 26, 'rgba(255, 108, 123, 0.1)', 'rgba(255, 126, 140, 0.5)');
    g.fillStyle = '#ffe9ec';
    g.font = `bold 14px ${FONT}`;
    g.fillText('PRESS R TO RETRY', VIEW.width / 2, cardY + 326);
    g.fillStyle = 'rgba(255,255,255,0.34)';
    g.font = `500 12px ${FONT}`;
    g.fillText('The same seed rebuilds the same fair quarry.', VIEW.width / 2, cardY + 372);
    g.textAlign = 'left';
  }

  function drawPaused() {
    g.fillStyle = 'rgba(3, 6, 13, 0.66)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(g, VIEW.width / 2 - 230, VIEW.height / 2 - 120, 460, 240, 22, 'rgba(8, 13, 25, 0.97)', 'rgba(134, 220, 249, 0.3)');
    g.textAlign = 'center';
    g.fillStyle = '#9ee9dc';
    g.font = `bold 11px ${MONO}`;
    trackedText(g, 'TAKE A BREATH', VIEW.width / 2 - 62, VIEW.height / 2 - 63, 2);
    g.fillStyle = '#f8f3df';
    g.font = `900 50px ${FONT}`;
    g.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 15);
    g.fillStyle = 'rgba(255,255,255,0.52)';
    g.font = `500 14px ${FONT}`;
    g.fillText('P or Esc to keep digging', VIEW.width / 2, VIEW.height / 2 + 28);
    g.fillStyle = 'rgba(255,255,255,0.32)';
    g.font = `bold 10px ${MONO}`;
    g.fillText('F REVERSES GRAVITY  ·  R RESTARTS', VIEW.width / 2, VIEW.height / 2 + 66);
    g.textAlign = 'left';
  }

  // ---------------------------------------------------------------- frame

  function draw(game, mouse = null, best = 0, muted = false) {
    const run = game.run;
    drawBackdrop(game);

    const shake = game.camera.shake;
    const shakeX = shake > 0 ? Math.sin(run.time * 97) * shake : 0;
    const shakeY = shake > 0 ? Math.cos(run.time * 73) * shake * 0.7 : 0;
    g.save();
    g.translate(shakeX, shakeY);
    drawMotes(game);
    drawTiles(game);
    drawIslandDetail(game);
    drawCrystals(game);
    drawParticles(game);
    drawPlayer(game);
    if (run.mode === MODE_PLAY) drawAim(game, mouse);
    drawHeadlamp(game);
    g.restore();

    drawGravityTint(game);

    if (run.mode === MODE_PLAY || run.mode === MODE_PAUSED) drawHud(game, muted);
    if (run.mode === MODE_TITLE) drawTitle(game, best);
    else if (run.mode === MODE_WON) drawWin(game, best);
    else if (run.mode === MODE_LOST) drawLost(game);
    else if (run.mode === MODE_PAUSED) drawPaused();

    if (muted && run.mode === MODE_TITLE) {
      g.textAlign = 'right';
      g.fillStyle = 'rgba(255,255,255,0.4)';
      g.font = `bold 10px ${MONO}`;
      g.fillText('SOUND OFF', VIEW.width - 32, VIEW.height - 56);
      g.textAlign = 'left';
    }
  }

  return { draw };
}
