// A tiny deterministic generator. Every reset builds a fresh stream from the same
// seed, so a retry after losing a heart finds the same quarry rather than a new one.

export function createRandom(seed) {
  let state = (Number(seed) >>> 0) || 0x6d2b79f5;
  return function random() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

/** A stable small hash for per-tile colour variation that does not consume random numbers. */
export function tileHash(x, y, salt = 0) {
  let n = (x * 374761393 + y * 668265263 + salt * 1442695041) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Inclusive integer from a random stream. */
export function randomInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}
