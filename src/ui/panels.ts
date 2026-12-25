import {CONFIG as C} from '../game/config';
import type {Simulation,Villager} from '../game/model';
import {buildingLabel} from '../game/labels';
import {DIRECTION_NAMES} from '../game/automation';
const resourceName=(r:string)=>r==='gold'?'minerai d’or':r==='iron'?'fer':'blé';
export function foodDescription(sim:Simulation,v:Villager):string {
 if(v.kind==='robot')return 'Alimentation : robot exempté.';
 const f=v.food;if(!f||f.hungryFor===null)return `Prochain repas : ${Math.max(0,Math.ceil(C.foodSeconds-(f?.mealClock??0)))} s.`;
 const target=sim.state.buildings.find(b=>b.id===f.targetId);
 return `Affamé — ${Math.max(0,Math.ceil(C.famineGrace-f.hungryFor))} s avant décès. Réserve ciblée : ${target?buildingLabel(target):'recherche en cours'}.`;
}
function selectionBody(sim:Simulation,selected:number|null):string {
 const s=sim.state,b=sim.sites.find(b=>b.id===selected),belt=s.conveyors.find(b=>b.id===selected),v=s.villagers.find(v=>v.id===selected);
 if(belt)return `<h2>Convoyeur (${belt.x}, ${belt.y})</h2><p>Direction : ${DIRECTION_NAMES[belt.direction]}.</p><p>Ressource : ${belt.item?resourceName(belt.item.resource):'aucune'}.</p><p>État : ${!belt.item?'vide':belt.item.progress+1e-8>=1?'bloqué en sortie':'circulation'}.</p><button id="recover-belt" ${!belt.item||sim.workers(belt.id).length?'disabled':''}>Récupérer la ressource</button><p id="flow-hint"></p>`;
 if(v){const site=sim.worksite(v.fieldId),delivery=s.buildings.find(b=>b.id===v.deliveryId);
 const activity=v.food?.hungryFor!==null&&v.food?.hungryFor!==undefined?'Recherche ou déplacement vers un repas':v.robotCommand?.kind==='move'?`Déplacement vers (${v.robotCommand.target.x}, ${v.robotCommand.target.y})`:v.phase==='idle'?'Libre':v.phase==='outbound'?'En route vers le lieu de travail':v.phase==='returning'?`Livraison : ${delivery?buildingLabel(delivery):'Hôtel de ville'}`:site?.type==='inserter'?'Récupération de la ressource':site?.type==='warehouse'?'Attente de ressources à transporter':site?.type==='drill'||site?.type==='harvester'?'Chargement de la machine':site?.type==='deposit'?`Extraction : ${resourceName(sim.oreAt(site))}`:'Récolte du blé';
 return `<h2>Villageois ${v.id} · ${v.kind==='robot'?'Robot':'Humain'}</h2><p>${activity}.</p>${v.kind==='robot'?`<p>${v.robotCommand?'Commande directe':'Mode automatique'}. Productivité du travail : ×${String(v.robotCommand?.kind==='work'&&(site?.type==='field'||site?.type==='deposit')?C.robot.directWorkMultiplier:1).replace('.',',')}.</p><p class="controls">Clic droit : déplacement ou tâche. Récolte/extraction directe : ×${String(C.robot.directWorkMultiplier).replace('.',',')}. Glisser droit : caméra. Échap : désélectionner.</p><button id="robot-auto" ${v.robotCommand?'':'disabled'}>Revenir au mode automatique</button>`:''}<p>${foodDescription(sim,v)}</p><p>Affectation : ${s.conveyors.some(b=>b.id===v.fieldId)?'Convoyeur':site?buildingLabel(site):'aucune'}.</p><p>Transport : ${v.cargo} ${resourceName(v.cargoType)}.</p>${v.problem?`<p>${v.problem==='full'?'Entrepôt plein : livraison en attente':'Destination inaccessible : cargaison conservée'}.</p>`:''}`;}
 if(!b)return '<h2>Sélection</h2><p>Aucun bâtiment sélectionné.</p>';
 let html=`<h2>${buildingLabel(b)}</h2>`;
 if(b.type==='hall'){const error=sim.growthError();return html+`<p>Accueil : ${C.hallCapacity} habitants. Indestructible.</p><p>Blé réservé aux repas : ${sim.reservedFood(b.id)}. Disponible : ${sim.exportable(b,'wheat')}.</p><button id="spawn" ${error?'disabled':''}>Accueillir · <span data-cost="wheat">${C.birthFood} blé</span></button>${!s.villagers.length?`<button id="rescue" ${s.rescueClock+1e-8<C.rescueSeconds?'disabled':''}>Robot de secours · ${Math.max(0,Math.ceil(C.rescueSeconds-s.rescueClock))} s</button>`:''}<label><input id="auto-birth" type="checkbox" ${s.autoBirth?'checked':''}> Accueil automatique (60 s)</label><p>${error??`Accueil possible. Réserve nécessaire : ${C.birthFood} blé.`}</p>${s.autoBirth?`<p>Prochain accueil : ${Math.max(0,Math.ceil(C.birthSeconds-s.birthClock))} s.</p>`:''}`;}
 if(b.type==='house')return html+`<p>Capacité : +${C.houseCapacity} habitants.</p><p>Les impôts dépendent des habitants présents.</p>`;
 if(b.arm){const arm=b.arm;return html+`<p>Orientation : ${DIRECTION_NAMES[arm.direction]}. Entrée derrière, sortie devant.</p><label>Filtre <select id="arm-filter" aria-label="Filtre du bras">${[['all','Toutes les ressources'],['iron','Fer uniquement'],['wheat','Blé uniquement'],['gold','Or uniquement']].map(([value,label])=>`<option value="${value}" ${arm.filter===value?'selected':''}>${label}</option>`).join('')}</select></label><p>Ressource : ${arm.item?resourceName(arm.item.resource):'aucune'}.</p><p>État : ${arm.phase==='idle'?'attente de ressource':arm.phase==='returning'?'retour':arm.progress>=.5?'destination indisponible':'transfert'}.</p><p>Débit maximal : ${1/C.inserterSeconds}/s.</p><button id="rotate-arm" ${arm.item?'disabled':''}>Tourner le bras</button>`;}
 if((b.type==='deposit'||b.type==='drill')&&sim.oreAt(b)==='gold')html+=`<p>Revenu : ${C.mining.goldValue} or par minerai reçu à l’hôtel de ville ou dans un entrepôt. Conversion immédiate et unique à la réception.</p>`;
 const workers=sim.workers(b.id);
 html+=`<p>Travailleurs : ${workers.length} / ${sim.workerLimit(b)}. Libres : ${sim.available.length}.</p><button id="assign" ${workers.length>=sim.workerLimit(b)||!sim.available.some(v=>!v.cargo)?'disabled':''}>Affecter un villageois</button><button id="unassign" ${!workers.length?'disabled':''}>Désaffecter un villageois</button>`;
 if(b.type==='warehouse')html+=`<p>Stock : ${b.inventory!.wheat+b.inventory!.iron} / ${C.warehouseCapacity}. Blé : ${b.inventory!.wheat}. Fer : ${b.inventory!.iron}. Transporteurs : ${workers.length}.</p><p>Blé réservé : ${sim.reservedFood(b.id)}. Exportable : ${sim.exportable(b,'wheat')} blé, ${sim.exportable(b,'iron')} fer.</p><label>Réserve alimentaire minimale <input id="minimum-food" type="number" min="0" max="${C.warehouseCapacity}" step="1" value="${b.minimumFood??0}"></label><p>Livraison à l’hôtel de ville. Le minerai d’or reçu est immédiatement converti en monnaie.</p>`;
 else {
 if(b.type==='field')html+=`<p>${C.harvestAmount} blé après ${C.harvestSeconds} s de travail.</p>`;
 else if(b.type==='deposit')html+=`<p>${C.miningAmount} ${resourceName(sim.oreAt(b))} après ${sim.oreAt(b)==='gold'?C.mining.goldManualSeconds:C.miningSeconds} s de travail. Réserve infinie.</p>`;
 else{const harvest=b.type==='harvester',seconds=sim.productionSeconds(b),capacity=harvest?C.harvesterStorage:C.drillStorage;html+=`<p>Extraction : ${Number((1/seconds).toFixed(3))} ${harvest?'blé':resourceName(sim.oreAt(b))}/s. Stockage : ${b.stock} / ${capacity}. Transporteurs : ${workers.length}. État : ${b.stock!>=capacity?'stockage plein':'production'}. Transport : jusqu’à ${C.transportCapacity} par trajet.</p><label>Progression <progress max="${seconds}" value="0"></progress></label>`;}
 html+=`<label>Destination <select id="destination" aria-label="Destination de livraison">${s.buildings.filter(d=>(d.type==='hall'||d.type==='warehouse')&&!d.demolishing).map(d=>`<option value="${d.id}" ${(b.destinationId??sim.hall.id)===d.id?'selected':''}>${buildingLabel(d)}</option>`).join('')}</select></label><button id="center-destination" data-tooltip="Voir la destination sans modifier l’affectation">Voir</button><details id="destination-list"><summary>Repérer les destinations</summary>${s.buildings.filter(d=>(d.type==='hall'||d.type==='warehouse')&&!d.demolishing).map(d=>`<button data-locate="${d.id}" data-center-destination="${d.id}">${buildingLabel(d)}</button>`).join('')}</details><p class="controls">Changement appliqué aux prochaines cargaisons. Une livraison en cours conserve sa destination.</p>`;
 }
 const phases={idle:'libre',outbound:'en route',working:'travail',returning:'retour au dépôt'};
 return html+workers.map(v=>`<p>Villageois ${v.id} : ${v.food?.hungryFor!==null&&v.food?.hungryFor!==undefined?'affamé, repas prioritaire':v.problem==='full'?'attente : entrepôt plein':v.problem==='unreachable'?'destination inaccessible':phases[v.phase]}${v.cargo?` (${v.cargo} ${resourceName(v.cargoType)})`:''}.</p>`).join('');
}

