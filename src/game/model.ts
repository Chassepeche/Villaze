import type { RobotCommand } from './robot-command';
import { generateDeposits } from './deposits';
import { randomHouseVariant, discoverHouseVariants } from './house-appearance';
import {inspectDemolition,type DemolitionPlan} from './demolition';
import { ConveyorNetwork, adjacent, cellKey, directionBetween, inMap, newArm, opposite, stepInserters, type Conveyor, type Direction, type InserterState, type Resource, type TransportItem } from './automation';
import { FoodReservations, exportedWheat, isFoodStore, joinRoute, moveWorker, newFood, type FoodState } from './food';
import { EconomyRates } from './rates';
import { CONFIG as C, type BuildingType, type Buildable } from './config';
export interface Point { x: number; y: number }
export interface Building extends Point { ore?: 'iron' | 'gold'; shapeSeed?: number; houseVariant?: string; demolishing?: boolean; id: number; type: BuildingType; warehouseNumber?: number; stock?: number; productionClock?: number; inventory?: { wheat: number; iron: number }; destinationId?: number; parentFieldId?: number; minimumFood?: number; arm?: InserterState }
export interface Villager extends Point {
  robotCommand?: RobotCommand;
  food: FoodState|null;
  deliveryId: number | null; problem: 'full' | 'unreachable' | null;
  kind: 'robot' | 'human';
  cargoType: Resource;
  id: number; fieldId: number | null; phase: 'idle' | 'outbound' | 'working' | 'returning';
  path: Point[]; work: number; cargo: number; idle: number;
}
export interface State {
  version: 5; conveyors: Conveyor[]; seed: number; shortage: boolean; famineClock: number; deathClock: number; rescueClock: number; lostCargo: { wheat: number; iron: number; gold?: number }; gold: number; wheat: number; iron: number; deposits: Building[]; buildings: Building[]; villagers: Villager[];
  nextWarehouseNumber: number; nextId: number; autoBirth: boolean; birthClock: number; foodClock: number; taxClock: number;
}
export function initialState(seed = Math.floor(Math.random() * 0x100000000)): State {
  return { version: 5, conveyors: [], seed, shortage: false, famineClock: 0, deathClock: 0, rescueClock: 0, lostCargo: { wheat: 0, iron: 0 }, iron: 0, deposits: generateDeposits(seed), gold: C.startingGold, wheat: C.startingWheat,
    buildings: [{ id: 1, type: 'hall', x: 18, y: 18 }],
    villagers: Array.from({ length: C.startingPopulation }, (_, i) => ({
      food: null, deliveryId: null, problem: null, kind: 'robot', cargoType: 'wheat', id: i + 2, x: 18 + i, y: 21, fieldId: null, phase: 'idle', path: [], work: 0, cargo: 0, idle: i,
    })), nextWarehouseNumber: 1, nextId: 4, autoBirth: false, birthClock: 0, foodClock: 0, taxClock: 0 };
}
export function createDeposits(buildings: Building[], villagers: Point[] = [], seed?: number, existing: Building[] = [], bands: readonly (readonly number[])[] = C.depositDistances): Building[] {
  const deposits: Building[] = [...existing];
  const hall = buildings.find(b => b.type === 'hall');
  let randomState = seed ?? 0;
  const random = () => { randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0; return randomState / 0x100000000; };
  const ranges = seed === undefined ? C.depositPositions : bands;
  for (let index = existing.length; index < ranges.length; index++) {
    const preferred = C.depositPositions[index % C.depositPositions.length];
    const [min, max] = bands[index];
    const generated = seed === undefined ? [preferred] : Array.from({ length: 1000 }, () => [Math.floor(random() * C.mapSize), Math.floor(random() * C.mapSize)]).filter(([x, y]) => {
      const distance = Math.abs(x - (hall?.x ?? 18)) + Math.abs(y - (hall?.y ?? 18));
      return distance >= min && distance <= max;
    });
    function* candidates():Generator<readonly number[]> {
      yield* generated;
      for(const band of [true,false])for(let i=0;i<C.mapSize**2;i++){
        const x=i%C.mapSize,y=Math.floor(i/C.mapSize),distance=Math.abs(x-(hall?.x??18))+Math.abs(y-(hall?.y??18));
        if((distance>=min&&distance<=max)===band)yield [x,y];
      }
    }
    for (const [x, y] of candidates()) {
      const deposit: Building = { id: -Math.max(index + 1, ...deposits.map(d => -d.id + 1)), type: 'deposit', x, y };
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
  readonly network = new ConveyorNetwork();
  private reservations = new FoodReservations();
  private cells: (Building|undefined)[] = new Array(C.mapSize*C.mapSize);
  private foodPorts=new Map<number,Point[]>();
  private indexedState: State|null = null;
  private indexedBuildings=-1;
  private indexedDeposits=-1;
  topologyRevision=0;
  readonly rates = new EconomyRates();
  get sites(): Building[] { return [...this.state.buildings.filter(b=>b.type!=='field'||!this.state.buildings.some(m=>m.type==='harvester'&&m.parentFieldId===b.id)), ...this.state.deposits.filter(d => !this.state.buildings.some(b => b.type === 'drill' && b.x === d.x && b.y === d.y))]; }
  workerLimit(b: Building): number { return b.type === 'inserter' ? C.transporterLimit : b.type === 'warehouse' ? C.warehouseWorkers : b.type === 'drill' || b.type === 'harvester' ? C.transporterLimit : b.type === 'deposit' ? C.miningWorkers : C.fieldWorkers; }
  private houseVariants: readonly string[] = ['house.png'];
  /** Renderer supplies the successfully loaded 64 × 64 sprites; never saved as rules. */
  setHouseVariants(variants: readonly string[]): void {
    this.houseVariants = discoverHouseVariants(variants.map(name => `/assets/buildings/${name}`));
  }
  constructor(public state: State = initialState()) {this.reservations.rebuild(state.villagers);}
  get hall(): Building { return this.state.buildings.find(b => b.type === 'hall')!; }
  get humans(): Villager[] { return this.state.villagers.filter(v => v.kind === 'human'); }
  get robots(): Villager[] { return this.state.villagers.filter(v => v.kind === 'robot'); }
  get capacity(): number { return C.hallCapacity + this.state.buildings.filter(b => b.type === 'house').length * C.houseCapacity; }
  get available(): Villager[] { return this.state.villagers.filter(v => v.fieldId === null && !v.robotCommand); }
  workers(id: number): Villager[] { return this.state.villagers.filter(v => v.fieldId === id); }
  placementError(type: Buildable, x: number, y: number): string | null {
    const d = C.buildings[type], s = this.state;
    const field = type==='harvester'?s.buildings.find(b=>b.type==='field'&&contains(b,{x,y})):undefined;
    if(type==='harvester'&&(!field||s.buildings.some(b=>b.parentFieldId===field.id)))return 'Choisir un champ sans moissonneuse.';
    if(field){x=field.x;y=field.y;}
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x + d.width > C.mapSize || y + d.height > C.mapSize) return 'Hors de la carte.';
    for (let xx = x; xx < x + d.width; xx++) for (let yy = y; yy < y + d.height; yy++) {
      if (!walkable({ x: xx, y: yy }, s.buildings.filter(b=>b!==field)) || this.beltAt({x:xx,y:yy})) return 'Un bâtiment occupe déjà ces cases.';
    }
    const deposit = s.deposits.find(p => p.x === x && p.y === y);
    if (type === 'drill' && !deposit) return 'La foreuse doit être construite sur un gisement.';
    if (type !== 'drill' && s.deposits.some(p => p.x >= x && p.x < x + d.width && p.y >= y && p.y < y + d.height)) return 'Un gisement occupe ces cases.';
    const candidate: Building = { id: s.nextId, type, x, y };
    if (s.villagers.some(v => contains(candidate, { x: Math.floor(v.x), y: Math.floor(v.y) }) || contains(candidate, { x: Math.ceil(v.x), y: Math.ceil(v.y) }))) return 'Un villageois occupe ces cases.';
    const buildings = [...this.sites.filter(b => b.id !== deposit?.id && b.id !== field?.id), candidate], access = perimeter(this.hall, buildings);
    if (!access.length) return 'Le passage vers un bâtiment serait bloqué.';
    const canReach = reachable(access[0], buildings);
    if (buildings.some(b => !perimeter(b, buildings).some(canReach)) || s.villagers.some(v => !canReach(v))) return 'Le passage vers un bâtiment serait bloqué.';
    if (s.gold < d.cost) return "Pas assez d’or.";
    if (type === 'drill' && s.iron < C.drillIronCost) return 'Pas assez de fer.';
    if(type==='harvester'&&s.iron<C.harvesterIronCost)return 'Pas assez de fer.';
    if(type==='inserter'&&s.iron<C.inserterCost)return 'Pas assez de fer.';
    return null;
  }
  build(type: Buildable, x: number, y: number, direction:Direction=0, filter:Resource|'all'='all'): string | null {
    const error = this.placementError(type, x, y); if (error) return error;
    const field=type==='harvester'?this.state.buildings.find(b=>b.type==='field'&&contains(b,{x,y})):undefined;
    if(field){x=field.x;y=field.y;this.state.iron-=C.harvesterIronCost;for(const v of [...this.workers(field.id)])this.unassign(field.id);}
    if(type==='inserter')this.state.iron-=C.inserterCost;
    this.state.gold -= C.buildings[type].cost;
    if (type === 'drill') {
      this.state.iron -= C.drillIronCost;
      const deposit = this.state.deposits.find(d => d.x === x && d.y === y)!;
      for (const v of [...this.workers(deposit.id)]) this.unassign(deposit.id);
    }
    this.state.buildings.push({ id: this.state.nextId++, type, x, y, ...(type === 'house' ? { houseVariant: randomHouseVariant(this.houseVariants) } : {}), ...(type === 'drill' ? { ore: this.state.deposits.find(d => d.x === x && d.y === y)?.ore ?? 'iron', stock: 0, productionClock: 0, destinationId: this.state.deposits.find(d => d.x === x && d.y === y)?.destinationId } : {}), ...(type==='harvester'?{stock:0,productionClock:0,parentFieldId:field!.id,destinationId:field!.destinationId}:{}), ...(type==='inserter'?{arm:{...newArm(direction),filter}}:{}), ...(type === 'warehouse' ? { minimumFood:0, inventory: { wheat: 0, iron: 0 }, warehouseNumber: this.state.nextWarehouseNumber++ } : {}) });
    this.invalidateWorld();
    return null;
  }
  growthError(): string | null {
    if (this.humans.length >= this.capacity-this.state.buildings.filter(b=>b.type==='house'&&b.demolishing).length*C.houseCapacity) return 'Capacité d’accueil atteinte.';
    if (this.humans.some(v=>v.food&&(v.food.hungryFor!==null||v.food.mealClock+1e-8>=C.foodSeconds)) || this.state.wheat-this.reservedFood(this.hall.id) < C.birthFood) return 'Nourriture insuffisante pour accueillir un habitant.';
    return null;
  }
  spawn(): string | null {
    const error = this.growthError(); if (error) return error;
    const pos = perimeter(this.hall, this.sites)[0];
    if (!pos) return 'Accès à l’hôtel de ville bloqué.';
    this.state.wheat -= C.birthFood; this.rates.record('wheat', -C.birthFood);
    this.state.villagers.push({ ...pos, food: newFood(), deliveryId: null, problem: null, kind: 'human', cargoType: 'wheat', id: this.state.nextId++, fieldId: null, phase: 'idle', path: [], work: 0, cargo: 0, idle: 0 });
    return null;
  }
  rescue(): string | null {
    if (this.state.villagers.length || this.state.rescueClock + 1e-8 < C.rescueSeconds) return 'Secours disponible après 60 secondes sans travailleur.';
    const pos = perimeter(this.hall, this.sites)[0];
    if (!pos) return 'Accès à l’hôtel de ville bloqué.';
    this.state.villagers.push({ ...pos, id: this.state.nextId++, food: null, deliveryId: null, problem: null, kind: 'robot', cargoType: 'wheat', fieldId: null, phase: 'idle', path: [], work: 0, cargo: 0, idle: 0 });
    this.state.rescueClock = 0;
    return null;
  }
  assign(fieldId: number): boolean {
    const field = this.worksite(fieldId);
    const v = this.available.find(v => v.cargo === 0);
    if (!field || !v || this.workers(fieldId).length >= this.workerLimit(field)) return false;
    v.fieldId = fieldId; v.phase = 'outbound'; v.path = []; v.work = 0; v.problem = null; return true;
  }
  unassign(fieldId: number): boolean {
    const v = this.workers(fieldId).at(-1); if (!v) return false;
    delete v.robotCommand;
    v.fieldId = null; v.problem = null; v.work = 0; v.path = []; v.phase = v.cargo ? 'returning' : 'idle'; return true;
  }
  /** Orders use the existing worksite eligibility, capacities, routes and delivery state. */
  commandRobot(id: number, target: Point): string | null {
    const v=this.robots.find(robot=>robot.id===id);
    if(!v)return 'Sélectionnez un robot.';
    if(!inMap(target))return 'Commande impossible : destination hors de la carte.';
    const site=this.objectAt(target)??(this.beltAt(target)?.item?this.worksite(this.beltAt(target)!.id):undefined);
    if(site&&(!this.worksite(site.id)||site.demolishing))return 'Commande impossible : aucune tâche compatible sur ce bâtiment.';
    if(site&&this.workers(site.id).filter(worker=>worker!==v).length>=this.workerLimit(site))return 'Commande impossible : ce lieu de travail est complet.';
    const goals=site?perimeter(site,this.sites):walkable(target,this.sites)?[{...target}]:[];
    const route=findPath(v,goals,this.sites);
    if(route===null)return 'Destination inaccessible.';
    const previous=v.robotCommand?v.robotCommand.automaticSiteId:v.fieldId;
    v.robotCommand=site?{kind:'work',siteId:site.id,automaticSiteId:previous}:{kind:'move',target:{...target},automaticSiteId:previous};
    v.fieldId=site?.id??null;v.work=0;v.idle=0;v.problem=null;
    if(site&&v.cargo){v.phase='returning';v.path=[];}
    else{v.phase=site?'outbound':'idle';v.path=joinRoute(v,route);}
    return null;
  }
  automateRobot(id: number): boolean {
    const v=this.robots.find(robot=>robot.id===id),command=v?.robotCommand;
    if(!v||!command)return false;
    const site=this.worksite(command.automaticSiteId);
    v.fieldId=site&&!site.demolishing&&this.workers(site.id).filter(worker=>worker!==v).length<this.workerLimit(site)?site.id:null;
    delete v.robotCommand;v.work=0;v.idle=0;v.path=[];v.problem=null;
    v.phase=v.cargo?'returning':v.fieldId!==null?'outbound':'idle';
    return true;
  }
  private updateRobotCommand(v: Villager, dt: number): boolean {
    const command=v.robotCommand;if(v.kind!=='robot'||!command)return false;
    if(command.kind==='work'){
      const site=this.worksite(command.siteId);
      if(!site||site.demolishing||v.fieldId!==command.siteId){this.automateRobot(v.id);return false;}
      // A one-shot belt recovery finishes using its normal physical delivery.
      if(site.type==='inserter'&&!this.beltAt(site)?.item&&!this.state.buildings.find(b=>b.id===site.id)?.arm?.item&&v.cargo===0){this.automateRobot(v.id);return false;}
      return false;
    }
    if(!v.path.length){
      const route=walkable(command.target,this.sites)?findPath(v,[command.target],this.sites):null;
      if(route===null){this.automateRobot(v.id);v.problem='unreachable';return false;}
      v.path=joinRoute(v,route);
      if(!v.path.length){this.automateRobot(v.id);return false;}
    }
    moveWorker(v,v.path,dt);
    if(!v.path.length)this.automateRobot(v.id);
    return true;
  }
  setDestination(siteId: number, destinationId: number): boolean {
    const site = this.sites.find(b => b.id === siteId && ['field', 'deposit', 'drill', 'harvester'].includes(b.type));
    const destination = this.state.buildings.find(b => b.id === destinationId && ['hall', 'warehouse'].includes(b.type));
    if (!site || !destination || destination.demolishing) return false;
    site.destinationId = destination.id;
    return true;
  }
  private startDelivery(v: Villager, source: Building): void {
    const destination=this.state.buildings.find(b=>b.id===source.destinationId&&!b.demolishing);
    v.deliveryId = source.type === 'warehouse' || source.type==='inserter' ? this.hall.id : destination?.id ?? this.hall.id;
    v.phase = 'returning'; v.path = []; v.problem = null;
  }
  private depositCargo(v: Villager, target: Building): void {
    if(target.demolishing){v.deliveryId=this.hall.id;v.path=[];v.problem=null;return;}
    if (v.cargoType === 'gold') {
      this.receiveGold(v.cargo); v.cargo = 0;
    } else if (target.type === 'warehouse') {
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
  /** Ore is consumed at its first physical receipt; currency is never exportable ore. */
  private receiveGold(amount:number):void {
    const income=amount*C.mining.goldValue;
    this.state.gold+=income;this.rates.record('gold',income);
  }
  oreAt(b:Building):'iron'|'gold' {
    return b.ore ?? this.state.deposits.find(d=>d.x===b.x&&d.y===b.y)?.ore ?? 'iron';
  }
  productionSeconds(b:Building):number {
    return b.type==='harvester'?C.harvesterSeconds:this.oreAt(b)==='gold'?C.mining.goldDrillSeconds:C.drillSeconds;
  }
  invalidateWorld():void {
    this.indexedBuildings=-1;this.topologyRevision++;this.network.invalidate();
    for(const v of this.state.villagers){v.path=[];if(v.food)v.food.path=[];}
  }
  private ensureWorld():void {
    const s=this.state;
    if(this.indexedState===s&&this.indexedBuildings===s.buildings.length&&this.indexedDeposits===s.deposits.length)return;
    if(this.indexedState!==s)this.reservations.rebuild(s.villagers);
    this.indexedState=s;this.indexedBuildings=s.buildings.length;this.indexedDeposits=s.deposits.length;
    this.cells.fill(undefined);this.foodPorts.clear();
    for(const b of this.sites){const d=C.buildings[b.type];for(let y=b.y;y<b.y+d.height;y++)for(let x=b.x;x<b.x+d.width;x++)this.cells[y*C.mapSize+x]=b;}
  }
  objectAt(p:Point):Building|undefined {this.ensureWorld();return inMap(p)?this.cells[cellKey(p)]:undefined;}
  beltAt(p:Point):Conveyor|undefined {this.network.refresh(this.state.conveyors);return this.network.at(p);}
  linePlan(path:readonly Point[],direction:Direction=0) {
    const seen=new Set<number>();let cost=0;
    const cells=path.map((point,i)=>{
      const outgoing=i<path.length-1?directionBetween(point,path[i+1]):i>0?directionBetween(path[i-1],point):direction;
      const existing=this.beltAt(point),key=cellKey(point);
      const continuous=i===0||Math.abs(point.x-path[i-1].x)+Math.abs(point.y-path[i-1].y)===1;
      const valid=inMap(point)&&continuous&&!seen.has(key)&&!this.objectAt(point)&&(!existing||i===path.length-1||existing.direction===outgoing);
      seen.add(key);if(!existing)cost+=C.conveyorCost;
      return {point,direction:existing?.direction??outgoing,existing:!!existing,valid};
    });
    const error=!path.length?'Tracé vide.':cells.some(c=>!c.valid)?'Tracé invalide : obstacle, croisement ou direction incompatible.':this.state.iron<cost?'Pas assez de fer pour le tracé.':null;
    return {cells,cost,error};
  }
  buildConveyors(path:readonly Point[],direction:Direction=0):string|null {
    const plan=this.linePlan(path,direction);if(plan.error)return plan.error;
    this.state.iron-=plan.cost;
    for(const cell of plan.cells)if(!cell.existing)this.state.conveyors.push({...cell.point,id:this.state.nextId++,direction:cell.direction,item:null,inputCursor:-1});
    this.network.invalidate();this.topologyRevision++;return null;
  }
  worksite(id:number|null):Building|undefined {
    if(id===null)return undefined;
    const b=this.sites.find(b=>b.id===id&&(['field','deposit','drill','harvester','warehouse'].includes(b.type)||b.type==='inserter'&&b.demolishing));
    if(b)return b;
    const belt=this.state.conveyors.find(b=>b.id===id);
    if(belt)return {id:belt.id,type:'inserter',x:belt.x,y:belt.y,demolishing:belt.demolishing};
    return undefined;
  }
  recoverConveyor(id:number):string|null {
    const belt=this.state.conveyors.find(b=>b.id===id);
    if(!belt?.item)return 'Aucune ressource à récupérer.';
    if(this.workers(id).length)return 'Récupération déjà en cours.';
    return this.assign(id)?null:'Affectez un travailleur disponible pour récupérer physiquement la ressource.';
  }
  demolitionPlan(id:number){return inspectDemolition(this,id);}
  demolish(id:number,deferred=false,expected?:Pick<DemolitionPlan,'wheat'|'iron'|'gold'|'reserved'|'missingPlaces'>):string|null {
    const plan=this.demolitionPlan(id);
    if(!plan)return 'Construction introuvable.';
    if(plan.error)return plan.error;
    if(plan.pending)return 'Démontage déjà en attente.';
    if(expected&&(['wheat','iron','gold','reserved','missingPlaces'] as const).some(key=>expected[key]!==plan[key]))return 'Les conditions ont changé. Vérifiez les stocks et le relogement avant de confirmer.';
    if(plan.waiting&&!deferred)return plan.waiting;
    if(!plan.waiting){this.finishDemolition(id);return null;}
    const target=this.state.buildings.find(b=>b.id===id)??this.state.conveyors.find(b=>b.id===id)!;
    target.demolishing=true;
    this.redirectDeliveries(id);
    this.invalidateWorld();
    if(plan.wheat+plan.iron+plan.gold&&!this.workers(id).length)this.assign(id);
    return null;
  }
  cancelDemolition(id:number):string|null {
    const target=this.state.buildings.find(b=>b.id===id)??this.state.conveyors.find(b=>b.id===id);
    if(!target?.demolishing)return 'Aucun démontage en attente.';
    delete target.demolishing;this.topologyRevision++;
    if('type' in target&&target.type==='inserter')for(const v of [...this.workers(id)])this.unassign(id);
    return null;
  }
  private redirectDeliveries(id:number):void {
    for(const source of [...this.state.buildings,...this.state.deposits])if(source.destinationId===id)source.destinationId=this.hall.id;
    for(const v of this.state.villagers)if(v.deliveryId===id){v.deliveryId=this.hall.id;v.path=[];v.problem=null;}
  }
  private finishDemolition(id:number):void {
    const plan=this.demolitionPlan(id);if(!plan||plan.error||plan.waiting)return;
    for(const v of [...this.workers(id)])this.unassign(id);
    this.redirectDeliveries(id);
    for(const v of this.state.villagers)if(v.food?.targetId===id){this.releaseMeal(v);v.food.retry=0;}
    this.state.buildings=this.state.buildings.filter(b=>b.id!==id);
    this.state.conveyors=this.state.conveyors.filter(b=>b.id!==id);
    this.state.iron+=plan.refund;
    this.invalidateWorld();
  }
  removeConveyor(id:number):string|null {return this.demolish(id);}
  removeMachine(id:number):string|null {return this.demolish(id);}
  rotateArm(id:number):string|null {
    const arm=this.state.buildings.find(b=>b.id===id)?.arm;if(!arm)return 'Bras introuvable.';
    if(arm.item)return 'Le bras doit déposer sa ressource avant rotation.';
    arm.direction=((arm.direction+1)%4) as Direction;arm.phase='idle';arm.progress=0;return null;
  }
  setArmFilter(id:number,filter:Resource|'all'):boolean {
    const arm=this.state.buildings.find(b=>b.id===id)?.arm;if(!arm||!['all','wheat','iron','gold'].includes(filter))return false;
    arm.filter=filter;return true;
  }
  reservedFood(id:number):number {this.ensureWorld();return this.reservations.count(id);}
  exportable(b:Building,resource:Resource):number {
    if(resource==='gold')return b.type==='drill'&&this.oreAt(b)==='gold'?b.stock!:0;
    if(b.type==='hall')return Math.max(0,this.state[resource]-(resource==='wheat'?this.reservedFood(b.id):0));
    if(b.type==='warehouse')return resource==='wheat'?exportedWheat(b.inventory!.wheat,b.demolishing?0:b.minimumFood??0,this.reservedFood(b.id)):b.inventory!.iron;
    if(b.type==='drill')return resource===this.oreAt(b)?b.stock!:0;
    if(b.type==='harvester')return resource==='wheat'?b.stock!:0;
    return 0;
  }
  setMinimumFood(id:number,value:number):boolean {
    const b=this.state.buildings.find(b=>b.id===id&&b.type==='warehouse');
    if(!b||!Number.isInteger(value)||value<0||value>C.warehouseCapacity)return false;
    b.minimumFood=value;return true;
  }
  takeAt(p:Point,filter:Resource|'all',last:Resource):TransportItem|null {
    const belt=this.beltAt(p);
    if(belt){if(!belt.item||(filter!=='all'&&belt.item.resource!==filter))return null;const item=belt.item;belt.item=null;return item;}
    const b=this.objectAt(p);if(!b)return null;
    const preferred=last==='wheat'?'iron':'wheat';
    const candidates:Resource[]=filter==='all'?[preferred,last,...(['gold','wheat','iron'] as Resource[]).filter(r=>r!==preferred&&r!==last)]:[filter];
    const resource=candidates.find(r=>this.exportable(b,r)>0);if(!resource)return null;
    if(b.type==='hall'){this.state[resource]--;this.rates.record(resource,-1);}
    else if(b.type==='warehouse'&&resource!=='gold')b.inventory![resource]--;else b.stock!--;
    return {id:this.state.nextId++,resource,progress:0,entry:0};
  }
  putAt(p:Point,item:TransportItem):boolean {
    const belt=this.beltAt(p);
    if(belt){if(belt.item||belt.demolishing)return false;item.progress=.5;item.entry=opposite(belt.direction);belt.item=item;return true;}
    const b=this.objectAt(p);if(!b||b.demolishing)return false;
    if(item.resource==='gold'){if(b.type==='hall'||b.type==='warehouse'){this.receiveGold(1);return true;}return false;}
    if(b.type==='hall'){this.state[item.resource]++;this.rates.record(item.resource,1);return true;}
    if(b.type==='warehouse'&&b.inventory!.wheat+b.inventory!.iron<C.warehouseCapacity){b.inventory![item.resource]++;return true;}
    return false;
  }
  private releaseMeal(v:Villager):void {
    const food=v.food!;if(food.targetId!==null)this.reservations.release(food.targetId);
    food.targetId=null;food.path=[];
  }
  private foodAccess(store:Building):Point[] {
    this.ensureWorld();let ports=this.foodPorts.get(store.id);
    if(!ports){ports=perimeter(store,this.sites);this.foodPorts.set(store.id,ports);}
    return ports;
  }
  private findMeal(v:Villager):void {
    const food=v.food!,stores=this.state.buildings.filter(b=>isFoodStore(b)&&(b.type==='hall'?this.state.wheat:b.inventory!.wheat)>this.reservedFood(b.id)).sort((a,b)=>a.id-b.id);
    const sites=this.sites,targets=new Map<number,Building>();
    for(const store of stores)for(const p of this.foodAccess(store))if(!targets.has(cellKey(p)))targets.set(cellKey(p),store);
    if(!targets.size)return;
    const route=findPath(v,[...targets.keys()].map(key=>({x:key%C.mapSize,y:Math.floor(key/C.mapSize)})),sites);
    if(route===null)return;
    const end=route.at(-1)??{x:Math.round(v.x),y:Math.round(v.y)},target=targets.get(cellKey(end))!;
    food.targetId=target.id;this.reservations.add(target.id);food.path=joinRoute(v,route);
  }
  private updateFood(v:Villager,dt:number):boolean {
    if(v.kind==='robot')return false;
    const food=v.food??(v.food=newFood());
    food.mealClock+=dt;
    if(food.hungryFor===null){if(food.mealClock+1e-8<C.foodSeconds)return false;food.hungryFor=0;food.retry=0;}
    food.hungryFor+=dt;
    if(food.hungryFor+1e-8>=C.famineGrace){
      this.releaseMeal(v);this.state.lostCargo[v.cargoType]=(this.state.lostCargo[v.cargoType]??0)+v.cargo;this.state.villagers=this.state.villagers.filter(other=>other!==v);return true;
    }
    food.retry=Math.max(0,food.retry-dt);
    if(food.targetId===null&&food.retry<=0){this.findMeal(v);food.retry=C.foodRetrySeconds;}
    if(food.targetId===null)return true;
    const store=this.state.buildings.find(b=>b.id===food.targetId&&isFoodStore(b));
    if(!store){this.releaseMeal(v);food.retry=0;return true;}
    if(food.path.length===0){
      const route=findPath(v,this.foodAccess(store),this.sites);
      if(route===null){this.releaseMeal(v);food.retry=0;return true;}
      if(route.length===0&&Number.isInteger(v.x)&&Number.isInteger(v.y)){
        const stock=store.type==='hall'?this.state.wheat:store.inventory!.wheat;
        if(stock<1){this.releaseMeal(v);food.retry=0;return true;}
        if(store.type==='hall'){this.state.wheat--;this.rates.record('wheat',-1);}else store.inventory!.wheat--;
        this.releaseMeal(v);food.hungryFor=null;food.mealClock=Math.max(0,food.mealClock-C.foodSeconds);food.retry=0;v.path=[];
        if(v.fieldId!==null&&!this.worksite(v.fieldId)){v.fieldId=null;v.phase=v.cargo?'returning':'idle';}
        else if(v.phase==='working')v.phase='outbound';
        return true;
      }
      food.path=joinRoute(v,route);
    }
    moveWorker(v,food.path,dt);return true;
  }
  step(dt: number): void {
    const s = this.state;
    this.rates.advance(dt);
    s.foodClock += dt; s.taxClock += dt;
    while(s.foodClock>=C.foodSeconds)s.foodClock-=C.foodSeconds;
    while (s.taxClock >= C.taxSeconds) { s.taxClock -= C.taxSeconds; const tax = this.humans.length * C.taxPerPerson; s.gold += tax; this.rates.record('gold', tax); }
    this.reservations.rebuild(s.villagers);
    s.rescueClock = s.villagers.length ? 0 : Math.min(C.rescueSeconds, s.rescueClock + dt);
    if (s.autoBirth) {
      s.birthClock = Math.min(C.birthSeconds, s.birthClock + dt);
      if (s.birthClock >= C.birthSeconds && !this.spawn()) s.birthClock = 0;
    }
    for (const b of s.buildings.filter(b => b.type === 'drill'||b.type==='harvester')) {
      const capacity=b.type==='harvester'?C.harvesterStorage:C.drillStorage,seconds=this.productionSeconds(b);
      if (b.demolishing || b.stock! >= capacity) continue;
      b.productionClock! += dt;
      while (b.productionClock! + 1e-8 >= seconds && b.stock! < capacity) {
        b.productionClock = Math.max(0, b.productionClock! - seconds); b.stock!++;
      }
      if (b.stock! >= capacity) b.productionClock = 0;
    }
    this.network.step(s.conveyors,dt);
    stepInserters(s.buildings,this,dt);
    for (const v of [...s.villagers].sort((a,b)=>a.id-b.id)) if(!this.updateFood(v,dt)&&!this.updateRobotCommand(v,dt))this.updateVillager(v,dt);
    for(const b of [...s.buildings,...s.conveyors])if(b.demolishing){
      const plan=this.demolitionPlan(b.id)!;
      if(plan.wheat+plan.iron+plan.gold&&!this.workers(b.id).length)this.assign(b.id);
      this.finishDemolition(b.id);
    }
    // One-shot recoveries clear their assignment inside updateVillager. Save only a
    // consistent command state, including on the very tick the item is picked up.
    for(const v of s.villagers)if(v.robotCommand?.kind==='work'&&v.fieldId!==v.robotCommand.siteId)this.automateRobot(v.id);
    s.shortage=this.humans.some(v=>v.food?.hungryFor!==null);
    s.famineClock=Math.max(0,...this.humans.map(v=>v.food?.hungryFor??0));s.deathClock=0;
  }
  private updateVillager(v: Villager, dt: number): void {
    const s = this.state, field = this.worksite(v.fieldId);
    if (v.phase === 'working' && field) {
      if(field.type==='inserter'){
        const belt=this.state.conveyors.find(b=>b.id===field.id),arm=this.state.buildings.find(b=>b.id===field.id)?.arm;
        const item=belt?.item??arm?.item;
        if(item){
          if(belt)belt.item=null;
          else if(arm){arm.item=null;arm.phase='returning';arm.progress=.5;}
          v.cargo=1;v.cargoType=item.resource;v.fieldId=null;this.startDelivery(v,field);
        }else{v.fieldId=null;v.phase='idle';v.path=[];}
        return;
      }
      if (field.type === 'warehouse') {
        const stock = field.inventory!, preferred = v.cargoType === 'wheat' ? 'iron' : 'wheat';
        const resource = this.exportable(field,preferred) ? preferred : preferred === 'wheat' ? 'iron' : 'wheat';
        const amount = Math.min(C.transportCapacity, this.exportable(field,resource));
        if (amount > 0) { stock[resource] -= amount; v.cargoType = resource; v.cargo = amount; this.startDelivery(v, field); }
        return;
      }
      if (field.type === 'drill'||field.type==='harvester') {
        const amount = Math.min(C.transportCapacity, field.stock!);
        if (amount > 0) { field.stock! -= amount; v.cargo = amount; v.cargoType = field.type==='harvester'?'wheat':this.oreAt(field); this.startDelivery(v, field); }
        return;
      }
      v.work += dt*(v.kind==='robot'&&v.robotCommand?.kind==='work'&&v.robotCommand.siteId===field.id?C.robot.directWorkMultiplier:1);
      if (v.work + 1e-8 >= (field.type === 'deposit' ? this.oreAt(field)==='gold'?C.mining.goldManualSeconds:C.miningSeconds : C.harvestSeconds)) { v.work = 0; v.cargoType = field.type === 'deposit' ? this.oreAt(field) : 'wheat'; v.cargo = field.type === 'deposit' ? C.miningAmount : C.harvestAmount; this.startDelivery(v, field); }
      return;
    }
    const target = v.phase === 'returning' ? s.buildings.find(b => b.id === (v.deliveryId ?? this.hall.id)) : v.phase === 'outbound' ? field : undefined;
    if (v.phase === 'returning' && !target) { v.problem = 'unreachable'; return; }
    if (target && v.path.length === 0) {
      const route = findPath(v, perimeter(target, this.sites), this.sites);
      if (route === null) { if(v.robotCommand)this.automateRobot(v.id);v.problem = 'unreachable'; return; }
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
    moveWorker(v,v.path,dt);
  }
}
