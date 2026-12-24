/** Visual biome catalogue. Never imported by simulation or save migration. */
export const TERRAIN = [
  { id: 'grass', file: 'grass-main.png', legacy: ['grass.png'], share: .45, strength: 1 },
  { id: 'grass1', file: 'grass-variant.png', legacy: ['grass-1.png'], share: .20, strength: 1 },
  { id: 'grass2', file: 'grass-dense.png', legacy: ['grass-2.png'], share: .15, strength: .48 },
  { id: 'grass3', file: 'grass-green.png', legacy: ['grass-3.png'], share: .08, strength: .8 },
  { id: 'grassClearing', file: 'grass-clearing.png', legacy: [], share: .07, strength: .85 },
  { id: 'grassWet', file: 'grass-wet.png', legacy: [], share: .04, strength: .85 },
  { id: 'grassGlowing', file: 'grass-glowing.png', legacy: [], share: .007, strength: .55 },
  { id: 'grassFlowers', file: 'grass-flowers.png', legacy: [], share: .003, strength: .65 },
] as const;
export const TERRAIN_RULES = {
  // Frequency in inverse tiles, with independently salted, multi-scale fields.
  density: { salt: 0x4d39a1, frequency: .095, octaves: [1, 2.13, .43], weights: [.62, .25, .13] },
  moisture: { salt: 0x812d57, frequency: .065, octaves: [1, 2.17, .47], weights: [.65, .25, .10] },
  local: { salt: 0xac9253, frequency: .055, octaves: [1, 2.31, 4.07], weights: [.65, .25, .10] },
  rare: { salt: 0x3f82e9, frequency: .23, octaves: [1, 2.09, .41], weights: [.7, .2, .1] },
  // Quantile thresholds make coverage stable even for seeds with extreme noise.
  allocation: [
    { texture: 6, field: 'rare', high: true }, { texture: 7, field: 'rare', high: false },
    { texture: 5, field: 'moisture', high: true }, { texture: 3, field: 'moisture', high: true },
    { texture: 4, field: 'density', high: false }, { texture: 2, field: 'density', high: true },
    { texture: 1, field: 'local', high: true },
  ],
  transition: { tilePixels: 32, chunkTiles: 32, ditherSalt: 0x6ab927 },
} as const;

/** A missing/invalid variant uses the base. Missing base keeps the scene fallback. */
export function terrainFallbacks(valid: readonly boolean[]): number[] | null {
  return valid[0] ? TERRAIN.map((_, i) => valid[i] ? i : 0) : null;
}
