import type { Simulation } from '../game/model';
const names = { gold: 'Or', wheat: 'Blé', iron: 'Fer' } as const;
const formatRate = (n: number) => `${n >= 0 ? '+' : ''}${n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/s`;
function text(node: Element, value: string): void { if (node.textContent !== value) node.textContent = value; }
/** Stable nodes and fixed CSS tracks keep changing counters from moving the HUD. */
export class ResourceHud {
  private counters;
  private people: HTMLElement;
  private workers: HTMLElement;
  constructor(root: HTMLElement) {
    root.innerHTML = (Object.keys(names) as (keyof typeof names)[]).map(resource =>
      `<span class="resource" data-resource="${resource}" tabindex="0" aria-describedby="ui-tooltip">${names[resource]} : <b>0</b><small>+0,00/s</small></span>`
    ).join('') + '<span class="population"><strong></strong><small></small></span>';
    this.counters = (Object.keys(names) as (keyof typeof names)[]).map(resource => {
      const node = root.querySelector<HTMLElement>(`[data-resource="${resource}"]`)!;
      return { resource, node, value: node.querySelector('b')!, rate: node.querySelector('small')! };
    });
    this.people = root.querySelector('.population strong')!;
    this.workers = root.querySelector('.population small')!;
  }
  update(sim: Simulation): void {
    for (const { resource, node, value, rate } of this.counters) {
      const r = sim.rates.get(resource);
      text(value, String(sim.state[resource])); text(rate, formatRate(r.net));
      const trend = r.net > 0 ? 'positive' : r.net < 0 ? 'negative' : 'neutral';
      if (rate.getAttribute('data-trend') !== trend) rate.setAttribute('data-trend', trend);
      const description = `Production : ${formatRate(r.production)} — Consommation : ${formatRate(r.consumption)} — Bilan net : ${formatRate(r.net)}`;
      if (node.dataset.tooltip !== description) node.dataset.tooltip = description;
    }
    text(this.people, `Humains : ${sim.humans.length} / ${sim.capacity} · Robots : ${sim.robots.length}`);
    text(this.workers, `Disponibles : ${sim.available.length} · Affectés : ${sim.state.villagers.length - sim.available.length}`);
  }
}
