import Phaser from 'phaser';
import { CONFIG as C, type Buildable } from './game/config';
import { Simulation } from './game/model';
import { loadGame, saveGame } from './game/storage';
import { HOUSE_VARIANTS } from './game/house-catalog';
import { VillageScene } from './game/scene';
import { buildingLabel } from './game/labels';
import { loadGridPreference, saveGridPreference } from './game/preferences';
import {selectionPanel} from './ui/panels';
import {DIRECTION_NAMES,type Direction,type Resource} from './game/automation';
import '@fontsource/pixelify-sans/400.css';
import '@fontsource/pixelify-sans/600.css';
import '@fontsource/pixelify-sans/700.css';
import { uiColor } from './ui/theme';
import { ResourceHud } from './ui/hud';
import { constructionButtons, updateConstruction } from './ui/construction';
import './style.css';
import { initMusic } from './game/music';

let storage: Storage;
try { storage = window.localStorage; } catch { storage = { getItem() { throw new Error(); }, setItem() { throw new Error(); } } as unknown as Storage; }
const loaded = loadGame(storage, HOUSE_VARIANTS);
let gridVisible = loadGridPreference(storage);
const simulation = new Simulation(loaded.state ?? undefined);
let buildType: Buildable | 'conveyor' | null = null, selected: number | null = 1;
let constructionDirection:Direction=0;
let constructionFilter:Resource|'all'='all';
let demolitionReview:number|null=null;
let saveClock = 0, uiClock = 0, saveFailed = false;
const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <header><div class="brand"><h1>Villaze</h1><p>Colonie industrielle</p></div><div id="resources" aria-label="Ressources et population" aria-live="off"></div><div class="reset-control"><button id="reset" class="danger">Réinitialiser</button></div></header>
  <main><div id="game"></div><aside aria-label="Commandes du village">
    <section><h2>Construire</h2><div class="construction">
      ${constructionButtons()}
      <button id="cancel" hidden>Annuler (Échap)</button></div>
      <p id="placement-help">Cliquer sur un bâtiment pour le sélectionner.</p>
    <p id="construction-cost" aria-live="polite"></p></section><section id="selection"></section>
    <label class="controls"><input id="grid-visible" type="checkbox" ${gridVisible ? 'checked' : ''}> Afficher le quadrillage</label>
	<label class="controls"><input id="music-enabled" type="checkbox"> Musique</label>
    <p class="controls">Caméra : flèches ou glisser. Molette : zoom.</p>
    <p id="famine" role="alert"></p><p id="message" role="status"></p><p id="storage-warning" role="alert"></p>
  </aside></main>
  <dialog id="reset-dialog" aria-labelledby="reset-title" aria-describedby="reset-description">
    <form method="dialog"><p class="eyebrow">Gestion de la colonie</p><h2 id="reset-title">Réinitialiser la partie ?</h2>
    <p id="reset-description">Toute la progression sera perdue. Cette action est irréversible.</p>
    <div class="dialog-actions"><button value="cancel" autofocus>Conserver la partie</button><button value="reset" class="danger">Réinitialiser la partie</button></div></form>
  </dialog><div id="ui-tooltip" role="tooltip" hidden></div>`;
initMusic(document.querySelector<HTMLInputElement>('#music-enabled')!, storage);
const resources = document.querySelector<HTMLDivElement>('#resources')!;
const hud = new ResourceHud(resources);
const selection = document.querySelector<HTMLElement>('#selection')!;
const message = document.querySelector<HTMLElement>('#message')!;
message.textContent = loaded.warning;
message.dataset.tone = loaded.warning ? 'danger' : 'neutral';
function persist(): void {
  saveFailed = !saveGame(storage, simulation.state);
  setText(document.querySelector('#storage-warning')!, saveFailed ? 'Sauvegarde impossible : vérifiez que le stockage local est autorisé et disponible.' : '');
}
let lastSelectionHtml = '';
let renderedSelection:number|null=null;
function setText(element: Element, value: string): void { if (element.textContent !== value) element.textContent = value; }
function refresh(): void {
  const s = simulation.state;
  if(selected!==null&&!s.buildings.some(b=>b.id===selected)&&!s.deposits.some(b=>b.id===selected)&&!s.conveyors.some(b=>b.id===selected)&&!s.villagers.some(v=>v.id===selected)){selected=null;scene.selected=null;scene.highlightedWarehouse=null;demolitionReview=null;}
  hud.update(simulation);
  updateConstruction(app, s);
  const hungry=simulation.humans.filter(v=>v.food?.hungryFor!==null&&v.food?.hungryFor!==undefined);
  setText(document.querySelector('#famine')!, hungry.length ? `Pénurie de blé — ${hungry.length} humain(s) affamé(s). Décès possible dans ${Math.max(0,Math.ceil(C.famineGrace-s.famineClock))} s. Pertes : ${s.lostCargo.wheat} blé, ${s.lostCargo.iron} fer, ${s.lostCargo.gold??0} minerai d’or.` : (s.lostCargo.wheat+s.lostCargo.iron+(s.lostCargo.gold??0)?`Pertes de famine : ${s.lostCargo.wheat} blé, ${s.lostCargo.iron} fer, ${s.lostCargo.gold??0} minerai d’or.`:''));
  document.querySelector('#cancel')!.toggleAttribute('hidden', !buildType);
  setText(document.querySelector('#placement-help')!, buildType==='conveyor'?`Glisser pour tracer. R : orientation ${DIRECTION_NAMES[constructionDirection]}. Bouton droit ou flèches : caméra.`:buildType==='inserter'?`Cliquer pour placer. R : sortie ${DIRECTION_NAMES[constructionDirection]}.`:buildType ? 'Cliquer pour placer. Vert : valide ; rouge : impossible.' : simulation.robots.some(v=>v.id===selected)?'Robot sélectionné : clic droit pour commander ; glisser droit ou flèches pour la caméra.':'Cliquer sur un bâtiment ou un robot pour le sélectionner.');
  document.querySelectorAll<HTMLButtonElement>('[data-build]').forEach(b => { const pressed = String(b.dataset.build === buildType); if (b.getAttribute('aria-pressed') !== pressed) b.setAttribute('aria-pressed', pressed); });
  const html=selectionPanel(simulation,selected,demolitionReview===selected)+(scene.hasPreviousView?'<button id="return-view">Revenir au cadrage précédent</button>':'');
  const destinationInput=selection.querySelector<HTMLSelectElement>('#destination');
  const obsoleteDestination=!!destinationInput&&!s.buildings.some(b=>b.id===Number(destinationInput.value)&&['hall','warehouse'].includes(b.type)&&!b.demolishing);
  if (lastSelectionHtml !== html && (renderedSelection!==selected||obsoleteDestination||!['destination','minimum-food','arm-filter'].includes(document.activeElement?.id??''))) {
    renderedSelection=selected;
    lastSelectionHtml = html;
    const activeId = document.activeElement?.id;
    const open=selection.querySelector<HTMLDetailsElement>('#destination-list')?.open;
    const sidebar=selection.closest('aside');
    const scrollTop=sidebar?.scrollTop??0;
    selection.innerHTML = html;
    if(open){const details=selection.querySelector<HTMLDetailsElement>('#destination-list');if(details)details.open=true;}
    if (activeId&&!obsoleteDestination) document.getElementById(activeId)?.focus({ preventScroll: true });
    if(sidebar)sidebar.scrollTop=scrollTop;
  }
  const progress=selection.querySelector('progress');
  if(progress)progress.value=s.buildings.find(b=>b.id===selected)?.productionClock??0;
  const flow=selection.querySelector('#flow-hint');if(flow)setText(flow,scene.inspectionId===selected?scene.flowInspection?.cause??'':'');
}
function changed(text?: string): void { if (text) { message.textContent = text; message.dataset.tone = /impossible|insuffisant|manque|pas assez|déjà|bloqué|refus|endommag|inaccessible|entier entre/i.test(text) ? 'danger' : 'success'; } persist(); refresh(); }
const scene = new VillageScene(simulation, {
  buildType: () => buildType,
  gridVisible: () => gridVisible,
  toolDirection:()=>constructionDirection,
  toolFilter:()=>constructionFilter,
  flowHint(text){const p=selection.querySelector('#flow-hint');if(p)setText(p,text);},
  sampleTool(template){scene.cancelTrace();demolitionReview=null;buildType=template.type;constructionDirection=template.direction;constructionFilter=template.filter;selected=null;scene.selected=null;scene.highlightedWarehouse=null;refresh();},
  rotateTool(){constructionDirection=((constructionDirection+1)%4) as Direction;refresh();},
  traceCost(cost,error){setText(document.querySelector('#construction-cost')!,cost===null?'':`Coût du tracé : ${cost} fer${error?` — ${error}`:''}`);},
  select(id) { demolitionReview=null;selected = id; scene.selected = id; scene.highlightedWarehouse = null; buildType = null; refresh(); },
  changed,
  tick(dt) {
    saveClock += dt; uiClock += dt;
  },
  frame() {
    if (saveClock >= C.autosaveSeconds) { saveClock %= C.autosaveSeconds; persist(); }
    if (uiClock >= 0.25) { uiClock %= 0.25; refresh(); }
  },
});
new Phaser.Game({ type: Phaser.AUTO, parent: 'game', backgroundColor: uiColor('void'),
  scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
  render: { antialias: false, pixelArt: true }, scene: [scene],
});
app.addEventListener('click', event => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button'); if (!button) return;
  if (button.dataset.build) { demolitionReview=null;constructionFilter='all';scene.cancelTrace(); buildType = button.dataset.build as Buildable|'conveyor'; selected = null; scene.selected = null; scene.highlightedWarehouse = null; message.textContent = ''; refresh(); return; }
  if(button.dataset.centerDestination){scene.centerDestination(Number(button.dataset.centerDestination));refresh();return;}
  switch (button.id) {
    case 'cancel': buildType = null; scene.cancelTrace(); refresh(); break;
    case 'recover-belt': if(selected!==null)changed(simulation.recoverConveyor(selected)??'Un travailleur va récupérer la ressource et la livrer.');break;
    case 'remove-belt':case 'remove-machine':if(event.detail<=1){demolitionReview=selected;refresh();}break;
    case 'dismiss-demolition':demolitionReview=null;refresh();break;
    case 'confirm-demolition':{
      const id=Number(button.dataset.demolitionId);
      if(event.detail>1||id!==demolitionReview||id!==selected)break;
      const expected={wheat:Number(button.dataset.wheat),iron:Number(button.dataset.iron),gold:Number(button.dataset.gold),reserved:Number(button.dataset.reserved),missingPlaces:Number(button.dataset.missing)};
      const error=simulation.demolish(id,true,expected);demolitionReview=error?id:null;
      if(!error){selected=null;scene.selected=null;scene.highlightedWarehouse=null;}
      changed(error??'Démontage validé. Les ressources restent transportées physiquement.');break;
    }
    case 'cancel-demolition':if(selected!==null)changed(simulation.cancelDemolition(selected)??'Démontage annulé.');break;
    case 'center-destination':{const input=selection.querySelector<HTMLSelectElement>('#destination');if(input)scene.centerDestination(Number(input.value));refresh();break;}
    case 'return-view':scene.returnView();refresh();break;
    case 'rotate-arm':if(selected!==null)changed(simulation.rotateArm(selected)??'Orientation modifiée.');break;
    case 'robot-auto': if(selected!==null&&simulation.automateRobot(selected))changed('Robot rendu au mode automatique.'); break;
    case 'rescue': changed(simulation.rescue() ?? 'Robot de secours récupéré.'); break;
    case 'spawn': changed(simulation.spawn() ?? 'Un villageois rejoint le village.'); break;
    case 'assign': if (selected !== null) changed(simulation.assign(selected) ? 'Villageois affecté.' : 'Affectation impossible.'); break;
    case 'unassign': if (selected !== null) { simulation.unassign(selected); changed('Villageois désaffecté. La récolte transportée sera déposée.'); } break;
    case 'reset':
      document.querySelector<HTMLDialogElement>('#reset-dialog')!.showModal();
      break;
  }
});
function highlightDestination(value: string): void {
  const id = Number(value);
  scene.highlightedWarehouse = simulation.state.buildings.some(b => b.id === id && ['hall','warehouse'].includes(b.type)) ? id : null;
}
selection.addEventListener('pointerover', event => {
  const row=(event.target as HTMLElement).closest<HTMLElement>('[data-locate]');if(row)highlightDestination(row.dataset.locate!);
  const option = (event.target as HTMLElement).closest<HTMLOptionElement>('#destination option');
  if (option) highlightDestination(option.value);
});
selection.addEventListener('pointerleave', () => { scene.highlightedWarehouse = null; });
selection.addEventListener('focusin', event => {
  const row=(event.target as HTMLElement).closest<HTMLElement>('[data-locate]');if(row)highlightDestination(row.dataset.locate!);
  if ((event.target as HTMLElement).id === 'destination') highlightDestination((event.target as HTMLSelectElement).value);
});
selection.addEventListener('input', event => {
  if ((event.target as HTMLElement).id === 'destination') highlightDestination((event.target as HTMLSelectElement).value);
});
selection.addEventListener('toggle',event=>{const target=event.target as HTMLDetailsElement;if(target.id==='destination-list'&&target.isConnected&&!target.open)scene.highlightedWarehouse=null;},true);
selection.addEventListener('focusout', () => { scene.highlightedWarehouse = null; });
app.addEventListener('change', event => {
  if((event.target as HTMLElement).id==='minimum-food'&&selected!==null){const input=event.target as HTMLInputElement;const valid=simulation.setMinimumFood(selected,Number(input.value));input.blur();changed(valid?'Réserve alimentaire minimale enregistrée.':'Réserve minimale : entier entre 0 et 40.');}
  if((event.target as HTMLElement).id==='arm-filter'&&selected!==null){const input=event.target as HTMLSelectElement;simulation.setArmFilter(selected,input.value as Resource|'all');input.blur();changed('Filtre enregistré.');}
  if ((event.target as HTMLElement).id === 'grid-visible') {
    gridVisible = (event.target as HTMLInputElement).checked;
    if (!saveGridPreference(storage, gridVisible)) message.textContent = 'Préférence de quadrillage non enregistrée : stockage indisponible.';
  }
  if ((event.target as HTMLElement).id === 'destination' && selected !== null) { simulation.setDestination(selected, Number((event.target as HTMLSelectElement).value)); (event.target as HTMLSelectElement).blur(); changed('Destination modifiée pour les prochaines cargaisons.'); }
  if ((event.target as HTMLElement).id === 'auto-birth') {
    simulation.state.autoBirth = (event.target as HTMLInputElement).checked;
    simulation.state.birthClock = 0; changed();
  }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });
window.addEventListener('pagehide', persist);
refresh();

const resetDialog = document.querySelector<HTMLDialogElement>('#reset-dialog')!;
resetDialog.addEventListener('close', () => {
  if (resetDialog.returnValue === 'reset') {
    simulation.state = new Simulation().state; simulation.rates.reset(); scene.cancelTrace(); selected = 1; scene.selected = 1; buildType = null;
    changed('Nouvelle partie.');
  }
  resetDialog.returnValue = '';
  document.querySelector<HTMLButtonElement>('#reset')!.focus({ preventScroll: true });
});
// One dark tooltip shared by mouse and keyboard users, kept inside the viewport.
const tooltip = document.querySelector<HTMLElement>('#ui-tooltip')!;
function hideTooltip(): void { tooltip.hidden = true; }
function showTooltip(target: HTMLElement): void {
  const text = target.dataset.tooltip; if (!text) return;
  if (!target.hasAttribute('aria-describedby')) target.setAttribute('aria-describedby', 'ui-tooltip');
  tooltip.textContent = text; tooltip.hidden = false;
  const rect = target.getBoundingClientRect(), box = tooltip.getBoundingClientRect();
  tooltip.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - box.width - 8))}px`;
  tooltip.style.top = `${rect.bottom + box.height + 8 < innerHeight ? rect.bottom + 8 : Math.max(8, rect.top - box.height - 8)}px`;
}
app.addEventListener('mouseover', event => { const target = (event.target as HTMLElement).closest<HTMLElement>('[data-tooltip]'); if (target) showTooltip(target); });
app.addEventListener('mouseout', hideTooltip);
app.addEventListener('focusin', event => { const target = (event.target as HTMLElement).closest<HTMLElement>('[data-tooltip]'); if (target) showTooltip(target); });
app.addEventListener('focusout', hideTooltip);
window.addEventListener('resize', hideTooltip);
window.addEventListener('scroll', hideTooltip, true);
