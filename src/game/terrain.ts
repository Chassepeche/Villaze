import { CONFIG as C } from './config';
export function terrainVariants(seed: number, width = C.mapSize, height = C.mapSize): number[][] {
  let state = seed >>> 0;
  const total = C.terrainWeights.reduce((sum, weight) => sum + weight, 0);
  return Array.from({ length: height }, () => Array.from({ length: width }, () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    let roll = state / 0x100000000 * total;
    for (let index = 0; index < C.terrainWeights.length; index++) {
      roll -= C.terrainWeights[index];
      if (roll < 0) return index;
    }
    return 0;
  }));
}