export function selectionPanel(sim:Simulation,selected:number|null,review=false):string {
 let html=selectionBody(sim,selected);if(selected===null)return html;
 const plan=sim.demolitionPlan(selected);if(!plan||plan.error)return html;
 html+='<p class="controls">Q · Reprendre cet outil au survol.</p>';
 html+=`<p>Remboursement : ${plan.refund} fer. Stock à préserver : ${plan.wheat} blé, ${plan.iron} fer, ${plan.gold} minerai d’or. Blé réservé : ${plan.reserved}.</p>`;
 if(plan.pending){
  html+='<p>Démontage différé : production et entrées arrêtées. Le bâtiment sera retiré une fois vide et le relogement assuré.</p>';
  if(sim.state.buildings.some(b=>b.id===selected&&b.type==='warehouse'))html+='<p>Minimum alimentaire suspendu pendant la vidange ; réservations protégées.</p>';
  if(plan.missingPlaces)html+=`<p>${plan.missingPlaces} place(s) manquante(s).</p>`;
  html+='<button id="cancel-demolition">Annuler le démontage</button>';
  if(sim.state.conveyors.some(b=>b.id===selected)||sim.state.buildings.some(b=>b.id===selected&&b.type==='inserter'))html+=`<p>Transporteurs : ${sim.workers(selected).length}.</p><button id="assign">Affecter un villageois</button><button id="unassign">Désaffecter un villageois</button>`;
 }else if(review){
  html+=plan.consequences.map(text=>`<p>${text}</p>`).join('');
  if(plan.waiting)html+=`<p>${plan.waiting}</p>`;
  html+=`<button id="confirm-demolition" data-demolition-id="${selected}" data-wheat="${plan.wheat}" data-iron="${plan.iron}" data-gold="${plan.gold}" data-reserved="${plan.reserved}" data-missing="${plan.missingPlaces}">${plan.waiting?'Planifier le démontage':'Confirmer le démontage'}</button><button id="dismiss-demolition">Conserver</button>`;
 }else{
  const belt=sim.state.conveyors.some(b=>b.id===selected);
  html+=`<button id="${belt?'remove-belt':'remove-machine'}">${belt?`Supprimer · +${plan.refund} fer`:'Démonter'}</button>`;
 }
 return html;
}
