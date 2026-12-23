import { CONFIG as C } from './config';
import { Simulation, contains, walkable, createDeposits, perimeter, reachable, type State } from './model';
export const SAVE_KEY = 'villaze-v01';
export interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void }
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
const integer = (n: unknown): n is number => finite(n) && Number.isSafeInteger(n);
export function decodeSave(raw: string): State | null {
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.version === 1 && Array.isArray(parsed.buildings) && Array.isArray(parsed.villagers)) {
      parsed.version = 2; parsed.iron = 0;
      parsed.deposits = createDeposits(parsed.buildings, parsed.villagers);
      for (const v of parsed.villagers) { v.cargoType = 'wheat'; v.path = []; }
    }
    if (parsed?.version === 2 && Array.isArray(parsed.villagers)) {
      parsed.version = 3; parsed.shortage = false; parsed.famineClock = 0; parsed.deathClock = 0; parsed.rescueClock = 0; parsed.lostCargo = { wheat: 0, iron: 0 };
      for (const v of parsed.villagers) v.kind = 'human';
    }
    if (parsed?.version === 3 && parsed.seed === undefined) parsed.seed = 0;
    if (parsed?.version === 3 && Array.isArray(parsed.villagers)) {
      const hallId = parsed.buildings?.find((b: {type: string}) => b.type === 'hall')?.id;
      for (const v of parsed.villagers) {
        if (v.deliveryId === undefined) v.deliveryId = v.cargo ? hallId : null;
        if (v.problem === undefined) v.problem = null;
      }
    }
    const s: State = parsed;
    if (!s || s.version !== 3 || !integer(s.gold) || !integer(s.wheat) || !integer(s.iron) || !integer(s.nextId) || typeof s.autoBirth !== 'boolean') return null;
    if (!integer(s.seed) || s.seed > 0xffffffff || typeof s.shortage !== 'boolean' || ![s.famineClock, s.deathClock, s.rescueClock].every(finite) || s.rescueClock > C.rescueSeconds || !s.lostCargo || !integer(s.lostCargo.wheat) || !integer(s.lostCargo.iron)) return null;
    if (![s.birthClock, s.foodClock, s.taxClock].every(finite) || s.birthClock > C.birthSeconds || s.foodClock >= C.foodSeconds || s.taxClock >= C.taxSeconds) return null;
    if (!Array.isArray(s.buildings) || !s.buildings.length || s.buildings.length > C.mapSize ** 2 || !Array.isArray(s.villagers)) return null;
    const warehouses = s.buildings.filter(b => b?.type === 'warehouse').sort((a,b) => a.id - b.id);
    let nextNumber = Math.max(0, ...warehouses.map(b => b.warehouseNumber ?? 0)) + 1;
    for (const b of warehouses) if (b.warehouseNumber === undefined) b.warehouseNumber = nextNumber++;
    if (s.nextWarehouseNumber === undefined) s.nextWarehouseNumber = nextNumber;
    if (!integer(s.nextWarehouseNumber) || s.nextWarehouseNumber < nextNumber) return null;
    const warehouseNumbers = new Set<number>();
    const ids = new Set<number>();
    for (const b of s.buildings) {
      if (!b || !['hall', 'house', 'field', 'drill', 'warehouse'].includes(b.type) || !integer(b.x) || !integer(b.y) || !integer(b.id) || ids.has(b.id)) return null;
      ids.add(b.id);
      if (b.type === 'drill' && (!integer(b.stock) || b.stock > C.drillStorage || !finite(b.productionClock) || b.productionClock >= C.drillSeconds)) return null;
      if (b.type === 'warehouse' && (!b.inventory || !integer(b.inventory.wheat) || !integer(b.inventory.iron) || b.inventory.wheat + b.inventory.iron > C.warehouseCapacity)) return null;
      if (b.type === 'warehouse') {
        if (!integer(b.warehouseNumber) || b.warehouseNumber < 1 || warehouseNumbers.has(b.warehouseNumber)) return null;
        warehouseNumbers.add(b.warehouseNumber);
      }
      const d = C.buildings[b.type];
      if (b.x + d.width > C.mapSize || b.y + d.height > C.mapSize) return null;
      for (let x = b.x; x < b.x + d.width; x++) for (let y = b.y; y < b.y + d.height; y++) {
        if (s.buildings.some(other => other !== b && contains(other, { x, y }))) return null;
      }
    }
    if (s.buildings.filter(b => b.type === 'hall').length !== 1 || s.villagers.filter(v => v.kind === 'human').length > new Simulation(s).capacity) return null;
    if (!Array.isArray(s.deposits) || s.deposits.length !== C.depositPositions.length) return null;
    for (const d of s.deposits) {
      if (!d || d.type !== 'deposit' || !Number.isSafeInteger(d.id) || d.id >= 0 || ids.has(d.id) || !integer(d.x) || !integer(d.y) || d.x >= C.mapSize || d.y >= C.mapSize) return null;
      if (s.buildings.some(b => contains(b, d) && b.type !== 'drill') || s.deposits.some(other => other !== d && other.x === d.x && other.y === d.y)) return null;
      ids.add(d.id);
    }
    if (s.buildings.some(b => b.type === 'drill' && !s.deposits.some(d => d.x === b.x && d.y === b.y))) return null;
    const simulation = new Simulation(s), sites = simulation.sites;
    const access = perimeter(simulation.hall, sites);
    if (!access.length) return null;
    const canReach = reachable(access[0], sites);
    if (sites.some(b => !perimeter(b, sites).some(canReach))) return null;
    for (const b of [...s.buildings, ...s.deposits]) if (b.destinationId !== undefined && !s.buildings.some(d => d.id === b.destinationId && ['hall', 'warehouse'].includes(d.type))) return null;
    for (const v of s.villagers) {
      if (!v || !['human', 'robot'].includes(v.kind) || !integer(v.id) || ids.has(v.id) || !finite(v.x) || !finite(v.y) || v.x >= C.mapSize || v.y >= C.mapSize || !['idle', 'outbound', 'working', 'returning'].includes(v.phase)) return null;
      ids.add(v.id);
      if (![null, 'full', 'unreachable'].includes(v.problem) || v.deliveryId !== null && !s.buildings.some(b => b.id === v.deliveryId && ['hall', 'warehouse'].includes(b.type))) return null;
      if (![v.work, v.idle].every(finite) || v.work > C.harvestSeconds || !integer(v.cargo) || v.cargo > Math.max(3, C.transportCapacity) || !['wheat', 'iron'].includes(v.cargoType)) return null;
      if (v.fieldId !== null && !sites.some(b => ['field', 'deposit', 'drill', 'warehouse'].includes(b.type) && b.id === v.fieldId)) return null;
      if ((v.phase === 'working' || v.phase === 'outbound') && v.fieldId === null) return null;
      if (!Array.isArray(v.path) || v.path.length > C.mapSize ** 2 || !walkable({ x: Math.round(v.x), y: Math.round(v.y) }, sites)) return null;
      for (const p of v.path) if (!p || !integer(p.x) || !integer(p.y) || !walkable(p, sites)) return null;
    }
    if ([...ids].some(id => id >= s.nextId) || sites.some(b => s.villagers.filter(v => v.fieldId === b.id).length > simulation.workerLimit(b))) return null;
    return s;
  } catch { return null; }
}
export function loadGame(storage: StorageLike): { state: State | null; warning: string } {
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return { state: null, warning: '' };
    const state = decodeSave(raw);
    return { state, warning: state ? '' : 'Sauvegarde incompatible ou endommagée : nouvelle partie.' };
  } catch { return { state: null, warning: 'LocalStorage indisponible : la partie ne pourra pas être sauvegardée.' }; }
}
export function saveGame(storage: StorageLike, state: State): boolean {
  try { storage.setItem(SAVE_KEY, JSON.stringify(state)); return true; } catch { return false; }
}
