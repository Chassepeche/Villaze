import {describe,it,expect} from 'vitest';
import {Simulation,initialState,walkable,perimeter} from './model';
import {CONFIG as C} from './config';
import {decodeSave} from './storage';
import {selectionPanel} from '../ui/panels';
function world(){return new Simulation(initialState(17));}
function advance(s:Simulation,seconds:number){for(let i=0;i<Math.round(seconds/C.step);i++)s.step(C.step);}
function field(s:Simulation,x=23,y=19){expect(s.build('field',x,y)).toBeNull();return s.state.buildings.at(-1)!;}
function atWork(s:Simulation,manual:boolean){const b=field(s),v=s.robots[0];v.x=23;v.y=18;if(manual)expect(s.commandRobot(v.id,b)).toBeNull();else expect(s.assign(b.id)).toBe(true);s.step(C.step);expect(v.phase).toBe('working');return {b,v};}
describe('commandes directes du robot',()=>{
 it('utilise une route accessible autour des obstacles et revient au mode automatique à l’arrivée',()=>{
  const s=world(),v=s.robots[0];field(s,22,22);
  expect(s.commandRobot(v.id,{x:26,y:23})).toBeNull();expect(v.path.every(p=>walkable(p,s.sites))).toBe(true);
  expect(s.available).not.toContain(v);advance(s,5);expect(v.robotCommand).toBeUndefined();expect(v.x).toBe(26);expect(v.y).toBe(23);expect(s.available).toContain(v);
 });
 it('remplace immédiatement un trajet fractionnaire sans téléportation ni traversée',()=>{
  const s=world(),v=s.robots[0];s.commandRobot(v.id,{x:30,y:21});s.step(.1);const before={x:v.x,y:v.y};
  expect(s.commandRobot(v.id,{x:18,y:24})).toBeNull();expect({x:v.x,y:v.y}).toEqual(before);s.step(.1);
  expect(Math.hypot(v.x-before.x,v.y-before.y)).toBeLessThanOrEqual(C.walkSpeed*.1+1e-8);advance(s,2);expect([v.x,v.y]).toEqual([18,24]);
 });
 it('refuse une destination hors carte, un bâtiment incompatible ou une case isolée sans perdre l’ordre précédent',()=>{
  const s=world(),v=s.robots[0];s.commandRobot(v.id,{x:24,y:24});const command=v.robotCommand;
  expect(s.commandRobot(v.id,{x:-1,y:5})).toMatch(/carte/);expect(s.commandRobot(v.id,s.hall)).toMatch(/compatible/);
  for(const [x,y] of [[39,40],[41,40],[40,39],[40,41]])s.state.buildings.push({id:s.state.nextId++,type:'inserter',x,y,arm:{direction:0,filter:'all',phase:'idle',progress:0,item:null,lastResource:'iron'}});
  s.invalidateWorld();expect(s.commandRobot(v.id,{x:40,y:40})).toMatch(/inaccessible/);expect(v.robotCommand).toBe(command);
 });
 it('annule une cible devenue occupée et conserve le robot',()=>{
  const s=world(),v=s.robots[0];s.commandRobot(v.id,{x:30,y:30});expect(s.build('house',30,30)).toBeNull();s.step(.1);
  expect(v.robotCommand).toBeUndefined();expect(v.problem).toBe('unreachable');expect(s.robots).toHaveLength(1);
 });
 it('restaure l’affectation automatique initiale après plusieurs remplacements et annulation',()=>{
  const s=world(),a=field(s),b=field(s,27,19),v=s.robots[0];s.assign(a.id);
  s.commandRobot(v.id,b);s.commandRobot(v.id,{x:28,y:23});expect(s.automateRobot(v.id)).toBe(true);expect(v.fieldId).toBe(a.id);expect(v.phase).toBe('outbound');expect(v.robotCommand).toBeUndefined();
 });
 it('respecte les capacités et ne réaffecte pas un robot déjà commandé',()=>{
  const s=world(),b=field(s),v=s.robots[0];s.state.wheat=24;s.spawn();s.spawn();v.robotCommand={kind:'move',target:{x:18,y:22},automaticSiteId:null};s.assign(b.id);s.assign(b.id);
  expect(s.workers(b.id)).toHaveLength(2);expect(s.commandRobot(v.id,b)).toMatch(/complet/);expect(s.assign(b.id)).toBe(false);
 });
 it('accélère seulement le travail manuel de 2,5 et garde la cadence automatique',()=>{
  const auto=world(),direct=world(),a=atWork(auto,false),d=atWork(direct,true);
  advance(auto,3.2);advance(direct,3.2);expect(a.v.cargo).toBe(0);expect(a.v.work).toBeCloseTo(3.2);expect(d.v.cargo).toBe(C.harvestAmount);expect(d.v.phase).toBe('returning');
  advance(auto,4.8);expect(a.v.cargo).toBe(C.harvestAmount);expect(direct.state.wheat).toBe(C.startingWheat); // harvest still has to be delivered
 });
 for(const ore of ['iron','gold'] as const)it(`applique le bonus à l’extraction manuelle de ${ore} sans crédit avant livraison`,()=>{
  const s=world(),b=s.state.deposits.find(d=>(d.ore??'iron')===ore)!,v=s.robots[0];Object.assign(v,perimeter(b,s.sites)[0]);
  const gold=s.state.gold,iron=s.state.iron;expect(s.commandRobot(v.id,b)).toBeNull();s.step(.1);
  advance(s,(ore==='gold'?C.mining.goldManualSeconds:C.miningSeconds)/C.robot.directWorkMultiplier);
  expect(v.cargo).toBe(C.miningAmount);expect(v.cargoType).toBe(ore);expect(s.state.gold).toBe(gold);expect(s.state.iron).toBe(iron);
 });
 it('arrête le bonus dès le retour à l’automatisation et ne transfère pas le travail partiel',()=>{
  const s=world(),{v}=atWork(s,true);advance(s,1);expect(v.work).toBeCloseTo(C.robot.directWorkMultiplier);s.automateRobot(v.id);expect(v.work).toBe(0);expect(v.fieldId).toBeNull();advance(s,10);expect(s.state.wheat).toBe(C.startingWheat);
 });
 it('livre physiquement une cargaison existante avant une nouvelle tâche et conserve sa destination',()=>{
  const s=world(),{v}=atWork(s,true);advance(s,3.2);const destination=v.deliveryId,b=field(s,27,19);
  expect(s.commandRobot(v.id,b)).toBeNull();expect(v.phase).toBe('returning');expect(v.deliveryId).toBe(destination);expect(v.cargo).toBe(1);expect(s.state.wheat).toBe(C.startingWheat);
  advance(s,3);expect(s.state.wheat).toBe(C.startingWheat+1);expect(v.fieldId).toBe(b.id);
 });
 it('permet un déplacement chargé et conserve la livraison lors de son annulation',()=>{
  const s=world(),{v}=atWork(s,true);advance(s,3.2);const destination=v.deliveryId;s.commandRobot(v.id,{x:25,y:24});s.step(.1);
  expect(v.cargo).toBe(1);expect(v.deliveryId).toBe(destination);s.automateRobot(v.id);expect(v.phase).toBe('returning');advance(s,5);expect(s.state.wheat).toBe(C.startingWheat+1);
 });
 it('transporte depuis les machines sans accélérer leur cadence ni créer du stock',()=>{
  const s=world(),b=s.state.deposits[0];s.state.iron=100;expect(s.build('drill',b.x,b.y)).toBeNull();const drill=s.state.buildings.at(-1)!,v=s.robots[0];
  s.commandRobot(v.id,drill);advance(s,2);expect(drill.stock!+v.cargo).toBe(2);expect(v.work).toBe(0);
 });
 it('attend une machine vide et respecte la réserve alimentaire d’un entrepôt',()=>{
  const s=world();expect(s.build('warehouse',23,23)).toBeNull();const b=s.state.buildings.at(-1)!,v=s.robots[0];b.inventory!.wheat=10;b.minimumFood=10;expect(s.commandRobot(v.id,b)).toBeNull();advance(s,15);expect(b.inventory!.wheat).toBe(10);expect(v.cargo).toBe(0);expect(v.robotCommand?.kind).toBe('work');
 });
 it('abandonne proprement une tâche détruite ou remplacée par une machine',()=>{
  const s=world(),b=field(s),v=s.robots[0];s.commandRobot(v.id,b);expect(s.demolish(b.id)).toBeNull();s.step(.1);expect(v.robotCommand).toBeUndefined();expect(v.fieldId).toBeNull();
  const next=field(s);s.commandRobot(v.id,next);s.state.iron=100;expect(s.build('harvester',next.x,next.y)).toBeNull();s.step(.1);expect(v.robotCommand).toBeUndefined();
 });
 it('ne commande pas les humains et ne crée ni nourriture consommée ni second robot',()=>{
  const s=world();s.state.wheat=12;s.spawn();const human=s.humans[0];expect(s.commandRobot(human.id,{x:20,y:22})).not.toBeNull();s.commandRobot(s.robots[0].id,{x:25,y:25});advance(s,2);expect(s.robots).toHaveLength(1);expect(s.robots[0].food).toBeNull();expect(s.rescue()).not.toBeNull();
 });
 it('sauvegarde et recharge un trajet fractionnaire, une production et les anciennes sauvegardes',()=>{
  const s=world(),v=s.robots[0];s.commandRobot(v.id,{x:25,y:24});s.step(.1);let decoded=decodeSave(JSON.stringify(s.state));expect(decoded).not.toBeNull();const restored=new Simulation(decoded!);advance(restored,4);expect(restored.robots[0].robotCommand).toBeUndefined();
  const b=field(s);s.commandRobot(v.id,b);decoded=decodeSave(JSON.stringify(s.state));expect(decoded?.villagers[0].robotCommand).toEqual(v.robotCommand);
  delete v.robotCommand;v.fieldId=null;v.phase='idle';expect(decodeSave(JSON.stringify(s.state))).not.toBeNull();
 });
 it('sauvegarde le retrait d’une ressource de convoyeur dès le tick de récupération',()=>{
  const s=world(),v=s.robots[0];s.state.iron=20;expect(s.buildConveyors([{x:22,y:22}])).toBeNull();
  const belt=s.state.conveyors[0];belt.item={id:s.state.nextId++,resource:'iron',entry:3,progress:.5};
  v.x=22;v.y=21;expect(s.commandRobot(v.id,belt)).toBeNull();
  for(let i=0;i<5;i++){s.step(.1);expect(decodeSave(JSON.stringify(s.state))).not.toBeNull();}
  expect(v.robotCommand).toBeUndefined();expect(belt.item).toBeNull();expect(v.cargo).toBe(1);
 });
 it('valide strictement les commandes des sauvegardes',()=>{
  for(const bad of [{kind:'move',target:{x:NaN,y:1},automaticSiteId:null},{kind:'work',siteId:99,automaticSiteId:null},{kind:'teleport',automaticSiteId:null}]){
   const s=world();s.robots[0].robotCommand=bad as any;expect(decodeSave(JSON.stringify(s.state))).toBeNull();
  }
 });
 it('affiche la commande, le bonus, l’exemption alimentaire et le retour automatique',()=>{
  const s=world(),v=s.robots[0];s.commandRobot(v.id,{x:25,y:24});const html=selectionPanel(s,v.id);expect(html).toContain('×2,5');expect(html).toContain('Déplacement vers (25, 24)');expect(html).toContain('robot exempté');expect(html).toContain('robot-auto');
 });
});
