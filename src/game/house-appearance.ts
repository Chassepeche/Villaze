/** Cosmetic metadata only: no simulation PRNG, costs, topology or capacity. */
export const DEFAULT_HOUSE_VARIANT = 'house.png';
const variantPattern = /^house(?:-[1-9]\d*)?\.png$/;
export function isHouseVariant(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 80 && variantPattern.test(value);
}
export function discoverHouseVariants(paths: Iterable<string>): string[] {
  const prefix = '/assets/buildings/';
  const names = new Set<string>();
  for (const path of paths) {
    const name = path.slice(prefix.length);
    if (path.startsWith(prefix) && isHouseVariant(name)) names.add(name);
  }
  return [...names].sort((a, b) => {
    if (a === b) return 0;
    if (a === DEFAULT_HOUSE_VARIANT) return -1;
    if (b === DEFAULT_HOUSE_VARIANT) return 1;
    return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
  });
}
// Emergency stream for environments without Web Crypto; never shared with gameplay.
let cosmeticState = (Date.now() ^ 0x8e59b731) >>> 0;
function cosmeticUint32(): number {
  if (globalThis.crypto?.getRandomValues) return globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
  cosmeticState = (Math.imul(cosmeticState, 1664525) + 1013904223) >>> 0;
  return cosmeticState;
}
export function randomHouseVariant(available: readonly string[], draw: () => number = cosmeticUint32): string {
  if (available.length < 2) return available[0] ?? DEFAULT_HOUSE_VARIANT;
  // Rejection sampling gives every file the same probability, also for 17, 18… files.
  const limit = 0x100000000 - 0x100000000 % available.length;
  let value: number;
  do { value = draw() >>> 0; } while (value >= limit);
  return available[value % available.length];
}
export function legacyHouseVariant(seed: number, house: { id: number; x: number; y: number }, available: readonly string[]): string {
  if (!available.length) return DEFAULT_HOUSE_VARIANT;
  let hash = seed ^ 0xb4937a1d ^ Math.imul(house.id, 0x1f123bb5) ^ Math.imul(house.x, 0x5f356495) ^ Math.imul(house.y, 0x6c078965);
  hash = Math.imul(hash ^ hash >>> 16, 0x7feb352d);
  hash = Math.imul(hash ^ hash >>> 15, 0x846ca68b);
  return available[((hash ^ hash >>> 16) >>> 0) % available.length];
}
export function houseVariantFallback(requested: string | undefined, available: readonly string[]): string | undefined {
  return requested && available.includes(requested) ? requested : available.includes(DEFAULT_HOUSE_VARIANT) ? DEFAULT_HOUSE_VARIANT : available[0];
}
