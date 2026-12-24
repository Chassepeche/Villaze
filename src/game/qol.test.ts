import { describe, expect, it } from 'vitest';
import { Simulation, initialState } from './model';
import { decodeSave } from './storage';
import { WorkerInterpolation } from './interpolation';
import { buildingLabel } from './labels';
import { UI_KEY, loadGridPreference, saveGridPreference } from './preferences';

describe('identifiants permanents des entrepôts', () => {
  it('attribue des numéros indépendants des autres bâtiments et conserve noms et destinations', () => {
    const s = new Simulation(initialState(1)); s.state.gold = 1000;
    s.build('warehouse', 26, 22); s.build('house', 29, 22); s.build('warehouse', 32, 22);
    const warehouses = s.state.buildings.filter(b => b.type === 'warehouse');
    expect(warehouses.map(b => b.warehouseNumber)).toEqual([1, 2]);
    expect(buildingLabel(warehouses[0])).toBe('Entrepôt #1 (26, 22)');
    s.build('field', 23, 19); s.setDestination(s.state.buildings.at(-1)!.id, warehouses[1].id);
    expect(decodeSave(JSON.stringify(s.state))).toEqual(s.state);
    expect(s.build('warehouse', 26, 22)).not.toBeNull(); expect(s.state.nextWarehouseNumber).toBe(3);
  });
  it('migre une V0.3 dans l’ordre de création et ne renumérote plus les entrepôts', () => {
    const s = new Simulation(initialState(1)); s.state.gold = 1000;
    s.build('warehouse', 26, 22); s.build('warehouse', 29, 22);
    const old = JSON.parse(JSON.stringify(s.state)); delete old.nextWarehouseNumber;
    old.buildings.reverse(); for (const b of old.buildings) delete b.warehouseNumber;
    const restored = decodeSave(JSON.stringify(old))!;
    expect(restored).not.toBeNull();
    expect(restored.buildings.filter(b => b.type === 'warehouse').map(b => b.warehouseNumber)).toEqual([2, 1]);
    const copy = new Simulation(restored);
    const first = copy.state.buildings.find(b => b.warehouseNumber === 1)!;
    copy.state.buildings = copy.state.buildings.filter(b => b !== first);
    expect(copy.build('warehouse', 32, 22)).toBeNull(); expect(copy.state.buildings.at(-1)!.warehouseNumber).toBe(3);
    expect(decodeSave(JSON.stringify(copy.state))).toEqual(copy.state);
  });
  it('refuse les numéros dupliqués, invalides ou un compteur permettant leur réutilisation', () => {
    const s = new Simulation(initialState(1)); s.state.gold = 1000; s.build('warehouse', 26, 22); s.build('warehouse', 29, 22);
    const last = s.state.buildings.at(-1)!;
    for (const value of [0, -1, 1, 1.5]) { last.warehouseNumber = value; expect(decodeSave(JSON.stringify(s.state))).toBeNull(); }
    last.warehouseNumber = 2; s.state.nextWarehouseNumber = 2; expect(decodeSave(JSON.stringify(s.state))).toBeNull();
  });
});
describe('interpolation visuelle des travailleurs', () => {
  it('lisse deux positions sans avancer le gameplay ou modifier la sauvegarde', () => {
    const s = new Simulation(initialState(1)), interpolation = new WorkerInterpolation();
    s.build('field', 23, 19); s.assign(s.state.buildings.at(-1)!.id);
    const v = s.state.villagers[0], before = { x: v.x, y: v.y };
    interpolation.capture(s.state.villagers); s.step(0.1);
    const saved = JSON.stringify(s.state);
    expect(interpolation.position(v, 0)).toEqual(before);
    const halfway = interpolation.position(v, 0.5);
    expect(halfway).toEqual({ x: (before.x+v.x)/2, y: (before.y+v.y)/2 });
    expect(interpolation.position(v, 1)).toEqual({ x: v.x, y: v.y });
    expect(JSON.stringify(s.state)).toBe(saved);
    interpolation.reset(); expect(interpolation.position(v, 0)).toEqual({ x: v.x, y: v.y });
  });
  it('gère arrivées, décès et remise à zéro sans reprendre une ancienne position', () => {
    const s = new Simulation(initialState(1)), interpolation = new WorkerInterpolation();
    const worker = s.state.villagers[0]; interpolation.capture([worker]); worker.x += 0.25;
    expect(interpolation.position(worker, 0.5).x).toBe(worker.x - 0.125);
    interpolation.capture([]);
    const replacement = { ...worker, x: 30, y: 30 };
    expect(interpolation.position(replacement, 0)).toEqual({ x: 30, y: 30 });
    expect(interpolation.position(replacement, -1)).toEqual({ x: 30, y: 30 });
  });
});
describe('préférence de quadrillage', () => {
  it('charge et conserve la préférence indépendamment de la partie', () => {
    const map = new Map<string,string>(); const storage = { getItem: (key:string)=>map.get(key)??null, setItem: (key:string,value:string)=>{map.set(key,value);} };
    expect(loadGridPreference(storage)).toBe(false); expect(saveGridPreference(storage,false)).toBe(true); expect(loadGridPreference(storage)).toBe(false);
    expect(saveGridPreference(storage,true)).toBe(true); expect(loadGridPreference(storage)).toBe(true);
    storage.setItem(UI_KEY, '{'); expect(loadGridPreference(storage)).toBe(false);
  });
  it('tolère un stockage refusé et ne fait pas planter le jeu', () => {
    const storage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
    expect(loadGridPreference(storage)).toBe(false); expect(saveGridPreference(storage,false)).toBe(false);
  });
});
