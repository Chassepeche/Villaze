import {CONFIG as C} from './config';
import type {Simulation} from './model';
export interface DemolitionPlan {
 id:number; name:string; refund:number; wheat:number; iron:number; gold:number; reserved:number;
 missingPlaces:number; pending:boolean; error:string|null; waiting:string|null; consequences:string[];
}
export function inspectDemolition(sim:Simulation,id:number):DemolitionPlan|null {
 const b=sim.state.buildings.find(b=>b.id===id)??sim.state.deposits.find(b=>b.id===id),belt=sim.state.conveyors.find(b=>b.id===id);
 if(!b&&!belt)return null;
 const item=belt?.item??b?.arm?.item;
 const wheat=(b?.inventory?.wheat??0)+(b?.type==='harvester'?b.stock??0:0)+(item?.resource==='wheat'?1:0);
 const iron=(b?.inventory?.iron??0)+(b?.type==='drill'&&sim.oreAt(b)==='iron'?b.stock??0:0)+(item?.resource==='iron'?1:0);
 const gold=(b?.type==='drill'&&sim.oreAt(b)==='gold'?b.stock??0:0)+(item?.resource==='gold'?1:0);
 const missingPlaces=b?.type==='house'?Math.max(0,sim.humans.length-(sim.capacity-C.houseCapacity)):0;
 const error=b?.type==='hall'?"L’hôtel de ville est indestructible.":b?.type==='deposit'?'Un gisement naturel ne se démonte pas.':b?.type==='field'&&sim.state.buildings.some(m=>m.parentFieldId===id)?'Retirez la moissonneuse avant son champ.':null;
 const consequences=['Les affectations seront libérées ; les cargaisons resteront transportées.'];
 if(b?.type==='harvester')consequences.push('Le champ sera conservé. Un autre geste sera nécessaire pour le démonter.');
 if(b?.type==='drill')consequences.push('Le gisement restera exploitable à la main.');
 if(b?.type==='warehouse')consequences.push('Les livraisons seront réorientées vers l’hôtel de ville. Le minimum alimentaire sera suspendu pendant la vidange ; le blé réservé restera protégé.');
 if(wheat+iron+gold)consequences.push('Le démontage différé arrête la production et les entrées. Les ressources doivent être évacuées physiquement par les transporteurs ou les bras. Affectez un transporteur si nécessaire.');
 if(missingPlaces)consequences.push(`Relogement nécessaire : ${missingPlaces} place(s) manquante(s). Construisez un autre logement avant la suppression effective.`);
 return {id,name:b?C.buildings[b.type].name:'Convoyeur',refund:belt?C.conveyorRefund:b?.type==='inserter'?C.inserterRefund:0,wheat,iron,gold,reserved:b?.type==='warehouse'?sim.reservedFood(id):0,missingPlaces,pending:!!(b?.demolishing??belt?.demolishing),error,waiting:missingPlaces?`${missingPlaces} place(s) manquante(s).`:wheat+iron+gold?'Récupérez les ressources avant suppression, ou planifiez leur évacuation.':null,consequences};
}
