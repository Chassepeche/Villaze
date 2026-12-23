import { describe, expect, it } from 'vitest';
import { Simulation, initialState, perimeter, type Building, type Villager } from './model';
import { CONFIG as C } from './config';
import { decodeSave } from './storage';
const advance = (s: Simulation, seconds: number) => { for (let i = 0; i < Math.round(seconds / C.step); i++) s.step(C.step); };
function setup() {
  const s = new Simulation(initialState(1)); s.state.gold = 1000; s.state.iron = C.drillIronCost;
  const d = s.state.deposits[0]; expect(s.build('drill', d.x, d.y)).toBeNull(); const drill = s.state.buildings.at(-1)!;
  expect(s.build('warehouse', 26, 22)).toBeNull(); const warehouse = s.state.buildings.at(-1)!;
  return { s, drill, warehouse };
}
function addRobot(s: Simulation): Villager {
  const v: Villager = { ...s.state.villagers[0], id: s.state.nextId++, path: [], fieldId: null, phase: 'idle', cargo: 0, deliveryId: null, work: 0 };
  s.state.villagers.push(v); return v;
}
function atWork(s: Simulation, v: Villager, source: Building): void {
  Object.assign(v, perimeter(source, s.sites)[0]); v.phase = 'working'; v.path = [];
}
function until(s: Simulation, condition: () => boolean, seconds = 120): void {
  for (let i = 0; i < seconds / C.step && !condition(); i++) s.step(C.step);
  expect(condition()).toBe(true);
}
describe('entrepôts et flux physiques', () => {
  it('construit pour un prix fixe et partage la capacité entre ressources', () => {
    const { s, warehouse } = setup(); const before = s.state.gold;
    expect(s.build('warehouse', 29, 22)).toBeNull(); expect(s.state.gold).toBe(before - C.buildings.warehouse.cost);
    expect(warehouse.inventory).toEqual({ wheat: 0, iron: 0 });
    warehouse.inventory = { wheat: 20, iron: 20 }; expect(decodeSave(JSON.stringify(s.state))).not.toBeNull();
    warehouse.inventory.iron++; expect(decodeSave(JSON.stringify(s.state))).toBeNull();
  });
  it('ne téléporte ni le stock d’une foreuse ni le contenu d’un entrepôt', () => {
    const { s, drill, warehouse } = setup(); s.setDestination(drill.id, warehouse.id); advance(s, 30);
    expect(drill.stock).toBe(20); expect(warehouse.inventory!.iron).toBe(0); expect(s.state.iron).toBe(0);
    warehouse.inventory!.wheat = 8; advance(s, 60); expect(s.state.wheat).toBe(C.startingWheat); expect(warehouse.inventory!.wheat).toBe(8);
  });
  it('transporte de la foreuse à l’entrepôt sans crédit global ni indicateur doublé', () => {
    const { s, drill, warehouse } = setup(); s.setDestination(drill.id, warehouse.id); s.assign(drill.id);
    until(s, () => warehouse.inventory!.iron > 0);
    expect(s.state.iron).toBe(0); expect(s.rates.get('iron').production).toBe(0);
    expect(s.workers(drill.id)).toHaveLength(1);
  });
  it('attend à vide et transporte le blé et le fer de l’entrepôt à la mairie', () => {
    const { s, warehouse } = setup(); s.assign(warehouse.id); const v = s.state.villagers[0]; atWork(s, v, warehouse);
    advance(s, 2); expect(v.phase).toBe('working'); expect(v.cargo).toBe(0);
    warehouse.inventory = { wheat: 5, iron: 5 }; s.step(C.step);
    expect(v.cargo).toBe(5); expect(s.state.iron).toBe(0); expect(s.state.wheat).toBe(C.startingWheat);
    until(s, () => s.state.iron === 5 && s.state.wheat === C.startingWheat + 5);
    expect(warehouse.inventory).toEqual({ wheat: 0, iron: 0 });
    expect(s.rates.get('iron').production).toBe(5 / C.rateWindow); expect(s.rates.get('wheat').production).toBe(5 / C.rateWindow);
  });
  it('conserve une cargaison devant un entrepôt plein et reprend après retrait', () => {
    const { s, drill, warehouse } = setup(); warehouse.inventory = { wheat: 39, iron: 0 }; drill.stock = 5;
    s.setDestination(drill.id, warehouse.id); s.assign(drill.id); const v = s.state.villagers[0]; atWork(s, v, drill);
    s.step(C.step); expect(v.cargo).toBe(5);
    until(s, () => v.problem === 'full'); expect(warehouse.inventory).toEqual({ wheat: 39, iron: 1 }); expect(v.cargo).toBe(4);
    advance(s, 10); expect(v.cargo).toBe(4); expect(s.state.iron).toBe(0);
    const carrier = addRobot(s); s.assign(warehouse.id); atWork(s, carrier, warehouse);
    until(s, () => v.cargo === 0); expect(warehouse.inventory!.wheat + warehouse.inventory!.iron).toBeLessThanOrEqual(C.warehouseCapacity);
  });
  it('dirige le blé récolté vers l’entrepôt sans nourrir les habitants à distance', () => {
    const { s, warehouse } = setup(); s.build('field', 23, 19); const field = s.state.buildings.at(-1)!;
    s.setDestination(field.id, warehouse.id); s.assign(field.id); advance(s, 45);
    expect(warehouse.inventory!.wheat).toBeGreaterThan(0); expect(s.state.wheat).toBe(C.startingWheat); expect(s.rates.get('wheat').production).toBe(0);
  });
  it('répartit les retraits entre transporteurs sans duplication', () => {
    const { s, warehouse } = setup(); const second = addRobot(s); warehouse.inventory!.iron = 7;
    s.assign(warehouse.id); s.assign(warehouse.id);
    for (const v of s.state.villagers) atWork(s, v, warehouse);
    s.step(C.step); expect(s.state.villagers.map(v => v.cargo).sort()).toEqual([2,5]); expect(warehouse.inventory!.iron).toBe(0);
    until(s, () => s.state.iron === 7); expect(second.cargo).toBe(0);
    advance(s, 30); expect(s.state.iron).toBe(7);
  });
  it('réalise la chaîne complète et conserve le total produit', () => {
    const { s, drill, warehouse } = setup(); addRobot(s); s.setDestination(drill.id, warehouse.id); s.assign(drill.id); s.assign(warehouse.id);
    advance(s, 80);
    const total = s.state.iron + drill.stock! + warehouse.inventory!.iron + s.state.villagers.reduce((n,v) => n + (v.cargoType === 'iron' ? v.cargo : 0), 0);
    expect(total).toBeLessThanOrEqual(80); expect(total).toBeGreaterThan(20); expect(s.state.iron).toBeGreaterThan(0);
    // Stop extraction at a full store to verify conservation across subsequent deliveries.
    s.unassign(drill.id); until(s, () => !s.state.villagers.some(v => v.fieldId === null && v.cargo > 0));
    const settledTotal = s.state.iron + warehouse.inventory!.iron + s.state.villagers.reduce((n,v) => n + v.cargo, 0);
    advance(s, 60);
    expect(s.state.iron + warehouse.inventory!.iron + s.state.villagers.reduce((n,v) => n + v.cargo, 0)).toBe(settledTotal);
  });
  it('conserve la destination d’un trajet engagé puis applique la nouvelle aux cargaisons suivantes', () => {
    const { s, drill, warehouse } = setup(); drill.stock = 10; s.assign(drill.id); const v = s.state.villagers[0]; atWork(s, v, drill); s.step(C.step);
    expect(v.deliveryId).toBe(s.hall.id); s.setDestination(drill.id, warehouse.id);
    expect(v.deliveryId).toBe(s.hall.id); until(s, () => s.state.iron === 5);
    until(s, () => warehouse.inventory!.iron > 0); expect(s.state.iron).toBe(5);
  });
  it('désaffecte en conservant livraison et cargaison et refuse une double affectation', () => {
    const { s, drill, warehouse } = setup(); s.setDestination(drill.id, warehouse.id); drill.stock = 5; s.assign(drill.id);
    const v = s.state.villagers[0]; atWork(s, v, drill); s.step(C.step); s.unassign(drill.id);
    expect(v.fieldId).toBeNull(); expect(v.deliveryId).toBe(warehouse.id); expect(s.assign(warehouse.id)).toBe(false);
    until(s, () => v.cargo === 0); expect(warehouse.inventory!.iron).toBe(5); expect(s.assign(warehouse.id)).toBe(true);
  });
  it('signale un chemin devenu inaccessible et conserve le minerai jusqu’à la réouverture', () => {
    const { s, drill, warehouse } = setup(); s.setDestination(drill.id, warehouse.id); drill.stock = 5; s.assign(drill.id);
    const v = s.state.villagers[0]; atWork(s, v, drill); s.step(C.step);
    const walls: Building[] = [{ id:101,type:'field',x:25,y:20},{id:102,type:'field',x:28,y:22},{id:103,type:'field',x:25,y:24},{id:104,type:'house',x:24,y:22}];
    // Simulate an inaccessible destination; legal construction normally prevents this state.
    s.state.buildings.push(...walls); v.path = []; advance(s, 2);
    expect(v.problem).toBe('unreachable'); expect(v.cargo).toBe(5); expect(s.state.iron).toBe(0);
    s.state.buildings = s.state.buildings.filter(b => !walls.includes(b)); until(s, () => warehouse.inventory!.iron === 5);
    expect(v.cargo).toBe(0);
  });
  it('restaure la chaîne en cours, les destinations, stocks et cargaisons exactement', () => {
    const { s, drill, warehouse } = setup(); addRobot(s); s.setDestination(drill.id, warehouse.id); s.assign(drill.id); s.assign(warehouse.id); advance(s, 30.3);
    const saved = decodeSave(JSON.stringify(s.state)); expect(saved).toEqual(s.state);
    const copy = new Simulation(saved!); advance(s, 20); advance(copy, 20); expect(copy.state).toEqual(s.state);
  });
  it('rejette une destination erronée et interdit les chaînes entre deux entrepôts', () => {
    const { s, drill, warehouse } = setup(); expect(s.setDestination(drill.id, 999)).toBe(false); expect(s.setDestination(warehouse.id, s.hall.id)).toBe(false);
    drill.destinationId = 999; expect(decodeSave(JSON.stringify(s.state))).toBeNull();
  });
});
