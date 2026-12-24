import { describe, it, expect, vi } from 'vitest';
import { discoverHouseVariants, houseVariantFallback, isHouseVariant, legacyHouseVariant, randomHouseVariant } from './house-appearance';
import { HOUSE_VARIANTS } from './house-catalog';
import { Simulation, initialState } from './model';
import { decodeSave, saveGame, loadGame } from './storage';
const names = Array.from({ length: 16 }, (_, i) => i ? `house-${i}.png` : 'house.png');

describe('apparences persistantes des maisons', () => {
  it('découvre et trie naturellement de nouvelles variantes sans liste codée en dur', () => {
    const paths = ['house-100.png', 'house-16.png', 'house.png', 'house-2.png', 'house-1.png', 'house-1.png', 'house-0.png', 'house-old.png', 'town-hall.png'].map(n => `/assets/buildings/${n}`);
    expect(discoverHouseVariants(paths)).toEqual(['house.png', 'house-1.png', 'house-2.png', 'house-16.png', 'house-100.png']);
    expect(discoverHouseVariants(['/assets/characters/house.png', '/assets/buildings/../house.png'])).toEqual([]);
    expect(HOUSE_VARIANTS.every(isHouseVariant)).toBe(true);
    expect(new Set(HOUSE_VARIANTS).size).toBe(HOUSE_VARIANTS.length);
  });
  it('donne des intervalles égaux aux 16 variantes et élimine le biais pour 17 variantes', () => {
    const counts = Array(16).fill(0);
    for (let value = 0; value < 16384; value++) counts[names.indexOf(randomHouseVariant(names, () => value))]++;
    expect(counts).toEqual(Array(16).fill(1024));
    const seventeen = [...names, 'house-16.png'];
    const draw = vi.fn().mockReturnValueOnce(0xffffffff).mockReturnValueOnce(16);
    expect(randomHouseVariant(seventeen, draw)).toBe('house-16.png'); expect(draw).toHaveBeenCalledTimes(2);
    for (let i = 0; i < 17; i++) expect(randomHouseVariant(seventeen, () => i)).toBe(seventeen[i]);
  });
  it('ne consomme aucun tirage sans choix et applique les replis sans toucher à la valeur sauvegardée', () => {
    const draw = vi.fn();
    expect(randomHouseVariant([], draw)).toBe('house.png');
    expect(randomHouseVariant(['house-7.png'], draw)).toBe('house-7.png'); expect(draw).not.toHaveBeenCalled();
    expect(houseVariantFallback('house-5.png', names)).toBe('house-5.png');
    expect(houseVariantFallback('house-500.png', names)).toBe('house.png');
    expect(houseVariantFallback('house.png', ['house-2.png'])).toBe('house-2.png');
    expect(houseVariantFallback('house-5.png', [])).toBeUndefined();
  });
  it('choisit une fois à la construction, conserve coût/capacité et ignore le hasard du gameplay', () => {
    const sim = new Simulation(initialState(17)); sim.setHouseVariants(names);
    const before = structuredClone(sim.state), capacity = sim.capacity;
    const random = vi.spyOn(Math, 'random').mockImplementation(() => { throw Error('gameplay PRNG'); });
    try {
      expect(sim.build('house', 15, 22)).toBeNull();
      expect(sim.build('house', 18, 18)).not.toBeNull(); // Impossible, ne construit rien.
    } finally { random.mockRestore(); }
    const house = sim.state.buildings.at(-1)!;
    expect(names).toContain(house.houseVariant);
    expect(sim.state.gold).toBe(before.gold - 40); expect(sim.capacity).toBe(capacity + 4);
    expect(sim.state.deposits).toEqual(before.deposits);
    const stored = house.houseVariant;
    sim.setHouseVariants([...names, 'house-16.png']);
    for (let i = 0; i < 100; i++) sim.step(.1);
    expect(house.houseVariant).toBe(stored);
    const data = new Map<string,string>(), storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
    expect(saveGame(storage, sim.state)).toBe(true);
    expect(loadGame(storage).state).toEqual(sim.state);
    expect(loadGame(storage).state!.buildings.at(-1)!.houseVariant).toBe(stored);
  });
  it('migre les maisons anciennes de façon déterministe sans toucher aux autres données', () => {
    const sim = new Simulation(initialState(73)); expect(sim.build('house', 15, 22)).toBeNull();
    const data = structuredClone(sim.state), house = data.buildings.at(-1)!; delete house.houseVariant;
    const raw = JSON.stringify(data), a = decodeSave(raw, names)!, b = decodeSave(raw, names)!;
    expect(a).toEqual(b);
    expect(a.buildings.at(-1)!.houseVariant).toBe(legacyHouseVariant(73, house, names));
    const stripped = structuredClone(a); delete stripped.buildings.at(-1)!.houseVariant; expect(stripped).toEqual(data);
    expect(decodeSave(JSON.stringify(a), [...names, 'house-16.png'])).toEqual(a);
    const choices = new Set(Array.from({ length: 100 }, (_, id) => legacyHouseVariant(73, { id, x: 15, y: 22 }, names)));
    expect(choices.size).toBeGreaterThan(10);
    const older = { ...data, version: 3 }; delete (older as any).conveyors;
    expect(decodeSave(JSON.stringify(older), names)!.buildings.at(-1)!.houseVariant).toBe(a.buildings.at(-1)!.houseVariant);
  });
  it('conserve les noms temporairement absents et répare uniquement les métadonnées invalides', () => {
    const sim = new Simulation(initialState(4)); sim.build('house', 15, 22);
    const house = sim.state.buildings.at(-1)!; house.houseVariant = 'house-999.png';
    expect(decodeSave(JSON.stringify(sim.state), [])!.buildings.at(-1)!.houseVariant).toBe('house-999.png');
    for (const invalid of ['../house.png', '/assets/buildings/house.png', 'house-0.png', '', null, 2]) {
      expect(isHouseVariant(invalid)).toBe(false); (house as any).houseVariant = invalid;
      expect(isHouseVariant(decodeSave(JSON.stringify(sim.state), names)!.buildings.at(-1)!.houseVariant)).toBe(true);
    }
  });
});
