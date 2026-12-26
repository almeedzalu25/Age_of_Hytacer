// worldSeed.js — RNG deterministik, hash, dan noise ber-seed. Tidak memakai Math.random().

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function hash2(seed, x, y) {
  let h = (seed ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
export const hash01 = (seed, x, y) => hash2(seed, x, y) / 4294967296;

export function mulberry32(a) {
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class SeededRandom {
  constructor(seed) { this._f = mulberry32(seed >>> 0); }
  next() { return this._f(); }
  range(a, b) { return a + (b - a) * this._f(); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  chance(p) { return this._f() < p; }
  pick(arr) { return arr[Math.floor(this._f() * arr.length) % arr.length]; }
  sign() { return this._f() < 0.5 ? -1 : 1; }
}

// Seed turunan untuk tiap domain generasi.
export class WorldSeed {
  constructor(seedString) {
    this.string = String(seedString);
    this.world = hashString(this.string);
    this.terrain = hashString(this.string + '::terrain');
    this.vegetation = hashString(this.string + '::vegetation');
    this.structure = hashString(this.string + '::structure');
    this.detail = hashString(this.string + '::detail');
    this.spawn = hashString(this.string + '::spawn');
    this.weather = hashString(this.string + '::weather');
  }
  chunkRandom(channel, cx, cz) { return new SeededRandom(hash2(this[channel], cx, cz)); }
  static key(cx, cz) { return cx + ',' + cz; }
}

const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;

// Noise nilai (value noise) 2D, rentang [-1, 1].
export function makeNoise(seed) {
  const n2 = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = fade(xf), v = fade(yf);
    const a = hash01(seed, xi, yi), b = hash01(seed, xi + 1, yi);
    const c = hash01(seed, xi, yi + 1), d = hash01(seed, xi + 1, yi + 1);
    return lerp(lerp(a, b, u), lerp(c, d, u), v) * 2 - 1;
  };
  const fbm = (x, y, oct = 4, lac = 2.03, gain = 0.5) => {
    let amp = 1, f = 1, sum = 0, norm = 0;
    for (let i = 0; i < oct; i++) {
      sum += n2(x * f + i * 17.3, y * f - i * 9.1) * amp;
      norm += amp; amp *= gain; f *= lac;
    }
    return sum / norm;
  };
  const ridged = (x, y, oct = 4) => {
    let amp = 1, f = 1, sum = 0, norm = 0;
    for (let i = 0; i < oct; i++) {
      const v = 1 - Math.abs(n2(x * f + i * 31.7, y * f + i * 13.9));
      sum += v * v * amp; norm += amp; amp *= 0.5; f *= 2.1;
    }
    return sum / norm;                 // 0..1
  };
  return { n2, fbm, ridged };
}

export const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export { lerp };
