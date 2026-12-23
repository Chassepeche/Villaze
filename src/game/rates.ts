import { CONFIG as C } from './config';
export type Resource = 'gold' | 'wheat' | 'iron';
export class EconomyRates {
  private time = 0;
  private events: { time: number; resource: Resource; amount: number }[] = [];
  advance(dt: number): void {
    this.time += dt;
    this.events = this.events.filter(e => e.time > this.time - C.rateWindow);
  }
  record(resource: Resource, amount: number): void {
    if (amount) this.events.push({ time: this.time, resource, amount });
  }
  get(resource: Resource): { production: number; consumption: number; net: number } {
    let gained = 0, spent = 0;
    for (const e of this.events) if (e.resource === resource) { if (e.amount > 0) gained += e.amount; else spent -= e.amount; }
    return { production: gained / C.rateWindow, consumption: spent / C.rateWindow, net: (gained - spent) / C.rateWindow };
  }
  reset(): void { this.time = 0; this.events = []; }
}
