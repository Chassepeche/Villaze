import Phaser from 'phaser';
import { wheelZoom } from './zoom';
import { CONFIG as C, type Buildable } from './config';
import { AssetRenderer } from './asset-renderer';
import { WorkerInterpolation } from './interpolation';
import { Simulation, contains, type Villager } from './model';
export interface SceneHooks {
  buildType(): Buildable | null;
  gridVisible(): boolean;
  select(id: number | null): void;
  changed(message?: string): void;
  tick(seconds: number): void;
  frame(): void;
}
export class VillageScene extends Phaser.Scene {
  private assets = new AssetRenderer(this);
  private grid!: Phaser.GameObjects.Graphics;
  private buildings!: Phaser.GameObjects.Graphics;
  private buildingKey = '';
  private interpolation = new WorkerInterpolation();
  private renderedState: Simulation['state'];
  highlightedWarehouse: number | null = null;
  private drawing!: Phaser.GameObjects.Graphics;
  private preview!: Phaser.GameObjects.Graphics;
  private keys!: Phaser.Types.Input.Keyboard.CursorKeys;
  private lastTime = 0;
  private accumulator = 0;
  private drag: { x: number; y: number; moved: boolean } | null = null;
  private previewKey = '';
  private targetZoom = 1;
  private zoomAnchor: { x: number; y: number } | null = null;
  selected: number | null = 1;
  constructor(public simulation: Simulation, private hooks: SceneHooks) { super('village'); this.renderedState = simulation.state; }
  preload(): void { this.assets.preload(); }
  create(): void {
    this.assets.prepare();
    this.assets.terrain(this.simulation.state.seed);
    const size = C.mapSize * C.tile;
    this.cameras.main.setBounds(0, 0, size, size).centerOn(20 * C.tile, 20 * C.tile);
    this.cameras.main.roundPixels = false;
    this.cameras.main.setBackgroundColor('#e0e5d6');
    const grid = this.grid = this.add.graphics().setDepth(1).lineStyle(1, 0x87927c, 0.14).setVisible(this.hooks.gridVisible());
    for (let i = 0; i <= C.mapSize; i++) {
      grid.lineBetween(i * C.tile, 0, i * C.tile, size);
      grid.lineBetween(0, i * C.tile, size, i * C.tile);
    }
    this.buildings = this.add.graphics().setDepth(3);
    this.drawing = this.add.graphics().setDepth(5); this.preview = this.add.graphics().setDepth(7);
    this.keys = this.input.keyboard!.createCursorKeys();
    this.input.keyboard!.on('keydown-ESC', () => this.hooks.select(null));
    this.game.canvas.setAttribute('aria-label', `Carte du village, ${C.mapSize} par ${C.mapSize} cases`);
    this.game.canvas.addEventListener('contextmenu', event => event.preventDefault());
    this.input.on('wheel', (p: Phaser.Input.Pointer, _objects: unknown, _dx: number, dy: number) => {
      this.targetZoom = wheelZoom(this.targetZoom, dy); this.zoomAnchor = { x: p.x, y: p.y };
    });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { this.drag = { x: p.x, y: p.y, moved: false }; });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.drag || !p.isDown) return;
      if (Math.hypot(p.x - this.drag.x, p.y - this.drag.y) > 5) this.drag.moved = true;
      if (this.drag.moved) { this.cameras.main.scrollX -= (p.x - p.prevPosition.x) / this.cameras.main.zoom; this.cameras.main.scrollY -= (p.y - p.prevPosition.y) / this.cameras.main.zoom; }
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const click = this.drag && !this.drag.moved && p.button === 0; this.drag = null;
      if (!click) return;
      const point = this.cameras.main.getWorldPoint(p.x, p.y);
      const x = Math.floor(point.x / C.tile), y = Math.floor(point.y / C.tile);
      const type = this.hooks.buildType();
      if (type) this.hooks.changed(this.simulation.build(type, x, y) ?? `${C.buildings[type].name} construit.`);
      else {
        const villager = this.simulation.state.villagers.find(v => { const position = this.workerPosition(v); return this.assets.workerContains(v.id, point) ?? Math.hypot((position.x + 0.5) * C.tile - point.x, (position.y + 0.5) * C.tile - point.y) < 8; });
        this.hooks.select(villager?.id ?? this.simulation.sites.find(b => contains(b, { x, y }))?.id ?? null);
      }
      this.previewKey = '';
    });
    this.lastTime = performance.now();
    const visibility = () => { this.lastTime = performance.now(); this.accumulator = 0; this.interpolation.reset(); };
    document.addEventListener('visibilitychange', visibility);
    this.events.once('shutdown', () => document.removeEventListener('visibilitychange', visibility));
  }
  workerPosition(worker: Villager) { return this.interpolation.position(worker, this.accumulator / C.step); }
  update(): void {
    const now = performance.now(), elapsed = (now - this.lastTime) / 1000; this.lastTime = now;
    if (document.hidden) return;
    if (this.renderedState !== this.simulation.state) {
      this.renderedState = this.simulation.state; this.interpolation.reset(); this.accumulator = 0; this.buildingKey = ''; this.assets.reset(); this.assets.terrain(this.simulation.state.seed);
    }
    this.accumulator += elapsed;
    while (this.accumulator >= C.step) { this.interpolation.capture(this.simulation.state.villagers); this.simulation.step(C.step); this.accumulator -= C.step; this.hooks.tick(C.step); }
    this.hooks.frame();
    this.grid.setVisible(this.hooks.gridVisible() || this.hooks.buildType() !== null);
    const camera = this.cameras.main, speed = 400 * elapsed / camera.zoom;
    if (this.zoomAnchor && Math.abs(camera.zoom - this.targetZoom) > 0.0001) {
      camera.preRender();
      const before = camera.getWorldPoint(this.zoomAnchor.x, this.zoomAnchor.y);
      camera.setZoom(camera.zoom + (this.targetZoom - camera.zoom) * (1 - Math.exp(-C.zoomSpeed * elapsed)));
      camera.preRender();
      const after = camera.getWorldPoint(this.zoomAnchor.x, this.zoomAnchor.y);
      camera.scrollX += before.x - after.x; camera.scrollY += before.y - after.y;
      camera.preRender();
    }
    if (this.keys.left.isDown) camera.scrollX -= speed;
    if (this.keys.right.isDown) camera.scrollX += speed;
    if (this.keys.up.isDown) camera.scrollY -= speed;
    if (this.keys.down.isDown) camera.scrollY += speed;
    const sites = this.simulation.sites;
    this.assets.sync(sites, this.simulation.state.villagers);
    const buildingKey = `${this.selected}:${this.highlightedWarehouse}:${sites.length}:${sites.filter(b => b.type === 'drill').map(b => b.stock! >= C.drillStorage).join(',')}`;
    if (buildingKey !== this.buildingKey) {
      this.buildingKey = buildingKey;
      const g = this.buildings; g.clear();
      for (const b of sites) {
        const d = C.buildings[b.type], x = b.x * C.tile, y = b.y * C.tile;
        const sprite = this.assets.building(b);
        if (!sprite) g.fillStyle(d.color).fillRect(x + 2, y + 2, d.width * C.tile - 4, d.height * C.tile - 4);
        if (!sprite || b.id === this.selected || b.id === this.highlightedWarehouse) g.lineStyle(b.id === this.highlightedWarehouse || b.id === this.selected ? 3 : 1, b.id === this.highlightedWarehouse ? 0xe7a329 : b.id === this.selected ? 0x1c342b : 0x5d655b).strokeRect(x + 2, y + 2, d.width * C.tile - 4, d.height * C.tile - 4);
        if (!sprite && b.type === 'field') {
          g.lineStyle(2, 0x8c7c34, 0.6);
          for (let i = 1; i < d.width; i++) g.lineBetween(x + i * C.tile, y + 7, x + i * C.tile, y + d.height * C.tile - 7);
        }
        if (!sprite && b.type === 'warehouse') g.lineStyle(2, 0x596354).strokeRect(x + 10, y + 10, 44, 44);
        if (!sprite && b.type === 'deposit') g.fillStyle(0xd0b7d4).fillTriangle(x + 16, y + 5, x + 5, y + 25, x + 27, y + 25);
        if (!sprite && b.type === 'drill') { g.lineStyle(3, b.stock! < C.drillStorage ? 0xabc4cc : 0x414951).strokeCircle(x + 16, y + 16, 8); }
        if (!sprite && b.type === 'hall') g.fillStyle(0xe4e9ef).fillRect(x + 40, y + 36, 16, 24);
        if (!sprite && b.type === 'house') g.fillStyle(0x736b60).fillRect(x + 25, y + 27, 14, 20);
      }
    }
    const g = this.drawing; g.clear();
    for (const v of this.simulation.state.villagers) {
      const position = this.workerPosition(v);
      const x = (position.x + 0.5) * C.tile, y = (position.y + 0.5) * C.tile;
      g.fillStyle(v.fieldId === null ? 0x334f68 : 0x274d35);
      const sprite = this.assets.worker(v, position);
      if (!sprite) { if (v.kind === 'robot') g.fillRect(x - 6, y - 6, 12, 12); else g.fillCircle(x, y, 6); }
      if (!sprite || v.id === this.selected) g.lineStyle(v.id === this.selected ? 3 : 1, v.id === this.selected ? 0xe7a329 : 0xffffff).strokeCircle(x, y, 6);
      const cargo = this.assets.cargo(v, position);
      if (v.cargo && !cargo) g.fillStyle(v.cargoType === 'iron' ? 0x9c6f9e : 0xe9c344).fillRect(x + 4, y - 9, 6, 6);
      if (v.phase === 'working') g.fillStyle(0x274d35).fillRect(x - 9, y + 9, 18 * v.work / C.harvestSeconds, 3);
    }
    const type = this.hooks.buildType(), p = this.input.activePointer;
    const point = camera.getWorldPoint(p.x, p.y), x = Math.floor(point.x / C.tile), y = Math.floor(point.y / C.tile);
    const previewKey = type ? `${type}:${x}:${y}:${this.simulation.state.gold}:${this.simulation.state.iron}:${this.simulation.state.buildings.length}:${this.simulation.state.villagers.map(v => `${Math.round(v.x)},${Math.round(v.y)}`).join(';')}` : '';
    if (previewKey !== this.previewKey) {
      this.previewKey = previewKey; this.preview.clear();
      if (type && p.x >= 0 && p.y >= 0 && p.x < camera.width && p.y < camera.height) {
        const d = C.buildings[type], valid = !this.simulation.placementError(type, x, y);
        this.preview.fillStyle(valid ? 0x376b46 : 0xc34638, 0.4).fillRect(x * C.tile, y * C.tile, d.width * C.tile, d.height * C.tile);
      }
    }
  }
}
