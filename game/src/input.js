// Input keeps the browser's bookkeeping out of the game: held keys are sampled,
// one-shot commands are queued, and pointer coordinates are letterboxed back into the
// fixed 1280 x 720 drawing surface. Touch taps mine a block or place into open air.
import { VIEW } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export function createInput(canvas) {
  const held = new Set();
  const pointer = { x: VIEW.width / 2 + 147, y: VIEW.height / 2 - 76, dig: false, place: false, touch: false };
  let actions = 0;
  let slot = -1;
  let flipQueued = false;
  /** One press sampled as work: 'toggle' (touch), 'dig' or 'place'. */
  let tapQueued = null;

  function toView(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / VIEW.width, rect.height / VIEW.height);
    const width = VIEW.width * scale;
    const height = VIEW.height * scale;
    const left = rect.left + (rect.width - width) / 2;
    const top = rect.top + (rect.height - height) / 2;
    return {
      x: clamp((event.clientX - left) / Math.max(scale, 0.0001), 0, VIEW.width - 1),
      y: clamp((event.clientY - top) / Math.max(scale, 0.0001), 0, VIEW.height - 1),
    };
  }

  window.addEventListener('keydown', (event) => {
    const key = event.code;
    if (key === 'Space' || key.startsWith('Arrow')) event.preventDefault();
    if (!event.repeat) {
      if (key === 'Space' || key === 'Enter') actions |= ACTION_CONFIRM;
      if (key === 'KeyP' || key === 'Escape') actions |= ACTION_PAUSE;
      if (key === 'KeyR') actions |= ACTION_RESTART;
      if (key === 'KeyM') actions |= ACTION_MUTE;
      if (key === 'KeyF') flipQueued = true;
      if (/^Digit[1-4]$/.test(key)) slot = Number(key.slice(5)) - 1;
    }
    held.add(key);
  });

  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => {
    held.clear();
    pointer.dig = false;
    pointer.place = false;
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointermove', (event) => {
    const point = toView(event);
    pointer.x = point.x;
    pointer.y = point.y;
    pointer.touch = event.pointerType === 'touch';
  });

  canvas.addEventListener('pointerdown', (event) => {
    const point = toView(event);
    pointer.x = point.x;
    pointer.y = point.y;
    pointer.touch = event.pointerType === 'touch';
    actions |= ACTION_CONFIRM;
    if (event.pointerType === 'touch') {
      tapQueued = 'toggle';
    } else if (event.button === 2) {
      pointer.place = true;
      tapQueued = 'place';
    } else {
      pointer.dig = true;
      tapQueued = 'dig';
    }
    event.preventDefault();
  });

  window.addEventListener('pointerup', (event) => {
    if (event.pointerType === 'touch') return;
    if (event.button === 2) pointer.place = false;
    else pointer.dig = false;
  });
  window.addEventListener('pointercancel', () => {
    pointer.dig = false;
    pointer.place = false;
  });

  return {
    mouse: pointer,
    /** Horizontal walk intent: -1, 0 or 1. */
    move() {
      const left = held.has('KeyA') || held.has('ArrowLeft');
      const right = held.has('KeyD') || held.has('ArrowRight');
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    jump() {
      return held.has('KeyW') || held.has('ArrowUp') || held.has('Space');
    },
    digging() {
      return pointer.dig;
    },
    placing() {
      return pointer.place;
    },
    /** The press waiting to be applied, once: a pointerdown is not lost between frames. */
    takeTap() {
      const taken = tapQueued;
      tapQueued = null;
      return taken;
    },
    takeFlip() {
      const taken = flipQueued;
      flipQueued = false;
      return taken;
    },
    takeSlot() {
      const taken = slot;
      slot = -1;
      return taken;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The mobile flip button borrows the same one-shot queue as F. */
    requestFlip() {
      flipQueued = true;
    },
    /** Drop a click used to open the title or win card before play starts. */
    clearPress() {
      pointer.dig = false;
      pointer.place = false;
      tapQueued = null;
      actions = 0;
    },
  };
}
