import {describe,it,expect} from 'vitest';
import {CONFIG as C,type Buildable} from './config';
import {Simulation,initialState,type Building} from './model';
import {decodeSave} from './storage';
import {newFood} from './food';
function world(){const s=new Simulation(initialState(1));s.state.gold=10000;s.state.iron=10000;s.state.wheat=1000;return s;}
function build(s:Simulation,type:Buildable,x=30,y=30){expect(s.build(type,x,y)).toBeNull();return s.state.buildings.at(-1)!;}
function target(s:Simulation,type:Buildable|'conveyor'){
 if(type==='conveyor'){expect(s.buildConveyors([{x:30,y:30}])).toBeNull();return s.state.conveyors.at(-1)!;}
 if(type==='harvester')build(s,'field');
 if(type==='drill'){const d=s.state.deposits[0];return build(s,type,d.x,d.y);}
 return build(s,type);
}
function totals(s:Simulation){const t={wheat:s.state.wheat,iron:s.state.iron};for(const b of s.state.buildings){if(b.inventory){t.wheat+=b.inventory.wheat;t.iron+=b.inventory.iron;}if(b.type==='drill')t.iron+=b.stock!;if(b.type==='harvester')t.wheat+=b.stock!;if(b.arm?.item&&b.arm.item.resource!=='gold')t[b.arm.item.resource]++;}for(const b of s.state.conveyors)if(b.item&&b.item.resource!=='gold')t[b.item.resource]++;for(const v of s.state.villagers)if(v.cargoType!=='gold')t[v.cargoType]+=v.cargo;return t;}
function run(s:Simulation,seconds:number){let meals=0;for(let i=0;i<Math.round(seconds/.1);i++){const clocks=new Map(s.humans.map(v=>[v.id,v.food!.mealClock]));s.step(.1);for(const v of s.humans)if(v.food!.mealClock<(clocks.get(v.id)??0))meals++;}return meals;}
const types=[...Object.keys(C.buildings).filter(t=>t!=='hall'&&t!=='deposit'),'conveyor'] as (Buildable|'conveyor')[];
describe('démolition centralisée et conservation',()=>{
 it.each(types)('démonte et reconstruit %s sans remboursement inventé',type=>{
  const s=world(),b=target(s,type),before=totals(s),plan=s.demolitionPlan(b.id)!;
  expect(s.demolish(b.id)).toBeNull();expect(totals(s)).toEqual({wheat:before.wheat,iron:before.iron+plan.refund});
  expect(s.demolish(b.id)).not.toBeNull();expect(s.demolitionPlan(b.id)).toBeNull();
  if(type==='drill')expect(s.objectAt(b)?.type).toBe('deposit');else if(type==='harvester')expect(s.objectAt(b)?.type).toBe('field');else expect(s.objectAt(b)).toBeUndefined();
  if(type==='conveyor')expect(s.buildConveyors([{x:b.x,y:b.y}])).toBeNull();else expect(s.build(type,b.x,b.y)).toBeNull();
  expect(decodeSave(JSON.stringify(s.state))).toEqual(s.state);
 });
 it('protège le hall, les gisements et les champs sous une machine dans toutes les entrées',()=>{
  const s=world(),f=build(s,'field');build(s,'harvester');const snapshot=structuredClone(s.state);
  for(const id of [s.hall.id,s.state.deposits[0].id,f.id,9999])for(const action of [s.demolish.bind(s),s.removeMachine.bind(s),s.removeConveyor.bind(s)])expect(action(id)).not.toBeNull();
  expect(s.state).toEqual(snapshot);
 });
 it('sépare les deux couches, même après une double action',()=>{
  const s=world(),f=build(s,'field'),m=build(s,'harvester');expect(s.demolish(m.id)).toBeNull();expect(s.demolish(m.id)).not.toBeNull();expect(s.objectAt(f)?.id).toBe(f.id);expect(s.demolish(f.id)).toBeNull();
 });
 it('libère un champ exploité et préserve cargaison et livraison',()=>{
  const s=world(),f=build(s,'field');s.assign(f.id);const v=s.state.villagers[0];v.cargo=1;v.phase='returning';v.deliveryId=s.hall.id;
  expect(s.demolish(f.id)).toBeNull();expect(v.fieldId).toBeNull();expect(v.cargo).toBe(1);expect(v.deliveryId).toBe(s.hall.id);expect(v.path).toEqual([]);expect(s.build('field',f.x,f.y)).toBeNull();
 });
 it('attend un relogement puis supprime la maison sans tuer les habitants',()=>{
  const s=world(),house=build(s,'house');for(let i=0;i<3;i++)expect(s.spawn()).toBeNull();
  const before=structuredClone(s.state);expect(s.demolitionPlan(house.id)!.missingPlaces).toBe(1);expect(s.demolish(house.id)).not.toBeNull();expect(s.state).toEqual(before);
  expect(s.demolish(house.id,true)).toBeNull();run(s,1);expect(s.state.buildings).toContain(house);expect(s.spawn()).not.toBeNull();build(s,'house',35,30);run(s,.1);expect(s.state.buildings).not.toContain(house);expect(s.humans).toHaveLength(3);
 });
 it('réévalue les stocks et la capacité au moment de confirmer',()=>{
  const s=world(),m=target(s,'drill') as Building,preview=s.demolitionPlan(m.id)!;expect(preview.waiting).toBeNull();m.stock=1;
  const before=structuredClone(s.state);expect(s.demolish(m.id)).not.toBeNull();expect(s.demolish(m.id,true,preview)).not.toBeNull();expect(s.state).toEqual(before);
  expect(s.demolish(m.id,true)).toBeNull();expect(s.demolish(m.id,true)).not.toBeNull();
 });
 it('vide une machine, bloque la production, les nouvelles entrées et permet d’annuler',()=>{
  const s=world(),m=target(s,'drill') as Building;m.stock=20;expect(s.demolish(m.id,true)).toBeNull();
  const clock=m.productionClock;run(s,1);expect(m.stock).toBe(20);expect(m.productionClock).toBe(clock);expect(s.cancelDemolition(m.id)).toBeNull();expect(s.cancelDemolition(m.id)).not.toBeNull();expect(m.demolishing).toBeUndefined();
 });
 it('vide un entrepôt plein malgré son minimum, protège les repas et redirige les cargaisons',()=>{
  const s=world(),w=build(s,'warehouse',26,22),f=build(s,'field',30,20);w.inventory={wheat:25,iron:15};w.minimumFood=25;s.setDestination(f.id,w.id);
  expect(s.spawn()).toBeNull();const human=s.humans[0];human.x=31;human.y=23;human.food={...newFood(),mealClock:30,hungryFor:0,targetId:w.id};s.step(0);
  const bot=s.robots[0];bot.cargo=2;bot.cargoType='iron';bot.deliveryId=w.id;bot.phase='returning';
  const before=totals(s);expect(s.demolish(w.id,true)).toBeNull();expect(s.exportable(w,'wheat')).toBe(24);expect(s.reservedFood(w.id)).toBe(1);expect(bot.deliveryId).toBe(s.hall.id);expect(f.destinationId).toBe(s.hall.id);
  expect(s.putAt(w,{id:s.state.nextId++,resource:'iron',entry:0,progress:0})).toBe(false);expect(s.setDestination(f.id,w.id)).toBe(false);
  const meals=run(s,120);expect(s.state.buildings).not.toContain(w);expect(totals(s)).toEqual({wheat:before.wheat-meals,iron:before.iron});expect(s.state.lostCargo).toEqual({wheat:0,iron:0});expect(decodeSave(JSON.stringify(s.state))).not.toBeNull();
 });
 it('reprend correctement après un repas lorsque le lieu de travail a disparu',()=>{
  const s=world(),f=build(s,'field',30,30),w=build(s,'warehouse',35,30);w.inventory!.wheat=3;s.spawn();const v=s.humans[0];s.state.villagers=[v];s.assign(f.id);v.cargo=2;v.cargoType='iron';v.phase='returning';v.deliveryId=s.hall.id;v.x=40;v.y=30;v.food!.mealClock=30;s.step(.1);expect(v.food!.targetId).toBe(w.id);
  expect(s.demolish(f.id)).toBeNull();run(s,4);expect(v.food!.hungryFor).toBeNull();expect(v.fieldId).toBeNull();expect(v.cargo).toBe(2);expect(v.deliveryId).toBe(s.hall.id);expect(decodeSave(JSON.stringify(s.state))).not.toBeNull();
 });
 it('récupère physiquement un bras chargé sans sortie',()=>{
  const s=world(),b=build(s,'inserter');b.arm!.phase='loaded';b.arm!.progress=.5;b.arm!.item={id:s.state.nextId++,resource:'iron',progress:0,entry:0};const before=totals(s);
  expect(s.demolish(b.id,true)).toBeNull();expect(s.state.iron).toBe(before.iron-1);run(s,40);expect(s.state.buildings).not.toContain(b);expect(totals(s)).toEqual({wheat:before.wheat,iron:before.iron+3});
 });
 it('démonte une chaîne bouchée sans perdre les deux ressources',()=>{
  const s=world();s.buildConveyors([{x:25,y:25},{x:26,y:25}]);for(const [i,b] of s.state.conveyors.entries())b.item={id:s.state.nextId++,resource:i?'iron':'wheat',progress:1,entry:3};const ids=s.state.conveyors.map(b=>b.id),before=totals(s);
  for(const id of ids)expect(s.demolish(id,true)).toBeNull();run(s,40);expect(s.state.conveyors).toHaveLength(0);expect(totals(s)).toEqual({wheat:before.wheat,iron:before.iron+2});
 });
 it('préserve annulation, opérations différées et réservations à la sauvegarde',()=>{
  const s=world(),w=build(s,'warehouse',26,22);w.inventory={wheat:10,iron:10};w.minimumFood=10;expect(s.demolish(w.id,true)).toBeNull();run(s,1);
  const loaded=decodeSave(JSON.stringify(s.state));expect(loaded).toEqual(s.state);const copy=new Simulation(loaded!);run(s,3);run(copy,3);expect(copy.state).toEqual(s.state);
  expect(copy.cancelDemolition(w.id)).toBeNull();expect(copy.state.buildings.find(b=>b.id===w.id)!.minimumFood).toBe(10);expect(decodeSave(JSON.stringify(copy.state))).not.toBeNull();
 });
 it('migre une V0.4 sans toucher aux stocks, travailleurs ou coordonnées',()=>{
  const s=world();build(s,'field');const raw=JSON.parse(JSON.stringify(s.state));raw.version=4;const migrated=decodeSave(JSON.stringify(raw))!;expect(migrated).toEqual({...raw,version:5});expect(migrated.villagers).toEqual(raw.villagers);
 });
 it('restaure un repas réservé et une cargaison pendant une vidange différée',()=>{
  const s=world(),w=build(s,'warehouse',26,22);w.inventory!.wheat=1;expect(s.spawn()).toBeNull();
  const v=s.humans[0];v.x=32;v.y=24;v.cargo=2;v.cargoType='iron';v.phase='returning';v.deliveryId=w.id;v.food!.mealClock=30;s.step(.1);
  expect(v.food!.targetId).toBe(w.id);expect(s.demolish(w.id,true)).toBeNull();expect(v.deliveryId).toBe(s.hall.id);run(s,.3);
  const restored=decodeSave(JSON.stringify(s.state));expect(restored).toEqual(s.state);const copy=new Simulation(restored!);run(s,3);run(copy,3);expect(copy.state).toEqual(s.state);
  expect(s.state.buildings).not.toContain(w);expect(s.reservedFood(w.id)).toBe(0);expect(v.food!.hungryFor).toBeNull();expect(v.cargo).toBe(2);expect(v.deliveryId).toBe(s.hall.id);
 });
 it('poursuit une récupération après un repas, même après rechargement',()=>{
  const s=world();s.state.villagers=[];const w=build(s,'warehouse',32,25);w.inventory!.wheat=2;s.spawn();const v=s.humans[0];v.x=30;v.y=25;v.food!.mealClock=30;
  s.buildConveyors([{x:30,y:26}]);const b=s.state.conveyors[0];b.item={id:s.state.nextId++,resource:'iron',entry:0,progress:1};const before=totals(s);
  expect(s.demolish(b.id,true)).toBeNull();s.step(.1);expect(v.food!.targetId).toBe(w.id);expect(v.fieldId).toBe(b.id);
  const restored=decodeSave(JSON.stringify(s.state));expect(restored).toEqual(s.state);const copy=new Simulation(restored!);const meals=run(copy,30);
  expect(copy.state.conveyors).toHaveLength(0);expect(copy.state.villagers[0].cargo).toBe(0);expect(totals(copy)).toEqual({wheat:before.wheat-meals,iron:before.iron+1});
 });
 it('démonte une chaîne complète avec un bras chargé et sa destination retirée',()=>{
  const s=world(),d=s.state.deposits[0];const drill=build(s,'drill',d.x,d.y),arm=build(s,'inserter',30,30),w=build(s,'warehouse',32,30);drill.stock=5;
  arm.arm!.direction=1;arm.arm!.phase='loaded';arm.arm!.progress=.5;arm.arm!.item={id:s.state.nextId++,resource:'iron',entry:0,progress:0};const before=totals(s);
  for(const id of [w.id,arm.id,drill.id])expect(s.demolish(id,true)).toBeNull();run(s,70);
  expect(s.state.buildings.map(b=>b.id)).toEqual([s.hall.id]);expect(s.objectAt(d)?.type).toBe('deposit');expect(totals(s)).toEqual({wheat:before.wheat,iron:before.iron+3});
 });

});
