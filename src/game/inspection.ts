import {adjacent,cellKey,opposite,type Direction,type Resource} from './automation';
import {CONFIG as C,type Buildable} from './config';
import type {Building,Point,Simulation} from './model';
export interface ConstructionTemplate {type:Buildable|'conveyor';direction:Direction;filter:Resource|'all'}
export function constructionTemplate(sim:Simulation,p:Point):ConstructionTemplate|null {
 const belt=sim.beltAt(p);if(belt)return {type:'conveyor',direction:belt.direction,filter:'all'};
 const b=sim.objectAt(p);if(!b||b.type==='hall'||b.type==='deposit')return null;
 return {type:b.type,direction:b.arm?.direction??0,filter:b.arm?.filter??'all'};
}
export interface FlowInspection {cells:(Point&{direction:Direction})[];obstacle:Point|null;cause:string}
export function inspectFlow(sim:Simulation,id:number):FlowInspection {
 const cells:FlowInspection['cells']=[],seen=new Set<number>(),arms=new Map<number,Building[]>();
 for(const b of sim.state.buildings)if(b.arm){const key=cellKey(adjacent(b,opposite(b.arm.direction)));const group=arms.get(key)??[];group.push(b);arms.set(key,group);}
 let belt=sim.state.conveyors.find(b=>b.id===id),resource:Resource|undefined=belt?.item?.resource;
 const result=(cause:string,obstacle:Point|null=null):FlowInspection=>({cells,obstacle,cause});
 const destinationError=(p:Point):string|null=>{
  const b=sim.objectAt(p),next=sim.beltAt(p);
  if(b?.demolishing||next?.demolishing)return 'Destination en cours de démontage.';
  if(resource!=='gold'&&b?.type==='warehouse'&&b.inventory!.wheat+b.inventory!.iron>=C.warehouseCapacity)return 'Entrepôt plein.';
  if(next||b?.type==='hall'||b?.type==='warehouse')return null;
  return 'Sortie du bras sans récepteur compatible.';
 };
 while(belt){
  const key=cellKey(belt);if(seen.has(key))return result('Boucle : circulation cyclique, aucune sortie distincte.');seen.add(key);
  cells.push({x:belt.x,y:belt.y,direction:belt.direction});resource=belt.item?.resource??resource;
  const next=sim.beltAt(adjacent(belt,belt.direction));
  if(next){if(next.demolishing)return result('Convoyeur aval en cours de démontage.',next);belt=next;continue;}
  const receivers=arms.get(key)??[];
  if(!receivers.length)return result('Sortie sans récepteur : un bras mécanique est nécessaire.',belt);
  const compatible=receivers.filter(b=>b.arm!.phase!=='idle'||b.arm!.filter==='all'||!resource||b.arm!.filter===resource);
  if(!compatible.length)return result(`Filtre du bras incompatible avec ${resource==='gold'?'l’or':resource==='iron'?'le fer':'le blé'}.`,receivers[0]);
  const armBuilding=[...compatible].sort((a,b)=>Number(!!destinationError(adjacent(a,a.arm!.direction)))-Number(!!destinationError(adjacent(b,b.arm!.direction)))||a.id-b.id)[0],arm=armBuilding.arm!;
  cells.push({x:armBuilding.x,y:armBuilding.y,direction:arm.direction});
  if(armBuilding.demolishing)return result('Bras en cours de démontage.',armBuilding);
  if(arm.phase==='returning'||arm.phase==='loaded'&&arm.progress<.5)return result('Transfert en cours.');
  const output=adjacent(armBuilding,arm.direction),error=destinationError(output);
  if(error)return result(error,sim.objectAt(output)??output);
  const target=sim.objectAt(output);
  if(target?.type==='hall'||target?.type==='warehouse')return result(arm.phase==='loaded'?'Transfert en cours.':'Récepteur disponible.');
  belt=sim.beltAt(output);
 }
 return result('Aucun trajet sélectionné.');
}
