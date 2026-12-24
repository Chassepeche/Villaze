import {describe,it,expect} from 'vitest';
import {Simulation,initialState,perimeter,type Building,type Villager} from './model';
import {CONFIG as C} from './config';
import {newFood,exportedWheat} from './food';
import {decodeSave} from './storage';
const advance=(s:Simulation,t:number)=>{for(let i=0;i<Math.round(t/.1);i++)s.step(.1);};
function world(){const s=new Simulation(initialState(1));s.state.gold=10000;s.state.iron=1000;s.state.wheat=100;return s;}
function human(s:Simulation,x=18,y=21){s.state.wheat+=12;expect(s.spawn()).toBeNull();const v=s.humans.at(-1)!;v.x=x;v.y=y;return v;}
function warehouse(s:Simulation,x:number,y:number,wheat:number){expect(s.build('warehouse',x,y)).toBeNull();const b=s.state.buildings.at(-1)!;b.inventory!.wheat=wheat;return b;}
function due(v:Villager){v.food!.mealClock=C.foodSeconds-.1;}
describe('repas locaux, réservations et activités suspendues',()=>{
 it('réserve sans consommer à distance et choisit le chemin le plus court',()=>{const s=world(),near=warehouse(s,50,50,3),v=human(s,53,50);due(v);s.step(.1);expect(v.food!.targetId).toBe(near.id);expect(s.reservedFood(near.id)).toBe(1);expect(near.inventory!.wheat).toBe(3);advance(s,3);expect(near.inventory!.wheat).toBe(2);expect(v.food!.hungryFor).toBeNull();expect(s.state.wheat).toBe(100);});
 it('ne réserve que les unités disponibles et protège le blé des exports et recrutements',()=>{const s=world();s.state.wheat=0;const w=warehouse(s,40,40,3);s.build('house',10,10);const humans=Array.from({length:5},(_,i)=>human(s,45+i,40));s.state.wheat=0;humans.forEach(due);s.step(.1);expect(humans.filter(v=>v.food!.targetId===w.id)).toHaveLength(3);expect(s.reservedFood(w.id)).toBe(3);expect(s.exportable(w,'wheat')).toBe(0);expect(s.takeAt(w,'wheat','iron')).toBeNull();expect(w.inventory!.wheat).toBe(3);});
 it('calcule le stock exportable sans soustraire deux fois minimum et réservations',()=>{expect(exportedWheat(25,15,3)).toBe(10);expect(exportedWheat(25,15,20)).toBe(5);const s=world(),w=warehouse(s,40,40,25);expect(s.setMinimumFood(w.id,15)).toBe(true);expect(s.exportable(w,'wheat')).toBe(10);expect(s.setMinimumFood(w.id,41)).toBe(false);for(let i=0;i<10;i++)expect(s.takeAt(w,'wheat','iron')).not.toBeNull();expect(s.takeAt(w,'wheat','iron')).toBeNull();expect(w.inventory!.wheat).toBe(15);});
 it('permet de manger le minimum stratégique et reprend un travail inachevé au bon lieu',()=>{const s=world(),w=warehouse(s,26,22,10);s.setMinimumFood(w.id,10);s.build('field',23,19);const field=s.state.buildings.at(-1)!;const v=human(s,23,21);s.state.villagers=[v];s.assign(field.id);v.phase='working';v.work=3;due(v);s.step(.1);expect(v.food!.targetId).toBe(w.id);expect(v.work).toBe(3);advance(s,4);expect(v.food!.hungryFor).toBeNull();expect(w.inventory!.wheat).toBe(9);expect(v.fieldId).toBe(field.id);advance(s,1);expect(v.phase).toBe('working');expect(v.work).toBeGreaterThan(3);});
 it('préserve cargaison et destination pendant le déplacement alimentaire',()=>{const s=world(),w=warehouse(s,50,50,2),v=human(s,53,50);v.cargo=5;v.cargoType='iron';v.phase='returning';v.deliveryId=s.hall.id;due(v);s.step(.1);expect(v.cargo).toBe(5);advance(s,3);expect(v.food!.hungryFor).toBeNull();expect(v.cargo).toBe(5);expect(v.deliveryId).toBe(s.hall.id);expect(s.state.iron).toBe(1000);advance(s,30);expect(s.state.iron).toBe(1005);});
 it('maintient la cadence de 30 secondes malgré un repas retardé par le trajet',()=>{const s=world(),w=warehouse(s,50,50,10),v=human(s,60,50);due(v);advance(s,5);expect(v.food!.hungryFor).toBeNull();expect(v.food!.mealClock).toBeGreaterThan(4);expect(w.inventory!.wheat).toBe(9);advance(s,26);expect(w.inventory!.wheat).toBeLessThanOrEqual(8);});
 it('libère une réservation lorsqu’une réserve disparaît',()=>{const s=world(),w=warehouse(s,50,50,2),v=human(s,55,50);due(v);s.step(.1);expect(v.food!.targetId).toBe(w.id);s.state.buildings=s.state.buildings.filter(b=>b!==w);s.step(.1);expect(v.food!.targetId).toBeNull();expect(s.reservedFood(w.id)).toBe(0);advance(s,.2);expect(v.food!.targetId).toBe(s.hall.id);});
 it('libère une réservation si le chemin devient inaccessible',()=>{const s=world(),w=warehouse(s,50,50,2),v=human(s,55,50);due(v);s.step(.1);const walls:Building[]=[{id:100,type:'field',x:49,y:48},{id:101,type:'field',x:49,y:52},{id:102,type:'house',x:48,y:50},{id:103,type:'house',x:52,y:50}];s.state.buildings.push(...walls);s.invalidateWorld();s.step(.1);expect(v.food!.targetId).toBeNull();expect(s.reservedFood(w.id)).toBe(0);});
 it('ne laisse pas un bras ni un travailleur voler du blé réservé',()=>{const s=world(),w=warehouse(s,40,40,1),v=human(s,45,40);due(v);s.step(.1);expect(s.exportable(w,'wheat')).toBe(0);expect(s.takeAt(w,'wheat','iron')).toBeNull();s.state.wheat=12;v.food!.targetId=s.hall.id;v.food!.path=[];s.step(.1);expect(s.growthError()).not.toBeNull();});
 it('gère la famine individuellement et libère cargaison et réservation au décès',()=>{const s=world(),safe=human(s,18,21),remote=human(s,70,70);s.state.wheat=1;due(safe);due(remote);remote.cargo=3;remote.cargoType='iron';advance(s,2);expect(safe.food!.hungryFor).toBeNull();expect(remote.food!.hungryFor).not.toBeNull();advance(s,88);expect(s.state.villagers).not.toContain(remote);expect(s.state.lostCargo.iron).toBe(3);expect(s.robots).toHaveLength(1);});
 it('peut mourir en trajet malgré une réserve distante abondante',()=>{const s=world(),v=human(s,98,98);due(v);s.step(.1);expect(v.food!.targetId).toBe(s.hall.id);v.food!.hungryFor=89.9;const wheat=s.state.wheat;s.step(.1);expect(s.state.villagers).not.toContain(v);expect(s.reservedFood(s.hall.id)).toBe(0);expect(s.state.wheat).toBe(wheat);});
 it('rend le blé réservé physiquement consommable uniquement une fois',()=>{const s=world(),v=human(s,18,21);s.state.wheat=1;due(v);advance(s,5);expect(s.state.wheat).toBe(0);expect(s.reservedFood(s.hall.id)).toBe(0);const snapshot=s.state.wheat;advance(s,5);expect(s.state.wheat).toBe(snapshot);});
 it('sauvegarde en route vers un repas et poursuit sans perte ni duplication',()=>{const s=world();s.state.villagers=s.state.villagers.filter(v=>v.kind!=='robot');const w=warehouse(s,50,50,3),v=human(s,58,50);v.cargo=2;v.cargoType='iron';v.phase='returning';v.deliveryId=s.hall.id;due(v);advance(s,.7);const saved=decodeSave(JSON.stringify(s.state));expect(saved).toEqual(s.state);const copy=new Simulation(saved!);advance(s,3);advance(copy,3);expect(copy.state).toEqual(s.state);expect(w.inventory!.wheat).toBe(2);});
 it('la recherche se fait à intervalle configurable et les robots ne réservent jamais',()=>{const s=world(),v=human(s,40,40);s.state.wheat=0;due(v);s.step(.1);expect(v.food!.retry).toBe(C.foodRetrySeconds);advance(s,.5);expect(v.food!.retry).toBeCloseTo(C.foodRetrySeconds-.5);expect(s.robots[0].food).toBeNull();});
 it('compare les chemins praticables plutôt que la distance géométrique',()=>{
  const s=world(),near=warehouse(s,50,50,2),far=warehouse(s,57,50,2),v=human(s,53,50);
  for(let y=42;y<=58;y+=2)s.state.buildings.push({id:s.state.nextId++,type:'house',x:52,y});
  v.x=54;s.invalidateWorld();due(v);s.step(.1);expect(v.food!.targetId).toBe(far.id);expect(s.reservedFood(near.id)).toBe(0);
 });
 it('partage atomiquement le stock entre bras, transporteur et réservations',()=>{
  const s=world(),w=warehouse(s,40,40,3),v=human(s,47,40),robot=s.robots[0];
  due(v);s.step(.1);expect(s.reservedFood(w.id)).toBe(1);
  expect(s.build('inserter',42,40,1)).toBeNull();
  expect(s.assign(w.id)).toBe(true);robot.x=39;robot.y=40;robot.phase='working';
  s.step(.1);const arm=s.state.buildings.at(-1)!.arm!;
  expect(arm.item!.resource).toBe('wheat');expect(robot.cargo).toBe(1);
  expect(w.inventory!.wheat).toBe(1);expect(s.exportable(w,'wheat')).toBe(0);
  advance(s,4);expect(v.food!.hungryFor).toBeNull();expect(w.inventory!.wheat).toBe(0);
 });
 it('reprend une nouvelle affectation après le repas sans perdre sa cargaison',()=>{
  const s=world(),w=warehouse(s,50,50,4),v=human(s,55,50);s.state.villagers=[v];
  expect(s.build('field',46,48)).toBeNull();const field=s.state.buildings.at(-1)!;
  expect(s.assign(field.id)).toBe(true);v.cargo=2;v.cargoType='iron';v.phase='returning';v.deliveryId=s.hall.id;due(v);s.step(.1);
  expect(s.unassign(field.id)).toBe(true);advance(s,3);
  expect(v.food!.hungryFor).toBeNull();expect(v.fieldId).toBeNull();expect(v.cargo).toBe(2);expect(v.deliveryId).toBe(s.hall.id);
  expect(w.inventory!.wheat).toBe(3);
 });

});
