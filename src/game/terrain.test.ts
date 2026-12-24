import { describe, it, expect, vi } from 'vitest';
import { terrainVariants } from './terrain';
import { TERRAIN, terrainFallbacks } from './terrain-catalog';
import { rasterTerrain } from './terrain-raster';
import { initialState, Simulation } from './model';
import { decodeSave } from './storage';

describe('prairie visuelle V0.4.2', () => {
  it('est déterministe pour toutes les seeds uint32, indépendante de Math.random', () => {
    const random = vi.spyOn(Math, 'random').mockImplementation(() => { throw Error('gameplay PRNG'); });
    try {
      for (const seed of [0, 1, 21, 4294967295]) {
        expect(terrainVariants(seed)).toEqual(terrainVariants(seed));
        expect(terrainVariants(seed)).not.toEqual(terrainVariants((seed + 1) >>> 0));
      }
    } finally { random.mockRestore(); }
  });
  it('respecte les couvertures et garde des régions voisines cohérentes sur vingt cartes', () => {
    const counts = Array(8).fill(0); let same = 0, pairs = 0;
    for (let seed = 0; seed < 20; seed++) {
      const map = terrainVariants(seed);
      for (let y = 0; y < 100; y++) for (let x = 0; x < 100; x++) {
        counts[map[y][x]]++;
        if (x) { pairs++; same += +(map[y][x] === map[y][x-1]); }
        if (y) { pairs++; same += +(map[y][x] === map[y-1][x]); }
      }
    }
    TERRAIN.forEach((entry, i) => expect(counts[i] / 200000).toBeCloseTo(entry.share, 3));
    // Independent confetti would yield ~27%; coherent patches must exceed 72%.
    expect(same / pairs).toBeGreaterThan(.72);
    console.info('Terrain coverage', counts.map(n => n / 2000), 'adjacency', same / pairs);
  });
  it('ne touche ni aux gisements, ni au schéma de sauvegarde, ni à la simulation', () => {
    for (const seed of [0, 17, 100000]) {
      const state = initialState(seed), saved = JSON.stringify(state), deposits = structuredClone(state.deposits);
      const map = terrainVariants(seed);
      expect(JSON.stringify(state)).toBe(saved);
      expect(initialState(seed).deposits).toEqual(deposits);
      const restored = decodeSave(saved)!;
      expect(restored).toEqual(state); expect(terrainVariants(restored.seed)).toEqual(map);
      const old = JSON.parse(saved); old.version = 3; delete old.conveyors;
      const migrated = decodeSave(JSON.stringify(old))!;
      expect(migrated.deposits).toEqual(deposits); expect(terrainVariants(migrated.seed)).toEqual(map);
      const a = new Simulation(state), b = new Simulation(restored);
      const random = vi.spyOn(Math, 'random').mockReturnValue(.5);
      for (let t = 0; t < 100; t++) { terrainVariants(seed, 12, 12); a.step(.1); b.step(.1); }
      random.mockRestore();
      expect(a.state).toEqual(b.state);
    }
  });
  it('préserve les replis des variantes et désactive les textures si la base est invalide', () => {
    expect(terrainFallbacks([false, true])).toBeNull();
    expect(terrainFallbacks([true, false, true])).toEqual([0, 0, 2, 0, 0, 0, 0, 0]);
    expect(terrainFallbacks(Array(8).fill(true))).toEqual([0,1,2,3,4,5,6,7]);
  });
  it('raccorde les blocs pixel pour pixel, sans transparence ou couleur inventée', () => {
    const sources = TERRAIN.map((_, id) => ({ data: new Uint8ClampedArray(Array.from({ length: 4096 }, (_, i) => i % 4 === 3 ? 255 : (i + id * 27) % 256)) }));
    const map = terrainVariants(271, 5, 5);
    const all = rasterTerrain(map, sources, 271, 0, 0, 160, 160);
    for (const startY of [0, 64, 128]) for (const startX of [0, 64, 128]) {
      const width = Math.min(64, 160 - startX), height = Math.min(64, 160 - startY);
      const part = rasterTerrain(map, sources, 271, startX, startY, width, height);
      for (let y = 0; y < height; y++) expect(part.subarray(y * width * 4, (y + 1) * width * 4)).toEqual(all.subarray(((y + startY) * 160 + startX) * 4, ((y + startY) * 160 + startX + width) * 4));
    }
    expect(all).toEqual(rasterTerrain(map, sources, 271, 0, 0, 160, 160));
    for (let i = 3; i < all.length; i += 4) expect(all[i]).toBe(255);
    const palette = new Set(sources.flatMap(source => Array.from({length: 1024}, (_, i) => Array.from(source.data.subarray(i*4, i*4+4)).join(','))));
    for (let i = 0; i < all.length; i += 4) expect(palette.has(Array.from(all.subarray(i, i + 4)).join(','))).toBe(true);
  });
});
