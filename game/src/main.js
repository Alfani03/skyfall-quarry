// Boot and the one loop. Simulation runs in fixed 1/60 s steps; input and pixels are
// read once per animation frame. ?shot=start|play|flip|end stages a deterministic scene
// for the screenshots and sets window.__shotReady after two complete draws.
import { MAX_FRAME, MUTE_KEY, PLAYER, SAVE_KEY, STEP, TILE, VIEW } from './config.js';
import { createGame, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer } from './render.js';
import { createSfx } from './audio.js';
import { stageShot } from './shots.js';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function readNumber(key, fallback = 0) {
  try {
    return Number.parseInt(window.localStorage.getItem(key) ?? '', 10) || fallback;
  } catch {
    return fallback;
  }
}

function readFlag(key) {
  try {
    return window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function store(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // A private window can refuse storage; the session still plays.
  }
}

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
if (!canvas) throw new Error('Skyfall Quarry needs its canvas');
const sfx = createSfx(readFlag(MUTE_KEY));
const game = createGame(seed, sfx);
const renderer = createRenderer(canvas);
let best = readNumber(SAVE_KEY, 0);

window.addEventListener('pointerdown', () => sfx.unlock(), { once: true });
window.addEventListener('keydown', () => sfx.unlock(), { once: true });

function frameTitleCamera() {
  const center = (game.player.body.x + PLAYER.width / 2) * TILE;
  game.camera.x = clamp(center - VIEW.width * 0.7, 0, game.world.width * TILE - VIEW.width);
  game.camera.y = 0;
  game.camera.shake = 0;
}

function runShot(name) {
  const scene = stageShot(name, game);
  let painted = 0;
  function paint() {
    renderer.draw(game, scene.mouse, scene.best, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => requestAnimationFrame(paint));
  else requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  frameTitleCamera();
  const flipButton = document.getElementById('flip-button');
  if (flipButton) {
    flipButton.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      sfx.unlock();
      input.requestFlip();
    });
  }

  let accumulator = 0;
  let last = performance.now();
  let winRecorded = false;

  function recordFinish() {
    if (game.run.mode === MODE_WON && !winRecorded) {
      winRecorded = true;
      const seconds = Math.floor(game.run.time);
      if (best === 0 || seconds < best) {
        best = seconds;
        store(SAVE_KEY, best);
      }
    }
    if (game.run.mode !== MODE_WON) winRecorded = false;
  }

  function handleMenus(actions) {
    if (actions & ACTION_MUTE) {
      sfx.unlock();
      store(MUTE_KEY, sfx.toggleMuted() ? 1 : 0);
    }
    if (actions & ACTION_RESTART && game.run.mode !== MODE_TITLE) {
      sfx.unlock();
      game.restart();
      input.clearPress();
      winRecorded = false;
      return;
    }
    if (actions & ACTION_PAUSE && (game.run.mode === MODE_PLAY || game.run.mode === MODE_PAUSED)) {
      sfx.unlock();
      game.togglePause();
      input.clearPress();
    }
    if (actions & ACTION_CONFIRM) {
      sfx.unlock();
      if (game.run.mode === MODE_TITLE) {
        game.start();
        input.clearPress();
        winRecorded = false;
      } else if (game.run.mode === MODE_WON || game.run.mode === MODE_LOST) {
        game.restart();
        input.clearPress();
        winRecorded = false;
      } else if (game.run.mode === MODE_PAUSED) {
        game.run.mode = MODE_PLAY;
        input.clearPress();
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const delta = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleMenus(input.takeActions());

    accumulator += delta;
    let steps = 0;
    while (accumulator >= STEP && steps < 8) {
      const flip = input.takeFlip();
      const slot = input.takeSlot();
      const tap = input.takeTap();
      game.step(STEP, {
        move: input.move(),
        jump: input.jump(),
        flip,
        slot,
        tap,
        dig: input.digging(),
        place: input.placing(),
        mouse: input.mouse,
      });
      accumulator -= STEP;
      steps += 1;
      recordFinish();
    }
    if (steps === 8) accumulator = 0;
    renderer.draw(game, input.mouse, best, sfx.muted);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.run.mode === MODE_PLAY) game.run.mode = MODE_PAUSED;
  });
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
