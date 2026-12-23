import { describe, expect, it } from 'vitest';
import { CONFIG as C } from './config';
import { Simulation, initialState, findPath, perimeter, reachable } from './model';
import { decodeSave } from './storage';
import { wheelZoom } from './zoom';
describe('carte, génération et zoom', () => {
  it('agrandit à 100 cases et permet les constructions au-delà de l’ancienne carte', () => {
    const s = new Simulation(initialState(1)); expect(C.mapSize).toBe(100); expect(C.tile).toBe(32);
    expect(s.build('house', 80, 80)).toBeNull(); expect(s.build('house', 99, 99)).not.toBeNull();
  });
  it('reproduit une carte pour une seed et varie les positions pour d’autres seeds', () => {
    expect(initialState(7).deposits).toEqual(initialState(7).deposits);
    expect(initialState(7).deposits).not.toEqual(initialState(8).deposits);
    for (let seed = 0; seed < 30; seed++) {
      const s = new Simulation(initialState(seed)), canReach = reachable(perimeter(s.hall, s.sites)[0], s.sites);
      expect(s.state.deposits).toHaveLength(3);
      s.state.deposits.forEach((d, i) => {
        expect(perimeter(d, s.sites).some(canReach)).toBe(true);
        const distance = Math.abs(d.x - s.hall.x) + Math.abs(d.y - s.hall.y);
        expect(distance).toBeGreaterThanOrEqual(C.depositDistances[i][0]);
        expect(distance).toBeLessThanOrEqual(C.depositDistances[i][1]);
      });
    }
  });
  it('ne régénère pas les gisements lors d’une restauration ou migration V0.2', () => {
    const s = new Simulation(initialState(17)); const saved = decodeSave(JSON.stringify(s.state))!;
    expect(saved.deposits).toEqual(s.state.deposits); expect(saved.seed).toBe(17);
    const old = JSON.parse(JSON.stringify(s.state)); old.version = 2; delete old.seed;
    const migrated = decodeSave(JSON.stringify(old))!;
    expect(migrated.deposits).toEqual(old.deposits); expect(migrated.buildings).toEqual(old.buildings); expect(migrated.seed).toBe(0);
  });
  it('trouve un trajet jusqu’à l’autre bout de la carte sans franchir les bâtiments', () => {
    const s = new Simulation(initialState(1)); const path = findPath({ x: 0, y: 0 }, [{ x: 99, y: 99 }], s.sites)!;
    expect(path).toHaveLength(198); expect(path.at(-1)).toEqual({ x: 99, y: 99 });
  });
  it('borne les valeurs de zoom et suit le sens de la molette', () => {
    expect(wheelZoom(1, -100)).toBeGreaterThan(1); expect(wheelZoom(1, 100)).toBeLessThan(1);
    expect(wheelZoom(1, -100000)).toBe(C.zoomMax); expect(wheelZoom(1, 100000)).toBe(C.zoomMin);
  });
  it('mesure les chemins et placements sur 10 000 cases', () => {
    const s = new Simulation(initialState(1)), samples: number[] = [];
    for (let i = 0; i < 100; i++) {
      const start = performance.now(); findPath({ x: 0, y: 0 }, [{ x: 99, y: 99 }], s.sites); samples.push(performance.now() - start);
    }
    samples.sort((a,b) => a-b);
    const start = performance.now(); for (let i = 0; i < 100; i++) s.placementError('house', 80, 80);
    console.info(`100x100: chemin médian=${samples[50].toFixed(2)}ms, p95=${samples[95].toFixed(2)}ms; placement moyen=${((performance.now()-start)/100).toFixed(2)}ms`);
    expect(samples[95]).toBeLessThan(1000);
  });
});
