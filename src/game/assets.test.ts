import { describe, expect, it, vi } from 'vitest';
import { ASSETS, assetPath, buildingAsset, workerAsset, hasStaticFrame, fitSize, type AssetId } from './asset-catalog';
import { terrainVariants } from './terrain';
import { CONFIG as C } from './config';
import { TERRAIN } from './terrain-catalog';
import { initialState } from './model';

describe('contrat des sprites facultatifs', () => {
  it('conserve les chemins et utilise la compatibilité uniquement si le chemin principal manque', () => {
    const primary = '/assets/buildings/town-hall.png', legacy = '/assets/terrain/town-hall.png';
    expect(assetPath('hall', new Set([legacy]))).toBe(legacy);
    expect(assetPath('hall', new Set([primary, legacy]))).toBe(primary);
    expect(assetPath('house', new Set())).toBeUndefined();
    expect(assetPath('grass', new Set(['/assets/terrain/ground.png']))).toBeUndefined();
    for (const asset of Object.values(ASSETS)) for (const path of asset.paths) expect(path).toMatch(/^\/assets\/.+\.png$/);
  });
  it('ne déforme pas les proportions et n’extrait une image que pour une planche documentée', () => {
    expect(fitSize(96, 96, 96, 96)).toEqual({width:96,height:96});
    expect(fitSize(128, 64, 64, 64)).toEqual({width:64,height:32});
    expect(hasStaticFrame('humanIdle', 32, 128)).toBe(true);
    expect(hasStaticFrame('humanIdle', 32, 32)).toBe(false);
    expect(hasStaticFrame('human', 32, 128)).toBe(false);
    expect(hasStaticFrame('drillActive', 128, 32)).toBe(true);
  });
  it('préserve les replis par entité avec des assets partiels', () => {
    const exists = (...ids: AssetId[]) => (id: AssetId) => ids.includes(id);
    const hall = initialState(1).buildings[0];
    expect(buildingAsset(hall, exists())).toBeUndefined(); expect(buildingAsset(hall, exists('hall'))).toBe('hall');
    const drill = { ...hall, type:'drill' as const, stock:0 };
    expect(buildingAsset(drill, exists('drill','drillActive'))).toBe('drillActive');
    drill.stock=C.drillStorage; expect(buildingAsset(drill, exists('drill','drillActive'))).toBe('drill');
    const robot = initialState(1).villagers[0];
    expect(workerAsset(robot, exists('human'))).toBeUndefined();
    expect(workerAsset(robot, exists('robotWalk'))).toBe('robotWalk');
    expect(workerAsset(robot, exists('robot','robotWalk'))).toBe('robot');
    robot.kind='human'; robot.cargo=1; robot.cargoType='iron';
    expect(workerAsset(robot, exists('humanIdle','humanIron'))).toBe('humanIron');
  });
});
describe('terrain déterministe et décoratif', () => {
  it('respecte les poids et varie selon la seed sans utiliser le hasard du gameplay', () => {
    const random=vi.spyOn(Math,'random'); const state = initialState(21), snapshot=JSON.stringify(state);
    const first=terrainVariants(state.seed);
    expect(random).not.toHaveBeenCalled(); random.mockRestore();
    expect(first).toHaveLength(100); expect(first.every(row=>row.length===100)).toBe(true);
    expect(first).toEqual(terrainVariants(state.seed)); expect(first).not.toEqual(terrainVariants(22));
    const frequencies=Array(8).fill(0); first.flat().forEach(index=>frequencies[index]++);
    TERRAIN.forEach((entry,i)=>expect(Math.abs(frequencies[i]/10000-entry.share)).toBeLessThan(.001));
    expect(JSON.stringify(state)).toBe(snapshot);
  });
});
