import { CONFIG as C } from './config';
import type { Building, Point } from './model';

/** Independent random stream: terrain, cosmetics and simulation cannot perturb deposits. */
export function depositRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ state >>> 15, 1 | state);
    t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export const hallCenter: Point = { x: 19, y: 19 };
export function edgeDistance(direction: Point): number {
  return Math.min(direction.x > 0 ? (C.mapSize - 1 - hallCenter.x) / direction.x : direction.x < 0 ? -hallCenter.x / direction.x : Infinity,
    direction.y > 0 ? (C.mapSize - 1 - hallCenter.y) / direction.y : direction.y < 0 ? -hallCenter.y / direction.y : Infinity);
}
export function goldEdgeRatio(p: Point): number {
  const dx = p.x - hallCenter.x, dy = p.y - hallCenter.y, distance = Math.hypot(dx, dy);
  return distance / edgeDistance({ x: dx / distance, y: dy / distance });
}
export function generateDeposits(seed: number, attempts: number = C.mining.attempts): Building[] {
  const random = depositRandom(seed), rules = C.mining, deposits: Building[] = [];
  const distance = (p: Point) => Math.hypot(p.x - hallCenter.x, p.y - hallCenter.y);
  const valid = (p: Point) => p.x >= rules.edgeMargin && p.y >= rules.edgeMargin && p.x < C.mapSize - rules.edgeMargin && p.y < C.mapSize - rules.edgeMargin &&
    distance(p) >= rules.starterDistance[0] && deposits.every(d => Math.hypot(d.x - p.x, d.y - p.y) >= rules.minimumSpacing);
  const add = (p: Point, ore: 'iron' | 'gold') => deposits.push({ ...p, id: -deposits.length - 1, type: 'deposit', ore, shapeSeed: Math.floor(random() * 4294967296) });
  // Deterministic shuffled exhaustive fallback, with exactly the same constraints.
  const fallback = (accept: (p: Point) => boolean): Point | undefined => {
    const offset = Math.floor(random() * C.mapSize ** 2);
    // 7919 is coprime to the 10000 cells; every cell is visited once.
    for (let i = 0; i < C.mapSize ** 2; i++) {
      const key = (offset + i * 7919) % (C.mapSize ** 2), p = { x: key % C.mapSize, y: Math.floor(key / C.mapSize) };
      if (valid(p) && accept(p)) return p;
    }
  };
  const place = (ore: 'iron' | 'gold', candidate: () => Point, accept: (p: Point) => boolean) => {
    for (let i = 0; i < attempts; i++) {
      const p = candidate(); if (valid(p) && accept(p)) { add(p, ore); return; }
    }
    const p = fallback(accept);
    if (!p) throw new Error(`Impossible de placer le gisement ${ore} : configuration minière trop restrictive.`);
    add(p, ore);
  };
  const radial = (radius: number, angle: number): Point => ({ x: Math.round(hallCenter.x + Math.cos(angle) * radius), y: Math.round(hallCenter.y + Math.sin(angle) * radius) });
  place('iron', () => radial(rules.starterDistance[0] + random() * (rules.starterDistance[1] - rules.starterDistance[0]), random() * Math.PI * 2), p => distance(p) <= rules.starterDistance[1]);
  // Reserve the distant objective before scattering the remaining iron.
  place('gold', () => {
    const angle = random() * Math.PI * 2, direction = { x: Math.cos(angle), y: Math.sin(angle) };
    const ratio = rules.goldTargetEdgeRatio[0] + random() * (rules.goldTargetEdgeRatio[1] - rules.goldTargetEdgeRatio[0]);
    return radial(edgeDistance(direction) * ratio, angle);
  }, p => distance(p) >= rules.goldMinimumDistance && goldEdgeRatio(p) >= rules.goldMinimumEdgeRatio);
  for (let i = 1; i < rules.ironCount; i++) place('iron', () => ({ x: Math.floor(random() * C.mapSize), y: Math.floor(random() * C.mapSize) }), () => true);
  return [...deposits.filter(d => d.ore === 'iron'), ...deposits.filter(d => d.ore === 'gold')];
}

/** Local pixel rock clusters; footprint stays one tile, as in previous saves. */
export function depositRocks(seed: number): { x: number; y: number; radius: number; cut: number }[] {
  const random = depositRandom(seed), rules = C.mining;
  const count = rules.rockCount[0] + Math.floor(random() * (rules.rockCount[1] - rules.rockCount[0] + 1));
  return Array.from({ length: count }, () => ({
    x: 8 + Math.floor(random() * 16), y: 9 + Math.floor(random() * 14),
    radius: rules.rockRadius[0] + Math.floor(random() * (rules.rockRadius[1] - rules.rockRadius[0] + 1)), cut: 1 + Math.floor(random() * 3),
  })).sort((a, b) => a.y - b.y);
}
