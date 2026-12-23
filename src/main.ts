import Phaser from 'phaser';
import { CONFIG as C, type Buildable } from './game/config';
import { Simulation } from './game/model';
import { loadGame, saveGame } from './game/storage';
import { VillageScene } from './game/scene';
import { buildingLabel } from './game/labels';
import { loadGridPreference, saveGridPreference } from './game/preferences';
import './style.css';

let storage: Storage;
try { storage = window.localStorage; } catch { storage = { getItem() { throw new Error(); }, setItem() { throw new Error(); } } as unknown as Storage; }
const loaded = loadGame(storage);
let gridVisible = loadGridPreference(storage);
const simulation = new Simulation(loaded.state ?? undefined);
let buildType: Buildable | null = null, selected: number | null = 1;
let saveClock = 0, uiClock = 0, saveFailed = false;
const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <header><h1>Villaze</h1><div id="resources" aria-live="off"></div><button id="reset">Réinitialiser</button></header>
  <main><div id="game"></div><aside aria-label="Commandes du village">
    <section><h2>Construire</h2><div class="construction">
      <button data-build="house">Maison · ${C.buildings.house.cost} or</button>
      <button data-build="field">Champ de blé · ${C.buildings.field.cost} or</button>
      <button data-build="warehouse">Entrepôt · ${C.buildings.warehouse.cost} or</button>
      <button data-build="drill">Foreuse · ${C.buildings.drill.cost} or + ${C.drillIronCost} fer</button>
      <button id="cancel" hidden>Annuler (Échap)</button></div>
      <p id="placement-help">Cliquer sur un bâtiment pour le sélectionner.</p>
    </section><section id="selection"></section>
    <label class="controls"><input id="grid-visible" type="checkbox" ${gridVisible ? 'checked' : ''}> Afficher le quadrillage</label>
    <p class="controls">Caméra : flèches ou glisser. Molette : zoom.</p>
    <p id="famine" role="alert"></p><p id="message" role="status"></p><p id="storage-warning" role="alert"></p>
  </aside></main>`;
const resources = document.querySelector<HTMLDivElement>('#resources')!;
const selection = document.querySelector<HTMLElement>('#selection')!;
const message = document.querySelector<HTMLElement>('#message')!;
message.textContent = loaded.warning;
function persist(): void {
  saveFailed = !saveGame(storage, simulation.state);
  setText(document.querySelector('#storage-warning')!, saveFailed ? 'Sauvegarde impossible : vérifiez que le stockage local est autorisé et disponible.' : '');
}
let lastSelectionHtml = '', lastResourcesHtml = '';
function setText(element: Element, value: string): void { if (element.textContent !== value) element.textContent = value; }
function refresh(): void {
  const s = simulation.state;
  const format = (n: number) => `${n >= 0 ? '+' : ''}${n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/s`;
  const resourceHtml = (['gold', 'wheat', 'iron'] as const).map(resource => {
    const r = simulation.rates.get(resource), name = { gold: 'Or', wheat: 'Blé', iron: 'Fer' }[resource];
    return `<span title="Production : ${format(r.production)} — Consommation : ${format(r.consumption)} — Bilan net : ${format(r.net)}">${name} : ${s[resource]}<small>${format(r.net)}</small></span>`;
  }).join('') + `<span>Humains : ${simulation.humans.length} / ${simulation.capacity} · Robots : ${simulation.robots.length}<small>Disponibles : ${simulation.available.length} · Affectés : ${s.villagers.length - simulation.available.length}</small></span>`;
  if (resourceHtml !== lastResourcesHtml) { resources.innerHTML = resourceHtml; lastResourcesHtml = resourceHtml; }
  setText(document.querySelector('#famine')!, s.shortage ? `Pénurie de blé — famine : ${Math.floor(s.famineClock)} s. Premières morts après ${C.famineGrace} s. Cargaisons perdues par famine : ${s.lostCargo.wheat} blé, ${s.lostCargo.iron} fer.` : (s.lostCargo.wheat + s.lostCargo.iron ? `Pertes dues à la famine : ${s.lostCargo.wheat} blé, ${s.lostCargo.iron} fer.` : ''));
  document.querySelector('#cancel')!.toggleAttribute('hidden', !buildType);
  setText(document.querySelector('#placement-help')!, buildType ? 'Cliquer pour placer. Vert : valide ; rouge : impossible.' : 'Cliquer sur un bâtiment pour le sélectionner.');
  document.querySelectorAll<HTMLButtonElement>('[data-build]').forEach(b => { const pressed = String(b.dataset.build === buildType); if (b.getAttribute('aria-pressed') !== pressed) b.setAttribute('aria-pressed', pressed); });
  const b = simulation.sites.find(b => b.id === selected);
  let html = '<h2>Sélection</h2><p>Aucun bâtiment sélectionné.</p>';
  if (b) {
    html = `<h2>${buildingLabel(b)}</h2>`;
    if (b.type === 'hall') {
      const error = simulation.growthError();
      html += `<p>Accueil : ${C.hallCapacity} habitants. Indestructible.</p>
        <button id="spawn" ${error ? 'disabled' : ''}>Accueillir · ${C.birthFood} blé</button>
        ${!s.villagers.length ? `<button id="rescue" ${s.rescueClock + 1e-8 < C.rescueSeconds ? 'disabled' : ''}>Robot de secours · ${Math.max(0, Math.ceil(C.rescueSeconds - s.rescueClock))} s</button>` : ''}
        <label><input id="auto-birth" type="checkbox" ${s.autoBirth ? 'checked' : ''}> Accueil automatique (60 s)</label>
        <p>${error ?? `Accueil possible. Réserve nécessaire : ${C.birthFood} blé.`}</p>
        ${s.autoBirth ? `<p>Prochain accueil : ${Math.max(0, Math.ceil(C.birthSeconds - s.birthClock))} s${error ? ' (en attente des conditions)' : ''}.</p>` : ''}`;
    } else if (b.type === 'house') html += `<p>Capacité : +${C.houseCapacity} habitants.</p><p>Les impôts dépendent des habitants présents.</p>`;
    else {
      const workers = simulation.workers(b.id);
      html += `<p>Travailleurs : ${workers.length} / ${simulation.workerLimit(b)}. Libres : ${simulation.available.length}.</p>
        <button id="assign" ${workers.length >= simulation.workerLimit(b) || !simulation.available.some(v => !v.cargo) ? 'disabled' : ''}>Affecter un villageois</button>
        <button id="unassign" ${!workers.length ? 'disabled' : ''}>Désaffecter un villageois</button>
        <p>${b.type === 'warehouse' ? `Stock : ${b.inventory!.wheat + b.inventory!.iron} / ${C.warehouseCapacity}. Blé : ${b.inventory!.wheat}. Fer : ${b.inventory!.iron}. Transporteurs : ${workers.length}. Livraison à l’hôtel de ville.` : b.type === 'field' ? `${C.harvestAmount} blé après ${C.harvestSeconds} s de travail.` : b.type === 'deposit' ? `${C.miningAmount} fer après ${C.miningSeconds} s de travail. Réserve infinie.` : `Extraction : ${1 / C.drillSeconds} fer/s. Stockage : ${b.stock} / ${C.drillStorage}. Transporteurs : ${workers.length}. État : ${b.stock! >= C.drillStorage ? 'stockage plein' : b.stock === 0 ? 'attente (stock vide), production en cours' : 'production'}. Transport : jusqu’à ${C.transportCapacity} fer par trajet.`} Les ressources sont livrées physiquement.</p>`;
      if (b.type !== 'warehouse') html += `<label>Destination <select id="destination" aria-label="Destination de livraison">${s.buildings.filter(d => d.type === 'hall' || d.type === 'warehouse').map(d => `<option value="${d.id}" ${(b.destinationId ?? simulation.hall.id) === d.id ? 'selected' : ''}>${buildingLabel(d)}</option>`).join('')}</select></label><p class="controls">Changement appliqué aux prochaines cargaisons. Une livraison en cours conserve sa destination.</p>`;
      const phases = { idle: 'libre', outbound: 'en route', working: 'récolte', returning: 'retour au dépôt' };
      html += workers.map(v => `<p>Villageois ${v.id} : ${v.problem === 'full' ? 'attente : entrepôt plein' : v.problem === 'unreachable' ? 'destination inaccessible' : phases[v.phase]}${v.cargo ? ` (${v.cargo} ${v.cargoType === 'iron' ? 'fer' : 'blé'})` : ''}.</p>`).join('');
    }
  }
  const v = s.villagers.find(v => v.id === selected);
  if (v) {
    const site = simulation.sites.find(b => b.id === v.fieldId);
    const activity = v.phase === 'idle' ? 'Libre' : v.phase === 'outbound' ? 'En route vers le lieu de travail' : v.phase === 'returning' ? `Livraison : ${C.buildings[s.buildings.find(b => b.id === v.deliveryId)?.type ?? 'hall'].name}` : site?.type === 'warehouse' ? 'Attente de ressources à transporter' : site?.type === 'drill' ? 'Attente de minerai à transporter' : site?.type === 'deposit' ? 'Extraction de fer' : 'Récolte du blé';
    html = `<h2>Villageois ${v.id} · ${v.kind === 'robot' ? 'Robot' : 'Humain'}</h2><p>${v.problem === 'full' ? 'Entrepôt plein : livraison en attente' : v.problem === 'unreachable' ? 'Destination inaccessible : cargaison conservée' : activity}.</p><p>Affectation : ${site ? buildingLabel(site) : 'aucune'}.</p><p>Transport : ${v.cargo} ${v.cargoType === 'iron' ? 'fer' : 'blé'}.</p>`;
  }
  if (lastSelectionHtml !== html && document.activeElement?.id !== 'destination') {
    lastSelectionHtml = html;
    const activeId = document.activeElement?.id;
    selection.innerHTML = html;
    if (activeId) document.getElementById(activeId)?.focus({ preventScroll: true });
  }
}
function changed(text?: string): void { if (text) message.textContent = text; persist(); refresh(); }
const scene = new VillageScene(simulation, {
  buildType: () => buildType,
  gridVisible: () => gridVisible,
  select(id) { selected = id; scene.selected = id; scene.highlightedWarehouse = null; buildType = null; refresh(); },
  changed,
  tick(dt) {
    saveClock += dt; uiClock += dt;
  },
  frame() {
    if (saveClock >= C.autosaveSeconds) { saveClock %= C.autosaveSeconds; persist(); }
    if (uiClock >= 0.25) { uiClock %= 0.25; refresh(); }
  },
});
new Phaser.Game({ type: Phaser.AUTO, parent: 'game', backgroundColor: '#e0e5d6',
  scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
  render: { antialias: false, pixelArt: true }, scene: [scene],
});
app.addEventListener('click', event => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button'); if (!button) return;
  if (button.dataset.build) { buildType = button.dataset.build as Buildable; selected = null; scene.selected = null; scene.highlightedWarehouse = null; message.textContent = ''; refresh(); return; }
  switch (button.id) {
    case 'cancel': buildType = null; refresh(); break;
    case 'rescue': changed(simulation.rescue() ?? 'Robot de secours récupéré.'); break;
    case 'spawn': changed(simulation.spawn() ?? 'Un villageois rejoint le village.'); break;
    case 'assign': if (selected !== null) changed(simulation.assign(selected) ? 'Villageois affecté.' : 'Affectation impossible.'); break;
    case 'unassign': if (selected !== null) { simulation.unassign(selected); changed('Villageois désaffecté. La récolte transportée sera déposée.'); } break;
    case 'reset':
      if (window.confirm('Réinitialiser la partie ? Toute la progression sera perdue.')) {
        simulation.state = new Simulation().state; simulation.rates.reset(); selected = 1; scene.selected = 1; buildType = null;
        changed('Nouvelle partie.');
      }
      break;
  }
});
function highlightDestination(value: string): void {
  const id = Number(value);
  scene.highlightedWarehouse = simulation.state.buildings.some(b => b.id === id && b.type === 'warehouse') ? id : null;
}
selection.addEventListener('pointerover', event => {
  const option = (event.target as HTMLElement).closest<HTMLOptionElement>('#destination option');
  if (option) highlightDestination(option.value);
});
selection.addEventListener('pointerleave', () => { scene.highlightedWarehouse = null; });
selection.addEventListener('focusin', event => {
  if ((event.target as HTMLElement).id === 'destination') highlightDestination((event.target as HTMLSelectElement).value);
});
selection.addEventListener('input', event => {
  if ((event.target as HTMLElement).id === 'destination') highlightDestination((event.target as HTMLSelectElement).value);
});
selection.addEventListener('focusout', () => { scene.highlightedWarehouse = null; });
app.addEventListener('change', event => {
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
