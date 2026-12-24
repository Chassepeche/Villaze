import { CONFIG as C, type Buildable } from '../game/config';
import type { State } from '../game/model';
type Tool = Buildable | 'conveyor';
const tools: readonly Tool[] = ['house', 'field', 'warehouse', 'drill', 'conveyor', 'inserter', 'harvester'];
function costs(tool: Tool) {
  return {
    gold: tool === 'conveyor' ? 0 : C.buildings[tool].cost,
    iron: tool === 'conveyor' ? C.conveyorCost : tool === 'drill' ? C.drillIronCost : tool === 'inserter' ? C.inserterCost : tool === 'harvester' ? C.harvesterIronCost : 0,
  };
}
export function constructionButtons(): string {
  return tools.map(tool => {
    const cost = costs(tool), name = tool === 'conveyor' ? 'Convoyeur' : C.buildings[tool].name;
    const iron = `${cost.iron} fer${tool === 'conveyor' ? '/case' : ''}`;
    const label = `${name} · ${cost.gold ? `${cost.gold} or${cost.iron ? ' + ' : ''}` : ''}${cost.iron ? iron : ''}`;
    return `<button data-build="${tool}" aria-label="${label}"><strong>${name}</strong><small class="build-cost">${cost.gold ? `<span data-cost="gold">${cost.gold} or</span>` : ''}${cost.gold && cost.iron ? ' + ' : ''}${cost.iron ? `<span data-cost="iron">${iron}</span>` : ''}</small></button>`;
  }).join('');
}
/** Affordability is a visual hint: tools remain selectable for planning. */
export function updateConstruction(root: HTMLElement, state: State): void {
  root.querySelectorAll<HTMLButtonElement>('[data-build]').forEach(button => {
    const cost = costs(button.dataset.build as Tool);
    const affordable = state.gold >= cost.gold && state.iron >= cost.iron;
    const flag = String(affordable);
    if (button.dataset.affordable !== flag) button.dataset.affordable = flag;
    for (const resource of ['gold', 'iron'] as const) {
      const node = button.querySelector<HTMLElement>(`[data-cost="${resource}"]`);
      node?.classList.toggle('insufficient', state[resource] < cost[resource]);
    }
    const hint = affordable ? 'Choisir cet outil de construction.' : 'Ressources insuffisantes. Outil disponible pour préparer le placement.';
    if (button.dataset.tooltip !== hint) button.dataset.tooltip = hint;
  });
}
