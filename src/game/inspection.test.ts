import {describe,it,expect} from 'vitest';
import {Simulation,initialState} from './model';
import {constructionTemplate,inspectFlow} from './inspection';
function world(){const s=new Simulation(initialState(1));s.state.gold=10000;s.state.iron=10000;s.state.villagers=[];return s;}
describe('retouches V0.4.1',()=>{
 it('A — réutilise uniquement les paramètres autorisés et conserve les coûts',()=>{
  const s=world();s.build('inserter',30,30,3,'wheat');const source=s.state.buildings.at(-1)!;
  source.arm!.progress=.3;source.arm!.phase='loaded';source.arm!.item={id:s.state.nextId++,resource:'iron',entry:0,progress:0};
  const template=constructionTemplate(s,{x:30,y:30})!,before=s.state.iron;
  expect(template).toEqual({type:'inserter',direction:3,filter:'wheat'});expect(s.build('inserter',32,30,template.direction,template.filter)).toBeNull();
  const copy=s.state.buildings.at(-1)!;expect(copy.id).not.toBe(source.id);expect(copy.arm!.item).toBeNull();expect(copy.arm!.progress).toBe(0);expect(copy.arm!.filter).toBe('wheat');expect(s.state.iron).toBe(before-5);
  const snapshot=structuredClone(s.state);expect(s.build('inserter',30,30,template.direction,template.filter)).not.toBeNull();expect(s.state).toEqual(snapshot);
 });
 it('A — ignore les entités protégées et reproduit le sens cardinal',()=>{
  const s=world();expect(constructionTemplate(s,s.hall)).toBeNull();expect(constructionTemplate(s,s.state.deposits[0])).toBeNull();s.buildConveyors([{x:30,y:30}],2);expect(constructionTemplate(s,{x:30,y:30})).toEqual({type:'conveyor',direction:2,filter:'all'});
 });
 it('B — suit les cases aval et signale une sortie absente',()=>{
  const s=world();s.buildConveyors([{x:30,y:30},{x:31,y:30},{x:31,y:31}]);const result=inspectFlow(s,s.state.conveyors[0].id);expect(result.cells).toHaveLength(3);expect(result.cause).toContain('sans récepteur');expect(result.obstacle).toMatchObject({x:31,y:31});
 });
 it('B — distingue un filtre incompatible d’un transfert en cours',()=>{
  const s=world();s.buildConveyors([{x:30,y:30}]);const b=s.state.conveyors[0];b.item={id:s.state.nextId++,resource:'iron',entry:0,progress:1};s.build('inserter',31,30,1,'wheat');const arm=s.state.buildings.at(-1)!.arm!;
  expect(inspectFlow(s,b.id).cause).toContain('incompatible');arm.filter='all';arm.phase='loaded';arm.progress=.2;arm.item=b.item;b.item=null;
  arm.filter='wheat';expect(inspectFlow(s,b.id)).toMatchObject({obstacle:null,cause:'Transfert en cours.'});
 });
 it('B — trouve un stockage plein et disparaît après libération',()=>{
  const s=world();s.buildConveyors([{x:30,y:30}]);s.build('inserter',31,30,1);s.build('warehouse',32,30);const w=s.state.buildings.at(-1)!;w.inventory!.iron=40;const id=s.state.conveyors[0].id;
  expect(inspectFlow(s,id)).toMatchObject({cause:'Entrepôt plein.',obstacle:{id:w.id}});w.inventory!.iron--;expect(inspectFlow(s,id)).toMatchObject({cause:'Récepteur disponible.',obstacle:null});
 });
 it('B — termine sur une boucle même lorsqu’une jonction la rejoint',()=>{
  const s=world();for(const [x,y,d] of [[30,30,1],[31,30,2],[31,31,3],[30,31,0]])s.buildConveyors([{x,y}],d as 0|1|2|3);s.buildConveyors([{x:29,y:30},{x:30,y:30}]);const result=inspectFlow(s,s.state.conveyors.at(-1)!.id);expect(result.cells).toHaveLength(5);expect(result.cause).toContain('Boucle');expect(result.obstacle).toBeNull();
 });
});
