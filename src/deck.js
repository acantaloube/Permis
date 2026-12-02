/**
 * Unbiased randomness for question order.
 * Uses crypto.getRandomValues with rejection sampling (no modulo bias) and a
 * Fisher–Yates shuffle, so every order is equally likely.
 */

const buf = new Uint32Array(1);

export function randomInt(n) {
  if (n <= 1) return 0;
  const limit = Math.floor(0x100000000 / n) * n;
  let x;
  do {
    if (globalThis.crypto?.getRandomValues) {
      crypto.getRandomValues(buf);
      x = buf[0];
    } else {
      x = Math.floor(Math.random() * 0x100000000);
    }
  } while (x >= limit);
  return x % n;
}

export function shuffle(items, { avoidFirst } = {}) {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  // Don't start a fresh round with the question that was just answered
  if (avoidFirst != null && a.length > 1 && a[0] === avoidFirst) {
    const j = 1 + randomInt(a.length - 1);
    [a[0], a[j]] = [a[j], a[0]];
  }
  return a;
}

export function pick(items) {
  return items[randomInt(items.length)];
}
