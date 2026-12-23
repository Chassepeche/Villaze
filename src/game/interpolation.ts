import type { Point, Villager } from './model';
export class WorkerInterpolation {
  private previous = new Map<number, Point>();
  capture(workers: readonly Villager[]): void {
    const ids = new Set<number>();
    for (const worker of workers) {
      ids.add(worker.id);
      const point = this.previous.get(worker.id);
      if (point) { point.x = worker.x; point.y = worker.y; }
      else this.previous.set(worker.id, { x: worker.x, y: worker.y });
    }
    for (const id of this.previous.keys()) if (!ids.has(id)) this.previous.delete(id);
  }
  position(worker: Villager, alpha: number): Point {
    const previous = this.previous.get(worker.id) ?? worker;
    const fraction = Math.max(0, Math.min(1, alpha));
    return { x: previous.x + (worker.x - previous.x) * fraction, y: previous.y + (worker.y - previous.y) * fraction };
  }
  reset(): void { this.previous.clear(); }
}
