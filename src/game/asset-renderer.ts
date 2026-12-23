import Phaser from 'phaser';
import { ASSETS, assetPath, buildingAsset, fitSize, hasStaticFrame, textureKey, workerAsset, type AssetId } from './asset-catalog';
import { CONFIG as C } from './config';
import { terrainVariants } from './terrain';
import type { Building, Point, Villager } from './model';

const files = new Set(Object.keys(import.meta.glob('/public/assets/**/*.png', { eager: true, query: '?url', import: 'default' })).map(path => path.replace('/public', '')));
const groundIds: AssetId[] = ['grass', 'grass1', 'grass2', 'grass3'];
export class AssetRenderer {
  private buildingImages = new Map<number, Phaser.GameObjects.Image>();
  private workerImages = new Map<number, Phaser.GameObjects.Image>();
  private cargoImages = new Map<number, Phaser.GameObjects.Image>();
  private terrainSeed: number | null = null;
  private terrainChunks: Phaser.GameObjects.RenderTexture[] = [];
  private terrainData: number[][] | null = null;
  constructor(private scene: Phaser.Scene) {}
  preload(): void {
    for (const id of Object.keys(ASSETS) as AssetId[]) {
      const path = assetPath(id, files);
      if (path) this.scene.load.image(textureKey(id), path);
    }
  }
  prepare(): void {
    for (const id of Object.keys(ASSETS) as AssetId[]) {
      if (!this.exists(id)) continue;
      const texture = this.scene.textures.get(textureKey(id));
      texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      const frame = texture.get();
      if (hasStaticFrame(id, frame.width, frame.height)) texture.add('still', 0, 0, 0, C.tile, C.tile);
    }
    this.scene.events.once('shutdown', () => this.destroy());
  }
  private exists = (id: AssetId): boolean => this.scene.textures.exists(textureKey(id));
  private terrainExists(id: AssetId): boolean {
    if (!this.exists(id)) return false;
    const frame = this.scene.textures.getFrame(textureKey(id));
    return frame.width === C.tile && frame.height === C.tile;
  }
  terrain(seed: number): void {
    if (this.terrainSeed === seed) return;
    this.terrainSeed = seed;
    this.clearTerrain();
    if (!this.terrainExists('grass')) return;
    const present = groundIds.map(id => this.terrainExists(id));
    const data = this.terrainData = terrainVariants(seed).map(row => row.map(index => present[index] ? index : 0));
    const renderer = this.scene.game.renderer;
    const maxPixels = renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer ? renderer.getMaxTextureSize() : 2048;
    const chunkTiles = Math.min(C.mapSize, Math.max(1, Math.floor(maxPixels / C.tile)));
    for (let y = 0; y < C.mapSize; y += chunkTiles) for (let x = 0; x < C.mapSize; x += chunkTiles) {
      const width = Math.min(chunkTiles, C.mapSize - x), height = Math.min(chunkTiles, C.mapSize - y);
      const chunk = this.scene.add.renderTexture(x * C.tile, y * C.tile, width * C.tile, height * C.tile).setOrigin(0).setDepth(0);
      chunk.beginDraw();
      for (let yy = 0; yy < height; yy++) for (let xx = 0; xx < width; xx++) {
        chunk.batchDrawFrame(textureKey(groundIds[data[y + yy][x + xx]]), undefined, xx * C.tile, yy * C.tile);
      }
      chunk.endDraw(); chunk.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      this.terrainChunks.push(chunk);
    }
  }
  private clearTerrain(): void { for (const chunk of this.terrainChunks) chunk.destroy(); this.terrainChunks = []; this.terrainData = null; }

  private image(images: Map<number, Phaser.GameObjects.Image>, id: number, asset: AssetId, x: number, y: number, width: number, height: number, depth: number): void {
    const key = textureKey(asset), texture = this.scene.textures.get(key), frame = texture.has('still') ? 'still' : '__BASE';
    let image = images.get(id);
    if (!image) { image = this.scene.add.image(x, y, key, frame).setDepth(depth); images.set(id, image); }
    if (image.texture.key !== key || image.frame.name !== frame) image.setTexture(key, frame);
    const size = fitSize(image.frame.width, image.frame.height, width, height);
    image.setPosition(x, y).setDisplaySize(size.width, size.height);
  }
  building(b: Building): boolean {
    const asset = buildingAsset(b, this.exists);
    if (!asset) { this.remove(this.buildingImages, b.id); return false; }
    const d = C.buildings[b.type];
    this.image(this.buildingImages, b.id, asset, (b.x + d.width / 2) * C.tile, (b.y + d.height / 2) * C.tile, d.width * C.tile, d.height * C.tile, 2);
    return true;
  }
  worker(v: Villager, position: Point): boolean {
    const asset = workerAsset(v, this.exists);
    if (!asset) { this.remove(this.workerImages, v.id); return false; }
    this.image(this.workerImages, v.id, asset, (position.x + 0.5) * C.tile, (position.y + 0.5) * C.tile, C.tile, C.tile, 4);
    this.workerImages.get(v.id)!.setOrigin(0.5, 1);
    return true;
  }
  workerContains(id: number, point: Point): boolean | undefined { return this.workerImages.get(id)?.getBounds().contains(point.x, point.y); }
  cargo(v: Villager, position: Point): boolean {
    const asset = v.cargoType === 'iron' ? 'ironCargo' : 'wheatCargo';
    if (!v.cargo || !this.exists(asset)) { this.remove(this.cargoImages, v.id); return false; }
    this.image(this.cargoImages, v.id, asset, (position.x + 0.5) * C.tile + 7, (position.y + 0.5) * C.tile - (this.workerImages.has(v.id) ? 24 : 6), 12, 12, 6);
    return true;
  }
  sync(sites: readonly Building[], workers: readonly Villager[]): void {
    const buildings = new Set(sites.map(b => b.id)), people = new Set(workers.map(v => v.id));
    for (const id of this.buildingImages.keys()) if (!buildings.has(id)) this.remove(this.buildingImages, id);
    for (const images of [this.workerImages, this.cargoImages]) for (const id of images.keys()) if (!people.has(id)) this.remove(images, id);
  }
  private remove(images: Map<number, Phaser.GameObjects.Image>, id: number): void { images.get(id)?.destroy(); images.delete(id); }
  reset(): void {
    for (const images of [this.buildingImages, this.workerImages, this.cargoImages]) { for (const image of images.values()) image.destroy(); images.clear(); }
  }
  private destroy(): void { this.reset(); this.clearTerrain(); }
}
