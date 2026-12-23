import { EconomyRates } from './rates';
import { CONFIG as C, type BuildingType, type Buildable } from './config';
export interface Point { x: number; y: number }
export interface Building extends Point { id: number; type: BuildingType; warehouseNumber?: number; stock?: number; productionClock?: number; inventory?: { wheat: number; iron: number }; destinationId?: number }
export interface Villager extends Point {
  deliveryId: number | null; problem: 'full' | 'unreachable' | null;
  kind: 'robot' | 'human';
  cargoType: 'wheat' | 'iron';
  id: number; fieldId: number | null; phase: 'idle' | 'outbound' | 'working' | 'returning';
  path: Point[]; work: number; cargo: number; idle: number;
}
export interface State {
  version: 3; seed: number; shortage: boolean; famineClock: number; deathClock: number; rescueClock: number; lostCargo: { wheat: number; iron: number }; gold: number; wheat: number; iron: number; deposits: Building[]; buildings: Building[]; villagers: Villager[];
  nextWarehouseNumber: number; nextId: number; autoBirth: boolean; birthClock: number; foodClock: number; taxClock: number;
}
export function initialState(seed = Math.floor(Math.random() * 0x100000000)): State {
  return { version: 3, seed, shortage: false, famineClock: 0, deathClock: 0, rescueClock: 0, lostCargo: { wheat: 0, iron: 0 }, iron: 0, deposits: createDeposits([{ id: 1, type: 'hall', x: 18, y: 18 }], [{ x: 18, y: 21 }], seed), gold: C.startingGold, wheat: C.startingWheat,
    buildings: [{ id: 1, type: 'hall', x: 18, y: 18 }],
    villagers: Array.from({ length: C.startingPopulation }, (_, i) => ({
      deliveryId: null, problem: null, kind: 'robot', cargoType: 'wheat', id: i + 2, x: 18 + i, y: 21, fieldId: null, phase: 'idle', path: [], work: 0, cargo: 0, idle: i,
    })), nextWarehouseNumber: 1, nextId: 4, autoBirth: false, birthClock: 0, foodClock: 0, taxClock: 0 };
}
export function createDeposits(buildings: Building[], villagers: Point[] = [], seed?: number): Building[] {
  const deposits: Building[] = [];
  const hall = buildings.find(b => b.type === 'hall');
  let randomState = seed ?? 0;
  const random = () => { randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0; return randomState / 0x100000000; };
  for (const [index, preferred] of C.depositPositions.entries()) {
    const [min, max] = C.depositDistances[index];
    const generated = seed === undefined ? [preferred] : Array.from({ length: 1000 }, () => [Math.floor(random() * C.mapSize), Math.floor(random() * C.mapSize)]).filter(([x, y]) => {
      const distance = Math.abs(x - (hall?.x ?? 18)) + Math.abs(y - (hall?.y ?? 18));
      return distance >= min && distance <= max;
    });
    const candidates = [...generated, ...Array.from({ length: C.mapSize ** 2 }, (_, i) => [i % C.mapSize, Math.floor(i / C.mapSize)])];
    for (const [x, y] of candidates) {
      const deposit: Building = { id: -index - 1, type: 'deposit', x, y };
      if (!walkable(deposit, [...buildings, ...deposits]) || villagers.some(v => Math.abs(v.x - x) < 1 && Math.abs(v.y - y) < 1)) continue;
      const sites = [...buildings, ...deposits, deposit];
      const access = hall ? perimeter(hall, sites) : [{ x: 18, y: 21 }];
      if (!access.length) continue;
      const canReach = reachable(access[0], sites);
      if (sites.some(b => !perimeter(b, sites).some(canReach)) || villagers.some(v => !canReach(v))) continue;
      deposits.push(deposit); break;
    }
  }
  return deposits;
}
export function contains(b: Building, p: Point): boolean {
  const d = C.buildings[b.type];
  return p.x >= b.x && p.y >= b.y && p.x < b.x + d.width && p.y < b.y + d.height;
}
export function walkable(p: Point, buildings: Building[]): boolean {
  return p.x >= 0 && p.y >= 0 && p.x < C.mapSize && p.y < C.mapSize && !buildings.some(b => contains(b, p));
}
export function perimeter(b: Building, buildings: Building[]): Point[] {
  const d = C.buildings[b.type], result: Point[] = [];
  for (let x = b.x; x < b.x + d.width; x++) result.push({ x, y: b.y - 1 }, { x, y: b.y + d.height });
  for (let y = b.y; y < b.y + d.height; y++) result.push({ x: b.x - 1, y }, { x: b.x + d.width, y });
  return result.filter(p => walkable(p, buildings));
}
function searchGrid(start: Point, buildings: Building[], goals?: Set<number>): { parents: Int32Array; found: number } {
  const size = C.mapSize, cells = size * size;
  const blocked = new Uint8Array(cells), parents = new Int32Array(cells).fill(-2), queue = new Int32Array(cells);
  for (const b of buildings) {
    const d = C.buildings[b.type];
    for (let y = b.y; y < b.y + d.height; y++) for (let x = b.x; x < b.x + d.width; x++) blocked[y * size + x] = 1;
  }
  const x = Math.round(start.x), y = Math.round(start.y), origin = y * size + x;
  if (x < 0 || y < 0 || x >= size || y >= size || blocked[origin]) return { parents, found: -1 };
  queue[0] = origin; parents[origin] = -1; let tail = 1;
  for (let head = 0; head < tail; head++) {
    const cell = queue[head];
    if (goals?.has(cell)) return { parents, found: cell };
    const cx = cell % size, cy = Math.floor(cell / size);
    for (const n of [cx < size - 1 ? cell + 1 : -1, cx > 0 ? cell - 1 : -1, cy < size - 1 ? cell + size : -1, cy > 0 ? cell - size : -1]) {
      if (n >= 0 && !blocked[n] && parents[n] === -2) { parents[n] = cell; queue[tail++] = n; }
    }
  }
  return { parents, found: -1 };
}
export function reachable(start: Point, buildings: Building[]): (p: Point) => boolean {
  const { parents } = searchGrid(start, buildings);
  return p => {
    const x = Math.round(p.x), y = Math.round(p.y);
    return x >= 0 && y >= 0 && x < C.mapSize && y < C.mapSize && parents[y * C.mapSize + x] !== -2;
  };
}
export function findPath(start: Point, goals: Point[], buildings: Building[]): Point[] | null {
  const origin = { x: Math.round(start.x), y: Math.round(start.y) };
  if (walkable(origin, buildings) && goals.some(p => p.x === origin.x && p.y === origin.y)) return [];
  const { parents, found } = searchGrid(start, buildings, new Set(goals.map(p => p.y * C.mapSize + p.x)));
  if (found < 0) return null;
  const path: Point[] = [];
  for (let cell = found; parents[cell] !== -1; cell = parents[cell]) path.push({ x: cell % C.mapSize, y: Math.floor(cell / C.mapSize) });
  return path.reverse();
}
export class Simulation {
  readonly rates = new EconomyRates();
  get sites(): Building[] { return [...this.state.buildings, ...this.state.deposits.filter(d => !this.state.buildings.some(b => b.type === 'drill' && b.x === d.x && b.y === d.y))]; }
  workerLimit(b: Building): number { return b.type === 'warehouse' ? C.warehouseWorkers : b.type === 'drill' ? C.transporterLimit : b.type === 'deposit' ? C.miningWorkers : C.fieldWorkers; }
  constructor(public state: State = initialState()) {}
  get hall(): Building { return this.state.buildings.find(b => b.type === 'hall')!; }
  get humans(): Villager[] { return this.state.villagers.filter(v => v.kind === 'human'); }
  get robots(): Villager[] { return this.state.villagers.filter(v => v.kind === 'robot'); }
  get capacity(): number { return C.hallCapacity + this.state.buildings.filter(b => b.type === 'house').length * C.houseCapacity; }
  get available(): Villager[] { return this.state.villagers.filter(v => v.fieldId === null); }
  workers(id: number): Villager[] { return this.state.villagers.filter(v => v.fieldId === id); }
  placementError(type: Buildable, x: number, y: number): string | null {
    const d = C.buildings[type], s = this.state;
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x + d.width > C.mapSize || y + d.height > C.mapSize) return 'Hors de la carte.';
    for (let xx = x; xx < x + d.width; xx++) for (let yy = y; yy < y + d.height; yy++) {
      if (!walkable({ x: xx, y: yy }, s.buildings)) return 'Un bâtiment occupe déjà ces cases.';
    }
    const deposit = s.deposits.find(p => p.x === x && p.y === y);
    if (type === 'drill' && !deposit) return 'La foreuse doit être construite sur un gisement.';
    if (type !== 'drill' && s.deposits.some(p => p.x >= x && p.x < x + d.width && p.y >= y && p.y < y + d.height)) return 'Un gisement occupe ces cases.';
    const candidate: Building = { id: s.nextId, type, x, y };
    if (s.villagers.some(v => contains(candidate, { x: Math.floor(v.x), y: Math.floor(v.y) }) || contains(candidate, { x: Math.ceil(v.x), y: Math.ceil(v.y) }))) return 'Un villageois occupe ces cases.';
    const buildings = [...this.sites.filter(b => b.id !== deposit?.id), candidate], access = perimeter(this.hall, buildings);
    if (!access.length) return 'Le passage vers un bâtiment serait bloqué.';
    const canReach = reachable(access[0], buildings);
    if (buildings.some(b => !perimeter(b, buildings).some(canReach)) || s.villagers.some(v => !canReach(v))) return 'Le passage vers un bâtiment serait bloqué.';
    if (s.gold < d.cost) return "Pas assez d’or.";
    if (type === 'drill' && s.iron < C.drillIronCost) return 'Pas assez de fer.';
    return null;
  }
  build(type: Buildable, x: number, y: number): string | null {
    const error = this.placementError(type, x, y); if (error) return error;
    this.state.gold -= C.buildings[type].cost;
    if (type === 'drill') {
      this.state.iron -= C.drillIronCost;
      const deposit = this.state.deposits.find(d => d.x === x && d.y === y)!;
      for (const v of [...this.workers(deposit.id)]) this.unassign(deposit.id);
    }
    this.state.buildings.push({ id: this.state.nextId++, type, x, y, ...(type === 'drill' ? { stock: 0, productionClock: 0, destinationId: this.state.deposits.find(d => d.x === x && d.y === y)?.destinationId } : {}), ...(type === 'warehouse' ? { inventory: { wheat: 0, iron: 0 }, warehouseNumber: this.state.nextWarehouseNumber++ } : {}) });
    for (const v of this.state.villagers) v.path = [];
    return null;
  }
  growthError(): string | null {
    if (this.humans.length >= this.capacity) return 'Capacité d’accueil atteinte.';
    if (this.state.shortage || this.state.wheat < C.birthFood) return 'Nourriture insuffisante pour accueillir un habitant.';
    return null;
  }
  spawn(): string | null {
    const error = this.growthError(); if (error) return error;
    const pos = perimeter(this.hall, this.sites)[0];
    if (!pos) return 'Accès à l’hôtel de ville bloqué.';
    this.state.wheat -= C.birthFood; this.rates.record('wheat', -C.birthFood);
    this.state.villagers.push({ ...pos, deliveryId: null, problem: null, kind: 'human', cargoType: 'wheat', id: this.state.nextId++, fieldId: null, phase: 'idle', path: [], work: 0, cargo: 0, idle: 0 });
    return null;
  }
  rescue(): string | null {
    if (this.state.villagers.length || this.state.rescueClock + 1e-8 < C.rescueSeconds) return 'Secours disponible après 60 secondes sans travailleur.';
    const pos = perimeter(this.hall, this.sites)[0];
    if (!pos) return 'Accès à l’hôtel de ville bloqué.';
    this.state.villagers.push({ ...pos, id: this.state.nextId++, deliveryId: null, problem: null, kind: 'robot', cargoType: 'wheat', fieldId: null, phase: 'idle', path: [], work: 0, cargo: 0, idle: 0 });
    this.state.rescueClock = 0;
    return null;
  }
  assign(fieldId: number): boolean {
    const field = this.sites.find(b => b.id === fieldId && ['field', 'deposit', 'drill', 'warehouse'].includes(b.type));
    const v = this.available.find(v => v.cargo === 0);
    if (!field || !v || this.workers(fieldId).length >= this.workerLimit(field)) return false;
    v.fieldId = fieldId; v.phase = 'outbound'; v.path = []; v.work = 0; v.problem = null; return true;
  }
  unassign(fieldId: number): boolean {
    const v = this.workers(fieldId).at(-1); if (!v) return false;
    v.fieldId = null; v.problem = null; v.work = 0; v.path = []; v.phase = v.cargo ? 'returning' : 'idle'; return true;
  }
  setDestination(siteId: number, destinationId: number): boolean {
    const site = this.sites.find(b => b.id === siteId && ['field', 'deposit', 'drill'].includes(b.type));
    const destination = this.state.buildings.find(b => b.id === destinationId && ['hall', 'warehouse'].includes(b.type));
    if (!site || !destination) return false;
    site.destinationId = destination.id;
    return true;
  }
  private startDelivery(v: Villager, source: Building): void {
    v.deliveryId = source.type === 'warehouse' ? this.hall.id : source.destinationId ?? this.hall.id;
    v.phase = 'returning'; v.path = []; v.problem = null;
  }
  private depositCargo(v: Villager, target: Building): void {
    if (target.type === 'warehouse') {
      const stock = target.inventory!;
      const amount = Math.min(v.cargo, C.warehouseCapacity - stock.wheat - stock.iron);
      stock[v.cargoType] += amount; v.cargo -= amount;
    } else {
      this.state[v.cargoType] += v.cargo;
      this.rates.record(v.cargoType, v.cargo); v.cargo = 0;
    }
    if (v.cargo) { v.problem = 'full'; return; }
    v.deliveryId = null; v.problem = null;
    v.phase = v.fieldId !== null ? 'outbound' : 'idle';
  }
  step(dt: number): void {
    const s = this.state;
    this.rates.advance(dt);
    s.foodClock += dt; s.taxClock += dt;
    while (s.foodClock >= C.foodSeconds) { s.foodClock -= C.foodSeconds; const need = this.humans.length * C.foodPerPerson; const eaten = Math.min(s.wheat, need); s.shortage = eaten < need; s.wheat -= eaten; this.rates.record('wheat', -eaten); }
    while (s.taxClock >= C.taxSeconds) { s.taxClock -= C.taxSeconds; const tax = this.humans.length * C.taxPerPerson; s.gold += tax; this.rates.record('gold', tax); }
    if (!this.humans.length || (s.shortage && s.wheat >= this.humans.length * C.foodPerPerson)) {
      s.shortage = false; s.famineClock = 0; s.deathClock = 0;
    }
    if (s.shortage) {
      const before = s.famineClock;
      s.famineClock += dt;
      if (s.famineClock + 1e-8 >= C.famineGrace) {
        s.deathClock += dt;
        if (s.deathClock + 1e-8 >= C.famineDeathSeconds || before + 1e-8 < C.famineGrace) {
          const victim = this.humans.at(-1);
          if (victim) {
            s.lostCargo[victim.cargoType] += victim.cargo;
            s.villagers = s.villagers.filter(v => v !== victim);
          }
          s.deathClock = 0;
        }
      }
    } else { s.famineClock = 0; s.deathClock = 0; }
    s.rescueClock = s.villagers.length ? 0 : Math.min(C.rescueSeconds, s.rescueClock + dt);
    if (s.autoBirth) {
      s.birthClock = Math.min(C.birthSeconds, s.birthClock + dt);
      if (s.birthClock >= C.birthSeconds && !this.spawn()) s.birthClock = 0;
    }
    for (const b of s.buildings.filter(b => b.type === 'drill')) {
      if (b.stock! >= C.drillStorage) continue;
      b.productionClock! += dt;
      while (b.productionClock! + 1e-8 >= C.drillSeconds && b.stock! < C.drillStorage) {
        b.productionClock = Math.max(0, b.productionClock! - C.drillSeconds); b.stock!++;
      }
      if (b.stock! >= C.drillStorage) b.productionClock = 0;
    }
    for (const v of s.villagers) this.updateVillager(v, dt);
  }
  private updateVillager(v: Villager, dt: number): void {
    const s = this.state, field = this.sites.find(b => b.id === v.fieldId);
    if (v.phase === 'working' && field) {
      if (field.type === 'warehouse') {
        const stock = field.inventory!, preferred = v.cargoType === 'wheat' ? 'iron' : 'wheat';
        const resource = stock[preferred] ? preferred : preferred === 'wheat' ? 'iron' : 'wheat';
        const amount = Math.min(C.transportCapacity, stock[resource]);
        if (amount > 0) { stock[resource] -= amount; v.cargoType = resource; v.cargo = amount; this.startDelivery(v, field); }
        return;
      }
      if (field.type === 'drill') {
        const amount = Math.min(C.transportCapacity, field.stock!);
        if (amount > 0) { field.stock! -= amount; v.cargo = amount; v.cargoType = 'iron'; this.startDelivery(v, field); }
        return;
      }
      v.work += dt;
      if (v.work + 1e-8 >= (field.type === 'deposit' ? C.miningSeconds : C.harvestSeconds)) { v.work = 0; v.cargoType = field.type === 'deposit' ? 'iron' : 'wheat'; v.cargo = field.type === 'deposit' ? C.miningAmount : C.harvestAmount; this.startDelivery(v, field); }
      return;
    }
    const target = v.phase === 'returning' ? s.buildings.find(b => b.id === (v.deliveryId ?? this.hall.id)) : v.phase === 'outbound' ? field : undefined;
    if (v.phase === 'returning' && !target) { v.problem = 'unreachable'; return; }
    if (target && v.path.length === 0) {
      const route = findPath(v, perimeter(target, this.sites), this.sites);
      if (route === null) { v.problem = 'unreachable'; return; }
      v.problem = null;
      v.path = route;
      if (!route.length && Number.isInteger(v.x) && Number.isInteger(v.y)) {
        if (v.phase === 'returning') this.depositCargo(v, target);
        else v.phase = 'working';
        return;
      }
      // Rejoin a tile centre after a route is interrupted by construction or reassignment.
      if (!Number.isInteger(v.x) || !Number.isInteger(v.y)) v.path.unshift({ x: Math.round(v.x), y: Math.round(v.y) });
    }
    if (v.phase === 'idle' && !v.path.length) {
      v.idle += dt;
      if (v.idle >= C.idleSeconds) {
        v.idle = 0;
        const p = { x: Math.round(v.x), y: Math.round(v.y) };
        const neighbors = [{ x: p.x + 1, y: p.y }, { x: p.x - 1, y: p.y }, { x: p.x, y: p.y + 1 }, { x: p.x, y: p.y - 1 }].filter(n => walkable(n, this.sites) && Math.abs(n.x - this.hall.x) + Math.abs(n.y - this.hall.y) < 10);
        if (neighbors.length) v.path.push(neighbors[Math.floor(Math.random() * neighbors.length)]);
      }
    }
    let distance = C.walkSpeed * dt;
    while (distance > 0 && v.path.length) {
      const p = v.path[0], length = Math.hypot(p.x - v.x, p.y - v.y);
      if (length <= distance) { v.x = p.x; v.y = p.y; v.path.shift(); distance -= length; }
      else { v.x += (p.x - v.x) / length * distance; v.y += (p.y - v.y) / length * distance; distance = 0; }
    }
  }
}
