// Seeded randomness: every maze, endless floor and daily seed is reproducible from its seed text,
// so a run can be shared, retried and screenshot-staged byte for byte.

/** Hash any seed text ("daily-2026-12-12", "verdant-3") to a 32-bit integer. */
export function hashSeed(text) {
  let h = 2166136261;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A small fast PRNG (mulberry32) with the helpers maze generation wants. */
export function makeRng(seedText) {
  let a = hashSeed(seedText) || 1;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    /** Integer in [0, n). */
    int: (n) => Math.floor(next() * n),
    /** Float in [lo, hi). */
    range: (lo, hi) => lo + next() * (hi - lo),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
    shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    },
  };
}

/** Today's daily-seed text, local date, so the whole world shares one endless floor a day. */
export function dailySeedText(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `daily-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}
