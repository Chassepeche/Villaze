import { DEFAULT_HOUSE_VARIANT, isHouseVariant, legacyHouseVariant } from './house-appearance';
import { newFood } from './food';
import { inMap, type TransportItem } from './automation';
import { CONFIG as C } from './config';
import { Simulation, contains, walkable, createDeposits, perimeter, reachable, type State } from './model';
export const SAVE_KEY = 'villaze-v01';
export interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void }
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
const integer = (n: unknown): n is number => finite(n) && Number.isSafeInteger(n);
export function decodeSave(raw: string, houseVariants: readonly string[] = [DEFAULT_HOUSE_VARIANT]): State | null {
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.version === 1 && Array.isArray(parsed.buildings) && Array.isArray(parsed.villagers)) {
      parsed.version = 2; parsed.iron = 0;
      parsed.deposits = createDeposits(parsed.buildings, parsed.villagers, 0);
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
    if(parsed?.version===3&&Array.isArray(parsed.buildings)&&Array.isArray(parsed.villagers)&&Array.isArray(parsed.deposits)){
      parsed.version=4;parsed.conveyors=[];parsed.shortage=false;parsed.famineClock=0;parsed.deathClock=0;
      for(const v of parsed.villagers)v.food=v.kind==='human'?newFood():null;
      for(const b of parsed.buildings)if(b.type==='warehouse')b.minimumFood=0;
      // Keep every existing deposit and infrastructure exactly where saved.
    }
    if(parsed?.version===4)parsed.version=5;
    const s: State = parsed;
    if(s?.lostCargo?.gold!==undefined&&!integer(s.lostCargo.gold))return null;
    if (!s || s.version !== 5 || !integer(s.gold) || !integer(s.wheat) || !integer(s.iron) || !integer(s.nextId) || typeof s.autoBirth !== 'boolean') return null;
    if (!integer(s.seed) || s.seed > 0xffffffff || typeof s.shortage !== 'boolean' || ![s.famineClock, s.deathClock, s.rescueClock].every(finite) || s.rescueClock > C.rescueSeconds || !s.lostCargo || !integer(s.lostCargo.wheat) || !integer(s.lostCargo.iron)) return null;
    if (![s.birthClock, s.foodClock, s.taxClock].every(finite) || s.birthClock > C.birthSeconds || s.foodClock >= C.foodSeconds || s.taxClock >= C.taxSeconds) return null;
    if (!Array.isArray(s.buildings) || !s.buildings.length || s.buildings.length > 2*C.mapSize ** 2 || !Array.isArray(s.villagers)) return null;
    const warehouses = s.buildings.filter(b => b?.type === 'warehouse').sort((a,b) => a.id - b.id);
    let nextNumber = Math.max(0, ...warehouses.map(b => b.warehouseNumber ?? 0)) + 1;
    for (const b of warehouses) if (b.warehouseNumber === undefined) b.warehouseNumber = nextNumber++;
    if (s.nextWarehouseNumber === undefined) s.nextWarehouseNumber = nextNumber;
    if (!integer(s.nextWarehouseNumber) || s.nextWarehouseNumber < nextNumber) return null;
    const warehouseNumbers = new Set<number>();
    const ids = new Set<number>();
    for (const b of s.buildings) {
      if (!b || !['hall', 'house', 'field', 'drill', 'warehouse', 'inserter', 'harvester'].includes(b.type) || !integer(b.x) || !integer(b.y) || !integer(b.id) || ids.has(b.id)) return null;
      ids.add(b.id);
      if(b.ore!==undefined&&(!['iron','gold'].includes(b.ore)||b.type!=='drill'))return null;
      if(b.type==='drill'&&b.ore!==undefined&&b.ore!==(s.deposits?.find(d=>d.x===b.x&&d.y===b.y)?.ore??'iron'))return null;
      if(b.demolishing!==undefined&&(typeof b.demolishing!=='boolean'||b.type==='hall'))return null;
      if (['drill','harvester'].includes(b.type) && (!integer(b.stock) || b.stock > (b.type==='harvester'?C.harvesterStorage:C.drillStorage) || !finite(b.productionClock) || b.productionClock >= (b.type==='harvester'?C.harvesterSeconds:(b.ore??s.deposits?.find(d=>d.x===b.x&&d.y===b.y)?.ore)==='gold'?C.mining.goldDrillSeconds:C.drillSeconds))) return null;
      if (b.type === 'warehouse' && (!b.inventory || !integer(b.inventory.wheat) || !integer(b.inventory.iron) || b.inventory.wheat + b.inventory.iron > C.warehouseCapacity)) return null;
      if(b.type==='warehouse'&&(!integer(b.minimumFood)||b.minimumFood>C.warehouseCapacity))return null;
      if(b.type==='harvester'&&!s.buildings.some(f=>f.id===b.parentFieldId&&f.type==='field'&&f.x===b.x&&f.y===b.y))return null;
      if(b.type==='harvester'&&s.buildings.filter(m=>m.parentFieldId===b.parentFieldId).length!==1)return null;
      if (b.type === 'warehouse') {
        if (!integer(b.warehouseNumber) || b.warehouseNumber < 1 || warehouseNumbers.has(b.warehouseNumber)) return null;
        warehouseNumbers.add(b.warehouseNumber);
      }
      const d = C.buildings[b.type];
      if (b.x + d.width > C.mapSize || b.y + d.height > C.mapSize) return null;
      for (let x = b.x; x < b.x + d.width; x++) for (let y = b.y; y < b.y + d.height; y++) {
        if (s.buildings.some(other => other !== b && contains(other, { x, y }) && !(b.type==='harvester'&&b.parentFieldId===other.id || other.type==='harvester'&&other.parentFieldId===b.id))) return null;
      }
    }
    if (s.buildings.filter(b => b.type === 'hall').length !== 1 || s.villagers.filter(v => v.kind === 'human').length > new Simulation(s).capacity) return null;
    if (!Array.isArray(s.deposits) || s.deposits.length < 3 || s.deposits.length > C.mapSize ** 2) return null;
    for (const d of s.deposits) {
      if (d?.ore!==undefined&&!['iron','gold'].includes(d.ore) || d?.shapeSeed!==undefined&&(!integer(d.shapeSeed)||d.shapeSeed>0xffffffff)) return null;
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
    const direction=(value:unknown)=>integer(value)&&value<4;
    const item=(value:TransportItem|null)=>{
      if(value===null)return true;
      if(!value||typeof value!=='object')return false;
      if(!integer(value.id)||ids.has(value.id)||!['iron','wheat','gold'].includes(value.resource)||!finite(value.progress)||value.progress>1||!direction(value.entry))return false;
      ids.add(value.id);return true;
    };
    if(!Array.isArray(s.conveyors)||s.conveyors.length>C.mapSize**2)return null;
    const beltCells=new Set<number>();
    for(const belt of s.conveyors){
      if(!belt||!inMap(belt)||!integer(belt.id)||ids.has(belt.id)||!direction(belt.direction)||!Number.isInteger(belt.inputCursor)||belt.inputCursor< -1||belt.inputCursor>=C.mapSize**2||!walkable(belt,sites))return null;
      if(belt.demolishing!==undefined&&typeof belt.demolishing!=='boolean')return null;
      const key=belt.y*C.mapSize+belt.x;if(beltCells.has(key))return null;beltCells.add(key);ids.add(belt.id);
      if(belt.item!==null&&!belt.item || !item(belt.item))return null;
    }
    for(const b of s.buildings)if(b.type==='inserter'){
      const arm=b.arm;if(!arm||!direction(arm.direction)||!['all','wheat','iron','gold'].includes(arm.filter)||!['idle','loaded','returning'].includes(arm.phase)||!['wheat','iron','gold'].includes(arm.lastResource)||!finite(arm.progress)||arm.progress>1||!item(arm.item))return null;
      if((arm.phase==='loaded')!==!!arm.item||arm.phase==='loaded'&&arm.progress>.5||arm.phase==='returning'&&arm.progress<.5||arm.phase==='idle'&&arm.progress!==0)return null;
    }
    const reserved=new Map<number,number>();
    for (const v of s.villagers) {
      if (!v || !['human', 'robot'].includes(v.kind) || !integer(v.id) || ids.has(v.id) || !finite(v.x) || !finite(v.y) || v.x >= C.mapSize || v.y >= C.mapSize || !['idle', 'outbound', 'working', 'returning'].includes(v.phase)) return null;
      ids.add(v.id);
      if(v.robotCommand!==undefined){
        const command=v.robotCommand;
        if(v.kind!=='robot'||!command||typeof command!=='object'||!['move','work'].includes(command.kind))return null;
        if(command.automaticSiteId!==null&&!Number.isSafeInteger(command.automaticSiteId))return null;
        if(command.kind==='move'){
          if(!command.target||!inMap(command.target)||v.fieldId!==null||v.phase!=='idle')return null;
        }else if(!Number.isSafeInteger(command.siteId)||v.fieldId!==command.siteId)return null;
      }
      if(v.kind==='robot'){if(v.food!==null)return null;}
      else{
        const f=v.food;
        if(!f||!finite(f.mealClock)||f.hungryFor!==null&&(!finite(f.hungryFor)||f.hungryFor>=C.famineGrace)||!finite(f.retry)||!Array.isArray(f.path)||f.path.length>C.mapSize**2)return null;
        if(f.path.some(p=>!p||!integer(p.x)||!integer(p.y)||!walkable(p,sites)))return null;
        if(f.targetId!==null){if(f.hungryFor===null||!s.buildings.some(b=>b.id===f.targetId&&['hall','warehouse'].includes(b.type)))return null;reserved.set(f.targetId,(reserved.get(f.targetId)??0)+1);}
      }
      if (![null, 'full', 'unreachable'].includes(v.problem) || v.deliveryId !== null && !s.buildings.some(b => b.id === v.deliveryId && ['hall', 'warehouse'].includes(b.type))) return null;
      if (![v.work, v.idle].every(finite) || v.work > Math.max(C.harvestSeconds,C.mining.goldManualSeconds) || !integer(v.cargo) || v.cargo > Math.max(3, C.transportCapacity) || !['wheat', 'iron', 'gold'].includes(v.cargoType)) return null;
      if (v.fieldId !== null && !simulation.worksite(v.fieldId)) return null;
      if ((v.phase === 'working' || v.phase === 'outbound') && v.fieldId === null) return null;
      if (!Array.isArray(v.path) || v.path.length > C.mapSize ** 2 || !walkable({ x: Math.round(v.x), y: Math.round(v.y) }, sites)) return null;
      for (const p of v.path) if (!p || !integer(p.x) || !integer(p.y) || !walkable(p, sites)) return null;
    }
    for(const [id,count] of reserved){const b=s.buildings.find(b=>b.id===id)!;if(count>(b.type==='hall'?s.wheat:b.inventory!.wheat))return null;}
    if ([...ids].some(id => id >= s.nextId) || [...sites,...s.conveyors.map(b=>({id:b.id,type:'inserter' as const,x:b.x,y:b.y}))].some(b => s.villagers.filter(v => v.fieldId === b.id).length > simulation.workerLimit(b))) return null;
    // Visual migration only; missing files do not invalidate or reroll a saved name.
    for (const b of s.buildings) if (b.type === 'house' && !isHouseVariant(b.houseVariant)) {
      b.houseVariant = legacyHouseVariant(s.seed, b, houseVariants);
    }
    return s;
  } catch { return null; }
}
export function loadGame(storage: StorageLike, houseVariants?: readonly string[]): { state: State | null; warning: string } {
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return { state: null, warning: '' };
    const state = decodeSave(raw, houseVariants);
    return { state, warning: state ? '' : 'Sauvegarde incompatible ou endommagée : nouvelle partie.' };
  } catch { return { state: null, warning: 'LocalStorage indisponible : la partie ne pourra pas être sauvegardée.' }; }
}
export function saveGame(storage: StorageLike, state: State): boolean {
  try { storage.setItem(SAVE_KEY, JSON.stringify(state)); return true; } catch { return false; }
}
