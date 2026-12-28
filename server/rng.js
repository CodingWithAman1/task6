// Deterministic 64-bit seed mixing (SplitMix64) and a fast 32-bit PRNG (Mulberry32).
// We keep seeds in BigInt so users can enter full 48-bit to 64-bit values without
// losing precision to JS Number's 53-bit limit.

const MASK_64 = (1n << 64n) - 1n;

export function parseSeed(raw) {
  const cleaned = String(raw ?? '0').trim();
  if (/^\d+$/.test(cleaned)) {
    return BigInt(cleaned) & MASK_64;
  }
  if (/^0x[0-9a-f]+$/i.test(cleaned)) {
    return BigInt(cleaned) & MASK_64;
  }
  // Fall back to FNV-1a 64-bit hash for arbitrary strings
  let hash = 0xcbf29ce484222325n;
  for (let i = 0; i < cleaned.length; i++) {
    hash ^= BigInt(cleaned.charCodeAt(i));
    hash = (hash * 0x100000001b3n) & MASK_64;
  }
  return hash;
}

export function mix64(x) {
  let z = (x + 0x9e3779b97f4a7c15n) & MASK_64;
  z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK_64;
  z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK_64;
  return (z ^ (z >> 31n)) & MASK_64;
}

export function hashString64(str) {
  let hash = 0xcbf29ce484222325n;
  for (let i = 0; i < str.length; i++) {
    hash ^= BigInt(str.charCodeAt(i));
    hash = (hash * 0x100000001b3n) & MASK_64;
  }
  return mix64(hash);
}

// Derives an independent sub-seed for a given (userSeed, locale, index, stream).
// Separating streams ensures changing likes never shifts movie titles or reviews.
export function deriveSeed(userSeed, locale, recordIndex, stream = 'core') {
  const base = parseSeed(userSeed);
  const idx = BigInt(recordIndex);
  const localeHash = hashString64(String(locale));
  const streamHash = hashString64(String(stream));
  let combined = mix64(base ^ localeHash);
  combined = mix64(combined + idx * 0xd6e8feb86659fd93n);
  combined = mix64(combined ^ streamHash);
  return combined;
}

export function createRng(seed64) {
  let state = Number(seed64 & 0xffffffffn) >>> 0;
  // Fold upper 32 bits in so changes in high seed bits always affect output
  state = (state ^ Number((seed64 >> 32n) & 0xffffffffn)) >>> 0;

  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    float(min, max) {
      return min + next() * (max - min);
    },
    chance(probability) {
      return next() < probability;
    },
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
    pickMany(list, count) {
      const pool = list.slice();
      const out = [];
      const limit = Math.min(count, pool.length);
      for (let i = 0; i < limit; i++) {
        const idx = Math.floor(next() * pool.length);
        out.push(pool.splice(idx, 1)[0]);
      }
      return out;
    },
    fakerSeed() {
      return Math.floor(next() * 0x7fffffff);
    },
  };
}

// Probabilistic count for fractional averages (e.g. 3.7 -> 3 with 30% chance, 4 with 70% chance).
export function sampleFractionalCount(avg, rng) {
  const clamped = Math.max(0, Math.min(10, Number(avg) || 0));
  const whole = Math.floor(clamped);
  const frac = clamped - whole;
  if (frac <= 0) return whole;
  return whole + (rng.next() < frac ? 1 : 0);
}
