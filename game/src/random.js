// Deterministic Mulberry32 PRNG — zero unseeded RNG anywhere in simulation.

export function createRandom(seed) {
  let a = seed | 0;
  const startSeed = a >>> 0;

  function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  return {
    seed: startSeed,
    next,
    range(min, max) {
      return min + (max - min) * next();
    },
    int(min, max) {
      return Math.floor(min + (max - min + 1) * next());
    },
    pick(arr) {
      return arr[Math.floor(next() * arr.length) % arr.length];
    },
    weighted(items, weights) {
      let total = 0;
      for (let i = 0; i < weights.length; i += 1) total += weights[i];
      if (total <= 0) return items[0];
      let r = next() * total;
      for (let i = 0; i < items.length; i += 1) {
        r -= weights[i];
        if (r < 0) return items[i];
      }
      return items[items.length - 1];
    },
  };
}

export function parseSeed(search) {
  const params = new URLSearchParams(search || '');
  const raw = params.get('seed');
  if (raw === null || raw === '') return 1;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? (n | 0) : 1;
}
