import {describe,it,expect} from 'vitest';
import {Simulation,initialState,createDeposits,type Building} from './model';
import {CONFIG as C} from './config';
import {decodeSave} from './storage';
const advance=(s:Simulation,t:number)=>{for(let i=0;i<Math.round(t/.1);i++)s.step(.1);};
function world(){const s=new Simulation(initialState(1));s.state.gold=10000;s.state.iron=10000;s.state.wheat=100;s.state.villagers=[];s.state.deposits=createDeposits(s.state.buildings,[],1);return s;}
function build(s:Simulation,type:Parameters<Simulation['build']>[0],x:number,y:number,d:0|1|2|3=0){expect(s.build(type,x,y,d)).toBeNull();return s.state.buildings.at(-1)!;}
function line(s:Simulation,p:number[][]){expect(s.buildConveyors(p.map(([x,y])=>({x,y})))).toBeNull();}
function totals(s:Simulation){const result={wheat:s.state.wheat+s.state.lostCargo.wheat,iron:s.state.iron+s.state.lostCargo.iron};for(const b of s.state.buildings){if(b.inventory){result.wheat+=b.inventory.wheat;result.iron+=b.inventory.iron;}if(b.type==='drill')result.iron+=b.stock!;if(b.type==='harvester')result.wheat+=b.stock!;if(b.arm?.item&&b.arm.item.resource!=='gold')result[b.arm.item.resource]++;}for(const belt of s.state.conveyors)if(belt.item&&belt.item.resource!=='gold')result[belt.item.resource]++;for(const v of s.state.villagers)if(v.cargoType!=='gold')result[v.cargoType]+=v.cargo;return result;}
function ironChain(s:Simulation){s.state.deposits[0].x=24;s.state.deposits[0].y=23;s.invalidateWorld();const machine=build(s,'drill',24,23);build(s,'inserter',23,23,3);line(s,[[22,23],[21,23],[20,23],[20,22]]);build(s,'inserter',20,21,0);return machine;}
function wheatChain(s:Simulation){build(s,'field',26,16);const machine=build(s,'harvester',26,16);build(s,'inserter',27,18,2);line(s,[[27,19],[28,19],[29,19],[30,19],[31,19]]);build(s,'inserter',32,19,1);const warehouse=build(s,'warehouse',33,18);return {machine,warehouse};}
describe('chaînes complètes et sauvegardes V0.4',()=>{
 it('livre Foreuse → Bras → Convoyeurs → Bras → Hôtel de ville',()=>{const s=world(),m=ironChain(s),start=s.state.iron;advance(s,1);expect(s.state.iron).toBe(start);advance(s,30);expect(s.state.iron).toBeGreaterThan(start+10);expect(m.stock).toBeLessThan(20);});
 it('alimente physiquement un humain via Moissonneuse → Bras → Convoyeurs → Bras → Entrepôt',()=>{const s=world(),{warehouse}=wheatChain(s);s.spawn();const v=s.humans[0];v.x=35;v.y=20;s.state.wheat=0;advance(s,29);expect(warehouse.inventory!.wheat).toBeGreaterThan(0);const before=warehouse.inventory!.wheat;advance(s,5);expect(v.food!.hungryFor).toBeNull();expect(v.food!.mealClock).toBeLessThan(5);expect(s.state.wheat).toBe(0);expect(s.state.villagers).toContain(v);expect(warehouse.inventory!.wheat).toBeLessThanOrEqual(before+3);});
 it('fusionne deux productions sans changer la direction du convoyeur principal',()=>{const s=world(),source=build(s,'warehouse',40,38);source.inventory!.iron=40;build(s,'inserter',42,39,1);line(s,[[43,39],[44,39],[44,38]]);build(s,'inserter',44,37,0);const target=build(s,'warehouse',43,35);build(s,'field',40,43);build(s,'harvester',40,43);build(s,'inserter',41,42,0);line(s,[[41,41],[42,41],[43,41],[44,41],[44,40],[44,39]]);advance(s,60);expect(target.inventory!.wheat).toBeGreaterThan(0);expect(target.inventory!.iron).toBeGreaterThan(0);expect(target.inventory!.wheat+target.inventory!.iron).toBeLessThanOrEqual(40);expect(s.beltAt({x:44,y:39})!.direction).toBe(0);});
 it('sauvegarde pendant un transfert sans perdre ni dupliquer les items',()=>{const s=world();ironChain(s);wheatChain(s);advance(s,4.3);const saved=decodeSave(JSON.stringify(s.state));expect(saved).toEqual(s.state);const copy=new Simulation(saved!);advance(s,40);advance(copy,40);expect(copy.state).toEqual(s.state);expect(totals(copy)).toEqual(totals(s));});
 it('migre les trois gisements de V0.3.2 sans modifier bâtiments, cargaisons ou destinations',()=>{const s=world();s.state.villagers=initialState(1).villagers;s.state.villagers[0].kind='human';const w=build(s,'warehouse',40,40);build(s,'field',23,19);s.setDestination(s.state.buildings.at(-1)!.id,w.id);const data=JSON.parse(JSON.stringify(s.state));data.version=3;data.deposits=data.deposits.slice(0,3);delete data.conveyors;for(const b of data.buildings)delete b.minimumFood;for(const v of data.villagers){delete v.food;v.cargo=3;v.cargoType='wheat';v.phase='returning';v.deliveryId=1;}data.shortage=true;data.famineClock=88;const original=structuredClone(data);const migrated=decodeSave(JSON.stringify(data))!;expect(migrated).not.toBeNull();expect(migrated.version).toBe(5);expect(migrated.deposits.slice(0,3)).toEqual(original.deposits);expect(migrated.deposits).toHaveLength(3);expect(migrated.buildings.map(b=>[b.id,b.type,b.x,b.y,b.destinationId])).toEqual(original.buildings.map((b:Building)=>[b.id,b.type,b.x,b.y,b.destinationId]));expect(migrated.villagers[0].cargo).toBe(3);expect(migrated.villagers[0].food!.hungryFor).toBeNull();expect(migrated.villagers[0].food!.mealClock).toBe(0);expect(decodeSave(JSON.stringify(migrated))).toEqual(migrated);});
 it('simule une demi-heure de chaînes et repas locaux avec conservation exacte',()=>{
  const s=world(),iron=ironChain(s),{machine:wheat}=wheatChain(s);
  for(let i=0;i<2;i++){expect(s.spawn()).toBeNull();const v=s.humans.at(-1)!;v.x=35+i;v.y=20;}
  const initial=totals(s),produced={wheat:0,iron:0};let eaten=0;
  for(let tick=0;tick<18000;tick++){
   for(const id of [iron.id,wheat.id]){const b=s.state.buildings.find(b=>b.id===id)!;const r=b.type==='drill'?'iron':'wheat',sec=b.type==='drill'?C.drillSeconds:C.harvesterSeconds;if(b.stock!<20&&b.productionClock!+.1+1e-8>=sec)produced[r]++;}
   const clocks=s.humans.map(v=>v.food!.mealClock);s.step(.1);
   s.humans.forEach((v,i)=>{if(v.food!.mealClock<clocks[i])eaten++;});
   if(tick===7777){const restored=decodeSave(JSON.stringify(s.state));expect(restored).not.toBeNull();s.state=restored!;}
   if(tick%1000===0)expect(totals(s)).toEqual({wheat:initial.wheat+produced.wheat-eaten,iron:initial.iron+produced.iron});
  }
  expect(s.humans).toHaveLength(2);expect(eaten).toBeGreaterThanOrEqual(118);expect(s.state.lostCargo).toEqual({wheat:0,iron:0});
  expect(totals(s)).toEqual({wheat:initial.wheat+produced.wheat-eaten,iron:initial.iron+produced.iron});expect(s.state.iron).toBeGreaterThan(initial.iron+1000);
 });

});
