import { CONFIG as C } from './config';
import { TERRAIN, TERRAIN_RULES as R } from './terrain-catalog';

/** Stateless integer hash: independent of every gameplay PRNG. */
export function terrainHash(seed: number, x: number, y: number): number {
  let h = (seed ^ Math.imul(x, 0x1f123bb5) ^ Math.imul(y, 0x5f356495)) >>> 0;
  h = Math.imul(h ^ h >>> 16, 0x7feb352d);
  h = Math.imul(h ^ h >>> 15, 0x846ca68b);
  return (h ^ h >>> 16) >>> 0;
}
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
function noise(seed: number, x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), u = smooth(x - ix), v = smooth(y - iy);
  const a = terrainHash(seed, ix, iy) / 0x100000000, b = terrainHash(seed, ix + 1, iy) / 0x100000000;
  const c = terrainHash(seed, ix, iy + 1) / 0x100000000, d = terrainHash(seed, ix + 1, iy + 1) / 0x100000000;
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}
export function terrainVariants(seed: number, width: number = C.mapSize, height: number = C.mapSize): number[][] {
  const length = width * height;
  const fields = {} as Record<'density' | 'moisture' | 'local' | 'rare', Float64Array>;
  for (const name of ['density', 'moisture', 'local', 'rare'] as const) {
    const rule = R[name], field = fields[name] = new Float64Array(length);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      let value = 0;
      for (let octave = 0; octave < rule.octaves.length; octave++) {
        const frequency = rule.frequency * rule.octaves[octave];
        value += noise((seed ^ rule.salt ^ Math.imul(octave, 0x9e3779b9)) >>> 0, x * frequency, y * frequency) * rule.weights[octave];
      }
      field[y * width + x] = value;
    }
  }
  const result = new Uint8Array(length);
  let remaining = Array.from({ length }, (_, i) => i);
  for (const rule of R.allocation) {
    const field = fields[rule.field], direction = rule.high ? -1 : 1;
    remaining.sort((a, b) => direction * (field[a] - field[b]) || a - b);
    const count = Math.min(remaining.length, Math.round(length * TERRAIN[rule.texture].share));
    for (let i = 0; i < count; i++) result[remaining[i]] = rule.texture;
    remaining = remaining.slice(count);
  }
  return Array.from({ length: height }, (_, y) => Array.from(result.subarray(y * width, (y + 1) * width)));
}
